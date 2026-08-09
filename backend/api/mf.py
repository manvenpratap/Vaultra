"""
api/mf.py — Mutual Fund Order & SIP Management endpoints.

Provides full REST endpoints for Mutual Fund transaction management:
- Search MF instruments master
- List MF orders
- Place / Cancel MF orders (Lumpsum purchase / Redemption)
- Place / Modify / Cancel MF SIPs
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/mf", tags=["Mutual Funds"])


def _get_zerodha_broker(request: Request, account_id: Optional[str] = None):
    pm = request.app.state.portfolio_manager
    if account_id:
        broker = pm.get_broker(account_id)
        if broker is None:
            raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
        return broker
    for broker in pm.get_all_brokers():
        if broker.broker_name == "zerodha" and broker.is_authenticated:
            return broker
    raise HTTPException(status_code=404, detail="No authenticated Zerodha account found")


class MFOrderPlaceRequest(BaseModel):
    account_id: str
    tradingsymbol: str
    transaction_type: str  # BUY or SELL
    amount: Optional[float] = None
    quantity: Optional[float] = None
    tag: Optional[str] = None


class MFSIPPlaceRequest(BaseModel):
    account_id: str
    tradingsymbol: str
    amount: float
    frequency: str  # monthly, quarterly, etc.
    instalment_day: int
    instalments: Optional[int] = -1
    initial_amount: Optional[float] = None


class MFSIPModifyRequest(BaseModel):
    account_id: str
    sip_id: str
    amount: Optional[float] = None
    frequency: Optional[str] = None
    instalment_day: Optional[int] = None
    instalments: Optional[int] = None
    status: Optional[str] = None  # active or paused


@router.get("/instruments")
async def get_mf_instruments(request: Request):
    """Fetch Mutual Funds scheme master list."""
    broker = _get_zerodha_broker(request)
    try:
        instruments = await asyncio.to_thread(broker.kite.mf_instruments)
        return {"status": "success", "count": len(instruments), "data": instruments[:200]}
    except Exception as e:
        logger.error(f"Error fetching MF instruments: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/orders")
async def get_mf_orders(request: Request, account_id: Optional[str] = Query(None)):
    """Retrieve all Mutual Fund orders for account."""
    broker = _get_zerodha_broker(request, account_id)
    try:
        raw = await asyncio.to_thread(broker.kite.mf_orders)
        return {"status": "success", "count": len(raw), "data": raw}
    except Exception as e:
        logger.error(f"Error fetching MF orders: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/order/place")
async def place_mf_order(payload: MFOrderPlaceRequest, request: Request):
    """Place a lumpsum buy or redemption order for Mutual Fund."""
    broker = _get_zerodha_broker(request, payload.account_id)
    try:
        res = await asyncio.to_thread(
            broker.kite.place_mf_order,
            tradingsymbol=payload.tradingsymbol,
            transaction_type=payload.transaction_type,
            amount=payload.amount,
            quantity=payload.quantity,
            tag=payload.tag
        )
        return {"status": "success", "order_id": res.get("order_id") if isinstance(res, dict) else str(res), "data": res}
    except Exception as e:
        logger.error(f"Error placing MF order: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/order/{order_id}")
async def cancel_mf_order(order_id: str, account_id: str, request: Request):
    """Cancel a pending Mutual Fund order."""
    broker = _get_zerodha_broker(request, account_id)
    try:
        res = await asyncio.to_thread(broker.kite.cancel_mf_order, order_id)
        return {"status": "success", "data": res}
    except Exception as e:
        logger.error(f"Error cancelling MF order {order_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/sip/place")
async def place_mf_sip(payload: MFSIPPlaceRequest, request: Request):
    """Create a new Systematic Investment Plan (SIP)."""
    broker = _get_zerodha_broker(request, payload.account_id)
    try:
        res = await asyncio.to_thread(
            broker.kite.place_mf_sip,
            tradingsymbol=payload.tradingsymbol,
            amount=payload.amount,
            frequency=payload.frequency,
            instalment_day=payload.instalment_day,
            instalments=payload.instalments or -1,
            initial_amount=payload.initial_amount
        )
        return {"status": "success", "sip_id": res.get("sip_id") if isinstance(res, dict) else str(res), "data": res}
    except Exception as e:
        logger.error(f"Error creating MF SIP: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/sip/modify")
async def modify_mf_sip(payload: MFSIPModifyRequest, request: Request):
    """Modify an existing SIP commitment (amount, day, status active/paused)."""
    broker = _get_zerodha_broker(request, payload.account_id)
    try:
        res = await asyncio.to_thread(
            broker.kite.modify_mf_sip,
            sip_id=payload.sip_id,
            amount=payload.amount,
            frequency=payload.frequency,
            instalment_day=payload.instalment_day,
            instalments=payload.instalments,
            status=payload.status
        )
        return {"status": "success", "data": res}
    except Exception as e:
        logger.error(f"Error modifying MF SIP {payload.sip_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/sip/{sip_id}")
async def cancel_mf_sip(sip_id: str, account_id: str, request: Request):
    """Pause or cancel an active SIP."""
    broker = _get_zerodha_broker(request, account_id)
    try:
        res = await asyncio.to_thread(broker.kite.cancel_mf_sip, sip_id)
        return {"status": "success", "data": res}
    except Exception as e:
        logger.error(f"Error cancelling MF SIP {sip_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))
