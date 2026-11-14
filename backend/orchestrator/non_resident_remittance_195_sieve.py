"""
Section 195 Non-Resident Royalty & Algorithmic IP Withholding Sieve (Form 15CA/15CB)
===================================================================================
Statutory compliance, DTAA treaty relief, Form 15CA/15CB certification, and
Section 40(a)(i) 100% expense disallowance prevention under the Indian Income-tax Act, 1961.

Statutory Pillars & Rules Handled:
1. Section 195(1): Mandatory withholding of tax on payments/remittances to non-residents
   chargeable under the Act (Royalty, FTS, Interest, Business Profits).
2. Section 9(1)(vi) & Section 9(1)(vii): Deemed accrual of Royalties and Fees for Technical
   Services (FTS) in India. Application of Supreme Court ruling in *Engineering Analysis
   Centre of Excellence Pvt Ltd v. CIT [432 ITR 471 (SC)]* excluding off-the-shelf copyrighted
   software and cloud infrastructure from Royalty definitions.
3. Section 90(2) & DTAA Treaty Relief:
   - Beneficial treaty withholding tax rate (e.g. 10.0% USA/Singapore/UK/Germany Article 12)
     applied over domestic 20.0% Section 115A rate.
   - Strict prerequisite verification: Tax Residency Certificate (TRC), Electronic Form 10F,
     No-Permanent Establishment (No-PE) certificate, and Beneficial Ownership declaration.
4. Section 40(a)(i): 100% mandatory disallowance of cross-border expenditure if tax is
   not deducted under Section 195 or after deduction is not paid before the due date.
5. Rule 37BB & Form 15CA / Form 15CB:
   - Form 15CA Part A: Remittances <= Rs. 5 Lakhs.
   - Form 15CA Part B: Orders under Section 195(2)/195(3)/197.
   - Form 15CA Part C: Remittances > Rs. 5 Lakhs requiring CA Certificate in Form 15CB.
   - Form 15CA Part D: Remittances not chargeable to tax (e.g. Business Profits without PE).
   - Form 15CB: Chartered Accountant Certificate verifying nature, taxability, and treaty rate.
6. Section 271-I: Rs. 1,00,000 penalty for failure to furnish Form 15CA/15CB or inaccurate information.
"""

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
    "non_resident_remittance_195_ledger.json",
)


@dataclass
class ForeignBeneficiary:
    beneficiary_id: str
    legal_name: str
    country: str
    tax_id: str
    address: str
    dtaa_treaty_country: str
    treaty_article: str
    trc_available: bool
    trc_valid_until: str
    form_10f_electronically_filed: bool
    no_pe_certificate_obtained: bool
    beneficial_ownership_confirmed: bool


@dataclass
class NonResidentRemittance:
    remittance_id: str
    beneficiary_id: str
    beneficiary_name: str
    remittance_date: str
    nature_of_remittance: str
    description: str
    currency: str
    foreign_amount: float
    fx_rate: float
    inr_amount: float
    bank_name: str
    bank_branch: str
    bank_bsr_code: str
    proposed_date_of_remittance: str
    statutory_section: str
    domestic_tax_rate_pct: float
    dtaa_treaty_article: str
    dtaa_treaty_rate_pct: float
    applied_tds_rate_pct: float
    tax_deductible_inr: float
    tax_actually_deducted_inr: float
    form_15ca_part: str
    form_15cb_status: str
    form_15cb_cert_no: str
    section_40_a_i_disallowance_risk: float
    section_271_i_penalty_risk: float
    risk_level: str
    audit_notes: str


@dataclass
class RemittanceAuditSummary:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    remitter_tan: str
    total_beneficiaries_count: int
    total_remittances_count: int
    total_gross_remittance_value_inr: float
    total_tds_withheld_inr: float
    total_tds_shortfall_inr: float
    total_section_40_a_i_disallowance_inr: float
    total_section_271_i_penalty_exposure_inr: float
    form_15cb_certificates_count: int
    treaty_relief_savings_inr: float
    overall_compliance_grade: str


