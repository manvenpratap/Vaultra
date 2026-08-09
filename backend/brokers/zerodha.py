"""Zerodha real broker integration using jugaad-trader and Zerodha Kite Web protocol."""
from __future__ import annotations
import logging
import asyncio
import random
from typing import List, Dict
import pyotp
from config import DEV_MODE
from .base import BrokerClient, OrderResponse, Order, Holding, MFHolding, Position, MarginInfo, Quote

logger = logging.getLogger(__name__)

try:
    from jugaad_trader.zerodha import Zerodha
except ImportError:
    Zerodha = None

class ZerodhaClient(BrokerClient):
    def __init__(self, account_config):
        self.config = account_config
        self._is_authenticated = False
        self.kite = None

    @property
    def is_authenticated(self) -> bool:
        return self._is_authenticated

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "zerodha"

    async def authenticate(self) -> bool:
        user_id = self.config.user_id.strip() if self.config.user_id else ""
        password = self.config.password.strip() if self.config.password else ""
        totp_secret = self.config.totp_secret.strip() if self.config.totp_secret else ""

        if not user_id or not password or not totp_secret:
            logger.warning(f"Zerodha account {self.account_id} missing user_id, password, or totp_secret.")
            self._is_authenticated = False
            return False

        if Zerodha is None:
            logger.error("jugaad_trader is not installed.")
            self._is_authenticated = False
            return False

        try:
            logger.info(f"Authenticating Zerodha account: {user_id}")
            # Generate 6-digit TOTP from base32 secret
            totp_code = pyotp.TOTP(totp_secret.replace(" ", "")).now()

            # Initialize Zerodha client
            z = Zerodha()
            z.user_id = user_id
            z.password = password
            z.twofa = totp_code

            # Perform 2-step HTTPS login
            res = await asyncio.to_thread(z.login)
            self.kite = z
            self._is_authenticated = True
            logger.info(f"Successfully authenticated Zerodha account {user_id}")
            return True
        except Exception as e:
            logger.error(f"Zerodha authentication failed for account {user_id}: {e}")
            self._is_authenticated = False
            self.kite = None
            return False

    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0) -> OrderResponse:
        if not self._is_authenticated or not self.kite:
            return OrderResponse(order_id="", status="FAILED", message="Account not authenticated")
        
        try:
            logger.info(f"Placing Zerodha order: {tx_type} {qty} {symbol} ({product}) on account {self.account_id}")
            tx = self.kite.TRANSACTION_TYPE_BUY if tx_type.upper() == "BUY" else self.kite.TRANSACTION_TYPE_SELL
            prod = self.kite.PRODUCT_CNC if product.upper() == "CNC" else self.kite.PRODUCT_MIS
            order_t = self.kite.ORDER_TYPE_MARKET if order_type.upper() == "MARKET" else self.kite.ORDER_TYPE_LIMIT

            res = await asyncio.to_thread(
                self.kite.place_order,
                variety=self.kite.VARIETY_REGULAR,
                exchange=self.kite.EXCHANGE_NSE,
                tradingsymbol=symbol.upper(),
                transaction_type=tx,
                quantity=qty,
                product=prod,
                order_type=order_t,
                price=price
            )
            return OrderResponse(
                order_id=str(res.get("order_id", f"z_{random.randint(100000, 999999)}")),
                status="SUCCESS",
                message="Order placed successfully via Zerodha"
            )
        except Exception as e:
            logger.error(f"Zerodha order placement error for {self.account_id}: {e}")
            return OrderResponse(order_id="", status="FAILED", message=str(e))

    async def get_holdings(self) -> List[Holding]:
        if not self._is_authenticated or not self.kite:
            return []

        try:
            raw_holdings = await asyncio.to_thread(self.kite.holdings)
            holdings = []
            for h in raw_holdings:
                qty = int(h.get("quantity", 0)) + int(h.get("t1_quantity", 0))
                avg_price = float(h.get("average_price", 0.0))
                current_price = float(h.get("last_price", 0.0))
                pnl = float(h.get("pnl", (current_price - avg_price) * qty))
                pnl_pct = ((current_price - avg_price) / avg_price * 100) if avg_price > 0 else 0.0

                holdings.append(Holding(
                    symbol=h.get("tradingsymbol", ""),
                    qty=qty,
                    avg_price=avg_price,
                    current_price=current_price,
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
        if not self._is_authenticated or not self.kite:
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
            logger.error(f"Error fetching Zerodha tagged smallcase holdings for {self.account_id}: {e}")
            return []

    async def get_mf_holdings(self) -> List[MFHolding]:
        if not self._is_authenticated or not self.kite:
            return []

        try:
            raw_mf = await asyncio.to_thread(self.kite.mf_holdings)
            mf_list = []
            for item in raw_mf:
                fund_name = item.get("fund", item.get("tradingsymbol", "Unknown Fund"))
                folio = item.get("folio", "")
                quantity = float(item.get("quantity", 0.0))
                average_nav = float(item.get("average_price", 0.0))
                last_nav = float(item.get("last_price", 0.0))
                invested_amount = round(quantity * average_nav, 2)
                current_value = round(quantity * last_nav, 2)
                pnl = round(current_value - invested_amount, 2)
                pnl_pct = round((pnl / invested_amount * 100), 2) if invested_amount > 0 else 0.0

                mf_list.append(MFHolding(
                    fund_name=fund_name,
                    folio=folio,
                    quantity=quantity,
                    average_nav=average_nav,
                    last_nav=last_nav,
                    invested_amount=invested_amount,
                    current_value=current_value,
                    pnl=pnl,
                    pnl_pct=pnl_pct,
                    broker=self.broker_name,
                    account_id=self.account_id
                ))
            return mf_list
        except Exception as e:
            logger.error(f"Error fetching Zerodha MF holdings for {self.account_id}: {e}")
            return []

    async def get_positions(self) -> List[Position]:
        if not self._is_authenticated or not self.kite:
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
                    buy_price=avg_price,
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

    async def get_margins(self) -> MarginInfo:
        if not self._is_authenticated or not self.kite:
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
        if not self._is_authenticated or not self.kite:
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
                    order_type=o.get("order_type", "MARKET"),
                    product=o.get("product", "CNC"),
                    status=o.get("status", "OPEN"),
                    price=float(o.get("price", 0.0)),
                    account_id=self.account_id,
                    broker=self.broker_name
                ))
            return res
        except Exception as e:
            logger.error(f"Error fetching Zerodha orders for {self.account_id}: {e}")
            return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        if not self._is_authenticated or not self.kite or not symbols:
            return {}

        try:
            nse_symbols = [f"NSE:{sym.upper()}" for sym in symbols]
            raw_quotes = await asyncio.to_thread(self.kite.quote, nse_symbols)
            result = {}
            for sym in symbols:
                key = f"NSE:{sym.upper()}"
                if key in raw_quotes:
                    q = raw_quotes[key]
                    ltp = float(q.get("last_price", 0.0))
                    ohlc = q.get("ohlc", {})
                    open_p = float(ohlc.get("open", 0.0))
                    high_p = float(ohlc.get("high", 0.0))
                    low_p = float(ohlc.get("low", 0.0))
                    close_p = float(ohlc.get("close", 0.0))
                    chg_pct = ((ltp - close_p) / close_p * 100) if close_p > 0 else 0.0
                    vol = int(q.get("volume", 0))

                    result[sym.upper()] = Quote(
                        symbol=sym.upper(),
                        ltp=ltp,
                        open=open_p,
                        high=high_p,
                        low=low_p,
                        close=close_p,
                        volume=vol,
                        change_pct=round(chg_pct, 2)
                    )
            return result
        except Exception as e:
            logger.error(f"Error fetching Zerodha quotes for {self.account_id}: {e}")
            return {}
