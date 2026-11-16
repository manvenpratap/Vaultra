"""
backend/tests/test_sector_rotation_breadth.py

Unit test suite for Phase 4:
- NSESectorRotationEngine (RRG quadrants & cyclical/defensive tilt)
- NSEMarketBreadthEngine (Multi-DMA, McClellan, Zweig thrust, A/D divergence)
- NiftyFrothValuationEngine (P/E percentile, Yield Gap, Mcap-to-GDP, Froth score)
- API endpoint integration
"""
import asyncio
from typing import Dict, Any

from orchestrator.sector_rotation import (
    NSESectorRotationEngine,
    SectorRotationReport,
    SECTOR_UNIVERSE,
)
from orchestrator.market_breadth import (
    NSEMarketBreadthEngine,
    BreadthSnapshot,
)
from orchestrator.market_valuation import (
    NiftyFrothValuationEngine,
    ValuationFrothReport,
)
from api.market_intel import (
    get_sector_rotation,
    get_market_breadth,
    get_valuation_froth,
)


def test_rrg_quadrant_calculations():
    print("Running test_rrg_quadrant_calculations...")
    engine = NSESectorRotationEngine()

    # Create synthetic weekly series (40 weeks)
    bench_closes = [18000.0 + i * 100.0 for i in range(40)]
    # Outperforming sector
    strong_sec_closes = [1000.0 + i * 15.0 for i in range(40)]

    ratios, momentums = engine.compute_rrg_quadrants(strong_sec_closes, bench_closes)
    assert len(ratios) == 40
    assert len(momentums) == 40

    # Test quadrant decision
    assert engine._determine_quadrant(102.5, 101.2) == "LEADING"
    assert engine._determine_quadrant(102.5, 98.4) == "WEAKENING"
    assert engine._determine_quadrant(97.5, 96.2) == "LAGGING"
    assert engine._determine_quadrant(97.5, 103.1) == "IMPROVING"

    # Evaluate full report
    report: SectorRotationReport = engine._generate_synthetic_rotation_report()
    assert report.benchmark == "NIFTY 50"
    assert len(report.sectors) >= 10
    assert report.tilt_label in ["CYCLICAL_LEADERSHIP", "DEFENSIVE_FLIGHT", "NEUTRAL"]
    assert -100.0 <= report.cyclical_vs_defensive_tilt <= 100.0

    # Verify sector detail structure
    first_sec = report.sectors[0]
    assert first_sec.quadrant in ["LEADING", "WEAKENING", "LAGGING", "IMPROVING"]
    assert len(first_sec.tail) >= 5
    print("PASS: test_rrg_quadrant_calculations")


def test_mcclellan_and_zweig_thrust():
    print("Running test_mcclellan_and_zweig_thrust...")
    engine = NSEMarketBreadthEngine()

    # 50 sessions of advances and declines
    adv = [1200 + (i % 5) * 50 for i in range(50)]
    dec = [800 - (i % 5) * 40 for i in range(50)]

    osc, summ = engine.compute_mcclellan(adv, dec)
    assert len(osc) == 50
    assert len(summ) == 50
    assert summ[-1] is not None

    # Test Zweig thrust detection
    weak_adv = [300] * 10 + [1600] * 5
    weak_dec = [1200] * 10 + [400] * 5
    thrust_active, details = engine.detect_zweig_thrust(weak_adv, weak_dec)
    assert isinstance(thrust_active, bool)
    assert len(details) > 0

    # Test A/D divergence
    bench_up = [20000.0 + i * 50.0 for i in range(25)]  # index rising
    ad_line_down = [10000.0 - i * 100.0 for i in range(25)]  # A/D line falling
    div_detected, flag, warning = engine.check_ad_divergence(bench_up, ad_line_down, window=20)
    assert div_detected is True
    assert flag == "BEARISH_DIVERGENCE"
    assert warning is not None and "BEARISH DIVERGENCE" in warning

    snap: BreadthSnapshot = engine._generate_synthetic_breadth_snapshot()
    assert 0.0 <= snap.breadth_health_score <= 100.0
    assert snap.status in ["EXPANSIVE", "SELECTIVE", "NARROW", "DETERIORATING"]
    assert snap.weighted_dma_participation > 0.0
    print("PASS: test_mcclellan_and_zweig_thrust")


def test_nifty_froth_and_valuation():
    print("Running test_nifty_froth_and_valuation...")
    engine = NiftyFrothValuationEngine()

    # Fair valuation case
    rep_fair: ValuationFrothReport = engine.evaluate_valuation(
        pe=21.5, pb=3.8, gsec_yield=6.85, vix=13.5
    )
    assert rep_fair.nifty_pe_valuation_band in ["CHEAP", "FAIR", "EXPENSIVE", "FROTHY"]
    assert rep_fair.buffett_band in ["CHEAP", "FAIR", "ELEVATED", "EXPENSIVE", "EXTREME"]
    assert 0.0 <= rep_fair.froth_score <= 100.0
    assert rep_fair.earnings_yield_pct > 0.0
    assert rep_fair.yield_gap_beer_pct < 0.0  # (100/21.5) - 6.85 = 4.65 - 6.85 = -2.20

    # Frothy valuation case
    rep_froth: ValuationFrothReport = engine.evaluate_valuation(
        pe=26.5, pb=4.8, gsec_yield=7.10, vix=9.8
    )
    assert rep_froth.nifty_pe_valuation_band == "FROTHY"
    assert rep_froth.froth_score > rep_fair.froth_score
    assert rep_froth.market_phase in ["MODERATE_FROTH", "EUPHORIA_BUBBLE"]

    # Value accumulation case
    rep_value: ValuationFrothReport = engine.evaluate_valuation(
        pe=17.5, pb=2.8, gsec_yield=6.50, vix=22.5
    )
    assert rep_value.nifty_pe_valuation_band == "CHEAP"
    assert rep_value.froth_score < rep_fair.froth_score
    assert rep_value.market_phase == "ACCUMULATION_VALUE"
    print("PASS: test_nifty_froth_and_valuation")


def test_api_endpoints():
    print("Running test_api_endpoints...")
    # Test /api/market-intel/sector-rotation
    rot_resp = asyncio.run(get_sector_rotation(force_refresh=True))
    assert "sectors" in rot_resp
    assert "cyclical_vs_defensive_tilt" in rot_resp
    assert len(rot_resp["sectors"]) >= 10

    # Test /api/market-intel/market-breadth
    breadth_resp = asyncio.run(get_market_breadth(force_refresh=True))
    assert "breadth_health_score" in breadth_resp
    assert "pct_above_50dma" in breadth_resp
    assert "mcclellan_oscillator" in breadth_resp

    # Test /api/market-intel/valuation-froth
    froth_resp = asyncio.run(get_valuation_froth(pe=22.8, gsec=6.80, vix=12.5, force_refresh=True))
    assert "froth_score" in froth_resp
    assert "earnings_yield_pct" in froth_resp
    assert "buffett_indicator_mcap_gdp_pct" in froth_resp
    assert "actionable_macro_posture" in froth_resp
    print("PASS: test_api_endpoints")


def main():
    print("=======================================================")
    print("RUNNING DALAL STREET SECTOR ROTATION & BREADTH SUITE")
    print("=======================================================")
    test_rrg_quadrant_calculations()
    test_mcclellan_and_zweig_thrust()
    test_nifty_froth_and_valuation()
    test_api_endpoints()
    print("ALL PHASE 4 TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
