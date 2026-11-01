"""MultiBrokerOrchestrator class."""
from __future__ import annotations
import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple, Optional
from brokers.base import BrokerClient, OrderResponse, Order, MFHolding

logger = logging.getLogger(__name__)

class MultiBrokerOrchestrator:
    def __init__(self, token_manager):
        self.token_manager = token_manager
        self.dispatch_lock = asyncio.Lock()
        self.executor = ThreadPoolExecutor(max_workers=10)

    @property
    def clients(self) -> List[BrokerClient]:
        return self.token_manager.get_all_clients()

    def get_client(self, account_id: str) -> Optional[BrokerClient]:
        """Lookup a connected client by account_id, user_id, or suffix."""
        if not account_id:
            return None
        if hasattr(self.token_manager, 'get_client'):
            c = self.token_manager.get_client(account_id)
            if c:
                return c
        clean_id = str(account_id).replace('zerodha_', '').replace('upstox_', '').lower()
        for client in self.clients:
            c_acc = str(getattr(client, 'account_id', '')).lower()
            c_user = str(getattr(client, 'user_id', '') or getattr(client, 'client_id', '') or c_acc.replace('zerodha_', '').replace('upstox_', '')).lower()
            if c_acc == str(account_id).lower() or c_user == clean_id or c_acc.endswith(clean_id) or str(account_id).lower().endswith(clean_id):
                return client
        return None

    async def execute_order_basket(self, symbol: str, total_qty: int, tx_type: str, order_type: str = 'MARKET', product: str = 'CNC', **kwargs) -> List[OrderResponse]:
        async with self.dispatch_lock:
            authenticated_clients = [c for c in self.clients if c.is_authenticated]
            if not authenticated_clients:
                raise ValueError("No authenticated brokers available")

            total_weight = sum(c.config.allocation_weight for c in authenticated_clients)
            
            # Hamilton (largest remainder) allocation algorithm to guarantee 0 lost shares
            exact_allocations = []
            for client in authenticated_clients:
                norm_weight = (client.config.allocation_weight / total_weight) if total_weight > 0 else (1.0 / len(authenticated_clients))
                exact_qty = total_qty * norm_weight
                base_qty = int(exact_qty)
                remainder = exact_qty - base_qty
                exact_allocations.append({
                    "client": client,
                    "base_qty": base_qty,
                    "remainder": remainder
                })

            assigned_sum = sum(item["base_qty"] for item in exact_allocations)
            unassigned = total_qty - assigned_sum

            # Distribute remaining shares to accounts with largest remainders
            exact_allocations.sort(key=lambda x: x["remainder"], reverse=True)
            for i in range(unassigned):
                exact_allocations[i % len(exact_allocations)]["base_qty"] += 1

            tasks = []
            planned = []
            for item in exact_allocations:
                qty = item["base_qty"]
                if qty > 0:
                    tasks.append(item["client"].place_order(symbol, qty, tx_type, order_type, product, **kwargs))
                    planned.append((item["client"].account_id, qty))
            
            results = await asyncio.gather(*tasks, return_exceptions=True)
            responses: List[OrderResponse] = []
            for (acc_id, qty), res in zip(planned, results):
                if isinstance(res, Exception):
                    logger.error(f"Order placement failed on {acc_id} for {qty} {symbol}: {res}")
                    responses.append(OrderResponse(order_id="", status="REJECTED", message=f"Order failed on {acc_id}: {res}"))
                elif isinstance(res, OrderResponse):
                    responses.append(res)
                else:
                    responses.append(OrderResponse(order_id=str(res), status="COMPLETE", message="Order executed"))
            return responses

    async def get_consolidated_order_book(self) -> List[Order]:
        tasks = [client.get_order_book() for client in self.clients if client.is_authenticated]
        results = await asyncio.gather(*tasks)
        consolidated = []
        for res in results:
            consolidated.extend(res)
        return consolidated

    async def get_consolidated_mf_holdings(self) -> List[MFHolding]:
        tasks = [client.get_mf_holdings() for client in self.clients if client.is_authenticated]
        results = await asyncio.gather(*tasks)
        consolidated = []
        for res in results:
            consolidated.extend(res)
        return consolidated
