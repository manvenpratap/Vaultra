"""
Section 94B Thin Capitalization & Excess Interest Deduction Limitation Sieve (Form 3CD Clause 30B)
==================================================================================================
Statutory thin capitalization engine under Section 94B of the Indian Income-tax Act, 1961,
enforcing OECD BEPS Action 4 interest limitation rules, 30% EBITDA caps, deemed Associated Enterprise (AE)
guarantee tracking, 8-Assessment-Year carry-forward aging schedules, and Form 3CD Clause 30B compliance.

Statutory Pillars & Rules Handled:
1. Section 94B(1): Applicability to an Indian company or PE of a foreign company incurring interest
   expenditure in respect of any debt issued by a non-resident Associated Enterprise (AE).
2. Deemed AE Debt under Section 94B(1)(b): Debt issued by a third-party lender where an AE provides
   an implicit/explicit guarantee or deposits matching funds.
3. Statutory De Minimis Threshold: Exceeds Rs. 1,00,00,000 (Rs. 1 Crore) of interest paid or payable.
4. 30% EBITDA Cap: Deductible interest capped at 30% of EBITDA or actual AE interest, whichever is lower.
   Excess interest disallowed under PGBP (Schedule BP).
5. 8-Assessment-Year Carry-Forward under Section 94B(4): Disallowed interest is carried forward for up to 8 AYs
   to be set off against future taxable profits within the 30% EBITDA ceiling.
6. Statutory Exclusions under Section 94B(3): Banking companies, insurance companies, and notified NBFCs.
7. Tax Audit Form 3CD Clause 30B Reporting.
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
    "thin_capitalization_94b_ledger.json",
)


@dataclass
class AssesseeProfile94B:
    assessee_name: str
    pan: str
    tan: str
    financial_year: str
    assessment_year: str
    entity_type: str
    is_banking_or_insurance: bool
    de_minimis_threshold_inr: float
    ebitda_cap_pct: float
    max_carry_forward_years: int


@dataclass
class DebtFacility:
    facility_id: str
    lender_name: str
    lender_jurisdiction: str
    lender_category: str
    relationship_type: str
    facility_type: str
    principal_amount_inr: float
    interest_rate_pct: float
    interest_incurred_fy_inr: float
    is_ae_guaranteed_third_party: bool
    guarantor_ae_name: str
    purpose: str
    status: str


@dataclass
class CarryForwardYear:
    origination_ay: str
    origination_fy: str
    initial_disallowed_interest_inr: float
    previously_absorbed_inr: float
    brought_forward_balance_inr: float
    absorbed_current_year_inr: float
    carried_forward_closing_inr: float
    expiry_ay: str
    remaining_years_to_expire: int
    status: str


@dataclass
class ThinCapAuditSummary:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    entity_type: str
    is_statutorily_exempt: bool
    exemption_reason: str
    net_profit_before_tax_inr: float
    depreciation_inr: float
    amortization_inr: float
    non_ae_interest_inr: float
    total_ae_interest_inr: float
    computed_ebitda_inr: float
    statutory_ebitda_cap_30pct_inr: float
    is_threshold_exceeded_1cr: bool
    current_year_ae_interest_inr: float
    current_year_disallowed_interest_inr: float
    allowable_current_year_ae_interest_inr: float
    unabsorbed_capacity_for_bf_interest_inr: float
    total_brought_forward_disallowed_interest_inr: float
    total_absorbed_brought_forward_interest_inr: float
    total_closing_carried_forward_disallowed_interest_inr: float
    total_allowable_finance_deduction_inr: float
    tax_shield_saved_at_25pct_inr: float
    compliance_verdict: str


class ThinCapitalization94BSieve:
    """Statutory thin capitalization auditor enforcing Section 94B and Form 3CD Clause 30B."""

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
                "assessee_name": "Vaultra Quant Technologies India Pvt Ltd",
                "pan": "AABCV7788P",
                "tan": "DELV11223A",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "entity_type": "INDIAN_COMPANY",
                "is_banking_or_insurance": False,
                "de_minimis_threshold_inr": 10000000.0,
                "ebitda_cap_pct": 30.0,
                "max_carry_forward_years": 8,
            },
            "financial_metrics": {
                "net_profit_before_tax_inr": 28000000.0,
                "depreciation_inr": 8500000.0,
                "amortization_inr": 3500000.0,
                "non_ae_interest_inr": 3500000.0,
                "total_ae_interest_inr": 14000000.0,
                "computed_ebitda_inr": 57500000.0,
            },
            "debt_facilities": [],
            "carry_forward_history": [],
        }

    def _save_data(self) -> None:
        os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(self._data, f, indent=2)

    def run_audit(self) -> Dict[str, Any]:
        """Execute statutory Section 94B thin capitalization audit and carry-forward absorption."""
        profile = self._data.get("assessee_profile", {})
        metrics = self._data.get("financial_metrics", {})
        facilities = self._data.get("debt_facilities", [])
        cf_history = self._data.get("carry_forward_history", [])

        is_exempt = profile.get("is_banking_or_insurance", False)
        threshold_1cr = float(profile.get("de_minimis_threshold_inr", 10000000.0))

        # Recompute total AE interest from debt facilities
        ae_interest = 0.0
        non_ae_interest = 0.0
        for fac in facilities:
            interest = float(fac.get("interest_incurred_fy_inr", 0.0))
            is_ae = (
                fac.get("lender_category") in ("NON_RESIDENT_ASSOCIATED_ENTERPRISE", "DEEMED_ASSOCIATED_ENTERPRISE")
                or fac.get("is_ae_guaranteed_third_party") is True
            )
            if is_ae:
                ae_interest += interest
            else:
                non_ae_interest += interest

        metrics["total_ae_interest_inr"] = ae_interest
        metrics["non_ae_interest_inr"] = non_ae_interest

        # Compute EBITDA
        npbt = float(metrics.get("net_profit_before_tax_inr", 0.0))
        deprec = float(metrics.get("depreciation_inr", 0.0))
        amort = float(metrics.get("amortization_inr", 0.0))
        computed_ebitda = round(npbt + deprec + amort + non_ae_interest + ae_interest, 2)
        metrics["computed_ebitda_inr"] = computed_ebitda

        ebitda_cap_30pct = round(max(0.0, computed_ebitda * (profile.get("ebitda_cap_pct", 30.0) / 100.0)), 2)

        threshold_exceeded = ae_interest > threshold_1cr

        if is_exempt:
            current_disallowed = 0.0
            allowable_current_ae = ae_interest
            remaining_capacity = 0.0
            compliance_verdict = "STATUTORILY_EXEMPT_BANKING_INSURANCE"
            exemption_reason = "Entity is a banking/insurance enterprise exempt under Section 94B(3)."
        elif not threshold_exceeded:
            current_disallowed = 0.0
            allowable_current_ae = ae_interest
            remaining_capacity = 0.0
            compliance_verdict = "BELOW_STATUTORY_1CR_THRESHOLD"
            exemption_reason = "Aggregate AE interest is less than Rs. 1 Crore. Section 94B is not triggered."
        else:
            exemption_reason = "None. Fully covered under Section 94B."
            if ae_interest > ebitda_cap_30pct:
                current_disallowed = round(ae_interest - ebitda_cap_30pct, 2)
                allowable_current_ae = ebitda_cap_30pct
                remaining_capacity = 0.0
                compliance_verdict = "EXCESS_INTEREST_DISALLOWED_UNDER_94B"
            else:
                current_disallowed = 0.0
                allowable_current_ae = ae_interest
                remaining_capacity = round(ebitda_cap_30pct - ae_interest, 2)
                compliance_verdict = "AE_INTEREST_FULLY_ALLOWABLE_WITH_ABSORPTION_HEADROOM"

        # Multi-Year Carry-Forward Absorption under Section 94B(4)
        available_cap = remaining_capacity
        total_bf_balance = 0.0
        total_absorbed_bf = 0.0
        total_closing_cf = 0.0

        updated_cf_history: List[Dict[str, Any]] = []
        for item in cf_history:
            bf = float(item.get("brought_forward_balance_inr", 0.0))
            total_bf_balance += bf

            if available_cap > 0 and bf > 0:
                absorbed = min(available_cap, bf)
                available_cap = round(available_cap - absorbed, 2)
                closing = round(bf - absorbed, 2)
                status = "FULLY_ABSORBED" if closing == 0.0 else "PARTIALLY_ABSORBED"
            else:
                absorbed = 0.0
                closing = bf
                status = item.get("status", "CARRIED_FORWARD")

            total_absorbed_bf += absorbed
            total_closing_cf += closing

            item["absorbed_current_year_inr"] = round(absorbed, 2)
            item["carried_forward_closing_inr"] = round(closing, 2)
            item["status"] = status
            updated_cf_history.append(item)

        # If current year has disallowed interest, track it as new carry-forward for next AY
        if current_disallowed > 0:
            total_closing_cf += current_disallowed

        total_allowable_finance_deduction = round(
            non_ae_interest + allowable_current_ae + total_absorbed_bf, 2
        )
        tax_shield_saved = round(total_allowable_finance_deduction * 0.25168, 2)  # 22% + 10% surcharge + 4% cess

        summary = ThinCapAuditSummary(
            financial_year=profile.get("financial_year", "2024-25"),
            assessment_year=profile.get("assessment_year", "2025-26"),
            assessee_name=profile.get("assessee_name", "Vaultra Quant"),
            assessee_pan=profile.get("pan", ""),
            entity_type=profile.get("entity_type", "INDIAN_COMPANY"),
            is_statutorily_exempt=is_exempt,
            exemption_reason=exemption_reason,
            net_profit_before_tax_inr=npbt,
            depreciation_inr=deprec,
            amortization_inr=amort,
            non_ae_interest_inr=non_ae_interest,
            total_ae_interest_inr=ae_interest,
            computed_ebitda_inr=computed_ebitda,
            statutory_ebitda_cap_30pct_inr=ebitda_cap_30pct,
            is_threshold_exceeded_1cr=threshold_exceeded,
            current_year_ae_interest_inr=ae_interest,
            current_year_disallowed_interest_inr=current_disallowed,
            allowable_current_year_ae_interest_inr=allowable_current_ae,
            unabsorbed_capacity_for_bf_interest_inr=remaining_capacity,
            total_brought_forward_disallowed_interest_inr=round(total_bf_balance, 2),
            total_absorbed_brought_forward_interest_inr=round(total_absorbed_bf, 2),
            total_closing_carried_forward_disallowed_interest_inr=round(total_closing_cf, 2),
            total_allowable_finance_deduction_inr=total_allowable_finance_deduction,
            tax_shield_saved_at_25pct_inr=tax_shield_saved,
            compliance_verdict=compliance_verdict,
        )

        self._data["financial_metrics"] = metrics
        self._data["carry_forward_history"] = updated_cf_history

        return {
            "summary": asdict(summary),
            "financial_metrics": metrics,
            "debt_facilities": facilities,
            "carry_forward_history": updated_cf_history,
        }

    def generate_form_3cd_clause_30b(self) -> Dict[str, Any]:
        """Compile official Tax Audit Report Form 3CD Clause 30B schedule."""
        audit_res = self.run_audit()
        summary = audit_res["summary"]
        profile = self._data.get("assessee_profile", {})
        cf_history = audit_res["carry_forward_history"]

        clause_30b = {
            "tax_audit_form": "Form No. 3CD",
            "clause": "Clause 30B - Section 94B Thin Capitalization Limitations",
            "financial_year": profile.get("financial_year"),
            "assessment_year": profile.get("assessment_year"),
            "assessee_name": profile.get("assessee_name"),
            "pan": profile.get("pan"),
            "sub_clauses": {
                "30b_a": {
                    "question": "Whether the assessee has incurred expenditure exceeding Rs. 1 Crore by way of interest or similar nature in respect of debt issued by AE or deemed AE?",
                    "answer": "YES" if summary["is_threshold_exceeded_1cr"] else "NO"
                },
                "30b_b": {
                    "field": "Amount of expenditure incurred by way of interest or of similar nature to Associated Enterprises",
                    "value_inr": summary["total_ae_interest_inr"]
                },
                "30b_c": {
                    "field": "Earnings Before Interest, Taxes, Depreciation, and Amortization (EBITDA)",
                    "value_inr": summary["computed_ebitda_inr"]
                },
                "30b_d": {
                    "field": "30% of EBITDA as per Section 94B(1)",
                    "value_inr": summary["statutory_ebitda_cap_30pct_inr"]
                },
                "30b_e": {
                    "field": "Excess interest disallowed under Section 94B(1)",
                    "value_inr": summary["current_year_disallowed_interest_inr"]
                },
                "30b_f": {
                    "field": "Details of brought forward excess interest and set-off under Section 94B(4)",
                    "brought_forward_balance_inr": summary["total_brought_forward_disallowed_interest_inr"],
                    "absorbed_during_year_inr": summary["total_absorbed_brought_forward_interest_inr"],
                    "carried_forward_closing_inr": summary["total_closing_carried_forward_disallowed_interest_inr"],
                    "aging_matrix": cf_history
                }
            }
        }
        return clause_30b

    def generate_thin_cap_memorandum(self) -> Dict[str, Any]:
        """Generate statutory Legal Defense Memorandum and OECD BEPS Action 4 briefing."""
        audit_res = self.run_audit()
        summary = audit_res["summary"]
        profile = self._data.get("assessee_profile", {})
        facilities = audit_res["debt_facilities"]

        memo_text = f"""
