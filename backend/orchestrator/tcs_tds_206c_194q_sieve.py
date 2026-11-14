"""
Section 206C(1H) & Section 194Q High-Value Securities Purchase/Sale TCS-TDS Arbitrage Sieve
=============================================================================================
Statutory interplay auditor, threshold monitoring, double-taxation conflict resolution, and
Form 27EQ quarterly compliance engine under the Indian Income-tax Act, 1961.

Statutory Pillars & Rules Handled:
1. Section 194Q: Mandatory deduction of tax at source (0.1%) by a Buyer whose total turnover
   exceeds Rs. 10 Crore in the preceding FY, on purchase of goods/securities exceeding Rs. 50 Lakhs.
2. Section 206C(1H): Collection of tax at source (0.1%) by a Seller whose total turnover
   exceeds Rs. 10 Crore in the preceding FY, on receipt of consideration exceeding Rs. 50 Lakhs.
3. Statutory Primacy & Second Proviso to Section 206C(1H):
   - Proviso 2: If the buyer is liable to deduct TDS under Section 194Q and has deducted such tax,
     the seller SHALL NOT collect TCS under Section 206C(1H).
   - CBDT Circular No. 13 of 2021 & Circular No. 20 of 2021: Section 194Q takes statutory primacy
     over Section 206C(1H).
4. Recognized Stock Exchange (RSE) Exemption:
   - Transactions in securities and commodities traded through recognized stock exchanges (NSE/BSE/MCX)
     or cleared by recognized clearing corporations (NSCCL/ICCL) are explicitly exempt.
   - Applicable to off-market transfers, physical bullion purchases, private placements, and high-value capital goods.
5. Section 40(a)(ia) 30% Disallowance:
   - 30% of the entire purchase value is disallowed under Profits and Gains of Business or Profession (PGBP)
     if the buyer fails to deduct Section 194Q TDS.
6. Section 206AB & Section 206CCA Non-Filer Higher Rate:
   - Rates escalate from 0.1% to 5.0% if the counterparty is a specified person (non-filer of ITR).
7. Form 27EQ Quarterly Returns:
   - Quarterly filing schedule for TCS collected: Q1 (15-Jul), Q2 (15-Oct), Q3 (15-Jan), Q4 (15-May).
"""

import io
import json
import logging
import os
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

LEDGER_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "data",
    "tcs_tds_206c_194q_ledger.json",
)


@dataclass
class AssesseeProfile:
    assessee_name: str
    pan: str
    tan: str
    financial_year: str
    assessment_year: str
    preceding_fy_turnover_inr: float
    turnover_exceeds_10cr: bool
    statutory_threshold_inr: float
    regular_rate_pct: float
    higher_non_filer_rate_pct: float


@dataclass
class Counterparty:
    counterparty_id: str
    legal_name: str
    pan: str
    tan: str
    category: str
    nature_of_relationship: str
    preceding_fy_turnover_inr: float
    turnover_exceeds_10cr: bool
    pan_status: str
    section_206ab_206cca_status: str
    aggregate_fy_transaction_value_inr: float
    address: str


@dataclass
class Transaction206C194Q:
    transaction_id: str
    counterparty_id: str
    counterparty_name: str
    transaction_date: str
    transaction_type: str  # "PURCHASE_OF_GOODS" | "SALE_OF_GOODS"
    description: str
    gross_amount_inr: float
    is_rse_exchange_traded: bool
    cumulative_prior_fy_turnover_inr: float
    cumulative_post_transaction_inr: float
    taxable_amount_over_50l_inr: float
    statutory_regime_hierarchy: str
    buyer_turnover_exceeds_10cr: bool
    seller_turnover_exceeds_10cr: bool
    section_194q_applicable: bool
    section_206c1h_applicable: bool
    applicable_rate_pct: float
    tax_deductible_194q_inr: float
    tax_actually_deducted_194q_inr: float
    tax_collected_by_seller_206c1h_inr: float
    status: str
    conflict_details: str
    section_40_a_ia_disallowance_risk_inr: float
    section_206c_7_penal_interest_inr: float
    form_26q_quarter: str
    form_27eq_quarter: str
    action_required: str


