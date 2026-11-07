"""
backend/tests/test_market_mood_sector.py — Unit and integration tests for Sector Scope, Market Mood & Delivery Accumulation.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from api.market import get_sector_scope, get_market_mood, get_delivery_accumulation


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


def main():
    print("Running Market Mood & Sector Scope Tests...")
    test_sector_scope()
    test_market_mood()
    test_delivery_accumulation()
    print("All Market Mood & Sector Scope tests passed successfully.")


if __name__ == "__main__":
    main()
