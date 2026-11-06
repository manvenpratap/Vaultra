# App Simplification & Module Consolidation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consolidate MultiTrader's 9 fragmented, overlapping pages into 5 cohesive, high-efficiency core hubs, eliminating duplicate features, duplicate data fetchers, redundant layouts, and hidden drawers.

**Architecture:** Restructure the application into 5 authoritative domains: (1) Cockpit, (2) Portfolio & Wealth, (3) Execution Terminal, (4) Quant Lab, and (5) Vaults & Governance. Consolidate redundant components (e.g. merge `RebalancePlanner` into `FamilyRebalancingSection`), co-locate mutual fund risk/overlap alongside mutual funds, co-locate derivatives hedging inside the terminal, and unify accounts, execution guardrails, and tax reporting. Provide clean URL redirects for legacy routes (`/risk`, `/ai`, `/backtest`, `/reports`, `/settings`).

**Tech Stack:** React 18, TypeScript 5, Vite 5, React Router v6, Tailwind / CSS Variables, Lightweight Charts, Lucide React, FastAPI, Capacitor 6.

## Global Constraints
- Zero emojis across all code files, comments, commit messages, and documentation.
- Maintain full TypeScript strictness with zero build errors (`tsc` passing).
- Preserve all existing backend API contracts and verification tests (`backend/tests/run_all.py` 6/6 passing).
- All legacy URLs (`/risk`, `/ai`, `/backtest`, `/reports`, `/accounts`, `/settings`) must redirect seamlessly with query parameter preservation.
- Keep mobile bottom navigation strictly to 5 primary tabs with zero nested "More" drawers.
- Working tree must be committed cleanly at the conclusion of each task.

---

### Phase 1: Structural Audit & Redundancy Inventory

#### 1. Feature Duplication Matrix

| Feature | Current Locations | Problem | Target Consolidated Destination |
| :--- | :--- | :--- | :--- |
| **Portfolio Rebalancing** | `Portfolio.tsx` (`FamilyRebalancingSection`, 980 lines) AND `AICommand.tsx` (`RebalancePlanner`, 797 lines) | 1,777 lines of split code implementing identical target allocation, drift, and rebalance order calculation. | Consolidate strictly into `FamilyRebalancingSection` inside `Portfolio & Wealth`; delete `RebalancePlanner.tsx`. |
| **Asset Allocation & Net Worth** | `Portfolio.tsx` (`FamilyWealthAnalyzer`, 945 lines), `AICommand.tsx` (`WealthDashboard`, 408 lines), `Dashboard.tsx` (`RiskGauge`, 317 lines) | Users must switch between 3 pages to see net worth breakdown across Equity, MF, Cash, Gold. | Unified under `Portfolio & Wealth` -> Tab: `Allocation & Trajectory`. |
| **Open Orders & Positions** | `Trading.tsx` (tables), `Portfolio.tsx` (tables), `Dashboard.tsx` (recent orders) | Fragmented order management; order cancellation and position closure logic split across two separate pages. | Authoritative live trading positions and open orders reside in `Execution Terminal`; Portfolio focuses on long-term holdings & SIPs. |
| **Mutual Fund Overlap & SIP Analytics** | `Portfolio.tsx` (MF & SIP tables) vs `RiskCenter.tsx` (`MFOverlapAnalyzer`, 781 lines) | To check overlap for a SIP, user must leave Portfolio, open More drawer, and go to RiskCenter. | Direct tab `Risk & Overlap` inside `Portfolio & Wealth`. |
| **Derivatives Hedging Console** | `RiskCenter.tsx` (`DerivativesHedgingConsole`, 937 lines) vs `Trading.tsx` | Hedging beta is calculated in Risk, but orders must be placed in Trading. | Embedded directly into `Execution Terminal` as a dedicated hedging drawer/tab with instant execution. |
| **Broker Vaults vs Guardrails vs Reports** | `Accounts.tsx` (Broker credentials & margins), `Settings.tsx` (Circuit breakers & auto square-off), `Reports.tsx` (Ledger, margins, tax) | Credentials and margins are separated from the execution circuit breakers and financial ledger. | Unified under `Vaults & Governance` (`/vaults`) with 3 clean sub-views: `Brokers & Margins`, `Execution Guardrails`, and `Tax & Ledger`. |
| **AI Signals & Backtesting** | `AICommand.tsx` (Signals & News feed) vs `Backtest.tsx` (Strategy runner & Universe leaderboard) | AI signals use the same quantitative indicators that are backtested in Backtest. | Unified under `Quant Lab` (`/lab`) with tabs: `Strategy Backtester`, `Live Quant Signals`, and `Market News & Sentiment`. |

