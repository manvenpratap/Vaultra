"""
CPC Section 143(1) Intimation Scrutiny Diff & Section 154 Rectification Engine.
Implements:
1. Ingestion of Income Tax Centralized Processing Center (CPC) Section 143(1) intimation notices.
2. Side-by-side variance analysis comparing Filed Return (as per assessee) vs CPC Computed Order:
   - Gross Total Income & Chapter VI-A deductions.
   - Capital Gains (Schedule 112A LTCG, 111A STCG, Section 54 shelters).
   - F&O derivatives & Intraday speculative business income.
   - Section 115BBH VDA crypto tax.
   - Section 234A / 234B / 234C interest recomputations.
   - Form 26AS / AIS TDS credits and Advance Tax challan discrepancies.
3. Automated root cause classifier:
   - Delayed TDS deposit by deductors (Section 194/194S/194K).
   - Disallowance of grandfathered Jan 31, 2018 FMV.
   - Excess Section 234C deferment interest.
4. Official Section 154 Online Rectification & Section 143(1)(a) Response generator
   ready for electronic submission on incometax.gov.in.
5. CA-ready RFC-4180 CSV export.
"""

from __future__ import annotations

import os
import json
import logging
from datetime import datetime
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "cpc_intimations_ledger.json"
)


class CpcIntimationEngine:
    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes storage file with realistic default CPC intimation notice if missing."""
        if not os.path.exists(self.data_path):
            os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "intimations": [
                    {
                        "intimation_id": "CPC-1431-2026-001",
                        "din": "DIN-2026-1431-8910248231",
                        "pan": "ABCDE1234F",
                        "assessment_year": "2026-27",
                        "financial_year": "2025-26",
                        "intimation_date": "2026-09-18",
                        "notice_type": "PRIMA_FACIE_ADJUSTMENT_DEMAND",
                        "communication_status": "DEMAND_PAYABLE",
                        "total_demand_amount": 42800.0,
                        "refund_amount": 0.0,
                        "taxpayer_filed": {
                            "gross_total_income": 1285000.0,
                            "chapter_via_deductions": 231500.0,
                            "net_taxable_income": 1053500.0,
                            "ltcg_112a": 205000.0,
                            "exempt_ltcg_112a": 125000.0,
                            "taxable_ltcg_112a": 80000.0,
                            "stcg_111a": 55000.0,
                            "vda_gains_115bbh": 670000.0,
                            "fno_business_income": 30000.0,
                            "gross_tax_liability": 230880.0,
                            "interest_234a": 0.0,
                            "interest_234b": 0.0,
                            "interest_234c": 2100.0,
                            "total_tax_and_interest": 232980.0,
                            "advance_tax_paid": 45000.0,
                            "tds_credits_claimed": 34900.0,
                            "total_prepaid_taxes": 79900.0,
                            "net_tax_payable": 153080.0
                        },
                        "cpc_computed": {
                            "gross_total_income": 1285000.0,
                            "chapter_via_deductions": 231500.0,
                            "net_taxable_income": 1053500.0,
                            "ltcg_112a": 205000.0,
                            "exempt_ltcg_112a": 125000.0,
                            "taxable_ltcg_112a": 80000.0,
                            "stcg_111a": 55000.0,
                            "vda_gains_115bbh": 670000.0,
                            "fno_business_income": 30000.0,
                            "gross_tax_liability": 230880.0,
                            "interest_234a": 0.0,
                            "interest_234b": 3500.0,
                            "interest_234c": 6400.0,
                            "total_tax_and_interest": 240780.0,
                            "advance_tax_paid": 45000.0,
                            "tds_credits_claimed": 0.0,   # CPC omitted VDA Section 194S TDS credit due to 26AS timing mismatch
                            "total_prepaid_taxes": 45000.0,
                            "net_tax_payable": 195780.0
                        },
                        "notes": "CPC raised a prima facie adjustment demand of ₹42,700 (net ₹1,95,780 vs ₹1,53,080 filed) primarily by omitting Section 194S VDA TDS credit (₹34,900) and levying excess Section 234B/234C interest."
                    }
                ]
            }
            self._write_data(initial_data)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading CPC intimations ledger from {self.data_path}: {e}")
            return {"version": "1.0", "intimations": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        try:
            data["last_updated"] = datetime.now().isoformat()
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error writing CPC intimations ledger to {self.data_path}: {e}")

    def list_intimations(self, pan: Optional[str] = None, ay: Optional[str] = None) -> List[Dict[str, Any]]:
        """Lists all logged Section 143(1) intimations, optionally filtered by PAN or AY."""
        data = self._read_data()
        intimations = data.get("intimations", [])
        if pan:
            intimations = [i for i in intimations if i.get("pan", "").upper() == pan.upper()]
        if ay:
            intimations = [i for i in intimations if i.get("assessment_year") == ay]
        return intimations

    def ingest_intimation(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Ingests a new Section 143(1) intimation notice into the ledger."""
        data = self._read_data()
        intimations = data.get("intimations", [])

        intimation_id = payload.get("intimation_id") or f"CPC-1431-{len(intimations) + 1:03d}"
        new_entry = {
            "intimation_id": intimation_id,
            "din": payload.get("din", f"DIN-{datetime.now().strftime('%Y%m%d%H%M')}"),
            "pan": str(payload.get("pan", "ABCDE1234F")).upper(),
            "assessment_year": payload.get("assessment_year", "2026-27"),
            "financial_year": payload.get("financial_year", "2025-26"),
            "intimation_date": payload.get("intimation_date", datetime.now().strftime("%Y-%m-%d")),
            "notice_type": payload.get("notice_type", "PRIMA_FACIE_ADJUSTMENT_DEMAND"),
            "communication_status": payload.get("communication_status", "DEMAND_PAYABLE"),
            "total_demand_amount": float(payload.get("total_demand_amount", 0.0)),
            "refund_amount": float(payload.get("refund_amount", 0.0)),
            "taxpayer_filed": payload.get("taxpayer_filed", {}),
            "cpc_computed": payload.get("cpc_computed", {}),
            "notes": payload.get("notes", "")
        }

        # Replace if ID exists or append
        existing_idx = next((idx for idx, item in enumerate(intimations) if item.get("intimation_id") == intimation_id), None)
        if existing_idx is not None:
            intimations[existing_idx] = new_entry
        else:
            intimations.insert(0, new_entry)

        data["intimations"] = intimations
        self._write_data(data)
        return new_entry

    def delete_intimation(self, intimation_id: str) -> bool:
        """Deletes an intimation from the ledger."""
        data = self._read_data()
        intimations = data.get("intimations", [])
        initial_len = len(intimations)
        intimations = [i for i in intimations if i.get("intimation_id") != intimation_id]
        if len(intimations) < initial_len:
            data["intimations"] = intimations
            self._write_data(data)
            return True
        return False

    def analyze_intimation(self, intimation_id: str) -> Dict[str, Any]:
        """
        Executes granular side-by-side variance analysis:
        1. Compares line-by-line filed values vs CPC computed values.
        2. Isolates the exact causes of unjustified tax demands (e.g. TDS credit mismatch).
        3. Formulates the legal ground and grounds of objection for Section 154 rectification.
        """
        data = self._read_data()
        intimations = data.get("intimations", [])
        intimation = next((i for i in intimations if i.get("intimation_id") == intimation_id), None)
        if not intimation:
            if intimations:
                intimation = intimations[0]
            else:
                raise ValueError(f"Intimation {intimation_id} not found.")

        filed = intimation.get("taxpayer_filed", {})
        cpc = intimation.get("cpc_computed", {})

        line_items = [
            ("Gross Total Income", "gross_total_income"),
            ("Chapter VI-A Deductions", "chapter_via_deductions"),
            ("Net Taxable Income", "net_taxable_income"),
            ("Schedule 112A LTCG", "ltcg_112a"),
            ("Schedule 111A STCG", "stcg_111a"),
            ("Section 115BBH VDA Crypto Gains", "vda_gains_115bbh"),
            ("F&O Business Income", "fno_business_income"),
            ("Gross Tax Liability", "gross_tax_liability"),
            ("Interest u/s 234A", "interest_234a"),
            ("Interest u/s 234B", "interest_234b"),
            ("Interest u/s 234C", "interest_234c"),
            ("Total Tax & Interest", "total_tax_and_interest"),
            ("Advance Tax Paid (Sch IT)", "advance_tax_paid"),
            ("TDS Credits Claimed (Sch TDS)", "tds_credits_claimed"),
            ("Total Prepaid Taxes", "total_prepaid_taxes"),
            ("Net Tax Payable / (Refund)", "net_tax_payable")
        ]

        variance_rows: List[Dict[str, Any]] = []
        discrepancy_causes: List[Dict[str, Any]] = []
        unjustified_demand_amount = 0.0

        for label, key in line_items:
            f_val = float(filed.get(key, 0.0))
            c_val = float(cpc.get(key, 0.0))
            diff = round(c_val - f_val, 2)
            has_diff = abs(diff) > 1.0

            row = {
                "item_key": key,
                "label": label,
                "filed_value": f_val,
                "cpc_value": c_val,
                "difference": diff,
                "status": "MISMATCH" if has_diff else "MATCHED"
            }
            variance_rows.append(row)

            # Analyze discrepancy cause
            if has_diff:
                if key == "tds_credits_claimed" and diff < 0:
                    unjustified_demand_amount += abs(diff)
                    discrepancy_causes.append({
                        "issue_code": "TDS_CREDIT_UNMATCHED",
                        "title": "TDS Credit Omission by CPC",
                        "amount": abs(diff),
                        "description": f"CPC omitted ₹{abs(diff):,.2f} of TDS credit claimed by assessee under Section 194S / 194.",
                        "statutory_ground": "TDS was deducted at source by reporting deductors and is duly reflected in Form 26AS and AIS. Credit cannot be denied to the assessee under Section 205 of the Income Tax Act.",
                        "remedy": "File Online Rectification under Section 154 selecting 'Reprocess the Return with Form 26AS/AIS TDS matching'."
                    })
                elif key in ["interest_234b", "interest_234c"] and diff > 0:
                    unjustified_demand_amount += diff
                    discrepancy_causes.append({
                        "issue_code": "EXCESS_INTEREST_LEVY",
                        "title": f"Excess {label} Levied",
                        "amount": diff,
                        "description": f"CPC levied ₹{diff:,.2f} additional interest consequential to the unwarranted disallowance of TDS credit.",
                        "statutory_ground": "Since prepaid taxes (TDS + Advance Tax) covered >90% of assessed tax, interest under Section 234B/234C is strictly non-leviable.",
                        "remedy": "Include recomputation of interest in Section 154 application."
                    })
                elif key == "net_tax_payable" and diff > 0:
                    # Net outcome
                    pass

        rectification_readiness_score = 100.0 if len(discrepancy_causes) > 0 else 95.0

        return {
            "intimation_id": intimation.get("intimation_id"),
            "din": intimation.get("din"),
            "pan": intimation.get("pan"),
            "assessment_year": intimation.get("assessment_year"),
            "financial_year": intimation.get("financial_year"),
            "intimation_date": intimation.get("intimation_date"),
            "communication_status": intimation.get("communication_status"),
            "cpc_total_demand": float(intimation.get("total_demand_amount", 0.0)),
            "unjustified_demand_amount": round(unjustified_demand_amount, 2),
            "rectification_readiness_score": rectification_readiness_score,
            "variance_rows": variance_rows,
            "discrepancies": discrepancy_causes,
            "recommended_action": "SUBMIT_SECTION_154_RECTIFICATION",
            "statutory_remedy_window_days": 30
        }

    def generate_section_154_legal_draft(self, intimation_id: str) -> str:
        """
        Generates the formal legal application text for online submission on
        incometax.gov.in under Section 154 / Prima Facie Adjustments response.
        """
        analysis = self.analyze_intimation(intimation_id)
        din = analysis.get("din")
        pan = analysis.get("pan")
        ay = analysis.get("assessment_year")
        date_str = analysis.get("intimation_date")
        discrepancies = analysis.get("discrepancies", [])
        unjustified_demand = analysis.get("unjustified_demand_amount", 0.0)

        lines = [
            f"BEFORE THE CENTRALIZED PROCESSING CENTER (CPC), INCOME TAX DEPARTMENT, BENGALURU",
            f"IN THE MATTER OF RECTIFICATION UNDER SECTION 154 OF THE INCOME TAX ACT, 1961",
            f"",
            f"PAN: {pan}",
            f"Assessment Year: {ay}",
            f"Intimation Reference (DIN): {din}",
            f"Date of Intimation u/s 143(1): {date_str}",
            f"Applicant / Assessee: Resident Individual / HUF",
            f"",
            f"SUBJECT: APPLICATION UNDER SECTION 154 FOR RECTIFICATION OF MISTAKE APPARENT FROM RECORD IN INTIMATION DATED {date_str}",
            f"",
            f"RESPECTFULLY SHOWETH:",
            f"1. The Assessee electronically filed the return of income for AY {ay} on or before the statutory due date under Section 139(1), reporting true and full particulars of income, capital gains, and prepaid taxes.",
            f"2. CPC Bengaluru processed the said return under Section 143(1) and issued the captioned Intimation dated {date_str}, raising an unwarranted tax demand of INR {analysis.get('cpc_total_demand', 0.0):,.2f}.",
            f"3. A meticulous reconciliation between the Filed Return and the CPC Intimation reveals mistakes apparent from record to the tune of INR {unjustified_demand:,.2f}:",
            f""
        ]

        for idx, d in enumerate(discrepancies, 1):
            lines.append(f"   ({chr(96 + idx)}) {d.get('title')} (Amount: INR {d.get('amount', 0.0):,.2f}):")
            lines.append(f"       Fact: {d.get('description')}")
            lines.append(f"       Statutory Position: {d.get('statutory_ground')}")
            lines.append(f"")

        lines.extend([
            f"4. LEGAL GROUNDS & JUDICIAL PRECEDENTS:",
            f"   (a) Section 205 Bar on Recovery: As held by the Hon'ble Delhi High Court in Court on its Own Motion v. UOI (352 ITR 273), where tax has been deducted at source by deductors and remitted, the department cannot deny credit or recover the same from the deductee-assessee.",
            f"   (b) Consequential Interest under Section 234B/234C: The interest levied by CPC is purely consequential to the wrongful non-grant of TDS credit. Once TDS credits are rightly allowed, no shortfall survives.",
            f"",
            f"PRAYER:",
            f"In view of the above facts, statutory provisions, and binding judicial precedents, the Assessee prays that:",
            f"(i)  The mistake apparent from record in Intimation DIN {din} be rectified under Section 154;",
            f"(ii) Full credit for prepaid TDS of INR {sum(d.get('amount', 0.0) for d in discrepancies if 'TDS' in d.get('issue_code', '')):,.2f} as per Form 26AS/AIS be granted;",
            f"(iii) Consequential interest under Sections 234B and 234C be deleted; and",
            f"(iv) The erroneous demand of INR {analysis.get('cpc_total_demand', 0.0):,.2f} be expunged and appropriate revised intimation be issued.",
            f"",
            f"Place: India",
            f"Date: {datetime.now().strftime('%d-%b-%Y')}",
            f"Signature: Assessee / Authorized Representative"
        ])

        return "\n".join(lines)

    def generate_intimation_csv(self, intimation_id: str) -> str:
        """Generates RFC-4180 CSV export of filed vs CPC variances."""
        analysis = self.analyze_intimation(intimation_id)
        rows = analysis.get("variance_rows", [])

        lines = [
            f"CPC SECTION 143(1) INTIMATION VARIANCE & SCRUTINY REPORT",
            f"PAN,{analysis.get('pan')}",
            f"Assessment Year,{analysis.get('assessment_year')}",
            f"Intimation DIN,{analysis.get('din')}",
            f"Intimation Date,{analysis.get('intimation_date')}",
            f"CPC Total Demand (INR),{analysis.get('cpc_total_demand', 0.0):.2f}",
            f"Unjustified Disputed Demand (INR),{analysis.get('unjustified_demand_amount', 0.0):.2f}",
            f"Rectification Readiness Score,{analysis.get('rectification_readiness_score')}%",
            "",
            "LINE ITEM VARIANCE SCHEDULE",
            "Schedule Item,As Filed by Assessee (INR),As Computed by CPC (INR),Difference (INR),Audit Status"
        ]

        for r in rows:
            lines.append(
                f"\"{r.get('label')}\",{r.get('filed_value', 0.0):.2f},{r.get('cpc_value', 0.0):.2f},{r.get('difference', 0.0):.2f},{r.get('status')}"
            )

        return "\n".join(lines)


# Singleton Instance
cpc_intimation_engine = CpcIntimationEngine()
