"""
Section 194R & Section 28(iv) Broker Perk / Incentive Valuation & Form 26Q Sieve
================================================================================
Statutory compliance, Fair Market Valuation (FMV), and Section 271C penalty audit
engine under the Indian Income-tax Act, 1961.

Statutory Framework & CBDT Guidelines:
1. Section 194R (Finance Act, 2022):
   - Mandatory 10% TDS on any benefit or perquisite, whether convertible into money or not,
     arising from business or the exercise of a profession.
   - Statutory exemption threshold: Aggregate value of benefits <= Rs. 20,000 per financial year.
   - Requirement to ensure tax has been paid prior to releasing benefit in kind (advance tax challan).
2. Section 28(iv) (amended by Finance Act, 2023):
   - Value of any benefit or perquisite, whether convertible into money or not, or in cash or in kind,
     taxable as business income under PGBP (Profits and Gains of Business or Profession).
3. CBDT Circular No. 12/2022 & Circular No. 18/2022:
   - Question 2: Pure sales discounts, cash discounts, and commercial trade rebates are EXCLUDED from 194R.
   - Sponsored foreign summits, holiday trips, gold bullion, electronic gadgets, luxury watches,
     and hardware are TAXABLE PERQUISITES.
   - Free API credits / test sandboxes below Rs. 20,000 are EXEMPT under the statutory threshold.
4. Valuation Rules:
   - Invoiced acquisition cost (if purchased by broker/provider).
   - Fair Market Value (FMV) under Rule 11U / 11UA (e.g. gold bullion, securities).
5. Penalties & Defaults:
   - Section 271C: 100% mandatory penalty on failure to deduct tax under Section 194R.
   - Section 201(1A): Penal interest for failure to deduct/pay (1.0% / 1.5% per month).
   - Form 26AS / AIS reconciliation: Cross-verification of Section 194R TDS credits.
"""

import json
import logging
import os
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

LEDGER_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "data",
    "broker_perks_194r_ledger.json",
)


@dataclass
class DeductorBroker:
    broker_id: str
    broker_name: str
    broker_pan: str
    broker_tan: str
    registered_address: str
    relationship_type: str


@dataclass
class BrokerPerk:
    perk_id: str
    broker_id: str
    broker_name: str
    broker_pan: str
    receipt_date: str
    category: str
    perk_nature: str
    description: str
    valuation_method: str
    gross_fair_market_value: float
    cash_component: float
    kind_component: float
    cbdt_circular_12_classification: str
    threshold_breached: bool
    tds_rate_pct: float
    tds_deductible_inr: float
    tds_actually_deducted_inr: float
    tds_deposited_challan_no: str
    form_26as_reconciled: bool
    section_28_iv_taxable_amount: float
    penal_tds_exposure_271c: float
    penal_interest_201_1a: float
    risk_level: str
    audit_notes: str


@dataclass
class PerkAuditSummary:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    total_brokers_count: int
    total_perks_count: int
    total_gross_perk_value_inr: float
    total_section_28_iv_taxable_inr: float
    total_excluded_rebates_inr: float
    total_194r_tds_deductible_inr: float
    total_194r_tds_deducted_inr: float
    total_194r_tds_shortfall_inr: float
    total_section_271c_penalty_exposure_inr: float
    total_section_201_1a_interest_inr: float
    form_26as_mismatch_count: int
    overall_compliance_grade: str


