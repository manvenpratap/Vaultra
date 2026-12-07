"""Unit tests for Kite Web enctoken WebSocket L2 depth & market depth endpoint."""
from __future__ import annotations

import asyncio
import os
import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def test_kite_session_get_ticker_uses_encoded_enctoken():
    from kite_ext.session import VaultraKiteSession

    sess = VaultraKiteSession()
    sess.enc_token = "abc+def/ghi=="
    sess.user_id = "LV5439"
    ticker = sess.get_ticker()
    assert "api_key=kitefront" in ticker.socket_url
    assert "user_id=LV5439" in ticker.socket_url
    assert "enctoken=abc%2Bdef%2Fghi%3D%3D" in ticker.socket_url
    assert "access_token=" not in ticker.socket_url


def test_get_market_depth_filters_zero_tiers_and_accepts_live_tiers():
    from api.market import get_market_depth, QUOTE_CACHE, QUOTE_TIMESTAMPS
    from brokers.base import Quote

    QUOTE_CACHE.clear()
    QUOTE_TIMESTAMPS.clear()

    # Case 1: Authenticated broker returns zeroed off-market depth -> MARKET_CLOSED, empty tiers
    mock_client_closed = MagicMock()
    mock_client_closed.is_authenticated = True
    mock_client_closed.get_quotes = AsyncMock(
        return_value={
            "RELIANCE": Quote(
                symbol="RELIANCE",
                ltp=1341.6,
                open=1341.6,
                high=1341.6,
                low=1341.6,
                close=1341.6,
                volume=0,
                change_pct=0.0,
                depth={
                    "buy": [{"price": 0.0, "quantity": 0, "orders": 0}],
                    "sell": [{"price": 0.0, "quantity": 0, "orders": 0}],
                },
            )
        }
    )
    orch = SimpleNamespace(clients=[mock_client_closed])
    req = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(orchestrator=orch)))

    body_closed = asyncio.run(get_market_depth("RELIANCE", req, levels=5))
    assert body_closed["source"] == "MARKET_CLOSED"
    assert body_closed["bids"] == []
    assert body_closed["asks"] == []
    assert body_closed["spread"] == 0.0
    assert body_closed["imbalance_side"] == "BALANCED"

    # Case 2: Second authenticated broker returns real active tiers -> LIVE_BROKER
    mock_client_live = MagicMock()
    mock_client_live.is_authenticated = True
    mock_client_live.get_quotes = AsyncMock(
        return_value={
            "RELIANCE": Quote(
                symbol="RELIANCE",
                ltp=1341.6,
                open=1341.6,
                high=1341.6,
                low=1341.6,
                close=1341.6,
                volume=1000,
                change_pct=0.0,
                depth={
                    "buy": [{"price": 1341.55, "quantity": 120, "orders": 3}],
                    "sell": [{"price": 1341.65, "quantity": 80, "orders": 2}],
                },
            )
        }
    )
    orch.clients = [mock_client_closed, mock_client_live]

    body_live = asyncio.run(get_market_depth("RELIANCE", req, levels=5))
    assert body_live["source"] == "LIVE_BROKER"
    assert len(body_live["bids"]) == 1
    assert len(body_live["asks"]) == 1
    assert body_live["bids"][0]["price"] == 1341.55
    assert body_live["asks"][0]["price"] == 1341.65
    assert body_live["spread"] == 0.1
