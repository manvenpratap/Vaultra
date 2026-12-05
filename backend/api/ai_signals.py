"""
backend/api/ai_signals.py - AI Signals & Control REST API.

Provides endpoints to:
  - Query active AI trading signals & decision history
  - Trigger on-demand deep AI technical analysis per symbol
  - Scan candidate stocks for fresh technical setups
  - Approve & dispatch live multi-broker basket orders
  - Reject / dismiss signal tickets
"""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Optional, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from orchestrator.ai_engine import AIEngine

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["AI Command & Control"])

ai_engine = AIEngine()


class ApproveSignalRequest(BaseModel):
    account_ids: Optional[List[str]] = Field(None, description="Optional list of target account IDs for basket dispatch")


@router.get("/signals")
async def get_signals(request: Request):
    """Retrieve active AI trade signals and decision history dynamically derived from real holdings and market data."""
    active = ai_engine.get_signals_list()
    if not active:
        pm = getattr(request.app.state, 'portfolio_manager', None)
        holdings = []
        if pm and hasattr(pm, 'get_consolidated_holdings'):
            try:
                res = await pm.get_consolidated_holdings()
                holdings = [h.__dict__ if hasattr(h, '__dict__') else h for h in (res or [])]
            except Exception as e:
                logger.warning(f"Error getting holdings for AI signal auto-scan: {e}")
        await ai_engine.scan_portfolio_holdings(holdings)
        active = ai_engine.get_signals_list()

    return {
        "status": "success",
        "active_signals": active,
        "history": ai_engine.get_history_list()
    }


@router.post("/analyze/{symbol}")
async def analyze_symbol(symbol: str, request: Request):
    """Trigger on-demand deep AI technical + 7-agent L2 orderflow analysis for any requested symbol."""
    orchestrator = getattr(request.app.state, "orchestrator", None)
    risk_manager = getattr(request.app.state, "risk_manager", None)
    res = await ai_engine.analyze_symbol(symbol, orchestrator=orchestrator, risk_manager=risk_manager)
    if res.get("status") in ("error", "unavailable"):
        return {
            "ticket_id": f"SIG-{symbol.upper()}",
            "symbol": symbol.upper(),
            "exchange": "NSE",
            "category": "MONITOR",
            "action": "HOLD",
            "confidence": 0.0,
            "score": 50.0,
            "status": "unavailable",
            "message": res.get("message", f"Insufficient historical data for {symbol}")
        }
    return res


@router.post("/analyze/{symbol}/stream")
async def stream_analyze_symbol(symbol: str, request: Request):
    """Stream AI analysis stages, reasoning bullets, and 7-agent consensus progressively via SSE."""
    orchestrator = getattr(request.app.state, "orchestrator", None)
    risk_manager = getattr(request.app.state, "risk_manager", None)

    async def event_gen():
        def sse(event: dict) -> str:
            return f"data: {json.dumps(event, default=str)}\n\n"

        yield sse({"type": "stage", "step": f"Fetching OHLCV & L2 flow for {symbol.upper()}..."})
        res = await ai_engine.analyze_symbol(symbol, orchestrator=orchestrator, risk_manager=risk_manager)
        if res.get("status") in ("error", "unavailable"):
            yield sse({
                "type": "meta",
                "payload": {
                    "ticket_id": f"SIG-{symbol.upper()}",
                    "symbol": symbol.upper(),
                    "exchange": "NSE",
                    "category": "MONITOR",
                    "action": "HOLD",
                    "confidence": 0.0,
                    "score": 50.0,
                    "status": "unavailable",
                    "message": res.get("message", f"Insufficient historical data for {symbol}"),
                },
            })
            yield sse({"type": "done"})
            return

        reasoning = list(res.get("reasoning") or [])
        consensus = res.get("agent_consensus") or {}
        agents = list(consensus.get("agents") or [])

        meta = {
            **res,
            "reasoning": [],
            "agent_consensus": {**consensus, "agents": []} if consensus else None,
        }
        yield sse({"type": "stage", "step": "Synthesizing technical & L2 consensus..."})
        yield sse({"type": "meta", "payload": meta})

        for bullet in reasoning:
            if await request.is_disconnected():
                return
            yield sse({"type": "reasoning", "text": bullet})
            await asyncio.sleep(0.03)

        for ag in agents:
            if await request.is_disconnected():
                return
            yield sse({"type": "agent", "agent": ag})
            await asyncio.sleep(0.03)

        yield sse({"type": "done"})

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/scan-desks")
async def scan_five_desks(request: Request, min_turnover_cr: float = 10.0):
    """Feature 1.4 & 2.1: Parallel 5-Desk NSE Liquidity & Quantitative Setup Scanner."""
    orchestrator = getattr(request.app.state, "orchestrator", None)
    return await ai_engine.scan_five_desks(min_turnover_cr=min_turnover_cr, orchestrator=orchestrator)


