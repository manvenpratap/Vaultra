"""
Tax Deduction Optimizer & ELSS Rebalancer Engine
Manages statutory deductions under Section 80C, Section 80CCD(1B), and Section 80D.
Tracks 3-year mandatory ELSS lock-in schedules, calculates remaining deduction headroom,
recommends optimal Direct ELSS fund allocations, and compares Old vs New Regime (Sec 115BAC).
"""

import os
import json
import logging
from datetime import datetime, date, timedelta
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
DEDUCTIONS_FILE = os.path.join(DATA_DIR, "tax_deductions_ledger.json")

# Statutory Limits
LIMIT_80C = 150000.0          # ₹1.5 Lakh under Section 80C
LIMIT_80CCD_1B = 50000.0      # Additional ₹50,000 for NPS Tier 1
LIMIT_80D_SELF = 25000.0      # ₹25k for self/spouse/children (non-senior)
LIMIT_80D_PARENTS = 50000.0   # ₹50k for senior citizen parents
LIMIT_80D_TOTAL = 75000.0     # Combined self (25k) + parents (50k)
LIMIT_80D_PREVENTIVE = 5000.0 # Sub-limit for preventive checkups
STANDARD_DEDUCTION_OLD = 50000.0   # Old Regime Standard Deduction
STANDARD_DEDUCTION_NEW = 75000.0   # New Regime Standard Deduction (Budget 2024)

# Curated High-Performing Direct ELSS Schemes for Automated Allocation
CURATED_ELSS_SCHEMES: List[Dict[str, Any]] = [
    {
        "isin": "INF767K01037",
        "scheme_name": "Mirae Asset ELSS Tax Saver Fund - Direct Plan - Growth",
        "amc": "Mirae Asset Mutual Fund",
        "category": "Large & Mid Cap Blend",
        "cagr_3y": 17.4,
        "cagr_5y": 19.8,
        "expense_ratio_pct": 0.59,
        "aum_cr": 24800.0,
        "crisil_rank": "Rank 1",
        "min_sip": 500.0,
        "weight_pct": 40.0,
        "rationale": "Consistent blue-chip anchor with low expense ratio and 10-year track record across market cycles."
    },
    {
        "isin": "INF579M01AO0",
        "scheme_name": "Parag Parikh ELSS Tax Saver Fund - Direct Plan - Growth",
        "amc": "PPFAS Mutual Fund",
        "category": "Flexi-Cap Value Blend",
        "cagr_3y": 20.2,
        "cagr_5y": 21.2,
        "expense_ratio_pct": 0.62,
        "aum_cr": 4500.0,
        "crisil_rank": "Rank 1",
        "min_sip": 1000.0,
        "weight_pct": 35.0,
        "rationale": "High-conviction value approach with low portfolio churn and disciplined capital allocation."
    },
    {
        "isin": "INF966L01018",
        "scheme_name": "Quant ELSS Tax Saver Fund - Direct Plan - Growth",
        "amc": "Quant Mutual Fund",
        "category": "High Momentum / Dynamic Beta",
        "cagr_3y": 24.1,
        "cagr_5y": 26.4,
        "expense_ratio_pct": 0.77,
        "aum_cr": 11200.0,
        "crisil_rank": "Rank 2",
        "min_sip": 500.0,
        "weight_pct": 25.0,
        "rationale": "High-alpha momentum factor tilt providing superior returns during bull market expansions."
    }
]

