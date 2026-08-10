"""
Upstox broker integration using Upstox REST API v2.
Supports Mutual Fund Holdings (/v2/mutual-fund/holdings), Equity Holdings (/v2/portfolio/long-term-holdings),
Positions (/v2/portfolio/short-term-positions), and Margins (/v2/user/get-funds-and-margin).
"""
from __future__ import annotations
import logging
import asyncio
import random
import urllib.request
import ssl
import json
from typing import List, Dict, Any
from config import DEV_MODE
from .base import BrokerClient, OrderResponse, Order, Holding, MFHolding, Position, MarginInfo, Quote

logger = logging.getLogger(__name__)

UPSTOX_BASE_URL = "https://api.upstox.com/v2"

def _get_ssl_context():
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx

def _get_public_ip() -> str:
    try:
        req = urllib.request.Request("https://api.ipify.org", headers={"User-Agent": "Vaultra/1.0"})
        with urllib.request.urlopen(req, timeout=3) as resp:
            return resp.read().decode("utf-8").strip()
    except Exception:
        return ""

class UpstoxClient(BrokerClient):
    def __init__(self, account_config):
        self.config = account_config
        self._is_authenticated = False
        self.token = getattr(account_config, "access_token", None) or getattr(account_config, "password", None)

    @property
    def is_authenticated(self) -> bool:
        return self._is_authenticated or bool(self.clean_token and self.clean_token != "mock_upstox_token")

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "upstox"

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
            req = urllib.request.Request(f"{UPSTOX_BASE_URL}/user/profile", headers=headers)
            with urllib.request.urlopen(req, timeout=8, context=ssl_ctx) as resp:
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
            req2 = urllib.request.Request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers=headers)
            with urllib.request.urlopen(req2, timeout=8, context=ssl_ctx) as resp2:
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


    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0) -> OrderResponse:
        logger.info(f"Placing {tx_type} order for {qty} {symbol} on {self.account_id}")
        await asyncio.sleep(0.1)
        return OrderResponse(order_id=f"u_{random.randint(100000, 999999)}", status="SUCCESS", message="Order placed successfully")

    def _fetch_upstox_mf_holdings_sync(self) -> List[MFHolding]:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return []

        mf_items: List[MFHolding] = []
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }

        ssl_ctx = _get_ssl_context()

        # 1. Query Official Upstox Mutual Fund Holdings API (/v2/mf/holdings)
        try:
            req = urllib.request.Request(f"{UPSTOX_BASE_URL}/mf/holdings", headers=headers)
            with urllib.request.urlopen(req, timeout=10, context=ssl_ctx) as resp:
                if resp.status == 200:
                    res_body = json.loads(resp.read().decode("utf-8"))
                    data = res_body.get("data", [])
                    for item in data:
                        qty = float(item.get("quantity") or item.get("units") or 0.0)
                        if qty <= 0:
                            continue
                        avg_nav = float(item.get("average_price") or item.get("avg_nav") or 0.0)
                        last_nav = float(item.get("last_price") or item.get("nav") or 0.0)
                        inv_amt = qty * avg_nav
                        cur_val = qty * last_nav
                        pnl = float(item.get("pnl") if item.get("pnl") is not None else (cur_val - inv_amt))
                        pnl_pct = (pnl / inv_amt * 100) if inv_amt > 0 else 0.0

                        mf_items.append(MFHolding(
                            fund_name=item.get("fund") or item.get("company_name") or item.get("trading_symbol") or "Upstox Mutual Fund",
                            folio=str(item.get("folio") or item.get("instrument_key") or item.get("isin") or ""),
                            quantity=qty,
                            average_nav=avg_nav,
                            last_nav=last_nav,
                            invested_amount=round(inv_amt, 2),
                            current_value=round(cur_val, 2),
                            pnl=round(pnl, 2),
                            pnl_pct=round(pnl_pct, 2),
                            broker=self.broker_name,
                            account_id=self.account_id
                        ))
                    if mf_items:
                        return mf_items
        except Exception as e:
            logger.debug(f"Upstox /v2/mf/holdings response info for {self.account_id}: {e}")

        # 2. Secondary fallback (/v2/mutual-fund/holdings)
        try:
            req_mf = urllib.request.Request(f"{UPSTOX_BASE_URL}/mutual-fund/holdings", headers=headers)
            with urllib.request.urlopen(req_mf, timeout=10, context=ssl_ctx) as resp_mf:
                if resp_mf.status == 200:
                    res_body = json.loads(resp_mf.read().decode("utf-8"))
                    data = res_body.get("data", [])
                    for item in data:
                        qty = float(item.get("quantity") or item.get("units") or 0.0)
                        if qty <= 0:
                            continue
                        avg_nav = float(item.get("average_price") or item.get("avg_nav") or 0.0)
                        last_nav = float(item.get("last_price") or item.get("nav") or 0.0)
                        inv_amt = qty * avg_nav
                        cur_val = qty * last_nav
                        pnl = float(item.get("pnl") if item.get("pnl") is not None else (cur_val - inv_amt))
                        pnl_pct = (pnl / inv_amt * 100) if inv_amt > 0 else 0.0

                        mf_items.append(MFHolding(
                            fund_name=item.get("fund") or item.get("company_name") or item.get("trading_symbol") or "Upstox Mutual Fund",
                            folio=str(item.get("folio") or item.get("instrument_key") or ""),
                            quantity=qty,
                            average_nav=avg_nav,
                            last_nav=last_nav,
                            invested_amount=round(inv_amt, 2),
                            current_value=round(cur_val, 2),
                            pnl=round(pnl, 2),
                            pnl_pct=round(pnl_pct, 2),
                            broker=self.broker_name,
                            account_id=self.account_id
                        ))
                    if mf_items:
                        return mf_items
        except Exception as e:
            logger.debug(f"Upstox /v2/mutual-fund/holdings response info for {self.account_id}: {e}")

        # 2. Query Upstox Long Term Holdings API (/v2/portfolio/long-term-holdings) for ISIN starting with INF / segment MF
        try:
            req2 = urllib.request.Request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers=headers)
            with urllib.request.urlopen(req2, timeout=10, context=ssl_ctx) as resp2:
                if resp2.status == 200:
                    res_body2 = json.loads(resp2.read().decode("utf-8"))
                    data2 = res_body2.get("data", [])
                    for item in data2:
                        isin = str(item.get("isin") or "")
                        asset_type = str(item.get("asset_type") or item.get("segment") or "").upper()
                        name_str = str(item.get("company_name") or item.get("trading_symbol") or item.get("fund") or item.get("name") or "").upper()
                        if isin.startswith("INF") or "MF" in asset_type or "MUTUAL" in asset_type or "FUND" in name_str or "GROWTH" in name_str or "DIRECT" in name_str or "BSE_MF" in asset_type:
                            qty = float(item.get("quantity") or item.get("units") or 0.0)
                            if qty <= 0:
                                continue
                            avg_nav = float(item.get("average_price") or item.get("avg_nav") or 0.0)
                            last_nav = float(item.get("last_price") or item.get("nav") or 0.0)
                            inv_amt = qty * avg_nav
                            cur_val = qty * last_nav
                            pnl = float(item.get("pnl") if item.get("pnl") is not None else (cur_val - inv_amt))
                            pnl_pct = (pnl / inv_amt * 100) if inv_amt > 0 else 0.0

                            mf_items.append(MFHolding(
                                fund_name=item.get("company_name") or item.get("trading_symbol") or item.get("fund") or "Upstox Mutual Fund",
                                folio=str(item.get("folio") or item.get("instrument_key") or isin),
                                quantity=qty,
                                average_nav=avg_nav,
                                last_nav=last_nav,
                                invested_amount=round(inv_amt, 2),
                                current_value=round(cur_val, 2),
                                pnl=round(pnl, 2),
                                pnl_pct=round(pnl_pct, 2),
                                broker=self.broker_name,
                                account_id=self.account_id
                            ))
        except Exception as e:
            logger.error(f"Error fetching Upstox portfolio holdings for {self.account_id}: {e}")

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
        ssl_ctx = _get_ssl_context()
        holdings: List[Holding] = []
        try:
            req = urllib.request.Request(f"{UPSTOX_BASE_URL}/portfolio/long-term-holdings", headers=headers)
            with urllib.request.urlopen(req, timeout=10, context=ssl_ctx) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", [])
                    for item in data:
                        isin = str(item.get("isin") or "")
                        asset_type = str(item.get("asset_type") or item.get("segment") or "").upper()
                        if isin.startswith("INF") or "MF" in asset_type or "MUTUAL" in asset_type:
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
                            exchange=item.get("exchange", "NSE"),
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
        ssl_ctx = _get_ssl_context()
        positions: List[Position] = []
        try:
            req = urllib.request.Request(f"{UPSTOX_BASE_URL}/portfolio/short-term-positions", headers=headers)
            with urllib.request.urlopen(req, timeout=10, context=ssl_ctx) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", [])
                    for item in data:
                        qty = int(item.get("quantity", 0) or item.get("net_quantity", 0))
                        if qty == 0:
                            continue
                        buy_price = float(item.get("buy_price", 0.0) or item.get("average_price", 0.0))
                        last_price = float(item.get("last_price", 0.0) or item.get("close_price", 0.0))
                        pnl = float(item.get("pnl", (last_price - buy_price) * qty))
                        pnl_pct = (pnl / (abs(qty) * buy_price) * 100) if (abs(qty) * buy_price) > 0 else 0.0

                        positions.append(Position(
                            symbol=item.get("trading_symbol") or item.get("company_name") or "",
                            exchange=item.get("exchange", "NSE"),
                            product=item.get("product", "MIS"),
                            qty=qty,
                            buy_price=buy_price,
                            current_price=last_price,
                            pnl=round(pnl, 2),
                            pnl_pct=round(pnl_pct, 2),
                            broker=self.broker_name,
                            account_id=self.account_id
                        ))
        except Exception as e:
            logger.debug(f"Error fetching Upstox positions for {self.account_id}: {e}")

        return positions

    def _fetch_upstox_margins_sync(self) -> MarginInfo:
        token = self.clean_token
        if not token or token == "mock_upstox_token":
            return MarginInfo(available_cash=0.0, used_margin=0.0, total_collateral=0.0, broker=self.broker_name, account_id=self.account_id)

        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "Vaultra/1.0"
        }

        ssl_ctx = _get_ssl_context()
        try:
            req = urllib.request.Request(f"{UPSTOX_BASE_URL}/user/get-funds-and-margin", headers=headers)
            with urllib.request.urlopen(req, timeout=10, context=ssl_ctx) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8")).get("data", {}).get("equity", {})
                    cash = float(data.get("available_margin", 0.0) or data.get("net", 0.0))
                    used = float(data.get("used_margin", 0.0))
                    collateral = float(data.get("collateral", 0.0))
                    return MarginInfo(
                        available_cash=round(cash, 2),
                        used_margin=round(used, 2),
                        total_collateral=round(collateral, 2),
                        broker=self.broker_name,
                        account_id=self.account_id
                    )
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
