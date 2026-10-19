# MultiTrader (Vaultra) — Architecture & System Design

> **Overview**: High-throughput algorithmic trading terminal, multi-account basket routing, and execution engine.

All system diagrams, operational workflows, execution sequences, data flow pipelines, and lifecycle state machines below are embedded natively using standard GitHub Mermaid syntax.

---

## 🏛️ System Architecture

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

---

## 🔄 Basket Trade Execution Workflow

```mermaid
flowchart LR
    A["1. Basket Order\n(Symbol, qty, ratio)"] --> B["2. Session Check\n(Verify TOTP tokens)"]
    B --> C["3. Margin Sentinel\n(Verify buying power)"]
    C --> D["4. Account Splitter\n(Split across 5 accounts)"]
    D --> E["5. Parallel API Post\n(Zerodha + Upstox)"]
    E --> F["6. Commit Fills\n(SQLite ledger + live P&L)"]
```

---

## ⚡ Basket Order Execution Sequence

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

## 🌊 Market Data & Order Flow Pipeline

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

## ⏱️ Workstation Session Lifecycle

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
