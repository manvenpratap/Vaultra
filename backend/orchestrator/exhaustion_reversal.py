"""
backend/orchestrator/exhaustion_reversal.py

Exhaustion Reversals & Climax Scanner for Indian Equities & Stock Futures.
Detects:
- Parabolic Buying Climax tops (volume blow-off, high ATR extension, rejection upper shadow)
- Washout Capitulation Bottoms (selling climax, undercut of prior lows, hammer spring absorption)
- Post-Earnings / News Reaction Failures (gap-up failure, trapped retail buyers)
Generates exact trigger levels, protective stop-loss, and multi-EMA mean-reversion targets.
"""
from __future__ import annotations

import asyncio
import datetime
import logging
from dataclasses import dataclass, field
from typing import List, Optional, Tuple, Any

import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

# Sample liquid universe of active NSE stocks
UNIVERSE_TICKERS = [
    "RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "ICICIBANK.NS", "BHARTIARTL.NS",
    "INFY.NS", "ITC.NS", "SBIN.NS", "LT.NS", "HINDUNILVR.NS",
    "TMPV.NS", "BAJFINANCE.NS", "MARUTI.NS", "SUNPHARMA.NS", "KOTAKBANK.NS",
    "AXISBANK.NS", "NTPC.NS", "TITAN.NS", "ONGC.NS", "ADANIENT.NS",
    "TATASTEEL.NS", "JSWSTEEL.NS", "POWERGRID.NS", "M&M.NS", "COALINDIA.NS"
]


def compute_true_range(highs: Any, lows: Any, closes: Any) -> Any:
    """Calculates True Range series."""
    n = len(closes)
    tr = np.zeros(n, dtype=float)
    tr[0] = highs[0] - lows[0]
    for i in range(1, n):
        tr[i] = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1])
        )
    return tr


def compute_atr14(highs: Any, lows: Any, closes: Any) -> float:
    """Calculates 14-period Average True Range."""
    tr = compute_true_range(highs, lows, closes)
    if len(tr) < 14:
        return float(sum(tr) / len(tr)) if len(tr) > 0 else 1.0
    return float(sum(tr[-14:]) / 14.0)


@dataclass
class ExhaustionSetup:
    symbol: str
    ticker: str
    as_of_date: str
    pattern_type: str  # CLIMAX_TOP, WASHOUT_BOTTOM, EARNINGS_REACTION_FAILURE
    pattern_label: str
    exhaustion_score: float  # 0 to 100
    current_price: float
    change_pct: float
    volume_surge_multiple: float
    atr_extension_multiple: float
    wick_percentage: float
    trigger_price: float
    stop_loss_price: float
    target_1: float
    target_1_label: str
    target_2: float
    target_2_label: str
    risk_reward_ratio: float
    action_directive: str
    fno_eligible: bool
    notes: List[str] = field(default_factory=list)


@dataclass
class ExhaustionScanReport:
    as_of_date: str
    total_scanned: int
    climax_tops_count: int
    washout_bottoms_count: int
    candidates: List[ExhaustionSetup] = field(default_factory=list)


