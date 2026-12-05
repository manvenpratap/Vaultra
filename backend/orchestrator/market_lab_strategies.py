"""
Market-Lab Vectorized Swing & Intraday Strategies + Live VCP Radar + Adaptive Rotation.

Implements zero-lookahead signal generators ported from heysanjeevv/market-lab and
reads backfilled 5Y daily OHLCV pickles from MARKET_LAB_DATA_DIR with explicit
status reporting (no synthetic fallback data).
"""
from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from orchestrator.market_lab_bridge import (
    MARKET_LAB_DATA_DIR,
    get_backfill_status,
    get_pre_session_market_regime,
    load_market_lab_bars,
    load_nse_classification,
)

logger = logging.getLogger(__name__)

_RADAR_CACHE: Tuple[float, Dict[str, Any]] = (0.0, {})
_ROTATION_CACHE: Tuple[float, Dict[str, Any]] = (0.0, {})

MARKET_LAB_STRATEGY_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "pocket_pivot",
        "name": "Pocket Pivot (O'Neil Volume)",
        "category": "Market-Lab Swing",
        "description": "Up-day volume exceeds highest prior 10-day down-day volume while price holds above 10/50 MA.",
        "default_params": {"vol_lookback": 10, "trend_ma": 50},
    },
    {
        "id": "vcp_break",
        "name": "VCP Volatility Contraction Breakout",
        "category": "Market-Lab Swing",
        "description": "Minervini Trend Template + ATR contraction + high-volume breakout over 20-day pivot.",
        "default_params": {"pivot_period": 20, "vol_mult": 1.25},
    },
    {
        "id": "rs_leader",
        "name": "RS(63) Benchmark Leader Breakout",
        "category": "Market-Lab Swing",
        "description": "Buys 20-day high breakouts in stocks with superior 63-day relative strength vs NIFTY 50.",
        "default_params": {"rs_period": 63, "breakout_period": 20},
    },
    {
        "id": "pullback_20ema",
        "name": "20 EMA Uptrend Pullback",
        "category": "Market-Lab Swing",
        "description": "Primary uptrend pullback into 20 EMA followed by reversal close above prior day high.",
        "default_params": {"fast_ema": 20, "slow_ema": 50},
    },
    {
        "id": "rsi2_dip",
        "name": "RSI(2) Uptrend Snapback (<10)",
        "category": "Market-Lab Swing",
        "description": "Short-term RSI(2) flush below 10 inside primary 200-SMA uptrend, exiting into strength.",
        "default_params": {"rsi_thresh": 10, "sma_period": 200},
    },
    {
        "id": "three_down_uptrend",
        "name": "3-Down Days Reversal in Uptrend",
        "category": "Market-Lab Swing",
        "description": "Buys exhaustion reversals after 3 consecutive red sessions inside a rising 200-SMA uptrend.",
        "default_params": {"sma_period": 200, "down_days": 3},
    },
    {
        "id": "nr7_break",
        "name": "NR7 Narrow Range Expansion",
        "category": "Market-Lab Swing",
        "description": "Enters when price breaks above yesterday's high after recording the narrowest range in 7 bars.",
        "default_params": {"range_window": 7, "trend_ma": 50},
    },
    {
        "id": "inside_day_break",
        "name": "Inside Bar Volatility Breakout",
        "category": "Market-Lab Swing",
        "description": "Buys upside breakout from a tight Inside Bar coiled inside an established EMA50 trend.",
        "default_params": {"trend_ma": 50},
    },
    {
        "id": "orb15",
        "name": "Opening Range Expansion (ORB)",
        "category": "Market-Lab Intraday/Tactical",
        "description": "Breakout above opening range / prior 5-bar high confirmed by rising relative volume.",
        "default_params": {"range_bars": 5, "vol_mult": 1.2},
    },
    {
        "id": "cpr_break",
        "name": "CPR Pivot Range Breakout",
        "category": "Market-Lab Intraday/Tactical",
        "description": "Shifted prior-session Central Pivot Range breakout capturing directional expansion days.",
        "default_params": {"max_cpr_width_pct": 1.2},
    },
    {
        "id": "vwap_reclaim",
        "name": "Session / Rolling VWAP Reclaim",
        "category": "Market-Lab Intraday/Tactical",
        "description": "Enters when price reclaims VWAP from below with above-average participation.",
        "default_params": {"vwap_window": 20, "vol_mult": 1.1},
    },
]

MARKET_LAB_STRATEGY_IDS = {item["id"] for item in MARKET_LAB_STRATEGY_CATALOG}


def _wilder_rsi(close: pd.Series, period: int = 2) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_g = gain.ewm(alpha=1.0 / max(1, period), min_periods=period, adjust=False).mean()
    avg_l = loss.ewm(alpha=1.0 / max(1, period), min_periods=period, adjust=False).mean()
    rs = avg_g / avg_l.replace(0.0, np.nan)
    return (100.0 - (100.0 / (1.0 + rs))).fillna(50.0)


