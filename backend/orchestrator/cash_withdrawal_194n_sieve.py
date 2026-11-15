r"""
Section 194N & Section 269SU Cash Withdrawal Banking TDS Sieve & High-Volume Trading Account Audit Engine.
backend/orchestrator/cash_withdrawal_194n_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 194N (TDS on Cash Withdrawals from Banks / Post Offices):
   - Obligation on banking companies, co-operative banks, and post offices to deduct tax at source (TDS)
     on cash withdrawals made by any person from one or more accounts maintained with that bank.
   - Threshold & Rate Schedule (Post Finance Act 2020 amendment):
     * Category A: Regular ITR Filers (Assessee who has filed return of income under Section 139(1) for
       any of the 3 assessment years preceding the previous year):
       - Up to ₹1,00,00,000 (₹1 Crore) aggregate per bank in an FY: 0% TDS (Exempt).
       - Exceeding ₹1,00,00,000 aggregate: 2% TDS on the amount in excess of ₹1 Crore.
     * Category B: Non-Filers / Defaulters (First Proviso to Section 194N: assessee who has NOT filed returns
       for all 3 preceding assessment years for which the due date under Section 139(1) has expired):
       - Up to ₹20,00,000 (₹20 Lakhs) aggregate per bank in an FY: 0% TDS.
       - Exceeding ₹20,00,000 up to ₹1,00,00,000: 2% TDS on amount exceeding ₹20 Lakhs.
       - Exceeding ₹1,00,00,000: 5% TDS on amount exceeding ₹1 Crore.

2. Statutory Exemptions & Non-Applicability (Second Proviso & CBDT Notifications):
   - CBDT Notification No. 70/2019: Authorized stock brokers and clearing members operating on recognized
     stock exchanges withdrawing cash for authorized settlement activities.
   - CBDT Notification No. 70/2019 & 80/2019: Commission agents and traders operating in Agricultural Produce
     Market Committee (APMC) mandis under State APMC Acts.
   - CBDT Notification No. 9/2020: Authorized Dealers (AD Category-I) and Full-Fledged Money Changers (FFMC)
     licensed by RBI.
   - White-label ATM operators and Business Correspondents (BCs) of banks.

3. Section 269ST & Section 269SU Audit Trail (Form 3CD Clause 31):
   - Section 269ST restricts receipt of cash of ₹2,00,000 or more in aggregate from a person in a day,
     in respect of a single transaction, or transactions relating to one event/occasion (100% penalty under 271DA).
   - High-volume trading desk cash withdrawals $\ge$ ₹2,00,000 require cross-verification and Form 3CD Clause 31
     affirmative documentation to prove permissible account-holder self-drawdowns.

4. Form 26AS Part A / AIS Reconciliation & Legal Requisition Generator:
   - Audits actual bank deductions against statutory rates, detecting wrongful non-filer classification (2%/5%)
     applied to regular ITR filers due to banking portal sync failures.
   - Generates CA-certified Section 194N Regular Filer Verification & Bank Exemption Declarations citing
     Section 139(1) ITR-V acknowledgments and demanding immediate refund / Form 26Q corrections.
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
    "cash_withdrawal_194n_ledger.json"
)

# Statutory Constants under Section 194N & Section 269ST
REGULAR_FILER_THRESHOLD = 10000000.0       # ₹1 Crore (₹10,000,000)
REGULAR_FILER_TCS_RATE = 2.0               # 2% on excess over ₹1 Crore
NON_FILER_TIER1_THRESHOLD = 2000000.0      # ₹20 Lakhs (₹2,000,000)
NON_FILER_TIER1_RATE = 2.0                 # 2% on ₹20L to ₹1Cr
NON_FILER_TIER2_THRESHOLD = 10000000.0     # ₹1 Crore (₹10,000,000)
NON_FILER_TIER2_RATE = 5.0                 # 5% on excess over ₹1 Crore
SECTION_269ST_DAILY_LIMIT = 200000.0       # ₹2,00,000 daily threshold


class CashWithdrawal194nSieve:
    """
    Automated statutory auditor and declaration generator for Section 194N cash withdrawal banking TDS,
    regular filer acknowledgment verification, Form 26AS Part A reconciliation, and Section 269ST audit tracking.
    """

    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes persistent JSON storage with realistic, verified seed records."""
        os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
        if not os.path.exists(self.data_path):
            sample_records = [
                {
                    "withdrawal_id": "CW-2025-HDFC-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "transaction_date": "2024-05-10",
                    "bank_name": "HDFC BANK LIMITED",
                    "bank_branch": "Koramangala, Bangalore",
                    "account_number": "50200012345678",
                    "account_type": "CURRENT_ACCOUNT",
                    "deductor_tan": "BLRH01928F",
                    "withdrawal_amount": 3000000.0,
                    "cumulative_fy_bank_withdrawals": 3000000.0,
                    "withdrawal_purpose": "TRADING_FLOOR_OPERATIONS",
                    "purpose_description": "Trading desk operational liquidity and cash collateral disbursement",
                    "is_regular_filer": True,
                    "itr_v_history": [
                        {"ay": "2023-24", "ack_no": "992817263541", "filed_date": "2023-07-28", "section": "139(1)"},
                        {"ay": "2022-23", "ack_no": "881726354129", "filed_date": "2022-07-25", "section": "139(1)"},
                        {"ay": "2021-22", "ack_no": "771625341908", "filed_date": "2021-09-15", "section": "139(1)"}
                    ],
                    "exemption_category": "NONE",
                    "statutory_tds_rate_pct": 0.0,
                    "actual_tds_rate_pct": 2.0,
                    "statutory_tds_amount": 0.0,
                    "actual_tds_deducted": 20000.0,
                    "excess_tds_deducted": 20000.0,
                    "tds_deposited_26as": 20000.0,
                    "tds_uncredited_amount": 0.0,
                    "challan_bsr_code": "0510012",
                    "challan_serial_no": "00281",
                    "form_26as_ref": "26AS-194N-HDFC-20000",
                    "section_269st_risk": True,
                    "clause_31_form_3cd_note": "Single withdrawal of ₹30,00,000 on 2024-05-10 from own current account audited under Section 269ST. Disclosed in Form 3CD Clause 31(ba) as permissible self-withdrawal.",
                    "compliance_status": "WRONGFUL_NON_FILER_HIGHER_RATE",
                    "notes": "Bank erroneously classified compliant regular filer as non-filer and charged 2% on excess over ₹20L."
                },
                {
                    "withdrawal_id": "CW-2025-ICICI-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "transaction_date": "2024-08-20",
                    "bank_name": "ICICI BANK LIMITED",
                    "bank_branch": "Indiranagar, Bangalore",
                    "account_number": "000405012345",
                    "account_type": "CURRENT_ACCOUNT",
                    "deductor_tan": "BLRI01827E",
                    "withdrawal_amount": 12000000.0,
                    "cumulative_fy_bank_withdrawals": 12000000.0,
                    "withdrawal_purpose": "MARGIN_FUNDING_SETTLEMENT",
                    "purpose_description": "High-volume institutional settlement funding",
                    "is_regular_filer": True,
                    "itr_v_history": [
                        {"ay": "2023-24", "ack_no": "992817263541", "filed_date": "2023-07-28", "section": "139(1)"},
                        {"ay": "2022-23", "ack_no": "881726354129", "filed_date": "2022-07-25", "section": "139(1)"},
                        {"ay": "2021-22", "ack_no": "771625341908", "filed_date": "2021-09-15", "section": "139(1)"}
                    ],
                    "exemption_category": "NONE",
                    "statutory_tds_rate_pct": 2.0,
                    "actual_tds_rate_pct": 2.0,
                    "statutory_tds_amount": 40000.0,
                    "actual_tds_deducted": 40000.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 0.0,
                    "tds_uncredited_amount": 40000.0,
                    "challan_bsr_code": "0290045",
                    "challan_serial_no": "00593",
                    "form_26as_ref": "",
                    "section_269st_risk": True,
                    "clause_31_form_3cd_note": "Single withdrawal of ₹1,20,00,000 on 2024-08-20 audited under Section 269ST. Disclosed in Form 3CD Clause 31(ba).",
                    "compliance_status": "UNCREDITED_TDS_26AS_MISMATCH",
                    "notes": "TDS deducted accurately at 2% on ₹20L excess above ₹1Cr, but bank failed to upload Q2 Form 26Q credit to 26AS."
                },
                {
                    "withdrawal_id": "CW-2025-SBI-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "transaction_date": "2024-10-05",
                    "bank_name": "STATE BANK OF INDIA",
                    "bank_branch": "MG Road, Bangalore",
                    "account_number": "30987654321",
                    "account_type": "CURRENT_ACCOUNT",
                    "deductor_tan": "BLRS02938D",
                    "withdrawal_amount": 5000000.0,
                    "cumulative_fy_bank_withdrawals": 5000000.0,
                    "withdrawal_purpose": "EXEMPT_BROKER_SETTLEMENT",
                    "purpose_description": "Broker client physical share delivery & auction tender cash settlement per CBDT Notif 70/2019",
                    "is_regular_filer": True,
                    "itr_v_history": [
                        {"ay": "2023-24", "ack_no": "992817263541", "filed_date": "2023-07-28", "section": "139(1)"}
                    ],
                    "exemption_category": "EXEMPT_STOCK_BROKER_SETTLEMENT",
                    "statutory_tds_rate_pct": 0.0,
                    "actual_tds_rate_pct": 0.0,
                    "statutory_tds_amount": 0.0,
                    "actual_tds_deducted": 0.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 0.0,
                    "tds_uncredited_amount": 0.0,
                    "challan_bsr_code": "",
                    "challan_serial_no": "",
                    "form_26as_ref": "",
                    "section_269st_risk": True,
                    "clause_31_form_3cd_note": "Withdrawal of ₹50,00,000 on 2024-10-05 covered by CBDT Notification No. 70/2019 exemption for authorized broker settlements.",
                    "compliance_status": "COMPLIANT_MATCHED",
                    "notes": "Statutory broker exemption successfully accepted by SBI with nil deduction."
                },
                {
                    "withdrawal_id": "CW-2025-AXIS-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "transaction_date": "2024-11-12",
                    "bank_name": "AXIS BANK LIMITED",
                    "bank_branch": "HSR Layout, Bangalore",
                    "account_number": "918020034567890",
                    "account_type": "SAVINGS_ACCOUNT",
                    "deductor_tan": "BLRA03847C",
                    "withdrawal_amount": 450000.0,
                    "cumulative_fy_bank_withdrawals": 450000.0,
                    "withdrawal_purpose": "PERSONAL_TRADING_CAPITAL",
                    "purpose_description": "Proprietary partner distribution payout",
                    "is_regular_filer": True,
                    "itr_v_history": [
                        {"ay": "2023-24", "ack_no": "992817263541", "filed_date": "2023-07-28", "section": "139(1)"}
                    ],
                    "exemption_category": "NONE",
                    "statutory_tds_rate_pct": 0.0,
                    "actual_tds_rate_pct": 0.0,
                    "statutory_tds_amount": 0.0,
                    "actual_tds_deducted": 0.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 0.0,
                    "tds_uncredited_amount": 0.0,
                    "challan_bsr_code": "",
                    "challan_serial_no": "",
                    "form_26as_ref": "",
                    "section_269st_risk": True,
                    "clause_31_form_3cd_note": "Single cash withdrawal of ₹4,50,000 on 2024-11-12 audited under Section 269ST. Disclosed in Form 3CD Clause 31(ba).",
                    "compliance_status": "SECTION_269ST_AUDITED",
                    "notes": "Transaction is below ₹1Cr threshold (Nil TDS), audited for Form 3CD Clause 31 compliance."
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
            logger.error(f"Error reading Cash Withdrawal 194N data: {e}")
            return {"records": [], "last_audited": datetime.now().isoformat()}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Writes ledger data atomically."""
        data["last_audited"] = datetime.now().isoformat()
        temp_path = f"{self.data_path}.tmp"
        with open(temp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(temp_path, self.data_path)

    def get_records(self, pan: Optional[str] = None, fy: Optional[str] = None) -> List[Dict[str, Any]]:
        """Retrieves cash withdrawal records, optionally filtered by PAN and FY."""
        data = self._read_data()
        records = data.get("records", [])
        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if fy:
            records = [r for r in records if r.get("financial_year") == fy]
        return records

    @staticmethod
    def calculate_statutory_tds(
        withdrawal_amount: float,
        prior_cumulative_withdrawals: float,
        is_regular_filer: bool,
        exemption_category: str = "NONE"
    ) -> Dict[str, float]:
        """
        Calculates exact statutory TDS under Section 194N.
        
        Args:
            withdrawal_amount: Current withdrawal amount in INR.
            prior_cumulative_withdrawals: Sum of prior withdrawals from this bank in this FY.
            is_regular_filer: True if filed return under Sec 139(1) in any of 3 preceding AYs.
            exemption_category: Specific CBDT exemption category or 'NONE'.
            
        Returns:
            Dict containing statutory_tds_amount and effective statutory_tds_rate_pct.
        """
        if exemption_category != "NONE":
            return {"statutory_tds_amount": 0.0, "statutory_tds_rate_pct": 0.0}

        new_cumulative = prior_cumulative_withdrawals + withdrawal_amount

        if is_regular_filer:
            # Regular Filer: 0% up to ₹1 Crore; 2% on excess over ₹1 Crore
            if prior_cumulative_withdrawals >= REGULAR_FILER_THRESHOLD:
                # Prior already exceeded ₹1Cr, entire current withdrawal taxed @ 2%
                taxable_amount = withdrawal_amount
            elif new_cumulative > REGULAR_FILER_THRESHOLD:
                # Crossed ₹1Cr on this transaction
                taxable_amount = new_cumulative - REGULAR_FILER_THRESHOLD
            else:
                taxable_amount = 0.0

            tds_amount = round(taxable_amount * (REGULAR_FILER_TCS_RATE / 100.0), 2)
            effective_rate = round((tds_amount / withdrawal_amount * 100.0), 2) if withdrawal_amount > 0 else 0.0
            return {"statutory_tds_amount": tds_amount, "statutory_tds_rate_pct": effective_rate}
        else:
            # Non-Filer: 0% up to ₹20L; 2% between ₹20L and ₹1Cr; 5% on excess over ₹1Cr
            def calc_cumulative_non_filer_tax(total: float) -> float:
                if total <= NON_FILER_TIER1_THRESHOLD:
                    return 0.0
                elif total <= NON_FILER_TIER2_THRESHOLD:
                    return (total - NON_FILER_TIER1_THRESHOLD) * (NON_FILER_TIER1_RATE / 100.0)
                else:
                    tier1_tax = (NON_FILER_TIER2_THRESHOLD - NON_FILER_TIER1_THRESHOLD) * (NON_FILER_TIER1_RATE / 100.0)
                    tier2_tax = (total - NON_FILER_TIER2_THRESHOLD) * (NON_FILER_TIER2_RATE / 100.0)
                    return tier1_tax + tier2_tax

            tax_on_new = calc_cumulative_non_filer_tax(new_cumulative)
            tax_on_prior = calc_cumulative_non_filer_tax(prior_cumulative_withdrawals)
            tds_amount = round(tax_on_new - tax_on_prior, 2)
            effective_rate = round((tds_amount / withdrawal_amount * 100.0), 2) if withdrawal_amount > 0 else 0.0
            return {"statutory_tds_amount": tds_amount, "statutory_tds_rate_pct": effective_rate}

    def audit_records(self, pan: Optional[str] = None, fy: Optional[str] = None) -> Dict[str, Any]:
        """
        Runs automated statutory audit across all recorded cash withdrawals,
        detecting wrongful non-filer 2%/5% charges, uncredited Form 26AS TDS,
        and Section 269ST daily thresholds.
        """
        data = self._read_data()
        records = data.get("records", [])

        if pan:
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if fy:
            records = [r for r in records if r.get("financial_year") == fy]

        # Sort chronologically by transaction_date for cumulative tracking
        records.sort(key=lambda x: x.get("transaction_date", ""))

        bank_cumulatives: Dict[str, float] = {}

        total_withdrawal_volume = 0.0
        total_statutory_tds = 0.0
        total_actual_tds = 0.0
        total_excess_tds = 0.0
        total_uncredited_tds = 0.0
        anomalies_detected = 0
        section_269st_flags = 0

        for r in records:
            bank_name = r.get("bank_name", "UNKNOWN_BANK")
            amount = float(r.get("withdrawal_amount", 0.0))
            is_regular_filer = bool(r.get("is_regular_filer", True))
            exemption = r.get("exemption_category", "NONE")

            prior_bank_cum = bank_cumulatives.get(bank_name, 0.0)
            calc_res = self.calculate_statutory_tds(
                withdrawal_amount=amount,
                prior_cumulative_withdrawals=prior_bank_cum,
                is_regular_filer=is_regular_filer,
                exemption_category=exemption
            )

            statutory_tds = calc_res["statutory_tds_amount"]
            statutory_rate = calc_res["statutory_tds_rate_pct"]

            new_bank_cum = prior_bank_cum + amount
            bank_cumulatives[bank_name] = new_bank_cum

            actual_tds = float(r.get("actual_tds_deducted", 0.0))
            tds_26as = float(r.get("tds_deposited_26as", 0.0))

            excess_tds = max(0.0, round(actual_tds - statutory_tds, 2))
            uncredited_tds = max(0.0, round(actual_tds - tds_26as, 2))

            # Section 269ST check (Daily cash transaction >= ₹2 Lakhs)
            sec_269st_risk = amount >= SECTION_269ST_DAILY_LIMIT
            if sec_269st_risk:
                section_269st_flags += 1
                clause_note = (
                    f"Cash withdrawal of ₹{amount:,.2f} on {r.get('transaction_date')} from "
                    f"{r.get('account_type', 'CURRENT_ACCOUNT')} audited under Section 269ST. "
                    f"Disclosed in Form 3CD Clause 31(ba) as permissible self-withdrawal."
                )
            else:
                clause_note = ""

            # Determine compliance status
            if actual_tds > statutory_tds:
                if exemption != "NONE":
                    status = "EXEMPT_TRANSACTION_WRONGFULLY_TAXED"
                elif is_regular_filer and new_bank_cum <= REGULAR_FILER_THRESHOLD:
                    status = "WRONGFUL_NON_FILER_HIGHER_RATE"
                elif is_regular_filer and actual_tds > statutory_tds:
                    status = "WRONGFUL_NON_FILER_HIGHER_RATE"
                else:
                    status = "OVER_DEDUCTED_TDS"
                anomalies_detected += 1
            elif actual_tds > 0 and uncredited_tds > 0:
                status = "UNCREDITED_TDS_26AS_MISMATCH"
                anomalies_detected += 1
            elif sec_269st_risk:
                status = "SECTION_269ST_AUDITED"
            else:
                status = "COMPLIANT_MATCHED"

            # Update record values in-place
            r["cumulative_fy_bank_withdrawals"] = new_bank_cum
            r["statutory_tds_rate_pct"] = statutory_rate
            r["statutory_tds_amount"] = statutory_tds
            r["excess_tds_deducted"] = excess_tds
            r["tds_uncredited_amount"] = uncredited_tds
            r["section_269st_risk"] = sec_269st_risk
            r["clause_31_form_3cd_note"] = clause_note
            r["compliance_status"] = status

            total_withdrawal_volume += amount
            total_statutory_tds += statutory_tds
            total_actual_tds += actual_tds
            total_excess_tds += excess_tds
            total_uncredited_tds += uncredited_tds

        # Persist updated values
        self._write_data(data)

        # Compute threshold consumption across banks
        bank_threshold_summary = []
        for b_name, cum_amt in bank_cumulatives.items():
            bank_threshold_summary.append({
                "bank_name": b_name,
                "cumulative_withdrawals": cum_amt,
                "threshold_limit": REGULAR_FILER_THRESHOLD,
                "threshold_utilized": min(cum_amt, REGULAR_FILER_THRESHOLD),
                "threshold_remaining": max(0.0, REGULAR_FILER_THRESHOLD - cum_amt),
                "excess_over_threshold": max(0.0, cum_amt - REGULAR_FILER_THRESHOLD)
            })

        return {
            "status": "success",
            "audit_timestamp": datetime.now().isoformat(),
            "metrics": {
                "total_monitored_records": len(records),
                "total_withdrawal_volume": round(total_withdrawal_volume, 2),
                "total_statutory_tds": round(total_statutory_tds, 2),
                "total_actual_tds": round(total_actual_tds, 2),
                "total_excess_tds_recoverable": round(total_excess_tds, 2),
                "total_uncredited_tds_26as": round(total_uncredited_tds, 2),
                "total_section_269st_flags": section_269st_flags,
                "anomalies_detected": anomalies_detected,
                "banks_monitored": len(bank_cumulatives)
            },
            "bank_threshold_summary": bank_threshold_summary,
            "records": records
        }

    def generate_bank_requisition_notice(self, withdrawal_id: str) -> str:
        """
        Generates a CA-certified Section 194N Regular Filer Verification & Bank Exemption Declaration,
        citing Section 139(1) ITR acknowledgments and demanding immediate refund / Form 26Q correction.
        """
        records = self.get_records()
        record = next((r for r in records if r.get("withdrawal_id") == withdrawal_id), None)
        if not record:
            return f"Error: Cash withdrawal record '{withdrawal_id}' not found."

        taxpayer_name = record.get("taxpayer_name", "Assessee")
        taxpayer_pan = record.get("taxpayer_pan", "PAN_NOT_SET")
        fy = record.get("financial_year", "2024-25")
        bank_name = record.get("bank_name", "THE AUTHORIZED BANKING COMPANY")
        branch = record.get("bank_branch", "Branch")
        acc_no = record.get("account_number", "XXXXXXXXXXXX")
        tan = record.get("deductor_tan", "TAN_NOT_SET")
        with_date = record.get("transaction_date", datetime.now().strftime("%Y-%m-%d"))
        with_amt = float(record.get("withdrawal_amount", 0.0))
        actual_tds = float(record.get("actual_tds_deducted", 0.0))
        stat_tds = float(record.get("statutory_tds_amount", 0.0))
        excess_tds = float(record.get("excess_tds_deducted", 0.0))
        bsr = record.get("challan_bsr_code", "N/A")
        challan_sno = record.get("challan_serial_no", "N/A")
        itr_history = record.get("itr_v_history", [])

        itr_rows = ""
        for idx, item in enumerate(itr_history, start=1):
            itr_rows += (
                f"   {idx}. Assessment Year {item.get('ay')}: Acknowledgement No. {item.get('ack_no')}, "
                f"Filed on {item.get('filed_date')} u/s {item.get('section')}\n"
            )
        if not itr_rows:
            itr_rows = "   1. Form ITR-V filed for preceding 3 assessment years under Section 139(1).\n"

        notice = f"""========================================================================================
FORMAL LEGAL DECLARATION & STATUTORY REQUISITION UNDER SECTION 194N OF INCOME TAX ACT, 1961
DEMAND FOR REVERSAL / REFUND OF WRONGFULLY DEDUCTED HIGHER-RATE TDS & FORM 26Q CORRECTION
========================================================================================

Date: {datetime.now().strftime("%d-%B-%Y")}

TO,
THE CHIEF MANAGER / DEDUCTOR AUTHORIZED OFFICER,
{bank_name},
{branch}
Deductor TAN: {tan}

SUBJECT: STATUTORY DECLARATION UNDER SECTION 194N OF THE INCOME TAX ACT, 1961 FOR FY {fy} 
         REGULAR ITR FILER CONFIRMATION - REQUISITION FOR IMMEDIATE REFUND OF EXCESS TDS 
         CHARGED ON ACCOUNT NO. {acc_no}

RESPECTED SIR / MADAM,

1. ASSESSEE IDENTIFICATION & ACCOUNT CREDENTIALS:
   Assessee Name       : {taxpayer_name}
   Permanent Account No: {taxpayer_pan}
   Bank Account Number : {acc_no} ({record.get('account_type', 'CURRENT_ACCOUNT')})
   Transaction ID      : {withdrawal_id}
   Transaction Date    : {with_date}
   Withdrawal Amount   : INR {with_amt:,.2f}

2. STATUTORY CONTEXT & APPLICABILITY UNDER SECTION 194N:
   Under Section 194N of the Income Tax Act, 1961 (inserted by Finance Act 2019 and amended by 
   Finance Act 2020), every banking company is mandated to deduct tax at source at the rate of 2% 
   on cash withdrawals exceeding INR 1,00,00,000 (Rupees One Crore) made by a person in a financial year.

   The first proviso to Section 194N imposes a lower threshold (INR 20 Lakhs) and higher rates (2% 
   between ₹20L and ₹1Cr, and 5% above ₹1Cr) EXCLUSIVELY upon non-filers who have NOT filed their 
   returns of income for all the three assessment years relevant to the three previous years for which 
   the due date under Section 139(1) has expired.

3. ESTABLISHMENT OF REGULAR FILER STATUS UNDER SECTION 139(1):
   We hereby formally submit the official e-filing Acknowledgement details proving that the assessee 
   is a regular compliant taxpayer who has filed all requisite returns under Section 139(1):
{itr_rows}
   In view of the above statutory filings, the assessee satisfies the definition of a regular filer. 
   Consequently, the higher TDS rate and the reduced ₹20 Lakhs threshold under the first proviso 
   to Section 194N ARE ENTIRELY INAPPLICABLE to the assessee.

4. STATEMENT OF WRONGFUL DEDUCTION & LOSS:
   Aggregate FY Withdrawals with Bank : INR {record.get('cumulative_fy_bank_withdrawals', with_amt):,.2f}
   Statutory Exemption Threshold     : INR 1,00,00,000.00 (One Crore)
   Statutory TDS Amount Applicable   : INR {stat_tds:,.2f} (0.00%)
   Actual TDS Deducted by Bank       : INR {actual_tds:,.2f} ({record.get('actual_tds_rate_pct', 0.0)}%)
   EXCESS TDS WRONGFULLY DEDUCTED     : INR {excess_tds:,.2f}
   Challan BSR / Serial Reference    : BSR {bsr} / SNo {challan_sno}

5. STATUTORY REQUISITION & PRAYER:
   The deduction of INR {excess_tds:,.2f} on {with_date} is contrary to Section 194N read with CBDT 
   Circulars. You are hereby formally called upon to:
   a) Immediately reverse and credit the excess TDS amount of INR {excess_tds:,.2f} to Account No. {acc_no}; OR
   b) File a correction statement in Form 26Q under Section 200(3) revising the TDS deduction to the statutory 
      applicable rate (INR {stat_tds:,.2f}) and issue an amended Form 16A Certificate;
   c) Update the bank's automated CBDT verification portal cache to classify PAN {taxpayer_pan} as an 
      exempt regular filer for all future cash withdrawals during FY {fy}.

