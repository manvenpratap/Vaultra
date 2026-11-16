"""FeatureEngine for Technical Analysis."""
from __future__ import annotations
import pandas as pd
import logging

logger = logging.getLogger(__name__)

try:
    import pandas_ta as ta  # type: ignore # noqa: F401
    HAS_PANDAS_TA = True
except ImportError:
    HAS_PANDAS_TA = False
    logger.info("pandas_ta not installed. Technical indicators will be unavailable.")

class FeatureEngine:
    def compute_indicators(self, df: pd.DataFrame) -> pd.DataFrame:
        if df.empty or len(df) < 200:
            return df
        if not HAS_PANDAS_TA:
            logger.warning("pandas_ta not available, returning raw DataFrame.")
            return df
        
        df.ta.rsi(length=14, append=True)
        df.ta.macd(append=True)
        df.ta.bbands(append=True)
        df.ta.sma(length=50, append=True)
        df.ta.sma(length=200, append=True)
        df.ta.atr(length=14, append=True)
        return df

    def get_latest_signals(self, df: pd.DataFrame) -> dict:
        if df.empty:
            return {}
        latest = df.iloc[-1].to_dict()
        return latest
