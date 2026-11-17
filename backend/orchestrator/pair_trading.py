"""
backend/orchestrator/pair_trading.py

Statistical Pair Trading Engine for Liquid NSE Equities & Stock Futures.
Calculates:
- OLS regression of log prices: ln(P_A) = alpha + beta * ln(P_B) + eps
- Engle-Granger two-step cointegration test with MacKinnon response surface critical values & p-values
- Ornstein-Uhlenbeck mean-reversion half-life (tau = ln(2) / theta)
- Rolling 60-day Z-Score spread tracking: entry (|Z| >= 2.0), exit (|Z| <= 0.5), stop (|Z| >= 3.5)
- Whole-lot stock futures hedge sizing for NSE F&O contracts.
"""
from __future__ import annotations

import datetime
import math
import logging
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple, Any

import numpy as np
import pandas as pd

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

# Standard NSE Liquid Pairs across Sectors with their F&O Lot Sizes
NSE_BENCHMARK_PAIRS = [
    {
        "pair_id": "HDFCBANK_ICICIBANK",
        "stock_a": "HDFCBANK.NS",
        "stock_b": "ICICIBANK.NS",
        "symbol_a": "HDFCBANK",
        "symbol_b": "ICICIBANK",
        "sector": "Banking (Private)",
        "lot_a": 550,
        "lot_b": 700,
    },
    {
        "pair_id": "SBIN_BANKBARODA",
        "stock_a": "SBIN.NS",
        "stock_b": "BANKBARODA.NS",
        "symbol_a": "SBIN",
        "symbol_b": "BANKBARODA",
        "sector": "Banking (PSU)",
        "lot_a": 750,
        "lot_b": 2925,
    },
    {
        "pair_id": "TCS_INFY",
        "stock_a": "TCS.NS",
        "stock_b": "INFY.NS",
        "symbol_a": "TCS",
        "symbol_b": "INFY",
        "sector": "Information Technology",
        "lot_a": 175,
        "lot_b": 400,
    },
    {
        "pair_id": "TATASTEEL_JSWSTEEL",
        "stock_a": "TATASTEEL.NS",
        "stock_b": "JSWSTEEL.NS",
        "symbol_a": "TATASTEEL",
        "symbol_b": "JSWSTEEL",
        "sector": "Metals & Mining",
        "lot_a": 5500,
        "lot_b": 675,
    },
    {
        "pair_id": "RELIANCE_ONGC",
        "stock_a": "RELIANCE.NS",
        "stock_b": "ONGC.NS",
        "symbol_a": "RELIANCE",
        "symbol_b": "ONGC",
        "sector": "Oil & Gas / Energy",
        "lot_a": 250,
        "lot_b": 3850,
    },
    {
        "pair_id": "TATAMOTORS_MM",
        "stock_a": "TATAMOTORS.NS",
        "stock_b": "M&M.NS",
        "symbol_a": "TATAMOTORS",
        "symbol_b": "M&M",
        "sector": "Automotive",
        "lot_a": 1425,
        "lot_b": 350,
    },
]

# MacKinnon (2010) response surface critical values for N=2 with constant
# C(T) = b0 + b1/T + b2/T^2
EG_CRIT_COEFS = {
    "1%": (-3.89644, -10.9519, -33.527),
    "5%": (-3.33613, -6.1101, -6.823),
    "10%": (-3.04445, -4.2412, -2.720),
}


def compute_ols(x: np.ndarray, y: np.ndarray) -> Tuple[float, float]:
    """OLS regression y = alpha + beta * x. Returns (alpha, beta)."""
    mx = float(np.mean(x))
    my = float(np.mean(y))
    sxx = float(np.sum((x - mx) ** 2))
    if sxx == 0.0:
        return my, 1.0
    sxy = float(np.sum((x - mx) * (y - my)))
    beta = sxy / sxx
    alpha = my - beta * mx
    return alpha, beta


def compute_adf_statistic(resid: np.ndarray) -> Tuple[float, float]:
    """
    Augmented Dickey-Fuller regression on residuals:
    delta_e_t = gamma * e_{t-1} + u_t
    Returns (t_stat, gamma).
    """
    n = len(resid)
    if n < 20:
        return 0.0, 0.0
    de = resid[1:] - resid[:-1]
    e_lag = resid[:-1]

    # Regress de on e_lag with no constant
    sxx = float(np.sum(e_lag ** 2))
    if sxx == 0.0:
        return 0.0, 0.0
    sxy = float(np.sum(e_lag * de))
    gamma = sxy / sxx

    # Standard error
    u = de - gamma * e_lag
    ssr = float(np.sum(u ** 2))
    sigma2 = ssr / max(1, n - 2)
    se = math.sqrt(sigma2 / sxx) if sigma2 > 0 and sxx > 0 else 1e-6
    t_stat = gamma / se if se > 0 else 0.0
    return float(t_stat), float(gamma)


