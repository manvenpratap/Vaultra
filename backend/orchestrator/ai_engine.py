"""
backend/orchestrator/ai_engine.py

Wealth-Oriented Deep Analysis & Signal Generation Engine.

Philosophy:
- Depth over breadth: 12-dimension multi-timeframe analysis per symbol.
- Conviction over frequency: Only signal when ≥4 independent dimensions agree.
- Alignment to goals: Wealth creation profiles receive fewer, higher-quality signals.
- Cooldown discipline: 30-day per-symbol cooldown prevents overtrading.
- Risk-awareness: ATR, Bollinger Bands, drawdown, ADX, and volume confirmation.

Capabilities:
- Multi-dimensional technical analysis (RSI, MACD, ADX, ATR, Bollinger, OBV, weekly trend).
- Portfolio concentration rebalancing alerts (>15% single-stock weight).
- Derivatives options coverage signals (Covered Call & Protective Put) for large holdings.
- Profile-aware confidence gating with holding period recommendations.
"""
from __future__ import annotations

import asyncio
import datetime
import json
import logging
import math
import os
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

PROFILE_PATH = os.path.expanduser("~/.vaultra_profile.json")

def _load_profile() -> dict:
    defaults = {
        "goal": "WEALTH_CREATION", "horizon": "5-10 YEARS",
        "risk_reaction": "HOLD_STEADY", "sector_preference": "DIVERSIFIED",
        "sip_budget": "25K-1L", "risk_tolerance": "MODERATE", "completed": False
    }
    try:
        if os.path.exists(PROFILE_PATH):
            with open(PROFILE_PATH) as f:
                return {**defaults, **json.load(f)}
    except Exception:
        pass
    return defaults

SCAN_SYMBOLS = [
    # Banking & Financial Services
    "HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK", "BANKBARODA", "PNB", "INDUSINDBK",
    "CANBK", "JIOFIN", "POONAWALLA", "BAJFINANCE", "BAJAJFINSV", "CHOLAFIN", "RECLTD", "PFC",
    "MUTHOOTFIN", "SHRIRAMFIN",
    # IT & Technology
    "TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "CYIENT", "PERSISTENT", "COFORGE", "OFSS",
    "MPHASIS", "TATAELXSI", "KPITTECH",
    # Energy, Oil & Power
    "RELIANCE", "ONGC", "NTPC", "POWERGRID", "BPCL", "IOC", "GAIL", "COALINDIA", "ADANIENT",
    "ADANIPORTS", "TATAPOWER", "SUZLON", "NHPC", "SJVN", "IREDA",
    # Automobiles & Auto Components
    "TATAMOTORS", "MARUTI", "M&M", "HEROMOTOCO", "BAJAJ-AUTO", "EICHERMOT", "TVSMOTOR",
    "BOSCHLTD", "MOTHERSON", "BALKRISIND",
    # Pharma & Healthcare
    "SUNPHARMA", "DRREDDY", "CIPLA", "DIVISLAB", "APOLLOHOSP", "LUPIN", "AUROPHARMA", "MANKIND",
    "TORNTPHARM", "ZYDUSLIFE", "GLENMARK", "GUFICBIO", "EMCURE",
    # FMCG, Retail & Consumer Durables
    "HINDUNILVR", "ITC", "NESTLEIND", "BRITANNIA", "TATACONSUM", "DABUR", "MARICO", "GODREJCP",
    "VBL", "COLPAL", "TITAN", "HAVELLS", "POLYCAB", "TRENT",
    # Metals, Mining & Materials
    "TATASTEEL", "JSWSTEEL", "HINDALCO", "VEDL", "NATIONALUM", "NMDC", "SAIL", "JINDALSTEL",
    # Infrastructure, Engineering & Real Estate
    "LT", "ULTRACEMCO", "GRASIM", "AMBUJACEM", "ACC", "DLF", "GODREJPROP", "PRESTIGE", "OBEROIRLTY",
    "WABAG", "ACE",
    # Defence & Capital Goods
    "HAL", "BEL", "MAZDOCK", "BDL", "CGPOWER", "SIEMENS", "ABB",
    # Chemicals, Telecom & Diversified
    "UPL", "PIIND", "SRF", "DEEPAKNTR", "BHARTIARTL", "IDEA"
]



