"""
api/gtt.py - GTT (Good Till Triggered) order management endpoints.
Exposes the full GTT CRUD lifecycle: list, get, place, modify, delete.
"""
from __future__ import annotations

import asyncio
import logging
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
import state_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/gtt", tags=["GTT Orders"])

def _load_gtt_dict(key: str) -> Dict[str, Dict[str, Any]]:
    raw = state_db.get_state(key, {})
    if not isinstance(raw, dict):
        return {}
    return {str(k): v for k, v in raw.items() if isinstance(v, dict)}

def _persist_local_gtt_store() -> None:
    state_db.set_state("gtt_local_store", {str(k): v for k, v in _LOCAL_GTT_STORE.items()})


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
    broker = orchestrator.get_broker(account_id=account_id)
    if broker is None:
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
        clients = orchestrator.get_clients() if orchestrator else []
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
_LOCAL_GTT_STORE: Dict[str, Dict[str, Any]] = _load_gtt_dict("gtt_local_store")
_NEXT_GTT_ID: int = max([700000] + [int(k) for k in _LOCAL_GTT_STORE.keys() if str(k).isdigit()]) + 1


@router.get("/{trigger_id}")
async def get_gtt_order(trigger_id: str, account_id: str, request: Request):
    """Get details for a single GTT trigger by ID."""
    if trigger_id in _LOCAL_GTT_STORE:
        return {"status": "success", "data": _LOCAL_GTT_STORE[trigger_id]}
    try:
        int_id = int(trigger_id) if trigger_id.isdigit() else None
        if int_id is not None and int_id in _LOCAL_GTT_STORE:
            return {"status": "success", "data": _LOCAL_GTT_STORE[int_id]}
    except Exception:
        pass

    try:
        broker = _get_broker(request, account_id)
        if hasattr(broker, 'kite') and broker.kite:
            int_id = int(trigger_id) if trigger_id.isdigit() else 0
            raw = await asyncio.to_thread(broker.kite.get_gtt, int_id)
            return {"status": "success", "data": raw}
        elif hasattr(broker, 'get_gtt_orders'):
            gtts = await broker.get_gtt_orders()
            match = next((g for g in gtts if str(getattr(g, 'trigger_id', '')) == str(trigger_id)), None)
            if match:
                return {"status": "success", "data": match}
    except Exception as e:
        logger.warning(f"Live GTT get failed: {e}")
    raise HTTPException(status_code=404, detail="GTT trigger not found")


@router.post("/place")
async def place_gtt_order(req: GTTOrderRequest, request: Request):
    """Place a new GTT trigger (Live Broker API or local zero-cost simulation)."""
    global _NEXT_GTT_ID
    symbol_name = (req.tradingsymbol or req.symbol or "NIFTY 50").upper()
    try:
        broker = _get_broker(request, req.account_id)
        if getattr(broker, 'is_authenticated', False):
            if hasattr(broker, 'place_gtt'):
                result = await broker.place_gtt(
                    req.trigger_type,
                    symbol_name,
                    req.exchange,
                    req.trigger_values,
                    req.last_price,
                    req.orders,
                )
                if result and result.get("status") != "error":
                    return {"status": "success", "data": result, "trigger_id": result.get("trigger_id")}
            elif hasattr(broker, 'kite') and broker.kite:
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
    _LOCAL_GTT_STORE[str(trigger_id)] = dict(record)
    _persist_local_gtt_store()
    return {"status": "success", "trigger_id": trigger_id, "data": {"trigger_id": trigger_id}}


