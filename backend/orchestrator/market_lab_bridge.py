"""
Bridge connecting MultiTrader to local heysanjeevv/market-lab backfilled data & engines
plus live public NSE, Wikipedia, Macro, and Google News RSS endpoints (zero synthetic data).
"""
from __future__ import annotations

import csv
import importlib.util
import io
import json
import logging
import os
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from auth.security_guards import safe_xml_fromstring

import numpy as np
import pandas as pd
import requests
from requests.adapters import HTTPAdapter

logger = logging.getLogger(__name__)

_MLAB_POOL = ThreadPoolExecutor(max_workers=10)
_MLAB_HTTP_SESSION: Optional[requests.Session] = None


def _get_mlab_session() -> requests.Session:
    global _MLAB_HTTP_SESSION
    if _MLAB_HTTP_SESSION is None:
        sess = requests.Session()
        adapter = HTTPAdapter(pool_connections=16, pool_maxsize=32)
        sess.mount("https://", adapter)
        sess.mount("http://", adapter)
        _MLAB_HTTP_SESSION = sess
    return _MLAB_HTTP_SESSION

MARKET_LAB_ROOT = Path(os.getenv("MARKET_LAB_ROOT", "/Volumes/Study/Projects/market-lab"))
MARKET_LAB_DATA_DIR = Path(os.getenv("MARKET_LAB_DATA_DIR", str(MARKET_LAB_ROOT / "data")))

_NSE_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    "Accept": "application/json,text/plain,*/*",
    "Referer": "https://www.nseindia.com/",
}
_STD_HEADERS = {"User-Agent": "Mozilla/5.0"}

_CLS_CACHE: Tuple[float, Dict[str, Dict[str, Any]]] = (0.0, {})
_NIFTY500_CACHE: Tuple[float, Dict[str, Dict[str, str]]] = (0.0, {})
_MACRO_CACHE: Tuple[float, Dict[str, Dict[str, Any]]] = (0.0, {})
_DOSSIER_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_WIKI_CACHE: Dict[str, Tuple[float, Optional[Dict[str, Any]]]] = {}
_NEWS_RSS_CACHE: Dict[Tuple[str, int], Tuple[float, List[Dict[str, Any]]]] = {}
_INDUSTRIES_MOD: Any = None

NSE_THEMATIC_SECTORS: List[Dict[str, Any]] = [
    {"name": "Railways", "index": "NIFTY INDIA RAILWAYS PSU", "group": "Industrials & PSU", "symbols": ["IRCTC", "IRFC", "RVNL", "RAILTEL", "IRCON", "RITES", "CONCOR", "BEML", "TITAGARH", "JWL", "TEXRAIL", "RKFORGE", "HBLENGINE"]},
    {"name": "Energy", "index": "NIFTY ENERGY", "group": "Commodities & Energy", "sector": ["Oil Gas & Consumable Fuels", "Power"]},
    {"name": "Infra", "index": "NIFTY INFRASTRUCTURE", "group": "Industrials & PSU", "sector": ["Construction"]},
    {"name": "Cons Durables", "index": "NIFTY CONSUMER DURABLES", "group": "Consumption", "sector": ["Consumer Durables"]},
    {"name": "Metal", "index": "NIFTY METAL", "group": "Commodities & Energy", "sector": ["Metals & Mining"]},
    {"name": "Tourism", "index": "NIFTY INDIA TOURISM", "group": "Consumption", "basic": ["Hotels & Resorts", "Airline", "Tour, Travel Related Services", "Restaurants", "Airport & Airport services"]},
    {"name": "Defence", "index": "NIFTY INDIA DEFENCE", "group": "Industrials & PSU", "basic": ["Aerospace & Defense", "Ship Building & Allied Services", "Explosives"]},
    {"name": "Auto", "index": "NIFTY AUTO", "group": "Consumption", "sector": ["Automobile and Auto Components"]},
    {"name": "Chemicals", "index": "NIFTY CHEMICALS", "group": "Commodities & Energy", "sector": ["Chemicals"]},
    {"name": "PSU Bank", "index": "NIFTY PSU BANK", "group": "Financials", "basic": ["Public Sector Bank"]},
    {"name": "Cap Markets", "index": "NIFTY CAPITAL MARKETS", "group": "Financials", "industry": ["Capital Markets"]},
    {"name": "Realty", "index": "NIFTY REALTY", "group": "Consumption", "sector": ["Realty"]},
    {"name": "FMCG", "index": "NIFTY FMCG", "group": "Consumption", "sector": ["Fast Moving Consumer Goods"]},
    {"name": "Fin Services", "index": "NIFTY FINANCIAL SERVICES", "group": "Financials", "sector": ["Financial Services"]},
    {"name": "Healthcare", "index": "NIFTY HEALTHCARE INDEX", "group": "Healthcare", "sector": ["Healthcare"]},
    {"name": "IT", "index": "NIFTY IT", "group": "Tech & Media", "sector": ["Information Technology"]},
    {"name": "Bank", "index": "NIFTY BANK", "group": "Financials", "industry": ["Banks"]},
    {"name": "Pharma", "index": "NIFTY PHARMA", "group": "Healthcare", "basic": ["Pharmaceuticals"]},
    {"name": "Media", "index": "NIFTY MEDIA", "group": "Tech & Media", "sector": ["Media Entertainment & Publication"]},
    {"name": "Cement", "index": "NIFTY CEMENT", "group": "Commodities & Energy", "sector": ["Construction Materials"]},
]

_RESULTS_RE = re.compile(r"\b(q[1-4]|quarter|results?|profit|earnings|revenue|ebitda|net income|fy2\d)\b", re.I)
_POLICY_RE = re.compile(r"\b(rbi|sebi|government|govt|ministry|policy|budget|tariff|gst|duty|cabinet|regulat|ban|subsid|import|export curb|centre|minister)\b", re.I)


def classify_news_event_tag(title: str) -> str:
    """Tag financial headline into RESULTS, POLICY, or NEWS."""
    if _RESULTS_RE.search(title or ""):
        return "RESULTS"
    if _POLICY_RE.search(title or ""):
        return "POLICY"
    return "NEWS"


