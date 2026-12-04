# MultiTrader — Project Context & System Architecture

> **Zero-Cost Multi-Broker Family Trading Workstation**  
> Unified multi-broker algorithmic execution console managing 4 Zerodha + 1 Upstox family account simultaneously with zero recurring API or platform fees.

---

## 🏛️ System Architecture

Interactive Archify HTML: [`docs/diagrams/architecture.html`](./docs/diagrams/architecture.html)  
Specification: [`docs/diagrams/architecture.json`](./docs/diagrams/architecture.json)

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

Interactive Archify HTML: [`docs/diagrams/workflow.html`](./docs/diagrams/workflow.html)  
Specification: [`docs/diagrams/workflow.json`](./docs/diagrams/workflow.json)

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

Interactive Archify HTML: [`docs/diagrams/sequence.html`](./docs/diagrams/sequence.html)  
Specification: [`docs/diagrams/sequence.json`](./docs/diagrams/sequence.json)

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

Interactive Archify HTML: [`docs/diagrams/dataflow.html`](./docs/diagrams/dataflow.html)  
Specification: [`docs/diagrams/dataflow.json`](./docs/diagrams/dataflow.json)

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

Interactive Archify HTML: [`docs/diagrams/lifecycle.html`](./docs/diagrams/lifecycle.html)  
Specification: [`docs/diagrams/lifecycle.json`](./docs/diagrams/lifecycle.json)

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

