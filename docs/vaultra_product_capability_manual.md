# Vaultra — Product Capability Manual

**Institutional Multi-Broker Algorithmic Trading & Consolidated Wealth Management Cockpit**

---

> [!NOTE]
> **Document Status**: Production Specification v1.0
> **Classification**: Technical & Operational Reference Manual
> **Applies to**: Vaultra Engine v1.0.0 (FastAPI / Vite React HUD)
> **Last Updated**: August 2026

---

## Table of Contents

| # | Section | Description |
| :--- | :--- | :--- |
| **1** | **Executive Overview & Product Philosophy** | System vision, target personas, and core value pillars. |
| **2** | **High-Level System Architecture** | C4 container diagram, tech stack, and ecosystem map. |
| **3** | **Deep-Dive Module Capabilities** | Asset engine, risk engine, and AI signal module mechanics. |
| **4** | **Security, Encryption & Credential Vault** | Fernet AES-256 vault architecture and session lifecycle. |
| **5** | **Intelligence & Analytics Engine** | Mathematical formulations, HHI, CAGR, and SMA guardrails. |
| **6** | **Order Management & Execution System** | GTT, OCO orders, pre-trade margin checks, and position conversion. |
| **7** | **User Experience & Dynamic Themes** | Theme engine, density modes, and WCAG 2.2 AA compliance. |
| **8** | **API Reference & Data Contracts** | REST endpoints, WebSocket protocol, and sample payloads. |
| **9** | **Troubleshooting, Error Codes & Diagnostics** | Error matrix, system health check commands. |
| **10** | **Deployment & Environment Setup** | Installation, environment variables, and production checklist. |
| **11** | **Glossary of Technical Terms** | Key terms and definitions used throughout this manual. |

---

## Part 1: Executive Overview & Product Philosophy

### 1.1 System Vision & Problem Statement

Modern wealth accumulation across retail traders, High-Net-Worth Individuals (HNWIs), and family offices in Indian equity markets (NSE/BSE) is plagued by **fragmentation and short-term noise**. Investors split assets across multiple brokerages (e.g., Zerodha, Upstox, Groww) to manage margin constraints, distinct strategies, or family member folios. This introduces critical operational bottlenecks:

1. **Fragmented Risk Visibility**: Inability to calculate real-time consolidated portfolio metrics, Herfindahl-Hirschman concentration indices, or blended Drawdown across multiple accounts.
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

Vaultra is built on three non-negotiable architectural pillars that differentiate it from commodity trading tools:

1. **Hardware-Bound Local Security**: All credentials remain 100% encrypted on the host device (`~/.vaultra_vault.enc`). No password or TOTP secret is ever transmitted to remote cloud databases.
2. **Institutional Multi-Broker Aggregation**: Parallel non-blocking execution across connected accounts with unified portfolio deduplication by symbol and ISIN.
3. **Profile-Aware Intelligence**: System recommendations adapt dynamically to the user's explicit investment horizon (1-3Y, 3-5Y, 5-10Y, 10Y+) and risk tolerance (Conservative, Moderate, Aggressive).

```mermaid
flowchart LR
    P1["Pillar 1\nZero-Cloud Local Vault\nFernet AES-256 Encryption\nNo Credentials in Transit"]
    P2["Pillar 2\nConsolidated Analytics\nBlended CAGR, HHI, Drawdown\nSector Concentration Treemaps"]
    P3["Pillar 3\nLT-Focused AI Engine\n200-SMA Structural Trend\nProfile-Aware Multipliers"]
    P1 --- P2 --- P3
    style P1 fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
    style P2 fill:#92400e,color:#f8fafc,stroke:#d97706
    style P3 fill:#065f46,color:#f8fafc,stroke:#10b981
```

---

## Part 2: High-Level System Architecture & Ecosystem Map

### 2.1 C4 Container Architecture Diagram

The diagram below illustrates the architectural boundaries and data flows across the Vaultra frontend HUD, FastAPI orchestrator, local encrypted storage, and external exchange infrastructure.

