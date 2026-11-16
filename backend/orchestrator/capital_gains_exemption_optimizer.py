"""
Section 54F & Section 54EC Capital Gains Exemption & Real Estate Rollover Optimizer
Models statutory capital gains shelters under:
1. Section 54EC: ₹50 Lakh statutory cap into notified bonds (REC, PFC, NHAI, IRFC) with 5-year lock-in @ 5.25% p.a.
2. Section 54F: Proportionate LTCG exemption for reinvestment of net sales consideration into one residential house (Finance Act 2023 ₹10 Cr cap).
3. Capital Gains Account Scheme (CGAS 1988): Pre-ITR deadline deposit compliance (Account A / Account B) under Section 139(1).
4. Opportunity Cost & Terminal Wealth Analyzer: Pay 12.5% Tax & Equity Reinvest vs 54EC Bonds vs 54F Real Estate.
"""

import os
import json
import uuid
import logging
from datetime import datetime, date, timedelta
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
EXEMPTIONS_FILE = os.path.join(DATA_DIR, "capital_gains_exemptions.json")

# Statutory Limits & Constants
LIMIT_54EC_ANNUAL_CAP = 5000000.0   # ₹50,00,000 maximum per financial year across all bonds
LIMIT_54F_BUDGET_2023_CAP = 100000000.0  # ₹10 Crore maximum eligible cost of new residential house (Finance Act 2023)
SECTION_54EC_COUPON_RATE = 0.0525   # 5.25% p.a. statutory coupon on 54EC bonds
SECTION_54EC_LOCKIN_YEARS = 5       # 5 years mandatory lock-in
SECTION_54F_LOCKIN_YEARS = 3        # 3 years lock-in for new residential house
LTCG_EQUITY_TAX_RATE = 0.125        # 12.5% LTCG under Union Budget 2024
CESS_RATE = 0.04                    # 4% Health & Education Cess
EFFECTIVE_LTCG_RATE = LTCG_EQUITY_TAX_RATE * (1.0 + CESS_RATE)  # 13.0%

# Curated Notified 54EC Bond Issuers
NOTIFIED_54EC_ISSUERS = [
    {
        "issuer_code": "REC",
        "name": "Rural Electrification Corporation (REC 54EC Capital Gains Bonds)",
        "rating": "CRISIL AAA / ICRA AAA (Highest Safety)",
        "coupon_pct": 5.25,
        "tenure_years": 5,
        "interest_frequency": "Annual (Every 30th June)",
        "min_investment": 10000.0,
        "max_investment": 5000000.0,
        "application_mode": "Online Demat / Physical via HDFC/ICICI/SBI"
    },
    {
        "issuer_code": "PFC",
        "name": "Power Finance Corporation (PFC 54EC Capital Gains Bonds)",
        "rating": "CRISIL AAA / CARE AAA",
        "coupon_pct": 5.25,
        "tenure_years": 5,
        "interest_frequency": "Annual (Every 31st July)",
        "min_investment": 10000.0,
        "max_investment": 5000000.0,
        "application_mode": "Online Demat / Physical via Authorized Banks"
    },
    {
        "issuer_code": "NHAI",
        "name": "National Highways Authority of India (NHAI 54EC Bonds)",
        "rating": "CRISIL AAA / IND AAA",
        "coupon_pct": 5.25,
        "tenure_years": 5,
        "interest_frequency": "Annual (Every 31st March)",
        "min_investment": 10000.0,
        "max_investment": 5000000.0,
        "application_mode": "Physical / Demat via Designated Bank Branches"
    },
    {
        "issuer_code": "IRFC",
        "name": "Indian Railway Finance Corporation (IRFC 54EC Bonds)",
        "rating": "CRISIL AAA / ICRA AAA",
        "coupon_pct": 5.25,
        "tenure_years": 5,
        "interest_frequency": "Annual (Every 15th October)",
        "min_investment": 10000.0,
        "max_investment": 5000000.0,
        "application_mode": "Online / Physical"
    }
]


