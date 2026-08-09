"""Portfolio & Risk API supporting consolidated, individual, and family portfolio analysis."""
from __future__ import annotations
from typing import Optional
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(prefix="/api/portfolio", tags=["Portfolio"])

class OrderVerifyRequest(BaseModel):
    symbol: str
    quantity: int
    price: float

@router.get("/holdings")
async def get_holdings(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_holdings(account_id)

@router.get("/mf-holdings")
async def get_mf_holdings(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_mf_holdings(account_id)

@router.get("/sips")
async def get_sips(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_sips(account_id)

@router.get("/positions")
async def get_positions(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_positions(account_id)

@router.get("/summary")
async def get_summary(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_portfolio_summary(account_id)

@router.get("/risk-score")
async def get_risk_score(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings = await pm.get_consolidated_holdings(account_id)
    mf_holdings = await pm.get_consolidated_mf_holdings(account_id)
    positions = await pm.get_consolidated_positions(account_id)
    summary = await pm.get_portfolio_summary(account_id)

    return rm.calculate_portfolio_risk_metrics(holdings, mf_holdings, positions, summary)

@router.get("/risk/deep")
async def get_deep_risk_profile(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings = await pm.get_consolidated_holdings(account_id)
    mf_holdings = await pm.get_consolidated_mf_holdings(account_id)
    positions = await pm.get_consolidated_positions(account_id)
    sips = await pm.get_consolidated_sips(account_id)
    summary = await pm.get_portfolio_summary(account_id)

    return rm.get_deep_risk_profile(holdings, mf_holdings, positions, sips, summary)

@router.get("/risk/trajectory")
async def get_risk_trajectory(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings = await pm.get_consolidated_holdings(account_id)
    mf_holdings = await pm.get_consolidated_mf_holdings(account_id)
    sips = await pm.get_consolidated_sips(account_id)

    return rm.build_trajectory_data(holdings, mf_holdings, sips)

@router.get("/analyzer")
async def get_analyzer(request: Request):
    pm = request.app.state.portfolio_manager
    return await pm.get_family_portfolio_analysis()

@router.get("/margins")
async def get_margins(request: Request):
    orchestrator = request.app.state.orchestrator
    margins = []
    for client in orchestrator.clients:
        if client.is_authenticated:
            m = await client.get_margins()
            margins.append(m.__dict__)
    return {"margins": margins}

@router.get("/risk-status")
async def get_risk_status(request: Request):
    rm = request.app.state.risk_manager
    pm = request.app.state.portfolio_manager
    summary = await pm.get_portfolio_summary()
    tot_val = summary.get("total_value") or 0.0
    tot_pnl = summary.get("total_pnl") or 0.0
    return rm.get_risk_status(tot_val, tot_pnl)

class PositionConvertRequest(BaseModel):
    account_id: str
    exchange: str
    tradingsymbol: str
    transaction_type: str
    position_type: str
    quantity: int
    old_product: str
    new_product: str

@router.post("/positions/convert")
async def convert_position(request: Request, payload: PositionConvertRequest):
    orchestrator = request.app.state.orchestrator
    client = orchestrator.get_client(payload.account_id)
    if not client:
        raise HTTPException(status_code=404, detail=f"Account {payload.account_id} not found")
    if hasattr(client, "convert_position"):
        res = await client.convert_position(
            exchange=payload.exchange,
            tradingsymbol=payload.tradingsymbol,
            transaction_type=payload.transaction_type,
            position_type=payload.position_type,
            quantity=payload.quantity,
            old_product=payload.old_product,
            new_product=payload.new_product,
        )
        return {"status": "success" if res else "failed", "converted": res}
    raise HTTPException(status_code=400, detail="Broker does not support position conversion")
