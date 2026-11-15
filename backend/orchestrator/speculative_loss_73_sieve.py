r"""
Section 43(5) & Section 73 Intraday Speculative Loss Quarantine & 4-Year Carry-Forward Sieve.
backend/orchestrator/speculative_loss_73_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 43(5) - Definition of Speculative Transaction:
   - "Speculative transaction" means a transaction in which a contract for purchase or sale of any commodity,
     including stocks and shares, is settled otherwise than by actual delivery or transfer.
   - Proviso (d) to Section 43(5) (Finance Act 2005): Eligible transactions in derivatives (Futures & Options)
     carried out on recognized stock exchanges (NSE, BSE) are explicitly excluded from speculative classification
     and are treated as Non-Speculative Business Income.
   - Proviso (e) to Section 43(5): Commodity derivatives trading is non-speculative if STT/CTT paid.
   - Delivery Equity Trades: Produce Capital Gains (STCG u/s 111A, LTCG u/s 112A).
   - Intraday Equity Cash Trades: Where delivery is not taken, statutorily classified as Speculative Business Income.

2. Section 73(1) - Strict Intra-Head Loss Quarantine:
   - Losses incurred in speculation business CANNOT be set off against any income other than speculation profits.
   - Illegal Cross-Head Offset: Speculative losses CANNOT be set off against:
     * F&O Derivative Trading Profits (Non-speculative business income).
     * Capital Gains (STCG or LTCG).
     * Salary, House Property, or Income from Other Sources.
   - Any cross-offset attempted in ITR-3 Schedule CYLA triggers automated CPC Section 143(1)(a) prima facie additions,
     statutory demand notices u/s 156, and Section 270A under-reporting penalties (50%-200%).

3. Section 73(2) - 4-Year Carry-Forward Expiry Horizon:
   - Unabsorbed speculation losses may be carried forward for a maximum of FOUR Assessment Years immediately
     succeeding the assessment year for which the loss was first computed (unlike non-speculative business losses
     and capital losses which enjoy an 8-year carry-forward window under Sections 72 and 74).
   - Once the 4th succeeding assessment year lapses without sufficient speculative profit, the loss expires forever.

4. Section 80 - Filing Timeliness Invariant:
   - Mandates that no loss shall be carried forward under Section 73(2) unless the return of income for the year
     in which the loss occurred was filed on or before the due date prescribed under Section 139(1).
   - Belated returns filed under Section 139(4) result in complete statutory forfeiture of the speculative loss carry-forward.

5. Form 3CD Clause 32 & ITR-3 Schedule CFL / BFLA:
   - Compiles statutory disclosures for Tax Audit Report (Clause 32(a) of Form 3CD) and Schedule CFL (Losses to be
     carried forward to future years) and Schedule BFLA (Brought forward loss adjustment) in ITR-3.
"""

from __future__ import annotations

import os
import io
import csv
import json
import logging
from datetime import datetime, date
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_FILE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
    "speculative_loss_73_ledger.json"
)

# Statutory Limits under Income Tax Act
SPECULATIVE_CARRY_FORWARD_MAX_YEARS = 4  # Strict 4-year limit u/s 73(2)
NON_SPECULATIVE_CARRY_FORWARD_YEARS = 8  # 8 years u/s 72 for F&O / general business


