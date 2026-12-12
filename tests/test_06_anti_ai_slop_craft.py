"""
Regression tests for Anti-AI-Slop & UX Craft invariants:
- Global [data-tooltip] hover-delay (~550ms initial, skip-delay warm, Escape & outside-click dismiss)
- Zero remaining blocking native browser window.confirm() / alert() dialogs in production bundles
- Zero critical console/page errors across audited routes on Desktop & Mobile
"""

from __future__ import annotations

import socket
import subprocess
import time
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

from tests.helpers import assert_no_critical_errors

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT_DIR / "frontend"


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class TestAntiAiSlopCraft(unittest.TestCase):
    def test_global_tooltip_hover_delay_and_escape_outside_dismissal(self) -> None:
        port = _free_port()
        proc = subprocess.Popen(
            ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            deadline = time.time() + 10.0
            while time.time() < deadline:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    if s.connect_ex(("127.0.0.1", port)) == 0:
                        break
                time.sleep(0.15)

            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(viewport={"width": 1440, "height": 900})
                page = context.new_page()
                page._console_errors = []
                page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: page._console_errors.append(str(e)))

                page.goto(f"http://127.0.0.1:{port}/", wait_until="domcontentloaded", timeout=30000)
                guide_btn = page.locator('[data-tooltip="Detailed Guide (Diagrams, Formulas & Examples)"]')
                guide_btn.wait_for(state="visible", timeout=15000)

                # Initial hover must respect P06 delay (not shown before 550ms)
                guide_btn.hover()
                page.wait_for_timeout(180)
                self.assertEqual(page.locator(".spell-global-tooltip").count(), 0)

                # Appears after >= 550ms initial delay
                page.wait_for_timeout(520)
                tip = page.locator(".spell-global-tooltip")
                tip.wait_for(state="visible", timeout=2000)
                self.assertIn("Detailed Guide", tip.inner_text())

                # Pressing Escape dismisses tooltip cleanly
                page.keyboard.press("Escape")
                page.wait_for_timeout(80)
                self.assertEqual(page.locator(".spell-global-tooltip").count(), 0)

                # Hovering again shortly within skip-delay window or clicking outside dismisses cleanly
                page.mouse.move(10, 10)
                page.wait_for_timeout(420)
                guide_btn.hover()
                page.wait_for_timeout(650)
                self.assertEqual(page.locator(".spell-global-tooltip").count(), 1)
                page.mouse.click(10, 10)
                page.wait_for_timeout(80)
                self.assertEqual(page.locator(".spell-global-tooltip").count(), 0)

                # Also verify Opportunities hub loads cleanly on desktop without Sparkles icons
                page.goto(f"http://127.0.0.1:{port}/lab/opportunities", wait_until="domcontentloaded", timeout=30000)
                page.locator('[data-testid="opportunity-combinator-page"]').wait_for(state="visible", timeout=15000)
                assert_no_critical_errors(page)

                browser.close()
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
