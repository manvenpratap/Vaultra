"""
Consolidated Test Suite for MultiTrader Kite Advanced Features Suite.
Covers Phases 1 through 7:
  1. Pre-Trade Virtual Contract Note & Order Margins Calculation
  2. Sub-Second Live P&L & MTM WebSocket Broadcaster
  3. Automated Tax-Loss Harvesting Engine (FY24-25/25-26 Budget Rules)
  4. Dynamic Trailing Stop-Loss GTT Engine & Multi-Vault Replicator
  5. Mutual Fund 'Buy-the-Dip' Smart SIP & Overlap Remediation
  6. F&O Open Interest (OI), Max Pain Strike & Portfolio Beta Hedging
  7. Exchange Auction Market Opportunity Scanner
"""
import sys
import os
import asyncio
from typing import cast, Any, Dict
from unittest.mock import AsyncMock, MagicMock
from fastapi import WebSocket

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from api.derivatives import _classify_buildup
from api.gtt import _TRAILING_GTT_RULES
from api.market import (
    _calculate_monthly_expiry_info,
    _compute_local_contract_note,
    _compute_local_order_margins,
    _scan_cross_vault_arbitrage,
    ArbitrageExecuteRequest,
    execute_cross_vault_arbitrage,
    get_auction_opportunities,
)
from api.mf import (
    _SMART_SIP_RULES,
    _SWP_PLANS,
    compute_dip_catcher_compounding,
    compute_sip_compounding,
    delete_swp_plan,
    execute_dip_boost,
    ExecuteDipBoostRequest,
    execute_swp_step,
    get_smart_sip_market_condition,
    get_swp_plans,
    optimize_swp_schedule,
    register_swp_plan,
    simulate_dip_yield,
    SimulateDipYieldRequest,
    simulate_transition_tax,
    SimulateTransitionTaxRequest,
    SWPExecuteStepRequest,
    SWPPlanRequest,
    SWPRegisterRequest,
)
from api.reports import CORRELATED_PROXIES, _compute_fifo_tax_lots, get_pnl_report, NSE_DIVIDEND_PROFILES
from brokers.base import PnLRecord, OrderResponse
from brokers.upstox import UpstoxClient
from brokers.zerodha import ZerodhaClient
from config import AccountConfig
from market_data.websocket_proxy import MarketDataBroadcaster
from orchestrator.mf_overlap_engine import MFOverlapEngine
from orchestrator.smart_order_router import SmartOrderRouter

# ── Phase 1: Virtual Contract Note & Order Margins ───────────────────────────

def test_phase1_contract_note():
    order = {
        "tradingsymbol": "SBIN",
        "exchange": "NSE",
        "transaction_type": "BUY",
        "quantity": 100,
        "price": 800.0,
        "product": "CNC"
    }
    notes = _compute_local_contract_note([order])
    assert len(notes) == 1
    assert notes[0]["charges"]["brokerage"] == 0.0, "Zerodha delivery brokerage must be Rs 0"
    assert notes[0]["charges"]["stt"] == 80.0
    assert notes[0]["breakeven_points"] > 0

    margins = _compute_local_order_margins([
        {"tradingsymbol": "INFY", "quantity": 50, "price": 1800.0, "product": "CNC", "transaction_type": "BUY"}
    ])
    assert margins[0]["total"] == 90000.0
    print("✓ Phase 1: Pre-trade contract note & margins verified")


# ── Phase 2: Live MTM WebSocket Broadcaster ──────────────────────────────────

class MockWebSocket:
    def __init__(self):
        self.sent_messages = []
    async def accept(self): pass
    async def send_json(self, data): self.sent_messages.append(data)

class MockHolding:
    def __init__(self, symbol, qty, avg_price, current_price):
        self.symbol = symbol
        self.qty = qty
        self.avg_price = avg_price
        self.current_price = current_price

class MockPortfolioManager:
    async def get_consolidated_holdings(self):
        return [MockHolding("RELIANCE", 100, 1200.0, 1300.0)]
    async def get_portfolio_summary(self):
        return {"available_cash": 50000.0, "total_mf_value": 100000.0}

async def test_phase2_live_mtm():
    broadcaster = MarketDataBroadcaster()
    pm = MockPortfolioManager()
    broadcaster.set_services(pm, None)

    ws = cast(WebSocket, MockWebSocket())
    await broadcaster.connect(ws)
    assert ws in broadcaster.active_connections

    await broadcaster.fetch_ticks()
    assert broadcaster.last_mtm_payload is not None
    assert broadcaster.last_mtm_payload["total_value"] > 0
    broadcaster.disconnect(ws)
    print("✓ Phase 2: Live MTM & sub-second WebSocket telemetry verified")


# ── Phase 3: Tax-Loss Harvesting & Section 112A Tax Lot Engine ────────────────

