"""
backend/tests/test_upstox_orders.py

Self-contained unit tests for Upstox API v2 instrument token mapping, order placement,
and order cancellation logic in UpstoxClient.
"""
import os
import sys
os.environ.setdefault("DEV_MODE", "True")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import asyncio
from config import AccountConfig
from brokers.upstox import UpstoxClient


def test_upstox_instrument_token_resolution():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    # 1. Existing SQLite mapped symbols
    assert client.resolve_instrument_token("RELIANCE") == "NSE_EQ|INE002A01018"
    assert client.resolve_instrument_token("INFY") == "NSE_EQ|INE009A01021"
    assert client.resolve_instrument_token("TCS") == "NSE_EQ|INE467B01029"
    assert client.resolve_instrument_token("HDFCBANK") == "NSE_EQ|INE040A01034"

    # 2. Already formatted instrument_key pass-through
    assert client.resolve_instrument_token("NSE_EQ|INE002A01018") == "NSE_EQ|INE002A01018"
    assert client.resolve_instrument_token("NSE_FO|62864") == "NSE_FO|62864"

    # 3. Fallback convention for unknown symbols
    assert client.resolve_instrument_token("UNKNOWNSYMBOL") == "NSE_EQ|UNKNOWNSYMBOL"


def test_upstox_order_placement_flow():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)
    asyncio.run(client.authenticate())

    # Place Market Order
    resp_market = asyncio.run(client.place_order(
        symbol="RELIANCE",
        qty=10,
        tx_type="BUY",
        order_type="MARKET",
        product="CNC"
    ))
    assert resp_market.status == "COMPLETE"
    assert resp_market.order_id.startswith("UPSTOX-MOCK-")
    assert "Simulated Upstox order executed" in resp_market.message

    # Place Limit Order
    resp_limit = asyncio.run(client.place_order(
        symbol="INFY",
        qty=25,
        tx_type="SELL",
        order_type="LIMIT",
        product="MIS",
        price=1850.50
    ))
    assert resp_limit.status == "OPEN"
    assert resp_limit.order_id.startswith("UPSTOX-MOCK-")

    # Cancel Order
    cancelled = asyncio.run(client.cancel_order(resp_limit.order_id))
    assert cancelled is True

    # Place AMO Order via variety="amo"
    resp_amo_var = asyncio.run(client.place_order(
        symbol="TCS",
        qty=15,
        tx_type="BUY",
        order_type="MARKET",
        product="CNC",
        variety="amo"
    ))
    assert resp_amo_var.status == "OPEN"
    assert "AMO" in resp_amo_var.order_id
    assert "AMO" in resp_amo_var.message

    # Place AMO Order via is_amo=True
    resp_amo_bool = asyncio.run(client.place_order(
        symbol="HDFCBANK",
        qty=20,
        tx_type="BUY",
        order_type="LIMIT",
        product="CNC",
        price=1600.0,
        is_amo=True
    ))
    assert resp_amo_bool.status == "OPEN"
    assert "AMO" in resp_amo_bool.order_id
    assert "AMO" in resp_amo_bool.message


def test_upstox_read_only_token_detection():
    import json
    import base64
    from brokers.upstox import inspect_token_payload

    # Create synthetic read-only token (isExtended: True)
    header = base64.urlsafe_b64encode(json.dumps({"typ": "JWT", "alg": "HS256"}).encode()).decode().rstrip("=")
    payload_read_only = base64.urlsafe_b64encode(json.dumps({"sub": "12345", "isExtended": True}).encode()).decode().rstrip("=")
    token_ro = f"{header}.{payload_read_only}.signature"
    meta_ro = inspect_token_payload(token_ro)
    assert meta_ro["is_read_only"] is True
    assert meta_ro["can_trade"] is False
    assert "Read-Only" in meta_ro["token_type"]

    # Create synthetic trading token (isExtended: False)
    payload_trade = base64.urlsafe_b64encode(json.dumps({"sub": "12345", "isExtended": False}).encode()).decode().rstrip("=")
    token_tr = f"{header}.{payload_trade}.signature"
    meta_tr = inspect_token_payload(token_tr)
    assert meta_tr["is_read_only"] is False
    assert meta_tr["can_trade"] is True

    # Test that order placement with read-only token is rejected with clear message
    cfg = AccountConfig(
        account_id="upstox_ro_test",
        broker="upstox",
        user_id="8588859886",
        password=token_ro,
        totp_secret="",
        label="Read Only Upstox"
    )
    client = UpstoxClient(cfg)
    resp = asyncio.run(client.place_order(
        symbol="RELIANCE",
        qty=1,
        tx_type="BUY",
        order_type="MARKET",
        product="CNC"
    ))
    assert resp.status == "REJECTED"
    assert "Analytics Token (Read-Only)" in resp.message


