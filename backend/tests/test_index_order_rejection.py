import asyncio
from unittest.mock import MagicMock
from fastapi import HTTPException
import sys
import os
import tempfile

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
import state_db
from api.orders import place_order, OrderRequest, is_spot_index
from orchestrator.multi_broker import MultiBrokerOrchestrator

def test_is_spot_index_detection():
    # Spot indices should all be detected as non-tradable
    assert is_spot_index("NIFTY 50") is True
    assert is_spot_index("NIFTY50") is True
    assert is_spot_index("BANKNIFTY") is True
    assert is_spot_index("FINNIFTY") is True
    assert is_spot_index("MIDCPNIFTY") is True
    assert is_spot_index("SENSEX") is True
    assert is_spot_index("BSE:SENSEX") is True
    assert is_spot_index("NIFTY IT") is True
    assert is_spot_index("NIFTY AUTO") is True

    # Tradable derivatives and equities/ETFs should NOT be flagged
    assert is_spot_index("RELIANCE") is False
    assert is_spot_index("TCS") is False
    assert is_spot_index("NIFTYBEES") is False
    assert is_spot_index("BANKBEES") is False
    assert is_spot_index("NIFTY26NOVFUT") is False
    assert is_spot_index("BANKNIFTY26NOVFUT") is False
    assert is_spot_index("NIFTY26N0323050CE") is False

def test_orders_api_rejects_spot_indices():
    async def _run():
        mock_request = MagicMock()
        mock_orchestrator = MagicMock()
        mock_request.app.state.orchestrator = mock_orchestrator

        # Attempting to buy NIFTY 50
        order = OrderRequest(
            symbol="NIFTY 50",
            quantity=50,
            transaction_type="BUY",
            order_type="MARKET",
            product="CNC"
        )
        threw = False
        try:
            await place_order(order, mock_request)
        except HTTPException as e:
            threw = True
            assert e.status_code == 400
            assert "non-tradable cash spot index" in e.detail
            assert "NIFTY26NOVFUT" in e.detail
        assert threw is True
        assert mock_orchestrator.execute_order_basket.called is False

        # Attempting to buy BANKNIFTY
        order_bn = OrderRequest(
            symbol="BANKNIFTY",
            quantity=30,
            transaction_type="BUY",
            order_type="MARKET",
            product="CNC"
        )
        threw_bn = False
        try:
            await place_order(order_bn, mock_request)
        except HTTPException as e:
            threw_bn = True
            assert e.status_code == 400
            assert "non-tradable cash spot index" in e.detail
        assert threw_bn is True

    asyncio.run(_run())

def test_orchestrator_rejects_spot_indices():
    async def _run():
        mock_tm = MagicMock()
        mock_tm.get_all_clients.return_value = []
        orch = MultiBrokerOrchestrator(mock_tm)

        threw = False
        try:
            await orch.execute_order_basket(
                symbol="NIFTY50",
                total_qty=50,
                tx_type="BUY"
            )
        except ValueError as ve:
            threw = True
            assert "non-tradable cash spot index" in str(ve)
        assert threw is True

    asyncio.run(_run())

def main():
    with tempfile.TemporaryDirectory() as tmpdir:
        orig_db = state_db.STATE_DB_PATH
        orig_init = state_db._INITIALIZED
        state_db.STATE_DB_PATH = os.path.join(tmpdir, "test_index_rej.db")
        state_db._INITIALIZED = False
        try:
            test_is_spot_index_detection()
            test_orders_api_rejects_spot_indices()
            test_orchestrator_rejects_spot_indices()
            print("✓ All spot index rejection tests passed cleanly!")
        finally:
            state_db.STATE_DB_PATH = orig_db
            state_db._INITIALIZED = orig_init

if __name__ == "__main__":
    main()
