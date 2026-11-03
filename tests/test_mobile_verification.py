import asyncio
from playwright.async_api import async_playwright

async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={'width': 390, 'height': 844},
            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
        )
        page = await context.new_page()

        print("--- TEST 1: Header Quick Order Button Icon ---")
        await page.goto('http://localhost:5174/', wait_until='networkidle')
        quick_btn = page.locator('.header-quicktrade-btn')
        await quick_btn.wait_for(state='visible')
        btn_box = await quick_btn.bounding_box()
        svg = page.locator('.header-quicktrade-btn svg')
        svg_box = await svg.bounding_box()
        print(f"Quick button box: {btn_box}")
        print(f"Quick button SVG box: {svg_box}")
        assert svg_box is not None, "SVG not found!"
        assert svg_box['width'] > 0 and svg_box['height'] > 0, f"SVG width/height collapsed: {svg_box}"

        print("\n--- TEST 2: Reports Bento Grid Cards on Mobile ---")
        await page.goto('http://localhost:5174/reports', wait_until='networkidle')
        await page.wait_for_selector('.reports-bento-card')
        cards = await page.locator('.reports-bento-card').all()
        print(f"Found {len(cards)} bento cards on Reports page")
        assert len(cards) >= 6, "Expected at least 6 bento cards"
        for i, card in enumerate(cards):
            box = await card.bounding_box()
            print(f"Reports Card {i+1} bounding box: width={box['width']:.1f}, height={box['height']:.1f}")
            assert box['width'] >= 320, f"Card {i+1} width is too small ({box['width']}px < 320px) - cut off!"
        
        # Scroll to reports bento cards and capture screenshot
        await cards[0].scroll_into_view_if_needed()
        await page.screenshot(path='/Users/manvenpratapsingh/.gemini/antigravity/brain/c9ce149e-cd71-4058-be45-d14b915eba3b/verified_mobile_reports_cards.png')

        print("\n--- TEST 3 & 4: Portfolio Interactive Buttons & Valuation Cards ---")
        await page.goto('http://localhost:5174/portfolio', wait_until='networkidle')
        await page.wait_for_selector('.portfolio-bento-card')

        # Helper to get current scroll position of main or window
        get_scroll = "() => (document.querySelector('main.portfolio-page-shell')?.scrollTop || window.scrollY)"
        set_scroll_top = "() => { const m = document.querySelector('main.portfolio-page-shell'); if (m) m.scrollTop = 0; window.scrollTo(0,0); }"

        # Test ANALYZE CHARTS button
        analyze_btn = page.locator('button:has-text("ANALYZE CHARTS →")')
        await analyze_btn.wait_for(state='visible')
        print("Clicking 'ANALYZE CHARTS →'...")
        initial_scroll = await page.evaluate(get_scroll)
        await analyze_btn.click()
        await page.wait_for_timeout(800) # allow smooth scroll
        new_scroll = await page.evaluate(get_scroll)
        print(f"Scroll position after ANALYZE CHARTS click: initial={initial_scroll}, new={new_scroll}")
        assert new_scroll > 500, f"Page did not scroll sufficiently after clicking ANALYZE CHARTS: new={new_scroll}"

        # Scroll back to top
        await page.evaluate(set_scroll_top)
        await page.wait_for_timeout(300)

        # Test ALL STOCKS button
        stocks_btn = page.locator('button:has-text("ALL STOCKS →")')
        await stocks_btn.wait_for(state='visible')
        print("Clicking 'ALL STOCKS →'...")
        initial_scroll = await page.evaluate(get_scroll)
        await stocks_btn.click()
        await page.wait_for_timeout(800)
        new_scroll = await page.evaluate(get_scroll)
        print(f"Scroll position after ALL STOCKS click: initial={initial_scroll}, new={new_scroll}")
        assert new_scroll > 500, f"Page did not scroll sufficiently after clicking ALL STOCKS: new={new_scroll}"

        # Scroll back to top
        await page.evaluate(set_scroll_top)
        await page.wait_for_timeout(300)

        # Test Clicking Direct Equities Valuation Card
        print("Clicking Direct Equities card...")
        equities_card = page.locator('.portfolio-cell-metric-3 .portfolio-bento-card')
        await equities_card.click()
        await page.wait_for_timeout(800)
        
        # Check active-selection class
        has_active_class = await page.evaluate("document.querySelector('.portfolio-cell-metric-3 .portfolio-bento-card').classList.contains('active-selection')")
        print(f"Direct Equities has active-selection class: {has_active_class}")
        assert has_active_class, "Direct Equities card did not receive active-selection class!"

        # Check Active View pill
        active_pill = equities_card.locator('.portfolio-card-active-pill')
        assert await active_pill.is_visible(), "Active View pill is not visible inside Direct Equities card!"

        # Check that clicking the valuation card also scrolled down to the holdings
        val_scroll = await page.evaluate(get_scroll)
        print(f"Scroll position after clicking Direct Equities card: {val_scroll}")
        assert val_scroll > 500, f"Valuation card did not trigger scroll down to details: val_scroll={val_scroll}"

        # Test Clicking Mutual Funds Valuation Card
        print("Clicking Mutual Funds card...")
        await page.evaluate(set_scroll_top)
        await page.wait_for_timeout(300)
        mf_card = page.locator('.portfolio-cell-metric-4 .portfolio-bento-card')
        await mf_card.click()
        await page.wait_for_timeout(800)
        has_mf_active = await page.evaluate("document.querySelector('.portfolio-cell-metric-4 .portfolio-bento-card').classList.contains('active-selection')")
        print(f"Mutual Funds has active-selection class: {has_mf_active}")
        assert has_mf_active, "Mutual Funds card did not receive active-selection class!"

        print("\n--- TEST 5: Risk & Overlap Bento Grid Cards on Mobile ---")
        await page.goto('http://localhost:5174/risk', wait_until='networkidle')
        await page.wait_for_selector('.risk-bento-card')
        risk_cards = await page.locator('.risk-bento-card').all()
        print(f"Found {len(risk_cards)} bento cards on Risk page")
        assert len(risk_cards) >= 6, "Expected at least 6 risk bento cards"
        for i, card in enumerate(risk_cards):
            box = await card.bounding_box()
            print(f"Risk Card {i+1} bounding box: width={box['width']:.1f}, height={box['height']:.1f}")
            assert box['width'] >= 320, f"Risk Card {i+1} width too small ({box['width']}px < 320px) - crushed!"

        # Scroll to risk bento cards and capture screenshot
        await risk_cards[0].scroll_into_view_if_needed()
        await page.screenshot(path='/Users/manvenpratapsingh/.gemini/antigravity/brain/c9ce149e-cd71-4058-be45-d14b915eba3b/verified_mobile_risk_cards.png')

        print("\n--- TEST 6: Strategy Backtest Bento Grid Cards on Mobile ---")
        await page.goto('http://localhost:5174/backtest', wait_until='networkidle')
        await page.wait_for_selector('.backtest-bento-card')
        bt_cards = await page.locator('.backtest-bento-card').all()
        print(f"Found {len(bt_cards)} bento cards on Backtest page")
        assert len(bt_cards) >= 6, "Expected at least 6 backtest bento cards"
        for i, card in enumerate(bt_cards):
            box = await card.bounding_box()
            print(f"Backtest Card {i+1} bounding box: width={box['width']:.1f}, height={box['height']:.1f}")
            assert box['width'] >= 320, f"Backtest Card {i+1} width too small ({box['width']}px < 320px) - crushed!"

        # Test clicking Cell 3 (Multi-Strategy Leaderboard)
        leaderboard_card = page.locator('.backtest-card-leaderboard')
        await leaderboard_card.click()
        await page.wait_for_timeout(800)
        has_lb_active = await page.evaluate("document.querySelector('.backtest-card-leaderboard').classList.contains('active-selection')")
        print(f"Backtest Leaderboard card active-selection: {has_lb_active}")
        assert has_lb_active, "Leaderboard card missing active-selection class!"
        lb_pill = leaderboard_card.locator('.backtest-card-active-pill')
        assert await lb_pill.is_visible(), "Leaderboard card active pill not visible!"

        # Scroll to backtest bento cards and capture screenshot
        await leaderboard_card.scroll_into_view_if_needed()
        await page.screenshot(path='/Users/manvenpratapsingh/.gemini/antigravity/brain/c9ce149e-cd71-4058-be45-d14b915eba3b/verified_mobile_backtest_cards.png')

        print("\n--- TEST 7: Trading Terminal Mobile Action Buttons ---")
        await page.goto('http://localhost:5174/trading', wait_until='networkidle')
        buy_btn = page.locator('.acb-buy-btn')
        sell_btn = page.locator('.acb-sell-btn')
        await buy_btn.wait_for(state='visible')
        await sell_btn.wait_for(state='visible')
        buy_box = await buy_btn.bounding_box()
        sell_box = await sell_btn.bounding_box()
        print(f"Trading Buy button box: {buy_box}")
        print(f"Trading Sell button box: {sell_box}")
        assert buy_box['width'] > 0 and buy_box['height'] > 0, "Buy button collapsed!"
        assert sell_box['width'] > 0 and sell_box['height'] > 0, "Sell button collapsed!"
        buy_svg = page.locator('.acb-buy-btn svg')
        sell_svg = page.locator('.acb-sell-btn svg')
        assert (await buy_svg.bounding_box())['width'] > 0, "Buy SVG collapsed!"
        assert (await sell_svg.bounding_box())['width'] > 0, "Sell SVG collapsed!"

        # Capture Trading Terminal header screenshot
        await page.screenshot(path='/Users/manvenpratapsingh/.gemini/antigravity/brain/c9ce149e-cd71-4058-be45-d14b915eba3b/verified_mobile_trading_header.png')

        print("\n=======================================================")
        print("ALL 7 COMPREHENSIVE TESTS PASSED WITH ZERO REGRESSIONS!")
        print("=======================================================")
        await browser.close()

if __name__ == '__main__':
    asyncio.run(run())
