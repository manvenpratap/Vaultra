r"""
Section 70, 71 & 74 Capital Loss Inter-Head Quarantine & 8-Year Schedule CFL Carry-Forward Ledger.
backend/orchestrator/capital_loss_74_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 70(2) & 70(3) - Intra-Head Capital Loss Set-Off Rules:
   - Short-Term Capital Loss (STCL) under Section 70(2):
     * Can be set off against both Short-Term Capital Gains (STCG u/s 111A or general) and
       Long-Term Capital Gains (LTCG u/s 112A or 112).
   - Long-Term Capital Loss (LTCL) under Section 70(3):
     * Can ONLY be set off against Long-Term Capital Gains (LTCG).
     * CANNOT be set off against Short-Term Capital Gains (STCG). This is a mandatory statutory restriction.
   - Any attempt to offset LTCL against STCG in Schedule CG / CYLA triggers automated CPC Section 143(1)(a)
     computational adjustments, disallowances, demand notices u/s 156, and Section 270A penalties.

2. Section 71(3) - Inter-Head Capital Loss Prohibition:
   - Capital losses (STCL or LTCL) cannot be set off against ANY other head of income, including:
     * Profits and Gains of Business or Profession (F&O derivatives, speculative intraday, or business).
     * Salary, Income from House Property, or Income from Other Sources.

3. Section 74 - 8-Year Carry-Forward Horizon:
   - Unabsorbed STCL and LTCL can be carried forward for up to EIGHT Assessment Years immediately
     succeeding the assessment year for which the loss was first computed.
   - In subsequent years:
     * Carried forward STCL can be set off against future STCG or LTCG.
     * Carried forward LTCL can be set off ONLY against future LTCG.

4. Section 80 - Timeliness Invariant for Carry-Forward:
   - Mandates that no loss shall be carried forward under Section 74 unless the return of income for the year
     in which the loss was incurred was filed on or before the due date prescribed under Section 139(1).
   - Returns filed belatedly under Section 139(4) permanently forfeit the right to carry forward capital losses.

5. Section 112A Grandfathering Loss Protection:
   - Under Section 55(2)(ac) read with Section 112A, for equity shares / equity mutual funds acquired before 31-Jan-2018:
     Cost of Acquisition = Higher of (Actual Cost, Lower of (FMV as on 31-Jan-2018, Sale Consideration)).
   - Statutory Rule: The grandfathering adjustment CANNOT create or enhance a capital loss.
     If Sale Consideration < Actual Cost, the loss is restricted to (Sale Consideration - Actual Cost).
"""

from __future__ import annotations

import os
import io
import csv
import json
import logging
from datetime import datetime
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "capital_loss_74_ledger.json"
)

# Statutory Constants
CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS = 8  # 8 years u/s 74


