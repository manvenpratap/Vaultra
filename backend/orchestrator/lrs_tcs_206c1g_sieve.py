"""
Section 206C(1G) LRS Overseas Remittance TCS Sieve & Foreign Investment Reconciliation Engine.
backend/orchestrator/lrs_tcs_206c1g_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 206C(1G) (TCS on Foreign Remittances under Liberalised Remittance Scheme - LRS):
   - Mandates collection of tax at source (TCS) by Authorized Dealer (AD Category-I) banks
     on overseas remittances under the RBI Liberalised Remittance Scheme ($250,000 annual limit).
   - Post Finance Act 2023 amendment (effective 1-Oct-2023):
     * Overseas Investments in Securities, Equity, Mutual Funds, ESOPs, or General Remittances:
       - Up to ₹7,00,000 aggregate in a Financial Year: 0% TCS (Nil collection).
       - Exceeding ₹7,00,000 aggregate in a Financial Year: 20% TCS on the amount in excess of ₹7 Lakhs.
     * Overseas Tour Packages: 5% up to ₹7,00,000; 20% on the excess amount.
     * Education / Medical Expenses: 0% up to ₹7,00,000; 5% on excess (or 0.5% if funded by educational loan under Sec 80E).

2. Multi-Bank Aggregation Trap:
   - The statutory ₹7,00,000 threshold applies to the aggregate remittances made by an individual
     across ALL Authorized Dealer banks in a financial year.
   - When taxpayers remit through multiple banking partners (e.g. HDFC, ICICI, SBI, Axis, Kotak),
     banks frequently over-collect 20% TCS from Rupee 1 because of missing cross-bank declarations,
     or under-collect, attracting penal interest under Section 206C(7) and Section 271CA.

3. Form 26AS Part B / AIS Matching & Schedule TCS (ITR-2/3) Reconciliation:
   - TCS is not an absolute cost; it is an advance tax collection creditable in full against the assessee's
     annual income tax liability in Schedule TCS of ITR-2 or ITR-3.
   - The Sieve detects wrongful excess collection below the ₹7L threshold, audits bank deposit credits
     in Form 26AS Part B, flags uncredited collections, links outward remittances to foreign asset cost
     basis under Schedule FA, and generates CA-certified Multi-Bank LRS Aggregation Declarations and
     Bank TCS Refund Requisitions.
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
    "lrs_tcs_206c1g_ledger.json"
)

# Statutory Constants under Section 206C(1G)
LRS_GENERAL_EXEMPTION_THRESHOLD = 700000.0  # ₹7,00,000 aggregate threshold per FY
LRS_INVESTMENT_TCS_RATE_ABOVE_THRESHOLD = 20.0  # 20% on excess for overseas securities/equities
LRS_TOUR_TCS_RATE_UPTO_THRESHOLD = 5.0
LRS_TOUR_TCS_RATE_ABOVE_THRESHOLD = 20.0
LRS_EDU_MED_TCS_RATE_ABOVE_THRESHOLD = 5.0
LRS_EDU_LOAN_TCS_RATE_ABOVE_THRESHOLD = 0.5


class LrsTcs206c1gSieve:
    """
    Automated auditor and declaration generator for Section 206C(1G) LRS foreign remittance TCS,
    multi-bank threshold aggregation, Form 26AS Part B reconciliation, and bank refund requisitions.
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
                    "remittance_id": "LRS-2025-HDFC-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "remittance_date": "2024-05-18",
                    "bank_name": "HDFC BANK LIMITED",
                    "bank_branch": "Koramangala, Bangalore",
                    "ad_code": "0510012",
                    "deductor_tan": "BLRH01928F",
                    "remittance_purpose": "INVESTMENT_EQUITY_SECURITIES",
                    "purpose_description": "Funding foreign brokerage account (DriveWealth / INDmoney) for US equities",
                    "currency": "USD",
                    "foreign_amount": 5000.0,
                    "fx_rate": 83.50,
                    "inr_amount": 417500.0,
                    "cumulative_fy_prior_remittances": 0.0,
                    "cumulative_fy_total_remittances": 417500.0,
                    "statutory_tcs_rate_pct": 0.0,
                    "actual_tcs_rate_pct": 0.0,
                    "statutory_tcs_amount": 0.0,
                    "actual_tcs_collected": 0.0,
                    "excess_tcs_collected": 0.0,
                    "tcs_deposited_26as": 0.0,
                    "tcs_uncredited_amount": 0.0,
                    "form_26as_ref": "",
                    "schedule_fa_linked_account": "DRIVEWEALTH-ACC-88129",
                    "compliance_status": "COMPLIANT_MATCHED",
                    "declaration_ref": "LRS-DECL-2024-01",
                    "audit_clause": "Compliant 0% TCS below ₹7,00,000 threshold",
                    "notes": "First remittance in FY 2024-25. Within ₹7 Lakhs ceiling; zero TCS collected."
                },
                {
                    "remittance_id": "LRS-2025-ICICI-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "remittance_date": "2024-08-22",
                    "bank_name": "ICICI BANK LIMITED",
                    "bank_branch": "Connaught Place, New Delhi",
                    "ad_code": "0290044",
                    "deductor_tan": "DELI00876G",
                    "remittance_purpose": "INVESTMENT_EQUITY_SECURITIES",
                    "purpose_description": "Funding Charles Schwab brokerage account for US equities",
                    "currency": "USD",
                    "foreign_amount": 6000.0,
                    "fx_rate": 83.90,
                    "inr_amount": 503400.0,
                    "cumulative_fy_prior_remittances": 417500.0,
                    "cumulative_fy_total_remittances": 920900.0,
                    "statutory_tcs_rate_pct": 20.0,
                    "actual_tcs_rate_pct": 20.0,
                    "statutory_tcs_amount": 44180.0,
                    "actual_tcs_collected": 100680.0,
                    "excess_tcs_collected": 56500.0,
                    "tcs_deposited_26as": 100680.0,
                    "tcs_uncredited_amount": 0.0,
                    "form_26as_ref": "26AS-2024Q2-ICICI-100680",
                    "schedule_fa_linked_account": "SCHWAB-ACC-99214",
                    "compliance_status": "EXCESS_TCS_COLLECTED",
                    "declaration_ref": "LRS-DECL-2024-02",
                    "audit_clause": "Wrongful 20% TCS on Full Amount without ₹7L Threshold Credit",
                    "notes": "ICICI failed to give credit for ₹2,82,500 unutilized threshold balance from HDFC and collected 20% on the entire ₹5,03,400 instead of ₹2,20,900. Excess ₹56,500 collected."
                },
                {
                    "remittance_id": "LRS-2025-SBI-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "remittance_date": "2024-11-15",
                    "bank_name": "STATE BANK OF INDIA",
                    "bank_branch": "Overseas Branch, Mumbai",
                    "ad_code": "0020088",
                    "deductor_tan": "MUMS00432H",
                    "remittance_purpose": "INVESTMENT_EQUITY_SECURITIES",
                    "purpose_description": "Direct wire to Interactive Brokers LLC for US treasury bills & equities",
                    "currency": "USD",
                    "foreign_amount": 4000.0,
                    "fx_rate": 84.20,
                    "inr_amount": 336800.0,
                    "cumulative_fy_prior_remittances": 920900.0,
                    "cumulative_fy_total_remittances": 1257700.0,
                    "statutory_tcs_rate_pct": 20.0,
                    "actual_tcs_rate_pct": 20.0,
                    "statutory_tcs_amount": 67360.0,
                    "actual_tcs_collected": 67360.0,
                    "excess_tcs_collected": 0.0,
                    "tcs_deposited_26as": 0.0,
                    "tcs_uncredited_amount": 67360.0,
                    "form_26as_ref": "",
                    "schedule_fa_linked_account": "IBKR-ACC-10293",
                    "compliance_status": "TCS_UNCREDITED_IN_26AS",
                    "declaration_ref": "LRS-DECL-2024-03",
                    "audit_clause": "Bank Collected 20% TCS but Missing in Form 26AS Part B",
                    "notes": "SBI debited ₹67,360 TCS on 15-Nov-2024, but Form 26AS shows ZERO entry under TAN MUMS00432H. Bank quarterly Form 27EQ delayed."
                },
                {
                    "remittance_id": "LRS-2025-HDFC-002",
                    "taxpayer_name": "Nitu Singh",
                    "taxpayer_pan": "FGHIJ5678K",
                    "financial_year": "2024-25",
                    "remittance_date": "2024-07-10",
                    "bank_name": "HDFC BANK LIMITED",
                    "bank_branch": "Fort, Mumbai",
                    "ad_code": "0510015",
                    "deductor_tan": "MUMH00122J",
                    "remittance_purpose": "EDUCATION_SELF_FUNDED",
                    "purpose_description": "University tuition fee remittance for higher studies",
                    "currency": "USD",
                    "foreign_amount": 10000.0,
                    "fx_rate": 83.60,
                    "inr_amount": 836000.0,
                    "cumulative_fy_prior_remittances": 0.0,
                    "cumulative_fy_total_remittances": 836000.0,
                    "statutory_tcs_rate_pct": 5.0,
                    "actual_tcs_rate_pct": 5.0,
                    "statutory_tcs_amount": 6800.0,
                    "actual_tcs_collected": 6800.0,
                    "excess_tcs_collected": 0.0,
                    "tcs_deposited_26as": 6800.0,
                    "tcs_uncredited_amount": 0.0,
                    "form_26as_ref": "26AS-2024Q2-HDFC-6800",
                    "schedule_fa_linked_account": "",
                    "compliance_status": "COMPLIANT_MATCHED",
                    "declaration_ref": "LRS-DECL-2024-NS-01",
                    "audit_clause": "Compliant 5% TCS on Education Remittance Exceeding ₹7L",
                    "notes": "Remittance ₹8,36,000 exceeds ₹7,00,000 by ₹1,36,000. 5% TCS of ₹6,800 accurately collected and deposited in 26AS."
                }
            ]
            self._write_data({"records": sample_records})

    def _read_data(self) -> Dict[str, Any]:
        """Safely reads the JSON ledger file."""
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Failed to read LRS TCS 206C(1G) ledger: {e}")
            return {"records": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Safely writes to the JSON ledger file."""
        try:
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Failed to write LRS TCS 206C(1G) ledger: {e}")

    def get_records(
        self,
        pan: Optional[str] = None,
        status: Optional[str] = None,
        purpose: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered LRS remittance and Section 206C(1G) TCS records."""
        data = self._read_data()
        records = data.get("records", [])

        if pan and pan != "ALL":
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if status and status != "ALL":
            records = [r for r in records if r.get("compliance_status") == status]
        if purpose and purpose != "ALL":
            records = [r for r in records if r.get("remittance_purpose") == purpose]

        return records

    def evaluate_record(self, r: Dict[str, Any]) -> Dict[str, Any]:
        """
        Evaluates statutory Section 206C(1G) TCS parameters:
        - Multi-bank FY threshold tracking (₹7,00,000 exemption limit).
        - Computes statutory TCS amount based on purpose:
          * Investment in Securities: 0% up to ₹7L, 20% on excess.
          * Overseas Tour: 5% up to ₹7L, 20% on excess.
          * Education/Medical: 0% up to ₹7L, 5% on excess (0.5% if loan).
        - Compares statutory TCS against actual collected by bank.
        - Calculates excess collected TCS and checks Form 26AS Part B credit.
        """
        inr_amt = float(r.get("inr_amount", 0.0))
        prior_fy = float(r.get("cumulative_fy_prior_remittances", 0.0))
        total_fy = prior_fy + inr_amt
        r["cumulative_fy_total_remittances"] = round(total_fy, 2)

        purpose = r.get("remittance_purpose", "INVESTMENT_EQUITY_SECURITIES")
        exempt_threshold = LRS_GENERAL_EXEMPTION_THRESHOLD

        # Calculate portion below and above threshold for this transaction
        below_thresh = max(0.0, min(inr_amt, exempt_threshold - prior_fy))
        above_thresh = max(0.0, inr_amt - below_thresh)

        # Statutory rate and amount calculation
        stat_tcs = 0.0
        if purpose == "INVESTMENT_EQUITY_SECURITIES":
            stat_tcs = round((above_thresh * LRS_INVESTMENT_TCS_RATE_ABOVE_THRESHOLD) / 100.0, 2)
            r["statutory_tcs_rate_pct"] = LRS_INVESTMENT_TCS_RATE_ABOVE_THRESHOLD if above_thresh > 0 else 0.0
        elif purpose == "OVERSEAS_TOUR_PACKAGE":
            tcs_1 = (below_thresh * LRS_TOUR_TCS_RATE_UPTO_THRESHOLD) / 100.0
            tcs_2 = (above_thresh * LRS_TOUR_TCS_RATE_ABOVE_THRESHOLD) / 100.0
            stat_tcs = round(tcs_1 + tcs_2, 2)
            r["statutory_tcs_rate_pct"] = LRS_TOUR_TCS_RATE_ABOVE_THRESHOLD if above_thresh > 0 else LRS_TOUR_TCS_RATE_UPTO_THRESHOLD
        elif purpose == "EDUCATION_LOAN_FUNDED":
            stat_tcs = round((above_thresh * LRS_EDU_LOAN_TCS_RATE_ABOVE_THRESHOLD) / 100.0, 2)
            r["statutory_tcs_rate_pct"] = LRS_EDU_LOAN_TCS_RATE_ABOVE_THRESHOLD if above_thresh > 0 else 0.0
        else: # EDUCATION_SELF_FUNDED or MEDICAL_TREATMENT
            stat_tcs = round((above_thresh * LRS_EDU_MED_TCS_RATE_ABOVE_THRESHOLD) / 100.0, 2)
            r["statutory_tcs_rate_pct"] = LRS_EDU_MED_TCS_RATE_ABOVE_THRESHOLD if above_thresh > 0 else 0.0

        r["statutory_tcs_amount"] = stat_tcs

        act_col = float(r.get("actual_tcs_collected", stat_tcs))
        r["actual_tcs_collected"] = round(act_col, 2)

        # Calculate excess collected
        excess = round(max(0.0, act_col - stat_tcs), 2)
        r["excess_tcs_collected"] = excess

        # Form 26AS Part B credit verification
        dep_26as = float(r.get("tcs_deposited_26as", 0.0))
        r["tcs_deposited_26as"] = round(dep_26as, 2)

        uncred = round(max(0.0, act_col - dep_26as), 2)
        r["tcs_uncredited_amount"] = uncred

        if excess > 0:
            r["compliance_status"] = "EXCESS_TCS_COLLECTED"
            r["audit_clause"] = f"Bank Over-collected TCS without Full ₹7L Threshold Credit (Excess: ₹{excess:,.2f})"
        elif uncred > 0:
            r["compliance_status"] = "TCS_UNCREDITED_IN_26AS"
            r["audit_clause"] = f"Bank Collected TCS but Missing in Form 26AS Part B (Uncredited: ₹{uncred:,.2f})"
        else:
            r["compliance_status"] = "COMPLIANT_MATCHED"
            r["audit_clause"] = "Compliant Section 206C(1G) TCS Matched in Form 26AS Part B"

        return r

    def audit_records(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated audit across all LRS foreign remittances in an FY:
        - Tracks cumulative remittances against the ₹7,00,000 threshold.
        - Quantifies total statutory TCS vs actual collected by banks.
        - Calculates total claimable excess TCS refund from banks.
        - Identifies uncredited TCS missing from Form 26AS Part B.
        - Computes Sieve Compliance Health Score [0 - 100].
        """
        data = self._read_data()
        records = data.get("records", [])

        target_records = records
        if pan and pan != "ALL":
            target_records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]

        total_records = len(target_records)
        total_remittance_inr = 0.0
        total_statutory_tcs = 0.0
        total_actual_tcs = 0.0
        total_excess_tcs = 0.0
        total_deposited_26as = 0.0
        total_uncredited_tcs = 0.0

        compliant_count = 0
        excess_tcs_count = 0
        uncredited_count = 0

        # Sort chronologically by remittance_date to maintain cumulative tracking
        target_records.sort(key=lambda x: x.get("remittance_date", ""))

        running_fy_total = 0.0
        for r in target_records:
            r["cumulative_fy_prior_remittances"] = running_fy_total
            self.evaluate_record(r)
            running_fy_total += float(r.get("inr_amount", 0.0))

            total_remittance_inr += float(r.get("inr_amount", 0))
            total_statutory_tcs += float(r.get("statutory_tcs_amount", 0))
            total_actual_tcs += float(r.get("actual_tcs_collected", 0))
            total_excess_tcs += float(r.get("excess_tcs_collected", 0))
            total_deposited_26as += float(r.get("tcs_deposited_26as", 0))
            total_uncredited_tcs += float(r.get("tcs_uncredited_amount", 0))

            status = r.get("compliance_status")
            if status == "COMPLIANT_MATCHED":
                compliant_count += 1
            elif status == "EXCESS_TCS_COLLECTED":
                excess_tcs_count += 1
            elif status == "TCS_UNCREDITED_IN_26AS":
                uncredited_count += 1

        self._write_data(data)

        # Health score: 100 base, deductions for uncredited TCS or excess collection
        discrepancy_count = excess_tcs_count + uncredited_count
        score = 100.0 - (excess_tcs_count * 15.0) - (uncredited_count * 15.0)
        score = max(0.0, min(100.0, score))

        threshold_utilized = min(LRS_GENERAL_EXEMPTION_THRESHOLD, running_fy_total)
        threshold_remaining = max(0.0, LRS_GENERAL_EXEMPTION_THRESHOLD - running_fy_total)

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_monitored_records": total_records,
                "total_remittance_inr": round(total_remittance_inr, 2),
                "threshold_utilized": round(threshold_utilized, 2),
                "threshold_remaining": round(threshold_remaining, 2),
                "total_statutory_tcs": round(total_statutory_tcs, 2),
                "total_actual_tcs": round(total_actual_tcs, 2),
                "total_excess_tcs": round(total_excess_tcs, 2),
                "total_deposited_26as": round(total_deposited_26as, 2),
                "total_uncredited_tcs": round(total_uncredited_tcs, 2),
                "compliant_count": compliant_count,
                "excess_tcs_count": excess_tcs_count,
                "uncredited_count": uncredited_count,
                "discrepancy_count": discrepancy_count,
                "compliance_score": round(score, 1)
            },
            "records": target_records
        }

    def generate_bank_requisition_notice(self, remittance_id: str) -> str:
        """
        Drafts a formal CA-Certified Section 206C(1G) Multi-Bank LRS Remittance Aggregation Declaration
        and Bank TCS Refund Requisition Notice citing cumulative remittances and Form 26AS verification.
        """
        data = self._read_data()
        records = data.get("records", [])
        target = next((r for r in records if r.get("remittance_id") == remittance_id), None)

        if not target:
            return f"Error: Remittance {remittance_id} not found."

        self.evaluate_record(target)
        today_str = datetime.now().strftime("%d-%B-%Y")

        notice = f"""========================================================================================
FORMAL LEGAL DECLARATION & REQUISITION NOTICE UNDER SECTION 206C(1G) OF THE INCOME TAX ACT, 1961
(Multi-Bank LRS Remittance Threshold Aggregation & Demand for Refund / Form 27EQ Rectification)
========================================================================================

Declaration Reference: {target.get('declaration_ref', 'LRS-DECL-2024-01')}
Date of Notice:        {today_str}
Financial Year:        {target.get('financial_year')}

TO:
The Branch Manager / Foreign Exchange & Remittance Desk
{target.get('bank_name')}
Branch / AD Code: {target.get('bank_branch')} (AD Code: {target.get('ad_code')})
Tax Deduction/Collection Account Number (TAN): {target.get('deductor_tan')}

FROM:
Remitter / Assessee Name:       {target.get('taxpayer_name')}
Permanent Account Number (PAN): {target.get('taxpayer_pan')}

SUBJECT: Statutory Multi-Bank LRS Remittance Declaration under Section 206C(1G) and Requisition for
         Rectification/Refund of Excess TCS of ₹{target.get('excess_tcs_collected', 0):,.2f} on Outward Remittance {target.get('remittance_id')}.

DEAR SIR / MADAM,

1. STATUTORY PROVISIONS & EXEMPTION THRESHOLD:
   Under Section 206C(1G) of the Income Tax Act, 1961 (amended by Finance Act, 2023), Tax Collected at Source (TCS)
   on overseas remittances under the Liberalised Remittance Scheme (LRS) for investments in overseas securities is
   applicable ONLY on the amount exceeding ₹7,00,000 in a financial year across ALL Authorized Dealer banks.
   For the portion up to ₹7,00,000, the statutory rate is NIL (0%).

2. REMITTANCE & MULTI-BANK AGGREGATION AUDIT:
   - Remittance Reference ID:        {target.get('remittance_id')}
   - Date of Remittance:             {target.get('remittance_date')}
   - Foreign Currency & Amount:      {target.get('currency')} {target.get('foreign_amount', 0):,.2f} (FX Rate: ₹{target.get('fx_rate', 0):.2f})
   - Gross Remittance Value (INR):   ₹{target.get('inr_amount', 0):,.2f}
   - Purpose of Remittance:          {target.get('remittance_purpose')} ({target.get('purpose_description')})
   - Schedule FA Linked Asset:       {target.get('schedule_fa_linked_account', 'N/A')}
   --------------------------------------------------------------------------------------
   - Cumulative Prior Remittances:   ₹{target.get('cumulative_fy_prior_remittances', 0):,.2f}
   - Cumulative Total Remittances:   ₹{target.get('cumulative_fy_total_remittances', 0):,.2f}
   - Statutory TCS Applicable:       ₹{target.get('statutory_tcs_amount', 0):,.2f} (Rate: {target.get('statutory_tcs_rate_pct')}%)
   - Actual TCS Collected by Bank:   ₹{target.get('actual_tcs_collected', 0):,.2f}
   --------------------------------------------------------------------------------------
   - EXCESS TCS OVER-COLLECTED:      ₹{target.get('excess_tcs_collected', 0):,.2f}
   - TCS DEPOSITED IN FORM 26AS:     ₹{target.get('tcs_deposited_26as', 0):,.2f}
   - UNCREDITED TCS GAP:             ₹{target.get('tcs_uncredited_amount', 0):,.2f}
   --------------------------------------------------------------------------------------

3. SPECIFIC STATUTORY GROUND & REQUISITION:
"""
        status = target.get("compliance_status")
        if status == "EXCESS_TCS_COLLECTED":
            notice += f"""   [GROUND: ILLEGAL TCS COLLECTION WITHOUT ACCORDING STATUTORY ₹7,00,000 THRESHOLD]
   The bank collected 20% TCS on the entire remittance without factoring in the unexhausted balance of the
   statutory ₹7,00,000 exemption limit. Under CBDT Circular No. 10/2023, the threshold of ₹7 Lakhs is cumulative
   and must be computed across all remittances in the FY.
   REQUISITION:
     1. Process an immediate refund or bank ledger reversal of the excess TCS amounting to ₹{target.get('excess_tcs_collected', 0):,.2f}.
     2. File a revised quarterly Form 27EQ return reporting the corrected TCS collection of ₹{target.get('statutory_tcs_amount', 0):,.2f}.
"""
        elif status == "TCS_UNCREDITED_IN_26AS":
            notice += f"""   [GROUND: COLLECTED TCS NOT CREDITED IN INCOME TAX DEPARTMENT'S FORM 26AS PART B]
   While the bank debited ₹{target.get('actual_tcs_collected', 0):,.2f} from the remitter's bank account on {target.get('remittance_date')},
   the Income Tax Department's Form 26AS and AIS portals display ZERO credit under TAN {target.get('deductor_tan')}.
   Under Section 206C(3), the collector is statutorily bound to deposit collected tax to the Central Government
   within 7 days of the following month.
   REQUISITION:
     1. Furnish the BSR Code, Challan Serial Number, and Date of Transfer for Form 27EQ.
     2. Update the quarterly Form 27EQ return to ensure PAN {target.get('taxpayer_pan')} receives immediate credit.
"""
        else:
            notice += """   [GROUND: VERIFIED STATUTORY COMPLIANCE & FORM 26AS RECONCILIATION]
   This foreign remittance transaction has been verified. The Section 206C(1G) TCS collected matches Form 26AS Part B
   and will be claimed in Schedule TCS of ITR-2/3.
"""

        notice += f"""
4. LEGAL INDEMNITY & DECLARATION OF COMPLIANCE:
   The undersigned hereby formally declares that the total outward remittances made under the LRS scheme
   during Financial Year {target.get('financial_year')} across all Authorized Dealer banks are accurately recorded above.
   Please take this statutory declaration on your compliance records.

VERIFICATION:
I, {target.get('taxpayer_name')}, do hereby solemnly declare that the facts stated in this declaration
are true, complete, and correct to the best of my knowledge and belief.

Yours faithfully,

___________________________________
Remitter / Assessee Signatory
Name: {target.get('taxpayer_name')}
PAN:  {target.get('taxpayer_pan')}
"""
        return notice

    def update_record(
        self,
        remittance_id: str,
        notes: Optional[str] = None,
        actual_tcs_collected: Optional[float] = None,
        tcs_deposited_26as: Optional[float] = None,
        form_26as_ref: Optional[str] = None
    ) -> Dict[str, Any]:
        """Updates remittance parameters, 26AS deposit credit, or notes."""
        data = self._read_data()
        records = data.get("records", [])

        target = None
        for r in records:
            if r.get("remittance_id") == remittance_id:
                if notes is not None:
                    r["notes"] = notes
                if actual_tcs_collected is not None:
                    r["actual_tcs_collected"] = actual_tcs_collected
                if tcs_deposited_26as is not None:
                    r["tcs_deposited_26as"] = tcs_deposited_26as
                if form_26as_ref is not None:
                    r["form_26as_ref"] = form_26as_ref
                self.evaluate_record(r)
                target = r
                break

        if not target:
            return {"status": "error", "message": f"Remittance {remittance_id} not found."}

        self._write_data(data)
        return {"status": "success", "record": target}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new LRS foreign remittance records."""
        data = self._read_data()
        records = data.get("records", [])

        ingested_count = 0
        for r in new_records:
            rid = r.get("remittance_id") or f"LRS-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in records if x.get("remittance_id") == rid), None)
            if existing:
                existing.update(r)
                self.evaluate_record(existing)
            else:
                r["remittance_id"] = rid
                self.evaluate_record(r)
                records.append(r)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_record(self, remittance_id: str) -> Dict[str, Any]:
        """Deletes a record from the ledger."""
        data = self._read_data()
        records = data.get("records", [])

        initial_len = len(records)
        records = [r for r in records if r.get("remittance_id") != remittance_id]

        if len(records) == initial_len:
            return {"status": "error", "message": f"Remittance {remittance_id} not found."}

        data["records"] = records
        self._write_data(data)
        return {"status": "success", "message": f"Remittance {remittance_id} deleted successfully."}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Exports Section 206C(1G) LRS compliance ledger in RFC-4180 CSV format."""
        records = self.get_records(pan=pan, status=status)

        output = io.StringIO()
        writer = csv.writer(output, lineterminator="\r\n")

        headers = [
            "Remittance ID",
            "Taxpayer Name",
            "Taxpayer PAN",
            "Financial Year",
            "Remittance Date",
            "Bank Name",
            "Branch / AD Code",
            "Deductor TAN",
            "Remittance Purpose",
            "Purpose Description",
            "Currency",
            "Foreign Amount",
            "FX Rate",
            "INR Amount",
            "Cumulative Prior Remittance (INR)",
            "Cumulative Total Remittance (INR)",
            "Statutory TCS Rate (%)",
            "Statutory TCS Amount (INR)",
            "Actual TCS Collected (INR)",
            "Excess TCS Collected (INR)",
            "TDS Deposited in 26AS (INR)",
            "Uncredited TCS (INR)",
            "Form 26AS Ref",
            "Schedule FA Linked Account",
            "Compliance Status",
            "Audit Clause",
            "Notes"
        ]
        writer.writerow(headers)

        for r in records:
            writer.writerow([
                r.get("remittance_id", ""),
                r.get("taxpayer_name", ""),
                r.get("taxpayer_pan", ""),
                r.get("financial_year", ""),
                r.get("remittance_date", ""),
                r.get("bank_name", ""),
                f"{r.get('bank_branch', '')} ({r.get('ad_code', '')})",
                r.get("deductor_tan", ""),
                r.get("remittance_purpose", ""),
                r.get("purpose_description", ""),
                r.get("currency", ""),
                f"{float(r.get('foreign_amount', 0)):.2f}",
                f"{float(r.get('fx_rate', 0)):.2f}",
                f"{float(r.get('inr_amount', 0)):.2f}",
                f"{float(r.get('cumulative_fy_prior_remittances', 0)):.2f}",
                f"{float(r.get('cumulative_fy_total_remittances', 0)):.2f}",
                f"{float(r.get('statutory_tcs_rate_pct', 0)):.2f}",
                f"{float(r.get('statutory_tcs_amount', 0)):.2f}",
                f"{float(r.get('actual_tcs_collected', 0)):.2f}",
                f"{float(r.get('excess_tcs_collected', 0)):.2f}",
                f"{float(r.get('tcs_deposited_26as', 0)):.2f}",
                f"{float(r.get('tcs_uncredited_amount', 0)):.2f}",
                r.get("form_26as_ref", ""),
                r.get("schedule_fa_linked_account", ""),
                r.get("compliance_status", ""),
                r.get("audit_clause", ""),
                r.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
lrs_tcs_sieve = LrsTcs206c1gSieve()
