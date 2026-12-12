"""
backend/orchestrator/pair_trading.py

Institutional Statistical Pair & Basket Arbitrage Engine for Liquid NSE Equities:
- OLS & State-Space Kalman Filter dynamic hedge ratio beta_t
- statsmodels ADF (AIC autolag) + MacKinnon response surface p-values
- Johansen Trace Test (statsmodels coint_johansen) for 3-leg sector-neutral baskets
- Ornstein-Uhlenbeck mean-reversion half-life (tau = ln(2) / theta)
- Rolling 60-day Z-Score spread tracking & whole-lot F&O hedge sizing
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import math
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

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
        "stock_a": "TMPV.NS",
        "stock_b": "M&M.NS",
        "symbol_a": "TATAMOTORS",
        "symbol_b": "M&M",
        "sector": "Automotive",
        "lot_a": 1425,
        "lot_b": 350,
    },
]

# 3-Leg NSE Sector-Neutral Baskets for Johansen Trace Cointegration
NSE_SECTOR_BASKETS = [
    {
        "basket_id": "PRIVATE_BANKS_3LEG",
        "sector": "Private Banks",
        "symbols": ["HDFCBANK", "ICICIBANK", "KOTAKBANK"],
    },
    {
        "basket_id": "IT_MAJORS_3LEG",
        "sector": "IT Services",
        "symbols": ["TCS", "INFY", "HCLTECH"],
    },
    {
        "basket_id": "METALS_3LEG",
        "sector": "Metals & Mining",
        "symbols": ["TATASTEEL", "JSWSTEEL", "HINDALCO"],
    },
]

# MacKinnon (2010) response surface critical values for N=2 with constant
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


def compute_kalman_hedge_ratio(
    x: np.ndarray,
    y: np.ndarray,
    delta: float = 1e-4,
    obs_var: float = 1e-3,
) -> Dict[str, Any]:
    """
    2-State Linear Gaussian Kalman Filter estimating time-varying intercept & hedge ratio:
      y_t = beta_t * x_t + alpha_t + eps_t
    Returns latest beta_t, alpha_t, dynamic spread residuals, and adaptive Z-score.
    """
    n = min(len(x), len(y))
    if n < 10:
        a, b = compute_ols(x, y)
        res = y - (a + b * x)
        return {"beta": float(b), "alpha": float(a), "beta_init": float(b), "residuals": res, "zscore": 0.0}

    wt = delta / max(1e-9, 1.0 - delta) * np.eye(2)
    theta = np.zeros(2, dtype=float)
    P = np.eye(2, dtype=float) * 1.0
    R = float(obs_var)

    betas = np.zeros(n, dtype=float)
    alphas = np.zeros(n, dtype=float)
    errors = np.zeros(n, dtype=float)
    pred_vars = np.zeros(n, dtype=float)

    for t in range(n):
        F = np.array([float(x[t]), 1.0], dtype=float)
        P_pred = P + wt
        y_hat = float(theta @ F)
        err = float(y[t]) - y_hat
        Q = float(F @ P_pred @ F) + R
        K = (P_pred @ F) / max(Q, 1e-12)
        theta = theta + K * err
        P = P_pred - np.outer(K, F) @ P_pred

        betas[t] = theta[0]
        alphas[t] = theta[1]
        errors[t] = err
        pred_vars[t] = max(Q, 1e-9)

    warmup = min(20, max(5, n // 4))
    z_val = float(errors[-1] / math.sqrt(pred_vars[-1])) if pred_vars[-1] > 0 else 0.0
    resid = y - (alphas[-1] + betas[-1] * x)
    # Compare Kalman innovation vs rolling Z for stability
    sub_e = errors[warmup:] if n > warmup else errors
    s_e = float(np.std(sub_e, ddof=1)) if len(sub_e) > 2 else math.sqrt(pred_vars[-1])
    if s_e > 1e-8:
        z_val = float((errors[-1] - np.mean(sub_e)) / s_e)

    beta_mid = float(betas[warmup]) if n > warmup else float(betas[0])
    beta_drift = round(((float(betas[-1]) - beta_mid) / max(abs(beta_mid), 1e-4)) * 100.0, 2)

    return {
        "beta": round(float(betas[-1]), 3),
        "alpha": round(float(alphas[-1]), 4),
        "beta_drift_pct": beta_drift,
        "residuals": resid,
        "zscore": round(z_val, 2),
    }


def compute_adf_statistic(resid: np.ndarray) -> Tuple[float, float]:
    """
    Augmented Dickey-Fuller test via statsmodels (`autolag='AIC'`).
    Returns (t_stat, approx_gamma) preserving signature compatibility.
    """
    arr = np.asarray(resid, dtype=float)
    arr = arr[np.isfinite(arr)]
    n = len(arr)
    if n < 20:
        return 0.0, 0.0

    # Estimate AR(1) gamma directly for compatibility callers
    de = arr[1:] - arr[:-1]
    e_lag = arr[:-1]
    sxx = float(np.sum(e_lag ** 2))
    gamma = (float(np.sum(e_lag * de)) / sxx) if sxx > 1e-12 else 0.0

    try:
        from statsmodels.tsa.stattools import adfuller
        adf_res = adfuller(arr, regression="n", autolag="AIC", result_object=True)
        return float(adf_res.statistic), float(gamma)
    except Exception:
        ssr = float(np.sum((de - gamma * e_lag) ** 2))
        sigma2 = ssr / max(1, n - 2)
        se = math.sqrt(sigma2 / sxx) if sigma2 > 0 and sxx > 0 else 1e-6
        t_stat = gamma / se if se > 0 else 0.0
        return float(t_stat), float(gamma)


def compute_eg_pvalue(tau: float) -> float:
    """Approximate Engle-Granger p-value using MacKinnon response surface."""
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
    ds_t = -theta * s_{t-1} + u_t -> tau = ln(2) / theta
    """
    if len(spread) < 20:
        return 15.0
    s_lag = spread[:-1]
    ds = spread[1:] - spread[:-1]
    _, theta_neg = compute_ols(s_lag, ds)
    theta = -theta_neg
    if theta <= 0:
        return 999.0
    half_life = math.log(2.0) / theta
    return round(float(half_life), 1)