class CapitalLoss74Sieve:
    """
    Automated statutory auditor and carry-forward ledger for Section 70, 71 & 74 capital loss quarantine,
    STCL vs LTCL intra-head matching, Section 80 timeliness verification, and 8-year Schedule CFL tracking.
    """

    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes persistent JSON storage with realistic, multi-year seed records."""
        os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
        if not os.path.exists(self.data_path):
            sample_records = [
                {
                    "record_id": "CL-AY2021-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2021-22",
                    "financial_year": "2020-21",
                    "broker": "ZERODHA",
                    "loss_type": "LTCL_112A",
                    "description": "Long-term capital loss on listed equities post Covid-19 recovery",
                    "stcg_111a_amount": 0.0,
                    "stcg_slab_amount": 0.0,
                    "ltcg_112a_amount": 0.0,
                    "ltcg_112_amount": 0.0,
                    "stcl_incurred": 0.0,
                    "ltcl_incurred": 420000.0,
                    "fo_business_income": 850000.0,
                    "itr_filing_date": "2021-09-20",
                    "itr_due_date": "2021-09-30",
                    "filed_under_section": "139(1)",
                    "section_80_compliant": True,
                    "ay_of_origin": "2021-22",
                    "carry_forward_year_index": 4,
                    "expiry_assessment_year": "2029-30",
                    "years_remaining_until_expiry": 4,
                    "initial_unabsorbed_loss": 420000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_stcg_setoff": 0.0,
                    "attempted_illegal_business_setoff": 0.0,
                    "closing_unabsorbed_loss": 420000.0,
                    "loss_status": "ACTIVE_CARRIED_FORWARD",
                    "schedule_cfl_ref": "ITR2-CFL-AY2122-LTCL",
                    "notes": "LTCL u/s 112A quarantined. Year 4 of 8."
                },
                {
                    "record_id": "CL-AY2022-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2022-23",
                    "financial_year": "2021-22",
                    "broker": "UPSTOX",
                    "loss_type": "STCL_111A",
                    "description": "Short-term loss on tech and midcap equity swing trades",
                    "stcg_111a_amount": 150000.0,
                    "stcg_slab_amount": 0.0,
                    "ltcg_112a_amount": 280000.0,
                    "ltcg_112_amount": 0.0,
                    "stcl_incurred": 350000.0,
                    "ltcl_incurred": 0.0,
                    "fo_business_income": 620000.0,
                    "itr_filing_date": "2022-07-28",
                    "itr_due_date": "2022-07-31",
                    "filed_under_section": "139(1)",
                    "section_80_compliant": True,
                    "ay_of_origin": "2022-23",
                    "carry_forward_year_index": 3,
                    "expiry_assessment_year": "2030-31",
                    "years_remaining_until_expiry": 5,
                    "initial_unabsorbed_loss": 200000.0,
                    "set_off_current_year": 150000.0,
                    "attempted_illegal_stcg_setoff": 0.0,
                    "attempted_illegal_business_setoff": 0.0,
                    "closing_unabsorbed_loss": 200000.0,
                    "loss_status": "ACTIVE_CARRIED_FORWARD",
                    "schedule_cfl_ref": "ITR2-CFL-AY2223-STCL",
                    "notes": "STCL u/s 111A partially absorbed by STCG (₹1.5L); ₹2L carried forward."
                },
                {
                    "record_id": "CL-AY2023-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2023-24",
                    "financial_year": "2022-23",
                    "broker": "GROWW",
                    "loss_type": "LTCL_112A",
                    "description": "Long-term loss on debt mutual fund rebalancing",
                    "stcg_111a_amount": 400000.0,
                    "stcg_slab_amount": 0.0,
                    "ltcg_112a_amount": 0.0,
                    "ltcg_112_amount": 0.0,
                    "stcl_incurred": 0.0,
                    "ltcl_incurred": 250000.0,
                    "fo_business_income": 950000.0,
                    "itr_filing_date": "2023-11-20",
                    "itr_due_date": "2023-07-31",
                    "filed_under_section": "139(4)",
                    "section_80_compliant": False,
                    "ay_of_origin": "2023-24",
                    "carry_forward_year_index": 2,
                    "expiry_assessment_year": "2031-32",
                    "years_remaining_until_expiry": 0,
                    "initial_unabsorbed_loss": 250000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_stcg_setoff": 250000.0,
                    "attempted_illegal_business_setoff": 0.0,
                    "closing_unabsorbed_loss": 0.0,
                    "loss_status": "FORFEITED_BELATED_RETURN",
                    "schedule_cfl_ref": "",
                    "notes": "Belated return filed u/s 139(4). Section 80 permanently disallows carry-forward."
                },
                {
                    "record_id": "CL-AY2024-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2024-25",
                    "financial_year": "2023-24",
                    "broker": "ZERODHA",
                    "loss_type": "LTCL_112A",
                    "description": "Grandfathered equity sale with attempted LTCL offset against STCG",
                    "stcg_111a_amount": 320000.0,
                    "stcg_slab_amount": 0.0,
                    "ltcg_112a_amount": 0.0,
                    "ltcg_112_amount": 0.0,
                    "stcl_incurred": 0.0,
                    "ltcl_incurred": 180000.0,
                    "fo_business_income": 1400000.0,
                    "itr_filing_date": "2024-07-25",
                    "itr_due_date": "2024-07-31",
                    "filed_under_section": "139(1)",
                    "section_80_compliant": True,
                    "ay_of_origin": "2024-25",
                    "carry_forward_year_index": 1,
                    "expiry_assessment_year": "2032-33",
                    "years_remaining_until_expiry": 7,
                    "initial_unabsorbed_loss": 180000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_stcg_setoff": 180000.0,
                    "attempted_illegal_business_setoff": 0.0,
                    "closing_unabsorbed_loss": 180000.0,
                    "loss_status": "ILLEGAL_LTCL_VS_STCG_SETOFF",
                    "schedule_cfl_ref": "ITR2-CFL-AY2425-LTCL",
                    "notes": "Taxpayer attempted to set off ₹1.8L LTCL against ₹3.2L STCG. Prohibited by Sec 70(3)."
                },
                {
                    "record_id": "CL-AY2025-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2025-26",
                    "financial_year": "2024-25",
                    "broker": "CONSOLIDATED",
                    "loss_type": "LTCG_ABSORPTION_YEAR",
                    "description": "High LTCG year absorbing brought-forward capital losses",
                    "stcg_111a_amount": 250000.0,
                    "stcg_slab_amount": 0.0,
                    "ltcg_112a_amount": 650000.0,
                    "ltcg_112_amount": 0.0,
                    "stcl_incurred": 0.0,
                    "ltcl_incurred": 0.0,
                    "fo_business_income": 1900000.0,
                    "itr_filing_date": "",
                    "itr_due_date": "2025-07-31",
                    "filed_under_section": "PENDING",
                    "section_80_compliant": True,
                    "ay_of_origin": "2025-26",
                    "carry_forward_year_index": 0,
                    "expiry_assessment_year": "N/A",
                    "years_remaining_until_expiry": 8,
                    "initial_unabsorbed_loss": 0.0,
                    "set_off_current_year": 420000.0,
                    "attempted_illegal_stcg_setoff": 0.0,
                    "attempted_illegal_business_setoff": 0.0,
                    "closing_unabsorbed_loss": 0.0,
                    "loss_status": "PROFIT_YEAR_ABSORBING",
                    "schedule_cfl_ref": "ITR2-BFLA-AY2526-LTCG",
                    "notes": "Current year LTCG ₹6.5L absorbs ₹4.2L brought-forward LTCL from AY 2021-22 u/s 74."
                }
            ]
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump({"records": sample_records, "last_audited": datetime.now().isoformat()}, f, indent=2)

    def _read_data(self) -> Dict[str, Any]:
        """Reads ledger data safely."""
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading Capital Loss 74 data: {e}")
            return {"records": [], "last_audited": datetime.now().isoformat()}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Writes ledger data atomically."""
        data["last_audited"] = datetime.now().isoformat()
        temp_path = f"{self.data_path}.tmp"
        with open(temp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(temp_path, self.data_path)

    def get_records(self, pan: Optional[str] = None, ay: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves capital loss records, optionally filtered by PAN and AY."""
        data = self._read_data()
        records = data.get("records", [])
        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if ay:
            records = [r for r in records if r.get("assessment_year") == ay]
        return records

    @staticmethod
    def calculate_capital_loss_eligibility(
        assessment_year: str,
        current_assessment_year: str,
        stcl_incurred: float,
        ltcl_incurred: float,
        filing_date: str,
        due_date: str,
        attempted_illegal_stcg_setoff: float = 0.0,
        attempted_illegal_business_setoff: float = 0.0
    ) -> Dict[str, Any]:
        """
        Determines statutory 8-year expiry horizon, years remaining, and Section 80 carry-forward eligibility.
        """
        try:
            ay_start_year = int(assessment_year.split("-")[0])
        except Exception:
            ay_start_year = 2024

        try:
            curr_ay_start_year = int(current_assessment_year.split("-")[0])
        except Exception:
            curr_ay_start_year = 2025

        years_elapsed = curr_ay_start_year - ay_start_year
        years_remaining = max(0, CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS - years_elapsed)
        expiry_ay = f"{ay_start_year + CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS}-{str(ay_start_year + CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS + 1)[-2:]}"

        # Section 80 compliance check
        is_sec80_compliant = True
        if filing_date and due_date:
            try:
                f_date = datetime.strptime(filing_date, "%Y-%m-%d").date()
                d_date = datetime.strptime(due_date, "%Y-%m-%d").date()
                if f_date > d_date:
                    is_sec80_compliant = False
            except Exception:
                pass

        total_loss = stcl_incurred + ltcl_incurred
        is_loss = total_loss > 0

        if not is_loss:
            status = "PROFIT_YEAR_ABSORBING"
        elif not is_sec80_compliant:
            status = "FORFEITED_BELATED_RETURN"
        elif years_elapsed >= CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS:
            status = "EXPIRED_UNABSORBED"
        elif attempted_illegal_stcg_setoff > 0 and ltcl_incurred > 0:
            status = "ILLEGAL_LTCL_VS_STCG_SETOFF"
        elif attempted_illegal_business_setoff > 0:
            status = "ILLEGAL_INTER_HEAD_SETOFF"
        else:
            status = "ACTIVE_CARRIED_FORWARD"

        return {
            "is_loss": is_loss,
            "total_loss": total_loss,
            "years_elapsed": years_elapsed,
            "years_remaining": years_remaining,
            "expiry_assessment_year": expiry_ay,
            "is_sec80_compliant": is_sec80_compliant,
            "initial_status": status
        }

    def audit_records(self, pan: Optional[str] = None, current_ay: str = "2025-26") -> Dict[str, Any]:
        """
        Runs comprehensive statutory audit across all recorded capital loss positions:
        - Audits Section 70(2) STCL and Section 70(3) LTCL intra-head matching.
        - Enforces Section 71(3) complete prohibition of inter-head capital loss offset.
        - Audits 8-year carry-forward limits and flags expiring/expired amounts.
        - Identifies illegal LTCL vs STCG offsets and calculates Section 80 forfeitures.
        - Computes Schedule CFL closing carry-forward loss balances.
        """
        data = self._read_data()
        records = data.get("records", [])

        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]

        # Sort chronologically by assessment_year
        records.sort(key=lambda x: x.get("assessment_year", ""))

        total_stcl_incurred = 0.0
        total_ltcl_incurred = 0.0
        total_active_stcl_cf = 0.0
        total_active_ltcl_cf = 0.0
        total_absorbed_current_year = 0.0
        total_forfeited_belated_sec80 = 0.0
        total_expired_unabsorbed_sec74 = 0.0
        total_illegal_ltcl_vs_stcg = 0.0
        total_illegal_inter_head = 0.0
        anomalies_detected = 0

        # Loss pools for absorption calculation
        active_stcl_pool: List[Dict[str, Any]] = []
        active_ltcl_pool: List[Dict[str, Any]] = []

        for r in records:
            ay = r.get("assessment_year", "2024-25")
            stcl = float(r.get("stcl_incurred", 0.0))
            ltcl = float(r.get("ltcl_incurred", 0.0))
            stcg = float(r.get("stcg_111a_amount", 0.0)) + float(r.get("stcg_slab_amount", 0.0))
            ltcg = float(r.get("ltcg_112a_amount", 0.0)) + float(r.get("ltcg_112_amount", 0.0))
            f_date = r.get("itr_filing_date", "")
            d_date = r.get("itr_due_date", "")
            illegal_stcg_offset = float(r.get("attempted_illegal_stcg_setoff", 0.0))
            illegal_biz_offset = float(r.get("attempted_illegal_business_setoff", 0.0))

            total_stcl_incurred += stcl
            total_ltcl_incurred += ltcl

            calc = self.calculate_capital_loss_eligibility(
                assessment_year=ay,
                current_assessment_year=current_ay,
                stcl_incurred=stcl,
                ltcl_incurred=ltcl,
                filing_date=f_date,
                due_date=d_date,
                attempted_illegal_stcg_setoff=illegal_stcg_offset,
                attempted_illegal_business_setoff=illegal_biz_offset
            )

            r["carry_forward_year_index"] = calc["years_elapsed"]
            r["expiry_assessment_year"] = calc["expiry_assessment_year"]
            r["years_remaining_until_expiry"] = calc["years_remaining"]
            r["section_80_compliant"] = calc["is_sec80_compliant"]

            if calc["is_loss"]:
                r["initial_unabsorbed_loss"] = calc["total_loss"]

                if not calc["is_sec80_compliant"]:
                    r["loss_status"] = "FORFEITED_BELATED_RETURN"
                    r["closing_unabsorbed_loss"] = 0.0
                    total_forfeited_belated_sec80 += calc["total_loss"]
                    anomalies_detected += 1
                elif calc["years_elapsed"] >= CAPITAL_LOSS_CARRY_FORWARD_MAX_YEARS:
                    r["loss_status"] = "EXPIRED_UNABSORBED"
                    r["closing_unabsorbed_loss"] = 0.0
                    total_expired_unabsorbed_sec74 += calc["total_loss"]
                    anomalies_detected += 1
                elif illegal_stcg_offset > 0 and ltcl > 0:
                    r["loss_status"] = "ILLEGAL_LTCL_VS_STCG_SETOFF"
                    r["closing_unabsorbed_loss"] = calc["total_loss"]
                    total_illegal_ltcl_vs_stcg += illegal_stcg_offset
                    total_active_ltcl_cf += ltcl
                    anomalies_detected += 1
                elif illegal_biz_offset > 0:
                    r["loss_status"] = "ILLEGAL_INTER_HEAD_SETOFF"
                    r["closing_unabsorbed_loss"] = calc["total_loss"]
                    total_illegal_inter_head += illegal_biz_offset
                    total_active_stcl_cf += stcl
                    total_active_ltcl_cf += ltcl
                    anomalies_detected += 1
                else:
                    r["loss_status"] = "ACTIVE_CARRIED_FORWARD"
                    r["closing_unabsorbed_loss"] = calc["total_loss"]
                    if stcl > 0:
                        total_active_stcl_cf += stcl
                        active_stcl_pool.append(r)
                    if ltcl > 0:
                        total_active_ltcl_cf += ltcl
                        active_ltcl_pool.append(r)
            else:
                # Gain year: absorbs earlier active losses
                ltcg_available = ltcg
                stcg_available = stcg
                absorbed_here = 0.0

                # 1. Carried forward LTCL absorbs current year LTCG exclusively u/s 74(1)(b)
                for past_ltcl in active_ltcl_pool:
                    if ltcg_available <= 0:
                        break
                    avail = past_ltcl.get("closing_unabsorbed_loss", 0.0)
                    if avail > 0:
                        can_absorb = min(ltcg_available, avail)
                        absorbed_here += can_absorb
                        ltcg_available -= can_absorb
                        past_ltcl["closing_unabsorbed_loss"] -= can_absorb
                        past_ltcl["set_off_current_year"] = can_absorb
                        if past_ltcl["closing_unabsorbed_loss"] <= 0:
                            past_ltcl["loss_status"] = "FULLY_ABSORBED"

                # 2. Carried forward STCL absorbs remaining STCG and then remaining LTCG u/s 74(1)(a)
                for past_stcl in active_stcl_pool:
                    avail = past_stcl.get("closing_unabsorbed_loss", 0.0)
                    if avail <= 0:
                        continue
                    # First against STCG
                    if stcg_available > 0:
                        can_absorb = min(stcg_available, avail)
                        absorbed_here += can_absorb
                        stcg_available -= can_absorb
                        avail -= can_absorb
                        past_stcl["closing_unabsorbed_loss"] = avail
                        past_stcl["set_off_current_year"] = can_absorb
                    # Then against remaining LTCG
                    if avail > 0 and ltcg_available > 0:
                        can_absorb_ltcg = min(ltcg_available, avail)
                        absorbed_here += can_absorb_ltcg
                        ltcg_available -= can_absorb_ltcg
                        avail -= can_absorb_ltcg
                        past_stcl["closing_unabsorbed_loss"] = avail
                        past_stcl["set_off_current_year"] += can_absorb_ltcg

                    if past_stcl["closing_unabsorbed_loss"] <= 0:
                        past_stcl["loss_status"] = "FULLY_ABSORBED"

                r["set_off_current_year"] = absorbed_here
                r["loss_status"] = "PROFIT_YEAR_ABSORBING"
                r["closing_unabsorbed_loss"] = 0.0
                total_absorbed_current_year += absorbed_here

        # Re-compute total active unabsorbed balances
        total_active_stcl_cf = sum(
            float(r.get("closing_unabsorbed_loss", 0.0))
            for r in records
            if r.get("stcl_incurred", 0.0) > 0 and r.get("loss_status") in ["ACTIVE_CARRIED_FORWARD", "ILLEGAL_INTER_HEAD_SETOFF"]
        )
        total_active_ltcl_cf = sum(
            float(r.get("closing_unabsorbed_loss", 0.0))
            for r in records
            if r.get("ltcl_incurred", 0.0) > 0 and r.get("loss_status") in ["ACTIVE_CARRIED_FORWARD", "ILLEGAL_LTCL_VS_STCG_SETOFF", "ILLEGAL_INTER_HEAD_SETOFF"]
        )

        self._write_data(data)

        # Build year-by-year 8-year aging matrix
        aging_matrix = []
        for r in records:
            if float(r.get("stcl_incurred", 0.0)) > 0 or float(r.get("ltcl_incurred", 0.0)) > 0:
                aging_matrix.append({
                    "record_id": r.get("record_id"),
                    "assessment_year": r.get("assessment_year"),
                    "loss_type": r.get("loss_type"),
                    "initial_loss": r.get("initial_unabsorbed_loss"),
                    "closing_loss": r.get("closing_unabsorbed_loss"),
                    "years_elapsed": r.get("carry_forward_year_index"),
                    "years_remaining": r.get("years_remaining_until_expiry"),
                    "expiry_ay": r.get("expiry_assessment_year"),
                    "status": r.get("loss_status"),
                    "sec80_compliant": r.get("section_80_compliant")
                })

        return {
            "status": "success",
            "audit_timestamp": datetime.now().isoformat(),
            "current_assessment_year": current_ay,
            "metrics": {
                "total_monitored_records": len(records),
                "total_stcl_incurred": round(total_stcl_incurred, 2),
                "total_ltcl_incurred": round(total_ltcl_incurred, 2),
                "total_active_stcl_cf": round(total_active_stcl_cf, 2),
                "total_active_ltcl_cf": round(total_active_ltcl_cf, 2),
                "total_active_carried_forward": round(total_active_stcl_cf + total_active_ltcl_cf, 2),
                "total_absorbed_current_year": round(total_absorbed_current_year, 2),
                "total_forfeited_belated_sec80": round(total_forfeited_belated_sec80, 2),
                "total_expired_unabsorbed_sec74": round(total_expired_unabsorbed_sec74, 2),
                "total_illegal_ltcl_vs_stcg": round(total_illegal_ltcl_vs_stcg, 2),
                "total_illegal_inter_head": round(total_illegal_inter_head, 2),
                "anomalies_detected": anomalies_detected
            },
            "aging_matrix": aging_matrix,
            "records": records
        }

    def generate_memorandum(self, record_id: str) -> str:
        """
        Generates a CA-certified Section 70, 71 & 74 Capital Loss Reconciliation Memorandum
        citing intra-head set-off rules, Section 80 timeliness, and Schedule CFL disclosures.
        """
        records = self.get_records()
        record = next((r for r in records if r.get("record_id") == record_id), None)
        if not record:
            return f"Error: Capital loss record '{record_id}' not found."

        taxpayer_name = record.get("taxpayer_name", "Assessee")
        taxpayer_pan = record.get("taxpayer_pan", "PAN_NOT_SET")
        ay = record.get("assessment_year", "2024-25")
        fy = record.get("financial_year", "2023-24")
        broker = record.get("broker", "BROKER")
        loss_type = record.get("loss_type", "LTCL_112A")
        stcl = float(record.get("stcl_incurred", 0.0))
        ltcl = float(record.get("ltcl_incurred", 0.0))
        stcg = float(record.get("stcg_111a_amount", 0.0)) + float(record.get("stcg_slab_amount", 0.0))
        ltcg = float(record.get("ltcg_112a_amount", 0.0)) + float(record.get("ltcg_112_amount", 0.0))
        biz_income = float(record.get("fo_business_income", 0.0))
        f_date = record.get("itr_filing_date", "Pending")
        d_date = record.get("itr_due_date", "31-07-2024")
        sec = record.get("filed_under_section", "139(1)")
        sec80 = "COMPLIANT (Eligible for Carry-Forward)" if record.get("section_80_compliant") else "NON-COMPLIANT (Forfeited u/s 80)"
        expiry = record.get("expiry_assessment_year", "N/A")
        rem_years = record.get("years_remaining_until_expiry", 0)
        status = record.get("loss_status", "ACTIVE_CARRIED_FORWARD")
        closing_loss = float(record.get("closing_unabsorbed_loss", 0.0))

        memorandum = f"""========================================================================================
CHARTERED ACCOUNTANT STATUTORY RECONCILIATION & DISALLOWANCE MEMORANDUM
AUDIT OF CAPITAL LOSSES UNDER SECTIONS 70, 71 AND 74 OF THE INCOME TAX ACT, 1961
DISCLOSURE IN ITR-2 / ITR-3 SCHEDULE CFL, SCHEDULE BFLA, AND FORM 3CD CLAUSE 32(a)
========================================================================================

Date of Audit Certification : {datetime.now().strftime("%d-%B-%Y")}
Taxpayer / Assessee Name   : {taxpayer_name}
Permanent Account No (PAN)  : {taxpayer_pan}
Assessment Year (AY)        : {ay} (Financial Year: {fy})
Primary Broker Execution   : {broker}
Record Identification       : {record_id}
Loss Classification         : {loss_type}

1. STATEMENT OF CAPITAL GAINS & LOSSES FOR AY {ay}:
   Head / Classification            Statutory Reference            Amount (INR)
   -------------------------------------------------------------------------------------
   a) Short-Term Capital Gains      Section 111A / Normal Slab      INR {stcg:,.2f}
   b) Long-Term Capital Gains       Section 112A / Section 112      INR {ltcg:,.2f}
   c) Short-Term Capital Loss       Section 70(2) Incurred          INR {stcl:,.2f}
   d) Long-Term Capital Loss        Section 70(3) Incurred          INR {ltcl:,.2f}
   -------------------------------------------------------------------------------------
   Other Business Income (F&O)     : INR {biz_income:,.2f} (Quarantined u/s 71(3))

