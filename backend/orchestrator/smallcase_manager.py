"""Smallcase Gateway & Thematic Basket Execution Manager for Vaultra."""
from __future__ import annotations
from typing import List, Dict, Any, Optional
import logging

logger = logging.getLogger(__name__)

SMALLCASE_BASKETS = [
  {
    "id": "sc_all_weather",
    "name": "All Weather Investing",
    "publisher": "Windmill Capital",
    "category": "Asset Allocation",
    "risk_level": "Low",
    "cagr_3y": 14.8,
    "min_investment": 3450.0,
    "description": "One-stop portfolio for equity, gold, and fixed income designed for all market cycles.",
    "constituents": [
      {"symbol": "NIFTYBEES", "weight_pct": 40.0, "current_price": 265.40},
      {"symbol": "GOLDBEES", "weight_pct": 25.0, "current_price": 68.20},
      {"symbol": "LIQUIDBEES", "weight_pct": 20.0, "current_price": 1000.00},
      {"symbol": "JUNIORBEES", "weight_pct": 15.0, "current_price": 620.15}
    ]
  },
  {
    "id": "sc_top_100",
    "name": "Top 100 Stocks",
    "publisher": "Windmill Capital",
    "category": "Large Cap",
    "risk_level": "Low",
    "cagr_3y": 18.2,
    "min_investment": 5200.0,
    "description": "India's largest 100 bluechip companies delivering steady compound growth.",
    "constituents": [
      {"symbol": "RELIANCE", "weight_pct": 25.0, "current_price": 1335.50},
      {"symbol": "TCS", "weight_pct": 20.0, "current_price": 4120.00},
      {"symbol": "HDFCBANK", "weight_pct": 20.0, "current_price": 1680.20},
      {"symbol": "ICICIBANK", "weight_pct": 18.0, "current_price": 1240.00},
      {"symbol": "INFY", "weight_pct": 17.0, "current_price": 1845.30}
    ]
  },
  {
    "id": "sc_it_tracker",
    "name": "IT Tracker",
    "publisher": "Wright Research",
    "category": "Sectoral",
    "risk_level": "Medium",
    "cagr_3y": 24.5,
    "min_investment": 4100.0,
    "description": "Top Indian IT software and digital transformation exporters.",
    "constituents": [
      {"symbol": "TCS", "weight_pct": 30.0, "current_price": 4120.00},
      {"symbol": "INFY", "weight_pct": 25.0, "current_price": 1845.30},
      {"symbol": "TECHM", "weight_pct": 18.0, "current_price": 1420.10},
      {"symbol": "WIPRO", "weight_pct": 15.0, "current_price": 540.60},
      {"symbol": "LTIM", "weight_pct": 12.0, "current_price": 5890.00}
    ]
  },
  {
    "id": "sc_dividend_aristocrats",
    "name": "Dividend Aristocrats",
    "publisher": "Capitalmind",
    "category": "Dividend Yield",
    "risk_level": "Medium",
    "cagr_3y": 16.5,
    "min_investment": 3800.0,
    "description": "High dividend-yielding companies with stable cashflow payout track record.",
    "constituents": [
      {"symbol": "ITC", "weight_pct": 30.0, "current_price": 492.50},
      {"symbol": "COALINDIA", "weight_pct": 25.0, "current_price": 515.00},
      {"symbol": "VEDL", "weight_pct": 25.0, "current_price": 445.80},
      {"symbol": "POWERGRID", "weight_pct": 20.0, "current_price": 340.20}
    ]
  },
  {
    "id": "sc_auto_ev",
    "name": "Auto & EV Momentum",
    "publisher": "Windmill Capital",
    "category": "Thematic",
    "risk_level": "High",
    "cagr_3y": 29.8,
    "min_investment": 6500.0,
    "description": "Automakers and battery suppliers riding the electric mobility transformation.",
    "constituents": [
      {"symbol": "TATAMOTORS", "weight_pct": 35.0, "current_price": 1080.00},
      {"symbol": "M&M", "weight_pct": 25.0, "current_price": 2890.50},
      {"symbol": "MARUTI", "weight_pct": 25.0, "current_price": 12450.00},
      {"symbol": "TATAELXSI", "weight_pct": 15.0, "current_price": 7890.00}
    ]
  }
]

