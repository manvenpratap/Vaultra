"""
backend/tests/test_risk_sentinel.py

Unit tests for VaultraExposureCoach, Multi-Account Circuit Breaker, and Position Sizing.
"""
import asyncio
import contextlib
import os
import tempfile
from typing import Any, cast

import state_db
from orchestrator.exposure_coach import VaultraExposureCoach
from orchestrator.risk_manager import RiskManager
from orchestrator.nifty_regime import MarketRegimeState
from orchestrator.fii_dii_flow import InstitutionalSentimentSnapshot


@contextlib.contextmanager
def _isolated_state_db():
    """Run RiskManager tests against a fresh temporary SQLite DB without mutating live state."""
    orig_path = state_db.STATE_DB_PATH
    orig_init = state_db._INITIALIZED
    with tempfile.TemporaryDirectory() as tmpdir:
        state_db.STATE_DB_PATH = os.path.join(tmpdir, "risk_sentinel_test.db")
        state_db._INITIALIZED = False
        try:
            yield
        finally:
            state_db.STATE_DB_PATH = orig_path
            state_db._INITIALIZED = orig_init

class MockRegimeEngine:
    def __init__(self, state="CONFIRMED_UPTREND", dds=1):
        self.state = state
        self.dds = dds

    async def evaluate_regime(self, symbol="^NSEI"):
        return MarketRegimeState(
            symbol=symbol,
            as_of_date="2026-10-30",
            current_price=25000.0,
            change_pct=0.5,
            sma21=24900.0,
            sma50=24500.0,
            sma200=23800.0,
            d5_count=0,
            d15_count=1,
            d25_count=self.dds,
            total_active_dds=self.dds,
            regime_state=self.state,
            ftd_status={"ftd_confirmed": False, "rally_day_count": 0},
            exposure_ceiling_pct=100 if self.state == "CONFIRMED_UPTREND" else 40,
            posture_label="Test",
            active_distribution_days=[],
            all_distribution_records=[]
        )

class MockFiiDiiEngine:
    def __init__(self, fii_long_pct=60.0):
        self.fii_long_pct = fii_long_pct

    def get_latest_sentiment(self):
        return InstitutionalSentimentSnapshot(
            as_of_date="2026-10-30",
            fii_cash_net_today_cr=1200.0,
            dii_cash_net_today_cr=2500.0,
            fii_cash_5d_net_cr=5000.0,
            dii_cash_5d_net_cr=8000.0,
            fii_long_ratio_pct=self.fii_long_pct,
            fii_long_ratio_change_pct=1.5,
            sentiment_category="BULLISH",
            composite_score=25.0,
            smart_money_bias="ACCUMULATION",
            summary_text="FIIs bullish",
            recent_history=[]
        )

def test_exposure_coach_postures():
    # 1. Full Offense: Confirmed uptrend, low DDs, strong FII long
    coach1 = VaultraExposureCoach(
        regime_engine=cast(Any, MockRegimeEngine(state="CONFIRMED_UPTREND", dds=1)),
        fii_dii_engine=cast(Any, MockFiiDiiEngine(fii_long_pct=62.0))
    )
    p1 = asyncio.run(coach1.evaluate_posture("^NSEI"))
    assert p1.global_risk_posture == "FULL_OFFENSE"
    assert p1.recommended_equity_exposure_pct == 100
    assert p1.recommended_cash_cushion_pct == 0
    assert p1.pyramiding_allowed is True
    assert p1.max_open_positions == 12

    # 2. Moderate: Uptrend Under Pressure (4 DDs)
    coach2 = VaultraExposureCoach(
        regime_engine=cast(Any, MockRegimeEngine(state="UPTREND_UNDER_PRESSURE", dds=4)),
        fii_dii_engine=cast(Any, MockFiiDiiEngine(fii_long_pct=48.0))
    )
    p2 = asyncio.run(coach2.evaluate_posture("^NSEI"))
    assert p2.global_risk_posture == "MODERATE"
    assert p2.recommended_equity_exposure_pct <= 75
    assert p2.recommended_cash_cushion_pct >= 25
    assert p2.pyramiding_allowed is False

    # 3. Defensive: Market in Correction
    coach3 = VaultraExposureCoach(
        regime_engine=cast(Any, MockRegimeEngine(state="MARKET_IN_CORRECTION", dds=5)),
        fii_dii_engine=cast(Any, MockFiiDiiEngine(fii_long_pct=35.0))
    )
    p3 = asyncio.run(coach3.evaluate_posture("^NSEI"))
    assert p3.global_risk_posture == "DEFENSIVE"
    assert p3.recommended_cash_cushion_pct >= 80
    assert p3.max_open_positions <= 2

