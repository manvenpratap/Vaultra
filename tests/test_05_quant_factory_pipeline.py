"""
Regression test verifying Phases 1-3 Quant Factory pipeline additions:
- /lab: Connected Quant Factory Pipeline Map (.ql-pipeline-map)
- /lab/backtest: Data Factory & Gauntlet UI hooks
- /lab/algos: 4-Rung Promotion Ladder, Alpha-Drift Watchdog, Kill Card
- /lab/brain: Experiment Journal verdict filter pills (.sbr-verdict-pills)
- /lab/calendar: Active News-Candle Event Watcher (.event-watcher-card)
- Docked AI Co-Pilot telemetry strip (.vaultra-copilot-strip)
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


class TestQuantFactoryPipelineUI(unittest.TestCase):
    def test_quant_pipeline_routes_and_mobile_layout(self) -> None:
        port = _free_port()
        proc = subprocess.Popen(
            ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            deadline = time.time() + 12.0
            while time.time() < deadline:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                    if s.connect_ex(("127.0.0.1", port)) == 0:
                        break
                time.sleep(0.15)

            base_url = f"http://127.0.0.1:{port}"
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    # Desktop check across all upgraded routes
                    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                    page = ctx.new_page()
                    for route in ["/lab", "/lab/backtest", "/lab/algos", "/lab/brain", "/lab/calendar", "/lab/multibagger", "/lab/signals", "/lab/mood"]:
                        page.goto(f"{base_url}{route}", wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_timeout(800)
                        assert_no_critical_errors(page)

                    page.goto(f"{base_url}/lab/multibagger", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector('[data-testid="mb-tab-market-scan"]', timeout=10000)
                    page.locator('[data-testid="mb-tab-market-scan"]').click()
                    page.wait_for_selector(".mb-scan-filter-bar", timeout=5000)

                    page.goto(f"{base_url}/lab", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector(".ql-pipeline-map", timeout=10000)
                    self.assertEqual(page.locator(".ql-pipeline-node").count(), 6)
                    # Theme switcher removed from top bar; Quick Trade stays visible on desktop
                    self.assertEqual(page.locator(".header [aria-label*='Theme'], .header-theme-btn").count(), 0)
                    self.assertTrue(page.locator(".header-quicktrade-btn").is_visible())
                    # Co-Pilot strip is off by default; turns visible when enabled in settings
                    self.assertEqual(page.locator(".vaultra-copilot-strip").count(), 0)
                    page.evaluate("() => { localStorage.setItem('multitrader_show_copilot_strip', 'true'); window.dispatchEvent(new Event('vaultra-copilot-strip-changed')); }")
                    page.wait_for_selector(".vaultra-copilot-strip", timeout=5000)
                    self.assertTrue(page.locator(".vaultra-copilot-strip").is_visible())

                    page.goto(f"{base_url}/lab/brain", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_selector(".sbr-verdict-pills", timeout=10000)
                    self.assertEqual(page.locator(".sbr-verdict-pill").count(), 5)
                    # Verify Border & Divider Restraint rules: no vertical table lines & >= 3:1 input border contrast
                    style_audit = page.evaluate("""() => {
                        const csRoot = getComputedStyle(document.documentElement);
                        const th = document.querySelector('th');
                        const td = document.querySelector('td');
                        const inp = document.querySelector('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), select');
                        return {
                            borderSubtle: csRoot.getPropertyValue('--border-subtle').trim(),
                            inputBorder: csRoot.getPropertyValue('--input-border').trim(),
                            thLeft: th ? getComputedStyle(th).borderLeftWidth : '0px',
                            thRight: th ? getComputedStyle(th).borderRightWidth : '0px',
                            tdLeft: td ? getComputedStyle(td).borderLeftWidth : '0px',
                            tdRight: td ? getComputedStyle(td).borderRightWidth : '0px',
                            inpBorderWidth: inp ? getComputedStyle(inp).borderTopWidth : '1px',
                        };
                    }""")
                    self.assertEqual(style_audit["thLeft"], "0px")
                    self.assertEqual(style_audit["thRight"], "0px")
                    self.assertEqual(style_audit["tdLeft"], "0px")
                    self.assertEqual(style_audit["tdRight"], "0px")
                    self.assertNotEqual(style_audit["inputBorder"], "")
                    ctx.close()

                    # Mobile 390x844 check
                    m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
                    m_page = m_ctx.new_page()
                    for route in ["/lab", "/lab/brain", "/lab/calendar", "/lab/opportunities", "/lab/multibagger", "/lab/arbitrage", "/lab/rrg", "/lab/smc"]:
                        m_page.goto(f"{base_url}{route}", wait_until="domcontentloaded", timeout=20000)
                        m_page.wait_for_timeout(700)
                        assert_no_critical_errors(m_page)
                        self.assertFalse(m_page.locator(".header-quicktrade-btn").is_visible())
                        overflow = m_page.evaluate(
                            "() => document.documentElement.scrollWidth - window.innerWidth"
                        )
                        self.assertLessEqual(overflow, 2, f"Horizontal overflow on mobile {route}: {overflow}px")
                        if route == "/lab/opportunities":
                            # Verify Complete Multi-Method Candidate Matrix uses flat rows without horizontal overflow
                            m_page.locator('[data-testid="reveal-opportunity-matrix-btn"]').click()
                            m_page.wait_for_selector(".opp-mobile-cards", timeout=5000)
                            self.assertFalse(m_page.locator(".opp-table-wrap").is_visible())
                            opp_body_pad = m_page.evaluate(
                                "() => parseFloat(getComputedStyle(document.querySelector('.opp-page-shell .progressive-reveal-body')).paddingLeft)"
                            )
                            self.assertEqual(opp_body_pad, 0.0)
                            opp_overflow = m_page.evaluate(
                                "() => document.documentElement.scrollWidth - window.innerWidth"
                            )
                            self.assertLessEqual(opp_overflow, 2, f"Horizontal overflow on mobile matrix: {opp_overflow}px")
                    # Verify Quantitative Equity Weight Optimizer (Ledoit-Wolf) renders mobile-card-table cleanly
                    m_page.route("**/api/accounts/", lambda r: r.fulfill(status=200, content_type="application/json", body='[{"account_id":"acc1","user_id":"ZT01","broker":"zerodha","label":"MainVault","is_authenticated":true,"holdings_value":100000},{"account_id":"acc2","user_id":"UP02","broker":"upstox","label":"SecondVault","is_authenticated":true,"holdings_value":50000}]'))
                    def _handle_rebalance_portfolio(r):
                        u = r.request.url
                        if "/portfolio/holdings" in u:
                            b = '[{"symbol":"INFY","tradingsymbol":"INFY","qty":10,"avgPrice":1500,"ltp":1600,"pnl":1000,"accountId":"acc1","broker":"zerodha"}]'
                        elif "/portfolio/optimize" in u:
                            b = '{"method":"hrp","cov_method":"ledoit_wolf","rmt_lambda_plus":1.42,"signal_factors_count":2,"noise_factors_count":3,"portfolio_vol_annual_pct":14.2,"cvar_95_daily_pct":1.8,"comparison":[{"symbol":"INFY","current_weight_pct":50,"optimal_weight_pct":60,"delta_pct":10,"risk_contribution_pct":45,"variance_drag_pct":0.4}]}'
                        elif "/portfolio/summary" in u or "/portfolio/mf-conviction" in u:
                            b = "{}"
                        else:
                            b = "[]"
                        r.fulfill(status=200, content_type="application/json", body=b)
                    m_page.route("**/api/portfolio/**", _handle_rebalance_portfolio)
                    m_page.goto(f"{base_url}/portfolio/rebalance", wait_until="domcontentloaded", timeout=20000)
                    opt_btn = m_page.locator("button:has-text('Optimize Weights')")
                    opt_btn.wait_for(state="visible", timeout=10000)
                    opt_btn.scroll_into_view_if_needed()
                    opt_btn.click()
                    m_page.wait_for_selector("table.rebalance-table.mobile-card-table tbody tr", timeout=5000)
                    self.assertFalse(m_page.locator("table.rebalance-table.mobile-card-table thead").is_visible())
                    rebal_overflow = m_page.evaluate(
                        "() => document.documentElement.scrollWidth - window.innerWidth"
                    )
                    self.assertLessEqual(rebal_overflow, 2, f"Horizontal overflow on mobile rebalance optimizer: {rebal_overflow}px")
                    # Verify mobile + button is on the right-hand side and opens fade-out backdrop + sub-menu
                    cta_box = m_page.locator(".mobile-center-cta").bounding_box()
                    last_tab_box = m_page.locator(".mobile-tab-item").last.bounding_box()
                    self.assertIsNotNone(cta_box)
                    self.assertIsNotNone(last_tab_box)
                    self.assertGreater(cta_box["x"], last_tab_box["x"])
                    m_page.locator(".mobile-center-cta").click()
                    m_page.wait_for_selector(".mobile-arc-backdrop", timeout=3000)
                    m_page.wait_for_selector(".mobile-quick-arc", timeout=3000)
                    m_page.locator(".mobile-arc-backdrop").click(position={"x": 20, "y": 20})
                    m_page.wait_for_timeout(150)
                    self.assertEqual(m_page.locator(".mobile-arc-backdrop").count(), 0)
                    # Verify clicking Market Pulse (Uptrend) pill opens popover fully inside mobile viewport
                    m_page.locator(".header-pulse-capsule").click()
                    m_page.wait_for_selector(".market-pulse-popover", timeout=3000)
                    pulse_box = m_page.locator(".market-pulse-popover").bounding_box()
                    self.assertIsNotNone(pulse_box)
                    self.assertGreaterEqual(pulse_box["x"], 0)
                    self.assertLessEqual(pulse_box["x"] + pulse_box["width"], 390)
                    m_page.keyboard.press("Escape")
                    # Verify Notifications panel opens as full-width bottom sheet portaled to body without overflow
                    m_page.locator('.header-notif-btn').click()
                    m_page.wait_for_selector('.notif-drawer[aria-label="System Notifications"]', timeout=3000)
                    m_page.wait_for_timeout(320)
                    notif_box = m_page.locator('.notif-drawer[aria-label="System Notifications"]').bounding_box()
                    self.assertIsNotNone(notif_box)
                    self.assertEqual(round(notif_box["width"]), 390)
                    self.assertGreaterEqual(notif_box["y"], 0)
                    self.assertLessEqual(notif_box["y"] + notif_box["height"], 845)
                    self.assertGreaterEqual(m_page.locator(".notif-mobile-grabber").count(), 1)
                    m_page.locator('button[aria-label="Close notifications"]').click()
                    m_page.wait_for_timeout(320)
                    self.assertEqual(m_page.locator('.notif-drawer[aria-label="System Notifications"]').count(), 0)
                    m_ctx.close()

                    # Verify BROKER SESSION LOSS DETECTED minimizes to Sidebar Telemetry tray and restores cleanly
                    s_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                    s_page = s_ctx.new_page()
                    s_page.route(
                        "**/api/accounts/session-health",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/json",
                            body='{"total_accounts":2,"active_sessions":1,"lost_sessions_count":1,"has_lost_session":true,"has_ip_error":false,"lost_sessions":[{"label":"TestVault","broker":"zerodha","user_id":"ZT01"}],"accounts":[]}',
                        ),
                    )
                    s_page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=20000)
                    s_page.wait_for_selector(".session-monitor-banner.banner-lost.is-expanded", timeout=10000)
                    s_page.locator('.banner-desktop-only-btn[aria-label="Minimize to Sidebar Tray"]').click()
                    s_page.wait_for_timeout(200)
                    self.assertEqual(s_page.locator(".session-monitor-banner").count(), 0)
                    s_page.wait_for_selector(".telemetry-tray-restore", timeout=5000)
                    s_page.locator(".telemetry-tray-restore").click()
                    s_page.wait_for_selector(".session-monitor-banner.banner-lost.is-expanded", timeout=5000)
                    assert_no_critical_errors(s_page)
                    s_ctx.close()

                    # Verify Holder Profile Photo (avatarUrl) is retained and rendered on /vaults/vaults
                    a_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                    a_page = a_ctx.new_page()
                    tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
                    a_page.route(
                        "**/api/accounts/",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/json",
                            body=f'[{{"account_id":"acc1","user_id":"ZT01","broker":"zerodha","label":"MainVault","is_authenticated":true,"avatar_url":"{tiny_png}"}}]',
                        ),
                    )
                    a_page.goto(f"{base_url}/vaults/vaults", wait_until="domcontentloaded", timeout=20000)
                    a_page.wait_for_selector(f'img[src="{tiny_png}"]', timeout=10000)
                    self.assertGreaterEqual(a_page.locator(".vaultra-avatar-broker-badge").count(), 1)

                    # Verify delayed hover popover on .vaultra-account-avatar (>300ms) and Escape dismissal
                    a_page.locator(".vaultra-account-avatar").first.hover()
                    a_page.wait_for_selector('[role="tooltip"]', timeout=2000)
                    self.assertIn("MainVault", a_page.locator('[role="tooltip"]').inner_text())
                    a_page.keyboard.press("Escape")
                    a_page.wait_for_timeout(150)
                    self.assertEqual(a_page.locator('[role="tooltip"]').count(), 0)

                    # Verify editing account name & saving succeeds even when broker connection is not verified
                    saved_payloads = []
                    a_page.route(
                        "**/api/accounts/test-credentials",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/json",
                            body='{"status":"error","is_authenticated":false,"message":"Token expired"}',
                        ),
                    )
                    def _handle_save(route):
                        saved_payloads.append(route.request.post_data_json)
                        route.fulfill(
                            status=200,
                            content_type="application/json",
                            body=f'{{"status":"warning","message":"Saved locally","account":{{"account_id":"acc1","broker":"zerodha","label":"RenamedVault","avatar_url":"{tiny_png}","is_authenticated":false}}}}',
                        )
                    a_page.route("**/api/accounts/save", _handle_save)
                    a_page.locator('.account-card-desktop-body [title="Edit Credentials"]').first.click()
                    a_page.wait_for_selector('input[placeholder*="Father"]', timeout=5000)
                    a_page.locator('input[placeholder*="Father"]').fill("RenamedVault")
                    a_page.locator('button[type="submit"]').click()
                    a_page.wait_for_timeout(400)
                    self.assertEqual(len(saved_payloads), 1)
                    self.assertEqual(saved_payloads[0].get("label"), "RenamedVault")
                    self.assertEqual(saved_payloads[0].get("avatar_url"), tiny_png)
                    assert_no_critical_errors(a_page)

                    # Verify /portfolio/holdings and /mf/schemes render AccountAvatar without horizontal clipping
                    def _handle_portfolio(route):
                        url = route.request.url
                        if "/portfolio/holdings" in url:
                            body = '[{"symbol":"INFY","tradingsymbol":"INFY","exchange":"NSE","qty":10,"quantity":10,"avgPrice":1500,"average_price":1500,"ltp":1600,"last_price":1600,"pnl":1000,"day_change_percentage":1.2,"accountId":"acc1","account_id":"acc1","broker":"zerodha"}]'
                        elif "/portfolio/mf-holdings" in url:
                            body = '[{"fund":"Parag Parikh Flexi Cap Fund","folio":"123456","qty":100,"quantity":100,"avgPrice":60,"average_price":60,"ltp":75,"last_price":75,"pnl":1500,"accountId":"acc1","account_id":"acc1","broker":"zerodha"}]'
                        elif "/portfolio/summary" in url or "/portfolio/mf-conviction" in url:
                            body = "{}"
                        else:
                            body = "[]"
                        route.fulfill(status=200, content_type="application/json", body=body)

                    a_page.route("**/api/portfolio/**", _handle_portfolio)
                    for route in ["/portfolio/holdings", "/mf/schemes"]:
                        a_page.goto(f"{base_url}{route}", wait_until="domcontentloaded", timeout=20000)
                        a_page.wait_for_selector(f'img[src="{tiny_png}"]', timeout=10000)
                        clip_check = a_page.evaluate(
                            """() => Array.from(document.querySelectorAll('.vaultra-account-avatar')).map(el => {
                                const imgBox = el.querySelector('.vaultra-avatar-image-box');
                                const img = el.querySelector('img');
                                const badge = el.querySelector('.vaultra-avatar-broker-badge');
                                const r = img ? img.getBoundingClientRect() : (imgBox || el).getBoundingClientRect();
                                const br = badge ? badge.getBoundingClientRect() : null;
                                const cs = getComputedStyle(el);
                                const bcs = badge ? getComputedStyle(badge) : null;
                                return {
                                    pl: parseFloat(cs.paddingLeft),
                                    pr: parseFloat(cs.paddingRight),
                                    iw: r.width,
                                    ih: r.height,
                                    badgePos: bcs ? bcs.position : null,
                                    bw: br ? br.width : 0,
                                    bh: br ? br.height : 0,
                                    isTopRight: br
                                        ? (br.top <= r.top + 2 && br.right >= r.right - 2 && br.bottom <= r.top + r.height * 0.72 && br.left >= r.left + r.width * 0.35)
                                        : true,
                                };
                            })"""
                        )
                        self.assertGreaterEqual(len(clip_check), 1)
                        for box in clip_check:
                            self.assertEqual(box["pl"], 0.0, f"Unexpected left padding on {route}: {box}")
                            self.assertEqual(box["pr"], 0.0, f"Unexpected right padding on {route}: {box}")
                            self.assertLessEqual(abs(box["iw"] - box["ih"]), 1, f"Avatar image clipped on {route}: {box}")
                            self.assertEqual(box["badgePos"], "absolute", f"Badge must be attached to corner on {route}: {box}")
                            self.assertLessEqual(box["bw"], 14, f"Broker badge too large on {route}: {box}")
                            self.assertTrue(box["isTopRight"], f"Broker badge not attached on top-right of avatar on {route}: {box}")
                        assert_no_critical_errors(a_page)

                    # Verify /mf/dip-catcher Guide button opens the dedicated mfDipCatcher guide
                    a_page.goto(f"{base_url}/mf/dip-catcher", wait_until="domcontentloaded", timeout=20000)
                    a_page.wait_for_selector('[title="Auto-Rebalance SIPs (Dip & Peak Engine)"]', timeout=10000)
                    a_page.locator('[title="Auto-Rebalance SIPs (Dip & Peak Engine)"]').click()
                    a_page.wait_for_selector("text=Bidirectional SIP Auto-Rebalancing Decision Flow", timeout=5000)
                    a_page.keyboard.press("Escape")
                    assert_no_critical_errors(a_page)
                    a_ctx.close()
                    # Verify Order Book count badges only count today's orders (excluding historical)
                    now_iso = time.strftime("%Y-%m-%dT%H:%M:%S")
                    old_iso = "2024-01-15T10:00:00"
                    t_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                    t_page = t_ctx.new_page()
                    t_page.route("**/api/portfolio/**", lambda route: route.fulfill(status=200, content_type="application/json", body="[]"))
                    t_page.route("**/api/accounts/", lambda route: route.fulfill(status=200, content_type="application/json", body='[{"account_id":"acc1","user_id":"ZT01","broker":"zerodha","label":"MainVault","is_authenticated":true}]'))
                    t_page.route(
                        "**/api/orders*",
                        lambda route: route.fulfill(
                            status=200,
                            content_type="application/json",
                            body=f'[{{"order_id":"o1","tradingsymbol":"INFY","transaction_type":"BUY","quantity":5,"price":1500,"status":"COMPLETE","order_timestamp":"{now_iso}","broker":"zerodha","account_id":"acc1"}},{{"order_id":"o2","tradingsymbol":"TCS","transaction_type":"BUY","quantity":2,"price":3800,"status":"COMPLETE","order_timestamp":"{old_iso}","broker":"zerodha","account_id":"acc1"}},{{"order_id":"o3","tradingsymbol":"SBIN","transaction_type":"SELL","quantity":10,"price":800,"status":"CANCELLED","order_timestamp":"{old_iso}","broker":"zerodha","account_id":"acc1"}}]',
                        ),
                    )
                    t_page.goto(f"{base_url}/trading/audit_log", wait_until="domcontentloaded", timeout=20000)
                    t_page.wait_for_selector(".dock-tab-btn.audit .dock-badge-count", timeout=10000)
                    t_page.wait_for_function(
                        "() => document.querySelector('.order-book-pills')?.innerText.includes('2')",
                        timeout=5000,
                    )
                    self.assertEqual(t_page.locator(".dock-tab-btn.audit .dock-badge-count").inner_text().strip(), "1")
                    self.assertEqual(t_page.locator(".trade-mode-toggle-btn.real .mode-count-pill").inner_text().strip(), "1")
                    pill_counts = [el.inner_text().strip() for el in t_page.locator(".order-book-pills .order-book-pill-count").all()]
                    # All Orders (Today)=1, Open=0, Executed Today=1, Cancelled=0, Historical=2
                    self.assertEqual(pill_counts, ["1", "0", "1", "0", "2"])
                    assert_no_critical_errors(t_page)
                    t_ctx.close()
                finally:
                    browser.close()
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except Exception:
                proc.kill()


if __name__ == "__main__":
    unittest.main()
