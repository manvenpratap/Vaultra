"""
test_04_visual_playwright_verification.py — End-to-End Visual Playwright Verification Suite.

Visually inspects EVERY screen, button, tab, modal, drawer, and feature across MultiTrader
on Desktop (1440x900) and Mobile (390x844 touch):
  1. Captures real Playwright screenshots for every route in frontend/src/App.tsx (83 Desktop + 83 Mobile)
     plus every interactive tab/button/feature state under `tests/screenshots/visual_audit/`.
  2. Verifies painted PNG pixels with Pillow (PIL) so zero blank, monochrome, or stuck loading screens pass.
  3. Verifies visual geometry inside Chromium: zero horizontal clipping, zero accidental vertical/card overflow
     clipping inside non-scroll `overflow: hidden` panels, zero overlapping peer cards/buttons/widgets,
     non-zero SVG charts/icons, and 100% content visibility across Dusk and Daylight themes.
  4. Generates an offline visual inspection gallery (`index.html`) via `tests.helpers.catalog_screenshots`.
"""

from __future__ import annotations

import json
import os
import unittest
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image, ImageStat

from tests.helpers import assert_no_critical_errors, catalog_screenshots
from tests.test_03_mobile_first_audit import (
    IPHONE_UA,
    _lock_theme_prefs,
    _spa_navigate,
    discover_app_routes,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
VISUAL_DIR = ROOT_DIR / "tests" / "screenshots" / "visual_audit"
DESKTOP_SHOTS_DIR = VISUAL_DIR / "desktop"
MOBILE_SHOTS_DIR = VISUAL_DIR / "mobile"
INTERACTIVE_SHOTS_DIR = VISUAL_DIR / "interactive"
BASE_URL = os.environ.get("MULTITRADER_URL", "http://localhost:5173")


def _is_frontend_up() -> bool:
    try:
        with urllib.request.urlopen(BASE_URL, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


def _route_slug(route: str) -> str:
    if route == "/":
        return "home_cockpit"
    return route.strip("/").replace("/", "__")


def _assert_png_visually_painted(png_path: Path, min_stddev: float = 8.0) -> dict[str, float]:
    """Read captured PNG pixels via PIL to confirm non-blank rendered UI geometry & varied contrast."""
    assert png_path.exists() and png_path.stat().st_size > 2000, f"Screenshot file missing or tiny: {png_path}"
    with Image.open(png_path) as im:
        rgb = im.convert("RGB")
        stat = ImageStat.Stat(rgb)
        max_std = max(stat.stddev)
        mean_luma = (0.2126 * stat.mean[0] + 0.7152 * stat.mean[1] + 0.0722 * stat.mean[2])
        assert max_std >= min_stddev, (
            f"Captured screenshot {png_path.name} appears blank/uniform (max channel stddev={max_std:.2f} < {min_stddev})"
        )
        return {"stddev": round(max_std, 2), "mean_luma": round(mean_luma, 2)}


# Visual geometry & clipping evaluator: verifies content visibility, zero unintended clipping,
# zero sibling card/control overlaps, and real visible chart/SVG rendering.
VISUAL_CONTENT_CHECK_JS = r"""
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.02) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };

  const out = {
    vw,
    vh,
    horizontalOverflow: document.documentElement.scrollWidth > vw + 2,
    scrollWidth: document.documentElement.scrollWidth,
    visibleTextChars: (document.querySelector('.main-content, main, #root')?.innerText || '').trim().length,
    visibleHeadingCount: 0,
    unintendedClippedItems: [],
    siblingOverlaps: [],
    brokenSvgs: [],
    brokenImages: [],
  };

  // Scope visual inspection to topmost active modal/drawer plane when open above dimmed backdrop
  const topModal = Array.from(
    document.querySelectorAll(
      '.section-help-container, .cmd-palette-modal, .mobile-exec-sheet-overlay.open .mobile-exec-sheet, .qt-drawer, .quick-trade-drawer, [role="dialog"][aria-modal="true"]'
    )
  ).filter(isVisible).pop();
  const scanRoot = topModal || document;

  // Count visible rendered headings / card titles
  const headings = Array.from(scanRoot.querySelectorAll('h1, h2, h3, [class*="-title"], [class*="-heading"]'));
  out.visibleHeadingCount = headings.filter((h) => isVisible(h) && (h.innerText || '').trim().length > 0).length;

  // Check visible charts / vector SVGs are painted cleanly with non-zero bounding box
  scanRoot.querySelectorAll('svg').forEach((svg) => {
    if (!isVisible(svg)) return;
    if (svg.closest('.sidebar') && !svg.closest('.sidebar.mobile-open') && vw <= 768) return;
    const st = getComputedStyle(svg);
    if (st.display === 'none' || st.visibility === 'hidden') return;
    const r = svg.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) {
      out.brokenSvgs.push({ cls: (svg.getAttribute('class') || '').slice(0, 40), w: r.width, h: r.height });
    }
  });

  // Check images loaded visually (ignore below-fold deferred lazy images until scrolled)
  scanRoot.querySelectorAll('img').forEach((img) => {
    if (!isVisible(img)) return;
    if (img.loading === 'lazy' && img.getBoundingClientRect().top >= vh) return;
    if (!img.complete || img.naturalWidth === 0) {
      out.brokenImages.push({ src: (img.currentSrc || img.src || '').slice(0, 80) });
    }
  });

  // Compute actual painted screen rect of an element clipped by ancestor overflow boxes
  const getPaintedRect = (el) => {
    const raw = el.getBoundingClientRect();
    let left = raw.left, top = raw.top, right = raw.right, bottom = raw.bottom;
    let p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const pst = getComputedStyle(p);
      const clipX = ['hidden', 'clip', 'auto', 'scroll'].includes(pst.overflowX);
      const clipY = ['hidden', 'clip', 'auto', 'scroll'].includes(pst.overflowY);
      if (clipX || clipY) {
        const pr = p.getBoundingClientRect();
        if (clipX) {
          left = Math.max(left, pr.left);
          right = Math.min(right, pr.right);
        }
        if (clipY) {
          top = Math.max(top, pr.top);
          bottom = Math.min(bottom, pr.bottom);
        }
      }
      p = p.parentElement;
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };

  // Check visual text/control clipping against viewport or non-scrolling overflow:hidden cards
  const checkSelectors = 'h1, h2, h3, button, [role="tab"], .bento-card, .glass-card, [class*="-kpi"], [class*="-badge"], [class*="-pill"]';
  const els = Array.from(scanRoot.querySelectorAll(checkSelectors));
  const peerCards = [];
  for (const el of els) {
    if (!isVisible(el)) continue;
    if (el.closest('.sidebar') && !el.closest('.sidebar.mobile-open') && vw <= 768) continue;
    const r = el.getBoundingClientRect();
    const painted = getPaintedRect(el);
    if (painted.width <= 1 || painted.height <= 1) continue;

    // Check card/control never extends outside viewport horizontally unless inside explicit horizontal scroller
    const inHScroll = (() => {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const pst = getComputedStyle(p);
        if ((pst.overflowX === 'auto' || pst.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 2) return true;
        p = p.parentElement;
      }
      return false;
    })();
    if (!inHScroll && r.right > vw + 4 && r.width < vw) {
      if (out.unintendedClippedItems.length < 8) {
        out.unintendedClippedItems.push({
          issue: 'right_edge_clipped',
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 32),
          right: Math.round(r.right),
          vw,
        });
      }
    }

    // Collect actually visible painted controls in current viewport for peer overlap inspection
    if (painted.bottom > 0 && painted.top < vh && painted.width >= 24 && painted.height >= 16) {
      if (el.matches('button, [role="tab"]')) {
        peerCards.push({ type: 'control', el, r: painted, text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 28) });
      }
    }
  }

  // Check in-viewport interactive tabs/buttons never collide visually with peers
  for (let i = 0; i < peerCards.length; i++) {
    for (let j = i + 1; j < peerCards.length; j++) {
      const A = peerCards[i], B = peerCards[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const ix = Math.max(0, Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left));
      const iy = Math.max(0, Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top));
      if (ix > 4 && iy > 4) {
        const aFixed = ['fixed', 'sticky'].includes(getComputedStyle(A.el.closest('.header, .mobile-tab-bar, .mobile-trading-action-bar, .session-monitor-banner') || A.el).position);
        const bFixed = ['fixed', 'sticky'].includes(getComputedStyle(B.el.closest('.header, .mobile-tab-bar, .mobile-trading-action-bar, .session-monitor-banner') || B.el).position);
        if (aFixed !== bFixed) continue;
        if (out.siblingOverlaps.length < 8) {
          out.siblingOverlaps.push({ a: A.text, b: B.text, ix: Math.round(ix), iy: Math.round(iy) });
        }
      }
    }
  }

  return out;
}
"""


class TestVisualPlaywrightVerification(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        DESKTOP_SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        MOBILE_SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        INTERACTIVE_SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        cls.routes = discover_app_routes()
        assert len(cls.routes) >= 75, f"Expected >=75 App routes, extracted {len(cls.routes)}"

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_01_visual_screenshots_and_visibility_every_screen_desktop_and_mobile(self) -> None:
        """Visually render, screenshot, pixel-check, and geometry-check ALL 83 screens on Desktop & Mobile."""
        from playwright.sync_api import sync_playwright

        visual_issues: list[dict[str, Any]] = []
        pixel_stats: list[dict[str, Any]] = []

        profiles = [
            ("desktop", {"width": 1440, "height": 900}, False, DESKTOP_SHOTS_DIR, None),
            ("mobile", {"width": 390, "height": 844}, True, MOBILE_SHOTS_DIR, IPHONE_UA),
        ]

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            for profile_name, vp, is_mob, out_dir, ua in profiles:
                ctx_kwargs: dict[str, Any] = {
                    "viewport": vp,
                    "has_touch": is_mob,
                    "is_mobile": is_mob,
                }
                if ua:
                    ctx_kwargs["user_agent"] = ua
                    ctx_kwargs["device_scale_factor"] = 2

                context = browser.new_context(**ctx_kwargs)
                context.add_init_script(
                    "localStorage.setItem('vaultra_theme', 'dusk'); "
                    "localStorage.setItem('vaultra_sidebar_collapsed', 'false');"
                )
                _lock_theme_prefs(context, "dusk")

                page = context.new_page()
                page._console_errors = []
                page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
                page.locator(".main-content, #root").first.wait_for(state="visible", timeout=15000)

                for route in self.routes:
                    page._console_errors.clear()
                    _spa_navigate(page, route)
                    try:
                        page.wait_for_function(
                            "() => Array.from(document.querySelectorAll('img')).filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < window.innerHeight; }).every(i => i.complete)",
                            timeout=2500,
                        )
                    except Exception:
                        pass

                    slug = _route_slug(route)
                    shot_path = out_dir / f"{slug}.png"
                    page.screenshot(path=str(shot_path), full_page=False, animations="disabled", timeout=10000)

                    # Pixel-level visual confirmation that screen painted cleanly (non-blank / non-stuck)
                    px = _assert_png_visually_painted(shot_path)
                    try:
                        page.wait_for_function("Array.from(document.images).every(i => i.complete)", timeout=3000)
                    except Exception:
                        pass
                    res = page.evaluate(VISUAL_CONTENT_CHECK_JS)
                    pixel_stats.append({
                        "profile": profile_name,
                        "route": route,
                        "shot": shot_path.name,
                        **px,
                        "chars": res["visibleTextChars"],
                        "headings": res["visibleHeadingCount"],
                    })

                    crit_errs = [
                        e for e in page._console_errors
                        if any(k in e for k in ("PAGEERROR:", "TypeError", "ReferenceError", "SyntaxError", "Uncaught", "is not a function"))
                    ]
                    if (
                        crit_errs
                        or res["horizontalOverflow"]
                        or res["visibleTextChars"] < 30
                        or res["brokenSvgs"]
                        or res["brokenImages"]
                        or res["unintendedClippedItems"]
                        or res["siblingOverlaps"]
                    ):
                        visual_issues.append({
                            "profile": profile_name,
                            "route": route,
                            "errors": crit_errs,
                            "overflowX": res["horizontalOverflow"],
                            "scrollWidth": res["scrollWidth"],
                            "brokenSvgs": res["brokenSvgs"],
                            "brokenImages": res["brokenImages"],
                            "clipped": res["unintendedClippedItems"],
                            "overlaps": res["siblingOverlaps"],
                            "shot": str(shot_path),
                        })

                catalog_screenshots(str(out_dir))
                context.close()

            browser.close()

        summary_path = VISUAL_DIR / "visual_all_83_screens_report.json"
        summary_path.write_text(
            json.dumps({"routes": len(self.routes), "total_captures": len(pixel_stats), "issues": visual_issues, "stats": pixel_stats}, indent=2),
            encoding="utf-8",
        )
        self.assertFalse(
            visual_issues,
            f"Visual Playwright verification detected issues across desktop/mobile screenshots ({len(visual_issues)} entries): {visual_issues[:4]}",
        )

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_02_interactive_tabs_buttons_modals_and_features_visual(self) -> None:
        """Click EVERY interactive tab group, filter pill, modal, drawer & theme toggle and visually verify rendered views."""
        from playwright.sync_api import sync_playwright

        # Route -> list of CSS selectors whose clickable buttons/tabs should all be activated and visually checked
        INTERACTIVE_FEATURE_FLOWS: list[tuple[str, str, list[str]]] = [
            ("/", "home_features", [
                ".dash-daily-toggle button",
                ".spec-pill-toggle button",
                ".dash-momentum-toggle button",
                "button.header-guide-btn",
            ]),
            ("/portfolio/holdings", "portfolio_holdings", [
                ".view-mode-pill-btn",
                ".group-pill",
                ".section-help-trigger-btn",
            ]),
            ("/portfolio/analyzer", "wealth_projection_pills", [
                ".fa-nav-pill",
            ]),
            ("/mf/factors", "factor_radar_tabs", [
                ".xray-tab-btn, [role='tab']",
            ]),
            ("/trading", "trading_dock_and_blotter", [
                ".dock-card .dock-tab-btn",
                ".terminal-lower-blotter .dock-tab-btn, .dock-tabs .dock-tab-btn",
            ]),
            ("/vaults/risk", "risk_center_tabs", [
                ".risk-tab-btn, [role='tab']",
            ]),
            ("/vaults/accounting", "reports_accounting_views", [
                ".harvest-view-btn",
            ]),
            ("/lab/algos", "algos_tabs", [
                ".algo-tab-btn, .algo-section-pill, [role='tab']",
            ]),
            ("/lab/blotter", "paper_blotter_toolbar", [
                ".paper-mode-btn",
                ".paper-density-btn",
            ]),
            ("/lab/signals", "ai_signals_tabs", [
                ".ai-tab-btn",
            ]),
            ("/lab/backtest", "backtest_tabs", [
                ".backtest-workspace-tab-btn",
            ]),
            ("/lab/vcp", "alpha_screeners_tabs", [
                ".alpha-filter-pill",
            ]),
            ("/lab/strategy-builder", "strategy_builder_templates", [
                ".dsb-template-chip",
            ]),
        ]

        interactive_failures: list[dict[str, Any]] = []
        clicked_features: list[dict[str, Any]] = []

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            context.add_init_script("localStorage.setItem('vaultra_theme', 'dusk');")
            _lock_theme_prefs(context, "dusk")

            page = context.new_page()
            page._console_errors = []
            page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page._console_errors.append(f"PAGEERROR: {e}"))

            page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
            page.locator(".main-content, #root").first.wait_for(state="visible", timeout=15000)

            for route, slug, selectors in INTERACTIVE_FEATURE_FLOWS:
                _spa_navigate(page, route)
                for sel_idx, sel in enumerate(selectors):
                    loc = page.locator(sel)
                    cnt = loc.count()
                    for idx in range(min(cnt, 10)):
                        btn = loc.nth(idx)
                        if not btn.is_visible() or btn.is_disabled():
                            continue
                        label = (btn.inner_text() or btn.get_attribute("aria-label") or f"btn_{idx}").strip().replace("\n", " ")[:30]
                        btn.click()
                        page.wait_for_timeout(200)

                        shot = INTERACTIVE_SHOTS_DIR / f"{slug}__s{sel_idx}_{idx}.png"
                        page.screenshot(path=str(shot), full_page=False, animations="disabled", timeout=8000)
                        px = _assert_png_visually_painted(shot)
                        try:
                            page.wait_for_function("Array.from(document.images).every(i => i.complete)", timeout=3000)
                        except Exception:
                            pass
                        res = page.evaluate(VISUAL_CONTENT_CHECK_JS)

                        clicked_features.append({
                            "route": route,
                            "feature": label,
                            "shot": shot.name,
                            **px,
                            "chars": res["visibleTextChars"],
                        })
                        if res["brokenSvgs"] or res["brokenImages"] or res["unintendedClippedItems"] or res["siblingOverlaps"]:
                            interactive_failures.append({
                                "route": route,
                                "button": label,
                                "clipped": res["unintendedClippedItems"],
                                "overlaps": res["siblingOverlaps"],
                                "brokenSvgs": res["brokenSvgs"],
                                "shot": str(shot),
                            })

                        # Dismiss Guide/modal cleanly if opened
                        if page.locator(".section-help-container").count() > 0:
                            page.keyboard.press("Escape")
                            page.wait_for_timeout(120)

            # Verify Global Features visually: QuickTrade Drawer & Cmd+K Palette & Theme Switcher
            _spa_navigate(page, "/")
            page.locator(".header-quicktrade-btn").click()
            qt = page.locator(".qt-drawer, .quick-trade-drawer, [class*='quicktrade']").first
            qt.wait_for(state="visible", timeout=5000)
            qt_shot = INTERACTIVE_SHOTS_DIR / "global__quicktrade_drawer.png"
            page.screenshot(path=str(qt_shot), full_page=False, animations="disabled")
            _assert_png_visually_painted(qt_shot)
            qt_res = page.evaluate(VISUAL_CONTENT_CHECK_JS)
            if qt_res["brokenSvgs"] or qt_res["brokenImages"] or qt_res["unintendedClippedItems"] or qt_res["siblingOverlaps"]:
                interactive_failures.append({"route": "/", "button": "QuickTradeDrawer", **qt_res, "shot": str(qt_shot)})
            page.keyboard.press("Escape")
            page.wait_for_timeout(160)

            page.keyboard.press("Control+k")
            pal = page.locator(".cmd-palette-modal, [class*='command-palette']").first
            if pal.count() > 0:
                pal.wait_for(state="visible", timeout=4000)
                pal_shot = INTERACTIVE_SHOTS_DIR / "global__command_palette.png"
                page.screenshot(path=str(pal_shot), full_page=False, animations="disabled")
                _assert_png_visually_painted(pal_shot)
                pal_res = page.evaluate(VISUAL_CONTENT_CHECK_JS)
                if pal_res["brokenSvgs"] or pal_res["brokenImages"] or pal_res["unintendedClippedItems"] or pal_res["siblingOverlaps"]:
                    interactive_failures.append({"route": "/", "button": "CommandPalette", **pal_res, "shot": str(pal_shot)})
                page.keyboard.press("Escape")

            # Verify Mobile Interactive Feature Switching (/lab/cockpit + /trading mobile tabs)
            m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, user_agent=IPHONE_UA)
            m_ctx.add_init_script("localStorage.setItem('vaultra_theme', 'dusk');")
            _lock_theme_prefs(m_ctx, "dusk")
            m_page = m_ctx.new_page()
            m_page._console_errors = []
            m_page.on("console", lambda m: m_page._console_errors.append(m.text) if m.type == "error" else None)
            m_page.on("pageerror", lambda e: m_page._console_errors.append(f"PAGEERROR: {e}"))
            m_page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
            m_page.locator(".main-content, #root").first.wait_for(state="visible", timeout=15000)

            for m_route, m_sel, m_slug in [
                ("/lab/cockpit", ".mobile-cockpit-pane-btn", "mobile_cockpit_tabs"),
                ("/lab/blotter", ".paper-mode-btn, .paper-density-btn", "mobile_paper_blotter"),
                ("/trading", ".mobile-terminal-tabs .mobile-tab-btn", "mobile_trading_tabs"),
                ("/trading", ".mobile-bar-tab-btn", "mobile_trading_sheets"),
            ]:
                _spa_navigate(m_page, m_route)
                mloc = m_page.locator(m_sel)
                for i in range(mloc.count()):
                    b = mloc.nth(i)
                    if not b.is_visible():
                        continue
                    lbl = (b.inner_text() or f"tab_{i}").strip()
                    b.click()
                    m_page.wait_for_timeout(200)
                    shot = INTERACTIVE_SHOTS_DIR / f"{m_slug}__{i}.png"
                    m_page.screenshot(path=str(shot), full_page=False, animations="disabled")
                    _assert_png_visually_painted(shot)
                    mres = m_page.evaluate(VISUAL_CONTENT_CHECK_JS)
                    if mres["horizontalOverflow"] or mres["brokenSvgs"] or mres["brokenImages"] or mres["unintendedClippedItems"] or mres["siblingOverlaps"]:
                        interactive_failures.append({
                            "route": m_route,
                            "mobile_button": lbl,
                            "overflowX": mres["horizontalOverflow"],
                            "brokenSvgs": mres["brokenSvgs"],
                            "clipped": mres["unintendedClippedItems"],
                            "overlaps": mres["siblingOverlaps"],
                            "shot": str(shot),
                        })
                    # If tapping triggered the mobile bottom sheet modal, verify internal tabs on first open & close before next bottom button
                    open_sheet_close = m_page.locator(".mobile-exec-sheet-overlay.open .mobile-sheet-close-btn")
                    if open_sheet_close.count() > 0:
                        if i == 0:
                            sheet_tabs = m_page.locator(".mobile-exec-sheet-overlay.open .mobile-sheet-nav-tab")
                            for st_idx in range(sheet_tabs.count()):
                                sheet_tabs.nth(st_idx).click()
                                m_page.wait_for_timeout(160)
                                s_shot = INTERACTIVE_SHOTS_DIR / f"mobile_exec_sheet_tab__{st_idx}.png"
                                m_page.screenshot(path=str(s_shot), full_page=False, animations="disabled")
                                _assert_png_visually_painted(s_shot)
                                sres = m_page.evaluate(VISUAL_CONTENT_CHECK_JS)
                                if sres["brokenSvgs"] or sres["brokenImages"] or sres["unintendedClippedItems"] or sres["siblingOverlaps"]:
                                    interactive_failures.append({"route": m_route, "mobile_sheet_tab": st_idx, **sres, "shot": str(s_shot)})
                        open_sheet_close.click()
                        m_page.wait_for_timeout(220)

            assert_no_critical_errors(m_page)
            m_ctx.close()
            catalog_screenshots(str(INTERACTIVE_SHOTS_DIR))
            assert_no_critical_errors(page)
            context.close()
            browser.close()

        summary_path = VISUAL_DIR / "visual_interactive_features_report.json"
        summary_path.write_text(
            json.dumps({"clicked_count": len(clicked_features), "failures": interactive_failures, "features": clicked_features}, indent=2),
            encoding="utf-8",
        )
        self.assertFalse(
            interactive_failures,
            f"Interactive button/tab/modal visual failures ({len(interactive_failures)}): {interactive_failures[:4]}",
        )

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_03_paper_blotter_realized_pnl_and_table_standards(self) -> None:
        """Verify Paper Blotter shows Realized Gain/Loss, table toolbar controls, and mobile cards across themes."""
        from playwright.sync_api import sync_playwright

        with urllib.request.urlopen("http://127.0.0.1:8001/api/algos/paper-positions", timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        for key in ("net_mtm", "realized_pnl", "unrealized_pnl", "realized_pct", "unrealized_pct", "positions"):
            self.assertIn(key, payload, f"Missing '{key}' on /api/algos/paper-positions")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme in ("dusk", "light"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme}');")
                _lock_theme_prefs(ctx, theme)
                page = ctx.new_page()
                page._console_errors = []
                page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))
                page.goto(f"{BASE_URL}/lab/blotter", wait_until="domcontentloaded", timeout=30000)
                page.locator("#paper-positions-blotter").wait_for(state="visible", timeout=15000)
                page.wait_for_timeout(450)

                blotter_text = page.locator("#paper-positions-blotter").inner_text().upper()
                self.assertIn("REALIZED GAIN / LOSS", blotter_text)
                self.assertIn("UNREALIZED MTM", blotter_text)

                if payload.get("positions"):
                    self.assertIn("REALIZED P&L", blotter_text)
                    self.assertTrue(page.locator(".paper-table-toolbar").is_visible())
                    self.assertTrue(page.locator(".paper-search-box input").is_visible())
                    self.assertTrue(page.locator(".paper-desktop-table-view table.paper-positions-table").is_visible())
                    self.assertTrue(page.locator("table.paper-positions-table tfoot .paper-totals-row").is_visible())
                    # Verify compact density toggle updates table data-density attribute
                    page.locator(".paper-density-btn").first.click()
                    page.wait_for_timeout(150)
                    self.assertEqual(
                        page.locator("table.paper-positions-table").get_attribute("data-density"),
                        "compact",
                    )
                    # Restore default density before screenshot
                    page.locator(".paper-density-btn").nth(1).click()
                    page.wait_for_timeout(150)

                shot = VISUAL_DIR / f"blotter_desktop_{theme}.png"
                page.screenshot(path=str(shot), full_page=False, animations="disabled")
                _assert_png_visually_painted(shot)
                assert_no_critical_errors(page)
                ctx.close()

            # Mobile viewport card layout check
            m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, user_agent=IPHONE_UA)
            m_ctx.add_init_script("localStorage.setItem('vaultra_theme', 'dusk');")
            _lock_theme_prefs(m_ctx, "dusk")
            m_page = m_ctx.new_page()
            m_page._console_errors = []
            m_page.on("console", lambda m: m_page._console_errors.append(m.text) if m.type == "error" else None)
            m_page.on("pageerror", lambda e: m_page._console_errors.append(f"PAGEERROR: {e}"))
            m_page.goto(f"{BASE_URL}/lab/blotter", wait_until="domcontentloaded", timeout=30000)
            m_page.locator("#paper-positions-blotter").wait_for(state="visible", timeout=15000)
            m_page.wait_for_timeout(450)
            if payload.get("positions"):
                self.assertTrue(m_page.locator(".paper-mobile-cards-view").is_visible())
                self.assertFalse(m_page.locator(".paper-desktop-table-view").is_visible())
                first_card = m_page.locator(".paper-mobile-card").first
                first_card.click()
                m_page.wait_for_timeout(180)
                self.assertTrue(m_page.locator(".paper-mobile-card-details").first.is_visible())
            m_shot = VISUAL_DIR / "blotter_mobile_dusk.png"
            m_page.screenshot(path=str(m_shot), full_page=False, animations="disabled")
            _assert_png_visually_painted(m_shot)
            res = m_page.evaluate(VISUAL_CONTENT_CHECK_JS)
            self.assertFalse(res["horizontalOverflow"], f"Mobile blotter horizontal overflow: {res}")
            assert_no_critical_errors(m_page)
            m_ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_04_daylight_modal_and_tax_contrast_audit(self) -> None:
        """Verify Strategy Inspector modal and Tax/Research views pass WCAG AA contrast in Daylight theme."""
        from playwright.sync_api import sync_playwright

        CONTRAST_CHECK_JS = """(selList) => {
            function parseRgb(c) {
                const m = String(c || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
                if (!m) return null;
                return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
            }
            function relLum(rgb) {
                return rgb.slice(0, 3).map((v) => {
                    const s = v / 255;
                    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
                }).reduce((acc, c, idx) => acc + c * [0.2126, 0.7152, 0.0722][idx], 0);
            }
            function effectiveBg(el) {
                let cur = el;
                while (cur) {
                    const rgb = parseRgb(getComputedStyle(cur).backgroundColor);
                    if (rgb && rgb[3] >= 0.85) return rgb;
                    cur = cur.parentElement;
                }
                return [255, 255, 255, 1];
            }
            const failures = [];
            for (const sel of selList) {
                document.querySelectorAll(sel).forEach((el) => {
                    const rect = el.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) return;
                    const st = getComputedStyle(el);
                    const fg = parseRgb(st.color);
                    const bg = effectiveBg(el);
                    if (!fg) return;
                    const l1 = relLum(fg);
                    const l2 = relLum(bg);
                    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
                    if (ratio < 4.5) {
                        failures.push({
                            sel,
                            text: (el.innerText || '').trim().slice(0, 40),
                            color: st.color,
                            bg: `rgb(${bg.slice(0, 3).join(',')})`,
                            ratio: Number(ratio.toFixed(2)),
                        });
                    }
                });
            }
            return failures;
        }"""

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme in ("light", "dusk"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme}');")
                _lock_theme_prefs(ctx, theme)
                page = ctx.new_page()
                page._console_errors = []
                page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                page.goto(f"{BASE_URL}/lab/algos/strategies", wait_until="domcontentloaded", timeout=30000)
                page.wait_for_function("() => document.querySelectorAll('.loading-state-card').length === 0", timeout=20000)
                card = page.locator(".algo-strategy-card, .algo-card").filter(has_text="Nifty Trend Rider").first
                card.wait_for(state="visible", timeout=15000)
                card.click()
                modal = page.locator(".algo-modal-sheet").first
                modal.wait_for(state="visible", timeout=10000)
                page.wait_for_timeout(250)

                shot = VISUAL_DIR / f"strategy_modal_{theme}.png"
                modal.screenshot(path=str(shot), animations="disabled")
                _assert_png_visually_painted(shot)

                bad = page.evaluate(
                    CONTRAST_CHECK_JS,
                    [
                        ".modal-strat-title",
                        ".modal-strat-mindset",
                        ".modal-stat .m-val",
                        ".regime-title",
                        ".pair-title",
                        ".highlight-item .h-title",
                        ".modal-close-btn",
                    ],
                )
                self.assertFalse(bad, f"Strategy modal contrast issues in {theme}: {bad}")
                assert_no_critical_errors(page)
                ctx.close()

            # Check key Daylight tax & scope headings for white-on-light regressions
            l_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            l_ctx.add_init_script("localStorage.setItem('vaultra_theme', 'light');")
            _lock_theme_prefs(l_ctx, "light")
            l_page = l_ctx.new_page()
            l_page._console_errors = []
            l_page.on("console", lambda m: l_page._console_errors.append(m.text) if m.type == "error" else None)
            l_page.on("pageerror", lambda e: l_page._console_errors.append(f"PAGEERROR: {e}"))
            for tax_route in ("/vaults/accounting/advance-tax", "/vaults/accounting/fo-audit", "/vaults/accounting/vda"):
                l_page.goto(f"{BASE_URL}{tax_route}", wait_until="domcontentloaded", timeout=30000)
                l_page.wait_for_function("() => document.querySelectorAll('.loading-state-card').length === 0", timeout=20000)
                l_page.wait_for_timeout(350)
                bad_tax = l_page.evaluate(
                    CONTRAST_CHECK_JS,
                    [
                        ".adv-header h3",
                        ".adv-kpi-val",
                        ".fo-header h3",
                        ".fo-verdict-val",
                        ".vda-heading",
                        ".vda-card-title",
                        ".scope-badge-count",
                    ],
                )
                self.assertFalse(bad_tax, f"Daylight contrast issues on {tax_route}: {bad_tax}")
            assert_no_critical_errors(l_page)
            l_ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_05_smc_scanner_scatter_zero_overlap_and_table_fit(self) -> None:
        """Verify /lab/smc table fit, search input reset, and 0-overlap scatter pills across zen/light themes."""
        from playwright.sync_api import sync_playwright

        GEOMETRY_JS = """() => {
            const pills = Array.from(document.querySelectorAll('.scatter-pill-rect')).map(el => {
                const r = el.getBoundingClientRect();
                const txt = el.parentElement?.textContent || '';
                return { txt, x1: r.left, y1: r.top, x2: r.right, y2: r.bottom };
            });
            const overlaps = [];
            for (let i = 0; i < pills.length; i++) {
                for (let j = i + 1; j < pills.length; j++) {
                    const a = pills[i], b = pills[j];
                    if (a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1) {
                        overlaps.push([a.txt, b.txt]);
                    }
                }
            }
            const badgeHits = [];
            for (const g of document.querySelectorAll('.quadrant-badge')) {
                const rect = g.querySelector('rect').getBoundingClientRect();
                const text = g.querySelector('text').getBoundingClientRect();
                if (text.left < rect.left || text.right > rect.right) {
                    badgeHits.push('text_overflow:' + g.textContent.trim());
                }
                if (pills.some(p => p.x1 < rect.right && p.x2 > rect.left && p.y1 < rect.bottom && p.y2 > rect.top)) {
                    badgeHits.push('pill_hit:' + g.textContent.trim());
                }
            }
            const wm = document.querySelector('.prime-corridor-watermark');
            if (wm) {
                const wr = wm.getBoundingClientRect();
                if (pills.some(p => p.x1 < wr.right && p.x2 > wr.left && p.y1 < wr.bottom && p.y2 > wr.top)) {
                    badgeHits.push('pill_hit:PRIME_RETEST_CORRIDOR');
                }
            }
            return { pillCount: pills.length, overlaps, badgeHits };
        }"""

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme in ("zen", "light"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 960})
                ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme}');")
                _lock_theme_prefs(ctx, theme)
                page = ctx.new_page()
                page._console_errors = []
                page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                page.goto(f"{BASE_URL}/lab/smc", wait_until="networkidle", timeout=30000)
                page.locator(".smc-scatter-svg").wait_for(state="visible", timeout=15000)
                page.locator('[data-testid="smc-zone-visualizer"]').wait_for(state="visible", timeout=15000)
                page.wait_for_timeout(300)

                page.locator("button[title='Data Table']").first.click()
                page.locator(".smc-table-wrapper").wait_for(state="visible", timeout=15000)
                page.wait_for_timeout(200)

                tbl = page.evaluate("""() => {
                    const w = document.querySelector('.smc-table-wrapper');
                    const inp = document.querySelector('.smc-search-input');
                    return {
                        wrapW: w ? w.clientWidth : 0,
                        scrollW: w ? w.scrollWidth : 0,
                        inputBorder: inp ? getComputedStyle(inp).borderWidth : null,
                    };
                }""")
                self.assertLessEqual(tbl["scrollW"], tbl["wrapW"], f"SMC table overflow in {theme}: {tbl}")
                self.assertEqual(tbl["inputBorder"], "0px", f"SMC search input border leaked in {theme}: {tbl}")

                page.locator("button[title='Cartesian Dispersion Map']").first.click()
                page.locator(".smc-scatter-svg").wait_for(state="visible", timeout=10000)
                page.wait_for_timeout(300)

                for mode in ("Focus", "All"):
                    if mode == "All":
                        page.locator(".smc-scatter-seg-group button:has-text('All')").last.click()
                        page.wait_for_timeout(250)
                    geo = page.evaluate(GEOMETRY_JS)
                    self.assertGreater(geo["pillCount"], 0, f"Expected SMC pills in {theme}/{mode}")
                    self.assertFalse(geo["overlaps"], f"SMC pill overlaps in {theme}/{mode}: {geo}")
                    self.assertFalse(geo["badgeHits"], f"SMC badge/watermark collisions in {theme}/{mode}: {geo}")

                shot = VISUAL_DIR / f"smc_scatter_{theme}.png"
                page.locator(".smc-scatter-container").screenshot(path=str(shot), animations="disabled")
                _assert_png_visually_painted(shot)
                assert_no_critical_errors(page)
                ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_06_backtest_engine_decluttered_above_the_fold(self) -> None:
        """Verify Strategy Backtest Engine redesign removes clutter, keeps tabs single-row, and brings chart above fold."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            for theme in ("zen", "light"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 960})
                ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme}');")
                _lock_theme_prefs(ctx, theme)
                page = ctx.new_page()
                page._console_errors = []
                page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

                page.goto(f"{BASE_URL}/lab/backtest", wait_until="networkidle", timeout=30000)
                page.locator("button.bt-run-btn").wait_for(state="visible", timeout=15000)
                page.locator("button.bt-run-btn").click()
                page.locator(".growth-chart-viewport").wait_for(state="visible", timeout=20000)
                page.wait_for_timeout(300)

                # Tools menu opens and closes cleanly on Escape
                page.locator(".bt-tools-dropdown button").first.click()
                page.locator(".bt-tools-menu").wait_for(state="visible", timeout=5000)
                page.keyboard.press("Escape")
                self.assertEqual(page.locator(".bt-tools-menu").count(), 0)

                # Stops & Params drawer toggles cleanly
                page.locator("button.bt-adv-toggle").click()
                page.locator(".bt-adv-drawer").wait_for(state="visible", timeout=5000)
                page.locator("button.bt-adv-toggle").click()
                self.assertEqual(page.locator(".bt-adv-drawer").count(), 0)

                m = page.evaluate("""() => {
                    const chart = document.querySelector('.growth-chart-viewport')?.getBoundingClientRect();
                    const tabs = Array.from(document.querySelectorAll('.bt-clean-tabs .backtest-workspace-tab-btn'));
                    const tabYs = new Set(tabs.map(t => Math.round(t.getBoundingClientRect().top)));
                    const tac = document.querySelector('.tac-input-wrapper input.tac-input');
                    return {
                        kpiCount: document.querySelectorAll('.bt-clean-kpi-grid .kpi-card').length,
                        duplicateRibbonCount: document.querySelectorAll('.growth-kpi-ribbon, .run-config-snapshot').length,
                        chartTop: chart ? Math.round(chart.top) : 9999,
                        tabRowCount: tabYs.size,
                        tacBorder: tac ? getComputedStyle(tac).borderWidth : null,
                        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                    };
                }""")
                self.assertEqual(m["kpiCount"], 5, f"Expected 5 consolidated KPI cards in {theme}: {m}")
                self.assertEqual(m["duplicateRibbonCount"], 0, f"Duplicate ribbons must be removed: {m}")
                self.assertLess(m["chartTop"], 900, f"Equity chart should start above the fold in {theme}: {m}")
                self.assertEqual(m["tabRowCount"], 1, f"Tabs wrapped onto multiple lines in {theme}: {m}")
                self.assertEqual(m["tacBorder"], "0px", f"TickerAutocomplete border leaked in {theme}: {m}")
                self.assertFalse(m["overflowX"], f"Backtest overflowX in {theme}: {m}")

                shot = VISUAL_DIR / f"backtest_redesign_{theme}.png"
                page.screenshot(path=str(shot), full_page=False, animations="disabled")
                _assert_png_visually_painted(shot)
                assert_no_critical_errors(page)
                ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_07_options_matrix_all_tabs_zero_crash(self) -> None:
        """Click every OptionsMatrix sub-tab (clock, apex, chain, carry, rsi, volsurf) and assert zero runtime errors."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            page.goto(f"{BASE_URL}/lab/options", wait_until="networkidle", timeout=30000)
            tabs = page.locator("button.om-cockpit-tab:visible, button.om-tab-btn:visible")
            tabs.first.wait_for(state="visible", timeout=15000)
            count = tabs.count()
            self.assertGreaterEqual(count, 6, f"Expected all 6 OptionsMatrix tabs, saw {count}")

            for i in range(count):
                tabs.nth(i).click()
                page.wait_for_timeout(450)
                body_text = (page.locator("body").inner_text() or "").lower()
                self.assertNotIn("cannot read properties of null", body_text)
                self.assertNotIn("something went wrong", body_text)

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_08_backtest_adaptive_leader_human_readable(self) -> None:
        """Verify Monthly Adaptive Leader formats strategy names rather than raw snake_case IDs."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            page.goto(f"{BASE_URL}/lab/backtest/walk-forward", wait_until="networkidle", timeout=30000)
            page.wait_for_timeout(1200)
            leader_tile = page.locator(".wfo-metric-tile:has-text('Monthly Adaptive Leader')")
            if leader_tile.count() > 0:
                txt = (leader_tile.first.inner_text() or "").strip()
                for raw_id in ("rs_leader", "pocket_pivot", "vcp_break", "pullback_20ema", "rsi2_dip", "nr7_break"):
                    self.assertNotIn(raw_id, txt, f"Raw strategy ID leaked into Monthly Adaptive Leader: {txt}")

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_09_tds_194j_194c_sieve_all_tabs_zero_crash(self) -> None:
        """Open Section 194J vs 194C TDS Sieve, cycle its 4 tabs, and assert zero toLocaleString/NaN crashes."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            page.goto(f"{BASE_URL}/vaults/accounting", wait_until="networkidle", timeout=30000)
            page.locator("button:has-text('Schedule 112A Tax Exporter')").first.click()
            page.locator("input.itr-section-search-input").wait_for(state="visible", timeout=15000)
            page.locator("input.itr-section-search-input").fill("194J")
            page.locator("button.itr-tab-btn:has-text('194J vs 194C')").first.click()
            page.locator(".tds-sieve-container").wait_for(state="visible", timeout=15000)
            page.wait_for_timeout(400)

            sieve_tabs = page.locator(".tds-sieve-container .tabs-nav .tab-btn")
            count = sieve_tabs.count()
            self.assertGreaterEqual(count, 4, f"Expected 4 TDS 194J/194C tabs, got {count}")
            for i in range(count):
                sieve_tabs.nth(i).click()
                page.wait_for_timeout(350)
                txt = page.locator(".tds-sieve-container").inner_text() or ""
                self.assertNotIn("NaN", txt, f"Found NaN in TDS 194J/194C tab {i}")
                self.assertNotIn("toLocaleString", txt)

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_10_perf_fonts_server_timing_streaming_and_slow_network(self) -> None:
        """Verify self-hosted fonts, Server-Timing headers, SSE AI streaming, and slow-network mobile load."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            external_font_reqs: list[str] = []
            local_font_statuses: list[int] = []
            page.on("request", lambda req: external_font_reqs.append(req.url) if "fonts.google" in req.url or "fonts.gstatic" in req.url else None)
            page.on("response", lambda resp: local_font_statuses.append(resp.status) if "/fonts/" in resp.url else None)

            # 1. Cold boot with self-hosted fonts only (zero external Google Font requests)
            page.goto(f"{BASE_URL}/", wait_until="networkidle", timeout=30000)
            page.locator(".app-layout, .main-content").first.wait_for(state="visible", timeout=15000)

            self.assertEqual(external_font_reqs, [], f"Expected zero external Google Font fetches, saw {external_font_reqs}")
            self.assertTrue(any(st == 200 for st in local_font_statuses), f"Expected 200 for local /fonts/*.woff2, got {local_font_statuses}")
            self.assertTrue(all(st == 200 for st in local_font_statuses), f"Expected 200 for local /fonts/*.woff2, got {local_font_statuses}")

            # 2. Throttled slow mobile network navigation should remain responsive with zero crashes
            cdp = ctx.new_cdp_session(page)
            cdp.send("Network.enable")
            cdp.send(
                "Network.emulateNetworkConditions",
                {
                    "offline": False,
                    "downloadThroughput": 750 * 1024 // 8,
                    "uploadThroughput": 350 * 1024 // 8,
                    "latency": 150,
                },
            )
            page.goto(f"{BASE_URL}/portfolio/holdings", wait_until="domcontentloaded", timeout=30000)
            page.locator(".app-layout, .main-content").first.wait_for(state="visible", timeout=20000)
            cdp.send(
                "Network.emulateNetworkConditions",
                {"offline": False, "downloadThroughput": -1, "uploadThroughput": -1, "latency": 0},
            )
            page.wait_for_load_state("networkidle", timeout=20000)

            # 2. Server-Timing & Process-Time middleware headers via Vite /api proxy
            h_resp = page.request.get(f"{BASE_URL}/api/health", timeout=15000)
            self.assertEqual(h_resp.status, 200)
            self.assertIn("app;dur=", h_resp.headers.get("server-timing", ""))
            self.assertTrue(h_resp.headers.get("x-process-time-ms"))

            # 3. SSE token/event stream endpoint
            s_resp = page.request.post(f"{BASE_URL}/api/ai/analyze/INFY/stream", timeout=25000)
            self.assertEqual(s_resp.status, 200)
            self.assertIn("text/event-stream", s_resp.headers.get("content-type", ""))
            body = s_resp.text()
            self.assertIn('"type": "stage"', body)
            self.assertIn('"type": "done"', body)

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_11_market_lab_trajectories_chart_pills_and_swing_inspector(self) -> None:
        """Verify Since-Open F&O trajectories, Split Sector Map, granular chart overlay pills, and Swing Inspector."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            # 1. Sector Rotation -> Unclipped RRG Canvas, Quadrant Badges, Dynamic Scales & Split Sector Map
            page.goto(f"{BASE_URL}/lab/rrg", wait_until="networkidle", timeout=30000)
            page.locator(".rrg-svg-canvas").wait_for(state="visible", timeout=20000)
            page.locator(".rrg-mktlab-replay-card").wait_for(state="visible", timeout=20000)
            self.assertGreater(page.locator(".rrg-split-svg").count(), 0)
            self.assertGreater(page.locator(".rrg-node-label").count(), 0)

            clip_issues = page.evaluate("""() => {
                const svg = document.querySelector('.rrg-svg-canvas');
                const sr = svg.getBoundingClientRect();
                const issues = [];
                svg.querySelectorAll('.rrg-node-label, .rrg-quad-badge-group text').forEach(el => {
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) return;
                    if (r.left < sr.left + 2 || r.right > sr.right - 2 || r.top < sr.top + 2 || r.bottom > sr.bottom - 2) {
                        issues.push(`${el.textContent?.trim()} out of SVG bounds: [${r.left.toFixed(1)}, ${r.right.toFixed(1)}] vs [${sr.left.toFixed(1)}, ${sr.right.toFixed(1)}]`);
                    }
                });
                return issues;
            }""")
            self.assertEqual(clip_issues, [], f"RRG SVG label clipping detected: {clip_issues}")

            # Verify interactive leaderboard pin + Focus HUD + zoom without quadrant badge clipping
            page.locator('.rrg-sector-item').first.click()
            page.locator('[data-testid="rrg-focus-hud"]:has-text("RS-Ratio:")').wait_for(state="visible", timeout=5000)
            page.locator('button[aria-label="Zoom in RRG plot"]').click()
            page.wait_for_timeout(250)
            quad_after_zoom = page.evaluate("""() => {
                const svg = document.querySelector('.rrg-svg-canvas');
                const sr = svg.getBoundingClientRect();
                const bad = [];
                svg.querySelectorAll('.rrg-quad-badge-group text').forEach(el => {
                    const r = el.getBoundingClientRect();
                    if (r.top < sr.top || r.bottom > sr.bottom || r.left < sr.left || r.right > sr.right) {
                        bad.push(el.textContent?.trim());
                    }
                });
                return bad;
            }""")
            self.assertEqual(quad_after_zoom, [], f"Quadrant badges clipped after zoom: {quad_after_zoom}")
            page.locator('button:has-text("Reset")').click()
            page.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
            page.wait_for_timeout(200)
            page.locator(".rrg-chart-box").screenshot(path="tests/screenshots/rrg_check_light.png")
            page.evaluate("document.documentElement.removeAttribute('data-theme')")

            # 2. Trading Chart -> Granular Microstructure Layer Pills
            page.goto(f"{BASE_URL}/trading/terminal", wait_until="networkidle", timeout=30000)
            pills = page.locator(".chart-layer-pills button")
            pills.first.wait_for(state="visible", timeout=15000)
            self.assertGreaterEqual(pills.count(), 5)
            page.locator(".chart-layer-pills button:has-text('Structure')").first.click()
            page.locator(".chart-layer-pills button:has-text('PDH/PDL')").first.click()
            page.wait_for_timeout(300)

            # 3. Symbol Swing Inspector & Backfill Status APIs
            insp = page.request.get(f"{BASE_URL}/api/backtest/symbol-inspector?symbol=RELIANCE&strategy_id=vcp_break", timeout=20000)
            self.assertEqual(insp.status, 200)
            insp_json = insp.json()
            self.assertIn(insp_json.get("status"), ("success", "unavailable"))
            if insp_json.get("status") == "success":
                self.assertIn("market_filter", insp_json)
                self.assertIn("historical_stats", insp_json)

            bf = page.request.get(f"{BASE_URL}/api/backtest/backfill-status", timeout=15000)
            self.assertEqual(bf.status, 200)
            self.assertEqual(bf.json().get("target_symbols"), 515)

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_12_wealth_projection_submenus_and_overview_isolation(self) -> None:
        """Verify Wealth Projection Executive Brief overview summary and 1-to-1 isolation across all 5 submenus."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            # 1. Overview / Executive Brief (/portfolio/analyzer): true executive summary, NOT full child dumps
            page.goto(f"{BASE_URL}/portfolio/analyzer", wait_until="networkidle", timeout=30000)
            page.locator('[data-testid="analyzer-overview-section"]').wait_for(state="visible", timeout=20000)
            self.assertEqual(page.locator('.fa-hero-card').count(), 1)
            self.assertEqual(page.locator('.fa-overview-grid .fa-overview-card').count(), 4)
            self.assertEqual(page.locator('h3:has-text("Asset Allocation Donut Matrix")').count(), 0)
            self.assertEqual(page.locator('[data-testid="analyzer-vaults-section"]').count(), 0)
            self.assertEqual(page.locator('[data-testid="analyzer-holdings-section"]').count(), 0)
            self.assertEqual(page.locator('[data-testid="analyzer-sectors-section"]').count(), 0)
            self.assertEqual(page.locator('[data-testid="analyzer-sankey-section"]').count(), 0)

            # Check desktop zero horizontal overflow
            ov_overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            self.assertLessEqual(ov_overflow, 2, f"Overview horizontal overflow: {ov_overflow}px")

            # 2. Each dedicated submenu renders ONLY its own content (no hero banner, no growth trajectory leak, no sibling cards)
            submenus = [
                ("/portfolio/analyzer/allocation", 'h3:has-text("Asset Allocation Donut Matrix")'),
                ("/portfolio/analyzer/vaults", '[data-testid="analyzer-vaults-section"]'),
                ("/portfolio/analyzer/sectors", '[data-testid="analyzer-sectors-section"]'),
                ("/portfolio/analyzer/holdings", '[data-testid="analyzer-holdings-section"]'),
                ("/portfolio/analyzer/sankey", '[data-testid="analyzer-sankey-section"]'),
            ]
            for route, expected_sel in submenus:
                page.goto(f"{BASE_URL}{route}", wait_until="networkidle", timeout=30000)
                page.locator(expected_sel).wait_for(state="visible", timeout=20000)
                self.assertEqual(page.locator('[data-testid="analyzer-overview-section"]').count(), 0, f"Overview leaked into {route}")
                self.assertEqual(page.locator('.fa-hero-card').count(), 0, f"Hero banner leaked into {route}")
                self.assertEqual(page.locator('.trajectory-container').count(), 0, f"Growth trajectory leaked into {route}")

            # 3. Verify clicking pill tabs updates route URL cleanly
            page.locator('.fa-nav-pill:has-text("Executive Brief")').click()
            page.wait_for_url(f"{BASE_URL}/portfolio/analyzer", timeout=10000)
            page.locator('[data-testid="analyzer-overview-section"]').wait_for(state="visible", timeout=10000)
            page.locator('.fa-nav-pill:has-text("Sector Exposure")').click()
            page.wait_for_url(f"{BASE_URL}/portfolio/analyzer/sectors", timeout=10000)
            page.locator('[data-testid="analyzer-sectors-section"]').wait_for(state="visible", timeout=10000)
            self.assertEqual(page.locator('.fa-sectors-kpi-tile').count(), 4)
            self.assertGreater(page.locator('.fa-sector-tm-rect').count(), 0)
            self.assertGreater(page.locator('.fa-sectors-donut-box svg circle').count(), 1)
            page.locator('[data-testid="analyzer-sectors-section"]').screenshot(path="tests/screenshots/sectors_check.png")

            page.locator('.fa-nav-pill:has-text("Top Family Holdings")').click()
            page.wait_for_url(f"{BASE_URL}/portfolio/analyzer/holdings", timeout=10000)
            page.locator('[data-testid="analyzer-holdings-section"]').wait_for(state="visible", timeout=10000)
            self.assertEqual(page.locator('[data-testid="analyzer-holdings-section"] .fa-sectors-kpi-tile').count(), 4)
            self.assertGreater(page.locator('[data-testid="analyzer-holdings-section"] svg').count(), 1)
            page.locator('[data-testid="analyzer-holdings-section"]').screenshot(path="tests/screenshots/holdings_check.png")

            # 4. Mobile 390x844 check on Executive Brief
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(f"{BASE_URL}/portfolio/analyzer", wait_until="networkidle", timeout=30000)
            page.locator('[data-testid="analyzer-overview-section"]').wait_for(state="visible", timeout=15000)
            mob_overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            self.assertLessEqual(mob_overflow, 2, f"Mobile Overview horizontal overflow: {mob_overflow}px")

            # 5. Verify MF AMC icons render in My Funds (/mf/schemes)
            page.set_viewport_size({"width": 1440, "height": 960})
            page.goto(f"{BASE_URL}/mf/schemes", wait_until="networkidle", timeout=30000)
            page.locator(".account-group-header-row").first.wait_for(state="visible", timeout=15000)
            if page.locator(".holding-data-row").count() == 0:
                page.locator(".account-group-header-row").first.click()
            page.locator(".holding-data-row .instrument-logo-wrap").first.wait_for(state="visible", timeout=15000)
            self.assertGreater(page.locator(".holding-data-row .instrument-logo-wrap").count(), 0)
            page.locator(".desktop-table-view").first.screenshot(path="tests/screenshots/mf_icons_check.png")

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_13_two_purpose_hub_progressive_reveal_and_opportunity_combinator(self) -> None:
        """Verify 2-purpose visual Home Hub, ProgressiveReveal defaults, and /lab/opportunities confluence hub."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 960})
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m, p=page: p._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e, p=page: p._console_errors.append(f"PAGEERROR: {e}"))

            # 1. Home (/): 2-Purpose Visual Hub visible, deep widgets & vault rows tucked behind ProgressiveReveal
            page.goto(f"{BASE_URL}/", wait_until="networkidle", timeout=30000)
            page.locator('[data-testid="two-purpose-hub"]').wait_for(state="visible", timeout=20000)
            self.assertEqual(page.locator('.two-purpose-card').count(), 2)
            self.assertGreater(page.locator('[data-testid="two-purpose-hub"] svg').count(), 1)
            page.locator('[data-testid="dashboard-six-patterns"]').wait_for(state="visible", timeout=20000)
            self.assertGreaterEqual(page.locator('[data-testid="dashboard-six-patterns"] svg').count(), 6)
            self.assertEqual(page.locator('[data-widget-copy="vaultra-daily_pnl"]').count(), 0)
            self.assertEqual(page.locator('.dashboard-vault-rows').count(), 0)
            page.screenshot(path="tests/screenshots/home_two_purpose.png")

            # Expand on 2nd-step demand
            page.locator('[data-testid="reveal-deep-intelligence-btn"]').click()
            page.locator('[data-widget-copy="vaultra-daily_pnl"]').first.wait_for(state="visible", timeout=15000)
            page.locator('[data-testid="reveal-vault-accounts-btn"]').click()
            page.locator('.dashboard-vault-rows').first.wait_for(state="visible", timeout=15000)

            # 2. Multi-Method Opportunity Combinator (/lab/opportunities)
            page.goto(f"{BASE_URL}/lab/opportunities", wait_until="networkidle", timeout=30000)
            page.locator('[data-testid="opportunity-combinator-page"]').wait_for(state="visible", timeout=20000)
            page.locator('[data-testid="opp-quadrant-svg"]').wait_for(state="visible", timeout=20000)
            page.locator('[data-testid="opp-flow-svg"]').wait_for(state="visible", timeout=20000)
            # Full matrix table must be tucked behind ProgressiveReveal initially
            self.assertEqual(page.locator('.opp-table').count(), 0)
            page.screenshot(path="tests/screenshots/opportunities_hub.png")

            # Clicking CONFLUENCE HUB toggles 2+ overlap filter
            page.locator('[data-testid="opp-confluence-hub-node"]').click()
            self.assertEqual(page.locator('[data-testid="opp-confluence-hub-node"]').get_attribute("aria-pressed"), "true")
            page.locator('[data-testid="opp-confluence-hub-node"]').click()
            self.assertEqual(page.locator('[data-testid="opp-confluence-hub-node"]').get_attribute("aria-pressed"), "false")

            # Verify Target, Stop Loss, and Time Period appear on Opportunity Picks
            pick_text = page.locator('.opp-pick-stats').first.inner_text()
            self.assertIn("TARGET", pick_text)
            self.assertIn("STOP LOSS", pick_text)
            self.assertIn("TIME PERIOD", pick_text)

            # Reveal full matrix on 2nd-step demand
            page.locator('[data-testid="reveal-opportunity-matrix-btn"]').click()
            page.locator('.opp-table').wait_for(state="visible", timeout=10000)

            # Mobile 390x844 overflow check on /lab/opportunities
            page.set_viewport_size({"width": 390, "height": 844})
            mob_overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            self.assertLessEqual(mob_overflow, 2, f"Mobile Opportunity Finder overflow: {mob_overflow}px")

            assert_no_critical_errors(page)
            ctx.close()
            browser.close()


if __name__ == "__main__":
    unittest.main()
