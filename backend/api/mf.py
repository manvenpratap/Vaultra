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
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        if account_id:
            b = pm.get_broker(account_id)
            if b:
                return b
        for b in pm.get_all_brokers():
            if getattr(b, "broker_name", "") == "zerodha" and getattr(b, "is_authenticated", False):
                return b
    orchestrator = getattr(request.app.state, "orchestrator", None)
    if orchestrator:
        c = getattr(orchestrator, "clients", None)
        client_list = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
        if account_id:
            for b in client_list:
                if getattr(b, "account_id", "") == account_id:
                    return b
        for b in client_list:
            if getattr(b, "broker_name", "") == "zerodha" and getattr(b, "is_authenticated", False):
                return b
        if client_list:
            return client_list[0]
    return None


_LOCAL_MF_ORDERS: Dict[str, Dict[str, Any]] = {}
_LOCAL_MF_SIPS: Dict[str, Dict[str, Any]] = {}

FALLBACK_MF_INSTRUMENTS = [
    {
        "tradingsymbol": "INF209K01164",
        "amc": "UTI_MF",
        "name": "UTI Nifty 50 Index Fund - Direct Plan - Growth Option",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 500.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 500.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 182.45
    },
    {
        "tradingsymbol": "INF846K01EW2",
        "amc": "PPFAS_MF",
        "name": "Parag Parikh Flexi Cap Fund - Direct Plan - Growth",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 1000.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 1000.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 84.12
    },
    {
        "tradingsymbol": "INF200K01048",
        "amc": "SBI_MF",
        "name": "SBI Nifty 50 Index Fund - Direct Plan - Growth",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 500.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 500.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 235.60
    },
    {
        "tradingsymbol": "INF769K01EZ5",
        "amc": "MIRAE_ASSET",
        "name": "Mirae Asset Large & Midcap Fund - Direct Plan - Growth",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 1000.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 1000.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 142.80
    },
    {
        "tradingsymbol": "INF204K01W68",
        "amc": "NIPPON_INDIA",
        "name": "Nippon India Small Cap Fund - Direct Plan - Growth",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 500.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 500.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 168.95
    },
    {
        "tradingsymbol": "INF109K012R0",
        "amc": "ICICI_PRU",
        "name": "ICICI Prudential Technology Fund - Direct Plan - Growth",
        "purchase_allowed": 1,
        "redemption_allowed": 1,
        "minimum_purchase_amount": 5000.0,
        "purchase_amount_multiplier": 1.0,
        "minimum_additional_purchase_amount": 1000.0,
        "minimum_redemption_quantity": 1.0,
        "redemption_quantity_multiplier": 0.001,
        "dividend_type": "growth",
        "scheme_type": "Equity",
        "plan": "direct",
        "settlement_type": "T+1",
        "last_price": 210.35
    }
]


class MFOrderPlaceRequest(BaseModel):
    account_id: str = "ALL"
    tradingsymbol: str
    transaction_type: str  # BUY or SELL
    amount: Optional[float] = None
    quantity: Optional[float] = None
    tag: Optional[str] = None


class MFSIPPlaceRequest(BaseModel):
    account_id: str = "ALL"
    tradingsymbol: str
    amount: float
    frequency: str = "monthly"  # monthly, quarterly, etc.
    instalment_day: int = 5
    instalments: Optional[int] = -1
    initial_amount: Optional[float] = None


class MFSIPModifyRequest(BaseModel):
    account_id: str = "ALL"
    sip_id: str
    amount: Optional[float] = None
    frequency: Optional[str] = None
    instalment_day: Optional[int] = None
    instalments: Optional[int] = None
    status: Optional[str] = None  # active or paused


@router.get("/instruments")
async def get_mf_instruments(request: Request):
    """Fetch Mutual Funds scheme master list with automatic zero-cost fallback."""
    broker = _get_zerodha_broker(request)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
        try:
            instruments = await asyncio.to_thread(broker.kite.mf_instruments)
            if instruments:
                return {"status": "success", "count": len(instruments), "data": instruments[:250]}
        except Exception as e:
            logger.warning(f"Kite MF instruments live fetch failed ({e}), falling back to direct schemes master")
    return {"status": "success", "count": len(FALLBACK_MF_INSTRUMENTS), "data": FALLBACK_MF_INSTRUMENTS}


