"""Unit tests verifying Phase 1 SQLite WAL persistence and account avatar persistence."""
import datetime
import os
import sys
import tempfile
import unittest
from typing import Any

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import config
import state_db
from brokers.base import Order
from config import AccountConfig, load_accounts, save_accounts
from orchestrator.algo_scheduler import AlgoScheduler
from orchestrator.multi_broker import MultiBrokerOrchestrator
from orchestrator.risk_manager import RiskCircuitState, RiskManager


class TestStatePersistence(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.orig_db_path = state_db.STATE_DB_PATH
        self.orig_init: Any = state_db._INITIALIZED
        self.orig_acc_file = config.ACCOUNTS_FILE

        state_db.STATE_DB_PATH = os.path.join(self.tmp_dir.name, "test_vaultra_state.db")
        setattr(state_db, "_INITIALIZED", False)
        config.ACCOUNTS_FILE = os.path.join(self.tmp_dir.name, "accounts.json")

    def tearDown(self):
        state_db.STATE_DB_PATH = self.orig_db_path
        setattr(state_db, "_INITIALIZED", self.orig_init)
        config.ACCOUNTS_FILE = self.orig_acc_file
        self.tmp_dir.cleanup()

    def test_state_db_round_trip(self):
        # 1. AlgoScheduler persistence
        sched1 = AlgoScheduler()
        sched1.deployment = {"id": "DEP-1", "execution_mode": "PAPER", "capital": 100000}
        sched1.paper_positions = [{"position_id": "P-1", "symbol": "RELIANCE", "qty": 10, "status": "OPEN"}]
        sched1.today_triggered = True
        sched1.last_trigger_date = datetime.date.today().isoformat()
        sched1._log_event("TEST_EVENT", "Persisted event")

        sched2 = AlgoScheduler()
        self.assertIsNotNone(sched2.deployment)
        self.assertEqual(sched2.deployment["id"], "DEP-1")
        self.assertEqual(len(sched2.paper_positions), 1)
        self.assertEqual(sched2.paper_positions[0]["symbol"], "RELIANCE")
        self.assertTrue(sched2.today_triggered)
        self.assertTrue(any(e["event_type"] == "TEST_EVENT" for e in sched2.telemetry_log))

        # 2. RiskManager persistence
        rm1 = RiskManager()
        rm1.max_daily_loss_pct = 4.0
        rm1.update_account_daily_pnl("vault_personal", -4.5)
        self.assertTrue(rm1.get_account_circuit("vault_personal")["is_halted"])

        rm2 = RiskManager()
        self.assertEqual(rm2.max_daily_loss_pct, 4.0)
        self.assertTrue(rm2.get_account_circuit("vault_personal")["is_halted"])
        self.assertEqual(rm2.get_account_circuit("vault_personal")["status"], "CIRCUIT_BREAKER_TRIGGERED")
        rm2.reset_circuit_breaker()
        self.assertEqual(RiskManager().state, RiskCircuitState.ARMED_SAFE)

        # 3. MultiBrokerOrchestrator session_orders persistence
        class DummyTokenManager:
            def get_all_clients(self):
                return []

        orch1 = MultiBrokerOrchestrator(DummyTokenManager())
        orch1.session_orders.append(
            Order(
                order_id="ORD-TEST-1",
                symbol="ACE",
                tx_type="BUY",
                qty=10,
                price=1187.45,
                status="COMPLETE",
                broker="zerodha",
                account_id="zerodha_LV5439",
                timestamp=datetime.datetime(2026, 11, 25, 9, 20, 0),
                is_paper=True,
            )
        )
        orch1.persist_session_orders()

        orch2 = MultiBrokerOrchestrator(DummyTokenManager())
        self.assertEqual(len(orch2.session_orders), 1)
        self.assertEqual(orch2.session_orders[0].order_id, "ORD-TEST-1")
        self.assertEqual(orch2.session_orders[0].symbol, "ACE")
        self.assertTrue(orch2.session_orders[0].is_paper)

        # 4. GTT kv_state persistence
        state_db.set_state("gtt_local_store", {"700001": {"id": 700001, "symbol": "JPL"}})
        state_db.set_state("gtt_trailing_rules", {"700001": {"trigger_id": "700001", "trail_pct": 2.5}})
        self.assertEqual(state_db.get_state("gtt_local_store", {})["700001"]["symbol"], "JPL")
        self.assertEqual(state_db.get_state("gtt_trailing_rules", {})["700001"]["trail_pct"], 2.5)

    def test_account_avatar_persistence(self):
        acc = AccountConfig(
            account_id="zerodha_TEST01",
            user_id="TEST01",
            password="secret",
            totp_secret="JBSWY3DPEHPK3PXP",
            broker="zerodha",
            label="Tester",
            allocation_weight=0.5,
            avatar_url="data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        )
        save_accounts([acc])
        loaded = load_accounts()
        self.assertEqual(len(loaded), 1)
        self.assertEqual(loaded[0].avatar_url, "data:image/jpeg;base64,/9j/4AAQSkZJRg==")

    def test_phase2_preferences_and_phase3_snapshots_and_phase4_migration(self):
        import asyncio
        from types import SimpleNamespace
        from api.preferences import PreferencesPatchRequest, get_preferences, update_preferences
        from api.portfolio import _snapshot_or_persist
        from api.profile import load_raw_profiles_store, save_raw_profiles_store

        # Phase 2: Preferences API + RiskManager side effect
        from typing import Any, cast
        from fastapi import Request
        rm = RiskManager()
        req = cast(Request, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(risk_manager=rm))))

        res = asyncio.run(
            update_preferences(
                PreferencesPatchRequest(preferences={"vaultra_theme": "luxury", "multitrader_max_drawdown": "3.5"}),
                req,
            )
        )
        self.assertEqual(res["status"], "success")
        self.assertEqual(rm.max_daily_loss_pct, 3.5)
        self.assertEqual(RiskManager().max_daily_loss_pct, 3.5)

        got = asyncio.run(get_preferences(req))
        self.assertEqual(got["preferences"]["vaultra_theme"], "luxury")

        # Phase 3: Warm-start snapshot fallback
        live = [{"symbol": "ACE", "qty": 92}]
        self.assertEqual(_snapshot_or_persist("snapshot_holdings_test", live, True), live)
        self.assertEqual(_snapshot_or_persist("snapshot_holdings_test", [], False), live)

        # Phase 4: Profile persistence via state_db
        save_raw_profiles_store({"global": {"goal": "WEALTH", "risk_tolerance": "HIGH"}, "accounts": {}})
        loaded_prof = load_raw_profiles_store()
        self.assertEqual(loaded_prof["global"]["risk_tolerance"], "HIGH")


if __name__ == "__main__":
    unittest.main()
