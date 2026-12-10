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
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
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

def _resolve_fund_constituents(fund_name: str, isin: str = "") -> Tuple[str, List[Dict[str, Any]]]:
    """Resolve top holdings from live NSE index constituents, Groww/AMFI factsheets, or verified factsheet map; never fabricates templates."""
    name_clean = fund_name.lower().strip()

    # 1. Live NSE / NiftyIndices constituents for index funds (ordered most-specific first)
    index_map = [
        ("smallcap 250", "Small Cap (Nifty Smallcap 250)", "NIFTY SMALLCAP 250"),
        ("smallcap250", "Small Cap (Nifty Smallcap 250)", "NIFTY SMALLCAP 250"),
        ("midcap 150", "Mid Cap (Nifty Midcap 150)", "NIFTY MIDCAP 150"),
        ("midcap150", "Mid Cap (Nifty Midcap 150)", "NIFTY MIDCAP 150"),
        ("nifty next 50", "Large / Next 50", "NIFTY NEXT 50"),
        ("nifty 500", "Broad Market (Nifty 500)", "NIFTY 500"),
        ("nifty 50", "Large Cap (Nifty 50)", "NIFTY 50"),
        ("nifty bank", "Banking & Financials", "NIFTY BANK"),
        ("nifty it", "IT & Technology", "NIFTY IT"),
        ("nifty pharma", "Healthcare & Pharma", "NIFTY PHARMA"),
    ]
    for kw, cat_label, idx_name in index_map:
        if kw in name_clean:
            try:
                from market_data.nse_client import get_nse_client
                payload = get_nse_client().get_index_constituents(idx_name)
                rows = [r for r in ((payload or {}).get("data") or []) if str(r.get("symbol", "")).upper() != idx_name]
                tot_ffmc = sum(float(r.get("ffmc") or 0.0) for r in rows)
                if rows and tot_ffmc > 0:
                    top = [
                        {
                            "symbol": str(r["symbol"]).upper(),
                            "name": str(r.get("meta", {}).get("companyName") or r["symbol"]),
                            "weight": round((float(r.get("ffmc") or 0.0) / tot_ffmc) * 100.0, 2),
                            "sector": str(r.get("meta", {}).get("industry") or "Other"),
                        }
                        for r in rows[:25]
                    ]
                    return cat_label, top
            except Exception:
                pass

    # 2. Live AMC monthly portfolio disclosure via Groww public scheme API (24h disk-cached)
    try:
        from market_data.amfi_mf_client import get_amfi_client
        factsheet = get_amfi_client().get_scheme_factsheet_by_query(fund_name, isin)
        if factsheet and factsheet.get("holdings"):
            cat = str(factsheet.get("category") or "Equity Mutual Fund").strip()
            return cat, factsheet["holdings"][:30]
    except Exception:
        pass

    # 3. Direct match in offline factsheet-derived constituent map
    for key, data in MF_PORTFOLIO_CONSTITUENTS.items():
        if key in name_clean:
            return data["category"], data["top_holdings"]

    return "Unmapped Scheme (No Factsheet Disclosure)", []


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

_CANONICAL_SECTOR_ALIASES: Dict[str, str] = {
    "financial": "Financials",
    "financials": "Financials",
    "financial services": "Financials",
    "banking": "Financials",
    "banking & financials": "Financials",
    "it": "Technology",
    "it / tech": "Technology",
    "information technology": "Technology",
    "technology": "Technology",
    "energy & utilities": "Energy",
    "energy": "Energy",
    "oil & gas": "Energy",
    "consumer staples": "FMCG",
    "fmcg": "FMCG",
    "healthcare": "Healthcare",
    "pharma": "Healthcare",
    "automobile": "Automobile",
    "automobile & auto components": "Automobile",
    "auto": "Automobile",
    "industrials": "Industrials",
    "capital goods": "Industrials",
    "metals & mining": "Metals & Mining",
    "metals": "Metals & Mining",
    "materials": "Metals & Mining",
    "communication": "Telecom",
    "telecom": "Telecom",
    "utilities": "Utilities",
    "power": "Utilities",
    "real estate": "Real Estate",
    "realty": "Real Estate",
    "chemicals": "Chemicals",
    "infrastructure": "Infrastructure",
    "consumer discretionary": "Consumer Discretionary",
    "consumer services": "Consumer Discretionary",
}


def _normalize_sector(raw_sector: Optional[str], sym: str = "") -> str:
    """Normalize Groww/NSE/broker sector labels into canonical DEFAULT_BENCHMARK_SECTORS keys."""
    sym_u = (sym or "").upper().strip()
    if sym_u in DEFAULT_SYMBOL_SECTOR_MAP:
        return DEFAULT_SYMBOL_SECTOR_MAP[sym_u]
    sec_s = (raw_sector or "").strip()
    if not sec_s:
        return "Other / Diversified"
    mapped = _CANONICAL_SECTOR_ALIASES.get(sec_s.lower())
    return mapped or sec_s


