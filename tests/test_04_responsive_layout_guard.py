"""
Regression test verifying responsive layout stability across mobile, tablet, and desktop
viewports on key routes without horizontal overflow, card clipping, or squashed headers.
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

RESPONSIVE_MATRIX = [
    ("mobile_375", {"width": 375, "height": 812}, ["/portfolio/analyzer", "/mf/profiles", "/vaults/accounting/ledger"]),
    ("mobile_390", {"width": 390, "height": 844}, ["/mf/overlap", "/mf/sips", "/vaults/accounting/dividends"]),
    ("tablet_820", {"width": 820, "height": 1024}, ["/trading", "/mf/sips", "/portfolio/positions"]),
    ("desktop_1280", {"width": 1280, "height": 800}, ["/vaults/accounting/schedule112a", "/vaults/risk"]),
]

JS_CHECK = """() => {
  const vw = window.innerWidth;
  const docOver = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const main = document.querySelector('.main-content');
  const mainOver = main ? (main.scrollWidth - main.clientWidth) : 0;
  const clipped = [];
  for (const el of document.querySelectorAll('.fa-hero-card, .mf-overlap-card, .sim-panel-card, .vault-state-card, .glass-card')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const st = getComputedStyle(el);
    if ((st.overflowX === 'hidden' || st.overflowX === 'clip') && el.scrollWidth - el.clientWidth > 8) {
      clipped.push({ cls: (el.className || '').toString().slice(0, 50), cw: el.clientWidth, sw: el.scrollWidth });
    }
  }
  const hTitle = document.querySelector('.header-page-title');
  const titleSquashed = !!(hTitle && hTitle.getBoundingClientRect().width > 0 && hTitle.getBoundingClientRect().width < 32 && hTitle.scrollWidth > hTitle.getBoundingClientRect().width + 6);
  const subSquashed = [...document.querySelectorAll('.header-subview-label')].some(
    s => getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().width > 0 && s.getBoundingClientRect().width < 28 && s.scrollWidth > s.getBoundingClientRect().width + 8
  );
  return { vw, docOver, mainOver, clipped, titleSquashed, subSquashed };
}"""


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class TestResponsiveLayoutGuard(unittest.TestCase):
    def test_key_routes_zero_overflow_and_clipping_across_viewports(self) -> None:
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
                for vp_name, vp, routes in RESPONSIVE_MATRIX:
                    ctx = browser.new_context(viewport=vp)
                    page = ctx.new_page()
                    page._console_errors = []
                    page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
                    page.on("pageerror", lambda e: page._console_errors.append(str(e)))
                    page.add_init_script("localStorage.setItem('vaultra_session_banner_minimized', 'true');")

                    for route in routes:
                        page.goto(f"http://127.0.0.1:{port}{route}", wait_until="domcontentloaded", timeout=20000)
                        for _ in range(25):
                            if page.locator(".loading-state-card").count() == 0:
                                break
                            page.wait_for_timeout(120)
                        page.wait_for_timeout(350)
                        metrics = page.evaluate(JS_CHECK)
                        self.assertLessEqual(metrics["docOver"], 3, f"{vp_name} {route}: docOver={metrics['docOver']}")
                        self.assertLessEqual(metrics["mainOver"], 4, f"{vp_name} {route}: mainOver={metrics['mainOver']}")
                        self.assertEqual(metrics["clipped"], [], f"{vp_name} {route}: clipped={metrics['clipped']}")
                        self.assertFalse(metrics["titleSquashed"], f"{vp_name} {route}: header title squashed")
                        self.assertFalse(metrics["subSquashed"], f"{vp_name} {route}: header subview squashed")

                    assert_no_critical_errors(page)
                    ctx.close()
                browser.close()
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
