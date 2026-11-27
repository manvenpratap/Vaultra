"""
backend/orchestrator/fii_dii_flow.py

Authoritative Indian Institutional Sentiment Engine tracking:
1. Daily FII/DII Net Cash Market Investment (₹ Crores).
2. NSE F&O Participant Open Interest (FII Index Futures Long vs Short contracts).
3. Institutional Composite Score (-100 to +100).
4. Historical 10-day rolling cash flow and sentiment regime classification.
"""
from __future__ import annotations

import logging
import os
import json
import datetime
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)

CACHE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
CACHE_FILE = os.path.join(CACHE_DIR, "fii_dii_flow_cache.json")

@dataclass
class DailyFlowRecord:
    date: str
    fii_cash_buy: float
    fii_cash_sell: float
    fii_cash_net: float
    dii_cash_buy: float
    dii_cash_sell: float
    dii_cash_net: float
    fii_index_future_long: int
    fii_index_future_short: int
    fii_index_future_net: int
    fii_long_ratio_pct: float
    client_long_ratio_pct: float
    pro_long_ratio_pct: float
    nifty_close: float

@dataclass
class InstitutionalSentimentSnapshot:
    as_of_date: str
    fii_cash_net_today_cr: float
    dii_cash_net_today_cr: float
    fii_cash_5d_net_cr: float
    dii_cash_5d_net_cr: float
    fii_long_ratio_pct: float
    fii_long_ratio_change_pct: float
    sentiment_category: str  # EXTREME_BULLISH | BULLISH | NEUTRAL | BEARISH | CAPITULATION_BOTTOM
    composite_score: float   # -100 to +100
    smart_money_bias: str    # ACCUMULATION | NEUTRAL | DISTRIBUTION | CONTRARIAN_LONG
    summary_text: str
    recent_history: List[Dict[str, Any]]