# Sample ELSS Investment Lots for FY Lock-in Calendar
DEFAULT_ELSS_LOTS = [
    {
        "lot_id": "ELSS-LOT-001",
        "scheme_name": "Mirae Asset ELSS Tax Saver Fund - Direct Plan - Growth",
        "isin": "INF767K01037",
        "folio_number": "1049281/01",
        "purchase_date": "2022-03-15",
        "purchase_nav": 31.40,
        "units": 1592.35,
        "invested_amount": 50000.0,
        "current_nav": 48.65,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "lot_id": "ELSS-LOT-002",
        "scheme_name": "Parag Parikh ELSS Tax Saver Fund - Direct Plan - Growth",
        "isin": "INF579M01AO0",
        "folio_number": "2094812/02",
        "purchase_date": "2023-01-20",
        "purchase_nav": 22.10,
        "units": 1809.95,
        "invested_amount": 40000.0,
        "current_nav": 31.85,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "lot_id": "ELSS-LOT-003",
        "scheme_name": "Mirae Asset ELSS Tax Saver Fund - Direct Plan - Growth",
        "isin": "INF767K01037",
        "folio_number": "1049281/01",
        "purchase_date": "2024-03-28",
        "purchase_nav": 42.50,
        "units": 823.53,
        "invested_amount": 35000.0,
        "current_nav": 48.65,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "lot_id": "ELSS-LOT-004",
        "scheme_name": "Quant ELSS Tax Saver Fund - Direct Plan - Growth",
        "isin": "INF966L01018",
        "folio_number": "3194810/01",
        "purchase_date": "2024-10-15",
        "purchase_nav": 375.20,
        "units": 66.63,
        "invested_amount": 25000.0,
        "current_nav": 412.30,
        "account_id": "zerodha_LV5439",
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    }
]

# Default Non-ELSS Deduction Receipts
DEFAULT_DEDUCTIONS = [
    {
        "entry_id": "DED-001",
        "financial_year": "2024-25",
        "section": "80C",
        "category": "EPF",
        "description": "Statutory Employees' Provident Fund (Employee Contribution)",
        "amount": 48000.0,
        "institution": "EPFO India / Employer",
        "receipt_ref": "EPF-SAL-2024",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-002",
        "financial_year": "2024-25",
        "section": "80C",
        "category": "PPF",
        "description": "Public Provident Fund Annual Contribution",
        "amount": 25000.0,
        "institution": "State Bank of India (PPF A/C)",
        "receipt_ref": "PPF-SBI-09182",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-003",
        "financial_year": "2024-25",
        "section": "80C",
        "category": "LIFE_INSURANCE",
        "description": "Term Life Insurance Policy Premium (Sum Assured ₹2 Cr)",
        "amount": 16500.0,
        "institution": "HDFC Life Insurance Co Ltd",
        "receipt_ref": "POL-HDFC-991823",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-004",
        "financial_year": "2024-25",
        "section": "80CCD_1B",
        "category": "NPS_TIER_1",
        "description": "Voluntary NPS Tier-1 Contribution under Section 80CCD(1B)",
        "amount": 50000.0,
        "institution": "NSDL e-Governance / Protean",
        "receipt_ref": "PRAN-1100928192",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-005",
        "financial_year": "2024-25",
        "section": "80D",
        "category": "HEALTH_INSURANCE_SELF",
        "description": "Family Floater Health Insurance Policy (₹15L Base + ₹50L Super Top-up)",
        "amount": 22400.0,
        "institution": "Care Health Insurance Ltd",
        "receipt_ref": "CARE-HI-771829",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-006",
        "financial_year": "2024-25",
        "section": "80D",
        "category": "HEALTH_INSURANCE_PARENTS",
        "description": "Senior Citizen Parents Comprehensive Health Insurance (Age 64 & 62)",
        "amount": 42000.0,
        "institution": "Star Health & Allied Insurance",
        "receipt_ref": "STAR-SR-881923",
        "taxpayer_pan": "ABCDE1234F"
    },
    {
        "entry_id": "DED-007",
        "financial_year": "2024-25",
        "section": "80D",
        "category": "PREVENTIVE_CHECKUP",
        "description": "Annual Preventive Health Checkup Package",
        "amount": 5000.0,
        "institution": "Apollo Diagnostics",
        "receipt_ref": "APL-CHK-91823",
        "taxpayer_pan": "ABCDE1234F"
    }
]


import uuid