def compute_market_lab_signal(
    df: pd.DataFrame,
    strategy: str,
    params: Optional[Dict[str, Any]] = None,
    bm_df: Optional[pd.DataFrame] = None,
) -> Tuple[pd.Series, pd.Series]:
    """
    Compute vectorized zero-lookahead (buy_cond, sell_cond) boolean series
    on BacktestEngine DataFrame (`CLOSE`, optional `OPEN`, `HIGH`, `LOW`, `VOLUME`).
    """
    params = params or {}
    close = df["CLOSE"].astype(float)
    open_s = df["OPEN"].astype(float) if "OPEN" in df else close
    high = df["HIGH"].astype(float) if "HIGH" in df else close
    low = df["LOW"].astype(float) if "LOW" in df else close
    vol = df["VOLUME"].astype(float) if "VOLUME" in df else pd.Series(1.0, index=df.index)

    e10 = close.ewm(span=10, adjust=False).mean()
    e20 = close.ewm(span=20, adjust=False).mean()
    e21 = close.ewm(span=21, adjust=False).mean()
    e50 = close.ewm(span=50, adjust=False).mean()
    sma5 = close.rolling(5).mean()
    sma50 = close.rolling(50).mean().fillna(e50)
    sma200 = close.rolling(200).mean().fillna(sma50)

    vol_ma20 = vol.rolling(20).mean().fillna(vol).shift(1).replace(0.0, np.nan)
    tr = pd.concat(
        [
            high - low,
            (high - close.shift(1)).abs(),
            (low - close.shift(1)).abs(),
        ],
        axis=1,
    ).max(axis=1)
    atr10 = tr.rolling(10).mean()
    atr50 = tr.rolling(50).mean().fillna(atr10)

    buy = pd.Series(False, index=df.index)
    sell = pd.Series(False, index=df.index)

    if strategy == "pocket_pivot":
        lookback = int(params.get("vol_lookback", 10))
        trend_n = int(params.get("trend_ma", 50))
        trend_ma = close.rolling(trend_n).mean().fillna(sma50)
        down_vol = vol.where(close < close.shift(1), 0.0)
        max_down_vol = down_vol.rolling(lookback).max().shift(1).fillna(0.0)
        buy = (
            (close > open_s)
            & (close > trend_ma)
            & (close >= e10 * 0.995)
            & (vol > max_down_vol)
            & (vol > vol_ma20.fillna(0.0))
        )
        sell = close < e21

    elif strategy == "vcp_break":
        piv = int(params.get("pivot_period", 20))
        vol_mult = float(params.get("vol_mult", 1.25))
        trend_tpl = (close > sma50) & (sma50 >= sma200 * 0.99)
        tight = atr10.shift(1) < (0.85 * atr50.shift(1))
        prior_high = high.rolling(piv).max().shift(1)
        vol_ok = vol >= (vol_mult * vol_ma20.fillna(vol))
        buy = trend_tpl & tight & (close > prior_high) & vol_ok
        sell = close < e20

    elif strategy == "rs_leader":
        rs_n = int(params.get("rs_period", 63))
        brk_n = int(params.get("breakout_period", 20))
        stock_ret = close.pct_change(rs_n)
        if bm_df is not None and not bm_df.empty and "CLOSE" in bm_df:
            bm_aligned = bm_df["CLOSE"].reindex(df.index, method="ffill").astype(float)
            bm_ret = bm_aligned.pct_change(rs_n).fillna(0.0)
            rs_ok = stock_ret > bm_ret
        else:
            rs_ok = stock_ret > 0.08
        buy = (close > high.rolling(brk_n).max().shift(1)) & (close > sma50) & rs_ok
        sell = close < sma50

    elif strategy == "pullback_20ema":
        f_n = int(params.get("fast_ema", 20))
        s_n = int(params.get("slow_ema", 50))
        ema_f = close.ewm(span=f_n, adjust=False).mean()
        ema_s = close.ewm(span=s_n, adjust=False).mean()
        uptrend = (ema_f > ema_s) & (close > sma200)
        pulled = (low.shift(1) <= ema_f.shift(1) * 1.008) & (close.shift(1) >= ema_s.shift(1))
        buy = uptrend & pulled & (close > high.shift(1))
        sell = close < ema_s

    elif strategy == "rsi2_dip":
        rsi_t = float(params.get("rsi_thresh", 10.0))
        sma_n = int(params.get("sma_period", 200))
        sma_long = close.rolling(sma_n).mean().fillna(sma50)
        rsi2 = _wilder_rsi(close, 2)
        buy = (close > sma_long) & (rsi2.shift(1) < rsi_t) & (close > close.shift(1))
        sell = (close > sma5) | (rsi2 > 75.0)

    elif strategy == "three_down_uptrend":
        sma_n = int(params.get("sma_period", 200))
        sma_long = close.rolling(sma_n).mean().fillna(sma50)
        down1 = close.shift(1) < close.shift(2)
        down2 = close.shift(2) < close.shift(3)
        down3 = close.shift(3) < close.shift(4)
        buy = (close > sma_long) & down1 & down2 & down3 & (close > close.shift(1))
        sell = close < e10

    elif strategy == "nr7_break":
        win = int(params.get("range_window", 7))
        bar_range = high - low
        is_nr7_prev = bar_range.shift(1) <= bar_range.rolling(win).min().shift(1)
        buy = is_nr7_prev & (close > high.shift(1)) & (close > sma50)
        sell = close < low.rolling(3).min().shift(1)

    elif strategy == "inside_day_break":
        inside_prev = (high.shift(1) < high.shift(2)) & (low.shift(1) > low.shift(2))
        buy = inside_prev & (close > high.shift(1)) & (close > e50)
        sell = close < e21

    elif strategy == "orb15":
        win = int(params.get("range_bars", 5))
        vol_mult = float(params.get("vol_mult", 1.2))
        orb_hi = high.rolling(win).max().shift(1)
        orb_lo = low.rolling(win).min().shift(1)
        vol_ok = vol >= (vol_mult * vol_ma20.fillna(vol))
        buy = (close > orb_hi) & (close > e20) & vol_ok
        sell = close < orb_lo

    elif strategy == "cpr_break":
        max_w = float(params.get("max_cpr_width_pct", 1.2))
        prev_p = (high.shift(1) + low.shift(1) + close.shift(1)) / 3.0
        prev_bc = (high.shift(1) + low.shift(1)) / 2.0
        prev_tc = 2.0 * prev_p - prev_bc
        cpr_hi = np.maximum(prev_tc, prev_bc)
        cpr_lo = np.minimum(prev_tc, prev_bc)
        width_pct = ((cpr_hi - cpr_lo) / prev_p.replace(0.0, np.nan)) * 100.0
        buy = (width_pct <= max_w) & (close > cpr_hi) & (close.shift(1) <= cpr_hi.shift(1))
        sell = close < prev_p

    elif strategy == "vwap_reclaim":
        win = int(params.get("vwap_window", 20))
        vol_mult = float(params.get("vol_mult", 1.1))
        typical = (high + low + close) / 3.0
        tpv = (typical * vol).rolling(win).sum()
        vsum = vol.rolling(win).sum().replace(0.0, np.nan)
        rvwap = tpv / vsum
        vol_ok = vol >= (vol_mult * vol_ma20.fillna(vol))
        buy = (close > rvwap) & (close.shift(1) <= rvwap.shift(1)) & vol_ok
        sell = close < rvwap

    return buy.fillna(False), sell.fillna(False)