class FiiDiiFlowEngine:
    def __init__(self):
        os.makedirs(CACHE_DIR, exist_ok=True)
        self._history: List[DailyFlowRecord] = self._load_cache()

    def _load_cache(self) -> List[DailyFlowRecord]:
        """Load cached historical flow records; never fabricates synthetic seeds."""
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, "r") as f:
                    raw = json.load(f)
                    return [DailyFlowRecord(**r) for r in raw]
            except Exception as e:
                logger.warning(f"Failed to read FII/DII flow cache: {e}")
        return []

    def _save_cache(self, records: List[DailyFlowRecord]) -> None:
        try:
            with open(CACHE_FILE, "w") as f:
                json.dump([asdict(r) for r in records], f, indent=2)
        except Exception as e:
            logger.error(f"Failed to persist FII/DII flow cache: {e}")

    def refresh_from_nse(self) -> None:
        """Fetch live FII/DII cash and F&O participant OI from NSE India."""
        try:
            from market_data.nse_client import get_nse_client
            client = get_nse_client()
            cash_rows = client.get_fii_dii_cash()
            if not cash_rows:
                return
            fii_row = next((r for r in cash_rows if "FII" in str(r.get("category", "")).upper() or "FPI" in str(r.get("category", "")).upper()), None)
            dii_row = next((r for r in cash_rows if "DII" in str(r.get("category", "")).upper()), None)
            if not fii_row or not dii_row:
                return

            date_raw = (fii_row.get("date") or "").strip()
            rec_date = datetime.date.today()
            for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%Y-%m-%d"):
                try:
                    rec_date = datetime.datetime.strptime(date_raw, fmt).date()
                    break
                except ValueError:
                    continue

            oi_data = client.get_fno_participant_oi(rec_date) or {}
            fii_oi = oi_data.get("FII", {})
            cli_oi = oi_data.get("CLIENT", {})
            pro_oi = oi_data.get("PRO", {})

            f_long = int(fii_oi.get("fut_idx_long", 0))
            f_short = int(fii_oi.get("fut_idx_short", 0))
            f_tot = f_long + f_short
            f_ratio = round((f_long / f_tot) * 100.0, 1) if f_tot > 0 else 0.0

            c_tot = int(cli_oi.get("fut_idx_long", 0)) + int(cli_oi.get("fut_idx_short", 0))
            c_ratio = round((int(cli_oi.get("fut_idx_long", 0)) / c_tot) * 100.0, 1) if c_tot > 0 else 0.0
            p_tot = int(pro_oi.get("fut_idx_long", 0)) + int(pro_oi.get("fut_idx_short", 0))
            p_ratio = round((int(pro_oi.get("fut_idx_long", 0)) / p_tot) * 100.0, 1) if p_tot > 0 else 0.0

            entry = DailyFlowRecord(
                date=rec_date.strftime("%Y-%m-%d"),
                fii_cash_buy=float(fii_row.get("buyValue") or 0.0),
                fii_cash_sell=float(fii_row.get("sellValue") or 0.0),
                fii_cash_net=float(fii_row.get("netValue") or 0.0),
                dii_cash_buy=float(dii_row.get("buyValue") or 0.0),
                dii_cash_sell=float(dii_row.get("sellValue") or 0.0),
                dii_cash_net=float(dii_row.get("netValue") or 0.0),
                fii_index_future_long=f_long,
                fii_index_future_short=f_short,
                fii_index_future_net=f_long - f_short,
                fii_long_ratio_pct=f_ratio,
                client_long_ratio_pct=c_ratio,
                pro_long_ratio_pct=p_ratio,
                nifty_close=0.0,
            )
            self.add_flow_entry(entry)
        except Exception as e:
            logger.debug(f"Live NSE FII/DII refresh skipped: {e}")

    def get_latest_sentiment(self) -> InstitutionalSentimentSnapshot:
        """Calculate live composite institutional sentiment score and trend."""
        self.refresh_from_nse()
        if not self._history:
            return InstitutionalSentimentSnapshot(
                as_of_date=datetime.date.today().isoformat(),
                fii_cash_net_today_cr=0.0,
                dii_cash_net_today_cr=0.0,
                fii_cash_5d_net_cr=0.0,
                dii_cash_5d_net_cr=0.0,
                fii_long_ratio_pct=0.0,
                fii_long_ratio_change_pct=0.0,
                sentiment_category="DATA_UNAVAILABLE",
                composite_score=0.0,
                smart_money_bias="DATA_UNAVAILABLE",
                summary_text="Live NSE FII/DII cash and F&O participant OI feeds are currently unavailable.",
                recent_history=[],
            )

        # Sort chronological
        sorted_records = sorted(self._history, key=lambda x: x.date)
        today = sorted_records[-1]
        prev = sorted_records[-2] if len(sorted_records) > 1 else today

        # 5-day rolling net cash
        window_5d = sorted_records[-5:]
        fii_5d = sum(r.fii_cash_net for r in window_5d)
        dii_5d = sum(r.dii_cash_net for r in window_5d)

        long_ratio = today.fii_long_ratio_pct
        prev_ratio = prev.fii_long_ratio_pct
        ratio_delta = round(long_ratio - prev_ratio, 2)

        # Classify regime based on FII F&O Long Ratio + Cash Trend
        sentiment_cat, smart_bias, score, summary = self._compute_sentiment_score(
            long_ratio, today.fii_cash_net, fii_5d, dii_5d
        )

        return InstitutionalSentimentSnapshot(
            as_of_date=today.date,
            fii_cash_net_today_cr=round(today.fii_cash_net, 2),
            dii_cash_net_today_cr=round(today.dii_cash_net, 2),
            fii_cash_5d_net_cr=round(fii_5d, 2),
            dii_cash_5d_net_cr=round(dii_5d, 2),
            fii_long_ratio_pct=round(long_ratio, 1),
            fii_long_ratio_change_pct=ratio_delta,
            sentiment_category=sentiment_cat,
            composite_score=round(score, 1),
            smart_money_bias=smart_bias,
            summary_text=summary,
            recent_history=[asdict(r) for r in sorted_records[-10:]]
        )

    def _compute_sentiment_score(
        self,
        long_ratio: float,
        fii_today: float,
        fii_5d: float,
        dii_5d: float
    ) -> tuple[str, str, float, str]:
        """Compute institutional sentiment category, bias, score (-100 to 100), and text."""
        # 1. Base score from FII Long Ratio (0% -> -100, 50% -> 0, 100% -> +100)
        ratio_component = (long_ratio - 50.0) * 2.0  # -100 to +100

        # 2. Cash component (-50 to +50 based on 5-day flow)
        cash_component = max(-50.0, min(50.0, fii_5d / 200.0))

        # 3. Composite score (-100 to +100)
        composite = (ratio_component * 0.65) + (cash_component * 0.35)
        composite = max(-100.0, min(100.0, composite))

        # Regime classifications
        if long_ratio < 22.0:
            category = "CAPITULATION_BOTTOM"
            bias = "CONTRARIAN_LONG"
            summary = (
                f"FII Long Exposure at extreme low ({long_ratio:.1f}%). "
                "Historically, Indian markets stage sharp mean-reversion rallies from this exhaustion zone."
            )
        elif long_ratio > 70.0:
            category = "EXTREME_BULLISH"
            bias = "DISTRIBUTION" if fii_today < -1000 else "ACCUMULATION"
            summary = (
                f"FII Index Futures positioning highly crowded ({long_ratio:.1f}% Long). "
                "Watch for profit booking if cash flow turns negative."
            )
        elif long_ratio >= 55.0:
            category = "BULLISH"
            bias = "ACCUMULATION"
            summary = f"FIIs net long at {long_ratio:.1f}% with supportive domestic DII buying (₹{dii_5d:,.0f} Cr 5D)."
        elif long_ratio <= 38.0:
            category = "BEARISH"
            bias = "DISTRIBUTION"
            summary = f"FIIs heavily short ({long_ratio:.1f}% Long ratio) and net sellers (₹{fii_5d:,.0f} Cr 5D)."
        else:
            category = "NEUTRAL"
            bias = "NEUTRAL"
            summary = f"Institutional positioning balanced ({long_ratio:.1f}% Long). DIIs absorption steady."

        return category, bias, composite, summary

    def add_flow_entry(self, entry: DailyFlowRecord) -> None:
        """Add or update a daily record."""
        self._history = [r for r in self._history if r.date != entry.date]
        self._history.append(entry)
        self._history = sorted(self._history, key=lambda x: x.date)
        self._save_cache(self._history)
