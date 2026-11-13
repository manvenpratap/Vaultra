"""Portfolio & Risk API supporting consolidated, individual, and family portfolio analysis."""
from __future__ import annotations
import asyncio
import logging
from typing import Optional
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/portfolio", tags=["Portfolio"])

class OrderVerifyRequest(BaseModel):
    symbol: str
    quantity: int
    price: float

@router.get("/holdings")
async def get_holdings(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_holdings(account_id, force_refresh=refresh)

@router.get("/mf-holdings")
async def get_mf_holdings(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh)

@router.get("/sips")
async def get_sips(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_sips(account_id, force_refresh=refresh)

@router.get("/positions")
async def get_positions(request: Request, account_id: Optional[str] = None, refresh: bool = False, execution_mode: Optional[str] = None):
    mode = (execution_mode or "REAL").upper()
    if mode == "PAPER":
        try:
            from orchestrator.algo_scheduler import algo_scheduler
            paper_data = algo_scheduler.get_paper_positions()
            raw_paper = paper_data.get("positions", [])
            formatted = []
            for p in raw_paper:
                formatted.append({
                    "symbol": p.get("symbol"),
                    "qty": p.get("qty", 0),
                    "total_qty": p.get("qty", 0),
                    "avgPrice": p.get("entry_price", 0.0),
                    "avg_price": p.get("entry_price", 0.0),
                    "currentPrice": p.get("current_price", 0.0),
                    "current_price": p.get("current_price", 0.0),
                    "pnl": p.get("pnl", 0.0),
                    "total_pnl": p.get("pnl", 0.0),
                    "product": "MIS [PAPER]",
                    "broker": p.get("broker", "PAPER"),
                    "accountId": p.get("account_id", "PAPER_SIM"),
                    "account_id": p.get("account_id", "PAPER_SIM"),
                    "is_paper": True,
                    "direction": p.get("direction", "Bullish"),
                    "strategy_name": p.get("strategy_name", "")
                })
            return formatted
        except Exception as exc:
            logger.warning(f"Failed to fetch paper positions: {exc}")
            return []

    pm = request.app.state.portfolio_manager
    positions = await pm.get_consolidated_positions(account_id, force_refresh=refresh)
    # Ensure real positions have is_paper = False and filter out any simulated orders
    clean_real = []
    for p in positions:
        pos_dict = dict(p) if isinstance(p, dict) else dict(p.__dict__)
        sym = str(pos_dict.get("symbol", ""))
        prod = str(pos_dict.get("product", ""))
        if "[PAPER]" in prod or sym.startswith("PAPER-"):
            continue
        pos_dict["is_paper"] = False
        clean_real.append(pos_dict)
    return clean_real

@router.get("/summary")
async def get_summary(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_portfolio_summary(account_id, force_refresh=refresh)

@router.get("/risk-score")
async def get_risk_score(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, positions, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_positions(account_id, force_refresh=refresh),
        pm.get_portfolio_summary(account_id, force_refresh=refresh),
    )

    return rm.calculate_portfolio_risk_metrics(holdings, mf_holdings, positions, summary)

@router.get("/risk/deep")
async def get_deep_risk_profile(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, positions, sips, summary = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_positions(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
        pm.get_portfolio_summary(account_id, force_refresh=refresh),
    )

    return rm.get_deep_risk_profile(holdings, mf_holdings, positions, sips, summary)

@router.get("/risk/trajectory")
async def get_risk_trajectory(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    rm = request.app.state.risk_manager

    holdings, mf_holdings, sips = await asyncio.gather(
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
    )

    return rm.build_trajectory_data(holdings, mf_holdings, sips)

@router.get("/risk/mf-overlap")
async def get_mf_overlap(request: Request, account_id: Optional[str] = None, refresh: bool = False):
    from orchestrator.mf_overlap_engine import MFOverlapEngine
    pm = request.app.state.portfolio_manager
    mf_holdings, holdings, sips = await asyncio.gather(
        pm.get_consolidated_mf_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_holdings(account_id, force_refresh=refresh),
        pm.get_consolidated_sips(account_id, force_refresh=refresh),
    )
    
    engine = MFOverlapEngine()
    return engine.analyze_overlap(mf_holdings, holdings, sips=sips)

@router.get("/analyzer")
async def get_analyzer(request: Request, refresh: bool = False):
    pm = request.app.state.portfolio_manager
    return await pm.get_family_portfolio_analysis(force_refresh=refresh)

@router.get("/margins")
async def get_margins(request: Request):
    orchestrator = getattr(request.app.state, "orchestrator", None)
    clients = orchestrator.get_clients(authenticated_only=True) if orchestrator else []
    if not clients:
        return {"margins": []}
    results = await asyncio.gather(*(c.get_margins() for c in clients), return_exceptions=True)
    margins = [
        (m.__dict__ if hasattr(m, "__dict__") else m)
        for m in results
        if not isinstance(m, Exception) and m is not None
    ]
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
    orchestrator = getattr(request.app.state, "orchestrator", None)
    client = orchestrator.get_client(payload.account_id) if orchestrator else None
    if not client:
        pm = getattr(request.app.state, "portfolio_manager", None)
        client = pm.get_broker(payload.account_id) if pm else None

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

@router.get("/dividends")
async def get_portfolio_dividends(request: Request, account_id: Optional[str] = None):
    """Retrieve consolidated portfolio dividend income and yield metrics."""
    from api.reports import get_holdings_dividend_income
    return await get_holdings_dividend_income(request, account_id=account_id)

