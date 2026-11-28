"""Orders API supporting basket order execution and active open orders."""
from __future__ import annotations
import asyncio
import logging
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel, Field
from typing import List, Union, Optional

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/orders", tags=["Orders"])

NON_TRADABLE_INDICES = {
    "NIFTY", "NIFTY50", "NIFTY 50", "BANKNIFTY", "NIFTY BANK", "FINNIFTY",
    "MIDCPNIFTY", "SENSEX", "BSE:SENSEX", "NIFTY IT", "NIFTY AUTO",
    "NIFTY PHARMA", "NIFTY FMCG", "NIFTY METAL"
}

def is_spot_index(symbol: str) -> bool:
    s = (symbol or "").strip().upper()
    if s in NON_TRADABLE_INDICES:
        return True
    norm = s.replace("NSE:", "").replace("BSE:", "").replace(" ", "").replace("-", "")
    return norm in {
        "NIFTY", "NIFTY50", "BANKNIFTY", "NIFTYBANK", "FINNIFTY", "NIFTYFINSERVICE",
        "MIDCPNIFTY", "NIFTYMIDCAPSELECT", "SENSEX", "NIFTYIT", "NIFTYAUTO",
        "NIFTYPHARMA", "NIFTYFMCG", "NIFTYMETAL"
    }

class OrderRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    quantity: int = Field(..., gt=0)
    transaction_type: Optional[str] = None
    transactionType: Optional[str] = None
    order_type: Optional[str] = None
    orderType: Optional[str] = None
    product: str = "CNC"
    accounts: Union[List[str], str] = "ALL"
    autoslice: Optional[bool] = False
    price: Optional[float] = Field(default=0.0, ge=0.0)
    trigger_price: Optional[float] = Field(default=0.0, ge=0.0)
    smart_route: Optional[bool] = False
    strategy_preference: Optional[str] = "BEST_EXECUTION"
    variety: Optional[str] = "regular"
    is_amo: Optional[bool] = False
    validity: Optional[str] = "DAY"
    validity_ttl: Optional[int] = Field(default=None, ge=1)
    disclosed_quantity: Optional[int] = Field(default=None, ge=0)
    iceberg_legs: Optional[int] = Field(default=None, ge=2, le=50)
    iceberg_quantity: Optional[int] = Field(default=None, ge=1)
    market_protection: Optional[int] = Field(default=None, ge=-1, le=100)
    auction_number: Optional[str] = None
    tag: Optional[str] = Field(default=None, max_length=20)

class SmartRouteAnalyzeRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    quantity: int = Field(..., gt=0)
    transaction_type: str = "BUY"
    order_type: str = "MARKET"
    product: str = "CNC"
    price: Optional[float] = 0.0
    accounts: Optional[Union[List[str], str]] = None
    strategy_preference: Optional[str] = "BEST_EXECUTION"

class SmartRouteExecuteRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    quantity: int = Field(..., gt=0)
    transaction_type: str = "BUY"
    order_type: str = "MARKET"
    product: str = "CNC"
    price: Optional[float] = 0.0
    trigger_price: Optional[float] = 0.0
    autoslice: Optional[bool] = False
    strategy_preference: Optional[str] = "BEST_EXECUTION"

@router.post("/smart-route/analyze")
async def analyze_smart_route(req: SmartRouteAnalyzeRequest, request: Request):
    """Evaluates cross-broker best execution (spreads, latency, margins, statutory fees)."""
    sor = getattr(request.app.state, "smart_order_router", None)
    if not sor:
        raise HTTPException(status_code=503, detail="Smart Order Router engine not initialized")
    try:
        analysis = await sor.analyze_routing(
            symbol=req.symbol,
            quantity=req.quantity,
            transaction_type=req.transaction_type,
            order_type=req.order_type,
            product=req.product,
            price=req.price or 0.0,
            accounts_filter=req.accounts,
            strategy_preference=req.strategy_preference or "BEST_EXECUTION"
        )
        return {"status": "success", "analysis": analysis}
    except Exception as e:
        logger.error(f"SOR analysis error: {e}")
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/smart-route/execute")
async def execute_smart_route(req: SmartRouteExecuteRequest, request: Request):
    """Executes order via optimal best-execution venue and records audit telemetry."""
    sor = getattr(request.app.state, "smart_order_router", None)
    if not sor:
        raise HTTPException(status_code=503, detail="Smart Order Router engine not initialized")
    try:
        res = await sor.execute_smart_routed_order(
            symbol=req.symbol,
            quantity=req.quantity,
            transaction_type=req.transaction_type,
            order_type=req.order_type,
            product=req.product,
            price=req.price or 0.0,
            trigger_price=req.trigger_price or 0.0,
            autoslice=bool(req.autoslice),
            strategy_preference=req.strategy_preference or "BEST_EXECUTION"
        )
        pm = getattr(request.app.state, "portfolio_manager", None)
        if pm:
            pm.invalidate_cache()
        return res
    except Exception as e:
        logger.error(f"SOR execution error: {e}")
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/smart-route/audit-logs")
async def get_smart_route_audit_logs(request: Request, limit: int = 50):
    """Returns persistent execution audit logs with price improvement and statutory savings."""
    sor = getattr(request.app.state, "smart_order_router", None)
    if not sor:
        return {"logs": [], "summary": {}}
    return {
        "logs": sor.get_audit_logs(limit=limit),
        "summary": sor.get_audit_summary()
    }

