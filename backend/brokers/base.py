"""Base broker client definition and data models."""
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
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
    average_price: float = 0.0
    filled_qty: int = 0
    status_message: str = ""
    exchange_order_id: str = ""
    variety: str = "regular"
    is_amo: bool = False
    is_paper: bool = False
    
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
    close_price: float = 0.0
    day_change: float = 0.0
    day_change_pct: float = 0.0
    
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
    tradingsymbol: str = ""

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
    tradingsymbol: str = ""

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
    depth: Optional[Dict[str, Any]] = None
    buy_quantity: int = 0
    sell_quantity: int = 0
    lower_circuit_limit: float = 0.0
    upper_circuit_limit: float = 0.0
    
    @classmethod
    def from_dict(cls, data: dict) -> Quote:
        return cls(**data)

# ── New dataclasses added with kite_ext full-API integration ─────────────────

@dataclass
class GTTOrder:
    """A Good Till Triggered (GTT) order."""
    trigger_id: Any            # int (Zerodha) or str (Upstox e.g. GTT-C26131100000174)
    trigger_type: str          # 'single' or 'two-leg'
    status: str                # active, triggered, disabled, expired, cancelled, rejected, deleted
    symbol: str
    exchange: str
    trigger_values: List[float]
    last_price: float
    created_at: str
    updated_at: str
    orders: List[Dict[str, Any]] = field(default_factory=list)
    broker: str = ""
    account_id: str = ""

    @classmethod
    def from_kite(cls, raw: dict, broker: str, account_id: str) -> GTTOrder:
        cond = raw.get("condition", {})
        return cls(
            trigger_id    = raw.get("id", 0),
            trigger_type  = raw.get("type", ""),
            status        = raw.get("status", ""),
            symbol        = cond.get("tradingsymbol", ""),
            exchange      = cond.get("exchange", ""),
            trigger_values= cond.get("trigger_values", []),
            last_price    = cond.get("last_price", 0.0),
            created_at    = str(raw.get("created_at", "")),
            updated_at    = str(raw.get("updated_at", "")),
            orders        = raw.get("orders", []),
            broker        = broker,
            account_id    = account_id,
        )

    @classmethod
    def from_upstox(cls, raw: dict, broker: str, account_id: str) -> GTTOrder:
        rules = raw.get("rules", []) or []
        trigger_vals = [float(r.get("trigger_price", 0.0)) for r in rules if "trigger_price" in r]
        gtt_type = "two-leg" if len(rules) > 1 or raw.get("type") == "OCO" else "single"

        rule_status = (rules[0].get("status") if rules else None) or "active"
        norm_status = {
            "SCHEDULED": "active",
            "ACTIVE": "active",
            "TRIGGERED": "triggered",
            "CANCELLED": "cancelled",
            "REJECTED": "rejected",
            "EXPIRED": "expired"
        }.get(rule_status.upper(), rule_status.lower())

        orders = []
        for r in rules:
            orders.append({
                "transaction_type": r.get("transaction_type", raw.get("transaction_type", "BUY")),
                "quantity": raw.get("quantity", 1),
                "order_type": r.get("order_type", "LIMIT"),
                "product": "CNC" if raw.get("product") == "D" else ("MIS" if raw.get("product") == "I" else raw.get("product", "CNC")),
                "price": float(r.get("price") or r.get("trigger_price") or 0.0),
                "trigger_price": float(r.get("trigger_price", 0.0)),
                "strategy": r.get("strategy", ""),
                "order_id": r.get("order_id"),
            })

        return cls(
            trigger_id    = raw.get("gtt_order_id", ""),
            trigger_type  = gtt_type,
            status        = norm_status,
            symbol        = raw.get("trading_symbol", ""),
            exchange      = str(raw.get("exchange", "NSE")).replace("_EQ", "").replace("_FO", ""),
            trigger_values= trigger_vals,
            last_price    = float(raw.get("last_price", 0.0)),
            created_at    = str(raw.get("created_at", "")),
            updated_at    = str(raw.get("updated_at", "")),
            orders        = orders,
            broker        = broker,
            account_id    = account_id,
        )


@dataclass
class Trade:
    """An executed trade (fill)."""
    trade_id: str
    order_id: str
    symbol: str
    exchange: str
    tx_type: str           # BUY / SELL
    quantity: int
    price: float
    product: str
    fill_timestamp: str
    broker: str = ""
    account_id: str = ""

    @classmethod
    def from_kite(cls, raw: dict, broker: str, account_id: str) -> Trade:
        return cls(
            trade_id      = str(raw.get("trade_id", "")),
            order_id      = str(raw.get("order_id", "")),
            symbol        = raw.get("tradingsymbol", ""),
            exchange      = raw.get("exchange", ""),
            tx_type       = raw.get("transaction_type", ""),
            quantity      = int(raw.get("quantity", 0)),
            price         = float(raw.get("average_price") or raw.get("price") or 0.0),
            product       = raw.get("product", ""),
            fill_timestamp= str(raw.get("fill_timestamp", raw.get("order_timestamp", ""))),
            broker        = broker,
            account_id    = account_id,
        )


