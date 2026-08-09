"""Upstox broker integration."""
from __future__ import annotations
import logging
import asyncio
import random
from typing import List, Dict
from config import DEV_MODE
from .base import BrokerClient, OrderResponse, Order, Holding, MFHolding, Position, MarginInfo, Quote

logger = logging.getLogger(__name__)

class UpstoxClient(BrokerClient):
    def __init__(self, account_config):
        self.config = account_config
        self._is_authenticated = False
        self.token = None

    @property
    def is_authenticated(self) -> bool:
        return self._is_authenticated

    @property
    def account_id(self) -> str:
        return self.config.account_id

    @property
    def broker_name(self) -> str:
        return "upstox"

    async def authenticate(self) -> bool:
        logger.info(f"Authenticating Upstox account {self.account_id}")
        await asyncio.sleep(0.5)
        self._is_authenticated = True
        self.token = "mock_upstox_token" if DEV_MODE else "real_token"
        return True

    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0) -> OrderResponse:
        logger.info(f"Placing {tx_type} order for {qty} {symbol} on {self.account_id}")
        await asyncio.sleep(0.1)
        return OrderResponse(order_id=f"u_{random.randint(100000, 999999)}", status="SUCCESS", message="Order placed successfully")

    async def get_holdings(self) -> List[Holding]:
        await asyncio.sleep(0.05)
        return []

    async def get_mf_holdings(self) -> List[MFHolding]:
        await asyncio.sleep(0.05)
        return []

    async def get_positions(self) -> List[Position]:
        await asyncio.sleep(0.05)
        return []

    async def get_margins(self) -> MarginInfo:
        await asyncio.sleep(0.05)
        return MarginInfo(available_cash=0.0, used_margin=0.0, total_collateral=0.0, broker=self.broker_name, account_id=self.account_id)

    async def get_order_book(self) -> List[Order]:
        await asyncio.sleep(0.05)
        return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        await asyncio.sleep(0.05)
        return {}
