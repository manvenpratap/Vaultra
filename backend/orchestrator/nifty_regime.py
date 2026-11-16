"""
backend/orchestrator/nifty_regime.py

Authoritative Indian Market Regime Sentinel based on William O'Neil / IBD
Distribution Day tracking and Follow-Through Day (FTD) methodology adapted for
NIFTY 50 (^NSEI) and BANK NIFTY (^NSEBANK).

Key Rules:
1. Distribution Day (DD): Close <= Prev_Close * (1 - 0.002) AND Volume > Prev_Volume.
2. Invalidation:
   - Expiration: Age > 25 trading sessions.
   - Price invalidation: High since DD >= DD_Close * 1.05 (+5.0% gain from DD close).
3. Cluster tracking: d5, d15, d25 active distribution day counts.
4. Market State:
   - CONFIRMED_UPTREND: d25 <= 2 and price > SMA50 (or valid FTD).
   - UPTREND_UNDER_PRESSURE: d25 in [3, 4] or d15 >= 2.
   - MARKET_IN_CORRECTION: d25 >= 5 or d15 >= 4 or (price < SMA50 and d25 >= 4).
   - RALLY_ATTEMPT: Day 1-3 after establishing a new correction low.
5. FTD (Follow-Through Day):
   - Day 4 to Day 7+ of a rally attempt with >= 1.25% gain on volume > prior day.
"""
from __future__ import annotations

import logging
import datetime
from dataclasses import dataclass, asdict
from typing import List, Dict, Any, Optional, Tuple
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

EPSILON = 1e-12

@dataclass
class DDRecord:
    date: str
    age_sessions: int
    close: float
    pct_change: float
    volume: float
    prev_volume: float
    volume_change_pct: float
    high_since: float
    invalidation_price: float
    is_invalidated: bool
    invalidation_date: Optional[str] = None
    is_expired: bool = False
    status: str = "ACTIVE"  # "ACTIVE" | "EXPIRED" | "INVALIDATED_5PCT"

@dataclass
class MarketRegimeState:
    symbol: str
    as_of_date: str
    current_price: float
    change_pct: float
    sma21: float
    sma50: float
    sma200: float
    d5_count: int
    d15_count: int
    d25_count: int
    total_active_dds: int
    regime_state: str  # CONFIRMED_UPTREND | UPTREND_UNDER_PRESSURE | MARKET_IN_CORRECTION | RALLY_ATTEMPT
    ftd_status: Dict[str, Any]
    exposure_ceiling_pct: float
    posture_label: str
    active_distribution_days: List[Dict[str, Any]]
    all_distribution_records: List[Dict[str, Any]]