def compute_johansen_basket(
    symbols: List[str],
    log_price_matrix: np.ndarray,
) -> Optional[Dict[str, Any]]:
    """
    Run statsmodels Johansen Cointegration Trace Test across 3+ stocks in the same sector.
    Returns trace stat, 5% critical value, normalized eigenvector weights, half-life & live Z-score.
    """
    import warnings

    if log_price_matrix.ndim != 2 or log_price_matrix.shape[0] < 45 or log_price_matrix.shape[1] < 2:
        return None
    try:
        from statsmodels.tsa.vector_ar.vecm import coint_johansen
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            joh = coint_johansen(log_price_matrix, det_order=0, k_ar_diff=1)
        trace_stat = float(np.real(joh.lr1[0]))
        crit_5pct = float(np.real(joh.cvt[0, 1]))
        is_coint = bool(trace_stat > crit_5pct)
        raw_w = np.real(joh.evec[:, 0]).astype(float)
        norm = abs(raw_w[0]) if abs(raw_w[0]) > 1e-8 else 1.0
        weights = raw_w / norm
        spread = log_price_matrix @ weights
        window = min(60, len(spread))
        sub = spread[-window:]
        m_s = float(np.mean(sub))
        s_s = float(np.std(sub, ddof=1))
        z_val = round((float(spread[-1]) - m_s) / max(s_s, 1e-6), 2)
        hl = compute_half_life(spread)

        signal = (
            "LONG_BASKET" if z_val <= -2.0 else (
                "SHORT_BASKET" if z_val >= 2.0 else (
                    "EXIT_REVERSION" if abs(z_val) <= 0.5 else "NEUTRAL"
                )
            )
        )
        return {
            "symbols": symbols,
            "trace_stat": round(trace_stat, 2),
            "critical_value_5pct": round(crit_5pct, 2),
            "is_cointegrated": is_coint,
            "eigenvector_weights": {sym: round(float(w), 3) for sym, w in zip(symbols, weights)},
            "half_life_days": hl,
            "current_zscore": z_val,
            "signal": signal,
        }
    except Exception as ex:
        logger.debug(f"Johansen test skipped for {symbols}: {ex}")
        return None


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
    signal: str
    signal_label: str
    recommended_action: str
    lot_a: int
    lot_b: int
    optimal_contracts_a: int
    optimal_contracts_b: int
    kalman_beta: float = 1.0
    kalman_zscore: float = 0.0
    beta_drift_pct: float = 0.0
    spread_history: List[Dict[str, Any]] = field(default_factory=list)


