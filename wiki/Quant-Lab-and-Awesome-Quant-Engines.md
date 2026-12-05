# Quant Lab & Awesome-Quant Institutional Engines

Vaultra's **Research Hub (`/lab/*`)** replaces naive retail technical indicators with institutional mathematical libraries running on Python 3.14, integrating `heysanjeevv/market-lab` (`515` daily equity backfills over 5 years, `501` Nifty-500 classifications) and a complete `awesome-quant` statistical stack.

---

## 🧭 End-to-End Quantitative Pipeline

```mermaid
flowchart LR
    Data["5Y Market-Lab Bars (515 Symbols)\n+ Polars PIT Corporate Action Audit\n+ XBOM Exchange Calendar"] --> Features["Causal Feature Matrix & Regimes\nta · talipp O(1)\nMarkov + GJR-GARCH(1,1,1)-t"]
    Features --> Models["Strategy & Pricing Models\n27 Backtest Presets · 12 Production Algos\nBlack-76 Vollib · SABR & SVI · Kalman & Johansen"]
    Models --> Validation["Anti-Overfitting Gates\n8-Test Battery (CPCV/PBO + Romano-Wolf)\nPurged-CV Triple-Barrier Meta-Labeling"]
    Validation --> Allocation["Risk-Parity Sizing & Execution\nLedoit-Wolf HRP / NCO / Min-CVaR\n7-Agent Consensus + Quant Gate"]
```

---

## 1. Derivatives Volatility Surface & Strategy Builder

* **Black-76 Forward Pricing & Vollib IV (`quant_analytics.py`)**: Extracts arbitrage-free synthetic forward $F_T = K + e^{rT}(C_{\text{mid}} - P_{\text{mid}})$ from ATM call/put pairs and solves exact market IVs via `vollib` using `exchange-calendars` (`XBOM`) session time-to-expiry. Failed solves report explicit nulls instead of synthetic constants.
* **Dual Parametric Smile (`OptionsMatrix.tsx`)**:
  * **Hagan 2002 Lognormal SABR (`pysabr`)**: Fits $(\alpha, \rho, \nu)$ to model skew slope and wing curvature.
  * **Gatheral SVI (`scipy.optimize.least_squares`)**: Fits raw SVI total implied variance $w(k) = a + b\{\rho(k - m) + \sqrt{(k - m)^2 + \sigma^2}\}$.
  * **Dealer Walls & Expected Move**: Aggregates Call vs. Put Gamma Exposure (GEX Cr), Net Vanna Exposure (`net_vanna_cr`), Expected Move points, and Max Pain strike.
* **Strategy Builder Fill Realism & 2nd-Order Greeks (`DerivativesStrategyBuilder.tsx`)**:
  * **Fill Modes**: `cross_spread` (Buy@Ask / Sell@Bid), `patient_limit`, and `mid`, showing bid/ask Spread EV alongside `DalalStreetChargesEngine` statutory drag.
  * **Second-Order Greeks & Taylor P&L Attribution**: Displays portfolio **Delta ($\Delta$)**, **Gamma ($\Gamma$)**, **Theta ($\Theta$)**, **Vega ($\nu$)**, **Vanna ($\partial \Delta / \partial \sigma$)**, **Volga ($\partial \nu / \partial \sigma$)**, and **Charm ($\partial \Delta / \partial t$)** decomposed across spot/volatility shock scenarios.

---

## 2. Portfolio Optimization, Volatility Targeting & Statistical Pairs

* **Ledoit-Wolf Shrinkage + HRP / NCO / Min-CVaR (`PyPortfolioOpt`, `scikit-learn`, `scipy`)**:
  * Used across **12 Algos Portfolio (`/lab/algos/allocation`)** (`GET /api/algos/hrp-allocation`) and **Family Rebalance Optimizer (`/portfolio/rebalance`)** (`POST /api/wealth/hrp-optimize`).
  * Reports Diversification Ratio (`diversification_ratio`), Current vs. Optimal Weight %, Drift Delta %, and Marginal Risk Contribution %.
* **Asymmetric Volatility Targeting (`arch` GJR-GARCH(1,1,1)-t, `markov_regime.py`)**: Fits Student-$t$ GJR-GARCH conditional volatility to Indian equity regimes, scaling Fractional Kelly leverage (`vol_scalar`, `recommended_pct`) down smoothly when downside volatility clusters.
* **Kalman Dynamic $\beta_t$ & 3-Leg Johansen Baskets (`statsmodels`, `pair_trading.py`, `/lab/pairs`)**:
  * Replaces static OLS ratios with an AIC-selected Augmented Dickey-Fuller (`autolag='AIC'`) test + recursive 2-state Kalman smoother (`kalman_beta`, `kalman_zscore`, `beta_drift_pct`).
  * Evaluates 3-stock sector triplets (Banking, IT, Metals, Energy) using Johansen Trace cointegration eigenvalues (`coint_johansen`).

---

## 3. 27-Model Backtest Engine & 8-Test Institutional Robustness Battery

