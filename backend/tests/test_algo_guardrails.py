"""Minimal self-check for AlgoScheduler guardrails, turn rotation, live edits, and kill-switch."""
import asyncio
import os
import tempfile
import unittest

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import state_db
from orchestrator.algo_scheduler import AlgoScheduler


class TestAlgoGuardrails(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = state_db.STATE_DB_PATH
        self._orig_init = state_db._INITIALIZED
        state_db.STATE_DB_PATH = os.path.join(self._tmp.name, "test_algo_guardrails.db")
        state_db._INITIALIZED = False

    def tearDown(self):
        state_db.STATE_DB_PATH = self._orig_db
        state_db._INITIALIZED = self._orig_init
        self._tmp.cleanup()
    async def test_guardrails_rotation_live_edit_and_kill_switch(self):
        sched = AlgoScheduler()
        sched.cancel_deployment()
        family = [
            {"account_id": "acc_1", "user_id": "U1", "broker": "zerodha", "label": "Acct 1", "weight": 0.5},
            {"account_id": "acc_2", "user_id": "U2", "broker": "zerodha", "label": "Acct 2", "weight": 0.5},
        ]
        strats = [
            {"code": "IA-1", "name": "Strat 1", "index": "NIFTY", "day": "Mon", "lots": 25},
            {"code": "IA-2", "name": "Strat 2", "index": "NIFTY", "day": "Mon", "lots": 4},
            {"code": "IA-3", "name": "Strat 3", "index": "SENSEX", "day": "Mon", "lots": 3},
        ]
        dep = await sched.arm_deployment(
            capital=500000,
            style="Conservative",
            slippage="0%",
            execution_mode="PAPER",
            broker_target="ALL_VAULTS",
            family_allocations=family,
            strategy_allocations=strats,
            rotation_mode="ROUND_ROBIN",
            risk_guards={"max_order_size_lots": 5, "max_open_positions": 2, "daily_loss_limit_inr": 10000},
            force_replace=True,
        )
        self.assertEqual(dep["rotation_mode"], "ROUND_ROBIN")

        # Duplicate deployment block when force_replace=False
        with self.assertRaises(ValueError):
            await sched.arm_deployment(
                capital=500000,
                style="Conservative",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=family,
                strategy_allocations=strats,
                rotation_mode="ROUND_ROBIN",
                force_replace=False,
            )

        # Execute trigger under Round-Robin + MaxOrderLots=5 + MaxOpenPos=2
        res = await sched.execute_trigger(force=True)
        self.assertEqual(res["status"], "EXECUTED")
        self.assertEqual(res["rotation_mode"], "ROUND_ROBIN")
        self.assertLessEqual(len(res["orders"]), 2)
        self.assertTrue(all(o["lots"] <= 5 for o in res["orders"]))
        accounts_used = {o["account_id"] for o in res["orders"]}
        self.assertEqual(len(accounts_used), 2)

        # Edit-while-running
        upd = await sched.update_risk_guards({"max_open_positions": 8, "daily_loss_limit_inr": 15000})
        self.assertEqual(upd["status"], "UPDATED")
        self.assertEqual(sched.deployment["risk_guards"]["max_open_positions"], 8)

        # Emergency Kill-Switch Flatten
        ks = await sched.kill_switch_flatten("Test Halt")
        self.assertEqual(ks["status"], "FLATTENED_AND_DISARMED")
        self.assertIsNone(sched.deployment)
        self.assertEqual(sched.get_paper_positions()["open_count"], 0)


if __name__ == "__main__":
    unittest.main()
