import asyncio
from playwright.async_api import async_playwright

PAGES = [
    ('/', 'Dashboard'),
    ('/portfolio', 'Portfolio'),
    ('/risk', 'Risk & Overlap'),
    ('/reports', 'Reports & Tax'),
    ('/trading', 'Trading Terminal'),
    ('/accounts', 'Account Vaults'),
    ('/backtest', 'Strategy Backtest'),
    ('/ai-command', 'AI Wealth Command'),
    ('/settings', 'System Settings'),
]

async def scan():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={'width': 390, 'height': 844},
            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
        )
        page = await context.new_page()

        for route, name in PAGES:
            print(f"\n=======================================================")
            print(f"SCANNING: {name} ({route})")
            print(f"=======================================================")
            url = f"http://localhost:5174{route}"
            await page.goto(url, wait_until='networkidle')
            await page.wait_for_timeout(1000)

            results = await page.evaluate('''() => {
                const report = {
                    pageOverflow: false,
                    bodyScrollWidth: document.body.scrollWidth,
                    windowInnerWidth: window.innerWidth,
                    collapsedIcons: [],
                    crushedCards: [],
                    deadLinksOrButtons: [],
                    clickableCardsWithoutActiveIndicator: []
                };

                // 1. Check horizontal overflow
                if (document.body.scrollWidth > window.innerWidth + 2) {
                    report.pageOverflow = true;
                }

                // 2. Check for collapsed icons (SVGs inside buttons or clickable items with 0 width or height)
                const allSvgs = Array.from(document.querySelectorAll('button svg, a svg, [role="button"] svg, .icon svg'));
                for (const svg of allSvgs) {
                    const rect = svg.getBoundingClientRect();
                    const parent = svg.closest('button, a, [role="button"]');
                    if (parent && (rect.width <= 1 || rect.height <= 1)) {
                        const style = window.getComputedStyle(parent);
                        if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
                            report.collapsedIcons.push({
                                parentTag: parent.tagName,
                                parentClass: parent.className,
                                parentText: parent.innerText.slice(0, 30),
                                svgWidth: rect.width,
                                svgHeight: rect.height
                            });
                        }
                    }
                }

                // 3. Check for crushed cards (cards, bento items, panels that are < 200px wide in a multi-col layout on mobile)
                const cardSelectors = ['.bento-card', '.card', '[class*="card"]', '[class*="cell"]', '[class*="panel"]'];
                for (const sel of cardSelectors) {
                    const cards = Array.from(document.querySelectorAll(sel));
                    for (const c of cards) {
                        const rect = c.getBoundingClientRect();
                        // Ignore tiny badges, avatars, chips
                        if (rect.height > 80 && rect.width > 0 && rect.width < 220) {
                            const style = window.getComputedStyle(c);
                            if (style.display !== 'none' && style.visibility !== 'hidden') {
                                report.crushedCards.push({
                                    className: c.className,
                                    width: rect.width,
                                    height: rect.height,
                                    text: c.innerText.slice(0, 40).replace(/\\n/g, ' ')
                                });
                            }
                        }
                    }
                }

                // 4. Check for dead buttons or links (e.g. href="#" or empty text with no aria or icon)
                const buttonsAndLinks = Array.from(document.querySelectorAll('button, a'));
                for (const el of buttonsAndLinks) {
                    const href = el.getAttribute('href');
                    const text = el.innerText.trim();
                    const hasIcon = el.querySelector('svg') !== null;
                    if (el.tagName === 'A' && (href === '#' || href === '')) {
                        report.deadLinksOrButtons.push({
                            type: 'link',
                            text: text,
                            class: el.className
                        });
                    }
                }

                return report;
            }''')

            print(f"Horizontal Overflow: {results['pageOverflow']} (scrollWidth: {results['bodyScrollWidth']}px vs innerWidth: {results['windowInnerWidth']}px)")
            if results['collapsedIcons']:
                print(f"Collapsed Icons ({len(results['collapsedIcons'])}):")
                for icon in results['collapsedIcons'][:5]:
                    print(f"  - {icon['parentClass']} | text: '{icon['parentText']}' | svg: {icon['svgWidth']}x{icon['svgHeight']}")
            else:
                print("Collapsed Icons: None (All SVGs render > 1px)")

            if results['crushedCards']:
                # Deduplicate crushed cards by class
                seen = set()
                deduped = []
                for c in results['crushedCards']:
                    if c['className'] not in seen:
                        seen.add(c['className'])
                        deduped.append(c)
                print(f"Crushed/Narrow Cards on Mobile ({len(deduped)} distinct):")
                for card in deduped[:5]:
                    print(f"  - {card['className']} | width: {card['width']:.1f}px | text: '{card['text']}'")
            else:
                print("Crushed/Narrow Cards: None")

            if results['deadLinksOrButtons']:
                print(f"Dead Links/Buttons ({len(results['deadLinksOrButtons'])}):")
                for item in results['deadLinksOrButtons'][:5]:
                    print(f"  - {item['class']} | text: '{item['text']}'")
            else:
                print("Dead Links/Buttons: None")

        await browser.close()

if __name__ == '__main__':
    asyncio.run(scan())
