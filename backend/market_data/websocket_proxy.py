"""MarketDataBroadcaster for streaming live price ticks with zero off-market polling."""
from __future__ import annotations
import asyncio
import logging
from typing import Set
from fastapi import WebSocket
import yfinance as yf
from .market_hours import is_market_open

logger = logging.getLogger(__name__)

TRACKED_SYMBOLS = {
    "NIFTY 50": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "INFY": "INFY.NS"
}

class MarketDataBroadcaster:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.is_running = False
        self.last_fetched_ticks = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        # Send latest cached ticks immediately upon connection so UI renders instantly
        if self.last_fetched_ticks:
            try:
                await websocket.send_json({"type": "ticks", "data": self.last_fetched_ticks})
            except Exception:
                pass

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)

    async def broadcast(self, data: dict):
        disconnected = set()
        for connection in list(self.active_connections):
            try:
                await connection.send_json(data)
            except Exception:
                disconnected.add(connection)
        for conn in disconnected:
            self.active_connections.discard(conn)

    async def fetch_ticks(self):
        try:
            yf_syms = list(TRACKED_SYMBOLS.values())
            tickers = await asyncio.to_thread(yf.Tickers, " ".join(yf_syms))
            ticks = []
            for display_name, yf_sym in TRACKED_SYMBOLS.items():
                try:
                    t = tickers.tickers[yf_sym]
                    info = t.fast_info
                    ltp = float(info.last_price or 0.0)
                    prev_close = float(info.previous_close or ltp or 1.0)
                    chg_pct = ((ltp - prev_close) / prev_close * 100) if prev_close > 0 else 0.0

                    ticks.append({
                        "symbol": display_name,
                        "ltp": round(ltp, 2),
                        "changePct": round(chg_pct, 2),
                        "change_pct": round(chg_pct, 2)
                    })
                except Exception:
                    pass
            
            if ticks:
                self.last_fetched_ticks = ticks
                await self.broadcast({"type": "ticks", "data": ticks})
        except Exception as e:
            logger.warning(f"Error fetching ticks: {e}")

    async def start_mock_stream(self):
        self.is_running = True
        logger.info("Starting market data WebSocket manager...")
        
        while self.is_running:
            market_active = is_market_open()

            if market_active and self.active_connections:
                # Market is OPEN: Poll live ticks every 3 seconds
                await self.fetch_ticks()
                await asyncio.sleep(3.0)
            else:
                # Market is CLOSED: Completely SUSPEND background polling.
                # If we don't have initial ticks yet, fetch ONCE for closing prices.
                if not self.last_fetched_ticks and self.active_connections:
                    await self.fetch_ticks()
                
                # Sleep in a suspended idle state until next market check (checking every 30s if market opened)
                await asyncio.sleep(30.0)
