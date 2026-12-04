"""Unit tests for Quant Backtest Strategies, 6-Test Robustness Battery, Offline Tearsheet,
Global Timezone Scanner, 6-Agent Consensus Desk, and Strategy Second Brain Post-Mortem.
"""
import asyncio
import datetime
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import orchestrator.strategy_brain as sb
import orchestrator.trap_shield as trap_shield
from orchestrator.ai_engine import AIEngine
from orchestrator.backtest_engine import BacktestEngine
from orchestrator.backtest_robustness import build_tearsheet_html, run_robustness_battery
from orchestrator.macro_timezone import GlobalTimezoneScanner


def _make_ohlcv_df(days: int = 320, base: float = 1000.0, drift: float = 0.0009, seed: int = 7) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    dates = pd.bdate_range(end=datetime.date(2026, 11, 20), periods=days)
    # Deterministic upward trend with cycles so breakout/trend strategies generate entries & exits
    t = np.arange(days, dtype=float)
    cyc = 0.015 * np.sin(t / 11.0)
    rets = drift + cyc * 0.12 + rng.normal(0.0, 0.009, size=days)
    close = base * np.cumprod(1.0 + rets)
    high = close * (1.0 + np.abs(rng.normal(0.004, 0.003, size=days)))
    low = close * (1.0 - np.abs(rng.normal(0.004, 0.003, size=days)))
    open_p = close * (1.0 + rng.normal(0.0, 0.002, size=days))
    vol = rng.integers(300_000, 1_800_000, size=days)
    return pd.DataFrame({
        "DATE": [d.strftime("%Y-%m-%d") for d in dates],
        "OPEN": np.round(open_p, 2),
        "HIGH": np.round(np.maximum(high, np.maximum(close, open_p)), 2),
        "LOW": np.round(np.minimum(low, np.minimum(close, open_p)), 2),
        "CLOSE": np.round(close, 2),
        "VOLUME": vol.astype(float),
    })


