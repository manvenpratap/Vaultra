"""Dalal Street statutory cost calculation engine under 2026 SEBI, Exchange, and Government tax schedules.
Covers April 2026 STT schedules (Futures 0.02% sell, Options 0.1% sell premium), 5-broker comparison,
and exact tick breakeven point calculation.
"""
from __future__ import annotations
from typing import Dict, Any, List, Optional, Callable
from dataclasses import dataclass

# ── 2026 Statutory Rate Constants ──────────────────────────────────────────
# STT Rates (Post-Union Budget 2024 / 2026 Schedules)
STT_DELIVERY_BUY = 0.001       # 0.1% on delivery buy turnover
STT_DELIVERY_SELL = 0.001      # 0.1% on delivery sell turnover
STT_INTRADAY_SELL = 0.00025    # 0.025% on intraday sell turnover
STT_FUTURES_SELL = 0.0002      # 0.02% on futures sell turnover (increased from 0.0125%)
STT_OPTIONS_SELL = 0.001       # 0.1% on options sell premium (increased from 0.0625%)

# Stamp Duty (Buy Side Only)
STAMP_DELIVERY = 0.00015       # 0.015% (₹1500 per crore)
STAMP_INTRADAY = 0.00003       # 0.003% (₹300 per crore)
STAMP_FUTURES = 0.00002        # 0.002% (₹200 per crore)
STAMP_OPTIONS = 0.00003        # 0.003% (₹300 per crore on premium)

# Exchange Turnover Charges (NSE)
EXCHANGE_CASH = 0.0000297      # 0.00297%
EXCHANGE_FUTURES = 0.0000173   # 0.00173%
EXCHANGE_OPTIONS = 0.0003503   # 0.03503% on premium

# SEBI Turnover Fee
SEBI_TURNOVER_FEE = 0.000001   # ₹10 per crore (0.0001%)

# GST
GST_RATE = 0.18                # 18% on (Brokerage + Exchange txn + SEBI fee)

# Broker Schedule Specifications (2026)
BROKER_SCHEDULES: Dict[str, Dict[str, Any]] = {
    "zerodha": {
        "name": "Zerodha",
        "delivery_brokerage": 0.0,
        "delivery_pct": 0.0,
        "intraday_brokerage": 20.0,
        "intraday_pct": 0.0003,      # 0.03% or ₹20 whichever lower
        "futures_brokerage": 20.0,
        "futures_pct": 0.0003,
        "options_brokerage": 20.0,
        "dp_charges": 13.50,         # ₹13.50 + 18% GST per scrip per day on sell
    },
    "groww": {
        "name": "Groww",
        "delivery_brokerage": 20.0,
        "delivery_pct": 0.0005,      # 0.05% or ₹20 whichever lower
        "intraday_brokerage": 20.0,
        "intraday_pct": 0.0005,
        "futures_brokerage": 20.0,
        "futures_pct": 0.0,
        "options_brokerage": 20.0,
        "dp_charges": 13.50,
    },
    "angelone": {
        "name": "Angel One",
        "delivery_brokerage": 0.0,
        "delivery_pct": 0.0,
        "intraday_brokerage": 20.0,
        "intraday_pct": 0.0025,      # 0.25% or ₹20 whichever lower
        "futures_brokerage": 20.0,
        "futures_pct": 0.0,
        "options_brokerage": 20.0,
        "dp_charges": 20.00,
    },
    "upstox": {
        "name": "Upstox",
        "delivery_brokerage": 20.0,
        "delivery_pct": 0.025,       # 2.5% or ₹20 whichever lower
        "intraday_brokerage": 20.0,
        "intraday_pct": 0.0005,      # 0.05% or ₹20 whichever lower
        "futures_brokerage": 20.0,
        "futures_pct": 0.0,
        "options_brokerage": 20.0,
        "dp_charges": 18.50,
    },
    "dhan": {
        "name": "Dhan",
        "delivery_brokerage": 0.0,
        "delivery_pct": 0.0,
        "intraday_brokerage": 20.0,
        "intraday_pct": 0.0003,      # 0.03% or ₹20 whichever lower
        "futures_brokerage": 20.0,
        "futures_pct": 0.0,
        "options_brokerage": 20.0,
        "dp_charges": 12.50,
    }
}


