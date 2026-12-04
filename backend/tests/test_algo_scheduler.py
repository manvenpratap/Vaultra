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

    def test_live_preflight_strike_mpp_sl_and_spread_execution(self):
        """Verify fail-closed LIVE gate, ATM/spread contract selection, MPP limits, SL placement & short-first exit."""
        import datetime
        import sqlite3
        from zoneinfo import ZoneInfo
        import market_data.symbols as symbols
        from brokers.base import MarginInfo, Order, OrderResponse, Position
        from orchestrator.algo_scheduler import (
            AlgoScheduler,
            build_strategy_leg_specs,
            compute_mpp_limit_price,
            compute_sl_order_prices,
        )

        KOLKATA_TZ = ZoneInfo("Asia/Kolkata")
        today_cal = datetime.date.today()
        days_to_thu = (3 - today_cal.weekday()) % 7
        sim_date = today_cal + datetime.timedelta(days=days_to_thu or 7)
        nifty_exp = (sim_date + datetime.timedelta(days=5)).isoformat()
        sensex_exp = (sim_date + datetime.timedelta(days=2)).isoformat()
        test_db = os.path.join(self._tmp.name, "test_instruments.db")
        conn = sqlite3.connect(test_db)
        conn.execute(
            """
            CREATE TABLE instruments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                exchange TEXT NOT NULL,
                series TEXT,
                isin TEXT,
                expiry TEXT,
                lot_size INTEGER,
                strike REAL,
                tick_size REAL DEFAULT 0.05
            )
            """
        )
        conn.execute("CREATE VIRTUAL TABLE instruments_fts USING fts5(symbol, name, content='instruments', content_rowid='id')")
        conn.executemany(
            "INSERT INTO instruments (symbol, name, exchange, series, isin, expiry, lot_size, strike, tick_size) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?)",
            [
                ("NIFTY26D0825650CE", f"NIFTY 25650 CE ({nifty_exp})", "NFO", "CE", nifty_exp, 65, 25650.0, 0.05),
                ("NIFTY26D0825650PE", f"NIFTY 25650 PE ({nifty_exp})", "NFO", "PE", nifty_exp, 65, 25650.0, 0.05),
                ("NIFTY26D0825850CE", f"NIFTY 25850 CE ({nifty_exp})", "NFO", "CE", nifty_exp, 65, 25850.0, 0.05),
                ("SENSEX26D0383600CE", f"SENSEX 83600 CE ({sensex_exp})", "BFO", "CE", sensex_exp, 20, 83600.0, 0.05),
                ("SENSEX26D0384100CE", f"SENSEX 84100 CE ({sensex_exp})", "BFO", "CE", sensex_exp, 20, 84100.0, 0.05),
            ],
        )
        conn.commit()
        conn.close()

        orig_inst_db = symbols.DEFAULT_INSTRUMENTS_DB_PATH
        symbols.DEFAULT_INSTRUMENTS_DB_PATH = test_db
        try:
            # 1) Pure strike/spread/MPP/SL price unit assertions
            spread_legs = build_strategy_leg_specs(
                {"code": "IA-2", "index": "NIFTY", "dte": 2, "type": "Option Spread", "direction": "Bearish"},
                spot_price=25670.0,
                nifty_spread_width=200,
                today_date=sim_date,
                db_path=test_db,
            )
            self.assertEqual(len(spread_legs), 2)
            self.assertEqual(spread_legs[0]["role"], "HEDGE_WING")
            self.assertEqual(spread_legs[0]["tx_type"], "BUY")
            self.assertEqual(spread_legs[0]["contract"]["symbol"], "NIFTY26D0825850CE")
            self.assertEqual(spread_legs[1]["role"], "CORE_SHORT")
            self.assertEqual(spread_legs[1]["tx_type"], "SELL")
            self.assertEqual(spread_legs[1]["contract"]["symbol"], "NIFTY26D0825650CE")
            self.assertEqual(compute_mpp_limit_price(100.0, "BUY", 2.0, 0.05), 102.0)
            self.assertEqual(compute_mpp_limit_price(100.0, "SELL", 2.0, 0.05), 98.0)
            rev_tx, sl_trig, sl_lim = compute_sl_order_prices(200.0, "BUY", 30.0, 2.0, 0.05)
            self.assertEqual(rev_tx, "SELL")
            self.assertEqual(sl_trig, 140.0)
            self.assertLess(sl_lim, sl_trig)

            class DummyBroker:
                def __init__(self, account_id, authenticated=True, avail_cash=200000.0):
                    self.account_id = account_id
                    self.broker_name = "zerodha"
                    self.is_authenticated = authenticated
                    self.config = type("Cfg", (), {"user_id": account_id, "dev_mode": False})()
                    self.placed = []
                    self.cancelled = []
                    self.positions = []
                    self._avail_cash = avail_cash
                    self._oid = 0
                    self.reject_next = False

                async def get_ltp(self, syms):
                    out = {}
                    for s in syms:
                        clean = s.split(":")[-1]
                        if "NIFTY 50" in s:
                            out[s] = 25670.0
                            out["NIFTY 50"] = 25670.0
                        elif "SENSEX" in s and "CE" not in s and "PE" not in s:
                            out[s] = 83630.0
                            out["SENSEX"] = 83630.0
                        elif "25850CE" in clean:
                            out[clean] = 80.0
                            out[s] = 80.0
                        else:
                            out[clean] = 200.0
                            out[s] = 200.0
                    return out

                async def get_margins(self):
                    return MarginInfo(self._avail_cash, 0.0, 0.0, "zerodha", self.account_id)

                async def get_order_margins(self, orders):
                    return [{"option_premium": 13000.0, "total": 13000.0} for _ in orders]

                async def place_order(self, symbol, qty, tx_type, order_type, product, price=0.0, trigger_price=0.0, **kwargs):
                    self._oid += 1
                    oid = f"LIVE-{self.account_id}-{self._oid}"
                    if self.reject_next:
                        self.reject_next = False
                        return OrderResponse(order_id="", status="REJECTED", message="Margin shortfall")
                    self.placed.append({
                        "order_id": oid,
                        "symbol": symbol,
                        "qty": qty,
                        "tx_type": tx_type,
                        "order_type": order_type,
                        "price": price,
                        "trigger_price": trigger_price,
                        "live_only": kwargs.get("live_only"),
                    })
                    if order_type == "LIMIT":
                        signed_q = qty if tx_type == "BUY" else -qty
                        sym_clean = symbol.split(":")[-1]
                        existing = next((p for p in self.positions if p.symbol == sym_clean), None)
                        if existing:
                            existing.qty += signed_q
                        else:
                            self.positions.append(Position(sym_clean, signed_q, price or 200.0, price or 200.0, 0.0, product, "zerodha", self.account_id))
                    return OrderResponse(order_id=oid, status="COMPLETE", message="Submitted")

                async def get_order_book(self):
                    return [
                        Order(
                            order_id=p["order_id"],
                            symbol=p["symbol"],
                            tx_type=p["tx_type"],
                            qty=p["qty"],
                            price=p["price"],
                            status="COMPLETE",
                            broker="zerodha",
                            account_id=self.account_id,
                            timestamp=datetime.datetime.combine(sim_date, datetime.time(9, 20), tzinfo=KOLKATA_TZ),
                            order_type=p["order_type"],
                            average_price=200.0 if "25650" in p["symbol"] else 80.0,
                            filled_qty=p["qty"],
                        )
                        for p in self.placed
                    ]

                async def get_positions(self):
                    return [p for p in self.positions if p.qty != 0]

                async def cancel_order(self, order_id, **kwargs):
                    self.cancelled.append((order_id, kwargs.get("live_only")))
                    return True

            class DummyOrch:
                def __init__(self, clients):
                    self._clients = {c.account_id: c for c in clients}
                    self.session_orders = []

                @property
                def clients(self):
                    return list(self._clients.values())

                def get_clients(self, authenticated_only=False):
                    return [c for c in self.clients if not authenticated_only or c.is_authenticated]

                def get_client(self, acc_id):
                    return self._clients.get(acc_id)

                def persist_session_orders(self):
                    pass

            async def run_live_tests():
                # 2) Fail closed when target vault is unauthenticated or cash <= 0
                c_ok = DummyBroker("z_ok", authenticated=True, avail_cash=200000.0)
                c_bad = DummyBroker("z_bad", authenticated=False, avail_cash=200000.0)
                c_neg = DummyBroker("z_neg", authenticated=True, avail_cash=-89.9)
                sched = AlgoScheduler()
                sched.get_current_ist_time = lambda: datetime.datetime.combine(sim_date, datetime.time(9, 20, 5), tzinfo=KOLKATA_TZ)
                sched.set_orchestrator(DummyOrch([c_ok, c_bad, c_neg]))

                fam_bad = [
                    {"account_id": "z_ok", "user_id": "z_ok", "broker": "zerodha", "label": "Manv", "weight": 0.5},
                    {"account_id": "z_bad", "user_id": "z_bad", "broker": "upstox", "label": "Aryan", "weight": 0.5},
                ]
                strats = [
                    {"code": "IA-2", "name": "Nifty Spread", "index": "NIFTY", "day": "Thursday", "dte": 2, "type": "Option Spread", "direction": "Bearish", "lots": 1},
                    {"code": "IA-9", "name": "Nifty PE", "index": "NIFTY", "day": "Thursday", "dte": 2, "type": "Option Buying", "direction": "Bearish", "lots": 1},
                ]
                with self.assertRaises(ValueError) as ctx_auth:
                    await sched.arm_deployment(500000, "Balanced", "0%", "LIVE", "ALL_VAULTS", fam_bad, strats)
                self.assertIn("disconnected", str(ctx_auth.exception))

                fam_neg = [
                    {"account_id": "z_ok", "user_id": "z_ok", "broker": "zerodha", "label": "Manv", "weight": 0.5},
                    {"account_id": "z_neg", "user_id": "z_neg", "broker": "zerodha", "label": "Devendra", "weight": 0.5},
                ]
                with self.assertRaises(ValueError) as ctx_neg:
                    await sched.arm_deployment(500000, "Balanced", "0%", "LIVE", "ALL_VAULTS", fam_neg, strats)
                self.assertIn("insufficient free cash", str(ctx_neg.exception))

                # 3) Arm single healthy vault & block manual force=True in LIVE
                fam_good = [{"account_id": "z_ok", "user_id": "z_ok", "broker": "zerodha", "label": "Manv", "weight": 1.0}]
                await sched.arm_deployment(
                    500000,
                    "Balanced",
                    "0%",
                    "LIVE",
                    "z_ok",
                    fam_good,
                    strats,
                    risk_guards={"stop_loss_pct": 30.0, "mpp_protection_pct": 2.0, "nifty_spread_width_pts": 200},
                )
                with self.assertRaises(ValueError):
                    await sched.execute_trigger(force=True)

                # 4) Automated 09:20 IST dispatch: places MPP LIMIT entries (hedge-first for spread) + SL orders
                res = await sched.execute_trigger(force=False)
                self.assertEqual(res["status"], "EXECUTED")
                self.assertEqual(res["execution_mode"], "LIVE")
                # Expected placed: Spread wing BUY (limit) + SL SELL, Spread core SELL (limit) + SL BUY, PE BUY (limit) + SL SELL = 6 orders
                self.assertEqual(len(c_ok.placed), 6)
                self.assertEqual(c_ok.placed[0]["symbol"], "NFO:NIFTY26D0825850CE")
                self.assertEqual(c_ok.placed[0]["tx_type"], "BUY")
                self.assertEqual(c_ok.placed[0]["order_type"], "LIMIT")
                self.assertTrue(c_ok.placed[0]["live_only"])
                self.assertEqual(c_ok.placed[1]["order_type"], "SL")
                self.assertEqual(c_ok.placed[1]["tx_type"], "SELL")
                self.assertEqual(c_ok.placed[2]["symbol"], "NFO:NIFTY26D0825650CE")
                self.assertEqual(c_ok.placed[2]["tx_type"], "SELL")

                # 5) 15:15 IST square-off cancels pending SL orders FIRST, then exits SHORT legs BEFORE LONG legs
                sched.get_current_ist_time = lambda: datetime.datetime.combine(sim_date, datetime.time(15, 16, 0), tzinfo=KOLKATA_TZ)
                await sched._process_schedule_tick()
                self.assertEqual(len(c_ok.cancelled), 3)
                exit_orders = c_ok.placed[6:]
                self.assertEqual(exit_orders[0]["symbol"], "NFO:NIFTY26D0825650CE")  # short leg closed FIRST
                self.assertEqual(exit_orders[0]["tx_type"], "BUY")
                self.assertEqual(sum(1 for p in sched.live_positions if p.get("status") == "OPEN"), 0)

                # 6) Hedge-wing rejection aborts spread short leg (zero naked short)
                c_ok2 = DummyBroker("z_ok", authenticated=True, avail_cash=200000.0)
                c_ok2.reject_next = True
                sched2 = AlgoScheduler()
                sched2.get_current_ist_time = lambda: datetime.datetime.combine(sim_date, datetime.time(9, 20, 5), tzinfo=KOLKATA_TZ)
                sched2.set_orchestrator(DummyOrch([c_ok2]))
                await sched2.arm_deployment(500000, "Balanced", "0%", "LIVE", "z_ok", fam_good, [strats[0]])
                await sched2.execute_trigger(force=False)
                self.assertEqual(len(c_ok2.placed), 0)  # Short leg aborted when wing rejected
                sched2.stop_background_monitor()
                sched.stop_background_monitor()

            asyncio.run(run_live_tests())
        finally:
            symbols.DEFAULT_INSTRUMENTS_DB_PATH = orig_inst_db


if __name__ == "__main__":
    unittest.main()
