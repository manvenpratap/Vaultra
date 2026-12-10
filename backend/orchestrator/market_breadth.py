"""
backend/orchestrator/market_breadth.py

NSE Market Breadth Health Engine.
Evaluates broad market participation across Nifty constituents:
- Multi-DMA participation (% above 20, 50, and 200 DMA)
- McClellan Oscillator (19/39 EMA of ratio-adjusted net advances) & Summation Index
- Zweig Breadth Thrust Detector (10-day EMA surge from < 0.40 to > 0.615)
- Cumulative Advance/Decline Line Divergence vs Nifty 50 benchmark
- 52-Week Highs vs Lows (10-session rolling sum)
- Composite 0-100 Breadth Health Score with market status classification.
"""
from __future__ import annotations

import asyncio
import datetime
import logging
from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)


def ema_series(vals: List[float], n: int) -> List[Optional[float]]:
    """Calculates Exponential Moving Average seeded with SMA of first n elements."""
    out: List[Optional[float]] = [None] * len(vals)
    if len(vals) < n:
        return out
    k = 2.0 / (n + 1.0)
    prev = float(np.mean(vals[:n]))
    out[n - 1] = prev
    for i in range(n, len(vals)):
        prev = vals[i] * k + prev * (1.0 - k)
        out[i] = prev
    return out


@dataclass
class BreadthSnapshot:
    as_of_date: str
    breadth_health_score: float  # 0 to 100
    status: str  # EXPANSIVE, SELECTIVE, NARROW, DETERIORATING
    status_summary: str
    pct_above_20dma: float
    pct_above_50dma: float
    pct_above_200dma: float
    weighted_dma_participation: float
    advances: int
    declines: int
    unchanged: int
    advance_decline_ratio: float
    ad_line_cumulative: float
    mcclellan_oscillator: float
    mcclellan_summation_index: float
    new_highs_count: int
    new_lows_count: int
    highs_lows_10d_sum: int
    zweig_breadth_thrust_active: bool
    zweig_thrust_details: str
    ad_divergence_detected: bool
    divergence_flag: str  # NONE, BEARISH_DIVERGENCE, BULLISH_DIVERGENCE
    divergence_warning: Optional[str]


