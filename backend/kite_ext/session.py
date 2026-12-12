"""
kite_ext/session.py

VaultraKiteSession - a self-contained Zerodha Kite client for Vaultra.

Authentication strategy:
  Uses the browser-level 'enctoken' cookie (same as jugaad-trader) via direct
  HTTP POST to kite.zerodha.com/api/login + /api/twofa.  No Kite Connect API
  subscription required.  All REST calls go to:
      https://kite.zerodha.com/oms/<route>
  with  Authorization: enctoken <token>  header.

All 36 Kite v3 REST routes are exposed as named methods with full docstrings.
Two extra frontend-only routes (holdings_mf, holdings_all) are also included.
"""
from __future__ import annotations

import csv
import json
import logging
import os
import struct
import threading
import time
from io import StringIO
from typing import Any, Dict, List, Optional
from urllib.parse import quote, urljoin

import dateutil.parser
import requests

from .exceptions import from_error_type, DataException, TokenException

log = logging.getLogger(__name__)

# ── Public Kite endpoints ───────────────────────────────────────────────────
_KITE_BASE         = "https://kite.zerodha.com"
_LOGIN_URL         = "https://kite.zerodha.com/api/login"
_TWOFA_URL         = "https://kite.zerodha.com/api/twofa"
_INSTRUMENTS_URL   = "https://api.kite.trade/instruments"
_OMS_PREFIX        = "/oms"


# ── All Kite v3 API routes ──────────────────────────────────────────────────
_ROUTES: Dict[str, str] = {
    # Session
    "api.token":                    "/session/token",
    "api.token.invalidate":         "/session/token",
    "api.token.renew":              "/session/refresh_token",

    # User
    "user.profile":                 "/user/profile",
    "user.margins":                 "/user/margins",
    "user.margins.segment":         "/user/margins/{segment}",

    # Orders
    "orders":                       "/orders",
    "trades":                       "/trades",
    "order.info":                   "/orders/{order_id}",
    "order.place":                  "/orders/{variety}",
    "order.place.autoslice":        "/orders/{variety}?autoslice=true",
    "order.modify":                 "/orders/{variety}/{order_id}",
    "order.cancel":                 "/orders/{variety}/{order_id}",
    "order.trades":                 "/orders/{order_id}/trades",

    # Portfolio
    "portfolio.positions":          "/portfolio/positions",
    "portfolio.holdings":           "/portfolio/holdings",
    "portfolio.holdings.mf":        "/portfolio/holdings/mf",    # frontend-only
    "portfolio.holdings.all":       "/portfolio/holdings/all",   # frontend-only
    "portfolio.holdings.auction":   "/portfolio/holdings/auctions",
    "portfolio.positions.convert":  "/portfolio/positions",

    # Mutual Funds
    "mf.orders":                    "/mf/orders",
    "mf.order.info":                "/mf/orders/{order_id}",
    "mf.order.place":               "/mf/orders",
    "mf.order.cancel":              "/mf/orders/{order_id}",
    "mf.sips":                      "/mf/sips",
    "mf.sip.info":                  "/mf/sips/{sip_id}",
    "mf.sip.place":                 "/mf/sips",
    "mf.sip.modify":                "/mf/sips/{sip_id}",
    "mf.sip.cancel":                "/mf/sips/{sip_id}",
    "mf.holdings":                  "/mf/holdings",
    "mf.instruments":               "/mf/instruments",

    # Market / Quotes
    "market.quote":                 "/quote",
    "market.quote.ohlc":            "/quote/ohlc",
    "market.quote.ltp":             "/quote/ltp",
    "market.historical":            "/instruments/historical/{instrument_token}/{interval}",
    "market.trigger_range":         "/instruments/trigger_range/{transaction_type}",
    "market.margins":               "/margins/{segment}",

    # GTT (Good Till Triggered)
    "gtt":                          "/gtt/triggers",
    "gtt.place":                    "/gtt/triggers",
    "gtt.info":                     "/gtt/triggers/{trigger_id}",
    "gtt.modify":                   "/gtt/triggers/{trigger_id}",
    "gtt.delete":                   "/gtt/triggers/{trigger_id}",

    # Margin computation
    "order.margins":                "/margins/orders",
    "order.margins.basket":         "/margins/basket",
    "order.contract_note":          "/charges/orders",
}

# Product types
PRODUCT_MIS   = "MIS"
PRODUCT_CNC   = "CNC"
PRODUCT_NRML  = "NRML"
PRODUCT_MTF   = "MTF"
PRODUCT_CO    = "CO"

# Order types
ORDER_TYPE_MARKET = "MARKET"
ORDER_TYPE_LIMIT  = "LIMIT"
ORDER_TYPE_SLM    = "SL-M"
ORDER_TYPE_SL     = "SL"

# Varieties
VARIETY_REGULAR = "regular"
VARIETY_CO      = "co"
VARIETY_AMO     = "amo"
VARIETY_ICEBERG = "iceberg"
VARIETY_AUCTION = "auction"

# Validity
VALIDITY_DAY = "DAY"
VALIDITY_IOC = "IOC"
VALIDITY_TTL = "TTL"