@router.get("/smart-route/summary")
async def get_smart_route_summary(request: Request):
    """Returns cumulative realized price improvement and cost savings across all SOR routed trades."""
    sor = getattr(request.app.state, "smart_order_router", None)
    if not sor:
        return {}
    return sor.get_audit_summary()

@router.delete("/smart-route/audit-logs")
async def clear_smart_route_audit_logs(request: Request):
    """Clears all SOR execution audit logs."""
    sor = getattr(request.app.state, "smart_order_router", None)
    if not sor:
        return {"status": "success", "cleared_count": 0}
    return sor.clear_audit_logs()

@router.post("/place")
async def place_order(order: OrderRequest, request: Request):
    orchestrator = request.app.state.orchestrator
    symbol = order.symbol.strip().upper()
    if not symbol:
        raise HTTPException(status_code=400, detail="Symbol is required")
    if is_spot_index(symbol):
        raise HTTPException(
            status_code=400, 
            detail=f"'{symbol}' is a non-tradable cash spot index. Direct orders cannot be placed on benchmark indices. "
                   f"Please route orders to an active Futures contract (e.g. NIFTY26NOVFUT) or cash ETF (e.g. NIFTYBEES)."
        )
    tx = (order.transaction_type or order.transactionType or "BUY").strip().upper()
    if tx not in ("BUY", "SELL"):
        raise HTTPException(status_code=400, detail=f"Invalid transaction_type: {tx}")
    ot = (order.order_type or order.orderType or "MARKET").strip().upper()
    if ot not in ("MARKET", "LIMIT", "SL", "SL-M"):
        raise HTTPException(status_code=400, detail=f"Invalid order_type: {ot}")
    prod = (order.product or "CNC").strip().upper()
    if prod not in ("CNC", "MIS", "NRML"):
        raise HTTPException(status_code=400, detail=f"Invalid product: {prod}")

    # Normalize variety ("regular" | "amo" | "iceberg" | "co" | "auction") and is_amo boolean
    is_amo = bool(order.is_amo or (order.variety and order.variety.strip().lower() == "amo"))
    variety = "amo" if is_amo else (order.variety or "regular").strip().lower()
    if variety not in ("regular", "amo", "iceberg", "co", "auction"):
        raise HTTPException(status_code=400, detail=f"Invalid variety: '{order.variety}'.")

    risk_manager = getattr(request.app.state, "risk_manager", None)
    if risk_manager and hasattr(risk_manager, "verify_order"):
        risk_res = risk_manager.verify_order(symbol, order.quantity, float(order.price or 0.0))
        if not risk_res.get("approved", True):
            raise HTTPException(status_code=403, detail=risk_res.get("reason") or "Order blocked by risk circuit breaker")

    # Smart Order Router interception if requested
    is_sor = bool(order.smart_route) or (isinstance(order.accounts, str) and order.accounts.upper() in ("SOR", "SMART_ROUTER", "SMART_ROUTE"))
    sor = getattr(request.app.state, "smart_order_router", None)
    if is_sor and sor:
        try:
            sor_res = await sor.execute_smart_routed_order(
                symbol=symbol,
                quantity=order.quantity,
                transaction_type=tx,
                order_type=ot,
                product=prod,
                price=order.price or 0.0,
                trigger_price=order.trigger_price or 0.0,
                autoslice=bool(order.autoslice),
                strategy_preference=order.strategy_preference or "BEST_EXECUTION",
                variety=variety,
                is_amo=is_amo
            )
            pm = getattr(request.app.state, "portfolio_manager", None)
            if pm:
                pm.invalidate_cache()
            return sor_res
        except Exception as se:
            logger.warning(f"SOR execution fallback to pro-rata orchestrator: {se}")

    try:
        kite_extras = {
            k: v for k, v in {
                "validity": order.validity.strip().upper() if order.validity else None,
                "validity_ttl": order.validity_ttl,
                "disclosed_quantity": order.disclosed_quantity if (order.disclosed_quantity or 0) > 0 else None,
                "iceberg_legs": order.iceberg_legs,
                "iceberg_quantity": order.iceberg_quantity,
                "market_protection": order.market_protection,
                "auction_number": order.auction_number,
                "tag": order.tag.strip() if order.tag else None,
            }.items() if v is not None
        }
        responses = await orchestrator.execute_order_basket(
            symbol=symbol,
            total_qty=order.quantity,
            tx_type=tx,
            order_type=ot,
            product=prod,
            accounts=order.accounts,
            price=order.price or 0.0,
            trigger_price=order.trigger_price or 0.0,
            autoslice=bool(order.autoslice),
            variety=variety,
            is_amo=is_amo,
            **kite_extras
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))

    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    return {"status": "dispatched", "responses": [r.__dict__ for r in responses]}

