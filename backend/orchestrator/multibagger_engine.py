"""
India Equity Multibagger Research Engine.

Implements the 8-dimension (80-point) multibagger scoring framework, automated red-flag
detector, technical setup evaluator, and multi-horizon entry/stop-loss/target calculator
using live NSE market & fundamental data (yfinance + HistoricalDataService).
Zero synthetic/mock data: unavailable metrics are surfaced explicitly as None.
"""
from __future__ import annotations

import asyncio
import datetime
import logging
import math
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

import pandas as pd

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

_ANALYSIS_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
_CACHE_TTL = 900.0  # 15 minutes

INDIA_THEMES: Dict[str, Dict[str, Any]] = {
    "pli_electronics": {
        "id": "pli_electronics",
        "name": "PLI & Electronics Manufacturing",
        "cycle_stage": "Early-to-Mid Cycle",
        "tailwind": "Domestic electronics assembly, semiconductor OSAT, and EMS import substitution.",
        "symbols": ["DIXON", "KAYNES", "SYRMA", "AMBER", "PGEL", "BEL"],
    },
    "china_plus_one": {
        "id": "china_plus_one",
        "name": "China+1 & Specialty Chemicals",
        "cycle_stage": "Recovery / Early Cycle",
        "tailwind": "Global supply-chain diversification into Indian fluorochemicals, agrochem, and CRAMS.",
        "symbols": ["SRF", "NAVINFLUOR", "PIIND", "DEEPAKNTR", "AARTIIND", "CLEAN"],
    },
    "defence_indigenisation": {
        "id": "defence_indigenisation",
        "name": "Defence Indigenisation",
        "cycle_stage": "Mid Cycle",
        "tailwind": "Multi-year MoD order books, naval shipbuilding, radar electronics, and export push.",
        "symbols": ["HAL", "BEL", "MAZDOCK", "SOLARINDS", "DATAPATTNS", "BDL"],
    },
    "infra_capex": {
        "id": "infra_capex",
        "name": "Infrastructure & Capex Supercycle",
        "cycle_stage": "Mid Cycle",
        "tailwind": "Power transmission, rail modernisation, T&D equipment, and industrial automation.",
        "symbols": ["SIEMENS", "ABB", "CGPOWER", "POLYCAB", "RVNL", "LT"],
    },
    "ev_transition": {
        "id": "ev_transition",
        "name": "EV & Clean Mobility",
        "cycle_stage": "Early Cycle",
        "tailwind": "EV powertrains, two-wheeler electrification, precision auto components, and grid storage.",
        "symbols": ["M&M", "TVSMOTOR", "SONACOMS", "OLECTRA", "EXIDEIND", "KPITTECH"],
    },
    "digital_fintech": {
        "id": "digital_fintech",
        "name": "Digital India & Capital Market Infra",
        "cycle_stage": "Mid Cycle",
        "tailwind": "Financialization of savings, depositories, exchanges, and enterprise ER&D.",
        "symbols": ["CDSL", "BSE", "MCX", "ANGELONE", "PERSISTENT", "COFORGE"],
    },
    "healthcare_cdmo": {
        "id": "healthcare_cdmo",
        "name": "Healthcare, CDMO & Diagnostics",
        "cycle_stage": "Early-to-Mid Cycle",
        "tailwind": "US Biosecure Act CDMO tailwinds, specialty hospitals, and chronic therapies.",
        "symbols": ["DIVISLAB", "APOLLOHOSP", "MAXHEALTH", "LAURUSLABS", "SYNGENE", "SUNPHARMA"],
    },
    "semiconductors_osat": {
        "id": "semiconductors_osat",
        "name": "Semiconductors, OSAT & Precision Fab",
        "cycle_stage": "Early Cycle",
        "tailwind": "India Semiconductor Mission fabs, ATMP/OSAT packaging, and compound semiconductor equipment.",
        "symbols": ["CGPOWER", "KAYNES", "TATAELXSI", "BEL", "MOSCHIP", "SPEL"],
    },
    "renewables_solar": {
        "id": "renewables_solar",
        "name": "Renewables, Solar & Grid Storage",
        "cycle_stage": "Mid Cycle",
        "tailwind": "500 GW 2030 non-fossil target, solar module/cell manufacturing, and BESS grid storage.",
        "symbols": ["TATAPOWER", "JSWENERGY", "SUZLON", "INOXWIND", "KPIGREEN", "WAAREEENER"],
    },
    "water_env_infra": {
        "id": "water_env_infra",
        "name": "Water Treatment & Environmental Infra",
        "cycle_stage": "Early-to-Mid Cycle",
        "tailwind": "Industrial ZLD desalination, municipal sewage EPC, and Jal Jeevan Mission O&M.",
        "symbols": ["WABAG", "IONEXCHANG", "EMS", "THERMAX", "PRAJIND", "KPIL"],
    },
    "capital_goods": {
        "id": "capital_goods",
        "name": "Capital Goods & Industrial Machinery",
        "cycle_stage": "Mid Cycle",
        "tailwind": "Private capex revival, turbines, transformers, bearings, and factory automation.",
        "symbols": ["CUMMINSIND", "THERMAX", "ELGIEQUIP", "TRITURBINE", "SCHAEFFLER", "TIMKEN"],
    },
    "logistics_ports": {
        "id": "logistics_ports",
        "name": "Logistics, Ports & Supply Chain",
        "cycle_stage": "Early-to-Mid Cycle",
        "tailwind": "Dedicated Freight Corridor, container port expansion, and organized cold-chain 3PL.",
        "symbols": ["ADANIPORTS", "CONCOR", "GPPL", "BLUEDART", "DELHIVERY", "TCI"],
    },
}