# ─── SEBI Market-Cap Classification Knowledge Base ───────────────────────────
# Large Cap: NIFTY 100 / Top 100 Indian Companies
# Mid Cap: NIFTY Midcap 150 (Rank 101 - 250)
# Small Cap: NIFTY Smallcap 250+ (Rank 251+)
MARKET_CAP_CATEGORY_MAP: Dict[str, str] = {
    # Large Cap (Top 100)
    "HDFCBANK": "LARGE_CAP", "ICICIBANK": "LARGE_CAP", "RELIANCE": "LARGE_CAP", "INFY": "LARGE_CAP",
    "TCS": "LARGE_CAP", "ITC": "LARGE_CAP", "LT": "LARGE_CAP", "SBIN": "LARGE_CAP",
    "AXISBANK": "LARGE_CAP", "KOTAKBANK": "LARGE_CAP", "BHARTIARTL": "LARGE_CAP", "MARUTI": "LARGE_CAP",
    "HCLTECH": "LARGE_CAP", "TATAMOTORS": "LARGE_CAP", "SUNPHARMA": "LARGE_CAP", "ONGC": "LARGE_CAP",
    "NTPC": "LARGE_CAP", "POWERGRID": "LARGE_CAP", "TITAN": "LARGE_CAP", "TATASTEEL": "LARGE_CAP",
    "COALINDIA": "LARGE_CAP", "ADANIENT": "LARGE_CAP", "ADANIPORTS": "LARGE_CAP", "ASIANPAINT": "LARGE_CAP",
    "BAJAJFINSV": "LARGE_CAP", "BAJFINANCE": "LARGE_CAP", "MM": "LARGE_CAP", "M&M": "LARGE_CAP",
    "WIPRO": "LARGE_CAP", "ULTRACEMCO": "LARGE_CAP", "TECHM": "LARGE_CAP", "NESTLEIND": "LARGE_CAP",
    "JSWSTEEL": "LARGE_CAP", "GRASIM": "LARGE_CAP", "HINDALCO": "LARGE_CAP", "CIPLA": "LARGE_CAP",
    "DRREDDY": "LARGE_CAP", "BPCL": "LARGE_CAP", "EICHERMOT": "LARGE_CAP", "DIVISLAB": "LARGE_CAP",
    "HEROMOTOCO": "LARGE_CAP", "APOLLOHOSP": "LARGE_CAP", "BRITANNIA": "LARGE_CAP", "TATACONSUM": "LARGE_CAP",
    "LTIM": "LARGE_CAP", "SBILIFE": "LARGE_CAP", "HDFCLIFE": "LARGE_CAP", "BAJAJ-AUTO": "LARGE_CAP",
    "BAJAJHLDNG": "LARGE_CAP", "JIOFIN": "LARGE_CAP", "BEL": "LARGE_CAP", "HAL": "LARGE_CAP",
    "SIEMENS": "LARGE_CAP", "ABB": "LARGE_CAP", "DLF": "LARGE_CAP", "VBL": "LARGE_CAP",
    "TRENT": "LARGE_CAP", "CHOLAFIN": "LARGE_CAP", "INDHOTEL": "LARGE_CAP", "ZOMATO": "LARGE_CAP",
    "GOOGL": "LARGE_CAP", "MSFT": "LARGE_CAP",

    # Mid Cap (Rank 101 - 250)
    "MAXHEALTH": "MID_CAP", "FEDERALBNK": "MID_CAP", "TATACOMM": "MID_CAP", "APOLLOTYRE": "MID_CAP",
    "BALKRISIND": "MID_CAP", "COFORGE": "MID_CAP", "PERSISTENT": "MID_CAP", "AUROPHARMA": "MID_CAP",
    "BSOFT": "MID_CAP", "KPITTECH": "MID_CAP", "OFSS": "MID_CAP", "TATAELXSI": "MID_CAP",
    "PIIND": "MID_CAP", "SRF": "MID_CAP", "AARTIIND": "MID_CAP", "DEEPAKNTR": "MID_CAP",
    "TATACHEM": "MID_CAP", "ATUL": "MID_CAP", "LUPIN": "MID_CAP", "CUMMINSIND": "MID_CAP",
    "POLYCAB": "MID_CAP", "ASTRAL": "MID_CAP", "VOLTAS": "MID_CAP", "JUBLFOOD": "MID_CAP",
    "CROMPTON": "MID_CAP", "ESCORTS": "MID_CAP", "BHEL": "MID_CAP", "CONCOR": "MID_CAP",
    "PRESTIGE": "MID_CAP", "OBEROIRLTY": "MID_CAP", "GODREJPROP": "MID_CAP", "L&TFH": "MID_CAP",

    # Small Cap (Rank 251+)
    "BIKAJI": "SMALL_CAP", "IRB": "SMALL_CAP", "ARVIND": "SMALL_CAP", "AEGISLOG": "SMALL_CAP",
    "RBLBANK": "SMALL_CAP", "HINDCOPPER": "SMALL_CAP", "HFCL": "SMALL_CAP", "BRIGADE": "SMALL_CAP",
    "NH": "SMALL_CAP", "CCL": "SMALL_CAP", "KIMS": "SMALL_CAP", "GALAXYSURF": "SMALL_CAP",
    "PNCINFRA": "SMALL_CAP", "MEDANTA": "SMALL_CAP", "CAMS": "SMALL_CAP", "ROUTE": "SMALL_CAP",
    "TASTYBITES": "SMALL_CAP", "GRAVITA": "SMALL_CAP", "CMSINFO": "SMALL_CAP", "MAPMYINDIA": "SMALL_CAP",
    "KAYNES": "SMALL_CAP", "TEJASNET": "SMALL_CAP", "SAFARI": "SMALL_CAP"
}

