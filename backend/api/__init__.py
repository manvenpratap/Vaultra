"""API Routers package."""
from __future__ import annotations
from fastapi import APIRouter
from .accounts import router as accounts_router
from .orders import router as orders_router
from .portfolio import router as portfolio_router
from .market import router as market_router
from .ai_signals import router as ai_router
from .watchlists import router as watchlists_router
from .websocket import router as ws_router
from .gtt import router as gtt_router
from .reports import router as reports_router
from .mf import router as mf_router
from .backtest import router as backtest_router
from .news import router as news_router
from .profile import router as profile_router
from .wealth import router as wealth_router
from .derivatives import router as derivatives_router
from .smc import router as smc_router
from .algo_portfolio import router as algo_portfolio_router
from .market_intel import router as market_intel_router
from .preferences import router as preferences_router

api_router = APIRouter()
api_router.include_router(accounts_router)
api_router.include_router(orders_router)
api_router.include_router(portfolio_router)
api_router.include_router(market_router)
api_router.include_router(ai_router)
api_router.include_router(watchlists_router)
api_router.include_router(gtt_router)
api_router.include_router(reports_router)
api_router.include_router(mf_router)
api_router.include_router(backtest_router)
api_router.include_router(news_router)
api_router.include_router(profile_router)
api_router.include_router(wealth_router)
api_router.include_router(derivatives_router)
api_router.include_router(smc_router)
api_router.include_router(algo_portfolio_router)
api_router.include_router(market_intel_router)
api_router.include_router(preferences_router)
