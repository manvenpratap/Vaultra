import datetime
import os
import sys
import tempfile
import unittest

import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import state_db
from orchestrator.algo_scheduler import AlgoScheduler
from orchestrator.event_calendar import NSEEventCalendarEngine
from orchestrator.market_lab_bridge import build_data_factory_telemetry
from orchestrator.strategy_brain import add_brain_note, delete_brain_note, list_brain_notes


class TestArwazazQuantPipeline(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self._tmp.close()
        self._orig_db = state_db.STATE_DB_PATH
        state_db.STATE_DB_PATH = self._tmp.name
        state_db.init_db()

    def tearDown(self):
        state_db.STATE_DB_PATH = self._orig_db
        try:
            os.unlink(self._tmp.name)
        except OSError:
            pass

    def test_data_factory_telemetry_and_snapshot(self):
        dates = pd.date_range("2026-01-01", periods=10, freq="B")
        df = pd.DataFrame({
            "DATE": dates,
            "OPEN": [100.0 + i for i in range(10)],
            "HIGH": [101.0 + i for i in range(10)],
            "LOW": [99.0 + i for i in range(10)],
            "CLOSE": [100.5 + i for i in range(10)],
        })
        tel = build_data_factory_telemetry(df, symbol="RELIANCE", interval="1d")
        self.assertEqual(tel["symbol"], "RELIANCE")
        self.assertEqual(tel["rows_total"], 10)
        self.assertTrue(tel["snapshot_id"].startswith("#"))
        self.assertEqual(tel["quarantine_rows"], 0)
        self.assertEqual(tel["gates"]["gap_check"]["status"], "PASS")

    def test_strategy_brain_verdict_and_snapshot_filtering(self):
        note = add_brain_note(
            title="Test Gauntlet Note",
            thesis_markdown="Test thesis",
            strategy_id="ema_cross",
            symbol="TCS",
            verdict="KEPT",
            snapshot_id="#abc12345",
            failure_reasons=[],
        )
        try:
            kept = list_brain_notes(verdict="KEPT")
            self.assertTrue(any(n["id"] == note["id"] and n.get("snapshot_id") == "#abc12345" for n in kept))
        finally:
            delete_brain_note(note["id"])

    def test_algo_promotion_ladder_and_alpha_drift(self):
        sched = AlgoScheduler()
        blocked = sched.promote_tier("MICRO", human_approved=False)
        self.assertEqual(blocked["status"], "blocked")

        ok = sched.promote_tier("MICRO", human_approved=True)
        self.assertEqual(ok["status"], "success")
        self.assertEqual(ok["promotion_tier"], "MICRO")

        sched.paper_positions = [
            {"id": "P1", "status": "CLOSED", "realized_pnl": -500.0, "entry_price": 100.0, "qty": 10},
            {"id": "P2", "status": "CLOSED", "realized_pnl": -400.0, "entry_price": 100.0, "qty": 10},
            {"id": "P3", "status": "CLOSED", "realized_pnl": -300.0, "entry_price": 100.0, "qty": 10},
        ]
        drift = sched.compute_alpha_drift()
        self.assertEqual(drift["status"], "DRIFT_ALERT")
        self.assertTrue(drift["edge_decayed"])

        paused = sched.apply_drift_action("PAUSE_ENTRIES")
        self.assertTrue(paused["entries_paused"])

    def test_event_watcher_checklist(self):
        engine = NSEEventCalendarEngine()
        watcher = engine.get_active_event_watcher(symbol="NIFTY 50", live_spread_pct=0.22, feed_connected=True)
        self.assertEqual(watcher["status"], "success")
        self.assertEqual(watcher["checklist_total"], 5)
        self.assertGreaterEqual(watcher["checklist_passed"], 4)


if __name__ == "__main__":
    unittest.main()
