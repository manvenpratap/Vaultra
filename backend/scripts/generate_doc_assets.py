import asyncio
import os
from playwright.async_api import async_playwright

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS_DIR = os.path.join(BASE_DIR, 'docs', 'assets')
os.makedirs(ASSETS_DIR, exist_ok=True)

# ── Mermaid diagram definitions ──────────────────────────────────────────────
# Important: Labels use plain ASCII text only for reliable Mermaid rendering.
# Emoji characters can cause parse failures in Mermaid 10.x.
MERMAID_DIAGRAMS = {
    'diagram_c4_container': '''
    flowchart TD
        USER["Trader / Investor\\nInteracts with trading HUD\\nmonitors portfolio risk\\nexecutes multi-account orders"]

        subgraph FRONTEND["Vaultra Frontend HUD (React / Vite SPA)"]
            UI["React 18 + TypeScript UI\\nCyberpunk / Bloomberg HUD\\nInteractive charts and controls"]
            THEME["Theme Engine\\nCyberpunk - Bloomberg - Zen - Light\\nCSS Variable Token System"]
        end

        subgraph BACKEND["Vaultra Core Engine (FastAPI / Uvicorn)"]
            API["REST and WebSocket Router\\n/api/portfolio, /api/risk\\n/api/trading, /api/reports"]
            TM["Token Manager\\nAutomated TOTP Login Cycles\\nBroker Session Health Monitor"]
            PM["Portfolio Manager\\nParallel Multi-Broker Fetch\\nSymbol and ISIN Deduplication"]
            RM["Risk Engine\\nHHI, CAGR, Max Drawdown\\n8-Factor Risk Sub-Scores"]
            AI["AI and News Engine\\n200-SMA Structural Trend\\nCapex Sentiment Scoring"]
        end

        subgraph LOCAL["Host Machine Local Storage"]
            VAULT[("vault.enc\\nFernet AES-256 Encrypted\\nPasswords and TOTP Keys")]
            PROF[("profile.json\\nInvestment Horizon\\nRisk Tolerance")]
        end

        ZERODHA["Zerodha Kite Connect v3\\nKite API and WebSocket\\nLive NSE/BSE Feed"]
        UPSTOX["Upstox API v2\\nOAuth2 and REST\\nDemat Holdings and Trading"]

        USER -->|"HTTPS localhost:5173"| UI
        UI -->|"REST JSON and WebSockets"| API
        API --> TM
        API --> PM
        API --> RM
        API --> AI
        TM -->|"Local File I/O"| VAULT
        AI -->|"Local File I/O"| PROF
        PM -->|"HTTPS / WSS"| ZERODHA
        PM -->|"HTTPS"| UPSTOX

        style FRONTEND fill:#0f172a,color:#e2e8f0,stroke:#3b82f6
        style BACKEND fill:#0f172a,color:#e2e8f0,stroke:#10b981
        style LOCAL fill:#0f172a,color:#e2e8f0,stroke:#d97706
    ''',

    'diagram_data_fetch_seq': '''
    sequenceDiagram
        autonumber
        actor User as Trader / Investor
        participant UI as Frontend HUD
        participant API as FastAPI Router
        participant PM as Portfolio Manager
        participant ZC as Zerodha Adapter
        participant UC as Upstox Adapter

        User->>UI: Selects Consolidated Portfolio ALL
        UI->>API: GET /api/portfolio/holdings?account_id=ALL
        API->>PM: get_consolidated_holdings ALL
        par Parallel Broker Fetch
            PM->>ZC: get_holdings()
            PM->>UC: get_holdings()
        end
        ZC-->>PM: Return List of Holdings Zerodha
        UC-->>PM: Return List of Holdings Upstox
        PM->>PM: Aggregate and Deduplicate by Symbol and ISIN
        PM->>PM: Compute Blended Avg Price and Total PnL
        PM-->>API: Return Consolidated Holdings List
        API-->>UI: 200 OK with JSON Payload
        UI->>User: Renders Portfolio Table with Account Badges
    ''',

    'diagram_session_lifecycle': '''
    stateDiagram-v2
        [*] --> Unauthenticated: System Startup or Account Added

        Unauthenticated --> Authenticating: Unlock Encrypted Vault
        Authenticating --> Active: HTTP 200 Token Granted
        Authenticating --> ErrorAuth: Invalid Credentials or TOTP Mismatch

        Active --> LivePolling: Begin Ticker and Holdings Stream
        LivePolling --> Active: Healthy HTTP 200 Response

        LivePolling --> Expired: HTTP 401 Unauthorized
        Expired --> AutoRenewed: Auto TOTP Relogin Success
        AutoRenewed --> Active: Session Restored
        Expired --> ErrorAuth: Re-Authentication Failed

        ErrorAuth --> Unauthenticated: Display Session Lost Alert
        Unauthenticated --> [*]: Account Removed
    ''',

    'diagram_signal_guardrail': '''
    flowchart TD
        RAW["Raw Market and News Data\\nYFinance Historical OHLCV\\nRSS Financial News Feed"]
        SMA["SMA 200 Structural Trend Check\\nPrice vs 200-Day Moving Average\\nSMA20 vs SMA50 Momentum Cross"]
        BULL["Bullish Structure\\nPrice Above 200-Day SMA\\nApply Horizon Multipliers"]
        BEAR["Downtrend Pressure\\nPrice Below 200-Day SMA\\nReduce Confidence Score"]
        TARG["Adjusted Price Target\\n10Y Horizon: +40% Target\\n5Y Horizon: +25% Target\\n3Y Horizon: +15% Target"]
        HEDGE["Protective Action\\nFlag PORTFOLIO_INSURANCE\\nSuggest Protective Put Entry"]
        OUT["Final Signal Output\\nSignal: STRONG_BUY / BUY / HOLD\\nConfidence Score 0-100\\nTime Horizon Recommendation"]

        RAW --> SMA
        SMA -->|"Above 200-SMA"| BULL
        SMA -->|"Below 200-SMA"| BEAR
        BULL --> TARG --> OUT
        BEAR --> HEDGE --> OUT

        style RAW fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
        style SMA fill:#92400e,color:#f8fafc,stroke:#d97706
        style BULL fill:#065f46,color:#f8fafc,stroke:#10b981
        style BEAR fill:#7f1d1d,color:#f8fafc,stroke:#ef4444
        style OUT fill:#312e81,color:#f8fafc,stroke:#818cf8
    ''',

    'diagram_pillars': '''
    flowchart LR
        P1["Pillar 1\\nZero-Cloud Local Vault\\nFernet AES-256 Encryption\\nNo Credentials in Transit"]
        P2["Pillar 2\\nConsolidated Analytics\\nBlended CAGR, HHI, Drawdown\\nSector Concentration Treemaps"]
        P3["Pillar 3\\nLT-Focused AI Engine\\n200-SMA Structural Trend\\nProfile-Aware Multipliers"]
        P1 --- P2 --- P3
        style P1 fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
        style P2 fill:#92400e,color:#f8fafc,stroke:#d97706
        style P3 fill:#065f46,color:#f8fafc,stroke:#10b981
    ''',

    'diagram_encryption': '''
    flowchart TD
        INPUT["User Input\\nAPI Key, TOTP Base32 Secret\\nBroker Password"]
        KD["Key Derivation\\nPBKDF2 HMAC-SHA256\\n100000 Iterations + Local Machine Salt"]
        ENC["Fernet AES-256-CBC Encryption Engine\\nHMAC-SHA256 Authentication\\nTimestamp-Bound Token"]
        VAULT["Encrypted Vault File\\n~/.vaultra_vault.enc\\nNEVER leaves Local Machine"]
        TOTP["RFC 6238 TOTP Generator\\nComputes 6-Digit One-Time Code\\nfrom Stored Base32 Secret"]
        BROKER["Broker API\\nZerodha Kite / Upstox OAuth\\nHTTPS Session Establishment"]

        INPUT --> KD --> ENC --> VAULT
        VAULT -->|"On Login Request"| TOTP
        TOTP -->|"HTTPS Only"| BROKER

        style INPUT fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
        style VAULT fill:#065f46,color:#f8fafc,stroke:#10b981
        style BROKER fill:#78350f,color:#f8fafc,stroke:#d97706
    ''',

    'diagram_gtt_order_flow': '''
    flowchart TD
        FORM["GTT OCO Order Form\\nEnter Symbol, Qty, Stop-Loss, Target\\nSelect Account, Exchange, Product"]
        MARGIN["Pre-Trade Margin Check\\nFetch Available Cash\\nCompute Required Margin"]
        OK{"Margin\\nSufficient?"}
        WARN["Inline Warning Badge\\nDisplays Cash Deficit Amount\\nSuggests Qty Reduction"]
        DISPATCH["Dispatch to Broker API\\nPOST /api/gtt/place\\nBroker: Zerodha Kite v3"]
        LEG1["Leg 1: Stop-Loss Trigger\\nActivates on Price Drop\\nExecutes Sell at Stop-Loss Limit"]
        LEG2["Leg 2: Target Trigger\\nActivates on Price Rise\\nExecutes Sell at Target Limit"]
        RESULT["GTT Order Confirmed\\nTrigger ID Assigned\\nMonitored by Exchange"]

        FORM --> MARGIN --> OK
        OK -->|"Yes"| DISPATCH
        OK -->|"No"| WARN
        DISPATCH --> LEG1
        DISPATCH --> LEG2
        LEG1 --> RESULT
        LEG2 --> RESULT

        style FORM fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
        style RESULT fill:#065f46,color:#f8fafc,stroke:#10b981
        style WARN fill:#7f1d1d,color:#f8fafc,stroke:#ef4444
    '''
}


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1440, 'height': 900})
        page = await context.new_page()

        # 1. Capture live app screenshots
        routes = [
            ('/',               'screenshot_portfolio.png'),
            ('/trading',        'screenshot_trading.png'),
            ('/ai-signals',     'screenshot_ai_signals.png'),
            ('/risk',           'screenshot_risk_center.png'),
            ('/reports',        'screenshot_reports.png'),
            ('/accounts',       'screenshot_accounts.png'),
            ('/profile-wizard', 'screenshot_profile_wizard.png'),
        ]

        print("--- Capturing Real Vaultra Screenshots ---")
        for route, filename in routes:
            url = f"http://localhost:5173{route}"
            try:
                await page.goto(url, wait_until='networkidle', timeout=10000)
            except Exception:
                try:
                    await page.goto(url, timeout=10000)
                except Exception as e:
                    print(f"  Skipped {filename}: {e}")
                    continue
            await page.wait_for_timeout(2000)
            filepath = os.path.join(ASSETS_DIR, filename)
            await page.screenshot(path=filepath, full_page=False)
            print(f"  Captured: {filename}")

        # 2. Render Mermaid diagrams to high-res PNG
        print("--- Rendering Mermaid Diagrams to PNG ---")
        for diag_id, code in MERMAID_DIAGRAMS.items():
            html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      background: #0f172a;
      color: #f8fafc;
      font-family: 'Segoe UI', Arial, sans-serif;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding: 40px;
      margin: 0;
      min-height: 100vh;
    }}
    .mermaid {{
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 36px 40px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      max-width: 1100px;
      width: 100%;
    }}
    .mermaid svg {{
      display: block;
      margin: 0 auto;
    }}
  </style>
