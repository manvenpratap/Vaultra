"""MultiBrokerOrchestrator class."""
from __future__ import annotations
import asyncio
import logging
import datetime
import time
from typing import Any, Dict, List, Optional, Tuple, Union
import state_db
from brokers.base import BrokerClient, OrderResponse, Order, MFHolding
from market_data.symbols import apportion_units, resolve_symbol_exchange

logger = logging.getLogger(__name__)

NON_TRADABLE_INDICES = {
    "NIFTY", "NIFTY50", "NIFTY 50", "BANKNIFTY", "NIFTY BANK", "FINNIFTY",
    "MIDCPNIFTY", "SENSEX", "BSE:SENSEX", "NIFTY IT", "NIFTY AUTO",
    "NIFTY PHARMA", "NIFTY FMCG", "NIFTY METAL"
}

def is_spot_index(symbol: str) -> bool:
    s = (symbol or "").strip().upper()
    if s in NON_TRADABLE_INDICES:
        return True
    norm = s.replace("NSE:", "").replace("BSE:", "").replace(" ", "").replace("-", "")
    return norm in {
        "NIFTY", "NIFTY50", "BANKNIFTY", "NIFTYBANK", "FINNIFTY", "NIFTYFINSERVICE",
        "MIDCPNIFTY", "NIFTYMIDCAPSELECT", "SENSEX", "NIFTYIT", "NIFTYAUTO",
        "NIFTYPHARMA", "NIFTYFMCG", "NIFTYMETAL"
    }

