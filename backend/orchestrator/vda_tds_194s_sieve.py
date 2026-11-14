"""
Section 194S & Section 206AB VDA/Crypto Broker TDS Discrepancy & Virtual Digital Asset Reconciliation Sieve.
backend/orchestrator/vda_tds_194s_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 194S (Payment on Transfer of Virtual Digital Assets):
   - Mandates deduction of 1% TDS on gross consideration paid for the transfer of any VDA.
   - Statutory threshold under Section 194S(2):
     * Specified Person (Individual/HUF without business income, or turnover <= ₹1 Cr / ₹50L): ₹50,000 aggregate in FY.
     * All other persons: ₹10,000 aggregate in FY.
   - Deduction applies on the gross sale consideration before platform exchange fees, gas fees, or GST.

2. Interaction with Section 206AB (Higher Rate TDS for Non-Filers):
   - In exchange trading and P2P transfers, if the platform or buyer erroneously flags the seller as a
     "Specified Person" under Section 206AB, a punitive 5% rate is wrongfully deducted instead of 1%
     (Section 206AB specifies higher of twice the normal rate or 5%).
   - If the taxpayer filed their ITR on time under Section 139(1), this 5% deduction is legally invalid,
     generating an immediate 400% excess withholding (4% of gross sales) eligible for rectification credit.

3. Form 26AS / AIS Part A2 & Form 16E Reconciliation:
   - Detects short-credits where exchanges (CoinDCX, WazirX, CoinSwitch, ZebPay) or P2P buyers deducted 1% (or 5%)
     from sale proceeds but failed to deposit it via Form 26Q / 26QE or link it with the taxpayer's PAN.
   - Generates CA-certified Section 194S / 206AB Crypto TDS Reconciliation Certificates and Formal Demand Notices
     demanding Form 26Q/26QE correction returns and refund credit notes.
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
    "vda_tds_194s_ledger.json"
)

# Statutory constants
SEC_194S_BASE_RATE_PCT = 1.0        # 1.0% normal rate under Section 194S
SEC_206AB_PUNITIVE_RATE_PCT = 5.0   # 5.0% higher rate under Section 206AB


class VdaTds194sSieve:
    """
    Automated auditor for Section 194S crypto broker TDS deductions, Section 206AB higher rate
    discrepancy detection, Form 26AS matching, and CA reconciliation notice drafting.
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
                    "record_id": "VDA-TDS-2025-CDX-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "platform_or_counterparty": "CoinDCX (Neblio Technologies Pvt Ltd)",
                    "deductor_tan": "MUMN01928F",
                    "platform_type": "DOMESTIC_EXCHANGE",
                    "token_symbol": "BTC",
                    "token_name": "Bitcoin",
                    "transaction_date": "2024-06-15",
                    "gross_consideration": 1750000.0,
                    "statutory_rate_pct": 1.0,
                    "actual_rate_deducted_pct": 1.0,
                    "statutory_tds_amount": 17500.0,
                    "actual_tds_deducted": 17500.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 17500.0,
                    "tds_uncredited_amount": 0.0,
                    "form_26as_ack_ref": "26AS-2024Q1-CDX-17500",
                    "form_16e_issued": True,
                    "itr_filed_under_139_1": True,
                    "itr_ack_number": "281920391823901",
                    "compliance_status": "COMPLIANT_MATCHED",
                    "audit_clause": "Compliant Section 194S Deduction Matched in 26AS",
                    "notes": "Spot sell on CoinDCX. Full 1% TDS deposited and confirmed in Form 26AS Part A2."
                },
                {
                    "record_id": "VDA-TDS-2025-WZX-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "platform_or_counterparty": "WazirX (Zanmai Labs Pvt Ltd)",
                    "deductor_tan": "MUMZ00876G",
                    "platform_type": "DOMESTIC_EXCHANGE",
                    "token_symbol": "ETH",
                    "token_name": "Ethereum",
                    "transaction_date": "2024-09-10",
                    "gross_consideration": 650000.0,
                    "statutory_rate_pct": 1.0,
                    "actual_rate_deducted_pct": 5.0,
                    "statutory_tds_amount": 6500.0,
                    "actual_tds_deducted": 32500.0,
                    "excess_tds_deducted": 26000.0,
                    "tds_deposited_26as": 32500.0,
                    "tds_uncredited_amount": 0.0,
                    "form_26as_ack_ref": "26AS-2024Q2-WZX-32500",
                    "form_16e_issued": True,
                    "itr_filed_under_139_1": True,
                    "itr_ack_number": "281920391823901",
                    "compliance_status": "EXCESS_206AB_DEDUCTED",
                    "audit_clause": "Wrongful 5% Section 206AB Applied to Compliant Filer",
                    "notes": "Platform erroneously flagged PAN on 206AB non-filer list despite timely ITR-3 filing (Ack: 281920391823901). 5% deducted instead of 1%. Excess ₹26,000 claimable."
                },
                {
                    "record_id": "VDA-TDS-2025-CSW-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "platform_or_counterparty": "CoinSwitch (Bitcipher Labs LLP)",
                    "deductor_tan": "BLRB00432H",
                    "platform_type": "DOMESTIC_EXCHANGE",
                    "token_symbol": "SOL",
                    "token_name": "Solana",
                    "transaction_date": "2024-11-28",
                    "gross_consideration": 520000.0,
                    "statutory_rate_pct": 1.0,
                    "actual_rate_deducted_pct": 1.0,
                    "statutory_tds_amount": 5200.0,
                    "actual_tds_deducted": 5200.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 0.0,
                    "tds_uncredited_amount": 5200.0,
                    "form_26as_ack_ref": "",
                    "form_16e_issued": False,
                    "itr_filed_under_139_1": True,
                    "itr_ack_number": "281920391823901",
                    "compliance_status": "TDS_UNCREDITED_IN_26AS",
                    "audit_clause": "1% TDS Withheld by Broker but Missing in Form 26AS",
                    "notes": "Broker statement shows ₹5,200 withheld on order settlement, but Form 26AS displays no entry. Broker TDS return filing delayed."
                },
                {
                    "record_id": "VDA-TDS-2025-P2P-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "platform_or_counterparty": "Binance P2P Buyer (Suresh Kumar)",
                    "deductor_tan": "PAN: BCDPS9988K",
                    "platform_type": "FOREIGN_P2P",
                    "token_symbol": "USDT",
                    "token_name": "Tether USD",
                    "transaction_date": "2024-12-05",
                    "gross_consideration": 450000.0,
                    "statutory_rate_pct": 1.0,
                    "actual_rate_deducted_pct": 1.0,
                    "statutory_tds_amount": 4500.0,
                    "actual_tds_deducted": 4500.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 0.0,
                    "tds_uncredited_amount": 4500.0,
                    "form_26as_ack_ref": "",
                    "form_16e_issued": False,
                    "itr_filed_under_139_1": True,
                    "itr_ack_number": "281920391823901",
                    "compliance_status": "P2P_FORM_16E_MISSING",
                    "audit_clause": "Buyer Deducted 1% TDS but Failed to Furnish Form 16E / Challan 26QE",
                    "notes": "P2P buyer net-settled payment deducting ₹4,500 TDS but failed to furnish Form 26QE challan. Credit barred in ITR under Section 199."
                },
                {
                    "record_id": "VDA-TDS-2025-ZEB-001",
                    "taxpayer_name": "Nitu Singh",
                    "taxpayer_pan": "FGHIJ5678K",
                    "financial_year": "2024-25",
                    "assessment_year": "2025-26",
                    "platform_or_counterparty": "ZebPay (Awlencan Innovations India Ltd)",
                    "deductor_tan": "AHMA00112J",
                    "platform_type": "DOMESTIC_EXCHANGE",
                    "token_symbol": "ETH",
                    "token_name": "Ethereum",
                    "transaction_date": "2025-01-14",
                    "gross_consideration": 300000.0,
                    "statutory_rate_pct": 1.0,
                    "actual_rate_deducted_pct": 1.0,
                    "statutory_tds_amount": 3000.0,
                    "actual_tds_deducted": 3000.0,
                    "excess_tds_deducted": 0.0,
                    "tds_deposited_26as": 3000.0,
                    "tds_uncredited_amount": 0.0,
                    "form_26as_ack_ref": "26AS-2024Q4-ZEB-3000",
                    "form_16e_issued": True,
                    "itr_filed_under_139_1": True,
                    "itr_ack_number": "192830192830192",
                    "compliance_status": "COMPLIANT_MATCHED",
                    "audit_clause": "Compliant Section 194S Deduction Matched in 26AS",
                    "notes": "Standard 1% TDS deducted and verified against 26AS Part A2."
                }
            ]
            self._write_data({"records": sample_records})

    def _read_data(self) -> Dict[str, Any]:
        """Safely reads the JSON ledger file."""
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Failed to read VDA TDS 194S ledger: {e}")
            return {"records": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Safely writes to the JSON ledger file."""
        try:
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Failed to write VDA TDS 194S ledger: {e}")

    def get_records(
        self,
        pan: Optional[str] = None,
        status: Optional[str] = None,
        platform_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered VDA TDS 194S / 206AB verification records."""
        data = self._read_data()
        records = data.get("records", [])

        if pan and pan != "ALL":
            records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]
        if status and status != "ALL":
            records = [r for r in records if r.get("compliance_status") == status]
        if platform_type and platform_type != "ALL":
            records = [r for r in records if r.get("platform_type") == platform_type]

        return records

    def evaluate_record(self, r: Dict[str, Any]) -> Dict[str, Any]:
        """
        Evaluates Section 194S and Section 206AB compliance invariants on a VDA transaction:
        - Checks gross consideration and computes normal 1% statutory TDS.
        - Identifies wrongful 5% Section 206AB higher deductions if taxpayer filed ITR under 139(1).
        - Compares actual deducted amount against Form 26AS deposited credit.
        - Detects uncredited TDS or missing Form 16E certificates.
        """
        gross = float(r.get("gross_amount", 0.0) or r.get("gross_consideration", 0.0))
        r["gross_consideration"] = gross

        stat_rate = float(r.get("statutory_rate_pct", SEC_194S_BASE_RATE_PCT))
        act_rate = float(r.get("actual_rate_deducted_pct", stat_rate))

        stat_tds = round((gross * stat_rate) / 100.0, 2)
        act_tds = round((gross * act_rate) / 100.0, 2)
        r["statutory_tds_amount"] = stat_tds
        r["actual_tds_deducted"] = act_tds

        # Excess TDS from higher rate
        excess = round(max(0.0, act_tds - stat_tds), 2)
        r["excess_tds_deducted"] = excess

        # Form 26AS reconciliation
        dep_26as = float(r.get("tds_deposited_26as", 0.0))
        uncred = round(max(0.0, act_tds - dep_26as), 2)
        r["tds_uncredited_amount"] = uncred

        itr_filed = bool(r.get("itr_filed_under_139_1", True))
        is_p2p = r.get("platform_type") == "FOREIGN_P2P"
        f16e = bool(r.get("form_16e_issued", False))

        if itr_filed and excess > 0:
            r["compliance_status"] = "EXCESS_206AB_DEDUCTED"
            r["audit_clause"] = f"Wrongful 5% Section 206AB Rate Deducted (Excess: ₹{excess:,.2f})"
        elif uncred > 0 and is_p2p and not f16e:
            r["compliance_status"] = "P2P_FORM_16E_MISSING"
            r["audit_clause"] = f"Buyer Deducted 1% TDS but Form 16E Missing (Uncredited: ₹{uncred:,.2f})"
        elif uncred > 0:
            r["compliance_status"] = "TDS_UNCREDITED_IN_26AS"
            r["audit_clause"] = f"Broker Withheld TDS but Uncredited in Form 26AS (Uncredited: ₹{uncred:,.2f})"
        else:
            r["compliance_status"] = "COMPLIANT_MATCHED"
            r["audit_clause"] = "Compliant Section 194S 1% Deduction Matched in Form 26AS"

        return r

    def audit_records(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated audit across all VDA TDS transactions:
        - Aggregates gross VDA sales consideration.
        - Quantifies total statutory 1% TDS vs actual deducted.
        - Calculates total claimable excess 206AB refund.
        - Quantifies uncredited broker/P2P TDS missing from Form 26AS.
        - Computes Sieve Health Score [0 - 100].
        """
        data = self._read_data()
        records = data.get("records", [])

        target_records = records
        if pan and pan != "ALL":
            target_records = [r for r in records if r.get("taxpayer_pan", "").upper() == pan.upper()]

        total_records = len(target_records)
        total_gross_consideration = 0.0
        total_statutory_tds = 0.0
        total_actual_tds = 0.0
        total_excess_206ab = 0.0
        total_deposited_26as = 0.0
        total_uncredited_tds = 0.0

        compliant_count = 0
        excess_206ab_count = 0
        uncredited_count = 0
        p2p_missing_count = 0

        for r in target_records:
            self.evaluate_record(r)

            total_gross_consideration += float(r.get("gross_consideration", 0))
            total_statutory_tds += float(r.get("statutory_tds_amount", 0))
            total_actual_tds += float(r.get("actual_tds_deducted", 0))
            total_excess_206ab += float(r.get("excess_tds_deducted", 0))
            total_deposited_26as += float(r.get("tds_deposited_26as", 0))
            total_uncredited_tds += float(r.get("tds_uncredited_amount", 0))

            status = r.get("compliance_status")
            if status == "COMPLIANT_MATCHED":
                compliant_count += 1
            elif status == "EXCESS_206AB_DEDUCTED":
                excess_206ab_count += 1
            elif status == "TDS_UNCREDITED_IN_26AS":
                uncredited_count += 1
            elif status == "P2P_FORM_16E_MISSING":
                p2p_missing_count += 1

        self._write_data(data)

        # Health score: 100 base, deductions for uncredited TDS or wrongful 206AB deductions
        discrepancy_count = excess_206ab_count + uncredited_count + p2p_missing_count
        score = 100.0 - (excess_206ab_count * 15.0) - (uncredited_count * 12.0) - (p2p_missing_count * 12.0)
        score = max(0.0, min(100.0, score))

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_monitored_records": total_records,
                "total_gross_consideration": round(total_gross_consideration, 2),
                "total_statutory_tds": round(total_statutory_tds, 2),
                "total_actual_tds": round(total_actual_tds, 2),
                "total_excess_206ab": round(total_excess_206ab, 2),
                "total_deposited_26as": round(total_deposited_26as, 2),
                "total_uncredited_tds": round(total_uncredited_tds, 2),
                "compliant_count": compliant_count,
                "excess_206ab_count": excess_206ab_count,
                "uncredited_count": uncredited_count,
                "p2p_missing_count": p2p_missing_count,
                "discrepancy_count": discrepancy_count,
                "compliance_score": round(score, 1)
            },
            "records": target_records
        }

    def generate_reconciliation_notice(self, record_id: str) -> str:
        """
        Drafts a formal CA-Certified Section 194S / Section 206AB Crypto Broker TDS Reconciliation
        and Demand Requisition Notice citing ITR-V credentials, transaction hash, and Form 26AS discrepancy.
        """
        data = self._read_data()
        records = data.get("records", [])
        target = next((r for r in records if r.get("record_id") == record_id), None)

        if not target:
            return f"Error: Record {record_id} not found."

        self.evaluate_record(target)
        today_str = datetime.now().strftime("%d-%B-%Y")

        notice = f"""========================================================================================
FORMAL LEGAL REQUISITION & RECONCILIATION DEMAND UNDER SECTION 194S & SECTION 206AB
(Rectification of Crypto Broker TDS Discrepancy & Demand for Revised Form 26Q / Form 16E)
========================================================================================

Notice Reference:   RECON-194S-{target.get('record_id')}
Date of Notice:     {today_str}
Financial Year:     {target.get('financial_year')} (AY {target.get('assessment_year')})

TO:
The Principal Officer / Taxation & Compliance Department
{target.get('platform_or_counterparty')}
Deductor TAN / Identification: {target.get('deductor_tan')}

FROM:
Taxpayer Name:                  {target.get('taxpayer_name')}
Permanent Account Number (PAN): {target.get('taxpayer_pan')}
ITR-V Acknowledgment Number:    {target.get('itr_ack_number', 'FILED UNDER SECTION 139(1)')}

SUBJECT: Formal Demand Notice regarding Section 194S TDS Discrepancy of ₹{target.get('actual_tds_deducted', 0):,.2f}
         on {target.get('token_symbol')} ({target.get('token_name')}) Transfer dated {target.get('transaction_date')}.

DEAR SIR / MADAM,

1. STATUTORY CONTEXT & MANDATE:
   Under Section 194S of the Income Tax Act, 1961, tax is deductible at the rate of 1.0% on the gross
   consideration arising from the transfer of a Virtual Digital Asset (VDA). Higher rates under Section 206AB
   apply ONLY if the seller qualifies as a "Specified Person" under Section 206AB(3) (having failed to file
   an ITR within the statutory due date under Section 139(1)).

2. TRANSACTION & WITHHOLDING PARTICULARS:
   - Record ID:                      {target.get('record_id')}
   - Asset Transferred:              {target.get('token_symbol')} ({target.get('token_name')})
   - Platform / Channel:             {target.get('platform_or_counterparty')} ({target.get('platform_type')})
   - Date of Transfer:               {target.get('transaction_date')}
   - Gross Sale Consideration:       ₹{target.get('gross_consideration', 0):,.2f}
   - Statutory Section 194S Rate:    {target.get('statutory_rate_pct')}% (Statutory TDS: ₹{target.get('statutory_tds_amount', 0):,.2f})
   - Actual Rate Deducted:           {target.get('actual_rate_deducted_pct')}% (Actual Deducted: ₹{target.get('actual_tds_deducted', 0):,.2f})
   --------------------------------------------------------------------------------------
   - EXCESS SECTION 206AB DEDUCTION: ₹{target.get('excess_tds_deducted', 0):,.2f}
   - TDS DEPOSITED IN FORM 26AS:     ₹{target.get('tds_deposited_26as', 0):,.2f}
   - UNCREDITED / MISSING TDS:       ₹{target.get('tds_uncredited_amount', 0):,.2f}
   --------------------------------------------------------------------------------------

3. SPECIFIC STATUTORY GROUND & REQUISITION:
"""
        status = target.get("compliance_status")
        if status == "EXCESS_206AB_DEDUCTED":
            notice += f"""   [GROUND: WRONGFUL HIGHER RATE SECTION 206AB DEDUCTION]
   The undersigned is a regular and compliant taxpayer having filed their Income Tax Return under
   Section 139(1) for the relevant assessment year (ITR-V Ack: {target.get('itr_ack_number')}).
   The platform's deduction of 5% instead of the statutory 1% rate is illegal under Section 206AB(3).
   REQUISITION:
     1. Issue an immediate refund or ledger credit of the excess ₹{target.get('excess_tds_deducted', 0):,.2f}.
     2. File a correction statement for quarterly Form 26Q rectifying the deduction rate to 1.0%.
"""
        elif status == "TDS_UNCREDITED_IN_26AS":
            notice += f"""   [GROUND: WITHHELD TAX NOT DEPOSITED IN GOVERNMENT ACCOUNT / FORM 26AS]
   Your trade settlement ledger confirms that tax of ₹{target.get('actual_tds_deducted', 0):,.2f} was withheld
   from the gross proceeds on {target.get('transaction_date')}. However, the Income Tax Department's Form 26AS
   and AIS portals reflect ZERO credit under your TAN {target.get('deductor_tan')}.
   REQUISITION:
     1. Furnish immediate proof of challan deposit under Section 194S.
     2. Update your quarterly Form 26Q return to ensure PAN {target.get('taxpayer_pan')} receives statutory credit.
"""
        elif status == "P2P_FORM_16E_MISSING":
            notice += f"""   [GROUND: FAILURE TO FURNISH FORM 16E / CHALLAN 26QE FOR P2P TRANSFER]
   In respect of the P2P transfer executed on {target.get('transaction_date')}, tax of ₹{target.get('actual_tds_deducted', 0):,.2f}
   was deducted from the seller's consideration. Under Rule 31(1), the deductor is legally obligated to
   furnish the TDS Certificate in Form 16E within 15 days of challan deposit.
   REQUISITION:
     1. Transmit the official Form 16E TDS Certificate generated from TRACES.
     2. In default, a formal grievance will be escalated to the jurisdictional Assessing Officer (TDS).
"""
        else:
            notice += """   [GROUND: VERIFICATION & AUDIT COMPLIANCE CONFIRMATION]
   This transaction has been successfully matched against Form 26AS Part A2 and Schedule VDA of ITR-2/3.
"""

        notice += f"""
4. LEGAL INDEMNITY & NOTICE OF ESCALATION:
   Please note that under Section 205 of the Income Tax Act, 1961, where tax is deductible at source,
   the assessee cannot be called upon to pay tax themselves if the deductor has deducted the tax.
   Failure to rectify this entry within 15 days will compel the assessee to file a formal complaint under
   the CBDT e-Grievance Portal (CPGRAMS) against TAN {target.get('deductor_tan')}.

VERIFICATION:
I, {target.get('taxpayer_name')}, do hereby solemnly declare that the facts stated above are true
and correct to the best of my knowledge and belief.

Yours faithfully,

___________________________________
Taxpayer / Authorized Signatory
Name: {target.get('taxpayer_name')}
PAN:  {target.get('taxpayer_pan')}
"""
        return notice

    def update_record(
        self,
        record_id: str,
        notes: Optional[str] = None,
        actual_rate_deducted_pct: Optional[float] = None,
        tds_deposited_26as: Optional[float] = None,
        form_26as_ack_ref: Optional[str] = None,
        form_16e_issued: Optional[bool] = None
    ) -> Dict[str, Any]:
        """Updates record parameters, 26AS matching, or notes."""
        data = self._read_data()
        records = data.get("records", [])

        target = None
        for r in records:
            if r.get("record_id") == record_id:
                if notes is not None:
                    r["notes"] = notes
                if actual_rate_deducted_pct is not None:
                    r["actual_rate_deducted_pct"] = actual_rate_deducted_pct
                if tds_deposited_26as is not None:
                    r["tds_deposited_26as"] = tds_deposited_26as
                if form_26as_ack_ref is not None:
                    r["form_26as_ack_ref"] = form_26as_ack_ref
                if form_16e_issued is not None:
                    r["form_16e_issued"] = form_16e_issued
                self.evaluate_record(r)
                target = r
                break

        if not target:
            return {"status": "error", "message": f"Record {record_id} not found."}

        self._write_data(data)
        return {"status": "success", "record": target}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new VDA TDS 194S verification or deduction records."""
        data = self._read_data()
        records = data.get("records", [])

        ingested_count = 0
        for r in new_records:
            rid = r.get("record_id") or f"VDA-TDS-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in records if x.get("record_id") == rid), None)
            if existing:
                existing.update(r)
                self.evaluate_record(existing)
            else:
                r["record_id"] = rid
                self.evaluate_record(r)
                records.append(r)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_record(self, record_id: str) -> Dict[str, Any]:
        """Deletes a record from the ledger."""
        data = self._read_data()
        records = data.get("records", [])

        initial_len = len(records)
        records = [r for r in records if r.get("record_id") != record_id]

        if len(records) == initial_len:
            return {"status": "error", "message": f"Record {record_id} not found."}

        data["records"] = records
        self._write_data(data)
        return {"status": "success", "message": f"Record {record_id} deleted successfully."}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Exports Section 194S & Section 206AB VDA compliance ledger in RFC-4180 CSV format."""
        records = self.get_records(pan=pan, status=status)

        output = io.StringIO()
        writer = csv.writer(output, lineterminator="\r\n")

        headers = [
            "Record ID",
            "Taxpayer Name",
            "Taxpayer PAN",
            "Financial Year",
            "Platform / Deductor Name",
            "Deductor TAN",
            "Platform Type",
            "Token Symbol",
            "Token Name",
            "Transaction Date",
            "Gross Consideration (INR)",
            "Statutory 194S Rate (%)",
            "Actual Deducted Rate (%)",
            "Statutory TDS (INR)",
            "Actual TDS Deducted (INR)",
            "Excess 206AB TDS (INR)",
            "TDS Deposited in 26AS (INR)",
            "Uncredited TDS (INR)",
            "Form 26AS Ref",
            "Form 16E Issued",
            "ITR Filed (139(1))",
            "ITR Ack Number",
            "Compliance Status",
            "Audit Clause",
            "Notes"
        ]
        writer.writerow(headers)

        for r in records:
            writer.writerow([
                r.get("record_id", ""),
                r.get("taxpayer_name", ""),
                r.get("taxpayer_pan", ""),
                r.get("financial_year", ""),
                r.get("platform_or_counterparty", ""),
                r.get("deductor_tan", ""),
                r.get("platform_type", ""),
                r.get("token_symbol", ""),
                r.get("token_name", ""),
                r.get("transaction_date", ""),
                f"{float(r.get('gross_consideration', 0)):.2f}",
                f"{float(r.get('statutory_rate_pct', 0)):.2f}",
                f"{float(r.get('actual_rate_deducted_pct', 0)):.2f}",
                f"{float(r.get('statutory_tds_amount', 0)):.2f}",
                f"{float(r.get('actual_tds_deducted', 0)):.2f}",
                f"{float(r.get('excess_tds_deducted', 0)):.2f}",
                f"{float(r.get('tds_deposited_26as', 0)):.2f}",
                f"{float(r.get('tds_uncredited_amount', 0)):.2f}",
                r.get("form_26as_ack_ref", ""),
                "YES" if r.get("form_16e_issued") else "NO",
                "YES" if r.get("itr_filed_under_139_1") else "NO",
                r.get("itr_ack_number", ""),
                r.get("compliance_status", ""),
                r.get("audit_clause", ""),
                r.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
vda_tds_sieve = VdaTds194sSieve()
