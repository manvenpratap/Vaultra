"""
Tests for NiftyRegimeEngine and FiiDiiFlowEngine.
"""
import datetime
import pandas as pd
import numpy as np

from orchestrator.nifty_regime import NiftyRegimeEngine, DDRecord
from orchestrator.fii_dii_flow import FiiDiiFlowEngine, DailyFlowRecord

def test_distribution_day_detection():
    engine = NiftyRegimeEngine()

    # Generate synthetic 30 days of data
    dates = [f"2026-10-{i:02d}" for i in range(1, 31)]
    closes = [25000.0] * 30
    highs = [25100.0] * 30
    lows = [24900.0] * 30
    volumes = [100000] * 30

    # Day 5: Distribution Day (drop 1.0% on 150k volume > 100k)
    closes[5] = 24750.0  # -1.0%
    volumes[5] = 150000

    # Day 10: Drop but on LOWER volume (NOT a DD)
    closes[10] = 24500.0
    volumes[10] = 80000

    # Day 15: Drop < 0.2% on higher volume (NOT a DD)
    closes[15] = 24980.0  # -0.08%
    volumes[15] = 200000

    # Day 20: Another valid DD (drop 0.5% on higher volume)
    closes[20] = 24800.0
    volumes[20] = 220000

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": closes,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    state = engine.calculate_regime_from_df(df, "^NSEI")
    assert state.total_active_dds >= 2
    assert state.regime_state in ["CONFIRMED_UPTREND", "UPTREND_UNDER_PRESSURE"]

def test_distribution_day_invalidation_5pct():
    engine = NiftyRegimeEngine()

    dates = [f"2026-10-{i:02d}" for i in range(1, 21)]
    closes = [20000.0] * 20
    highs = [20100.0] * 20
    lows = [19900.0] * 20
    volumes = [100000] * 20

    # Day 2: DD at 19800 (drop 1% on 150k volume)
    closes[2] = 19800.0
    volumes[2] = 150000

    # Day 6: Price rallies to 20900 (which is > 19800 * 1.05 = 20790) -> Should invalidate Day 2 DD!
    highs[6] = 21000.0
    closes[6] = 20900.0

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": closes,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    state = engine.calculate_regime_from_df(df, "^NSEI")
    # Day 2 DD should be marked INVALIDATED_5PCT and not active
    invalidated = [r for r in state.all_distribution_records if r["status"] == "INVALIDATED_5PCT"]
    assert len(invalidated) >= 1
    assert invalidated[0]["date"] == dates[2]

def test_ftd_bottom_confirmation():
    engine = NiftyRegimeEngine()

    # 20 sessions sequence
    dates = [f"2026-09-{i:02d}" for i in range(1, 21)]
    # Declining trend creating bottom at session 10
    closes: list[float] = [float(25000 - i * 100) for i in range(10)] + [24100.0, 24200.0, 24250.0, 24600.0] + [24650.0] * 6
    highs: list[float] = [c + 50.0 for c in closes]
    lows: list[float] = [c - 50.0 for c in closes]
    volumes = [100000] * 20

    # Day 14 is rally Day 4: +1.5% on volume 250,000 > 100,000 -> FTD!
    closes[14] = closes[13] * 1.015  # +1.5%
    highs[14] = closes[14] + 50
    volumes[14] = 250000

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": closes,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    ftd = engine._detect_ftd(df)
    assert ftd["ftd_confirmed"] is True
    assert ftd["ftd_gain_pct"] >= 1.25

def test_fii_dii_flow_engine():
    flow_engine = FiiDiiFlowEngine()
    snapshot = flow_engine.get_latest_sentiment()

    assert snapshot.as_of_date is not None
    assert 0.0 <= snapshot.fii_long_ratio_pct <= 100.0
    assert -100.0 <= snapshot.composite_score <= 100.0
    assert snapshot.sentiment_category in [
        "EXTREME_BULLISH", "BULLISH", "NEUTRAL", "BEARISH", "CAPITULATION_BOTTOM"
    ]
    assert len(snapshot.recent_history) > 0

if __name__ == "__main__":
    print("Running test_distribution_day_detection...")
    test_distribution_day_detection()
    print("PASS: test_distribution_day_detection")

    print("Running test_distribution_day_invalidation_5pct...")
    test_distribution_day_invalidation_5pct()
    print("PASS: test_distribution_day_invalidation_5pct")

    print("Running test_ftd_bottom_confirmation...")
    test_ftd_bottom_confirmation()
    print("PASS: test_ftd_bottom_confirmation")

    print("Running test_fii_dii_flow_engine...")
    test_fii_dii_flow_engine()
    print("PASS: test_fii_dii_flow_engine")

    print("\nALL NIFTY REGIME & FII/DII TESTS PASSED SUCCESSFULLY!")
