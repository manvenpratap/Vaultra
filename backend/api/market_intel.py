"""
backend/api/market_intel.py

FastAPI router exposing:
- /api/market/regime (O'Neil Nifty 50 / Bank Nifty Distribution Days & FTD status)
- /api/market/institutional-flow (Daily FII/DII Net Cash & F&O Open Interest Long Ratio)
- /api/screeners/vcp (Minervini Volatility Contraction Pattern candidates for Nifty 500)
- /api/screeners/stockbee (Stockbee Episodic Pivots & 4% Momentum Bursts)
- /api/risk/exposure-coach (Multi-account exposure posture & drawdown sentinel)
"""
from __future__ import annotations

import logging
from typing import Dict, Any, Optional
from fastapi import APIRouter, Query, HTTPException

from orchestrator.nifty_regime import NiftyRegimeEngine
from orchestrator.fii_dii_flow import FiiDiiFlowEngine
from orchestrator.vcp_screener import IndianVCPScreener
from orchestrator.stockbee_screener import StockbeeIndianScreener
from orchestrator.exposure_coach import VaultraExposureCoach
from orchestrator.risk_manager import RiskManager
from pydantic import BaseModel, Field
from dataclasses import asdict

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/market-intel", tags=["market-intel"])

class PositionSizeRequest(BaseModel):
    symbol: str
    entry_price: float
    stop_loss: float
    account_id: str = "vault_personal"
    account_capital: float = 1_000_000.0
    risk_pct: float = Field(default=1.0, ge=0.1, le=5.0)

# Module singletons
_regime_engine: Optional[NiftyRegimeEngine] = None
_fii_dii_engine: Optional[FiiDiiFlowEngine] = None
_vcp_screener: Optional[IndianVCPScreener] = None
_stockbee_screener: Optional[StockbeeIndianScreener] = None
_exposure_coach: Optional[VaultraExposureCoach] = None
_risk_manager: Optional[RiskManager] = None

def get_regime_engine() -> NiftyRegimeEngine:
    global _regime_engine
    if _regime_engine is None:
        _regime_engine = NiftyRegimeEngine()
    return _regime_engine

def get_fii_dii_engine() -> FiiDiiFlowEngine:
    global _fii_dii_engine
    if _fii_dii_engine is None:
        _fii_dii_engine = FiiDiiFlowEngine()
    return _fii_dii_engine

def get_vcp_screener() -> IndianVCPScreener:
    global _vcp_screener
    if _vcp_screener is None:
        _vcp_screener = IndianVCPScreener()
    return _vcp_screener

def get_stockbee_screener() -> StockbeeIndianScreener:
    global _stockbee_screener
    if _stockbee_screener is None:
        _stockbee_screener = StockbeeIndianScreener()
    return _stockbee_screener

def get_exposure_coach() -> VaultraExposureCoach:
    global _exposure_coach
    if _exposure_coach is None:
        _exposure_coach = VaultraExposureCoach(get_regime_engine(), get_fii_dii_engine())
    return _exposure_coach

def get_risk_manager() -> RiskManager:
    global _risk_manager
    if _risk_manager is None:
        _risk_manager = RiskManager()
    return _risk_manager


@router.get("/regime")
async def get_market_regime(
    symbol: str = Query("^NSEI", description="Index ticker: ^NSEI (Nifty 50) or ^NSEBANK (Bank Nifty)")
) -> Dict[str, Any]:
    """Return O'Neil IBD Distribution Day count, invalidation status, and market regime."""
    try:
        engine = get_regime_engine()
        state = await engine.evaluate_regime(symbol)
        return asdict(state)
    except Exception as e:
        logger.error(f"Error evaluating market regime for {symbol}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/institutional-flow")
async def get_institutional_flow() -> Dict[str, Any]:
    """Return latest FII/DII net cash market flows, F&O Participant Open Interest, and sentiment score."""
    try:
        engine = get_fii_dii_engine()
        snapshot = engine.get_latest_sentiment()
        return asdict(snapshot)
    except Exception as e:
        logger.error(f"Error fetching institutional flow: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/screeners/vcp")
async def get_vcp_candidates(
    force_refresh: bool = Query(False, description="Bypass cache and rescan universe")
) -> Dict[str, Any]:
    """Screen Nifty universe for Minervini Volatility Contraction Pattern (VCP) setups."""
    try:
        screener = get_vcp_screener()
        candidates = await screener.scan_universe(force_refresh=force_refresh)
        return {
            "screener": "Minervini VCP",
            "count": len(candidates),
            "candidates": [asdict(c) for c in candidates]
        }
    except Exception as e:
        logger.error(f"Error executing VCP screener: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/screeners/stockbee")
async def get_stockbee_candidates(
    force_refresh: bool = Query(False, description="Bypass cache and rescan universe")
) -> Dict[str, Any]:
    """Screen Nifty universe for Stockbee Episodic Pivots (EP) and 4% Momentum Bursts (MB)."""
    try:
        screener = get_stockbee_screener()
        candidates = await screener.scan_universe(force_refresh=force_refresh)
        return {
            "screener": "Stockbee Momentum (EP / 4% MB)",
            "count": len(candidates),
            "candidates": [asdict(c) for c in candidates]
        }
    except Exception as e:
        logger.error(f"Error executing Stockbee screener: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/risk/exposure-coach")
async def get_exposure_coach_posture(
    symbol: str = Query("^NSEI", description="Benchmark index for regime tracking")
) -> Dict[str, Any]:
    """Synthesizes O'Neil regime, FII/DII institutional flow, and 5-vault circuit health into global posture."""
    try:
        coach = get_exposure_coach()
        rm = get_risk_manager()
        posture = await coach.evaluate_posture(symbol=symbol, account_circuits=rm.account_circuits)
        return asdict(posture)
    except Exception as e:
        logger.error(f"Error evaluating exposure posture: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/risk/position-size")
async def calculate_position_size(req: PositionSizeRequest) -> Dict[str, Any]:
    """Calculate ATR/Fixed Fractional position size and validate against account circuit breaker."""
    try:
        rm = get_risk_manager()
        result = rm.calculate_position_size(
            symbol=req.symbol,
            entry_price=req.entry_price,
            stop_loss=req.stop_loss,
            account_id=req.account_id,
            account_capital=req.account_capital,
            risk_pct=req.risk_pct
        )
        return result
    except Exception as e:
        logger.error(f"Error calculating position size: {e}")
        raise HTTPException(status_code=500, detail=str(e))