@router.get("/amo-status")
async def get_amo_status(segment: str = "EQUITY"):
    """Returns exchange After Market Order (AMO) window status and schedule."""
    from market_data.market_hours import get_amo_window_status
    return get_amo_window_status(segment)

class OrderModifyRequest(BaseModel):
    account_id: Optional[str] = None
    quantity: Optional[int] = Field(None, gt=0)
    price: Optional[float] = Field(None, ge=0.0)
    trigger_price: Optional[float] = Field(None, ge=0.0)
    order_type: Optional[str] = None
    variety: Optional[str] = "regular"

def _serialize_order(o) -> dict:
    d = dict(o.__dict__) if hasattr(o, "__dict__") else dict(o)
    ts = d.get("timestamp")
    if ts is not None and hasattr(ts, "isoformat"):
        d["timestamp"] = ts.isoformat()
    order_id = str(d.get("order_id", ""))
    product = str(d.get("product", ""))
    msg = str(d.get("status_message", "")).lower()
    d["is_paper"] = bool(
        d.get("is_paper", False)
        or order_id.startswith("PAPER-")
        or "[PAPER]" in product
        or "paper trade" in msg
    )
    return d

@router.get("")
@router.get("/")
async def get_orders(request: Request, account_id: Optional[str] = None, execution_mode: Optional[str] = None):
    orchestrator = request.app.state.orchestrator
    orders = await orchestrator.get_consolidated_order_book(account_id)
    serialized = [_serialize_order(o) for o in orders]
    if execution_mode:
        mode = execution_mode.upper()
        if mode == "REAL":
            serialized = [o for o in serialized if not o.get("is_paper")]
        elif mode == "PAPER":
            serialized = [o for o in serialized if o.get("is_paper")]
    return {"orders": serialized}

