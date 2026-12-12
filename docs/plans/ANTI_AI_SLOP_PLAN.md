# Anti-AI-Slop & Ergonomic Craft Plan: Vaultra (MultiTrader)

> **Audit Date:** 2026-12-09  
> **Status:** Executed & Verified (Batches 1–5 Complete)  
> **AI-Slop Score:** 2/30 active patterns remaining (0 Critical, 1 High, 1 Medium — prior Wave 1–4 de-slopping already cleared 28/30)  
> **Vital States Score:** 9/10 implemented cleanly (1 Partial: Low-risk inline undo toast & disabled-CTA micro-hints)  
> **Reel Craft Score:** 12/20 hardened · 8/20 targeted upgrades identified from `@theecommguy` Reels  
> **Security Hardening Score:** 20/20 verified (`backend/auth/security_guards.py` + `test_security_hardening.py`: 10/10 passing, SAML/OAuth SSO/GraphQL/Postgres RLS documented `N/A`; minor client QR `dangerouslySetInnerHTML` SVG sanitizer note)  
> **Target Viewports:** Desktop (`1440×900`) & Mobile (`390×844` / `375×812`)  
> **Design Philosophy:** Calm, high-contrast institutional wealth & quantitative execution workstation ("Linear Quant Dusk" + "Crisp Daylight Swiss") with zero gratuitous motion, predictable thumb-memory ergonomics, and explicit inline system feedback.

---

## 1. Executive Summary & Audit Findings

