# Graph Report - MultiTrader  (2026-08-10)

## Corpus Check
- 74 files · ~410,053 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 520 nodes · 895 edges · 43 communities (30 shown, 13 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 47 edges (avg confidence: 0.59)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a892bf5f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Frontend UI Components & Workspace Controls (Community 0)]]
- [[_COMMUNITY_Community 1|REST API Endpoints & Request Validation Contracts (Community 1)]]
- [[_COMMUNITY_Community 2|Market Charts, Level-2 Depth & Analytics Components (Community 2)]]
- [[_COMMUNITY_Community 3|Market Data Engine, Realtime Quotes & yfinance Fetcher (Community 3)]]
- [[_COMMUNITY_Community 4|Token Manager & Vault Credential Operations (Community 4)]]
- [[_COMMUNITY_Community 5|Navigation Shell & Main App Views (Community 5)]]
- [[_COMMUNITY_Community 6|Base Broker Interface & Core Data Models (Community 6)]]
- [[_COMMUNITY_Community 7|Documentation, Quickstart & Environment Configs (Community 7)]]
- [[_COMMUNITY_Community 8|WebSocket Tick Proxy & Trailing Stop Engine (Community 8)]]
- [[_COMMUNITY_Community 9|Zerodha Kite Web Auth & Programmatic Session Client (Community 9)]]
- [[_COMMUNITY_Community 10|Upstox Broker Client Integration (Community 10)]]
- [[_COMMUNITY_Community 11|Native TOTP RFC-6238 Generator & Configuration (Community 11)]]
- [[_COMMUNITY_Community 12|Zerodha Client, Order & Position Models (Community 12)]]
- [[_COMMUNITY_Community 13|Portfolio Manager & Multi-Broker Orchestrator (Community 13)]]
- [[_COMMUNITY_Community 14|Parallel Multi-Account Dispatcher (Community 14)]]
- [[_COMMUNITY_Community 15|Market Hours & Polling Control State Machine (Community 15)]]
- [[_COMMUNITY_Community 16|Upstox Headless OAuth 2.0 Auth Manager (Community 16)]]
- [[_COMMUNITY_Community 17|Workstation Main Controller & Order Execution Engine (Community 17)]]
- [[_COMMUNITY_Community 18|AI Analytical Pipeline & Signal Generation (Community 18)]]
- [[_COMMUNITY_Community 19|UI Layout & Styling Tokens (Community 19)]]
- [[_COMMUNITY_Community 20|API Utility & Helper Functions (Community 20)]]
- [[_COMMUNITY_Community 21|Historical Data Service & NSE Symbol Cleaner (Community 21)]]
- [[_COMMUNITY_Community 22|System Diagnostics & Error Handling (Community 22)]]
- [[_COMMUNITY_Community 23|Model Context Protocol (MCP) Read-Only Assistant (Community 23)]]
- [[_COMMUNITY_Community 24|Order Book & Depth Models (Community 24)]]
- [[_COMMUNITY_Community 25|Account Margin & Collateral Calculators (Community 25)]]
- [[_COMMUNITY_Community 26|Risk Engine & Drawdown Circuit Breaker (Community 26)]]
- [[_COMMUNITY_Community 27|Watchlist Persistence & Auto-Sync Engine (Community 27)]]
- [[_COMMUNITY_Community 28|Mutual Funds Folio Analytics Engine (Community 28)]]
- [[_COMMUNITY_Community 29|Trade Audit Trail & Execution Logging (Community 29)]]
- [[_COMMUNITY_Community 30|Backend Build Automation Script (Community 30)]]
- [[_COMMUNITY_Community 31|FastAPI Application Setup & Lifespan Hooks (Community 31)]]
- [[_COMMUNITY_Community 32|Terminal Ticker Tape Streamer (Community 32)]]
- [[_COMMUNITY_Community 33|Community 33]]
- [[_COMMUNITY_Community 35|Community 35]]
- [[_COMMUNITY_Community 36|Community 36]]
- [[_COMMUNITY_Community 37|Community 37]]
- [[_COMMUNITY_Community 38|Community 38]]
- [[_COMMUNITY_Community 39|Community 39]]

