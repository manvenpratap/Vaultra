"""MarketDataBroadcaster for streaming live price ticks and real-time MTM telemetry with zero off-market polling."""
from __future__ import annotations
import asyncio
import datetime
import json
import logging
from typing import Set, Optional, Any, Dict
from fastapi import WebSocket
from .market_hours import is_market_open, get_mode_change_event
from .symbols import TRACKED_SYMBOLS

logger = logging.getLogger(__name__)

class MarketDataBroadcaster:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.is_running = False
        self.last_fetched_ticks = []
        self.last_mtm_payload: Optional[Dict[str, Any]] = None
        self.portfolio_manager: Optional[Any] = None
        self.orchestrator: Optional[Any] = None
        self.smart_order_router: Optional[Any] = None
        self.sor_subscribers: Dict[WebSocket, Dict[str, Any]] = {}

    def set_services(self, portfolio_manager: Any, orchestrator: Any, smart_order_router: Optional[Any] = None):
        self.portfolio_manager = portfolio_manager
        self.orchestrator = orchestrator
        if smart_order_router:
            self.smart_order_router = smart_order_router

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
        self.sor_subscribers.pop(websocket, None)

    async def subscribe_sor(self, websocket: WebSocket, req: Dict[str, Any]):
        """Registers a client websocket for real-time Level 2 depth & SOR spread telemetry."""
        self.sor_subscribers[websocket] = req
        await self.send_sor_telemetry(websocket, req)

    def unsubscribe_sor(self, websocket: WebSocket):
        """Unregisters a client websocket from SOR telemetry."""
        self.sor_subscribers.pop(websocket, None)

    async def send_sor_telemetry(self, websocket: WebSocket, req: Dict[str, Any]):
        """Evaluates live cross-broker quotes and depth, and streams telemetry to client."""
        if not self.smart_order_router:
            return
        sym = req.get("symbol")
        if not sym:
            return
        qty = int(req.get("quantity", 1) or 1)
        tx_type = str(req.get("transaction_type", "BUY")).upper()
        order_type = str(req.get("order_type", "MARKET")).upper()
        product = str(req.get("product", "CNC")).upper()
        price = float(req.get("price", 0.0) or 0.0)
        try:
            analysis = await self.smart_order_router.analyze_routing(
                symbol=sym,
                quantity=qty,
                transaction_type=tx_type,
                order_type=order_type,
                product=product,
                price=price
            )
            await websocket.send_json({"type": "sor_telemetry", "data": analysis})
        except Exception as e:
            logger.debug(f"Error streaming SOR telemetry to websocket: {e}")

    async def broadcast(self, data: dict):
        if not self.active_connections:
            return
        payload_text = json.dumps(data, default=str, separators=(",", ":"))
        conns = list(self.active_connections)

        async def _send(conn):
            try:
                await conn.send_text(payload_text)
                return None
            except Exception:
                return conn

        results = await asyncio.gather(*[_send(c) for c in conns])
        for dead in results:
            if dead is not None:
                self.active_connections.discard(dead)

    async def _get_zerodha_broker(self) -> Optional[Any]:
        candidates = []
        if self.orchestrator:
            cls = getattr(self.orchestrator, "clients", [])
            candidates.extend(list(cls.values()) if isinstance(cls, dict) else list(cls))
        if self.portfolio_manager and hasattr(self.portfolio_manager, "get_all_brokers"):
            candidates.extend(self.portfolio_manager.get_all_brokers() or [])
        for c in candidates:
            if getattr(c, "broker_name", "") == "zerodha" and getattr(c, "is_authenticated", False):
                return c
        return None

    async def _get_upstox_broker(self) -> Optional[Any]:
        candidates = []
        if self.orchestrator:
            cls = getattr(self.orchestrator, "clients", [])
            candidates.extend(list(cls.values()) if isinstance(cls, dict) else list(cls))
        if self.portfolio_manager and hasattr(self.portfolio_manager, "get_all_brokers"):
            candidates.extend(self.portfolio_manager.get_all_brokers() or [])
        for c in candidates:
            if getattr(c, "broker_name", "") == "upstox" and getattr(c, "is_authenticated", False):
                return c
        return None

    async def fetch_ticks(self):
        try:
            ticks = []
            quotes_map: Dict[str, float] = {}

            holdings = []
            positions = []
            symbols_to_query = list(TRACKED_SYMBOLS.keys())
            if self.portfolio_manager:
                async def _get_h():
                    if hasattr(self.portfolio_manager, "get_consolidated_holdings"):
                        return await self.portfolio_manager.get_consolidated_holdings() or []
                    return []

                async def _get_p():
                    if hasattr(self.portfolio_manager, "get_consolidated_positions"):
                        return await self.portfolio_manager.get_consolidated_positions() or []
                    return []

                h_res, p_res = await asyncio.gather(_get_h(), _get_p(), return_exceptions=True)
                if isinstance(h_res, list):
                    holdings = h_res
                    for h in holdings[:15]:
                        sym = h.get("symbol", "") if isinstance(h, dict) else getattr(h, "symbol", "")
                        if sym and sym not in symbols_to_query:
                            symbols_to_query.append(sym)
                if isinstance(p_res, list):
                    positions = p_res
                    for p in positions[:15]:
                        sym = p.get("symbol", "") if isinstance(p, dict) else getattr(p, "symbol", "")
                        if sym and sym not in symbols_to_query:
                            symbols_to_query.append(sym)

            remaining_symbols = set(symbols_to_query)

            # 1. Attempt live Kite quotes if authenticated Zerodha broker available
            zerodha = await self._get_zerodha_broker()
            if zerodha and remaining_symbols:
                try:
                    kite_quotes = await zerodha.get_quotes(list(remaining_symbols))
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
                            remaining_symbols.discard(sym)
                except Exception as ke:
                    logger.debug(f"Kite tick fetch fallback: {ke}")

            # 2. Attempt live Upstox quotes for remaining symbols if Upstox broker available
            if remaining_symbols:
                upstox = await self._get_upstox_broker()
                if upstox:
                    try:
                        upstox_quotes = await upstox.get_quotes(list(remaining_symbols))
                        if upstox_quotes:
                            for sym, q in upstox_quotes.items():
                                ltp = float(getattr(q, "ltp", 0.0))
                                close = float(getattr(q, "close", ltp) or ltp)
                                chg_pct = round(((ltp - close) / close * 100), 2) if close > 0 else 0.0
                                ticks.append({
                                    "symbol": sym,
                                    "ltp": round(ltp, 2),
                                    "changePct": chg_pct,
                                    "change_pct": chg_pct,
                                    "source": "upstox_live"
                                })
                                quotes_map[sym] = ltp
                                remaining_symbols.discard(sym)
                    except Exception as ue:
                        logger.debug(f"Upstox tick fetch fallback: {ue}")

            # 3. Fallback to Yahoo v8 / yfinance in worker thread so asyncio loop never blocks
            missing_benchmarks = [sym for sym in TRACKED_SYMBOLS if sym in remaining_symbols]
            if missing_benchmarks:
                def _sync_benchmark_quotes(names: list[str]) -> list[dict]:
                    out_ticks: list[dict] = []
                    sym_map = {n: TRACKED_SYMBOLS[n] for n in names}
                    try:
                        from .historical import fetch_yahoo_v8_quotes
                        v8_map = fetch_yahoo_v8_quotes(sym_map)
                        for display_name, q in v8_map.items():
                            out_ticks.append({
                                "symbol": display_name,
                                "ltp": q["ltp"],
                                "changePct": q["changePct"],
                                "change_pct": q["change_pct"],
                                "source": "yahoo_v8",
                            })
                    except Exception:
                        pass
                    unresolved = [n for n in names if not any(t["symbol"] == n for t in out_ticks)]
                    if unresolved:
                        try:
                            import yfinance as yf
                            yf_syms = [TRACKED_SYMBOLS[s] for s in unresolved]
                            tickers = yf.Tickers(" ".join(yf_syms))
                            for display_name in unresolved:
                                yf_sym = TRACKED_SYMBOLS[display_name]
                                try:
                                    t = tickers.tickers[yf_sym]
                                    info = t.fast_info
                                    ltp = float(info.last_price or 0.0)
                                    if ltp <= 0:
                                        continue
                                    prev_close = float(info.previous_close or ltp or 1.0)
                                    chg_pct = ((ltp - prev_close) / prev_close * 100) if prev_close > 0 else 0.0
                                    out_ticks.append({
                                        "symbol": display_name,
                                        "ltp": round(ltp, 2),
                                        "changePct": round(chg_pct, 2),
                                        "change_pct": round(chg_pct, 2),
                                        "source": "yfinance",
                                    })
                                except Exception:
                                    pass
                        except Exception as yfe:
                            logger.debug(f"yfinance tick fallback: {yfe}")
                    return out_ticks

                try:
                    fetched = await asyncio.to_thread(_sync_benchmark_quotes, missing_benchmarks)
                    for item in fetched:
                        ticks.append(item)
                        quotes_map[item["symbol"]] = item["ltp"]
                        remaining_symbols.discard(item["symbol"])
                except Exception as yfe:
                    logger.debug(f"Benchmark tick fallback error: {yfe}")

            if ticks:
                self.last_fetched_ticks = ticks
                await self.broadcast({"type": "ticks", "data": ticks})

            # Calculate Live MTM Telemetry for consolidated portfolio (reusing holdings & positions)
            if self.portfolio_manager:
                try:
                    summary = {}
                    if hasattr(self.portfolio_manager, "get_portfolio_summary"):
                        summary = await self.portfolio_manager.get_portfolio_summary() or {}

                    total_live_equity = 0.0
                    total_invested_equity = 0.0
                    for h in holdings:
                        sym = h.get("symbol", "") if isinstance(h, dict) else getattr(h, "symbol", "")
                        qty = float((h.get("qty") or h.get("total_qty") or 0.0) if isinstance(h, dict) else (getattr(h, "qty", 0.0) or 0.0))
                        avg_p = float((h.get("avg_price") or h.get("avgPrice") or 0.0) if isinstance(h, dict) else (getattr(h, "avg_price", 0.0) or 0.0))
                        default_p = float((h.get("current_price") or h.get("currentPrice") or avg_p) if isinstance(h, dict) else (getattr(h, "current_price", avg_p) or avg_p))
                        cur_p = quotes_map.get(sym, default_p)
                        total_live_equity += (qty * cur_p)
                        total_invested_equity += (qty * avg_p)

                    # Compute live position P&L and MTM
                    positions_pnl = 0.0
                    positions_live_val = 0.0
                    for p in positions:
                        sym = p.get("symbol", "") if isinstance(p, dict) else getattr(p, "symbol", "")
                        qty = float((p.get("qty") or p.get("total_qty") or 0.0) if isinstance(p, dict) else (getattr(p, "qty", 0.0) or 0.0))
                        avg_p = float((p.get("avg_price") or p.get("avgPrice") or 0.0) if isinstance(p, dict) else (getattr(p, "avg_price", 0.0) or 0.0))
                        default_p = float((p.get("current_price") or p.get("currentPrice") or avg_p) if isinstance(p, dict) else (getattr(p, "current_price", avg_p) or avg_p))
                        cur_p = quotes_map.get(sym, default_p)
                        if qty != 0:
                            pos_pnl = (cur_p - avg_p) * qty
                            positions_pnl += pos_pnl
                            positions_live_val += (qty * cur_p)
                        else:
                            positions_pnl += float(p.get("pnl", 0.0) or 0.0)

                    # Extract cash and mutual fund balances from summary
                    cash_bal = float((summary.get("total_cash") or summary.get("available_cash") or 0.0) if isinstance(summary, dict) else (getattr(summary, "total_cash", 0.0) or 0.0))
                    mf_val = float(summary.get("total_mf_value", 0.0)) if isinstance(summary, dict) else getattr(summary, "total_mf_value", 0.0)
                    mf_invested = float(summary.get("total_mf_invested", 0.0)) if isinstance(summary, dict) else getattr(summary, "total_mf_invested", 0.0)

                    # Consolidated portfolio net worth & total unrealized mark-to-market PnL
                    total_portfolio_val = total_live_equity + mf_val + cash_bal + positions_live_val
                    total_invested_all = total_invested_equity + mf_invested
                    holdings_pnl = total_live_equity - total_invested_equity
                    mf_pnl = mf_val - mf_invested
                    unrealized_pnl = holdings_pnl + mf_pnl + positions_pnl
                    pnl_pct = (unrealized_pnl / total_invested_all * 100) if total_invested_all > 0 else 0.0

                    active_clients = []
                    if self.orchestrator:
                        cls = getattr(self.orchestrator, "clients", [])
                        active_clients = list(cls.values()) if isinstance(cls, dict) else list(cls)
                    elif self.portfolio_manager and hasattr(self.portfolio_manager, "get_all_brokers"):
                        active_clients = self.portfolio_manager.get_all_brokers() or []

                    mtm_data = {
                        "total_value": round(total_portfolio_val, 2),
                        "equity_value": round(total_live_equity, 2),
                        "unrealized_pnl": round(unrealized_pnl, 2),
                        "pnl_pct": round(pnl_pct, 2),
                        "active_vaults": len(active_clients),
                        "timestamp": datetime.datetime.now().isoformat()
                    }
                    self.last_mtm_payload = mtm_data
                    await self.broadcast({"type": "mtm_update", "data": mtm_data})
                except Exception as me:
                    logger.debug(f"Live MTM computation error: {me}")

            # Stream live SOR Level-2 depth and spread telemetry to subscribed clients concurrently
            if self.sor_subscribers and self.smart_order_router:
                active_sor = []
                for ws, req in list(self.sor_subscribers.items()):
                    if ws in self.active_connections:
                        active_sor.append((ws, req))
                    else:
                        self.sor_subscribers.pop(ws, None)
                if active_sor:
                    async def _push_sor(ws, req):
                        try:
                            await self.send_sor_telemetry(ws, req)
                            return None
                        except Exception:
                            return ws

                    dead_sor = await asyncio.gather(*[_push_sor(ws, req) for ws, req in active_sor])
                    for dead_ws in dead_sor:
                        if dead_ws is not None:
                            self.sor_subscribers.pop(dead_ws, None)

        except Exception as e:
            logger.warning(f"Error fetching ticks: {e}")

    async def start_market_stream(self):
        self.is_running = True
        logger.info("Starting live market data WebSocket manager...")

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

                # Sleep in a suspended idle state until next market check or until master mode changes
                ev = get_mode_change_event()
                ev.clear()
                try:
                    await asyncio.wait_for(ev.wait(), timeout=30.0)
                except asyncio.TimeoutError:
                    pass

    # Backward compatibility alias
    start_mock_stream = start_market_stream