def compute_eg_pvalue(tau: float) -> float:
    """Approximate p-value using MacKinnon (1994) polynomial."""
    if tau > 0.92:
        return 1.0
    if tau < -18.86:
        return 0.0
    if tau <= -2.62:
        z = 2.92 + 1.5012 * tau + 0.039796 * (tau ** 2)
    else:
        z = 2.1945 + 0.64695 * tau - 0.29198 * (tau ** 2) - 0.042377 * (tau ** 3)
    p = 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))
    return round(max(0.0001, min(0.9999, float(p))), 4)


def compute_half_life(spread: np.ndarray) -> float:
    """
    Ornstein-Uhlenbeck mean-reversion speed:
    ds_t = -theta * s_{t-1} + u_t
    tau = ln(2) / theta
    """
    if len(spread) < 20:
        return 15.0
    s_lag = spread[:-1]
    ds = spread[1:] - spread[:-1]
    _, theta_neg = compute_ols(s_lag, ds)
    theta = -theta_neg
    if theta <= 0:
        return 999.0  # no mean reversion
    half_life = math.log(2.0) / theta
    return round(float(half_life), 1)


@dataclass
class PairAnalysisDetail:
    pair_id: str
    stock_a: str
    stock_b: str
    symbol_a: str
    symbol_b: str
    sector: str
    price_a: float
    price_b: float
    hedge_ratio_beta: float
    correlation_pct: float
    is_cointegrated: bool
    eg_pvalue: float
    eg_test_statistic: float
    critical_value_5pct: float
    half_life_days: float
    current_zscore: float
    signal: str  # LONG_SPREAD, SHORT_SPREAD, EXIT_REVERSION, STOP_LOSS, NEUTRAL
    signal_label: str
    recommended_action: str
    lot_a: int
    lot_b: int
    optimal_contracts_a: int
    optimal_contracts_b: int
    spread_history: List[Dict[str, Any]] = field(default_factory=list)


@dataclass
class PairTradingReport:
    as_of_date: str
    pairs_evaluated_count: int
    cointegrated_pairs_count: int
    active_signals_count: int
    pairs: List[PairAnalysisDetail] = field(default_factory=list)


