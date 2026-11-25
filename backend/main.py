"""Main application entry point."""
from __future__ import annotations
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging

from config import DEV_MODE
import state_db
from auth.token_manager import TokenManager
from orchestrator import (
    MultiBrokerOrchestrator,
    PortfolioManager,
    RiskManager,
    WealthEngine,
    SmartOrderRouter,
    algo_scheduler,
)
from market_data.websocket_proxy import MarketDataBroadcaster
from api import api_router
from api.websocket import router as ws_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Vaultra API...")
    
    # Initialize Core Services
    state_db.init_db()
    token_manager = TokenManager()
    await token_manager.connect_all()
    
    orchestrator = MultiBrokerOrchestrator(token_manager)
    portfolio_manager = PortfolioManager(orchestrator)
    risk_manager = RiskManager()
    wealth_engine = WealthEngine()
    algo_scheduler.set_orchestrator(orchestrator)
    if algo_scheduler.deployment is not None:
        algo_scheduler.start_background_monitor()
        logger.info("Resumed armed AlgoScheduler monitor from persisted SQLite state.")
    smart_order_router = SmartOrderRouter(orchestrator, token_manager)
    market_broadcaster = MarketDataBroadcaster()
    market_broadcaster.set_services(portfolio_manager, orchestrator, smart_order_router)
    
    # Store in app state
    app.state.token_manager = token_manager
    app.state.orchestrator = orchestrator
    app.state.portfolio_manager = portfolio_manager
    app.state.risk_manager = risk_manager
    app.state.wealth_engine = wealth_engine
    app.state.algo_scheduler = algo_scheduler
    app.state.smart_order_router = smart_order_router
    app.state.market_broadcaster = market_broadcaster
    
    # Start background tasks
    if algo_scheduler.deployment is not None:
        algo_scheduler.start_background_monitor()
    bg_task = asyncio.create_task(market_broadcaster.start_market_stream())
    
    yield
    
    logger.info("Shutting down Vaultra API...")
    algo_scheduler.stop_background_monitor()
    market_broadcaster.is_running = False
    await bg_task

app = FastAPI(title="Vaultra API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import socket

def get_lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
    except Exception:
        ip = '127.0.0.1'
    finally:
        s.close()
    return ip

app.include_router(api_router)
app.include_router(ws_router)

@app.get("/")
async def root_status():
    lan_ip = get_lan_ip()
    active_vaults = 0
    if hasattr(app.state, 'orchestrator') and app.state.orchestrator:
        active_vaults = len([c for c in app.state.orchestrator.clients if (c.is_authenticated() if callable(getattr(c, 'is_authenticated', False)) else bool(getattr(c, 'is_authenticated', False)))])
    return {
        "service": "Vaultra Desktop Vault Server",
        "status": "online",
        "version": "1.0.0",
        "lan_ip": lan_ip,
        "endpoint": f"http://{lan_ip}:8001",
        "endpoints": {
            "lan": f"http://{lan_ip}:8001",
            "localhost": "http://127.0.0.1:8001",
            "emulator": "http://10.0.2.2:8001",
            "health": "/health",
            "api_health": "/api/health",
            "server_info": "/api/server-info",
            "accounts": "/api/accounts/",
            "portfolio": "/api/portfolio/summary"
        },
        "authenticated_vaults": active_vaults
    }

@app.get("/health")
async def health_root():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "online": True}

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "dev_mode": DEV_MODE}

@app.get("/api/server-info")
async def server_info():
    lan_ip = get_lan_ip()
    active_vaults = 0
    if hasattr(app.state, 'orchestrator') and app.state.orchestrator:
        active_vaults = len([c for c in app.state.orchestrator.clients if (c.is_authenticated() if callable(getattr(c, 'is_authenticated', False)) else bool(getattr(c, 'is_authenticated', False)))])
    return {
        "service": "Vaultra Desktop Vault Server",
        "status": "online",
        "lan_ip": lan_ip,
        "port": 8001,
        "endpoint": f"http://{lan_ip}:8001",
        "emulator_endpoint": "http://10.0.2.2:8001",
        "localhost_endpoint": "http://127.0.0.1:8001",
        "authenticated_vaults": active_vaults
    }