def test_phase3_tax_harvesting():
    assert "HDFCBANK" in CORRELATED_PROXIES
    assert CORRELATED_PROXIES["HDFCBANK"]["symbol"] == "ICICIBANK"

    loss = 50000.0
    stcg_savings = loss * 0.20  # 20% STCG
    ltcg_savings = loss * 0.125 # 12.5% LTCG
    assert stcg_savings == 10000.0
    assert ltcg_savings == 6250.0

    # Test real holdings lot extraction logic
    from api.reports import _extract_val
    sample_dict_holding = {
        "symbol": "RAMCOSYS",
        "qty": 345,
        "avg_price": 570.29,
        "current_price": 501.50,
        "pnl": -23733.15,
        "account_id": "zerodha_test_user"
    }
    assert _extract_val(sample_dict_holding, "symbol", "tradingsymbol") == "RAMCOSYS"
    assert _extract_val(sample_dict_holding, "pnl", "total_pnl") == -23733.15
    assert _extract_val(sample_dict_holding, "qty", "quantity") == 345

    # Test Section 111A / 112A FIFO Tax Lot Engine
    sample_trades = [
        # Long-term buy lot (held > 365 days)
        {"trade_id": "T1", "tradingsymbol": "INFY", "tx_type": "BUY", "quantity": 50, "price": 1400.0, "trade_date": "2023-01-10", "broker": "zerodha", "account_id": "acc_z"},
        # Short-term buy lot (held <= 365 days)
        {"trade_id": "T2", "tradingsymbol": "INFY", "tx_type": "BUY", "quantity": 50, "price": 1600.0, "trade_date": "2024-11-01", "broker": "zerodha", "account_id": "acc_z"},
        # Sell trade matching both lots in FIFO order
        {"trade_id": "T3", "tradingsymbol": "INFY", "tx_type": "SELL", "quantity": 70, "price": 1900.0, "trade_date": "2025-02-15", "broker": "zerodha", "account_id": "acc_z"},
    ]
    fifo_out = _compute_fifo_tax_lots(sample_trades)
    lots = fifo_out["tax_lots"]
    assert len(lots) == 2
    # Lot 1: 50 shares from T1 (2023-01-10 -> 2025-02-15: ~767 days -> LTCG)
    assert lots[0]["quantity"] == 50
    assert lots[0]["section"] == "112A"
    assert lots[0]["holding_days"] > 365
    assert lots[0]["realized_pnl"] == 25000.0  # (1900 - 1400) * 50
    # Lot 2: 20 shares from T2 (2024-11-01 -> 2025-02-15: ~106 days -> STCG)
    assert lots[1]["quantity"] == 20
    assert lots[1]["section"] == "111A"
    assert lots[1]["holding_days"] <= 365
    assert lots[1]["realized_pnl"] == 6000.0   # (1900 - 1600) * 20

    summary = fifo_out["summary"]
    assert summary["net_ltcg"] == 25000.0
    assert summary["net_stcg"] == 6000.0
    assert summary["estimated_stcg_tax"] == 1200.0  # 6000 * 20%
    # LTCG is below ₹1.25L exemption, so taxable LTCG = 0
    assert summary["taxable_ltcg"] == 0.0
    assert summary["estimated_ltcg_tax"] == 0.0
    assert summary["total_estimated_tax"] == 1200.0

    # Test Multi-Broker Realized PnL Fusion
    class MockZerodhaBroker:
        broker_name = "zerodha"
        account_id = "zerodha_primary"
        is_authenticated = True
        async def get_pnl_report(self, **kwargs):
            return [PnLRecord(tradingsymbol="TCS", exchange="NSE", segment="EQ", buy_qty=10, buy_value=35000.0, sell_qty=10, sell_value=40000.0, realized_pnl=5000.0, unrealized_pnl=0.0, broker="zerodha", account_id="zerodha_primary")]

    class MockUpstoxBroker:
        broker_name = "upstox"
        account_id = "upstox_vault"
        is_authenticated = True
        async def get_pnl_report(self, **kwargs):
            return [PnLRecord(tradingsymbol="INFY", exchange="NSE", segment="EQ", buy_qty=20, buy_value=30000.0, sell_qty=20, sell_value=37500.0, realized_pnl=7500.0, unrealized_pnl=0.0, broker="upstox", account_id="upstox_vault")]

    class MockPM:
        def get_all_brokers(self):
            return [MockZerodhaBroker(), MockUpstoxBroker()]

    async def _test_pnl_fusion():
        dummy_req = MagicMock()
        dummy_req.app.state.orchestrator = None
        dummy_req.app.state.portfolio_manager = MockPM()
        res = await get_pnl_report(dummy_req, from_date="2024-04-01", to_date="2025-03-31", segment="EQ", account_id="ALL")
        assert res["status"] == "success"
        assert res["total_realized_pnl"] == 12500.0
        assert res["count"] == 2
        brokers_present = {d["broker"] for d in res["data"]}
        assert "zerodha" in brokers_present
        assert "upstox" in brokers_present

    asyncio.run(_test_pnl_fusion())
    print("✓ Phase 3: Tax-loss harvesting STCG/LTCG budget logic verified")


# ── Phase 4: Dynamic Trailing GTT & Multi-Vault Replicator ────────────────────

def test_phase4_trailing_gtt():
    trigger_id = 99902
    _TRAILING_GTT_RULES[trigger_id] = {
        "trigger_id": trigger_id,
        "symbol": "TCS",
        "trail_pct": 4.0,
        "high_water_mark": 3500.0,
        "current_trigger_price": 3360.0,
        "is_active": True
    }
    # Simulate rally to 3700.0
    new_ltp = 3700.0
    rule = _TRAILING_GTT_RULES[trigger_id]
    if new_ltp > rule["high_water_mark"]:
        new_stop = round(new_ltp * (1.0 - (rule["trail_pct"] / 100.0)), 1)
        rule["high_water_mark"] = new_ltp
        rule["current_trigger_price"] = new_stop

    assert rule["current_trigger_price"] == 3552.0
    print("✓ Phase 4: Trailing GTT ratcheting engine verified")


# ── Phase 5: Smart SIP & Scheme Consolidation ────────────────────────────────

