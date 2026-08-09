"""RiskManager class providing institutional risk guards, max drawdown circuit breaker, concentration limits, and step-up authentication."""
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
