"""Base broker client definition and data models."""
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Dict, Any, Optional
import datetime

@dataclass
class OrderResponse:
    order_id: str
    status: str
    message: str
    
    @classmethod
    def from_dict(cls, data: dict) -> OrderResponse:
        return cls(**data)

@dataclass
class Order:
    order_id: str
    symbol: str
    tx_type: str
    qty: int
    price: float
    status: str
    broker: str
    account_id: str
    timestamp: datetime.datetime
    order_type: str = "LIMIT"
    product: str = "CNC"
    trigger_price: float = 0.0
    
    @classmethod
    def from_dict(cls, data: dict) -> Order:
        return cls(**data)

@dataclass
class Holding:
    symbol: str
    qty: int
    avg_price: float
    current_price: float
    pnl: float
    pnl_pct: float
    broker: str
    account_id: str
    
    @classmethod
    def from_dict(cls, data: dict) -> Holding:
        return cls(**data)

@dataclass
class MFHolding:
    fund_name: str
    folio: str
    quantity: float
    average_nav: float
    last_nav: float
    invested_amount: float
    current_value: float
    pnl: float
    pnl_pct: float
    broker: str
    account_id: str

    @classmethod
    def from_dict(cls, data: dict) -> MFHolding:
        return cls(**data)

@dataclass
class SIPItem:
    sip_id: str
    fund_name: str
    installment_amount: float
    frequency: str
    next_trigger_date: str
    status: str
    completed_installments: int
    broker: str
    account_id: str

    @classmethod
    def from_dict(cls, data: dict) -> SIPItem:
        return cls(**data)

@dataclass
class Position:
    symbol: str
    qty: int
    avg_price: float
    current_price: float
    pnl: float
    product: str
    broker: str
    account_id: str
    
    @classmethod
    def from_dict(cls, data: dict) -> Position:
        return cls(**data)

@dataclass
class MarginInfo:
    available_cash: float
    used_margin: float
    total_collateral: float
    broker: str
    account_id: str
    
    @classmethod
    def from_dict(cls, data: dict) -> MarginInfo:
        return cls(**data)

@dataclass
class Quote:
    symbol: str
    ltp: float
    open: float
    high: float
    low: float
    close: float
    volume: int
    change_pct: float
    
    @classmethod
    def from_dict(cls, data: dict) -> Quote:
        return cls(**data)

class BrokerClient(ABC):
    @abstractmethod
    async def authenticate(self) -> bool:
        pass

    @abstractmethod
    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0) -> OrderResponse:
        pass

    @abstractmethod
    async def get_holdings(self) -> List[Holding]:
        pass

    @abstractmethod
    async def get_mf_holdings(self) -> List[MFHolding]:
        pass

    @abstractmethod
    async def get_positions(self) -> List[Position]:
        pass

    @abstractmethod
    async def get_margins(self) -> MarginInfo:
        pass

    @abstractmethod
    async def get_order_book(self) -> List[Order]:
        pass

    async def get_sips(self) -> List[SIPItem]:
        return []

    @abstractmethod
    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        pass

    @property
    @abstractmethod
    def is_authenticated(self) -> bool:
        pass

    @property
    @abstractmethod
    def account_id(self) -> str:
        pass

    @property
    @abstractmethod
    def broker_name(self) -> str:
        pass
