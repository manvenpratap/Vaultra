"""
backend/orchestrator/ai_engine.py

Autonomous AI Signal Generation, Portfolio Rebalancing & Derivatives Coverage Engine.

Features:
- Scans live portfolio holdings for concentration risk (>15% weight) and recommends rebalancing.
- Analyzes large equity holdings for Derivatives Coverage & Hedging (Protective Put, Covered Call).
- Multi-dimensional technical indicator scoring for trade setups.
- On-demand AI analysis per symbol.
- Integrated approval & basket execution handler.
"""
from __future__ import annotations

import logging
import datetime
import uuid
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np

from market_data.historical import HistoricalDataService

logger = logging.getLogger(__name__)

SCAN_SYMBOLS = [
    "RELIANCE", "TCS", "INFY", "HDFCBANK", "TATAMOTORS", 
    "ICICIBANK", "BHARTIARTL", "LT", "SBIN", "ACE", "AXISBANK"
]


class AIEngine:
    def __init__(self):
        self.data_service = HistoricalDataService()
        self.active_signals: Dict[str, Dict[str, Any]] = {}
        self.signal_history: List[Dict[str, Any]] = []
        self._initialize_sample_signals()

    def _initialize_sample_signals(self):
        """Seed initial active AI signals including Rebalancing & Derivatives Hedging."""
        now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        # 1. Technical Trade Signal
        sig1 = {
            "ticket_id": "SIG-8091",
            "symbol": "RELIANCE",
            "exchange": "NSE",
            "category": "TECHNICAL_TRADE",
            "action": "STRONG_BUY",
            "confidence": 92.5,
            "cmp": 2894.50,
            "target": 3150.00,
            "stop_loss": 2780.00,
            "potential_roi": 8.83,
            "risk_reward": 2.24,
            "recommended_qty": 25,
            "timestamp": now,
            "status": "PENDING",
            "reasoning": [
                "Bullish 20/50 SMA crossover confirmed with 1.8x volume expansion.",
                "RSI at 58.4 rebounding from 45 oversold support level.",
                "Consolidated assets sector allocation weight remains under 15% risk threshold."
            ],
            "technical_indicators": {
                "rsi": 58.4,
                "macd": "BULLISH_CROSS",
                "trend": "UPTREND",
                "volatility": "MODERATE"
            }
        }

        # 2. Derivatives Hedging Coverage Signal
        sig2 = {
            "ticket_id": "SIG-8092",
            "symbol": "TCS",
            "exchange": "NFO",
            "category": "DERIVATIVES_HEDGE",
            "action": "HEDGE_COVERED_CALL",
            "confidence": 88.0,
            "cmp": 4120.00,
            "target": 4350.00,
            "stop_loss": 3980.00,
            "potential_roi": 3.40,
            "risk_reward": 2.10,
            "recommended_qty": 175,  # 1 Lot
            "option_details": {
                "strike_price": 4300.0,
                "option_type": "CE",
                "expiry": "28-AUG-2025",
                "premium": 42.50,
                "estimated_income": 7437.50
            },
            "timestamp": now,
            "status": "PENDING",
            "reasoning": [
                "Derivatives Coverage: TCS holding value exceeds ₹5,00,000 across accounts.",
                "Sell 4300 CE (Out-of-The-Money) to generate ₹7,437 monthly option premium yield.",
                "Provides downside buffer while retaining upside up to ₹4,300 strike price."
            ],
            "technical_indicators": {
                "rsi": 64.2,
                "macd": "SIDEWAYS",
                "trend": "CONSOLIDATION",
                "volatility": "LOW"
            }
        }

        # 3. Portfolio Rebalance Signal
        sig3 = {
            "ticket_id": "SIG-8093",
            "symbol": "ACE",
            "exchange": "NSE",
            "category": "PORTFOLIO_REBALANCE",
            "action": "REBALANCE_REDUCE",
            "confidence": 85.5,
            "cmp": 945.34,
            "target": 900.00,
            "stop_loss": 980.00,
            "potential_roi": -4.80,
            "risk_reward": 1.90,
            "recommended_qty": 20,
            "timestamp": now,
            "status": "PENDING",
            "reasoning": [
                "Portfolio Concentration Alert: ACE weight represents 28.4% of total equity holdings (Threshold: 15%).",
                "Trim 20 shares to lock in gains and reallocate proceeds into diversified Index ETFs.",
                "Reduces institutional concentration risk index HHI from 0.24 to 0.14."
            ],
            "technical_indicators": {
                "rsi": 71.8,
                "macd": "OVERBOUGHT",
                "trend": "EXTENDED",
                "volatility": "HIGH"
            }
        }

        self.active_signals = {
            sig1["ticket_id"]: sig1,
            sig2["ticket_id"]: sig2,
            sig3["ticket_id"]: sig3
        }

    def get_active_signals(self) -> List[Dict[str, Any]]:
        return list(self.active_signals.values())

    def get_signals_list(self) -> List[Dict[str, Any]]:
        return list(self.active_signals.values())

    def get_history_list(self) -> List[Dict[str, Any]]:
        return self.signal_history

    async def scan_portfolio_holdings(self, holdings: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Scans live portfolio holdings and generates Rebalancing and Derivatives Hedging Signals."""
        if not holdings:
            return self.get_signals_list()

        total_equity_val = sum(
            float(h.get("current_value") or h.get("currentValue") or (h.get("qty", 0) * h.get("ltp", 0)))
            for h in holdings
        )

        if total_equity_val <= 0:
            return self.get_signals_list()

        now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        for h in holdings:
            symbol = h.get("symbol") or h.get("tradingsymbol") or ""
            qty = float(h.get("qty") or h.get("quantity") or 0)
            ltp = float(h.get("ltp") or h.get("last_price") or h.get("avg_price") or 0)
            val = float(h.get("current_value") or h.get("currentValue") or (qty * ltp))

            if not symbol or val <= 0:
                continue

            weight_pct = (val / total_equity_val) * 100.0

            # 1. Check Portfolio Overweight Rebalancing (>15% concentration)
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
                        "Reallocate realized capital into under-allocated asset classes."
                    ],
                    "technical_indicators": {
                        "portfolio_weight": round(weight_pct, 1),
                        "holding_value": round(val, 2)
                    }
                }

            # 2. Check Derivatives Coverage & Hedging (for holdings > ₹100,000)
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
                    "category": "DERIVATIVES_HEDGE",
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
                        "Hedges downside risk while providing regular monthly yield boost."
                    ],
                    "technical_indicators": {
                        "holding_value": round(val, 2),
                        "suggested_strike": otm_strike
                    }
                }

        return self.get_signals_list()

    async def analyze_symbol(self, symbol: str) -> Dict[str, Any]:
        """Perform on-demand deep AI technical analysis for any requested symbol."""
        sym_clean = symbol.strip().upper()
        today = datetime.date.today()
        from_dt = today - datetime.timedelta(days=180)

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

        if score >= 75:
            action = "STRONG_BUY"
            target = cmp * 1.08
            sl = cmp * 0.96
        elif score >= 60:
            action = "BUY"
            target = cmp * 1.06
            sl = cmp * 0.965
        elif score <= 35:
            action = "STRONG_SELL"
            target = cmp * 0.92
            sl = cmp * 1.04
        elif score <= 45:
            action = "SELL"
            target = cmp * 0.94
            sl = cmp * 1.035
        else:
            action = "NEUTRAL"
            target = cmp * 1.03
            sl = cmp * 0.97

        confidence = round(min(max(abs(score - 50) * 2 + 50, 60.0), 96.5), 1)
        roi = round(((target - cmp) / cmp) * 100.0, 2)
        risk = abs(cmp - sl)
        reward = abs(target - cmp)
        rr = round(reward / (risk + 1e-9), 2)

        return {
            "ticket_id": f"SIG-{uuid.uuid4().hex[:4].upper()}",
            "symbol": sym_clean,
            "exchange": "NSE",
            "category": "TECHNICAL_TRADE",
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
            "technical_indicators": {
                "rsi": round(rsi, 1),
                "macd": "BULLISH" if macd_val > sig_val else "BEARISH",
                "sma20": round(sma20, 2),
                "sma50": round(sma50, 2)
            }
        }

    async def scan_market(self) -> List[Dict[str, Any]]:
        """Scans candidate symbols and updates active AI signals."""
        for sym in SCAN_SYMBOLS[:5]:
            try:
                sig = await self.analyze_symbol(sym)
                if sig and sig.get("status") != "error" and sig["action"] in ("STRONG_BUY", "BUY", "SELL", "STRONG_SELL"):
                    self.active_signals[sig["ticket_id"]] = sig
            except Exception as e:
                logger.error(f"Error scanning {sym}: {e}")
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
