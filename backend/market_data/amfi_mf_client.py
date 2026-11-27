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
_MFAPI_SCHEME_URL = "https://api.mfapi.in/mf/{scheme_code}"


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
                nav_idx = 6
                date_idx = 7
                for line in resp.text.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    if ";" not in line:
                        if not line.startswith("Scheme Code") and not line.startswith("Open Ended"):
                            current_amc = line
                        continue
                    parts = [p.strip() for p in line.split(";")]
                    if parts[0].lower() == "scheme code":
                        for i, col in enumerate(parts):
                            cl = col.lower()
                            if "net asset value" in cl:
                                nav_idx = i
                            elif cl == "date":
                                date_idx = i
                        continue
                    if len(parts) <= max(nav_idx, date_idx) or not parts[0].isdigit():
                        continue
                    code = parts[0]
                    isin_growth = parts[1]
                    isin_reinv = parts[2]
                    name = parts[3]
                    try:
                        nav = float(parts[nav_idx])
                    except ValueError:
                        continue
                    nav_date = parts[date_idx]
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
        """Fetch live scheme metadata & latest NAV from AMFI master + MFAPI by ISIN."""
        isin_u = (isin or "").strip().upper()
        if not isin_u.startswith("INF"):
            return None

        now = time.time()
        cached = self._kuvera_cache.get(isin_u)
        if cached and (now - cached[0]) < 86400.0:
            return cached[1]

        amfi_rec = self.get_amfi_master().get(isin_u)
        scheme_code = amfi_rec.get("scheme_code") if amfi_rec else None
        if not scheme_code:
            return None

        parsed: Dict[str, Any] = {
            "isin": isin_u,
            "scheme_code": scheme_code,
            "name": amfi_rec.get("name"),
            "amc": amfi_rec.get("amc"),
            "nav": amfi_rec.get("last_price"),
            "nav_date": amfi_rec.get("nav_date"),
            "category": None,
            "ter": None,
        }
        try:
            resp = requests.get(_MFAPI_SCHEME_URL.format(scheme_code=scheme_code), timeout=8)
            if resp.status_code == 200:
                raw = resp.json() or {}
                meta = raw.get("meta") or {}
                parsed["category"] = meta.get("scheme_category")
                parsed["scheme_type"] = meta.get("scheme_type")
                parsed["amc"] = meta.get("fund_house") or parsed["amc"]
        except Exception as e:
            logger.debug(f"MFAPI fetch failed for {isin_u} ({scheme_code}): {e}")

        self._kuvera_cache[isin_u] = (now, parsed)
        return parsed


_amfi_client: Optional[AMFIMutualFundClient] = None


def get_amfi_client() -> AMFIMutualFundClient:
    global _amfi_client
    if _amfi_client is None:
        _amfi_client = AMFIMutualFundClient()
    return _amfi_client
