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
from requests.adapters import HTTPAdapter
import state_db

logger = logging.getLogger(__name__)

_AMFI_NAV_URL = "https://www.amfiindia.com/spages/NAVAll.txt"
_MFAPI_SCHEME_URL = "https://api.mfapi.in/mf/{scheme_code}"
_GROWW_SEARCH_URL = "https://groww.in/v1/api/search/v1/entity"
_GROWW_DETAIL_URL = "https://groww.in/v1/api/data/mf/web/v4/scheme/search/{slug}"
_HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}


_GENERIC_MF_TOKENS = frozenset({
    "fund", "funds", "direct", "regular", "plan", "growth", "idcw", "dividend",
    "payout", "reinvestment", "option", "scheme", "mutual", "cap", "equity",
    "debt", "hybrid", "india", "large", "mid", "small", "flexi", "multi",
    "index", "etf", "fof", "the", "of", "and", "for", "in", "by",
})


def _scheme_matches_query(fund_name: str, candidate_text: str) -> bool:
    """Verify a search hit shares distinctive brand/scheme tokens with fund_name."""
    import re
    q_tokens = [t for t in re.findall(r"[a-z0-9]+", (fund_name or "").lower()) if len(t) >= 2]
    if not q_tokens:
        return False
    c_tokens = set(re.findall(r"[a-z0-9]+", (candidate_text or "").lower()))
    distinctive = [t for t in q_tokens if t not in _GENERIC_MF_TOKENS]
    if not distinctive:
        distinctive = q_tokens
    hits = sum(1 for t in distinctive if t in c_tokens)
    return hits >= max(1, (len(distinctive) * 3 + 4) // 5)


class AMFIMutualFundClient:
    """Thread-safe, TTL-cached client for AMFI NAVAll.txt and scheme factsheets."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._session = requests.Session()
        adapter = HTTPAdapter(pool_connections=8, pool_maxsize=16)
        self._session.mount("https://", adapter)
        self._session.mount("http://", adapter)
        self._last_persist_ts: float = 0.0
        self._nav_by_isin: Dict[str, Dict[str, Any]] = {}
        self._nav_list: List[Dict[str, Any]] = []
        self._nav_ts: float = 0.0
        self._kuvera_cache: Dict[str, tuple[float, Optional[Dict[str, Any]]]] = {}
        self._hydrate_from_db()

    def _hydrate_from_db(self) -> None:
        """Warm in-memory AMFI & MF factsheet caches from SQLite on cold start."""
        try:
            saved_amfi = state_db.get_state("amfi_nav_master_v1")
            if isinstance(saved_amfi, dict) and isinstance(saved_amfi.get("by_isin"), dict):
                self._nav_by_isin = saved_amfi["by_isin"]
                self._nav_list = saved_amfi.get("rows") or list(self._nav_by_isin.values())
                self._nav_ts = float(saved_amfi.get("ts") or 0.0)
            saved_facts = state_db.get_state("mf_factsheet_cache_v1")
            if isinstance(saved_facts, dict):
                for k, v in saved_facts.items():
                    if isinstance(v, list) and len(v) == 2:
                        self._kuvera_cache[k] = (float(v[0]), v[1])
        except Exception as e:
            logger.debug(f"AMFI state_db hydration skipped: {e}")

    def _persist_factsheets(self) -> None:
        now_m = time.monotonic()
        if (now_m - self._last_persist_ts) < 15.0:
            return
        self._last_persist_ts = now_m
        try:
            # Cap persisted factsheets to 300 most recent entries to keep SQLite compact
            items = sorted(self._kuvera_cache.items(), key=lambda kv: kv[1][0], reverse=True)[:300]
            state_db.set_state("mf_factsheet_cache_v1", {k: [ts, val] for k, (ts, val) in items})
        except Exception as e:
            logger.debug(f"AMFI factsheet persist failed: {e}")

    def get_amfi_master(self, force_refresh: bool = False) -> Dict[str, Dict[str, Any]]:
        """Download and parse official AMFI NAVAll.txt keyed by ISIN."""
        now = time.time()
        if not force_refresh and self._nav_by_isin and (now - self._nav_ts) < 43200.0:
            return self._nav_by_isin

        with self._lock:
            if not force_refresh and self._nav_by_isin and (time.time() - self._nav_ts) < 43200.0:
                return self._nav_by_isin
            try:
                resp = self._session.get(_AMFI_NAV_URL, timeout=15)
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
                    try:
                        state_db.set_state("amfi_nav_master_v1", {
                            "ts": self._nav_ts,
                            "by_isin": by_isin,
                        })
                    except Exception:
                        pass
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
        if not amfi_rec:
            return None
        scheme_code = amfi_rec.get("scheme_code")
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
            resp = self._session.get(_MFAPI_SCHEME_URL.format(scheme_code=scheme_code), timeout=8)
            if resp.status_code == 200:
                raw = resp.json() or {}
                meta = raw.get("meta") or {}
                parsed["category"] = meta.get("scheme_category")
                parsed["scheme_type"] = meta.get("scheme_type")
                parsed["amc"] = meta.get("fund_house") or parsed["amc"]
        except Exception as e:
            logger.debug(f"MFAPI fetch failed for {isin_u} ({scheme_code}): {e}")

        self._kuvera_cache[isin_u] = (now, parsed)
        self._persist_factsheets()
        return parsed

    def get_scheme_factsheet_by_query(self, fund_name: str, isin: str = "") -> Optional[Dict[str, Any]]:
        """Fetch live AMC factsheet (TER, AUM, NAV, and monthly portfolio holdings) via Groww public scheme API."""
        query = (isin or "").strip() or (fund_name or "").strip()
        if not query:
            return None
        cache_key = f"q:{query.upper()}"
        now = time.time()
        cached = self._kuvera_cache.get(cache_key)
        if cached and (now - cached[0]) < 86400.0:
            cached_val = cached[1]
            if (
                cached_val is None
                or (isin and str(cached_val.get("isin") or "").upper() == isin.upper())
                or _scheme_matches_query(fund_name, str(cached_val.get("scheme_name") or ""))
            ):
                return cached_val

        try:
            search_q = (fund_name or isin or "").replace(" - Direct Plan", "").replace(" - Regular Plan", "").strip()
            r_search = self._session.get(
                _GROWW_SEARCH_URL,
                params={"app": "false", "entity_type": "scheme", "q": search_q or query},
                headers=_HTTP_HEADERS,
                timeout=8,
            )
            if r_search.status_code != 200:
                return None
            hits = (r_search.json() or {}).get("content") or []
            if not hits and isin:
                r_search = self._session.get(
                    _GROWW_SEARCH_URL,
                    params={"app": "false", "entity_type": "scheme", "q": isin},
                    headers=_HTTP_HEADERS,
                    timeout=8,
                )
                hits = (r_search.json() or {}).get("content") or []
            if not hits:
                self._kuvera_cache[cache_key] = (now, None)
                return None

            # Prefer exact ISIN match; otherwise require distinctive scheme-name token match
            is_reg = "REGULAR" in (fund_name or "").upper()
            chosen = None
            if isin:
                chosen = next((h for h in hits if str(h.get("isin") or "").upper() == isin.upper()), None)
            if not chosen and fund_name:
                relevant = [
                    h for h in hits
                    if _scheme_matches_query(
                        fund_name,
                        f"{h.get('title', '')} {h.get('scheme_name', '')} {h.get('search_id', '')} {h.get('id', '')}",
                    )
                ]
                if relevant:
                    chosen = next(
                        (h for h in relevant if ("regular" in str(h.get("id") or "").lower()) == is_reg),
                        relevant[0],
                    )
            if not chosen:
                self._kuvera_cache[cache_key] = (now, None)
                self._persist_factsheets()
                return None
            slug = chosen.get("search_id") or chosen.get("id")
            if not slug:
                return None

            r_det = self._session.get(_GROWW_DETAIL_URL.format(slug=slug), headers=_HTTP_HEADERS, timeout=8)
            if r_det.status_code != 200:
                return None
            d = r_det.json() or {}
            ter_raw = d.get("expense_ratio")
            ter_val = float(ter_raw) if ter_raw is not None else None

            holdings_norm: List[Dict[str, Any]] = []
            portfolio_date = None
            for h in d.get("holdings") or []:
                if not portfolio_date and h.get("portfolio_date"):
                    portfolio_date = str(h["portfolio_date"])[:10]
                comp = str(h.get("company_name") or "").strip()
                w = float(h.get("corpus_per") or 0.0)
                sec = str(h.get("sector_name") or "Other").strip()
                sid = str(h.get("stock_search_id") or "").strip()
                # Derive clean NSE-style symbol from stock_search_id or company_name
                sym = sid.split("-")[0].upper() if sid else comp.split()[0].upper()
                if comp and w > 0:
                    holdings_norm.append({
                        "symbol": sym,
                        "name": comp,
                        "weight": round(w, 2),
                        "sector": sec,
                    })

            parsed = {
                "isin": d.get("isin") or isin,
                "scheme_name": d.get("scheme_name") or fund_name,
                "ter": ter_val,
                "aum": d.get("aum"),
                "nav": float(d["nav"]) if d.get("nav") is not None else None,
                "nav_date": d.get("nav_date"),
                "exit_load": d.get("exit_load"),
                "category": d.get("sub_category") or d.get("category"),
                "benchmark": d.get("benchmark_name") or d.get("benchmark"),
                "portfolio_date": portfolio_date,
                "holdings": holdings_norm,
            }
            self._kuvera_cache[cache_key] = (now, parsed)
            self._persist_factsheets()
            return parsed
        except Exception as e:
            logger.debug(f"Groww factsheet lookup failed for {query}: {e}")
        return None


_amfi_client: Optional[AMFIMutualFundClient] = None


def get_amfi_client() -> AMFIMutualFundClient:
    global _amfi_client
    if _amfi_client is None:
        _amfi_client = AMFIMutualFundClient()
    return _amfi_client
