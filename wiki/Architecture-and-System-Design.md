# Vaultra (MultiTrader) — Architecture & System Design

> **Executive Overview**: Local-first institutional multi-broker algorithmic trading and consolidated family wealth workstation. Powered by **Python 3.14 / FastAPI 0.115 (`:8001`)**, **74 Quantitative & Tax Orchestrators**, **React 18.2 + Vite 5.4 (`:5174`)**, **D3.js + TradingView Lightweight Charts**, and **Capacitor 8.5 Native Mobile Containers**.

All five core engineering blueprints are embedded below as native GitHub Mermaid diagrams aligned with the repository Archify v3.0 models.

---

## 🏛️ 1. System Architecture

```mermaid
flowchart TD
    User["👤 Multi-Platform Clients\nReact Vite (:5174) · Standalone Android APK (Chaquopy) · iOS Simulator"]

    subgraph Workstation["💻 Local Vaultra Workstation (Zero Cloud Vault)"]
        API["⚡ FastAPI ASGI Gateway (:8001)\n19 Routers · 490+ Endpoints · /ws Broadcaster"]
        Vault["🔐 Fernet Vault & TOTP Engine\n~/.omnitrader_key · pyotp · UDAPI1221 Auto-IP"]

        subgraph Engines["🧠 74 Quantitative & Tax Orchestrators"]
            Quant["🧪 Awesome-Quant & Market-Lab\nSABR/SVI · HRP/NCO · GJR-GARCH · CPCV · 515 Stocks"]
            RiskGate["🛡️ Risk & Quant Gate\nVPIN · PSR >= 75% · Margin"]
            Exec["⚡ Hamilton & SOR Router\n5-Vault Pro-Rata · Kyle λ"]
            Tax["🧾 36 ITR & Tax Sieves\n8-Factor Risk · ITR-2/3 JSON · .xlsx"]
        end

        DB[("💾 Local State & 5Y Store\nvaultra_state.db · Market-Lab 515")]
    end

    subgraph External["🌐 Live Feeds & Broker Gateways"]
        Zerodha["📈 Zerodha Kite (4)\nEnctoken · F&O · Depth · MF"]
        Upstox["📊 Upstox API v2/v3 (1)\nOAuth2 · SEBI Static IP Proxy"]
        Feeds["📡 Public Institutional Feeds\nNSE · AMFI NAVs · Yahoo Macro · RSS"]
    end

    User -->|"REST / WebSocket"| API
    Vault -->|"Decrypted Session Tokens"| API
    API -->|"analytics"| Quant
    API -->|"order intents"| RiskGate
    RiskGate -->|"approved"| Exec
    Exec --> DB
    Quant --> DB
    DB -->|"trades & fills"| Tax
    Exec -->|"asyncio.gather"| Zerodha
    Exec -->|"asyncio.gather"| Upstox
    Quant --> Feeds
```

### Component Breakdown
* **API Gateway (`backend/api/`)**: 19 modular FastAPI routers on `127.0.0.1:8001` with GZip compression, LAN CORS support (`192.168.x.x` / `10.x.x.x` for iPhone/Android), and `/ws` multiplexed tick broadcasting.
* **Local Vault & TOTP (`backend/auth/`)**: Fernet AES encryption key (`~/.omnitrader_key`, POSIX `0600`) + encrypted family account store (`~/.omnitrader_accounts.json`) + `pyotp` headless 2FA login + Upstox SEBI static-IP mismatch auto-detector.
* **74 Orchestrator Modules (`backend/orchestrator/`)**: Decoupled engines for multi-broker routing, Hamilton largest-remainder apportionment, Awesome-Quant institutional pricing/risk/backtesting, `market-lab` 5Y signal generation, and 36 Indian statutory tax sieves.

---

## 🔄 2. Intraday Operational Workflow

```mermaid
flowchart LR
    A["08:30 IST Boot\nXBOM Calendar · Fernet TOTP\n5 Family Vaults"] --> B["09:00 IST Research & Sizing\n8-Test CPCV + Kelly\nMarket-Lab 515 Scan"]
    B --> C["09:20 IST Quant Gate\nPSR >= 75% · XBOM Live\nHRP / GJR-GARCH Weights"]
    C --> D["Margin & VPIN Guard\nSEBI Cap · Toxicity Check\nSpot-Index Guard"]
    D --> E["Hamilton & SOR Dispatch\nPro-Rata + MPP Limit\nZerodha (4) + Upstox (1)"]
    E --> F["15:15–15:30 IST Close & Tax\nShort-First Flatten\nSQLite + 112A Tax (.xlsx)"]
```

---

## ⚡ 3. Multi-Broker Basket Order Sequence

```mermaid
sequenceDiagram
    autonumber
    actor UI as Trade HUD / Algo Scheduler
    participant API as FastAPI Core :8001
    participant Guard as Risk Gate (VPIN · PSR · Margin)
    participant SOR as Hamilton & SOR
    participant Z as Zerodha (4 Vaults)
    participant U as Upstox (1 Static-IP Vault)
    participant DB as SQLite & 36 Tax Sieves

    UI->>API: POST /api/orders/basket or /algos/deploy
    API->>Guard: Check Margins, VPIN Toxicity & PSR >= 75%
    Guard-->>SOR: Approved -> Hamilton Apportionment
    par Concurrent Broker Fanout (asyncio.gather)
        SOR->>Z: Async Dispatch + Auto SL (4 Accts, TOTP Reauth)
        SOR->>U: Async Dispatch via Proxy (1 Acct, UDAPI1221 Check)
        Z-->>SOR: Kite Fill Confirmations
        U-->>SOR: Upstox Fill Confirmation
    end
    SOR->>DB: Persist Fills & Realized P&L
    DB-->>API: Update Tax Ledger & 112A State
    API-->>UI: Stream Live MTM via WebSocket (/ws)
```

