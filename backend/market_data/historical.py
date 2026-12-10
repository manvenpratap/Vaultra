"""HistoricalDataService fetching real NSE historical market data with high-performance caching & async threads."""
from __future__ import annotations
import asyncio
import os
import sqlite3
import threading
import time
import pandas as pd
import datetime
import logging
from typing import Dict, Tuple, Any, cast
import yfinance as yf

from .symbols import clean_symbol

logger = logging.getLogger(__name__)
_WAREHOUSE_LOCAL = threading.local()


def _configure_warehouse_conn(conn: sqlite3.Connection, init_wal: bool = False) -> None:
    if init_wal:
        conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA temp_store=MEMORY;")
    conn.execute("PRAGMA cache_size=-16000;")
    conn.execute("PRAGMA mmap_size=67108864;")
    conn.execute("PRAGMA busy_timeout=3000;")


class HistoricalDataService:
    CACHE_TTL = 300.0  # 5 minutes cache for historical OHLCV data

    def __init__(self):
        self._history_cache: Dict[str, Tuple[float, pd.DataFrame]] = {}
        self._in_flight: Dict[str, asyncio.Future] = {}
        self._db_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "ohlcv_cache.db"))
        self._init_warehouse()

    def _get_warehouse_conn(self) -> sqlite3.Connection:
        conns = getattr(_WAREHOUSE_LOCAL, "conns", None)
        if conns is None:
            conns = {}
            _WAREHOUSE_LOCAL.conns = conns
        conn = conns.get(self._db_path)
        if conn is not None:
            try:
                conn.execute("SELECT 1")
                return conn
            except sqlite3.Error:
                try:
                    conn.close()
                except Exception:
                    pass
                conns.pop(self._db_path, None)
        conn = sqlite3.connect(self._db_path, timeout=3.0, check_same_thread=False)
        _configure_warehouse_conn(conn, init_wal=False)
        conns[self._db_path] = conn
        return conn

    def _init_warehouse(self) -> None:
        try:
            os.makedirs(os.path.dirname(self._db_path), exist_ok=True)
            conn = sqlite3.connect(self._db_path, timeout=3.0)
            try:
                _configure_warehouse_conn(conn, init_wal=True)
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ohlcv (
                        symbol TEXT NOT NULL,
                        date TEXT NOT NULL,
                        open REAL NOT NULL,
                        high REAL NOT NULL,
                        low REAL NOT NULL,
                        close REAL NOT NULL,
                        volume REAL NOT NULL,
                        PRIMARY KEY (symbol, date)
                    )
                    """
                )
                conn.commit()
            finally:
                conn.close()
        except Exception as e:
            logger.debug(f"OHLCV warehouse init skipped: {e}")

    def _read_warehouse(self, sym: str, start_str: str, end_str: str) -> pd.DataFrame:
        if not os.path.exists(self._db_path):
            return pd.DataFrame()
        try:
            conn = self._get_warehouse_conn()
            df = pd.read_sql_query(
                "SELECT date AS DATE, open AS OPEN, high AS HIGH, low AS LOW, close AS CLOSE, volume AS VOLUME "
                "FROM ohlcv WHERE symbol = ? AND date >= ? AND date <= ? ORDER BY date ASC",
                conn,
                params=(sym, start_str, end_str),
            )
            req_start = datetime.datetime.strptime(start_str, "%Y-%m-%d").date()
            req_end = datetime.datetime.strptime(end_str, "%Y-%m-%d").date()
            span_days = max(1, (req_end - req_start).days)
            min_expected = 35 if span_days >= 90 else 20
            if df.empty or len(df) < min_expected:
                return pd.DataFrame()
            last_cached = datetime.datetime.strptime(str(df["DATE"].iloc[-1]), "%Y-%m-%d").date()
            if (req_end - last_cached).days > 4:
                return pd.DataFrame()
            return df
        except Exception:
            return pd.DataFrame()

    def _write_warehouse(self, sym: str, df: pd.DataFrame) -> None:
        if df.empty or not os.path.exists(self._db_path):
            return
        try:
            rows = [
                (sym, str(d), float(o), float(h), float(l), float(c), float(v))
                for d, o, h, l, c, v in zip(
                    df["DATE"], df["OPEN"], df["HIGH"], df["LOW"], df["CLOSE"], df["VOLUME"]
                )
            ]
            conn = self._get_warehouse_conn()
            with conn:
                conn.executemany(
                    "INSERT OR REPLACE INTO ohlcv (symbol, date, open, high, low, close, volume) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    rows,
                )
        except Exception as e:
            logger.debug(f"OHLCV warehouse write error: {e}")

    def get_warehouse_stats(self) -> Dict[str, Any]:
        if not os.path.exists(self._db_path):
            return {"symbols": 0, "total_bars": 0, "db_path": self._db_path}
        try:
            conn = self._get_warehouse_conn()
            row = conn.execute("SELECT COUNT(DISTINCT symbol), COUNT(*) FROM ohlcv").fetchone()
            return {"symbols": int(row[0] or 0), "total_bars": int(row[1] or 0), "db_path": self._db_path}
        except Exception:
            return {"symbols": 0, "total_bars": 0, "db_path": self._db_path}

    def _fetch_from_upstox_sync(self, sym: str, start_str: str, end_str: str) -> pd.DataFrame:
        try:
            from config import load_accounts
            from brokers.upstox import UpstoxClient
            accs = [a for a in load_accounts() if a.broker == "upstox" and a.password]
            if not accs:
                return pd.DataFrame()
            client = UpstoxClient(accs[0])
            if not client.clean_token or client.clean_token == "mock_upstox_token":
                return pd.DataFrame()
            bars = client._fetch_upstox_historical_candles_sync(sym, start_str, end_str, interval="day")
            if not bars:
                return pd.DataFrame()
            records = []
            for b in bars:
                d_str = b.date.strftime("%Y-%m-%d") if hasattr(b.date, "strftime") else str(b.date).split("T")[0]
                records.append({
                    "DATE": d_str,
                    "OPEN": b.open,
                    "HIGH": b.high,
                    "LOW": b.low,
                    "CLOSE": b.close,
                    "VOLUME": b.volume
                })
            return pd.DataFrame(records)
        except Exception as e:
            logger.debug(f"Upstox fallback in HistoricalDataService error: {e}")
            return pd.DataFrame()

    def _fetch_from_market_lab_sync(self, sym: str, start_str: str, end_str: str) -> pd.DataFrame:
        try:
            from orchestrator.market_lab_bridge import load_market_lab_bars
            raw = load_market_lab_bars(sym, "1d")
            if raw is None or raw.empty:
                return pd.DataFrame()
            df = raw.copy()
            idx_dt = pd.to_datetime(df.index, errors="coerce")
            if getattr(idx_dt, "tz", None) is not None:
                idx_dt = idx_dt.tz_convert("Asia/Kolkata").tz_localize(None)
            df["DATE"] = idx_dt.strftime("%Y-%m-%d")
            df = df[(df["DATE"] >= start_str) & (df["DATE"] <= end_str)].dropna(subset=["Close"])
            if df.empty:
                return pd.DataFrame()
            return pd.DataFrame({
                "DATE": df["DATE"].astype(str),
                "OPEN": df["Open"].fillna(df["Close"]).astype(float),
                "HIGH": df["High"].fillna(df["Close"]).astype(float),
                "LOW": df["Low"].fillna(df["Close"]).astype(float),
                "CLOSE": df["Close"].astype(float),
                "VOLUME": df["Volume"].fillna(0.0).astype(float) if "Volume" in df.columns else 0.0,
            }).reset_index(drop=True)
        except Exception as exc:
            logger.debug(f"Market-Lab 5Y pickle fallback error for {sym}: {exc}")
            return pd.DataFrame()

    def _sync_fetch_history(self, yf_sym: str, start_str: str, end_str: str) -> pd.DataFrame:
        cached_df = self._read_warehouse(yf_sym, start_str, end_str)
        if not cached_df.empty:
            return cached_df
        clean_name = yf_sym.replace(".NS", "").replace("^NSEI", "NIFTY").replace("^NSEBANK", "BANKNIFTY").replace("^", "")
        try:
            ticker = yf.Ticker(yf_sym)
            df = ticker.history(start=start_str, end=end_str)
            if df.empty:
                up_df = self._fetch_from_upstox_sync(clean_name, start_str, end_str)
                if up_df.empty:
                    up_df = self._fetch_from_market_lab_sync(clean_name, start_str, end_str)
                if not up_df.empty:
                    self._write_warehouse(yf_sym, up_df)
                return up_df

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
            out_df = cast(pd.DataFrame, df[["DATE", "OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]].copy())
            if len(out_df) < 35:
                ml_df = self._fetch_from_market_lab_sync(clean_name, start_str, end_str)
                if len(ml_df) > len(out_df):
                    out_df = ml_df
            self._write_warehouse(yf_sym, out_df)
            return out_df
        except Exception as e:
            logger.warning(f"Error in _sync_fetch_history for {yf_sym}: {e}, trying fallbacks")
            up_df = self._fetch_from_upstox_sync(clean_name, start_str, end_str)
            if not up_df.empty:
                return up_df
            return self._fetch_from_market_lab_sync(clean_name, start_str, end_str)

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

