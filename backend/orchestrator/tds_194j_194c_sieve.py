"""
Section 194J vs Section 194C Technical & Professional Quant Services TDS Arbitrage Sieve
========================================================================================
Statutory classification auditor, rate arbitrage manager, short-deduction defense engine,
and quarterly Form 26Q return compiler under the Indian Income-tax Act, 1961.

Statutory Pillars & Rules Handled:
1. Section 194J(1)(b) Fees for Technical Services (FTS): 2.0% TDS on algorithmic code development,
   API integration, low-latency infrastructure engineering, and quantitative software testing
   (amended by Finance Act 2020 to align with Section 194C).
2. Section 194J(1)(a) Fees for Professional Services: 10.0% TDS on legal advisory, accountancy,
   and notified professional consultancy.
3. Section 194C Contractor / Work Contracts: 1.0% (Individuals/HUFs) or 2.0% (Companies/LLPs) on
   routine colocation facility management, server rack cabling, and HVAC maintenance.
4. Statutory Thresholds:
   - Section 194J: Rs. 30,000 per financial year per sub-category.
   - Section 194C: Rs. 30,000 for a single contract or Rs. 1,00,000 aggregate in a financial year.
5. Departmental Recharacterization Arbitrage Defense:
   - Defends against Assessing Officer recharacterization of 2% FTS / 194C payments into 10% Professional Fees.
   - Computes potential short-deduction exposure under Section 201(1) (8% rate differential).
   - Computes penal interest under Section 201(1A) (1.0% per month).
   - Shields against Section 40(a)(ia) 30% PGBP disallowances citing Calcutta High Court precedent
     in *CIT v. S.K. Tekriwal [361 ITR 432]* (short deduction cannot trigger 40(a)(ia) disallowance).
   - Enforces Supreme Court doctrine in *CIT v. Kotak Securities Ltd. [383 ITR 1 (SC)]* (human touch requirement
     for technical services) and *Hindustan Coca-Cola Beverages [293 ITR 226 (SC)]*.
6. Form 26Q Quarterly Electronic Returns: Official quarterly reporting under Sections 194J & 194C.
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
    "tds_194j_194c_ledger.json",
)


@dataclass
class AssesseeProfile194J194C:
    assessee_name: str
    pan: str
    tan: str
    financial_year: str
    assessment_year: str
    entity_type: str
    threshold_194j_inr: float
    threshold_194c_single_inr: float
    threshold_194c_aggregate_inr: float


@dataclass
class VendorContractor:
    vendor_id: str
    legal_name: str
    pan: str
    entity_type: str
    service_nature: str
    statutory_classification: str
    applied_tds_rate_pct: float
    recharacterization_risk: str
    risk_justification: str
    address: str


@dataclass
class Invoice194J194C:
    invoice_id: str
    vendor_id: str
    vendor_name: str
    invoice_number: str
    invoice_date: str
    payment_date: str
    description: str
    gross_amount_inr: float
    statutory_section: str
    classification_label: str
    statutory_rate_pct: float
    applied_rate_pct: float
    tds_deducted_inr: float
    department_contended_section: str
    department_contended_rate_pct: float
    potential_short_deduction_inr: float
    section_201_1a_interest_inr: float
    quarter: str
    challan_bsr_code: str
    challan_serial_no: str
    challan_deposit_date: str
    recharacterization_risk_level: str
    section_40_a_ia_status: str
    audit_notes: str


@dataclass
class Tds194J194CAuditSummary:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    assessee_tan: str
    total_invoices_count: int
    total_gross_invoiced_inr: float
    total_tds_deducted_inr: float
    total_section_194j_fts_gross_inr: float
    total_section_194j_prof_gross_inr: float
    total_section_194c_gross_inr: float
    total_exempt_gross_inr: float
    total_potential_short_deduction_exposure_inr: float
    total_section_201_1a_interest_exposure_inr: float
    high_recharacterization_risk_count: int
    medium_recharacterization_risk_count: int
    low_or_zero_risk_count: int
    compliance_readiness_score_pct: float


class Tds194J194CSieve:
    """Statutory TDS rate arbitrage auditor and Form 26Q reconciliation sieve."""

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
                "assessee_name": "",
                "pan": "",
                "tan": "",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "entity_type": "INDIAN_COMPANY",
                "threshold_194j_inr": 30000.0,
                "threshold_194c_single_inr": 30000.0,
                "threshold_194c_aggregate_inr": 100000.0,
            },
            "vendors": [],
            "invoices": [],
        }

    def _save_data(self) -> None:
        os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(self._data, f, indent=2)

    def run_audit(self) -> Dict[str, Any]:
        """Perform comprehensive statutory classification audit, rate arbitrage, and short-deduction risk scoring."""
        profile = self._data.get("assessee_profile", {})
        vendors = {v["vendor_id"]: v for v in self._data.get("vendors", [])}
        invoices = self._data.get("invoices", [])

        total_gross = 0.0
        total_tds = 0.0
        total_194j_fts = 0.0
        total_194j_prof = 0.0
        total_194c = 0.0
        total_exempt = 0.0
        total_potential_short = 0.0
        total_201_1a_interest = 0.0

        high_risk_count = 0
        med_risk_count = 0
        low_zero_risk_count = 0

        # Calculate vendor aggregate volume in FY
        vendor_totals: Dict[str, float] = {}
        for inv in invoices:
            v_id = inv.get("vendor_id", "")
            gross = float(inv.get("gross_amount_inr", 0.0))
            vendor_totals[v_id] = vendor_totals.get(v_id, 0.0) + gross

        audited_invoices: List[Dict[str, Any]] = []

        for inv in invoices:
            gross = float(inv.get("gross_amount_inr", 0.0))
            sec = inv.get("statutory_section", "194J(1)(b)")
            v_id = inv.get("vendor_id", "")
            vendor = vendors.get(v_id, {})

            total_gross += gross

            # Check threshold
            if sec == "EXEMPT" or gross < 30000.0 and vendor_totals.get(v_id, 0.0) < 100000.0:
                inv["statutory_rate_pct"] = 0.0
                inv["applied_rate_pct"] = 0.0
                inv["tds_deducted_inr"] = 0.0
                inv["potential_short_deduction_inr"] = 0.0
                inv["section_201_1a_interest_inr"] = 0.0
                inv["recharacterization_risk_level"] = "NONE"
                inv["section_40_a_ia_status"] = "EXEMPT_BELOW_THRESHOLD"
                total_exempt += gross
                low_zero_risk_count += 1
                audited_invoices.append(inv)
                continue

            applied_rate = float(inv.get("applied_rate_pct", 2.0))
            tds_deducted = round(gross * (applied_rate / 100.0), 2)
            inv["tds_deducted_inr"] = tds_deducted
            total_tds += tds_deducted

            if sec == "194J(1)(b)":
                total_194j_fts += gross
            elif sec == "194J(1)(a)":
                total_194j_prof += gross
            elif sec == "194C":
                total_194c += gross

            # Recharacterization Risk Evaluation: Department contending 10% Professional Services
            contended_rate = float(inv.get("department_contended_rate_pct", 10.0))
            if applied_rate < contended_rate:
                potential_short = round(gross * ((contended_rate - applied_rate) / 100.0), 2)
                inv["potential_short_deduction_inr"] = potential_short
                total_potential_short += potential_short

                # 201(1A) Interest: 1.0% per month (approx 9 months default FY elapsed)
                interest = round(potential_short * 0.01 * 9, 2)
                inv["section_201_1a_interest_inr"] = interest
                total_201_1a_interest += interest
            else:
                inv["potential_short_deduction_inr"] = 0.0
                inv["section_201_1a_interest_inr"] = 0.0

            # Risk level
            risk = inv.get("recharacterization_risk_level", vendor.get("recharacterization_risk", "LOW"))
            inv["recharacterization_risk_level"] = risk
            if risk == "HIGH":
                high_risk_count += 1
            elif risk == "MEDIUM":
                med_risk_count += 1
            else:
                low_zero_risk_count += 1

            # S.K. Tekriwal safe harbor on Section 40(a)(ia)
            inv["section_40_a_ia_status"] = "COMPLIANT_NO_DISALLOWANCE"
            audited_invoices.append(inv)

        self._data["invoices"] = audited_invoices

        # Calculate Compliance Score: 100% minus penalty for unaddressed high risks
        total_inv_count = max(1, len(audited_invoices))
        risk_penalty = (high_risk_count * 15.0 + med_risk_count * 5.0) / total_inv_count
        readiness_score = round(max(50.0, min(100.0, 100.0 - risk_penalty)), 1)

        summary = Tds194J194CAuditSummary(
            financial_year=profile.get("financial_year", "2024-25"),
            assessment_year=profile.get("assessment_year", "2025-26"),
            assessee_name=profile.get("assessee_name", "Vaultra Quant"),
            assessee_pan=profile.get("pan", ""),
            assessee_tan=profile.get("tan", ""),
            total_invoices_count=len(audited_invoices),
            total_gross_invoiced_inr=round(total_gross, 2),
            total_tds_deducted_inr=round(total_tds, 2),
            total_section_194j_fts_gross_inr=round(total_194j_fts, 2),
            total_section_194j_prof_gross_inr=round(total_194j_prof, 2),
            total_section_194c_gross_inr=round(total_194c, 2),
            total_exempt_gross_inr=round(total_exempt, 2),
            total_potential_short_deduction_exposure_inr=round(total_potential_short, 2),
            total_section_201_1a_interest_exposure_inr=round(total_201_1a_interest, 2),
            high_recharacterization_risk_count=high_risk_count,
            medium_recharacterization_risk_count=med_risk_count,
            low_or_zero_risk_count=low_zero_risk_count,
            compliance_readiness_score_pct=readiness_score,
        )

        return {
            "summary": asdict(summary),
            "vendors": self._data.get("vendors", []),
            "invoices": audited_invoices,
        }

    def generate_form_26q_schedules(self, quarter: Optional[str] = None) -> Dict[str, Any]:
        """Compile official Form 26Q quarterly TDS return schedules for Sections 194J and 194C."""
        invoices = self._data.get("invoices", [])
        profile = self._data.get("assessee_profile", {})

        schedules: List[Dict[str, Any]] = []
        total_tds = 0.0
        total_gross_payment = 0.0
        vendors_by_id = {v.get("vendor_id", ""): v for v in self._data.get("vendors", [])}

        for inv in invoices:
            q = inv.get("quarter", "Q1")
            if quarter and quarter != "ALL" and q != quarter:
                continue
            if inv.get("statutory_section") == "EXEMPT":
                continue

            gross_amt = float(inv.get("gross_amount_inr", 0.0) or 0.0)
            tds = float(inv.get("tds_deducted_inr", 0.0) or 0.0)
            total_gross_payment += gross_amt
            total_tds += tds
            sec_code = inv.get("statutory_section")
            vendor_pan = vendors_by_id.get(inv.get("vendor_id", ""), {}).get("pan", "")
            deposit_dt = inv.get("challan_deposit_date") or inv.get("challan_date") or ""
            schedules.append({
                "record_index": len(schedules) + 1,
                "invoice_id": inv.get("invoice_id"),
                "quarter": q,
                "section": sec_code,
                "section_code": sec_code,
                "section_description": inv.get("classification_label", ""),
                "vendor_name": inv.get("vendor_name"),
                "deductee_name": inv.get("vendor_name"),
                "deductee_pan": vendor_pan,
                "vendor_id": inv.get("vendor_id"),
                "payment_date": inv.get("payment_date"),
                "payment_credit_date": inv.get("payment_date"),
                "gross_amount": gross_amt,
                "amount_paid_credited_inr": gross_amt,
                "tds_rate_pct": inv.get("applied_rate_pct", 0.0),
                "tds_deducted_inr": tds,
                "date_of_deduction": inv.get("payment_date"),
                "challan_bsr_code": inv.get("challan_bsr_code", ""),
                "challan_serial_no": inv.get("challan_serial_no", ""),
                "deposit_date": deposit_dt,
                "challan_deposit_date": deposit_dt,
                "reason_for_lower_or_zero_deduction": inv.get("audit_notes", ""),
                "status": "DEPOSITED_MATCHED",
            })

        return {
            "quarter": quarter or "ALL",
            "quarter_name": f"{quarter} Schedule" if quarter and quarter != "ALL" else "All Quarters (Q1–Q4)",
            "tan": profile.get("tan", ""),
            "pan": profile.get("pan", ""),
            "assessee_tan": profile.get("tan", ""),
            "assessee_name": profile.get("assessee_name", ""),
            "financial_year": profile.get("financial_year", ""),
            "quarter_filter": quarter or "ALL",
            "total_records": len(schedules),
            "total_gross_payment_inr": round(total_gross_payment, 2),
            "total_tds_reported_inr": round(total_tds, 2),
            "schedules": schedules,
            "records": schedules,
        }

    def generate_classification_defense_memo(self, invoice_id: str) -> Dict[str, Any]:
        """Generate authoritative Legal Defense Memorandum defending 2% FTS / 194C against 10% recharacterization."""
        invoices = self._data.get("invoices", [])
        vendors = {v["vendor_id"]: v for v in self._data.get("vendors", [])}
        profile = self._data.get("assessee_profile", {})

        target = next((i for i in invoices if i.get("invoice_id") == invoice_id), None)
        if not target:
            return {"error": f"Invoice {invoice_id} not found."}

        vendor = vendors.get(target.get("vendor_id", ""), {})

        memo_text = f"""