class DalalStreetChargesEngine:
    """Computes exact roundtrip statutory fees and breakeven across Indian brokers."""

    @staticmethod
    def calculate_roundtrip(
        segment: str,
        buy_price: float,
        sell_price: float,
        qty: int,
        broker_id: str = "zerodha"
    ) -> Dict[str, Any]:
        """
        Calculates complete buy + sell roundtrip charges, taxes, breakeven, and net P&L.
        segment: 'delivery' | 'intraday' | 'futures' | 'options'
        """
        seg = segment.lower()
        broker = BROKER_SCHEDULES.get(broker_id.lower(), BROKER_SCHEDULES["zerodha"])
        
        buy_turnover = round(buy_price * qty, 2)
        sell_turnover = round(sell_price * qty, 2)
        total_turnover = round(buy_turnover + sell_turnover, 2)
        gross_pnl = round(sell_turnover - buy_turnover, 2)

        # 1. Brokerage
        if seg == "delivery":
            if broker["delivery_pct"] > 0:
                buy_brok = min(broker["delivery_brokerage"], round(buy_turnover * broker["delivery_pct"], 2))
                sell_brok = min(broker["delivery_brokerage"], round(sell_turnover * broker["delivery_pct"], 2))
            else:
                buy_brok = broker["delivery_brokerage"]
                sell_brok = broker["delivery_brokerage"]
        elif seg == "intraday":
            buy_brok = min(broker["intraday_brokerage"], round(buy_turnover * broker["intraday_pct"], 2))
            sell_brok = min(broker["intraday_brokerage"], round(sell_turnover * broker["intraday_pct"], 2))
        elif seg == "futures":
            if broker["futures_pct"] > 0:
                buy_brok = min(broker["futures_brokerage"], round(buy_turnover * broker["futures_pct"], 2))
                sell_brok = min(broker["futures_brokerage"], round(sell_turnover * broker["futures_pct"], 2))
            else:
                buy_brok = broker["futures_brokerage"]
                sell_brok = broker["futures_brokerage"]
        elif seg == "options":
            buy_brok = broker["options_brokerage"]
            sell_brok = broker["options_brokerage"]
        else:
            buy_brok = 20.0
            sell_brok = 20.0

        brokerage = round(buy_brok + sell_brok, 2)

        # 2. STT (Securities Transaction Tax) - April 2026 rules
        if seg == "delivery":
            stt = float(round(buy_turnover * STT_DELIVERY_BUY) + round(sell_turnover * STT_DELIVERY_SELL))
        elif seg == "intraday":
            stt = float(round(sell_turnover * STT_INTRADAY_SELL))
        elif seg == "futures":
            stt = float(round(sell_turnover * STT_FUTURES_SELL))
        elif seg == "options":
            stt = float(round(sell_turnover * STT_OPTIONS_SELL))
        else:
            stt = 0.0

        # 3. Exchange Turnover Charges
        if seg in ("delivery", "intraday"):
            exchange_charges = round(total_turnover * EXCHANGE_CASH, 2)
        elif seg == "futures":
            exchange_charges = round(total_turnover * EXCHANGE_FUTURES, 2)
        elif seg == "options":
            exchange_charges = round(total_turnover * EXCHANGE_OPTIONS, 2)
        else:
            exchange_charges = round(total_turnover * EXCHANGE_CASH, 2)

        # 4. Stamp Duty (Buy Side Only)
        if seg == "delivery":
            stamp_duty = round(buy_turnover * STAMP_DELIVERY, 2)
        elif seg == "intraday":
            stamp_duty = round(buy_turnover * STAMP_INTRADAY, 2)
        elif seg == "futures":
            stamp_duty = round(buy_turnover * STAMP_FUTURES, 2)
        elif seg == "options":
            stamp_duty = round(buy_turnover * STAMP_OPTIONS, 2)
        else:
            stamp_duty = 0.0

        # 5. SEBI Turnover Fee (₹10/crore)
        sebi_charges = round(total_turnover * SEBI_TURNOVER_FEE, 2)

        # 6. DP Charges (Delivery Sell Only) + 18% GST on DP
        if seg == "delivery" and sell_turnover > 0:
            raw_dp = broker["dp_charges"]
            dp_gst = round(raw_dp * GST_RATE, 2)
            total_dp = round(raw_dp + dp_gst, 2)
        else:
            raw_dp = 0.0
            total_dp = 0.0

        # 7. GST on Financial Services (18% on Brokerage + Exchange charges + SEBI charges)
        gst = round((brokerage + exchange_charges + sebi_charges) * GST_RATE, 2)

        # 8. Total Statutory Charges
        total_charges = round(brokerage + stt + exchange_charges + stamp_duty + sebi_charges + gst + total_dp, 2)
        breakeven_points = round(total_charges / qty, 2) if qty > 0 else 0.0
        net_pnl = round(gross_pnl - total_charges, 2)

        return {
            "broker_id": broker_id,
            "broker_name": broker["name"],
            "segment": seg,
            "qty": qty,
            "buy_price": buy_price,
            "sell_price": sell_price,
            "buy_turnover": buy_turnover,
            "sell_turnover": sell_turnover,
            "total_turnover": total_turnover,
            "gross_pnl": gross_pnl,
            "brokerage": brokerage,
            "stt": stt,
            "exchange_charges": exchange_charges,
            "stamp_duty": stamp_duty,
            "sebi_charges": sebi_charges,
            "dp_charges": total_dp,
            "gst": gst,
            "total_charges": total_charges,
            "breakeven_points": breakeven_points,
            "net_pnl": net_pnl,
        }

    @classmethod
    def compare_all_brokers(
        cls,
        segment: str,
        buy_price: float,
        sell_price: float,
        qty: int
    ) -> Dict[str, Any]:
        """Calculates fee comparison across all 5 registered Indian discount brokers."""
        comparison: Dict[str, Any] = {}
        for b_id in BROKER_SCHEDULES:
            res = cls.calculate_roundtrip(segment, buy_price, sell_price, qty, b_id)
            comparison[b_id] = res

        # Determine cheapest broker (lowest total charges)
        cheapest = min(comparison.keys(), key=lambda k: comparison[k]["total_charges"])
        highest_pnl = max(comparison.keys(), key=lambda k: comparison[k]["net_pnl"])

        return {
            "segment": segment.lower(),
            "buy_price": buy_price,
            "sell_price": sell_price,
            "qty": qty,
            "brokers": comparison,
            "cheapest_broker": cheapest,
            "cheapest_broker_name": BROKER_SCHEDULES[cheapest]["name"],
            "highest_net_pnl_broker": highest_pnl,
            "savings_vs_most_expensive": round(
                max(c["total_charges"] for c in comparison.values()) -
                min(c["total_charges"] for c in comparison.values()), 
                2
            )
        }


