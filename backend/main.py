"""Main application entry point."""
from __future__ import annotations
import asyncio
from collections import deque
import os
import secrets
import socket
import time as _time
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
import logging

from config import DEV_MODE
import state_db
from auth.token_manager import TokenManager
from auth.security_guards import (
    SlidingWindowRateLimiter,
    constant_time_equals,
    inspect_smuggling_and_poison_headers,
    is_allowed_host,
    is_loopback_peer,
)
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

    # Raise AnyIO worker thread cap so concurrent endpoints never queue on the 40-thread default
    try:
        from anyio import to_thread
        to_thread.current_default_thread_limiter().total_tokens = 128
    except Exception:
        pass

    # Initialize Core Services
    state_db.init_db()
    token_manager = TokenManager()
    await token_manager.connect_all()

    orchestrator = MultiBrokerOrchestrator(token_manager)
    portfolio_manager = PortfolioManager(orchestrator)
    risk_manager = RiskManager()
    wealth_engine = WealthEngine()
    algo_scheduler.set_orchestrator(orchestrator)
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

app = FastAPI(
    title="Vaultra API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if DEV_MODE else None,
    redoc_url="/redoc" if DEV_MODE else None,
    openapi_url="/openapi.json" if DEV_MODE else None,
)
app.state.rate_limiter = SlidingWindowRateLimiter()
app.state.lan_pair_token = os.getenv("VAULTRA_LAN_TOKEN", "").strip() or secrets.token_urlsafe(24)


@app.exception_handler(HTTPException)
async def sanitize_http_exception_handler(request: Request, exc: HTTPException):
    if exc.status_code >= 500:
        logger.error("Internal HTTP %s on %s %s: %s", exc.status_code, request.method, request.url.path, exc.detail)
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": "Internal server error. Check server logs for details."},
        )
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail}, headers=exc.headers)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Check server logs for details."},
    )

_RECENT_LATENCIES: deque[tuple[str, float]] = deque(maxlen=200)
_SENSITIVE_RATE_PREFIXES = (
    "/api/accounts/",
    "/api/orders/",
    "/api/algo-portfolio/",
    "/api/settings/",
    "/api/preferences/",
)


@app.middleware("http")
async def add_server_timing_header(request: Request, call_next):
    # Guard against CL/TE request smuggling, oversized payloads, and unkeyed cache-poison headers
    smuggle_err = inspect_smuggling_and_poison_headers(request.headers.raw)
    if smuggle_err == "PAYLOAD_TOO_LARGE":
        return JSONResponse(status_code=413, content={"detail": "Request payload too large"})
    if smuggle_err:
        return JSONResponse(status_code=400, content={"detail": smuggle_err})

    if not is_allowed_host(request.headers.get("host")):
        return JSONResponse(status_code=400, content={"detail": "Untrusted Host header"})

    path = request.url.path
    if path.startswith("/api/") and request.method != "OPTIONS":
        # Rate limit strictly by TCP peer IP, ignoring spoofable X-Forwarded-For headers
        peer_ip = request.client.host if request.client else "unknown"
        if path not in {"/api/health", "/api/server-info"} and not is_loopback_peer(peer_ip):
            expected_token = getattr(app.state, "lan_pair_token", "")
            auth_hdr = request.headers.get("authorization", "")
            bearer_tok = auth_hdr[7:].strip() if auth_hdr.lower().startswith("bearer ") else ""
            pair_tok = request.headers.get("x-vaultra-pair-token", "").strip() or bearer_tok
            if not expected_token or not constant_time_equals(pair_tok, expected_token):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "LAN pairing token required. Pair via Mobile Connect QR from localhost."},
                )
        limiter: SlidingWindowRateLimiter = getattr(app.state, "rate_limiter", None) or SlidingWindowRateLimiter()
        is_sensitive_write = request.method in {"POST", "PUT", "PATCH", "DELETE"} and path.startswith(_SENSITIVE_RATE_PREFIXES)
        bucket = "sensitive_write" if is_sensitive_write else "api_general"
        limit = 60 if is_sensitive_write else 600
        allowed, retry_after = limiter.allow(peer_ip, bucket, limit=limit, window_sec=10.0)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded"},
                headers={"Retry-After": str(retry_after)},
            )

    t0 = _time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((_time.perf_counter() - t0) * 1000.0, 2)
    response.headers["Server-Timing"] = f"app;dur={elapsed_ms}"
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()")
    response.headers.setdefault(
        "Content-Security-Policy-Report-Only",
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' ws: wss: https://scanner.tradingview.com https://query1.finance.yahoo.com; frame-ancestors 'self'",
    )
    if path.startswith(("/assets/", "/fonts/")) and "Cache-Control" not in response.headers:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store, private"
        response.headers["Pragma"] = "no-cache"
        response.headers["Vary"] = "Origin"
        if request.method != "OPTIONS":
            _RECENT_LATENCIES.append((path, elapsed_ms))
            if elapsed_ms > 500.0 and not path.endswith("/stream"):
                logger.warning(f"[SlowRoute] {request.method} {path} took {elapsed_ms}ms")
    return response


