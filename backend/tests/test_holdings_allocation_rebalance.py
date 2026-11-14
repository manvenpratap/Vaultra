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
            {"account_id": "vault_alpha", "label": "Vault Alpha", "broker": "ZERODHA", "stock_value": 2500000.0, "mf_value": 3500000.0, "cash_balance": 100000.0}, # ₹60L holdings (75%)
            {"account_id": "vault_beta", "label": "Vault Beta", "broker": "UPSTOX", "stock_value": 20000.0, "mf_value": 640000.0, "cash_balance": 20000.0},     # ₹6.6L holdings (8.25%)
            {"account_id": "vault_gamma", "label": "Vault Gamma", "broker": "ZERODHA", "stock_value": 0.0, "mf_value": 1140000.0, "cash_balance": 0.0},         # ₹11.4L holdings (14.25%)
            {"account_id": "vault_delta", "label": "Vault Delta", "broker": "ZERODHA", "stock_value": 200000.0, "mf_value": 0.0, "cash_balance": 10000.0},     # ₹2.0L holdings (2.5%)
        ]
        
        # User sets custom rebalance targets: Vault Alpha: 50%, Vault Gamma: 25%, Vault Beta: 15%, Vault Delta: 10%
        account_targets = {
            "vault_alpha": 50.0,
            "vault_gamma": 25.0,
            "vault_beta": 15.0,
            "vault_delta": 10.0
        }

        target_alloc = {"equity": 60, "mutual_fund": 30, "cash": 10}
        current_alloc = {"total_value": 8130000.0, "equity": 33.5, "mutual_fund": 64.9, "cash": 1.6}
        stock_holdings = [
            {"symbol": "RELIANCE", "qty": 100, "current_price": 2500.0, "account_id": "vault_alpha"}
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
        
        # Vault Alpha holdings pct is ~75%, target is 50%, drift is ~25%
        self.assertIn("vault_alpha", sim)
        self.assertAlmostEqual(sim["vault_alpha"]["target"], 50.0, delta=0.5)
        self.assertGreater(sim["vault_alpha"]["current"], 70.0)
        self.assertGreater(sim["vault_alpha"]["drift"], 20.0)

        # Check account rebalancing actions are present
        acc_actions = [a for a in plan["actions"] if a.get("bucket") == "Vault Allocation"]
        self.assertGreaterEqual(len(acc_actions), 2)
        alpha_action = next((a for a in acc_actions if a["account_id"] == "vault_alpha"), None)
        self.assertIsNotNone(alpha_action)
        self.assertIn("Vault Alpha holds", alpha_action["rationale"])

        # Check plan statutory charges field is populated
        self.assertIn("total_statutory_charges", plan)
        self.assertIn("total_rebalance_value", plan)
        self.assertGreaterEqual(plan["total_rebalance_value"], 0.0)

        # Verify rebalance execution recording
        plan_record = {
            "plan_id": plan["plan_id"],
            "account_id": "ALL",
            "actions": plan["actions"],
            "execution_results": [{"status": "REALIGNED", "account_id": "vault_alpha"}]
        }
        self.engine.record_rebalance_execution(plan_record, "ALL")
        hist = self.engine.get_plan_history("ALL")
        self.assertGreaterEqual(len(hist), 1)

    def test_cas_parser_and_ingestion(self):
        from orchestrator.cas_parser import CASParser

        csv_content = """Scheme Name,Folio Number,ISIN,Units,NAV,Current Value,Invested Amount
Parag Parikh Flexi Cap Fund - Direct Plan - Growth,12498701/92,INF846K01EW2,1000.0,84.12,84120.0,60000.0
Mirae Asset Large & Midcap Fund - Regular Plan - Growth,98432104/11,INF769K01EY8,500.0,125.40,62700.0,50000.0
"""
        parser = CASParser()
        result = parser.parse_file(csv_content.encode("utf-8"), "cams_statement.csv")

        self.assertTrue(result["success"] if "success" in result else len(result["folios"]) > 0)
        self.assertEqual(len(result["folios"]), 2)
        
        direct_f = next(f for f in result["folios"] if not f["is_regular_plan"])
        regular_f = next(f for f in result["folios"] if f["is_regular_plan"])

        self.assertEqual(direct_f["plan_type"], "DIRECT")
        self.assertEqual(regular_f["plan_type"], "REGULAR")
        self.assertEqual(direct_f["annual_ter_drag_rupee"], 0.0)
        self.assertGreater(regular_f["annual_ter_drag_rupee"], 0.0)
        self.assertGreater(result["summary"]["annual_regular_ter_drag_rupee"], 0.0)

        # Ingestion test
        ingest_res = parser.ingest_folios(result["folios"], account_id="external_cas")
        self.assertTrue(ingest_res["success"])
        self.assertGreaterEqual(ingest_res["total_imported_active"], 2)

        # Deletion test
        del_res = parser.delete_folio("12498701/92")
        self.assertTrue(del_res)
        parser.delete_folio("98432104/11")

    def test_regular_to_direct_switch_engine(self):
        from orchestrator.regular_direct_switch_engine import RegularToDirectSwitchEngine

        engine = RegularToDirectSwitchEngine()

        # Test direct mapping
        direct_name, direct_isin = engine.find_direct_equivalent("HDFC Mid-Cap Opportunities Fund - Regular Plan - Growth")
        self.assertIn("Direct", direct_name)

        # Mock holdings with 1 mature holding (Tranche 1) and 1 recent holding with exit load (Tranche 2)
        mock_holdings = [
            {
                "fund_name": "Parag Parikh Flexi Cap Fund - Regular Growth",
                "folio": "FOLIO-101",
                "current_value": 200000.0,
                "invested_amount": 160000.0,
                "quantity": 2000.0,
                "last_nav": 100.0,
                "holding_days": 450,  # Mature: > 365 days, 0% exit load, LTCG = 40,000 (within 1.25L exemption)
                "is_regular_plan": True,
                "account_id": "external_cas"
            },
            {
                "fund_name": "Mirae Asset Midcap Fund - Regular Growth",
                "folio": "FOLIO-102",
                "current_value": 150000.0,
                "invested_amount": 130000.0,
                "quantity": 1000.0,
                "last_nav": 150.0,
                "holding_days": 180,  # Immature: <= 365 days, 1% exit load
                "is_regular_plan": True,
                "account_id": "external_cas"
            }
        ]

        scan = engine.scan_portfolio(mock_holdings, statutory_ltcg_exemption_utilized=0.0)
        self.assertTrue(scan["summary"]["has_regular_plans"])
        self.assertEqual(scan["summary"]["total_regular_schemes"], 2)
        self.assertGreater(scan["summary"]["total_annual_commission_leak"], 2000.0)

        # Tranche 1 check (Immediate Zero Tax)
        t1 = scan["tranches"]["tranche_1_immediate_zero_tax"]
        self.assertEqual(t1["count"], 1)
        self.assertEqual(t1["tax_incurred"], 0.0)
        self.assertEqual(t1["exit_load_incurred"], 0.0)

        # Tranche 2 check (Exit Load Cliff)
        t2 = scan["tranches"]["tranche_2_exit_load_maturing"]
        self.assertEqual(t2["count"], 1)
        self.assertGreater(t2["total_exit_load_if_switched_now"], 0.0)

        # Execute switch check
        res = engine.execute_switch(t1["items"])
        self.assertTrue(res["success"])
        self.assertEqual(res["total_schemes_switched"], 1)
        self.assertGreater(res["recurring_annual_commission_saved"], 0.0)

    def test_regular_direct_sip_sweep_engine(self):
        from orchestrator.regular_direct_switch_engine import RegularToDirectSwitchEngine

        engine = RegularToDirectSwitchEngine()

        mock_sips = [
            {
                "sip_id": "sip_reg_001",
                "fund_name": "Axis Small Cap Fund - Regular Plan - Growth",
                "tradingsymbol": "INF846K01111",
                "installment_amount": 10000.0,
                "frequency": "MONTHLY",
                "next_trigger_date": "2026-11-15",
                "status": "ACTIVE",
                "completed_installments": 12,
                "account_id": "zerodha_LV5439",
                "broker": "ZERODHA"
            },
            {
                "sip_id": "sip_dir_002",
                "fund_name": "Parag Parikh Flexi Cap Fund - Direct Plan - Growth",
                "tradingsymbol": "INF846K01EW2",
                "installment_amount": 15000.0,
                "frequency": "MONTHLY",
                "next_trigger_date": "2026-11-20",
                "status": "ACTIVE",
                "completed_installments": 8,
                "account_id": "zerodha_LV5439",
                "broker": "ZERODHA"
            }
        ]

        scan = engine.scan_active_sips(mock_sips, expected_cagr_pct=12.0)
        self.assertTrue(scan["summary"]["has_regular_sips"])
        self.assertEqual(scan["summary"]["total_regular_sips"], 1)
        self.assertEqual(scan["summary"]["total_monthly_regular_commitment"], 10000.0)
        self.assertGreater(scan["summary"]["total_annual_commission_leak"], 1000.0)
        self.assertGreater(scan["summary"]["total_10yr_compounded_leak"], 10000.0)

        sip_item = scan["sips"][0]
        self.assertEqual(sip_item["source_sip_id"], "sip_reg_001")
        self.assertIn("Direct", sip_item["direct_scheme_name"])
        self.assertEqual(sip_item["installment_day"], 15)

        # Test execute sweep
        sweep_res = engine.execute_sip_sweep(scan["sips"])
        self.assertTrue(sweep_res["success"])
        self.assertEqual(sweep_res["total_sips_migrated"], 1)
        self.assertEqual(sweep_res["monthly_commitment_swept"], 10000.0)
        self.assertGreater(sweep_res["recurring_annual_commission_saved"], 0.0)
        self.assertGreater(sweep_res["ten_year_projected_savings"], 0.0)
        self.assertTrue(sweep_res["migrated_sips"][0]["zero_duplicate_guarantee"])

    def test_regular_direct_tax_pairing_engine(self):
        from orchestrator.regular_direct_switch_engine import RegularToDirectSwitchEngine

        engine = RegularToDirectSwitchEngine()

        # Scheme with LTCG of ₹1,75,000 (Exceeds ₹1,25,000 exemption by ₹50,000 -> Tranche 3)
        mock_mf_holdings = [
            {
                "fund_name": "SBI Bluechip Fund - Regular Plan - Growth",
                "folio": "FOLIO-TR3-01",
                "current_value": 500000.0,
                "invested_amount": 325000.0,  # Gain = ₹1,75,000; Exemption = ₹1,25,000; Taxable = ₹50,000 (@ 12.5% = ₹6,250 tax)
                "quantity": 5000.0,
                "holding_days": 500,
                "is_regular_plan": True,
                "account_id": "zerodha_LV5439"
            }
        ]

        # Equity holding with ₹50,000 unrealized loss
        mock_equity_holdings = [
            {
                "symbol": "HDFCBANK",
                "tradingsymbol": "HDFCBANK",
                "qty": 50,
                "avg_price": 1700.0,
                "current_price": 700.0,
                "pnl": -50000.0,
                "holding_days": 180,
                "account_id": "zerodha_LV5439",
                "broker": "zerodha"
            }
        ]

        pairing = engine.pair_tranche3_with_tax_loss_harvesting(
            mock_mf_holdings,
            mock_equity_holdings,
            statutory_ltcg_exemption_utilized=0.0
        )

        self.assertEqual(pairing["statutory_tracker"]["annual_exemption_limit"], 125000.0)
        self.assertEqual(pairing["pairing_summary"]["total_tranche_3_schemes"], 1)
        self.assertEqual(pairing["pairing_summary"]["total_tranche_3_excess_gains"], 50000.0)
        self.assertEqual(pairing["pairing_summary"]["losses_allocated_to_offset"], 50000.0)
        self.assertEqual(pairing["pairing_summary"]["baseline_tax_liability"], 6250.0)
        self.assertEqual(pairing["pairing_summary"]["post_pairing_tax_liability"], 0.0)
        self.assertEqual(pairing["pairing_summary"]["total_tax_saved"], 6250.0)
        self.assertTrue(pairing["pairing_summary"]["zero_tax_switch_achieved"])
        self.assertTrue(pairing["pairing_summary"]["has_paired_opportunities"])

        paired_scheme = pairing["paired_schemes"][0]
        self.assertEqual(paired_scheme["folio_number"], "FOLIO-TR3-01")
        self.assertEqual(paired_scheme["remaining_taxable_gain"], 0.0)
        self.assertTrue(paired_scheme["can_switch_zero_tax"])
        self.assertEqual(paired_scheme["status"], "ZERO_TAX_PAIRING_ENABLED")

        # Check matched loss lot & proxy
        self.assertEqual(len(pairing["matched_loss_lots"]), 1)
        self.assertEqual(pairing["matched_loss_lots"][0]["symbol"], "HDFCBANK")
        self.assertEqual(pairing["matched_loss_lots"][0]["paired_proxy"], "ICICIBANK")

        # Test execute paired switch
        exec_res = engine.execute_paired_switch(
            schemes_to_switch=pairing["paired_schemes"],
            loss_lots_to_harvest=pairing["matched_loss_lots"],
            reenter_proxies=True
        )
        self.assertTrue(exec_res["success"])
        self.assertEqual(exec_res["harvesting_summary"]["equity_lots_harvested"], 1)
        self.assertEqual(exec_res["harvesting_summary"]["total_loss_harvested"], 50000.0)
        self.assertEqual(exec_res["net_tax_liability"], 0.0)

    def test_switch_reconciliation_engine(self):
        from orchestrator.regular_direct_switch_engine import RegularToDirectSwitchEngine
        engine = RegularToDirectSwitchEngine()

        # 1. Record a reconciliation batch
        batch = engine.record_reconciliation_batch(
            batch_type="FOLIO_SWITCH",
            items=[
                {
                    "scheme_name": "Mirae Asset Large Cap Fund - Regular Plan",
                    "direct_scheme_name": "Mirae Asset Large Cap Fund - Direct Plan - Growth",
                    "direct_isin": "INF769K01EZ5",
                    "quantity": 1250.5,
                    "current_value": 150000.0,
                    "annual_commission_savings": 1275.0
                }
            ],
            total_value=150000.0,
            annual_savings=1275.0,
            ten_year_savings=18487.5
        )

        self.assertTrue(batch["batch_id"].startswith("BATCH-"))
        self.assertEqual(batch["batch_type"], "FOLIO_SWITCH")
        self.assertEqual(batch["status"], "T+0_DISPATCHED")
        self.assertEqual(batch["total_value"], 150000.0)
        self.assertEqual(batch["annual_commission_saved"], 1275.0)

        # 2. Get reconciliation scorecard
        scorecard = engine.get_reconciliation_scorecard(live_mf_holdings=[])
        self.assertGreaterEqual(scorecard["total_batches"], 1)
        self.assertGreaterEqual(scorecard["total_capital_switched"], 150000.0)

        # 3. Force verify batch settlement
        verify_res = engine.verify_batch_settlement(batch["batch_id"])
        self.assertTrue(verify_res["success"])
        self.assertEqual(verify_res["batch"]["status"], "SETTLED_VERIFIED")
        self.assertEqual(verify_res["batch"]["verification_details"]["verified_schemes_count"], 1)
        self.assertEqual(verify_res["batch"]["verification_details"]["verified_units"], 1250.5)

        # 4. Verify scorecard reflects settled state
        updated_scorecard = engine.get_reconciliation_scorecard(live_mf_holdings=[])
        self.assertGreaterEqual(updated_scorecard["settled_batches"], 1)
        self.assertGreaterEqual(updated_scorecard["total_capital_settled"], 150000.0)
        self.assertGreaterEqual(updated_scorecard["total_annual_savings_realized"], 1275.0)

if __name__ == "__main__":
    unittest.main()