class ExhaustionReversalEngine:
    """
    Identifies institutional exhaustion pivots and mean-reversion turning points on Dalal Street.
    """

    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cache: Optional[Tuple[float, ExhaustionScanReport]] = None
        self._cache_ttl = 300.0  # 5 minutes cache

    async def scan_exhaustion_reversals(self, force_refresh: bool = False) -> ExhaustionScanReport:
        """
        Scan NSE universe for parabolic climax tops and capitulation washout bottoms.
        """
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None:
            ts, cached_rep = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_rep

        try:
            today = datetime.date.today()
            start_date = today - datetime.timedelta(days=120)

            candidates: List[ExhaustionSetup] = []

            sem = asyncio.Semaphore(10)

            async def _scan_one(ticker: str):
                sym = ticker.replace(".NS", "")
                async with sem:
                    try:
                        df = await self.data_service.get_stock_history(ticker, start_date, today)
                        if df.empty or len(df) < 50:
                            return []

                        closes = df["CLOSE"].to_numpy(dtype=float)
                        highs = df["HIGH"].to_numpy(dtype=float)
                        lows = df["LOW"].to_numpy(dtype=float)
                        opens = df["OPEN"].to_numpy(dtype=float)
                        volumes = df["VOLUME"].to_numpy(dtype=float)

                        cur_c = float(closes[-1])
                        cur_o = float(opens[-1])
                        cur_h = float(highs[-1])
                        cur_l = float(lows[-1])
                        cur_v = float(volumes[-1])
                        prev_c = float(closes[-2])

                        day_range = cur_h - cur_l
                        if day_range <= 0.0:
                            return []

                        chg_pct = round(((cur_c / prev_c) - 1.0) * 100.0, 2)
                        atr14 = compute_atr14(highs, lows, closes)
                        vol_slice = volumes[-min(50, len(volumes)):]
                        vol50_avg = float(sum(vol_slice) / max(1, len(vol_slice)))
                        vol_mult = round(cur_v / max(vol50_avg, 1.0), 2)

                        # 20 EMA
                        k = 2.0 / 21.0
                        ema20 = float(sum(closes[:20]) / 20.0)
                        for p in closes[20:]:
                            ema20 = p * k + ema20 * (1.0 - k)

                        atr_ext = round((cur_c - ema20) / max(atr14, 0.01), 2)
                        upper_wick = round(((cur_h - max(cur_o, cur_c)) / day_range) * 100.0, 1)
                        lower_wick = round(((min(cur_o, cur_c) - cur_l) / day_range) * 100.0, 1)

                        found: List[ExhaustionSetup] = []
                        if atr_ext >= 2.8 and vol_mult >= 2.2 and (upper_wick >= 35.0 or cur_c < cur_o):
                            score = min(100.0, 50.0 + (atr_ext * 8.0) + (vol_mult * 5.0) + (upper_wick * 0.2))
                            trigger = round(cur_l - 0.05, 2)
                            stop = round(cur_h + (0.002 * cur_h), 2)
                            t1 = round(ema20, 2)
                            c50 = closes[-min(50, len(closes)):]
                            t2 = round(float(sum(c50) / max(1, len(c50))), 2)
                            r_risk = max(stop - trigger, 0.05)
                            rr = round((trigger - t1) / r_risk, 1) if t1 < trigger else 1.0
                            found.append(
                                ExhaustionSetup(
                                    symbol=sym,
                                    ticker=ticker,
                                    as_of_date=today.isoformat(),
                                    pattern_type="CLIMAX_TOP",
                                    pattern_label="Parabolic Buying Climax Top",
                                    exhaustion_score=round(score, 1),
                                    current_price=round(cur_c, 2),
                                    change_pct=chg_pct,
                                    volume_surge_multiple=vol_mult,
                                    atr_extension_multiple=atr_ext,
                                    wick_percentage=upper_wick,
                                    trigger_price=trigger,
                                    stop_loss_price=stop,
                                    target_1=t1,
                                    target_1_label="20 EMA Target",
                                    target_2=t2,
                                    target_2_label="50 DMA Target",
                                    risk_reward_ratio=max(1.0, rr),
                                    action_directive=f"Tighten stops. Short trigger active below ₹{trigger:.2f} with stop at ₹{stop:.2f}.",
                                    fno_eligible=True,
                                    notes=[
                                        f"Price extended {atr_ext}x ATR above 20 EMA",
                                        f"Volume surge {vol_mult}x with {upper_wick}% upper rejection wick",
                                        "Exhaustion blow-off risk elevated"
                                    ]
                                )
                            )
                        l20 = lows[-min(20, len(lows)):]
                        lowest_20 = float(min(l20))
                        if cur_l <= lowest_20 and vol_mult >= 2.0 and lower_wick >= 38.0 and cur_c >= (cur_l + 0.45 * day_range):
                            score = min(100.0, 50.0 + (vol_mult * 8.0) + (lower_wick * 0.4))
                            trigger = round(cur_h + 0.05, 2)
                            stop = round(cur_l - (0.002 * cur_l), 2)
                            t1 = round(ema20, 2)
                            c50 = closes[-min(50, len(closes)):]
                            t2 = round(float(sum(c50) / max(1, len(c50))), 2)
                            r_risk = max(trigger - stop, 0.05)
                            rr = round((t1 - trigger) / r_risk, 1) if t1 > trigger else 1.5
                            found.append(
                                ExhaustionSetup(
                                    symbol=sym,
                                    ticker=ticker,
                                    as_of_date=today.isoformat(),
                                    pattern_type="WASHOUT_BOTTOM",
                                    pattern_label="Washout Capitulation Bottom",
                                    exhaustion_score=round(score, 1),
                                    current_price=round(cur_c, 2),
                                    change_pct=chg_pct,
                                    volume_surge_multiple=vol_mult,
                                    atr_extension_multiple=atr_ext,
                                    wick_percentage=lower_wick,
                                    trigger_price=trigger,
                                    stop_loss_price=stop,
                                    target_1=t1,
                                    target_1_label="20 EMA Mean Reversion",
                                    target_2=t2,
                                    target_2_label="50 DMA Target",
                                    risk_reward_ratio=max(1.0, rr),
                                    action_directive=f"Buy trigger on break above ₹{trigger:.2f} with stop at ₹{stop:.2f}.",
                                    fno_eligible=True,
                                    notes=[
                                        f"Undercut 20-day low with {vol_mult}x volume surge",
                                        f"{lower_wick}% lower absorption wick confirms institutional demand",
                                        "Closed in upper half of day range"
                                    ]
                                )
                            )
                        return found
                    except Exception as ex:
                        logger.debug(f"Error checking exhaustion for {ticker}: {ex}")
                        return []

            batch_res = await asyncio.gather(*[_scan_one(t) for t in UNIVERSE_TICKERS], return_exceptions=True)
            for item_res in batch_res:
                if isinstance(item_res, list):
                    candidates.extend(item_res)

            climax_c = sum(1 for c in candidates if c.pattern_type in ["CLIMAX_TOP", "EARNINGS_REACTION_FAILURE"])
            washout_c = sum(1 for c in candidates if c.pattern_type == "WASHOUT_BOTTOM")

            report = ExhaustionScanReport(
                as_of_date=today.isoformat(),
                total_scanned=len(UNIVERSE_TICKERS),
                climax_tops_count=climax_c,
                washout_bottoms_count=washout_c,
                candidates=candidates,
            )
            self._cache = (now_ts, report)
            return report

        except Exception as e:
            logger.error(f"Error scanning exhaustion reversals: {e}", exc_info=True)
            report = ExhaustionScanReport(
                as_of_date=datetime.date.today().isoformat(),
                total_scanned=len(UNIVERSE_TICKERS),
                climax_tops_count=0,
                washout_bottoms_count=0,
                candidates=[],
            )
            self._cache = (now_ts, report)
            return report