@router.get("/open")
async def get_open_orders(request: Request, account_id: Optional[str] = None, execution_mode: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    open_orders = await pm.get_consolidated_open_orders(account_id)
    serialized = []
    for o in open_orders:
        d = dict(o) if isinstance(o, dict) else dict(o.__dict__)
        order_id = str(d.get("order_id", "") or d.get("orderId", ""))
        product = str(d.get("product", ""))
        d["is_paper"] = bool(d.get("is_paper", False) or order_id.startswith("PAPER-") or "[PAPER]" in product)
        serialized.append(d)
    if execution_mode:
        mode = execution_mode.upper()
        if mode == "REAL":
            serialized = [o for o in serialized if not o.get("is_paper")]
        elif mode == "PAPER":
            serialized = [o for o in serialized if o.get("is_paper")]
    return serialized

@router.put("/{order_id}")
async def modify_order(order_id: str, body: OrderModifyRequest, request: Request):
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if not orchestrator:
        raise HTTPException(status_code=500, detail="Orchestrator not available")
    target_account = body.account_id
    client = orchestrator.get_client(target_account) if target_account else (orchestrator.clients[0] if orchestrator.clients else None)
    if not client:
        raise HTTPException(status_code=404, detail=f"Account {target_account or 'default'} not found")
    try:
        res = await client.modify_order(
            order_id=order_id,
            variety=body.variety or "regular",
            quantity=body.quantity,
            price=body.price,
            order_type=body.order_type,
            trigger_price=body.trigger_price
        )
        if hasattr(orchestrator, "session_orders"):
            for so in orchestrator.session_orders:
                if so.order_id == order_id:
                    if body.quantity is not None:
                        so.qty = body.quantity
                    if body.price is not None:
                        so.price = body.price
                    if body.trigger_price is not None:
                        so.trigger_price = body.trigger_price
                    if body.order_type:
                        so.order_type = body.order_type
                    so.status_message = "Order modified"
        pm = getattr(request.app.state, "portfolio_manager", None)
        if pm:
            pm.invalidate_cache()
        acc_label = getattr(client, "account_id", target_account or "default")
        return {"status": "modified", "order_id": order_id, "account_id": acc_label, "result": str(res)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Order modification failed: {e}")

@router.delete("/{order_id}")
async def cancel_order(order_id: str, request: Request, account_id: Optional[str] = None):
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if not orchestrator:
        raise HTTPException(status_code=500, detail="Orchestrator not available")
    target_account = account_id
    client = orchestrator.get_client(target_account) if target_account else (orchestrator.clients[0] if orchestrator.clients else None)
    if not client:
        raise HTTPException(status_code=404, detail=f"Account {target_account or 'default'} not found")
    if hasattr(client, "cancel_order"):
        try:
            res = await client.cancel_order(order_id)
            if hasattr(orchestrator, "session_orders"):
                for so in orchestrator.session_orders:
                    if so.order_id == order_id:
                        so.status = "CANCELLED"
                        so.status_message = "Order cancelled by user"
            pm = getattr(request.app.state, "portfolio_manager", None)
            if pm:
                pm.invalidate_cache()
            acc_label = getattr(client, "account_id", target_account or "default")
            return {"status": "cancelled", "order_id": order_id, "account_id": acc_label, "result": res}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Broker order cancellation failed: {e}")
    raise HTTPException(status_code=400, detail="Broker client does not support order cancellation")

@router.post("/cancel_all")
async def cancel_all_orders(request: Request):
    """Emergency bulk cancel all open limit and stop-loss orders across all vaults."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    orchestrator = getattr(request.app.state, "orchestrator", None)
    cancelled, errors = [], []
    if pm and orchestrator:
        try:
            open_orders = await pm.get_consolidated_open_orders(force_refresh=True)
            cancel_jobs = []
            for o in open_orders:
                oid = o.get("order_id") if isinstance(o, dict) else getattr(o, "order_id", None)
                aid = o.get("account_id") if isinstance(o, dict) else getattr(o, "account_id", None)
                if oid and aid:
                    client = orchestrator.get_client(aid)
                    if client and hasattr(client, "cancel_order"):
                        cancel_jobs.append((oid, aid, client.cancel_order(oid)))
            if cancel_jobs:
                results = await asyncio.gather(*(job[2] for job in cancel_jobs), return_exceptions=True)
                for (oid, aid, _), res in zip(cancel_jobs, results):
                    if isinstance(res, Exception):
                        errors.append({"order_id": oid, "account_id": aid, "error": str(res)})
                    else:
                        cancelled.append({"order_id": oid, "account_id": aid})
            pm.invalidate_cache()
        except Exception as e:
            errors.append({"error": str(e)})
    return {"status": "success", "count": len(cancelled), "cancelled": cancelled, "errors": errors}


@router.post("/postback/zerodha")
async def zerodha_postback(request: Request):
    """
    Webhook postback receiver for Zerodha Kite Connect order events.
    Receives JSON updates when orders are placed, filled, rejected, or modified.
    Broadcasts the fill event to WebSocket clients and commits to local ledger.
    """
    try:
        payload = await request.json()
    except Exception:
        payload = {}
    
    order_id = payload.get("order_id") or payload.get("exchange_order_id")
    status = payload.get("status", "UPDATE")
    symbol = payload.get("tradingsymbol") or payload.get("symbol", "")
    qty = payload.get("filled_quantity") or payload.get("quantity", 0)
    avg_price = payload.get("average_price") or payload.get("price", 0.0)

    # Invalidate portfolio manager cache to reflect fresh order states
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    # Broadcast real-time order fill to active WebSocket sessions
    broadcaster = getattr(request.app.state, "market_broadcaster", None)
    if broadcaster:
        await broadcaster.broadcast({
            "type": "order_postback",
            "broker": "zerodha",
            "order_id": order_id,
            "status": status,
            "symbol": symbol,
            "quantity": qty,
            "average_price": avg_price,
            "data": payload
        })

    return {"status": "received", "order_id": order_id, "processed": True}
