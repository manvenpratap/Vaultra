"""Unit tests for Tier 1-3 Quant Analytics (PSR/DSR, Kelly/HRP, GEX/Spread EV, Exits/OFI)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from orchestrator.quant_analytics import (
    compute_gex_profile,
    compute_hrp_weights,
    compute_kelly_sizing,
    compute_orderflow_imbalance,
    compute_sharpe_diagnostics,
    evaluate_composable_exits,
    evaluate_option_spread,
)


class TestQuantAnalytics(unittest.TestCase):
    def test_tier1_sharpe_kelly_hrp(self):
        # Strong consistent positive daily returns -> high PSR & VERIFIED grade
        rets = [0.004, 0.002, 0.005, -0.001, 0.003, 0.004, 0.002, 0.006, 0.001, 0.003] * 8
        eq = [100000.0]
        for r in rets:
            eq.append(eq[-1] * (1.0 + r))
        diag = compute_sharpe_diagnostics(rets, equity_series=eq, n_trials=1)
        self.assertGreater(diag["psr_pct"], 95.0)
        self.assertEqual(diag["overfit_grade"], "VERIFIED")
        self.assertGreater(diag["tail_ratio"], 1.0)

        # Multiple testing penalty lowers DSR when n_trials is large
        diag_many = compute_sharpe_diagnostics(rets, equity_series=eq, n_trials=200)
        self.assertLessEqual(diag_many["dsr_pct"], diag["psr_pct"])

        kelly = compute_kelly_sizing(win_rate_pct=60.0, avg_win=2000.0, avg_loss=1000.0, capital=100000.0, fraction=0.5)
        self.assertAlmostEqual(kelly["full_kelly_pct"], 40.0, places=1)
        self.assertEqual(kelly["recommended_pct"], 20.0)
        self.assertEqual(kelly["recommended_capital"], 20000.0)

        hrp = compute_hrp_weights({
            "LOW_VOL": [0.001, 0.002, 0.001, 0.002, 0.001, 0.002],
            "HIGH_VOL": [0.03, -0.04, 0.05, -0.03, 0.04, -0.02],
        })
        self.assertGreater(hrp["LOW_VOL"], hrp["HIGH_VOL"])
        self.assertAlmostEqual(sum(hrp.values()), 1.0, places=3)

    def test_tier2_gex_and_spread_ev(self):
        chain = [
            {"strike": 24800, "ce_oi": 100000, "pe_oi": 450000},
            {"strike": 25000, "ce_oi": 300000, "pe_oi": 300000},
            {"strike": 25200, "ce_oi": 500000, "pe_oi": 120000},
        ]
        gex = compute_gex_profile(chain, spot_price=25010.0, lot_size=75)
        self.assertEqual(gex["call_wall"], 25200)
        self.assertEqual(gex["put_wall"], 24800)
        self.assertEqual(gex["max_pain"], 25000)
        self.assertIsNotNone(gex["gamma_flip"])

        # Bull put credit spread above spot
        spread = evaluate_option_spread(
            legs=[
                {"option_type": "PE", "side": "SELL", "strike": 24800, "premium": 80, "lots": 1},
                {"option_type": "PE", "side": "BUY", "strike": 24600, "premium": 30, "lots": 1},
            ],
            spot_price=25100.0,
            iv=15.0,
            dte_days=7.0,
            lot_size=75,
        )
        self.assertGreater(spread["pop_pct"], 50.0)
        self.assertGreater(spread["max_profit"], 0.0)
        self.assertLess(spread["max_loss"], 0.0)

    def test_tier3_composable_exits_and_ofi(self):
        # ATR Chandelier stop triggered
        res_stop = evaluate_composable_exits(
            side="BUY", entry_price=1000.0, current_price=940.0,
            high_water_mark=1020.0, low_water_mark=940.0,
            bars_held=4, atr14=20.0, qty=10, atr_mult=2.5,
        )
        self.assertEqual(res_stop["action"], "EXIT")
        self.assertIn("ATR_CHANDELIER_STOP", res_stop["triggered_policies"])
        self.assertEqual(res_stop["exit_qty"], 10)

        # Partial profit ladder at +1.5R
        res_r1 = evaluate_composable_exits(
            side="BUY", entry_price=1000.0, current_price=1090.0,
            high_water_mark=1090.0, low_water_mark=995.0,
            bars_held=3, atr14=20.0, qty=10, atr_mult=2.5,
        )
        self.assertEqual(res_r1["action"], "EXIT")
        self.assertIn("PROFIT_LADDER_R1_PARTIAL", res_r1["triggered_policies"])
        self.assertEqual(res_r1["exit_qty"], 5)

        ofi = compute_orderflow_imbalance(
            bids=[{"price": 100.0, "qty": 500}, {"price": 99.9, "qty": 400}],
            asks=[{"price": 100.1, "qty": 100}, {"price": 100.2, "qty": 100}],
        )
        self.assertGreater(ofi["ofi"], 0.5)
        self.assertEqual(ofi["bias"], "BULLISH_IMBALANCE")
        self.assertGreater(ofi["microprice"], 100.05)


if __name__ == "__main__":
    unittest.main()
