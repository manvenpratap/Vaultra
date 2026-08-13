import asyncio
import os
from playwright.async_api import async_playwright

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS_DIR = os.path.join(BASE_DIR, 'docs', 'assets')
os.makedirs(ASSETS_DIR, exist_ok=True)

MERMAID_DIAGRAMS = {
    'diagram_c4_container': '''
    graph TD
        subgraph Vaultra Platform
            UI[React / Vite SPA Frontend HUD]
            API[FastAPI Router & Orchestrator]
            TM[Token Manager & Vault Reader]
            PM[Portfolio Manager]
            RM[Risk Engine]
            AI[AI & News Engine]
            VAULT[(Fernet AES-256 Encrypted Vault)]
            PROF[(Investment Profile Store)]
        end
        
        USER[Trader / Investor] --> UI
        UI --> API
        API --> TM
        API --> PM
        API --> RM
        API --> AI
        TM --> VAULT
        AI --> PROF
        PM --> ZERODHA[Zerodha Kite API]
        PM --> UPSTOX[Upstox API v2]
    ''',
    
    'diagram_data_fetch_seq': '''
    sequenceDiagram
        autonumber
        actor User as Trader / Investor
        participant UI as Frontend HUD
        participant API as FastAPI Router
        participant PM as Portfolio Manager
        participant ZClient as Zerodha Adapter
        participant UClient as Upstox Adapter

        User->>UI: Selects "Consolidated Portfolio (ALL)"
        UI->>API: GET /api/portfolio/holdings?account_id=ALL
        API->>PM: get_consolidated_holdings('ALL')
        par Parallel Broker Fetch
            PM->>ZClient: get_holdings()
            PM->>UClient: get_holdings()
        end
        ZClient-->>PM: List[Holding] (Zerodha)
        UClient-->>PM: List[Holding] (Upstox)
        PM->>PM: Aggregate & Deduplicate Symbols
        PM->>PM: Compute Blended Avg Price & Total P&L
        PM-->>API: Consolidated Holdings Payload
        API-->>UI: 200 OK (JSON)
        UI->>User: Renders Portfolio Table with Account Badges
    ''',

    'diagram_session_lifecycle': '''
    stateDiagram-v2
        [*] --> Unauthenticated: Startup / Account Added
        Unauthenticated --> Authenticating: Unlock Encrypted Vault
        state Authenticating {
            [*] --> DecryptSecret: Fernet Key Unlock
            DecryptSecret --> GenerateTOTP: Compute RFC 6238 Code
            GenerateTOTP --> PostLogin: Send Enctoken / OAuth
        }
        Authenticating --> Active: HTTP 200 / Session Token Granted
        Active --> LivePolling: Stream Ticker & Telemetry
        LivePolling --> Expired: HTTP 401 Unauthorized
        Expired --> AutoRenewed: Auto TOTP Relogin
        AutoRenewed --> Active: Session Restored
    ''',

    'diagram_signal_guardrail': '''
    graph TD
        RAW[Raw Market & News Data] --> SMA[SMA 200 Structural Trend Check]
        SMA -->|Price Above 200-SMA| BULL[Bullish Structure: Apply Horizon Multipliers]
        SMA -->|Price Below 200-SMA| BEAR[Downtrend Pressure: Reduce Confidence & Flag Insurance]
        BULL --> TARGET[10Y Horizon: +40% Target | 5Y Horizon: +25% Target]
        BEAR --> HEDGE[Flag PORTFOLIO_INSURANCE & Suggest Protective Put]
    '''
}

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1440, 'height': 900})
        page = await context.new_page()

        # 1. Capture App Screenshots
        routes = [
            ('/', 'screenshot_portfolio.png'),
            ('/trading', 'screenshot_trading.png'),
            ('/ai-signals', 'screenshot_ai_signals.png'),
            ('/risk', 'screenshot_risk_center.png'),
            ('/reports', 'screenshot_reports.png'),
            ('/accounts', 'screenshot_accounts.png'),
            ('/profile-wizard', 'screenshot_profile_wizard.png')
        ]

        print("--- Capturing Real Vaultra Screenshots ---")
        for route, filename in routes:
            url = f"http://localhost:5173{route}"
            try:
                await page.goto(url, wait_until='networkidle', timeout=10000)
            except Exception:
                await page.goto(url, timeout=10000)
            await page.wait_for_timeout(1500)
            filepath = os.path.join(ASSETS_DIR, filename)
            await page.screenshot(path=filepath)
            print(f"Captured: {filename}")

        # 2. Render Mermaid Diagrams to High-Res PNG
        print("--- Rendering Mermaid Diagrams to PNG ---")
        for diag_id, code in MERMAID_DIAGRAMS.items():
            html_content = f"""
            <!DOCTYPE html>
            <html>
            <head>
              <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
              <style>
                body {{
                  background: #0f172a;
                  color: #f8fafc;
                  font-family: 'Segoe UI', Arial, sans-serif;
                  display: flex;
                  justify-content: center;
                  align-items: center;
                  padding: 40px;
                  margin: 0;
                }}
                .mermaid {{
                  background: #1e293b;
                  border: 1px solid #334155;
                  border-radius: 12px;
                  padding: 30px;
                  box-shadow: 0 10px 30px rgba(0,0,0,0.5);
                }}
              </style>
            </head>
            <body>
              <div class="mermaid">
              {code}
              </div>
              <script>
                mermaid.initialize({{ startOnLoad: true, theme: 'dark' }});
              </script>
            </body>
            </html>
            """
            mermaid_page = await context.new_page()
            await mermaid_page.set_content(html_content)
            await mermaid_page.wait_for_timeout(2000)
            mermaid_element = await mermaid_page.query_selector('.mermaid')
            if mermaid_element:
                filepath = os.path.join(ASSETS_DIR, f"{diag_id}.png")
                await mermaid_element.screenshot(path=filepath)
                print(f"Rendered Diagram: {diag_id}.png")
            await mermaid_page.close()

        await browser.close()

if __name__ == '__main__':
    asyncio.run(main())
