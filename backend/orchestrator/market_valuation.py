"""
backend/orchestrator/market_valuation.py

Nifty Froth & Macro Valuation Meter for Indian Equities.
Evaluates:
- Nifty 50 Trailing P/E and P/B percentiles (post-March 31, 2021 consolidated earnings basis)
- Bond-Equity Earnings Yield Ratio (BEER / Yield Gap) vs India 10-Year G-Sec yield
- Buffett Indicator (NSE Total Listed Market Capitalisation to Nominal India GDP)
- India VIX Complacency Indicator
- Composite 0-100 Market Froth Score & Actionable Macro Posture.
"""
from __future__ import annotations

import datetime
import logging
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# Constants calibrated for Indian macroeconomic environment
NOMINAL_INDIA_GDP_LAKH_CR = 355.0  # FY25/26 Estimated Nominal GDP (₹ Lakh Crore)
ESTIMATED_NSE_MCAP_LAKH_CR = 465.0  # NSE Total Listed Market Cap (₹ Lakh Crore)
DEFAULT_10Y_GSEC_YIELD = 6.82       # Benchmark 10Y Indian Government Bond Yield %
DEFAULT_NIFTY_PE = 23.15            # Consolidated Trailing P/E
DEFAULT_NIFTY_PB = 3.95             # Price to Book Ratio
DEFAULT_INDIA_VIX = 12.80           # Volatility Index

# Anchors for piecewise linear interpolation (input, score)
ANCHORS = {
    "yield_gap": [(-4.0, 100.0), (-1.0, 0.0)],  # EY - G-sec (negative means equity yield is lower than bond yield)
    "mcap_gdp": [(60.0, 0.0), (85.0, 25.0), (110.0, 50.0), (130.0, 75.0), (150.0, 100.0)],
    "vix": [(9.5, 100.0), (11.0, 80.0), (13.0, 50.0), (16.0, 20.0), (20.0, 0.0)],  # low VIX = high complacency
    "pe_consolidated": [(18.0, 10.0), (20.5, 30.0), (22.5, 55.0), (24.5, 80.0), (27.0, 100.0)],
}


def piecewise_linear_score(x: float, anchors: List[Tuple[float, float]]) -> float:
    """Piecewise-linear mapping through sorted (input, score) points; flat beyond ends."""
    if x <= anchors[0][0]:
        return float(anchors[0][1])
    if x >= anchors[-1][0]:
        return float(anchors[-1][1])
    for (x0, y0), (x1, y1) in zip(anchors, anchors[1:]):
        if x <= x1:
            if abs(x1 - x0) < 1e-9:
                return float(y0)
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return float(anchors[-1][1])


@dataclass
class ValuationFrothReport:
    as_of_date: str
    froth_score: float  # 0 to 100
    market_phase: str  # ACCUMULATION_VALUE, FAIR_VALUATION, MODERATE_FROTH, EUPHORIA_BUBBLE
    phase_label: str
    nifty_pe: float
    nifty_pe_percentile_post2021: float
    nifty_pe_valuation_band: str  # CHEAP, FAIR, EXPENSIVE, FROTHY
    nifty_pb: float
    earnings_yield_pct: float
    gsec_10y_yield_pct: float
    yield_gap_beer_pct: float  # Earnings Yield - GSec Yield
    yield_gap_assessment: str
    buffett_indicator_mcap_gdp_pct: float
    buffett_band: str  # CHEAP, FAIR, ELEVATED, EXPENSIVE, EXTREME
    india_vix: float
    vix_sentiment: str  # COMPLACENT, NORMAL, ELEVATED, FEAR
    actionable_macro_posture: str
    component_scores: Dict[str, float]


