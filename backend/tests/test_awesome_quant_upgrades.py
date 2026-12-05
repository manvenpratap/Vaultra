"""Comprehensive unit tests for all awesome-quant engine & API upgrades."""
import asyncio
import datetime
import io
import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from market_data.feature_engine import FeatureEngine, StreamingFeatureTracker
from market_data.market_hours import (
    count_trading_sessions,
    get_indian_exchange_calendar,
    is_trading_session,
    next_settlement_date,
    trading_years_to_expiry,
)
from orchestrator.algo_scheduler import AlgoScheduler
from orchestrator.backtest_engine import BacktestEngine
from orchestrator.backtest_robustness import (
    audit_backtest_causality_and_ledger,
    compute_cpcv_and_pbo,
    compute_romano_wolf_stepdown,
)
from orchestrator.market_lab_bridge import check_pit_corporate_action_integrity
from orchestrator.markov_regime import compute_garch_vol_forecast
from orchestrator.meta_labeling import evaluate_triple_barrier_meta_labeling
from orchestrator.pair_trading import compute_johansen_basket, compute_kalman_hedge_ratio
from orchestrator.quant_analytics import (
    analyze_derivatives_strategy,
    bs_option_metrics,
    compute_kelly_sizing,
    compute_orderflow_imbalance,
    compute_portfolio_optimization,
    evaluate_option_spread,
    fit_volatility_smile,
    infer_forward_price,
    solve_implied_volatility,
)
from orchestrator.schedule_112a_tax_exporter import Schedule112ATaxExporter


