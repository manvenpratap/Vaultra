# MultiTrader Automated Test & Visual Verification Suite

Playwright and regression suites stay consolidated in clean numbered modules (`<= 10`) with local HTML screenshot catalogs saved under `tests/screenshots/`.

## Coverage Map

| Module | Scope & Verification Target |
| :--- | :--- |
| [test_01_workstation_guides.py](./test_01_workstation_guides.py) | Verifies contextual documentation guide registry, workflow/architecture diagrams, numerical formulas, worked INR calculations, and live inline/header guide modals. |
| [test_02_sidebar_fold_collapse.py](./test_02_sidebar_fold_collapse.py) | Verifies sidebar icon-rail collapse and explicit fold/unfold state across 2nd/3rd/4th-level nested accordions without auto-reopening. |
| [test_03_mobile_first_audit.py](./test_03_mobile_first_audit.py) | 6-tier Mobile-First audit across all 83 concrete routes (`390×844` touch iOS, `360×800`, `844×390` landscape, Daylight contrast, drawers/modals, and simulated offline state). |
| [test_04_visual_playwright_verification.py](./test_04_visual_playwright_verification.py) | End-to-end Playwright visual screenshot suite across all 83 Desktop (`1440×900`) and Mobile (`390×844`) routes + interactive buttons, tabs, filter pills, drawers, bottom sheets, modals, `/lab/blotter` realized P&L + table standards, `/lab/options` sub-tabs, Backtest Adaptive Leader formatting, `TDS 194J/194C` sieve tabs, self-hosted fonts / `Server-Timing` / SSE streaming / throttled mobile checks, Since-Open F&O trajectories / granular chart pills / Swing Inspector, Wealth Projection Executive Brief & 1-to-1 submenu isolation, 2-Purpose Home Hub / `ProgressiveReveal` / Multi-Method Opportunity Finder (`test_07`–`test_13`), and Daylight WCAG AA modal/tax contrast checks (`PIL` pixel paint check, visible text/heading checks, SVG/image paint checks, right-edge clip detection, and sibling overlap checks). |
| [test_05_daily_pnl_summary.py](./test_05_daily_pnl_summary.py) | Unit, live `/api/portfolio/daily-summary` contract, and Playwright Desktop/Mobile visual verification across Dark (`dusk`) and Daylight (`light`) themes for the Homepage Daily Gain & Loss Summary widget plus the D3 charts inside `Vault Margin Matrix`, `12 Algos Engine`, and `Markov Regime & Risk`. |
| [test_mobile_verification.py](./test_mobile_verification.py) | Legacy mobile shell/viewport verification helper suite. |

## Visual Gallery Output (Local Only)

- `tests/screenshots/visual_audit/desktop/index.html` — All 83 Desktop (`1440×900`) screen captures
- `tests/screenshots/visual_audit/mobile/index.html` — All 83 Mobile (`390×844`) screen captures
- `tests/screenshots/visual_audit/interactive/index.html` — Interactive tab, filter pill, modal, QuickTrade drawer, Command Palette & bottom sheet captures
- `tests/screenshots/mobile_audit/mobile_first_all_83_routes_report.json` — Detailed mobile audit JSON report

## Backend Quantitative, Execution & Statutory Compliance Tests (`backend/tests/`)

Organized across **26 targeted pytest modules** runnable via `.venv/bin/pytest` or consolidated runner [backend/tests/run_all.py](../backend/tests/run_all.py), including:
- `test_awesome_quant_upgrades.py`: Verifies `XBOM` exchange session clocks, `ta`/`talipp` features, Black-76 `vollib` IV inversion, SABR/SVI/Dupire local vol smile fits, Put–Call Parity & `0.4/0.8` chain sanity checks, 2nd-order Greeks, Taylor P&L residual, Gamma–Theta breakeven, discrete rebalancing (`1/√N` vs statutory fees), Ledoit-Wolf / RMT Marchenko–Pastur HRP/NCO/Min-CVaR, Kupiec POF & Christoffersen VaR backtesting, variance drag (`-½σ²`), G-Sec duration/convexity, FX CIP, `GJR-GARCH(1,1,1)-t`, Kalman + 3-leg Johansen cointegration, Purged-CV Meta-Labeling, CPCV/PBO + Romano-Wolf + Rulelint Causal Audit, `AlgoScheduler` `quant_gate`, microstructure `VPIN`/`Kyle λ`/`CVD`, Polars PIT corporate-action checks, and 4-sheet formula `.xlsx` Tax Workbook generation.
- Core regression coverage: `test_quant_analytics.py`, `test_options_suite.py`, `test_algo_guardrails.py`, `test_algo_scheduler.py`, `test_markov_regime.py`, `test_quant_features_and_brain.py`, `test_market_lab_integration.py`, `test_backtest_institutional_engine.py`, `test_order_split_hamilton.py`, `test_risk_sentinel.py`, `test_holdings_allocation_rebalance.py`, and statutory tax sieves.

## Running

```bash
# Compact pipeline summary test run
./pipeline.sh test --summary

# Frontend Playwright suite (tests 01..05)
.venv/bin/python -m unittest tests/test_01_workstation_guides.py tests/test_02_sidebar_fold_collapse.py tests/test_03_mobile_first_audit.py tests/test_04_visual_playwright_verification.py tests/test_05_daily_pnl_summary.py -v

# Backend Awesome-Quant & core quant pytest suite
.venv/bin/pytest backend/tests/test_awesome_quant_upgrades.py backend/tests/test_quant_analytics.py backend/tests/test_options_suite.py backend/tests/test_algo_guardrails.py backend/tests/test_algo_scheduler.py backend/tests/test_markov_regime.py backend/tests/test_quant_features_and_brain.py -q
```