@router.put("/{trigger_id}")
async def modify_gtt_order(trigger_id: str, req: GTTModifyRequest, request: Request):
    """Modify an existing GTT trigger."""
    symbol_name = (req.tradingsymbol or req.symbol or "NIFTY 50").upper()
    int_id = int(trigger_id) if trigger_id.isdigit() else None
    loc_key = trigger_id if trigger_id in _LOCAL_GTT_STORE else (int_id if int_id in _LOCAL_GTT_STORE else None)

    if loc_key is not None:
        _LOCAL_GTT_STORE[loc_key].update({
            "trigger_type": req.trigger_type,
            "symbol": symbol_name,
            "exchange": req.exchange,
            "trigger_values": req.trigger_values,
            "last_price": req.last_price,
            "orders": req.orders,
            "updated_at": "Just now",
        })
        _persist_local_gtt_store()
        return {"status": "success", "data": {"trigger_id": loc_key}}

    try:
        broker = _get_broker(request, req.account_id)
        if hasattr(broker, 'modify_gtt'):
            result = await broker.modify_gtt(
                int_id if int_id is not None else trigger_id,
                req.trigger_type,
                symbol_name,
                req.exchange,
                req.trigger_values,
                req.last_price,
                req.orders,
            )
            return {"status": "success", "data": result}
        elif hasattr(broker, 'kite') and broker.kite and int_id is not None:
            result = await asyncio.to_thread(
                broker.kite.modify_gtt,
                int_id,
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
async def delete_gtt_order(trigger_id: str, account_id: str, request: Request):
    """Delete a GTT trigger."""
    int_id = int(trigger_id) if trigger_id.isdigit() else None
    if trigger_id in _LOCAL_GTT_STORE:
        _LOCAL_GTT_STORE.pop(trigger_id, None)
        _persist_local_gtt_store()
        return {"status": "success", "data": {"trigger_id": trigger_id}}
    if int_id is not None and int_id in _LOCAL_GTT_STORE:
        _LOCAL_GTT_STORE.pop(int_id, None)
        _persist_local_gtt_store()
        return {"status": "success", "data": {"trigger_id": int_id}}

    try:
        broker = _get_broker(request, account_id)
        if hasattr(broker, 'delete_gtt'):
            res = await broker.delete_gtt(int_id if int_id is not None else trigger_id)
            if res:
                return {"status": "success", "data": {"trigger_id": trigger_id}}
        elif hasattr(broker, 'kite') and broker.kite and int_id is not None:
            result = await asyncio.to_thread(broker.kite.delete_gtt, int_id)
            return {"status": "success", "data": result}
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Live GTT delete failed: {e}")
        raise HTTPException(status_code=502, detail=f"Failed to delete GTT trigger {trigger_id}: {e}")
    raise HTTPException(status_code=404, detail=f"GTT trigger {trigger_id} not found")


# ── Dynamic Trailing Stop-Loss GTT Engine ──────────────────────────────────────

class TrailingGTTRule(BaseModel):
    trigger_id: Any                    # int or str
    symbol: str
    trail_pct: float = 3.0              # Trailing stop percentage (e.g. 3.0%)
    high_water_mark: float             # Peak price observed since activation
    current_trigger_price: float       # Currently active GTT stop trigger price
    account_id: str = "ALL"
    is_active: bool = True


_TRAILING_GTT_RULES: Dict[Any, Dict[str, Any]] = state_db.get_state("gtt_trailing_rules", {}) or {}


def _persist_trailing_rules() -> None:
    state_db.set_state("gtt_trailing_rules", {str(k): v for k, v in _TRAILING_GTT_RULES.items()})


@router.get("/trailing/rules")
async def list_trailing_rules():
    """List all registered dynamic trailing GTT rules."""
    return {"status": "success", "count": len(_TRAILING_GTT_RULES), "rules": list(_TRAILING_GTT_RULES.values())}


@router.post("/trailing/register")
async def register_trailing_rule(rule: TrailingGTTRule):
    """Register or update a dynamic trailing stop-loss rule for a GTT order."""
    _TRAILING_GTT_RULES[str(rule.trigger_id)] = rule.model_dump() if hasattr(rule, "model_dump") else rule.dict()
    _persist_trailing_rules()
    return {
        "status": "success",
        "message": f"Trailing rule active: trailing {rule.trail_pct}% below peak for {rule.symbol}",
        "rule": _TRAILING_GTT_RULES[str(rule.trigger_id)]
    }


@router.delete("/trailing/{trigger_id}")
async def remove_trailing_rule(trigger_id: str):
    """Deregister an active trailing stop-loss rule."""
    removed = _TRAILING_GTT_RULES.pop(str(trigger_id), None)
    if not removed and trigger_id.isdigit():
        removed = _TRAILING_GTT_RULES.pop(int(trigger_id), None)
    if removed:
        _persist_trailing_rules()
        return {"status": "success", "message": f"Trailing rule removed for trigger {trigger_id}"}
    raise HTTPException(status_code=404, detail=f"Trailing rule not found for trigger {trigger_id}")


@router.post("/trailing/ratchet")
async def ratchet_trailing_gtts(request: Request):
    """
    Evaluates active trailing rules against current market prices.
    If LTP exceeds high_water_mark:
      1. Ratchets high_water_mark = LTP
      2. Computes new stop-loss price = LTP * (1 - trail_pct / 100)
      3. Automatically modifies GTT order trigger price upwards via modify_gtt.
    """
    orchestrator = getattr(request.app.state, "orchestrator", None)
    broadcaster = getattr(request.app.state, "market_broadcaster", None)

    # Collect quotes map
    quotes_map = {}
    if broadcaster and hasattr(broadcaster, "last_fetched_ticks"):
        for t in broadcaster.last_fetched_ticks:
            quotes_map[t.get("symbol", "").upper()] = float(t.get("ltp", 0.0))

    updates = []
    for trigger_id, rule in list(_TRAILING_GTT_RULES.items()):
        if not rule.get("is_active", True):
            continue
        sym = rule.get("symbol", "").upper()
        current_ltp = quotes_map.get(sym, 0.0)
        hwm = float(rule.get("high_water_mark", 0.0))
        trail_pct = float(rule.get("trail_pct", 3.0))
        current_stop = float(rule.get("current_trigger_price", 0.0))

        if current_ltp > hwm:
            # New peak high observed! Ratchet the stop upward
            new_stop = round(current_ltp * (1.0 - (trail_pct / 100.0)), 1)
            if new_stop > current_stop:
                rule["high_water_mark"] = current_ltp
                rule["current_trigger_price"] = new_stop
                rule["last_ratcheted_at"] = "Just now"

                # Update in local store or live broker trigger if present
                broker_modified = False
                if trigger_id in _LOCAL_GTT_STORE:
                    _LOCAL_GTT_STORE[trigger_id]["trigger_values"] = [new_stop]
                    _LOCAL_GTT_STORE[trigger_id]["updated_at"] = "Ratcheted to peak"
                elif orchestrator:
                    acc_id = rule.get("account_id", "ALL")
                    broker = orchestrator.get_broker(account_id=acc_id) if acc_id != "ALL" else None
                    candidates = [broker] if broker else (orchestrator.get_clients() if hasattr(orchestrator, "get_clients") else [])
                    for client in candidates:
                        if not client or not getattr(client, "is_authenticated", False):
                            continue
                        try:
                            if hasattr(client, "get_gtt_orders"):
                                live_gtts = await client.get_gtt_orders()
                                match = next((g for g in (live_gtts or []) if str(getattr(g, 'trigger_id', '')) == str(trigger_id)), None)
                                if match and match.orders:
                                    await client.modify_gtt(
                                        trigger_id,
                                        getattr(match, 'trigger_type', 'single'),
                                        getattr(match, 'symbol', sym),
                                        getattr(match, 'exchange', 'NSE'),
                                        [new_stop],
                                        current_ltp,
                                        match.orders,
                                    )
                                    broker_modified = True
                                    break
                            elif hasattr(client, "kite") and client.kite:
                                int_id = int(trigger_id) if str(trigger_id).isdigit() else 0
                                live_gtts = await asyncio.to_thread(client.kite.get_gtts)
                                match = next((g for g in (live_gtts or []) if g.get("id") == int_id), None)
                                if match and match.get("orders"):
                                    cond = match.get("condition", {})
                                    await asyncio.to_thread(
                                        client.kite.modify_gtt,
                                        int_id,
                                        match.get("type", "single"),
                                        cond.get("tradingsymbol", sym),
                                        cond.get("exchange", "NSE"),
                                        [new_stop],
                                        current_ltp,
                                        match["orders"],
                                    )
                                    broker_modified = True
                                    break
                        except Exception as exc:
                            logger.warning("Live GTT ratchet failed for trigger %s: %s", trigger_id, exc)

                updates.append({
                    "trigger_id": trigger_id,
                    "symbol": sym,
                    "previous_stop": current_stop,
                    "new_stop": new_stop,
                    "new_peak": current_ltp,
                    "broker_modified": broker_modified,
                })

    if updates:
        _persist_trailing_rules()
        _persist_local_gtt_store()

    return {"status": "success", "ratcheted_count": len(updates), "updates": updates}


# ── Multi-Vault Proportional GTT Replicator ──────────────────────────────────

class GTTReplicationRequest(BaseModel):
    symbol: str
    total_qty: int
    exchange: str = "NSE"
    trigger_type: str = "single"         # 'single' or 'two-leg'
    trigger_values: List[float]
    last_price: float = 0.0
    transaction_type: str = "SELL"
    order_type: str = "LIMIT"
    product: str = "CNC"
    limit_price: float = 0.0
    trail_pct: Optional[float] = None    # optional auto-trailing stop percentage


@router.post("/replicate")
async def replicate_gtt_across_vaults(req: GTTReplicationRequest, request: Request):
    """
    Proportionally replicate a protective GTT order across all authenticated broker vaults.
    Uses Hamilton's largest-remainder apportionment to ensure exact share preservation.
    Optionally registers auto-trailing stops on all spawned vault triggers.
    """
    global _NEXT_GTT_ID
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if not orchestrator:
        raise HTTPException(status_code=503, detail="Orchestrator unavailable")

    raw_clients = getattr(orchestrator, "clients", [])
    client_list = list(raw_clients.values()) if isinstance(raw_clients, dict) else (raw_clients or [])
    active_clients = [c for c in client_list if getattr(c, "is_authenticated", False)]
    if not active_clients and client_list:
        active_clients = client_list  # Fallback to configured clients in dev/simulation

    if not active_clients:
        raise HTTPException(status_code=400, detail="No active broker vault accounts available for replication")

    if not req.trigger_values:
        raise HTTPException(status_code=400, detail="trigger_values must contain at least one trigger price")
    if req.total_qty <= 0:
        raise HTTPException(status_code=400, detail="total_qty must be positive")

    from market_data.symbols import apportion_units
    weights = [float(getattr(c.config, "allocation_weight", 1.0) or 0.0) for c in active_clients]
    qtys = apportion_units(req.total_qty, weights)

    spawned_triggers = []
    symbol_name = req.symbol.upper()

    for client, qty in zip(active_clients, qtys):
        if qty <= 0:
            continue
        acc_id = getattr(client, "account_id", "default")

        trigger_id = _NEXT_GTT_ID
        _NEXT_GTT_ID += 1

        order_item = {
            "transaction_type": req.transaction_type,
            "quantity": qty,
            "product": req.product,
            "order_type": req.order_type,
            "price": req.limit_price or req.trigger_values[0]
        }

        # Attempt live placement on broker if connected
        live_placed = False
        if getattr(client, "is_authenticated", False):
            if hasattr(client, "place_gtt"):
                try:
                    live_res = await client.place_gtt(
                        req.trigger_type,
                        symbol_name,
                        req.exchange,
                        req.trigger_values,
                        req.last_price,
                        [order_item]
                    )
                    if live_res and isinstance(live_res, dict) and live_res.get("status") != "error":
                        trigger_id = live_res.get("trigger_id", trigger_id)
                        live_placed = True
                except Exception as le:
                    logger.info(f"Live GTT replication fallback for {acc_id}: {le}")
            elif hasattr(client, "kite") and client.kite:
                try:
                    live_res = await asyncio.to_thread(
                        client.kite.place_gtt,
                        req.trigger_type,
                        symbol_name,
                        req.exchange,
                        req.trigger_values,
                        req.last_price,
                        [order_item]
                    )
                    if live_res and isinstance(live_res, dict) and "trigger_id" in live_res:
                        trigger_id = live_res["trigger_id"]
                    live_placed = True
                except Exception as le:
                    logger.info(f"Live Kite GTT replication fallback for {acc_id}: {le}")

        record = {
            "trigger_id":    trigger_id,
            "trigger_type":  req.trigger_type,
            "status":        "active",
            "symbol":        symbol_name,
            "exchange":      req.exchange,
            "trigger_values": req.trigger_values,
            "last_price":    req.last_price,
            "orders":        [order_item],
            "created_at":    "Just now",
            "updated_at":    "Just now",
            "broker":        getattr(client, "broker_name", "zerodha"),
            "account_id":    acc_id,
            "is_replicated": True
        }
        _LOCAL_GTT_STORE[str(trigger_id)] = dict(record)

        # Register trailing rule if requested
        if req.trail_pct and req.trail_pct > 0:
            _TRAILING_GTT_RULES[trigger_id] = {
                "trigger_id": trigger_id,
                "symbol": symbol_name,
                "trail_pct": req.trail_pct,
                "high_water_mark": req.last_price or req.trigger_values[0],
                "current_trigger_price": req.trigger_values[0],
                "account_id": acc_id,
                "is_active": True
            }

        spawned_triggers.append({
            "trigger_id": trigger_id,
            "account_id": acc_id,
            "quantity": qty,
            "trigger_price": req.trigger_values[0],
            "live_placed": live_placed,
            "trailing_active": bool(req.trail_pct and req.trail_pct > 0)
        })

    _persist_local_gtt_store()
    if req.trail_pct and req.trail_pct > 0:
        _persist_trailing_rules()

    return {
        "status": "success",
        "message": f"Successfully replicated {req.symbol} GTT across {len(spawned_triggers)} vaults ({req.total_qty} total shares)",
        "replicated_triggers": spawned_triggers
    }


@router.post("/evaluate-exits")
async def evaluate_position_exits(payload: Dict[str, Any]):
    """Evaluate composable exit policies (Chandelier ATR, time-decay, R-multiple ladder)."""
    from orchestrator.quant_analytics import evaluate_composable_exits
    return evaluate_composable_exits(
        side=str(payload.get("side") or "BUY"),
        entry_price=float(payload.get("entry_price") or 0.0),
        current_price=float(payload.get("current_price") or 0.0),
        high_water_mark=float(payload.get("high_water_mark") or payload.get("current_price") or 0.0),
        low_water_mark=float(payload.get("low_water_mark") or payload.get("current_price") or 0.0),
        bars_held=int(payload.get("bars_held") or 0),
        atr14=float(payload.get("atr14") or 0.0),
        qty=int(payload.get("qty") or 0),
    )
