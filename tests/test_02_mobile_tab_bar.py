"""
Regression test verifying the mobile bottom navigation bar (.mobile-tab-bar)
stays permanently fixed flush to the bottom edge of mobile viewports.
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


class TestMobileTabBarFixedBottom(unittest.TestCase):
    def test_mobile_nav_bar_fixed_to_bottom_and_stays_visible_on_scroll(self) -> None:
        port = _free_port()
        proc = subprocess.Popen(
            ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            # Wait briefly for vite preview port
            deadline = time.time() + 10.0
            while time.time() < deadline:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    if s.connect_ex(("127.0.0.1", port)) == 0:
                        break
                time.sleep(0.15)

            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    viewport={"width": 390, "height": 844},
                    is_mobile=True,
                    has_touch=True,
                )
                page = context.new_page()
                page._console_errors = []
                page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: page._console_errors.append(str(e)))

                page.goto(f"http://127.0.0.1:{port}/", wait_until="domcontentloaded", timeout=30000)
                nav = page.locator("nav.mobile-tab-bar")
                nav.wait_for(state="visible", timeout=15000)

                def inspect_nav():
                    return page.evaluate("""() => {
                        const nav = document.querySelector('nav.mobile-tab-bar');
                        const appLayout = document.querySelector('.app-layout');
                        const cs = nav ? getComputedStyle(nav) : null;
                        const rect = nav ? nav.getBoundingClientRect() : null;
                        return {
                            insideAppLayout: !!(appLayout && nav && appLayout.contains(nav)),
                            position: cs ? cs.position : null,
                            opacity: cs ? cs.opacity : null,
                            transform: cs ? cs.transform : null,
                            rect: rect ? { left: rect.left, right: rect.right, bottom: rect.bottom, height: rect.height, width: rect.width } : null,
                            vw: window.innerWidth,
                            vh: window.innerHeight,
                        };
                    }""")

                before = inspect_nav()
                self.assertFalse(before["insideAppLayout"], "MobileTabBar should render outside .app-layout")
                self.assertEqual(before["position"], "fixed")
                self.assertEqual(before["opacity"], "1")
                self.assertAlmostEqual(before["rect"]["bottom"], before["vh"], delta=1.0)
                self.assertAlmostEqual(before["rect"]["left"], 0.0, delta=1.0)
                self.assertAlmostEqual(before["rect"]["right"], before["vw"], delta=1.0)

                # Scroll main container and window downward and confirm navbar remains fixed & visible
                page.evaluate("""() => {
                    const main = document.querySelector('.main-content');
                    if (main) main.scrollTop = 500;
                    window.scrollTo(0, 500);
                }""")
                page.wait_for_timeout(300)

                after = inspect_nav()
                self.assertEqual(after["opacity"], "1")
                self.assertEqual(after["transform"], "none")
                self.assertAlmostEqual(after["rect"]["bottom"], after["vh"], delta=1.0)

                page.screenshot(path=str(ROOT_DIR / "tests" / "screenshots" / "mobile_nav_fixed_after.png"))
                assert_no_critical_errors(page)

                context.close()
                browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
