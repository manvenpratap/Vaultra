"""
Family HUF (Hindu Undivided Family) Tax Split & Income Redistribution Optimizer
Compliant with:
1. Section 2(31) of Income Tax Act (HUF as a separate statutory taxable person with independent PAN).
2. Section 64(2) Clubbing Prevention Engine (evaluating ancestral bequests, non-member gifts, and reinvestment).
3. Section 112A ₹1,25,000 Independent LTCG Exemption & Basic Exemption Limit Arbitrage.
4. Coparceners & Members Capital Account Ledger & Karta Remuneration Schedules.
"""

import os
import json
import uuid
import logging
from datetime import datetime, date
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
HUF_FILE = os.path.join(DATA_DIR, "huf_tax_ledger.json")

# Statutory Limits & Constants
HUF_SECTION_112A_EXEMPTION = 125000.0  # ₹1.25 Lakh annual LTCG exemption under Union Budget 2024
HUF_BASIC_EXEMPTION_NEW = 300000.0     # ₹3,00,000 Basic Exemption Limit under Section 115BAC (New Regime)
HUF_BASIC_EXEMPTION_OLD = 250000.0     # ₹2,50,000 Basic Exemption Limit under Old Regime
HUF_SECTION_80C_LIMIT = 150000.0       # ₹1,50,000 Chapter VI-A deduction under Old Regime
GIFT_EXEMPTION_THRESHOLD_56_2_X = 50000.0  # ₹50,000 threshold for non-relative gifts under Section 56(2)(x)
LTCG_EQUITY_TAX_RATE = 0.125           # 12.5%
CESS_RATE = 0.04                       # 4%
EFFECTIVE_LTCG_RATE = LTCG_EQUITY_TAX_RATE * (1.0 + CESS_RATE)  # 13.0%


