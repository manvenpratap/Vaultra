"""
backend/orchestrator/mf_overlap_engine.py

Mutual Fund Overlap & Underlying Portfolio Composition Engine.
Calculates:
1. Pairwise fund overlap percentages & common constituents.
2. Aggregate underlying stock exposure & rupee value.
3. True Total Exposure combining Direct Equity + MF Underlying stocks.
4. Underlying sector distribution across funds.
5. Overall Portfolio Overlap Index (0-100).
6. In-depth AI diagnostic observations & rebalancing recommendations.
"""
from __future__ import annotations
import math
import logging
from typing import Dict, Any, List, Optional, Tuple, Set

logger = logging.getLogger(__name__)

# ─── Curated Knowledge Base: Major Indian Mutual Fund Top Constituents ─────────
# Realistic top 10-15 equity holdings and sector allocations for major AMCs
MF_PORTFOLIO_CONSTITUENTS: Dict[str, Dict[str, Any]] = {
    "parag parikh flexi cap": {
        "category": "Flexi Cap",
        "amc": "PPFAS Mutual Fund",
        "top_holdings": [
            {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 8.4, "sector": "Financials"},
            {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 7.2, "sector": "Financials"},
            {"symbol": "ITC", "name": "ITC Ltd.", "weight": 6.8, "sector": "FMCG"},
            {"symbol": "BAJAJHLDNG", "name": "Bajaj Holdings & Inv.", "weight": 6.1, "sector": "Financials"},
            {"symbol": "POWERGRID", "name": "Power Grid Corp.", "weight": 5.5, "sector": "Utilities"},
            {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 4.9, "sector": "Technology"},
            {"symbol": "COALINDIA", "name": "Coal India Ltd.", "weight": 4.1, "sector": "Energy"},
            {"symbol": "HCLTECH", "name": "HCL Technologies Ltd.", "weight": 3.8, "sector": "Technology"},
            {"symbol": "MARUTI", "name": "Maruti Suzuki India", "weight": 3.6, "sector": "Automobile"},
            {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "weight": 3.2, "sector": "Financials"},
            {"symbol": "GOOGL", "name": "Alphabet Inc. (Foreign)", "weight": 4.5, "sector": "Technology"},
            {"symbol": "MSFT", "name": "Microsoft Corp. (Foreign)", "weight": 3.9, "sector": "Technology"}
        ]
    },
    "mirae asset large cap": {
        "category": "Large Cap",
        "amc": "Mirae Asset Mutual Fund",
        "top_holdings": [
            {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 9.8, "sector": "Financials"},
            {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 8.9, "sector": "Financials"},
            {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "weight": 8.4, "sector": "Energy"},
            {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 6.8, "sector": "Technology"},
            {"symbol": "LT", "name": "Larsen & Toubro Ltd.", "weight": 4.9, "sector": "Industrials"},
            {"symbol": "TCS", "name": "Tata Consultancy Services", "weight": 4.4, "sector": "Technology"},
            {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "weight": 4.1, "sector": "Financials"},
            {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd.", "weight": 3.9, "sector": "Telecom"},
            {"symbol": "ITC", "name": "ITC Ltd.", "weight": 3.7, "sector": "FMCG"},
            {"symbol": "SBIN", "name": "State Bank of India", "weight": 3.4, "sector": "Financials"},
            {"symbol": "KOTAKBANK", "name": "Kotak Mahindra Bank", "weight": 2.9, "sector": "Financials"}
        ]
    },
    "hdfc mid-cap opportunities": {
        "category": "Mid Cap",
        "amc": "HDFC Mutual Fund",
        "top_holdings": [
            {"symbol": "MAXHEALTH", "name": "Max Healthcare Institute", "weight": 4.8, "sector": "Healthcare"},
            {"symbol": "FEDERALBNK", "name": "Federal Bank Ltd.", "weight": 4.3, "sector": "Financials"},
            {"symbol": "INDHOTEL", "name": "Indian Hotels Co. Ltd.", "weight": 4.0, "sector": "Consumer Services"},
            {"symbol": "TATACOMM", "name": "Tata Communications Ltd.", "weight": 3.8, "sector": "Telecom"},
            {"symbol": "APOLLOTYRE", "name": "Apollo Tyres Ltd.", "weight": 3.6, "sector": "Automobile"},
            {"symbol": "BEL", "name": "Bharat Electronics Ltd.", "weight": 3.5, "sector": "Industrials"},
            {"symbol": "BALKRISIND", "name": "Balkrishna Industries", "weight": 3.2, "sector": "Automobile"},
            {"symbol": "COFORGE", "name": "Coforge Ltd.", "weight": 3.1, "sector": "Technology"},
            {"symbol": "PERSISTENT", "name": "Persistent Systems Ltd.", "weight": 2.9, "sector": "Technology"},
            {"symbol": "AUROPHARMA", "name": "Aurobindo Pharma Ltd.", "weight": 2.8, "sector": "Healthcare"}
        ]
    },
    "quant small cap": {
        "category": "Small Cap",
        "amc": "Quant Mutual Fund",
        "top_holdings": [
            {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "weight": 7.4, "sector": "Energy"},
            {"symbol": "JIOFIN", "name": "Jio Financial Services", "weight": 5.6, "sector": "Financials"},
            {"symbol": "BIKAJI", "name": "Bikaji Foods International", "weight": 4.2, "sector": "FMCG"},
            {"symbol": "IRB", "name": "IRB Infrastructure Developers", "weight": 3.9, "sector": "Infrastructure"},
            {"symbol": "ARVIND", "name": "Arvind Ltd.", "weight": 3.5, "sector": "Textiles"},
            {"symbol": "AEGISLOG", "name": "Aegis Logistics Ltd.", "weight": 3.3, "sector": "Energy & Logistics"},
            {"symbol": "RBLBANK", "name": "RBL Bank Ltd.", "weight": 3.0, "sector": "Financials"},
            {"symbol": "HINDCOPPER", "name": "Hindustan Copper Ltd.", "weight": 2.8, "sector": "Metals & Mining"},
            {"symbol": "HFCL", "name": "HFCL Ltd.", "weight": 2.7, "sector": "Telecom"}
        ]
    },
    "sbi bluechip": {
        "category": "Large Cap",
        "amc": "SBI Mutual Fund",
        "top_holdings": [
            {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 9.2, "sector": "Financials"},
            {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 8.6, "sector": "Financials"},
            {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "weight": 7.8, "sector": "Energy"},
            {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 6.3, "sector": "Technology"},
            {"symbol": "ITC", "name": "ITC Ltd.", "weight": 4.8, "sector": "FMCG"},
            {"symbol": "LT", "name": "Larsen & Toubro Ltd.", "weight": 4.5, "sector": "Industrials"},
            {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "weight": 4.0, "sector": "Financials"},
            {"symbol": "TCS", "name": "Tata Consultancy Services", "weight": 3.8, "sector": "Technology"},
            {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd.", "weight": 3.6, "sector": "Telecom"},
            {"symbol": "MM", "name": "Mahindra & Mahindra Ltd.", "weight": 3.3, "sector": "Automobile"}
        ]
    },
    "axis small cap": {
        "category": "Small Cap",
        "amc": "Axis Mutual Fund",
        "top_holdings": [
            {"symbol": "BRIGADE", "name": "Brigade Enterprises Ltd.", "weight": 4.6, "sector": "Real Estate"},
            {"symbol": "NH", "name": "Narayana Hrudayalaya", "weight": 4.3, "sector": "Healthcare"},
            {"symbol": "CHOLAFIN", "name": "Cholamandalam Financial", "weight": 4.0, "sector": "Financials"},
            {"symbol": "CCL", "name": "CCL Products (India) Ltd.", "weight": 3.8, "sector": "FMCG"},
            {"symbol": "KIMS", "name": "Krishna Institute of Medical", "weight": 3.6, "sector": "Healthcare"},
            {"symbol": "BSOFT", "name": "Birlasoft Ltd.", "weight": 3.4, "sector": "Technology"},
            {"symbol": "GALAXYSURF", "name": "Galaxy Surfactants Ltd.", "weight": 3.2, "sector": "Chemicals"},
            {"symbol": "PNCINFRA", "name": "PNC Infratech Ltd.", "weight": 3.0, "sector": "Infrastructure"}
        ]
    },
    "nippon india growth": {
        "category": "Mid Cap",
        "amc": "Nippon India Mutual Fund",
        "top_holdings": [
            {"symbol": "PFC", "name": "Power Finance Corp. Ltd.", "weight": 4.1, "sector": "Financials"},
            {"symbol": "CHOLAFIN", "name": "Cholamandalam Investment", "weight": 3.8, "sector": "Financials"},
            {"symbol": "SUPREMEIND", "name": "Supreme Industries Ltd.", "weight": 3.6, "sector": "Industrials"},
            {"symbol": "VBL", "name": "Varun Beverages Ltd.", "weight": 3.5, "sector": "FMCG"},
            {"symbol": "PERSISTENT", "name": "Persistent Systems Ltd.", "weight": 3.3, "sector": "Technology"},
            {"symbol": "FORTIS", "name": "Fortis Healthcare Ltd.", "weight": 3.2, "sector": "Healthcare"},
            {"symbol": "FEDERALBNK", "name": "Federal Bank Ltd.", "weight": 3.0, "sector": "Financials"}
        ]
    },
    "uti nifty 50 index": {
        "category": "Index Fund",
        "amc": "UTI Mutual Fund",
        "top_holdings": [
            {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 11.4, "sector": "Financials"},
            {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "weight": 9.9, "sector": "Energy"},
            {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 8.1, "sector": "Financials"},
            {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 5.9, "sector": "Technology"},
            {"symbol": "LT", "name": "Larsen & Toubro Ltd.", "weight": 4.5, "sector": "Industrials"},
            {"symbol": "TCS", "name": "Tata Consultancy Services", "weight": 4.2, "sector": "Technology"},
            {"symbol": "ITC", "name": "ITC Ltd.", "weight": 3.9, "sector": "FMCG"},
            {"symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd.", "weight": 3.7, "sector": "Telecom"},
            {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "weight": 3.4, "sector": "Financials"},
            {"symbol": "SBIN", "name": "State Bank of India", "weight": 3.2, "sector": "Financials"}
        ]
    }
}

# ─── Heuristic Fallback for Unlisted Schemes ──────────────────────────────────
DEFAULT_CATEGORY_TEMPLATES = {
    "large": [
        {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 9.0, "sector": "Financials"},
        {"symbol": "RELIANCE", "name": "Reliance Industries Ltd.", "weight": 8.2, "sector": "Energy"},
        {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 7.8, "sector": "Financials"},
        {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 6.5, "sector": "Technology"},
        {"symbol": "TCS", "name": "Tata Consultancy Services", "weight": 4.6, "sector": "Technology"},
        {"symbol": "LT", "name": "Larsen & Toubro Ltd.", "weight": 4.3, "sector": "Industrials"},
        {"symbol": "ITC", "name": "ITC Ltd.", "weight": 3.8, "sector": "FMCG"},
        {"symbol": "AXISBANK", "name": "Axis Bank Ltd.", "weight": 3.5, "sector": "Financials"}
    ],
    "mid": [
        {"symbol": "MAXHEALTH", "name": "Max Healthcare", "weight": 4.5, "sector": "Healthcare"},
        {"symbol": "FEDERALBNK", "name": "Federal Bank Ltd.", "weight": 4.0, "sector": "Financials"},
        {"symbol": "INDHOTEL", "name": "Indian Hotels Co.", "weight": 3.8, "sector": "Consumer Services"},
        {"symbol": "PERSISTENT", "name": "Persistent Systems", "weight": 3.5, "sector": "Technology"},
        {"symbol": "BEL", "name": "Bharat Electronics", "weight": 3.4, "sector": "Industrials"},
        {"symbol": "COFORGE", "name": "Coforge Ltd.", "weight": 3.2, "sector": "Technology"},
        {"symbol": "VBL", "name": "Varun Beverages", "weight": 3.0, "sector": "FMCG"}
    ],
    "small": [
        {"symbol": "BRIGADE", "name": "Brigade Enterprises", "weight": 4.2, "sector": "Real Estate"},
        {"symbol": "NH", "name": "Narayana Hrudayalaya", "weight": 4.0, "sector": "Healthcare"},
        {"symbol": "BSOFT", "name": "Birlasoft Ltd.", "weight": 3.6, "sector": "Technology"},
        {"symbol": "BIKAJI", "name": "Bikaji Foods", "weight": 3.5, "sector": "FMCG"},
        {"symbol": "ARVIND", "name": "Arvind Ltd.", "weight": 3.2, "sector": "Textiles"},
        {"symbol": "IRB", "name": "IRB Infrastructure", "weight": 3.0, "sector": "Infrastructure"}
    ],
    "flexi": [
        {"symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "weight": 7.8, "sector": "Financials"},
        {"symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "weight": 6.8, "sector": "Financials"},
        {"symbol": "ITC", "name": "ITC Ltd.", "weight": 5.9, "sector": "FMCG"},
        {"symbol": "INFY", "name": "Infosys Ltd.", "weight": 5.2, "sector": "Technology"},
        {"symbol": "RELIANCE", "name": "Reliance Industries", "weight": 5.0, "sector": "Energy"},
        {"symbol": "MAXHEALTH", "name": "Max Healthcare", "weight": 3.8, "sector": "Healthcare"},
        {"symbol": "BAJAJHLDNG", "name": "Bajaj Holdings", "weight": 3.6, "sector": "Financials"}
    ]
}

def _resolve_fund_constituents(fund_name: str) -> Tuple[str, List[Dict[str, Any]]]:
    """Find or generate realistic top holdings for any Indian mutual fund scheme."""
    name_clean = fund_name.lower().strip()
    
    # Direct match in knowledge base
    for key, data in MF_PORTFOLIO_CONSTITUENTS.items():
        if key in name_clean:
            return data["category"], data["top_holdings"]
            
    # Keyword fallback
    if "small" in name_clean:
        return "Small Cap", DEFAULT_CATEGORY_TEMPLATES["small"]
    elif "mid" in name_clean:
        return "Mid Cap", DEFAULT_CATEGORY_TEMPLATES["mid"]
    elif "flexi" in name_clean or "multi" in name_clean:
        return "Flexi Cap", DEFAULT_CATEGORY_TEMPLATES["flexi"]
    else:
        return "Large Cap / Multi Asset", DEFAULT_CATEGORY_TEMPLATES["large"]


class MFOverlapEngine:
    """Core analytical engine for mutual fund overlap and underlying composition."""

    def analyze_overlap(
        self,
        mf_holdings: List[Dict[str, Any]],
        stock_holdings: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        Execute in-depth mutual fund overlap analysis.
        Returns pairwise matrix, underlying stock breakdown, combined equity exposure,
        portfolio overlap index, and AI diagnostic observations.
        """
        if not mf_holdings:
            return {
                "funds": [],
                "pairwise_matrix": [],
                "overlap_index": 0,
                "overlap_rating": "OPTIMAL",
                "underlying_stocks": [],
                "underlying_sectors": [],
                "observations": [],
                "optimization_suggestions": [],
                "total_mf_value": 0,
                "unique_stocks_count": 0
            }

        # 1. Standardize Funds & Resolve Constituents
        total_mf_value = sum(
            m.get("current_value") or m.get("currentValue") or (m.get("quantity", 0) * (m.get("last_nav") or m.get("lastNav") or 0))
            for m in mf_holdings
        )
        if total_mf_value <= 0:
            total_mf_value = sum(
                m.get("invested_amount") or m.get("investedAmount") or 100000
                for m in mf_holdings
            ) or 100000.0

        fund_profiles: List[Dict[str, Any]] = []
        for idx, mf in enumerate(mf_holdings):
            raw_n = mf.get("fund_name") or mf.get("fundName") or ""
            raw_s = mf.get("tradingsymbol") or mf.get("symbol") or ""
            
            # Resolve clean human readable name and ISIN symbol
            if not raw_n or raw_n.startswith("INF"):
                from orchestrator.portfolio_manager import resolve_mf_name_and_symbol
                fund_name, fund_symbol = resolve_mf_name_and_symbol(raw_n, raw_s)
            else:
                fund_name = raw_n
                fund_symbol = raw_s or (raw_n.split(" - ")[0] if " - " in raw_n else raw_n)

            cur_val = mf.get("current_value") or mf.get("currentValue") or (mf.get("quantity", 0) * (mf.get("last_nav") or mf.get("lastNav") or 0))
            if cur_val <= 0:
                cur_val = mf.get("invested_amount") or mf.get("investedAmount") or (total_mf_value / len(mf_holdings))

            category, top_holdings = _resolve_fund_constituents(fund_name)
            weight_in_portfolio = (cur_val / total_mf_value) * 100.0

            fund_profiles.append({
                "id": f"fund_{idx}",
                "name": fund_name,
                "symbol": fund_symbol,
                "tradingsymbol": fund_symbol,
                "category": category,
                "value": round(cur_val, 2),
                "weight_pct": round(weight_in_portfolio, 2),
                "account_id": mf.get("account_id") or mf.get("accountId") or "default",
                "broker": (mf.get("broker") or "ZERODHA").upper(),
                "holdings": top_holdings
            })

        n_funds = len(fund_profiles)

        # 2. Compute Pairwise Overlap Matrix
        # Overlap(A, B) = sum_{s in A cap B} min(weight_A(s), weight_B(s)) / sum(weights_A) * 100
        pairwise_matrix: List[Dict[str, Any]] = []
        pairwise_overlap_scores: List[float] = []

        for i in range(n_funds):
            for j in range(i + 1, n_funds):
                f1 = fund_profiles[i]
                f2 = fund_profiles[j]

                map1 = {h["symbol"]: h for h in f1["holdings"]}
                map2 = {h["symbol"]: h for h in f2["holdings"]}

                common_symbols = set(map1.keys()) & set(map2.keys())
                shared_holdings = []
                overlap_weight_sum = 0.0

                for sym in common_symbols:
                    w1 = map1[sym]["weight"]
                    w2 = map2[sym]["weight"]
                    shared_w = min(w1, w2)
                    overlap_weight_sum += shared_w
                    shared_holdings.append({
                        "symbol": sym,
                        "name": map1[sym]["name"],
                        "sector": map1[sym]["sector"],
                        "weight_fund_a": w1,
                        "weight_fund_b": w2,
                        "overlap_weight": round(shared_w, 2)
                    })

                # Sort shared holdings by overlap weight desc
                shared_holdings.sort(key=lambda x: x["overlap_weight"], reverse=True)

                # Normalized overlap percentage
                total_w1 = sum(h["weight"] for h in f1["holdings"]) or 100.0
                total_w2 = sum(h["weight"] for h in f2["holdings"]) or 100.0
                overlap_pct = (overlap_weight_sum / ((total_w1 + total_w2) / 2.0)) * 100.0
                overlap_pct = min(100.0, round(overlap_pct, 1))

                pairwise_overlap_scores.append(overlap_pct)

                # Only include overlapping pairs (>0% overlap) in the comparison matrix
                if overlap_pct > 0.0 or len(common_symbols) > 0:
                    pairwise_matrix.append({
                        "fund_a_id": f1["id"],
                        "fund_a_name": f1["name"],
                        "fund_a_symbol": f1.get("symbol", ""),
                        "fund_b_id": f2["id"],
                        "fund_b_name": f2["name"],
                        "fund_b_symbol": f2.get("symbol", ""),
                        "overlap_pct": overlap_pct,
                        "common_stocks_count": len(common_symbols),
                        "total_stocks_a": len(f1["holdings"]),
                        "total_stocks_b": len(f2["holdings"]),
                        "shared_holdings": shared_holdings,
                        "severity": "HIGH" if overlap_pct > 40 else ("MODERATE" if overlap_pct > 20 else "LOW")
                    })

        # Sort pairwise matrix by highest overlap percentage first
        pairwise_matrix.sort(key=lambda x: x["overlap_pct"], reverse=True)

        # 3. Aggregate Underlying Stock Exposure
        stock_aggregate: Dict[str, Dict[str, Any]] = {}
        sector_aggregate: Dict[str, float] = {}
        all_unique_symbols: Set[str] = set()

        for f in fund_profiles:
            f_val = f["value"]
            for h in f["holdings"]:
                sym = h["symbol"]
                all_unique_symbols.add(sym)
                sec = h["sector"]
                w_in_fund = h["weight"] / 100.0
                stock_rupee_val = f_val * w_in_fund

                if sym not in stock_aggregate:
                    stock_aggregate[sym] = {
                        "symbol": sym,
                        "name": h["name"],
                        "sector": sec,
                        "total_rupee_val": 0.0,
                        "holding_funds": []
                    }
                stock_aggregate[sym]["total_rupee_val"] += stock_rupee_val
                stock_aggregate[sym]["holding_funds"].append({
                    "fund_name": f["name"],
                    "fund_weight": h["weight"],
                    "allocated_value": round(stock_rupee_val, 2)
                })

                sector_aggregate[sec] = sector_aggregate.get(sec, 0.0) + stock_rupee_val

        # Map Direct Equities for Combined Exposure Check
        direct_stock_map: Dict[str, float] = {}
        if stock_holdings:
            for s in stock_holdings:
                sym = (s.get("symbol") or s.get("tradingsymbol") or "").upper().strip()
                if sym:
                    qty = s.get("qty") or s.get("total_qty") or 0
                    price = s.get("currentPrice") or s.get("current_price") or s.get("avgPrice") or 0
                    direct_stock_map[sym] = direct_stock_map.get(sym, 0.0) + (qty * price)

        underlying_stock_list: List[Dict[str, Any]] = []
        for sym, data in stock_aggregate.items():
            eff_weight = (data["total_rupee_val"] / total_mf_value) * 100.0
            direct_val = direct_stock_map.get(sym, 0.0)
            combined_val = data["total_rupee_val"] + direct_val

            underlying_stock_list.append({
                "symbol": sym,
                "name": data["name"],
                "sector": data["sector"],
                "mf_exposure_val": round(data["total_rupee_val"], 2),
                "mf_weight_pct": round(eff_weight, 2),
                "direct_stock_val": round(direct_val, 2),
                "combined_total_val": round(combined_val, 2),
                "has_direct_overlap": direct_val > 0,
                "fund_count": len(data["holding_funds"]),
                "holding_funds": data["holding_funds"]
            })

        # Sort by total MF exposure descending
        underlying_stock_list.sort(key=lambda x: x["mf_exposure_val"], reverse=True)

        # 4. Underlying Sector Distribution
        underlying_sectors: List[Dict[str, Any]] = []
        for sec, val in sector_aggregate.items():
            pct = (val / total_mf_value) * 100.0
            underlying_sectors.append({
                "sector": sec,
                "value": round(val, 2),
                "weight_pct": round(pct, 2)
            })
        underlying_sectors.sort(key=lambda x: x["weight_pct"], reverse=True)

        # 5. Portfolio Overlap Index (0 - 100)
        avg_overlap = (sum(pairwise_overlap_scores) / len(pairwise_overlap_scores)) if pairwise_overlap_scores else 0.0
        overlap_index = round(avg_overlap, 1)

        if overlap_index > 45:
            overlap_rating = "HIGH_DUPLICATION"
        elif overlap_index > 25:
            overlap_rating = "MODERATE_OVERLAP"
        else:
            overlap_rating = "OPTIMAL_DIVERSIFICATION"

        # 6. In-depth AI Observations & Optimization Recommendations
        observations: List[Dict[str, Any]] = []
        suggestions: List[Dict[str, Any]] = []

        # High Overlap Pairs
        high_pairs = [p for p in pairwise_matrix if p["overlap_pct"] >= 35.0]
        for hp in high_pairs:
            observations.append({
                "id": f"obs_overlap_{hp['fund_a_id']}_{hp['fund_b_id']}",
                "severity": "CRITICAL" if hp["overlap_pct"] > 50 else "WARNING",
                "category": "FUND_DUPLICATION",
                "title": f"High Duplication: {hp['fund_a_name']} ⟷ {hp['fund_b_name']}",
                "message": (
                    f"These two funds share a {hp['overlap_pct']}% portfolio overlap with {hp['common_stocks_count']} "
                    f"identical constituents. Holding both leads to double Total Expense Ratio (TER) fee drag without providing incremental diversification."
                ),
                "shared_top": [h["name"] for h in hp["shared_holdings"][:4]]
            })
            suggestions.append({
                "action": "CONSOLIDATE_SCHEMES",
                "fund_a": hp["fund_a_name"],
                "fund_b": hp["fund_b_name"],
                "recommendation": f"Consider merging future SIP flows from {hp['fund_b_name']} into {hp['fund_a_name']} to eliminate duplicate AMC fees."
            })

        # Top Stock Hidden Concentration
        top_stocks_concentration = sum(s["mf_weight_pct"] for s in underlying_stock_list[:3])
        if top_stocks_concentration > 25.0:
            top_stock_names = ", ".join([f"{s['symbol']} ({s['mf_weight_pct']}%)" for s in underlying_stock_list[:3]])
            observations.append({
                "id": "obs_stock_concentration",
                "severity": "WARNING",
                "category": "CONCENTRATION_RISK",
                "title": "Hidden Top-3 Stock Concentration (>25%)",
                "message": (
                    f"Your top 3 underlying equities account for {top_stocks_concentration:.1f}% of your entire mutual fund corpus: "
                    f"{top_stock_names}. A sharp correction in these mega-caps will heavily impact your overall portfolio."
                )
            })

        # Direct Stock + MF Duplication Alert
        direct_overlaps = [s for s in underlying_stock_list if s["has_direct_overlap"] and s["combined_total_val"] > 50000]
        for do in direct_overlaps[:3]:
            observations.append({
                "id": f"obs_direct_{do['symbol']}",
                "severity": "INFO",
                "category": "DIRECT_EQUITY_OVERLAP",
                "title": f"Cross-Asset Exposure: {do['symbol']}",
                "message": (
                    f"You hold {do['symbol']} directly in your equity holdings (₹{do['direct_stock_val']:,.0f}) "
                    f"AND indirectly across {do['fund_count']} of your mutual funds (₹{do['mf_exposure_val']:,.0f}), "
                    f"giving you a true combined capital exposure of ₹{do['combined_total_val']:,.0f}."
                )
            })

        # Sector Crowding Alert
        if underlying_sectors and underlying_sectors[0]["weight_pct"] > 30.0:
            top_sec = underlying_sectors[0]
            observations.append({
                "id": "obs_sector_crowding",
                "severity": "WARNING",
                "category": "SECTOR_CROWDING",
                "title": f"Underlying Sector Overweight: {top_sec['sector']} ({top_sec['weight_pct']}%)",
                "message": (
                    f"{top_sec['sector']} comprises {top_sec['weight_pct']}% of your combined mutual fund capital. "
                    f"Consider directing new SIPs into underrepresented sectors (Healthcare, Manufacturing, or Energy) for balanced risk."
                )
            })

        # Fund Count / Over-Diversification
        if n_funds > 6:
            observations.append({
                "id": "obs_fund_clutter",
                "severity": "INFO",
                "category": "FOLIO_CLUTTER",
                "title": f"Folio Over-Diversification ({n_funds} Active Mutual Funds)",
                "message": (
                    f"Holding {n_funds} separate mutual funds often causes 'closet indexing' where portfolio returns "
                    f"replicate standard market indices while paying actively-managed expense ratios. Pruning to 3-4 high-conviction funds is recommended."
                )
            })

        if not observations:
            observations.append({
                "id": "obs_optimal",
                "severity": "POSITIVE",
                "category": "HEALTHY_ALLOCATION",
                "title": "Clean Multi-Cap Portfolio Architecture",
                "message": "Your mutual fund holdings exhibit healthy diversification with minimal stock duplication and balanced market-cap spread."
            })

        return {
            "funds": fund_profiles,
            "pairwise_matrix": pairwise_matrix,
            "overlap_index": overlap_index,
            "overlap_rating": overlap_rating,
            "underlying_stocks": underlying_stock_list,
            "underlying_sectors": underlying_sectors,
            "observations": observations,
            "optimization_suggestions": suggestions,
            "total_mf_value": round(total_mf_value, 2),
            "unique_stocks_count": len(all_unique_symbols)
        }