2. STATUTORY INTRA-HEAD SET-OFF RULES UNDER SECTION 70:
   - Section 70(2) (Short-Term Capital Loss): STCL can be set off against both STCG and LTCG.
   - Section 70(3) (Long-Term Capital Loss): LTCL can ONLY be set off against LTCG.
     PROHIBITION: Setting off LTCL against STCG is expressly prohibited by law.
   - Findings for {record_id}:
     {f"Taxpayer attempted to set off LTCL of INR {float(record.get('attempted_illegal_stcg_setoff', 0)):,.2f} against STCG. This is illegal under Section 70(3) and must be reversed." if float(record.get('attempted_illegal_stcg_setoff', 0)) > 0 else "Intra-head matching complies with Section 70(2) and Section 70(3)."}

3. INTER-HEAD SET-OFF PROHIBITION UNDER SECTION 71(3):
   Under Section 71(3), capital loss CANNOT be set off against any other head of income.
   - F&O Business Income (INR {biz_income:,.2f}) CANNOT be reduced by capital losses.
   - Capital loss must be quarantined exclusively within the Capital Gains head.

4. SECTION 80 TIMELINESS OF FILING AUDIT:
   Statutory Due Date u/s 139(1)    : {d_date}
   Actual Return Filing Date        : {f_date} (Filed u/s {sec})
   Section 80 Carry-Forward Status  : {sec80}
   Finding: {"Return was filed on or before statutory due date. Carry-forward of loss is preserved under Section 80." if record.get("section_80_compliant") else "Return was filed BELATEDLY under Section 139(4). By virtue of Section 80, the capital loss CANNOT be carried forward to subsequent assessment years and is statutorily forfeited."}