```mermaid
flowchart TD
    USER["Trader / Investor\nInteracts with trading HUD\nmonitors portfolio risk\nexecutes multi-account orders"]

    subgraph FRONTEND["Vaultra Frontend HUD - React / Vite SPA"]
        UI["React 18 + TypeScript UI\nCyberpunk / Bloomberg HUD\nInteractive charts and controls"]
        THEME["Theme Engine\nCyberpunk - Bloomberg - Zen - Light\nCSS Variable Token System"]
    end

    subgraph BACKEND["Vaultra Core Engine - FastAPI / Uvicorn"]
        API["REST and WebSocket Router\n/api/portfolio, /api/risk\n/api/trading, /api/reports"]
        TM["Token Manager\nAutomated TOTP Login Cycles\nBroker Session Health Monitor"]
        PM["Portfolio Manager\nParallel Multi-Broker Fetch\nSymbol and ISIN Deduplication"]
        RM["Risk Engine\nHHI, CAGR, Max Drawdown\n8-Factor Risk Sub-Scores"]
        AI["AI and News Engine\n200-SMA Structural Trend\nCapex Sentiment Scoring"]
    end

    subgraph LOCAL["Host Machine Local Storage"]
        VAULT[("~/.vaultra_vault.enc\nFernet AES-256 Encrypted\nPasswords and TOTP Base32 Keys")]
        PROF[("~/.vaultra_profile.json\nInvestment Horizon\nRisk Tolerance and Sector Prefs")]
    end

    ZERODHA["Zerodha Kite Connect v3\nKite API and WebSocket\nLive NSE/BSE Feed and Execution"]
    UPSTOX["Upstox API v2\nOAuth2 and REST\nDemat Holdings and Trading"]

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
```

---

### 2.2 Tech Stack Breakdown

| Component Layer | Technology | Primary Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18, Vite 5, TypeScript | SPA UI with modular component hierarchy. |
| **Styling and Design System** | CSS Variables, Glassmorphism tokens, Custom UI utilities | Dynamic theme engine (4 themes) and WCAG 2.2 AA compliance. |
| **Charting and Visualization** | Chart.js, Canvas SVG, TradingView Lightweight Charts | Interactive P&L, risk gauge, sector treemaps, and candlestick charts. |
| **Backend Framework** | Python 3.14+, FastAPI, Uvicorn | Async REST API and WebSocket proxy server. |
| **Broker Protocols** | `kiteconnect`, `jugaad-trader`, Upstox REST v2 | Multi-broker protocol translation and exchange session control. |
| **Cryptography / Storage** | `cryptography.fernet`, `pyotp` (RFC 6238), PBKDF2 | Hardware-bound credential encryption (`~/.vaultra_vault.enc`). |
| **Data Processing** | Pandas, NumPy, YFinance API | Quantitative indicator analysis, HHI computation, and SIP projection. |
| **Documentation** | Playwright, python-docx, Mermaid | Automated app screenshot capture and Word document generation. |

---

## Part 3: Deep-Dive Module Capabilities

### Module 3.1: Consolidated Multi-Broker Asset Engine

#### Description

The Asset Engine aggregates stock holdings, mutual fund folios, ETFs, and smallcases across all linked accounts into a unified data structure. It handles symbol normalization (e.g., mapping `TATAMOTORS` across Zerodha and Upstox) and deduplicates ISIN codes so holdings in the same scrip across multiple accounts are presented as a single consolidated row with blended average cost.

#### Data Fetch & Processing Sequence

```mermaid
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
    PM->>PM: Compute Blended Avg Price and Total P&L
    PM-->>API: Return Consolidated Holdings List
    API-->>UI: 200 OK with JSON Payload
    UI->>User: Renders Portfolio Table with Account Badges
```

#### Parameter Input Matrix

| Parameter Name | Data Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `account_id` | `string` | No (Default: `ALL`) | Filter portfolio scope (`ALL` or specific account ID such as `zerodha_DEMO_01`). |
| `segment` | `string` | No (Default: `ALL`) | Asset segment filter: `EQ`, `MF`, `FO`, or `SGB`. |
| `density` | `string` | No (Default: `default`) | UI table density mode: `compact`, `default`, or `comfortable`. |

---

### Module 3.2: Risk & Trajectory Engine

#### Description

Calculates institutional-grade risk metrics including Herfindahl-Hirschman Index (HHI), Maximum Drawdown, Portfolio CAGR, and 8 sub-score factors. It projects portfolio growth over 12M, 36M, and 60M horizons across Base (+12%), Bull (+15%), and Bear (+8%) scenarios.

