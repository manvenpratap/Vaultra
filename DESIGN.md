# Design System Specification: Vaultra Impeccable System

## 1. Visual Identity & Aesthetic Principles
- **Theme**: Hallmark Dusk (Default Dark Mode Cockpit), Daylight & Swiss Institutional Themes (`frontend/src/tokens.css`, WCAG AA `>= 4.5:1` verified)
- **Primary Background**: Slate Paper (`oklch(17.5% 0.014 268)`) / Deep Slate (`#0b0f19` / `#121827`) in Dark Mode; Clean Editorial Light (`#f8fafc`) in Daylight
- **Mobile & Touch Invariants**: `>= 44px` coarse-pointer touch targets on actionable interactive controls, `16px+` inputs on touch devices, notch/home-bar safe-area padding (`env(safe-area-inset-*)`), verified by `tests/test_03_mobile_first_audit.py`.
- **Surface Cards**: Glassmorphism containers (`background: rgba(18, 24, 39, 0.7)`, `backdrop-filter: blur(12px)`, `border: 1px solid rgba(255, 255, 255, 0.08)`)
- **Accent Colors**:
  - `Cyan Glow`: `#00f5d4` (Primary actions, AI Engine highlights, active tabs)
  - `Amber Gold`: `#ffab00` (Warnings, system alerts, GTT status)
  - `Profit Green`: `#00e676` / `#00c853` (Positive returns, buy signals, success toasts)
  - `Loss Red`: `#ff1744` / `#d50000` (Negative returns, sell/reduce signals, risk alerts)
  - `Derivatives Purple`: `#ba68c8` (Options contracts, hedging coverage)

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
