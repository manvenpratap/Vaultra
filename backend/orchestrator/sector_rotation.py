"""
backend/orchestrator/sector_rotation.py

NSE Sector Rotation & Relative Rotation Graph (RRG) Engine.
Calculates Relative Strength (RS), RS-Ratio (J-Ratio), and RS-Momentum (J-Momentum)
across 12 NSE sectoral & thematic indices against NIFTY 50 (^NSEI).
Classifies sectors into 4 RRG quadrants (Leading, Weakening, Lagging, Improving)
and measures the Cyclical vs Defensive capital tilt on Dalal Street.
"""
from __future__ import annotations

import asyncio
import datetime
import statistics
import logging
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

# Universe of 12 NSE Sectoral & Thematic Indices
# Groups:
#   cyclical  - domestic-growth / high-beta (earnings swing with capex, credit, commodities)
#   defensive - earnings less tied to Indian domestic cycle (staples, export IT, healthcare)
#   financial - rate-sensitive and institutional flow heavyweights
#   commodity - energy / oil & gas linked
#   theme     - policy / consumption thematic baskets
SECTOR_UNIVERSE = [
    {"key": "BANK", "label": "NIFTY BANK", "ticker": "^NSEBANK", "group": "financial"},
    {"key": "IT", "label": "NIFTY IT", "ticker": "^CNXIT", "group": "defensive"},
    {"key": "AUTO", "label": "NIFTY AUTO", "ticker": "^CNXAUTO", "group": "cyclical"},
    {"key": "PHARMA", "label": "NIFTY PHARMA", "ticker": "^CNXPHARMA", "group": "defensive"},
    {"key": "FMCG", "label": "NIFTY FMCG", "ticker": "^CNXFMCG", "group": "defensive"},
    {"key": "METAL", "label": "NIFTY METAL", "ticker": "^CNXMETAL", "group": "cyclical"},
    {"key": "REALTY", "label": "NIFTY REALTY", "ticker": "^CNXREALTY", "group": "cyclical"},
    {"key": "ENERGY", "label": "NIFTY ENERGY", "ticker": "^CNXENERGY", "group": "commodity"},
    {"key": "INFRA", "label": "NIFTY INFRA", "ticker": "^CNXINFRA", "group": "cyclical"},
    {"key": "PSUBANK", "label": "NIFTY PSU BANK", "ticker": "^CNXPSUBANK", "group": "cyclical"},
    {"key": "FINSERV", "label": "NIFTY FIN SERVICE", "ticker": "NIFTY_FIN_SERVICE.NS", "group": "financial"},
    {"key": "CONSUMPTION", "label": "NIFTY CONSUMPTION", "ticker": "^CNXCONSUM", "group": "theme"},
]
BENCHMARK_TICKER = "^NSEI"
BENCHMARK_LABEL = "NIFTY 50"


def ema_series(vals: List[float], n: int) -> List[Optional[float]]:
    """Calculates standard Exponential Moving Average seeded with SMA of first n elements."""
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


def sma_series(vals: List[Optional[float]], n: int) -> List[Optional[float]]:
    """Calculates Simple Moving Average over valid floats."""
    out: List[Optional[float]] = [None] * len(vals)
    if len(vals) < n:
        return out
    # Check if first n are not None
    if any(v is None for v in vals[:n]):
        # Fallback element by element
        for i in range(n - 1, len(vals)):
            window = vals[i - n + 1 : i + 1]
            if None not in window:
                out[i] = sum(window) / float(n)  # type: ignore
        return out

    s = sum(vals[:n])  # type: ignore
    out[n - 1] = s / float(n)
    for i in range(n, len(vals)):
        if vals[i] is None or vals[i - n] is None:
            out[i] = None
        else:
            s += vals[i] - vals[i - n]  # type: ignore
            out[i] = s / float(n)
    return out


@dataclass
class RRGTrailPoint:
    date: str
    rs_ratio: float
    rs_momentum: float
    quadrant: str


@dataclass
class SectorRRGDetail:
    key: str
    label: str
    ticker: str
    group: str  # cyclical, defensive, financial, commodity, theme
    current_price: float
    change_pct: float
    rs_ratio: float
    rs_momentum: float
    quadrant: str  # LEADING, WEAKENING, LAGGING, IMPROVING
    dma50_distance_pct: float
    dma200_distance_pct: float
    score: float
    weeks_in_quadrant: int
    tail: List[RRGTrailPoint] = field(default_factory=list)


