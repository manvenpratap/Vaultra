"""Portfolio & Risk API supporting consolidated, individual, and family portfolio analysis."""
from __future__ import annotations
import asyncio
import datetime
import logging
from typing import Optional, List, Dict, Any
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
async def get_margins(request: Request, account_id: Optional[str] = None):
    """
    Retrieve consolidated or per-account margin utilization across all active broker vaults (Zerodha & Upstox).
    Calculates intraday margin utilization %, SEBI peak margin deficit hazard, and buffer to penalty thresholds.
    """
    orchestrator = getattr(request.app.state, "orchestrator", None)
    clients: List[Any] = []
    if orchestrator:
        cls = getattr(orchestrator, "clients", [])
        clients.extend(list(cls.values()) if isinstance(cls, dict) else list(cls))
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm and hasattr(pm, "get_all_brokers"):
        clients.extend(pm.get_all_brokers() or [])

    if account_id and account_id != "ALL":
        clients = [c for c in clients if getattr(c, "account_id", "") == account_id or getattr(getattr(c, "config", None), "user_id", "") == account_id]

    seen = set()
    auth_clients = []
    for c in clients:
        aid = getattr(c, "account_id", id(c))
        if aid not in seen and getattr(c, "is_authenticated", False):
            seen.add(aid)
            auth_clients.append(c)

    if not auth_clients:
        return {"margins": [], "summary": {}}

    results = await asyncio.gather(*(c.get_margins() for c in auth_clients), return_exceptions=True)
    margins_list = []
    for m in results:
        if isinstance(m, Exception) or m is None:
            continue
        m_dict = m.__dict__.copy() if hasattr(m, "__dict__") else dict(m).copy()
        cash = float(m_dict.get("available_cash", 0.0) or 0.0)
        used = float(m_dict.get("used_margin", 0.0) or 0.0)
        collateral = float(m_dict.get("total_collateral", 0.0) or 0.0)
        total_limit = max(0.0, cash + collateral + used)

        util_pct = round((used / total_limit * 100), 2) if total_limit > 0 else 0.0
        
        # Risk band & SEBI peak penalty classification
        net_available = cash + collateral
        if net_available < 0:
            status = "DEFICIT"
            risk_level = "CRITICAL"
            deficit_amount = round(abs(net_available), 2)
            sebi_penalty_risk = True
        elif util_pct >= 90.0:
            status = "MARGIN_CALL_HAZARD"
            risk_level = "CRITICAL"
            deficit_amount = 0.0
            sebi_penalty_risk = True
        elif util_pct >= 80.0:
            status = "HIGH_UTILIZATION"
            risk_level = "WARNING"
            deficit_amount = 0.0
            sebi_penalty_risk = False
        elif util_pct >= 70.0:
            status = "ELEVATED"
            risk_level = "CAUTION"
            deficit_amount = 0.0
            sebi_penalty_risk = False
        else:
            status = "NORMAL"
            risk_level = "SAFE"
            deficit_amount = 0.0
            sebi_penalty_risk = False

        buffer_to_80 = round(max(0.0, (total_limit * 0.80) - used), 2)
        buffer_to_90 = round(max(0.0, (total_limit * 0.90) - used), 2)

        m_dict["total_margin_limit"] = round(total_limit, 2)
        m_dict["utilization_pct"] = util_pct
        m_dict["status"] = status
        m_dict["risk_level"] = risk_level
        m_dict["deficit_amount"] = deficit_amount
        m_dict["buffer_to_80pct"] = buffer_to_80
        m_dict["buffer_to_90pct"] = buffer_to_90
        m_dict["sebi_penalty_risk"] = sebi_penalty_risk
        margins_list.append(m_dict)

    tot_cash = sum(m.get("available_cash", 0.0) for m in margins_list)
    tot_used = sum(m.get("used_margin", 0.0) for m in margins_list)
    tot_collateral = sum(m.get("total_collateral", 0.0) for m in margins_list)
    tot_limit = sum(m.get("total_margin_limit", 0.0) for m in margins_list)
    tot_deficit = sum(m.get("deficit_amount", 0.0) for m in margins_list)
    overall_util = round((tot_used / tot_limit * 100), 2) if tot_limit > 0 else 0.0

    at_risk_accounts = [m["account_id"] for m in margins_list if m.get("risk_level") in ("WARNING", "CRITICAL")]

    summary = {
        "total_available_cash": round(tot_cash, 2),
        "total_used_margin": round(tot_used, 2),
        "total_collateral": round(tot_collateral, 2),
        "total_margin_limit": round(tot_limit, 2),
        "portfolio_utilization_pct": overall_util,
        "total_deficit": round(tot_deficit, 2),
        "at_risk_vaults_count": len(at_risk_accounts),
        "at_risk_accounts": at_risk_accounts,
        "overall_status": "CRITICAL" if tot_deficit > 0 or overall_util >= 90 else ("WARNING" if overall_util >= 80 else ("CAUTION" if overall_util >= 70 else "SAFE")),
        "sebi_peak_penalty_active": any(m.get("sebi_penalty_risk") for m in margins_list)
    }

    return {"margins": margins_list, "summary": summary}


@router.get("/margins/alerts")
async def get_margin_alerts(request: Request, account_id: Optional[str] = None):
    """Real-time margin utilization alerts and peak deficit detection across all broker vaults."""
    data = await get_margins(request, account_id=account_id)
    summary = data.get("summary", {})
    margins = data.get("margins", [])
    alerts = []

    for m in margins:
        acc = m.get("account_id", "")
        broker = m.get("broker", "")
        util = m.get("utilization_pct", 0.0)
        deficit = m.get("deficit_amount", 0.0)

        if deficit > 0:
            alerts.append({
                "severity": "CRITICAL",
                "account_id": acc,
                "broker": broker,
                "title": f"Margin Call Deficit on {broker.upper()} ({acc})",
                "message": f"Active margin shortfall of ₹{deficit:,.2f}. Immediate pay-in or position square-off required to avoid exchange penalty.",
                "utilization_pct": util,
                "deficit_amount": deficit
            })
        elif util >= 90.0:
            alerts.append({
                "severity": "CRITICAL",
                "account_id": acc,
                "broker": broker,
                "title": f"Peak Margin Hazard (>90%) on {broker.upper()} ({acc})",
                "message": f"Account is utilizing {util}% of margin limit. Buffer before deficit is only ₹{m.get('buffer_to_90pct', 0.0):,.2f}.",
                "utilization_pct": util,
                "buffer_remaining": m.get("buffer_to_90pct", 0.0)
            })
        elif util >= 80.0:
            alerts.append({
                "severity": "WARNING",
                "account_id": acc,
                "broker": broker,
                "title": f"High Margin Utilization (80-90%) on {broker.upper()} ({acc})",
                "message": f"Account is utilizing {util}% of margin limit. Restrict fresh naked F&O / MIS positions.",
                "utilization_pct": util,
                "buffer_remaining": m.get("buffer_to_80pct", 0.0)
            })

    return {
        "status": "success",
        "timestamp": datetime.datetime.now().isoformat(),
        "summary": summary,
        "active_alerts": alerts
    }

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

