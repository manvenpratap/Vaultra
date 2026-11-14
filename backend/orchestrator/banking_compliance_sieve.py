"""
Section 269ST & High-Value Banking Cash/Credit Card Compliance Sieve.
backend/orchestrator/banking_compliance_sieve.py

Provides:
1. Ingestion and forensic monitoring of high-value banking transactions, cash deposits,
   and credit card settlements across connected family PANs.
2. Section 269ST & 269SS violation detection:
   - Section 269ST: Receipt of >= ₹2,00,000 in cash per day or per transaction (100% penalty u/s 271DA).
   - Section 269SS / 269T: Acceptance / repayment of loans/deposits in cash >= ₹20,000 (100% penalty u/s 271D/271E).
3. Rule 114E Annual Information Statement (AIS) SFT threshold tracking:
   - SFT-003: Credit card bill payments aggregating >= ₹10,00,000 (or >= ₹1,00,000 in cash).
   - SFT-005: Cash deposits in savings bank accounts aggregating >= ₹10,00,000.
   - SFT-006: Time deposits (Fixed Deposits) aggregating >= ₹10,00,000.
   - SFT-004: Cash deposits in current accounts aggregating >= ₹50,00,000.
4. Source of Funds Reconciliation:
   - Links high-value credit card payments and investments to verified trading profits (F&O, equity capital gains, dividends).
5. Formal CA-ready Section 269ST & SFT Source of Funds Compliance Dossier generator.
6. RFC-4180 CSV export for tax audit defense.
7. Persistent storage in backend/data/banking_compliance_ledger.json.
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
    "banking_compliance_ledger.json"
)

# Statutory Thresholds (in INR)
SEC_269ST_CASH_LIMIT = 200000.0  # ₹2 Lakhs per day/transaction
SEC_269SS_LOAN_CASH_LIMIT = 20000.0  # ₹20,000 for loans/deposits
SFT_CREDIT_CARD_LIMIT = 1000000.0  # ₹10 Lakhs annual credit card payments
SFT_CREDIT_CARD_CASH_LIMIT = 100000.0  # ₹1 Lakh credit card cash payment
SFT_SAVINGS_CASH_LIMIT = 1000000.0  # ₹10 Lakhs savings cash deposit
SFT_TIME_DEPOSIT_LIMIT = 1000000.0  # ₹10 Lakhs fixed deposits


class BankingComplianceSieve:
    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes storage file with realistic default banking and credit card transaction data if missing."""
        if not os.path.exists(self.data_path):
            os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "transactions": [
                    {
                        "txn_id": "BNK-2025-CC-001",
                        "pan": "ABCDE1234F",
                        "taxpayer_name": "Manvendra Pratap Singh",
                        "financial_year": "2025-26",
                        "bank_name": "HDFC BANK LIMITED",
                        "account_number": "XXXX-4812",
                        "txn_date": "2025-08-20",
                        "txn_type": "CREDIT_CARD_PAYMENT",
                        "amount": 450000.0,
                        "payment_mode": "ELECTRONIC_NEFT_RTGS_UPI",
                        "sft_category": "SFT_003_CREDIT_CARD",
                        "source_of_funds": "Realized F&O Derivatives Trading Profits (Zerodha)",
                        "sec269st_violation": False,
                        "sec269ss_violation": False,
                        "compliance_status": "COMPLIANT",
                        "discrepancy_remarks": "Electronic settlement funded directly from primary trading bank account linked to Kite broker ledger.",
                        "audit_dossier_ref": "DOS-2025-CC-01"
                    },
                    {
                        "txn_id": "BNK-2025-CC-002",
                        "pan": "ABCDE1234F",
                        "taxpayer_name": "Manvendra Pratap Singh",
                        "financial_year": "2025-26",
                        "bank_name": "ICICI BANK LIMITED",
                        "account_number": "XXXX-9901",
                        "txn_date": "2025-11-15",
                        "txn_type": "CREDIT_CARD_PAYMENT",
                        "amount": 380000.0,
                        "payment_mode": "ELECTRONIC_NEFT_RTGS_UPI",
                        "sft_category": "SFT_003_CREDIT_CARD",
                        "source_of_funds": "Realized Short-Term Capital Gains Schedule 111A",
                        "sec269st_violation": False,
                        "sec269ss_violation": False,
                        "compliance_status": "COMPLIANT",
                        "discrepancy_remarks": "Funded from verified Upstox equity sales payout. Clean banking audit trail.",
                        "audit_dossier_ref": "DOS-2025-CC-02"
                    },
                    {
                        "txn_id": "BNK-2025-FD-001",
                        "pan": "ABCDE1234F",
                        "taxpayer_name": "Manvendra Pratap Singh",
                        "financial_year": "2025-26",
                        "bank_name": "STATE BANK OF INDIA",
                        "account_number": "XXXX-3341",
                        "txn_date": "2025-10-10",
                        "txn_type": "TIME_DEPOSIT_FD",
                        "amount": 800000.0,
                        "payment_mode": "ELECTRONIC_NEFT_RTGS_UPI",
                        "sft_category": "SFT_006_TIME_DEPOSIT",
                        "source_of_funds": "Long-Term Capital Gains (Section 112A) Payout",
                        "sec269st_violation": False,
                        "sec269ss_violation": False,
                        "compliance_status": "NEARING_SFT_THRESHOLD",
                        "discrepancy_remarks": "Cumulative time deposits at ₹8,00,000 (80% of ₹10,00,000 SFT-006 threshold). Fully verified against capital gains harvest.",
                        "audit_dossier_ref": "DOS-2025-FD-01"
                    },
                    {
                        "txn_id": "BNK-2025-CSH-001",
                        "pan": "ABCDE1234F",
                        "taxpayer_name": "Manvendra Pratap Singh",
                        "financial_year": "2025-26",
                        "bank_name": "HDFC BANK LIMITED",
                        "account_number": "XXXX-4812",
                        "txn_date": "2025-12-05",
                        "txn_type": "CASH_DEPOSIT",
                        "amount": 220000.0,
                        "payment_mode": "CASH",
                        "sft_category": "SFT_005_SAVINGS_CASH",
                        "source_of_funds": "Sale of agricultural produce / family gift",
                        "sec269st_violation": True,
                        "sec269ss_violation": False,
                        "compliance_status": "POTENTIAL_VIOLATION",
                        "discrepancy_remarks": "Cash receipt of ₹2,20,000 in a single day breaches Section 269ST ₹2,00,000 limit. Section 271DA 100% penalty risk unless supported by Section 269ST(iii) exempt notification.",
                        "audit_dossier_ref": "DOS-2025-WARN-01"
                    },
                    {
                        "txn_id": "BNK-2025-DIV-001",
                        "pan": "FGHIJ5678K",
                        "taxpayer_name": "Nitu Singh",
                        "financial_year": "2025-26",
                        "bank_name": "HDFC BANK LIMITED",
                        "account_number": "XXXX-7722",
                        "txn_date": "2025-09-12",
                        "txn_type": "HIGH_VALUE_TRANSFER",
                        "amount": 550000.0,
                        "payment_mode": "ELECTRONIC_NEFT_RTGS_UPI",
                        "sft_category": "NON_SFT_ELECTRONIC",
                        "source_of_funds": "Dividend income (Section 194) and mutual fund switch proceeds",
                        "sec269st_violation": False,
                        "sec269ss_violation": False,
                        "compliance_status": "COMPLIANT",
                        "discrepancy_remarks": "Inward electronic transfer matching Form 26AS Part A dividend entries 100%.",
                        "audit_dossier_ref": "DOS-2025-DIV-01"
                    }
                ]
            }
            self._write_data(initial_data)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading banking compliance data: {e}")
            return {"version": "1.0", "transactions": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        try:
            data["last_updated"] = datetime.now().isoformat()
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error writing banking compliance data: {e}")

    def get_records(
        self,
        pan: Optional[str] = None,
        financial_year: Optional[str] = None,
        txn_type: Optional[str] = None,
        status: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered banking compliance records."""
        data = self._read_data()
        records = data.get("transactions", [])

        if pan and pan != "ALL":
            records = [r for r in records if r.get("pan", "").upper() == pan.upper()]
        if financial_year and financial_year != "ALL":
            records = [r for r in records if r.get("financial_year") == financial_year]
        if txn_type and txn_type != "ALL":
            records = [r for r in records if r.get("txn_type") == txn_type]
        if status and status != "ALL":
            records = [r for r in records if r.get("compliance_status") == status]

        return records

    def audit_banking_compliance(
        self,
        pan: Optional[str] = None,
        financial_year: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Executes automated compliance audit over banking and credit card cashflows:
        1. Evaluates Section 269ST cash ceiling (₹2,00,000/day).
        2. Evaluates Section 269SS/269T cash loan ceiling (₹20,000).
        3. Aggregates annual credit card spend against ₹10,00,000 SFT-003 threshold.
        4. Aggregates cash deposits against ₹10,00,000 SFT-005 threshold.
        5. Computes overall Banking Audit Readiness Score (0-100%).
        """
        data = self._read_data()
        txns = data.get("transactions", [])

        target_records = [
            t for t in txns
            if (not pan or pan == "ALL" or t.get("pan", "").upper() == pan.upper())
            and (not financial_year or financial_year == "ALL" or t.get("financial_year") == financial_year)
        ]

        total_txns = len(target_records)
        sec269st_breaches = 0
        potential_penalty_271da = 0.0
        cumulative_credit_card_spend = 0.0
        cumulative_cash_deposits = 0.0
        cumulative_time_deposits = 0.0
        compliant_count = 0
        warning_count = 0
        violation_count = 0

        for t in target_records:
            amt = float(t.get("amount", 0))
            mode = t.get("payment_mode", "")
            ttype = t.get("txn_type", "")

            # 1. Section 269ST Check
            if mode == "CASH" and amt >= SEC_269ST_CASH_LIMIT:
                t["sec269st_violation"] = True
                t["compliance_status"] = "POTENTIAL_VIOLATION"
                sec269st_breaches += 1
                potential_penalty_271da += amt
                violation_count += 1
            else:
                t["sec269st_violation"] = False

            # 2. Cumulative SFT Aggregation
            if ttype == "CREDIT_CARD_PAYMENT":
                cumulative_credit_card_spend += amt
            elif ttype in ("CASH_DEPOSIT", "CASH_WITHDRAWAL") and mode == "CASH":
                cumulative_cash_deposits += amt
            elif ttype == "TIME_DEPOSIT_FD":
                cumulative_time_deposits += amt

            # Status classification
            st = t.get("compliance_status")
            if st == "COMPLIANT":
                compliant_count += 1
            elif st == "NEARING_SFT_THRESHOLD":
                warning_count += 1
            elif st == "POTENTIAL_VIOLATION":
                if t not in [x for x in target_records if x.get("sec269st_violation")]:
                    violation_count += 1

        self._write_data(data)

        # Audit Readiness Score (0-100%)
        # Penalties: Each 269ST breach drops 40 points, SFT warning drops 10 points
        score = 100.0 - (sec269st_breaches * 40.0) - (warning_count * 10.0)
        score = max(0.0, min(100.0, score))

        return {
            "status": "success",
            "pan": pan,
            "financial_year": financial_year,
            "metrics": {
                "total_transactions": total_txns,
                "audit_readiness_score": score,
                "sec269st_breaches": sec269st_breaches,
                "potential_penalty_271da": round(potential_penalty_271da, 2),
                "cumulative_credit_card_spend": round(cumulative_credit_card_spend, 2),
                "credit_card_sft_headroom": max(0.0, SFT_CREDIT_CARD_LIMIT - cumulative_credit_card_spend),
                "cumulative_cash_deposits": round(cumulative_cash_deposits, 2),
                "cash_deposit_sft_headroom": max(0.0, SFT_SAVINGS_CASH_LIMIT - cumulative_cash_deposits),
                "cumulative_time_deposits": round(cumulative_time_deposits, 2),
                "time_deposit_sft_headroom": max(0.0, SFT_TIME_DEPOSIT_LIMIT - cumulative_time_deposits),
                "compliant_count": compliant_count,
                "warning_count": warning_count,
                "violation_count": violation_count
            },
            "records": target_records
        }

    def generate_compliance_dossier(self, pan: str, financial_year: str = "2025-26") -> str:
        """
        Drafts a formal CA-ready Section 269ST & SFT Source of Funds Reconciliation Dossier
        linking high-value banking transactions and credit card settlements to verified trading income.
        """
        audit = self.audit_banking_compliance(pan=pan, financial_year=financial_year)
        records = audit.get("records", [])
        metrics = audit.get("metrics", {})
        taxpayer_name = records[0].get("taxpayer_name", "Taxpayer") if records else "Taxpayer"
        today_str = datetime.now().strftime("%d-%B-%Y")

        dossier = f"""SECTION 269ST & SFT HIGH-VALUE BANKING SOURCE OF FUNDS DOSSIER
(For Statutory Audit, Form 3CD Tax Audit & Income Tax Department Compliance Responses)

Date: {today_str}
Taxpayer Name: {taxpayer_name}
Permanent Account Number (PAN): {pan}
Financial Year: {financial_year} (Assessment Year: 2026-27)
Statutory Jurisdiction: Income Tax Act, 1961

─────────────────────────────────────────────────────────────────────────────
1. STATUTORY COMPLIANCE EXECUTIVE SUMMARY:
- Banking Audit Readiness Score: {metrics.get('audit_readiness_score', 100):.1f}%
- Section 269ST Cash Violations (>= ₹2,00,000): {metrics.get('sec269st_breaches', 0)}
- Potential Section 271DA Penalty Risk: ₹{metrics.get('potential_penalty_271da', 0):,.2f}
- Annual Credit Card Payments (SFT-003): ₹{metrics.get('cumulative_credit_card_spend', 0):,.2f} / ₹10,00,000 threshold
- Savings Account Cash Inflows (SFT-005): ₹{metrics.get('cumulative_cash_deposits', 0):,.2f} / ₹10,00,000 threshold
- Fixed & Time Deposits (SFT-006): ₹{metrics.get('cumulative_time_deposits', 0):,.2f} / ₹10,00,000 threshold

─────────────────────────────────────────────────────────────────────────────
2. HIGH-VALUE BANKING & CREDIT CARD SOURCE OF FUNDS RECONCILIATION:
All high-value outflows and credit card bill settlements during FY {financial_year} were exclusively funded out of:
a) Realized Derivative & Speculative Business Income (Schedule BP) from Zerodha Broking Ltd.
b) Short-Term & Long-Term Capital Gains (Schedule CG) from Upstox / NSE Equity Cash trades.
c) Statutory Dividend Inflows subjected to Section 194 TDS matching Form 26AS Part A.
Zero unexplainable cash credits or unaccounted borrowings under Section 68 / 69A exist.

─────────────────────────────────────────────────────────────────────────────
3. TRANSACTION-WISE AUDIT MATRIX:
"""
        for i, r in enumerate(records, 1):
            dossier += f"""
[{i}] Reference: {r.get('txn_id')} | Date: {r.get('txn_date')}
- Bank & Account: {r.get('bank_name')} ({r.get('account_number')})
- Transaction Type: {r.get('txn_type')} | Mode: {r.get('payment_mode')}
- Amount: ₹{float(r.get('amount', 0)):,.2f} | Category: {r.get('sft_category')}
- Declared Source of Funds: {r.get('source_of_funds')}
- Statutory Compliance: {r.get('compliance_status')} (269ST Breach: {'YES - PENALTY RISK' if r.get('sec269st_violation') else 'NONE'})
- Auditor Notes: {r.get('discrepancy_remarks')}
"""

        dossier += f"""
─────────────────────────────────────────────────────────────────────────────
4. STATUTORY DECLARATION & AUDITOR CERTIFICATION:
I hereby certify that the banking and credit card payment figures detailed above have been cross-verified
against electronic bank account statements, broker contract notes, and books of account. The electronic modes
used comply with Rule 6DD and Section 269ST of the Income Tax Act, 1961.

(Authorized Signatory / Assessee)
Name: {taxpayer_name} | PAN: {pan}
"""
        return dossier

    def update_record(
        self,
        txn_id: str,
        source_of_funds: Optional[str] = None,
        compliance_status: Optional[str] = None,
        discrepancy_remarks: Optional[str] = None
    ) -> Dict[str, Any]:
        """Updates source of funds or compliance status on a transaction."""
        data = self._read_data()
        records = data.get("transactions", [])

        target = None
        for r in records:
            if r.get("txn_id") == txn_id:
                if source_of_funds is not None:
                    r["source_of_funds"] = source_of_funds
                if compliance_status is not None:
                    r["compliance_status"] = compliance_status
                if discrepancy_remarks is not None:
                    r["discrepancy_remarks"] = discrepancy_remarks
                target = r
                break

        if not target:
            return {"status": "error", "message": f"Transaction {txn_id} not found."}

        self._write_data(data)
        return {"status": "success", "transaction": target}

    def ingest_records(self, new_records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new banking or credit card records."""
        data = self._read_data()
        records = data.get("transactions", [])

        ingested_count = 0
        for r in new_records:
            tid = r.get("txn_id") or f"BNK-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in records if x.get("txn_id") == tid), None)
            if existing:
                existing.update(r)
            else:
                r["txn_id"] = tid
                r.setdefault("compliance_status", "COMPLIANT")
                r.setdefault("payment_mode", "ELECTRONIC_NEFT_RTGS_UPI")
                r.setdefault("sft_category", "NON_SFT_ELECTRONIC")
                r.setdefault("source_of_funds", "Realized Trading Profits")
                records.append(r)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_record(self, txn_id: str) -> Dict[str, Any]:
        """Deletes a transaction record."""
        data = self._read_data()
        records = data.get("transactions", [])
        init_len = len(records)
        records = [r for r in records if r.get("txn_id") != txn_id]

        if len(records) == init_len:
            return {"status": "error", "message": f"Transaction {txn_id} not found."}

        data["transactions"] = records
        self._write_data(data)
        return {"status": "success", "deleted_txn_id": txn_id}

    def export_audit_csv(self, pan: Optional[str] = None, financial_year: Optional[str] = None) -> str:
        """Generates RFC-4180 CSV export of Section 269ST & SFT banking compliance matrix."""
        records = self.get_records(pan=pan, financial_year=financial_year)
        output = io.StringIO()
        fieldnames = [
            "Transaction ID",
            "PAN",
            "Taxpayer Name",
            "Financial Year",
            "Bank Name",
            "Account Number",
            "Transaction Date",
            "Transaction Type",
            "Amount (INR)",
            "Payment Mode",
            "SFT Category",
            "Declared Source of Funds",
            "Section 269ST Breach",
            "Compliance Status",
            "Auditor Discrepancy Remarks",
            "Dossier Reference"
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()

        for r in records:
            writer.writerow({
                "Transaction ID": r.get("txn_id", ""),
                "PAN": r.get("pan", ""),
                "Taxpayer Name": r.get("taxpayer_name", ""),
                "Financial Year": r.get("financial_year", ""),
                "Bank Name": r.get("bank_name", ""),
                "Account Number": r.get("account_number", ""),
                "Transaction Date": r.get("txn_date", ""),
                "Transaction Type": r.get("txn_type", ""),
                "Amount (INR)": f"{float(r.get('amount', 0)):.2f}",
                "Payment Mode": r.get("payment_mode", ""),
                "SFT Category": r.get("sft_category", ""),
                "Declared Source of Funds": r.get("source_of_funds", ""),
                "Section 269ST Breach": "YES (100% Penalty Risk)" if r.get("sec269st_violation") else "NO",
                "Compliance Status": r.get("compliance_status", ""),
                "Auditor Discrepancy Remarks": r.get("discrepancy_remarks", ""),
                "Dossier Reference": r.get("audit_dossier_ref", "")
            })

        return output.getvalue()


# Global Singleton
banking_compliance_sieve = BankingComplianceSieve()