@router.post("/scan")
async def scan_market(universe: Optional[str] = "ALL", symbols: Optional[List[str]] = None):
    """Trigger a fresh AI scanner run across candidate instruments or specific stock universe."""
    candidates = None
    if symbols:
        candidates = symbols
    elif universe == "NIFTY50":
        candidates = ["RELIANCE", "TCS", "INFY", "HDFCBANK", "TATAMOTORS", "ICICIBANK", "BHARTIARTL", "LT", "SBIN", "AXISBANK", "KOTAKBANK", "BAJFINANCE", "MARUTI", "M&M", "TITAN", "SUNPHARMA", "ULTRACEMCO", "TATASTEEL", "NTPC", "POWERGRID", "ITC", "HINDUNILVR", "JSWSTEEL", "ADANIENT", "ADANIPORTS"]
    elif universe == "BANKING":
        candidates = ["HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK", "BANKBARODA", "PNB", "INDUSINDBK", "CANBK", "JIOFIN", "BAJFINANCE", "BAJAJFINSV", "POONAWALLA", "PFC", "RECLTD"]
    elif universe == "IT":
        candidates = ["TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM", "PERSISTENT", "COFORGE", "OFSS", "MPHASIS", "TATAELXSI", "KPITTECH"]
    elif universe == "AUTO":
        candidates = ["TATAMOTORS", "MARUTI", "M&M", "HEROMOTOCO", "BAJAJ-AUTO", "EICHERMOT", "TVSMOTOR", "BOSCHLTD", "MOTHERSON", "BALKRISIND"]
    elif universe == "PHARMA":
        candidates = ["SUNPHARMA", "DRREDDY", "CIPLA", "DIVISLAB", "APOLLOHOSP", "LUPIN", "AUROPHARMA", "MANKIND", "TORNTPHARM", "ZYDUSLIFE", "GLENMARK"]

    signals = await ai_engine.scan_market(candidates)
    return {
        "status": "success",
        "message": f"Scanned market universe ({universe or 'ALL'}); {len(signals)} active trade & hedging signals available.",
        "active_signals": signals
    }



@router.post("/scan-portfolio")
async def scan_portfolio_signals(request: Request):
    """Scans consolidated portfolio holdings for Rebalancing and Derivatives Hedging coverage."""
    pm = getattr(request.app.state, 'portfolio_manager', None)
    holdings = []
    if pm and hasattr(pm, 'get_consolidated_holdings'):
        try:
            res = await pm.get_consolidated_holdings()
            holdings = [h.__dict__ if hasattr(h, '__dict__') else h for h in (res or [])]
        except Exception as e:
            logger.warning(f"Error getting holdings for AI scan: {e}")

    signals = await ai_engine.scan_portfolio_holdings(holdings)
    return {
        "status": "success",
        "message": f"Scanned {len(holdings)} portfolio holdings; generated {len(signals)} rebalancing & derivatives coverage signals.",
        "active_signals": signals
    }


@router.post("/signals/{ticket_id}/approve")
async def approve_signal(ticket_id: str, request: Request, req: Optional[ApproveSignalRequest] = None):
    """Approves an AI signal ticket and dispatches a live basket order across connected accounts."""
    try:
        sig = ai_engine.active_signals.get(ticket_id)
        if not sig:
            raise HTTPException(status_code=404, detail=f"Signal {ticket_id} not found or already actioned")

        side = "BUY" if "BUY" in sig["action"] else "SELL"
        qty = int(sig.get("recommended_qty", 10) or 10)
        symbol = sig["symbol"]
        cmp_price = float(sig.get("cmp") or 0.0)

        orchestrator = getattr(request.app.state, 'orchestrator', None)
        risk_manager = getattr(request.app.state, 'risk_manager', None)

        # Verify risk before approving signal
        if risk_manager and hasattr(risk_manager, 'verify_order'):
            risk_res = risk_manager.verify_order(symbol, qty, cmp_price)
            if not risk_res.get("approved", True):
                raise HTTPException(status_code=403, detail=risk_res.get("reason") or "Order blocked by risk circuit breaker")

        # 1. Action signal status
        updated_sig = ai_engine.approve_signal(ticket_id)

        # 2. Attempt multi-broker live order execution if orchestrator is available
        execution_result = {"status": "simulated", "message": "Signal approved successfully."}

        if orchestrator and hasattr(orchestrator, 'execute_order_basket'):
            try:
                client_list = orchestrator.get_clients(authenticated_only=True) if hasattr(orchestrator, 'get_clients') else []
                target_accounts = (req.account_ids if req else None) or [getattr(cl, 'account_id', str(cl)) for cl in client_list]
                if target_accounts:
                    resp = await orchestrator.execute_order_basket(
                        symbol=symbol,
                        total_qty=qty,
                        tx_type=side,
                        order_type="MARKET",
                        product="CNC",
                        accounts=target_accounts,
                        price=cmp_price,
                    )
                    execution_result = {
                        "status": "executed",
                        "basket_results": [r.__dict__ if hasattr(r, "__dict__") else r for r in resp]
                    }
            except Exception as err:
                logger.error(f"Error executing live basket order for AI signal {ticket_id}: {err}")
                execution_result = {
                    "status": "warning",
                    "message": f"Signal approved but live broker dispatch encountered notice: {str(err)}"
                }

        return {
            "status": "success",
            "message": f"AI Signal {ticket_id} for {sig['symbol']} approved!",
            "signal": updated_sig,
            "execution": execution_result
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error approving AI signal {ticket_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/signals/{ticket_id}/reject")
async def reject_signal(ticket_id: str):
    """Rejects / dismisses an AI signal ticket."""
    try:
        updated_sig = ai_engine.reject_signal(ticket_id)
        return {
            "status": "success",
            "message": f"AI Signal {ticket_id} for {updated_sig['symbol']} rejected.",
            "signal": updated_sig
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/history")
async def clear_ai_history():
    """Clears all AI signal decision audit history."""
    res = ai_engine.clear_history()
    return res