# Exchanges
EXCHANGE_NSE = "NSE"
EXCHANGE_BSE = "BSE"
EXCHANGE_NFO = "NFO"
EXCHANGE_CDS = "CDS"
EXCHANGE_BFO = "BFO"
EXCHANGE_MCX = "MCX"
EXCHANGE_BCD = "BCD"

# Transaction types
TRANSACTION_TYPE_BUY  = "BUY"
TRANSACTION_TYPE_SELL = "SELL"

# GTT types
GTT_TYPE_OCO    = "two-leg"
GTT_TYPE_SINGLE = "single"

# Margin segments
MARGIN_EQUITY    = "equity"
MARGIN_COMMODITY = "commodity"

# Tick modes (WebSocket)
MODE_LTP   = "ltp"
MODE_QUOTE = "quote"
MODE_FULL  = "full"


class VaultraKiteSession:
    """
    Full-coverage Kite v3 REST client for Vaultra.

    Usage:
        session = VaultraKiteSession()
        session.login(user_id="ZEO1234", password="secret", totp_value="123456")
        holdings = session.holdings()
        sips = session.mf_sips()
    """

    # Expose constants on the class for external access
    PRODUCT_MIS = PRODUCT_MIS
    PRODUCT_CNC = PRODUCT_CNC
    PRODUCT_NRML = PRODUCT_NRML
    PRODUCT_CO = PRODUCT_CO
    ORDER_TYPE_MARKET = ORDER_TYPE_MARKET
    ORDER_TYPE_LIMIT = ORDER_TYPE_LIMIT
    ORDER_TYPE_SLM = ORDER_TYPE_SLM
    ORDER_TYPE_SL = ORDER_TYPE_SL
    VARIETY_REGULAR = VARIETY_REGULAR
    VARIETY_CO = VARIETY_CO
    VARIETY_AMO = VARIETY_AMO
    VARIETY_ICEBERG = VARIETY_ICEBERG
    VARIETY_AUCTION = VARIETY_AUCTION
    VALIDITY_DAY = VALIDITY_DAY
    VALIDITY_IOC = VALIDITY_IOC
    VALIDITY_TTL = VALIDITY_TTL
    EXCHANGE_NSE = EXCHANGE_NSE
    EXCHANGE_BSE = EXCHANGE_BSE
    EXCHANGE_NFO = EXCHANGE_NFO
    EXCHANGE_CDS = EXCHANGE_CDS
    EXCHANGE_BFO = EXCHANGE_BFO
    EXCHANGE_MCX = EXCHANGE_MCX
    EXCHANGE_BCD = EXCHANGE_BCD
    TRANSACTION_TYPE_BUY = TRANSACTION_TYPE_BUY
    TRANSACTION_TYPE_SELL = TRANSACTION_TYPE_SELL
    GTT_TYPE_OCO = GTT_TYPE_OCO
    GTT_TYPE_SINGLE = GTT_TYPE_SINGLE
    MARGIN_EQUITY = MARGIN_EQUITY
    MARGIN_COMMODITY = MARGIN_COMMODITY
    MODE_LTP = MODE_LTP
    MODE_QUOTE = MODE_QUOTE
    MODE_FULL = MODE_FULL

    def __init__(self, debug: bool = False, timeout: int = 15):
        self.debug    = debug
        self.timeout  = timeout
        self.user_id: Optional[str] = None
        self.enc_token: Optional[str] = None
        self.session_expiry_hook = None

        self.reqsession = requests.Session()
        self.reqsession.headers.update({
            "User-Agent":      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Accept":          "application/json, text/plain, */*",
            "Accept-Language": "en-GB,en-US;q=0.9,en;q=0.8",
        })

    # ── Authentication ───────────────────────────────────────────────────────

    def login(self, user_id: str, password: str, totp_value: str) -> Dict[str, Any]:
        """
        Authenticate with Zerodha Kite using user credentials + TOTP.
        Stores enctoken internally for all subsequent calls.

        Args:
            user_id:    Zerodha client ID (e.g. "ZEO1234")
            password:   Kite login password
            totp_value: Current TOTP code from authenticator app

        Returns:
            dict with login response data (user info, tokens)

        Raises:
            Exception: if login step 1 or step 2 fails
        """
        self.user_id = user_id

        # Step 1: username + password
        self.reqsession.get(_KITE_BASE, timeout=self.timeout)
        r1 = self.reqsession.post(_LOGIN_URL, data={"user_id": user_id, "password": password}, timeout=self.timeout)
        j1 = r1.json()
        if j1.get("status") == "error":
            raise Exception(f"Kite login step 1 failed: {j1.get('message')}")

        # Step 2: TOTP / 2FA
        r2 = self.reqsession.post(_TWOFA_URL, data={
            "user_id":    user_id,
            "request_id": j1["data"]["request_id"],
            "twofa_value": totp_value,
            "twofa_type": "totp",
        }, timeout=self.timeout)
        j2 = r2.json()
        if j2.get("status") == "error":
            raise Exception(f"Kite login step 2 (TOTP) failed: {j2.get('message')}")

        self.enc_token = r2.cookies.get("enctoken")
        log.info(f"VaultraKiteSession: logged in as {user_id}")
        return j2.get("data", {})

    def save_session(self, path: str) -> None:
        """Persist the current session cookies to disk cleanly as JSON."""
        import requests.utils
        os.makedirs(os.path.dirname(path), exist_ok=True)
        payload = {
            "cookies": requests.utils.dict_from_cookiejar(self.reqsession.cookies),
            "enc_token": self.enc_token,
            "user_id": self.user_id,
        }
        with open(path, "w") as fp:
            json.dump(payload, fp)
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
        log.info(f"Session saved to {path}")

    def load_session(self, path: str) -> None:
        """Load a previously saved session cookie jar from JSON on disk."""
        import requests.cookies
        with open(path, "r") as fp:
            payload = json.load(fp)
        cookies = payload.get("cookies", {}) if isinstance(payload, dict) else {}
        self.reqsession.cookies = requests.cookies.cookiejar_from_dict(cookies)
        self.enc_token = payload.get("enc_token") or self.reqsession.cookies.get("enctoken")
        self.user_id = payload.get("user_id") or self.reqsession.cookies.get("user_id")
        log.info(f"Session loaded from {path} (user_id={self.user_id})")

    def set_session_expiry_hook(self, fn) -> None:
        """Register a callback invoked when session expires (TokenException)."""
        self.session_expiry_hook = fn

    # ── User ────────────────────────────────────────────────────────────────

    def profile(self) -> Dict[str, Any]:
        """Fetch user profile (name, email, broker, exchanges, products, etc.)."""
        return self._get("user.profile")

    def margins(self, segment: Optional[str] = None) -> Dict[str, Any]:
        """
        Fetch fund and margin information.

        Args:
            segment: Optional - 'equity' or 'commodity'. Returns both if omitted.
        """
        if segment:
            return self._get("user.margins.segment", url_args={"segment": segment})
        return self._get("user.margins")

    # ── Orders ──────────────────────────────────────────────────────────────

    def orders(self) -> List[Dict[str, Any]]:
        """Retrieve the list of orders for the day."""
        return self._get("orders")

    def order_history(self, order_id: str) -> List[Dict[str, Any]]:
        """Retrieve the history of a specific order by its order_id."""
        return self._get("order.info", url_args={"order_id": order_id})

    def order_trades(self, order_id: str) -> List[Dict[str, Any]]:
        """Retrieve the list of trades executed for a specific order."""
        return self._get("order.trades", url_args={"order_id": order_id})

    def trades(self) -> List[Dict[str, Any]]:
        """Retrieve all trades for the day across all orders."""
        return self._get("trades")

    def place_order(
        self,
        variety: str,
        exchange: str,
        tradingsymbol: str,
        transaction_type: str,
        quantity: int,
        product: str,
        order_type: str,
        price: Optional[float] = None,
        validity: Optional[str] = None,
        validity_ttl: Optional[int] = None,
        disclosed_quantity: Optional[int] = None,
        trigger_price: Optional[float] = None,
        squareoff: Optional[float] = None,
        stoploss: Optional[float] = None,
        trailing_stoploss: Optional[float] = None,
        iceberg_legs: Optional[int] = None,
        iceberg_quantity: Optional[int] = None,
        auction_number: Optional[str] = None,
        market_protection: Optional[int] = None,
        tag: Optional[str] = None,
    ) -> str:
        """
        Place a regular/AMO/CO/iceberg/auction order.

        Returns:
            order_id (str) on success.
        """
        params: Dict[str, Any] = {
            "exchange":         exchange,
            "tradingsymbol":    tradingsymbol,
            "transaction_type": transaction_type,
            "quantity":         quantity,
            "product":          product,
            "order_type":       order_type,
        }
        for k, v in {
            "price": price, "validity": validity, "validity_ttl": validity_ttl,
            "disclosed_quantity": disclosed_quantity, "trigger_price": trigger_price,
            "squareoff": squareoff, "stoploss": stoploss,
            "trailing_stoploss": trailing_stoploss,
            "iceberg_legs": iceberg_legs, "iceberg_quantity": iceberg_quantity,
            "auction_number": auction_number, "market_protection": market_protection, "tag": tag,
        }.items():
            if v is not None:
                params[k] = v
        resp = self._post("order.place", url_args={"variety": variety}, params=params)
        return resp.get("order_id", resp)

    def place_autoslice_order(self, variety: str, **kwargs) -> List[str]:
        """Place an order that is auto-sliced by Kite into multiple child orders."""
        resp = self._post("order.place.autoslice", url_args={"variety": variety}, params=kwargs)
        return resp

    def modify_order(
        self,
        variety: str,
        order_id: str,
        quantity: Optional[int] = None,
        price: Optional[float] = None,
        order_type: Optional[str] = None,
        validity: Optional[str] = None,
        disclosed_quantity: Optional[int] = None,
        trigger_price: Optional[float] = None,
        parent_order_id: Optional[str] = None,
    ) -> str:
        """Modify a pending order. Returns order_id."""
        params: Dict[str, Any] = {"variety": variety, "order_id": order_id}
        for k, v in {
            "quantity": quantity, "price": price, "order_type": order_type,
            "validity": validity, "disclosed_quantity": disclosed_quantity,
            "trigger_price": trigger_price, "parent_order_id": parent_order_id,
        }.items():
            if v is not None:
                params[k] = v
        resp = self._put("order.modify", url_args={"variety": variety, "order_id": order_id}, params=params)
        return resp.get("order_id", resp)

    def cancel_order(self, variety: str, order_id: str, parent_order_id: Optional[str] = None) -> str:
        """Cancel a pending order. Returns order_id."""
        params = {}
        if parent_order_id:
            params["parent_order_id"] = parent_order_id
        resp = self._delete("order.cancel", url_args={"variety": variety, "order_id": order_id}, params=params)
        return resp.get("order_id", resp)

    def exit_order(self, variety: str, order_id: str, parent_order_id: Optional[str] = None) -> str:
        """Exit a CO/BO order. Alias for cancel_order."""
        return self.cancel_order(variety, order_id, parent_order_id)

    # ── Portfolio ────────────────────────────────────────────────────────────

    def holdings(self) -> List[Dict[str, Any]]:
        """Retrieve the list of long-term equity holdings."""
        return self._get("portfolio.holdings")

    def holdings_mf(self) -> List[Dict[str, Any]]:
        """Retrieve MF holdings from the Kite frontend endpoint (non-official)."""
        return self._get("portfolio.holdings.mf")

    def holdings_all(self) -> List[Dict[str, Any]]:
        """Retrieve all holdings (equity + MF) from the Kite frontend endpoint."""
        return self._get("portfolio.holdings.all")

    def get_auction_instruments(self) -> List[Dict[str, Any]]:
        """Retrieve instruments available for auction trading."""
        return self._get("portfolio.holdings.auction")

    def positions(self) -> Dict[str, List[Dict[str, Any]]]:
        """
        Retrieve day and net positions.

        Returns dict with keys 'net' and 'day'.
        """
        return self._get("portfolio.positions")

    def convert_position(
        self,
        exchange: str,
        tradingsymbol: str,
        transaction_type: str,
        position_type: str,
        quantity: int,
        old_product: str,
        new_product: str,
    ) -> bool:
        """
        Convert product type of an open position (e.g., MIS → CNC).

        Args:
            position_type: 'day' or 'overnight'

        Returns:
            True on success.
        """
        return self._put("portfolio.positions.convert", params={
            "exchange":         exchange,
            "tradingsymbol":    tradingsymbol,
            "transaction_type": transaction_type,
            "position_type":    position_type,
            "quantity":         quantity,
            "old_product":      old_product,
            "new_product":      new_product,
        })

    # ── Quotes & Market Data ─────────────────────────────────────────────────

    def quote(self, *instruments: str) -> Dict[str, Any]:
        """
        Retrieve full market quotes for one or more instruments.

        Args:
            instruments: Exchange:symbol strings, e.g. "NSE:INFY", "BSE:RELIANCE"

        Returns:
            Dict keyed by instrument string with full OHLC, depth, OI, etc.
        """
        return self._get("market.quote", params={"i": list(instruments)})

    def ohlc(self, *instruments: str) -> Dict[str, Any]:
        """Retrieve OHLC + LTP for instruments. Lighter than full quote."""
        return self._get("market.quote.ohlc", params={"i": list(instruments)})

    def ltp(self, *instruments: str) -> Dict[str, Any]:
        """Retrieve only the Last Traded Price for instruments. Lightest quote."""
        return self._get("market.quote.ltp", params={"i": list(instruments)})

    def historical_data(
        self,
        instrument_token: int,
        from_date: str,
        to_date: str,
        interval: str,
        continuous: bool = False,
        oi: bool = False,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve historical OHLCV candle data for an instrument.

        Args:
            instrument_token: Numeric token from instruments master
            from_date:  'YYYY-MM-DD' or 'YYYY-MM-DD HH:MM:SS'
            to_date:    'YYYY-MM-DD' or 'YYYY-MM-DD HH:MM:SS'
            interval:   minute, 3minute, 5minute, 10minute, 15minute, 30minute,
                        60minute, day, week, month
            continuous: If True, returns continuous futures data
            oi:         If True, includes open interest in response

        Returns:
            List of dicts: {date, open, high, low, close, volume[, oi]}
        """
        params = {
            "from":       from_date,
            "to":         to_date,
            "continuous": 1 if continuous else 0,
            "oi":         1 if oi else 0,
        }
        raw = self._get(
            "market.historical",
            url_args={"instrument_token": instrument_token, "interval": interval},
            params=params,
        )
        candles = raw.get("candles", raw) if isinstance(raw, dict) else raw
        result = []
        for c in candles:
            entry: Dict[str, Any] = {
                "date":   dateutil.parser.parse(c[0]) if isinstance(c[0], str) else c[0],
                "open":   c[1], "high": c[2], "low": c[3],
                "close":  c[4], "volume": c[5],
            }
            if len(c) > 6:
                entry["oi"] = c[6]
            result.append(entry)
        return result

    def trigger_range(self, transaction_type: str, *instruments: str) -> Dict[str, Any]:
        """Get trigger range for SL/SL-M orders."""
        return self._get("market.trigger_range",
                         url_args={"transaction_type": transaction_type.lower()},
                         params={"i": list(instruments)})

    def market_margins(self, segment: str) -> Dict[str, Any]:
        """Get margin requirements for a market segment ('equity' or 'commodity')."""
        return self._get("market.margins", url_args={"segment": segment})

    # ── Instruments Master ───────────────────────────────────────────────────

    def instruments(self, exchange: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        Download the instruments master CSV and return as a list of dicts.
        Fetches directly from api.kite.trade (no auth required).

        Args:
            exchange: Optional exchange filter (NSE, BSE, NFO, MCX, etc.)
        """
        url = _INSTRUMENTS_URL
        if exchange:
            url = f"{_INSTRUMENTS_URL}/{exchange}"
        r = self.reqsession.get(url, timeout=self.timeout)
        return self._parse_instruments(r.text)

    def mf_instruments(self) -> List[Dict[str, Any]]:
        """Download the MF instruments master CSV."""
        raw = self._get("mf.instruments")
        if isinstance(raw, bytes):
            return self._parse_mf_instruments(raw.decode("utf-8"))
        return raw

    # ── GTT Orders ───────────────────────────────────────────────────────────

    def get_gtts(self) -> List[Dict[str, Any]]:
        """Retrieve all GTT (Good Till Triggered) orders."""
        return self._get("gtt")

    def get_gtt(self, trigger_id: int) -> Dict[str, Any]:
        """Retrieve details of a single GTT trigger."""
        return self._get("gtt.info", url_args={"trigger_id": trigger_id})

    def place_gtt(
        self,
        trigger_type: str,
        tradingsymbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Place a new GTT order.

        Args:
            trigger_type:   'single' or 'two-leg' (OCO)
            tradingsymbol:  e.g. "INFY"
            exchange:       e.g. "NSE"
            trigger_values: List of trigger prices. Single = [price], OCO = [sl_price, target_price]
            last_price:     Current LTP of the instrument
            orders:         List of order dicts with keys:
                            transaction_type, quantity, product, order_type, price

        Returns:
            dict with trigger_id
        """
        condition = {
            "exchange":        exchange,
            "tradingsymbol":   tradingsymbol,
            "trigger_values":  trigger_values,
            "last_price":      last_price,
        }
        return self._post("gtt.place", params={
            "type":      trigger_type,
            "condition": json.dumps(condition),
            "orders":    json.dumps(orders),
        })

    def modify_gtt(
        self,
        trigger_id: int,
        trigger_type: str,
        tradingsymbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Modify an existing GTT trigger."""
        condition = {
            "exchange":       exchange,
            "tradingsymbol":  tradingsymbol,
            "trigger_values": trigger_values,
            "last_price":     last_price,
        }
        return self._put("gtt.modify", url_args={"trigger_id": trigger_id}, params={
            "type":      trigger_type,
            "condition": json.dumps(condition),
            "orders":    json.dumps(orders),
        })

    def delete_gtt(self, trigger_id: int) -> Dict[str, Any]:
        """Delete a GTT trigger."""
        return self._delete("gtt.delete", url_args={"trigger_id": trigger_id})

    # ── Mutual Funds ─────────────────────────────────────────────────────────

    def mf_holdings(self) -> List[Dict[str, Any]]:
        """Retrieve all mutual fund holdings."""
        return self._get("mf.holdings")

    def mf_orders(self, order_id: Optional[str] = None) -> Any:
        """
        Retrieve MF orders.

        Args:
            order_id: If provided, returns history of that specific MF order.
        """
        if order_id:
            return self._get("mf.order.info", url_args={"order_id": order_id})
        return self._get("mf.orders")

    def place_mf_order(
        self,
        tradingsymbol: str,
        transaction_type: str,
        quantity: Optional[float] = None,
        amount: Optional[float] = None,
        tag: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Place a mutual fund purchase or redemption order.

        Args:
            tradingsymbol:    MF scheme symbol (from mf_instruments)
            transaction_type: 'BUY' or 'SELL'
            quantity:         Units to redeem (for SELL)
            amount:           Amount in INR to invest (for BUY)
            tag:              Optional tag for order tracking
        """
        params: Dict[str, Any] = {
            "tradingsymbol":    tradingsymbol,
            "transaction_type": transaction_type,
        }
        if quantity is not None:
            params["quantity"] = quantity
        if amount is not None:
            params["amount"] = amount
        if tag is not None:
            params["tag"] = tag
        return self._post("mf.order.place", params=params)

    def cancel_mf_order(self, order_id: str) -> Dict[str, Any]:
        """Cancel a pending MF order."""
        return self._delete("mf.order.cancel", url_args={"order_id": order_id})

    def mf_sips(self, sip_id: Optional[str] = None) -> Any:
        """
        Retrieve all SIPs, or info for a specific SIP.

        Args:
            sip_id: If provided, returns info for that specific SIP.
        """
        if sip_id:
            return self._get("mf.sip.info", url_args={"sip_id": sip_id})
        return self._get("mf.sips")

    def place_mf_sip(
        self,
        tradingsymbol: str,
        amount: float,
        instalments: int,
        frequency: str,
        initial_amount: Optional[float] = None,
        instalment_day: Optional[int] = None,
        tag: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Start a new SIP.

        Args:
            tradingsymbol: MF scheme symbol
            amount:        Instalment amount in INR
            instalments:   Number of instalments (-1 for perpetual)
            frequency:     'weekly', 'monthly', 'quarterly'
            initial_amount: Optional lumpsum for first instalment
            instalment_day: Day of month (1-28) for monthly SIP
            tag:           Optional tag
        """
        params: Dict[str, Any] = {
            "tradingsymbol": tradingsymbol,
            "amount":        amount,
            "instalments":   instalments,
            "frequency":     frequency,
        }
        if initial_amount is not None:
            params["initial_amount"] = initial_amount
        if instalment_day is not None:
            params["instalment_day"] = instalment_day
        if tag is not None:
            params["tag"] = tag
        return self._post("mf.sip.place", params=params)

    def modify_mf_sip(
        self,
        sip_id: str,
        amount: Optional[float] = None,
        status: Optional[str] = None,
        instalments: Optional[int] = None,
        frequency: Optional[str] = None,
        instalment_day: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Modify an existing SIP.

        Args:
            status: 'active' or 'paused'
        """
        params: Dict[str, Any] = {}
        if amount is not None:
            params["amount"] = amount
        if status is not None:
            params["status"] = status
        if instalments is not None:
            params["instalments"] = instalments
        if frequency is not None:
            params["frequency"] = frequency
        if instalment_day is not None:
            params["instalment_day"] = instalment_day
        return self._put("mf.sip.modify", url_args={"sip_id": sip_id}, params=params)

    def cancel_mf_sip(self, sip_id: str) -> Dict[str, Any]:
        """Cancel an active SIP."""
        return self._delete("mf.sip.cancel", url_args={"sip_id": sip_id})

    # ── Margin Computation ───────────────────────────────────────────────────

    def order_margins(self, params: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Calculate margins required for a list of orders.

        Args:
            params: List of order dicts with keys:
                    exchange, tradingsymbol, transaction_type, variety,
                    product, order_type, quantity, price, trigger_price

        Returns:
            List of margin detail dicts per order.
        """
        return self._post("order.margins", params=params, is_json=True)

    def basket_order_margins(
        self,
        params: List[Dict[str, Any]],
        consider_positions: bool = True,
        mode: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Calculate total margins for a basket of orders including benefits.

        Args:
            params:              List of order dicts (same as order_margins)
            consider_positions:  Include existing positions in margin calculation
            mode:                'compact' for summary-only response

        Returns:
            Dict with initial, exposure, span, option_premium, etc.
        """
        return self._post(
            "order.margins.basket",
            params=params,
            is_json=True,
            query_params={"consider_positions": consider_positions, "mode": mode},
        )

    def virtual_contract_note(self, params: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Get detailed charges (brokerage, STT, stamp duty, etc.) for a list of orders.

        Args:
            params: List of order dicts with transaction_type, quantity, price,
                    product, variety, exchange, tradingsymbol, order_type

        Returns:
            List of charge breakdown dicts per order.
        """
        return self._post("order.contract_note", params=params, is_json=True)

    # ── Ticker (WebSocket) ───────────────────────────────────────────────────

    def get_ticker(self) -> "Any":
        """
        Return a configured KiteTicker instance for live market data.
        Uses the enctoken for authentication via wss://ws.zerodha.com.

        Returns:
            KiteTicker instance (from kiteconnect package)

        Usage:
            ticker = session.get_ticker()
            ticker.on_ticks = my_tick_handler
            ticker.connect(threaded=True)
            ticker.subscribe([738561])
            ticker.set_mode(ticker.MODE_FULL, [738561])
        """
        if not self.enc_token or not self.user_id:
            raise TokenException("Not authenticated. Call login() first.")
        socket_url = (
            f"wss://ws.zerodha.com/?api_key=kitefront"
            f"&user_id={quote(str(self.user_id), safe='')}"
            f"&enctoken={quote(self.enc_token, safe='')}"
            f"&uid={int(time.time() * 1000)}"
            f"&user-agent=kite3-web&version=3.0.0"
        )
        try:
            from kiteconnect import KiteTicker
            ticker = KiteTicker(
                api_key="kitefront",
                access_token=self.enc_token,
                root="wss://ws.zerodha.com",
            )
            ticker.socket_url = socket_url
            return ticker
        except ImportError:
            return _PureKiteTicker(socket_url=socket_url)

    # ── Internal HTTP helpers ────────────────────────────────────────────────

    def _custom_headers(self) -> Dict[str, str]:
        h: Dict[str, str] = {
            "X-Kite-Version": "2.9.2",
            "Sec-Fetch-Site": "same-origin",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Dest": "empty",
            "Referer":        "https://kite.zerodha.com/dashboard",
        }
        if self.enc_token:
            h["Authorization"] = f"enctoken {self.enc_token}"
        if self.user_id:
            h["X-Kite-Userid"] = self.user_id
        return h

    def _build_url(self, route: str, url_args: Optional[Dict] = None) -> str:
        uri = _ROUTES[route]
        if url_args:
            uri = uri.format(**url_args)
        return urljoin(_KITE_BASE, _OMS_PREFIX + uri)

    def _request(
        self,
        method: str,
        route: str,
        url_args: Optional[Dict] = None,
        params: Optional[Any] = None,
        is_json: bool = False,
        query_params: Optional[Dict] = None,
    ) -> Any:
        url = self._build_url(route, url_args)
        headers = self._custom_headers()

        if method in ("GET", "DELETE"):
            query_params = params
            data_params = None
            json_params = None
        else:
            data_params = params if not is_json else None
            json_params = params if is_json else None

        if self.debug:
            log.debug(f"→ {method} {url}  params={params}")

        r = self.reqsession.request(
            method, url,
            json=json_params, data=data_params,
            params=query_params,
            headers=headers,
            timeout=self.timeout,
            allow_redirects=True,
        )

        if self.debug:
            log.debug(f"← {r.status_code} {r.content[:200]}")

        content_type = r.headers.get("content-type", "")
        if "json" in content_type:
            try:
                data = r.json()
            except ValueError:
                raise DataException(f"Could not parse JSON response: {r.content!r}")

            if data.get("status") == "error" or data.get("error_type"):
                if (
                    self.session_expiry_hook
                    and r.status_code == 403
                    and data.get("error_type") == "TokenException"
                ):
                    self.session_expiry_hook()
                raise from_error_type(
                    data.get("error_type", "GeneralException"),
                    data.get("message", "Unknown error"),
                    r.status_code,
                )
            return data.get("data", data)

        if "csv" in content_type:
            return r.content

        raise DataException(f"Unexpected content-type {content_type!r}: {r.content!r}")

    def _get(self, route: str, url_args=None, params=None) -> Any:
        return self._request("GET", route, url_args=url_args, params=params)

    def _post(self, route: str, url_args=None, params=None, is_json=False, query_params=None) -> Any:
        return self._request("POST", route, url_args=url_args, params=params,
                             is_json=is_json, query_params=query_params)

    def _put(self, route: str, url_args=None, params=None, is_json=False, query_params=None) -> Any:
        return self._request("PUT", route, url_args=url_args, params=params,
                             is_json=is_json, query_params=query_params)

    def _delete(self, route: str, url_args=None, params=None) -> Any:
        return self._request("DELETE", route, url_args=url_args, params=params)

    # ── CSV Parsers ──────────────────────────────────────────────────────────

    def _parse_instruments(self, data: str) -> List[Dict[str, Any]]:
        records = []
        reader = csv.DictReader(StringIO(data.strip()))
        for row in reader:
            try:
                row["instrument_token"] = int(row["instrument_token"])
                row["last_price"]       = float(row["last_price"])
                row["strike"]           = float(row["strike"])
                row["tick_size"]        = float(row["tick_size"])
                row["lot_size"]         = int(row["lot_size"])
                if row.get("expiry") and len(row["expiry"]) == 10:
                    row["expiry"] = dateutil.parser.parse(row["expiry"]).date()
            except (ValueError, KeyError):
                pass
            records.append(row)
        return records

    def _parse_mf_instruments(self, data: str) -> List[Dict[str, Any]]:
        records = []
        reader = csv.DictReader(StringIO(data.strip()))
        for row in reader:
            try:
                row["minimum_purchase_amount"]             = float(row.get("minimum_purchase_amount", 0))
                row["purchase_amount_multiplier"]          = float(row.get("purchase_amount_multiplier", 0))
                row["minimum_additional_purchase_amount"]  = float(row.get("minimum_additional_purchase_amount", 0))
                row["minimum_redemption_quantity"]         = float(row.get("minimum_redemption_quantity", 0))
                row["redemption_quantity_multiplier"]      = float(row.get("redemption_quantity_multiplier", 0))
                row["purchase_allowed"]  = bool(int(row.get("purchase_allowed", 0)))
                row["redemption_allowed"] = bool(int(row.get("redemption_allowed", 0)))
                row["last_price"]        = float(row.get("last_price", 0))
                if row.get("last_price_date") and len(row["last_price_date"]) == 10:
                    row["last_price_date"] = dateutil.parser.parse(row["last_price_date"]).date()
            except (ValueError, KeyError):
                pass
            records.append(row)
        return records


class _PureKiteTicker:
    """Pure-Python websocket-client fallback for KiteTicker when Twisted/kiteconnect is absent."""

    MODE_LTP = "ltp"
    MODE_QUOTE = "quote"
    MODE_FULL = "full"

    def __init__(self, socket_url: str):
        self.socket_url = socket_url
        self.on_ticks = None
        self.on_connect = None
        self.on_close = None
        self.on_error = None
        self.on_reconnect = None
        self.on_noreconnect = None
        self.on_order_update = None
        self._ws = None
        self._thread: Optional[threading.Thread] = None
        self._connected = False
        self._stop_flag = False

    def connect(self, threaded: bool = True) -> None:
        import websocket

        self._stop_flag = False

        def _on_open(ws):
            self._connected = True
            if self.on_connect:
                self.on_connect(self, {"status": "connected"})

        def _on_message(ws, data):
            if isinstance(data, (bytes, bytearray)) and len(data) > 2:
                ticks = self._parse_binary(bytes(data))
                if ticks and self.on_ticks:
                    self.on_ticks(self, ticks)
            elif isinstance(data, str) and data.startswith("{"):
                try:
                    msg = json.loads(data)
                    if msg.get("type") == "order" and self.on_order_update:
                        self.on_order_update(self, msg.get("data"))
                except Exception:
                    pass

        def _on_error(ws, err):
            if self.on_error:
                self.on_error(self, -1, str(err))

        def _on_close(ws, code, reason):
            self._connected = False
            if self.on_close:
                self.on_close(self, code or 1000, reason or "")

        self._ws = websocket.WebSocketApp(
            self.socket_url,
            on_open=_on_open,
            on_message=_on_message,
            on_error=_on_error,
            on_close=_on_close,
        )
        if threaded:
            self._thread = threading.Thread(target=self._ws.run_forever, kwargs={"ping_interval": 3, "ping_timeout": 2}, daemon=True)
            self._thread.start()
        else:
            self._ws.run_forever(ping_interval=3, ping_timeout=2)

    def stop(self) -> None:
        self._stop_flag = True
        self._connected = False
        if self._ws:
            try:
                self._ws.close()
            except Exception:
                pass

    def close(self) -> None:
        self.stop()

    def is_connected(self) -> bool:
        return bool(self._connected)

    def subscribe(self, instrument_tokens: List[int]) -> None:
        self._send_json({"a": "subscribe", "v": list(instrument_tokens)})

    def unsubscribe(self, instrument_tokens: List[int]) -> None:
        self._send_json({"a": "unsubscribe", "v": list(instrument_tokens)})

    def set_mode(self, mode: str, instrument_tokens: List[int]) -> None:
        self._send_json({"a": "mode", "v": [mode, list(instrument_tokens)]})

    def _send_json(self, payload: Dict[str, Any]) -> None:
        if self._ws and self._connected:
            try:
                self._ws.send(json.dumps(payload))
            except Exception:
                pass

    @staticmethod
    def _parse_binary(bin_data: bytes) -> List[Dict[str, Any]]:
        if len(bin_data) < 2:
            return []
        num_packets = struct.unpack(">H", bin_data[:2])[0]
        offset = 2
        packets: List[bytes] = []
        for _ in range(num_packets):
            if offset + 2 > len(bin_data):
                break
            pkt_len = struct.unpack(">H", bin_data[offset:offset + 2])[0]
            offset += 2
            if offset + pkt_len > len(bin_data):
                break
            packets.append(bin_data[offset:offset + pkt_len])
            offset += pkt_len

        ticks: List[Dict[str, Any]] = []
        for pkt in packets:
            if len(pkt) < 8:
                continue
            token = struct.unpack(">I", pkt[0:4])[0]
            divisor = 10000000.0 if (token & 0xFF) == 3 else (10000.0 if (token & 0xFF) == 6 else 100.0)
            tick: Dict[str, Any] = {
                "instrument_token": token,
                "last_price": struct.unpack(">i", pkt[4:8])[0] / divisor,
                "tradable": (token & 0xFF) != 9,
                "mode": "ltp",
            }
            if len(pkt) in (28, 32):
                tick["mode"] = "quote"
                tick["ohlc"] = {
                    "high": struct.unpack(">i", pkt[8:12])[0] / divisor,
                    "low": struct.unpack(">i", pkt[12:16])[0] / divisor,
                    "open": struct.unpack(">i", pkt[16:20])[0] / divisor,
                    "close": struct.unpack(">i", pkt[20:24])[0] / divisor,
                }
                tick["change"] = struct.unpack(">i", pkt[24:28])[0] / divisor
            elif len(pkt) >= 44:
                tick["mode"] = "quote"
                tick["last_traded_quantity"] = struct.unpack(">i", pkt[8:12])[0]
                tick["average_traded_price"] = struct.unpack(">i", pkt[12:16])[0] / divisor
                tick["volume_traded"] = struct.unpack(">i", pkt[16:20])[0]
                tick["total_buy_quantity"] = struct.unpack(">i", pkt[20:24])[0]
                tick["total_sell_quantity"] = struct.unpack(">i", pkt[24:28])[0]
                tick["ohlc"] = {
                    "open": struct.unpack(">i", pkt[28:32])[0] / divisor,
                    "high": struct.unpack(">i", pkt[32:36])[0] / divisor,
                    "low": struct.unpack(">i", pkt[36:40])[0] / divisor,
                    "close": struct.unpack(">i", pkt[40:44])[0] / divisor,
                }
                if len(pkt) >= 184:
                    tick["mode"] = "full"
                    tick["oi"] = struct.unpack(">i", pkt[48:52])[0]
                    tick["oi_day_high"] = struct.unpack(">i", pkt[52:56])[0]
                    tick["oi_day_low"] = struct.unpack(">i", pkt[56:60])[0]
                    buy_depth, sell_depth = [], []
                    pos = 64
                    for idx in range(10):
                        if pos + 12 > len(pkt):
                            break
                        qty, price_i, orders = struct.unpack(">iiH", pkt[pos:pos + 10])
                        pos += 12
                        entry = {"quantity": qty, "price": price_i / divisor, "orders": orders}
                        (buy_depth if idx < 5 else sell_depth).append(entry)
                    tick["depth"] = {"buy": buy_depth, "sell": sell_depth}
            ticks.append(tick)
        return ticks
