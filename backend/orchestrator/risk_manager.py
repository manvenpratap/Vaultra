"""RiskManager class providing dynamic portfolio risk calculation, drawdown circuit breaker, concentration limits, and step-up authentication."""
from __future__ import annotations
import logging
from typing import Dict, Any, List

logger = logging.getLogger(__name__)

class RiskManager:
    def __init__(self, max_daily_loss_pct: float = 2.5, max_stock_pct: float = 15.0, large_order_threshold: float = 500000.0):
        self.max_daily_loss_pct = max_daily_loss_pct
        self.max_stock_pct = max_stock_pct
        self.large_order_threshold = large_order_threshold
        self.circuit_breaker_triggered = False

    def get_risk_status(self, total_family_value: float = 6296851.61, current_daily_pnl: float = 1312378.36) -> Dict[str, Any]:
        drawdown_pct = (current_daily_pnl / total_family_value * 100) if total_family_value > 0 else 0.0
        
        status_text = "ARMED_SAFE"
        if self.circuit_breaker_triggered:
            status_text = "CIRCUIT_BREAKER_TRIGGERED"
        elif drawdown_pct < -self.max_daily_loss_pct:
            status_text = "DAILY_DRAWDOWN_WARNING"

        return {
            "status": status_text,
            "circuit_breaker_active": self.circuit_breaker_triggered,
            "max_daily_loss_pct": self.max_daily_loss_pct,
            "max_single_stock_pct": self.max_stock_pct,
            "large_order_threshold": self.large_order_threshold,
            "current_drawdown_pct": round(drawdown_pct, 2),
            "shield_active": True
        }

    def calculate_portfolio_risk_metrics(
        self,
        stock_holdings: List[Dict[str, Any]],
        mf_holdings: List[Dict[str, Any]],
        positions: List[Dict[str, Any]],
        summary: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Calculates dynamic institutional portfolio risk score (0-100) and risk factors."""
        total_value = summary.get("total_value") or 1.0
        stock_value = summary.get("total_stock_value") or 0.0
        cash_value = summary.get("total_cash") or 0.0

        # 1. Sector Concentration Sub-score (0-30 pts)
        sector_totals: Dict[str, float] = {}
        for h in stock_holdings:
            val = (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            sec = h.get("sector") or "Other Equities"
            sector_totals[sec] = sector_totals.get(sec, 0.0) + val

        top_sector_pct = max([(val / total_value * 100) for val in sector_totals.values()], default=0.0)
        if top_sector_pct >= 40.0:
            sector_risk_score = 28.0
        elif top_sector_pct >= 25.0:
            sector_risk_score = 18.0
        elif top_sector_pct >= 15.0:
            sector_risk_score = 10.0
        else:
            sector_risk_score = 5.0

        # 2. Single Stock Concentration Sub-score (0-25 pts)
        max_stock_pct = max([((h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) / total_value * 100) for h in stock_holdings], default=0.0)
        if max_stock_pct >= 20.0:
            stock_risk_score = 25.0
        elif max_stock_pct >= 12.0:
            stock_risk_score = 15.0
        elif max_stock_pct >= 8.0:
            stock_risk_score = 8.0
        else:
            stock_risk_score = 3.0

        # 3. Asset Class Volatility Sub-score (0-25 pts)
        equity_ratio = (stock_value / total_value) if total_value > 0 else 0.0
        volatility_risk_score = round(equity_ratio * 25.0, 1)

        # 4. Open Leverage & Used Margin Sub-score (0-20 pts)
        used_margin = summary.get("total_used_margin") or 0.0
        margin_ratio = (used_margin / (cash_value + 1.0))
        leverage_risk_score = min(20.0, round(margin_ratio * 15.0 + (len(positions) * 2.5), 1))

        # Total Composite Risk Score (0-100)
        total_risk_score = min(100, int(round(sector_risk_score + stock_risk_score + volatility_risk_score + leverage_risk_score)))

        # Risk Classification Level
        if total_risk_score <= 25:
            risk_level = "CONSERVATIVE"
            risk_badge = "LOW_RISK"
        elif total_risk_score <= 50:
            risk_level = "MODERATE"
            risk_badge = "BALANCED"
        elif total_risk_score <= 75:
            risk_level = "ELEVATED"
            risk_badge = "GROWTH"
        else:
            risk_level = "HIGH_RISK"
            risk_badge = "AGGRESSIVE"

        return {
            "score": total_risk_score,
            "risk_level": risk_level,
            "risk_badge": risk_badge,
            "sub_scores": {
                "sector_concentration": round(sector_risk_score, 1),
                "stock_concentration": round(stock_risk_score, 1),
                "asset_volatility": round(volatility_risk_score, 1),
                "leverage_margin": round(leverage_risk_score, 1)
            },
            "top_sector_pct": round(top_sector_pct, 1),
            "max_stock_pct": round(max_stock_pct, 1),
            "equity_ratio_pct": round(equity_ratio * 100, 1),
            "stock_count": len(stock_holdings),
            "mf_count": len(mf_holdings),
            "positions_count": len(positions)
        }

    def verify_order(self, symbol: str, quantity: int, price: float, total_family_value: float = 6296851.61) -> Dict[str, Any]:
        warnings: List[str] = []
        requires_totp = False
        approved = True

        order_val = quantity * price

        # 1. Circuit Breaker Check
        if self.circuit_breaker_triggered:
            return {
                "approved": False,
                "reason": "Trading halted: Circuit Breaker triggered due to daily drawdown limit.",
                "warnings": ["Daily loss limit exceeded"],
                "requires_totp": False
            }

        # 2. Large Order Step-Up Check (> 5 Lakhs)
        if order_val >= self.large_order_threshold:
            requires_totp = True
            warnings.append(f"Large order value (₹{order_val:,.2f} ≥ ₹{self.large_order_threshold:,.2f}) requires 2FA TOTP verification.")

        # 3. Concentration Limit Check (> 15% net wealth)
        concentration_pct = (order_val / total_family_value * 100) if total_family_value > 0 else 0.0
        if concentration_pct > self.max_stock_pct:
            warnings.append(f"Order concentration ({concentration_pct:.1f}%) exceeds single stock limit of {self.max_stock_pct}%.")

        return {
            "approved": approved,
            "order_value": round(order_val, 2),
            "concentration_pct": round(concentration_pct, 2),
            "requires_totp": requires_totp,
            "warnings": warnings
        }
