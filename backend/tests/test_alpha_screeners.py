"""
backend/tests/test_alpha_screeners.py

Unit tests for Minervini VCP Screener and Stockbee Momentum Screener (EP / 4% MB).
"""
import pandas as pd
import numpy as np

from orchestrator.vcp_screener import IndianVCPScreener
from orchestrator.stockbee_screener import StockbeeIndianScreener

def test_vcp_screener_stage2_and_contractions():
    screener = IndianVCPScreener()

    # Generate 120 sessions of data with an uptrend and tight consolidation at the end
    n = 120
    dates = [f"2026-06-{i:02d}" for i in range(1, n + 1)]
    
    # Prices trending up from 500 to 1000
    base_price = np.linspace(500, 1000, n)
    # Add a 3T contraction in the last 60 sessions:
    # Wave 1 (sessions 60-80): 15% swing (1000 down to 850)
    # Wave 2 (sessions 80-100): 8% swing (950 down to 874)
    # Wave 3 (sessions 100-120): 3% swing (980 down to 950)
    closes = base_price.copy()
    highs = closes * 1.02
    lows = closes * 0.98
    volumes = np.full(n, 100000.0)

    # Apply tight contractions in the last 90 sessions
    # Segment 1 (sessions 30-60): high 950, low 800 (15.7% depth)
    highs[30:60] = 950.0
    lows[30:60] = 800.0
    closes[30:60] = 900.0
    volumes[30:60] = 120000.0

    # Segment 2 (sessions 60-90): high 940, low 860 (8.5% depth)
    highs[60:90] = 940.0
    lows[60:90] = 860.0
    closes[60:90] = 920.0
    volumes[60:90] = 80000.0

    # Segment 3 (sessions 90-120): high 935, low 905 (3.2% depth)
    highs[90:120] = 935.0
    lows[90:120] = 905.0
    closes[90:120] = 930.0
    volumes[90:120] = 40000.0  # Volume dry-up

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": closes,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    cand = screener.evaluate_symbol("RELIANCE", df)
    assert cand is not None, "Candidate should not be None"
    assert cand.valid_vcp is True, "Should recognize tightening contractions"
    assert cand.num_contractions == 3, "Should detect 3 contraction segments"
    assert cand.contractions[0]["depth_pct"] >= cand.contractions[1]["depth_pct"], "Wave 1 depth >= Wave 2"
    assert cand.contractions[1]["depth_pct"] >= cand.contractions[2]["depth_pct"], "Wave 2 depth >= Wave 3"
    assert cand.volume_dryup is True, "Should detect volume dry-up"
    assert cand.score >= 70, f"Expected high VCP score, got {cand.score}"

def test_vcp_screener_non_vcp():
    screener = IndianVCPScreener()

    # Generate 100 sessions of steady downtrend
    n = 100
    dates = [f"2026-06-{i:02d}" for i in range(1, n + 1)]
    closes = np.linspace(1000, 400, n)  # Downtrend
    highs = closes * 1.02
    lows = closes * 0.98
    volumes = np.full(n, 100000.0)

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": closes,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    cand = screener.evaluate_symbol("WEAKSTOCK", df)
    assert cand is not None
    assert not cand.stage2_passed, "Downtrending stock must fail Stage 2 template"
    assert not cand.valid_vcp, "Downtrending stock cannot be valid VCP"

def test_stockbee_episodic_pivot():
    screener = StockbeeIndianScreener()

    n = 40
    dates = [f"2026-07-{i:02d}" for i in range(1, n + 1)]
    closes = np.full(n, 500.0)
    opens = np.full(n, 500.0)
    highs = np.full(n, 505.0)
    lows = np.full(n, 495.0)
    volumes = np.full(n, 50000.0)

    # Session n-1 (Last day): Huge Episodic Pivot
    # Prev close = 500
    # Open = 525 (+5.0% gap)
    # High = 545
    # Low = 522
    # Close = 543 (in top 10% of range)
    # Volume = 200,000 (4x of 50k average)
    opens[-1] = 525.0
    highs[-1] = 545.0
    lows[-1] = 522.0
    closes[-1] = 543.0
    volumes[-1] = 200000.0

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": opens,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    cand = screener.evaluate_symbol("TATAMOTORS", df)
    assert cand is not None, "EP candidate should be detected"
    assert cand.setup_type == "EPISODIC_PIVOT"
    assert cand.gap_pct >= 4.5
    assert cand.volume_surge_ratio >= 3.0
    assert cand.close_range_position_pct >= 80.0
    assert cand.score >= 75.0
    assert cand.stop_loss <= 522.0, "Stop loss should be anchored near day low"

def test_stockbee_momentum_burst():
    screener = StockbeeIndianScreener()

    n = 35
    dates = [f"2026-07-{i:02d}" for i in range(1, n + 1)]
    # Tight coil for 30 sessions at 1000
    closes = np.full(n, 1000.0)
    opens = np.full(n, 1000.0)
    highs = np.full(n, 1008.0)
    lows = np.full(n, 992.0)
    volumes = np.full(n, 40000.0)

    # Session n-1: +5.5% Momentum Burst breakout
    # Prev close = 1000
    # Open = 1002
    # Low = 1000
    # High = 1060
    # Close = 1055 (+5.5%)
    # Volume = 100,000 (2.5x volume surge)
    opens[-1] = 1002.0
    lows[-1] = 1000.0
    highs[-1] = 1060.0
    closes[-1] = 1055.0
    volumes[-1] = 100000.0

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": opens,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    cand = screener.evaluate_symbol("INFY", df)
    assert cand is not None, "Momentum Burst candidate should be detected"
    assert cand.setup_type == "MOMENTUM_BURST"
    assert cand.change_pct >= 4.0
    assert cand.volume_surge_ratio >= 2.0
    assert cand.score >= 70.0

def test_stockbee_rejection_low_volume():
    screener = StockbeeIndianScreener()

    n = 30
    dates = [f"2026-07-{i:02d}" for i in range(1, n + 1)]
    closes = np.full(n, 200.0)
    opens = np.full(n, 200.0)
    highs = np.full(n, 202.0)
    lows = np.full(n, 198.0)
    volumes = np.full(n, 50000.0)

    # Session n-1: +4.5% price gain but NO volume (same 50,000) and no gap
    closes[-1] = 209.0
    opens[-1] = 200.0
    highs[-1] = 210.0
    lows[-1] = 199.0
    volumes[-1] = 50000.0  # Only 1.0x volume

    df = pd.DataFrame({
        "DATE": dates,
        "OPEN": opens,
        "HIGH": highs,
        "LOW": lows,
        "CLOSE": closes,
        "VOLUME": volumes
    })

    cand = screener.evaluate_symbol("NOVOL", df)
    assert cand is None, "Move on low volume without surge must be rejected"

if __name__ == "__main__":
    print("Running test_vcp_screener_stage2_and_contractions...")
    test_vcp_screener_stage2_and_contractions()
    print("Running test_vcp_screener_non_vcp...")
    test_vcp_screener_non_vcp()
    print("Running test_stockbee_episodic_pivot...")
    test_stockbee_episodic_pivot()
    print("Running test_stockbee_momentum_burst...")
    test_stockbee_momentum_burst()
    print("Running test_stockbee_rejection_low_volume...")
    test_stockbee_rejection_low_volume()
    print("ALL ALPHA SCREENER TESTS PASSED!")