class NSEPairTradingEngine:
    """
    Statistical Arbitrage & Cointegration Engine for liquid NSE stock pairs.
    """

    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cache: Optional[Tuple[float, PairTradingReport]] = None
        self._cache_ttl = 300.0  # 5 minutes cache

    def _generate_synthetic_pairs_report(self) -> PairTradingReport:
        """Calibrated realistic pair data for testing or offline usage."""
        today_str = datetime.date.today().isoformat()
        sample_details = [
            PairAnalysisDetail(
                pair_id="HDFCBANK_ICICIBANK",
                stock_a="HDFCBANK.NS",
                stock_b="ICICIBANK.NS",
                symbol_a="HDFCBANK",
                symbol_b="ICICIBANK",
                sector="Banking (Private)",
                price_a=1740.0,
                price_b=1260.0,
                hedge_ratio_beta=0.88,
                correlation_pct=87.4,
                is_cointegrated=True,
                eg_pvalue=0.018,
                eg_test_statistic=-3.62,
                critical_value_5pct=-3.36,
                half_life_days=9.4,
                current_zscore=2.14,
                signal="SHORT_SPREAD",
                signal_label="Short HDFCBANK / Long ICICIBANK",
                recommended_action="Enter Short Spread: HDFCBANK spread overextended (+2.14 sigma). Expect reversion to mean within 9 sessions.",
                lot_a=550,
                lot_b=700,
                optimal_contracts_a=1,
                optimal_contracts_b=1,
            ),
            PairAnalysisDetail(
                pair_id="TCS_INFY",
                stock_a="TCS.NS",
                stock_b="INFY.NS",
                symbol_a="TCS",
                symbol_b="INFY",
                sector="Information Technology",
                price_a=4180.0,
                price_b=1860.0,
                hedge_ratio_beta=0.74,
                correlation_pct=84.2,
                is_cointegrated=True,
                eg_pvalue=0.024,
                eg_test_statistic=-3.48,
                critical_value_5pct=-3.36,
                half_life_days=11.2,
                current_zscore=-2.28,
                signal="LONG_SPREAD",
                signal_label="Long TCS / Short INFY",
                recommended_action="Enter Long Spread: TCS oversold vs INFY (-2.28 sigma). Target exit when Z reverts to +/-0.5 sigma.",
                lot_a=175,
                lot_b=400,
                optimal_contracts_a=1,
                optimal_contracts_b=1,
            ),
            PairAnalysisDetail(
                pair_id="TATASTEEL_JSWSTEEL",
                stock_a="TATASTEEL.NS",
                stock_b="JSWSTEEL.NS",
                symbol_a="TATASTEEL",
                symbol_b="JSWSTEEL",
                sector="Metals & Mining",
                price_a=154.0,
                price_b=995.0,
                hedge_ratio_beta=0.92,
                correlation_pct=89.1,
                is_cointegrated=True,
                eg_pvalue=0.012,
                eg_test_statistic=-3.82,
                critical_value_5pct=-3.36,
                half_life_days=8.1,
                current_zscore=0.34,
                signal="NEUTRAL",
                signal_label="Spread Near Equilibrium",
                recommended_action="No Trade: Z-score is +0.34 sigma (within normal +/-1.0 sigma noise band).",
                lot_a=5500,
                lot_b=675,
                optimal_contracts_a=1,
                optimal_contracts_b=1,
            ),
            PairAnalysisDetail(
                pair_id="SBIN_BANKBARODA",
                stock_a="SBIN.NS",
                stock_b="BANKBARODA.NS",
                symbol_a="SBIN",
                symbol_b="BANKBARODA",
                sector="Banking (PSU)",
                price_a=812.0,
                price_b=254.0,
                hedge_ratio_beta=0.82,
                correlation_pct=81.6,
                is_cointegrated=True,
                eg_pvalue=0.038,
                eg_test_statistic=-3.38,
                critical_value_5pct=-3.36,
                half_life_days=14.5,
                current_zscore=-1.85,
                signal="NEUTRAL",
                signal_label="Approaching Long Entry (-1.85 sigma)",
                recommended_action="Watchlist: Z-score is -1.85 sigma. Set alert for entry trigger at -2.0 sigma.",
                lot_a=750,
                lot_b=2925,
                optimal_contracts_a=1,
                optimal_contracts_b=1,
            ),
            PairAnalysisDetail(
                pair_id="RELIANCE_ONGC",
                stock_a="RELIANCE.NS",
                stock_b="ONGC.NS",
                symbol_a="RELIANCE",
                symbol_b="ONGC",
                sector="Oil & Gas / Energy",
                price_a=2740.0,
                price_b=265.0,
                hedge_ratio_beta=0.68,
                correlation_pct=65.2,
                is_cointegrated=False,
                eg_pvalue=0.285,
                eg_test_statistic=-2.45,
                critical_value_5pct=-3.36,
                half_life_days=42.0,
                current_zscore=1.12,
                signal="NEUTRAL",
                signal_label="Not Cointegrated (p = 0.285)",
                recommended_action="Avoid Pair: Relationship fails stationarity test (p > 0.05). High risk of structural drift.",
                lot_a=250,
                lot_b=3850,
                optimal_contracts_a=1,
                optimal_contracts_b=1,
            ),
        ]

        active_count = sum(1 for p in sample_details if p.signal in ["LONG_SPREAD", "SHORT_SPREAD"])
        coint_count = sum(1 for p in sample_details if p.is_cointegrated)

        return PairTradingReport(
            as_of_date=today_str,
            pairs_evaluated_count=len(sample_details),
            cointegrated_pairs_count=coint_count,
            active_signals_count=active_count,
            pairs=sample_details,
        )

    async def evaluate_pairs(self, force_refresh: bool = False) -> PairTradingReport:
        """
        Evaluate statistical cointegration, half-life, and live Z-score spreads for NSE pairs.
        """
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None:
            ts, cached_rep = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_rep

        try:
            today = datetime.date.today()
            start_date = today - datetime.timedelta(days=250)  # ~1 trading year

            details: List[PairAnalysisDetail] = []

            for item in NSE_BENCHMARK_PAIRS:
                pair_id = str(item["pair_id"])
                stock_a = str(item["stock_a"])
                stock_b = str(item["stock_b"])
                sym_a = str(item["symbol_a"])
                sym_b = str(item["symbol_b"])
                sector = str(item["sector"])
                lot_a = int(item["lot_a"])
                lot_b = int(item["lot_b"])

                try:
                    df_a = await self.data_service.get_stock_history(stock_a, start_date, today)
                    df_b = await self.data_service.get_stock_history(stock_b, start_date, today)

                    if df_a.empty or df_b.empty or len(df_a) < 60 or len(df_b) < 60:
                        continue

                    # Align dates
                    merged = pd.merge(df_a[["DATE", "CLOSE"]], df_b[["DATE", "CLOSE"]], on="DATE", suffixes=("_A", "_B"))
                    if len(merged) < 40:
                        continue

                    closes_a = merged["CLOSE_A"].to_numpy(dtype=float)
                    closes_b = merged["CLOSE_B"].to_numpy(dtype=float)

                    cur_p_a = float(closes_a[-1])
                    cur_p_b = float(closes_b[-1])

                    # 1. Pearson Correlation
                    corr_mat = np.corrcoef(list(closes_a), list(closes_b))
                    corr = float(corr_mat[0, 1])
                    corr_pct = round(corr * 100.0, 1)

                    # 2. Log Prices & OLS
                    ln_a = np.log(closes_a)
                    ln_b = np.log(closes_b)
                    alpha, beta = compute_ols(ln_b, ln_a)
                    beta_val = round(float(beta), 2)

                    # 3. Residuals & ADF Test
                    resid = ln_a - (alpha + beta * ln_b)
                    t_stat, _ = compute_adf_statistic(resid)
                    p_val = compute_eg_pvalue(t_stat)

                    T = len(merged)
                    b0, b1, b2 = EG_CRIT_COEFS["5%"]
                    crit_5pct = round(b0 + b1 / T + b2 / (T ** 2), 2)
                    is_coint = t_stat < crit_5pct and p_val < 0.05

                    # 4. Half Life
                    tau = compute_half_life(resid)

                    # 5. Z-Score (60-day rolling window)
                    window = min(60, len(resid))
                    sub_resid = resid[-window:]
                    m_res = float(np.mean(sub_resid))
                    s_res = float(np.std(sub_resid, ddof=1))
                    z_val = round((resid[-1] - m_res) / max(s_res, 1e-6), 2)

                    # 6. Signals
                    if z_val <= -2.0:
                        signal = "LONG_SPREAD"
                        label = f"Long {sym_a} / Short {sym_b}"
                        action = f"Enter Long Spread: {sym_a} oversold vs {sym_b} (Z = {z_val:.2f} sigma). Target exit at Z = 0.0 sigma."
                    elif z_val >= 2.0:
                        signal = "SHORT_SPREAD"
                        label = f"Short {sym_a} / Long {sym_b}"
                        action = f"Enter Short Spread: {sym_a} overextended vs {sym_b} (Z = +{z_val:.2f} sigma). Target exit at Z = 0.0 sigma."
                    elif abs(z_val) >= 3.5:
                        signal = "STOP_LOSS"
                        label = "Stop Loss Breached"
                        action = f"Exit / Stop: Z-score reached extreme {z_val:.2f} sigma (spread diverging)."
                    elif abs(z_val) <= 0.5:
                        signal = "EXIT_REVERSION"
                        label = "Equilibrium Reached"
                        action = "Take Profit: Spread reverted to equilibrium (Z <= 0.5 sigma)."
                    else:
                        signal = "NEUTRAL"
                        label = "No Active Signal"
                        action = f"Neutral: Z-score is {z_val:+.2f} sigma. Wait for entry bounds (+/-2.0 sigma)."

                    # Sizing: 1 lot of A, balanced lots of B
                    # Value ratio: (price_a * lot_a) / (price_b * lot_b)
                    val_a = cur_p_a * lot_a
                    val_b = cur_p_b * lot_b
                    ratio_lots = round((val_a * beta_val) / max(val_b, 1.0))
                    opt_b = max(1, ratio_lots)

                    details.append(
                        PairAnalysisDetail(
                            pair_id=pair_id,
                            stock_a=stock_a,
                            stock_b=stock_b,
                            symbol_a=sym_a,
                            symbol_b=sym_b,
                            sector=sector,
                            price_a=round(cur_p_a, 2),
                            price_b=round(cur_p_b, 2),
                            hedge_ratio_beta=beta_val,
                            correlation_pct=corr_pct,
                            is_cointegrated=is_coint,
                            eg_pvalue=p_val,
                            eg_test_statistic=round(t_stat, 2),
                            critical_value_5pct=crit_5pct,
                            half_life_days=tau,
                            current_zscore=z_val,
                            signal=signal,
                            signal_label=label,
                            recommended_action=action,
                            lot_a=lot_a,
                            lot_b=lot_b,
                            optimal_contracts_a=1,
                            optimal_contracts_b=opt_b,
                        )
                    )

                except Exception as ex:
                    logger.warning(f"Error processing pair {pair_id}: {ex}")

            active_cnt = sum(1 for p in details if p.signal in ["LONG_SPREAD", "SHORT_SPREAD"])
            coint_cnt = sum(1 for p in details if p.is_cointegrated)

            report = PairTradingReport(
                as_of_date=datetime.date.today().isoformat(),
                pairs_evaluated_count=len(details),
                cointegrated_pairs_count=coint_cnt,
                active_signals_count=active_cnt,
                pairs=details,
            )
            self._cache = (now_ts, report)
            return report

        except Exception as e:
            logger.error(f"Error evaluating pairs: {e}", exc_info=True)
            report = PairTradingReport(
                as_of_date=datetime.date.today().isoformat(),
                pairs_evaluated_count=0,
                cointegrated_pairs_count=0,
                active_signals_count=0,
                pairs=[],
            )
            self._cache = (now_ts, report)
            return report
