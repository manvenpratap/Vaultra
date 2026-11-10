"""Statutory cost calculation engine under Indian SEBI, Exchange, and Government tax schedules."""
from __future__ import annotations
from typing import Dict, Any, List, Optional, Callable

def calculate_indian_statutory_costs(
    turnover: float, 
    side: str = "BUY", 
    product: str = "CNC",
    brokerage_fixed: float = 20.0
) -> Dict[str, float]:
    """
    Computes exact statutory fees under Indian SEBI & Exchange schedules:
    - Brokerage: ₹0 for CNC equity delivery (or brokerage_fixed cap if configured), min(₹20, 0.03%) for intraday/F&O
    - STT (Securities Transaction Tax): 0.1% on delivery (both sides), 0.025% on intraday (sell side), 0.0125% on futures (sell side)
    - Exchange Turnover Charge: 0.00297%
    - SEBI Turnover Fee: 0.0001% (₹10/crore)
    - Stamp Duty: 0.015% on BUY side only
    - GST: 18% on (Brokerage + Exchange Charge + SEBI Fee)
    """
    tx_type = side.upper()
    prod = product.upper()

    if prod == "CNC":
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = float(round(turnover * 0.001))
    elif prod == "MIS":
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = round(turnover * 0.00025, 2) if tx_type == "SELL" else 0.0
    else:
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = round(turnover * 0.000125, 2) if tx_type == "SELL" else 0.0

    exchange_txn = round(turnover * 0.0000297, 2)
    sebi_fee = round(turnover * 0.000001, 2)
    stamp_duty = round(turnover * 0.00015, 2) if tx_type == "BUY" else 0.0
    gst = round((brokerage + exchange_txn + sebi_fee) * 0.18, 2)
    total = round(brokerage + stt + exchange_txn + sebi_fee + stamp_duty + gst, 2)

    return {
        "brokerage": brokerage,
        "stt": stt,
        "exchange_txn": exchange_txn,
        "sebi": sebi_fee,
        "stamp_duty": stamp_duty,
        "gst": gst,
        "total": total,
    }

def compute_order_contract_note(
    orders: List[Dict[str, Any]], 
    fallback_price_func: Optional[Callable[[str], float]] = None
) -> List[Dict[str, Any]]:
    """Generates detailed virtual contract notes with itemized charges and breakeven point."""
    notes = []
    for o in orders:
        symbol = str(o.get("tradingsymbol") or o.get("symbol") or "STOCK").upper()
        product = str(o.get("product") or "CNC").upper()
        qty = float(o.get("quantity") or o.get("qty") or 1)
        price = float(o.get("price") or 0.0)
        if price <= 0 and fallback_price_func:
            price = fallback_price_func(symbol)
        tx_type = str(o.get("transaction_type") or "BUY").upper()
        turnover = price * qty

        # For zero-brokerage delivery presets in live trade note preview
        fixed_brokerage = 0.0 if product == "CNC" else 20.0
        costs = calculate_indian_statutory_costs(
            turnover=turnover,
            side=tx_type,
            product=product,
            brokerage_fixed=fixed_brokerage
        )

        total_charges = costs["total"]
        breakeven_pts = round(total_charges / qty, 2) if qty > 0 else 0.0

        notes.append({
            "tradingsymbol": symbol,
            "exchange": o.get("exchange", "NSE"),
            "transaction_type": tx_type,
            "quantity": qty,
            "price": price,
            "turnover": round(turnover, 2),
            "charges": {
                "brokerage": costs["brokerage"],
                "stt": costs["stt"],
                "exchange_turnover_charge": costs["exchange_txn"],
                "stamp_duty": costs["stamp_duty"],
                "sebi_turnover_charge": costs["sebi"],
                "gst": costs["gst"],
                "total": total_charges,
            },
            "breakeven_points": breakeven_pts,
        })
    return notes