@dataclass
class MFOrder:
    """A mutual fund order (purchase or redemption)."""
    order_id: str
    fund_name: str
    tradingsymbol: str
    tx_type: str            # BUY / SELL
    status: str
    quantity: float
    amount: float
    last_price: float
    placed_by: str
    purchase_type: str      # FRESH / ADDITIONAL
    broker: str = ""
    account_id: str = ""

    @classmethod
    def from_kite(cls, raw: dict, broker: str, account_id: str) -> MFOrder:
        return cls(
            order_id      = str(raw.get("order_id", "")),
            fund_name     = str(raw.get("fund") or raw.get("tradingsymbol") or ""),
            tradingsymbol = raw.get("tradingsymbol", ""),
            tx_type       = raw.get("transaction_type", ""),
            status        = raw.get("status", ""),
            quantity      = float(raw.get("quantity", 0.0)),
            amount        = float(raw.get("amount", 0.0)),
            last_price    = float(raw.get("last_price", 0.0)),
            placed_by     = raw.get("placed_by", ""),
            purchase_type = raw.get("purchase_type", ""),
            broker        = broker,
            account_id    = account_id,
        )


@dataclass
class Instrument:
    """A tradable instrument from the instruments master."""
    instrument_token: int
    exchange_token: int
    tradingsymbol: str
    name: str
    last_price: float
    expiry: Any              # datetime.date or ""
    strike: float
    tick_size: float
    lot_size: int
    instrument_type: str    # EQ, FUT, CE, PE, etc.
    segment: str
    exchange: str

    @classmethod
    def from_kite(cls, raw: dict) -> Instrument:
        return cls(
            instrument_token = int(raw.get("instrument_token", 0)),
            exchange_token   = int(raw.get("exchange_token", 0)),
            tradingsymbol    = raw.get("tradingsymbol", ""),
            name             = raw.get("name", ""),
            last_price       = float(raw.get("last_price", 0.0)),
            expiry           = raw.get("expiry", ""),
            strike           = float(raw.get("strike", 0.0)),
            tick_size        = float(raw.get("tick_size", 0.0)),
            lot_size         = int(raw.get("lot_size", 1)),
            instrument_type  = raw.get("instrument_type", ""),
            segment          = raw.get("segment", ""),
            exchange         = raw.get("exchange", ""),
        )


@dataclass
class OHLCBar:
    """A single OHLCV candle from historical data."""
    date: Any           # datetime.datetime
    open: float
    high: float
    low: float
    close: float
    volume: int
    oi: int = 0         # open interest (futures/options only)


@dataclass
class PnLRecord:
    """A P&L record from Zerodha Console reports."""
    tradingsymbol: str
    exchange: str
    segment: str
    buy_qty: float
    buy_value: float
    sell_qty: float
    sell_value: float
    realized_pnl: float
    unrealized_pnl: float = 0.0
    broker: str = ""
    account_id: str = ""


@dataclass
class TradeRecord:
    """A trade record from the Zerodha Console tradebook."""
    trade_id: str
    order_id: str
    tradingsymbol: str
    exchange: str
    segment: str
    tx_type: str
    quantity: float
    price: float
    trade_date: str
    product: str = ""
    broker: str = ""
    account_id: str = ""


class BrokerClient(ABC):
    config: Any = None
    _is_authenticated: bool = False
    _last_auth_error: str = ""

    @abstractmethod
    async def authenticate(self) -> bool:
        pass

    @abstractmethod
    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0, **kwargs) -> OrderResponse:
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

    async def cancel_order(self, order_id: str, **kwargs: Any) -> bool:
        return True

    async def modify_order(self, order_id: str, **kwargs: Any) -> Any:
        return order_id

    async def get_sips(self) -> List[SIPItem]:
        return []

    @abstractmethod
    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        pass

    # Optional extended capabilities - return empty/None by default
    async def get_gtt_orders(self) -> List[GTTOrder]:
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
        return {}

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
        return {}

    async def delete_gtt(self, trigger_id: Any) -> bool:
        return False

    async def get_trades(self) -> List[Trade]:
        return []

    async def get_order_trades(self, order_id: str) -> List[Trade]:
        return []

    async def get_mf_orders(self) -> List[MFOrder]:
        return []

    async def get_historical_data(
        self,
        instrument_token: Any,
        from_date: str,
        to_date: str,
        interval: str = "day",
        continuous: bool = False,
        oi: bool = False,
    ) -> List[OHLCBar]:
        return []

    async def get_ltp(self, symbols: List[str]) -> Dict[str, float]:
        return {}

    async def get_ohlc(self, symbols: List[str]) -> Dict[str, Any]:
        return {}

    async def get_instruments(self, exchange: Optional[str] = None) -> List[Instrument]:
        return []

    async def get_order_margins(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return []

    async def get_basket_margins(self, orders: List[Dict[str, Any]]) -> Dict[str, Any]:
        return {}

    async def get_virtual_contract_note(self, orders: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return []

    async def get_pnl_report(self, from_date: str, to_date: str, segment: Optional[str] = None) -> List[PnLRecord]:
        return []

    async def get_tradebook(self, from_date: str, to_date: str, segment: Optional[str] = None) -> List[TradeRecord]:
        return []

    async def get_ledger(self, from_date: str, to_date: str, segment: Optional[str] = "EQ", **kwargs: Any) -> List[Dict[str, Any]]:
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
        return False

    async def exit_positions(self, segment: Optional[str] = None, **kwargs: Any) -> Dict[str, Any]:
        return {"status": "success", "orders": [], "message": "No open positions to exit."}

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
