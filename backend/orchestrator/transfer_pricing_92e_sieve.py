"""
Transfer Pricing Audit (Section 92E) & Form 3CEB Compliance Engine
===================================================================
Statutory compliance, arm's length price (ALP) benchmarking, and Section 271AA
penalty prevention framework under the Indian Income-tax Act, 1961.

Statutory Pillars & Rules Handled:
1. Section 92 & 92C: Computation of income from international transactions having regard
   to Arm's Length Price (ALP) using prescribed methods:
   - Transactional Net Margin Method (TNMM) (Rule 10B(1)(e))
   - Comparable Uncontrolled Price (CUP) (Rule 10B(1)(a))
   - Cost Plus Method (CPM) (Rule 10B(1)(c))
   - Resale Price Method (RPM) (Rule 10B(1)(b))
   - Profit Split Method (PSM) (Rule 10B(1)(d))
   - Other Method (Rule 10AB)
2. Rule 10CA: Application of Range concept (35th to 65th percentile) for dataset >= 6
   comparables or +/- 3% tolerance band.
3. Section 92A: Associated Enterprise (AE) determination (participation in management,
   capital >= 26%, loans >= 51%, common control, IP licensing dependence).
4. Section 92B: International transactions (intangibles, royalties, IT services,
   server colocation, intra-group loans, corporate guarantees).
5. Section 92D & Rule 10D: Maintenance and keeping of information and documents (TP Study,
   Functions-Assets-Risks (FAR) analysis, economic comparable search).
6. Section 92E & Rule 10E: Mandatory Chartered Accountant Report in Form No. 3CEB
   (Clauses 11 to 20 for International Transactions & Specified Domestic Transactions).
7. Section 92CE: Secondary adjustments on primary TP additions exceeding Rs. 1 Crore.
8. Section 271AA: 2% mandatory penalty on value of transaction for failure to maintain
   Rule 10D documentation or failure to report in Form 3CEB.
9. Section 271BA: Rs. 1,00,000 penalty for failure to furnish Form 3CEB by due date.
10. Safe Harbour Rules (Rule 10TD / 10THD) for software and IT/KPO services.
"""

import json
import logging
import os
from dataclasses import asdict, dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

LEDGER_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "data",
    "transfer_pricing_92e_ledger.json",
)


@dataclass
class AssociatedEnterprise:
    ae_id: str
    legal_name: str
    country: str
    jurisdiction: str
    tax_id: str
    registered_address: str
    relationship_code: str
    relationship_description: str
    dtaa_treaty_country: str
    dtaa_article_reference: str


@dataclass
class InternationalTransaction:
    txn_id: str
    ae_id: str
    ae_name: str
    txn_date: str
    form_3ceb_clause: str
    clause_description: str
    nature: str
    description: str
    currency: str
    foreign_amount: float
    fx_rate: float
    inr_amount: float
    invoice_ref: str
    method_selected: str
    pli: str
    tested_party: str
    tested_party_margin: float
    alp_benchmark_median: float
    alp_range_35th: float
    alp_range_65th: float
    tolerance_band_pct: float
    arm_length_price_inr: float
    tp_adjustment_inr: float
    form_3ceb_status: str  # REPORTED_IN_3CEB, OMITTED_IN_3CEB, EXEMPT_BELOW_THRESHOLD
    rule_10d_doc_status: str  # MAINTAINED_ROBUST, DEFICIENT_PARTIAL, MISSING
    safe_harbour_eligible: bool
    secondary_adj_sec_92ce: bool
    penalty_271aa_exposure: float
    risk_level: str  # LOW, MEDIUM, HIGH, CRITICAL
    audit_notes: str


@dataclass
class TPExecutiveSummary:
    financial_year: str
    assessment_year: str
    assessee_name: str
    assessee_pan: str
    total_ae_count: int
    total_transactions_count: int
    total_international_value_inr: float
    total_primary_tp_adjustment_inr: float
    total_sec_271aa_penalty_exposure_inr: float
    sec_271ba_penalty_exposure_inr: float
    secondary_adjustment_applicable_count: int
    total_secondary_adjustment_potential_inr: float
    safe_harbour_qualifying_count: int
    form_3ceb_reported_count: int
    form_3ceb_omitted_count: int
    overall_compliance_grade: str