def _load_industries_module() -> Any:
    """Load industry macro taxonomy lazily from installed market-lab repo."""
    global _INDUSTRIES_MOD
    if _INDUSTRIES_MOD is not None:
        return _INDUSTRIES_MOD
    path = MARKET_LAB_ROOT / "lab" / "industries.py"
    if not path.exists():
        return None
    try:
        spec = importlib.util.spec_from_file_location("mlab_industries", path)
        if spec and spec.loader:
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            _INDUSTRIES_MOD = mod
            return mod
    except Exception as exc:
        logger.debug(f"Unable to load market-lab industries module: {exc}")
    return None


def _http_get_bytes(url: str, timeout: float = 12.0, nse: bool = False) -> bytes:
    headers = _NSE_HEADERS if nse else _STD_HEADERS
    resp = _get_mlab_session().get(url, headers=headers, timeout=timeout)
    resp.raise_for_status()
    return resp.content


def _http_get_json(url: str, timeout: float = 12.0, nse: bool = False) -> Any:
    if nse and url.startswith("https://www.nseindia.com/"):
        try:
            from market_data.nse_client import get_nse_client

            path = url[len("https://www.nseindia.com"):]
            data = get_nse_client()._get_json(path, ttl=300.0)
            if data is not None:
                return data
        except Exception as exc:
            logger.debug(f"NSEClient delegation fallback ({url}): {exc}")
    return json.loads(_http_get_bytes(url, timeout=timeout, nse=nse).decode("utf-8", errors="replace"))


