# MultiTrader (Vaultra) — Architecture & System Design

> **Executive Overview**: High-throughput multi-broker algorithmic trading workstation and unified family portfolio execution engine. Operates locally on Python FastAPI ASGI and React Vite, orchestrating real-time basket orders across multiple Zerodha Kite Connect and Upstox API v2 accounts simultaneously with automated TOTP session refresh, risk guard rails, and zero third-party subscription costs.

All system architectures, execution workflows, broker sequences, market data pipelines, and trading lifecycles are embedded below as native Mermaid diagrams with full architectural explanations.

---

## 🏛️ 1. System Architecture

```mermaid
flowchart TD
    User["👤 Trader Console\n(React Vite SPA)"]
    
    subgraph Workstation["💻 Local MultiTrader Workstation (Zero Cloud Subscription)"]
        API["⚡ FastAPI Gateway\n(Python ASGI :8000)"]
        Auth["🔑 TOTP Auth Engine\n(Auto-Session Refresh)"]
        
        subgraph ExecutionEngine["🛡️ Risk & Execution Engine"]
            Risk["🛡️ Risk Sentinel\n(Margin & Max Loss Guard)"]
            Router["⚡ Broker Router\n(Concurrent Dispatcher)"]
        end
        
        Ledger[("💾 Local SQLite DB\n(Orders & P&L Ledger)")]
    end

    subgraph Brokers["🌐 External Broker APIs"]
        Zerodha["📈 Zerodha Kite Connect\n(4 Family Accounts)"]
        Upstox["📊 Upstox API v2\n(1 Family Account)"]
    end

    User -->|"REST / WS"| API
    Auth -->|"sessions"| API
    API -->|"basket orders"| Risk
    Risk -->|"approved"| Router
    Risk -->|"audit trail"| Ledger
    Router -->|"async orders"| Zerodha
    Router -->|"async orders"| Upstox
```

### Architectural Breakdown & Component Responsibilities
* **Local MultiTrader Workstation**: Self-contained local server architecture running on the trader's hardware. Eliminates expensive monthly SaaS fees charged by commercial copy-trading platforms while safeguarding proprietary trading logic, API keys, and secret credentials locally.
* **Trader Console (React 19 / Vite SPA)**: Real-time trading dashboard providing one-click basket execution, live aggregate P&L ticker, margin utilization meters across all accounts, and position square-off controls.
* **FastAPI Gateway (:8000)**: Asynchronous Python REST and WebSocket backend handling incoming trade intents, routing live market ticks, and streaming position deltas to the frontend.
* **Automated TOTP Auth Engine**: Employs Python `pyotp` algorithms to automatically generate time-based one-time passwords and execute automated daily pre-market logins against Zerodha and Upstox OAuth endpoints, maintaining valid session tokens without manual intervention.
* **Risk Sentinel**: Hard-coded safety boundary enforcing pre-trade margin checks, per-trade loss caps, aggregate daily drawdown limits (e.g. max 2% portfolio loss), and symbol trade limits before any order is dispatched.
* **Concurrent Broker Router**: Asynchronous order dispatcher utilizing `asyncio.gather()` to broadcast multi-leg order baskets across all configured broker accounts concurrently, achieving sub-20ms multi-account execution.
* **Local SQLite DB Ledger**: ACID relational audit trail recording every order ID, broker timestamp, fill price, slippage, and execution fee.

---

## 🔄 2. Basket Trade Execution Workflow

```mermaid
flowchart LR
    A["1. Basket Order\n(Symbol, qty, ratio)"] --> B["2. Session Check\n(Verify TOTP tokens)"]
    B --> C["3. Margin Sentinel\n(Verify buying power)"]
    C --> D["4. Account Splitter\n(Split across 5 accounts)"]
    D --> E["5. Parallel API Post\n(Zerodha + Upstox)"]
    E --> F["6. Commit Fills\n(SQLite ledger + live P&L)"]
```

### Operational Workflow Stages
1. **Basket Order Intent**: Trader specifies target instrument (e.g. NIFTY Options, equities), order type (MARKET/LIMIT), and account allocation ratios.
2. **Session Verification**: Verifies that active broker access tokens are fresh and not expired. If an expired token is detected, it triggers the headless TOTP re-auth flow.
3. **Margin Sentinel Verification**: Queries real-time cash balances across all accounts. If any single account fails minimum margin requirements, the transaction halts to prevent margin penalties.
4. **Account Proportional Splitting**: Slices master quantity into per-account child order chunks according to predetermined capital weighting.
5. **Parallel Asynchronous Dispatch**: Fires child orders concurrently over HTTPS Keep-Alive connections to Zerodha Kite and Upstox API endpoints.
6. **Fill Reconciliation**: Receives execution receipts, computes average fill price and slippage, writes records to the SQLite ledger, and pushes real-time WebSocket updates to the UI.

