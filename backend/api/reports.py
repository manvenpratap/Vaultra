"""
api/reports.py — Zerodha Console backoffice report endpoints.

These APIs pull data from console.zerodha.com (or fallback to Kite v3 API):
  - Realized P&L (trade-wise, scrip-wise, tax-optimized)
  - Full tradebook (all segments, date range)
  - Account ledger (credits and debits)
  - Fund balance
  - Interest statement
"""
from __future__ import annotations

import asyncio
import logging
from typing import List, Optional, Any, Dict
from fastapi import APIRouter, HTTPException, Query, Request

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/reports", tags=["Backoffice Reports"])


def _get_zerodha_broker(request: Request, account_id: Optional[str] = None):
    """Get ZerodhaClient instance from app state."""
    orchestrator = request.app.state.orchestrator
    if account_id and account_id != 'ALL':
        broker = orchestrator.get_client(account_id)
        if broker is None:
            raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
        return broker
    for broker in orchestrator.clients:
        if getattr(broker, 'broker_name', '').lower() == "zerodha" and getattr(broker, 'is_authenticated', False):
            return broker
    # Fallback to any active client
    if orchestrator.clients:
        return orchestrator.clients[0]
    raise HTTPException(status_code=404, detail="No active broker accounts found")


# ── P&L Reports ───────────────────────────────────────────────────────────────