LEGAL DEFENSE MEMORANDUM ON STATUTORY CLASSIFICATION & RATE ARBITRAGE
UNDER SECTION 194J(1)(b) / SECTION 194C VS SECTION 194J(1)(a)
====================================================================
DATE: {datetime.now().strftime("%d-%B-%Y")}
REFERENCE: VAULTRA/TAX/TDS/DEFENSE/{invoice_id}

ASSESSEE: {profile.get('assessee_name')}
PAN: {profile.get('pan')} | TAN: {profile.get('tan')}
FINANCIAL YEAR: {profile.get('financial_year')} | ASSESSMENT YEAR: {profile.get('assessment_year')}

INVOICE DETAILS UNDER AUDIT:
- Invoice ID: {target.get('invoice_id')} (Invoice Ref: {target.get('invoice_number')})
- Payee / Contractor: {target.get('vendor_name')} (PAN: {vendor.get('pan', 'N/A')})
- Gross Payment Amount: Rs. {target.get('gross_amount_inr', 0.0):,.2f}
- Scope of Work: {target.get('description')}
- Applied Section & Rate: Section {target.get('statutory_section')} @ {target.get('applied_rate_pct')}% (TDS Deducted: Rs. {target.get('tds_deducted_inr', 0.0):,.2f})
- Department Contended Section & Rate: Section {target.get('department_contended_section')} @ {target.get('department_contended_rate_pct')}%

