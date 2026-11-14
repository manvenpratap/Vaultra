"""
Corporate Action & Share Buyback Tender Arbitrage Engine
Union Budget 2024 Section 115QA & Section 2(22)(f) Ready.

Calculates Retail (<= ₹2 Lakh) vs General entitlement ratios,
evaluates post-Oct 1, 2024 deemed dividend taxation vs created capital loss tax shields,
and provides multi-account family PAN allocation recommendations to maximize retail acceptance.
"""

import os
import json
import logging
from datetime import datetime, date
from typing import Dict, List, Any, Optional

logger = logging.getLogger(__name__)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
BUYBACKS_FILE = os.path.join(DATA_DIR, "corporate_actions_buybacks.json")

# SEBI Statutory Limit for Retail Shareholder Category
SEBI_RETAIL_CATEGORY_MAX_VALUE = 200000.0  # ₹2,00,000 holding value on Record Date

# Curated Indian Corporate Share Buybacks (Active & Benchmark Trackers)
DEFAULT_BUYBACK_OFFERS = [
    {
        "buyback_id": "BB-TCS-2024",
        "symbol": "TCS",
        "company_name": "Tata Consultancy Services Ltd",
        "isin": "INE467B01029",
        "buyback_type": "TENDER_OFFER",
        "issue_size_cr": 17000.0,
        "shares_to_buyback": 40963855,
        "buyback_price": 4150.0,
        "current_market_price": 3520.0,
        "spread_pct": 17.9,
        "record_date": "2024-11-25",
        "tender_start_date": "2024-12-01",
        "tender_end_date": "2024-12-15",
        "status": "ACTIVE_OPEN",
        "estimated_retail_acceptance_ratio_pct": 65.0,
        "estimated_general_acceptance_ratio_pct": 12.5,
        "retail_reserve_pct": 15.0,
        "post_oct2024_tax_regime": True,
        "settlement_date": "2024-12-20",
        "rationale": "High spread premium (17.9%) with strong historical retail acceptance (~65-70%) due to unparticipating retail base."
    },
    {
        "buyback_id": "BB-BAJAJ-2024",
        "symbol": "BAJAJ-AUTO",
        "company_name": "Bajaj Auto Ltd",
        "isin": "INE917I01012",
        "buyback_type": "TENDER_OFFER",
        "issue_size_cr": 4000.0,
        "shares_to_buyback": 4000000,
        "buyback_price": 10000.0,
        "current_market_price": 8650.0,
        "spread_pct": 15.6,
        "record_date": "2024-02-29",
        "tender_start_date": "2024-03-06",
        "tender_end_date": "2024-03-13",
        "status": "COMPLETED_SETTLED",
        "estimated_retail_acceptance_ratio_pct": 55.0,
        "estimated_general_acceptance_ratio_pct": 14.0,
        "retail_reserve_pct": 15.0,
        "post_oct2024_tax_regime": False,
        "settlement_date": "2024-03-20",
        "rationale": "Pre-October 2024 buyback settled 100% tax-free under Section 10(34A)."
    },
    {
        "buyback_id": "BB-ANAND-2024",
        "symbol": "ANANDRATHI",
        "company_name": "Anand Rathi Wealth Ltd",
        "isin": "INE463V01026",
        "buyback_type": "TENDER_OFFER",
        "issue_size_cr": 164.65,
        "shares_to_buyback": 370000,
        "buyback_price": 4450.0,
        "current_market_price": 3800.0,
        "spread_pct": 17.1,
        "record_date": "2024-10-18",
        "tender_start_date": "2024-10-24",
        "tender_end_date": "2024-10-31",
        "status": "COMPLETED_SETTLED",
        "estimated_retail_acceptance_ratio_pct": 75.0,
        "estimated_general_acceptance_ratio_pct": 18.0,
        "retail_reserve_pct": 15.0,
        "post_oct2024_tax_regime": True,
        "settlement_date": "2024-11-08",
        "rationale": "First major wealth management buyback under post-Oct 2024 deemed dividend tax rules."
    },
    {
        "buyback_id": "BB-WIPRO-2024",
        "symbol": "WIPRO",
        "company_name": "Wipro Ltd",
        "isin": "INE075A01022",
        "buyback_type": "TENDER_OFFER",
        "issue_size_cr": 12000.0,
        "shares_to_buyback": 269662921,
        "buyback_price": 445.0,
        "current_market_price": 390.0,
        "spread_pct": 14.1,
        "record_date": "2024-06-16",
        "tender_start_date": "2024-06-22",
        "tender_end_date": "2024-06-30",
        "status": "COMPLETED_SETTLED",
        "estimated_retail_acceptance_ratio_pct": 82.0,
        "estimated_general_acceptance_ratio_pct": 22.0,
        "retail_reserve_pct": 15.0,
        "post_oct2024_tax_regime": False,
        "settlement_date": "2024-07-08",
        "rationale": "Massive retail acceptance ratio (82%) generating consistent low-risk arbitrage yields."
    },
    {
        "buyback_id": "BB-INFY-2024",
        "symbol": "INFY",
        "company_name": "Infosys Ltd",
        "isin": "INE009A01021",
        "buyback_type": "TENDER_OFFER",
        "issue_size_cr": 9300.0,
        "shares_to_buyback": 50270270,
        "buyback_price": 1850.0,
        "current_market_price": 1540.0,
        "spread_pct": 20.1,
        "record_date": "2024-12-10",
        "tender_start_date": "2024-12-18",
        "tender_end_date": "2024-12-28",
        "status": "UPCOMING_ANNOUNCED",
        "estimated_retail_acceptance_ratio_pct": 70.0,
        "estimated_general_acceptance_ratio_pct": 15.0,
        "retail_reserve_pct": 15.0,
        "post_oct2024_tax_regime": True,
        "settlement_date": "2025-01-05",
        "rationale": "High 20.1% spread premium with post-Budget deemed dividend & capital loss tax shielding."
    }
]