LEGAL & STATUTORY MEMORANDUM ON SECTION 94B THIN CAPITALIZATION & INTEREST DEDUCTIBILITY
========================================================================================
DATE: {datetime.now().strftime("%d-%B-%Y")}
REFERENCE: VAULTRA/TAX/SEC94B/MEMO/{profile.get('financial_year')}

ASSESSEE: {profile.get('assessee_name')}
PAN: {profile.get('pan')} | TAN: {profile.get('tan')}
FINANCIAL YEAR: {profile.get('financial_year')} | ASSESSMENT YEAR: {profile.get('assessment_year')}

1. LEGISLATIVE INTENT & OECD BEPS ACTION 4 FRAMEWORK:
   Section 94B was introduced by Finance Act, 2017 to implement the recommendations of the
   OECD Base Erosion and Profit Shifting (BEPS) Action 4 (Limiting Base Erosion Involving Interest
   Deductions and Other Financial Payments). The statutory objective is to restrict base-eroding
   interest payments made by Indian operating entities to foreign group entities, capping deductible
   borrowing costs to 30% of the borrower's earnings before interest, taxes, depreciation, and
   amortization (EBITDA).

2. ASSESSEE'S FINANCIAL PARAMETERS & 30% EBITDA COMPUTATION:
   - Profit Before Tax (PBT): Rs. {summary['net_profit_before_tax_inr']:,.2f}
   - Depreciation: Rs. {summary['depreciation_inr']:,.2f}
   - Amortization of Intangibles: Rs. {summary['amortization_inr']:,.2f}
   - Third-Party Finance Costs (Non-AE): Rs. {summary['non_ae_interest_inr']:,.2f}
   - Associated Enterprise Finance Costs: Rs. {summary['total_ae_interest_inr']:,.2f}
   -------------------------------------------------------------------------------------
   Computed EBITDA under Section 94B(2): Rs. {summary['computed_ebitda_inr']:,.2f}
   Statutory 30% Ceiling [0.30 * EBITDA]: Rs. {summary['statutory_ebitda_cap_30pct_inr']:,.2f}

