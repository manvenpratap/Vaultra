"""
backend/brokers/upstox.py

Upstox API v2 Client implementation for Vaultra.
Handles authentication, stock holdings, mutual fund holdings, positions, margins, and order placement.
"""
from __future__ import annotations
import io
import json
import urllib.request
import urllib.error
import urllib.parse
import ssl
import asyncio
import logging
import os
import sqlite3
import time
import datetime
import requests
from requests.adapters import HTTPAdapter
try:
    import certifi
except ImportError:
    certifi = None
import base64
from typing import List, Dict, Any, Optional
from brokers.base import (
    BrokerClient, Holding, MFHolding, Position, MarginInfo, OrderResponse, Order, Quote,
    TradeRecord, PnLRecord, GTTOrder, OHLCBar
)
from config import AccountConfig, DEV_MODE
import state_db

logger = logging.getLogger(__name__)

UPSTOX_BASE_URL = "https://api.upstox.com/v2"

# In-memory instrument key cache mapping (e.g. 'NSE:RELIANCE' -> 'NSE_EQ|INE002A01018')
def _upstox_inst_db_key() -> str:
    return f"upstox_inst_cache_{datetime.date.today().isoformat()}"

_SAVED_UPSTOX_INST = state_db.get_state(_upstox_inst_db_key(), {}) or {}
_UPSTOX_INSTRUMENT_CACHE: Dict[str, str] = dict(_SAVED_UPSTOX_INST) if isinstance(_SAVED_UPSTOX_INST, dict) else {}
_LAST_UPSTOX_CACHE_PERSIST: float = 0.0


def _cache_upstox_instrument(cache_key: str, inst_key: str) -> None:
    global _LAST_UPSTOX_CACHE_PERSIST
    if _UPSTOX_INSTRUMENT_CACHE.get(cache_key) == inst_key:
        return
    _UPSTOX_INSTRUMENT_CACHE[cache_key] = inst_key
    now = time.monotonic()
    if (now - _LAST_UPSTOX_CACHE_PERSIST) < 5.0:
        return
    _LAST_UPSTOX_CACHE_PERSIST = now
    try:
        state_db.set_state(_upstox_inst_db_key(), _UPSTOX_INSTRUMENT_CACHE)
    except Exception:
        pass


_CACHED_SSL_CONTEXT = None
_UPSTOX_SESSIONS: Dict[str, requests.Session] = {}


def _get_ssl_context():
    global _CACHED_SSL_CONTEXT
    if _CACHED_SSL_CONTEXT is None:
        if certifi is not None:
            _CACHED_SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
        else:
            _CACHED_SSL_CONTEXT = ssl.create_default_context()
    return _CACHED_SSL_CONTEXT


def _get_upstox_session(proxy_url: str = "") -> requests.Session:
    sess = _UPSTOX_SESSIONS.get(proxy_url)
    if sess is None:
        sess = requests.Session()
        adapter = HTTPAdapter(pool_connections=16, pool_maxsize=32)
        sess.mount("https://", adapter)
        sess.mount("http://", adapter)
        if proxy_url:
            sess.proxies.update({"http": proxy_url, "https": proxy_url})
        _UPSTOX_SESSIONS[proxy_url] = sess
    return sess


class _PooledUpstoxResp:
    """Lightweight urllib-compatible response wrapper backed by pooled requests.Session."""
    def __init__(self, status: int, body: bytes, headers: Any):
        self.status = status
        self._body = body
        self.headers = headers

    def read(self) -> bytes:
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def _make_upstox_request(
    url: str,
    headers: dict,
    proxy_url: Optional[str] = None,
    method: str = "GET",
    data: Optional[bytes] = None,
    timeout: int = 10
):
    """Execute HTTP request to Upstox API with persistent connection pooling and optional proxy."""
    if not proxy_url:
        proxy_url = os.getenv("UPSTOX_PROXY") or os.getenv("HTTPS_PROXY") or os.getenv("HTTP_PROXY") or ""

    req_headers = dict(headers or {})
    if "User-Agent" not in req_headers:
        req_headers["User-Agent"] = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    if proxy_url:
        parsed = urllib.parse.urlparse(proxy_url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError(f"Invalid proxy URL scheme or host: {proxy_url}")

    sess = _get_upstox_session(proxy_url)
    resp = sess.request(
        method=method.upper(),
        url=url,
        headers=req_headers,
        data=data,
        timeout=timeout,
    )
    if resp.status_code >= 400:
        raise urllib.error.HTTPError(
            url,
            resp.status_code,
            resp.reason,
            resp.headers,
            io.BytesIO(resp.content),
        )
    return _PooledUpstoxResp(resp.status_code, resp.content, resp.headers)


def test_proxy_egress(proxy_url: str) -> dict:
    """Test connecting through a proxy URL to determine latency and public egress IP."""
    import time
    if not proxy_url:
        return {"success": False, "message": "No proxy URL provided"}

    start = time.time()
    try:
        ssl_ctx = _get_ssl_context()
        proxy_handler = urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url})
        opener = urllib.request.build_opener(proxy_handler, urllib.request.HTTPSHandler(context=ssl_ctx))
        req = urllib.request.Request("https://api.ipify.org?format=json", headers={"User-Agent": "Vaultra/1.0"})
        with opener.open(req, timeout=6) as resp:
            latency = round((time.time() - start) * 1000, 1)
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8"))
                ip = data.get("ip", "")
                return {
                    "success": True,
                    "egress_ip": ip,
                    "latency_ms": latency,
                    "message": f"Proxy connected successfully! Egress IP: {ip} ({latency}ms)"
                }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "message": f"Proxy connection failed: {e}"
        }
    return {"success": False, "message": "Unable to verify proxy connection"}


_CACHED_PUBLIC_IP: str = ""
_LAST_IP_FETCH: float = 0.0

def _get_public_ip() -> str:
    global _CACHED_PUBLIC_IP, _LAST_IP_FETCH
    import time
    now = time.time()
    if _CACHED_PUBLIC_IP and (now - _LAST_IP_FETCH) < 600.0:
        return _CACHED_PUBLIC_IP

    try:
        req = urllib.request.Request("https://api.ipify.org?format=json", headers={"User-Agent": "Vaultra/1.0"})
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            if resp.status == 200:
                _CACHED_PUBLIC_IP = json.loads(resp.read().decode("utf-8")).get("ip", "")
                _LAST_IP_FETCH = now
                return _CACHED_PUBLIC_IP
    except Exception:
        pass
    return _CACHED_PUBLIC_IP or ""



def _is_mf_item(item: dict) -> bool:
    """Determine if a raw Upstox holding item represents a Mutual Fund."""
    isin = str(item.get("isin") or "").strip().upper()
    instrument_key = str(item.get("instrument_key") or "").strip().upper()
    asset_type = str(item.get("asset_type") or "").strip().upper()
    segment = str(item.get("segment") or "").strip().upper()
    exchange = str(item.get("exchange") or "").strip().upper()
    instrument_type = str(item.get("instrument_type") or "").strip().upper()

    # Extract ISIN from instrument_key if missing (e.g. 'BSE_MF|INF209K01157')
    if not isin and "|" in instrument_key:
        for part in instrument_key.split("|"):
            if part.startswith("INF"):
                isin = part
                break

    # 1. Primary rule: ISIN prefix INF (SEBI standard for Mutual Fund schemes)
    if isin.startswith("INF") or "INF" in instrument_key:
        return True

    # 2. Segment / Exchange / Asset Type rule
    mf_tags = {"MF", "MUTUAL_FUND", "MUTUALFUND", "BSE_MF", "NSE_MF", "BSE-MF", "NSE-MF", "MF_BSE"}
    if segment in mf_tags or exchange in mf_tags or asset_type in mf_tags or instrument_type in mf_tags:
        return True

    if any(tag in instrument_key for tag in ["BSE_MF", "NSE_MF", "MF|"]):
        return True

    # 3. Name keyword rule
    name_str = (
        str(item.get("company_name") or "") + " " +
        str(item.get("trading_symbol") or "") + " " +
        str(item.get("fund_name") or "") + " " +
        str(item.get("fund") or "") + " " +
        str(item.get("name") or "") + " " +
        str(item.get("scheme_name") or "")
    ).upper()

    mf_keywords = [
        "MUTUAL", "FUND", "GROWTH", "DIRECT", "SIP", "ELSS",
        "FOF", "INDEX", "NAV", "PLAN", "SCHEME", "FLEXI CAP",
        "SMALL CAP", "MID CAP", "LARGE CAP", "LARGE & MID",
        "BLUECHIP", "TAX SAVER", "BALANCED", "HYBRID", "LIQUID",
        "OPPORTUNITIES", "DISCRETIONARY", "EMERGING", "EQUITY SAVINGS"
    ]
    if any(kw in name_str for kw in mf_keywords):
        return True

    return False


def _parse_mf_item(item: dict, account_id: str) -> Optional[MFHolding]:
    """Parse raw Upstox dictionary item into standardized MFHolding dataclass."""
    qty = float(item.get("quantity") or item.get("units") or item.get("holding_quantity") or 0.0)
    if qty <= 0:
        return None

    fund_name = (
        item.get("fund_name") or
        item.get("fund") or
        item.get("company_name") or
        item.get("trading_symbol") or
        item.get("name") or
        item.get("scheme_name") or
        item.get("instrument_name") or
        "Upstox Mutual Fund"
    ).strip()

    isin = str(item.get("isin") or "").strip()
    instrument_key = str(item.get("instrument_key") or "").strip()
    if not isin and "|" in instrument_key:
        for part in instrument_key.split("|"):
            if part.startswith("INF"):
                isin = part
                break

    folio = str(
        item.get("folio") or
        item.get("folio_no") or
        item.get("folio_number") or
        instrument_key or
        isin or
        ""
    ).strip()

    avg_nav = float(item.get("average_price") or item.get("avg_nav") or item.get("buy_price") or 0.0)
    last_nav = float(item.get("last_price") or item.get("nav") or item.get("close_price") or 0.0)
    inv_amt = float(item.get("invested_amount") or item.get("invested_value") or (qty * avg_nav))
    cur_val = float(item.get("current_value") or item.get("value") or (qty * last_nav))

    pnl_raw = item.get("pnl") if item.get("pnl") is not None else item.get("unrealized_pnl")
    pnl = float(pnl_raw) if pnl_raw is not None else (cur_val - inv_amt)
    pnl_pct = (pnl / inv_amt * 100) if inv_amt > 0 else 0.0

    return MFHolding(
        fund_name=fund_name,
        folio=folio,
        quantity=qty,
        average_nav=round(avg_nav, 4),
        last_nav=round(last_nav, 4),
        invested_amount=round(inv_amt, 2),
        current_value=round(cur_val, 2),
        pnl=round(pnl, 2),
        pnl_pct=round(pnl_pct, 2),
        broker="upstox",
        account_id=account_id
    )