MARKET_LAB_EXIT_RULES: Dict[str, str] = {
    "trail3": "3-ATR Trailing Stop (BE at +1R)",
    "ema20": "Close below 20 EMA",
    "rr2_20": "2R Target or 20 Bars",
    "rr3_40": "3R Target or 40 Bars",
    "time5": "5-Bar Time Exit",
    "time10": "10-Bar Time Exit",
    "mr5": "Close above 5 SMA (Max 10 Bars)",
}


def apply_market_lab_exit_rule(
    df: pd.DataFrame,
    buy_cond: pd.Series,
    sell_cond: pd.Series,
    exit_rule: str,
) -> Tuple[pd.Series, pd.Series]:
    """
    Apply any of Market-Lab's 7 exit overlays (`trail3`, `ema20`, `rr2_20`,
    `rr3_40`, `time5`, `time10`, `mr5`) with zero look-ahead bias (signal bar `i`
    enters at bar `ie = i + 1` Open, evaluates exits forward to bar `j`).
    """
    mode = (exit_rule or "").strip().lower()
    if mode not in MARKET_LAB_EXIT_RULES or df.empty:
        return buy_cond, sell_cond

    n = len(df)
    close = df["CLOSE"].astype(float).to_numpy()
    open_a = df["OPEN"].astype(float).to_numpy() if "OPEN" in df else close
    high = df["HIGH"].astype(float).to_numpy() if "HIGH" in df else close
    low = df["LOW"].astype(float).to_numpy() if "LOW" in df else close
    close_s = df["CLOSE"].astype(float)
    tr = pd.concat(
        [
            df["HIGH"].astype(float) - df["LOW"].astype(float) if "HIGH" in df and "LOW" in df else close_s * 0.02,
            (df["HIGH"].astype(float) - close_s.shift(1)).abs() if "HIGH" in df else close_s * 0.02,
            (df["LOW"].astype(float) - close_s.shift(1)).abs() if "LOW" in df else close_s * 0.02,
        ],
        axis=1,
    ).max(axis=1)
    atr = tr.rolling(14).mean().bfill().fillna(close_s * 0.02).to_numpy()
    ema20 = close_s.ewm(span=20, adjust=False).mean().to_numpy()
    sma5 = close_s.rolling(5).mean().bfill().to_numpy()

    maxd = {"rr2_20": 20, "rr3_40": 40, "time5": 5, "time10": 10, "mr5": 10, "trail3": 120, "ema20": 120}[mode]
    b_arr = np.asarray(buy_cond.fillna(False), dtype=bool)
    out_buy = np.zeros(n, dtype=bool)
    out_sell = np.zeros(n, dtype=bool)

    busy = -1
    for i in np.nonzero(b_arr)[0]:
        ie = i + 1
        if ie >= n or i <= busy:
            continue
        e = open_a[ie]
        stop_init = max(0.01, e - 2.0 * atr[i])
        r = max(0.01, e - stop_init)
        tgt = (e + 2.0 * r) if mode == "rr2_20" else ((e + 3.0 * r) if mode == "rr3_40" else None)
        st = stop_init
        peak = e
        exit_idx = min(n - 1, ie + maxd - 1)
        for j in range(ie, min(n, ie + maxd)):
            if (j > ie and open_a[j] <= st) or low[j] <= st:
                exit_idx = j
                break
            if tgt is not None and high[j] >= tgt:
                exit_idx = j
                break
            if mode == "mr5" and close[j] > sma5[j]:
                exit_idx = j
                break
            if mode == "ema20" and close[j] < ema20[j] and j > ie:
                exit_idx = j
                break
            if mode == "trail3":
                peak = max(peak, close[j])
                if peak >= e + r:
                    st = max(st, e)
                st = max(st, peak - 3.0 * atr[j])
        out_buy[i] = True
        out_sell[exit_idx] = True
        busy = exit_idx

    return pd.Series(out_buy, index=df.index), pd.Series(out_sell, index=df.index)


