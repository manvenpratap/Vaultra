# Market-Lab Full Integration Implementation Plan

> **For agentic workers:** Implementing directly task-by-task while `/Volumes/Study/Projects/market-lab` backfill (`lab.setup`) executes concurrently.

**Goal:** Integrate [heysanjeevv/market-lab](file:///Volumes/Study/Projects/market-lab/README.md) enhancements (NSE Filings & SWOT Research Dossier, Dynamic Nifty 500 Taxonomy & Sector Replay + Tagged News, Market-Lab Swing/Intraday Strategies + Adaptive Walk-Forward Rotation + Pre-Session Regime, and SMC Liquidity Sweeps + VWAP + FVG Lifecycle) and its backfilled NSE cache into MultiTrader.

**Architecture:** Clean modular bridge in `backend/orchestrator/market_lab_bridge.py` + `backend/orchestrator/market_lab_strategies.py`, feeding existing MultiTrader REST routers (`market_intel.py`, `backtest.py`, `smc.py`, `news_aggregator.py`, `portfolio_manager.py`, `sector_rotation.py`) and React UI modules (`InstrumentDetailsModal.tsx`, `SectorRotationRRG.tsx`, `MarketNewsFeed.tsx`, `Backtest.tsx`, `SMCScanner.tsx`).

**Tech Stack:** Python 3.14, FastAPI, NumPy, Pandas, React 19, TypeScript, Vite, Playwright.

## Global Constraints
- Strict zero-synthetic-data invariant across all endpoints and UI states.
- No new third-party dependencies added to MultiTrader `.venv`.
- Maintain Dusk, Light, and Zen WCAG AA contrast + 0 nested input boxes + 0 console errors.

---

### Task 1: Shared Market-Lab Bridge + NSE Filings, Delivery % & SWOT Research Dossier
- Create `backend/orchestrator/market_lab_bridge.py` exposing `fetch_nse_research_dossier(symbol)` (NSE 8Q consolidated filings, D/E & ICR, Delivery %, PE vs Sector PE, 11-driver macro score, SWOT, Wikipedia extract) reading `/Volumes/Study/Projects/market-lab/data` when backfilled + live NSE/Yahoo/Wikipedia HTTP calls with in-memory TTL cache.
- Add `GET /api/market-intel/research-dossier/{symbol}` in `backend/api/market_intel.py`.
- Wire `fetchResearchDossier` into `frontend/src/utils/api.ts` and render `NSE Dossier & SWOT` tab inside `InstrumentDetailsModal.tsx`.

### Task 2: Dynamic NSE 4-Level Taxonomy, 20 Thematic Baskets, Intraday Sector Replay & Tagged News
- Load Nifty 500 `classification.json` / NSE CSV + `20` thematic baskets inside `market_lab_bridge.py`, and upgrade `portfolio_manager.py::get_sector()`.
- Add 5-minute intraday sector replay snapshots (`GET /api/market-intel/sector-rotation/replay`) in `sector_rotation.py` / `market_intel.py` and render inside `SectorRotationRRG.tsx`.
- Add `event_tag` (`RESULTS` | `POLICY` | `NEWS`) classification + sector RSS queries in `news_aggregator.py` and filter pills in `MarketNewsFeed.tsx`.

### Task 3: Market-Lab Swing & Intraday Strategies, Walk-Forward Rotation & Pre-Session Regime
- Create `backend/orchestrator/market_lab_strategies.py` implementing zero-lookahead vectorized signals (`pocket_pivot`, `vcp_break`, `rs_leader`, `pullback_20ema`, `rsi2_dip`, `three_down_uptrend`, `nr7_break`, `inside_day_break`, `orb15`, `cpr_break`, `vwap_reclaim`) + `get_swing_radar_snapshot()` + `get_adaptive_rotation_report()`.
- Register all 11 strategies in `backend/orchestrator/backtest_engine.py` and add `/api/backtest/market-lab-swing` & `/api/backtest/adaptive-rotation` in `backend/api/backtest.py`.
- Expose all strategies + Swing Radar & Pre-Session Regime card inside `frontend/src/pages/Backtest.tsx`.

### Task 4: SMC IST Liquidity Sweeps, Intraday VWAP & FVG Lifecycle
- Upgrade `backend/orchestrator/smc_engine.py` & `backend/api/smc.py` to emit FVG `lifecycle` (`UNTOUCHED` | `TOUCHED` | `FILLED`), IST PDH/PDL/Opening Range `SWEEP` setups, `vwap`, and `last_structure_event`.
- Update `frontend/src/components/research/SMCScanner.tsx` with `Liquidity Sweeps` filter pill + lifecycle/VWAP pills.

### Task 5: Testing, Build, Playwright UI Audit & Git Commit
- Create `backend/tests/test_market_lab_integration.py`, run `compileall`, `ruff check`, unit tests, `npm run build`, and Playwright visual/DOM verification across modified screens, update `PROJECT_CONTEXT.md`, and commit cleanly.