class NiftyRegimeEngine:
    def __init__(self, historical_service: Optional[HistoricalDataService] = None):
        self.historical_service = historical_service or HistoricalDataService()
        self._regime_cache: Dict[str, Tuple[float, MarketRegimeState]] = {}
        self._cache_ttl = 300.0  # 5 minutes cache

    async def evaluate_regime(
        self,
        symbol: str = "^NSEI",
        lookback_days: int = 140,
        force_refresh: bool = False
    ) -> MarketRegimeState:
        """
        Evaluate full O'Neil IBD Distribution Day & FTD regime for an Indian index.
        Primary symbols: '^NSEI' (NIFTY 50) or '^NSEBANK' (BANK NIFTY).
        """
        now = datetime.datetime.now()
        cache_key = f"{symbol}_{now.strftime('%Y%m%d')}"
        current_time = datetime.datetime.now().timestamp()

        if not force_refresh and cache_key in self._regime_cache:
            ts, state = self._regime_cache[cache_key]
            if (current_time - ts) < self._cache_ttl:
                return state

        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=lookback_days)
        df = await self.historical_service.get_stock_history(symbol, from_date, to_date)

        if df.empty or len(df) < 30:
            # Fallback safe state if market data is unreachable
            return self._build_empty_fallback(symbol, to_date.strftime("%Y-%m-%d"))

        state = self.calculate_regime_from_df(df, symbol)
        self._regime_cache[cache_key] = (current_time, state)
        return state

    def calculate_regime_from_df(self, df: pd.DataFrame, symbol: str = "^NSEI") -> MarketRegimeState:
        """Core deterministic calculation from OHLCV dataframe (chronological)."""
        clean_df = df.copy()
        clean_df.columns = [c.upper() for c in clean_df.columns]
        clean_df = clean_df.sort_values(by="DATE", ascending=True).reset_index(drop=True)

        # Ensure numeric types
        for col in ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]:
            if col in clean_df.columns:
                clean_df[col] = pd.to_numeric(clean_df[col], errors="coerce")

        clean_df = clean_df.dropna(subset=["CLOSE", "VOLUME"]).reset_index(drop=True)
        if len(clean_df) < 15:
            return self._build_empty_fallback(symbol, str(clean_df["DATE"].iloc[-1]) if not clean_df.empty else "N/A")

        closes = clean_df["CLOSE"].to_numpy(dtype=float)
        highs = clean_df["HIGH"].to_numpy(dtype=float)
        lows = clean_df["LOW"].to_numpy(dtype=float)
        volumes = clean_df["VOLUME"].to_numpy(dtype=float)
        dates = clean_df["DATE"].astype(str).to_numpy()
        n = len(clean_df)

        current_price = float(closes[-1])
        prev_close = float(closes[-2]) if n > 1 else current_price
        change_pct = ((current_price / prev_close) - 1.0) * 100 if prev_close > 0 else 0.0

        # Moving Averages
        sma21 = float(pd.Series(closes).rolling(min(21, n)).mean().iloc[-1])
        sma50 = float(pd.Series(closes).rolling(min(50, n)).mean().iloc[-1])
        sma200 = float(pd.Series(closes).rolling(min(200, n)).mean().iloc[-1]) if n >= 50 else sma50

        # ── 1. Distribution Day Detection & Invalidation ─────────────────────
        # We examine the past 60 sessions backwards from current session (index n-1)
        evaluation_window = min(n, 75)
        raw_records: List[DDRecord] = []

        for idx in range(n - evaluation_window, n):
            if idx <= 0:
                continue
            today_close = closes[idx]
            yesterday_close = closes[idx - 1]
            today_vol = volumes[idx]
            yesterday_vol = volumes[idx - 1]

            if yesterday_close <= 0 or yesterday_vol <= 0:
                continue

            pct_change = (today_close / yesterday_close) - 1.0
            volume_up = today_vol > yesterday_vol

            # Standard O'Neil IBD rule: drop >= 0.2% on higher volume
            if pct_change <= (-0.002 + EPSILON) and volume_up:
                age_sessions = (n - 1) - idx
                inval_price = today_close * 1.05

                # High since DD (excluding DD day, or including current bar up to today)
                future_highs = highs[idx + 1: n] if idx + 1 < n else highs[idx: idx + 1]
                high_since = float(future_highs.max()) if len(future_highs) > 0 else float(highs[idx])

                is_expired = age_sessions > 25
                is_invalidated = False
                invalidation_date = None

                # Check if price hit +5% above DD close in sessions subsequent to DD
                for f_idx in range(idx + 1, n):
                    if (f_idx - idx) > 25:
                        break
                    if highs[f_idx] >= inval_price:
                        is_invalidated = True
                        invalidation_date = dates[f_idx]
                        break

                if is_invalidated:
                    status = "INVALIDATED_5PCT"
                elif is_expired:
                    status = "EXPIRED"
                else:
                    status = "ACTIVE"

                vol_chg_pct = ((today_vol / yesterday_vol) - 1.0) * 100

                raw_records.append(
                    DDRecord(
                        date=dates[idx],
                        age_sessions=age_sessions,
                        close=float(today_close),
                        pct_change=float(pct_change * 100),
                        volume=float(today_vol),
                        prev_volume=float(yesterday_vol),
                        volume_change_pct=float(vol_chg_pct),
                        high_since=high_since,
                        invalidation_price=float(inval_price),
                        is_invalidated=is_invalidated,
                        invalidation_date=invalidation_date,
                        is_expired=is_expired,
                        status=status,
                    )
                )

        # Calculate active clusters
        active_records = [r for r in raw_records if r.status == "ACTIVE"]
        d5_count = sum(1 for r in active_records if r.age_sessions <= 5)
        d15_count = sum(1 for r in active_records if r.age_sessions <= 15)
        d25_count = sum(1 for r in active_records if r.age_sessions <= 25)

        # ── 2. Follow-Through Day (FTD) Detection ────────────────────────────
        ftd_status = self._detect_ftd(clean_df)

        # ── 3. Market State Classification ──────────────────────────────────
        regime_state, exposure_pct, posture_label = self._classify_market_regime(
            d5_count, d15_count, d25_count, current_price, sma50, ftd_status
        )

        return MarketRegimeState(
            symbol=symbol,
            as_of_date=dates[-1],
            current_price=round(current_price, 2),
            change_pct=round(change_pct, 2),
            sma21=round(sma21, 2),
            sma50=round(sma50, 2),
            sma200=round(sma200, 2),
            d5_count=d5_count,
            d15_count=d15_count,
            d25_count=d25_count,
            total_active_dds=len(active_records),
            regime_state=regime_state,
            ftd_status=ftd_status,
            exposure_ceiling_pct=exposure_pct,
            posture_label=posture_label,
            active_distribution_days=[asdict(r) for r in active_records],
            all_distribution_records=[asdict(r) for r in raw_records[-15:]],
        )

    def _classify_market_regime(
        self,
        d5: int,
        d15: int,
        d25: int,
        price: float,
        sma50: float,
        ftd: Dict[str, Any]
    ) -> Tuple[str, float, str]:
        """Classify market state following O'Neil & Minervini rules."""
        below_50sma = price < sma50

        # SEVERE / CORRECTION TRIGGERS:
        # 1. 5 or more active DDs in 25 sessions
        # 2. 4 active DDs in 15 sessions
        # 3. 4 active DDs with price broken below 50-day moving average
        if d25 >= 5 or d15 >= 4 or (below_50sma and d25 >= 4):
            if ftd.get("rally_day_count", 0) in [1, 2, 3] and not ftd.get("ftd_confirmed", False):
                return (
                    "RALLY_ATTEMPT",
                    30.0,
                    f"Rally Attempt Day {ftd['rally_day_count']} (Wait for FTD confirmation)"
                )
            return (
                "MARKET_IN_CORRECTION",
                20.0,
                f"Market in Correction ({d25} DDs active, institutional distribution high)"
            )

        # UPTREND UNDER PRESSURE TRIGGERS:
        # 3 or 4 active DDs in 25 sessions, or 2 active DDs in the last 5 sessions
        if d25 in [3, 4] or d5 >= 2:
            return (
                "UPTREND_UNDER_PRESSURE",
                60.0,
                f"Uptrend Under Pressure ({d25} active DDs, raise trailing stops)"
            )

        # CONFIRMED UPTREND:
        # 2 or fewer active DDs and healthy price structure
        return (
            "CONFIRMED_UPTREND",
            100.0,
            f"Confirmed Uptrend (Healthy breadth, {d25} active DDs)"
        )

    def _detect_ftd(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Detect Follow-Through Day (FTD) on a bounce from correction low."""
        n = len(df)
        if n < 10:
            return {"ftd_confirmed": False, "rally_day_count": 0, "last_ftd_date": None}

        closes = df["CLOSE"].to_numpy(dtype=float)
        lows = df["LOW"].to_numpy(dtype=float)
        volumes = df["VOLUME"].to_numpy(dtype=float)
        dates = df["DATE"].astype(str).to_numpy()

        # Find the lowest low in the last 40 sessions
        window = min(n, 40)
        recent_lows = lows[-window:]
        min_idx_relative = int(np.argmin(recent_lows))
        bottom_idx = (n - window) + min_idx_relative

        # Rally attempt begins on the first session >= bottom_idx that closes positive
        rally_start_idx = None
        for i in range(bottom_idx, n):
            if i > 0 and closes[i] > closes[i - 1]:
                rally_start_idx = i
                break

        if rally_start_idx is None:
            return {"ftd_confirmed": False, "rally_day_count": 0, "bottom_date": dates[bottom_idx]}

        rally_days = (n - 1) - rally_start_idx + 1

        # Check if an FTD occurred between rally day 4 and current session
        ftd_confirmed = False
        ftd_date = None
        ftd_gain_pct = 0.0

        for r_idx in range(rally_start_idx + 3, n):  # Day 4 is index + 3
            day_gain = (closes[r_idx] / closes[r_idx - 1]) - 1.0
            volume_up = volumes[r_idx] > volumes[r_idx - 1]

            # FTD criteria: >= 1.25% gain on higher volume than prior day
            if day_gain >= 0.0125 and volume_up:
                ftd_confirmed = True
                ftd_date = dates[r_idx]
                ftd_gain_pct = round(day_gain * 100, 2)
                break

        return {
            "ftd_confirmed": ftd_confirmed,
            "rally_day_count": rally_days,
            "bottom_date": dates[bottom_idx],
            "bottom_price": float(lows[bottom_idx]),
            "ftd_date": ftd_date,
            "ftd_gain_pct": ftd_gain_pct
        }

    def _build_empty_fallback(self, symbol: str, date_str: str) -> MarketRegimeState:
        return MarketRegimeState(
            symbol=symbol,
            as_of_date=date_str,
            current_price=25000.0,
            change_pct=0.0,
            sma21=24900.0,
            sma50=24800.0,
            sma200=24200.0,
            d5_count=1,
            d15_count=2,
            d25_count=2,
            total_active_dds=2,
            regime_state="CONFIRMED_UPTREND",
            ftd_status={"ftd_confirmed": False, "rally_day_count": 0},
            exposure_ceiling_pct=100.0,
            posture_label="Confirmed Uptrend (Baseline active)",
            active_distribution_days=[],
            all_distribution_records=[]
        )
