import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import asyncio
import unittest
from typing import Any
from kite_ext.exceptions import TokenException
from brokers.zerodha import ZerodhaClient
from config import AccountConfig

class TestZerodhaAutoReauth(unittest.TestCase):
    def test_auto_reauth_on_token_exception(self):
        config = AccountConfig(
            account_id="zerodha_TEST",
            user_id="TEST12",
            password="fake_password",
            totp_secret="JBSWY3DPEHPK3PXP",
            broker="zerodha",
            label="Test"
        )
        client: Any = ZerodhaClient(config)

        class MockKite:
            def __init__(self):
                self.attempts = 0
            def holdings(self):
                self.attempts += 1
                if self.attempts == 1:
                    raise TokenException("Incorrect api_key or access_token")
                return [{"tradingsymbol": "RELIANCE", "quantity": 10, "average_price": 2500.0, "last_price": 2600.0, "pnl": 1000.0}]

        client.kite = MockKite()
        client._authenticated = True

        async def mock_auth():
            fresh_kite = MockKite()
            fresh_kite.attempts = 1
            client.kite = fresh_kite
            client._authenticated = True
            return True

        client.authenticate = mock_auth

        async def run():
            holdings = await client.get_holdings()
            self.assertEqual(len(holdings), 1)
            self.assertEqual(holdings[0].symbol, "RELIANCE")

        asyncio.run(run())

if __name__ == "__main__":
    unittest.main()