MARKET_CAP_RISK_PROFILES: Dict[str, Dict[str, Any]] = {
    "CONSERVATIVE": {
        "LARGE_CAP": 75.0,
        "MID_CAP": 20.0,
        "SMALL_CAP": 5.0,
        "max_small_cap_tolerance": 8.0,
        "label": "Conservative (Capital Preservation)"
    },
    "MODERATE": {
        "LARGE_CAP": 60.0,
        "MID_CAP": 25.0,
        "SMALL_CAP": 15.0,
        "max_small_cap_tolerance": 18.0,
        "label": "Moderate (Balanced Growth)"
    },
    "AGGRESSIVE": {
        "LARGE_CAP": 45.0,
        "MID_CAP": 35.0,
        "SMALL_CAP": 20.0,
        "max_small_cap_tolerance": 25.0,
        "label": "Aggressive (High Alpha Seeking)"
    }
}

def resolve_market_cap_tier(symbol: str, fund_category: Optional[str] = None) -> str:
    sym = (symbol or "").strip().upper()
    if sym in MARKET_CAP_CATEGORY_MAP:
        return MARKET_CAP_CATEGORY_MAP[sym]
    cat = (fund_category or "").strip().lower()
    if "small" in cat:
        return "SMALL_CAP"
    if "mid" in cat:
        return "MID_CAP"
    return "LARGE_CAP"


# ─── Smart Beta Factor Attribution Knowledge Base ──────────────────────────────
# Baseline factor exposures for standard broad-market benchmark (NIFTY 50 / equal-risk)
DEFAULT_BENCHMARK_FACTORS: Dict[str, Dict[str, Any]] = {
    "QUALITY": {
        "label": "Quality",
        "benchmark_weight": 28.0,
        "description": "High ROE/ROCE, clean balance sheet, strong free cash flow & pricing power.",
        "hedging_etf": "NIFTYQLTY30",
        "etf_name": "Nippon India Nifty Quality 30 ETF"
    },
    "VALUE": {
        "label": "Value",
        "benchmark_weight": 22.0,
        "description": "Low P/E, attractive P/B multiples, high dividend yield and tangible asset backing.",
        "hedging_etf": "NV20",
        "etf_name": "Nippon India Nifty 50 Value 20 ETF"
    },
    "MOMENTUM": {
        "label": "Momentum",
        "benchmark_weight": 18.0,
        "description": "6M/12M relative price strength, alpha trend persistence and earnings acceleration.",
        "hedging_etf": "NIFTYMOM30",
        "etf_name": "UTI Nifty200 Momentum 30 ETF"
    },
    "LOW_VOLATILITY": {
        "label": "Low Volatility",
        "benchmark_weight": 16.0,
        "description": "Subdued historical variance, lower market beta (<0.85) and drawdown resilience.",
        "hedging_etf": "LOWVOL",
        "etf_name": "ICICI Prudential Nifty Low Vol 30 ETF"
    },
    "GROWTH": {
        "label": "Growth",
        "benchmark_weight": 16.0,
        "description": "High revenue & EPS expansion rate (>15% CAGR), reinvestment runway and capex cycle.",
        "hedging_etf": "MID150BEES",
        "etf_name": "Mirae Asset Nifty Midcap 150 ETF"
    }
}