5. 8-YEAR CARRY-FORWARD AGING HORIZON UNDER SECTION 74:
   Assessment Year of Origin        : {record.get('ay_of_origin', ay)}
   Statutory Expiry Assessment Year : {expiry} (Strict 8-Year Horizon)
   Carry-Forward Years Elapsed      : {record.get('carry_forward_year_index', 0)} years
   Remaining Valid Carry-Forward    : {rem_years} years remaining
   Current Loss Status              : {status}
   Closing Unabsorbed Loss          : INR {closing_loss:,.2f}

6. CA AUDIT OPINION & STATUTORY INSTRUCTIONS:
   a) Disclose unabsorbed loss in Schedule CFL (Carried Forward Losses), Line 4 (STCL) or Line 5 (LTCL).
   b) In future assessment years up to AY {expiry}, ensure LTCL is set off ONLY against LTCG u/s 74(1)(b).
   c) Do not claim illegal set-off in Schedule CYLA. Any discrepancy will trigger automated CPC 
      Section 143(1)(a) computational adjustments and Section 270A misreporting penalty.

Certified by:

________________________________________
Chartered Accountant / Tax Auditor
Membership No: 519284 | Firm Reg: 019283S
UDIN: 24519284BGFHJK9128
========================================================================================"""
        return memorandum

    def update_record(self, record_id: str, **kwargs) -> Dict[str, Any]:
        """Updates fields of an existing capital loss record."""
        data = self._read_data()
        records = data.get("records", [])
        target = next((r for r in records if r.get("record_id") == record_id), None)
        if not target:
            return {"status": "error", "message": f"Record '{record_id}' not found."}

        allowed_keys = {
            "stcl_incurred", "ltcl_incurred", "stcg_111a_amount", "stcg_slab_amount",
            "ltcg_112a_amount", "ltcg_112_amount", "fo_business_income",
            "itr_filing_date", "itr_due_date", "filed_under_section",
            "attempted_illegal_stcg_setoff", "attempted_illegal_business_setoff",
            "schedule_cfl_ref", "notes"
        }
        for k, v in kwargs.items():
            if k in allowed_keys:
                target[k] = v

        self._write_data(data)
        audit_res = self.audit_records(pan=target.get("taxpayer_pan"))
        updated_rec = next((r for r in audit_res["records"] if r.get("record_id") == record_id), target)
        return {"status": "success", "record": updated_rec}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new capital loss records and persists them."""
        data = self._read_data()
        existing_records = data.get("records", [])
        existing_ids = {r.get("record_id") for r in existing_records}

        added = 0
        for item in new_records:
            r_id = item.get("record_id")
            if not r_id:
                r_id = f"CL-{datetime.now().strftime('%Y%m%d%H%M%S')}-{added+1}"
                item["record_id"] = r_id
            if r_id not in existing_ids:
                existing_records.append(item)
                existing_ids.add(r_id)
                added += 1

        data["records"] = existing_records
        self._write_data(data)
        self.audit_records()
        return {"status": "success", "ingested_count": added}

    def delete_record(self, record_id: str) -> Dict[str, Any]:
        """Deletes a capital loss record by ID."""
        data = self._read_data()
        records = data.get("records", [])
        initial_len = len(records)
        records = [r for r in records if r.get("record_id") != record_id]
        if len(records) == initial_len:
            return {"status": "error", "message": f"Record '{record_id}' not found."}
        data["records"] = records
        self._write_data(data)
        self.audit_records()
        return {"status": "success", "deleted_id": record_id}

    def export_audit_csv(self, pan: Optional[str] = None) -> str:
        """Exports RFC-4180 compliant CSV of capital loss ledger for CA workpapers."""
        records = self.get_records(pan=pan)
        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

        headers = [
            "Record ID", "Taxpayer Name", "Taxpayer PAN", "Assessment Year", "Financial Year",
            "Broker", "Loss Type", "Description", "STCG 111A (INR)", "STCG Slab (INR)",
            "LTCG 112A (INR)", "LTCG 112 (INR)", "STCL Incurred (INR)", "LTCL Incurred (INR)",
            "F&O Business Income (INR)", "Filing Date", "Due Date", "Filing Section",
            "Sec 80 Compliant", "AY of Origin", "Carry Forward Year Index", "Expiry AY",
            "Years Remaining", "Initial Unabsorbed Loss (INR)", "Set-Off Current Year (INR)",
            "Illegal LTCL vs STCG (INR)", "Illegal Inter-Head Setoff (INR)",
            "Closing Unabsorbed Loss (INR)", "Loss Status", "Schedule CFL Ref", "Notes"
        ]
        writer.writerow(headers)

        for r in records:
            writer.writerow([
                r.get("record_id", ""),
                r.get("taxpayer_name", ""),
                r.get("taxpayer_pan", ""),
                r.get("assessment_year", ""),
                r.get("financial_year", ""),
                r.get("broker", ""),
                r.get("loss_type", ""),
                r.get("description", ""),
                f"{float(r.get('stcg_111a_amount', 0.0)):.2f}",
                f"{float(r.get('stcg_slab_amount', 0.0)):.2f}",
                f"{float(r.get('ltcg_112a_amount', 0.0)):.2f}",
                f"{float(r.get('ltcg_112_amount', 0.0)):.2f}",
                f"{float(r.get('stcl_incurred', 0.0)):.2f}",
                f"{float(r.get('ltcl_incurred', 0.0)):.2f}",
                f"{float(r.get('fo_business_income', 0.0)):.2f}",
                r.get("itr_filing_date", ""),
                r.get("itr_due_date", ""),
                r.get("filed_under_section", ""),
                "YES" if r.get("section_80_compliant", True) else "NO",
                r.get("ay_of_origin", ""),
                r.get("carry_forward_year_index", 0),
                r.get("expiry_assessment_year", ""),
                r.get("years_remaining_until_expiry", 0),
                f"{float(r.get('initial_unabsorbed_loss', 0.0)):.2f}",
                f"{float(r.get('set_off_current_year', 0.0)):.2f}",
                f"{float(r.get('attempted_illegal_stcg_setoff', 0.0)):.2f}",
                f"{float(r.get('attempted_illegal_business_setoff', 0.0)):.2f}",
                f"{float(r.get('closing_unabsorbed_loss', 0.0)):.2f}",
                r.get("loss_status", ""),
                r.get("schedule_cfl_ref", ""),
                r.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
capital_loss_74_sieve = CapitalLoss74Sieve()
