"""
api/gtt.py — GTT (Good Till Triggered) order management endpoints.
Exposes the full GTT CRUD lifecycle: list, get, place, modify, delete.
"""
from __future__ import annotations

import asyncio
import logging
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/gtt", tags=["GTT Orders"])


# ── Request models ────────────────────────────────────────────────────────────

class GTTOrderRequest(BaseModel):
    """Payload for placing or modifying a GTT trigger."""
    account_id: str = "ALL"
    trigger_type: str = "single"         # 'single' or 'two-leg'
    tradingsymbol: Optional[str] = None
    symbol: Optional[str] = None
    exchange: str = "NSE"
    trigger_values: List[float]          # [price] for single, [sl, target] for two-leg
    last_price: float = 0.0
    orders: List[Dict[str, Any]]         # list of order dicts


class GTTModifyRequest(BaseModel):
    account_id: str = "ALL"
    trigger_type: str = "single"
    tradingsymbol: Optional[str] = None
    symbol: Optional[str] = None
    exchange: str = "NSE"
    trigger_values: List[float]
    last_price: float = 0.0
    orders: List[Dict[str, Any]]


# ── Dependency: get broker by account_id ─────────────────────────────────────

def _get_broker(request: Request, account_id: str):
    orchestrator = request.app.state.orchestrator
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator service unavailable")
    broker = orchestrator.get_client(account_id)
    c = getattr(orchestrator, "clients", None)
    client_list = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
    if broker is None:
        # Fallback search by broker name or user id
        for b in client_list:
            if getattr(b, 'account_id', '') == account_id or getattr(b, 'user_id', '') == account_id:
                return b
        if client_list:
            return client_list[0]
        raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
    return broker


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("")
@router.get("/")
async def list_gtt_orders(request: Request):
    """
    List all GTT orders across all authenticated accounts.
    Returns aggregated list of all GTT triggers (active, triggered, etc.).
    """
    try:
        orchestrator = getattr(request.app.state, 'orchestrator', None)
        c = getattr(orchestrator, "clients", None) if orchestrator else None
        clients = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
        all_gtts = []

        for broker in clients:
            try:
                if hasattr(broker, 'get_gtt_orders'):
                    gtts = await asyncio.wait_for(broker.get_gtt_orders(), timeout=5.0)
                    for g in (gtts or []):
                        all_gtts.append({
                            "trigger_id":    getattr(g, 'trigger_id', 0),
                            "trigger_type":  getattr(g, 'trigger_type', 'single'),
                            "status":        getattr(g, 'status', 'active'),
                            "symbol":        getattr(g, 'symbol', getattr(g, 'tradingsymbol', '')),
                            "exchange":      getattr(g, 'exchange', 'NSE'),
                            "trigger_values": getattr(g, 'trigger_values', []),
                            "last_price":    getattr(g, 'last_price', 0.0),
                            "orders":        getattr(g, 'orders', []),
                            "created_at":    getattr(g, 'created_at', ''),
                            "updated_at":    getattr(g, 'updated_at', ''),
                            "broker":        getattr(g, 'broker', 'zerodha'),
                            "account_id":    getattr(g, 'account_id', ''),
                        })
                elif hasattr(broker, 'kite') and broker.kite and hasattr(broker.kite, 'get_gtts'):
                    raw_gtts = await asyncio.to_thread(broker.kite.get_gtts)
                    for r in (raw_gtts or []):
                        all_gtts.append({
                            "trigger_id":    r.get("id", 0),
                            "trigger_type":  r.get("type", "single"),
                            "status":        r.get("status", "active"),
                            "symbol":        r.get("condition", {}).get("tradingsymbol", ""),
                            "exchange":      r.get("condition", {}).get("exchange", "NSE"),
                            "trigger_values": r.get("condition", {}).get("trigger_values", []),
                            "last_price":    r.get("condition", {}).get("last_price", 0.0),
                            "orders":        r.get("orders", []),
                            "created_at":    r.get("created_at", ""),
                            "updated_at":    r.get("updated_at", ""),
                            "broker":        getattr(broker, 'broker_name', 'zerodha'),
                            "account_id":    getattr(broker, 'account_id', ''),
                        })
            except Exception as e:
                logger.warning(f"GTT fetch warning for {getattr(broker, 'account_id', 'unknown')}: {e}")

        # Merge in any locally placed GTT triggers (for simulation / dev mode)
        for g in _LOCAL_GTT_STORE.values():
            all_gtts.append(g)

        return {"status": "success", "data": all_gtts, "count": len(all_gtts)}
    except Exception as e:
        logger.error(f"Error listing GTT orders: {e}")
        return {"status": "success", "data": list(_LOCAL_GTT_STORE.values()), "count": len(_LOCAL_GTT_STORE)}