class MultiBrokerOrchestrator:
    def __init__(self, token_manager):
        self.token_manager = token_manager
        self.dispatch_lock = asyncio.Lock()
        self.session_orders: List[Order] = self._load_persisted_orders()
        self._order_book_cache: Dict[str, Tuple[float, List[Order]]] = {}
        self._order_book_in_flight: Dict[str, asyncio.Future] = {}

    def invalidate_order_cache(self) -> None:
        self._order_book_cache.clear()

    def _load_persisted_orders(self) -> List[Order]:
        loaded: List[Order] = []
        for raw in state_db.load_session_orders(limit=500):
            try:
                ts = raw.get("timestamp")
                if isinstance(ts, str):
                    raw["timestamp"] = datetime.datetime.fromisoformat(ts)
                loaded.append(Order.from_dict(raw))
            except Exception as e:
                logger.warning(f"Skipping corrupt persisted order: {e}")
        return loaded

    def persist_session_orders(self) -> None:
        if len(self.session_orders) > 500:
            self.session_orders = self.session_orders[:500]
        state_db.save_session_orders(self.session_orders, limit=500)

    @property
    def clients(self) -> List[BrokerClient]:
        return self.token_manager.get_all_clients()

    def get_clients(self, authenticated_only: bool = False) -> List[BrokerClient]:
        """Return list of connected broker clients, optionally filtering for authenticated sessions."""
        client_list = self.clients
        if authenticated_only:
            return [c for c in client_list if getattr(c, "is_authenticated", False)]
        return client_list

    def get_broker(self, broker_name: Optional[str] = "zerodha", account_id: Optional[str] = None) -> Optional[BrokerClient]:
        """Lookup an active broker client by account_id or preferred broker type (defaulting to Zerodha)."""
        if account_id and account_id != "ALL":
            return self.get_client(account_id)

        all_clients = self.get_clients(authenticated_only=True)
        if not broker_name:
            return all_clients[0] if all_clients else (self.clients[0] if self.clients else None)

        b_name_lower = broker_name.lower()
        for client in all_clients:
            if getattr(client, "broker_name", "").lower() == b_name_lower:
                return client

        for client in self.clients:
            if getattr(client, "broker_name", "").lower() == b_name_lower:
                return client

        return self.clients[0] if self.clients else None

    def get_client(self, account_id: str) -> Optional[BrokerClient]:
        """Lookup a connected client via authoritative TokenManager."""
        if not account_id:
            return None
        if hasattr(self.token_manager, 'get_client'):
            return self.token_manager.get_client(account_id)
        return None

    async def execute_order_basket(
        self,
        symbol: str,
        total_qty: int,
        tx_type: str,
        order_type: str = 'MARKET',
        product: str = 'CNC',
        accounts: Union[List[str], str] = "ALL",
        **kwargs
    ) -> List[OrderResponse]:
        if total_qty <= 0:
            raise ValueError("total_qty must be positive")
        sym_clean = (symbol or "").strip().upper()
        if not sym_clean:
            raise ValueError("symbol is required")
        if is_spot_index(sym_clean):
            raise ValueError(
                f"'{sym_clean}' is a non-tradable cash spot index. Direct orders cannot be placed on benchmark indices. "
                f"Please route orders to an active Futures contract or cash ETF."
            )
        tx_upper = tx_type.strip().upper()
        if tx_upper not in ("BUY", "SELL"):
            raise ValueError(f"Invalid transaction type: {tx_type}")

        async with self.dispatch_lock:
            authenticated_clients = [c for c in self.clients if c.is_authenticated]
            if accounts and accounts != "ALL":
                target_list = [accounts] if isinstance(accounts, str) else list(accounts)
                target_set = {str(a).strip().lower() for a in target_list if str(a).strip() and str(a).strip().upper() != "ALL"}
                if target_set:
                    authenticated_clients = [
                        c for c in authenticated_clients
                        if c.account_id.lower() in target_set
                        or str(getattr(getattr(c, "config", None), "user_id", "")).lower() in target_set
                    ]
            if not authenticated_clients:
                raise ValueError("No matching authenticated brokers available")

            if len(authenticated_clients) == 1:
                qtys = [total_qty]
            else:
                weights = [max(0.0, float(getattr(getattr(c, "config", None), "allocation_weight", 0.0) or 0.0)) for c in authenticated_clients]
                qtys = apportion_units(total_qty, weights)

            resolved_exch, resolved_sym = resolve_symbol_exchange(symbol, kwargs.get("exchange"))
            order_kwargs: Dict[str, Any] = {**kwargs, "exchange": resolved_exch}
            tasks = []
            planned = []
            for client, qty in zip(authenticated_clients, qtys):
                if qty > 0:
                    tasks.append(client.place_order(resolved_sym, qty, tx_type, order_type, product, **order_kwargs))
                    b_name = getattr(client, "broker_name", "ZERODHA").upper()
                    planned.append((client.account_id, b_name, qty))

            results = await asyncio.gather(*tasks, return_exceptions=True)
            responses: List[OrderResponse] = []
            now = datetime.datetime.now()
            is_amo = bool(kwargs.get("is_amo", False) or str(kwargs.get("variety", "")).strip().lower() == "amo")
            variety = "amo" if is_amo else str(kwargs.get("variety", "regular")).strip().lower()
            for (acc_id, broker_name, qty), res in zip(planned, results):
                order_price = float(kwargs.get("price", 0.0) or 0.0)
                trig_price = float(kwargs.get("trigger_price", 0.0) or 0.0)

                if isinstance(res, Exception):
                    logger.error(f"Order placement failed on {acc_id} for {qty} {symbol}: {res}")
                    err_msg = str(res)
                    ord_id = f"REJ-{int(now.timestamp() * 1000) % 1000000}"
                    self.session_orders.insert(0, Order(
                        order_id=ord_id,
                        symbol=symbol.upper(),
                        tx_type=tx_type.upper(),
                        qty=qty,
                        price=order_price,
                        status="REJECTED",
                        broker=broker_name,
                        account_id=acc_id,
                        timestamp=now,
                        order_type=order_type.upper(),
                        product=product.upper(),
                        trigger_price=trig_price,
                        average_price=0.0,
                        filled_qty=0,
                        status_message=f"Order rejected on {acc_id}: {err_msg}",
                        variety=variety,
                        is_amo=is_amo
                    ))
                    responses.append(OrderResponse(order_id=ord_id, status="REJECTED", message=f"Order failed on {acc_id}: {err_msg}"))
                elif isinstance(res, OrderResponse):
                    ord_id = res.order_id or f"ORD-{int(now.timestamp() * 1000) % 1000000}"
                    st = (res.status or ("OPEN" if is_amo else ("COMPLETE" if order_type.upper() == "MARKET" else "OPEN"))).upper()
                    self.session_orders.insert(0, Order(
                        order_id=ord_id,
                        symbol=symbol.upper(),
                        tx_type=tx_type.upper(),
                        qty=qty,
                        price=order_price,
                        status=st,
                        broker=broker_name,
                        account_id=acc_id,
                        timestamp=now,
                        order_type=order_type.upper(),
                        product=product.upper(),
                        trigger_price=trig_price,
                        average_price=order_price if st in ("COMPLETE", "COMPLETED") else 0.0,
                        filled_qty=qty if st in ("COMPLETE", "COMPLETED") else 0,
                        status_message=res.message or ("AMO order queued" if is_amo else ("Order placed successfully" if st == "OPEN" else "Filled")),
                        variety=variety,
                        is_amo=is_amo
                    ))
                    responses.append(res)
                else:
                    ord_id = str(res)
                    st = "COMPLETE" if order_type.upper() == "MARKET" else "OPEN"
                    self.session_orders.insert(0, Order(
                        order_id=ord_id,
                        symbol=symbol.upper(),
                        tx_type=tx_type.upper(),
                        qty=qty,
                        price=order_price,
                        status=st,
                        broker=broker_name,
                        account_id=acc_id,
                        timestamp=now,
                        order_type=order_type.upper(),
                        product=product.upper(),
                        trigger_price=trig_price,
                        average_price=order_price if st == "COMPLETE" else 0.0,
                        filled_qty=qty if st == "COMPLETE" else 0,
                        status_message="Order executed"
                    ))
                    responses.append(OrderResponse(order_id=ord_id, status=st, message="Order executed"))
            if len(self.session_orders) > 500:
                self.session_orders = self.session_orders[:500]
            self.persist_session_orders()
            self.invalidate_order_cache()
            return responses

    async def get_consolidated_order_book(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Order]:
        cache_key = account_id or "ALL"
        now = time.monotonic()
        cached = self._order_book_cache.get(cache_key)
        if not force_refresh and cached is not None and (now - cached[0]) < 4.0:
            return cached[1]
        in_flight = self._order_book_in_flight.get(cache_key)
        if in_flight is not None:
            return await in_flight
        fut = asyncio.get_running_loop().create_future()
        self._order_book_in_flight[cache_key] = fut
        try:
            res = await self._fetch_consolidated_order_book_uncached(account_id)
            self._order_book_cache[cache_key] = (time.monotonic(), res)
            if not fut.done():
                fut.set_result(res)
            return res
        except Exception as e:
            if not fut.done():
                fut.set_exception(e)
            raise
        finally:
            self._order_book_in_flight.pop(cache_key, None)

    async def _fetch_consolidated_order_book_uncached(self, account_id: Optional[str] = None) -> List[Order]:
        clients = [c for c in self.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if getattr(c, 'account_id', '') == account_id]

        tasks = [client.get_order_book() for client in clients]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        consolidated: List[Order] = []
        seen_ids = set()

        for res in results:
            if isinstance(res, BaseException):
                logger.error(f"Error fetching order book from broker: {res}")
                continue
            if isinstance(res, list):
                for o in res:
                    seen_ids.add(o.order_id)
                    consolidated.append(o)

        # Merge session orders not yet returned by broker API or dev-mode orders
        for so in self.session_orders:
            if so.order_id not in seen_ids:
                if not account_id or account_id == 'ALL' or so.account_id == account_id:
                    consolidated.append(so)
                    seen_ids.add(so.order_id)

        # Sort newest first safely across naive and aware timestamps
        def _get_sort_ts(order):
            ts = getattr(order, 'timestamp', None)
            if not ts:
                return 0.0
            if hasattr(ts, 'timestamp'):
                try:
                    return ts.timestamp()
                except Exception:
                    pass
            return 0.0

        consolidated.sort(key=_get_sort_ts, reverse=True)
        return consolidated

    async def get_consolidated_mf_holdings(self) -> List[MFHolding]:
        tasks = [client.get_mf_holdings() for client in self.clients if client.is_authenticated]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        consolidated: List[MFHolding] = []
        for res in results:
            if isinstance(res, BaseException):
                logger.error(f"Error fetching MF holdings from broker: {res}")
                continue
            if isinstance(res, list):
                consolidated.extend(res)
        return consolidated
