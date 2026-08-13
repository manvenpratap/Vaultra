# Vaultra — Product Capability Manual
**Institutional Multi-Broker Algorithmic Trading & Consolidated Wealth Management Cockpit**

---

> [!NOTE]
> **Document Status**: Production Specification v1.0  
> **Classification**: Technical & Operational Reference Manual  
> **Applies to**: Vaultra Engine v1.0.0 (FastAPI / Vite React HUD)

---

## Part 1: Executive Overview & Product Philosophy

### 1.1 System Vision & Problem Statement
Modern wealth accumulation across retail traders, High-Net-Worth Individuals (HNWIs), and family offices in Indian equity markets (NSE/BSE) is plagued by **fragmentation and short-term noise**. Investors split assets across multiple brokerages (e.g., Zerodha, Upstox, Groww) to manage margin constraints, distinct strategies, or family member folios. This introduces critical operational bottlenecks:

1. **Fragmented Risk Visibility**: Inability to calculate real-time consolidated portfolio metrics, Herfindahl-Hirschman concentration indices (\(HHI\)), or blended Drawdown across multiple accounts.
2. **Cloud Credential Vulnerability**: Standard aggregator tools require uploading broker API keys, passwords, and TOTP secrets to third-party cloud servers, creating high-value attack surfaces for credential leaks.
3. **Short-Term Tactical Bias**: Traditional algorithmic trading tools focus exclusively on intraday scalping, ignoring multi-year structural compounding, 200-day moving average integrity, and long-term capital preservation.

**Vaultra** resolves these challenges by combining a **Zero-Cloud Local Credential Vault**, a **Consolidated Multi-Broker Execution Engine**, and an **Investment Profile-Aware AI Signal Engine** into a single, high-performance dark-mode terminal.

---

### 1.2 Target Persona Matrix

| Persona | Primary Needs | Key Vaultra Capabilities Utilized |
| :--- | :--- | :--- |
| **Retail Multi-Account Investor** | Unified portfolio view across Zerodha, Upstox & Mutual Fund folios without manual CSV exports. | Consolidated Assets Engine, Account Grouping, Real-time P&L Aggregation. |
| **Long-Term Wealth Accumulator** | Capital preservation, SIP trajectory forecasting, 200-day structural trend checks. | Risk & Trajectory Engine, 12M/36M/60M Compound Projection, Portfolio Insurance. |
| **Systematic Swing Trader** | Multi-terminal GTT order execution, automated OCO stop-loss/target triggers, pre-trade margin calculations. | GTT Order Manager, Pre-Trade Exposure Calculator, Multi-Account Execution. |
| **Family Office Administrator** | Independent tracking of family member accounts with consolidated risk boundaries. | Account Vault, Allocation Weighting, Sector Concentration Treemaps. |

---

### 1.3 Core Value Pillars

```
+-----------------------------------------------------------------------------------+
|                                 VAULTRA PILLARS                                  |
+--------------------------+--------------------------+-----------------------------+
| 1. ZERO-CLOUD LOCAL VAULT| 2. CONSOLIDATED ANALYTICS| 3. LT-FOCUSED AI ENGINE     |
| Fernet AES-256 local     | Blended CAGR, HHI,       | 200-SMA structural trend    |
| encrypted storage for    | Drawdown, and Sector     | scoring & profile-aware     |
| TOTP Base32 & Passwords  | Concentration Treemaps   | sentiment multipliers       |
+--------------------------+--------------------------+-----------------------------+
```

1. **Hardware-Bound Local Security**: All credentials remain 100% encrypted on the host device (`~/.vaultra_vault.enc`). No password or TOTP secret is ever transmitted to remote cloud databases.
2. **Institutional Multi-Broker Aggregation**: Parallel non-blocking execution across connected accounts with unified portfolio deduplication.
3. **Profile-Aware Intelligence**: System recommendations adapt dynamically to the user's explicit investment horizon (1–3Y, 3–5Y, 5–10Y, 10Y+) and risk tolerance.

---

## Part 2: High-Level System Architecture & Ecosystem Map

### 2.1 C4 Container Diagram
The diagram below illustrates the architectural boundaries and data flows across the Vaultra frontend HUD, FastAPI orchestrator, local encrypted storage, and external exchange infrastructure.

