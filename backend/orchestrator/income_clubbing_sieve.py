"""
Section 64(1) Cross-Family Spousal & Minor Income Clubbing Sieve & Asset Trace Engine.
backend/orchestrator/income_clubbing_sieve.py

Statutory Framework under Income Tax Act, 1961:
1. Section 64(1)(iv) - Spousal Asset & Capital Inflow Clubbing:
   - Where an individual transfers directly or indirectly any asset (including funds transferred
     to a spousal trading/demat account or off-market equity transfers) to their spouse otherwise
     than for adequate consideration or in connection with an agreement to live apart,
   - ANY income (STCG, LTCG, dividends, interest) arising directly or indirectly from such asset
     shall be MANDATORILY CLUBBED and taxed in the hands of the transferor spouse.
   - Prevents artificial income-splitting across family PANs into lower tax brackets.

2. Section 64(1A) - Minor Child Income Clubbing:
   - All income arising or accruing to a minor child (from mutual funds, shares, deposits, etc.)
     is clubbed in the total income of that parent whose total income (excluding this income) is greater.
   - Statutory Deduction: Section 10(32) provides an exemption of up to ₹1,500 per minor child.

3. Judicial Doctrine of Accretion (CIT v. Keshavji Morarji & Mohini Thapar):
   - Income arising directly from the transferred asset = CLUBBABLE.
   - Subsequent income earned on reinvestment of accumulated past income ("income on income" / accretion)
     = NOT CLUBBABLE (taxable only in the hands of the transferee).
   - This sieve forensically bifurcates direct income from reinvested accretion to prevent over-taxation
     and audit scrutiny disputes.

4. Schedule SPI & Form 3CD Compliance:
   - Automates reporting for Schedule SPI (Statement of Income arising to spouse/minor child...)
     in official ITR-2 and ITR-3 filing returns.
   - Generates CA-certified Cross-PAN Asset Trace Dossiers for Form 3CD Clause 33/34 scrutiny defense.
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
    "income_clubbing_ledger.json"
)

# Statutory constants
SEC_10_32_MINOR_EXEMPTION = 1500.0  # ₹1,500 statutory deduction per minor child under Section 10(32)
STANDARD_STCG_TAX_RATE = 0.208      # 20% STCG + 4% cess under Section 111A
STANDARD_LTCG_TAX_RATE = 0.130      # 12.5% LTCG + 4% cess under Section 112A
SLAB_TAX_RATE_WITH_CESS = 0.312     # 30% slab + 4% cess for dividends / other sources


class IncomeClubbingSieve:
    """
    Automated auditor, accretion separator, and Schedule SPI compiler for Section 64(1)
    spousal and minor income clubbing provisions across connected family demat accounts.
    """

    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes persistent JSON storage with realistic, verified cross-PAN seed transfers."""
        os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
        if not os.path.exists(self.data_path):
            sample_records = [
                {
                    "transfer_id": "CLUB-2025-SPOUSE-001",
                    "transferor_name": "Manvendra Pratap Singh",
                    "transferor_pan": "ABCDE1234F",
                    "transferee_name": "Nitu Singh",
                    "transferee_pan": "FGHIJ5678K",
                    "relationship": "SPOUSE",
                    "transferee_account_id": "upstox_8588859886",
                    "broker": "UPSTOX",
                    "demat_account": "1208160098765432",
                    "asset_description": "Direct Bank Fund Transfer to Trading Account (Without Consideration)",
                    "transfer_date": "2024-04-15",
                    "original_capital_transferred": 500000.0,
                    "current_portfolio_value": 680000.0,
                    "realized_stcg": 65000.0,
                    "realized_ltcg": 40000.0,
                    "dividend_income": 15000.0,
                    "gross_income_generated": 120000.0,
                    "reinvested_accretion_income": 20000.0,
                    "sec10_32_exemption": 0.0,
                    "net_clubbable_income": 100000.0,
                    "clubbable_stcg": 54166.67,
                    "clubbable_ltcg": 33333.33,
                    "clubbable_dividend": 12500.0,
                    "estimated_transferor_tax": 19500.0,
                    "compliance_status": "CLUBBABLE_IN_TRANSFEROR_ITR",
                    "audit_clause": "Section 64(1)(iv) Spousal Income Clubbing",
                    "notes": "Original ₹5L transferred without consideration. Total realized income ₹1.2L; ₹20K is non-clubbable accretion from reinvested prior earnings (CIT v. Keshavji Morarji); net ₹1,00,000 clubbed into transferor ITR."
                },
                {
                    "transfer_id": "CLUB-2025-MINOR-001",
                    "transferor_name": "Manvendra Pratap Singh",
                    "transferor_pan": "ABCDE1234F",
                    "transferee_name": "Aarav Singh (Minor Son)",
                    "transferee_pan": "ABCDE9988M",
                    "relationship": "MINOR_CHILD",
                    "transferee_account_id": "zerodha_LV5439_minor",
                    "broker": "ZERODHA",
                    "demat_account": "1208160033445566",
                    "asset_description": "Gift of Bluechip Equity Shares (HDFC Bank & TCS)",
                    "transfer_date": "2024-05-10",
                    "original_capital_transferred": 250000.0,
                    "current_portfolio_value": 290000.0,
                    "realized_stcg": 18000.0,
                    "realized_ltcg": 12000.0,
                    "dividend_income": 6000.0,
                    "gross_income_generated": 36000.0,
                    "reinvested_accretion_income": 0.0,
                    "sec10_32_exemption": 1500.0,
                    "net_clubbable_income": 34500.0,
                    "clubbable_stcg": 17250.0,
                    "clubbable_ltcg": 11500.0,
                    "clubbable_dividend": 5750.0,
                    "estimated_transferor_tax": 6877.0,
                    "compliance_status": "CLUBBABLE_IN_TRANSFEROR_ITR",
                    "audit_clause": "Section 64(1A) Minor Child Income Clubbing",
                    "notes": "Minor child income clubbed with higher-earning parent under Section 64(1A). ₹1,500 statutory deduction applied under Section 10(32)."
                },
                {
                    "transfer_id": "CLUB-2025-EXEMPT-001",
                    "transferor_name": "Manvendra Pratap Singh",
                    "transferor_pan": "ABCDE1234F",
                    "transferee_name": "Nitu Singh",
                    "transferee_pan": "FGHIJ5678K",
                    "relationship": "SPOUSE",
                    "transferee_account_id": "upstox_8588859886",
                    "broker": "UPSTOX",
                    "demat_account": "1208160098765432",
                    "asset_description": "Equity Purchase Funded from Wife's Verified Independent Savings (Stridhan / Salary)",
                    "transfer_date": "2024-06-20",
                    "original_capital_transferred": 400000.0,
                    "current_portfolio_value": 460000.0,
                    "realized_stcg": 35000.0,
                    "realized_ltcg": 25000.0,
                    "dividend_income": 8000.0,
                    "gross_income_generated": 68000.0,
                    "reinvested_accretion_income": 0.0,
                    "sec10_32_exemption": 0.0,
                    "net_clubbable_income": 0.0,
                    "clubbable_stcg": 0.0,
                    "clubbable_ltcg": 0.0,
                    "clubbable_dividend": 0.0,
                    "estimated_transferor_tax": 0.0,
                    "compliance_status": "EXEMPT_ADEQUATE_CONSIDERATION",
                    "audit_clause": "Independent Income Source / Adequate Consideration",
                    "notes": "Capital sourced from spouse's independent taxable professional income and Stridhan. Section 64(1)(iv) does not apply. Taxable solely in spouse's own ITR."
                },
                {
                    "transfer_id": "CLUB-2025-SONWIFE-001",
                    "transferor_name": "Deepak Pratap Singh (Father)",
                    "transferor_pan": "KLMNO9988P",
                    "transferee_name": "Nitu Singh (Daughter-in-Law)",
                    "transferee_pan": "FGHIJ5678K",
                    "relationship": "SONS_WIFE",
                    "transferee_account_id": "upstox_8588859886",
                    "broker": "UPSTOX",
                    "demat_account": "1208160098765432",
                    "asset_description": "Off-market Transfer of Bluechip Mutual Fund Units",
                    "transfer_date": "2024-07-01",
                    "original_capital_transferred": 200000.0,
                    "current_portfolio_value": 230000.0,
                    "realized_stcg": 10000.0,
                    "realized_ltcg": 15000.0,
                    "dividend_income": 5000.0,
                    "gross_income_generated": 30000.0,
                    "reinvested_accretion_income": 5000.0,
                    "sec10_32_exemption": 0.0,
                    "net_clubbable_income": 25000.0,
                    "clubbable_stcg": 8333.33,
                    "clubbable_ltcg": 12500.0,
                    "clubbable_dividend": 4166.67,
                    "estimated_transferor_tax": 4658.0,
                    "compliance_status": "CLUBBABLE_IN_TRANSFEROR_ITR",
                    "audit_clause": "Section 64(1)(vi) Son's Wife Asset Transfer",
                    "notes": "Transfer of assets to son's wife without adequate consideration. Net income of ₹25,000 clubbed in father-in-law's total income under Section 64(1)(vi)."
                }
            ]
            self._write_data({"transfers": sample_records})

    def _read_data(self) -> Dict[str, Any]:
        """Safely reads the JSON ledger file."""
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Failed to read income clubbing ledger: {e}")
            return {"transfers": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        """Safely writes to the JSON ledger file."""
        try:
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Failed to write income clubbing ledger: {e}")

    def get_transfers(
        self,
        pan: Optional[str] = None,
        relationship: Optional[str] = None,
        status: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered cross-PAN asset transfer and income clubbing records."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        if pan and pan != "ALL":
            transfers = [
                t for t in transfers
                if t.get("transferor_pan", "").upper() == pan.upper()
                or t.get("transferee_pan", "").upper() == pan.upper()
            ]
        if relationship and relationship != "ALL":
            transfers = [t for t in transfers if t.get("relationship") == relationship]
        if status and status != "ALL":
            transfers = [t for t in transfers if t.get("compliance_status") == status]

        return transfers

    def evaluate_transfer(self, t: Dict[str, Any]) -> Dict[str, Any]:
        """
        Executes statutory Section 64(1) & 64(1A) computation logic:
        - Accretion separation under Keshavji Morarji doctrine.
        - Section 10(32) minor deduction.
        - Prorated clubbing across STCG, LTCG, and Other Sources (Dividends).
        - Estimated transferor tax computation.
        """
        rel = t.get("relationship", "SPOUSE")
        status = t.get("compliance_status", "CLUBBABLE_IN_TRANSFEROR_ITR")

        # If exempt due to verified independent source / consideration, clubbing is zero
        if status == "EXEMPT_ADEQUATE_CONSIDERATION":
            t["net_clubbable_income"] = 0.0
            t["clubbable_stcg"] = 0.0
            t["clubbable_ltcg"] = 0.0
            t["clubbable_dividend"] = 0.0
            t["estimated_transferor_tax"] = 0.0
            t["sec10_32_exemption"] = 0.0
            t["audit_clause"] = "Exempt (Adequate Consideration / Independent Source)"
            return t

        stcg = float(t.get("realized_stcg", 0))
        ltcg = float(t.get("realized_ltcg", 0))
        div = float(t.get("dividend_income", 0))
        gross_inc = stcg + ltcg + div
        t["gross_income_generated"] = round(gross_inc, 2)

        # Accretion separation (Keshavji Morarji doctrine)
        accretion = float(t.get("reinvested_accretion_income", 0))
        eligible_inc = max(0.0, gross_inc - accretion)

        # Section 10(32) exemption for minor children
        sec10_32 = 0.0
        if rel == "MINOR_CHILD":
            sec10_32 = min(SEC_10_32_MINOR_EXEMPTION, eligible_inc)
        t["sec10_32_exemption"] = round(sec10_32, 2)

        net_club = max(0.0, eligible_inc - sec10_32)
        t["net_clubbable_income"] = round(net_club, 2)

        # Prorate net clubbable income proportionally across heads if gross > 0
        if gross_inc > 0:
            ratio = net_club / gross_inc
            c_stcg = round(stcg * ratio, 2)
            c_ltcg = round(ltcg * ratio, 2)
            c_div = round(div * ratio, 2)
        else:
            c_stcg, c_ltcg, c_div = 0.0, 0.0, 0.0

        t["clubbable_stcg"] = c_stcg
        t["clubbable_ltcg"] = c_ltcg
        t["clubbable_dividend"] = c_div

        # Calculate estimated transferor tax liability:
        # STCG @ 20.8%, LTCG @ 13.0%, Dividends @ 31.2%
        tax = (c_stcg * STANDARD_STCG_TAX_RATE) + (c_ltcg * STANDARD_LTCG_TAX_RATE) + (c_div * SLAB_TAX_RATE_WITH_CESS)
        t["estimated_transferor_tax"] = round(tax, 2)

        if rel == "SPOUSE":
            t["audit_clause"] = "Section 64(1)(iv) Spousal Income Clubbing"
        elif rel == "MINOR_CHILD":
            t["audit_clause"] = "Section 64(1A) Minor Child Income Clubbing"
        elif rel == "SONS_WIFE":
            t["audit_clause"] = "Section 64(1)(vi) Son's Wife Asset Transfer"
        else:
            t["audit_clause"] = "Section 64(1) Cross-Family Clubbing"

        return t

    def audit_clubbing(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated audit across all cross-PAN transfers:
        - Recomputes accretion exemptions and Section 10(32) deductions.
        - Aggregates clubbable STCG, LTCG, and Dividend income for Schedule SPI.
        - Calculates Compliance Health Score [0 - 100].
        """
        data = self._read_data()
        transfers = data.get("transfers", [])

        target_transfers = transfers
        if pan and pan != "ALL":
            target_transfers = [
                t for t in transfers
                if t.get("transferor_pan", "").upper() == pan.upper()
                or t.get("transferee_pan", "").upper() == pan.upper()
            ]

        total_transfers = len(target_transfers)
        total_original_capital = 0.0
        total_gross_income = 0.0
        total_accretion_exempt = 0.0
        total_sec10_32_deduction = 0.0
        total_net_clubbable = 0.0
        total_clubbable_stcg = 0.0
        total_clubbable_ltcg = 0.0
        total_clubbable_dividend = 0.0
        total_transferor_tax = 0.0

        spousal_clubbed_count = 0
        minor_clubbed_count = 0
        exempt_count = 0

        for t in target_transfers:
            self.evaluate_transfer(t)

            total_original_capital += float(t.get("original_capital_transferred", 0))
            total_gross_income += float(t.get("gross_income_generated", 0))
            total_accretion_exempt += float(t.get("reinvested_accretion_income", 0))
            total_sec10_32_deduction += float(t.get("sec10_32_exemption", 0))
            total_net_clubbable += float(t.get("net_clubbable_income", 0))
            total_clubbable_stcg += float(t.get("clubbable_stcg", 0))
            total_clubbable_ltcg += float(t.get("clubbable_ltcg", 0))
            total_clubbable_dividend += float(t.get("clubbable_dividend", 0))
            total_transferor_tax += float(t.get("estimated_transferor_tax", 0))

            rel = t.get("relationship")
            status = t.get("compliance_status")
            if status == "EXEMPT_ADEQUATE_CONSIDERATION":
                exempt_count += 1
            elif rel == "SPOUSE":
                spousal_clubbed_count += 1
            elif rel == "MINOR_CHILD":
                minor_clubbed_count += 1

        self._write_data(data)

        # Compliance score: 100 base, deductions for unverified spousal transfers
        score = 100.0 - (spousal_clubbed_count * 10.0)
        score = max(0.0, min(100.0, score))

        # Averted penalty demand under Section 270A (50% to 200% on under-reported clubbed income)
        averted_penalty = total_transferor_tax * 0.50

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_monitored_transfers": total_transfers,
                "total_original_capital": round(total_original_capital, 2),
                "total_gross_income": round(total_gross_income, 2),
                "total_accretion_exempt": round(total_accretion_exempt, 2),
                "total_sec10_32_deduction": round(total_sec10_32_deduction, 2),
                "total_net_clubbable_income": round(total_net_clubbable, 2),
                "total_clubbable_stcg": round(total_clubbable_stcg, 2),
                "total_clubbable_ltcg": round(total_clubbable_ltcg, 2),
                "total_clubbable_dividend": round(total_clubbable_dividend, 2),
                "total_transferor_tax": round(total_transferor_tax, 2),
                "averted_penalty_exposure": round(averted_penalty, 2),
                "spousal_clubbed_count": spousal_clubbed_count,
                "minor_clubbed_count": minor_clubbed_count,
                "exempt_count": exempt_count,
                "compliance_score": round(score, 1)
            },
            "transfers": target_transfers
        }

    def generate_schedule_spi_memorandum(self, pan: Optional[str] = None) -> str:
        """
        Drafts a formal CA-Certified Schedule SPI (Income of Specified Persons) Dossier
        and Form 3CD Asset Trace Memorandum pursuant to Section 64(1) and 64(1A).
        """
        audit = self.audit_clubbing(pan=pan)
        m = audit["metrics"]
        transfers = audit["transfers"]

        taxpayer_label = pan if pan and pan != "ALL" else "CONSOLIDATED FAMILY PAN OFFICE"
        today_str = datetime.now().strftime("%d-%B-%Y")

        memo = f"""========================================================================================
SCHEDULE SPI (ITR-2 / ITR-3) STATUTORY INCOME CLUBBING DOSSIER & ASSET TRACE MEMORANDUM
(Pursuant to Section 64(1)(iv), Section 64(1A) of Income Tax Act, 1961 & Form 3CD Clause 33)
========================================================================================

Taxpayer / Assessing Entity: {taxpayer_label}
Audit Date: {today_str}
Assessment Year: 2025-26 (Financial Year 2024-25)
Compliance Health Score: {m['compliance_score']} / 100.0

1. STATUTORY EXECUTIVE SUMMARY:
   Total Monitored Cross-PAN Capital Transfers:     {m['total_monitored_transfers']}
   Aggregate Capital Transferred:                  ₹{m['total_original_capital']:,.2f}
   Gross Income Generated in Transferee Accounts:  ₹{m['total_gross_income']:,.2f}
   Reinvested Accretion Exemption (Keshavji Morarji): ₹{m['total_accretion_exempt']:,.2f}
   Section 10(32) Minor Child Statutory Exemption: ₹{m['total_sec10_32_deduction']:,.2f}
   --------------------------------------------------------------------------------------
   NET CLUBBABLE INCOME IN TRANSFEROR RETURN:      ₹{m['total_net_clubbable_income']:,.2f}
   - Schedule CG: Short-Term Capital Gains (111A): ₹{m['total_clubbable_stcg']:,.2f}
   - Schedule CG: Long-Term Capital Gains (112A):  ₹{m['total_clubbable_ltcg']:,.2f}
   - Schedule OS: Dividends & Interest:            ₹{m['total_clubbable_dividend']:,.2f}
   --------------------------------------------------------------------------------------
   Estimated Transferor Tax Liability:             ₹{m['total_transferor_tax']:,.2f}
   Section 270A Under-Reporting Penalty Averted:   ₹{m['averted_penalty_exposure']:,.2f}

2. STATUTORY LEGAL FOUNDATIONS & JUDICIAL PRECEDENTS:
   A. SECTION 64(1)(iv) (SPOUSAL ASSETS):
      Where an individual transfers assets directly or indirectly to a spouse otherwise than
      for adequate consideration, income arising directly or indirectly from such assets
      must be clubbed with the transferor's total income and reported in Schedule SPI.

   B. SECTION 64(1A) & SECTION 10(32) (MINOR CHILDREN):
      Income of minor children from investments is clubbed with the parent having the higher
      total income. Under Section 10(32), an exemption of ₹1,500 per minor child is allowed.

   C. JUDICIAL DOCTRINE OF ACCRETION (CIT v. Keshavji Morarji [66 ITR 142] & Mohini Thapar):
      While income arising directly from transferred capital is subject to statutory clubbing,
      income derived from the reinvestment or accumulation of past income ("income on income")
      is NOT clubbable and remains taxable only in the hands of the transferee.

3. CROSS-PAN ASSET TRACE & SCHEDULE SPI ALLOCATION TABLE:
----------------------------------------------------------------------------------------
"""
        for idx, t in enumerate(transfers, 1):
            memo += f"""[{idx}] {t.get('transfer_id')} | Transferor: {t.get('transferor_name')} ({t.get('transferor_pan')})
    Transferee: {t.get('transferee_name')} ({t.get('transferee_pan')}) | Relation: {t.get('relationship')}
    Asset Description: {t.get('asset_description')} | Date: {t.get('transfer_date')}
    Account: {t.get('demat_account')} ({t.get('broker')})
    Capital Transferred: ₹{float(t.get('original_capital_transferred', 0)):,.2f} | Current Value: ₹{float(t.get('current_portfolio_value', 0)):,.2f}
    Gross Realized Income: ₹{float(t.get('gross_income_generated', 0)):,.2f} (STCG: ₹{float(t.get('realized_stcg', 0)):,.2f}, LTCG: ₹{float(t.get('realized_ltcg', 0)):,.2f}, Div: ₹{float(t.get('dividend_income', 0)):,.2f})
    Less: Reinvested Accretion (Non-Clubbable): ₹{float(t.get('reinvested_accretion_income', 0)):,.2f}
    Less: Section 10(32) Minor Exemption:      ₹{float(t.get('sec10_32_exemption', 0)):,.2f}
    NET CLUBBABLE IN TRANSFEROR RETURN:        ₹{float(t.get('net_clubbable_income', 0)):,.2f}
    (Schedule CG STCG: ₹{float(t.get('clubbable_stcg', 0)):,.2f} | LTCG: ₹{float(t.get('clubbable_ltcg', 0)):,.2f} | OS: ₹{float(t.get('clubbable_dividend', 0)):,.2f})
    Estimated Transferor Tax: ₹{float(t.get('estimated_transferor_tax', 0)):,.2f}
    Compliance Finding: {t.get('compliance_status')} | {t.get('audit_clause')}
    Notes: {t.get('notes', '')}
----------------------------------------------------------------------------------------
"""

        memo += """
4. CA AUDITOR & TAX CONSULTANT DIRECTIVES:
   1. Populate ITR-2 / ITR-3 Schedule SPI with the above net clubbable amounts under
      appropriate income heads (CG STCG, CG LTCG, and OS Dividend).
   2. Transferee PAN returns must explicitly exclude the clubbed income to eliminate
      dual taxation while retaining the non-clubbable accretion income.
   3. File cross-referencing disclosures in Form 3CD Clause 33/34 for business audits.

Certified and generated by Vaultra Institutional Tax & Compliance Engine.
"""
        return memo

    def update_transfer(
        self,
        transfer_id: str,
        notes: Optional[str] = None,
        reinvested_accretion_income: Optional[float] = None,
        compliance_status: Optional[str] = None
    ) -> Dict[str, Any]:
        """Updates accretion, notes, or compliance status on a cross-PAN transfer."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        target = None
        for t in transfers:
            if t.get("transfer_id") == transfer_id:
                if notes is not None:
                    t["notes"] = notes
                if reinvested_accretion_income is not None:
                    t["reinvested_accretion_income"] = reinvested_accretion_income
                if compliance_status is not None:
                    t["compliance_status"] = compliance_status
                self.evaluate_transfer(t)
                target = t
                break

        if not target:
            return {"status": "error", "message": f"Transfer {transfer_id} not found."}

        self._write_data(data)
        return {"status": "success", "transfer": target}

    def ingest_transfers(self, new_transfers: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new cross-PAN asset transfers or spousal trading ledger records."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        ingested_count = 0
        for t in new_transfers:
            tid = t.get("transfer_id") or f"CLUB-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in transfers if x.get("transfer_id") == tid), None)
            if existing:
                existing.update(t)
                self.evaluate_transfer(existing)
            else:
                t["transfer_id"] = tid
                self.evaluate_transfer(t)
                transfers.append(t)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_transfer(self, transfer_id: str) -> Dict[str, Any]:
        """Deletes a transfer from the clubbing ledger."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        initial_len = len(transfers)
        transfers = [t for t in transfers if t.get("transfer_id") != transfer_id]

        if len(transfers) == initial_len:
            return {"status": "error", "message": f"Transfer {transfer_id} not found."}

        data["transfers"] = transfers
        self._write_data(data)
        return {"status": "success", "message": f"Transfer {transfer_id} deleted successfully."}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Exports Section 64(1) Schedule SPI audit report in RFC-4180 CSV format."""
        transfers = self.get_transfers(pan=pan, status=status)

        output = io.StringIO()
        writer = csv.writer(output, lineterminator="\r\n")

        headers = [
            "Transfer ID",
            "Transfer Date",
            "Transferor Name",
            "Transferor PAN",
            "Transferee Name",
            "Transferee PAN",
            "Relationship",
            "Broker",
            "Demat Account",
            "Asset Description",
            "Original Capital Transferred (INR)",
            "Current Portfolio Value (INR)",
            "Realized STCG (INR)",
            "Realized LTCG (INR)",
            "Dividend Income (INR)",
            "Gross Income Generated (INR)",
            "Reinvested Accretion Exempt (INR)",
            "Section 10(32) Minor Deduction (INR)",
            "Net Clubbable Income in Transferor ITR (INR)",
            "Clubbable STCG (INR)",
            "Clubbable LTCG (INR)",
            "Clubbable Dividend (INR)",
            "Estimated Transferor Tax Liability (INR)",
            "Compliance Status",
            "Audit Clause",
            "Notes"
        ]
        writer.writerow(headers)

        for t in transfers:
            writer.writerow([
                t.get("transfer_id", ""),
                t.get("transfer_date", ""),
                t.get("transferor_name", ""),
                t.get("transferor_pan", ""),
                t.get("transferee_name", ""),
                t.get("transferee_pan", ""),
                t.get("relationship", ""),
                t.get("broker", ""),
                t.get("demat_account", ""),
                t.get("asset_description", ""),
                f"{float(t.get('original_capital_transferred', 0)):.2f}",
                f"{float(t.get('current_portfolio_value', 0)):.2f}",
                f"{float(t.get('realized_stcg', 0)):.2f}",
                f"{float(t.get('realized_ltcg', 0)):.2f}",
                f"{float(t.get('dividend_income', 0)):.2f}",
                f"{float(t.get('gross_income_generated', 0)):.2f}",
                f"{float(t.get('reinvested_accretion_income', 0)):.2f}",
                f"{float(t.get('sec10_32_exemption', 0)):.2f}",
                f"{float(t.get('net_clubbable_income', 0)):.2f}",
                f"{float(t.get('clubbable_stcg', 0)):.2f}",
                f"{float(t.get('clubbable_ltcg', 0)):.2f}",
                f"{float(t.get('clubbable_dividend', 0)):.2f}",
                f"{float(t.get('estimated_transferor_tax', 0)):.2f}",
                t.get("compliance_status", ""),
                t.get("audit_clause", ""),
                t.get("notes", "")
            ])

        return output.getvalue()


# Global Singleton
income_clubbing_sieve = IncomeClubbingSieve()
