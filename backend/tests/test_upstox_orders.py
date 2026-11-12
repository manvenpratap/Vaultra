"""
backend/tests/test_upstox_orders.py

Self-contained unit tests for Upstox API v2 instrument token mapping, order placement,
and order cancellation logic in UpstoxClient.
"""
import asyncio
from config import AccountConfig
from brokers.upstox import UpstoxClient, _UPSTOX_INSTRUMENT_CACHE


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


if __name__ == "__main__":
    test_upstox_instrument_token_resolution()
    test_upstox_order_placement_flow()
    print("All Upstox tests passed successfully!")