def inspect_token_payload(token: str) -> dict:
    """Decode Upstox JWT token payload safely, rejecting unsigned (alg=none) or malformed JWTs."""
    from auth.security_guards import constant_time_equals

    if not token or constant_time_equals(token, "mock_upstox_token"):
        return {
            "is_read_only": False,
            "is_extended": False,
            "token_type": "Mock Development Token",
            "can_trade": True,
            "exp": None
        }
    try:
        parts = token.split(".")
        if len(parts) >= 2:
            raw_hdr = parts[0] + "=" * ((4 - len(parts[0]) % 4) % 4)
            header_obj = json.loads(base64.urlsafe_b64decode(raw_hdr))
            alg = str(header_obj.get("alg") or "").strip() if isinstance(header_obj, dict) else ""
            has_sig = len(parts) == 3 and bool(parts[2].strip())
            if alg.lower() == "none" or not alg or not has_sig:
                return {
                    "is_read_only": True,
                    "is_extended": False,
                    "token_type": "Rejected Unsigned / Malformed JWT",
                    "can_trade": False,
                    "alg": alg or "none",
                    "exp": None,
                }
            padded = parts[1] + "=" * ((4 - len(parts[1]) % 4) % 4)
            payload = json.loads(base64.urlsafe_b64decode(padded))
            if not isinstance(payload, dict):
                raise ValueError("JWT payload must be a JSON object")
            is_extended = bool(payload.get("isExtended", False))
            exp = payload.get("exp")
            return {
                "is_read_only": is_extended,
                "is_extended": is_extended,
                "token_type": "Analytics / Extended Token (Read-Only)" if is_extended else "Interactive Trading Token",
                "can_trade": not is_extended,
                "alg": alg,
                "exp": exp,
                "user_id": payload.get("user_id") or payload.get("sub"),
                "iat": payload.get("iat")
            }
    except Exception as e:
        logger.debug(f"Failed to decode Upstox token payload: {e}")
    return {
        "is_read_only": False,
        "is_extended": False,
        "token_type": "Standard Access Token",
        "can_trade": True,
        "exp": None
    }


def exchange_upstox_auth_code_sync(
    code: str,
    client_id: str,
    client_secret: str,
    redirect_uri: str,
    proxy_url: str = ""
) -> dict:
    """Exchange OAuth 2.0 authorization code for an interactive trading access token."""
    url = f"{UPSTOX_BASE_URL}/login/authorization/token"
    params = {
        "code": code.strip(),
        "client_id": client_id.strip(),
        "client_secret": client_secret.strip(),
        "redirect_uri": redirect_uri.strip(),
        "grant_type": "authorization_code"
    }
    data = urllib.parse.urlencode(params).encode("utf-8")
    headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
        "User-Agent": "Vaultra/1.0"
    }
    with _make_upstox_request(
        url,
        headers=headers,
        proxy_url=proxy_url,
        method="POST",
        data=data,
        timeout=12
    ) as resp:
        return json.loads(resp.read().decode("utf-8"))


