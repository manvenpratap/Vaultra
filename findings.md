# Findings & Knowledge Base — Kite Advanced Features Suite

## Architecture Notes
- `backend/kite_ext/session.py`: Contains `VaultraKiteSession` with native methods:
  - `virtual_contract_note(params)`
  - `order_margins(params)`
  - `basket_order_margins(params)`
  - `place_autoslice_order(variety, **kwargs)`
  - `get_auction_instruments()`
  - `mf_orders`, `place_mf_order`, `mf_sips`, `place_mf_sip`, `modify_mf_sip`
  - `get_gtts`, `place_gtt`, `modify_gtt`, `delete_gtt`
- `backend/kite_ext/ticker.py`: Contains `AsyncKiteTicker` wrapping Kite WebSocket ticker with `MODE_LTP`, `MODE_QUOTE`, `MODE_FULL`.
- `backend/kite_ext/console.py`: Contains `VaultraConsole` with `tax_pnl`, `pnl`, `ledger`, `tradebook`, `fund_balance`.

## Regulatory & Market Constants (Indian Markets FY 2024-25 / FY 2025-26)
- **STCG (Equity Delivery / Equity MF held < 1 year)**: 20% flat tax rate.
- **LTCG (Equity Delivery / Equity MF held >= 1 year)**: 12.5% tax rate on gains exceeding ₹1,25,000 annual exemption limit.
- **STT (Securities Transaction Tax)**:
  - Equity Delivery Buy & Sell: 0.1% on turnover.
  - Equity Intraday Sell: 0.025% on sell turnover.
  - Futures Sell: 0.02% (or 0.0125%).
  - Options (on premium): 0.1% on sell turnover.
- **Brokerage**: ₹20 or 0.05% per executed order (whichever is lower) for Zerodha intraday/F&O; ₹0 for CNC equity delivery.
- **Exchange Transaction Charges**: NSE: 0.00297%, BSE: 0.00375%.
- **GST**: 18% on (Brokerage + Exchange Txn Charges + SEBI Charges).
- **SEBI Turnover Charge**: ₹10 per crore (0.0001%).
- **Stamp Duty**: Buy side only (Delivery: 0.015%, Intraday: 0.003%, F&O: 0.002% - 0.003%).

## Broker Logo Design & Online Asset CDN Architecture
- **Zerodha Online Mark**: `https://kite.zerodha.com/static/images/kite-logo.svg` (official dual-tone red/orange geometric kite) with Google Favicon CDN (`https://www.google.com/s2/favicons?domain=zerodha.com&sz=128`) fallback.
- **Upstox Online Mark**: `https://assets.upstox.com/content/assets/images/logos/UPSTOX/UPSTOX.png` & `https://assets.upstox.com/website/images/upstox-new-logo.svg` with Google Favicon CDN fallback.
- **Component**: `<BrokerLogo />` with Hallmark Dusk glass badge pills (`.broker-logo-badge`), inline SVG fallback vectors, and native accessibility `title` / `aria-label` tags.
- **Table Integration**: Replaced raw text strings ("ZERODHA" / "UPSTOX") across Holdings, Positions, Mutual Funds, SIPs, Orders, Pro-rata Execution Split, Strategy Matrix, Cross-Vault Matrix, GTT Manager, and Tax-Loss tables.

