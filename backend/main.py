"""Main application entry point."""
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
from orchestrator.risk_manager import RiskManager
from orchestrator.smallcase_manager import SmallcaseManager
from market_data.websocket_proxy import MarketDataBroadcaster
from api import api_router
from api.websocket import router as ws_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Vaultra API...")
    
    # Initialize Core Services
    token_manager = TokenManager()
    await token_manager.connect_all()
    
    orchestrator = MultiBrokerOrchestrator(token_manager)
    portfolio_manager = PortfolioManager(orchestrator)
    risk_manager = RiskManager()
    from orchestrator.wealth_engine import WealthEngine
    wealth_engine = WealthEngine()
    smallcase_manager = SmallcaseManager(orchestrator)
    market_broadcaster = MarketDataBroadcaster()
    
    # Store in app state
    app.state.token_manager = token_manager
    app.state.orchestrator = orchestrator
    app.state.portfolio_manager = portfolio_manager
    app.state.risk_manager = risk_manager
    app.state.wealth_engine = wealth_engine
    app.state.smallcase_manager = smallcase_manager
    app.state.market_broadcaster = market_broadcaster
    
    # Start background tasks
    bg_task = asyncio.create_task(market_broadcaster.start_mock_stream())
    
    yield
    
    logger.info("Shutting down Vaultra API...")
    market_broadcaster.is_running = False
    await bg_task

app = FastAPI(title="Vaultra API", version="1.0.0", lifespan=lifespan)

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
