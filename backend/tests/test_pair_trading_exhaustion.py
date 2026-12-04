"""
backend/tests/test_pair_trading_exhaustion.py

Unit test suite for Phase 5:
- NSEPairTradingEngine (Engle-Granger cointegration, OU half-life, Z-scores, F&O lot sizing)
- ExhaustionReversalEngine (Parabolic Climax Tops, Washout Capitulation Bottoms)
- API endpoint integration
"""
import asyncio

from orchestrator.pair_trading import (
    NSEPairTradingEngine,
    PairTradingReport,
    compute_ols,
    compute_adf_statistic,
    compute_eg_pvalue,
    compute_half_life,
)
from orchestrator.exhaustion_reversal import (
    ExhaustionReversalEngine,
    ExhaustionScanReport,
    compute_atr14,
    compute_true_range,
)
from api.market_intel import (
    get_pair_trading_signals,
    get_exhaustion_reversals,
    PairBasketExecuteRequest,
    execute_pair_basket,
)
import numpy as np


def test_ols_and_adf_statistics():
    print("Running test_ols_and_adf_statistics...")
    # Perfectly linear relation y = 2.0 + 1.5 * x
    x = np.linspace(10.0, 50.0, 50)
    y = 2.0 + 1.5 * x
    alpha, beta = compute_ols(x, y)
    assert abs(alpha - 2.0) < 1e-4
    assert abs(beta - 1.5) < 1e-4

    # Stationary AR(1) mean-reverting series
    np.random.seed(42)
    e = np.zeros(100)
    for t in range(1, 100):
        e[t] = 0.5 * e[t - 1] + np.random.normal(0, 1)

    t_stat, gamma = compute_adf_statistic(e)
    # gamma = phi - 1 = 0.5 - 1 = -0.5
    assert gamma < 0.0
    assert t_stat < -3.0  # Strongly negative stationary t-stat
    p_val = compute_eg_pvalue(t_stat)
    assert p_val < 0.05  # Strongly rejected unit root

    # Half life of 0.5 AR(1) is ln(2)/ln(2) = 1.0 session
    tau = compute_half_life(e)
    assert 0.5 <= tau <= 4.0
    print("PASS: test_ols_and_adf_statistics")


def test_pair_trading_engine():
    print("Running test_pair_trading_engine...")
    import asyncio
    engine = NSEPairTradingEngine()
    rep: PairTradingReport = asyncio.run(engine.evaluate_pairs())
    assert rep.pairs_evaluated_count >= 0
    assert rep.cointegrated_pairs_count >= 0
    assert isinstance(rep.pairs, list)
    print("PASS: test_pair_trading_engine")