```mermaid
C4Container
  title System Container Diagram for Vaultra Platform

  Person(user, "Trader / Investor", "Interacts with trading HUD, monitors portfolio risk, executes multi-account orders.")

  Container_Boundary(frontend_app, "Vaultra Frontend HUD") {
    Component(ui, "React / Vite SPA", "TypeScript, Tailwind, Lucide", "Renders Cyberpunk/Bloomberg UI, interactive charts, and multi-terminal controls.")
    Component(theme_engine, "Theme Engine", "CSS Var Tokens", "Provides Cyberpunk, Bloomberg, Zen, and Light themes.")
  }

  Container_Boundary(backend_app, "Vaultra Core Engine (FastAPI)") {
    Component(api_router, "REST & WS Router", "FastAPI / Uvicorn", "Handles endpoints for portfolio, orders, risk, AI signals, and live streaming.")
    Component(token_mgr, "Token Manager", "Python Async", "Manages automated TOTP login cycles and broker session health.")
    Component(multi_broker, "MultiBrokerOrchestrator", "Asyncio Client Engine", "Executes parallel requests across connected broker adapters.")
    Component(ai_engine, "AI & News Engine", "Pandas, YFinance, RSS", "Computes technical indicators, SMA200 trends, and long-term news sentiment.")
    Component(risk_engine, "Risk Manager", "NumPy / Math Engine", "Computes HHI concentration, drawdown, 8-factor risk sub-scores, and SIP projections.")
  }

  Container_Boundary(local_storage, "Host Machine Local Storage") {
    ComponentDb(vault_db, "Encrypted Vault", "~/.vaultra_vault.enc", "Fernet AES-256 encrypted passwords and TOTP Base32 keys.")
    ComponentDb(profile_db, "Investment Profile", "~/.vaultra_profile.json", "User horizon, risk tolerance, and sector preference state.")
  }

  System_Ext(zerodha_api, "Zerodha Kite Connect v3", "Kite API & WebSocket for Live NSE/BSE Feed & Execution.")
  System_Ext(upstox_api, "Upstox API v2", "OAuth2 & REST APIs for Demat Holdings & Trading.")

  Rel(user, ui, "Interacts with", "HTTPS / Localhost:5173")
  Rel(ui, api_router, "Fetches Data & Orders", "REST / JSON & WebSockets")
  Rel(api_router, token_mgr, "Requests Authenticated Clients", "Python Internal Calls")
  Rel(token_mgr, vault_db, "Decrypts Credentials", "Local File I/O")
  Rel(api_router, risk_engine, "Invokes Risk Calculation", "Internal Calls")
  Rel(api_router, ai_engine, "Invokes Signal Scans", "Internal Calls")
  Rel(ai_engine, profile_db, "Loads Profile Context", "Local File I/O")
  Rel(multi_broker, zerodha_api, "Executes Orders & Holdings", "HTTPS / WSS")
  Rel(multi_broker, upstox_api, "Executes Orders & Holdings", "HTTPS")
```

---

### 2.2 Tech Stack Breakdown

| Component Layer | Technology | Primary Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18, Vite 5, TypeScript | SPA UI with modular component hierarchy. |
| **Styling & Design System**| CSS Variables, Glassmorphism tokens, Custom UI utilities | Dynamic theme engine (4 themes) & WCAG 2.2 AA compliance. |
| **Charting & Visualization**| Chart.js, Canvas SVG, TradingView Lightweight Charts | Interactive P&L, risk gauge, sector treemaps, and candlestick charts. |
| **Backend Framework** | Python 3.14+, FastAPI, Uvicorn | Async REST API & WebSocket proxy server. |
| **Broker Protocols** | `kiteconnect`, `jugaad-trader`, Upstox REST v2 | Multi-broker protocol translation and exchange session control. |
| **Cryptography / Storage** | `cryptography.fernet`, `pyotp` (RFC 6238), PBKDF2 | Hardware-bound credential encryption (`~/.vaultra_vault.enc`). |
| **Data Processing** | Pandas, NumPy, YFinance API | Quantitative indicator analysis, HHI computation, and SIP projection. |

---

## Part 3: Deep-Dive Module Capabilities