#### Risk Metric Reference Matrix

| Indicator / Metric | Calculation Basis | Healthy Target Range |
| :--- | :--- | :--- |
| **Herfindahl-Hirschman Index (HHI)** | Sum of squared asset weight percentages | Less than 1500 = Well-Diversified. Greater than 2500 signals concentration risk. |
| **Portfolio CAGR** | Weighted annual return of Equity + MF components | Greater than 12.0% annual target compounding rate. |
| **Max Drawdown** | Peak-to-trough drop over 3-year lookback | Greater than -15.0% limit for conservative profiles. |
| **Cash Liquidity %** | Liquid cash and collateral balance / Total Portfolio Value | 5% to 15% buffer requirement. |
| **Risk Score (0-100)** | Composite of 8 sub-factors (HHI, Drawdown, Liquidity, etc.) | Less than 40 is Healthy; 40-70 is Moderate; Greater than 70 is High Risk. |

---

### Module 3.3: Long-Term AI Signal & News Intelligence Engine

#### Description

Scans portfolio holdings and market instruments for long-term accumulation opportunities. Unlike short-term trading scanners, Vaultra's AI Engine incorporates the **200-day Simple Moving Average (SMA200)** for structural trend integrity and evaluates financial news for multi-year capital expenditure (capex), order book expansions, and promoter holding shifts.

> [!TIP]
> **Long-Term Signal Adjustment**: For profiles with a 5-10 Year horizon, the AI Engine automatically increases price targets to +25% for STRONG_BUY signals and suppresses low-confidence signals (Confidence less than 80%) for CONSERVATIVE profiles.

#### Signal Generation Process

```mermaid
flowchart TD
    RAW["Raw Market and News Data\nYFinance Historical OHLCV\nRSS Financial News Feed"]
    SMA["SMA 200 Structural Trend Check\nPrice vs 200-Day Moving Average\nSMA20 vs SMA50 Momentum Cross"]
    BULL["Bullish Structure\nPrice Above 200-Day SMA\nApply Horizon Multipliers"]
    BEAR["Downtrend Pressure\nPrice Below 200-Day SMA\nReduce Confidence Score"]
    TARG["Adjusted Price Target\n10Y Horizon: +40% Target\n5Y Horizon: +25% Target\n3Y Horizon: +15% Target"]
    HEDGE["Protective Action\nFlag PORTFOLIO_INSURANCE\nSuggest Protective Put Entry"]
    OUT["Final Signal Output\nSignal: STRONG_BUY / BUY / HOLD\nConfidence Score 0-100\nTime Horizon Recommendation"]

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
```

---

## Part 4: Security, Encryption & Credential Vault Architecture

### 4.1 Encryption Protocols & Storage Mechanics

Vaultra protects user credentials using industry-standard cryptography with a zero-cloud-transmission guarantee:

1. **Symmetric Encryption**: Fernet implementation of **AES-256-CBC** with HMAC-SHA256 authentication.
2. **Key Derivation**: Hardware-bound unique salt combined with PBKDF2 HMAC-SHA256 (100,000 iterations).
3. **Automated TOTP Generation**: Time-based One-Time Password generation conforming to **RFC 6238** using stored Base32 secret keys.
4. **Zero Network Transmission**: The vault file `~/.vaultra_vault.enc` never leaves the host machine at any point in the authentication lifecycle.

```mermaid
flowchart TD
    INPUT["User Input\nAPI Key, TOTP Base32 Secret\nBroker Password"]
    KD["Key Derivation\nPBKDF2 HMAC-SHA256\n100,000 Iterations + Local Machine Salt"]
    ENC["Fernet AES-256-CBC Encryption Engine\nHMAC-SHA256 Authentication\nTimestamp-Bound Token"]
    VAULT["Encrypted Vault File\n~/.vaultra_vault.enc\nNEVER leaves Local Machine"]
    TOTP["RFC 6238 TOTP Generator\nComputes 6-Digit One-Time Code\nfrom Stored Base32 Secret"]
    BROKER["Broker API\nZerodha Kite / Upstox OAuth\nHTTPS Session Establishment"]

    INPUT --> KD --> ENC --> VAULT
    VAULT -->|"On Login Request"| TOTP
    TOTP -->|"HTTPS Only"| BROKER

    style INPUT fill:#1e3a8a,color:#f8fafc,stroke:#3b82f6
    style VAULT fill:#065f46,color:#f8fafc,stroke:#10b981
    style BROKER fill:#78350f,color:#f8fafc,stroke:#d97706
```

