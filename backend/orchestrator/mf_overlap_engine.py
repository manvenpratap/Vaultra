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
import re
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


def _match_sip_to_fund(sip: Dict[str, Any], fund_profile: Dict[str, Any]) -> bool:
    """Matches a SIP record to a fund profile by ISIN, symbol, or normalized scheme name."""
    sip_sym = str(sip.get("tradingsymbol") or sip.get("trading_symbol") or sip.get("symbol") or sip.get("isin") or "").strip().upper()
    sip_name = str(sip.get("fund") or sip.get("fund_name") or sip.get("fundName") or "").strip().lower()
    
    fund_sym = str(fund_profile.get("symbol") or fund_profile.get("tradingsymbol") or fund_profile.get("isin") or "").strip().upper()
    fund_name = str(fund_profile.get("name") or "").strip().lower()
    
    # 1. Exact ISIN / symbol match (e.g. INF204KB12Z0)
    if sip_sym and fund_sym and (sip_sym == fund_sym or sip_sym in fund_sym or fund_sym in sip_sym):
        return True
    if sip_sym and (sip_sym in fund_name.upper() or fund_name.upper() in sip_sym):
        return True
        
    # 2. Scheme name match (cleaned of non-alphanumeric characters)
    if sip_name and fund_name:
        clean_sip_name = re.sub(r'[^a-z0-9]', '', sip_name)
        clean_fund_name = re.sub(r'[^a-z0-9]', '', fund_name)
        if clean_sip_name and clean_fund_name and (clean_sip_name in clean_fund_name or clean_fund_name in clean_sip_name):
            return True
            
    return False


# ─── NIFTY 50 Standard Benchmark Sector Weights & Symbol-Sector Map ───────────
DEFAULT_BENCHMARK_SECTORS: Dict[str, float] = {
    "Financials": 32.5,
    "Technology": 13.5,
    "Energy": 11.0,
    "FMCG": 8.8,
    "Automobile": 7.2,
    "Industrials": 6.8,
    "Healthcare": 5.5,
    "Telecom": 3.8,
    "Utilities": 3.5,
    "Metals & Mining": 3.2,
    "Real Estate": 1.5,
    "Chemicals": 1.5,
    "Infrastructure": 1.2
}

DEFAULT_SYMBOL_SECTOR_MAP: Dict[str, str] = {
    "RELIANCE": "Energy", "TCS": "Technology", "INFY": "Technology", "HDFCBANK": "Financials",
    "ICICIBANK": "Financials", "SBIN": "Financials", "BHARTIARTL": "Telecom", "ITC": "FMCG",
    "KOTAKBANK": "Financials", "LT": "Industrials", "HINDUNILVR": "FMCG", "AXISBANK": "Financials",
    "BAJFINANCE": "Financials", "MARUTI": "Automobile", "HCLTECH": "Technology", "TATAMOTORS": "Automobile",
    "SUNPHARMA": "Healthcare", "ONGC": "Energy", "NTPC": "Utilities", "POWERGRID": "Utilities",
    "TITAN": "Consumer Discretionary", "TATASTEEL": "Metals & Mining", "COALINDIA": "Energy",
    "ADANIENT": "Metals & Mining", "ADANIPORTS": "Industrials", "ASIANPAINT": "Consumer Discretionary",
    "BAJAJFINSV": "Financials", "M&M": "Automobile", "MM": "Automobile", "WIPRO": "Technology",
    "ULTRACEMCO": "Industrials", "TECHM": "Technology", "NESTLEIND": "FMCG", "JSWSTEEL": "Metals & Mining",
    "GRASIM": "Industrials", "HINDALCO": "Metals & Mining", "CIPLA": "Healthcare", "DRREDDY": "Healthcare",
    "BPCL": "Energy", "EICHERMOT": "Automobile", "DIVISLAB": "Healthcare", "HEROMOTOCO": "Automobile",
    "APOLLOHOSP": "Healthcare", "BRITANNIA": "FMCG", "TATACONSUM": "FMCG", "LTIM": "Technology",
    "SBILIFE": "Financials", "HDFCLIFE": "Financials", "BAJAJ-AUTO": "Automobile",
    "BAJAJHLDNG": "Financials", "FEDERALBNK": "Financials", "RBLBANK": "Financials", "JIOFIN": "Financials",
    "MAXHEALTH": "Healthcare", "INDHOTEL": "Consumer Discretionary", "TATACOMM": "Telecom",
    "APOLLOTYRE": "Automobile", "BEL": "Industrials", "BALKRISIND": "Automobile", "COFORGE": "Technology",
    "PERSISTENT": "Technology", "AUROPHARMA": "Healthcare", "BIKAJI": "FMCG", "IRB": "Infrastructure",
    "ARVIND": "Consumer Discretionary", "AEGISLOG": "Energy", "HINDCOPPER": "Metals & Mining",
    "HFCL": "Telecom", "BRIGADE": "Real Estate", "NH": "Healthcare", "CHOLAFIN": "Financials",
    "CCL": "FMCG", "KIMS": "Healthcare", "BSOFT": "Technology", "GALAXYSURF": "Chemicals",
    "PNCINFRA": "Infrastructure"
}


