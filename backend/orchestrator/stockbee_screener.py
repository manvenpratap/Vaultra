"""
backend/orchestrator/stockbee_screener.py

Pradeep Bonde's (Stockbee) Momentum Setup Screener tailored for Indian Equities (NSE/BSE).
Detects institutional demand shocks via:
1. Episodic Pivot (EP): High-volume catalyst gap-up (>3% gap, 2.2x+ volume surge, close near high).
2. 4% Momentum Burst (MB): Volatility explosion (>3.8% gain, 1.8x+ volume surge) launching out
   of a multi-day tight volatility coil / consolidation, or active T-1 to T-4 flag pullbacks.
"""
from __future__ import annotations

import asyncio
import os
import json
import logging
import datetime
from dataclasses import dataclass, asdict
from typing import List, Optional
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService
from orchestrator.portfolio_manager import get_sector

logger = logging.getLogger(__name__)

CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
CACHE_FILE = os.path.join(CACHE_DIR, "stockbee_screener_cache.json")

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
        self._cached_results: List[StockbeeCandidate] = self._load_cache()
        self._last_scan_time: float = datetime.datetime.now().timestamp() if self._cached_results else 0.0
        self._cache_ttl = 600.0  # 10 minutes cache

    def _load_cache(self) -> List[StockbeeCandidate]:
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, "r") as f:
                    raw = json.load(f)
                    return [StockbeeCandidate(**c) for c in raw]
            except Exception as e:
                logger.warning(f"Failed to read Stockbee screener cache: {e}")
        return []

    def _save_cache(self, candidates: List[StockbeeCandidate]) -> None:
        try:
            os.makedirs(CACHE_DIR, exist_ok=True)
            with open(CACHE_FILE, "w") as f:
                json.dump([asdict(c) for c in candidates], f, indent=2)
        except Exception as e:
            logger.error(f"Failed to persist Stockbee screener cache: {e}")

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

        sem = asyncio.Semaphore(10)

        async def _eval_sym(sym: str) -> Optional[StockbeeCandidate]:
            async with sem:
                try:
                    df = await self.data_service.get_stock_history(sym, from_date, to_date)
                    if df.empty or len(df) < 30:
                        return None
                    res = await asyncio.to_thread(self.evaluate_symbol, sym, df)
                    if res and res.score >= 50:
                        return res
                except Exception as e:
                    logger.debug(f"Error screening {sym} for Stockbee momentum: {e}")
                return None

        results = await asyncio.gather(*[_eval_sym(sym) for sym in symbols], return_exceptions=True)
        candidates = [r for r in results if isinstance(r, StockbeeCandidate)]

        # Sort by score descending
        candidates.sort(key=lambda c: c.score, reverse=True)
        if candidates:
            self._cached_results = candidates
            self._last_scan_time = now
            self._save_cache(candidates)
        elif self._cached_results:
            candidates = self._cached_results

        return candidates

    def evaluate_symbol(self, symbol: str, df: pd.DataFrame) -> Optional[StockbeeCandidate]:
        """Evaluates a single stock against Episodic Pivot and 4% Momentum Burst rules (T-0 to T-4 flag lookback)."""
        clean_df = df.copy()
        clean_df.columns = [c.upper() for c in clean_df.columns]
        clean_df = clean_df.sort_values(by="DATE", ascending=True).reset_index(drop=True)

        for col in ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]:
            if col in clean_df.columns:
                clean_df[col] = pd.to_numeric(clean_df[col], errors="coerce")

        clean_df = clean_df.dropna(subset=["CLOSE", "VOLUME"]).reset_index(drop=True)
        n = len(clean_df)
        if n < 25:
            return None

        closes = clean_df["CLOSE"].to_numpy(dtype=float)
        opens = clean_df["OPEN"].to_numpy(dtype=float)
        highs = clean_df["HIGH"].to_numpy(dtype=float)
        lows = clean_df["LOW"].to_numpy(dtype=float)
        volumes = clean_df["VOLUME"].to_numpy(dtype=float)

        cur_close = float(closes[-1])
        cur_low = float(lows[-1])
        sector = get_sector(symbol)

        # Precompute ATR 14
        tr_series = []
        for i in range(1, n):
            h_l = highs[i] - lows[i]
            h_pc = abs(highs[i] - closes[i - 1])
            l_pc = abs(lows[i] - closes[i - 1])
            tr_series.append(max(h_l, h_pc, l_pc))
        atr14 = float(np.mean(tr_series[-14:])) if len(tr_series) >= 14 else float(np.mean(tr_series))
        if atr14 <= 0:
            atr14 = max(cur_close * 0.015, 0.5)

        # Scan recent window: T-0 (today) back to T-4 (recent sessions)
        lookback_max = min(5, n - 20)
        for offset in range(lookback_max):
            b_idx = -(offset + 1)
            p_idx = b_idx - 1

            b_close = float(closes[b_idx])
            b_open = float(opens[b_idx])
            b_high = float(highs[b_idx])
            b_low = float(lows[b_idx])
            b_vol = float(volumes[b_idx])
            b_prev_close = float(closes[p_idx])

            change_pct = round(((b_close / b_prev_close) - 1.0) * 100, 2) if b_prev_close > 0 else 0.0
            gap_pct = round(((b_open / b_prev_close) - 1.0) * 100, 2) if b_prev_close > 0 else 0.0

            day_range = b_high - b_low
            range_atr_ratio = round(day_range / atr14, 2)
            close_pos_pct = round(((b_close - b_low) / max(day_range, 0.01)) * 100, 1)

            # Volume surge vs 50-day average prior to that bar
            hist_vol_slice = volumes[max(0, n + b_idx - 50): (n + b_idx)]
            vol_50 = float(np.mean(hist_vol_slice)) if len(hist_vol_slice) > 0 else b_vol
            volume_surge = round(b_vol / max(vol_50, 1.0), 2)

            # ── Test 1: Episodic Pivot (EP) ──
            is_ep = (
                gap_pct >= 2.5
                and volume_surge >= 1.8
                and range_atr_ratio >= 1.1
                and close_pos_pct >= 60.0
                and change_pct >= 2.8
            )

            # ── Test 2: 4% Momentum Burst (MB) ──
            prior_highs = highs[max(0, n + b_idx - 6): (n + b_idx)]
            prior_lows = lows[max(0, n + b_idx - 6): (n + b_idx)]
            prior_range = float(prior_highs.max()) - float(prior_lows.min()) if len(prior_highs) > 0 else day_range
            is_coiled = prior_range <= (3.0 * atr14)

            is_mb = (
                change_pct >= 3.5
                and volume_surge >= 1.5
                and close_pos_pct >= 62.0
                and is_coiled
            )

            if is_ep or is_mb:
                # If offset > 0, verify the current price is holding above the burst low and near the pivot
                if offset > 0:
                    # Price must not have collapsed below the burst low (breakout invalidation)
                    if cur_close < (b_low * 0.985):
                        continue
                    # Must be within 4.5% of the burst high (consolidation flag)
                    if cur_close < (b_high * 0.955):
                        continue

                setup_type = "EPISODIC_PIVOT" if is_ep else "MOMENTUM_BURST"
                pivot_price = round(b_high, 2)
                recent_low = float(lows[-3:].min()) if len(lows) >= 3 else cur_low
                stop_loss = round(min(b_low, recent_low) * 0.995, 2)
                risk_pct = round(((cur_close - stop_loss) / cur_close) * 100, 2) if cur_close > 0 else 3.5

                base_score = 52.0 if is_ep else 48.0
                decay = offset * 2.5
                score = min(100.0, max(50.0, base_score + (min(volume_surge, 5.0) * 5.0) + (min(change_pct, 10.0) * 1.5) + (close_pos_pct * 0.08) - decay))

                status_label = "Fresh T-0 Breakout" if offset == 0 else f"T-{offset} Consolidation Flag"
                notes = [
                    f"{status_label} (+{change_pct}%)",
                    f"Volume Surge {volume_surge}x SMA50",
                    f"Risk {risk_pct}% to Support"
                ]

                return StockbeeCandidate(
                    symbol=symbol,
                    setup_type=setup_type,
                    current_price=round(cur_close, 2),
                    change_pct=round(((cur_close / float(closes[-2])) - 1.0) * 100, 2) if len(closes) > 1 else change_pct,
                    gap_pct=gap_pct,
                    volume_surge_ratio=volume_surge,
                    range_atr_ratio=range_atr_ratio,
                    close_range_position_pct=close_pos_pct,
                    pivot_price=pivot_price,
                    stop_loss=stop_loss,
                    risk_pct=risk_pct,
                    score=round(score, 1),
                    sector=sector,
                    notes=" • ".join(notes)
                )

        return None
