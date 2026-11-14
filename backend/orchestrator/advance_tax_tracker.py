"""
backend/orchestrator/advance_tax_tracker.py

Quarterly Advance Tax Payment Tracker & Challan Ingestion Engine.
Manages ITNS 280 / TIN 2.0 Advance Tax payment receipts, tracks quarterly compliance
against statutory deadlines, and computes exact interest liabilities under Section 234C and Section 234B.

Statutory Rules & Provisions:
1. Section 208: Advance tax obligation applies if net tax liability >= ₹10,000 for the FY.
2. Section 234C (Deferment of advance tax):
   - Q1 (on or before 15 June): >= 15% (Safe harbor: >= 12% avoids interest) -> 1% per month for 3 months.
   - Q2 (on or before 15 Sept): >= 45% (Safe harbor: >= 36% avoids interest) -> 1% per month for 3 months.
   - Q3 (on or before 15 Dec): >= 75% -> 1% per month for 3 months.
   - Q4 (on or before 15 March): 100% -> 1% for 1 month.
   - Proviso: Capital gains arising after installment deadlines are sheltered from prior-quarter interest.
3. Section 234B (Default in advance tax payment):
   - 1% per month if total advance tax paid before 31st March < 90% of assessed tax liability.
"""
from __future__ import annotations

import json
import logging
import os
from datetime import date, datetime
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger(__name__)

CHALLAN_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "data", "advance_tax_challans.json"
)

# Statutory Installment Deadlines and Percentages
STATUTORY_QUARTERS = [
    {
        "quarter": "Q1",
        "deadline_label": "15th June",
        "month": 6,
        "day": 15,
        "cumulative_pct": 15.0,
        "safe_harbor_pct": 12.0,
        "interest_months_234c": 3,
    },
    {
        "quarter": "Q2",
        "deadline_label": "15th September",
        "month": 9,
        "day": 15,
        "cumulative_pct": 45.0,
        "safe_harbor_pct": 36.0,
        "interest_months_234c": 3,
    },
    {
        "quarter": "Q3",
        "deadline_label": "15th December",
        "month": 12,
        "day": 15,
        "cumulative_pct": 75.0,
        "safe_harbor_pct": 75.0,
        "interest_months_234c": 3,
    },
    {
        "quarter": "Q4",
        "deadline_label": "15th March",
        "month": 3,
        "day": 15,
        "cumulative_pct": 100.0,
        "safe_harbor_pct": 100.0,
        "interest_months_234c": 1,
    },
]


