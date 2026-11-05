"""Assert-based test check for profile persistence and zero-cost margin/contract note engines."""
import sys
import os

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


if __name__ == "__main__":
    test_profile_strategy_name()
    test_profile_save_and_load()
    test_zero_cost_margin_engine()
    test_zero_cost_contract_note()
    print("ALL TESTS PASSED SUCCESSFULLY!")
