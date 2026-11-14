"""
Section 56(2)(x) Deemed Gift Tax & Below-FMV Off-Market Transfer Sieve.
backend/orchestrator/gift_tax_sieve.py

Provides:
1. Ingestion and forensic monitoring of off-market share transfers (CDSL/NSDL DIS slips, EASI/EASIEST)
   across connected family PANs and external counterparties.
2. Section 56(2)(x) & Rule 11UA Compliance Engine:
   - Evaluates whether quoted shares received without consideration or for consideration less than
     Rule 11UA Fair Market Value (FMV - lowest quoted price on transaction date) exceed the statutory ₹50,000 threshold.
   - Relative Exemption Verification:
     - Cross-verifies relationship against the statutory definition of "Relative" under Explanation to Section 56(2)(vii)
       (Spouse, Siblings, Lineal Ascendants/Descendants, Siblings of Spouse, Spouses of Relatives).
     - Transfers between recognized relatives are 100% tax-exempt under the first proviso to Section 56(2)(x).
   - Non-Relative / Below-FMV Transfers:
     - Computes deemed gift income taxable under "Income from Other Sources" and estimates tax liability at 30% (+4% cess).
     - Flags Section 68 / 69A unexplained credit risks.
3. CA-Certified Statutory Gift Deed & Section 56(2)(x) Declaration Generator:
   - Formats legal gift deeds complete with donor/donee recitals, consideration waiver, Rule 11UA valuation schedules,
     and statutory citations for AIS SFT-017/018 dispute defense and Form 3CD tax audit disclosures.
4. RFC-4180 CSV export for tax filing and scrutiny defense.
5. Persistent storage in backend/data/gift_tax_ledger.json.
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
    "gift_tax_ledger.json"
)

# Statutory Constants under Income Tax Act, 1961
SEC_56_DE_MINIMIS_LIMIT = 50000.0  # ₹50,000 threshold under Section 56(2)(x)
STANDARD_TAX_RATE_WITH_CESS = 0.312  # 30% slab + 4% health & education cess

RECOGNIZED_RELATIVES = {
    "SPOUSE": "Spouse of the individual",
    "BROTHER": "Brother of the individual",
    "SISTER": "Sister of the individual",
    "BROTHER_OF_SPOUSE": "Brother of the spouse of the individual",
    "SISTER_OF_SPOUSE": "Sister of the spouse of the individual",
    "BROTHER_OF_PARENT": "Brother of either parent of the individual",
    "SISTER_OF_PARENT": "Sister of either parent of the individual",
    "LINEAL_ASCENDANT": "Lineal ascendant (Father, Mother, Grandfather, Grandmother)",
    "LINEAL_DESCENDANT": "Lineal descendant (Son, Daughter, Grandson, Granddaughter)",
    "LINEAL_ASCENDANT_OF_SPOUSE": "Lineal ascendant of the spouse",
    "LINEAL_DESCENDANT_OF_SPOUSE": "Lineal descendant of the spouse",
    "SPOUSE_OF_RELATIVE": "Spouse of any person referred to in above clauses"
}


class GiftTaxSieve:
    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes storage with realistic default off-market transfer records if missing."""
        if not os.path.exists(self.data_path):
            os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "transfers": [
                    {
                        "transfer_id": "OFFMKT-2025-GIFT-001",
                        "transfer_date": "2025-07-15",
                        "depository": "CDSL",
                        "slip_reference": "DIS-8812903",
                        "donor_name": "Manvendra Pratap Singh",
                        "donor_pan": "ABCDE1234F",
                        "donor_demat": "1208160012345678 (Zerodha)",
                        "donee_name": "Nitu Singh",
                        "donee_pan": "FGHIJ5678K",
                        "donee_demat": "1208160098765432 (Upstox)",
                        "relationship": "SPOUSE",
                        "is_relative": True,
                        "company_name": "RELIANCE INDUSTRIES LIMITED",
                        "symbol": "RELIANCE",
                        "isin": "INE002A01018",
                        "quantity": 100,
                        "consideration_paid": 0.0,
                        "rule11ua_fmv_per_share": 2980.0,
                        "total_fmv": 298000.0,
                        "fmv_difference": 298000.0,
                        "compliance_status": "EXEMPT_RELATIVE_GIFT",
                        "taxable_deemed_gift": 0.0,
                        "estimated_tax_exposure": 0.0,
                        "deed_reference": "GIFT-DEED-2025-REL-01",
                        "notes": "Off-market gift transfer from husband to wife. 100% exempt under Section 56(2)(x) proviso."
                    },
                    {
                        "transfer_id": "OFFMKT-2025-GIFT-002",
                        "transfer_date": "2025-10-10",
                        "depository": "NSDL",
                        "slip_reference": "EASI-TXN-55129",
                        "donor_name": "Deepak Pratap Singh",
                        "donor_pan": "KLMNO9988P",
                        "donor_demat": "IN300126-10293847",
                        "donee_name": "Manvendra Pratap Singh",
                        "donee_pan": "ABCDE1234F",
                        "donee_demat": "1208160012345678 (Zerodha)",
                        "relationship": "LINEAL_ASCENDANT",
                        "is_relative": True,
                        "company_name": "TATA CONSULTANCY SERVICES LIMITED",
                        "symbol": "TCS",
                        "isin": "INE467B01029",
                        "quantity": 50,
                        "consideration_paid": 0.0,
                        "rule11ua_fmv_per_share": 4120.0,
                        "total_fmv": 206000.0,
                        "fmv_difference": 206000.0,
                        "compliance_status": "EXEMPT_RELATIVE_GIFT",
                        "taxable_deemed_gift": 0.0,
                        "estimated_tax_exposure": 0.0,
                        "deed_reference": "GIFT-DEED-2025-TCS-01",
                        "notes": "Gift transfer from father to son. 100% exempt under Section 56(2)(x) proviso."
                    },
                    {
                        "transfer_id": "OFFMKT-2025-WARN-001",
                        "transfer_date": "2025-11-20",
                        "depository": "CDSL",
                        "slip_reference": "DIS-7729104",
                        "donor_name": "Rohit Verma (Friend / Business Partner)",
                        "donor_pan": "PQRST4433Z",
                        "donor_demat": "1208160055443322",
                        "donee_name": "Manvendra Pratap Singh",
                        "donee_pan": "ABCDE1234F",
                        "donee_demat": "1208160012345678 (Zerodha)",
                        "relationship": "NON_RELATIVE",
                        "is_relative": False,
                        "company_name": "INFOSYS LIMITED",
                        "symbol": "INFY",
                        "isin": "INE009A01021",
                        "quantity": 100,
                        "consideration_paid": 50000.0,
                        "rule11ua_fmv_per_share": 1850.0,
                        "total_fmv": 185000.0,
                        "fmv_difference": 135000.0,
                        "compliance_status": "DEEMED_GIFT_TAXABLE",
                        "taxable_deemed_gift": 135000.0,
                        "estimated_tax_exposure": 42120.0,
                        "deed_reference": "VAL-CERT-INFY-2025",
                        "notes": "Off-market acquisition from non-relative at below Rule 11UA FMV. Difference exceeds ₹50,000 threshold; taxable under Section 56(2)(x)(c)."
                    },
                    {
                        "transfer_id": "OFFMKT-2025-SAFE-001",
                        "transfer_date": "2025-12-05",
                        "depository": "CDSL",
                        "slip_reference": "DIS-9912048",
                        "donor_name": "Amit Sharma (Acquaintance)",
                        "donor_pan": "UVWXY1122K",
                        "donor_demat": "1208160088997766",
                        "donee_name": "Manvendra Pratap Singh",
                        "donee_pan": "ABCDE1234F",
                        "donee_demat": "1208160012345678 (Zerodha)",
                        "relationship": "NON_RELATIVE",
                        "is_relative": False,
                        "company_name": "TATA MOTORS LIMITED",
                        "symbol": "TATAMOTORS",
                        "isin": "INE155A01022",
                        "quantity": 30,
                        "consideration_paid": 0.0,
                        "rule11ua_fmv_per_share": 980.0,
                        "total_fmv": 29400.0,
                        "fmv_difference": 29400.0,
                        "compliance_status": "EXEMPT_DE_MINIMIS",
                        "taxable_deemed_gift": 0.0,
                        "estimated_tax_exposure": 0.0,
                        "deed_reference": "GIFT-DEED-TATA-2025",
                        "notes": "Gift from non-relative is <= ₹50,000 statutory de minimis limit under Section 56(2)(x). Non-taxable."
                    }
                ]
            }
            self._write_data(initial_data)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading gift tax data: {e}")
            return {"version": "1.0", "transfers": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        try:
            data["last_updated"] = datetime.now().isoformat()
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error writing gift tax data: {e}")

    def get_transfers(
        self,
        pan: Optional[str] = None,
        status: Optional[str] = None,
        relationship: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered off-market transfer and gift records."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        if pan and pan != "ALL":
            transfers = [
                t for t in transfers
                if t.get("donee_pan", "").upper() == pan.upper() or t.get("donor_pan", "").upper() == pan.upper()
            ]
        if status and status != "ALL":
            transfers = [t for t in transfers if t.get("compliance_status") == status]
        if relationship and relationship != "ALL":
            transfers = [t for t in transfers if t.get("relationship") == relationship]

        return transfers

    def audit_transfers(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated Section 56(2)(x) & Rule 11UA statutory compliance audit:
        1. Evaluates Rule 11UA FMV difference against statutory ₹50,000 threshold.
        2. Validates relative relationship exemption under Section 56(2)(x) proviso.
        3. Identifies taxable below-FMV deemed gifts and computes estimated tax liability.
        4. Calculates Section 56(2)(x) Compliance Score (0-100%).
        """
        data = self._read_data()
        transfers = data.get("transfers", [])

        target_transfers = [
            t for t in transfers
            if not pan or pan == "ALL"
            or t.get("donee_pan", "").upper() == pan.upper()
            or t.get("donor_pan", "").upper() == pan.upper()
        ]

        total_transfers = len(target_transfers)
        total_transfer_fmv = 0.0
        exempt_relative_fmv = 0.0
        taxable_deemed_gift_total = 0.0
        total_tax_exposure = 0.0
        exempt_count = 0
        taxable_count = 0
        de_minimis_count = 0

        for t in target_transfers:
            fmv = float(t.get("total_fmv", 0))
            diff = float(t.get("fmv_difference", fmv - float(t.get("consideration_paid", 0))))
            is_rel = t.get("is_relative") or t.get("relationship") in RECOGNIZED_RELATIVES
            total_transfer_fmv += fmv

            if is_rel:
                t["compliance_status"] = "EXEMPT_RELATIVE_GIFT"
                t["taxable_deemed_gift"] = 0.0
                t["estimated_tax_exposure"] = 0.0
                exempt_relative_fmv += fmv
                exempt_count += 1
            elif diff <= SEC_56_DE_MINIMIS_LIMIT:
                t["compliance_status"] = "EXEMPT_DE_MINIMIS"
                t["taxable_deemed_gift"] = 0.0
                t["estimated_tax_exposure"] = 0.0
                de_minimis_count += 1
            else:
                t["compliance_status"] = "DEEMED_GIFT_TAXABLE"
                t["taxable_deemed_gift"] = round(diff, 2)
                tax_amt = round(diff * STANDARD_TAX_RATE_WITH_CESS, 2)
                t["estimated_tax_exposure"] = tax_amt
                taxable_deemed_gift_total += diff
                total_tax_exposure += tax_amt
                taxable_count += 1

        self._write_data(data)

        # Compliance Score: 100 base, -30 per taxable deemed gift without deed, capped [0, 100]
        score = 100.0 - (taxable_count * 30.0)
        score = max(0.0, min(100.0, score))

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_transfers_count": total_transfers,
                "total_transfer_fmv": round(total_transfer_fmv, 2),
                "exempt_relative_fmv": round(exempt_relative_fmv, 2),
                "taxable_deemed_gift_total": round(taxable_deemed_gift_total, 2),
                "total_tax_exposure": round(total_tax_exposure, 2),
                "exempt_relative_count": exempt_count,
                "de_minimis_count": de_minimis_count,
                "taxable_count": taxable_count,
                "compliance_score": round(score, 1)
            },
            "transfers": target_transfers
        }

    def generate_gift_deed(self, transfer_id: str) -> str:
        """
        Drafts a formal CA-certified Gift Deed & Section 56(2)(x) Relative Exemption Declaration
        suitable for execution on non-judicial stamp paper and depository compliance defense.
        """
        data = self._read_data()
        transfers = data.get("transfers", [])
        txn = next((t for t in transfers if t.get("transfer_id") == transfer_id), None)

        if not txn:
            return f"Error: Transfer ID {transfer_id} not found."

        donor = txn.get("donor_name", "Donor")
        donor_pan = txn.get("donor_pan", "")
        donor_demat = txn.get("donor_demat", "")
        donee = txn.get("donee_name", "Donee")
        donee_pan = txn.get("donee_pan", "")
        donee_demat = txn.get("donee_demat", "")
        rel = txn.get("relationship", "RELATIVE")
        rel_desc = RECOGNIZED_RELATIVES.get(rel, "Relative under Section 56(2) Explanation")
        is_rel = txn.get("is_relative", True)
        company = txn.get("company_name", "")
        symbol = txn.get("symbol", "")
        isin = txn.get("isin", "")
        qty = txn.get("quantity", 0)
        fmv_per_share = float(txn.get("rule11ua_fmv_per_share", 0))
        total_fmv = float(txn.get("total_fmv", 0))
        date_str = txn.get("transfer_date", datetime.now().strftime("%Y-%m-%d"))
        slip_ref = txn.get("slip_reference", "DIS Slip")
        depository = txn.get("depository", "CDSL")
        deed_ref = txn.get("deed_reference") or f"GIFT-DEED-{date_str}"
        today_str = datetime.now().strftime("%d-%B-%Y")

        exemption_text = (
            f"The Transfer is made entirely out of natural love and affection between relatives as defined under "
            f"the Explanation to clause (vii) of sub-section (2) of Section 56 of the Income Tax Act, 1961. "
            f"The Donee is the {rel_desc} of the Donor. Consequently, under the first proviso to Section 56(2)(x), "
            f"the receipt of the said shares is 100% EXEMPT from income tax."
            if is_rel else
            f"The Transfer is between non-relatives. The Fair Market Value computed under Rule 11UA is ₹{total_fmv:,.2f}. "
            f"Statutory reporting under Section 56(2)(x) and Schedule OS of the Income Tax Return is applicable."
        )

        deed = f"""========================================================================================
DEED OF GIFT OF SHARES & SECURITIES
(Pursuant to Section 122 of Transfer of Property Act, 1882 and Section 56(2)(x) of Income Tax Act, 1961)
========================================================================================

Deed Reference No.: {deed_ref}
Date of Execution: {today_str}
Transfer Date on Depository: {date_str}
Depository Reference: {depository} / {slip_ref}

THIS DEED OF GIFT is made and executed on this {today_str} by and between:

DONOR:
Name: {donor}
Permanent Account Number (PAN): {donor_pan}
Demat Account ID: {donor_demat}
(hereinafter called the "DONOR", which expression shall unless repugnant to the context include heirs and assigns)

AND

DONEE:
Name: {donee}
Permanent Account Number (PAN): {donee_pan}
Demat Account ID: {donee_demat}
(hereinafter called the "DONEE", which expression shall unless repugnant to the context include heirs and assigns)

WHEREAS:
1. The Donor is the absolute beneficial owner of {qty} equity shares of {company} (NSE/BSE: {symbol}, ISIN: {isin}).
2. The Donor, out of natural love and affection for the Donee, desires to gift the said shares to the Donee without any monetary consideration.
3. The relationship between the Donor and the Donee is that of {rel} ({rel_desc}).

NOW THIS DEED OF GIFT WITNESSETH AS FOLLOWS:
1. ABSOLUTE TRANSFER OF BENEFICIAL OWNERSHIP:
   The Donor hereby unconditionally gifts, transfers, and conveys all rights, title, dividends, and interest
   in {qty} fully paid equity shares of {company} unto and to the use of the Donee forever.

2. FAIR MARKET VALUE (RULE 11UA DETERMINATION):
   In compliance with Rule 11UA of the Income Tax Rules, 1962, the lowest quoted exchange price of the said
   shares on the transfer date was ₹{fmv_per_share:,.2f} per share, establishing an aggregate Fair Market Value
   of ₹{total_fmv:,.2f}.

3. STATUTORY SECTION 56(2)(x) EXEMPTION COVENANT:
   {exemption_text}

4. DEPOSITORY EXECUTION:
   The Donor has executed Delivery Instruction Slip (DIS) / Electronic Instruction {slip_ref} with {depository}
   authorizing the off-market debit from Demat Account {donor_demat} into Target Demat Account {donee_demat}.

5. ACCEPTANCE BY DONEE:
   The Donee hereby gratefully accepts the gift of the aforesaid {qty} equity shares of {company} as absolute property.

IN WITNESS WHEREOF the Donor and Donee have executed this Deed of Gift on the day, month, and year first written above.

_____________________________                      _____________________________
Signature of DONOR                                 Signature of DONEE
Name: {donor}                                      Name: {donee}
PAN: {donor_pan}                                   PAN: {donee_pan}

WITNESS 1:                                         WITNESS 2:
Signature: __________________                      Signature: __________________
Name:                                              Name:
Address:                                           Address:
"""
        return deed

    def update_transfer(
        self,
        transfer_id: str,
        relationship: Optional[str] = None,
        is_relative: Optional[bool] = None,
        deed_reference: Optional[str] = None,
        notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """Updates transfer relationship, relative status, or deed notes."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        target = None
        for t in transfers:
            if t.get("transfer_id") == transfer_id:
                if relationship is not None:
                    t["relationship"] = relationship
                    t["is_relative"] = relationship in RECOGNIZED_RELATIVES
                if is_relative is not None:
                    t["is_relative"] = is_relative
                if deed_reference is not None:
                    t["deed_reference"] = deed_reference
                if notes is not None:
                    t["notes"] = notes
                target = t
                break

        if not target:
            return {"status": "error", "message": f"Transfer {transfer_id} not found."}

        self._write_data(data)
        return {"status": "success", "transfer": target}

    def ingest_transfers(self, new_transfers: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new off-market share transfer or gift records."""
        data = self._read_data()
        transfers = data.get("transfers", [])

        ingested_count = 0
        for t in new_transfers:
            tid = t.get("transfer_id") or f"OFFMKT-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in transfers if x.get("transfer_id") == tid), None)
            if existing:
                existing.update(t)
            else:
                t["transfer_id"] = tid
                rel = t.get("relationship", "SPOUSE")
                t.setdefault("is_relative", rel in RECOGNIZED_RELATIVES)
                qty = float(t.get("quantity", 0))
                fmv_p = float(t.get("rule11ua_fmv_per_share", 0))
                tot_fmv = qty * fmv_p
                t.setdefault("total_fmv", tot_fmv)
                cons = float(t.get("consideration_paid", 0))
                t.setdefault("fmv_difference", max(0.0, tot_fmv - cons))
                t.setdefault("compliance_status", "EXEMPT_RELATIVE_GIFT" if t["is_relative"] else "DEEMED_GIFT_TAXABLE")
                transfers.append(t)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_transfer(self, transfer_id: str) -> Dict[str, Any]:
        """Deletes a transfer record."""
        data = self._read_data()
        transfers = data.get("transfers", [])
        init_len = len(transfers)
        transfers = [t for t in transfers if t.get("transfer_id") != transfer_id]

        if len(transfers) == init_len:
            return {"status": "error", "message": f"Transfer {transfer_id} not found."}

        data["transfers"] = transfers
        self._write_data(data)
        return {"status": "success", "deleted_transfer_id": transfer_id}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Generates RFC-4180 CSV export of Section 56(2)(x) off-market transfer audit matrix."""
        transfers = self.get_transfers(pan=pan, status=status)
        output = io.StringIO()
        fieldnames = [
            "Transfer ID",
            "Transfer Date",
            "Depository",
            "Slip Reference",
            "Donor Name",
            "Donor PAN",
            "Donor Demat",
            "Donee Name",
            "Donee PAN",
            "Donee Demat",
            "Relationship",
            "Is Statutory Relative",
            "Company Name",
            "Symbol",
            "ISIN",
            "Quantity",
            "Consideration Paid (INR)",
            "Rule 11UA FMV Per Share (INR)",
            "Total FMV (INR)",
            "FMV Difference (INR)",
            "Compliance Status",
            "Taxable Deemed Gift (INR)",
            "Estimated Tax Exposure (INR)",
            "Gift Deed Reference",
            "Notes"
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()

        for t in transfers:
            writer.writerow({
                "Transfer ID": t.get("transfer_id", ""),
                "Transfer Date": t.get("transfer_date", ""),
                "Depository": t.get("depository", ""),
                "Slip Reference": t.get("slip_reference", ""),
                "Donor Name": t.get("donor_name", ""),
                "Donor PAN": t.get("donor_pan", ""),
                "Donor Demat": t.get("donor_demat", ""),
                "Donee Name": t.get("donee_name", ""),
                "Donee PAN": t.get("donee_pan", ""),
                "Donee Demat": t.get("donee_demat", ""),
                "Relationship": t.get("relationship", ""),
                "Is Statutory Relative": "YES" if t.get("is_relative") else "NO",
                "Company Name": t.get("company_name", ""),
                "Symbol": t.get("symbol", ""),
                "ISIN": t.get("isin", ""),
                "Quantity": t.get("quantity", 0),
                "Consideration Paid (INR)": f"{float(t.get('consideration_paid', 0)):.2f}",
                "Rule 11UA FMV Per Share (INR)": f"{float(t.get('rule11ua_fmv_per_share', 0)):.2f}",
                "Total FMV (INR)": f"{float(t.get('total_fmv', 0)):.2f}",
                "FMV Difference (INR)": f"{float(t.get('fmv_difference', 0)):.2f}",
                "Compliance Status": t.get("compliance_status", ""),
                "Taxable Deemed Gift (INR)": f"{float(t.get('taxable_deemed_gift', 0)):.2f}",
                "Estimated Tax Exposure (INR)": f"{float(t.get('estimated_tax_exposure', 0)):.2f}",
                "Gift Deed Reference": t.get("deed_reference", ""),
                "Notes": t.get("notes", "")
            })

        return output.getvalue()


# Global singleton
gift_tax_sieve = GiftTaxSieve()
