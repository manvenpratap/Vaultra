"""
backend/market_data/amfi_mf_client.py - Live AMFI NAVAll.txt & Scheme Factsheet Client.

Fetches official AMFI India NAVAll.txt master (keyed by ISIN and scheme code)
and scheme factsheet metadata (TER, AUM, category, exit load) from Kuvera/MFAPI
public endpoints. Never fabricates TERs, NAVs, or constituent weights.
"""
from __future__ import annotations

import logging
import threading
import time
from typing import Any, Dict, List, Optional

import requests

logger = logging.getLogger(__name__)

_AMFI_NAV_URL = "https://www.amfiindia.com/spages/NAVAll.txt"
_KUVERA_ISIN_URL = "https://mf.captnemo.in/kuvera/{isin}"


class AMFIMutualFundClient:
    """Thread-safe, TTL-cached client for AMFI NAVAll.txt and scheme factsheets."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._nav_by_isin: Dict[str, Dict[str, Any]] = {}
        self._nav_list: List[Dict[str, Any]] = []
        self._nav_ts: float = 0.0
        self._kuvera_cache: Dict[str, tuple[float, Optional[Dict[str, Any]]]] = {}

    def get_amfi_master(self, force_refresh: bool = False) -> Dict[str, Dict[str, Any]]:
        """Download and parse official AMFI NAVAll.txt keyed by ISIN."""
        now = time.time()
        if not force_refresh and self._nav_by_isin and (now - self._nav_ts) < 43200.0:
            return self._nav_by_isin

        with self._lock:
            if not force_refresh and self._nav_by_isin and (time.time() - self._nav_ts) < 43200.0:
                return self._nav_by_isin
            try:
                resp = requests.get(_AMFI_NAV_URL, timeout=15)
                if resp.status_code != 200:
                    return self._nav_by_isin
                by_isin: Dict[str, Dict[str, Any]] = {}
                rows: List[Dict[str, Any]] = []
                current_amc = ""
                for line in resp.text.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    if ";" not in line:
                        if not line.startswith("Scheme Code") and not line.startswith("Open Ended"):
                            current_amc = line
                        continue
                    parts = line.split(";")
                    if len(parts) < 6 or not parts[0].strip().isdigit():
                        continue
                    code = parts[0].strip()
                    isin_growth = parts[1].strip()
                    isin_reinv = parts[2].strip()
                    name = parts[3].strip()
                    try:
                        nav = float(parts[4].strip())
                    except ValueError:
                        continue
                    nav_date = parts[5].strip()
                    rec = {
                        "scheme_code": code,
                        "tradingsymbol": isin_growth if isin_growth != "-" else code,
                        "isin": isin_growth if isin_growth != "-" else isin_reinv,
                        "name": name,
                        "amc": current_amc,
                        "last_price": nav,
                        "nav_date": nav_date,
                    }
                    rows.append(rec)
                    for isin_val in (isin_growth, isin_reinv):
                        if isin_val and isin_val != "-" and isin_val.upper().startswith("INF"):
                            by_isin[isin_val.upper()] = rec
                if by_isin:
                    self._nav_by_isin = by_isin
                    self._nav_list = rows
                    self._nav_ts = time.time()
            except Exception as e:
                logger.debug(f"AMFI NAVAll.txt fetch failed: {e}")
        return self._nav_by_isin

    def get_scheme_list(self, limit: int = 250) -> List[Dict[str, Any]]:
        self.get_amfi_master()
        return self._nav_list[:limit]

    def get_scheme_factsheet(self, isin: str) -> Optional[Dict[str, Any]]:
        """Fetch live scheme factsheet metadata (TER, AUM, category, exit load) by ISIN."""
        isin_u = (isin or "").strip().upper()
        if not isin_u.startswith("INF"):
            return None

        now = time.time()
        cached = self._kuvera_cache.get(isin_u)
        if cached and (now - cached[0]) < 86400.0:
            return cached[1]

        try:
            resp = requests.get(_KUVERA_ISIN_URL.format(isin=isin_u), timeout=8)
            if resp.status_code == 200:
                raw = resp.json()
                item = raw[0] if isinstance(raw, list) and raw else (raw if isinstance(raw, dict) else None)
                if item:
                    parsed = {
                        "isin": isin_u,
                        "name": item.get("name"),
                        "category": item.get("category") or item.get("fund_category"),
                        "ter": float(item["expense_ratio"]) if item.get("expense_ratio") is not None else None,
                        "aum": item.get("aum"),
                        "exit_load": item.get("detail_info"),
                        "crisil_rating": item.get("crisil_rating"),
                        "fund_manager": item.get("fund_manager"),
                        "nav": float(item["nav"]["nav"]) if isinstance(item.get("nav"), dict) and item["nav"].get("nav") else None,
                    }
                    self._kuvera_cache[isin_u] = (now, parsed)
                    return parsed
        except Exception as e:
            logger.debug(f"Kuvera factsheet fetch failed for {isin_u}: {e}")

        self._kuvera_cache[isin_u] = (now, None)
        return None


_amfi_client: Optional[AMFIMutualFundClient] = None


def get_amfi_client() -> AMFIMutualFundClient:
    global _amfi_client
    if _amfi_client is None:
        _amfi_client = AMFIMutualFundClient()
    return _amfi_client
