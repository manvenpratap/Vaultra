# MultiTrader Automated Test Suite

Old UI/layout/theme visual audit modules (`test_02`–`test_05`, `test_mobile_verification.py`, `scan_mobile_issues.py`, and `tests/screenshots/`) were removed on the `redesign` branch to unblock a complete frontend redesign.

## Coverage Map

| Module | Scope & Verification Target |
| :--- | :--- |
| [test_01_workstation_guides.py](./test_01_workstation_guides.py) | Verifies contextual documentation guide registry, workflow/architecture diagrams, numerical formulas, worked INR calculations, and live inline/header guide modals. |
| [test_02_mobile_tab_bar.py](./test_02_mobile_tab_bar.py) | Verifies `.mobile-tab-bar` mounts outside `.app-layout` (`position: fixed`, `bottom: 0`, full viewport width) and remains visible and fixed to the bottom of the screen during scroll. |
| [test_03_watchlist_progressive_disclosure.py](./test_03_watchlist_progressive_disclosure.py) | Verifies `WatchlistManager` collapses category filters, watchlist switcher grid, search box, column view modes (`Price/Range/Volume/52W`), sort dropdown, and list actions by default, reveals them on demand, and dismisses cleanly on `Escape` / outside click. |
| [test_04_responsive_layout_guard.py](./test_04_responsive_layout_guard.py) | Verifies zero horizontal overflow (`documentElement`/`.main-content`), zero clipped `.glass-card`/`.mf-overlap-card`/`.fa-hero-card`/`.vault-state-card`, zero squashed header breadcrumbs, and zero console errors across `375×812`, `390×844`, `820×1024`, and `1280×800` viewports. |
| [test_05_quant_factory_pipeline.py](./test_05_quant_factory_pipeline.py) | Verifies Phase 1–3 Quant Factory pipeline additions (`/lab` 6-node Pipeline Map, `/lab/backtest` Data Factory & Gauntlet UI, `/lab/algos` Promotion Ladder/Drift Watchdog/Kill Card, `/lab/brain` verdict pills, `/lab/calendar` Event Watcher, and `.vaultra-copilot-strip`) across Desktop `1440×900` and Mobile `390×844`. |
| [test_06_anti_ai_slop_craft.py](./test_06_anti_ai_slop_craft.py) | Verifies `/anti-ai-slop` UX craft invariants: global hover-delayed (`550ms` initial / `350ms` skip-delay) & `Escape`/outside-click dismissible `[data-tooltip]` rendering, zero `<Sparkles>` tropes on `/lab/opportunities`, and zero console/page errors. |
| [test_07_android_standalone.py](./test_07_android_standalone.py) | Verifies 100% server-independent Android APK architecture: `sync_android_backend.py` asset bundle + secret exclusions, Gradle Chaquopy `3.10` config, Zip-Slip & DB preservation guards in `VaultraLocalServer.java`, Python 3.10 & Pydantic v1 compat, loopback routing (`127.0.0.1:8001`), lazy `orchestrator` loader, and Yahoo v8 chart helpers. |

## Backend Quantitative, Execution & Statutory Compliance Tests (`backend/tests/`)

Organized across **27 targeted pytest modules** runnable via `.venv/bin/pytest` or consolidated runner [backend/tests/run_all.py](../backend/tests/run_all.py), including:
- `test_security_hardening.py`: Verifies HTTP request-smuggling & cache-poisoning header rejection, `Host` allowlist, peer-IP rate limiting ignoring spoofed `X-Forwarded-For`, pre-upgrade WebSocket `Origin` CSWSH & frame-size guards, XXE/DTD XML blocking, Fernet padding-oracle uniform errors, `alg=none` JWT rejection + constant-time comparisons, NFKC/ASCII/homoglyph identifier checks, ReDoS bounds, prototype-pollution key stripping, and tax summary HTML escaping.
- `test_awesome_quant_upgrades.py`: Verifies `XBOM` exchange session clocks, `ta`/`talipp` features, Black-76 `vollib` IV inversion, SABR/SVI/Dupire local vol smile fits, Put–Call Parity & `0.4/0.8` chain sanity checks, 2nd-order Greeks, Taylor P&L residual, Gamma–Theta breakeven, discrete rebalancing (`1/√N` vs statutory fees), Ledoit-Wolf / RMT Marchenko–Pastur HRP/NCO/Min-CVaR, Kupiec POF & Christoffersen VaR backtesting, variance drag (`-½σ²`), G-Sec duration/convexity, FX CIP, `GJR-GARCH(1,1,1)-t`, Kalman + 3-leg Johansen cointegration, Purged-CV Meta-Labeling, CPCV/PBO + Romano-Wolf + Rulelint Causal Audit, `AlgoScheduler` `quant_gate`, microstructure `VPIN`/`Kyle λ`/`CVD`, Polars PIT corporate-action checks, and 4-sheet formula `.xlsx` Tax Workbook generation.
- Core regression coverage: `test_quant_analytics.py`, `test_options_suite.py`, `test_algo_guardrails.py`, `test_algo_scheduler.py`, `test_markov_regime.py`, `test_quant_features_and_brain.py`, `test_market_lab_integration.py`, `test_backtest_institutional_engine.py`, `test_order_split_hamilton.py`, `test_risk_sentinel.py`, `test_holdings_allocation_rebalance.py`, and statutory tax sieves.

## Running

```bash
# Compact pipeline summary test run
./pipeline.sh test --summary

# Frontend Playwright suite (tests 01..04)
.venv/bin/python -m unittest tests/test_01_workstation_guides.py tests/test_02_mobile_tab_bar.py tests/test_03_watchlist_progressive_disclosure.py tests/test_04_responsive_layout_guard.py -v

# Backend Awesome-Quant & core quant pytest suite
.venv/bin/pytest backend/tests/test_awesome_quant_upgrades.py backend/tests/test_quant_analytics.py backend/tests/test_options_suite.py backend/tests/test_algo_guardrails.py backend/tests/test_algo_scheduler.py backend/tests/test_markov_regime.py backend/tests/test_quant_features_and_brain.py -q
```