DEFAULT_SYMBOL_FACTOR_MAP: Dict[str, str] = {
    # Quality
    "TCS": "QUALITY", "INFY": "QUALITY", "HCLTECH": "QUALITY", "ITC": "QUALITY",
    "NESTLEIND": "QUALITY", "BRITANNIA": "QUALITY", "TITAN": "QUALITY", "HINDUNILVR": "QUALITY",
    "ASIANPAINT": "QUALITY", "SUNPHARMA": "QUALITY", "DIVISLAB": "QUALITY", "COALINDIA": "QUALITY",
    "BIKAJI": "QUALITY", "TASTYBITES": "QUALITY", "GOOGL": "QUALITY", "MSFT": "QUALITY",
    "BAJAJHLDNG": "QUALITY", "CAMS": "QUALITY",

    # Value
    "SBIN": "VALUE", "ONGC": "VALUE", "NTPC": "VALUE", "POWERGRID": "VALUE",
    "BPCL": "VALUE", "TATASTEEL": "VALUE", "JSWSTEEL": "VALUE", "HINDALCO": "VALUE",
    "BANKBARODA": "VALUE", "GAIL": "VALUE", "IOC": "VALUE", "BHEL": "VALUE",
    "ARVIND": "VALUE", "AEGISLOG": "VALUE", "HINDCOPPER": "VALUE", "IRB": "VALUE",
    "PNCINFRA": "VALUE", "CONCOR": "VALUE", "TATACHEM": "VALUE",

    # Momentum
    "BHARTIARTL": "MOMENTUM", "BEL": "MOMENTUM", "HAL": "MOMENTUM", "TRENT": "MOMENTUM",
    "ZOMATO": "MOMENTUM", "MAXHEALTH": "MOMENTUM", "INDHOTEL": "MOMENTUM", "PERSISTENT": "MOMENTUM",
    "COFORGE": "MOMENTUM", "KPITTECH": "MOMENTUM", "POLYCAB": "MOMENTUM", "KAYNES": "MOMENTUM",
    "GRAVITA": "MOMENTUM", "BSOFT": "MOMENTUM", "APOLLOTYRE": "MOMENTUM", "BALKRISIND": "MOMENTUM",
    "TATACOMM": "MOMENTUM", "HFCL": "MOMENTUM", "TEJASNET": "MOMENTUM",

    # Low Volatility
    "HDFCBANK": "LOW_VOLATILITY", "ICICIBANK": "LOW_VOLATILITY", "KOTAKBANK": "LOW_VOLATILITY",
    "CIPLA": "LOW_VOLATILITY", "DRREDDY": "LOW_VOLATILITY", "HDFCLIFE": "LOW_VOLATILITY",
    "SBILIFE": "LOW_VOLATILITY", "DABUR": "LOW_VOLATILITY", "MARICO": "LOW_VOLATILITY",
    "COLPAL": "LOW_VOLATILITY", "PGHL": "LOW_VOLATILITY", "NH": "LOW_VOLATILITY",
    "MEDANTA": "LOW_VOLATILITY", "KIMS": "LOW_VOLATILITY",

    # Growth
    "RELIANCE": "GROWTH", "LT": "GROWTH", "AXISBANK": "GROWTH", "BAJFINANCE": "GROWTH",
    "BAJAJFINSV": "GROWTH", "TATAMOTORS": "GROWTH", "MARUTI": "GROWTH", "MM": "GROWTH",
    "M&M": "GROWTH", "EICHERMOT": "GROWTH", "JIOFIN": "GROWTH", "APOLLOHOSP": "GROWTH",
    "FEDERALBNK": "GROWTH", "AUROPHARMA": "GROWTH", "RBLBANK": "GROWTH", "ASTRAL": "GROWTH",
    "VOLTAS": "GROWTH", "JUBLFOOD": "GROWTH", "GODREJPROP": "GROWTH", "PRESTIGE": "GROWTH"
}

def resolve_stock_factor(symbol: str, sector: Optional[str] = None) -> str:
    sym = (symbol or "").strip().upper()
    if sym in DEFAULT_SYMBOL_FACTOR_MAP:
        return DEFAULT_SYMBOL_FACTOR_MAP[sym]
    sec = (sector or "").strip().lower()
    if "tech" in sec or "fmcg" in sec:
        return "QUALITY"
    if "energy" in sec or "metal" in sec or "utilit" in sec:
        return "VALUE"
    if "health" in sec:
        return "LOW_VOLATILITY"
    if "telecom" in sec or "infra" in sec:
        return "MOMENTUM"
    return "GROWTH"


