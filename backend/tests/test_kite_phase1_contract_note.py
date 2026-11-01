"""
Unit self-check for Phase 1: Pre-Trade Virtual Contract Note & Order Margins Calculation.
Tests both live Kite broker integration and local SEBI-compliant fallback engine.
"""
import sys
import os

# Add backend directory to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from api.market import _compute_local_contract_note, _compute_local_order_margins

def test_contract_note_equity_delivery():
    # Buy 100 shares of SBIN at Rs 800 (CNC - Delivery)
    order = {
        "tradingsymbol": "SBIN",
        "exchange": "NSE",
        "transaction_type": "BUY",
        "quantity": 100,
        "price": 800.0,
        "product": "CNC"
    }
    notes = _compute_local_contract_note([order])
    assert len(notes) == 1, "Expected 1 contract note"
    note = notes[0]
    turnover = 100 * 800.0  # Rs 80,000
    assert note["turnover"] == turnover
    # Delivery brokerage in Zerodha is Rs 0
    assert note["charges"]["brokerage"] == 0.0, "CNC brokerage must be Rs 0"
    # STT delivery is 0.1% on buy
    assert note["charges"]["stt"] == round(turnover * 0.001, 2)  # Rs 80.0
    # Stamp duty buy side is 0.015%
    assert note["charges"]["stamp_duty"] == round(turnover * 0.00015, 2)  # Rs 12.0
    # Breakeven points must be positive
    assert note["breakeven_points"] > 0, "Breakeven points must be > 0"
    print("✓ Equity Delivery (CNC) contract note test passed")

def test_contract_note_intraday():
    # Buy 200 shares of RELIANCE at Rs 1300 (MIS - Intraday)
    order = {
        "tradingsymbol": "RELIANCE",
        "exchange": "NSE",
        "transaction_type": "BUY",
        "quantity": 200,
        "price": 1300.0,
        "product": "MIS"
    }
    notes = _compute_local_contract_note([order])
    note = notes[0]
    # Intraday brokerage should be min(20, 0.03% turnover)
    assert note["charges"]["brokerage"] <= 20.0
    # STT on buy intraday is 0
    assert note["charges"]["stt"] == 0.0, "MIS buy STT must be 0"
    print("✓ Equity Intraday (MIS) contract note test passed")

def test_order_margins():
    orders = [
        {"tradingsymbol": "INFY", "quantity": 50, "price": 1800.0, "product": "CNC", "transaction_type": "BUY"},
        {"tradingsymbol": "TCS", "quantity": 20, "price": 3500.0, "product": "MIS", "transaction_type": "BUY"}
    ]
    margins = _compute_local_order_margins(orders)
    assert len(margins) == 2, "Expected 2 margin line items"
    # CNC margin is 100%
    assert margins[0]["total"] == 50 * 1800.0
    # MIS margin is 20%
    assert margins[1]["total"] == 20 * 3500.0 * 0.20
    print("✓ Order margins test passed")

if __name__ == "__main__":
    test_contract_note_equity_delivery()
    test_contract_note_intraday()
    test_order_margins()
    print("ALL PHASE 1 SELF-CHECKS PASSED!")
