import sys
import os
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from orchestrator.wealth_engine import WealthEngine

class TestHoldingsAllocationRebalance(unittest.TestCase):
    def setUp(self):
        self.engine = WealthEngine()

    def test_consolidated_account_rebalance_drift(self):
        # 4 accounts with distinct holdings
        accounts_data = [
            {"account_id": "zerodha_manv", "label": "Manv", "broker": "ZERODHA", "stock_value": 2500000.0, "mf_value": 3500000.0, "cash_balance": 100000.0}, # ₹60L holdings (75%)
            {"account_id": "upstox_nitu", "label": "Nitu", "broker": "UPSTOX", "stock_value": 20000.0, "mf_value": 640000.0, "cash_balance": 20000.0},     # ₹6.6L holdings (8.25%)
            {"account_id": "zerodha_dps", "label": "DPS", "broker": "ZERODHA", "stock_value": 0.0, "mf_value": 1140000.0, "cash_balance": 0.0},             # ₹11.4L holdings (14.25%)
            {"account_id": "zerodha_minu", "label": "Minu", "broker": "ZERODHA", "stock_value": 200000.0, "mf_value": 0.0, "cash_balance": 10000.0},         # ₹2.0L holdings (2.5%)
        ]
        
        # User sets custom rebalance targets: Manv: 50%, DPS: 25%, Nitu: 15%, Minu: 10%
        account_targets = {
            "zerodha_manv": 50.0,
            "zerodha_dps": 25.0,
            "upstox_nitu": 15.0,
            "zerodha_minu": 10.0
        }

        target_alloc = {"equity": 60, "mutual_fund": 30, "cash": 10}
        current_alloc = {"total_value": 8130000.0, "equity": 33.5, "mutual_fund": 64.9, "cash": 1.6}
        stock_holdings = [
            {"symbol": "RELIANCE", "qty": 100, "current_price": 2500.0, "account_id": "zerodha_manv"}
        ]
        mf_holdings = []
        summary = {"total_value": 8130000.0}

        plan = self.engine.generate_rebalance_plan(
            target_alloc=target_alloc,
            current_alloc=current_alloc,
            stock_holdings=stock_holdings,
            mf_holdings=mf_holdings,
            summary=summary,
            account_id="ALL",
            mode="TACTICAL",
            account_targets=account_targets,
            accounts_data=accounts_data
        )

        self.assertIsNotNone(plan)
        self.assertIn("account_simulation", plan)
        sim = {item["account_id"]: item for item in plan["account_simulation"]}
        
        # Manv holdings pct is ~75%, target is 50%, drift is ~25%
        self.assertIn("zerodha_manv", sim)
        self.assertAlmostEqual(sim["zerodha_manv"]["target"], 50.0, delta=0.5)
        self.assertGreater(sim["zerodha_manv"]["current"], 70.0)
        self.assertGreater(sim["zerodha_manv"]["drift"], 20.0)

        # Check account rebalancing actions are present
        acc_actions = [a for a in plan["actions"] if a.get("bucket") == "Vault Allocation"]
        self.assertGreaterEqual(len(acc_actions), 2)
        manv_action = next((a for a in acc_actions if a["account_id"] == "zerodha_manv"), None)
        self.assertIsNotNone(manv_action)
        self.assertIn("Manv holds", manv_action["rationale"])

if __name__ == "__main__":
    unittest.main()
