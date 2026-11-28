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

- [x] **Phase 3: Automated Tax-Loss Harvesting Engine (FY25/26 Budget Ready)**
  - [x] Backend: Tax-loss harvesting optimizer endpoint in `/api/reports/tax-harvesting` (STCG 20%, LTCG 12.5% above ₹1.25L exemption, loss offset calculation, paired proxy suggestions).
  - [x] Frontend: Tax-Loss Harvesting Studio in `Reports.tsx` with estimated tax savings card and wash-sale proxy switches.
  - [x] Verification: Unit self-check & commit.

- [x] **Phase 4: Dynamic Trailing Stop-Loss GTT Engine & Multi-Vault GTT Replicator**
  - [x] Backend: Asynchronous trailing GTT manager (`/api/gtt/trailing`) with auto-ratcheting triggers via `modify_gtt`, plus multi-vault proportional GTT replication (`/api/gtt/replicate`).
  - [x] Frontend: Trailing SL % toggle and multi-vault replication controls in `GTTManager.tsx`.
  - [x] Verification: Unit self-check & commit.

- [x] **Phase 5: Mutual Fund "Buy-the-Dip" Smart SIP & Overlap Remediation Execution**
  - [x] Backend: Smart SIP trigger daemon/endpoints (`/api/mf/smart-sip`) and 1-click scheme consolidation endpoint (`/api/mf/consolidate`).
  - [x] Frontend: "1-Click Consolidate & Merge" action inside the `MFOverlapAnalyzer.tsx`.
  - [x] Verification: Unit self-check & commit.

- [x] **Phase 6: Derivatives & F&O Open Interest (OI), Max Pain & Portfolio Beta Hedging**
  - [x] Backend: Derivatives analytics endpoint (`/api/derivatives/oi-analysis`, `/api/derivatives/hedge-wizard`) with PCR, Max Pain, Buildup matrix, and Delta-neutral portfolio hedge calculator.
  - [x] Frontend: F&O Analytics & Portfolio Hedging console in `DerivativesHedgingConsole.tsx` embedded in `RiskCenter.tsx`.
  - [x] Verification: Unit self-check & commit.

- [x] **Phase 7: Exchange Auction Market Opportunity Scanner**
  - [x] Backend: Auction opportunities endpoint (`/api/market/auction-opportunities`) matching `get_auction_instruments()` against user CNC holdings.
  - [x] Frontend: Auction Yield Scanner card in `AuctionYieldScanner.tsx` embedded in `Portfolio.tsx`.
  - [x] Verification: Unit self-check & commit.

- [x] **Phase 8: Integration Verification, Documentation & Mandatory Invariants**
  - [x] Full `npm run build` & Python test suite pass (`test_kite_advanced_suite.py`).
  - [x] Playwright visual verification across desktop and mobile (all 6 screenshots captured).
  - [x] Sync README with new capabilities.
  - [x] Final git check-in & goal completion.
