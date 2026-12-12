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
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Tuple, Any, List, Optional, cast
import requests
from .symbols import clean_symbol

logger = logging.getLogger(__name__)
_WAREHOUSE_LOCAL = threading.local()
_YAHOO_V8_HEADERS = {
    "User-Agent": "Mozilla/5.0",
    "Accept": "application/json",
}


def fetch_yahoo_v8_chart_df(
    yf_sym: str,
    start_str: Optional[str] = None,
    end_str: Optional[str] = None,
    range_str: str = "1y",
    timeout: float = 6.0,
) -> pd.DataFrame:
    """Fetch daily OHLCV directly from Yahoo Finance v8 chart JSON (no crumb/cookie gate)."""
    try:
        q_sym = urllib.parse.quote(yf_sym, safe="")
        params: Dict[str, Any] = {"interval": "1d"}
        if start_str and end_str:
            dt_s = datetime.datetime.strptime(start_str[:10], "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
            dt_e = datetime.datetime.strptime(end_str[:10], "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc) + datetime.timedelta(days=1)
            params["period1"] = int(dt_s.timestamp())
            params["period2"] = int(dt_e.timestamp())
        else:
            params["range"] = range_str
        resp = requests.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{q_sym}",
            params=params,
            headers=_YAHOO_V8_HEADERS,
            timeout=timeout,
        )
        if resp.status_code != 200:
            return pd.DataFrame()
        payload = resp.json()
        res_list = ((payload.get("chart") or {}).get("result")) or []
        if not res_list:
            return pd.DataFrame()
        res = res_list[0]
        timestamps = res.get("timestamp") or []
        quotes = (((res.get("indicators") or {}).get("quote")) or [{}])[0]
        opens = quotes.get("open") or []
        highs = quotes.get("high") or []
        lows = quotes.get("low") or []
        closes = quotes.get("close") or []
        vols = quotes.get("volume") or []
        rows: List[Dict[str, Any]] = []
        ist_offset = datetime.timedelta(hours=5, minutes=30)
        for idx, ts in enumerate(timestamps):
            c = closes[idx] if idx < len(closes) else None
            if c is None:
                continue
            dt_day = (datetime.datetime.fromtimestamp(int(ts), tz=datetime.timezone.utc) + ist_offset).strftime("%Y-%m-%d")
            o = opens[idx] if idx < len(opens) and opens[idx] is not None else c
            h = highs[idx] if idx < len(highs) and highs[idx] is not None else c
            l = lows[idx] if idx < len(lows) and lows[idx] is not None else c
            v = vols[idx] if idx < len(vols) and vols[idx] is not None else 0.0
            rows.append({
                "DATE": dt_day,
                "OPEN": float(o),
                "HIGH": float(h),
                "LOW": float(l),
                "CLOSE": float(c),
                "VOLUME": float(v),
            })
        if not rows:
            return pd.DataFrame()
        out_df = pd.DataFrame(rows).drop_duplicates(subset=["DATE"], keep="last").reset_index(drop=True)
        return out_df
    except Exception as exc:
        logger.debug(f"Yahoo v8 chart fetch failed for {yf_sym}: {exc}")
        return pd.DataFrame()


def fetch_yahoo_v8_quotes(symbols: Dict[str, str], timeout: float = 5.0) -> Dict[str, Dict[str, Any]]:
    """Fetch snapshot quotes {display_name -> quote_dict} concurrently via Yahoo v8 chart JSON."""
    if not symbols:
        return {}

    def _one(item: Tuple[str, str]) -> Optional[Tuple[str, Dict[str, Any]]]:
        display_name, yf_sym = item
        try:
            q_sym = urllib.parse.quote(yf_sym, safe="")
            resp = requests.get(
                f"https://query1.finance.yahoo.com/v8/finance/chart/{q_sym}",
                params={"interval": "1d", "range": "5d"},
                headers=_YAHOO_V8_HEADERS,
                timeout=timeout,
            )
            if resp.status_code != 200:
                return None
            res_list = ((resp.json().get("chart") or {}).get("result")) or []
            if not res_list:
                return None
            res = res_list[0]
            meta = res.get("meta") or {}
            q_ind = (((res.get("indicators") or {}).get("quote")) or [{}])[0]
            closes = [float(x) for x in (q_ind.get("close") or []) if x is not None]
            ltp = float(meta.get("regularMarketPrice") or (closes[-1] if closes else 0.0) or 0.0)
            if ltp <= 0:
                return None
            prev_close = float(
                meta.get("chartPreviousClose")
                or meta.get("previousClose")
                or (closes[-2] if len(closes) >= 2 else ltp)
                or ltp
            )
            chg_abs = round(ltp - prev_close, 2)
            chg_pct = round(((ltp - prev_close) / prev_close) * 100.0, 2) if prev_close > 0 else 0.0
            opens = [float(x) for x in (q_ind.get("open") or []) if x is not None]
            highs = [float(x) for x in (q_ind.get("high") or []) if x is not None]
            lows = [float(x) for x in (q_ind.get("low") or []) if x is not None]
            vols = [float(x) for x in (q_ind.get("volume") or []) if x is not None]
            open_p = float(meta.get("regularMarketOpen") or (opens[-1] if opens else ltp) or ltp)
            high_p = float(meta.get("regularMarketDayHigh") or (highs[-1] if highs else ltp) or ltp)
            low_p = float(meta.get("regularMarketDayLow") or (lows[-1] if lows else ltp) or ltp)
            vol = int(meta.get("regularMarketVolume") or (vols[-1] if vols else 0) or 0)
            return display_name, {
                "symbol": display_name,
                "ltp": round(ltp, 2),
                "open": round(open_p, 2),
                "high": round(high_p, 2),
                "low": round(low_p, 2),
                "close": round(prev_close, 2),
                "prev_close": round(prev_close, 2),
                "volume": vol,
                "change": chg_abs,
                "changePct": chg_pct,
                "change_pct": chg_pct,
                "year_high": round(float(meta.get("fiftyTwoWeekHigh") or high_p), 2),
                "year_low": round(float(meta.get("fiftyTwoWeekLow") or low_p), 2),
            }
        except Exception:
            return None

    out: Dict[str, Dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=min(8, max(1, len(symbols)))) as pool:
        for res in pool.map(_one, symbols.items()):
            if res:
                out[res[0]] = res[1]
    return out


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
        # On embedded Android (yfinance 0.2.44 hits Yahoo crumb 429), query Yahoo v8 chart JSON first
        if os.environ.get("VAULTRA_ANDROID") == "1":
            v8_df = fetch_yahoo_v8_chart_df(yf_sym, start_str=start_str, end_str=end_str)
            if not v8_df.empty:
                self._write_warehouse(yf_sym, v8_df)
                return v8_df
        try:
            import yfinance as yf
            ticker = yf.Ticker(yf_sym)
            df = ticker.history(start=start_str, end=end_str)
            if df.empty:
                up_df = fetch_yahoo_v8_chart_df(yf_sym, start_str=start_str, end_str=end_str)
                if up_df.empty:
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
            v8_df = fetch_yahoo_v8_chart_df(yf_sym, start_str=start_str, end_str=end_str)
            if not v8_df.empty:
                self._write_warehouse(yf_sym, v8_df)
                return v8_df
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

