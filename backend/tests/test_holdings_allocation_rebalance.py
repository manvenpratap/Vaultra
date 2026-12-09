import sys
import os
import tempfile
import unittest
from typing import Any

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from orchestrator.wealth_engine import WealthEngine
from orchestrator.banking_compliance_sieve import BankingComplianceSieve
from orchestrator.iepf_recovery_concierge import IepfRecoveryConcierge
import orchestrator.regular_direct_switch_engine as rdse

class TestHoldingsAllocationRebalance(unittest.TestCase):
    def setUp(self):
        self.engine = WealthEngine()
        self._temp_ledger = tempfile.NamedTemporaryFile(delete=False, suffix=".json")
        self._temp_ledger.write(b"[]")
        self._temp_ledger.close()
        self._orig_ledger = rdse.RECONCILIATION_LEDGER_FILE
        rdse.RECONCILIATION_LEDGER_FILE = self._temp_ledger.name

    def tearDown(self):
        rdse.RECONCILIATION_LEDGER_FILE = self._orig_ledger
        if os.path.exists(self._temp_ledger.name):
            try:
                os.remove(self._temp_ledger.name)
            except OSError:
                pass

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
        assert alpha_action is not None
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

    def test_schedule_112a_tax_exporter(self):
        from orchestrator.schedule_112a_tax_exporter import Schedule112ATaxExporter

        mock_trades = [
            # 1. Grandfathered LTCG (Acquired before Feb 1, 2018)
            {
                "trade_id": "TRD-GRAND-01",
                "tradingsymbol": "RELIANCE",
                "tx_type": "BUY",
                "quantity": 100,
                "price": 350.0,
                "trade_date": "2017-06-15",
                "broker": "zerodha",
                "account_id": "zerodha_LV5439"
            },
            {
                "trade_id": "TRD-GRAND-SELL",
                "tradingsymbol": "RELIANCE",
                "tx_type": "SELL",
                "quantity": 100,
                "price": 1400.0,
                "trade_date": "2024-08-20",  # Falls in Q2 (16-Jun to 15-Sep)
                "broker": "zerodha",
                "account_id": "zerodha_LV5439"
            },

            # 2. Modern LTCG (Acquired after Feb 1, 2018, held > 365 days)
            {
                "trade_id": "TRD-MOD-01",
                "tradingsymbol": "TCS",
                "tx_type": "BUY",
                "quantity": 50,
                "price": 3200.0,
                "trade_date": "2022-03-10",
                "broker": "zerodha",
                "account_id": "zerodha_EOF450"
            },
            {
                "trade_id": "TRD-MOD-SELL",
                "tradingsymbol": "TCS",
                "tx_type": "SELL",
                "quantity": 50,
                "price": 4000.0,
                "trade_date": "2024-11-10",  # Falls in Q3 (16-Sep to 15-Dec)
                "broker": "zerodha",
                "account_id": "zerodha_EOF450"
            },

            # 3. Short-term STCG Section 111A (Held <= 365 days)
            {
                "trade_id": "TRD-STCG-01",
                "tradingsymbol": "INFY",
                "tx_type": "BUY",
                "quantity": 80,
                "price": 1500.0,
                "trade_date": "2024-05-10",
                "broker": "zerodha",
                "account_id": "zerodha_RNC766"
            },
            {
                "trade_id": "TRD-STCG-SELL",
                "tradingsymbol": "INFY",
                "tx_type": "SELL",
                "quantity": 80,
                "price": 1800.0,
                "trade_date": "2024-09-05",  # Falls in Q2
                "broker": "zerodha",
                "account_id": "zerodha_RNC766"
            }
        ]

        exporter = Schedule112ATaxExporter(mock_trades)
        res = exporter.compute_itr_schedules(mock_trades, financial_year="2024-25")

        # Basic summaries
        self.assertEqual(res["financial_year"], "2024-25")
        self.assertEqual(res["assessment_year"], "2025-26")
        self.assertEqual(res["summary"]["total_ltcg_lots_112a"], 2)
        self.assertEqual(res["summary"]["total_stcg_lots_111a"], 1)
        self.assertEqual(res["summary"]["grandfathering_applied_count"], 1)

        # Verify Grandfathering under Section 55(2)(ac)
        grand_row = next(r for r in res["schedule_112a"] if r["share_unit_name"] == "RELIANCE")
        self.assertTrue(grand_row["acquired_before_feb2018"])
        self.assertEqual(grand_row["fair_market_value_31jan2018_per_unit"], 480.0)
        self.assertEqual(grand_row["total_fair_market_value"], 48000.0)
        # Cost adjusted to FMV (480.0 * 100 = 48000.0) instead of original 35000.0!
        self.assertEqual(grand_row["cost_of_acquisition_grandfathered"], 48000.0)
        self.assertEqual(grand_row["grandfathering_status"], "GRANDFATHERED_SEC_55_2_AC")
        # Gain is based on grandfathered cost: ~140,000 - expenses - 48,000 = ~91,832
        self.assertAlmostEqual(grand_row["capital_gain_112a"], 91832.0, delta=200.0)

        # Verify Post-2018 LTCG Row
        post_row = next(r for r in res["schedule_112a"] if r["share_unit_name"] == "TCS")
        self.assertFalse(post_row["acquired_before_feb2018"])
        self.assertEqual(post_row["cost_of_acquisition_grandfathered"], 160000.0)
        self.assertEqual(post_row["grandfathering_status"], "POST_2018_ACQUISITION")

        # Verify Schedule 111A STCG Row
        stcg_row = res["schedule_111a"][0]
        self.assertEqual(stcg_row["share_unit_name"], "INFY")
        self.assertEqual(stcg_row["tax_rate_pct"], 20.0)
        # Gain is ~ (1800 - 1500) * 80 = 24,000 - expenses
        self.assertAlmostEqual(stcg_row["capital_gain_111a"], 23827.0, delta=200.0)
        self.assertAlmostEqual(stcg_row["estimated_stcg_tax"], 4765.0, delta=100.0)

        # Verify Multi-Taxpayer Exemption Split (3 distinct family taxpayers)
        self.assertEqual(len(res["taxpayer_breakdown"]), 3)
        tp_manv = next(t for t in res["taxpayer_breakdown"] if "Manvendra" in t["taxpayer_name"])
        self.assertEqual(tp_manv["pan"], "ABCDE1234F")
        # Since Manvendra's gain was ~91,832, it's 100% sheltered by his ₹1,25,000 personal limit!
        self.assertEqual(tp_manv["taxable_ltcg_112a"], 0.0)
        self.assertEqual(tp_manv["tax_on_ltcg_112a"], 0.0)

        # Verify Section 234C Advance Tax Schedule (4 quarters)
        self.assertEqual(len(res["advance_tax_schedule"]), 5)
        q2 = next(q for q in res["advance_tax_schedule"] if "Q2" in q["installment"])
        self.assertGreater(q2["realized_ltcg"], 0.0)

        # Verify CSV export generation
        csv_112a = exporter.generate_schedule_112a_csv(res["schedule_112a"])
        self.assertIn("ISIN Code,Name of the Share/Unit", csv_112a)
        self.assertIn("RELIANCE", csv_112a)
        self.assertIn("INE002A01018", csv_112a)
        self.assertIn("Grandfathered", csv_112a)
        self.assertIn("YES", csv_112a)

        csv_111a = exporter.generate_schedule_111a_csv(res["schedule_111a"])
        self.assertIn("ISIN Code,Name of Share/Unit", csv_111a)
        self.assertIn("INFY", csv_111a)

    def test_ais_tax_reconciler(self):
        """Validates AIS & Form 26AS Tax Invariant Cross-Reconciliation Engine."""
        from orchestrator.ais_tax_reconciler import AisTaxReconciler

        sample_trades = [
            {"account_id": "zerodha_LV5439", "symbol": "TCS", "tx_type": "BUY", "qty": 100, "price": 3500.0, "order_timestamp": "2024-06-10"},
            {"account_id": "zerodha_LV5439", "symbol": "TCS", "tx_type": "SELL", "qty": 100, "price": 3824.0, "order_timestamp": "2024-09-15"},
            {"account_id": "upstox_647313", "symbol": "RELIANCE", "tx_type": "BUY", "qty": 50, "price": 2400.0, "order_timestamp": "2024-05-12"},
            {"account_id": "upstox_647313", "symbol": "RELIANCE", "tx_type": "SELL", "qty": 50, "price": 1910.0, "order_timestamp": "2024-08-20"},
        ]
        sample_dividends = [
            {"symbol": "TCS", "annual_dividend_payout": 2800.0, "tds_amount": 280.0},
            {"symbol": "RELIANCE", "annual_dividend_payout": 2700.0, "tds_amount": 270.0},
            {"symbol": "COALINDIA", "annual_dividend_payout": 2550.0, "tds_amount": 255.0},
            {"symbol": "INFY", "annual_dividend_payout": 1800.0, "tds_amount": 180.0},
        ]

        reconciler = AisTaxReconciler(trades=sample_trades, dividend_records=sample_dividends)
        sample_ais = reconciler.generate_sample_ais(financial_year="2024-25")

        self.assertIn("taxpayerInfo", sample_ais)
        self.assertIn("tdsDetails", sample_ais)
        self.assertIn("sftDetails", sample_ais)
        self.assertEqual(sample_ais["taxpayerInfo"]["pan"], "ABCDE1234F")

        # Run full reconciliation
        res = reconciler.reconcile(ais_document=sample_ais, financial_year="2024-25")
        self.assertEqual(res["status"], "success")

        # Verify Audit Readiness Score
        audit = res["audit_readiness"]
        self.assertGreaterEqual(audit["score_pct"], 70.0)
        self.assertIn(audit["rating"], ["AUDIT_READY", "ACTION_REQUIRED"])
        self.assertGreater(audit["total_items_checked"], 5)
        self.assertGreater(audit["matched_count"], 0)

        # Verify Discrepancy Matrix Invariants
        matrix = res["discrepancy_matrix"]
        tcs_item = next(m for m in matrix if m["instrument_symbol"] == "TCS")
        self.assertEqual(tcs_item["status"], "MATCHED")
        self.assertEqual(tcs_item["variance"], 0.0)
        self.assertEqual(tcs_item["tax_credit_variance"], 0.0)

        # Verify Uncredited TDS detection (INFY Q4 has uncredited TDS in sample)
        infy_item = next(m for m in matrix if m["instrument_symbol"] == "INFY")
        self.assertEqual(infy_item["status"], "TDS_UNCREDITED")
        self.assertEqual(infy_item["severity"], "WARNING")
        self.assertIn("deposited", infy_item["action_advice"])

        # Verify SFT Turnover Matching
        sft_sell = next(m for m in matrix if m["category"] == "SFT_018_SALE")
        self.assertIn(sft_sell["status"], ["MATCHED", "AMOUNT_MISMATCH"])
        self.assertGreater(sft_sell["ais_value"], 0.0)

        # Verify Actionable ITR Guidance
        self.assertGreaterEqual(len(res["itr_actions"]), 3)
        self.assertTrue(any("Dividend TDS" in a["title"] for a in res["itr_actions"]))

        # Verify CSV export
        csv_report = reconciler.generate_audit_csv(matrix)
        self.assertIn("Category,Entity Name,Entity ID (TAN/PAN)", csv_report)
        self.assertIn("TCS", csv_report)
        self.assertIn("MATCHED", csv_report)

    def test_unified_tax_pack_zip_and_html(self):
        """Validates Comprehensive CA Tax Audit & Filing Pack (ZIP) and Executive HTML Report."""
        import zipfile
        import io
        import json
        from orchestrator.schedule_112a_tax_exporter import Schedule112ATaxExporter
        from orchestrator.ais_tax_reconciler import AisTaxReconciler

        sample_trades = [
            {"account_id": "zerodha_LV5439", "symbol": "RELIANCE", "tx_type": "BUY", "qty": 100, "price": 300.0, "order_timestamp": "2017-05-10"},
            {"account_id": "zerodha_LV5439", "symbol": "RELIANCE", "tx_type": "SELL", "qty": 100, "price": 1400.0, "order_timestamp": "2024-08-15"},
            {"account_id": "zerodha_EOF450", "symbol": "INFY", "tx_type": "BUY", "qty": 80, "price": 1500.0, "order_timestamp": "2024-05-10"},
            {"account_id": "zerodha_EOF450", "symbol": "INFY", "tx_type": "SELL", "qty": 80, "price": 1800.0, "order_timestamp": "2024-09-12"},
        ]

        exporter = Schedule112ATaxExporter(sample_trades)
        sched_res = exporter.compute_itr_schedules(financial_year="2024-25")

        # 1. Advance Tax CSV
        adv_csv = exporter.generate_advance_tax_csv(sched_res["advance_tax_schedule"])
        self.assertIn("Installment Quarter,Statutory Due Date", adv_csv)
        self.assertIn("Q1 (Up to 15-Jun)", adv_csv)
        self.assertIn("Section 234C", adv_csv)

        # 2. Executive HTML Summary
        ais_reconciler = AisTaxReconciler(trades=sample_trades)
        ais_res = ais_reconciler.reconcile(financial_year="2024-25")

        html_summary = exporter.generate_executive_summary_html(sched_res, ais_res)
        self.assertIn("<!DOCTYPE html>", html_summary)
        self.assertIn("Comprehensive Tax Audit & ITR Statement", html_summary)
        self.assertIn("Manvendra Pratap Singh", html_summary)
        self.assertIn("ABCDE1234F", html_summary)
        self.assertIn("Section 234C 4-Quarter Advance Tax Liability Calendar", html_summary)
        self.assertIn("AIS & Form 26AS Tax Invariant Verification", html_summary)

        # 3. Comprehensive ZIP Archive
        zip_bytes = exporter.generate_unified_tax_pack_zip(sched_res, ais_res)
        self.assertIsInstance(zip_bytes, bytes)
        self.assertGreater(len(zip_bytes), 1000)

        # Open and inspect the ZIP archive in memory
        with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
            file_names = zf.namelist()
            self.assertIn("01_ITR_Schedule_112A_LTCG_FY_2024-25.csv", file_names)
            self.assertIn("02_ITR_Schedule_111A_STCG_FY_2024-25.csv", file_names)
            self.assertIn("03_Section_234C_Advance_Tax_Schedule_FY_2024-25.csv", file_names)
            self.assertIn("04_AIS_26AS_Reconciliation_Matrix_FY_2024-25.csv", file_names)
            self.assertIn("05_Multi_Taxpayer_Family_Summary_FY_2024-25.json", file_names)
            self.assertIn("06_Tax_Audit_Executive_Summary_FY_2024-25.html", file_names)
            self.assertIn("README_CA_FILING_INSTRUCTIONS.txt", file_names)

            # Check uncompressed content
            readme = zf.read("README_CA_FILING_INSTRUCTIONS.txt").decode("utf-8")
            self.assertIn("MULTITRADER COMPREHENSIVE TAX AUDIT", readme)
            self.assertIn("Section 55(2)(ac) grandfathering", readme)

            parsed_family_json = json.loads(zf.read("05_Multi_Taxpayer_Family_Summary_FY_2024-25.json").decode("utf-8"))
            self.assertEqual(parsed_family_json["financial_year"], "2024-25")
            self.assertGreaterEqual(len(parsed_family_json["taxpayer_breakdown"]), 2)

    def test_tax_audit_vault_manager(self):
        """Validates Tax Audit Vault persistent storage, SHA-256 integrity, and sign-offs."""
        import tempfile
        from orchestrator.tax_audit_vault import TaxAuditVaultManager

        with tempfile.TemporaryDirectory() as temp_vault_dir:
            vault = TaxAuditVaultManager(vault_dir=temp_vault_dir)

            # Test archiving a pack
            dummy_zip = b"PK\x03\x04MultiTraderDummyZipPayloadForAuditTesting12345"
            entry = vault.archive_tax_pack(
                financial_year="2024-25",
                account_id="ALL",
                zip_bytes=dummy_zip,
                metadata={
                    "total_gross_gains": 125000.0,
                    "total_tax_payable": 0.0,
                    "ais_readiness_score": 98.5,
                }
            )

            self.assertTrue(entry["archive_id"].startswith("VAULT-2024-25"))
            self.assertEqual(entry["financial_year"], "2024-25")
            self.assertEqual(len(entry["sha256_checksum"]), 64)

            # Test listing
            packs = vault.list_archived_packs()
            self.assertEqual(len(packs), 1)
            self.assertEqual(packs[0]["archive_id"], entry["archive_id"])

            # Test retrieval
            pack = vault.get_archived_pack(entry["archive_id"])
            self.assertIsNotNone(pack)
            assert pack is not None
            meta, data = pack
            self.assertEqual(data, dummy_zip)

            # Test cryptographic integrity check
            verify_res = vault.verify_pack_integrity(entry["archive_id"])
            self.assertTrue(verify_res["verified"])
            self.assertEqual(verify_res["status"], "TAMPER_FREE_VERIFIED")

            # Test sign-off
            signed = vault.sign_off_pack(entry["archive_id"], note="Verified by Senior Partner CA", signed_by="M. P. Singh & Co.")
            self.assertIsNotNone(signed)
            assert signed is not None
            self.assertEqual(signed["sign_off_note"], "Verified by Senior Partner CA")
            self.assertEqual(signed["sign_off_by"], "M. P. Singh & Co.")
            self.assertTrue(signed["is_signed_off"])

    def test_advance_tax_tracker(self):
        """Validates ITNS 280 challan management and Section 234C / 234B advance tax compliance."""
        import tempfile
        from orchestrator.advance_tax_tracker import AdvanceTaxTracker

        with tempfile.TemporaryDirectory() as temp_dir:
            temp_file = os.path.join(temp_dir, "test_challans.json")
            tracker = AdvanceTaxTracker(data_file=temp_file, seed_defaults=False)

            # 1. Log ITNS 280 Challan
            ch1 = tracker.log_challan({
                "financial_year": "2024-25",
                "taxpayer_pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "bsr_code": "0510012",
                "challan_no": "04218",
                "tender_date": "2024-06-12",
                "amount_paid": 6000.0,
                "bank_name": "HDFC Bank Ltd",
                "quarter": "Q1",
            })
            self.assertEqual(ch1["amount_paid"], 6000.0)
            self.assertEqual(ch1["quarter"], "Q1")

            # 2. List Challans
            all_ch = tracker.list_challans(financial_year="2024-25")
            self.assertEqual(len(all_ch), 1)

            # 3. Compute Compliance (Total tax = ₹30,000)
            # Q1 required: 15% of 30,000 = ₹4,500. Paid: ₹6,000 -> Fully paid, 0 interest!
            compliance = tracker.compute_compliance(
                financial_year="2024-25",
                total_tax_payable=30000.0,
                pan="ABCDE1234F",
            )
            self.assertEqual(compliance["status"], "success")
            self.assertTrue(compliance["summary"]["is_section_208_applicable"])
            self.assertEqual(compliance["summary"]["total_advance_tax_paid"], 6000.0)

            q1_inst = next(q for q in compliance["installments"] if q["quarter"] == "Q1")
            self.assertEqual(q1_inst["status"], "FULLY_PAID")
            self.assertEqual(q1_inst["interest_234c"], 0.0)

            # 4. Delete Challan
            deleted = tracker.delete_challan(ch1["challan_id"])
            self.assertTrue(deleted)
            self.assertEqual(len(tracker.list_challans(financial_year="2024-25")), 0)

    def test_tax_deduction_optimizer(self):
        """Validates Section 80C/80D headroom, 3-year ELSS lock-in calendar, and regime comparison."""
        import tempfile
        from datetime import date
        from orchestrator.tax_deduction_optimizer import TaxDeductionOptimizer

        with tempfile.TemporaryDirectory() as temp_dir:
            temp_file = os.path.join(temp_dir, "test_deductions.json")
            optimizer = TaxDeductionOptimizer(data_path=temp_file, seed_defaults=False)

            # 1. Add Deduction Receipts
            e1 = optimizer.add_deduction_entry({
                "financial_year": "2024-25",
                "section": "80C",
                "category": "EPF",
                "description": "EPF Employee Contribution",
                "amount": 50000.0,
                "taxpayer_pan": "ABCDE1234F"
            })
            optimizer.add_deduction_entry({
                "financial_year": "2024-25",
                "section": "80C",
                "category": "PPF",
                "description": "SBI PPF Account",
                "amount": 50000.0,
                "taxpayer_pan": "ABCDE1234F"
            })
            optimizer.add_deduction_entry({
                "financial_year": "2024-25",
                "section": "80CCD_1B",
                "category": "NPS_TIER_1",
                "description": "NPS Voluntary Tier-1 Contribution",
                "amount": 50000.0,
                "taxpayer_pan": "ABCDE1234F"
            })
            optimizer.add_deduction_entry({
                "financial_year": "2024-25",
                "section": "80D",
                "category": "HEALTH_INSURANCE_SELF",
                "description": "Family Health Cover",
                "amount": 20000.0,
                "taxpayer_pan": "ABCDE1234F"
            })

            # 2. Add ELSS Lots directly for lock-in test
            data = optimizer._load_data()
            data["elss_lots"] = [
                {
                    "lot_id": "TEST-ELSS-OLD",
                    "scheme_name": "Mirae Asset ELSS Tax Saver Fund - Direct Plan - Growth",
                    "isin": "INF767K01037",
                    "purchase_date": "2021-02-10",
                    "purchase_nav": 25.0,
                    "units": 1000.0,
                    "invested_amount": 25000.0,
                    "current_nav": 48.0,
                    "taxpayer_pan": "ABCDE1234F"
                },
                {
                    "lot_id": "TEST-ELSS-NEW",
                    "scheme_name": "Quant ELSS Tax Saver Fund - Direct Plan - Growth",
                    "isin": "INF966L01018",
                    "purchase_date": "2024-06-15",
                    "purchase_nav": 350.0,
                    "units": 100.0,
                    "invested_amount": 35000.0,
                    "current_nav": 400.0,
                    "taxpayer_pan": "ABCDE1234F"
                }
            ]
            optimizer._save_data(data)

            # 3. Test 3-Year Lock-in Calendar
            schedule = optimizer.get_elss_lockin_schedule(as_of_date=date(2025, 1, 1), taxpayer_pan="ABCDE1234F")
            self.assertEqual(len(schedule), 2)
            old_lot = next(lot for lot in schedule if lot["lot_id"] == "TEST-ELSS-OLD")
            new_lot = next(lot for lot in schedule if lot["lot_id"] == "TEST-ELSS-NEW")

            self.assertFalse(old_lot["is_locked"])
            self.assertEqual(old_lot["status"], "UNLOCKED_HARVEST_READY")
            self.assertTrue(new_lot["is_locked"])
            self.assertEqual(new_lot["status"], "LOCKED")
            self.assertGreater(new_lot["days_remaining_in_lockin"], 0)

            # 4. Compute Tax Deduction Summary & Headroom
            summary = optimizer.compute_tax_deduction_summary(financial_year="2024-25", taxpayer_pan="ABCDE1234F", annual_gross_income=1800000.0)
            self.assertEqual(summary["status"], "SUCCESS")
            # 80C has EPF (50k) + PPF (50k) + 2024-25 ELSS (35k) = 1,35,000 -> Headroom = 15,000
            sec_80c = summary["section_80c"]
            self.assertEqual(sec_80c["statutory_allowed"], 135000.0)
            self.assertEqual(sec_80c["remaining_headroom"], 15000.0)
            self.assertFalse(sec_80c["is_cap_exhausted"])

            # 80CCD(1B) has 50,000 -> Headroom = 0
            self.assertEqual(summary["section_80ccd_1b"]["statutory_allowed"], 50000.0)
            self.assertEqual(summary["section_80ccd_1b"]["remaining_headroom"], 0.0)

            # Recommended ELSS allocations must allocate the ₹15,000 headroom
            allocations = summary["recommended_elss_allocations"]
            self.assertGreater(len(allocations), 0)
            allocated_total = sum(a["recommended_lump_sum"] for a in allocations)
            self.assertAlmostEqual(allocated_total, 15000.0, places=1)

            # Regime comparison must be present
            regime = summary["regime_comparison"]
            self.assertIn("recommended_regime", regime)
            self.assertIn("old_regime", regime)
            self.assertIn("new_regime", regime)

            # 5. Delete Entry
            deleted = optimizer.delete_deduction_entry(e1["entry_id"])
            self.assertTrue(deleted)
            summary_after = optimizer.compute_tax_deduction_summary(financial_year="2024-25", taxpayer_pan="ABCDE1234F")
            self.assertEqual(summary_after["section_80c"]["statutory_allowed"], 85000.0)
            self.assertEqual(summary_after["section_80c"]["remaining_headroom"], 65000.0)

    def test_fo_tax_audit_engine(self):
        """Validates ICAI statutory turnover, Section 44AB tax audit cases, and 8-year loss matrix."""
        import tempfile
        from orchestrator.fo_tax_audit_engine import FoTaxAuditEngine

        with tempfile.TemporaryDirectory() as temp_dir:
            temp_file = os.path.join(temp_dir, "test_fo_audit.json")
            engine = FoTaxAuditEngine(data_file=temp_file, seed_defaults=False)

            # 1. Test Statutory F&O Turnover Calculation
            sample_trades = [
                # Futures: Profit ₹5,000 -> Turnover ₹5,000
                {
                    "trade_id": "FUT-01",
                    "tradingsymbol": "NIFTY24DECFUT",
                    "instrument_type": "FUTIDX",
                    "segment": "NFO",
                    "tx_type": "BUY",
                    "quantity": 100,
                    "price": 1000.0,
                    "sell_price": 1050.0,
                    "taxpayer_pan": "ABCDE1234F"
                },
                # Options: Sell 100 @ 150, Buy @ 100 -> P&L ₹5,000 + Sale Premium (150*100 = 15,000) -> Turnover ₹20,000
                {
                    "trade_id": "OPT-01",
                    "tradingsymbol": "NIFTY24DEC24500CE",
                    "instrument_type": "OPTIDX",
                    "segment": "NFO",
                    "tx_type": "SELL",
                    "quantity": 100,
                    "price": 100.0,
                    "sell_price": 150.0,
                    "taxpayer_pan": "ABCDE1234F"
                }
            ]

            t_summary = engine.compute_fo_statutory_turnover(trades=sample_trades, pan="ABCDE1234F")
            self.assertEqual(t_summary["futures_turnover"], 5000.0)
            self.assertEqual(t_summary["options_turnover"], 20000.0)
            self.assertEqual(t_summary["total_statutory_turnover"], 25000.0)
            self.assertEqual(t_summary["total_net_pnl"], 10000.0)

            # 2. Test Section 44AB Audit Applicability Cases
            # Case A: Turnover > 10 Cr -> Audit Mandatory
            eval_a = engine.evaluate_tax_audit_applicability(turnover=120000000.0, net_pnl=500000.0)
            self.assertTrue(eval_a["is_audit_mandatory"])
            self.assertEqual(eval_a["audit_code"], "AUDIT_MANDATORY_TURNOVER_LIMIT")

            # Case B: Turnover <= 3 Cr, Loss/Profit < 6%, Total Income > Exemption -> Audit Mandatory under 44AB(e)
            eval_b = engine.evaluate_tax_audit_applicability(turnover=10000000.0, net_pnl=-50000.0, total_taxable_income=800000.0)
            self.assertTrue(eval_b["is_audit_mandatory"])
            self.assertEqual(eval_b["audit_code"], "AUDIT_MANDATORY_LOSS_PRESUMPTIVE")

            # Case C: Turnover <= 3 Cr, Loss, but Total Income <= Exemption -> Audit NOT Mandatory
            eval_c = engine.evaluate_tax_audit_applicability(turnover=10000000.0, net_pnl=-50000.0, total_taxable_income=200000.0)
            self.assertFalse(eval_c["is_audit_mandatory"])
            self.assertEqual(eval_c["audit_code"], "NO_AUDIT_TOTAL_INCOME_BELOW_EXEMPTION")

            # Case D: Turnover <= 3 Cr, Profit >= 6% -> Presumptive 44AD Eligible (No Audit)
            eval_d = engine.evaluate_tax_audit_applicability(turnover=10000000.0, net_pnl=800000.0, total_taxable_income=800000.0)
            self.assertFalse(eval_d["is_audit_mandatory"])
            self.assertEqual(eval_d["audit_code"], "PRESUMPTIVE_44AD_ELIGIBLE")

            # Case E: Turnover between 3 Cr and 10 Cr (100% digital) -> Audit Exempt
            eval_e = engine.evaluate_tax_audit_applicability(turnover=50000000.0, net_pnl=200000.0, total_taxable_income=1200000.0)
            self.assertFalse(eval_e["is_audit_mandatory"])
            self.assertEqual(eval_e["audit_code"], "AUDIT_EXEMPT_DIGITAL_BETWEEN_3CR_10CR")

            # 3. Test 8-Year Loss Carry-Forward Ledger
            l1 = engine.add_loss_ledger_entry({
                "loss_id": "LOSS-TEST-001",
                "assessment_year": "AY 2024-25",
                "financial_year": "FY 2023-24",
                "loss_type": "FO_NON_SPECULATIVE_BUSINESS",
                "original_loss_amount": 100000.0,
                "set_off_in_prior_years": 20000.0,
                "expiry_assessment_year": "AY 2032-33",
                "taxpayer_pan": "ABCDE1234F"
            })
            self.assertEqual(l1["unabsorbed_loss_balance"], 80000.0)

            ledger = engine.get_loss_carry_forward_ledger(pan="ABCDE1234F")
            self.assertEqual(len(ledger), 1)

            # 4. Generate CSV
            csv_out = engine.generate_fo_audit_csv(t_summary, eval_b, ledger)
            self.assertIn("SECTION 44AB F&O STATUTORY TURNOVER", csv_out)
            self.assertIn("FUTURES", csv_out)
            self.assertIn("OPTIONS", csv_out)

            # 5. Delete Loss Entry
            deleted = engine.delete_loss_ledger_entry(l1["loss_id"])
            self.assertTrue(deleted)
            self.assertEqual(len(engine.get_loss_carry_forward_ledger(pan="ABCDE1234F")), 0)

    def test_buyback_arbitrage_engine(self):
        """Validates corporate share buyback arbitrage, retail vs general classification, and Section 115QA modeling."""
        import tempfile
        from orchestrator.buyback_arbitrage_engine import BuybackArbitrageEngine

        with tempfile.TemporaryDirectory() as temp_dir:
            temp_file = os.path.join(temp_dir, "test_buybacks.json")
            engine = BuybackArbitrageEngine(data_file=temp_file, seed_defaults=False)

            # 1. Seed custom buyback offer
            data = engine._load_data()
            data["buyback_offers"] = [
                {
                    "buyback_id": "BB-TEST-TCS",
                    "symbol": "TCS",
                    "company_name": "Tata Consultancy Services Ltd",
                    "isin": "INE467B01029",
                    "buyback_price": 4200.0,
                    "current_market_price": 3500.0,
                    "spread_pct": 20.0,
                    "record_date": "2024-11-25",
                    "status": "ACTIVE_OPEN",
                    "estimated_retail_acceptance_ratio_pct": 65.0,
                    "estimated_general_acceptance_ratio_pct": 15.0,
                    "post_oct2024_tax_regime": True
                }
            ]
            engine._save_data(data)

            # 2. Test Retail Category (40 shares * 3500 = ₹1,40,000 <= ₹2 Lakh)
            retail_holdings = [
                {
                    "symbol": "TCS",
                    "qty": 40,
                    "avg_price": 3200.0,
                    "current_price": 3500.0,
                    "holding_days": 400,
                    "account_id": "zerodha_LV5439",
                    "taxpayer_pan": "ABCDE1234F"
                }
            ]
            scan_retail = engine.scan_portfolio_for_buybacks(holdings=retail_holdings, shareholder_slab_rate=0.30)
            self.assertEqual(scan_retail["matched_opportunities_count"], 1)
            opp_r = scan_retail["opportunities"][0]
            self.assertTrue(opp_r["is_retail_category"])
            self.assertEqual(opp_r["category"], "RETAIL")
            self.assertEqual(opp_r["acceptance_ratio_pct"], 65.0)
            self.assertEqual(opp_r["expected_accepted_shares"], 26.0) # 40 * 65% = 26
            self.assertFalse(opp_r["pan_optimization_recommended"])
            self.assertGreater(opp_r["net_arbitrage_profit"], 0.0)
            self.assertEqual(opp_r["created_capital_loss"], 26.0 * 3200.0)

            # 3. Test General Category (80 shares * 3500 = ₹2,80,000 > ₹2 Lakh)
            general_holdings = [
                {
                    "symbol": "TCS",
                    "qty": 80,
                    "avg_price": 3200.0,
                    "current_price": 3500.0,
                    "holding_days": 400,
                    "account_id": "zerodha_LV5439",
                    "taxpayer_pan": "ABCDE1234F"
                }
            ]
            scan_general = engine.scan_portfolio_for_buybacks(holdings=general_holdings, shareholder_slab_rate=0.30)
            opp_g = scan_general["opportunities"][0]
            self.assertFalse(opp_g["is_retail_category"])
            self.assertEqual(opp_g["category"], "GENERAL")
            self.assertEqual(opp_g["acceptance_ratio_pct"], 15.0)
            self.assertEqual(opp_g["expected_accepted_shares"], 12.0) # 80 * 15% = 12
            self.assertTrue(opp_g["pan_optimization_recommended"])

            # 4. Test Tender Submission
            tnd = engine.record_tender_submission({
                "buyback_id": "BB-TEST-TCS",
                "symbol": "TCS",
                "tendered_qty": 40,
                "buyback_price": 4200.0
            })
            self.assertEqual(tnd["tendered_qty"], 40)
            self.assertEqual(tnd["symbol"], "TCS")

            # 5. Generate CSV
            csv_str = engine.generate_buyback_csv(scan_retail["opportunities"])
            self.assertIn("CORPORATE ACTION & SHARE BUYBACK TENDER ARBITRAGE REPORT", csv_str)
            self.assertIn("TCS", csv_str)

    def test_capital_gains_exemption_optimizer(self):
        """Validates Section 54EC bonds, Section 54F residential house rollover, CGAS compliance, and opportunity cost comparator."""
        import tempfile
        from orchestrator.capital_gains_exemption_optimizer import CapitalGainsExemptionOptimizer

        with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tmp:
            test_file = tmp.name

        optimizer = CapitalGainsExemptionOptimizer(data_file=test_file)
        optimizer._write_data({"version": "1.0", "entries": []})

        # 1. Add Section 54EC Bond entry
        entry_54ec = optimizer.add_entry({
            "section": "54EC",
            "taxpayer_pan": "ABCDE1234F",
            "issuer_code": "REC",
            "issuer_name": "Rural Electrification Corporation (REC 54EC Bonds)",
            "investment_amount": 3000000.0,
            "investment_date": "2024-09-01",
            "notes": "Testing 54EC bond purchase"
        })
        self.assertEqual(entry_54ec["investment_amount"], 3000000.0)
        self.assertEqual(entry_54ec["coupon_rate_pct"], 5.25)
        self.assertEqual(entry_54ec["annual_interest"], 3000000.0 * 0.0525)

        # 2. Add Section 54F Property entry
        entry_54f = optimizer.add_entry({
            "section": "54F",
            "taxpayer_pan": "ABCDE1234F",
            "property_title": "Luxury Apartment, Whitefield",
            "acquisition_type": "PURCHASE",
            "investment_amount": 12000000.0,
            "investment_date": "2024-10-15",
            "seller_or_builder": "Prestige Group",
            "notes": "Testing 54F property acquisition"
        })
        self.assertEqual(entry_54f["investment_amount"], 12000000.0)

        # 3. Add CGAS 1988 Deposit entry
        entry_cgas = optimizer.add_entry({
            "section": "CGAS_1988",
            "taxpayer_pan": "ABCDE1234F",
            "bank_name": "HDFC Bank",
            "account_type": "TYPE_B_TERM_DEPOSIT",
            "account_number": "501009847291",
            "deposit_amount": 4000000.0,
            "deposit_date": "2024-07-15",
            "amount_utilized": 1000000.0
        })
        self.assertEqual(entry_cgas["deposit_amount"], 4000000.0)

        # 4. Verify evaluation with LTCG = ₹1,00,00,000 (1 Cr), Net Sales = ₹3,00,00,000 (3 Cr)
        eval_res = optimizer.evaluate_exemptions(
            long_term_capital_gains=10000000.0,
            net_sales_consideration=30000000.0,
            taxpayer_pan="ABCDE1234F"
        )

        # 54EC checks: invested 30L out of 50L cap, headroom = 20L
        sec_54ec = eval_res["section_54ec"]
        self.assertEqual(sec_54ec["invested_amount"], 3000000.0)
        self.assertEqual(sec_54ec["remaining_headroom"], 2000000.0)
        self.assertEqual(sec_54ec["exempt_capital_gain"], 3000000.0)

        # 54F checks: Property 1.2 Cr + CGAS unutilized balance (40L - 10L = 30L) = 1.5 Cr
        # Net sales = 3 Cr. Ratio = 1.5 Cr / 3 Cr = 50%
        # Remaining LTCG after 54EC = 1 Cr - 30L = 70L. Exempt 54F = 70L * 50% = 35L
        sec_54f = eval_res["section_54f"]
        self.assertEqual(sec_54f["invested_in_property"], 12000000.0)
        self.assertEqual(sec_54f["cgas_escrow_balance"], 3000000.0)
        self.assertEqual(sec_54f["effective_total_cost_new_house"], 15000000.0)
        self.assertEqual(sec_54f["reinvestment_ratio_pct"], 50.0)
        self.assertEqual(sec_54f["exempt_capital_gain"], 3500000.0)

        # Total exempt LTCG = 30L (54EC) + 35L (54F) = 65L
        # Taxable LTCG = 1 Cr - 65L = 35L
        summary = eval_res["summary"]
        self.assertEqual(summary["total_exempt_ltcg"], 6500000.0)
        self.assertEqual(summary["net_taxable_ltcg"], 3500000.0)
        self.assertGreater(summary["total_tax_saved"], 0.0)

        # Opportunity cost strategies verified
        opp = eval_res["opportunity_cost_comparison"]
        self.assertEqual(len(opp["strategies"]), 3)
        strat_a = opp["strategies"][0]
        strat_b = opp["strategies"][1]
        strat_c = opp["strategies"][2]
        self.assertGreater(strat_a["wealth_10y"], 0.0)
        self.assertGreater(strat_b["wealth_10y"], 0.0)
        self.assertGreater(strat_c["wealth_10y"], 0.0)

        # 5. Cap enforcement check: Try to add another 30L into 54EC (total would be 60L > 50L limit)
        with self.assertRaises(ValueError):
            optimizer.add_entry({
                "section": "54EC",
                "taxpayer_pan": "ABCDE1234F",
                "investment_amount": 3000000.0
            })

        # 6. Generate CSV
        csv_out = optimizer.generate_csv_report()
        self.assertIn("Section,PAN,Asset/Issuer/Bank", csv_out)
        self.assertIn("REC", csv_out)
        self.assertIn("54F", csv_out)

    def test_foreign_assets_tax_engine(self):
        """Validates Schedule FA (Foreign Assets), Rule 115 currency conversion, ESOP/RSU sieve, and Form 67 FTC."""
        import tempfile
        from orchestrator.foreign_assets_tax_engine import ForeignAssetsTaxEngine

        with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tmp:
            test_file = tmp.name

        engine = ForeignAssetsTaxEngine(data_file=test_file)
        engine._write_data({"version": "1.0", "entries": []})

        # 1. Add Foreign RSU entry
        entry_rsu = engine.add_entry({
            "asset_category": "EQUITY_RSU",
            "taxpayer_pan": "ABCDE1234F",
            "country_name": "United States of America",
            "country_code": "2",
            "entity_name": "Alphabet Inc. (Google)",
            "symbol": "GOOGL",
            "isin": "US02079K3059",
            "vest_date": "2023-04-15",
            "shares_held": 100.0,
            "vest_fmv_usd": 120.0,
            "cost_basis_per_share_usd": 120.0,
            "peak_price_during_year_usd": 180.0,
            "closing_price_year_end_usd": 175.0,
            "gross_dividend_usd": 200.0,
            "us_tax_withheld_usd": 50.0,
            "shares_sold": 20.0,
            "sale_price_usd": 170.0
        })
        self.assertEqual(entry_rsu["symbol"], "GOOGL")
        self.assertEqual(entry_rsu["shares_held"], 100.0)

        # 2. Add Foreign Depository Account
        entry_dep = engine.add_entry({
            "asset_category": "DEPOSITORY_ACCOUNT",
            "taxpayer_pan": "ABCDE1234F",
            "bank_name": "Charles Schwab & Co.",
            "account_number": "SCHWAB-7890",
            "peak_balance_usd": 25000.0,
            "closing_balance_usd": 22000.0,
            "interest_or_dividend_credited_usd": 200.0
        })
        self.assertEqual(entry_dep["bank_name"], "Charles Schwab & Co.")

        # 3. Compute Schedule FA
        fa_res = engine.compute_schedule_fa(taxpayer_pan="ABCDE1234F")
        self.assertEqual(fa_res["summary"]["total_foreign_assets_count"], 2)
        self.assertEqual(fa_res["summary"]["total_equity_holdings_count"], 1)
        self.assertEqual(fa_res["summary"]["total_depository_accounts_count"], 1)
        self.assertEqual(fa_res["summary"]["black_money_act_penalty_shield_inr"], 1000000.0)

        # Table A3 verification (Rule 115 SBI TT conversion)
        row_a3 = fa_res["table_a3_foreign_equity"][0]
        self.assertEqual(row_a3["symbol"], "GOOGL")
        self.assertEqual(row_a3["initial_value_usd"], 100.0 * 120.0) # 12,000 USD
        self.assertEqual(row_a3["peak_value_usd"], 100.0 * 180.0)   # 18,000 USD
        self.assertEqual(row_a3["closing_value_usd"], 100.0 * 175.0) # 17,500 USD
        tt_rate = fa_res["rule_115_sbi_tt_buying_rate"]
        self.assertAlmostEqual(row_a3["initial_value_inr"], 12000.0 * tt_rate, places=1)
        self.assertAlmostEqual(row_a3["closing_value_inr"], 17500.0 * tt_rate, places=1)

        # ESOP / RSU Sieve verification
        rsu_sieve = fa_res["esop_rsu_perquisite_sieve"][0]
        self.assertEqual(rsu_sieve["shares_vested"], 100.0)
        self.assertEqual(rsu_sieve["stepped_up_cost_basis_usd"], 120.0)
        self.assertEqual(rsu_sieve["shares_sold"], 20.0)
        # Gain = 20 * (170 - 120) = 1,000 USD
        self.assertEqual(rsu_sieve["stage2_capital_gain_usd"], 1000.0)
        self.assertAlmostEqual(rsu_sieve["stage2_capital_gain_inr"], 1000.0 * tt_rate, places=1)

        # Form 67 FTC verification (25% US tax withheld on $200 dividend = $50)
        ftc = fa_res["form_67_foreign_tax_credit"][0]
        self.assertEqual(ftc["gross_foreign_dividend_usd"], 200.0)
        self.assertEqual(ftc["us_tax_paid_usd"], 50.0)
        self.assertAlmostEqual(ftc["eligible_ftc_section_90_inr"], 50.0 * tt_rate, places=1)

        # 4. Generate CSV
        csv_out = engine.generate_schedule_fa_csv()
        self.assertIn("SCHEDULE FA (FOREIGN ASSETS)", csv_out)
        self.assertIn("Alphabet Inc.", csv_out)
        self.assertIn("Charles Schwab", csv_out)
        self.assertIn("FORM 67", csv_out)

    def test_huf_tax_optimizer(self):
        """Validates Family HUF entity tax split, Section 64(2) clubbing prevention, and multi-PAN arbitrage."""
        import tempfile
        from orchestrator.huf_tax_optimizer import HufTaxOptimizer

        with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tmp:
            test_file = tmp.name

        huf_engine = HufTaxOptimizer(data_file=test_file)
        huf_engine._write_data({
            "version": "1.0",
            "huf_profile": {
                "huf_name": "Manvendra Pratap Singh HUF",
                "huf_pan": "AAAHM1234H",
                "karta_name": "Manvendra Pratap Singh",
                "karta_pan": "ABCDE1234F",
                "formation_date": "2021-04-01",
                "coparceners": [{"name": "Manvendra", "relation": "KARTA", "share_pct": 50.0}],
                "members": [{"name": "Nitu", "relation": "MEMBER_SPOUSE"}]
            },
            "capital_infusions": []
        })

        # 1. Add Ancestral Capital Infusion (Exempt from Section 64(2))
        inf1 = huf_engine.add_capital_infusion({
            "source_type": "ANCESTRAL_PARTITION",
            "donor_name": "Grandfather Estate",
            "amount": 2000000.0,
            "transaction_date": "2021-05-10"
        })
        self.assertEqual(inf1["amount"], 2000000.0)
        self.assertFalse(inf1["clubbing_applicable"])
        self.assertEqual(inf1["status"], "SETTLED_COMPLIANT")

        # 2. Add Direct Karta Transfer (Should flag Section 64(2) clubbing)
        inf2 = huf_engine.add_capital_infusion({
            "source_type": "TRANSFER_FROM_KARTA_PERSONAL",
            "donor_name": "Manvendra Personal",
            "amount": 500000.0,
            "transaction_date": "2022-06-15"
        })
        self.assertTrue(inf2["clubbing_applicable"])
        self.assertEqual(inf2["status"], "CLUBBED_IN_KARTA")

        # 3. Evaluate Arbitrage
        # Family LTCG = 650,000, STCG = 400,000, Div = 250,000
        arb = huf_engine.evaluate_huf_arbitrage(
            family_ltcg=650000.0,
            family_stcg=400000.0,
            family_dividend_income=250000.0,
            karta_personal_slab=0.30
        )

        cap_summary = arb["capital_summary"]
        self.assertEqual(cap_summary["total_huf_capital"], 2500000.0)
        self.assertEqual(cap_summary["non_clubbed_ancestral_capital"], 2000000.0)
        self.assertEqual(cap_summary["clubbed_capital"], 500000.0)
        self.assertEqual(cap_summary["clubbing_compliance_score_pct"], 80.0)

        # Baseline vs Optimized
        comp = arb["tax_arbitrage_comparison"]
        self.assertEqual(comp["baseline_no_huf"]["exempt_ltcg"], 125000.0) # Single 112A exemption
        self.assertEqual(comp["optimized_with_huf"]["exempt_ltcg"], 250000.0) # Dual 112A exemptions (Individual + HUF)
        self.assertGreater(comp["savings"]["total_annual_tax_saved"], 0.0)
        self.assertGreater(comp["savings"]["ltcg_tax_saved"], 0.0)

        # 4. Generate CSV
        csv_out = huf_engine.generate_huf_csv()
        self.assertIn("HINDU UNDIVIDED FAMILY (HUF)", csv_out)
        self.assertIn("AAAHM1234H", csv_out)
        self.assertIn("ANCESTRAL_PARTITION", csv_out)

    def test_vda_tax_engine(self):
        """Tests Section 115BBH 31.2% crypto tax, strict loss ring-fencing invariant, Section 194S TDS, and Schedule VDA."""
        from orchestrator.vda_tax_engine import VdaTaxEngine
        import tempfile
        temp_dir = tempfile.mkdtemp()
        temp_vda_file = os.path.join(temp_dir, "test_vda_ledger.json")
        vda_engine = VdaTaxEngine(data_path=temp_vda_file)

        vda_engine._write_data({
            "version": "1.0",
            "transactions": []
        })

        # 1. Add Profitable BTC Trade (Gain ₹5,00,000)
        t1 = vda_engine.add_transaction({
            "entry_id": "TEST-VDA-001",
            "symbol": "BTC",
            "token_name": "Bitcoin",
            "acquisition_date": "2024-05-10",
            "transfer_date": "2025-06-15",
            "exchange": "CoinDCX",
            "cost_of_acquisition": 1000000.0,
            "gross_consideration": 1500000.0,
            "tds_194s_deducted": 15000.0
        })
        self.assertEqual(t1["gain_or_loss"], 500000.0)
        self.assertTrue(t1["is_profit"])
        self.assertEqual(t1["tds_194s_deducted"], 15000.0)

        # 2. Add Loss ETH Trade (Loss ₹2,00,000)
        t2 = vda_engine.add_transaction({
            "entry_id": "TEST-VDA-002",
            "symbol": "ETH",
            "token_name": "Ethereum",
            "acquisition_date": "2024-08-20",
            "transfer_date": "2025-09-10",
            "exchange": "WazirX",
            "cost_of_acquisition": 600000.0,
            "gross_consideration": 400000.0,
            "tds_194s_deducted": 4000.0
        })
        self.assertEqual(t2["gain_or_loss"], -200000.0)
        self.assertFalse(t2["is_profit"])

        # 3. Add Profitable SOL Trade (Gain ₹1,00,000)
        t3 = vda_engine.add_transaction({
            "entry_id": "TEST-VDA-003",
            "symbol": "SOL",
            "token_name": "Solana",
            "acquisition_date": "2024-11-05",
            "transfer_date": "2025-11-28",
            "exchange": "CoinSwitch",
            "cost_of_acquisition": 200000.0,
            "gross_consideration": 300000.0,
            "tds_194s_deducted": 3000.0
        })
        self.assertEqual(t3["gain_or_loss"], 100000.0)
        self.assertTrue(t3["is_profit"])

        # 4. Evaluate Section 115BBH & Ring-Fencing Invariants
        evaluation = vda_engine.evaluate_vda_tax()
        summary = evaluation["summary"]

        self.assertEqual(summary["total_transactions"], 3)
        self.assertEqual(summary["profitable_trades_count"], 2)
        self.assertEqual(summary["loss_trades_count"], 1)

        # Gross taxable gains: 5L + 1L = 6,00,000
        self.assertEqual(summary["gross_taxable_gains"], 600000.0)
        # Quarantined loss: 2,00,000 (ETH) - CANNOT be set off against BTC/SOL
        self.assertEqual(summary["quarantined_disallowed_losses"], 200000.0)
        # Net economic profit: 6L - 2L = 4,00,000
        self.assertEqual(summary["net_economic_profit"], 400000.0)

        # Statutory Tax Invariant: 30% flat on 6L = 180,000; 4% cess = 7,200; total = 187,200 (31.2%)
        self.assertEqual(summary["section_115bbh_base_tax_30pct"], 180000.0)
        self.assertEqual(summary["health_and_education_cess_4pct"], 7200.0)
        self.assertEqual(summary["total_vda_tax_liability"], 187200.0)

        # Section 194S TDS credits: 15,000 + 4,000 + 3,000 = 22,000
        self.assertEqual(summary["total_section_194s_tds_deducted"], 22000.0)
        # Net tax payable after TDS: 187,200 - 22,000 = 165,200
        self.assertEqual(summary["net_tax_payable_after_tds"], 165200.0)

        # Effective tax rate on actual economic profit: (187,200 / 400,000) * 100 = 46.8%
        self.assertEqual(summary["effective_tax_rate_on_net_profit_pct"], 46.8)
        # Ring-fence penalty: 200,000 * 31.2% = 62,400
        self.assertEqual(summary["loss_ringfence_penalty_inr"], 62400.0)

        # 5. Schedule VDA rows count
        self.assertEqual(len(evaluation["schedule_vda_rows"]), 3)

        # 6. CSV Export validation
        csv_report = vda_engine.generate_vda_csv()
        self.assertIn("SCHEDULE VDA & SECTION 115BBH CRYPTO TAX AUDIT REPORT", csv_report)
        self.assertIn("Total Section 115BBH Tax Liability @ 31.2% (INR),187200.00", csv_report)
        self.assertIn("BTC,CoinDCX", csv_report)

        # 7. Delete transaction
        deleted = vda_engine.delete_transaction("TEST-VDA-003")
        self.assertTrue(deleted)
        after_delete = vda_engine.evaluate_vda_tax()
        self.assertEqual(after_delete["summary"]["total_transactions"], 2)

    def test_multi_broker_tax_sieve(self):
        """Tests Multi-Broker Tax P&L consolidation, single Section 112A ₹1.25L exemption, and penalty shielding."""
        from orchestrator.multi_broker_tax_sieve import MultiBrokerTaxSieve
        import tempfile
        temp_dir = tempfile.mkdtemp()
        temp_stmt_file = os.path.join(temp_dir, "test_multi_broker_statements.json")
        sieve = MultiBrokerTaxSieve(data_path=temp_stmt_file)

        sieve._write_data({
            "version": "1.0",
            "statements": [
                {
                    "statement_id": "TEST-STMT-ZD",
                    "broker": "ZERODHA",
                    "account_id": "LV5439",
                    "upload_date": "2025-10-01T10:00:00",
                    "filename": "zerodha.xlsx",
                    "trades": [
                        {
                            "trade_id": "ZD-001",
                            "symbol": "RELIANCE",
                            "isin": "INE002A01018",
                            "quantity": 40,
                            "buy_date": "2024-02-10",
                            "sell_date": "2025-05-15",
                            "buy_value": 100000.0,
                            "sell_value": 200000.0,
                            "realized_pnl": 100000.0,
                            "gain_type": "LTCG",
                            "charges": 250.0
                        },
                        {
                            "trade_id": "ZD-002",
                            "symbol": "TCS",
                            "isin": "INE467B01029",
                            "quantity": 25,
                            "buy_date": "2025-01-10",
                            "sell_date": "2025-06-12",
                            "buy_value": 90000.0,
                            "sell_value": 140000.0,
                            "realized_pnl": 50000.0,
                            "gain_type": "STCG",
                            "charges": 200.0
                        }
                    ]
                },
                {
                    "statement_id": "TEST-STMT-UP",
                    "broker": "UPSTOX",
                    "account_id": "upstox_8588859886",
                    "upload_date": "2025-10-05T12:00:00",
                    "filename": "upstox.csv",
                    "trades": [
                        {
                            "trade_id": "UP-001",
                            "symbol": "INFY",
                            "isin": "INE009A01021",
                            "quantity": 50,
                            "buy_date": "2024-03-01",
                            "sell_date": "2025-07-20",
                            "buy_value": 80000.0,
                            "sell_value": 180000.0,
                            "realized_pnl": 100000.0,
                            "gain_type": "LTCG",
                            "charges": 220.0
                        },
                        {
                            "trade_id": "UP-002",
                            "symbol": "NIFTYFUT",
                            "isin": "FUTIDX-NIFTY",
                            "quantity": 50,
                            "buy_date": "2025-08-01",
                            "sell_date": "2025-08-10",
                            "buy_value": 1200000.0,
                            "sell_value": 1225000.0,
                            "realized_pnl": 25000.0,
                            "gain_type": "FNO",
                            "charges": 350.0
                        }
                    ]
                }
            ]
        })

        # 1. Consolidate Taxes
        result = sieve.consolidate_taxes()
        summary = result["summary"]

        self.assertEqual(summary["total_brokers_count"], 2)
        self.assertEqual(summary["total_trades_count"], 4)

        # Combined LTCG = 1,00,000 (ZD) + 1,00,000 (UP) = 2,00,000
        self.assertEqual(summary["combined_gross_ltcg"], 200000.0)

        # Single statutory Section 112A exemption = ₹1,25,000
        self.assertEqual(summary["unified_section_112a_exemption"], 125000.0)

        # Consolidated taxable LTCG = 2,00,000 - 1,25,000 = 75,000
        self.assertEqual(summary["consolidated_taxable_ltcg"], 75000.0)

        # LTCG Tax @ 12.5% + 4% cess = 75,000 * 0.13 = 9,750
        self.assertEqual(summary["consolidated_ltcg_tax"], 9750.0)

        # STCG = 50,000; Tax @ 20% + 4% cess = 50,000 * 0.208 = 10,400
        self.assertEqual(summary["combined_gross_stcg"], 50000.0)
        self.assertEqual(summary["consolidated_stcg_tax"], 10400.0)

        # F&O = 25,000
        self.assertEqual(summary["combined_fno_pnl"], 25000.0)

        # Total Capital Gains Tax = 9,750 + 10,400 = 20,150
        self.assertEqual(summary["total_capital_gains_tax_payable"], 20150.0)

        # Penalty Shield: isolated per-broker filing would have claimed 100k + 100k = 200k exemptions, paying 0 LTCG tax.
        # Unified sieve prevented 75,000 in excess illegal exemption and shielded 9,750 in underpayment demand.
        self.assertEqual(summary["excess_illegal_exemption_caught"], 75000.0)
        self.assertEqual(summary["tax_underpayment_scrutiny_shield_inr"], 9750.0)

        # 2. Import New Statement
        stmt3 = sieve.import_statement(
            broker="GROWW",
            account_id="GRW-01",
            trades=[{
                "symbol": "ITC",
                "isin": "INE154A01025",
                "quantity": 100,
                "buy_date": "2024-01-10",
                "sell_date": "2025-09-01",
                "buy_value": 40000.0,
                "sell_value": 80000.0,
                "realized_pnl": 40000.0,
                "gain_type": "LTCG",
                "charges": 150.0
            }],
            filename="groww.csv"
        )
        self.assertIn("STMT-GROWW", stmt3["statement_id"])
        self.assertEqual(len(sieve.get_statements()), 3)

        # 3. Delete Statement
        deleted = sieve.delete_statement(stmt3["statement_id"])
        self.assertTrue(deleted)
        self.assertEqual(len(sieve.get_statements()), 2)

        # 4. CSV Generation
        csv_out = sieve.generate_consolidated_csv()
        self.assertIn("MULTI-BROKER CONSOLIDATED CAPITAL GAINS", csv_out)
        self.assertIn("ZERODHA", csv_out)
        self.assertIn("UPSTOX", csv_out)
        self.assertIn("Consolidated LTCG Tax @ 13% (INR),9750.00", csv_out)

    def test_itr_json_generator(self):
        """Tests automated generation and validation of official Directorate of Income Tax ITR-2/ITR-3 JSON."""
        from orchestrator.itr_json_generator import ItrJsonGenerator
        generator = ItrJsonGenerator()

        # 1. Generate Individual ITR-3
        doc = generator.generate_itr_json(pan="ABCDE1234F", assessment_year="2026-27", financial_year="2025-26", is_huf=False)
        self.assertEqual(doc["form_type"], "ITR-3")
        self.assertEqual(doc["assessment_year"], "2026-27")
        self.assertEqual(doc["financial_year"], "2025-26")

        # Part A General
        part_a = doc["PartA_GEN"]
        self.assertEqual(part_a["PersonalInfo"]["Pan"], "ABCDE1234F")
        self.assertEqual(part_a["PersonalInfo"]["Status"], "I")
        self.assertTrue(len(part_a["BankAccountDtls"]) > 0)

        # Schedule CG (Capital Gains)
        cg = doc["ScheduleCG"]
        self.assertGreater(cg["CapGain112A"]["GrossLTCG112A"], 0.0)
        self.assertLessEqual(cg["CapGain112A"]["StatutoryExemption112A"], 125000.0)
        self.assertEqual(cg["CapGain112A"]["TaxRatePct"], 12.5)
        self.assertEqual(cg["CapGain111A"]["TaxRatePct"], 20.0)
        self.assertTrue(len(cg["CapGain112A"]["ScripWiseDetails"]) > 0)

        # Schedule BP (Business & Profession)
        bp = doc["ScheduleBP"]
        self.assertIn("IntradayEquitySpeculative", bp)
        self.assertIn("FuturesAndOptionsDerivatives", bp)

        # Schedule VDA (Crypto Section 115BBH)
        vda = doc["ScheduleVDA"]
        self.assertEqual(vda["Section"], "115BBH")
        self.assertEqual(vda["TaxRatePct"], 31.2)
        self.assertGreater(vda["GrossTaxableGain"], 0.0)

        # Schedule FA (Foreign Assets)
        fa = doc["ScheduleFA"]
        self.assertTrue(fa["HasForeignAssets"])
        self.assertTrue(fa["ComplianceImmunityBMA43"])

        # Schedule VIA (Chapter VI-A Deductions)
        via = doc["ScheduleVIA"]
        self.assertLessEqual(via["Section80C"], 150000.0)
        self.assertLessEqual(via["Section80CCD_1B"], 50000.0)
        self.assertLessEqual(via["Section80D"], 75000.0)

        # Audit Digest
        self.assertEqual(len(doc["metadata"]["sha256_audit_digest"]), 64)

        # 2. Generate HUF Form
        huf_doc = generator.generate_itr_json(pan="AAAHM1234H", is_huf=True)
        self.assertEqual(huf_doc["PartA_GEN"]["PersonalInfo"]["Status"], "H")
        self.assertEqual(huf_doc["metadata"]["status_code"], "H")

        # 3. Schema Validation
        val = generator.validate_schema(doc)
        self.assertEqual(val["validation_status"], "PASSED")
        self.assertEqual(val["readiness_score_pct"], 100.0)
        self.assertEqual(val["passed_checks"], val["total_checks"])

    def test_cpc_intimation_engine(self):
        """Tests CPC Section 143(1) intimation variance diffing, unjustified demand analysis, and Section 154 draft."""
        from orchestrator.cpc_intimation_engine import CpcIntimationEngine
        import tempfile
        temp_dir = tempfile.mkdtemp()
        temp_cpc_file = os.path.join(temp_dir, "test_cpc_ledger.json")
        engine = CpcIntimationEngine(data_path=temp_cpc_file)
        engine._write_data({"version": "1.0", "intimations": []})

        # 1. Ingest test intimation notice
        intimation = engine.ingest_intimation({
            "intimation_id": "TEST-CPC-001",
            "din": "DIN-TEST-2026-99102",
            "pan": "ABCDE1234F",
            "assessment_year": "2026-27",
            "financial_year": "2025-26",
            "total_demand_amount": 42800.0,
            "taxpayer_filed": {
                "gross_total_income": 1285000.0,
                "net_taxable_income": 1053500.0,
                "gross_tax_liability": 230880.0,
                "interest_234b": 0.0,
                "interest_234c": 2100.0,
                "tds_credits_claimed": 34900.0,
                "net_tax_payable": 153080.0
            },
            "cpc_computed": {
                "gross_total_income": 1285000.0,
                "net_taxable_income": 1053500.0,
                "gross_tax_liability": 230880.0,
                "interest_234b": 3500.0,
                "interest_234c": 6400.0,
                "tds_credits_claimed": 0.0, # Omitted TDS
                "net_tax_payable": 195780.0
            }
        })
        self.assertEqual(intimation["intimation_id"], "TEST-CPC-001")
        self.assertEqual(len(engine.list_intimations()), 1)

        # 2. Analyze variances & root cause
        analysis = engine.analyze_intimation("TEST-CPC-001")
        self.assertEqual(analysis["cpc_total_demand"], 42800.0)
        self.assertEqual(analysis["unjustified_demand_amount"], 42700.0)
        self.assertEqual(analysis["rectification_readiness_score"], 100.0)
        self.assertEqual(analysis["recommended_action"], "SUBMIT_SECTION_154_RECTIFICATION")

        # Discrepancies should isolate TDS omission and consequential 234B/C interest
        discs = analysis["discrepancies"]
        self.assertEqual(len(discs), 3)
        issue_codes = [d["issue_code"] for d in discs]
        self.assertIn("TDS_CREDIT_UNMATCHED", issue_codes)
        self.assertIn("EXCESS_INTEREST_LEVY", issue_codes)

        # 3. Generate Section 154 Legal Draft
        legal_draft = engine.generate_section_154_legal_draft("TEST-CPC-001")
        self.assertIn("BEFORE THE CENTRALIZED PROCESSING CENTER (CPC)", legal_draft)
        self.assertIn("SECTION 154", legal_draft)
        self.assertIn("DIN-TEST-2026-99102", legal_draft)
        self.assertIn("Section 205 Bar on Recovery", legal_draft)
        self.assertIn("Court on its Own Motion v. UOI", legal_draft)

        # 4. Generate CSV
        csv_out = engine.generate_intimation_csv("TEST-CPC-001")
        self.assertIn("CPC SECTION 143(1) INTIMATION VARIANCE", csv_out)
        self.assertIn("Unjustified Disputed Demand (INR),42700.00", csv_out)

        # 5. Delete intimation
        deleted = engine.delete_intimation("TEST-CPC-001")
        self.assertTrue(deleted)
        self.assertEqual(len(engine.list_intimations()), 0)

    def test_ais_feedback_engine(self):
        """Tests AIS / TIS feedback ingestion, automated SFT error flagging, portal JSON and CSV export."""
        from orchestrator.ais_feedback_engine import AisFeedbackEngine
        import tempfile
        temp_dir = tempfile.mkdtemp()
        temp_file = os.path.join(temp_dir, "test_ais_feedback_ledger.json")
        engine = AisFeedbackEngine(data_path=temp_file)
        engine._write_data({"version": "1.0", "records": []})

        # 1. Ingest test AIS records
        sample_records = [
            {
                "txn_id": "TEST-SFT-001",
                "pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "ay": "2026-27",
                "fy": "2025-26",
                "sft_code": "SFT-018",
                "reporting_entity_name": "ZERODHA BROKING LTD",
                "source_type": "BROKER",
                "isin": "INE002A01018",
                "security_name": "RELIANCE INDUSTRIES LTD",
                "transaction_date": "2025-08-14",
                "quantity": 100.0,
                "reported_amount": 295000.0,
                "tradebook_amount": 295000.0,
                "contract_note_ref": "CN-Z-101",
                "is_off_market": False,
                "is_gift_transfer": False
            },
            {
                "txn_id": "TEST-SFT-002",
                "pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "ay": "2026-27",
                "fy": "2025-26",
                "sft_code": "SFT-018",
                "reporting_entity_name": "CDSL",
                "source_type": "DEPOSITORY",
                "isin": "INE002A01018",
                "security_name": "RELIANCE INDUSTRIES LTD",
                "transaction_date": "2025-08-14",
                "quantity": 100.0,
                "reported_amount": 295000.0,
                "tradebook_amount": 0.0,
                "contract_note_ref": "DP-CDSL-202",
                "is_off_market": False,
                "is_gift_transfer": False
            },
            {
                "txn_id": "TEST-SFT-003",
                "pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "ay": "2026-27",
                "fy": "2025-26",
                "sft_code": "SFT-018",
                "reporting_entity_name": "CDSL",
                "source_type": "DEPOSITORY",
                "isin": "INE467B01029",
                "security_name": "TCS",
                "transaction_date": "2025-11-20",
                "quantity": 50.0,
                "reported_amount": 205000.0,
                "tradebook_amount": 0.0,
                "contract_note_ref": "DIS-GIFT-303",
                "is_off_market": True,
                "is_gift_transfer": True
            },
            {
                "txn_id": "TEST-SFT-004",
                "pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "ay": "2026-27",
                "fy": "2025-26",
                "sft_code": "SFT-018",
                "reporting_entity_name": "UPSTOX",
                "source_type": "BROKER",
                "isin": "INE155A01022",
                "security_name": "TATA MOTORS",
                "transaction_date": "2026-01-15",
                "quantity": 500.0,
                "reported_amount": 485500.0,
                "tradebook_amount": 478200.0,
                "contract_note_ref": "CN-U-404",
                "is_off_market": False,
                "is_gift_transfer": False
            }
        ]
        ingest_res = engine.ingest_records(sample_records)
        self.assertEqual(ingest_res["ingested_count"], 4)
        self.assertEqual(len(engine.get_records()), 4)

        # 2. Run automated error audit
        audit_res = engine.audit_and_auto_flag(pan="ABCDE1234F", ay="2026-27")
        self.assertEqual(audit_res["records_audited"], 4)
        self.assertEqual(audit_res["flagged_count"], 3)
        self.assertEqual(audit_res["duplicates_found"], 1)
        self.assertEqual(audit_res["exemptions_found"], 1)
        self.assertEqual(audit_res["modifications_found"], 1)
        self.assertEqual(audit_res["potential_taxable_reduction"], 507300.0)
        self.assertEqual(audit_res["estimated_tax_saved"], 63412.5)

        # 3. Verify specific records
        r_broker = next(r for r in engine.get_records() if r["txn_id"] == "TEST-SFT-001")
        self.assertEqual(r_broker["feedback_status"], "CORRECT")

        r_duplicate = next(r for r in engine.get_records() if r["txn_id"] == "TEST-SFT-002")
        self.assertEqual(r_duplicate["feedback_status"], "DUPLICATE")
        self.assertEqual(r_duplicate["modified_value"], 0.0)

        r_gift = next(r for r in engine.get_records() if r["txn_id"] == "TEST-SFT-003")
        self.assertEqual(r_gift["feedback_status"], "INCOME_NOT_TAXABLE")
        self.assertIn("56(2)(x)", r_gift["legal_citation"])

        r_gross = next(r for r in engine.get_records() if r["txn_id"] == "TEST-SFT-004")
        self.assertEqual(r_gross["feedback_status"], "NOT_FULLY_CORRECT")
        self.assertEqual(r_gross["modified_value"], 478200.0)

        # 4. Update feedback manually
        upd = engine.update_feedback(
            txn_id="TEST-SFT-004",
            feedback_status="NOT_FULLY_CORRECT",
            modified_value=478000.0,
            remarks="Adjusted per final contract note settlement"
        )
        self.assertEqual(upd["status"], "success")
        self.assertEqual(upd["record"]["modified_value"], 478000.0)

        # 5. Check portal JSON export
        portal_json = engine.generate_portal_feedback_json("ABCDE1234F", "2026-27")
        self.assertEqual(portal_json["complianceHeader"]["pan"], "ABCDE1234F")
        self.assertEqual(len(portal_json["feedbackEntries"]), 4)
        self.assertIn("feedbackCode", portal_json["feedbackEntries"][0])

        # 6. Check CSV export
        csv_data = engine.export_feedback_csv("ABCDE1234F", "2026-27")
        self.assertIn("Transaction ID,PAN,Assessment Year", csv_data)
        self.assertIn("TEST-SFT-001", csv_data)
        self.assertIn("DUPLICATE", csv_data)

        # 7. Delete record
        del_res = engine.delete_record("TEST-SFT-001")
        self.assertEqual(del_res["status"], "success")
        self.assertEqual(len(engine.get_records()), 3)

    def test_peak_margin_audit_engine(self):
        """Tests SEBI peak margin penalty reconciliation, automated root-cause detection, and dispute letter drafting."""
        from orchestrator.peak_margin_audit_engine import PeakMarginAuditEngine
        import tempfile
        temp_dir = tempfile.mkdtemp()
        temp_file = os.path.join(temp_dir, "test_peak_margin_ledger.json")
        engine = PeakMarginAuditEngine(data_path=temp_file)
        engine._write_data({"version": "1.0", "penalties": []})

        # 1. Ingest test penalty debits
        sample_penalties = [
            {
                "penalty_id": "TEST-PEN-001",
                "account_id": "zerodha_LV5439",
                "taxpayer_name": "Manvendra Pratap Singh",
                "pan": "ABCDE1234F",
                "trade_date": "2025-09-18",
                "debit_date": "2025-09-22",
                "exchange": "NSE",
                "segment": "F&O",
                "broker": "ZERODHA",
                "shortfall_amount": 145000.0,
                "penalty_rate_pct": 1.0,
                "penalty_amount": 1450.0,
                "gst_amount": 261.0,
                "total_debit": 1711.0,
                "ledger_narration": "NSE F&O Margin Shortfall Penalty for Trade Date 18-Sep-2025",
                "snapshot_window": "WINDOW_2 (11:00 - 12:30)",
                "available_margin": 420000.0,
                "required_margin": 565000.0,
                "dispute_status": "POTENTIAL_DISPUTE",
                "root_cause_type": "HEDGE_EXECUTION_LAG",
                "dispute_strength_score": 95.0,
                "flagged_reason": "Bull call spread short leg filled milliseconds before long hedge leg in same window",
                "statutory_basis": "SEBI Cir CIR/HO/MIRSD/DOP1/CIR/P/2020/146 para 4",
                "notes": "Order logs show hedge legs executed 1.2s apart."
            },
            {
                "penalty_id": "TEST-PEN-002",
                "account_id": "zerodha_EOF450",
                "taxpayer_name": "Nitu Singh",
                "pan": "FGHIJ5678K",
                "trade_date": "2025-11-12",
                "debit_date": "2025-11-15",
                "exchange": "NSE",
                "segment": "F&O",
                "broker": "ZERODHA",
                "shortfall_amount": 210000.0,
                "penalty_rate_pct": 1.0,
                "penalty_amount": 2100.0,
                "gst_amount": 378.0,
                "total_debit": 2478.0,
                "ledger_narration": "NSE F&O Peak Margin Shortfall for 12-Nov-2025",
                "snapshot_window": "WINDOW_4 (14:00 - 15:30)",
                "available_margin": 650000.0,
                "required_margin": 860000.0,
                "dispute_status": "REFUNDED_WAIVED",
                "root_cause_type": "INTRADAY_SQUARE_OFF",
                "dispute_strength_score": 100.0,
                "flagged_reason": "Intraday position squared off before close",
                "statutory_basis": "NSE Circular NCL/CMPL/49340",
                "refund_amount": 2478.0,
                "notes": "Position closed at 15:18."
            }
        ]

        ingest_res = engine.ingest_penalties(sample_penalties)
        self.assertEqual(ingest_res["ingested_count"], 2)
        self.assertEqual(len(engine.get_penalties()), 2)

        # 2. Run automated audit
        audit_res = engine.audit_ledger_penalties(pan="ABCDE1234F")
        metrics = audit_res["metrics"]
        self.assertEqual(metrics["total_penalties_count"], 1)
        self.assertEqual(metrics["disputable_count"], 1)
        self.assertEqual(metrics["total_disputable_amount"], 1711.0)
        self.assertEqual(metrics["total_tax_disallowed_sec37"], 1711.0)

        # 3. Generate formal dispute letter
        letter = engine.generate_dispute_letter("TEST-PEN-001")
        self.assertIn("FORMAL NOTICE OF DISPUTE", letter)
        self.assertIn("CIR/HO/MIRSD/DOP1/CIR/P/2020/146", letter)
        self.assertIn("NSE/INSP/49929", letter)
        self.assertIn("Section 37(1)", letter)
        self.assertIn("Zerodha Broking Limited", letter)
        self.assertIn("Manvendra Pratap Singh", letter)

        # 4. Update dispute status and record refund
        upd_res = engine.update_penalty(
            penalty_id="TEST-PEN-001",
            dispute_status="REFUNDED_WAIVED",
            refund_amount=1711.0,
            dispute_ticket_ref="TKT-ZH-99120"
        )
        self.assertEqual(upd_res["status"], "success")
        self.assertEqual(upd_res["penalty"]["dispute_status"], "REFUNDED_WAIVED")
        self.assertEqual(upd_res["penalty"]["refund_amount"], 1711.0)
        self.assertFalse(upd_res["penalty"]["tax_disallowance_flag"])

        # 5. Export CSV
        csv_data = engine.export_audit_csv()
        self.assertIn("Penalty ID,Account ID,Taxpayer Name", csv_data)
        self.assertIn("TEST-PEN-001", csv_data)
        self.assertIn("HEDGE_EXECUTION_LAG", csv_data)

        # 6. Delete record
        del_res = engine.delete_penalty("TEST-PEN-001")
        self.assertEqual(del_res["status"], "success")
        self.assertEqual(len(engine.get_penalties()), 1)

    def test_banking_compliance_sieve(self):
        """Test Section 269ST cash limit monitoring and SFT Rule 114E banking compliance sieve."""
        import tempfile
        import shutil

        temp_dir = tempfile.mkdtemp()
        test_db = os.path.join(temp_dir, "test_banking_ledger.json")

        try:
            sieve = BankingComplianceSieve(data_path=test_db)

            # Initial state should be 5 default transactions initialized
            records = sieve.get_records()
            self.assertEqual(len(records), 5)

            # 1. Ingest test transactions
            sample_txns = [
                {
                    "txn_id": "TEST-BNK-001",
                    "txn_date": "2025-06-15",
                    "account_number": "XXXX-9876",
                    "bank_name": "HDFC Bank",
                    "txn_type": "CASH_DEPOSIT",
                    "payment_mode": "CASH",
                    "amount": 220000.0,
                    "pan": "ABCDE1234F",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "financial_year": "2025-26",
                    "source_of_funds": "F&O Trading Profits Withdrawal"
                },
                {
                    "txn_id": "TEST-BNK-002",
                    "txn_date": "2025-10-20",
                    "account_number": "XXXX-4321",
                    "bank_name": "ICICI Bank",
                    "txn_type": "CREDIT_CARD_PAYMENT",
                    "payment_mode": "ELECTRONIC_NEFT_RTGS_UPI",
                    "amount": 830000.0,
                    "pan": "ABCDE1234F",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "financial_year": "2025-26",
                    "source_of_funds": "Zerodha Trading P&L Payout"
                }
            ]

            ingest_res = sieve.ingest_records(sample_txns)
            self.assertEqual(ingest_res["ingested_count"], 2)

            # 2. Run automated audit
            audit_res = sieve.audit_banking_compliance(pan="ABCDE1234F", financial_year="2025-26")
            metrics = audit_res["metrics"]
            self.assertGreaterEqual(metrics["total_transactions"], 2)
            self.assertGreaterEqual(metrics["sec269st_breaches"], 1)
            self.assertGreaterEqual(metrics["potential_penalty_271da"], 220000.0)
            self.assertGreaterEqual(metrics["cumulative_credit_card_spend"], 830000.0)

            # 3. Generate CA-ready dossier
            dossier = sieve.generate_compliance_dossier(pan="ABCDE1234F", financial_year="2025-26")
            self.assertIn("SECTION 269ST & SFT HIGH-VALUE BANKING SOURCE OF FUNDS DOSSIER", dossier)
            self.assertIn("PAN: ABCDE1234F", dossier)
            self.assertIn("Section 269ST Cash Violations", dossier)

            # 4. Update transaction
            upd_res = sieve.update_record(
                txn_id="TEST-BNK-002",
                source_of_funds="Updated: F&O Profit Direct Bank Transfer",
                discrepancy_remarks="Verified via Zerodha FY25-26 Ledger"
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["transaction"]["source_of_funds"], "Updated: F&O Profit Direct Bank Transfer")

            # 5. Export CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F", financial_year="2025-26")
            self.assertIn("Transaction ID,PAN,Taxpayer Name", csv_data)
            self.assertIn("TEST-BNK-001", csv_data)

            # 6. Delete transaction
            del_res = sieve.delete_record("TEST-BNK-001")
            self.assertEqual(del_res["status"], "success")

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_iepf_recovery_concierge(self):
        """Test SEBI Unclaimed Dividends, Inactive Folios & Section 124(6) IEPF Recovery Concierge."""
        import tempfile
        import shutil

        temp_dir = tempfile.mkdtemp()
        test_db = os.path.join(temp_dir, "test_iepf_ledger.json")

        try:
            concierge = IepfRecoveryConcierge(data_path=test_db)

            # Initial state: 4 default claims initialized
            claims = concierge.get_claims()
            self.assertEqual(len(claims), 4)

            # 1. Ingest new inactive folio claim
            sample_claims = [
                {
                    "claim_id": "TEST-IEPF-001",
                    "pan": "ABCDE1234F",
                    "claimant_name": "Manvendra Pratap Singh",
                    "company_name": "INFOSYS LIMITED",
                    "symbol": "INFY",
                    "isin": "INE009A01021",
                    "folio_or_client_id": "INFY109283",
                    "holding_type": "PHYSICAL_FOLIO",
                    "rta_name": "KFin Technologies Limited",
                    "rta_contact": "einward.ris@kfintech.com",
                    "shares_count": 50,
                    "current_market_price": 1850.0,
                    "shares_market_value": 92500.0,
                    "unclaimed_dividends_total": 4500.0,
                    "unclaimed_years_count": 4.5,
                    "oldest_dividend_fy": "2020-21",
                    "newest_dividend_fy": "2024-25",
                    "status": "ACTION_REQUIRED_RTA_STAGE",
                    "days_to_forfeiture": 450,
                    "target_demat_account": "1208160012345678"
                }
            ]

            ingest_res = concierge.ingest_claims(sample_claims)
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(concierge.get_claims()), 5)

            # 2. Run automated audit
            audit_res = concierge.audit_iepf_recovery(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertGreaterEqual(metrics["total_claims"], 3)
            self.assertGreaterEqual(metrics["total_recoverable_value"], 100000.0)
            self.assertGreaterEqual(metrics["total_shares_market_value"], 100000.0)
            self.assertGreaterEqual(metrics["total_unclaimed_dividends"], 10000.0)
            self.assertGreaterEqual(metrics["critical_forfeiture_count"], 1)

            # 3. Generate IEPF-5 statutory recovery docket
            docket = concierge.generate_iepf5_docket("TEST-IEPF-001")
            self.assertIn("FORM IEPF-5 STATUTORY RECOVERY DOCKET", docket)
            self.assertIn("Section 124(6)", docket)
            self.assertIn("INFOSYS LIMITED", docket)
            self.assertIn("Manvendra Pratap Singh", docket)
            self.assertIn("STATUTORY INDEMNITY BOND", docket)
            self.assertIn("ADVANCE STAMPED RECEIPT", docket)
            self.assertIn("KFin Technologies Limited", docket)

            # 4. Update claim with SRN and status
            upd_res = concierge.update_claim(
                claim_id="TEST-IEPF-001",
                status="IEPF5_FILED_PENDING_VERIFICATION",
                iepf5_srn="SRN-T8812903",
                notes="Form IEPF-5 uploaded on MCA portal. Acknowledgment generated."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["claim"]["status"], "IEPF5_FILED_PENDING_VERIFICATION")
            self.assertEqual(upd_res["claim"]["iepf5_srn"], "SRN-T8812903")

            # 5. Export CSV
            csv_data = concierge.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Claim ID,PAN,Claimant Name", csv_data)
            self.assertIn("TEST-IEPF-001", csv_data)
            self.assertIn("SRN-T8812903", csv_data)

            # 6. Delete claim
            del_res = concierge.delete_claim("TEST-IEPF-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(concierge.get_claims()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_gift_tax_sieve(self):
        """Validates Section 56(2)(x) Deemed Gift Tax & Below-FMV Off-Market Transfer Sieve."""
        import tempfile
        import shutil
        from orchestrator.gift_tax_sieve import GiftTaxSieve

        temp_dir = tempfile.mkdtemp()
        temp_data_path = os.path.join(temp_dir, "test_gift_tax.json")
        try:
            sieve = GiftTaxSieve(data_path=temp_data_path)

            # 1. Verify default seed records (4 transfers)
            transfers = sieve.get_transfers()
            self.assertEqual(len(transfers), 4)

            # 2. Ingest a sample off-market transfer
            sample_transfer = [
                {
                    "transfer_id": "TEST-GIFT-001",
                    "transfer_date": "2025-08-15",
                    "depository": "CDSL",
                    "slip_reference": "DIS-TEST-9988",
                    "donor_name": "Test Father",
                    "donor_pan": "FATHR1234K",
                    "donor_demat": "1208160011223344",
                    "donee_name": "Manvendra Pratap Singh",
                    "donee_pan": "ABCDE1234F",
                    "donee_demat": "1208160012345678",
                    "relationship": "LINEAL_ASCENDANT",
                    "company_name": "HDFC BANK LIMITED",
                    "symbol": "HDFCBANK",
                    "isin": "INE040A01034",
                    "quantity": 50,
                    "consideration_paid": 0.0,
                    "rule11ua_fmv_per_share": 1600.0,
                    "deed_reference": "GIFT-DEED-TEST-HDFC"
                }
            ]
            ingest_res = sieve.ingest_transfers(sample_transfer)
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_transfers()), 5)

            # 3. Run automated audit
            audit_res = sieve.audit_transfers(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_transfers_count"], 5)
            self.assertGreaterEqual(metrics["total_transfer_fmv"], 798400.0)
            self.assertGreaterEqual(metrics["exempt_relative_fmv"], 584000.0)
            self.assertEqual(metrics["taxable_deemed_gift_total"], 135000.0)
            self.assertEqual(metrics["total_tax_exposure"], 42120.0)
            self.assertEqual(metrics["exempt_relative_count"], 3)
            self.assertEqual(metrics["de_minimis_count"], 1)
            self.assertEqual(metrics["taxable_count"], 1)

            # 4. Generate CA-certified Gift Deed
            deed = sieve.generate_gift_deed("TEST-GIFT-001")
            self.assertIn("DEED OF GIFT OF SHARES & SECURITIES", deed)
            self.assertIn("Section 56(2)(x)", deed)
            self.assertIn("Section 122 of Transfer of Property Act", deed)
            self.assertIn("Rule 11UA", deed)
            self.assertIn("HDFC BANK LIMITED", deed)
            self.assertIn("FATHR1234K", deed)
            self.assertIn("LINEAL_ASCENDANT", deed)

            # 5. Update transfer relationship and deed reference
            upd_res = sieve.update_transfer(
                transfer_id="TEST-GIFT-001",
                relationship="SPOUSE",
                deed_reference="UPDATED-DEED-REF-001",
                notes="Updated to spouse relation for testing."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["transfer"]["relationship"], "SPOUSE")
            self.assertTrue(upd_res["transfer"]["is_relative"])
            self.assertEqual(upd_res["transfer"]["deed_reference"], "UPDATED-DEED-REF-001")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Transfer ID,Transfer Date,Depository,Slip Reference,Donor Name,Donor PAN", csv_data)
            self.assertIn("TEST-GIFT-001", csv_data)
            self.assertIn("HDFCBANK", csv_data)

            # 7. Delete transfer
            del_res = sieve.delete_transfer("TEST-GIFT-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_transfers()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_dividend_bonus_stripping_sieve(self):
        """Validates Section 94(7) Dividend Stripping & Section 94(8) Bonus Stripping Loss Disallowance Sieve."""
        import tempfile
        import shutil
        from orchestrator.dividend_bonus_stripping_sieve import DividendBonusStrippingSieve

        temp_dir = tempfile.mkdtemp()
        temp_data_path = os.path.join(temp_dir, "test_stripping.json")
        try:
            sieve = DividendBonusStrippingSieve(data_path=temp_data_path)

            # 1. Verify default seed records (4 transactions)
            txns = sieve.get_transactions()
            self.assertEqual(len(txns), 4)

            # 2. Ingest a sample dividend stripping trade lot
            sample_trade = [
                {
                    "txn_id": "TEST-STRIP-TATA-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "account_id": "zerodha_LV5439",
                    "broker": "ZERODHA",
                    "demat_account": "1208160012345678",
                    "security_type": "EQUITY_SHARE",
                    "symbol": "TATAMOTORS",
                    "isin": "INE155A01022",
                    "company_name": "TATA MOTORS LIMITED",
                    "action_type": "DIVIDEND",
                    "buy_date": "2024-06-01",
                    "record_date": "2024-06-25",
                    "sell_date": "2024-07-20",
                    "quantity": 100,
                    "buy_price": 1000.0,
                    "sell_price": 850.0,
                    "dividend_per_share": 50.0,
                    "total_dividend_received": 5000.0,
                    "notes": "Test dividend stripping transaction."
                }
            ]
            ingest_res = sieve.ingest_transactions(sample_trade)
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_transactions()), 5)

            # 3. Run automated audit
            audit_res = sieve.audit_transactions(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            # Gross loss on TATA: 100 * (1000 - 850) = 15,000. Disallowed: 5,000 (dividend). Allowable: 10,000.
            # Total disallowed: 20,000 (VEDL) + 110,000 (IOC) + 5,000 (TATA) = 135,000 (under PAN ABCDE1234F)
            self.assertEqual(metrics["total_monitored_transactions"], 4) # 3 default for ABCDE1234F + 1 new
            self.assertEqual(metrics["sec94_7_disallowed_loss"], 25000.0) # 20k VEDL + 5k TATA
            self.assertEqual(metrics["sec94_8_disallowed_loss"], 110000.0)
            self.assertEqual(metrics["total_disallowed_loss"], 135000.0)
            self.assertEqual(metrics["bonus_cost_basis_capitalized"], 110000.0)

            # 4. Generate CA-certified Loss Disallowance Memorandum
            memo = sieve.generate_ca_memorandum(pan="ABCDE1234F")
            self.assertIn("STATUTORY LOSS DISALLOWANCE MEMORANDUM", memo)
            self.assertIn("SECTION 94(7) & SECTION 94(8)", memo)
            self.assertIn("TATAMOTORS", memo)
            self.assertIn("Section 94(7) Disallowance", memo)
            self.assertIn("VEDANTA LIMITED", memo)
            self.assertIn("Form 3CD Clause 33/34", memo)

            # 5. Update transaction notes and verify
            upd_res = sieve.update_transaction(
                txn_id="TEST-STRIP-TATA-001",
                notes="Audited by Tax Partner. Loss disallowance verified."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["transaction"]["notes"], "Audited by Tax Partner. Loss disallowance verified.")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Transaction ID,Taxpayer Name,Taxpayer PAN,Broker,Demat Account", csv_data)
            self.assertIn("TEST-STRIP-TATA-001", csv_data)
            self.assertIn("TATAMOTORS", csv_data)

            # 7. Delete transaction
            del_res = sieve.delete_transaction("TEST-STRIP-TATA-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_transactions()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_income_clubbing_sieve(self):
        """Validates Section 64(1) Spousal & Minor Income Clubbing Sieve & Asset Trace Engine."""
        import tempfile
        import shutil
        from orchestrator.income_clubbing_sieve import IncomeClubbingSieve

        temp_dir = tempfile.mkdtemp()
        temp_data_path = os.path.join(temp_dir, "test_clubbing.json")
        try:
            sieve = IncomeClubbingSieve(data_path=temp_data_path)

            # 1. Verify default seed records (4 transfers)
            transfers = sieve.get_transfers()
            self.assertEqual(len(transfers), 4)

            # 2. Ingest a sample cross-PAN transfer
            sample_transfer = [
                {
                    "transfer_id": "TEST-CLUB-001",
                    "transferor_name": "Manvendra Pratap Singh",
                    "transferor_pan": "ABCDE1234F",
                    "transferee_name": "Nitu Singh",
                    "transferee_pan": "FGHIJ5678K",
                    "relationship": "SPOUSE",
                    "transferee_account_id": "upstox_8588859886",
                    "broker": "UPSTOX",
                    "demat_account": "1208160098765432",
                    "asset_description": "Test Transfer of Capital for F&O Trading",
                    "transfer_date": "2024-08-01",
                    "original_capital_transferred": 300000.0,
                    "current_portfolio_value": 380000.0,
                    "realized_stcg": 50000.0,
                    "realized_ltcg": 20000.0,
                    "dividend_income": 10000.0,
                    "reinvested_accretion_income": 10000.0,
                    "notes": "Test spousal transfer with accretion."
                }
            ]
            ingest_res = sieve.ingest_transfers(sample_transfer)
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_transfers()), 5)

            # 3. Run automated audit
            audit_res = sieve.audit_clubbing(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_transfers"], 4) # 3 default for ABCDE1234F + 1 new
            self.assertGreaterEqual(metrics["total_original_capital"], 1450000.0)
            self.assertGreaterEqual(metrics["total_net_clubbable_income"], 204500.0)
            self.assertEqual(metrics["total_sec10_32_deduction"], 1500.0)
            self.assertGreaterEqual(metrics["total_accretion_exempt"], 30000.0)
            self.assertGreaterEqual(metrics["total_transferor_tax"], 35000.0)

            # 4. Generate CA-certified Schedule SPI Memorandum
            memo = sieve.generate_schedule_spi_memorandum(pan="ABCDE1234F")
            self.assertIn("SCHEDULE SPI (ITR-2 / ITR-3)", memo)
            self.assertIn("SECTION 64(1)(iv)", memo)
            self.assertIn("SECTION 64(1A)", memo)
            self.assertIn("CIT v. Keshavji Morarji", memo)
            self.assertIn("TEST-CLUB-001", memo)
            self.assertIn("Nitu Singh", memo)
            self.assertIn("Section 10(32)", memo)

            # 5. Update transfer notes and accretion
            upd_res = sieve.update_transfer(
                transfer_id="TEST-CLUB-001",
                reinvested_accretion_income=15000.0,
                notes="Audited by Senior Partner. Reinvested accretion verified at ₹15,000."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["transfer"]["reinvested_accretion_income"], 15000.0)
            self.assertEqual(upd_res["transfer"]["net_clubbable_income"], 65000.0)

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Transfer ID,Transfer Date,Transferor Name,Transferor PAN,Transferee Name", csv_data)
            self.assertIn("TEST-CLUB-001", csv_data)

            # 7. Delete transfer
            del_res = sieve.delete_transfer("TEST-CLUB-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_transfers()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_tds_tcs_206ab_sieve(self):
        """Validates Section 206AB & Section 206CCA Higher Rate TDS/TCS Sieve, Non-Filer Verification, & Refund Generator."""
        import tempfile
        import shutil
        from orchestrator.tds_tcs_206ab_sieve import TdsTcs206AbSieve

        temp_dir = tempfile.mkdtemp()
        temp_file = os.path.join(temp_dir, "test_206ab_ledger.json")

        try:
            sieve = TdsTcs206AbSieve(data_path=temp_file)

            # 1. Initial seed data verification
            records = sieve.get_records()
            self.assertEqual(len(records), 4)
            rel_div = next(r for r in records if r["record_id"] == "206AB-2025-DIV-001")
            self.assertEqual(rel_div["compliance_status"], "EXCESS_TDS_REFUND_CLAIMABLE")
            self.assertEqual(rel_div["excess_tds_deducted"], 10000.0)

            # 2. Ingest new test record
            test_rec = {
                "record_id": "TEST-206AB-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "relevant_ay": "2024-25",
                "itr_filed": True,
                "itr_filing_date": "2024-07-28",
                "itr_ack_number": "281920391823901",
                "itr_form": "ITR-3",
                "itr_section": "139(1)",
                "prior_year_tds_tcs_aggregate": 145000.0,
                "deductor_name": "INFOSYS LIMITED (Computershare RTA)",
                "deductor_tan": "BLRI00987Z",
                "section_code": "194",
                "income_nature": "Dividend on Equity Shares",
                "gross_amount": 200000.0,
                "normal_rate_pct": 10.0,
                "actual_rate_deducted_pct": 20.0,
                "declaration_reference": "DECL-206AB-2025-INFY-01",
                "notes": "Test dividend with wrongful 20% higher TDS."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_records()), 5)

            # 3. Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 3) # 2 default for ABCDE1234F + 1 test
            self.assertEqual(metrics["specified_persons_count"], 0)
            self.assertEqual(metrics["excess_refund_count"], 2)
            self.assertEqual(metrics["refund_claimable_amount"], 30000.0) # 10000 + 20000

            # 4. Generate CA-Certified Statutory Declaration
            decl = sieve.generate_declaration("TEST-206AB-001")
            self.assertIn("SECTION 206AB & SECTION 206CCA", decl)
            self.assertIn("NON-SPECIFIED PERSON", decl)
            self.assertIn("281920391823901", decl)
            self.assertIn("INFOSYS LIMITED", decl)
            self.assertIn("EXCESS TAX DEDUCTED AT SOURCE", decl)
            self.assertIn("20,000.00", decl)

            # 5. Update record to compliant rate
            upd_res = sieve.update_record(
                record_id="TEST-206AB-001",
                actual_rate_deducted_pct=10.0,
                notes="Deductor accepted declaration and issued refund credit note."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["excess_tds_deducted"], 0.0)
            self.assertEqual(upd_res["record"]["compliance_status"], "COMPLIANT_NORMAL_RATE")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Record ID,Taxpayer Name,Taxpayer PAN,Relevant AY", csv_data)
            self.assertIn("TEST-206AB-001", csv_data)

            # 7. Delete record
            del_res = sieve.delete_record("TEST-206AB-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_vda_tds_194s_sieve(self):
        """Validates Section 194S & Section 206AB VDA/Crypto Broker TDS Discrepancy & Reconciliation Sieve."""
        import tempfile
        import shutil
        from orchestrator.vda_tds_194s_sieve import VdaTds194sSieve

        temp_dir = tempfile.mkdtemp()
        temp_file = os.path.join(temp_dir, "test_vda_194s_ledger.json")

        try:
            sieve = VdaTds194sSieve(data_path=temp_file)

            # 1. Initial seed data verification
            records = sieve.get_records()
            self.assertEqual(len(records), 5)
            wzx_rec = next(r for r in records if r["record_id"] == "VDA-TDS-2025-WZX-001")
            self.assertEqual(wzx_rec["compliance_status"], "EXCESS_206AB_DEDUCTED")
            self.assertEqual(wzx_rec["excess_tds_deducted"], 26000.0)

            csw_rec = next(r for r in records if r["record_id"] == "VDA-TDS-2025-CSW-001")
            self.assertEqual(csw_rec["compliance_status"], "TDS_UNCREDITED_IN_26AS")
            self.assertEqual(csw_rec["tds_uncredited_amount"], 5200.0)

            # 2. Ingest new test record
            test_rec = {
                "record_id": "TEST-VDA-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "platform_or_counterparty": "KuCoin P2P Counterparty",
                "deductor_tan": "PAN: GHIJK1122L",
                "platform_type": "FOREIGN_P2P",
                "token_symbol": "BTC",
                "token_name": "Bitcoin",
                "transaction_date": "2024-10-15",
                "gross_consideration": 1000000.0,
                "statutory_rate_pct": 1.0,
                "actual_rate_deducted_pct": 5.0,
                "tds_deposited_26as": 0.0,
                "form_26as_ack_ref": "",
                "form_16e_issued": False,
                "itr_filed_under_139_1": True,
                "itr_ack_number": "281920391823901",
                "notes": "Test P2P sale with wrongful 5% higher TDS deducted."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_records()), 6)

            # 3. Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 5) # 4 default + 1 test
            self.assertEqual(metrics["excess_206ab_count"], 2) # WZX + test
            self.assertEqual(metrics["total_excess_206ab"], 66000.0) # 26000 + 40000

            # 4. Generate CA Legal Requisition & Notice
            notice = sieve.generate_reconciliation_notice("TEST-VDA-001")
            self.assertIn("SECTION 194S & SECTION 206AB", notice)
            self.assertIn("KuCoin P2P Counterparty", notice)
            self.assertIn("EXCESS SECTION 206AB DEDUCTION", notice)
            self.assertIn("40,000.00", notice)
            self.assertIn("281920391823901", notice)

            # 5. Update record to compliant state
            upd_res = sieve.update_record(
                record_id="TEST-VDA-001",
                actual_rate_deducted_pct=1.0,
                tds_deposited_26as=10000.0,
                form_26as_ack_ref="26AS-TEST-10000",
                form_16e_issued=True,
                notes="Counterparty rectified rate to 1% and deposited challan in 26AS."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["excess_tds_deducted"], 0.0)
            self.assertEqual(upd_res["record"]["tds_uncredited_amount"], 0.0)
            self.assertEqual(upd_res["record"]["compliance_status"], "COMPLIANT_MATCHED")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Record ID,Taxpayer Name,Taxpayer PAN,Financial Year", csv_data)
            self.assertIn("TEST-VDA-001", csv_data)

            # 7. Delete record
            del_res = sieve.delete_record("TEST-VDA-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 5)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_lrs_tcs_206c1g_sieve(self):
        """Validates Section 206C(1G) LRS Foreign Remittance TCS Sieve, Multi-Bank Threshold, & Refund Engine."""
        import tempfile
        import shutil
        from orchestrator.lrs_tcs_206c1g_sieve import LrsTcs206c1gSieve

        temp_dir = tempfile.mkdtemp()
        temp_file = os.path.join(temp_dir, "test_lrs_206c1g_ledger.json")

        try:
            sieve = LrsTcs206c1gSieve(data_path=temp_file)

            # 1. Initial seed data verification
            records = sieve.get_records()
            self.assertEqual(len(records), 4)
            icici_rec = next(r for r in records if r["remittance_id"] == "LRS-2025-ICICI-001")
            self.assertEqual(icici_rec["compliance_status"], "EXCESS_TCS_COLLECTED")
            self.assertEqual(icici_rec["excess_tcs_collected"], 56500.0)

            sbi_rec = next(r for r in records if r["remittance_id"] == "LRS-2025-SBI-001")
            self.assertEqual(sbi_rec["compliance_status"], "TCS_UNCREDITED_IN_26AS")
            self.assertEqual(sbi_rec["tcs_uncredited_amount"], 67360.0)

            # 2. Ingest new test remittance
            test_rec = {
                "remittance_id": "TEST-LRS-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "financial_year": "2024-25",
                "remittance_date": "2024-04-10",
                "bank_name": "AXIS BANK LIMITED",
                "bank_branch": "Indiranagar, Bangalore",
                "ad_code": "0710033",
                "deductor_tan": "BLRA00987K",
                "remittance_purpose": "INVESTMENT_EQUITY_SECURITIES",
                "purpose_description": "Initial funding of US brokerage account",
                "currency": "USD",
                "foreign_amount": 5000.0,
                "fx_rate": 84.0,
                "inr_amount": 420000.0,
                "cumulative_fy_prior_remittances": 0.0,
                "actual_tcs_collected": 84000.0,
                "tcs_deposited_26as": 84000.0,
                "form_26as_ref": "26AS-AXIS-84000",
                "notes": "Bank wrongfully collected 20% TCS on first remittance below ₹7L threshold."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(ingest_res["ingested_count"], 1)
            self.assertEqual(len(sieve.get_records()), 5)

            # 3. Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 4) # 3 default + 1 test
            self.assertEqual(metrics["threshold_utilized"], 700000.0)
            self.assertEqual(metrics["threshold_remaining"], 0.0)

            # 4. Generate CA Bank Declaration & Requisition Notice
            notice = sieve.generate_bank_requisition_notice("TEST-LRS-001")
            self.assertIn("SECTION 206C(1G)", notice)
            self.assertIn("AXIS BANK LIMITED", notice)
            self.assertIn("7,00,000", notice)
            self.assertIn("EXCESS TCS OVER-COLLECTED", notice)
            self.assertIn("84,000.00", notice)

            # 5. Update record to compliant refunded state
            upd_res = sieve.update_record(
                remittance_id="TEST-LRS-001",
                actual_tcs_collected=0.0,
                tcs_deposited_26as=0.0,
                notes="Bank accepted declaration and reversed wrongful ₹84,000 TCS charge."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["excess_tcs_collected"], 0.0)
            self.assertEqual(upd_res["record"]["compliance_status"], "COMPLIANT_MATCHED")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Remittance ID,Taxpayer Name,Taxpayer PAN,Financial Year", csv_data)
            self.assertIn("TEST-LRS-001", csv_data)

            # 7. Delete record
            del_res = sieve.delete_record("TEST-LRS-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_cash_withdrawal_194n_sieve(self):
        """Validates Section 194N cash withdrawal banking TDS sieve, regular filer vs non-filer rates, and audit."""
        import tempfile
        import shutil
        from orchestrator.cash_withdrawal_194n_sieve import (
            CashWithdrawal194nSieve
        )

        # 1. Test statutory calculation rules
        # Regular Filer below ₹1 Crore: Nil TDS
        res1 = CashWithdrawal194nSieve.calculate_statutory_tds(
            withdrawal_amount=5000000.0,
            prior_cumulative_withdrawals=0.0,
            is_regular_filer=True
        )
        self.assertEqual(res1["statutory_tds_amount"], 0.0)
        self.assertEqual(res1["statutory_tds_rate_pct"], 0.0)

        # Regular Filer crossing ₹1 Crore: 2% on excess
        res2 = CashWithdrawal194nSieve.calculate_statutory_tds(
            withdrawal_amount=5000000.0,
            prior_cumulative_withdrawals=8000000.0, # Total = 1.3 Cr, excess = 30L
            is_regular_filer=True
        )
        self.assertEqual(res2["statutory_tds_amount"], 60000.0) # 2% of 30L = 60,000
        self.assertEqual(res2["statutory_tds_rate_pct"], 1.2)

        # Non-Filer: 2% on ₹20L to ₹1Cr, 5% above ₹1Cr
        res3 = CashWithdrawal194nSieve.calculate_statutory_tds(
            withdrawal_amount=3000000.0,
            prior_cumulative_withdrawals=0.0, # Total = 30L, excess over 20L = 10L
            is_regular_filer=False
        )
        self.assertEqual(res3["statutory_tds_amount"], 20000.0) # 2% of 10L = 20,000

        # Exempt broker settlement
        res4 = CashWithdrawal194nSieve.calculate_statutory_tds(
            withdrawal_amount=15000000.0,
            prior_cumulative_withdrawals=0.0,
            is_regular_filer=True,
            exemption_category="EXEMPT_STOCK_BROKER_SETTLEMENT"
        )
        self.assertEqual(res4["statutory_tds_amount"], 0.0)

        # 2. Test ledger persistence and audit in isolated temp directory
        temp_dir = tempfile.mkdtemp()
        temp_ledger_path = os.path.join(temp_dir, "test_cash_194n_ledger.json")

        try:
            sieve = CashWithdrawal194nSieve(data_path=temp_ledger_path)
            self.assertEqual(len(sieve.get_records()), 4)

            # Ingest a new test record with wrongful non-filer deduction
            test_rec = {
                "withdrawal_id": "TEST-CW-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "financial_year": "2024-25",
                "transaction_date": "2024-11-01",
                "bank_name": "KOTAK MAHINDRA BANK",
                "bank_branch": "Indiranagar, Bangalore",
                "account_number": "1234567890",
                "account_type": "CURRENT_ACCOUNT",
                "deductor_tan": "BLRK01928G",
                "withdrawal_amount": 4000000.0,
                "withdrawal_purpose": "EQUITY_PHYSICAL_SETTLEMENT",
                "is_regular_filer": True,
                "itr_v_history": [
                    {"ay": "2023-24", "ack_no": "992817263541", "filed_date": "2023-07-28", "section": "139(1)"}
                ],
                "exemption_category": "NONE",
                "actual_tds_deducted": 40000.0,
                "actual_tds_rate_pct": 2.0,
                "tds_deposited_26as": 40000.0,
                "challan_bsr_code": "0410098",
                "challan_serial_no": "00119",
                "notes": "Bank applied 2% TDS on ₹20L excess despite regular filer status."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 5)

            # Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 5)
            self.assertGreater(metrics["total_excess_tds_recoverable"], 0.0)

            # Generate CA Bank Declaration & Requisition Notice
            notice = sieve.generate_bank_requisition_notice("TEST-CW-001")
            self.assertIn("SECTION 194N", notice)
            self.assertIn("KOTAK MAHINDRA BANK", notice)
            self.assertIn("1,00,00,000", notice)
            self.assertIn("EXCESS TDS WRONGFULLY DEDUCTED", notice)
            self.assertIn("40,000.00", notice)

            # Update record to reflect bank reversal
            upd_res = sieve.update_record(
                withdrawal_id="TEST-CW-001",
                actual_tds_deducted=0.0,
                actual_tds_rate_pct=0.0,
                tds_deposited_26as=0.0,
                notes="Bank accepted declaration and reversed wrongful ₹40,000 TDS charge."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["excess_tds_deducted"], 0.0)

            # Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Withdrawal ID,Taxpayer Name,Taxpayer PAN,Financial Year", csv_data)
            self.assertIn("TEST-CW-001", csv_data)

            # Delete record
            del_res = sieve.delete_record("TEST-CW-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_speculative_loss_73_sieve(self):
        """Validates Section 43(5) & Section 73 intraday speculative loss quarantine, Section 80 timeliness, and Schedule CFL tracking."""
        import tempfile
        import shutil
        from orchestrator.speculative_loss_73_sieve import (
            SpeculativeLoss73Sieve
        )

        # 1. Statutory calculation rules u/s 73(2) and Section 80
        # On-time filing in AY 2024-25 evaluated in AY 2025-26 (1 year elapsed, 3 remaining)
        res1 = SpeculativeLoss73Sieve.calculate_expiry_and_eligibility(
            assessment_year="2024-25",
            current_assessment_year="2025-26",
            speculative_pnl=-250000.0,
            filing_date="2024-07-25",
            due_date="2024-07-31"
        )
        self.assertTrue(res1["is_loss"])
        self.assertEqual(res1["loss_amount"], 250000.0)
        self.assertEqual(res1["years_elapsed"], 1)
        self.assertEqual(res1["years_remaining"], 3)
        self.assertEqual(res1["expiry_assessment_year"], "2028-29")
        self.assertTrue(res1["is_sec80_compliant"])
        self.assertEqual(res1["initial_status"], "ACTIVE_CARRIED_FORWARD")

        # Belated filing after due date: forfeited u/s 80
        res2 = SpeculativeLoss73Sieve.calculate_expiry_and_eligibility(
            assessment_year="2023-24",
            current_assessment_year="2025-26",
            speculative_pnl=-100000.0,
            filing_date="2023-11-20",
            due_date="2023-07-31"
        )
        self.assertFalse(res2["is_sec80_compliant"])
        self.assertEqual(res2["initial_status"], "FORFEITED_BELATED_RETURN")

        # 4-year limit elapsed (e.g. AY 2020-21 in AY 2025-26 is 5 years elapsed): expired
        res3 = SpeculativeLoss73Sieve.calculate_expiry_and_eligibility(
            assessment_year="2020-21",
            current_assessment_year="2025-26",
            speculative_pnl=-50000.0,
            filing_date="2020-07-15",
            due_date="2020-07-31"
        )
        self.assertEqual(res3["years_remaining"], 0)
        self.assertEqual(res3["initial_status"], "EXPIRED_UNABSORBED")

        # 2. Ledger persistence and audit in isolated temp directory
        temp_dir = tempfile.mkdtemp()
        temp_ledger_path = os.path.join(temp_dir, "test_spec_73_ledger.json")

        try:
            sieve = SpeculativeLoss73Sieve(data_path=temp_ledger_path)
            self.assertEqual(len(sieve.get_records()), 4)

            # Ingest a new test record with illegal cross-set-off against F&O profits
            test_rec = {
                "record_id": "TEST-SPEC-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "assessment_year": "2024-25",
                "financial_year": "2023-24",
                "broker": "GROWW",
                "intraday_equity_turnover": 5000000.0,
                "speculative_pnl": -150000.0,
                "fo_derivative_pnl": 750000.0,
                "capital_gains_stcg_ltcg": 200000.0,
                "itr_filing_date": "2024-07-20",
                "itr_due_date": "2024-07-31",
                "filed_under_section": "139(1)",
                "attempted_illegal_cross_setoff": 150000.0,
                "notes": "Attempted to offset intraday loss against F&O derivative profit."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 5)

            # Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 5)
            self.assertGreater(metrics["illegal_cross_setoff_amount"], 0.0)

            # Generate CA Clause 32 memorandum
            memo = sieve.generate_clause_32_memorandum("TEST-SPEC-001")
            self.assertIn("SECTION 43(5) & SECTION 73", memo)
            self.assertIn("GROWW", memo)
            self.assertIn("150,000.00", memo)
            self.assertIn("ILLEGAL_CROSS_SETOFF_DETECTED", memo)

            # Update record to clear illegal offset and set proper quarantine
            upd_res = sieve.update_record(
                record_id="TEST-SPEC-001",
                attempted_illegal_cross_setoff=0.0,
                schedule_cfl_ref="ITR3-CFL-AY2425-SPEC-TEST",
                notes="Illegal offset quarantined. Quarantined u/s 73(1)."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["attempted_illegal_cross_setoff"], 0.0)

            # Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Record ID,Taxpayer Name,Taxpayer PAN,Assessment Year", csv_data)
            self.assertIn("TEST-SPEC-001", csv_data)

            # Delete record
            del_res = sieve.delete_record("TEST-SPEC-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 4)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_capital_loss_74_sieve(self):
        """Validates Section 70, 71 & 74 capital loss quarantine, STCL vs LTCL rules, Section 80 timeliness, and Schedule CFL tracking."""
        import tempfile
        import shutil
        from orchestrator.capital_loss_74_sieve import (
            CapitalLoss74Sieve
        )

        # 1. Statutory calculation rules u/s 70, 71, 74 and Section 80
        # On-time filing in AY 2024-25 evaluated in AY 2025-26 (1 year elapsed, 7 remaining)
        res1 = CapitalLoss74Sieve.calculate_capital_loss_eligibility(
            assessment_year="2024-25",
            current_assessment_year="2025-26",
            stcl_incurred=0.0,
            ltcl_incurred=300000.0,
            filing_date="2024-07-25",
            due_date="2024-07-31"
        )
        self.assertTrue(res1["is_loss"])
        self.assertEqual(res1["total_loss"], 300000.0)
        self.assertEqual(res1["years_elapsed"], 1)
        self.assertEqual(res1["years_remaining"], 7)
        self.assertEqual(res1["expiry_assessment_year"], "2032-33")
        self.assertTrue(res1["is_sec80_compliant"])
        self.assertEqual(res1["initial_status"], "ACTIVE_CARRIED_FORWARD")

        # Belated filing after due date: forfeited u/s 80
        res2 = CapitalLoss74Sieve.calculate_capital_loss_eligibility(
            assessment_year="2023-24",
            current_assessment_year="2025-26",
            stcl_incurred=150000.0,
            ltcl_incurred=0.0,
            filing_date="2023-11-25",
            due_date="2023-07-31"
        )
        self.assertFalse(res2["is_sec80_compliant"])
        self.assertEqual(res2["initial_status"], "FORFEITED_BELATED_RETURN")

        # Illegal LTCL vs STCG offset
        res3 = CapitalLoss74Sieve.calculate_capital_loss_eligibility(
            assessment_year="2024-25",
            current_assessment_year="2025-26",
            stcl_incurred=0.0,
            ltcl_incurred=200000.0,
            filing_date="2024-07-20",
            due_date="2024-07-31",
            attempted_illegal_stcg_setoff=200000.0
        )
        self.assertEqual(res3["initial_status"], "ILLEGAL_LTCL_VS_STCG_SETOFF")

        # 2. Ledger persistence and audit in isolated temp directory
        temp_dir = tempfile.mkdtemp()
        temp_ledger_path = os.path.join(temp_dir, "test_cap_loss_74_ledger.json")

        try:
            sieve = CapitalLoss74Sieve(data_path=temp_ledger_path)
            self.assertEqual(len(sieve.get_records()), 5)

            # Ingest a new test record with illegal LTCL vs STCG offset
            test_rec = {
                "record_id": "TEST-CL-001",
                "taxpayer_name": "Manvendra Pratap Singh",
                "taxpayer_pan": "ABCDE1234F",
                "assessment_year": "2024-25",
                "financial_year": "2023-24",
                "broker": "KOTAK_SECURITIES",
                "loss_type": "LTCL_112A",
                "description": "Long-term loss on bluechip equities with improper STCG offset",
                "stcg_111a_amount": 200000.0,
                "stcg_slab_amount": 0.0,
                "ltcg_112a_amount": 0.0,
                "ltcg_112_amount": 0.0,
                "stcl_incurred": 0.0,
                "ltcl_incurred": 120000.0,
                "fo_business_income": 500000.0,
                "itr_filing_date": "2024-07-22",
                "itr_due_date": "2024-07-31",
                "filed_under_section": "139(1)",
                "attempted_illegal_stcg_setoff": 120000.0,
                "notes": "Attempted to offset ₹1.2L LTCL against ₹2.0L STCG."
            }
            ingest_res = sieve.ingest_records([test_rec])
            self.assertEqual(ingest_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 6)

            # Run automated audit
            audit_res = sieve.audit_records(pan="ABCDE1234F")
            metrics = audit_res["metrics"]
            self.assertEqual(metrics["total_monitored_records"], 6)
            self.assertGreater(metrics["total_illegal_ltcl_vs_stcg"], 0.0)

            # Generate CA memorandum
            memo = sieve.generate_memorandum("TEST-CL-001")
            self.assertIn("SECTIONS 70, 71 AND 74", memo)
            self.assertIn("KOTAK_SECURITIES", memo)
            self.assertIn("120,000.00", memo)
            self.assertIn("ILLEGAL_LTCL_VS_STCG_SETOFF", memo)

            # Update record to correct illegal offset
            upd_res = sieve.update_record(
                record_id="TEST-CL-001",
                attempted_illegal_stcg_setoff=0.0,
                schedule_cfl_ref="ITR2-CFL-AY2425-LTCL-TEST",
                notes="Illegal offset reversed. LTCL quarantined u/s 70(3)."
            )
            self.assertEqual(upd_res["status"], "success")
            self.assertEqual(upd_res["record"]["attempted_illegal_stcg_setoff"], 0.0)

            # Export RFC-4180 CSV
            csv_data = sieve.export_audit_csv(pan="ABCDE1234F")
            self.assertIn("Record ID,Taxpayer Name,Taxpayer PAN,Assessment Year", csv_data)
            self.assertIn("TEST-CL-001", csv_data)

            # Delete record
            del_res = sieve.delete_record("TEST-CL-001")
            self.assertEqual(del_res["status"], "success")
            self.assertEqual(len(sieve.get_records()), 5)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_foreign_retirement_89a_sieve(self):
        """Tests Section 89A Foreign Retirement Accounts relief, Form 10-EE deferrals, and Form 67 FTC capping."""
        from orchestrator.foreign_retirement_89a_sieve import ForeignRetirement89ASieve
        import tempfile
        import shutil

        temp_dir = tempfile.mkdtemp()
        try:
            temp_file = os.path.join(temp_dir, "test_foreign_retirement_ledger.json")
            sieve = ForeignRetirement89ASieve(data_path=temp_file)

            # 1. Verify seed ingestion and calculations
            ledger = sieve.get_ledger()
            accounts = ledger["accounts"]
            self.assertEqual(len(accounts), 5)
            summary = sieve.get_summary()
            self.assertGreater(summary["total_portfolio_balance_inr"], 0.0)
            self.assertGreater(summary["total_deferred_accrual_inr"], 0.0)
            self.assertGreater(summary["total_at_risk_accrual_inr"], 0.0)
            self.assertGreater(summary["total_eligible_ftc_inr"], 0.0)

            # 2. Test audit rules
            findings = ledger["audit_findings"]
            finding_codes = [f["code"] for f in findings]
            self.assertIn("MISSING_FORM_10EE", finding_codes)
            self.assertIn("FORM_67_PENDING", finding_codes)

            # 3. Test Form 10-EE and Form 67 memorandum generation
            memo_10ee = sieve.generate_form_10ee_memorandum()
            self.assertIn("FORM 10-EE STATUTORY EXERCISE MEMORANDUM", memo_10ee)
            self.assertIn("Section 89A", memo_10ee)
            self.assertIn("FRA-US-401K-001", memo_10ee)

            docket_67 = sieve.generate_form_67_docket()
            self.assertIn("FORM 67 STATUTORY FOREIGN TAX CREDIT", docket_67)
            self.assertIn("Rule 128", docket_67)
            self.assertIn("Section 90", docket_67)

            # 4. Ingest new account
            new_acc = {
                "account_id": "TEST-FRA-US-001",
                "account_name": "Vanguard 403(b) Retirement Plan",
                "country_code": "USA",
                "country_name": "United States of America",
                "plan_type": "403(b)",
                "custodian": "Vanguard Group Inc.",
                "account_number": "VANG-403B-119922",
                "year_opened": "2020",
                "form_10ee_status": "EXERCISED",
                "form_10ee_ack_number": "10EE202425990011",
                "form_10ee_filing_date": "2024-07-28",
                "currency": "USD",
                "exchange_rate_sbi_ttbr": 84.50,
                "closing_balance_foreign": 50000.0,
                "annual_accrual_income_foreign": 3500.0,
                "current_year_distribution_foreign": 0.0,
                "foreign_tax_withheld_foreign": 0.0,
                "schedule_fa_table": "Table B (Depository/Custodian)",
                "schedule_fa_reported": True,
                "form_67_required": False,
                "form_67_status": "NOT_APPLICABLE",
                "form_67_ack_number": "",
                "notes": "Vanguard 403(b) test account"
            }
            ingest_res = sieve.ingest_account(new_acc)
            self.assertEqual(ingest_res["status"], "SUCCESS")

            refreshed = sieve.get_ledger()
            self.assertEqual(len(refreshed["accounts"]), 6)

            # 5. Update account
            upd_res = sieve.update_account("TEST-FRA-US-001", {"closing_balance_foreign": 55000.0})
            self.assertEqual(upd_res["status"], "SUCCESS")
            self.assertEqual(upd_res["account"]["closing_balance_foreign"], 55000.0)

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_csv()
            self.assertIn("account_id,account_name,country_code", csv_data)
            self.assertIn("TEST-FRA-US-001", csv_data)

            # 7. Delete account
            del_res = sieve.delete_account("TEST-FRA-US-001")
            self.assertEqual(del_res["status"], "SUCCESS")
            self.assertEqual(len(sieve.get_ledger()["accounts"]), 5)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_unexplained_credits_115bbe_sieve(self):
        """Tests Section 68/69 cash credits, 3-limbed substantiation, and Section 115BBE 78% penal tax defense."""
        from orchestrator.unexplained_cash_credits_115bbe_sieve import UnexplainedCashCredits115BbeSieve
        import tempfile
        import shutil

        temp_dir = tempfile.mkdtemp()
        try:
            temp_file = os.path.join(temp_dir, "test_115bbe_ledger.json")
            sieve = UnexplainedCashCredits115BbeSieve(data_path=temp_file)

            # 1. Verify seed ingestion and calculations
            ledger = sieve.get_ledger()
            credits = ledger["credits"]
            self.assertEqual(len(credits), 5)

            summary = sieve.get_summary()
            self.assertEqual(summary["total_credits_count"], 5)
            self.assertEqual(summary["total_inflows_inr"], 8250000.0)
            self.assertEqual(summary["effective_penal_rate_pct"], 78.0)
            self.assertEqual(summary["total_penal_rate_pct"], 84.0)
            self.assertGreater(summary["total_tax_115bbe_exposure_inr"], 0.0)
            self.assertGreater(summary["total_penalty_271aac_exposure_inr"], 0.0)

            # 2. Test audit findings
            findings = ledger["audit_findings"]
            codes = [f["code"] for f in findings]
            self.assertIn("UNEXPLAINED_CREDIT_HIGH_RISK", codes)
            self.assertIn("MISSING_LOAN_AGREEMENT", codes)

            # 3. Test legal substantiation dossier generation
            memo = sieve.generate_substantiation_memorandum()
            self.assertIn("SECTION 115BBE PENAL TAX DEFENCE MEMORANDUM", memo)
            self.assertIn("CIT v. Lovely Exports", memo)
            self.assertIn("78.00%", memo)
            self.assertIn("CR-2024-001", memo)

            # 4. Ingest new credit
            new_cr = {
                "credit_id": "TEST-CR-999",
                "transaction_date": "2025-02-14",
                "credit_amount_inr": 500000.0,
                "inflow_category": "BROKER_MARGIN_DEPOSIT",
                "destination_account": "Upstox Pool A/c",
                "source_name": "Aditya Vardhan Sharma",
                "source_pan": "AAAPS1234K",
                "source_bank": "Axis Bank Ltd",
                "source_account_no": "91201004829102",
                "payment_mode": "IMPS",
                "utr_ref_number": "AXISN25021499102",
                "statutory_section": "Section 68",
                "identity_verified": True,
                "creditworthiness_verified": True,
                "genuineness_verified": True,
                "documentary_proof_status": "COMPLETE",
                "supporting_documents": ["Axis Bank Debit Extract"],
                "notes": "Test margin deposit"
            }
            ingest_res = sieve.ingest_credit(new_cr)
            self.assertEqual(ingest_res["status"], "SUCCESS")

            refreshed = sieve.get_ledger()
            self.assertEqual(len(refreshed["credits"]), 6)

            # 5. Update credit
            upd_res = sieve.update_credit("TEST-CR-999", {"notes": "Updated audit note"})
            self.assertEqual(upd_res["status"], "SUCCESS")
            self.assertEqual(upd_res["credit"]["notes"], "Updated audit note")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_csv()
            self.assertIn("credit_id,transaction_date,credit_amount_inr", csv_data)
            self.assertIn("TEST-CR-999", csv_data)

            # 7. Delete credit
            del_res = sieve.delete_credit("TEST-CR-999")
            self.assertEqual(del_res["status"], "SUCCESS")
            self.assertEqual(len(sieve.get_ledger()["credits"]), 5)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_cash_loan_269ss_269t_sieve(self):
        """Tests Section 269SS & 269T cash loan prohibition, 100% penalties u/s 271D/271E, and Form 3CD reporting."""
        from orchestrator.cash_loan_269ss_269t_sieve import CashLoan269ss269tSieve
        import tempfile
        import shutil

        temp_dir = tempfile.mkdtemp()
        try:
            temp_file = os.path.join(temp_dir, "test_269ss_269t_ledger.json")
            sieve = CashLoan269ss269tSieve(data_path=temp_file)

            # 1. Verify seed ingestion and calculations
            ledger = sieve.get_ledger()
            txns = ledger["transactions"]
            self.assertEqual(len(txns), 5)

            summary = sieve.get_summary()
            self.assertEqual(summary["total_txns_count"], 5)
            self.assertEqual(summary["total_txns_amount_inr"], 945000.0)
            self.assertGreater(summary["total_penalty_271d_inr"], 0.0)
            self.assertGreater(summary["total_penalty_271e_inr"], 0.0)
            self.assertEqual(summary["statutory_threshold_limit_inr"], 20000.0)

            # 2. Test audit findings
            findings = ledger["audit_findings"]
            codes = [f["code"] for f in findings]
            self.assertIn("SEC_269SS_CONTRAVENTION", codes)
            self.assertIn("SEC_269T_CONTRAVENTION", codes)

            # 3. Test Form 3CD memorandum generation
            memo = sieve.generate_form_3cd_memorandum()
            self.assertIn("FORM 3CD CLAUSE 31 AUDIT DOCKET", memo)
            self.assertIn("Section 269SS", memo)
            self.assertIn("Section 269T", memo)
            self.assertIn("CIT v. Worldwide Fund for Nature", memo)

            # 4. Ingest new transaction
            new_txn = {
                "txn_id": "TEST-TXN-999",
                "transaction_date": "2025-02-10",
                "transaction_type": "ACCEPTANCE_LOAN",
                "statutory_section": "Section 269SS",
                "party_name": "Test Associate",
                "party_pan": "ABCDE1234F",
                "party_relationship": "Trader",
                "transaction_amount_inr": 100000.0,
                "payment_mode": "ACCOUNT_PAYEE_CHEQUE",
                "bank_name": "ICICI Bank",
                "cheque_or_utr_no": "CHQ-991029",
                "is_account_payee": True,
                "outstanding_prior_balance_inr": 0.0,
                "form_3cd_clause": "Clause 31(a)",
                "reasonable_cause_invoked": False,
                "reasonable_cause_grounds": "",
                "notes": "Test compliant loan"
            }
            ingest_res = sieve.ingest_transaction(new_txn)
            self.assertEqual(ingest_res["status"], "SUCCESS")

            refreshed = sieve.get_ledger()
            self.assertEqual(len(refreshed["transactions"]), 6)

            # 5. Update transaction
            upd_res = sieve.update_transaction("TEST-TXN-999", {"notes": "Updated audit memo note"})
            self.assertEqual(upd_res["status"], "SUCCESS")
            self.assertEqual(upd_res["transaction"]["notes"], "Updated audit memo note")

            # 6. Export RFC-4180 CSV
            csv_data = sieve.export_csv()
            self.assertIn("txn_id,transaction_date,transaction_type", csv_data)
            self.assertIn("TEST-TXN-999", csv_data)

            # 7. Delete transaction
            del_res = sieve.delete_transaction("TEST-TXN-999")
            self.assertEqual(del_res["status"], "SUCCESS")
            self.assertEqual(len(sieve.get_ledger()["transactions"]), 5)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_transfer_pricing_92e_sieve(self):
        """Unit test for Section 92E Transfer Pricing Audit & Form 3CEB Compliance Sieve."""
        from orchestrator.transfer_pricing_92e_sieve import TransferPricing92ESieve
        import tempfile
        import shutil
        import json
        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "test_tp_ledger.json")

        try:
            # Seed test data
            seed_data = {
                "assessment_year": "2025-26",
                "financial_year": "2024-25",
                "assessee_name": "Test Algo Technologies Pvt Ltd",
                "assessee_pan": "AABCT1234K",
                "audit_status": "FORM_3CEB_MANDATORY",
                "accountant_details": {
                    "ca_firm_name": "Test CA Firm",
                    "ca_partner_name": "Test Partner, FCA",
                    "ca_membership_no": "123456",
                    "firm_registration_no": "009999S",
                    "udin": "25123456TEST999999",
                    "certificate_date": "2025-10-30"
                },
                "associated_enterprises": [
                    {
                        "ae_id": "AE-TEST-001",
                        "legal_name": "Test US Parent LLC",
                        "country": "United States",
                        "jurisdiction": "Delaware",
                        "tax_id": "EIN-11-2233445",
                        "registered_address": "Wilmington, DE, USA",
                        "relationship_code": "SEC_92A_2_A",
                        "relationship_description": "Direct equity holding >26%",
                        "dtaa_treaty_country": "USA",
                        "dtaa_article_reference": "Article 9 & 12"
                    }
                ],
                "transactions": [
                    {
                        "txn_id": "TP-TEST-001",
                        "ae_id": "AE-TEST-001",
                        "ae_name": "Test US Parent LLC",
                        "txn_date": "2024-06-30",
                        "form_3ceb_clause": "Clause 13",
                        "clause_description": "Intangibles (Algo IP)",
                        "nature": "ALGORITHMIC_IP_ROYALTY",
                        "description": "Quarterly algo IP licensing fee",
                        "currency": "USD",
                        "foreign_amount": 100000.0,
                        "fx_rate": 83.0,
                        "inr_amount": 8300000.0,
                        "invoice_ref": "TEST-INV-01",
                        "method_selected": "TNMM",
                        "pli": "OP/OC",
                        "tested_party": "INDIAN_ENTITY",
                        "tested_party_margin": 15.0,
                        "alp_benchmark_median": 15.0,
                        "alp_range_35th": 13.5,
                        "alp_range_65th": 17.0,
                        "tolerance_band_pct": 3.0,
                        "arm_length_price_inr": 8300000.0,
                        "tp_adjustment_inr": 0.0,
                        "form_3ceb_status": "REPORTED_IN_3CEB",
                        "rule_10d_doc_status": "MAINTAINED_ROBUST",
                        "safe_harbour_eligible": False,
                        "secondary_adj_sec_92ce": False,
                        "penalty_271aa_exposure": 0.0,
                        "risk_level": "LOW",
                        "audit_notes": "Conforming ALP"
                    },
                    {
                        "txn_id": "TP-TEST-002",
                        "ae_id": "AE-TEST-001",
                        "ae_name": "Test US Parent LLC",
                        "txn_date": "2024-09-30",
                        "form_3ceb_clause": "Clause 20",
                        "clause_description": "Management fee",
                        "nature": "UNBILLED_MANAGEMENT_CHARGES",
                        "description": "Unbilled management fee lacking benefit test",
                        "currency": "USD",
                        "foreign_amount": 50000.0,
                        "fx_rate": 84.0,
                        "inr_amount": 4200000.0,
                        "invoice_ref": "TEST-INV-02",
                        "method_selected": "OTHER_METHOD",
                        "pli": "Cost Allocation",
                        "tested_party": "AE_FOREIGN",
                        "tested_party_margin": 0.0,
                        "alp_benchmark_median": 0.0,
                        "alp_range_35th": 0.0,
                        "alp_range_65th": 0.0,
                        "tolerance_band_pct": 3.0,
                        "arm_length_price_inr": 0.0,
                        "tp_adjustment_inr": 4200000.0,
                        "form_3ceb_status": "OMITTED_IN_3CEB",
                        "rule_10d_doc_status": "MISSING",
                        "safe_harbour_eligible": False,
                        "secondary_adj_sec_92ce": False,
                        "penalty_271aa_exposure": 84000.0,
                        "risk_level": "CRITICAL",
                        "audit_notes": "Missing 10D doc and omitted in Form 3CEB"
                    }
                ]
            }

            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(seed_data, f, indent=2)

            sieve = TransferPricing92ESieve(ledger_path=temp_ledger)

            # 1. Fetch transactions & verify audit computation
            res = sieve.get_all_transactions()
            summary = res["summary"]
            self.assertEqual(summary["total_transactions_count"], 2)
            self.assertEqual(summary["total_international_value_inr"], 12500000.0)
            self.assertEqual(summary["total_primary_tp_adjustment_inr"], 4200000.0)
            self.assertEqual(summary["total_sec_271aa_penalty_exposure_inr"], 84000.0)
            self.assertEqual(summary["overall_compliance_grade"], "DEFICIENT_AUDIT_RISK_CRITICAL")

            # 2. Form 3CEB schedule generation
            ceb = sieve.generate_form_3ceb_schedule()
            self.assertIn("FORM NO. 3CEB", ceb["ca_certificate_text"])
            self.assertIn("Test Partner, FCA", ceb["ca_certificate_text"])
            self.assertIn("Clause 13", ceb["clauses"])
            self.assertEqual(len(ceb["clauses"]["Clause 13"]["items"]), 1)

            # 3. TP Defense Memorandum
            memo = sieve.generate_tp_defense_memorandum("TP-TEST-002")
            self.assertEqual(len(memo["memorandums"]), 1)
            self.assertIn("URGENT REMEDIATION: Section 271AA penalty", memo["memorandums"][0]["penalty_271aa_defense"])

            # 4. Ingest new transaction
            new_txn = {
                "txn_id": "TP-TEST-003",
                "ae_id": "AE-TEST-001",
                "ae_name": "Test US Parent LLC",
                "txn_date": "2024-11-15",
                "form_3ceb_clause": "Clause 14",
                "clause_description": "IT / Software Services",
                "nature": "IT_SOFTWARE_DEV",
                "description": "Python quantitative modeling",
                "currency": "USD",
                "foreign_amount": 20000.0,
                "fx_rate": 84.0,
                "inr_amount": 1680000.0,
                "invoice_ref": "TEST-INV-03",
                "method_selected": "TNMM",
                "pli": "OP/OC",
                "tested_party": "INDIAN_ENTITY",
                "tested_party_margin": 18.0,
                "alp_benchmark_median": 16.0,
                "alp_range_35th": 15.0,
                "alp_range_65th": 19.0,
                "tolerance_band_pct": 3.0,
                "form_3ceb_status": "REPORTED_IN_3CEB",
                "rule_10d_doc_status": "MAINTAINED_ROBUST",
                "audit_notes": "Compliant software dev margin"
            }
            ingested = sieve.ingest_transaction(new_txn)
            self.assertEqual(ingested["tp_adjustment_inr"], 0.0)
            self.assertTrue(ingested["safe_harbour_eligible"])
            self.assertEqual(len(sieve.get_all_transactions()["transactions"]), 3)

            # 5. Update transaction
            updated = sieve.update_transaction("TP-TEST-003", {"tested_party_margin": 19.5})
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertEqual(updated["tested_party_margin"], 19.5)

            # 6. Export RFC-4180 CSV
            csv_content = sieve.export_rfc4180_csv()
            self.assertIn("Txn ID,AE ID,AE Legal Name", csv_content)
            self.assertIn("TP-TEST-003", csv_content)

            # 7. Delete transaction
            del_ok = sieve.delete_transaction("TP-TEST-003")
            self.assertTrue(del_ok)
            self.assertEqual(len(sieve.get_all_transactions()["transactions"]), 2)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_broker_perks_194r_sieve(self):
        """Unit test for Section 194R & Section 28(iv) Broker Perk / Incentive Valuation Sieve."""
        from orchestrator.broker_perks_194r_sieve import BrokerPerks194RSieve
        import tempfile
        import shutil
        import json
        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "test_perks_ledger.json")

        try:
            # Seed test data
            seed_data = {
                "assessment_year": "2025-26",
                "financial_year": "2024-25",
                "assessee_name": "Test Algo Technologies Pvt Ltd",
                "assessee_pan": "AABCT1234K",
                "audit_status": "AUDIT_UNDER_SECTION_44AB_APPLICABLE",
                "deductor_brokers": [
                    {
                        "broker_id": "BRK-TEST-001",
                        "broker_name": "Test Alpha Broker Ltd",
                        "broker_pan": "AABCT9999E",
                        "broker_tan": "BLRT09999F",
                        "registered_address": "Bengaluru, Karnataka",
                        "relationship_type": "PRIMARY_EXECUTION_BROKER"
                    }
                ],
                "perks": [
                    {
                        "perk_id": "PRK-TEST-001",
                        "broker_id": "BRK-TEST-001",
                        "broker_name": "Test Alpha Broker Ltd",
                        "broker_pan": "AABCT9999E",
                        "receipt_date": "2024-07-15",
                        "category": "CONFERENCE_SPONSORSHIP",
                        "perk_nature": "OVERSEAS_TRADER_SUMMIT",
                        "description": "Sponsored overseas summit flight & hotel",
                        "valuation_method": "INVOICED_ACTUAL_COST",
                        "gross_fair_market_value": 200000.0,
                        "cash_component": 0.0,
                        "kind_component": 200000.0,
                        "cbdt_circular_12_classification": "TAXABLE_PERQUISITE",
                        "threshold_breached": True,
                        "tds_rate_pct": 10.0,
                        "tds_deductible_inr": 20000.0,
                        "tds_actually_deducted_inr": 20000.0,
                        "tds_deposited_challan_no": "CHL-TEST-01",
                        "form_26as_reconciled": True,
                        "section_28_iv_taxable_amount": 200000.0,
                        "penal_tds_exposure_271c": 0.0,
                        "penal_interest_201_1a": 0.0,
                        "risk_level": "LOW",
                        "audit_notes": "Compliant 194R perk"
                    },
                    {
                        "perk_id": "PRK-TEST-002",
                        "broker_id": "BRK-TEST-001",
                        "broker_name": "Test Alpha Broker Ltd",
                        "broker_pan": "AABCT9999E",
                        "receipt_date": "2024-10-10",
                        "category": "HARDWARE_INFRASTRUCTURE",
                        "perk_nature": "WORKSTATION_GIFT",
                        "description": "Trading workstation gifted without TDS deduction",
                        "valuation_method": "INVOICED_ACTUAL_COST",
                        "gross_fair_market_value": 150000.0,
                        "cash_component": 0.0,
                        "kind_component": 150000.0,
                        "cbdt_circular_12_classification": "TAXABLE_PERQUISITE",
                        "threshold_breached": True,
                        "tds_rate_pct": 10.0,
                        "tds_deductible_inr": 15000.0,
                        "tds_actually_deducted_inr": 0.0,
                        "tds_deposited_challan_no": "MISSING",
                        "form_26as_reconciled": False,
                        "section_28_iv_taxable_amount": 150000.0,
                        "penal_tds_exposure_271c": 15000.0,
                        "penal_interest_201_1a": 1350.0,
                        "risk_level": "CRITICAL",
                        "audit_notes": "Omitted 194R TDS deduction"
                    }
                ]
            }

            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(seed_data, f, indent=2)

            sieve = BrokerPerks194RSieve(ledger_path=temp_ledger)

            # 1. Fetch perks & verify summary computation
            res = sieve.get_all_perks()
            summary = res["summary"]
            self.assertEqual(summary["total_perks_count"], 2)
            self.assertEqual(summary["total_gross_perk_value_inr"], 350000.0)
            self.assertEqual(summary["total_section_28_iv_taxable_inr"], 350000.0)
            self.assertEqual(summary["total_194r_tds_shortfall_inr"], 15000.0)
            self.assertEqual(summary["total_section_271c_penalty_exposure_inr"], 15000.0)
            self.assertEqual(summary["overall_compliance_grade"], "CONTRAVENTION_SECTION_271C_EXPOSURE")

            # 2. Form 26Q quarterly schedule generation
            f26q = sieve.generate_form_26q_schedule()
            self.assertIn("quarters", f26q)
            self.assertIn("Q2 (Jul - Sep)", f26q["quarters"])
            self.assertEqual(len(f26q["quarters"]["Q2 (Jul - Sep)"]["perks"]), 1)

            # 3. Legal Defense Memorandum
            memo = sieve.generate_perk_defense_memorandum("PRK-TEST-002")
            self.assertEqual(len(memo["memorandums"]), 1)
            self.assertIn("URGENT DEFENSE PETITION UNDER SECTION 273B", memo["memorandums"][0]["penalty_271c_defense"])

            # 4. Ingest new commercial rebate (exempt under Circular 12/2022)
            new_perk = {
                "perk_id": "PRK-TEST-003",
                "broker_id": "BRK-TEST-001",
                "broker_name": "Test Alpha Broker Ltd",
                "broker_pan": "AABCT9999E",
                "receipt_date": "2024-11-20",
                "category": "COMMERCIAL_DISCOUNT",
                "perk_nature": "VOLUME_BROKERAGE_REBATE",
                "description": "Volume rebate on 50,000 index options lots",
                "valuation_method": "COMMERCIAL_INVOICE_CREDIT",
                "gross_fair_market_value": 80000.0,
                "cash_component": 80000.0,
                "kind_component": 0.0,
                "cbdt_circular_12_classification": "SALES_REBATE_EXCLUDED",
                "audit_notes": "Exempt commercial discount"
            }
            ingested = sieve.ingest_perk(new_perk)
            self.assertEqual(ingested["tds_deductible_inr"], 0.0)
            self.assertEqual(ingested["section_28_iv_taxable_amount"], 0.0)
            self.assertEqual(len(sieve.get_all_perks()["perks"]), 3)

            # 5. Update perk
            updated = sieve.update_perk("PRK-TEST-003", {"audit_notes": "Updated verification note"})
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertEqual(updated["audit_notes"], "Updated verification note")

            # 6. Export RFC-4180 CSV
            csv_content = sieve.export_rfc4180_csv()
            self.assertIn("Perk ID,Broker ID,Broker Name", csv_content)
            self.assertIn("PRK-TEST-003", csv_content)

            # 7. Delete perk
            del_ok = sieve.delete_perk("PRK-TEST-003")
            self.assertTrue(del_ok)
            self.assertEqual(len(sieve.get_all_perks()["perks"]), 2)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_non_resident_remittance_195_sieve(self):
        """Unit test for Section 195 Non-Resident Remittance & Form 15CA/15CB Withholding Sieve."""
        from orchestrator.non_resident_remittance_195_sieve import NonResidentRemittance195Sieve
        import tempfile
        import shutil
        import json
        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "test_remittances_ledger.json")

        try:
            # Seed test data
            seed_data = {
                "assessment_year": "2025-26",
                "financial_year": "2024-25",
                "assessee_name": "Test Algo Technologies Pvt Ltd",
                "assessee_pan": "AABCT1234K",
                "remitter_tan": "BLRT09999F",
                "audit_status": "FORM_15CB_MANDATORY_CHARGEABLE",
                "accountant_details": {
                    "ca_firm_name": "Test CA Firm",
                    "ca_partner_name": "Test Partner, FCA",
                    "ca_membership_no": "123456",
                    "firm_registration_no": "009999S",
                    "udin": "25123456TEST15CB99",
                    "certificate_date": "2025-10-30"
                },
                "foreign_beneficiaries": [
                    {
                        "beneficiary_id": "BEN-TEST-001",
                        "legal_name": "Test US Cloud Inc.",
                        "country": "United States",
                        "tax_id": "EIN-11-2233445",
                        "address": "Seattle, WA, USA",
                        "dtaa_treaty_country": "USA",
                        "treaty_article": "Article 12 (Royalties)",
                        "trc_available": True,
                        "trc_valid_until": "2025-12-31",
                        "form_10f_electronically_filed": True,
                        "no_pe_certificate_obtained": True,
                        "beneficial_ownership_confirmed": True
                    },
                    {
                        "beneficiary_id": "BEN-TEST-002",
                        "legal_name": "Test UK Offshore Ltd",
                        "country": "United Kingdom",
                        "tax_id": "CRN-99887766",
                        "address": "London, UK",
                        "dtaa_treaty_country": "United Kingdom",
                        "treaty_article": "Article 13 (Royalties)",
                        "trc_available": False,
                        "trc_valid_until": "EXPIRED",
                        "form_10f_electronically_filed": False,
                        "no_pe_certificate_obtained": False,
                        "beneficial_ownership_confirmed": False
                    }
                ],
                "remittances": [
                    {
                        "remittance_id": "REM-TEST-001",
                        "beneficiary_id": "BEN-TEST-001",
                        "beneficiary_name": "Test US Cloud Inc.",
                        "remittance_date": "2024-07-20",
                        "nature_of_remittance": "ALGORITHMIC_IP_ROYALTY",
                        "description": "Model licensing fee",
                        "currency": "USD",
                        "foreign_amount": 50000.0,
                        "fx_rate": 84.0,
                        "inr_amount": 4200000.0,
                        "bank_name": "HDFC Bank Ltd",
                        "bank_branch": "Bengaluru",
                        "bank_bsr_code": "0510029",
                        "proposed_date_of_remittance": "2024-07-24",
                        "statutory_section": "Section 195",
                        "domestic_tax_rate_pct": 20.0,
                        "dtaa_treaty_article": "Article 12 (Royalties)",
                        "dtaa_treaty_rate_pct": 10.0,
                        "applied_tds_rate_pct": 10.0,
                        "tax_deductible_inr": 420000.0,
                        "tax_actually_deducted_inr": 420000.0,
                        "form_15ca_part": "PART_C",
                        "form_15cb_status": "CERTIFIED_BY_CA",
                        "form_15cb_cert_no": "15CB-TEST-01",
                        "section_40_a_i_disallowance_risk": 0.0,
                        "section_271_i_penalty_risk": 0.0,
                        "risk_level": "LOW",
                        "audit_notes": "Compliant remittance with treaty rate"
                    },
                    {
                        "remittance_id": "REM-TEST-002",
                        "beneficiary_id": "BEN-TEST-002",
                        "beneficiary_name": "Test UK Offshore Ltd",
                        "remittance_date": "2024-10-15",
                        "nature_of_remittance": "FPGA_EXECUTION_IP",
                        "description": "FPGA acceleration IP without TRC",
                        "currency": "GBP",
                        "foreign_amount": 20000.0,
                        "fx_rate": 105.0,
                        "inr_amount": 2100000.0,
                        "bank_name": "ICICI Bank Ltd",
                        "bank_branch": "Bengaluru",
                        "bank_bsr_code": "0510044",
                        "proposed_date_of_remittance": "2024-10-18",
                        "statutory_section": "Section 195",
                        "domestic_tax_rate_pct": 20.0,
                        "dtaa_treaty_article": "Article 13 (Royalties)",
                        "dtaa_treaty_rate_pct": 10.0,
                        "applied_tds_rate_pct": 20.0,
                        "tax_deductible_inr": 420000.0,
                        "tax_actually_deducted_inr": 0.0,
                        "form_15ca_part": "PART_C",
                        "form_15cb_status": "PENDING_CERTIFICATION",
                        "form_15cb_cert_no": "MISSING",
                        "section_40_a_i_disallowance_risk": 2100000.0,
                        "section_271_i_penalty_risk": 100000.0,
                        "risk_level": "CRITICAL",
                        "audit_notes": "TDS omitted; 100% disallowance u/s 40(a)(i)"
                    }
                ]
            }

            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(seed_data, f, indent=2)

            sieve = NonResidentRemittance195Sieve(ledger_path=temp_ledger)

            # 1. Fetch remittances & verify summary computation
            res = sieve.get_all_remittances()
            summary = res["summary"]
            self.assertEqual(summary["total_remittances_count"], 2)
            self.assertEqual(summary["total_gross_remittance_value_inr"], 6300000.0)
            self.assertEqual(summary["total_tds_withheld_inr"], 420000.0)
            self.assertEqual(summary["total_section_40_a_i_disallowance_inr"], 2100000.0)
            self.assertEqual(summary["total_section_271_i_penalty_exposure_inr"], 100000.0)
            self.assertEqual(summary["overall_compliance_grade"], "SECTION_40_A_I_DISALLOWANCE_EXPOSURE")

            # 2. Form 15CB CA Certificate generation
            cert_res = sieve.generate_form_15cb_certificate("REM-TEST-001")
            self.assertIn("FORM NO. 15CB", cert_res["certificate_text"])
            self.assertIn("Test Partner, FCA", cert_res["certificate_text"])
            self.assertIn("Test US Cloud Inc.", cert_res["certificate_text"])

            # 3. Form 15CA Multi-Part Docket
            docket = sieve.generate_form_15ca_docket()
            self.assertIn("Part C (> 5L, Chargeable with Form 15CB)", docket["parts"])
            self.assertEqual(len(docket["parts"]["Part C (> 5L, Chargeable with Form 15CB)"]), 2)

            # 4. Ingest new remittance
            new_rem = {
                "remittance_id": "REM-TEST-003",
                "beneficiary_id": "BEN-TEST-001",
                "beneficiary_name": "Test US Cloud Inc.",
                "remittance_date": "2024-11-25",
                "nature_of_remittance": "CLOUD_S3_DATA_STORAGE",
                "description": "Historical tick data cloud storage",
                "currency": "USD",
                "foreign_amount": 10000.0,
                "fx_rate": 84.0,
                "inr_amount": 840000.0,
                "bank_name": "HDFC Bank Ltd",
                "bank_branch": "Bengaluru",
                "bank_bsr_code": "0510029",
                "proposed_date_of_remittance": "2024-11-28",
                "statutory_section": "Section 195",
                "domestic_tax_rate_pct": 20.0,
                "dtaa_treaty_article": "Article 7 (Business Profits)",
                "dtaa_treaty_rate_pct": 0.0,
                "audit_notes": "Cloud storage business profits"
            }
            ingested = sieve.ingest_remittance(new_rem)
            self.assertEqual(ingested["applied_tds_rate_pct"], 0.0)
            self.assertEqual(ingested["form_15ca_part"], "PART_D")
            self.assertEqual(len(sieve.get_all_remittances()["remittances"]), 3)

            # 5. Update remittance
            updated = sieve.update_remittance("REM-TEST-003", {"audit_notes": "Updated cloud verification note"})
            self.assertIsNotNone(updated)
            assert updated is not None
            self.assertEqual(updated["audit_notes"], "Updated cloud verification note")

            # 6. Export RFC-4180 CSV
            csv_content = sieve.export_rfc4180_csv()
            self.assertIn("Remittance ID,Beneficiary ID,Beneficiary Name", csv_content)
            self.assertIn("REM-TEST-003", csv_content)

            # 7. Delete remittance
            del_ok = sieve.delete_remittance("REM-TEST-003")
            self.assertTrue(del_ok)
            self.assertEqual(len(sieve.get_all_remittances()["remittances"]), 2)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_tcs_tds_206c_194q_sieve(self):
        """Test Section 206C(1H) vs Section 194Q TCS-TDS arbitrage, primacy rules, and Form 27EQ schedules."""
        import tempfile
        import shutil
        import json
        from orchestrator.tcs_tds_206c_194q_sieve import TcsTds206C194QSieve

        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "tcs_tds_206c_194q_test.json")
        try:
            sample_data = {
                "assessee_profile": {
                    "assessee_name": "Test Trader LLP",
                    "pan": "ABCDE1234F",
                    "tan": "DELM12345A",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "preceding_fy_turnover_inr": 150000000.0,
                    "turnover_exceeds_10cr": True,
                    "statutory_threshold_inr": 5000000.0,
                    "regular_rate_pct": 0.1,
                    "higher_non_filer_rate_pct": 5.0
                },
                "counterparties": [
                    {
                        "counterparty_id": "CP-T1",
                        "legal_name": "Test Bullion Seller Pvt Ltd",
                        "pan": "AAACT1111P",
                        "tan": "MUMT11111B",
                        "category": "CORPORATE",
                        "nature_of_relationship": "VENDOR_SELLER",
                        "preceding_fy_turnover_inr": 200000000.0,
                        "turnover_exceeds_10cr": True,
                        "pan_status": "VALID_OPERATIVE",
                        "section_206ab_206cca_status": "COMPLIANT_FILER",
                        "aggregate_fy_transaction_value_inr": 10000000.0,
                        "address": "Mumbai"
                    },
                    {
                        "counterparty_id": "CP-T2",
                        "legal_name": "Test Small Buyer LLP",
                        "pan": "AAHFT2222M",
                        "tan": "HYDT22222E",
                        "category": "LLP",
                        "nature_of_relationship": "CUSTOMER_BUYER",
                        "preceding_fy_turnover_inr": 30000000.0,
                        "turnover_exceeds_10cr": False,
                        "pan_status": "VALID_OPERATIVE",
                        "section_206ab_206cca_status": "COMPLIANT_FILER",
                        "aggregate_fy_transaction_value_inr": 8000000.0,
                        "address": "Hyderabad"
                    },
                    {
                        "counterparty_id": "CP-T3",
                        "legal_name": "Test NSE Clearing Corp",
                        "pan": "AAACT3333R",
                        "tan": "MUMT33333G",
                        "category": "RECOGNIZED_EXCHANGE_CLEARING_CORP",
                        "nature_of_relationship": "EXCHANGE_CLEARING_HOUSE",
                        "preceding_fy_turnover_inr": 5000000000.0,
                        "turnover_exceeds_10cr": True,
                        "pan_status": "VALID_OPERATIVE",
                        "section_206ab_206cca_status": "COMPLIANT_FILER",
                        "aggregate_fy_transaction_value_inr": 20000000.0,
                        "address": "Mumbai"
                    }
                ],
                "transactions": [
                    {
                        "transaction_id": "TXN-TEST-001",
                        "counterparty_id": "CP-T1",
                        "counterparty_name": "Test Bullion Seller Pvt Ltd",
                        "transaction_date": "2024-07-15",
                        "transaction_type": "PURCHASE_OF_GOODS",
                        "description": "Physical Gold Bullion",
                        "gross_amount_inr": 10000000.0,
                        "is_rse_exchange_traded": False,
                        "cumulative_prior_fy_turnover_inr": 0.0,
                        "cumulative_post_transaction_inr": 10000000.0,
                        "taxable_amount_over_50l_inr": 5000000.0,
                        "statutory_regime_hierarchy": "SECTION_194Q_PRIMACY",
                        "buyer_turnover_exceeds_10cr": True,
                        "seller_turnover_exceeds_10cr": True,
                        "section_194q_applicable": True,
                        "section_206c1h_applicable": False,
                        "applicable_rate_pct": 0.1,
                        "tax_deductible_194q_inr": 5000.0,
                        "tax_actually_deducted_194q_inr": 5000.0,
                        "tax_collected_by_seller_206c1h_inr": 5000.0,
                        "status": "DOUBLE_TAXATION_CONFLICT",
                        "conflict_details": "Double tax conflict",
                        "section_40_a_ia_disallowance_risk_inr": 0.0,
                        "section_206c_7_penal_interest_inr": 0.0,
                        "form_26q_quarter": "Q2",
                        "form_27eq_quarter": "NONE",
                        "action_required": "ISSUE_TCS_REVERSAL_AND_INDEMNITY_NOTICE"
                    },
                    {
                        "transaction_id": "TXN-TEST-002",
                        "counterparty_id": "CP-T2",
                        "counterparty_name": "Test Small Buyer LLP",
                        "transaction_date": "2024-10-20",
                        "transaction_type": "SALE_OF_GOODS",
                        "description": "Sale of algorithm weights",
                        "gross_amount_inr": 8000000.0,
                        "is_rse_exchange_traded": False,
                        "cumulative_prior_fy_turnover_inr": 0.0,
                        "cumulative_post_transaction_inr": 8000000.0,
                        "taxable_amount_over_50l_inr": 3000000.0,
                        "statutory_regime_hierarchy": "SECTION_206C1H_MANDATORY",
                        "buyer_turnover_exceeds_10cr": False,
                        "seller_turnover_exceeds_10cr": True,
                        "section_194q_applicable": False,
                        "section_206c1h_applicable": True,
                        "applicable_rate_pct": 0.1,
                        "tax_deductible_194q_inr": 0.0,
                        "tax_actually_deducted_194q_inr": 0.0,
                        "tax_collected_by_seller_206c1h_inr": 3000.0,
                        "status": "COMPLIANT_ZERO_CONFLICT",
                        "conflict_details": "TCS collected",
                        "section_40_a_ia_disallowance_risk_inr": 0.0,
                        "section_206c_7_penal_interest_inr": 0.0,
                        "form_26q_quarter": "NONE",
                        "form_27eq_quarter": "Q3",
                        "action_required": "FILE_FORM_27EQ_BY_DUE_DATE"
                    },
                    {
                        "transaction_id": "TXN-TEST-003",
                        "counterparty_id": "CP-T3",
                        "counterparty_name": "Test NSE Clearing Corp",
                        "transaction_date": "2024-12-01",
                        "transaction_type": "PURCHASE_OF_GOODS",
                        "description": "NSE Delivery purchases",
                        "gross_amount_inr": 20000000.0,
                        "is_rse_exchange_traded": True,
                        "cumulative_prior_fy_turnover_inr": 0.0,
                        "cumulative_post_transaction_inr": 20000000.0,
                        "taxable_amount_over_50l_inr": 0.0,
                        "statutory_regime_hierarchy": "STATUTORILY_EXEMPT_RSE",
                        "buyer_turnover_exceeds_10cr": True,
                        "seller_turnover_exceeds_10cr": True,
                        "section_194q_applicable": False,
                        "section_206c1h_applicable": False,
                        "applicable_rate_pct": 0.0,
                        "tax_deductible_194q_inr": 0.0,
                        "tax_actually_deducted_194q_inr": 0.0,
                        "tax_collected_by_seller_206c1h_inr": 0.0,
                        "status": "STATUTORILY_EXEMPT",
                        "conflict_details": "RSE exempt",
                        "section_40_a_ia_disallowance_risk_inr": 0.0,
                        "section_206c_7_penal_interest_inr": 0.0,
                        "form_26q_quarter": "NONE",
                        "form_27eq_quarter": "NONE",
                        "action_required": "EXEMPTION_DOCUMENTED_IN_AUDIT_TRAIL"
                    }
                ]
            }
            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(sample_data, f, indent=2)

            sieve = TcsTds206C194QSieve(ledger_path=temp_ledger)

            # 1. Run audit
            audit = sieve.run_audit()
            summary = audit["summary"]
            self.assertEqual(summary["total_transactions_count"], 3)
            self.assertEqual(summary["total_gross_volume_inr"], 38000000.0)
            self.assertEqual(summary["total_purchases_inr"], 30000000.0)
            self.assertEqual(summary["total_sales_inr"], 8000000.0)
            self.assertEqual(summary["double_taxation_conflicts_count"], 1)
            self.assertEqual(summary["statutorily_exempt_rse_count"], 1)

            # 2. Form 27EQ Schedule
            sched_q3 = sieve.generate_form_27eq_schedule("Q3")
            self.assertEqual(sched_q3["total_items"], 1)
            self.assertEqual(sched_q3["total_tcs_collected_inr"], 3000.0)

            # 3. Conflict resolution notice
            notice = sieve.generate_conflict_resolution_notice("TXN-TEST-001")
            self.assertIn("Second Proviso to Section 206C(1H)", notice["statutory_ground"])
            self.assertEqual(notice["tcs_to_be_reversed_inr"], 5000.0)
            self.assertIn("DEMAND FOR IMMEDIATE REVERSAL", notice["notice_text"])

            # 4. Ingest new transaction with 194Q omission
            new_txn = {
                "transaction_id": "TXN-TEST-004",
                "counterparty_id": "CP-T1",
                "counterparty_name": "Test Bullion Seller Pvt Ltd",
                "transaction_date": "2025-01-10",
                "transaction_type": "PURCHASE_OF_GOODS",
                "description": "Hardware purchase",
                "gross_amount_inr": 6000000.0,
                "is_rse_exchange_traded": False,
                "tax_actually_deducted_194q_inr": 0.0,
                "tax_collected_by_seller_206c1h_inr": 0.0
            }
            ingest_res = sieve.add_transaction(new_txn)
            t4 = next(t for t in ingest_res["transactions"] if t["transaction_id"] == "TXN-TEST-004")
            self.assertEqual(t4["status"], "TDS_OMISSION_DISALLOWANCE_EXPOSURE")
            self.assertEqual(t4["section_40_a_ia_disallowance_risk_inr"], 1800000.0)  # 30% of 60L

            # 5. Update transaction
            up_res = sieve.update_transaction("TXN-TEST-004", {"description": "Updated hardware purchase"})
            t4_up = next(t for t in up_res["transactions"] if t["transaction_id"] == "TXN-TEST-004")
            self.assertEqual(t4_up["description"], "Updated hardware purchase")

            # 6. Export RFC-4180 CSV
            csv_str = sieve.export_rfc4180_csv()
            self.assertIn("Transaction ID", csv_str)
            self.assertIn("TXN-TEST-004", csv_str)

            # 7. Delete transaction
            del_res = sieve.delete_transaction("TXN-TEST-004")
            self.assertEqual(len(del_res["transactions"]), 3)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_thin_capitalization_94b_sieve(self):
        """Test Section 94B thin capitalization 30% EBITDA cap, deemed AE debt, 8-year carry-forward, and Form 3CD Clause 30B."""
        import tempfile
        import shutil
        import json
        from orchestrator.thin_capitalization_94b_sieve import ThinCapitalization94BSieve

        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "thin_cap_94b_test.json")
        try:
            sample_data = {
                "assessee_profile": {
                    "assessee_name": "Test Quant India Pvt Ltd",
                    "pan": "AABCT9988P",
                    "tan": "DELT11223A",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "entity_type": "INDIAN_COMPANY",
                    "is_banking_or_insurance": False,
                    "de_minimis_threshold_inr": 10000000.0,
                    "ebitda_cap_pct": 30.0,
                    "max_carry_forward_years": 8
                },
                "financial_metrics": {
                    "net_profit_before_tax_inr": 20000000.0,
                    "depreciation_inr": 5000000.0,
                    "amortization_inr": 2000000.0,
                    "non_ae_interest_inr": 3000000.0,
                    "total_ae_interest_inr": 15000000.0,
                    "computed_ebitda_inr": 45000000.0
                },
                "debt_facilities": [
                    {
                        "facility_id": "DEBT-T-001",
                        "lender_name": "Test US AE LLC",
                        "lender_jurisdiction": "USA",
                        "lender_category": "NON_RESIDENT_ASSOCIATED_ENTERPRISE",
                        "relationship_type": "PARENT_HOLDING",
                        "facility_type": "MEZZANINE_DEBT",
                        "principal_amount_inr": 100000000.0,
                        "interest_rate_pct": 10.0,
                        "interest_incurred_fy_inr": 10000000.0,
                        "is_ae_guaranteed_third_party": False,
                        "guarantor_ae_name": "N/A",
                        "purpose": "HFT GPU compute cluster",
                        "status": "ACTIVE_SERVICING"
                    },
                    {
                        "facility_id": "DEBT-T-002",
                        "lender_name": "Test Singapore Bank",
                        "lender_jurisdiction": "Singapore",
                        "lender_category": "DEEMED_ASSOCIATED_ENTERPRISE",
                        "relationship_type": "AE_GUARANTEED_BANK",
                        "facility_type": "ECB",
                        "principal_amount_inr": 62500000.0,
                        "interest_rate_pct": 8.0,
                        "interest_incurred_fy_inr": 5000000.0,
                        "is_ae_guaranteed_third_party": True,
                        "guarantor_ae_name": "Test Dubai AE",
                        "purpose": "Colocation line",
                        "status": "ACTIVE_SERVICING"
                    },
                    {
                        "facility_id": "DEBT-T-003",
                        "lender_name": "Test Indian Bank",
                        "lender_jurisdiction": "India",
                        "lender_category": "INDEPENDENT_DOMESTIC_LENDER",
                        "relationship_type": "DOMESTIC_BANK",
                        "facility_type": "WORKING_CAPITAL",
                        "principal_amount_inr": 30000000.0,
                        "interest_rate_pct": 10.0,
                        "interest_incurred_fy_inr": 3000000.0,
                        "is_ae_guaranteed_third_party": False,
                        "guarantor_ae_name": "N/A",
                        "purpose": "Margin cash credit",
                        "status": "EXCLUDED_FROM_SECTION_94B"
                    }
                ],
                "carry_forward_history": [
                    {
                        "origination_ay": "2023-24",
                        "origination_fy": "2022-23",
                        "initial_disallowed_interest_inr": 2000000.0,
                        "previously_absorbed_inr": 0.0,
                        "brought_forward_balance_inr": 2000000.0,
                        "absorbed_current_year_inr": 0.0,
                        "carried_forward_closing_inr": 2000000.0,
                        "expiry_ay": "2031-32",
                        "remaining_years_to_expire": 7,
                        "status": "CARRIED_FORWARD"
                    }
                ]
            }
            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(sample_data, f, indent=2)

            sieve = ThinCapitalization94BSieve(ledger_path=temp_ledger)

            # 1. Run audit
            # EBITDA = 20M (PBT) + 5M (Dep) + 2M (Amort) + 3M (Non-AE Int) + 15M (AE Int) = 45,000,000
            # 30% of EBITDA = 13,500,000
            # Total AE Interest = 10M + 5M = 15,000,000 (> 10M threshold)
            # Excess Disallowed = 15M - 13.5M = 1,500,000
            # Allowable AE Interest = 13,500,000
            # Capacity for B/F absorption = 0.0
            audit = sieve.run_audit()
            summary = audit["summary"]

            self.assertEqual(summary["computed_ebitda_inr"], 45000000.0)
            self.assertEqual(summary["statutory_ebitda_cap_30pct_inr"], 13500000.0)
            self.assertTrue(summary["is_threshold_exceeded_1cr"])
            self.assertEqual(summary["current_year_disallowed_interest_inr"], 1500000.0)
            self.assertEqual(summary["allowable_current_year_ae_interest_inr"], 13500000.0)
            self.assertEqual(summary["unabsorbed_capacity_for_bf_interest_inr"], 0.0)
            self.assertEqual(summary["compliance_verdict"], "EXCESS_INTEREST_DISALLOWED_UNDER_94B")

            # 2. Form 3CD Clause 30B Schedule
            clause_30b = sieve.generate_form_3cd_clause_30b()
            self.assertEqual(clause_30b["sub_clauses"]["30b_a"]["answer"], "YES")
            self.assertEqual(clause_30b["sub_clauses"]["30b_e"]["value_inr"], 1500000.0)

            # 3. Memorandum
            memo = sieve.generate_thin_cap_memorandum()
            self.assertIn("OECD BEPS ACTION 4", memo["memorandum_text"])
            self.assertIn("DEEMED ASSOCIATED ENTERPRISE", memo["memorandum_text"])

            # 4. Ingest new facility
            new_fac = {
                "facility_id": "DEBT-T-004",
                "lender_name": "Test UK AE",
                "lender_jurisdiction": "UK",
                "lender_category": "NON_RESIDENT_ASSOCIATED_ENTERPRISE",
                "principal_amount_inr": 20000000.0,
                "interest_rate_pct": 5.0,
                "interest_incurred_fy_inr": 1000000.0,
                "is_ae_guaranteed_third_party": False
            }
            sieve.add_facility(new_fac)
            self.assertEqual(len(sieve.run_audit()["debt_facilities"]), 4)

            # 5. Update financial metrics (simulate higher EBITDA to test B/F absorption)
            # Set PBT = 40M -> EBITDA = 40M + 5M + 2M + 3M + 16M = 66,000,000 -> 30% cap = 19,800,000
            # AE Interest = 16M. Capacity for absorption = 19.8M - 16M = 3,800,000!
            # B/F balance of 2,000,000 is now fully absorbed!
            up_res = sieve.update_financial_metrics({"net_profit_before_tax_inr": 40000000.0})
            up_summary = up_res["summary"]
            self.assertEqual(up_summary["current_year_disallowed_interest_inr"], 0.0)
            self.assertEqual(up_summary["total_absorbed_brought_forward_interest_inr"], 2000000.0)

            # 6. Export RFC-4180 CSV
            csv_str = sieve.export_rfc4180_csv()
            self.assertIn("SECTION 1: DEBT FACILITIES & AE BORROWINGS", csv_str)
            self.assertIn("SECTION 2: 8-YEAR CARRY-FORWARD AGING MATRIX", csv_str)

            # 7. Delete facility
            sieve.delete_facility("DEBT-T-004")
            self.assertEqual(len(sieve.run_audit()["debt_facilities"]), 3)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_tds_194j_194c_sieve(self):
        """Test Section 194J (2% FTS / 10% Professional) vs Section 194C contractor TDS arbitrage and Form 26Q schedules."""
        import tempfile
        import shutil
        import json
        from orchestrator.tds_194j_194c_sieve import Tds194J194CSieve

        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "tds_194j_194c_test.json")
        try:
            sample_data = {
                "assessee_profile": {
                    "assessee_name": "Test Quant LLP",
                    "pan": "AABCT8899P",
                    "tan": "DELT22334A",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "entity_type": "INDIAN_COMPANY",
                    "threshold_194j_inr": 30000.0,
                    "threshold_194c_single_inr": 30000.0,
                    "threshold_194c_aggregate_inr": 100000.0
                },
                "vendors": [
                    {
                        "vendor_id": "VEND-T1",
                        "legal_name": "Test Algo Dev LLP",
                        "pan": "AAHFT1122P",
                        "entity_type": "LLP",
                        "service_nature": "ALGORITHMIC_SOFTWARE_CODING",
                        "statutory_classification": "SECTION_194J_FTS_2PCT",
                        "applied_tds_rate_pct": 2.0,
                        "recharacterization_risk": "MEDIUM",
                        "risk_justification": "Contended as 10% professional services",
                        "address": "Bengaluru"
                    },
                    {
                        "vendor_id": "VEND-T2",
                        "legal_name": "Test Colocation Corp",
                        "pan": "AABCT3344L",
                        "entity_type": "COMPANY",
                        "service_nature": "SERVER_RACK_FACILITY",
                        "statutory_classification": "SECTION_194C_CONTRACT_2PCT",
                        "applied_tds_rate_pct": 2.0,
                        "recharacterization_risk": "LOW",
                        "risk_justification": "Kotak Securities standard facility",
                        "address": "Mumbai"
                    }
                ],
                "invoices": [
                    {
                        "invoice_id": "INV-TEST-001",
                        "vendor_id": "VEND-T1",
                        "vendor_name": "Test Algo Dev LLP",
                        "invoice_number": "T/01",
                        "invoice_date": "2024-05-10",
                        "payment_date": "2024-05-18",
                        "description": "Python algo engine sprint",
                        "gross_amount_inr": 2000000.0,
                        "statutory_section": "194J(1)(b)",
                        "classification_label": "Fees for Technical Services (FTS)",
                        "statutory_rate_pct": 2.0,
                        "applied_rate_pct": 2.0,
                        "tds_deducted_inr": 40000.0,
                        "department_contended_section": "194J(1)(a)",
                        "department_contended_rate_pct": 10.0,
                        "potential_short_deduction_inr": 160000.0,
                        "section_201_1a_interest_inr": 14400.0,
                        "quarter": "Q1",
                        "challan_bsr_code": "0210041",
                        "challan_serial_no": "01122",
                        "challan_deposit_date": "2024-06-05",
                        "recharacterization_risk_level": "MEDIUM",
                        "section_40_a_ia_status": "COMPLIANT_NO_DISALLOWANCE",
                        "audit_notes": "FTS @ 2%"
                    },
                    {
                        "invoice_id": "INV-TEST-002",
                        "vendor_id": "VEND-T2",
                        "vendor_name": "Test Colocation Corp",
                        "invoice_number": "T/02",
                        "invoice_date": "2024-08-12",
                        "payment_date": "2024-08-20",
                        "description": "Server rack cabling",
                        "gross_amount_inr": 1000000.0,
                        "statutory_section": "194C",
                        "classification_label": "Contractor Work",
                        "statutory_rate_pct": 2.0,
                        "applied_rate_pct": 2.0,
                        "tds_deducted_inr": 20000.0,
                        "department_contended_section": "194J(1)(a)",
                        "department_contended_rate_pct": 10.0,
                        "potential_short_deduction_inr": 80000.0,
                        "section_201_1a_interest_inr": 7200.0,
                        "quarter": "Q2",
                        "challan_bsr_code": "0210041",
                        "challan_serial_no": "02233",
                        "challan_deposit_date": "2024-09-05",
                        "recharacterization_risk_level": "LOW",
                        "section_40_a_ia_status": "COMPLIANT_NO_DISALLOWANCE",
                        "audit_notes": "194C @ 2%"
                    }
                ]
            }
            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(sample_data, f, indent=2)

            sieve = Tds194J194CSieve(ledger_path=temp_ledger)

            # 1. Run audit
            audit = sieve.run_audit()
            summary = audit["summary"]
            self.assertEqual(summary["total_invoices_count"], 2)
            self.assertEqual(summary["total_gross_invoiced_inr"], 3000000.0)
            self.assertEqual(summary["total_tds_deducted_inr"], 60000.0)
            self.assertEqual(summary["total_section_194j_fts_gross_inr"], 2000000.0)
            self.assertEqual(summary["total_section_194c_gross_inr"], 1000000.0)
            self.assertEqual(summary["total_potential_short_deduction_exposure_inr"], 240000.0)
            self.assertEqual(summary["medium_recharacterization_risk_count"], 1)
            self.assertEqual(summary["low_or_zero_risk_count"], 1)

            # 2. Form 26Q schedule
            q1_sched = sieve.generate_form_26q_schedules("Q1")
            self.assertEqual(q1_sched["total_records"], 1)
            self.assertEqual(q1_sched["total_tds_reported_inr"], 40000.0)

            # 3. Defense memo
            memo = sieve.generate_classification_defense_memo("INV-TEST-001")
            self.assertEqual(memo["vendor_name"], "Test Algo Dev LLP")
            self.assertIn("S.K. Tekriwal", memo["statutory_ground"])
            self.assertIn("KOTAK SECURITIES", memo["memorandum_text"])

            # 4. Ingest new invoice
            new_inv = {
                "invoice_id": "INV-TEST-003",
                "vendor_id": "VEND-T1",
                "vendor_name": "Test Algo Dev LLP",
                "invoice_number": "T/03",
                "invoice_date": "2024-11-05",
                "payment_date": "2024-11-12",
                "description": "API fix patch",
                "gross_amount_inr": 500000.0,
                "statutory_section": "194J(1)(b)",
                "classification_label": "Fees for Technical Services (FTS)",
                "applied_rate_pct": 2.0,
                "department_contended_section": "194J(1)(a)",
                "department_contended_rate_pct": 10.0,
                "quarter": "Q3",
                "recharacterization_risk_level": "MEDIUM"
            }
            sieve.add_invoice(new_inv)
            self.assertEqual(len(sieve.run_audit()["invoices"]), 3)

            # 5. Update invoice
            sieve.update_invoice("INV-TEST-003", {"audit_notes": "Updated note"})
            t3 = next(i for i in sieve.run_audit()["invoices"] if i["invoice_id"] == "INV-TEST-003")
            self.assertEqual(t3["audit_notes"], "Updated note")

            # 6. Export RFC-4180 CSV
            csv_str = sieve.export_rfc4180_csv()
            self.assertIn('"Invoice ID","Invoice No"', csv_str)
            self.assertIn("INV-TEST-003", csv_str)

            # 7. Delete invoice
            sieve.delete_invoice("INV-TEST-003")
            self.assertEqual(len(sieve.run_audit()["invoices"]), 2)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_ecommerce_194o_equalisation_sieve(self):
        """Test Section 194-O E-Commerce TDS & Equalisation Levy 2.0 Sunset Sieve."""
        from orchestrator.ecommerce_194o_equalisation_sieve import Ecommerce194OEqualisationSieve
        import tempfile
        import shutil
        import json

        temp_dir = tempfile.mkdtemp()
        temp_ledger = os.path.join(temp_dir, "test_ecommerce_ledger.json")

        try:
            seed_data = {
                "assessee_profile": {
                    "assessee_name": "Test Quant Trust",
                    "pan": "TESTP1234F",
                    "tan": "TESTT12345A",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "entity_type": "DOMESTIC_OPERATOR_AND_PARTICIPANT"
                },
                "platforms": {
                    "PLT-T1": {
                        "platform_id": "PLT-T1",
                        "platform_name": "Test Global Marketplace",
                        "jurisdiction": "USA",
                        "is_non_resident": True,
                        "equalisation_levy_applicable": True
                    },
                    "PLT-T2": {
                        "platform_id": "PLT-T2",
                        "platform_name": "Test Domestic Algo Platform",
                        "jurisdiction": "INDIA",
                        "is_non_resident": False,
                        "equalisation_levy_applicable": False
                    }
                },
                "participants": {
                    "PART-T1": {
                        "participant_id": "PART-T1",
                        "name": "Test Creator LLP",
                        "pan": "TESTP5555R",
                        "resident_status": "RESIDENT",
                        "entity_type": "LLP"
                    },
                    "PART-T2": {
                        "participant_id": "PART-T2",
                        "name": "Test Individual Coder",
                        "pan": "TESTI9999K",
                        "resident_status": "RESIDENT",
                        "entity_type": "INDIVIDUAL"
                    }
                },
                "transactions": [
                    {
                        "transaction_id": "TXN-T1",
                        "platform_id": "PLT-T2",
                        "participant_id": "PART-T1",
                        "transaction_date": "2024-05-10",
                        "settlement_date": "2024-05-12",
                        "gross_sales_value_inr": 1000000.0,
                        "platform_commission_inr": 50000.0,
                        "net_settled_amount_inr": 950000.0,
                        "transaction_nature": "QUANT_SIGNAL_SUBSCRIPTION",
                        "regime_applicable": "SECTION_194O_ECOMMERCE_TDS",
                        "statutory_rate_pct": 1.0,
                        "tax_deducted_inr": 10000.0,
                        "challan_bsr_code": "0210041",
                        "challan_serial_no": "01122",
                        "challan_date": "2024-06-05",
                        "quarter": "Q1"
                    },
                    {
                        "transaction_id": "TXN-T2",
                        "platform_id": "PLT-T2",
                        "participant_id": "PART-T2",
                        "transaction_date": "2024-06-15",
                        "settlement_date": "2024-06-17",
                        "gross_sales_value_inr": 300000.0,
                        "platform_commission_inr": 30000.0,
                        "net_settled_amount_inr": 270000.0,
                        "transaction_nature": "ALGO_STRATEGY_SCRIPT",
                        "regime_applicable": "SECTION_194O_ECOMMERCE_TDS",
                        "statutory_rate_pct": 0.0,
                        "tax_deducted_inr": 0.0,
                        "quarter": "Q1"
                    },
                    {
                        "transaction_id": "TXN-T3",
                        "platform_id": "PLT-T1",
                        "participant_id": "PART-T1",
                        "transaction_date": "2024-06-20",
                        "settlement_date": "2024-06-22",
                        "gross_sales_value_inr": 2000000.0,
                        "platform_commission_inr": 200000.0,
                        "net_settled_amount_inr": 1800000.0,
                        "transaction_nature": "GLOBAL_CLOUD_DISTRIBUTION",
                        "regime_applicable": "EQUALISATION_LEVY_2_0",
                        "statutory_rate_pct": 2.0,
                        "tax_deducted_inr": 40000.0,
                        "challan_bsr_code": "0210041",
                        "challan_serial_no": "02233",
                        "challan_date": "2024-07-05",
                        "quarter": "Q1"
                    }
                ]
            }
            with open(temp_ledger, "w", encoding="utf-8") as f:
                json.dump(seed_data, f, indent=2)

            sieve = Ecommerce194OEqualisationSieve(ledger_path=temp_ledger)

            # 1. Audit summary check
            audit_res = sieve.run_audit()
            summary = audit_res["summary"]
            self.assertEqual(summary["total_transactions_count"], 3)
            self.assertEqual(summary["total_gross_turnover_inr"], 3300000.0)
            self.assertEqual(summary["total_194o_sales_inr"], 1300000.0)
            self.assertEqual(summary["total_194o_tds_deducted_inr"], 10000.0)
            self.assertEqual(summary["total_el_2_0_base_inr"], 2000000.0)
            self.assertEqual(summary["total_el_2_0_levy_paid_inr"], 40000.0)
            self.assertEqual(summary["safe_harbor_194o_3_count"], 2)
            self.assertEqual(summary["section_40_a_ia_disallowance_inr"], 0.0)

            # 2. Form 26Q Schedule 94O
            q1_26q = sieve.generate_form_26q_94o_schedule("Q1")
            self.assertEqual(q1_26q["total_records"], 2)
            self.assertEqual(q1_26q["total_tds_reported_inr"], 10000.0)
            self.assertEqual(q1_26q["records"][0]["section_code"], "94O")

            # 3. Form 1 Equalisation Statement
            form1 = sieve.generate_equalisation_statement_form_1()
            self.assertEqual(form1["total_items"], 1)
            self.assertEqual(form1["total_equalisation_levy_deposited_inr"], 40000.0)

            # 4. Defense memo
            memo = sieve.generate_defense_memo("TXN-T1")
            self.assertIn("SECTION 194-O(3) STATUTORY EXCLUSIVITY BAR", memo["memorandum_text"])
            self.assertIn("CIT V. S.K. TEKRIWAL", memo["memorandum_text"])

            # 5. Ingest new transaction (Post-Oct 1 0.1% rate)
            new_txn = {
                "transaction_id": "TXN-T4",
                "platform_id": "PLT-T2",
                "participant_id": "PART-T1",
                "transaction_date": "2024-10-15",
                "settlement_date": "2024-10-18",
                "gross_sales_value_inr": 4000000.0,
                "platform_commission_inr": 200000.0,
                "net_settled_amount_inr": 3800000.0,
                "transaction_nature": "QUANT_SIGNAL_SUBSCRIPTION",
                "regime_applicable": "SECTION_194O_ECOMMERCE_TDS",
                "statutory_rate_pct": 0.1,
                "tax_deducted_inr": 4000.0,
                "quarter": "Q3"
            }
            sieve.add_transaction(new_txn)
            self.assertEqual(len(sieve.run_audit()["transactions"]), 4)

            # 6. Update transaction
            sieve.update_transaction("TXN-T4", {"audit_notes": "Updated post-Oct rate note"})
            t4 = next(t for t in sieve.run_audit()["transactions"] if t["transaction_id"] == "TXN-T4")
            self.assertEqual(t4["audit_notes"], "Updated post-Oct rate note")

            # 7. Export RFC-4180 CSV
            csv_str = sieve.export_rfc4180_csv()
            self.assertIn('"Transaction ID","Date"', csv_str)
            self.assertIn("TXN-T4", csv_str)

            # 8. Delete transaction
            del_ok = sieve.delete_transaction("TXN-T4")
            self.assertTrue(del_ok)
            self.assertEqual(len(sieve.run_audit()["transactions"]), 3)

        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_orchestrator_consolidation_and_statutory_catalog(self):
        """Validates that orchestrator exposes all core engines, 36 statutory sieves, and metadata catalog."""
        from orchestrator import (
            MultiBrokerOrchestrator,
            PortfolioManager,
            RiskManager,
            WealthEngine,
            SmartOrderRouter,
            algo_scheduler,
            STATUTORY_SIEVE_CATALOG,
            get_statutory_catalog,
            get_sieve_engine,
            get_orchestrator_summary,
            get_statutory_category_counts,
        )

        # 1. Verify core orchestrator symbols
        self.assertIsNotNone(MultiBrokerOrchestrator)
        self.assertIsNotNone(PortfolioManager)
        self.assertIsNotNone(RiskManager)
        self.assertIsNotNone(WealthEngine)
        self.assertIsNotNone(SmartOrderRouter)
        self.assertIsNotNone(algo_scheduler)

        # 2. Verify statutory catalog integrity (all 36 statutory modules)
        catalog = get_statutory_catalog()
        self.assertEqual(len(catalog), 36)
        self.assertEqual(len(STATUTORY_SIEVE_CATALOG), 36)

        # 3. Verify category distribution across 5 pillars
        counts = get_statutory_category_counts()
        self.assertEqual(counts.get("CAPITAL_GAINS"), 8)
        self.assertEqual(counts.get("TDS_TCS_SIEVES"), 9)
        self.assertEqual(counts.get("INTERNATIONAL_CORP"), 4)
        self.assertEqual(counts.get("CASH_BANKING_CREDITS"), 4)
        self.assertEqual(counts.get("ITR_AUDIT_COMPLIANCE"), 11)

        # 4. Verify retrieval of singleton and instantiated engines
        sieve_194o = get_sieve_engine("ECOMMERCE_194O_EL")
        self.assertIsNotNone(sieve_194o)
        self.assertEqual(sieve_194o.__class__.__name__, "Ecommerce194OEqualisationSieve")

        sieve_94b = get_sieve_engine("THIN_CAP_94B")
        self.assertIsNotNone(sieve_94b)
        self.assertEqual(sieve_94b.__class__.__name__, "ThinCapitalization94BSieve")

        sieve_112a = get_sieve_engine("112A")
        self.assertIsNotNone(sieve_112a)
        self.assertEqual(sieve_112a.__class__.__name__, "Schedule112ATaxExporter")

        # 5. Verify orchestrator summary dictionary
        summary = get_orchestrator_summary()
        self.assertEqual(summary["status"], "HEALTHY")
        self.assertEqual(summary["total_statutory_modules"], 36)
        self.assertIn("MultiBrokerOrchestrator", summary["core_engines"])
        self.assertIn("ECOMMERCE_194O_EL", summary["registered_sections"])

    def test_weekly_sip_frequency_normalization_in_portfolio_and_vaults(self):
        """Verify periodic SIP frequencies (especially WEEKLY) normalize to monthly run-rate."""
        from orchestrator.portfolio_manager import to_monthly_sip, is_weekly_sip, PortfolioManager
        from unittest.mock import MagicMock, AsyncMock

        # 1. Test to_monthly_sip math
        weekly_sip = {"installment_amount": 5000.0, "frequency": "WEEKLY", "status": "ACTIVE"}
        monthly_equiv = to_monthly_sip(weekly_sip)
        self.assertAlmostEqual(monthly_equiv, (5000.0 * 52.0) / 12.0, places=2)
        self.assertAlmostEqual(monthly_equiv, 21666.67, delta=0.01)

        biweekly_sip = {"installment_amount": 10000.0, "frequency": "FORTNIGHTLY", "status": "ACTIVE"}
        self.assertAlmostEqual(to_monthly_sip(biweekly_sip), (10000.0 * 26.0) / 12.0, places=2)

        quarterly_sip = {"installment_amount": 15000.0, "frequency": "QUARTERLY", "status": "ACTIVE"}
        self.assertEqual(to_monthly_sip(quarterly_sip), 5000.0)

        yearly_sip = {"installment_amount": 60000.0, "frequency": "YEARLY", "status": "ACTIVE"}
        self.assertEqual(to_monthly_sip(yearly_sip), 5000.0)

        daily_sip = {"installment_amount": 500.0, "frequency": "DAILY", "status": "ACTIVE"}
        self.assertEqual(to_monthly_sip(daily_sip), 15000.0)

        monthly_sip = {"installment_amount": 10000.0, "frequency": "MONTHLY", "status": "ACTIVE"}
        self.assertEqual(to_monthly_sip(monthly_sip), 10000.0)

        # 2. Test is_weekly_sip detection
        self.assertTrue(is_weekly_sip(weekly_sip))
        self.assertTrue(is_weekly_sip({"frequency": "weekly"}))
        self.assertFalse(is_weekly_sip(biweekly_sip))
        self.assertFalse(is_weekly_sip(monthly_sip))

        # 3. Test PortfolioManager family breakdown calculations with weekly SIP
        pm: Any = PortfolioManager.__new__(PortfolioManager)
        pm._cache = {}
        pm._lock = MagicMock()
        pm._lock.__aenter__ = AsyncMock(return_value=None)
        pm._lock.__aexit__ = AsyncMock(return_value=None)
        async def fake_cached_call(key, func, force_refresh=False):
            return await func()
        pm._cached_call = fake_cached_call

        # Mock client
        mock_client = MagicMock()
        mock_client.account_id = "zerodha_WEEKLY"
        mock_client.broker_name = "zerodha"
        mock_client.is_authenticated = True
        mock_client.config.label = "Weekly Test Vault"
        mock_client.config.user_id = "USR_WEEKLY"
        mock_client.config.allocation_weight = 1.0
        mock_client.get_margins = AsyncMock(return_value=MagicMock(available_cash=50000.0))

        pm._get_clients = MagicMock(return_value=[mock_client])
        pm.get_portfolio_summary = AsyncMock(return_value={
            "total_value": 50000.0,
            "total_invested": 0.0,
            "total_pnl": 0.0,
            "total_pnl_pct": 0.0,
            "total_stock_value": 0.0,
            "total_mf_value": 0.0,
            "total_cash": 50000.0
        })
        pm.get_consolidated_holdings = AsyncMock(return_value=[])
        pm.get_consolidated_mf_holdings = AsyncMock(return_value=[])
        pm.get_consolidated_sips = AsyncMock(return_value=[
            {
                "sip_id": "sip_wk_1",
                "account_id": "zerodha_WEEKLY",
                "installment_amount": 5000.0,
                "frequency": "WEEKLY",
                "status": "ACTIVE"
            },
            {
                "sip_id": "sip_mo_2",
                "account_id": "zerodha_WEEKLY",
                "installment_amount": 10000.0,
                "frequency": "MONTHLY",
                "status": "ACTIVE"
            }
        ])

        import asyncio
        res = asyncio.run(pm.get_family_portfolio_analysis(force_refresh=True))

        acc = res["accounts_breakdown"][0]
        # Weekly 5000 normalized to 21666.67 + Monthly 10000 = 31666.67
        self.assertAlmostEqual(acc["sip_commitment"], 31666.67, places=2)
        self.assertAlmostEqual(acc["monthly_sip_commitment"], 31666.67, places=2)
        self.assertEqual(acc["periodic_sip_commitment"], 15000.0)
        self.assertTrue(acc["has_weekly_sip"])
        self.assertEqual(acc["sips_count"], 2)
        self.assertEqual(acc["active_sips_count"], 2)

        # Family level aggregation
        self.assertAlmostEqual(res["family_total_monthly_sip"], 31666.67, places=2)
        self.assertAlmostEqual(res["monthly_sip_commitment"], 31666.67, places=2)
        self.assertEqual(res["periodic_sip_commitment"], 15000.0)
        self.assertTrue(res["has_weekly_sip"])


