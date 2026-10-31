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
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    if not orchestrator:
        raise HTTPException(status_code=404, detail="No active orchestrator found")
    if account_id and account_id != 'ALL':
        broker = orchestrator.get_client(account_id)
        if broker is None:
            raise HTTPException(status_code=404, detail=f"Account {account_id} not found")
        return broker
    c = getattr(orchestrator, "clients", None)
    client_list = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
    for broker in client_list:
        if getattr(broker, 'broker_name', '').lower() == "zerodha" and getattr(broker, 'is_authenticated', False):
            return broker
    # Fallback to any active client
    if client_list:
        return client_list[0]
    raise HTTPException(status_code=404, detail="No active broker accounts found")


# ── P&L Reports ───────────────────────────────────────────────────────────────

@router.get("/pnl")
async def get_pnl_report(
    request: Request,
    from_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    to_date:   str = Query(..., description="End date (YYYY-MM-DD)"),
    segment:   Optional[str] = Query(None, description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
    include_unrealized: bool = Query(False, description="Include open positions with 0 realized P&L"),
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

    raw_data = [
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

    # Filter out rows with 0 buy/sell quantity and 0 realized P&L (unrealized open holdings) unless requested
    if not include_unrealized:
        data = [
            r for r in raw_data 
            if (r.get("buy_qty", 0) > 0 or r.get("sell_qty", 0) > 0 or abs(r.get("realized_pnl", 0.0)) > 0.001)
        ]
    else:
        data = raw_data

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
                timeout=15.0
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

    # Merge live executed trades from active brokers so recent trades after 31 Mar 2026 are included
    if hasattr(broker, 'get_trades'):
        try:
            live_trades = await asyncio.wait_for(broker.get_trades(), timeout=3.0)
            existing_trade_ids = set(r.get("trade_id") for r in data if r.get("trade_id"))
            for idx, t in enumerate(live_trades or []):
                t_id = getattr(t, 'trade_id', getattr(t, 'fill_id', f'TRD-LIVE-{idx}'))
                if t_id not in existing_trade_ids:
                    data.insert(0, {
                        "trade_id":      str(t_id),
                        "order_id":      getattr(t, 'order_id', ''),
                        "tradingsymbol": getattr(t, 'symbol', getattr(t, 'tradingsymbol', '')),
                        "exchange":      getattr(t, 'exchange', 'NSE'),
                        "segment":       "EQ",
                        "tx_type":       getattr(t, 'transaction_type', 'BUY'),
                        "quantity":      getattr(t, 'quantity', 0),
                        "price":         getattr(t, 'price', 0.0),
                        "trade_date":    getattr(t, 'timestamp', getattr(t, 'fill_timestamp', '')),
                        "product":       getattr(t, 'product', 'CNC'),
                        "broker":        getattr(t, 'broker', 'zerodha'),
                        "account_id":    getattr(t, 'account_id', ''),
                    })
        except Exception as err:
            logger.warning(f"Live trades merge error: {err}")

    # Fallback: construct trade records from holdings if tradebook is still empty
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
    segment:    Optional[str] = Query("EQ", description="EQ, FO, CD, COM, MF"),
    account_id: Optional[str] = Query(None),
):
    """Retrieve account ledger entries with multi-account support."""
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    seg = segment or "EQ"
    entries = []

    if account_id and account_id != 'ALL':
        broker = _get_zerodha_broker(request, account_id)
        try:
            if hasattr(broker, 'get_ledger'):
                entries = await asyncio.wait_for(
                    broker.get_ledger(from_date=from_date, to_date=to_date, segment=seg),
                    timeout=10.0
                )
        except Exception as e:
            logger.warning(f"Error/Timeout fetching ledger for {account_id}: {e}")
    else:
        # Consolidated view across all authenticated family vaults
        clients = []
        if orchestrator:
            c = getattr(orchestrator, "clients", [])
            client_list = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
            clients = [b for b in client_list if getattr(b, 'is_authenticated', False)]
        
        if not clients and orchestrator:
            # Fallback
            clients = [c for c in getattr(orchestrator, "clients", [])]

        tasks = []
        for broker in clients:
            if hasattr(broker, 'get_ledger'):
                tasks.append(broker.get_ledger(from_date=from_date, to_date=to_date, segment=seg))
        
        if tasks:
            results = await asyncio.gather(*tasks, return_exceptions=True)
            for res in results:
                if isinstance(res, list):
                    entries.extend(res)
                elif isinstance(res, Exception):
                    logger.warning(f"Ledger task error: {res}")

    # Sort entries descending by date
    entries.sort(key=lambda x: str(x.get("date") or x.get("posting_date") or ""), reverse=True)

    total_debit = sum(float(e.get("debit") or 0.0) for e in entries)
    total_credit = sum(float(e.get("credit") or 0.0) for e in entries)
    net_closing = entries[0].get("balance") if entries else 0.0

    return {
        "status":        "success",
        "from_date":     from_date,
        "to_date":       to_date,
        "segment":       seg,
        "count":         len(entries),
        "total_debit":   total_debit,
        "total_credit":  total_credit,
        "net_closing":   net_closing,
        "data":          entries,
    }


# ── Funds ─────────────────────────────────────────────────────────────────────

@router.get("/fund-balance")
async def get_fund_balance(request: Request, account_id: Optional[str] = Query(None)):
    """Retrieve current fund and cash balance across connected family accounts."""
    orchestrator = getattr(request.app.state, 'orchestrator', None)
    margins = []
    if orchestrator:
        c = getattr(orchestrator, "clients", None)
        client_list = list(c.values()) if isinstance(c, dict) else (c if isinstance(c, list) else [])
        clients = [b for b in client_list if getattr(b, 'is_authenticated', False)]
        if account_id and account_id != 'ALL':
            clients = [b for b in clients if getattr(b, 'account_id', '') == account_id]
        
        for c in clients:
            try:
                m = await c.get_margins()
                if hasattr(m, '__dict__'):
                    margins.append(m.__dict__)
                elif isinstance(m, dict):
                    margins.append(m)
            except Exception as e:
                logger.warning(f"Error fetching margins for {getattr(c, 'account_id', 'unknown')}: {e}")

    try:
        broker = _get_zerodha_broker(request, account_id)
        if getattr(broker, '_console', None):
            raw = await asyncio.to_thread(broker._console.fund_balance)
            if raw and isinstance(raw, dict) and len(raw) > 0:
                return {"status": "success", "data": raw, "margins": margins}
    except Exception as e:
        logger.debug(f"Console fund balance fallback info: {e}")

    total_cash = sum((m.get("available_cash") or m.get("availableCash") or 0.0) for m in margins)
    total_used = sum((m.get("used_margin") or m.get("usedMargin") or 0.0) for m in margins)
    total_collateral = sum((m.get("total_collateral") or m.get("totalCollateral") or 0.0) for m in margins)

    return {
        "status": "success",
        "margins": margins,
        "data": {
            "available_cash": total_cash,
            "used_margin": total_used,
            "total_collateral": total_collateral,
        }
    }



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