class CapitalGainsExemptionOptimizer:
    """
    Evaluates Section 54EC and Section 54F capital gains shelter headroom,
    tracks CGAS 1988 escrow deposit compliance deadlines, and computes
    multi-horizon opportunity cost comparisons.
    """

    def __init__(self, data_file: str = EXEMPTIONS_FILE):
        self.data_file = data_file
        self._ensure_file()

    def _ensure_file(self):
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        if not os.path.exists(self.data_file) or os.path.getsize(self.data_file) == 0:
            initial_data = {
                "version": "1.0",
                "last_updated": datetime.now().isoformat(),
                "entries": [
                    {
                        "entry_id": "EX-54EC-001",
                        "section": "54EC",
                        "taxpayer_pan": "ABCDE1234F",
                        "issuer_code": "REC",
                        "issuer_name": "Rural Electrification Corporation (REC 54EC Bonds)",
                        "investment_amount": 2500000.0,
                        "investment_date": "2024-08-15",
                        "lockin_maturity_date": "2029-08-15",
                        "coupon_rate_pct": 5.25,
                        "annual_interest": 131250.0,
                        "folio_or_cert_no": "REC-54EC-88392",
                        "depository_mode": "DEMAT",
                        "notes": "Allocated from Long-Term Capital Gains on Commercial Land sale",
                        "status": "ACTIVE_LOCKED"
                    },
                    {
                        "entry_id": "EX-54F-001",
                        "section": "54F",
                        "taxpayer_pan": "ABCDE1234F",
                        "property_title": "Residential Villa #42, Sobha Dream Acres, Bengaluru",
                        "acquisition_type": "PURCHASE",
                        "investment_amount": 18500000.0,
                        "investment_date": "2024-11-01",
                        "lockin_maturity_date": "2027-11-01",
                        "seller_or_builder": "Sobha Developers Ltd",
                        "rera_reg_no": "PRM/KA/RERA/1251/446/PR/170915/000155",
                        "notes": "Reinvestment of equity mutual fund redemption proceeds under Section 54F",
                        "status": "ACQUIRED_LOCKED"
                    },
                    {
                        "entry_id": "EX-CGAS-001",
                        "section": "CGAS_1988",
                        "taxpayer_pan": "ABCDE1234F",
                        "bank_name": "State Bank of India",
                        "branch_name": "Indiranagar Branch, Bengaluru",
                        "account_type": "TYPE_B_TERM_DEPOSIT",
                        "account_number": "39485729103",
                        "deposit_amount": 3500000.0,
                        "deposit_date": "2024-07-20",
                        "statutory_due_date": "2024-07-31",
                        "utilization_deadline": "2027-07-20",
                        "amount_utilized": 1000000.0,
                        "notes": "CGAS Account B for pending residential flat construction",
                        "status": "PARTIALLY_UTILIZED"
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
            logger.error(f"Error reading exemptions file {self.data_file}: {e}")
            return {"version": "1.0", "entries": []}

    def _write_data(self, data: Dict[str, Any]):
        data["last_updated"] = datetime.now().isoformat()
        with open(self.data_file, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def get_entries(self, section: Optional[str] = None, taxpayer_pan: Optional[str] = None) -> List[Dict[str, Any]]:
        raw = self._read_data()
        entries = raw.get("entries", [])
        if section and section != "ALL":
            entries = [e for e in entries if e.get("section") == section]
        if taxpayer_pan and taxpayer_pan != "ALL":
            entries = [e for e in entries if e.get("taxpayer_pan") == taxpayer_pan]
        return entries

    def add_entry(self, entry_payload: Dict[str, Any]) -> Dict[str, Any]:
        raw = self._read_data()
        entries = raw.get("entries", [])

        section = entry_payload.get("section", "54EC")
        amount = float(entry_payload.get("investment_amount") or entry_payload.get("deposit_amount", 0.0))
        inv_date_str = entry_payload.get("investment_date") or entry_payload.get("deposit_date") or date.today().isoformat()

        # Date calculations
        try:
            inv_d = datetime.strptime(inv_date_str[:10], "%Y-%m-%d").date()
        except Exception:
            inv_d = date.today()

        entry_id = f"EX-{section[:4]}-{uuid.uuid4().hex[:6].upper()}"

        new_entry: Dict[str, Any] = {
            "entry_id": entry_id,
            "section": section,
            "taxpayer_pan": entry_payload.get("taxpayer_pan", "ABCDE1234F"),
            "investment_amount": amount,
            "investment_date": inv_d.isoformat(),
            "notes": entry_payload.get("notes", ""),
            "status": "ACTIVE_LOCKED"
        }

        if section == "54EC":
            # Cap check: Ensure taxpayer doesn't exceed ₹50 Lakh in active investments for the FY
            existing_54ec = sum(
                float(e.get("investment_amount", 0.0))
                for e in entries
                if e.get("section") == "54EC" and e.get("status") != "CANCELLED"
            )
            if existing_54ec + amount > LIMIT_54EC_ANNUAL_CAP:
                allowed = max(0.0, LIMIT_54EC_ANNUAL_CAP - existing_54ec)
                raise ValueError(
                    f"Section 54EC statutory annual limit is ₹50 Lakh. Current active: ₹{existing_54ec:,.2f}. Max headroom available: ₹{allowed:,.2f}"
                )

            lockin_d = inv_d + timedelta(days=365 * SECTION_54EC_LOCKIN_YEARS + 1)
            new_entry.update({
                "issuer_code": entry_payload.get("issuer_code", "REC"),
                "issuer_name": entry_payload.get("issuer_name", "Rural Electrification Corporation (REC 54EC Bonds)"),
                "lockin_maturity_date": lockin_d.isoformat(),
                "coupon_rate_pct": SECTION_54EC_COUPON_RATE * 100.0,
                "annual_interest": round(amount * SECTION_54EC_COUPON_RATE, 2),
                "folio_or_cert_no": entry_payload.get("folio_or_cert_no", f"CERT-{uuid.uuid4().hex[:6].upper()}"),
                "depository_mode": entry_payload.get("depository_mode", "DEMAT")
            })

        elif section == "54F":
            lockin_d = inv_d + timedelta(days=365 * SECTION_54F_LOCKIN_YEARS + 1)
            new_entry.update({
                "property_title": entry_payload.get("property_title", "Residential Property"),
                "acquisition_type": entry_payload.get("acquisition_type", "PURCHASE"),
                "lockin_maturity_date": lockin_d.isoformat(),
                "seller_or_builder": entry_payload.get("seller_or_builder", ""),
                "rera_reg_no": entry_payload.get("rera_reg_no", ""),
                "status": "ACQUIRED_LOCKED"
            })

        elif section == "CGAS_1988":
            account_type = entry_payload.get("account_type", "TYPE_B_TERM_DEPOSIT")
            # 3 years utilization deadline from transfer/deposit date
            deadline_d = inv_d + timedelta(days=365 * 3)
            # Default statutory filing due date (31st July of the Assessment Year)
            statutory_due_date = date(inv_d.year if inv_d.month < 8 else inv_d.year + 1, 7, 31).isoformat()
            new_entry.update({
                "bank_name": entry_payload.get("bank_name", "State Bank of India"),
                "branch_name": entry_payload.get("branch_name", "Main Branch"),
                "account_type": account_type,
                "account_number": entry_payload.get("account_number", f"CGAS-{uuid.uuid4().hex[:8].upper()}"),
                "deposit_amount": amount,
                "deposit_date": inv_d.isoformat(),
                "statutory_due_date": statutory_due_date,
                "utilization_deadline": deadline_d.isoformat(),
                "amount_utilized": float(entry_payload.get("amount_utilized", 0.0)),
                "status": "DEPOSITED"
            })

        entries.append(new_entry)
        raw["entries"] = entries
        self._write_data(raw)
        return new_entry

    def delete_entry(self, entry_id: str) -> bool:
        raw = self._read_data()
        entries = raw.get("entries", [])
        initial_len = len(entries)
        entries = [e for e in entries if e.get("entry_id") != entry_id]
        if len(entries) < initial_len:
            raw["entries"] = entries
            self._write_data(raw)
            return True
        return False

    def evaluate_exemptions(
        self,
        long_term_capital_gains: float = 8500000.0,
        net_sales_consideration: float = 24000000.0,
        taxpayer_pan: str = "ALL"
    ) -> Dict[str, Any]:
        """
        Evaluates Section 54EC and Section 54F statutory exemptions against
        user-defined or portfolio-derived capital gains and net sales consideration.
        """
        entries = self.get_entries(taxpayer_pan=taxpayer_pan)

        # ── 1. Section 54EC Bond Evaluation ──
        active_54ec_entries = [e for e in entries if e.get("section") == "54EC" and e.get("status") != "CANCELLED"]
        invested_54ec_total = sum(float(e.get("investment_amount", 0.0)) for e in active_54ec_entries)
        headroom_54ec = max(0.0, LIMIT_54EC_ANNUAL_CAP - invested_54ec_total)

        # Section 54EC exemption cannot exceed ₹50L or total LTCG
        exempt_54ec = min(invested_54ec_total, long_term_capital_gains, LIMIT_54EC_ANNUAL_CAP)
        tax_saved_54ec = round(exempt_54ec * EFFECTIVE_LTCG_RATE, 2)
        annual_54ec_interest = sum(float(e.get("annual_interest", 0.0)) for e in active_54ec_entries)

        # ── 2. Section 54F Residential House Reinvestment Evaluation ──
        active_54f_entries = [e for e in entries if e.get("section") == "54F" and e.get("status") != "CANCELLED"]
        invested_54f_total = sum(float(e.get("investment_amount", 0.0)) for e in active_54f_entries)

        # Also add unutilized CGAS deposits as eligible 54F reinvestment
        cgas_entries = [e for e in entries if e.get("section") == "CGAS_1988" and e.get("status") != "CANCELLED"]
        cgas_total_deposited = sum(float(e.get("deposit_amount", 0.0)) for e in cgas_entries)
        cgas_total_utilized = sum(float(e.get("amount_utilized", 0.0)) for e in cgas_entries)
        cgas_balance = max(0.0, cgas_total_deposited - cgas_total_utilized)

        # Total cost of new house for 54F (actual spent + deposited in CGAS)
        effective_cost_new_house = invested_54f_total + cgas_balance

        # Finance Act 2023 cap: Maximum eligible cost of new house is ₹10 Crore
        capped_cost_new_house = min(effective_cost_new_house, LIMIT_54F_BUDGET_2023_CAP)

        # Remaining LTCG after Section 54EC deduction
        ltcg_for_54f = max(0.0, long_term_capital_gains - exempt_54ec)

        # Section 54F statutory proportion formula:
        # Exemption = LTCG * (Cost of New House / Net Consideration)
        if net_sales_consideration > 0 and ltcg_for_54f > 0:
            if capped_cost_new_house >= net_sales_consideration:
                exempt_54f = ltcg_for_54f
                reinvestment_ratio_pct = 100.0
            else:
                ratio = capped_cost_new_house / net_sales_consideration
                exempt_54f = round(ltcg_for_54f * ratio, 2)
                reinvestment_ratio_pct = round(ratio * 100.0, 2)
        else:
            exempt_54f = 0.0
            reinvestment_ratio_pct = 0.0

        tax_saved_54f = round(exempt_54f * EFFECTIVE_LTCG_RATE, 2)

        # ── 3. Net Tax Liability & Residual Capital Gain ──
        total_exempt_ltcg = min(long_term_capital_gains, exempt_54ec + exempt_54f)
        net_taxable_ltcg = max(0.0, long_term_capital_gains - total_exempt_ltcg)
        net_ltcg_tax_payable = round(net_taxable_ltcg * EFFECTIVE_LTCG_RATE, 2)
        total_tax_saved = round(total_exempt_ltcg * EFFECTIVE_LTCG_RATE, 2)

        # Baseline tax without any exemptions
        baseline_tax = round(long_term_capital_gains * EFFECTIVE_LTCG_RATE, 2)

        # ── 4. CGAS Deposit Deadlines & Compliance Status ──
        today = date.today()
        cgas_items = []
        for c in cgas_entries:
            try:
                deadline_str = str(c.get("utilization_deadline") or "")[:10]
                deadline_d = datetime.strptime(deadline_str, "%Y-%m-%d").date()
                days_left = (deadline_d - today).days
            except Exception:
                days_left = 0

            cgas_items.append({
                **c,
                "days_remaining_to_utilize": max(0, days_left),
                "is_expired": days_left < 0
            })

        # ── 5. Multi-Horizon Opportunity Cost & Terminal Wealth Analysis ──
        comparison = self._compute_opportunity_cost(
            long_term_capital_gains=long_term_capital_gains,
            net_sales_consideration=net_sales_consideration,
            exempt_54ec=exempt_54ec,
            exempt_54f=exempt_54f
        )

        return {
            "evaluation_date": today.isoformat(),
            "inputs": {
                "long_term_capital_gains": long_term_capital_gains,
                "net_sales_consideration": net_sales_consideration,
                "effective_ltcg_tax_rate_pct": round(EFFECTIVE_LTCG_RATE * 100.0, 2),
                "baseline_tax_liability": baseline_tax
            },
            "section_54ec": {
                "statutory_cap": LIMIT_54EC_ANNUAL_CAP,
                "invested_amount": invested_54ec_total,
                "remaining_headroom": headroom_54ec,
                "exempt_capital_gain": exempt_54ec,
                "tax_saved": tax_saved_54ec,
                "annual_coupon_income": annual_54ec_interest,
                "coupon_rate_pct": SECTION_54EC_COUPON_RATE * 100.0,
                "active_bonds_count": len(active_54ec_entries),
                "notified_issuers": NOTIFIED_54EC_ISSUERS
            },
            "section_54f": {
                "statutory_budget_2023_cap": LIMIT_54F_BUDGET_2023_CAP,
                "invested_in_property": invested_54f_total,
                "cgas_escrow_balance": cgas_balance,
                "effective_total_cost_new_house": effective_cost_new_house,
                "capped_cost_new_house": capped_cost_new_house,
                "reinvestment_ratio_pct": reinvestment_ratio_pct,
                "exempt_capital_gain": exempt_54f,
                "tax_saved": tax_saved_54f,
                "active_properties_count": len(active_54f_entries)
            },
            "cgas_1988": {
                "total_deposited": cgas_total_deposited,
                "total_utilized": cgas_total_utilized,
                "unutilized_balance": cgas_balance,
                "accounts_count": len(cgas_items),
                "entries": cgas_items
            },
            "summary": {
                "gross_ltcg": long_term_capital_gains,
                "total_exempt_ltcg": total_exempt_ltcg,
                "net_taxable_ltcg": net_taxable_ltcg,
                "baseline_tax": baseline_tax,
                "net_tax_payable": net_ltcg_tax_payable,
                "total_tax_saved": total_tax_saved,
                "effective_tax_relief_pct": round((total_tax_saved / baseline_tax * 100.0), 2) if baseline_tax > 0 else 0.0
            },
            "opportunity_cost_comparison": comparison,
            "entries": entries
        }

    def _compute_opportunity_cost(
        self,
        long_term_capital_gains: float,
        net_sales_consideration: float,
        exempt_54ec: float,
        exempt_54f: float,
        equity_cagr: float = 0.12,
        real_estate_cagr: float = 0.08,
        rental_yield: float = 0.025,
        investor_slab_rate: float = 0.30
    ) -> Dict[str, Any]:
        """
        Computes 3-way 5-year and 10-year terminal wealth projections:
        - Strategy A: Pay 12.5% LTCG tax now, deploy net in Equity Index (12% CAGR)
        - Strategy B: Max Section 54EC Bonds (₹50L @ 5.25% p.a.), deploy remainder in Equity
        - Strategy C: Full Section 54F Residential Property Rollover (8% appreciation + 2.5% rental yield, 0 tax)
        """
        # 1. Strategy A: Pay Full Tax & Reinvest Net in Equity
        tax_a = long_term_capital_gains * EFFECTIVE_LTCG_RATE
        capital_deployed_a = max(0.0, net_sales_consideration - tax_a)
        val_5y_a = round(capital_deployed_a * ((1.0 + equity_cagr) ** 5), 2)
        val_10y_a = round(capital_deployed_a * ((1.0 + equity_cagr) ** 10), 2)

        # 2. Strategy B: 54EC Bonds (up to ₹50L or LTCG) + Equity Reinvestment
        bond_amt_b = min(LIMIT_54EC_ANNUAL_CAP, long_term_capital_gains, net_sales_consideration)
        remaining_ltcg_b = max(0.0, long_term_capital_gains - bond_amt_b)
        tax_b = remaining_ltcg_b * EFFECTIVE_LTCG_RATE
        equity_deployed_b = max(0.0, (net_sales_consideration - bond_amt_b) - tax_b)

        # 54EC coupon post-tax: 5.25% * (1 - 30% slab * 1.04)
        post_tax_coupon = SECTION_54EC_COUPON_RATE * (1.0 - investor_slab_rate * 1.04)
        bond_terminal_5y = bond_amt_b * ((1.0 + post_tax_coupon) ** 5)
        # After 5 years, bond principal matures and gets redeployed into equity for remaining 5 years
        bond_terminal_10y = bond_terminal_5y * ((1.0 + equity_cagr) ** 5)

        equity_5y_b = equity_deployed_b * ((1.0 + equity_cagr) ** 5)
        equity_10y_b = equity_deployed_b * ((1.0 + equity_cagr) ** 10)

        val_5y_b = round(bond_terminal_5y + equity_5y_b, 2)
        val_10y_b = round(bond_terminal_10y + equity_10y_b, 2)

        # 3. Strategy C: Section 54F Real Estate Rollover
        # Total return = real estate CAGR (8%) + net rental yield (2.5%) = 10.5%
        combined_re_cagr = real_estate_cagr + rental_yield
        val_5y_c = round(net_sales_consideration * ((1.0 + combined_re_cagr) ** 5), 2)
        val_10y_c = round(net_sales_consideration * ((1.0 + combined_re_cagr) ** 10), 2)

        return {
            "assumptions": {
                "equity_expected_cagr_pct": round(equity_cagr * 100.0, 1),
                "bond_coupon_pre_tax_pct": round(SECTION_54EC_COUPON_RATE * 100.0, 2),
                "bond_coupon_post_tax_pct": round(post_tax_coupon * 100.0, 2),
                "real_estate_appreciation_cagr_pct": round(real_estate_cagr * 100.0, 1),
                "net_rental_yield_pct": round(rental_yield * 100.0, 1),
                "combined_real_estate_return_pct": round(combined_re_cagr * 100.0, 1),
                "investor_tax_slab_pct": round(investor_slab_rate * 100.0, 1)
            },
            "strategies": [
                {
                    "strategy_id": "STRAT_A_PAY_TAX_EQUITY",
                    "title": "Strategy A: Pay 12.5% LTCG Tax & Reinvest in Equity",
                    "tax_paid_upfront": round(tax_a, 2),
                    "capital_deployed": round(capital_deployed_a, 2),
                    "wealth_5y": val_5y_a,
                    "wealth_10y": val_10y_a,
                    "pros": "100% liquid; avoids 5-year lock-in; highest long-term historical compounding (12% CAGR).",
                    "cons": f"Instant statutory tax leak of ₹{tax_a:,.2f} upfront."
                },
                {
                    "strategy_id": "STRAT_B_54EC_BONDS",
                    "title": "Strategy B: Section 54EC Bonds (₹50L Max) + Equity Balance",
                    "tax_paid_upfront": round(tax_b, 2),
                    "capital_deployed": round(net_sales_consideration - tax_b, 2),
                    "wealth_5y": val_5y_b,
                    "wealth_10y": val_10y_b,
                    "pros": f"Safeguards ₹50L capital with CRISIL AAA guarantee; saves up to ₹{round(bond_amt_b * EFFECTIVE_LTCG_RATE, 2):,.2f} tax.",
                    "cons": "5-year strict illiquidity; coupon interest (5.25%) is fully taxable at slab rate."
                },
                {
                    "strategy_id": "STRAT_C_54F_REAL_ESTATE",
                    "title": "Strategy C: Section 54F Real Estate Rollover",
                    "tax_paid_upfront": 0.0,
                    "capital_deployed": round(net_sales_consideration, 2),
                    "wealth_5y": val_5y_c,
                    "wealth_10y": val_10y_c,
                    "pros": "100% tax shelter (₹0 upfront tax); hard asset protection with inflation hedge & rental income.",
                    "cons": "Heavy illiquidity; stamp duty (5-7%) and maintenance drag; 3-year lock-in restriction on sale."
                }
            ]
        }

    def generate_csv_report(self, taxpayer_pan: str = "ALL") -> str:
        """
        Generates official RFC-4180 CSV report containing active Section 54EC,
        Section 54F, and CGAS 1988 exemption schedules for tax audit filing.
        """
        entries = self.get_entries(taxpayer_pan=taxpayer_pan)
        lines = [
            "Entry ID,Section,PAN,Asset/Issuer/Bank,Investment/Deposit Amount (INR),Transaction Date,Lock-in/Utilization Deadline,Status,Annual Coupon/Yield %,Tax Saved @ 13%,Notes"
        ]

        for e in entries:
            sec = e.get("section", "")
            amt = float(e.get("investment_amount") or e.get("deposit_amount", 0.0))
            tax_saved = round(amt * EFFECTIVE_LTCG_RATE, 2)
            identifier = e.get("issuer_name") or e.get("property_title") or f"{e.get('bank_name')} ({e.get('account_type')})"
            identifier_clean = f'"{identifier.replace('"', '""')}"'
            notes_clean = f'"{str(e.get("notes", "")).replace('"', '""')}"'
            deadline = e.get("lockin_maturity_date") or e.get("utilization_deadline") or ""
            coupon = e.get("coupon_rate_pct", 0.0)

            lines.append(
                f"{e.get('entry_id')},{sec},{e.get('taxpayer_pan')},{identifier_clean},{amt:.2f},{e.get('investment_date') or e.get('deposit_date')},{deadline},{e.get('status')},{coupon},{tax_saved:.2f},{notes_clean}"
            )

        return "\n".join(lines)


# Singleton Instance
capital_gains_exemption_optimizer = CapitalGainsExemptionOptimizer()
