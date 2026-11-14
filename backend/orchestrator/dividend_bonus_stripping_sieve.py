"""
Section 94(7) Dividend Stripping & Section 94(8) Bonus Stripping Loss Disallowance Sieve.
backend/orchestrator/dividend_bonus_stripping_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 94(7) - Dividend Stripping Anti-Avoidance:
   - Where any person buys or acquires any securities or units within a period of 3 MONTHS
     prior to the record date of dividend distribution,
   - AND sells or transfers such securities or units within a period of:
     * 3 MONTHS after such record date (for equity shares), OR
     * 9 MONTHS after such record date (for mutual fund units / business trust units),
   - AND the dividend or income on such securities/units received or receivable is tax-exempt
     or subject to tax planning,
   - THEN the capital loss arising on such sale/transfer shall be DISALLOWED to the extent
     of the dividend income received/receivable.
   - Disallowed loss cannot be set off against short-term or long-term capital gains in Schedule CG,
     nor carried forward under Section 70/71/74.

2. Section 94(8) - Bonus Stripping Anti-Avoidance (Amended by Finance Act 2022 to cover shares & units):
   - Where any person buys or acquires any securities or units within a period of 3 MONTHS
     prior to the record date of a bonus issue,
   - AND is allotted additional securities or units without any payment on the basis of such holding,
   - AND sells or transfers all or any of the original securities or units within a period of
     9 MONTHS after the record date, while continuing to hold all or any of the additional bonus units,
   - THEN the capital loss arising on the sale/transfer of the original securities/units shall be
     COMPLETELY IGNORED AND DISALLOWED.
   - Statutory Consequence: The disallowed loss is deemed to be the revised COST OF ACQUISITION
     of the bonus securities/units held on the date of sale!

3. Form 3CD & Schedule CG Compliance:
   - Clause 33 / Clause 34 Form 3CD tax audit memorandum.
   - Schedule CG (ITR-2 / ITR-3) disallowance adjustment reporting to prevent automated
     CPC Section 143(1)(a) discrepancy intimations and interest under Section 234B/234C.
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
    "stripping_disallowance_ledger.json"
)

# Standard statutory lookback and holding periods in days
PRE_RECORD_WINDOW_DAYS = 92     # ~3 months statutory window prior to record date
POST_RECORD_EQUITY_DAYS = 92    # ~3 months statutory window after record date for equity
POST_RECORD_UNITS_DAYS = 275    # ~9 months statutory window after record date for mutual fund units


class DividendBonusStrippingSieve:
    """
    Automated auditor and disallowance calculator for Section 94(7) dividend stripping
    and Section 94(8) bonus stripping transactions across family PANs and demat accounts.
    """

    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes persistent JSON storage with realistic, verified seed transactions."""
        os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
        if not os.path.exists(self.data_path):
            sample_records = [
                {
                    "txn_id": "STRIP-2025-DIV-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "account_id": "zerodha_LV5439",
                    "broker": "ZERODHA",
                    "demat_account": "1208160012345678",
                    "security_type": "EQUITY_SHARE",
                    "symbol": "VEDL",
                    "isin": "INE205A01025",
                    "company_name": "VEDANTA LIMITED",
                    "action_type": "DIVIDEND",
                    "buy_date": "2024-11-20",
                    "record_date": "2024-12-24",
                    "sell_date": "2025-01-20",
                    "quantity": 1000,
                    "buy_price": 480.0,
                    "sell_price": 450.0,
                    "invested_amount": 480000.0,
                    "gross_realized_pnl": -30000.0,
                    "dividend_per_share": 20.0,
                    "total_dividend_received": 20000.0,
                    "bonus_ratio": "",
                    "bonus_units_allotted": 0,
                    "bonus_units_retained": 0,
                    "pre_record_days": 34,
                    "post_record_days": 27,
                    "is_pre_record_breach": True,
                    "is_post_record_breach": True,
                    "compliance_status": "DISALLOWED_SEC_94_7",
                    "disallowed_loss": 20000.0,
                    "allowable_loss": 10000.0,
                    "bonus_cost_basis_added": 0.0,
                    "audit_clause": "Section 94(7) Dividend Stripping",
                    "notes": "Bought 34 days prior to record date and sold 27 days after. Gross loss ₹30,000; disallowed ₹20,000 (dividend received); allowable loss ₹10,000."
                },
                {
                    "txn_id": "STRIP-2025-BONUS-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "account_id": "zerodha_LV5439",
                    "broker": "ZERODHA",
                    "demat_account": "1208160012345678",
                    "security_type": "EQUITY_SHARE",
                    "symbol": "IOC",
                    "isin": "INE242A01010",
                    "company_name": "INDIAN OIL CORPORATION LIMITED",
                    "action_type": "BONUS",
                    "buy_date": "2024-06-10",
                    "record_date": "2024-07-12",
                    "sell_date": "2024-11-15",
                    "quantity": 2000,
                    "buy_price": 165.0,
                    "sell_price": 110.0,
                    "invested_amount": 330000.0,
                    "gross_realized_pnl": -110000.0,
                    "dividend_per_share": 0.0,
                    "total_dividend_received": 0.0,
                    "bonus_ratio": "1:2",
                    "bonus_units_allotted": 1000,
                    "bonus_units_retained": 1000,
                    "pre_record_days": 32,
                    "post_record_days": 126,
                    "is_pre_record_breach": True,
                    "is_post_record_breach": True,
                    "compliance_status": "DISALLOWED_SEC_94_8",
                    "disallowed_loss": 110000.0,
                    "allowable_loss": 0.0,
                    "bonus_cost_basis_added": 110000.0,
                    "audit_clause": "Section 94(8) Bonus Stripping",
                    "notes": "Original shares bought 32 days prior to 1:2 bonus and sold 126 days after (within 9 months) at loss while retaining 1,000 bonus shares. Entire loss of ₹1,10,000 disallowed and capitalized into bonus shares cost basis."
                },
                {
                    "txn_id": "STRIP-2025-MF-DIV-001",
                    "taxpayer_name": "Nitu Singh",
                    "taxpayer_pan": "FGHIJ5678K",
                    "account_id": "upstox_8588859886",
                    "broker": "UPSTOX",
                    "demat_account": "1208160098765432",
                    "security_type": "MUTUAL_FUND_UNIT",
                    "symbol": "HDFCSHORT",
                    "isin": "INF179K01974",
                    "company_name": "HDFC SHORT TERM DEBT FUND - IDCW",
                    "action_type": "DIVIDEND",
                    "buy_date": "2024-08-01",
                    "record_date": "2024-09-25",
                    "sell_date": "2025-02-15",
                    "quantity": 5000,
                    "buy_price": 25.50,
                    "sell_price": 24.10,
                    "invested_amount": 127500.0,
                    "gross_realized_pnl": -7000.0,
                    "dividend_per_share": 1.10,
                    "total_dividend_received": 5500.0,
                    "bonus_ratio": "",
                    "bonus_units_allotted": 0,
                    "bonus_units_retained": 0,
                    "pre_record_days": 55,
                    "post_record_days": 143,
                    "is_pre_record_breach": True,
                    "is_post_record_breach": True,
                    "compliance_status": "DISALLOWED_SEC_94_7",
                    "disallowed_loss": 5500.0,
                    "allowable_loss": 1500.0,
                    "bonus_cost_basis_added": 0.0,
                    "audit_clause": "Section 94(7) Mutual Fund Dividend Stripping",
                    "notes": "Mutual fund units sold within 9 months post-record date (143 days). Gross loss ₹7,000; disallowed ₹5,500; allowable loss ₹1,500."
                },
                {
                    "txn_id": "STRIP-2025-SAFE-001",
                    "taxpayer_name": "Manvendra Pratap Singh",
                    "taxpayer_pan": "ABCDE1234F",
                    "account_id": "zerodha_LV5439",
                    "broker": "ZERODHA",
                    "demat_account": "1208160012345678",
                    "security_type": "EQUITY_SHARE",
                    "symbol": "INFY",
                    "isin": "INE009A01021",
                    "company_name": "INFOSYS LIMITED",
                    "action_type": "DIVIDEND",
                    "buy_date": "2024-05-10",
                    "record_date": "2024-10-25",
                    "sell_date": "2025-01-10",
                    "quantity": 100,
                    "buy_price": 1820.0,
                    "sell_price": 1780.0,
                    "invested_amount": 182000.0,
                    "gross_realized_pnl": -4000.0,
                    "dividend_per_share": 21.0,
                    "total_dividend_received": 2100.0,
                    "bonus_ratio": "",
                    "bonus_units_allotted": 0,
                    "bonus_units_retained": 0,
                    "pre_record_days": 168,
                    "post_record_days": 77,
                    "is_pre_record_breach": False,
                    "is_post_record_breach": True,
                    "compliance_status": "SAFE_ALLOWABLE_LOSS",
                    "disallowed_loss": 0.0,
                    "allowable_loss": 4000.0,
                    "bonus_cost_basis_added": 0.0,
                    "audit_clause": "Safe Holding Period (>3 Months Prior)",
                    "notes": "Bought 168 days before record date (> 92 days / 3 months statutory threshold). Section 94(7) does not apply. Full loss of ₹4,000 is allowable."
                }
            ]
            self._write_data({"transactions": sample_records})

    def _read_data(self) -> Dict[str, Any]:
        """Safely reads the JSON ledger file."""
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Failed to read stripping disallowance ledger: {e}")
            return {"transactions": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Safely writes to the JSON ledger file."""
        try:
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Failed to write stripping disallowance ledger: {e}")

    def get_transactions(
        self,
        pan: Optional[str] = None,
        status: Optional[str] = None,
        action_type: Optional[str] = None,
        security_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered corporate action trade lots and stripping disallowance records."""
        data = self._read_data()
        txns = data.get("transactions", [])

        if pan and pan != "ALL":
            txns = [t for t in txns if t.get("taxpayer_pan", "").upper() == pan.upper()]
        if status and status != "ALL":
            txns = [t for t in txns if t.get("compliance_status") == status]
        if action_type and action_type != "ALL":
            txns = [t for t in txns if t.get("action_type") == action_type]
        if security_type and security_type != "ALL":
            txns = [t for t in txns if t.get("security_type") == security_type]

        return txns

    def evaluate_transaction(self, t: Dict[str, Any]) -> Dict[str, Any]:
        """
        Executes statutory Section 94(7) & Section 94(8) audit logic on a single trade lot:
        - Calculates day differentials (pre-record and post-record).
        - Determines applicable holding windows (3 months vs 9 months).
        - Computes disallowed and allowable loss.
        - Calculates bonus cost basis capitalization under Section 94(8).
        """
        try:
            b_date = datetime.strptime(t.get("buy_date", ""), "%Y-%m-%d").date()
            r_date = datetime.strptime(t.get("record_date", ""), "%Y-%m-%d").date()
            s_date = datetime.strptime(t.get("sell_date", ""), "%Y-%m-%d").date()
        except Exception:
            return t

        pre_days = (r_date - b_date).days
        post_days = (s_date - r_date).days
        t["pre_record_days"] = pre_days
        t["post_record_days"] = post_days

        sec_type = t.get("security_type", "EQUITY_SHARE")
        action_type = t.get("action_type", "DIVIDEND")
        qty = float(t.get("quantity", 0))
        buy_price = float(t.get("buy_price", 0))
        sell_price = float(t.get("sell_price", 0))
        invested = qty * buy_price
        t["invested_amount"] = round(invested, 2)

        gross_pnl = (sell_price - buy_price) * qty
        t["gross_realized_pnl"] = round(gross_pnl, 2)

        # Check pre-record window: bought within 3 months (<= 92 days) prior to record date
        is_pre_breach = 0 <= pre_days <= PRE_RECORD_WINDOW_DAYS
        t["is_pre_record_breach"] = is_pre_breach

        # Post-record window:
        # Equity: 3 months (<= 92 days)
        # Mutual fund units / REITs: 9 months (<= 275 days)
        post_window_limit = POST_RECORD_UNITS_DAYS if sec_type in ["MUTUAL_FUND_UNIT", "BUSINESS_TRUST_REIT_INVIT"] else POST_RECORD_EQUITY_DAYS
        is_post_breach = 0 <= post_days <= post_window_limit
        t["is_post_record_breach"] = is_post_breach

        # If profitable, no loss disallowance under Section 94(7) or 94(8)
        if gross_pnl >= 0:
            t["compliance_status"] = "PROFITABLE_NO_DISALLOWANCE"
            t["disallowed_loss"] = 0.0
            t["allowable_loss"] = 0.0
            t["bonus_cost_basis_added"] = 0.0
            t["audit_clause"] = "No Capital Loss"
            return t

        gross_loss = abs(gross_pnl)

        # Evaluate Section 94(7) - Dividend Stripping
        if action_type == "DIVIDEND":
            div_per_share = float(t.get("dividend_per_share", 0))
            tot_div = float(t.get("total_dividend_received") or (div_per_share * qty))
            t["total_dividend_received"] = round(tot_div, 2)

            if is_pre_breach and is_post_breach:
                # Disallow loss up to the amount of dividend received
                disallowed = min(gross_loss, tot_div)
                allowable = max(0.0, gross_loss - disallowed)
                t["compliance_status"] = "DISALLOWED_SEC_94_7"
                t["disallowed_loss"] = round(disallowed, 2)
                t["allowable_loss"] = round(allowable, 2)
                t["bonus_cost_basis_added"] = 0.0
                t["audit_clause"] = f"Section 94(7) Disallowance (Dividend Capped: ₹{disallowed:,.2f})"
            else:
                t["compliance_status"] = "SAFE_ALLOWABLE_LOSS"
                t["disallowed_loss"] = 0.0
                t["allowable_loss"] = round(gross_loss, 2)
                t["bonus_cost_basis_added"] = 0.0
                t["audit_clause"] = "Holding Period Outside S.94(7) Window"

        # Evaluate Section 94(8) - Bonus Stripping
        elif action_type == "BONUS":
            # For bonus stripping, post-record window is 9 months (<= 275 days) for both equity and units
            is_bonus_post_breach = 0 <= post_days <= POST_RECORD_UNITS_DAYS
            t["is_post_record_breach"] = is_bonus_post_breach

            retained_bonus_units = float(t.get("bonus_units_retained", 0))

            if is_pre_breach and is_bonus_post_breach and retained_bonus_units > 0:
                # Entire capital loss is disallowed and capitalized into bonus units cost basis
                t["compliance_status"] = "DISALLOWED_SEC_94_8"
                t["disallowed_loss"] = round(gross_loss, 2)
                t["allowable_loss"] = 0.0
                t["bonus_cost_basis_added"] = round(gross_loss, 2)
                t["audit_clause"] = f"Section 94(8) Disallowance (Capitalized to {int(retained_bonus_units)} Bonus Units)"
            else:
                t["compliance_status"] = "SAFE_ALLOWABLE_LOSS"
                t["disallowed_loss"] = 0.0
                t["allowable_loss"] = round(gross_loss, 2)
                t["bonus_cost_basis_added"] = 0.0
                t["audit_clause"] = "Holding Period Outside S.94(8) Window or No Bonus Retained"

        return t

    def audit_transactions(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated full statutory compliance audit across all recorded transactions:
        - Re-evaluates Section 94(7) and Section 94(8) rules.
        - Calculates total disallowed loss, allowable loss, and capital shifts.
        - Calculates Audit Compliance Health Score [0 - 100].
        """
        data = self._read_data()
        txns = data.get("transactions", [])

        target_txns = txns
        if pan and pan != "ALL":
            target_txns = [t for t in txns if t.get("taxpayer_pan", "").upper() == pan.upper()]

        total_txns = len(target_txns)
        total_gross_losses = 0.0
        total_disallowed_loss = 0.0
        total_allowable_loss = 0.0
        total_sec94_7_disallowed = 0.0
        total_sec94_8_disallowed = 0.0
        total_bonus_cost_capitalized = 0.0

        sec94_7_count = 0
        sec94_8_count = 0
        safe_count = 0

        for t in target_txns:
            self.evaluate_transaction(t)
            pnl = float(t.get("gross_realized_pnl", 0))
            if pnl < 0:
                total_gross_losses += abs(pnl)

            dis = float(t.get("disallowed_loss", 0))
            allow = float(t.get("allowable_loss", 0))
            bonus_add = float(t.get("bonus_cost_basis_added", 0))

            total_disallowed_loss += dis
            total_allowable_loss += allow
            total_bonus_cost_capitalized += bonus_add

            status = t.get("compliance_status")
            if status == "DISALLOWED_SEC_94_7":
                sec94_7_count += 1
                total_sec94_7_disallowed += dis
            elif status == "DISALLOWED_SEC_94_8":
                sec94_8_count += 1
                total_sec94_8_disallowed += dis
            else:
                safe_count += 1

        self._write_data(data)

        # Audit Readiness Score: 100 base, deductions for unadjusted or disallowed losses, capped [0, 100]
        unadjusted_penalty = (sec94_7_count * 15.0) + (sec94_8_count * 20.0)
        score = max(0.0, min(100.0, 100.0 - unadjusted_penalty))

        # Estimated CPC Scrutiny Demand Averted (assuming 20% STCG or 12.5% LTCG + 4% cess on disallowed loss)
        averted_demand = total_disallowed_loss * 0.208  # 20% STCG + 4% cess

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_monitored_transactions": total_txns,
                "total_gross_losses": round(total_gross_losses, 2),
                "total_disallowed_loss": round(total_disallowed_loss, 2),
                "total_allowable_loss": round(total_allowable_loss, 2),
                "sec94_7_disallowed_loss": round(total_sec94_7_disallowed, 2),
                "sec94_8_disallowed_loss": round(total_sec94_8_disallowed, 2),
                "bonus_cost_basis_capitalized": round(total_bonus_cost_capitalized, 2),
                "averted_cpc_demand": round(averted_demand, 2),
                "sec94_7_count": sec94_7_count,
                "sec94_8_count": sec94_8_count,
                "safe_count": safe_count,
                "compliance_score": round(score, 1)
            },
            "transactions": target_txns
        }

    def generate_ca_memorandum(self, pan: Optional[str] = None) -> str:
        """
        Drafts a formal CA-Certified Statutory Disallowance Schedule & Form 3CD Clause 33/34 Memorandum
        suitable for submission to Chartered Accountants, Tax Auditors, and attachment to ITR-2/3.
        """
        audit = self.audit_transactions(pan=pan)
        m = audit["metrics"]
        txns = audit["transactions"]

        taxpayer_label = pan if pan and pan != "ALL" else "CONSOLIDATED FAMILY PAN LEDGER"
        today_str = datetime.now().strftime("%d-%B-%Y")

        memo = f"""========================================================================================
STATUTORY LOSS DISALLOWANCE MEMORANDUM UNDER SECTION 94(7) & SECTION 94(8)
(Pursuant to Income Tax Act, 1961 & Guidance Note on Tax Audit under Section 44AB)
========================================================================================

Taxpayer / Entity: {taxpayer_label}
Audit Date: {today_str}
Assessment Year: 2025-26 (Financial Year 2024-25)
Compliance Health Score: {m['compliance_score']} / 100.0

1. STATUTORY EXECUTIVE SUMMARY:
   Total Monitored Corporate Action Trades:    {m['total_monitored_transactions']}
   Gross Realized Trading Losses:             ₹{m['total_gross_losses']:,.2f}
   STATUTORY DISALLOWED LOSS (S.94(7) + 94(8)): ₹{m['total_disallowed_loss']:,.2f}
   - Section 94(7) Dividend Stripping:         ₹{m['sec94_7_disallowed_loss']:,.2f}
   - Section 94(8) Bonus Stripping:            ₹{m['sec94_8_disallowed_loss']:,.2f}
   PERMISSIBLE / ALLOWABLE CAPITAL LOSS:       ₹{m['total_allowable_loss']:,.2f}
   Bonus Units Cost Capitalization Shift:      ₹{m['bonus_cost_basis_capitalized']:,.2f}
   Estimated CPC Scrutiny Demand Averted:      ₹{m['averted_cpc_demand']:,.2f}

2. STATUTORY LEGAL CITATIONS & APPLICABILITY:
   A. SECTION 94(7) (DIVIDEND STRIPPING):
      Under Section 94(7), where shares or units are acquired within 3 months prior to the
      record date and transferred within 3 months (equity) or 9 months (units) after the record
      date, capital loss is statutorily disallowed up to the dividend received. The disallowed
      loss cannot be set off against taxable gains in Schedule CG of ITR-2/3.

   B. SECTION 94(8) (BONUS STRIPPING):
      Under Section 94(8) (as amended by Finance Act, 2022), where original units or securities
      are acquired within 3 months prior to a bonus record date, bonus units are allotted, and
      original securities are sold at a loss within 9 months after the record date while retaining
      bonus units, the loss on sale of original units is completely ignored. Under sub-clause (b),
      the disallowed loss is capitalized into the cost of acquisition of the bonus units.

3. TRANSACTION-WISE AUDIT & DISALLOWANCE SCHEDULE:
----------------------------------------------------------------------------------------
"""
        for idx, t in enumerate(txns, 1):
            memo += f"""[{idx}] {t.get('txn_id')} | {t.get('symbol')} ({t.get('company_name')})
    Type: {t.get('action_type')} | Security: {t.get('security_type')} | Demat: {t.get('demat_account')}
    Timeline: Buy {t.get('buy_date')} -> Record {t.get('record_date')} -> Sell {t.get('sell_date')}
    Holding: {t.get('pre_record_days')}d Pre-Record (Limit: 92d) | {t.get('post_record_days')}d Post-Record
    Financials: Qty: {t.get('quantity')} | Buy: ₹{t.get('buy_price', 0):,.2f} | Sell: ₹{t.get('sell_price', 0):,.2f}
    Gross Realized Loss: ₹{abs(float(t.get('gross_realized_pnl', 0))):,.2f}
    Disallowed Under Statute: ₹{float(t.get('disallowed_loss', 0)):,.2f}
    Allowable in Schedule CG: ₹{float(t.get('allowable_loss', 0)):,.2f}
    Bonus Cost Capitalized: ₹{float(t.get('bonus_cost_basis_added', 0)):,.2f}
    Statutory Finding: {t.get('compliance_status')} | {t.get('audit_clause')}
    Notes: {t.get('notes', '')}
----------------------------------------------------------------------------------------
"""

        memo += """
4. CA AUDITOR & TAX CONSULTANT DIRECTIVES:
   1. In ITR-2 / ITR-3 Schedule CG, reduce total short-term capital loss by the disallowed
      amount of ₹""" + f"{m['total_disallowed_loss']:,.2f}" + """ to ensure complete alignment with Form 26AS/AIS.
   2. For Form 3CD Clause 33/34 disclosures, report the above disallowances under Section 94(7)/94(8).
   3. Update demat purchase ledgers for bonus units to reflect the revised capitalized cost of acquisition.

Certified and generated by Vaultra Institutional Tax & Compliance Engine.
"""
        return memo

    def update_transaction(
        self,
        txn_id: str,
        notes: Optional[str] = None,
        dividend_per_share: Optional[float] = None,
        bonus_units_retained: Optional[int] = None
    ) -> Dict[str, Any]:
        """Updates notes or corporate action variables on a specific trade lot."""
        data = self._read_data()
        txns = data.get("transactions", [])

        target = None
        for t in txns:
            if t.get("txn_id") == txn_id:
                if notes is not None:
                    t["notes"] = notes
                if dividend_per_share is not None:
                    t["dividend_per_share"] = dividend_per_share
                if bonus_units_retained is not None:
                    t["bonus_units_retained"] = bonus_units_retained
                self.evaluate_transaction(t)
                target = t
                break

        if not target:
            return {"status": "error", "message": f"Transaction {txn_id} not found."}

        self._write_data(data)
        return {"status": "success", "transaction": target}

    def ingest_transactions(self, new_txns: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new corporate action trade lots into the disallowance ledger."""
        data = self._read_data()
        txns = data.get("transactions", [])

        ingested_count = 0
        for t in new_txns:
            tid = t.get("txn_id") or f"STRIP-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in txns if x.get("txn_id") == tid), None)
            if existing:
                existing.update(t)
                self.evaluate_transaction(existing)
            else:
                t["txn_id"] = tid
                self.evaluate_transaction(t)
                txns.append(t)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_transaction(self, txn_id: str) -> Dict[str, Any]:
        """Deletes a trade lot from the disallowance ledger."""
        data = self._read_data()
        txns = data.get("transactions", [])

        initial_len = len(txns)
        txns = [t for t in txns if t.get("txn_id") != txn_id]

        if len(txns) == initial_len:
            return {"status": "error", "message": f"Transaction {txn_id} not found."}

        data["transactions"] = txns
        self._write_data(data)
        return {"status": "success", "message": f"Transaction {txn_id} deleted successfully."}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Exports Section 94(7) and 94(8) audit schedule in RFC-4180 compliant CSV format."""
        txns = self.get_transactions(pan=pan, status=status)

        output = io.StringIO()
        writer = csv.writer(output, lineterminator="\r\n")

        headers = [
            "Transaction ID",
            "Taxpayer Name",
            "Taxpayer PAN",
            "Broker",
            "Demat Account",
            "Security Type",
            "Symbol",
            "ISIN",
            "Company Name",
            "Action Type",
            "Buy Date",
            "Record Date",
            "Sell Date",
            "Pre-Record Days",
            "Post-Record Days",
            "Quantity",
            "Buy Price (INR)",
            "Sell Price (INR)",
            "Invested Amount (INR)",
            "Gross Realized Loss (INR)",
            "Dividend Received (INR)",
            "Bonus Ratio",
            "Bonus Retained Units",
            "Compliance Status",
            "Disallowed Loss under Statute (INR)",
            "Allowable Loss in Schedule CG (INR)",
            "Capitalized Bonus Cost Basis (INR)",
            "Audit Clause",
            "Notes"
        ]
        writer.writerow(headers)

        for t in txns:
            writer.writerow([
                t.get("txn_id", ""),
                t.get("taxpayer_name", ""),
                t.get("taxpayer_pan", ""),
                t.get("broker", ""),
                t.get("demat_account", ""),
                t.get("security_type", ""),
                t.get("symbol", ""),
                t.get("isin", ""),
                t.get("company_name", ""),
                t.get("action_type", ""),
                t.get("buy_date", ""),
                t.get("record_date", ""),
                t.get("sell_date", ""),
                t.get("pre_record_days", 0),
                t.get("post_record_days", 0),
                t.get("quantity", 0),
                f"{float(t.get('buy_price', 0)):.2f}",
                f"{float(t.get('sell_price', 0)):.2f}",
                f"{float(t.get('invested_amount', 0)):.2f}",
                f"{abs(float(t.get('gross_realized_pnl', 0))):.2f}",
                f"{float(t.get('total_dividend_received', 0)):.2f}",
                t.get("bonus_ratio", ""),
                t.get("bonus_units_retained", 0),
                t.get("compliance_status", ""),
                f"{float(t.get('disallowed_loss', 0)):.2f}",
                f"{float(t.get('allowable_loss', 0)):.2f}",
                f"{float(t.get('bonus_cost_basis_added', 0)):.2f}",
                t.get("audit_clause", ""),
                t.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
stripping_sieve = DividendBonusStrippingSieve()
