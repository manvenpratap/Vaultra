"""
backend/orchestrator/macro_timezone.py

Global Timezone & Cross-Session Macro Lead-Lag Scanner (Feature 2.3).
Tracks live real-market overnight performance across US, European, and Asian
sessions alongside Currency/Commodity macro drivers vs Indian NSE sector convergence.
Strictly uses live Yahoo Finance historical/close series (no synthetic data).
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import time
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

GLOBAL_MACRO_TICKERS: List[Dict[str, str]] = [
    {"symbol": "^GSPC", "name": "S&P 500", "region": "US", "tz": "America/New_York", "target_sector": "NIFTY Broad Open"},
    {"symbol": "^IXIC", "name": "Nasdaq Composite", "region": "US", "tz": "America/New_York", "target_sector": "NIFTY IT"},
    {"symbol": "^GDAXI", "name": "DAX 40 (Frankfurt)", "region": "EUROPE", "tz": "Europe/Berlin", "target_sector": "NIFTY Auto / Pharma"},
    {"symbol": "^FTSE", "name": "FTSE 100 (London)", "region": "EUROPE", "tz": "Europe/London", "target_sector": "NIFTY Banks / Metals"},
    {"symbol": "^N225", "name": "Nikkei 225 (Tokyo)", "region": "ASIA", "tz": "Asia/Tokyo", "target_sector": "Asia Early Risk"},
    {"symbol": "^HSI", "name": "Hang Seng (Hong Kong)", "region": "ASIA", "tz": "Asia/Hong_Kong", "target_sector": "NIFTY Metal"},
    {"symbol": "INR=X", "name": "USD / INR", "region": "MACRO", "tz": "FX/Global", "target_sector": "IT (+) / Importers (-)"},
    {"symbol": "CL=F", "name": "Crude Oil (WTI)", "region": "MACRO", "tz": "Commodity", "target_sector": "Paints / OMC / Aviation"},
    {"symbol": "GC=F", "name": "Gold Futures", "region": "MACRO", "tz": "Commodity", "target_sector": "Jewellery / Safe Haven"},
]

INDIA_TARGETS: Dict[str, str] = {
    "^NSEI": "NIFTY 50",
    "^CNXIT": "NIFTY IT",
    "^NSEBANK": "NIFTY BANK",
}


class GlobalTimezoneScanner:
    """Computes live cross-timezone return leads and rolling lead-lag beta into NSE open."""

    def __init__(self, cache_ttl_sec: int = 900):
        self.cache_ttl_sec = cache_ttl_sec
        self._cache: Optional[Dict[str, Any]] = None
        self._cache_ts: float = 0.0

    def _download_closes(self, symbols: List[str]) -> Dict[str, pd.Series]:
        import yfinance as yf

        end_dt = datetime.date.today() + datetime.timedelta(days=1)
        start_dt = end_dt - datetime.timedelta(days=150)
        out: Dict[str, pd.Series] = {}
        try:
            df = yf.download(
                symbols,
                start=start_dt.strftime("%Y-%m-%d"),
                end=end_dt.strftime("%Y-%m-%d"),
                progress=False,
                auto_adjust=True,
                threads=True,
            )
            if df is None or df.empty:
                return out
            closes = df["Close"] if "Close" in df else df
            if isinstance(closes, pd.Series):
                s = closes.dropna()
                if not s.empty:
                    out[symbols[0]] = s
            else:
                for col in closes.columns:
                    s = closes[col].dropna()
                    if not s.empty:
                        out[str(col)] = s
        except Exception as exc:
            logger.warning(f"GlobalTimezoneScanner download failed: {exc}")
        return out

    async def scan(self, force_refresh: bool = False) -> Dict[str, Any]:
        now = time.time()
        if not force_refresh and self._cache is not None and (now - self._cache_ts) < self.cache_ttl_sec:
            return self._cache

        all_syms = [m["symbol"] for m in GLOBAL_MACRO_TICKERS] + list(INDIA_TARGETS.keys())
        closes_map = await asyncio.to_thread(self._download_closes, all_syms)

        nifty_s = closes_map.get("^NSEI")
        it_s = closes_map.get("^CNXIT")
        nifty_ret = nifty_s.pct_change().dropna() if nifty_s is not None and len(nifty_s) >= 20 else pd.Series(dtype=float)
        it_ret = it_s.pct_change().dropna() if it_s is not None and len(it_s) >= 20 else pd.Series(dtype=float)

        rows: List[Dict[str, Any]] = []
        region_scores: Dict[str, List[float]] = {"US": [], "EUROPE": [], "ASIA": [], "MACRO": []}

        for meta in GLOBAL_MACRO_TICKERS:
            sym = meta["symbol"]
            s = closes_map.get(sym)
            if s is None or len(s) < 6:
                rows.append({
                    **meta,
                    "available": False,
                    "last_close": None,
                    "day_change_pct": None,
                    "five_day_pct": None,
                    "nifty_lead_corr": None,
                    "it_lead_corr": None,
                    "signal": "UNAVAILABLE",
                })
                continue

            last_c = float(s.iloc[-1])
            prev_c = float(s.iloc[-2])
            five_c = float(s.iloc[-6])
            day_pct = ((last_c / prev_c) - 1.0) * 100.0 if prev_c > 0 else 0.0
            five_pct = ((last_c / five_c) - 1.0) * 100.0 if five_c > 0 else 0.0

            ret_s = s.pct_change().dropna()
            # Lag-1 correlation: overnight / prior foreign close predicting next NSE session
            shifted = ret_s.shift(1).dropna()
            corr_nifty: Optional[float] = None
            if len(nifty_ret) >= 20:
                aligned = pd.concat([shifted, nifty_ret], axis=1, sort=False).dropna()
                if len(aligned) >= 15:
                    cval = float(aligned.iloc[-60:, 0].corr(aligned.iloc[-60:, 1]))
                    if not np.isnan(cval):
                        corr_nifty = round(cval, 2)

            corr_it: Optional[float] = None
            if len(it_ret) >= 20:
                aligned_it = pd.concat([shifted, it_ret], axis=1, sort=False).dropna()
                if len(aligned_it) >= 15:
                    cval_it = float(aligned_it.iloc[-60:, 0].corr(aligned_it.iloc[-60:, 1]))
                    if not np.isnan(cval_it):
                        corr_it = round(cval_it, 2)

            reg = meta["region"]
            if reg in region_scores and reg != "MACRO":
                region_scores[reg].append(day_pct)

            if reg == "MACRO":
                # Rising INR or Crude above +1% is a mild headwind for India importers
                signal = "HEADWIND" if (sym in ("INR=X", "CL=F") and day_pct >= 0.8) else ("TAILWIND" if (sym in ("INR=X", "CL=F") and day_pct <= -0.8) else "NEUTRAL")
            else:
                signal = "RISK_ON" if day_pct >= 0.35 else ("RISK_OFF" if day_pct <= -0.35 else "FLAT")

            rows.append({
                **meta,
                "available": True,
                "last_close": round(last_c, 2),
                "as_of_date": str(s.index[-1])[:10],
                "day_change_pct": round(day_pct, 2),
                "five_day_pct": round(five_pct, 2),
                "nifty_lead_corr": corr_nifty,
                "it_lead_corr": corr_it,
                "signal": signal,
            })

        eq_rows = [r for r in rows if r["available"] and r["region"] in ("US", "EUROPE", "ASIA")]
        bullish_cnt = sum(1 for r in eq_rows if (r["day_change_pct"] or 0) > 0)
        avg_eq_chg = round(float(np.mean([r["day_change_pct"] for r in eq_rows])), 2) if eq_rows else 0.0

        india_snapshot: List[Dict[str, Any]] = []
        for idx_sym, idx_name in INDIA_TARGETS.items():
            s = closes_map.get(idx_sym)
            if s is not None and len(s) >= 2:
                lc, pc = float(s.iloc[-1]), float(s.iloc[-2])
                india_snapshot.append({
                    "symbol": idx_sym,
                    "name": idx_name,
                    "last_close": round(lc, 2),
                    "day_change_pct": round(((lc / pc) - 1.0) * 100.0, 2) if pc > 0 else 0.0,
                })

        if avg_eq_chg >= 0.4 and bullish_cnt >= max(3, len(eq_rows) // 2 + 1):
            convergence = "GLOBAL_RISK_ON_TAILWIND"
            guidance = f"US/EU/Asia equities average {avg_eq_chg:+.2f}% ({bullish_cnt}/{len(eq_rows)} green); favors Indian gap-up follow-through in IT & Cyclicals."
        elif avg_eq_chg <= -0.4 and bullish_cnt <= len(eq_rows) // 2:
            convergence = "GLOBAL_RISK_OFF_HEADWIND"
            guidance = f"Global risk-off cue ({avg_eq_chg:+.2f}%, {bullish_cnt}/{len(eq_rows)} positive); favor hedging, defensive Pharma/FMCG, or tighter opening stops."
        else:
            convergence = "MIXED_SESSION_DIVERGENCE"
            guidance = f"Cross-timezone divergence ({avg_eq_chg:+.2f}% avg across US/EU/Asia); rely on opening range reaction and domestic institutional flows."

        result = {
            "status": "success",
            "generated_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "summary": {
                "convergence": convergence,
                "avg_global_equity_chg_pct": avg_eq_chg,
                "bullish_markets": bullish_cnt,
                "tracked_equity_markets": len(eq_rows),
                "us_avg_pct": round(float(np.mean(region_scores["US"])), 2) if region_scores["US"] else None,
                "europe_avg_pct": round(float(np.mean(region_scores["EUROPE"])), 2) if region_scores["EUROPE"] else None,
                "asia_avg_pct": round(float(np.mean(region_scores["ASIA"])), 2) if region_scores["ASIA"] else None,
                "guidance": guidance,
            },
            "india_benchmarks": india_snapshot,
            "markets": rows,
        }
        self._cache = result
        self._cache_ts = now
        return result


_global_scanner: Optional[GlobalTimezoneScanner] = None


def get_global_timezone_scanner() -> GlobalTimezoneScanner:
    global _global_scanner
    if _global_scanner is None:
        _global_scanner = GlobalTimezoneScanner()
    return _global_scanner
