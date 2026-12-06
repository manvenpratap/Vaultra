# Product: Vaultra (MultiTrader)

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

- **Primary User**: Individual / family wealth trader managing multiple **Zerodha Kite** and **Upstox** accounts locally, combining active execution, family portfolio oversight, quantitative research, and Indian statutory tax compliance in one place.

## Product Purpose

Vaultra is an institutional-grade, local-first multi-broker algorithmic trading workstation, **Awesome-Quant** research lab, and **36-module** Indian statutory tax suite. It unifies live positions, orders, holdings, margins, GTTs, mutual funds, quantitative screeners/backtests, and ITR-ready tax exports across connected family accounts on web, iOS, and Android.

## Positioning

- **Local-First Multi-Vault Execution**: Aggregates Zerodha Kite and Upstox family accounts locally with Fernet AES + RFC-6238 TOTP broker vaults and a Hamilton largest-remainder pro-rata order router, without sending credentials to third-party SaaS clouds.
- **Integrated Quant + Statutory Tax Stack**: Combines institutional quantitative tooling (`Ledoit-Wolf HRP`, `GJR-GARCH`, `CPCV/PBO`, `VPIN` / Kyle's $\lambda$ / `CVD`) directly with **36 Indian Statutory Tax Modules** across 5 pillars (ITR-2/3 JSON E-Filer, AIS/26AS invariants, Schedule 112A, and formula-live 4-sheet `.xlsx` workbooks).

## Operating Context

- **Surfaces & Workflows**:
  1. **Home Cockpit (`/`)**: Live aggregate P&L ticker, daily gain/loss attribution, consolidated margins, broker allocation, and modular dashboard cards.
  2. **Trade Terminal (`/trading/*`)**: Customizable Kite-style workspace, Hamilton pro-rata order router, TradingView charts, L2 market depth with `VPIN` / Kyle's $\lambda$ / `CVD` toxic-flow guard, and GTT OCO + trailing stop-loss triggers.
  3. **Portfolio & Mutual Fund Hub (`/portfolio/*`, `/mf/*`)**: Live equity & F&O holdings, T-Bills/G-Secs auctions, Mutual Fund schemes/profiles/SIP sweep/SWP, 7-tab Fund X-Ray (`MFOverlapAnalyzer`), Equity Rebalance Optimizer (`HRP` / `NCO` / `Min-CVaR`), and 6-tab Wealth Projection.
  4. **Research & Awesome-Quant Lab (`/lab/*`)**: 7-Agent Quantitative Consensus Desk & 5-Desk NSE scanner, Global Timezone lead-lag, Strategy Second Brain, Alpha Screeners (80-pt Multibagger + Watchlist Scan, VCP, Stockbee, Kalman & 3-leg Johansen Pairs, Exhaustion), Options SABR/SVI Vol Smile & 2nd-order Greeks Strategy Builder, SMC Order Blocks & Sweeps, 12 Algos Portfolio, 27-Model Strategy Backtester (`Market-Lab` 515 NSE 5Y bars, 8-Test Robustness Battery), and Dual Cockpit.
  5. **Accounts, Risk & Statutory Tax Hub (`/vaults/*`)**: Broker vaults, Upstox SEBI static IP diagnostics, 8-Factor `/vaults/risk` Attribution Matrix & Drawdown Circuit Breaker, and 36 Statutory Tax Modules across 5 Pillars.
- **Target Environments**: Desktop web (`localhost:5173` / `1440×900`), mobile web (`390×844`), and Capacitor 8.5 native iOS/Android shells (`frontend/ios`, `frontend/android`) backed by a local FastAPI server (`127.0.0.1:8001`).

## Capabilities and Constraints

- **No Synthetic Data Ever**: All market prices, OHLCV candles, mutual fund TERs, constituent/sector weights, NAVs, returns, Greeks, and orderbooks must originate from verified live broker APIs, exchange/registrar feeds, AMC factsheets, or explicit user-uploaded statements; missing feeds must surface explicit unavailable/error states.
- **Execution Separation**: Strict `REAL` vs `PAPER` execution mode isolation across trading views, order forms, and blotters, with pre-flight statutory charge and margin verification before order dispatch.
- **Multi-Broker Tax Imports**: Imports statements across Zerodha, Upstox, Groww, Angel One, and ICICI Direct.

## Brand Commitments

- **Product Name**: Vaultra (MultiTrader) — institutional, local-first family wealth & trading engine.

## Evidence on Hand

- Live FastAPI backend (`backend/`) with 26 quantitative/execution/tax pytest suites (`backend/tests/`) and Playwright guide verification (`tests/test_01_workstation_guides.py`).
- Live React + TypeScript + Vite frontend (`frontend/src/`) with Capacitor 8.5 iOS/Android native build targets (`./pipeline.sh package`).

## Product Principles

1. **Zero Synthetic Truth**: Never fabricate fallback financial numbers when live broker or market feeds are unavailable.
2. **Pre-Flight Safety**: High-stakes order routing and statutory tax exports always surface clear previews, charges, and `REAL`/`PAPER` boundaries before execution.
3. **Local-First Control**: Family credentials, TOTP secrets, and tax ledgers stay encrypted on the user's machine.
4. **Adaptive Craft Across Devices**: Desktop cockpit density and mobile touch ergonomics both deserve native-grade responsiveness and clarity.

## Accessibility & Inclusion

- **Standard**: WCAG 2.2 AA (`>= 4.5:1` normal text contrast, `>= 3:1` large text, `>= 44×44px` touch targets on mobile/coarse pointers, full keyboard navigation with visible focus rings, proper heading/landmark hierarchy, and `prefers-reduced-motion` support that preserves opacity/state feedback).