def _clean_sym(symbol: str) -> str:
    s = (symbol or "").strip().upper()
    for suf in (".NS", ".BO", "-EQ", "-BE", "-BL", "-BZ"):
        if s.endswith(suf):
            s = s[: -len(suf)]
    return s


def _safe_num(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    except Exception:
        return None


def _calc_cagr(latest: Optional[float], oldest: Optional[float], years: int) -> Optional[float]:
    if latest is None or oldest is None or oldest <= 0 or latest <= 0 or years <= 0:
        return None
    try:
        return round(((latest / oldest) ** (1.0 / years) - 1.0) * 100.0, 2)
    except Exception:
        return None


def _pick_row(df: Optional[pd.DataFrame], keys: List[str]) -> Optional[pd.Series]:
    if df is None or df.empty:
        return None
    for k in keys:
        if k in df.index:
            return df.loc[k].dropna()
    return None


def _match_themes(sym: str, sector: str, industry: str) -> List[Dict[str, str]]:
    matched: List[Dict[str, str]] = []
    for t in INDIA_THEMES.values():
        if sym in t["symbols"]:
            matched.append({"id": t["id"], "name": t["name"], "cycle_stage": t["cycle_stage"]})
    if not matched:
        text = f"{sector} {industry}".lower()
        if any(w in text for w in ("electronic", "semiconductor", "consumer durable")):
            matched.append({"id": "pli_electronics", "name": INDIA_THEMES["pli_electronics"]["name"], "cycle_stage": "Early-to-Mid Cycle"})
        elif any(w in text for w in ("chemical", "specialty", "agro")):
            matched.append({"id": "china_plus_one", "name": INDIA_THEMES["china_plus_one"]["name"], "cycle_stage": "Recovery / Early Cycle"})
        elif any(w in text for w in ("aerospace", "defense", "defence")):
            matched.append({"id": "defence_indigenisation", "name": INDIA_THEMES["defence_indigenisation"]["name"], "cycle_stage": "Mid Cycle"})
        elif any(w in text for w in ("industrial", "engineering", "construction", "electrical", "power")):
            matched.append({"id": "infra_capex", "name": INDIA_THEMES["infra_capex"]["name"], "cycle_stage": "Mid Cycle"})
        elif any(w in text for w in ("auto", "battery")):
            matched.append({"id": "ev_transition", "name": INDIA_THEMES["ev_transition"]["name"], "cycle_stage": "Early Cycle"})
        elif any(w in text for w in ("software", "fintech", "capital markets", "financial")):
            matched.append({"id": "digital_fintech", "name": INDIA_THEMES["digital_fintech"]["name"], "cycle_stage": "Mid Cycle"})
        elif any(w in text for w in ("pharma", "health", "biotech", "hospital")):
            matched.append({"id": "healthcare_cdmo", "name": INDIA_THEMES["healthcare_cdmo"]["name"], "cycle_stage": "Early-to-Mid Cycle"})
    return matched


class MultibaggerResearchEngine:
    """Computes live 80-point multibagger scorecards for NSE equities."""

    def __init__(self) -> None:
        self.hist = HistoricalDataService()
        self._scan_task: Optional[asyncio.Task] = None
        self._scan_state: Dict[str, Any] = {
            "job_id": None,
            "status": "idle",
            "scope": "ALL_500",
            "sector": None,
            "stage1_universe_count": 0,
            "completed": 0,
            "total": 0,
            "progress_pct": 0.0,
            "current_symbol": "",
            "started_at": None,
            "completed_at": None,
            "error": None,
        }
        self._scan_results: List[Dict[str, Any]] = []

    def _fetch_yf_sync(self, sym: str) -> Dict[str, Any]:
        import yfinance as yf
        ticker = yf.Ticker(f"{sym}.NS")
        info = ticker.info or {}
        if not info.get("regularMarketPrice") and not info.get("currentPrice"):
            bse = yf.Ticker(f"{sym}.BO")
            bse_info = bse.info or {}
            if bse_info.get("regularMarketPrice") or bse_info.get("currentPrice"):
                ticker = bse
                info = bse_info

        with ThreadPoolExecutor(max_workers=3) as pool:
            f_inc = pool.submit(getattr, ticker, "income_stmt", None)
            f_bs = pool.submit(getattr, ticker, "balance_sheet", None)
            f_cf = pool.submit(getattr, ticker, "cashflow", None)
            return {
                "info": info,
                "inc": f_inc.result(),
                "bs": f_bs.result(),
                "cf": f_cf.result(),
            }

    async def analyze_symbol(self, raw_symbol: str, force_refresh: bool = False) -> Dict[str, Any]:
        sym = _clean_sym(raw_symbol)
        if not sym:
            raise ValueError("Invalid symbol")

        now = time.time()
        if not force_refresh and sym in _ANALYSIS_CACHE:
            ts, cached = _ANALYSIS_CACHE[sym]
            if (now - ts) < _CACHE_TTL:
                return cached

        to_date = datetime.date.today()
        from_date = to_date - datetime.timedelta(days=380)

        yf_task = asyncio.to_thread(self._fetch_yf_sync, sym)
        hist_task = self.hist.get_stock_history(sym, from_date, to_date)
        nifty_task = self.hist.get_index_history("^NSEI", from_date, to_date)

        yf_bundle, df, nifty_df = await asyncio.gather(yf_task, hist_task, nifty_task)
        info: Dict[str, Any] = yf_bundle.get("info") or {}
        inc: Optional[pd.DataFrame] = yf_bundle.get("inc")
        bs: Optional[pd.DataFrame] = yf_bundle.get("bs")
        cf: Optional[pd.DataFrame] = yf_bundle.get("cf")

        company_name = info.get("longName") or info.get("shortName") or sym
        sector = info.get("sector") or "Unknown"
        industry = info.get("industry") or "Unknown"
        market_cap = _safe_num(info.get("marketCap"))
        cmp_price = _safe_num(info.get("currentPrice") or info.get("regularMarketPrice"))

        # Financial Statement Ratios
        rev_row = _pick_row(inc, ["Total Revenue", "Operating Revenue"])
        pat_row = _pick_row(inc, ["Net Income", "Net Income Common Stockholders"])
        ebit_row = _pick_row(inc, ["EBIT", "Operating Income"])
        int_row = _pick_row(inc, ["Interest Expense", "Interest Expense Non Operating"])
        ocf_row = _pick_row(cf, ["Operating Cash Flow", "Cash Flow From Continuing Operating Activities"])
        capex_row = _pick_row(cf, ["Capital Expenditure"])
        assets_row = _pick_row(bs, ["Total Assets"])
        cur_liab_row = _pick_row(bs, ["Current Liabilities"])

        rev_cagr_3y = _calc_cagr(_safe_num(rev_row.iloc[0]), _safe_num(rev_row.iloc[-1]), len(rev_row) - 1) if rev_row is not None and len(rev_row) >= 2 else None
        pat_cagr_3y = _calc_cagr(_safe_num(pat_row.iloc[0]), _safe_num(pat_row.iloc[-1]), len(pat_row) - 1) if pat_row is not None and len(pat_row) >= 2 else None

        latest_pat = _safe_num(pat_row.iloc[0]) if pat_row is not None and len(pat_row) >= 1 else None
        latest_ocf = _safe_num(ocf_row.iloc[0]) if ocf_row is not None and len(ocf_row) >= 1 else None
        latest_capex = abs(_safe_num(capex_row.iloc[0]) or 0.0) if capex_row is not None and len(capex_row) >= 1 else None
        fcf = round(latest_ocf - latest_capex, 2) if (latest_ocf is not None and latest_capex is not None) else _safe_num(info.get("freeCashflow"))
        ocf_to_pat = round(latest_ocf / latest_pat, 2) if (latest_ocf is not None and latest_pat and latest_pat > 0) else None

        roce_pct: Optional[float] = None
        if ebit_row is not None and len(ebit_row) >= 1 and assets_row is not None and len(assets_row) >= 1:
            ebit_v = _safe_num(ebit_row.iloc[0])
            tot_assets = _safe_num(assets_row.iloc[0])
            cur_liab = _safe_num(cur_liab_row.iloc[0]) if cur_liab_row is not None and len(cur_liab_row) >= 1 else 0.0
            cap_employed = (tot_assets - (cur_liab or 0.0)) if tot_assets is not None else None
            if ebit_v is not None and cap_employed and cap_employed > 0:
                roce_pct = round((ebit_v / cap_employed) * 100.0, 2)

        interest_coverage: Optional[float] = None
        if ebit_row is not None and len(ebit_row) >= 1 and int_row is not None and len(int_row) >= 1:
            ebit_v = _safe_num(ebit_row.iloc[0])
            int_v = abs(_safe_num(int_row.iloc[0]) or 0.0)
            if ebit_v is not None and int_v > 0:
                interest_coverage = round(ebit_v / int_v, 2)

        roe_raw = _safe_num(info.get("returnOnEquity"))
        roe_pct = round(roe_raw * 100.0, 2) if roe_raw is not None else None
        op_margin_raw = _safe_num(info.get("operatingMargins"))
        op_margin_pct = round(op_margin_raw * 100.0, 2) if op_margin_raw is not None else None
        net_margin_raw = _safe_num(info.get("profitMargins"))
        net_margin_pct = round(net_margin_raw * 100.0, 2) if net_margin_raw is not None else None

        de_raw = _safe_num(info.get("debtToEquity"))
        # yfinance returns debtToEquity as percentage (e.g. 42.5 -> 0.43x)
        debt_to_equity = round(de_raw / 100.0, 2) if de_raw is not None else None
        current_ratio = _safe_num(info.get("currentRatio"))
        pe_ratio = _safe_num(info.get("trailingPE"))
        forward_pe = _safe_num(info.get("forwardPE"))
        pb_ratio = _safe_num(info.get("priceToBook"))
        ev_ebitda = _safe_num(info.get("enterpriseToEbitda"))
        peg_ratio = _safe_num(info.get("pegRatio"))
        if peg_ratio is None and pe_ratio and pat_cagr_3y and pat_cagr_3y > 0:
            peg_ratio = round(pe_ratio / pat_cagr_3y, 2)

        rev_growth_yoy = _safe_num(info.get("revenueGrowth"))
        rev_growth_yoy_pct = round(rev_growth_yoy * 100.0, 2) if rev_growth_yoy is not None else None
        eps_growth_yoy = _safe_num(info.get("earningsGrowth"))
        eps_growth_yoy_pct = round(eps_growth_yoy * 100.0, 2) if eps_growth_yoy is not None else None

        promoter_pct_raw = _safe_num(info.get("heldPercentInsiders"))
        promoter_pct = round(promoter_pct_raw * 100.0, 2) if promoter_pct_raw is not None else None
        inst_pct_raw = _safe_num(info.get("heldPercentInstitutions"))
        inst_pct = round(inst_pct_raw * 100.0, 2) if inst_pct_raw is not None else None

        # Technicals from HistoricalDataService
        sma50 = sma200 = rsi14 = rs_6m = vol_ratio = swing_low_60d = high_52w = low_52w = None
        above_200dma: Optional[bool] = None
        golden_cross: Optional[bool] = None
        if df is not None and not df.empty and "CLOSE" in df.columns:
            close_s = pd.Series(df["CLOSE"]).astype(float)
            if cmp_price is None:
                cmp_price = round(float(close_s.iloc[-1]), 2)
            high_52w = round(float(pd.Series(df["HIGH"]).astype(float).max()), 2) if "HIGH" in df.columns else None
            low_52w = round(float(pd.Series(df["LOW"]).astype(float).min()), 2) if "LOW" in df.columns else None
            if len(close_s) >= 50:
                sma50 = round(float(close_s.rolling(50).mean().iloc[-1]), 2)
            if len(close_s) >= 200:
                sma200 = round(float(close_s.rolling(200).mean().iloc[-1]), 2)
            if cmp_price and sma200:
                above_200dma = cmp_price > sma200
            if sma50 and sma200:
                golden_cross = sma50 > sma200
            if len(close_s) >= 15:
                delta = close_s.diff()
                gain = delta.clip(lower=0.0).rolling(14).mean()
                loss = (-delta.clip(upper=0.0)).rolling(14).mean()
                rs = gain / (loss + 1e-9)
                rsi_val = (100.0 - (100.0 / (1.0 + rs))).iloc[-1]
                if not pd.isna(rsi_val):
                    rsi14 = round(float(rsi_val), 1)
            if "VOLUME" in df.columns and len(df) >= 20:
                vol_s = pd.Series(df["VOLUME"]).astype(float)
                avg20 = float(vol_s.tail(20).mean())
                if avg20 > 0:
                    vol_ratio = round(float(vol_s.iloc[-1]) / avg20, 2)
            if "LOW" in df.columns and len(df) >= 20:
                swing_low_60d = round(float(pd.Series(df["LOW"]).astype(float).tail(60).min()), 2)

            if nifty_df is not None and not nifty_df.empty and "CLOSE" in nifty_df.columns and len(close_s) >= 126 and len(nifty_df) >= 126:
                stk_ret = (float(close_s.iloc[-1]) / float(close_s.iloc[-126]) - 1.0) * 100.0
                n_close = pd.Series(nifty_df["CLOSE"]).astype(float)
                n_ret = (float(n_close.iloc[-1]) / float(n_close.iloc[-126]) - 1.0) * 100.0
                rs_6m = round(stk_ret - n_ret, 2)

        matched_themes = _match_themes(sym, sector, industry)

        # ── 8-Dimension Multibagger Scoring (each 0–10, total / 80) ──
        # 1. Business Quality
        s_biz = 5.0
        if op_margin_pct is not None:
            s_biz += 2.5 if op_margin_pct >= 20 else (1.5 if op_margin_pct >= 12 else (-1.0 if op_margin_pct < 6 else 0.0))
        if net_margin_pct is not None:
            s_biz += 1.5 if net_margin_pct >= 12 else (0.5 if net_margin_pct >= 6 else -1.0)
        if matched_themes:
            s_biz += 1.0
        s_biz = max(1, min(10, round(s_biz)))

        # 2. Financial Health
        s_fin = 4.0
        if (roce_pct or 0) >= 20:
            s_fin += 2.5
        elif (roce_pct or 0) >= 15:
            s_fin += 1.5
        if (roe_pct or 0) >= 15:
            s_fin += 1.5
        if debt_to_equity is not None:
            s_fin += 1.5 if debt_to_equity <= 0.3 else (0.5 if debt_to_equity <= 0.8 else -1.5)
        if ocf_to_pat is not None and ocf_to_pat >= 0.7:
            s_fin += 1.0
        s_fin = max(1, min(10, round(s_fin)))

        # 3. Growth Runway
        s_growth = 4.0
        g_rev = rev_cagr_3y if rev_cagr_3y is not None else (rev_growth_yoy_pct or 0.0)
        g_pat = pat_cagr_3y if pat_cagr_3y is not None else (eps_growth_yoy_pct or 0.0)
        if g_rev >= 20:
            s_growth += 2.5
        elif g_rev >= 12:
            s_growth += 1.5
        if g_pat >= 25:
            s_growth += 3.0
        elif g_pat >= 15:
            s_growth += 2.0
        elif g_pat < 0:
            s_growth -= 1.5
        s_growth = max(1, min(10, round(s_growth)))

        # 4. Valuation Attractiveness
        s_val = 5.0
        if peg_ratio is not None:
            s_val += 3.0 if 0 < peg_ratio <= 1.0 else (1.5 if peg_ratio <= 1.5 else (-1.5 if peg_ratio > 2.5 else 0.0))
        elif pe_ratio is not None:
            s_val += 2.0 if 0 < pe_ratio <= 20 else (0.5 if pe_ratio <= 35 else -1.5)
        if ev_ebitda is not None and 0 < ev_ebitda <= 15:
            s_val += 1.0
        s_val = max(1, min(10, round(s_val)))

        # 5. Technical Setup
        s_tech = 4.0
        if above_200dma is True:
            s_tech += 2.0
        elif above_200dma is False:
            s_tech -= 1.5
        if golden_cross is True:
            s_tech += 1.5
        if rsi14 is not None and 50 <= rsi14 <= 72:
            s_tech += 1.5
        if rs_6m is not None and rs_6m > 5:
            s_tech += 1.5
        s_tech = max(1, min(10, round(s_tech)))

        # 6. Promoter Conviction
        s_prom = 5.0
        if promoter_pct is not None:
            s_prom = 8.5 if promoter_pct >= 55 else (7.0 if promoter_pct >= 40 else (5.5 if promoter_pct >= 25 else 3.5))
        s_prom = max(1, min(10, round(s_prom)))

        # 7. Institutional Discovery (sweet spot: early institutional discovery 5%–30%)
        s_inst = 5.0
        if inst_pct is not None:
            s_inst = 8.5 if 5 <= inst_pct <= 28 else (7.0 if inst_pct > 28 else 4.5)
        s_inst = max(1, min(10, round(s_inst)))

        # 8. Thematic Tailwind
        s_theme = 8 if matched_themes else 5

        dimensions = [
            {"key": "business_quality", "label": "Business Quality", "score": s_biz, "max": 10},
            {"key": "financial_health", "label": "Financial Health", "score": s_fin, "max": 10},
            {"key": "growth_runway", "label": "Growth Runway", "score": s_growth, "max": 10},
            {"key": "valuation", "label": "Valuation Attractiveness", "score": s_val, "max": 10},
            {"key": "technical_setup", "label": "Technical Setup", "score": s_tech, "max": 10},
            {"key": "promoter_conviction", "label": "Promoter Conviction", "score": s_prom, "max": 10},
            {"key": "institutional_discovery", "label": "Institutional Discovery", "score": s_inst, "max": 10},
            {"key": "thematic_tailwind", "label": "Thematic Tailwind", "score": s_theme, "max": 10},
        ]
        total_score = sum(d["score"] for d in dimensions)
        score_pct = round((total_score / 80.0) * 100.0, 1)

        if total_score >= 70:
            conviction = "High Conviction — Strong Buy"
            conviction_tier = "STRONG_BUY"
        elif total_score >= 55:
            conviction = "Medium Conviction — Buy on Dips"
            conviction_tier = "BUY_ON_DIPS"
        elif total_score >= 40:
            conviction = "Low Conviction — Watch / Accumulate"
            conviction_tier = "WATCH"
        else:
            conviction = "Pass / Avoid"
            conviction_tier = "AVOID"

        # ── Automated Red-Flag Detector ──
        red_flags: List[Dict[str, str]] = []
        if ocf_to_pat is not None and ocf_to_pat < 0.7:
            red_flags.append({"severity": "HIGH", "title": "Weak Cash Conversion", "detail": f"OCF/PAT ratio is {ocf_to_pat}x (< 0.7x healthy threshold)."})
        if debt_to_equity is not None and debt_to_equity > 1.0:
            red_flags.append({"severity": "HIGH", "title": "Elevated Leverage", "detail": f"Debt-to-Equity is {debt_to_equity}x (> 1.0x)."})
        if interest_coverage is not None and interest_coverage < 3.0:
            red_flags.append({"severity": "MEDIUM", "title": "Tight Interest Coverage", "detail": f"Interest coverage is {interest_coverage}x (< 3.0x)."})
        if fcf is not None and fcf < 0:
            red_flags.append({"severity": "MEDIUM", "title": "Negative Free Cash Flow", "detail": "Latest reported Free Cash Flow is negative."})
        if peg_ratio is not None and peg_ratio > 2.5:
            red_flags.append({"severity": "MEDIUM", "title": "Stretched PEG Valuation", "detail": f"PEG ratio is {peg_ratio}x (> 2.5x)."})
        if above_200dma is False:
            red_flags.append({"severity": "LOW", "title": "Below 200-Day Moving Average", "detail": f"CMP ₹{cmp_price} trades below 200 DMA (₹{sma200})."})
        if promoter_pct is not None and promoter_pct < 20.0:
            red_flags.append({"severity": "MEDIUM", "title": "Low Promoter Skin-in-Game", "detail": f"Insider/Promoter holding is {promoter_pct}% (< 20%)."})

        # ── Entry, Stop-Loss & Multi-Horizon Targets ──
        entry_low = entry_high = stop_loss = None
        targets: Dict[str, Any] = {"short_term": None, "medium_term": None, "long_term": None}
        if cmp_price and cmp_price > 0:
            anchor = sma50 if (sma50 and 0.88 * cmp_price <= sma50 <= cmp_price) else round(cmp_price * 0.97, 2)
            entry_low = round(min(anchor, cmp_price * 0.96), 2)
            entry_high = round(cmp_price * 1.01, 2)
            raw_sl = swing_low_60d if (swing_low_60d and 0.85 * cmp_price <= swing_low_60d <= 0.93 * cmp_price) else round(cmp_price * 0.90, 2)
            stop_loss = round(max(cmp_price * 0.85, min(cmp_price * 0.93, raw_sl)), 2)

            growth_rate = max(0.08, min(0.35, (pat_cagr_3y or eps_growth_yoy_pct or 15.0) / 100.0))
            st_px = round(cmp_price * (1.0 + growth_rate * 0.45), 2)
            mt_px = round(cmp_price * ((1.0 + growth_rate) ** 1.35), 2)
            lt_px = round(cmp_price * ((1.0 + growth_rate) ** 3.5), 2)
            targets = {
                "short_term": {"horizon": "3–6M", "target": st_px, "upside_pct": round((st_px / cmp_price - 1) * 100, 1)},
                "medium_term": {"horizon": "12–18M", "target": mt_px, "upside_pct": round((mt_px / cmp_price - 1) * 100, 1)},
                "long_term": {"horizon": "3–5Y", "target": lt_px, "upside_pct": round((lt_px / cmp_price - 1) * 100, 1)},
            }

        result = {
            "symbol": sym,
            "company_name": company_name,
            "sector": sector,
            "industry": industry,
            "cmp": cmp_price,
            "market_cap": market_cap,
            "fetched_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "score": total_score,
            "max_score": 80,
            "score_pct": score_pct,
            "conviction": conviction,
            "conviction_tier": conviction_tier,
            "dimensions": dimensions,
            "financials": {
                "rev_cagr_3y": rev_cagr_3y,
                "pat_cagr_3y": pat_cagr_3y,
                "rev_growth_yoy": rev_growth_yoy_pct,
                "eps_growth_yoy": eps_growth_yoy_pct,
                "roce_pct": roce_pct,
                "roe_pct": roe_pct,
                "op_margin_pct": op_margin_pct,
                "net_margin_pct": net_margin_pct,
                "debt_to_equity": debt_to_equity,
                "interest_coverage": interest_coverage,
                "current_ratio": current_ratio,
                "ocf_to_pat": ocf_to_pat,
                "fcf": fcf,
                "pe_ratio": pe_ratio,
                "forward_pe": forward_pe,
                "pb_ratio": pb_ratio,
                "ev_ebitda": ev_ebitda,
                "peg_ratio": peg_ratio,
            },
            "shareholding": {
                "promoter_pct": promoter_pct,
                "institutional_pct": inst_pct,
            },
            "technicals": {
                "sma_50": sma50,
                "sma_200": sma200,
                "above_200dma": above_200dma,
                "golden_cross": golden_cross,
                "rsi_14": rsi14,
                "rs_6m_vs_nifty": rs_6m,
                "volume_ratio": vol_ratio,
                "high_52w": high_52w,
                "low_52w": low_52w,
            },
            "themes": matched_themes,
            "red_flags": red_flags,
            "trade_plan": {
                "entry_zone": [entry_low, entry_high] if entry_low and entry_high else None,
                "stop_loss": stop_loss,
                "targets": targets,
            },
            "disclaimer": "Informational and educational analysis only. Not SEBI-registered investment advice.",
        }

        _ANALYSIS_CACHE[sym] = (now, result)
        return result

    async def scan_symbols(self, symbols: List[str], limit: int = 8) -> List[Dict[str, Any]]:
        unique_syms = []
        seen = set()
        for s in symbols:
            c = _clean_sym(s)
            if c and c not in seen:
                seen.add(c)
                unique_syms.append(c)
        batch = unique_syms[:limit]
        tasks = [self.analyze_symbol(sym) for sym in batch]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        out = [r for r in results if isinstance(r, dict)]
        out.sort(key=lambda x: x.get("score", 0), reverse=True)
        return out

    def build_stage1_market_universe(
        self,
        scope: str = "ALL_500",
        sector: Optional[str] = None,
        max_candidates: int = 60,
    ) -> Dict[str, Any]:
        """
        Stage 1 instant local pre-screen across Market-Lab 515 & Nifty 500 NSE Mainboard stocks.
        Excludes SME/index entries and ranks by Above-200DMA + 6M momentum when local bars exist.
        """
        from orchestrator.market_lab_bridge import load_market_lab_bars, load_nse_classification, load_nifty500_list

        cls_map = load_nse_classification()
        n500_map = load_nifty500_list()
        universe_syms: Dict[str, Dict[str, str]] = {}
        for sym, meta in (cls_map or {}).items():
            c = _clean_sym(sym)
            if c and not c.startswith("^") and "NIFTY" not in c:
                universe_syms[c] = {
                    "sector": str(meta.get("sector") or meta.get("industry") or "Unknown"),
                    "name": str(meta.get("name") or c),
                }
        for sym, meta in (n500_map or {}).items():
            c = _clean_sym(sym)
            if c and c not in universe_syms and not c.startswith("^") and "NIFTY" not in c:
                universe_syms[c] = {
                    "sector": str(meta.get("industry") or "Unknown"),
                    "name": str(meta.get("name") or c),
                }
        if not universe_syms:
            for th in INDIA_THEMES.values():
                for s in th["symbols"]:
                    c = _clean_sym(s)
                    if c:
                        universe_syms[c] = {"sector": th["name"], "name": c}

        sec_filter = (sector or "").strip().lower()
        scope_norm = (scope or "ALL_500").strip().upper()
        filtered_items = [
            (sym, meta)
            for sym, meta in universe_syms.items()
            if not (sec_filter and sec_filter != "all" and sec_filter not in meta["sector"].lower())
        ]

        def _score_stage1(item):
            sym, meta = item
            df = load_market_lab_bars(sym, "1d")
            above_200 = None
            ret_6m = 0.0
            rank_score = 0.0
            if df is not None and not df.empty and "Close" in df.columns:
                closes = pd.to_numeric(df["Close"], errors="coerce").dropna()
                if len(closes) >= 200:
                    sma200 = float(closes.rolling(200).mean().iloc[-1])
                    last_c = float(closes.iloc[-1])
                    above_200 = last_c >= sma200
                    ret_6m = ((last_c / float(closes.iloc[-126])) - 1.0) * 100.0 if len(closes) >= 126 and float(closes.iloc[-126]) > 0 else 0.0
                    rank_score = (20.0 if above_200 else 0.0) + max(-20.0, min(60.0, ret_6m))
                elif len(closes) >= 60:
                    last_c = float(closes.iloc[-1])
                    ret_6m = ((last_c / float(closes.iloc[0])) - 1.0) * 100.0 if float(closes.iloc[0]) > 0 else 0.0
                    rank_score = max(-20.0, min(40.0, ret_6m))
            if scope_norm == "ABOVE_200DMA" and above_200 is False:
                return None
            return {
                "symbol": sym,
                "sector": meta["sector"],
                "above_200dma": above_200,
                "ret_6m_pct": round(ret_6m, 2),
                "stage1_score": round(rank_score, 2),
            }

        with ThreadPoolExecutor(max_workers=8) as pool:
            scored_rows = [r for r in pool.map(_score_stage1, filtered_items) if r is not None]

        scored_rows.sort(key=lambda r: r["stage1_score"], reverse=True)
        limit_clamped = max(10, min(150, int(max_candidates)))
        selected = scored_rows[:limit_clamped]
        return {
            "total_universe": len(universe_syms),
            "filtered_count": len(scored_rows),
            "selected": selected,
            "sectors": sorted({v["sector"] for v in universe_syms.values() if v["sector"] and v["sector"] != "Unknown"}),
        }

    async def start_market_scan(
        self,
        scope: str = "ALL_500",
        sector: Optional[str] = None,
        max_symbols: int = 50,
    ) -> Dict[str, Any]:
        """Start Stage 2 concurrent 80-pt fundamental market-span scan in background."""
        if self._scan_task and not self._scan_task.done():
            self._scan_task.cancel()

        stage1 = await asyncio.to_thread(
            self.build_stage1_market_universe, scope=scope, sector=sector, max_candidates=max_symbols
        )
        targets = [r["symbol"] for r in stage1["selected"]]
        job_id = f"mbscan_{int(time.time())}"
        self._scan_results = []
        self._scan_state = {
            "job_id": job_id,
            "status": "running",
            "scope": scope,
            "sector": sector,
            "stage1_universe_count": stage1["total_universe"],
            "completed": 0,
            "total": len(targets),
            "progress_pct": 0.0,
            "current_symbol": targets[0] if targets else "",
            "started_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "completed_at": None,
            "error": None,
            "available_sectors": stage1["sectors"],
        }

        async def _runner() -> None:
            sem = asyncio.Semaphore(6)
            results: List[Dict[str, Any]] = []
            try:
                async def _one(sym: str) -> None:
                    async with sem:
                        self._scan_state["current_symbol"] = sym
                        try:
                            res = await self.analyze_symbol(sym)
                            if isinstance(res, dict):
                                mcap_cr = round(res["market_cap"] / 1e7, 1) if res.get("market_cap") else None
                                tier = (
                                    "TIER_A_LARGE" if (mcap_cr is not None and mcap_cr >= 50000) else
                                    "TIER_B_MID" if (mcap_cr is not None and mcap_cr >= 10000) else
                                    "TIER_C_SMALL" if (mcap_cr is not None and mcap_cr >= 2000) else
                                    "TIER_D_MICRO" if mcap_cr is not None else "UNKNOWN"
                                )
                                res["market_cap_cr"] = mcap_cr
                                res["market_cap_tier"] = tier
                                results.append(res)
                        except Exception as exc:
                            logger.debug(f"Market-span scan skipped {sym}: {exc}")
                        finally:
                            self._scan_state["completed"] += 1
                            tot = max(1, self._scan_state["total"])
                            self._scan_state["progress_pct"] = round(self._scan_state["completed"] / tot * 100.0, 1)

                await asyncio.gather(*[_one(s) for s in targets])
                results.sort(key=lambda x: x.get("score", 0), reverse=True)
                self._scan_results = results
                self._scan_state["status"] = "completed"
                self._scan_state["completed_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
            except asyncio.CancelledError:
                self._scan_state["status"] = "cancelled"
            except Exception as exc:
                self._scan_state["status"] = "failed"
                self._scan_state["error"] = str(exc)

        self._scan_task = asyncio.create_task(_runner())
        return dict(self._scan_state)

    def get_market_scan_status(self) -> Dict[str, Any]:
        return dict(self._scan_state)

    def cancel_market_scan(self) -> Dict[str, Any]:
        if self._scan_task and not self._scan_task.done():
            self._scan_task.cancel()
        self._scan_state["status"] = "cancelled"
        return dict(self._scan_state)

    def get_market_scan_results(
        self,
        min_score: int = 0,
        cap_10x_only: bool = False,
        min_roce: Optional[float] = None,
        max_de: Optional[float] = None,
        min_promoter: Optional[float] = None,
        above_200dma: bool = False,
        tier: Optional[str] = None,
    ) -> Dict[str, Any]:
        filtered: List[Dict[str, Any]] = []
        tier_counts = {"TIER_A_LARGE": 0, "TIER_B_MID": 0, "TIER_C_SMALL": 0, "TIER_D_MICRO": 0, "UNKNOWN": 0}
        for r in self._scan_results:
            t_key = str(r.get("market_cap_tier") or "UNKNOWN")
            tier_counts[t_key] = tier_counts.get(t_key, 0) + 1
            if int(r.get("score", 0)) < min_score:
                continue
            mcap_cr = r.get("market_cap_cr")
            if cap_10x_only and mcap_cr is not None and mcap_cr > 150000.0:
                continue
            fin = r.get("financials") or {}
            if min_roce is not None and (fin.get("roce_pct") is None or fin["roce_pct"] < min_roce):
                continue
            if max_de is not None and (fin.get("debt_to_equity") is not None and fin["debt_to_equity"] > max_de):
                continue
            sh = r.get("shareholding") or {}
            if min_promoter is not None and (sh.get("promoter_pct") is None or sh["promoter_pct"] < min_promoter):
                continue
            tech = r.get("technicals") or {}
            if above_200dma and tech.get("above_200dma") is not True:
                continue
            if tier and tier != "ALL" and t_key != tier:
                continue
            filtered.append(r)

        return {
            "status": self._scan_state.get("status", "idle"),
            "total_scanned": len(self._scan_results),
            "filtered_count": len(filtered),
            "tier_counts": tier_counts,
            "results": filtered,
        }
