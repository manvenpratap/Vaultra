"""Verification suite for 3-State Gaussian HMM & Markov-Switching Monte Carlo engine."""
import asyncio
import math
import os
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from orchestrator.markov_regime import MarkovRegimeEngine, REGIME_ORDER


class TestMarkovRegimeEngine(unittest.TestCase):
    def test_real_nifty_vix_hmm_and_mcmc_invariants(self):
        engine = MarkovRegimeEngine()
        regime = asyncio.run(engine.get_regime_analysis(lookback_years=10, include_internal=True))

        self.assertEqual(regime["status"], "ok")
        self.assertTrue(regime["available"])
        self.assertEqual(regime["states"], list(REGIME_ORDER))
        self.assertGreaterEqual(regime["observations"], 500)

        # 1. Empirical 3x3 transition matrix rows & P^5 rows sum to 1.0
        P = np.asarray(regime["transition_matrix"], dtype=float)
        P5 = np.asarray(regime["transition_matrix_5d"], dtype=float)
        self.assertEqual(P.shape, (3, 3))
        self.assertEqual(P5.shape, (3, 3))
        self.assertTrue(np.all(P >= 0.0))
        self.assertTrue(np.all(P5 >= 0.0))
        for i in range(3):
            self.assertAlmostEqual(float(P[i].sum()), 1.0, places=5)
            self.assertAlmostEqual(float(P5[i].sum()), 1.0, places=5)

        # 2. Stationary distribution pi sums to 1.0 and satisfies pi @ P = pi
        pi = np.array([regime["stationary_distribution"][r] for r in REGIME_ORDER], dtype=float)
        self.assertTrue(np.all(pi >= 0.0))
        self.assertAlmostEqual(float(pi.sum()), 1.0, places=4)
        self.assertLess(float(np.max(np.abs(pi @ P - pi))), 1e-3)

        # 3. Current state posteriors sum to 1.0 & expected durations > 0
        cur_probs = [regime["current_probabilities"][r] for r in REGIME_ORDER]
        self.assertAlmostEqual(sum(cur_probs), 1.0, places=4)
        for r in REGIME_ORDER:
            dur = regime["expected_durations_days"][r]
            self.assertTrue(math.isfinite(dur) and dur > 0.0)

        # 4. MCMC 500-path simulation: percentile ordering P10 <= P25 <= P50 <= P75 <= P90
        sim = engine.run_mcmc_simulation(
            regime_payload=regime,
            initial_portfolio_value=1_000_000.0,
            monthly_sip=25_000.0,
            horizon_years=5,
            n_paths=500,
            portfolio_beta=1.05,
            beta_source="test_beta",
            seed=42,
        )
        self.assertEqual(sim["status"], "ok")
        self.assertEqual(sim["n_paths"], 500)
        self.assertEqual(len(sim["trajectory"]), 61)

        for pt in sim["trajectory"]:
            self.assertLessEqual(pt["p10"], pt["p25"])
            self.assertLessEqual(pt["p25"], pt["p50"])
            self.assertLessEqual(pt["p50"], pt["p75"])
            self.assertLessEqual(pt["p75"], pt["p90"])
            self.assertGreaterEqual(pt["p10"], 0.0)

        occ_sum = sum(sim["summary"]["regime_occupancy_pct"].values())
        self.assertAlmostEqual(occ_sum, 100.0, places=1)

        dd = sim["drawdown_stats"]
        self.assertLessEqual(dd["cvar_95_drawdown_pct"], dd["var_95_drawdown_pct"])
        self.assertLessEqual(dd["var_95_drawdown_pct"], 0.0)
        self.assertLessEqual(dd["median_max_drawdown_pct"], 0.0)

    def test_zero_synthetic_unavailable_and_empty_portfolio_guards(self):
        engine = MarkovRegimeEngine()
        empty_df = pd.DataFrame({"nsei": [100.0, 101.0], "vix": [15.0, 15.2]})
        res_unavail = engine.fit_hmm_from_aligned_df(empty_df)
        self.assertEqual(res_unavail["status"], "DATA_UNAVAILABLE")
        self.assertFalse(res_unavail["available"])

        regime = asyncio.run(engine.get_regime_analysis(lookback_years=10, include_internal=True))
        if regime.get("status") == "ok":
            res_empty = engine.run_mcmc_simulation(
                regime_payload=regime,
                initial_portfolio_value=0.0,
                monthly_sip=0.0,
                horizon_years=5,
                n_paths=500,
            )
            self.assertEqual(res_empty["status"], "PORTFOLIO_EMPTY")
            self.assertEqual(res_empty["trajectory"], [])


if __name__ == "__main__":
    unittest.main()