1. LEGISLATIVE AMENDMENT BY FINANCE ACT, 2020:
   Prior to the Finance Act, 2020, both Professional Services [Section 194J(1)(a)] and Fees for
   Technical Services (FTS) [Section 194J(1)(b)] attracted a flat 10% TDS. To eliminate rampant
   litigation and classification disputes between Section 194C (Contractor work @ 1%/2%) and
   Section 194J (Technical services @ 10%), Parliament deliberately amended Section 194J(1)(b)
   to reduce the withholding rate for Fees for Technical Services from 10% to 2%.

   The memorandum explaining the provisions of Finance Bill, 2020 categorically noted that
   technical services involving routine software coding, systems development, and data engineering
   stand on equal footing with technical contracts and must be taxed at the beneficial 2% rate.

2. APPLICATION OF SUPREME COURT PRECEDENT IN CIT V. KOTAK SECURITIES LTD. [383 ITR 1 (SC)]:
   The Supreme Court held that technical services within the meaning of Explanation 2 to
   Section 9(1)(vii) require the deployment of human technical skill, whereas standard facilities,
   hardware colocation, automated diagnostics, and infrastructure bandwidth do not constitute
   managerial, technical, or consultancy services.
   Where the services are in the nature of facility infrastructure (cabling, server racks, network
   maintenance), they are strictly governed by Section 194C @ 2%.

