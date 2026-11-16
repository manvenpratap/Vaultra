"""Unit tests for Phase 6: 2026 Dalal Street Trading Costs & Event Risk Calendar."""
from __future__ import annotations
import unittest
from datetime import date
from orchestrator.statutory_costs import (
    DalalStreetChargesEngine, 
    calculate_indian_statutory_costs,
    STT_FUTURES_SELL,
    STT_OPTIONS_SELL
)
from orchestrator.event_calendar import NSEEventCalendarEngine


class TestDalalStreetCharges2026(unittest.TestCase):
    """Verifies April 2026 statutory cost schedules and multi-broker comparison."""

    def test_april_2026_stt_rates(self):
        # 1. Futures STT (0.02% on sell side)
        fut_res = DalalStreetChargesEngine.calculate_roundtrip(
            segment="futures",
            buy_price=25000.0,
            sell_price=25200.0,
            qty=25,  # 1 Nifty lot, buy 6,25,000, sell 6,30,000
            broker_id="zerodha"
        )
        expected_fut_stt = round(630000.0 * STT_FUTURES_SELL)  # 0.02% = ₹126
        self.assertEqual(fut_res["stt"], expected_fut_stt)
        self.assertGreater(fut_res["breakeven_points"], 0.0)
        self.assertGreater(fut_res["net_pnl"], 0.0)

        # 2. Options STT (0.1% on sell side premium)
        opt_res = DalalStreetChargesEngine.calculate_roundtrip(
            segment="options",
            buy_price=100.0,
            sell_price=150.0,
            qty=100,  # buy 10,000, sell 15,000
            broker_id="zerodha"
        )
        expected_opt_stt = round(15000.0 * STT_OPTIONS_SELL)  # 0.1% = ₹15
        self.assertEqual(opt_res["stt"], expected_opt_stt)
        self.assertGreater(opt_res["breakeven_points"], 0.0)

    def test_multi_broker_comparison(self):
        comp = DalalStreetChargesEngine.compare_all_brokers(
            segment="delivery",
            buy_price=1000.0,
            sell_price=1050.0,
            qty=100  # buy 1,00,000, sell 1,05,000
        )
        self.assertIn("brokers", comp)
        self.assertEqual(len(comp["brokers"]), 5)
        self.assertIn("zerodha", comp["brokers"])
        self.assertIn("groww", comp["brokers"])
        self.assertIn("angelone", comp["brokers"])
        self.assertIn("upstox", comp["brokers"])
        self.assertIn("dhan", comp["brokers"])

        self.assertIn("cheapest_broker", comp)
        self.assertGreater(comp["savings_vs_most_expensive"], 0.0)

        # Verify Zerodha has ₹0 delivery brokerage
        self.assertEqual(comp["brokers"]["zerodha"]["brokerage"], 0.0)
        # Verify Upstox has DP charges
        self.assertGreater(comp["brokers"]["upstox"]["dp_charges"], 0.0)


class TestNSEEventCalendar(unittest.TestCase):
    """Verifies market holidays, Tuesday/Thursday expiry holiday shifts, and macro calendar."""

    def setUp(self):
        self.calendar = NSEEventCalendarEngine()

    def test_holiday_detection(self):
        # 2026-01-26 is Republic Day
        rep_day = date(2026, 1, 26)
        self.assertTrue(self.calendar.is_trading_holiday(rep_day))
        self.assertEqual(self.calendar.get_holiday_reason(rep_day), "Republic Day")

        # Regular trading day
        reg_day = date(2026, 1, 27)  # Tuesday
        self.assertFalse(self.calendar.is_trading_holiday(reg_day))

    def test_tuesday_expiry_holiday_shift(self):
        # 2026-02-17 is Mahashivratri (Tuesday!)
        # FinNifty weekly expiry normally falls on Tuesday, but must shift to Monday 2026-02-16
        tue_holiday = date(2026, 2, 17)
        self.assertTrue(self.calendar.is_trading_holiday(tue_holiday))

        # Anchor date: Sunday before Mahashivratri
        anchor = date(2026, 2, 15)
        resolved = self.calendar.resolve_weekly_expiry(target_weekday=1, anchor_date=anchor)
        self.assertEqual(resolved["nominal_date"], "2026-02-17")
        self.assertTrue(resolved["is_shifted"])
        self.assertEqual(resolved["effective_date"], "2026-02-16")  # Shifted to Monday
        self.assertIn("Mahashivratri", str(resolved["shift_reason"]))

    def test_holding_collision_detector(self):
        # Holding across RBI MPC decision on 2026-02-06
        collision = self.calendar.detect_holding_collision(
            symbol="HDFCBANK.NS",
            entry_date=date(2026, 2, 3),
            holding_days=7
        )
        self.assertTrue(collision["has_collision"])
        self.assertTrue(collision["has_high_impact_collision"])
        self.assertGreater(collision["collision_count"], 0)

    def test_calendar_report(self):
        report = self.calendar.generate_calendar_report(anchor_date=date(2026, 2, 1))
        self.assertIn("risk_level", report)
        self.assertIn("upcoming_events", report)
        self.assertIn("weekly_expiries", report)
        self.assertEqual(len(report["weekly_expiries"]), 5)


def run_tests():
    print("=" * 55)
    print("RUNNING PHASE 6 2026 STATUTORY COSTS & EVENT CALENDAR")
    print("=" * 55)
    suite = unittest.TestSuite()
    suite.addTest(unittest.defaultTestLoader.loadTestsFromTestCase(TestDalalStreetCharges2026))
    suite.addTest(unittest.defaultTestLoader.loadTestsFromTestCase(TestNSEEventCalendar))
    runner = unittest.TextTestRunner(verbosity=2)
    res = runner.run(suite)
    if not res.wasSuccessful():
        raise SystemExit(1)
    print("ALL PHASE 6 TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    run_tests()
