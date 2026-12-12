# Welcome to the Vaultra (MultiTrader) Wiki

> **Mission**: Local-first institutional algorithmic trading workstation, **Awesome-Quant** analytics lab, **36-module** Indian statutory tax suite, and consolidated family multi-broker wealth engine.

This wiki serves as the authoritative, zero-bloat engineering reference for **Vaultra (v3.0 Institutional Edition)** — synchronized directly with the repository's 5 Archify vector blueprints, 19 FastAPI routers, 74 backend orchestrators, 104 UI routes, and 90 interactive domain guides.

---

## 📚 Wiki Guide Directory

* 🏛️ **[Architecture & System Design](Architecture-and-System-Design)** — 5 native Mermaid blueprints (System Architecture, Operational Workflow, Execution Sequence, Real-Time Dataflow, Auth Lifecycle) + 5-Hub navigation matrix.
* 🧪 **[Quant Lab & Awesome-Quant Engines](Quant-Lab-and-Awesome-Quant-Engines)** — Black-76 SABR/SVI Vol Smile, 2nd-order Greeks & Fill Realism, Ledoit-Wolf HRP/NCO/Min-CVaR, GJR-GARCH Kelly, Kalman & Johansen Pairs, Market-Lab 515-Stock 5Y Backfill, 8-Test Robustness Battery (CPCV/PBO, Romano-Wolf, Rulelint Causal Audit), Meta-Labeling, and 7-Agent Consensus.
* 🛡️ **[Execution, Risk Attribution & Mobile Apps](Execution-Portfolio-and-Mobile)** — Hamilton Largest-Remainder Allocation, L2 Microstructure (`VPIN` / Kyle's $\lambda$ / `CVD`), 2026 Dalal Street Cost Matrix, 8-Factor Risk Center Matrix, Quantitative Rebalance Optimizer, 7-Tab Fund X-Ray, and Capacitor 8.5 Standalone Android APK (embedded Chaquopy FastAPI) & iOS/PWA builds.
* 🧾 **[36-Module Statutory Tax & Compliance Suite](Tax-and-Compliance-Suite)** — All 36 statutory engines across 5 Tax Pillars, Schedule 112A grandfathering, Official ITR-2/3 JSON E-Filer, AIS/26AS Invariants, 4-sheet Formula-Live `.xlsx` Export, and Tax Audit Vault.
* 📘 **[Product Capability Manual Companion](Product-Capability-Manual)** — Executive summary of Parts 1–13 of the Capability Manual, REST/WS API reference, FSM specifications, and troubleshooting runbooks.

---

## ⚡ Workstation Quickstart

```bash
# 1. Start local workstation (FastAPI :8001, Vite React HUD :5174)
./start.sh

# 2. Run compact verified pipeline checks & mobile packaging
./pipeline.sh test --summary
./pipeline.sh package   # Outputs dist/, dist/mobile/multitrader-android-debug.apk & iOS Simulator ZIP
```

---

## 🔒 Core Engineering Guarantees

1. **Zero Synthetic Data Invariant**: Every price, option IV, MF TER, tax rate, and backtest bar comes strictly from authenticated broker APIs, local 5Y `market-lab` backfills (`515` daily equity symbols), verified NSE/AMFI feeds, or user uploads — failing explicitly when unavailable.
2. **Zero-Cloud Local Vault**: Credentials stay offline in `~/.omnitrader_key` and `~/.omnitrader_accounts.json` via Fernet AES encryption + RFC-6238 `pyotp` automated logins.
3. **100% Native Wiki Diagrams**: All visualizations across this wiki use native GitHub Mermaid syntax with zero external `.html` or `.json` links.
