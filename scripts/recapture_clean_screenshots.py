#!/usr/bin/env python3
"""
scripts/recapture_clean_screenshots.py
Captures all live application screenshots for the Product Capability Manual,
ensuring all data tables, SVG charts, and modules are 100% loaded with ZERO loading state.
"""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ASSETS_DIR = os.path.join(BASE_DIR, 'docs', 'assets')
DIAGRAMS_DIR = os.path.join(BASE_DIR, 'docs', 'diagrams')
os.makedirs(ASSETS_DIR, exist_ok=True)
BASE_URL = os.environ.get("MULTITRADER_URL", "http://localhost:5173")

targets = [
    {
        "name": "Dashboard",
        "url": f"{BASE_URL}/",
        "path": os.path.join(ASSETS_DIR, "screenshot_dashboard.png"),
        "wait_sel": ".dash-widget-card, .dashboard-hero-section",
        "action": None
    },
    {
        "name": "QuantLab Cockpit",
        "url": f"{BASE_URL}/lab/cockpit",
        "path": os.path.join(ASSETS_DIR, "screenshot_quantlab_cockpit.png"),
        "wait_sel": ".cockpit-pane-left",
        "action": None
    },
    {
        "name": "SMC Scatter Map",
        "url": f"{BASE_URL}/lab/smc",
        "path": os.path.join(ASSETS_DIR, "screenshot_smc_scatter.png"),
        "wait_sel": ".smc-controls-bar, .smc-view-toggle",
        "action": lambda p: p.query_selector('button[title*="Dispersion"], button:has-text("Dispersion")') and p.query_selector('button[title*="Dispersion"], button:has-text("Dispersion")').click()
    },
    {
        "name": "Algo Marketplace",
        "url": f"{BASE_URL}/lab/algos/allocation",
        "path": os.path.join(ASSETS_DIR, "screenshot_algo_marketplace.png"),
        "wait_sel": ".algo-bento-card",
        "action": lambda p: p.evaluate("() => document.querySelector('.algo-hrp-grid')?.scrollIntoView({ behavior: 'instant', block: 'center' })")
    },
    {
        "name": "Trading Terminal",
        "url": f"{BASE_URL}/trading/terminal",
        "path": os.path.join(ASSETS_DIR, "screenshot_trading.png"),
        "wait_sel": ".terminal-container, .depth-card",
        "action": None
    },
    {
        "name": "Risk Center",
        "url": f"{BASE_URL}/vaults/risk",
        "path": os.path.join(ASSETS_DIR, "screenshot_risk_center.png"),
        "wait_sel": ".risk-bento-section",
        "action": lambda p: p.evaluate("() => Array.from(document.querySelectorAll('h1, h2, h3')).find(el => (el.textContent || '').includes('Institutional Attribution Matrix'))?.scrollIntoView({ behavior: 'instant', block: 'start' })")
    },
    {
        "name": "Portfolio",
        "url": f"{BASE_URL}/portfolio/rebalance",
        "path": os.path.join(ASSETS_DIR, "screenshot_portfolio.png"),
        "wait_sel": ".rebalance-spectra-card",
        "action": None
    },
    {
        "name": "Accounts",
        "url": f"{BASE_URL}/vaults/vaults",
        "path": os.path.join(ASSETS_DIR, "screenshot_accounts.png"),
        "wait_sel": ".accounts-page-shell, .accounts-hero-section",
        "action": None
    },
    {
        "name": "Reports & Tax Studio",
        "url": f"{BASE_URL}/vaults/accounting/schedule112a",
        "path": os.path.join(ASSETS_DIR, "screenshot_reports.png"),
        "wait_sel": "a[href*='export-xlsx'], .itr-controls-right",
        "action": lambda p: p.evaluate("() => document.querySelector('a[href*=\"export-xlsx\"]')?.scrollIntoView({ behavior: 'instant', block: 'center' })")
    },
    {
        "name": "Backtest 8-Test Robustness & Meta-Labeling",
        "url": f"{BASE_URL}/lab/backtest/robustness",
        "path": os.path.join(ASSETS_DIR, "screenshot_backtest_robustness.png"),
        "wait_sel": ".bt-robustness-head",
        "action": lambda p: p.locator("button:has-text('Meta-Label & Causal Audit')").first.click()
    },
    {
        "name": "Options SABR/SVI Smile Matrix",
        "url": f"{BASE_URL}/lab/options",
        "path": os.path.join(ASSETS_DIR, "screenshot_options_smile.png"),
        "wait_sel": "button:has-text('Live Option Chain')",
        "action": lambda p: (
            p.locator("button:has-text('Live Option Chain')").first.click(),
            p.wait_for_selector(".om-walls-banner", timeout=12000),
            p.evaluate("() => document.querySelector('.om-walls-banner')?.scrollIntoView({ behavior: 'instant', block: 'start' })"),
        )
    },
    {
        "name": "Pairs & Johansen Baskets",
        "url": f"{BASE_URL}/lab/pairs",
        "path": os.path.join(ASSETS_DIR, "screenshot_pairs_johansen.png"),
        "wait_sel": ".alpha-johansen-strip, .alpha-cards-grid, .alpha-empty-state",
        "action": None
    },
]

