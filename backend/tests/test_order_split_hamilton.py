import asyncio
from unittest.mock import MagicMock, AsyncMock
import sys
import os
import tempfile

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
import state_db
from orchestrator.multi_broker import MultiBrokerOrchestrator

async def run_checks():
    with tempfile.TemporaryDirectory() as tmpdir:
        orig_db = state_db.STATE_DB_PATH
        orig_init = state_db._INITIALIZED
        state_db.STATE_DB_PATH = os.path.join(tmpdir, "test_hamilton.db")
        state_db._INITIALIZED = False
        try:
            await _run_hamilton_inner()
        finally:
            state_db.STATE_DB_PATH = orig_db
            state_db._INITIALIZED = orig_init

async def _run_hamilton_inner():
    mock_token_manager = MagicMock()
    
    # 4 accounts with unequal real-world weights
    mock_clients = []
    weights = [0.75, 0.15, 0.08, 0.02]
    for i, w in enumerate(weights):
        client = MagicMock()
        client.account_id = f"acc_{i}"
        client.is_authenticated = True
        client.config.allocation_weight = w
        client.config.user_id = f"user_{i}"
        client.place_order = AsyncMock(return_value={"status": "success", "client_id": f"acc_{i}"})
        mock_clients.append(client)
        
    mock_token_manager.get_all_clients.return_value = mock_clients
    orchestrator = MultiBrokerOrchestrator(mock_token_manager)

    # Test edge cases: 1 share, 2, 3, 4, 5, 10, 50, 100, 137, 1000 shares
    test_quantities = [1, 2, 3, 4, 5, 10, 50, 100, 137, 1000]
    for total_qty in test_quantities:
        for c in mock_clients:
            c.place_order.reset_mock()
            
        await orchestrator.execute_order_basket(
            symbol="INFY",
            total_qty=total_qty,
            tx_type="BUY",
            order_type="MARKET",
            product="CNC"
        )
        
        placed_qty_sum = sum(
            c.place_order.call_args[0][1] for c in mock_clients if c.place_order.called
        )
        assert placed_qty_sum == total_qty, f"Total allocated {placed_qty_sum} != requested {total_qty}"

    # Verify targeted single-account filtering routes ONLY to specified account
    for c in mock_clients:
        c.place_order.reset_mock()
    await orchestrator.execute_order_basket(
        symbol="INFY", total_qty=10, tx_type="BUY", accounts=["acc_1"]
    )
    assert mock_clients[1].place_order.called and mock_clients[1].place_order.call_args[0][1] == 10
    assert not mock_clients[0].place_order.called and not mock_clients[2].place_order.called

    # Verify zero-weight account gets 0 shares when other accounts have positive weight
    for c in mock_clients:
        c.place_order.reset_mock()
    mock_clients[3].config.allocation_weight = 0.0
    await orchestrator.execute_order_basket(symbol="INFY", total_qty=1, tx_type="BUY")
    assert not mock_clients[3].place_order.called

    # Verify invalid quantity raises ValueError
    try:
        await orchestrator.execute_order_basket(symbol="INFY", total_qty=0, tx_type="BUY")
        assert False, "Expected ValueError for total_qty=0"
    except ValueError:
        pass

    print(f"All {len(test_quantities)} Hamilton pro-rata + isolation checks PASSED! 0 lost shares.")

if __name__ == '__main__':
    asyncio.run(run_checks())
