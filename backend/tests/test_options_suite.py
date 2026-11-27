"""
backend/tests/test_options_suite.py - Unit and integration tests for Institutional Options & Derivatives Suite.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from api.derivatives import (
    get_oi_analysis,
    get_option_clock,
    get_option_apex,
    get_futures_carry_screener,
    _classify_buildup
)


def test_buildup_classification():
    assert _classify_buildup(1.5, 3.0) == "LONG_BUILDUP"
    assert _classify_buildup(-1.5, 3.0) == "SHORT_BUILDUP"
    assert _classify_buildup(1.5, -3.0) == "SHORT_COVERING"
    assert _classify_buildup(-1.5, -3.0) == "LONG_UNWINDING"
    print("PASS: test_buildup_classification")


def test_oi_analysis():
    res = asyncio.run(get_oi_analysis(underlying="NIFTY", expiry=None))
    assert res["status"] == "success"
    assert res["underlying"] == "NIFTY"
    assert res["spot_price"] > 0
    assert res["max_pain_strike"] > 0
    assert res["pcr"] > 0
    assert len(res["chain"]) > 0
    # Verify Max Pain calculation consistency
    assert res["max_pain_strike"] in [c["strike"] for c in res["chain"]]
    print("PASS: test_oi_analysis")


def test_option_clock():
    res = asyncio.run(get_option_clock(underlying="NIFTY", target_date="2026-11-08"))
    assert res["status"] == "success"
    assert res["underlying"] == "NIFTY"
    assert len(res["windows"]) == 5
    for w in res["windows"]:
        assert "window_id" in w
        assert "call_delta_oi" in w
        assert "put_delta_oi" in w
        assert "sentiment" in w
        assert "turnover_cr" in w

    # Verify equity ticker resolution
    res_stock = asyncio.run(get_option_clock(underlying="RELIANCE"))
    assert res_stock["status"] == "success"
    assert len(res_stock["windows"]) == 5
    print("PASS: test_option_clock")


def test_option_apex():
    res = asyncio.run(get_option_apex(underlying="NIFTY", strike=24250.0))
    assert res["status"] == "success"
    assert res["underlying"] == "NIFTY"
    assert res["analyzed_strike"] == 24250.0
    assert res["total_bars"] == 25
    assert len(res["bars"]) == 25
    first_bar = res["bars"][0]
    assert "ce" in first_bar and "pe" in first_bar
    assert first_bar["ce"]["buildup"] in ["LONG_BUILDUP", "SHORT_BUILDUP", "SHORT_COVERING", "LONG_UNWINDING"]

    # Verify equity apex breakdown
    res_stock = asyncio.run(get_option_apex(underlying="RELIANCE"))
    assert res_stock["status"] == "success"
    assert res_stock["total_bars"] == 25
    assert res_stock["spot_price"] > 0
    assert res_stock["atm_strike"] > 0
    print("PASS: test_option_apex")


def test_futures_carry():
    from types import SimpleNamespace
    from typing import Any, cast
    from fastapi import Request
    req = cast(Request, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace())))
    res: Any = asyncio.run(get_futures_carry_screener(req))
    assert res["status"] in ("success", "unavailable")
    assert res["days_to_expiry"] > 0
    if res["status"] == "success":
        assert res["total_contracts"] > 0
        contracts = res["contracts"]
        assert any(c["symbol"] == "NIFTY" for c in contracts)
    print("PASS: test_futures_carry")


def main():
    print("Running Institutional Options Suite Tests...")
    test_buildup_classification()
    test_oi_analysis()
    test_option_clock()
    test_option_apex()
    test_futures_carry()
    print("All Institutional Options Suite tests passed successfully.")


if __name__ == "__main__":
    main()
