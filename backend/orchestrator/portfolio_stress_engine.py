"""
backend/orchestrator/portfolio_stress_engine.py

Institutional Portfolio Stress-Testing & Crisis Scenario Engine ("Crash & Black Swan Simulator").
Simulates severe historical Indian market disruptions across consolidated direct Demat equity
and mutual fund underlying constituents:
1. 2020 Covid March Liquidity Lock (-38% broad market)
2. 2008 Lehman GFC & Subprime Crash (-60% broad market)
3. 2024 Election Day Result Flash Volatility (-6% flash dip, PSU/CapGoods shock)
4. 2022 Global Inflation & Fed Rate Hike Shock (-16% tech compression)
5. 2015 China Yuan Devaluation & Commodity Slump (-22% metals/oil crash)
"""
from __future__ import annotations
import math
import logging
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger(__name__)

# ─── Historical Indian Market Crisis Profiles ─────────────────────────────────
HISTORICAL_CRISIS_SCENARIOS: Dict[str, Dict[str, Any]] = {
    "COVID_2020": {
        "id": "COVID_2020",
        "name": "March 2020 Covid Liquidity Lock",
        "date_range": "Feb 2020 - Mar 2020",
        "duration_months": 1.5,
        "recovery_months": 5.5,
        "broad_market_shock_pct": -38.4,
        "description": "V-shaped global liquidity shock and flight-to-cash. Mega-cap financials and small caps plummeted while Pharma was an immediate defensive beneficiary.",
        "sector_shocks": {
            "Financials": -44.0,
            "Energy": -35.0,
            "Automobile": -42.0,
            "Technology": -26.0,
            "FMCG": -14.0,
            "Healthcare": 14.0,  # Defensive outperformance
            "Telecom": -18.0,
            "Utilities": -28.0,
            "Industrials": -36.0,
            "Metals & Mining": -45.0,
            "Consumer Discretionary": -48.0,
            "Real Estate": -52.0,
            "Infrastructure": -41.0,
            "Chemicals": -30.0,
            "Other / Diversified": -35.0
        },
        "mcap_multipliers": {
            "LARGE_CAP": 1.0,
            "MID_CAP": 1.20,
            "SMALL_CAP": 1.40
        }
    },
    "LEHMAN_2008": {
        "id": "LEHMAN_2008",
        "name": "2008 Lehman GFC & Subprime Crash",
        "date_range": "Jan 2008 - Oct 2008",
        "duration_months": 10.0,
        "recovery_months": 23.0,
        "broad_market_shock_pct": -59.9,
        "description": "Protracted credit freeze and global banking solvency panic. High-beta infrastructure, real estate, and leveraged banks suffered catastrophic multi-quarter drawdowns.",
        "sector_shocks": {
            "Financials": -64.0,
            "Energy": -58.0,
            "Metals & Mining": -72.0,
            "Industrials": -66.0,
            "Real Estate": -82.0,
            "Infrastructure": -75.0,
            "Technology": -48.0,
            "Automobile": -62.0,
            "FMCG": -22.0,
            "Healthcare": -28.0,
            "Utilities": -46.0,
            "Telecom": -45.0,
            "Consumer Discretionary": -64.0,
            "Chemicals": -52.0,
            "Other / Diversified": -55.0
        },
        "mcap_multipliers": {
            "LARGE_CAP": 1.0,
            "MID_CAP": 1.28,
            "SMALL_CAP": 1.55
        }
    },
    "ELECTION_2024": {
        "id": "ELECTION_2024",
        "name": "June 4, 2024 Election Flash Shock",
        "date_range": "June 4, 2024",
        "duration_months": 0.1,
        "recovery_months": 0.2,
        "broad_market_shock_pct": -5.9,
        "description": "Sudden political majority realignment shock. PSU banks, capital goods, and defense hit lower circuit thresholds while FMCG and IT rallied defensively.",
        "sector_shocks": {
            "Industrials": -14.5,
            "Utilities": -16.2,
            "Energy": -12.4,
            "Financials": -6.8,
            "Metals & Mining": -10.5,
            "Infrastructure": -13.8,
            "Real Estate": -8.5,
            "Automobile": -4.2,
            "Technology": 1.2,    # Defensive safe haven
            "FMCG": 3.8,          # Defensive safe haven
            "Healthcare": 0.8,    # Defensive safe haven
            "Telecom": -4.5,
            "Consumer Discretionary": -2.8,
            "Chemicals": -3.5,
            "Other / Diversified": -5.0
        },
        "mcap_multipliers": {
            "LARGE_CAP": 1.0,
            "MID_CAP": 1.40,
            "SMALL_CAP": 1.65
        }
    },
    "RATE_HIKE_TECH_2022": {
        "id": "RATE_HIKE_TECH_2022",
        "name": "2022 Global Inflation & Rate Shock",
        "date_range": "Jan 2022 - Jun 2022",
        "duration_months": 6.0,
        "recovery_months": 8.0,
        "broad_market_shock_pct": -15.5,
        "description": "Global central bank rate tightening. High-PE growth tech multiples contracted steeply while Value banks and crude oil benefited from inflation pass-through.",
        "sector_shocks": {
            "Technology": -28.5,
            "Consumer Discretionary": -18.0,
            "Real Estate": -16.0,
            "Healthcare": -14.0,
            "FMCG": -6.0,
            "Financials": 3.5,    # Net interest margin expansion
            "Energy": 16.0,       # Crude oil rally
            "Metals & Mining": -12.0,
            "Industrials": -4.0,
            "Automobile": -5.0,
            "Utilities": 2.0,
            "Telecom": -8.0,
            "Infrastructure": -7.0,
            "Chemicals": -12.0,
            "Other / Diversified": -10.0
        },
        "mcap_multipliers": {
            "LARGE_CAP": 1.0,
            "MID_CAP": 1.15,
            "SMALL_CAP": 1.30
        }
    },
    "CHINA_DEVALUATION_2015": {
        "id": "CHINA_DEVALUATION_2015",
        "name": "2015 Yuan Devaluation & Commodity Slump",
        "date_range": "Aug 2015 - Feb 2016",
        "duration_months": 6.5,
        "recovery_months": 11.0,
        "broad_market_shock_pct": -22.4,
        "description": "Emerging market currency contagion and commodity deflation following Beijing's surprise devaluation of the Yuan.",
        "sector_shocks": {
            "Metals & Mining": -48.0,
            "Energy": -34.0,
            "Financials": -26.0,
            "Industrials": -22.0,
            "Real Estate": -32.0,
            "Automobile": -18.0,
            "Technology": -12.0,
            "FMCG": -8.0,
            "Healthcare": -10.0,
            "Utilities": -15.0,
            "Telecom": -16.0,
            "Consumer Discretionary": -14.0,
            "Infrastructure": -24.0,
            "Chemicals": -16.0,
            "Other / Diversified": -18.0
        },
        "mcap_multipliers": {
            "LARGE_CAP": 1.0,
            "MID_CAP": 1.20,
            "SMALL_CAP": 1.45
        }
    }
}