### Module 3.1: Consolidated Multi-Broker Asset Engine

#### Description
The Asset Engine aggregates stock holdings, mutual fund folios, ETFs, and smallcases across all linked accounts into a unified data structure. It handles symbol normalization (e.g. mapping `TATAMOTORS` across Zerodha and Upstox) and deduplicates ISIN codes.

#### Data Fetch & Processing Sequence

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as Frontend HUD
  participant API as FastAPI Router
  participant PM as PortfolioManager
  participant ZClient as Zerodha Adapter
  participant UClient as Upstox Adapter

  User->>UI: Selects "Consolidated Portfolio (ALL)"
  UI->>API: GET /api/portfolio/holdings?account_id=ALL
  API->>PM: get_consolidated_holdings('ALL')
  par Parallel Broker Fetch
    PM->>ZClient: get_holdings()
    PM->>UClient: get_holdings()
  end
  ZClient-->>PM: Return List[Holding] (Zerodha)
  UClient-->>PM: Return List[Holding] (Upstox)
  PM->>PM: Aggregate & Deduplicate by Symbol/ISIN
  PM->>PM: Compute Blended Avg Price, Total P&L & P&L %
  PM-->>API: Return Consolidated Holdings List
  API-->>UI: 200 OK (JSON Payload)
  UI->>User: Renders Portfolio Table with Account Badges
```

#### Parameter Input Matrix

| Parameter Name | Data Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `account_id` | `string` | No (Default: `'ALL'`) | Filter portfolio scope (`'ALL'` or specific account ID `zerodha_LV5439`). |
| `segment` | `string` | No (Default: `'ALL'`) | Asset segment filter (`'EQ'`, `'MF'`, `'FO'`, `'SGB'`). |
| `density` | `string` | No (Default: `'default'`) | UI table density mode (`'compact'`, `'default'`, `'comfortable'`). |

---

### Module 3.2: Risk & Trajectory Engine

#### Description
Calculates institutional-grade risk metrics including Herfindahl-Hirschman Index (\(HHI\)), Maximum Drawdown, Portfolio CAGR, and 8 sub-score factors. It projects portfolio growth over 12M, 36M, and 60M horizons across Base (+12%), Bull (+15%), and Bear (+8%) scenarios.

#### Parameter Input Matrix

| Indicator / Metric | Calculation Basis | Target Threshold / Healthy Range |
| :--- | :--- | :--- |
| **Herfindahl-Hirschman Index (\(HHI\))** | Sum of squared asset percentage weights: \(\sum w_i^2\) | \(< 1500\) (Well-Diversified). \(> 2500\) indicates concentration risk. |
| **Portfolio CAGR** | Weighted annual return of Equity + MF components | \(> 12.0\%\) annual target compounding rate. |
| **Max Drawdown** | Peak-to-trough drop over 3-year lookback | \(>-15.0\%\) limit for conservative profiles. |
| **Cash Liquidity %** | Liquid cash & collateral balance / Total Portfolio Value | \(5\% - 15\%\) buffer requirement. |

---

### Module 3.3: Long-Term AI Signal & News Intelligence Engine

#### Description
Scans portfolio holdings and market instruments for long-term accumulation opportunities. Unlike short-term trading scanners, Vaultra’s AI Engine incorporates the **200-day Simple Moving Average (SMA200)** for structural trend integrity and evaluates financial news for multi-year capital expenditure (capex), order book expansions, and promoter holding shifts.

> [!TIP]
> **Long-Term Signal Adjustment**: For profiles with a 5–10 Year horizon, the AI Engine automatically increases price targets to \(+25\%\) for `STRONG_BUY` signals and suppresses low-confidence trading signals (\(Confidence < 80\%\)) for `CONSERVATIVE` profiles.

---

## Part 4: Security, Encryption & Credential Vault Architecture

### 4.1 Encryption Protocols & Storage Mechanics
Vaultra protects user credentials using industry-standard cryptography:

1. **Symmetric Encryption**: Fernet implementation of **AES-256-CBC** with HMAC-SHA256 authentication.
2. **Key Derivation**: Hardware-bound unique salt combined with PBKDF2 HMAC-SHA256 (100,000 iterations).
3. **Automated TOTP Generation**: Time-based One-Time Password generation conforming to **RFC 6238** using stored Base32 secret keys.

```
+-----------------------------------------------------------------------------------+
|                        LOCAL CREDENTIAL ISOLATION ARCHITECTURE                    |
+-----------------------------------------------------------------------------------+
| [ User Input: TOTP Key / Pass ]                                                   |
|                │                                                                  |
|                ▼                                                                  |
| [ PBKDF2 Key Derivation (100k Iterations + Local Machine Salt) ]                  |
|                │                                                                  |
|                ▼                                                                  |
| [ Fernet AES-256-CBC Encryption Engine ]                                          |
|                │                                                                  |
|                ▼                                                                  |
| [ Encrypted File Vault: ~/.vaultra_vault.enc ] ──> NEVER LEAVES LOCAL MACHINE    |
+-----------------------------------------------------------------------------------+
```

---

### 4.2 Broker Session Token Lifecycle
The diagram below details the state machine governing automated session initialization, TOTP verification, live polling, and token refresh.

```mermaid
stateDiagram-v2
  [*] --> UNAUTHENTICATED: System Startup / Account Added

  UNAUTHENTICATED --> AUTHENTICATING: Read Local Encrypted Secret
  state AUTHENTICATING {
    [*] --> DecryptSecret: PBKDF2 / Fernet Key Unlock
    DecryptSecret --> GenerateTOTP: Compute RFC 6238 6-Digit Code
    GenerateTOTP --> PostBrokerLogin: Send enctoken / OAuth Flow
  }

  AUTHENTICATING --> ACTIVE: HTTP 200 / Session Token Granted
  AUTHENTICATING --> ERROR_AUTH: Invalid Credentials / TOTP Mismatch

  ACTIVE --> LIVE_POLLING: Poll Quotes & Holdings (AUTO / FORCE_ON)
  LIVE_POLLING --> ACTIVE: Healthy HTTP 200 Feed

  LIVE_POLLING --> EXPIRED: HTTP 401 Unauthorized / Token Expiry
  EXPIRED --> AUTO_RENEWED: Auto TOTP Relogin Success
  AUTO_RENEWED --> ACTIVE: Session Restored (Zero Relogin Prompt)
  EXPIRED --> ERROR_AUTH: Re-Authentication Failed

  ERROR_AUTH --> UNAUTHENTICATED: Display Session Lost Alert Banner