def _scan_vcp_setups_from_pickles(limit: int = 30, max_files: int = 120) -> List[Dict[str, Any]]:
    """
    Scan live backfilled 1d pickles from MARKET_LAB_DATA_DIR/bars/1d for VCP,
    Pocket Pivot, and 20EMA Pullback swing setups without synthetic data.
    """
    daily_dir = MARKET_LAB_DATA_DIR / "bars" / "1d"
    if not daily_dir.exists():
        return []

    cls_map = load_nse_classification()
    skip_indices = {"NIFTY", "BANKNIFTY", "NIFTYIT", "NIFTYMIDCAP100", "NIFTYSMALLCAP100", "INDIAVIX", "SENSEX"}
    pkls = sorted(p for p in daily_dir.glob("*.pkl") if p.stem not in skip_indices)

    setups: List[Dict[str, Any]] = []
    for pkl in pkls[:max_files]:
        sym = pkl.stem
        df = load_market_lab_bars(sym, "1d")
        if df is None or len(df) < 210:
            continue
        c = df["Close"].astype(float)
        h = df["High"].astype(float)
        l_s = df["Low"].astype(float)
        v = df["Volume"].astype(float) if "Volume" in df.columns else pd.Series(1.0, index=df.index)

        ltp = float(c.iloc[-1])
        prev_c = float(c.iloc[-2])
        sma50 = float(c.rolling(50).mean().iloc[-1])
        sma200 = float(c.rolling(200).mean().iloc[-1])
        e20 = float(c.ewm(span=20, adjust=False).mean().iloc[-1])
        high52 = float(h.tail(252).max())
        from_52w = ((ltp / high52) - 1.0) * 100.0 if high52 > 0 else -99.0

        # Trend template check (Price > SMA50 > SMA200 and within 25% of 52W high)
        if not (ltp > sma50 and sma50 > sma200 and from_52w > -25.0):
            continue

        tr = pd.concat([h - l_s, (h - c.shift(1)).abs(), (l_s - c.shift(1)).abs()], axis=1).max(axis=1)
        atr10 = float(tr.rolling(10).mean().iloc[-1])
        atr50 = float(tr.rolling(50).mean().iloc[-1])
        contraction = (atr10 / atr50) if atr50 > 0 else 1.0

        pivot_high = float(h.iloc[-21:-1].max())
        vol_avg20 = float(v.iloc[-21:-1].mean())
        vol_ratio = (float(v.iloc[-1]) / vol_avg20) if vol_avg20 > 0 else 1.0
        pct_to_pivot = ((ltp - pivot_high) / pivot_high) * 100.0 if pivot_high > 0 else 0.0

        rs63 = ((ltp / float(c.iloc[-64])) - 1.0) * 100.0 if len(c) > 64 and c.iloc[-64] > 0 else 0.0

        state = "FORMING"
        pattern = "VCP Contraction"
        score = 55.0
        if ltp > pivot_high and vol_ratio >= 1.2:
            state = "SIGNAL"
            pattern = "VCP Breakout"
            score = 84.0 + min(12.0, vol_ratio * 3.0)
        elif abs(pct_to_pivot) <= 2.5 and contraction < 0.85:
            state = "FORMING"
            pattern = "Tight Pivot Base"
            score = 76.0 + min(14.0, (1.0 - contraction) * 30.0)
        elif float(l_s.iloc[-2]) <= e20 * 1.01 and ltp > float(h.iloc[-2]):
            state = "OPEN"
            pattern = "20EMA Pullback"
            score = 72.0 + min(12.0, rs63 * 0.2)
        else:
            continue

        score += max(0.0, min(8.0, rs63 * 0.15))
        sec_info = cls_map.get(sym, {}) if isinstance(cls_map, dict) else {}
        sector = sec_info.get("sector") or sec_info.get("industry") or "NSE"
        stop_loss = round(max(float(l_s.tail(5).min()), ltp - 1.8 * atr10), 2)
        target = round(ltp + 2.5 * (ltp - stop_loss), 2) if ltp > stop_loss else round(ltp * 1.08, 2)
        risk_sh = round(max(0.0, ltp - stop_loss), 2)
        reward_sh = round(max(0.0, target - ltp), 2)
        rr_ratio = round(reward_sh / risk_sh, 2) if risk_sh > 0 else 0.0

        setups.append({
            "symbol": sym,
            "sector": sector,
            "state": state,
            "pattern": pattern,
            "ltp": round(ltp, 2),
            "day_chg_pct": round(((ltp / prev_c) - 1.0) * 100.0, 2) if prev_c > 0 else 0.0,
            "pivot_level": round(pivot_high, 2),
            "trigger_price": round(pivot_high, 2),
            "dist_to_pivot_pct": round(pct_to_pivot, 2),
            "away_from_trigger_pct": round(-pct_to_pivot, 2),
            "vol_gate_met": bool(vol_ratio >= 1.2),
            "waiting_for_trigger": bool(state == "FORMING" and ltp <= pivot_high),
            "from_52w_high_pct": round(from_52w, 2),
            "atr_contraction": round(contraction, 2),
            "vol_ratio": round(vol_ratio, 2),
            "rs63_pct": round(rs63, 2),
            "stop_loss": stop_loss,
            "target": target,
            "risk_per_share": risk_sh,
            "reward_per_share": reward_sh,
            "rr_ratio": rr_ratio,
            "score": round(min(99.0, score), 1),
            "as_of": str(df.index[-1].date()),
        })

    order = {"SIGNAL": 0, "OPEN": 1, "FORMING": 2}
    setups.sort(key=lambda x: (order.get(x["state"], 9), -x["score"]))
    return setups[:limit]


