"""
backend/brokers/upstox.py

Upstox API v2 Client implementation for Vaultra.
Handles authentication, stock holdings, mutual fund holdings, positions, margins, and order placement.
"""
from __future__ import annotations
import json
import urllib.request
import urllib.error
import urllib.parse
import ssl
import asyncio
import logging
import os
try:
    import certifi
except ImportError:
    certifi = None
from typing import List, Dict, Any, Optional
from brokers.base import BrokerClient, Holding, MFHolding, Position, MarginInfo, OrderResponse, Order, Quote
from config import AccountConfig, DEV_MODE

logger = logging.getLogger(__name__)

UPSTOX_BASE_URL = "https://api.upstox.com/v2"


def _get_ssl_context():
    if certifi is not None:
        return ssl.create_default_context(cafile=certifi.where())
    return ssl.create_default_context()


def _make_upstox_request(
    url: str,
    headers: dict,
    proxy_url: Optional[str] = None,
    method: str = "GET",
    data: Optional[bytes] = None,
    timeout: int = 10
):
    """Execute HTTP request to Upstox API with optional HTTP/HTTPS Proxy support and custom methods."""
    ssl_ctx = _get_ssl_context()
    if not proxy_url:
        proxy_url = os.getenv("UPSTOX_PROXY") or os.getenv("HTTPS_PROXY") or os.getenv("HTTP_PROXY")

    if proxy_url:
        parsed = urllib.parse.urlparse(proxy_url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError(f"Invalid proxy URL scheme or host: {proxy_url}")
        proxy_handler = urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url})
        opener = urllib.request.build_opener(proxy_handler, urllib.request.HTTPSHandler(context=ssl_ctx))
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        return opener.open(req, timeout=timeout)
    else:
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        return urllib.request.urlopen(req, timeout=timeout, context=ssl_ctx)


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


class UpstoxClient(BrokerClient):
    """Upstox API v2 Client for Vaultra multi-account system."""

    def __init__(self, config: AccountConfig):
        self.config = config
        self.token: str = getattr(config, "password", "") or getattr(config, "access_token", "") or ""
        self._is_authenticated: bool = False

    @property
    def is_authenticated(self) -> bool:
        tok = self.clean_token
        return self._is_authenticated or (bool(tok) and tok != "mock_upstox_token")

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
        await asyncio.sleep(0.1)
        self._is_authenticated = True
        if not self.token:
            self.token = "mock_upstox_token" if DEV_MODE else ""
        return True

    @property
    def clean_token(self) -> str:
        tok = (getattr(self.config, "password", None) or getattr(self.config, "access_token", None) or self.token or "").strip()
        if tok.lower().startswith("bearer "):
            tok = tok[7:].strip()
        tok = tok.strip("'\"")
        return tok

    def _test_upstox_connection_sync(self) -> tuple[bool, str]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return False, "No Upstox Access Token provided. Please paste your OAuth token."

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }
        ssl_ctx = _get_ssl_context()

        # 1. Test profile endpoint /v2/user/profile
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/user/profile", headers, proxy_url=self.proxy_url, timeout=8) as resp:
                if resp.status == 200:
                    res_data = json.loads(resp.read().decode("utf-8")).get("data", {})
                    name = res_data.get("user_name") or res_data.get("user_id") or "Upstox User"
                    return True, f"Authentication successful for {name}!"
        except urllib.error.HTTPError as he:
            pub_ip = _get_public_ip()
            ip_str = f" [Your Current Public IP: {pub_ip}]" if pub_ip else ""
            try:
                err_json = json.loads(he.read().decode("utf-8"))
                errors = err_json.get("errors", [])
                if errors:
                    msg = errors[0].get("message", "Authentication error")
                    if "static ip" in msg.lower():
                        return False, f"Upstox SEBI Static IP Error:{ip_str} {msg}"
                    return False, f"Upstox API Error ({he.code}):{ip_str} {msg}"
            except Exception:
                pass
            if he.code == 401:
                return False, f"Upstox Access Token expired or invalid (HTTP 401).{ip_str} Please paste a new token from upstox.com/developer."
            elif he.code == 403:
                return False, f"Upstox Access Forbidden (HTTP 403).{ip_str} Please check your API app permissions or static IP setting."
            return False, f"Upstox authentication HTTP Error {he.code}.{ip_str}"
        except Exception as e:
            logger.debug(f"Upstox user profile test failed: {e}")

        # 2. Test holdings endpoint /v2/portfolio/long-term-holdings
        try:
            with _make_upstox_request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers, proxy_url=self.proxy_url, timeout=8) as resp2:
                if resp2.status == 200:
                    return True, "Upstox API Authentication successful!"
        except urllib.error.HTTPError as he:
            pub_ip = _get_public_ip()
            ip_str = f" [Your Current Public IP: {pub_ip}]" if pub_ip else ""
            try:
                err_json = json.loads(he.read().decode("utf-8"))
                errors = err_json.get("errors", [])
                if errors:
                    msg = errors[0].get("message", "Authentication error")
                    return False, f"Upstox API Error ({he.code}):{ip_str} {msg}"
            except Exception:
                pass
            return False, f"Upstox authentication HTTP Error {he.code}.{ip_str}"
        except Exception as e:
            return False, f"Upstox authentication failed: {e}"

        return False, "Invalid Upstox Access Token or unauthorized request"

    async def test_connection(self) -> tuple[bool, str]:
        return await asyncio.to_thread(self._test_upstox_connection_sync)

    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0, **kwargs) -> OrderResponse:
        if not self.is_authenticated or not self.clean_token or self.clean_token == "mock_upstox_token":
            return OrderResponse(order_id="", status="REJECTED", message=f"Upstox account {self.account_id} is not authenticated with a valid token")
        return OrderResponse(
            order_id="",
            status="REJECTED",
            message=f"Live Upstox order routing requires instrument_token mapping on {self.account_id}"
        )

    async def cancel_order(self, order_id: str, **kwargs) -> bool:
        logger.info(f"Cancelling Upstox order {order_id} on {self.account_id}")
        await asyncio.sleep(0.05)
        return True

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
                            account_id=self.account_id
                        ))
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

    async def get_order_book(self) -> List[Order]:
        await asyncio.sleep(0.05)
        return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        await asyncio.sleep(0.05)
        return {}
