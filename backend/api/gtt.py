"""
api/gtt.py — GTT (Good Till Triggered) order management endpoints.
Exposes the full GTT CRUD lifecycle: list, get, place, modify, delete.
"""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/gtt", tags=["GTT Orders"])


# ── Request models ────────────────────────────────────────────────────────────

class GTTOrderRequest(BaseModel):
    """Payload for placing or modifying a GTT trigger."""
    account_id: str
    trigger_type: str                    # 'single' or 'two-leg'
    tradingsymbol: str
    exchange: str = "NSE"
    trigger_values: List[float]          # [price] for single, [sl, target] for two-leg
    last_price: float
    orders: List[Dict[str, Any]]         # list of order dicts


class GTTModifyRequest(BaseModel):
    account_id: str
    trigger_type: str
    tradingsymbol: str
    exchange: str = "NSE"
    trigger_values: List[float]
    last_price: float
    orders: List[Dict[str, Any]]


# ── Dependency: get broker by account_id ─────────────────────────────────────

def _get_broker(account_id: str):
    try:
        from core.portfolio_manager import PortfolioManager
        pm = PortfolioManager()
        broker = pm.get_broker(account_id)
        if broker is None:
            raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
        return broker
    except ImportError:
        raise HTTPException(status_code=503, detail="PortfolioManager unavailable")


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/")
async def list_gtt_orders():
    """
    List all GTT orders across all authenticated accounts.

    Returns aggregated list of all GTT triggers (active, triggered, etc.).
    """
    try:
        from core.portfolio_manager import PortfolioManager
        pm = PortfolioManager()
        all_gtts = []
        for broker in pm.get_all_brokers():
            try:
                gtts = await broker.get_gtt_orders()
                for g in gtts:
                    all_gtts.append({
                        "trigger_id":    g.trigger_id,
                        "trigger_type":  g.trigger_type,
                        "status":        g.status,
                        "symbol":        g.symbol,
                        "exchange":      g.exchange,
                        "trigger_values": g.trigger_values,
                        "last_price":    g.last_price,
                        "orders":        g.orders,
                        "created_at":    g.created_at,
                        "updated_at":    g.updated_at,
                        "broker":        g.broker,
                        "account_id":    g.account_id,
                    })
            except Exception as e:
                logger.warning(f"GTT fetch failed for {broker.account_id}: {e}")
        return {"status": "success", "data": all_gtts, "count": len(all_gtts)}
    except Exception as e:
        logger.error(f"Error listing GTT orders: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{trigger_id}")
async def get_gtt_order(trigger_id: int, account_id: str):
    """Get details for a single GTT trigger by ID."""
    try:
        broker = _get_broker(account_id)
        if not broker.kite:
            raise HTTPException(status_code=503, detail="Kite session not available")
        import asyncio
        raw = await asyncio.to_thread(broker.kite.get_gtt, trigger_id)
        return {"status": "success", "data": raw}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/place")
async def place_gtt_order(req: GTTOrderRequest):
    """
    Place a new GTT trigger.

    - **trigger_type**: 'single' (stop-loss) or 'two-leg' (OCO: stop-loss + target)
    - **trigger_values**: For single: [price]. For two-leg: [sl_price, target_price]
    - **orders**: List of order dicts with transaction_type, quantity, product, order_type, price
    """
    try:
        broker = _get_broker(req.account_id)
        if not broker.kite:
            raise HTTPException(status_code=503, detail="Kite session not available")
        import asyncio
        result = await asyncio.to_thread(
            broker.kite.place_gtt,
            req.trigger_type,
            req.tradingsymbol,
            req.exchange,
            req.trigger_values,
            req.last_price,
            req.orders,
        )
        return {"status": "success", "data": result}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{trigger_id}")
async def modify_gtt_order(trigger_id: int, req: GTTModifyRequest):
    """Modify an existing GTT trigger."""
    try:
        broker = _get_broker(req.account_id)
        if not broker.kite:
            raise HTTPException(status_code=503, detail="Kite session not available")
        import asyncio
        result = await asyncio.to_thread(
            broker.kite.modify_gtt,
            trigger_id,
            req.trigger_type,
            req.tradingsymbol,
            req.exchange,
            req.trigger_values,
            req.last_price,
            req.orders,
        )
        return {"status": "success", "data": result}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{trigger_id}")
async def delete_gtt_order(trigger_id: int, account_id: str):
    """Delete a GTT trigger."""
    try:
        broker = _get_broker(account_id)
        if not broker.kite:
            raise HTTPException(status_code=503, detail="Kite session not available")
        import asyncio
        result = await asyncio.to_thread(broker.kite.delete_gtt, trigger_id)
        return {"status": "success", "data": result}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