---

### Task 1: Navigation Core & Route Consolidation

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/Sidebar.tsx`
- Modify: `frontend/src/components/MobileTabBar.tsx`
- Modify: `frontend/src/components/MobileTabBar.css`
- Modify: `frontend/src/components/Sidebar.css`

**Interfaces:**
- Consumes: `NavLink`, `Routes`, `Route`, `Navigate` from `react-router-dom`
- Produces: 5-route clean router:
  - `/` -> `Cockpit` (Dashboard)
  - `/portfolio` -> `PortfolioWealth` (Holdings, SIPs, Allocation, Risk Overlap)
  - `/trading` -> `Terminal` (Charts, Depth, Orders, Positions, Hedging)
  - `/lab` -> `QuantLab` (Backtest, Signals, News)
  - `/vaults` -> `VaultsManagement` (Brokers, Margins, Guardrails, Tax & Reports)
  - Legacy redirects: `/risk` -> `/portfolio?tab=risk`, `/ai` -> `/lab?tab=signals`, `/backtest` -> `/lab?tab=backtest`, `/reports` -> `/vaults?tab=reports`, `/accounts` -> `/vaults?tab=accounts`, `/settings` -> `/vaults?tab=settings`.

- [x] **Step 1: Update App.tsx routing with consolidated routes and backward-compatible redirects**
  Configure the 5 routes and ensure all existing links gracefully navigate to their new unified tabs.
- [x] **Step 2: Restructure Sidebar.tsx navigation links**
  Streamline the sidebar to show the 5 primary hubs: Cockpit, Portfolio & Wealth, Execution Terminal, Quant Lab, and Vaults & Governance.
- [x] **Step 3: Eliminate the "More" drawer from MobileTabBar.tsx**
  Replace the 5th "More" tab button with direct access to the 5 hubs: Cockpit, Portfolio, Terminal, Quant Lab, and Vaults. Remove `isMoreOpen` state and dropdown overlay.
- [x] **Step 4: Verify navigation with build test**
  Run `npm --prefix frontend run build` to ensure all routes and imports compile cleanly.
- [x] **Step 5: Git commit navigation restructuring**
  Commit message: `refactor(nav): consolidate routes into 5 primary hubs and remove mobile more drawer`.

---

### Task 2: Consolidate Portfolio & Risk into Unified "Portfolio & Wealth"

**Files:**
- Create/Refactor: `frontend/src/pages/Portfolio.tsx` (Unified Portfolio & Wealth Hub)
- Move/Integrate: `frontend/src/components/MFOverlapAnalyzer.tsx` (Mutual fund overlap matrix)
- Move/Integrate: `frontend/src/components/GrowthTrajectoryChart.tsx` (Asset projection)
- Deprecate: `frontend/src/components/RebalancePlanner.tsx` (Delete redundant copy, use `FamilyRebalancingSection.tsx`)
- Modify: `frontend/src/pages/Portfolio.css`

**Interfaces:**
- Consumes: `fetchHoldings`, `fetchMFHoldings`, `fetchPortfolioAnalyzer`, `fetchPortfolioSummary`, `fetchRiskProfile`, `fetchSips`
- Produces: Integrated sub-tabs within Portfolio:
  1. `Holdings & SIPs`: Equity assets, Mutual Fund folios, Active SIP management.
  2. `Allocation & Trajectory`: Asset class breakdown (Equity, MF, Cash, Debt, Gold) + Growth Trajectory projection cone.
  3. `Risk & Overlap`: Institutional risk gauge, 8 sub-scores, Pareto concentration curve, and Mutual Fund overlap matrix.
  4. `Rebalancing`: Unified family target allocation and drift rebalancing.

- [ ] **Step 1: Delete redundant RebalancePlanner.tsx component**
  Remove `frontend/src/components/RebalancePlanner.tsx` and ensure `FamilyRebalancingSection.tsx` handles all target allocation and drift needs.
- [ ] **Step 2: Integrate Risk & Overlap tabs into Portfolio.tsx**
  Add tab switching state (`holdings` | `allocation` | `risk` | `rebalance`) with URL query sync (`?tab=...`).
- [ ] **Step 3: Embed MFOverlapAnalyzer and GrowthTrajectoryChart into Portfolio tabs**
  Place `MFOverlapAnalyzer` directly accessible next to Mutual Funds, and `GrowthTrajectoryChart` next to Asset Allocation.
- [ ] **Step 4: Remove redundant positions and open orders from Portfolio**
  Keep Portfolio dedicated to long-term wealth assets. Provide a single-line link to open active intraday positions in Terminal.
- [ ] **Step 5: Verify build and test suite**
  Run `npm --prefix frontend run build` and `backend/venv/bin/python3 backend/tests/run_all.py`.
- [ ] **Step 6: Git commit portfolio consolidation**
  Commit message: `refactor(portfolio): consolidate holdings, mutual funds, risk overlap, and wealth allocation into single hub`.

---

### Task 3: Enhance Execution Terminal with Native Derivatives Hedging

**Files:**
- Modify: `frontend/src/pages/Trading.tsx`
- Integrate: `frontend/src/components/DerivativesHedgingConsole.tsx`
- Modify: `frontend/src/pages/TradingTerminal.css`

**Interfaces:**
- Consumes: `fetchPositions`, `fetchAllOrders`, `fetchInstrumentAnalytics`, `fetchAccounts`
- Produces: Unified active execution workspace:
  - Top: Watchlist, Live Multi-Charts, L2 Depth.
  - Middle: Interactive Order Routing Form + GTT Trailing Stops.
  - Bottom Workspace Tabs:
    - Tab 1: `Working Orders & GTTs` (Cancel/modify with one click).
    - Tab 2: `Open Positions` (MTM PnL, lot sizing, square-off CTA).
    - Tab 3: `Portfolio Beta Hedge` (`DerivativesHedgingConsole` for one-click Nifty/BankNifty short hedges).
    - Tab 4: `Tradebook Log` (Today's executed fills with execution timing).

- [ ] **Step 1: Embed DerivativesHedgingConsole as a first-class drawer/tab inside Trading.tsx**
  Users viewing intraday market volatility can evaluate portfolio beta and trigger hedge orders immediately without leaving the terminal.
- [ ] **Step 2: Streamline order and position actions**
  Consolidate all active trading lifecycle actions (order placement, GTT ratchet, position square-off, hedging) inside Terminal.
- [ ] **Step 3: Verify build and test suite**
  Run `npm --prefix frontend run build` and `backend/venv/bin/python3 backend/tests/run_all.py`.
- [ ] **Step 4: Git commit terminal consolidation**
  Commit message: `feat(trading): integrate portfolio beta hedging and unified position management into terminal`.

---

### Task 4: Create Unified "Quant Lab" Hub (Backtest + AI Signals + News)

**Files:**
- Create: `frontend/src/pages/QuantLab.tsx` (Consolidating `Backtest.tsx` and `AICommand.tsx`)
- Delete/Archive: `frontend/src/pages/AICommand.tsx` (Logic moved into `QuantLab.tsx`)
- Delete/Archive: `frontend/src/pages/Backtest.tsx` (Logic moved into `QuantLab.tsx`)
- Modify: `frontend/src/pages/QuantLab.css`

**Interfaces:**
- Consumes: `runBacktest`, `compareStrategies`, `startUniverseBacktest`, `fetchAISignals`, `scanAIMarket`, `approveAISignal`
- Produces: Integrated 3-tab quant research hub:
  1. `Strategy Backtester`: Institutional simulation engine, statutory costs, Monte Carlo bootstrap, and Walk-Forward analysis.
  2. `Quant Signals`: Live algorithmic buy/sell signal scanner with one-click order approval.
  3. `Market News & Sentiment`: Real-time news feed with AI sentiment analysis.

- [ ] **Step 1: Create QuantLab.tsx combining Backtest and AI Signal capabilities**
  Unify quantitative strategy development with live signal generation.
- [ ] **Step 2: Wire up legacy redirects**
  Ensure `/backtest` and `/ai` redirect to `/lab?tab=backtest` and `/lab?tab=signals`.
- [ ] **Step 3: Remove duplicate WealthDashboard and RebalancePlanner from the signals view**
  Strip out the redundant wealth analyzer cards that belonged in Portfolio.
- [ ] **Step 4: Verify build and test suite**
  Run `npm --prefix frontend run build` and `backend/venv/bin/python3 backend/tests/run_all.py`.
- [ ] **Step 5: Git commit Quant Lab creation**
  Commit message: `feat(lab): unite strategy backtesting, quant signals, and market news into quant lab hub`.

---

### Task 5: Consolidate "Vaults & Governance" Hub (Accounts + Settings + Tax)

**Files:**
- Create: `frontend/src/pages/VaultsManagement.tsx` (Consolidating `Accounts.tsx`, `Settings.tsx`, and `Reports.tsx`)
- Modify: `frontend/src/pages/VaultsManagement.css`
- Delete/Archive: `frontend/src/pages/Accounts.tsx`, `frontend/src/pages/Settings.tsx`, `frontend/src/pages/Reports.tsx`

**Interfaces:**
- Consumes: `fetchAccounts`, `fetchMargins`, `reconnect`, `saveAccount`, `fetchPnlReport`, `fetchTradebook`, `fetchLedger`, `fetchTaxLossHarvesting`, `fetchDividendIncome`
- Produces: Unified governance workstation:
  1. `Connected Vaults`: Zerodha Kite, Upstox API credentials, TOTP 2FA, session health, margin cards, family allocation weights.
  2. `Execution Guardrails`: Intraday circuit breaker, Max Daily Drawdown threshold, Auto Square-off MIS liquidation time, Market feed engine selector.
  3. `Tax & Ledger`: Realized/Unrealized fiscal PnL, Tax-loss harvesting STCG/LTCG budgets, Dividend income with Section 194 TDS, Backoffice ledger.
  4. `Preferences & System`: Theme switcher, Investor profile wizard, API diagnostics.

- [ ] **Step 1: Create VaultsManagement.tsx unifying broker connectivity, risk guardrails, and tax reporting**
  Organize into 4 cohesive sub-tabs with URL query sync (`?tab=vaults`, `?tab=guardrails`, `?tab=tax`, `?tab=system`).
- [ ] **Step 2: Eliminate duplicate margin and tradebook views**
  Show margin once under Connected Vaults; show tradebook tax contract notes under Tax & Ledger.
- [ ] **Step 3: Wire up legacy redirects**
  Ensure `/accounts` -> `/vaults?tab=vaults`, `/settings` -> `/vaults?tab=guardrails`, and `/reports` -> `/vaults?tab=tax`.
- [ ] **Step 4: Verify build and test suite**
  Run `npm --prefix frontend run build` and `backend/venv/bin/python3 backend/tests/run_all.py`.
- [ ] **Step 5: Git commit Vaults & Governance hub**
  Commit message: `feat(vaults): consolidate broker vaults, execution guardrails, and tax ledger into governance hub`.

---

### Task 6: Final Polish, Mobile Verification, and Documentation Sync

**Files:**
- Modify: `README.md`
- Modify: `wiki/Architecture.md`
- Recompile: `MultiTrader-debug.apk`

- [ ] **Step 1: Test complete mobile viewport responsiveness across all 5 hubs**
  Verify full-width card rendering on 375px-430px mobile viewports with zero horizontal overflow or wasted gutters.
- [ ] **Step 2: Recompile Android debug APK**
  Run `npm --prefix frontend run cap:build` and `./gradlew assembleDebug`, copying output to `MultiTrader-debug.apk`.
- [ ] **Step 3: Update documentation and architecture references**
  Update `README.md` and wiki documentation to reflect the consolidated 5-hub structure.
- [ ] **Step 4: Final verification and commit**
  Verify clean git status and zero emojis.

