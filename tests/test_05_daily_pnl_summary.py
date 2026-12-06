"""Automated unit, live API, and Playwright visual verification for Daily Gain & Loss Summary."""
from __future__ import annotations

import asyncio
import json
import os
import sys
import unittest
import urllib.request
from pathlib import Path
from typing import Any
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from tests.helpers import assert_no_critical_errors  # noqa: E402
from tests.test_04_visual_playwright_verification import (  # noqa: E402
    BASE_URL,
    IPHONE_UA,
    VISUAL_CONTENT_CHECK_JS,
    _assert_png_visually_painted,
    _is_frontend_up,
    _lock_theme_prefs,
)

DAILY_SHOTS_DIR = REPO_ROOT / "tests" / "screenshots" / "daily_pnl_widget"
API_URL = os.environ.get("MULTITRADER_API_URL", "http://127.0.0.1:8001")


def _is_api_up() -> bool:
    try:
        with urllib.request.urlopen(f"{API_URL}/api/portfolio/summary", timeout=2.5) as resp:
            return resp.status == 200
    except Exception:
        return False


class _StubPortfolioManager:
    pass


class TestDailyPnlSummaryWidget(unittest.TestCase):
    def test_01_daily_pnl_math_and_no_synthetic_fallback(self) -> None:
        """Verify daily P&L math uses verified prior closes and never fabricates returns for unpriced symbols."""
        from orchestrator.portfolio_manager import PortfolioManager

        pm = PortfolioManager(orchestrator=None)

        async def _fake_holdings(account_id=None, force_refresh=False):
            return [
                {
                    "symbol": "INFY",
                    "qty": 10,
                    "avg_price": 1400.0,
                    "current_price": 1650.0,
                    "close_price": 1500.0,
                    "prev_close": 1500.0,
                    "day_change": 150.0,
                    "day_change_pct": 10.0,
                    "pnl": 2500.0,
                    "pnl_pct": 17.86,
                    "broker": "ZERODHA",
                    "account_id": "acc_1",
                },
                {
                    "symbol": "TCS",
                    "qty": 5,
                    "avg_price": 4000.0,
                    "current_price": 3800.0,
                    "close_price": 3900.0,
                    "prev_close": 3900.0,
                    "day_change": -100.0,
                    "day_change_pct": -2.56,
                    "pnl": -1000.0,
                    "pnl_pct": -5.0,
                    "broker": "UPSTOX",
                    "account_id": "acc_2",
                },
                {
                    "symbol": "UNPRICED_SYM",
                    "qty": 20,
                    "avg_price": 100.0,
                    "current_price": 110.0,
                    "close_price": 0.0,
                    "prev_close": 0.0,
                    "day_change": 0.0,
                    "day_change_pct": 0.0,
                    "pnl": 200.0,
                    "pnl_pct": 10.0,
                    "broker": "ZERODHA",
                    "account_id": "acc_1",
                },
            ]

        async def _fake_positions(account_id=None, force_refresh=False):
            return [{"symbol": "NIFTY26DEC24500CE", "pnl": 250.0, "broker": "ZERODHA", "account_id": "acc_1"}]

        async def _fake_mf(account_id=None, force_refresh=False):
            return []

        pm.get_consolidated_holdings = _fake_holdings  # type: ignore[method-assign]
        pm.get_consolidated_positions = _fake_positions  # type: ignore[method-assign]
        pm.get_consolidated_mf_holdings = _fake_mf  # type: ignore[method-assign]

        with patch("api.market._sync_fetch_yf_quotes", return_value={}):
            res = asyncio.run(
                pm.get_daily_pnl_summary(
                    force_refresh=True,
                    account_labels={"acc_1": "Manv", "acc_2": "Upstox"},
                )
            )

        self.assertTrue(res["available"])
        self.assertEqual(res["priced_symbols"], 2)
        self.assertEqual(res["unpriced_symbols"], 1)
        self.assertEqual(res["equity_day_pnl"], 1000.0)  # +1500 (INFY) - 500 (TCS)
        self.assertEqual(res["positions_day_pnl"], 250.0)
        self.assertEqual(res["net_day_pnl"], 1250.0)
        self.assertEqual(res["gross_gains_inr"], 1500.0)
        self.assertEqual(res["gross_losses_inr"], -500.0)
        self.assertEqual(res["top_gainers"][0]["symbol"], "INFY")
        self.assertEqual(res["top_losers"][0]["symbol"], "TCS")
        self.assertNotIn("UNPRICED_SYM", res["symbol_daily"])
        self.assertEqual(len(res["by_vault"]), 2)

    @unittest.skipUnless(_is_api_up(), f"Backend API at {API_URL} is not running")
    def test_02_live_daily_summary_api_contract(self) -> None:
        """Verify live /api/portfolio/daily-summary returns real schema and consistent totals."""
        with urllib.request.urlopen(f"{API_URL}/api/portfolio/daily-summary", timeout=25) as resp:
            self.assertEqual(resp.status, 200)
            data = json.loads(resp.read().decode("utf-8"))

        for key in (
            "available",
            "net_day_pnl",
            "equity_day_pnl",
            "positions_day_pnl",
            "gross_gains_inr",
            "gross_losses_inr",
            "gainers_count",
            "losers_count",
            "top_gainers",
            "top_losers",
            "by_vault",
            "symbol_daily",
        ):
            self.assertIn(key, data)

        self.assertAlmostEqual(
            float(data["net_day_pnl"]),
            float(data["equity_day_pnl"]) + float(data["positions_day_pnl"]),
            places=1,
        )

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_03_playwright_daily_pnl_widget_desktop_and_mobile(self) -> None:
        """Visually verify Daily Gain & Loss Summary widget on Desktop & Mobile across Movers/Vault views & Light/Dusk themes."""
        from playwright.sync_api import sync_playwright

        DAILY_SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        failures: list[dict] = []

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme_name in ("dusk", "light"):
                profiles = [
                    ("desktop", {"width": 1440, "height": 900}, False, None),
                    ("mobile", {"width": 390, "height": 844}, True, IPHONE_UA),
                ]
                for prof, vp, is_mob, ua in profiles:
                    ctx_kwargs = {"viewport": vp, "has_touch": is_mob, "is_mobile": is_mob}
                    if ua:
                        ctx_kwargs["user_agent"] = ua
                    ctx = browser.new_context(**ctx_kwargs)
                    ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme_name}');")
                    _lock_theme_prefs(ctx, theme_name)
                    page = ctx.new_page()
                    page._console_errors = []
                    page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                    page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                    page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
                    page.wait_for_function(
                        "() => document.querySelectorAll('.loading-state-card').length === 0",
                        timeout=25000,
                    )
                    reveal_btn = page.locator('[data-testid="reveal-deep-intelligence-btn"]')
                    reveal_btn.wait_for(state="visible", timeout=20000)
                    reveal_btn.click()
                    card = page.locator('[data-widget-copy="vaultra-daily_pnl"]').first
                    card.wait_for(state="visible", timeout=25000)
                    page.wait_for_timeout(1200)

                    # Wait until daily quote summary settles if API is responsive
                    for _ in range(15):
                        txt = card.inner_text()
                        if "Today's Net MTM Delta" in txt or "awaits live" in txt:
                            break
                        page.wait_for_timeout(400)

                    card.scroll_into_view_if_needed()
                    page.wait_for_timeout(250)

                    for view_idx, view_label in enumerate(("Movers", "By Vault")):
                        btn = card.locator(".dash-daily-toggle button", has_text=view_label)
                        if btn.count() > 0:
                            btn.first.click()
                            page.wait_for_timeout(250)

                        shot = DAILY_SHOTS_DIR / f"daily_pnl_{theme_name}_{prof}_{view_label.lower().replace(' ', '_')}.png"
                        page.screenshot(path=str(shot), full_page=False, animations="disabled")
                        _assert_png_visually_painted(shot)

                        geom = page.evaluate(VISUAL_CONTENT_CHECK_JS)
                        card_box = card.bounding_box()
                        if not card_box or card_box["width"] < 260 or card_box["height"] < 140:
                            failures.append({"case": f"{theme_name}/{prof}/{view_label}", "issue": "card_box_collapsed", "box": card_box})
                        if geom["horizontalOverflow"] or geom["brokenSvgs"] or geom["unintendedClippedItems"] or geom["siblingOverlaps"]:
                            failures.append({"case": f"{theme_name}/{prof}/{view_label}", **geom})

                    assert_no_critical_errors(page)
                    ctx.close()

            browser.close()

        self.assertFalse(failures, f"Daily Gain & Loss widget visual checks failed: {failures[:3]}")

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_04_triple_home_viz_widgets_d3_rendering(self) -> None:
        """Verify Vault Margin Matrix, 12 Algos Engine & Markov Regime widgets render interactive D3 charts."""
        from playwright.sync_api import sync_playwright

        DAILY_SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        failures: list[dict[str, Any]] = []

        widget_specs = [
            ("vaultra-vault_matrix", ".dash-matrix-bar-svg, .dash-matrix-gauge-svg", ("Exposure", "Free / Used")),
            ("vaultra-algo_engine", ".dash-algo-wheel-svg", ("12-Slot Dial", "Blotter")),
            ("vaultra-markov_risk", ".dash-markov-svg", ("State Graph", "Regime Drift")),
            ("vaultra-wealth_tax", ".dash-wealth-donut-svg", ("Mix & Yield", "SIP & Tax")),
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme_name in ("dusk", "light"):
                for prof, vp, is_mob, ua in (
                    ("desktop", {"width": 1440, "height": 900}, False, None),
                    ("mobile", {"width": 390, "height": 844}, True, IPHONE_UA),
                ):
                    ctx_kwargs = {"viewport": vp, "has_touch": is_mob, "is_mobile": is_mob}
                    if ua:
                        ctx_kwargs["user_agent"] = ua
                    ctx = browser.new_context(**ctx_kwargs)
                    ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme_name}');")
                    _lock_theme_prefs(ctx, theme_name)
                    page = ctx.new_page()
                    page._console_errors = []
                    page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                    page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                    page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
                    page.wait_for_function("() => document.querySelectorAll('.loading-state-card').length === 0", timeout=25000)
                    reveal_btn = page.locator('[data-testid="reveal-deep-intelligence-btn"]')
                    reveal_btn.wait_for(state="visible", timeout=20000)
                    reveal_btn.click()
                    page.locator('[data-widget-copy="vaultra-vault_matrix"]').first.wait_for(state="visible", timeout=20000)
                    page.wait_for_timeout(1200)

                    for wid, svg_sel, toggles in widget_specs:
                        card = page.locator(f'[data-widget-copy="{wid}"]').first
                        card.scroll_into_view_if_needed()
                        try:
                            card.locator(svg_sel).first.wait_for(state="visible", timeout=15000)
                        except Exception:
                            pass
                        svg_count = card.locator(svg_sel).count()
                        if svg_count < 1:
                            failures.append({"case": f"{theme_name}/{prof}/{wid}", "issue": "missing_d3_svg"})
                        for t_label in toggles:
                            t_btn = card.locator(".dash-daily-toggle button", has_text=t_label)
                            if t_btn.count() > 0:
                                t_btn.first.click()
                                page.wait_for_timeout(180)
                        # Return to default view so main SVG diagram stays captured
                        first_btn = card.locator(".dash-daily-toggle button").first
                        if first_btn.count() > 0:
                            first_btn.click()
                            page.wait_for_timeout(180)

                    if prof == "desktop":
                        page.locator('[data-widget-copy="vaultra-vault_matrix"]').first.scroll_into_view_if_needed()
                        page.wait_for_timeout(200)
                    else:
                        page.locator('[data-widget-copy="vaultra-markov_risk"]').first.scroll_into_view_if_needed()
                        page.wait_for_timeout(200)

                    shot = DAILY_SHOTS_DIR / f"home_viz_trio_{theme_name}_{prof}.png"
                    page.screenshot(path=str(shot), full_page=False, animations="disabled")
                    _assert_png_visually_painted(shot)

                    # Also capture individual card element screenshots on desktop dusk for crisp inspection
                    if theme_name == "dusk" and prof == "desktop":
                        for wid, _, _ in widget_specs:
                            c_shot = DAILY_SHOTS_DIR / f"widget_{wid}.png"
                            c_loc = page.locator(f'[data-widget-copy="{wid}"]').first
                            c_loc.scroll_into_view_if_needed()
                            page.wait_for_timeout(120)
                            c_loc.screenshot(path=str(c_shot), animations="disabled")
                            _assert_png_visually_painted(c_shot)
                        w_loc = page.locator('[data-widget-copy="vaultra-wealth_tax"]').first
                        sip_btn = w_loc.locator(".dash-daily-toggle button", has_text="SIP & Tax")
                        if sip_btn.count() > 0:
                            sip_btn.first.click()
                            page.wait_for_timeout(200)
                            s_shot = DAILY_SHOTS_DIR / "widget_vaultra-wealth_tax_sip.png"
                            w_loc.screenshot(path=str(s_shot), animations="disabled")
                            _assert_png_visually_painted(s_shot)

                    geom = page.evaluate(VISUAL_CONTENT_CHECK_JS)
                    if geom["horizontalOverflow"] or geom["brokenSvgs"] or geom["unintendedClippedItems"] or geom["siblingOverlaps"]:
                        failures.append({"case": f"{theme_name}/{prof}", **geom})
                    assert_no_critical_errors(page)
                    ctx.close()
            browser.close()

        self.assertFalse(failures, f"Home D3 viz trio checks failed: {failures[:3]}")


if __name__ == "__main__":
    unittest.main()