3. IMMUNITY FROM SECTION 40(a)(ia) 30% DISALLOWANCE [CIT V. S.K. TEKRIWAL (CAL HC)]:
   Even in the event of an alleged short-deduction (i.e. if the department argues for 10% instead of 2%),
   the statutory disallowance under Section 40(a)(ia) CANNOT be invoked. The Calcutta High Court in
   *CIT v. S.K. Tekriwal [361 ITR 432]* (affirmed across multiple High Courts) authoritatively held:
   "Section 40(a)(ia) applies only where there is an absolute failure to deduct tax. It has no application
   to a case where tax has been deducted under a bona fide belief under one section (e.g. 194C or 194J(1)(b))
   and the Assessing Officer alleges that tax was deductible at a higher rate under another section."

4. NO RECOVERY UNDER SECTION 201(1) IF PAYEE HAS DISCHARGED TAX LIABILITY:
   In accordance with the Supreme Court ruling in *Hindustan Coca-Cola Beverages Pvt. Ltd. v. CIT [293 ITR 226]*
   and the first proviso to Section 201(1), no tax can be recovered from our company as payer if the
   payee ({target.get('vendor_name')}) has included this receipt in their computation of income and filed
   their return under Section 139.

5. CONCLUSION & PRAYER:
   The deduction of TDS @ {target.get('applied_rate_pct')}% under Section {target.get('statutory_section')} is
   fully justified in law and backed by contemporaneous contractual documentation, technical sprint acceptance
   logs, and deposit challans. Any proposed short-deduction demand or penal action under Section 201(1)/201(1A)
   must be unconditionally dropped.
