---
target: frontend/src/components/OrderForm.tsx
total_score: 33
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Volumes/Study/Projects/MultiTrader/frontend/src/components/OrderForm.tsx"
target_fingerprint: "sha256:3a2b1b1da7ff2a345ad2e8dc8bf343026baeb9c6d61ea081b1c0851906243af0"
target_path: /Volumes/Study/Projects/MultiTrader/frontend/src/components/OrderForm.tsx
timestamp: 2026-10-31T05-43-28Z
slug: frontend-src-components-orderform-tsx
---
# Design Critique: Order Pane (`frontend/src/components/OrderForm.tsx`)

Method: dual-agent (A: b60041cc-2502-44b8-a916-3ee7de32256f · B: 3cafecb1-3ba0-47b1-8008-d368964ae2a7)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|:-----:|-----------|
| 1 | Visibility of System Status | 3.5 | Real-time margin calculator, live LTP pill, and dynamic CTA turnover; lacks individual broker websocket latency tags. |
| 2 | Match System / Real World | 3.5 | Authentic SEBI CNC/MIS/NRML mechanics, STT, and Hamilton pro-rata split; suggests spot indices (`NIFTY 50`) in cash equity ticket. |
| 3 | User Control and Freedom | 3.0 | Hotkeys `[B]`/`[S]`, draft preservation, and modal escape; no delay window for accidental dispatch; broken checkbox sizing hinders custom selection. |
| 4 | Consistency and Standards | 2.5 | Adheres to terminal standards; severe global CSS leakage causes 146px checkboxes; color hex drift against `DESIGN.md`. |
| 5 | Error Prevention | 3.8 | Exceptional SEBI freeze limit warning (50k shares), 20% circuit band protection, and margin shortfall guard with 1-click self-healing. |
| 6 | Recognition Rather Than Recall | 3.0 | "Snap to LTP" and live pro-rata table; vertical scroll (>780px) off-screens the candlestick chart, forcing recall of price action. |
| 7 | Flexibility and Efficiency | 3.5 | Rapid lot chips and ±0.50 mini-steppers; fixed quantity increments don't scale across disparate share prices (e.g. MRF vs IDEA). |
| 8 | Aesthetic and Minimalist Design | 2.5 | Sleek glassmorphism; excessive vertical height (>780px), dark neon glows, and top-border corner clipping create unnecessary clutter. |
| 9 | Error Recovery | 3.5 | Actionable inline self-healing buttons (`Fit to margin (38 qty)`, `Snap to LTP`, `Slice to 50,000`). |
| 10 | Help and Documentation | 3.2 | Clear tooltip annotations, Intraday MIS 3:15 PM auto-square-off disclaimer, and comprehensive Virtual Contract Note breakdown. |
| **Total** | | **33.0 / 40** | **Good / Benchmark-Adjacent (Grade: A-)** |

## Design Specificity Verdict

**LLM Assessment**: The Vaultra Order Pane is authentically purpose-built for multi-broker Indian equity/derivatives execution rather than an adapted generic form. It encodes deep institutional domain mechanics: Hamilton pro-rata share distribution across multiple demat accounts, SEBI product semantics (`CNC`, `MIS`, `NRML`), and a Virtual Contract Note simulating statutory charges (STT, SEBI turnover, stamp duty, GST). The primary specificity cracks are non-tradable spot indices (`NIFTY 50`, `BANKNIFTY`) appearing in the equity cash form, a hardcoded fallback LTP (`₹1,335.0`), and an exchange label showing `NSE / BSE` while execution is locked to `NSE`.

**Deterministic Scan**: The automated detector (`impeccable detect`) identified 10 direct issues in `OrderForm`:
- `border-accent-on-rounded`: `border-top: 2px solid #10b981` on `order-form-container` with `border-radius: 12px` clips corners.
- `dark-glow`: Saturated chromatic box-shadow glows (`rgba(16, 185, 129, 0.45)`) on Buy toggle and Execute button.
- `low-contrast`: Inactive key hint `[S]` drops to `3.30:1` (below WCAG 4.5:1 floor) due to `opacity: 0.6`.
- `undersized-ui-text`: 10 typography selectors fall below 11px (9px–10.5px) including exchange badges and telemetry micro-labels.
- `nested-cards`: Flagged on segmented toggles and telemetry metric tiles (classified as partial false positive due to institutional terminal conventions, though card outlines can be flattened).

**Visual Overlays**: Live browser inspection was executed against `http://localhost:5174/trading`. The Virtual Contract Note modal (`#charges-preview-btn`) rendered cleanly centered at `480x495px` via React portal without viewport clipping, fully dismissible via `Escape`, backdrop click, and close button. Responsive testing revealed a **39px horizontal overflow defect** at 1280×720 laptop viewport where `.form-grid.grid-cols-2` fails to wrap.

## Overall Impression
Vaultra's Order Pane demonstrates world-class institutional risk engineering and regulatory fidelity (Hamilton pro-rata logic, SEBI circuit band alerts, automated margin self-healing, and virtual contract notes). However, it is hindered by two immediate engineering defects: severe global CSS leakage causing 146px checkboxes, and vertical sprawl (>780px) that breaks operational cohesion by pushing the candlestick chart off-screen during order entry.