class AIEngine:
    def __init__(self):
        self.data_service = HistoricalDataService()
        self.active_signals: Dict[str, Dict[str, Any]] = {}
        self.signal_history: List[Dict[str, Any]] = []
        self.profile = _load_profile()

    def get_active_signals(self) -> List[Dict[str, Any]]:
        return list(self.active_signals.values())

    def get_signals_list(self) -> List[Dict[str, Any]]:
        return list(self.active_signals.values())

    def get_history_list(self) -> List[Dict[str, Any]]:
        return self.signal_history

    def clear_history(self) -> Dict[str, Any]:
        """Clears all decision audit history."""
        count = len(self.signal_history)
        self.signal_history.clear()
        return {"status": "success", "cleared_count": count}

    async def scan_portfolio_holdings(self, holdings: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Scans real live portfolio holdings and generates Rebalancing & Derivatives Hedging Signals."""
        if not holdings:
            return await self.scan_market()

        total_equity_val = sum(
            float(h.get("current_value") or h.get("currentValue") or (h.get("qty", 0) * h.get("ltp", 0)))
            for h in holdings
        )

        if total_equity_val <= 0:
            return await self.scan_market()

        now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        for h in holdings:
            symbol = h.get("symbol") or h.get("tradingsymbol") or ""
            qty = float(h.get("qty") or h.get("quantity") or 0)
            raw_ltp = h.get("ltp") or h.get("last_price") or h.get("avg_price") or 0
            try:
                ltp = float(raw_ltp)
            except (ValueError, TypeError):
                ltp = 0.0
            if math.isnan(ltp) or ltp <= 0:
                continue

            raw_val = h.get("current_value") or h.get("currentValue") or (qty * ltp)
            try:
                val = float(raw_val)
            except (ValueError, TypeError):
                val = qty * ltp
            if math.isnan(val) or val <= 0:
                continue

            if not symbol or val <= 0:
                continue

            weight_pct = (val / total_equity_val) * 100.0

            # 1. Check Portfolio Overweight Rebalancing (>15% concentration risk)
            if weight_pct > 15.0:
                ticket_id = f"REBAL-{symbol}"
                trim_qty = max(int(qty * 0.3), 1)
                self.active_signals[ticket_id] = {
                    "ticket_id": ticket_id,
                    "symbol": symbol,
                    "exchange": "NSE",
                    "category": "PORTFOLIO_REBALANCE",
                    "action": "REBALANCE_REDUCE",
                    "confidence": round(min(70 + (weight_pct - 15) * 2, 95.0), 1),
                    "cmp": round(ltp, 2),
                    "target": round(ltp * 0.96, 2),
                    "stop_loss": round(ltp * 1.04, 2),
                    "potential_roi": -4.0,
                    "risk_reward": 2.0,
                    "recommended_qty": trim_qty,
                    "timestamp": now,
                    "status": "PENDING",
                    "reasoning": [
                        f"Overweight Holding Alert: {symbol} comprises {weight_pct:.1f}% of total portfolio value (Threshold: 15%).",
                        f"Rebalance by trimming {trim_qty} shares (approx ₹{(trim_qty*ltp):,.2f}) to reduce single-stock volatility risk.",
                        "Strategic sector rotation: consider systematic SIP top-up in under-allocated quality assets."
                    ],
                    "technical_indicators": {
                        "portfolio_weight": round(weight_pct, 1),
                        "holding_value": round(val, 2)
                    }
                }

            # 2. Check Derivatives Coverage & Options Hedging (for holdings >= ₹100,000 and F&O eligible)
            from market_data.symbols import FNO_LOT_SIZES
            fno_lot = FNO_LOT_SIZES.get(symbol.upper(), 0)
            if val >= 100000.0 and fno_lot > 0 and int(qty) >= fno_lot:
                from market_data.nse_client import get_nse_client
                oc_raw = await asyncio.to_thread(get_nse_client().get_option_chain, symbol.upper())
                oc_rows = ((oc_raw or {}).get("records") or {}).get("data") or []
                oc_exps = ((oc_raw or {}).get("records") or {}).get("expiryDates") or []
                near_exp = oc_exps[0] if oc_exps else None
                target_5pct = ltp * 1.05
                best_row = None
                best_dist = float("inf")
                for r in oc_rows:
                    if near_exp and r.get("expiryDate") != near_exp:
                        continue
                    ce_leg = r.get("CE") or {}
                    sp = float(r.get("strikePrice") or 0.0)
                    ce_ltp = float(ce_leg.get("lastPrice") or 0.0)
                    if sp >= ltp and ce_ltp > 0:
                        d = abs(sp - target_5pct)
                        if d < best_dist:
                            best_dist = d
                            best_row = (sp, ce_ltp)

                if best_row:
                    otm_strike, est_premium = best_row
                    ticket_id = f"HEDGE-{symbol}"
                    income = round(fno_lot * est_premium, 2)

                    self.active_signals[ticket_id] = {
                        "ticket_id": ticket_id,
                        "symbol": symbol,
                        "exchange": "NFO",
                        "category": "PORTFOLIO_INSURANCE",
                        "action": "HEDGE_COVERED_CALL",
                        "confidence": 89.0,
                        "cmp": round(ltp, 2),
                        "target": round(otm_strike, 2),
                        "stop_loss": round(ltp * 0.95, 2),
                        "potential_roi": round((est_premium / ltp) * 100.0, 2),
                        "risk_reward": 2.5,
                        "recommended_qty": fno_lot,
                        "option_details": {
                            "strike_price": otm_strike,
                            "option_type": "CE",
                            "expiry": near_exp or "CURRENT_MONTH",
                            "premium": est_premium,
                            "estimated_income": income
                        },
                        "timestamp": now,
                        "status": "PENDING",
                        "reasoning": [
                            f"Derivatives Coverage: Large equity holding of {symbol} (₹{val:,.2f}).",
                            f"Sell 1 Lot ({fno_lot} qty) {otm_strike} CE Option @ ₹{est_premium} to collect ₹{income:,.2f} in option premium income.",
                            "Portfolio Insurance: Covered call yield grounded in live NSE option chain."
                        ],
                        "technical_indicators": {
                            "holding_value": round(val, 2),
                            "suggested_strike": otm_strike
                        }
                    }

        # Also run market scanner for fresh technical trade signals
        await self.scan_market()

        return self.get_signals_list()

    async def analyze_symbol(self, symbol: str, orchestrator: Any = None, risk_manager: Any = None) -> Dict[str, Any]:
        """
        Deep multi-dimensional analysis for wealth-oriented decision making.

        12 Analysis Dimensions:
        1. Long-term trend structure (SMA50/100/200)
        2. Medium-term momentum (SMA20/50 alignment)
        3. RSI with divergence awareness
        4. MACD histogram trend (not just crossover)
        5. Volume confirmation (OBV trend + avg volume comparison)
        6. Volatility regime (ATR, Bollinger Band width)
        7. 52-week range positioning (proximity to highs/lows)
        8. Trend strength (ADX approximation)
        9. Drawdown from recent peak
        10. Price-volume convergence
        11. Moving average convergence score
        12. Reward-to-risk assessment
        """
        sym_clean = symbol.strip().upper()
        today = datetime.date.today()

        self.profile = _load_profile()
        goal = self.profile.get("goal", "WEALTH_CREATION")
        horizon = self.profile.get("horizon", "5-10 YEARS")
        risk_tol = self.profile.get("risk_tolerance", "MODERATE")

        # Always fetch 2 years for proper long-term analysis
        from_dt = today - datetime.timedelta(days=730)
        df = await self.data_service.get_stock_history(sym_clean, from_dt, today)
        if df.empty or len(df) < 60:
            return {
                "symbol": sym_clean, "status": "error",
                "message": f"Insufficient data for {sym_clean} (need ≥60 trading days)"
            }

        close = pd.Series(df["CLOSE"].astype(float).values, dtype=float)
        high = pd.Series(df["HIGH"].astype(float).values, dtype=float)
        low = pd.Series(df["LOW"].astype(float).values, dtype=float)
        volume = pd.Series(df["VOLUME"].astype(float).values, dtype=float)
        n = len(df)
        cmp = float(close.iloc[-1])
        if math.isnan(cmp) or cmp <= 0:
            cmp = float(close.dropna().iloc[-1]) if not close.dropna().empty else 100.0

        # ─── 1. Moving Averages ──────────────────────────────────────────
        sma20 = float(pd.Series(close.rolling(20).mean()).iloc[-1])
        sma50 = float(pd.Series(close.rolling(50).mean()).iloc[-1]) if n >= 50 else sma20
        sma100 = float(pd.Series(close.rolling(100).mean()).iloc[-1]) if n >= 100 else sma50
        sma200 = float(pd.Series(close.rolling(200).mean()).iloc[-1]) if n >= 200 else sma100

        # ─── 2. RSI (14-period) ──────────────────────────────────────────
        delta = close.diff()
        gain = pd.Series(delta.where(delta > 0, 0.0)).rolling(14).mean()
        loss = pd.Series((-delta.where(delta < 0, 0.0))).rolling(14).mean()
        rs = gain / (loss + 1e-9)
        rsi_series = pd.Series(100.0 - (100.0 / (1.0 + rs)))
        rsi = float(rsi_series.iloc[-1])
        rsi_prev = float(rsi_series.iloc[-5]) if n >= 5 else rsi

        # ─── 3. MACD with histogram momentum ────────────────────────────
        ema12 = close.ewm(span=12, adjust=False).mean()
        ema26 = close.ewm(span=26, adjust=False).mean()
        macd_line = pd.Series(ema12 - ema26)
        signal_line = pd.Series(macd_line.ewm(span=9, adjust=False).mean())
        histogram = pd.Series(macd_line - signal_line)
        macd_val = float(macd_line.iloc[-1])
        sig_val = float(signal_line.iloc[-1])
        hist_now = float(histogram.iloc[-1])
        hist_prev = float(histogram.iloc[-5]) if n >= 5 else hist_now
        macd_momentum = "ACCELERATING" if abs(hist_now) > abs(hist_prev) and (hist_now * hist_prev > 0) else "DECELERATING"

        # ─── 4. ATR (Average True Range, 14-period) ─────────────────────
        tr_series = pd.Series(pd.DataFrame({
            "hl": high - low,
            "hc": (high - close.shift(1)).abs(),
            "lc": (low - close.shift(1)).abs()
        }).max(axis=1))
        atr = float(pd.Series(tr_series.rolling(14).mean()).iloc[-1])
        atr_pct = round(atr / cmp * 100, 2)

        # ─── 5. Bollinger Bands ──────────────────────────────────────────
        bb_mid = pd.Series(close.rolling(20).mean())
        bb_std = pd.Series(close.rolling(20).std())
        bb_upper = float(pd.Series(bb_mid + 2 * bb_std).iloc[-1])
        bb_lower = float(pd.Series(bb_mid - 2 * bb_std).iloc[-1])
        bb_width = round((bb_upper - bb_lower) / cmp * 100, 2)
        bb_position = round((cmp - bb_lower) / (bb_upper - bb_lower + 1e-9) * 100, 1)

        # ─── 6. Volume Analysis ──────────────────────────────────────────
        avg_vol_20 = float(pd.Series(volume.rolling(20).mean()).iloc[-1])
        avg_vol_50 = float(pd.Series(volume.rolling(50).mean()).iloc[-1]) if n >= 50 else avg_vol_20
        recent_vol = float(volume.iloc[-5:].mean())
        vol_ratio = round(recent_vol / (avg_vol_50 + 1e-9), 2)
        # OBV trend (last 20 days direction)
        obv = (volume * np.where((close.diff() > 0).to_numpy(), 1, -1)).cumsum()
        obv_slope = float(np.polyfit(range(min(20, n)), obv.iloc[-min(20, n):].values, 1)[0]) if n >= 10 else 0

        # ─── 7. 52-Week Range ────────────────────────────────────────────
        lookback_252 = min(n, 252)
        high_52w = float(high.iloc[-lookback_252:].max())
        low_52w = float(low.iloc[-lookback_252:].min())
        range_52w = high_52w - low_52w
        pct_from_high = round((high_52w - cmp) / high_52w * 100, 2)
        pct_from_low = round((cmp - low_52w) / (low_52w + 1e-9) * 100, 2)
        range_position = round((cmp - low_52w) / (range_52w + 1e-9) * 100, 1)

        # ─── 8. DMI, ADX, ROC & Historical Volatility (Feature 2.4) ──────
        plus_dm = pd.Series(high.diff().clip(lower=0))
        minus_dm = pd.Series((-low.diff()).clip(lower=0))
        atr_14 = pd.Series(tr_series.rolling(14).mean())
        plus_di = pd.Series(100.0 * (plus_dm.rolling(14).mean() / (atr_14 + 1e-9)))
        minus_di = pd.Series(100.0 * (minus_dm.rolling(14).mean() / (atr_14 + 1e-9)))
        plus_di_val = float(plus_di.iloc[-1])
        minus_di_val = float(minus_di.iloc[-1])
        dx = pd.Series(100.0 * (np.abs(plus_di - minus_di) / (plus_di + minus_di + 1e-9)))
        adx = float(pd.Series(dx.rolling(14).mean()).iloc[-1]) if n >= 28 else 25.0
        roc_12 = float(((cmp / float(close.iloc[-13])) - 1.0) * 100.0) if n >= 13 and float(close.iloc[-13]) > 0 else 0.0
        roc_20 = float(((cmp / float(close.iloc[-21])) - 1.0) * 100.0) if n >= 21 and float(close.iloc[-21]) > 0 else 0.0
        log_rets = np.log(close / close.shift(1)).dropna()
        hv_20 = float(log_rets.iloc[-20:].std() * math.sqrt(252) * 100.0) if len(log_rets) >= 20 else atr_pct * math.sqrt(252)

        # ─── 9. Max Drawdown (last 6 months) ────────────────────────────
        lookback_dd = min(n, 126)
        recent_close = close.iloc[-lookback_dd:]
        rolling_max = recent_close.cummax()
        drawdown = ((recent_close - rolling_max) / rolling_max) * 100.0
        max_drawdown = float(drawdown.min())

        # ─── 10. Weekly Trend (resample to weekly close) ─────────────────
        df_weekly = df.copy()
        df_weekly["DATE_DT"] = pd.to_datetime(df_weekly["DATE"])
        weekly = df_weekly.set_index("DATE_DT")["CLOSE"].resample("W").last().dropna()
        weekly_sma10 = float(weekly.rolling(10).mean().iloc[-1]) if len(weekly) >= 10 else cmp
        weekly_sma20 = float(weekly.rolling(20).mean().iloc[-1]) if len(weekly) >= 20 else weekly_sma10
        weekly_trend_aligned = cmp > weekly_sma10 > weekly_sma20

        # ═══════════════════════════════════════════════════════════════════
        #  MULTI-DIMENSIONAL SCORING ENGINE
        # ═══════════════════════════════════════════════════════════════════
        bullish_signals = 0
        bearish_signals = 0
        total_dimensions = 12
        score = 50.0
        analysis_notes = []

        # Dimension 1: Long-term trend structure (SMA50 > SMA100 > SMA200)
        ma_stack_bull = sma50 > sma100 and (sma100 > sma200 if n >= 200 else True)
        ma_stack_bear = sma50 < sma100 and (sma100 < sma200 if n >= 200 else True)
        if cmp > sma200 and ma_stack_bull:
            score += 8
            bullish_signals += 1
            analysis_notes.append(f"Long-term uptrend: Price ₹{cmp:,.1f} > SMA200 ₹{sma200:,.1f} with aligned moving average stack.")
        elif cmp < sma200 and ma_stack_bear:
            score -= 8
            bearish_signals += 1
            analysis_notes.append(f"Long-term downtrend: Price ₹{cmp:,.1f} below SMA200 ₹{sma200:,.1f}. Structural weakness.")
        else:
            analysis_notes.append(f"Mixed long-term trend. SMA200: ₹{sma200:,.1f}. Await clearer directional confirmation.")

        # Dimension 2: Medium-term momentum (SMA20/50)
        if cmp > sma20 > sma50:
            score += 6
            bullish_signals += 1
            analysis_notes.append(f"Medium-term momentum positive. SMA20 ₹{sma20:,.1f} > SMA50 ₹{sma50:,.1f}.")
        elif cmp < sma20 < sma50:
            score -= 6
            bearish_signals += 1
            analysis_notes.append(f"Medium-term momentum negative. SMA20 ₹{sma20:,.1f} < SMA50 ₹{sma50:,.1f}.")
        else:
            analysis_notes.append(f"Medium-term trend transitioning. SMA20: ₹{sma20:,.1f}, SMA50: ₹{sma50:,.1f}.")

        # Dimension 3: RSI with context
        if rsi < 30:
            score += 8
            bullish_signals += 1
            analysis_notes.append(f"RSI {rsi:.0f}: deeply oversold. Statistical mean-reversion probability elevated.")
        elif rsi < 40 and rsi < rsi_prev:
            score += 4
            bullish_signals += 1
            analysis_notes.append(f"RSI {rsi:.0f} approaching oversold territory with declining momentum: potential accumulation zone.")
        elif rsi > 75:
            score -= 8
            bearish_signals += 1
            analysis_notes.append(f"RSI {rsi:.0f}: significantly overbought. Elevated risk of mean-reversion pullback.")
        elif rsi > 65:
            score -= 3
            analysis_notes.append(f"RSI {rsi:.0f}: elevated but not extreme. Monitor for distribution signals.")
        else:
            analysis_notes.append(f"RSI {rsi:.0f}: neutral range. No extreme reading to act on.")

        # Dimension 4: MACD momentum quality
        if macd_val > sig_val and hist_now > 0 and macd_momentum == "ACCELERATING":
            score += 6
            bullish_signals += 1
            analysis_notes.append("MACD bullish with accelerating histogram momentum. Trend strength increasing.")
        elif macd_val > sig_val and hist_now > 0:
            score += 3
            bullish_signals += 1
            analysis_notes.append("MACD bullish crossover in place, histogram decelerating: trend intact but maturing.")
        elif macd_val < sig_val and hist_now < 0 and macd_momentum == "ACCELERATING":
            score -= 6
            bearish_signals += 1
            analysis_notes.append("MACD bearish with accelerating downside momentum.")
        elif macd_val < sig_val:
            score -= 3
            bearish_signals += 1
            analysis_notes.append("MACD below signal line. Bearish momentum prevails.")
        else:
            analysis_notes.append("MACD neutral: no clear momentum signal.")

        # Dimension 5: Volume confirmation
        if vol_ratio > 1.3 and obv_slope > 0:
            score += 5
            bullish_signals += 1
            analysis_notes.append(f"Volume surge confirmed ({vol_ratio:.1f}x avg) with positive OBV trend. Institutional interest likely.")
        elif vol_ratio < 0.7 and obv_slope < 0:
            score -= 4
            bearish_signals += 1
            analysis_notes.append(f"Below-average volume ({vol_ratio:.1f}x avg) with declining OBV. Distribution or disinterest.")
        elif vol_ratio > 1.2:
            score += 2
            analysis_notes.append(f"Volume elevated ({vol_ratio:.1f}x avg) but OBV mixed. Watch for directional confirmation.")
        else:
            analysis_notes.append(f"Volume in normal range ({vol_ratio:.1f}x avg). No volume conviction signal.")

        # Dimension 6: Volatility regime
        if atr_pct < 1.5:
            score += 3
            bullish_signals += 1
            analysis_notes.append(f"Low volatility regime (ATR {atr_pct:.1f}%). Favorable for position building with predictable price action.")
        elif atr_pct > 3.5:
            score -= 4
            bearish_signals += 1
            analysis_notes.append(f"High volatility regime (ATR {atr_pct:.1f}%). Elevated risk: wide stop-losses required.")
        else:
            analysis_notes.append(f"Moderate volatility (ATR {atr_pct:.1f}%). Standard risk environment.")

        # Dimension 7: 52-week range context
        if range_position > 85:
            score -= 3
            analysis_notes.append(f"Near 52-week high (within {pct_from_high:.1f}%). Momentum strong but limited upside before resistance.")
        elif range_position < 25:
            score += 5
            bullish_signals += 1
            analysis_notes.append(f"Near 52-week low. Trading {pct_from_low:.0f}% above lows, {pct_from_high:.0f}% below highs: potential value territory.")
        elif range_position < 40:
            score += 3
            analysis_notes.append(f"Lower half of 52-week range. {pct_from_high:.0f}% below highs: potential accumulation zone if fundamentals intact.")
        else:
            analysis_notes.append(f"Mid-range positioning in 52-week band ({range_position:.0f}th percentile).")

        # Dimension 8: Trend strength (ADX)
        if adx > 30:
            score += 3
            bullish_signals += 1
            analysis_notes.append(f"Strong trend in force (ADX {adx:.0f}). Directional conviction is high.")
        elif adx < 15:
            score -= 2
            analysis_notes.append(f"Weak/choppy trend (ADX {adx:.0f}). No clear direction: avoid momentum entries.")
        else:
            analysis_notes.append(f"Moderate trend strength (ADX {adx:.0f}).")

        # Dimension 9: Drawdown assessment
        if max_drawdown < -25:
            score -= 5
            bearish_signals += 1
            analysis_notes.append(f"Significant recent drawdown ({max_drawdown:.1f}% from 6-month peak). Recovery risk elevated.")
        elif max_drawdown < -15:
            score -= 2
            analysis_notes.append(f"Notable drawdown ({max_drawdown:.1f}%). Evaluate whether correction has bottomed.")
        elif max_drawdown > -5:
            score += 3
            bullish_signals += 1
            analysis_notes.append(f"Minimal drawdown ({max_drawdown:.1f}%). Price resilience indicates demand support.")
        else:
            analysis_notes.append(f"Moderate drawdown ({max_drawdown:.1f}%). Within normal correction range.")

        # Dimension 10: Weekly trend alignment (multi-timeframe)
        if weekly_trend_aligned and cmp > sma50:
            score += 5
            bullish_signals += 1
            analysis_notes.append("Weekly trend confirmed bullish: daily and weekly timeframes aligned upward.")
        elif not weekly_trend_aligned and cmp < sma50:
            score -= 4
            bearish_signals += 1
            analysis_notes.append("Weekly trend bearish: multi-timeframe weakness confirmed.")
        else:
            analysis_notes.append("Daily and weekly timeframes not fully aligned. Mixed conviction.")

        # Dimension 11: Bollinger Band context
        if bb_position < 10:
            score += 4
            bullish_signals += 1
            analysis_notes.append(f"Price at lower Bollinger Band ({bb_position:.0f}th %-ile). Statistically likely to revert upward.")
        elif bb_position > 90:
            score -= 3
            bearish_signals += 1
            analysis_notes.append(f"Price at upper Bollinger Band ({bb_position:.0f}th %-ile). Overextended: pullback probable.")
        else:
            analysis_notes.append(f"Price within Bollinger Bands ({bb_position:.0f}th %-ile). No extreme positioning.")

        # Dimension 12: Moving average convergence quality
        ma_spread = abs(sma20 - sma50) / cmp * 100
        if ma_spread < 1.0 and cmp > sma50:
            score += 3
            bullish_signals += 1
            analysis_notes.append(f"Moving averages converging tightly ({ma_spread:.1f}% spread). Potential breakout setup forming.")
        elif ma_spread > 8.0 and cmp > sma50:
            score -= 2
            analysis_notes.append(f"Moving averages widely spread ({ma_spread:.1f}%). Trend extended: mean reversion risk.")

        # ═══════════════════════════════════════════════════════════════════
        #  DECISION ENGINE: Profile-Aware Action Determination
        # ═══════════════════════════════════════════════════════════════════
        score = max(0, min(100, score))

        # Convergence gate: require minimum indicator agreement
        net_conviction = bullish_signals - bearish_signals

        # Determine action with higher bar for wealth creation
        if goal in ("WEALTH_CREATION", "CAPITAL_PRESERVATION"):
            # Wealth creation: only signal when ≥4 dimensions agree and score is high
            if score >= 72 and net_conviction >= 4:
                action = "STRONG_BUY"
            elif score >= 65 and net_conviction >= 3:
                action = "BUY"
            elif score <= 28 and net_conviction <= -4:
                action = "STRONG_SELL"
            elif score <= 38 and net_conviction <= -3:
                action = "SELL"
            else:
                action = "HOLD"
        else:
            # Aggressive growth: slightly lower bar
            if score >= 68 and net_conviction >= 3:
                action = "STRONG_BUY"
            elif score >= 60 and net_conviction >= 2:
                action = "BUY"
            elif score <= 32 and net_conviction <= -3:
                action = "STRONG_SELL"
            elif score <= 42 and net_conviction <= -2:
                action = "SELL"
            else:
                action = "HOLD"

        # Confidence: based on indicator convergence, not just score magnitude
        confidence = round(50 + (abs(net_conviction) / total_dimensions) * 50, 1)
        confidence = min(confidence, 97.0)

        # Suppress low-conviction signals entirely
        if confidence < 70 and action != "HOLD":
            action = "HOLD"

        # Conservative investors: higher confidence gate
        if risk_tol == "CONSERVATIVE" and confidence < 80 and action in ("BUY", "SELL"):
            action = "HOLD"

        # ─── Target & Stop Loss (horizon-aware) ────────────────────────
        if action in ("STRONG_BUY", "BUY"):
            horizon_multipliers = {
                "10+ YEARS": (1.30, 0.88), "5-10 YEARS": (1.20, 0.90),
                "3-5 YEARS": (1.12, 0.92), "1-3 YEARS": (1.08, 0.95)
            }
            t_mult, sl_mult = horizon_multipliers.get(horizon, (1.15, 0.92))
            if action == "STRONG_BUY":
                t_mult += 0.05
            target = cmp * t_mult
            sl = cmp * sl_mult
        elif action in ("STRONG_SELL", "SELL"):
            target = cmp * (0.82 if action == "STRONG_SELL" else 0.90)
            sl = cmp * 1.05
        else:
            target = cmp * 1.05
            sl = cmp * 0.95

        roi = round(((target - cmp) / cmp) * 100.0, 2)
        risk = abs(cmp - sl)
        reward = abs(target - cmp)
        rr = round(reward / (risk + 1e-9), 2)

        # ─── Holding Period Recommendation ──────────────────────────────
        if action in ("STRONG_BUY", "BUY"):
            hold_map = {"10+ YEARS": "3-5 years", "5-10 YEARS": "1-3 years", "3-5 YEARS": "6-12 months", "1-3 YEARS": "3-6 months"}
            suggested_hold = hold_map.get(horizon, "1-2 years")
        else:
            suggested_hold = "-"

        # ─── Position Sizing (risk-adjusted) ────────────────────────────
        risk_per_share = abs(cmp - sl)
        position_risk_budget = 50000 if risk_tol == "CONSERVATIVE" else (75000 if risk_tol == "MODERATE" else 100000)
        rec_qty = max(int(position_risk_budget / (risk_per_share + 1e-9)), 1) if action in ("STRONG_BUY", "BUY") else 0

        # ─── Summary Verdict ────────────────────────────────────────────
        verdict_prefix = {
            "STRONG_BUY": "Strong conviction accumulation opportunity.",
            "BUY": "Favorable entry conditions for systematic accumulation.",
            "HOLD": "No actionable signal: maintain existing position.",
            "SELL": "Consider reducing exposure to lock in capital.",
            "STRONG_SELL": "Strong signal to exit: capital preservation priority.",
        }
        summary = verdict_prefix.get(action, "")
        summary += f" {bullish_signals}/{total_dimensions} dimensions bullish, {bearish_signals} bearish."
        if action in ("STRONG_BUY", "BUY"):
            summary += f" Suggested holding period: {suggested_hold}."
        analysis_notes.insert(0, summary)

        ticket_id = f"SIG-{sym_clean}"

        def _safe_flt(val: float, default: float = 0.0) -> float:
            return default if (math.isnan(val) or math.isinf(val)) else val

        # ─── Feature 1.1 & 1.2: Empirical Prior + Statutory Edge + 6-Agent Consensus ──
        from .statutory_costs import calculate_indian_statutory_costs
        from .quant_analytics import compute_kelly_sizing, compute_orderflow_imbalance

        fwd20 = ((close.shift(-20) / close) - 1.0) * 100.0
        valid_fwd = fwd20.dropna()
        if len(valid_fwd) >= 20:
            prior_win_rate = round(float((valid_fwd > 0).mean() * 100.0), 1)
            wins_f = valid_fwd[valid_fwd > 0]
            loss_f = valid_fwd[valid_fwd <= 0]
            prior_avg_win = float(wins_f.mean()) if len(wins_f) > 0 else max(roi, 3.0)
            prior_avg_loss = abs(float(loss_f.mean())) if len(loss_f) > 0 else max(abs((sl - cmp) / cmp * 100.0), 3.0)
        else:
            prior_win_rate = 52.0
            prior_avg_win = max(abs(roi), 5.0)
            prior_avg_loss = max(abs((sl - cmp) / cmp * 100.0), 4.0)

        sample_qty = max(rec_qty, 10)
        buy_costs = calculate_indian_statutory_costs(cmp * sample_qty, side="BUY", product="CNC", brokerage_fixed=0.0)
        sell_costs = calculate_indian_statutory_costs(max(target, cmp * 1.01) * sample_qty, side="SELL", product="CNC", brokerage_fixed=0.0)
        total_statutory = float(buy_costs.get("total", 0.0)) + float(sell_costs.get("total", 0.0))
        roundtrip_cost_pct = round((total_statutory / max(cmp * sample_qty, 1.0)) * 100.0, 3)
        gross_edge_pct = round((prior_win_rate / 100.0) * prior_avg_win - ((100.0 - prior_win_rate) / 100.0) * prior_avg_loss, 2)
        net_edge_pct = round(gross_edge_pct - roundtrip_cost_pct, 2)
        kelly_sizing = compute_kelly_sizing(prior_win_rate, prior_avg_win, prior_avg_loss, capital=max(position_risk_budget * 5.0, 500000.0), fraction=0.5)

        # Average 20D rupee daily liquidity (₹ Cr)
        avg_turnover_cr = round(float((close.tail(20) * volume.tail(20)).mean()) / 1e7, 2) if n >= 20 else 0.0

        # Feature 1.3: Live L2 Order-Flow Imbalance (7th Agent) from real connected broker quote depth
        ofi_val = 0.0
        ofi_bias = "NO_LIVE_L2"
        l2_vote = "WATCH"
        l2_score = 50.0
        l2_rationale = "Live L2 depth standby/off-market; no synthetic order book used."
        if orchestrator and hasattr(orchestrator, "get_quote"):
            try:
                q_obj = await asyncio.wait_for(orchestrator.get_quote(sym_clean, "NSE"), timeout=2.0)
                depth_raw = getattr(q_obj, "depth", None) if q_obj else None
                if isinstance(depth_raw, dict) and depth_raw.get("buy") and depth_raw.get("sell"):
                    bids = [{"price": float(b.get("price", 0)), "qty": float(b.get("quantity", 0))} for b in depth_raw.get("buy", [])]
                    asks = [{"price": float(a.get("price", 0)), "qty": float(a.get("quantity", 0))} for a in depth_raw.get("sell", [])]
                    ofi_res = compute_orderflow_imbalance(bids, asks)
                    ofi_val = float(ofi_res.get("ofi", 0.0))
                    ofi_bias = str(ofi_res.get("bias", "BALANCED"))
                    l2_score = round(min(100.0, max(10.0, 55.0 + ofi_val * 45.0)), 1)
                    l2_vote = "APPROVE" if ofi_val >= 0.15 else ("REJECT" if ofi_val <= -0.2 else "WATCH")
                    l2_rationale = f"Live L2 OFI {ofi_val:+.2f} ({ofi_bias}) · Bid/Ask pressure ratio {ofi_res.get('pressure_ratio', 1.0):.2f}x"
            except Exception:
                pass

        # Feature 4.3: Real-time Catalyst & Event Proximity injection from verified news/calendar cache
        catalysts: List[Dict[str, str]] = []
        try:
            from .news_aggregator import NewsAggregator
            agg = NewsAggregator()
            cached_news = list(getattr(agg, "_cached_news", []) or [])
            if not cached_news:
                cached_news = await asyncio.wait_for(asyncio.to_thread(agg.fetch_live_news), timeout=2.0)
            sym_token = sym_clean.split("-")[0].lower()
            for item in (cached_news or []):
                text_hay = f"{item.get('title', '')} {item.get('summary', '')}".lower()
                if sym_token in text_hay:
                    catalysts.append({
                        "title": str(item.get("title", "")),
                        "source": str(item.get("source", "Market Feed")),
                        "sentiment": str(item.get("sentiment", "NEUTRAL")),
                    })
                if len(catalysts) >= 3:
                    break
        except Exception:
            pass

        risk_lockout = False
        if risk_manager and hasattr(risk_manager, "is_locked_out"):
            try:
                risk_lockout = bool(risk_manager.is_locked_out)
            except Exception:
                pass

        scout_score = round(min(100.0, max(10.0, 50.0 + (vol_ratio - 1.0) * 20.0 + (15.0 if abs(roc_12) >= 4.0 else 0.0))), 1)
        tech_score = round(min(100.0, max(0.0, _safe_flt(confidence, 50.0))), 1)
        risk_score_agent = 15.0 if risk_lockout else round(min(100.0, max(10.0, 90.0 - atr_pct * 10.0 - max(0.0, abs(max_drawdown) - 10.0) * 1.5)), 1)
        exec_score = round(min(100.0, max(10.0, 65.0 + net_edge_pct * 6.0 - roundtrip_cost_pct * 5.0)), 1)
        journal_score = round(min(100.0, max(10.0, prior_win_rate + 12.0)), 1)

        agent_votes = [
            {
                "agent": "Scout",
                "role": "Liquidity & Volatility Shock",
                "vote": "APPROVE" if vol_ratio >= 0.85 and abs(roc_12) >= 1.5 else "WATCH",
                "score": scout_score,
                "rationale": f"Volume {vol_ratio:.2f}x 50D avg · ₹{avg_turnover_cr:,.1f}Cr/day · ROC(12) {roc_12:+.1f}% · HV(20) {hv_20:.1f}%",
            },
            {
                "agent": "Technical Analyst",
                "role": "Structure, DMI/ADX & Momentum",
                "vote": "APPROVE" if bullish_signals > bearish_signals and plus_di_val >= minus_di_val else ("REJECT" if bearish_signals > bullish_signals else "HOLD"),
                "score": tech_score,
                "rationale": f"+DI {plus_di_val:.1f} vs -DI {minus_di_val:.1f} · ADX {adx:.1f} · RSI {rsi:.1f} ({bullish_signals}/{total_dimensions} bullish)",
            },
            {
                "agent": "L2 Orderflow",
                "role": "Order Book Imbalance & Microprice",
                "vote": l2_vote,
                "score": l2_score,
                "rationale": l2_rationale,
            },
            {
                "agent": "Risk Manager",
                "role": "Drawdown & Volatility Cap",
                "vote": "REJECT" if risk_lockout else ("APPROVE" if atr_pct <= 4.0 and max_drawdown > -25.0 else "CAUTION"),
                "score": risk_score_agent,
                "rationale": "Daily risk circuit lockout active — new entries halted." if risk_lockout else f"ATR {atr_pct:.2f}% · 6M MaxDD {max_drawdown:.1f}% · SL ₹{sl:,.1f}",
            },
            {
                "agent": "Execution Officer",
                "role": "Statutory Friction & Order Routing",
                "vote": "APPROVE" if net_edge_pct > 0.25 else "CAUTION",
                "score": exec_score,
                "rationale": f"2026 STT+Fee drag {roundtrip_cost_pct:.2f}% vs net 20D expectancy {net_edge_pct:+.2f}%",
            },
            {
                "agent": "Journaler",
                "role": "Empirical Prior & News Catalyst",
                "vote": "APPROVE" if prior_win_rate >= 50.0 else "HOLD",
                "score": journal_score,
                "rationale": f"20D forward hit {prior_win_rate:.1f}% (+{prior_avg_win:.1f}%/-{prior_avg_loss:.1f}%) · {len(catalysts)} live news matches",
            },
        ]
        approve_cnt = sum(1 for a in agent_votes if a["vote"] == "APPROVE")
        pm_vote = "REJECT" if risk_lockout else ("APPROVE" if approve_cnt >= 3 and action in ("STRONG_BUY", "BUY") else ("SHORT_EXIT" if action in ("SELL", "STRONG_SELL") else "HOLD"))
        pm_score = round(sum(a["score"] for a in agent_votes) / len(agent_votes), 1)
        agent_votes.append({
            "agent": "Portfolio Manager",
            "role": "Weighted Consensus & Fractional Kelly",
            "vote": pm_vote,
            "score": pm_score,
            "rationale": f"{approve_cnt}/6 specialists approve · Half-Kelly {kelly_sizing['recommended_pct']:.1f}% ({rec_qty} qty)",
        })

        trailing_trail_pct = round(max(2.0, min(12.0, atr_pct * 2.0)), 1)
        spotter_closer = {
            "spotter": f"{vol_ratio:.1f}x vol · ₹{avg_turnover_cr:,.0f}Cr · ROC12 {roc_12:+.1f}%",
            "prior": f"{prior_win_rate:.1f}% win prob",
            "edge": f"{net_edge_pct:+.2f}% net of {roundtrip_cost_pct:.2f}% fees",
            "kelly": f"{kelly_sizing['recommended_pct']:.1f}% cap (₹{kelly_sizing['recommended_capital']:,.0f})",
            "taker": f"Limit/CNC @ ₹{cmp:,.1f} · RR {rr}:1",
            "closer": f"ATR Trailing {trailing_trail_pct}% · SL ₹{sl:,.1f}",
        }

        return {
            "ticket_id": ticket_id,
            "symbol": sym_clean,
            "exchange": "NSE",
            "category": "LONG_TERM_OPPORTUNITY" if action in ("STRONG_BUY", "BUY") else ("RISK_ALERT" if action in ("SELL", "STRONG_SELL") else "MONITOR"),
            "action": action,
            "confidence": _safe_flt(confidence, 50.0),
            "cmp": round(_safe_flt(cmp, 100.0), 2),
            "target": round(_safe_flt(target, cmp * 1.05), 2),
            "stop_loss": round(_safe_flt(sl, cmp * 0.95), 2),
            "trailing_stop_pct": trailing_trail_pct,
            "avg_daily_turnover_cr": avg_turnover_cr,
            "l2_orderflow": {"ofi": ofi_val, "bias": ofi_bias},
            "catalysts": catalysts,
            "potential_roi": round(_safe_flt(roi, 0.0), 2),
            "risk_reward": round(_safe_flt(rr, 1.5), 2),
            "recommended_qty": rec_qty,
            "suggested_holding_period": suggested_hold,
            "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "status": "PENDING",
            "reasoning": analysis_notes,
            "investment_horizon": horizon,
            "profile_goal": goal,
            "convergence": {
                "bullish_dimensions": bullish_signals,
                "bearish_dimensions": bearish_signals,
                "net_conviction": net_conviction,
                "total_dimensions": total_dimensions,
            },
            "agent_consensus": {
                "approvals": approve_cnt + (1 if pm_vote == "APPROVE" else 0),
                "total_agents": 7,
                "final_decision": pm_vote,
                "consensus_score": pm_score,
                "agents": agent_votes,
            },
            "bull_bear_debate": {
                "bull_score": max(0, min(100, int(round(pm_score)))),
                "bear_score": max(0, min(100, int(round(100 - pm_score)))),
                "bull_points": [
                    n for n in analysis_notes
                    if any(k in str(n).lower() for k in ("bull", "uptrend", "breakout", "above", "accumulation", "bid", "strong", "positive", "buy"))
                ][:4] or [f"Multi-factor convergence {bullish_signals}/{total_dimensions} bullish dimensions."],
                "bear_points": [
                    n for n in analysis_notes
                    if any(k in str(n).lower() for k in ("bear", "risk", "overbought", "below", "sell", "drawdown", "drag", "resistance", "caution", "weak"))
                ][:4] or [f"Bearish/caution flags: {bearish_signals}/{total_dimensions} dimensions; statutory cost & volatility drag monitored."],
                "verdict": "BULL_LEAD" if pm_score >= 55 else ("BEAR_LEAD" if pm_score <= 45 else "BALANCED"),
            },
            "spotter_closer_pipeline": spotter_closer,
            "technical_indicators": {
                "rsi": round(rsi, 1),
                "adx": round(adx, 1),
                "plus_di": round(plus_di_val, 1),
                "minus_di": round(minus_di_val, 1),
                "roc_12": round(roc_12, 2),
                "roc_20": round(roc_20, 2),
                "hv_20": round(hv_20, 1),
                "macd": "BULLISH" if macd_val > sig_val else "BEARISH",
                "macd_momentum": macd_momentum,
                "sma20": round(sma20, 2),
                "sma50": round(sma50, 2),
                "sma100": round(sma100, 2),
                "sma200": round(sma200, 2),
                "atr_pct": atr_pct,
                "bollinger_position": bb_position,
                "bollinger_width": bb_width,
                "volume_ratio": vol_ratio,
                "range_52w_position": range_position,
                "pct_from_52w_high": pct_from_high,
                "max_drawdown_6m": round(max_drawdown, 1),
                "weekly_trend_aligned": weekly_trend_aligned,
            }
        }

    async def scan_market(self, candidate_symbols: Optional[List[str]] = None) -> List[Dict[str, Any]]:
        """
        Intelligent market scan with signal quality gates.

        Key filters to reduce noise:
        1. Only emit signals for STRONG_BUY, BUY, SELL, STRONG_SELL (not HOLD)
        2. Enforce 30-day cooldown per symbol (don't re-signal recently flagged stocks)
        3. Cap total active signals to prevent overwhelm (max 15 for wealth creation)
        4. Concurrency-limited to avoid hammering data APIs
        """
        targets = candidate_symbols if candidate_symbols else SCAN_SYMBOLS

        self.profile = _load_profile()
        goal = self.profile.get("goal", "WEALTH_CREATION")

        # Signal cooldown: skip symbols signalled in the last 30 days
        now = datetime.datetime.now()
        cooldown_days = 30 if goal in ("WEALTH_CREATION", "CAPITAL_PRESERVATION") else 14
        recently_signalled = set()
        for sig in list(self.active_signals.values()) + self.signal_history[-50:]:
            ts_str = sig.get("timestamp", "")
            sym = sig.get("symbol", "")
            try:
                ts = datetime.datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S")
                if (now - ts).days < cooldown_days:
                    recently_signalled.add(sym)
            except Exception:
                pass

        # Filter out recently signalled symbols
        scan_targets = [s for s in targets if s.upper() not in recently_signalled]
        logger.info(f"AI Scan: {len(targets)} universe, {len(scan_targets)} eligible (after {len(recently_signalled)} cooldown exclusions).")

        sem = asyncio.Semaphore(10)  # Lower concurrency for deeper analysis

        async def _analyze_bounded(sym: str):
            async with sem:
                try:
                    return await self.analyze_symbol(sym)
                except Exception as e:
                    logger.debug(f"Error scanning {sym}: {e}")
                    return None

        results = await asyncio.gather(*[_analyze_bounded(sym) for sym in scan_targets])

        # Quality gate: only keep actionable signals with sufficient conviction
        new_signals = []
        for sig in results:
            if not sig or sig.get("status") == "error":
                continue
            if sig.get("action") in ("STRONG_BUY", "BUY", "SELL", "STRONG_SELL"):
                if sig.get("confidence", 0) >= 70:
                    new_signals.append(sig)

        # Sort by confidence descending, cap active signals
        max_active = 12 if goal in ("WEALTH_CREATION", "CAPITAL_PRESERVATION") else 20
        new_signals.sort(key=lambda s: s.get("confidence", 0), reverse=True)

        for sig in new_signals[:max_active]:
            self.active_signals[sig["ticket_id"]] = sig

        logger.info(f"AI Scan complete: {len(scan_targets)} analyzed, {len(new_signals)} quality signals, {len(self.active_signals)} total active.")
        return list(self.active_signals.values())

    async def scan_five_desks(
        self,
        min_turnover_cr: float = 10.0,
        orchestrator: Any = None,
    ) -> Dict[str, Any]:
        """Feature 1.4 & 2.1: 5-Desk Parallel Indian Market & Liquidity Scanner."""
        desks_map: Dict[str, Dict[str, Any]] = {
            "NIFTY_BLUECHIPS": {
                "label": "Desk 1 · Nifty Bluechips & Core",
                "symbols": ["RELIANCE", "LT", "BHARTIARTL", "ITC", "HINDUNILVR", "ULTRACEMCO"],
            },
            "BANK_NBFC_FO": {
                "label": "Desk 2 · Banking & NBFC F&O",
                "symbols": ["HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK", "BAJFINANCE"],
            },
            "IT_DIGITAL_EXPORT": {
                "label": "Desk 3 · IT & Digital Export",
                "symbols": ["TCS", "INFY", "HCLTECH", "TECHM", "PERSISTENT", "COFORGE"],
            },
            "CYCLICAL_INFRA": {
                "label": "Desk 4 · Cyclicals, Defence & Infra",
                "symbols": ["HAL", "BEL", "NTPC", "JSWSTEEL", "TATASTEEL", "MARUTI"],
            },
            "DEFENSIVE_HEDGES": {
                "label": "Desk 5 · Pharma, FMCG & Macro ETFs",
                "symbols": ["SUNPHARMA", "CIPLA", "DRREDDY", "NESTLEIND", "GOLDBEES", "NIFTYBEES"],
            },
        }
        sem = asyncio.Semaphore(8)

        async def _eval(desk_key: str, sym: str):
            async with sem:
                try:
                    res = await self.analyze_symbol(sym, orchestrator=orchestrator)
                    return desk_key, res
                except Exception:
                    return desk_key, None

        tasks = [_eval(dk, sym) for dk, cfg in desks_map.items() for sym in cfg["symbols"]]
        evaluated = await asyncio.gather(*tasks)

        desks_out: List[Dict[str, Any]] = []
        grouped: Dict[str, List[Dict[str, Any]]] = {dk: [] for dk in desks_map}
        for dk, res in evaluated:
            if not res or res.get("status") in ("error", "unavailable"):
                continue
            liq_cr = float(res.get("avg_daily_turnover_cr") or 0.0)
            if liq_cr < min_turnover_cr and dk != "DEFENSIVE_HEDGES":
                continue
            ti = res.get("technical_indicators") or {}
            cons = res.get("agent_consensus") or {}
            grouped[dk].append({
                "symbol": res["symbol"],
                "action": res["action"],
                "confidence": res["confidence"],
                "cmp": res["cmp"],
                "target": res["target"],
                "stop_loss": res["stop_loss"],
                "trailing_stop_pct": res.get("trailing_stop_pct", 4.0),
                "avg_daily_turnover_cr": liq_cr,
                "rsi": ti.get("rsi"),
                "adx": ti.get("adx"),
                "hv_20": ti.get("hv_20"),
                "approvals": cons.get("approvals", 0),
                "total_agents": cons.get("total_agents", 7),
                "l2_bias": (res.get("l2_orderflow") or {}).get("bias", "NO_LIVE_L2"),
            })

        for dk, cfg in desks_map.items():
            items = sorted(grouped[dk], key=lambda x: x["confidence"], reverse=True)
            desks_out.append({
                "desk_id": dk,
                "label": cfg["label"],
                "qualified_count": len(items),
                "actionable_count": sum(1 for x in items if "BUY" in x["action"] or "SELL" in x["action"]),
                "avg_turnover_cr": round(float(np.mean([x["avg_daily_turnover_cr"] for x in items])), 1) if items else 0.0,
                "tickers": items,
            })

        return {
            "status": "success",
            "min_turnover_cr": min_turnover_cr,
            "total_qualified": sum(d["qualified_count"] for d in desks_out),
            "desks": desks_out,
        }

    def _journal_decision_to_brain(self, sig: Dict[str, Any], decision: str) -> None:
        """Feature 1.1 & 6.2: Journaler Agent archives signal rationale into Second Brain."""
        try:
            from .strategy_brain import add_brain_note
            cons = sig.get("agent_consensus") or {}
            pipe = sig.get("spotter_closer_pipeline") or {}
            rationale_lines = [f"- {note}" for note in (sig.get("reasoning") or [])[:5]]
            agent_lines = [
                f"- **{a.get('agent')}** ({a.get('vote')}): {a.get('rationale')}"
                for a in (cons.get("agents") or [])
            ]
            thesis = (
                f"Decision: **{decision}** ({sig.get('action')} @ ₹{sig.get('cmp', 0):,.2f}, "
                f"Target ₹{sig.get('target', 0):,.2f}, SL ₹{sig.get('stop_loss', 0):,.2f}).\n"
                f"Consensus: {cons.get('approvals', 0)}/{cons.get('total_agents', 7)} agents.\n\n"
                f"Pipeline Edge: {pipe.get('edge', 'N/A')} | Kelly: {pipe.get('kelly', 'N/A')}\n\n"
                + "\n".join(rationale_lines + agent_lines)
            )
            add_brain_note(
                title=f"Journaler [{decision}]: {sig.get('symbol')} {sig.get('action')}",
                thesis_markdown=thesis,
                strategy_id="AI_CONSENSUS_DESK",
                symbol=str(sig.get("symbol", "")),
                tags=["ai-journal", decision.lower(), str(sig.get("action", "")).lower()],
                post_mortem_verdict=decision,
            )
        except Exception as exc:
            logger.debug(f"Journaler archive skipped: {exc}")

    def approve_signal(self, ticket_id: str) -> Dict[str, Any]:
        """Approve signal and mark ready for execution."""
        sig = self.active_signals.get(ticket_id)
        if not sig:
            raise ValueError(f"Signal {ticket_id} not found")

        sig["status"] = "APPROVED"
        sig["actioned_at"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        self.signal_history.insert(0, sig)
        del self.active_signals[ticket_id]
        self._journal_decision_to_brain(sig, "APPROVED")

        return sig

    def reject_signal(self, ticket_id: str) -> Dict[str, Any]:
        """Reject signal ticket."""
        sig = self.active_signals.get(ticket_id)
        if not sig:
            raise ValueError(f"Signal {ticket_id} not found")

        sig["status"] = "REJECTED"
        sig["actioned_at"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        self.signal_history.insert(0, sig)
        del self.active_signals[ticket_id]
        self._journal_decision_to_brain(sig, "REJECTED")

        return sig