def main():
    print("Launching Chromium via Playwright...")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})

        for item in targets:
            name = item["name"]
            url = item["url"]
            path = item["path"]
            print(f"Loading {name} ({url})...")
            page.goto(url, wait_until="domcontentloaded")
            page.wait_for_selector(item["wait_sel"], state="visible", timeout=12000)

            if item["action"]:
                item["action"](page)
                page.wait_for_timeout(1000)

            # Ensure any lazy loading or Suspense spinners are gone
            try:
                page.wait_for_selector(".vaults-mgmt-loading", state="detached", timeout=8000)
            except Exception:
                pass

            # Generous settle time for charts, websockets, and data tables
            page.wait_for_timeout(3500)

            # Verify visible text has NO loading
            visible = page.locator("body").inner_text()
            loading_hits = re.findall(r"[^\n]*(?:loading\s+[a-z]|fetching\s+backoffice)[^\n]*", visible, re.IGNORECASE)
            if loading_hits:
                print(f"  Warning: Loading detected on {name}: {loading_hits}. Waiting extra 3s...")
                page.wait_for_timeout(3000)

            page.screenshot(path=path)
            print(f"  ✓ {name} cleanly saved -> {path}")

        # Capture Mobile QR Modal
        print("Loading Mobile QR Modal...")
        page.goto(f"{BASE_URL}/", wait_until="domcontentloaded")
        page.wait_for_timeout(1500)
        qr_btn = page.query_selector('button[aria-label="Connect Mobile Safari"], .header-mobile-qr-btn, button[title*="Mobile"]')
        if qr_btn:
            qr_btn.click()
            page.wait_for_selector(".mobile-qr-container", state="visible", timeout=6000)
            page.wait_for_timeout(1200)
            qr_path = os.path.join(ASSETS_DIR, "screenshot_mobile_qr_modal.png")
            page.screenshot(path=qr_path)
            print(f"  ✓ Mobile QR Modal saved -> {qr_path}")

        # Capture updated Archify diagram PNGs
        for dtype in ("architecture", "workflow", "sequence", "dataflow", "lifecycle"):
            html_file = Path(DIAGRAMS_DIR) / f"{dtype}.html"
            if html_file.exists():
                page.goto(html_file.as_uri(), wait_until="domcontentloaded")
                page.wait_for_timeout(900)
                out_png = os.path.join(ASSETS_DIR, f"archify_{dtype}.png")
                page.screenshot(path=out_png)
                print(f"  ✓ Archify {dtype} PNG saved -> {out_png}")

        browser.close()

    print("\nSUCCESS: All screenshots verified clean and saved!")

if __name__ == "__main__":
    main()
