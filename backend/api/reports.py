"""
api/reports.py — Zerodha Console backoffice report endpoints.

These APIs pull data from console.zerodha.com (NOT the public Kite v3 API):
  - Realized P&L (trade-wise, scrip-wise, tax-optimized)
  - Full tradebook (all segments, date range)
  - Account ledger (credits and debits)
  - Fund balance
  - Interest statement

Console session is established automatically during ZerodhaClient.authenticate()
if credentials are complete. Endpoints return 503 if Console is unavailable.
"""
from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/reports", tags=["Backoffice Reports"])


def _get_zerodha_broker(account_id: Optional[str] = None):
    """Get ZerodhaClient instance — first one found if account_id is None."""
    try:
        from orchestrator.portfolio_manager import PortfolioManager
        pm = PortfolioManager()
        if account_id:
            broker = pm.get_broker(account_id)
            if broker is None:
                raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
            return broker
        # Return first Zerodha broker
        for broker in pm.get_all_brokers():
            if broker.broker_name == "zerodha":
                return broker
        raise HTTPException(status_code=404, detail="No Zerodha account found")
    except (ImportError, AttributeError) as e:
        raise HTTPException(status_code=503, detail=f"PortfolioManager unavailable: {e}")


# ── P&L Reports ───────────────────────────────────────────────────────────────

@router.get("/pnl")
async def get_pnl_report(
    from_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:   str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:   Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """
    Retrieve realized P&L report from Zerodha Console.

    Returns trade-wise P&L for the specified date range and segment.
    Requires Console session (established during login with full credentials).
    """
    broker = _get_zerodha_broker(account_id)
    records = await broker.get_pnl_report(from_date=from_date, to_date=to_date, segment=segment)
    data = [
        {
            "tradingsymbol": r.tradingsymbol,
            "exchange":      r.exchange,
            "segment":       r.segment,
            "buy_qty":       r.buy_qty,
            "buy_value":     r.buy_value,
            "sell_qty":      r.sell_qty,
            "sell_value":    r.sell_value,
            "realized_pnl":  r.realized_pnl,
            "unrealized_pnl": r.unrealized_pnl,
            "broker":        r.broker,
            "account_id":    r.account_id,
        }
        for r in records
    ]
    total_pnl = sum(r.realized_pnl for r in records)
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
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """
    Retrieve P&L summary broken down by segment from Zerodha Console.
    """
    broker = _get_zerodha_broker(account_id)
    if not broker._console:
        raise HTTPException(status_code=503, detail="Console session not available")
    try:
        import asyncio
        raw = await asyncio.to_thread(broker._console.pnl_summary,
                                      from_date=from_date, to_date=to_date)
        return {"status": "success", "from_date": from_date, "to_date": to_date, "data": raw}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/pnl/tax")
async def get_tax_pnl(
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:    Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """
    Retrieve tax-optimized P&L (FIFO-based) for ITR filing from Zerodha Console.
    """
    broker = _get_zerodha_broker(account_id)
    if not broker._console:
        raise HTTPException(status_code=503, detail="Console session not available")
    try:
        import asyncio
        raw = await asyncio.to_thread(broker._console.tax_pnl,
                                      from_date=from_date, to_date=to_date, segment=segment)
        return {"status": "success", "data": raw}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Tradebook ─────────────────────────────────────────────────────────────────

@router.get("/tradebook")
async def get_tradebook(
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:    Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """
    Retrieve the full tradebook (all executed trades) from Zerodha Console.

    Unlike today's order trades via Kite API, this covers historical trades
    across any date range and all segments.
    """
    broker = _get_zerodha_broker(account_id)
    records = await broker.get_tradebook(from_date=from_date, to_date=to_date, segment=segment)
    data = [
        {
            "trade_id":      r.trade_id,
            "order_id":      r.order_id,
            "tradingsymbol": r.tradingsymbol,
            "exchange":      r.exchange,
            "segment":       r.segment,
            "tx_type":       r.tx_type,
            "quantity":      r.quantity,
            "price":         r.price,
            "trade_date":    r.trade_date,
            "product":       r.product,
            "broker":        r.broker,
            "account_id":    r.account_id,
        }
        for r in records
    ]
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
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """
    Retrieve account ledger entries (credits and debits) from Zerodha Console.
    """
    broker = _get_zerodha_broker(account_id)
    entries = await broker.get_ledger(from_date=from_date, to_date=to_date)
    return {
        "status":    "success",
        "from_date": from_date,
        "to_date":   to_date,
        "count":     len(entries),
        "data":      entries,
    }


# ── Funds ─────────────────────────────────────────────────────────────────────

@router.get("/fund-balance")
async def get_fund_balance(account_id: Optional[str] = Query(None)):
    """Retrieve current fund and cash balance from Zerodha Console."""
    broker = _get_zerodha_broker(account_id)
    if not broker._console:
        raise HTTPException(status_code=503, detail="Console session not available")
    try:
        import asyncio
        raw = await asyncio.to_thread(broker._console.fund_balance)
        return {"status": "success", "data": raw}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/interest-statement")
async def get_interest_statement(
    from_date:  str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:    str = Query(..., description="End date (YYYY-MM-DD)"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve interest charged/earned on margin funding from Zerodha Console."""
    broker = _get_zerodha_broker(account_id)
    if not broker._console:
        raise HTTPException(status_code=503, detail="Console session not available")
    try:
        import asyncio
        raw = await asyncio.to_thread(broker._console.interest_statement,
                                      from_date=from_date, to_date=to_date)
        return {"status": "success", "data": raw}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Mandate ───────────────────────────────────────────────────────────────────

@router.get("/mandate")
async def get_mandate(account_id: Optional[str] = Query(None)):
    """Retrieve NACH mandate details for SIP auto-debit from Zerodha Console."""
    broker = _get_zerodha_broker(account_id)
    if not broker._console:
        raise HTTPException(status_code=503, detail="Console session not available")
    try:
        import asyncio
        raw = await asyncio.to_thread(broker._console.mandate)
        return {"status": "success", "data": raw}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
