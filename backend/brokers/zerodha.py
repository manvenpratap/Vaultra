"""Zerodha broker client - full Kite v3 API coverage via kite_ext."""
from __future__ import annotations
from typing import List, Dict, Any, Optional
import datetime
import logging
import asyncio
import threading
import time
from enum import Enum
from .base import (
    BrokerClient, Holding, Position, Order, MarginInfo, Quote,
    OrderResponse, MFHolding, SIPItem,
    GTTOrder, Trade, MFOrder, Instrument, OHLCBar, PnLRecord, TradeRecord,
)

logger = logging.getLogger(__name__)

class ZerodhaAuthState(str, Enum):
    UNAUTHENTICATED = "UNAUTHENTICATED"
    AUTHENTICATING = "AUTHENTICATING"
    AUTHENTICATED = "AUTHENTICATED"
    EXPIRED = "EXPIRED"
    FAILED = "FAILED"

class ZerodhaClient(BrokerClient):
    def __init__(self, config: Any):
        self.config = config
        self.state = ZerodhaAuthState.UNAUTHENTICATED
        self._authenticated = False
        self.kite = None          # VaultraKiteSession instance after login
        self._console = None      # VaultraConsole instance after login (optional)
        self._lock = None
        self._last_auth_time = 0.0
        self._ticker = None
        self._ticker_lock = threading.Lock()
        self._ticker_connected = False
        self._ticker_subscribed: set[int] = set()
        self._ticker_ticks: Dict[int, Dict[str, Any]] = {}
        self._ticker_tick_event = threading.Event()
        self._token_cache: Dict[str, Dict[str, int]] = {}
        self._token_cache_ts: Dict[str, float] = {}

    @property
    def auth_lock(self) -> asyncio.Lock:
        if not hasattr(self, '_lock') or self._lock is None:
            self._lock = asyncio.Lock()
        return self._lock

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "zerodha"

    @property
    def is_authenticated(self) -> bool:
        return self.state == ZerodhaAuthState.AUTHENTICATED or self._authenticated

    async def authenticate(self) -> bool:
        """Authenticate using kite_ext VaultraKiteSession (enctoken / TOTP login) with guarded FSM transitions."""
        async with self.auth_lock:
            import time
            now = time.time()
            if self.state == ZerodhaAuthState.AUTHENTICATED and self.kite and (now - self._last_auth_time < 5.0):
                return True

            self.state = ZerodhaAuthState.AUTHENTICATING
            try:
                user_id    = self.config.user_id
                password   = getattr(self.config, "password", "")
                totp_secret = getattr(self.config, "totp_secret", "")

                if not user_id or not password or not totp_secret:
                    logger.warning(f"Zerodha credentials incomplete for {self.account_id}. kite will be None - live API calls unavailable.")
                    self.state = ZerodhaAuthState.FAILED
                    self._authenticated = False
                    return False

                def _login():
                    import pyotp
                    from kite_ext import VaultraKiteSession
                    # Generate real-time 6-digit TOTP code from stored Base32 secret
                    totp_code = pyotp.TOTP(totp_secret.upper().replace(" ", "")).now()
                    session = VaultraKiteSession()
                    session.login(user_id=user_id, password=password, totp_value=totp_code)
                    return session

                # Reset any prior KiteTicker connection without stopping the global Twisted reactor
                self._reset_ticker()
                self.kite = await asyncio.to_thread(_login)
                self.state = ZerodhaAuthState.AUTHENTICATED
                self._authenticated = True
                self._last_auth_time = time.time()
                logger.info(f"kite_ext: Successfully authenticated Zerodha account {user_id} via local encrypted TOTP secret.")

                # Register expiry hook if supported
                if hasattr(self.kite, "set_session_expiry_hook"):
                    def _on_expiry():
                        self.state = ZerodhaAuthState.EXPIRED
                        self._authenticated = False
                    self.kite.set_session_expiry_hook(_on_expiry)

                # Attempt Console session for backoffice APIs (non-fatal)
                try:
                    from kite_ext import VaultraConsole
                    self._console = VaultraConsole(self.kite)
                    await asyncio.to_thread(self._console.login)
                    logger.info(f"kite_ext: Console session established for {user_id}")
                except Exception as ce:
                    logger.warning(f"kite_ext: Console session failed (P&L/tradebook unavailable): {ce}")
                    self._console = None

                return True
            except Exception as e:
                logger.error(f"Failed to authenticate Zerodha account {self.account_id}: {e}")
                self.state = ZerodhaAuthState.FAILED
                self._authenticated = False
                return False

    async def _execute_kite(self, op: Any, *args, **kwargs) -> Any:
        """Execute a kite call with automatic reauthentication on TokenException / session expiry."""
        if not self.is_authenticated or not self.kite:
            ok = await self.authenticate()
            if not ok or not self.kite:
                return None

        def _invoke():
            if callable(op):
                return op(*args, **kwargs)
            elif isinstance(op, str) and hasattr(self.kite, op):
                return getattr(self.kite, op)(*args, **kwargs)
            raise ValueError(f"Invalid kite operation: {op}")

        try:
            return await asyncio.to_thread(_invoke)
        except Exception as e:
            err_msg = str(e).lower()
            err_type = type(e).__name__
            if (
                "tokenexception" in err_type.lower()
                or "incorrect `api_key` or `access_token`" in err_msg
                or "token" in err_msg
                or "403" in err_msg
            ):
                logger.warning(f"Zerodha session expired for {self.account_id} ({e}). Triggering auto-reauthentication...")
                self.state = ZerodhaAuthState.EXPIRED
                self._authenticated = False
                reauth_ok = await self.authenticate()
                if reauth_ok and self.kite:
                    self.state = ZerodhaAuthState.AUTHENTICATED
                    self._authenticated = True
                    logger.info(f"Auto-reauthentication succeeded for {self.account_id}. Retrying operation...")
                    return await asyncio.to_thread(_invoke)
                else:
                    logger.error(f"Auto-reauthentication failed for {self.account_id}.")
            raise


    async def test_connection(self) -> tuple[bool, str]:
        user_id = self.config.user_id.strip()
        password = self.config.password.strip()
        totp_secret = self.config.totp_secret.strip()
        if not user_id or not password or not totp_secret:
            return False, "User ID, password, and TOTP secret are required."
        try:
            import pyotp
            from kite_ext import VaultraKiteSession
            totp = pyotp.TOTP(totp_secret.upper().replace(" ", "")).now()
            session = VaultraKiteSession()

            res = await asyncio.to_thread(session.login, user_id=user_id, password=password, totp_value=totp)
            if res:
                return True, f"Zerodha authentication successful for user {user_id}!"
            return False, "Zerodha login failed. Please check password and 2FA TOTP secret."
        except Exception as e:
            return False, f"Zerodha authentication error: {e}"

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
        if not self.is_authenticated and not (self.config.user_id and getattr(self.config, "password", "") and getattr(self.config, "totp_secret", "")):
            return OrderResponse(order_id="", status="REJECTED", message="Account unauthenticated")

        try:
            if self.kite or (self.config.user_id and getattr(self.config, "password", "")):
                from market_data.symbols import resolve_symbol_exchange
                is_amo = bool(kwargs.get("is_amo", False) or str(kwargs.get("variety", "")).strip().lower() == "amo")
                variety = "amo" if is_amo else str(kwargs.get("variety", "regular")).strip().lower()
                exchange, tradingsymbol = resolve_symbol_exchange(symbol, kwargs.get("exchange"))
                tx = tx_type.strip().upper()
                if tx not in ("BUY", "SELL"):
                    return OrderResponse(order_id="", status="REJECTED", message=f"Invalid transaction type: {tx_type}")
                ot = order_type.strip().upper()
                if ot not in ("MARKET", "LIMIT", "SL", "SL-M"):
                    return OrderResponse(order_id="", status="REJECTED", message=f"Invalid order type: {order_type}")
                prod = product.strip().upper()
                if prod not in ("CNC", "MIS", "NRML", "MTF"):
                    return OrderResponse(order_id="", status="REJECTED", message=f"Invalid product: {product}")

                order_price = price if ot in ("LIMIT", "SL") else None
                trig_price = trigger_price if (trigger_price > 0 or ot in ("SL", "SL-M")) else None
                placed_status = "OPEN" if is_amo else ("COMPLETE" if ot == "MARKET" else "OPEN")

                extra_kite_params: Dict[str, Any] = {}
                for opt_key in (
                    "validity", "validity_ttl", "disclosed_quantity",
                    "iceberg_legs", "iceberg_quantity", "auction_number",
                    "market_protection", "tag"
                ):
                    if kwargs.get(opt_key) is not None:
                        extra_kite_params[opt_key] = kwargs[opt_key]

                if kwargs.get("autoslice", False) and hasattr(self.kite, "place_autoslice_order"):
                    autoslice_extras = {
                        k: v for k, v in extra_kite_params.items()
                        if k in ("validity", "validity_ttl", "disclosed_quantity", "market_protection", "tag")
                    }
                    order_id = await self._execute_kite(
                        "place_autoslice_order",
                        variety=variety,
                        exchange=exchange,
                        tradingsymbol=tradingsymbol,
                        transaction_type=tx,
                        quantity=qty,
                        product=prod,
                        order_type=ot,
                        price=order_price,
                        trigger_price=trig_price,
                        **autoslice_extras
                    )
                    oid_str = ",".join(str(x) for x in order_id) if isinstance(order_id, (list, tuple)) else str(order_id)
                    return OrderResponse(order_id=oid_str, status=placed_status, message="Auto-sliced order submitted")

                order_id = await self._execute_kite(
                    "place_order",
                    variety=variety,
                    exchange=exchange,
                    tradingsymbol=tradingsymbol,
                    transaction_type=tx,
                    quantity=qty,
                    product=prod,
                    order_type=ot,
                    price=order_price,
                    trigger_price=trig_price,
                    **extra_kite_params
                )
                return OrderResponse(
                    order_id=str(order_id),
                    status=placed_status,
                    message="AMO order queued successfully" if is_amo else "Order submitted successfully"
                )
            else:
                return OrderResponse(order_id="", status="REJECTED", message=f"Zerodha session unavailable for {self.account_id}")
        except Exception as e:
            logger.error(f"Error placing Zerodha order for {self.account_id}: {e}")
            return OrderResponse(order_id="", status="REJECTED", message=str(e))

    async def cancel_order(
        self,
        order_id: str,
        variety: str = "regular",
        parent_order_id: Optional[str] = None,
        **kwargs: Any,
    ) -> bool:
        try:
            variety = kwargs.get("variety", variety)
            parent_order_id = kwargs.get("parent_order_id", parent_order_id)
            if kwargs.get("live_only") or not getattr(self.config, 'dev_mode', False):
                res = await self._execute_kite("cancel_order", variety=variety, order_id=order_id, parent_order_id=parent_order_id)
                return bool(res)
            logger.info(f"[DEV MODE] Cancelled Zerodha order {order_id} on {self.account_id}")
            return True
        except Exception as e:
            logger.error(f"Error cancelling Zerodha order {order_id} on {self.account_id}: {e}")
            raise

    async def modify_order(
        self,
        order_id: str,
        variety: str = "regular",
        quantity: Optional[int] = None,
        price: Optional[float] = None,
        order_type: Optional[str] = None,
        trigger_price: Optional[float] = None,
        validity: Optional[str] = None,
        parent_order_id: Optional[str] = None,
        **kwargs: Any,
    ) -> str:
        try:
            if not getattr(self.config, 'dev_mode', False):
                kite_kwargs = {
                    "variety": kwargs.get("variety", variety),
                    "order_id": order_id,
                    "quantity": kwargs.get("quantity", quantity),
                    "price": kwargs.get("price", price),
                    "order_type": kwargs.get("order_type", order_type),
                    "trigger_price": kwargs.get("trigger_price", trigger_price),
                    "validity": kwargs.get("validity", validity),
                    "parent_order_id": kwargs.get("parent_order_id", parent_order_id),
                    "disclosed_quantity": kwargs.get("disclosed_quantity"),
                }
                filtered_kwargs = {k: v for k, v in kite_kwargs.items() if v is not None}
                res = await self._execute_kite("modify_order", **filtered_kwargs)
                return str(res)
            logger.info(f"[DEV MODE] Modified Zerodha order {order_id} on {self.account_id}")
            return order_id
        except Exception as e:
            logger.error(f"Error modifying Zerodha order {order_id} on {self.account_id}: {e}")
            raise

    async def get_holdings(self) -> List[Holding]:
        try:
            raw_holdings = await self._execute_kite("holdings")
            if not raw_holdings:
                return []
            holdings = []
            for h in raw_holdings:
                qty = int(h.get("quantity", 0)) + int(h.get("t1_quantity", 0))
                if qty == 0:
                    continue
                avg_price = float(h.get("average_price", 0.0))
                last_price = float(h.get("last_price", 0.0))
                close_price = float(h.get("close_price") or 0.0)
                day_chg_raw = h.get("day_change")
                day_pct_raw = h.get("day_change_percentage")
                day_change = float(day_chg_raw) if day_chg_raw is not None else ((last_price - close_price) if close_price > 0 and last_price > 0 else 0.0)
                day_change_pct = float(day_pct_raw) if day_pct_raw is not None else (((day_change / close_price) * 100.0) if close_price > 0 else 0.0)
                pnl = float(h.get("pnl", 0.0))
                invested = qty * avg_price
                pnl_pct = (pnl / invested * 100) if invested > 0 else 0.0

                holdings.append(Holding(
                    symbol=h.get("tradingsymbol", ""),
                    qty=qty,
                    avg_price=avg_price,
                    current_price=last_price,
                    pnl=pnl,
                    pnl_pct=round(pnl_pct, 2),
                    broker=self.broker_name,
                    account_id=self.account_id,
                    close_price=close_price,
                    day_change=round(day_change, 2),
                    day_change_pct=round(day_change_pct, 2),
                ))
            return holdings
        except Exception as e:
            logger.error(f"Error fetching Zerodha holdings for {self.account_id}: {e}")
            return []

    async def get_mf_holdings(self) -> List[MFHolding]:
        try:
            raw_mf = await self._execute_kite("mf_holdings")
            if not raw_mf:
                return []
            mf_list = []
            for m in raw_mf:
                quantity = float(m.get("quantity", 0.0))
                if quantity == 0.0:
                    continue
                average_nav = float(m.get("average_price", 0.0))
                last_nav = float(m.get("last_price", 0.0))
                invested_amount = quantity * average_nav
                current_value = quantity * last_nav
                # Kite MF holdings API does not return a pnl field; derive it
                pnl = float(m.get("pnl", None) or (current_value - invested_amount))
                pnl_pct = (pnl / invested_amount * 100) if invested_amount > 0 else 0.0
                folio = str(m.get("folio", ""))

                raw_name = str(m.get("fund") or m.get("name") or m.get("scheme_name") or m.get("tradingsymbol") or "").strip()
                raw_sym = str(m.get("tradingsymbol") or m.get("symbol") or m.get("fund") or "").strip()

                mf_list.append(MFHolding(
                    fund_name=raw_name,
                    folio=folio,
                    quantity=quantity,
                    average_nav=average_nav,
                    last_nav=last_nav,
                    invested_amount=invested_amount,
                    current_value=current_value,
                    pnl=pnl,
                    pnl_pct=round(pnl_pct, 2),
                    broker=self.broker_name,
                    account_id=self.account_id,
                    tradingsymbol=raw_sym
                ))
            return mf_list
        except Exception as e:
            logger.error(f"Error fetching Zerodha MF holdings for {self.account_id}: {e}")
            return []

    async def get_sips(self) -> List[SIPItem]:
        """Fetch active SIP commitments for Zerodha account via Kite mf_sips()."""
        try:
            raw_sips = await self._execute_kite("mf_sips")
            if not raw_sips:
                return []
            logger.info(f"get_sips: received {len(raw_sips)} SIP records for {self.account_id}")
            sip_items = []
            for s in raw_sips:
                logger.debug(f"get_sips raw record: {s}")
                # In Kite mf_sips, 'fund' contains the human-readable scheme name,
                # while 'tradingsymbol' contains the scheme ISIN code (e.g. INF846K01EW2).
                fund_name = str(s.get("fund") or s.get("fund_name") or s.get("scheme_name") or s.get("name") or "").strip()
                tradingsymbol = str(s.get("tradingsymbol") or s.get("symbol") or s.get("isin") or "").strip()
                if not fund_name and tradingsymbol:
                    fund_name = tradingsymbol

                sip_items.append(SIPItem(
                    sip_id=str(s.get("sip_id", s.get("id", ""))),
                    fund_name=fund_name or "Mutual Fund SIP",
                    # Kite API field is 'instalment_amount' (single l)
                    installment_amount=float(s.get("instalment_amount") or s.get("amount", 0.0)),
                    frequency=str(s.get("frequency", "MONTHLY")).upper(),
                    # Kite API field is 'next_instalment'
                    next_trigger_date=str(s.get("next_instalment") or s.get("next_trigger_date") or ""),
                    status=str(s.get("status", "ACTIVE")).upper(),
                    completed_installments=int(s.get("completed_instalments") or s.get("completed_installments") or 0),
                    broker=self.broker_name,
                    account_id=self.account_id,
                    tradingsymbol=tradingsymbol
                ))
            return sip_items
        except Exception as e:
            logger.error(f"Error fetching Zerodha SIPs for {self.account_id}: {e}", exc_info=True)
            return []


    async def get_positions(self) -> List[Position]:
        try:
            pos_data = await self._execute_kite("positions")
            if not pos_data:
                return []
            net_positions = pos_data.get("net", [])
            positions = []
            for p in net_positions:
                qty = int(p.get("quantity", 0))
                if qty == 0:
                    continue
                avg_price = float(p.get("average_price", 0.0))
                current_price = float(p.get("last_price", 0.0))
                pnl = float(p.get("pnl", 0.0))

                positions.append(Position(
                    symbol=p.get("tradingsymbol", ""),
                    qty=qty,
                    avg_price=avg_price,
                    current_price=current_price,
                    pnl=pnl,
                    product=p.get("product", "MIS"),
                    broker=self.broker_name,
                    account_id=self.account_id
                ))
            return positions
        except Exception as e:
            logger.error(f"Error fetching Zerodha positions for {self.account_id}: {e}")
            return []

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
        """Convert position product type (e.g. MIS -> CNC)."""
        try:
            res = await self._execute_kite(
                "convert_position",
                exchange=exchange,
                tradingsymbol=tradingsymbol,
                transaction_type=transaction_type,
                position_type=position_type,
                quantity=quantity,
                old_product=old_product,
                new_product=new_product,
            )
            return bool(res)
        except Exception as e:
            logger.error(f"Error converting position for {self.account_id}: {e}")
            return False

    async def exit_positions(self, segment: Optional[str] = None, **kwargs: Any) -> Dict[str, Any]:
        """Square off open positions on Zerodha with emergency market protection."""
        positions = await self.get_positions()
        order_ids = []
        for pos in positions:
            if getattr(pos, "qty", 0) == 0:
                continue
            if segment:
                seg_clean = segment.upper()
                if seg_clean in ("FO", "NFO", "BFO", "NSE_FO", "BSE_FO") and getattr(pos, "product", "") not in ("NRML", "MIS"):
                    continue
                if seg_clean in ("EQ", "NSE_EQ") and getattr(pos, "product", "") not in ("MIS", "CNC"):
                    continue
            qty = getattr(pos, "qty", 0)
            tx_type = "SELL" if qty > 0 else "BUY"
            try:
                res = await self.place_order(
                    symbol=pos.symbol,
                    qty=abs(qty),
                    tx_type=tx_type,
                    order_type="MARKET",
                    product=getattr(pos, "product", "MIS"),
                    exchange=getattr(pos, "exchange", "NSE")
                )
                if getattr(res, "order_id", None):
                    order_ids.append(res.order_id)
            except Exception as e:
                logger.error(f"Error squaring off Zerodha position {pos.symbol}: {e}")
        return {
            "status": "success",
            "orders": order_ids,
            "message": f"Closed {len(order_ids)} open position(s)."
        }

    async def get_margins(self) -> MarginInfo:
        try:
            m = await self._execute_kite("margins")
            if not m:
                return MarginInfo(0.0, 0.0, 0.0, self.broker_name, self.account_id)
            eq = m.get("equity", {})
            avail = eq.get("available", {})
            live_bal = float(avail.get("live_balance", 0.0) or avail.get("cash", 0.0))
            util = eq.get("utilised", {})
            used_m = float(util.get("debits", 0.0))
            collateral = float(avail.get("collateral", 0.0))

            return MarginInfo(
                available_cash=live_bal,
                used_margin=used_m,
                total_collateral=collateral,
                broker=self.broker_name,
                account_id=self.account_id
            )
        except Exception as e:
            logger.error(f"Error fetching Zerodha margins for {self.account_id}: {e}")
            return MarginInfo(0.0, 0.0, 0.0, self.broker_name, self.account_id)

    async def get_order_book(self) -> List[Order]:
        try:
            orders = await self._execute_kite("orders")
            if not orders:
                return []
            res = []
            for o in orders:
                ts = o.get("order_timestamp") or o.get("exchange_timestamp")
                if isinstance(ts, str):
                    try:
                        ts = datetime.datetime.fromisoformat(ts.replace("Z", "+00:00"))
                    except Exception:
                        ts = datetime.datetime.now()
                elif not isinstance(ts, datetime.datetime):
                    ts = datetime.datetime.now()

                res.append(Order(
                    order_id=str(o.get("order_id", "")),
                    symbol=o.get("tradingsymbol", ""),
                    qty=int(o.get("quantity", 0)),
                    tx_type=str(o.get("transaction_type", "BUY")).upper(),
                    order_type=str(o.get("order_type", "LIMIT")).upper(),
                    product=str(o.get("product", "CNC")).upper(),
                    status=str(o.get("status", "OPEN")).upper(),
                    price=float(o.get("price", 0.0)),
                    trigger_price=float(o.get("trigger_price", 0.0)),
                    average_price=float(o.get("average_price", 0.0)),
                    filled_qty=int(o.get("filled_quantity", 0)),
                    status_message=str(o.get("status_message", "") or o.get("status_message_raw", "") or ""),
                    exchange_order_id=str(o.get("exchange_order_id", "") or ""),
                    account_id=self.account_id,
                    broker=self.broker_name,
                    timestamp=ts
                ))
            return res
        except Exception as e:
            logger.error(f"Error fetching Zerodha orders for {self.account_id}: {e}")
            return []

    def _reset_ticker(self) -> None:
        """Close the current KiteTicker WebSocket without stopping Twisted's global reactor."""
        with self._ticker_lock:
            t = self._ticker
            self._ticker = None
            self._ticker_connected = False
            self._ticker_subscribed.clear()
            self._ticker_ticks.clear()
        if t:
            try:
                t.close()
            except Exception:
                pass

    def _resolve_exchange_tokens_sync(self, exchange: str) -> Dict[str, int]:
        """Load and cache {TRADINGSYMBOL: instrument_token} map for an exchange."""
        now = time.time()
        cached = self._token_cache.get(exchange)
        if cached and (now - self._token_cache_ts.get(exchange, 0.0)) < 3600.0:
            return cached
        if not self.kite:
            return cached or {}
        try:
            rows = self.kite.instruments(exchange) or []
            sym_map: Dict[str, int] = {}
            for r in rows:
                tsym = str(r.get("tradingsymbol", "")).upper().strip()
                tok = r.get("instrument_token")
                if tsym and tok:
                    sym_map[tsym] = int(tok)
            if sym_map:
                self._token_cache[exchange] = sym_map
                self._token_cache_ts[exchange] = now
            return sym_map
        except Exception as e:
            logger.debug(f"Instrument token load failed for {exchange}: {e}")
            return cached or {}

    def _fetch_ticker_quotes_sync(self, resolved_pairs: List[tuple]) -> Dict[str, Quote]:
        """Lazy Kite WebSocket (MODE_FULL) quote & L2 depth fallback for enctoken sessions."""
        if not self.kite or not getattr(self.kite, "enc_token", None):
            return {}

        token_by_req: List[tuple] = []
        for orig_s, exch, sym in resolved_pairs:
            tok_map = self._resolve_exchange_tokens_sync(exch)
            tok = tok_map.get(sym.upper())
            if tok:
                token_by_req.append((orig_s, exch, sym, tok))

        if not token_by_req:
            return {}

        tokens = [item[3] for item in token_by_req]
        ticker_to_start = None
        newly_added: List[int] = []

        with self._ticker_lock:
            if self._ticker is None:
                ticker = self.kite.get_ticker()
                # KiteTicker runs callbacks on Twisted's daemon thread
                def _on_connect(ws, _resp):
                    with self._ticker_lock:
                        self._ticker_connected = True
                        sub = list(self._ticker_subscribed)
                    if sub:
                        ws.subscribe(sub)
                        ws.set_mode(ws.MODE_FULL, sub)

                def _on_ticks(_ws, ticks):
                    if not ticks:
                        return
                    with self._ticker_lock:
                        for tk in ticks:
                            itok = tk.get("instrument_token")
                            if itok is not None:
                                self._ticker_ticks[int(itok)] = tk
                    self._ticker_tick_event.set()

                def _on_close(_ws, _code, _reason):
                    with self._ticker_lock:
                        self._ticker_connected = False

                def _on_error(_ws, code, reason):
                    logger.debug(f"KiteTicker error ({self.account_id}): {code} {reason}")
                    with self._ticker_lock:
                        self._ticker_connected = False

                ticker.on_connect = _on_connect
                ticker.on_ticks = _on_ticks
                ticker.on_close = _on_close
                ticker.on_error = _on_error
                self._ticker = ticker
                ticker_to_start = ticker

            for tok in tokens:
                if tok not in self._ticker_subscribed:
                    self._ticker_subscribed.add(tok)
                    newly_added.append(tok)

            active_ticker = self._ticker
            is_conn = self._ticker_connected

        if ticker_to_start is not None:
            try:
                ticker_to_start.connect(threaded=True)
            except Exception as e:
                logger.debug(f"KiteTicker connect error ({self.account_id}): {e}")
                self._reset_ticker()
                return {}
        elif newly_added and active_ticker and is_conn:
            try:
                active_ticker.subscribe(newly_added)
                active_ticker.set_mode(active_ticker.MODE_FULL, newly_added)
            except Exception as e:
                logger.debug(f"KiteTicker subscribe error ({self.account_id}): {e}")

        # Wait briefly (<= 2.5s) if any requested token has no cached tick yet
        with self._ticker_lock:
            missing = [t for t in tokens if t not in self._ticker_ticks]
        if missing:
            deadline = time.time() + 2.5
            while time.time() < deadline:
                self._ticker_tick_event.clear()
                with self._ticker_lock:
                    if all(t in self._ticker_ticks for t in tokens):
                        break
                self._ticker_tick_event.wait(timeout=0.25)

        result: Dict[str, Quote] = {}
        with self._ticker_lock:
            for orig_s, _exch, sym, tok in token_by_req:
                tk = self._ticker_ticks.get(tok)
                if not tk:
                    continue
                ltp = float(tk.get("last_price", 0.0) or 0.0)
                ohlc = tk.get("ohlc", {}) or {}
                close_p = float(ohlc.get("close", 0.0) or 0.0)
                raw_chg = tk.get("change")
                if raw_chg is not None:
                    chg_pct = float(raw_chg)
                elif close_p > 0:
                    chg_pct = ((ltp - close_p) / close_p) * 100.0
                else:
                    chg_pct = 0.0

                q_obj = Quote(
                    symbol=sym.upper(),
                    ltp=ltp,
                    open=float(ohlc.get("open", 0.0) or 0.0),
                    high=float(ohlc.get("high", 0.0) or 0.0),
                    low=float(ohlc.get("low", 0.0) or 0.0),
                    close=close_p,
                    volume=int(tk.get("volume_traded", 0) or tk.get("volume", 0) or 0),
                    change_pct=round(chg_pct, 2),
                    depth=tk.get("depth"),
                    buy_quantity=int(tk.get("total_buy_quantity", 0) or 0),
                    sell_quantity=int(tk.get("total_sell_quantity", 0) or 0),
                )
                result[sym.upper()] = q_obj
                orig_u = orig_s.split(":")[-1].upper()
                if orig_u and orig_u not in result:
                    result[orig_u] = q_obj
        return result

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        if not symbols:
            return {}
        from market_data.symbols import resolve_symbol_exchange

        resolved_pairs = [(s, *resolve_symbol_exchange(s)) for s in symbols]
        nse_symbols = [f"{exch}:{sym}" for _, exch, sym in resolved_pairs]
        result: Dict[str, Quote] = {}
        try:
            raw_quotes = await self._execute_kite("quote", *nse_symbols)
            if raw_quotes:
                for orig_s, _, base_sym in resolved_pairs:
                    matched_key = next((k for k in raw_quotes if k.split(":")[-1].upper() == base_sym), None)
                    if matched_key and matched_key in raw_quotes:
                        q = raw_quotes[matched_key]
                        ltp = float(q.get("last_price", 0.0))
                        ohlc = q.get("ohlc", {})
                        open_p = float(ohlc.get("open", 0.0))
                        high_p = float(ohlc.get("high", 0.0))
                        low_p  = float(ohlc.get("low", 0.0))
                        close_p = float(ohlc.get("close", 0.0))
                        chg_pct = ((ltp - close_p) / close_p * 100) if close_p > 0 else 0.0
                        q_obj = Quote(
                            symbol=base_sym, ltp=ltp,
                            open=open_p, high=high_p, low=low_p, close=close_p,
                            volume=int(q.get("volume", 0)),
                            change_pct=round(chg_pct, 2),
                            depth=q.get("depth"),
                            buy_quantity=int(q.get("buy_quantity", 0)),
                            sell_quantity=int(q.get("sell_quantity", 0)),
                            lower_circuit_limit=float(q.get("lower_circuit_limit", 0.0)),
                            upper_circuit_limit=float(q.get("upper_circuit_limit", 0.0))
                        )
                        result[base_sym] = q_obj
                        orig_u = orig_s.split(":")[-1].upper()
                        if orig_u and orig_u not in result:
                            result[orig_u] = q_obj
        except Exception as e:
            logger.debug(f"Kite REST quote unavailable for {self.account_id} ({e}); falling back to KiteTicker MODE_FULL")

        missing_pairs = [p for p in resolved_pairs if p[2] not in result and p[0].split(":")[-1].upper() not in result]
        if missing_pairs and self.is_authenticated and self.kite:
            ticker_quotes = await asyncio.to_thread(self._fetch_ticker_quotes_sync, missing_pairs)
            result.update(ticker_quotes)
        return result

    # ── Extended capabilities via kite_ext ───────────────────────────────────

    async def get_gtt_orders(self) -> List[GTTOrder]:
        """Retrieve all GTT (Good Till Triggered) orders."""
        try:
            raw = await self._execute_kite("get_gtts")
            if not raw:
                return []
            return [GTTOrder.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching GTT orders for {self.account_id}: {e}")
            return []

    async def place_gtt(
        self,
        trigger_type: str,
        symbol: str,
        exchange: str,
        trigger_values: List[float],
        last_price: float,
        orders: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Place a GTT order on Zerodha Kite."""
        res = await self._execute_kite(
            "place_gtt",
            trigger_type,
            symbol,
            exchange,
            trigger_values,
            last_price,
            orders,
        )
        return res if isinstance(res, dict) else {"trigger_id": res}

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
        """Modify an active GTT order on Zerodha Kite."""
        int_id = int(trigger_id) if str(trigger_id).isdigit() else trigger_id
        res = await self._execute_kite(
            "modify_gtt",
            int_id,
            trigger_type,
            symbol,
            exchange,
            trigger_values,
            last_price,
            orders,
        )
        return res if isinstance(res, dict) else {"trigger_id": res}

    async def delete_gtt(self, trigger_id: Any) -> bool:
        """Cancel an active GTT order on Zerodha Kite."""
        int_id = int(trigger_id) if str(trigger_id).isdigit() else trigger_id
        await self._execute_kite("delete_gtt", int_id)
        return True

    async def get_trades(self) -> List[Trade]:
        """Retrieve all executed trades for today."""
        try:
            raw = await self._execute_kite("trades")
            if not raw:
                return []
            return [Trade.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching trades for {self.account_id}: {e}")
            return []

    async def get_order_trades(self, order_id: str) -> List[Trade]:
        """Retrieve all fills for a specific order."""
        try:
            raw = await self._execute_kite("order_trades", order_id)
            if not raw:
                return []
            return [Trade.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching order trades for order {order_id}: {e}")
            return []

    async def get_mf_orders(self) -> List[MFOrder]:
        """Retrieve all mutual fund orders."""
        try:
            raw = await self._execute_kite("mf_orders")
            if not raw:
                return []
            return [MFOrder.from_kite(r, self.broker_name, self.account_id) for r in (raw or [])]
        except Exception as e:
            logger.error(f"Error fetching MF orders for {self.account_id}: {e}")
            return []

    async def get_historical_data(
        self,
        instrument_token: int,
        from_date: str,
        to_date: str,
        interval: str = "day",
        continuous: bool = False,
        oi: bool = False,
    ) -> List[OHLCBar]:
        """Retrieve historical OHLCV candle data for an instrument."""
        try:
            candles = await self._execute_kite(
                "historical_data",
                instrument_token, from_date, to_date, interval, continuous, oi
            )
            if not candles:
                return []
            return [
                OHLCBar(
                    date=c["date"], open=c["open"], high=c["high"],
                    low=c["low"], close=c["close"], volume=c["volume"],
                    oi=c.get("oi", 0)
                )
                for c in candles
            ]
        except Exception as e:
            logger.error(f"Error fetching historical data for token {instrument_token}: {e}")
            return []

    async def get_ltp(self, symbols: List[str]) -> Dict[str, float]:
        """Retrieve Last Traded Price for instruments, using Kite /margins/orders fallback for F&O options on enctoken sessions."""
        if not symbols:
            return {}
        from market_data.symbols import resolve_symbol_exchange, get_lot_size

        resolved_pairs = [(s, *resolve_symbol_exchange(s)) for s in symbols]
        nse_symbols = [f"{exch}:{sym}" for _, exch, sym in resolved_pairs]
        prices: Dict[str, float] = {}
        try:
            raw = await self._execute_kite("ltp", *nse_symbols)
            if isinstance(raw, dict):
                for orig_s, exch, sym in resolved_pairs:
                    item = raw.get(f"{exch}:{sym}") or next(
                        (v for k, v in raw.items() if k.split(":")[-1].upper() == sym),
                        None,
                    )
                    if item and float(item.get("last_price", 0.0) or 0.0) > 0:
                        px = float(item["last_price"])
                        prices[sym] = px
                        prices[f"{exch}:{sym}"] = px
        except Exception as e:
            logger.debug(f"Kite ltp endpoint unavailable for {self.account_id} ({e}); checking F&O margin quote fallback")

        # On Kite Web enctoken sessions, /oms/quote/ltp returns 400 Bad Request, whereas /oms/margins/orders returns exact live option LTP.
        missing_fno = [
            (orig_s, exch, sym)
            for orig_s, exch, sym in resolved_pairs
            if exch in ("NFO", "BFO") and sym not in prices and (sym.endswith("CE") or sym.endswith("PE"))
        ]
        if missing_fno:
            margin_reqs = []
            req_meta = []
            for _, exch, sym in missing_fno:
                lot_sz = max(1, get_lot_size(sym))
                margin_reqs.append({
                    "exchange": exch,
                    "tradingsymbol": sym,
                    "transaction_type": "BUY",
                    "variety": "regular",
                    "product": "MIS",
                    "order_type": "MARKET",
                    "quantity": lot_sz,
                    "price": 0,
                    "trigger_price": 0,
                })
                req_meta.append((exch, sym, lot_sz))
            margins = await self.get_order_margins(margin_reqs)
            for idx, m in enumerate(margins or []):
                if idx >= len(req_meta):
                    break
                exch, sym, lot_sz = req_meta[idx]
                prem = float(m.get("option_premium") or m.get("total") or 0.0)
                if prem > 0 and lot_sz > 0:
                    ltp = round(prem / lot_sz, 2)
                    prices[sym] = ltp
                    prices[f"{exch}:{sym}"] = ltp
        return prices

    async def get_ohlc(self, symbols: List[str]) -> Dict[str, Any]:
        """Retrieve OHLC + LTP for a list of instruments."""
        if not symbols:
            return {}
        try:
            nse_symbols = [s if ":" in s else f"NSE:{s.upper()}" for s in symbols]
            raw = await self._execute_kite("ohlc", *nse_symbols)
            if not raw:
                return {}
            return {k.split(":")[-1]: v for k, v in raw.items()}
        except Exception as e:
            logger.error(f"Error fetching OHLC for {self.account_id}: {e}")
            return {}

    async def get_instruments(
        self, exchange: Optional[str] = None
    ) -> List[Instrument]:
        """Download the instruments master (optionally filtered by exchange)."""
        try:
            raw = await self._execute_kite("instruments", exchange)
            if not raw:
                return []
            return [Instrument.from_kite(r) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching instruments: {e}")
            return []

    async def get_order_margins(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Calculate margins required for a list of orders."""
        try:
            res = await self._execute_kite("order_margins", orders)
            return res or []
        except Exception as e:
            logger.error(f"Error computing order margins: {e}")
            return []

    async def get_basket_margins(
        self, orders: List[Dict[str, Any]], consider_positions: bool = True
    ) -> Dict[str, Any]:
        """Calculate total basket margins including margin benefits."""
        try:
            res = await self._execute_kite(
                "basket_order_margins", orders, consider_positions
            )
            return res or {}
        except Exception as e:
            logger.error(f"Error computing basket margins: {e}")
            return {}

    async def get_virtual_contract_note(
        self, orders: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Get detailed charge breakdown (brokerage, STT, stamp duty, etc.) for orders."""
        try:
            res = await self._execute_kite("virtual_contract_note", orders)
            return res or []
        except Exception as e:
            logger.error(f"Error fetching virtual contract note: {e}")
            return []

    async def get_auction_instruments(self) -> List[Dict[str, Any]]:
        """Retrieve instruments available for exchange auction trading from Kite."""
        try:
            res = await self._execute_kite("get_auction_instruments")
            return res or []
        except Exception as e:
            logger.debug(f"Kite auction instruments info for {self.account_id}: {e}")
            return []

    # ── Console (Backoffice) APIs ─────────────────────────────────────────────

    def _ensure_console(self) -> Optional[Any]:
        """Ensure authenticated Zerodha Console session is available."""
        if not self._console:
            try:
                from kite_ext import VaultraConsole
                self._console = VaultraConsole(self.kite)
                self._console.login()
            except Exception as ce:
                logger.warning(f"Console session not available: {ce}")
                return None
        if self._console and not getattr(self._console, "is_authenticated", False):
            try:
                self._console.login()
            except Exception as ce:
                logger.warning(f"Console session login failed: {ce}")
        return self._console

    async def get_pnl_report(
        self, from_date: str, to_date: str, segment: Optional[str] = None
    ) -> List[PnLRecord]:
        console = self._ensure_console()
        if not console:
            return []
        try:
            raw = await asyncio.to_thread(
                console.pnl, from_date=from_date, to_date=to_date, segment=segment
            )
            results = []
            def _f(val):
                if val is None:
                    return 0.0
                try:
                    return float(val)
                except (ValueError, TypeError):
                    return 0.0

            for r in (raw or []):
                q = _f(r.get("quantity") or r.get("qty") or r.get("total_quantity"))
                bq = _f(r.get("buy_quantity") or r.get("buy_qty") or r.get("quantity_buy") or q)
                sq = _f(r.get("sell_quantity") or r.get("sell_qty") or r.get("quantity_sell") or q)

                results.append(PnLRecord(
                    tradingsymbol = r.get("tradingsymbol") or r.get("symbol") or "",
                    exchange      = r.get("exchange") or "NSE",
                    segment       = r.get("segment") or "EQ",
                    buy_qty       = bq,
                    buy_value     = _f(r.get("buy_value") or r.get("buy_amount")),
                    sell_qty      = sq,
                    sell_value    = _f(r.get("sell_value") or r.get("sell_amount")),
                    realized_pnl  = _f(r.get("realized_profit") if r.get("realized_profit") is not None else r.get("pnl") if r.get("pnl") is not None else r.get("realized_pnl")),
                    unrealized_pnl= _f(r.get("unrealized_profit") if r.get("unrealized_profit") is not None else r.get("unrealized_pnl")),
                    broker        = self.broker_name,
                    account_id    = self.account_id,
                ))

            return results
        except Exception as e:
            logger.error(f"Error fetching P&L report from Console: {e}")
            return []

    async def get_tradebook(
        self, from_date: str, to_date: str, segment: Optional[str] = None
    ) -> List[TradeRecord]:
        """Fetch full tradebook from Zerodha Console. Requires Console session."""
        console = self._ensure_console()
        if not console:
            return []

        segments_to_query = [segment.upper()] if (segment and segment.upper() != 'ALL') else ['EQ', 'FO', 'MF']

        async def _fetch_seg(seg: str):
            try:
                res = await asyncio.to_thread(
                    console.tradebook, from_date=from_date, to_date=to_date, segment=seg
                )
                if isinstance(res, dict):
                    return res.get("result", [])
                return res if isinstance(res, list) else []
            except Exception as se:
                logger.debug(f"Console tradebook info for segment {seg}: {se}")
                return []

        seg_results = await asyncio.gather(*[_fetch_seg(s) for s in segments_to_query])
        raw_list = []
        for r_list in seg_results:
            raw_list.extend(r_list)

        results = []
        for r in raw_list:
            t_date = str(r.get("order_execution_time") or r.get("trade_date") or "").replace("T", " ")
            results.append(TradeRecord(
                trade_id      = str(r.get("trade_id") or r.get("id") or ""),
                order_id      = str(r.get("order_id") or ""),
                tradingsymbol = r.get("tradingsymbol") or r.get("symbol") or "",
                exchange      = r.get("exchange") or "NSE",
                segment       = r.get("segment") or "EQ",
                tx_type       = (r.get("trade_type") or r.get("transaction_type") or "BUY").upper(),
                quantity      = float(r.get("quantity") or r.get("qty") or 0.0),
                price         = float(r.get("price") or r.get("rate") or 0.0),
                trade_date    = t_date,
                product       = r.get("product") or "CNC",
                broker        = self.broker_name,
                account_id    = self.account_id,
            ))
        return results


    async def get_ledger(
        self, from_date: str, to_date: str, segment: Optional[str] = "EQ", **kwargs: Any
    ) -> List[Dict[str, Any]]:
        """Fetch account ledger from Zerodha Console. Requires Console session."""
        console = self._ensure_console()
        if not console:
            return []
        try:
            seg = (segment or "EQ").strip()
            raw = await asyncio.to_thread(
                console.ledger, from_date=from_date, to_date=to_date, segment=seg
            )
            if not raw:
                return []

            # Zerodha Console returns {"state": "SUCCESS", "result": {"breakdown": [...], "opening_balance": ...}}
            items = []
            if isinstance(raw, dict):
                result_data = raw.get("result", {})
                if isinstance(result_data, dict):
                    items = result_data.get("breakdown", [])
                elif isinstance(result_data, list):
                    items = result_data
                elif "breakdown" in raw:
                    items = raw["breakdown"]
            elif isinstance(raw, list):
                items = raw

            results = []
            for it in (items or []):
                d_val = float(it.get("debit") or 0.0)
                c_val = float(it.get("credit") or 0.0)
                bal = float(it.get("net_balance") if it.get("net_balance") is not None else it.get("balance", 0.0))
                p_date = it.get("posting_date") or it.get("date") or it.get("transaction_date", "")
                rem = it.get("remarks") or it.get("particulars") or it.get("narration", "")

                results.append({
                    "id": str(it.get("id") or ""),
                    "date": p_date,
                    "posting_date": p_date,
                    "transaction_date": p_date,
                    "particulars": rem,
                    "remarks": rem,
                    "narration": rem,
                    "voucher_type": it.get("voucher_type", ""),
                    "voucher_no": it.get("voucher_no", ""),
                    "cost_center": it.get("cost_center", ""),
                    "debit": d_val,
                    "credit": c_val,
                    "balance": bal,
                    "net_balance": bal,
                    "account_id": self.account_id,
                    "client_id": it.get("client_id") or getattr(self, "client_id", "") or self.account_id,
                    "broker": "zerodha",
                })
            return results
        except Exception as e:
            logger.error(f"Error fetching ledger from Console: {e}")
            return []