# Default Mock Holding Positions for Scanning
DEFAULT_SAMPLE_HOLDINGS = [
    {
        "symbol": "TCS",
        "qty": 45,
        "avg_price": 3150.0,
        "current_price": 3520.0,
        "account_id": "zerodha_LV5439",
        "broker": "ZERODHA",
        "holding_days": 420,
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "symbol": "WIPRO",
        "qty": 350,
        "avg_price": 380.0,
        "current_price": 390.0,
        "account_id": "zerodha_LV5439",
        "broker": "ZERODHA",
        "holding_days": 180,
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "symbol": "ANANDRATHI",
        "qty": 40,
        "avg_price": 3400.0,
        "current_price": 3800.0,
        "account_id": "zerodha_LV5439",
        "broker": "ZERODHA",
        "holding_days": 95,
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    },
    {
        "symbol": "INFY",
        "qty": 110,
        "avg_price": 1420.0,
        "current_price": 1540.0,
        "account_id": "zerodha_LV5439",
        "broker": "ZERODHA",
        "holding_days": 510,
        "taxpayer_pan": "ABCDE1234F",
        "taxpayer_name": "Manvendra Pratap Singh"
    }
]


class BuybackArbitrageEngine:
    """
    Evaluates corporate share buyback arbitrage opportunities,
    computes SEBI retail vs general category entitlements,
    and models Union Budget 2024 Section 115QA post-tax outcomes.
    """

    def __init__(self, data_file: Optional[str] = None, seed_defaults: bool = True):
        self.data_file = data_file or BUYBACKS_FILE
        self.seed_defaults = seed_defaults
        self._ensure_storage()

    def _ensure_storage(self) -> None:
        os.makedirs(os.path.dirname(self.data_file), exist_ok=True)
        if not os.path.exists(self.data_file):
            initial_data = {
                "buyback_offers": DEFAULT_BUYBACK_OFFERS if self.seed_defaults else [],
                "tenders_ledger": []
            }
            try:
                with open(self.data_file, "w", encoding="utf-8") as f:
                    json.dump(initial_data, f, indent=2)
            except Exception as e:
                logger.error(f"Failed to create buyback storage: {e}")

    def _load_data(self) -> Dict[str, Any]:
        try:
            if os.path.exists(self.data_file):
                with open(self.data_file, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception as e:
            logger.error(f"Error reading buybacks storage: {e}")
        return {
            "buyback_offers": DEFAULT_BUYBACK_OFFERS if self.seed_defaults else [],
            "tenders_ledger": []
        }

    def _save_data(self, data: Dict[str, Any]) -> None:
        try:
            with open(self.data_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Error saving buybacks storage: {e}")

    def list_buyback_offers(self, status: Optional[str] = None) -> List[Dict[str, Any]]:
        """Lists active and historical corporate share buyback offers."""
        data = self._load_data()
        offers = data.get("buyback_offers", [])
        if status:
            offers = [o for o in offers if o.get("status") == status]
        return offers

    def scan_portfolio_for_buybacks(
        self,
        holdings: Optional[List[Dict[str, Any]]] = None,
        shareholder_slab_rate: float = 0.30,
        account_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Scans investor holdings against active and upcoming buyback offers,
        determines SEBI Retail vs General category eligibility per holding,
        and computes post-tax arbitrage returns under Union Budget 2024 rules.
        """
        if holdings is None:
            holdings = DEFAULT_SAMPLE_HOLDINGS

        if account_id and account_id != "ALL":
            holdings = [h for h in holdings if h.get("account_id") == account_id]

        offers = self.list_buyback_offers()
        offer_by_sym = {o.get("symbol", "").upper(): o for o in offers}

        matched_opportunities = []
        total_potential_arbitrage_profit = 0.0
        total_created_capital_loss = 0.0

        for h in holdings:
            sym = str(h.get("symbol", "")).upper()
            if sym not in offer_by_sym:
                continue

            offer = offer_by_sym[sym]
            qty = float(h.get("qty", h.get("quantity", 0)))
            if qty <= 0:
                continue

            cmp_price = float(offer.get("current_market_price", h.get("current_price", 0.0)))
            buyback_price = float(offer.get("buyback_price", 0.0))
            avg_price = float(h.get("avg_price", h.get("avgPrice", cmp_price)))
            holding_days = int(h.get("holding_days", 365))

            # 1. Evaluate SEBI Retail Eligibility (<= ₹2,00,000 on Record Date)
            holding_value_at_cmp = round(qty * cmp_price, 2)
            max_retail_shares_allowed = int(SEBI_RETAIL_CATEGORY_MAX_VALUE // cmp_price) if cmp_price > 0 else 0
            is_retail = holding_value_at_cmp <= SEBI_RETAIL_CATEGORY_MAX_VALUE

            category = "RETAIL" if is_retail else "GENERAL"
            acceptance_ratio_pct = float(
                offer.get("estimated_retail_acceptance_ratio_pct", 65.0)
                if is_retail
                else offer.get("estimated_general_acceptance_ratio_pct", 15.0)
            )

            # Expected Accepted and Unaccepted Shares
            expected_accepted_shares = round(qty * (acceptance_ratio_pct / 100.0), 2)
            expected_unaccepted_shares = round(qty - expected_accepted_shares, 2)

            # 2. Financials Before Taxes
            gross_tender_consideration = round(expected_accepted_shares * buyback_price, 2)
            cost_of_accepted_shares = round(expected_accepted_shares * avg_price, 2)
            pretax_arbitrage_gain = round(gross_tender_consideration - cost_of_accepted_shares, 2)

            # 3. Union Budget 2024 Section 115QA Tax Transition Model
            # Post-October 1, 2024: Buyback proceeds = Deemed Dividend under Section 2(22)(f)
            # Original cost of shares = Capital Loss (STCL or LTCL)
            is_post_oct2024 = bool(offer.get("post_oct2024_tax_regime", True))

            if is_post_oct2024:
                # Effective dividend tax (Slab rate + 4% cess)
                effective_slab_tax_rate = shareholder_slab_rate * 1.04
                deemed_dividend_tax = round(gross_tender_consideration * effective_slab_tax_rate, 2)

                # Created capital loss
                created_capital_loss = cost_of_accepted_shares
                loss_nature = "LONG_TERM_CAPITAL_LOSS" if holding_days > 365 else "SHORT_TERM_CAPITAL_LOSS"
                tax_offset_rate = 0.125 if holding_days > 365 else 0.20
                tax_shield_value = round(created_capital_loss * tax_offset_rate, 2)

                # Net post-tax proceeds and arbitrage profit
                net_tender_proceeds = round(gross_tender_consideration - deemed_dividend_tax + tax_shield_value, 2)
                net_arbitrage_profit = round(net_tender_proceeds - cost_of_accepted_shares, 2)
                tax_regime_label = "Budget 2024: Deemed Dividend @ Slab + Capital Loss Shield"
            else:
                # Pre-October 2024: 100% Tax-Free under Section 10(34A)
                deemed_dividend_tax = 0.0
                created_capital_loss = 0.0
                loss_nature = "NONE"
                tax_shield_value = 0.0
                net_tender_proceeds = gross_tender_consideration
                net_arbitrage_profit = pretax_arbitrage_gain
                tax_regime_label = "Pre-Oct 2024: Tax-Free under Section 10(34A)"

            effective_yield_pct = round((net_arbitrage_profit / (expected_accepted_shares * cmp_price) * 100), 2) if (expected_accepted_shares * cmp_price) > 0 else 0.0

            # Multi-PAN Split Optimization Advice
            if not is_retail:
                excess_shares = qty - max_retail_shares_allowed
                pan_split_advice = (
                    f"Holding value (₹{holding_value_at_cmp:,.0f}) exceeds ₹2 Lakh retail limit, dropping acceptance ratio from ~{offer.get('estimated_retail_acceptance_ratio_pct')}% to {acceptance_ratio_pct}%. "
                    f"Transfer {excess_shares:.0f} shares to a second family PAN (e.g. Spouse/Parent) before the Record Date ({offer.get('record_date')}) to qualify BOTH accounts for Retail category."
                )
                pan_optimization_recommended = True
            else:
                pan_split_advice = f"Fully eligible for Retail category (<= ₹2 Lakh). Max allowable shares: {max_retail_shares_allowed}."
                pan_optimization_recommended = False

            total_potential_arbitrage_profit += net_arbitrage_profit
            total_created_capital_loss += created_capital_loss

            matched_opportunities.append({
                "buyback_id": offer.get("buyback_id"),
                "symbol": sym,
                "company_name": offer.get("company_name"),
                "isin": offer.get("isin"),
                "status": offer.get("status"),
                "record_date": offer.get("record_date"),
                "tender_window": f"{offer.get('tender_start_date')} to {offer.get('tender_end_date')}",
                "cmp": cmp_price,
                "buyback_price": buyback_price,
                "spread_premium_pct": offer.get("spread_pct"),
                "holding_qty": qty,
                "avg_price": avg_price,
                "holding_value_at_cmp": holding_value_at_cmp,
                "is_retail_category": is_retail,
                "category": category,
                "max_retail_shares_allowed": max_retail_shares_allowed,
                "acceptance_ratio_pct": acceptance_ratio_pct,
                "expected_accepted_shares": expected_accepted_shares,
                "expected_unaccepted_shares": expected_unaccepted_shares,
                "gross_tender_consideration": gross_tender_consideration,
                "pretax_arbitrage_gain": pretax_arbitrage_gain,
                "post_oct2024_tax_regime": is_post_oct2024,
                "tax_regime_label": tax_regime_label,
                "deemed_dividend_tax": deemed_dividend_tax,
                "created_capital_loss": created_capital_loss,
                "loss_nature": loss_nature,
                "tax_shield_value": tax_shield_value,
                "net_arbitrage_profit": net_arbitrage_profit,
                "effective_yield_pct": effective_yield_pct,
                "pan_optimization_recommended": pan_optimization_recommended,
                "pan_split_advice": pan_split_advice,
                "account_id": str(h.get("account_id", "")),
                "taxpayer_pan": str(h.get("taxpayer_pan", "ABCDE1234F")),
                "taxpayer_name": str(h.get("taxpayer_name", "Manvendra Pratap Singh"))
            })

        return {
            "status": "SUCCESS",
            "matched_opportunities_count": len(matched_opportunities),
            "total_potential_arbitrage_profit": round(total_potential_arbitrage_profit, 2),
            "total_created_capital_loss": round(total_created_capital_loss, 2),
            "shareholder_slab_rate": shareholder_slab_rate,
            "opportunities": matched_opportunities
        }

    def record_tender_submission(self, tender_data: Dict[str, Any]) -> Dict[str, Any]:
        """Records a completed or submitted share buyback tender instruction."""
        data = self._load_data()
        tenders = data.get("tenders_ledger", [])

        tender_id = tender_data.get("tender_id") or f"TND-{int(datetime.now().timestamp())}"
        new_tender = {
            "tender_id": tender_id,
            "buyback_id": str(tender_data.get("buyback_id", "")),
            "symbol": str(tender_data.get("symbol", "")).upper(),
            "tendered_qty": float(tender_data.get("tendered_qty", 0)),
            "buyback_price": float(tender_data.get("buyback_price", 0.0)),
            "tender_date": str(tender_data.get("tender_date", date.today().isoformat())),
            "depository": str(tender_data.get("depository", "CDSL")),
            "edis_tpin_verified": bool(tender_data.get("edis_tpin_verified", True)),
            "status": str(tender_data.get("status", "TENDERED_PENDING_SETTLEMENT")),
            "notes": str(tender_data.get("notes", "")),
            "account_id": str(tender_data.get("account_id", "")),
            "taxpayer_pan": str(tender_data.get("taxpayer_pan", "ABCDE1234F")),
            "created_at": datetime.now().isoformat()
        }

        tenders.append(new_tender)
        data["tenders_ledger"] = tenders
        self._save_data(data)
        return new_tender

    def generate_buyback_csv(self, opportunities: List[Dict[str, Any]]) -> str:
        """Generates a CA-ready corporate action buyback arbitrage report in CSV."""
        import csv
        import io

        output = io.StringIO()
        writer = csv.writer(output)

        writer.writerow(["================================================================"])
        writer.writerow(["CORPORATE ACTION & SHARE BUYBACK TENDER ARBITRAGE REPORT"])
        writer.writerow(["Union Budget 2024 Section 115QA & Deemed Dividend Modeling"])
        writer.writerow(["================================================================"])
        writer.writerow([])

        writer.writerow([
            "Symbol", "Company", "Status", "Record Date", "CMP", "Buyback Price", "Spread %",
            "Held Qty", "Category", "Acceptance Ratio %", "Accepted Qty",
            "Gross Value", "Deemed Dividend Tax", "Created Capital Loss", "Net Profit", "Effective Yield %", "Multi-PAN Advice"
        ])

        for opp in opportunities:
            writer.writerow([
                opp.get("symbol"),
                opp.get("company_name"),
                opp.get("status"),
                opp.get("record_date"),
                opp.get("cmp"),
                opp.get("buyback_price"),
                f"{opp.get('spread_premium_pct')}%",
                opp.get("holding_qty"),
                opp.get("category"),
                f"{opp.get('acceptance_ratio_pct')}%",
                opp.get("expected_accepted_shares"),
                opp.get("gross_tender_consideration"),
                opp.get("deemed_dividend_tax"),
                opp.get("created_capital_loss"),
                opp.get("net_arbitrage_profit"),
                f"{opp.get('effective_yield_pct')}%",
                opp.get("pan_split_advice")
            ])

        return output.getvalue()
