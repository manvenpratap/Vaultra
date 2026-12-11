"""
backend/orchestrator/vcp_screener.py

Mark Minervini's Volatility Contraction Pattern (VCP) Screener adapted for
Indian Equities (NSE/BSE).

Detects Stage 2 institutional momentum leaders forming progressively tighter
consolidation bases with contracting volatility and volume dry-up near pivot points.
"""
from __future__ import annotations

import asyncio
import os
import json
import logging
import datetime
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService
from orchestrator.portfolio_manager import get_sector

logger = logging.getLogger(__name__)

CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
CACHE_FILE = os.path.join(CACHE_DIR, "vcp_screener_cache.json")

@dataclass
class Contraction:
    number: int
    depth_pct: float
    length_days: int
    high_price: float
    low_price: float

@dataclass
class VCPCandidate:
    symbol: str
    sector: str
    current_price: float
    change_pct: float
    score: float  # 0 to 100
    valid_vcp: bool
    execution_state: str  # "PRE_BREAKOUT" | "BREAKING_OUT" | "BASE_FORMING" | "EXTENDED"
    pivot_price: float
    stop_loss: float
    risk_pct: float
    num_contractions: int
    contractions: List[Dict[str, Any]]
    stage2_passed: bool
    volume_dryup: bool
    rs_estimate: float
    notes: str
    target_price: Optional[float] = None

