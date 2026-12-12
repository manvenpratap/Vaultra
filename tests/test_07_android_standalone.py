"""Regression tests for 100% standalone on-device Android FastAPI packaging & lazy boot invariants."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
ANDROID_DIR = FRONTEND_DIR / "android"


class TestAndroidStandaloneArchitecture(unittest.TestCase):
    """Verify embedded Android runtime bundle, Gradle Chaquopy config, Python 3.10 compat & loopback routing."""

    def test_01_sync_android_backend_excludes_secrets_and_packs_runtime(self):
        script_path = ROOT_DIR / "scripts" / "sync_android_backend.py"
        self.assertTrue(script_path.is_file(), f"Missing {script_path}")

        res = subprocess.run(
            [sys.executable, str(script_path)],
            cwd=str(ROOT_DIR),
            capture_output=True,
            text=True,
            check=True,
        )
        assets_dir = ANDROID_DIR / "app" / "src" / "main" / "assets"
        zip_path = assets_dir / "vaultra_backend.zip"
        manifest_path = assets_dir / "vaultra_backend.manifest.json"
        self.assertTrue(zip_path.is_file(), "vaultra_backend.zip was not produced")
        self.assertTrue(manifest_path.is_file(), "vaultra_backend.manifest.json was not produced")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertGreater(manifest.get("file_count", 0), 100)

        with zipfile.ZipFile(zip_path, "r") as zf:
            names = set(zf.namelist())

        for required in (
            "main.py",
            "config.py",
            "state_db.py",
            "api/__init__.py",
            "auth/token_manager.py",
            "auth/security_guards.py",
            "brokers/zerodha.py",
            "brokers/upstox.py",
            "kite_ext/session.py",
            "market_data/historical.py",
            "orchestrator/__init__.py",
            "data/EQUITY_L.csv",
            "data/algo_portfolio_dataset.json",
            "market_lab_data/classification.json",
            "market_lab_data/swing_summary.json",
        ):
            self.assertIn(required, names, f"Missing required runtime asset in zip: {required} ({res.stdout})")

        forbidden_markers = (".omnitrader_", ".env", "vaultra_state.db", "ohlcv_cache.db", "__pycache__", "/venv/", ".pyc")
        for member in names:
            for forbidden in forbidden_markers:
                self.assertNotIn(forbidden, member, f"Forbidden secret/cache file packed in Android asset zip: {member}")

    def test_02_chaquopy_gradle_java_and_python_runner_contracts(self):
        root_gradle = (ANDROID_DIR / "build.gradle").read_text(encoding="utf-8")
        app_gradle = (ANDROID_DIR / "app" / "build.gradle").read_text(encoding="utf-8")
        self.assertIn("com.chaquo.python", root_gradle)
        self.assertIn("com.chaquo.python", app_gradle)
        self.assertIn("syncVaultraBackend", app_gradle)
        self.assertIn("sync_android_backend.py", app_gradle)
        for pkg in ("fastapi==", "uvicorn==", "pydantic==", "cryptography==", "numpy==", "pandas==", "scipy==", "scikit-learn=="):
            self.assertIn(pkg, app_gradle, f"Missing Chaquopy pip dependency: {pkg}")

        java_server = (ANDROID_DIR / "app" / "src" / "main" / "java" / "com" / "multitrader" / "app" / "VaultraLocalServer.java").read_text(encoding="utf-8")
        self.assertIn("vaultra_backend.zip", java_server)
        self.assertIn("canonical", java_server.lower())  # Zip-Slip path traversal guard
        self.assertIn("vaultra_state.db", java_server)   # DB preservation on APK upgrades
        self.assertIn("vaultra_android_runner", java_server)

        py_runner = (ANDROID_DIR / "app" / "src" / "main" / "python" / "vaultra_android_runner.py").read_text(encoding="utf-8")
        self.assertIn("VAULTRA_ANDROID", py_runner)
        self.assertIn("FAST_ANYTHING_DISABLE", py_runner)
        self.assertIn("127.0.0.1", py_runner)
        self.assertIn("install_signal_handlers", py_runner)

    def test_03_backend_python310_and_pydantic_v1_compat(self):
        # Ensure dual Pydantic v1/v2 model dump compatibility across API routers
        for py_file in (BACKEND_DIR / "api").glob("*.py"):
            text = py_file.read_text(encoding="utf-8")
            for lineno, line in enumerate(text.splitlines(), 1):
                if ".model_dump(" in line:
                    self.assertIn(
                        "hasattr(",
                        line,
                        f"Unsafe bare .model_dump() without Pydantic v1 fallback in {py_file.name}:{lineno}",
                    )

        # If host python3.10 is present, compile all runtime modules cleanly on Python 3.10
        py310 = "/opt/homebrew/bin/python3.10"
        if os.path.exists(py310):
            subprocess.run(
                [
                    py310,
                    "-m",
                    "compileall",
                    "-q",
                    str(BACKEND_DIR / "main.py"),
                    str(BACKEND_DIR / "api"),
                    str(BACKEND_DIR / "auth"),
                    str(BACKEND_DIR / "brokers"),
                    str(BACKEND_DIR / "kite_ext"),
                    str(BACKEND_DIR / "market_data"),
                    str(BACKEND_DIR / "orchestrator"),
                ],
                check=True,
            )

    def test_04_frontend_android_standalone_loopback_routing(self):
        api_ts = (FRONTEND_DIR / "src" / "utils" / "api.ts").read_text(encoding="utf-8")
        ws_ts = (FRONTEND_DIR / "src" / "utils" / "websocket.ts").read_text(encoding="utf-8")
        self.assertIn("isAndroidStandaloneMode", api_ts)
        self.assertIn("waitForNativeBackendReady", api_ts)
        self.assertIn("isAndroidBackendReady", api_ts)
        self.assertIn("http://127.0.0.1:8001/api", api_ts)
        self.assertIn("vaultra_remote_sync_enabled", api_ts)
        self.assertIn("ws://127.0.0.1:8001/ws", ws_ts)

    def test_05_lazy_orchestrator_and_yahoo_v8_helper(self):
        probe_code = """
import sys
sys.path.insert(0, %r)
import orchestrator
from orchestrator import MultiBrokerOrchestrator
assert MultiBrokerOrchestrator is not None
heavy_loaded = [m for m in ('scipy', 'sklearn', 'statsmodels') if m in sys.modules]
assert not heavy_loaded, f'Heavy ML libs loaded eagerly: {heavy_loaded}'
assert len(orchestrator.STATUTORY_SIEVE_CATALOG) == 36
assert orchestrator.get_orchestrator_summary()['total_statutory_modules'] == 36
from market_data.historical import fetch_yahoo_v8_chart_df, fetch_yahoo_v8_quotes
assert callable(fetch_yahoo_v8_chart_df) and callable(fetch_yahoo_v8_quotes)
""" % str(BACKEND_DIR)
        subprocess.run([sys.executable, "-c", probe_code], check=True)


if __name__ == "__main__":
    unittest.main()