## Recent Implemented Features
- **Derivatives Strategy Builder (`/lab/strategy-builder`, 2026-11-29)**: Added `GET /api/derivatives/strategy-chain`, `POST /api/derivatives/strategy-analyze`, Black-Scholes Greeks/POP/1SD-2SD payoff analytics (`backend/orchestrator/quant_analytics.py`), 16 ready-made outlook templates, interactive SVG payoff & T+N simulator, P&L shock matrix, live option chain leg picker, basket margin estimation, and multi-leg NRML order routing (`DerivativesStrategyBuilder.tsx`).
- **Roboquant-Inspired Backtest Engine (`/lab/backtest`, 2026-12-01)**: Extended `BacktestEngine` and `Backtest.tsx` with Trailing Stop %, Break-Even Trigger %, Intrabar Fill Model (`conservative_stop_first` / `optimistic_target_first`), Van Tharp SQN, MAE/MFE/Giveback scatter, Top-5 Drawdown Episodes, Quick Period Presets (`1M–MAX`), `.set.json` parameter export/import, Interactive Bar-by-Bar Strategy Replay Studio (`BacktestReplayPanel.tsx`), IS/OOS Parameter Optimizer overfit verdicts + 1-click Send-to-Algo, and local CSV Trade-List Analyzer (`ExternalCsvAnalyzerModal.tsx`).
- **Roboquant Algo Execution Safety, Turn Rotation & AI Prompt Draft (`/lab/algos`, 2026-12-01)**: Upgraded `AlgoScheduler`, `algo_portfolio.py`, and `AlgoMarketplace.tsx` with pre-deploy risk guardrails (Daily Loss Limit ₹, Max Open Positions, Max Order Lots, Order Rate Limit, duplicate guard, warmup bar readiness), multi-account `ROUND_ROBIN` & `STAGGERED_FAMILY` turn rotation, edit-while-running `POST /api/algos/update-risk-guards`, `POST /api/algos/kill-switch-flatten`, filterable Execution Journal, and plain-English AI Strategy Draft Assistant (`POST /api/algos/draft-from-prompt`, `AlgoAiDraftStrip.tsx`).
- **Markov Regime HMM & Regime-Switching Monte Carlo (`/vaults/risk`, `/vaults/stress`, 2026-12-01)**: Added `backend/orchestrator/markov_regime.py` (3-state Gaussian HMM via Baum-Welch EM on live `^NSEI` + `^INDIAVIX` daily series), `GET /api/market-intel/markov-regime`, `GET/POST /api/portfolio/risk/markov-trajectory` (500-path Markov-switching MCMC trajectory & tail CVaR simulation), and `MarkovRegimePanel.tsx` D3 transition heatmap & fan chart.
- **Research Sidebar 3-Layer Reorganization & Zero-Scroll Views (2026-12-01)**: Reorganized Research (`/lab`) navigation in `navRoutes.ts`, `Sidebar.tsx`, `App.tsx`, and `QuantLabIndex.tsx` into 5 balanced 2nd-layer groups with auto-accordion 3rd-layer menus (`Market Intelligence`, `Alpha Screeners`, `Options & Hedging`, unified `12 Algos Portfolio`, and `Backtest & Tools`); separated `/lab/algos/allocation`, `/lab/algos/strategies`, `/lab/algos/correlation`, and deep Backtest sub-routes (`/lab/backtest/validation`, `/lab/backtest/optimize`, `/lab/backtest/trades`) with collapsible panels to eliminate multi-screen vertical scrolling.
- **Curated Home Entry-Point Window & Research Market Mood (`/lab/mood`, 2026-12-01)**: Relocated `MarketMoodWidget` and `SectorPulseWidget` into Research -> Market Intelligence (`/lab/mood`, `MarketMoodHub.tsx`); removed duplicate tactical/sentiment/macro walls from `Dashboard.tsx` and enhanced `DashboardSpectrumBento` & `DashboardAdvancedWidgets` with colorful direct launchpad windows into `/trading/terminal`, `/lab/mood`, `/lab/algos`, `/lab/backtest`, `/vaults/risk`, `/lab/signals`, and `/vaults/accounting`.
- **4th-Layer Backtest Sidebar Navigation, Wrapped Tabs & Distinct Web/Mobile Table Views (2026-12-01)**: Extended `navRoutes.ts`, `Sidebar.tsx`, and `Sidebar.css` to support 4th-level nested leaves (`Research -> Backtest & Tools -> Backtest & Replay`) exposing all 8 Backtest routes (`/lab/backtest`, `/replay`, `/monte-carlo`, `/walk-forward`, `/optimize`, `/compare`, `/trades`, `/monthly`), wrapped `.backtest-workspace-tabs` cleanly without horizontal scrollbar clipping, fixed `.table-wrapper` `!important` overrides so `compact` / `default` / `comfortable` represent data distinctly across Desktop & Mobile (`PortfolioTable`, `Portfolio` MF/SIP, and `Reports` `.compact-mode`), and rebuilt synced Capacitor iOS & Android mobile apps.
- **Data-Driven Home Summary Overview Redirects & Logo 404 Elimination (2026-12-01)**: Removed standalone button-only hero redirects and `.spec-launchpad-grid` button tiles from `Dashboard.tsx` and `DashboardSpectrumBento.tsx`; upgraded Home widgets into interactive summary overviews (`Capital Spectrum`, `Portfolio Movers`, `Mood & FII/DII Flow`, `Holdings Heatmap`, `Alpha Tier Sunburst`, `Alpha Momentum`, `Vault Capital Orbit`, `Vault Margin Matrix`, `12 Algos Engine`, `Markov Regime & Risk`, `Yield, SIP & Tax Hub`) whose summary views link directly into their detailed app routes (`/lab/mood`, `/lab/algos`, `/lab/blotter`, `/vaults/risk`, `/vaults/accounting`, `/vaults/vaults`, `/portfolio/rebalance`, `/portfolio/holdings`), and updated `/api/market/logo` + `InstrumentLogo.tsx` to return a `1x1` fallback PNG (`200 OK`) for unmapped/low-res symbols to eliminate 404 console errors.
- **Zero-Overlap Precision Dials Across Home, Risk Center & Market Mood (2026-12-01)**: Redesigned `RiskGauge.tsx` (`Portfolio Risk Index`) and upgraded `SpeedometerGauge` (`RiskCenter.tsx`) and `MarketMoodWidget.tsx` so score readouts render centered inside unobstructed semicircular SVG wells (`tabular-nums`), needles/vernier track markers ride strictly along the outer band (`r=71..104`), status pills and scale endpoints render cleanly below the SVG in normal flow (zero bounding-box overlaps across Dark and Daylight themes), removed hardcoded synthetic fallback sub-scores while wiring `accountId={selectedAccountId}` from `Dashboard.tsx`, fixed SVG `userSpaceOnUse` gradient mapping, and added theme-aware track contrast.
- **Unified 11-Card Live Widget Deck & Zero-Waste Compact Grid (2026-12-02)**: Folded `Capital Spectrum`, `Portfolio Movers`, and `Mood & FII/DII Flow` into `DashboardAdvancedWidgets.tsx` (`vaultra_home_widget_deck_v3`, 11 customizable/reorderable live widgets), fixed `.dash-widget-studio-bar` horizontal flex layout, overrode global `index.css` `button` `min-height: 36px/44px` inside `.dash-widget-studio`/`.dash-widget-card` that inflated compact mover/momentum/toggle rows, added dense mix/tier/slot/pooled-cash micro-metrics and bars across `Capital Spectrum`, `Alpha Tier Sunburst`, `Alpha Momentum` (8 bars), `Vault Margin Matrix` (2-col grid), `12 Algos Engine`, and `Yield, SIP & Tax Hub`, and balanced `PnLChart`/`RiskGauge` spacing to eliminate empty card voids across Desktop & Mobile.
- **Zero-Overlap Mutual Fund Stock Network Topology (`/mf/overlap`, 2026-12-02)**: Upgraded `SchemeStockForceNetwork` in `MFOverlapAnalyzer.tsx` and `MFOverlapAnalyzer.css` with a wider `960×520` viewport, connected-component proportional slicing + spiral seeding so disconnected scheme islands never collapse against SVG walls, a deterministic label-aware AABB separation pass (`0` text/circle/edge-wall overlaps across Dark & Daylight themes), stroke-painted text halos, click-to-pin focus spotlighting, and `overflow: hidden` stage containment.
- **Factor & Style Box Matrix Upgrade (`/mf/factors`, 2026-12-02)**: Replaced sparse fixed-width `MFStyleBoxMatrix` bubble SVG (which overlapped `%` labels over small circle strokes) in `Portfolio.tsx` and `Portfolio.css` with a full-width proportional 3×3 heatmap grid (`orb` separated cleanly beside `tabular-nums` `%`, corpus `₹`, fund count badge, and allocation fill bar), row/column marginals, and an interactive quadrant inspector showing Market-Cap/Style bars and contributing schemes.
- **Structured AI Diagnostic Observations Desk (`/mf/factors`, 2026-12-02)**: Grouped unstructured 12-paragraph `AI Portfolio Diagnostic Observations` grid in `MFOverlapAnalyzer.tsx` and `MFOverlapAnalyzer.css` into 4 categorized audit sections (`SIP & Scheme Overlap Alerts`, `Cross-Asset Direct Equity vs Mutual Fund Conflicts`, `Sector Concentration & Style Factor Tilts`, `Recommended Folio Optimization Actions`) with category/severity filter pills, extracted KPI chips (overlap %, SIP cashflows, look-through exposure, sector benchmark bars, FCI), and collapsible full-rationale disclosures.
- **Deep Nested Sidebar Sub-Menus Across Wealth Projection, Fund X-Ray & Tax Reports (2026-12-02)**: Expanded `NAV_SECTIONS` in `navRoutes.ts`, `App.tsx`, `Portfolio.tsx`, `FamilyWealthAnalyzer.tsx`, and `CommandPalette.tsx` to expose deeper nested sidebar sub-menus for `Portfolio -> Wealth Projection` (6 direct section routes `/portfolio/analyzer/*`), `Portfolio -> Fund X-Ray` (4th-level leaves `/mf/stocks`, `/mf/mcap`, `/mf/stress`, `/mf/observations`), and `Accounts & Tax -> Tax & Reports` (9 direct statement/tax routes `/vaults/accounting/*`), syncing L4 leaves cleanly in `Cmd+K` search and synced mobile builds.
- **Overlap-Free Auction Yield Curve & Telemetry Ribbon (`/portfolio/auctions`, 2026-12-02)**: Upgraded `AuctionYieldScanner.tsx` and `AuctionYieldScanner.css` with a wider `920×250` SVG curve (`-32°` rotated X-axis labels eliminating adjacent ticker overlap), replaced the floating tooltip that overlapped card titles and curve points with a dedicated non-overlapping live focus telemetry ribbon + legend, split positive/negative yield gradient coloring at the zero line, fixed negative yield sign formatting, and aligned mobile table column pseudo-labels.
- **WCAG AA Colour Contrast Hardening Across Daylight & Dusk Themes (2026-12-02)**: Replaced hardcoded bright Neon Dusk hex inline styles and raw text colors (`#10b981`, `#f59e0b`, `#06b6d4`, `#f43f5e`, `#3b82f6`, `#8b5cf6`, `#ef4444`, `#000` hover text) across `Dashboard.css`, `DashboardSpectrumBento`, `DashboardAdvancedWidgets`, `RiskGauge`, `RiskCenter`, `Portfolio` Style Box Matrix, `MFOverlapAnalyzer`, `AuctionYieldScanner`, `TablePagination`, `ScopeIndicatorBanner`, `Reports.css`, and `FamilyRebalancingSection.css` with theme-aware semantic tokens and CSS `color-mix()` derived ink/button variables (`--w-ink`, `--w-btn-bg`, `--sb-ink`, `--obs-ink`), achieving 0 WCAG AA contrast violations and 0 console/page errors across all 10 audited routes in both Daylight and Dusk themes.
- **Quant Suite Parity, 6-Test Robustness, 6-Agent Consensus, Global Timezone Scanner, Strategy Second Brain & Pre-Trade Discipline Gate (2026-12-02)**: Added `sda2`, `double_momentum`, and `kama_trend` strategies, OpenStatz-parity metrics (`adjusted_sortino`, `gain_to_pain_ratio`, `information_ratio`, `risk_of_ruin_pct`, win/loss streaks, plain-language verdict), 6-Test Institutional Robustness Battery (`backend/orchestrator/backtest_robustness.py`, `POST /api/backtest/robustness`, `/lab/backtest/robustness`), and standalone offline HTML tearsheet export (`POST /api/backtest/tearsheet-html`, `Tearsheet .HTML`). Upgraded `AIEngine` (`ai_engine.py`, `AICommand.tsx`) with `DMI +DI/-DI`, `ADX`, `ROC 12/20`, `HV 20`, empirical 20D prior, 2026 statutory fee drag, Half-Kelly sizing, 6-Agent Consensus Desk (`Scout`, `Technical Analyst`, `Risk Manager`, `Execution Officer`, `Journaler`, `Portfolio Manager`), and 6-stage `Spotter → Closer` pipeline. Added `GlobalTimezoneScanner` (`backend/orchestrator/macro_timezone.py`, `GET /api/market-intel/global-timezone`, `/lab/timezone`), `Strategy Second Brain` + Closed-Loop Post-Mortem & Algo Survival ROI Audit (`backend/orchestrator/strategy_brain.py`, `/api/market-intel/strategy-brain`, `/api/market-intel/strategy-postmortem`, `/lab/brain`), `AlgoScheduler` `survival_guard` telemetry badge (`AlgoMarketplace.tsx`), and `OrderForm` Discipline Gate (`exposureCoach`, 1-click ATR Risk Fit, and RBI/Fed/Expiry event collision advisory).
- **7-Agent L2 Orderflow Consensus, 5-Desk Liquidity Scanner, Trap Safety Shield, Terminal AI Brief & Paper Blotter Recovery (2026-12-02)**: Fixed the 12-Algo Paper Trading Blotter wipe root cause (preserved closed paper contracts across `arm_deployment()` / `cancel_deployment()` in `algo_scheduler.py`, isolated `state_db.STATE_DB_PATH` in `test_algo_scheduler.py`, `test_algo_guardrails.py`, `test_order_split_hamilton.py`, and `test_index_order_rejection.py`, recovered 10 historical `PAPER-IA-*` contracts into `vaultra_state.db`, and updated `AlgoMarketplace.tsx` tab counter to show logged trades). Upgraded `AIEngine` to a 7-Agent Desk (`L2 Orderflow` OFI agent + live `NewsAggregator` catalysts + Risk Manager lockout awareness + automatic Journaler archival to Strategy Second Brain + `POST /api/ai/scan-desks` 5-Desk Liquidity Matrix + `Stage Ticket` Half-Kelly QuickTrade trigger); created `backend/orchestrator/trap_shield.py` (`GET /api/market-intel/safety-check/{symbol}`, wired into `OrderForm.tsx` Safety Shield pill); added Sandbox-to-Live Promotion Readiness Gate (`algo_scheduler.py`, `AlgoMarketplace.tsx`); wired `Tune in Backtester` closed-loop links & `Linked Second Brain Notes` across `StrategySecondBrainPanel.tsx` and `Backtest.tsx`; surfaced `ofi_top5`/`ofi_bias` and responsive grid sizing in `MarketDepthMatrix`; and added `TerminalAiBriefPanel.tsx` (`AI Brief` dockable workspace panel in `KiteTerminalWorkspace.tsx` & `Trading.tsx`).
- **Dedicated Scheme Holdings & Profiles Route & Sidebar Navigation (`/mf/profiles`, 2026-12-02)**: Extracted `Scheme Holdings & Profiles` out of `My Funds` (`/mf/schemes`) into its own standalone route (`/mf/profiles`, `mfSection="profiles"` in `Portfolio.tsx` and `App.tsx`) with its dedicated sidebar navigation item under `Portfolio -> Mutual Funds & SIPs` (`navRoutes.ts`, auto-indexed in `Cmd+K` search and breadcrumb wayfinding), separated `/mf/schemes` to display strictly the broker-wise Mutual Funds folio ledger while `/mf/profiles` displays the factsheet constituents, SIP vs legacy tags, and corpus profiles, aligned `.scheme-profile-title-row` card headers beside their `InstrumentLogo`, and hardened `InstrumentLogo` Daylight (`light` / `swiss`) `color-mix()` contrast to pass WCAG AA across all themes.
- **1-to-1 Fund X-Ray Sub-Menu & Exclusive Standalone Screens (2026-12-02)**: Flattened redundant 4th-level wrapper groups under `Portfolio -> Fund X-Ray` in `navRoutes.ts` into 7 distinct leaf routes (`Overlap Matrix` `/mf/overlap`, `Cross-Asset Stocks` `/mf/stocks`, `Sector Mix` `/mf/allocation`, `Market-Cap Drift` `/mf/mcap`, `Factor Radar & Box` `/mf/factors`, `Crisis Stress Simulator` `/mf/stress`, `Diagnostic Audit` `/mf/observations`); locked `Portfolio.tsx` `visibleTabs` to a single exclusive tab per route (plus `/mf/swp` decoupled from `observations`) with unique titles/subtitles and `MFStyleBoxMatrix` scoped strictly to `/mf/factors`; wired cross-route `navigateToStocks()` navigation in `MFOverlapAnalyzer.tsx` for Sector/MCap stock drill-down CTAs; and hardened Daylight `.text-amber` (`#92400e`) in `index.css` for `>= 4.5:1` WCAG AA contrast on tinted Crisis Simulator cards.
- **Comprehensive Interactive Guides Across Every Page & Section (2026-12-02)**: Upgraded `SectionHelpModal.tsx` & `SectionHelpModal.css` to render structured architecture/decision-flow SVG diagrams, exact quantitative formulas with variable keys, worked Rupee (`₹`) / NSE numerical calculations, step-by-step worked scenarios, and operational checklists across Light, Swiss, and Dusk themes; authored 55+ domain-specific guides across `frontend/src/content/guides/{coreAndPortfolioGuides,tradingAndVaultGuides,quantLabGuides}.ts` + `sectionHelpData.ts` (`resolveRouteGuideKey`); added `GuideContext.tsx` (`GuideProvider`, `useGuide`, `useRegisterSectionGuide`) and a route/tab-synced Header **Guide** trigger (`Header.tsx`, `Header.css`) alongside inline `<SectionHelpButton guideKey="..." />` controls across every missing Portfolio, Mutual Fund, Execution Terminal, Vaults/Tax/Risk/Settings, and Quant Lab page & sub-section.
- **Sidebar Nested Sub-Menu & Accordion Fold Fix (2026-12-02)**: Fixed `toggleSubSection` (`expandedSubSections`) and `toggleThirdSection` (`expandedThirdSections`) in `Sidebar.tsx` so clicking the minimize chevron on active 2nd-level and 3rd-level sidebar groups stores an explicit `false` state rather than resetting to `{}` (which previously reverted to `true` via `?? isChildRouteActive` / `?? isLeafDescendantActive` and prevented folding back); also cleared flyout hover/focus backdrops when toggling the main sidebar collapse rail and added `tests/test_02_sidebar_fold_collapse.py`.
- **6-Tier Mobile-First Test Suite Across All 83 Screens (`tests/test_03_mobile_first_audit.py`, 2026-12-02)**: Added `tests/test_03_mobile_first_audit.py` checking static mobile-native HTML/CSS contracts plus every concrete route dynamically extracted from `App.tsx` (83 screens on `390×844` touch iOS + `360×800` narrow, `844×390` landscape, Daylight theme, drawers/modals, and simulated offline mode) in preference order `mobile-design > mobile-native > vercel-react-native-skills > ui-skills > ui-ux-pro-max > high-end-visual-design`; resolved every surfaced defect including `>=16px` coarse-touch input sizing (`index.css`, `Settings.css`), button SVG `flex-shrink: 0` (`index.css`, `FamilyWealthAnalyzer.css`), accessible labels (`GTTManager`, `MFOverlapAnalyzer`, `TrailingStopPanel`, `Portfolio`, `Settings`), mobile Buy/Sell & Daylight badge WCAG contrast (`TradingTerminal.css`, `MarketNewsFeed.css`, `AlgoMarketplace.css`), Cockpit/StrategyBuilder touch targets (`Dashboard.css`, `RiskGauge.css`, `DerivativesStrategyBuilder.css`), `/lab/vcp` DOM windowing (`AlphaScreeners.tsx`), and offline-ready inline SVG broker icons (`BrokerLogo.tsx`).
- **End-to-End Playwright Visual Verification Across All 83 Screens & Interactive Controls (`tests/test_04_visual_playwright_verification.py`, 2026-12-02)**: Built `tests/test_04_visual_playwright_verification.py` to render, screenshot, and visually audit every concrete route in `App.tsx` (`83` screens on Desktop `1440×900` & Mobile `390×844`) plus every interactive tab group, filter pill, modal, Command Palette, QuickTrade drawer, and mobile bottom sheet (`PIL` pixel variance verification, Suspense `.loading-state-card` wait settling, active-modal plane isolation in `VISUAL_CONTENT_CHECK_JS`, ancestor overflow-clipped painted geometry, SVG/image paint checks, and sibling collision checks), generating browseable local HTML galleries (`tests/screenshots/visual_audit/*/index.html`); fixed surfaced layout/contrast bugs across `Trading.tsx`/`TradingTerminal.css` (mobile sticky bar & docked narrow Kite Watchlist containment), `TradingViewChart.tsx`/`TradingViewChart.css` (mobile `1W..ALL` timeframe wrapping), `Header.css` (mobile `<= 540px` breadcrumb title fit), `OrderForm.css` (dark `.tx-toggle-btn.buy.active` `#34d399` > 7:1 WCAG AA contrast), `MFOverlapAnalyzer.css`, `TablePagination.css`, `SectorRotationRRG.css`, `SessionMonitorBanner.css`, and `Backtest.tsx`/`Backtest.css`.
- **Daily Gain & Loss Summary Widget & Live 1D Attribution Backend (`tests/test_05_daily_pnl_summary.py`, 2026-12-02)**: Added `close_price`/`day_change`/`day_change_pct` capture in `Holding` (`base.py`, `zerodha.py`, `upstox.py`), batched 5-day exchange close fallback in `backend/api/market.py` (`_sync_fetch_yf_quotes`), `PortfolioManager.get_daily_pnl_summary` + `GET /api/portfolio/daily-summary` (`portfolio_manager.py`, `api/portfolio.py`, aggregating verified prior-close equity MTM, intraday/F&O positions P&L, gross gains vs losses, top winners/drags, per-vault breakdown, and `symbol_daily` enrichment with explicit T-1 AMFI MF scope clarity and zero synthetic numbers), `fetchPortfolioDailySummary` (`api.ts`, `types/index.ts`), and the 12th Homepage live deck card (`DAILY GAIN & LOSS` in `DashboardAdvancedWidgets.tsx`/`.css`, `vaultra_home_widget_deck_v4`, D3 scaled diverging bars + Anime.js motion + `Movers | By Vault` switcher + WCAG AA Dusk/Daylight tokens + responsive mobile stack), verified with `tests/test_05_daily_pnl_summary.py`.
- **12-Algo Paper Blotter Realized P&L & App-Standard Table UX (`/lab/blotter`, 2026-12-02)**: Upgraded `AlgoScheduler.get_paper_positions()` & `square_off_paper_positions()` (`algo_scheduler.py`) to track, compute, and persist explicit `realized_pnl`, `unrealized_pnl`, `realized_pct`, `unrealized_pct`, `open_invested`, `closed_invested`, and `exit_price`; redesigned `renderPaperBlotter` (`AlgoMarketplace.tsx`, `AlgoMarketplace.css`) with a 5-card KPI strip featuring **Realized Gain / Loss** & **Unrealized MTM**, app-standard `.paper-table-toolbar` (search input with clear & count pill, `All | Open | Closed` status filter pills, `Compact | Default | Comfortable` density switcher synced to `vaultra_table_density`, CSV export), sticky frosted column headers, sortable `Realized P&L` & `Unrealized MTM` columns, `AccountAvatar` badges, `tfoot` filtered totals row, `NoSearchResults` reset view, expandable `<= 768px` mobile blotter cards, and WCAG AA Dusk/Daylight tokens, verified via `backend/tests/test_algo_scheduler.py` and `tests/test_04_visual_playwright_verification.py`.
- **D3 Chart & Diagram Upgrades for Home Risk, Vault, Algo & Wealth Tax Widgets (`DashboardAdvancedWidgets.tsx`, `Dashboard.tsx`, 2026-12-02)**: Converted `VAULT MARGIN MATRIX` (D3 scaled stacked Exposure / Free vs Used horizontal bar chart + semi-circular Pooled Utilization arc gauge), `12 ALGOS ENGINE` (D3 12-sector `IA-1`..`IA-12` radial slot dial + 3-trade promotion gate ring + Blotter notional attribution bars), `MARKOV REGIME & RISK` (D3 3-state directed Markov transition network graph + D3 stacked `recent_timeline` probability area chart & India VIX overlay), and `YIELD, SIP & TAX HUB` (D3 dual-ring Capital Mix & Yield donut, asset-class yield & top-sector concentration bars, and `SIP & Tax` toggle showing per-vault Net P&L vs Monthly SIP SVG bars + live `fetchTaxLossHarvesting` loss-offset split) from static KPI cards into interactive D3 visualizations driven by live API state, verified in Dusk/Daylight Desktop & Mobile via `tests/test_05_daily_pnl_summary.py`.
- **Systemic Daylight Contrast & Modal Ink Remediation (`tests/test_04_visual_playwright_verification.py`, 2026-12-02)**: Audited all `var(--color-accent-ink)` usages across `frontend/src/` and replaced every non-solid-button occurrence (`modal` titles, stat values, headings, close icons, tabs, inputs, KPIs, and hover states) with `var(--text-primary)` plus Daylight (`[data-theme="light"]`) modal/input surfaces across `AlgoMarketplace.css` (Strategy Inspector & Pre-Flight modals), `PairBasketModal.css`, `DerivativesHedgingConsole.css`, `SMCScanner.css`, `MarketNewsFeed.css`, `Sidebar.css`, `PortfolioScopeBar.css`, `Header.css`, `NotificationDrawer.css`, `AccountModal.css`, `Portfolio.css`, `IndicatorSelectorModal.css`, `MarketDepthMatrix.css`, `OrderForm.css`, `TradingViewChart.css`, `SORAuditLogDrawer.css`, `SmartOrderRouterStrip.css`, and all 22 Tax Compliance views (`components/tax/*.css`), verified with `test_04_daylight_modal_and_tax_contrast_audit`.
- **12-Algo Paper Blotter Close-Time MTM Capture, 15:15 IST Auto Square-Off, Clear Settled Ledger & Win/Flat Accounting (`algo_scheduler.py`, `algo_portfolio.py`, `AlgoMarketplace.tsx`, 2026-12-03)**: Fixed the lifecycle bug across `kill_switch_flatten()`, `square_off_paper_positions()`, `cancel_deployment()`, and `_monitor_loop()` (`_process_schedule_tick()`) via shared `_close_open_paper_positions()` so active paper MTM is refreshed *before* locking `CLOSED` status (`exit_price` and `realized_pnl` are no longer frozen at `entry_price` / `₹0.00`), wired the `15:15 IST` monitor window to actually square off open positions once per trading day (`last_square_off_date`) instead of logging duplicate telemetry without closing legs, excluded flat `₹0.00` contracts from inflating `win_count`, added `DELETE /api/algos/paper-positions/closed` (`clear_closed_paper_positions()`) with an inline historical flat-exit notice + **Clear Settled** control and explicit `exit_reason` (`No Exit Tick · Kill-Switch / 15:15 Auto`) labels, and styled flat `₹0.00` (`0.00%`) P&L KPIs/cells neutrally in `AlgoMarketplace.tsx`/`.css` (`test_algo_scheduler.py` & `test_04_visual_playwright_verification.py`).
- **Real-Money LIVE Execution Readiness for 12-Algo Portfolio (`algo_scheduler.py`, `algo_portfolio.py`, `symbols.py`, `zerodha.py`, `upstox.py`, `AlgoMarketplace.tsx`, 2026-12-03)**: Fixed `zerodha.py` `place_order()` resolved `tradingsymbol` bug + `BFO` `exit_positions` + added Kite `/oms/margins/orders` live `NFO`/`BFO` option LTP resolution; fixed `upstox.py` `resolve_instrument_token()` for `NSE_FO`/`BSE_FO` derivatives and blocked mock fallback when `live_only=True`; repaired `symbols.py` `get_lot_size()` SQL query and added `sync_live_fno_instruments()` (syncing live NSE `NFO` `lot_size=65` & BSE `BFO` `SENSEX` `lot_size=20`), `resolve_live_option_contract()`, and `round_to_tick()`; forwarded strategy `type` & `direction` through `/deploy` & `/trigger-now`; implemented ATM/spread strike selection (`IA-2/4/6` Bear Call Spreads hedge-wing-first with `200`-pt NIFTY / `500`-pt SENSEX wings), `MPP ±2%` `LIMIT` entries, fill-confirmed auto `30%` `SL` limit orders, `15:15 IST` & Kill-Switch short-first broker square-off (`cancel_order` SL first), live intraday daily loss circuit-breaker monitoring, fail-closed `validate_live_readiness()` + `GET /api/algos/live-preflight`, manual `Test Trigger Now` lockout in `LIVE` mode, and Pre-Flight UI checks/guardrail controls.
- **Smart Money Zones (`/lab/smc`) Scatter Collision Solver, Signed Axis Scaling & Table Fit (`SMCScanner.tsx`, `SMCScanner.css`, `tokens.css`, 2026-12-03)**: Reworked the Cartesian Dispersion Map (`920×540`) to plot true signed `Spot vs Zone Offset (%)` with non-linear power scaling (`±0.5%` Prime Retest Corridor shaded) so Bullish Demand (`Top-Right`) and Bearish Supply (`Bottom-Left`) utilize the full diagonal plane instead of crowding near zero, replaced stacked pill coordinates with a hard-constraint candidate-ring collision solver (`0` pill/bubble/badge overlaps across `Focus (12)` and `All`) + dashed leader lines, added explicit X/Y axis titles and legend strip, fixed Daylight (`light`) invisible origin axes & dark-on-dark pill/tooltip contrast, eliminated `[data-theme="zen"]` inset borders on search inputs and range sliders, and tightened `.smc-table` column spacing so all 10 columns including `ACTIONS` fit desktop viewports with zero horizontal clipping.
- **Strategy Backtest Engine Minimalist Redesign & Clutter Removal (`Backtest.tsx`, `Backtest.css`, `TickerAutocomplete.css`, 2026-12-03)**: Consolidated 3 redundant KPI strips/banners (`16` duplicate metric boxes + `SIMULATION SNAPSHOT` + mid-card ribbon) into a single calm 5-card executive summary grid (`Net Profit`, `Benchmark & Alpha`, `Max Drawdown`, `Risk Efficiency`, `Execution Edge`), relocated secondary power actions (`Compare All`, `.SET Import/Export`, `Analyze CSV`, `Tearsheet .HTML`, `Deploy to Live Algo Engine`, `Summary Matrix`) into an accessible `Tools ▾` dropdown menu, compressed the 380px multi-row parameter cockpit into a single primary 6-column row + expandable `Stops & Params` drawer (eliminating the static disabled statutory-tax textbox and oversized Noise Sieve banner while bringing the Equity Curve chart above the fold), fixed `Monthly Heatmap` wrapping onto line 2 so all 9 workspace tabs fit a single unbroken strip, docked the curve hover readout above `<svg>` instead of occluding peak curves, fixed `.tac-input-wrapper input.tac-input` `[data-theme="zen"]` inner border leaks globally, and moved extended ratios & `Quant Verdict` into a quiet post-chart diagnostics footer.
- **Option Apex Buildup & Futures Carry Screener Live Feed Recovery (`backend/api/derivatives.py`, `OptionsMatrix.tsx`, `backend/tests/test_options_suite.py`, 2026-12-03)**: Fixed client discovery in `get_option_apex()` and `get_futures_carry_screener()` via shared `_get_authenticated_zerodha_client()` (inspecting `app.state.orchestrator.clients` list as well as legacy `trading_manager` instead of non-existent `trading_manager.clients.values()`), added normalized NFO/BFO contract lookups in `_get_nfo_instruments()`/`_get_nfo_option_tokens()`, and upgraded `get_futures_carry_screener()` to resolve actual near-month & next-month `FUT` expiries/lot sizes, compute real rollover % (`next_oi / total_oi`), fall back cleanly to concurrent live spot + 15m historical futures closes when Kite Web `enctoken` `/oms/quote` returns `400 Bad Request`, and display `—` instead of bare `%` when rollover is unavailable.
- **Python Full Compile & Linter Remediation (`backend/`, `scripts/`, `tests/`, 2026-12-03)**: Verified bytecode compilation across all 157 project Python files (`compileall`) and eliminated all Ruff `E4`, `E7`, `E9`, `F`, `B023`, `PLC0206`, `PLW0602`, `TRY203`, and `RUF100` lint errors — including fixing missing typing imports (`Tuple` in `backend/api/market.py`, `Any` in `tests/test_05_daily_pnl_summary.py`), removing duplicate `SECTOR_MAPPING` & summary dictionary keys (`F601` in `portfolio_manager.py`) and redundant `sanitize_json_values` / `state_db` / mock redefinitions (`F811`), tightening bare `except:` blocks (`E722`), fixing loop-variable closures in Playwright tests (`B023`), cleaning `E402` module imports, removing unused imports/variables (`F401`, `F841`) and whitespace (`W291`, `W293`).
- **Sidebar Reordering & Systemic Zen Nested Input Box Elimination (`Sidebar.tsx`, `Sidebar.css`, `PortfolioScopeBar.css`, `tokens.css`, `2026-12-03`)**: Moved `<nav className="sidebar-nav">` directly below the brand header above `.sidebar-scope-wrap` (Vault Selector) and `.sidebar-quick-action-wrap` (`AI Wealth Command · CMD+K`), switched `.account-dropdown-menu` & `.collapsed-flyout` to open upward (`bottom: calc(100% + 6px)`) above the docked footer utility area, lowered global `[data-theme="zen"]` input/select/textarea specificity in `tokens.css` from `(0, 4, 1)`/`(0, 5, 1)` to `(0, 1, 0)` using `:where(...)`, and migrated wrapper-input focus highlights onto `:focus-within` / `outline: none` across Watchlist, Command Palette, Order Book, Order Form stepper, Chart symbol search, Settings stepper, Strategy Second Brain, Alpha Screeners, Derivatives Hedging, Smart SIP Sweep, and Tax Sieve views.
- **Market-Lab 515-Stock Backfill & 4-Pillar Integration (`market_lab_bridge.py`, `market_lab_strategies.py`, `historical.py`, `smc_engine.py`, `sector_rotation.py`, `news_aggregator.py`, `Backtest.tsx`, `SMCScanner.tsx`, `InstrumentDetailsModal.tsx`, `SectorRotationRRG.tsx`, `MarketNewsFeed.tsx`, `2026-12-04`)**: Installed and backfilled `heysanjeevv/market-lab` (`515` daily NSE stocks & indices across 5Y history, `622,167` simulated swing trades in `swing_summary.json`, `501` Nifty-500 NSE classifications); added `NSE Dossier & SWOT` tab & `/api/market-intel/research-dossier/{symbol}` (8Q NSE integrated filings, D/E, Delivery %, PE vs Sector PE, 11-driver macro score, SWOT, Wikipedia extract); added dynamic Nifty-500 `get_sector()`, 20 NSE Thematic Baskets & 5-minute intraday sector replay (`/api/market-intel/sector-rotation/replay`), and `RESULTS` / `POLICY` / `NEWS` event tagging across RSS & Google News India; added 11 zero-lookahead vectorized Market-Lab strategies (`pocket_pivot`, `vcp_break`, `rs_leader`, `pullback_20ema`, `rsi2_dip`, `three_down_uptrend`, `nr7_break`, `inside_day_break`, `orb15`, `cpr_break`, `vwap_reclaim`), all 7 selectable Market-Lab Exit Rules (`trail3`, `ema20`, `rr2_20`, `rr3_40`, `time5`, `time10`, `mr5`), `HistoricalDataService` 5Y `.pkl` fallback for resilient backtesting, live VCP Swing Radar, pre-session ER10/VIX Regime, and Monthly Adaptive Walk-Forward Rotation (`/api/backtest/market-lab-swing`, `/api/backtest/adaptive-rotation`); and upgraded `SMCEngine` & `SMCScanner` with FVG `lifecycle` (`UNTOUCHED`/`TOUCHED`/`FILLED`), IST `PDH/PDL/ORH/ORL` Liquidity Sweeps (`setup_type="SWEEP"`), intraday VWAP, and `last_structure_event`.
