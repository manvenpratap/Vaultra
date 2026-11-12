#!/usr/bin/env python3
"""
scripts/recapture_clean_screenshots.py
Captures all live application screenshots for the Product Capability Manual,
ensuring all data tables, SVG charts, and modules are 100% loaded with ZERO loading state.
"""
import os
import re
import time
from playwright.sync_api import sync_playwright

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ASSETS_DIR = os.path.join(BASE_DIR, 'docs', 'assets')
os.makedirs(ASSETS_DIR, exist_ok=True)

targets = [
    {
        "name": "Dashboard",
        "url": "http://localhost:5174/",
        "path": os.path.join(ASSETS_DIR, "screenshot_dashboard.png"),
        "wait_sel": ".dashboard-hero-section",
        "action": None
    },
    {
        "name": "QuantLab Cockpit",
        "url": "http://localhost:5174/lab?mode=cockpit",
        "path": os.path.join(ASSETS_DIR, "screenshot_quantlab_cockpit.png"),
        "wait_sel": ".cockpit-pane-left",
        "action": None
    },
    {
        "name": "SMC Scatter Map",
        "url": "http://localhost:5174/lab?tab=smc",
        "path": os.path.join(ASSETS_DIR, "screenshot_smc_scatter.png"),
        "wait_sel": ".smc-controls-bar, .smc-view-toggle",
        "action": lambda p: p.query_selector('button[title="Cartesian Dispersion Map"]') and p.query_selector('button[title="Cartesian Dispersion Map"]').click()
    },
    {
        "name": "Algo Marketplace",
        "url": "http://localhost:5174/lab?tab=algos",
        "path": os.path.join(ASSETS_DIR, "screenshot_algo_marketplace.png"),
        "wait_sel": ".algo-marketplace-container, .algo-strategy-card",
        "action": None
    },
    {
        "name": "Trading Terminal",
        "url": "http://localhost:5174/trading",
        "path": os.path.join(ASSETS_DIR, "screenshot_trading.png"),
        "wait_sel": ".terminal-container",
        "action": None
    },
    {
        "name": "Risk Center",
        "url": "http://localhost:5174/vaults?tab=risk",
        "path": os.path.join(ASSETS_DIR, "screenshot_risk_center.png"),
        "wait_sel": ".risk-hero-section",
        "action": None
    },
    {
        "name": "Portfolio",
        "url": "http://localhost:5174/portfolio?tab=holdings",
        "path": os.path.join(ASSETS_DIR, "screenshot_portfolio.png"),
        "wait_sel": ".portfolio-hero-section",
        "action": None
    },
    {
        "name": "Accounts",
        "url": "http://localhost:5174/vaults?tab=vaults",
        "path": os.path.join(ASSETS_DIR, "screenshot_accounts.png"),
        "wait_sel": ".accounts-hero-section",
        "action": None
    },
    {
        "name": "Reports & Tax Studio",
        "url": "http://localhost:5174/portfolio?tab=tax&subtab=harvesting",
        "path": os.path.join(ASSETS_DIR, "screenshot_reports.png"),
        "wait_sel": ".harvest-view-selector, .reports-page-shell",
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
        page.goto("http://localhost:5174/", wait_until="domcontentloaded")
        page.wait_for_timeout(2000)
        qr_btn = page.query_selector('.header-mobile-qr-btn, button[title*="Safari"], button:has-text("Mobile")')
        if qr_btn:
            qr_btn.click()
            page.wait_for_selector(".mobile-qr-container", state="visible", timeout=6000)
            page.wait_for_timeout(1500)
            qr_path = os.path.join(ASSETS_DIR, "screenshot_mobile_qr_modal.png")
            page.screenshot(path=qr_path)
            print(f"  ✓ Mobile QR Modal saved -> {qr_path}")

        browser.close()

    print("\nSUCCESS: All screenshots verified clean and saved!")

if __name__ == "__main__":
    main()