class MFOverlapEngine:
    """Core analytical engine for mutual fund overlap and underlying composition."""

    def analyze_overlap(
        self,
        mf_holdings: List[Dict[str, Any]],
        stock_holdings: Optional[List[Dict[str, Any]]] = None,
        sips: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        Execute in-depth mutual fund overlap analysis factoring active SIP cash flows.
        Returns pairwise matrix, underlying stock breakdown, combined equity exposure,
        portfolio overlap index, concurrent SIP validation, and AI diagnostic observations.
        """
        if not mf_holdings:
            return {
                "funds": [],
                "pairwise_matrix": [],
                "overlap_index": 0,
                "overlap_rating": "OPTIMAL",
                "concurrent_sip_conflicts_count": 0,
                "active_sips_funds_count": 0,
                "legacy_funds_count": 0,
                "underlying_stocks": [],
                "underlying_sectors": [],
                "unified_sectors": [],
                "sector_rebalancing_blueprint": {
                    "crowded_sectors_count": 0,
                    "deficit_sectors_count": 0,
                    "top_overweight_sector": None,
                    "top_deficit_sector": None,
                    "suggested_reallocations": []
                },
                "observations": [],
                "optimization_suggestions": [],
                "total_mf_value": 0,
                "direct_portfolio_total": 0,
                "combined_portfolio_total": 0,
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

        # Enrich fund profiles with active and total SIP details
        sips_list = sips or []
        for fp in fund_profiles:
            matching_sips = [s for s in sips_list if _match_sip_to_fund(s, fp)]
            active_sips = [s for s in matching_sips if str(s.get("status") or "").upper() == "ACTIVE"]
            
            fp["has_active_sip"] = len(active_sips) > 0
            fp["active_sip_count"] = len(active_sips)
            fp["total_sip_count"] = len(matching_sips)
            
            # Compute monthly equivalent commitment
            monthly_sip_val = 0.0
            for s in active_sips:
                inst = float(s.get("installment_amount") or s.get("installmentAmount") or 0.0)
                freq = str(s.get("frequency") or "MONTHLY").upper().strip()
                if "WEEK" in freq:
                    monthly_sip_val += inst * (52.0 / 12.0)
                elif "FORTNIGHT" in freq:
                    monthly_sip_val += inst * 2.0
                elif "QUARTER" in freq:
                    monthly_sip_val += inst / 3.0
                else:
                    monthly_sip_val += inst
            
            fp["monthly_sip_commitment"] = round(monthly_sip_val, 2)
            if active_sips:
                fp["sip_status"] = "ACTIVE"
            elif matching_sips:
                fp["sip_status"] = "PAUSED"
            else:
                fp["sip_status"] = "LEGACY_HOLDING"

        n_funds = len(fund_profiles)

        # 2. Compute Pairwise Overlap Matrix with Active SIP Validation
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

                has_sip_1 = f1.get("has_active_sip", False)
                has_sip_2 = f2.get("has_active_sip", False)
                is_concurrent = has_sip_1 and has_sip_2

                clean_a = f1["name"].split(" - ")[0]
                clean_b = f2["name"].split(" - ")[0]

                if is_concurrent:
                    inflow_class = "CONCURRENT_ACTIVE_SIP"
                    inflow_summary = (
                        f"Active recurring SIPs running in both funds: ₹{f1['monthly_sip_commitment']:,.0f}/mo ({clean_a}) + "
                        f"₹{f2['monthly_sip_commitment']:,.0f}/mo ({clean_b})"
                    )
                    # Only genuine concurrent active SIP inflows produce WARNING or CRITICAL alerts
                    severity = "CRITICAL" if overlap_pct > 40 else ("WARNING" if overlap_pct > 20 else "LOW")
                elif has_sip_1 or has_sip_2:
                    inflow_class = "SINGLE_ACTIVE_SIP"
                    active_fund = f1 if has_sip_1 else f2
                    legacy_fund = f2 if has_sip_1 else f1
                    inflow_summary = (
                        f"Active SIP directed into {active_fund['name'].split(' - ')[0]} (₹{active_fund['monthly_sip_commitment']:,.0f}/mo). "
                        f"{legacy_fund['name'].split(' - ')[0]} is a legacy holding with ₹0 ongoing SIP commitments."
                    )
                    # Informative only! Never alarming when investor stopped investing in the old fund!
                    severity = "INFO"
                else:
                    inflow_class = "PASSIVE_HOLDINGS"
                    inflow_summary = "Both schemes are held passively as legacy investments (no active ongoing SIP commitments)."
                    severity = "NEUTRAL"

                # Include overlapping pairs (>0% overlap) in the comparison matrix
                if overlap_pct > 0.0 or len(common_symbols) > 0:
                    pairwise_matrix.append({
                        "fund_a_id": f1["id"],
                        "fund_a_name": f1["name"],
                        "fund_a_symbol": f1.get("symbol", ""),
                        "fund_a_has_sip": has_sip_1,
                        "fund_a_sip_commitment": f1.get("monthly_sip_commitment", 0.0),
                        "fund_b_id": f2["id"],
                        "fund_b_name": f2["name"],
                        "fund_b_symbol": f2.get("symbol", ""),
                        "fund_b_has_sip": has_sip_2,
                        "fund_b_sip_commitment": f2.get("monthly_sip_commitment", 0.0),
                        "overlap_pct": overlap_pct,
                        "common_stocks_count": len(common_symbols),
                        "total_stocks_a": len(f1["holdings"]),
                        "total_stocks_b": len(f2["holdings"]),
                        "shared_holdings": shared_holdings,
                        "is_concurrent_sip": is_concurrent,
                        "inflow_classification": inflow_class,
                        "inflow_summary": inflow_summary,
                        "severity": severity
                    })

        # Sort pairwise matrix: prioritize actionable concurrent active SIP duplicates first, then by overlap %
        pairwise_matrix.sort(key=lambda x: (1 if x["is_concurrent_sip"] else 0, x["overlap_pct"]), reverse=True)

        # 3. Aggregate Underlying Stock Exposure & Sector Look-Through
        stock_aggregate: Dict[str, Dict[str, Any]] = {}
        sector_aggregate: Dict[str, float] = {}
        mf_sector_funds: Dict[str, Dict[str, float]] = {}
        mf_sector_stocks: Dict[str, Dict[str, float]] = {}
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

                if sec not in mf_sector_funds:
                    mf_sector_funds[sec] = {}
                mf_sector_funds[sec][f["name"]] = mf_sector_funds[sec].get(f["name"], 0.0) + stock_rupee_val

                if sec not in mf_sector_stocks:
                    mf_sector_stocks[sec] = {}
                mf_sector_stocks[sec][sym] = mf_sector_stocks[sec].get(sym, 0.0) + stock_rupee_val

        # Map Direct Equities for Combined Exposure & Sector Attribution
        direct_stock_map: Dict[str, float] = {}
        direct_price_map: Dict[str, float] = {}
        direct_sector_aggregate: Dict[str, float] = {}
        direct_sector_stocks: Dict[str, List[Dict[str, Any]]] = {}

        if stock_holdings:
            for s in stock_holdings:
                sym = (s.get("symbol") or s.get("tradingsymbol") or "").upper().strip()
                if sym:
                    qty = s.get("qty") or s.get("total_qty") or 0
                    price = s.get("currentPrice") or s.get("current_price") or s.get("avgPrice") or 0
                    val = float(qty * price)
                    direct_stock_map[sym] = direct_stock_map.get(sym, 0.0) + val
                    if price > 0:
                        direct_price_map[sym] = float(price)

                    sec = s.get("sector") or DEFAULT_SYMBOL_SECTOR_MAP.get(sym) or "Other / Diversified"
                    direct_sector_aggregate[sec] = direct_sector_aggregate.get(sec, 0.0) + val
                    if sec not in direct_sector_stocks:
                        direct_sector_stocks[sec] = []
                    direct_sector_stocks[sec].append({
                        "symbol": sym,
                        "name": s.get("name") or sym,
                        "value": round(val, 2)
                    })

        direct_portfolio_total = sum(direct_stock_map.values())
        combined_portfolio_total = total_mf_value + direct_portfolio_total

        underlying_stock_list: List[Dict[str, Any]] = []
        for sym, data in stock_aggregate.items():
            eff_weight = (data["total_rupee_val"] / total_mf_value) * 100.0 if total_mf_value > 0 else 0.0
            direct_val = direct_stock_map.get(sym, 0.0)
            combined_val = data["total_rupee_val"] + direct_val
            lookthrough_weight = round((combined_val / combined_portfolio_total * 100.0), 2) if combined_portfolio_total > 0 else round(eff_weight, 2)
            direct_weight = round((direct_val / combined_portfolio_total * 100.0), 2) if combined_portfolio_total > 0 else 0.0

            risk_level = "BALANCED"
            if lookthrough_weight >= 15.0:
                risk_level = "CRITICAL_OVERCONCENTRATION"
            elif lookthrough_weight >= 10.0:
                risk_level = "ELEVATED_CONCENTRATION"

            target_cap_val = combined_portfolio_total * 0.10
            recommended_trim = round(max(0.0, min(direct_val, combined_val - target_cap_val)), 2) if lookthrough_weight > 10.0 else 0.0
            ltp = direct_price_map.get(sym, 0.0)
            trim_shares = int(recommended_trim / ltp) if ltp > 0 and recommended_trim > 0 else 0

            underlying_stock_list.append({
                "symbol": sym,
                "name": data["name"],
                "sector": data["sector"],
                "mf_exposure_val": round(data["total_rupee_val"], 2),
                "mf_weight_pct": round(eff_weight, 2),
                "direct_stock_val": round(direct_val, 2),
                "direct_weight_pct": direct_weight,
                "combined_total_val": round(combined_val, 2),
                "effective_lookthrough_weight_pct": lookthrough_weight,
                "concentration_risk_level": risk_level,
                "recommended_trim_val": recommended_trim,
                "recommended_trim_shares": trim_shares,
                "ltp": ltp,
                "has_direct_overlap": direct_val > 0,
                "fund_count": len(data["holding_funds"]),
                "holding_funds": data["holding_funds"]
            })

        # Sort by total MF exposure descending
        underlying_stock_list.sort(key=lambda x: x["mf_exposure_val"], reverse=True)

        # 4. Multi-Asset Unified Risk & Sector Attribution Radar ("Look-Through Sector Sieve")
        all_sectors: Set[str] = set(sector_aggregate.keys()).union(set(direct_sector_aggregate.keys())).union(set(DEFAULT_BENCHMARK_SECTORS.keys()))
        unified_sectors: List[Dict[str, Any]] = []

        for sec in all_sectors:
            mf_val = sector_aggregate.get(sec, 0.0)
            direct_val = direct_sector_aggregate.get(sec, 0.0)
            combined_val = mf_val + direct_val
            bench_wt = DEFAULT_BENCHMARK_SECTORS.get(sec, 2.5)

            # Skip sectors with 0 exposure if benchmark weight is negligible (< 2.0%)
            if combined_val <= 0 and bench_wt < 2.0:
                continue

            combined_wt = round((combined_val / combined_portfolio_total * 100.0), 2) if combined_portfolio_total > 0 else 0.0
            direct_wt = round((direct_val / direct_portfolio_total * 100.0), 2) if direct_portfolio_total > 0 else 0.0
            mf_wt = round((mf_val / total_mf_value * 100.0), 2) if total_mf_value > 0 else 0.0
            active_delta = round(combined_wt - bench_wt, 2)

            # Risk classification
            if combined_wt >= 25.0 or active_delta >= 8.0:
                status = "CROWDED"
                status_color = "CRITICAL"
            elif active_delta >= 3.0:
                status = "OVERWEIGHT"
                status_color = "WARNING"
            elif active_delta <= -6.0 or combined_wt == 0.0:
                status = "DEFICIT"
                status_color = "ACCENT"
            elif active_delta <= -2.5:
                status = "UNDERWEIGHT"
                status_color = "MUTED"
            else:
                status = "BALANCED"
                status_color = "POSITIVE"

            # Top contributors
            top_direct = sorted(direct_sector_stocks.get(sec, []), key=lambda x: x["value"], reverse=True)[:3]
            
            top_funds = []
            if sec in mf_sector_funds:
                sorted_f = sorted(mf_sector_funds[sec].items(), key=lambda x: x[1], reverse=True)[:3]
                top_funds = [{"fund_name": fn, "allocated_value": round(fv, 2)} for fn, fv in sorted_f]

            top_stocks = []
            if sec in mf_sector_stocks:
                sorted_s = sorted(mf_sector_stocks[sec].items(), key=lambda x: x[1], reverse=True)[:3]
                top_stocks = [{"symbol": sn, "value": round(sv, 2)} for sn, sv in sorted_s]

            unified_sectors.append({
                "sector": sec,
                "value": round(combined_val, 2),
                "combined_value": round(combined_val, 2),
                "weight_pct": combined_wt,
                "combined_weight_pct": combined_wt,
                "direct_value": round(direct_val, 2),
                "direct_weight_pct": direct_wt,
                "mf_value": round(mf_val, 2),
                "mf_weight_pct": mf_wt,
                "benchmark_weight_pct": bench_wt,
                "active_weight_pct": active_delta,
                "risk_status": status,
                "risk_color": status_color,
                "top_direct_contributors": top_direct,
                "top_mf_contributors": top_funds,
                "top_stock_constituents": top_stocks
            })

        unified_sectors.sort(key=lambda x: x["combined_value"], reverse=True)
        underlying_sectors = unified_sectors

        # Sector Rebalancing Blueprint
        crowded_sectors = [s for s in unified_sectors if s["risk_status"] in ("CROWDED", "OVERWEIGHT") and s["combined_value"] > 50000]
        deficit_sectors = [s for s in unified_sectors if s["risk_status"] in ("DEFICIT", "UNDERWEIGHT")]

        blueprint_suggestions = []
        if crowded_sectors and deficit_sectors:
            top_crowded = crowded_sectors[0]
            top_deficit = deficit_sectors[0]
            excess_pct = max(0.0, top_crowded["combined_weight_pct"] - 20.0)
            suggested_shift_amt = round((excess_pct / 100.0) * combined_portfolio_total, 2) if excess_pct > 0 else 25000.0
            
            blueprint_suggestions.append({
                "source_sector": top_crowded["sector"],
                "target_sector": top_deficit["sector"],
                "source_current_weight": top_crowded["combined_weight_pct"],
                "target_current_weight": top_deficit["combined_weight_pct"],
                "target_benchmark_weight": top_deficit["benchmark_weight_pct"],
                "suggested_transfer_val": suggested_shift_amt,
                "rationale": (
                    f"Redistribute ₹{suggested_shift_amt:,.0f} from overcrowded {top_crowded['sector']} "
                    f"({top_crowded['combined_weight_pct']}% of portfolio) into defensive {top_deficit['sector']} "
                    f"(currently {top_deficit['combined_weight_pct']}%, benchmark: {top_deficit['benchmark_weight_pct']}%) "
                    f"to lower single-sector beta drawdown risk."
                )
            })

        sector_blueprint = {
            "crowded_sectors_count": len(crowded_sectors),
            "deficit_sectors_count": len(deficit_sectors),
            "top_overweight_sector": crowded_sectors[0]["sector"] if crowded_sectors else None,
            "top_deficit_sector": deficit_sectors[0]["sector"] if deficit_sectors else None,
            "suggested_reallocations": blueprint_suggestions
        }

        # 5. Portfolio Overlap Index (0 - 100) & SIP Inflow Conflict Analysis
        avg_overlap = (sum(pairwise_overlap_scores) / len(pairwise_overlap_scores)) if pairwise_overlap_scores else 0.0
        overlap_index = round(avg_overlap, 1)

        concurrent_sip_conflicts = [p for p in pairwise_matrix if p["is_concurrent_sip"] and p["overlap_pct"] >= 30.0]
        concurrent_conflicts_count = len(concurrent_sip_conflicts)
        active_sips_funds_count = len([f for f in fund_profiles if f.get("has_active_sip")])
        legacy_funds_count = len(fund_profiles) - active_sips_funds_count

        if concurrent_conflicts_count > 0:
            overlap_rating = "CONCURRENT_SIP_DUPLICATION" if avg_overlap > 35 else "MODERATE_SIP_OVERLAP"
        elif avg_overlap > 45:
            # High legacy overlap from previous funds, but clean ongoing SIP discipline!
            overlap_rating = "PASSIVE_PORTFOLIO_OVERLAP"
        elif avg_overlap > 25:
            overlap_rating = "MODERATE_DIVERSIFICATION"
        else:
            overlap_rating = "OPTIMAL_DIVERSIFICATION"

        # 6. In-depth AI Observations & Optimization Recommendations
        observations: List[Dict[str, Any]] = []
        suggestions: List[Dict[str, Any]] = []

        # Only raise alarming duplicate fee alerts when BOTH funds have active ongoing SIP commitments!
        for cp in concurrent_sip_conflicts:
            clean_a = cp["fund_a_name"].split(" - ")[0]
            clean_b = cp["fund_b_name"].split(" - ")[0]
            observations.append({
                "id": f"obs_concurrent_sip_{cp['fund_a_id']}_{cp['fund_b_id']}",
                "severity": "CRITICAL" if cp["overlap_pct"] > 50 else "WARNING",
                "category": "CONCURRENT_SIP_DUPLICATION",
                "title": f"Dual Active SIP Drag: {clean_a} ⟷ {clean_b}",
                "message": (
                    f"You have active recurring SIP commitments running simultaneously in both funds ({cp['inflow_summary']}). "
                    f"Because these schemes share a {cp['overlap_pct']}% portfolio overlap ({cp['common_stocks_count']} identical stocks), "
                    f"fresh capital is actively duplicating stock exposure and paying dual ongoing management fee drag on new investments."
                ),
                "is_concurrent_sip": True,
                "shared_top": [h["name"] for h in cp["shared_holdings"][:4]]
            })
            suggestions.append({
                "action": "CONSOLIDATE_ACTIVE_SIPS",
                "fund_a": cp["fund_a_name"],
                "fund_b": cp["fund_b_name"],
                "recommendation": f"Redirect future SIP flows from {clean_b} into {clean_a} to eliminate duplicate accumulation drag."
            })

        # For passive/legacy overlaps, surface informative, non-alarming observations (severity: INFO, never CRITICAL/WARNING)
        passive_high_pairs = [p for p in pairwise_matrix if not p["is_concurrent_sip"] and p["overlap_pct"] >= 45.0]
        for pp in passive_high_pairs[:3]:
            clean_a = pp["fund_a_name"].split(" - ")[0]
            clean_b = pp["fund_b_name"].split(" - ")[0]
            active_info = (
                f"Active SIP is focused in {clean_a}."
                if pp.get("fund_a_has_sip")
                else (f"Active SIP is focused in {clean_b}." if pp.get("fund_b_has_sip") else "Neither fund has an ongoing SIP commitment.")
            )
            observations.append({
                "id": f"obs_passive_{pp['fund_a_id']}_{pp['fund_b_id']}",
                "severity": "INFO",
                "category": "PASSIVE_OVERLAP",
                "title": f"Passive Holding Overlap: {clean_a} ⟷ {clean_b}",
                "message": (
                    f"These schemes share {pp['overlap_pct']}% constituent overlap ({pp['common_stocks_count']} common stocks). "
                    f"However, no dual cash-flow friction is occurring because {active_info} "
                    f"Management fees (TER) are only deducted from your existing fund balance, not duplicated on new investments."
                ),
                "is_concurrent_sip": False,
                "shared_top": [h["name"] for h in pp["shared_holdings"][:4]]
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

        # Direct Stock + MF Duplication Alert & Conflict Resolution Trigger
        direct_overlaps = [s for s in underlying_stock_list if s["has_direct_overlap"] and s["combined_total_val"] > 50000]
        for do in direct_overlaps[:4]:
            is_critical = do["effective_lookthrough_weight_pct"] >= 15.0
            is_elevated = do["effective_lookthrough_weight_pct"] >= 10.0
            severity = "CRITICAL" if is_critical else ("WARNING" if is_elevated else "INFO")
            trim_msg = f" Recommended trim of ₹{do['recommended_trim_val']:,.0f} ({do['recommended_trim_shares']} shares) from Demat to cap weight below 10%." if do['recommended_trim_val'] > 0 else ""
            observations.append({
                "id": f"obs_direct_{do['symbol']}",
                "severity": severity,
                "category": "DIRECT_EQUITY_OVERLAP",
                "title": f"Cross-Asset Conflict: {do['symbol']} ({do['effective_lookthrough_weight_pct']}% Look-Through)",
                "message": (
                    f"You hold {do['symbol']} directly in Demat (₹{do['direct_stock_val']:,.0f}) "
                    f"AND indirectly across {do['fund_count']} mutual funds (₹{do['mf_exposure_val']:,.0f}), "
                    f"giving you a true combined capital exposure of ₹{do['combined_total_val']:,.0f} ({do['effective_lookthrough_weight_pct']}% look-through weight).{trim_msg}"
                ),
                "symbol": do["symbol"],
                "has_direct_overlap": True,
                "direct_stock_val": do["direct_stock_val"],
                "mf_exposure_val": do["mf_exposure_val"],
                "combined_total_val": do["combined_total_val"],
                "effective_lookthrough_weight_pct": do["effective_lookthrough_weight_pct"],
                "recommended_trim_val": do["recommended_trim_val"],
                "recommended_trim_shares": do["recommended_trim_shares"],
                "ltp": do["ltp"],
                "holding_funds": do["holding_funds"]
            })

        # Multi-Asset Sector Crowding AI Alert
        crowded_sectors_found = [s for s in unified_sectors if s["risk_status"] in ("CROWDED", "OVERWEIGHT")]
        if crowded_sectors_found:
            for top_sec in crowded_sectors_found[:2]:
                observations.append({
                    "id": f"obs_sector_crowding_{top_sec['sector']}",
                    "severity": "CRITICAL" if top_sec["risk_status"] == "CROWDED" else "WARNING",
                    "category": "SECTOR_CROWDING",
                    "title": f"Consolidated Sector Overweight: {top_sec['sector']} ({top_sec['combined_weight_pct']}%)",
                    "message": (
                        f"Direct equity Demat holdings (₹{top_sec['direct_value']:,.0f}) and mutual funds (₹{top_sec['mf_value']:,.0f}) "
                        f"combine to allocate {top_sec['combined_weight_pct']}% of your total wealth into {top_sec['sector']} "
                        f"(Active delta: +{top_sec['active_weight_pct']}% vs NIFTY benchmark {top_sec['benchmark_weight_pct']}%). "
                        f"Consider directing new investments into defensive or underweight sectors."
                    ),
                    "sector": top_sec["sector"],
                    "combined_weight_pct": top_sec["combined_weight_pct"],
                    "benchmark_weight_pct": top_sec["benchmark_weight_pct"],
                    "active_weight_pct": top_sec["active_weight_pct"]
                })
        elif underlying_sectors and underlying_sectors[0]["weight_pct"] > 30.0:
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
            "concurrent_sip_conflicts_count": concurrent_conflicts_count,
            "active_sips_funds_count": active_sips_funds_count,
            "legacy_funds_count": legacy_funds_count,
            "underlying_stocks": underlying_stock_list,
            "underlying_sectors": underlying_sectors,
            "unified_sectors": unified_sectors,
            "sector_rebalancing_blueprint": sector_blueprint,
            "benchmark_sectors": DEFAULT_BENCHMARK_SECTORS,
            "observations": observations,
            "optimization_suggestions": suggestions,
            "total_mf_value": round(total_mf_value, 2),
            "direct_portfolio_total": round(direct_portfolio_total, 2),
            "combined_portfolio_total": round(combined_portfolio_total, 2),
            "unique_stocks_count": len(all_unique_symbols)
        }