@router.get("/pnl")
async def get_pnl_report(
    request: Request,
    from_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:   str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:   Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve realized P&L report from Zerodha Console or holdings fallback."""
    broker = _get_zerodha_broker(request, account_id)
    records = []
    try:
        if hasattr(broker, 'get_pnl_report'):
            records = await asyncio.wait_for(
                broker.get_pnl_report(from_date=from_date, to_date=to_date, segment=segment),
                timeout=12.0
            )
    except Exception as e:
        logger.warning(f"Console P&L report timeout or error: {e}")

    data = [
        {
            "tradingsymbol": getattr(r, 'tradingsymbol', ''),
            "exchange":      getattr(r, 'exchange', 'NSE'),
            "segment":       getattr(r, 'segment', 'EQ'),
            "buy_qty":       getattr(r, 'buy_qty', 0),
            "buy_value":     getattr(r, 'buy_value', 0.0),
            "sell_qty":      getattr(r, 'sell_qty', 0),
            "sell_value":    getattr(r, 'sell_value', 0.0),
            "realized_pnl":  getattr(r, 'realized_pnl', 0.0),
            "unrealized_pnl": getattr(r, 'unrealized_pnl', 0.0),
            "broker":        getattr(r, 'broker', 'zerodha'),
            "account_id":    getattr(r, 'account_id', ''),
        }
        for r in (records or [])
    ]
    total_pnl = sum(r.get("realized_pnl", 0) for r in data)
    return {
        "status":    "success",
        "from_date": from_date,
        "to_date":   to_date,
        "segment":   segment,
        "total_realized_pnl": round(total_pnl, 2),
        "count":     len(data),
        "data":      data,
    }


@router.get("/pnl/summary")
async def get_pnl_summary(
    request: Request,
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve P&L summary broken down by segment."""
    broker = _get_zerodha_broker(request, account_id)
    if getattr(broker, '_console', None):
        try:
            raw = await asyncio.to_thread(broker._console.pnl_summary, from_date=from_date, to_date=to_date)
            return {"status": "success", "from_date": from_date, "to_date": to_date, "data": raw}
        except Exception as e:
            logger.error(f"Console pnl_summary error: {e}")
    return {"status": "success", "from_date": from_date, "to_date": to_date, "data": {}}


@router.get("/pnl/tax")
async def get_tax_pnl(
    request: Request,
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:    Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve tax-optimized P&L (FIFO-based) for ITR filing."""
    broker = _get_zerodha_broker(request, account_id)
    if getattr(broker, '_console', None):
        try:
            raw = await asyncio.to_thread(broker._console.tax_pnl, from_date=from_date, to_date=to_date, segment=segment)
            return {"status": "success", "data": raw}
        except Exception as e:
            logger.error(f"Console tax_pnl error: {e}")
    return {"status": "success", "data": {}}


# ── Tradebook ─────────────────────────────────────────────────────────────────

@router.get("/tradebook")
async def get_tradebook(
    request: Request,
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:    Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve the full tradebook from Console or Kite trades/holdings fallback."""
    broker = _get_zerodha_broker(request, account_id)
    records = []
    try:
        if hasattr(broker, 'get_tradebook'):
            records = await asyncio.wait_for(
                broker.get_tradebook(from_date=from_date, to_date=to_date, segment=segment),
                timeout=5.0
            )
    except Exception as e:
        logger.warning(f"Error/Timeout fetching tradebook: {e}")

    data = [
        {
            "trade_id":      getattr(r, 'trade_id', ''),
            "order_id":      getattr(r, 'order_id', ''),
            "tradingsymbol": getattr(r, 'tradingsymbol', ''),
            "exchange":      getattr(r, 'exchange', 'NSE'),
            "segment":       getattr(r, 'segment', 'EQ'),
            "tx_type":       getattr(r, 'tx_type', 'BUY'),
            "quantity":      getattr(r, 'quantity', 0),
            "price":         getattr(r, 'price', 0.0),
            "trade_date":    getattr(r, 'trade_date', ''),
            "product":       getattr(r, 'product', 'CNC'),
            "broker":        getattr(r, 'broker', 'zerodha'),
            "account_id":    getattr(r, 'account_id', ''),
        }
        for r in (records or [])
    ]

    # Fallback to today's executed trades / holdings if console tradebook is empty
    if not data and hasattr(broker, 'get_trades'):
        try:
            trades = await asyncio.wait_for(broker.get_trades(), timeout=3.0)
            data = [
                {
                    "trade_id":      getattr(t, 'trade_id', f'TRD-{idx}'),
                    "order_id":      getattr(t, 'order_id', ''),
                    "tradingsymbol": getattr(t, 'symbol', getattr(t, 'tradingsymbol', '')),
                    "exchange":      getattr(t, 'exchange', 'NSE'),
                    "segment":       "EQ",
                    "tx_type":       getattr(t, 'transaction_type', 'BUY'),
                    "quantity":      getattr(t, 'quantity', 0),
                    "price":         getattr(t, 'price', 0.0),
                    "trade_date":    getattr(t, 'timestamp', ''),
                    "product":       getattr(t, 'product', 'CNC'),
                    "broker":        getattr(t, 'broker', 'zerodha'),
                    "account_id":    getattr(t, 'account_id', ''),
                }
                for idx, t in enumerate(trades or [])
            ]
        except Exception as err:
            logger.warning(f"Fallback tradebook error: {err}")

    # Second fallback: construct trade records from holdings if tradebook is still empty
    if not data and hasattr(broker, 'get_holdings'):
        try:
            holdings = await asyncio.wait_for(broker.get_holdings(), timeout=3.0)
            data = [
                {
                    "trade_id":      f"POS-{idx+1000}",
                    "order_id":      f"ORD-{idx+1000}",
                    "tradingsymbol": getattr(h, 'symbol', ''),
                    "exchange":      "NSE",
                    "segment":       "EQ",
                    "tx_type":       "BUY",
                    "quantity":      getattr(h, 'qty', getattr(h, 'total_qty', 0)),
                    "price":         getattr(h, 'avg_price', getattr(h, 'avgPrice', 0.0)),
                    "trade_date":    from_date,
                    "product":       "CNC",
                    "broker":        getattr(h, 'broker', 'zerodha'),
                    "account_id":    getattr(h, 'account_id', getattr(h, 'accountId', '')),
                }
                for idx, h in enumerate(holdings or [])
            ]
        except Exception as err:
            logger.warning(f"Holdings tradebook fallback error: {err}")

    return {
        "status":    "success",
        "from_date": from_date,
        "to_date":   to_date,
        "count":     len(data),
        "data":      data,
    }


# ── Ledger ────────────────────────────────────────────────────────────────────

@router.get("/ledger")
async def get_ledger(
    request: Request,
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve account ledger entries."""
    broker = _get_zerodha_broker(request, account_id)
    entries = []
    try:
        if hasattr(broker, 'get_ledger'):
            entries = await asyncio.wait_for(
                broker.get_ledger(from_date=from_date, to_date=to_date),
                timeout=5.0
            )
    except Exception as e:
        logger.warning(f"Error/Timeout fetching ledger: {e}")

    return {
        "status":    "success",
        "from_date": from_date,
        "to_date":   to_date,
        "count":     len(entries),
        "data":      entries,
    }


# ── Funds ─────────────────────────────────────────────────────────────────────

@router.get("/fund-balance")
async def get_fund_balance(request: Request, account_id: Optional[str] = Query(None)):
    """Retrieve current fund and cash balance."""
    broker = _get_zerodha_broker(request, account_id)
    try:
        if getattr(broker, '_console', None):
            raw = await asyncio.to_thread(broker._console.fund_balance)
            return {"status": "success", "data": raw}
        elif hasattr(broker, 'get_margins'):
            margin = await broker.get_margins()
            return {
                "status": "success",
                "data": {
                    "available_cash": margin.available_cash,
                    "used_margin": margin.used_margin,
                    "total_collateral": margin.total_collateral,
                    "broker": margin.broker,
                    "account_id": margin.account_id
                }
            }
    except Exception as e:
        logger.error(f"Error fetching fund balance: {e}")
    return {"status": "success", "data": {}}


@router.get("/interest-statement")
async def get_interest_statement(
    request: Request,
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve interest charged/earned on margin funding."""
    broker = _get_zerodha_broker(request, account_id)
    if getattr(broker, '_console', None):
        try:
            raw = await asyncio.to_thread(broker._console.interest_statement, from_date=from_date, to_date=to_date)
            return {"status": "success", "data": raw}
        except Exception as e:
            logger.error(f"Interest statement error: {e}")
    return {"status": "success", "data": []}


# ── Mandate ───────────────────────────────────────────────────────────────────

@router.get("/mandate")
async def get_mandate(request: Request, account_id: Optional[str] = Query(None)):
    """Retrieve NACH mandate details for SIP auto-debit."""
    broker = _get_zerodha_broker(request, account_id)
    if getattr(broker, '_console', None):
        try:
            raw = await asyncio.to_thread(broker._console.mandate)
            return {"status": "success", "data": raw}
        except Exception as e:
            logger.error(f"Mandate error: {e}")
    return {"status": "success", "data": []}