def test_exhaustion_reversal_detection():
    print("Running test_exhaustion_reversal_detection...")
    engine = ExhaustionReversalEngine()

    highs = np.array([100.0, 102.0, 105.0, 104.0, 108.0, 110.0, 112.0, 115.0, 114.0, 116.0, 118.0, 120.0, 122.0, 125.0])
    lows = np.array([96.0, 98.0, 100.0, 101.0, 103.0, 106.0, 108.0, 110.0, 111.0, 112.0, 114.0, 116.0, 118.0, 120.0])
    closes = np.array([99.0, 101.0, 103.0, 102.0, 106.0, 109.0, 111.0, 113.0, 112.0, 115.0, 117.0, 119.0, 121.0, 124.0])

    tr = compute_true_range(highs, lows, closes)
    assert len(tr) == len(closes)
    atr = compute_atr14(highs, lows, closes)
    assert atr > 0.0

    import asyncio
    import pandas as pd

    # Deterministic climax-top & washout-bottom history checks (independent of live market day volatility)
    dates = [f"2026-07-{i:02d}" for i in range(1, 61)]
    base = np.full(60, 100.0)
    climax_df = pd.DataFrame({
        "DATE": dates,
        "OPEN": base.copy(),
        "HIGH": base + 0.5,
        "LOW": base - 0.5,
        "CLOSE": base.copy(),
        "VOLUME": np.full(60, 10000.0),
    })
    climax_df.loc[59, ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]] = [108.0, 114.0, 106.0, 107.0, 35000.0]

    washout_df = pd.DataFrame({
        "DATE": dates,
        "OPEN": base.copy(),
        "HIGH": base + 0.5,
        "LOW": base - 0.5,
        "CLOSE": base.copy(),
        "VOLUME": np.full(60, 10000.0),
    })
    washout_df.loc[59, ["OPEN", "HIGH", "LOW", "CLOSE", "VOLUME"]] = [96.0, 99.0, 88.0, 98.0, 30000.0]

    class _MockHistService:
        async def get_stock_history(self, ticker, start_date, end_date):
            if ticker == "RELIANCE.NS":
                return climax_df
            if ticker == "TCS.NS":
                return washout_df
            return pd.DataFrame()

    det_rep: ExhaustionScanReport = asyncio.run(ExhaustionReversalEngine(_MockHistService()).scan_exhaustion_reversals(force_refresh=True))
    assert det_rep.climax_tops_count >= 1
    assert det_rep.washout_bottoms_count >= 1
    assert any(c.pattern_type == "CLIMAX_TOP" and c.symbol == "RELIANCE" for c in det_rep.candidates)
    assert any(c.pattern_type == "WASHOUT_BOTTOM" and c.symbol == "TCS" for c in det_rep.candidates)

    rep: ExhaustionScanReport = asyncio.run(engine.scan_exhaustion_reversals())
    assert isinstance(rep.candidates, list)
    assert rep.climax_tops_count >= 0
    assert rep.washout_bottoms_count >= 0
    print("PASS: test_exhaustion_reversal_detection")


def test_api_endpoints():
    print("Running test_api_endpoints...")
    # Test /api/market-intel/pairs
    pair_resp = asyncio.run(get_pair_trading_signals(force_refresh=True))
    assert "pairs" in pair_resp
    assert "cointegrated_pairs_count" in pair_resp
    assert len(pair_resp["pairs"]) >= 2

    # Test /api/market-intel/exhaustion-reversals (live market may legitimately have 0 climax/washout days)
    exh_resp = asyncio.run(get_exhaustion_reversals(force_refresh=True))
    assert "candidates" in exh_resp
    assert isinstance(exh_resp["candidates"], list)
    assert "climax_tops_count" in exh_resp
    assert "washout_bottoms_count" in exh_resp
    assert exh_resp.get("total_scanned", 0) >= 20

    # Test /api/market-intel/pairs/execute
    from unittest.mock import MagicMock, AsyncMock
    mock_req = MagicMock()
    mock_orch = MagicMock()
    mock_orch.execute_order_basket = AsyncMock(return_value=[MagicMock(order_id="TEST_123")])
    mock_req.app.state.orchestrator = mock_orch
    mock_req.app.state.portfolio_manager = MagicMock()

    basket_req = PairBasketExecuteRequest(
        pair_id="HDFCBANK_ICICIBANK",
        symbol_a="HDFCBANK",
        symbol_b="ICICIBANK",
        action_a="BUY",
        action_b="SELL",
        qty_a=550,
        qty_b=700,
        product="NRML"
    )
    b_resp = asyncio.run(execute_pair_basket(basket_req, mock_req))
    assert b_resp["status"] == "success"
    assert len(b_resp["legs"]) == 2
    assert b_resp["legs"][0]["symbol"] == "HDFCBANK"
    assert b_resp["legs"][1]["symbol"] == "ICICIBANK"
    print("PASS: test_api_endpoints")


def main():
    print("=======================================================")
    print("RUNNING STATISTICAL PAIRS & EXHAUSTION REVERSAL SUITE")
    print("=======================================================")
    test_ols_and_adf_statistics()
    test_pair_trading_engine()
    test_exhaustion_reversal_detection()
    test_api_endpoints()
    print("ALL PHASE 5 TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
