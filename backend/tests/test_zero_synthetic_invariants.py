"""Regression checks for the Zero Synthetic Data mandate across backend engines."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def test_no_synthetic_generators_present():
    from orchestrator.exhaustion_reversal import ExhaustionReversalEngine
    from orchestrator.pair_trading import NSEPairTradingEngine
    from orchestrator.sector_rotation import NSESectorRotationEngine
    from orchestrator.market_breadth import NSEMarketBreadthEngine
    from orchestrator.fii_dii_flow import FiiDiiFlowEngine
    import api.derivatives as derivatives_api

    assert not hasattr(ExhaustionReversalEngine, "_generate_synthetic_setups")
    assert not hasattr(NSEPairTradingEngine, "_generate_synthetic_pairs_report")
    assert not hasattr(NSESectorRotationEngine, "_generate_synthetic_rotation_report")
    assert not hasattr(NSEMarketBreadthEngine, "_generate_synthetic_breadth_snapshot")
    assert not hasattr(FiiDiiFlowEngine, "_generate_default_seed")
    assert not hasattr(derivatives_api, "_SPOT_BASELINES")


def test_empty_fallbacks_fail_explicitly():
    from orchestrator.nifty_regime import NiftyRegimeEngine
    from orchestrator.market_breadth import NSEMarketBreadthEngine
    from orchestrator.mf_overlap_engine import _resolve_fund_constituents

    regime = NiftyRegimeEngine()._build_empty_fallback("^NSEI", "2026-11-27")
    assert regime.regime_state == "DATA_UNAVAILABLE"
    assert regime.exposure_ceiling_pct == 0.0
    assert regime.current_price == 0.0

    breadth = NSEMarketBreadthEngine()._build_unavailable_snapshot("test")
    assert breadth.status == "DATA_UNAVAILABLE"
    assert breadth.breadth_health_score == 0.0

    cat, holdings = _resolve_fund_constituents("Completely Unknown Small Cap Scheme XYZ")
    assert holdings == []
    assert "Unmapped" in cat
