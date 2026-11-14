"""
SEBI Unclaimed Dividends, Inactive Folios & IEPF Recovery Concierge (Section 124(6) of Companies Act).
backend/orchestrator/iepf_recovery_concierge.py

Provides:
1. Ingestion and forensic monitoring of inactive equity folios, demat accounts, and historical
   unclaimed dividends across connected family PANs.
2. Section 124(5) & Section 124(6) Compliance & Forfeiture Risk Engine:
   - Tracks unclaimed dividends across financial years (1 to 7 years age).
   - Identifies shares approaching the critical 7-consecutive-year forfeiture deadline under Section 124(6),
     where companies are statutorily mandated to transfer both the shares and unpaid dividends to the
     Investor Education and Protection Fund (IEPF) Authority.
   - Segregates claims into:
     a) RTA Stage (Direct recovery from Registrar & Transfer Agent: Link Intime, KFintech, CAMS, Bigshare).
     b) IEPF Authority Stage (Requires official Form IEPF-5 electronic filing on MCA21 / IEPF portal).
3. Automated Form IEPF-5 Statutory Recovery Package Generator:
   - Pre-fills official IEPF-5 e-filing data (Claimant Details, Folio/Client ID, Target Demat, Dividends by FY).
   - Generates the Statutory Indemnity Bond draft (to be executed on non-judicial stamp paper).
   - Generates Advance Stamped Receipt and RTA transmission letter with statutory citations.
4. RFC-4180 CSV export for wealth managers, CAs, and legal heirs.
5. Persistent storage in backend/data/iepf_recovery_ledger.json.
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
    "iepf_recovery_ledger.json"
)

# Statutory Constants under Companies Act 2013
IEPF_FORFEITURE_YEARS = 7.0  # Mandatory transfer to IEPF after 7 consecutive years
RTA_URGENT_DAYS_THRESHOLD = 180  # Under 180 days to 7-year mark is critical


class IepfRecoveryConcierge:
    def __init__(self, data_path: str = DATA_FILE_PATH):
        self.data_path = data_path
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        """Initializes storage file with realistic default folios and unclaimed dividend claims if missing."""
        if not os.path.exists(self.data_path):
            os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "claims": [
                    {
                        "claim_id": "IEPF-CLM-2025-001",
                        "pan": "ABCDE1234F",
                        "claimant_name": "Manvendra Pratap Singh",
                        "company_name": "RELIANCE INDUSTRIES LIMITED",
                        "symbol": "RELIANCE",
                        "isin": "INE002A01018",
                        "folio_or_client_id": "10492819",
                        "holding_type": "PHYSICAL_FOLIO",
                        "rta_name": "KFin Technologies Limited",
                        "rta_contact": "einward.ris@kfintech.com",
                        "shares_count": 250,
                        "current_market_price": 2980.0,
                        "shares_market_value": 745000.0,
                        "unclaimed_dividends_total": 21250.0,
                        "unclaimed_years_count": 7.2,
                        "oldest_dividend_fy": "2017-18",
                        "newest_dividend_fy": "2024-25",
                        "status": "TRANSFERRED_TO_IEPF",
                        "days_to_forfeiture": 0,
                        "iepf5_srn": "SRN-V9812401",
                        "target_demat_account": "1208160012345678 (Zerodha Broking Ltd)",
                        "discrepancy_reason": "Physical share certificate held in deceased grandfather's name with obsolete bank IFSC code.",
                        "notes": "Form IEPF-5 submitted. Physical verification documents dispatched to Reliance Nodal Officer."
                    },
                    {
                        "claim_id": "IEPF-CLM-2025-002",
                        "pan": "ABCDE1234F",
                        "claimant_name": "Manvendra Pratap Singh",
                        "company_name": "TATA CONSULTANCY SERVICES LIMITED",
                        "symbol": "TCS",
                        "isin": "INE467B01029",
                        "folio_or_client_id": "IN300126-11209384",
                        "holding_type": "INACTIVE_DEMAT",
                        "rta_name": "Link Intime India Pvt Ltd",
                        "rta_contact": "iepf.shares@linkintime.co.in",
                        "shares_count": 100,
                        "current_market_price": 4120.0,
                        "shares_market_value": 412000.0,
                        "unclaimed_dividends_total": 14500.0,
                        "unclaimed_years_count": 6.7,
                        "oldest_dividend_fy": "2018-19",
                        "newest_dividend_fy": "2024-25",
                        "status": "ACTION_REQUIRED_RTA_STAGE",
                        "days_to_forfeiture": 95,
                        "iepf5_srn": None,
                        "target_demat_account": "1208160012345678 (Zerodha Broking Ltd)",
                        "discrepancy_reason": "Old ICICI Demat account linked to closed Citibank savings account; ECS dividend warrants bounced.",
                        "notes": "Direct claim to Link Intime possible within next 95 days before mandatory Section 124(6) IEPF transmission."
                    },
                    {
                        "claim_id": "IEPF-CLM-2025-003",
                        "pan": "FGHIJ5678K",
                        "claimant_name": "Nitu Singh",
                        "company_name": "HINDUSTAN UNILEVER LIMITED",
                        "symbol": "HINDUNILVR",
                        "isin": "INE030A01027",
                        "folio_or_client_id": "HUL0098231",
                        "holding_type": "PHYSICAL_FOLIO",
                        "rta_name": "KFin Technologies Limited",
                        "rta_contact": "einward.ris@kfintech.com",
                        "shares_count": 300,
                        "current_market_price": 2450.0,
                        "shares_market_value": 735000.0,
                        "unclaimed_dividends_total": 28800.0,
                        "unclaimed_years_count": 5.4,
                        "oldest_dividend_fy": "2019-20",
                        "newest_dividend_fy": "2024-25",
                        "status": "ACTION_REQUIRED_RTA_STAGE",
                        "days_to_forfeiture": 580,
                        "iepf5_srn": None,
                        "target_demat_account": "1208160098765432 (Upstox / RKSV)",
                        "discrepancy_reason": "Address change mismatch in master data; paper dividend warrants returned undelivered.",
                        "notes": "Direct RTA claim in progress. Form ISR-1, ISR-2 & Client Master List submitted to KFintech."
                    },
                    {
                        "claim_id": "IEPF-CLM-2025-004",
                        "pan": "FGHIJ5678K",
                        "claimant_name": "Nitu Singh",
                        "company_name": "INFOSYS LIMITED",
                        "symbol": "INFY",
                        "isin": "INE009A01021",
                        "folio_or_client_id": "1201090004928172",
                        "holding_type": "ACTIVE_DEMAT",
                        "rta_name": "KFin Technologies Limited",
                        "rta_contact": "einward.ris@kfintech.com",
                        "shares_count": 150,
                        "current_market_price": 1850.0,
                        "shares_market_value": 277500.0,
                        "unclaimed_dividends_total": 0.0,
                        "unclaimed_years_count": 0.0,
                        "oldest_dividend_fy": "2024-25",
                        "newest_dividend_fy": "2024-25",
                        "status": "SAFE_ACTIVE",
                        "days_to_forfeiture": 9999,
                        "iepf5_srn": None,
                        "target_demat_account": "1201090004928172",
                        "discrepancy_reason": "Regular electronic NACH dividend credit verified.",
                        "notes": "Zero unclaimed dividends. Account in full statutory compliance."
                    }
                ]
            }
            self._write_data(initial_data)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading IEPF recovery data: {e}")
            return {"version": "1.0", "claims": []}

    def _write_data(self, data: Dict[str, Any]) -> None:
        try:
            data["last_updated"] = datetime.now().isoformat()
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error writing IEPF recovery data: {e}")

    def get_claims(
        self,
        pan: Optional[str] = None,
        status: Optional[str] = None,
        holding_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieves filtered IEPF recovery claims."""
        data = self._read_data()
        claims = data.get("claims", [])

        if pan and pan != "ALL":
            claims = [c for c in claims if c.get("pan", "").upper() == pan.upper()]
        if status and status != "ALL":
            claims = [c for c in claims if c.get("status") == status]
        if holding_type and holding_type != "ALL":
            claims = [c for c in claims if c.get("holding_type") == holding_type]

        return claims

    def audit_iepf_recovery(self, pan: Optional[str] = None) -> Dict[str, Any]:
        """
        Executes automated audit over inactive folios and unclaimed dividends:
        1. Categorizes claims into RTA Stage vs IEPF Authority Stage.
        2. Computes total recoverable wealth (Market value of shares + unpaid dividends).
        3. Identifies critical claims under Section 124(6) with < 180 days to 7-year forfeiture.
        4. Calculates IEPF Recovery Health Score (0-100%).
        """
        data = self._read_data()
        claims = data.get("claims", [])

        target_claims = [
            c for c in claims
            if not pan or pan == "ALL" or c.get("pan", "").upper() == pan.upper()
        ]

        total_claims = len(target_claims)
        total_recoverable_value = 0.0
        total_shares_market_value = 0.0
        total_unclaimed_dividends = 0.0
        critical_forfeiture_count = 0
        rta_stage_count = 0
        iepf_stage_count = 0
        recovered_count = 0
        safe_active_count = 0

        for c in target_claims:
            shares_val = float(c.get("shares_market_value", 0))
            div_val = float(c.get("unclaimed_dividends_total", 0))
            total_shares_market_value += shares_val
            total_unclaimed_dividends += div_val

            status = c.get("status", "")
            years = float(c.get("unclaimed_years_count", 0))
            days_to_forfeit = c.get("days_to_forfeiture", 9999)

            if status != "SAFE_ACTIVE":
                total_recoverable_value += (shares_val + div_val)

            if status == "TRANSFERRED_TO_IEPF" or years >= IEPF_FORFEITURE_YEARS:
                iepf_stage_count += 1
                c["status"] = "TRANSFERRED_TO_IEPF"
                c["days_to_forfeiture"] = 0
            elif status == "ACTION_REQUIRED_RTA_STAGE" or (years >= 1.0 and years < IEPF_FORFEITURE_YEARS):
                rta_stage_count += 1
                if days_to_forfeit is not None and days_to_forfeit <= RTA_URGENT_DAYS_THRESHOLD:
                    critical_forfeiture_count += 1
            elif status == "RECOVERED":
                recovered_count += 1
            elif status == "SAFE_ACTIVE":
                safe_active_count += 1

        self._write_data(data)

        # Health Score: 100 base, -25 per critical forfeiture, -15 per IEPF transferred claim
        score = 100.0 - (critical_forfeiture_count * 25.0) - (iepf_stage_count * 15.0)
        score = max(0.0, min(100.0, score))

        return {
            "status": "success",
            "pan": pan,
            "metrics": {
                "total_claims": total_claims,
                "total_recoverable_value": round(total_recoverable_value, 2),
                "total_shares_market_value": round(total_shares_market_value, 2),
                "total_unclaimed_dividends": round(total_unclaimed_dividends, 2),
                "critical_forfeiture_count": critical_forfeiture_count,
                "rta_stage_count": rta_stage_count,
                "iepf_stage_count": iepf_stage_count,
                "recovered_count": recovered_count,
                "safe_active_count": safe_active_count,
                "recovery_health_score": round(score, 1)
            },
            "claims": target_claims
        }

    def generate_iepf5_docket(self, claim_id: str) -> str:
        """
        Drafts the statutory Form IEPF-5 recovery package including:
        1. Form IEPF-5 Web-filing summary
        2. Schedule of Shares & Unclaimed Dividends
        3. Statutory Indemnity Bond draft on non-judicial stamp paper
        4. Advance Stamped Receipt
        5. RTA Transmission Cover Letter (Link Intime / KFintech)
        """
        data = self._read_data()
        claims = data.get("claims", [])
        claim = next((c for c in claims if c.get("claim_id") == claim_id), None)

        if not claim:
            return f"Error: Claim ID {claim_id} not found."

        claimant = claim.get("claimant_name", "Claimant")
        pan = claim.get("pan", "")
        company = claim.get("company_name", "")
        symbol = claim.get("symbol", "")
        folio = claim.get("folio_or_client_id", "")
        shares = claim.get("shares_count", 0)
        market_val = float(claim.get("shares_market_value", 0))
        div_total = float(claim.get("unclaimed_dividends_total", 0))
        total_claim = market_val + div_total
        rta = claim.get("rta_name", "Registrar & Share Transfer Agent")
        rta_email = claim.get("rta_contact", "")
        target_demat = claim.get("target_demat_account", "Demat Account")
        oldest_fy = claim.get("oldest_dividend_fy", "2018-19")
        newest_fy = claim.get("newest_dividend_fy", "2024-25")
        srn = claim.get("iepf5_srn") or "PENDING_FILING"
        today_str = datetime.now().strftime("%d-%B-%Y")

        docket = f"""========================================================================================
FORM IEPF-5 STATUTORY RECOVERY DOCKET & INDEMNITY TRANSMISSION PACKAGE
Pursuant to Section 124(6) & Section 125(3) of Companies Act, 2013 and Rule 7(1) of
Investor Education and Protection Fund Authority (Accounting, Audit, Transfer and Refund) Rules, 2016
========================================================================================

Date of Compilation: {today_str}
Claim Reference: {claim_id}
MCA21 / IEPF SRN: {srn}

PART I: STATUTORY CLAIM SUMMARY & ENTITLEMENT
----------------------------------------------------------------------------------------
1. Name of the Claimant: {claimant}
2. Permanent Account Number (PAN): {pan}
3. Name of the Company: {company} (NSE/BSE: {symbol})
4. Folio No. / DP ID & Client ID: {folio}
5. Number of Equity Shares Claimed: {shares} Shares
6. Approximate Market Value of Shares: ₹{market_val:,.2f}
7. Accumulated Unclaimed Dividends: ₹{div_total:,.2f} (FY {oldest_fy} to FY {newest_fy})
8. TOTAL RECOVERABLE ASSET VALUE: ₹{total_claim:,.2f}
9. Designated Credit Demat Account: {target_demat}
10. Registrar & Transfer Agent (RTA): {rta} ({rta_email})

----------------------------------------------------------------------------------------
PART II: STATUTORY INDEMNITY BOND (SCHEDULE II, RULE 7(1))
(To be executed on Non-Judicial Stamp Paper of requisite value as per State Stamp Act)
----------------------------------------------------------------------------------------
To,
The Investor Education and Protection Fund Authority,
Ministry of Corporate Affairs, Ground Floor, Jeevan Vihar Building,
3, Parliament Street, New Delhi - 110001.

AND

The Board of Directors,
{company}

IN CONSIDERATION of the IEPF Authority and {company} having agreed to refund/credit
to me {shares} equity shares and accumulated dividend of ₹{div_total:,.2f} lying transferred
to the Investor Education and Protection Fund under Section 124(6) of the Companies Act, 2013:

I, {claimant}, residing at verified address on record, holding PAN {pan}, do hereby for myself,
my heirs, executors, administrators, and assigns, GUARANTEE AND AGREE to hold the IEPF Authority,
the Company {company}, their directors, officers, and agents HARMLESS AND INDEMNIFIED against
any and all claims, demands, suits, actions, losses, damages, and costs whatsoever that may arise
or be incurred by reason of the said shares and dividends being credited to my Demat Account {target_demat}.

Witness 1: ____________________________        Signature of Claimant: ____________________________
Name & Address:                                Name: {claimant}
                                               PAN: {pan}
Witness 2: ____________________________
Name & Address:

----------------------------------------------------------------------------------------
PART III: ADVANCE STAMPED RECEIPT (FORM IEPF-5)
----------------------------------------------------------------------------------------
Received from the Investor Education and Protection Fund Authority, New Delhi, through
electronic bank transfer (NEFT/RTGS), the sum of ₹{div_total:,.2f} (Rupees in words)
being the full and final refund of unpaid/unclaimed dividend on {shares} shares of {company}
transferred to the IEPF under Section 124(5) of the Companies Act, 2013.

Dated: {today_str}

                                               [Affix ₹1 Revenue Stamp]
                                               Signature: ____________________________
                                               Name: {claimant}

----------------------------------------------------------------------------------------
PART IV: COVERING LETTER TO THE NODAL OFFICER / RTA ({rta})
----------------------------------------------------------------------------------------
To,
The Nodal Officer (IEPF) / Investor Relations Department,
{company},
Care of: {rta}, {rta_email}

Subject: Submission of Verification Documents for Refund of Shares & Unclaimed Dividends
Ref: MCA21 IEPF-5 SRN: {srn} | Folio/Client ID: {folio}

Dear Sir/Madam,

I have electronically filed Form IEPF-5 on the MCA21 portal on {today_str} under SRN {srn}
claiming {shares} equity shares and accumulated dividends of ₹{div_total:,.2f} transferred to the
IEPF Authority under Section 124(6) of the Companies Act, 2013.

In compliance with Rule 7(3) of the IEPF Rules, 2016, I am enclosing the original verification docket:
1. Printout of duly filled and signed Form IEPF-5 with MCA acknowledgment challan.
2. Original Indemnity Bond duly executed on Non-Judicial Stamp Paper and witnessed.
3. Original Advance Stamped Receipt with revenue stamp.
4. Client Master List (CML) of Target Demat Account {target_demat} stamped by DP.
5. Self-attested copy of Aadhaar Card and PAN Card.
6. Original cancelled cheque bearing printed name and IFSC code.

You are requested to verify the enclosed documents and transmit the E-Verification Report to the
IEPF Authority within 15 days as prescribed under Rule 7(3) to facilitate prompt share release.

Yours faithfully,

(Claimant)
Name: {claimant}
PAN: {pan}
Mobile & Email: Connected on MultiTrader
"""
        return docket

    def update_claim(
        self,
        claim_id: str,
        status: Optional[str] = None,
        iepf5_srn: Optional[str] = None,
        target_demat_account: Optional[str] = None,
        notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """Updates recovery claim status, MCA SRN, or target Demat details."""
        data = self._read_data()
        claims = data.get("claims", [])

        target = None
        for c in claims:
            if c.get("claim_id") == claim_id:
                if status is not None:
                    c["status"] = status
                if iepf5_srn is not None:
                    c["iepf5_srn"] = iepf5_srn
                if target_demat_account is not None:
                    c["target_demat_account"] = target_demat_account
                if notes is not None:
                    c["notes"] = notes
                target = c
                break

        if not target:
            return {"status": "error", "message": f"Claim {claim_id} not found."}

        self._write_data(data)
        return {"status": "success", "claim": target}

    def ingest_claims(self, new_claims: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Ingests new folios or unclaimed dividend records."""
        data = self._read_data()
        claims = data.get("claims", [])

        ingested_count = 0
        for c in new_claims:
            cid = c.get("claim_id") or f"IEPF-CLM-{datetime.now().strftime('%Y%m%d%H%M%S')}-{ingested_count+1}"
            existing = next((x for x in claims if x.get("claim_id") == cid), None)
            if existing:
                existing.update(c)
            else:
                c["claim_id"] = cid
                c.setdefault("status", "ACTION_REQUIRED_RTA_STAGE")
                c.setdefault("holding_type", "PHYSICAL_FOLIO")
                c.setdefault("unclaimed_years_count", 3.0)
                c.setdefault("days_to_forfeiture", 730)
                c.setdefault("rta_name", "KFin Technologies Limited")
                claims.append(c)
            ingested_count += 1

        self._write_data(data)
        return {"status": "success", "ingested_count": ingested_count}

    def delete_claim(self, claim_id: str) -> Dict[str, Any]:
        """Deletes a claim record."""
        data = self._read_data()
        claims = data.get("claims", [])
        init_len = len(claims)
        claims = [c for c in claims if c.get("claim_id") != claim_id]

        if len(claims) == init_len:
            return {"status": "error", "message": f"Claim {claim_id} not found."}

        data["claims"] = claims
        self._write_data(data)
        return {"status": "success", "deleted_claim_id": claim_id}

    def export_audit_csv(self, pan: Optional[str] = None, status: Optional[str] = None) -> str:
        """Generates RFC-4180 CSV export of IEPF recovery pipeline."""
        claims = self.get_claims(pan=pan, status=status)
        output = io.StringIO()
        fieldnames = [
            "Claim ID",
            "PAN",
            "Claimant Name",
            "Company Name",
            "Symbol",
            "ISIN",
            "Folio / Client ID",
            "Holding Type",
            "RTA Name",
            "RTA Contact",
            "Shares Count",
            "Market Value (INR)",
            "Unclaimed Dividends (INR)",
            "Total Claim Value (INR)",
            "Unclaimed Age (Years)",
            "Status",
            "Days to 7Yr Forfeiture",
            "IEPF-5 SRN",
            "Target Demat Account",
            "Discrepancy Reason",
            "Notes"
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()

        for c in claims:
            s_val = float(c.get("shares_market_value", 0))
            d_val = float(c.get("unclaimed_dividends_total", 0))
            writer.writerow({
                "Claim ID": c.get("claim_id", ""),
                "PAN": c.get("pan", ""),
                "Claimant Name": c.get("claimant_name", ""),
                "Company Name": c.get("company_name", ""),
                "Symbol": c.get("symbol", ""),
                "ISIN": c.get("isin", ""),
                "Folio / Client ID": c.get("folio_or_client_id", ""),
                "Holding Type": c.get("holding_type", ""),
                "RTA Name": c.get("rta_name", ""),
                "RTA Contact": c.get("rta_contact", ""),
                "Shares Count": c.get("shares_count", 0),
                "Market Value (INR)": f"{s_val:.2f}",
                "Unclaimed Dividends (INR)": f"{d_val:.2f}",
                "Total Claim Value (INR)": f"{(s_val + d_val):.2f}",
                "Unclaimed Age (Years)": c.get("unclaimed_years_count", 0),
                "Status": c.get("status", ""),
                "Days to 7Yr Forfeiture": c.get("days_to_forfeiture", 0),
                "IEPF-5 SRN": c.get("iepf5_srn") or "N/A",
                "Target Demat Account": c.get("target_demat_account", ""),
                "Discrepancy Reason": c.get("discrepancy_reason", ""),
                "Notes": c.get("notes", "")
            })

        return output.getvalue()


# Global singleton
iepf_recovery_concierge = IepfRecoveryConcierge()