_OVERLAP_CACHE: Dict[Tuple[Any, ...], Tuple[float, Dict[str, Any]]] = {}
_OVERLAP_CACHE_TTL = 120.0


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
        cache_fp = (
            tuple(sorted((str(m.get("tradingsymbol") or m.get("fund_name") or ""), round(float(m.get("current_value") or m.get("currentValue") or 0), 0)) for m in (mf_holdings or []))),
            tuple(sorted((str(h.get("symbol") or h.get("tradingsymbol") or ""), round(float(h.get("qty") or h.get("quantity") or 0), 2)) for h in (stock_holdings or []))),
            tuple(sorted((str(s.get("fund_name") or s.get("tradingsymbol") or ""), str(s.get("status") or ""), round(float(s.get("installment_amount") or 0), 0)) for s in (sips or []))),
        )
        now_m = time.monotonic()
        cached_item = _OVERLAP_CACHE.get(cache_fp)
        if cached_item is not None and (now_m - cached_item[0]) < _OVERLAP_CACHE_TTL:
            return cached_item[1]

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
                "market_cap_distribution": {
                    "tiers": [],
                    "drift_index": 0.0,
                    "drift_rating": "OPTIMAL",
                    "target_profile": "MODERATE",
                    "target_profiles": MARKET_CAP_RISK_PROFILES,
                    "rebalancing_blueprint": None
                },
                "factor_attribution": {
                    "factors": [],
                    "factor_concentration_index": 0.0,
                    "style_bias_rating": "BALANCED_MULTI_FACTOR",
                    "hedging_recommendations": []
                },
                "stress_testing": {
                    "selected_scenario": None,
                    "simulated_pnl_rupee": 0.0,
                    "simulated_pnl_pct": 0.0,
                    "resilience_rating": "HIGH_RESILIENCE",
                    "var_metrics": {},
                    "defensive_hedging_blueprint": None,
                    "sector_impacts": [],
                    "all_scenario_comparisons": [],
                    "available_scenarios": []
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

        parsed_inputs: List[Tuple[int, str, str, float, str]] = []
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

            isin_arg = str(raw_s or "").strip().upper()
            if not isin_arg.startswith("INF"):
                isin_arg = ""
            parsed_inputs.append((idx, fund_name, fund_symbol, cur_val, isin_arg))

        # Resolve all scheme constituents in parallel instead of sequential network requests
        with ThreadPoolExecutor(max_workers=min(8, max(1, len(parsed_inputs)))) as pool:
            resolved_constituents = list(
                pool.map(lambda row: _resolve_fund_constituents(row[1], row[4]), parsed_inputs)
            )

        fund_profiles: List[Dict[str, Any]] = []
        for (idx, fund_name, fund_symbol, cur_val, _), (category, top_holdings) in zip(parsed_inputs, resolved_constituents):
            mf = mf_holdings[idx]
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
                        "fund_a_account_id": f1.get("account_id", ""),
                        "fund_a_broker": f1.get("broker", ""),
                        "fund_a_has_sip": has_sip_1,
                        "fund_a_sip_commitment": f1.get("monthly_sip_commitment", 0.0),
                        "fund_b_id": f2["id"],
                        "fund_b_name": f2["name"],
                        "fund_b_symbol": f2.get("symbol", ""),
                        "fund_b_account_id": f2.get("account_id", ""),
                        "fund_b_broker": f2.get("broker", ""),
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
        mf_mcap_val: Dict[str, float] = {"LARGE_CAP": 0.0, "MID_CAP": 0.0, "SMALL_CAP": 0.0}
        mf_mcap_funds: Dict[str, Dict[str, float]] = {"LARGE_CAP": {}, "MID_CAP": {}, "SMALL_CAP": {}}
        mf_mcap_stocks: Dict[str, Dict[str, float]] = {"LARGE_CAP": {}, "MID_CAP": {}, "SMALL_CAP": {}}
        mf_factor_val: Dict[str, float] = {k: 0.0 for k in DEFAULT_BENCHMARK_FACTORS}
        mf_factor_funds: Dict[str, Dict[str, float]] = {k: {} for k in DEFAULT_BENCHMARK_FACTORS}
        mf_factor_stocks: Dict[str, Dict[str, float]] = {k: {} for k in DEFAULT_BENCHMARK_FACTORS}
        all_unique_symbols: Set[str] = set()

        for f in fund_profiles:
            f_val = f["value"]
            for h in f["holdings"]:
                sym = h["symbol"]
                all_unique_symbols.add(sym)
                sec = _normalize_sector(h.get("sector"), sym)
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

                # Track Market-Cap Allocation from Mutual Funds
                mcap_tier = resolve_market_cap_tier(sym, f.get("category"))
                mf_mcap_val[mcap_tier] = mf_mcap_val.get(mcap_tier, 0.0) + stock_rupee_val
                mf_mcap_funds[mcap_tier][f["name"]] = mf_mcap_funds[mcap_tier].get(f["name"], 0.0) + stock_rupee_val
                mf_mcap_stocks[mcap_tier][sym] = mf_mcap_stocks[mcap_tier].get(sym, 0.0) + stock_rupee_val

                # Track Smart Beta Factor Exposure from Mutual Funds
                f_factor = resolve_stock_factor(sym, sec)
                mf_factor_val[f_factor] = mf_factor_val.get(f_factor, 0.0) + stock_rupee_val
                mf_factor_funds[f_factor][f["name"]] = mf_factor_funds[f_factor].get(f["name"], 0.0) + stock_rupee_val
                mf_factor_stocks[f_factor][sym] = mf_factor_stocks[f_factor].get(sym, 0.0) + stock_rupee_val

        # Map Direct Equities for Combined Exposure & Sector Attribution
        direct_stock_map: Dict[str, float] = {}
        direct_price_map: Dict[str, float] = {}
        direct_sector_aggregate: Dict[str, float] = {}
        direct_sector_stocks: Dict[str, List[Dict[str, Any]]] = {}
        direct_mcap_val: Dict[str, float] = {"LARGE_CAP": 0.0, "MID_CAP": 0.0, "SMALL_CAP": 0.0}
        direct_mcap_stocks: Dict[str, List[Dict[str, Any]]] = {"LARGE_CAP": [], "MID_CAP": [], "SMALL_CAP": []}
        direct_factor_val: Dict[str, float] = {k: 0.0 for k in DEFAULT_BENCHMARK_FACTORS}
        direct_factor_stocks: Dict[str, List[Dict[str, Any]]] = {k: [] for k in DEFAULT_BENCHMARK_FACTORS}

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

                    sec = _normalize_sector(s.get("sector"), sym)
                    direct_sector_aggregate[sec] = direct_sector_aggregate.get(sec, 0.0) + val
                    if sec not in direct_sector_stocks:
                        direct_sector_stocks[sec] = []
                    direct_sector_stocks[sec].append({
                        "symbol": sym,
                        "name": s.get("name") or sym,
                        "value": round(val, 2)
                    })

                    # Track Market-Cap Allocation from Direct Demat Equities
                    mcap_tier = resolve_market_cap_tier(sym)
                    direct_mcap_val[mcap_tier] = direct_mcap_val.get(mcap_tier, 0.0) + val
                    direct_mcap_stocks[mcap_tier].append({
                        "symbol": sym,
                        "name": s.get("name") or sym,
                        "value": round(val, 2)
                    })

                    # Track Smart Beta Factor Exposure from Direct Demat Equities
                    f_factor = resolve_stock_factor(sym, sec)
                    direct_factor_val[f_factor] = direct_factor_val.get(f_factor, 0.0) + val
                    direct_factor_stocks[f_factor].append({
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
                "market_cap_tier": resolve_market_cap_tier(sym, data["sector"]),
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

        # 5. Unified Market-Cap Allocation & Look-Through Drift Analysis
        tier_names = {
            "LARGE_CAP": "Large Cap (Top 100)",
            "MID_CAP": "Mid Cap (101 - 250)",
            "SMALL_CAP": "Small & Micro Cap (251+)"
        }
        mod_profile = MARKET_CAP_RISK_PROFILES["MODERATE"]
        mcap_tier_list = []
        total_drift_sum = 0.0

        classified_mcap_total = sum(
            direct_mcap_val.get(t, 0.0) + mf_mcap_val.get(t, 0.0)
            for t in ["LARGE_CAP", "MID_CAP", "SMALL_CAP"]
        )
        classified_mf_total = sum(
            mf_mcap_val.get(t, 0.0)
            for t in ["LARGE_CAP", "MID_CAP", "SMALL_CAP"]
        )
        unmapped_mf_value = round(max(0.0, total_mf_value - classified_mf_total), 2)
        unmapped_portfolio_pct = (
            round((unmapped_mf_value / combined_portfolio_total * 100.0), 2)
            if combined_portfolio_total > 0 else 0.0
        )

        for tier in ["LARGE_CAP", "MID_CAP", "SMALL_CAP"]:
            d_val = direct_mcap_val.get(tier, 0.0)
            m_val = mf_mcap_val.get(tier, 0.0)
            comb_val = d_val + m_val

            comb_pct = round((comb_val / classified_mcap_total * 100.0), 2) if classified_mcap_total > 0 else 0.0
            d_pct = round((d_val / direct_portfolio_total * 100.0), 2) if direct_portfolio_total > 0 else 0.0
            m_pct = round((m_val / classified_mf_total * 100.0), 2) if classified_mf_total > 0 else 0.0

            tgt_pct = mod_profile[tier]
            delta_pct = round(comb_pct - tgt_pct, 2)
            total_drift_sum += abs(delta_pct)

            # Drift risk classification
            if tier == "SMALL_CAP" and comb_pct > mod_profile["max_small_cap_tolerance"]:
                status = "VOLATILITY_HAZARD"
                color = "CRITICAL"
            elif delta_pct > 6.0:
                status = "OVERWEIGHT"
                color = "WARNING"
            elif delta_pct < -6.0:
                status = "UNDERWEIGHT"
                color = "ACCENT"
            else:
                status = "OPTIMAL"
                color = "POSITIVE"

            top_direct = sorted(direct_mcap_stocks.get(tier, []), key=lambda x: x["value"], reverse=True)[:3]
            top_funds = []
            if tier in mf_mcap_funds:
                sorted_f = sorted(mf_mcap_funds[tier].items(), key=lambda x: x[1], reverse=True)[:3]
                top_funds = [{"fund_name": fn, "allocated_value": round(fv, 2)} for fn, fv in sorted_f]

            mcap_tier_list.append({
                "tier": tier,
                "label": tier_names[tier],
                "combined_value": round(comb_val, 2),
                "combined_weight_pct": comb_pct,
                "direct_value": round(d_val, 2),
                "direct_weight_pct": d_pct,
                "mf_value": round(m_val, 2),
                "mf_weight_pct": m_pct,
                "target_weight_pct": tgt_pct,
                "active_delta_pct": delta_pct,
                "status": status,
                "color": color,
                "top_direct_contributors": top_direct,
                "top_mf_contributors": top_funds
            })

        drift_index = round(total_drift_sum / 2.0, 1)
        if drift_index > 15.0:
            drift_rating = "HIGH_DRIFT"
        elif drift_index > 8.0:
            drift_rating = "MODERATE_DRIFT"
        else:
            drift_rating = "BALANCED"

        # Market-Cap Inflow Steering Blueprint
        small_cap_item = next((t for t in mcap_tier_list if t["tier"] == "SMALL_CAP"), None)

        mcap_blueprint = None
        if small_cap_item and small_cap_item["status"] in ("VOLATILITY_HAZARD", "OVERWEIGHT") and combined_portfolio_total > 50000:
            comb_w = float(str(small_cap_item.get("combined_weight_pct", 0.0)))
            tgt_w = float(str(small_cap_item.get("target_weight_pct", 0.0)))
            excess_small_pct = max(0.0, comb_w - tgt_w)
            suggested_shift = round((excess_small_pct / 100.0) * combined_portfolio_total, 2)
            suggested_monthly_sip = round(max(2500.0, suggested_shift / 6.0), -2)
            mcap_blueprint = {
                "action": "STEER_SIP_INFLOWS",
                "source_tier": "SMALL_CAP",
                "target_tier": "LARGE_CAP",
                "excess_small_cap_pct": excess_small_pct,
                "excess_capital": suggested_shift,
                "suggested_monthly_sip_shift": suggested_monthly_sip,
                "rationale": (
                    f"Your unified look-through small-cap exposure is {small_cap_item['combined_weight_pct']}% "
                    f"(Target: {small_cap_item['target_weight_pct']}%, Active Delta: +{small_cap_item['active_delta_pct']}%). "
                    f"To mitigate sudden small-cap liquidity squeeze without triggering capital gains taxes on Demat shares, "
                    f"steer ₹{suggested_monthly_sip:,.0f}/month of upcoming SIP inflows toward Large/Flexi Cap schemes until equilibrium is restored."
                )
            }

        market_cap_distribution = {
            "tiers": mcap_tier_list,
            "drift_index": drift_index,
            "drift_rating": drift_rating,
            "target_profile": "MODERATE",
            "target_profiles": MARKET_CAP_RISK_PROFILES,
            "rebalancing_blueprint": mcap_blueprint,
            "classified_total": round(classified_mcap_total, 2),
            "unmapped_mf_value": unmapped_mf_value,
            "unmapped_portfolio_pct": unmapped_portfolio_pct,
        }

        # 6. Multi-Asset Smart Beta Factor Attribution Radar ("Factor Tilt Engine")
        factor_list: List[Dict[str, Any]] = []
        total_fci_sum = 0.0
        overweight_factors: List[Tuple[str, float, Dict[str, Any]]] = []
        deficit_factors: List[Tuple[str, float, Dict[str, Any]]] = []

        for f_key, f_meta in DEFAULT_BENCHMARK_FACTORS.items():
            d_val = direct_factor_val.get(f_key, 0.0)
            m_val = mf_factor_val.get(f_key, 0.0)
            comb_val = d_val + m_val

            comb_pct = round((comb_val / combined_portfolio_total * 100.0), 2) if combined_portfolio_total > 0 else 0.0
            d_pct = round((d_val / direct_portfolio_total * 100.0), 2) if direct_portfolio_total > 0 else 0.0
            m_pct = round((m_val / total_mf_value * 100.0), 2) if total_mf_value > 0 else 0.0

            bench_pct = f_meta["benchmark_weight"]
            active_tilt = round(comb_pct - bench_pct, 2)
            total_fci_sum += abs(active_tilt)

            if active_tilt >= 8.0 or comb_pct >= 38.0:
                status = "HIGH_CONCENTRATION"
                color = "CRITICAL"
                overweight_factors.append((f_key, active_tilt, f_meta))
            elif active_tilt >= 3.5:
                status = "OVERWEIGHT"
                color = "WARNING"
                overweight_factors.append((f_key, active_tilt, f_meta))
            elif active_tilt <= -8.0 or (combined_portfolio_total > 50000 and comb_pct <= 4.0):
                status = "DEFICIT"
                color = "ACCENT"
                deficit_factors.append((f_key, active_tilt, f_meta))
            elif active_tilt <= -3.0:
                status = "UNDERWEIGHT"
                color = "MUTED"
                deficit_factors.append((f_key, active_tilt, f_meta))
            else:
                status = "BALANCED"
                color = "POSITIVE"

            top_direct = sorted(direct_factor_stocks.get(f_key, []), key=lambda x: x["value"], reverse=True)[:3]
            top_funds = []
            if f_key in mf_factor_funds:
                sorted_f = sorted(mf_factor_funds[f_key].items(), key=lambda x: x[1], reverse=True)[:3]
                top_funds = [{"fund_name": fn, "allocated_value": round(fv, 2)} for fn, fv in sorted_f]
            top_stocks = []
            if f_key in mf_factor_stocks:
                sorted_s = sorted(mf_factor_stocks[f_key].items(), key=lambda x: x[1], reverse=True)[:3]
                top_stocks = [{"symbol": sn, "value": round(sv, 2)} for sn, sv in sorted_s]

            factor_list.append({
                "factor": f_key,
                "label": f_meta["label"],
                "description": f_meta["description"],
                "hedging_etf": f_meta["hedging_etf"],
                "etf_name": f_meta["etf_name"],
                "combined_value": round(comb_val, 2),
                "combined_weight_pct": comb_pct,
                "direct_value": round(d_val, 2),
                "direct_weight_pct": d_pct,
                "mf_value": round(m_val, 2),
                "mf_weight_pct": m_pct,
                "benchmark_weight_pct": bench_pct,
                "active_tilt_pct": active_tilt,
                "status": status,
                "color": color,
                "top_direct_contributors": top_direct,
                "top_mf_contributors": top_funds,
                "top_stock_constituents": top_stocks
            })

        fci = round(total_fci_sum / 2.0, 1)
        if fci >= 14.0:
            style_bias_rating = "HIGH_STYLE_BIAS"
        elif fci >= 8.0:
            style_bias_rating = "MODERATE_TILT"
        else:
            style_bias_rating = "BALANCED_MULTI_FACTOR"

        # Generate smart beta factor hedging recommendations
        hedging_recommendations = []
        if deficit_factors and combined_portfolio_total > 50000:
            for d_key, d_tilt, d_meta in deficit_factors:
                gap_pct = abs(d_tilt)
                gap_rupee = round((gap_pct / 100.0) * combined_portfolio_total, 2)
                suggested_sip = round(max(2000.0, gap_rupee / 6.0), -2)
                hedging_recommendations.append({
                    "factor": d_key,
                    "label": d_meta["label"],
                    "hedging_etf": d_meta["hedging_etf"],
                    "etf_name": d_meta["etf_name"],
                    "active_tilt_pct": d_tilt,
                    "capital_deficit": gap_rupee,
                    "suggested_sip_boost": suggested_sip,
                    "rationale": (
                        f"Your portfolio is underweighted in {d_meta['label']} by {abs(d_tilt)}% "
                        f"relative to standard smart beta baselines. Allocate ₹{suggested_sip:,.0f}/month to {d_meta['hedging_etf']} "
                        f"({d_meta['etf_name']}) or reallocate from overweight factors to neutralize single-factor cyclicality."
                    )
                })

        factor_attribution = {
            "factors": factor_list,
            "factor_concentration_index": fci,
            "style_bias_rating": style_bias_rating,
            "hedging_recommendations": hedging_recommendations
        }

        # 7. Portfolio Overlap Index (0 - 100) & SIP Inflow Conflict Analysis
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

        # Market-Cap Drift AI Observation
        if small_cap_item and small_cap_item["status"] in ("VOLATILITY_HAZARD", "OVERWEIGHT"):
            observations.append({
                "id": "obs_mcap_small_cap_hazard",
                "severity": "CRITICAL" if small_cap_item["status"] == "VOLATILITY_HAZARD" else "WARNING",
                "category": "MARKET_CAP_DRIFT",
                "title": f"Look-Through Small-Cap Drift ({small_cap_item['combined_weight_pct']}%)",
                "message": (
                    f"Direct Demat equities (₹{small_cap_item['direct_value']:,.0f}) and mutual fund look-through (₹{small_cap_item['mf_value']:,.0f}) "
                    f"combine to place {small_cap_item['combined_weight_pct']}% of your wealth into small & micro caps "
                    f"(Moderate Target: {small_cap_item['target_weight_pct']}%, Active Tilt: +{small_cap_item['active_delta_pct']}%). "
                    f"Consider steering upcoming SIP inflows toward Large/Flexi Cap schemes to curb volatility."
                ),
                "tier": "SMALL_CAP",
                "combined_weight_pct": small_cap_item["combined_weight_pct"],
                "target_weight_pct": small_cap_item["target_weight_pct"],
                "active_delta_pct": small_cap_item["active_delta_pct"]
            })

        # Smart Beta Style Bias AI Observation
        if fci >= 12.0 or (overweight_factors and overweight_factors[0][1] >= 10.0):
            top_ow = overweight_factors[0] if overweight_factors else None
            factor_name = top_ow[2]["label"] if top_ow else "Active Factor"
            active_tilt_val = top_ow[1] if top_ow else fci
            hedge_etf = hedging_recommendations[0]["hedging_etf"] if hedging_recommendations else "NIFTYQLTY30"
            observations.append({
                "id": "obs_factor_style_bias",
                "severity": "CRITICAL" if fci >= 16.0 else "WARNING",
                "category": "STYLE_FACTOR_BIAS",
                "title": f"Smart Beta Style Bias: {factor_name} Overweight (FCI: {fci})",
                "message": (
                    f"Your consolidated portfolio exhibits a Factor Concentration Index (FCI) of {fci} "
                    f"with a heavy +{active_tilt_val}% active tilt in {factor_name}. "
                    f"Prolonged style drift can lead to multi-quarter relative underperformance when market regimes rotate. "
                    f"Consider hedging via complementary factor ETFs (e.g. {hedge_etf}) or steering new SIP inflows to balance exposure."
                ),
                "factor_concentration_index": fci,
                "style_bias_rating": style_bias_rating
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

        # 8. Historical Crisis Scenario & Stress-Test Simulation ("Crash & Black Swan Simulator")
        from orchestrator.portfolio_stress_engine import PortfolioStressEngine
        stress_engine = PortfolioStressEngine()
        stress_testing = stress_engine.simulate_stress_test(
            unified_sectors=unified_sectors,
            market_cap_distribution=market_cap_distribution,
            combined_portfolio_total=combined_portfolio_total,
            direct_portfolio_total=direct_portfolio_total,
            total_mf_value=total_mf_value,
            selected_scenario_id="COVID_2020",
            shock_multiplier=1.0
        )

        result_payload = {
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
            "market_cap_distribution": market_cap_distribution,
            "factor_attribution": factor_attribution,
            "benchmark_factors": DEFAULT_BENCHMARK_FACTORS,
            "stress_testing": stress_testing,
            "observations": observations,
            "optimization_suggestions": suggestions,
            "total_mf_value": round(total_mf_value, 2),
            "direct_portfolio_total": round(direct_portfolio_total, 2),
            "combined_portfolio_total": round(combined_portfolio_total, 2),
            "unique_stocks_count": len(all_unique_symbols)
        }
        if len(_OVERLAP_CACHE) > 24:
            _OVERLAP_CACHE.pop(next(iter(_OVERLAP_CACHE)))
        _OVERLAP_CACHE[cache_fp] = (time.monotonic(), result_payload)
        return result_payload