@dataclass
class SectorRotationReport:
    as_of_date: str
    benchmark: str
    cyclical_vs_defensive_tilt: float  # -100 to +100
    tilt_label: str  # CYCLICAL_LEADERSHIP, DEFENSIVE_FLIGHT, NEUTRAL
    tilt_reason: str
    leading_sectors: List[str]
    improving_sectors: List[str]
    weakening_sectors: List[str]
    lagging_sectors: List[str]
    sectors: List[SectorRRGDetail] = field(default_factory=list)


class NSESectorRotationEngine:
    """
    RRG Quantitative rotation engine tracking relative strength trends
    across Indian sectoral benchmarks against the NIFTY 50.
    """

    def __init__(self, data_service: Optional[HistoricalDataService] = None):
        self.data_service = data_service or HistoricalDataService()
        self._cache: Optional[Tuple[float, SectorRotationReport]] = None
        self._cache_ttl = 300.0  # 5 minutes cache

    def _determine_quadrant(self, ratio: float, momentum: float) -> str:
        if ratio >= 100.0:
            return "LEADING" if momentum >= 100.0 else "WEAKENING"
        else:
            return "IMPROVING" if momentum >= 100.0 else "LAGGING"

    def compute_rrg_quadrants(
        self,
        sector_weekly_closes: List[float],
        bench_weekly_closes: List[float],
        smooth: int = 3,
        window: int = 10,
        momentum_lag: int = 4,
    ) -> Tuple[List[Optional[float]], List[Optional[float]]]:
        """
        Compute RS-Ratio and RS-Momentum series centered at 100.0.
        RS = 100 * Sector / Benchmark
        RS_smoothed = EMA(RS, smooth)
        RS-Ratio = 100 * RS_smoothed / SMA(RS_smoothed, window)
        RS-Momentum = 100 * RS-Ratio_t / RS-Ratio_(t - momentum_lag)
        """
        min_len = min(len(sector_weekly_closes), len(bench_weekly_closes))
        if min_len < (smooth + window + momentum_lag):
            return [None] * min_len, [None] * min_len

        s_closes = sector_weekly_closes[-min_len:]
        b_closes = bench_weekly_closes[-min_len:]

        rs = [100.0 * (s / b) for s, b in zip(s_closes, b_closes)]
        rs_smooth = ema_series(rs, smooth)
        rs_base = sma_series(rs_smooth, window)

        ratio: List[Optional[float]] = [None] * min_len
        for i in range(min_len):
            sm = rs_smooth[i]
            base = rs_base[i]
            if sm is not None and base is not None and base > 0:
                ratio[i] = 100.0 * (sm / base)

        momentum: List[Optional[float]] = [None] * min_len
        for i in range(momentum_lag, min_len):
            cur_r = ratio[i]
            lag_r = ratio[i - momentum_lag]
            if cur_r is not None and lag_r is not None and lag_r > 0:
                momentum[i] = 100.0 * (cur_r / lag_r)

        return ratio, momentum

    def _resample_to_weekly(self, df: pd.DataFrame) -> pd.DataFrame:
        """Takes a daily OHLCV DataFrame with DATE and CLOSE, returns weekly last closes."""
        if df.empty or "DATE" not in df.columns or "CLOSE" not in df.columns:
            return pd.DataFrame()
        work = df.copy()
        work["DT"] = pd.to_datetime(work["DATE"])
        work = work.sort_values("DT")
        work["YEAR_WEEK"] = work["DT"].apply(lambda d: d.strftime("%Y-%U"))
        # Keep last close of each week
        weekly = work.groupby("YEAR_WEEK").last().reset_index()
        weekly = weekly.sort_values("DT")
        return weekly

    async def evaluate_rotation(self, force_refresh: bool = False) -> SectorRotationReport:
        """
        Evaluate full RRG sector rotation across 12 NSE sectors against NIFTY 50.
        Uses cached report if within 5-minute TTL.
        """
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None:
            ts, cached_rep = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_rep

        try:
            today = datetime.date.today()
            start_date = today - datetime.timedelta(days=365)  # 1 year history

            # 1. Fetch Benchmark NIFTY 50 and all Sector Indices concurrently
            bench_task = self.data_service.get_stock_history(BENCHMARK_TICKER, start_date, today)
            sec_tasks = [self.data_service.get_stock_history(item["ticker"], start_date, today) for item in SECTOR_UNIVERSE]
            fetched_frames = await asyncio.gather(bench_task, *sec_tasks, return_exceptions=True)
            bench_df = fetched_frames[0]
            if isinstance(bench_df, BaseException) or bench_df.empty or len(bench_df) < 60:
                logger.warning("Insufficient live benchmark history for Sector RRG.")
                return SectorRotationReport(
                    as_of_date=today.isoformat(),
                    benchmark=BENCHMARK_LABEL,
                    cyclical_vs_defensive_tilt=0.0,
                    tilt_label="DATA_UNAVAILABLE",
                    tilt_reason="Insufficient live benchmark history for Sector RRG.",
                    leading_sectors=[],
                    improving_sectors=[],
                    weakening_sectors=[],
                    lagging_sectors=[],
                    sectors=[],
                )

            bench_weekly = self._resample_to_weekly(bench_df)
            bench_closes = bench_weekly["CLOSE"].to_numpy(dtype=float).tolist()

            details: List[SectorRRGDetail] = []
            leading, improving, weakening, lagging = [], [], [], []

            for item, sec_df in zip(SECTOR_UNIVERSE, fetched_frames[1:]):
                key = item["key"]
                label = item["label"]
                ticker = item["ticker"]
                group = item["group"]

                try:
                    if isinstance(sec_df, BaseException) or sec_df.empty or len(sec_df) < 60:
                        continue

                    cur_price = float(sec_df["CLOSE"].iloc[-1])
                    prev_price = float(sec_df["CLOSE"].iloc[-2]) if len(sec_df) > 1 else cur_price
                    chg_pct = round(((cur_price / prev_price) - 1.0) * 100.0, 2)

                    # Moving averages
                    closes_arr = sec_df["CLOSE"].to_numpy(dtype=float)
                    dma50 = float(sum(closes_arr[-50:]) / 50.0) if len(closes_arr) >= 50 else cur_price
                    dma200 = float(sum(closes_arr[-200:]) / 200.0) if len(closes_arr) >= 200 else cur_price
                    d50_dist = round(((cur_price / dma50) - 1.0) * 100.0, 2)
                    d200_dist = round(((cur_price / dma200) - 1.0) * 100.0, 2)

                    sec_weekly = self._resample_to_weekly(sec_df)
                    sec_closes = sec_weekly["CLOSE"].to_numpy(dtype=float).tolist()

                    ratios, momentums = self.compute_rrg_quadrants(sec_closes, bench_closes)
                    valid_pts = [
                        (r, m, d)
                        for r, m, d in zip(ratios, momentums, sec_weekly["DATE"].tolist())
                        if r is not None and m is not None
                    ]

                    if not valid_pts:
                        continue

                    cur_ratio, cur_mom, cur_date = valid_pts[-1]
                    cur_ratio_flt = round(float(cur_ratio), 2)
                    cur_mom_flt = round(float(cur_mom), 2)
                    quad = self._determine_quadrant(cur_ratio_flt, cur_mom_flt)

                    if quad == "LEADING":
                        leading.append(label)
                    elif quad == "IMPROVING":
                        improving.append(label)
                    elif quad == "WEAKENING":
                        weakening.append(label)
                    else:
                        lagging.append(label)

                    # Calculate weeks held in current quadrant
                    weeks_held = 0
                    for r, m, _ in reversed(valid_pts):
                        if self._determine_quadrant(r, m) == quad:
                            weeks_held += 1
                        else:
                            break

                    # Construct 5-point trail
                    tail_pts: List[RRGTrailPoint] = []
                    trail_slice = valid_pts[-6:]
                    for r, m, d in trail_slice:
                        rf, mf = round(float(r), 2), round(float(m), 2)
                        tail_pts.append(
                            RRGTrailPoint(
                                date=str(d),
                                rs_ratio=rf,
                                rs_momentum=mf,
                                quadrant=self._determine_quadrant(rf, mf),
                            )
                        )

                    score = round((cur_ratio_flt - 100.0) + (cur_mom_flt - 100.0), 2)

                    details.append(
                        SectorRRGDetail(
                            key=key,
                            label=label,
                            ticker=ticker,
                            group=group,
                            current_price=round(cur_price, 2),
                            change_pct=chg_pct,
                            rs_ratio=cur_ratio_flt,
                            rs_momentum=cur_mom_flt,
                            quadrant=quad,
                            dma50_distance_pct=d50_dist,
                            dma200_distance_pct=d200_dist,
                            score=score,
                            weeks_in_quadrant=weeks_held,
                            tail=tail_pts,
                        )
                    )
                except Exception as ex:
                    logger.warning(f"Error processing RRG for {key}: {ex}")

            # Cyclical vs Defensive tilt
            cyc = [d.rs_ratio for d in details if d.group == "cyclical"]
            dfn = [d.rs_ratio for d in details if d.group == "defensive"]
            if cyc and dfn:
                spread = statistics.fmean(cyc) - statistics.fmean(dfn)
                tilt_val = round(max(-100.0, min(100.0, spread * 20.0)), 1)
                if spread > 0.5:
                    tilt_lbl = "CYCLICAL_LEADERSHIP"
                    reason = "Cyclicals lead defensives; domestic risk-on appetite is strong."
                elif spread < -0.5:
                    tilt_lbl = "DEFENSIVE_FLIGHT"
                    reason = "Defensives outperform cyclicals; capital is rotating defensively."
                else:
                    tilt_lbl = "NEUTRAL"
                    reason = "Rotational equilibrium across Dalal Street."
            else:
                tilt_val = 0.0
                tilt_lbl = "NEUTRAL"
                reason = "Insufficient sector spread."

            report = SectorRotationReport(
                as_of_date=datetime.date.today().isoformat(),
                benchmark=BENCHMARK_LABEL,
                cyclical_vs_defensive_tilt=tilt_val,
                tilt_label=tilt_lbl,
                tilt_reason=reason,
                leading_sectors=leading,
                improving_sectors=improving,
                weakening_sectors=weakening,
                lagging_sectors=lagging,
                sectors=details,
            )
            self._record_intraday_snapshot(report)
            self._cache = (now_ts, report)
            return report

        except Exception as e:
            logger.error(f"Error in evaluate_rotation: {e}", exc_info=True)
            report = SectorRotationReport(
                as_of_date=datetime.date.today().isoformat(),
                benchmark=BENCHMARK_LABEL,
                cyclical_vs_defensive_tilt=0.0,
                tilt_label="NEUTRAL",
                tilt_reason="External sector data feed unreachable.",
                leading_sectors=[],
                improving_sectors=[],
                weakening_sectors=[],
                lagging_sectors=[],
                sectors=[],
            )
            self._cache = (now_ts, report)
            return report

    def _record_intraday_snapshot(self, report: SectorRotationReport) -> None:
        """Append 5-minute deduplicated intraday sector snapshot for rotation replay."""
        if not report.sectors:
            return
        hist = getattr(self, "_intraday_snaps", None)
        if hist is None:
            hist = []
            self._intraday_snaps = hist
        now_ts = datetime.datetime.now()
        if hist and (now_ts.timestamp() - float(hist[-1].get("ts", 0.0))) < 240.0:
            return
        hist.append({
            "ts": now_ts.timestamp(),
            "time": now_ts.strftime("%H:%M"),
            "sectors": {
                s.key: {
                    "label": s.label,
                    "change_pct": s.change_pct,
                    "rs_ratio": s.rs_ratio,
                    "rs_momentum": s.rs_momentum,
                    "quadrant": s.quadrant,
                }
                for s in report.sectors
            },
        })
        if len(hist) > 72:
            del hist[0 : len(hist) - 72]

    def get_intraday_replay(self) -> Dict[str, Any]:
        """Return accumulated intraday sector snapshots, split-zone bubbles, F&O trajectories, and 20 NSE themes."""
        from orchestrator.market_lab_bridge import NSE_THEMATIC_SECTORS
        snaps = list(getattr(self, "_intraday_snaps", []) or [])
        deltas: List[Dict[str, Any]] = []
        if snaps:
            latest = snaps[-1]["sectors"]
            baseline = snaps[-6]["sectors"] if len(snaps) >= 6 else snaps[0]["sectors"]
            base_time = snaps[-6]["time"] if len(snaps) >= 6 else snaps[0]["time"]
            for key, cur in latest.items():
                prev = baseline.get(key) or {}
                deltas.append({
                    "key": key,
                    "label": cur["label"],
                    "now_chg_pct": cur["change_pct"],
                    "prev_chg_pct": prev.get("change_pct"),
                    "delta_pct": round(float(cur["change_pct"]) - float(prev.get("change_pct", cur["change_pct"])), 2),
                    "rs_ratio_delta": round(float(cur["rs_ratio"]) - float(prev.get("rs_ratio", cur["rs_ratio"])), 2),
                    "quadrant": cur["quadrant"],
                    "baseline_time": base_time,
                })
            deltas.sort(key=lambda x: x["delta_pct"], reverse=True)

        # Split-zone sector bubbles from latest cached rotation report
        sector_bubbles: List[Dict[str, Any]] = []
        cached = getattr(self, "_cache", None)
        if cached and len(cached) == 2 and getattr(cached[1], "sectors", None):
            for s in cached[1].sectors:
                sector_bubbles.append({
                    "key": s.key,
                    "label": s.label,
                    "group": s.group,
                    "change_pct": round(float(s.change_pct), 2),
                    "rs_ratio": round(float(s.rs_ratio), 2),
                    "rs_momentum": round(float(s.rs_momentum), 2),
                    "quadrant": s.quadrant,
                    "score": round(float(s.score), 1),
                    "zone": "OUTPERFORMING" if float(s.change_pct) >= 0 else "LAGGING",
                })
            sector_bubbles.sort(key=lambda x: x["change_pct"], reverse=True)

        trajectories_payload = self._get_fno_intraday_trajectories()

        return {
            "status": "success",
            "snapshot_count": len(snaps),
            "snapshots": snaps[-12:],
            "intraday_movers": deltas,
            "sector_bubbles": sector_bubbles,
            "fno_trajectories": trajectories_payload.get("series", []),
            "benchmarks": trajectories_payload.get("benchmarks", []),
            "session_label": trajectories_payload.get("session_label"),
            "thematic_baskets": NSE_THEMATIC_SECTORS,
        }

    def _get_fno_intraday_trajectories(self) -> Dict[str, Any]:
        """Compute normalized % since 09:15 open trajectories across liquid F&O stocks + benchmarks via yfinance 5m."""
        import time as _t

        now = _t.time()
        cached = getattr(self, "_traj_cache", None)
        if cached and (now - cached[0]) < 180.0:
            return cached[1]

        fno_syms = [
            "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK",
            "BHARTIARTL", "LT", "HAL", "BEL", "TMPV", "MARUTI", "M&M",
            "BAJFINANCE", "SUNPHARMA", "TITAN", "TRENT", "ANGELONE", "CDSL",
        ]
        bench_map = {"^NSEI": "NIFTY 50", "^NSEBANK": "BANKNIFTY", "^BSESN": "SENSEX"}
        yf_tickers = [f"{s}.NS" for s in fno_syms] + list(bench_map.keys())
        series: List[Dict[str, Any]] = []
        benchmarks: List[Dict[str, Any]] = []
        session_label = None

        try:
            import yfinance as yf
            data = yf.download(
                yf_tickers,
                period="5d",
                interval="5m",
                group_by="ticker",
                progress=False,
                threads=True,
                timeout=10,
            )
            if data is not None and not data.empty:
                last_day = data.index[-1].date()
                session_label = str(last_day)
                day_df = data[data.index.date == last_day]

                for b_tkr, b_name in bench_map.items():
                    try:
                        sub = day_df[b_tkr] if isinstance(day_df.columns, pd.MultiIndex) else day_df
                        closes = sub["Close"].dropna().astype(float)
                        if len(closes) >= 2 and float(closes.iloc[0]) > 0:
                            o_px = float(sub["Open"].dropna().astype(float).iloc[0]) if not sub["Open"].dropna().empty else float(closes.iloc[0])
                            cur_px = float(closes.iloc[-1])
                            chg = round(((cur_px / o_px) - 1.0) * 100.0, 2) if o_px > 0 else 0.0
                            benchmarks.append({"symbol": b_name, "ltp": round(cur_px, 2), "change_pct": chg})
                    except Exception:
                        continue

                for sym in fno_syms:
                    yf_s = f"{sym}.NS"
                    try:
                        sub = day_df[yf_s] if isinstance(day_df.columns, pd.MultiIndex) else None
                        if sub is None or sub.empty:
                            continue
                        closes = sub["Close"].dropna().astype(float)
                        opens = sub["Open"].dropna().astype(float)
                        if len(closes) < 3:
                            continue
                        open_px = float(opens.iloc[0]) if not opens.empty else float(closes.iloc[0])
                        if open_px <= 0:
                            continue
                        # Downsample to <= 26 points per curve cleanly for fast SVG rendering
                        step = max(1, len(closes) // 26)
                        sampled = closes.iloc[::step]
                        if sampled.index[-1] != closes.index[-1]:
                            sampled = pd.concat([sampled, closes.iloc[[-1]]])
                        points = [
                            {
                                "time": ts.strftime("%H:%M"),
                                "pct": round(((float(px) / open_px) - 1.0) * 100.0, 2),
                            }
                            for ts, px in sampled.items()
                        ]
                        last_pct = points[-1]["pct"] if points else 0.0
                        series.append({
                            "symbol": sym,
                            "ltp": round(float(closes.iloc[-1]), 2),
                            "change_pct": last_pct,
                            "points": points,
                        })
                    except Exception:
                        continue

                series.sort(key=lambda x: x["change_pct"], reverse=True)
        except Exception as exc:
            logger.debug(f"F&O intraday trajectory fetch unavailable: {exc}")

        out = {"series": series, "benchmarks": benchmarks, "session_label": session_label}
        self._traj_cache = (now, out)
        return out