## God Nodes (most connected - your core abstractions)
1. `apiFetch()` - 32 edges
2. `formatCurrency()` - 29 edges
3. `ZerodhaClient` - 22 edges
4. `UpstoxClient` - 21 edges
5. `main()` - 20 edges
6. `TokenManager` - 16 edges
7. `getPnlClass()` - 15 edges
8. `formatPercent()` - 14 edges
9. `PortfolioManager` - 13 edges
10. `SmallcaseManager` - 13 edges

## Surprising Connections (you probably didn't know these)
- `TokenManager` --uses--> `AccountConfig`  [INFERRED]
  backend/auth/token_manager.py → backend/config.py
- `AccountCreateUpdateRequest` --uses--> `AccountConfig`  [INFERRED]
  backend/api/accounts.py → backend/config.py
- `WeightsUpdateRequest` --uses--> `AccountConfig`  [INFERRED]
  backend/api/accounts.py → backend/config.py
- `lifespan()` --calls--> `PortfolioManager`  [INFERRED]
  backend/main.py → backend/orchestrator/portfolio_manager.py
- `lifespan()` --calls--> `MarketDataBroadcaster`  [INFERRED]
  backend/main.py → backend/market_data/websocket_proxy.py

## Communities (43 total, 13 thin omitted)

### Community 0 - "Frontend UI Components & Workspace Controls"
Cohesion: 0.06
Nodes (54): AccountCard(), AccountCardProps, AccountComparisonChart(), AccountComparisonProps, AccountItem, AccountModal(), AccountModalProps, AssetAllocationDonutChart() (+46 more)

### Community 1 - "REST API Endpoints & Request Validation Contracts"
Cohesion: 0.09
Nodes (43): QuickTradeDrawer(), QuickTradeDrawerProps, RiskGauge(), RiskGaugeProps, DEFAULT_BASKETS, Watchlist, WatchlistManager(), WatchlistManagerProps (+35 more)

### Community 2 - "Market Charts, Level-2 Depth & Analytics Components"
Cohesion: 0.08
Nodes (12): TokenManager for managing broker clients., Adds or updates an account configuration, encrypts & saves, and connects., Deletes an account from active memory and persistent storage., Updates allocation weights for multiple accounts at once., TokenManager, Saves accounts to persistent encrypted file., save_accounts(), lifespan() (+4 more)

### Community 3 - "Market Data Engine, Realtime Quotes & yfinance Fetcher"
Cohesion: 0.11
Nodes (17): AISignalCard(), Header(), navItems, Sidebar(), ThemeSwitcher(), VaultraLogo(), VaultraLogoProps, THEME_DETAILS (+9 more)

### Community 4 - "Token Manager & Vault Credential Operations"
Cohesion: 0.12
Nodes (13): clean_symbol(), get_instrument_analytics(), get_polling_status(), get_quotes(), Market Data API providing live quotes, historical data, fundamental & technical, toggle_polling(), get_master_polling_mode(), is_market_open() (+5 more)

### Community 5 - "Navigation Shell & Main App Views"
Cohesion: 0.1
Nodes (10): Smallcase Gateway Manager for Vaultra - Direct Smallcase Account Holdings & Real, Manages Smallcase Gateway authentication session and live broker Smallcase holdi, Dynamically scans connected broker accounts to calculate exact live Smallcase ho, Returns the user's authentic Smallcase account holdings directly., Returns user's authentic Smallcase account holdings, with optional Zerodha tag s, Queries Smallcase Gateway and connected broker sessions for authentic active Sma, Returns user's authentic Smallcase account holdings directly from connected brok, Manages Smallcase Gateway basket queries, direct Smallcase account holdings sync (+2 more)