def _safe_num(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        num = float(str(val).replace(",", "").strip())
        return None if (np.isnan(num) or np.isinf(num)) else num
    except (TypeError, ValueError):
        return None


def _normalize_sym(sym: str) -> str:
    s = (sym or "").strip().upper()
    for pfx in ("NSE:", "BSE:", "NFO:", "BFO:"):
        if s.startswith(pfx):
            s = s[len(pfx):]
    for sfx in (".NS", ".BO", "-EQ", "-BE"):
        if s.endswith(sfx):
            s = s[: -len(sfx)]
    alias = {
        "NIFTY 50": "NIFTY",
        "^NSEI": "NIFTY",
        "NIFTY50": "NIFTY",
        "NIFTY BANK": "BANKNIFTY",
        "^NSEBANK": "BANKNIFTY",
        "INDIA VIX": "INDIAVIX",
        "^INDIAVIX": "INDIAVIX",
        "BSE SENSEX": "SENSEX",
        "^BSESN": "SENSEX",
    }
    return alias.get(s, s)


def load_nse_classification() -> Dict[str, Dict[str, Any]]:
    """Return cached Nifty 500 4-level NSE classification from Market-Lab store if available."""
    global _CLS_CACHE
    now = time.time()
    if _CLS_CACHE[1] and (now - _CLS_CACHE[0]) < 1800.0:
        return _CLS_CACHE[1]
    cls_file = MARKET_LAB_DATA_DIR / "classification.json"
    if cls_file.exists():
        try:
            raw = json.loads(cls_file.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                _CLS_CACHE = (now, raw)
                return raw
        except Exception as exc:
            logger.debug(f"Failed reading Market-Lab classification cache: {exc}")
    return _CLS_CACHE[1]


def load_nifty500_list() -> Dict[str, Dict[str, str]]:
    """Load Nifty 500 symbol->name/industry map from live NSE CSV with 24h memory cache."""
    global _NIFTY500_CACHE
    now = time.time()
    if _NIFTY500_CACHE[1] and (now - _NIFTY500_CACHE[0]) < 86400.0:
        return _NIFTY500_CACHE[1]
    try:
        raw = _http_get_bytes("https://nsearchives.nseindia.com/content/indices/ind_nifty500list.csv", timeout=10.0, nse=True).decode("utf-8", errors="replace")
        parsed = {
            r["Symbol"].strip().upper(): {
                "name": (r.get("Company Name") or "").strip(),
                "industry": (r.get("Industry") or "").strip(),
            }
            for r in csv.DictReader(io.StringIO(raw))
            if r.get("Symbol")
        }
        if parsed:
            _NIFTY500_CACHE = (now, parsed)
            return parsed
    except Exception as exc:
        logger.debug(f"Nifty 500 CSV fetch skipped: {exc}")
    return _NIFTY500_CACHE[1]


def get_dynamic_sector(symbol: str) -> Optional[str]:
    """Resolve NSE sector classification from dynamic Market-Lab/NSE caches."""
    sym = _normalize_sym(symbol)
    cls_map = load_nse_classification()
    if sym in cls_map and isinstance(cls_map[sym], dict):
        sec = cls_map[sym].get("sector") or cls_map[sym].get("industry")
        if sec:
            return str(sec)
    n500 = _NIFTY500_CACHE[1] if _NIFTY500_CACHE[1] else None
    if n500 and sym in n500:
        ind = n500[sym].get("industry")
        if ind:
            return str(ind)
    return None


def load_market_lab_bars(symbol: str, tf: str = "1d") -> Optional[pd.DataFrame]:
    """Load backfilled OHLCV DataFrame (title-cased columns) from Market-Lab pickle store if present."""
    sym = _normalize_sym(symbol)
    pkl_path = MARKET_LAB_DATA_DIR / "bars" / tf / f"{sym}.pkl"
    if not pkl_path.exists():
        return None
    try:
        df = pd.read_pickle(pkl_path)
        if df is None or df.empty:
            return None
        renamed = df.rename(columns={
            "open": "Open",
            "high": "High",
            "low": "Low",
            "close": "Close",
            "volume": "Volume",
        })
        return renamed
    except Exception as exc:
        logger.debug(f"Market-Lab bar read failed for {sym} {tf}: {exc}")
        return None


def get_backfill_status() -> Dict[str, Any]:
    """Inspect how many symbols exist in the Market-Lab backfill store."""
    daily_dir = MARKET_LAB_DATA_DIR / "bars" / "1d"
    daily_count = len(list(daily_dir.glob("*.pkl"))) if daily_dir.exists() else 0
    cls_file = MARKET_LAB_DATA_DIR / "classification.json"
    cls_count = len(load_nse_classification()) if cls_file.exists() else 0
    swing_file = MARKET_LAB_DATA_DIR / "swing_summary.json"
    target_symbols = 515
    return {
        "installed": MARKET_LAB_ROOT.exists(),
        "data_dir": str(MARKET_LAB_DATA_DIR),
        "daily_symbols": daily_count,
        "target_symbols": target_symbols,
        "sync_in_progress": MARKET_LAB_ROOT.exists() and 0 < daily_count < target_symbols,
        "classified_symbols": cls_count,
        "swing_summary_ready": swing_file.exists(),
    }


def _fetch_nse_symbol_quote(sym: str) -> Dict[str, Any]:
    url = f"https://www.nseindia.com/api/NextApi/apiClient/GetQuoteApi?functionName=getSymbolData&marketType=N&series=EQ&symbol={urllib.parse.quote(sym)}"
    try:
        d = _http_get_json(url, timeout=10.0, nse=True)
        e = (d.get("equityResponse") or [{}])[0]
        si = e.get("secInfo") or {}
        ti = e.get("tradeInfo") or {}
        pi = e.get("priceInfo") or {}
        md = e.get("metaData") or {}
        return {
            "macro": si.get("macro"),
            "sector": si.get("sector"),
            "industry": si.get("industryInfo") or si.get("industry"),
            "basic": si.get("basicIndustry"),
            "index": si.get("index"),
            "pe": _safe_num(si.get("pdSymbolPe")),
            "sector_pe": _safe_num(si.get("pdSectorPe")),
            "mcap": _safe_num(ti.get("totalMarketCap")),
            "ffmc": _safe_num(ti.get("ffmc")),
            "delivery_pct": _safe_num(ti.get("deliveryToTradedQuantity")),
            "volume": _safe_num(ti.get("totalTradedVolume")),
            "high52": _safe_num(pi.get("yearHigh")),
            "low52": _safe_num(pi.get("yearLow")),
            "name": md.get("companyName"),
            "ltp": _safe_num(md.get("lastPrice") or ti.get("lastPrice")),
            "pct": _safe_num(md.get("pChange")),
        }
    except Exception as exc:
        logger.debug(f"NSE getSymbolData unavailable for {sym}: {exc}")
        cls_cached = load_nse_classification().get(sym)
        return dict(cls_cached) if isinstance(cls_cached, dict) else {}


def _fetch_nse_quarters(sym: str) -> List[Dict[str, Any]]:
    url = f"https://www.nseindia.com/api/NextApi/apiClient/GetQuoteApi?functionName=getIntegratedFilingData&symbol={urllib.parse.quote(sym)}"
    try:
        rows = _http_get_json(url, timeout=12.0, nse=True) or []
    except Exception as exc:
        logger.debug(f"NSE integrated filings unavailable for {sym}: {exc}")
        return []
    by_q: Dict[str, Dict[str, Any]] = {}
    for r in rows:
        q = r.get("gfrQuaterEnded")
        if not q:
            continue
        kind = r.get("gfrConsolidated") or ""
        cur = by_q.get(q)
        if cur is None or (kind == "Consolidated" and cur["kind"] != "Consolidated" and _safe_num(r.get("gfrNetProLoss")) is not None):
            by_q[q] = {
                "quarter": q,
                "kind": kind,
                "income": _safe_num(r.get("gfrTotalIncome")),
                "pbt": _safe_num(r.get("gfrProBefTax")),
                "profit": _safe_num(r.get("gfrNetProLoss")),
                "eps": _safe_num(r.get("gfrErnPerShare")),
            }
    out: List[Dict[str, Any]] = []
    for v in by_q.values():
        try:
            dt = pd.Timestamp(v["quarter"])
        except Exception:
            continue
        out.append({
            **v,
            "date": str(dt.date()),
            "label": dt.strftime("%b %y"),
            "income": round(v["income"] / 100.0, 2) if v["income"] is not None else None,
            "pbt": round(v["pbt"] / 100.0, 2) if v["pbt"] is not None else None,
            "profit": round(v["profit"] / 100.0, 2) if v["profit"] is not None else None,
        })
    return sorted(out, key=lambda item: item["date"])[-8:]


def _fetch_nse_balance(sym: str) -> Dict[str, Any]:
    url = f"https://www.nseindia.com/api/results-comparision?symbol={urllib.parse.quote(sym)}"
    try:
        d = _http_get_json(url, timeout=10.0, nse=True)
        r = (d.get("resCmpData") or [{}])[0]
        return {
            "de": _safe_num(r.get("re_debt_eqt_rat")),
            "icr": _safe_num(r.get("re_int_ser_cov")),
            "as_of": r.get("re_to_dt"),
            "interest": round((_safe_num(r.get("re_int_new")) or 0.0) / 100.0, 2),
            "depreciation": round((_safe_num(r.get("re_depr_und_exp")) or 0.0) / 100.0, 2),
        }
    except Exception:
        return {}


def _fetch_wiki_summary(company_name: Optional[str]) -> Optional[Dict[str, Any]]:
    if not company_name:
        return None
    cache_k = company_name.strip().upper()
    now = time.time()
    if cache_k in _WIKI_CACHE and (now - _WIKI_CACHE[cache_k][0]) < 86400.0:
        return _WIKI_CACHE[cache_k][1]
    short = re.sub(r"\b(limited|ltd\.?)$", "", company_name.strip(), flags=re.I).strip()
    try:
        s_url = "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=" + urllib.parse.quote(f"{short} company India")
        search_res = _http_get_json(s_url, timeout=4.0)
        words = [w for w in re.findall(r"[a-z]+", short.lower()) if len(w) > 2][:3]
        for hit in (search_res.get("query") or {}).get("search", []):
            title = hit.get("title") or ""
            if words and not any(w in title.lower() for w in words):
                continue
            p_url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"))
            summary = _http_get_json(p_url, timeout=4.0)
            extract = summary.get("extract") or ""
            if extract:
                sentences = re.split(r"(?<=[.!?])\s+", extract)
                res_wiki = {
                    "text": " ".join(sentences[:3]),
                    "url": ((summary.get("content_urls") or {}).get("desktop") or {}).get("page"),
                    "title": title,
                }
                _WIKI_CACHE[cache_k] = (now, res_wiki)
                return res_wiki
    except Exception:
        return None
    _WIKI_CACHE[cache_k] = (now, None)
    return None


def fetch_macro_drivers() -> Dict[str, Dict[str, Any]]:
    """3-month changes in Brent Crude, USD/INR, Copper, and S&P 500 (cached 6h, fetched in parallel)."""
    global _MACRO_CACHE
    now = time.time()
    if _MACRO_CACHE[1] and (now - _MACRO_CACHE[0]) < 21600.0:
        return _MACRO_CACHE[1]
    macro_syms = {"oil": "BZ=F", "inr": "USDINR=X", "metals": "HG=F", "us": "^GSPC"}

    def _one_macro(item: Tuple[str, str]) -> Optional[Tuple[str, Dict[str, Any]]]:
        key, ticker = item
        try:
            url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(ticker)}?interval=1d&range=6mo"
            res = _http_get_json(url, timeout=4.5)["chart"]["result"][0]
            closes = [c for c in res["indicators"]["quote"][0]["close"] if c is not None]
            if closes:
                return key, {
                    "now": round(float(closes[-1]), 2),
                    "chg3m": round((float(closes[-1]) / float(closes[-64]) - 1.0) * 100.0, 1) if len(closes) > 64 else None,
                }
        except Exception:
            return None
        return None

    out: Dict[str, Dict[str, Any]] = {}
    futures = [_MLAB_POOL.submit(_one_macro, item) for item in macro_syms.items()]
    for fut in futures:
        try:
            res = fut.result(timeout=5.0)
            if res:
                out[res[0]] = res[1]
        except Exception:
            continue
    if out:
        _MACRO_CACHE = (now, out)
    return out or _MACRO_CACHE[1]


def fetch_nse_research_dossier(symbol: str, force_refresh: bool = False) -> Dict[str, Any]:
    """
    Build a rules-based fundamental + macro + SWOT dossier from official NSE filings,
    NSE quote delivery %, Wikipedia, and 3M macro drivers (cached 6 hours per symbol).
    """
    sym = _normalize_sym(symbol)
    now = time.time()
    if not force_refresh and sym in _DOSSIER_CACHE and (now - _DOSSIER_CACHE[sym][0]) < 21600.0:
        return _DOSSIER_CACHE[sym][1]

    cls_map = load_nse_classification()
    n500_cached = _NIFTY500_CACHE[1] or {}
    known_name = (cls_map.get(sym) or {}).get("name") or (n500_cached.get(sym) or {}).get("name")

    f_q = _MLAB_POOL.submit(_fetch_nse_symbol_quote, sym)
    f_fin = _MLAB_POOL.submit(_fetch_nse_quarters, sym)
    f_bal = _MLAB_POOL.submit(_fetch_nse_balance, sym)
    f_mac = _MLAB_POOL.submit(fetch_macro_drivers)
    f_n500 = _MLAB_POOL.submit(load_nifty500_list)
    f_wiki = _MLAB_POOL.submit(_fetch_wiki_summary, known_name) if known_name else None

    try:
        q = f_q.result(timeout=6.0)
    except Exception:
        q = {}
    try:
        fin = f_fin.result(timeout=6.0)
    except Exception:
        fin = []
    try:
        bal = f_bal.result(timeout=5.0)
    except Exception:
        bal = {}
    try:
        mac = f_mac.result(timeout=5.0)
    except Exception:
        mac = _MACRO_CACHE[1] or {}
    try:
        n500 = f_n500.result(timeout=5.0)
    except Exception:
        n500 = n500_cached

    if not q and not fin:
        return {
            "status": "unavailable",
            "symbol": sym,
            "message": f"Official NSE filings and quote metadata unavailable for {sym}.",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    company_name = q.get("name") or (n500.get(sym) or {}).get("name") or known_name or sym
    if f_wiki is not None:
        try:
            wk = f_wiki.result(timeout=4.5)
        except Exception:
            wk = None
    else:
        wk = _fetch_wiki_summary(company_name)

    macro_name = str(q.get("macro") or "")
    basic_name = str(q.get("basic") or (n500.get(sym) or {}).get("industry") or "")
    ind_mod = _load_industries_module()
    if ind_mod:
        what, raw_drivers = ind_mod.lookup(basic_name, macro_name)
        factor_names = getattr(ind_mod, "FACTOR_NAMES", {})
        margin_norms = getattr(ind_mod, "MARGIN_NORM", {})
    else:
        what, raw_drivers = f"{basic_name or 'NSE listed company'}.", []
        factor_names, margin_norms = {}, {}

    # Compute peer list from backfilled classification cache
    peer_candidates = [
        (k, v) for k, v in cls_map.items()
        if isinstance(v, dict) and k != sym and v.get("basic") == q.get("basic") and q.get("basic")
    ]
    if len(peer_candidates) < 3 and q.get("industry"):
        peer_candidates = [
            (k, v) for k, v in cls_map.items()
            if isinstance(v, dict) and k != sym and v.get("industry") == q.get("industry")
        ]
    peer_candidates.sort(key=lambda kv: -(kv[1].get("mcap") or 0.0))
    peers = [
        {
            "symbol": k,
            "name": (v.get("name") or k)[:28],
            "mcap_cr": round((v.get("mcap") or 0.0) / 1e7),
            "pe": v.get("pe"),
        }
        for k, v in peer_candidates[:6]
    ]

    mcap_cr = (q.get("mcap") or 0.0) / 1e7
    inc = [x["income"] for x in fin if x.get("income") is not None]
    pat = [x["profit"] for x in fin if x.get("profit") is not None]
    ttm_inc = round(sum(inc[-4:]), 2) if len(inc) >= 4 else None
    ttm_pat = round(sum(pat[-4:]), 2) if len(pat) >= 4 else None

    by_ym = {x["date"][:7]: x for x in fin}
    pairs = []
    for x in fin[-4:]:
        prev_ym = str((pd.Timestamp(x["date"]) - pd.DateOffset(years=1)).date())[:7]
        if prev_ym in by_ym:
            pairs.append((x, by_ym[prev_ym]))

    def _yoy_growth(key: str) -> Optional[float]:
        valid = [(x[key], y[key]) for x, y in pairs if x.get(key) is not None and y.get(key) is not None]
        if not valid:
            return None
        now_s, then_s = sum(u for u, _ in valid), sum(v for _, v in valid)
        return round((now_s / then_s - 1.0) * 100.0, 1) if then_s > 0 else None

    g_inc = _yoy_growth("income")
    g_pat = _yoy_growth("profit")
    q_yoy = None
    if len(fin) >= 5 and fin[-1].get("profit") is not None and fin[-5].get("profit") and fin[-5]["profit"] > 0:
        q_yoy = round((fin[-1]["profit"] / fin[-5]["profit"] - 1.0) * 100.0, 1)

    margin = round((ttm_pat / ttm_inc) * 100.0, 1) if ttm_inc and ttm_pat is not None else None
    norm_margin = float(margin_norms.get(macro_name, 8.0))
    profit_quarters = sum(1 for p in pat if p > 0)

    pe = q.get("pe")
    spe = q.get("sector_pe")
    if (not pe or pe <= 0) and ttm_pat and ttm_pat > 0 and mcap_cr > 0:
        pe = round(mcap_cr / ttm_pat, 1)

    # Technical trend context from Market-Lab daily cache if available
    tech: Dict[str, Any] = {}
    daily_df = load_market_lab_bars(sym, "1d")
    nifty_df = load_market_lab_bars("NIFTY", "1d")
    if daily_df is not None and len(daily_df) > 200:
        c = daily_df["Close"].astype(float)
        cur_px = float(c.iloc[-1])
        sma50 = float(c.rolling(50).mean().iloc[-1])
        sma200 = float(c.rolling(200).mean().iloc[-1])
        hh252 = float(daily_df["High"].rolling(min(252, len(daily_df))).max().iloc[-1])
        ret3m = round((cur_px / float(c.iloc[-64]) - 1.0) * 100.0, 1) if len(c) > 64 else None
        ret1y = round((cur_px / float(c.iloc[-251]) - 1.0) * 100.0, 1) if len(c) > 251 else None
        rs63 = None
        if nifty_df is not None and len(nifty_df) > 64 and ret3m is not None:
            nc = nifty_df["Close"].astype(float)
            n3m = (float(nc.iloc[-1]) / float(nc.iloc[-64]) - 1.0) * 100.0
            rs63 = round(ret3m - n3m, 1)
        tech = {
            "uptrend": bool(cur_px > sma200 and sma50 > sma200),
            "rs63": rs63,
            "from_high_pct": round((cur_px / hh252 - 1.0) * 100.0, 1) if hh252 > 0 else None,
            "ret3m_pct": ret3m,
            "ret1y_pct": ret1y,
        }

    # Economy drivers
    econ: List[Dict[str, Any]] = []
    tail = 0.0
    for fac, eff, why in raw_drivers:
        reading = mac.get(fac)
        push = None
        if reading and reading.get("chg3m") is not None:
            ch = float(reading["chg3m"])
            thr = 1.5 if fac == "inr" else 3.0
            if eff != 0 and abs(ch) >= thr:
                push = int(eff * (1 if ch > 0 else -1))
                tail += push
            elif eff == 0 and abs(ch) >= 10.0:
                push = 0
                tail -= 0.5
        econ.append({
            "factor": fac,
            "name": factor_names.get(fac, fac),
            "effect": eff,
            "why": why,
            "reading": reading,
            "push": push,
        })

    def _lin(val: Optional[float], lo: float, hi: float) -> Optional[float]:
        if val is None or hi <= lo:
            return None
        return round(max(0.0, min(10.0, (val - lo) / (hi - lo) * 10.0)), 1)

    scores: Dict[str, Optional[float]] = {}
    if mcap_cr > 0 or pat:
        size_s = _lin(float(np.log10(max(mcap_cr, 1.0))), 2.5, 5.3) if mcap_cr > 0 else None
        cons_s = round((profit_quarters / max(len(pat), 1)) * 10.0, 1) if pat else None
        parts = [x for x in (size_s, cons_s) if x is not None]
        scores["Business"] = round(sum(parts) / len(parts), 1) if parts else None
    g_parts = [x for x in (_lin(g_inc, -10, 25), _lin(g_pat, -20, 40), _lin(q_yoy, -30, 50)) if x is not None]
    scores["Growth"] = round(sum(g_parts) / len(g_parts), 1) if g_parts else None
    scores["Profitability"] = _lin((margin / norm_margin) if margin is not None else None, 0.0, 2.0)

    is_fin = macro_name == "Financial Services"
    if is_fin:
        scores["Financial Health"] = round((profit_quarters / max(len(pat), 1)) * 10.0, 1) if pat else None
    else:
        de = bal.get("de")
        de_s = None if de is None else (10.0 if de < 0.3 else 8.0 if de < 0.6 else 6.0 if de < 1.0 else 3.5 if de < 2.0 else 1.0)
        cons_s = round((profit_quarters / max(len(pat), 1)) * 10.0, 1) if pat else None
        fh_parts = [x for x in (de_s, cons_s) if x is not None]
        scores["Financial Health"] = round(sum(fh_parts) / len(fh_parts), 1) if fh_parts else None

    if pe and pe > 0 and spe and spe > 0:
        r = pe / spe
        val_s = 9.0 if r <= 0.7 else 7.5 if r <= 0.9 else 6.0 if r <= 1.1 else 4.5 if r <= 1.4 else 3.0 if r <= 2.0 else 1.5
        if g_pat is not None and g_pat > 25 and r < 1.6:
            val_s = min(10.0, val_s + 1.5)
        scores["Valuation"] = val_s
    elif ttm_pat is not None and ttm_pat <= 0:
        scores["Valuation"] = 2.0
    else:
        scores["Valuation"] = None

    if tech:
        mom = (4.0 if tech.get("uptrend") else 0.0) + (_lin(tech.get("from_high_pct"), -30.0, 0.0) or 0.0) * 0.3 + (3.0 if (tech.get("rs63") or 0) > 0 else 0.0)
        scores["Momentum"] = round(max(0.0, min(10.0, mom)), 1)

    weights = {"Business": 15, "Growth": 20, "Profitability": 15, "Financial Health": 20, "Valuation": 15, "Momentum": 15}
    available_weights = {k: weights[k] for k, v in scores.items() if v is not None and k in weights}
    total_score = (
        round(sum((scores[k] or 0.0) * available_weights[k] for k in available_weights) / sum(available_weights.values()) * 10.0)
        if available_weights else None
    )
    grade = (
        None if total_score is None
        else "Strong" if total_score >= 75
        else "Good" if total_score >= 62
        else "Average" if total_score >= 48
        else "Weak" if total_score >= 35
        else "Poor"
    )

    # Rules-based SWOT
    strengths: List[str] = []
    weaknesses: List[str] = []
    opportunities: List[str] = []
    threats: List[str] = []
    if g_pat is not None and g_pat > 20:
        strengths.append(f"Net profit grew {g_pat:.0f}% YoY across comparable recent quarters.")
    if g_inc is not None and g_inc > 15:
        strengths.append(f"Revenue expanded {g_inc:.0f}% YoY on reported NSE filings.")
    if margin is not None and margin >= norm_margin:
        strengths.append(f"Healthy net margin ({margin:.1f}% vs ~{norm_margin:.0f}% sector norm).")
    if pat and profit_quarters == len(pat) and len(pat) >= 6:
        strengths.append(f"Profitable in all {len(pat)} most recent reported quarters.")
    if not is_fin and bal.get("de") is not None and bal["de"] < 0.3:
        strengths.append(f"Low leverage (Debt/Equity {bal['de']:.2f}x as of {bal.get('as_of') or 'latest filing'}).")
    if tech.get("rs63") and tech["rs63"] > 10:
        strengths.append(f"Outperforming NIFTY 50 by +{tech['rs63']:.1f}% over 3 months.")
    if margin is not None and margin < norm_margin * 0.5:
        weaknesses.append(f"Thin operating net margin ({margin:.1f}% vs ~{norm_margin:.0f}% sector norm).")
    if g_pat is not None and g_pat < -10:
        weaknesses.append(f"Trailing profit contracted {abs(g_pat):.0f}% YoY.")
    if pe and spe and spe > 0 and pe > 1.5 * spe:
        weaknesses.append(f"Premium multiple ({pe:.1f}x PE vs ~{spe:.1f}x sector average).")
    if not is_fin and bal.get("de") is not None and bal["de"] > 1.5:
        weaknesses.append(f"Elevated Debt/Equity ratio ({bal['de']:.1f}x).")
    for e in econ:
        if e["push"] == 1:
            opportunities.append(f"{e['name']} tailwind ({e['why']}).")
        elif e["push"] == -1:
            threats.append(f"{e['name']} headwind ({e['why']}).")
    if pe and spe and spe > 0 and pe < 0.85 * spe and (g_pat or 0) > 0:
        opportunities.append(f"Trades at a discount ({pe:.1f}x vs ~{spe:.1f}x sector) with positive earnings growth.")
    if tech.get("uptrend") and tech.get("from_high_pct") is not None and tech["from_high_pct"] > -8:
        opportunities.append("In sustained primary uptrend within 8% of 52-week high.")
    if q.get("delivery_pct") is not None and q["delivery_pct"] >= 55:
        strengths.append(f"High NSE delivery conviction ({q['delivery_pct']:.1f}% deliverable volume).")

    payload = {
        "status": "success",
        "symbol": sym,
        "name": company_name,
        "macro": macro_name or None,
        "sector": q.get("sector"),
        "industry": q.get("industry"),
        "basic_industry": basic_name or None,
        "what_it_does": what,
        "wiki": wk,
        "ltp": q.get("ltp"),
        "pct_change": q.get("pct"),
        "mcap_cr": round(mcap_cr, 1) if mcap_cr > 0 else None,
        "pe": round(pe, 1) if pe else None,
        "sector_pe": round(spe, 1) if spe else None,
        "delivery_pct": q.get("delivery_pct"),
        "high52": q.get("high52"),
        "low52": q.get("low52"),
        "results": fin,
        "ttm": {
            "income_cr": ttm_inc,
            "profit_cr": ttm_pat,
            "margin_pct": margin,
            "norm_margin_pct": norm_margin,
            "income_growth_yoy": g_inc,
            "profit_growth_yoy": g_pat,
            "latest_q_profit_yoy": q_yoy,
        },
        "balance": bal,
        "peers": peers,
        "economy": econ,
        "tech": tech,
        "scores": scores,
        "total_score": total_score,
        "grade": grade,
        "swot": {
            "Strengths": strengths or ["No standout numerical strength flagged yet."],
            "Weaknesses": weaknesses or ["No major financial red flags in latest NSE numbers."],
            "Opportunities": opportunities or ["No clear macro or valuation catalyst flagged."],
            "Threats": threats or ["No immediate macro headwind flagged."],
        },
        "sources": ["NSE India Integrated Filings & Quote API", "Wikipedia", "Yahoo Macro Feeds"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    _DOSSIER_CACHE[sym] = (now, payload)
    return payload


def fetch_google_sector_news(query: str, days: int = 21, limit: int = 10) -> List[Dict[str, Any]]:
    """Fetch India-edition Google News RSS items tagged RESULTS / POLICY / NEWS."""
    key = (query, days)
    now = time.time()
    if key in _NEWS_RSS_CACHE and (now - _NEWS_RSS_CACHE[key][0]) < 900.0:
        return _NEWS_RSS_CACHE[key][1][:limit]
    url = "https://news.google.com/rss/search?q=" + urllib.parse.quote(f"{query} when:{days}d") + "&hl=en-IN&gl=IN&ceid=IN:en"
    try:
        raw = _http_get_bytes(url, timeout=5.0)
        root = safe_xml_fromstring(raw)
    except Exception:
        return (_NEWS_RSS_CACHE.get(key) or (0.0, []))[1][:limit]

    out: List[Dict[str, Any]] = []
    seen = set()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    for it in root.iter("item"):
        src = it.findtext("source", "") or "Google News"
        title = (it.findtext("title", "") or "").strip()
        if src and title.endswith(" - " + src):
            title = title[: -len(src) - 3].strip()
        dedupe = title.lower()[:60]
        if not title or dedupe in seen:
            continue
        seen.add(dedupe)
        try:
            pub_dt = parsedate_to_datetime(it.findtext("pubDate", ""))
        except Exception:
            pub_dt = datetime.now(timezone.utc)
        if pub_dt < cutoff:
            continue
        out.append({
            "title": title,
            "source": src,
            "published_at": pub_dt.isoformat(),
            "url": it.findtext("link", "") or "",
            "event_tag": classify_news_event_tag(title),
        })
    out.sort(key=lambda x: x["published_at"], reverse=True)
    _NEWS_RSS_CACHE[key] = (now, out)
    return out[:limit]


def get_pre_session_market_regime() -> Dict[str, Any]:
    """
    Compute yesterday-close lagged pre-session NSE regime using Market-Lab's
    Nifty Trend, 10D Kaufman Efficiency Ratio (trendiness), 5D Range %, and India VIX.
    """
    nifty = load_market_lab_bars("NIFTY", "1d")
    vix = load_market_lab_bars("INDIAVIX", "1d")
    if nifty is None or len(nifty) < 60:
        return {
            "status": "unavailable",
            "message": "Requires backfilled NIFTY daily bars in Market-Lab data store.",
            "backfill": get_backfill_status(),
        }
    c = nifty["Close"].astype(float)
    h = nifty["High"].astype(float)
    l_s = nifty["Low"].astype(float)
    e20 = c.ewm(span=20, adjust=False).mean()
    e50 = c.ewm(span=50, adjust=False).mean()
    e200 = c.ewm(span=200, adjust=False).mean()
    net10 = (c - c.shift(10)).abs()
    path10 = c.diff().abs().rolling(10).sum().replace(0, np.nan)
    er10 = (net10 / path10).clip(0.0, 1.0)
    rng5 = (((h - l_s) / c.replace(0, np.nan)) * 100.0).rolling(5).mean()
    ret5 = c.pct_change(5) * 100.0

    # Strictly lagged yesterday's close (index -2 if today partial, or shifted series -1)
    idx = -1
    n_up = bool(c.iloc[idx] > e20.iloc[idx] and e20.iloc[idx] > e50.iloc[idx])
    n_dn = bool(c.iloc[idx] < e20.iloc[idx] and e20.iloc[idx] < e50.iloc[idx])
    er_val = float(er10.iloc[idx]) if np.isfinite(er10.iloc[idx]) else 0.0
    rng5_val = float(rng5.iloc[idx]) if np.isfinite(rng5.iloc[idx]) else 0.0
    ret5_val = float(ret5.iloc[idx]) if np.isfinite(ret5.iloc[idx]) else 0.0

    vix_lvl = None
    vix_chg5 = None
    if vix is not None and len(vix) >= 6:
        vc = vix["Close"].astype(float)
        vix_lvl = round(float(vc.iloc[-1]), 2)
        if vc.iloc[-6] > 0:
            vix_chg5 = round(((float(vc.iloc[-1]) / float(vc.iloc[-6])) - 1.0) * 100.0, 1)

    if vix_lvl is not None and vix_lvl >= 20.0:
        posture = "HIGH_VOL_DEFENSIVE"
        note = "Elevated India VIX >= 20: tighten position sizing and favor defined-risk spreads."
    elif (n_up or n_dn) and er_val >= 0.42:
        posture = "TREND_BREAKOUT_FAVORED"
        note = f"Strong directional efficiency ({er_val:.2f}): trend breakouts & RS leaders favored."
    else:
        posture = "RANGE_MEAN_REVERSION"
        note = f"Low trend efficiency ({er_val:.2f}): favor mean-reversion dips / VWAP fade over chase breakouts."

    return {
        "status": "success",
        "as_of": str(nifty.index[-1].date()),
        "nifty_close": round(float(c.iloc[idx]), 2),
        "nifty_ema200": round(float(e200.iloc[idx]), 2) if np.isfinite(e200.iloc[idx]) else None,
        "nifty_above_200ema": bool(c.iloc[idx] >= e200.iloc[idx]) if np.isfinite(e200.iloc[idx]) else True,
        "trend": "UPTREND" if n_up else ("DOWNTREND" if n_dn else "SIDEWAYS"),
        "efficiency_ratio_10d": round(er_val, 3),
        "avg_range_5d_pct": round(rng5_val, 2),
        "nifty_ret_5d_pct": round(ret5_val, 2),
        "india_vix": vix_lvl,
        "india_vix_5d_chg_pct": vix_chg5,
        "posture": posture,
        "guidance": note,
    }


def check_pit_corporate_action_integrity(
    symbol: Any,
    drop_threshold_pct: float = -35.0,
) -> Dict[str, Any]:
    """
    Point-in-Time (`pit-adjuster`) corporate-action sanity scanner powered by `polars`:
    Detects unadjusted split/bonus overnight cliffs in backfilled or provided daily series.
    """
    if isinstance(symbol, pd.DataFrame):
        df = symbol
        sym_label = "FRAME"
    else:
        sym_label = str(symbol)
        df = load_market_lab_bars(sym_label)
    if df is None or df.empty or len(df) < 2:
        return {"symbol": sym_label, "status": "no_local_bars", "is_pit_clean": True, "anomalies": []}
    close_col = "Close" if "Close" in df.columns else ("CLOSE" if "CLOSE" in df.columns else None)
    if not close_col:
        return {"symbol": sym_label, "status": "missing_close_col", "is_pit_clean": True, "anomalies": []}
    try:
        import polars as pl
        pdf = df.reset_index().rename(columns={"index": "date"})
        date_col = "DATE" if "DATE" in pdf.columns else ("Date" if "Date" in pdf.columns else pdf.columns[0])
        pl_df = pl.from_pandas(pdf[[date_col, close_col]].dropna()).with_columns([
            (pl.col(close_col).cast(pl.Float64).pct_change() * 100.0).alias("ret_pct")
        ])
        cliffs = pl_df.filter(pl.col("ret_pct") <= drop_threshold_pct)
        anomalies = [
            {"date": str(r[date_col])[:10], "overnight_drop_pct": round(float(r["ret_pct"]), 2)}
            for r in cliffs.iter_rows(named=True)
        ]
        return {
            "symbol": sym_label,
            "status": "checked",
            "bars_scanned": int(pl_df.height),
            "is_pit_clean": len(anomalies) == 0,
            "anomalies": anomalies[:5],
        }
    except Exception:
        closes = df[close_col].astype(float)
        rets = (closes.pct_change() * 100.0).dropna()
        cliffs = rets[rets <= drop_threshold_pct]
        return {
            "symbol": sym_label,
            "status": "checked",
            "bars_scanned": int(len(df)),
            "is_pit_clean": len(cliffs) == 0,
            "anomalies": [{"date": str(idx)[:10], "overnight_drop_pct": round(float(v), 2)} for idx, v in list(cliffs.items())[:5]],
        }


def build_data_factory_telemetry(
    df: Optional[pd.DataFrame],
    symbol: str,
    interval: str = "1d",
) -> Dict[str, Any]:
    """
    Compute 4-gate Data Factory quality telemetry (Gap Check, Spike Filter,
    Session/OHLC Hygiene, Quarantine Count) and a deterministic Frozen Dataset
    Snapshot ID from real loaded OHLCV bars.
    """
    import hashlib

    if df is None or df.empty:
        return {
            "symbol": str(symbol).upper(),
            "interval": interval,
            "rows_total": 0,
            "snapshot_id": "#EMPTY",
            "date_range": {"start": None, "end": None},
            "gates": {
                "gap_check": {"status": "UNAVAILABLE", "flagged": 0, "detail": "No bars loaded"},
                "spike_filter": {"status": "UNAVAILABLE", "flagged": 0, "detail": "No bars loaded"},
                "session_hygiene": {"status": "UNAVAILABLE", "flagged": 0, "detail": "No bars loaded"},
                "pit_corporate_action": {"status": "UNAVAILABLE", "flagged": 0, "detail": "No bars loaded"},
            },
            "quarantine_rows": 0,
            "status": "UNAVAILABLE",
        }

    work = df.copy()
    close_col = "CLOSE" if "CLOSE" in work.columns else ("Close" if "Close" in work.columns else None)
    high_col = "HIGH" if "HIGH" in work.columns else ("High" if "High" in work.columns else None)
    low_col = "LOW" if "LOW" in work.columns else ("Low" if "Low" in work.columns else None)
    date_col = "DATE" if "DATE" in work.columns else ("Date" if "Date" in work.columns else None)

    dates = pd.to_datetime(work[date_col], errors="coerce") if date_col else pd.to_datetime(work.index, errors="coerce")
    valid_dates = dates.dropna()
    gap_flagged = 0
    if len(valid_dates) > 1 and interval in ("1d", "day", "daily"):
        day_diffs = valid_dates.sort_values().diff().dt.days.dropna()
        gap_flagged = int((day_diffs > 5).sum())

    spike_flagged = 0
    if close_col:
        closes = pd.to_numeric(work[close_col], errors="coerce")
        rets = closes.pct_change().abs() * 100.0
        spike_flagged = int((rets > 20.0).sum())

    nan_ohlc = int(work[close_col].isna().sum()) if close_col else 0
    dup_dates = int(valid_dates.duplicated().sum()) if len(valid_dates) else 0
    inverted_hl = 0
    if high_col and low_col:
        h = pd.to_numeric(work[high_col], errors="coerce")
        l = pd.to_numeric(work[low_col], errors="coerce")
        inverted_hl = int((h < l).sum())
    hygiene_flagged = nan_ohlc + dup_dates + inverted_hl

    pit_res = check_pit_corporate_action_integrity(work)
    pit_flagged = len(pit_res.get("anomalies") or [])
    quarantine_rows = gap_flagged + spike_flagged + hygiene_flagged + pit_flagged

    start_str = str(valid_dates.min())[:10] if len(valid_dates) else ""
    end_str = str(valid_dates.max())[:10] if len(valid_dates) else ""
    last_close = float(pd.to_numeric(work[close_col], errors="coerce").dropna().iloc[-1]) if close_col and not work[close_col].dropna().empty else 0.0
    sig_payload = f"{str(symbol).upper()}|{interval}|{len(work)}|{start_str}|{end_str}|{last_close:.4f}"
    snapshot_id = f"#{hashlib.sha256(sig_payload.encode('utf-8')).hexdigest()[:8]}"

    return {
        "symbol": str(symbol).upper(),
        "interval": interval,
        "rows_total": int(len(work)),
        "snapshot_id": snapshot_id,
        "date_range": {"start": start_str or None, "end": end_str or None},
        "gates": {
            "gap_check": {
                "status": "PASS" if gap_flagged == 0 else "WARN",
                "flagged": gap_flagged,
                "detail": "0 multi-day gaps" if gap_flagged == 0 else f"{gap_flagged} gaps > 5d",
            },
            "spike_filter": {
                "status": "PASS" if spike_flagged == 0 else "WARN",
                "flagged": spike_flagged,
                "detail": "0 >20% spikes" if spike_flagged == 0 else f"{spike_flagged} >20% bar jumps",
            },
            "session_hygiene": {
                "status": "PASS" if hygiene_flagged == 0 else "WARN",
                "flagged": hygiene_flagged,
                "detail": "Clean OHLC & timestamps" if hygiene_flagged == 0 else f"{hygiene_flagged} duplicate/OHLC rows",
            },
            "pit_corporate_action": {
                "status": "PASS" if pit_flagged == 0 else "WARN",
                "flagged": pit_flagged,
                "detail": "PIT clean" if pit_flagged == 0 else f"{pit_flagged} unadjusted cliffs",
            },
        },
        "quarantine_rows": quarantine_rows,
        "status": "CLEAN" if quarantine_rows == 0 else "QUARANTINED_WARNINGS",
    }
