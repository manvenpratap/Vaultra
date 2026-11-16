# MultiTrader · Claude Trading Skills India Integration Blueprint
## Dalal Street Sector Rotation (RRG), Market Breadth, Froth Valuation, Statistical Pairs & 2026 Broker Economics

> **Document Version**: 2.0.0 · Authoritative Architectural Blueprint & Implementation Specification  
> **Source Framework**: [`Shubhamkumartrichy/claude-trading-skills-india`](https://github.com/Shubhamkumartrichy/claude-trading-skills-india) (35 skills · 22 zero-dependency standard-library Python calculators)  
> **Target Platform**: MultiTrader (Vaultra) · FastAPI ASGI Backend + React 18 TypeScript Frontend  
> **Jurisdiction**: India (NSE / BSE / NIFTY 50 / BANK NIFTY / NIFTY 500 / F&O Underlyings)  
> **Regulatory Baseline**: SEBI 2026 Regulations (April 2026 STT hike, Tuesday expiries, F&O ban, 100% digital turnover audit)

---

## 1. Executive Summary & Context

MultiTrader's initial integration phase successfully established:
- **Phase 1**: O'Neil Nifty 50 Distribution Day & Follow-Through Day (FTD) tracking + FII/DII Net Flow & F&O Participant OI Long/Short ratio.
- **Phase 2**: Minervini Stage 2 Volatility Contraction Pattern (VCP) + Stockbee Episodic Pivots & 4% Momentum Bursts.
- **Phase 3**: Vaultra Dynamic Exposure Coach + 5-Family-Vault Drawdown Circuit Breakers (-2.0% daily limit, 24h loss lockout) + ATR-anchored Fixed Fractional Position Sizer.

[`Shubhamkumartrichy/claude-trading-skills-india`](https://github.com/Shubhamkumartrichy/claude-trading-skills-india) provides a tailored, **India-native quantitative toolkit** containing **35 skills and 22 tested calculators** built entirely in standard-library Python with zero external API fees. It accounts for real Dalal Street mechanics that generic trading tools get wrong:
1. **April 2026 STT Hike**: Exact post-hike statutory schedules (Futures 0.02%, Options 0.1% on premium) and breakeven point calculations across Zerodha, Groww, Angel One, Upstox, and Dhan.
2. **Holiday-Adjusted Tuesday Expiries**: Automatic shifting for weekly Nifty/FinNifty expiries across statutory exchange holidays.
3. **Relative Rotation Graphs (RRG)**: True J-Ratio (RS-Ratio) and J-Momentum tracking across 12 NSE Sectoral Indices against Nifty 50, revealing institutional sector leadership and cyclical vs defensive capital tilts.
4. **Market Breadth & Health Score (0–100)**: Multi-DMA breadth (% above 20/50/200 DMA), McClellan Oscillator & Summation Index, Zweig Breadth Thrust, and A/D Line vs Index divergence detection.
5. **Macro Valuation & Froth Meter**: Nifty P/E & P/B percentiles (post-March 2021 consolidated earnings basis), Yield Gap vs 10-year G-Sec (BEER ratio), and Buffett Indicator (Market Cap to GDP).
6. **Statistical Pair Trading**: Engle-Granger cointegration, hedge ratios ($\beta$), Ornstein-Uhlenbeck mean-reversion half-life, and live Z-score spread trading for NSE stock futures.
7. **Exhaustion Reversals & Climax Tops/Bottoms**: Detection of parabolic volume blow-offs, washout capitulation springs, and post-results news reaction failures.

---

## 2. Component Mapping & Architecture Matrix

```mermaid
flowchart TD
    subgraph CTSI["Claude Trading Skills India (35 Skills)"]
        S1["sector-rotation\n(RRG Quadrants & Cyclical Tilt)"]
        S2["market-breadth\n(McClellan, Zweig Thrust, A/D)"]
        S3["market-valuation\n(P/E Percentile, Yield Gap, Froth)"]
        S4["pair-trading\n(Engle-Granger, OU Half-life, Z-score)"]
        S5["exhaustion-reversal\n(Blow-off Climax, Washout Bottom)"]
        S6["trading-costs\n(April 2026 STT, 5-Broker Breakeven)"]
        S7["event-calendar\n(Holiday Expiries, RBI MPC, Earnings)"]
    end

    subgraph Core["MultiTrader Core Architecture"]
        B1["NSESectorRotationEngine\n(backend/orchestrator/sector_rotation.py)"]
        B2["NSEMarketBreadthEngine\n(backend/orchestrator/market_breadth.py)"]
        B3["NiftyFrothValuationEngine\n(backend/orchestrator/market_valuation.py)"]
        B4["NSEPairTradingEngine\n(backend/orchestrator/pair_trading.py)"]
        B5["ExhaustionReversalEngine\n(backend/orchestrator/exhaustion_reversal.py)"]
        B6["DalalStreetChargesEngine\n(backend/orchestrator/statutory_costs.py)"]
        B7["NSEEventCalendarEngine\n(backend/orchestrator/event_calendar.py)"]
    end

    subgraph UI["Vaultra Frontend (React 18 + TS)"]
        U1["Sector Rotation RRG Radar\n(QuantLab.tsx / Cockpit)"]
        U2["Market Breadth Gauge & McClellan\n(Header & Dashboard)"]
        U3["Froth & Yield Gap Meter\n(RiskCenter.tsx)"]
        U4["Statistical Pair Trading Console\n(QuantLab.tsx)"]
        U5["Exhaustion & Climax Screener\n(AlphaScreeners.tsx)"]
        U6["5-Broker Fee & Breakeven Estimator\n(OrderForm.tsx)"]
        U7["NSE Expiry & Macro Event Bar\n(Dashboard.tsx)"]
    end

    S1 --> B1 --> U1
    S2 --> B2 --> U2
    S3 --> B3 --> U3
    S4 --> B4 --> U4
    S5 --> B5 --> U5
    S6 --> B6 --> U6
    S7 --> B7 --> U7
```

---

## 3. Phased Implementation Roadmap

### Phase 4: Dalal Street Macro & Sector Radar (RRG Rotation + Market Breadth + Froth Valuation)

#### 4.1 NSE Sector Rotation & RRG Engine (`sector_rotation.py`)
- **Mathematical Specification**:
  - Compares 12 NSE sectoral indices against NIFTY 50 (`^NSEI`):
    - `^NSEBANK` (Nifty Bank), `^CNXIT` (Nifty IT), `^CNXAUTO` (Nifty Auto), `^CNXPHARMA` (Nifty Pharma), `^CNXFMCG` (Nifty FMCG), `^CNXMETAL` (Nifty Metal), `^CNXREALTY` (Nifty Realty), `^CNXENERGY` (Nifty Energy), `^CNXINFRA` (Nifty Infra), `^CNXPSUBANK` (Nifty PSU Bank), `NIFTY_FIN_SERVICE.NS` (Fin Services), `NIFTY_PVT_BANK.NS` (Private Bank).
  - Relative Strength ($RS$):
    $$RS_t = \frac{\text{Sector Close}_t}{\text{NIFTY 50 Close}_t} \times 100$$
  - RS-Ratio ($J_{\text{Ratio}}$): 10-week moving average of $RS_t$ normalized by its standard deviation around 100.
  - RS-Momentum ($J_{\text{Momentum}}$): Rate of change of $J_{\text{Ratio}}$ over 10 weeks normalized around 100.
  - **4 RRG Quadrants**:
    - **Leading** ($J_{\text{Ratio}} \ge 100$, $J_{\text{Momentum}} \ge 100$): Strong relative strength and accelerating.
    - **Weakening** ($J_{\text{Ratio}} \ge 100$, $J_{\text{Momentum}} < 100$): Outperforming benchmark, but losing momentum.
    - **Lagging** ($J_{\text{Ratio}} < 100$, $J_{\text{Momentum}} < 100$): Underperforming benchmark and decelerating.
    - **Improving** ($J_{\text{Ratio}} < 100$, $J_{\text{Momentum}} \ge 100$): Lagging benchmark, but bottoming and accelerating upward.
  - **Cyclical vs Defensive Tilt**:
    - Cyclicals: Auto, Metal, Realty, PSU Bank, Infra.
    - Defensives: IT, Pharma, FMCG, Healthcare.
    - Tilt Score (-100 to +100): Positive indicates risk-on institutional money flow; negative indicates capital flight into defensives.

#### 4.2 NSE Market Breadth Health Engine (`market_breadth.py`)
- **Mathematical Specification**:
  - Evaluates the Nifty 500 universe across 4 core dimensions:
    1. **Multi-DMA Participation**:
       - $\% > 20\text{ DMA}$ (Weight: 20%)
       - $\% > 50\text{ DMA}$ (Weight: 40%)
       - $\% > 200\text{ DMA}$ (Weight: 40%)
    2. **52-Week Highs vs Lows ($H/L$ Ratio)**:
       - 10-day rolling sum of New 52-Week Highs vs New 52-Week Lows.
    3. **McClellan Oscillator & Summation Index**:
       $$\text{Net Advances } (NA_t) = \text{Advances}_t - \text{Declines}_t$$
       $$R_t = \frac{NA_t}{\text{Advances}_t + \text{Declines}_t}$$
       $$\text{Fast EMA} = \text{EMA}_{19}(R_t), \quad \text{Slow EMA} = \text{EMA}_{39}(R_t)$$
       $$\text{McClellan Oscillator} = (\text{Fast EMA} - \text{Slow EMA}) \times 1000$$
       $$\text{McClellan Summation Index} = \sum \text{McClellan Oscillator}$$
    4. **Zweig Breadth Thrust Detector**:
       - 10-day EMA of $\frac{\text{Advances}}{\text{Advances} + \text{Declines}}$ surging from $< 0.40$ to $> 0.615$ within 10 trading sessions. Confirms powerful institutional accumulation off bear market bottoms.
    5. **A/D vs Index Divergence**:
       - Warns when Nifty 50 makes a higher high over a 20-session window while the Cumulative Advance/Decline Line makes a lower high (internal distribution).
  - **Composite Breadth Health Score (0–100)**:
    - $\ge 75$: Robust broad market expansion (Greed/Offense safe).
    - $50 - 74$: Selective rally (Stick to high-RS leaders).
    - $30 - 49$: Narrowing rally (Warning: few mega-caps masking breadth breakdown).
    - $< 30$: Severe market breadth deterioration (Defensive mode).

#### 4.3 Nifty Froth & Macro Valuation Meter (`market_valuation.py`)
- **Mathematical Specification**:
  - **P/E & P/B Percentile**:
    - Evaluates Nifty 50 Trailing P/E against historical distribution post-March 31, 2021 (when NSE transitioned to consolidated earnings basis).
    - Percentile ranks: Cheap ($<25$th), Fair ($25$th–$75$th), Expensive ($75$th–$90$th), Frothy/Bubble ($>90$th).
  - **Bond-Equity Earnings Yield Ratio (BEER / Yield Gap)**:
    $$\text{Earnings Yield} = \frac{100}{\text{Nifty P/E}}$$
    $$\text{Yield Gap} = \text{India 10Y G-Sec Yield} - \text{Earnings Yield}$$
    - When 10Y G-Sec yield (e.g. 6.8%) significantly exceeds Nifty Earnings Yield (e.g. 4.3% at P/E 23.2), the Yield Gap is $+2.5\%$, indicating equity risk premium is compressed.
  - **Buffett Indicator (Market Cap to GDP)**:
    $$\text{Ratio} = \frac{\text{NSE Total Listed Market Capitalisation (₹ Lakh Cr)}}{\text{Nominal India GDP (₹ Lakh Cr)}} \times 100$$
    - Normal Indian range: $75\% - 100\%$ (Fair), $>120\%$ (Frothy/Overheated).
  - **0–100 Composite Froth Score**: Synthesizes valuation percentile, yield gap, Buffett indicator, and India VIX to determine if the macro backdrop is ripe for a correction.

---

### Phase 5: Statistical Arbitrage & Climax Exhaustion

#### 5.1 NSE Statistical Pair Trading Engine (`pair_trading.py`)
- **Mathematical Specification**:
  - Focuses on liquid NSE same-sector pairs:
    - Banks: `HDFCBANK` ↔ `ICICIBANK`, `SBIN` ↔ `BANKBARODA`, `KOTAKBANK` ↔ `AXISBANK`
    - IT: `TCS` ↔ `INFY`, `WIPRO` ↔ `HCLTECH`
    - Metals: `TATASTEEL` ↔ `JSWSTEEL`, `HINDALCO` ↔ `VEDL`
    - Energy/Auto: `RELIANCE` ↔ `ONGC`, `TATAMOTORS` ↔ `M&M`
  - **Engle-Granger Two-Step Cointegration Test**:
    1. Regress $\ln(P_A) = \alpha + \beta \ln(P_B) + \epsilon_t$ via Ordinary Least Squares (OLS) to estimate hedge ratio $\beta$.
    2. Augmented Dickey-Fuller (ADF) unit-root test on residuals $\epsilon_t$. Pair is cointegrated if $p\text{-value} < 0.05$.
  - **Ornstein-Uhlenbeck Mean-Reversion Half-Life ($\tau$)**:
    $$\Delta \epsilon_t = -\theta \epsilon_{t-1} + u_t, \quad \tau = \frac{\ln(2)}{\theta}$$
    - Filters out pairs where half-life is too short ($< 3$ days, noise) or too long ($> 30$ days, sluggish capital drag).
  - **Z-Score Spread Rules**:
    $$Z_t = \frac{\epsilon_t - \mu_\epsilon}{\sigma_\epsilon}$$
    - Entry: $|Z_t| \ge 2.0$ (Long spread if $Z \le -2.0$, Short spread if $Z \ge +2.0$).
    - Exit: $|Z_t| \le 0.5$ (Mean reversion target reached).
    - Hard Stop: $|Z_t| \ge 3.5$ or time stop at $2 \times \tau$ sessions.
  - **NSE F&O Execution Sizing**:
    - Calculates whole-lot stock futures quantities matching hedge ratio $\beta$.
    - Checks margin requirements and SEBI F&O Ban List (MWPL $> 95\%$).

#### 5.2 Exhaustion Reversals & Climax Screener (`exhaustion_reversal.py`)
- **Mathematical Specification**:
  - **Parabolic Buying Climax (Top Exhaustion)**:
    - Price distance from 20-EMA $> 3.5 \times \text{ATR}_{14}$.
    - Volume surge: Day volume $\ge 3.0\times$ 50-DMA with an upper shadow $\ge 40\%$ of day range (shooting star / rejection) or gap-up closing red.
    - Climax Score (0–100): Signals high odds of a sharp mean-reversion pullback.
  - **Washout Capitulation Bottoms**:
    - Price drops to new 20-day low with massive volume ($\ge 2.5\times$ 50-DMA).
    - Intraday rebound: Closes in the upper 40% of the day's range with a long lower shadow (hammer / spring).
    - Signals seller exhaustion and institutional absorption.
  - **Post-Earnings Reaction Failures**:
    - Gap-up on earnings that fails within 30 minutes and breaks below the opening candle low, signalling "sell-the-news" institutional distribution.

---

### Phase 6: 2026 Dalal Street Trading Costs & Event Risk Calendar

#### 6.1 Post-April 2026 Exact Indian Broker Charges & Breakeven Engine (`statutory_costs.py`)
- **Statutory Charges Schedules (Budget 2024 & April 2026 SEBI Rules)**:
  - **Securities Transaction Tax (STT)**:
    - Equity Delivery: 0.1% on buy and sell.
    - Equity Intraday: 0.025% on sell only.
    - Equity Futures: **0.02% on sell** (increased from 0.0125% in Oct 2024 / April 2026).
    - Equity Options: **0.1% on sell premium** (increased from 0.0625%).
  - **Exchange Turnover Charges**: NSE 0.00297%, BSE 0.00375%.
  - **SEBI Turnover Charges**: ₹10 per Crore (0.0001%).
  - **Stamp Duty**: Delivery 0.015%, Intraday 0.003%, Futures 0.002%, Options 0.003% (on buy only).
  - **GST**: Flat 18% on (Brokerage + Exchange Charges + SEBI Turnover Fee).
  - **Depository Participant (DP) Charges**: ₹13.50 to ₹20 + 18% GST per delivery sell leg.
- **5-Broker Comparison & Breakeven Ticks**:
  - Compares Zerodha, Groww, Angel One, Upstox, and Dhan side-by-side.
  - Calculates the exact tick breakeven: minimum points an instrument must move to cover all costs and net zero loss.

#### 6.2 NSE Event Risk & Holiday-Adjusted Expiry Calendar (`event_calendar.py`)
- **Key Capabilities**:
  - **Dynamic Expiry Shifting**: Automatically shifts Nifty weeklies/monthlies from Tuesday to the preceding Monday/trading session when a statutory exchange holiday falls on Tuesday.
  - **High-Impact Macro Event Countdown**:
    - RBI Monetary Policy Committee (MPC) bi-monthly repo rate decisions.
    - US Federal Reserve FOMC rate decisions.
    - Ministry of Statistics Indian CPI & WPI releases.
  - **Holding-Window Earnings Collision Warning**:
    - Flags when a planned multi-day swing trade has an announced Q1/Q2/Q3/Q4 results board meeting scheduled within the anticipated holding window.

---

## 4. API & Data Contract Architecture

```
GET /api/market-intel/sector-rotation
Response: {
  as_of_date: string,
  benchmark: "^NSEI",
  cyclical_vs_defensive_tilt: number, // -100 to +100
  tilt_label: "CYCLICAL_LEADERSHIP" | "DEFENSIVE_FLIGHT" | "NEUTRAL",
  sectors: [
    {
      sector: string,
      ticker: string,
      group: "cyclical" | "defensive" | "financial",
      current_price: number,
      change_pct: number,
      rs_ratio: number, // normalized around 100
      rs_momentum: number, // normalized around 100
      quadrant: "LEADING" | "WEAKENING" | "LAGGING" | "IMPROVING",
      dma50_distance_pct: number,
      dma200_distance_pct: number,
      trail_history: Array<{ rs_ratio: number, rs_momentum: number, date: string }>
    }
  ]
}

GET /api/market-intel/market-breadth
Response: {
  as_of_date: string,
  breadth_health_score: number, // 0 to 100
  status: "EXPANSIVE" | "SELECTIVE" | "NARROW" | "DETERIORATING",
  pct_above_20dma: number,
  pct_above_50dma: number,
  pct_above_200dma: number,
  new_highs_count: number,
  new_lows_count: number,
  mcclellan_oscillator: number,
  mcclellan_summation_index: number,
  zweig_breadth_thrust_active: boolean,
  ad_divergence_detected: boolean,
  divergence_warning: string | null
}

GET /api/market-intel/valuation-froth
Response: {
  as_of_date: string,
  froth_score: number, // 0 to 100
  market_phase: "ACCUMULATION_VALUE" | "FAIR_VALUATION" | "MODERATE_FROTH" | "EUPHORIA_BUBBLE",
  nifty_pe: number,
  nifty_pe_percentile_10y: number,
  nifty_pb: number,
  gsec_10y_yield: number,
  earnings_yield: number,
  yield_gap_beer: number,
  buffett_indicator_pct: number,
  actionable_macro_posture: string
}

GET /api/market-intel/pairs
Response: {
  count: number,
  pairs: [
    {
      stock_a: string,
      stock_b: string,
      sector: string,
      is_cointegrated: boolean,
      p_value: number,
      hedge_ratio_beta: number,
      half_life_days: number,
      current_zscore: number,
      signal: "LONG_SPREAD" | "SHORT_SPREAD" | "NEUTRAL" | "STOP_LOSS",
      recommended_action: string,
      stock_a_futures_lot: number,
      stock_b_futures_lot: number
    }
  ]
}

POST /api/market-intel/calculator/charges
Request: { segment: "delivery" | "intraday" | "futures" | "options", buy_price: number, sell_price: number, qty: number, broker?: "zerodha" | "groww" | "angelone" | "upstox" | "dhan" | "all" }
Response: {
  brokers: Record<string, {
    brokerage: number,
    stt: number,
    exchange_charges: number,
    sebi_charges: number,
    stamp_duty: number,
    gst: number,
    dp_charges: number,
    total_charges: number,
    breakeven_points: number,
    net_pnl: number
  }>,
  cheapest_broker: string
}
```

---

## 5. UI Integration in MultiTrader (Vaultra)

1. **QuantLab RRG Sector Radar**:
   - Visual 4-quadrant interactive scatter plot (Leading, Weakening, Lagging, Improving) tracking sector indices with 5-session directional momentum trails.
   - Cyclical vs Defensive capital tilt indicator informing swing strategy selection.
2. **Ambient Market Breadth & Froth Header Pill**:
   - Navigation strip badge: `[BREADTH: 78/100 (HEALTHY)]` and `[FROTH: 42/100 (FAIR)]`.
3. **Statistical Pairs Trading Console**:
   - Live Z-Score spread cards with 1-click execution generating balanced two-leg order instructions.
4. **OrderForm 5-Broker Fee & Breakeven Estimator**:
   - Displays exact post-April 2026 STT and tick breakeven before confirming any order.
5. **Event Risk & Expiry Strip**:
   - Ambient banner warning of Tuesday holiday-shifted expiries and RBI/FOMC meetings.

---

## 6. Implementation Deliverables & Verification Checklist

- [ ] **Phase 4.1**: `backend/orchestrator/sector_rotation.py` (`NSESectorRotationEngine`)
- [ ] **Phase 4.2**: `backend/orchestrator/market_breadth.py` (`NSEMarketBreadthEngine`)
- [ ] **Phase 4.3**: `backend/orchestrator/market_valuation.py` (`NiftyFrothValuationEngine`)
- [ ] **Phase 5.1**: `backend/orchestrator/pair_trading.py` (`NSEPairTradingEngine`)
- [ ] **Phase 5.2**: `backend/orchestrator/exhaustion_reversal.py` (`ExhaustionReversalEngine`)
- [ ] **Phase 6.1**: Enhanced `backend/orchestrator/statutory_costs.py` (`DalalStreetChargesEngine` 2026 STT rates)
- [ ] **Phase 6.2**: `backend/orchestrator/event_calendar.py` (`NSEEventCalendarEngine`)
- [ ] **API Router**: Wire all endpoints into `backend/api/market_intel.py`
- [ ] **Frontend Components**:
  - `frontend/src/components/SectorRotationRRG.tsx`
  - `frontend/src/components/MarketBreadthWidget.tsx`
  - `frontend/src/components/PairTradingConsole.tsx`
  - `frontend/src/components/BrokerChargesComparison.tsx`
- [ ] **Unit Tests**:
  - `backend/tests/test_sector_rotation.py`
  - `backend/tests/test_market_breadth.py`
  - `backend/tests/test_pair_trading.py`
  - `backend/tests/test_charges_2026.py`
- [ ] **Consolidated Test Run**: Integrated into `backend/tests/run_all.py`
- [ ] **Mandatory Invariants**: Clean `npm run build`, Git check-ins, Graphify graph update, and README update.