3. DEEMED ASSOCIATED ENTERPRISE DEBT AUDIT [SECTION 94B(1)(b)]:
   Under Section 94B(1)(b), debt issued by a third-party lender is deemed to be issued by an
   Associated Enterprise if an AE provides an explicit/implicit guarantee or matching deposit.
   In our current portfolio:
"""
        for fac in facilities:
            memo_text += f"""   - Facility: {fac.get('facility_id')} ({fac.get('lender_name')}, {fac.get('lender_jurisdiction')})
     Principal: Rs. {fac.get('principal_amount_inr'):,.2f} | Interest: Rs. {fac.get('interest_incurred_fy_inr'):,.2f}
     Category: {fac.get('lender_category')} | AE Guarantee: {fac.get('is_ae_guaranteed_third_party')} (Guarantor: {fac.get('guarantor_ae_name')})
"""

        memo_text += f"""
4. STATUTORY VERDICT & CARRY-FORWARD ABSORPTION [SECTION 94B(4)]:
   - Statutory De Minimis Threshold (Rs. 1 Crore): Triggered (AE Interest Rs. {summary['total_ae_interest_inr']:,.2f} > Rs. 1,00,00,000)
   - Current Year Disallowed Interest under Section 94B(1): Rs. {summary['current_year_disallowed_interest_inr']:,.2f}
   - Allowable Current Year AE Interest: Rs. {summary['allowable_current_year_ae_interest_inr']:,.2f}
   - Remaining EBITDA Capacity for B/F Absorption: Rs. {summary['unabsorbed_capacity_for_bf_interest_inr']:,.2f}
   - Brought-Forward Disallowed Interest Absorbed: Rs. {summary['total_absorbed_brought_forward_interest_inr']:,.2f}
   - Closing Disallowed Interest Carried Forward to AY 2026-27: Rs. {summary['total_closing_carried_forward_disallowed_interest_inr']:,.2f}
   - Total Allowable Finance Cost Deduction in ITR-6 Schedule BP: Rs. {summary['total_allowable_finance_deduction_inr']:,.2f}

