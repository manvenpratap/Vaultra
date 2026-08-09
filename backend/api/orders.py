"""Orders API."""
from __future__ import annotations
from fastapi import APIRouter, Request
from pydantic import BaseModel
from typing import List, Union

router = APIRouter(prefix="/api/orders", tags=["Orders"])

class OrderRequest(BaseModel):
    symbol: str
    quantity: int
    transaction_type: str
    order_type: str = "MARKET"
    product: str = "CNC"
    accounts: Union[List[str], str] = "ALL"

@router.post("/place")
async def place_order(order: OrderRequest, request: Request):
    orchestrator = request.app.state.orchestrator
    responses = await orchestrator.execute_order_basket(
        symbol=order.symbol,
        total_qty=order.quantity,
        tx_type=order.transaction_type,
        order_type=order.order_type,
        product=order.product
    )
    return {"status": "dispatched", "responses": [r.__dict__ for r in responses]}

@router.get("/")
async def get_orders(request: Request):
    orchestrator = request.app.state.orchestrator
    orders = await orchestrator.get_consolidated_order_book()
    return {"orders": [o.__dict__ for o in orders]}

@router.delete("/{order_id}")
async def cancel_order(order_id: str, account_id: str, request: Request):
    # Stub for cancel
    return {"status": "cancelled", "order_id": order_id}