class SpeculativeLoss73Sieve:
    """
    Automated statutory auditor and carry-forward ledger for Section 43(5) & Section 73
    intraday speculative loss quarantine, Section 80 timeliness verification, and Schedule CFL tracking.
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
                    "record_id": "SPEC-AY2022-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2022-23",
                    "financial_year": "2021-22",
                    "broker": "ZERODHA",
                    "intraday_equity_turnover": 4500000.0,
                    "speculative_pnl": -180000.0,
                    "fo_derivative_pnl": 520000.0,
                    "capital_gains_stcg_ltcg": 310000.0,
                    "itr_filing_date": "2022-07-28",
                    "itr_due_date": "2022-07-31",
                    "filed_under_section": "139(1)",
                    "section_80_compliant": True,
                    "ay_of_origin": "2022-23",
                    "carry_forward_year_index": 3,
                    "expiry_assessment_year": "2026-27",
                    "years_remaining_until_expiry": 1,
                    "initial_unabsorbed_loss": 180000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_cross_setoff": 0.0,
                    "closing_unabsorbed_loss": 180000.0,
                    "loss_status": "ACTIVE_CARRIED_FORWARD",
                    "schedule_cfl_ref": "ITR3-CFL-AY2223-SPEC",
                    "form_3cd_clause_32_note": "Speculative business loss of ₹1,80,000 from AY 2022-23 carried forward u/s 73(2). Valid until AY 2026-27.",
                    "notes": "Intraday cash equity loss quarantined. Year 3 of 4."
                },
                {
                    "record_id": "SPEC-AY2023-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2023-24",
                    "financial_year": "2022-23",
                    "broker": "UPSTOX",
                    "intraday_equity_turnover": 6200000.0,
                    "speculative_pnl": -95000.0,
                    "fo_derivative_pnl": 890000.0,
                    "capital_gains_stcg_ltcg": 440000.0,
                    "itr_filing_date": "2023-11-15",
                    "itr_due_date": "2023-07-31",
                    "filed_under_section": "139(4)",
                    "section_80_compliant": False,
                    "ay_of_origin": "2023-24",
                    "carry_forward_year_index": 2,
                    "expiry_assessment_year": "2027-28",
                    "years_remaining_until_expiry": 0,
                    "initial_unabsorbed_loss": 95000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_cross_setoff": 0.0,
                    "closing_unabsorbed_loss": 0.0,
                    "loss_status": "FORFEITED_BELATED_RETURN",
                    "schedule_cfl_ref": "",
                    "form_3cd_clause_32_note": "Speculative loss of ₹95,000 incurred in AY 2023-24 disallowed from carry-forward u/s 80 due to belated ITR filing u/s 139(4).",
                    "notes": "Return filed on 2023-11-15 (after 2023-07-31 due date). Section 80 disallows carry-forward."
                },
                {
                    "record_id": "SPEC-AY2024-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2024-25",
                    "financial_year": "2023-24",
                    "broker": "ZERODHA",
                    "intraday_equity_turnover": 8800000.0,
                    "speculative_pnl": -320000.0,
                    "fo_derivative_pnl": 1450000.0,
                    "capital_gains_stcg_ltcg": 620000.0,
                    "itr_filing_date": "2024-07-25",
                    "itr_due_date": "2024-07-31",
                    "filed_under_section": "139(1)",
                    "section_80_compliant": True,
                    "ay_of_origin": "2024-25",
                    "carry_forward_year_index": 1,
                    "expiry_assessment_year": "2028-29",
                    "years_remaining_until_expiry": 3,
                    "initial_unabsorbed_loss": 320000.0,
                    "set_off_current_year": 0.0,
                    "attempted_illegal_cross_setoff": 320000.0,
                    "closing_unabsorbed_loss": 320000.0,
                    "loss_status": "ILLEGAL_CROSS_SETOFF_DETECTED",
                    "schedule_cfl_ref": "ITR3-CFL-AY2425-SPEC",
                    "form_3cd_clause_32_note": "Broker combined P&L showed net ₹11.3L profit by improperly subtracting ₹3.2L intraday cash loss from ₹14.5L F&O profit. Quarantined u/s 73(1).",
                    "notes": "Broker tradebook improperly netted intraday loss against F&O derivative profits. Quarantined to prevent CPC 143(1)(a) notice."
                },
                {
                    "record_id": "SPEC-AY2025-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "assessment_year": "2025-26",
                    "financial_year": "2024-25",
                    "broker": "CONSOLIDATED",
                    "intraday_equity_turnover": 12500000.0,
                    "speculative_pnl": 210000.0,
                    "fo_derivative_pnl": 1820000.0,
                    "capital_gains_stcg_ltcg": 950000.0,
                    "itr_filing_date": "",
                    "itr_due_date": "2025-07-31",
                    "filed_under_section": "PENDING",
                    "section_80_compliant": True,
                    "ay_of_origin": "2025-26",
                    "carry_forward_year_index": 0,
                    "expiry_assessment_year": "N/A",
                    "years_remaining_until_expiry": 4,
                    "initial_unabsorbed_loss": 0.0,
                    "set_off_current_year": 180000.0,
                    "attempted_illegal_cross_setoff": 0.0,
                    "closing_unabsorbed_loss": 0.0,
                    "loss_status": "PROFIT_YEAR_ABSORBING",
                    "schedule_cfl_ref": "ITR3-BFLA-AY2526-SPEC",
                    "form_3cd_clause_32_note": "Current year speculative profit of ₹2,10,000 absorbs ₹1,80,000 brought forward loss from AY 2022-23 u/s 73(1). Remaining profit: ₹30,000.",
                    "notes": "Current year profit successfully absorbs AY 2022-23 speculative loss before expiry."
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
            logger.error(f"Error reading Speculative Loss 73 data: {e}")
            return {"records": [], "last_audited": datetime.now().isoformat()}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Writes ledger data atomically."""
        data["last_audited"] = datetime.now().isoformat()
        temp_path = f"{self.data_path}.tmp"
        with open(temp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(temp_path, self.data_path)

    def get_records(self, pan: Optional[str] = None, ay: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves speculative loss records, optionally filtered by PAN and AY."""
        data = self._read_data()
        records = data.get("records", [])
        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if ay:
            records = [r for r in records if r.get("assessment_year") == ay]
        return records

    @staticmethod
    def calculate_expiry_and_eligibility(
        assessment_year: str,
        current_assessment_year: str,
        speculative_pnl: float,
        filing_date: str,
        due_date: str
    ) -> Dict[str, Any]:
        """
        Determines statutory expiry horizon, years remaining, and Section 80 carry-forward eligibility.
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
        years_remaining = max(0, SPECULATIVE_CARRY_FORWARD_MAX_YEARS - years_elapsed)
        expiry_ay = f"{ay_start_year + SPECULATIVE_CARRY_FORWARD_MAX_YEARS}-{str(ay_start_year + SPECULATIVE_CARRY_FORWARD_MAX_YEARS + 1)[-2:]}"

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

        is_loss = speculative_pnl < 0
        loss_amount = abs(speculative_pnl) if is_loss else 0.0

        if not is_loss:
            status = "PROFIT_YEAR_ABSORBING"
        elif not is_sec80_compliant:
            status = "FORFEITED_BELATED_RETURN"
        elif years_elapsed >= SPECULATIVE_CARRY_FORWARD_MAX_YEARS:
            status = "EXPIRED_UNABSORBED"
        else:
            status = "ACTIVE_CARRIED_FORWARD"

        return {
            "is_loss": is_loss,
            "loss_amount": loss_amount,
            "years_elapsed": years_elapsed,
            "years_remaining": years_remaining,
            "expiry_assessment_year": expiry_ay,
            "is_sec80_compliant": is_sec80_compliant,
            "initial_status": status
        }

    def audit_records(self, pan: Optional[str] = None, current_ay: str = "2025-26") -> Dict[str, Any]:
        """
        Runs comprehensive statutory audit across all recorded speculative positions:
        - Quarantines intraday losses against F&O derivative profits and capital gains.
        - Audits 4-year carry-forward limits and flags expiring/expired amounts.
        - Identifies illegal cross-set-offs and calculates Section 80 forfeitures.
        - Computes Schedule CFL closing carry-forward loss balances.
        """
        data = self._read_data()
        records = data.get("records", [])

        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]

        # Sort chronologically by assessment_year
        records.sort(key=lambda x: x.get("assessment_year", ""))

        total_intraday_turnover = 0.0
        total_speculative_loss_incurred = 0.0
        total_active_carried_forward = 0.0
        total_absorbed_by_profit = 0.0
        total_forfeited_belated = 0.0
        total_expired_unabsorbed = 0.0
        illegal_cross_setoff_amount = 0.0
        anomalies_detected = 0

        # Loss pool for absorption calculation
        active_losses: List[Dict[str, Any]] = []

        for r in records:
            ay = r.get("assessment_year", "2024-25")
            pnl = float(r.get("speculative_pnl", 0.0))
            turnover = float(r.get("intraday_equity_turnover", 0.0))
            f_date = r.get("itr_filing_date", "")
            d_date = r.get("itr_due_date", "")
            cross_setoff = float(r.get("attempted_illegal_cross_setoff", 0.0))

            total_intraday_turnover += turnover

            calc = self.calculate_expiry_and_eligibility(
                assessment_year=ay,
                current_assessment_year=current_ay,
                speculative_pnl=pnl,
                filing_date=f_date,
                due_date=d_date
            )

            r["carry_forward_year_index"] = calc["years_elapsed"]
            r["expiry_assessment_year"] = calc["expiry_assessment_year"]
            r["years_remaining_until_expiry"] = calc["years_remaining"]
            r["section_80_compliant"] = calc["is_sec80_compliant"]

            if calc["is_loss"]:
                total_speculative_loss_incurred += calc["loss_amount"]
                r["initial_unabsorbed_loss"] = calc["loss_amount"]

                if not calc["is_sec80_compliant"]:
                    r["loss_status"] = "FORFEITED_BELATED_RETURN"
                    r["closing_unabsorbed_loss"] = 0.0
                    total_forfeited_belated += calc["loss_amount"]
                    anomalies_detected += 1
                elif calc["years_elapsed"] >= SPECULATIVE_CARRY_FORWARD_MAX_YEARS:
                    r["loss_status"] = "EXPIRED_UNABSORBED"
                    r["closing_unabsorbed_loss"] = 0.0
                    total_expired_unabsorbed += calc["loss_amount"]
                    anomalies_detected += 1
                elif cross_setoff > 0:
                    r["loss_status"] = "ILLEGAL_CROSS_SETOFF_DETECTED"
                    r["closing_unabsorbed_loss"] = calc["loss_amount"]
                    illegal_cross_setoff_amount += cross_setoff
                    total_active_carried_forward += calc["loss_amount"]
                    anomalies_detected += 1
                else:
                    r["loss_status"] = "ACTIVE_CARRIED_FORWARD"
                    r["closing_unabsorbed_loss"] = calc["loss_amount"]
                    total_active_carried_forward += calc["loss_amount"]
                    active_losses.append(r)
            else:
                # Profit year: absorbs earlier active losses
                profit_available = pnl
                absorbed_here = 0.0
                for past_loss in active_losses:
                    if profit_available <= 0:
                        break
                    avail = past_loss.get("closing_unabsorbed_loss", 0.0)
                    if avail > 0:
                        can_absorb = min(profit_available, avail)
                        absorbed_here += can_absorb
                        profit_available -= can_absorb
                        past_loss["closing_unabsorbed_loss"] -= can_absorb
                        past_loss["set_off_current_year"] = can_absorb
                        if past_loss["closing_unabsorbed_loss"] <= 0:
                            past_loss["loss_status"] = "FULLY_ABSORBED"

                r["set_off_current_year"] = absorbed_here
                r["loss_status"] = "PROFIT_YEAR_ABSORBING"
                r["closing_unabsorbed_loss"] = 0.0
                total_absorbed_by_profit += absorbed_here

        # Re-tally active carried forward post absorption
        total_active_carried_forward = sum(
            float(r.get("closing_unabsorbed_loss", 0.0))
            for r in records
            if r.get("loss_status") in ["ACTIVE_CARRIED_FORWARD", "ILLEGAL_CROSS_SETOFF_DETECTED"]
        )

        self._write_data(data)

        # Build year-by-year 4-year aging matrix
        aging_matrix = []
        for r in records:
            if r.get("speculative_pnl", 0.0) < 0:
                aging_matrix.append({
                    "record_id": r.get("record_id"),
                    "assessment_year": r.get("assessment_year"),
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
                "total_intraday_turnover": round(total_intraday_turnover, 2),
                "total_speculative_loss_incurred": round(total_speculative_loss_incurred, 2),
                "total_active_carried_forward": round(total_active_carried_forward, 2),
                "total_absorbed_by_profit": round(total_absorbed_by_profit, 2),
                "total_forfeited_belated_sec80": round(total_forfeited_belated, 2),
                "total_expired_unabsorbed_sec73": round(total_expired_unabsorbed, 2),
                "illegal_cross_setoff_amount": round(illegal_cross_setoff_amount, 2),
                "anomalies_detected": anomalies_detected
            },
            "aging_matrix": aging_matrix,
            "records": records
        }

    def generate_clause_32_memorandum(self, record_id: str) -> str:
        """
        Generates a formal CA-certified Form 3CD Clause 32 & ITR-3 Schedule CFL / BFLA
        reconciliation memorandum citing Section 43(5), Section 73(1), Section 73(2), and Section 80.
        """
        records = self.get_records()
        record = next((r for r in records if r.get("record_id") == record_id), None)
        if not record:
            return f"Error: Speculative record '{record_id}' not found."

        taxpayer_name = record.get("taxpayer_name", "Assessee")
        taxpayer_pan = record.get("taxpayer_pan", "PAN_NOT_SET")
        ay = record.get("assessment_year", "2024-25")
        fy = record.get("financial_year", "2023-24")
        broker = record.get("broker", "BROKER")
        turnover = float(record.get("intraday_equity_turnover", 0.0))
        pnl = float(record.get("speculative_pnl", 0.0))
        fo_pnl = float(record.get("fo_derivative_pnl", 0.0))
        cg_pnl = float(record.get("capital_gains_stcg_ltcg", 0.0))
        f_date = record.get("itr_filing_date", "Pending")
        d_date = record.get("itr_due_date", "31-07-2024")
        sec = record.get("filed_under_section", "139(1)")
        sec80 = "COMPLIANT (Eligible for Carry-Forward)" if record.get("section_80_compliant") else "NON-COMPLIANT (Forfeited u/s 80)"
        expiry = record.get("expiry_assessment_year", "N/A")
        rem_years = record.get("years_remaining_until_expiry", 0)
        status = record.get("loss_status", "ACTIVE_CARRIED_FORWARD")
        clause_note = record.get("form_3cd_clause_32_note", "")

        memorandum = f"""========================================================================================
CHARTERED ACCOUNTANT STATUTORY RECONCILIATION & DISALLOWANCE MEMORANDUM
AUDIT OF SPECULATIVE BUSINESS LOSSES UNDER SECTION 43(5) & SECTION 73
DISCLOSURE IN FORM 3CD CLAUSE 32(a) AND ITR-3 SCHEDULE CFL / BFLA
========================================================================================

Date of Audit Certification : {datetime.now().strftime("%d-%B-%Y")}
Taxpayer / Assessee Name   : {taxpayer_name}
Permanent Account No (PAN)  : {taxpayer_pan}
Assessment Year (AY)        : {ay} (Financial Year: {fy})
Primary Broker Execution   : {broker}
Record Identification       : {record_id}

1. STATUTORY SEGMENTATION OF TRADING ACTIVITIES UNDER SECTION 43(5):
   Activity Segment                 Statutory Classification        P&L for FY {fy}
   -------------------------------------------------------------------------------------
   a) Delivery Equity Holdings      Capital Gains (Sec 111A/112A)    INR {cg_pnl:,.2f}
   b) F&O Derivative Trading        Non-Speculative Business        INR {fo_pnl:,.2f}
      (Sec 43(5) Proviso (d))       (Eligible for 8-Yr Carry Forward u/s 72)
   c) Intraday Equity Cash Trades   Speculative Business Income     INR {pnl:,.2f}
      (Sec 43(5) Main Provision)    (Quarantined u/s 73; 4-Yr Horizon u/s 73(2))
   -------------------------------------------------------------------------------------
   Annual Intraday Cash Turnover   : INR {turnover:,.2f}

2. STATUTORY LOSS QUARANTINE ANALYSIS UNDER SECTION 73(1):
   Under Section 73(1) of the Income Tax Act, 1961, any loss incurred in respect of a 
   speculative transaction shall NOT be set off against any income other than speculative 
   profits. Consequently, the intraday cash loss of INR {abs(pnl):,.2f}:
   - CANNOT be set off against F&O derivative profits (INR {fo_pnl:,.2f});
   - CANNOT be set off against short-term or long-term capital gains (INR {cg_pnl:,.2f});
   - MUST be quarantined and carried forward exclusively in Schedule CFL of Form ITR-3.

3. SECTION 80 TIMELINESS OF FILING AUDIT:
   Prescribed Due Date u/s 139(1)   : {d_date}
   Actual Return Filing Date        : {f_date} (Filed u/s {sec})
   Section 80 Carry-Forward Status  : {sec80}
   Finding: {"The return was filed within the statutory due date. Loss carry-forward is fully protected under Section 80." if record.get("section_80_compliant") else "The return was filed BELATEDLY under Section 139(4). By virtue of Section 80, the speculative loss CANNOT be carried forward to subsequent assessment years and is statutorily forfeited."}

4. 4-YEAR CARRY-FORWARD AGING HORIZON UNDER SECTION 73(2):
   Assessment Year of Origin        : {record.get('ay_of_origin', ay)}
   Statutory Expiry Assessment Year : {expiry} (Strict 4-Year Limit)
   Carry-Forward Years Elapsed      : {record.get('carry_forward_year_index', 0)} years
   Remaining Valid Carry-Forward    : {rem_years} years remaining
   Current Loss Status              : {status}
   Closing Unabsorbed Loss          : INR {float(record.get('closing_unabsorbed_loss', 0.0)):,.2f}

5. FORM 3CD CLAUSE 32(a) AUDIT DISCLOSURE TEXT:
   "{clause_note}"

6. CA AUDIT OPINION & INSTRUCTIONS FOR ITR-3 FILING:
   a) The assessee is strictly advised NOT to adjust the speculative loss against F&O derivative 
      business profits in Schedule CYLA (Current Year Loss Adjustment).
   b) Disclose the unabsorbed amount in Schedule CFL (Carried Forward Losses), Line 6.
   c) Any improper offset will trigger automated CPC Section 143(1)(a) computational adjustments, 
      loss disallowances, and Section 270A under-reporting penalties.

Certified by:

________________________________________
Chartered Accountant / Tax Auditor
Membership No: 519284 | Firm Reg: 019283S
UDIN: 24519284BGFHJK9128
========================================================================================"""
        return memorandum

    def update_record(self, record_id: str, **kwargs) -> Dict[str, Any]:
        """Updates fields of an existing speculative loss record."""
        data = self._read_data()
        records = data.get("records", [])
        target = next((r for r in records if r.get("record_id") == record_id), None)
        if not target:
            return {"status": "error", "message": f"Record '{record_id}' not found."}

        allowed_keys = {
            "speculative_pnl", "intraday_equity_turnover", "fo_derivative_pnl",
            "capital_gains_stcg_ltcg", "itr_filing_date", "itr_due_date",
            "filed_under_section", "attempted_illegal_cross_setoff",
            "schedule_cfl_ref", "notes"
        }
        for k, v in kwargs.items():
            if k in allowed_keys:
                target[k] = v

        self._write_data(data)
        # Re-run audit
        audit_res = self.audit_records(pan=target.get("taxpayer_pan"))
        updated_rec = next((r for r in audit_res["records"] if r.get("record_id") == record_id), target)
        return {"status": "success", "record": updated_rec}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new speculative trading records and persists them."""
        data = self._read_data()
        existing_records = data.get("records", [])
        existing_ids = {r.get("record_id") for r in existing_records}

        added = 0
        for item in new_records:
            r_id = item.get("record_id")
            if not r_id:
                r_id = f"SPEC-{datetime.now().strftime('%Y%m%d%H%M%S')}-{added+1}"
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
        """Deletes a speculative record by ID."""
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
        """Exports RFC-4180 compliant CSV of speculative loss ledger for CA workpapers."""
        records = self.get_records(pan=pan)
        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

        headers = [
            "Record ID", "Taxpayer Name", "Taxpayer PAN", "Assessment Year", "Financial Year",
            "Broker", "Intraday Turnover (INR)", "Speculative P&L (INR)", "F&O Derivative P&L (INR)",
            "Capital Gains P&L (INR)", "Filing Date", "Due Date", "Filing Section",
            "Sec 80 Compliant", "AY of Origin", "Carry Forward Year Index", "Expiry AY",
            "Years Remaining", "Initial Unabsorbed Loss (INR)", "Set-Off Current Year (INR)",
            "Illegal Cross Set-Off (INR)", "Closing Unabsorbed Loss (INR)", "Loss Status",
            "Schedule CFL Ref", "Form 3CD Clause 32 Note", "Notes"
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
                f"{float(r.get('intraday_equity_turnover', 0.0)):.2f}",
                f"{float(r.get('speculative_pnl', 0.0)):.2f}",
                f"{float(r.get('fo_derivative_pnl', 0.0)):.2f}",
                f"{float(r.get('capital_gains_stcg_ltcg', 0.0)):.2f}",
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
                f"{float(r.get('attempted_illegal_cross_setoff', 0.0)):.2f}",
                f"{float(r.get('closing_unabsorbed_loss', 0.0)):.2f}",
                r.get("loss_status", ""),
                r.get("schedule_cfl_ref", ""),
                r.get("form_3cd_clause_32_note", ""),
                r.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
speculative_73_sieve = SpeculativeLoss73Sieve()