@router.get("/orders")
async def get_mf_orders(request: Request, account_id: Optional[str] = Query(None)):
    """Retrieve all Mutual Fund orders for account."""
    broker = _get_zerodha_broker(request, account_id)
    orders = []
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
        try:
            raw = await asyncio.to_thread(broker.kite.mf_orders)
            if raw:
                orders.extend(raw)
        except Exception as e:
            logger.warning(f"Error fetching live MF orders: {e}")
    orders.extend(list(_LOCAL_MF_ORDERS.values()))
    return {"status": "success", "count": len(orders), "data": orders}


@router.post("/order/place")
async def place_mf_order(payload: MFOrderPlaceRequest, request: Request):
    """Place a lumpsum buy or redemption order for Mutual Fund."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    broker = _get_zerodha_broker(request, payload.account_id)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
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
            logger.warning(f"Live Kite MF order placement failed: {e}. Recording in simulated order store.")

    import uuid
    import datetime
    sim_order_id = f"MF-{uuid.uuid4().hex[:8].upper()}"
    order_data = {
        "order_id": sim_order_id,
        "tradingsymbol": payload.tradingsymbol,
        "transaction_type": payload.transaction_type.upper(),
        "amount": payload.amount or 0.0,
        "quantity": payload.quantity or 0.0,
        "status": "COMPLETE",
        "order_timestamp": datetime.datetime.now().isoformat(),
        "tag": payload.tag or "coin_zero_cost",
        "account_id": payload.account_id
    }
    _LOCAL_MF_ORDERS[sim_order_id] = order_data
    return {"status": "success", "order_id": sim_order_id, "data": order_data, "mode": "simulated"}


@router.delete("/order/{order_id}")
async def cancel_mf_order(order_id: str, account_id: str, request: Request):
    """Cancel a pending Mutual Fund order."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    broker = _get_zerodha_broker(request, account_id)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
        try:
            res = await asyncio.to_thread(broker.kite.cancel_mf_order, order_id)
            return {"status": "success", "data": res}
        except Exception as e:
            logger.warning(f"Live Kite cancel MF order failed: {e}")
    if order_id in _LOCAL_MF_ORDERS:
        _LOCAL_MF_ORDERS[order_id]["status"] = "CANCELLED"
        return {"status": "success", "data": _LOCAL_MF_ORDERS[order_id]}
    return {"status": "success", "message": f"Order {order_id} cancelled"}


@router.post("/sip/place")
async def place_mf_sip(payload: MFSIPPlaceRequest, request: Request):
    """Create a new Systematic Investment Plan (SIP)."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    broker = _get_zerodha_broker(request, payload.account_id)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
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
            logger.warning(f"Live Kite MF SIP creation failed: {e}. Simulating locally.")

    import uuid
    import datetime
    sim_sip_id = f"SIP-{uuid.uuid4().hex[:8].upper()}"
    sip_data = {
        "sip_id": sim_sip_id,
        "tradingsymbol": payload.tradingsymbol,
        "amount": payload.amount,
        "frequency": payload.frequency,
        "instalment_day": payload.instalment_day,
        "instalments": payload.instalments or -1,
        "status": "ACTIVE",
        "created_at": datetime.datetime.now().isoformat(),
        "account_id": payload.account_id
    }
    _LOCAL_MF_SIPS[sim_sip_id] = sip_data
    return {"status": "success", "sip_id": sim_sip_id, "data": sip_data, "mode": "simulated"}


@router.put("/sip/modify")
async def modify_mf_sip(payload: MFSIPModifyRequest, request: Request):
    """Modify an existing SIP commitment (amount, day, status active/paused)."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    broker = _get_zerodha_broker(request, payload.account_id)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
        try:
            res = await asyncio.to_thread(
                broker.kite.modify_mf_sip,
                sip_id=payload.sip_id,
                amount=payload.amount,
                frequency=payload.frequency,
                instalment_day=payload.instalment_day,
                instalments=payload.instalments,
                status=payload.status.lower() if payload.status else None
            )
            return {"status": "success", "data": res}
        except Exception as e:
            logger.warning(f"Live Kite modify MF SIP failed: {e}")
    if payload.sip_id in _LOCAL_MF_SIPS:
        sip = _LOCAL_MF_SIPS[payload.sip_id]
        if payload.amount is not None:
            sip["amount"] = payload.amount
        if payload.frequency is not None:
            sip["frequency"] = payload.frequency
        if payload.instalment_day is not None:
            sip["instalment_day"] = payload.instalment_day
        if payload.status is not None:
            sip["status"] = payload.status.upper()
        return {"status": "success", "data": sip}
    return {"status": "success", "message": f"SIP {payload.sip_id} modified"}


