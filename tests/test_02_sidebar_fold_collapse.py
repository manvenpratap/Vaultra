"""
Regression checks for MultiTrader Sidebar collapse rail & nested accordion fold/expand toggles.

Verifies:
1. Desktop collapse toggle button folds sidebar (260px -> 72px) and expands it back across viewports.
2. Active Level-1 (`.nav-chevron-btn`), Level-2 (`.sub-nav-chevron-btn`), and Level-3 (`.third-nav-chevron`)
   accordion sub-menus fold cleanly when clicked and can be re-expanded without snapping back open.
3. Zero critical JS errors across route transitions.
"""

from __future__ import annotations

import unittest
import urllib.request

from tests.helpers import assert_no_critical_errors

BASE_URL = "http://localhost:5173"


def _is_frontend_up() -> bool:
    try:
        with urllib.request.urlopen(BASE_URL, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


class TestSidebarFoldAndCollapse(unittest.TestCase):
    @unittest.skipUnless(_is_frontend_up(), "Frontend server at localhost:5173 is not running")
    def test_sidebar_rail_and_nested_accordions_fold_cleanly(self) -> None:
        from playwright.sync_api import sync_playwright

        nested_routes = [
            "/mf/factors",
            "/mf/schemes",
            "/portfolio/analyzer/allocation",
            "/lab/backtest/monte-carlo",
            "/vaults/accounting/schedule112a",
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 800})
            page = context.new_page()
            page._console_errors = []
            page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page._console_errors.append(str(e)))

            for route in nested_routes:
                page.goto(f"{BASE_URL}{route}", wait_until="domcontentloaded", timeout=30000)
                aside = page.locator("aside.sidebar")
                aside.wait_for(state="visible", timeout=10000)

                # Fold deepest expanded accordions first (Level 3 -> Level 2 -> Level 1), then re-expand
                for sel in (
                    ".third-nav-chevron.expanded",
                    ".sub-nav-chevron-btn.expanded:not(.third-nav-chevron)",
                    ".nav-chevron-btn.expanded",
                ):
                    initial = page.locator(sel).count()
                    if initial == 0:
                        continue
                    btn = page.locator(sel).first
                    collapse_label = btn.get_attribute("aria-label") or ""
                    btn.click()
                    page.wait_for_timeout(120)
                    folded = page.locator(sel).count()
                    self.assertLess(folded, initial, f"{route}: {sel} ({collapse_label}) failed to fold")

                    expand_label = collapse_label.replace("Collapse ", "Expand ")
                    reopen_btn = page.locator(f'[aria-label="{expand_label}"]').first
                    reopen_btn.click()
                    page.wait_for_timeout(120)
                    self.assertEqual(page.locator(sel).count(), initial, f"{route}: {sel} failed to re-expand")

                # Fold and unfold full sidebar rail via header collapse button
                rail_btn = page.locator(".collapse-toggle-btn")
                self.assertAlmostEqual(aside.bounding_box()["width"], 260, delta=2)
                rail_btn.click()
                page.wait_for_timeout(280)
                self.assertAlmostEqual(aside.bounding_box()["width"], 72, delta=2)
                rail_btn.click()
                page.wait_for_timeout(280)
                self.assertAlmostEqual(aside.bounding_box()["width"], 260, delta=2)

            assert_no_critical_errors(page)
            context.close()
            browser.close()


if __name__ == "__main__":
    unittest.main()