def get_market_lab_swing_radar(limit: int = 25, force_refresh: bool = False) -> Dict[str, Any]:
    """
    Return Market-Lab live Swing Radar (VCP / Pullback / Pocket Pivot setups),
    pre-session Market Regime (ER10 + VIX), and top backtested combo metrics.
    """
    global _RADAR_CACHE
    now = time.time()
    if not force_refresh and _RADAR_CACHE[1] and (now - _RADAR_CACHE[0]) < 300.0:
        return _RADAR_CACHE[1]

    backfill = get_backfill_status()
    regime = get_pre_session_market_regime()

    summary_file = MARKET_LAB_DATA_DIR / "swing_summary.json"
    summary_combos: List[Dict[str, Any]] = []
    summary_meta: Dict[str, Any] = {}
    if summary_file.exists():
        try:
            raw = json.loads(summary_file.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                summary_meta = {
                    "built": raw.get("built"),
                    "stocks": raw.get("stocks"),
                    "trades": raw.get("trades"),
                    "cost_pct": raw.get("cost_pct"),
                    "candidate": raw.get("candidate"),
                }
                combos = raw.get("top") or raw.get("combos") or raw.get("strategies") or []
                if isinstance(combos, dict):
                    summary_combos = [{"name": k, **v} for k, v in combos.items() if isinstance(v, dict)][:12]
                elif isinstance(combos, list):
                    summary_combos = combos[:12]
        except Exception as exc:
            logger.debug(f"Failed parsing swing_summary.json: {exc}")

    setups = _scan_vcp_setups_from_pickles(limit=limit)
    if not setups and backfill.get("daily_symbols", 0) == 0:
        res = {
            "status": "unavailable",
            "message": "Market-Lab 5Y daily backfill has not populated data pickles yet.",
            "backfill": backfill,
            "regime": regime,
            "setups": [],
            "top_swing_combos": summary_combos,
            "summary_meta": summary_meta,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        return res

    res = {
        "status": "success" if setups else "partial",
        "backfill": backfill,
        "regime": regime,
        "setups": setups,
        "top_swing_combos": summary_combos,
        "summary_meta": summary_meta,
        "scanned_daily_files": backfill.get("daily_symbols", 0),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    _RADAR_CACHE = (now, res)
    return res


def get_adaptive_rotation_report(force_refresh: bool = False) -> Dict[str, Any]:
    """
    Run rolling monthly out-of-sample adaptive strategy rotation across cached
    NIFTY & Nifty-500 daily bars for top Market-Lab swing strategies.
    Returns explicit status if insufficient daily bars exist (no synthetic data).
    """
    global _ROTATION_CACHE
    now = time.time()
    if not force_refresh and _ROTATION_CACHE[1] and (now - _ROTATION_CACHE[0]) < 900.0:
        return _ROTATION_CACHE[1]

    backfill = get_backfill_status()
    nifty = load_market_lab_bars("NIFTY", "1d")
    if nifty is None or len(nifty) < 252:
        return {
            "status": "unavailable",
            "message": "Requires NIFTY 5Y daily bars in Market-Lab store for adaptive walk-forward rotation.",
            "backfill": backfill,
            "months": [],
            "strategy_leaderboard": [],
        }

    strats = ["pocket_pivot", "vcp_break", "rs_leader", "pullback_20ema", "rsi2_dip", "nr7_break"]
    daily_dir = MARKET_LAB_DATA_DIR / "bars" / "1d"
    sample_syms = ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "LT", "BHARTIARTL", "AXISBANK", "TITAN", "MARUTI", "SUNPHARMA", "TATASTEEL", "BEL", "HAL", "TRENT"]
    loaded: Dict[str, pd.DataFrame] = {}
    for sym in sample_syms:
        df = load_market_lab_bars(sym, "1d")
        if df is not None and len(df) >= 252:
            norm = df.rename(columns={"Open": "OPEN", "High": "HIGH", "Low": "LOW", "Close": "CLOSE", "Volume": "VOLUME"})
            loaded[sym] = norm
    if len(loaded) < 6 and daily_dir.exists():
        for pkl in sorted(daily_dir.glob("*.pkl"))[:20]:
            sym = pkl.stem
            if sym in loaded or sym in ("NIFTY", "BANKNIFTY", "INDIAVIX", "SENSEX"):
                continue
            df = load_market_lab_bars(sym, "1d")
            if df is not None and len(df) >= 252:
                loaded[sym] = df.rename(columns={"Open": "OPEN", "High": "HIGH", "Low": "LOW", "Close": "CLOSE", "Volume": "VOLUME"})
            if len(loaded) >= 12:
                break

    if not loaded:
        return {
            "status": "unavailable",
            "message": "Insufficient stock daily bars in Market-Lab store.",
            "backfill": backfill,
            "months": [],
            "strategy_leaderboard": [],
        }

    bm_df = nifty.rename(columns={"Open": "OPEN", "High": "HIGH", "Low": "LOW", "Close": "CLOSE", "Volume": "VOLUME"})
    # Build daily forward return series per strategy across sampled liquid universe
    strat_daily: Dict[str, pd.Series] = {}
    for st in strats:
        per_sym_ret: List[pd.Series] = []
        for sym, sdf in loaded.items():
            buy_c, sell_c = compute_market_lab_signal(sdf, st, bm_df=bm_df)
            pos = pd.Series(np.nan, index=sdf.index, dtype=float)
            pos[buy_c] = 1.0
            pos[sell_c] = 0.0
            held = pos.ffill().fillna(0.0).shift(1).fillna(0.0)
            bar_ret = sdf["CLOSE"].astype(float).pct_change().fillna(0.0)
            per_sym_ret.append(held * bar_ret)
        combined = pd.concat(per_sym_ret, axis=1).mean(axis=1).fillna(0.0)
        strat_daily[st] = combined

    panel = pd.DataFrame(strat_daily).dropna(how="all")
    panel["ym"] = panel.index.strftime("%Y-%m")
    months = sorted(panel["ym"].unique())
    if len(months) < 5:
        return {
            "status": "unavailable",
            "message": "Need at least 5 calendar months of overlapping history.",
            "backfill": backfill,
            "months": [],
            "strategy_leaderboard": [],
        }

    # Walk-forward monthly rotation: pick top strategy on trailing 3 months, apply to month t
    rot_rows: List[Dict[str, Any]] = []
    eq_adaptive = 1.0
    eq_bh = 1.0
    bm_ret = bm_df["CLOSE"].astype(float).pct_change().fillna(0.0)
    bm_ym = bm_ret.index.strftime("%Y-%m")

    for i in range(3, len(months)):
        m = months[i]
        train_ms = set(months[i - 3 : i])
        train_slice = panel[panel["ym"].isin(train_ms)].drop(columns=["ym"])
        # Rank by trailing 3-month cumulative return - drawdown penalty
        scores: Dict[str, float] = {}
        for st in strats:
            r = train_slice[st]
            cum = float((1.0 + r).prod() - 1.0)
            eq_tr = (1.0 + r).cumprod()
            dd = float((eq_tr / eq_tr.cummax() - 1.0).min())
            scores[st] = cum + 0.5 * dd
        winner = max(scores, key=lambda k: scores[k])
        oos_slice = panel[panel["ym"] == m]
        oos_ret = float((1.0 + oos_slice[winner]).prod() - 1.0) * 100.0
        bm_month_ret = float((1.0 + bm_ret[bm_ym == m]).prod() - 1.0) * 100.0
        eq_adaptive *= (1.0 + oos_ret / 100.0)
        eq_bh *= (1.0 + bm_month_ret / 100.0)
        rot_rows.append({
            "month": m,
            "selected_strategy": winner,
            "oos_return_pct": round(oos_ret, 2),
            "nifty_return_pct": round(bm_month_ret, 2),
            "alpha_pct": round(oos_ret - bm_month_ret, 2),
            "cumulative_adaptive_pct": round((eq_adaptive - 1.0) * 100.0, 2),
        })

    leaderboard = []
    for st in strats:
        r = panel[st]
        tot = float((1.0 + r).prod() - 1.0) * 100.0
        eq = (1.0 + r).cumprod()
        max_dd = abs(float((eq / eq.cummax() - 1.0).min())) * 100.0
        sharpe = float((r.mean() / r.std()) * np.sqrt(252)) if r.std() > 0 else 0.0
        leaderboard.append({
            "strategy_id": st,
            "total_return_pct": round(tot, 2),
            "max_drawdown_pct": round(max_dd, 2),
            "sharpe_ratio": round(sharpe, 2),
        })
    leaderboard.sort(key=lambda x: x["sharpe_ratio"], reverse=True)

    strategy_names = {item["id"]: item["name"] for item in MARKET_LAB_STRATEGY_CATALOG}
    recommended_id = rot_rows[-1]["selected_strategy"] if rot_rows else leaderboard[0]["strategy_id"]

    res = {
        "status": "success",
        "universe_sample_count": len(loaded),
        "months_evaluated": len(rot_rows),
        "adaptive_total_return_pct": round((eq_adaptive - 1.0) * 100.0, 2),
        "benchmark_total_return_pct": round((eq_bh - 1.0) * 100.0, 2),
        "alpha_vs_nifty_pct": round(((eq_adaptive - eq_bh) * 100.0), 2),
        "current_recommended_strategy": recommended_id,
        "current_recommended_strategy_name": strategy_names.get(
            recommended_id, recommended_id.replace("_", " ").title()
        ),
        "months": rot_rows[-18:],
        "strategy_leaderboard": leaderboard,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    _ROTATION_CACHE = (now, res)
    return res


def get_symbol_swing_inspector(
    symbol: str,
    strategy_id: str = "vcp_break",
    cost_pct: float = 0.342,
) -> Dict[str, Any]:
    """Compute live setup trigger readiness, Nifty 200-EMA regime gate, and symbol historical Net-R stats."""
    clean_sym = symbol.strip().upper().replace(".NS", "").replace("NSE:", "")
    df_raw = load_market_lab_bars(clean_sym, "1d")
    if df_raw is None or len(df_raw) < 60:
        return {
            "status": "unavailable",
            "symbol": clean_sym,
            "strategy_id": strategy_id,
            "message": f"Insufficient Market-Lab 5Y daily bars for {clean_sym}.",
        }

    df = df_raw.rename(
        columns={"Open": "OPEN", "High": "HIGH", "Low": "LOW", "Close": "CLOSE", "Volume": "VOLUME"}
    ).copy()
    nifty_raw = load_market_lab_bars("NIFTY", "1d")
    bm_df = (
        nifty_raw.rename(
            columns={"Open": "OPEN", "High": "HIGH", "Low": "LOW", "Close": "CLOSE", "Volume": "VOLUME"}
        )
        if nifty_raw is not None and not nifty_raw.empty
        else None
    )
    regime = get_pre_session_market_regime()

    c = df["CLOSE"].astype(float)
    h = df["HIGH"].astype(float)
    l_s = df["LOW"].astype(float)
    v = df["VOLUME"].astype(float)
    ltp = float(c.iloc[-1])

    tr = pd.concat(
        [(h - l_s), (h - c.shift(1)).abs(), (l_s - c.shift(1)).abs()], axis=1
    ).max(axis=1)
    atr10 = float(tr.rolling(10).mean().iloc[-1])
    if not np.isfinite(atr10) or atr10 <= 0:
        atr10 = max(ltp * 0.02, 0.5)

    pivot_high = float(h.iloc[-21:-1].max())
    vol_avg20 = float(v.iloc[-21:-1].mean())
    vol_ratio = (float(v.iloc[-1]) / vol_avg20) if vol_avg20 > 0 else 1.0
    away_pct = ((pivot_high - ltp) / ltp) * 100.0 if ltp > 0 else 0.0

    stop_loss = round(max(float(l_s.tail(5).min()), ltp - 1.8 * atr10), 2)
    ref_entry = pivot_high if ltp < pivot_high else ltp
    risk_ps = max(0.01, round(ref_entry - stop_loss, 2))
    target = round(ref_entry + 2.5 * risk_ps, 2)
    reward_ps = round(max(0.0, target - ref_entry), 2)
    rr_ratio = round(reward_ps / risk_ps, 2) if risk_ps > 0 else 0.0

    rs63 = ((ltp / float(c.iloc[-64])) - 1.0) * 100.0 if len(c) > 64 and c.iloc[-64] > 0 else 0.0
    if ltp >= pivot_high and vol_ratio >= 1.2:
        setup_state = "SIGNAL_TRIGGERED"
    elif away_pct <= 3.0 and ltp >= float(c.ewm(span=50, adjust=False).mean().iloc[-1]):
        setup_state = "SETUP_READY"
    else:
        setup_state = "WATCH"

    # Simulate historical signals for this symbol & strategy net of statutory + slippage drag
    strat = strategy_id if strategy_id in MARKET_LAB_STRATEGY_IDS else "vcp_break"
    buy_c, sell_c = compute_market_lab_signal(df, strat, bm_df=bm_df)
    trades: List[Dict[str, Any]] = []
    in_pos = False
    entry_px = 0.0
    entry_stop = 0.0
    entry_idx = 0
    tr_s = tr.rolling(10).mean().bfill().fillna(ltp * 0.02)

    dates = df.index
    for i in range(1, len(df)):
        if not in_pos and bool(buy_c.iloc[i - 1]):
            entry_px = float(c.iloc[i - 1])
            risk_init = max(float(tr_s.iloc[i - 1]) * 1.8, entry_px * 0.015)
            entry_stop = entry_px - risk_init
            entry_idx = i - 1
            in_pos = True
        elif in_pos:
            px_now = float(c.iloc[i])
            hold = i - entry_idx
            hit_stop = float(l_s.iloc[i]) <= entry_stop
            exit_sig = bool(sell_c.iloc[i])
            if hit_stop or exit_sig or hold >= 40 or i == len(df) - 1:
                exit_px = entry_stop if hit_stop else px_now
                gross_pct = ((exit_px / entry_px) - 1.0) * 100.0 if entry_px > 0 else 0.0
                net_pct = gross_pct - cost_pct
                risk_unit = max(entry_px - entry_stop, 0.01)
                net_r = ((exit_px - entry_px) - entry_px * (cost_pct / 100.0)) / risk_unit
                trades.append({
                    "entry_date": str(dates[entry_idx].date()),
                    "exit_date": str(dates[i].date()),
                    "entry_price": round(entry_px, 2),
                    "exit_price": round(exit_px, 2),
                    "hold_days": hold,
                    "return_pct": round(net_pct, 2),
                    "r_multiple": round(net_r, 2),
                })
                in_pos = False

    n_trades = len(trades)
    wins = sum(1 for t in trades if t["return_pct"] > 0)
    win_rate = round((wins / n_trades) * 100.0, 1) if n_trades else 0.0
    net_r_total = round(sum(t["r_multiple"] for t in trades), 2)
    sum_ret = round(sum(t["return_pct"] for t in trades), 2)
    avg_r = round(net_r_total / n_trades, 3) if n_trades else 0.0
    avg_hold = int(round(sum(t["hold_days"] for t in trades) / n_trades)) if n_trades else 0

    strat_meta = next((s for s in MARKET_LAB_STRATEGY_CATALOG if s["id"] == strat), MARKET_LAB_STRATEGY_CATALOG[1])
    cls_map = load_nse_classification()
    sec_info = cls_map.get(clean_sym, {}) if isinstance(cls_map, dict) else {}

    return {
        "status": "success",
        "symbol": clean_sym,
        "sector": sec_info.get("sector") or sec_info.get("industry") or "NSE",
        "strategy_id": strat,
        "strategy_name": strat_meta["name"],
        "cost_pct_assumed": cost_pct,
        "setup": {
            "state": setup_state,
            "ltp": round(ltp, 2),
            "trigger_price": round(pivot_high, 2),
            "away_pct": round(away_pct, 2),
            "vol_ratio": round(vol_ratio, 2),
            "vol_required": 1.2,
            "stop_loss": stop_loss,
            "target": target,
            "risk_per_share": risk_ps,
            "reward_per_share": reward_ps,
            "rr_ratio": rr_ratio,
            "rs63_pct": round(rs63, 2),
            "as_of": str(dates[-1].date()),
        },
        "market_filter": {
            "nifty_above_200ema": regime.get("nifty_above_200ema", True),
            "nifty_close": regime.get("nifty_close"),
            "nifty_ema200": regime.get("nifty_ema200"),
            "status": "ACTIVE" if regime.get("nifty_above_200ema", True) else "WAIT",
            "label": (
                "Market Filter ON (Nifty above 200-EMA)"
                if regime.get("nifty_above_200ema", True)
                else "Market Filter OFF (Nifty under 200-EMA): wait"
            ),
        },
        "historical_stats": {
            "trades": n_trades,
            "win_rate_pct": win_rate,
            "net_r": net_r_total,
            "sum_return_pct": sum_ret,
            "avg_r_per_trade": avg_r,
            "avg_hold_days": avg_hold,
        },
        "recent_trades": list(reversed(trades[-6:])),
    }