class TestAwesomeQuantUpgrades(unittest.TestCase):
    def test_xbom_calendar_and_ta_streaming(self):
        cal = get_indian_exchange_calendar()
        self.assertIsNotNone(cal)
        self.assertFalse(is_trading_session(datetime.date(2026, 1, 26)))  # Republic Day holiday
        self.assertTrue(is_trading_session(datetime.date(2026, 1, 27)))
        self.assertEqual(count_trading_sessions(datetime.date(2026, 1, 26), datetime.date(2026, 1, 28)), 2)
        t_yr = trading_years_to_expiry(datetime.date(2026, 2, 3), datetime.date(2026, 1, 27))
        self.assertGreater(t_yr, 0.01)
        sett = next_settlement_date(datetime.date(2026, 1, 23))  # Friday -> next session skips weekend + Republic Day
        self.assertEqual(sett, datetime.date(2026, 1, 27))

        # FeatureEngine (ta) + StreamingFeatureTracker (talipp)
        n = 80
        close = 100.0 + np.cumsum(np.sin(np.linspace(0, 6, n)) * 0.8 + 0.25)
        df = pd.DataFrame({
            "OPEN": close - 0.3,
            "HIGH": close + 1.1,
            "LOW": close - 1.1,
            "CLOSE": close,
            "VOLUME": np.full(n, 250000.0),
        })
        feat_df = FeatureEngine().compute_indicators(df)
        for col in ("RSI_14", "MACD_12_26_9", "BBU_20_2.0", "SMA_50", "ATRr_14"):
            self.assertIn(col, feat_df.columns)
        from orchestrator.meta_labeling import build_causal_feature_matrix
        self.assertIn("vwap_dist_pct", build_causal_feature_matrix(df).columns)

        tracker = StreamingFeatureTracker()
        snap = {}
        for i in range(n):
            snap = tracker.update(float(df["HIGH"].iloc[i]), float(df["LOW"].iloc[i]), float(df["CLOSE"].iloc[i]))
        self.assertIn("rsi14", snap)
        self.assertIn("ema21", snap)
        self.assertGreater(snap["atr14"], 0.0)

    def test_black76_iv_sabr_svi_second_order_greeks_and_spread_realism(self):
        spot, fwd, strike, t_yrs, target_iv = 25000.0, 25045.0, 25000.0, 7.0 / 252.0, 16.5
        bs = bs_option_metrics(spot, strike, t_yrs, target_iv, "CE", forward_price=fwd)
        self.assertIsNotNone(bs["price"])
        for g in ("vanna", "volga", "charm"):
            self.assertIn(g, bs)
            self.assertIsInstance(bs[g], float)

        solved_iv = solve_implied_volatility(float(bs["price"]), fwd, strike, t_yrs, "CE", is_forward=True)
        self.assertIsNotNone(solved_iv)
        self.assertAlmostEqual(float(solved_iv), target_iv, delta=0.1)

        # Missing / invalid premium must return None (never synthetic 15.0% fallback)
        self.assertIsNone(solve_implied_volatility(0.0, fwd, strike, t_yrs, "CE", is_forward=True))
        self.assertIsNone(bs_option_metrics(spot, strike, t_yrs, None, "CE")["price"])

        chain_rows = []
        for k in range(24400, 25700, 200):
            m = (k - fwd) / fwd
            iv = 15.5 - 22.0 * m + 180.0 * (m ** 2)
            ce_p = bs_option_metrics(spot, k, t_yrs, iv, "CE", forward_price=fwd)["price"]
            pe_p = bs_option_metrics(spot, k, t_yrs, iv, "PE", forward_price=fwd)["price"]
            chain_rows.append({
                "strike": k,
                "ce_oi": 150000,
                "pe_oi": 120000,
                "ce": {"strike": k, "ltp": ce_p, "bid": ce_p - 1.5, "ask": ce_p + 1.5, "iv": iv, "oi": 150000},
                "pe": {"strike": k, "ltp": pe_p, "bid": pe_p - 1.5, "ask": pe_p + 1.5, "iv": iv, "oi": 120000},
            })

        inferred_f = infer_forward_price(spot, chain_rows, t_years=t_yrs)
        self.assertAlmostEqual(inferred_f, fwd, delta=5.0)

        smile = fit_volatility_smile(chain_rows, spot, t_yrs, forward_price=fwd)
        self.assertEqual(smile["status"], "success")
        self.assertIsNotNone(smile["sabr_params"])
        self.assertIsNotNone(smile["svi_params"])
        self.assertEqual(len(smile["points"]), len(chain_rows))

        strat = analyze_derivatives_strategy(
            spot_price=spot,
            lot_size=75,
            dte_days=7.0,
            target_dte_days=3.0,
            iv_shift_pct=1.5,
            target_spot=spot + 120.0,
            legs=[
                {"active": True, "side": "SELL", "option_type": "PE", "strike": 24800, "entry_price": 85.0, "lots": 1, "iv": 16.2},
                {"active": True, "side": "BUY", "option_type": "PE", "strike": 24600, "entry_price": 35.0, "lots": 1, "iv": 17.1},
            ],
            forward_price=fwd,
        )
        self.assertIn("vanna_pnl", strat["greeks_attribution"])
        self.assertGreater(strat["summary"]["statutory_fees"], 0.0)

        ev_cross = evaluate_option_spread(
            legs=[
                {"option_type": "PE", "side": "SELL", "strike": 24800, "bid": 78.0, "ask": 82.0, "premium": 80.0, "iv": 16.0, "lots": 1},
                {"option_type": "PE", "side": "BUY", "strike": 24600, "bid": 29.0, "ask": 33.0, "premium": 31.0, "iv": 17.0, "lots": 1},
            ],
            spot_price=spot, dte_days=7.0, lot_size=75, fill_mode="cross_spread",
        )
        ev_mid = evaluate_option_spread(
            legs=[
                {"option_type": "PE", "side": "SELL", "strike": 24800, "bid": 78.0, "ask": 82.0, "premium": 80.0, "iv": 16.0, "lots": 1},
                {"option_type": "PE", "side": "BUY", "strike": 24600, "bid": 29.0, "ask": 33.0, "premium": 31.0, "iv": 17.0, "lots": 1},
            ],
            spot_price=spot, dte_days=7.0, lot_size=75, fill_mode="mid",
        )
        self.assertLess(ev_cross["expected_value"], ev_mid["expected_value"])
        self.assertGreater(ev_cross["bid_ask_slippage"], ev_mid["bid_ask_slippage"])

    def test_hrp_nco_cvar_garch_kalman_and_johansen(self):
        rng = np.random.default_rng(7)
        rets_map = {
            "SAFE": rng.normal(0.0005, 0.004, 180).tolist(),
            "BALANCED": rng.normal(0.0007, 0.011, 180).tolist(),
            "VOLATILE": rng.normal(0.0008, 0.032, 180).tolist(),
        }
        for m in ("hrp", "nco", "cvar"):
            opt = compute_portfolio_optimization(rets_map, method=m)
            self.assertEqual(opt["method"].lower(), m)
            self.assertIn("risk_contributions", opt)
            self.assertAlmostEqual(sum(opt["weights"].values()), 1.0, delta=1e-2)
            self.assertGreater(opt["weights"]["SAFE"], opt["weights"]["VOLATILE"])

        # GJR-GARCH(1,1,1)-t
        ret_series = pd.Series(rng.normal(0.0005, 0.012, 260))
        garch = compute_garch_vol_forecast(ret_series)
        self.assertEqual(garch["status"], "ok")
        self.assertGreater(garch["next_day_annual_vol_pct"], 0.0)

        kelly = compute_kelly_sizing(
            win_rate_pct=60.0, avg_win=2000.0, avg_loss=1000.0,
            capital=100000.0, fraction=0.5, target_annual_vol_pct=15.0, forecast_annual_vol_pct=30.0,
        )
        self.assertAlmostEqual(kelly["vol_scalar"], 0.5, places=2)

        # Kalman filter dynamic hedge ratio & Johansen 3-leg basket
        x = np.linspace(100.0, 140.0, 120) + rng.normal(0.0, 0.4, 120)
        y = 1.6 * x + rng.normal(0.0, 0.3, 120)
        kal = compute_kalman_hedge_ratio(np.log(x), np.log(y))
        self.assertIn("beta", kal)
        self.assertGreater(kal["beta"], 0.5)

        t = np.cumsum(rng.normal(0.0, 0.015, 160)) + 5.0
        lmat = np.column_stack([
            t + rng.normal(0.0, 0.003, 160),
            t + rng.normal(0.0, 0.003, 160),
            t + rng.normal(0.0, 0.003, 160),
        ])
        jb = compute_johansen_basket(["A", "B", "C"], lmat)
        self.assertIsNotNone(jb)
        self.assertTrue(jb["is_cointegrated"])

    def test_cpcv_romano_wolf_meta_labeling_causal_audit_and_xlsx(self):
        rng = np.random.default_rng(11)
        dates = pd.date_range("2025-01-01", periods=160, freq="B")
        rets = rng.normal(0.002, 0.01, len(dates))
        closes = 100.0 * np.cumprod(1.0 + rets)
        df = pd.DataFrame({
            "DATE": dates.strftime("%Y-%m-%d"),
            "OPEN": closes * 0.998,
            "HIGH": closes * 1.009,
            "LOW": closes * 0.991,
            "CLOSE": closes,
            "VOLUME": np.full(len(dates), 400000.0),
        })
        sigs = pd.Series([1 if i % 9 == 0 else (-1 if i % 9 == 5 else 0) for i in range(len(df))])
        meta = evaluate_triple_barrier_meta_labeling(df, sigs)
        self.assertGreaterEqual(meta["recommended_kelly_mult"], 0.25)
        self.assertLessEqual(meta["recommended_kelly_mult"], 1.50)

        eng = BacktestEngine()
        cpcv = compute_cpcv_and_pbo(
            eng, df, None, "ema_crossover",
            [{"fast": 5, "slow": 15}, {"fast": 10, "slow": 30}],
            100000.0, 100.0, None, None, None, 0.05, 0.0, False, "CNC", 1, "LONG",
            n_groups=6, embargo_bars=3,
        )
        self.assertEqual(cpcv["status"], "success")
        self.assertEqual(cpcv["cpcv_combinations"], 20)
        self.assertGreaterEqual(cpcv["pbo_pct"], 0.0)
        self.assertLessEqual(cpcv["pbo_pct"], 100.0)

        rw = compute_romano_wolf_stepdown({
            "STRAT_ALPHA": rng.normal(0.004, 0.008, 120).tolist(),
            "STRAT_NOISE": rng.normal(0.000, 0.012, 120).tolist(),
        }, n_boot=120)
        self.assertEqual(rw["status"], "success")
        self.assertEqual(rw["best_candidate"], "STRAT_ALPHA")
        self.assertLess(rw["pvalues"]["STRAT_ALPHA"], 0.05)

        audit = audit_backtest_causality_and_ledger(eng, df, None, "ema_crossover", {"fast": 5, "slow": 15}, 100000.0)
        self.assertTrue(audit["passed"])
        self.assertEqual(audit["lookahead_mismatches"], 0)

        # Microstructure VPIN / Kyle + PIT corporate split detector
        ofi = compute_orderflow_imbalance(
            bids=[{"price": 100.0, "qty": 900}, {"price": 99.9, "qty": 100}],
            asks=[{"price": 100.1, "qty": 10}, {"price": 100.2, "qty": 10}],
        )
        self.assertTrue(ofi["is_toxic_flow"])
        self.assertGreater(ofi["vpin"], 0.7)

        cliff_df = pd.DataFrame({"DATE": ["2025-01-01", "2025-01-02"], "CLOSE": [1000.0, 200.0]})
        pit = check_pit_corporate_action_integrity(cliff_df)
        self.assertFalse(pit["is_pit_clean"])
        self.assertEqual(len(pit["anomalies"]), 1)

        # Formula-live XLSX export
        exporter = Schedule112ATaxExporter()
        xlsx_bytes = exporter.generate_unified_tax_pack_xlsx({"financial_year": "2025-26", "schedule_112a": [], "schedule_111a": [], "summary": {}})
        self.assertTrue(xlsx_bytes[:4] == b"PK\x03\x04")
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes))
        self.assertEqual(wb.sheetnames, ["Executive Summary", "Schedule 112A", "Schedule 111A", "Advance Tax 234C"])
        self.assertEqual(wb["Executive Summary"]["B9"].value, "=B6+B8")

    def test_algo_scheduler_quant_gate(self):
        sched = AlgoScheduler()
        res = asyncio.run(sched.validate_live_readiness(
            strategy_allocations=[{"code": "IA-1", "name": "Test"}],
            family_allocations=[],
            broker_target="ALL_VAULTS",
        ))
        keys = [c["key"] for c in res["checks"]]
        self.assertIn("quant_gate", keys)

    def test_desk2quant_analytics_upgrades(self):
        from orchestrator.quant_analytics import (
            analyze_derivatives_strategy,
            compute_bond_duration_convexity,
            compute_fx_cip_basis,
            compute_option_chain_sanity,
            compute_portfolio_optimization,
            compute_portfolio_quant_diagnostics,
            fit_volatility_smile,
        )

        # 1. Dupire local vol + Put-Call Parity & 0.4/0.8 ATM checks
        spot, fwd, t_yrs = 25000.0, 25060.0, 14.0 / 252.0
        chain = [
            {"strike": 24400, "ce": {"ltp": 760.0, "iv": 19.0, "bid": 758, "ask": 762}, "pe": {"ltp": 110.0, "iv": 19.2, "bid": 108, "ask": 112}},
            {"strike": 24700, "ce": {"ltp": 510.0, "iv": 17.4, "bid": 508, "ask": 512}, "pe": {"ltp": 160.0, "iv": 17.6, "bid": 158, "ask": 162}},
            {"strike": 25000, "ce": {"ltp": 380.0, "iv": 16.0, "bid": 378, "ask": 382}, "pe": {"ltp": 322.0, "iv": 16.0, "bid": 320, "ask": 324}},
            {"strike": 25300, "ce": {"ltp": 175.0, "iv": 15.2, "bid": 173, "ask": 177}, "pe": {"ltp": 420.0, "iv": 15.4, "bid": 418, "ask": 422}},
            {"strike": 25600, "ce": {"ltp": 92.0, "iv": 15.8, "bid": 90, "ask": 94}, "pe": {"ltp": 640.0, "iv": 16.0, "bid": 638, "ask": 642}},
        ]
        smile = fit_volatility_smile(chain, spot, t_yrs, forward_price=fwd)
        self.assertEqual(smile["status"], "success")
        self.assertTrue(any(p.get("dupire_local_iv") is not None for p in smile["points"]))

        sanity = compute_option_chain_sanity(chain, spot, fwd, t_yrs)
        self.assertEqual(sanity["status"], "success")
        self.assertIsNotNone(sanity["atm_benchmark"])
        self.assertGreater(sanity["atm_benchmark"]["approx_call_04"], 0.0)
        self.assertGreater(sanity["atm_benchmark"]["approx_straddle_08"], sanity["atm_benchmark"]["approx_call_04"])

        # 2. Taylor residual + Gamma-Theta Breakeven + Discrete Hedge Curve
        strat = analyze_derivatives_strategy(
            spot_price=25000.0,
            lot_size=75,
            dte_days=14.0,
            target_dte_days=10.0,
            iv_shift_pct=1.0,
            target_spot=25200.0,
            legs=[
                {"active": True, "side": "SELL", "option_type": "CE", "strike": 25000, "entry_price": 380.0, "lots": 1, "iv": 16.0},
                {"active": True, "side": "SELL", "option_type": "PE", "strike": 25000, "entry_price": 320.0, "lots": 1, "iv": 16.0},
            ],
            forward_price=25060.0,
        )
        attr = strat["greeks_attribution"]
        self.assertIn("unexplained_residual", attr)
        self.assertIn("actual_repriced_change", attr)
        self.assertAlmostEqual(attr["total_attributed_pnl"] + attr["unexplained_residual"], attr["actual_repriced_change"], places=2)
        diag = strat["desk_diagnostics"]
        self.assertIsNotNone(diag["daily_gamma_theta_breakeven"])
        self.assertGreater(diag["daily_gamma_theta_breakeven"]["breakeven_points"], 0.0)
        self.assertEqual(len(diag["discrete_hedging_curve"]), 7)
        self.assertIsNotNone(diag["optimal_rebalances"])

        # 3. Marchenko-Pastur RMT + Kupiec/Christoffersen + Variance Drag + Drawdown
        rng = np.random.default_rng(7)
        mkt = rng.normal(0.0005, 0.011, 140)
        rets = {
            "RELIANCE": (0.9 * mkt + rng.normal(0, 0.006, 140)).tolist(),
            "TCS": (0.7 * mkt + rng.normal(0, 0.007, 140)).tolist(),
            "HDFCBANK": (0.8 * mkt + rng.normal(0, 0.0065, 140)).tolist(),
            "INFY": (0.75 * mkt + rng.normal(0, 0.008, 140)).tolist(),
        }
        rmt_opt = compute_portfolio_optimization(rets, method="hrp", cov_method="rmt")
        self.assertEqual(rmt_opt["cov_method"], "rmt")
        self.assertGreater(rmt_opt["rmt_lambda_plus"], 1.0)
        self.assertGreaterEqual(rmt_opt["signal_factors_count"], 1)

        pqd = compute_portfolio_quant_diagnostics(
            rets,
            {"RELIANCE": 0.3, "TCS": 0.25, "HDFCBANK": 0.25, "INFY": 0.2},
            window=20,
        )
        self.assertEqual(pqd["status"], "success")
        self.assertLessEqual(pqd["drawdown"]["max_drawdown_pct"], 0.0)
        self.assertGreater(len(pqd["drawdown"]["series"]), 10)
        self.assertIn("p_value_pof", pqd["var_backtest"]["var_95"])
        self.assertIn("p_value_ind", pqd["var_backtest"]["var_95"])
        self.assertGreater(pqd["variance_drag"]["variance_drag_pct"], 0.0)
        self.assertEqual(len(pqd["variance_drag"]["leverage_sensitivity"]), 3)

        # 4. Fixed-Income Duration/Convexity & FX CIP check
        b10 = compute_bond_duration_convexity(100.0, 7.18, 6.95, 10.0)
        b2 = compute_bond_duration_convexity(100.0, 6.80, 6.80, 2.0)
        b18 = compute_bond_duration_convexity(100.0, 7.30, 7.10, 18.0)
        self.assertGreater(b18["convexity"], b10["convexity"])
        self.assertLess(b2["modified_duration"], b10["modified_duration"])

        cip = compute_fx_cip_basis(84.50, 86.20, 6.50, 4.30, 1.0)
        self.assertEqual(cip["status"], "success")
        self.assertLess(cip["cip_basis_bps"], 0.0)


if __name__ == "__main__":
    unittest.main()