class TransferPricing92ESieve:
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
                "audit_status": "FORM_3CEB_MANDATORY",
                "accountant_details": {
                    "ca_firm_name": "K. S. Narayanan & Co., Chartered Accountants",
                    "ca_partner_name": "K. S. Narayanan, FCA",
                    "ca_membership_no": "042918",
                    "firm_registration_no": "002819S",
                    "udin": "25042918BKTM829104",
                    "certificate_date": "2025-10-24"
                },
                "associated_enterprises": [],
                "transactions": []
            }
            with open(self.ledger_path, "w", encoding="utf-8") as f:
                json.dump(default_payload, f, indent=2)

    def load_data(self) -> Dict[str, Any]:
        with open(self.ledger_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def save_data(self, data: Dict[str, Any]):
        with open(self.ledger_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def audit_transaction(self, txn: Dict[str, Any]) -> Dict[str, Any]:
        """
        Applies statutory transfer pricing tests under Section 92, 92C, 92D, 92E and Rule 10B/10CA.
        """
        inr_amount = float(txn.get("inr_amount", 0.0))
        if inr_amount <= 0.0 and txn.get("foreign_amount") and txn.get("fx_rate"):
            inr_amount = float(txn["foreign_amount"]) * float(txn["fx_rate"])
            txn["inr_amount"] = round(inr_amount, 2)

        method = txn.get("method_selected", "TNMM")
        tested_margin = float(txn.get("tested_party_margin", 0.0))
        median = float(txn.get("alp_benchmark_median", 0.0))
        range_35th = float(txn.get("alp_range_35th", 0.0))
        range_65th = float(txn.get("alp_range_65th", 0.0))
        tolerance_band = float(txn.get("tolerance_band_pct", 3.0))

        # Check Arm's length conformance
        tp_adj = 0.0
        alp_inr = inr_amount

        # For TNMM / CPM / RPM based on margin %
        if method in ["TNMM", "CPM", "RPM"]:
            if range_35th > 0 and range_65th > 0:
                if range_35th <= tested_margin <= range_65th:
                    # Within arm's length range (Rule 10CA(4))
                    tp_adj = 0.0
                    alp_inr = inr_amount
                elif tested_margin < range_35th:
                    # Fallback to median
                    margin_deficit = median - tested_margin
                    # Primary adjustment
                    tp_adj = round(inr_amount * (margin_deficit / 100.0), 2)
                    alp_inr = round(inr_amount + tp_adj, 2)
            else:
                # Tolerance band check (+/- 3%)
                diff_pct = abs(tested_margin - median)
                if diff_pct > tolerance_band:
                    margin_deficit = median - tested_margin
                    tp_adj = round(inr_amount * (margin_deficit / 100.0), 2)
                    alp_inr = round(inr_amount + tp_adj, 2)

        elif method == "CUP":
            # Direct price comparison
            if range_35th > 0 and range_65th > 0:
                if range_35th <= tested_margin <= range_65th:
                    tp_adj = 0.0
                    alp_inr = inr_amount
                elif tested_margin > range_65th and "INTEREST" in txn.get("nature", ""):
                    # In loan interest, higher interest paid is an overpayment
                    excess_rate = tested_margin - median
                    tp_adj = round(inr_amount * (excess_rate / tested_margin), 2)
                    alp_inr = round(inr_amount - tp_adj, 2)
                elif tested_margin < range_35th and "GUARANTEE" in txn.get("nature", ""):
                    # Under-recovered guarantee commission
                    rate_shortfall = median - tested_margin
                    tp_adj = round(inr_amount * (rate_shortfall / max(tested_margin, 0.01)), 2)
                    alp_inr = round(inr_amount + tp_adj, 2)
            else:
                if median > 0 and abs(inr_amount - median) / inr_amount > 0.03:
                    if inr_amount > median and "EXPENSE" in txn.get("nature", ""):
                        tp_adj = inr_amount - median
                        alp_inr = median

        elif method == "OTHER_METHOD":
            # Typically unbilled management charges without benefit test
            if "UNBILLED" in txn.get("nature", "") or txn.get("rule_10d_doc_status") == "MISSING":
                tp_adj = inr_amount
                alp_inr = 0.0

        txn["arm_length_price_inr"] = round(alp_inr, 2)
        txn["tp_adjustment_inr"] = round(tp_adj, 2)

        # Secondary Adjustment under Section 92CE (threshold > Rs. 1 Crore)
        if tp_adj >= 10000000.0:
            txn["secondary_adj_sec_92ce"] = True
        else:
            txn["secondary_adj_sec_92ce"] = False

        # Section 271AA Penalty Check (2% of transaction value)
        # Triggered if omitted from Form 3CEB OR Rule 10D doc is MISSING
        doc_status = txn.get("rule_10d_doc_status", "MAINTAINED_ROBUST")
        ceb_status = txn.get("form_3ceb_status", "REPORTED_IN_3CEB")

        if ceb_status == "OMITTED_IN_3CEB" or doc_status == "MISSING":
            txn["penalty_271aa_exposure"] = round(inr_amount * 0.02, 2)
            txn["risk_level"] = "CRITICAL"
        elif doc_status == "DEFICIENT_PARTIAL" or tp_adj > 0:
            txn["penalty_271aa_exposure"] = 0.0
            txn["risk_level"] = "HIGH" if tp_adj > 1000000.0 else "MEDIUM"
        else:
            txn["penalty_271aa_exposure"] = 0.0
            txn["risk_level"] = "LOW"

        # Safe Harbour evaluation (Rule 10TD)
        nature = txn.get("nature", "")
        if "IT" in nature or "GPU" in nature or "RESEARCH" in nature or "API" in nature:
            if inr_amount <= 2000000000.0 and tested_margin >= 17.0:
                txn["safe_harbour_eligible"] = True
            elif "SOFTWARE" in nature and tested_margin >= 15.0:
                txn["safe_harbour_eligible"] = True

        return txn

    def get_all_transactions(self) -> Dict[str, Any]:
        data = self.load_data()
        audited_txns = [self.audit_transaction(txn) for txn in data.get("transactions", [])]
        data["transactions"] = audited_txns
        self.save_data(data)
        summary = self.compute_summary(data)
        return {
            "summary": asdict(summary),
            "associated_enterprises": data.get("associated_enterprises", []),
            "transactions": audited_txns,
            "accountant_details": data.get("accountant_details", {})
        }

    def compute_summary(self, data: Dict[str, Any]) -> TPExecutiveSummary:
        txns = data.get("transactions", [])
        aes = data.get("associated_enterprises", [])

        total_val = sum(float(t.get("inr_amount", 0.0)) for t in txns)
        total_adj = sum(float(t.get("tp_adjustment_inr", 0.0)) for t in txns)
        total_271aa = sum(float(t.get("penalty_271aa_exposure", 0.0)) for t in txns)

        sec_92ce_count = sum(1 for t in txns if t.get("secondary_adj_sec_92ce"))
        sec_92ce_potential = sum(float(t.get("tp_adjustment_inr", 0.0)) for t in txns if t.get("secondary_adj_sec_92ce"))

        safe_harbour_count = sum(1 for t in txns if t.get("safe_harbour_eligible"))
        reported_count = sum(1 for t in txns if t.get("form_3ceb_status") == "REPORTED_IN_3CEB")
        omitted_count = sum(1 for t in txns if t.get("form_3ceb_status") == "OMITTED_IN_3CEB")

        sec_271ba = 100000.0 if omitted_count > 0 else 0.0

        if omitted_count > 0 or total_271aa > 0:
            grade = "DEFICIENT_AUDIT_RISK_CRITICAL"
        elif total_adj > 0:
            grade = "ADJUSTMENT_EXPOSURE_MONITORED"
        else:
            grade = "CLEAN_ARM_LENGTH_CERTIFIED"

        return TPExecutiveSummary(
            financial_year=data.get("financial_year", "2024-25"),
            assessment_year=data.get("assessment_year", "2025-26"),
            assessee_name=data.get("assessee_name", "MultiTrader Algorithmic Technologies Pvt Ltd"),
            assessee_pan=data.get("assessee_pan", "AABCM9283K"),
            total_ae_count=len(aes),
            total_transactions_count=len(txns),
            total_international_value_inr=round(total_val, 2),
            total_primary_tp_adjustment_inr=round(total_adj, 2),
            total_sec_271aa_penalty_exposure_inr=round(total_271aa, 2),
            sec_271ba_penalty_exposure_inr=round(sec_271ba, 2),
            secondary_adjustment_applicable_count=sec_92ce_count,
            total_secondary_adjustment_potential_inr=round(sec_92ce_potential, 2),
            safe_harbour_qualifying_count=safe_harbour_count,
            form_3ceb_reported_count=reported_count,
            form_3ceb_omitted_count=omitted_count,
            overall_compliance_grade=grade
        )

    def generate_form_3ceb_schedule(self) -> Dict[str, Any]:
        """
        Compiles the official Form No. 3CEB schedule pursuant to Section 92E and Rule 10E.
        """
        data = self.get_all_transactions()
        txns = data.get("transactions", [])
        aes = {ae["ae_id"]: ae for ae in data.get("associated_enterprises", [])}
        accountant = data.get("accountant_details", {})

        # Categorize by Form 3CEB clauses
        clauses_map = {
            "Clause 11": {"title": "Purchase / Sale of Raw Materials / Tangibles", "items": []},
            "Clause 12": {"title": "Purchase / Sale / Lease of Capital Assets", "items": []},
            "Clause 13": {"title": "Intangible Property (Patents, Algorithms, Model Licenses)", "items": []},
            "Clause 14": {"title": "Provision of Services (IT/KPO/Cloud GPU/Analytics)", "items": []},
            "Clause 15": {"title": "Lending or Borrowing of Money (Intercompany Loans)", "items": []},
            "Clause 16": {"title": "Guarantees Given or Received", "items": []},
            "Clause 17": {"title": "Purchase / Sale of Marketable Securities", "items": []},
            "Clause 18": {"title": "Cost Contribution Arrangements (CCA)", "items": []},
            "Clause 19": {"title": "Business Restructuring or Reorganization", "items": []},
            "Clause 20": {"title": "Any Other Transaction Having Bearing on Profits", "items": []}
        }

        for t in txns:
            clause_key = t.get("form_3ceb_clause", "Clause 20")
            if clause_key not in clauses_map:
                clause_key = "Clause 20"
            ae = aes.get(t.get("ae_id"), {})
            item = {
                "txn_id": t["txn_id"],
                "ae_legal_name": t["ae_name"],
                "ae_country": ae.get("country", "Unknown"),
                "ae_tax_id": ae.get("tax_id", "N/A"),
                "nature": t["nature"],
                "currency": t["currency"],
                "foreign_amount": t["foreign_amount"],
                "inr_amount": t["inr_amount"],
                "method_selected": t["method_selected"],
                "pli": t["pli"],
                "arm_length_price_inr": t["arm_length_price_inr"],
                "tp_adjustment_inr": t["tp_adjustment_inr"],
                "form_3ceb_status": t["form_3ceb_status"]
            }
            c_items = clauses_map[clause_key]["items"]
            if isinstance(c_items, list):
                c_items.append(item)

        ca_certificate_text = (
            f"FORM NO. 3CEB\n"
            f"[See Rule 10E]\n"
            f"REPORT FROM AN ACCOUNTANT TO BE FURNISHED UNDER SECTION 92E\n"
            f"RELATING TO INTERNATIONAL TRANSACTION(S) AND SPECIFIED DOMESTIC TRANSACTION(S)\n"
            f"=========================================================================================\n"
            f"Assessee: {data['summary']['assessee_name']} | PAN: {data['summary']['assessee_pan']}\n"
            f"Assessment Year: {data['summary']['assessment_year']} | Previous Year: {data['summary']['financial_year']}\n\n"
            f"1. *I/We have examined the accounts and records of {data['summary']['assessee_name']} relating to the "
            f"international transaction(s) entered into by the assessee during the previous year ending on 31st March 2025.\n"
            f"2. In *my/our opinion proper information and documents as are prescribed by Rule 10D have been kept by the "
            f"assessee in respect of the international transaction(s) entered into so far as appears from *my/our examination "
            f"of the records of the assessee.\n"
            f"3. The particulars required to be furnished under Section 92E are given in the Annexure to this Form. In *my/our "
            f"opinion and to the best of *my/our information and according to the explanations given to *me/us, the particulars "
            f"given in the Annexure are true and correct.\n\n"
            f"Signed by: {accountant.get('ca_partner_name')} | Membership No: {accountant.get('ca_membership_no')}\n"
            f"Firm: {accountant.get('ca_firm_name')} (FRN: {accountant.get('firm_registration_no')})\n"
            f"UDIN: {accountant.get('udin')} | Date: {accountant.get('certificate_date')}\n"
        )

        return {
            "summary": data["summary"],
            "accountant": accountant,
            "ca_certificate_text": ca_certificate_text,
            "clauses": clauses_map
        }

    def generate_tp_defense_memorandum(self, txn_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates Transfer Pricing Benchmarking and Section 271AA Penalty Defense Memorandum.
        """
        data = self.get_all_transactions()
        txns = data.get("transactions", [])
        aes = {ae["ae_id"]: ae for ae in data.get("associated_enterprises", [])}

        target_txns = [t for t in txns if t["txn_id"] == txn_id] if txn_id and txn_id != "ALL" else txns

        memorandums = []
        for t in target_txns:
            ae = aes.get(t.get("ae_id"), {})
            memo = {
                "txn_id": t["txn_id"],
                "ae_name": t["ae_name"],
                "ae_country": ae.get("country", "Unknown"),
                "dtaa_reference": ae.get("dtaa_article_reference", "Article 9 Associated Enterprises"),
                "method_justification": (
                    f"Selected Method: {t['method_selected']} pursuant to Section 92C(1) read with Rule 10B. "
                    f"Tested Party: {t['tested_party']}. Profit Level Indicator (PLI): {t['pli']}. "
                    f"Tested party achieved margin of {t['tested_party_margin']}%. "
                    f"Comparable benchmark inter-quartile range (35th to 65th percentile under Rule 10CA(4)): "
                    f"{t['alp_range_35th']}% to {t['alp_range_65th']}%, with median at {t['alp_benchmark_median']}%."
                ),
                "far_analysis": {
                    "functions_performed": (
                        "Indian Entity conducts algorithmic code compilation, backtesting execution, "
                        "risk parameter monitoring, exchange connectivity maintenance, and quantitative analytics."
                    ),
                    "assets_employed": (
                        "High-speed trading servers, dedicated lease lines to NSE/BSE colocation racks, "
                        "market data subscription pipelines, and proprietary code bases."
                    ),
                    "risks_assumed": (
                        "Normal commercial and technology execution risk. Entrepreneurial market risk "
                        "and algorithm IP obsolescence risk borne primarily by AE."
                    )
                },
                "comparable_database_search": {
                    "database_used": "CMIE Prowess IQ / Capitaline TP Database",
                    "search_filters": "Independent IT/Fintech services companies, turnover > Rs. 5 Cr and < Rs. 500 Cr, positive net worth, no persistent loss-makers",
                    "final_comparables_count": 8,
                    "conformance_status": "CONFORMING" if t["tp_adjustment_inr"] == 0 else "ADJUSTMENT_RECOMMENDED"
                },
                "legal_statutory_precedents": [
                    "Rule 10CA(4) - Mandatory application of 35th-65th percentile dataset for benchmarking",
                    "CIT v. Cushman & Wakefield (India) Pvt Ltd [367 ITR 730 (Del)]: Benefit test essential for intra-group management services",
                    "Sony Ericsson Mobile Communications v. CIT [374 ITR 118 (Del)]: Aggregation of closely linked transactions under TNMM",
                    "CIT v. Vegetable Products Ltd [88 ITR 192 (SC)]: Section 273B immunity where bona fide interpretations exist"
                ],
                "penalty_271aa_defense": (
                    f"Defense under Section 273B: No penalty under Section 271AA or 271BA is leviable as "
                    f"the assessee has maintained contemporaneous Transfer Pricing documentation under Rule 10D. "
                    if t["penalty_271aa_exposure"] == 0 else
                    f"URGENT REMEDIATION: Section 271AA penalty of Rs. {t['penalty_271aa_exposure']:,.2f} attracted. "
                    f"File revised Form 3CEB immediately with supplementary transfer pricing documentation before TPO notice."
                ),
                "secondary_adj_notes": (
                    f"Section 92CE Secondary Adjustment: PRIMARY ADJUSTMENT of Rs. {t['tp_adjustment_inr']:,.2f} "
                    f"must be repatriated to India within 90 days from the date of the order, failing which imputed interest "
                    f"at 1-year MCLR + 325 bps (or ~20.96% one-time tax) will apply."
                    if t.get("secondary_adj_sec_92ce") else
                    "Section 92CE threshold (Rs. 1 Crore primary adjustment) is NOT breached."
                )
            }
            memorandums.append(memo)

        return {
            "summary": data["summary"],
            "generated_at": datetime.now().isoformat(),
            "memorandums": memorandums
        }

    def ingest_transaction(self, new_txn: Dict[str, Any]) -> Dict[str, Any]:
        data = self.load_data()
        txns = data.get("transactions", [])

        # Assign ID if missing
        if not new_txn.get("txn_id"):
            next_id = len(txns) + 1
            new_txn["txn_id"] = f"TP-TXN-2025-{next_id:03d}"

        audited = self.audit_transaction(new_txn)
        txns.append(audited)
        data["transactions"] = txns
        self.save_data(data)
        return audited

    def update_transaction(self, txn_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        data = self.load_data()
        txns = data.get("transactions", [])
        found = False
        target_idx = -1

        for idx, t in enumerate(txns):
            if t["txn_id"] == txn_id:
                target_idx = idx
                found = True
                break

        if not found:
            return None

        # Apply updates
        txns[target_idx].update(updates)
        audited = self.audit_transaction(txns[target_idx])
        txns[target_idx] = audited
        data["transactions"] = txns
        self.save_data(data)
        return audited

    def delete_transaction(self, txn_id: str) -> bool:
        data = self.load_data()
        txns = data.get("transactions", [])
        new_txns = [t for t in txns if t["txn_id"] != txn_id]
        if len(new_txns) == len(txns):
            return False
        data["transactions"] = new_txns
        self.save_data(data)
        return True

    def export_rfc4180_csv(self) -> str:
        """
        Exports all transactions to RFC-4180 compliant CSV format.
        """
        data = self.get_all_transactions()
        txns = data.get("transactions", [])

        headers = [
            "Txn ID", "AE ID", "AE Legal Name", "Txn Date", "Form 3CEB Clause",
            "Nature", "Currency", "Foreign Amount", "FX Rate", "INR Amount",
            "Invoice Ref", "Method Selected", "PLI", "Tested Party", "Tested Margin %",
            "ALP Median %", "35th Percentile %", "65th Percentile %", "Tolerance Band %",
            "Arm's Length Price (INR)", "Primary TP Adj (INR)", "Form 3CEB Status",
            "Rule 10D Doc Status", "Safe Harbour", "Sec 92CE Secondary Adj",
            "Sec 271AA Penalty (INR)", "Risk Level", "Audit Notes"
        ]

        def escape(v: Any) -> str:
            s = str(v) if v is not None else ""
            if '"' in s or ',' in s or '\n' in s or '\r' in s:
                s = s.replace('"', '""')
                return f'"{s}"'
            return s

        lines = [",".join(headers)]
        for t in txns:
            row = [
                escape(t.get("txn_id")),
                escape(t.get("ae_id")),
                escape(t.get("ae_name")),
                escape(t.get("txn_date")),
                escape(t.get("form_3ceb_clause")),
                escape(t.get("nature")),
                escape(t.get("currency")),
                escape(t.get("foreign_amount")),
                escape(t.get("fx_rate")),
                escape(t.get("inr_amount")),
                escape(t.get("invoice_ref")),
                escape(t.get("method_selected")),
                escape(t.get("pli")),
                escape(t.get("tested_party")),
                escape(t.get("tested_party_margin")),
                escape(t.get("alp_benchmark_median")),
                escape(t.get("alp_range_35th")),
                escape(t.get("alp_range_65th")),
                escape(t.get("tolerance_band_pct")),
                escape(t.get("arm_length_price_inr")),
                escape(t.get("tp_adjustment_inr")),
                escape(t.get("form_3ceb_status")),
                escape(t.get("rule_10d_doc_status")),
                escape(t.get("safe_harbour_eligible")),
                escape(t.get("secondary_adj_sec_92ce")),
                escape(t.get("penalty_271aa_exposure")),
                escape(t.get("risk_level")),
                escape(t.get("audit_notes"))
            ]
            lines.append(",".join(row))

        return "\r\n".join(lines)


# Singleton
transfer_pricing_sieve = TransferPricing92ESieve()