app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=4)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^(https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?|(capacitor|ionic)://localhost)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_LAN_IP_CACHE: tuple[float, str] = (0.0, "127.0.0.1")


def get_lan_ip() -> str:
    global _LAN_IP_CACHE
    now = _time.monotonic()
    if _LAN_IP_CACHE[0] > 0 and (now - _LAN_IP_CACHE[0]) < 60.0:
        return _LAN_IP_CACHE[1]
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
    except Exception:
        ip = '127.0.0.1'
    finally:
        s.close()
    _LAN_IP_CACHE = (now, ip)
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

_PROCESS_START_TS = _time.time()

@app.get("/health")
async def health_root():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "online": True}

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "Vaultra Desktop Vault Server", "dev_mode": DEV_MODE}

@app.get("/api/server-info")
async def server_info(request: Request):
    lan_ip = get_lan_ip()
    active_vaults = 0
    if hasattr(app.state, 'orchestrator') and app.state.orchestrator:
        active_vaults = len([c for c in app.state.orchestrator.clients if (c.is_authenticated() if callable(getattr(c, 'is_authenticated', False)) else bool(getattr(c, 'is_authenticated', False)))])
    peer_ip = request.client.host if request.client else ""
    payload = {
        "service": "Vaultra Desktop Vault Server",
        "status": "online",
        "lan_ip": lan_ip,
        "port": 8001,
        "endpoint": f"http://{lan_ip}:8001",
        "emulator_endpoint": "http://10.0.2.2:8001",
        "localhost_endpoint": "http://127.0.0.1:8001",
        "authenticated_vaults": active_vaults
    }
    if is_loopback_peer(peer_ip):
        payload["pair_token"] = getattr(app.state, "lan_pair_token", "")
    return payload


_DIAG_CACHE: tuple[float, dict | None] = (0.0, None)
_DIAG_LOCK = asyncio.Lock()


@app.get("/api/system/diagnostics")
async def get_system_diagnostics(request: Request, force_refresh: bool = False):
    """Live system-wide SOC & NOC health, process, daemon, security, database, broker, and feed diagnostics."""
    global _DIAG_CACHE
    hint_ports: list[int] = []
    from urllib.parse import urlparse
    trusted_hosts = {"localhost", "127.0.0.1", "::1", get_lan_ip()}
    for hdr in ("origin", "referer"):
        raw_hdr = request.headers.get(hdr, "").strip()
        if raw_hdr:
            try:
                parsed = urlparse(raw_hdr)
                if (
                    parsed.hostname in trusted_hosts
                    and parsed.port
                    and 1 <= parsed.port <= 65535
                ):
                    hint_ports.append(parsed.port)
            except Exception:
                pass
    env_fp = os.getenv("FRONTEND_PORT", "").strip()
    if env_fp.isdigit() and 1 <= int(env_fp) <= 65535:
        hint_ports.append(int(env_fp))
    for default_port in (5174, 5173, 4173, 5175):
        if default_port not in hint_ports:
            hint_ports.append(default_port)
    # Remove duplicate preserving order while ignoring backend port 8001
    candidate_ports = []
    for p in hint_ports:
        if p != 8001 and p not in candidate_ports:
            candidate_ports.append(p)

    now_mono = _time.monotonic()
    if not force_refresh and _DIAG_CACHE[1] is not None and (now_mono - _DIAG_CACHE[0]) < 20.0:
        return _DIAG_CACHE[1]
    async with _DIAG_LOCK:
        now_mono = _time.monotonic()
        if not force_refresh and _DIAG_CACHE[1] is not None and (now_mono - _DIAG_CACHE[0]) < 20.0:
            return _DIAG_CACHE[1]
        return await _compute_system_diagnostics(candidate_ports)