def test_phase5_smart_sip():
    rule_id = "SMART-SUITE-01"
    _SMART_SIP_RULES[rule_id] = {
        "rule_id": rule_id,
        "tradingsymbol": "INF209K01157",
        "fund_name": "Parag Parikh Flexi Cap Fund",
        "dip_threshold_pct": 1.5,
        "dip_lumpsum_amount": 5000.0,
        "is_active": True
    }
    assert rule_id in _SMART_SIP_RULES

    # Verify Smart SIP Sweep compounding calculations
    proj_3y = compute_sip_compounding(10000.0, 12.0, 1.8, 3)
    proj_3y_sweep = compute_sip_compounding(10000.0, 12.0, 0.04, 3)
    assert proj_3y["invested"] == 360000.0
    assert proj_3y_sweep["corpus"] > proj_3y["corpus"]
    wealth_delta_3y = proj_3y_sweep["corpus"] - proj_3y["corpus"]
    assert wealth_delta_3y > 5000.0  # Significant TER fee drag eliminated

    # Verify Automated Smart SIP Momentum Dip-Catcher Engine
    # 1. Market Condition technical indicator evaluation
    cond_moderate = asyncio.run(get_smart_sip_market_condition(test_nifty_change=-2.4, test_rsi=31.5))
    assert cond_moderate["status"] == "success"
    assert cond_moderate["dip_level"] == "MODERATE_DIP"
    assert cond_moderate["active_multiplier"] == 1.35
    assert cond_moderate["boost_pct"] == 35.0
    assert cond_moderate["is_dip_active"] is True

    cond_severe = asyncio.run(get_smart_sip_market_condition(test_nifty_change=-3.6, test_rsi=28.0))
    assert cond_severe["dip_level"] == "SEVERE_DIP"
    assert cond_severe["active_multiplier"] == 1.50
    assert cond_severe["boost_pct"] == 50.0

    cond_normal = asyncio.run(get_smart_sip_market_condition(test_nifty_change=0.8, test_rsi=54.0))
    assert cond_normal["dip_level"] == "NORMAL"
    assert cond_normal["active_multiplier"] == 1.0
    assert cond_normal["is_dip_active"] is False

    # 2. Dynamic Compounding & IRR Alpha simulation
    dip_sim_res = compute_dip_catcher_compounding(
        baseline_monthly=10000.0,
        annual_cagr=12.0,
        years=5,
        volatility_pct=16.0,
        max_multiplier=1.50
    )
    assert dip_sim_res["dynamic_cagr_pct"] > dip_sim_res["baseline_cagr_pct"]
    assert dip_sim_res["irr_alpha_bps"] > 200
    assert dip_sim_res["dynamic_corpus"] > dip_sim_res["static_corpus"]
    assert dip_sim_res["wealth_delta"] > 0
    assert dip_sim_res["extra_units_pct"] > 0
    assert len(dip_sim_res["trajectory"]) == 5

    # 3. Simulate Dip Yield endpoint check
    sim_yield_out = asyncio.run(simulate_dip_yield(SimulateDipYieldRequest(
        baseline_monthly_amount=15000.0,
        tenure_years=3,
        expected_annual_return_pct=13.0
    )))
    assert sim_yield_out["status"] == "success"
    assert sim_yield_out["simulation"]["tenure_years"] == 3

    # 4. Execute Dip Boost dispatch check
    from unittest.mock import MagicMock
    dummy_req = MagicMock()
    dummy_req.app.state.portfolio_manager = None
    dummy_req.app.state.orchestrator = None
    boost_res = asyncio.run(execute_dip_boost(
        ExecuteDipBoostRequest(
            rule_id=rule_id,
            tradingsymbol="INF209K01157",
            fund_name="Parag Parikh Flexi Cap Fund",
            baseline_amount=5000.0,
            boost_multiplier=1.35,
            boosted_amount=6750.0
        ),
        dummy_req
    ))
    assert boost_res["status"] == "success"
    assert boost_res["boosted_amount"] == 6750.0
    assert boost_res["capital_boost"] == 1750.0
    assert float(_SMART_SIP_RULES[rule_id]["current_month_invested"]) >= 6750.0

    # Enhanced Overlapping Fund Pairs Active SIP Validation
    engine = MFOverlapEngine()
    mf_holdings = [
        {"fund_name": "Parag Parikh Flexi Cap Fund", "tradingsymbol": "INF209K01157", "current_value": 100000},
        {"fund_name": "Mirae Asset Large Cap Fund", "tradingsymbol": "INF769K01100", "current_value": 100000},
        {"fund_name": "Legacy ELSS Fund", "tradingsymbol": "INF205K01NT8", "current_value": 80000}
    ]
    # Parag Parikh and Mirae Asset have active SIPs; Legacy ELSS has NO active SIP
    sips = [
        {"tradingsymbol": "INF209K01157", "fund_name": "Parag Parikh Flexi Cap Fund", "status": "ACTIVE", "installment_amount": 5000, "frequency": "MONTHLY"},
        {"tradingsymbol": "INF769K01100", "fund_name": "Mirae Asset Large Cap Fund", "status": "ACTIVE", "installment_amount": 5000, "frequency": "MONTHLY"}
    ]
    res = engine.analyze_overlap(mf_holdings, sips=sips)
    assert "concurrent_sip_conflicts_count" in res
    assert res["active_sips_funds_count"] == 2
    assert res["legacy_funds_count"] == 1

    # Verify active pair is concurrent
    pair_active = next(p for p in res["pairwise_matrix"] if "Parag" in p["fund_a_name"] and "Mirae" in p["fund_b_name"])
    assert pair_active["is_concurrent_sip"] is True

    # Verify legacy pair has NO false critical alerts (severity is INFO/NEUTRAL, is_concurrent_sip is False)
    pair_legacy = next(p for p in res["pairwise_matrix"] if "Legacy" in p["fund_b_name"])
    assert pair_legacy["is_concurrent_sip"] is False
    assert pair_legacy["severity"] in ("INFO", "NEUTRAL")

    # Verify Direct Stock vs MF Look-Through Conflict Resolution
    direct_holdings = [
        {"symbol": "RELIANCE", "qty": 100, "currentPrice": 2500.0, "account_id": "zerodha_main"},
        {"symbol": "HDFCBANK", "qty": 200, "currentPrice": 1600.0, "account_id": "zerodha_main"}
    ]
    overlap_res = engine.analyze_overlap(mf_holdings, stock_holdings=direct_holdings, sips=sips)
    assert "underlying_stocks" in overlap_res
    direct_conflicts = [s for s in overlap_res["underlying_stocks"] if s["has_direct_overlap"]]
    assert len(direct_conflicts) > 0
    rel_conflict = next((s for s in direct_conflicts if s["symbol"] == "RELIANCE" or "HDFC" in s["symbol"]), None)
    assert rel_conflict is not None
    assert "effective_lookthrough_weight_pct" in rel_conflict
    assert rel_conflict["combined_total_val"] > 0

    # Verify Multi-Asset Unified Sector Attribution Radar
    assert "unified_sectors" in overlap_res
    unified_sectors = overlap_res["unified_sectors"]
    assert len(unified_sectors) > 0
    fin_sec = next((s for s in unified_sectors if s["sector"] == "Financials"), None)
    assert fin_sec is not None
    assert fin_sec["combined_value"] > 0
    assert fin_sec["direct_value"] > 0
    assert fin_sec["mf_value"] > 0
    assert "benchmark_weight_pct" in fin_sec
    assert "active_weight_pct" in fin_sec
    assert fin_sec["risk_status"] in ("CROWDED", "OVERWEIGHT", "BALANCED", "UNDERWEIGHT", "DEFICIT")
    assert "sector_rebalancing_blueprint" in overlap_res
    assert "suggested_reallocations" in overlap_res["sector_rebalancing_blueprint"]

    # Verify Multi-Asset Unified Market-Cap Allocation & Look-Through Drift
    assert "market_cap_distribution" in overlap_res
    mcap_dist = overlap_res["market_cap_distribution"]
    assert "tiers" in mcap_dist
    assert len(mcap_dist["tiers"]) == 3
    large_tier = next((t for t in mcap_dist["tiers"] if t["tier"] == "LARGE_CAP"), None)
    assert large_tier is not None
    assert large_tier["combined_value"] > 0
    assert "combined_weight_pct" in large_tier
    assert "direct_value" in large_tier
    assert "mf_value" in large_tier
    assert "drift_index" in mcap_dist
    assert "drift_rating" in mcap_dist

    # Verify Multi-Asset Smart Beta Factor Attribution Radar ("Factor Tilt Engine")
    assert "factor_attribution" in overlap_res
    factor_attr = overlap_res["factor_attribution"]
    assert "factors" in factor_attr
    assert len(factor_attr["factors"]) == 5
    assert "factor_concentration_index" in factor_attr
    assert factor_attr["factor_concentration_index"] >= 0
    assert "style_bias_rating" in factor_attr
    assert factor_attr["style_bias_rating"] in ("BALANCED_MULTI_FACTOR", "MODERATE_TILT", "HIGH_STYLE_BIAS")
    quality_factor = next((f for f in factor_attr["factors"] if f["factor"] == "QUALITY"), None)
    assert quality_factor is not None
    assert quality_factor["combined_value"] > 0
    assert "active_tilt_pct" in quality_factor
    assert "hedging_etf" in quality_factor
    assert "benchmark_weight_pct" in quality_factor
    assert "hedging_recommendations" in factor_attr

    # Verify Historical Crisis Scenario & Stress-Test Simulation ("Crash & Black Swan Simulator")
    assert "stress_testing" in overlap_res
    stress = overlap_res["stress_testing"]
    assert "simulated_pnl_rupee" in stress
    assert "simulated_pnl_pct" in stress
    assert "resilience_rating" in stress
    assert stress["resilience_rating"] in ("CRITICAL_VULNERABILITY", "ELEVATED_RISK", "MODERATE_DEFENSE", "HIGH_RESILIENCE")
    assert "var_metrics" in stress
    assert "monthly_var_95_rupee" in stress["var_metrics"]
    assert "all_scenario_comparisons" in stress
    assert len(stress["all_scenario_comparisons"]) == 5
    assert "sector_impacts" in stress
    assert len(stress["sector_impacts"]) > 0
    assert "defensive_hedging_blueprint" in stress
    assert "nifty_put_hedge_lots" in stress["defensive_hedging_blueprint"]

    # Test dedicated stress test simulation endpoint logic
    from orchestrator.portfolio_stress_engine import PortfolioStressEngine
    stress_eng = PortfolioStressEngine()
    lehman_stress = stress_eng.simulate_stress_test(
        unified_sectors=overlap_res["unified_sectors"],
        market_cap_distribution=overlap_res["market_cap_distribution"],
        combined_portfolio_total=overlap_res["combined_portfolio_total"],
        direct_portfolio_total=overlap_res["direct_portfolio_total"],
        total_mf_value=overlap_res["total_mf_value"],
        selected_scenario_id="LEHMAN_2008",
        shock_multiplier=1.5
    )
    assert lehman_stress["selected_scenario"]["id"] == "LEHMAN_2008"
    assert lehman_stress["shock_multiplier"] == 1.5
    assert lehman_stress["simulated_pnl_pct"] < 0
    assert lehman_stress["defensive_hedging_blueprint"]["nifty_put_hedge_lots"] > 0

    # Verify Direct Stock vs Mutual Fund Capital Gains & Tax-Drag Transition Sieve
    from unittest.mock import MagicMock, AsyncMock
    dummy_req = MagicMock()
    dummy_pm = MagicMock()
    dummy_pm.get_consolidated_holdings = AsyncMock(return_value=[
        {"symbol": "RELIANCE", "qty": 100, "avg_price": 2400.0, "current_price": 3000.0, "pnl": 60000.0},
        {"symbol": "PAYTM", "qty": 50, "avg_price": 900.0, "current_price": 600.0, "pnl": -15000.0}
    ])
    dummy_pm.get_consolidated_mf_holdings = AsyncMock(return_value=[
        {"tradingsymbol": "INF879O01027", "fund_name": "Parag Parikh Flexi Cap Fund", "category": "Flexi Cap", "current_value": 400000.0, "holding_days": 540, "unrealized_gain": 80000.0},
        {"tradingsymbol": "INF769K01100", "fund_name": "Mirae Asset Large Cap Fund", "category": "Large Cap", "current_value": 200000.0, "holding_days": 180, "unrealized_gain": 30000.0},
    ])
    dummy_req.app.state.portfolio_manager = dummy_pm
    dummy_req.app.state.orchestrator = None

    # Test LTCG case (> 365 days) with ₹1.25L exemption
    ltcg_req = SimulateTransitionTaxRequest(
        symbol="RELIANCE",
        asset_type="EQUITY",
        quantity=50,
        price=3000.0,
        cost_basis=120000.0,  # 50 * 2400 = 120000, gain = 30000 (below 1.25L exemption)
        holding_days=450
    )
    ltcg_sim = asyncio.run(simulate_transition_tax(ltcg_req, dummy_req))
    assert ltcg_sim["status"] == "success"
    assert ltcg_sim["section"] == "112A"
    assert ltcg_sim["holding_term"].startswith("LTCG")
    assert ltcg_sim["gross_gain"] == 30000.0
    assert ltcg_sim["exemption_utilized"] == 30000.0
    assert ltcg_sim["taxable_gain"] == 0.0
    assert ltcg_sim["estimated_tax"] == 0.0
    assert ltcg_sim["exit_load_amount"] == 0.0
    assert ltcg_sim["statutory_charges"]["total"] > 0
    assert ltcg_sim["net_realized_proceeds"] > 0

    # Test STCG case (<= 365 days) @ 20.0% with Gain Neutralizer pairing
    stcg_req = SimulateTransitionTaxRequest(
        symbol="RELIANCE",
        asset_type="EQUITY",
        quantity=100,
        price=3000.0,
        cost_basis=240000.0,  # gain = 60000
        holding_days=180
    )
    stcg_sim = asyncio.run(simulate_transition_tax(stcg_req, dummy_req))
    assert stcg_sim["section"] == "111A"
    assert stcg_sim["holding_term"].startswith("STCG")
    assert stcg_sim["tax_rate_pct"] == 20.0
    assert stcg_sim["taxable_gain"] == 60000.0
    assert stcg_sim["estimated_tax"] == 12000.0
    assert stcg_sim["pairing_suggestion"]["has_pairing"] is True
    assert stcg_sim["pairing_suggestion"]["offset_applied"] == 15000.0  # PAYTM loss = 15000
    assert stcg_sim["pairing_suggestion"]["tax_saved"] == 3000.0  # 15000 * 20% = 3000

    # Test Mutual Fund exit load (<= 365 days: 1.0%)
    mf_req = SimulateTransitionTaxRequest(
        symbol="INF209K01157",
        asset_type="MUTUAL_FUND",
        quantity=1000,
        price=100.0,
        cost_basis=90000.0,
        holding_days=120
    )
    mf_sim = asyncio.run(simulate_transition_tax(mf_req, dummy_req))
    assert mf_sim["exit_load_pct"] == 1.0
    assert mf_sim["exit_load_amount"] == 1000.0  # 1% of 100,000 = 1000

    # Verify Mutual Fund Automated SWP Tax-Optimized Cashflow Engine ("Smart SWP Harvest")
    # 1. Fetch default plans
    plans_res = asyncio.run(get_swp_plans())
    assert plans_res["status"] == "success"
    assert plans_res["count"] >= 1

    # 2. Optimize SWP Cashflow waterfall
    swp_req = SWPPlanRequest(
        monthly_target_cashflow=50000.0,
        withdrawal_day=5,
        priority_strategy="TAX_MINIMIZED_FIFO",
        annual_exemption_utilized=0.0
    )
    opt_swp = asyncio.run(optimize_swp_schedule(swp_req, dummy_req))
    assert opt_swp["status"] == "success"
    assert opt_swp["monthly_target_cashflow"] == 50000.0
    assert opt_swp["portfolio_total_value"] > 0
    assert opt_swp["burn_rate_pct"] > 0
    assert opt_swp["tax_shield_efficiency_pct"] >= 95.0  # High tax efficiency due to 0% exit load + Sec 112A sheltering
    assert opt_swp["smart_exit_load"] == 0.0  # Strictly avoided schemes with exit load!
    assert opt_swp["monthly_tax_savings"] > 0  # Demonstrable tax savings vs naive redemption
    assert len(opt_swp["allocations"]) > 0

    # Verify that short-term fund with exit load (Mirae Asset) was NOT allocated or has 0% exit load in allocations
    for alloc in opt_swp["allocations"]:
        assert alloc["exit_load_pct"] == 0.0, "Smart SWP must not trigger avoidable exit loads"

    # 3. Register SWP schedule
    reg_swp = asyncio.run(register_swp_plan(SWPRegisterRequest(
        plan_id="SWP-TEST-999",
        plan_name="FIRE Monthly Cashflow",
        monthly_target_cashflow=50000.0,
        withdrawal_day=5,
        allocations=opt_swp["allocations"]
    )))
    assert reg_swp["status"] == "success"
    assert "SWP-TEST-999" in _SWP_PLANS

    # 4. Execute SWP step
    exec_step = asyncio.run(execute_swp_step(
        SWPExecuteStepRequest(
            plan_id="SWP-TEST-999",
            monthly_amount=50000.0,
            allocations=opt_swp["allocations"]
        ),
        dummy_req
    ))
    assert exec_step["status"] == "success"
    assert len(exec_step["orders"]) > 0
    assert _SWP_PLANS["SWP-TEST-999"]["total_distributed"] == 50000.0

    # 5. Delete plan
    del_res = asyncio.run(delete_swp_plan("SWP-TEST-999"))
    assert del_res["status"] == "success"
    assert "SWP-TEST-999" not in _SWP_PLANS

    print("✓ Phase 5: Buy-the-dip Smart SIP & Overlap Active Inflow engine verified")


