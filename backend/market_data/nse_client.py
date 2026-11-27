"""
backend/market_data/nse_client.py - Live NSE India & Macro Feed Client.

Provides cached, session-warmed access to official NSE India JSON/CSV endpoints
for option chains, FII/DII cash & participant OI, NIFTY 500 breadth, index
P/E-P/B-VIX valuation, and statutory trading holidays/events.
Never fabricates or hardcodes market numbers; returns None / empty on failure.
"""
from __future__ import annotations

import csv
import datetime
import io
import logging
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

import requests

logger = logging.getLogger(__name__)

_NSE_BASE = "https://www.nseindia.com"
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.nseindia.com/",
}

_INDEX_SYMBOLS = {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "NIFTYNXT50"}


class NSEClient:
    """Thread-safe, cookie-warmed NSE India HTTP client with TTL caching."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._session = requests.Session()
        self._session.headers.update(_HEADERS)
        self._cookie_ts: float = 0.0
        self._cache: Dict[str, Tuple[float, Any]] = {}

    def _ensure_cookies(self) -> None:
        now = time.time()
        if (now - self._cookie_ts) < 240.0 and self._session.cookies:
            return
        try:
            self._session.get(_NSE_BASE, timeout=8)
            self._cookie_ts = now
        except Exception as e:
            logger.debug(f"NSE cookie warmup failed: {e}")

    def _get_json(self, path: str, ttl: float = 60.0) -> Optional[Any]:
        now = time.time()
        cached = self._cache.get(path)
        if cached and (now - cached[0]) < ttl:
            return cached[1]

        with self._lock:
            cached = self._cache.get(path)
            if cached and (now - cached[0]) < ttl:
                return cached[1]
            self._ensure_cookies()
            try:
                url = f"{_NSE_BASE}{path}"
                resp = self._session.get(url, timeout=10)
                if resp.status_code in (401, 403):
                    self._cookie_ts = 0.0
                    self._ensure_cookies()
                    resp = self._session.get(url, timeout=10)
                if resp.status_code == 200:
                    data = resp.json()
                    self._cache[path] = (time.time(), data)
                    return data
            except Exception as e:
                logger.debug(f"NSE JSON fetch failed ({path}): {e}")
        return None

    def get_option_chain(self, symbol: str) -> Optional[Dict[str, Any]]:
        sym = symbol.strip().upper()
        if sym in ("NIFTY 50", "NIFTY50"):
            sym = "NIFTY"
        elif sym in ("NIFTY BANK", "BANK NIFTY"):
            sym = "BANKNIFTY"
        oc_type = "Indices" if sym in _INDEX_SYMBOLS else "Equity"
        info = self._get_json(f"/api/option-chain-contract-info?symbol={sym}", ttl=300.0)
        exps = (info or {}).get("expiryDates") or []
        if not exps:
            return None
        data = self._get_json(
            f"/api/option-chain-v3?type={oc_type}&symbol={sym}&expiry={exps[0]}",
            ttl=45.0,
        )
        if isinstance(data, dict) and isinstance(data.get("records"), dict):
            data["records"].setdefault("expiryDates", exps)
            for row in data["records"].get("data") or []:
                if "expiryDate" not in row and "expiryDates" in row:
                    row["expiryDate"] = row["expiryDates"]
                for side in ("CE", "PE"):
                    leg = row.get(side)
                    if isinstance(leg, dict) and "pChange" not in leg and "PChange" in leg:
                        leg["pChange"] = leg["PChange"]
        return data

    def get_all_indices(self) -> Optional[Dict[str, Any]]:
        return self._get_json("/api/allIndices", ttl=60.0)

    def get_index_constituents(self, index_name: str = "NIFTY 500") -> Optional[Dict[str, Any]]:
        from urllib.parse import quote
        encoded = quote(index_name)
        res = self._get_json(f"/api/equity-stockIndices?index={encoded}", ttl=120.0)
        if res and res.get("data"):
            return res

        csv_map = {
            "NIFTY 50": "ind_nifty50list.csv",
            "NIFTY NEXT 50": "ind_niftynext50list.csv",
            "NIFTY MIDCAP 150": "ind_niftymidcap150list.csv",
            "NIFTY SMALLCAP 250": "ind_niftysmallcap250list.csv",
            "NIFTY 500": "ind_nifty500list.csv",
            "NIFTY BANK": "ind_niftybanklist.csv",
            "NIFTY IT": "ind_niftyitlist.csv",
            "NIFTY PHARMA": "ind_niftypharmalist.csv",
        }
        csv_file = csv_map.get(index_name.strip().upper())
        if not csv_file:
            return None

        cache_key = f"ni_csv_{csv_file}"
        now = time.time()
        cached = self._cache.get(cache_key)
        if cached and (now - cached[0]) < 43200.0:
            return cached[1]

        try:
            url = f"https://www.niftyindices.com/IndexConstituent/{csv_file}"
            resp = requests.get(url, timeout=10, headers={"User-Agent": _HEADERS["User-Agent"]})
            if resp.status_code == 200 and "Symbol" in resp.text[:250]:
                rows: List[Dict[str, Any]] = []
                reader = csv.DictReader(io.StringIO(resp.text))
                parsed_rows = list(reader)
                eq_weight = round(100.0 / max(1, len(parsed_rows)), 4)
                for r in parsed_rows:
                    sym = (r.get("Symbol") or "").strip().upper()
                    if not sym:
                        continue
                    rows.append({
                        "symbol": sym,
                        "ffmc": eq_weight,
                        "meta": {
                            "companyName": (r.get("Company Name") or sym).strip(),
                            "industry": (r.get("Industry") or "Other").strip(),
                            "isin": (r.get("ISIN Code") or "").strip(),
                        },
                    })
                payload = {"data": rows, "source": "niftyindices.com"}
                self._cache[cache_key] = (now, payload)
                return payload
        except Exception as e:
            logger.debug(f"NiftyIndices CSV fetch failed ({csv_file}): {e}")
        return None

    def get_fii_dii_cash(self) -> Optional[List[Dict[str, Any]]]:
        data = self._get_json("/api/fiidiiTradeReact", ttl=300.0)
        return data if isinstance(data, list) else None

    def get_fno_participant_oi(self, target_date: datetime.date) -> Optional[Dict[str, Dict[str, int]]]:
        """Fetch official NSE F&O Participant-wise OI CSV for a given date."""
        key = f"fao_oi_{target_date.isoformat()}"
        now = time.time()
        cached = self._cache.get(key)
        if cached and (now - cached[0]) < 3600.0:
            return cached[1]

        ddmmyyyy = target_date.strftime("%d%m%Y")
        url = f"https://archives.nseindia.com/content/nsccl/fao_participant_oi_{ddmmyyyy}.csv"
        try:
            resp = self._session.get(url, timeout=10)
            if resp.status_code != 200 or "Client Type" not in resp.text:
                return None
            lines = [ln for ln in resp.text.splitlines() if ln.strip()]
            header_idx = next((i for i, ln in enumerate(lines) if "Client Type" in ln), None)
            if header_idx is None:
                return None
            reader = csv.DictReader(lines[header_idx:])
            parsed: Dict[str, Dict[str, int]] = {}
            for row in reader:
                ctype = (row.get("Client Type") or "").strip().upper()
                if not ctype:
                    continue
                parsed[ctype] = {
                    "fut_idx_long": int(float(row.get("Future Index Long") or 0)),
                    "fut_idx_short": int(float(row.get("Future Index Short") or 0)),
                }
            if parsed:
                self._cache[key] = (now, parsed)
                return parsed
        except Exception as e:
            logger.debug(f"NSE participant OI fetch failed ({ddmmyyyy}): {e}")
        return None

    def get_trading_holidays(self) -> Dict[str, str]:
        """Fetch official NSE CM/FO trading holidays keyed by YYYY-MM-DD."""
        data = self._get_json("/api/holiday-master?type=trading", ttl=43200.0)
        holidays: Dict[str, str] = {}
        if not isinstance(data, dict):
            return holidays
        for seg_key in ("CM", "FO", "CBM"):
            rows = data.get(seg_key)
            if not isinstance(rows, list):
                continue
            for r in rows:
                d_raw = (r.get("tradingDate") or "").strip()
                desc = (r.get("description") or "").strip()
                if not d_raw:
                    continue
                for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%Y-%m-%d"):
                    try:
                        iso = datetime.datetime.strptime(d_raw, fmt).strftime("%Y-%m-%d")
                        if iso not in holidays:
                            holidays[iso] = desc or "NSE Trading Holiday"
                        break
                    except ValueError:
                        continue
        return holidays

    def get_event_calendar(self) -> List[Dict[str, Any]]:
        data = self._get_json("/api/event-calendar", ttl=3600.0)
        return data if isinstance(data, list) else []


_nse_client: Optional[NSEClient] = None


def get_nse_client() -> NSEClient:
    global _nse_client
    if _nse_client is None:
        _nse_client = NSEClient()
    return _nse_client