This declaration is issued under certification of the Assessee and the Tax Consultant.

Sincerely,


__________________________________________
{taxpayer_name} (Assessee)
PAN: {taxpayer_pan}
Enclosures: Form ITR-V Acknowledgements for preceding 3 Assessment Years, Bank Statement.
========================================================================================"""
        return notice

    def update_record(self, withdrawal_id: str, **kwargs) -> Dict[str, Any]:
        """Updates fields of an existing cash withdrawal record."""
        data = self._read_data()
        records = data.get("records", [])
        target = next((r for r in records if r.get("withdrawal_id") == withdrawal_id), None)
        if not target:
            return {"status": "error", "message": f"Record '{withdrawal_id}' not found."}

        allowed_keys = {
            "actual_tds_deducted", "actual_tds_rate_pct", "tds_deposited_26as",
            "form_26as_ref", "challan_bsr_code", "challan_serial_no", "is_regular_filer",
            "exemption_category", "withdrawal_purpose", "notes"
        }
        for k, v in kwargs.items():
            if k in allowed_keys:
                target[k] = v

        self._write_data(data)
        # Re-run audit to recompute statutory metrics and statuses
        audit_res = self.audit_records(pan=target.get("taxpayer_pan"), fy=target.get("financial_year"))
        updated_rec = next((r for r in audit_res["records"] if r.get("withdrawal_id") == withdrawal_id), target)
        return {"status": "success", "record": updated_rec}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new cash withdrawal transactions and persists them."""
        data = self._read_data()
        existing_records = data.get("records", [])
        existing_ids = {r.get("withdrawal_id") for r in existing_records}

        added = 0
        for item in new_records:
            w_id = item.get("withdrawal_id")
            if not w_id:
                w_id = f"CW-{datetime.now().strftime('%Y%m%d%H%M%S')}-{added+1}"
                item["withdrawal_id"] = w_id
            if w_id not in existing_ids:
                existing_records.append(item)
                existing_ids.add(w_id)
                added += 1

        data["records"] = existing_records
        self._write_data(data)
        self.audit_records()
        return {"status": "success", "ingested_count": added}

    def delete_record(self, withdrawal_id: str) -> Dict[str, Any]:
        """Deletes a cash withdrawal record by ID."""
        data = self._read_data()
        records = data.get("records", [])
        initial_len = len(records)
        records = [r for r in records if r.get("withdrawal_id") != withdrawal_id]
        if len(records) == initial_len:
            return {"status": "error", "message": f"Record '{withdrawal_id}' not found."}
        data["records"] = records
        self._write_data(data)
        self.audit_records()
        return {"status": "success", "deleted_id": withdrawal_id}

    def export_audit_csv(self, pan: Optional[str] = None, fy: Optional[str] = None) -> str:
        """Exports RFC-4180 compliant CSV of cash withdrawal records for CA and Tax Auditor review."""
        records = self.get_records(pan=pan, fy=fy)
        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

        headers = [
            "Withdrawal ID", "Taxpayer Name", "Taxpayer PAN", "Financial Year",
            "Transaction Date", "Bank Name", "Branch", "Account Number", "Account Type",
            "Deductor TAN", "Withdrawal Amount (INR)", "Cumulative FY Bank Withdrawals (INR)",
            "Regular Filer", "Exemption Category", "Statutory TDS Rate (%)", "Actual TDS Rate (%)",
            "Statutory TDS (INR)", "Actual TDS (INR)", "Excess TDS Recoverable (INR)",
            "Form 26AS TDS Deposited (INR)", "Uncredited TDS (INR)", "Challan BSR",
            "Challan Serial", "Form 26AS Ref", "Section 269ST Risk", "Form 3CD Clause 31 Note",
            "Compliance Status", "Notes"
        ]
        writer.writerow(headers)

        for r in records:
            writer.writerow([
                r.get("withdrawal_id", ""),
                r.get("taxpayer_name", ""),
                r.get("taxpayer_pan", ""),
                r.get("financial_year", ""),
                r.get("transaction_date", ""),
                r.get("bank_name", ""),
                r.get("bank_branch", ""),
                r.get("account_number", ""),
                r.get("account_type", ""),
                r.get("deductor_tan", ""),
                f"{float(r.get('withdrawal_amount', 0.0)):.2f}",
                f"{float(r.get('cumulative_fy_bank_withdrawals', 0.0)):.2f}",
                "YES" if r.get("is_regular_filer", True) else "NO",
                r.get("exemption_category", "NONE"),
                f"{float(r.get('statutory_tds_rate_pct', 0.0)):.2f}",
                f"{float(r.get('actual_tds_rate_pct', 0.0)):.2f}",
                f"{float(r.get('statutory_tds_amount', 0.0)):.2f}",
                f"{float(r.get('actual_tds_deducted', 0.0)):.2f}",
                f"{float(r.get('excess_tds_deducted', 0.0)):.2f}",
                f"{float(r.get('tds_deposited_26as', 0.0)):.2f}",
                f"{float(r.get('tds_uncredited_amount', 0.0)):.2f}",
                r.get("challan_bsr_code", ""),
                r.get("challan_serial_no", ""),
                r.get("form_26as_ref", ""),
                "YES" if r.get("section_269st_risk", False) else "NO",
                r.get("clause_31_form_3cd_note", ""),
                r.get("compliance_status", ""),
                r.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
cash_194n_sieve = CashWithdrawal194nSieve()

