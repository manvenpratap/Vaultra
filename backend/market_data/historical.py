"""HistoricalDataService fetching real NSE historical market data with high-performance caching & async threads."""
from __future__ import annotations
import asyncio
import time
import pandas as pd
import datetime
import logging
from typing import Dict, Tuple, Any
import yfinance as yf

logger = logging.getLogger(__name__)

SYMBOL_MAP = {
    "NIFTY 50": "^NSEI",
    "NIFTY50": "^NSEI",
    "NIFTY": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "NIFTY BANK": "^NSEBANK",
    "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
    "MIDCPNIFTY": "NIFTY_MID_SELECT.NS",
    "SENSEX": "^BSESN",
    "BSE:SENSEX": "^BSESN",
    "NSE": "NSE.BO",
    "BSE:NSE": "NSE.BO",
    "NSE:NSE": "NSE.BO",
    "NSDL": "NSDL.BO",
    "BSE:NSDL": "NSDL.BO",
    "NSE:NSDL": "NSDL.BO",
}

def clean_symbol(sym: str) -> str:
    sym_upper = sym.strip().upper()
    if sym_upper in SYMBOL_MAP:
        return SYMBOL_MAP[sym_upper]
    if sym_upper.startswith("BSE:"):
        raw = sym_upper[4:].strip()
        if raw in SYMBOL_MAP:
            return SYMBOL_MAP[raw]
        return f"{raw}.BO"
    if sym_upper.startswith("NSE:"):
        raw = sym_upper[4:].strip()
        if raw in SYMBOL_MAP:
            return SYMBOL_MAP[raw]
        return f"{raw}.NS"
    if sym_upper.endswith(".BO") or sym_upper.endswith(".NS") or sym_upper.startswith("^"):
        return sym_upper
    return f"{sym_upper}.NS"

class HistoricalDataService:
    CACHE_TTL = 300.0  # 5 minutes cache for historical OHLCV data

    def __init__(self):
        self._history_cache: Dict[str, Tuple[float, pd.DataFrame]] = {}
        self._in_flight: Dict[str, asyncio.Future] = {}

    def _sync_fetch_history(self, yf_sym: str, start_str: str, end_str: str) -> pd.DataFrame:
        try:
            ticker = yf.Ticker(yf_sym)
            df = ticker.history(start=start_str, end=end_str)
            if df.empty:
                return pd.DataFrame()

            df = df.reset_index()
            df = df.rename(columns={
                "Date": "DATE",
                "Open": "OPEN",
                "High": "HIGH",
                "Low": "LOW",
                "Close": "CLOSE",
                "Volume": "VOLUME"
            })
            df = df.dropna(subset=["CLOSE"]).copy()
            df["OPEN"] = df["OPEN"].fillna(df["CLOSE"])
            df["HIGH"] = df["HIGH"].fillna(df["CLOSE"])
            df["LOW"] = df["LOW"].fillna(df["CLOSE"])
            df["VOLUME"] = df["VOLUME"].fillna(0)
            df["DATE"] = df["DATE"].dt.strftime("%Y-%m-%d")
            return df[["DATE", "OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]].copy()
        except Exception as e:
            logger.error(f"Error in _sync_fetch_history for {yf_sym}: {e}")
            return pd.DataFrame()

    async def get_stock_history(self, symbol: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        yf_sym = clean_symbol(symbol)
        start_str = from_date.strftime("%Y-%m-%d")
        end_str = to_date.strftime("%Y-%m-%d")
        cache_key = f"{yf_sym}_{start_str}_{end_str}"

        now = time.time()
        if cache_key in self._history_cache:
            ts, df = self._history_cache[cache_key]
            if (now - ts) < self.CACHE_TTL:
                return df.copy()

        if cache_key in self._in_flight:
            res_df = await self._in_flight[cache_key]
            return res_df.copy()

        fut = asyncio.get_running_loop().create_future()
        self._in_flight[cache_key] = fut

        try:
            df = await asyncio.to_thread(self._sync_fetch_history, yf_sym, start_str, end_str)
            if not df.empty:
                self._history_cache[cache_key] = (time.time(), df)
            if not fut.done():
                fut.set_result(df)
            return df.copy()
        except Exception as e:
            if not fut.done():
                fut.set_exception(e)
            logger.error(f"Error fetching historical NSE data for {symbol} ({yf_sym}): {e}")
            return pd.DataFrame()
        finally:
            self._in_flight.pop(cache_key, None)

    async def get_index_history(self, index_name: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        return await self.get_stock_history(index_name, from_date, to_date)