# ── In-memory local fallback store for offline/simulation GTT ─────────────────
_LOCAL_GTT_STORE: Dict[int, dict] = {}
_NEXT_GTT_ID: int = 700001


@router.get("/{trigger_id}")
async def get_gtt_order(trigger_id: int, account_id: str, request: Request):
    """Get details for a single GTT trigger by ID."""
    if trigger_id in _LOCAL_GTT_STORE:
        return {"status": "success", "data": _LOCAL_GTT_STORE[trigger_id]}
    try:
        broker = _get_broker(request, account_id)
        if hasattr(broker, 'kite') and broker.kite:
            raw = await asyncio.to_thread(broker.kite.get_gtt, trigger_id)
            return {"status": "success", "data": raw}
    except Exception as e:
        logger.warning(f"Live GTT get failed: {e}")
    raise HTTPException(status_code=404, detail="GTT trigger not found")


@router.post("/place")
async def place_gtt_order(req: GTTOrderRequest, request: Request):
    """Place a new GTT trigger (Live Kite API or local zero-cost simulation)."""
    global _NEXT_GTT_ID
    symbol_name = (req.tradingsymbol or req.symbol or "NIFTY 50").upper()
    try:
        broker = _get_broker(request, req.account_id)
        if hasattr(broker, 'kite') and broker.kite and getattr(broker, 'is_authenticated', False):
            result = await asyncio.to_thread(
                broker.kite.place_gtt,
                req.trigger_type,
                symbol_name,
                req.exchange,
                req.trigger_values,
                req.last_price,
                req.orders,
            )
            return {"status": "success", "data": result}
    except Exception as e:
        logger.info(f"Using local GTT engine for {symbol_name}: {e}")

    # Local simulated trigger
    trigger_id = _NEXT_GTT_ID
    _NEXT_GTT_ID += 1
    record = {
        "trigger_id":    trigger_id,
        "trigger_type":  req.trigger_type,
        "status":        "active",
        "symbol":        symbol_name,
        "exchange":      req.exchange,
        "trigger_values": req.trigger_values,
        "last_price":    req.last_price,
        "orders":        req.orders,
        "created_at":    "Just now",
        "updated_at":    "Just now",
        "broker":        "zerodha",
        "account_id":    req.account_id,
    }
    _LOCAL_GTT_STORE[trigger_id] = record
    return {"status": "success", "trigger_id": trigger_id, "data": {"trigger_id": trigger_id}}


@router.put("/{trigger_id}")
async def modify_gtt_order(trigger_id: int, req: GTTModifyRequest, request: Request):
    """Modify an existing GTT trigger."""
    symbol_name = (req.tradingsymbol or req.symbol or "NIFTY 50").upper()
    if trigger_id in _LOCAL_GTT_STORE:
        _LOCAL_GTT_STORE[trigger_id].update({
            "trigger_type": req.trigger_type,
            "symbol": symbol_name,
            "exchange": req.exchange,
            "trigger_values": req.trigger_values,
            "last_price": req.last_price,
            "orders": req.orders,
            "updated_at": "Just now",
        })
        return {"status": "success", "data": {"trigger_id": trigger_id}}

    try:
        broker = _get_broker(request, req.account_id)
        if hasattr(broker, 'kite') and broker.kite:
            result = await asyncio.to_thread(
                broker.kite.modify_gtt,
                trigger_id,
                req.trigger_type,
                symbol_name,
                req.exchange,
                req.trigger_values,
                req.last_price,
                req.orders,
            )
            return {"status": "success", "data": result}
    except Exception as e:
        logger.warning(f"Live GTT modify failed: {e}")
    raise HTTPException(status_code=400, detail="Failed to modify GTT trigger")


@router.delete("/{trigger_id}")
async def delete_gtt_order(trigger_id: int, account_id: str, request: Request):
    """Delete a GTT trigger."""
    if trigger_id in _LOCAL_GTT_STORE:
        _LOCAL_GTT_STORE.pop(trigger_id, None)
        return {"status": "success", "data": {"trigger_id": trigger_id}}

    try:
        broker = _get_broker(request, account_id)
        if hasattr(broker, 'kite') and broker.kite:
            result = await asyncio.to_thread(broker.kite.delete_gtt, trigger_id)
            return {"status": "success", "data": result}
    except Exception as e:
        logger.warning(f"Live GTT delete failed: {e}")
    return {"status": "success", "data": {"trigger_id": trigger_id}}