### 1.1 Codebase Baseline Strengths (Already Hardened)
- **Visual De-Slop (Patterns #1–#30)**: Earlier de-slopping removed `<Sparkles>`, UI emojis, floating gradient blobs, card `backdrop-filter: blur(...)`, and infinite header shimmers. Semantic tokens (`frontend/src/tokens.css`) and WCAG AA Daylight/Dusk pairs pass `test_03_mobile_first_audit` and `test_05_daily_pnl_summary`.
- **Security Checks (#01–#20)**: `backend/auth/security_guards.py`, `backend/main.py`, and `backend/api/websocket.py` enforce `CL+TE` smuggling rejection, `Host` allowlists, peer-IP rate limits, `hmac.compare_digest`, CSWSH `Origin` checks before `websocket.accept()`, XML DTD/XXE blocking, `__proto__` stripping, and NFKC/homoglyph checks (`10/10` tests pass in `backend/tests/test_security_hardening.py`).
  - *Inapplicable stack checks (`N/A`)*: #03 SAML Auth Forgery, #04 Microsoft/OAuth Email Spoofing, #05 GraphQL Aliases, #12 Supabase/Postgres RLS (local SQLite + Zerodha/Upstox broker sessions only).
- **10 Vital States**: Global offline detection, slow-network telemetry, inline `StateView` empty/error cards, session draft recovery, and Order Pre-Flight/Receipt states are live.

### 1.2 Targeted Gaps Found Across the 4 Instagram Reels & Anti-AI-Slop Standards

| # | Standard / Source | Status | Exact Evidence / Location | Severity | Planned Fix |
|---|---|---|---|---|---|
| **C1** | **Popover Scale Floor & Asymmetric Exits** (Reel #1 Tips 2–4) | `Partially present` | `frontend/src/styles/designSpells.css` & `frontend/src/components/layout/Header.css` (`.market-pulse-popover`) | Medium | Ensure popovers/dropdowns open in `150–250ms` starting from `scale(0.95)` (never `scale(0)`), close ~30% faster (`110–160ms`), and dim backdrop surfaces cleanly (`Stage the Focus`). |
| **C2** | **Row Stagger & Inverse Frequency Motion** (Reel #1 Tip 1, Reel #2 Tip 7) | `Partially present` | `frontend/src/styles/designSpells.css` (`CommandPalette.css`, `Sidebar.css`) | Medium | Add opt-in lightweight `~40ms` capped row stagger (<=10 visible rows, disabled under `prefers-reduced-motion`) while making high-frequency triggers (`Cmd+K` palette, sidebar toggle) near-instant (`<=80ms`). |
| **C3** | **Undo Over Confirm for Low-Risk Removals** (Reel #4 Tip 12) | `Present` | `frontend/src/components/trading/WatchlistManager.tsx:451-470` | High | `handleRemoveSymbol` silently deletes a ticker without an Undo option. Add a non-blocking 5s inline/toast `"Removed {sym} — Undo"` pill restoring via `addSymbolToWatchlist`. |
| **C4** | **Highlight Differences Only in Comparisons** (Reel #4 Tip 13) | `Present` | `frontend/src/pages/Backtest.tsx` (`Compare All` matrix tab) & `frontend/src/components/mf/MFOverlapAnalyzer.tsx` | High | Add a `"Differences only"` filter pill on `Backtest` Compare All strategy metrics (hides rows/columns with zero variance across compared strategies) and highlight divergent values. |
| **C5** | **Explain Disabled Buttons Upfront** (Reel #3 Tip 9) | `Partially present` | `frontend/src/components/research/AlgoMarketplace.tsx:1730-3046`, `SMCScanner.tsx:688`, `MultibaggerResearchView.tsx:496` | Medium | Attach crisp `aria-describedby` / inline helper captions directly below/beside disabled primary CTAs explaining why execution is paused/blocked (e.g., `"Arm deployment or wait for active market session"`). |
| **C6** | **Preserve Scroll Position on Back Navigation** (Reel #3 Tip 4) | `Present` | `frontend/src/App.tsx:90-98` | High | `AppInner` resets `.main-content` scroll to `top: 0` on *every* `location.pathname` change, discarding list scroll offsets on browser Back (`POP`). Preserve/restore per-route scroll positions on `POP` navigation via `sessionStorage` + `useNavigationType()`. |
| **C7** | **Upfront Format Hints, Password Rules & Optional Markers** (Reel #3 Tip 2, Reel #4 Tips 14–15, 17) | `Partially present` | `frontend/src/components/accounts/AccountModal.tsx:43-176` & `InvestmentProfileWizard.tsx` | Medium | Add persistent `<label>` + `(optional)` markers (`Label`, `Proxy URL`), explicit TOTP Base32 / API format hints upfront, and sticky bottom CTA alignment + explicit `Step X of Y` `<progress>` bar in `InvestmentProfileWizard`. |
| **C8** | **Prose Line Length (`45–75ch`) & Selected Checkmarks** (Reel #3 Tips 6, 10) | `Partially present` | `frontend/src/components/common/SectionHelpModal.css`, `frontend/src/pages/Backtest.css` (verdict summary), selector pills | Low | Cap long narrative/guide paragraphs at `max-width: 68ch; line-height: 1.55` and ensure radio/mode option cards display explicit checkmarks alongside borders (never color alone). |
| **S1** | **Client CSPRNG & Static Local SVG Check** (#13, #17 Security Hygiene) | `Hardened (Minor)` | `frontend/src/components/backtest/ExternalCsvAnalyzerModal.tsx:199`, `frontend/src/components/accounts/MobileConnectModal.tsx:127` | Low | Document `ExternalCsvAnalyzerModal` bootstrap sampling as non-security RNG (`crypto.getRandomValues` optional) and ensure `MobileConnectModal` validates QR SVG markup starts cleanly with `<svg` (zero script tags). |

---

## 2. Actionable Task Checklist (Batched Execution Plan)

### Batch 1: Motion Timing, Focus Staging & Asymmetric Exits (Priority 2)
- [x] **Task 1.1: Standardize dropdown/popover emergence (`scale(0.95)`), shorter exits (~30% faster), and inverse-frequency speed**
  - **Craft Rules:** #01, #02, #03, #04, #08, #09
  - **Location:** `frontend/src/styles/designSpells.css`, `frontend/src/components/layout/CommandPalette.css`, `frontend/src/components/layout/Header.css`
  - **Problem:** Some popovers/drawers use symmetrical transition timings, and high-frequency modal launchers (`Cmd+K`) animate at the same speed as rare modals.
  - **Fix:** Ensure `.market-pulse-popover` and dialog/popover containers enter at `180ms` from `scale(0.95)` and exit at `120ms`, cap `.spell-stagger-row` at `40ms` per row (`<=8` rows) inside `@media (prefers-reduced-motion: no-preference)`, and set `CommandPalette` open transition to `<=80ms`.
  - **Verification:** `npm run build` in `frontend/` + Playwright `test_01`/`test_03` passes with zero layout shifts.

### Batch 2: Navigation Memory, Undo Flows & Comparison Clarity (Priority 1)
- [x] **Task 2.1: Restore list scroll positions on browser Back (`POP`) navigation**
  - **Craft Rule:** #17 (Preserve scroll position)
  - **Location:** `frontend/src/App.tsx:83-98`
  - **Diff Blueprint:** Save `.main-content.scrollTop` keyed by `location.key`/`pathname` before navigation updates; when `useNavigationType() === 'POP'`, restore saved `scrollTop` inside `requestAnimationFrame` instead of forcing `top: 0`.
  - **Verification:** Scroll down `/portfolio/holdings` or `/lab/signals`, navigate to detail route, trigger browser Back, and verify scroll position restores cleanly.

- [x] **Task 2.2: Add 5-second non-blocking Undo bar to Watchlist symbol removal**
  - **Craft Rule:** #18 (Undo, don't confirm for low-risk actions)
  - **Location:** `frontend/src/components/trading/WatchlistManager.tsx:451-470`
  - **Fix:** Capture removed symbol (`lastRemoved`), display an accessible compact `"Removed {sym}"` + `[Undo]` button bar for `5000ms`, and re-invoke `addSymbolToWatchlist(targetId, sym)` if clicked.
  - **Verification:** Remove symbol in Watchlist UI, click Undo, confirm ticker restores without modal interruption.

- [x] **Task 2.3: Add "Differences only" toggle on Backtest Compare All matrix**
  - **Craft Rule:** #19 (Highlight differences only in comparisons)
  - **Location:** `frontend/src/pages/Backtest.tsx` (Compare All view)
  - **Fix:** Add `compareDiffOnly` toggle pill above the comparison table that highlights metric cells deviating from the baseline/median and hides rows/metrics where all compared strategies are identical.
  - **Verification:** Open `/lab/backtest/compare`, run comparison, toggle `Differences only`, confirm table narrows cleanly.

### Batch 3: Form Ergonomics, Disabled Explanations, Prose Measure & Hygiene (Priority 2)
- [x] **Task 3.1: Add upfront format hints, `(optional)` field markers, and sticky CTA + progress clarity in Account/Wizard flows**
  - **Craft Rules:** #11, #12, #13, #14, #15
  - **Location:** `frontend/src/components/accounts/AccountModal.tsx`, `frontend/src/components/accounts/InvestmentProfileWizard.tsx`
  - **Fix:** Mark non-required fields `(optional)`, display TOTP Base32 / Client ID format hints upfront below labels, add explicit `Step X of Y` progress caption in `InvestmentProfileWizard` with consistent bottom CTA spacing, and add checkmark badges on selected mode cards.
  - **Verification:** Inspect Account Modal & Profile Wizard on `1440×900` and `390×844`.

- [x] **Task 3.2: Add clear disabled-action explanations & `45–75ch` guide prose constraints**
  - **Craft Rules:** #14 (Explain disabled buttons), #19 (Readable `45–75ch` line length)
  - **Location:** `frontend/src/components/research/AlgoMarketplace.tsx`, `frontend/src/components/common/SectionHelpModal.css`, `frontend/src/pages/Backtest.css`
  - **Fix:** Render `aria-describedby` / concise helper micro-copy explaining why primary disabled execution/export controls are unavailable, and cap narrative paragraphs inside `SectionHelpModal` & `Backtest` quant verdict descriptions at `max-width: 68ch; line-height: 1.55`.
  - **Verification:** Verify readability & WCAG AA contrast in both Dusk and Daylight themes.

- [x] **Task 3.3: Harden QR SVG defensive guard in `MobileConnectModal`**
  - **Security Check:** #17 (HTML/SVG injection defense-in-depth)
  - **Location:** `frontend/src/components/accounts/MobileConnectModal.tsx:127`
  - **Fix:** Guard `qrSvg` rendering so `<script` or `on*=` attributes are stripped/rejected before mounting SVG markup.
  - **Verification:** `npm run build` passes cleanly with zero TypeScript errors.

### Batch 4: Visual Geometry, Three-Layer Depth & 4-Point Spacing (Priority 2 — `DgnCFaVy5Zi`)
- [x] **Task 4.1: Enforce Concentric Border Radius math (`inner = max(0, outer - padding)`) & 4-Point spacing tokens**
  - **Craft Rules:** #21 (Concentric Border Radius), #22 (4-Point Spacing Scale)
  - **Location:** `frontend/src/tokens.css`, `frontend/src/components/accounts/InvestmentProfileWizard.tsx:204-262`, `frontend/src/components/common/SubPageTabs.css`
  - **Problem:** Nested cards/inputs inside `20px`–`24px` modal containers use mismatched `12px`/`14px` radii and off-grid paddings (`10px`, `13px`, `14px`).
  - **Fix:** Expose `--radius-container: 16px`, `--radius-card: 12px`, `--radius-inner: 8px` (`16 - 8 = 8px`), calibrate `InvestmentProfileWizard` outer/inner radius (`16px` container with `24px` padding / `8px` inner cards), and snap `SubPageTabs.css` spacing to `4pt` multiples (`8px`, `12px`, `16px`, `24px`).
  - **Verification:** Visually inspect concentric corner alignment and run `npm run build`.

- [x] **Task 4.2: Apply Three-Layer Surface Depth & 60:30:10 dark-mode surface elevation tokens**
  - **Craft Rules:** #23 (Three-Layer Depth: Ambient + Contact + `inset 0 1px 0` rim highlight), #24 (Dark-Mode Elevation Steps), #25 (60:30:10 Color Rule)
  - **Location:** `frontend/src/tokens.css`, `frontend/src/styles/designSpells.css`
  - **Fix:** Add semantic `--depth-surface-3layer` (`0 24px 48px -12px rgba(0,0,0,0.45), 0 2px 4px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)`) for dark-mode elevated panels/popovers (`dusk`/`zen`), leaving existing `#111322 < #191c33 < #232746` lightness steps and 60:30:10 amber accent ratio crisp.
  - **Verification:** Inspect elevated panels in Dusk and Daylight themes via Playwright.

### Batch 5: Micro-Interaction Craft (`DgsEoveSQFd` Part 1 — Motion Without Layout Bloat)
- [x] **Task 5.1: Add Sliding Active Tab Highlight in `SubPageTabs`**
  - **Craft Rule:** #07 (Sliding tab indicator animating `transform` + `width` together)
  - **Location:** `frontend/src/components/common/SubPageTabs.tsx`, `frontend/src/components/common/SubPageTabs.css`
  - **Problem:** Active `.subpage-tab-pill` snaps between tabs without positional continuity.
  - **Fix:** Measure the active pill's `offsetLeft` and `offsetWidth` inside `.subpage-tabs-scroll` and animate a background highlight pill (`transform` + `width`, `200ms var(--emil-ease-out)`), respecting `prefers-reduced-motion`.
  - **Verification:** Switch across Research / Portfolio / Vaults sub-tabs and verify smooth highlight glide.

- [x] **Task 5.2: Add Directional Forward/Back Step Slides in `InvestmentProfileWizard`**
  - **Craft Rule:** #08 (Slide direction: Forward enters from right `+X -> 0`, Back enters from left `-X -> 0`)
  - **Location:** `frontend/src/components/accounts/InvestmentProfileWizard.tsx`, `frontend/src/styles/designSpells.css`
  - **Fix:** Track `slideDir` (`'forward' | 'back'`) on step transitions (`key={step}`) and animate `.craft-step-forward` vs `.craft-step-back` (`180ms var(--emil-ease-out)`, disabled under `prefers-reduced-motion`).
  - **Verification:** Step forward and backward in Profile Wizard; confirm directional motion.

- [x] **Task 5.3: Add Animated Undo Restore highlight & `rotate ±45°` Icon Morphs**
  - **Craft Rules:** #07 (Icon morphing), #18 (Animated Undo returning item cleanly)
  - **Location:** `frontend/src/components/trading/WatchlistManager.tsx`, `frontend/src/styles/designSpells.css`
  - **Fix:** Track `restoredSymbol` briefly (`650ms`) when clicking Undo in Watchlist so the restored row glides/highlights back in place, and add smooth chevron/plus-to-close icon morph transitions (`200ms`).
  - **Verification:** Remove & Undo a ticker in Watchlist; verify smooth return feedback.

---

## 3. Verification & Acceptance Criteria
- [x] All checked tasks (`[x]`) implemented with minimal, targeted diffs (no functional regressions).
- [x] `cd frontend && npm run build` (`tsc && vite build`) passes with zero errors.
- [x] `./pipeline.sh package` rebuilds `dist/` and syncs Capacitor iOS/Android bundles (`multitrader-android-debug.apk`: 6,414,090 bytes; `multitrader-ios-simulator.zip`: 3,511,833 bytes).
- [x] `PYTHONPATH=. MULTITRADER_URL=http://127.0.0.1:5174 .venv/bin/pytest tests/ -v` passes (`4 passed`, `1 skipped` on `:5173`-pinned live guide modal check while dev server runs on `:5174`).
- [x] `.venv/bin/pytest backend/tests/test_security_hardening.py -q` passes (`10 passed`).
- [x] Git check-in completed cleanly (`git status` clean) with `graphify-out/` updated.

---

## 4. Wave 2 Anti-AI-Slop & 58-Principle Craft Audit (`2026-12-12`)

### Batch 6: Global Hover-Delayed Tooltips, Spinner Delay, Native Dialog Migration & Remaining Slop Purge
- [x] **Task 6.1: Global Hover-Delayed `[data-tooltip]` Portal & Keyboard/Dismissal Support (`P06`, `AGENTS.md` Rule 5)**
  - **Location:** `frontend/src/components/common/DesignSpellsLayer.tsx`, `frontend/src/styles/designSpells.css`
  - **Fix:** Added a viewport-clamped `.spell-global-tooltip` controller across all `data-tooltip="..."` attributes with `550ms` initial hover delay, `350ms` skip-delay window across neighboring items, `:focus-visible` reveal, and `Escape` / outside pointerdown / scroll dismissal (`data-tooltip-dismissed="1"` support even for sidebar rail CSS tooltips).
- [x] **Task 6.2: `~280ms` Spinner/Loader Delay (`P13`) & GPU `scaleX()` Progress Bars (`M05`, `U01`)**
  - **Location:** `frontend/src/components/common/StateView.tsx`/`.css`, `frontend/src/components/layout/Header.tsx`/`.css`
  - **Fix:** Added `delayMs = 280` on `LoadingState` so `<300ms` transitions never flicker, migrated `.loading-progress-fill` and `.pulse-progress-fill` onto compositor `transform: scaleX(...)`, and extended `WidgetContextMenu` toast dwell from `2200ms` -> `4000ms` (`U19`).
- [x] **Task 6.3: Purge Remaining `<Sparkles>`, UI Emojis, Em-Dash/Copy Slop & Light Scrim Parity (`#1`, `#11`, `#15`, `#27`, `U10`)**
  - **Location:** `MobileTabBar.tsx`, `OpportunityCombinator.tsx`, `Dashboard.tsx`, `VaultsTouchDrawer.tsx`, `PairBasketModal.tsx`, `coreAndPortfolioGuides.ts`, `AccountModal.tsx`, `SystemDiagnosticsModal.tsx`, `AppModal.css`
  - **Fix:** Replaced `<Sparkles>` icons with domain `<Compass>`, stripped `'🚨'` / `'🌐'` UI emojis & `'seamlessly'` / awkward em-dash strings, and added Light-mode `rgba(15, 23, 42, 0.34)` scrim to `dialog.app-modal-dialog::backdrop`.
- [x] **Task 6.4: Migrate All `25` Native `window.confirm()` & `alert()` Calls to Integrated `AppModal` (`P05`, `P11`, `U05`)**
  - **Location:** `AppModalContext.tsx`, `AlgoMarketplace.tsx`, `SORAuditLogDrawer.tsx`, `MFOverlapAnalyzer.tsx`, and 24 `frontend/src/components/tax/*` views
  - **Fix:** Added promise-based `requestAppConfirm`, `notifyAppError`, and `notifyAppSuccess` bridges inside `AppModalProvider`, replacing blocking browser confirm/alert popups across Algo LIVE Tier Promotion, SOR Audit cleanup, MF rules/SWP errors, and statutory Tax Sieves.
- [x] **Verification:** `npm run build` (`tsc && vite build`), `./pipeline.sh test --summary` (`5 passed`), `tests/test_06_anti_ai_slop_craft.py` (`1 passed`), `backend/tests/test_security_hardening.py` (`11 passed`).
