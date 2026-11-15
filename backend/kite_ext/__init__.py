"""
kite_ext/__init__.py

Vaultra-native Kite client package.

Public exports:
    VaultraKiteSession  - Full Kite v3 REST API client (all 36 routes)
    VaultraConsole      - Zerodha Console backoffice API client
    AsyncKiteTicker     - Asyncio-friendly live market feed (WebSocket)
    exceptions          - All Kite exception types

Constants re-exported for convenience:
    PRODUCT_*, ORDER_TYPE_*, VARIETY_*, VALIDITY_*, EXCHANGE_*,
    TRANSACTION_TYPE_*, GTT_TYPE_*, MARGIN_*, MODE_*
"""

from .session import (
    VaultraKiteSession,
    PRODUCT_MIS, PRODUCT_CNC, PRODUCT_NRML, PRODUCT_CO,
    ORDER_TYPE_MARKET, ORDER_TYPE_LIMIT, ORDER_TYPE_SLM, ORDER_TYPE_SL,
    VARIETY_REGULAR, VARIETY_CO, VARIETY_AMO, VARIETY_ICEBERG, VARIETY_AUCTION,
    VALIDITY_DAY, VALIDITY_IOC, VALIDITY_TTL,
    EXCHANGE_NSE, EXCHANGE_BSE, EXCHANGE_NFO, EXCHANGE_CDS,
    EXCHANGE_BFO, EXCHANGE_MCX, EXCHANGE_BCD,
    TRANSACTION_TYPE_BUY, TRANSACTION_TYPE_SELL,
    GTT_TYPE_OCO, GTT_TYPE_SINGLE,
    MARGIN_EQUITY, MARGIN_COMMODITY,
    MODE_LTP, MODE_QUOTE, MODE_FULL,
)
from .console import VaultraConsole
from .ticker  import AsyncKiteTicker
from . import exceptions

__version__ = "1.0.0"
__all__ = [
    "VaultraKiteSession",
    "VaultraConsole",
    "AsyncKiteTicker",
    "exceptions",
    # Products
    "PRODUCT_MIS", "PRODUCT_CNC", "PRODUCT_NRML", "PRODUCT_CO",
    # Order types
    "ORDER_TYPE_MARKET", "ORDER_TYPE_LIMIT", "ORDER_TYPE_SLM", "ORDER_TYPE_SL",
    # Varieties
    "VARIETY_REGULAR", "VARIETY_CO", "VARIETY_AMO", "VARIETY_ICEBERG", "VARIETY_AUCTION",
    # Validity
    "VALIDITY_DAY", "VALIDITY_IOC", "VALIDITY_TTL",
    # Exchanges
    "EXCHANGE_NSE", "EXCHANGE_BSE", "EXCHANGE_NFO", "EXCHANGE_CDS",
    "EXCHANGE_BFO", "EXCHANGE_MCX", "EXCHANGE_BCD",
    # Transaction
    "TRANSACTION_TYPE_BUY", "TRANSACTION_TYPE_SELL",
    # GTT
    "GTT_TYPE_OCO", "GTT_TYPE_SINGLE",
    # Margin
    "MARGIN_EQUITY", "MARGIN_COMMODITY",
    # Tick modes
    "MODE_LTP", "MODE_QUOTE", "MODE_FULL",
]
