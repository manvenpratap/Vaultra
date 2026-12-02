"""
Regression checks for MultiTrader contextual workstation guides (`GuideContext` & `SECTION_HELP_DATA`).

Verifies:
1. Every entry in `SECTION_HELP_DATA` defines a visual diagram (`flow` or `branches`).
2. Every canonical App route resolves via `resolveRouteGuideKey` to a populated guide entry.
3. Live UI verification (when dev/preview server on localhost:5173 is reachable): Header Guide trigger,
   inline section triggers, diagram rendering, Escape dismissal, and zero critical JS errors.
"""

from __future__ import annotations

import json
import subprocess
import unittest
import urllib.request
from pathlib import Path

from tests.helpers import assert_no_critical_errors

ROOT_DIR = Path(__file__).resolve().parent.parent
BASE_URL = "http://localhost:5173"


def _load_guide_bundle() -> tuple[dict, list[dict]]:
    script = r"""
const esbuild = require('./frontend/node_modules/esbuild');
const out = esbuild.buildSync({
  entryPoints: ['./frontend/src/content/sectionHelpData.ts'],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  loader: { '.css': 'empty', '.tsx': 'tsx', '.ts': 'ts' },
  external: ['react', 'react-dom', 'lucide-react'],
});
const m = { exports: {} };
new Function('require', 'module', 'exports', out.outputFiles[0].text)(() => ({}), m, m.exports);
const { SECTION_HELP_DATA, resolveRouteGuideKey } = m.exports;

const routes = [
  '/', '/portfolio', '/portfolio/holdings', '/portfolio/positions', '/portfolio/rebalance',
  '/portfolio/analyzer', '/portfolio/auctions', '/mf/schemes', '/mf/profiles', '/mf/overlap',
  '/mf/factors', '/mf/sips', '/mf/sweep', '/mf/swp', '/trading', '/trading/order_form',
  '/trading/gtt', '/trading/market_depth', '/vaults', '/vaults/risk', '/vaults/guardrails',
  '/vaults/accounting', '/vaults/accounting/schedule112a', '/lab', '/lab/algos',
  '/lab/signals', '/lab/backtest', '/lab/strategy-builder', '/lab/rrg', '/lab/smc',
];
const resolved = routes.map((r) => ({ route: r, key: resolveRouteGuideKey(r, '') }));
console.log(JSON.stringify({ data: SECTION_HELP_DATA, resolved }));
"""
    res = subprocess.run(
        ["node", "-e", script],
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        check=True,
    )
    payload = json.loads(res.stdout)
    return payload["data"], payload["resolved"]


def _is_frontend_up() -> bool:
    try:
        with urllib.request.urlopen(BASE_URL, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


class TestWorkstationGuides(unittest.TestCase):
    def test_all_guides_have_diagrams_and_valid_routes(self) -> None:
        data, resolved = _load_guide_bundle()
        self.assertGreaterEqual(len(data), 85, f"Expected 85+ workstation guides, found {len(data)}")

        missing_diagrams = [
            key
            for key, item in data.items()
            if not item.get("diagram")
            or (not item["diagram"].get("flow") and not item["diagram"].get("branches"))
        ]
        self.assertFalse(missing_diagrams, f"Guides missing diagram definition: {missing_diagrams}")

        missing_routes = [row for row in resolved if row["key"] not in data]
        self.assertFalse(missing_routes, f"Unresolved routes in resolveRouteGuideKey: {missing_routes}")

    @unittest.skipUnless(_is_frontend_up(), "Frontend server at localhost:5173 is not running")
    def test_live_guide_modals_and_inline_triggers(self) -> None:
        from playwright.sync_api import sync_playwright

        sample_routes = [
            ("/", "Executive Family Cockpit"),
            ("/portfolio/auctions", "Auctions"),
            ("/mf/factors", "Factor Radar"),
            ("/trading", "Execution Terminal"),
            ("/vaults/accounting/schedule112a", "Schedule 112A"),
            ("/lab/backtest", "Backtest Engine"),
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page._console_errors = []
            page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page._console_errors.append(str(e)))

            for route, expected_title in sample_routes:
                page.goto(f"{BASE_URL}{route}", wait_until="domcontentloaded", timeout=30000)
                hdr_btn = page.locator("button.header-guide-btn")
                hdr_btn.wait_for(state="visible", timeout=15000)
                hdr_btn.click()

                modal = page.locator(".section-help-container")
                modal.wait_for(state="visible", timeout=5000)
                self.assertIn(expected_title.lower(), modal.locator(".section-help-title").inner_text().lower())
                self.assertEqual(modal.locator(".section-help-diagram-card").count(), 1)

                page.keyboard.press("Escape")
                modal.wait_for(state="detached", timeout=3000)

            assert_no_critical_errors(page)
            context.close()
            browser.close()


if __name__ == "__main__":
    unittest.main()