class TaxDeductionOptimizer:
    """
    Optimizes Section 80C, 80CCD(1B), and 80D tax deductions, tracks ELSS 3-year lock-in
    maturity dates, and advises on Old vs New Tax Regime optimization.
    """

    def __init__(self, data_path: Optional[str] = None, seed_defaults: bool = True):
        self.data_path = data_path or DEDUCTIONS_FILE
        self.seed_defaults = seed_defaults
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        os.makedirs(os.path.dirname(self.data_path), exist_ok=True)
        if not os.path.exists(self.data_path):
            initial_data = {
                "deductions": DEFAULT_DEDUCTIONS if self.seed_defaults else [],
                "elss_lots": DEFAULT_ELSS_LOTS if self.seed_defaults else []
            }
            try:
                with open(self.data_path, "w", encoding="utf-8") as f:
                    json.dump(initial_data, f, indent=2)
            except Exception as e:
                logger.error(f"Failed to create tax deductions storage: {e}")

    def _load_data(self) -> Dict[str, Any]:
        try:
            if os.path.exists(self.data_path):
                with open(self.data_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    return {
                        "deductions": data.get("deductions", []),
                        "elss_lots": data.get("elss_lots", [])
                    }
        except Exception as e:
            logger.error(f"Error loading tax deductions ledger: {e}")
        return {
            "deductions": DEFAULT_DEDUCTIONS if self.seed_defaults else [],
            "elss_lots": DEFAULT_ELSS_LOTS if self.seed_defaults else []
        }

    def _save_data(self, data: Dict[str, Any]) -> None:
        try:
            with open(self.data_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error saving tax deductions ledger: {e}")

    def get_elss_lockin_schedule(
        self,
        as_of_date: Optional[date] = None,
        taxpayer_pan: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Computes statutory 3-year lock-in schedules for every ELSS investment lot.
        Units are unlocked strictly on purchase_date + 3 years (1095 days).
        """
        ref_date = as_of_date or date.today()
        data = self._load_data()
        lots = data.get("elss_lots", [])

        if taxpayer_pan and taxpayer_pan != "ALL":
            lots = [l for l in lots if l.get("taxpayer_pan") == taxpayer_pan]

        schedule = []
        for lot in lots:
            p_date_str = lot.get("purchase_date", "2024-01-01")
            try:
                p_date = datetime.strptime(p_date_str, "%Y-%m-%d").date()
            except Exception:
                p_date = ref_date

            # Statutory 3-year lock-in (exact date 3 calendar years later)
            try:
                unlock_date = date(p_date.year + 3, p_date.month, p_date.day)
            except ValueError:
                # Handle leap year Feb 29
                unlock_date = date(p_date.year + 3, p_date.month, p_date.day - 1)

            days_held = (ref_date - p_date).days
            days_remaining = max(0, (unlock_date - ref_date).days)
            is_locked = ref_date < unlock_date

            units = float(lot.get("units", 0.0))
            p_nav = float(lot.get("purchase_nav", 0.0))
            c_nav = float(lot.get("current_nav", p_nav))
            invested = float(lot.get("invested_amount", units * p_nav))
            curr_val = round(units * c_nav, 2)
            pnl = round(curr_val - invested, 2)
            pnl_pct = round((pnl / invested * 100), 2) if invested > 0 else 0.0

            action_status = "LOCKED" if is_locked else "UNLOCKED_HARVEST_READY"
            recommendation = (
                f"Locked for {days_remaining} more days until {unlock_date.strftime('%d-%b-%Y')}."
                if is_locked
                else "Unlocked. Eligible for tax-free redemption under Section 112A's annual ₹1.25L exemption or switching to high-alpha Direct schemes."
            )

            schedule.append({
                "lot_id": str(lot.get("lot_id", "")),
                "scheme_name": str(lot.get("scheme_name", "")),
                "isin": str(lot.get("isin", "")),
                "folio_number": str(lot.get("folio_number", "")),
                "purchase_date": p_date.isoformat(),
                "unlock_date": unlock_date.isoformat(),
                "unlock_date_label": unlock_date.strftime("%d-%b-%Y"),
                "days_held": int(days_held),
                "days_remaining_in_lockin": int(days_remaining),
                "is_locked": bool(is_locked),
                "status": action_status,
                "recommendation": recommendation,
                "units": round(units, 3),
                "purchase_nav": p_nav,
                "current_nav": c_nav,
                "invested_amount": invested,
                "current_value": curr_val,
                "unrealized_pnl": pnl,
                "unrealized_pnl_pct": pnl_pct,
                "account_id": str(lot.get("account_id", "")),
                "taxpayer_pan": str(lot.get("taxpayer_pan", "")),
                "taxpayer_name": str(lot.get("taxpayer_name", ""))
            })

        # Sort by unlock_date ascending
        schedule.sort(key=lambda x: x["unlock_date"])
        return schedule

    def compute_tax_deduction_summary(
        self,
        financial_year: str = "2024-25",
        taxpayer_pan: Optional[str] = None,
        annual_gross_income: float = 1800000.0
    ) -> Dict[str, Any]:
        """
        Computes statutory deduction headroom for Section 80C, 80CCD(1B), and 80D,
        generates optimal Direct ELSS allocation, and analyzes Old vs New Regime tax impact.
        """
        data = self._load_data()
        all_deductions = data.get("deductions", [])
        
        # Filter by FY and PAN
        deductions = [d for d in all_deductions if d.get("financial_year") == financial_year]
        if taxpayer_pan and taxpayer_pan != "ALL":
            deductions = [d for d in deductions if d.get("taxpayer_pan") == taxpayer_pan]

        # Calculate ELSS investments made in this financial year
        elss_lots = self.get_elss_lockin_schedule(taxpayer_pan=taxpayer_pan)
        # Determine FY start and end dates
        try:
            start_yr = int(financial_year.split("-")[0])
            fy_start = date(start_yr, 4, 1)
            fy_end = date(start_yr + 1, 3, 31)
        except Exception:
            fy_start = date(2024, 4, 1)
            fy_end = date(2025, 3, 31)

        elss_in_fy = 0.0
        for l in elss_lots:
            p_dt = datetime.strptime(l["purchase_date"], "%Y-%m-%d").date()
            if fy_start <= p_dt <= fy_end:
                elss_in_fy += float(l["invested_amount"])

        # Aggregate deductions by category
        sec_80c_items = []
        sec_80c_total = elss_in_fy  # Include ELSS
        if elss_in_fy > 0:
            sec_80c_items.append({
                "category": "ELSS_MUTUAL_FUNDS",
                "label": "ELSS Mutual Funds (Statutory 3-Year Lock-in)",
                "amount": elss_in_fy,
                "verified": True
            })

        sec_80ccd1b_total = 0.0
        sec_80ccd1b_items = []

        sec_80d_self_total = 0.0
        sec_80d_parents_total = 0.0
        sec_80d_preventive_total = 0.0
        sec_80d_items = []

        for d in deductions:
            sec = str(d.get("section", "")).upper()
            cat = str(d.get("category", "")).upper()
            amt = float(d.get("amount", 0.0))

            if sec == "80C":
                sec_80c_total += amt
                sec_80c_items.append({
                    "entry_id": d.get("entry_id"),
                    "category": cat,
                    "label": d.get("description", cat),
                    "amount": amt,
                    "institution": d.get("institution", ""),
                    "receipt_ref": d.get("receipt_ref", "")
                })
            elif sec in ("80CCD_1B", "80CCD(1B)", "NPS"):
                sec_80ccd1b_total += amt
                sec_80ccd1b_items.append({
                    "entry_id": d.get("entry_id"),
                    "category": cat,
                    "label": d.get("description", cat),
                    "amount": amt,
                    "institution": d.get("institution", ""),
                    "receipt_ref": d.get("receipt_ref", "")
                })
            elif sec == "80D":
                if "SELF" in cat:
                    sec_80d_self_total += amt
                elif "PARENT" in cat:
                    sec_80d_parents_total += amt
                elif "PREVENTIVE" in cat:
                    sec_80d_preventive_total += amt

                sec_80d_items.append({
                    "entry_id": d.get("entry_id"),
                    "category": cat,
                    "label": d.get("description", cat),
                    "amount": amt,
                    "institution": d.get("institution", ""),
                    "receipt_ref": d.get("receipt_ref", "")
                })

        # Apply statutory caps
        sec_80c_allowed = min(LIMIT_80C, sec_80c_total)
        sec_80c_headroom = max(0.0, LIMIT_80C - sec_80c_allowed)
        sec_80c_pct = min(100.0, round((sec_80c_allowed / LIMIT_80C * 100), 1))

        sec_80ccd1b_allowed = min(LIMIT_80CCD_1B, sec_80ccd1b_total)
        sec_80ccd1b_headroom = max(0.0, LIMIT_80CCD_1B - sec_80ccd1b_allowed)

        # 80D caps: Self (25k), Parents (50k), Preventive checkup cap (5k)
        sec_80d_preventive_capped = min(LIMIT_80D_PREVENTIVE, sec_80d_preventive_total)
        sec_80d_self_allowed = min(LIMIT_80D_SELF, sec_80d_self_total + sec_80d_preventive_capped)
        sec_80d_parents_allowed = min(LIMIT_80D_PARENTS, sec_80d_parents_total)
        sec_80d_total_allowed = sec_80d_self_allowed + sec_80d_parents_allowed
        sec_80d_headroom = max(0.0, LIMIT_80D_TOTAL - sec_80d_total_allowed)
        sec_80d_pct = min(100.0, round((sec_80d_total_allowed / LIMIT_80D_TOTAL * 100), 1))

        total_statutory_deductions = sec_80c_allowed + sec_80ccd1b_allowed + sec_80d_total_allowed

        # ── Automated Direct ELSS Rebalance Allocations ──
        # If there is remaining 80C headroom, allocate across top curated schemes
        recommended_elss_allocations = []
        if sec_80c_headroom > 0:
            for s in CURATED_ELSS_SCHEMES:
                weight = float(s.get("weight_pct", 0.0)) / 100.0
                rec_amount = round(sec_80c_headroom * weight, 2)
                recommended_elss_allocations.append({
                    "isin": str(s.get("isin", "")),
                    "scheme_name": str(s.get("scheme_name", "")),
                    "amc": str(s.get("amc", "")),
                    "category": str(s.get("category", "")),
                    "weight_pct": float(s.get("weight_pct", 0.0)),
                    "recommended_lump_sum": rec_amount,
                    "recommended_monthly_sip": round(rec_amount / max(1, (12 - datetime.today().month if datetime.today().month <= 3 else 3)), 2),
                    "cagr_3y": float(s.get("cagr_3y", 0.0)),
                    "cagr_5y": float(s.get("cagr_5y", 0.0)),
                    "expense_ratio_pct": float(s.get("expense_ratio_pct", 0.0)),
                    "aum_cr": float(s.get("aum_cr", 0.0)),
                    "crisil_rank": str(s.get("crisil_rank", "")),
                    "rationale": str(s.get("rationale", ""))
                })

        # ── Old vs New Tax Regime Comparator (Sec 115BAC) ──
        # New Regime under Budget 2024: Standard deduction ₹75,000, revised slabs
        std_ded_new = STANDARD_DEDUCTION_NEW
        taxable_new = max(0.0, annual_gross_income - std_ded_new)
        tax_new = self._compute_new_regime_tax(taxable_new)

        # Old Regime: Standard deduction ₹50,000 + 80C + 80CCD(1B) + 80D
        std_ded_old = STANDARD_DEDUCTION_OLD
        total_ded_old = std_ded_old + total_statutory_deductions
        taxable_old = max(0.0, annual_gross_income - total_ded_old)
        tax_old = self._compute_old_regime_tax(taxable_old)

        tax_diff = round(tax_old - tax_new, 2)
        if tax_diff > 0:
            regime_verdict = "NEW_REGIME_BETTER"
            regime_headline = f"New Regime Saves ₹{abs(tax_diff):,.2f} in Taxes"
            regime_desc = "Even with current Section 80C & 80D deductions, the concessional slab rates under Section 115BAC yield lower tax liability."
        elif tax_diff < 0:
            regime_verdict = "OLD_REGIME_BETTER"
            regime_headline = f"Old Regime Saves ₹{abs(tax_diff):,.2f} in Taxes"
            regime_desc = f"Your Section 80C (₹{sec_80c_allowed:,.0f}), 80CCD(1B) (₹{sec_80ccd1b_allowed:,.0f}), and 80D (₹{sec_80d_total_allowed:,.0f}) deductions deliver a lower net tax liability than the New Regime."
        else:
            regime_verdict = "IDENTICAL"
            regime_headline = "Both Regimes Yield Identical Tax Liability"
            regime_desc = "Taxes payable under Old and New Regimes are equal at your current deduction level."

        # Compute break-even deductions needed to beat New Regime
        breakeven_deductions = self._calculate_breakeven_deductions(annual_gross_income, tax_new)

        return {
            "status": "SUCCESS",
            "financial_year": financial_year,
            "taxpayer_pan": taxpayer_pan or "ABCDE1234F",
            "annual_gross_income": annual_gross_income,
            "section_80c": {
                "max_limit": LIMIT_80C,
                "total_invested": round(sec_80c_total, 2),
                "statutory_allowed": round(sec_80c_allowed, 2),
                "remaining_headroom": round(sec_80c_headroom, 2),
                "compliance_pct": sec_80c_pct,
                "is_cap_exhausted": sec_80c_headroom == 0,
                "items": sec_80c_items
            },
            "section_80ccd_1b": {
                "max_limit": LIMIT_80CCD_1B,
                "total_invested": round(sec_80ccd1b_total, 2),
                "statutory_allowed": round(sec_80ccd1b_allowed, 2),
                "remaining_headroom": round(sec_80ccd1b_headroom, 2),
                "items": sec_80ccd1b_items
            },
            "section_80d": {
                "max_limit": LIMIT_80D_TOTAL,
                "self_family_allowed": round(sec_80d_self_allowed, 2),
                "parents_senior_allowed": round(sec_80d_parents_allowed, 2),
                "preventive_checkup_allowed": round(sec_80d_preventive_capped, 2),
                "statutory_allowed": round(sec_80d_total_allowed, 2),
                "remaining_headroom": round(sec_80d_headroom, 2),
                "compliance_pct": sec_80d_pct,
                "items": sec_80d_items
            },
            "total_deductions_claimed": round(total_statutory_deductions, 2),
            "recommended_elss_allocations": recommended_elss_allocations,
            "elss_lots": elss_lots,
            "regime_comparison": {
                "recommended_regime": regime_verdict,
                "headline": regime_headline,
                "description": regime_desc,
                "tax_savings_differential": abs(tax_diff),
                "old_regime": {
                    "standard_deduction": std_ded_old,
                    "section_80c_deduction": sec_80c_allowed,
                    "section_80ccd_1b_deduction": sec_80ccd1b_allowed,
                    "section_80d_deduction": sec_80d_total_allowed,
                    "total_deductions": total_ded_old,
                    "taxable_income": taxable_old,
                    "tax_payable": tax_old
                },
                "new_regime": {
                    "standard_deduction": std_ded_new,
                    "other_deductions": 0.0,
                    "total_deductions": std_ded_new,
                    "taxable_income": taxable_new,
                    "tax_payable": tax_new
                },
                "breakeven_deductions_needed_for_old": round(breakeven_deductions, 2)
            }
        }

    def add_deduction_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        """Adds a verified Section 80C, 80CCD, or 80D deduction entry."""
        data = self._load_data()
        deductions = data.get("deductions", [])

        entry_id = entry.get("entry_id") or f"DED-{uuid.uuid4().hex[:8].upper()}"
        new_entry = {
            "entry_id": entry_id,
            "financial_year": str(entry.get("financial_year", "2024-25")),
            "section": str(entry.get("section", "80C")).upper(),
            "category": str(entry.get("category", "PPF")).upper(),
            "description": str(entry.get("description", "")),
            "amount": float(entry.get("amount", 0.0)),
            "institution": str(entry.get("institution", "")),
            "receipt_ref": str(entry.get("receipt_ref", "")),
            "taxpayer_pan": str(entry.get("taxpayer_pan", "ABCDE1234F")),
            "created_at": datetime.now().isoformat()
        }

        deductions.append(new_entry)
        data["deductions"] = deductions
        self._save_data(data)
        return new_entry

    def delete_deduction_entry(self, entry_id: str) -> bool:
        """Deletes a deduction entry by ID."""
        data = self._load_data()
        deductions = data.get("deductions", [])
        initial_len = len(deductions)
        deductions = [d for d in deductions if str(d.get("entry_id")) != str(entry_id)]
        if len(deductions) < initial_len:
            data["deductions"] = deductions
            self._save_data(data)
            return True
        return False

    def _compute_new_regime_tax(self, taxable_income: float) -> float:
        """Computes income tax under Section 115BAC (Revised Budget 2024 slabs)."""
        if taxable_income <= 300000.0:
            return 0.0

        tax = 0.0
        # 3L - 7L @ 5%
        if taxable_income > 300000.0:
            chunk = min(400000.0, taxable_income - 300000.0)
            tax += chunk * 0.05
        # 7L - 10L @ 10%
        if taxable_income > 700000.0:
            chunk = min(300000.0, taxable_income - 700000.0)
            tax += chunk * 0.10
        # 10L - 12L @ 15%
        if taxable_income > 1000000.0:
            chunk = min(200000.0, taxable_income - 1000000.0)
            tax += chunk * 0.15
        # 12L - 15L @ 20%
        if taxable_income > 1200000.0:
            chunk = min(300000.0, taxable_income - 1200000.0)
            tax += chunk * 0.20
        # Above 15L @ 30%
        if taxable_income > 1500000.0:
            chunk = taxable_income - 1500000.0
            tax += chunk * 0.30

        # Section 87A rebate for income <= 7 Lakhs under New Regime
        if taxable_income <= 700000.0:
            tax = 0.0

        # 4% Health & Education Cess
        return round(tax * 1.04, 2)

    def _compute_old_regime_tax(self, taxable_income: float) -> float:
        """Computes income tax under Old Tax Regime slabs."""
        if taxable_income <= 250000.0:
            return 0.0

        tax = 0.0
        # 2.5L - 5L @ 5%
        if taxable_income > 250000.0:
            chunk = min(250000.0, taxable_income - 250000.0)
            tax += chunk * 0.05
        # 5L - 10L @ 20%
        if taxable_income > 500000.0:
            chunk = min(500000.0, taxable_income - 500000.0)
            tax += chunk * 0.20
        # Above 10L @ 30%
        if taxable_income > 1000000.0:
            chunk = taxable_income - 1000000.0
            tax += chunk * 0.30

        # Section 87A rebate for income <= 5 Lakhs under Old Regime (up to ₹12,500)
        if taxable_income <= 500000.0:
            tax = 0.0

        # 4% Health & Education Cess
        return round(tax * 1.04, 2)

    def _calculate_breakeven_deductions(self, gross_income: float, target_new_tax: float) -> float:
        """
        Estimates total deductions needed under Old Regime to match the New Regime tax.
        """
        # Binary search for deduction amount between 0 and 10 Lakhs
        low = 0.0
        high = min(gross_income, 1200000.0)
        ans = high
        for _ in range(25):
            mid = (low + high) / 2.0
            t_inc = max(0.0, gross_income - mid)
            old_t = self._compute_old_regime_tax(t_inc)
            if old_t <= target_new_tax:
                ans = mid
                high = mid
            else:
                low = mid
        return ans
