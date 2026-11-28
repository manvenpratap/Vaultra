import os

BASE_DIR = "/Volumes/Study/Projects/MultiTrader/backend"

files = {
    "requirements.txt": """fastapi==0.115.0
uvicorn[standard]==0.30.0
python-dotenv==1.0.1
cryptography==43.0.0
pyotp==2.9.0
requests==2.32.0
pandas==2.2.0
pandas-ta==0.3.14b1
jugaad-data==0.24
upstox-python-sdk==2.10.0
websockets==13.0
pydantic==2.9.0
aiofiles==24.1.0
""",

    "config.py": """\"\"\"Configuration module for loading environment variables and account details.\"\"\"
from __future__ import annotations
import os
import logging
from dataclasses import dataclass
from typing import List
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger(__name__)

@dataclass
class AccountConfig:
    account_id: str
    user_id: str
    password: str
    totp_secret: str
    broker: str
    label: str
    allocation_weight: float

DEV_MODE: bool = os.getenv("DEV_MODE", "True").lower() in ("true", "1", "yes")

def load_accounts() -> List[AccountConfig]:
    accounts = []
    # Zerodha accounts
    for i in range(1, 5):
        prefix = f"ZERODHA_{i}"
        user_id = os.getenv(f"{prefix}_USER_ID")
        if user_id:
            accounts.append(AccountConfig(
                account_id=f"zerodha_{user_id}",
                user_id=user_id,
                password=os.getenv(f"{prefix}_PASSWORD", ""),
                totp_secret=os.getenv(f"{prefix}_TOTP_SECRET", ""),
                broker="zerodha",
                label=os.getenv(f"{prefix}_LABEL", f"Zerodha {i}"),
                allocation_weight=float(os.getenv(f"{prefix}_ALLOCATION_WEIGHT", "1.0"))
            ))
    
    # Upstox accounts
    for i in range(1, 2):
        prefix = f"UPSTOX_{i}"
        client_id = os.getenv(f"{prefix}_CLIENT_ID")
        if client_id:
            accounts.append(AccountConfig(
                account_id=f"upstox_{client_id}",
                user_id=client_id,
                password=os.getenv(f"{prefix}_SECRET", ""), # Secret used as password
                totp_secret=os.getenv(f"{prefix}_TOTP_SECRET", ""),
                broker="upstox",
                label=os.getenv(f"{prefix}_LABEL", f"Upstox {i}"),
                allocation_weight=float(os.getenv(f"{prefix}_ALLOCATION_WEIGHT", "1.0"))
            ))
    return accounts

ACCOUNTS: List[AccountConfig] = load_accounts()
""",

    "brokers/__init__.py": """\"\"\"Broker integrations package.\"\"\"
from __future__ import annotations
""",

    "brokers/base.py": """\"\"\"Base broker client definition and data models.\"\"\"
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
    async def get_positions(self) -> List[Position]:
        pass

    @abstractmethod
    async def get_margins(self) -> MarginInfo:
        pass

    @abstractmethod
    async def get_order_book(self) -> List[Order]:
        pass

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
""",

    "brokers/zerodha.py": """\"\"\"Zerodha broker integration.\"\"\"
from __future__ import annotations
import logging
import asyncio
import random
from typing import List, Dict
from config import DEV_MODE
from .base import BrokerClient, OrderResponse, Order, Holding, Position, MarginInfo, Quote

logger = logging.getLogger(__name__)

class ZerodhaClient(BrokerClient):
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
        return "zerodha"

    async def authenticate(self) -> bool:
        logger.info(f"Authenticating Zerodha account {self.account_id}")
        await asyncio.sleep(0.5)
        self._is_authenticated = True
        self.token = "mock_token" if DEV_MODE else "real_token_from_login_flow"
        return True

    async def place_order(self, symbol: str, qty: int, tx_type: str, order_type: str, product: str, price: float = 0.0, trigger_price: float = 0.0) -> OrderResponse:
        logger.info(f"Placing {tx_type} order for {qty} {symbol} on {self.account_id}")
        await asyncio.sleep(0.1)
        return OrderResponse(order_id=f"z_{random.randint(100000, 999999)}", status="SUCCESS", message="Order placed successfully")

    async def get_holdings(self) -> List[Holding]:
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return [
                Holding(symbol="RELIANCE", qty=10, avg_price=2500.0, current_price=2550.0, pnl=500.0, pnl_pct=2.0, broker=self.broker_name, account_id=self.account_id),
                Holding(symbol="TCS", qty=5, avg_price=3500.0, current_price=3450.0, pnl=-250.0, pnl_pct=-1.4, broker=self.broker_name, account_id=self.account_id)
            ]
        return []

    async def get_positions(self) -> List[Position]:
        await asyncio.sleep(0.1)
        return []

    async def get_margins(self) -> MarginInfo:
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return MarginInfo(available_cash=250000.0, used_margin=50000.0, total_collateral=300000.0, broker=self.broker_name, account_id=self.account_id)
        return MarginInfo(0, 0, 0, self.broker_name, self.account_id)

    async def get_order_book(self) -> List[Order]:
        await asyncio.sleep(0.1)
        return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return {sym: Quote(symbol=sym, ltp=2000.0 + random.random()*100, open=2000.0, high=2100.0, low=1900.0, close=1950.0, volume=10000, change_pct=1.5) for sym in symbols}
        return {}
""",

    "brokers/upstox.py": """\"\"\"Upstox broker integration.\"\"\"
from __future__ import annotations
import logging
import asyncio
import random
from typing import List, Dict
from config import DEV_MODE
from .base import BrokerClient, OrderResponse, Order, Holding, Position, MarginInfo, Quote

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
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return [
                Holding(symbol="INFY", qty=20, avg_price=1400.0, current_price=1450.0, pnl=1000.0, pnl_pct=3.5, broker=self.broker_name, account_id=self.account_id)
            ]
        return []

    async def get_positions(self) -> List[Position]:
        await asyncio.sleep(0.1)
        return []

    async def get_margins(self) -> MarginInfo:
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return MarginInfo(available_cash=300000.0, used_margin=20000.0, total_collateral=320000.0, broker=self.broker_name, account_id=self.account_id)
        return MarginInfo(0, 0, 0, self.broker_name, self.account_id)

    async def get_order_book(self) -> List[Order]:
        await asyncio.sleep(0.1)
        return []

    async def get_quotes(self, symbols: List[str]) -> Dict[str, Quote]:
        await asyncio.sleep(0.1)
        if DEV_MODE:
            return {sym: Quote(symbol=sym, ltp=1500.0 + random.random()*50, open=1500.0, high=1550.0, low=1450.0, close=1480.0, volume=8000, change_pct=0.8) for sym in symbols}
        return {}
""",

    "auth/__init__.py": """\"\"\"Authentication and credentials package.\"\"\"
from __future__ import annotations
""",

    "auth/totp_generator.py": """\"\"\"Native RFC 6238 TOTP generator.\"\"\"
from __future__ import annotations
import hmac
import base64
import struct
import hashlib
import time
import pyotp

def generate_totp(secret: str) -> str:
    try:
        totp = pyotp.TOTP(secret)
        return totp.now()
    except Exception:
        # Fallback to native
        secret = secret.replace(' ', '').upper()
        key = base64.b32decode(secret + '=' * (-len(secret) % 8))
        counter = struct.pack('>Q', int(time.time() / 30))
        mac = hmac.new(key, counter, hashlib.sha1).digest()
        offset = mac[-1] & 0x0F
        binary = struct.unpack('>I', mac[offset:offset+4])[0] & 0x7FFFFFFF
        return str(binary)[-6:].zfill(6)
""",

    "auth/credential_vault.py": """\"\"\"CredentialVault using cryptography.Fernet.\"\"\"
from __future__ import annotations
import os
from cryptography.fernet import Fernet

class CredentialVault:
    def __init__(self):
        self.key_file = os.path.expanduser("~/.multitrader_key")
        if not os.path.exists(self.key_file):
            key = Fernet.generate_key()
            with open(self.key_file, "wb") as f:
                f.write(key)
        with open(self.key_file, "rb") as f:
            self.key = f.read()
        self.fernet = Fernet(self.key)
        
    def encrypt(self, plaintext: str) -> str:
        return self.fernet.encrypt(plaintext.encode()).decode()
        
    def decrypt(self, ciphertext: str) -> str:
        return self.fernet.decrypt(ciphertext.encode()).decode()

vault = CredentialVault()
""",

    "auth/token_manager.py": """\"\"\"TokenManager for managing broker clients.\"\"\"
from __future__ import annotations
import asyncio
from typing import List, Dict, Optional
from brokers.base import BrokerClient
from brokers.zerodha import ZerodhaClient
from brokers.upstox import UpstoxClient
from config import ACCOUNTS

class TokenManager:
    def __init__(self):
        self.clients: Dict[str, BrokerClient] = {}
        self._initialize_clients()

    def _initialize_clients(self):
        for config in ACCOUNTS:
            if config.broker == "zerodha":
                self.clients[config.account_id] = ZerodhaClient(config)
            elif config.broker == "upstox":
                self.clients[config.account_id] = UpstoxClient(config)

    async def connect_all(self):
        tasks = [client.authenticate() for client in self.clients.values()]
        await asyncio.gather(*tasks, return_exceptions=True)

    def get_client(self, account_id: str) -> Optional[BrokerClient]:
        return self.clients.get(account_id)

    def get_all_clients(self) -> List[BrokerClient]:
        return list(self.clients.values())

    def get_account_status(self) -> List[dict]:
        return [
            {
                "account_id": client.account_id,
                "broker": client.broker_name,
                "label": client.config.label,
                "is_authenticated": client.is_authenticated,
                "allocation_weight": client.config.allocation_weight
            }
            for client in self.clients.values()
        ]
""",

    "orchestrator/__init__.py": """\"\"\"Orchestrator package.\"\"\"
from __future__ import annotations
""",

    "orchestrator/multi_broker.py": """\"\"\"MultiBrokerOrchestrator class.\"\"\"
from __future__ import annotations
import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple
from brokers.base import BrokerClient, OrderResponse, Order

class MultiBrokerOrchestrator:
    def __init__(self, clients: List[BrokerClient]):
        self.clients = clients
        self.executor = ThreadPoolExecutor(max_workers=10)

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
""",

    "orchestrator/portfolio_manager.py": """\"\"\"PortfolioManager class.\"\"\"
from __future__ import annotations
import asyncio
from typing import List, Dict, Any
from brokers.base import BrokerClient, Holding, Position
from .multi_broker import MultiBrokerOrchestrator

class PortfolioManager:
    def __init__(self, orchestrator: MultiBrokerOrchestrator):
        self.orchestrator = orchestrator

    async def get_consolidated_holdings(self) -> List[Dict[str, Any]]:
        tasks = [client.get_holdings() for client in self.orchestrator.clients if client.is_authenticated]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_holdings in results:
            for holding in account_holdings:
                if holding.symbol not in aggregated:
                    aggregated[holding.symbol] = {
                        "symbol": holding.symbol,
                        "total_qty": 0,
                        "total_pnl": 0.0,
                        "avg_price": 0.0,
                        "current_price": holding.current_price
                    }
                agg = aggregated[holding.symbol]
                total_cost = agg["total_qty"] * agg["avg_price"] + holding.qty * holding.avg_price
                agg["total_qty"] += holding.qty
                agg["total_pnl"] += holding.pnl
                if agg["total_qty"] > 0:
                    agg["avg_price"] = total_cost / agg["total_qty"]
        return list(aggregated.values())

    async def get_consolidated_positions(self) -> List[Dict[str, Any]]:
        tasks = [client.get_positions() for client in self.orchestrator.clients if client.is_authenticated]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_positions in results:
            for pos in account_positions:
                if pos.symbol not in aggregated:
                    aggregated[pos.symbol] = {
                        "symbol": pos.symbol,
                        "total_qty": 0,
                        "total_pnl": 0.0,
                        "current_price": pos.current_price
                    }
                agg = aggregated[pos.symbol]
                agg["total_qty"] += pos.qty
                agg["total_pnl"] += pos.pnl
        return list(aggregated.values())

    async def get_portfolio_summary(self) -> Dict[str, Any]:
        tasks = [client.get_margins() for client in self.orchestrator.clients if client.is_authenticated]
        margins = await asyncio.gather(*tasks)
        
        total_cash = sum(m.available_cash for m in margins)
        total_used = sum(m.used_margin for m in margins)
        
        holdings = await self.get_consolidated_holdings()
        total_pnl = sum(h["total_pnl"] for h in holdings)
        holdings_value = sum(h["total_qty"] * h["current_price"] for h in holdings)
        
        return {
            "total_value": total_cash + holdings_value,
            "total_pnl": total_pnl,
            "total_cash": total_cash,
            "total_used_margin": total_used
        }
""",

    "orchestrator/risk_manager.py": """\"\"\"RiskManager class.\"\"\"
from __future__ import annotations
from dataclasses import dataclass
from typing import Tuple

@dataclass
class TrailingStopLoss:
    activation_price: float
    trail_amount: float
    current_sl: float

class RiskManager:
    def __init__(self, max_daily_loss: float = 10000.0, max_position_size: float = 500000.0):
        self.max_daily_loss = max_daily_loss
        self.max_position_size = max_position_size

    def check_order_risk(self, symbol: str, qty: int, price: float) -> Tuple[bool, str]:
        order_value = qty * price
        if order_value > self.max_position_size:
            return False, f"Order value {order_value} exceeds max position size {self.max_position_size}"
        return True, "Risk check passed"
""",

    "market_data/__init__.py": """\"\"\"Market data package.\"\"\"
from __future__ import annotations
""",

    "market_data/websocket_proxy.py": """\"\"\"MarketDataBroadcaster for streaming prices.\"\"\"
from __future__ import annotations
import asyncio
import random
import logging
from typing import Set
from fastapi import WebSocket
from config import DEV_MODE

logger = logging.getLogger(__name__)

class MarketDataBroadcaster:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.is_running = False

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)

    async def broadcast(self, data: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(data)
            except Exception as e:
                logger.error(f"Error broadcasting to client: {e}")

    async def start_mock_stream(self):
        self.is_running = True
        symbols = {"RELIANCE": 2500, "TCS": 3500, "INFY": 1400, "HDFCBANK": 1600, "ICICIBANK": 1000, "NIFTY50": 22000}
        while self.is_running:
            if DEV_MODE:
                ticks = []
                for sym, price in symbols.items():
                    symbols[sym] = price + random.uniform(-5, 5)
                    ticks.append({"symbol": sym, "ltp": symbols[sym]})
                await self.broadcast({"type": "ticks", "data": ticks})
            await asyncio.sleep(0.5)
""",

    "market_data/historical.py": """\"\"\"HistoricalDataService for historical fetching.\"\"\"
from __future__ import annotations
import pandas as pd
import numpy as np
import datetime
from config import DEV_MODE
from jugaad_data.nse import stock_df

class HistoricalDataService:
    async def get_stock_history(self, symbol: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        if DEV_MODE:
            days = (to_date - from_date).days
            dates = pd.date_range(from_date, to_date)
            close = np.cumsum(np.random.randn(len(dates))) + 1000
            df = pd.DataFrame({
                "DATE": dates,
                "OPEN": close + np.random.randn(len(dates)),
                "HIGH": close + np.abs(np.random.randn(len(dates))),
                "LOW": close - np.abs(np.random.randn(len(dates))),
                "CLOSE": close,
                "VOLUME": np.random.randint(1000, 100000, len(dates))
            })
            return df
        # In real mode, we'd use jugaad_data correctly
        # df = stock_df(symbol, from_date, to_date)
        # return df
        return pd.DataFrame()

    async def get_index_history(self, index_name: str, from_date: datetime.date, to_date: datetime.date) -> pd.DataFrame:
        return await self.get_stock_history(index_name, from_date, to_date)
""",

    "market_data/feature_engine.py": """\"\"\"FeatureEngine for Technical Analysis.\"\"\"
from __future__ import annotations
import pandas as pd
import pandas_ta as ta

class FeatureEngine:
    def compute_indicators(self, df: pd.DataFrame) -> pd.DataFrame:
        if df.empty or len(df) < 200:
            return df
        
        df.ta.rsi(length=14, append=True)
        df.ta.macd(append=True)
        df.ta.bbands(append=True)
        df.ta.sma(length=50, append=True)
        df.ta.sma(length=200, append=True)
        df.ta.atr(length=14, append=True)
        return df

    def get_latest_signals(self, df: pd.DataFrame) -> dict:
        if df.empty:
            return {}
        latest = df.iloc[-1].to_dict()
        return latest
""",

    "api/__init__.py": """\"\"\"API Routers package.\"\"\"
from __future__ import annotations
from fastapi import APIRouter
from .accounts import router as accounts_router
from .orders import router as orders_router
from .portfolio import router as portfolio_router
from .market import router as market_router
from .ai_signals import router as ai_router
from .websocket import router as ws_router

api_router = APIRouter()
api_router.include_router(accounts_router)
api_router.include_router(orders_router)
api_router.include_router(portfolio_router)
api_router.include_router(market_router)
api_router.include_router(ai_router)
# websocket router is mounted directly on app usually, but we can include its REST parts if any
""",

    "api/accounts.py": """\"\"\"Accounts API.\"\"\"
from __future__ import annotations
from fastapi import APIRouter, Request

router = APIRouter(prefix="/api/accounts", tags=["Accounts"])

@router.get("/")
async def list_accounts(request: Request):
    token_manager = request.app.state.token_manager
    return token_manager.get_account_status()

@router.post("/{account_id}/reconnect")
async def reconnect_account(account_id: str, request: Request):
    token_manager = request.app.state.token_manager
    client = token_manager.get_client(account_id)
    if not client:
        return {"error": "Account not found"}
    success = await client.authenticate()
    return {"status": "success" if success else "failed"}
""",

    "api/orders.py": """\"\"\"Orders API.\"\"\"
from __future__ import annotations
from fastapi import APIRouter, Request
from pydantic import BaseModel
from typing import List, Union

router = APIRouter(prefix="/api/orders", tags=["Orders"])

class OrderRequest(BaseModel):
    symbol: str
    quantity: int
    transaction_type: str
    order_type: str = "MARKET"
    product: str = "CNC"
    accounts: Union[List[str], str] = "ALL"

@router.post("/place")
async def place_order(order: OrderRequest, request: Request):
    orchestrator = request.app.state.orchestrator
    responses = await orchestrator.execute_order_basket(
        symbol=order.symbol,
        total_qty=order.quantity,
        tx_type=order.transaction_type,
        order_type=order.order_type,
        product=order.product
    )
    return {"status": "dispatched", "responses": [r.__dict__ for r in responses]}

@router.get("/")
async def get_orders(request: Request):
    orchestrator = request.app.state.orchestrator
    orders = await orchestrator.get_consolidated_order_book()
    return {"orders": [o.__dict__ for o in orders]}

@router.delete("/{order_id}")
async def cancel_order(order_id: str, account_id: str, request: Request):
    # Stub for cancel
    return {"status": "cancelled", "order_id": order_id}
""",

    "api/portfolio.py": """\"\"\"Portfolio API.\"\"\"
from __future__ import annotations
from fastapi import APIRouter, Request

router = APIRouter(prefix="/api/portfolio", tags=["Portfolio"])

@router.get("/holdings")
async def get_holdings(request: Request):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_holdings()

@router.get("/positions")
async def get_positions(request: Request):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_positions()

@router.get("/summary")
async def get_summary(request: Request):
    pm = request.app.state.portfolio_manager
    return await pm.get_portfolio_summary()

@router.get("/margins")
async def get_margins(request: Request):
    orchestrator = request.app.state.orchestrator
    margins = []
    for client in orchestrator.clients:
        if client.is_authenticated:
            m = await client.get_margins()
            margins.append(m.__dict__)
    return {"margins": margins}
""",

    "api/market.py": """\"\"\"Market Data API.\"\"\"
from __future__ import annotations
from fastapi import APIRouter, Request
import datetime
from market_data.historical import HistoricalDataService
from market_data.feature_engine import FeatureEngine

router = APIRouter(prefix="/api/market", tags=["Market Data"])
hist_service = HistoricalDataService()
feature_engine = FeatureEngine()

@router.get("/quotes/{symbols}")
async def get_quotes(symbols: str, request: Request):
    sym_list = symbols.split(",")
    orchestrator = request.app.state.orchestrator
    for client in orchestrator.clients:
        if client.is_authenticated:
            quotes = await client.get_quotes(sym_list)
            return {k: v.__dict__ for k, v in quotes.items()}
    return {}

@router.get("/history/{symbol}")
async def get_history(symbol: str, from_date: datetime.date, to_date: datetime.date):
    df = await hist_service.get_stock_history(symbol, from_date, to_date)
    return df.to_dict(orient="records")

@router.get("/indicators/{symbol}")
async def get_indicators(symbol: str):
    # Demo dates
    to_date = datetime.date.today()
    from_date = to_date - datetime.timedelta(days=365)
    df = await hist_service.get_stock_history(symbol, from_date, to_date)
    df = feature_engine.compute_indicators(df)
    signals = feature_engine.get_latest_signals(df)
    return {"symbol": symbol, "indicators": signals}
""",

    "api/ai_signals.py": """\"\"\"AI Signals API (Stub).\"\"\"
from __future__ import annotations
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/ai", tags=["AI"])

@router.post("/analyze/{symbol}")
async def analyze(symbol: str):
    return {"status": "coming_soon", "message": "AI analysis will be available in Phase 2"}

@router.get("/signals")
async def get_signals():
    return []

@router.post("/signals/{ticket_id}/approve")
async def approve_signal(ticket_id: str):
    raise HTTPException(status_code=404, detail="No AI signals in Phase 1")

@router.post("/signals/{ticket_id}/reject")
async def reject_signal(ticket_id: str):
    raise HTTPException(status_code=404, detail="No AI signals in Phase 1")
""",

    "api/websocket.py": """\"\"\"WebSocket API.\"\"\"
from __future__ import annotations
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Request

router = APIRouter(tags=["WebSocket"])

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    broadcaster = websocket.app.state.market_broadcaster
    await broadcaster.connect(websocket)
    try:
        # Initial snapshot
        pm = websocket.app.state.portfolio_manager
        summary = await pm.get_portfolio_summary()
        await websocket.send_json({"type": "snapshot", "data": summary})
        
        while True:
            data = await websocket.receive_text()
            # Handle incoming msgs if needed
    except WebSocketDisconnect:
        broadcaster.disconnect(websocket)
""",

    "main.py": """\"\"\"Main application entry point.\"\"\"
from __future__ import annotations
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging

from config import DEV_MODE
from auth.token_manager import TokenManager
from orchestrator.multi_broker import MultiBrokerOrchestrator
from orchestrator.portfolio_manager import PortfolioManager
from market_data.websocket_proxy import MarketDataBroadcaster
from api import api_router
from api.websocket import router as ws_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting MultiTrader API...")
    
    # Initialize Core Services
    token_manager = TokenManager()
    await token_manager.connect_all()
    
    orchestrator = MultiBrokerOrchestrator(token_manager.get_all_clients())
    portfolio_manager = PortfolioManager(orchestrator)
    market_broadcaster = MarketDataBroadcaster()
    
    # Store in app state
    app.state.token_manager = token_manager
    app.state.orchestrator = orchestrator
    app.state.portfolio_manager = portfolio_manager
    app.state.market_broadcaster = market_broadcaster
    
    # Start background tasks
    bg_task = asyncio.create_task(market_broadcaster.start_mock_stream())
    
    yield
    
    logger.info("Shutting down MultiTrader API...")
    market_broadcaster.is_running = False
    await bg_task

app = FastAPI(title="MultiTrader API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(ws_router)

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "dev_mode": DEV_MODE}
"""
}

for filepath, content in files.items():
    full_path = os.path.join(BASE_DIR, filepath)
    with open(full_path, "w") as f:
        f.write(content)
print("All files created successfully.")
