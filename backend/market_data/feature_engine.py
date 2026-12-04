"""FeatureEngine for Batch Technical Indicators (ta) & O(1) Streaming Indicators (talipp)."""
from __future__ import annotations

import logging
from typing import Any, Dict

import pandas as pd

logger = logging.getLogger(__name__)

try:
    from ta.momentum import RSIIndicator
    from ta.trend import MACD, SMAIndicator
    from ta.volatility import AverageTrueRange, BollingerBands
    HAS_TA_LIB = True
except ImportError:
    HAS_TA_LIB = False

try:
    from talipp.indicators import ATR as _TalippATR, BB as _TalippBB, EMA as _TalippEMA, MACD as _TalippMACD, RSI as _TalippRSI
    from talipp.ohlcv import OHLCV
    HAS_TALIPP = True
except ImportError:
    HAS_TALIPP = False


def _col(df: pd.DataFrame, *names: str) -> pd.Series | None:
    for n in names:
        if n in df.columns:
            return pd.Series(df[n], index=df.index, dtype=float)
    return None


class FeatureEngine:
    """Computes institutional technical indicators on OHLCV DataFrames using `ta`."""

    def compute_indicators(self, df: pd.DataFrame) -> pd.DataFrame:
        if df.empty or len(df) < 20:
            return df
        out = df.copy()
        close = _col(out, "CLOSE", "close", "Close")
        high = _col(out, "HIGH", "high", "High")
        low = _col(out, "LOW", "low", "Low")
        if close is None:
            return out

        if HAS_TA_LIB:
            out["RSI_14"] = RSIIndicator(close=close, window=14).rsi()
            macd = MACD(close=close, window_slow=26, window_fast=12, window_sign=9)
            out["MACD_12_26_9"] = macd.macd()
            out["MACDs_12_26_9"] = macd.macd_signal()
            out["MACDh_12_26_9"] = macd.macd_diff()
            bb = BollingerBands(close=close, window=20, window_dev=2)
            out["BBU_20_2.0"] = bb.bollinger_hband()
            out["BBM_20_2.0"] = bb.bollinger_mavg()
            out["BBL_20_2.0"] = bb.bollinger_lband()
            if len(out) >= 50:
                out["SMA_50"] = SMAIndicator(close=close, window=50).sma_indicator()
            if len(out) >= 200:
                out["SMA_200"] = SMAIndicator(close=close, window=200).sma_indicator()
            if high is not None and low is not None and len(out) >= 15:
                out["ATRr_14"] = AverageTrueRange(high=high, low=low, close=close, window=14).average_true_range()
        return out

    def get_latest_signals(self, df: pd.DataFrame) -> dict:
        if df.empty:
            return {}
        return df.iloc[-1].to_dict()


class StreamingFeatureTracker:
    """O(1) incremental technical indicator updater powered by `talipp` for live tick/bar feeds."""

    def __init__(self) -> None:
        if HAS_TALIPP:
            self._ema9 = _TalippEMA(9)
            self._ema21 = _TalippEMA(21)
            self._rsi14 = _TalippRSI(14)
            self._macd = _TalippMACD(12, 26, 9)
            self._bb = _TalippBB(20, 2.0)
            self._atr14 = _TalippATR(14)
        else:
            self._ema9 = self._ema21 = self._rsi14 = self._macd = self._bb = self._atr14 = None

    def update(self, close: float, high: float | None = None, low: float | None = None, open_p: float | None = None) -> Dict[str, Any]:
        c = float(close)
        if not HAS_TALIPP:
            return {"close": c}
        self._ema9.add(c)
        self._ema21.add(c)
        self._rsi14.add(c)
        self._macd.add(c)
        self._bb.add(c)
        h = float(high if high is not None else c)
        l = float(low if low is not None else c)
        o = float(open_p if open_p is not None else c)
        self._atr14.add(OHLCV(o, h, l, c))

        macd_val = self._macd[-1] if len(self._macd) else None
        bb_val = self._bb[-1] if len(self._bb) else None
        return {
            "close": round(c, 2),
            "ema9": round(float(self._ema9[-1]), 2) if self._ema9[-1] is not None else None,
            "ema21": round(float(self._ema21[-1]), 2) if self._ema21[-1] is not None else None,
            "rsi14": round(float(self._rsi14[-1]), 2) if self._rsi14[-1] is not None else None,
            "atr14": round(float(self._atr14[-1]), 2) if self._atr14[-1] is not None else None,
            "macd": round(float(macd_val.macd), 2) if macd_val and macd_val.macd is not None else None,
            "macd_signal": round(float(macd_val.signal), 2) if macd_val and macd_val.signal is not None else None,
            "bb_upper": round(float(bb_val.ub), 2) if bb_val and bb_val.ub is not None else None,
            "bb_lower": round(float(bb_val.lb), 2) if bb_val and bb_val.lb is not None else None,
        }
