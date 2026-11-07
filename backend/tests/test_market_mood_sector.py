"""
backend/tests/test_market_mood_sector.py — Unit and integration tests for Sector Scope, Market Mood & Delivery Accumulation.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from api.market import (
    get_sector_scope, 
    get_market_mood, 
    get_delivery_accumulation,
    get_fii_dii_flow,
    get_rsi_confluence_matrix
)


def test_sector_scope():
    res = asyncio.run(get_sector_scope())
    assert res["status"] == "success"
    assert len(res["sectors"]) >= 10
    assert "leading_sector" in res
    assert "lagging_sector" in res
    assert len(res["r_factor_leaders"]) > 0
    top_leader = res["r_factor_leaders"][0]
    assert "r_factor" in top_leader
    assert "flow_verdict" in top_leader
    print("PASS: test_sector_scope")


def test_market_mood():
    res = asyncio.run(get_market_mood())
    assert res["status"] == "success"
    assert 0 <= res["market_mood_score"] <= 100
    assert res["sentiment"] in ["EXTREME_GREED", "GREED", "NEUTRAL", "FEAR", "EXTREME_FEAR"]
    assert "breadth" in res
    breadth = res["breadth"]
    assert breadth["advances"] > 0
    assert breadth["declines"] > 0
    assert breadth["advance_decline_ratio"] > 0
    assert len(res["indices"]) >= 4
    print("PASS: test_market_mood")


def test_delivery_accumulation():
    res = asyncio.run(get_delivery_accumulation())
    assert res["status"] == "success"
    assert res["total_analyzed"] > 0
    assert len(res["accumulation_candidates"]) > 0
    for cand in res["accumulation_candidates"]:
        assert cand["institutional_action"] == "INSTITUTIONAL_ACCUMULATION"
        assert cand["delivery_surge_multiplier"] >= 1.2
        assert cand["price_change_pct"] > 0
    print("PASS: test_delivery_accumulation")


def test_fii_dii_flow():
    res = asyncio.run(get_fii_dii_flow())
    assert res["status"] == "success"
    assert "today_fii_net_cr" in res
    assert "today_dii_net_cr" in res
    assert "fii_index_futures" in res
    assert len(res["history_5d"]) == 5
    assert res["fii_index_futures"]["long_short_ratio"] > 0
    print("PASS: test_fii_dii_flow")


def test_rsi_matrix():
    res = asyncio.run(get_rsi_confluence_matrix())
    assert res["status"] == "success"
    assert res["total_symbols"] > 0
    first_sym = res["items"][0]
    assert "rsi_5m" in first_sym
    assert "rsi_15m" in first_sym
    assert "rsi_1h" in first_sym
    assert "rsi_1d" in first_sym
    assert "signal" in first_sym
    print("PASS: test_rsi_matrix")


def main():
    print("Running Market Mood & Sector Scope Tests...")
    test_sector_scope()
    test_market_mood()
    test_delivery_accumulation()
    test_fii_dii_flow()
    test_rsi_matrix()
    print("All Market Mood & Sector Scope tests passed successfully.")


if __name__ == "__main__":
    main()