```

---

## Part 5: Intelligence & Analytics Engine Mechanics

### 5.1 Mathematical Formulations

#### 1. Herfindahl-Hirschman Index (\(HHI\))
Measures asset concentration across portfolio holdings:

\[
HHI = \sum_{i=1}^{N} \left( w_i \times 100 \right)^2
\]

Where \(w_i = \frac{\text{Current Value of Asset } i}{\text{Total Portfolio Value}}\).

- \(HHI < 1500\): Well-diversified.
- \(1500 \le HHI \le 2500\): Moderately concentrated.
- \(HHI > 2500\): High concentration risk.

#### 2. Compound Annual Growth Rate (\(CAGR\))
Computes geometric annual return:

\[
CAGR = \left( \frac{V_{\text{final}}}{V_{\text{initial}}} \right)^{\frac{1}{n}} - 1
\]

Where \(n\) is the investment duration in years.

#### 3. Maximum Drawdown (\(MDD\))
Evaluates maximum peak-to-trough capital decline:

\[
MDD = \frac{V_{\text{trough}} - V_{\text{peak}}}{V_{\text{peak}}}
\]

#### 4. Long-Term Technical Score Calculation
The technical score \(S_{\text{tech}}\) incorporates 20-day, 50-day, and 200-day moving averages:

\[
S_{\text{tech}} = \begin{cases}
+25 & \text{if } P_{\text{cmp}} > \text{SMA}_{200} \\
-25 & \text{if } P_{\text{cmp}} < \text{SMA}_{200}
\end{cases} + \begin{cases}
+15 & \text{if } \text{SMA}_{20} > \text{SMA}_{50} \\
-15 & \text{if } \text{SMA}_{20} < \text{SMA}_{50}
\end{cases} + \text{RSI Score}
\]

---

### 5.2 Signal Guardrail Matrix

```
                      [ Raw Market & News Data ]
                                   │
                                   ▼
                   [ SMA 200 Structural Trend Check ]
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
           Above 200-Day SMA             Below 200-Day SMA
         (Bullish Structure)           (Downtrend Pressure)
                    │                             │
                    ▼                             ▼
       [ Apply Profile Multiplier ]     [ Apply Protective Insurance ]
       • 10Y Horizon: +40% Target      • Reduce Confidence Score
       • 5Y Horizon:  +25% Target      • Flag "PORTFOLIO_INSURANCE"