---

## ⚡ 3. Basket Order Execution Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Trader as Trader UI
    participant API as FastAPI Core
    participant Risk as Risk Sentinel
    participant Router as Order Router
    participant Z as Zerodha API
    participant U as Upstox API
    participant DB as SQLite DB

    Trader->>API: POST /api/orders/basket
    API->>Risk: Validate Margins & Limits
    activate Risk
    Risk-->>Router: Risk Approved
    deactivate Risk
    par Concurrent Broker Execution
        Router->>Z: POST /orders (4 Accts)
        Router->>U: POST /order (1 Acct)
        Z-->>Router: Zerodha Fills
        U-->>Router: Upstox Fills
    end
    Router->>DB: Record Executed Legs
    DB-->>API: Commit Confirmed
    API-->>Trader: Broadcast Live P&L (WebSocket)
```

---

## 🌊 4. Market Data & Order Flow Pipeline

```mermaid
flowchart LR
    subgraph S1["1. Feeds"]
        Ticks["📡 Broker Tickers\n(Kite & Upstox WS)"]
    end
    subgraph S2["2. Core"]
        FastAPI["⚡ Trading Core\n(FastAPI ASGI)"]
    end
    subgraph S3["3. Guard"]
        Risk["🛡️ Risk Guard\n(Drawdown check)"]
    end
    subgraph S4["4. Execution"]
        Brokers["🏦 5 Family Accounts\n(Zerodha & Upstox)"]
    end
    subgraph S5["5. Telemetry"]
        DB[("💾 SQLite Ledger")]
        UI["📊 Trader Console"]
    end

    Ticks -->|"live ticks"| FastAPI
    FastAPI -->|"intent"| Risk
    Risk -->|"orders"| Brokers
    Brokers -->|"fills"| DB
    DB -->|"P&L telemetry"| UI
```

---

## ⏱️ 5. Workstation Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Workstation_Boot: Run start.sh
    Workstation_Boot --> TOTP_Login: Initialize Uvicorn & Vite
    TOTP_Login --> Pre_Market_Ready: Tokens Validated
    Pre_Market_Ready --> Market_Live: Market Opens (09:15)
    Market_Live --> Kill_Switch: Drawdown > 2% Breached
    Kill_Switch --> Market_Closed: Emergency Position Flatten
    Market_Live --> Market_Closed: Market Closes (15:30)
    Market_Closed --> Workstation_Stop: EOD Ledger Saved & Quit
    Workstation_Stop --> [*]
```

---

## 🧭 6. Consolidated 5-Hub Workstation Navigation

MultiTrader is organized into 5 cohesive institutional workstation hubs:

1. **Cockpit (`/`)**: Executive multi-account overview, consolidated net worth, real-time WebSocket telemetry, and active alerts.
2. **Portfolio & Wealth (`/portfolio`)**: Multi-broker equity holdings, mutual fund folios, active SIPs, asset allocation breakdown, 20-year multi-horizon compounding projections, institutional risk matrix, and family rebalancing.
3. **Execution Terminal (`/trading`)**: Multi-chart grid, L2 market depth, Hamilton proportional order routing, trailing stop ratchets, active positions, and F&O portfolio beta hedging wizard.
4. **Quant Lab (`/lab`)**: Institutional Smart Money Concepts (SMC) & Order Block scanner, 16-strategy Backtester with OpenStatz metrics, Offline HTML Tearsheets & 6-Test Robustness Battery (`/lab/backtest/robustness`), Monte Carlo bootstrap, 6-Agent Consensus Desk (`/lab/signals`), Global Timezone Lead-Lag Scanner (`/lab/timezone`), Strategy Second Brain & Post-Mortem Edge Audit (`/lab/brain`), and 12 Index Option Algos with Survival Guard.
5. **Vaults & Governance (`/vaults`)**: Connected broker vault credentials, automated TOTP session refresh, intraday circuit breakers, and tax-loss harvesting ledger.

