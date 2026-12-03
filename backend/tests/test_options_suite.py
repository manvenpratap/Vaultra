"""
backend/tests/test_options_suite.py - Unit and integration tests for Institutional Options & Derivatives Suite.
Zero external test framework required; runs directly with standard python.
"""
import sys
import os
import asyncio

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from api.derivatives import (
    get_oi_analysis,
    get_option_clock,
    get_option_apex,
    get_futures_carry_screener,
    _classify_buildup
)


def test_buildup_classification():
    assert _classify_buildup(1.5, 3.0) == "LONG_BUILDUP"
    assert _classify_buildup(-1.5, 3.0) == "SHORT_BUILDUP"
    assert _classify_buildup(1.5, -3.0) == "SHORT_COVERING"
    assert _classify_buildup(-1.5, -3.0) == "LONG_UNWINDING"
    print("PASS: test_buildup_classification")


def test_oi_analysis():
    res = asyncio.run(get_oi_analysis(underlying="NIFTY", expiry=None))
    assert res["status"] == "success"
    assert res["underlying"] == "NIFTY"
    assert res["spot_price"] > 0
    assert res["max_pain_strike"] > 0
    assert res["pcr"] > 0
    assert len(res["chain"]) > 0
    # Verify Max Pain calculation consistency
    assert res["max_pain_strike"] in [c["strike"] for c in res["chain"]]
    print("PASS: test_oi_analysis")


def test_option_clock():
    res = asyncio.run(get_option_clock(underlying="NIFTY", target_date="2026-11-08"))
    assert res["status"] == "success"
    assert res["underlying"] == "NIFTY"
    assert len(res["windows"]) == 5
    for w in res["windows"]:
        assert "window_id" in w
        assert "call_delta_oi" in w
        assert "put_delta_oi" in w
        assert "sentiment" in w
        assert "turnover_cr" in w

    # Verify equity ticker resolution
    res_stock = asyncio.run(get_option_clock(underlying="RELIANCE"))
    assert res_stock["status"] == "success"
    assert len(res_stock["windows"]) == 5
    print("PASS: test_option_clock")


def test_option_apex():
    from types import SimpleNamespace
    from typing import cast
    from fastapi import Request
    req = cast(Request, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace())))
    res = asyncio.run(get_option_apex(request=req, underlying="NIFTY", strike=24250.0))
    assert res["underlying"] == "NIFTY"
    assert res["status"] in ("success", "unavailable")
    if res["status"] == "success":
        assert res["analyzed_strike"] == 24250.0
        assert len(res["bars"]) > 0
        first_bar = res["bars"][0]
        assert "ce" in first_bar and "pe" in first_bar
    print("PASS: test_option_apex")


def test_futures_carry():
    from types import SimpleNamespace
    from typing import Any, cast
    from fastapi import Request
    req = cast(Request, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace())))
    res: Any = asyncio.run(get_futures_carry_screener(req))
    assert res["status"] in ("success", "unavailable")
    assert res["days_to_expiry"] > 0
    if res["status"] == "success":
        assert res["total_contracts"] > 0
        contracts = res["contracts"]
        assert any(c["symbol"] == "NIFTY" for c in contracts)

    # Verify orchestrator list client lookup + historical fallback when get_quotes() returns empty (enctoken mode)
    import datetime
    from unittest.mock import AsyncMock, patch
    exp_date = datetime.date.today() + datetime.timedelta(days=20)
    mock_insts = [
        SimpleNamespace(name="NIFTY", instrument_type="FUT", expiry=exp_date, tradingsymbol="NIFTY26FUT", instrument_token=111, lot_size=65),
        SimpleNamespace(name="NIFTY", instrument_type="CE", expiry=exp_date, strike=25000.0, tradingsymbol="NIFTY2625000CE", instrument_token=222, lot_size=65),
        SimpleNamespace(name="NIFTY", instrument_type="PE", expiry=exp_date, strike=25000.0, tradingsymbol="NIFTY2625000PE", instrument_token=333, lot_size=65),
    ]
    bar_t1 = SimpleNamespace(date=datetime.datetime(2026, 12, 2, 15, 0), open=100.0, close=110.0, oi=1000)
    bar_t2 = SimpleNamespace(date=datetime.datetime(2026, 12, 2, 15, 15), open=110.0, close=120.0, oi=1500)
    fut_bar = SimpleNamespace(date=datetime.datetime(2026, 12, 2, 15, 15), open=25100.0, close=25150.0, oi=50000)

    async def _fake_hist(tok, *_args, **_kwargs):
        if int(tok) == 111:
            return [fut_bar]
        return [bar_t1, bar_t2]

    mock_zc = SimpleNamespace(
        account_id="zerodha_TEST",
        is_authenticated=True,
        get_instruments=AsyncMock(return_value=mock_insts),
        get_quotes=AsyncMock(return_value={}),
        get_historical_data=AsyncMock(side_effect=_fake_hist),
    )
    orch_req = cast(Request, SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(orchestrator=SimpleNamespace(clients=[mock_zc])))))

    with patch("api.derivatives._get_live_spot", new=AsyncMock(return_value=25000.0)), \
         patch("api.derivatives._NFO_INSTRUMENTS_CACHE", (datetime.datetime.now().timestamp(), mock_insts)), \
         patch("api.derivatives._CARRY_CACHE", (0.0, {})):
        apex_res = asyncio.run(get_option_apex(request=orch_req, underlying="NIFTY", strike=25000.0))
        assert apex_res["status"] == "success", apex_res
        assert len(apex_res["bars"]) == 2
        assert apex_res["bars"][-1]["ce"]["buildup"] == "LONG_BUILDUP"

        carry_res: Any = asyncio.run(get_futures_carry_screener(orch_req))
        assert carry_res["status"] == "success", carry_res
        nifty_row = next(c for c in carry_res["contracts"] if c["symbol"] == "NIFTY")
        assert nifty_row["futures_price"] == 25150.0
        assert nifty_row["days_to_expiry"] == 20
        assert nifty_row["lot_size"] == 65
    print("PASS: test_futures_carry")


def main():
    print("Running Institutional Options Suite Tests...")
    test_buildup_classification()
    test_oi_analysis()
    test_option_clock()
    test_option_apex()
    test_futures_carry()
    print("All Institutional Options Suite tests passed successfully.")


if __name__ == "__main__":
    main()
