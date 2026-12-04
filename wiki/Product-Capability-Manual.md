# Product Capability Manual & API Reference Companion

> This guide mirrors the authoritative specification generated into **`docs/vaultra_product_capability_manual.md`** and **`docs/vaultra_product_capability_manual.docx`** (**v3.0.0**, December 2026).

---

## 1. Document Architecture (Parts 1–13)

1. **Part 1 — Executive Vision, 5-Hub Navigation (104 Routes) & 90 Domain Guides**
2. **Part 2 — Asynchronous Modular Monolith (19 Routers, 74 Orchestrators, Archify Blueprints & Python 3.14 Stack)**
3. **Part 3 — Quant Lab Cockpit, Black-76 SABR/SVI Vol Smile, Strategy Builder 2nd-Order Greeks & Kalman/Johansen Pairs**
4. **Part 4 — 12-Algo Portfolio, Ledoit-Wolf HRP, GJR-GARCH Kelly, Market-Lab 515 Stocks, 27 Backtest Models, 8-Test Battery & Meta-Labeling**
5. **Part 5 — Trading Terminal, L2 Microstructure (`VPIN` / Kyle's $\lambda$ / `CVD`), Spot Index Guard & 2026 Cost Engine**
6. **Part 6 — Multi-Broker Order Routing, Hamilton Apportionment & GTT Trailing Ratchet**
7. **Part 7 — Zero-Cloud Local Vault (`~/.omnitrader_key`), RFC-6238 TOTP & Upstox Static IP Recovery**
8. **Part 8 — Risk Center 8-Factor Attribution Matrix, Multi-Horizon Trajectory & Drawdown Circuit Breaker FSM**
9. **Part 9 — Family Portfolio Consolidation, Quantitative HRP/NCO/CVaR Rebalancer & 7-Tab Fund X-Ray**
10. **Part 10 — Multi-Vault Management, Capacitor 8.5 Android APK / iOS Simulator Bundles & QR Connect**
11. **Part 11 — 36-Module Statutory Tax Hub Across 5 Pillars & 4-Sheet Formula `.xlsx` Export**
12. **Part 12 — 7-Agent Consensus Committee, 5-Desk Scanner, Global Timezones, Trap Shield & Strategy Second Brain**
13. **Part 13 — Formal FSM Transition Tables, API Contracts, Troubleshooting Runbooks & Glossary**

---

## 2. Core REST & WebSocket Endpoints (Summary)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/portfolio/holdings` | Multi-vault equity & MF consolidated holdings |
| `POST` | `/api/orders/place` | Hamilton pro-rata multi-broker basket dispatch |
| `POST` | `/api/wealth/hrp-optimize` | Ledoit-Wolf HRP / NCO / Min-CVaR portfolio optimization |
| `GET` | `/api/market/depth/{symbol}` | 5-level depth + VPIN, Kyle's $\lambda$, CVD & `is_toxic_flow` |
| `GET` | `/api/derivatives/option-clock` | Black-76 Vollib IV, Hagan SABR & Gatheral SVI smile, GEX & Vanna walls |
| `POST` | `/api/derivatives/strategy-analyze` | Spread payoff with Fill Realism, statutory fees & 2nd-order Taylor Greeks |
| `GET` | `/api/market-intel/pairs` | AIC ADF, state-space Kalman $\beta_t$ & 3-leg Johansen Trace baskets |
| `GET` | `/api/market-intel/global-timezone` | Overnight US/Europe/Asia/Macro session lead-lag vs NSE sectors |
| `GET` | `/api/market-intel/safety-check/{symbol}` | Trap Shield ownership, liquidity turnover & shock audit |
| `GET/POST` | `/api/market-intel/strategy-brain` | Strategy Second Brain hypotheses & closed-loop post-mortem logs |
| `GET` | `/api/algos/hrp-allocation` | 12-Algo Ledoit-Wolf HRP weights + GJR-GARCH Fractional Kelly sizing |
| `POST` | `/api/backtest/robustness` | 8-Test Institutional Robustness Battery (Monte Carlo .. CPCV/PBO, Romano-Wolf, Causal) |
| `POST` | `/api/backtest/meta-label` | Purged-CV Triple-Barrier Meta-Labeler (`P(Hit 2R)`, Kelly scale) |
| `POST` | `/api/backtest/audit` | Rulelint causal prefix-truncation & ledger integrity audit |
| `POST` | `/api/ai/scan-desks` | 5-Desk NSE liquidity & 7-Agent Quantitative Consensus scanner |
| `GET` | `/api/reports/tax/unified-catalog` | Metadata & health summary across all 36 statutory tax engines |
| `GET` | `/api/reports/tax/unified-pack/export-xlsx` | 4-sheet formula-live Excel CA tax workbook |
| `WS` | `/ws` | Real-time tick stream, depth updates & consolidated MTM |
