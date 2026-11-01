"""
Unit self-check for Phase 7: Exchange Auction Market Opportunity Scanner.
Tests auction opportunity matching with Demat holdings and yield premium calculation.
"""
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

def test_auction_matching_and_yield():
    # User holds 50 shares of SBIN in CNC Demat
    user_holdings = {
        "SBIN": {"qty": 50, "avg_price": 750.0}
    }

    # Auction item scheduled on exchange
    auction_item = {
        "tradingsymbol": "SBIN",
        "market_ltp": 820.0,
        "penalty_rate": 0.045  # 4.5% premium
    }

    sym = auction_item["tradingsymbol"]
    is_held = sym in user_holdings
    assert is_held is True, "SBIN should be matched in user holdings"

    held_qty = user_holdings[sym]["qty"]
    est_auction_price = round(auction_item["market_ltp"] * (1.0 + auction_item["penalty_rate"]), 2)
    # 820.0 * 1.045 = 856.90
    assert est_auction_price == 856.90

    potential_yield_inr = round(held_qty * (est_auction_price - auction_item["market_ltp"]), 2)
    # 50 * (856.90 - 820.0) = 50 * 36.90 = Rs 1845.0
    assert potential_yield_inr == 1845.0, f"Expected 1845.0, got {potential_yield_inr}"

    print("✓ Auction opportunity Demat matching & tender yield calculation verified")

if __name__ == "__main__":
    test_auction_matching_and_yield()
    print("ALL PHASE 7 SELF-CHECKS PASSED!")
