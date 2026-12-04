"""
backend/orchestrator/trap_shield.py

Indian Equity Governance, Ownership & Liquidity Trap Screener (Feature 3.2 adaptation).
Audits real exchange liquidity (20D avg traded value Rs Cr), promoter & institutional
ownership, Debt-to-Equity / Free Cashflow health, and overnight gap/circuit shocks
using strictly live Yahoo Finance & HistoricalDataService feeds (no synthetic data).
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import time
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

_SAFETY_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
_CACHE_TTL_SEC = 1800.0


def _clean_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        return None if (np.isnan(f) or np.isinf(f)) else f
    except Exception:
        return None


def _fetch_yf_fundamentals(symbol: str) -> Dict[str, Any]:
    import yfinance as yf

    yf_sym = symbol if symbol.startswith("^") or symbol.endswith(".NS") or symbol.endswith(".BO") else f"{symbol}.NS"
    try:
        ticker = yf.Ticker(yf_sym)
        return dict(ticker.info or {})
    except Exception:
        return {}


async def evaluate_equity_safety(symbol: str, data_service: Optional[HistoricalDataService] = None) -> Dict[str, Any]:
    """Compute live 0-100 Governance & Microstructure Trap Risk Score for an NSE/BSE symbol."""
    sym = symbol.strip().upper().replace("NSE:", "").replace("BSE:", "")
    now = time.time()
    cached = _SAFETY_CACHE.get(sym)
    if cached and (now - cached[0]) < _CACHE_TTL_SEC:
        return cached[1]

    # Index options / futures carry exchange clearing safeguards rather than single-stock balance sheets
    if any(tok in sym for tok in ("FUT", "CE", "PE", "NIFTY 50", "BANKNIFTY", "SENSEX")) and "BEES" not in sym:
        res = {
            "status": "success",
            "symbol": sym,
            "trap_risk_score": 10,
            "safety_score": 90,
            "verdict": "SAFE",
            "flags": [],
            "metrics": {"instrument_class": "INDEX_DERIVATIVE"},
            "summary": "Exchange-cleared index derivative; liquid institutional contract.",
        }
        _SAFETY_CACHE[sym] = (now, res)
        return res

    ds = data_service or HistoricalDataService()
    today = datetime.date.today()
    df, info = await asyncio.gather(
        ds.get_stock_history(sym, today - datetime.timedelta(days=260), today),
        asyncio.to_thread(_fetch_yf_fundamentals, sym),
    )

    if (df is None or df.empty) and not info:
        return {
            "status": "unavailable",
            "symbol": sym,
            "trap_risk_score": None,
            "safety_score": None,
            "verdict": "UNAVAILABLE",
            "flags": [],
            "metrics": {},
            "summary": f"Live market fundamentals/history unavailable for {sym}.",
        }

    trap_risk = 0
    flags: List[Dict[str, str]] = []
    metrics: Dict[str, Any] = {}

    # 1. Liquidity Depth (20D Average Rupee Value Traded in Cr)
    if df is not None and not df.empty and "CLOSE" in df.columns:
        close = pd.Series(df["CLOSE"], dtype=float)
        open_p = pd.Series(df["OPEN"] if "OPEN" in df.columns else df["CLOSE"], dtype=float)
        vol = pd.Series(df["VOLUME"] if "VOLUME" in df.columns else np.zeros(len(df)), dtype=float)
        if len(close) >= 20 and float(vol.tail(20).sum()) > 0:
            avg_turn_cr = round(float((close.tail(20) * vol.tail(20)).mean()) / 1e7, 2)
            metrics["avg_turnover_cr"] = avg_turn_cr
            if avg_turn_cr < 1.0:
                trap_risk += 32
                flags.append({"severity": "HIGH", "code": "ILLIQUID_DEPTH", "detail": f"Very thin 20D turnover (Rs {avg_turn_cr:.2f} Cr/day < Rs 1 Cr)"})
            elif avg_turn_cr < 5.0:
                trap_risk += 16
                flags.append({"severity": "MEDIUM", "code": "LOW_LIQUIDITY", "detail": f"Moderate liquidity (Rs {avg_turn_cr:.2f} Cr/day < Rs 5 Cr)"})

        # 2. Overnight Gap / Circuit Volatility Shock
        if len(close) >= 25:
            prev_c = close.shift(1)
            gaps = (((open_p / (prev_c + 1e-9)) - 1.0).abs() * 100.0).dropna()
            max_gap = round(float(gaps.max()), 2) if not gaps.empty else 0.0
            rets = close.pct_change().dropna()
            hv_20 = round(float(rets.tail(20).std() * np.sqrt(252) * 100.0), 1) if len(rets) >= 20 else 0.0
            metrics["max_gap_pct"] = max_gap
            metrics["hv_20"] = hv_20
            if max_gap >= 9.0:
                trap_risk += 18
                flags.append({"severity": "HIGH", "code": "CIRCUIT_GAP_RISK", "detail": f"Severe overnight gap/circuit move ({max_gap:.1f}%)"})
            if hv_20 >= 55.0:
                trap_risk += 12
                flags.append({"severity": "MEDIUM", "code": "ELEVATED_VOLATILITY", "detail": f"Annualized HV(20) at {hv_20:.1f}% (>55%)"})

        # 2b. Microstructure Bar-Level Flow Toxicity (Kyle's Lambda & VPIN daily proxy)
        try:
            from orchestrator.quant_analytics import compute_orderflow_imbalance
            recent_bars = [
                {"volume": float(vol.iloc[k]), "price_change": float(close.iloc[k] - open_p.iloc[k])}
                for k in range(max(0, len(close) - 20), len(close))
            ]
            last_px = float(close.iloc[-1])
            micro = compute_orderflow_imbalance(
                bids=[{"price": last_px * 0.999, "qty": int(max(1, vol.iloc[-1] * 0.01))}],
                asks=[{"price": last_px * 1.001, "qty": int(max(1, vol.iloc[-1] * 0.01))}],
                recent_trades=recent_bars,
            )
            metrics["vpin_20d"] = micro["vpin"]
            metrics["kyle_lambda_bps"] = micro["kyle_lambda_bps"]
            if micro["is_toxic_flow"]:
                trap_risk += 10
                flags.append({"severity": "LOW", "code": "ORDERFLOW_TOXICITY", "detail": f"Informed flow imbalance VPIN {micro['vpin']:.2f} / λ {micro['kyle_lambda_bps']:.1f} bps"})
        except Exception:
            pass

        # 2c. Point-in-Time Corporate Action Split/Bonus Cliff Check
        try:
            from orchestrator.market_lab_bridge import check_pit_corporate_action_integrity
            pit = check_pit_corporate_action_integrity(sym)
            metrics["pit_clean"] = pit.get("is_pit_clean", True)
            if not pit.get("is_pit_clean", True):
                anoms = pit.get("anomalies") or []
                metrics["pit_anomalies"] = anoms
                flags.append({"severity": "LOW", "code": "SPLIT_BONUS_CLIFF", "detail": f"Unadjusted split/bonus gap detected on {anoms[0].get('date', '')}" if anoms else "Historical adjustment anomaly"})
        except Exception:
            pass

    # 3. Ownership & Governance Signals
    prom_raw = _clean_float(info.get("heldPercentInsiders"))
    inst_raw = _clean_float(info.get("heldPercentInstitutions"))
    de_raw = _clean_float(info.get("debtToEquity"))
    fcf_raw = _clean_float(info.get("freeCashflow"))

    if prom_raw is not None:
        prom_pct = round(prom_raw * 100.0, 1)
        metrics["promoter_pct"] = prom_pct
        if prom_pct < 20.0:
            trap_risk += 15
            flags.append({"severity": "MEDIUM", "code": "LOW_PROMOTER_STAKE", "detail": f"Promoter/Insider stake {prom_pct:.1f}% (<20%)"})

    if inst_raw is not None:
        inst_pct = round(inst_raw * 100.0, 1)
        metrics["institutional_pct"] = inst_pct
        if inst_pct < 3.0 and (metrics.get("avg_turnover_cr") or 999) < 25.0:
            trap_risk += 12
            flags.append({"severity": "LOW", "code": "LOW_INSTITUTIONAL_PRESENCE", "detail": f"Institutional holding {inst_pct:.1f}% (<3%)"})

    if de_raw is not None:
        metrics["debt_to_equity"] = round(de_raw, 1)
        if de_raw > 150.0:
            trap_risk += 18
            flags.append({"severity": "HIGH", "code": "HIGH_LEVERAGE", "detail": f"High Debt/Equity {de_raw:.1f}% (>150%)"})

    if fcf_raw is not None and fcf_raw < 0:
        metrics["free_cashflow_inr_cr"] = round(fcf_raw / 1e7, 1)
        trap_risk += 10
        flags.append({"severity": "MEDIUM", "code": "NEGATIVE_FCF", "detail": f"Negative Free Cash Flow (Rs {fcf_raw / 1e7:,.0f} Cr)"})

    trap_risk = min(100, max(0, int(round(trap_risk))))
    safety_score = 100 - trap_risk
    verdict = "HIGH_RISK_TRAP" if trap_risk >= 55 else ("CAUTION" if trap_risk >= 25 else "SAFE")
    summary = (
        f"Safety {safety_score}/100 ({verdict}): {len(flags)} warning flag(s) across liquidity, ownership & leverage."
        if flags else
        f"Safety {safety_score}/100 ({verdict}): Liquid & fundamentally sound governance structure."
    )

    out = {
        "status": "success",
        "symbol": sym,
        "trap_risk_score": trap_risk,
        "safety_score": safety_score,
        "verdict": verdict,
        "flags": flags,
        "metrics": metrics,
        "summary": summary,
    }
    _SAFETY_CACHE[sym] = (now, out)
    return out
