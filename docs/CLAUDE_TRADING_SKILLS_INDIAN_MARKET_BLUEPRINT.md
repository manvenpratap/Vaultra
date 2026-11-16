# MultiTrader · Claude Trading Skills Integration Blueprint
## Institutional Market Regimes, FII/DII Flows, High-Alpha Momentum & Risk Sentinels for Indian Equities (NSE/BSE)

> **Document Version**: 1.0.0 · Authoritative System Design & Engineering Blueprint  
> **Source Framework**: [`tradermonty/claude-trading-skills`](https://github.com/tradermonty/claude-trading-skills)  
> **Target Platform**: MultiTrader (Vaultra) · FastAPI ASGI Backend + React 18 TypeScript Frontend  
> **Market Jurisdiction**: India (NSE / BSE / NIFTY 50 / BANK NIFTY / NIFTY 500)  

---

## 1. Executive Summary & Architectural Goals

The integration of `claude-trading-skills` into MultiTrader bridges the gap between **execution/tax accounting** and **institutional-grade alpha generation and risk budgeting**. 

While the original repository targets US equities with external paid APIs (FMP, FINVIZ, Alpaca), this blueprint refactors the core quantitative models to run on **zero-cost, native Indian market infrastructure**:
1. **Index Proxies**: Adapts William O'Neil (IBD) Distribution Day tracking and Follow-Through Day (FTD) bottom detection to **NIFTY 50 (`^NSEI`)** and **BANK NIFTY (`^NSEBANK`)**.
2. **Institutional Pulse**: Replaces SEC 13F filings with **NSE Daily FII/DII Net Cash flows** and **NSE Participant-Wise F&O Open Interest** (FII Index Futures Long/Short ratio).
3. **High-Alpha Screeners**: Ports Mark Minervini's **Volatility Contraction Pattern (VCP)** and Pradeep Bonde's (Stockbee) **Episodic Pivots (EP)** & **4% Momentum Bursts (MB)** for the **Nifty 500** universe using cached Upstox/Kite candles and Yahoo Finance (`.NS`).
4. **Family Risk Sentinels**: Integrates account-level **Drawdown Circuit Breakers** and **Exposure Coaching** directly into MultiTrader's 5-account Zerodha/Upstox family basket execution engine.

---

## 2. Component Mapping Matrix

```mermaid
flowchart LR
    subgraph CTS["Claude Trading Skills (US / Paid APIs)"]
        A1["ibd-distribution-day-monitor\n(SPY / QQQ via FMP)"]
        A2["ftd-detector\n(S&P 500 bottom confirmation)"]
        A3["institutional-flow-tracker\n(Form 13F & US Volume)"]
        A4["vcp-screener\n(S&P 500 Minervini VCP via FMP)"]
        A5["stockbee-episodic-pivot-analyzer\n(US Earnings/FDA Catalysts)"]
        A6["drawdown-circuit-breaker\n(Single-user YAML theses)"]
        A7["exposure-coach\n(General US Market Posture)"]
    end

    subgraph MultiTrader["MultiTrader Indian Market Architecture"]
        B1["NiftyRegimeEngine\n(Nifty 50 & Bank Nifty Distribution Days)"]
        B2["NiftyFTDEngine\n(NSE Follow-Through Day bottom confirmation)"]
        B3["FiiDiiFlowEngine\n(NSE Cash + F&O Participant OI Long/Short %)"]
        B4["IndianVCPScreener\n(Nifty 500 Stage 2 + T1-T4 Contraction Filter)"]
        B5["StockbeeIndianEPScreener\n(NSE Results Calendar + Circuit Gap/Volume Shock)"]
        B6["FamilyCircuitBreaker\n(5-Account Zerodha/Upstox Drawdown Guard)"]
        B7["VaultraExposureCoach\n(Dynamic Equity vs Cash allocation for 5 vaults)"]
    end

    A1 --> B1
    A2 --> B2
    A3 --> B3
    A4 --> B4
    A5 --> B5
    A6 --> B6
    A7 --> B7
```

---

## 3. Core Engine Specifications

### 3.1 Module 1: Indian Market Regime & Distribution Day Sentinel (`NiftyRegimeEngine`)

The Indian market follows institutional accumulation and distribution cycles. When institutions dump equities, rallies stall and swing trades fail.

#### A. Mathematical Logic
* **Index Monitored**: NIFTY 50 (`^NSEI`) and BANK NIFTY (`^NSEBANK`).
* **Distribution Day (DD) Trigger**:
  $$\text{Close}_t \le \text{Close}_{t-1} \times (1 - 0.002) \quad \text{AND} \quad \text{Volume}_t > \text{Volume}_{t-1}$$
  *(A daily drop of at least 0.2% on higher volume than the previous day).*
* **DD Invalidation / Removal**:
  1. **Time Expiration**: Automatically expires after **25 trading sessions** ($k > 25$).
  2. **Price Invalidation (5% Rule)**: If the index rallies $\ge 5\%$ above the DD close within 25 sessions.
* **Rolling Cluster Tracking**:
  - $d_5$: Distribution days in the last 5 trading days.
  - $d_{15}$: Distribution days in the last 15 trading days.
  - $d_{25}$: Distribution days in the last 25 trading days.

#### B. Market State Classification
| Market State | Distribution Day Criteria | Exposure Guidance |
| :--- | :--- | :--- |
| **Confirmed Uptrend** | $d_{25} \le 2$ AND Price > 50 SMA | **100% Exposure**: Aggressive breakout buys allowed. |
| **Uptrend Under Pressure** | $d_{25} \in [3, 4]$ OR ($d_{15} \ge 2$) | **50%–70% Exposure**: Raise trailing stops, no chasing. |
| **Market in Correction** | $d_{25} \ge 5$ OR $d_{15} \ge 4$ OR (Price < 50 SMA with $d_{25} \ge 4$) | **0%–30% Exposure**: Halt fresh breakouts; hold defensive cash/arbitrage. |
| **Rally Attempt** | Day 1 to Day 3 of attempted bounce off correction low | **0%–20% Exposure**: Wait for FTD confirmation. |

#### C. Follow-Through Day (FTD) Logic
When the market is in `Market in Correction`, look for Day 1 of a rally attempt (first day index closes positive after making a fresh low):
* **FTD Trigger**: On **Day 4 to Day 7+** of the rally attempt, NIFTY 50 rallies $\ge 1.25\%$ on volume higher than the previous day.
* Once triggered, the state switches to **Confirmed Uptrend**, unlocking fresh equity allocation.

---

### 3.2 Module 2: Institutional Flow & F&O Participant Sentiment Engine (`FiiDiiFlowEngine`)

In India, Foreign Institutional Investors (FIIs) and Domestic Institutional Investors (DIIs) drive structural market trends.

#### A. Data Ingestion (Zero Cost)
1. **Daily Cash Market Flow**: Scraped daily at 18:30 IST from NSE public records:
   - FII Gross Buy, Gross Sell, Net Purchase (₹ Crores).
   - DII Gross Buy, Gross Sell, Net Purchase (₹ Crores).
2. **NSE Participant-Wise F&O Open Interest**:
   - Extracted from NSE's daily Bhavcopy participant report (`fao_participant_oi_*.csv`).
   - Categories: `Client` (Retail), `DII`, `FII`, `Pro` (Proprietary Desks).
   - Key Metric: **FII Index Futures Long/Short Ratio**:
     $$\text{FII Long Ratio} = \frac{\text{FII Index Futures Long OI}}{\text{FII Index Futures Long OI} + \text{FII Index Futures Short OI}}$$

#### B. Sentiment Regimes
* **Extreme Institutional Bullishness**: FII Long Ratio $> 70\%$ + FII Net Cash positive for 3 consecutive days.
* **Neutral / Rangebound**: FII Long Ratio between $35\%$ and $65\%$.
* **Extreme Institutional Capitulation / Contrarian Bottom**: FII Long Ratio $< 20\%$ (Historical mean-reversion buy zone for Indian equities).
* **Extreme Institutional Overextension / Distribution**: FII Long Ratio $> 80\%$ with divergence from Nifty price.

---

### 3.3 Module 3: High-Alpha Indian Equity Screeners (`AlphaScreenerEngine`)

Adapting Minervini and Stockbee models for the **Nifty 500** universe:

#### A. Minervini Volatility Contraction Pattern (VCP)
```mermaid
flowchart TD
    Universe["Nifty 500 Universe\n(500 NSE Symbols)"] --> Stage2["1. Stage 2 Trend Template Gate"]
    Stage2 -->|Pass >= 85%| ContractionScan["2. VCP Contraction Detector\n(T1: 10-35%, T2: 5-15%, T3: 2-6%)"]
    ContractionScan -->|Valid Contraction| VolDryUp["3. Volume Dry-Up Test\n(Volume < 50-day SMA in final base)"]
    VolDryUp --> Pivot["4. Breakout Pivot Calculation\n(Entry price + Stop Loss at final pivot low)"]
    Pivot --> VCPWatch["Live VCP Screener Output\n(Pre-Breakout vs Breaking Out)"]
```

1. **Stage 2 Trend Template (Indian Adaptation)**:
   - Current Price > 150-day SMA and > 200-day SMA.
   - 150-day SMA > 200-day SMA.
   - 200-day SMA trending upward for at least 20 trading sessions.
   - Current Price > 50-day SMA.
   - Current Price within 25% of 52-week High.
   - Current Price at least 30% above 52-week Low.
2. **VCP Characteristics**:
   - Number of contractions: $2 \le N \le 4$.
   - Contraction depth decay: Each contraction $T_k$ is at least $25\%$ narrower than $T_{k-1}$ ($D_k \le 0.75 \times D_{k-1}$).
   - Volume dry-up: Final contraction must exhibit volume below the 50-day average.

#### B. Pradeep Bonde (Stockbee) Episodic Pivots (EP)
Designed to catch explosive Day 1 earnings announcements and promoter buying news:
1. **Price Catalyst**: Morning gap up $\ge 3\%$ on NSE.
2. **Volume Shock**: Intraday or daily projected volume $\ge 300\%$ of 50-day average volume ($V_t \ge 3 \times \overline{V}_{50}$).
3. **Price Range Expansion**: Daily range $\ge 1.5 \times \text{ATR}_{14}$.
4. **Close Location**: Stock closes in the top 25% of its daily range (strong accumulation).
5. **Actionable Day 1 Execution**: Entry on 1-minute to 5-minute opening range high breakout, Stop Loss pegged strictly at Day 1 Low.

#### C. Stockbee 4% Momentum Burst (MB) / 9-30 Setup
* Daily percentage gain $\ge 4.0\%$.
* Daily Volume $\ge 2.0 \times \text{SMA}_{50}(\text{Volume})$.
* Range consolidation: Preceded by 3 to 10 days of narrow, overlapping bars (coil).

---

### 3.4 Module 4: Family Risk Sentinel & Dynamic Exposure Coach

#### A. Account-Level Drawdown Circuit Breaker
Enforces automated self-discipline across the 5 family accounts:
* **Rule 1 (Max Daily Account Loss)**: If an account's realized + unrealized loss hits **2.0% of its capital** in a single day $\rightarrow$ Fresh entries locked until next trading session.
* **Rule 2 (Losing Streak Cooldown)**: 2 consecutive terminal losing swing trades in the same account $\rightarrow$ Mandates a **24-hour cooling off period**.
* **Rule 3 (Weekly / Monthly Drawdown Halts)**:
  - Weekly loss $> 5.0\%$ of account capital $\rightarrow$ Halted until next Monday.
  - Monthly loss $> 8.0\%$ of account capital $\rightarrow$ Halted until 1st of next month.

#### B. Dynamic Vault Exposure Coach
Calculates the aggregate capital allocation recommendation for the family desk:
$$\text{Max Equity Allocation} = \min(\text{Regime Exposure Ceiling}, \text{FII Flow Ceiling}) - \text{Drawdown Penalty}$$

| Regime State | Base Ceiling | FII F&O Adjustment | Final Family Equity Posture |
| :--- | :---: | :---: | :---: |
| **Confirmed Uptrend** | 100% | FII Long $> 60\%$ $\rightarrow$ 100% | **FULL RISK**: Aggressive swing trading permitted. |
| **Uptrend Under Pressure** | 60% | FII Long $< 40\%$ $\rightarrow$ 50% | **SELECTIVE**: Position sizing cut by 50%. |
| **Market in Correction** | 20% | Any FII ratio $\rightarrow$ 20% | **CAPITAL PRESERVATION**: Cash, Arbitrage, SIPs only. |
| **Rally Attempt** | 30% | FII Long $> 50\%$ $\rightarrow$ 35% | **PROBING**: Half-size pilot positions only. |

---

## 4. REST & WebSocket API Contract

### New Backend Endpoints (`backend/api/market_intel.py`)

| Endpoint | Method | Response Payload | Description |
| :--- | :---: | :--- | :--- |
| `/api/market/regime` | `GET` | `{ state: string, d5: int, d15: int, d25: int, ftd_status: object, exposure_ceiling: float }` | Returns current Nifty 50 regime, distribution count, and posture. |
| `/api/market/institutional-flow` | `GET` | `{ date: string, fii_cash_net: float, dii_cash_net: float, fii_long_ratio: float, sentiment: string }` | Returns latest FII/DII cash and participant F&O open interest. |
| `/api/screeners/vcp` | `GET` | `{ count: int, candidates: [ { symbol, score, contractions, pivot_price, stop_loss, rs_rank } ] }` | Runs or returns cached Minervini VCP screen on Nifty 500. |
| `/api/screeners/stockbee-ep` | `GET` | `{ count: int, candidates: [ { symbol, gap_pct, volume_shock_ratio, range_atr_ratio, day_low } ] }` | Returns Day 1 Episodic Pivot earnings candidates. |
| `/api/risk/exposure-coach` | `GET` | `{ global_posture: string, max_equity_pct: float, account_circuit_states: Record<id, object> }` | Synthesizes regime + flow into account-by-account sizing rules. |

---

## 5. UI / UX Layout & Integration Points

```mermaid
graph TD
    subgraph UI_Header["Top Navigation Header (Header.tsx)"]
        Badge["Market Regime Pill\n[CONFIRMED UPTREND // 2 DDs]"]
        FIIBadge["FII F&O Sentiment\n[FII LONG: 64% // BULLISH]"]
    end

    subgraph UI_Cockpit["Cockpit Dashboard (Dashboard.tsx)"]
        ExposureCard["Portfolio Exposure Coach Card\nRecommended Equity: 85% | Cash: 15%"]
        DrawdownStatus["Family Account Circuit Breakers\n(5/5 Accounts Safe & Armed)"]
    end

    subgraph UI_QuantLab["Quant Lab (QuantLab.tsx)"]
        TabVCP["Minervini VCP Screener Tab\n(Interactive Cards + Pivot Entry + 1-Click Quick Trade)"]
        TabEP["Stockbee Episodic Pivots Tab\n(Earnings Gaps + Volume Shock Highlights)"]
    end

    subgraph UI_Trading["Order Execution Terminal (Trading.tsx / OrderForm.tsx)"]
        PreFlightGate["Pre-Trade Discipline Gate\n(Checks account circuit breaker before basket dispatch)"]
    end
```

1. **Header Telemetry**:
   - Live badge displaying: `NIFTY: CONFIRMED UPTREND (1 DD)` or `NIFTY: UNDER PRESSURE (4 DDs)`.
   - FII Flow meter: `FII CASH: +₹2,140 Cr | FII LONG: 68%`.
2. **Quant Lab Expansion**:
   - New high-performance tabs in `QuantLab.tsx`:
     - **VCP Contraction Radar**: Shows stocks coiled near 52-week highs with contraction depth charts and pivot levels.
     - **Episodic Pivot Radar**: Highlights stocks breaking out on results day with 3x+ volume shocks.
3. **Execution Gate**:
   - In `OrderForm.tsx`, when the user selects a symbol to buy, the pre-flight check validates:
     1. Is the target account currently in a drawdown circuit breaker cooldown?
     2. Does the order size fit within the ATR-based position sizing limit?

---

## 6. Implementation Phasing

```mermaid
gantt
    title Implementation Execution Timeline
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Regimes & Flows
    Nifty Distribution Day Tracker (orchestrator/nifty_regime.py) :2026-11-17, 3d
    FII/DII Cash & F&O Open Interest Scraper (orchestrator/fii_dii_flow.py) :2026-11-20, 2d
    Market Regime Header Banner in Frontend :2026-11-22, 2d
    section Phase 2: Momentum Screeners
    Minervini VCP Algorithm for Nifty 500 :2026-11-24, 4d
    Stockbee Episodic Pivot & 4% Burst Scanner :2026-11-28, 3d
    Quant Lab Screener UI in Frontend :2026-12-01, 3d
    section Phase 3: Risk Sentinel & Sizing
    5-Account Drawdown Circuit Breaker in RiskManager :2026-12-04, 3d
    Exposure Coach & Pre-Trade Gate in OrderForm :2026-12-07, 3d
```

---

## 7. Verification & Testing Strategy

1. **Unit Tests (`tests/test_nifty_regime.py`)**:
   - Validate 25-day DD expiration logic and 5% invalidation with historical Nifty 50 OHLCV data.
   - Verify FTD detection triggers strictly between Day 4 and Day 7+ with volume expansion.
2. **Screener Accuracy Tests (`tests/test_vcp_screener.py`)**:
   - Verify Minervini Trend Template against known historical multi-bagger breakouts (e.g., TRENT, BEL, HAL, DIXON).
   - Test Stockbee EP scanner against quarterly earnings result days.
3. **Drawdown Sentinel Tests (`tests/test_circuit_breaker.py`)**:
   - Verify that simulated 2% daily account loss triggers immediate order dispatch block for the affected vault while keeping other family vaults operational.
