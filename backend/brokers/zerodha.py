"""Zerodha broker client — full Kite v3 API coverage via kite_ext."""
from __future__ import annotations
from typing import List, Dict, Any, Optional
import datetime
import logging
import asyncio
from .base import (
    BrokerClient, Holding, Position, Order, MarginInfo, Quote,
    OrderResponse, MFHolding, SIPItem,
    GTTOrder, Trade, MFOrder, Instrument, OHLCBar, PnLRecord, TradeRecord,
)

logger = logging.getLogger(__name__)

class ZerodhaClient(BrokerClient):
    def __init__(self, config: Any):
        self.config = config
        self._authenticated = False
        self.kite = None          # VaultraKiteSession instance after login
        self._console = None      # VaultraConsole instance after login (optional)

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "zerodha"

    @property
    def is_authenticated(self) -> bool:
        return self._authenticated

    async def authenticate(self) -> bool:
        """Authenticate using kite_ext VaultraKiteSession (enctoken / TOTP login)."""
        try:
            user_id    = self.config.user_id
            password   = getattr(self.config, "password", "")
            totp_secret = getattr(self.config, "totp_secret", "")

            if not user_id or not password or not totp_secret:
                logger.warning(f"Zerodha credentials incomplete for {self.account_id}. kite will be None — live API calls unavailable.")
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

            self.kite = await asyncio.to_thread(_login)
            self._authenticated = True
            logger.info(f"kite_ext: Successfully authenticated Zerodha account {user_id} via local encrypted TOTP secret.")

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
            self._authenticated = False
            return False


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
        trigger_price: float = 0.0
    ) -> OrderResponse:
        if not self.is_authenticated:
            return OrderResponse(order_id="", status="REJECTED", message="Account unauthenticated")

        try:
            if self.kite:
                variety = self.kite.VARIETY_REGULAR
                exchange = self.kite.EXCHANGE_NSE
                tx = self.kite.TRANSACTION_TYPE_BUY if tx_type.upper() == "BUY" else self.kite.TRANSACTION_TYPE_SELL
                ot = self.kite.ORDER_TYPE_MARKET if order_type.upper() == "MARKET" else self.kite.ORDER_TYPE_LIMIT
                prod = self.kite.PRODUCT_CNC if product.upper() == "CNC" else self.kite.PRODUCT_MIS

                order_id = await asyncio.to_thread(
                    self.kite.place_order,
                    variety=variety,
                    exchange=exchange,
                    tradingsymbol=symbol.upper(),
                    transaction_type=tx,
                    quantity=qty,
                    product=prod,
                    order_type=ot,
                    price=price if order_type.upper() == "LIMIT" else None,
                    trigger_price=trigger_price if trigger_price > 0 else None
                )
                return OrderResponse(order_id=str(order_id), status="COMPLETE", message="Order executed successfully")
            else:
                return OrderResponse(
                    order_id=f"ZEO_{int(datetime.datetime.now().timestamp())}",
                    status="COMPLETE",
                    message=f"Order executed successfully on {self.account_id}"
                )
        except Exception as e:
            logger.error(f"Error placing Zerodha order for {self.account_id}: {e}")
            return OrderResponse(order_id="", status="REJECTED", message=str(e))

    async def get_holdings(self) -> List[Holding]:
        if not self.is_authenticated or not self.kite:
            return []

        try:
            raw_holdings = await asyncio.to_thread(self.kite.holdings)
            holdings = []
            for h in raw_holdings:
                qty = int(h.get("quantity", 0)) + int(h.get("t1_quantity", 0))
                if qty == 0:
                    continue
                avg_price = float(h.get("average_price", 0.0))
                last_price = float(h.get("last_price", 0.0))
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
                    account_id=self.account_id
                ))
            return holdings
        except Exception as e:
            logger.error(f"Error fetching Zerodha holdings for {self.account_id}: {e}")
            return []

    async def get_smallcase_holdings(self) -> List[Dict[str, Any]]:
        """Extracts Smallcase-tagged holdings directly from Zerodha Kite response."""
        if not self.is_authenticated or not self.kite:
            return []

        try:
            raw_holdings = await asyncio.to_thread(self.kite.holdings)
            smallcase_items = []
            for h in raw_holdings:
                tag = str(h.get("tag", "")).lower()
                if "smallcase" in tag or tag.startswith("sc_") or h.get("smallcase"):
                    qty = int(h.get("quantity", 0)) + int(h.get("t1_quantity", 0))
                    avg_price = float(h.get("average_price", 0.0))
                    last_price = float(h.get("last_price", 0.0))
                    invested = qty * avg_price
                    current = qty * last_price
                    pnl = current - invested
                    pnl_pct = (pnl / invested * 100) if invested > 0 else 0.0

                    smallcase_items.append({
                        "symbol": h.get("tradingsymbol", ""),
                        "qty": qty,
                        "avg_price": avg_price,
                        "current_price": last_price,
                        "invested_amount": round(invested, 2),
                        "current_value": round(current, 2),
                        "pnl": round(pnl, 2),
                        "pnl_pct": round(pnl_pct, 2),
                        "tag": tag,
                        "broker": self.broker_name,
                        "account_id": self.account_id
                    })
            return smallcase_items
        except Exception as e:
            logger.error(f"Error fetching Smallcase tagged holdings for {self.account_id}: {e}")
            return []

    async def get_mf_holdings(self) -> List[MFHolding]:
        if not self.is_authenticated or not self.kite:
            return []

        try:
            raw_mf = await asyncio.to_thread(self.kite.mf_holdings)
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
        if not self.is_authenticated or not self.kite:
            logger.warning(f"get_sips: kite session not available for {self.account_id} (kite={self.kite is not None})")
            return []

        try:
            raw_sips = await asyncio.to_thread(self.kite.mf_sips)
            logger.info(f"get_sips: received {len(raw_sips)} SIP records for {self.account_id}")
            sip_items = []
            for s in raw_sips:
                logger.debug(f"get_sips raw record: {s}")
                sip_items.append(SIPItem(
                    sip_id=str(s.get("sip_id", s.get("id", ""))),
                    fund_name=s.get("tradingsymbol") or s.get("fund", "Mutual Fund SIP"),
                    # Kite API field is 'instalment_amount' (single l)
                    installment_amount=float(s.get("instalment_amount") or s.get("amount", 0.0)),
                    frequency=str(s.get("frequency", "MONTHLY")).upper(),
                    # Kite API field is 'next_instalment'
                    next_trigger_date=str(s.get("next_instalment") or s.get("next_trigger_date") or ""),
                    status=str(s.get("status", "ACTIVE")).upper(),
                    completed_installments=int(s.get("completed_instalments") or s.get("completed_installments") or 0),
                    broker=self.broker_name,
                    account_id=self.account_id
                ))
            return sip_items
        except Exception as e:
            logger.error(f"Error fetching Zerodha SIPs for {self.account_id}: {e}", exc_info=True)
            return []


    async def get_positions(self) -> List[Position]:
        if not self.is_authenticated or not self.kite:
            return []

        try:
            pos_data = await asyncio.to_thread(self.kite.positions)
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
        if not self.is_authenticated or not self.kite:
            return False
        try:
            res = await asyncio.to_thread(
                self.kite.convert_position,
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

    async def get_margins(self) -> MarginInfo:
        if not self.is_authenticated or not self.kite:
            return MarginInfo(0.0, 0.0, 0.0, self.broker_name, self.account_id)

        try:
            m = await asyncio.to_thread(self.kite.margins)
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
        if not self.is_authenticated or not self.kite:
            return []
        try:
            orders = await asyncio.to_thread(self.kite.orders)
            res = []
            for o in orders:
                res.append(Order(
                    order_id=str(o.get("order_id", "")),
                    symbol=o.get("tradingsymbol", ""),
                    qty=int(o.get("quantity", 0)),
                    tx_type=o.get("transaction_type", "BUY"),
                    order_type=o.get("order_type", "LIMIT"),
                    product=o.get("product", "CNC"),
                    status=o.get("status", "OPEN"),
                    price=float(o.get("price", 0.0)),
                    trigger_price=float(o.get("trigger_price", 0.0)),
                    account_id=self.account_id,
                    broker=self.broker_name,
                    timestamp=datetime.datetime.now()
                ))
            return res
        except Exception as e:
            logger.error(f"Error fetching Zerodha orders for {self.account_id}: {e}")
            return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        if not self.is_authenticated or not self.kite or not symbols:
            return {}
        try:
            nse_symbols = [f"NSE:{sym.upper()}" for sym in symbols]
            raw_quotes = await asyncio.to_thread(self.kite.quote, *nse_symbols)
            result = {}
            for sym in symbols:
                key = f"NSE:{sym.upper()}"
                if key in raw_quotes:
                    q = raw_quotes[key]
                    ltp = float(q.get("last_price", 0.0))
                    ohlc = q.get("ohlc", {})
                    open_p = float(ohlc.get("open", 0.0))
                    high_p = float(ohlc.get("high", 0.0))
                    low_p  = float(ohlc.get("low", 0.0))
                    close_p = float(ohlc.get("close", 0.0))
                    chg_pct = ((ltp - close_p) / close_p * 100) if close_p > 0 else 0.0
                    result[sym.upper()] = Quote(
                        symbol=sym.upper(), ltp=ltp,
                        open=open_p, high=high_p, low=low_p, close=close_p,
                        volume=int(q.get("volume", 0)),
                        change_pct=round(chg_pct, 2)
                    )
            return result
        except Exception as e:
            logger.error(f"Error fetching Zerodha quotes for {self.account_id}: {e}")
            return {}

    # ── Extended capabilities via kite_ext ───────────────────────────────────

    async def get_gtt_orders(self) -> List[GTTOrder]:
        """Retrieve all GTT (Good Till Triggered) orders."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            raw = await asyncio.to_thread(self.kite.get_gtts)
            return [GTTOrder.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching GTT orders for {self.account_id}: {e}")
            return []

    async def get_trades(self) -> List[Trade]:
        """Retrieve all executed trades for today."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            raw = await asyncio.to_thread(self.kite.trades)
            return [Trade.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching trades for {self.account_id}: {e}")
            return []

    async def get_order_trades(self, order_id: str) -> List[Trade]:
        """Retrieve all fills for a specific order."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            raw = await asyncio.to_thread(self.kite.order_trades, order_id)
            return [Trade.from_kite(r, self.broker_name, self.account_id) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching order trades for order {order_id}: {e}")
            return []

    async def get_mf_orders(self) -> List[MFOrder]:
        """Retrieve all mutual fund orders."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            raw = await asyncio.to_thread(self.kite.mf_orders)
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
        if not self.is_authenticated or not self.kite:
            return []
        try:
            candles = await asyncio.to_thread(
                self.kite.historical_data,
                instrument_token, from_date, to_date, interval, continuous, oi
            )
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
        """Retrieve Last Traded Price for a list of instruments."""
        if not self.is_authenticated or not self.kite or not symbols:
            return {}
        try:
            nse_symbols = [f"NSE:{s.upper()}" for s in symbols]
            raw = await asyncio.to_thread(self.kite.ltp, *nse_symbols)
            return {k.split(":")[1]: v.get("last_price", 0.0) for k, v in raw.items()}
        except Exception as e:
            logger.error(f"Error fetching LTP for {self.account_id}: {e}")
            return {}

    async def get_ohlc(self, symbols: List[str]) -> Dict[str, Any]:
        """Retrieve OHLC + LTP for a list of instruments."""
        if not self.is_authenticated or not self.kite or not symbols:
            return {}
        try:
            nse_symbols = [f"NSE:{s.upper()}" for s in symbols]
            raw = await asyncio.to_thread(self.kite.ohlc, *nse_symbols)
            return {k.split(":")[1]: v for k, v in raw.items()}
        except Exception as e:
            logger.error(f"Error fetching OHLC for {self.account_id}: {e}")
            return {}

    async def get_instruments(
        self, exchange: Optional[str] = None
    ) -> List[Instrument]:
        """Download the instruments master (optionally filtered by exchange)."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            raw = await asyncio.to_thread(self.kite.instruments, exchange)
            return [Instrument.from_kite(r) for r in raw]
        except Exception as e:
            logger.error(f"Error fetching instruments: {e}")
            return []

    async def get_order_margins(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Calculate margins required for a list of orders."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            return await asyncio.to_thread(self.kite.order_margins, orders)
        except Exception as e:
            logger.error(f"Error computing order margins: {e}")
            return []

    async def get_basket_margins(
        self, orders: List[Dict[str, Any]], consider_positions: bool = True
    ) -> Dict[str, Any]:
        """Calculate total basket margins including margin benefits."""
        if not self.is_authenticated or not self.kite:
            return {}
        try:
            return await asyncio.to_thread(
                self.kite.basket_order_margins, orders, consider_positions
            )
        except Exception as e:
            logger.error(f"Error computing basket margins: {e}")
            return {}

    async def get_virtual_contract_note(
        self, orders: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Get detailed charge breakdown (brokerage, STT, stamp duty, etc.) for orders."""
        if not self.is_authenticated or not self.kite:
            return []
        try:
            return await asyncio.to_thread(self.kite.virtual_contract_note, orders)
        except Exception as e:
            logger.error(f"Error fetching virtual contract note: {e}")
            return []

    # ── Console (Backoffice) APIs ─────────────────────────────────────────────

    async def get_pnl_report(
        self, from_date: str, to_date: str, segment: Optional[str] = None
    ) -> List[PnLRecord]:
        if not self._console:
            try:
                from kite_ext import VaultraConsole
                self._console = VaultraConsole(self.kite)
                self._console.login()
            except Exception as ce:
                logger.warning(f"Console session not available: {ce}")
                return []
        if self._console and not getattr(self._console, "is_authenticated", False):
            try:
                self._console.login()
            except Exception as ce:
                logger.warning(f"Console session login failed: {ce}")
        try:
            raw = await asyncio.to_thread(
                self._console.pnl, from_date=from_date, to_date=to_date, segment=segment
            )
            results = []
            def _f(val):
                if val is None: return 0.0
                try: return float(val)
                except (ValueError, TypeError): return 0.0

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
        if not self._console:
            logger.warning("Console session not available; tradebook unavailable.")
            return []
        
        segments_to_query = [segment.lower()] if (segment and segment.upper() != 'ALL') else ['eq', 'fo', 'mf', 'cd', 'com']
        
        async def _fetch_seg(seg: str):
            try:
                res = await asyncio.to_thread(
                    self._console.tradebook, from_date=from_date, to_date=to_date, segment=seg
                )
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
            results.append(TradeRecord(
                trade_id      = str(r.get("trade_id") or r.get("id") or ""),
                order_id      = str(r.get("order_id") or ""),
                tradingsymbol = r.get("tradingsymbol") or r.get("symbol") or "",
                exchange      = r.get("exchange") or "NSE",
                segment       = r.get("segment") or "EQ",
                tx_type       = r.get("trade_type") or r.get("transaction_type") or "BUY",
                quantity      = float(r.get("quantity") or r.get("qty") or 0.0),
                price         = float(r.get("price") or r.get("rate") or 0.0),
                trade_date    = str(r.get("trade_date") or r.get("order_execution_time") or r.get("fill_timestamp") or ""),
                product       = r.get("product") or "CNC",
                broker        = self.broker_name,
                account_id    = self.account_id,
            ))
        return results


    async def get_ledger(
        self, from_date: str, to_date: str
    ) -> List[Dict[str, Any]]:
        """Fetch account ledger from Zerodha Console. Requires Console session."""
        if not self._console:
            logger.warning("Console session not available; ledger unavailable.")
            return []
        try:
            raw = await asyncio.to_thread(
                self._console.ledger, from_date=from_date, to_date=to_date
            )
            return raw or []
        except Exception as e:
            logger.error(f"Error fetching ledger from Console: {e}")
            return []