class SmallcaseManager:
    """Manages Smallcase Gateway basket queries, portfolio tracking, authentication session, and multi-account execution."""
    
    def __init__(self, orchestrator: Any):
        self.orchestrator = orchestrator
        self.is_connected = True
        self.gateway_user_id = "sc_user_98412"
        self.connected_broker = "ZERODHA"
        self.auth_token = "sc_auth_token_98412_vaultra"

        self.active_investments: List[Dict[str, Any]] = [
            {
                "smallcase_id": "sc_all_weather",
                "smallcase_name": "All Weather Investing",
                "account_id": "zerodha_LV5439",
                "invested_amount": 105000.0,
                "current_value": 124800.0,
                "pnl": 19800.0,
                "pnl_pct": 18.85,
                "units": 30,
                "rebalance_available": False,
                "last_invested_date": "2026-06-15"
            },
            {
                "smallcase_id": "sc_top_100",
                "smallcase_name": "Top 100 Stocks",
                "account_id": "upstox_20492",
                "invested_amount": 150000.0,
                "current_value": 178500.0,
                "pnl": 28500.0,
                "pnl_pct": 19.0,
                "units": 28,
                "rebalance_available": True,
                "last_invested_date": "2026-05-20"
            }
        ]

    def get_status(self) -> Dict[str, Any]:
        return {
            "is_connected": self.is_connected,
            "gateway_user_id": self.gateway_user_id if self.is_connected else None,
            "connected_broker": self.connected_broker if self.is_connected else None,
            "connected_accounts_count": len(self.orchestrator.clients) if self.is_connected else 0
        }

    def connect(self, broker: str = "ZERODHA", auth_token: Optional[str] = None) -> Dict[str, Any]:
        self.is_connected = True
        self.connected_broker = broker.upper()
        if auth_token:
            self.auth_token = auth_token
        return {
            "status": "SUCCESS",
            "message": f"Successfully authenticated Smallcase Gateway via {self.connected_broker} SSO",
            "is_connected": True,
            "gateway_user_id": self.gateway_user_id,
            "connected_broker": self.connected_broker
        }

    def disconnect(self) -> Dict[str, Any]:
        self.is_connected = False
        return {
            "status": "SUCCESS",
            "message": "Smallcase Gateway session logged out.",
            "is_connected": False
        }

    def get_baskets(self) -> List[Dict[str, Any]]:
        return SMALLCASE_BASKETS

    def get_investments(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        if not self.is_connected:
            return []
        if not account_id or account_id == "ALL":
            return self.active_investments
        return [inv for inv in self.active_investments if inv.get("account_id") == account_id]

    async def execute_smallcase(self, smallcase_id: str, account_ids: List[str], multiplier: int = 1) -> Dict[str, Any]:
        if not self.is_connected:
            raise PermissionError("Smallcase Gateway is not logged in. Please authenticate via Broker SSO.")

        basket = next((b for b in SMALLCASE_BASKETS if b["id"] == smallcase_id), None)
        if not basket:
            raise ValueError(f"Smallcase basket {smallcase_id} not found")

        total_basket_price = basket["min_investment"] * multiplier
        executed_orders = []

        for acc_id in account_ids:
            for constituent in basket["constituents"]:
                qty = max(1, int((total_basket_price * (constituent["weight_pct"] / 100.0)) / constituent["current_price"]))
                order_ticket = {
                    "account_id": acc_id,
                    "symbol": constituent["symbol"],
                    "transaction_type": "BUY",
                    "quantity": qty,
                    "order_type": "MARKET",
                    "price": constituent["current_price"],
                    "status": "COMPLETE",
                    "smallcase_id": smallcase_id
                }
                executed_orders.append(order_ticket)

            # Record investment
            self.active_investments.append({
                "smallcase_id": smallcase_id,
                "smallcase_name": basket["name"],
                "account_id": acc_id,
                "invested_amount": total_basket_price,
                "current_value": total_basket_price,
                "pnl": 0.0,
                "pnl_pct": 0.0,
                "units": multiplier,
                "rebalance_available": False,
                "last_invested_date": "2026-08-10"
            })

        return {
            "status": "SUCCESS",
            "message": f"Executed Smallcase '{basket['name']}' across {len(account_ids)} accounts",
            "smallcase_id": smallcase_id,
            "total_investment": total_basket_price * len(account_ids),
            "orders_count": len(executed_orders),
            "orders": executed_orders
        }