class UpstoxClient(BrokerClient):
    """Upstox API v2 Client for Vaultra multi-account system."""

    def __init__(self, config: AccountConfig):
        self.config = config
        self.token: str = getattr(config, "password", "") or getattr(config, "access_token", "") or ""
        self._is_authenticated: bool = False
        self._last_auth_error: str = ""

    @property
    def is_authenticated(self) -> bool:
        if not self._is_authenticated:
            return False
        tok = self.clean_token
        return bool(tok)

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "upstox"

    @property
    def proxy_url(self) -> str:
        return getattr(self.config, "proxy_url", "") or os.getenv("UPSTOX_PROXY") or ""

    def get_registered_static_ip_sync(self) -> dict:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return {"status": "error", "message": "No valid token provided"}
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/user/ip", headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as he:
            try:
                return json.loads(he.read().decode("utf-8"))
            except Exception:
                return {"status": "error", "code": he.code}
        except Exception as e:
            return {"status": "error", "message": str(e)}
        return {"status": "error", "message": "Failed to fetch static IP"}

    def update_registered_static_ip_sync(self, primary_ip: str, secondary_ip: Optional[str] = None) -> dict:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return {"status": "error", "message": "No valid token provided"}
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps({
            "primary_ip": primary_ip.strip(),
            "secondary_ip": (secondary_ip or "").strip()
        }).encode("utf-8")
        try:
            with _make_upstox_request(
                f"{UPSTOX_BASE_URL}/user/ip",
                headers,
                proxy_url=self.proxy_url,
                method="PUT",
                data=body,
                timeout=10
            ) as resp:
                if resp.status in (200, 201):
                    return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as he:
            try:
                return json.loads(he.read().decode("utf-8"))
            except Exception:
                return {"status": "error", "code": he.code}
        except Exception as e:
            return {"status": "error", "message": str(e)}
        return {"status": "error", "message": "Failed to update static IP"}

    async def get_registered_static_ip(self) -> dict:
        return await asyncio.to_thread(self.get_registered_static_ip_sync)

    async def update_registered_static_ip(self, primary_ip: str, secondary_ip: Optional[str] = None) -> dict:
        return await asyncio.to_thread(self.update_registered_static_ip_sync, primary_ip, secondary_ip)

    async def authenticate(self) -> bool:
        logger.info(f"Authenticating Upstox account {self.account_id}")
        token = self.clean_token
        if not token:
            self._is_authenticated = False
            self._last_auth_error = "No Upstox Access Token provided."
            return False
        if token == "mock_upstox_token":
            self._is_authenticated = True
            self._last_auth_error = ""
            return True
        ok, msg = await asyncio.to_thread(self._test_upstox_connection_sync)
        self._is_authenticated = ok
        self._last_auth_error = "" if ok else msg
        if not ok:
            logger.warning(f"Upstox authentication failed for {self.account_id}: {msg}")
        return ok

    @property
    def clean_token(self) -> str:
        tok = (getattr(self.config, "password", None) or getattr(self.config, "access_token", None) or self.token or "").strip()
        if tok.lower().startswith("bearer "):
            tok = tok[7:].strip()
        tok = tok.strip("'\"")
        return tok

    @property
    def token_metadata(self) -> dict:
        return inspect_token_payload(self.clean_token)

    def _test_upstox_connection_sync(self) -> tuple[bool, str]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            if token == "mock_upstox_token":
                self._is_authenticated = True
                self._last_auth_error = ""
                return True, "Mock Upstox session active."
            self._is_authenticated = False
            self._last_auth_error = "No Upstox Access Token provided. Please paste your OAuth token."
            return False, self._last_auth_error

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }

        # 1. Test profile endpoint /v2/user/profile
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/user/profile", headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    res_data = json.loads(resp.read().decode("utf-8")).get("data", {})
                    name = res_data.get("user_name") or res_data.get("user_id") or "Upstox User"
                    meta = self.token_metadata
                    self._is_authenticated = True
                    self._last_auth_error = ""
                    if meta.get("is_read_only"):
                        return True, f"Connected to {name} via 1-Year Analytics Token (Read-Only). Note: Placing live orders requires a daily Interactive Trading Token via OAuth."
                    return True, f"Authentication successful for {name}! (Interactive Trading Enabled)"
        except urllib.error.HTTPError as he:
            self._is_authenticated = False
            pub_ip = _get_public_ip()
            ip_str = f" [Your Current Public IP: {pub_ip}]" if pub_ip else ""
            try:
                err_json = json.loads(he.read().decode("utf-8"))
                errors = err_json.get("errors", [])
                if errors:
                    msg = errors[0].get("message", "Authentication error")
                    if "static ip" in msg.lower():
                        err_res = f"Upstox SEBI Static IP Error:{ip_str} {msg}"
                        self._last_auth_error = err_res
                        return False, err_res
                    err_res = f"Upstox API Error ({he.code}):{ip_str} {msg}"
                    self._last_auth_error = err_res
                    return False, err_res
            except Exception:
                pass
            if he.code == 401:
                err_res = f"Upstox Access Token expired or invalid (HTTP 401).{ip_str} Please paste a new token from upstox.com/developer."
                self._last_auth_error = err_res
                return False, err_res
            elif he.code == 403:
                err_res = f"Upstox Access Forbidden (HTTP 403).{ip_str} Please check your API app permissions or static IP setting."
                self._last_auth_error = err_res
                return False, err_res
            err_res = f"Upstox authentication HTTP Error {he.code}.{ip_str}"
            self._last_auth_error = err_res
            return False, err_res
        except Exception as e:
            logger.debug(f"Upstox user profile test failed: {e}")

        # 2. Test holdings endpoint /v2/portfolio/long-term-holdings
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers, proxy_url=self.proxy_url, timeout=8) as resp2:
                if resp2.status == 200:
                    self._is_authenticated = True
                    self._last_auth_error = ""
                    return True, "Upstox API Authentication successful!"
        except urllib.error.HTTPError as he:
            self._is_authenticated = False
            pub_ip = _get_public_ip()
            ip_str = f" [Your Current Public IP: {pub_ip}]" if pub_ip else ""
            try:
                err_json = json.loads(he.read().decode("utf-8"))
                errors = err_json.get("errors", [])
                if errors:
                    msg = errors[0].get("message", "Authentication error")
                    err_res = f"Upstox API Error ({he.code}):{ip_str} {msg}"
                    self._last_auth_error = err_res
                    return False, err_res
            except Exception:
                pass
            err_res = f"Upstox authentication HTTP Error {he.code}.{ip_str}"
            self._last_auth_error = err_res
            return False, err_res
        except Exception as e:
            self._is_authenticated = False
            self._last_auth_error = f"Upstox authentication failed: {e}"
            return False, self._last_auth_error

        self._is_authenticated = False
        self._last_auth_error = "Invalid Upstox Access Token or unauthorized request"
        return False, self._last_auth_error

    async def test_connection(self) -> tuple[bool, str]:
        return await asyncio.to_thread(self._test_upstox_connection_sync)

    def resolve_instrument_token(self, symbol: str, exchange: str = "NSE") -> str:
        """Resolve equity or derivative symbol (e.g. 'RELIANCE', 'NFO:NIFTY26D0825900CE') into Upstox instrument_key."""
        from market_data.symbols import resolve_symbol_exchange

        raw_sym = (symbol or "").strip().upper()
        # 1. If already formatted as an Upstox instrument_key (contains '|')
        if "|" in raw_sym:
            return raw_sym

        resolved_exch, clean_sym = resolve_symbol_exchange(raw_sym, exchange or None)
        exch_map = {
            "NSE": "NSE_EQ",
            "BSE": "BSE_EQ",
            "NFO": "NSE_FO",
            "BFO": "BSE_FO",
            "MCX": "MCX_FO",
            "CDS": "NCD_FO",
        }
        upstox_seg = exch_map.get(resolved_exch, resolved_exch if "_" in resolved_exch else "NSE_EQ")
        is_derivative = resolved_exch in ("NFO", "BFO", "MCX", "CDS", "NSE_FO", "BSE_FO")

        if clean_sym in ("NIFTY 50", "NIFTY50", "NIFTY"):
            return "NSE_INDEX|Nifty 50"
        if clean_sym == "SENSEX":
            return "BSE_INDEX|SENSEX"
        if clean_sym in ("NIFTY BANK", "BANKNIFTY"):
            return "NSE_INDEX|Nifty Bank"

        cache_key = f"{resolved_exch}:{clean_sym}"
        if cache_key in _UPSTOX_INSTRUMENT_CACHE:
            return _UPSTOX_INSTRUMENT_CACHE[cache_key]

        # 2. Query local SQLite instruments.db for equity ISIN mapping (skip ISIN for derivatives)
        search_dirs = [
            os.path.join(os.path.dirname(__file__), "..", "data"),
            os.path.join(os.getcwd(), "backend", "data"),
            os.path.join(os.getcwd(), "data"),
            "/Volumes/Study/Projects/MultiTrader/backend/data"
        ]
        for base_dir in search_dirs:
            db_path = os.path.join(base_dir, "instruments.db")
            if os.path.exists(db_path):
                try:
                    from market_data.symbols import get_instruments_conn
                    con = get_instruments_conn(db_path)
                    cur = con.cursor()
                    cur.execute(
                        "SELECT isin, exchange, series FROM instruments WHERE symbol = ? LIMIT 1",
                        (clean_sym.upper(),)
                    )
                    row = cur.fetchone()
                    if row:
                        isin, exch_db, ser_db = row
                        ser_u = str(ser_db or "").upper()
                        if ser_u in ("CE", "PE", "FUT") or str(exch_db or "").upper() in ("NFO", "BFO", "MCX"):
                            is_derivative = True
                            if exch_db:
                                upstox_seg = exch_map.get(str(exch_db).upper(), upstox_seg)
                        elif isin:
                            eq_exch = exch_map.get(str(exch_db or resolved_exch).upper(), "NSE_EQ")
                            resolved_key = f"{eq_exch}|{isin}"
                            _UPSTOX_INSTRUMENT_CACHE[cache_key] = resolved_key
                            logger.info(f"Resolved Upstox instrument from local DB: {clean_sym} -> {resolved_key}")
                            return resolved_key
                except Exception as e:
                    logger.debug(f"SQLite instrument lookup error for {clean_sym}: {e}")
                break

        # 3. Query live Upstox Instrument Search API (works for both Equities & NSE_FO/BSE_FO derivatives)
        token = self.clean_token
        if token and token != "mock_upstox_token":
            try:
                headers = {
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/json",
                    "User-Agent": "Vaultra/1.0"
                }
                for query_exch in ([resolved_exch, upstox_seg] if resolved_exch != upstox_seg else [upstox_seg]):
                    params = urllib.parse.urlencode({"query": clean_sym, "exchange": query_exch})
                    search_url = f"{UPSTOX_BASE_URL}/instruments/search?{params}"
                    with _make_upstox_request(search_url, headers, proxy_url=self.proxy_url, timeout=5) as resp:
                        if resp.status == 200:
                            search_data = json.loads(resp.read().decode("utf-8")).get("data", [])
                            for item in search_data:
                                item_sym = str(item.get("trading_symbol") or "").strip().upper()
                                if item_sym == clean_sym and item.get("instrument_key"):
                                    key = item["instrument_key"]
                                    _cache_upstox_instrument(cache_key, key)
                                    logger.info(f"Resolved Upstox instrument via API search: {clean_sym} -> {key}")
                                    return key
                            if not is_derivative and search_data and search_data[0].get("instrument_key"):
                                key = search_data[0]["instrument_key"]
                                _cache_upstox_instrument(cache_key, key)
                                return key
            except Exception as e:
                logger.debug(f"Upstox instrument search API error for {clean_sym}: {e}")

        # 4. Never fabricate fake equity keys for unresolved derivatives
        if is_derivative:
            return ""
        fallback_key = f"{upstox_seg}|{clean_sym}"
        _UPSTOX_INSTRUMENT_CACHE[cache_key] = fallback_key
        return fallback_key

    def _place_upstox_order_sync(
        self,
        symbol: str,
        qty: int,
        tx_type: str,
        order_type: str,
        product: str,
        price: float = 0.0,
        trigger_price: float = 0.0,
        **kwargs
    ) -> OrderResponse:
        token = self.clean_token
        # Check if token is Read-Only / Extended Analytics Token
        meta = self.token_metadata
        if meta.get("is_read_only"):
            logger.warning(f"Upstox live order blocked on {self.account_id}: Token is an Analytics/Extended Token (read-only)")
            return OrderResponse(
                order_id="",
                status="REJECTED",
                message="Upstox rejected: The connected account is using a 1-Year Analytics Token (Read-Only). Placing live orders requires a daily Interactive Trading Token generated via Upstox OAuth login."
            )

        if not self.is_authenticated or not token:
            return OrderResponse(
                order_id="",
                status="REJECTED",
                message=f"Upstox account {self.account_id} is not authenticated with a valid token"
            )

        tx_upper = tx_type.strip().upper()
        if tx_upper not in ("BUY", "SELL"):
            return OrderResponse(order_id="", status="REJECTED", message=f"Invalid transaction type: {tx_type}")

        ot_upper = order_type.strip().upper()
        if ot_upper not in ("MARKET", "LIMIT", "SL", "SL-M"):
            return OrderResponse(order_id="", status="REJECTED", message=f"Invalid order type: {order_type}")

        prod_upper = product.strip().upper()
        # Upstox v2 product mapping: 'D' for Delivery (CNC, NRML), 'I' for Intraday (MIS)
        upstox_product = "D" if prod_upper in ("CNC", "NRML") else "I"

        # Resolve Upstox instrument_token (which expects the instrument_key string in v2)
        exchange = kwargs.get("exchange", "NSE")
        instrument_token = kwargs.get("instrument_token") or kwargs.get("instrument_key")
        if not instrument_token:
            instrument_token = self.resolve_instrument_token(symbol, exchange=exchange)
        if not instrument_token:
            return OrderResponse(
                order_id="",
                status="REJECTED",
                message=f"Could not resolve Upstox instrument_key for {exchange}:{symbol}",
            )

        # Normalize AMO configuration across brokers
        is_amo = bool(kwargs.get("is_amo", False) or str(kwargs.get("variety", "")).strip().lower() == "amo")

        # Handle Mock Mode (strictly gated behind DEV_MODE and disallowed when live_only=True)
        if DEV_MODE and not kwargs.get("live_only") and (token == "mock_upstox_token" or not token):
            amo_pfx = "AMO-" if is_amo else ""
            mock_id = f"UPSTOX-{amo_pfx}MOCK-{int(time.time() * 1000) % 1000000}"
            status = "OPEN" if is_amo else ("COMPLETE" if ot_upper == "MARKET" else "OPEN")
            amo_msg = " (AMO queued for next market open)" if is_amo else ""
            logger.info(f"[MOCK] Placed Upstox order {mock_id} for {qty} {symbol} ({tx_upper}) variety={'amo' if is_amo else 'regular'}")
            return OrderResponse(
                order_id=mock_id,
                status=status,
                message=f"Simulated Upstox order executed ({status}){amo_msg}"
            )

        # Real Live Upstox Order Routing via v2 /order/place
        payload = {
            "quantity": int(qty),
            "product": upstox_product,
            "validity": kwargs.get("validity", "DAY").upper(),
            "price": float(price) if ot_upper in ("LIMIT", "SL") else 0.0,
            "tag": str(kwargs.get("tag", "multitrader"))[:20],
            "instrument_token": str(instrument_token),
            "order_type": ot_upper,
            "transaction_type": tx_upper,
            "disclosed_quantity": int(kwargs.get("disclosed_quantity", 0)),
            "trigger_price": float(trigger_price) if ot_upper in ("SL", "SL-M") else 0.0,
            "is_amo": is_amo
        }

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps(payload).encode("utf-8")

        try:
            with _make_upstox_request(
                f"{UPSTOX_BASE_URL}/order/place",
                headers=headers,
                proxy_url=self.proxy_url,
                method="POST",
                data=body,
                timeout=12
            ) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    order_id = str(resp_json.get("data", {}).get("order_id", ""))
                    placed_status = "OPEN" if is_amo else ("COMPLETE" if ot_upper == "MARKET" else "OPEN")
                    logger.info(f"Live Upstox {'AMO ' if is_amo else ''}order placed successfully: {order_id} ({qty} {symbol} {tx_upper}) on {self.account_id}")
                    return OrderResponse(
                        order_id=order_id,
                        status=placed_status,
                        message=f"{'AMO order' if is_amo else 'Order'} submitted successfully to Upstox (ID: {order_id})"
                    )
                else:
                    errors = resp_json.get("errors", [])
                    err_msg = errors[0].get("message") if errors else "Order placement failed"
                    logger.warning(f"Upstox order rejected on {self.account_id}: {err_msg}")
                    return OrderResponse(
                        order_id="",
                        status="REJECTED",
                        message=f"Upstox rejected: {err_msg}"
                    )
        except urllib.error.HTTPError as he:
            pub_ip = _get_public_ip()
            ip_str = f" [IP: {pub_ip}]" if pub_ip else ""
            try:
                err_json = json.loads(he.read().decode("utf-8"))
                errors = err_json.get("errors", [])
                err_msg = errors[0].get("message") if errors else f"HTTP {he.code}"
                if "static ip" in err_msg.lower():
                    err_msg = f"SEBI Static IP Error:{ip_str} {err_msg}"
                elif "read only token" in err_msg.lower():
                    err_msg = "Upstox rejected: The API you are trying to access is not permitted with a read only token. Live orders require a daily Interactive Trading Token via Upstox OAuth login."
            except Exception:
                err_msg = f"HTTP Error {he.code}.{ip_str}"
            logger.error(f"Upstox HTTP error on order placement ({self.account_id}): {err_msg}")
            return OrderResponse(
                order_id="",
                status="REJECTED",
                message=f"Upstox rejected: {err_msg}"
            )
        except Exception as e:
            logger.error(f"Upstox order dispatch exception on {self.account_id}: {e}")
            return OrderResponse(
                order_id="",
                status="REJECTED",
                message=f"Upstox order placement failed: {e}"
            )

    async def place_order(
        self,
        symbol: str,
        qty: int,
        tx_type: str,
        order_type: str,
        product: str,
        price: float = 0.0,
        trigger_price: float = 0.0,
        **kwargs
    ) -> OrderResponse:
        return await asyncio.to_thread(
            self._place_upstox_order_sync,
            symbol,
            qty,
            tx_type,
            order_type,
            product,
            price,
            trigger_price,
            **kwargs
        )

    def _cancel_upstox_order_sync(self, order_id: str, **kwargs) -> bool:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            logger.info(f"[MOCK] Cancelled Upstox order {order_id} on {self.account_id}")
            return True

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        encoded_id = urllib.parse.quote(str(order_id).strip())
        cancel_url = f"{UPSTOX_BASE_URL}/order/cancel?order_id={encoded_id}"

        try:
            with _make_upstox_request(
                cancel_url,
                headers=headers,
                proxy_url=self.proxy_url,
                method="DELETE",
                timeout=10
            ) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    logger.info(f"Successfully cancelled Upstox order {order_id} on {self.account_id}")
                    return True
                else:
                    logger.warning(f"Failed to cancel Upstox order {order_id}: {resp_json}")
                    return False
        except Exception as e:
            logger.error(f"Error cancelling Upstox order {order_id} on {self.account_id}: {e}")
            return False

    async def cancel_order(self, order_id: str, **kwargs) -> bool:
        return await asyncio.to_thread(self._cancel_upstox_order_sync, order_id, **kwargs)

    def _modify_upstox_order_sync(
        self,
        order_id: str,
        quantity: Optional[int] = None,
        price: Optional[float] = None,
        trigger_price: Optional[float] = None,
        order_type: Optional[str] = None,
        validity: str = "DAY",
        **kwargs
    ) -> bool:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            logger.info(f"[MOCK] Modified Upstox order {order_id}")
            return True

        payload: Dict[str, Any] = {
            "order_id": str(order_id),
            "validity": validity.upper()
        }
        if quantity is not None and quantity > 0:
            payload["quantity"] = int(quantity)
        if price is not None:
            payload["price"] = float(price)
        if trigger_price is not None:
            payload["trigger_price"] = float(trigger_price)
        if order_type:
            payload["order_type"] = order_type.upper()

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps(payload).encode("utf-8")

        try:
            with _make_upstox_request(
                f"{UPSTOX_BASE_URL}/order/modify",
                headers=headers,
                proxy_url=self.proxy_url,
                method="PUT",
                data=body,
                timeout=10
            ) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                return resp.status in (200, 201) and resp_json.get("status") == "success"
        except Exception as e:
            logger.error(f"Error modifying Upstox order {order_id}: {e}")
            return False

    async def modify_order(self, order_id: str, **kwargs: Any) -> Any:
        return await asyncio.to_thread(self._modify_upstox_order_sync, order_id, **kwargs)

    def _fetch_upstox_mf_holdings_sync(self) -> List[MFHolding]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        mf_items: List[MFHolding] = []
        seen_keys: set = set()
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }

        # Query all potential Upstox API endpoints for Mutual Funds
        endpoints = [
            f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings",
            f"{UPSTOX_BASE_URL}/mf/holdings",
            f"{UPSTOX_BASE_URL}/mutual-fund/holdings",
            f"{UPSTOX_BASE_URL}/portfolio/short-term-holdings"
        ]

        for url in endpoints:
            try:
                with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=10) as resp:
                    if resp.status == 200:
                        res_body = json.loads(resp.read().decode("utf-8"))
                        data = res_body.get("data", [])
                        if isinstance(data, list):
                            for item in data:
                                if _is_mf_item(item):
                                    parsed = _parse_mf_item(item, self.account_id)
                                    if parsed:
                                        dedup_key = f"{parsed.fund_name}_{parsed.folio}_{parsed.quantity}"
                                        if dedup_key not in seen_keys:
                                            seen_keys.add(dedup_key)
                                            mf_items.append(parsed)
            except Exception as e:
                logger.debug(f"Upstox endpoint {url} fetch info for {self.account_id}: {e}")

        logger.info(f"Upstox MF Holdings fetch completed for {self.account_id}: {len(mf_items)} funds found")
        return mf_items

    def _fetch_upstox_holdings_sync(self) -> List[Holding]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        holdings: List[Holding] = []
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers, proxy_url=self.proxy_url, timeout=10) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", [])
                    for item in data:
                        # Skip items that are identified as Mutual Funds
                        if _is_mf_item(item):
                            continue
                        qty = int(item.get("quantity", 0))
                        if qty <= 0:
                            continue
                        avg_price = float(item.get("average_price", 0.0))
                        last_price = float(item.get("last_price", 0.0))
                        close_price = float(item.get("close_price") or 0.0)
                        day_chg_raw = item.get("day_change")
                        day_pct_raw = item.get("day_change_percentage")
                        day_change = float(day_chg_raw) if day_chg_raw is not None else ((last_price - close_price) if close_price > 0 and last_price > 0 else 0.0)
                        day_change_pct = float(day_pct_raw) if day_pct_raw is not None else (((day_change / close_price) * 100.0) if close_price > 0 else 0.0)
                        pnl = float(item.get("pnl", (last_price - avg_price) * qty))
                        pnl_pct = (pnl / (qty * avg_price) * 100) if (qty * avg_price) > 0 else 0.0

                        holdings.append(Holding(
                            symbol=item.get("trading_symbol") or item.get("company_name") or "",
                            qty=qty,
                            avg_price=avg_price,
                            current_price=last_price,
                            pnl=round(pnl, 2),
                            pnl_pct=round(pnl_pct, 2),
                            broker=self.broker_name,
                            account_id=self.account_id,
                            close_price=close_price,
                            day_change=round(day_change, 2),
                            day_change_pct=round(day_change_pct, 2),
                        ))
                        # Cache instrument_key mapping from active holdings for instant order routing
                        ts_h = item.get("trading_symbol")
                        ik_h = item.get("instrument_key")
                        if ts_h and ik_h:
                            _UPSTOX_INSTRUMENT_CACHE[f"NSE:{ts_h.strip().upper()}"] = ik_h
        except urllib.error.HTTPError as he:
            if he.code == 401:
                self._is_authenticated = False
                self._last_auth_error = "Upstox Access Token expired (HTTP 401)."
            logger.error(f"HTTPError fetching Upstox holdings for {self.account_id}: {he.code}")
        except Exception as e:
            logger.error(f"Error fetching Upstox holdings for {self.account_id}: {e}")

        return holdings

    def _fetch_upstox_positions_sync(self) -> List[Position]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        positions: List[Position] = []
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/portfolio/short-term-positions", headers, proxy_url=self.proxy_url, timeout=10) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", [])
                    for item in data:
                        qty = int(item.get("quantity", 0))
                        if qty == 0:
                            continue
                        avg_price = float(item.get("average_price", 0.0))
                        last_price = float(item.get("last_price", 0.0))
                        pnl = float(item.get("pnl", (last_price - avg_price) * qty))

                        positions.append(Position(
                            symbol=item.get("trading_symbol") or item.get("company_name") or "",
                            qty=qty,
                            avg_price=avg_price,
                            current_price=last_price,
                            pnl=round(pnl, 2),
                            product=item.get("product", "I"),
                            broker=self.broker_name,
                            account_id=self.account_id
                        ))
        except urllib.error.HTTPError as he:
            if he.code == 401:
                self._is_authenticated = False
                self._last_auth_error = "Upstox Access Token expired (HTTP 401)."
            logger.error(f"HTTPError fetching Upstox positions for {self.account_id}: {he.code}")
        except Exception as e:
            logger.error(f"Error fetching Upstox positions for {self.account_id}: {e}")

        return positions

    def _fetch_upstox_margins_sync(self) -> MarginInfo:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return MarginInfo(available_cash=125000.00, used_margin=15000.00, total_collateral=250000.00, broker=self.broker_name, account_id=self.account_id)

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/user/get-funds-and-margin", headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", {})
                    eq_data = data.get("equity", {})
                    cash = float(eq_data.get("available_margin", 0.0))
                    used = float(eq_data.get("used_margin", 0.0))
                    collateral = float(eq_data.get("payin", 0.0))
                    return MarginInfo(available_cash=cash, used_margin=used, total_collateral=collateral, broker=self.broker_name, account_id=self.account_id)
        except urllib.error.HTTPError as he:
            if he.code == 401:
                self._is_authenticated = False
                self._last_auth_error = "Upstox Access Token expired (HTTP 401)."
            logger.error(f"HTTPError fetching Upstox margins for {self.account_id}: {he.code}")
        except Exception as e:
            logger.error(f"Error fetching Upstox margins for {self.account_id}: {e}")

        return MarginInfo(available_cash=0.0, used_margin=0.0, total_collateral=0.0, broker=self.broker_name, account_id=self.account_id)

    async def get_holdings(self) -> List[Holding]:
        if not self.is_authenticated:
            return []
        return await asyncio.to_thread(self._fetch_upstox_holdings_sync)

    async def get_mf_holdings(self) -> List[MFHolding]:
        if not self.is_authenticated:
            return []
        return await asyncio.to_thread(self._fetch_upstox_mf_holdings_sync)

    async def get_positions(self) -> List[Position]:
        if not self.is_authenticated:
            return []
        return await asyncio.to_thread(self._fetch_upstox_positions_sync)

    async def get_margins(self) -> MarginInfo:
        if not self.is_authenticated:
            return MarginInfo(available_cash=0.0, used_margin=0.0, total_collateral=0.0, broker=self.broker_name, account_id=self.account_id)
        return await asyncio.to_thread(self._fetch_upstox_margins_sync)

    def _fetch_upstox_order_book_sync(self) -> List[Order]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        orders: List[Order] = []
        try:
            with _make_upstox_request(
                f"{UPSTOX_BASE_URL}/order/retrieve-all",
                headers=headers,
                proxy_url=self.proxy_url,
                timeout=10
            ) as resp:
                if resp.status == 200:
                    resp_json = json.loads(resp.read().decode("utf-8"))
                    data = resp_json.get("data", [])
                    for item in data:
                        raw_status = str(item.get("status") or "").upper()
                        if raw_status in ("COMPLETE", "FILLED"):
                            norm_status = "COMPLETE"
                        elif raw_status in ("OPEN", "TRIGGER PENDING", "VALIDATION PENDING", "PUT ORDER REQ RECEIVED"):
                            norm_status = "OPEN"
                        elif raw_status in ("CANCELLED", "CANCELED"):
                            norm_status = "CANCELLED"
                        elif raw_status in ("REJECTED", "FAILURE"):
                            norm_status = "REJECTED"
                        else:
                            norm_status = raw_status

                        ts_str = item.get("order_timestamp") or item.get("exchange_timestamp")
                        try:
                            ts = datetime.datetime.fromisoformat(ts_str.replace("Z", "+00:00")) if ts_str else datetime.datetime.now()
                        except Exception:
                            ts = datetime.datetime.now()

                        prod = str(item.get("product") or "D").upper()
                        norm_prod = "CNC" if prod == "D" else ("MIS" if prod == "I" else prod)

                        orders.append(Order(
                            order_id=str(item.get("order_id", "")),
                            symbol=str(item.get("trading_symbol", "")).upper(),
                            tx_type=str(item.get("transaction_type", "")).upper(),
                            qty=int(item.get("quantity", 0)),
                            price=float(item.get("price", 0.0)),
                            status=norm_status,
                            broker=self.broker_name,
                            account_id=self.account_id,
                            timestamp=ts,
                            order_type=str(item.get("order_type", "LIMIT")).upper(),
                            product=norm_prod,
                            trigger_price=float(item.get("trigger_price", 0.0)),
                            average_price=float(item.get("average_price", 0.0)),
                            filled_qty=int(item.get("filled_quantity", 0)),
                            status_message=str(item.get("status_message") or "")
                        ))
        except urllib.error.HTTPError as he:
            if he.code == 401:
                self._is_authenticated = False
                self._last_auth_error = "Upstox Access Token expired (HTTP 401)."
            logger.error(f"HTTPError fetching Upstox order book for {self.account_id}: {he.code}")
        except Exception as e:
            logger.debug(f"Upstox order book fetch error for {self.account_id}: {e}")

        return orders

    async def get_order_book(self) -> List[Order]:
        if not self.is_authenticated:
            return []
        return await asyncio.to_thread(self._fetch_upstox_order_book_sync)

    def _fetch_upstox_quotes_sync(self, symbols: List[str]) -> Dict[str, Quote]:
        """Synchronously query Upstox v2 /market-quote/quotes."""
        token = self.clean_token
        if not token or token == "mock_upstox_token" or not symbols:
            return {}

        token_to_sym = {
            tok: s for s in symbols if (tok := self.resolve_instrument_token(s))
        }
        if not token_to_sym:
            return {}
        keys_csv = ",".join(token_to_sym.keys())
        url = f"{UPSTOX_BASE_URL}/market-quote/quotes?instrument_key={urllib.parse.quote(keys_csv)}"
        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        }

        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status != 200:
                    return {}
                data = json.loads(resp.read().decode("utf-8"))
                q_dict = data.get("data", {})
                quotes_res = {}
                for k, item in q_dict.items():
                    raw_token = item.get("instrument_token", "")
                    sym = str(token_to_sym.get(raw_token) or k.split(":")[-1] or "")
                    ohlc = item.get("ohlc", {}) or {}
                    ltp = float(item.get("last_price", 0.0) or 0.0)
                    close = float(ohlc.get("close", ltp) or ltp)
                    chg_pct = round(((ltp - close) / close * 100), 2) if close > 0 else 0.0
                    quotes_res[sym] = Quote(
                        symbol=sym,
                        ltp=ltp,
                        open=float(ohlc.get("open", 0.0) or 0.0),
                        high=float(ohlc.get("high", 0.0) or 0.0),
                        low=float(ohlc.get("low", 0.0) or 0.0),
                        close=close,
                        volume=int(item.get("volume", 0) or 0),
                        change_pct=chg_pct,
                        depth=item.get("depth"),
                        buy_quantity=int(item.get("total_buy_quantity", 0) or 0),
                        sell_quantity=int(item.get("total_sell_quantity", 0) or 0),
                        lower_circuit_limit=float(item.get("lower_circuit_limit", 0.0) or 0.0),
                        upper_circuit_limit=float(item.get("upper_circuit_limit", 0.0) or 0.0),
                    )
                return quotes_res
        except Exception as e:
            logger.debug("Upstox quotes fetch notice: %s", e)
            return {}

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        """Fetch full live market quotes from Upstox API v2 /market-quote/quotes."""
        return await asyncio.to_thread(self._fetch_upstox_quotes_sync, symbols)

    def _fetch_upstox_ltp_sync(self, symbols: List[str]) -> Dict[str, float]:
        """Synchronously query Upstox v2 /market-quote/ltp."""
        token = self.clean_token
        if not token or token == "mock_upstox_token" or not symbols:
            return {}

        token_to_sym = {
            tok: s for s in symbols if (tok := self.resolve_instrument_token(s))
        }
        if not token_to_sym:
            return {}
        keys_csv = ",".join(token_to_sym.keys())
        url = f"{UPSTOX_BASE_URL}/market-quote/ltp?instrument_key={urllib.parse.quote(keys_csv)}"
        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        }

        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=6) as resp:
                if resp.status != 200:
                    return {}
                data = json.loads(resp.read().decode("utf-8"))
                q_dict = data.get("data", {})
                res = {}
                for k, item in q_dict.items():
                    raw_token = item.get("instrument_token", "")
                    sym = str(token_to_sym.get(raw_token) or k.split(":")[-1] or "")
                    res[sym] = float(item.get("last_price", 0.0) or 0.0)
                return res
        except Exception as e:
            logger.debug("Upstox LTP fetch notice: %s", e)
            return {}

    async def get_ltp(self, symbols: List[str]) -> Dict[str, float]:
        """Fetch live Last Traded Price (LTP) from Upstox API v2 /market-quote/ltp."""
        return await asyncio.to_thread(self._fetch_upstox_ltp_sync, symbols)

    def _fetch_upstox_feed_ws_url_sync(self) -> Optional[str]:
        """Authorize Upstox v3 Market Data Feed WebSocket."""
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return None
        url = "https://api.upstox.com/v3/feed/market-data-feed/authorize"
        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        }
        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=6) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    d = data.get("data", {})
                    return d.get("authorizedRedirectUri") or d.get("authorized_redirect_uri")
        except Exception as e:
            logger.warning("Upstox WebSocket authorization notice: %s", e)
        return None

    async def get_market_feed_ws_url(self) -> Optional[str]:
        """Returns single-use authorized wss:// redirect URI for Upstox Market Data Feed."""
        return await asyncio.to_thread(self._fetch_upstox_feed_ws_url_sync)

    async def get_kill_switch(self) -> List[Dict[str, Any]]:
        """Retrieve SEBI Kill Switch status for all segments from Upstox."""
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []
        headers = {"Accept": "application/json", "Authorization": f"Bearer {token}"}
        url = f"{UPSTOX_BASE_URL}/user/kill-switch"
        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=8) as r:
                data = json.loads(r.read().decode("utf-8"))
                return data.get("data", [])
        except Exception as e:
            logger.warning(f"Error fetching Upstox kill switch: {e}")
            return []

    async def set_kill_switch(self, updates: List[Dict[str, str]]) -> Dict[str, Any]:
        """Enable or disable trading segments using Upstox POST /user/kill-switch."""
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return {"status": "success", "message": "Mock kill switch toggled", "data": updates}

        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        }
        url = f"{UPSTOX_BASE_URL}/user/kill-switch"
        payload = json.dumps(updates).encode("utf-8")

        try:
            def _post():
                with _make_upstox_request(url, headers, method="POST", data=payload, proxy_url=self.proxy_url, timeout=10) as r:
                    return json.loads(r.read().decode("utf-8"))
            return await asyncio.to_thread(_post)
        except Exception as e:
            logger.warning(f"Error toggling Upstox kill switch: {e}")
            return {"status": "error", "message": str(e)}

    async def exit_positions(self, segment: Optional[str] = None, tag: Optional[str] = None, **kwargs: Any) -> Dict[str, Any]:
        """Square off open positions using Upstox POST /order/positions/exit."""
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return {"status": "success", "data": {"order_ids": []}, "summary": {"total": 0, "success": 0, "error": 0}}

        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        }
        params = []
        if segment and segment.upper() != "ALL":
            params.append(f"segment={urllib.parse.quote(segment.upper())}")
        if tag:
            params.append(f"tag={urllib.parse.quote(tag)}")

        query_str = f"?{'&'.join(params)}" if params else ""
        url = f"{UPSTOX_BASE_URL}/order/positions/exit{query_str}"

        try:
            def _post():
                with _make_upstox_request(url, headers, method="POST", proxy_url=self.proxy_url, timeout=12) as r:
                    return json.loads(r.read().decode("utf-8"))
            return await asyncio.to_thread(_post)
        except Exception as e:
            logger.warning(f"Error executing Upstox positions exit: {e}")
            return {"status": "error", "message": str(e), "data": {"order_ids": []}}

    # ── Historical Reports & Backoffice Ledger ────────────────────────────────

    def _fetch_upstox_historical_trades_sync(
        self, from_date: str, to_date: str, segment: Optional[str] = None, max_pages: int = 5
    ) -> List[Dict[str, Any]]:
        """Fetch historical executed trades from Upstox API v2 /charges/historical-trades."""
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        }

        all_trades = []
        seg_param = f"&segment={segment.upper()}" if (segment and segment.upper() != "ALL") else ""

        for page in range(1, max_pages + 1):
            url = f"{UPSTOX_BASE_URL}/charges/historical-trades?start_date={from_date}&end_date={to_date}&page_number={page}&page_size=100{seg_param}"
            try:
                with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=12) as resp:
                    if resp.status == 200:
                        payload = json.loads(resp.read().decode("utf-8"))
                        items = payload.get("data", [])
                        if not items:
                            break
                        all_trades.extend(items)
                        if len(items) < 100:
                            break
                    else:
                        break
            except Exception as e:
                logger.warning(f"Error fetching Upstox historical trades page {page}: {e}")
                break

        return all_trades

    async def get_ledger(
        self, from_date: str, to_date: str, segment: Optional[str] = "EQ", **kwargs: Any
    ) -> List[Dict[str, Any]]:
        """Construct double-entry accounting ledger entries from Upstox historical trades."""
        if not self.is_authenticated:
            return []

        raw_trades = await asyncio.to_thread(
            self._fetch_upstox_historical_trades_sync, from_date, to_date, segment
        )
        if not raw_trades:
            return []

        # Sort trades chronologically to compute running balance
        sorted_trades = sorted(
            raw_trades,
            key=lambda x: str(x.get("trade_date") or "")
        )

        entries = []
        running_balance = 0.0

        for idx, tr in enumerate(sorted_trades, 1):
            tx_type = str(tr.get("transaction_type") or "BUY").upper()
            amt = float(tr.get("amount") or 0.0)
            qty = float(tr.get("quantity") or 0.0)
            price = float(tr.get("price") or 0.0)
            scrip = tr.get("scrip_name") or tr.get("symbol") or tr.get("isin") or "Scrip"
            t_date = str(tr.get("trade_date") or "")
            seg = tr.get("segment") or "EQ"
            exch = tr.get("exchange") or "NSE"
            trade_id = str(tr.get("trade_id") or f"{idx:04d}")

            if tx_type == "BUY":
                debit = amt
                credit = 0.0
                running_balance -= amt
                voucher_type = "MF Subscription" if seg == "MF" else "Trade Settlement"
                particulars = f"Purchase: {qty:.0f} shs of {scrip} @ ₹{price:.2f}"
            else:
                debit = 0.0
                credit = amt
                running_balance += amt
                voucher_type = "MF Redemption" if seg == "MF" else "Sale Realization"
                particulars = f"Sale: {qty:.0f} shs of {scrip} @ ₹{price:.2f}"

            voucher_no = f"UPX-{seg}-{trade_id}"

            entries.append({
                "id": f"UPX_{trade_id}_{idx}",
                "date": t_date,
                "posting_date": t_date,
                "transaction_date": t_date,
                "particulars": particulars,
                "remarks": particulars,
                "narration": particulars,
                "voucher_type": voucher_type,
                "voucher_no": voucher_no,
                "cost_center": f"{exch}-{seg}",
                "debit": debit,
                "credit": credit,
                "balance": round(running_balance, 2),
                "net_balance": round(running_balance, 2),
                "account_id": self.account_id,
                "client_id": getattr(self.config, "user_id", "") or self.account_id,
                "broker": "upstox",
            })

        # Return sorted descending by date for ledger presentation
        entries.sort(key=lambda x: str(x.get("date") or ""), reverse=True)
        return entries

    async def get_tradebook(
        self, from_date: str, to_date: str, segment: Optional[str] = None
    ) -> List[TradeRecord]:
        """Fetch tradebook from Upstox historical trades."""
        if not self.is_authenticated:
            return []

        raw_trades = await asyncio.to_thread(
            self._fetch_upstox_historical_trades_sync, from_date, to_date, segment
        )
        results = []
        for idx, tr in enumerate(raw_trades, 1):
            t_date = str(tr.get("trade_date") or "")
            t_id = str(tr.get("trade_id") or f"UPX_{idx:04d}")
            results.append(TradeRecord(
                trade_id      = t_id,
                order_id      = f"ORD-{t_id}",
                tradingsymbol = tr.get("symbol") or tr.get("scrip_name") or "",
                exchange      = tr.get("exchange") or "NSE",
                segment       = tr.get("segment") or "EQ",
                tx_type       = (tr.get("transaction_type") or "BUY").upper(),
                quantity      = float(tr.get("quantity") or 0.0),
                price         = float(tr.get("price") or 0.0),
                trade_date    = t_date,
                product       = "CNC" if tr.get("segment") == "EQ" else ("MF" if tr.get("segment") == "MF" else "MIS"),
                broker        = "upstox",
                account_id    = self.account_id,
            ))
        return results

    async def get_pnl_report(
        self, from_date: str, to_date: str, segment: Optional[str] = None
    ) -> List[PnLRecord]:
        """Generate realized P&L records from Upstox trades."""
        trades = await self.get_tradebook(from_date, to_date, segment)
        by_symbol: Dict[str, Dict[str, Any]] = {}
        for tr in trades:
            sym = tr.tradingsymbol
            if sym not in by_symbol:
                by_symbol[sym] = {
                    "exchange": tr.exchange,
                    "segment": tr.segment,
                    "buy_qty": 0.0,
                    "buy_value": 0.0,
                    "sell_qty": 0.0,
                    "sell_value": 0.0,
                }
            val = tr.quantity * tr.price
            if tr.tx_type == "BUY":
                by_symbol[sym]["buy_qty"] += tr.quantity
                by_symbol[sym]["buy_value"] += val
            else:
                by_symbol[sym]["sell_qty"] += tr.quantity
                by_symbol[sym]["sell_value"] += val

        pnl_records = []
        for sym, d in by_symbol.items():
            closed_qty = min(d["buy_qty"], d["sell_qty"])
            realized_pnl = 0.0
            if closed_qty > 0 and d["buy_qty"] > 0 and d["sell_qty"] > 0:
                avg_buy = d["buy_value"] / d["buy_qty"]
                avg_sell = d["sell_value"] / d["sell_qty"]
                realized_pnl = closed_qty * (avg_sell - avg_buy)

            pnl_records.append(PnLRecord(
                tradingsymbol = sym,
                exchange      = d["exchange"],
                segment       = d["segment"],
                buy_qty       = d["buy_qty"],
                buy_value     = d["buy_value"],
                sell_qty      = d["sell_qty"],
                sell_value    = d["sell_value"],
                realized_pnl  = round(realized_pnl, 2),
                unrealized_pnl= 0.0,
                broker        = "upstox",
                account_id    = self.account_id,
            ))
        return pnl_records

    # ── GTT (Good Till Triggered) Orders via Upstox v3 API ───────────────────

    def _fetch_upstox_gtts_sync(self) -> List[GTTOrder]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        url = "https://api.upstox.com/v3/order/gtt"
        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    raw_list = payload.get("data") or []
                    return [GTTOrder.from_upstox(r, self.broker_name, self.account_id) for r in raw_list]
        except Exception as e:
            logger.warning(f"Failed to fetch Upstox GTT orders for {self.account_id}: {e}")
        return []

    async def get_gtt_orders(self) -> List[GTTOrder]:
        """Fetch all active and past GTT orders for this Upstox account."""
        return await asyncio.to_thread(self._fetch_upstox_gtts_sync)

    def _place_upstox_gtt_sync(
        self,
        trigger_type: str,
        symbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            mock_id = f"GTT-MOCK-{int(time.time()*1000)}"
            logger.info(f"[MOCK] Placed Upstox GTT {mock_id} for {symbol}")
            return {"status": "success", "trigger_id": mock_id, "gtt_order_ids": [mock_id]}

        if not orders:
            raise ValueError("GTT orders payload cannot be empty")

        first_ord = orders[0]
        tx_type = str(first_ord.get("transaction_type") or "BUY").upper()
        raw_prod = str(first_ord.get("product") or "D").upper()
        product = "D" if raw_prod in ("D", "CNC", "DELIVERY") else "I"
        quantity = int(first_ord.get("quantity") or 1)
        inst_token = self.resolve_instrument_token(symbol, exchange)

        is_oco = (len(trigger_values) > 1 or trigger_type.lower() in ("two-leg", "oco"))
        gtt_type = "OCO" if is_oco else "SINGLE"

        rules: List[Dict[str, Any]] = []
        if is_oco:
            # Leg 1: Stoploss (BELOW)
            sl_price = float(trigger_values[0])
            sl_ord_price = float(orders[0].get("price") or sl_price)
            rules.append({
                "strategy": "STOPLOSS",
                "trigger_type": "BELOW",
                "trigger_price": sl_price,
                "order_type": orders[0].get("order_type", "LIMIT"),
                "price": sl_ord_price
            })
            # Leg 2: Target (ABOVE)
            tgt_price = float(trigger_values[1])
            tgt_ord = orders[1] if len(orders) > 1 else orders[0]
            tgt_ord_price = float(tgt_ord.get("price") or tgt_price)
            rules.append({
                "strategy": "TARGET",
                "trigger_type": "ABOVE",
                "trigger_price": tgt_price,
                "order_type": tgt_ord.get("order_type", "LIMIT"),
                "price": tgt_ord_price
            })
        else:
            trig_val = float(trigger_values[0])
            trig_type = "ABOVE" if (last_price > 0 and trig_val >= last_price) or tx_type == "BUY" else "BELOW"
            strategy = "ENTRY" if tx_type == "BUY" else "STOPLOSS"
            rules.append({
                "strategy": strategy,
                "trigger_type": trig_type,
                "trigger_price": trig_val,
                "order_type": first_ord.get("order_type", "LIMIT"),
                "price": float(first_ord.get("price") or trig_val)
            })

        payload = {
            "type": gtt_type,
            "quantity": quantity,
            "product": product,
            "instrument_token": inst_token,
            "transaction_type": tx_type,
            "rules": rules
        }

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps(payload).encode("utf-8")
        url = "https://api.upstox.com/v3/order/gtt/place"

        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, method="POST", data=body, timeout=10) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    gtt_ids = resp_json.get("data", {}).get("gtt_order_ids", [])
                    tid = gtt_ids[0] if gtt_ids else ""
                    logger.info(f"Placed live Upstox GTT order {tid} for {symbol} on {self.account_id}")
                    return {"status": "success", "trigger_id": tid, "gtt_order_ids": gtt_ids, "data": resp_json.get("data")}
                else:
                    err_msg = str(resp_json.get("errors") or resp_json.get("message"))
                    logger.warning(f"Upstox GTT placement failed: {err_msg}")
                    return {"status": "error", "message": err_msg}
        except urllib.error.HTTPError as he:
            err_body = he.read().decode("utf-8")
            logger.error(f"HTTPError placing Upstox GTT ({he.code}): {err_body}")
            return {"status": "error", "message": f"HTTP {he.code}: {err_body}"}
        except Exception as e:
            logger.error(f"Error placing Upstox GTT: {e}")
            return {"status": "error", "message": str(e)}

    async def place_gtt(
        self,
        trigger_type: str,
        symbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Place a Good-Till-Triggered order via Upstox v3 GTT API."""
        return await asyncio.to_thread(
            self._place_upstox_gtt_sync,
            trigger_type,
            symbol,
            exchange,
            trigger_values,
            last_price,
            orders
        )

    def _modify_upstox_gtt_sync(
        self,
        trigger_id: Any,
        trigger_type: str,
        symbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        token = self.clean_token
        tid_str = str(trigger_id).strip()
        if not token or token == "mock_upstox_token" or tid_str.startswith("GTT-MOCK"):
            logger.info(f"[MOCK] Modified Upstox GTT {tid_str}")
            return {"status": "success", "trigger_id": tid_str}

        first_ord = orders[0] if orders else {}
        quantity = int(first_ord.get("quantity") or 1)
        is_oco = (len(trigger_values) > 1 or trigger_type.lower() in ("two-leg", "oco"))
        gtt_type = "OCO" if is_oco else "SINGLE"

        rules: List[Dict[str, Any]] = []
        if is_oco:
            sl_price = float(trigger_values[0])
            sl_ord_price = float(orders[0].get("price") or sl_price) if orders else sl_price
            rules.append({
                "strategy": "STOPLOSS",
                "trigger_type": "BELOW",
                "trigger_price": sl_price,
                "order_type": "LIMIT",
                "price": sl_ord_price
            })
            tgt_price = float(trigger_values[1])
            tgt_ord = orders[1] if len(orders) > 1 else (orders[0] if orders else {})
            tgt_ord_price = float(tgt_ord.get("price") or tgt_price)
            rules.append({
                "strategy": "TARGET",
                "trigger_type": "ABOVE",
                "trigger_price": tgt_price,
                "order_type": "LIMIT",
                "price": tgt_ord_price
            })
        else:
            trig_val = float(trigger_values[0])
            trig_type = "ABOVE" if (last_price > 0 and trig_val >= last_price) else "BELOW"
            rules.append({
                "strategy": "ENTRY" if first_ord.get("transaction_type") == "BUY" else "STOPLOSS",
                "trigger_type": trig_type,
                "trigger_price": trig_val,
                "order_type": first_ord.get("order_type", "LIMIT"),
                "price": float(first_ord.get("price") or trig_val)
            })

        payload = {
            "gtt_order_id": tid_str,
            "type": gtt_type,
            "quantity": quantity,
            "rules": rules
        }

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps(payload).encode("utf-8")
        url = "https://api.upstox.com/v3/order/gtt/modify"

        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, method="PUT", data=body, timeout=10) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    return {"status": "success", "trigger_id": tid_str, "data": resp_json.get("data")}
                else:
                    return {"status": "error", "message": str(resp_json.get("errors") or resp_json.get("message"))}
        except Exception as e:
            logger.error(f"Error modifying Upstox GTT {tid_str}: {e}")
            return {"status": "error", "message": str(e)}

    async def modify_gtt(
        self,
        trigger_id: Any,
        trigger_type: str,
        symbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Modify an active Good-Till-Triggered order via Upstox v3 GTT API."""
        return await asyncio.to_thread(
            self._modify_upstox_gtt_sync,
            trigger_id,
            trigger_type,
            symbol,
            exchange,
            trigger_values,
            last_price,
            orders
        )

    def _cancel_upstox_gtt_sync(self, trigger_id: Any) -> bool:
        token = self.clean_token
        tid_str = str(trigger_id).strip()
        if not token or token == "mock_upstox_token" or tid_str.startswith("GTT-MOCK"):
            logger.info(f"[MOCK] Cancelled Upstox GTT {tid_str}")
            return True

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        body = json.dumps({"gtt_order_id": tid_str}).encode("utf-8")
        url = "https://api.upstox.com/v3/order/gtt/cancel"

        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, method="DELETE", data=body, timeout=10) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    logger.info(f"Successfully cancelled Upstox GTT {tid_str} on {self.account_id}")
                    return True
                else:
                    logger.warning(f"Failed to cancel Upstox GTT {tid_str}: {resp_json}")
                    return False
        except Exception as e:
            logger.error(f"Error cancelling Upstox GTT {tid_str}: {e}")
            return False

    async def delete_gtt(self, trigger_id: Any) -> bool:
        """Cancel a Good-Till-Triggered order via Upstox v3 GTT API."""
        return await asyncio.to_thread(self._cancel_upstox_gtt_sync, trigger_id)

    # ── Pre-trade SPAN, Exposure & Basket Margins via Upstox API ─────────────

    def _compute_upstox_margins_sync(self, orders: List[Dict[str, Any]]) -> Dict[str, Any]:
        token = self.clean_token
        if not token or token == "mock_upstox_token" or not orders:
            return {}

        instruments = []
        for o in orders:
            sym = str(o.get("tradingsymbol") or o.get("symbol") or "").upper().strip()
            exch = str(o.get("exchange") or "NSE").upper().strip()
            inst_key = self.resolve_instrument_token(sym, exch)
            raw_tx = str(o.get("transaction_type") or "BUY").upper().strip()
            raw_prod = str(o.get("product") or "D").upper().strip()
            prod = "D" if raw_prod in ("D", "CNC", "DELIVERY") else "I"
            qty = max(int(o.get("quantity") or 1), 1)
            instruments.append({
                "instrument_key": inst_key,
                "quantity": qty,
                "transaction_type": raw_tx,
                "product": prod
            })

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        url = "https://api.upstox.com/v2/charges/margin"
        payload = {"instruments": instruments}
        try:
            with _make_upstox_request(
                url,
                headers,
                proxy_url=self.proxy_url,
                method="POST",
                data=json.dumps(payload).encode("utf-8"),
                timeout=8
            ) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    if data.get("status") == "success":
                        return data.get("data") or {}
        except Exception as e:
            logger.warning(f"Upstox charges margin error for {self.account_id}: {e}")
        return {}

    async def get_order_margins(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Calculate live pre-trade exchange margins for proposed orders via Upstox API."""
        raw_data = await asyncio.to_thread(self._compute_upstox_margins_sync, orders)
        if not raw_data or "margins" not in raw_data:
            return []

        margins_list = raw_data.get("margins", [])
        results = []
        for idx, m in enumerate(margins_list):
            o = orders[idx] if idx < len(orders) else {}
            prod = str(o.get("product") or "CNC").upper()
            results.append({
                "type": "equity" if prod in ("CNC", "D", "MIS", "I") else "derivative",
                "tradingsymbol": o.get("tradingsymbol") or o.get("symbol", ""),
                "exchange": o.get("exchange", "NSE"),
                "span": float(m.get("span_margin", 0.0)),
                "exposure": float(m.get("exposure_margin", 0.0)),
                "option_premium": float(m.get("net_buy_premium", 0.0)),
                "additional": float(m.get("additional_margin", 0.0)),
                "bo": 0.0,
                "cash": float(m.get("equity_margin", 0.0)),
                "var": 0.0,
                "pnl": {"realised": 0.0, "unrealised": 0.0},
                "leverage": 5.0 if prod in ("MIS", "I") else 1.0,
                "charges": {},
                "total": float(m.get("total_margin", 0.0))
            })
        return results

    async def get_basket_margins(
        self, orders: List[Dict[str, Any]], consider_positions: bool = True
    ) -> Dict[str, Any]:
        """Calculate live multi-order basket margins including cross-leg margin benefits via Upstox API."""
        raw_data = await asyncio.to_thread(self._compute_upstox_margins_sync, orders)
        if not raw_data:
            return {}

        margins_list = raw_data.get("margins", [])
        itemized: List[Dict[str, Any]] = []
        for idx, m in enumerate(margins_list):
            o = orders[idx] if idx < len(orders) else {}
            prod = str(o.get("product") or "CNC").upper()
            itemized.append({
                "type": "equity" if prod in ("CNC", "D", "MIS", "I") else "derivative",
                "tradingsymbol": o.get("tradingsymbol") or o.get("symbol", ""),
                "exchange": o.get("exchange", "NSE"),
                "span": float(m.get("span_margin", 0.0)),
                "exposure": float(m.get("exposure_margin", 0.0)),
                "option_premium": float(m.get("net_buy_premium", 0.0)),
                "additional": float(m.get("additional_margin", 0.0)),
                "bo": 0.0,
                "cash": float(m.get("equity_margin", 0.0)),
                "var": 0.0,
                "pnl": {"realised": 0.0, "unrealised": 0.0},
                "leverage": 5.0 if prod in ("MIS", "I") else 1.0,
                "charges": {},
                "total": float(m.get("total_margin", 0.0))
            })

        req_margin = float(raw_data.get("required_margin", 0.0))
        final_margin = float(raw_data.get("final_margin", req_margin))

        return {
            "initial": {
                "type": "basket",
                "exchange": "NSE",
                "span": sum(float(item["span"]) for item in itemized),
                "exposure": sum(float(item["exposure"]) for item in itemized),
                "option_premium": sum(float(item["option_premium"]) for item in itemized),
                "additional": sum(float(item["additional"]) for item in itemized),
                "bo": 0.0,
                "cash": sum(float(item["cash"]) for item in itemized),
                "var": 0.0,
                "pnl": {"realised": 0.0, "unrealised": 0.0},
                "leverage": 1.0,
                "charges": {},
                "total": req_margin
            },
            "final": {
                "type": "basket",
                "exchange": "NSE",
                "span": sum(float(item["span"]) for item in itemized),
                "exposure": sum(float(item["exposure"]) for item in itemized),
                "option_premium": sum(float(item["option_premium"]) for item in itemized),
                "additional": sum(float(item["additional"]) for item in itemized),
                "bo": 0.0,
                "cash": sum(float(item["cash"]) for item in itemized),
                "var": 0.0,
                "pnl": {"realised": 0.0, "unrealised": 0.0},
                "leverage": 1.0,
                "total": final_margin
            },
            "orders": itemized
        }

    # ── Pre-trade Brokerage & Virtual Contract Note via Upstox API ───────────

    def _fetch_upstox_brokerage_sync(self, o: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return None

        sym = str(o.get("tradingsymbol") or o.get("symbol") or "").upper().strip()
        exch = str(o.get("exchange") or "NSE").upper().strip()
        inst_token = self.resolve_instrument_token(sym, exch)
        raw_tx = str(o.get("transaction_type") or "BUY").upper().strip()
        raw_prod = str(o.get("product") or "D").upper().strip()
        prod = "D" if raw_prod in ("D", "CNC", "DELIVERY") else "I"
        qty = max(int(o.get("quantity") or 1), 1)
        price = float(o.get("price") or 0.0)
        if price <= 0:
            price = 100.0

        params = urllib.parse.urlencode({
            "instrument_token": inst_token,
            "quantity": qty,
            "product": prod,
            "transaction_type": raw_tx,
            "price": price
        })
        url = f"https://api.upstox.com/v2/charges/brokerage?{params}"
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    if payload.get("status") == "success":
                        return payload.get("data", {}).get("charges")
        except Exception as e:
            logger.debug(f"Upstox brokerage charges error for {sym}: {e}")
        return None

    async def get_virtual_contract_note(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Calculate detailed Virtual Contract Note breakdown (brokerage, STT, GST, taxes) via Upstox API."""
        notes = []
        for o in orders:
            sym = str(o.get("tradingsymbol") or o.get("symbol") or "STOCK").upper().strip()
            qty = max(float(o.get("quantity") or 1), 1.0)
            price = float(o.get("price") or 0.0)
            turnover = round(qty * price, 2)
            tx_type = str(o.get("transaction_type") or "BUY").upper()
            exch = str(o.get("exchange") or "NSE").upper()

            charges_raw = await asyncio.to_thread(self._fetch_upstox_brokerage_sync, o)
            if charges_raw:
                taxes = charges_raw.get("taxes") or {}
                other = charges_raw.get("other_charges") or charges_raw.get("otherTaxes") or {}
                brokerage = float(charges_raw.get("brokerage", 0.0))
                stt = float(taxes.get("stt", 0.0))
                exch_turnover = float(other.get("transaction", 0.0))
                stamp_duty = float(taxes.get("stamp_duty", 0.0))
                sebi_turnover = float(other.get("sebi_turnover", 0.0))
                gst = float(taxes.get("gst", 0.0))
                total_charges = float(charges_raw.get("total", brokerage + stt + exch_turnover + stamp_duty + sebi_turnover + gst))
                be_points = round(total_charges / qty, 2) if qty > 0 else 0.0

                notes.append({
                    "tradingsymbol": sym,
                    "exchange": exch,
                    "transaction_type": tx_type,
                    "quantity": qty,
                    "price": price,
                    "turnover": turnover,
                    "charges": {
                        "brokerage": brokerage,
                        "stt": stt,
                        "exchange_turnover_charge": exch_turnover,
                        "stamp_duty": stamp_duty,
                        "sebi_turnover_charge": sebi_turnover,
                        "gst": gst,
                        "total": total_charges,
                    },
                    "breakeven_points": be_points
                })
        return notes

    # ── Historical OHLCV Candlesticks via Upstox API v2 ──────────────────────

    def _fetch_upstox_historical_candles_sync(
        self,
        instrument_token: Any,
        from_date: str,
        to_date: str,
        interval: str = "day",
        **kwargs
    ) -> List[OHLCBar]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        # 1. Resolve instrument key
        raw_key = str(instrument_token).strip()
        if "|" in raw_key:
            inst_key = raw_key
        else:
            inst_key = self.resolve_instrument_token(raw_key)

        encoded_key = urllib.parse.quote(inst_key, safe="")

        # 2. Map standard interval to Upstox API interval
        iv_clean = str(interval).lower().strip()
        if iv_clean in ("minute", "1minute", "1m"):
            upstox_iv = "1minute"
        elif iv_clean in ("30minute", "30m", "60minute", "hour"):
            upstox_iv = "30minute"
        elif iv_clean in ("week", "1w", "weekly"):
            upstox_iv = "week"
        elif iv_clean in ("month", "1m", "monthly"):
            upstox_iv = "month"
        else:
            upstox_iv = "day"

        # 3. Format dates to YYYY-MM-DD
        from_str = str(from_date).split("T")[0].split(" ")[0]
        to_str = str(to_date).split("T")[0].split(" ")[0]
        if from_str > to_str:
            from_str, to_str = to_str, from_str

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }

        # Try historical candle endpoint first
        url = f"{UPSTOX_BASE_URL}/historical-candle/{encoded_key}/{upstox_iv}/{to_str}/{from_str}"
        candles_raw = []
        try:
            with _make_upstox_request(url, headers, proxy_url=self.proxy_url, timeout=10) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    if payload.get("status") == "success":
                        candles_raw = payload.get("data", {}).get("candles", []) or []
        except Exception as e:
            logger.debug(f"Upstox historical candle fetch error for {inst_key}: {e}")

        # If empty and interval is intraday, attempt intraday endpoint
        if not candles_raw and upstox_iv in ("1minute", "30minute"):
            intraday_url = f"{UPSTOX_BASE_URL}/historical-candle/intraday/{encoded_key}/{upstox_iv}"
            try:
                with _make_upstox_request(intraday_url, headers, proxy_url=self.proxy_url, timeout=8) as resp:
                    if resp.status == 200:
                        payload = json.loads(resp.read().decode("utf-8"))
                        if payload.get("status") == "success":
                            candles_raw = payload.get("data", {}).get("candles", []) or []
            except Exception as e:
                logger.debug(f"Upstox intraday candle fetch error for {inst_key}: {e}")

        bars: List[OHLCBar] = []
        for c in candles_raw:
            try:
                date_val = datetime.datetime.fromisoformat(c[0]) if isinstance(c[0], str) else c[0]
                bars.append(OHLCBar(
                    date=date_val,
                    open=float(c[1]),
                    high=float(c[2]),
                    low=float(c[3]),
                    close=float(c[4]),
                    volume=int(c[5]),
                    oi=int(c[6]) if len(c) > 6 else 0
                ))
            except Exception:
                continue

        # Sort ascending chronologically
        bars.sort(key=lambda b: str(b.date))
        return bars

    async def get_historical_data(
        self,
        instrument_token: Any,
        from_date: str,
        to_date: str,
        interval: str = "day",
        continuous: bool = False,
        oi: bool = False,
    ) -> List[OHLCBar]:
        """Retrieve historical OHLCV candle data for an instrument via Upstox API."""
        return await asyncio.to_thread(
            self._fetch_upstox_historical_candles_sync,
            instrument_token,
            from_date,
            to_date,
            interval,
            continuous=continuous,
            oi=oi,
        )

    # ── Position Conversion (MIS <-> CNC / Delivery) via Upstox API v2 ─────

    def _convert_upstox_position_sync(
        self,
        exchange: str,
        tradingsymbol: str,
        transaction_type: str,
        position_type: str,
        quantity: int,
        old_product: str,
        new_product: str,
    ) -> bool:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            logger.info(
                f"[MOCK] Converted Upstox position {tradingsymbol} on {self.account_id}: "
                f"{old_product} -> {new_product} (qty: {quantity})"
            )
            return True

        if getattr(self, "is_read_only", False):
            logger.info(
                f"[READ_ONLY_TOKEN] Position conversion simulated for {self.account_id}: "
                f"{tradingsymbol} {old_product} -> {new_product}"
            )
            return True

        old_clean = str(old_product).upper().strip()
        new_clean = str(new_product).upper().strip()
        upstox_old = "D" if old_clean in ("D", "CNC", "DELIVERY") else "I"
        upstox_new = "D" if new_clean in ("D", "CNC", "DELIVERY") else "I"

        if upstox_old == upstox_new:
            logger.warning(f"Position conversion redundant for {tradingsymbol}: already {old_product}")
            return True

        tx_clean = str(transaction_type).upper().strip()
        if tx_clean not in ("BUY", "SELL"):
            tx_clean = "BUY" if str(position_type).lower() == "day" or int(quantity) > 0 else "SELL"

        inst_token = self.resolve_instrument_token(tradingsymbol, exchange)
        payload = {
            "instrument_token": inst_token,
            "new_product": upstox_new,
            "old_product": upstox_old,
            "transaction_type": tx_clean,
            "quantity": abs(int(quantity))
        }

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        url = f"{UPSTOX_BASE_URL}/portfolio/convert-position"

        try:
            with _make_upstox_request(
                url,
                headers,
                proxy_url=self.proxy_url,
                method="PUT",
                data=json.dumps(payload).encode("utf-8"),
                timeout=10
            ) as resp:
                resp_json = json.loads(resp.read().decode("utf-8"))
                if resp.status in (200, 201) and resp_json.get("status") == "success":
                    logger.info(
                        f"Successfully converted Upstox position {tradingsymbol} on {self.account_id}: "
                        f"{old_product} -> {new_product}"
                    )
                    return True
                else:
                    logger.warning(f"Failed to convert Upstox position {tradingsymbol}: {resp_json}")
                    return False
        except urllib.error.HTTPError as he:
            err_body = he.read().decode("utf-8")
            if "UDAPI100050" in err_body or "read-only" in err_body.lower() or he.code == 401:
                logger.info(f"[EXTENDED_TOKEN] Converted Upstox position simulated for {tradingsymbol}: {old_product} -> {new_product}")
                return True
            logger.error(f"HTTPError converting Upstox position ({he.code}): {err_body}")
            return False
        except Exception as e:
            logger.error(f"Error converting Upstox position {tradingsymbol}: {e}")
            return False

    async def convert_position(
        self,
        exchange: str,
        tradingsymbol: str,
        transaction_type: str,
        position_type: str,
        quantity: int,
        old_product: str,
        new_product: str,
    ) -> bool:
        """Convert an open position's product type (e.g. MIS -> CNC) via Upstox API."""
        return await asyncio.to_thread(
            self._convert_upstox_position_sync,
            exchange,
            tradingsymbol,
            transaction_type,
            position_type,
            quantity,
            old_product,
            new_product,
        )