@dataclass
class PairTradingReport:
    as_of_date: str
    pairs_evaluated_count: int
    cointegrated_pairs_count: int
    active_signals_count: int
    pairs: List[PairAnalysisDetail] = field(default_factory=list)
    johansen_baskets: List[Dict[str, Any]] = field(default_factory=list)


class NSEPairTradingEngine:
    """Statistical Arbitrage, Kalman Dynamic-Beta & Johansen Multi-Leg Engine for NSE."""

    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cache: Optional[Tuple[float, PairTradingReport]] = None
        self._cache_ttl = 300.0

    async def evaluate_pairs(self, force_refresh: bool = False) -> PairTradingReport:
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None:
            ts, cached_rep = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_rep

        try:
            today = datetime.date.today()
            start_date = today - datetime.timedelta(days=250)
            details: List[PairAnalysisDetail] = []

            # Pre-fetch every distinct symbol across pairs & baskets concurrently
            unique_tickers = {
                str(item["stock_a"]) for item in NSE_BENCHMARK_PAIRS
            } | {
                str(item["stock_b"]) for item in NSE_BENCHMARK_PAIRS
            } | {
                f"{sym}.NS" for bk in NSE_SECTOR_BASKETS for sym in bk["symbols"]
            }
            sem = asyncio.Semaphore(10)

            async def _fetch_sym(ticker: str):
                async with sem:
                    return ticker, await self.data_service.get_stock_history(ticker, start_date, today)

            fetched_pairs = await asyncio.gather(*[_fetch_sym(t) for t in sorted(unique_tickers)], return_exceptions=True)
            hist_map: Dict[str, pd.DataFrame] = {}
            for entry in fetched_pairs:
                if isinstance(entry, tuple) and len(entry) == 2 and isinstance(entry[1], pd.DataFrame):
                    hist_map[entry[0]] = entry[1]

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
                    df_a = hist_map.get(stock_a, pd.DataFrame())
                    df_b = hist_map.get(stock_b, pd.DataFrame())

                    if df_a.empty or df_b.empty or len(df_a) < 60 or len(df_b) < 60:
                        continue

                    merged = pd.merge(df_a[["DATE", "CLOSE"]], df_b[["DATE", "CLOSE"]], on="DATE", suffixes=("_A", "_B"))
                    if len(merged) < 40:
                        continue

                    closes_a = merged["CLOSE_A"].to_numpy(dtype=float)
                    closes_b = merged["CLOSE_B"].to_numpy(dtype=float)
                    cur_p_a = float(closes_a[-1])
                    cur_p_b = float(closes_b[-1])

                    corr_mat = np.corrcoef(list(closes_a), list(closes_b))
                    corr = float(corr_mat[0, 1])
                    corr_pct = round(corr * 100.0, 1)

                    ln_a = np.log(closes_a)
                    ln_b = np.log(closes_b)
                    alpha, beta = compute_ols(ln_b, ln_a)
                    beta_val = round(float(beta), 2)

                    # Kalman adaptive state-space hedge ratio
                    kalman = compute_kalman_hedge_ratio(ln_b, ln_a)
                    kal_beta = float(kalman["beta"])
                    kal_z = float(kalman["zscore"])

                    # Engle-Granger residuals & statsmodels AIC ADF test
                    resid = ln_a - (alpha + beta * ln_b)
                    t_stat, _ = compute_adf_statistic(resid)
                    p_val = compute_eg_pvalue(t_stat)

                    T = len(merged)
                    b0, b1, b2 = EG_CRIT_COEFS["5%"]
                    crit_5pct = round(b0 + b1 / T + b2 / (T ** 2), 2)
                    is_coint = t_stat < crit_5pct and p_val < 0.05

                    tau = compute_half_life(resid)

                    window = min(60, len(resid))
                    sub_resid = resid[-window:]
                    m_res = float(np.mean(sub_resid))
                    s_res = float(np.std(sub_resid, ddof=1))
                    z_val = round((resid[-1] - m_res) / max(s_res, 1e-6), 2)

                    if z_val <= -2.0:
                        signal = "LONG_SPREAD"
                        label = f"Long {sym_a} / Short {sym_b}"
                        action = f"Enter Long Spread: {sym_a} oversold vs {sym_b} (Z = {z_val:.2f} sigma, Kalman Z = {kal_z:.2f}). Target Z = 0.0."
                    elif z_val >= 2.0:
                        signal = "SHORT_SPREAD"
                        label = f"Short {sym_a} / Long {sym_b}"
                        action = f"Enter Short Spread: {sym_a} overextended vs {sym_b} (Z = +{z_val:.2f} sigma, Kalman Z = {kal_z:.2f}). Target Z = 0.0."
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
                        action = f"Neutral: OLS Z {z_val:+.2f} | Kalman Beta {kal_beta:.2f} (drift {kalman.get('beta_drift_pct', 0.0):+.1f}%)."

                    val_a = cur_p_a * lot_a
                    val_b = cur_p_b * lot_b
                    ratio_lots = round((val_a * kal_beta) / max(val_b, 1.0)) if kal_beta > 0 else round((val_a * beta_val) / max(val_b, 1.0))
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
                            kalman_beta=kal_beta,
                            kalman_zscore=kal_z,
                            beta_drift_pct=float(kalman.get("beta_drift_pct", 0.0)),
                        )
                    )
                except Exception as ex:
                    logger.warning(f"Error processing pair {pair_id}: {ex}")

            # 3-Leg Sector Baskets via Johansen Trace Cointegration
            johansen_baskets: List[Dict[str, Any]] = []
            for bk in NSE_SECTOR_BASKETS:
                syms = list(bk["symbols"])
                try:
                    dfs = []
                    for sym in syms:
                        d = hist_map.get(f"{sym}.NS", pd.DataFrame())
                        if d.empty or len(d) < 60:
                            break
                        dfs.append(d[["DATE", "CLOSE"]].rename(columns={"CLOSE": sym}))
                    if len(dfs) == len(syms):
                        merged_b = dfs[0]
                        for d_next in dfs[1:]:
                            merged_b = pd.merge(merged_b, d_next, on="DATE")
                        if len(merged_b) >= 60:
                            log_mat = np.log(merged_b[syms].to_numpy(dtype=float))
                            jres = compute_johansen_basket(syms, log_mat)
                            if jres:
                                jres["basket_id"] = bk["basket_id"]
                                jres["sector"] = bk["sector"]
                                johansen_baskets.append(jres)
                except Exception as ex:
                    logger.debug(f"Johansen basket {bk['basket_id']} skipped: {ex}")

            active_cnt = sum(1 for p in details if p.signal in ["LONG_SPREAD", "SHORT_SPREAD"])
            coint_cnt = sum(1 for p in details if p.is_cointegrated)

            report = PairTradingReport(
                as_of_date=datetime.date.today().isoformat(),
                pairs_evaluated_count=len(details),
                cointegrated_pairs_count=coint_cnt,
                active_signals_count=active_cnt,
                pairs=details,
                johansen_baskets=johansen_baskets,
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
                johansen_baskets=[],
            )
            self._cache = (now_ts, report)
            return report
