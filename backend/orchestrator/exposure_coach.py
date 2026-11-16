"""
backend/orchestrator/exposure_coach.py

Vaultra Dynamic Exposure Coach.
Synthesizes:
1. O'Neil Market Regime (Nifty 50 Distribution Day count and FTD status)
2. Institutional FII/DII Cash and F&O Open Interest Long/Short Ratio
3. Multi-account family vault drawdown status

Outputs:
- Global Portfolio Posture: FULL_OFFENSE | MODERATE | EXPEDITIONARY | DEFENSIVE
- Recommended Equity Exposure % vs Cash Cushion %
- Position sizing multipliers and max open position count
- Pyramiding rules and actionable directives
"""
from __future__ import annotations

import logging
import datetime
from dataclasses import dataclass, asdict
from typing import Dict, Any, List, Optional

from orchestrator.nifty_regime import NiftyRegimeEngine, MarketRegimeState
from orchestrator.fii_dii_flow import FiiDiiFlowEngine, InstitutionalSentimentSnapshot

logger = logging.getLogger(__name__)

@dataclass
class ExposurePosture:
    as_of_date: str
    regime_state: str
    total_active_dds: int
    fii_long_ratio_pct: float
    fii_sentiment: str
    global_risk_posture: str  # "FULL_OFFENSE" | "MODERATE" | "EXPEDITIONARY" | "DEFENSIVE"
    recommended_equity_exposure_pct: int
    recommended_cash_cushion_pct: int
    max_open_positions: int
    risk_per_trade_pct: float
    pyramiding_allowed: bool
    account_circuits: Dict[str, Any]
    actionable_rules: List[str]

class VaultraExposureCoach:
    def __init__(
        self,
        regime_engine: Optional[NiftyRegimeEngine] = None,
        fii_dii_engine: Optional[FiiDiiFlowEngine] = None
    ):
        self.regime_engine = regime_engine or NiftyRegimeEngine()
        self.fii_dii_engine = fii_dii_engine or FiiDiiFlowEngine()

    async def evaluate_posture(
        self,
        symbol: str = "^NSEI",
        account_circuits: Optional[Dict[str, Any]] = None
    ) -> ExposurePosture:
        """Synthesizes market regime, institutional flow, and account states into posture."""
        regime = await self.regime_engine.evaluate_regime(symbol)
        flow = self.fii_dii_engine.get_latest_sentiment()
        circuits = account_circuits or {}

        # ── Posture State Machine ─────────────────────────────────────────────
        rules: List[str] = []
        state = regime.regime_state
        dds = regime.total_active_dds
        fii_long = flow.fii_long_ratio_pct

        if state == "CONFIRMED_UPTREND" and dds <= 2 and fii_long >= 50.0:
            posture = "FULL_OFFENSE"
            equity_pct = 100
            cash_pct = 0
            max_positions = 12
            risk_per_trade = 1.0
            pyramiding = True
            rules.append("Confirmed Uptrend with low institutional distribution (≤2 DDs).")
            rules.append(f"FII Long Ratio at healthy {fii_long}%. Full 100% equity allocation active.")
            rules.append("Pyramiding allowed on winners clearing initial pivot by ≥2.5%.")

        elif state == "CONFIRMED_UPTREND" and (dds >= 3 or fii_long < 50.0):
            posture = "MODERATE"
            equity_pct = 75
            cash_pct = 25
            max_positions = 8
            risk_per_trade = 0.75
            pyramiding = False
            rules.append(f"Uptrend active but institutional pressure detected ({dds} DDs, FII Long {fii_long}%).")
            rules.append("Trim exposure ceiling to 75%. Raise 25% cash cushion.")
            rules.append("No pyramiding. Cut losers strictly at 5-7% from pivot entry.")

        elif state == "UPTREND_UNDER_PRESSURE":
            posture = "MODERATE"
            equity_pct = 60
            cash_pct = 40
            max_positions = 6
            risk_per_trade = 0.75
            pyramiding = False
            rules.append("Market Uptrend Under Pressure (4-5 Distribution Days).")
            rules.append("Cease all new margin leverage. Maintain 40% cash cushion.")
            rules.append("Sell lagging holdings breaking below their 50-day moving average.")

        elif state == "RALLY_ATTEMPT":
            posture = "EXPEDITIONARY"
            equity_pct = 35
            cash_pct = 65
            max_positions = 4
            risk_per_trade = 0.50
            pyramiding = False
            rules.append("Rally Attempt underway from market low.")
            rules.append("Take only small feeler/pilot positions (max 35% portfolio exposure).")
            rules.append("Await a confirmed Follow-Through Day (FTD) before aggressive deployment.")

        else:  # MARKET_IN_CORRECTION
            posture = "DEFENSIVE"
            equity_pct = 20
            cash_pct = 80
            max_positions = 2
            risk_per_trade = 0.50
            pyramiding = False
            rules.append("Market in Correction with heavy distribution or broken key moving averages.")
            rules.append("Capital preservation mode active. 80%+ cash / liquid fund cushion.")
            rules.append("New long breakout purchases strictly prohibited. Protect capital.")

        # Check if any family accounts are halted
        halted_vaults = [aid for aid, c in circuits.items() if c.get("is_halted") or c.get("status") == "CIRCUIT_BREAKER_TRIGGERED"]
        if halted_vaults:
            rules.append(f"Account Circuit Breaker active for {len(halted_vaults)} vault(s): {', '.join(halted_vaults)}.")

        return ExposurePosture(
            as_of_date=regime.as_of_date,
            regime_state=state,
            total_active_dds=dds,
            fii_long_ratio_pct=round(fii_long, 1),
            fii_sentiment=flow.sentiment_category,
            global_risk_posture=posture,
            recommended_equity_exposure_pct=equity_pct,
            recommended_cash_cushion_pct=cash_pct,
            max_open_positions=max_positions,
            risk_per_trade_pct=risk_per_trade,
            pyramiding_allowed=pyramiding,
            account_circuits=circuits,
            actionable_rules=rules
        )
