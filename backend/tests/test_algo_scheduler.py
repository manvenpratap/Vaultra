"""
test_algo_scheduler.py - Unit tests for 12-Algo Portfolio Scheduler & Pre-flight Apportionment.
Uses standard library unittest and asyncio.
"""
import os
import sys
import tempfile
import unittest
import asyncio

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import state_db
from orchestrator.algo_scheduler import AlgoScheduler, apportion_lots


class TestAlgoScheduler(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = state_db.STATE_DB_PATH
        self._orig_init = state_db._INITIALIZED
        state_db.STATE_DB_PATH = os.path.join(self._tmp.name, "test_algo_sched.db")
        state_db._INITIALIZED = False

    def tearDown(self):
        state_db.STATE_DB_PATH = self._orig_db
        state_db._INITIALIZED = self._orig_init
        self._tmp.cleanup()

    def test_hamilton_apportionment(self):
        accounts = [
            {"account_id": "acc_1", "user_id": "TEST_01", "broker": "zerodha", "label": "Alpha Vault", "weight": 0.75},
            {"account_id": "acc_2", "user_id": "TEST_02", "broker": "zerodha", "label": "Beta Vault", "weight": 0.08},
            {"account_id": "acc_3", "user_id": "TEST_03", "broker": "zerodha", "label": "Gamma Vault", "weight": 0.14},
            {"account_id": "acc_4", "user_id": "TEST_04", "broker": "zerodha", "label": "Delta Vault", "weight": 0.03},
        ]

        # Test case 1: 4 lots
        res_4 = apportion_lots(4, accounts)
        total_4 = sum(a["lots"] for a in res_4)
        self.assertEqual(total_4, 4)
        # Alpha Vault (75%) gets 3, Gamma Vault (14%) gets 1
        self.assertEqual(res_4[0]["lots"], 3)
        self.assertEqual(res_4[2]["lots"], 1)

        # Test case 2: 1 lot
        res_1 = apportion_lots(1, accounts)
        self.assertEqual(sum(a["lots"] for a in res_1), 1)
        self.assertEqual(res_1[0]["lots"], 1)

        # Test case 3: 108 lots
        res_108 = apportion_lots(108, accounts)
        self.assertEqual(sum(a["lots"] for a in res_108), 108)

    def test_scheduler_countdown(self):
        sched = AlgoScheduler()
        cd = sched.compute_countdown_seconds()
        self.assertIn("current_time_ist", cd)
        self.assertIn("status_text", cd)
        self.assertEqual(cd["entry_time"], "09:20 IST")
        self.assertEqual(cd["exit_time"], "15:15 IST")

    def test_scheduler_consolidated_lifecycle(self):
        async def run_test():
            sched = AlgoScheduler()

            accounts = [
                {"account_id": "acc_1", "user_id": "TEST_01", "broker": "zerodha", "label": "Alpha Vault", "weight": 0.75},
                {"account_id": "acc_2", "user_id": "TEST_02", "broker": "zerodha", "label": "Beta Vault", "weight": 0.25},
            ]
            strats = [
                {"code": "IA-1", "name": "Mon Alpha", "index": "NIFTY", "day": "Monday", "lots": 4},
                {"code": "IA-6", "name": "Mon Hedge", "index": "NIFTY", "day": "Monday", "lots": 2},
            ]

            dep = await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=accounts,
                strategy_allocations=strats
            )

            self.assertEqual(dep["status"], "ARMED")
            self.assertEqual(dep["execution_mode"], "PAPER")
            self.assertIsNotNone(sched.deployment)

            status = sched.get_status()
            self.assertTrue(status["is_armed"])
            self.assertGreaterEqual(len(status["telemetry_log"]), 1)

            # Execute trigger
            trig_res = await sched.execute_trigger(force=True)
            self.assertEqual(trig_res["status"], "EXECUTED")
            self.assertEqual(trig_res["execution_mode"], "PAPER")
            self.assertGreater(len(trig_res["orders"]), 0)
            for order in trig_res["orders"]:
                self.assertEqual(order["status"], "FILLED")
                self.assertGreater(order["lots"], 0)
            pos_count_before = len(sched.paper_positions)
            self.assertGreater(pos_count_before, 0)

            # Disarm: must retain closed paper blotter history instead of wiping it
            cancel_res = sched.cancel_deployment()
            self.assertEqual(cancel_res["status"], "DISARMED")
            self.assertIsNone(sched.deployment)
            self.assertEqual(len(sched.paper_positions), pos_count_before)
            self.assertTrue(all(p["status"] == "CLOSED" for p in sched.paper_positions))

            # Re-arming must also retain historical closed paper blotter entries
            await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=accounts,
                strategy_allocations=strats,
            )
            self.assertEqual(len(sched.paper_positions), pos_count_before)
            sched.cancel_deployment()
            sched.stop_background_monitor()

        asyncio.run(run_test())

    def test_scheduler_single_vault_routing(self):
        async def run_test():
            sched = AlgoScheduler()

            accounts = [
                {"account_id": "acc_1", "user_id": "TEST_01", "broker": "zerodha", "label": "Alpha Vault", "weight": 0.75},
                {"account_id": "acc_2", "user_id": "TEST_02", "broker": "zerodha", "label": "Beta Vault", "weight": 0.25},
            ]
            strats = [
                {"code": "IA-1", "name": "Mon Alpha", "index": "NIFTY", "day": "Monday", "lots": 4},
                {"code": "IA-6", "name": "Mon Hedge", "index": "NIFTY", "day": "Monday", "lots": 2},
            ]

            # Target acc_2 (Beta Vault) specifically in single-vault mode
            dep = await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="acc_2",
                family_allocations=accounts,
                strategy_allocations=strats
            )

            self.assertEqual(dep["status"], "ARMED")
            self.assertEqual(dep["broker_target"], "acc_2")

            # Execute trigger and verify all orders go to acc_2 only
            trig_res = await sched.execute_trigger(force=True)
            self.assertEqual(trig_res["status"], "EXECUTED")
            orders = trig_res["orders"]
            self.assertGreater(len(orders), 0)

            for order in orders:
                self.assertEqual(order["account_id"], "acc_2")
                self.assertEqual(order["label"], "Beta Vault")

            # Clean up
            sched.cancel_deployment()
            sched.stop_background_monitor()

        asyncio.run(run_test())

    def test_scheduler_paper_positions_and_mtm(self):
        async def run_test():
            sched = AlgoScheduler()

            accounts = [
                {"account_id": "acc_1", "user_id": "TEST_01", "broker": "zerodha", "label": "Alpha Vault", "weight": 0.75},
                {"account_id": "acc_2", "user_id": "TEST_02", "broker": "zerodha", "label": "Beta Vault", "weight": 0.25},
            ]
            strats = [
                {"code": "IA-1", "name": "Sensex Opener", "index": "SENSEX", "day": "Monday", "lots": 4, "type": "Option Buying", "direction": "Bullish"},
                {"code": "IA-6", "name": "Nifty Hedge", "index": "NIFTY", "day": "Monday", "lots": 2, "type": "Option Spread", "direction": "Bearish"},
            ]

            await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=accounts,
                strategy_allocations=strats
            )

            # Trigger entry
            await sched.execute_trigger(force=True)

            # Query paper positions
            paper_data = sched.get_paper_positions()
            self.assertGreater(len(paper_data["positions"]), 0)
            self.assertIn("net_mtm", paper_data)
            self.assertIn("realized_pnl", paper_data)
            self.assertIn("unrealized_pnl", paper_data)
            self.assertIn("realized_pct", paper_data)
            self.assertIn("unrealized_pct", paper_data)
            self.assertGreater(paper_data["total_invested"], 0)
            self.assertEqual(paper_data["open_count"], len(paper_data["positions"]))
            self.assertEqual(paper_data["realized_pnl"], 0.0)
            self.assertAlmostEqual(paper_data["net_mtm"], paper_data["realized_pnl"] + paper_data["unrealized_pnl"], places=2)

            # Verify position attributes
            first_pos = paper_data["positions"][0]
            self.assertIn("symbol", first_pos)
            self.assertIn("entry_price", first_pos)
            self.assertIn("current_price", first_pos)
            self.assertIn("pnl", first_pos)
            self.assertIn("unrealized_pnl", first_pos)
            self.assertEqual(first_pos["realized_pnl"], 0.0)
            self.assertEqual(first_pos["status"], "OPEN")

            # Square off
            sq_data = sched.square_off_paper_positions()
            self.assertEqual(sq_data["open_count"], 0)
            self.assertEqual(sq_data["closed_count"], len(sq_data["positions"]))
            self.assertEqual(sq_data["unrealized_pnl"], 0.0)
            self.assertAlmostEqual(sq_data["net_mtm"], sq_data["realized_pnl"], places=2)
            for pos in sq_data["positions"]:
                self.assertEqual(pos["status"], "CLOSED")
                self.assertIsNotNone(pos["exit_time"])
                self.assertIsNotNone(pos["exit_price"])
                self.assertEqual(pos["unrealized_pnl"], 0.0)
                self.assertAlmostEqual(pos["realized_pnl"], pos["pnl"], places=2)

            sched.cancel_deployment()
            sched.stop_background_monitor()

        asyncio.run(run_test())

    def test_exchange_holidays_detection_and_rollover(self):
        import datetime
        from zoneinfo import ZoneInfo
        KOLKATA_TZ = ZoneInfo("Asia/Kolkata")
        sched = AlgoScheduler()

        # Republic Day 2026-01-26 is a known trading holiday
        republic_day = datetime.date(2026, 1, 26)
        hol = sched.is_trading_holiday(republic_day)
        self.assertIsNotNone(hol)
        assert hol is not None
        self.assertEqual(hol["description"], "Republic Day")

        # Regular trading day 2026-01-28 is not a holiday
        wednesday = datetime.date(2026, 1, 28)
        self.assertIsNone(sched.is_trading_holiday(wednesday))

        # Rollover check: Sunday Jan 25 -> Next trading date should skip Monday Jan 26 (Holiday) and land on Tuesday Jan 27
        sun_25 = datetime.date(2026, 1, 25)
        next_trade = sched.get_next_trading_date(sun_25)
        self.assertEqual(next_trade, datetime.date(2026, 1, 27))
        self.assertEqual(next_trade.weekday(), 1)  # Tuesday

    def test_countdown_on_exchange_holiday(self):
        import datetime
        from zoneinfo import ZoneInfo
        from orchestrator.algo_scheduler import MarketSchedulePhase
        KOLKATA_TZ = ZoneInfo("Asia/Kolkata")

        sched = AlgoScheduler()
        # Mock current time to Republic Day 10:30 AM IST
        sched.get_current_ist_time = lambda: datetime.datetime(2026, 1, 26, 10, 30, 0, tzinfo=KOLKATA_TZ)

        cd = sched.compute_countdown_seconds()
        self.assertEqual(cd["phase"], MarketSchedulePhase.HOLIDAY.value)
        self.assertFalse(cd["is_trading_day"])
        self.assertTrue(cd["is_holiday"])
        self.assertEqual(cd["holiday"], "Republic Day")
        self.assertIn("Trading Holiday", cd["status_text"])
        self.assertIn("Tuesday", cd["status_text"])
        self.assertGreater(cd["seconds_remaining"], 0)

    def test_immediate_close_refreshes_mtm_and_1515_square_off(self):
        """Immediate square-off / kill-switch / 15:15 IST close must capture MTM instead of locking 0 P&L."""
        import datetime
        from zoneinfo import ZoneInfo

        KOLKATA_TZ = ZoneInfo("Asia/Kolkata")

        async def run_test():
            sched = AlgoScheduler()
            # Choose an afternoon minute on a Wednesday where simulated drift is guaranteed non-zero
            non_zero_min = next(m for m in range(15, 55) if (hash("IA-1") + m * 7) % 100 != 42)
            fake_now = datetime.datetime(2026, 1, 28, 15, non_zero_min, 0, tzinfo=KOLKATA_TZ)
            sched.get_current_ist_time = lambda: fake_now

            accounts = [
                {"account_id": "acc_1", "user_id": "TEST_01", "broker": "zerodha", "label": "Alpha", "weight": 1.0},
            ]
            strats = [
                {"code": "IA-1", "name": "Wed Alpha", "index": "SENSEX", "day": "Wednesday", "lots": 2},
            ]
            await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=accounts,
                strategy_allocations=strats,
            )

            # 1) Immediate kill-switch without calling get_paper_positions() first
            await sched.execute_trigger(force=True)
            ks_res = await sched.kill_switch_flatten("Immediate Test")
            self.assertEqual(ks_res["closed_positions"], 1)
            ks_pos = ks_res["paper_positions"]["positions"][0]
            self.assertEqual(ks_pos["exit_reason"], "KILL_SWITCH")
            self.assertNotEqual(ks_pos["exit_price"], ks_pos["entry_price"])
            self.assertNotEqual(ks_pos["realized_pnl"], 0.0)

            # 2) Immediate manual square-off without prior polling
            await sched.arm_deployment(
                capital=500000,
                style="Balanced",
                slippage="0%",
                execution_mode="PAPER",
                broker_target="ALL_VAULTS",
                family_allocations=accounts,
                strategy_allocations=strats,
                force_replace=True,
            )
            await sched.execute_trigger(force=True)
            # Clear historical row to isolate fresh square-off assertion
            sched.paper_positions = [p for p in sched.paper_positions if p.get("status") == "OPEN"]
            sq_res = sched.square_off_paper_positions()
            sq_pos = sq_res["positions"][0]
            self.assertEqual(sq_pos["status"], "CLOSED")
            self.assertNotEqual(sq_pos["exit_price"], sq_pos["entry_price"])
            self.assertNotEqual(sq_pos["realized_pnl"], 0.0)

            # 3) 15:15 IST _process_schedule_tick actually squares off open positions once (no duplicate spam)
            await sched.execute_trigger(force=True)
            open_before = sum(1 for p in sched.paper_positions if p.get("status") == "OPEN")
            self.assertGreater(open_before, 0)
            await sched._process_schedule_tick()
            await sched._process_schedule_tick()
            open_after = sum(1 for p in sched.paper_positions if p.get("status") == "OPEN")
            self.assertEqual(open_after, 0)
            sq_events = [e for e in sched.telemetry_log if e.get("event_type") == "INTRADAY_SQUARE_OFF"]
            self.assertEqual(len(sq_events), 1)
            latest_closed = [p for p in sched.paper_positions if p.get("exit_reason") == "INTRADAY_SQUARE_OFF_1515"]
            self.assertGreater(len(latest_closed), 0)
            self.assertNotEqual(latest_closed[0]["exit_price"], latest_closed[0]["entry_price"])

            # 4) Flat 0.0 P&L historical records must not inflate win_count
            sched.paper_positions = [{
                "position_id": "FLAT-1",
                "strategy_code": "IA-99",
                "symbol": "NIFTY 24NOV 24200 CE",
                "qty": 25,
                "entry_price": 168.0,
                "current_price": 168.0,
                "exit_price": 168.0,
                "pnl": 0.0,
                "pnl_pct": 0.0,
                "status": "CLOSED",
            }]
            flat_summary = sched.get_paper_positions()
            self.assertEqual(flat_summary["win_count"], 0)
            self.assertEqual(flat_summary["loss_count"], 0)

            # 5) Clearing settled closed rows drops CLOSED records cleanly while retaining OPEN ones
            sched.paper_positions.append({
                "position_id": "OPEN-1",
                "strategy_code": "IA-1",
                "symbol": "SENSEX 24NOV 84000 CE",
                "qty": 10,
                "entry_price": 245.5,
                "current_price": 245.5,
                "pnl": 0.0,
                "pnl_pct": 0.0,
                "status": "OPEN",
            })
            cleared_summary = sched.clear_closed_paper_positions()
            self.assertEqual(cleared_summary["closed_count"], 0)
            self.assertEqual(cleared_summary["open_count"], 1)
            self.assertEqual(cleared_summary["positions"][0]["position_id"], "OPEN-1")
            sched.stop_background_monitor()

        asyncio.run(run_test())


if __name__ == "__main__":
    unittest.main()
