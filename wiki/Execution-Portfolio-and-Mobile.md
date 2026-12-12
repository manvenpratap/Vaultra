# Execution, Portfolio Optimization, Risk Attribution & Mobile Apps

---

## 1. Multi-Broker Smart Order Routing & Microstructure

### Hamilton Largest-Remainder Apportionment (`backend/market_data/symbols.py`)
When dispatching an aggregate quantity $Q$ across vaults weighted $w_1, \dots, w_k$:
1. Assign integer floor shares $q_i = \lfloor Q \times w_i \rfloor$.
2. Compute remaining unallocated shares $R = Q - \sum q_i$.
3. Sort accounts descending by remainder $r_i = (Q \times w_i) - q_i$ and award $+1$ share to the top $R$ accounts so $\sum \text{allocated}_i = Q$ identically.

### Level-2 Order-Book Microstructure (`MarketDepthMatrix.tsx`, `smart_order_router.py`)
Live Level-2 market depth computes institutional flow-toxicity metrics inline in the KPI ribbon:
* **VPIN (Volume-Synchronized Probability of Informed Trading)**: Detects toxic informed order sweeps and raises a **`TOXIC`** Flow Warning badge + SOR gate guard.
* **Kyle's $\lambda$ (bps / lot)** & **Cumulative Volume Delta (CVD)**: Quantifies immediate market-impact cost of crossing the spread vs. patient limit placement (`Order Flow Imbalance / Microprice`).

### Dalal Street 2026 Statutory Cost Engine (`statutory_costs.py`)
Computes exact STT, NSE/BSE transaction fees, SEBI turnover charges (`₹10/Cr`), stamp duty, DP charges, `18%` GST, and roundtrip breakeven points across **Zerodha, Groww, Angel One, Upstox, and Dhan**.

---

## 2. Risk Center: 8-Factor Institutional Attribution Matrix (`/vaults/risk`)

The redesigned `/vaults/risk` dashboard delivers uniform glassmorphism drilldown tiles, non-colliding D3 axes, Daylight/Dusk theme parity, and continuous real-data sub-scores (`0–100`):

1. **Asset Concentration (HHI)** (`20%` weight; `<1500` diversified, `>2500` warning)
2. **Single-Stock Exposure** (`15%` weight; `<15%` healthy)
3. **Sector Concentration** (`15%` weight; `<25%` healthy)
4. **Max Drawdown / Return Stress** (`15%` weight; 3Y drawdown vs. return ratio)
5. **Cash / Liquid Margin Buffer** (`10%` weight; `5–15%` buffer target)
6. **Portfolio Beta ($\beta$ vs NIFTY 50)** (`10%` weight; live Nifty Put hedge calculator showing `Beta · N Lots Hedge`)
7. **Mutual Fund Overlap** (`8%` weight; pairwise duplication & dual active SIP detection)
8. **Structural 200-SMA Trend Integrity** (`7%` weight; percentage of holdings above 200-SMA)

Paired with the **Drawdown Circuit Breaker FSM** (`ARMED_SAFE` -> `DAILY_DRAWDOWN_WARNING` -> `CIRCUIT_BREAKER_TRIGGERED` -> `MANUAL_OVERRIDE_RESET`).

---

## 3. Quantitative Rebalance Optimizer & 7-Tab Mutual Fund X-Ray

* **Family Equity Rebalancer (`POST /api/wealth/hrp-optimize`, `FamilyRebalancingSection.tsx`)**: Computes optimal target weights across family equity holdings under **HRP** (Hierarchical Risk Parity), **NCO** (Nested Clustered Optimization), or **Min-CVaR** (95% Expected Shortfall) using Ledoit-Wolf shrinkage, displaying current weight %, optimal weight %, drift delta %, and risk contribution %.
* **7-Tab Fund X-Ray (`/mf/overlap` .. `/mf/observations`)**: Overlap Matrix, Cross-Asset Stocks (demat vs. MF look-through), Sector Mix vs. NIFTY 50, Market-Cap Drift, Factor Radar & Style Box, Historical Crisis Stress Simulator, and Diagnostic Audit with **Regular-to-Direct Switch** ₹1.25L tax-free conversion plans + Smart SIP Dip Sweep.

---

## 4. Cross-Platform Mobile Builds (Capacitor 8.5)

All 5 hubs and 104 routes are built for mobile responsiveness (`44px` minimum tap targets, safe-area inset variables, responsive mobile navigation drawer, verified by `tests/test_03_mobile_first_audit.py`):

| Target Platform | Artifact / Launch Path | Key Capabilities |
| :--- | :--- | :--- |
| **Android Native APK (Standalone)** | `dist/mobile/multitrader-android-debug.apk` | Server-independent APK embedding Python 3.10 FastAPI (`127.0.0.1:8001`) via Chaquopy 17.2.0 (`VaultraLocalServer.java`, `vaultra_android_runner.py`) with Fernet/TOTP vault, quant stack, and optional workstation LAN sync (`./pipeline.sh package`). |
| **iOS Simulator Archive** | `dist/mobile/multitrader-ios-simulator.zip` | Native Xcode iOS project under `frontend/ios` bundled into reproducible simulator artifact. |
| **iPhone Safari PWA & QR** | Header **Mobile QR** Icon -> Local Wi-Fi URL | Instant zero-install Safari launch & Add-to-Home-Screen pairing over local LAN. |
