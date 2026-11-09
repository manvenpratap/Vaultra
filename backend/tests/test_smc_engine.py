"""
backend/tests/test_smc_engine.py — Self-contained assert test suite for Smart Money Concepts (SMC) Engine & API.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio
import pandas as pd
import numpy as np

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from orchestrator.smc_engine import SMCEngine, OrderBlock, FairValueGap
from api.smc import _generate_fallback_ohlcv, get_smc_zones, get_smc_scanner


def build_controlled_ohlcv():
    """Builds controlled OHLCV sequence with explicit swings, displacements, and FVGs."""
    data = []
    # 0 to 4: Base consolidation around 100
    for i in range(5):
        data.append({"Open": 100.0, "High": 102.0, "Low": 99.0, "Close": 101.0, "Volume": 1000})
    # 5: Swing low creation
    data.append({"Open": 100.0, "High": 101.0, "Low": 95.0, "Close": 96.0, "Volume": 1500})
    # 6: Rebound
    data.append({"Open": 96.0, "High": 103.0, "Low": 96.0, "Close": 102.0, "Volume": 1200})
    # 7: Swing high creation
    data.append({"Open": 102.0, "High": 108.0, "Low": 101.0, "Close": 107.0, "Volume": 2000})
    # 8: Pullback bar 1
    data.append({"Open": 107.0, "High": 106.0, "Low": 103.0, "Close": 104.0, "Volume": 1100})
    # 9: Pullback bar 2 (originating bearish candle before rally)
    data.append({"Open": 104.0, "High": 105.0, "Low": 102.0, "Close": 103.0, "Volume": 1000})
    # 10: Aggressive bullish displacement (creating Bullish FVG & BOS over 108)
    data.append({"Open": 103.0, "High": 115.0, "Low": 103.0, "Close": 114.0, "Volume": 6000})
    # 11: Extension high
    data.append({"Open": 114.0, "High": 118.0, "Low": 112.0, "Close": 116.0, "Volume": 4500})
    # 11-15: Retrace
    for i in range(5):
        data.append({
            "Open": 116.0 - i, "High": 117.0 - i, "Low": 114.0 - i, "Close": 115.0 - i, "Volume": 1200
        })
    df = pd.DataFrame(data)
    df["timestamp"] = [f"2026-11-08 09:{15 + i * 15}:00" for i in range(len(df))]
    return df


def test_smc_swings():
    df = build_controlled_ohlcv()
    engine = SMCEngine(swing_lookback=2)
    highs, lows = engine.identify_swings(df)
    assert len(highs) > 0, "Should identify at least one swing high"
    assert len(lows) > 0, "Should identify at least one swing low"
    assert any(sl["bar_index"] == 5 for sl in lows), "Bar 5 should be identified as swing low"
    print("PASS: test_smc_swings")


def test_smc_fvgs():
    df = build_controlled_ohlcv()
    engine = SMCEngine(swing_lookback=2)
    atr = engine.calculate_atr(df)
    fvgs = engine.detect_fair_value_gaps(df, "TEST_SYM", atr)
    assert len(fvgs) > 0, "Should detect at least one Fair Value Gap from displacement bar"
    bullish_fvgs = [f for f in fvgs if f.direction == "BULLISH"]
    assert len(bullish_fvgs) > 0, "Should detect a Bullish FVG"
    first_fvg = bullish_fvgs[0]
    assert first_fvg.top > first_fvg.bottom, "FVG top must exceed bottom"
    assert 50.0 <= first_fvg.score <= 98.0, f"FVG score {first_fvg.score} must be within calibrated range"
    print("PASS: test_smc_fvgs")


def test_dynamic_fvg_scoring():
    # Pristine large gap, high volume, recent
    score_high = SMCEngine.calculate_fvg_score(
        gap_size=3.0,
        atr_val=1.5,
        displacement_vol=5000.0,
        avg_vol=2000.0,
        fill_pct=0.0,
        mitigated=False,
        bars_ago=3,
    )
    assert score_high >= 90.0, f"Expected high score >= 90.0, got {score_high}"

    # Shallow gap, low volume, aging, partially filled
    score_low = SMCEngine.calculate_fvg_score(
        gap_size=0.4,
        atr_val=1.5,
        displacement_vol=1200.0,
        avg_vol=2000.0,
        fill_pct=60.0,
        mitigated=False,
        bars_ago=30,
    )
    assert score_low < 75.0, f"Expected low score < 75.0, got {score_low}"
    assert score_high > score_low, "Pristine gap must outscore tapped/aging gap"

    # Mitigated gap
    score_mitigated = SMCEngine.calculate_fvg_score(
        gap_size=2.0,
        atr_val=1.5,
        displacement_vol=3000.0,
        avg_vol=2000.0,
        fill_pct=100.0,
        mitigated=True,
        bars_ago=20,
    )
    assert score_mitigated <= 45.0, f"Expected mitigated score <= 45.0, got {score_mitigated}"
    print("PASS: test_dynamic_fvg_scoring")


def test_smc_order_blocks_and_bos():
    df = build_controlled_ohlcv()
    engine = SMCEngine(swing_lookback=2, atr_multiplier=1.0)
    atr = engine.calculate_atr(df)
    obs, structs = engine.detect_order_blocks_and_structure(df, "TEST_SYM", atr)
    assert any(s.type in ("BOS", "CHOCH") for s in structs), "Should detect a market structure break"
    bullish_obs = [ob for ob in obs if ob.direction == "BULLISH"]
    assert len(bullish_obs) > 0, "Should detect originating bullish order block"
    assert bullish_obs[0].score >= 50.0, "Order block score should be >= 50"
    print("PASS: test_smc_order_blocks_and_bos")


def test_smc_analysis():
    df = build_controlled_ohlcv()
    engine = SMCEngine(swing_lookback=2)
    result = engine.analyze_dataframe(df, "TEST_SYM", "15m")
    assert result.symbol == "TEST_SYM"
    assert result.last_price > 0
    assert result.bias in ("BULLISH", "BEARISH", "NEUTRAL")
    assert isinstance(result.order_blocks, list)
    assert isinstance(result.fair_value_gaps, list)
    print("PASS: test_smc_analysis")


def test_smc_api_direct():
    # Test zone retrieval directly through async route
    zones_res = asyncio.run(get_smc_zones("RELIANCE", "15m"))
    assert zones_res["status"] == "success"
    assert zones_res["symbol"] == "RELIANCE"
    assert "order_blocks" in zones_res
    assert "fair_value_gaps" in zones_res
    assert "bias" in zones_res

    # Test scanner retrieval directly through async route
    scan_res = asyncio.run(get_smc_scanner("15m", "ALL", "ALL", 50.0))
    assert scan_res["status"] == "success"
    assert "setups" in scan_res
    assert isinstance(scan_res["setups"], list)
    print("PASS: test_smc_api_direct")


def main():
    print("Running SMC Engine & API Test Suite...")
    test_smc_swings()
    test_smc_fvgs()
    test_dynamic_fvg_scoring()
    test_smc_order_blocks_and_bos()
    test_smc_analysis()
    test_smc_api_direct()
    print("All SMC Engine & API tests passed successfully.")


if __name__ == "__main__":
    main()