class AdvanceTaxTracker:
    """Manages ITNS 280 challan records and computes Section 234C & 234B interest compliance."""

    def __init__(self, data_file: str = CHALLAN_FILE_PATH, seed_defaults: bool = True):
        self.data_file = data_file
        self.seed_defaults = seed_defaults
        self._ensure_file()

    def _ensure_file(self) -> None:
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        if not os.path.exists(self.data_file):
            if self.seed_defaults:
                self.seed_default_challans()
            else:
                self._save_challans([])

    def _load_challans(self) -> List[Dict[str, Any]]:
        try:
            if os.path.exists(self.data_file):
                with open(self.data_file, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception as e:
            logger.error(f"Failed to load challans from {self.data_file}: {e}")
        return []

    def _save_challans(self, challans: List[Dict[str, Any]]) -> None:
        try:
            with open(self.data_file, "w", encoding="utf-8") as f:
                json.dump(challans, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save challans to {self.data_file}: {e}")

    # ── Challan Management ───────────────────────────────────────────────────

    def log_challan(self, data: Dict[str, Any]) -> Dict[str, Any]:
        """Logs a new ITNS 280 or TIN 2.0 advance tax payment receipt."""
        self._ensure_file()
        fy = str(data.get("financial_year") or "2024-25").strip()
        ts = datetime.now()
        challan_id = data.get("challan_id") or f"CHAL-{fy.replace('/', '-')}-{ts.strftime('%Y%m%d%H%M%S')}"

        entry = {
            "challan_id": challan_id,
            "financial_year": fy,
            "assessment_year": data.get("assessment_year") or f"20{int(fy[-2:]) + 1}-{int(fy[-2:]) + 2}",
            "taxpayer_pan": str(data.get("taxpayer_pan") or "ABCDE1234F").upper(),
            "taxpayer_name": str(data.get("taxpayer_name") or "Manvendra Pratap Singh"),
            "minor_head": str(data.get("minor_head") or "100 - Advance Tax"),
            "bsr_code": str(data.get("bsr_code") or "0002345").strip(),
            "challan_no": str(data.get("challan_no") or "12345").strip(),
            "tender_date": str(data.get("tender_date") or ts.strftime("%Y-%m-%d")),
            "amount_paid": float(data.get("amount_paid") or 0.0),
            "bank_name": str(data.get("bank_name") or "HDFC Bank"),
            "quarter": str(data.get("quarter") or self.determine_quarter_from_date(data.get("tender_date"), fy)),
            "notes": str(data.get("notes") or ""),
            "created_at": ts.isoformat(),
        }

        challans = self._load_challans()
        # Avoid duplicate challan IDs
        challans = [c for c in challans if c.get("challan_id") != challan_id]
        challans.insert(0, entry)
        self._save_challans(challans)
        return entry

    def list_challans(
        self,
        financial_year: Optional[str] = None,
        pan: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Returns all logged challans, optionally filtered by FY or PAN."""
        challans = self._load_challans()

        if financial_year and financial_year != "ALL":
            challans = [c for c in challans if c.get("financial_year") == financial_year]
        if pan and pan != "ALL":
            challans = [c for c in challans if c.get("taxpayer_pan") == pan.upper()]
        return challans

    def delete_challan(self, challan_id: str) -> bool:
        """Deletes a challan by ID."""
        challans = self._load_challans()
        new_list = [c for c in challans if c.get("challan_id") != challan_id]
        if len(new_list) < len(challans):
            self._save_challans(new_list)
            return True
        return False

    @staticmethod
    def determine_quarter_from_date(tender_date_str: Optional[str], fy: str = "2024-25") -> str:
        """Assigns an advance tax installment quarter based on tender payment date."""
        try:
            start_year = int(fy.split("-")[0])
        except Exception:
            start_year = 2024

        d = date.today()
        if tender_date_str:
            try:
                d = datetime.strptime(str(tender_date_str)[:10], "%Y-%m-%d").date()
            except Exception:
                pass

        if d <= date(start_year, 6, 15):
            return "Q1"
        elif d <= date(start_year, 9, 15):
            return "Q2"
        elif d <= date(start_year, 12, 15):
            return "Q3"
        else:
            return "Q4"

    # ── Statutory Compliance & Interest Computation Engine ───────────────────

    def compute_compliance(
        self,
        financial_year: str = "2024-25",
        total_tax_payable: float = 0.0,
        quarterly_accrued_tax: Optional[Dict[str, float]] = None,
        pan: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Computes Section 234C and Section 234B advance tax compliance:
        - Reconciles paid challans against statutory 4-quarter percentages (15%, 45%, 75%, 100%).
        - Evaluates Section 234C safe-harbors (12% for Q1, 36% for Q2).
        - Computes 1% per month interest liabilities.
        - Identifies upcoming deadlines and outstanding tax dues.
        """
        try:
            start_year = int(financial_year.split("-")[0])
        except Exception:
            start_year = 2024

        challans = self.list_challans(financial_year=financial_year, pan=pan)

        # Aggregate payments by quarter
        paid_by_quarter: Dict[str, float] = {"Q1": 0.0, "Q2": 0.0, "Q3": 0.0, "Q4": 0.0}
        for ch in challans:
            q = ch.get("quarter", "Q4").upper()
            if q in paid_by_quarter:
                paid_by_quarter[q] += float(ch.get("amount_paid") or 0.0)

        total_advance_tax_paid = sum(paid_by_quarter.values())
        cumulative_paid = 0.0
        quarter_details = []
        total_234c_interest = 0.0

        today = date.today()
        upcoming_installment = None

        for q_info in STATUTORY_QUARTERS:
            q_code = str(q_info["quarter"])
            target_pct = float(q_info["cumulative_pct"])
            safe_harbor_pct = float(q_info["safe_harbor_pct"])
            int_months = int(q_info["interest_months_234c"])
            q_month = int(q_info["month"])
            q_day = int(q_info["day"])

            # Deadline date
            d_year = start_year if q_month >= 4 else (start_year + 1)
            deadline_date = date(d_year, q_month, q_day)

            # Cumulative tax required
            # If capital gains occurred progressively, use the progressive quarterly tax
            if quarterly_accrued_tax and q_code in quarterly_accrued_tax:
                effective_tax_base = float(quarterly_accrued_tax[q_code])
            else:
                effective_tax_base = total_tax_payable

            req_cumulative_amt = round((effective_tax_base * target_pct / 100.0), 2)
            safe_harbor_amt = round((effective_tax_base * safe_harbor_pct / 100.0), 2)

            q_paid = paid_by_quarter.get(q_code, 0.0)
            cumulative_paid += q_paid

            # Shortfall calculation
            shortfall = max(0.0, req_cumulative_amt - cumulative_paid)
            has_passed = today > deadline_date

            # Section 234C Interest logic
            # Obligation applies only if total tax >= ₹10,000 (Section 208)
            q_interest = 0.0
            if total_tax_payable >= 10000.0 and has_passed:
                # If cumulative paid is below safe harbor amount, calculate interest on full target shortfall
                if cumulative_paid < safe_harbor_amt:
                    # 1% per month for the statutory duration
                    q_interest = round(shortfall * 0.01 * int_months, 2)
                    total_234c_interest += q_interest

            # Status classification
            if cumulative_paid >= req_cumulative_amt:
                status = "FULLY_PAID"
                status_severity = "SUCCESS"
            elif cumulative_paid >= safe_harbor_amt:
                status = "SAFE_HARBOR_MET"
                status_severity = "INFO"
            elif has_passed:
                status = "INTEREST_ACCRUED"
                status_severity = "ERROR"
            else:
                status = "UPCOMING_DUE"
                status_severity = "WARNING"

            # Check next upcoming deadline
            if not upcoming_installment and not has_passed:
                days_left = (deadline_date - today).days
                upcoming_installment = {
                    "quarter": q_code,
                    "deadline_date": deadline_date.isoformat(),
                    "deadline_label": q_info["deadline_label"],
                    "days_remaining": max(0, days_left),
                    "target_amount": req_cumulative_amt,
                    "already_paid": cumulative_paid,
                    "amount_due": max(0.0, req_cumulative_amt - cumulative_paid),
                }

            matching_challans = [c for c in challans if c.get("quarter") == q_code]

            quarter_details.append({
                "quarter": q_code,
                "deadline_date": deadline_date.isoformat(),
                "deadline_label": q_info["deadline_label"],
                "statutory_pct": target_pct,
                "safe_harbor_pct": safe_harbor_pct,
                "required_cumulative_amount": req_cumulative_amt,
                "quarter_paid_amount": round(q_paid, 2),
                "cumulative_paid_amount": round(cumulative_paid, 2),
                "shortfall": round(shortfall, 2),
                "interest_234c": q_interest,
                "status": status,
                "status_severity": status_severity,
                "challans_count": len(matching_challans),
                "challans": matching_challans,
            })

        # Section 234B Calculation (Defaults in payment of advance tax)
        # Applies if total tax >= ₹10,000 and total advance tax paid before 31-March is < 90%
        total_234b_interest = 0.0
        sec_234b_shortfall = 0.0
        if total_tax_payable >= 10000.0:
            ninety_pct_threshold = total_tax_payable * 0.90
            if total_advance_tax_paid < ninety_pct_threshold:
                sec_234b_shortfall = round(total_tax_payable - total_advance_tax_paid, 2)
                # Compute months from 1st April of AY to current date (min 1 month if past March 31)
                ay_start = date(start_year + 1, 4, 1)
                if today >= ay_start:
                    months_delay = max(1, (today.year - ay_start.year) * 12 + (today.month - ay_start.month))
                    total_234b_interest = round(sec_234b_shortfall * 0.01 * months_delay, 2)

        # Compliance percentage
        compliance_pct = round((total_advance_tax_paid / total_tax_payable * 100), 1) if total_tax_payable > 0 else 100.0
        compliance_pct = min(100.0, compliance_pct)

        return {
            "status": "success",
            "financial_year": financial_year,
            "taxpayer_pan": pan or "ALL",
            "summary": {
                "total_tax_payable": round(total_tax_payable, 2),
                "total_advance_tax_paid": round(total_advance_tax_paid, 2),
                "net_outstanding_tax": round(max(0.0, total_tax_payable - total_advance_tax_paid), 2),
                "compliance_pct": compliance_pct,
                "is_section_208_applicable": total_tax_payable >= 10000.0,
                "interest_234c_total": round(total_234c_interest, 2),
                "interest_234b_total": round(total_234b_interest, 2),
                "total_statutory_interest": round(total_234c_interest + total_234b_interest, 2),
                "total_challans_count": len(challans),
            },
            "upcoming_installment": upcoming_installment or {
                "quarter": "Q4",
                "deadline_label": "15th March",
                "deadline_date": f"{start_year + 1}-03-15",
                "days_remaining": 0,
                "target_amount": total_tax_payable,
                "already_paid": total_advance_tax_paid,
                "amount_due": max(0.0, total_tax_payable - total_advance_tax_paid),
            },
            "installments": quarter_details,
            "challans": challans,
        }

    def seed_default_challans(self) -> List[Dict[str, Any]]:
        """Pre-seeds realistic ITNS 280 challans for FY 2024-25 if ledger is empty."""
        defaults = [
            {
                "challan_id": "CHAL-202425-HDFC-Q1",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "taxpayer_pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "minor_head": "100 - Advance Tax",
                "bsr_code": "0510012",
                "challan_no": "04218",
                "tender_date": "2024-06-12",
                "amount_paid": 5000.0,
                "bank_name": "HDFC Bank Ltd",
                "quarter": "Q1",
                "notes": "Q1 Advance Tax payment via TIN 2.0 gateway",
                "created_at": datetime.now().isoformat(),
            },
            {
                "challan_id": "CHAL-202425-ICICI-Q2",
                "financial_year": "2024-25",
                "assessment_year": "2025-26",
                "taxpayer_pan": "ABCDE1234F",
                "taxpayer_name": "Manvendra Pratap Singh",
                "minor_head": "100 - Advance Tax",
                "bsr_code": "0229871",
                "challan_no": "11894",
                "tender_date": "2024-09-14",
                "amount_paid": 12000.0,
                "bank_name": "ICICI Bank Ltd",
                "quarter": "Q2",
                "notes": "Q2 Installment payment for realized equity STCG",
                "created_at": datetime.now().isoformat(),
            },
        ]
        self._save_challans(defaults)
        return defaults
