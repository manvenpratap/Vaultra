"""MultiBrokerOrchestrator class."""
from __future__ import annotations
import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple
from brokers.base import BrokerClient, OrderResponse, Order, MFHolding

class MultiBrokerOrchestrator:
    def __init__(self, token_manager):
        self.token_manager = token_manager
        self.executor = ThreadPoolExecutor(max_workers=10)

    @property
    def clients(self) -> List[BrokerClient]:
        return self.token_manager.get_all_clients()

    async def execute_order_basket(self, symbol: str, total_qty: int, tx_type: str, order_type: str = 'MARKET', product: str = 'CNC') -> List[OrderResponse]:
        authenticated_clients = [c for c in self.clients if c.is_authenticated]
        if not authenticated_clients:
            raise ValueError("No authenticated brokers available")

        total_weight = sum(c.config.allocation_weight for c in authenticated_clients)
        tasks = []
        for client in authenticated_clients:
            qty = int((client.config.allocation_weight / total_weight) * total_qty)
            if qty > 0:
                tasks.append(client.place_order(symbol, qty, tx_type, order_type, product))
        
        return await asyncio.gather(*tasks)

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
