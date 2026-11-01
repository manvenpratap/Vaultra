"""MarketDataBroadcaster for streaming live price ticks and real-time MTM telemetry with zero off-market polling."""
from __future__ import annotations
import asyncio
import datetime
import logging
from typing import Set, Optional, Any, Dict, List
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
        self.last_mtm_payload: Optional[Dict[str, Any]] = None
        self.portfolio_manager: Optional[Any] = None
        self.orchestrator: Optional[Any] = None

    def set_services(self, portfolio_manager: Any, orchestrator: Any):
        self.portfolio_manager = portfolio_manager
        self.orchestrator = orchestrator

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        # Send latest cached ticks and MTM immediately upon connection so UI renders instantly
        if self.last_fetched_ticks:
            try:
                await websocket.send_json({"type": "ticks", "data": self.last_fetched_ticks})
            except Exception:
                pass
        if self.last_mtm_payload:
            try:
                await websocket.send_json({"type": "mtm_update", "data": self.last_mtm_payload})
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

    async def _get_zerodha_broker(self) -> Optional[Any]:
        if not self.orchestrator:
            return None
        clients = getattr(self.orchestrator, "clients", [])
        if isinstance(clients, dict):
            clients = list(clients.values())
        for c in clients:
            if getattr(c, "broker_name", "") == "zerodha" and getattr(c, "is_authenticated", False):
                return c
        return None

    async def fetch_ticks(self):
        try:
            ticks = []
            quotes_map: Dict[str, float] = {}

            # Attempt live Kite quotes if authenticated Zerodha broker available
            zerodha = await self._get_zerodha_broker()
            if zerodha:
                try:
                    symbols_to_query = list(TRACKED_SYMBOLS.keys())
                    if self.portfolio_manager:
                        holdings = await self.portfolio_manager.get_consolidated_holdings()
                        for h in holdings[:15]:
                            sym = getattr(h, "symbol", "")
                            if sym and sym not in symbols_to_query:
                                symbols_to_query.append(sym)
                    
                    kite_quotes = await zerodha.get_quotes(symbols_to_query)
                    if kite_quotes:
                        for sym, q in kite_quotes.items():
                            ltp = float(getattr(q, "ltp", 0.0))
                            close = float(getattr(q, "close", ltp) or ltp)
                            chg_pct = round(((ltp - close) / close * 100), 2) if close > 0 else 0.0
                            ticks.append({
                                "symbol": sym,
                                "ltp": round(ltp, 2),
                                "changePct": chg_pct,
                                "change_pct": chg_pct,
                                "source": "kite_live"
                            })
                            quotes_map[sym] = ltp
                except Exception as ke:
                    logger.debug(f"Kite tick fetch fallback: {ke}")

            # Fallback to yfinance if Kite didn't populate all benchmark symbols
            if not ticks:
                yf_syms = list(TRACKED_SYMBOLS.values())
                tickers = await asyncio.to_thread(yf.Tickers, " ".join(yf_syms))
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
                            "change_pct": round(chg_pct, 2),
                            "source": "yfinance"
                        })
                        quotes_map[display_name] = ltp
                    except Exception:
                        pass
            
            if ticks:
                self.last_fetched_ticks = ticks
                await self.broadcast({"type": "ticks", "data": ticks})

            # Calculate Live MTM Telemetry for consolidated portfolio
            if self.portfolio_manager and quotes_map:
                try:
                    holdings = await self.portfolio_manager.get_consolidated_holdings()
                    summary = await self.portfolio_manager.get_portfolio_summary()
                    
                    total_live_equity = 0.0
                    total_invested = 0.0
                    for h in holdings:
                        sym = getattr(h, "symbol", "")
                        qty = float(getattr(h, "qty", 0.0))
                        avg_p = float(getattr(h, "avg_price", 0.0))
                        cur_p = quotes_map.get(sym, float(getattr(h, "current_price", avg_p)))
                        total_live_equity += (qty * cur_p)
                        total_invested += (qty * avg_p)

                    cash_bal = float(summary.get("available_cash", 0.0)) if isinstance(summary, dict) else 0.0
                    mf_val = float(summary.get("total_mf_value", 0.0)) if isinstance(summary, dict) else 0.0
                    total_portfolio_val = total_live_equity + mf_val + cash_bal
                    unrealized_pnl = total_live_equity - total_invested
                    pnl_pct = (unrealized_pnl / total_invested * 100) if total_invested > 0 else 0.0

                    mtm_data = {
                        "total_value": round(total_portfolio_val, 2),
                        "equity_value": round(total_live_equity, 2),
                        "unrealized_pnl": round(unrealized_pnl, 2),
                        "pnl_pct": round(pnl_pct, 2),
                        "active_vaults": len(getattr(self.orchestrator, "clients", [])),
                        "timestamp": datetime.datetime.now().isoformat()
                    }
                    self.last_mtm_payload = mtm_data
                    await self.broadcast({"type": "mtm_update", "data": mtm_data})
                except Exception as me:
                    logger.debug(f"Live MTM computation error: {me}")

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
