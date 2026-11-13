"""Assert-based test check for profile persistence and zero-cost margin/contract note engines."""
import sys
import os
import asyncio

# Add backend directory to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from api.profile import save_profile, load_profile, _get_strategy_name
from api.market import _compute_local_order_margins, _compute_local_contract_note, _get_fallback_price, QUOTE_CACHE


def test_profile_strategy_name():
    strat = _get_strategy_name("WEALTH_CREATION", "AGGRESSIVE", "10+ YEARS")
    assert strat == "Aggressive Wealth Compounding", f"Unexpected strategy: {strat}"

    strat_def = _get_strategy_name("RETIREMENT", "CONSERVATIVE", "5-10 YEARS")
    assert "Defensive" in strat_def or "Conservative" in strat_def


def test_profile_save_and_load():
    test_data = {
        "goal": "RETIREMENT",
        "horizon": "10+ YEARS",
        "risk_reaction": "BUY_MORE",
        "sector_preference": "DIVERSIFIED",
        "sip_budget": "1L+",
        "risk_tolerance": "AGGRESSIVE"
    }
    saved = save_profile(test_data, "test_account_vault")
    assert saved["goal"] == "RETIREMENT"
    assert saved["account_id"] == "test_account_vault"

    loaded = load_profile("test_account_vault")
    assert loaded["goal"] == "RETIREMENT"
    assert loaded["risk_tolerance"] == "AGGRESSIVE"


def test_zero_cost_margin_engine():
    QUOTE_CACHE["NIFTY 50"] = {"ltp": 24250.0}
    price = _get_fallback_price("NIFTY 50")
    assert price > 0, "Fallback price should be positive"

    orders = [{
        "tradingsymbol": "NIFTY 50",
        "product": "MIS",
        "quantity": 50,
        "price": 0.0,
        "transaction_type": "BUY"
    }]
    margins = _compute_local_order_margins(orders)
    assert len(margins) == 1
    assert margins[0]["total"] > 0
    assert margins[0]["leverage"] == 5.0
    assert "charges" in margins[0]
    assert margins[0]["charges"]["gst"] > 0


def test_zero_cost_contract_note():
    orders = [{
        "tradingsymbol": "RELIANCE",
        "product": "CNC",
        "quantity": 10,
        "price": 2500.0,
        "transaction_type": "BUY"
    }]
    notes = _compute_local_contract_note(orders)
    assert len(notes) == 1
    note = notes[0]
    assert note["turnover"] == 25000.0
    assert note["charges"]["brokerage"] == 0.0  # CNC delivery is zero brokerage
    assert note["charges"]["stt"] == 25.0
    assert note["charges"]["total"] > 0
    assert note["breakeven_points"] > 0


def test_risk_and_broker_security_invariants():
    import asyncio
    from orchestrator.risk_manager import RiskManager
    from auth.token_manager import TokenManager
    from brokers.upstox import UpstoxClient
    from brokers.zerodha import ZerodhaClient
    from brokers.base import Holding, Position
    from config import AccountConfig

    rm = RiskManager(max_daily_loss_pct=5.0, max_stock_pct=20.0, large_order_threshold=500000.0)
    # 1. Empty holdings deep risk profile should not fail or NaN
    empty_profile = rm.get_deep_risk_profile([], [], [], [], {})
    assert "score" in empty_profile and empty_profile["score"] >= 0

    # 2. Large order warning & drawdown auto-trip circuit breaker
    res_ok = rm.verify_order("RELIANCE", 10, 2500.0, total_family_value=1000000.0)
    assert res_ok["approved"] is True and res_ok["requires_totp"] is False

    status_trip = rm.get_risk_status(total_family_value=1000000.0, current_daily_pnl=-60000.0)
    assert status_trip["circuit_breaker_active"] is True
    res_blocked = rm.verify_order("RELIANCE", 1, 2500.0, total_family_value=1000000.0)
    assert res_blocked["approved"] is False

    rm.reset_circuit_breaker()
    assert rm.circuit_breaker_triggered is False

    # 3. Upstox unauthenticated guard + dataclass construction
    up_cfg = AccountConfig(
        account_id="upstox_acc1", user_id="U123", password="", totp_secret="", broker="upstox", label="Upstox 1"
    )
    up_client = UpstoxClient(up_cfg)
    assert up_client.is_authenticated is False
    h = Holding(symbol="INFY", qty=5, avg_price=1500.0, current_price=1600.0, pnl=500.0, pnl_pct=6.67, broker="upstox", account_id="upstox_acc1")
    p = Position(symbol="INFY", qty=5, avg_price=1500.0, current_price=1600.0, pnl=500.0, product="CNC", broker="upstox", account_id="upstox_acc1")
    assert h.symbol == "INFY" and p.product == "CNC"

    # 4. Zerodha order preservation (SL + NRML -> status OPEN)
    class MockKite:
        def __init__(self):
            self.last_kwargs = None
        def place_order(self, **kwargs):
            self.last_kwargs = kwargs
            return "Z999001"

    z_cfg = AccountConfig(
        account_id="zerodha_AB1234", user_id="AB1234", password="pw", totp_secret="BASE32SECRET3232", broker="zerodha", label="Z1"
    )
    z_client = ZerodhaClient(z_cfg)
    z_client._authenticated = True
    mock_kite = MockKite()
    z_client.kite = mock_kite
    z_resp = asyncio.run(z_client.place_order("RELIANCE", 2, "BUY", "SL", "NRML", price=2500.0, trigger_price=2490.0))
    assert z_resp.status == "OPEN"
    assert mock_kite.last_kwargs["order_type"] == "SL"
    assert mock_kite.last_kwargs["product"] == "NRML"

    # 5. TokenManager exact matching rejects partial suffix collisions
    tm = TokenManager.__new__(TokenManager)
    tm.clients = {"zerodha_AB1234": z_client}
    tm.configs = {"zerodha_AB1234": z_cfg}
    assert tm.get_client("zerodha_AB1234") is z_client
    assert tm.get_client("AB1234") is z_client
    assert tm.get_client("1234") is None


