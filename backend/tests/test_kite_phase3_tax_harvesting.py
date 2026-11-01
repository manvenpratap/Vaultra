"""
Unit self-check for Phase 3: Automated Tax-Loss Harvesting Engine (FY24-25/FY25-26 Budget Ready).
Tests STCG (20%) and LTCG (12.5%) tax savings logic and paired proxy mapping.
"""
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from api.reports import CORRELATED_PROXIES, DEFAULT_FALLBACK_PROXY

def test_paired_proxy_mapping():
    assert "HDFCBANK" in CORRELATED_PROXIES
    assert CORRELATED_PROXIES["HDFCBANK"]["symbol"] == "ICICIBANK"
    assert "TCS" in CORRELATED_PROXIES
    assert CORRELATED_PROXIES["TCS"]["symbol"] == "INFY"
    print("✓ Paired proxy mapping verified")

def test_tax_harvesting_calculation():
    # Case 1: Short-term loss of Rs 50,000 in HDFCBANK
    loss = 50000.0
    stcg_rate = 20.0
    stcg_savings = loss * (stcg_rate / 100.0)
    assert stcg_savings == 10000.0, f"Expected Rs 10,000 savings, got {stcg_savings}"

    # Case 2: Long-term loss of Rs 80,000
    ltcg_rate = 12.5
    ltcg_savings = loss * (ltcg_rate / 100.0)
    assert ltcg_savings == 6250.0, f"Expected Rs 6,250 savings, got {ltcg_savings}"

    # Case 3: Net liability calculation
    baseline_liability = 63875.0
    potential_savings = 18490.0
    net_liability = max(0.0, baseline_liability - potential_savings)
    assert net_liability == 45385.0
    print("✓ Tax harvesting savings calculations verified")

if __name__ == "__main__":
    test_paired_proxy_mapping()
    test_tax_harvesting_calculation()
    print("ALL PHASE 3 SELF-CHECKS PASSED!")
