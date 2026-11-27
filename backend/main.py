"""Main application entry point."""
from __future__ import annotations
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging

from config import DEV_MODE
import state_db
from auth.token_manager import TokenManager
from orchestrator import (
    MultiBrokerOrchestrator,
    PortfolioManager,
    RiskManager,
    WealthEngine,
    SmartOrderRouter,
    algo_scheduler,
)
from market_data.websocket_proxy import MarketDataBroadcaster
from api import api_router
from api.websocket import router as ws_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Vaultra API...")
    
    # Initialize Core Services
    state_db.init_db()
    token_manager = TokenManager()
    await token_manager.connect_all()
    
    orchestrator = MultiBrokerOrchestrator(token_manager)
    portfolio_manager = PortfolioManager(orchestrator)
    risk_manager = RiskManager()
    wealth_engine = WealthEngine()
    algo_scheduler.set_orchestrator(orchestrator)
    if algo_scheduler.deployment is not None:
        algo_scheduler.start_background_monitor()
        logger.info("Resumed armed AlgoScheduler monitor from persisted SQLite state.")
    smart_order_router = SmartOrderRouter(orchestrator, token_manager)
    market_broadcaster = MarketDataBroadcaster()
    market_broadcaster.set_services(portfolio_manager, orchestrator, smart_order_router)
    
    # Store in app state
    app.state.token_manager = token_manager
    app.state.orchestrator = orchestrator
    app.state.portfolio_manager = portfolio_manager
    app.state.risk_manager = risk_manager
    app.state.wealth_engine = wealth_engine
    app.state.algo_scheduler = algo_scheduler
    app.state.smart_order_router = smart_order_router
    app.state.market_broadcaster = market_broadcaster
    
    # Start background tasks
    if algo_scheduler.deployment is not None:
        algo_scheduler.start_background_monitor()
    bg_task = asyncio.create_task(market_broadcaster.start_market_stream())
    
    yield
    
    logger.info("Shutting down Vaultra API...")
    algo_scheduler.stop_background_monitor()
    market_broadcaster.is_running = False
    await bg_task

app = FastAPI(title="Vaultra API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import socket

def get_lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
    except Exception:
        ip = '127.0.0.1'
    finally:
        s.close()
    return ip

app.include_router(api_router)
app.include_router(ws_router)

@app.get("/")
async def root_status():
    lan_ip = get_lan_ip()
    active_vaults = 0
    if hasattr(app.state, 'orchestrator') and app.state.orchestrator:
        active_vaults = len([c for c in app.state.orchestrator.clients if (c.is_authenticated() if callable(getattr(c, 'is_authenticated', False)) else bool(getattr(c, 'is_authenticated', False)))])
    return {
        "service": "Vaultra Desktop Vault Server",
        "status": "online",
        "version": "1.0.0",
        "lan_ip": lan_ip,
        "endpoint": f"http://{lan_ip}:8001",
        "endpoints": {
            "lan": f"http://{lan_ip}:8001",
            "localhost": "http://127.0.0.1:8001",
            "emulator": "http://10.0.2.2:8001",
            "health": "/health",
            "api_health": "/api/health",
            "server_info": "/api/server-info",
            "accounts": "/api/accounts/",
            "portfolio": "/api/portfolio/summary"
        },
        "authenticated_vaults": active_vaults
    }

import time as _time
_PROCESS_START_TS = _time.time()

@app.get("/health")
async def health_root():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "online": True}

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "dev_mode": DEV_MODE}

@app.get("/api/server-info")
async def server_info():
    lan_ip = get_lan_ip()
    active_vaults = 0
    if hasattr(app.state, 'orchestrator') and app.state.orchestrator:
        active_vaults = len([c for c in app.state.orchestrator.clients if (c.is_authenticated() if callable(getattr(c, 'is_authenticated', False)) else bool(getattr(c, 'is_authenticated', False)))])
    return {
        "service": "Vaultra Desktop Vault Server",
        "status": "online",
        "lan_ip": lan_ip,
        "port": 8001,
        "endpoint": f"http://{lan_ip}:8001",
        "emulator_endpoint": "http://10.0.2.2:8001",
        "localhost_endpoint": "http://127.0.0.1:8001",
        "authenticated_vaults": active_vaults
    }