async def _compute_system_diagnostics(frontend_ports: list[int] | None = None):
    global _DIAG_CACHE
    import asyncio
    import datetime
    import os
    import platform
    import resource
    import shutil
    import sqlite3
    import stat
    import sys
    import threading
    import time
    import urllib.request
    from typing import Any

    t_start = time.perf_counter()
    usage = resource.getrusage(resource.RUSAGE_SELF)
    rss_raw = usage.ru_maxrss
    rss_mb = round(rss_raw / (1024 * 1024) if sys.platform == "darwin" else rss_raw / 1024, 1)

    try:
        open_fds = len(os.listdir("/dev/fd")) if os.path.exists("/dev/fd") else 0
    except Exception:
        open_fds = 0

    try:
        load_1m = round(os.getloadavg()[0], 2)
    except Exception:
        load_1m = 0.0

    try:
        disk = shutil.disk_usage(os.path.dirname(os.path.abspath(__file__)))
        disk_free_gb = round(disk.free / (1024 ** 3), 1)
        disk_used_pct = round((disk.used / disk.total) * 100, 1) if disk.total else 0.0
    except Exception:
        disk_free_gb = 0.0
        disk_used_pct = 0.0

    # 1. Process, Runtime & OS Telemetry
    ws_proxy = getattr(app.state, "ws_proxy", None)
    ws_clients = len(getattr(ws_proxy, "active_connections", getattr(ws_proxy, "clients", [])) or [])
    from market_data.market_hours import get_master_polling_mode, is_market_open
    lat_samples = sorted(ms for _, ms in _RECENT_LATENCIES)
    n_lat = len(lat_samples)
    http_p50_ms = round(lat_samples[n_lat // 2], 1) if n_lat else 0.0
    http_p95_ms = round(lat_samples[min(n_lat - 1, int(n_lat * 0.95))], 1) if n_lat else 0.0
    slow_over_500ms = sum(1 for ms in lat_samples if ms > 500.0)

    process_info = {
        "pid": os.getpid(),
        "python_version": sys.version.split()[0],
        "platform": f"{platform.system()} {platform.machine()}",
        "uptime_sec": int(max(0, time.time() - _PROCESS_START_TS)),
        "memory_rss_mb": rss_mb,
        "cpu_user_sec": round(usage.ru_utime, 2),
        "cpu_sys_sec": round(usage.ru_stime, 2),
        "thread_count": threading.active_count(),
        "asyncio_tasks": len(asyncio.all_tasks()),
        "open_fds": open_fds,
        "load_avg_1m": load_1m,
        "disk_free_gb": disk_free_gb,
        "disk_used_pct": disk_used_pct,
        "dev_mode": DEV_MODE,
        "lan_ip": get_lan_ip(),
        "port": 8001,
        "active_ws_clients": ws_clients,
        "polling_mode": get_master_polling_mode(),
        "market_open": is_market_open(),
        "http_p50_ms": http_p50_ms,
        "http_p95_ms": http_p95_ms,
        "slow_requests_over_500ms": slow_over_500ms,
    }

    # 2. Managed Services, Daemons & Background Processes
    services: list[dict[str, Any]] = []
    routers_mounted = len([r for r in app.routes if getattr(r, "path", "").startswith("/api/")])
    services.append({
        "name": "FastAPI ASGI Gateway",
        "kind": "HTTP / ASGI Core",
        "status": "running",
        "detail": (
            f"Port 8001 • {routers_mounted} API routes • {'DEV' if DEV_MODE else 'PROD'}"
            f" • HTTP p50/p95 {http_p50_ms}/{http_p95_ms}ms ({slow_over_500ms} slow)"
        ),
    })

    broadcaster = getattr(app.state, "market_broadcaster", None)
    b_running = bool(getattr(broadcaster, "is_running", False))
    services.append({
        "name": "MarketDataBroadcaster",
        "kind": "Async Stream Daemon",
        "status": "running" if b_running else "stopped",
        "detail": f"{ws_clients} WS client(s) • Mode: {process_info['polling_mode']}",
    })

    sched = getattr(app.state, "algo_scheduler", None)
    sched_task = getattr(sched, "_monitor_task", None) if sched else None
    sched_running = bool(sched_task and not sched_task.done())
    sched_dep = getattr(sched, "deployment", None) if sched else None
    services.append({
        "name": "AlgoScheduler Daemon",
        "kind": "12-Algo Execution Loop",
        "status": "running" if sched_running else ("standby" if sched is not None else "stopped"),
        "detail": (
            f"Active loop • Deployment: {'Loaded' if sched_dep else 'Idle'}"
            if sched_running
            else ("Standby (no active algo deployment)" if sched is not None else "Not initialized")
        ),
    })

    tm = getattr(app.state, "token_manager", None)
    orch = getattr(app.state, "orchestrator", None)
    orch_clients = getattr(orch, "clients", []) if orch else []
    auth_ok_count = 0
    for c in orch_clients:
        a = getattr(c, "is_authenticated", False)
        if a() if callable(a) else bool(a):
            auth_ok_count += 1
    services.append({
        "name": "TokenManager & Vault Auth",
        "kind": "Session & Crypto Engine",
        "status": "running" if tm is not None else "stopped",
        "detail": f"{auth_ok_count}/{len(orch_clients)} broker session(s) authenticated",
    })

    services.append({
        "name": "MultiBrokerOrchestrator",
        "kind": "Portfolio & Order Sync",
        "status": "running" if orch is not None else "stopped",
        "detail": f"{len(orch_clients)} broker adapter(s) registered",
    })

    sor = getattr(app.state, "smart_order_router", None)
    services.append({
        "name": "SmartOrderRouter (SOR)",
        "kind": "Execution Dispatcher",
        "status": "running" if sor is not None else "stopped",
        "detail": "Multi-leg & pro-rata order routing ready" if sor is not None else "Offline",
    })

    rm = getattr(app.state, "risk_manager", None)
    we = getattr(app.state, "wealth_engine", None)
    services.append({
        "name": "RiskManager & WealthEngine",
        "kind": "Guardrail & Analytics Core",
        "status": "running" if (rm is not None and we is not None) else "degraded",
        "detail": "Margin guardrails & wealth analytics online" if (rm and we) else "Partial initialization",
    })

    try:
        from orchestrator.universe_backtest_manager import universe_backtest_manager
        ubm_task = getattr(universe_backtest_manager, "_bg_task", None)
        ubm_active = bool(ubm_task and not ubm_task.done())
        services.append({
            "name": "UniverseBacktestManager",
            "kind": "Background Batch Worker",
            "status": "running" if ubm_active else "standby",
            "detail": "Batch backtest job running" if ubm_active else "Idle — ready for universe scans",
        })
    except Exception:
        pass

    def _probe_frontend():
        if os.getenv("VAULTRA_ANDROID") == "1":
            return {
                "name": "Android Capacitor WebView",
                "kind": "On-Device SPA Runtime",
                "status": "running",
                "detail": "Embedded offline bundle • 127.0.0.1:8001 loopback",
            }
        ports = frontend_ports or [5174, 5173, 4173, 5175]
        for port in ports:
            try:
                req = urllib.request.Request(f"http://127.0.0.1:{port}/", method="HEAD")
                with urllib.request.urlopen(req, timeout=0.4) as resp:
                    if resp.status >= 400:
                        continue
                    mode_tag = "Vite Dev Server"
                    try:
                        hmr_req = urllib.request.Request(f"http://127.0.0.1:{port}/@vite/client", method="HEAD")
                        with urllib.request.urlopen(hmr_req, timeout=0.25) as hmr_resp:
                            if hmr_resp.status >= 400:
                                mode_tag = "SPA Server"
                    except Exception:
                        mode_tag = "SPA Static / Preview"
                    return {
                        "name": "Vite Frontend Server",
                        "kind": "SPA UI Server",
                        "status": "running",
                        "detail": f"Port {port} • {mode_tag} • HTTP {resp.status}",
                    }
            except Exception:
                continue
        dist_index = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "frontend", "dist", "index.html")
        )
        mode_note = "dist bundle ready" if os.path.exists(dist_index) else "no local server active"
        checked_label = ", ".join(f":{p}" for p in ports[:3])
        return {
            "name": "Vite Frontend Server",
            "kind": "SPA UI Server",
            "status": "standby",
            "detail": f"Dev server not detected on {checked_label} ({mode_note})",
        }

    # 3. Local SQLite storage & cache checks
    def _check_databases():
        dbs = []
        import state_db
        s_path = os.path.abspath(state_db.STATE_DB_PATH)
        t0 = time.perf_counter()
        try:
            with sqlite3.connect(s_path, timeout=3.0) as conn:
                conn.execute("SELECT 1").fetchone()
                jmode = conn.execute("PRAGMA journal_mode").fetchone()[0]
            dbs.append({
                "name": "vaultra_state.db",
                "status": "ok",
                "size_kb": round(os.path.getsize(s_path) / 1024, 1) if os.path.exists(s_path) else 0.0,
                "detail": f"Journal: {str(jmode).upper()}",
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
                    "detail": "NSE/BSE Master Synced",
                    "latency_ms": round((time.perf_counter() - t1) * 1000, 1),
                })
            except Exception as e:
                dbs.append({"name": "instruments.db", "status": "error", "error": str(e), "latency_ms": 0.0})
        else:
            dbs.append({"name": "instruments.db", "status": "unavailable", "error": "Not synced", "latency_ms": 0.0})

        logo_dir = os.path.join(os.path.dirname(__file__), "data", "logo_cache")
        t2 = time.perf_counter()
        if os.path.isdir(logo_dir):
            files = [f for f in os.listdir(logo_dir) if not f.startswith(".")]
            total_kb = round(sum(os.path.getsize(os.path.join(logo_dir, f)) for f in files) / 1024, 1)
            dbs.append({
                "name": "logo_cache (Disk Proxy)",
                "status": "ok",
                "rows": len(files),
                "size_kb": total_kb,
                "detail": f"{len(files)} cached logos • {total_kb} KB",
                "latency_ms": round((time.perf_counter() - t2) * 1000, 1),
            })
        return dbs

    # 4. SOC Security & Crypto Posture Checks
    def _check_security():
        checks = []
        key_path = os.path.expanduser("~/.omnitrader_key")
        if os.path.exists(key_path):
            mode = stat.S_IMODE(os.stat(key_path).st_mode)
            strict_ok = (mode & 0o077) == 0
            checks.append({
                "name": "Fernet Master Key",
                "status": "pass" if strict_ok else "warn",
                "detail": f"~/.omnitrader_key • Mode {oct(mode)} ({'Owner-only 0o600' if strict_ok else 'Over-permissive'})",
            })
        else:
            checks.append({
                "name": "Fernet Master Key",
                "status": "warn",
                "detail": "~/.omnitrader_key not found on disk",
            })

        acct_path = os.path.expanduser("~/.omnitrader_accounts.json")
        if os.path.exists(acct_path):
            mode = stat.S_IMODE(os.stat(acct_path).st_mode)
            strict_ok = (mode & 0o077) == 0
            checks.append({
                "name": "Encrypted Vault Store",
                "status": "pass" if strict_ok else "warn",
                "detail": f"~/.omnitrader_accounts.json • Mode {oct(mode)} • AES-128 + HMAC",
            })
        else:
            checks.append({
                "name": "Encrypted Vault Store",
                "status": "info",
                "detail": "No encrypted accounts file present yet",
            })

        try:
            import certifi
            ca_ok = os.path.exists(certifi.where())
            checks.append({
                "name": "TLS CA Bundle",
                "status": "pass" if ca_ok else "warn",
                "detail": "certifi root CA bundle verified" if ca_ok else "CA bundle missing",
            })
        except Exception:
            checks.append({"name": "TLS CA Bundle", "status": "warn", "detail": "certifi unavailable"})

        checks.append({
            "name": "CORS Origin Guard",
            "status": "pass",
            "detail": "Restricted to localhost, 127.0.0.1 & RFC1918 LAN",
        })
        return checks

    # 5. Broker Vault Channels
    brokers_info = []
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

    # 6. Third-party & Exchange Data Channels (run in parallel threads)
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
            px = 0.0
            if os.environ.get("VAULTRA_ANDROID") != "1":
                try:
                    import yfinance as yf
                    px = float(yf.Ticker("^NSEI").fast_info.last_price or 0.0)
                except Exception:
                    px = 0.0
            if px <= 0:
                from market_data.historical import fetch_yahoo_v8_quotes
                v8_nsei = fetch_yahoo_v8_quotes({"^NSEI": "^NSEI"}).get("^NSEI") or {}
                px = float(v8_nsei.get("ltp") or 0.0)
            if px <= 0 and os.environ.get("VAULTRA_ANDROID") == "1":
                try:
                    import yfinance as yf
                    px = float(yf.Ticker("^NSEI").fast_info.last_price or 0.0)
                except Exception:
                    px = 0.0
            return {
                "name": "Yahoo Finance OHLCV",
                "provider": "yfinance",
                "status": "ok" if px > 0 else "degraded",
                "detail": f"NIFTY spot {px:,.2f}" if px > 0 else "No price",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as e:
            return {"name": "Yahoo Finance OHLCV", "provider": "yfinance", "status": "error", "detail": str(e), "latency_ms": round((time.perf_counter() - t0) * 1000, 1)}

    fe_svc, databases, security_checks, c_nse, c_oc, c_ni, c_amfi, c_fs, c_yf = await asyncio.gather(
        asyncio.to_thread(_probe_frontend),
        asyncio.to_thread(_check_databases),
        asyncio.to_thread(_check_security),
        asyncio.to_thread(_probe_nse_indices),
        asyncio.to_thread(_probe_nse_oc),
        asyncio.to_thread(_probe_niftyindices),
        asyncio.to_thread(_probe_amfi),
        asyncio.to_thread(_probe_factsheet),
        asyncio.to_thread(_probe_yfinance),
    )
    services.append(fe_svc)

    channels: list[Any] = [c_nse, c_oc, c_ni, c_amfi, c_fs, c_yf]

    # 7. Real-time NOC/SOC Incident Synthesis (derived strictly from live probes)
    incidents: list[dict[str, str]] = []
    for b in brokers_info:
        if b["status"] != "connected":
            incidents.append({
                "severity": "warning",
                "subsystem": "Broker Vault",
                "title": f"Session disconnected: {b['account_id']}",
                "detail": f"{b['broker']} ({b['user_id'] or 'N/A'}) token expired or unauthenticated. Re-authenticate in Broker Accounts.",
            })
    for ch in channels:
        if ch["status"] != "ok":
            incidents.append({
                "severity": "critical" if ch["status"] == "error" else "warning",
                "subsystem": "Data Feed",
                "title": f"{ch['name']} {ch['status'].upper()}",
                "detail": ch["detail"],
            })
    for db in databases:
        if db["status"] != "ok":
            incidents.append({
                "severity": "critical",
                "subsystem": "Persistence",
                "title": f"{db['name']} {db['status'].upper()}",
                "detail": db.get("error", "Database check failed"),
            })
    for sec in security_checks:
        if sec["status"] == "warn":
            incidents.append({
                "severity": "warning",
                "subsystem": "SOC Security",
                "title": f"{sec['name']} attention required",
                "detail": sec["detail"],
            })

    ok_channels = sum(1 for c in channels if c["status"] == "ok")
    has_critical = any(i["severity"] == "critical" for i in incidents)
    overall_status = "down" if ok_channels == 0 else ("degraded" if (has_critical or ok_channels < len(channels) or len(incidents) > 0) else "healthy")

    payload = {
        "status": overall_status,
        "checked_at": datetime.datetime.now().isoformat(),
        "total_probe_ms": round((time.perf_counter() - t_start) * 1000, 1),
        "api_routes_count": routers_mounted,
        "process": process_info,
        "services": services,
        "security": security_checks,
        "databases": databases,
        "brokers": brokers_info,
        "channels": channels,
        "incidents": incidents,
    }
    _DIAG_CACHE = (_time.monotonic(), payload)
    return payload
