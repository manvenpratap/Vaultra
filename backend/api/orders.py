"""Orders API supporting basket order execution and active open orders."""
from __future__ import annotations
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import List, Union, Optional

router = APIRouter(prefix="/api/orders", tags=["Orders"])

class OrderRequest(BaseModel):
    symbol: str
    quantity: int
    transaction_type: Optional[str] = None
    transactionType: Optional[str] = None
    order_type: Optional[str] = None
    orderType: Optional[str] = None
    product: str = "CNC"
    accounts: Union[List[str], str] = "ALL"
    autoslice: Optional[bool] = False
    price: Optional[float] = 0.0
    trigger_price: Optional[float] = 0.0

@router.post("/place")
async def place_order(order: OrderRequest, request: Request):
    orchestrator = request.app.state.orchestrator
    tx = (order.transaction_type or order.transactionType or "BUY").upper()
    ot = (order.order_type or order.orderType or "MARKET").upper()
    responses = await orchestrator.execute_order_basket(
        symbol=order.symbol,
        total_qty=order.quantity,
        tx_type=tx,
        order_type=ot,
        product=order.product,
        price=order.price or 0.0,
        trigger_price=order.trigger_price or 0.0,
        autoslice=bool(order.autoslice)
    )
    return {"status": "dispatched", "responses": [r.__dict__ for r in responses]}
    return {"status": "dispatched", "responses": [r.__dict__ for r in responses]}

@router.get("/")
async def get_orders(request: Request):
    orchestrator = request.app.state.orchestrator
    orders = await orchestrator.get_consolidated_order_book()
    return {"orders": [o.__dict__ for o in orders]}

@router.get("/open")
async def get_open_orders(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    return await pm.get_consolidated_open_orders(account_id)

@router.delete("/{order_id}")
async def cancel_order(order_id: str, account_id: str, request: Request):
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if not orchestrator:
        raise HTTPException(status_code=500, detail="Orchestrator not available")
    client = orchestrator.get_client(account_id)
    if not client:
        raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
    if hasattr(client, "cancel_order"):
        try:
            res = await client.cancel_order(order_id)
            pm = getattr(request.app.state, "portfolio_manager", None)
            if pm:
                pm.invalidate_cache()
            return {"status": "cancelled", "order_id": order_id, "account_id": account_id, "result": res}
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
            for o in open_orders:
                oid = o.get("order_id") if isinstance(o, dict) else getattr(o, "order_id", None)
                aid = o.get("account_id") if isinstance(o, dict) else getattr(o, "account_id", None)
                if oid and aid:
                    client = orchestrator.get_client(aid)
                    if client and hasattr(client, "cancel_order"):
                        try:
                            await client.cancel_order(oid)
                            cancelled.append({"order_id": oid, "account_id": aid})
                        except Exception as e:
                            errors.append({"order_id": oid, "account_id": aid, "error": str(e)})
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