### Strategy Catalog (27 Presets via `GET /api/backtest/preset-strategies`)
* **16 Core & Classical Quant Systems**: `sma_cross`, `ema_cross`, `rsi`, `macd`, `bollinger`, `supertrend`, `donchian`, `dual_momentum`, `connors_rsi2`, `keltner_squeeze`, `weinstein_stage`, `darvas_box`, `chandelier_trend`, `sda2`, `double_momentum`, `kama_trend`.
* **11 Market-Lab Vectorized Swing/Intraday Systems**: `pocket_pivot`, `vcp_break`, `rs_leader`, `pullback_20ema`, `rsi2_dip`, `three_down_uptrend`, `nr7_break`, `inside_day_break`, `orb15`, `cpr_break`, `vwap_reclaim`.

### 8-Test Robustness Battery (`POST /api/backtest/robustness`)
1. **Monte Carlo Bootstrap (1,000 Runs)** — Requires 5th-percentile return $> 0\%$.
2. **OHLC Price Noise Stress ($\pm 0.15\%$)** — Requires $\ge 70\%$ of 20 perturbed trajectories profitable.
3. **Parameter Neighbor Plateau** — Requires $\ge 80\%$ adjacent parameters profitable.
4. **Execution Delay Resilience (+1 / +2 Bar)** — Verifies fills survive real execution lag.
5. **Cross-Symbol NSE Peer Validation** — Validates signal generalization across NIFTY peers (`RELIANCE`, `HDFCBANK`, `INFY`, `TCS`, `SBIN`, `ICICIBANK`).
6. **Rolling Multi-Period Stability** — Requires $\ge 70\%$ historical windows profitable.
7. **CPCV & Probability of Backtest Overfitting ($\binom{6}{3}=20$ Purged Folds)** — Checks $\text{PBO} < 50\%$ and positive median OOS Sharpe.
8. **Romano-Wolf Stepdown & Rulelint Causal Audit** — Bootstrap multiple-testing $p$-value ($\le 0.15$) + prefix-truncation lookahead detector (`0` leakage mismatches), exposed alongside standalone `POST /api/backtest/audit`.

### Purged-CV Triple-Barrier Meta-Labeler (`POST /api/backtest/meta-label`)
Evaluates primary trade entries with `+2R` profit-taking, `-1R` stop-loss, and `15-bar` vertical timeout labels under strictly embargoed Purged K-Fold logistic calibration on causal bar-$t$ features (`volume_ratio`, `er10`, `vwap_dist_pct`, `atr_pct`, `rsi14`, `roc20_pct`, `range_compression`), mapping predicted probability $P(\text{Hit 2R before SL})$ into a $0.25\times\text{–}1.50\times$ Kelly bet multiplier.

---

## 4. 7-Agent Consensus, Global Timezones, Trap Shield & Second Brain

* **7-Agent Investment Committee (`/lab/signals`)**: Evaluates each candidate through `Scout` -> `Technical Analyst` -> `L2 Orderflow` -> `Risk Manager` -> `Execution Officer` -> `Journaler` -> `Portfolio Manager` across 5 NSE sector desks (`POST /api/ai/scan-desks`).
* **Global Timezone Macro Lead-Lag (`/lab/timezone`)**: Correlates live overnight US (`^GSPC`, `^IXIC`), Europe (`^GDAXI`, `^FTSE`), Asia (`^N225`, `^HSI`), USD/INR, WTI Crude, and Gold moves with NSE sector betas.
* **Trap Shield Governance Audit (`GET /api/market-intel/safety-check/{symbol}`)**: Checks 20-day average traded value (`₹ Cr`), ownership structure, D/E, Free Cash Flow, and overnight circuit shocks.
* **Closed-Loop Strategy Second Brain (`/lab/brain`)**: Markdown research notebook tracking strategy hypotheses, trade post-mortems, and survival-edge metrics (`backend/data/strategy_brain.json`).

---

## 5. Desk-Grade Risk Validation, RMT Denoising & Derivatives Explainability

* **Volatility Surfaces & Option Chain Sanity (`OptionsMatrix`)**: Analytical Gatheral **Dupire Local Volatility** derived from calibrated SVI slices alongside Hagan SABR fits, plus live **Put–Call Parity** checks and fast $0.4 \cdot \sigma\sqrt{T} S$ / $0.8 \cdot \sigma\sqrt{T} S$ ATM structural benchmarks.
* **Stepped Greek P&L Explain Bridge & Discrete Hedging (`DerivativesStrategyBuilder`)**: Floating cumulative Taylor attribution waterfall ($\Delta \to \Gamma \to \Theta \to \nu \to \text{Vanna/Volga} \to \text{Residual} \to \text{Total MTM}$), ruled graph-paper payoff plot, Daily Gamma–Theta Breakeven ($\sqrt{2|\Theta|/|\Gamma|}$), discrete rebalance optimizer balancing $1/\sqrt{N}$ error vs Indian STT/fees, and BS assumption breakdown pills.
* **Statistical VaR Backtest, RMT Eigenvalues & Variance Drag (`RiskCenter`, `/api/portfolio/risk/quant-diagnostics`)**: **Kupiec POF** and **Christoffersen** conditional-coverage VaR(95%/99%) backtests over live equity returns, live Underwater Drawdown curve, **Marchenko–Pastur RMT** eigenvalue spectrum filtering (`lambda+`), compounding variance drag ($-\frac{1}{2}\sigma^2$) analysis, and G-Sec bullet vs barbell convexity comparator (`/api/portfolio/risk/bond-convexity`).
