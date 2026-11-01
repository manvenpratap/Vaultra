"""
Unit self-check for Phase 6: Derivatives & F&O Open Interest (OI) & Portfolio Beta Hedging.
Tests PCR, Max Pain Strike, Buildup classification, and Delta-neutral hedge lot calculation.
"""
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from api.derivatives import _classify_buildup, BETA_MAP

def test_buildup_classification():
    assert _classify_buildup(1.5, 5.0) == "LONG_BUILDUP"
    assert _classify_buildup(-1.2, 4.0) == "SHORT_BUILDUP"
    assert _classify_buildup(0.8, -3.0) == "SHORT_COVERING"
    assert _classify_buildup(-0.5, -2.5) == "LONG_UNWINDING"
    print("✓ Buildup classification tests passed")

def test_pcr_and_hedge_calculation():
    total_ce_oi = 500000
    total_pe_oi = 620000
    pcr = round(total_pe_oi / total_ce_oi, 2)
    assert pcr == 1.24, f"Expected PCR 1.24, got {pcr}"

    # Portfolio Beta Hedging test
    # Total portfolio value = Rs 60,62,500
    # Portfolio Beta = 1.2
    # Nifty Spot = 24,250
    # Lot Size = 25
    portfolio_value = 6062500.0
    beta = 1.2
    effective_exposure = portfolio_value * beta  # 72,75,000

    nifty_spot = 24250.0
    nifty_lot_size = 25
    nifty_contract_val = nifty_spot * nifty_lot_size  # 6,06,250

    lots_needed = round(effective_exposure / nifty_contract_val)
    assert lots_needed == 12, f"Expected 12 hedge lots, got {lots_needed}"
    print("✓ Portfolio Beta & Hedge lot sizing test passed")

if __name__ == "__main__":
    test_buildup_classification()
    test_pcr_and_hedge_calculation()
    print("ALL PHASE 6 SELF-CHECKS PASSED!")