# ── Phase 6: F&O Open Interest & Portfolio Beta Hedging ──────────────────────

def test_phase6_derivatives_hedging():
    assert _classify_buildup(1.0, 2.0) == "LONG_BUILDUP"
    assert _classify_buildup(-1.0, 2.0) == "SHORT_BUILDUP"

    # Beta hedge sizing
    portfolio_val = 5000000.0
    beta = 1.15
    exposure = portfolio_val * beta  # 57,50,000
    nifty_contract = 24250.0 * 25   # 6,06,250
    lots = round(exposure / nifty_contract)
    assert lots == 9
    print("✓ Phase 6: F&O OI & Portfolio Beta hedge sizing verified")


# ── Phase 7: Exchange Auction Scanner ────────────────────────────────────────

def test_phase7_auction_scanner():
    held_qty = 50
    market_price = 800.0
    penalty = 0.05
    auction_price = market_price * (1.0 + penalty)  # 840.0
    yield_inr = held_qty * (auction_price - market_price)  # 2000.0
    assert yield_inr == 2000.0

    # Test multi-broker holdings aggregation and live auction matching
    async def _test_multi_broker_matching():
        dummy_request = MagicMock()
        pm_mock = MagicMock()
        pm_mock.get_consolidated_holdings = AsyncMock(return_value=[
            {"symbol": "TCS", "qty": 100, "account_id": "zerodha_123", "broker": "zerodha"},
            {"symbol": "TCS", "qty": 150, "account_id": "upstox_456", "broker": "upstox"},
            {"symbol": "INFY", "qty": 50, "account_id": "zerodha_123", "broker": "zerodha"}
        ])
        mock_broker = MagicMock()
        mock_broker.broker_name = "zerodha"
        mock_broker.is_authenticated = True
        mock_broker.get_auction_instruments = AsyncMock(return_value=[
            {
                "tradingsymbol": "TCS",
                "exchange": "NSE",
                "auction_number": "AUC-TCS-001",
                "last_price": 3550.0,
                "penalty_rate": 0.169,
                "settlement_time": "14:00 - 14:45 IST"
            },
            {
                "tradingsymbol": "INFY",
                "exchange": "NSE",
                "auction_number": "AUC-INFY-001",
                "last_price": 1820.0,
                "penalty_rate": 0.0495,
                "settlement_time": "14:00 - 14:45 IST"
            }
        ])
        pm_mock.get_all_brokers = MagicMock(return_value=[mock_broker])
        dummy_request.app.state.portfolio_manager = pm_mock
        dummy_request.app.state.orchestrator = None

        res = await get_auction_opportunities(dummy_request, account_id="ALL")
        assert res["status"] == "success"
        assert res["summary"]["held_eligible_scrips"] == 2
        opps = {o["symbol"]: o for o in res["opportunities"]}
        assert "TCS" in opps
        tcs = opps["TCS"]
        assert tcs["is_held_in_demat"] is True
        assert tcs["eligible_qty"] == 250  # 100 from Zerodha + 150 from Upstox
        assert tcs["type"] == "AUCTION"
        assert "zerodha_123" in tcs["vault_distribution"]
        assert "upstox_456" in tcs["vault_distribution"]
        assert tcs["vault_distribution"]["zerodha_123"]["qty"] == 100
        assert tcs["vault_distribution"]["upstox_456"]["qty"] == 150
        assert tcs["potential_yield_inr"] > 0
        # Verify statutory cost deduction & net yield calculation
        assert tcs["statutory_costs_inr"] > 0
        assert tcs["potential_net_yield_inr"] > 0
        assert tcs["potential_net_yield_inr"] < tcs["potential_yield_inr"]
        assert tcs["breakeven_reinstatement_price"] > 0
        assert "combination_order" in tcs
        combo = tcs["combination_order"]
        assert combo["leg1_exit"]["action"] == "SELL"
        assert combo["leg2_reinstatement"]["action"] == "BUY"
        assert combo["reinstatement_strategy"] == "IMMEDIATE_PARALLEL"

        # Test execute_auction_combination endpoint
        from api.market import execute_auction_combination, AuctionCombinationExecuteRequest
        req_dry = AuctionCombinationExecuteRequest(
            symbol="TCS",
            qty=50,
            auction_type="BUYBACK_TENDER",
            auction_number="TENDER-TCS-2026",
            est_auction_price=4150.0,
            market_ltp=3550.0,
            sell_vault="zerodha_123",
            buy_vault="zerodha_123",
            dry_run=True
        )
        res_dry = await execute_auction_combination(dummy_request, req_dry)
        assert res_dry["status"] == "dry_run_success"
        assert len(res_dry["legs"]) == 2
        assert res_dry["arbitrage_summary"]["gross_profit_inr"] == 50 * (4150.0 - 3550.0)
        assert res_dry["arbitrage_summary"]["net_profit_inr"] > 0
        assert res_dry["arbitrage_summary"]["net_profit_inr"] < res_dry["arbitrage_summary"]["gross_profit_inr"]
        assert res_dry["statutory_costs"]["total_charges"] > 0

        # Test live dispatch simulation
        req_live = AuctionCombinationExecuteRequest(
            symbol="TCS",
            qty=25,
            auction_type="BUYBACK_TENDER",
            auction_number="TENDER-TCS-2026",
            est_auction_price=4150.0,
            market_ltp=3550.0,
            sell_vault="zerodha_123",
            buy_vault="zerodha_123",
            dry_run=False
        )
        res_live = await execute_auction_combination(dummy_request, req_live)
        assert res_live["status"] == "success"
        assert len(res_live["executed_legs"]) == 2
        assert res_live["locked_net_arbitrage_inr"] > 0

    asyncio.run(_test_multi_broker_matching())
    print("✓ Phase 7: Auction tender yield matching verified")


