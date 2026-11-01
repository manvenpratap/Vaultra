# MultiTrader Kite Advanced Features Suite — Task Plan

## Goal
Implement the comprehensive suite of advanced Kite Connect v3, KiteTicker WebSocket, and Console Backoffice capabilities on branch `feature/kite-advanced-suite` one by one, thoroughly audited and verified.

## Phases

- [x] **Phase 1: Pre-Trade Virtual Contract Note, Order Margins & Slippage Simulator**
  - [x] Backend: Virtual contract note & margin simulation endpoint (`/api/orders/contract_note`, `/api/orders/margins`) calling Kite's `virtual_contract_note` & `order_margins` with Indian statutory calculation engine fallback.
  - [x] Frontend: Pre-trade cost & breakeven sheet in `TradingTerminal` / `OrderForm` with Kite Iceberg Auto-Slice support.
  - [x] Verification: Unit self-check & commit.
  
- [x] **Phase 2: Sub-Second Live P&L & Multi-Vault MTM Streaming Ticker (WebSocket)**
  - [x] Backend: Wire real-time tick streaming and live MTM aggregation in `backend/market_data/websocket_proxy.py` using `AsyncKiteTicker` and Zerodha quote stream.
  - [x] Frontend: Live MTM telemetry pill in Header with sub-second price pulse and connection status hook (`useLiveMTM`).
  - [x] Verification: Unit self-check & commit.

- [ ] **Phase 3: Automated Tax-Loss Harvesting Engine (FY25/26 Budget Ready)**
  - [ ] Backend: Tax-loss harvesting optimizer endpoint in `/api/reports/tax_harvesting` (STCG 20%, LTCG 12.5% above ₹1.25L exemption, loss offset calculation, paired proxy suggestions).
  - [ ] Frontend: Tax-Loss Harvesting Studio in `Reports.tsx` with estimated tax savings card and harvest actions.
  - [ ] Verification: Self-check test, Playwright screenshot & commit.

- [ ] **Phase 4: Dynamic Trailing Stop-Loss GTT Engine & Multi-Vault GTT Replicator**
  - [ ] Backend: Asynchronous trailing GTT manager (`/api/gtt/trailing`) with auto-ratcheting triggers via `modify_gtt`, plus multi-vault proportional GTT replication (`/api/gtt/replicate`).
  - [ ] Frontend: Trailing SL % toggle and multi-vault replication controls in GTT UI.
  - [ ] Verification: Self-check test, Playwright screenshot & commit.

- [ ] **Phase 5: Mutual Fund "Buy-the-Dip" Smart SIP & Overlap Remediation Execution**
  - [ ] Backend: Smart SIP trigger daemon/endpoints (`/api/mf/smart_sip`) and 1-click scheme consolidation endpoint (`/api/mf/consolidate`).
  - [ ] Frontend: "Smart Dip SIP" manager and "1-Click Consolidate" action inside the MF Overlap Analyzer.
  - [ ] Verification: Self-check test, Playwright screenshot & commit.

- [ ] **Phase 6: Derivatives & F&O Open Interest (OI), Max Pain & Portfolio Beta Hedging**
  - [ ] Backend: Derivatives analytics endpoint (`/api/derivatives/oi_analysis`, `/api/derivatives/hedge_wizard`) with PCR, Max Pain, Buildup matrix, and Delta-neutral portfolio hedge calculator.
  - [ ] Frontend: F&O Analytics & Portfolio Hedging console in `RiskCenter` / `TradingTerminal`.
  - [ ] Verification: Self-check test, Playwright screenshot & commit.

- [ ] **Phase 7: Exchange Auction Market Opportunity Scanner**
  - [ ] Backend: Auction opportunities endpoint (`/api/market/auction_opportunities`) matching `get_auction_instruments()` against user CNC holdings.
  - [ ] Frontend: Auction Yield Scanner card in Portfolio / Trading view.
  - [ ] Verification: Self-check test, Playwright screenshot & commit.

- [ ] **Phase 8: Integration Verification, Documentation & Mandatory Invariants**
  - [ ] Full `npm run build` & Python test suite pass.
  - [ ] Playwright visual verification across desktop and mobile.
  - [ ] Sync README with new capabilities.
  - [ ] Final git check-in & goal completion.
