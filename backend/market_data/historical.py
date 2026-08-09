"""HistoricalDataService fetching real NSE historical market data."""
from __future__ import annotations
import pandas as pd
import datetime
import logging
import yfinance as yf

logger = logging.getLogger(__name__)

SYMBOL_MAP = {
    "NIFTY 50": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "NIFTY BANK": "^NSEBANK",
}

def clean_symbol(sym: str) -> str:
    sym_upper = sym.strip().upper()
    if sym_upper in SYMBOL_MAP:
        return SYMBOL_MAP[sym_upper]
    if not sym_upper.endswith(".NS") and not sym_upper.startswith("^"):
        return f"{sym_upper}.NS"
    return sym_upper

class HistoricalDataService:
    async def get_stock_history(self, symbol: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        yf_sym = clean_symbol(symbol)
        try:
            ticker = yf.Ticker(yf_sym)
            df = ticker.history(start=from_date.strftime("%Y-%m-%d"), end=to_date.strftime("%Y-%m-%d"))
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
            df["DATE"] = df["DATE"].dt.strftime("%Y-%m-%d")
            return df[["DATE", "OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]]
        except Exception as e:
            logger.error(f"Error fetching historical NSE data for {symbol} ({yf_sym}): {e}")
            return pd.DataFrame()

    async def get_index_history(self, index_name: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        return await self.get_stock_history(index_name, from_date, to_date)
