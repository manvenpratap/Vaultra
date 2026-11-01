"""
Unit self-check for Phase 2: Sub-Second Live P&L & Multi-Vault MTM Streaming.
Tests MarketDataBroadcaster tick generation, MTM calculation, and broadcast mechanics.
"""
import sys
import os
import asyncio

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from market_data.websocket_proxy import MarketDataBroadcaster

class MockWebSocket:
    def __init__(self):
        self.sent_messages = []
        self.is_open = True

    async def accept(self):
        pass

    async def send_json(self, data):
        self.sent_messages.append(data)

class MockHolding:
    def __init__(self, symbol, qty, avg_price, current_price):
        self.symbol = symbol
        self.qty = qty
        self.avg_price = avg_price
        self.current_price = current_price

class MockPortfolioManager:
    async def get_consolidated_holdings(self):
        return [
            MockHolding("RELIANCE", 100, 1200.0, 1300.0),
            MockHolding("TCS", 50, 3200.0, 3400.0),
        ]

    async def get_portfolio_summary(self):
        return {
            "available_cash": 50000.0,
            "total_mf_value": 200000.0
        }

async def run_tests():
    broadcaster = MarketDataBroadcaster()
    pm = MockPortfolioManager()
    broadcaster.set_services(pm, None)

    ws = MockWebSocket()
    await broadcaster.connect(ws)
    assert ws in broadcaster.active_connections, "WS connection should be registered"

    # Manually trigger a broadcast
    test_payload = {"type": "test", "data": "hello"}
    await broadcaster.broadcast(test_payload)
    assert len(ws.sent_messages) >= 1, "WS should receive broadcast"
    assert ws.sent_messages[-1] == test_payload

    # Test tick fetch with MTM computation
    await broadcaster.fetch_ticks()
    assert len(broadcaster.last_fetched_ticks) > 0, "Should have fetched ticks"
    assert broadcaster.last_mtm_payload is not None, "Should have computed MTM payload"
    assert "total_value" in broadcaster.last_mtm_payload
    assert "unrealized_pnl" in broadcaster.last_mtm_payload
    assert broadcaster.last_mtm_payload["total_value"] > 0

    broadcaster.disconnect(ws)
    assert ws not in broadcaster.active_connections, "WS should be disconnected"

    print("✓ MarketDataBroadcaster connect/disconnect/broadcast test passed")
    print("✓ Live MTM payload calculation passed")
    print("ALL PHASE 2 SELF-CHECKS PASSED!")

if __name__ == "__main__":
    asyncio.run(run_tests())
