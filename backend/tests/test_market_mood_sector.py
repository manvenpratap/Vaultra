"""
backend/tests/test_market_mood_sector.py - Unit and integration tests for Sector Scope, Market Mood & Delivery Accumulation.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio
from typing import Any, Dict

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
    assert breadth["advances"] >= 0
    assert breadth["declines"] >= 0
    assert (breadth["advances"] + breadth["declines"] + breadth["unchanged"]) > 0
    assert breadth["advance_decline_ratio"] >= 0
    assert len(res["indices"]) >= 4
    print("PASS: test_market_mood")


def test_delivery_accumulation():
    res = asyncio.run(get_delivery_accumulation())
    assert res["status"] == "success"
    assert res["total_analyzed"] > 0
    assert isinstance(res["accumulation_candidates"], list)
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


def test_watchlist_engine():
    import tempfile
    import api.watchlists as wl_mod
    from api.watchlists import (
        get_all_watchlists,
        save_watchlist,
        add_symbols_batch,
        toggle_pin_symbol,
        clone_watchlist,
        export_watchlist,
        delete_watchlist,
        WatchlistSaveRequest,
        BatchSymbolsRequest,
        PinSymbolRequest,
        CloneWatchlistRequest
    )
    orig_dir, orig_file = wl_mod.DATA_DIR, wl_mod.WATCHLISTS_FILE
    with tempfile.TemporaryDirectory() as tmp:
        wl_mod.DATA_DIR = tmp
        wl_mod.WATCHLISTS_FILE = os.path.join(tmp, "custom_watchlists.json")
        try:
            class DummyApp:
                state = type("State", (), {"portfolio_manager": None})()
            dummy_req: Any = type("Req", (), {"app": DummyApp()})()

            all_wl = asyncio.run(get_all_watchlists(dummy_req))
            assert all_wl["status"] == "success"
            assert len(all_wl["watchlists"]) >= 8
            assert len(all_wl["categories"]) == 5

            # Test saving custom list
            new_wl: Dict[str, Any] = asyncio.run(save_watchlist(WatchlistSaveRequest(
                name="Test Quant Radar",
                symbols=["RELIANCE", "TCS", "INFY"],
                pinned_symbols=["RELIANCE"]
            )))
            assert new_wl["status"] == "success"
            assert new_wl.get("watchlist") is not None
            wl_id: str = str(new_wl["watchlist"]["id"])

            # Test batch add
            batch_res: Dict[str, Any] = asyncio.run(add_symbols_batch(wl_id, BatchSymbolsRequest(symbols=["HDFCBANK", "ICICIBANK"])))
            assert batch_res["status"] == "success"
            assert "HDFCBANK" in batch_res["watchlist"]["symbols"]

            # Test pin
            pin_res: Dict[str, Any] = asyncio.run(toggle_pin_symbol(wl_id, PinSymbolRequest(symbol="HDFCBANK", pinned=True)))
            assert pin_res["status"] == "success"
            assert "HDFCBANK" in pin_res["pinned_symbols"]

            # Test clone
            clone_res: Dict[str, Any] = asyncio.run(clone_watchlist(wl_id, CloneWatchlistRequest(new_name="Test Quant Cloned")))
            assert clone_res["status"] == "success"
            assert clone_res.get("watchlist") is not None
            clone_id: str = str(clone_res["watchlist"]["id"])

            # Test export
            exp_res = asyncio.run(export_watchlist(clone_id))
            assert exp_res["status"] == "success"
            assert "RELIANCE" in exp_res["symbols_csv"]

            # Cleanup
            asyncio.run(delete_watchlist(wl_id))
            asyncio.run(delete_watchlist(clone_id))
        finally:
            wl_mod.DATA_DIR = orig_dir
            wl_mod.WATCHLISTS_FILE = orig_file
    print("PASS: test_watchlist_engine")


def main():
    print("Running Market Mood & Sector Scope Tests...")
    test_sector_scope()
    test_market_mood()
    test_delivery_accumulation()
    test_fii_dii_flow()
    test_rsi_matrix()
    test_watchlist_engine()
    print("All Market Mood & Sector Scope tests passed successfully.")


if __name__ == "__main__":
    main()

