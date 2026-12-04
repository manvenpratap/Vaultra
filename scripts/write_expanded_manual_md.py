#!/usr/bin/env python3
"""
scripts/write_expanded_manual_md.py
Writes the exhaustive, institutional-grade Vaultra Product Capability Manual & System Specification (v3.0)
to docs/vaultra_product_capability_manual.md.
"""
import os

OUTPUT_MD = os.path.join(os.path.dirname(__file__), '..', 'docs', 'vaultra_product_capability_manual.md')

MD_CONTENT = r"""# Vaultra — Product Capability Manual

**Institutional Multi-Broker Algorithmic Trading, Awesome-Quant Research Lab & Consolidated Family Wealth Workstation**

---

> [!NOTE]
> **Document Status**: Production Specification v3.0 Institutional Edition
> **Classification**: Technical & Operational Reference Manual
> **Applies to**: Vaultra Institutional Engine v3.0.0 (Python 3.14 / FastAPI 0.115 / React 18.2 + Vite 5.4 / Capacitor 8.5)
> **Last Updated**: December 2026 · Confidential & Proprietary

---

## Table of Contents

| # | Section | Description |
| :--- | :--- | :--- |
| **1** | **Executive Overview & Product Philosophy** | System vision, target persona matrix, 4 core value pillars, 5-Hub Information Architecture (104 routes), and 90 In-App Domain Guides. |
| **2** | **High-Level System Architecture & Archify Blueprints** | Asynchronous modular monolith (19 API routers, 74 orchestrators, 7 market data engines), full Python 3.14 Awesome-Quant stack, and the 5 Core Archify Blueprints. |
| **3** | **Quant Lab Cockpit, SABR/SVI Options & Statistical Pairs** | Dual workspace layout FSM, SMC Dispersion Map, Radial Option Clock, Black-76 SABR + Gatheral SVI Smile, 2nd-Order Greeks, and Kalman/Johansen Pairs. |
| **4** | **12-Algo Portfolio, 27 Backtest Models & 8-Test Robustness Battery** | 09:20–15:15 IST scheduler, `quant_gate`, Ledoit-Wolf HRP & GJR-GARCH Kelly, Market-Lab 515-stock 5Y backfill, CPCV/PBO, Romano-Wolf, Meta-Labeling & Causal Audit. |
| **5** | **Trading Terminal, L2 Microstructure & Order Execution** | Kite-style customizable terminal, VPIN / Kyle's λ / CVD toxic-flow guard, Spot Index router, bid/ask Spread EV, and 2026 Statutory Cost Matrix. |
| **6** | **Multi-Broker Order Routing & Proportional Allocation** | Hamilton largest-remainder lot split, 10-state UX pre-flight modal, auto-draft recovery, and GTT OCO trailing stop ratchet. |
| **7** | **Security, Encryption & Credential Vault Architecture** | Zero-cloud AES-256-CBC (Fernet) local storage (`~/.omnitrader_key`), RFC-6238 TOTP auto-login, and Upstox `UDAPI1221` static IP recovery. |
| **8** | **Intelligence, Risk Center & 8-Factor Attribution Matrix** | HHI concentration spectrum, 8-factor continuous risk radar, multi-horizon Monte Carlo cone, MF overlap, Nifty put hedge sizing, and drawdown circuit breaker FSM. |
| **9** | **Family Portfolio, Fund X-Ray & Quantitative Rebalancer** | Multi-vault holdings consolidation, HRP / NCO / Min-CVaR weight optimizer, 7-tab Mutual Fund X-Ray, Smart SIP sweep, and tax-loss harvesting. |
| **10** | **Multi-Vault Management, SEBI Diagnostics & Mobile Native Builds** | Multi-account family vaults, Capacitor 8.5 Android APK & iOS Simulator packages, 44px mobile touch ergonomics, PWA & QR Code Connect. |
| **11** | **Reports & 36-Module Statutory Tax Compliance Hub** | 36 Tax Engines across 5 Statutory Pillars, Schedule 112A grandfathering, Official ITR-2/3 JSON E-Filer, AIS/26AS Invariants, and 4-Sheet Formula `.xlsx` Export. |
| **12** | **AI Intelligence Committee, Market-Lab Research & Strategy Second Brain** | 7-Agent Consensus Committee, 5-Desk parallel scanner, Global Timezone Lead-Lag, Trap Shield Governance, and Closed-Loop Strategy Second Brain. |
| **13** | **Deployment Runbooks, Finite State Machines & API Directory** | Formal FSM transition tables, core REST/WebSocket API endpoints, error troubleshooting runbooks, production launch CLI, and glossary. |

---

## Part 1: Executive Overview & Product Philosophy

### 1.1 System Vision & Problem Statement

Modern wealth accumulation across active traders, systematic investors, and family offices in Indian equity and derivatives markets (NSE/BSE) is fragmented across disconnected brokerages (Zerodha, Upstox, Groww, Angel One, ICICI Direct), exposing families to manual execution friction, cloud credential risk, naive backtests that fail live, and statutory tax-filing leakage.

Vaultra eliminates these four failure modes in a single locally hosted workstation:

1. **Fragmented Family Visibility**: Consolidates equities, futures/options, mutual fund folios, bank/liquid cash balances, and T-Bills/G-Secs across multiple family broker vaults under ISIN/symbol deduplication and scope filtering (`Consolidated` vs. `Individual Vault`).
2. **Cloud Credential Vulnerability**: Keeps API credentials, passwords, and RFC-6238 TOTP secrets offline on the host machine inside `~/.omnitrader_key` and `~/.omnitrader_accounts.json` using Fernet AES-256-CBC encryption—zero secrets ever leave the LAN.
3. **Flawed Retail Quant Models**: Replaces curve-fitted retail indicators and hardcoded fallback assumptions with verified institutional quantitative mathematics (`vollib` Black-76, Hagan 2002 `pysabr` & Gatheral SVI smiles, Ledoit-Wolf HRP/NCO/Min-CVaR covariance optimization, `arch` GJR-GARCH(1,1,1)-t volatility targeting, state-space Kalman + Johansen cointegration, López de Prado CPCV/PBO, Romano-Wolf stepdown multiple-testing control, and order-flow VPIN/Kyle's $\lambda$).
4. **Disconnected Statutory Compliance**: Reconciles realized FIFO capital gains, Section 112A grandfathering, F&O tax audits, TDS/TCS sieves, foreign Schedule FA assets, and AIS/26AS mismatches across 36 specialized Indian income-tax modules and exports directly to official ITR-2/3 JSON and formula-live 4-sheet `.xlsx` CA packs.

> [!IMPORTANT]
> **Zero Synthetic Data Invariant**: Vaultra strictly prohibits hardcoded or fabricated prices, OHLCV bars, option IVs, MF TERs, or fallback metrics in production views and computations. Live market data originates exclusively from authenticated broker feeds (Zerodha Kite / Upstox API), local 5-year `market-lab` backfills (`515` daily equity symbols), verified NSE/AMFI public feeds, or explicit user uploads. When a live feed is unavailable, Vaultra surfaces an explicit unavailable/error banner.

---

### 1.2 Target Persona Matrix

| Persona | Primary Needs & Pain Points | Key Vaultra Capabilities Utilized |
| :--- | :--- | :--- |
| **Multi-Account Family Investor** | Unified view across Zerodha/Upstox demat & MF folios with zero credential upload. | Multi-Vault Consolidation, Family Allocation & Drift, Quantitative Rebalancer (HRP/NCO/CVaR). |
| **Long-Term Compounding Allocator** | Capital preservation, hidden MF overlap detection, crisis stress testing, and STCG/LTCG tax shelter. | 7-Tab Fund X-Ray, Risk Center 8-Factor Attribution, Smart SIP Sweep, Tax-Loss Harvesting. |
| **Systematic Quantitative Trader** | Overfitting rejection, realistic execution costs, automated intraday scheduling, and Strategy post-mortems. | 27-Model Backtest Lab, 8-Test Robustness Battery (CPCV/PBO & Romano-Wolf), Meta-Labeling, Second Brain. |
| **Derivatives & Microstructure Trader** | Volatility surface mispricing, 2nd-order Greeks, dealer gamma walls, and toxic flow avoidance. | SABR/SVI Vol Smile, Strategy Builder with Vanna/Volga/Charm + Fill Realism, L2 Depth VPIN & Kyle's $\lambda$. |
| **CA / Family Tax Administrator** | Unified Sec 112A ₹1.25L exemption across multiple brokers, F&O turnover audit, AIS reconciliation. | 36 Statutory Tax Modules across 5 Pillars, ITR-2/3 JSON E-Filer, 4-Sheet Formula `.xlsx` Workbook. |

---

### 1.3 Information Architecture: 5 Primary Hubs & 90 In-App Guides

Vaultra organizes **104 registered frontend routes** under **5 Primary Navigation Hubs** with responsive collapsible sidebar navigation, global `CMD+K` AI Wealth Command palette, and context-synchronized **In-App Guide Drawers (`90` domain guides)** accessible from every header `? Guide` trigger:

| Hub | Route Prefix | Sub-Sections & Workflows |
| :--- | :--- | :--- |
| **1. Home** | `/` | Consolidated family net worth, live MTM ticker, cash/collateral liquidity, and quick action deck. |
| **2. Trade** | `/trading/*` | Customizable Kite Terminal, Order Router, Live Charts, Order History, L2 Market Depth (`VPIN`/CVD), GTT & Trailing Stop-Loss. |
| **3. Portfolio** | `/portfolio/*`, `/mf/*` | Equity Holdings, Open Positions, Mutual Funds (My Funds, Scheme Profiles, SIPs, Sweep, SWP), 7-Tab Fund X-Ray, HRP Rebalance, 6-Tab Wealth Projection, Bonds & T-Bills. |
| **4. Research** | `/lab/*` | Market Intelligence (7-Agent Signals, Mood, RRG, Global Timezones, News, Events, Second Brain), Alpha Screeners (80-pt Multibagger, VCP, Stockbee, Kalman/Johansen Pairs, Reversals), Options & Hedging (Strategy Builder, SABR/SVI Chain, SMC, Beta Hedge, Arbitrage), 12 Algos Portfolio, 9-Tab Backtest & Replay Studio, Brokerage Calculator, Dual Cockpit. |
| **5. Accounts & Tax** | `/vaults/*` | Broker Accounts, Risk & Stress Test (8-Factor Attribution Matrix, Sector Limits, Crisis Stress), 36-Module Statutory Tax & Reports Hub (Tax-Loss Harvesting, Schedule 112A + `.xlsx`, AIS & 26AS Invariants, Realized P&L, Tradebook, Ledger, Today, Funds, Dividends), Limits, Settings & System Diagnostics. |

---

## Part 2: High-Level System Architecture & Archify Blueprints

### 2.1 Asynchronous Modular Monolith & Scale

Vaultra runs as a self-contained local-first workstation built for deterministic concurrency, sub-second React UI updates, and local mobile LAN pairing:

* **API Gateway (`backend/api/` — 19 Routers, 490+ Endpoints)**: FastAPI 0.115 ASGI gateway on `127.0.0.1:8001` with GZip compression, LAN CORS support (`localhost`, `127.0.0.1`, `192.168.x.x`, `10.x.x.x`), and unified `/ws` WebSocket tick broadcasting.
* **Quantitative & Compliance Orchestration (`backend/orchestrator/` — 74 Modules)**: Specialized engines for multi-broker routing, Hamilton lot apportionment, institutional risk scoring, derivatives analytics, `market-lab` backfills, walk-forward/CPCV backtesting, and 36 statutory tax modules.
* **Market Data Layer (`backend/market_data/` — 7 Modules)**: Unified WebSocket proxy, `XBOM` exchange calendar session fractions (`market_hours.py`), incremental indicator engine (`feature_engine.py`), historical data service, NSE/AMFI clients, and SQLite instrument/lot resolver (`backend/data/instruments.db`).
* **Local Persistence (`backend/data/vaultra_state.db` + JSON Stores)**: SQLite state persistence for paper blotters, Strategy Second Brain notes, tax audit snapshots, and historical portfolio trajectories.
* **Cross-Platform Client (`frontend/`)**: React 18.2 + TypeScript 5.2 + Vite 5.4 HUD (dev port `5174`, proxy to `:8001`) packaged natively via Capacitor 8.5 into Android APK and iOS Simulator targets under `dist/mobile/`.

---

### 2.2 The 5 Core Archify Engineering Blueprints

All five architectural views in `docs/diagrams/` are maintained via **Archify v3.0** (`validate`, `deliver`, `check`, and `browser-check` verified):

1. **System Architecture (`architecture.html`)**: Maps the React/Capacitor client hubs over `:8001` REST/WebSocket into the 19 FastAPI routers, 74 orchestrators (Awesome-Quant analytics, Market-Lab 515-stock store, Risk Attribution, 36 Tax Sieves), SQLite/Fernet local vaults, and Zerodha/Upstox broker adapters.
2. **Workstation Operational Workflow (`workflow.html`)**: Details the market-hours lifecycle (`PRE_MARKET` diagnostics -> `09:20 IST` algo entry with `quant_gate` + microstructure VPIN check -> continuous MTM & trailing ratchet -> `15:15 IST` intraday square-off -> EOD tax ledger & Second Brain post-mortem).
3. **Multi-Broker Basket Sequence (`sequence.html`)**: Traces pre-flight margin/spot-index guards -> Hamilton largest-remainder discrete share split -> risk circuit breaker & toxic-flow verification -> concurrent `asyncio.gather` dispatch -> 401 auto-reauth replay & atomic execution blotter.
4. **Real-Time Market Dataflow (`dataflow.html`)**: Traces upstream Kite/Upstox ticks, 5Y `market-lab` daily bars (`515` symbols), `ta`/`talipp` $O(1)$ feature updates, L2 depth VPIN/Kyle's $\lambda$/CVD scoring, Black-76 SABR/SVI surface calibration, and multiplexed `/ws` UI delivery.
5. **Credential & Session Lifecycle (`lifecycle.html`)**: Models `~/.omnitrader_key` Fernet key derivation, RFC-6238 TOTP automated login, 403 `TokenException` interception & asyncio lock re-auth, Upstox `UDAPI1221` IP mismatch self-healing, and master polling FSM (`AUTO` / `FORCE_ON` / `PAUSED`).

---

### 2.3 Full Production & Awesome-Quant Tech Stack

| Layer | Libraries & Standards | Engineering Responsibility |
| :--- | :--- | :--- |
| **Frontend UI & Motion** | React 18.2, TypeScript 5.2, Vite 5.4, Lucide Icons, Anime.js 3.2, GSAP 3.15 | 5-Hub cockpit, Daylight/Dusk tokens (`tokens.css`), 60fps transforms, mobile drawer & safe areas. |
| **Data Visualization** | D3.js 7.9, TradingView Lightweight Charts 5.2, Chart.js 4.4, `qrcode` | Cartesian SMC scatter, Option Clock, SABR/SVI Smile curves, 10Y Wealth Cones, candlestick charts, QR connect. |
| **Mobile Containers** | Capacitor 8.5 (`@capacitor/core`, `android`, `ios`) | Native Android Debug APK (`dist/mobile/multitrader-android-debug.apk`) & iOS Simulator archive (`multitrader-ios-simulator.zip`). |
| **ASGI Backend & Auth** | Python 3.14.5, FastAPI 0.115, Uvicorn 0.30, Pydantic 2.9, `cryptography.fernet`, `pyotp` | Async REST/WS routing, AES-256-CBC local credential vault, RFC-6238 automated TOTP login. |
| **Broker & Data Feeds** | `kiteconnect` + `jugaad-trader`, `upstox-python-sdk` 2.10, `exchange-calendars`, `bizdays` | Live execution, option chains, L2 depth, `XBOM` trading-fraction clock & T+1 settlement rules. |
| **Awesome-Quant Core** | `scipy`, `statsmodels`, `arch`, `scikit-learn`, `PyPortfolioOpt`, `quantstats` | Ledoit-Wolf shrinkage, HRP/NCO/Min-CVaR, GJR-GARCH(1,1,1)-t Kelly, Kalman/Johansen, Purged-CV Meta-Labeler. |
| **Derivatives Pricing** | `py_vollib` (`vollib` Black-76 & BSM), `pysabr` (Hagan 2002) | Exact live IV inversion, Vanna/Volga/Charm 2nd-order Greeks, SABR & Gatheral SVI smile fitting, GEX/Vanna walls. |
| **Indicators & Reporting** | `ta`, `talipp`, `polars`, `openpyxl`, `xlsxwriter`, `pypdf` | $O(1)$ incremental technical features, PIT corporate-action cliff checks, CAS parsing, formula-live `.xlsx` tax packs. |

---

## Part 3: Quant Lab Cockpit, SABR/SVI Options & Statistical Pairs

### 3.1 Dual Workspace Cockpit & SMC Dispersion Radar

The **Quant Lab Cockpit** pairs institutional Smart Money Concepts (SMC) zone scanning alongside live derivatives flow:

1. **Flexible Split FSM**: Supports `50:50` balanced view, `60:40 SMC Focus`, `40:60 Options Focus`, and 1-click full-width maximization while remembering the prior layout ratio on restore.
2. **Synchronized Multi-Asset Filtering**: Selecting `ALL F&O`, `NIFTY`, `BANKNIFTY`, or `FINNIFTY` updates both the Cartesian SMC map and Option Clock simultaneously.
3. **SMC Engine (`smc_engine.py`)**: Scans NSE F&O stocks across `5m`, `15m`, `1h`, and `1d` for institutional displacement (`> 1.5x ATR`) **Order Blocks (OB)**, 3-candle **Fair Value Gaps (FVG)**, and structural **BOS/CHoCH** flips.
4. **Cartesian Dispersion Map**: Maps Displacement Momentum ($-4\%$ to $+4\%$) vs. Zone Distance ($-3.5\%$ to $+3.5\%$) with logarithmic soft-compression (`2.5 + ln(1 + excess) * 0.55`), primary deduplication (top zone per symbol), and Smart Focus-10 collision-free badges.

---

### 3.2 Options Chain, Black-76 SABR/SVI Volatility Smile & Dealer GEX

Vaultra upgrades options analytics (`OptionsMatrix.tsx` & `quant_analytics.py`) from naive spot assumptions to institutional futures-forward pricing:

* **Black-76 Forward Pricing & Exact IV Inversion**: Computes synthetic futures forward $F_T = K + e^{rT}(C_{\text{mid}} - P_{\text{mid}})$ via put-call parity around ATM strikes and solves implied volatility $\sigma_{\text{mkt}}$ using `vollib` with `XBOM` exchange-calendar session time-to-expiry (`trading_years_to_expiry`). Live market chains never fall back to placeholder constants (`15.0%`) when IV fails to solve.
* **Dual Parametric Volatility Smile (Hagan 2002 SABR + Gatheral SVI)**: Calibrates lognormal SABR ($\alpha, \rho, \nu$ with $\beta = 1.0$) via `pysabr` and Gatheral SVI total-variance parameterization ($a, b, \rho, m, \sigma$) via `scipy.optimize.least_squares`. Displays a D3 overlay curve comparing live Market IV against fitted SABR and SVI curves to highlight cheap/rich wing skew mispricings.
* **Dealer GEX & Vanna Walls**: Aggregates Call vs. Put Gamma Exposure (Cr) and Net Vanna Exposure (`net_vanna_cr`), Expected Move straddle bounds (`expected_move_pts`), PCR extremes, and Max Pain strike.

---

### 3.3 Derivatives Strategy Builder: 2nd-Order Greeks & Fill Realism

`DerivativesStrategyBuilder.tsx` (`POST /api/derivatives/strategy-analyze`) models multi-leg Indian option spreads (Straddles, Iron Condors, Ratio Spreads, Calendar Spreads) under realistic execution assumptions:

* **Fill Mode Realism**: Toggle between `cross_spread` (buys lift best Ask, sells hit best Bid — realistic immediate fill), `patient_limit` (mid-point minus slippage haircut), and `mid` (theoretical mid-price). Surfaces bid/ask spread EV (`Spread EV / Slippage Cost`) alongside live `DalalStreetChargesEngine` statutory fees and forward price $F_T$.
* **2nd-Order Greeks & Taylor P&L Attribution**: Displays portfolio **Delta ($\Delta$)**, **Gamma ($\Gamma$)**, **Theta ($\Theta$)**, **Vega ($\nu$)**, **Vanna ($\partial \Delta / \partial \sigma$)**, **Volga ($\partial \nu / \partial \sigma$)**, and **Charm ($\partial \Delta / \partial t$)**, decomposed into an interactive scenario P&L attribution strip ($\Delta\text{PnL} + \frac{1}{2}\Gamma\Delta S^2 + \Theta\Delta t + \nu\Delta\sigma + \text{Vanna}\Delta S\Delta\sigma + \frac{1}{2}\text{Volga}\Delta\sigma^2$).

---

### 3.4 Statistical Arbitrage: Kalman Dynamic $\beta_t$ & 3-Leg Johansen Baskets

`AlphaScreeners.tsx` (`GET /api/market-intel/pairs`, `pair_trading.py`) replaces fixed OLS hedge ratios with adaptive cointegration analytics:

* **AIC-Selected ADF & Kalman Filter Dynamic $\beta_t$**: Runs `statsmodels.tsa.stattools.adfuller(..., autolag='AIC')` and a 2-state linear-Gaussian Kalman state-space smoother tracking time-varying hedge ratio $\beta_t$ and adaptive spread $z$-score (`kalman_zscore`), flagging regime breakdowns when $\beta$-drift (`beta_drift_pct`) exceeds tolerance.
* **3-Leg Johansen Trace Cointegration Baskets**: Runs `statsmodels.tsa.vector_ar.vecm.coint_johansen` over liquid sector triplets (Banking, IT, Metals, Energy) to detect mean-reverting eigenvector portfolios (`johansen_baskets`) scored at 95%/90% trace critical thresholds.

---

## Part 4: 12-Algo Portfolio, 27 Backtest Models & 8-Test Robustness Battery

### 4.1 12 Production Algos & Autonomous Scheduler Lifecycle

The **12 Algos Portfolio** (`AlgoMarketplace.tsx` & `algo_scheduler.py`) pairs classical equity strategies (`Connors RSI(2)`, `Weinstein Stage 2`, `TTM Squeeze`, `Supertrend ATR`, `Donchian Turtle`, `Antonacci Dual Momentum`, `Darvas Box`, `Chandelier Ratchet`, `RSI(14)`, `MACD Cross`, `Bollinger Bands`, `EMA 9/21`) with institutional portfolio sizing and guardrails:

* **Intraday Scheduler Phases (IST)**: `WEEKEND` -> `PRE_ENTRY` (`00:00–09:20`) -> `INTRADAY_ACTIVE` (`09:20–15:15`) -> `POST_MARKET` (`15:15–23:59`). Supports 1-click **Paper Blotter** simulation or **Live Multi-Broker Dispatch** with Hamilton apportionment.
* **Portfolio Allocation (`GET /api/algos/hrp-allocation`)**: Computes Ledoit-Wolf shrinkage covariance + **Hierarchical Risk Parity (HRP)** weights across active algos, exposing portfolio **Diversification Ratio** (`diversification_ratio`), **GJR-GARCH(1,1,1)-t** volatility-targeted **Fractional Kelly** budget (`recommended_pct`, `vol_scalar`), and Markov market-regime state (`markov_regime.py`).
* **Hard `quant_gate` Execution Filter**: Before committing capital, `AlgoScheduler` enforces a live quantitative gate blocking execution if Markov Regime is in crisis lock, portfolio daily drawdown breaker is tripped, or symbol VPIN signals extreme toxic informed order flow.

---

### 4.2 Market-Lab 515-Stock 5Y Backfill & 27 Backtest Presets

Vaultra directly integrates `heysanjeevv/market-lab` (`/Volumes/Study/Projects/market-lab/data/bars/1d/`, covering **515 NSE symbols** with **501 Nifty-500 industry/sector classifications**) via `market_lab_bridge.py`:

* **PIT Corporate Action Integrity Audit (`polars`)**: Scans historical bars (`df.pct_change()` jumps $> +40\%$ or $< -38\%$ without split adjustment) to flag unadjusted split/bonus cliffs before running backtests.
* **27 Unified Preset Strategies (`GET /api/backtest/preset-strategies`)**: Combines **16 Core/Technical Models** (`sma_cross`, `ema_cross`, `rsi`, `macd`, `bollinger`, `supertrend`, `donchian`, `dual_momentum`, `connors_rsi2`, `keltner_squeeze`, `weinstein_stage`, `darvas_box`, `chandelier_trend`, `sda2`, `double_momentum`, `kama_trend`) + **11 Market-Lab Swing/Intraday Models** (`pocket_pivot`, `vcp_break`, `rs_leader`, `pullback_20ema`, `rsi2_dip`, `three_down_uptrend`, `nr7_break`, `inside_day_break`, `orb15`, `cpr_break`, `vwap_reclaim`).
* **Adaptive Strategy Rotation & 9-Tab Backtest Lab (`Backtest.tsx`)**: Includes Equity & Benchmark vs. NIFTY 50, Candle-by-Candle Replay Studio (with CSV trade import), 1,000-Iteration Monte Carlo, 70/30 Walk-Forward Efficiency (WFE), IS/OOS 2D Sharpe Optimization Heatmap, Romano-Wolf Compare Leaderboard, Executed Trades (`MAE`/`MFE`), Monthly Returns Heatmap, and Probabilistic/Deflated Sharpe Ratios (**PSR / DSR / MinTRL / Tail Ratio / Ulcer Index**).

---

### 4.3 8-Test Institutional Robustness Battery, Meta-Labeling & Causal Audit

To prevent deploying data-mined or lookahead-biased strategies (`POST /api/backtest/robustness`), every strategy must survive the **8-Test Institutional Robustness Battery**:

| # | Robustness Test | Quantitative Threshold | What It Rejects |
| :--- | :--- | :--- | :--- |
| **1** | **Monte Carlo Bootstrap (1,000 runs)** | 5th-Percentile Return $> 0\%$ | Lucky trade-sequence clustering & hidden tail ruin risk. |
| **2** | **OHLC Price Noise Stress ($\pm 0.15\%$)** | $\ge 70\%$ of 20 perturbed runs profitable | Fragile price-threshold overfitting to exact historical closes. |
| **3** | **Parameter Neighbor Plateau** | $\ge 80\%$ adjacent parameters profitable | Needle-in-a-haystack parameter peaks. |
| **4** | **Execution Delay Resilience (+1/+2 bar)** | $+1$ bar delay $> 0\%$ & $\ge 55\%$ grid pass | Overnight gap fantasy fills that collapse under real execution lag. |
| **5** | **Cross-Symbol Peer Generalization** | $\ge 60\%$ NSE liquid peers profitable | Single-stock memorization. |
| **6** | **Rolling Multi-Period Stability** | $\ge 70\%$ rolling windows profitable | One-regime wonders that fail outside bull trends. |
| **7** | **CPCV & Probability of Backtest Overfitting** | $\binom{6}{3}=20$ purged folds; $\text{PBO} < 50\%$ & $\text{OOS Sharpe} > 0$ | Bailey & López de Prado Combinatorially Purged Cross-Validation overfitting. |
| **8** | **Romano-Wolf Stepdown & Rulelint Causal Audit** | $\text{RW } p \le 0.15$ & 0 prefix-truncation diffs | False discovery across multiple tested variants & hidden future-bar lookahead. |

> [!TIP]
> **Meta-Labeling Bet Sizer (`POST /api/backtest/meta-label`)**: In addition to the 8-test scorecard, Vaultra runs a **Purged-CV Triple-Barrier Meta-Labeler** (`meta_labeling.py`: `+2R` take-profit / `-1R` stop-loss / `15-bar` vertical barrier) on strictly causal bar-$t$ features (`volume_ratio`, `er10`, `vwap_dist_pct`, `atr_pct`, `rsi14`, `roc20_pct`, `range_compression`) to compute $P(\text{Hit 2R before 1R SL})$ and scale live capital between $0.25\times$ and $1.50\times$ Fractional Kelly.

---

## Part 5: Trading Terminal, L2 Microstructure & Order Execution

### 5.1 Unified Terminal & L2 Microstructure Order-Flow Telemetry

`Trading.tsx` & `MarketDepthMatrix.tsx` combine multi-pane Kite-style customizable layouts, TradingView Lightweight Charts (with SMA/EMA/VWAP/Bollinger overlays), and institutional order-book microstructure telemetry (`smart_order_router.py` & `quant_analytics.py`):

* **VPIN (Volume-Synchronized Probability of Informed Trading)**: Measures aggressive volume imbalance per bucket; triggers **`TOXIC` Flow Warning** above threshold so SOR avoids market orders during institutional informed sweeps.
* **Kyle's $\lambda$ (Price Impact per Lot in bps)** & **Cumulative Volume Delta (CVD)**: Estimates marginal slippage impact of order slicing vs. patience limits (`Order Flow Imbalance / Microprice`).

---

### 5.2 Spot Index Detection & Derivative / ETF Router

Spot indices (`NIFTY 50`, `NIFTY BANK`, `FINNIFTY`, `SENSEX`) cannot be bought/sold directly in NSE/BSE cash segments. Entering a spot index symbol displays an immediate inline warning and 1-click substitution chips routing straight to liquid equivalents (`NIFTYBEES`, `BANKBEES`, or current-expiry NFO/BFO Futures & Options).

---

### 5.3 Dalal Street 2026 Statutory Cost & 5-Broker Breakeven Engine

Vaultra's `statutory_costs.py` (`POST /api/market-intel/calculator/charges`) implements exact statutory tax schedules across 5 Indian discount brokers (**Zerodha, Groww, Angel One, Upstox, Dhan**):

* Equity Delivery (`0.1%` STT buy & sell + DP charge), Equity Intraday (`0.025%` sell STT), Futures (`0.02%` sell STT), Options (`0.1%` sell premium STT), NSE/BSE Exchange Transaction Charges, Stamp Duty, SEBI Turnover Fee (`₹10/Cr`), and `18%` GST on Brokerage + Exchange + SEBI fees.
* Computes roundtrip break-even points, effective tax drag percentage, and automatically highlights the lowest-cost broker for the selected ticket size.

---

## Part 6: Multi-Broker Order Routing & Proportional Allocation

### 6.1 Hamilton Largest-Remainder Lot Allocation

Splitting an aggregate family order quantity $Q$ across vaults with custom capital weights $w_i$ ($\sum w_i = 1$) must guarantee integer shares/lots with zero orphan or double-counted quantities:

1. Compute integer floor allocation for each vault $i$: $q_i = \lfloor Q \times w_i \rfloor$.
2. Compute remaining unassigned quantity: $R = Q - \sum q_i$.
3. Sort vaults descending by fractional remainder $r_i = (Q \times w_i) - q_i$, distributing $+1$ lot/share to the top $R$ vaults.
4. **Mathematical Guarantee**: $\sum \text{final\_lots}_i = Q$ identically for every prime or composite quantity.

---

### 6.2 10-State UX Order Pre-Flight & Draft Preservation

Every order flow enforces the 10 vital UX states (`Empty`, `Loading`, `Error`, `Offline`, `Slow Network`, `No Results`, `Permission Denied`, `Session Expired`, `Form Validation`, `Success`), immediately closing the pre-flight modal into `SUBMITTING` to block double-clicks and persisting rejected/401 payloads locally for instant 1-click retry after token refresh.

---

### 6.3 GTT OCO Orders & Trailing Stop Ratchet Engine

`gtt.py` manages synchronized Good-Till-Triggered (GTT) One-Cancels-Other rules and continuous peak-price trailing stop-loss ratcheting across multi-broker positions, enforcing `NSE`/`BSE` `₹0.05` exchange tick rounding (`round_to_tick`).

---

## Part 7: Security, Encryption & Credential Vault Architecture

### 7.1 Zero-Cloud Local Credential Vault

Sensitive broker keys never leave the user's host disk (`backend/auth/credential_vault.py` & `backend/config.py`):

* **Key Derivation & Storage**: Master Fernet symmetric key (AES-128-CBC + PKCS7 + HMAC-SHA256 authentication) stored in `~/.omnitrader_key` (fallback `.omnitrader_key`) with strict POSIX `0600` file permissions, or injected via `ENCRYPTION_KEY`.
* **Encrypted Multi-Account Registry**: Per-account secrets (`password`, `totp_secret`) are encrypted at rest inside `~/.omnitrader_accounts.json` and decrypted transiently in memory solely during local session handshakes.

---

### 7.2 Native RFC-6238 TOTP & Upstox Static IP Recovery

* **Headless TOTP Engine (`totp_generator.py`)**: Uses `pyotp` with saved Base32 secrets to authenticate configured Zerodha vaults automatically on startup and recover seamlessly on 06:00 AM daily reset (`TokenException` auto-reauth under asyncio lock).
* **Upstox SEBI Static IP Self-Healing**: Intercepts `UDAPI1221 (Invalid Source IP)`, probes public egress IPv4, updates local diagnostics, and surfaces a 1-click IP registration deep-link (`POST /api/accounts/upstox/register-ip`).

---

## Part 8: Intelligence, Risk Center & 8-Factor Attribution Matrix

### 8.1 Institutional Risk Center & 8-Factor Continuous Model

Upgraded with uniform interactive tiles, non-colliding D3 axes, responsive Daylight/Dusk tokens, and live real-data bindings (`RiskCenter.tsx` & `RiskCenter.css`), the `/vaults/risk` dashboard tracks **8 Continuous Risk Sub-Scores (0–100)**:

| Factor Dimension | Risk Weight | Target Healthy Band | Institutional Trigger |
| :--- | :--- | :--- | :--- |
| **1. Asset Concentration (HHI)** | `20%` | $\text{HHI} < 1500$ | $\text{HHI} > 2500$ flags severe concentration. |
| **2. Single-Stock Exposure** | `15%` | Largest scrip $< 15\%$ | $> 25\%$ triggers trim recommendation. |
| **3. Sector Concentration** | `15%` | Top sector $< 25\%$ | $> 40\%$ triggers sector cap alert. |
| **4. Max Drawdown / Return Stress** | `15%` | 3Y DD $> -15\%$ | $<-25\%$ triggers recovery warning. |
| **5. Cash / Liquid Margin Buffer** | `10%` | $5\% \text{ to } 15\%$ | $< 3\%$ warns of forced margin calls. |
| **6. Portfolio Beta ($\beta$ vs NIFTY 50)** | `10%` | $0.80 \text{ to } 1.15$ | $> 1.40$ surfaces Nifty Put hedge sizing (`Beta ... Lots Hedge`). |
| **7. Mutual Fund Overlap** | `8%` | Pairwise overlap $< 25\%$ | $> 50\%$ flags closet-indexing fee drag. |
| **8. Structural 200-SMA Trend Integrity** | `7%` | Price $> 200\text{-SMA}$ | $> 40\%$ holdings below 200-SMA elevates defensive risk. |

$$\text{HHI} = \sum_{i=1}^{N} (s_i)^2 \quad \text{|} \quad \text{CAGR} = \left(\frac{V_{\text{final}}}{V_{\text{initial}}}\right)^{\frac{1}{T}} - 1 \quad \text{|} \quad \text{MDD} = \max_{t \in (0,T)} \left(\frac{\text{Peak}_t - V_t}{\text{Peak}_t}\right)$$

---

### 8.2 Multi-Horizon Cones, Mutual Fund Overlap & Daily Drawdown Circuit Breaker

* **Attribution Bento Strip**: Four equal-height interactive drilldown tiles display **Multi-Horizon Trajectory (`10Y / 20Y` Monte Carlo Cone)**, **Mutual Fund Overlap (`N Overlaps · M Dual Active SIPs`)**, **Derivatives Hedging (`Beta · N Lots NIFTY Put`)**, and **Live Risk Alerts (`HIGH / MED / INFO`)**.
* **Drawdown Circuit Breaker FSM (`risk_manager.py`)**: Enforces `ARMED_SAFE` -> `DAILY_DRAWDOWN_WARNING` (75% daily limit) -> `CIRCUIT_BREAKER_TRIGGERED` (hard order block) -> `MANUAL_OVERRIDE_RESET`.

---

## Part 9: Family Portfolio, Fund X-Ray & Quantitative Rebalancer

### 9.1 Multi-Vault Consolidation & 6-Tab Wealth Projection

Vaultra merges equity, F&O, T-Bill/G-Sec auction yields (`/portfolio/auctions`), and MF folios under a unified scope switcher (`Portfolio.tsx`), backed by the **6-Tab Wealth Projection Suite**: **Executive Brief**, **Asset Allocation & Drift**, **Multi-Vault Matrix**, **Sector Exposure Treemap**, **Top Equity Holdings**, and **Capital Sankey Flow**.

---

### 9.2 Quantitative Equity Rebalance Optimizer (`HRP / NCO / Min-CVaR`)

Inside `FamilyRebalancingSection.tsx` (`POST /api/wealth/hrp-optimize`), family investors replace naive equal-weight rules with convex institutional portfolio optimization backed by `PyPortfolioOpt` + `LedoitWolf` covariance shrinkage over `market-lab` / live return series:

* **Three Optimization Objectives**:
  * **HRP (Hierarchical Risk Parity)**: Recursive bisection over hierarchical correlation clusters — resilient to noisy covariance eigenvalues.
  * **NCO (Nested Clustered Optimization)**: De-noised intra/inter-cluster convex weights reducing estimation error.
  * **Min-CVaR (95% Expected Shortfall)**: Minimizes left-tail Conditional Value-at-Risk instead of symmetric variance.
* **Actionable Drift Table**: Displays `Current %`, `Optimal %`, `Drift Delta %`, and `Risk Contribution %` per holding so buy/trim rebalancing orders minimize risk concentration.

---

### 9.3 7-Tab Mutual Fund X-Ray & Regular-to-Direct Switch Auditor

The Mutual Fund X-Ray suite (`MFOverlapAnalyzer` across `/mf/overlap` .. `/mf/observations`) delivers AMC factsheet look-through diagnostics:

1. **Overlap Matrix**: Pairwise scheme duplication chord & matrix.
2. **Cross-Asset Stocks**: Direct demat equity stocks colliding with underlying MF scheme portfolios.
3. **Sector Mix**: Portfolio vs. NIFTY 50 sector over/under-weights.
4. **Market-Cap Drift**: SEBI Large / Mid / Small-cap mandate drift check.
5. **Factor Radar & Style Box**: Value / Growth / Momentum / Quality exposure.
6. **Crisis Stress Simulator**: Replays 2008 GFC, 2020 COVID, and 2022 Rate-Hike shocks across scheme holdings.
7. **Diagnostic Audit & Regular-to-Direct Switch Engine**: Quantifies annual TER commission compounding loss (`regular_direct_switch_engine.py`) with 1-click LTCG ₹1.25L tax-free switching plans + **Buy-the-Dip Smart SIP Sweep**.

---

## Part 10: Multi-Vault Management, SEBI Diagnostics & Mobile Native Builds

### 10.1 Family Accounts, Bank Cash & System Diagnostics

`/vaults/vaults` and `/vaults/diagnostics` manage multi-member Zerodha & Upstox accounts, allocation weights, live TOTP regeneration, proxy testing, and end-to-end latency/health telemetry.

---

### 10.2 Capacitor 8.5 Native Mobile Apps, PWA & QR Code Connect

Every web workspace routes cleanly at mobile viewports (`44px` minimum touch targets, safe-area padding, bottom tab dock + drawer navigation, tested under `tests/test_03_mobile_first_audit.py`) and ships in ready-to-run mobile binaries under `dist/mobile/`:

* **Android Debug APK**: Built with Capacitor 8.5 + Gradle -> `dist/mobile/multitrader-android-debug.apk`.
* **iOS Native Simulator Bundle**: Built from `frontend/ios` Xcode workspace -> `dist/mobile/multitrader-ios-simulator.zip`.
* **Desktop Header QR Connect**: Click the Header QR button to display a local Wi-Fi URL modal linking any iPhone/Android device directly to the host workstation without app-store delays.

---

## Part 11: Reports & 36-Module Statutory Tax Compliance Hub

### 11.1 Complete 36-Module Statutory Suite Across 5 Indian Tax Pillars

Vaultra includes **36 production Indian Income Tax Act & SEBI compliance engines** (`STATUTORY_SIEVE_CATALOG` across `backend/orchestrator/*.py` & `frontend/src/components/tax/*.tsx`) under `/vaults/accounting/*`:

| Tax Pillar (# Engines) | Covered Statutory Modules & Income Tax Sections |
| :--- | :--- |
| **1. Capital Gains & Losses (8)** | **Schedule 112A LTCG** (`Sec 55(2)(ac)` Jan 31 2018 grandfathering), **Schedule 111A STCG** (Finance No. 2 Act 2024 20% rate), **Sec 54/54EC/54F Shelters**, **Sec 2(22)(f) Buyback Arbitrage**, **Sec 94(7)/94(8) Dividend & Bonus Stripping**, **Sec 74 Capital Loss Carry-Forward (8 AYs)**, **Sec 73/43(5) Speculative vs Non-Speculative Loss**, **Sec 115BBH 30% VDA Crypto Engine**. |
| **2. TDS & TCS Sieves (9)** | **Sec 194O E-Commerce**, **Sec 194J / 194C Professional & Contract**, **Sec 194R Broker Perks & Benefits**, **Sec 206C(1H) / 194Q Turnover TCS/TDS**, **Sec 195 Non-Resident Remittance**, **Sec 194N High Cash Withdrawal**, **Sec 206C(1G) LRS Foreign Remittance TCS**, **Sec 194S 1% VDA TDS**, **Sec 206AB / 206CCA Non-Filer Higher TDS/TCS**. |
| **3. International & Corporate (4)** | **Sec 94B Thin Capitalization (30% EBITDA / Clause 30B)**, **Sec 92E Transfer Pricing & Form 3CEB**, **Sec 89A Foreign Retirement & Form 67 FTC**, **Schedule FA & Black Money Act Foreign Assets Reporting**. |
| **4. Cash, Banking & Margin (4)** | **Sec 269SS / 269T Cash Loans (`271D`/`271E` 100% penalty)**, **Sec 68–69D / 115BBE Unexplained Credits**, **SFT-003/005 Banking High-Value Compliance**, **SEBI Peak Margin & Upfront Shorffall Audit**. |
| **5. ITR, Audit & Compliance (11)** | **Advance Tax 15-Jun / 15-Sep / 15-Dec / 15-Mar Tracker (`234B`/`234C`)**, **80C/80CCD/80D Optimizer**, **Sec 44AB / Rule 10UA F&O Tax Audit**, **Sec 171 HUF Partition Tax Splitter**, **Sec 64(1A) Clubbing Sieve**, **Sec 56(2)(x) Gift & Relative Sieve**, **IEPF Unclaimed Share/Dividend Recovery**, **AIS/TIS Feedback Generator**, **Sec 143(1) CPC Intimation Diff Solver**, **Official ITR-2/3 JSON E-Filer Exporter**, **5-Broker Consolidated Tax P&L Sieve (Zerodha, Upstox, Groww, Angel One, ICICI Direct)**. |

---

### 11.2 4-Sheet Formula-Live Unified Tax `.xlsx` Workbook & CA Pack

Beyond RFC-4180 CSV & JSON ZIP packs (`GET /api/reports/tax/unified-pack/export-zip`), Vaultra exports a verified **Formula-Live Multi-Sheet Excel Workbook** (`GET /api/reports/tax/unified-pack/export-xlsx`, `schedule_112a_tax_exporter.py` powered by `openpyxl`) featuring clickable **"Export Excel (.xlsx)"** inside `Schedule112ATaxExporterView.tsx`:

1. **Summary Sheet**: Dynamic Excel `SUM`, `SUMIFS`, and subtraction formulas reconciling Gross vs. Exempted LTCG (`₹1,25,000` unified family cap), 20% STCG, and estimated tax liability across all linked vaults.
2. **Schedule 112A Sheet**: Per-lot ISIN rows, Jan 31 2018 FMV grandfathering formula (`MAX(Cost, MIN(FMV_2018, Sale_Consideration))`), and realized gain formulas.
3. **Schedule 111A (STCG) Sheet**: Short-term FIFO closed lots with scrip-wise buy/sell dates, holding days, and cost-basis formulas.
4. **AIS & SFT-018 Diff Sheet**: Automated reconciliation between broker tradebooks and Annual Information Statement entries, paired with **Tax Audit Vault** evidence snapshots.

---

## Part 12: AI Intelligence Committee, Market-Lab Research & Strategy Second Brain

### 12.1 7-Agent Institutional Consensus & 5-Desk NSE Scanner

`ai_engine.py` (`POST /api/ai/analyze/{symbol}` & `POST /api/ai/scan-desks`) replaces single-indicator buy/sell alerts with a structured **7-Agent Investment Committee** and **Spotter-Closer Pipeline**:

* **7 Specialist Voters**: `Scout` (liquidity & acceleration) -> `Technical Analyst` (12-dimension indicator convergence) -> `L2 Orderflow` (OFI/depth bias) -> `Risk Manager` (volatility & drawdown limits) -> `Execution Officer` (fees/liquidity gate) -> `Journaler` (thesis alignment & cooldown) -> **`Portfolio Manager`** (weighted consensus + GJR-GARCH Fractional Kelly sizing).
* **5-Desk Parallel Market Scanner**: Scans 30 high-liquidity bellwethers across `NIFTY_BLUECHIPS`, `BANK_NBFC_FO`, `IT_DIGITAL_EXPORT`, `CYCLICAL_INFRA`, and `DEFENSIVE_HEDGES`.

---

### 12.2 Global Timezones, Governance Trap Shield & Strategy Second Brain

* **Global Timezone Macro Lead-Lag (`macro_timezone.py`, `/lab/timezone`)**: Tracks US (`^GSPC`, `^IXIC`), Europe (`^GDAXI`, `^FTSE`), Asia (`^N225`, `^HSI`), and Macro (`INR=X`, `CL=F`, `GC=F`) sessions against Indian NSE sector betas (`NIFTY IT`, `Auto/Pharma`, `Banks/Metals`).
* **Trap Shield Governance & Liquidity Audit (`trap_shield.py`, `GET /api/market-intel/safety-check/{symbol}`)**: Audits 20-day average traded turnover (`₹ Cr`), promoter/institutional shareholding, Debt-to-Equity, Free Cash Flow health, and overnight gap/circuit shocks before entering illiquid mid/small caps.
* **Closed-Loop Strategy Second Brain (`strategy_brain.py`, `/lab/brain`)**: Persistent JSON research journal storing trading hypotheses, post-mortem lessons, survival-edge audits, and parameter tags directly linked to live/backtested strategies.

---

## Part 13: Deployment Runbooks, Finite State Machines & API Directory

### 13.1 Formalized Finite State Machine (FSM) Transition Tables

#### FSM 1: Zerodha Broker Session & Re-Auth State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `UNAUTHENTICATED` | `authenticate()` invoked | Valid user ID, password, and TOTP secret configured | `AUTHENTICATING` | Initiates HTTP POST to Kite login step 1. |
| `AUTHENTICATING` | Step 1 & 2 succeed | Valid `enctoken` cookie captured | `AUTHENTICATED` | Saves session cookie to disk; marks client ready. |
| `AUTHENTICATING` | Step 1 or 2 fails | Incorrect password or invalid TOTP | `FAILED` | Logs warning; halts live order dispatch. |
| `AUTHENTICATED` | API returns `403` | `TokenException` intercepted in `_execute_kite` | `EXPIRED` | Invalidates active token; queues auto-reauth. |
| `EXPIRED` | Auto-reauth triggered | `auth_lock` acquired | `AUTHENTICATING` | Re-executes automated TOTP login and replays operation. |

#### FSM 2: Risk Circuit Breaker State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `ARMED_SAFE` | Portfolio P&L update | Daily drawdown reaches `75%` of limit | `DAILY_DRAWDOWN_WARNING` | Displays amber risk alert in HUD header. |
| `ARMED_SAFE` | Portfolio P&L update | Daily drawdown breaches max loss limit | `CIRCUIT_BREAKER_TRIGGERED` | Halts all order execution & `AlgoScheduler` `quant_gate`. |
| `DAILY_DRAWDOWN_WARNING` | Portfolio P&L update | Daily drawdown breaches max loss limit | `CIRCUIT_BREAKER_TRIGGERED` | Activates circuit breaker lock. |
| `CIRCUIT_BREAKER_TRIGGERED` | User reset request | Trader clicks "Reset Circuit Breaker" in Risk Center | `ARMED_SAFE` | Restores order execution capabilities. |

#### FSM 3: Master Market Hours & Polling State Machine (`AUTO` / `FORCE_ON` / `PAUSED`)

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `AUTO` (Streaming) | Time reaches `15:30 IST` | `XBOM` close reached | `AUTO` (Suspended) | Throttles tick polling from `3.0s` to `30.0s` standby. |
| `AUTO` (Suspended) | Time reaches `09:00 IST` | `XBOM` trading day pre-open reached | `AUTO` (Streaming) | Restores `3.0s` live market streaming. |
| `ANY` | User toggles Force On | Trader selects `FORCE_ON` override | `FORCE_ON` | Fires `asyncio.Event` wakeup; stream runs 24/7. |
| `ANY` | User toggles Pause | Trader selects `PAUSED` override | `PAUSED` | Immediately suspends all broker polling. |

#### FSM 4: Realtime WebSocket Gateway State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `DISCONNECTED` | Client calls `connect()` | No active socket in progress | `CONNECTING` | Opens WebSocket connection to `/ws`. |
| `CONNECTING` | Socket `onopen` fires | TCP handshake completed | `CONNECTED` | Resets reconnect attempts to 0; broadcasts live ticks. |
| `CONNECTED` | Socket `onclose` fires | Network drop or server restart | `RECONNECTING` | Starts exponential backoff timer with jitter. |
| `RECONNECTING` | Backoff timer expires | Timer elapsed | `CONNECTING` | Attempts fresh socket handshake. |

---

### 13.2 Key REST & WebSocket API Reference (19 Routers)

| Method | Endpoint | Primary Engine / Parameters | Capability Summary |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/portfolio/holdings` | `portfolio_manager.py` | Aggregated equity & MF holdings across vaults. |
| `POST` | `/api/orders/place` | `multi_broker.py` | Hamilton proportional multi-broker order dispatch. |
| `POST` | `/api/wealth/hrp-optimize` | `quant_analytics.py` | Ledoit-Wolf **HRP / NCO / Min-CVaR** family rebalance weights. |
| `GET` | `/api/market/depth/{symbol}` | `smart_order_router.py` | 5-level depth + **VPIN**, **Kyle's $\lambda$**, **CVD**, `is_toxic_flow`. |
| `GET` | `/api/smc/scanner` | `smc_engine.py` | OB/FVG/BOS order blocks + dispersion coordinates. |
| `GET` | `/api/derivatives/option-clock` | `derivatives.py`, `quant_analytics.py` | Black-76 **SABR & Gatheral SVI** smile, GEX, Net Vanna, Expected Move. |
| `POST` | `/api/derivatives/strategy-analyze` | `derivatives.py`, `quant_analytics.py` | Payoff + Fill Realism (`cross_spread`/`patient_limit`/`mid`) + 2nd-order Greeks & Taylor attribution. |
| `GET` | `/api/market-intel/pairs` | `pair_trading.py` | AIC ADF, state-space **Kalman $\beta_t$**, **3-leg Johansen Trace** baskets. |
| `GET` | `/api/market-intel/global-timezone` | `macro_timezone.py` | US/Europe/Asia/FX/Commodity overnight lead-lag vs NSE sectors. |
| `GET` | `/api/market-intel/safety-check/{symbol}` | `trap_shield.py` | Ownership, turnover liquidity, D/E & gap-shock Trap Shield audit. |
| `GET/POST` | `/api/market-intel/strategy-brain` | `strategy_brain.py` | Strategy Second Brain hypotheses & closed-loop post-mortem journal. |
| `GET` | `/api/algos/hrp-allocation` | `quant_analytics.py`, `markov_regime.py` | Algo Ledoit-Wolf HRP weights + GJR-GARCH Fractional Kelly sizing. |
| `POST` | `/api/backtest/robustness` | `backtest_robustness.py` | **8-Test Robustness Battery** (includes CPCV/PBO, Romano-Wolf, Rulelint Causal Audit). |
| `POST` | `/api/backtest/meta-label` | `meta_labeling.py` | **Purged-CV Triple-Barrier Meta-Labeler** ($P(\text{Hit 2R})$, Kelly multiplier). |
| `POST` | `/api/backtest/audit` | `backtest_robustness.py` | Standalone causal prefix-truncation & ledger integrity audit. |
| `POST` | `/api/ai/scan-desks` | `ai_engine.py` | 5-Desk parallel NSE scan powered by the **7-Agent Consensus Committee**. |
| `GET` | `/api/reports/tax/unified-catalog` | `reports.py` (`STATUTORY_SIEVE_CATALOG`) | Health & metadata catalog across all **36 statutory tax modules (5 pillars)**. |
| `GET` | `/api/reports/tax/unified-pack/export-xlsx` | `schedule_112a_tax_exporter.py` | Formula-live **4-sheet Excel `.xlsx` tax workbook** export. |
| `WS` | `/ws` | `websocket_proxy.py` | Real-time tick stream, depth updates, and consolidated MTM telemetry. |

---

### 13.3 Troubleshooting & Operational Runbooks

| Error Code / Symptom | Root Cause | Exact Resolution Runbook |
| :--- | :--- | :--- |
| `UDAPI1221 (Invalid Source IP)` | Dynamic ISP changed egress IP away from Upstox whitelist. | Open Accounts page or Header QR modal, copy detected public IPv4, and register on Upstox Developer Console (`/accounts/upstox/register-ip`). |
| `TokenException: 403 Forbidden` | Daily 06:00 AM IST Zerodha session reset expired active `enctoken`. | Vaultra intercepts `403` and re-authenticates via local RFC-6238 TOTP lock; or click "Reconnect" on Accounts card. |
| `TOXIC Flow Warning (VPIN > Threshold)` | Adverse institutional informed order-flow sweep detected in L2 book. | Switch execution ticket to patient limit order or defer algo market entry until VPIN subsides. |
| `Spot Index Order Rejection` | Cash buy/sell attempted directly on `NIFTY 50` or `BANKNIFTY`. | Click the inline Derivative/ETF Switch chip (`NIFTYBEES`, `BANKBEES`, or near-month Index Futures). |
| `Backend Offline / Red WS Indicator` | Uvicorn ASGI server on port `8001` stopped. | Launch `./start.sh` or run `cd backend && ../.venv/bin/uvicorn main:app --port 8001`. |

---

### 13.4 Production Quickstart, Build & Verification Commands

```bash
# 1. Clone and launch full workstation (Backend :8001, Frontend :5174)
git clone https://github.com/manvenpratap/Vaultra.git
cd Vaultra
cp .env.example .env
./start.sh

# 2. Run compact pipeline verification (tests, visual checks, packaging)
./pipeline.sh test --summary
./pipeline.sh package     # Rebuilds dist/, Android APK & iOS Simulator ZIP

# 3. Run full backend quantitative & compliance pytest suite
.venv/bin/pytest backend/tests/test_awesome_quant_upgrades.py backend/tests/test_quant_analytics.py backend/tests/test_options_suite.py -q
```

---

### 13.5 Institutional Quantitative & Compliance Glossary

* **Black-76 Model**: Futures-forward option pricing model removing spot dividend ambiguity using put-call-parity synthetic forwards $F_T$.
* **CPCV & PBO (Combinatorially Purged Cross-Validation / Probability of Backtest Overfitting)**: Generates all $\binom{N}{k}$ purged/embargoed train-test splits (e.g. $\binom{6}{3}=20$) to estimate the probability that the highest IS-ranked configuration underperforms median OOS performance.
* **Gatheral SVI & Hagan SABR**: Industry-standard arbitrage-aware parametric volatility smile models capturing ATM curvature ($\sigma_{\text{ATM}}$), spot-vol correlation skew ($\rho$), and wing convexity ($\nu$).
* **GJR-GARCH(1,1,1)-t**: Asymmetric conditional heteroskedasticity model with Student-$t$ innovations capturing Indian market leverage effect (downside volatility spikes).
* **Hamilton Largest-Remainder Method**: Integer apportionment algorithm guaranteeing discrete lot splits across family accounts sum identically to the target order size.
* **HRP & NCO (Hierarchical Risk Parity / Nested Clustered Optimization)**: Graph-theoretic & clustered covariance allocation frameworks immune to Markowitz matrix-inversion instability, paired with Ledoit-Wolf shrinkage.
* **Johansen Trace Test**: Vector Error Correction Model (VECM) eigenvalue test identifying stationary cointegrated weights across $k \ge 3$ securities simultaneously.
* **Kalman Filter $\beta_t$**: State-space recursive Bayesian filter dynamically updating the hedge ratio between two co-moving equities as structural fundamentals drift.
* **Kyle's $\lambda$ & VPIN**: Microstructure price-impact sensitivity ($\lambda$ bps per lot) and Volume-Synchronized Probability of Informed Trading measuring order-book adverse selection.
* **Purged-CV Triple-Barrier Meta-Labeling**: Secondary classifier trained over primary signal events using profit-taking ($+2R$), stop-loss ($-1R$), and vertical timeout barriers under embargoed cross-validation.
* **Romano-Wolf Stepdown Correction**: Bootstrap stepdown hypothesis test controlling Family-Wise Error Rate (FWER) when comparing multiple backtest variants simultaneously.
* **Second-Order Greeks (Vanna, Volga, Charm)**: Cross spot-volatility sensitivity ($\partial \Delta / \partial \sigma$), volatility convexity ($\partial^2 V / \partial \sigma^2$), and delta-time decay ($\partial \Delta / \partial t$).
"""

with open(OUTPUT_MD, 'w', encoding='utf-8') as f:
    f.write(MD_CONTENT)

print(f"Successfully generated v3.0 Markdown manual ({len(MD_CONTENT.splitlines())} lines): {OUTPUT_MD}")