---

### 4.2 Broker Session Token Lifecycle

The diagram below details the state machine governing automated session initialization, TOTP verification, live polling, and token refresh.

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated: System Startup or Account Added

    Unauthenticated --> Authenticating: Unlock Encrypted Vault
    Authenticating --> Active: HTTP 200 Token Granted
    Authenticating --> ErrorAuth: Invalid Credentials or TOTP Mismatch

    Active --> LivePolling: Begin Ticker and Holdings Stream
    LivePolling --> Active: Healthy HTTP 200 Response

    LivePolling --> Expired: HTTP 401 Unauthorized
    Expired --> AutoRenewed: Auto TOTP Relogin Success
    AutoRenewed --> Active: Session Restored Zero Relogin Prompt
    Expired --> ErrorAuth: Re-Authentication Failed

    ErrorAuth --> Unauthenticated: Display Session Lost Alert Banner
    Unauthenticated --> [*]: Account Removed
```

---

## Part 5: Intelligence & Analytics Engine Mechanics

### 5.1 Mathematical Formulations

#### 1. Herfindahl-Hirschman Index (HHI)

Measures asset concentration across portfolio holdings. Where $w_i$ = Current Value of Asset $i$ / Total Portfolio Value:

$$HHI = \sum_{i=1}^{N} \left( w_i \times 100 \right)^2$$

- $HHI < 1500$: Well-diversified.
- $1500 \le HHI \le 2500$: Moderately concentrated.
- $HHI > 2500$: High concentration risk.

#### 2. Compound Annual Growth Rate (CAGR)

Computes geometric annual return, where $n$ is the investment duration in years:

$$CAGR = \left( \frac{V_{\text{final}}}{V_{\text{initial}}} \right)^{\frac{1}{n}} - 1$$

#### 3. Maximum Drawdown (MDD)

Evaluates maximum peak-to-trough capital decline:

$$MDD = \frac{V_{\text{trough}} - V_{\text{peak}}}{V_{\text{peak}}}$$

#### 4. Long-Term Technical Score

The technical score $S_{\text{tech}}$ incorporates 20-day, 50-day, and 200-day moving averages plus RSI:

$$S_{\text{tech}} = \text{SMA}_{200}\text{Score} + \text{Momentum Score} + \text{RSI Score}$$

Where SMA200 Score = +25 if price above SMA200, -25 if below. Momentum Score = +15 if SMA20 > SMA50, -15 if below.

---

### 5.2 Risk Score Sub-Factor Breakdown

The composite Risk Score (0-100) is derived from 8 independent sub-factors, each weighted and capped:

| Sub-Factor | Weight | Healthy Threshold | Penalty Logic |
| :--- | :--- | :--- | :--- |
| **HHI Concentration** | 25% | Less than 1500 | Scaled penalty for HHI 1500-5000. |
| **Drawdown Severity** | 20% | Greater than -15% | Full penalty if drawdown less than -30%. |
| **Sector Diversity** | 15% | 5 or more sectors | Penalty per missing sector below 5. |
| **Cash Liquidity** | 15% | 5% to 15% | Penalty if less than 3% or greater than 30% cash. |
| **Portfolio CAGR** | 10% | Greater than 12% | Penalty if CAGR less than 8%. |
| **SIP Consistency** | 5% | Active monthly SIP | Penalty if no active SIP found. |
| **Leverage Exposure** | 5% | Less than 10% FO notional | Penalty for high FO/leverage exposure. |
| **Profile Alignment** | 5% | Horizon match | Penalty if profile mismatch detected. |

---

## Part 6: Multi-Terminal Order Management & Execution System

### 6.1 Supported Order Matrix

| Order Type | Trigger Condition | Execution Parameters | Use Case |
| :--- | :--- | :--- | :--- |
| **LIMIT** | Market Price at or below Limit Price (BUY) | Quantity, Price, Product (CNC/MIS/NRML) | Controlled entry at specific valuation. |
| **MARKET** | Instant Execution | Quantity, Product | Immediate execution at best available offer. |
| **GTT Single** | Market Price crosses Trigger Price | Trigger Price, Limit Price, Quantity | Long-term breakout buy or stop loss. |
| **GTT OCO Two-Leg** | Leg 1: Stop-Loss Trigger OR Leg 2: Target Trigger | Stop-Loss Price, Target Price, Limit Prices | Complete automated position management. |

---

### 6.2 GTT OCO Order Flow

```mermaid
flowchart TD
    FORM["GTT OCO Order Form\nEnter Symbol, Qty, Stop-Loss, Target\nSelect Account, Exchange, Product"]
    MARGIN["Pre-Trade Margin Check\nFetch Available Cash\nCompute Required Margin"]
    OK{"Margin\nSufficient?"}
    WARN["Inline Warning Badge\nDisplays Cash Deficit Amount\nSuggests Qty Reduction"]
    DISPATCH["Dispatch to Broker API\nPOST /api/gtt/place\nBroker: Zerodha Kite v3"]
    LEG1["Leg 1: Stop-Loss Trigger\nActivates on Price Drop\nExecutes Sell at Stop-Loss Limit"]
    LEG2["Leg 2: Target Trigger\nActivates on Price Rise\nExecutes Sell at Target Limit"]
    RESULT["GTT Order Confirmed\nTrigger ID Assigned\nMonitored by Exchange"]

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
```

> [!IMPORTANT]
> **Pre-Trade Exposure Checks**: Before dispatching an order to exchange routers, Vaultra verifies `required_margin <= available_cash`. If margin is insufficient, an inline warning badge is rendered with the exact cash deficit amount.

#### Position Conversion Logic (MIS to CNC)

For open intraday positions (product = MIS), users can perform seamless conversion to long-term delivery (product = CNC):

1. **API Call**: `POST /api/trading/convert-position`
2. **Payload**:

```json
{
  "account_id": "zerodha_DEMO_01",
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

| Theme | Background | Accent Colors | Typography | Ideal Use |
| :--- | :--- | :--- | :--- | :--- |
| **Cyberpunk HUD** | `#05070f` Deep Black | Neon Cyan `#00d4ff` and Amber `#ffb703` | Syne and JetBrains Mono | Multi-monitor trading desk. |
| **Bloomberg Pro** | `#0a0c10` Charcoal | Amber `#ffb703` | IBM Plex Mono | Professional terminal aesthetic. |
| **Neumorphic Zen** | `#0b1329` Slate | Indigo `#6366f1` and Emerald `#10b981` | Outfit and Fira Code | Focused long-term monitoring. |
| **Solar Aurora** | `#f8fafc` Pristine White | Royal Blue `#1e3a8a` and Slate `#334155` | Plus Jakarta Sans | Daytime readability and presentations. |

---

### 7.2 Table Density Modes

| Mode | Row Height | Font Size | Cell Padding | Ideal Display Device |
| :--- | :--- | :--- | :--- | :--- |
| **Compact** | `32px` | `12px` | `4px 12px` | High-density multi-monitor setups (1080p / 4K). |
| **Default** | `44px` | `13px` | `12px 16px` | Standard laptop displays (13" to 16"). |
| **Comfortable** | `56px` | `14px` | `18px 20px` | Touchscreens and tablet interfaces. |

---

### 7.3 Accessibility & Input Standards (WCAG 2.2 AA)

- **Focus Rings**: Distinctive `2px solid var(--accent-cyan)` outline with `2px` offset on `:focus-visible`.
- **Touch Targets**: Minimum interactive element height of `36px` to `38px` across buttons, inputs, and toggles.
- **Tabular Data**: Monospace font (`font-family: var(--font-mono)`) applied to all numerical figures for clean vertical column alignment.
- **Color Contrast**: All text/background pairs meet WCAG 2.2 AA minimum 4.5:1 contrast ratio.
- **Keyboard Navigation**: Full tab-order support across sidebar navigation, header controls, and modal dialogs.

---

## Part 8: API Reference & Data Contracts

### 8.1 REST API Endpoints Summary

| Endpoint Path | Method | Description | Request Query / Body | Sample Response Key |
| :--- | :--- | :--- | :--- | :--- |
| `/api/accounts/` | `GET` | Return list of configured broker accounts and connection statuses. | None | `[{"account_id": "zerodha_1", "is_authenticated": true}]` |
| `/api/portfolio/holdings` | `GET` | Fetch consolidated equity holdings. | `account_id=ALL` | `[{"symbol": "RELIANCE", "current_value": 150000}]` |
| `/api/portfolio/mf-holdings` | `GET` | Fetch consolidated mutual fund folios. | `account_id=ALL` | `[{"fund_name": "Parag Parikh", "current_value": 91095}]` |
| `/api/risk/profile` | `GET` | Calculate deep risk profile, HHI, and sub-scores. | `account_id=ALL` | `{"score": 42, "level": "MODERATE", "hhi": 1240}` |
| `/api/profile` | `GET` | Fetch current user investment profile. | None | `{"horizon": "5-10Y", "risk": "MODERATE"}` |
| `/api/profile` | `POST` | Save user investment profile. | `InvestmentProfile` JSON | `{"status": "saved"}` |
| `/api/gtt/place` | `POST` | Place single or OCO GTT trigger order. | `GTTOrderRequest` JSON | `{"status": "success", "trigger_id": 98124}` |
| `/api/reports/pnl` | `GET` | Fetch historical P&L report. | `from_date`, `to_date` | `{"realized_pnl": 45200.50, "items": [...]}` |
| `/api/reports/tradebook` | `GET` | Fetch tradebook entries for date range. | `from_date`, `to_date` | `[{"symbol": "INFY", "trade_type": "BUY", "qty": 10}]` |
| `/api/reports/fund-balance` | `GET` | Fetch live fund / margin balance. | `account_id` | `{"available_cash": 125000, "used_margin": 43000}` |

---

### 8.2 WebSocket Market Data Feed Protocol

- **Endpoint**: `ws://localhost:8000/ws/market-data`
- **Protocol**: JSON-formatted ticker broadcast on live NSE/BSE price updates.
- **Sample Payload**:

```json
{
  "type": "ticker_update",
  "timestamp": "2026-08-12T07:45:00Z",
  "data": {
    "NIFTY 50": { "last_price": 24350.15, "change": 120.40, "change_pct": 0.50 },
    "BANKNIFTY": { "last_price": 51200.80, "change": -85.20, "change_pct": -0.17 },
    "RELIANCE": { "last_price": 2943.60, "change": 28.10, "change_pct": 0.96 }
  }
}
```

---

### 8.3 Investment Profile Schema

```json
{
  "horizon": "5-10Y",
  "risk_tolerance": "MODERATE",
  "monthly_sip_amount": 25000,
  "target_corpus": 10000000,
  "sector_preferences": ["Technology", "Healthcare", "Financials"],
  "avoid_sectors": ["Tobacco", "Gambling"],
  "insurance_threshold_pct": 15.0
}
```

---

## Part 9: System Troubleshooting, Error Codes & Maintenance Guide

### 9.1 Error Code Resolution Matrix

| Error Code / Message | Root Cause | Remediation Procedure |
| :--- | :--- | :--- |
| `HTTP Error 401: Unauthorized` | Broker OAuth access token expired or TOTP secret mismatch. | Open **Accounts & Vault**, click **Edit Token**, paste fresh token or trigger TOTP re-login. |
| `Upstox UDAPI1221: Static IP Error` | Upstox API app requires static IP registration for live private endpoints. | Copy the public IP shown in the amber recovery bar and register at `upstox.com/developer/apps`. |
| `INSUFFICIENT_MARGIN` | Account available cash is lower than required order margin. | Reduce quantity, select a different account, or change order product type from CNC to MIS. |
| `INVALID_ISIN_FORMAT` | Upstox or Zerodha item missing valid ISIN string. | System auto-extracts ISIN from `instrument_key`. Ensure v1.0.0+ is installed. |
| `WEBSOCKET_DISCONNECTED` | Local dev server stream closed or network interrupted. | Auto-reconnect fires every 5s. Toggle **POLLING: AUTO** in header if stream stalls. |
| `ProfileNotFound` | Investment Profile Wizard not completed. | Navigate to **Settings > Investment Profile** and complete the 6-step wizard. |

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

## Part 10: Deployment & Environment Setup

### 10.1 Prerequisites

| Requirement | Minimum Version | Notes |
| :--- | :--- | :--- |
| **Python** | 3.11+ (Tested: 3.14) | Required for backend engine and FastAPI server. |
| **Node.js** | 18.0+ | Required for Vite/React frontend HUD. |
| **pip / venv** | Latest | Backend dependency isolation. |
| **npm** | 9.0+ | Frontend package management. |
| **OS** | macOS 13+ / Ubuntu 22.04+ / Windows 11 | Cross-platform support. |

---

### 10.2 Installation Steps

1. **Clone the repository**:

```bash
git clone https://github.com/manvenpratap/Vaultra.git
cd Vaultra
```

2. **Set up the backend environment**:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

3. **Start the backend server**:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

4. **Set up the frontend**:

```bash
cd ../frontend
npm install
npm run dev
```

5. **Open the HUD**: Navigate to `http://localhost:5173` in your browser.

---

### 10.3 Environment Variables Reference

| Variable | Required | Description | Example |
| :--- | :--- | :--- | :--- |
| `UPSTOX_PROXY` | No | HTTP/HTTPS proxy URL for Upstox API routing (SEBI Static IP bypass). | `http://user:pass@proxy.example.com:8080` |
| `VAULTRA_VAULT_PATH` | No | Override default vault file location. | `/custom/path/.vaultra_vault.enc` |
| `VAULTRA_PORT` | No | Override backend server port (default: 8000). | `9000` |

> [!WARNING]
> **Static IP Requirement**: Upstox API's private endpoints (Portfolio, Holdings, Orders) require a registered static IP in the Upstox Developer Console. If your machine's public IP changes, configure `UPSTOX_PROXY` to route through a stable egress IP such as a Cloudflare Worker relay.

---

### 10.4 Production Readiness Checklist

- All broker accounts added via Accounts and Vault modal.
- TOTP secrets verified and automated login tested for each account.
- Upstox static IP registered at `upstox.com/developer/apps`.
- Investment Profile Wizard completed.
- Backend diagnostic suite reports `Status: OK`.
- Frontend HUD accessible at `localhost:5173`.

---

## Part 11: Glossary of Technical Terms

| Term | Definition |
| :--- | :--- |
| **AES-256-CBC** | Advanced Encryption Standard with 256-bit key in Cipher Block Chaining mode. Used by Fernet for credential encryption. |
| **CAGR** | Compound Annual Growth Rate — the geometric mean annual return of an investment over a specified period. |
| **CNC** | Cash and Carry — a delivery-based product type in Indian equity markets where shares are held in the demat account. |
| **Enctoken** | Zerodha Kite's session token format returned after successful login, used to authenticate subsequent API calls. |
| **Fernet** | A symmetric encryption scheme from the `cryptography` Python library implementing AES-256-CBC with HMAC-SHA256. |
| **GTT** | Good Till Triggered — a persistent conditional order type on Zerodha Kite that remains active until the trigger price is hit. |
| **HHI** | Herfindahl-Hirschman Index — a measure of market or portfolio concentration calculated as the sum of squared weight percentages. |
| **ISIN** | International Securities Identification Number — a 12-character alphanumeric code uniquely identifying a financial security globally. |
| **MDD** | Maximum Drawdown — the maximum observed loss from a portfolio peak to a subsequent trough before a new peak is attained. |
| **MIS** | Margin Intraday Square-off — an intraday product type where positions are automatically squared off before market close. |
| **NRML** | Normal — a product type used for F&O positions carried overnight using standard margin requirements. |
| **OCO** | One-Cancels-the-Other — a two-leg GTT order where triggering one leg automatically cancels the other. |
| **PBKDF2** | Password-Based Key Derivation Function 2 — a key stretching algorithm using HMAC-SHA256 with 100,000 iterations. |
| **RFC 6238** | The IETF standard specification for Time-Based One-Time Passwords (TOTP) used for 2FA authentication. |
| **SIP** | Systematic Investment Plan — a disciplined periodic investment strategy into mutual funds at fixed intervals. |
| **SMA200** | 200-Day Simple Moving Average — a key long-term technical indicator used to identify structural bull/bear market regimes. |
| **TOTP** | Time-Based One-Time Password — a 6-digit authentication code generated from a shared Base32 secret key, valid for 30 seconds. |
| **UDAPI1221** | Upstox API error code indicating a SEBI-mandated static IP mismatch for private account endpoint access. |

---

*End of Vaultra Product Capability Manual — Document Revision 1.0 · August 2026*