def calculate_indian_statutory_costs(
    turnover: float, 
    side: str = "BUY", 
    product: str = "CNC",
    brokerage_fixed: float = 20.0
) -> Dict[str, float]:
    """Legacy backward-compatible cost calculation function using 2026 rate schedules."""
    tx_type = side.upper()
    prod = product.upper()

    if prod == "CNC":
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = float(round(turnover * STT_DELIVERY_BUY)) if tx_type == "BUY" else float(round(turnover * STT_DELIVERY_SELL))
        stamp_duty = round(turnover * STAMP_DELIVERY, 2) if tx_type == "BUY" else 0.0
    elif prod == "MIS":
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = round(turnover * STT_INTRADAY_SELL, 2) if tx_type == "SELL" else 0.0
        stamp_duty = round(turnover * STAMP_INTRADAY, 2) if tx_type == "BUY" else 0.0
    else:
        brokerage = min(brokerage_fixed, round(turnover * 0.0003, 2)) if brokerage_fixed > 0 else 0.0
        stt = round(turnover * STT_FUTURES_SELL, 2) if tx_type == "SELL" else 0.0
        stamp_duty = round(turnover * STAMP_FUTURES, 2) if tx_type == "BUY" else 0.0

    exchange_txn = round(turnover * EXCHANGE_CASH, 2)
    sebi_fee = round(turnover * SEBI_TURNOVER_FEE, 2)
    gst = round((brokerage + exchange_txn + sebi_fee) * GST_RATE, 2)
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