def test_account_circuit_breakers():
    with _isolated_state_db():
        rm = RiskManager(max_daily_loss_pct=2.0)

        # 1. Normal safe state
        c1 = rm.get_account_circuit("vault_huf")
        assert c1["status"] == "ARMED_SAFE"
        assert c1["is_halted"] is False

        # 2. Drawdown of -2.5% triggers circuit breaker and halts account
        c2 = rm.update_account_daily_pnl("vault_huf", -2.5)
        assert c2["status"] == "CIRCUIT_BREAKER_TRIGGERED"
        assert c2["is_halted"] is True

        # 3. Verify order for vaulted account is rejected
        check = rm.verify_order("TCS", 10, 3500.0, total_family_value=5_000_000.0, account_id="vault_huf")
        assert check["approved"] is False
        assert "halted" in check["reason"].lower()

        # 4. Other vaults remain operational
        check_other = rm.verify_order("TCS", 10, 3500.0, total_family_value=5_000_000.0, account_id="vault_personal")
        assert check_other["approved"] is True

def test_discipline_losing_streak_lockout():
    with _isolated_state_db():
        rm = RiskManager()
        acc = "vault_personal"

        # Loss 1: consecutive losses = 1, still safe
        rm.record_trade_outcome(acc, -5000.0)
        c1 = rm.get_account_circuit(acc)
        assert c1["consecutive_losses"] == 1
        assert c1["status"] == "ARMED_SAFE"
        assert c1["is_halted"] is False

        # Loss 2: consecutive losses = 2, triggers discipline cooldown
        rm.record_trade_outcome(acc, -3000.0)
        c2 = rm.get_account_circuit(acc)
        assert c2["consecutive_losses"] == 2
        assert c2["status"] == "COOLDOWN_ACTIVE"
        assert c2["is_halted"] is True
        assert c2["cooldown_until"] is not None

        # Next order is rejected during cooldown
        check = rm.verify_order("INFY", 20, 1500.0, total_family_value=1_000_000.0, account_id=acc)
        assert check["approved"] is False

        # Winning trade resets consecutive losses
        rm.record_trade_outcome(acc, +12000.0)
        c3 = rm.get_account_circuit(acc)
        assert c3["consecutive_losses"] == 0
        assert c3["status"] == "ARMED_SAFE"
        assert c3["is_halted"] is False

def test_position_sizing_calculator():
    with _isolated_state_db():
        rm = RiskManager(max_daily_loss_pct=2.0, max_stock_pct=15.0)

        # Capital = 1,000,000, Risk = 1.0% (10,000 max risk)
        # Entry = 1000, Stop = 950 (risk per share = 50)
        # Expected shares = 10,000 / 50 = 200 shares
        # Value = 200 * 1000 = 200,000 (20% of capital)
        # But Max Stock Cap is 15% (150,000 max value -> 150 shares max)
        # Thus shares must be clamped to 150!
        res = rm.calculate_position_size(
            symbol="RELIANCE",
            entry_price=1000.0,
            stop_loss=950.0,
            account_id="vault_personal",
            account_capital=1_000_000.0,
            risk_pct=1.0
        )

        assert res["shares"] == 150, f"Expected 150 shares capped by 15% allocation limit, got {res['shares']}"
        assert res["position_value"] == 150_000.0
        assert res["position_pct_account"] == 15.0
        assert res["is_valid"] is True

        # Test when account is halted: should be marked invalid
        rm.update_account_daily_pnl("vault_spouse", -2.2)
        res_halted = rm.calculate_position_size(
            symbol="TATASTEEL",
            entry_price=150.0,
            stop_loss=140.0,
            account_id="vault_spouse",
            account_capital=500_000.0,
            risk_pct=1.0
        )
        assert res_halted["is_valid"] is False
        assert any("halted" in w.lower() for w in res_halted["warnings"])

if __name__ == "__main__":
    print("Running test_exposure_coach_postures...")
    test_exposure_coach_postures()
    print("Running test_account_circuit_breakers...")
    test_account_circuit_breakers()
    print("Running test_discipline_losing_streak_lockout...")
    test_discipline_losing_streak_lockout()
    print("Running test_position_sizing_calculator...")
    test_position_sizing_calculator()
    print("ALL RISK SENTINEL TESTS PASSED!")