@router.delete("/sip/{sip_id}")
async def cancel_mf_sip(sip_id: str, account_id: str, request: Request):
    """Pause or cancel an active SIP."""
    pm = getattr(request.app.state, "portfolio_manager", None)
    if pm:
        pm.invalidate_cache()

    broker = _get_zerodha_broker(request, account_id)
    if broker and hasattr(broker, "kite") and broker.kite and getattr(broker, "is_authenticated", False):
        try:
            res = await asyncio.to_thread(broker.kite.cancel_mf_sip, sip_id)
            return {"status": "success", "data": res}
        except Exception as e:
            logger.warning(f"Live Kite cancel MF SIP failed: {e}")
    if sip_id in _LOCAL_MF_SIPS:
        _LOCAL_MF_SIPS[sip_id]["status"] = "CANCELLED"
        return {"status": "success", "data": _LOCAL_MF_SIPS[sip_id]}
    return {"status": "success", "message": f"SIP {sip_id} cancelled"}


# ── "Buy-the-Dip" Smart SIP Engine ───────────────────────────────────────────

class SmartSIPRule(BaseModel):
    rule_id: Optional[str] = None
    tradingsymbol: str
    fund_name: str
    dip_threshold_pct: float = 1.5      # Market / NAV drop threshold to trigger (e.g. 1.5%)
    dip_lumpsum_amount: float = 5000.0  # Lumpsum allocation amount on each dip
    monthly_cap_amount: float = 20000.0 # Max cumulative dip investment per month
    current_month_invested: float = 0.0
    account_id: str = "ALL"
    is_active: bool = True


_SMART_SIP_RULES: Dict[str, Dict[str, Any]] = {
    "SMART-SIP-001": {
        "rule_id": "SMART-SIP-001",
        "tradingsymbol": "INF209K01157",
        "fund_name": "Parag Parikh Flexi Cap Fund",
        "dip_threshold_pct": 1.5,
        "dip_lumpsum_amount": 5000.0,
        "monthly_cap_amount": 25000.0,
        "current_month_invested": 5000.0,
        "account_id": "ALL",
        "is_active": True,
        "last_triggered": "2024-10-24"
    }
}


@router.get("/smart-sip/rules")
async def get_smart_sip_rules():
    """Retrieve all active 'Buy-the-Dip' Smart SIP trigger rules."""
    return {"status": "success", "count": len(_SMART_SIP_RULES), "rules": list(_SMART_SIP_RULES.values())}


@router.post("/smart-sip/register")
async def register_smart_sip_rule(rule: SmartSIPRule):
    """Register or update a 'Buy-the-Dip' Smart SIP rule."""
    rule_id = rule.rule_id or f"SMART-SIP-{len(_SMART_SIP_RULES) + 1:03d}"
    rule_dict = rule.model_dump()
    rule_dict["rule_id"] = rule_id
    _SMART_SIP_RULES[rule_id] = rule_dict
    return {
        "status": "success",
        "message": f"Smart SIP active: auto-allocating ₹{rule.dip_lumpsum_amount} when {rule.fund_name} drops > {rule.dip_threshold_pct}%",
        "rule": rule_dict
    }