---

## 🌊 4. Real-Time Market Data & Quant Pipeline

```mermaid
flowchart LR
    subgraph Sources["1. Upstream Data"]
        WS["📡 Broker WS & Depth\nKite / Upstox L2"]
        Hist["📚 Local Backfill & Feeds\nMarket-Lab 515 (5Y) · NSE · AMFI"]
    end
    subgraph Features["2. Feature & Pricing Engine"]
        Tech["📐 O(1) Indicators\nta · talipp · XBOM Clock"]
        Micro["🔬 L2 Microstructure\nVPIN · Kyle λ · CVD"]
        Vol["📈 Derivatives Surface\nBlack-76 Vollib · SABR · SVI"]
    end
    subgraph Portfolio["3. Optimization & Validation"]
        Alloc["⚖️ Ledoit-Wolf Covariance\nHRP · NCO · Min-CVaR · GJR-GARCH"]
        Robust["✅ 8-Test & Meta-Label\nCPCV/PBO · Romano-Wolf · Causal"]
    end
    subgraph Delivery["4. Live Telemetry"]
        Stream["🔌 /ws Broadcast & REST\nReact HUD · Android · iOS"]
    end

    WS --> Tech
    WS --> Micro
    WS --> Vol
    Hist --> Alloc
    Hist --> Robust
    Micro --> Stream
    Vol --> Stream
    Alloc --> Stream
    Robust --> Stream
```

---

## ⏱️ 5. Session Auth, Polling & Risk Circuit Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Vault_Unlock: Start FastAPI (:8001)
    Vault_Unlock --> TOTP_Handshake: Decrypt ~/.omnitrader_key
    TOTP_Handshake --> Active_Streaming: AUTO Mode (09:00-15:30 IST, XBOM open)
    Active_Streaming --> Standby_Throttle: 15:30 IST Close (30s Standby)
    Standby_Throttle --> Active_Streaming: 09:00 IST Pre-Open / FORCE_ON
    Active_Streaming --> Token_Reauth: 403 TokenException
    Token_Reauth --> Active_Streaming: asyncio auth_lock TOTP Replay
    Active_Streaming --> IP_SelfHeal: Upstox UDAPI1221 Detected
    IP_SelfHeal --> Active_Streaming: IPv4 Registered on Console
    Active_Streaming --> Drawdown_Warning: Daily Loss >= 75% Limit
    Drawdown_Warning --> Breaker_Tripped: Kill Switch Tripped (Cap Breached)
    Breaker_Tripped --> Emergency_Flatten: Short-First Flatten & EOD Lock
    Emergency_Flatten --> Active_Streaming: Manual Risk Center Reset
```

---

## 🧭 6. Consolidated 5-Hub Navigation Architecture (104 Routes · 90 Guides)

Vaultra mirrors an institutional multi-asset desk across **5 Primary Hubs**:

1. **Home (`/`)**: Executive net worth, live MTM banner, cash liquidity, and quick launch cards.
2. **Trade (`/trading/*`)**: Customizable Kite-style Terminal, Multi-Broker Order Form, Live Charts, Order History, L2 Market Depth (`VPIN`/Kyle $\lambda$/CVD), and Automated GTT / Trailing Stop-Loss.
3. **Portfolio (`/portfolio/*`, `/mf/*`)**: Equity Holdings, Open Positions, Mutual Funds (`My Funds`, `Scheme Profiles`, `My SIPs`, `SIP Sweep`, `Withdrawals SWP`), **7-Tab Fund X-Ray**, **HRP/NCO/Min-CVaR Rebalance Optimizer**, **6-Tab Wealth Projection**, and Bonds & T-Bills.
4. **Research (`/lab/*`)**:
   * **Market Intelligence**: 7-Agent AI Signals, Market Mood, RRG Sector Rotation, Global Timezones, News, Events, Strategy Second Brain.
   * **Alpha Screeners**: 80-pt Multibagger, VCP Breakouts, Stockbee Momentum, State-Space Kalman & 3-Leg Johansen Pairs, Exhaustion Reversals.
   * **Options & Hedging**: Strategy Builder (Fill Realism + Vanna/Volga/Charm), SABR/SVI Vol Smile Chain, Smart Money Zones (SMC), Beta Hedging, Price Arbitrage.
   * **12 Algos Portfolio & 27-Model Backtest Lab**: Ledoit-Wolf HRP Allocation, GJR-GARCH Kelly, Paper Blotter, Replay Studio, 1,000-run Monte Carlo, 70/30 Walk-Forward, **8-Test Robustness Battery**, IS/OOS 2D Optimizer, Romano-Wolf Compare Leaderboard, Brokerage Calculator, Dual Cockpit.
5. **Accounts & Tax (`/vaults/*`)**: Broker Accounts, Risk & Stress Test (8-Factor Institutional Attribution Matrix, Sector Limits, Crisis Stress), **36-Module Statutory Tax & Reports Hub** (Tax-Loss Harvesting, Schedule 112A + `.xlsx` Workbook, AIS & 26AS Invariants, Realized P&L, Tradebook, Ledger, Today's Trades, Fund & Margin Balance, Dividends), Trading Limits, App Settings & System Diagnostics.