def test_margin_alerts_and_deficit_guard():
    from unittest.mock import MagicMock
    from api.portfolio import get_margins, get_margin_alerts
    from brokers.base import MarginInfo

    class MockBrokerZ:
        broker_name = "zerodha"
        account_id = "zerodha_AB1234"
        is_authenticated = True
        async def get_margins(self):
            # 85% utilization -> HIGH_UTILIZATION / WARNING
            return MarginInfo(available_cash=15000.0, used_margin=85000.0, total_collateral=0.0, broker="zerodha", account_id="zerodha_AB1234")

    class MockBrokerU:
        broker_name = "upstox"
        account_id = "upstox_998877"
        is_authenticated = True
        async def get_margins(self):
            # Negative cash shortfall -> DEFICIT / CRITICAL
            return MarginInfo(available_cash=-5000.0, used_margin=20000.0, total_collateral=0.0, broker="upstox", account_id="upstox_998877")

    class MockPM:
        def get_all_brokers(self):
            return [MockBrokerZ(), MockBrokerU()]

    dummy_req = MagicMock()
    dummy_req.app.state.orchestrator = None
    dummy_req.app.state.portfolio_manager = MockPM()

    # 1. Test get_margins
    res = asyncio.run(get_margins(dummy_req))
    assert len(res["margins"]) == 2
    summary = res["summary"]
    assert summary["at_risk_vaults_count"] == 2
    assert summary["overall_status"] == "CRITICAL"
    assert summary["total_deficit"] == 5000.0
    assert summary["sebi_peak_penalty_active"] is True

    m_map = {m["account_id"]: m for m in res["margins"]}
    assert m_map["zerodha_AB1234"]["status"] == "HIGH_UTILIZATION"
    assert m_map["zerodha_AB1234"]["utilization_pct"] == 85.0
    assert m_map["upstox_998877"]["status"] == "DEFICIT"
    assert m_map["upstox_998877"]["sebi_penalty_risk"] is True

    # 2. Test get_margin_alerts
    alerts_res = asyncio.run(get_margin_alerts(dummy_req))
    assert alerts_res["status"] == "success"
    alerts = alerts_res["active_alerts"]
    assert len(alerts) == 2
    crit_alerts = [a for a in alerts if a["severity"] == "CRITICAL"]
    warn_alerts = [a for a in alerts if a["severity"] == "WARNING"]
    assert len(crit_alerts) == 1
    assert "Margin Call Deficit" in crit_alerts[0]["title"]
    assert len(warn_alerts) == 1
    assert "High Margin Utilization" in warn_alerts[0]["title"]


if __name__ == "__main__":
    test_profile_strategy_name()
    test_profile_save_and_load()
    test_zero_cost_margin_engine()
    test_zero_cost_contract_note()
    test_risk_and_broker_security_invariants()
    test_margin_alerts_and_deficit_guard()
    print("ALL TESTS PASSED SUCCESSFULLY!")