## What's Working
1. **Dynamic Hamilton Pro-Rata Transparency**: Real-time multi-account share allocation across Zerodha Kite, Upstox, and Angel One with integer remainder handling demystifies multi-demat order dispatch before capital commit.
2. **Actionable Inline Error Recovery**: Rather than passive red validation banners, the ticket pairs warnings with one-click self-healing actions (e.g., clicking *"Fit to margin (38 qty)"* instantly adjusts volume to available purchasing power).
3. **Statutory Contract Note & Breakeven Telemetry**: Real-time simulation of brokerage, STT, GST, and SEBI charges alongside explicit net breakeven tick calculation (`+₹1.18`) provides unmatched financial clarity.

## Priority Issues

### [P1] Critical Visual Bug: Global CSS Leakage on Checkboxes
- **What**: `.vaults-toggle-label input[type="checkbox"]` and `.custom-account-chip input[type="checkbox"]` render as bloated 146.5px × 36px white rectangles.
- **Why it matters**: Destroyed layout aesthetics that make the multi-vault allocator look completely broken on first glance.
- **Fix**: Apply an explicit scoped CSS reset in `OrderForm.css`: `width: 16px !important; height: 16px !important; min-height: 16px !important; accent-color: var(--accent-cyan);`.
- **Suggested command**: `/impeccable polish`

### [P1] Cognitive & Ergonomic Defect: Order Pane Vertical Sprawl
- **What**: The Order Form spans over 780px in height, pushing the execution button and telemetry below the fold and forcing vertical viewport scrolling.
- **Why it matters**: In an institutional trading terminal, scrolling the order pane decouples the trader from the live candlestick chart and Level 2 order book, introducing dangerous split-attention cognitive strain.
- **Fix**: Compress ticket to a zero-scroll height of ≤460px by collapsing the multi-vault table into a compact summary pill (`4 Vaults Armed · 75/8/14/2% ▾`) and inlining the intraday advisory notice.
- **Suggested command**: `/impeccable layout`

### [P2] Responsive Defect: 39px Horizontal Overflow at 1280×720 Viewport
- **What**: At 1280px laptop width, `.order-form-container` client width shrinks to 523px while the 2-column grid pushes `scrollWidth` to 562px.
- **Why it matters**: Causes subtle unclipped horizontal layout breakage on standard 13-inch and 14-inch MacBooks.
- **Fix**: Update `OrderForm.css` to wrap `.form-grid.grid-cols-2` at `@media (max-width: 1350px)` or use `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))`.
- **Suggested command**: `/impeccable adapt`

### [P2] Domain Integrity: Spot Indices in Equity Cash Ticket
- **What**: Popular suggestion chips display cash-unorderable benchmark indices (`NIFTY 50`, `BANKNIFTY`, `FINNIFTY`).
- **Why it matters**: Clicking these injects non-tradable spot symbols into an `NSE · EQ` ticket, leading to broker rejection.
- **Fix**: Filter suggestion chips to equity cash symbols, auto-route to ETF proxies (`NIFTYBEES`), or switch product mode to Derivatives (`NRML`).
- **Suggested command**: `/impeccable clarify`

### [P3] Visual & Accessibility Polish: Sub-11px Typography & Inactive Key Hint Contrast
- **What**: 10 micro-typography labels fall below 11px (9px–10.5px), and the inactive `[S]` shortcut key hint fails WCAG AA at `3.30:1`.
- **Why it matters**: Strains eye fatigue during long trading sessions and violates accessibility baselines.
- **Fix**: Elevate micro-badges to 11px floor and boost key-hint opacity from 0.6 to 0.85.
- **Suggested command**: `/impeccable typeset`

## Persona Red Flags

- **Alex (High-Speed Scalper)**: The `Snap to LTP` action is rendered as a 10px text link instead of a prominent 32px tactile target adjacent to the price stepper. Furthermore, the 780px ticket height forces vertical scrolling to click "Execute", costing precious seconds during momentum breakouts.
- **Vikram (Family Wealth Allocator)**: Disabling "Auto-split pro-rata" displays the broker accounts but does not provide an interactive per-account share override input, leaving the allocator unable to execute custom asymmetric allocations within the ticket.
- **Priya (First-Time Multi-Demat Trader)**: The multi-vault allocation table displays aggregated portfolio margin but does not flag when an individual sub-account has insufficient margin for its pro-rata share, creating anxiety that an order might partially reject at broker endpoints.

## Minor Observations
- **Modal Dismissal Inconsistency**: Virtual Contract Note modal listens to `Escape` key, but Safety Confirmation modal requires an explicit button click.
- **Hardcoded Fallback Price**: If `initialPrice` is unavailable, the ticket defaults to `₹1,335.0` instead of querying live market depth.
- **Gamer-style Neon Glows**: `.tx-toggle-btn.buy` and `.execute-order-btn.buy` feature chromatic glow shadows (`rgba(16, 185, 129, 0.45)`) that detract from institutional elegance.