class IndianVCPScreener:
    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cached_results: List[VCPCandidate] = self._load_cache()
        self._last_scan_time: float = datetime.datetime.now().timestamp() if self._cached_results else 0.0
        self._cache_ttl = 600.0  # 10 minutes cache

    def _load_cache(self) -> List[VCPCandidate]:
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, "r") as f:
                    raw = json.load(f)
                    return [VCPCandidate(**c) for c in raw]
            except Exception as e:
                logger.warning(f"Failed to read VCP screener cache: {e}")
        return []

    def _save_cache(self, candidates: List[VCPCandidate]) -> None:
        try:
            os.makedirs(CACHE_DIR, exist_ok=True)
            with open(CACHE_FILE, "w") as f:
                json.dump([asdict(c) for c in candidates], f, indent=2)
        except Exception as e:
            logger.error(f"Failed to persist VCP screener cache: {e}")

    async def scan_universe(
        self,
        symbols: Optional[List[str]] = None,
        force_refresh: bool = False
    ) -> List[VCPCandidate]:
        """Scans the universe and returns valid/high-potential VCP candidates."""
        now = datetime.datetime.now().timestamp()
        if not force_refresh and self._cached_results and (now - self._last_scan_time) < self._cache_ttl:
            return self._cached_results

        if not symbols:
            from orchestrator.ai_engine import SCAN_SYMBOLS
            symbols = SCAN_SYMBOLS

        candidates: List[VCPCandidate] = []
        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=280)  # Need ~200 trading sessions

        sem = asyncio.Semaphore(10)

        async def _eval_sym(sym: str) -> Optional[VCPCandidate]:
            async with sem:
                try:
                    df = await self.data_service.get_stock_history(sym, from_date, to_date)
                    if df.empty or len(df) < 60:
                        return None
                    res = await asyncio.to_thread(self.evaluate_symbol, sym, df)
                    if res and res.score >= 50:
                        return res
                except Exception as e:
                    logger.debug(f"Error screening {sym} for VCP: {e}")
                return None

        results = await asyncio.gather(*[_eval_sym(sym) for sym in symbols], return_exceptions=True)
        candidates = [r for r in results if isinstance(r, VCPCandidate)]

        # Sort by score descending (highest quality VCP first)
        candidates.sort(key=lambda c: (c.valid_vcp, c.score), reverse=True)
        if candidates:
            self._cached_results = candidates
            self._last_scan_time = now
            self._save_cache(candidates)
        elif self._cached_results:
            # Keep previous valid cache if transient network failure yielded 0
            candidates = self._cached_results

        return candidates

    def evaluate_symbol(self, symbol: str, df: pd.DataFrame) -> Optional[VCPCandidate]:
        """Evaluates a single stock for Minervini Stage 2 and VCP pattern."""
        clean_df = df.copy()
        clean_df.columns = [c.upper() for c in clean_df.columns]
        clean_df = clean_df.sort_values(by="DATE", ascending=True).reset_index(drop=True)

        for col in ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]:
            if col in clean_df.columns:
                clean_df[col] = pd.to_numeric(clean_df[col], errors="coerce")

        clean_df = clean_df.dropna(subset=["CLOSE", "VOLUME"]).reset_index(drop=True)
        n = len(clean_df)
        if n < 50:
            return None

        closes = clean_df["CLOSE"].to_numpy(dtype=float)
        highs = clean_df["HIGH"].to_numpy(dtype=float)
        lows = clean_df["LOW"].to_numpy(dtype=float)
        volumes = clean_df["VOLUME"].to_numpy(dtype=float)

        current_price = float(closes[-1])
        prev_close = float(closes[-2]) if n > 1 else current_price
        change_pct = round(((current_price / prev_close) - 1.0) * 100, 2) if prev_close > 0 else 0.0

        # ── 1. Minervini Stage 2 Trend Template Gate ─────────────────────────
        sma50 = float(np.mean(closes[-min(50, n):]))
        sma150 = float(np.mean(closes[-min(150, n):]))
        sma200 = float(np.mean(closes[-min(200, n):]))

        # 200 SMA slope over last 20 sessions
        if n >= 40:
            past_closes = closes[:-20]
            sma200_past = float(np.mean(past_closes[-min(200, len(past_closes)):]))
            sma200_slope_positive = sma200 >= sma200_past
        else:
            sma200_slope_positive = True

        # 52-week High and Low
        lookback_1y = min(n, 250)
        year_high = float(highs[-lookback_1y:].max())
        year_low = float(lows[-lookback_1y:].min())

        pct_off_high = ((year_high - current_price) / year_high) * 100 if year_high > 0 else 0
        pct_above_low = ((current_price - year_low) / year_low) * 100 if year_low > 0 else 0

        # 7-point criteria test
        criteria_met = [
            current_price > sma150,
            current_price > sma200,
            sma150 > sma200,
            sma200_slope_positive,
            current_price > sma50,
            pct_off_high <= 28.0,       # Within ~25-28% of 52-week high
            pct_above_low >= 25.0       # At least 25% above 52-week low
        ]
        stage2_score = float((sum(criteria_met) / len(criteria_met)) * 100)
        stage2_passed = stage2_score >= 70.0

        # ── 2. ATR & ZigZag Contraction Detection ───────────────────────────
        contractions, pivot_price, structural_stop_loss = self._detect_contractions(clean_df)
        num_contractions = len(contractions)

        # Anchor tactical VCP stop-loss to tight right-side contraction (10d swing low / 1.5*ATR),
        # capped at Minervini's ~10% max pivot risk so wide 30d base sweeps don't project +80% 2.5R targets
        tr_tail = (highs[-min(14, n):] - lows[-min(14, n):])
        atr14 = float(np.mean(tr_tail)) if len(tr_tail) > 0 else current_price * 0.02
        tight_low_10 = float(lows[-min(10, n):].min()) * 0.995
        price_anchor = min(pivot_price, current_price) if pivot_price > 0 and current_price > 0 else (pivot_price or current_price)
        tactical_floor = min(tight_low_10, price_anchor - 1.5 * atr14)
        stop_loss = round(max(structural_stop_loss, tactical_floor, price_anchor * 0.90), 2)
        if stop_loss >= price_anchor * 0.99:
            stop_loss = round(max(structural_stop_loss, price_anchor * 0.92), 2)

        # Tactical 2.5R target capped by conservative 9% breakout risk (Minervini +15–28% 2–8w window)
        swing_risk = min(max(0.0, pivot_price - stop_loss), pivot_price * 0.09)
        target_price = round(pivot_price + 2.5 * swing_risk, 2)
        if current_price > 0 and current_price < pivot_price * 0.92:
            target_price = round(min(target_price, current_price * 1.28), 2)

        # ── 3. Volume Contraction Test ──────────────────────────────────────
        vol_50_avg = float(np.mean(volumes[-min(50, n):]))
        vol_recent_avg = float(np.mean(volumes[-min(5, n):]))
        volume_dryup = vol_recent_avg <= (vol_50_avg * 1.15)  # Recent volume dried up below/near 50 SMA

        # ── 4. Validity & Execution State ───────────────────────────────────
        valid_vcp = False
        notes = []

        if stage2_passed:
            notes.append("Stage 2 Uptrend confirmed")
        else:
            notes.append("Stage 2 Partial/Lagging")

        if num_contractions >= 2:
            # Check progressive contraction depth tightening
            is_contracting = True
            for i in range(1, len(contractions)):
                if contractions[i].depth_pct > (contractions[i - 1].depth_pct * 1.05):
                    is_contracting = False
                    break

            if is_contracting:
                valid_vcp = True
                notes.append(f"{num_contractions}T Contractions Tightening")
            else:
                notes.append(f"{num_contractions}T Base forming (Irregular decay)")
        else:
            notes.append("Consolidation base maturing")

        if volume_dryup:
            notes.append("Volume Dry-up active")

        # Execution State
        risk_pct = round(((pivot_price - stop_loss) / pivot_price) * 100, 2) if pivot_price > 0 else 5.0
        distance_to_pivot_pct = ((current_price / pivot_price) - 1.0) * 100 if pivot_price > 0 else 0.0

        if distance_to_pivot_pct > 3.0:
            execution_state = "EXTENDED"
            notes.append("Extended >3% from pivot")
        elif distance_to_pivot_pct >= 0.0:
            execution_state = "BREAKING_OUT"
            notes.append("Breakout in progress")
        elif distance_to_pivot_pct >= -2.5:
            execution_state = "PRE_BREAKOUT"
            notes.append("Pre-breakout watch (<2.5% to pivot)")
        else:
            execution_state = "BASE_FORMING"
            notes.append(f"{abs(distance_to_pivot_pct):.1f}% below pivot")

        # Composite VCP Score (0-100)
        vcp_score = (stage2_score * 0.40) + (35.0 if valid_vcp else 15.0) + (15.0 if volume_dryup else 5.0)
        if execution_state in ["PRE_BREAKOUT", "BREAKING_OUT"]:
            vcp_score += 10.0
        final_depth = contractions[-1].depth_pct if contractions else 0.0
        if final_depth > 18.0:
            vcp_score -= 10.0
        vcp_score = float(min(100.0, max(0.0, round(vcp_score, 1))))

        sector = get_sector(symbol)
        rs_estimate = min(99.0, max(10.0, round(50.0 + (change_pct * 3.0) + (pct_above_low * 0.3), 1)))

        return VCPCandidate(
            symbol=symbol,
            sector=sector,
            current_price=round(current_price, 2),
            change_pct=change_pct,
            score=vcp_score,
            valid_vcp=valid_vcp,
            execution_state=execution_state,
            pivot_price=round(pivot_price, 2),
            stop_loss=round(stop_loss, 2),
            risk_pct=risk_pct,
            num_contractions=num_contractions,
            contractions=[asdict(c) for c in contractions],
            stage2_passed=stage2_passed,
            volume_dryup=volume_dryup,
            rs_estimate=rs_estimate,
            notes=" • ".join(notes),
            target_price=target_price,
        )

    def _detect_contractions(self, df: pd.DataFrame) -> Tuple[List[Contraction], float, float]:
        """Identifies successive contraction waves using swing highs and lows."""
        closes = df["CLOSE"].to_numpy(dtype=float)
        highs = df["HIGH"].to_numpy(dtype=float)
        lows = df["LOW"].to_numpy(dtype=float)
        n = len(df)

        lookback = min(n, 90)
        sub_highs = highs[-lookback:]
        sub_lows = lows[-lookback:]
        current_price = closes[-1]

        # Simple robust swing identification across the base
        # Split the lookback window into 3 segments to measure volatility decay
        seg_len = lookback // 3
        contractions: List[Contraction] = []

        for seg_idx in range(3):
            start = seg_idx * seg_len
            end = (seg_idx + 1) * seg_len if seg_idx < 2 else lookback
            seg_h = float(sub_highs[start:end].max())
            seg_l = float(sub_lows[start:end].min())
            depth = ((seg_h - seg_l) / seg_h) * 100 if seg_h > 0 else 0

            contractions.append(
                Contraction(
                    number=seg_idx + 1,
                    depth_pct=round(depth, 1),
                    length_days=end - start,
                    high_price=round(seg_h, 2),
                    low_price=round(seg_l, 2)
                )
            )

        # Pivot price is the highest swing high in the final contraction wave
        final_seg = contractions[-1]
        pivot_price = final_seg.high_price if final_seg.high_price > 0 else current_price * 1.02
        stop_loss = final_seg.low_price if final_seg.low_price > 0 else current_price * 0.95

        return contractions, pivot_price, stop_loss