```

---

## Part 6: Multi-Terminal Order Management & Execution System

### 6.1 Supported Order Matrix

| Order Type | Trigger Condition | Execution Parameters | Use Case |
| :--- | :--- | :--- | :--- |
| **LIMIT** | Market Price \(\le\) Limit Price (BUY) | Quantity, Price, Product (`CNC`/`MIS`/`NRML`) | Controlled entry at specific valuation. |
| **MARKET** | Instant Execution | Quantity, Product | Immediate execution at best available offer. |
| **GTT Single** | Market Price crosses Trigger Price | Trigger Price, Limit Price, Quantity | Long-term breakout buy or stop loss. |
| **GTT OCO (Two-Leg)** | Leg 1: Stop-Loss Trigger OR Leg 2: Target Trigger | Stop-Loss Price, Target Price, Limit Prices | Complete automated position management. |

---

### 6.2 Pre-Trade Margin & Position Conversion Workflow

> [!IMPORTANT]
> **Pre-Trade Exposure Checks**: Before dispatching an order to exchange routers, Vaultra verifies `required_margin <= available_cash`. If margin is insufficient, an inline warning badge is rendered with the exact cash deficit.

#### Position Conversion Logic (MIS ↔ CNC)
For open intraday positions (`product = 'MIS'`), users can perform seamless conversion to long-term delivery (`product = 'CNC'`):
1. **API Call**: `POST /api/trading/convert-position`
2. **Payload**:
   ```json
   {
     "account_id": "zerodha_LV5439",
     "symbol": "INFY",
     "exchange": "NSE",
     "quantity": 50,
     "old_product": "MIS",
     "new_product": "CNC"
   }
   ```
3. **Execution**: Upstream broker converts margin obligation to delivery holding without closing open trades.

---

## Part 7: User Experience, Layout Systems & Dynamic Themes

### 7.1 Visual Theme Engine
Vaultra supports **4 distinct theme experiences**, toggled instantly via the header control:

```
+-----------------------------------------------------------------------------------+
|                               VAULTRA THEME ENGINE                                |
+------------------+------------------+-------------------+-------------------------+
| 1. CYBERPUNK HUD | 2. BLOOMBERG PRO | 3. NEUMORPHIC ZEN | 4. SOLAR AURORA (LIGHT) |
| Dark #05070f     | Dark #0a0c10     | Slate #0b1329     | Clean Pristine #f8fafc  |
| Neon Cyan/Amber  | Amber #ffb703    | Indigo & Emerald  | Royal Blue & Slate      |
| Syne & JetBrains | IBM Plex Mono    | Outfit & Fira     | Plus Jakarta Sans       |
+------------------+------------------+-------------------+-------------------------+
```

---

### 7.2 Table Density Modes

| Mode | Row Height | Font Size | Cell Padding | Ideal Display Device |
| :--- | :--- | :--- | :--- | :--- |
| **Compact** | `32px` | `12px` | `4px 12px` | High-density multi-monitor setups (1080p / 4K). |
| **Default** | `44px` | `13px` | `12px 16px` | Standard laptop displays (13" – 16"). |
| **Comfortable** | `56px` | `14px` | `18px 20px` | Touchscreens and tablet interfaces. |

---

### 7.3 Accessibility & Input Standards (WCAG 2.2 AA)
- **Focus Rings**: Distinctive `2px solid var(--accent-cyan)` outline with `2px` offset (`:focus-visible`).
- **Touch Targets**: Minimum interactive element height of `36px` to `38px` across buttons, inputs, and toggles.
- **Tabular Data**: Monospace font (`font-family: var(--font-mono)`) applied to all numerical figures for clean vertical column alignment.

---

## Part 8: API Reference & Data Contracts

### 8.1 REST API Endpoints Summary

| Endpoint Path | Method | Description | Request Query / Body | Sample Response Key |
| :--- | :--- | :--- | :--- | :--- |
| `/api/accounts/` | `GET` | Return list of configured broker accounts & connection statuses. | None | `[{"account_id": "zerodha_1", "is_authenticated": true}]` |
| `/api/portfolio/holdings` | `GET` | Fetch consolidated equity holdings. | `account_id=ALL` | `[{"symbol": "RELIANCE", "current_value": 150000}]` |
| `/api/portfolio/mf-holdings` | `GET` | Fetch consolidated mutual fund folios. | `account_id=ALL` | `[{"fund_name": "Parag Parikh", "current_value": 91095}]` |
| `/api/risk/profile` | `GET` | Calculate deep risk profile, HHI, and sub-scores. | `account_id=ALL` | `{"score": 42, "level": "MODERATE", "hhi": 1240}` |
| `/api/profile` | `POST` | Save user's investment profile. | `InvestmentProfile` JSON | `{"status": "saved"}` |
| `/api/gtt/place` | `POST` | Place single or OCO GTT trigger order. | `GTTOrderRequest` JSON | `{"status": "success", "trigger_id": 98124}` |
| `/api/reports/pnl` | `GET` | Fetch historical P&L report. | `from_date`, `to_date` | `{"realized_pnl": 45200.50, "items": [...]}` |

---

### 8.2 WebSocket Market Data Feed Protocol
- **Endpoint**: `ws://localhost:8000/ws/market-data`
- **Protocol**: JSON-formatted ticker broadcast.
- **Sample Payload**:
  ```json
  {
    "type": "ticker_update",
    "timestamp": "2026-08-12T07:45:00Z",
    "data": {
      "NIFTY 50": { "last_price": 24350.15, "change": 120.40, "change_pct": 0.50 },
      "BANKNIFTY": { "last_price": 51200.80, "change": -85.20, "change_pct": -0.17 }
    }
  }
  ```