class NiftyFrothValuationEngine:
    """
    Evaluates macro market valuation and froth levels on Dalal Street.
    Grounded in post-March 2021 consolidated earnings and sovereign bond yield gap.
    """

    def __init__(self):
        self._cache: Optional[Tuple[float, ValuationFrothReport]] = None
        self._cache_ttl = 600.0  # 10 minutes cache

    def evaluate_valuation(
        self,
        pe: Optional[float] = None,
        pb: Optional[float] = None,
        gsec_yield: Optional[float] = None,
        mcap_lakh_cr: Optional[float] = None,
        gdp_lakh_cr: Optional[float] = None,
        vix: Optional[float] = None,
        breadth_score: Optional[float] = None,
        force_refresh: bool = False,
    ) -> ValuationFrothReport:
        """
        Compute full macro valuation, yield gap, Buffett indicator, and 0-100 Froth score.
        """
        now_ts = datetime.datetime.now().timestamp()
        if not force_refresh and self._cache is not None and pe is None:
            ts, cached_rep = self._cache
            if (now_ts - ts) < self._cache_ttl:
                return cached_rep

        if pe is None or pb is None or vix is None:
            try:
                from market_data.nse_client import get_nse_client
                indices_payload = get_nse_client().get_all_indices()
                for idx_row in (indices_payload or {}).get("data") or []:
                    idx_name = str(idx_row.get("index", "")).upper()
                    if idx_name == "NIFTY 50":
                        if pe is None and idx_row.get("pe"):
                            pe = float(idx_row["pe"])
                        if pb is None and idx_row.get("pb"):
                            pb = float(idx_row["pb"])
                    elif idx_name == "INDIA VIX" and vix is None:
                        if idx_row.get("last"):
                            vix = float(idx_row["last"])
            except Exception as e:
                logger.debug(f"Live NSE index valuation fetch failed: {e}")

        if vix is None:
            try:
                from market_data.historical import fetch_yahoo_v8_quotes
                v8_vix = fetch_yahoo_v8_quotes({"INDIAVIX": "^INDIAVIX"}).get("INDIAVIX")
                if v8_vix and float(v8_vix.get("ltp") or 0) > 0:
                    vix = round(float(v8_vix["ltp"]), 2)
            except Exception:
                pass
        if vix is None:
            try:
                import yfinance as yf
                vix_p = float(yf.Ticker("^INDIAVIX").fast_info.last_price or 0.0)
                if vix_p > 0:
                    vix = round(vix_p, 2)
            except Exception:
                pass

        cur_pe = pe if pe is not None else DEFAULT_NIFTY_PE
        cur_pb = pb if pb is not None else DEFAULT_NIFTY_PB
        cur_gsec = gsec_yield if gsec_yield is not None else DEFAULT_10Y_GSEC_YIELD
        cur_mcap = mcap_lakh_cr if mcap_lakh_cr is not None else ESTIMATED_NSE_MCAP_LAKH_CR
        cur_gdp = gdp_lakh_cr if gdp_lakh_cr is not None else NOMINAL_INDIA_GDP_LAKH_CR
        cur_vix = vix if vix is not None else DEFAULT_INDIA_VIX

        # 1. P/E Percentile & Valuation Band (post-March 2021 consolidated basis)
        pe_score = piecewise_linear_score(cur_pe, ANCHORS["pe_consolidated"])
        pe_percentile = round(pe_score, 1)

        if pe_percentile < 25.0:
            pe_band = "CHEAP"
        elif pe_percentile < 75.0:
            pe_band = "FAIR"
        elif pe_percentile < 90.0:
            pe_band = "EXPENSIVE"
        else:
            pe_band = "FROTHY"

        # 2. Earnings Yield & Yield Gap (BEER)
        # Earnings Yield = 100 / P/E
        earnings_yield = round(100.0 / cur_pe, 2)
        # Yield gap = Earnings Yield - 10Y G-Sec yield (percentage points)
        yield_gap = round(earnings_yield - cur_gsec, 2)
        yield_gap_score = piecewise_linear_score(yield_gap, ANCHORS["yield_gap"])

        if yield_gap > 0.0:
            yield_assess = f"Positive equity risk premium (+{yield_gap:.2f}%); equities offer superior yield to sovereign debt."
        elif yield_gap >= -2.0:
            yield_assess = f"Moderate yield gap ({yield_gap:.2f}%); normal equity valuation cushion vs G-Sec."
        else:
            yield_assess = f"Severe negative yield gap ({yield_gap:.2f}%); equity risk premium heavily compressed vs G-Sec yield {cur_gsec:.2f}%."

        # 3. Buffett Indicator (Mcap to GDP)
        buffett_pct = round((cur_mcap / cur_gdp) * 100.0, 1)
        mcap_gdp_score = piecewise_linear_score(buffett_pct, ANCHORS["mcap_gdp"])

        if buffett_pct < 60.0:
            buffett_band = "CHEAP"
        elif buffett_pct < 100.0:
            buffett_band = "FAIR"
        elif buffett_pct < 120.0:
            buffett_band = "ELEVATED"
        elif buffett_pct < 140.0:
            buffett_band = "EXPENSIVE"
        else:
            buffett_band = "EXTREME"

        # 4. India VIX Complacency
        vix_score = piecewise_linear_score(cur_vix, ANCHORS["vix"])
        if cur_vix < 11.5:
            vix_sentiment = "COMPLACENT"
        elif cur_vix < 16.0:
            vix_sentiment = "NORMAL"
        elif cur_vix < 20.0:
            vix_sentiment = "ELEVATED"
        else:
            vix_sentiment = "FEAR"

        # 5. Composite Froth Score (0-100)
        # Weights: Valuation P/E (25%), Yield Gap (25%), Mcap/GDP (20%), VIX (15%), Breadth (15%)
        cur_breadth_score = breadth_score if breadth_score is not None else 0.0
        breadth_froth_score = max(0.0, min(100.0, cur_breadth_score))  # higher breadth in late stages can signal climax

        composite_froth = round(
            0.25 * pe_score
            + 0.25 * yield_gap_score
            + 0.20 * mcap_gdp_score
            + 0.15 * vix_score
            + 0.15 * (breadth_froth_score * 0.7),
            1,
        )

        # 6. Phase Classification & Posture
        if composite_froth < 30.0:
            market_phase = "ACCUMULATION_VALUE"
            phase_label = "Value Accumulation Zone"
            posture = "Macro risk is low and equity risk premium is high. Aggressive equity accumulation and full position sizing favored."
        elif composite_froth < 55.0:
            market_phase = "FAIR_VALUATION"
            phase_label = "Fair Valuation Zone"
            posture = "Valuations align with earnings growth trajectory. Maintain balanced exposure and standard 1% ATR position sizing."
        elif composite_froth < 75.0:
            market_phase = "MODERATE_FROTH"
            phase_label = "Elevated Froth Zone"
            posture = "Valuations are stretched and sovereign yield gap is tight. Tighten trailing stops, favor low-beta Stage 2 leaders, and trim laggards."
        else:
            market_phase = "EUPHORIA_BUBBLE"
            phase_label = "Euphoria / Bubble Zone"
            posture = "Extreme froth and complacency detected. Raise cash cushions to >= 35%, enforce strict profit-taking, and avoid chasing extended breakouts."

        report = ValuationFrothReport(
            as_of_date=datetime.date.today().isoformat(),
            froth_score=composite_froth,
            market_phase=market_phase,
            phase_label=phase_label,
            nifty_pe=cur_pe,
            nifty_pe_percentile_post2021=pe_percentile,
            nifty_pe_valuation_band=pe_band,
            nifty_pb=cur_pb,
            earnings_yield_pct=earnings_yield,
            gsec_10y_yield_pct=cur_gsec,
            yield_gap_beer_pct=yield_gap,
            yield_gap_assessment=yield_assess,
            buffett_indicator_mcap_gdp_pct=buffett_pct,
            buffett_band=buffett_band,
            india_vix=cur_vix,
            vix_sentiment=vix_sentiment,
            actionable_macro_posture=posture,
            component_scores={
                "pe_percentile_score": round(pe_score, 1),
                "yield_gap_score": round(yield_gap_score, 1),
                "mcap_gdp_score": round(mcap_gdp_score, 1),
                "vix_complacency_score": round(vix_score, 1),
                "breadth_score": round(cur_breadth_score, 1),
            },
        )

        if pe is None:
            self._cache = (now_ts, report)

        return report