@app.get("/api/system/diagnostics")
async def get_system_diagnostics():
    """Live system-wide health, process, database, broker, and third-party feed diagnostics."""
    import asyncio
    import datetime
    import os
    import resource
    import sqlite3
    import sys
    import time

    t_start = time.perf_counter()
    rss_raw = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    rss_mb = round(rss_raw / (1024 * 1024) if sys.platform == "darwin" else rss_raw / 1024, 1)

    # 1. Process & WebSocket telemetry
    ws_proxy = getattr(app.state, "ws_proxy", None)
    ws_clients = len(getattr(ws_proxy, "active_connections", getattr(ws_proxy, "clients", [])) or [])
    from market_data.market_hours import get_master_polling_mode, is_market_open
    process_info = {
        "pid": os.getpid(),
        "python_version": sys.version.split()[0],
        "uptime_sec": int(max(0, time.time() - _PROCESS_START_TS)),
        "memory_rss_mb": rss_mb,
        "dev_mode": DEV_MODE,
        "lan_ip": get_lan_ip(),
        "port": 8001,
        "active_ws_clients": ws_clients,
        "polling_mode": get_master_polling_mode(),
        "market_open": is_market_open(),
    }

    # 2. Local SQLite storage checks
    def _check_databases():
        dbs = []
        import state_db
        s_path = os.path.abspath(state_db.STATE_DB_PATH)
        t0 = time.perf_counter()
        try:
            with sqlite3.connect(s_path, timeout=3.0) as conn:
                conn.execute("SELECT 1").fetchone()
            dbs.append({
                "name": "vaultra_state.db",
                "status": "ok",
                "size_kb": round(os.path.getsize(s_path) / 1024, 1) if os.path.exists(s_path) else 0.0,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            })
        except Exception as e:
            dbs.append({"name": "vaultra_state.db", "status": "error", "error": str(e), "latency_ms": 0.0})

        inst_path = os.path.join(os.path.dirname(__file__), "data", "instruments.db")
        t1 = time.perf_counter()
        if os.path.exists(inst_path):
            try:
                with sqlite3.connect(inst_path, timeout=3.0) as conn:
                    cnt = conn.execute("SELECT COUNT(*) FROM instruments").fetchone()[0]
                dbs.append({
                    "name": "instruments.db",
                    "status": "ok",
                    "rows": int(cnt),
                    "size_mb": round(os.path.getsize(inst_path) / (1024 * 1024), 2),
                    "latency_ms": round((time.perf_counter() - t1) * 1000, 1),
                })
            except Exception as e:
                dbs.append({"name": "instruments.db", "status": "error", "error": str(e), "latency_ms": 0.0})
        else:
            dbs.append({"name": "instruments.db", "status": "unavailable", "error": "Not synced", "latency_ms": 0.0})
        return dbs

    # 3. Broker Vault Channels
    brokers_info = []
    orch = getattr(app.state, "orchestrator", None)
    if orch and hasattr(orch, "clients"):
        for c in orch.clients:
            auth_attr = getattr(c, "is_authenticated", False)
            is_auth = auth_attr() if callable(auth_attr) else bool(auth_attr)
            brokers_info.append({
                "account_id": getattr(c, "account_id", "unknown"),
                "broker": str(getattr(c, "broker_name", "unknown")).upper(),
                "user_id": getattr(getattr(c, "config", None), "user_id", "") or "",
                "status": "connected" if is_auth else "disconnected",
            })

    # 4. Third-party & Exchange Data Channels (run in parallel threads)
    def _probe_nse_indices():
        t0 = time.perf_counter()
        try:
            from market_data.nse_client import get_nse_client
            data = get_nse_client().get_all_indices()
            cnt = len((data or {}).get("data") or [])
            return {
                "name": "NSE India Indices & Macro",
                "provider": "nseindia.com",
                "status": "ok" if cnt > 0 else "degraded",
                "detail": f"{cnt} indices live" if cnt > 0 else "Empty response",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "NSE India Indices & Macro", "provider": "nseindia.com", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    def _probe_nse_oc():
        t0 = time.perf_counter()
        try:
            from market_data.nse_client import get_nse_client
            oc = get_nse_client().get_option_chain("NIFTY")
            rows = len(((oc or {}).get("records") or {}).get("data") or [])
            return {
                "name": "NSE Option Chain v3",
                "provider": "nseindia.com",
                "status": "ok" if rows > 0 else "degraded",
                "detail": f"{rows} NIFTY strikes" if rows > 0 else "No option rows",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "NSE Option Chain v3", "provider": "nseindia.com", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    def _probe_niftyindices():
        t0 = time.perf_counter()
        try:
            from market_data.nse_client import get_nse_client
            res = get_nse_client().get_index_constituents("NIFTY 50")
            cnt = len((res or {}).get("data") or [])
            return {
                "name": "NiftyIndices Constituents",
                "provider": "niftyindices.com",
                "status": "ok" if cnt > 0 else "degraded",
                "detail": f"{cnt} NIFTY 50 constituents" if cnt > 0 else "Unavailable",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "NiftyIndices Constituents", "provider": "niftyindices.com", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    def _probe_amfi():
        t0 = time.perf_counter()
        try:
            from market_data.amfi_mf_client import get_amfi_client
            master = get_amfi_client().get_amfi_master()
            cnt = len(master)
            return {
                "name": "AMFI NAVAll.txt Master",
                "provider": "amfiindia.com",
                "status": "ok" if cnt > 0 else "degraded",
                "detail": f"{cnt:,} ISIN schemes" if cnt > 0 else "Empty master",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "AMFI NAVAll.txt Master", "provider": "amfiindia.com", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    def _probe_factsheet():
        t0 = time.perf_counter()
        try:
            from market_data.amfi_mf_client import get_amfi_client
            fs = get_amfi_client().get_scheme_factsheet_by_query("UTI Nifty 500 Value 50 Index Fund - Direct Plan", "INF789F1AYN0")
            if fs and fs.get("ter") is not None:
                return {
                    "name": "AMC Factsheet & TER Feed",
                    "provider": "groww.in / mfapi.in",
                    "status": "ok",
                    "detail": f"Live TER & {len(fs.get('holdings') or [])} holdings verified",
                    "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                }
            return {
                "name": "AMC Factsheet & TER Feed",
                "provider": "groww.in / mfapi.in",
                "status": "degraded",
                "detail": "Factsheet unavailable",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "AMC Factsheet & TER Feed", "provider": "groww.in / mfapi.in", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    def _probe_yfinance():
        t0 = time.perf_counter()
        try:
            import yfinance as yf
            px = float(yf.Ticker("^NSEI").fast_info.last_price or 0.0)
            return {
                "name": "Yahoo Finance OHLCV",
                "provider": "yfinance",
                "status": "ok" if px > 0 else "degraded",
                "detail": f"NIFTY spot {px:,.2f}" if px > 0 else "No price",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "Yahoo Finance OHLCV", "provider": "yfinance", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    databases, c_nse, c_oc, c_ni, c_amfi, c_fs, c_yf = await asyncio.gather(
        asyncio.to_thread(_check_databases),
        asyncio.to_thread(_probe_nse_indices),
        asyncio.to_thread(_probe_nse_oc),
        asyncio.to_thread(_probe_niftyindices),
        asyncio.to_thread(_probe_amfi),
        asyncio.to_thread(_probe_factsheet),
        asyncio.to_thread(_probe_yfinance),
    )

    from typing import Any
    channels: list[Any] = [c_nse, c_oc, c_ni, c_amfi, c_fs, c_yf]
    routers_mounted = len([r for r in app.routes if getattr(r, "path", "").startswith("/api/")])
    ok_channels = sum(1 for c in channels if c["status"] == "ok")
    overall_status = "healthy" if ok_channels == len(channels) else ("degraded" if ok_channels > 0 else "down")

    return {
        "status": overall_status,
        "checked_at": datetime.datetime.now().isoformat(),
        "total_probe_ms": round((time.perf_counter() - t_start) * 1000, 1),
        "api_routes_count": routers_mounted,
        "process": process_info,
        "databases": databases,
        "brokers": brokers_info,
        "channels": channels,
    }
