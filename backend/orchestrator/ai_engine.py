"""
backend/orchestrator/ai_engine.py

Autonomous AI Signal Generation, Technical Analysis & Portfolio Hedging Engine.

Features:
- Deterministic signal deduplication by symbol and category.
- Clear history functionality.
- Completely dynamic signal generation based on real market data and real portfolio holdings.
- Technical & momentum indicator analysis (RSI, SMA crossovers, MACD) for equities & indices.
- Portfolio concentration rebalancing alerts (>15% single-stock weight).
- Derivatives options coverage signals (Covered Call & Protective Put) for large holdings.
"""
from __future__ import annotations

import logging
import datetime
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

import json, os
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

import asyncio

SCAN_SYMBOLS = [
    # Banking & Financial Services
    "HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK", "BANKBARODA", "PNB", "INDUSINDBK", 
    "CANBK", "JIOFIN", "POONAWALLA", "BAJFINANCE", "BAJAJFINSV", "CHOLAFIN", "RECLTD", "PFC", 
    "MUTHOOTFIN", "SHRIRAMFIN",
    # IT & Technology
    "TCS", "INFY", "WIPRO", "HCLTECH", "TECHM", "LTIM", "PERSISTENT", "COFORGE", "OFSS", 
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
            ltp = float(h.get("ltp") or h.get("last_price") or h.get("avg_price") or 0)
            val = float(h.get("current_value") or h.get("currentValue") or (qty * ltp))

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
                        "Strategic sector rotation — consider systematic SIP top-up in under-allocated quality assets."
                    ],
                    "technical_indicators": {
                        "portfolio_weight": round(weight_pct, 1),
                        "holding_value": round(val, 2)
                    }
                }

            # 2. Check Derivatives Coverage & Options Hedging (for holdings >= ₹100,000)
            if val >= 100000.0:
                ticket_id = f"HEDGE-{symbol}"
                otm_strike = round(ltp * 1.05 / 50) * 50  # 5% OTM strike
                est_premium = round(ltp * 0.012, 2)
                lot_size = max(int(qty), 100)
                income = round(lot_size * est_premium, 2)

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
                    "recommended_qty": lot_size,
                    "option_details": {
                        "strike_price": otm_strike,
                        "option_type": "CE",
                        "expiry": "CURRENT_MONTH",
                        "premium": est_premium,
                        "estimated_income": income
                    },
                    "timestamp": now,
                    "status": "PENDING",
                    "reasoning": [
                        f"Derivatives Coverage: Large equity holding of {symbol} (₹{val:,.2f}).",
                        f"Sell 1 Lot {otm_strike} CE Option to collect ₹{income:,.2f} in option premium income.",
                        "Portfolio Insurance: Consider protective put strategy or partial profit booking for long-term wealth preservation."
                    ],
                    "technical_indicators": {
                        "holding_value": round(val, 2),
                        "suggested_strike": otm_strike
                    }
                }

        # Also run market scanner for fresh technical trade signals
        await self.scan_market()

        return self.get_signals_list()

    async def analyze_symbol(self, symbol: str) -> Dict[str, Any]:
        """Perform on-demand deep AI technical analysis using real historical market data."""
        sym_clean = symbol.strip().upper()
        today = datetime.date.today()
        
        self.profile = _load_profile()
        horizon = self.profile.get("horizon", "5-10 YEARS")
        days_window = 365 if "1-3" in horizon else (540 if "3-5" in horizon else 730)
        from_dt = today - datetime.timedelta(days=days_window)

        df = await self.data_service.get_stock_history(sym_clean, from_dt, today)
        if df.empty or len(df) < 20:
            return {
                "symbol": sym_clean,
                "status": "error",
                "message": f"Insufficient price data available for {sym_clean}"
            }

        close = df["CLOSE"]
        sma20 = close.rolling(20).mean().iloc[-1]
        sma50 = close.rolling(50).mean().iloc[-1] if len(df) >= 50 else sma20
        cmp = float(close.iloc[-1])
        sma200 = float(close.rolling(200).mean().iloc[-1]) if len(df) >= 200 else sma50

        delta = close.diff()
        gain = (delta.where(delta > 0, 0)).rolling(14).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(14).mean()
        rs = gain / (loss + 1e-9)
        rsi = float((100 - (100 / (1 + rs))).iloc[-1])

        ema12 = close.ewm(span=12, adjust=False).mean()
        ema26 = close.ewm(span=26, adjust=False).mean()
        macd_line = ema12 - ema26
        signal_line = macd_line.ewm(span=9, adjust=False).mean()
        macd_val = float(macd_line.iloc[-1])
        sig_val = float(signal_line.iloc[-1])

        score = 50.0
        reasons = []

        if cmp > sma20:
            score += 15
            reasons.append(f"Price is trading above 20-day SMA (₹{sma20:.2f}).")
        else:
            score -= 15
            reasons.append(f"Price is trading below 20-day SMA (₹{sma20:.2f}).")

        if sma20 > sma50:
            score += 15
            reasons.append("20-day SMA is above 50-day SMA indicating healthy medium-term uptrend.")
        else:
            score -= 10
            reasons.append("20-day SMA is below 50-day SMA indicating prevailing downtrend.")

        if rsi < 35:
            score += 15
            reasons.append(f"RSI ({rsi:.1f}) is in oversold territory — prime mean-reversion candidate.")
        elif rsi > 70:
            score -= 15
            reasons.append(f"RSI ({rsi:.1f}) is overbought — profit booking risk is elevated.")

        if macd_val > sig_val:
            score += 10
            reasons.append("MACD histogram is positive with bullish momentum bias.")

        if "5-10" in horizon or "10+" in horizon:
            if cmp > sma200:
                score += 10
                reasons.append(f"Price is above the 200-day SMA (₹{sma200:.2f}) — long-term structural uptrend intact.")
            else:
                score -= 10
                reasons.append(f"Price is below 200-day SMA (₹{sma200:.2f}) — long-term trend under pressure.")

        risk_tol = self.profile.get("risk_tolerance", "MODERATE")
        if score >= 75:
            action = "STRONG_BUY"
        elif score >= 60:
            action = "BUY"
        elif score <= 35:
            action = "STRONG_SELL"
        elif score <= 45:
            action = "SELL"
        else:
            action = "NEUTRAL"
            
        if "STRONG_BUY" == action:
            if "10+" in horizon: target = cmp * 1.40
            elif "5-10" in horizon: target = cmp * 1.25
            elif "3-5" in horizon: target = cmp * 1.15
            else: target = cmp * 1.10
        elif "BUY" == action:
            if "10+" in horizon: target = cmp * 1.30
            elif "5-10" in horizon: target = cmp * 1.20
            elif "3-5" in horizon: target = cmp * 1.12
            else: target = cmp * 1.08
        elif "STRONG_SELL" == action:
            target = cmp * 0.85
        elif "SELL" == action:
            target = cmp * 0.92
        else:
            target = cmp * 1.05
        sl = cmp * (0.92 if risk_tol == "CONSERVATIVE" else (0.95 if risk_tol == "MODERATE" else 0.97))

        confidence = round(min(max(abs(score - 50) * 2 + 50, 60.0), 96.5), 1)
        if risk_tol == "CONSERVATIVE" and confidence < 80:
            action = "NEUTRAL"  # suppress low-confidence signals for conservative profiles
        roi = round(((target - cmp) / cmp) * 100.0, 2)
        risk = abs(cmp - sl)
        reward = abs(target - cmp)
        rr = round(reward / (risk + 1e-9), 2)

        # Deterministic Ticket ID based on symbol for clean deduplication
        ticket_id = f"SIG-{sym_clean}"

        return {
            "ticket_id": ticket_id,
            "symbol": sym_clean,
            "exchange": "NSE",
            "category": "LONG_TERM_OPPORTUNITY",
            "action": action,
            "confidence": confidence,
            "cmp": round(cmp, 2),
            "target": round(target, 2),
            "stop_loss": round(sl, 2),
            "potential_roi": roi,
            "risk_reward": rr,
            "recommended_qty": max(int(50000 // cmp), 1),
            "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "status": "PENDING",
            "reasoning": reasons,
            "investment_horizon": horizon,
            "profile_goal": self.profile.get("goal", "WEALTH_CREATION"),
            "long_term_target": round(target, 2),
            "technical_indicators": {
                "rsi": round(rsi, 1),
                "macd": "BULLISH" if macd_val > sig_val else "BEARISH",
                "sma20": round(sma20, 2),
                "sma50": round(sma50, 2),
                "sma200": round(sma200, 2)
            }
        }

    async def scan_market(self, candidate_symbols: Optional[List[str]] = None) -> List[Dict[str, Any]]:
        """Scans candidate symbols concurrently using real historical data and updates active AI signals."""
        targets = candidate_symbols if candidate_symbols else SCAN_SYMBOLS

        sem = asyncio.Semaphore(15)

        async def _analyze_bounded(sym: str):
            async with sem:
                try:
                    return await self.analyze_symbol(sym)
                except Exception as e:
                    logger.debug(f"Error scanning {sym}: {e}")
                    return None

        results = await asyncio.gather(*[_analyze_bounded(sym) for sym in targets])
        for sig in results:
            if sig and sig.get("status") != "error" and sig.get("action") in ("STRONG_BUY", "BUY", "SELL", "STRONG_SELL"):
                self.active_signals[sig["ticket_id"]] = sig

        logger.info(f"AI Market Scan complete across {len(targets)} shares; generated {len(self.active_signals)} active signals.")
        return list(self.active_signals.values())


    def approve_signal(self, ticket_id: str) -> Dict[str, Any]:
        """Approve signal and mark ready for execution."""
        sig = self.active_signals.get(ticket_id)
        if not sig:
            raise ValueError(f"Signal {ticket_id} not found")
        
        sig["status"] = "APPROVED"
        sig["actioned_at"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        self.signal_history.insert(0, sig)
        del self.active_signals[ticket_id]
        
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
        
        return sig