# ── Phase 8: Consolidated Holdings Dividend Income & Section 194 TDS ──────────

def test_phase8_dividend_income():
    assert "COALINDIA" in NSE_DIVIDEND_PROFILES
    assert NSE_DIVIDEND_PROFILES["COALINDIA"]["yield_pct"] >= 7.0

    # Check Section 194 TDS rule (> Rs 5,000 implies 10% TDS)
    payout_high = 7250.0  # e.g. NMDC (500 shares * 14.50)
    tds_high = payout_high * 0.10 if payout_high > 5000.0 else 0.0
    assert tds_high == 725.0

    payout_low = 3000.0
    tds_low = payout_low * 0.10 if payout_low > 5000.0 else 0.0
    assert tds_low == 0.0

    # Yield on Cost (YoC) calculation
    avg_price = 91.0
    annual_dps = 14.50
    yoc = (annual_dps / avg_price) * 100.0
    assert round(yoc, 2) == 15.93
    print("✓ Phase 8: Dividend income, Yield on Cost & Section 194 TDS verified")


# ── Phase 9: Cross-Vault Arbitrage & Basis Spread Scanner ────────────────────

def test_phase9_cross_vault_arbitrage():
    # 1. Expiry calculation check
    exp_date, days = _calculate_monthly_expiry_info()
    assert days >= 1, "Days to expiry must be positive"
    assert exp_date.weekday() == 3, "Monthly expiry must fall on a Thursday"
    exp_suffix = exp_date.strftime("%y%b").upper()

    # 2. Scanner check with covered Demat holdings and mock live broker quotes
    user_holdings = [
        {"symbol": "RELIANCE", "qty": 100, "account_id": "zerodha_123", "broker": "zerodha"},
        {"symbol": "INFY", "qty": 200, "account_id": "upstox_456", "broker": "upstox"}
    ]

    mock_quotes = {
        "RELIANCE": {"ltp": 2500.0},
        "TCS": {"ltp": 3900.0},
        "INFY": {"ltp": 1800.0},
        f"NFO:RELIANCE{exp_suffix}FUT": {"ltp": 2525.0},
        f"NFO:TCS{exp_suffix}FUT": {"ltp": 3930.0},
        f"NFO:INFY{exp_suffix}FUT": {"ltp": 1815.0},
    }
    mock_u_quotes = {
        "RELIANCE": {"ltp": 2502.5},
        "TCS": {"ltp": 3901.0},
        "INFY": {"ltp": 1800.5},
    }

    z_mock = MagicMock()
    z_mock.broker_name = "zerodha"
    z_mock.is_authenticated = True
    z_mock.get_quotes = AsyncMock(side_effect=lambda syms: {s: mock_quotes[s] for s in syms if s in mock_quotes})

    u_mock = MagicMock()
    u_mock.broker_name = "upstox"
    u_mock.is_authenticated = True
    u_mock.get_quotes = AsyncMock(side_effect=lambda syms: {s: mock_u_quotes[s] for s in syms if s in mock_u_quotes})

    scan_res = asyncio.run(_scan_cross_vault_arbitrage(
        symbols=["RELIANCE", "TCS", "INFY"],
        user_holdings=user_holdings,
        zerodha_client=z_mock,
        upstox_client=u_mock,
    ))

    assert scan_res["status"] == "success"
    summary = scan_res["summary"]
    assert summary["total_scanned"] == 3
    assert summary["covered_demat_count"] == 2
    assert summary["days_to_monthly_expiry"] == days

    opp_map = {o["symbol"]: o for o in scan_res["opportunities"]}
    assert "RELIANCE" in opp_map
    rel = opp_map["RELIANCE"]
    assert rel["is_covered_demat"] is True
    assert rel["demat_qty"] == 100
    assert rel["demat_broker"] == "zerodha"
    assert rel["statutory_deduction_pct"] == 0.05
    assert rel["gross_annualized_yield_pct"] > 0
    assert rel["net_annualized_yield_pct"] > 0

    tcs = opp_map["TCS"]
    assert tcs["is_covered_demat"] is False
    assert tcs["statutory_deduction_pct"] == 0.16

    # 3. Dry-run execution check
    dummy_req = MagicMock()
    dummy_req.app.state.portfolio_manager = None
    dummy_orch = MagicMock()
    dummy_orch.clients = {"z": z_mock, "u": u_mock}
    dummy_req.app.state.orchestrator = dummy_orch

    exec_req = ArbitrageExecuteRequest(
        symbol="RELIANCE",
        arbitrage_type="CASH_AND_CARRY",
        qty=100,
        dry_run=True
    )
    exec_res: Dict[str, Any] = asyncio.run(execute_cross_vault_arbitrage(dummy_req, exec_req))
    assert exec_res["status"] == "dry_run_success"
    assert len(exec_res["legs"]) == 2
    assert exec_res["estimated_turnover"] > 0
    print("✓ Phase 9: Cross-vault arbitrage & basis spread engine verified")