def test_upstox_panic_kill_and_exit_positions():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    # 1. Test exit_positions
    exit_resp = asyncio.run(client.exit_positions(segment="NSE_FO"))
    assert exit_resp["status"] == "success"
    assert "order_ids" in exit_resp["data"]

    # 2. Test set_kill_switch
    kill_resp = asyncio.run(client.set_kill_switch([{"segment": "NSE_FO", "action": "DISABLE"}]))
    assert kill_resp["status"] == "success"
    assert "Mock kill switch" in kill_resp["message"]


def test_upstox_quotes_and_ltp():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    q = asyncio.run(client.get_quotes(["RELIANCE", "INFY"]))
    assert isinstance(q, dict)

    ltp = asyncio.run(client.get_ltp(["RELIANCE"]))
    assert isinstance(ltp, dict)

    ws_url = asyncio.run(client.get_market_feed_ws_url())
    assert ws_url is None


def test_upstox_gtt_order_lifecycle():
    from brokers.base import GTTOrder
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    # 1. Test GTTOrder.from_upstox normalization
    raw_sample = {
        "type": "SINGLE",
        "exchange": "NSE_EQ",
        "quantity": 5,
        "product": "D",
        "trading_symbol": "RELIANCE",
        "instrument_token": "NSE_EQ|INE002A01018",
        "gtt_order_id": "GTT-C26131100000174",
        "rules": [
            {
                "strategy": "ENTRY",
                "status": "SCHEDULED",
                "trigger_type": "BELOW",
                "trigger_price": 2400.0,
                "transaction_type": "BUY",
                "order_type": "LIMIT",
                "price": 2405.0
            }
        ]
    }
    gtt = GTTOrder.from_upstox(raw_sample, "upstox", "upstox_8588859886")
    assert gtt.trigger_id == "GTT-C26131100000174"
    assert gtt.trigger_type == "single"
    assert gtt.status == "active"
    assert gtt.symbol == "RELIANCE"
    assert gtt.exchange == "NSE"
    assert gtt.trigger_values == [2400.0]
    assert len(gtt.orders) == 1
    assert gtt.orders[0]["product"] == "CNC"
    assert gtt.orders[0]["price"] == 2405.0

    # 2. Test mock GTT placement
    place_res = asyncio.run(client.place_gtt(
        trigger_type="single",
        symbol="RELIANCE",
        exchange="NSE",
        trigger_values=[2400.0],
        last_price=2450.0,
        orders=[{"transaction_type": "BUY", "quantity": 5, "product": "CNC", "price": 2405.0}]
    ))
    assert place_res["status"] == "success"
    assert "trigger_id" in place_res
    mock_tid = place_res["trigger_id"]

    # 3. Test mock GTT modification
    mod_res = asyncio.run(client.modify_gtt(
        trigger_id=mock_tid,
        trigger_type="single",
        symbol="RELIANCE",
        exchange="NSE",
        trigger_values=[2420.0],
        last_price=2450.0,
        orders=[{"transaction_type": "BUY", "quantity": 5, "product": "CNC", "price": 2425.0}]
    ))
    assert mod_res["status"] == "success"

    # 4. Test mock GTT deletion
    del_res = asyncio.run(client.delete_gtt(mock_tid))
    assert del_res is True


def test_upstox_margins_and_contract_note():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    test_orders = [
        {"tradingsymbol": "RELIANCE", "quantity": 10, "product": "CNC", "transaction_type": "BUY", "price": 2500.0, "exchange": "NSE"}
    ]

    # Offline / mock behavior returns empty list gracefully
    margins = asyncio.run(client.get_order_margins(test_orders))
    assert isinstance(margins, list)

    basket = asyncio.run(client.get_basket_margins(test_orders))
    assert isinstance(basket, dict)

    notes = asyncio.run(client.get_virtual_contract_note(test_orders))
    assert isinstance(notes, list)


def test_upstox_historical_candles():
    from brokers.base import OHLCBar
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    # 1. Mock token behavior returns empty list gracefully
    bars = asyncio.run(client.get_historical_data("RELIANCE", "2026-11-01", "2026-11-12", interval="day"))
    assert isinstance(bars, list)

    # 2. Test manual OHLCBar parsing
    raw_sample = [
        ["2026-11-12T15:29:00+05:30", 1339.7, 1342.5, 1330.9, 1339.7, 728255, 0],
        ["2026-11-11T15:29:00+05:30", 1333.5, 1349.4, 1327.0, 1335.4, 17554310, 0]
    ]
    parsed = []
    for c in raw_sample:
        parsed.append(OHLCBar(
            date=c[0],
            open=float(c[1]),
            high=float(c[2]),
            low=float(c[3]),
            close=float(c[4]),
            volume=int(c[5]),
            oi=int(c[6])
        ))
    parsed.sort(key=lambda b: str(b.date))
    assert len(parsed) == 2
    assert parsed[0].close == 1335.4
    assert parsed[1].close == 1339.7


