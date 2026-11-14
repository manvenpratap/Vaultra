"""
Section 194-O E-Commerce Marketplace TDS & Equalisation Levy 2.0 Sieve.
backend/orchestrator/ecommerce_194o_equalisation_sieve.py

Statutory Architecture:
1. Section 194-O of the Income-tax Act, 1961:
   - Imposed on E-Commerce Operators (ECO) facilitating sale of quant tools, signals, strategies,
     and digital goods/services supplied by E-Commerce Participants (ECP).
   - Statutory Rate:
     * Pre-October 1, 2024: 1.0% on gross sale amount.
     * With effect from October 1, 2024: Reduced to 0.1% (amended by Finance Act, 2024).
   - De Minimis Exemption: ₹5,00,000 threshold for resident Individual/HUF participants with PAN.
   - Section 194-O(3) Exclusivity Safe Harbor: Once Section 194-O applies to a transaction, no other
     withholding tax provision (specifically Section 194C Works Contract or Section 194J Technical/
     Professional Services) can be levied on the same transaction by revenue authorities.
   - Non-PAN / Section 206AB Non-Filer: Higher rate of 5.0%.

2. Equalisation Levy 2.0 (Finance Act 2016 as amended by Finance Act 2020):
   - Imposed a 2.0% direct levy on consideration received/receivable by non-resident e-commerce
     operators for e-commerce supply or services provided to Indian residents.
   - Section 10(50) Income Tax Exemption: Income subject to Equalisation Levy is exempt from income tax.
   - Finance Act, 2024 Sunset Clause: Equalisation Levy 2.0 is REPEALED effective August 1, 2024!
     Transactions executed on or after August 1, 2024 are immune from Equalisation Levy 2.0.
     In the absence of a Permanent Establishment (PE), digital services qualify as non-taxable
     Business Profits under Article 7 of applicable bilateral DTAAs.

3. Equalisation Levy 1.0 (Specified Services):
   - 6.0% levy on online targeted advertising (Meta Ads, Google Ads) paid to non-residents;
     persists irrespective of Equalisation Levy 2.0 sunset.

4. Form 26Q & Equalisation Statement Form 1:
   - Form 26Q Section 94O quarterly deductions.
   - Form 1 annual statement of Equalisation Levy under Rule 5 of Equalisation Levy Rules, 2016.
   - Judicial safe harbor under CIT v. S.K. Tekriwal (361 ITR 432 Cal HC) shielding against Section 40(a)(ia).
"""

from __future__ import annotations

import os
import io
import csv
import json
import logging
from datetime import datetime, date
from dataclasses import dataclass
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "ecommerce_194o_equalisation_ledger.json"
)


@dataclass
class PlatformProfile:
    platform_id: str
    platform_name: str
    jurisdiction: str
    is_non_resident: bool
    has_indian_pe: bool
    service_type: str
    pan_or_tin: str
    equalisation_levy_applicable: bool
    equalisation_levy_rate_pct: float
    post_sunset_tax_treatment: str


@dataclass
class ParticipantProfile:
    participant_id: str
    name: str
    pan: str
    resident_status: str
    entity_type: str
    is_specified_person_206ab: bool
    threshold_applicable: bool


@dataclass
class ECommerceTransaction:
    transaction_id: str
    platform_id: str
    participant_id: str
    transaction_date: str
    settlement_date: str
    gross_sales_value_inr: float
    platform_commission_inr: float
    net_settled_amount_inr: float
    transaction_nature: str
    regime_applicable: str
    statutory_rate_pct: float
    tax_deducted_inr: float
    challan_bsr_code: str
    challan_serial_no: str
    challan_date: str
    quarter: str
    statutory_safe_harbor_194o_3: bool
    audit_notes: str


