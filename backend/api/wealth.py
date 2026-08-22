import asyncio
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from typing import Optional, Dict, List, Any
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/wealth", tags=["Wealth Management"])

class AllocationRequest(BaseModel):
    equity: float
    mutual_fund: float
    cash: float

class ScheduleRequest(BaseModel):
    frequency: Optional[str] = None
    drift_threshold_pct: Optional[float] = None
    auto_execute: Optional[bool] = None

class ExecutePlanRequest(BaseModel):
    plan_id: str
    actions: List[Dict[str, Any]]

@router.get("/dashboard")
async def get_dashboard(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine
    rm = request.app.state.risk_manager

    holdings, mf_holdings, summary, sips, positions = await asyncio.gather(
        pm.get_consolidated_holdings(account_id),
        pm.get_consolidated_mf_holdings(account_id),
        pm.get_portfolio_summary(account_id),
        pm.get_consolidated_sips(account_id),
        pm.get_consolidated_positions(account_id),
    )

    target_alloc = we.get_target_allocation()
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)
    
    target_dict = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
    drift = we.compute_drift(target_dict, current_alloc)
    
    risk_profile = rm.calculate_portfolio_risk_metrics(holdings, mf_holdings, positions, summary)
    wealth_score = we.compute_wealth_score(drift, risk_profile, sips)

    return {
        "target_allocation": target_alloc,
        "current_allocation": current_alloc,
        "drift": drift,
        "wealth_score": wealth_score,
        "schedule": we.get_schedule(),
        "profile": we._load_profile()
    }

@router.get("/target-allocation")
async def get_target_allocation(request: Request):
    we = request.app.state.wealth_engine
    return we.get_target_allocation()

@router.put("/target-allocation")
async def set_target_allocation(request: Request, alloc: AllocationRequest):
    we = request.app.state.wealth_engine
    try:
        return we.set_custom_allocation({
            "equity": alloc.equity,
            "mutual_fund": alloc.mutual_fund,
            "cash": alloc.cash
        })
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/drift")
async def get_drift(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine

    holdings, mf_holdings, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id),
        pm.get_consolidated_mf_holdings(account_id),
        pm.get_portfolio_summary(account_id),
    )

    target_alloc = we.get_target_allocation()
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)
    
    target_dict = target_alloc if isinstance(target_alloc, dict) and "equity" in target_alloc else target_alloc.get("allocation", {})
    return we.compute_drift(target_dict, current_alloc)

@router.post("/rebalance-plan")
async def generate_rebalance_plan(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    we = request.app.state.wealth_engine

    holdings, mf_holdings, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id),
        pm.get_consolidated_mf_holdings(account_id),
        pm.get_portfolio_summary(account_id),
    )

    target_alloc = we.get_target_allocation()
    current_alloc = we.compute_current_allocation(holdings, mf_holdings, summary)
    
    plan = we.generate_rebalance_plan(target_alloc, current_alloc, holdings, mf_holdings, summary)
    return plan

@router.post("/rebalance-plan/execute")
async def execute_rebalance_plan(request: Request, payload: ExecutePlanRequest):
    we = request.app.state.wealth_engine
    orchestrator = request.app.state.orchestrator
    
    # Process sells/redeems
    sell_actions = [a for a in payload.actions if a.get("action") == "SELL"]
    results = []
    
    if sell_actions:
        # Dispatch sell basket
        basket = [
            {
                "symbol": a.get("symbol"),
                "quantity": a.get("quantity"),
                "price": a.get("price") or 0.0,
                "action": "SELL",
                "account_id": a.get("account_id")
            } for a in sell_actions
        ]
        
        # Fake execute for now, orchestrator.execute_order_basket might be real
        if hasattr(orchestrator, "execute_order_basket"):
            res = await orchestrator.execute_order_basket(basket)
            results.append(res)
        else:
            results.append({"status": "simulated_success", "basket": basket})

    plan_record = {
        "plan_id": payload.plan_id,
        "actions": payload.actions,
        "execution_results": results
    }
    we.record_rebalance_execution(plan_record)
    
    return {"status": "executed", "plan_id": payload.plan_id, "results": results}

@router.get("/schedule")
async def get_schedule(request: Request):
    we = request.app.state.wealth_engine
    return we.get_schedule()

@router.put("/schedule")
async def update_schedule(request: Request, req: ScheduleRequest):
    we = request.app.state.wealth_engine
    try:
        return we.update_schedule(
            frequency=req.frequency,
            drift_threshold=req.drift_threshold_pct,
            auto_execute=req.auto_execute
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/history")
async def get_history(request: Request):
    we = request.app.state.wealth_engine
    return we.get_plan_history()