class BrokerPerks194RSieve:
    def __init__(self, ledger_path: str = LEDGER_PATH):
        self.ledger_path = ledger_path
        self._ensure_ledger_file()

    def _ensure_ledger_file(self):
        if not os.path.exists(self.ledger_path):
            os.makedirs(os.path.dirname(self.ledger_path), exist_ok=True)
            default_payload = {
                "assessment_year": "2025-26",
                "financial_year": "2024-25",
                "assessee_name": "MultiTrader Algorithmic Technologies Pvt Ltd",
                "assessee_pan": "AABCM9283K",
                "audit_status": "AUDIT_UNDER_SECTION_44AB_APPLICABLE",
                "deductor_brokers": [],
                "perks": []
            }
            with open(self.ledger_path, "w", encoding="utf-8") as f:
                json.dump(default_payload, f, indent=2)

    def load_data(self) -> Dict[str, Any]:
        with open(self.ledger_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def save_data(self, data: Dict[str, Any]):
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def audit_perk(self, perk: Dict[str, Any], broker_fy_total: float) -> Dict[str, Any]:
        """
        Audits a broker perk against Section 194R, Section 28(iv), CBDT Circular 12/2022,
        and computes Section 271C / 201(1A) penalty exposures.
        """
        gross_val = float(perk.get("gross_fair_market_value", 0.0))
        classification = perk.get("cbdt_circular_12_classification", "TAXABLE_PERQUISITE")

        # Check aggregate broker threshold (Rs. 20,000 in FY)
        threshold_breached = broker_fy_total > 20000.0 or gross_val > 20000.0
        perk["threshold_breached"] = threshold_breached

        if classification == "SALES_REBATE_EXCLUDED":
            # CBDT Circular 12/2022 Q.2: pure sales rebates/volume discounts are outside 194R
            perk["tds_rate_pct"] = 0.0
            perk["tds_deductible_inr"] = 0.0
            perk["section_28_iv_taxable_amount"] = 0.0
            perk["penal_tds_exposure_271c"] = 0.0
            perk["penal_interest_201_1a"] = 0.0
            perk["risk_level"] = "LOW"
            if not perk.get("audit_notes"):
                perk["audit_notes"] = "CBDT Circular 12/2022 Q.2: Commercial sales rebate/brokerage volume discount is explicitly exempt from Section 194R."

        elif not threshold_breached or gross_val <= 20000.0 and broker_fy_total <= 20000.0:
            # Below statutory threshold
            perk["cbdt_circular_12_classification"] = "BELOW_STATUTORY_THRESHOLD"
            perk["tds_rate_pct"] = 0.0
            perk["tds_deductible_inr"] = 0.0
            perk["section_28_iv_taxable_amount"] = 0.0
            perk["penal_tds_exposure_271c"] = 0.0
            perk["penal_interest_201_1a"] = 0.0
            perk["risk_level"] = "LOW"
            if not perk.get("audit_notes"):
                perk["audit_notes"] = "Aggregate value does not exceed statutory threshold of Rs. 20,000 under Section 194R first proviso."

        else:
            # Taxable perquisite under Section 194R & Section 28(iv)
            perk["cbdt_circular_12_classification"] = "TAXABLE_PERQUISITE"
            perk["tds_rate_pct"] = 10.0
            tds_deductible = round(gross_val * 0.10, 2)
            perk["tds_deductible_inr"] = tds_deductible
            perk["section_28_iv_taxable_amount"] = gross_val

            actually_deducted = float(perk.get("tds_actually_deducted_inr", 0.0))
            shortfall = max(0.0, tds_deductible - actually_deducted)

            if shortfall > 0:
                # Section 271C 100% penalty for failure to deduct tax
                perk["penal_tds_exposure_271c"] = round(shortfall, 2)
                # Penal interest u/s 201(1A) at ~1.5% per month for ~6 months average delay
                perk["penal_interest_201_1a"] = round(shortfall * 0.015 * 6, 2)
                perk["form_26as_reconciled"] = False
                perk["risk_level"] = "CRITICAL"
                if not perk.get("audit_notes"):
                    perk["audit_notes"] = f"CONTRAVENTION: TDS of Rs. {shortfall:,.2f} omitted under Section 194R. Attracts 100% penalty u/s 271C and penal interest u/s 201(1A)."
            else:
                perk["penal_tds_exposure_271c"] = 0.0
                perk["penal_interest_201_1a"] = 0.0
                perk["form_26as_reconciled"] = True
                perk["risk_level"] = "LOW"

        return perk

    def get_all_perks(self) -> Dict[str, Any]:
        data = self.load_data()
        perks = data.get("perks", [])

        # Calculate FY totals by broker
        broker_totals = {}
        for p in perks:
            bid = p.get("broker_id", "UNKNOWN")
            val = float(p.get("gross_fair_market_value", 0.0))
            broker_totals[bid] = broker_totals.get(bid, 0.0) + val

        audited_perks = []
        for p in perks:
            bid = p.get("broker_id", "UNKNOWN")
            audited = self.audit_perk(p, broker_totals.get(bid, 0.0))
            audited_perks.append(audited)

        data["perks"] = audited_perks
        self.save_data(data)
        summary = self.compute_summary(data)

        return {
            "summary": asdict(summary),
            "deductor_brokers": data.get("deductor_brokers", []),
            "perks": audited_perks
        }

    def compute_summary(self, data: Dict[str, Any]) -> PerkAuditSummary:
        perks = data.get("perks", [])
        brokers = data.get("deductor_brokers", [])

        total_gross = sum(float(p.get("gross_fair_market_value", 0.0)) for p in perks)
        total_28_iv = sum(float(p.get("section_28_iv_taxable_amount", 0.0)) for p in perks)
        total_rebates = sum(
            float(p.get("gross_fair_market_value", 0.0))
            for p in perks
            if p.get("cbdt_circular_12_classification") == "SALES_REBATE_EXCLUDED"
        )
        total_deductible = sum(float(p.get("tds_deductible_inr", 0.0)) for p in perks)
        total_deducted = sum(float(p.get("tds_actually_deducted_inr", 0.0)) for p in perks)
        shortfall = max(0.0, total_deductible - total_deducted)

        total_271c = sum(float(p.get("penal_tds_exposure_271c", 0.0)) for p in perks)
        total_201_1a = sum(float(p.get("penal_interest_201_1a", 0.0)) for p in perks)
        mismatch_count = sum(1 for p in perks if not p.get("form_26as_reconciled"))

        if total_271c > 0:
            grade = "CONTRAVENTION_SECTION_271C_EXPOSURE"
        elif mismatch_count > 0:
            grade = "RECONCILIATION_ATTENTION_REQUIRED"
        else:
            grade = "FULLY_RECONCILED_TDS_COMPLIANT"

        return PerkAuditSummary(
            financial_year=data.get("financial_year", "2024-25"),
            assessment_year=data.get("assessment_year", "2025-26"),
            assessee_name=data.get("assessee_name", "MultiTrader Algorithmic Technologies Pvt Ltd"),
            assessee_pan=data.get("assessee_pan", "AABCM9283K"),
            total_brokers_count=len(brokers),
            total_perks_count=len(perks),
            total_gross_perk_value_inr=round(total_gross, 2),
            total_section_28_iv_taxable_inr=round(total_28_iv, 2),
            total_excluded_rebates_inr=round(total_rebates, 2),
            total_194r_tds_deductible_inr=round(total_deductible, 2),
            total_194r_tds_deducted_inr=round(total_deducted, 2),
            total_194r_tds_shortfall_inr=round(shortfall, 2),
            total_section_271c_penalty_exposure_inr=round(total_271c, 2),
            total_section_201_1a_interest_inr=round(total_201_1a, 2),
            form_26as_mismatch_count=mismatch_count,
            overall_compliance_grade=grade
        )

    def generate_form_26q_schedule(self) -> Dict[str, Any]:
        """
        Compiles quarterly Form 26Q schedule under Section 194R (Quarterly return of TDS).
        """
        data = self.get_all_perks()
        perks = data.get("perks", [])
        brokers = {b["broker_id"]: b for b in data.get("deductor_brokers", [])}

        quarters = {
            "Q1 (Apr - Jun)": {"perks": [], "gross_val": 0.0, "tds_deductible": 0.0, "tds_deducted": 0.0},
            "Q2 (Jul - Sep)": {"perks": [], "gross_val": 0.0, "tds_deductible": 0.0, "tds_deducted": 0.0},
            "Q3 (Oct - Dec)": {"perks": [], "gross_val": 0.0, "tds_deductible": 0.0, "tds_deducted": 0.0},
            "Q4 (Jan - Mar)": {"perks": [], "gross_val": 0.0, "tds_deductible": 0.0, "tds_deducted": 0.0},
        }

        for p in perks:
            rdate = p.get("receipt_date", "2024-04-01")
            month = int(rdate.split("-")[1]) if "-" in rdate else 4

            if month in [4, 5, 6]:
                qkey = "Q1 (Apr - Jun)"
            elif month in [7, 8, 9]:
                qkey = "Q2 (Jul - Sep)"
            elif month in [10, 11, 12]:
                qkey = "Q3 (Oct - Dec)"
            else:
                qkey = "Q4 (Jan - Mar)"

            brk = brokers.get(p.get("broker_id"), {})
            item = {
                "perk_id": p["perk_id"],
                "broker_name": p["broker_name"],
                "broker_tan": brk.get("broker_tan", "N/A"),
                "category": p["category"],
                "gross_val": p["gross_fair_market_value"],
                "tds_deductible": p["tds_deductible_inr"],
                "tds_deducted": p["tds_actually_deducted_inr"],
                "challan_no": p["tds_deposited_challan_no"],
                "section_code": "194R",
                "status": "PAID" if p["tds_actually_deducted_inr"] >= p["tds_deductible_inr"] and p["tds_deductible_inr"] > 0 else (
                    "EXCLUDED" if p["tds_deductible_inr"] == 0 else "DEFAULT_SHORTFALL"
                )
            }
            q_perks = quarters[qkey]["perks"]
            if isinstance(q_perks, list):
                q_perks.append(item)
            quarters[qkey]["gross_val"] += p["gross_fair_market_value"]
            quarters[qkey]["tds_deductible"] += p["tds_deductible_inr"]
            quarters[qkey]["tds_deducted"] += p["tds_actually_deducted_inr"]

        return {
            "summary": data["summary"],
            "quarters": quarters
        }

    def generate_perk_defense_memorandum(self, perk_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates Section 28(iv) PGBP Defense Memorandum and Section 273B Reasonable Cause Petition.
        """
        data = self.get_all_perks()
        perks = data.get("perks", [])
        target = [p for p in perks if p["perk_id"] == perk_id] if perk_id and perk_id != "ALL" else perks

        memos = []
        for p in target:
            memo = {
                "perk_id": p["perk_id"],
                "broker_name": p["broker_name"],
                "receipt_date": p["receipt_date"],
                "statutory_chargeability": (
                    f"Perquisite of Rs. {p['gross_fair_market_value']:,.2f} evaluated under Section 194R "
                    f"read with Section 28(iv). Classification: {p['cbdt_circular_12_classification']}. "
                    f"Taxable under PGBP (Schedule BP): Rs. {p['section_28_iv_taxable_amount']:,.2f}."
                ),
                "valuation_grounding": (
                    f"Valuation Method: {p['valuation_method']}. "
                    f"Cash Component: Rs. {p['cash_component']:,.2f} | Kind Component: Rs. {p['kind_component']:,.2f}. "
                    f"Rule 11U/11UA principles applied for fair market valuation."
                ),
                "cbdt_circular_guidance": (
                    "CBDT Circular No. 12/2022 Question 2: Pure sales discounts, cash discounts, and commercial "
                    "rebates are excluded. Overseas conferences, gold bullion, and computing hardware are perquisites."
                ),
                "legal_precedents": [
                    "CIT v. Mahindra and Mahindra Ltd. [404 ITR 1 (SC)]: Benefits not convertible into money prior to 2023 amendment",
                    "CIT v. Alstom T&D India Ltd. [Del HC]: Genuine trade discounts do not constitute taxable perquisites",
                    "CIT v. Vegetable Products Ltd. [88 ITR 192 (SC)]: Section 273B reasonable cause immunity from Section 271C penalties"
                ],
                "penalty_271c_defense": (
                    f"Section 271C Defense: No default under Section 194R. Full TDS of Rs. {p['tds_actually_deducted_inr']:,.2f} "
                    f"deposited via challan {p['tds_deposited_challan_no']}."
                    if p["penal_tds_exposure_271c"] == 0 else
                    f"URGENT DEFENSE PETITION UNDER SECTION 273B: Section 271C penalty of Rs. {p['penal_tds_exposure_271c']:,.2f} "
                    f"and interest under Section 201(1A) of Rs. {p['penal_interest_201_1a']:,.2f} attracted. "
                    f"File Form 26AS rectification immediately and remit tax under advance tax challan ITNS 280."
                )
            }
            memos.append(memo)

        return {
            "summary": data["summary"],
            "generated_at": datetime.now().isoformat(),
            "memorandums": memos
        }

    def ingest_perk(self, new_perk: Dict[str, Any]) -> Dict[str, Any]:
        data = self.load_data()
        perks = data.get("perks", [])

        if not new_perk.get("perk_id"):
            next_num = len(perks) + 1
            new_perk["perk_id"] = f"PRK-2025-{next_num:03d}"

        gross_val = float(new_perk.get("gross_fair_market_value", 0.0))
        bid = new_perk.get("broker_id", "BRK-ZERODHA")

        broker_fy_total = sum(float(p.get("gross_fair_market_value", 0.0)) for p in perks if p.get("broker_id") == bid) + gross_val
        audited = self.audit_perk(new_perk, broker_fy_total)

        perks.append(audited)
        data["perks"] = perks
        self.save_data(data)
        return audited

    def update_perk(self, perk_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        data = self.load_data()
        perks = data.get("perks", [])
        idx = -1

        for i, p in enumerate(perks):
            if p["perk_id"] == perk_id:
                idx = i
                break

        if idx == -1:
            return None

        perks[idx].update(updates)
        bid = perks[idx].get("broker_id", "BRK-ZERODHA")
        broker_fy_total = sum(float(p.get("gross_fair_market_value", 0.0)) for p in perks if p.get("broker_id") == bid)
        audited = self.audit_perk(perks[idx], broker_fy_total)
        perks[idx] = audited

        data["perks"] = perks
        self.save_data(data)
        return audited

    def delete_perk(self, perk_id: str) -> bool:
        data = self.load_data()
        perks = data.get("perks", [])
        new_perks = [p for p in perks if p["perk_id"] != perk_id]
        if len(new_perks) == len(perks):
            return False
        data["perks"] = new_perks
        self.save_data(data)
        return True

    def export_rfc4180_csv(self) -> str:
        """
        Exports the complete Section 194R & Section 28(iv) audit ledger as RFC-4180 CSV.
        """
        data = self.get_all_perks()
        perks = data.get("perks", [])

        headers = [
            "Perk ID", "Broker ID", "Broker Name", "Broker PAN", "Receipt Date",
            "Category", "Perk Nature", "Description", "Valuation Method",
            "Gross Fair Market Value (INR)", "Cash Component", "Kind Component",
            "CBDT Circular 12 Classification", "Threshold Breached", "TDS Rate %",
            "TDS Deductible (INR)", "TDS Actually Deducted (INR)", "Challan No",
            "Form 26AS Reconciled", "Section 28(iv) Taxable Amount (INR)",
            "Section 271C Penalty Exposure (INR)", "Section 201(1A) Interest (INR)",
            "Risk Level", "Audit Notes"
        ]

        def escape(v: Any) -> str:
            s = str(v) if v is not None else ""
            if '"' in s or ',' in s or '\n' in s or '\r' in s:
                s = s.replace('"', '""')
                return f'"{s}"'
            return s

        lines = [",".join(headers)]
        for p in perks:
            row = [
                escape(p.get("perk_id")),
                escape(p.get("broker_id")),
                escape(p.get("broker_name")),
                escape(p.get("broker_pan")),
                escape(p.get("receipt_date")),
                escape(p.get("category")),
                escape(p.get("perk_nature")),
                escape(p.get("description")),
                escape(p.get("valuation_method")),
                escape(p.get("gross_fair_market_value")),
                escape(p.get("cash_component")),
                escape(p.get("kind_component")),
                escape(p.get("cbdt_circular_12_classification")),
                escape(p.get("threshold_breached")),
                escape(p.get("tds_rate_pct")),
                escape(p.get("tds_deductible_inr")),
                escape(p.get("tds_actually_deducted_inr")),
                escape(p.get("tds_deposited_challan_no")),
                escape(p.get("form_26as_reconciled")),
                escape(p.get("section_28_iv_taxable_amount")),
                escape(p.get("penal_tds_exposure_271c")),
                escape(p.get("penal_interest_201_1a")),
                escape(p.get("risk_level")),
                escape(p.get("audit_notes"))
            ]
            lines.append(",".join(row))

        return "\r\n".join(lines)


# Singleton
broker_perks_sieve = BrokerPerks194RSieve()
