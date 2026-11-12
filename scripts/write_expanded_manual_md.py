#!/usr/bin/env python3
"""
scripts/write_expanded_manual_md.py
Writes the exhaustive, institutional-grade Vaultra Product Capability Manual & System Specification
to docs/vaultra_product_capability_manual.md.
"""
import os

OUTPUT_MD = os.path.join(os.path.dirname(__file__), '..', 'docs', 'vaultra_product_capability_manual.md')

MD_CONTENT = """# Vaultra — Product Capability Manual

**Institutional Multi-Broker Algorithmic Trading & Consolidated Wealth Management Cockpit**

---

> [!NOTE]
> **Document Status**: Production Specification v2.5 Institutional Edition
> **Classification**: Technical & Operational Reference Manual
> **Applies to**: Vaultra Institutional Engine v2.5.0 (FastAPI 0.115 / Vite React HUD / Capacitor 8.5)
> **Last Updated**: November 2026 · Confidential & Proprietary

---

## Table of Contents

| # | Section | Description |
| :--- | :--- | :--- |
| **1** | **Executive Overview & Product Philosophy** | System vision, target persona matrix, 4 core value pillars, and consolidated wealth cockpit. |
| **2** | **High-Level System Architecture & Archify Blueprints** | C4 container blueprint, tech stack breakdown, and the 5 Core Archify Engineering Blueprints. |
| **3** | **Quant Lab Cockpit & Institutional SMC Radar** | Dual workspace layout FSM, Cartesian dispersion map, smart labels, and radial option clock. |
| **4** | **12-Algo Quantitative Portfolio & Execution Scheduler** | Automated 09:20 IST entry, 15:15 IST square-off, paper blotter, Monte Carlo & Walk-Forward backtesting. |
| **5** | **Trading Terminal, Depth Matrix & Order Execution** | Pro charting, Level-2 depth matrix, spot index derivative router, and SEBI margin estimation. |
| **6** | **Multi-Broker Order Routing & Proportional Allocation** | Hamilton largest-remainder lot split, 10-state UX pre-flight modal, and GTT trailing ratchet. |
| **7** | **Security, Encryption & Credential Vault Architecture** | Zero-cloud local AES-256 Fernet vault, native RFC-6238 TOTP, and SEBI static IP auto-recovery. |
| **8** | **Intelligence, Risk Center & 8-Factor Mathematical Model** | HHI concentration, CAGR, drawdown circuit breaker FSM, and 200-SMA structural trend guards. |
| **9** | **Family Portfolio Management & Capital Rebalancing** | Multi-vault holdings aggregation, rebalancing spectra, buy-the-dip smart SIP, and tax-loss harvesting. |
| **10** | **Multi-Vault Management, SEBI IP Diagnostics & QR Mobile Connect** | 5-account family vaults, session health monitor, Android APK, iOS app, iPhone Safari PWA & QR launcher. |
| **11** | **Reports & Tax P&L Ledger** | Capital gains STCG/LTCG ledger, dividend yield on cost, and multi-broker tradebook blotter. |
| **12** | **Deployment Runbooks, Finite State Machine Specifications & Glossary** | Formal FSM transition tables, complete REST/WebSocket API directory, error codes, and technical glossary. |

---

## Part 1: Executive Overview & Product Philosophy

### 1.1 System Vision & Problem Statement

Modern wealth accumulation across retail traders, High-Net-Worth Individuals (HNWIs), and family offices in Indian equity markets (NSE/BSE) is plagued by **fragmentation, cloud security risks, and short-term tactical noise**. Investors split capital across multiple brokerages (Zerodha, Upstox, AngelOne, Groww) to manage margin rules, distinct algorithmic strategies, or family member tax folios (e.g., Father, Mother, Son, Daughter). This introduces severe structural liabilities:

1. **Fragmented Risk Visibility**: Inability to calculate real-time consolidated portfolio metrics, Herfindahl-Hirschman concentration indices (HHI), or blended Drawdown across multiple disconnected broker accounts.
2. **Cloud Credential Vulnerability**: Standard aggregator tools require uploading broker API keys, passwords, and 2FA TOTP secrets to third-party cloud servers, creating high-value attack surfaces for credential leaks.
3. **Execution Friction & Order Sizing**: Executing a rebalancing trade or quantitative model requires manually logging into 5 different broker portals, calculating manual lot sizes, and entering orders sequentially—incurring execution slippage.
4. **Short-Term Tactical Bias**: Traditional algorithmic trading tools focus exclusively on intraday scalping, ignoring multi-year structural compounding, 200-day moving average integrity, and long-term capital preservation.

**Vaultra** resolves these challenges by uniting a **Zero-Cloud Local Credential Vault**, a **Consolidated Multi-Broker Execution Engine**, a **Dual Workspace Quant Cockpit**, and an **Institutional 12-Algo Portfolio** into a single, high-performance dark-mode terminal.

---

### 1.2 Target Persona Matrix

| Persona | Primary Needs & Pain Points | Key Vaultra Capabilities Utilized |
| :--- | :--- | :--- |
| **Multi-Account Family Investor** | Unified portfolio view across Zerodha, Upstox & Mutual Fund folios without uploading credentials or manual CSV exports. | Consolidated Assets Engine, Account Grouping, Real-time MTM Aggregation, Rebalancing Spectra. |
| **Long-Term Wealth Accumulator** | Capital preservation, SIP trajectory forecasting, 200-day structural trend checks, tax-loss harvesting. | Risk & Trajectory Engine, 12M/36M/60M Compound Projection, Portfolio Insurance, STCG/LTCG Tax Ledger. |
| **Systematic Quantitative Trader** | Multi-strategy portfolio execution, automated entry/exit scheduling, Monte Carlo backtesting, GTT trailing stops. | 12-Algo Portfolio Scheduler, Active Paper Trading Blotter, Institutional Backtest Engine, GTT Ratchet. |
| **Active Derivatives & SMC Trader** | Liquidity zone identification, order block retests, option clock delta buildup, spot index derivative routing. | Quant Lab Dual Cockpit, Cartesian Dispersion Map, Radial Option Clock, Spot Index Derivative Router. |
| **Family Office Administrator** | Independent tracking of family member accounts with consolidated risk boundaries and proportional lot distribution. | Hardware-Bound Credential Vault, Hamilton Pro-Rata Order Splitting, Allocation Weighting, Drawdown Breaker. |

---

### 1.3 Core Value Pillars

1. **Hardware-Bound Local Security**: All credentials, passwords, and TOTP base32 keys remain 100% encrypted on the host device using AES-256-CBC (Fernet) with PBKDF2 HMAC-SHA256 derivation. Zero keys ever touch external cloud servers.
2. **Institutional Multi-Broker Aggregation**: Non-blocking parallel execution across Zerodha Kite Connect and Upstox Developer APIs via asyncio. Concurrent proportional order dispatching with zero lost shares using Hamilton largest-remainder algorithms.
3. **Dual Quant Cockpit & Smart Money Intelligence**: Side-by-side visualization of institutional order blocks and options flow with synchronized cross-asset filtering, collision-free smart pill labeling, and single-click trade triggers.
4. **10-State UX Architecture & Safe Trading Guarantees**: Every interface interaction enforces the 10 vital UX states (Empty, Loading, Error, Offline, Slow Network, No Search Results, Permission Denied, Session Expired, Form Validation, Success) with pre-flight margin checks, spot index guards, and automatic draft preservation.

---

## Part 2: High-Level System Architecture & Archify Blueprints

### 2.1 C4 Container Architecture Blueprint

Vaultra is architected as an asynchronous modular monolith with decoupled presentation, orchestration, brokerage, and cryptographic layers:

1. **Presentation Layer (React 18 / Vite 5 SPA)**: Cyberpunk & Bloomberg-inspired dark terminal HUD featuring TradingView Lightweight Charts, Chart.js, HTML5 Canvas, and Lucide vector iconography.
2. **Application & API Layer (FastAPI / Uvicorn)**: Asynchronous REST endpoints and WebSocket tick broadcaser operating on local loopback or local Wi-Fi interfaces.
3. **Orchestrator Layer**: Python quantitative engines including Portfolio Manager, Risk Manager, SMC Engine, Algo Scheduler, and Universe Backtest Manager.
4. **Brokerage Layer**: Native Python adapters translating unified orders into broker-specific protocols (Zerodha Kite v3 web session and Upstox Developer REST v2/v3).
5. **Security & Cryptographic Layer**: Local encrypted vault `~/.vaultra_vault.enc` and native RFC-6238 TOTP generator.

---

### 2.2 The 5 Core Archify Engineering Blueprints

Vaultra maintains 5 authoritative Archify system blueprints ensuring zero architectural ambiguity:

1. **Architecture Blueprint**: Micro-component interconnectivity mapping how API routers connect to the multi-broker orchestrator, risk engine, and local encrypted vault.
2. **Workflow Blueprint**: The complete operational workflow of an active trading day: 08:30 IST session health check, 09:00 IST pre-market diagnostics, 09:20 IST automated algo entry, continuous MTM monitoring, and 15:15 IST intraday square-off.
3. **Sequence Blueprint**: Step-by-step transaction sequence for multi-account basket orders: pre-flight check, Hamilton proportional lot sizing, concurrent broker dispatch via asyncio.gather, and atomic execution reporting.
4. **Dataflow Blueprint**: High-frequency market data tick proxy, level-2 depth accumulation, streaming MTM calculation, and broadcast to subscribed WebSocket UI clients.
5. **Lifecycle Blueprint**: Vault credential initialization, TOTP generation, token capture, session health monitoring, and automated self-healing re-authentication.

---

### 2.3 Tech Stack Breakdown

| Component Layer | Technology | Primary Role in Production |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18.2, TypeScript 5.2, Vite 5.4 | High-performance SPA with sub-millisecond component reactivity. |
| **Mobile Native Container** | Capacitor 8.5 (iOS & Android) | Native Xcode project, Android Gradle APK, and PWA Add-to-Home-Screen bridge. |
| **Styling & Tokens** | CSS Variables, Glassmorphism, Responsive Safe Areas | Linear/Cyberpunk theme engine with dynamic viewport adaptation. |
| **Charting Engines** | TradingView Lightweight Charts 5.2, Chart.js 4.4 | Real-time multi-timeframe candlestick charts, P&L curves, and depth matrix. |
| **Backend Core Server** | Python 3.14+, FastAPI 0.115, Uvicorn | Async ASGI server providing REST endpoints and WebSocket broadcast proxy. |
| **Broker Protocols** | `kiteconnect`, `jugaad-trader`, Upstox Developer API v2/v3 | Headless web session capture, OAuth2 exchange, and order execution. |
| **Local Cryptography** | `cryptography.fernet`, `pyotp` (RFC 6238), PBKDF2 | Hardware-bound AES-256-CBC local encrypted credential vault. |
| **Quantitative Data Stack** | Pandas, NumPy, pandas-ta, YFinance | Algorithmic signal calculation, HHI, CAGR, and statistical backtesting. |

---

## Part 3: Quant Lab Cockpit & Institutional SMC Radar

### 3.1 Dual Workspace Cockpit Architecture

The **Quant Lab Cockpit** provides an integrated command center combining Smart Money Concepts (SMC) zone tracking with real-time Option Clock delta buildup:

1. **Flexible Split Layouts**: Supports `50:50` balanced view, `60:40 SMC Focus` (wider chart for price action), and `40:60 Options Focus` (expanded matrix for strike inspection).
2. **Single-Click Pane Maximization & FSM Memory**: Users can maximize either the SMC Radar or Option Clock to 100% width. The layout state machine caches the prior split ratio and restores it seamlessly upon un-maximizing.
3. **Synchronized Multi-Asset Filtering**: Top ribbon allows 1-click filtering across `ALL F&O`, `NIFTY`, `BANKNIFTY`, and `FINNIFTY`. Selecting an underlying instantly filters both the SMC dispersion map and options open interest matrix simultaneously.

---

### 3.2 Smart Money Concepts (SMC) & Order Blocks Engine

The SMC Engine scans liquid Indian instruments to identify institutional footprint patterns:

1. **Order Blocks (OB)**: Detects the final opposing candle before an explosive institutional displacement (>1.5x ATR). Marks Bullish Demand Zones (support) and Bearish Supply Zones (resistance).
2. **Fair Value Gaps (FVG)**: Identifies 3-candle imbalance gaps where price moved too fast for two-sided liquidity. Highlights unfilled liquidity pockets awaiting retest.
3. **Break of Structure (BOS) & Change of Character (CHoCH)**: Tracks swing highs and lows across 5m, 15m, 1h, and 1d timeframes to confirm trend continuation or structural reversal.

---

### 3.3 Cartesian Dispersion Map (Momentum vs Zone Distance)

Unlike cluttered tables, the **Cartesian Dispersion Map** plots setups on an X-Y coordinate grid:
* **X-Axis**: Relative Displacement Momentum ($-4\\%$ to $+4\\%$).
* **Y-Axis**: Zone Distance ($-3.5\\%$ to $+3.5\\%$).
* **Primary Deduplication**: Aggregates multiple micro-zones down to the single highest-impact zone per stock, eliminating vertical clustering.
* **Logarithmic Outlier Soft-Compression**: Replaces rigid boundary clamping with a continuous logarithmic decay curve ($2.5 + \\log_{1p}(\\text{excess}) \\times 0.55$), spreading outer tickers naturally.
* **Smart Collision-Free Pill Labels**: Smart Focus mode displays contrast pill badges only for the top 10 highest-ranked setups plus the hovered node.
* **Interactive Hover HUD & Reticle**: Hovering over any bubble activates crosshair axis guides, displays exact metrics, and offers a 1-click **Quick Trade** launch button.

---

### 3.4 Radial Option Clock & Order Flow Matrix

The Option Clock maps derivative market structure to determine institutional positioning:
* **Call vs Put Open Interest (OI) Delta**: Displays cumulative delta buildup across strikes to identify call writing (bearish resistance) and put writing (bullish support).
* **Put-Call Ratio (PCR)**: Real-time sentiment oscillator ($<0.75$ oversold / bullish reversal potential; $>1.35$ overbought / bearish pullback alert).
* **Max Pain Strike**: Identifies the strike price where option sellers incur minimum payout at expiry.
* **Futures Carry & Basis Spread**: Tracks annualized basis premium or discount of near-month futures relative to spot.

---

## Part 4: 12-Algo Quantitative Portfolio & Execution Scheduler

### 4.1 12 Production Algos Inventory

Vaultra integrates 12 institutional-grade quantitative trading strategies engineered for Indian market regimes:

| # | Strategy Name | Classical Author / Pioneer | Category | Optimal Regime |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Connors RSI(2)** | Larry Connors | Mean Reversion | High-volatility pullbacks in long-term uptrends. |
| **2** | **Stan Weinstein Stage 2** | Stan Weinstein | Trend Following | Stage 1 consolidation breakouts above rising 30-week SMA. |
| **3** | **TTM Squeeze Breakout** | John Carter | Volatility Breakout | Bollinger Bands contracting inside Keltner Channels. |
| **4** | **Supertrend ATR Breakout** | Olivier Seban | Trend Following | Sustained directional trends in index futures. |
| **5** | **Donchian Turtle Channel** | Richard Donchian | Trend Following | 20-day high breakouts and 10-day low exits. |
| **6** | **Antonacci Dual Momentum** | Gary Antonacci | Relative Strength | Top percentile momentum outperformance across asset classes. |
| **7** | **Darvas Box Breakout** | Nicolas Darvas | Momentum Breakout | High-volume consolidation breakouts into all-time highs. |
| **8** | **Chandelier Trend Ratchet** | Chuck LeBeau | Trend Following | ATR-based trailing trailing stop-loss preservation. |
| **9** | **RSI(14) Mean Reversion** | J. Welles Wilder | Mean Reversion | Extreme oversold ($<30$) and overbought ($>70$) reversals. |
| **10** | **MACD Dynamic Momentum** | Gerald Appel | Momentum Cross | Signal line divergence and centerline crossovers. |
| **11** | **Bollinger Volatility Bands** | John Bollinger | Mean Reversion | Statistical $2\\sigma$ standard deviation envelope bounces. |
| **12** | **EMA 9/21 Dynamic Cross** | Institutional Desk Standard | Trend Following | Short-term fast/slow moving average trend confirmation. |

---

### 4.2 Scheduler Intraday Lifecycle & Execution Modes

The **Algo Scheduler** runs as an autonomous background daemon governed by Indian market hours:
1. **Clock Phases**: `WEEKEND` → `PRE_ENTRY` (00:00–09:20 IST) → `INTRADAY_ACTIVE` (09:20–15:15 IST) → `POST_MARKET` (15:15–23:59 IST).
2. **Automated 09:20 IST Entry**: At 09:20 IST (after initial 5-minute opening volatility settles), the scheduler evaluates active strategies, calculates lot sizes, and triggers orders.
3. **Mandatory 15:15 IST Square-Off**: At 15:15 IST (15 minutes prior to cash close), all open intraday positions are closed to prevent overnight carry risk.
4. **Execution Mode Toggle**:
   * **Paper Trading Mode**: Simulates fills with realistic bid/ask slippage, tracks active paper positions, and computes live simulated MTM.
   * **Live Multi-Broker Mode**: Dispatches live orders concurrently across connected family broker vaults using Hamilton pro-rata allocation.

---

### 4.3 Institutional Backtesting Suite (Monte Carlo & Walk-Forward)

Vaultra includes a zero-lookahead backtest engine tested against Indian statutory costs:
* **Statutory Cost Simulation**: Integrates STT (0.1% delivery, 0.025% intraday sell), Exchange charges (0.00325%), GST (18% on brokerage + exchange), Stamp duty (0.015%), and SEBI turnover fees.
* **Monte Carlo Bootstrap (1,000 Iterations)**: Reshuffles historical trade sequences with replacement to compute 95% worst-case drawdown and probability of ruin.
* **Walk-Forward Analysis (WFA)**: Splits history into rolling In-Sample (training) and Out-of-Sample (testing) windows. Computes Walk-Forward Efficiency (WFE); a score $>50\\%$ confirms algorithmic robustness over curve fitting.

---

## Part 5: Trading Terminal, Depth Matrix & Order Execution

### 5.1 Unified Trading Terminal Layout

The **Trading Terminal** provides a comprehensive multi-asset workspace:
* **Interactive Charting**: Multi-timeframe TradingView charts with custom technical overlays (SMA20, SMA50, SMA200, VWAP, Bollinger Bands).
* **Level-2 Market Depth Matrix**: Real-time 5-level bid and ask books with depth bar visualization and order flow imbalance ratios.
* **Dynamic Order Form**: Real-time margin estimation, order routing controls, auto-slice large order toggles, and pre-trade contract note breakdown.

---

### 5.2 Spot Index Detection & Derivative / ETF Router

In Indian equity markets, **spot indices (e.g. NIFTY 50, NIFTY BANK, FINNIFTY) are non-tradable assets**. Placing a cash market BUY order for `NIFTY 50` results in immediate broker rejection (`Input exception: Invalid trading symbol`).

Vaultra eliminates this operational failure via an automated **Spot Index Detection & Router**:
1. When a user enters or selects a spot index, Vaultra flags the symbol with an amber advisory.
2. The order form displays an automatic switch chip recommending liquid tradable instruments (e.g. `NIFTYBEES` ETF, `BANKBEES` ETF, or current near-month Index Futures).
3. Clicking the suggestion instantly switches the symbol and populates the current live tradable price.

---

### 5.3 Pre-Trade Margin Estimation & Virtual Contract Note

Before committing capital, Vaultra calculates the complete regulatory and financial breakdown locally:
* **SPAN & Exposure Margins**: Fetches upstream broker margin requirements for equity intraday (MIS), delivery (CNC), and derivatives (NRML).
* **Virtual Contract Note**: Computes total statutory taxes (Brokerage, STT, Exchange transaction charges, Stamp Duty, SEBI turnover fees, GST).
* **Breakeven Point Analysis**: Computes the exact minimum point movement required in the underlying scrip to clear all execution costs.

---

## Part 6: Multi-Broker Order Routing & Proportional Allocation

### 6.1 Hamilton Largest-Remainder Lot Allocation Algorithm

When splitting a consolidated family order (e.g. 100 shares of Reliance) across 5 accounts with custom allocation weights (e.g. 35%, 25%, 20%, 10%, 10%), naive percentage multiplication yields fractional quantities ($35.0, 25.0, 20.0, 10.0, 10.0$). In non-round lot sizes, naive rounding can create a **lost or surplus share discrepancy** (e.g. sum of rounded lots = 99 or 101 shares).

Vaultra resolves this via the **Hamilton Largest-Remainder Formulation**:
1. Compute exact integer floor quota for each vault: $q_i = \\lfloor Q \\times w_i \\rfloor$.
2. Calculate remaining unassigned shares: $R = Q - \\sum q_i$.
3. Compute fractional remainder for each vault: $r_i = (Q \\times w_i) - q_i$.
4. Sort accounts descending by remainder $r_i$ and award +1 share to the top $R$ accounts.
5. **Guarantee**: $\\sum \\text{allocated lots} = Q$ exactly, with zero dropped or surplus shares.

---

### 6.2 10-State UX Architecture & Order Pre-Flight Modal

Every order dispatch follows a formal pre-flight verification sequence:
1. **Verification**: Displays target accounts, allocated share quantities, estimated capital, and required margin.
2. **State Protection**: Submitting an order transitions the form into `SUBMITTING`, immediately dismissing the pre-flight dialog to prevent duplicate multi-clicks.
3. **Draft Auto-Preservation**: If a broker rejects an order due to a 401 token expiry or read-only token, the order payload is automatically saved to local storage draft memory, allowing 1-click retry after re-authentication.

---

### 6.3 GTT OCO Orders & Trailing Stop Ratchet Engine

Vaultra provides a high-reliability Good-Till-Triggered (GTT) One-Cancels-Other (OCO) engine:
* **Two-Leg Protection**: Sets a simultaneous target price (+5%) and stop-loss trigger (-2.5%). If either trigger fires, the opposing leg is automatically cancelled.
* **Trailing Stop Ratchet Engine**: Automatically tracks the highest peak price reached by an active holding. As price advances, the stop-loss trigger ratchets upward by a user-defined percentage, locking in paper profits without manual intervention.

---

## Part 7: Security, Encryption & Credential Vault Architecture

### 7.1 Zero-Cloud Local Credential Vault Mechanics

Vaultra guarantees zero network transmission of sensitive credentials:
1. **Symmetric Encryption**: Fernet implementation of **AES-256-CBC** with HMAC-SHA256 data authentication.
2. **Key Derivation**: Combines a hardware-bound unique salt with PBKDF2 HMAC-SHA256 (100,000 hashing rounds).
3. **Local File Isolation**: Credentials reside exclusively in `~/.vaultra_vault.enc` with strict POSIX `0600` read/write permissions.

---

### 7.2 Native RFC-6238 TOTP Generator

Manual 2FA authentication is the leading bottleneck in daily multi-broker trading. Vaultra eliminates this by embedding an RFC-6238 compliant TOTP generator:
* User enters their broker TOTP setup key once during account configuration.
* At daily market open, Vaultra automatically computes the cryptographic 6-digit TOTP code in memory, authenticating all 5 accounts in parallel without user interaction.

---

### 7.3 Upstox SEBI Static IP Auto-Recovery

SEBI regulations mandate static IP whitelisting for high-volume broker developer apps. When dynamic ISP connections shift, Upstox API requests reject with error `UDAPI1221 (Invalid Source IP)`.
* Vaultra detects `UDAPI1221` errors automatically.
* Probes the current external IP via secure DNS/HTTPS lookups.
* Surfaces an interactive IP mismatch banner displaying the current IP and a direct 1-click link to update the Upstox Developer Portal.

---

## Part 8: Intelligence, Risk Center & 8-Factor Mathematical Model

### 8.1 Mathematical Formulations

#### 1. Herfindahl-Hirschman Concentration Index (HHI)

$$\\text{HHI} = \\sum_{i=1}^{N} (s_i)^2$$

Where $s_i$ is the percentage market value of holding $i$ relative to total portfolio value.
* $\\text{HHI} < 1500$: Highly Diversified (Low Concentration Risk).
* $1500 \\le \\text{HHI} \\le 2500$: Moderately Concentrated.
* $\\text{HHI} > 2500$: Highly Concentrated (Triggers Risk Warning).

#### 2. Compound Annual Growth Rate (CAGR)

$$\\text{CAGR} = \\left( \\frac{V_{\\text{final}}}{V_{\\text{initial}}} \\right)^{\\frac{1}{T}} - 1$$

#### 3. Maximum Drawdown (MDD)

$$\\text{MDD} = \\max_{t \\in (0, T)} \\left( \\frac{\\text{Peak}_t - V_t}{\\text{Peak}_t} \\right)$$

---

### 8.2 8-Factor Risk Score Matrix

| # | Factor Dimension | Weight | Healthy Range | Risk Threshold Flag |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Asset Concentration (HHI)** | 20% | $<1500$ | $>2500$ (+20 Risk Score) |
| **2** | **Single-Stock Exposure** | 15% | $<15\\%$ of portfolio | $>25\\%$ (+15 Risk Score) |
| **3** | **Sector Concentration** | 15% | $<25\\%$ in single sector | $>40\\%$ (+15 Risk Score) |
| **4** | **3-Year Historical Drawdown** | 15% | $>-15\\%$ peak drop | $<-25\\%$ (+15 Risk Score) |
| **5** | **Cash / Collateral Liquidity** | 10% | $5\\% \\text{ to } 15\\%$ | $<3\\%$ (+10 Risk Score) |
| **6** | **Beta Relative to NIFTY 50** | 10% | $0.80 \\text{ to } 1.15$ | $>1.40$ (+10 Risk Score) |
| **7** | **Mutual Fund Overlap** | 8% | $<25\\%$ common holdings | $>50\\%$ (+8 Risk Score) |
| **8** | **Structural Trend Integrity** | 7% | Price $>200\\text{-SMA}$ | Price $<200\\text{-SMA}$ (+7 Risk Score) |

---

### 8.3 Daily Drawdown Circuit Breaker FSM

To prevent catastrophic intraday drawdowns, Vaultra implements a strict Finite State Machine:
* `ARMED_SAFE`: Normal trading mode; all incoming orders evaluated normally.
* `DAILY_DRAWDOWN_WARNING`: Triggered when daily losses reach 75% of max daily limit (e.g. -1.85%).
* `CIRCUIT_BREAKER_TRIGGERED`: Fired when daily losses reach the configured limit (e.g. -2.5%). Immediately halts all new order submissions and alerts the trader.
* `MANUAL_OVERRIDE_RESET`: Requires explicit user confirmation via the Risk Center to restore trading state.

---

## Part 9: Family Portfolio Management & Capital Rebalancing

### 9.1 Multi-Vault Holdings Aggregation

Vaultra merges stock holdings across all family accounts into a unified view:
* **Symbol & ISIN Deduplication**: Scrips held across multiple folios (e.g. 50 shares of TCS in Father's Zerodha + 30 shares in Mother's Upstox) are presented as a single consolidated row with blended cost price.
* **Vault Filter Switcher**: Top Scope Ribbon enables instant toggling between `Consolidated (All 5 Accounts)` and any individual account.

---

### 9.2 Capital Rebalancing Spectra

The Rebalancing Spectra visualizes asset drift across accounts:
1. **Flow View**: Sankey-style capital flow mapping how target asset allocation distributes across family members.
2. **Divergence View**: Highlights deviations between current holding weights and target strategy models.
3. **Comparative View**: Side-by-side performance benchmarking across individual family accounts.

---

### 9.3 Buy-the-Dip Smart SIP & Tax-Loss Harvesting

* **Smart SIP Inflow**: Allocates monthly SIP contributions dynamically toward holdings trading near strong support or undervalued 200-SMAs rather than blind calendar purchases.
* **Tax-Loss Harvesting**: Identifies short-term capital loss (STCL) positions that can be booked against short-term capital gains (STCG) before financial year-end, minimizing net tax liabilities.

---

## Part 10: Multi-Vault Management, SEBI IP Diagnostics & QR Mobile Connect

### 10.1 Multi-Broker Family Accounts Overview

Vaultra provides centralized credential and session management for 5 active broker vaults:
* **Zerodha Vaults**: Accounts 1 to 4 with automated TOTP login.
* **Upstox Vault**: Account 5 with Developer API v2 token management.
* **Health Monitoring Banner**: Real-time probe of session health; alerts instantly if any session expires or requires re-authentication.

---

### 10.2 Cross-Platform Mobile Apps & Local Wi-Fi Access

Vaultra is fully cross-platform with 100% feature parity:
* **Standalone Android APK**: Compiled native debug APK (`MultiTrader-debug.apk`, 5.2 MB) ready for instant sideloading.
* **Native iOS Project**: Complete Xcode workspace under `frontend/ios` configured with safe-area notch handling.
* **iPhone Safari PWA (Add to Home Screen)**: Connects directly to the host machine over local Wi-Fi with web manifest support and app icon integration.
* **Desktop Header QR Code Launcher**: Clicking the `Mobile` icon in the desktop top header opens an instant QR code modal. Scanning the code with an iPhone camera instantly launches Vaultra on Safari over the local network.

---

## Part 11: Reports & Tax P&L Ledger

### 11.1 Consolidated Capital Gains Tax Ledger

* **STCG Ledger**: Tracks short-term gains (holdings $<12$ months) taxed at 20% under Section 111A.
* **LTCG Ledger**: Tracks long-term gains (holdings $>12$ months) eligible for ₹1.25 Lakh annual exemption under Section 112A.
* **Dividend Tracker & TDS**: Records gross dividend income, tracking 10% TDS deducted at source under Section 194.
* **Consolidated Tradebook**: Searchable and filterable transaction blotter across all linked broker accounts.

---

## Part 12: Deployment Runbooks, Finite State Machine Specifications & Technical Glossary

### 12.1 Formalized Finite State Machine (FSM) Transition Tables

#### FSM 1: Zerodha Broker Session & Re-Auth State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `UNAUTHENTICATED` | `authenticate()` invoked | Valid user ID, password, and TOTP secret configured | `AUTHENTICATING` | Initiates HTTP POST to Kite login step 1. |
| `AUTHENTICATING` | Step 1 & 2 succeed | Valid enctoken cookie captured | `AUTHENTICATED` | Saves session cookie to disk; marks client ready. |
| `AUTHENTICATING` | Step 1 or 2 fails | Incorrect password or invalid TOTP | `FAILED` | Logs warning; halts live order dispatch. |
| `AUTHENTICATED` | API operation returns 403 | TokenException intercepted in `_execute_kite` | `EXPIRED` | Invalidates active token; queues auto-reauth. |
| `EXPIRED` | Auto-reauth triggered | `auth_lock` acquired | `AUTHENTICATING` | Re-executes automated TOTP login and replays operation. |

#### FSM 2: Risk Circuit Breaker State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `ARMED_SAFE` | Portfolio P&L update | Daily drawdown reaches 75% of limit | `DAILY_DRAWDOWN_WARNING` | Displays amber risk alert in HUD header. |
| `ARMED_SAFE` | Portfolio P&L update | Daily drawdown breaches max loss limit | `CIRCUIT_BREAKER_TRIGGERED` | Halts all order execution; rejects new orders. |
| `DAILY_DRAWDOWN_WARNING` | Portfolio P&L update | Daily drawdown breaches max loss limit | `CIRCUIT_BREAKER_TRIGGERED` | Activates circuit breaker lock. |
| `CIRCUIT_BREAKER_TRIGGERED` | User reset request | Trader clicks "Reset Circuit Breaker" in Risk Center | `ARMED_SAFE` | Restores order execution capabilities. |

#### FSM 3: Master Market Hours & Polling State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `AUTO` (Streaming) | Time reaches 15:30 IST | Weekday market close reached | `AUTO` (Suspended) | Reduces tick polling from 3.0s to 30.0s standby. |
| `AUTO` (Suspended) | Time reaches 09:00 IST | Trading day market open reached | `AUTO` (Streaming) | Restores 3.0s live market streaming. |
| `ANY` | User toggles Force On | Trader clicks "FORCE_ON" override | `FORCE_ON` | Fires `asyncio.Event` wakeup; stream runs 24/7. |
| `ANY` | User toggles Pause | Trader clicks "PAUSED" override | `PAUSED` | Immediately suspends all broker polling. |

#### FSM 4: Realtime WebSocket Gateway State Machine

| Current State | Trigger / Event | Guard / Condition | Next State | Action / Transition Effect |
| :--- | :--- | :--- | :--- | :--- |
| `DISCONNECTED` | Client calls `connect()` | No active socket in progress | `CONNECTING` | Opens WebSocket connection to `/ws`. |
| `CONNECTING` | Socket `onopen` fires | TCP handshake completed | `CONNECTED` | Resets reconnect attempts to 0; broadcasts live ticks. |
| `CONNECTED` | Socket `onclose` fires | Network drop or server restart | `RECONNECTING` | Starts exponential backoff timer with jitter. |
| `RECONNECTING` | Backoff timer expires | Timer elapsed | `CONNECTING` | Attempts fresh socket handshake. |

---

### 12.2 Complete REST API Reference & Data Contracts

| Method | Endpoint | Primary Parameters | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/portfolio/holdings` | `account_id` | Aggregated equity and mutual fund holdings. |
| `GET` | `/api/portfolio/positions` | `account_id` | Open intraday and derivative positions. |
| `GET` | `/api/risk/status` | `account_id` | HHI concentration, 8-factor score, and circuit breaker state. |
| `POST` | `/api/orders/place` | `OrderRequest` payload | Multi-broker proportional order dispatch. |
| `GET` | `/api/smc/scanner` | `timeframe`, `direction` | Smart Money Concepts order blocks and FVG signals. |
| `GET` | `/api/derivatives/options-clock` | `underlying` | Radial option clock open interest and PCR metrics. |
| `GET` | `/api/algo/status` | — | 12-Algo scheduler phase, armed deployment, and paper blotter. |
| `POST` | `/api/algo/deploy` | `DeploymentRequest` | Arms portfolio deployment in Paper or Live mode. |
| `GET` | `/api/accounts/diagnostics` | — | Session health, LAN IP, and mobile pairing endpoint. |
| `POST` | `/api/accounts/{id}/reauth` | — | Triggers automated headless re-authentication for account. |
| `WS` | `/ws` | WebSocket protocol | Real-time tick stream and live MTM telemetry broadcast. |

---

### 12.3 System Troubleshooting & Error Codes Matrix

| Error Code / Symptom | Root Cause | Exact Resolution Runbook |
| :--- | :--- | :--- |
| `UDAPI1221 (Invalid Source IP)` | Upstox Developer App IP whitelist mismatch due to dynamic ISP change. | Open Desktop QR Modal or Accounts page. Copy current detected IP and paste into Upstox Developer App Settings. |
| `TokenException: 403 Forbidden` | Zerodha access token expired after 06:00 AM daily reset. | Vaultra automatically detects and re-authenticates via TOTP. Alternatively, click "Re-Authenticate" on the Accounts card. |
| `Order Rejected: Read-Only Token` | Upstox token generated without order execution privileges. | Log into Upstox Developer Console and enable full trading scope on your API app. |
| `Spot Index Order Rejection` | Attempted to place a cash market order for NIFTY 50 or BANKNIFTY. | Use the automated Derivative/ETF Switch chip to route to `NIFTYBEES` or Index Futures. |
| `WebSocket Disconnected (Red Pill)` | Backend Uvicorn server stopped or port 8001 blocked. | Verify backend daemon is active via `ps aux | grep uvicorn` or restart using `./start.sh`. |

---

### 12.4 Production Deployment Quickstart & Environment Runbook

```bash
# 1. Clone the repository and enter directory
git clone https://github.com/manvenpratap/Vaultra.git
cd Vaultra

# 2. Configure environment credentials (.env)
cp .env.example .env
# Fill in Zerodha user IDs, passwords, and Base32 TOTP secrets

# 3. Launch one-command development workstation
./start.sh

# 4. Compile and sync mobile applications
cd frontend
npm run cap:build   # Syncs web assets to iOS & Android containers
npm run cap:apk     # Compiles standalone Android APK (MultiTrader-debug.apk)
```

---

### 12.5 Technical Glossary of Institutional Terms

* **Algorithmic Apportionment**: Mathematical distribution of a master order quantity across multiple portfolios according to predefined risk capital weights.
* **Basis Spread**: The price difference between a futures contract and its underlying spot asset.
* **Break of Structure (BOS)**: A technical price action event where price closes beyond a prior major swing high or low, confirming trend continuation.
* **Fair Value Gap (FVG)**: A 3-candle price pattern where the range between candle 1 and candle 3 leaves an unfilled liquidity pocket.
* **Fernet Symmetric Cryptography**: An authenticated cryptography standard that uses 128-bit AES in CBC mode with PKCS7 padding and HMAC-SHA256.
* **Hamilton Method**: A largest-remainder proportional representation algorithm that guarantees exact discrete lot distribution with zero lost shares.
* **Herfindahl-Hirschman Index (HHI)**: A statistical measure of market and portfolio concentration calculated by summing the squares of individual holding weights.
* **Max Pain Strike**: The options strike price at which the total dollar value of expiring options expires worthless, minimizing payouts for option underwriters.
* **Order Block (OB)**: The specific candlestick representing institutional order accumulation immediately preceding a sharp displacement move.
* **PBKDF2**: Password-Based Key Derivation Function 2 applying 100,000 iterations of HMAC-SHA256 to produce cryptographic keys from secret passphrases.
* **Put-Call Ratio (PCR)**: The ratio of total traded put option open interest to call option open interest, used as a contrarian sentiment indicator.
* **Walk-Forward Efficiency (WFE)**: The ratio of out-of-sample annualized return to in-sample annualized return during walk-forward quantitative testing.
"""

with open(OUTPUT_MD, 'w', encoding='utf-8') as f:
    f.write(MD_CONTENT)

print(f"Successfully generated expanded Markdown manual ({len(MD_CONTENT.splitlines())} lines): {OUTPUT_MD}")