### Community 6 - "Base Broker Interface & Core Data Models"
Cohesion: 0.12
Nodes (5): ABC, BrokerClient, MarginInfo, Quote, Base broker client definition and data models.

### Community 7 - "Documentation, Quickstart & Environment Configs"
Cohesion: 0.14
Nodes (16): add_smallcase_holding(), connect_smallcase_gateway(), disconnect_smallcase_gateway(), get_smallcase_baskets(), get_smallcase_status(), Smallcase REST API Endpoints., Returns Smallcase thematic basket catalog., Returns Smallcase Gateway session & authentication status. (+8 more)

### Community 8 - "WebSocket Tick Proxy & Trailing Stop Engine"
Cohesion: 0.12
Nodes (15): 1. Easy One-Command Launch, 2. Access the Application, code:block1 (┌──────────────────────────────────────────────┐), code:block2 (MultiTrader/), code:bash (./start.sh), code:env (# Zerodha Account 1 (Father)), Configuring Real Accounts (`.env`), Key Features (+7 more)

### Community 9 - "Zerodha Kite Web Auth & Programmatic Session Client"
Cohesion: 0.14
Nodes (8): AccountCreateUpdateRequest, Accounts API supporting full frontend CRUD and credential management., WeightsUpdateRequest, PollingToggleRequest, OrderVerifyRequest, SymbolAddRequest, WatchlistCreateRequest, BaseModel

### Community 10 - "Upstox Broker Client Integration"
Cohesion: 0.21
Nodes (7): main(), AFL-Style trailing stop-loss configuration with peak P&L tracking.     Ratchets, Updates the trailing state based on the current tick price.         Returns True, High-performance pooled WebSocket connector.     Maintains a SINGLE active conne, Simulates normalized tick updates broadcast over the ZeroMQ bus., TrailingStopLoss, UnifiedWebSocketProxy

### Community 11 - "Native TOTP RFC-6238 Generator & Configuration"
Cohesion: 0.21
Nodes (6): useWebSocket(), WebSocketState, Quote, Listener, WebSocketManager, wsManager

### Community 12 - "Zerodha Client, Order & Position Models"
Cohesion: 0.21
Nodes (6): FreeKiteClient, Reverse-engineered web-login session manager for Zerodha Kite.     Bypasses Kite, Lifecycle hook: Load cached enctoken or execute headless auth., Pings user profile endpoint with the captured enctoken to verify vitality., Executes a programmatic login flow bypassing Selenium by reproducing Kite's API, Fallback email parser.         Logs into mailbox using imap_tools, extracts the

### Community 13 - "Portfolio Manager & Multi-Broker Orchestrator"
Cohesion: 0.17
Nodes (4): BrokerClient, Order, Extracts Smallcase-tagged holdings directly from Zerodha Kite response., ZerodhaClient

### Community 14 - "Parallel Multi-Account Dispatcher"
Cohesion: 0.17
Nodes (3): OrderResponse, Position, UpstoxClient

### Community 15 - "Market Hours & Polling Control State Machine"
Cohesion: 0.18
Nodes (4): MFHolding, MultiBrokerOrchestrator, MultiBrokerOrchestrator class., PortfolioManager class with individual and family portfolio analyzer.

### Community 17 - "Workstation Main Controller & Order Execution Engine"
Cohesion: 0.22
Nodes (6): AccountConfig, Connectable, PlatformConfig, The "Antigravity" Multi-Broker Multi-Account Consolidated Trading Workstation Ba, Centralized, secure configuration parameters.     Sourced from environment varia, Protocol conforming to magic-di's asynchronous lifecycle hooks.     Enables clea

### Community 18 - "AI Analytical Pipeline & Signal Generation"
Cohesion: 0.2
Nodes (4): MultiBrokerOrchestrator, Orchestrates execution of trading commands concurrently across all configured fa, Establish connections for all child account sessions in parallel., Synchronous REST dispatcher running inside thread worker.

### Community 19 - "UI Layout & Styling Tokens"
Cohesion: 0.25
Nodes (6): FreeUpstoxClient, generate_totp_native(), Automated OAuth 2.0 Token Manager for Upstox portfolio execution.     Utilizes u, Triggers headless authorization to obtain fresh daily token., Automates Upstox's OAuth flow headless:         1. Fetches TOTP dynamically from, Native implementation of RFC 6238 TOTP (Time-Based One-Time Password) algorithm.

### Community 20 - "API Utility & Helper Functions"
Cohesion: 0.47
Nodes (8): add_symbol(), create_watchlist(), delete_watchlist(), get_all_watchlists(), load_custom_watchlists(), Watchlist API for managing multiple custom watchlists and automatic smart watchl, remove_symbol(), save_custom_watchlists()

### Community 23 - "Model Context Protocol (MCP) Read-Only Assistant"
Cohesion: 0.29
Nodes (4): Executes a parent order concurrently across multiple child accounts in parallel., The main controller of the workstation app.     Implements a strict Approval-Fir, Explicit manual approval trigger.         Simulates the user physically clicking, TradingWorkstationApp

### Community 24 - "Order Book & Depth Models"
Cohesion: 0.29
Nodes (7): execute_smallcase_basket(), get_smallcase_investments(), Returns active Smallcase holdings & investments across accounts., Executes a Smallcase thematic basket across specified family accounts., Returns active Smallcase holdings dynamically extracted from live broker account, Returns user's authentic Smallcase holdings directly., Executes a Smallcase thematic basket across specified family accounts.

### Community 25 - "Account Margin & Collateral Calculators"
Cohesion: 0.33
Nodes (3): MultiAgentAnalyticalNetwork, Simulates the structural debate of the TradingAgents framework.     Consists of, Runs the AI pipeline and caches the output as a pending trade ticket.

### Community 27 - "Watchlist Persistence & Auto-Sync Engine"
Cohesion: 0.47
Nodes (3): clean_symbol(), HistoricalDataService, HistoricalDataService fetching real NSE historical market data.

### Community 29 - "Trade Audit Trail & Execution Logging"
Cohesion: 0.4
Nodes (3): ModelContextProtocolClient, Exposes read-only portfolio analysis capabilities directly to AI assistants., Provides read-only consolidation of holdings across all family accounts.

### Community 35 - "Community 35"
Cohesion: 0.67
Nodes (3): AccountConfig, load_accounts(), Configuration module for loading environment variables and account details.

## Knowledge Gaps
- **118 isolated node(s):** `The "Antigravity" Multi-Broker Multi-Account Consolidated Trading Workstation Ba`, `Native implementation of RFC 6238 TOTP (Time-Based One-Time Password) algorithm.`, `Protocol conforming to magic-di's asynchronous lifecycle hooks.     Enables clea`, `A lightweight implementation of type-driven dependency injection.     Ensures sh`, `Centralized, secure configuration parameters.     Sourced from environment varia` (+113 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `TokenManager` connect `Community 2` to `Community 35`, `Community 13`, `Community 6`, `Community 14`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Why does `AccountConfig` connect `Community 35` to `Community 9`, `Community 2`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `AccountCreateUpdateRequest` connect `Community 9` to `Community 35`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `ZerodhaClient` (e.g. with `BrokerClient` and `OrderResponse`) actually correct?**
  _`ZerodhaClient` has 10 INFERRED edges - model-reasoned connections that need verification._
- **Are the 10 inferred relationships involving `UpstoxClient` (e.g. with `BrokerClient` and `OrderResponse`) actually correct?**
  _`UpstoxClient` has 10 INFERRED edges - model-reasoned connections that need verification._
- **What connects `The "Antigravity" Multi-Broker Multi-Account Consolidated Trading Workstation Ba`, `Native implementation of RFC 6238 TOTP (Time-Based One-Time Password) algorithm.`, `Protocol conforming to magic-di's asynchronous lifecycle hooks.     Enables clea` to the rest of the system?**
  _118 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._