@dataclass
class AuditSummary206C194Q:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    assessee_tan: str
    buyer_turnover_exceeds_10cr: bool
    total_transactions_count: int
    total_gross_volume_inr: float
    total_purchases_inr: float
    total_sales_inr: float
    total_taxable_base_over_50l_inr: float
    total_194q_tds_deductible_inr: float
    total_194q_tds_deducted_inr: float
    total_206c1h_tcs_collected_inr: float
    total_section_40_a_ia_disallowance_exposure_inr: float
    double_taxation_conflicts_count: int
    higher_rate_non_filer_count: int
    statutorily_exempt_rse_count: int
    compliance_score_pct: float


class TcsTds206C194QSieve:
    """Automated statutory sieve resolving Section 194Q vs Section 206C(1H) conflicts."""

    def __init__(self, ledger_path: str = LEDGER_PATH):
        self.ledger_path = ledger_path
        self._data: Dict[str, Any] = self._load_data()

    def _load_data(self) -> Dict[str, Any]:
        if os.path.exists(self.ledger_path):
            try:
                with open(self.ledger_path, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception as e:
                logger.error(f"Error loading ledger from {self.ledger_path}: {e}")
        return {
            "assessee_profile": {
                "assessee_name": "Manvendra Pratap Singh / Vaultra Trading LLP",
                "pan": "ABCDE1234F",
                "tan": "DELM12345A",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "preceding_fy_turnover_inr": 185000000.0,
                "turnover_exceeds_10cr": True,
                "statutory_threshold_inr": 5000000.0,
                "regular_rate_pct": 0.1,
                "higher_non_filer_rate_pct": 5.0,
            },
            "counterparties": [],
            "transactions": [],
        }

    def _save_data(self) -> None:
        os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(self._data, f, indent=2)

    def run_audit(self) -> Dict[str, Any]:
        """Perform comprehensive statutory audit of all transactions and counterparties."""
        profile = self._data.get("assessee_profile", {})
        counterparties = {cp["counterparty_id"]: cp for cp in self._data.get("counterparties", [])}
        txns = self._data.get("transactions", [])

        threshold = profile.get("statutory_threshold_inr", 5000000.0)
        assessee_over_10cr = profile.get("turnover_exceeds_10cr", True)

        # Track per-counterparty cumulative transactions
        cp_cumulative: Dict[str, float] = {}

        audited_txns: List[Dict[str, Any]] = []
        total_gross = 0.0
        total_purchases = 0.0
        total_sales = 0.0
        total_taxable_base = 0.0
        total_194q_deductible = 0.0
        total_194q_deducted = 0.0
        total_206c1h_collected = 0.0
        total_40a_ia_exposure = 0.0
        double_taxation_conflicts = 0
        higher_rate_non_filers = 0
        exempt_rse_count = 0

        for txn in txns:
            cp_id = txn.get("counterparty_id", "")
            cp = counterparties.get(cp_id, {})
            gross = float(txn.get("gross_amount_inr", 0.0))
            txn_type = txn.get("transaction_type", "PURCHASE_OF_GOODS")
            is_rse = txn.get("is_rse_exchange_traded", False)

            total_gross += gross
            if txn_type == "PURCHASE_OF_GOODS":
                total_purchases += gross
            else:
                total_sales += gross

            prior_cum = cp_cumulative.get(cp_id, 0.0)
            post_cum = prior_cum + gross
            cp_cumulative[cp_id] = post_cum

            txn["cumulative_prior_fy_turnover_inr"] = prior_cum
            txn["cumulative_post_transaction_inr"] = post_cum

            # Check threshold
            if is_rse:
                exempt_rse_count += 1
                txn["statutory_regime_hierarchy"] = "STATUTORILY_EXEMPT_RSE"
                txn["taxable_amount_over_50l_inr"] = 0.0
                txn["section_194q_applicable"] = False
                txn["section_206c1h_applicable"] = False
                txn["applicable_rate_pct"] = 0.0
                txn["tax_deductible_194q_inr"] = 0.0
                txn["status"] = "STATUTORILY_EXEMPT"
                txn["conflict_details"] = (
                    "Transactions cleared via recognized stock exchanges or clearing corporations "
                    "are statutorily exempt from both Section 194Q and 206C(1H) under CBDT Circular No. 13 of 2021."
                )
                txn["section_40_a_ia_disallowance_risk_inr"] = 0.0
                txn["action_required"] = "EXEMPTION_DOCUMENTED_IN_AUDIT_TRAIL"
                audited_txns.append(txn)
                continue

            # Calculate amount exceeding Rs 50 Lakhs
            if post_cum > threshold:
                if prior_cum >= threshold:
                    taxable_amount = gross
                else:
                    taxable_amount = post_cum - threshold
            else:
                taxable_amount = 0.0

            txn["taxable_amount_over_50l_inr"] = taxable_amount
            total_taxable_base += taxable_amount

            # Non-filer verification
            is_non_filer = (
                cp.get("section_206ab_206cca_status") == "SPECIFIED_PERSON_NON_FILER"
                or cp.get("pan_status") == "INVALID_INOPERATIVE"
            )
            rate_pct = profile.get("higher_non_filer_rate_pct", 5.0) if is_non_filer else profile.get("regular_rate_pct", 0.1)
            txn["applicable_rate_pct"] = rate_pct

            if is_non_filer:
                higher_rate_non_filers += 1

            # Interplay evaluation
            if txn_type == "PURCHASE_OF_GOODS":
                # Assessee is Buyer
                buyer_over_10cr = assessee_over_10cr
                seller_over_10cr = cp.get("turnover_exceeds_10cr", False)
                txn["buyer_turnover_exceeds_10cr"] = buyer_over_10cr
                txn["seller_turnover_exceeds_10cr"] = seller_over_10cr

                if buyer_over_10cr and taxable_amount > 0:
                    # 194Q Primacy
                    txn["statutory_regime_hierarchy"] = "SECTION_194Q_PRIMACY"
                    txn["section_194q_applicable"] = True
                    txn["section_206c1h_applicable"] = False

                    deductible = round(taxable_amount * (rate_pct / 100.0), 2)
                    txn["tax_deductible_194q_inr"] = deductible
                    total_194q_deductible += deductible

                    deducted = float(txn.get("tax_actually_deducted_194q_inr", 0.0))
                    total_194q_deducted += deducted
                    tcs_charged = float(txn.get("tax_collected_by_seller_206c1h_inr", 0.0))

                    if deducted == 0.0:
                        # TDS Omission -> 30% Section 40(a)(ia) disallowance!
                        disallowance = round(0.30 * gross, 2)
                        txn["section_40_a_ia_disallowance_risk_inr"] = disallowance
                        total_40a_ia_exposure += disallowance
                        txn["status"] = "TDS_OMISSION_DISALLOWANCE_EXPOSURE"
                        txn["conflict_details"] = (
                            f"Statutory Failure: Buyer turnover exceeds Rs 10Cr, but 194Q TDS was omitted on "
                            f"transaction exceeding Rs 50L. Under Section 40(a)(ia), 30% of gross invoice "
                            f"(Rs. {disallowance:,.2f}) is disallowed under PGBP."
                        )
                        txn["action_required"] = "IMMEDIATE_DEPOSIT_UNDER_SECTION_201_WITH_INTEREST"
                    elif tcs_charged > 0:
                        # Double taxation conflict!
                        double_taxation_conflicts += 1
                        txn["status"] = "DOUBLE_TAXATION_CONFLICT"
                        txn["conflict_details"] = (
                            f"Double Tax Friction: Buyer deducted Rs. {deducted:,.2f} TDS under Section 194Q, "
                            f"but Seller also unlawfully collected Rs. {tcs_charged:,.2f} TCS under Section 206C(1H). "
                            f"Proviso 2 to 206C(1H) prohibits seller TCS when buyer deducts 194Q TDS."
                        )
                        txn["section_40_a_ia_disallowance_risk_inr"] = 0.0
                        txn["action_required"] = "ISSUE_TCS_REVERSAL_AND_INDEMNITY_NOTICE"
                    else:
                        txn["status"] = "COMPLIANT_ZERO_CONFLICT"
                        txn["conflict_details"] = "Fully compliant under Section 194Q. Zero TCS conflict."
                        txn["section_40_a_ia_disallowance_risk_inr"] = 0.0
                        txn["action_required"] = "FILE_REGULAR_FORM_26Q"
                else:
                    txn["statutory_regime_hierarchy"] = "BELOW_THRESHOLD_OR_EXEMPT"
                    txn["section_194q_applicable"] = False
                    txn["section_206c1h_applicable"] = False
                    txn["status"] = "COMPLIANT_BELOW_THRESHOLD"

            else:
                # Assessee is Seller
                seller_over_10cr = assessee_over_10cr
                buyer_over_10cr = cp.get("turnover_exceeds_10cr", False)
                txn["buyer_turnover_exceeds_10cr"] = buyer_over_10cr
                txn["seller_turnover_exceeds_10cr"] = seller_over_10cr

                if buyer_over_10cr:
                    # Buyer has 194Q obligation; Seller should not collect TCS
                    txn["statutory_regime_hierarchy"] = "BUYER_194Q_PRIMACY"
                    txn["section_194q_applicable"] = False
                    txn["section_206c1h_applicable"] = False
                    txn["status"] = "COMPLIANT_BUYER_DEDUCTING_194Q"
                    txn["conflict_details"] = "Buyer turnover exceeds Rs 10Cr. Buyer is deducting 194Q TDS; Assessee must not collect 206C(1H) TCS."
                    txn["action_required"] = "OBTAIN_BUYER_194Q_DECLARATION"
                elif seller_over_10cr and taxable_amount > 0:
                    # Assessee MUST collect 206C(1H) TCS
                    txn["statutory_regime_hierarchy"] = (
                        "SECTION_206C1H_HIGHER_RATE" if is_non_filer else "SECTION_206C1H_MANDATORY"
                    )
                    txn["section_194q_applicable"] = False
                    txn["section_206c1h_applicable"] = True

                    expected_tcs = round(taxable_amount * (rate_pct / 100.0), 2)
                    actual_tcs = float(txn.get("tax_collected_by_seller_206c1h_inr", 0.0))
                    total_206c1h_collected += actual_tcs

                    if actual_tcs == 0.0:
                        txn["status"] = "TCS_COLLECTION_OMISSION"
                        txn["conflict_details"] = (
                            f"Mandatory TCS Omission: Assessee failed to collect Section 206C(1H) TCS "
                            f"(Rs. {expected_tcs:,.2f}) on receipt exceeding Rs 50L from non-194Q buyer."
                        )
                        txn["section_206c_7_penal_interest_inr"] = round(expected_tcs * 0.01 * 3, 2)  # 3 months default
                        txn["action_required"] = "DEMAND_TCS_REMITTANCE_FROM_BUYER"
                    elif is_non_filer:
                        txn["status"] = "HIGHER_RATE_NON_FILER_APPLIED"
                        txn["conflict_details"] = (
                            f"Higher 5.0% TCS rate collected under Section 206CCA due to buyer non-filer status."
                        )
                        txn["action_required"] = "FILE_FORM_27EQ_BY_DUE_DATE_WITH_HIGHER_RATE_FLAG"
                    else:
                        txn["status"] = "COMPLIANT_ZERO_CONFLICT"
                        txn["conflict_details"] = f"0.1% TCS collected and scheduled for Form 27EQ deposit."
                        txn["action_required"] = "FILE_FORM_27EQ_BY_DUE_DATE"

            audited_txns.append(txn)

        self._data["transactions"] = audited_txns

        # Calculate compliance score
        non_compliant_count = sum(
            1 for t in audited_txns if t.get("status") in ("TDS_OMISSION_DISALLOWANCE_EXPOSURE", "DOUBLE_TAXATION_CONFLICT", "TCS_COLLECTION_OMISSION")
        )
        total_txns_count = len(audited_txns)
        compliance_pct = round(
            max(0.0, 100.0 - (non_compliant_count / max(1, total_txns_count) * 100.0)), 1
        )

        summary = AuditSummary206C194Q(
            financial_year=profile.get("financial_year", "2024-25"),
            assessment_year=profile.get("assessment_year", "2025-26"),
            assessee_name=profile.get("assessee_name", "Assessee"),
            assessee_pan=profile.get("pan", ""),
            assessee_tan=profile.get("tan", ""),
            buyer_turnover_exceeds_10cr=assessee_over_10cr,
            total_transactions_count=total_txns_count,
            total_gross_volume_inr=round(total_gross, 2),
            total_purchases_inr=round(total_purchases, 2),
            total_sales_inr=round(total_sales, 2),
            total_taxable_base_over_50l_inr=round(total_taxable_base, 2),
            total_194q_tds_deductible_inr=round(total_194q_deductible, 2),
            total_194q_tds_deducted_inr=round(total_194q_deducted, 2),
            total_206c1h_tcs_collected_inr=round(total_206c1h_collected, 2),
            total_section_40_a_ia_disallowance_exposure_inr=round(total_40a_ia_exposure, 2),
            double_taxation_conflicts_count=double_taxation_conflicts,
            higher_rate_non_filer_count=higher_rate_non_filers,
            statutorily_exempt_rse_count=exempt_rse_count,
            compliance_score_pct=compliance_pct,
        )

        return {
            "summary": asdict(summary),
            "counterparties": self._data.get("counterparties", []),
            "transactions": audited_txns,
        }

    def generate_form_27eq_schedule(self, quarter: Optional[str] = None) -> Dict[str, Any]:
        """Compile Form 27EQ quarterly TCS return schedules for sales transactions."""
        txns = self._data.get("transactions", [])
        profile = self._data.get("assessee_profile", {})

        schedules: List[Dict[str, Any]] = []
        total_collected = 0.0

        for t in txns:
            if t.get("transaction_type") == "SALE_OF_GOODS" and t.get("section_206c1h_applicable"):
                q = t.get("form_27eq_quarter", "Q3")
                if quarter and quarter != "ALL" and q != quarter:
                    continue

                amt = float(t.get("tax_collected_by_seller_206c1h_inr", 0.0))
                total_collected += amt
                schedules.append({
                    "transaction_id": t.get("transaction_id"),
                    "quarter": q,
                    "collection_code": "206C(1H) - Sale of Goods exceeding Rs. 50L",
                    "party_name": t.get("counterparty_name"),
                    "party_id": t.get("counterparty_id"),
                    "transaction_date": t.get("transaction_date"),
                    "gross_amount": t.get("gross_amount_inr"),
                    "taxable_amount": t.get("taxable_amount_over_50l_inr"),
                    "tcs_rate_pct": t.get("applicable_rate_pct"),
                    "tcs_collected_inr": amt,
                    "challan_status": "PAID_SCHEDULED",
                    "due_date": "15-Jan-2025" if q == "Q3" else ("15-May-2025" if q == "Q4" else "15-Oct-2024"),
                })

        return {
            "assessee_tan": profile.get("tan"),
            "assessee_name": profile.get("assessee_name"),
            "financial_year": profile.get("financial_year"),
            "quarter_filter": quarter or "ALL",
            "total_items": len(schedules),
            "total_tcs_collected_inr": round(total_collected, 2),
            "schedules": schedules,
        }

    def generate_conflict_resolution_notice(self, transaction_id: str) -> Dict[str, Any]:
        """Generate statutory Legal Notice / Requisition to Seller under Section 206C(1H) second proviso."""
        txns = self._data.get("transactions", [])
        counterparties = {cp["counterparty_id"]: cp for cp in self._data.get("counterparties", [])}
        profile = self._data.get("assessee_profile", {})

        target = next((t for t in txns if t.get("transaction_id") == transaction_id), None)
        if not target:
            return {"error": f"Transaction {transaction_id} not found."}

        cp = counterparties.get(target.get("counterparty_id", ""), {})

        notice_text = f"""
LEGAL REQUISITION & REVERSAL NOTICE UNDER SECOND PROVISO TO SECTION 206C(1H)
=============================================================================
DATE: {datetime.now().strftime("%d-%B-%Y")}
REFERENCE: MULTITRADER/TAX/206C1H-REVERSAL/{transaction_id}

TO:
The Chief Financial Officer / Accounts Department,
{cp.get('legal_name', target.get('counterparty_name'))}
PAN: {cp.get('pan', 'N/A')} | TAN: {cp.get('tan', 'N/A')}
Address: {cp.get('address', 'N/A')}

FROM:
{profile.get('assessee_name')}
PAN: {profile.get('pan')} | TAN: {profile.get('tan')}

SUBJECT: DEMAND FOR IMMEDIATE REVERSAL & CREDIT NOTE OF WRONGFULLY BILLED TCS
         UNDER SECTION 206C(1H) OF THE INCOME-TAX ACT, 1961
         INVOICE / TRANSACTION ID: {transaction_id}
         AMOUNT BILLED / CHARGED AS TCS: Rs. {target.get('tax_collected_by_seller_206c1h_inr', 0.0):,.2f}

Dear Sir/Madam,

1. STATUTORY BACKGROUND & SECTION 194Q PRIMACY:
   With reference to the purchase transaction of {target.get('description')} amounting to
   Rs. {target.get('gross_amount_inr', 0.0):,.2f} executed on {target.get('transaction_date')},
   please be formally advised that our entity, {profile.get('assessee_name')}, had a gross
   business turnover of Rs. {profile.get('preceding_fy_turnover_inr', 0.0):,.2f} in the immediately
   preceding Financial Year (FY 2023-24), which comfortably exceeds the statutory threshold
   of Rs. 10 Crores specified under Section 194Q(1) of the Income-tax Act, 1961.

2. SECOND PROVISO TO SECTION 206C(1H) READ WITH CBDT CIRCULAR NO. 13 OF 2021:
   The Second Proviso to Section 206C(1H) unambiguously enacts:
   "Provided further that the provisions of this sub-section shall not apply, if the buyer is
   liable to deduct tax at source under any other provision of this Act on the goods purchased
   by him from the seller and has deducted such amount."

   Furthermore, the Central Board of Direct Taxes (CBDT) in Circular No. 13 of 2021 (Question 4)
   clarified with judicial finality that Section 194Q takes statutory precedence over Section 206C(1H).
   Once the buyer has deducted tax at source under Section 194Q, the seller is statutorily
   PROHIBITED from collecting TCS under Section 206C(1H).

3. PROOF OF TAX DEDUCTED AT SOURCE (TDS):
   - Taxable Value exceeding Rs. 50 Lakhs: Rs. {target.get('taxable_amount_over_50l_inr', 0.0):,.2f}
   - Applicable Section 194Q Rate: {target.get('applicable_rate_pct', 0.1)}%
   - Tax Actually Deducted by Buyer: Rs. {target.get('tax_actually_deducted_194q_inr', 0.0):,.2f}
   - Deposit Form / Challan: ITNS 281 Challan BSR 0210041 (Quarter {target.get('form_26q_quarter', 'Q2')})

4. DEMAND FOR REMEDIATION:
   You have unlawfully billed TCS of Rs. {target.get('tax_collected_by_seller_206c1h_inr', 0.0):,.2f}
   on your invoice. Charging TCS on this transaction results in double taxation and severe regulatory
   friction under Rule 31AA.
   We hereby call upon you to:
   (a) Immediately issue a Financial Credit Note for Rs. {target.get('tax_collected_by_seller_206c1h_inr', 0.0):,.2f}
       refunding/adjusting the TCS wrongly charged;
   (b) Remove this transaction from your Form 27EQ quarterly filing;
   (c) Record our Section 194Q TDS deduction certificate in your permanent accounts.

Yours faithfully,

For {profile.get('assessee_name')}
(Authorized Signatory / Tax Principal)
PAN: {profile.get('pan')} | TAN: {profile.get('tan')}
"""

        return {
            "transaction_id": transaction_id,
            "counterparty_name": cp.get("legal_name", target.get("counterparty_name")),
            "tcs_to_be_reversed_inr": target.get("tax_collected_by_seller_206c1h_inr", 0.0),
            "statutory_ground": "Second Proviso to Section 206C(1H) read with CBDT Circular No. 13 of 2021",
            "notice_text": notice_text.strip(),
        }

    def export_rfc4180_csv(self) -> str:
        """Export the complete 206C(1H) vs 194Q audit ledger in RFC-4180 CSV format."""
        audit_res = self.run_audit()
        txns = audit_res.get("transactions", [])

        output = io.StringIO()
        headers = [
            "Transaction ID",
            "Date",
            "Type",
            "Counterparty ID",
            "Counterparty Name",
            "Description",
            "Gross Amount (INR)",
            "RSE Traded?",
            "Taxable Base >50L (INR)",
            "Statutory Regime",
            "Rate (%)",
            "194Q TDS Deductible (INR)",
            "194Q TDS Deducted (INR)",
            "206C(1H) TCS Collected (INR)",
            "Status",
            "Sec 40(a)(ia) Risk (INR)",
            "Action Required",
        ]
        output.write(",".join(f'"{h}"' for h in headers) + "\r\n")

        for t in txns:
            row = [
                t.get("transaction_id", ""),
                t.get("transaction_date", ""),
                t.get("transaction_type", ""),
                t.get("counterparty_id", ""),
                t.get("counterparty_name", ""),
                t.get("description", "").replace('"', '""'),
                f"{float(t.get('gross_amount_inr', 0.0)):.2f}",
                "YES" if t.get("is_rse_exchange_traded") else "NO",
                f"{float(t.get('taxable_amount_over_50l_inr', 0.0)):.2f}",
                t.get("statutory_regime_hierarchy", ""),
                f"{float(t.get('applicable_rate_pct', 0.0)):.2f}",
                f"{float(t.get('tax_deductible_194q_inr', 0.0)):.2f}",
                f"{float(t.get('tax_actually_deducted_194q_inr', 0.0)):.2f}",
                f"{float(t.get('tax_collected_by_seller_206c1h_inr', 0.0)):.2f}",
                t.get("status", ""),
                f"{float(t.get('section_40_a_ia_disallowance_risk_inr', 0.0)):.2f}",
                t.get("action_required", ""),
            ]
            output.write(",".join(f'"{c}"' for c in row) + "\r\n")

        return output.getvalue()

    def add_transaction(self, txn_data: Dict[str, Any]) -> Dict[str, Any]:
        """Ingest a new purchase or sale transaction into the ledger."""
        txns = self._data.setdefault("transactions", [])
        if not txn_data.get("transaction_id"):
            txn_data["transaction_id"] = f"TXN-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        txns.append(txn_data)
        self._save_data()
        return self.run_audit()

    def update_transaction(self, txn_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update transaction fields and rerun statutory audit."""
        txns = self._data.get("transactions", [])
        for t in txns:
            if t.get("transaction_id") == txn_id:
                t.update(updates)
                break
        self._save_data()
        return self.run_audit()

    def delete_transaction(self, txn_id: str) -> Dict[str, Any]:
        """Remove a transaction from the ledger."""
        self._data["transactions"] = [t for t in self._data.get("transactions", []) if t.get("transaction_id") != txn_id]
        self._save_data()
        return self.run_audit()


tcs_tds_206c_194q_sieve = TcsTds206C194QSieve()
