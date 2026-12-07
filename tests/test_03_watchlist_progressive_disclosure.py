"""
Regression test verifying progressive disclosure in WatchlistManager:
- Category pills, multi-row watchlist switcher, filter search box, view mode toggles,
  sort selector, and list utility actions are hidden by default so symbol rows
  receive maximum above-the-fold vertical space.
- Clicking the watchlist switcher reveals category/list controls and dismisses cleanly.
- Clicking the Filters button reveals search/view/sort/utility controls, tracks active
  non-default states via badge & quiet reset strip, and dismisses cleanly on Escape
  or outside click.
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


class TestWatchlistProgressiveDisclosure(unittest.TestCase):
    def test_watchlist_filters_and_settings_collapsed_by_default_and_reveal_on_demand(self) -> None:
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

                page.goto(f"http://127.0.0.1:{port}/trading/popout/watchlist", wait_until="domcontentloaded", timeout=30000)
                page.wait_for_selector(".watchlist-manager-card", timeout=15000)
                page.wait_for_timeout(400)

                # Compact default header: drawers collapsed
                self.assertEqual(page.locator(".wl-lists-panel").count(), 0)
                self.assertEqual(page.locator(".wl-settings-panel").count(), 0)
                self.assertEqual(page.locator(".wl-toolbar").count(), 0)
                header_box = page.locator(".wl-header").bounding_box()
                self.assertIsNotNone(header_box)
                self.assertLess(header_box["height"], 100.0)

                # Switcher reveals category pills & list drawer; Escape dismisses
                page.click(".wl-list-switcher-btn")
                page.wait_for_selector(".wl-lists-panel", timeout=5000)
                self.assertEqual(page.locator(".wl-category-pills .wl-cat-btn").count(), 5)
                page.keyboard.press("Escape")
                page.wait_for_timeout(150)
                self.assertEqual(page.locator(".wl-lists-panel").count(), 0)

                # Filters button reveals search, view modes, sort selector & actions
                page.click(".wl-settings-toggle-btn")
                page.wait_for_selector(".wl-settings-panel", timeout=5000)
                self.assertTrue(page.locator(".wl-search-box input").is_visible())
                self.assertEqual(page.locator(".wl-view-btn").count(), 4)
                self.assertTrue(page.locator(".wl-sort-select").is_visible())

                # Select non-default 52W view mode, dismiss panel -> active count & strip appear
                page.click("button.wl-view-btn:has-text('52W')")
                page.keyboard.press("Escape")
                page.wait_for_timeout(150)
                self.assertEqual(page.locator(".wl-settings-panel").count(), 0)
                self.assertEqual(page.locator(".wl-active-count-badge").inner_text().strip(), "1")
                self.assertTrue(page.locator(".wl-active-summary-strip").is_visible())

                # Quiet reset clears active filter strip
                page.click(".wl-active-reset-link")
                page.wait_for_timeout(150)
                self.assertEqual(page.locator(".wl-active-summary-strip").count(), 0)

                assert_no_critical_errors(page)
                context.close()
                browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