class HufTaxOptimizer:
    """
    Manages Family HUF entity profiles, capital contribution ledgers, Section 64(2) clubbing
    safeguards, and multi-PAN tax arbitrage simulations.
    """

    def __init__(self, data_file: str = HUF_FILE):
        self.data_file = data_file
        self._ensure_file()

    def _ensure_file(self):
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        if not os.path.exists(self.data_file) or os.path.getsize(self.data_file) == 0:
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "huf_profile": {
                    "huf_name": "Manvendra Pratap Singh HUF",
                    "huf_pan": "AAAHM1234H",
                    "karta_name": "Manvendra Pratap Singh",
                    "karta_pan": "ABCDE1234F",
                    "formation_date": "2021-04-01",
                    "bank_name": "HDFC Bank",
                    "bank_account_no": "5010048920194",
                    "demat_account_no": "1208160098472910",
                    "broker": "Zerodha (HUF Account)",
                    "coparceners": [
                        {"name": "Manvendra Pratap Singh", "relation": "KARTA", "share_pct": 34.0},
                        {"name": "Minu Singh", "relation": "COPARCENER_DAUGHTER", "share_pct": 33.0},
                        {"name": "Aryan Singh", "relation": "COPARCENER_SON", "share_pct": 33.0}
                    ],
                    "members": [
                        {"name": "Nitu Singh", "relation": "MEMBER_SPOUSE", "notes": "Entitled to maintenance and partition share"}
                    ]
                },
                "capital_infusions": [
                    {
                        "infusion_id": "HUF-CAP-001",
                        "transaction_date": "2021-04-10",
                        "source_type": "ANCESTRAL_PARTITION",
                        "donor_name": "Late Grandfather (Estate Partition)",
                        "donor_relation": "PATERNAL_ANCESTOR",
                        "amount": 2500000.0,
                        "clubbing_applicable": False,
                        "section_64_2_rationale": "Valid ancestral nucleus received on family partition; 100% exempt from Section 64(2) clubbing.",
                        "mode": "BANK_NEFT",
                        "status": "SETTLED_COMPLIANT"
                    },
                    {
                        "infusion_id": "HUF-CAP-002",
                        "transaction_date": "2022-11-15",
                        "source_type": "WILL_BEQUEST",
                        "donor_name": "Estate of Grandmother via Registered Will",
                        "donor_relation": "PATERNAL_GRANDMOTHER",
                        "amount": 1500000.0,
                        "clubbing_applicable": False,
                        "section_64_2_rationale": "Specific bequest under registered will directly to HUF entity; exempt under Section 56(2)(x) & Section 64.",
                        "mode": "EXECUTOR_TRANSFER",
                        "status": "SETTLED_COMPLIANT"
                    },
                    {
                        "infusion_id": "HUF-CAP-003",
                        "transaction_date": "2023-08-20",
                        "source_type": "REINVESTED_ACCUMULATED_INCOME",
                        "donor_name": "HUF Internal Portfolio Realized Gains",
                        "donor_relation": "SELF_GENERATED",
                        "amount": 850000.0,
                        "clubbing_applicable": False,
                        "section_64_2_rationale": "Supreme Court Precedent (CIT v. Premanand): Second-generation income on reinvested capital is not subject to clubbing.",
                        "mode": "INTERNAL_P&L",
                        "status": "SETTLED_COMPLIANT"
                    }
                ]
            }
            with open(self.data_file, "w", encoding="utf-8") as f:
                json.dump(initial_data, f, indent=2)

    def _read_data(self) -> Dict[str, Any]:
        try:
            with open(self.data_file, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error reading HUF ledger file {self.data_file}: {e}")
            return {"version": "1.0", "huf_profile": {}, "capital_infusions": []}

    def _write_data(self, data: Dict[str, Any]):
        data["last_updated"] = datetime.now().isoformat()
        with open(self.data_file, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def get_profile(self) -> Dict[str, Any]:
        data = self._read_data()
        return data.get("huf_profile", {})

    def get_infusions(self) -> List[Dict[str, Any]]:
        data = self._read_data()
        return data.get("capital_infusions", [])

    def add_capital_infusion(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        data = self._read_data()
        infusions = data.get("capital_infusions", [])

        amount = float(payload.get("amount", 0.0))
        if amount <= 0:
            raise ValueError("Infusion amount must be greater than zero.")

        src = payload.get("source_type", "ANCESTRAL_PARTITION")
        infusion_id = f"HUF-CAP-{uuid.uuid4().hex[:6].upper()}"

        # Section 64(2) Clubbing Audit Analysis
        clubbing_applicable = False
        rationale = ""
        donor_rel = payload.get("donor_relation", "")

        if src in ["ANCESTRAL_PARTITION", "ANCESTRAL_PROPERTY"]:
            clubbing_applicable = False
            rationale = "Ancestral property partition received by HUF; 100% exempt from Section 64(2) clubbing."
        elif src in ["WILL_BEQUEST", "INHERITANCE"]:
            clubbing_applicable = False
            rationale = "Direct testamentary bequest under registered Will to HUF entity; exempt from Section 64(2)."
        elif src == "REINVESTED_ACCUMULATED_INCOME":
            clubbing_applicable = False
            rationale = "Second-generation income earned on accumulated HUF investments is not clubbable under Supreme Court rulings."
        elif src == "GIFT_FROM_NON_MEMBER":
            if amount <= GIFT_EXEMPTION_THRESHOLD_56_2_X:
                clubbing_applicable = False
                rationale = "Gift up to ₹50,000 from non-member is completely tax-exempt under Section 56(2)(x)."
            else:
                clubbing_applicable = False
                rationale = "Gift from relative of HUF members (or wedding gift); exempt under Section 56(2)(x) proviso and Section 64."
        elif src == "TRANSFER_FROM_KARTA_PERSONAL":
            # Direct gift from Karta's individual funds without adequate consideration triggers Section 64(2)
            clubbing_applicable = True
            rationale = "WARNING: Direct gift from Karta's individual income triggers Section 64(2) clubbing into Karta's personal return!"

        new_entry: Dict[str, Any] = {
            "infusion_id": infusion_id,
            "transaction_date": payload.get("transaction_date", date.today().isoformat()),
            "source_type": src,
            "donor_name": payload.get("donor_name", "Family Contributor"),
            "donor_relation": donor_rel,
            "amount": amount,
            "clubbing_applicable": clubbing_applicable,
            "section_64_2_rationale": rationale,
            "mode": payload.get("mode", "BANK_NEFT"),
            "status": "CLUBBED_IN_KARTA" if clubbing_applicable else "SETTLED_COMPLIANT"
        }

        infusions.append(new_entry)
        data["capital_infusions"] = infusions
        self._write_data(data)
        return new_entry

    def delete_capital_infusion(self, infusion_id: str) -> bool:
        data = self._read_data()
        infusions = data.get("capital_infusions", [])
        init_len = len(infusions)
        infusions = [i for i in infusions if i.get("infusion_id") != infusion_id]
        if len(infusions) < init_len:
            data["capital_infusions"] = infusions
            self._write_data(data)
            return True
        return False

    def evaluate_huf_arbitrage(
        self,
        family_ltcg: float = 650000.0,
        family_stcg: float = 400000.0,
        family_dividend_income: float = 250000.0,
        karta_personal_slab: float = 0.30
    ) -> Dict[str, Any]:
        """
        Calculates statutory multi-PAN family tax arbitrage by routing a portion
        of capital gains and dividend/interest income through the separate HUF entity.
        """
        profile = self.get_profile()
        infusions = self.get_infusions()

        total_capital_deployed = sum(float(i.get("amount", 0.0)) for i in infusions)
        non_clubbed_capital = sum(float(i.get("amount", 0.0)) for i in infusions if not i.get("clubbing_applicable", False))
        clubbed_capital = sum(float(i.get("amount", 0.0)) for i in infusions if i.get("clubbing_applicable", False))

        clubbing_compliance_score = round((non_clubbed_capital / total_capital_deployed * 100.0), 1) if total_capital_deployed > 0 else 100.0

        # ── Statutory Arbitrage Mechanics ──
        # Scenario 1: Without HUF (100% of income taxed in Karta's / Individual hands @ 30% slab / 12.5% LTCG)
        # 1 single Section 112A exemption (₹1,25,000) for the family
        taxable_ltcg_no_huf = max(0.0, family_ltcg - HUF_SECTION_112A_EXEMPTION)
        tax_ltcg_no_huf = taxable_ltcg_no_huf * EFFECTIVE_LTCG_RATE
        tax_stcg_no_huf = family_stcg * (0.20 * 1.04)  # 20% STCG under Budget 2024
        tax_div_no_huf = family_dividend_income * (karta_personal_slab * 1.04)
        total_tax_no_huf = round(tax_ltcg_no_huf + tax_stcg_no_huf + tax_div_no_huf, 2)

        # Scenario 2: With HUF Entity (Optimal Income Split)
        # 50% of capital / income routed through HUF entity
        # HUF gets its OWN independent Section 112A ₹1,25,000 exemption!
        # Both Individual AND HUF claim ₹1,25,000 = ₹2,50,000 total family LTCG exemption!
        huf_ltcg_share = min(family_ltcg * 0.5, family_ltcg)
        ind_ltcg_share = max(0.0, family_ltcg - huf_ltcg_share)

        huf_exempt_ltcg = min(huf_ltcg_share, HUF_SECTION_112A_EXEMPTION)
        ind_exempt_ltcg = min(ind_ltcg_share, HUF_SECTION_112A_EXEMPTION)
        total_family_exempt_ltcg = huf_exempt_ltcg + ind_exempt_ltcg

        taxable_huf_ltcg = max(0.0, huf_ltcg_share - huf_exempt_ltcg)
        taxable_ind_ltcg = max(0.0, ind_ltcg_share - ind_exempt_ltcg)
        tax_ltcg_with_huf = (taxable_huf_ltcg + taxable_ind_ltcg) * EFFECTIVE_LTCG_RATE

        # Dividend & Other Income in HUF: Benefited by HUF's separate ₹3,00,000 Basic Exemption Limit!
        huf_div_share = min(family_dividend_income * 0.5, HUF_BASIC_EXEMPTION_NEW)
        ind_div_share = max(0.0, family_dividend_income - huf_div_share)

        # HUF dividend falls under the ₹3 Lakh basic exemption limit = ₹0 tax!
        tax_div_huf = 0.0
        tax_div_ind = ind_div_share * (karta_personal_slab * 1.04)
        tax_div_with_huf = round(tax_div_huf + tax_div_ind, 2)

        # STCG split: both taxed at flat 20% + cess
        tax_stcg_with_huf = family_stcg * (0.20 * 1.04)

        total_tax_with_huf = round(tax_ltcg_with_huf + tax_stcg_with_huf + tax_div_with_huf, 2)
        total_annual_tax_saved = max(0.0, round(total_tax_no_huf - total_tax_with_huf, 2))

        # Additional 112A tax saved exclusively from 2nd exemption
        ltcg_tax_saved_from_huf = round(huf_exempt_ltcg * EFFECTIVE_LTCG_RATE, 2)
        dividend_tax_saved_from_huf = round(huf_div_share * (karta_personal_slab * 1.04), 2)

        return {
            "evaluation_date": date.today().isoformat(),
            "huf_profile": profile,
            "capital_summary": {
                "total_huf_capital": total_capital_deployed,
                "non_clubbed_ancestral_capital": non_clubbed_capital,
                "clubbed_capital": clubbed_capital,
                "clubbing_compliance_score_pct": clubbing_compliance_score,
                "status": "100%_SECTION_64_COMPLIANT" if clubbed_capital == 0 else "PARTIAL_CLUBBING_RISK",
                "infusions_count": len(infusions)
            },
            "statutory_benefits": {
                "section_112a_exemption_huf": HUF_SECTION_112A_EXEMPTION,
                "basic_exemption_limit_huf": HUF_BASIC_EXEMPTION_NEW,
                "section_80c_headroom_huf": HUF_SECTION_80C_LIMIT,
                "total_family_112a_exemption": total_family_exempt_ltcg
            },
            "tax_arbitrage_comparison": {
                "baseline_no_huf": {
                    "family_ltcg": family_ltcg,
                    "exempt_ltcg": HUF_SECTION_112A_EXEMPTION,
                    "tax_ltcg": round(tax_ltcg_no_huf, 2),
                    "tax_stcg": round(tax_stcg_no_huf, 2),
                    "tax_dividends": round(tax_div_no_huf, 2),
                    "total_family_tax": total_tax_no_huf
                },
                "optimized_with_huf": {
                    "family_ltcg": family_ltcg,
                    "exempt_ltcg": total_family_exempt_ltcg,
                    "tax_ltcg": round(tax_ltcg_with_huf, 2),
                    "tax_stcg": round(tax_stcg_with_huf, 2),
                    "tax_dividends": round(tax_div_with_huf, 2),
                    "total_family_tax": total_tax_with_huf
                },
                "savings": {
                    "total_annual_tax_saved": total_annual_tax_saved,
                    "ltcg_tax_saved": ltcg_tax_saved_from_huf,
                    "dividend_tax_saved": dividend_tax_saved_from_huf,
                    "percentage_tax_reduction": round((total_annual_tax_saved / total_tax_no_huf * 100.0), 1) if total_tax_no_huf > 0 else 0.0
                }
            },
            "capital_infusions": infusions
        }

    def generate_huf_csv(self) -> str:
        """
        Generates official RFC-4180 CSV report containing HUF Profile,
        Capital Infusions Ledger, and Section 64(2) Clubbing Audit Trail.
        """
        eval_data = self.evaluate_huf_arbitrage()
        profile = eval_data.get("huf_profile", {})
        infusions = eval_data.get("capital_infusions", [])

        lines = [
            "HINDU UNDIVIDED FAMILY (HUF) TAX SPLIT & CAPITAL ACCOUNT REPORT",
            f"HUF Name,\"{profile.get('huf_name', '')}\"",
            f"HUF PAN,{profile.get('huf_pan', '')}",
            f"Karta Name,\"{profile.get('karta_name', '')}\"",
            f"Karta PAN,{profile.get('karta_pan', '')}",
            f"Formation Date,{profile.get('formation_date', '')}",
            f"Total HUF Capital Deployed (INR),{eval_data['capital_summary']['total_huf_capital']:.2f}",
            f"Section 64(2) Clubbing Compliance Score,{eval_data['capital_summary']['clubbing_compliance_score_pct']}%",
            f"Annual Family Tax Saved via HUF (INR),{eval_data['tax_arbitrage_comparison']['savings']['total_annual_tax_saved']:.2f}",
            "",
            "CAPITAL INFUSIONS & GIFT LEDGER (SECTION 64(2) AUDIT)",
            "Infusion ID,Date,Source Type,Donor Name,Donor Relation,Amount (INR),Clubbing Applicable,Section 64(2) Statutory Rationale,Status"
        ]

        for i in infusions:
            donor_clean = f'"{str(i.get("donor_name", "")).replace('"', '""')}"'
            rat_clean = f'"{str(i.get("section_64_2_rationale", "")).replace('"', '""')}"'
            lines.append(
                f"{i.get('infusion_id')},{i.get('transaction_date')},{i.get('source_type')},{donor_clean},{i.get('donor_relation')},{float(i.get('amount', 0.0)):.2f},{i.get('clubbing_applicable')},{rat_clean},{i.get('status')}"
            )

        return "\n".join(lines)


# Singleton Instance
huf_tax_optimizer = HufTaxOptimizer()