class TestQuantEnhancementsAndBrain(unittest.TestCase):
    def test_new_strategies_openstatz_metrics_and_tearsheet(self):
        engine = BacktestEngine()
        df = _make_ohlcv_df(days=340, drift=0.001, seed=11)
        bm = _make_ohlcv_df(days=340, base=22000.0, drift=0.0004, seed=22)

        async def _run_all():
            with patch.object(engine.data_service, "get_stock_history", new=AsyncMock(return_value=df)), \
                 patch.object(engine.data_service, "get_index_history", new=AsyncMock(return_value=bm)):
                for strat in ("sda2", "double_momentum", "kama_trend"):
                    res = await engine.run_backtest(
                        symbol="INFY",
                        strategy_type=strat,
                        from_date="2025-07-01",
                        to_date="2026-11-20",
                        initial_capital=100000.0,
                        stop_loss_pct=5.0,
                        target_pct=12.0,
                    )
                    self.assertNotIn("error", res, f"Strategy {strat} returned error: {res}")
                    metrics = res["metrics"]
                    for key in (
                        "adjusted_sortino",
                        "gain_to_pain_ratio",
                        "information_ratio",
                        "risk_of_ruin_pct",
                        "max_consecutive_wins",
                        "max_consecutive_losses",
                        "plain_language_summary",
                    ):
                        self.assertIn(key, metrics, f"Missing OpenStatz metric {key} for {strat}")
                    self.assertIsInstance(metrics["plain_language_summary"], str)
                    self.assertGreater(len(metrics["plain_language_summary"]), 20)

                    html = build_tearsheet_html(res)
                    self.assertIn("<html", html.lower())
                    self.assertIn("INFY", html)
                    self.assertIn("<svg", html.lower())

        asyncio.run(_run_all())

    def test_robustness_six_test_battery(self):
        engine = BacktestEngine()
        df = _make_ohlcv_df(days=400, drift=0.0011, seed=31)
        bm = _make_ohlcv_df(days=400, base=22000.0, drift=0.0004, seed=32)

        async def _run_battery():
            with patch.object(engine.data_service, "get_stock_history", new=AsyncMock(return_value=df)), \
                 patch.object(engine.data_service, "get_index_history", new=AsyncMock(return_value=bm)):
                rob = await run_robustness_battery(
                    engine=engine,
                    symbol="RELIANCE",
                    strategy_type="sda2",
                    from_dt=datetime.date(2025, 1, 1),
                    to_dt=datetime.date(2026, 11, 20),
                    params={"fast_period": 20, "slow_period": 7},
                )
                self.assertEqual(rob["status"], "success")
                self.assertEqual(rob["scorecard"]["total_tests"], 8)
                test_ids = [t["id"] for t in rob["tests"]]
                self.assertEqual(
                    test_ids,
                    [
                        "monte_carlo",
                        "noise_perturbation",
                        "param_sensitivity",
                        "execution_delay",
                        "cross_symbol",
                        "period_stability",
                        "cpcv_pbo",
                        "romano_wolf_causal",
                    ],
                )
                self.assertIn("neighbor_results", rob["details"])
                self.assertIn("delay_matrix", rob["details"])
                self.assertIn("period_stability_results", rob["details"])

        asyncio.run(_run_battery())

    def test_six_agent_consensus_and_technical_indicators(self):
        ai = AIEngine()
        df = _make_ohlcv_df(days=300, base=1500.0, drift=0.0012, seed=44)

        mock_quote = MagicMock()
        mock_quote.depth = {
            "buy": [{"price": 1500.0, "quantity": 900}, {"price": 1499.5, "quantity": 500}],
            "sell": [{"price": 1501.0, "quantity": 200}, {"price": 1501.5, "quantity": 150}],
        }
        mock_orch = MagicMock()
        mock_orch.get_quote = AsyncMock(return_value=mock_quote)

        async def _run_ai():
            with tempfile.TemporaryDirectory() as tmpdir:
                temp_file = Path(tmpdir) / "strategy_brain.json"
                with patch.object(ai.data_service, "get_stock_history", new=AsyncMock(return_value=df)), \
                     patch.object(sb, "DATA_DIR", Path(tmpdir)), \
                     patch.object(sb, "BRAIN_FILE", temp_file):
                    report = await ai.analyze_symbol("TCS", orchestrator=mock_orch)
                    self.assertNotEqual(report.get("status"), "error")
                    cons = report.get("agent_consensus")
                    self.assertIsNotNone(cons)
                    self.assertEqual(cons["total_agents"], 7)
                    names = [a["agent"] for a in cons["agents"]]
                    self.assertEqual(
                        names,
                        ["Scout", "Technical Analyst", "L2 Orderflow", "Risk Manager", "Execution Officer", "Journaler", "Portfolio Manager"],
                    )
                    self.assertIn("l2_orderflow", report)
                    self.assertGreater(report["l2_orderflow"]["ofi"], 0.15)

                    pipe = report.get("spotter_closer_pipeline")
                    self.assertIsNotNone(pipe)
                    for stage in ("spotter", "prior", "edge", "kelly", "taker", "closer"):
                        self.assertIn(stage, pipe)

                    ti = report.get("technical_indicators", {})
                    for key in ("plus_di", "minus_di", "adx", "roc_12", "roc_20", "hv_20"):
                        self.assertIn(key, ti)

                    # Verify 5-desk scanner returns structured 5 desks
                    desks_res = await ai.scan_five_desks(min_turnover_cr=0.0, orchestrator=mock_orch)
                    self.assertEqual(desks_res["status"], "success")
                    self.assertEqual(len(desks_res["desks"]), 5)

                    # Verify Journaler auto-archives actioned signals into Second Brain
                    ai.active_signals[report["ticket_id"]] = report
                    ai.approve_signal(report["ticket_id"])
                    journaled = sb.list_brain_notes(strategy_tag="ai-journal")
                    self.assertEqual(len(journaled), 1)
                    self.assertEqual(journaled[0]["symbol"], "TCS")

        asyncio.run(_run_ai())

    def test_equity_trap_shield(self):
        df_liquid = _make_ohlcv_df(days=120, base=1500.0, drift=0.0005, seed=91)
        df_thin = _make_ohlcv_df(days=120, base=12.0, drift=-0.001, seed=92)
        df_thin["VOLUME"] = 15000.0  # Rs ~0.018 Cr/day illiquid

        mock_ds = MagicMock()
        trap_shield._SAFETY_CACHE.clear()

        async def _run_trap():
            mock_ds.get_stock_history = AsyncMock(return_value=df_liquid)
            with patch.object(
                trap_shield,
                "_fetch_yf_fundamentals",
                return_value={"heldPercentInsiders": 0.52, "heldPercentInstitutions": 0.34, "debtToEquity": 18.0, "freeCashflow": 5e10},
            ):
                safe = await trap_shield.evaluate_equity_safety("SAFECO", data_service=mock_ds)
                self.assertEqual(safe["verdict"], "SAFE")
                self.assertGreaterEqual(safe["safety_score"], 75)

            mock_ds.get_stock_history = AsyncMock(return_value=df_thin)
            with patch.object(
                trap_shield,
                "_fetch_yf_fundamentals",
                return_value={"heldPercentInsiders": 0.12, "heldPercentInstitutions": 0.01, "debtToEquity": 240.0, "freeCashflow": -2e8},
            ):
                risky = await trap_shield.evaluate_equity_safety("TRAPCO", data_service=mock_ds)
                self.assertEqual(risky["verdict"], "HIGH_RISK_TRAP")
                self.assertLess(risky["safety_score"], 50)
                self.assertGreaterEqual(len(risky["flags"]), 3)

        asyncio.run(_run_trap())

    def test_strategy_second_brain_and_post_mortem(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            temp_file = Path(tmpdir) / "strategy_brain.json"
            with patch.object(sb, "DATA_DIR", Path(tmpdir)), patch.object(sb, "BRAIN_FILE", temp_file):
                empty_pm = sb.run_trade_post_mortem([], strategy_id="TEST_DESK", operating_cost_inr=500.0)
                self.assertEqual(empty_pm["status"], "empty")
                self.assertEqual(empty_pm["survival_status"]["state"], "STANDBY")

                losing_trades = [{"pnl": -1200.0, "statutory_fees": 55.0, "giveback_pct": 5.2, "mae_pct": 6.5} for _ in range(7)]
                bad_pm = sb.run_trade_post_mortem(losing_trades, strategy_id="LOSING_BOT", operating_cost_inr=1000.0)
                self.assertEqual(bad_pm["survival_status"]["state"], "SURVIVAL_TRIGGERED")
                self.assertGreater(len(bad_pm["recommendations"]), 0)

                winning_trades = [
                    {"pnl": 2800.0, "statutory_fees": 45.0, "giveback_pct": 1.0, "mae_pct": 1.2},
                    {"pnl": 1950.0, "statutory_fees": 42.0, "giveback_pct": 0.8, "mae_pct": 1.1},
                    {"pnl": -450.0, "statutory_fees": 40.0, "giveback_pct": 1.5, "mae_pct": 1.4},
                    {"pnl": 2300.0, "statutory_fees": 44.0, "giveback_pct": 0.9, "mae_pct": 1.0},
                ]
                good_pm = sb.run_trade_post_mortem(winning_trades, strategy_id="TREND_ALPHA", operating_cost_inr=500.0)
                self.assertEqual(good_pm["survival_status"]["state"], "HEALTHY_POSITIVE_EDGE")

                created = sb.add_brain_note(
                    title="KAMA Trend works well on low-VIX regimes",
                    thesis_markdown="Verified 5/6 robustness score on Nifty IT.",
                    strategy_id="kama_trend",
                    symbol="INFY",
                    tags=["kama", "low-vix"],
                    robustness_score="5/6",
                    wfe_ratio=71.5,
                )
                fetched = sb.list_brain_notes(query="KAMA", strategy_tag="all")
                self.assertEqual(len(fetched), 1)
                self.assertEqual(fetched[0]["id"], created["id"])
                self.assertTrue(sb.delete_brain_note(created["id"]))
                self.assertEqual(len(sb.list_brain_notes()), 0)

    def test_global_timezone_scanner(self):
        scanner = GlobalTimezoneScanner(cache_ttl_sec=60)
        idx = pd.bdate_range(end=datetime.date(2026, 11, 20), periods=90)
        rng = np.random.default_rng(101)
        base_ret = rng.normal(0.001, 0.008, len(idx))
        closes = {}
        for i, sym in enumerate(["^GSPC", "^IXIC", "^GDAXI", "^FTSE", "^N225", "^HSI", "INR=X", "CL=F", "GC=F", "^NSEI", "^CNXIT", "^NSEBANK"]):
            series = pd.Series(1000.0 * np.cumprod(1.0 + base_ret + i * 0.00005), index=idx)
            closes[sym] = series

        with patch.object(scanner, "_download_closes", return_value=closes):
            res = asyncio.run(scanner.scan(force_refresh=True))
            self.assertEqual(res["status"], "success")
            self.assertEqual(len(res["markets"]), 9)
            self.assertEqual(len(res["india_benchmarks"]), 3)
            self.assertIn("convergence", res["summary"])
            self.assertIn("guidance", res["summary"])


if __name__ == "__main__":
    unittest.main()