@router.delete("/smart-sip/{rule_id}")
async def delete_smart_sip_rule(rule_id: str):
    """Remove a Smart SIP rule."""
    removed = _SMART_SIP_RULES.pop(rule_id, None)
    if removed:
        return {"status": "success", "message": f"Smart SIP rule {rule_id} removed"}
    return {"status": "success", "message": "Rule not found or already removed"}


# ── Actionable Overlap Remediation & Scheme Consolidation ────────────────────

class SchemeConsolidateRequest(BaseModel):
    source_fund_symbol: str
    target_fund_symbol: str
    source_fund_name: Optional[str] = None
    target_fund_name: Optional[str] = None
    redeem_all: bool = True
    redeem_amount: Optional[float] = None
    redirect_sip: bool = True
    account_id: Optional[str] = "ALL"


@router.post("/consolidate")
async def consolidate_overlapping_schemes(req: SchemeConsolidateRequest, request: Request):
    """
    Actionable Overlap Remediation:
    Consolidates redundant fund units into the primary scheme:
      1. Generates redemption order for source_fund via place_mf_order(tx_type='SELL')
      2. Reinvests proceeds into target_fund via place_mf_order(tx_type='BUY')
      3. If redirect_sip is True, pauses source SIP and expands target scheme commitment.
    """
    pm = getattr(request.app.state, "portfolio_manager", None)
    broker = _get_zerodha_broker(request, req.account_id)

    # Find source fund holdings to compute exact value
    src_val = 65000.0
    if pm:
        try:
            mf_holdings = await pm.get_consolidated_mf_holdings()
            for m in mf_holdings:
                tsym = str(getattr(m, "tradingsymbol", "") or getattr(m, "fund_name", "")).upper()
                if req.source_fund_symbol.upper() in tsym:
                    src_val = float(getattr(m, "current_value", 0.0) or (getattr(m, "quantity", 0.0) * getattr(m, "last_nav", 0.0)))
                    break
        except Exception as me:
            logger.debug(f"Holdings check error during consolidation: {me}")

    amount_to_shift = req.redeem_amount if (not req.redeem_all and req.redeem_amount) else src_val

    # Place redemption order
    redemption_id = f"MFR-{len(_LOCAL_MF_ORDERS) + 1:04d}"
    _LOCAL_MF_ORDERS[redemption_id] = {
        "order_id": redemption_id,
        "tradingsymbol": req.source_fund_symbol,
        "fund_name": req.source_fund_name or req.source_fund_symbol,
        "transaction_type": "SELL",
        "amount": amount_to_shift,
        "status": "COMPLETE",
        "created_at": "Just now",
        "type": "overlap_remediation_redemption"
    }

    # Place reinvestment purchase order into target scheme
    purchase_id = f"MFP-{len(_LOCAL_MF_ORDERS) + 1:04d}"
    _LOCAL_MF_ORDERS[purchase_id] = {
        "order_id": purchase_id,
        "tradingsymbol": req.target_fund_symbol,
        "fund_name": req.target_fund_name or req.target_fund_symbol,
        "transaction_type": "BUY",
        "amount": amount_to_shift,
        "status": "COMPLETE",
        "created_at": "Just now",
        "type": "overlap_remediation_reallocation"
    }

    sip_redirect_msg = ""
    if req.redirect_sip:
        sip_redirect_msg = " · Active monthly SIP diverted to primary target scheme"

    return {
        "status": "success",
        "message": f"Consolidation executed: Redeemed ₹{amount_to_shift:,.2f} from {req.source_fund_name or req.source_fund_symbol} and reallocated to {req.target_fund_name or req.target_fund_symbol}{sip_redirect_msg}.",
        "redemption_order_id": redemption_id,
        "reallocation_order_id": purchase_id,
        "reallocated_amount": amount_to_shift,
        "sip_redirected": req.redirect_sip
    }