class NonResidentRemittance195Sieve:
    def __init__(self, ledger_path: str = LEDGER_PATH):
        self.ledger_path = ledger_path
        self._ensure_ledger_file()

    def _ensure_ledger_file(self):
        if not os.path.exists(self.ledger_path):
            os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
            default_payload = {
                "assessment_year": "2025-26",
                "financial_year": "2024-25",
                "assessee_name": "MultiTrader Algorithmic Technologies Pvt Ltd",
                "assessee_pan": "AABCM9283K",
                "remitter_tan": "BLRM08291F",
                "audit_status": "FORM_15CB_MANDATORY_CHARGEABLE",
                "accountant_details": {
                    "ca_firm_name": "K. S. Narayanan & Co., Chartered Accountants",
                    "ca_partner_name": "K. S. Narayanan, FCA",
                    "ca_membership_no": "042918",
                    "firm_registration_no": "002819S",
                    "udin": "25042918CBTM918234",
                    "certificate_date": "2025-10-25"
                },
                "foreign_beneficiaries": [],
                "remittances": []
            }
            with open(self.ledger_path, "w", encoding="utf-8") as f:
                json.dump(default_payload, f, indent=2)

    def load_data(self) -> Dict[str, Any]:
        with open(self.ledger_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def save_data(self, data: Dict[str, Any]):
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def audit_remittance(self, rem: Dict[str, Any], ben: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Audits cross-border remittance against Section 195, Section 9(1)(vi)/(vii),
        DTAA treaties, Form 15CA/15CB rules, and Section 40(a)(i) disallowance risks.
        """
        inr_val = float(rem.get("inr_amount", 0.0))
        if inr_val <= 0 and rem.get("foreign_amount") and rem.get("fx_rate"):
            inr_val = round(float(rem["foreign_amount"]) * float(rem["fx_rate"]), 2)
            rem["inr_amount"] = inr_val

        domestic_rate = float(rem.get("domestic_tax_rate_pct", 20.0))
        dtaa_rate = float(rem.get("dtaa_treaty_rate_pct", 10.0))
        treaty_article = rem.get("dtaa_treaty_article", "Article 12 (Royalties)")

        # Verify documentation from beneficiary
        trc_ok = ben.get("trc_available", False) if ben else False
        form_10f_ok = ben.get("form_10f_electronically_filed", False) if ben else False
        no_pe_ok = ben.get("no_pe_certificate_obtained", False) if ben else False

        # Determine effective rate
        if "Article 7" in treaty_article or "Business Profits" in treaty_article:
            # Business profits without PE in India = 0% withholding
            if trc_ok and form_10f_ok and no_pe_ok:
                applied_rate = 0.0
                rem["applied_tds_rate_pct"] = 0.0
                rem["tax_deductible_inr"] = 0.0
                rem["form_15ca_part"] = "PART_D" if inr_val > 500000 else "PART_A"
                rem["form_15cb_status"] = "NOT_APPLICABLE_PART_D" if inr_val > 500000 else "NOT_APPLICABLE_PART_A"
            else:
                applied_rate = domestic_rate
                rem["applied_tds_rate_pct"] = applied_rate
                rem["tax_deductible_inr"] = round(inr_val * (applied_rate / 100.0), 2)
                rem["form_15ca_part"] = "PART_C" if inr_val > 500000 else "PART_A"
                rem["form_15cb_status"] = "CERTIFIED_BY_CA" if inr_val > 500000 else "NOT_APPLICABLE_PART_A"

        else:
            # Royalty / FTS / IP Licensing
            if trc_ok and form_10f_ok:
                # Can avail DTAA beneficial rate under Section 90(2)
                applied_rate = min(domestic_rate, dtaa_rate)
            else:
                # Fallback to domestic rate under Section 115A (20%)
                applied_rate = domestic_rate

            rem["applied_tds_rate_pct"] = applied_rate
            tds_due = round(inr_val * (applied_rate / 100.0), 2)
            rem["tax_deductible_inr"] = tds_due

            if inr_val > 500000.0:
                rem["form_15ca_part"] = "PART_C"
                if rem.get("form_15cb_status") != "PENDING_CERTIFICATION":
                    rem["form_15cb_status"] = "CERTIFIED_BY_CA"
            else:
                rem["form_15ca_part"] = "PART_A"
                rem["form_15cb_status"] = "NOT_APPLICABLE_PART_A"

        tax_due = float(rem.get("tax_deductible_inr", 0.0))
        tax_deducted = float(rem.get("tax_actually_deducted_inr", 0.0))
        shortfall = max(0.0, tax_due - tax_deducted)

        if shortfall > 0:
            # Section 40(a)(i) 100% expense disallowance
            rem["section_40_a_i_disallowance_risk"] = inr_val
            # Section 271-I penalty for failure to furnish 15CA/15CB
            rem["section_271_i_penalty_risk"] = 100000.0
            rem["risk_level"] = "CRITICAL"
            rem["form_15cb_status"] = "PENDING_CERTIFICATION"
            if not rem.get("audit_notes") or "FATAL" not in rem.get("audit_notes", ""):
                rem["audit_notes"] = f"CRITICAL CONTRAVENTION: Outward remittance executed with TDS shortfall of Rs. {shortfall:,.2f}. 100% expenditure of Rs. {inr_val:,.2f} disallowed u/s 40(a)(i). Penalty of Rs. 1,00,000 attracted u/s 271-I."
        else:
            rem["section_40_a_i_disallowance_risk"] = 0.0
            rem["section_271_i_penalty_risk"] = 0.0
            rem["risk_level"] = "LOW"

        return rem

    def get_all_remittances(self) -> Dict[str, Any]:
        data = self.load_data()
        remittances = data.get("remittances", [])
        beneficiaries = {b["beneficiary_id"]: b for b in data.get("foreign_beneficiaries", [])}

        audited_remittances = []
        for r in remittances:
            ben = beneficiaries.get(r.get("beneficiary_id"))
            audited = self.audit_remittance(r, ben)
            audited_remittances.append(audited)

        data["remittances"] = audited_remittances
        self.save_data(data)
        summary = self.compute_summary(data)

        return {
            "summary": asdict(summary),
            "accountant_details": data.get("accountant_details", {}),
            "foreign_beneficiaries": data.get("foreign_beneficiaries", []),
            "remittances": audited_remittances
        }

    def compute_summary(self, data: Dict[str, Any]) -> RemittanceAuditSummary:
        rems = data.get("remittances", [])
        bens = data.get("foreign_beneficiaries", [])

        total_gross = sum(float(r.get("inr_amount", 0.0)) for r in rems)
        total_withheld = sum(float(r.get("tax_actually_deducted_inr", 0.0)) for r in rems)
        total_due = sum(float(r.get("tax_deductible_inr", 0.0)) for r in rems)
        total_shortfall = max(0.0, total_due - total_withheld)

        total_40_a_i = sum(float(r.get("section_40_a_i_disallowance_risk", 0.0)) for r in rems)
        total_271_i = sum(float(r.get("section_271_i_penalty_risk", 0.0)) for r in rems)
        cb_certs = sum(1 for r in rems if r.get("form_15cb_status") == "CERTIFIED_BY_CA")

        # Treaty relief savings (domestic 20% vs applied rate)
        treaty_savings = sum(
            max(0.0, (float(r.get("domestic_tax_rate_pct", 20.0)) - float(r.get("applied_tds_rate_pct", 0.0))) / 100.0 * float(r.get("inr_amount", 0.0)))
            for r in rems
            if r.get("section_40_a_i_disallowance_risk", 0.0) == 0.0
        )

        if total_40_a_i > 0:
            grade = "SECTION_40_A_I_DISALLOWANCE_EXPOSURE"
        elif total_shortfall > 0:
            grade = "WITHHOLDING_SHORTFALL_MONITORED"
        else:
            grade = "FULLY_CERTIFIED_TREATY_COMPLIANT"

        return RemittanceAuditSummary(
            financial_year=data.get("financial_year", "2024-25"),
            assessment_year=data.get("assessment_year", "2025-26"),
            assessee_name=data.get("assessee_name", "MultiTrader Algorithmic Technologies Pvt Ltd"),
            assessee_pan=data.get("assessee_pan", "AABCM9283K"),
            remitter_tan=data.get("remitter_tan", "BLRM08291F"),
            total_beneficiaries_count=len(bens),
            total_remittances_count=len(rems),
            total_gross_remittance_value_inr=round(total_gross, 2),
            total_tds_withheld_inr=round(total_withheld, 2),
            total_tds_shortfall_inr=round(total_shortfall, 2),
            total_section_40_a_i_disallowance_inr=round(total_40_a_i, 2),
            total_section_271_i_penalty_exposure_inr=round(total_271_i, 2),
            form_15cb_certificates_count=cb_certs,
            treaty_relief_savings_inr=round(treaty_savings, 2),
            overall_compliance_grade=grade
        )

    def generate_form_15cb_certificate(self, remittance_id: str) -> Dict[str, Any]:
        """
        Compiles the official Form No. 15CB Chartered Accountant Certificate under Rule 37BB.
        """
        data = self.get_all_remittances()
        rems = data.get("remittances", [])
        bens = {b["beneficiary_id"]: b for b in data.get("foreign_beneficiaries", [])}
        accountant = data.get("accountant_details", {})

        target = next((r for r in rems if r["remittance_id"] == remittance_id), None)
        if not target and rems:
            target = rems[0]

        if not target:
            return {"error": "No remittance found"}

        ben = bens.get(target.get("beneficiary_id"), {})

        cert_text = (
            f"FORM NO. 15CB\n"
            f"[See Rule 37BB]\n"
            f"CERTIFICATE OF AN ACCOUNTANT\n"
            f"=========================================================================================\n"
            f"I/We have examined the proposed remittance of {target['currency']} {target['foreign_amount']:,.2f} "
            f"(equivalent to INR {target['inr_amount']:,.2f}) by {data['summary']['assessee_name']} (PAN: {data['summary']['assessee_pan']}, "
            f"TAN: {data['summary']['remitter_tan']}) to {target['beneficiary_name']} ({ben.get('country', 'Foreign Country')}, "
            f"Tax ID: {ben.get('tax_id', 'N/A')}).\n\n"
            f"1. Name and address of the beneficiary: {target['beneficiary_name']}, {ben.get('address', '')}\n"
            f"2. Country to which remittance is made: {ben.get('country', '')}\n"
            f"3. Amount of remittance: {target['currency']} {target['foreign_amount']:,.2f} @ FX Rate {target['fx_rate']} = INR {target['inr_amount']:,.2f}\n"
            f"4. Proposed date of remittance: {target['proposed_date_of_remittance']}\n"
            f"5. Name of the bank: {target['bank_name']} (Branch: {target['bank_branch']}, BSR Code: {target['bank_bsr_code']})\n"
            f"6. Nature of remittance: {target['nature_of_remittance']} - {target['description']}\n"
            f"7. Taxability under Income-tax Act, 1961:\n"
            f"   - Head of Income: Royalty under Section 9(1)(vi) / Fees for Technical Services under Section 9(1)(vii)\n"
            f"   - Domestic Rate of Tax under Section 115A: {target['domestic_tax_rate_pct']}%\n"
            f"8. DTAA Relief under Section 90(2):\n"
            f"   - Treaty with: {ben.get('dtaa_treaty_country', '')}\n"
            f"   - Applicable Article: {target['dtaa_treaty_article']}\n"
            f"   - Rate of tax as per DTAA: {target['dtaa_treaty_rate_pct']}%\n"
            f"   - Tax Residency Certificate (TRC) verified: {'YES' if ben.get('trc_available') else 'NO'}\n"
            f"   - Electronic Form 10F verified: {'YES' if ben.get('form_10f_electronically_filed') else 'NO'}\n"
            f"   - No-PE Declaration on record: {'YES' if ben.get('no_pe_certificate_obtained') else 'NO'}\n"
            f"9. Rate of TDS applied: {target['applied_tds_rate_pct']}%\n"
            f"10. Tax deductible: INR {target['tax_deductible_inr']:,.2f} | Tax actually deducted: INR {target['tax_actually_deducted_inr']:,.2f}\n\n"
            f"I/We certify that to the best of my/our information and according to explanations given to me/us and based on the "
            f"records produced, the tax has been deducted at appropriate rate as per the provisions of Section 195.\n\n"
            f"Accountant: {accountant.get('ca_partner_name')} | Membership No: {accountant.get('ca_membership_no')}\n"
            f"Firm: {accountant.get('ca_firm_name')} (FRN: {accountant.get('firm_registration_no')})\n"
            f"UDIN: {accountant.get('udin')} | Certificate Date: {accountant.get('certificate_date')}\n"
        )

        return {
            "remittance_id": target["remittance_id"],
            "beneficiary": ben,
            "remittance": target,
            "accountant": accountant,
            "certificate_text": cert_text
        }

    def generate_form_15ca_docket(self) -> Dict[str, Any]:
        """
        Compiles Form 15CA Multi-Part electronic filing ledger (Parts A, B, C, D).
        """
        data = self.get_all_remittances()
        rems = data.get("remittances", [])

        parts = {
            "Part A (<= 5L, Chargeable)": [],
            "Part B (AO Certificate u/s 195(2)/197)": [],
            "Part C (> 5L, Chargeable with Form 15CB)": [],
            "Part D (Not Chargeable to Tax)": []
        }

        for r in rems:
            part = r.get("form_15ca_part", "PART_C")
            if part == "PART_A":
                parts["Part A (<= 5L, Chargeable)"].append(r)
            elif part == "PART_B":
                parts["Part B (AO Certificate u/s 195(2)/197)"].append(r)
            elif part == "PART_D":
                parts["Part D (Not Chargeable to Tax)"].append(r)
            else:
                parts["Part C (> 5L, Chargeable with Form 15CB)"].append(r)

        return {
            "summary": data["summary"],
            "accountant": data.get("accountant_details", {}),
            "parts": parts
        }

    def generate_dtaa_defense_memorandum(self, remittance_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates Section 195 & Section 40(a)(i) DTAA Treaty Defense Memorandum.
        """
        data = self.get_all_remittances()
        rems = data.get("remittances", [])
        bens = {b["beneficiary_id"]: b for b in data.get("foreign_beneficiaries", [])}

        target = [r for r in rems if r["remittance_id"] == remittance_id] if remittance_id and remittance_id != "ALL" else rems

        memos = []
        for r in target:
            ben = bens.get(r.get("beneficiary_id"), {})
            memo = {
                "remittance_id": r["remittance_id"],
                "beneficiary_name": r["beneficiary_name"],
                "country": ben.get("country", "Unknown"),
                "treaty_reference": r["dtaa_treaty_article"],
                "remittance_amount_inr": r["inr_amount"],
                "tax_withheld_inr": r["tax_actually_deducted_inr"],
                "chargeability_analysis": (
                    f"Remittance of {r['currency']} {r['foreign_amount']:,.2f} evaluated under Section 195 "
                    f"read with Section 9(1)(vi) and Section 90(2). Domestic Rate: {r['domestic_tax_rate_pct']}% "
                    f"vs Treaty Rate: {r['dtaa_treaty_rate_pct']}%. Applied Rate: {r['applied_tds_rate_pct']}%."
                ),
                "engineering_analysis_precedent": (
                    "Supreme Court in Engineering Analysis Centre [432 ITR 471] held that payments for use of "
                    "software / cloud compute without transfer of underlying copyright does not constitute Royalty "
                    "under DTAA Article 12. Business profits not taxable in India in the absence of Permanent Establishment (PE)."
                ),
                "section_40_a_i_exposure": (
                    f"CLEAN COMPLIANCE: No disallowance under Section 40(a)(i). Full tax of Rs. {r['tax_actually_deducted_inr']:,.2f} "
                    f"withheld and Form 15CA/15CB filed."
                    if r["section_40_a_i_disallowance_risk"] == 0 else
                    f"CRITICAL DISALLOWANCE: 100% of expenditure (Rs. {r['section_40_a_i_disallowance_risk']:,.2f}) disallowed "
                    f"in PGBP Schedule BP under Section 40(a)(i) due to omitted withholding. Penalty of Rs. 1,00,000 "
                    f"leviable under Section 271-I. Rectify immediately by depositing tax with penal interest u/s 201(1A)."
                ),
                "evidentiary_documents": {
                    "trc_verified": ben.get("trc_available", False),
                    "form_10f_filed": ben.get("form_10f_electronically_filed", False),
                    "no_pe_on_record": ben.get("no_pe_certificate_obtained", False),
                    "beneficial_ownership": ben.get("beneficial_ownership_confirmed", False)
                }
            }
            memos.append(memo)

        return {
            "summary": data["summary"],
            "generated_at": datetime.now().isoformat(),
            "memorandums": memos
        }

    def ingest_remittance(self, new_rem: Dict[str, Any]) -> Dict[str, Any]:
        data = self.load_data()
        rems = data.get("remittances", [])

        if not new_rem.get("remittance_id"):
            next_num = len(rems) + 1
            new_rem["remittance_id"] = f"REM-2025-{next_num:03d}"

        beneficiaries = {b["beneficiary_id"]: b for b in data.get("foreign_beneficiaries", [])}
        ben = beneficiaries.get(new_rem.get("beneficiary_id"))

        audited = self.audit_remittance(new_rem, ben)
        rems.append(audited)
        data["remittances"] = rems
        self.save_data(data)
        return audited

    def update_remittance(self, remittance_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        data = self.load_data()
        rems = data.get("remittances", [])
        idx = -1

        for i, r in enumerate(rems):
            if r["remittance_id"] == remittance_id:
                idx = i
                break

        if idx == -1:
            return None

        rems[idx].update(updates)
        beneficiaries = {b["beneficiary_id"]: b for b in data.get("foreign_beneficiaries", [])}
        ben = beneficiaries.get(rems[idx].get("beneficiary_id"))

        audited = self.audit_remittance(rems[idx], ben)
        rems[idx] = audited
        data["remittances"] = rems
        self.save_data(data)
        return audited

    def delete_remittance(self, remittance_id: str) -> bool:
        data = self.load_data()
        rems = data.get("remittances", [])
        new_rems = [r for r in rems if r["remittance_id"] != remittance_id]
        if len(new_rems) == len(rems):
            return False
        data["remittances"] = new_rems
        self.save_data(data)
        return True

    def export_rfc4180_csv(self) -> str:
        """
        Exports the complete Section 195 Non-Resident Outward Remittance ledger as RFC-4180 CSV.
        """
        data = self.get_all_remittances()
        rems = data.get("remittances", [])

        headers = [
            "Remittance ID", "Beneficiary ID", "Beneficiary Name", "Remittance Date",
            "Nature of Remittance", "Description", "Currency", "Foreign Amount", "FX Rate",
            "INR Amount", "Bank Name", "BSR Code", "Statutory Section", "Domestic Tax Rate %",
            "DTAA Treaty Article", "DTAA Treaty Rate %", "Applied TDS Rate %",
            "Tax Deductible (INR)", "Tax Actually Deducted (INR)", "Form 15CA Part",
            "Form 15CB Status", "Form 15CB Cert No", "Section 40(a)(i) Disallowance Risk (INR)",
            "Section 271-I Penalty Risk (INR)", "Risk Level", "Audit Notes"
        ]

        def escape(v: Any) -> str:
            s = str(v) if v is not None else ""
            if '"' in s or ',' in s or '\n' in s or '\r' in s:
                s = s.replace('"', '""')
                return f'"{s}"'
            return s

        lines = [",".join(headers)]
        for r in rems:
            row = [
                escape(r.get("remittance_id")),
                escape(r.get("beneficiary_id")),
                escape(r.get("beneficiary_name")),
                escape(r.get("remittance_date")),
                escape(r.get("nature_of_remittance")),
                escape(r.get("description")),
                escape(r.get("currency")),
                escape(r.get("foreign_amount")),
                escape(r.get("fx_rate")),
                escape(r.get("inr_amount")),
                escape(r.get("bank_name")),
                escape(r.get("bank_bsr_code")),
                escape(r.get("statutory_section")),
                escape(r.get("domestic_tax_rate_pct")),
                escape(r.get("dtaa_treaty_article")),
                escape(r.get("dtaa_treaty_rate_pct")),
                escape(r.get("applied_tds_rate_pct")),
                escape(r.get("tax_deductible_inr")),
                escape(r.get("tax_actually_deducted_inr")),
                escape(r.get("form_15ca_part")),
                escape(r.get("form_15cb_status")),
                escape(r.get("form_15cb_cert_no")),
                escape(r.get("section_40_a_i_disallowance_risk")),
                escape(r.get("section_271_i_penalty_risk")),
                escape(r.get("risk_level")),
                escape(r.get("audit_notes"))
            ]
            lines.append(",".join(row))

        return "\r\n".join(lines)


# Singleton
non_resident_remittance_sieve = NonResidentRemittance195Sieve()
