"""Embedded on-device FastAPI/Uvicorn bootstrapper for Capacitor Android."""
from __future__ import annotations

import asyncio
import logging
import os
import socket
import sys
import threading
from pathlib import Path

log = logging.getLogger("vaultra.android")

_START_LOCK = threading.Lock()
_STARTED = False
_READY = False
_LAST_ERROR: str = ""
_SERVER_THREAD: threading.Thread | None = None


def _is_port_open(port: int = 8001) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.15):
            return True
    except OSError:
        return False


def start_server(files_dir_str: str, backend_dir_str: str, port: int = 8001) -> str:
    """Configure writable Android paths & launch local FastAPI Uvicorn server on 127.0.0.1:8001."""
    global _STARTED, _READY, _LAST_ERROR, _SERVER_THREAD

    with _START_LOCK:
        if _STARTED and (_READY or (_SERVER_THREAD is not None and _SERVER_THREAD.is_alive())):
            return "running"
        _STARTED = True
        _LAST_ERROR = ""

    def _run_loop() -> None:
        global _READY, _LAST_ERROR
        try:
            files_dir = Path(files_dir_str)
            backend_dir = Path(backend_dir_str)

            # Configure sandbox paths & SSL root certificates BEFORE importing backend modules
            os.environ["HOME"] = str(files_dir)
            os.environ["VAULTRA_ANDROID"] = "1"
            os.environ["FAST_ANYTHING_DISABLE"] = "1"
            os.environ.setdefault("DEV_MODE", "False")
            os.environ["MARKET_LAB_DATA_DIR"] = str(backend_dir / "market_lab_data")
            os.environ["STATE_DB_PATH"] = str(backend_dir / "data" / "vaultra_state.db")

            try:
                import certifi

                ca_path = certifi.where()
                os.environ.setdefault("SSL_CERT_FILE", ca_path)
                os.environ.setdefault("REQUESTS_CA_BUNDLE", ca_path)
            except Exception:
                pass

            import time as _time
            t0 = _time.monotonic()
            backend_str = str(backend_dir)
            if backend_str not in sys.path:
                sys.path.insert(0, backend_str)
            os.chdir(backend_str)

            log.warning("[VaultraAndroid] Importing embedded FastAPI runtime...")
            import main as vaultra_main
            import uvicorn
            log.warning(
                "[VaultraAndroid] Loaded %d routes in %.2fs",
                len(getattr(vaultra_main.app, "routes", [])),
                _time.monotonic() - t0,
            )

            if _is_port_open(port):
                _READY = True
                return

            config = uvicorn.Config(
                vaultra_main.app,
                host="127.0.0.1",
                port=port,
                log_level="warning",
                access_log=False,
                lifespan="on",
            )
            server = uvicorn.Server(config)
            # Uvicorn cannot register OS signal handlers off the main interpreter thread
            server.install_signal_handlers = lambda: None  # type: ignore[method-assign]

            async def _serve() -> None:
                global _READY
                loop = asyncio.get_running_loop()

                def _poll_startup() -> None:
                    global _READY
                    if getattr(server, "started", False):
                        _READY = True
                        log.warning(
                            "[VaultraAndroid] Embedded FastAPI READY on 127.0.0.1:%d in %.2fs",
                            port,
                            _time.monotonic() - t0,
                        )
                    else:
                        loop.call_later(0.1, _poll_startup)

                loop.call_later(0.1, _poll_startup)
                await server.serve()

            asyncio.run(_serve())
        except Exception as exc:
            _LAST_ERROR = f"{type(exc).__name__}: {exc}"
            log.exception("Failed to run embedded Vaultra server: %s", _LAST_ERROR)

    _SERVER_THREAD = threading.Thread(target=_run_loop, name="VaultraFastAPI", daemon=True)
    _SERVER_THREAD.start()
    return "starting"


def get_status() -> str:
    if _LAST_ERROR:
        return f"error:{_LAST_ERROR}"
    return "ready" if _READY else "starting"
