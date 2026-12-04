"""
backend/orchestrator/smc_engine.py - Smart Money Concepts (SMC) & Institutional Order Block Engine.

Capabilities:
  - Vectorized Swing High & Swing Low detection
  - Institutional Displacement analysis (ATR-based body expansion + volume surge)
  - Bullish & Bearish Order Block (OB) identification with mitigation tracking
  - Fair Value Gap (FVG) / Imbalance detection with fill percentage tracking
  - Market Structure dynamics: Break of Structure (BOS) & Change of Character (CHoCH)
  - Liquidity Pools: Equal Highs (EQH) and Equal Lows (EQL)
  - Quantitative Setup Scoring (0-100) and Multi-Symbol Scanner
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, asdict, field
from typing import List, Dict, Any, Optional, Tuple
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

# Default active NSE F&O universe for institutional scanning
DEFAULT_FO_UNIVERSE = [
    "NIFTY 50",
    "BANKNIFTY",
    "RELIANCE",
    "HDFCBANK",
    "ICICIBANK",
    "INFY",
    "TCS",
    "SBIN",
    "BHARTIARTL",
    "ITC",
    "LT",
    "KOTAKBANK",
    "AXISBANK",
    "BAJFINANCE",
    "TATAMOTORS",
    "MARUTI",
    "SUNPHARMA",
    "TITAN",
    "TATASTEEL",
    "JSWSTEEL",
    "ADANIENT",
    "HCLTECH",
    "NTPC",
    "POWERGRID",
    "M&M",
]


@dataclass
class OrderBlock:
    id: str
    symbol: str
    direction: str  # 'BULLISH' (Demand) | 'BEARISH' (Supply)
    high: float
    low: float
    bar_index: int
    timestamp: str
    displacement_ratio: float
    volume_ratio: float
    mitigated: bool
    mitigated_bar_index: Optional[int] = None
    touch_count: int = 0
    score: float = 75.0


@dataclass
class FairValueGap:
    id: str
    symbol: str
    direction: str  # 'BULLISH' | 'BEARISH'
    top: float
    bottom: float
    bar_index: int
    timestamp: str
    mitigated: bool
    fill_pct: float = 0.0
    score: float = 70.0
    lifecycle: str = "UNTOUCHED"  # 'UNTOUCHED' | 'TOUCHED' | 'FILLED'


@dataclass
class LiquiditySweep:
    id: str
    symbol: str
    direction: str  # 'BULLISH' | 'BEARISH'
    level_name: str  # 'PDH' | 'PDL' | 'ORH' | 'ORL' | 'SWING_HIGH' | 'SWING_LOW'
    swept_level: float
    sweep_extreme: float
    close_price: float
    bar_index: int
    timestamp: str
    volume_ratio: float = 1.0
    score: float = 78.0


@dataclass
class StructurePoint:
    type: str  # 'SWING_HIGH' | 'SWING_LOW' | 'BOS' | 'CHOCH'
    direction: str  # 'BULLISH' | 'BEARISH'
    price: float
    bar_index: int
    timestamp: str
    description: str


@dataclass
class SMCAnalysisResult:
    symbol: str
    timeframe: str
    last_price: float
    order_blocks: List[Dict[str, Any]]
    fair_value_gaps: List[Dict[str, Any]]
    structure_points: List[Dict[str, Any]]
    active_setups_count: int
    top_setup_score: float
    bias: str  # 'BULLISH' | 'BEARISH' | 'NEUTRAL'
    liquidity_sweeps: List[Dict[str, Any]] = field(default_factory=list)
    vwap: Optional[float] = None
    last_structure_event: Optional[Dict[str, Any]] = None


class SMCEngine:
    """Institutional Order Block & Smart Money Concepts Engine."""

    def __init__(self, swing_lookback: int = 3, atr_multiplier: float = 1.3, volume_multiplier: float = 1.4):
        self.swing_lookback = swing_lookback
        self.atr_multiplier = atr_multiplier
        self.volume_multiplier = volume_multiplier
        self._cache: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}
        self._cache_ttl = 60.0  # 60s cache for universe scans

    def calculate_atr(self, df: pd.DataFrame, period: int = 14) -> pd.Series:
        """Calculates Average True Range."""
        high = pd.Series(df["High"], dtype=float)
        low = pd.Series(df["Low"], dtype=float)
        close = pd.Series(df["Close"], dtype=float).shift(1)
        tr1 = high - low
        tr2 = (high - close).abs()
        tr3 = (low - close).abs()
        tr_df = pd.DataFrame({"tr1": tr1, "tr2": tr2, "tr3": tr3})
        tr = pd.Series(tr_df.max(axis=1), dtype=float)
        res = tr.rolling(window=period, min_periods=1).mean()
        return pd.Series(res, dtype=float)

    def identify_swings(self, df: pd.DataFrame) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Detects confirmed swing highs and swing lows based on k-bar left and right lookback."""
        n = len(df)
        k = max(1, self.swing_lookback)
        highs: List[Dict[str, Any]] = []
        lows: List[Dict[str, Any]] = []

        if n < (2 * k + 1):
            return highs, lows

        high_vals = np.asarray(df["High"], dtype=np.float64)
        low_vals = np.asarray(df["Low"], dtype=np.float64)

        for i in range(k, n - k):
            left_highs = high_vals[i - k : i]
            right_highs = high_vals[i + 1 : i + k + 1]
            if high_vals[i] >= float(np.max(left_highs)) and high_vals[i] > float(np.max(right_highs)):
                ts = str(df.index[i]) if hasattr(df.index, "strftime") else str(df.iloc[i].get("timestamp", i))
                highs.append({
                    "bar_index": i,
                    "price": float(high_vals[i]),
                    "timestamp": ts,
                    "type": "SWING_HIGH",
                })

            left_lows = low_vals[i - k : i]
            right_lows = low_vals[i + 1 : i + k + 1]
            if low_vals[i] <= float(np.min(left_lows)) and low_vals[i] < float(np.min(right_lows)):
                ts = str(df.index[i]) if hasattr(df.index, "strftime") else str(df.iloc[i].get("timestamp", i))
                lows.append({
                    "bar_index": i,
                    "price": float(low_vals[i]),
                    "timestamp": ts,
                    "type": "SWING_LOW",
                })

        return highs, lows

    @staticmethod
    def calculate_fvg_score(
        gap_size: float,
        atr_val: float,
        displacement_vol: float,
        avg_vol: float,
        fill_pct: float,
        mitigated: bool,
        bars_ago: int,
    ) -> float:
        """Calculates dynamic institutional quality score (15.0 - 98.0) for an FVG."""
        base_score = 75.0 if not mitigated else 35.0
        adj = 0.0

        # 1. Gap Magnitude vs ATR
        gap_atr_ratio = gap_size / max(atr_val, 0.01)
        if gap_atr_ratio >= 1.5:
            adj += 10.0
        elif gap_atr_ratio >= 1.0:
            adj += 7.0
        elif gap_atr_ratio >= 0.5:
            adj += 4.0
        else:
            adj -= 3.0

        # 2. Impulse Candle Volume Multiplier
        vol_mult = displacement_vol / max(avg_vol, 1.0)
        if vol_mult >= 2.0:
            adj += 10.0
        elif vol_mult >= 1.4:
            adj += 6.0
        elif vol_mult >= 1.0:
            adj += 2.0
        else:
            adj -= 4.0

        # 3. Freshness / Retest Penetration
        if not mitigated:
            if fill_pct <= 0.0:
                adj += 5.0
            elif fill_pct <= 25.0:
                adj += 2.0
            elif fill_pct <= 50.0:
                adj += 0.0
            else:
                adj -= 8.0
        else:
            adj -= 5.0

        # 4. Recency Decay (Bar Age)
        if bars_ago <= 5:
            adj += 5.0
        elif bars_ago <= 15:
            adj += 2.0
        elif bars_ago <= 35:
            adj -= 2.0
        else:
            adj -= 6.0

        if not mitigated:
            score = min(max(base_score + adj, 55.0), 98.0)
        else:
            score = min(max(base_score + adj, 15.0), 49.0)

        return round(score, 1)

    def detect_fair_value_gaps(self, df: pd.DataFrame, symbol: str, atr_series: pd.Series) -> List[FairValueGap]:
        """Detects 3-candle Fair Value Gaps (FVG) and tracks their mitigation with dynamic scoring."""
        n = len(df)
        fvgs: List[FairValueGap] = []
        if n < 4:
            return fvgs

        highs = np.asarray(df["High"], dtype=np.float64)
        lows = np.asarray(df["Low"], dtype=np.float64)
        volumes: np.ndarray = np.asarray(df["Volume"], dtype=np.float64) if "Volume" in df.columns else np.ones(n, dtype=np.float64)
        vol_sma = np.array([float(np.mean(volumes[max(0, j - 19) : j + 1])) for j in range(n)], dtype=np.float64)

        for i in range(2, n):
            atr_val = atr_series.iloc[i] if i < len(atr_series) and not np.isnan(atr_series.iloc[i]) else (highs[i] - lows[i])
            min_gap = 0.2 * max(atr_val, 0.05)

            # Bullish FVG: Low of candle i > High of candle i-2
            if lows[i] > highs[i - 2] + min_gap:
                gap_top = float(lows[i])
                gap_bottom = float(highs[i - 2])
                ts = str(df.index[i - 1]) if hasattr(df.index, "strftime") else str(df.iloc[i - 1].get("timestamp", i - 1))

                # Check mitigation in subsequent bars
                mitigated = False
                fill_pct = 0.0
                if i < n - 1:
                    subsequent_lows = np.asarray(lows[i + 1 :], dtype=np.float64)
                    lowest_after = float(np.min(subsequent_lows))
                    if lowest_after <= gap_bottom:
                        mitigated = True
                        fill_pct = 100.0
                    elif lowest_after < gap_top:
                        fill_pct = round(float((gap_top - lowest_after) / (gap_top - gap_bottom) * 100), 1)
                        if fill_pct >= 80.0:
                            mitigated = True

                score = self.calculate_fvg_score(
                    gap_size=gap_top - gap_bottom,
                    atr_val=atr_val,
                    displacement_vol=float(volumes[i - 1]),
                    avg_vol=float(vol_sma[i - 1]),
                    fill_pct=fill_pct,
                    mitigated=mitigated,
                    bars_ago=(n - 1) - (i - 1),
                )
                lifecycle = "FILLED" if (mitigated or fill_pct >= 80.0) else ("TOUCHED" if fill_pct > 0.0 else "UNTOUCHED")
                fvgs.append(FairValueGap(
                    id=f"fvg_bull_{symbol}_{i-1}",
                    symbol=symbol,
                    direction="BULLISH",
                    top=gap_top,
                    bottom=gap_bottom,
                    bar_index=i - 1,
                    timestamp=ts,
                    mitigated=mitigated,
                    fill_pct=fill_pct,
                    score=score,
                    lifecycle=lifecycle,
                ))

            # Bearish FVG: High of candle i < Low of candle i-2
            elif highs[i] < lows[i - 2] - min_gap:
                gap_top = float(lows[i - 2])
                gap_bottom = float(highs[i])
                ts = str(df.index[i - 1]) if hasattr(df.index, "strftime") else str(df.iloc[i - 1].get("timestamp", i - 1))

                # Check mitigation in subsequent bars
                mitigated = False
                fill_pct = 0.0
                if i < n - 1:
                    subsequent_highs = np.asarray(highs[i + 1 :], dtype=np.float64)
                    highest_after = float(np.max(subsequent_highs))
                    if highest_after >= gap_top:
                        mitigated = True
                        fill_pct = 100.0
                    elif highest_after > gap_bottom:
                        fill_pct = round(float((highest_after - gap_bottom) / (gap_top - gap_bottom) * 100), 1)
                        if fill_pct >= 80.0:
                            mitigated = True

                score = self.calculate_fvg_score(
                    gap_size=gap_top - gap_bottom,
                    atr_val=atr_val,
                    displacement_vol=float(volumes[i - 1]),
                    avg_vol=float(vol_sma[i - 1]),
                    fill_pct=fill_pct,
                    mitigated=mitigated,
                    bars_ago=(n - 1) - (i - 1),
                )
                lifecycle = "FILLED" if (mitigated or fill_pct >= 80.0) else ("TOUCHED" if fill_pct > 0.0 else "UNTOUCHED")
                fvgs.append(FairValueGap(
                    id=f"fvg_bear_{symbol}_{i-1}",
                    symbol=symbol,
                    direction="BEARISH",
                    top=gap_top,
                    bottom=gap_bottom,
                    bar_index=i - 1,
                    timestamp=ts,
                    mitigated=mitigated,
                    fill_pct=fill_pct,
                    score=score,
                    lifecycle=lifecycle,
                ))

        return fvgs

    def detect_order_blocks_and_structure(
        self, df: pd.DataFrame, symbol: str, atr_series: pd.Series
    ) -> Tuple[List[OrderBlock], List[StructurePoint]]:
        """Identifies institutional Order Blocks, BOS, and CHoCH."""
        n = len(df)
        order_blocks: List[OrderBlock] = []
        structure_points: List[StructurePoint] = []

        if n < 10:
            return order_blocks, structure_points

        opens = df["Open"].values
        highs = np.asarray(df["High"], dtype=np.float64)
        lows = np.asarray(df["Low"], dtype=np.float64)
        closes = np.asarray(df["Close"], dtype=np.float64)
        volumes: np.ndarray = np.asarray(df["Volume"], dtype=np.float64) if "Volume" in df.columns else np.ones(n, dtype=np.float64)
        vol_sma = np.array([float(np.mean(volumes[max(0, j - 19) : j + 1])) for j in range(n)], dtype=np.float64)

        # 1. Swings
        swing_highs, swing_lows = self.identify_swings(df)

        last_trend = "NEUTRAL"

        # Process structure breaks and originating candles
        for i in range(1, n):
            body = abs(closes[i] - opens[i])
            atr_val = atr_series.iloc[i] if i < len(atr_series) and not np.isnan(atr_series.iloc[i]) else 1.0
            vol_ratio = float(volumes[i] / max(vol_sma[i], 1.0)) if vol_sma[i] > 0 else 1.0
            is_displacement = (body >= self.atr_multiplier * atr_val)

            # Check Bullish BOS (breaking prior swing high)
            eligible_highs = [sh for sh in swing_highs if sh["bar_index"] + self.swing_lookback <= i]
            if eligible_highs:
                recent_high = eligible_highs[-1]
                if closes[i] > recent_high["price"] and (i == 1 or closes[i - 1] <= recent_high["price"]):
                    # Structure break detected
                    struct_type = "CHOCH" if last_trend == "BEARISH" else "BOS"
                    ts = str(df.index[i]) if hasattr(df.index, "strftime") else str(df.iloc[i].get("timestamp", i))
                    structure_points.append(StructurePoint(
                        type=struct_type,
                        direction="BULLISH",
                        price=float(recent_high["price"]),
                        bar_index=i,
                        timestamp=ts,
                        description=f"Bullish {struct_type} broken at {recent_high['price']:.2f}",
                    ))
                    last_trend = "BULLISH"

                    # Find originating bearish candle before displacement rally
                    ob_idx = None
                    for lookback in range(i - 1, max(0, i - 12), -1):
                        if closes[lookback] < opens[lookback]:
                            ob_idx = lookback
                            break

                    if ob_idx is not None:
                        ob_high = float(highs[ob_idx])
                        ob_low = float(lows[ob_idx])
                        ob_ts = str(df.index[ob_idx]) if hasattr(df.index, "strftime") else str(df.iloc[ob_idx].get("timestamp", ob_idx))

                        # Check if mitigated in bars from ob_idx+1 to n
                        mitigated = False
                        mitigated_bar = None
                        touch_count = 0
                        for check_bar in range(ob_idx + 1, n):
                            if lows[check_bar] <= ob_high:
                                touch_count += 1
                                if lows[check_bar] < ob_low:
                                    mitigated = True
                                    mitigated_bar = check_bar
                                    break

                        disp_ratio = float(body / max(atr_val, 0.01))
                        score = 85.0 if not mitigated else 45.0
                        if vol_ratio > 1.5:
                            score += 5.0
                        if is_displacement:
                            score += 5.0
                        score = min(score, 98.0)

                        order_blocks.append(OrderBlock(
                            id=f"ob_bull_{symbol}_{ob_idx}",
                            symbol=symbol,
                            direction="BULLISH",
                            high=ob_high,
                            low=ob_low,
                            bar_index=ob_idx,
                            timestamp=ob_ts,
                            displacement_ratio=round(disp_ratio, 2),
                            volume_ratio=round(vol_ratio, 2),
                            mitigated=mitigated,
                            mitigated_bar_index=mitigated_bar,
                            touch_count=touch_count,
                            score=round(score, 1),
                        ))

            # Check Bearish BOS (breaking prior swing low)
            eligible_lows = [sl for sl in swing_lows if sl["bar_index"] + self.swing_lookback <= i]
            if eligible_lows:
                recent_low = eligible_lows[-1]
                if closes[i] < recent_low["price"] and (i == 1 or closes[i - 1] >= recent_low["price"]):
                    struct_type = "CHOCH" if last_trend == "BULLISH" else "BOS"
                    ts = str(df.index[i]) if hasattr(df.index, "strftime") else str(df.iloc[i].get("timestamp", i))
                    structure_points.append(StructurePoint(
                        type=struct_type,
                        direction="BEARISH",
                        price=float(recent_low["price"]),
                        bar_index=i,
                        timestamp=ts,
                        description=f"Bearish {struct_type} broken at {recent_low['price']:.2f}",
                    ))
                    last_trend = "BEARISH"

                    # Find originating bullish candle before displacement dump
                    ob_idx = None
                    for lookback in range(i - 1, max(0, i - 12), -1):
                        if closes[lookback] > opens[lookback]:
                            ob_idx = lookback
                            break

                    if ob_idx is not None:
                        ob_high = float(highs[ob_idx])
                        ob_low = float(lows[ob_idx])
                        ob_ts = str(df.index[ob_idx]) if hasattr(df.index, "strftime") else str(df.iloc[ob_idx].get("timestamp", ob_idx))

                        # Check if mitigated
                        mitigated = False
                        mitigated_bar = None
                        touch_count = 0
                        for check_bar in range(ob_idx + 1, n):
                            if highs[check_bar] >= ob_low:
                                touch_count += 1
                                if highs[check_bar] > ob_high:
                                    mitigated = True
                                    mitigated_bar = check_bar
                                    break

                        disp_ratio = float(body / max(atr_val, 0.01))
                        score = 85.0 if not mitigated else 45.0
                        if vol_ratio > 1.5:
                            score += 5.0
                        if is_displacement:
                            score += 5.0
                        score = min(score, 98.0)

                        order_blocks.append(OrderBlock(
                            id=f"ob_bear_{symbol}_{ob_idx}",
                            symbol=symbol,
                            direction="BEARISH",
                            high=ob_high,
                            low=ob_low,
                            bar_index=ob_idx,
                            timestamp=ob_ts,
                            displacement_ratio=round(disp_ratio, 2),
                            volume_ratio=round(vol_ratio, 2),
                            mitigated=mitigated,
                            mitigated_bar_index=mitigated_bar,
                            touch_count=touch_count,
                            score=round(score, 1),
                        ))

            # Also catch clean displacement candles that generate Order Blocks even if prior swing is slightly older
            if is_displacement and vol_ratio >= 1.2:
                if closes[i] > opens[i]:  # Bullish impulse
                    for lookback in range(i - 1, max(0, i - 5), -1):
                        if closes[lookback] < opens[lookback]:
                            order_blocks.append(OrderBlock(
                                id=f"ob_bull_{symbol}_{lookback}",
                                symbol=symbol,
                                direction="BULLISH",
                                high=float(highs[lookback]),
                                low=float(lows[lookback]),
                                bar_index=lookback,
                                timestamp=str(df.index[lookback]) if hasattr(df.index, "strftime") else str(df.iloc[lookback].get("timestamp", lookback)),
                                displacement_ratio=round(float(body / max(atr_val, 0.01)), 2),
                                volume_ratio=round(vol_ratio, 2),
                                mitigated=False,
                                score=80.0,
                            ))
                            break
                elif closes[i] < opens[i]:  # Bearish impulse
                    for lookback in range(i - 1, max(0, i - 5), -1):
                        if closes[lookback] > opens[lookback]:
                            order_blocks.append(OrderBlock(
                                id=f"ob_bear_{symbol}_{lookback}",
                                symbol=symbol,
                                direction="BEARISH",
                                high=float(highs[lookback]),
                                low=float(lows[lookback]),
                                bar_index=lookback,
                                timestamp=str(df.index[lookback]) if hasattr(df.index, "strftime") else str(df.iloc[lookback].get("timestamp", lookback)),
                                displacement_ratio=round(float(body / max(atr_val, 0.01)), 2),
                                volume_ratio=round(vol_ratio, 2),
                                mitigated=False,
                                score=80.0,
                            ))
                            break

        # Deduplicate order blocks at identical or adjacent bars
        unique_obs: Dict[str, OrderBlock] = {}
        for ob in reversed(order_blocks):
            key = f"{ob.direction}_{round(ob.high, 2)}_{round(ob.low, 2)}"
            if key not in unique_obs:
                unique_obs[key] = ob

        return list(unique_obs.values()), structure_points

    def analyze_dataframe(self, df: pd.DataFrame, symbol: str, timeframe: str = "15m") -> SMCAnalysisResult:
        """Runs complete SMC detection pipeline on an OHLCV dataframe."""
        if df.empty or len(df) < 10:
            return SMCAnalysisResult(
                symbol=symbol,
                timeframe=timeframe,
                last_price=0.0,
                order_blocks=[],
                fair_value_gaps=[],
                structure_points=[],
                active_setups_count=0,
                top_setup_score=0.0,
                bias="NEUTRAL",
            )

        # Normalize OHLCV column names to Title case while preserving lowercase `timestamp`
        col_map = {c: (c.lower() if c.lower() == "timestamp" else c.title()) for c in df.columns}
        df = df.rename(columns=col_map)
        for col in ["Open", "High", "Low", "Close"]:
            if col not in df.columns:
                return SMCAnalysisResult(
                    symbol=symbol,
                    timeframe=timeframe,
                    last_price=0.0,
                    order_blocks=[],
                    fair_value_gaps=[],
                    structure_points=[],
                    active_setups_count=0,
                    top_setup_score=0.0,
                    bias="NEUTRAL",
                )

        atr_series = self.calculate_atr(df, period=14)
        order_blocks, structure_points = self.detect_order_blocks_and_structure(df, symbol, atr_series)
        fvgs = self.detect_fair_value_gaps(df, symbol, atr_series)
        vwap_val = self.compute_intraday_vwap(df)
        liquidity_sweeps = self.detect_liquidity_sweeps(df, symbol, vwap_val=vwap_val)

        last_price = float(df["Close"].iloc[-1])

        # Calculate distances to active zones and fine-tune scores
        active_obs = [ob for ob in order_blocks if not ob.mitigated]
        active_fvgs = [fvg for fvg in fvgs if not fvg.mitigated]

        # Overall bias based on latest structure break & unmitigated order blocks
        bullish_count = sum(1 for ob in active_obs if ob.direction == "BULLISH") + sum(1 for sw in liquidity_sweeps if sw.direction == "BULLISH")
        bearish_count = sum(1 for ob in active_obs if ob.direction == "BEARISH") + sum(1 for sw in liquidity_sweeps if sw.direction == "BEARISH")
        if bullish_count > bearish_count:
            bias = "BULLISH"
        elif bearish_count > bullish_count:
            bias = "BEARISH"
        else:
            bias = "NEUTRAL"

        # Determine top setup score
        all_scores = [ob.score for ob in active_obs] + [fvg.score for fvg in active_fvgs] + [sw.score for sw in liquidity_sweeps]
        top_score = max(all_scores) if all_scores else 50.0
        last_struct = asdict(structure_points[-1]) if structure_points else None

        return SMCAnalysisResult(
            symbol=symbol,
            timeframe=timeframe,
            last_price=last_price,
            order_blocks=[asdict(ob) for ob in order_blocks],
            fair_value_gaps=[asdict(fvg) for fvg in fvgs],
            structure_points=[asdict(sp) for sp in structure_points],
            active_setups_count=len(active_obs) + len(active_fvgs) + len(liquidity_sweeps),
            top_setup_score=top_score,
            bias=bias,
            liquidity_sweeps=[asdict(sw) for sw in liquidity_sweeps],
            vwap=vwap_val,
            last_structure_event=last_struct,
        )

    def _parse_session_dates(self, df: pd.DataFrame) -> Optional[pd.Series]:
        raw_ts = df["timestamp"] if "timestamp" in df.columns else (df["Timestamp"] if "Timestamp" in df.columns else df.index)
        try:
            dt = pd.to_datetime(raw_ts, errors="coerce", utc=False)
            if isinstance(dt, pd.DatetimeIndex):
                dt = pd.Series(dt, index=df.index)
            if dt.isna().all():
                return None
            if getattr(dt.dt, "tz", None) is not None:
                dt = dt.dt.tz_convert("Asia/Kolkata")
            return dt.dt.date
        except Exception:
            return None

    def compute_intraday_vwap(self, df: pd.DataFrame) -> Optional[float]:
        """Compute session-anchored VWAP for latest session using OHLCV."""
        if df.empty or "Volume" not in df.columns:
            return None
        typical = (df["High"].astype(float) + df["Low"].astype(float) + df["Close"].astype(float)) / 3.0
        vol = df["Volume"].astype(float).clip(lower=0.0)
        dates = self._parse_session_dates(df)
        if dates is not None and not dates.isna().all():
            latest_date = dates.dropna().iloc[-1]
            mask = dates == latest_date
            if mask.any():
                sub_v = vol[mask]
                if float(sub_v.sum()) > 0:
                    return round(float((typical[mask] * sub_v).sum() / sub_v.sum()), 2)
        if float(vol.tail(20).sum()) > 0:
            return round(float((typical.tail(20) * vol.tail(20)).sum() / vol.tail(20).sum()), 2)
        return None

    def detect_liquidity_sweeps(
        self,
        df: pd.DataFrame,
        symbol: str,
        vwap_val: Optional[float] = None,
    ) -> List[LiquiditySweep]:
        """
        Detect PDH / PDL / Opening Range / Prior Swing liquidity sweeps (stop hunts + reclaim)
        inspired by Market-Lab sm/smc & IST session market structure.
        """
        n = len(df)
        sweeps: List[LiquiditySweep] = []
        if n < 12:
            return sweeps

        highs = np.asarray(df["High"], dtype=np.float64)
        lows = np.asarray(df["Low"], dtype=np.float64)
        closes = np.asarray(df["Close"], dtype=np.float64)
        volumes = np.asarray(df["Volume"], dtype=np.float64) if "Volume" in df.columns else np.ones(n, dtype=np.float64)
        vol_avg = float(np.mean(volumes[max(0, n - 20) : n])) if n > 0 else 1.0

        levels: List[Tuple[str, float, str]] = []  # (level_name, price, side: HIGH|LOW)
        dates = self._parse_session_dates(df)
        scan_start = max(5, n - 6)

        if dates is not None:
            uniq_dates = list(dict.fromkeys(dates.dropna().tolist()))
            if len(uniq_dates) >= 2:
                prev_date = uniq_dates[-2]
                curr_date = uniq_dates[-1]
                prev_mask = (dates == prev_date).to_numpy()
                curr_mask = (dates == curr_date).to_numpy()
                if prev_mask.any():
                    levels.append(("PDH", float(np.max(highs[prev_mask])), "HIGH"))
                    levels.append(("PDL", float(np.min(lows[prev_mask])), "LOW"))
                curr_indices = np.where(curr_mask)[0]
                if len(curr_indices) >= 4:
                    scan_start = max(int(curr_indices[3]), n - 6)
                    or_slice = curr_indices[:3]
                    levels.append(("ORH", float(np.max(highs[or_slice])), "HIGH"))
                    levels.append(("ORL", float(np.min(lows[or_slice])), "LOW"))

        prior_end = max(5, scan_start)
        levels.append(("SWING_HIGH", float(np.max(highs[max(0, prior_end - 20) : prior_end])), "HIGH"))
        levels.append(("SWING_LOW", float(np.min(lows[max(0, prior_end - 20) : prior_end])), "LOW"))

        seen_pairs = set()
        for i in range(scan_start, n):
            ts = str(df.index[i]) if hasattr(df.index, "strftime") else str(df.iloc[i].get("timestamp", i))
            vol_ratio = round(float(volumes[i] / max(vol_avg, 1.0)), 2) if vol_avg > 0 else 1.0
            for lname, lvl, side in levels:
                if lvl <= 0:
                    continue
                if side == "HIGH" and highs[i] > lvl * 1.0005 and closes[i] < lvl:
                    key = ("BEARISH", lname)
                    if key in seen_pairs:
                        continue
                    seen_pairs.add(key)
                    score = 74.0 + (8.0 if lname in ("PDH", "ORH") else 4.0) + (8.0 if vol_ratio >= 1.25 else 0.0)
                    if vwap_val and closes[i] < vwap_val:
                        score += 5.0
                    sweeps.append(LiquiditySweep(
                        id=f"sweep_bear_{symbol}_{lname}_{i}",
                        symbol=symbol,
                        direction="BEARISH",
                        level_name=lname,
                        swept_level=round(lvl, 2),
                        sweep_extreme=round(float(highs[i]), 2),
                        close_price=round(float(closes[i]), 2),
                        bar_index=i,
                        timestamp=ts,
                        volume_ratio=vol_ratio,
                        score=round(min(97.0, score), 1),
                    ))
                elif side == "LOW" and lows[i] < lvl * 0.9995 and closes[i] > lvl:
                    key = ("BULLISH", lname)
                    if key in seen_pairs:
                        continue
                    seen_pairs.add(key)
                    score = 74.0 + (8.0 if lname in ("PDL", "ORL") else 4.0) + (8.0 if vol_ratio >= 1.25 else 0.0)
                    if vwap_val and closes[i] > vwap_val:
                        score += 5.0
                    sweeps.append(LiquiditySweep(
                        id=f"sweep_bull_{symbol}_{lname}_{i}",
                        symbol=symbol,
                        direction="BULLISH",
                        level_name=lname,
                        swept_level=round(lvl, 2),
                        sweep_extreme=round(float(lows[i]), 2),
                        close_price=round(float(closes[i]), 2),
                        bar_index=i,
                        timestamp=ts,
                        volume_ratio=vol_ratio,
                        score=round(min(97.0, score), 1),
                    ))
        return sweeps

    def scan_universe(
        self,
        symbols: Optional[List[str]] = None,
        timeframe: str = "15m",
        direction: str = "ALL",
        setup_type: str = "ALL",
        min_score: float = 60.0,
        data_provider_func = None,
    ) -> List[Dict[str, Any]]:
        """Scans universe of symbols and returns ranked setups matching filters."""
        target_symbols = symbols or DEFAULT_FO_UNIVERSE
        ranked_setups: List[Dict[str, Any]] = []

        now = time.time()
        cache_key = f"{timeframe}_{direction}_{setup_type}_{min_score}"
        if cache_key in self._cache:
            cache_ts, cached_res = self._cache[cache_key]
            if now - cache_ts < self._cache_ttl:
                return cached_res

        for sym in target_symbols:
            try:
                # Fetch real OHLCV data via provider function
                if data_provider_func:
                    df = data_provider_func(sym, timeframe)
                else:
                    df = pd.DataFrame()

                if df.empty:
                    continue

                analysis = self.analyze_dataframe(df, sym, timeframe)
                last_price = analysis.last_price

                # Check Order Blocks
                for ob_dict in analysis.order_blocks:
                    if ob_dict["mitigated"]:
                        continue
                    ob_dir = ob_dict["direction"]
                    if direction != "ALL" and ob_dir != direction:
                        continue
                    if setup_type not in ("ALL", "ORDER_BLOCK"):
                        continue
                    if ob_dict["score"] < min_score:
                        continue

                    # Distance from zone
                    if ob_dir == "BULLISH":
                        dist_pct = ((last_price - ob_dict["high"]) / last_price) * 100
                    else:
                        dist_pct = ((ob_dict["low"] - last_price) / last_price) * 100

                    ranked_setups.append({
                        "id": ob_dict["id"],
                        "symbol": sym,
                        "timeframe": timeframe,
                        "setup_type": "ORDER_BLOCK",
                        "direction": ob_dir,
                        "zone_high": ob_dict["high"],
                        "zone_low": ob_dict["low"],
                        "last_price": last_price,
                        "distance_pct": round(dist_pct, 2),
                        "volume_ratio": ob_dict["volume_ratio"],
                        "displacement_ratio": ob_dict["displacement_ratio"],
                        "score": ob_dict["score"],
                        "timestamp": ob_dict["timestamp"],
                        "status": "ACTIVE_UNMITIGATED",
                        "vwap": analysis.vwap,
                        "last_structure_event": analysis.last_structure_event,
                    })

                # Check FVGs
                for fvg_dict in analysis.fair_value_gaps:
                    if fvg_dict["mitigated"]:
                        continue
                    fvg_dir = fvg_dict["direction"]
                    if direction != "ALL" and fvg_dir != direction:
                        continue
                    if setup_type not in ("ALL", "FVG"):
                        continue
                    if fvg_dict["score"] < min_score:
                        continue

                    dist_pct = abs(last_price - (fvg_dict["top"] + fvg_dict["bottom"]) / 2) / last_price * 100
                    lifecycle = fvg_dict.get("lifecycle", "UNTOUCHED")

                    ranked_setups.append({
                        "id": fvg_dict["id"],
                        "symbol": sym,
                        "timeframe": timeframe,
                        "setup_type": "FVG",
                        "direction": fvg_dir,
                        "zone_high": fvg_dict["top"],
                        "zone_low": fvg_dict["bottom"],
                        "last_price": last_price,
                        "distance_pct": round(dist_pct, 2),
                        "volume_ratio": 1.0,
                        "displacement_ratio": 1.0,
                        "score": fvg_dict["score"],
                        "timestamp": fvg_dict["timestamp"],
                        "status": f"ACTIVE_{round(fvg_dict['fill_pct'])}%_FILLED",
                        "lifecycle": lifecycle,
                        "vwap": analysis.vwap,
                        "last_structure_event": analysis.last_structure_event,
                    })

                # Check Liquidity Sweeps (PDH/PDL/ORH/ORL/Swing stop hunts + reclaim)
                for sw_dict in analysis.liquidity_sweeps:
                    sw_dir = sw_dict["direction"]
                    if direction != "ALL" and sw_dir != direction:
                        continue
                    if setup_type not in ("ALL", "SWEEP"):
                        continue
                    if sw_dict["score"] < min_score:
                        continue

                    lvl = sw_dict["swept_level"]
                    ext = sw_dict["sweep_extreme"]
                    z_high = max(lvl, ext)
                    z_low = min(lvl, ext)
                    dist_pct = ((last_price - lvl) / last_price) * 100.0 if last_price > 0 else 0.0

                    ranked_setups.append({
                        "id": sw_dict["id"],
                        "symbol": sym,
                        "timeframe": timeframe,
                        "setup_type": "SWEEP",
                        "direction": sw_dir,
                        "zone_high": z_high,
                        "zone_low": z_low,
                        "last_price": last_price,
                        "distance_pct": round(dist_pct, 2),
                        "volume_ratio": sw_dict.get("volume_ratio", 1.0),
                        "displacement_ratio": 1.0,
                        "score": sw_dict["score"],
                        "timestamp": sw_dict["timestamp"],
                        "status": f"{sw_dict['level_name']}_{'RECLAIM' if sw_dir == 'BULLISH' else 'REJECT'}",
                        "level_name": sw_dict["level_name"],
                        "vwap": analysis.vwap,
                        "last_structure_event": analysis.last_structure_event,
                    })

            except Exception as e:
                logger.error(f"Error scanning symbol {sym} in SMCEngine: {e}")

        # Sort ranked setups by setup score descending, then by distance_pct ascending
        ranked_setups.sort(key=lambda s: (s["score"], -abs(s["distance_pct"])), reverse=True)

        self._cache[cache_key] = (now, ranked_setups)
        return ranked_setups


# Singleton instance
smc_engine = SMCEngine()