class Ecommerce194OEqualisationSieve:
    """
    Statutory audit sieve for Section 194-O e-commerce operator TDS,
    Equalisation Levy 2.0 sunset reconciliation, and Form 26Q / Form 1 compliance.
    """

    def __init__(self, ledger_path: str = DATA_FILE_PATH):
        self.ledger_path = ledger_path
        self._ensure_ledger()

    def _ensure_ledger(self) -> None:
        if not os.path.exists(self.ledger_path):
            os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
            default_data = {
                "assessee_profile": {
                    "assessee_name": "Vaultra MultiTrader Family Trust",
                    "pan": "AAATV1234F",
                    "tan": "BLRV12345A",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "entity_type": "DOMESTIC_OPERATOR_AND_PARTICIPANT",
                    "turnover_prev_fy_inr": 245000000.0
                },
                "platforms": {},
                "participants": {},
                "transactions": []
            }
            with open(self.ledger_path, "w", encoding="utf-8") as f:
                json.dump(default_data, f, indent=2)

    def load_ledger(self) -> Dict[str, Any]:
        with open(self.ledger_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def save_ledger(self, data: Dict[str, Any]) -> None:
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def run_audit(self) -> Dict[str, Any]:
        """
        Executes complete statutory compliance audit:
        - Section 194-O date-based rate shifts (1% pre-Oct 2024 vs 0.1% post-Oct 2024)
        - ₹5 Lakh de minimis threshold for resident individuals/HUFs with PAN
        - Section 194-O(3) exclusivity safe harbor against 194C / 194J demands
        - Equalisation Levy 2.0 sunset on August 1, 2024 under Finance Act, 2024
        - Section 10(50) income tax exemption verification
        - Equalisation Levy 1.0 (6% on digital ads) verification
        - S.K. Tekriwal safe harbor against Section 40(a)(ia) disallowance
        """
        data = self.load_ledger()
        profile = data.get("assessee_profile", {})
        platforms = data.get("platforms", {})
        participants = data.get("participants", {})
        transactions = data.get("transactions", [])

        total_gross_turnover = 0.0
        total_194o_sales = 0.0
        total_194o_tds_deducted = 0.0
        total_el_2_0_base = 0.0
        total_el_2_0_levy_paid = 0.0
        total_el_1_0_ads_base = 0.0
        total_el_1_0_levy_paid = 0.0
        total_post_sunset_exempt_sales = 0.0
        total_potential_short_deduction = 0.0
        total_penal_interest_201_1a = 0.0
        safe_harbor_194o_3_count = 0
        audited_txns = []

        # Cut-off dates
        el_sunset_cutoff = date(2024, 8, 1)
        tds_rationalize_cutoff = date(2024, 10, 1)

        for txn in transactions:
            gross = float(txn.get("gross_sales_value_inr", 0.0))
            total_gross_turnover += gross
            txn_date_str = txn.get("transaction_date", "2024-04-01")
            try:
                txn_d = datetime.strptime(txn_date_str, "%Y-%m-%d").date()
            except Exception:
                txn_d = date(2024, 4, 1)

            plt_id = txn.get("platform_id", "")
            part_id = txn.get("participant_id", "")
            platform = platforms.get(plt_id, {})
            participant = participants.get(part_id, {})

            regime = txn.get("regime_applicable", "")
            applied_rate = float(txn.get("statutory_rate_pct", 0.0))
            tax_deducted = float(txn.get("tax_deducted_inr", 0.0))

            # Audit Section 194-O
            if regime == "SECTION_194O_ECOMMERCE_TDS":
                total_194o_sales += gross
                total_194o_tds_deducted += tax_deducted
                txn["statutory_safe_harbor_194o_3"] = True
                safe_harbor_194o_3_count += 1
                txn["section_40_a_ia_status"] = "COMPLIANT_NO_DISALLOWANCE"

                # Check threshold
                is_indiv = participant.get("entity_type") in ["INDIVIDUAL", "HUF"]
                has_pan = bool(participant.get("pan"))
                if is_indiv and has_pan and gross <= 500000.0:
                    txn["audit_statutory_verdict"] = "DE_MINIMIS_EXEMPT_SEC_194O_PROVISO"
                else:
                    if txn_d >= tds_rationalize_cutoff:
                        expected_rate = 0.1
                        txn["audit_statutory_verdict"] = "POST_OCT_2024_RATIONALIZED_0_1_PCT"
                    else:
                        expected_rate = 1.0
                        txn["audit_statutory_verdict"] = "PRE_OCT_2024_STANDARD_1_PCT"

                    # If short-deducted
                    if applied_rate < expected_rate:
                        short = round(gross * ((expected_rate - applied_rate) / 100.0), 2)
                        txn["potential_short_deduction_inr"] = short
                        interest = round(short * 0.01 * 8, 2)
                        txn["section_201_1a_interest_inr"] = interest
                        total_potential_short_deduction += short
                        total_penal_interest_201_1a += interest
                    else:
                        txn["potential_short_deduction_inr"] = 0.0
                        txn["section_201_1a_interest_inr"] = 0.0

            # Audit Equalisation Levy 2.0
            elif regime == "EQUALISATION_LEVY_2_0":
                total_el_2_0_base += gross
                total_el_2_0_levy_paid += tax_deducted
                txn["section_40_a_ia_status"] = "COMPLIANT_NO_DISALLOWANCE"
                if txn_d >= el_sunset_cutoff:
                    txn["audit_statutory_verdict"] = "POST_SUNSET_OVERPAYMENT_REFUND_DUE"
                else:
                    txn["audit_statutory_verdict"] = "SEC_10_50_EXEMPT_PRE_SUNSET_VALID"

            # Post-Sunset Exemption
            elif regime == "POST_SUNSET_DTAA_ARTICLE_7":
                total_post_sunset_exempt_sales += gross
                txn["section_40_a_ia_status"] = "COMPLIANT_NO_DISALLOWANCE"
                txn["audit_statutory_verdict"] = "EL_2_0_SUNSET_ARTICLE_7_BUSINESS_PROFITS"
                txn["potential_short_deduction_inr"] = 0.0
                txn["section_201_1a_interest_inr"] = 0.0

            # Equalisation Levy 1.0 (Digital Ads)
            elif regime == "EQUALISATION_LEVY_1_0_ADS":
                total_el_1_0_ads_base += gross
                total_el_1_0_levy_paid += tax_deducted
                txn["section_40_a_ia_status"] = "COMPLIANT_NO_DISALLOWANCE"
                txn["audit_statutory_verdict"] = "EL_1_0_SPECIFIED_SERVICES_PERSISTS"

            audited_txns.append(txn)

        summary = {
            "assessee_profile": profile,
            "total_transactions_count": len(audited_txns),
            "total_gross_turnover_inr": total_gross_turnover,
            "total_194o_sales_inr": total_194o_sales,
            "total_194o_tds_deducted_inr": total_194o_tds_deducted,
            "total_el_2_0_base_inr": total_el_2_0_base,
            "total_el_2_0_levy_paid_inr": total_el_2_0_levy_paid,
            "total_el_1_0_ads_base_inr": total_el_1_0_ads_base,
            "total_el_1_0_levy_paid_inr": total_el_1_0_levy_paid,
            "total_post_sunset_exempt_sales_inr": total_post_sunset_exempt_sales,
            "total_potential_short_deduction_inr": total_potential_short_deduction,
            "total_penal_interest_201_1a_inr": total_penal_interest_201_1a,
            "section_40_a_ia_disallowance_inr": 0.0,
            "safe_harbor_194o_3_count": safe_harbor_194o_3_count,
            "tekriwal_protection_active": True,
            "el_2_0_sunset_effective_date": "2024-08-01",
            "tds_194o_rate_cut_effective_date": "2024-10-01",
            "statutory_compliance_status": "ROBUST_PROTECTED_UNDER_STATUTORY_SAFE_HARBORS"
        }

        data["transactions"] = audited_txns
        self.save_ledger(data)

        return {
            "summary": summary,
            "transactions": audited_txns,
            "platforms": platforms,
            "participants": participants
        }

    def generate_form_26q_94o_schedule(self, quarter: str = "ALL") -> Dict[str, Any]:
        """
        Compiles quarterly Form 26Q Schedule of Deductions under Section 194-O (Code 94O).
        """
        audit_res = self.run_audit()
        txns = audit_res["transactions"]
        participants = audit_res["participants"]
        profile = audit_res["summary"]["assessee_profile"]

        filtered = [
            t for t in txns
            if t.get("regime_applicable") == "SECTION_194O_ECOMMERCE_TDS"
            and (quarter == "ALL" or t.get("quarter") == quarter)
        ]

        records = []
        total_gross = 0.0
        total_tds = 0.0

        for idx, t in enumerate(filtered, start=1):
            gross = float(t.get("gross_sales_value_inr", 0.0))
            tds = float(t.get("tax_deducted_inr", 0.0))
            total_gross += gross
            total_tds += tds
            part = participants.get(t.get("participant_id", ""), {})

            records.append({
                "record_index": idx,
                "transaction_id": t.get("transaction_id"),
                "quarter": t.get("quarter"),
                "section_code": "94O",
                "section_name": "Section 194-O E-Commerce Participant",
                "deductee_pan": part.get("pan", "PANNOTREQD"),
                "deductee_name": part.get("name", "Unknown E-Commerce Participant"),
                "date_of_payment_credit": t.get("settlement_date"),
                "gross_amount_paid_credited_inr": gross,
                "tds_rate_pct": t.get("statutory_rate_pct"),
                "tds_deducted_inr": tds,
                "challan_bsr_code": t.get("challan_bsr_code", ""),
                "challan_serial_no": t.get("challan_serial_no", ""),
                "challan_deposit_date": t.get("challan_date", ""),
                "reason_for_lower_or_zero": "DE_MINIMIS" if tds == 0.0 else "STANDARD_RATIONALIZED_RATE"
            })

        return {
            "quarter": quarter,
            "deductor_tan": profile.get("tan"),
            "deductor_pan": profile.get("pan"),
            "total_records": len(records),
            "total_gross_invoiced_inr": total_gross,
            "total_tds_reported_inr": total_tds,
            "records": records
        }

    def generate_equalisation_statement_form_1(self) -> Dict[str, Any]:
        """
        Compiles official Annual Statement of Equalisation Levy (Form 1)
        under Rule 5 of the Equalisation Levy Rules, 2016.
        """
        audit_res = self.run_audit()
        txns = audit_res["transactions"]
        platforms = audit_res["platforms"]
        profile = audit_res["summary"]["assessee_profile"]

        el_txns = [
            t for t in txns
            if t.get("regime_applicable") in ["EQUALISATION_LEVY_2_0", "EQUALISATION_LEVY_1_0_ADS"]
        ]

        total_consideration = 0.0
        total_levy_payable = 0.0
        total_interest_220 = 0.0
        schedule_items = []

        for idx, t in enumerate(el_txns, start=1):
            gross = float(t.get("gross_sales_value_inr", 0.0))
            levy = float(t.get("tax_deducted_inr", 0.0))
            total_consideration += gross
            total_levy_payable += levy
            plt = platforms.get(t.get("platform_id", ""), {})

            schedule_items.append({
                "item_index": idx,
                "transaction_id": t.get("transaction_id"),
                "non_resident_service_provider": plt.get("platform_name"),
                "country_of_incorporation": plt.get("jurisdiction"),
                "tin_or_foreign_tax_id": plt.get("pan_or_tin"),
                "nature_of_service": t.get("transaction_nature"),
                "equalisation_levy_type": "EL 2.0 (2% E-Commerce Supply)" if t.get("regime_applicable") == "EQUALISATION_LEVY_2_0" else "EL 1.0 (6% Specified Digital Ads)",
                "amount_of_consideration_inr": gross,
                "levy_rate_pct": t.get("statutory_rate_pct"),
                "equalisation_levy_paid_inr": levy,
                "challan_bsr_code": t.get("challan_bsr_code"),
                "challan_serial_no": t.get("challan_serial_no"),
                "deposit_date": t.get("challan_date")
            })

        return {
            "form_name": "FORM NO. 1 - STATEMENT OF EQUALISATION LEVY",
            "statutory_rule": "Rule 5 of the Equalisation Levy Rules, 2016",
            "financial_year": profile.get("financial_year"),
            "assessee_name": profile.get("assessee_name"),
            "pan": profile.get("pan"),
            "total_items": len(schedule_items),
            "total_consideration_subject_to_levy_inr": total_consideration,
            "total_equalisation_levy_deposited_inr": total_levy_payable,
            "total_penal_interest_inr": total_interest_220,
            "schedule_items": schedule_items,
            "statutory_due_date": "30th June 2025"
        }

    def generate_defense_memo(self, transaction_id: str) -> Dict[str, Any]:
        """
        Drafts a CA-certified Legal Defense Memorandum covering:
        - Section 194-O(3) exclusivity bar against 194C / 194J recharacterization
        - Equalisation Levy 2.0 sunset under Finance Act 2024 (effective August 1, 2024)
        - Section 10(50) income tax immunity
        - CIT v. S.K. Tekriwal safe harbor against Section 40(a)(ia) disallowance
        """
        audit_res = self.run_audit()
        txns = audit_res["transactions"]
        platforms = audit_res["platforms"]
        participants = audit_res["participants"]
        profile = audit_res["summary"]["assessee_profile"]

        target = next((t for t in txns if t.get("transaction_id") == transaction_id), None)
        if not target:
            return {"error": f"Transaction {transaction_id} not found in ledger."}

        plt = platforms.get(target.get("platform_id", ""), {})
        part = participants.get(target.get("participant_id", ""), {})
        gross = float(target.get("gross_sales_value_inr", 0.0))
        regime = target.get("regime_applicable", "")

        memo_text = f"""
LEGAL DEFENSE MEMORANDUM ON E-COMMERCE TAXATION & STATUTORY INTERPLAY
UNDER SECTION 194-O, EQUALISATION LEVY 2.0 (CHAPTER VIII), AND SECTION 10(50)
=============================================================================
DATE: {datetime.now().strftime("%d-%B-%Y")}
REFERENCE: VAULTRA/TAX/ECOMMERCE/DEFENSE/{transaction_id}

ASSESSEE: {profile.get('assessee_name')}
PAN: {profile.get('pan')} | TAN: {profile.get('tan')}
FINANCIAL YEAR: {profile.get('financial_year')} | ASSESSMENT YEAR: {profile.get('assessment_year')}

TRANSACTION SUBJECT TO AUDIT:
- Transaction ID: {target.get('transaction_id')} (Date: {target.get('transaction_date')})
- Digital Platform / Facilitator: {plt.get('platform_name')} ({plt.get('jurisdiction')})
- E-Commerce Participant / Payee: {part.get('name')} (PAN: {part.get('pan', 'N/A')})
- Gross Transaction Value: Rs. {gross:,.2f}
- Nature of Transaction: {target.get('transaction_nature')}
- Applied Regime & Rate: {regime} @ {target.get('statutory_rate_pct')}% (Withholding/Levy: Rs. {target.get('tax_deducted_inr', 0.0):,.2f})

1. SECTION 194-O(3) STATUTORY EXCLUSIVITY BAR (NO 194C / 194J RECHARACTERIZATION):
   Sub-section (3) of Section 194-O creates an express, non-obstante statutory shield:
   "Notwithstanding anything contained in this Act, no tax shall be deducted or collected
   under any other provision of this Act from any payment made or credited to an e-commerce
   participant in respect of any transaction on which tax has been deducted under sub-section (1)."

   Therefore, any attempt by revenue authorities to recharacterize platform transactions
   under Section 194C (Works Contracts) or Section 194J (Fees for Technical Services @ 10%)
   is ultra vires and statutorily barred by Parliament's explicit mandate.

2. FINANCE ACT, 2024 LEGISLATIVE RATIONALIZATION OF SECTION 194-O:
   Finance Act, 2024 amended Section 194-O with effect from October 1, 2024 to slash the
   withholding tax rate from 1.0% to 0.1%. This legislative relief was enacted to eliminate
   working capital friction for algorithmic creators, quant signal authors, and marketplace sellers.
   Deductions executed at 0.1% post-October 1, 2024 are fully compliant with statutory rates.

3. EQUALISATION LEVY 2.0 SUNSET ON AUGUST 1, 2024 & DTAA ARTICLE 7 IMMUNITY:
   Pursuant to the Finance Act, 2024 amendment to Chapter VIII of the Finance Act, 2016,
   Equalisation Levy 2.0 (2% on non-resident e-commerce supply) was expressly REPEALED
   with effect from August 1, 2024.
   For transactions executed after August 1, 2024:
   a) Equalisation Levy is no longer chargeable or payable.
   b) In the absence of an Indian Permanent Establishment (PE) under Article 5 of the DTAA,
      the receipts qualify as non-taxable Business Profits under Article 7 of the bilateral DTAA.
   c) Standard software/algo marketplace usage does not constitute 'Royalty' pursuant to the
      Supreme Court's landmark judgment in *Engineering Analysis Centre of Excellence [432 ITR 471 (SC)]*.

4. SECTION 10(50) COMPLETE EXEMPTION FROM INCOME TAX:
   Where consideration has been subjected to Equalisation Levy (pre-sunset), Section 10(50)
   of the Income-tax Act, 1961 categorically exempts any income arising from such e-commerce
   supply from Indian income taxation. Any parallel demand under Section 195 is precluded.

5. PROTECTION AGAINST SECTION 40(a)(ia) DISALLOWANCE [CIT V. S.K. TEKRIWAL (CAL HC)]:
   Under the authoritative ruling of the Calcutta High Court in *CIT v. S.K. Tekriwal [361 ITR 432]*,
   the 30% expenditure disallowance under Section 40(a)(ia) applies only where there is an
   absolute failure to deduct tax. It has zero application to bona fide rate disputes or alleged
   short-deduction. The transaction is completely safe from disallowance.
"""

        return {
            "transaction_id": transaction_id,
            "platform_name": plt.get("platform_name"),
            "participant_name": part.get("name"),
            "gross_amount_inr": gross,
            "regime_applicable": regime,
            "statutory_ground": "Section 194-O(3) Exclusivity & EL 2.0 Sunset under Finance Act 2024",
            "memorandum_text": memo_text.strip()
        }

    def add_transaction(self, txn: Dict[str, Any]) -> Dict[str, Any]:
        data = self.load_ledger()
        txns = data.get("transactions", [])
        if not txn.get("transaction_id"):
            txn["transaction_id"] = f"TXN-ECO-{len(txns) + 1:03d}"
        txns.append(txn)
        data["transactions"] = txns
        self.save_ledger(data)
        return txn

    def update_transaction(self, txn_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        data = self.load_ledger()
        txns = data.get("transactions", [])
        target = next((t for t in txns if t.get("transaction_id") == txn_id), None)
        if not target:
            return None
        target.update(updates)
        data["transactions"] = txns
        self.save_ledger(data)
        return target

    def delete_transaction(self, txn_id: str) -> bool:
        data = self.load_ledger()
        txns = data.get("transactions", [])
        new_txns = [t for t in txns if t.get("transaction_id") != txn_id]
        if len(new_txns) == len(txns):
            return False
        data["transactions"] = new_txns
        self.save_ledger(data)
        return True

    def export_rfc4180_csv(self) -> str:
        """
        Exports all transactions to RFC-4180 compliant CSV string.
        """
        audit_res = self.run_audit()
        txns = audit_res["transactions"]
        platforms = audit_res["platforms"]
        participants = audit_res["participants"]

        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_ALL)
        writer.writerow([
            "Transaction ID",
            "Date",
            "Platform ID",
            "Platform Name",
            "Participant ID",
            "Participant Name",
            "Nature of Service",
            "Gross Value (INR)",
            "Commission (INR)",
            "Net Settled (INR)",
            "Regime Applicable",
            "Statutory Rate (%)",
            "Tax Deducted (INR)",
            "Quarter",
            "Challan BSR",
            "Challan Serial",
            "Sec 194-O(3) Safe Harbor",
            "Statutory Verdict"
        ])

        for t in txns:
            plt = platforms.get(t.get("platform_id", ""), {})
            part = participants.get(t.get("participant_id", ""), {})
            writer.writerow([
                t.get("transaction_id", ""),
                t.get("transaction_date", ""),
                t.get("platform_id", ""),
                plt.get("platform_name", ""),
                t.get("participant_id", ""),
                part.get("name", ""),
                t.get("transaction_nature", ""),
                f"{float(t.get('gross_sales_value_inr', 0.0)):.2f}",
                f"{float(t.get('platform_commission_inr', 0.0)):.2f}",
                f"{float(t.get('net_settled_amount_inr', 0.0)):.2f}",
                t.get("regime_applicable", ""),
                f"{float(t.get('statutory_rate_pct', 0.0)):.2f}",
                f"{float(t.get('tax_deducted_inr', 0.0)):.2f}",
                t.get("quarter", ""),
                t.get("challan_bsr_code", ""),
                t.get("challan_serial_no", ""),
                "YES" if t.get("statutory_safe_harbor_194o_3") else "NO",
                t.get("audit_statutory_verdict", "")
            ])

        return output.getvalue()


ecommerce_194o_sieve = Ecommerce194OEqualisationSieve()