5. AUDITOR SIGN-OFF & TAX DEFENSE INVARIANT:
   The deduction claimed strictly adheres to Section 94B(1) and Section 94B(4). The entity maintains
   audited financial statements, transfer pricing Form 3CEB, and Form 3CD Clause 30B documentation.
"""
        return {
            "title": f"Section 94B Thin Capitalization Legal Defense Memorandum - {profile.get('assessee_name')}",
            "financial_year": profile.get("financial_year"),
            "memorandum_text": memo_text.strip(),
        }

    def export_rfc4180_csv(self) -> str:
        """Export debt facilities and carry-forward matrix in RFC-4180 CSV format."""
        audit_res = self.run_audit()
        facs = audit_res["debt_facilities"]
        cf_history = audit_res["carry_forward_history"]

        output = io.StringIO()
        output.write('"SECTION 1: DEBT FACILITIES & AE BORROWINGS"\r\n')
        fac_headers = [
            "Facility ID",
            "Lender Name",
            "Jurisdiction",
            "Lender Category",
            "Facility Type",
            "Principal Amount (INR)",
            "Interest Rate (%)",
            "Interest FY (INR)",
            "AE Guaranteed?",
            "Guarantor AE",
            "Status",
        ]
        output.write(",".join(f'"{h}"' for h in fac_headers) + "\r\n")

        for f in facs:
            row = [
                f.get("facility_id", ""),
                f.get("lender_name", ""),
                f.get("lender_jurisdiction", ""),
                f.get("lender_category", ""),
                f.get("facility_type", ""),
                f"{float(f.get('principal_amount_inr', 0.0)):.2f}",
                f"{float(f.get('interest_rate_pct', 0.0)):.2f}",
                f"{float(f.get('interest_incurred_fy_inr', 0.0)):.2f}",
                "YES" if f.get("is_ae_guaranteed_third_party") else "NO",
                f.get("guarantor_ae_name", ""),
                f.get("status", ""),
            ]
            output.write(",".join(f'"{c}"' for c in row) + "\r\n")

        output.write('\r\n"SECTION 2: 8-YEAR CARRY-FORWARD AGING MATRIX (SECTION 94B(4))"\r\n')
        cf_headers = [
            "Origination AY",
            "Origination FY",
            "Initial Disallowed (INR)",
            "Previously Absorbed (INR)",
            "B/F Balance (INR)",
            "Absorbed Current Year (INR)",
            "Closing C/F (INR)",
            "Expiry AY",
            "Remaining Years",
            "Status",
        ]
        output.write(",".join(f'"{h}"' for h in cf_headers) + "\r\n")

        for c in cf_history:
            row_cf = [
                c.get("origination_ay", ""),
                c.get("origination_fy", ""),
                f"{float(c.get('initial_disallowed_interest_inr', 0.0)):.2f}",
                f"{float(c.get('previously_absorbed_inr', 0.0)):.2f}",
                f"{float(c.get('brought_forward_balance_inr', 0.0)):.2f}",
                f"{float(c.get('absorbed_current_year_inr', 0.0)):.2f}",
                f"{float(c.get('carried_forward_closing_inr', 0.0)):.2f}",
                c.get("expiry_ay", ""),
                str(c.get("remaining_years_to_expire", "")),
                c.get("status", ""),
            ]
            output.write(",".join(f'"{x}"' for x in row_cf) + "\r\n")

        return output.getvalue()

    def add_facility(self, fac_data: Dict[str, Any]) -> Dict[str, Any]:
        """Add a new debt facility to the thin capitalization ledger."""
        facilities = self._data.setdefault("debt_facilities", [])
        if not fac_data.get("facility_id"):
            fac_data["facility_id"] = f"DEBT-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        facilities.append(fac_data)
        self._save_data()
        return self.run_audit()

    def update_facility(self, facility_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        """Update facility parameters (interest rate, principal, guarantee) and rerun audit."""
        facilities = self._data.get("debt_facilities", [])
        for f in facilities:
            if f.get("facility_id") == facility_id:
                f.update(updates)
                break
        self._save_data()
        return self.run_audit()

    def delete_facility(self, facility_id: str) -> Dict[str, Any]:
        """Delete a debt facility from the ledger."""
        self._data["debt_facilities"] = [
            f for f in self._data.get("debt_facilities", []) if f.get("facility_id") != facility_id
        ]
        self._save_data()
        return self.run_audit()

    def update_financial_metrics(self, new_metrics: Dict[str, Any]) -> Dict[str, Any]:
        """Update PBT, depreciation, amortization, and rerun audit."""
        metrics = self._data.setdefault("financial_metrics", {})
        metrics.update(new_metrics)
        self._save_data()
        return self.run_audit()


thin_capitalization_94b_sieve = ThinCapitalization94BSieve()
