# Design System Specification: Vaultra Impeccable System

## 1. Visual Identity & Aesthetic Principles
- **Theme**: Hallmark Dusk (Default Dark Mode Cockpit), Zen Dark, Daylight & Swiss Institutional Themes (`frontend/src/tokens.css`, WCAG AA `>= 4.5:1` verified)
- **Primary Background & Stepped Surface Elevation**: Slate Charcoal `#121417` ground, `#1c1f24` cards (`--bg-card`), `#262a31` elevated hover/popovers (`--bg-card-hover`), and `#e6e8eb` / `#a0a6ae` AA typography in Dark Mode; Clean Editorial Light (`#f8fafc`) in Daylight
- **Mobile & Touch Invariants**: `>= 44px` coarse-pointer touch targets on actionable interactive controls, `16px+` inputs on touch devices, notch/home-bar safe-area padding (`env(safe-area-inset-*)`), verified by `tests/test_03_mobile_first_audit.py`.
- **Surface Cards**: Stepped dark surfaces with subtle hairline borders (`1px solid rgba(255, 255, 255, 0.06)`) and `backdrop-filter: blur(16px)` on floating overlays
- **Accent Colors (Desaturated AA Palette)**:
  - `Brand Accent`: `#93a1d1` (Primary actions, active navigation pills, focus rings)
  - `Cyan / Teal`: `#78b8c8` (Secondary telemetry, option payoffs)
  - `Amber Gold`: `#c9a263` (Warnings, system alerts, held badges)
  - `Profit Mint`: `#5eead4` (Positive returns, buy signals, success toasts)
  - `Loss Rose`: `#fb7185` (Negative returns, sell/reduce signals, risk alerts)
  - `Derivatives Violet`: `#a59ed1` (Options contracts, hedging coverage)
  - `Chart Grid`: `rgba(255, 255, 255, 0.07)` horizontal-only lines (`--chart-grid-h`)

## 2. Typography & Hierarchy
- **Font Stack**: System Monospace (`Fira Code`, `JetBrains Mono`, `Consolas`) for numerical metrics, stock ticks, ROI %, prices, and ticket IDs. Clean Sans-serif (`Inter`, `-apple-system`, `BlinkMacSystemFont`) for navigation headers and labels.
- **Hierarchy Scale**:
  - Large Hero Numbers: `32px - 40px`, `font-weight: 800`
  - Section Headers: `18px - 22px`, `font-weight: 700`
  - Body & Table Text: `13px - 14px`, `font-weight: 500`
  - Micro-Labels & Badges: `10px - 11px`, `font-weight: 700`, `letter-spacing: 0.5px`, `text-transform: uppercase`

## 3. Motion & Micro-Interactions
- **Performance-First Animations**: Zero layout-thrashing `width`/`height` transitions. All bar fills and gauges use hardware-accelerated CSS `transform: scaleX(...)` with `transform-origin: left`.
- **Hover States**: Subtle GPU-accelerated scaling (`transform: translateY(-2px)`), card border glow enhancement, and smooth opacity transitions.

## 4. Impeccable Anti-Pattern Guardrails
- ❌ NO side-tab thick borders (`border-left: 4px solid ...`)
- ❌ NO layout-thrashing property transitions (`transition: width`, `transition: height`, `transition: margin`)
- ❌ NO generic browser colors (`red`, `blue`, `green`)
- ❌ NO dummy/mock placeholder data in production tables
- ❌ NO non-standard contrast below WCAG 4.5:1