def test_upstox_position_conversion():
    cfg = AccountConfig(
        account_id="upstox_8588859886",
        broker="upstox",
        user_id="8588859886",
        password="mock_upstox_token",
        totp_secret="",
        label="Primary Upstox Vault"
    )
    client = UpstoxClient(cfg)

    # Test mock/offline position conversion
    res = asyncio.run(client.convert_position(
        exchange="NSE",
        tradingsymbol="RELIANCE",
        transaction_type="BUY",
        position_type="day",
        quantity=5,
        old_product="MIS",
        new_product="CNC"
    ))
    assert res is True

    # Redundant conversion returns True without network call
    res_redundant = asyncio.run(client.convert_position(
        exchange="NSE",
        tradingsymbol="RELIANCE",
        transaction_type="BUY",
        position_type="day",
        quantity=5,
        old_product="CNC",
        new_product="D"
    ))
    assert res_redundant is True


def test_broadcaster_multi_broker_failover_and_positions_mtm():
    from market_data.websocket_proxy import MarketDataBroadcaster

    class MockQuote:
        def __init__(self, ltp, close):
            self.ltp = ltp
            self.close = close

    class MockZerodha:
        broker_name = "zerodha"
        is_authenticated = True
        async def get_quotes(self, symbols):
            # Only returns quote for NIFTY 50, misses RELIANCE
            return {"NIFTY 50": MockQuote(24500.0, 24400.0)}

    class MockUpstox:
        broker_name = "upstox"
        is_authenticated = True
        async def get_quotes(self, symbols):
            # Returns quote for RELIANCE
            res = {}
            if "RELIANCE" in symbols:
                res["RELIANCE"] = MockQuote(1400.0, 1380.0)
            return res

    class MockPM:
        def get_all_brokers(self):
            return [MockZerodha(), MockUpstox()]
        async def get_consolidated_holdings(self):
            return [{"symbol": "RELIANCE", "qty": 10, "avg_price": 1200.0, "current_price": 1350.0}]
        async def get_consolidated_positions(self):
            return [{"symbol": "RELIANCE", "qty": 5, "avg_price": 1300.0, "current_price": 1350.0, "pnl": 250.0}]
        async def get_portfolio_summary(self):
            return {"available_cash": 10000.0, "total_mf_value": 50000.0, "total_mf_invested": 40000.0}

    broadcaster = MarketDataBroadcaster()
    pm = MockPM()
    # Test broker resolution via portfolio_manager when orchestrator is None
    broadcaster.set_services(pm, None)

    asyncio.run(broadcaster.fetch_ticks())

    assert broadcaster.last_mtm_payload is not None
    payload = broadcaster.last_mtm_payload
    # Holdings: 10 * 1400 = 14000. Invested: 10 * 1200 = 12000. Holdings PnL = 2000.
    # Positions: 5 * 1400 = 7000. Invested: 5 * 1300 = 6500. Positions PnL = 500.
    # Cash: 10000. MF: 50000 (invested 40000, mf PnL = 10000).
    # Total Val: 14000 + 50000 + 10000 + 7000 = 81000.
    # Unrealized PnL: 2000 + 10000 + 500 = 12500.
    assert payload["total_value"] == 81000.0
    assert payload["equity_value"] == 14000.0
    assert payload["unrealized_pnl"] == 12500.0
    assert payload["active_vaults"] == 2

    # Check that ticks contain both kite_live and upstox_live
    sources = {t["symbol"]: t["source"] for t in broadcaster.last_fetched_ticks}
    assert sources.get("NIFTY 50") == "kite_live"
    assert sources.get("RELIANCE") == "upstox_live"


if __name__ == "__main__":
    test_upstox_instrument_token_resolution()
    test_upstox_order_placement_flow()
    test_upstox_read_only_token_detection()
    test_upstox_panic_kill_and_exit_positions()
    test_upstox_quotes_and_ltp()
    test_upstox_gtt_order_lifecycle()
    test_upstox_margins_and_contract_note()
    test_upstox_historical_candles()
    test_upstox_position_conversion()
    test_broadcaster_multi_broker_failover_and_positions_mtm()
    print("All Upstox tests passed successfully!")

