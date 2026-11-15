"""
kite_ext/ticker.py

AsyncKiteTicker - asyncio-friendly wrapper around KiteTicker (Twisted/Autobahn).

KiteTicker runs its own Twisted reactor in a background thread; this wrapper
exposes a simple async interface for FastAPI/asyncio consumers.

Modes:
    MODE_LTP   = "ltp"    - Last Traded Price only (8 bytes/instrument)
    MODE_QUOTE = "quote"  - OHLC + volume + OI (44 bytes/instrument)
    MODE_FULL  = "full"   - Full depth + all fields (184 bytes/instrument)

Usage:
    ticker = AsyncKiteTicker(kite_session)
    ticker.on_ticks = lambda ws, ticks: print(ticks)
    ticker.connect()
    ticker.subscribe([738561, 408065])
    ticker.set_mode(ticker.MODE_FULL, [738561])
    # ... later ...
    ticker.disconnect()
"""
from __future__ import annotations

import asyncio
import logging
import threading
from typing import Any, Callable, List, Optional

log = logging.getLogger(__name__)


class AsyncKiteTicker:
    """
    Async-friendly wrapper around kiteconnect.KiteTicker.

    The Twisted event loop runs in a background daemon thread.
    Tick callbacks are dispatched to the caller's asyncio event loop
    via loop.call_soon_threadsafe().
    """

    MODE_LTP   = "ltp"
    MODE_QUOTE = "quote"
    MODE_FULL  = "full"

    def __init__(self, kite_session: "Any"):
        """
        Args:
            kite_session: An authenticated VaultraKiteSession instance.
        """
        self._kite   = kite_session
        self._ticker = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._thread: Optional[threading.Thread] = None

        # Public callback hooks - set these before calling connect()
        self.on_ticks:     Optional[Callable] = None
        self.on_connect:   Optional[Callable] = None
        self.on_close:     Optional[Callable] = None
        self.on_error:     Optional[Callable] = None
        self.on_reconnect: Optional[Callable] = None
        self.on_noreconnect: Optional[Callable] = None
        self.on_order_update: Optional[Callable] = None

        self._subscribed_tokens: List[int] = []
        self._token_modes: dict = {}

    # ── Public interface ──────────────────────────────────────────────────────

    def connect(self, threaded: bool = True) -> None:
        """
        Start the WebSocket connection to wss://ws.zerodha.com.

        Args:
            threaded: If True (default), runs Twisted in a background thread
                      so the call returns immediately.  Set False only if you
                      are running inside a Twisted reactor already.
        """
        self._ticker = self._kite.get_ticker()
        self._loop   = asyncio.get_event_loop()

        # Wire internal callbacks
        self._ticker.on_ticks        = self._handle_ticks
        self._ticker.on_connect      = self._handle_connect
        self._ticker.on_close        = self._handle_close
        self._ticker.on_error        = self._handle_error
        self._ticker.on_reconnect    = self._handle_reconnect
        self._ticker.on_noreconnect  = self._handle_noreconnect
        self._ticker.on_order_update = self._handle_order_update

        self._ticker.connect(threaded=threaded)
        log.info("AsyncKiteTicker: connecting to wss://ws.zerodha.com")

    def disconnect(self) -> None:
        """Close the WebSocket connection gracefully."""
        if self._ticker:
            self._ticker.stop()
            log.info("AsyncKiteTicker: disconnected")

    def subscribe(self, tokens: List[int]) -> None:
        """
        Subscribe to live feed for a list of instrument tokens.

        Args:
            tokens: List of numeric instrument tokens from instruments master.
        """
        if not self._ticker:
            raise RuntimeError("Call connect() before subscribe()")
        new = [t for t in tokens if t not in self._subscribed_tokens]
        if new:
            self._ticker.subscribe(new)
            self._subscribed_tokens.extend(new)
            log.info(f"AsyncKiteTicker: subscribed to {new}")

    def unsubscribe(self, tokens: List[int]) -> None:
        """Unsubscribe from live feed for given tokens."""
        if self._ticker:
            self._ticker.unsubscribe(tokens)
            self._subscribed_tokens = [t for t in self._subscribed_tokens if t not in tokens]

    def set_mode(self, mode: str, tokens: List[int]) -> None:
        """
        Set the streaming mode for subscribed tokens.

        Args:
            mode:   MODE_LTP, MODE_QUOTE, or MODE_FULL
            tokens: Instrument tokens to set mode for
        """
        if not self._ticker:
            raise RuntimeError("Call connect() before set_mode()")
        self._ticker.set_mode(mode, tokens)
        for t in tokens:
            self._token_modes[t] = mode

    @property
    def is_connected(self) -> bool:
        return bool(self._ticker and self._ticker.is_connected())

    @property
    def subscribed_tokens(self) -> List[int]:
        return list(self._subscribed_tokens)

    # ── Internal Twisted → asyncio bridges ───────────────────────────────────

    def _dispatch(self, callback: Optional[Callable], *args) -> None:
        """Thread-safely dispatch a callback to the asyncio event loop."""
        if callback and self._loop:
            self._loop.call_soon_threadsafe(callback, *args)

    def _handle_ticks(self, ws, ticks):
        self._dispatch(self.on_ticks, ws, ticks)

    def _handle_connect(self, ws, response):
        log.info("AsyncKiteTicker: connected")
        # Re-subscribe if reconnecting
        if self._subscribed_tokens:
            ws.subscribe(self._subscribed_tokens)
            for mode, tokens in self._group_by_mode().items():
                ws.set_mode(mode, tokens)
        self._dispatch(self.on_connect, ws, response)

    def _handle_close(self, ws, code, reason):
        log.warning(f"AsyncKiteTicker: closed  code={code} reason={reason}")
        self._dispatch(self.on_close, ws, code, reason)

    def _handle_error(self, ws, code, reason):
        log.error(f"AsyncKiteTicker: error  code={code} reason={reason}")
        self._dispatch(self.on_error, ws, code, reason)

    def _handle_reconnect(self, ws, attempts_count):
        log.info(f"AsyncKiteTicker: reconnecting (attempt {attempts_count})")
        self._dispatch(self.on_reconnect, ws, attempts_count)

    def _handle_noreconnect(self, ws):
        log.error("AsyncKiteTicker: max reconnect attempts reached")
        self._dispatch(self.on_noreconnect, ws)

    def _handle_order_update(self, ws, message):
        self._dispatch(self.on_order_update, ws, message)

    def _group_by_mode(self) -> dict:
        """Group subscribed tokens by their mode for re-subscription after reconnect."""
        groups: dict = {}
        for token, mode in self._token_modes.items():
            groups.setdefault(mode, []).append(token)
        return groups