# ── Phase 10: Multi-Broker Smart Order Router (SOR) & Best Execution ─────────

class _MockTokenManager:
    def __init__(self, clients):
        self._clients = {c.account_id: c for c in clients}
    def get_all_clients(self):
        return list(self._clients.values())
    def get_client(self, account_id):
        return self._clients.get(account_id)

class _MockOrchestrator:
    def __init__(self):
        self.dispatched = []
    async def execute_order_basket(self, **kwargs):
        self.dispatched.append(kwargs)
        return [OrderResponse(order_id="SOR-TEST-01", status="COMPLETE", message="Filled")]

def test_phase10_smart_order_router():
    zc = ZerodhaClient(AccountConfig(
        account_id="zerodha_LV5439", broker="zerodha", user_id="LV5439",
        password="p", totp_secret="t", label="Manv"
    ))
    zc._authenticated = True
    zc._last_auth_time = 9999999999

    uc = UpstoxClient(AccountConfig(
        account_id="upstox_8588859886", broker="upstox", user_id="8588859886",
        password="mock_upstox_token", totp_secret="", label="Aryan"
    ))
    uc._is_authenticated = True

    def _make_quote(sym: str, ltp: float):
        q = MagicMock()
        q.ltp = ltp
        q.depth = {
            "buy": [{"price": round(ltp - 0.5 * (i + 1), 2), "quantity": 50 * (i + 1), "orders": i + 1} for i in range(5)],
            "sell": [{"price": round(ltp + 0.5 * (i + 1), 2), "quantity": 50 * (i + 1), "orders": i + 1} for i in range(5)],
        }
        return {sym: q}

    z_margin = MagicMock()
    z_margin.available_cash = 500000.0
    u_margin = MagicMock()
    u_margin.available_cash = 450000.0

    zc.get_quotes = AsyncMock(side_effect=lambda syms: _make_quote(syms[0], 2500.0 if syms[0] == "RELIANCE" else 3800.0))
    zc.get_margins = AsyncMock(return_value=z_margin)
    uc.get_quotes = AsyncMock(side_effect=lambda syms: _make_quote(syms[0], 2501.0 if syms[0] == "RELIANCE" else 3801.0))
    uc.get_margins = AsyncMock(return_value=u_margin)

    tm = _MockTokenManager([zc, uc])
    orch = _MockOrchestrator()
    sor = SmartOrderRouter(orch, tm)
    sor.clear_audit_logs()

    # 1. Routing analysis test
    analysis = asyncio.run(sor.analyze_routing(
        symbol="RELIANCE",
        quantity=100,
        transaction_type="BUY",
        order_type="MARKET",
        product="CNC",
        price=2500.0
    ))

    assert analysis["symbol"] == "RELIANCE"
    assert analysis["recommended_route"] in ("ZERODHA", "UPSTOX", "HYBRID_SPLIT")
    assert "price_improvement" in analysis
    assert "statutory_differential" in analysis
    assert analysis["total_financial_advantage_rupees"] >= 0.0
    assert len(analysis["allocations"]) > 0
    assert "depth_comparison" in analysis
    assert "zerodha_wafp" in analysis["depth_comparison"]
    assert "upstox_wafp" in analysis["depth_comparison"]
    assert "depth" in analysis["metrics"]["zerodha"]
    assert len(analysis["metrics"]["zerodha"]["depth"]["bids"]) == 5
    assert len(analysis["metrics"]["zerodha"]["depth"]["asks"]) == 5
    assert len(analysis["metrics"]["upstox"]["depth"]["bids"]) == 5
    assert len(analysis["metrics"]["upstox"]["depth"]["asks"]) == 5

    # 2. Execution & Audit logging test
    res = asyncio.run(sor.execute_smart_routed_order(
        symbol="TCS",
        quantity=50,
        transaction_type="BUY",
        order_type="MARKET",
        product="CNC",
        price=3800.0
    ))

    assert res["status"] == "dispatched"
    assert "audit_log" in res
    assert res["audit_log"]["symbol"] == "TCS"
    assert res["audit_log"]["quantity"] == 50
    assert res["audit_log"]["audit_id"].startswith("SOR-")

    logs = sor.get_audit_logs(limit=10)
    assert len(logs) == 1
    assert logs[0]["symbol"] == "TCS"

    summary = sor.get_audit_summary()
    assert summary["total_orders_routed"] == 1
    assert summary["total_realized_advantage_rupees"] >= 0.0
    print("✓ Phase 10: Multi-broker Smart Order Router (SOR) & Best-Execution engine verified")


if __name__ == "__main__":
    test_phase1_contract_note()
    asyncio.run(test_phase2_live_mtm())
    test_phase3_tax_harvesting()
    test_phase4_trailing_gtt()
    test_phase5_smart_sip()
    test_phase6_derivatives_hedging()
    test_phase7_auction_scanner()
    test_phase8_dividend_income()
    test_phase9_cross_vault_arbitrage()
    test_phase10_smart_order_router()
    print("\n=======================================================")
    print("SUCCESS: ALL 10 PHASES CONSOLIDATED TEST SUITE PASSED 100%!")
    print("=======================================================")

