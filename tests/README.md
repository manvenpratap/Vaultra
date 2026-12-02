# MultiTrader Automated Test & Visual Verification Suite

Playwright and regression suites stay consolidated in clean numbered modules (`<= 10`) with local HTML screenshot catalogs saved under `tests/screenshots/`.

## Coverage Map

| Module | Scope & Verification Target |
| :--- | :--- |
| [test_01_workstation_guides.py](./test_01_workstation_guides.py) | Verifies contextual documentation guide registry, workflow/architecture diagrams, numerical formulas, worked INR calculations, and live inline/header guide modals. |
| [test_02_sidebar_fold_collapse.py](./test_02_sidebar_fold_collapse.py) | Verifies sidebar icon-rail collapse and explicit fold/unfold state across 2nd/3rd/4th-level nested accordions without auto-reopening. |
| [test_03_mobile_first_audit.py](./test_03_mobile_first_audit.py) | 6-tier Mobile-First audit across all 83 concrete routes (`390×844` touch iOS, `360×800`, `844×390` landscape, Daylight contrast, drawers/modals, and simulated offline state). |
| [test_04_visual_playwright_verification.py](./test_04_visual_playwright_verification.py) | End-to-end Playwright visual screenshot suite across all 83 Desktop (`1440×900`) and Mobile (`390×844`) routes + interactive buttons, tabs, filter pills, drawers, bottom sheets, modals, `/lab/blotter` realized P&L + table standards, and Daylight WCAG AA modal/tax contrast checks (`PIL` pixel paint check, visible text/heading checks, SVG/image paint checks, right-edge clip detection, and sibling overlap checks). |
| [test_05_daily_pnl_summary.py](./test_05_daily_pnl_summary.py) | Unit, live `/api/portfolio/daily-summary` contract, and Playwright Desktop/Mobile visual verification across Dark (`dusk`) and Daylight (`light`) themes for the Homepage Daily Gain & Loss Summary widget plus the D3 charts inside `Vault Margin Matrix`, `12 Algos Engine`, and `Markov Regime & Risk`. |
| [test_mobile_verification.py](./test_mobile_verification.py) | Legacy mobile shell/viewport verification helper suite. |

## Visual Gallery Output (Local Only)

- `tests/screenshots/visual_audit/desktop/index.html` — All 83 Desktop (`1440×900`) screen captures
- `tests/screenshots/visual_audit/mobile/index.html` — All 83 Mobile (`390×844`) screen captures
- `tests/screenshots/visual_audit/interactive/index.html` — Interactive tab, filter pill, modal, QuickTrade drawer, Command Palette & bottom sheet captures
- `tests/screenshots/mobile_audit/mobile_first_all_83_routes_report.json` — Detailed mobile audit JSON report

## Running

```bash
.venv/bin/python -m unittest tests/test_01_workstation_guides.py tests/test_02_sidebar_fold_collapse.py tests/test_03_mobile_first_audit.py tests/test_04_visual_playwright_verification.py tests/test_05_daily_pnl_summary.py -v
```
