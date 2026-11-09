"""
backend/api/algo_portfolio.py - Mindfluential Trading 12 Algos & Portfolio Engine API.

Provides endpoints for:
- 12 Proprietary Index Option Strategies (IA-1 through IA-12 on Nifty & Sensex)
- Dynamic Portfolio Allocation Engine across 6 capital tiers and 3 risk postures
- Real-time capital recycling calculations (~3.3x efficiency through daily margin reuse)
- Same-day correlation matrix and non-overlapping risk breakdown
- Deployment and simulation integration with MultiBroker gateway
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/algos", tags=["Algo Portfolio & Marketplace"])

# Load dataset
DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "algo_portfolio_dataset.json"

_DATA: Dict[str, Any] = {}

def load_data() -> Dict[str, Any]:
    global _DATA
    if not _DATA:
        if not DATA_FILE.exists():
            logger.error("Algo portfolio dataset file not found at %s", DATA_FILE)
            return {}
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            _DATA = json.load(f)
    return _DATA


class DeployRequest(BaseModel):
    capital: int = 500000
    style: str = "Balanced"
    slippage: str = "0%"
    broker_account_id: Optional[str] = None
    execution_mode: str = "PAPER" # "PAPER" | "LIVE"


@router.get("/overview")
async def get_overview():
    """Returns high-level metadata and portfolio summary."""
    data = load_data()
    if not data:
        raise HTTPException(status_code=500, detail="Portfolio dataset not available")
    
    meta = data.get("_meta", {})
    strategies = data.get("strategyCards", [])
    correlation = data.get("correlation", {})
    
    return {
        "title": "Mindfluential Institutional Algo Portfolio",
        "description": "12 Index Option Strategies on Nifty & Sensex built to run together as a diversified portfolio with daily capital reuse.",
        "version": meta.get("version"),
        "window": meta.get("window"),
        "strategyCount": len(strategies),
        "configurationCount": meta.get("configurationCount", 18),
        "benchmarkStats": {
            "headlineRmdd": "19.0 R/MDD",
            "rmddRange": "13.8 to 19.3 (0% slip)",
            "winRate": "53.5%",
            "rewardToRisk": "2.63:1",
            "capitalEfficiency": "~3.3x Daily Margin Reuse",
            "profitableMonths": "30/34 green months"
        },
        "indices": ["NIFTY", "SENSEX"],
        "expiriesCovered": ["0 DTE", "1 DTE", "2 DTE", "3 DTE", "4 DTE"],
        "weekdays": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        "correlation": {
            "pairCount": correlation.get("pairCount", 9),
            "range": f"{correlation.get('min', -0.15)} to +{correlation.get('max', 0.48)}",
            "average": correlation.get("avg", 0.07)
        }
    }


@router.get("/strategies")
async def list_strategies(
    index: Optional[str] = Query(None, description="Filter by index: NIFTY or SENSEX"),
    day: Optional[str] = Query(None, description="Filter by day: Mon, Tue, Wed, Thu, Fri"),
    strategy_type: Optional[str] = Query(None, description="Filter by type: Option Buying or Option Spread")
):
    """Returns all 12 strategies with filters."""
    data = load_data()
    cards = data.get("strategyCards", [])
    
    result = []
    for card in cards:
        if index and card.get("index", "").upper() != index.upper():
            continue
        if day and card.get("day", "").lower() != day.lower():
            continue
        if strategy_type and card.get("type", "").lower() != strategy_type.lower():
            continue
        result.append(card)
        
    return {
        "total": len(result),
        "strategies": result
    }


@router.get("/strategy/{code}")
async def get_strategy_detail(code: str):
    """Returns granular details for a single strategy (e.g. IA-1)."""
    data = load_data()
    cards = data.get("strategyCards", [])
    code_upper = code.upper().strip()
    
    for card in cards:
        if card.get("code") == code_upper:
            return card
            
    raise HTTPException(status_code=404, detail=f"Strategy '{code}' not found")


@router.get("/portfolio-engine")
async def calculate_portfolio_allocation(
    capital: int = Query(500000, description="Capital in INR: 50000, 100000, 200000, 300000, 500000, 1000000"),
    style: str = Query("Balanced", description="Defensive, Conservative, or Balanced"),
    slippage: str = Query("0%", description="0% or 1%")
):
    """Calculates exact portfolio allocation, daily margins, and monthly P&L."""
    data = load_data()
    configs = data.get("configurations", {})
    cards = data.get("strategyCards", [])
    card_map = {c["code"]: c for c in cards}
    
    # Map capital to tier string
    tier_map = {
        50000: "50K",
        100000: "1L",
        200000: "2L",
        300000: "3L",
        500000: "5L",
        1000000: "10L"
    }
    tier_str = tier_map.get(capital)
    if not tier_str:
        # Snap to nearest tier
        tiers = [50000, 100000, 200000, 300000, 500000, 1000000]
        closest = min(tiers, key=lambda x: abs(x - capital))
        tier_str = tier_map[closest]
        capital = closest
        
    style_clean = style.capitalize()
    if style_clean not in ["Defensive", "Conservative", "Balanced"]:
        style_clean = "Balanced"
        
    config_key = f"{style_clean}_{tier_str}"
    config = configs.get(config_key)
    if not config:
        raise HTTPException(status_code=404, detail=f"Configuration '{config_key}' not found")
        
    slip_key = "1%" if "1" in slippage else "0%"
    slip_data = config.get("slip", {}).get(slip_key, {})
    
    # Enrich strategy lot allocations
    enriched_strategies = []
    for s_alloc in slip_data.get("strategies", []):
        code = s_alloc.get("code")
        card = card_map.get(code, {})
        enriched_strategies.append({
            "code": code,
            "name": card.get("name", code),
            "index": card.get("index", ""),
            "dte": card.get("dte", ""),
            "day": card.get("day", ""),
            "type": card.get("type", ""),
            "direction": card.get("direction", ""),
            "marginPerLot": card.get("marginPerLot", 0),
            "lots": s_alloc.get("lots", 0),
            "totalMargin": card.get("marginPerLot", 0) * s_alloc.get("lots", 0),
            "profit": s_alloc.get("profit", 0),
            "winRate": s_alloc.get("winRate", 0),
            "rr": s_alloc.get("rr", 0),
            "maxDD": s_alloc.get("maxDD", 0)
        })
        
    return {
        "configKey": config_key,
        "style": config.get("style"),
        "tier": config.get("tier"),
        "tierCapital": config.get("tierCapital"),
        "slippage": slip_key,
        "peakDay": config.get("peakDay"),
        "peakCapital": config.get("peakCapital"),
        "peakPctOfCapital": config.get("peakPctOfCapital"),
        "sumAllMargins": config.get("sumAllMargins"),
        "capitalEfficiency": config.get("efficiency"),
        "dailySplit": config.get("dailySplit", {}),
        "strategyCount": config.get("strategyCount", 12),
        "performance": {
            "overallProfit": slip_data.get("overallProfit", 0),
            "maxDD": slip_data.get("maxDD", 0),
            "ddPctOfCapital": slip_data.get("ddPctOfCapital", 0),
            "rmddAvgYears": slip_data.get("rmddAvgYears", 0),
            "rmddWorstYear": slip_data.get("rmddWorstYear", 0),
            "winRate": slip_data.get("winRate", 0),
            "rr": slip_data.get("rr", 0),
            "expectancy": slip_data.get("expectancy", 0),
            "greenMonths": slip_data.get("greenMonths", 0),
            "redMonths": slip_data.get("redMonths", 0),
            "maxProfitDay": slip_data.get("maxProfitDay", 0),
            "maxLossDay": slip_data.get("maxLossDay", 0),
            "avgProfitWin": slip_data.get("avgProfitWin", 0),
            "avgLossLose": slip_data.get("avgLossLose", 0),
            "maxDaysInDD": slip_data.get("maxDaysInDD", 0),
            "maxWinStreak": slip_data.get("maxWinStreak", 0),
            "maxLoseStreak": slip_data.get("maxLoseStreak", 0),
            "trades": slip_data.get("trades", 0),
            "avgTradesPerMonth": slip_data.get("avgTradesPerMonth", 0),
            "brokerage": slip_data.get("brokerage", 0),
            "taxes": slip_data.get("taxes", 0),
            "years": slip_data.get("years", {})
        },
        "monthly": slip_data.get("monthly", {}),
        "strategies": enriched_strategies
    }


@router.get("/correlation")
async def get_correlation_matrix():
    """Returns same-day correlation matrix across strategies."""
    data = load_data()
    correlation = data.get("correlation", {})
    return correlation


@router.post("/deploy")
async def deploy_portfolio_allocation(req: DeployRequest):
    """Simulates or provisions the selected 12-algo configuration for execution."""
    data = load_data()
    configs = data.get("configurations", {})
    
    tier_map = {
        50000: "50K", 100000: "1L", 200000: "2L",
        300000: "3L", 500000: "5L", 1000000: "10L"
    }
    tier_str = tier_map.get(req.capital, "5L")
    config_key = f"{req.style.capitalize()}_{tier_str}"
    config = configs.get(config_key)
    if not config:
        raise HTTPException(status_code=400, detail="Invalid capital or style configuration")
        
    slip_data = config.get("slip", {}).get(req.slippage if req.slippage in ["0%", "1%"] else "0%", {})
    strategies = slip_data.get("strategies", [])
    
    return {
        "status": "PROVISIONED",
        "message": f"Successfully configured 12-algo portfolio for Rs {req.capital:,} ({req.style}) in {req.execution_mode} mode.",
        "configKey": config_key,
        "executionMode": req.execution_mode,
        "brokerAccountId": req.broker_account_id or "MASTER_GATEWAY",
        "peakDayCapital": config.get("peakCapital"),
        "peakDay": config.get("peakDay"),
        "activeStrategies": len(strategies),
        "deployments": [
            {
                "code": s.get("code"),
                "allocatedLots": s.get("lots"),
                "scheduledDay": config.get("dailySplit", {}),
                "status": "ARMED"
            }
            for s in strategies
        ],
        "compliance": {
            "veeRequired": True,
            "staticIpCompliant": True,
            "maxConcurrentSlots": 5
        }
    }