</head>
<body>
  <div class="mermaid">
{code}
  </div>
  <script>
    mermaid.initialize({{
      startOnLoad: true,
      theme: 'dark',
      themeVariables: {{
        primaryColor: '#1e3a8a',
        primaryTextColor: '#f8fafc',
        primaryBorderColor: '#3b82f6',
        lineColor: '#94a3b8',
        secondaryColor: '#0f172a',
        tertiaryColor: '#1e293b',
        background: '#1e293b',
        mainBkg: '#1e293b',
        nodeBorder: '#475569',
        clusterBkg: '#0f172a',
        titleColor: '#f8fafc',
        edgeLabelBackground: '#334155',
        actorBkg: '#1e3a8a',
        actorBorder: '#3b82f6',
        actorTextColor: '#f8fafc',
        signalColor: '#94a3b8',
        signalTextColor: '#f8fafc',
        labelBoxBkgColor: '#0f172a',
        labelBoxBorderColor: '#475569',
        labelTextColor: '#f8fafc',
        loopTextColor: '#94a3b8',
      }},
      flowchart: {{
        htmlLabels: true,
        curve: 'basis',
        padding: 20,
        nodeSpacing: 50,
        rankSpacing: 60,
      }},
      sequence: {{
        diagramMarginX: 50,
        diagramMarginY: 20,
        actorMargin: 80,
        width: 150,
        height: 50,
        boxMargin: 10,
        messageMargin: 40,
      }},
    }});
  </script>
</body>
</html>"""
            mermaid_page = await context.new_page()
            await mermaid_page.set_content(html_content, wait_until='networkidle')
            # Wait for Mermaid to render
            await mermaid_page.wait_for_timeout(3500)
            # Try to capture just the diagram element
            mermaid_el = await mermaid_page.query_selector('.mermaid')
            filepath = os.path.join(ASSETS_DIR, f"{diag_id}.png")
            if mermaid_el:
                await mermaid_el.screenshot(path=filepath)
                print(f"  Rendered: {diag_id}.png")
            else:
                await mermaid_page.screenshot(path=filepath)
                print(f"  Rendered (full page fallback): {diag_id}.png")
            await mermaid_page.close()

        await browser.close()
        print("--- Done ---")


if __name__ == '__main__':
    asyncio.run(main())