class TestSIPFundNameResolution(unittest.TestCase):
    def test_resolve_isin_to_fund_name(self):
        from orchestrator.portfolio_manager import resolve_mf_name_and_symbol
        # 1. When raw_name is an ISIN and in known map
        name, sym = resolve_mf_name_and_symbol("INF846K01EW2", "")
        self.assertEqual(name, "Parag Parikh Flexi Cap Fund - Direct Growth")
        self.assertEqual(sym, "INF846K01EW2")

        # 2. When raw_name is already a human name and raw_symbol is ISIN
        name, sym = resolve_mf_name_and_symbol("Parag Parikh Flexi Cap Fund - Direct Plan - Growth", "INF846K01EW2")
        self.assertEqual(name, "Parag Parikh Flexi Cap Fund - Direct Plan - Growth")
        self.assertEqual(sym, "INF846K01EW2")

        # 3. When raw_name is an ISIN and raw_symbol is the human name (swapped input)
        name, sym = resolve_mf_name_and_symbol("INF846K01EW2", "Parag Parikh Flexi Cap Fund")
        self.assertEqual(name, "Parag Parikh Flexi Cap Fund")
        self.assertEqual(sym, "INF846K01EW2")

        # 4. When dynamic extra_map is supplied
        custom_map = {"INF999K01999": "Custom Alpha Multi-Asset Fund - Direct Growth"}
        name, sym = resolve_mf_name_and_symbol("INF999K01999", "", extra_map=custom_map)
        self.assertEqual(name, "Custom Alpha Multi-Asset Fund - Direct Growth")
        self.assertEqual(sym, "INF999K01999")

    def test_zerodha_sips_parsing(self):
        from brokers.base import SIPItem
        # Test SIPItem construction with tradingsymbol
        item = SIPItem(
            sip_id="SIP123",
            fund_name="Parag Parikh Flexi Cap Fund - Direct Plan - Growth",
            installment_amount=5000.0,
            frequency="MONTHLY",
            next_trigger_date="2026-12-05",
            status="ACTIVE",
            completed_installments=12,
            broker="ZERODHA",
            account_id="ACC1",
            tradingsymbol="INF846K01EW2"
        )
        self.assertEqual(item.fund_name, "Parag Parikh Flexi Cap Fund - Direct Plan - Growth")
        self.assertEqual(item.tradingsymbol, "INF846K01EW2")

    def test_mf_ai_conviction_eliminates_age_and_overweight_bias(self):
        """Verify market-condition regime/RRG scoring & no age/overweight ACCUMULATE bias."""
        import asyncio
        from types import SimpleNamespace
        from unittest.mock import patch
        from api.mf import get_mf_ai_conviction

        holdings = [
            # 1. Mature multi-year winner & overweight (45% of corpus) -> STRONG_HOLD (not ACCUMULATE)
            {"fund_name": "Parag Parikh Flexi Cap Fund Direct Plan Growth", "tradingsymbol": "INF879O01027", "invested_amount": 200000.0, "current_value": 450000.0, "pnl": 250000.0, "pnl_pct": 125.0},
            # 2. Underweight clean Direct Index (10% of corpus) -> ACCUMULATE + TOP SIP in Chop/Bear
            {"fund_name": "UTI Nifty 50 Index Fund Direct Plan Growth", "tradingsymbol": "INF789F01XA0", "invested_amount": 90000.0, "current_value": 100000.0, "pnl": 10000.0, "pnl_pct": 11.1},
            # 3-5. Crowded Small Cap category (3 schemes, even with +75% PnL) -> REVIEW_OVERLAP (not ACCUMULATE)
            {"fund_name": "Nippon India Small Cap Direct Growth", "tradingsymbol": "INF204K01K15", "invested_amount": 80000.0, "current_value": 140000.0, "pnl": 60000.0, "pnl_pct": 75.0},
            {"fund_name": "Quant Small Cap Direct Growth", "tradingsymbol": "INF966L01689", "invested_amount": 60000.0, "current_value": 105000.0, "pnl": 45000.0, "pnl_pct": 75.0},
            {"fund_name": "SBI Small Cap Direct Growth", "tradingsymbol": "INF200K01T51", "invested_amount": 60000.0, "current_value": 105000.0, "pnl": 45000.0, "pnl_pct": 75.0},
            # 6. Regular plan -> SWITCH_DIRECT
            {"fund_name": "HDFC Mid Cap Opportunities Regular Growth", "tradingsymbol": "INF179K01CR2", "invested_amount": 80000.0, "current_value": 100000.0, "pnl": 20000.0, "pnl_pct": 25.0},
        ]
        sips = [{"fund": "UTI Nifty 50 Index Fund Direct Plan Growth", "status": "ACTIVE"}]

        class StubPM:
            async def get_consolidated_mf_holdings(self, scope=None):
                return holdings
            async def get_consolidated_sips(self, scope=None):
                return sips

        class StubMarkov:
            async def get_regime_analysis(self, **kwargs):
                return {"current_regime": "Chop", "latest_vix": 15.1}

        class StubRRG:
            async def evaluate_rotation(self, **kwargs):
                return SimpleNamespace(
                    tilt_label="DEFENSIVE_FLIGHT",
                    leading_sectors=["NIFTY BANK"],
                    improving_sectors=["NIFTY AUTO"],
                    sectors=[SimpleNamespace(label="NIFTY BANK", quadrant="LEADING", rs_ratio=101.9, rs_momentum=102.1)],
                )

        req = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(portfolio_manager=StubPM())))
        with patch("orchestrator.markov_regime.get_markov_regime_engine", return_value=StubMarkov()), \
             patch("api.market_intel.get_sector_rotation_engine", return_value=StubRRG()):
            res = asyncio.run(get_mf_ai_conviction(req, account_id="ALL"))
        sigs = res["signals"]

        self.assertEqual(res["market_context"]["regime"], "Chop")
        self.assertEqual(sigs["INF879O01027"]["action"], "STRONG_HOLD")
        self.assertEqual(sigs["INF789F01XA0"]["action"], "ACCUMULATE")
        self.assertTrue(sigs["INF789F01XA0"]["is_top_sip_pick"])
        self.assertTrue(sigs["INF789F01XA0"]["has_active_sip"])
        self.assertGreater(sigs["INF789F01XA0"]["regime_fit_delta"], 0)
        self.assertEqual(sigs["INF204K01K15"]["action"], "REVIEW_OVERLAP")
        self.assertEqual(sigs["INF966L01689"]["action"], "REVIEW_OVERLAP")
        self.assertEqual(sigs["INF179K01CR2"]["action"], "SWITCH_DIRECT")

    def test_smart_sip_bidirectional_peak_and_dip_rebalancing(self):
        """Verify Smart SIP Auto-Rebalancer boosts dips, trims peaks, and reserves dry powder."""
        import asyncio
        from types import SimpleNamespace
        from api.mf import (
            ExecuteDipBoostRequest,
            compute_dip_catcher_compounding,
            execute_dip_boost,
            get_smart_sip_market_condition,
        )

        comp = compute_dip_catcher_compounding(10000.0, 12.0, 5, volatility_pct=16.0, max_multiplier=1.50, dips_per_year=4, peak_throttle_multiplier=0.70, peaks_per_year=3)
        self.assertGreater(comp["dry_powder_saved"], 0.0)
        self.assertGreater(comp["wealth_delta"], 0.0)

        peak_cond = asyncio.run(get_smart_sip_market_condition(test_nifty_change=2.5, test_rsi=72.0))
        self.assertEqual(peak_cond["direction"], "THROTTLE")
        self.assertEqual(peak_cond["recommended_action"], "DECREASE_ON_PEAK")
        self.assertLess(peak_cond["active_multiplier"], 1.0)
        self.assertGreater(peak_cond["dry_powder_pct"], 0.0)

        dip_cond = asyncio.run(get_smart_sip_market_condition(test_nifty_change=-2.5, test_rsi=31.0))
        self.assertEqual(dip_cond["direction"], "BOOST")
        self.assertEqual(dip_cond["recommended_action"], "INCREASE_ON_DIP")
        self.assertGreater(dip_cond["active_multiplier"], 1.0)

        req_obj = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(portfolio_manager=None, orchestrator=None)))
        trim_res = asyncio.run(execute_dip_boost(
            ExecuteDipBoostRequest(
                tradingsymbol="INF846K01EW2",
                fund_name="UTI Nifty 50 Index Fund",
                baseline_amount=10000.0,
                boost_multiplier=0.70,
                boosted_amount=7000.0,
            ),
            req_obj,
        ))
        self.assertEqual(trim_res["order_status"], "PEAK_THROTTLE_ARMED")
        self.assertEqual(trim_res["dry_powder_reserved"], 3000.0)

    def test_etf_overlap_detail_includes_shared_and_remaining_constituents(self):
        """Verify Smart SIP Sweep overlap breakdown includes both shared and remaining MF/ETF constituents."""
        from api.mf import _compute_etf_similarity_scores

        _, payload = _compute_etf_similarity_scores("Parag Parikh Flexi Cap Fund Direct Plan")
        nv20_detail = payload["detail_map"]["NV20BEES"]
        self.assertIn("shared_stocks", nv20_detail)
        self.assertIn("mf_only_stocks", nv20_detail)
        self.assertIn("etf_only_stocks", nv20_detail)
        self.assertGreater(len(nv20_detail["mf_only_stocks"]) + len(nv20_detail["etf_only_stocks"]), 0)
        shared_syms = {s["symbol"] for s in nv20_detail["shared_stocks"]}
        mf_only_syms = {s["symbol"] for s in nv20_detail["mf_only_stocks"]}
        etf_only_syms = {s["symbol"] for s in nv20_detail["etf_only_stocks"]}
        self.assertTrue(shared_syms.isdisjoint(mf_only_syms))
        self.assertTrue(shared_syms.isdisjoint(etf_only_syms))


if __name__ == "__main__":
    unittest.main()