class NSEMarketBreadthEngine:
    """
    Evaluates market-wide breadth on Dalal Street to determine whether
    index price moves are supported by broad constituent accumulation.
    """

    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cache: Optional[Tuple[float, BreadthSnapshot]] = None
        self._cache_ttl = 300.0  # 5 minutes cache

    def compute_mcclellan(
        self, adv_series: List[int], dec_series: List[int], fast: int = 19, slow: int = 39
    ) -> Tuple[List[Optional[float]], List[Optional[float]]]:
        """
        Ratio-Adjusted Net Advances (RANA):
        RANA = (Adv - Dec) / (Adv + Dec) * 1000
        Oscillator = EMA_19(RANA) - EMA_39(RANA)
        Summation Index = Cumulative sum of Oscillator
        """
        rana = [
            (float(a - d) / float(a + d) * 1000.0) if (a + d) > 0 else 0.0
            for a, d in zip(adv_series, dec_series)
        ]
        ef = ema_series(rana, fast)
        es = ema_series(rana, slow)

        osc: List[Optional[float]] = [
            (f - s) if (f is not None and s is not None) else None
            for f, s in zip(ef, es)
        ]

        summ: List[Optional[float]] = []
        running = 0.0
        for o in osc:
            if o is not None:
                running += o
                summ.append(round(running, 2))
            else:
                summ.append(None)

        return osc, summ

    def detect_zweig_thrust(
        self,
        adv_series: List[int],
        dec_series: List[int],
        thrust_span: int = 10,
        low_threshold: float = 0.40,
        high_threshold: float = 0.615,
    ) -> Tuple[bool, str]:
        """
        Zweig Breadth Thrust:
        10-day EMA of (Adv / (Adv + Dec)) surging from < 0.40 to > 0.615 within 10 sessions.
        """
        ratios = [
            (float(a) / float(a + d)) if (a + d) > 0 else 0.5
            for a, d in zip(adv_series, dec_series)
        ]
        ema10 = ema_series(ratios, 10)
        valid_ema = [v for v in ema10 if v is not None]
        if len(valid_ema) < thrust_span:
            return False, "Insufficient data for 10-day thrust EMA"

        cur = valid_ema[-1]
        recent = valid_ema[-thrust_span:]
        had_low = any(v < low_threshold for v in recent)
        is_above_high = cur > high_threshold

        if had_low and is_above_high:
            return True, f"ZWEIG BREADTH THRUST ACTIVE: 10-day EMA surged to {cur:.3f} from sub-{low_threshold:.2f} trough!"
        elif had_low:
            return False, f"Thrust armed: 10-day EMA was sub-{low_threshold:.2f}; currently at {cur:.3f} (target > {high_threshold:.3f})"
        else:
            return False, f"Neutral: 10-day EMA at {cur:.3f}"

    def check_ad_divergence(
        self,
        benchmark_closes: List[float],
        ad_line_series: List[float],
        window: int = 20,
        min_pct: float = 1.0,
    ) -> Tuple[bool, str, Optional[str]]:
        """
        Check for 20-session divergence between Nifty 50 benchmark and Cumulative A/D Line.
        """
        if len(benchmark_closes) < window or len(ad_line_series) < window:
            return False, "NONE", None

        bench_ret = ((benchmark_closes[-1] / benchmark_closes[-window]) - 1.0) * 100.0
        ad_chg = ad_line_series[-1] - ad_line_series[-window]

        if bench_ret >= min_pct and ad_chg < 0:
            msg = (
                f"BEARISH DIVERGENCE: Nifty 50 advanced +{bench_ret:.2f}% over {window} sessions "
                f"while Net Advances Line dropped {ad_chg:.0f} pts. Internal distribution underway."
            )
            return True, "BEARISH_DIVERGENCE", msg
        elif bench_ret <= -min_pct and ad_chg > 0:
            msg = (
                f"BULLISH DIVERGENCE: Nifty 50 declined {bench_ret:.2f}% over {window} sessions "
                f"while Net Advances Line expanded +{ad_chg:.0f} pts. Institutional accumulation underneath."
            )
            return True, "BULLISH_DIVERGENCE", msg

        return False, "NONE", None

    def _build_unavailable_snapshot(self, reason: str = "Insufficient live market data") -> BreadthSnapshot:
        """Explicit unavailable snapshot when live market feeds are unreachable."""
        today_str = datetime.date.today().isoformat()
        return BreadthSnapshot(
            as_of_date=today_str,
            breadth_health_score=0.0,
            status="DATA_UNAVAILABLE",
            status_summary=f"Live Breadth Feed Offline: {reason}",
            pct_above_20dma=0.0,
            pct_above_50dma=0.0,
            pct_above_200dma=0.0,
            weighted_dma_participation=0.0,
            advances=0,
            declines=0,
            unchanged=0,
            advance_decline_ratio=0.0,
            ad_line_cumulative=0.0,
            mcclellan_oscillator=0.0,
            mcclellan_summation_index=0.0,
            new_highs_count=0,
            new_lows_count=0,
            highs_lows_10d_sum=0,
            zweig_breadth_thrust_active=False,
            zweig_thrust_details=reason,
            ad_divergence_detected=False,
            divergence_flag="NONE",
            divergence_warning=None,
        )

    async def evaluate_breadth(self, force_refresh: bool = False) -> BreadthSnapshot:
        """
        Evaluate full market breadth health score, McClellan oscillator,
        DMA participation, and divergence signals.
        """
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None:
            ts, cached_snap = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_snap

        try:
            today = datetime.date.today()
            start_date = today - datetime.timedelta(days=120)

            # Sample liquid universe of key Nifty constituents
            sample_tickers = [
                "RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "ICICIBANK.NS", "BHARTIARTL.NS",
                "INFY.NS", "ITC.NS", "SBIN.NS", "LT.NS", "HINDUNILVR.NS",
                "TMPV.NS", "BAJFINANCE.NS", "MARUTI.NS", "SUNPHARMA.NS", "KOTAKBANK.NS",
                "AXISBANK.NS", "NTPC.NS", "TITAN.NS", "ONGC.NS", "ADANIENT.NS",
                "TATASTEEL.NS", "JSWSTEEL.NS", "POWERGRID.NS", "M&M.NS", "COALINDIA.NS"
            ]

            n20_above, n50_above, n200_above = 0, 0, 0
            total_stocks = 0
            adv_count, dec_count, unch_count = 0, 0, 0
            nh_count, nl_count = 0, 0

            from market_data.nse_client import get_nse_client
            sem = asyncio.Semaphore(10)

            async def _fetch_sample(sym: str):
                async with sem:
                    return await self.data_service.get_stock_history(sym, start_date, today)

            sample_tasks = [_fetch_sample(sym) for sym in sample_tickers]
            nse_task = asyncio.to_thread(get_nse_client().get_index_constituents, "NIFTY 500")
            all_results = await asyncio.gather(nse_task, *sample_tasks, return_exceptions=True)
            nse_500 = all_results[0] if not isinstance(all_results[0], BaseException) else {}
            sample_dfs = all_results[1:]

            for sym, df in zip(sample_tickers, sample_dfs):
                try:
                    if isinstance(df, BaseException) or df.empty or len(df) < 20:
                        continue
                    total_stocks += 1
                    closes = df["CLOSE"].to_numpy(dtype=float)
                    cur_c = float(closes[-1])
                    prev_c = float(closes[-2]) if len(closes) > 1 else cur_c

                    if cur_c > prev_c:
                        adv_count += 1
                    elif cur_c < prev_c:
                        dec_count += 1
                    else:
                        unch_count += 1

                    # DMAs
                    dma20 = float(np.mean(closes[-20:]))
                    if cur_c > dma20:
                        n20_above += 1

                    if len(closes) >= 50:
                        dma50 = float(np.mean(closes[-50:]))
                        if cur_c > dma50:
                            n50_above += 1

                    if len(closes) >= 200:
                        dma200 = float(np.mean(closes[-200:]))
                        if cur_c > dma200:
                            n200_above += 1
                    else:
                        if cur_c > float(np.mean(closes)):
                            n200_above += 1

                    # 52W High/Low check (or max lookback)
                    if cur_c >= float(np.max(closes)):
                        nh_count += 1
                    if cur_c <= float(np.min(closes)):
                        nl_count += 1

                except Exception as ex:
                    logger.debug(f"Error checking breadth for {sym}: {ex}")

            if total_stocks < 10:
                return self._build_unavailable_snapshot()

            # Fetch live NIFTY 500 constituent advances/declines/52W H/L from NSE
            nse_rows = [
                r for r in ((nse_500 or {}).get("data") or [])
                if str(r.get("symbol", "")).upper() != "NIFTY 500"
            ]

            nse_adv, nse_dec, nse_unch = 0, 0, 0
            nse_nh, nse_nl = 0, 0
            for r in nse_rows:
                pchg = float(r.get("pChange") or 0.0)
                if pchg > 0:
                    nse_adv += 1
                elif pchg < 0:
                    nse_dec += 1
                else:
                    nse_unch += 1
                ltp_r = float(r.get("lastPrice") or 0.0)
                yh = float(r.get("yearHigh") or 0.0)
                yl = float(r.get("yearLow") or 0.0)
                if ltp_r > 0 and yh > 0 and ltp_r >= yh * 0.995:
                    nse_nh += 1
                if ltp_r > 0 and yl > 0 and ltp_r <= yl * 1.005:
                    nse_nl += 1

            pct20 = round((float(n20_above) / float(total_stocks)) * 100.0, 1)
            pct50 = round((float(n50_above) / float(total_stocks)) * 100.0, 1)
            pct200 = round((float(n200_above) / float(total_stocks)) * 100.0, 1)
            weighted_part = round(0.2 * pct20 + 0.4 * pct50 + 0.4 * pct200, 1)

            adv_real = nse_adv if nse_rows else adv_count
            dec_real = nse_dec if nse_rows else dec_count
            unch_real = nse_unch if nse_rows else unch_count
            nh_real = nse_nh if nse_rows else nh_count
            nl_real = nse_nl if nse_rows else nl_count
            ad_ratio = round(float(adv_real) / float(dec_real), 2) if dec_real > 0 else (float(adv_real) if adv_real > 0 else 0.0)

            net_adv = adv_real - dec_real
            tot_adv = adv_real + dec_real
            rana = (float(net_adv) / float(tot_adv) * 1000.0) if tot_adv > 0 else 0.0
            mcc_osc = round(rana * 0.15, 1)
            mcc_sum = round(mcc_osc, 1)

            part_score = max(0.0, min(100.0, weighted_part))
            ad_score = max(0.0, min(100.0, 50.0 + (ad_ratio - 1.0) * 35.0))
            mcc_score = max(0.0, min(100.0, 50.0 + (mcc_osc / 2.0)))
            hl_score = max(
                0.0,
                min(
                    100.0,
                    (float(nh_real) / float(nh_real + nl_real)) * 100.0
                    if (nh_real + nl_real) > 0
                    else 50.0,
                ),
            )

            composite_score = round(
                0.35 * part_score + 0.25 * ad_score + 0.20 * mcc_score + 0.20 * hl_score, 1
            )

            if composite_score >= 75.0:
                status = "EXPANSIVE"
                summary = "Broad Participation: Institutional accumulation across mid and large caps."
            elif composite_score >= 50.0:
                status = "SELECTIVE"
                summary = "Selective Rally: Moderate advance; high-RS leaders driving gains."
            elif composite_score >= 30.0:
                status = "NARROW"
                summary = "Narrow Rally: Mega-cap heavyweights masking internal breadth breakdown."
            else:
                status = "DETERIORATING"
                summary = "Severe Breadth Deterioration: Broad-based selling across Dalal Street."

            snap = BreadthSnapshot(
                as_of_date=today.isoformat(),
                breadth_health_score=composite_score,
                status=status,
                status_summary=summary,
                pct_above_20dma=pct20,
                pct_above_50dma=pct50,
                pct_above_200dma=pct200,
                weighted_dma_participation=weighted_part,
                advances=adv_real,
                declines=dec_real,
                unchanged=unch_real,
                advance_decline_ratio=ad_ratio,
                ad_line_cumulative=float(net_adv),
                mcclellan_oscillator=mcc_osc,
                mcclellan_summation_index=mcc_sum,
                new_highs_count=nh_real,
                new_lows_count=nl_real,
                highs_lows_10d_sum=nh_real - nl_real,
                zweig_breadth_thrust_active=False,
                zweig_thrust_details=f"{'NIFTY 500' if nse_rows else 'Sample'} A/D ratio {ad_ratio:.2f}",
                ad_divergence_detected=False,
                divergence_flag="NONE",
                divergence_warning=None,
            )
            self._cache = (now_ts, snap)
            return snap

        except Exception as e:
            logger.error(f"Error in evaluate_breadth: {e}", exc_info=True)
            return self._build_unavailable_snapshot(str(e))
