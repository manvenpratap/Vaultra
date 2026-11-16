"""
backend/orchestrator/stockbee_screener.py

Pradeep Bonde's (Stockbee) Momentum Setup Screener tailored for Indian Equities (NSE/BSE).
Detects institutional demand shocks via:
1. Episodic Pivot (EP): High-volume catalyst gap-up (>3% gap, 3x+ volume surge, close near high).
2. 4% Momentum Burst (MB): Sudden volatility explosion (>4% gain, 2x+ volume surge) launching out
   of a multi-day tight volatility coil / consolidation.
"""
from __future__ import annotations

import logging
import datetime
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService
from orchestrator.portfolio_manager import get_sector

logger = logging.getLogger(__name__)

@dataclass
class StockbeeCandidate:
    symbol: str
    setup_type: str  # "EPISODIC_PIVOT" | "MOMENTUM_BURST"
    current_price: float
    change_pct: float
    gap_pct: float
    volume_surge_ratio: float
    range_atr_ratio: float
    close_range_position_pct: float
    pivot_price: float
    stop_loss: float
    risk_pct: float
    score: float  # 0 to 100
    sector: str
    notes: str

class StockbeeIndianScreener:
    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cached_results: List[StockbeeCandidate] = []
        self._last_scan_time: float = 0.0
        self._cache_ttl = 600.0  # 10 minutes cache

    async def scan_universe(
        self,
        symbols: Optional[List[str]] = None,
        force_refresh: bool = False
    ) -> List[StockbeeCandidate]:
        """Scans the universe and returns high-probability Stockbee setups."""
        now = datetime.datetime.now().timestamp()
        if not force_refresh and self._cached_results and (now - self._last_scan_time) < self._cache_ttl:
            return self._cached_results

        if not symbols:
            from orchestrator.ai_engine import SCAN_SYMBOLS
            symbols = SCAN_SYMBOLS

        candidates: List[StockbeeCandidate] = []
        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=120)  # ~80 trading sessions

        for sym in symbols:
            try:
                df = await self.data_service.get_stock_history(sym, from_date, to_date)
                if df.empty or len(df) < 30:
                    continue

                res = self.evaluate_symbol(sym, df)
                if res and res.score >= 50:
                    candidates.append(res)
            except Exception as e:
                logger.debug(f"Error screening {sym} for Stockbee momentum: {e}")
                continue

        # Sort by score descending
        candidates.sort(key=lambda c: c.score, reverse=True)
        self._cached_results = candidates
        self._last_scan_time = now
        return candidates

    def evaluate_symbol(self, symbol: str, df: pd.DataFrame) -> Optional[StockbeeCandidate]:
        """Evaluates a single stock against Episodic Pivot and 4% Momentum Burst rules."""
        clean_df = df.copy()
        clean_df.columns = [c.upper() for c in clean_df.columns]
        clean_df = clean_df.sort_values(by="DATE", ascending=True).reset_index(drop=True)

        for col in ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]:
            if col in clean_df.columns:
                clean_df[col] = pd.to_numeric(clean_df[col], errors="coerce")

        clean_df = clean_df.dropna(subset=["CLOSE", "VOLUME"]).reset_index(drop=True)
        n = len(clean_df)
        if n < 20:
            return None

        closes = clean_df["CLOSE"].to_numpy(dtype=float)
        opens = clean_df["OPEN"].to_numpy(dtype=float)
        highs = clean_df["HIGH"].to_numpy(dtype=float)
        lows = clean_df["LOW"].to_numpy(dtype=float)
        volumes = clean_df["VOLUME"].to_numpy(dtype=float)

        cur_close = float(closes[-1])
        cur_open = float(opens[-1])
        cur_high = float(highs[-1])
        cur_low = float(lows[-1])
        cur_vol = float(volumes[-1])

        prev_close = float(closes[-2])
        prev_vol = float(volumes[-2]) if n > 2 else cur_vol

        # Key changes
        change_pct = round(((cur_close / prev_close) - 1.0) * 100, 2) if prev_close > 0 else 0.0
        gap_pct = round(((cur_open / prev_close) - 1.0) * 100, 2) if prev_close > 0 else 0.0

        # ATR 14 calculation
        tr_series = []
        for i in range(1, n):
            h_l = highs[i] - lows[i]
            h_pc = abs(highs[i] - closes[i - 1])
            l_pc = abs(lows[i] - closes[i - 1])
            tr_series.append(max(h_l, h_pc, l_pc))
        atr14 = float(np.mean(tr_series[-14:])) if len(tr_series) >= 14 else float(np.mean(tr_series))
        if atr14 <= 0:
            atr14 = max(cur_close * 0.015, 0.5)

        day_range = cur_high - cur_low
        range_atr_ratio = round(day_range / atr14, 2)

        # Close position in day's range (0% at day low, 100% at day high)
        close_pos_pct = round(((cur_close - cur_low) / max(day_range, 0.01)) * 100, 1)

        # 50-day average volume
        vol_50 = float(pd.Series(volumes).rolling(min(50, n)).mean().iloc[-1])
        volume_surge = round(cur_vol / max(vol_50, 1.0), 2)

        sector = get_sector(symbol)

        # ── Test 1: Episodic Pivot (EP) ──────────────────────────────────────
        # Gap >= 3.0%, Volume surge >= 2.5x, Range >= 1.2x ATR, Close in top 35% of range
        is_ep = (
            gap_pct >= 2.8
            and volume_surge >= 2.2
            and range_atr_ratio >= 1.2
            and close_pos_pct >= 65.0
            and change_pct >= 3.0
        )

        if is_ep:
            pivot_price = round(cur_high, 2)
            stop_loss = round(cur_low * 0.995, 2)  # Low of the day with 0.5% buffer
            risk_pct = round(((cur_close - stop_loss) / cur_close) * 100, 2) if cur_close > 0 else 3.5

            ep_score = min(100.0, 50.0 + (min(volume_surge, 6.0) * 5.0) + (min(gap_pct, 10.0) * 1.5) + (close_pos_pct * 0.1))
            notes = [
                f"Episodic Pivot Gap +{gap_pct}%",
                f"Volume Surge {volume_surge}x SMA50",
                f"Range {range_atr_ratio}x ATR",
                f"Close {close_pos_pct}% near High"
            ]

            return StockbeeCandidate(
                symbol=symbol,
                setup_type="EPISODIC_PIVOT",
                current_price=round(cur_close, 2),
                change_pct=change_pct,
                gap_pct=gap_pct,
                volume_surge_ratio=volume_surge,
                range_atr_ratio=range_atr_ratio,
                close_range_position_pct=close_pos_pct,
                pivot_price=pivot_price,
                stop_loss=stop_loss,
                risk_pct=risk_pct,
                score=round(ep_score, 1),
                sector=sector,
                notes=" • ".join(notes)
            )

        # ── Test 2: 4% Momentum Burst (MB) ───────────────────────────────────
        # Change >= 3.8% (typically 4%), Volume surge >= 1.8x, Close in top 30% of range
        # Prior 3 to 7 sessions had narrow range (volatility coil)
        prior_window = min(n - 1, 5)
        if prior_window >= 3:
            prior_highs = highs[-(prior_window + 1):-1]
            prior_lows = lows[-(prior_window + 1):-1]
            prior_range = float(prior_highs.max()) - float(prior_lows.min())
            is_coiled = prior_range <= (2.5 * atr14)
        else:
            is_coiled = True

        is_mb = (
            change_pct >= 3.8
            and volume_surge >= 1.8
            and close_pos_pct >= 68.0
            and is_coiled
        )

        if is_mb:
            pivot_price = round(cur_high, 2)
            # Stop loss is low of today or low of recent consolidation
            recent_low = float(lows[-3:].min()) if len(lows) >= 3 else cur_low
            stop_loss = round(min(cur_low, recent_low) * 0.995, 2)
            risk_pct = round(((cur_close - stop_loss) / cur_close) * 100, 2) if cur_close > 0 else 4.0

            mb_score = min(100.0, 45.0 + (min(volume_surge, 5.0) * 6.0) + (min(change_pct, 12.0) * 1.5) + (close_pos_pct * 0.1))
            notes = [
                f"4% Momentum Burst +{change_pct}%",
                f"Volume Surge {volume_surge}x SMA50",
                "Breakout from Coiled Base",
                f"Strong Close ({close_pos_pct}%)"
            ]

            return StockbeeCandidate(
                symbol=symbol,
                setup_type="MOMENTUM_BURST",
                current_price=round(cur_close, 2),
                change_pct=change_pct,
                gap_pct=gap_pct,
                volume_surge_ratio=volume_surge,
                range_atr_ratio=range_atr_ratio,
                close_range_position_pct=close_pos_pct,
                pivot_price=pivot_price,
                stop_loss=stop_loss,
                risk_pct=risk_pct,
                score=round(mb_score, 1),
                sector=sector,
                notes=" • ".join(notes)
            )

        return None
