import asyncio
from unittest.mock import MagicMock, AsyncMock
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from orchestrator.multi_broker import MultiBrokerOrchestrator

async def run_checks():
    mock_token_manager = MagicMock()
    
    # 4 accounts with unequal real-world weights
    mock_clients = []
    weights = [0.75, 0.15, 0.08, 0.02]
    for i, w in enumerate(weights):
        client = MagicMock()
        client.is_authenticated.return_value = True
        client.config.allocation_weight = w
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

    print(f"All {len(test_quantities)} Hamilton pro-rata distribution checks PASSED! 0 lost shares.")

if __name__ == '__main__':
    asyncio.run(run_checks())