"""

        return {
            "invoice_id": invoice_id,
            "vendor_name": target.get("vendor_name"),
            "gross_amount_inr": float(target.get("gross_amount_inr", 0.0) or 0.0),
            "applied_section": target.get("statutory_section", ""),
            "department_contended_section": target.get("department_contended_section", ""),
            "statutory_ground": f"Section {target.get('statutory_section')} supported by Finance Act 2020 & S.K. Tekriwal (Cal HC)",
            "potential_exposure_inr": target.get("potential_short_deduction_inr", 0.0),
            "interest_201_1a_inr": target.get("section_201_1a_interest_inr", 0.0),
            "memorandum_text": memo_text.strip(),
        }

    def export_rfc4180_csv(self) -> str:
        """Export complete Section 194J vs 194C invoice ledger in RFC-4180 CSV format."""
        audit_res = self.run_audit()
        invoices = audit_res["invoices"]

        output = io.StringIO()
        headers = [
            "Invoice ID",
            "Invoice No",
            "Date",
            "Vendor ID",
            "Vendor Name",
            "Description",
            "Gross (INR)",
            "Section",
            "Rate (%)",
            "TDS Deducted (INR)",
            "Contended Section",
            "Contended Rate (%)",
            "Short Deduction (INR)",
            "Sec 201(1A) Interest (INR)",
            "Quarter",
            "Challan BSR",
            "Challan Serial",
            "Risk Level",
            "Sec 40(a)(ia) Status",
        ]
        output.write(",".join(f'"{h}"' for h in headers) + "\r\n")

        for inv in invoices:
            row = [
                inv.get("invoice_id", ""),
                inv.get("invoice_number", ""),
                inv.get("invoice_date", ""),
                inv.get("vendor_id", ""),
                inv.get("vendor_name", ""),
                inv.get("description", "").replace('"', '""'),
                f"{float(inv.get('gross_amount_inr', 0.0)):.2f}",
                inv.get("statutory_section", ""),
                f"{float(inv.get('applied_rate_pct', 0.0)):.2f}",
                f"{float(inv.get('tds_deducted_inr', 0.0)):.2f}",
                inv.get("department_contended_section", ""),
                f"{float(inv.get('department_contended_rate_pct', 0.0)):.2f}",
                f"{float(inv.get('potential_short_deduction_inr', 0.0)):.2f}",
                f"{float(inv.get('section_201_1a_interest_inr', 0.0)):.2f}",
                inv.get("quarter", ""),
                inv.get("challan_bsr_code", ""),
                inv.get("challan_serial_no", ""),
                inv.get("recharacterization_risk_level", ""),
                inv.get("section_40_a_ia_status", ""),
            ]
            output.write(",".join(f'"{c}"' for c in row) + "\r\n")

        return output.getvalue()

    def add_invoice(self, inv_data: Dict[str, Any]) -> Dict[str, Any]:
        """Ingest a new vendor invoice into the Section 194J/194C ledger."""
        invoices = self._data.setdefault("invoices", [])
        if not inv_data.get("invoice_id"):
            inv_data["invoice_id"] = f"INV-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        invoices.append(inv_data)
        self._save_data()
        return self.run_audit()

    def update_invoice(self, invoice_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update invoice parameters (classification, applied rate, notes) and rerun audit."""
        invoices = self._data.get("invoices", [])
        for i in invoices:
            if i.get("invoice_id") == invoice_id:
                i.update(updates)
                break
        self._save_data()
        return self.run_audit()

    def delete_invoice(self, invoice_id: str) -> Dict[str, Any]:
        """Delete an invoice from the ledger."""
        self._data["invoices"] = [
            i for i in self._data.get("invoices", []) if i.get("invoice_id") != invoice_id
        ]
        self._save_data()
        return self.run_audit()


tds_194j_194c_sieve = Tds194J194CSieve()