class PortfolioStressEngine:
    """Core analytical engine for portfolio stress-testing and historical crisis simulation."""

    def simulate_stress_test(
        self,
        unified_sectors: List[Dict[str, Any]],
        market_cap_distribution: Dict[str, Any],
        combined_portfolio_total: float,
        direct_portfolio_total: float,
        total_mf_value: float,
        selected_scenario_id: str = "COVID_2020",
        shock_multiplier: float = 1.0,
        custom_market_shock_pct: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Execute stress test simulation across unified look-through holdings.
        Computes scenario PnL, sector-by-sector destruction, asset class loss,
        1-month 95% & 99% VaR, CVaR, and defensive hedging requirements.
        """
        # Clamp multiplier to realistic range (0.25x to 3.0x)
        mult = max(0.25, min(3.0, float(shock_multiplier or 1.0)))

        # 1. Resolve Scenario Configuration
        if selected_scenario_id == "CUSTOM" and custom_market_shock_pct is not None:
            c_shock = float(custom_market_shock_pct)
            active_scenario_meta = {
                "id": "CUSTOM",
                "name": f"Custom Shock ({c_shock:+.1f}%)",
                "date_range": "User Defined",
                "duration_months": 1.0,
                "recovery_months": 6.0,
                "broad_market_shock_pct": c_shock,
                "description": f"Custom user-configured stress test with base market shock of {c_shock:+.1f}%.",
                "sector_shocks": {s["sector"]: c_shock for s in unified_sectors},
                "mcap_multipliers": {"LARGE_CAP": 1.0, "MID_CAP": 1.2, "SMALL_CAP": 1.4}
            }
        else:
            scenario_key = selected_scenario_id if selected_scenario_id in HISTORICAL_CRISIS_SCENARIOS else "COVID_2020"
            active_scenario_meta = HISTORICAL_CRISIS_SCENARIOS[scenario_key]

        # 2. Extract Portfolio Market-Cap Scalar
        tiers_list = market_cap_distribution.get("tiers") or []
        mcap_weights: Dict[str, float] = {
            "LARGE_CAP": 0.60,
            "MID_CAP": 0.25,
            "SMALL_CAP": 0.15
        }
        for t in tiers_list:
            tier_name = t.get("tier")
            if tier_name in mcap_weights:
                mcap_weights[tier_name] = (t.get("combined_weight_pct", 0.0)) / 100.0

        mcap_raw = active_scenario_meta.get("mcap_multipliers")
        mcap_multipliers: Dict[str, float] = mcap_raw if isinstance(mcap_raw, dict) else {"LARGE_CAP": 1.0, "MID_CAP": 1.2, "SMALL_CAP": 1.4}
        composite_mcap_scalar = sum(
            mcap_weights.get(tier, 0.33) * mcap_multipliers.get(tier, 1.0)
            for tier in ["LARGE_CAP", "MID_CAP", "SMALL_CAP"]
        )
        if composite_mcap_scalar <= 0:
            composite_mcap_scalar = 1.0

        # 3. Compute Detailed Impact per Sector
        sector_impacts: List[Dict[str, Any]] = []
        total_simulated_loss = 0.0
        direct_simulated_loss = 0.0
        mf_simulated_loss = 0.0

        shocks_raw = active_scenario_meta.get("sector_shocks")
        base_shocks: Dict[str, float] = shocks_raw if isinstance(shocks_raw, dict) else {}

        for s in unified_sectors:
            sec_name = s.get("sector", "Other / Diversified")
            sec_val = float(s.get("combined_value", 0.0))
            d_val = float(s.get("direct_value", 0.0))
            m_val = float(s.get("mf_value", 0.0))

            if sec_val <= 0:
                continue

            # Base historical sector shock
            raw_shock_val = base_shocks.get(sec_name)
            if raw_shock_val is None:
                # Fallback to general market shock
                raw_shock = float(str(active_scenario_meta.get("broad_market_shock_pct", -30.0)))
            else:
                raw_shock = float(str(raw_shock_val))

            # Apply multiplier and market-cap scaling
            # Scale formula: raw_shock * mult * (0.75 + 0.25 * composite_mcap_scalar)
            effective_shock_pct = round(raw_shock * mult * (0.75 + 0.25 * composite_mcap_scalar), 2)
            # Bound loss to maximum -100%
            effective_shock_pct = max(-100.0, effective_shock_pct)

            rupee_impact = round(sec_val * (effective_shock_pct / 100.0), 2)
            d_impact = round(d_val * (effective_shock_pct / 100.0), 2)
            m_impact = round(m_val * (effective_shock_pct / 100.0), 2)

            post_shock_val = round(max(0.0, sec_val + rupee_impact), 2)

            total_simulated_loss += rupee_impact
            direct_simulated_loss += d_impact
            mf_simulated_loss += m_impact

            sector_impacts.append({
                "sector": sec_name,
                "initial_value": sec_val,
                "initial_weight_pct": s.get("combined_weight_pct", 0.0),
                "simulated_shock_pct": effective_shock_pct,
                "simulated_pnl_rupee": rupee_impact,
                "post_shock_value": post_shock_val,
                "direct_loss": d_impact,
                "mf_loss": m_impact
            })

        # Sort sector impacts by magnitude of loss ascending (worst loss first)
        sector_impacts.sort(key=lambda x: x["simulated_pnl_rupee"])

        # 4. Total Portfolio Aggregate Metrics
        simulated_pnl_rupee = round(total_simulated_loss, 2)
        portfolio_total = max(1.0, combined_portfolio_total)
        simulated_pnl_pct = round((simulated_pnl_rupee / portfolio_total) * 100.0, 2)
        post_shock_portfolio_val = round(max(0.0, portfolio_total + simulated_pnl_rupee), 2)

        # 5. Statistical Value-at-Risk & Expected Shortfall (CVaR)
        # Scaled from crisis magnitude: 1-month 95% VaR (21 trading days)
        loss_magnitude_abs = abs(simulated_pnl_pct)
        # Empirical conversion factor from historical peak shock to 1-month VaR
        monthly_var_95_pct = round(min(95.0, loss_magnitude_abs * 0.58), 2)
        monthly_var_95_rupee = round((monthly_var_95_pct / 100.0) * portfolio_total, 2)

        monthly_var_99_pct = round(min(99.0, monthly_var_95_pct * 1.35), 2)
        monthly_var_99_rupee = round((monthly_var_99_pct / 100.0) * portfolio_total, 2)

        # Conditional VaR (Expected Shortfall beyond 95%)
        monthly_cvar_95_pct = round(min(99.9, monthly_var_95_pct * 1.25), 2)
        monthly_cvar_95_rupee = round((monthly_cvar_95_pct / 100.0) * portfolio_total, 2)

        # 6. Stress Resilience Rating
        if simulated_pnl_pct <= -40.0:
            resilience_rating = "CRITICAL_VULNERABILITY"
            resilience_color = "CRITICAL"
            resilience_summary = "High beta and small-cap exposure trigger severe capital destruction under this regime."
        elif simulated_pnl_pct <= -25.0:
            resilience_rating = "ELEVATED_RISK"
            resilience_color = "WARNING"
            resilience_summary = "Significant drawdown exceeds standard equity risk budgets; requires defensive reallocation."
        elif simulated_pnl_pct <= -15.0:
            resilience_rating = "MODERATE_DEFENSE"
            resilience_color = "ACCENT"
            resilience_summary = "Portfolio demonstrates reasonable ballast; FMCG/Pharma anchors absorb majority of liquidity shocks."
        else:
            resilience_rating = "HIGH_RESILIENCE"
            resilience_color = "POSITIVE"
            resilience_summary = "Robust defensive architecture preserves wealth effectively through historical turmoil."

        # 7. Crisis Defensive Hedging Blueprint
        # NIFTY Index Put hedge sizing (Assuming NIFTY index ~24,000, Lot size 25 = ₹6,00,000 contract value)
        contract_notional = 600000.0
        nifty_put_lots = max(1, math.ceil((portfolio_total * 0.75) / contract_notional))
        suggested_gold_buffer = round(portfolio_total * 0.12, 2)
        suggested_cash_reserve = round(portfolio_total * 0.10, 2)

        defensive_blueprint = {
            "nifty_put_hedge_lots": nifty_put_lots,
            "contract_notional": contract_notional,
            "suggested_gold_buffer": suggested_gold_buffer,
            "suggested_cash_reserve": suggested_cash_reserve,
            "recommended_etfs": [
                {"symbol": "GOLDBEES", "name": "Nippon India ETF Gold BeES", "role": "Macro Stagflation & Crisis Shield", "target_pct": 12.0},
                {"symbol": "LIQUIDBEES", "name": "Nippon India ETF Liquid BeES", "role": "Cash Liquidity & Dip Deployment Reserve", "target_pct": 10.0}
            ],
            "actionable_takeaway": (
                f"To insulate your ₹{portfolio_total:,.0f} portfolio against a {abs(simulated_pnl_pct)}% drawdown "
                f"(₹{abs(simulated_pnl_rupee):,.0f} simulated loss in {active_scenario_meta['name']}), "
                f"maintain {nifty_put_lots} NIFTY At-the-Money Put contracts as systematic disaster insurance, "
                f"or maintain a ₹{suggested_gold_buffer:,.0f} (12%) Gold allocation."
            )
        }

        # 8. Multi-Crisis Side-by-Side Comparison Matrix
        all_scenario_comparisons: List[Dict[str, Any]] = []
        for s_id, s_meta in HISTORICAL_CRISIS_SCENARIOS.items():
            sc_loss = 0.0
            sc_shocks = s_meta.get("sector_shocks", {})
            for sec in unified_sectors:
                val = float(sec.get("combined_value", 0.0))
                if val <= 0:
                    continue
                shk = sc_shocks.get(sec["sector"], s_meta.get("broad_market_shock_pct", -30.0))
                eff_shk = max(-100.0, shk * mult * (0.75 + 0.25 * composite_mcap_scalar))
                sc_loss += val * (eff_shk / 100.0)

            sc_pnl_pct = round((sc_loss / portfolio_total) * 100.0, 2)
            all_scenario_comparisons.append({
                "scenario_id": s_id,
                "name": s_meta["name"],
                "date_range": s_meta["date_range"],
                "recovery_months": s_meta["recovery_months"],
                "broad_market_shock_pct": s_meta["broad_market_shock_pct"],
                "portfolio_simulated_loss_pct": sc_pnl_pct,
                "portfolio_simulated_loss_rupee": round(sc_loss, 2),
                "resilience_rating": (
                    "CRITICAL_VULNERABILITY" if sc_pnl_pct <= -40.0 else
                    "ELEVATED_RISK" if sc_pnl_pct <= -25.0 else
                    "MODERATE_DEFENSE" if sc_pnl_pct <= -15.0 else "HIGH_RESILIENCE"
                )
            })

        # Sort comparisons by loss descending (worst loss first)
        all_scenario_comparisons.sort(key=lambda x: x["portfolio_simulated_loss_pct"])

        return {
            "selected_scenario": active_scenario_meta,
            "shock_multiplier": mult,
            "simulated_pnl_rupee": simulated_pnl_rupee,
            "simulated_pnl_pct": simulated_pnl_pct,
            "initial_portfolio_value": round(portfolio_total, 2),
            "projected_portfolio_value": post_shock_portfolio_val,
            "direct_portfolio_loss": round(direct_simulated_loss, 2),
            "mf_portfolio_loss": round(mf_simulated_loss, 2),
            "resilience_rating": resilience_rating,
            "resilience_color": resilience_color,
            "resilience_summary": resilience_summary,
            "var_metrics": {
                "monthly_var_95_pct": monthly_var_95_pct,
                "monthly_var_95_rupee": monthly_var_95_rupee,
                "monthly_var_99_pct": monthly_var_99_pct,
                "monthly_var_99_rupee": monthly_var_99_rupee,
                "monthly_cvar_95_pct": monthly_cvar_95_pct,
                "monthly_cvar_95_rupee": monthly_cvar_95_rupee
            },
            "defensive_hedging_blueprint": defensive_blueprint,
            "sector_impacts": sector_impacts,
            "all_scenario_comparisons": all_scenario_comparisons,
            "available_scenarios": list(HISTORICAL_CRISIS_SCENARIOS.values())
        }