---

## Part 9: System Troubleshooting, Error Codes & Maintenance Guide

### 9.1 Error Code Resolution Matrix

| Error Code / Message | Root Cause | Remediation Procedure |
| :--- | :--- | :--- |
| `HTTP Error 401: Unauthorized` | Broker OAuth access token expired or TOTP secret mismatch. | Open **Accounts & Vault**, click **Edit Token**, paste a fresh token or trigger TOTP re-login. |
| `Upstox SEBI Static IP Error` | Upstox API app requires static IP registration for live trading. | Copy the public IP displayed in the alert message and register it in `upstox.com/developer`. |
| `INSUFFICIENT_MARGIN` | Account available cash is lower than required order margin. | Reduce quantity, select a different account, or change order product type from `CNC` to `MIS`. |
| `INVALID_ISIN_FORMAT` | Upstox or Zerodha item missing valid ISIN string. | The system automatically extracts ISIN from `instrument_key` (`BSE_MF|INF...`). Ensure system is updated to v1.0.0. |
| `WEBSOCKET_DISCONNECTED` | Local dev server stream closed or network interrupted. | Auto-reconnect fires every 5s. Toggle **POLLING: AUTO** in header if stream stalls. |

---

### 9.2 System Diagnostics & Health Check Command

To verify complete end-to-end environment integrity, execute the backend diagnostic suite:

```bash
cd backend
./venv/bin/python -c "
import asyncio
from auth.token_manager import TokenManager
from orchestrator.multi_broker import MultiBrokerOrchestrator
from orchestrator.portfolio_manager import PortfolioManager

async def run_diagnostics():
    print('== Vaultra System Diagnostic Suite ==')
    tm = TokenManager()
    await tm.connect_all()
    orch = MultiBrokerOrchestrator(tm)
    pm = PortfolioManager(orch)
    
    holdings = await pm.get_consolidated_holdings()
    mf = await pm.get_consolidated_mf_holdings()
    print(f'Status: OK | Accounts Loaded: {len(tm.clients)}')
    print(f'Equities Count: {len(holdings)} | MF Schemes Count: {len(mf)}')

asyncio.run(run_diagnostics())
"
```

---

*End of Vaultra Product Capability Manual — Document Revision 1.0*
