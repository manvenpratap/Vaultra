import { SectionHelpContent } from '../../components/common/SectionHelpModal';

export const TRADING_AND_VAULT_GUIDES: Record<string, SectionHelpContent> = {
  tradingIndex: {
    title: 'Trade & Orders Hub Overview',
    badge: 'EXECUTION // HUB INDEX',
    summary:
      'Multi-broker order routing workspace supporting Pro-Rata Family Basket Splits, Pre-Trade Discipline & Trap Shield checks, GTC/GTT server-side triggers, trailing stops, and L2 orderflow.',
    diagram: {
      title: 'Multi-Vault Order Execution Pipeline',
      flow: [
        { title: 'Ticket + Strategy Params', sub: 'Symbol, Side, Qty, OrderType', tone: 'indigo' },
        { title: 'Safety & Discipline Gate', sub: 'ATR Fit · Trap Shield · Macro Check', tone: 'amber' },
        { title: 'Hamilton Pro-Rata Split', sub: 'Zero lost fractional lots', tone: 'cyan' },
        { title: 'Concurrent Broker Fire', sub: 'Zerodha + Upstox OMS (<45ms)', tone: 'emerald' },
      ],
    },
    features: ['Single entry hub across Live Terminal, Order Router, GTT Triggers, Trailing Stops, L2 Depth, and 4-Blotter Audit Log.'],
    tips: ['Press B / S inside the Order Router or use the Quick Trade drawer anywhere from Cmd+K.'],
  },

  trading: {
    title: 'Unified Execution Terminal (OMS)',
    badge: 'EXECUTION // MULTI-PANE TERMINAL',
    summary:
      'Full institutional TradingView-style multi-pane cockpit uniting Watchlist, Multi-Timeframe Chart, Order Router, L2 Orderbook OFI, 7-Agent AI Brief Drawer, GTT, Trailing Stop, and Order Audit Books.',
    diagram: {
      title: 'Split-Pane Terminal Synchronization Flow',
      flow: [
        { title: 'Select Watchlist Symbol', sub: 'Sets global terminal symbol', tone: 'indigo' },
        { title: 'Chart + L2 OFI + AI Brief', sub: 'Real-time bid/ask + 7-agent brief', tone: 'cyan' },
        { title: 'Click Bid/Ask Price -> Ticket', sub: 'Prefills Limit price + Stop', tone: 'amber' },
        { title: 'Dispatch & Track Fill', sub: 'Instant Audit Blotter update', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Hamilton Largest-Remainder Allocation Method',
        formula: 'Raw_i = Total_Qty * Weight_i\nAlloc_i = floor(Raw_i), Remaining_Units = Total_Qty - Sum(Alloc_i)\nDistribute +1 unit each to top fractional remainders (Raw_i - Alloc_i)',
        example:
          'Split 10 shares across 3 accounts at weights (50%, 30%, 20%): exact = (5.0, 3.0, 2.0). For 11 shares at (40%, 35%, 25%): raw = (4.4, 3.85, 2.75) -> floors = (4, 3, 2) = 9, leftovers = 2 -> highest remainders (.85, .75) receive +1 -> final (4, 4, 3) = 11 shares exact!',
      },
    ],
    features: ['Drag-resizable workspace panes, pop-out multi-monitor windows, and integrated 7-Agent AI Brief panel.'],
    tips: ['Use the AI Brief panel inside the terminal to inspect Trap Shield status and Half-Kelly ATR sizing before submitting orders.'],
  },

  tradingOrderForm: {
    title: 'Order Router, Discipline Gate & Trap Shield',
    badge: 'EXECUTION // PRE-TRADE SAFETY',
    summary:
      'Pre-trade risk cockpit validating every order against Exposure Coach ceilings, ATR volatility position sizing, RBI/F&O Expiry calendar collisions, Trap Shield checks, and 2026 Indian statutory charges.',
    diagram: {
      title: 'Pre-Trade Guardrail & Fee Audit Flow',
      flow: [
        { title: 'Quantity × Entry Price', sub: 'Gross order notional ₹', tone: 'indigo' },
        { title: '1-Click ATR Risk Fit', sub: 'Risk% × Capital / (1.5 × ATR)', tone: 'cyan' },
        { title: 'Trap Shield + Event Check', sub: 'Spread, ASM/GSM, RBI/Expiry day', tone: 'amber' },
        { title: 'Total Statutory Charges + Fire', sub: 'STT + Stamp + Exch + SEBI + GST', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: '1-Click ATR Risk-Based Quantity Sizing',
        formula: 'Qty = floor((Capital * Max_Risk_Pct) / (ATR_14 * Stop_Multiplier))',
        example:
          'Capital ₹10,00,000, Max Risk 1% = ₹10,000, ATR(14) = ₹22, Stop = 1.5x ATR (₹33) -> Qty = floor(10,000 / 33) = 303 shares. Max adverse stop loss stays strictly <= ₹10,000!',
      },
      {
        name: 'Delivery vs Intraday Statutory Tax Difference',
        formula: 'CNC_Delivery_STT = 0.1% (Buy + Sell)\nMIS_Intraday_STT = 0.025% (Sell side only)',
        example: 'On a ₹2,00,000 equity trade, CNC STT = ₹400 round-trip vs MIS STT = ₹50.',
      },
    ],
    features: ['Live Exposure Coach warnings, 1-click Risk Fit button, Trap Shield badge, and multi-broker account splits.'],
    tips: ['Never override an elevated Trap Shield liquidity warning with a Market (MKT) order—switch to Limit (LMT) or SL-LMT!'],
  },

  tradingCharts: {
    title: 'Live Interactive Charting Workspace',
    badge: 'EXECUTION // PRICE ACTION CHART',
    summary:
      'Interactive multi-timeframe candlestick workspace streaming live NSE/BSE price bars with OHLC crosshair readouts and direct symbol synchronization to the order router.',
    diagram: {
      title: 'OHLCV Bar Ingestion & Chart Sync',
      flow: [
        { title: 'Historical Candle Fetch', sub: '1m / 5m / 15m / 1h / 1D', tone: 'indigo' },
        { title: 'Live Tick Candle Patch', sub: 'WebSocket real-time high/low', tone: 'cyan' },
        { title: 'Price Line -> Order Form', sub: 'Sync entry & stop price levels', tone: 'emerald' },
      ],
    },
    features: ['Responsive vector/canvas zoom, pan, volume bars, and synchronized watchlist symbol switching.'],
    tips: ['Verify higher-timeframe trend (Daily/1H) before fading 5-minute intraday candles.'],
  },

  tradingTrailingStop: {
    title: 'Dynamic Ratchet Trailing Stop-Loss',
    badge: 'EXECUTION // PROFIT PROTECTION',
    summary:
      'Automates a one-way ratcheting stop trigger that moves UP behind rising LONG prices (or DOWN behind falling SHORT prices) while strictly NEVER widening your maximum loss threshold.',
    diagram: {
      title: 'One-Way Ratchet Stop-Loss Progression',
      flow: [
        { title: 'Entry LTP = ₹1,000', sub: 'Initial SL = ₹970 (-3%)', tone: 'indigo' },
        { title: 'Price Rises -> ₹1,080', sub: 'SL Ratchets Up -> ₹1,047.60', tone: 'emerald' },
        { title: 'Price Pulls Back -> ₹1,060', sub: 'SL Stays Locked @ ₹1,047.60!', tone: 'cyan' },
        { title: 'Breach ₹1,047.60', sub: 'Exit locked +₹47.60 gain', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Ratchet Stop Formula (Long Position)',
        formula: 'High_Watermark = max(High_Watermark, Current_LTP)\nNew_Stop = High_Watermark * (1 - Trail_Pct / 100)\nActive_Stop = max(Previous_Stop, New_Stop)',
        example:
          'Bought @ ₹1,000 with 3% trail (SL ₹970). Peak hits ₹1,100 -> Stop ratchets to 1,100 × 0.97 = ₹1,067 (+6.7% profit locked permanently even if market crashes!).',
      },
    ],
    features: ['ATR-assisted distance guidance, live trigger monitoring, and instant stop-distance editing.'],
    tips: ['Set trail distance >= 1.5× ATR(14) so ordinary market noise does not stop you out prematurely.'],
  },

  tradingGtt: {
    title: 'Multi-Vault Good-Till-Triggered (GTT) Engine',
    badge: 'EXECUTION // PERSISTENT TRIGGERS',
    summary:
      'Places persistent exchange/broker-server-side Single or OCO (One-Cancels-Other Stop-Loss + Target) triggers valid up to 365 days across family accounts without keeping terminals open.',
    diagram: {
      title: 'OCO GTT Dual-Bound Bracket Architecture',
      branches: [
        { group: 'Upper Target Leg', items: ['Trigger >= Target Price', 'Fires Limit Profit Sell', 'Auto-cancels lower SL leg'], tone: 'emerald' },
        { group: 'Lower Stop Leg', items: ['Trigger <= Stop Price', 'Fires Protective Sell Limit', 'Auto-cancels upper Target leg'], tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'Risk-to-Reward & Expected Value Check',
        formula: 'RR_Ratio = (Target_Price - Entry) / (Entry - Stop_Price)\nBreakEven_WinRate = 1 / (1 + RR_Ratio)',
        example:
          'Entry ₹500, SL ₹475 (Risk ₹25), Target ₹575 (Reward ₹75) -> R:R = 3.0. Required breakeven win rate = 1 / (1 + 3.0) = 25.0%!',
      },
    ],
    features: ['Create, modify, delete, and replicate Single/OCO triggers across Zerodha and Upstox accounts.'],
    tips: ['Place Limit price 0.3%–0.5% below Trigger price on Stop-Loss GTT orders so gap-downs still fill reliably.'],
  },

  tradingMarketDepth: {
    title: 'L2 Market Depth, OFI, VPIN & Kyle’s λ Microstructure',
    badge: 'EXECUTION // L2 MICROSTRUCTURE',
    summary:
      'Displays live best-5/10/20 Bid and Ask depth levels, computes Top-5 Order Flow Imbalance (OFI), Volume-Synchronized Probability of Informed Trading (VPIN), Kyle’s Lambda (bps price impact), Cumulative Volume Delta (CVD), and Toxic Flow alerts.',
    diagram: {
      title: 'L2 Depth, VPIN Toxicity & Smart Order Routing Flow',
      flow: [
        { title: 'Best 5/10/20 Bids & Asks', sub: 'Sum resting liquidity & spread bps', tone: 'indigo' },
        { title: 'Compute OFI, VPIN & Kyle λ', sub: 'Quantify order-flow toxicity & impact', tone: 'cyan' },
        { title: 'Flag Toxic Flow Warning', sub: 'Warn MARKET orders when VPIN spikes', tone: 'amber' },
        { title: '1-Click Limit @ Mid/Best', sub: 'Populate Order Form inside spread', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Top-5 OFI & VPIN / Kyle’s λ Price Impact',
        formula: 'OFI_Top5 = (BidQty_5 - AskQty_5) / (BidQty_5 + AskQty_5)\nVPIN = |BuyVol - SellVol| / TotalVol (Toxic >= 0.70)\nKyle_Lambda_bps = (Spread_bps / Depth_Notional_Cr)',
        example:
          'Bids 9,000 vs Asks 1,000 -> VPIN = 0.80 (>0.70 TOXIC FLOW). Smart Order Router warns against crossing with blind MARKET orders.',
      },
    ],
    features: ['VPIN toxicity indicator, Kyle’s λ slippage sensitivity in bps, CVD readout, and 1-click bid/ask ladder pricing.'],
    tips: ['When VPIN flashes TOXIC, stage Limit orders near Mid/Microprice instead of firing blind Market sweeps.'],
  },

  tradingAuditLog: {
    title: '4-Blotter Order Books & Execution Audit',
    badge: 'EXECUTION // OMS LEDGER',
    summary:
      'Complete real-time execution audit trail separated into Open/Pending Orders, Executed Fills, Cancelled/Rejected Orders (with exact RMS rejection reasons), and Active Positions.',
    diagram: {
      title: 'Order State Machine Lifecycle',
      flow: [
        { title: 'Submitted -> VALIDATION', sub: 'Risk Guard & Broker Margin', tone: 'indigo' },
        { title: 'OPEN / TRIGGER PENDING', sub: 'Resting on NSE/BSE book', tone: 'cyan' },
        { title: 'COMPLETE (Fill Px)', sub: 'Updates Positions & Ledger', tone: 'emerald' },
        { title: 'REJECTED / CANCELLED', sub: 'RMS margin or user cancel', tone: 'rose' },
      ],
    },
    features: ['Filter across all 5 connected accounts, inspect average fill slippage vs order limit, and cancel open orders inline.'],
    tips: ['Review Rejected messages carefully—most common reasons are insufficient NRML margin or LPP circuit freeze bounds.'],
  },

  vaultsIndex: {
    title: 'Accounts, Risk & Tax Hub',
    badge: 'VAULTS // HUB INDEX',
    summary:
      'Central governance hub uniting Multi-Broker Encrypted Credential Vaults, Portfolio Risk & Markov Regime Monte Carlo, FY25/26 Statutory Tax & Accounting, Daily Safety Guardrails, and System Diagnostics.',
    diagram: {
      title: 'Zero-Trust Vault & Compliance Pillars',
      branches: [
        { group: 'Connectivity & Security', items: ['Zerodha & Upstox Encrypted Vaults', 'Auto TOTP / Session Heartbeat', 'SEBI Static IP Proxy Routing'], tone: 'indigo' },
        { group: 'Risk & Guardrails', items: ['8-Factor Risk Attribution', '3-State Markov Regime MCMC', 'Max Drawdown Kill-Switches'], tone: 'amber' },
        { group: 'Statutory Tax Suite', items: ['FY25/26 Tax-Loss Harvesting', 'Schedule 112A Grandfathering', 'AIS / 26AS Reconciliation'], tone: 'emerald' },
      ],
    },
    features: ['Track live connected broker session counts and jump straight into Risk, Tax, Vaults, or Guardrails.'],
    tips: ['Always reconnect an expired Upstox/Zerodha token first before firing multi-account basket splits or rebalancing orders.'],
  },

  vaults: {
    title: 'Connected Broker Vaults & SEBI Proxy Gateway',
    badge: 'VAULTS // BROKER CONNECTIVITY',
    summary:
      'Manages API keys, Fernet/AES-encrypted credentials, capital split weights, TOTP auto-login refresh, and per-account SEBI static IP forward proxy routing (Upstox).',
    diagram: {
      title: 'Local Zero-Trust Auth & Static IP Egress',
      flow: [
        { title: 'Encrypted SQLite Secrets', sub: 'Fernet AES-128 + HMAC-SHA256', tone: 'indigo' },
        { title: 'Local TOTP Session Engine', sub: 'Generates 6-digit RFC-6238 OTP', tone: 'cyan' },
        { title: 'Optional Static IP Proxy', sub: 'Fixed Mumbai VPS egress IP', tone: 'amber' },
        { title: 'Authenticated Broker Token', sub: 'Multi-account parallel OMS', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Account Margin Utilization %',
        formula: 'Utilization_Pct = (Used_Margin / (Available_Cash + Collateral_Margin)) * 100',
        example: 'Collateral + Cash = ₹5,00,000, Used Margin = ₹3,15,000 -> 63.0% utilized (₹1,85,000 buffer free).',
      },
    ],
    features: [
      'Holder Profile Photo (avatarUrl) rendered in unified rounded-square AccountAvatar with broker corner badge and 300ms delayed hover details popover across all Portfolio, Trading, and Report views.',
      'Vault name and profile photo changes save locally even when the broker connection is not yet verified.',
      'Test Proxy Latency, 1-click Auto-Reconnect Sessions, and custom allocation weight calibration.',
    ],
    tips: ['Keep allocation weights proportional to each account’s free equity + collateral margin so basket splits don’t get partially rejected.'],
  },

  riskCenter: {
    title: 'Institutional Risk Attribution & Greeks',
    badge: 'RISK CENTER // EXPOSURE & GREEKS',
    summary:
      'Decomposes consolidated family risk across 8 structural pillars (HHI concentration, 252-day Nifty Beta, Volatility, VaR 95%, Margin Leverage, Exposure Coach, and live Markov Regime HMM trajectories).',
    diagram: {
      title: '8-Factor Portfolio Risk Engine Flow',
      flow: [
        { title: 'Holdings + MF + Derivatives', sub: 'Unified asset weights', tone: 'indigo' },
        { title: 'Compute HHI & 252D Beta', sub: 'Concentration & market sensitivity', tone: 'cyan' },
        { title: 'Parametric VaR 95% + HMM', sub: 'Downside tail & regime switching', tone: 'amber' },
        { title: 'Actionable Beta Hedge Trigger', sub: 'Open Nifty Hedge Console', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Herfindahl-Hirschman Index (HHI Concentration)',
        formula: 'HHI = Σ_{i=1..N} (Weight_Pct_i)^2  (Range: ~0 to 10,000)',
        variables: ['< 1,500 = Well Diversified', '1,500 – 2,500 = Moderate Concentration', '> 2,500 = Highly Concentrated Single Bets'],
        example: '10 equal 10% stocks: 10 * (10^2) = 1,000 (Diversified). 1 stock at 60% + 4 at 10%: 3,600 + 400 = 4,000 (High Concentration Alert!).',
      },
      {
        name: 'Portfolio 1-Day Parametric VaR (95%)',
        formula: 'VaR_95 = Portfolio_Value * Daily_Sigma * 1.645',
        example: '₹1,00,00,000 portfolio with daily volatility σ = 1.15% -> 95% 1-day VaR = ₹1 Cr × 0.0115 × 1.645 = ₹1,89,175 max expected loss on 19 of 20 normal days.',
      },
    ],
    features: ['Exposure Coach rules, 8-factor subscore breakdown, and integrated Markov Regime trajectory panel.'],
    tips: ['When Portfolio Beta > 1.25 during High-Volatility HMM regimes, run the Beta Hedging Console to size protective puts/futures.'],
  },

  markovRegime: {
    title: 'Markov Regime HMM & Regime-Switching Monte Carlo',
    badge: 'RISK CENTER // BAUM-WELCH HMM',
    summary:
      'Fits a 3-State Gaussian Hidden Markov Model (Bull Low-Vol, Sideways Chop, Bear High-Vol Crisis) via Baum-Welch EM on live ^NSEI + ^INDIAVIX returns and simulates 500 regime-switching Monte Carlo capital paths.',
    diagram: {
      title: '3-State HMM & MCMC Wealth Cone Pipeline',
      flow: [
        { title: 'Live ^NSEI + ^INDIAVIX Series', sub: 'Daily returns + vol feature vectors', tone: 'indigo' },
        { title: 'Baum-Welch 3-State Fit', sub: 'Bull · Chop · Crisis transition P_ij', tone: 'cyan' },
        { title: 'Filtered Today State P(S_t)', sub: 'Forward probability distribution', tone: 'amber' },
        { title: '500-Path MCMC Fan Chart', sub: 'True P5 / P50 / P95 + Regime CVaR', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Markov State Transition Matrix (P_ij)',
        formula: 'P(S_{t+1} = j | S_t = i) = T_{i,j},  where Σ_j T_{i,j} = 1.0\nExpected State Duration (Days) = 1 / (1 - T_{i,i})',
        example:
          'If Bull-state self-persistence T_{Bull,Bull} = 0.96 -> Expected consecutive bull run = 1 / (1 - 0.96) = 25 trading days before regime transition check!',
      },
    ],
    features: ['Interactive 3×3 transition probability heatmap, regime persistence diagnostics, and tail CVaR fan bands.'],
    tips: ['Standard GBM Monte Carlo underestimates crash clustering—regime-switching MCMC captures multi-week VIX crisis persistence realistically.'],
  },

  riskSectors: {
    title: 'Risk Center — Sectors, Alerts & SIP Drift',
    badge: 'RISK CENTER // SECTOR CONCENTRATION',
    summary:
      'Audits sector-level risk exposures across connected vaults, highlights single-sector concentration breaches, and links sector anomalies to systematic MF/SIP inflows.',
    diagram: {
      title: 'Sector Concentration & Policy Cap Check',
      flow: [
        { title: 'Aggregate Equity + MF Sectors', sub: 'GICS / NSE taxonomy', tone: 'indigo' },
        { title: 'Compare Against 25% Cap', sub: 'Identify cyclical clusters', tone: 'amber' },
        { title: 'Generate Hedge / Trim Alerts', sub: 'Target diversification ratios', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Excess Sector Exposure Amount',
        formula: 'Excess_₹ = max(0, Sector_Value - (Total_Portfolio * Cap_Pct))',
        example: 'Total ₹80L, FinTech+Banks ₹26L (32.5%) vs 25% cap (₹20L) -> Excess Exposure = ₹6,00,000.',
      },
    ],
    features: ['Direct drilldown into concentration alerts, top risk contributors, and SIP inflow skew.'],
    tips: ['Avoid letting cyclical sectors (Metals, Realty, PSU Banks) exceed 15% each without defensive offsets.'],
  },

  riskStress: {
    title: 'Risk Center — Crisis Stress & Tail VaR',
    badge: 'RISK CENTER // TAIL RISK TESTING',
    summary:
      'Evaluates tail drawdown vulnerability of the consolidated multi-vault book across COVID-19 (2020), GFC (2008), Taper Tantrum (2013), and custom VIX shock multipliers.',
    diagram: {
      title: 'Portfolio-Wide Stress Multiplier Model',
      flow: [
        { title: 'Asset Class Beta Mapping', sub: 'Large / Mid / Small / Debt', tone: 'indigo' },
        { title: 'Select Historical Crisis', sub: 'COVID · GFC · 2013 · Tech Bust', tone: 'rose' },
        { title: 'Compute Drawdown Bridge', sub: 'Demat Loss + MF Loss + Recovery', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Conditional Tail VaR (CVaR 95%)',
        formula: 'CVaR_95 = Average Loss of Worst 5% Simulated Scenarios',
        example: 'If VaR(95%) = -₹2.1L, CVaR(95%) averages the extreme tail losses beyond the 5th percentile, e.g. -₹3.45L.',
      },
    ],
    features: ['Waterfall drawdown attribution charts, recovery-month projections, and worst-hit sectors.'],
    tips: ['Always keep derivative gross notional within liquid margin levels capable of surviving a 1.5x historical crisis spike.'],
  },

  settings: {
    title: 'System Preferences & Governance Matrix',
    badge: 'SETTINGS // WORKSTATION CONFIG',
    summary:
      'Configures investor risk persona, intraday drawdown circuit breakers, Fernet key management, WebSocket telemetry rates, visual theme palettes, and local LAN mobile pairing.',
    diagram: {
      title: 'Governance Guardrail Enforcement Loop',
      flow: [
        { title: 'Investor Persona + Guardrails', sub: 'Max Drawdown %, Cap, Auto-Cutoff', tone: 'indigo' },
        { title: 'Saved in Backend SQLite/Prefs', sub: 'Synced across browser + mobile', tone: 'cyan' },
        { title: 'Enforced Before Order Dispatch', sub: 'Real-time OMS & Algo block', tone: 'emerald' },
      ],
    },
    features: ['Full preference sync between desktop SPA, FastAPI backend, and paired mobile devices.'],
    tips: ['Configure Investor Risk Profile first so AI Command and MF Drift benchmarks align with your horizon.'],
  },

  settingsGuardrails: {
    title: 'Trading Limits & Execution Guardrails',
    badge: 'VAULTS // SAFETY GUARDRAILS',
    summary:
      'Hard capital safety fuses enforcing daily maximum intraday drawdown kill-switches, per-order rupee caps, daily trade limits, and 15:15 IST intraday MIS square-off cutoffs.',
    diagram: {
      title: 'Intraday Drawdown Circuit Breaker Trigger',
      flow: [
        { title: 'Live MTM Loss Check', sub: 'Realized + Unrealized Session P&L', tone: 'indigo' },
        { title: 'Compare <= -MaxDrawdown%', sub: 'e.g. -2.0% of Total Capital', tone: 'amber' },
        { title: 'TRIP KILL SWITCH', sub: 'Block new entries & flatten MIS', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'Daily Hard Stop Loss Rupee Threshold',
        formula: 'Max_Loss_₹ = Active_Trading_Capital * (Max_Drawdown_Pct / 100)',
        example: 'Capital ₹10,00,000 with Max Drawdown 2.0% -> Hard circuit trips automatically at -₹20,000 intraday loss.',
      },
    ],
    features: ['Configurable drawdown halts, max single-trade capital % limits, and emergency square-off cutoffs.'],
    tips: ['Never widen your daily loss limit mid-session after taking consecutive losses.'],
  },

  settingsSystem: {
    title: 'App Settings, Themes & LAN Gateway',
    badge: 'VAULTS // SYSTEM PREFERENCES',
    summary:
      'Controls Daylight / Dusk / Liquid Glass visual themes, telemetry refresh cadence, instrument logos, notification preferences, and zero-cloud LAN IP pairing for Capacitor mobile apps.',
    diagram: {
      title: 'Zero-Cloud Local LAN Mobile Sync',
      flow: [
        { title: 'Workstation Backend (:8001)', sub: 'Local Mac Wi-Fi LAN IP', tone: 'indigo' },
        { title: 'Encrypted Local Pref Sync', sub: 'Theme · Targets · Watchlists', tone: 'cyan' },
        { title: 'iOS & Android Capacitor App', sub: 'Sub-second local telemetry', tone: 'emerald' },
      ],
    },
    features: [
      'WCAG AA verified Light (Daylight), Dark (Dusk), Swiss, Financial, and Apple Liquid Glass themes.',
      'Optional Docked AI Co-Pilot Telemetry Strip toggle (disabled by default to keep the workspace minimal).',
    ],
    tips: ['Use LAN Gateway pairing on the same Wi-Fi network to stream live positions onto the Android/iOS mobile app without cloud relay.'],
  },

  settingsDiagnostics: {
    title: 'System Health & Broker Diagnostics',
    badge: 'VAULTS // DIAGNOSTICS',
    summary:
      'Monitors backend Uvicorn latency, SQLite persistence status, broker OAuth token validity, WebSocket stream health, NSE market cache freshness, and background scheduler heartbeats.',
    diagram: {
      title: 'End-to-End Subsystem Health Probe',
      flow: [
        { title: 'FastAPI Heartbeat', sub: 'DB & Cache readiness', tone: 'indigo' },
        { title: 'Broker Session Token Audit', sub: 'Zerodha + Upstox token TTL', tone: 'cyan' },
        { title: 'WS Ticker + Algo Scheduler', sub: 'Tick lag & next IST job check', tone: 'emerald' },
      ],
    },
    features: ['Live subsystem health indicators, token expiry countdowns, and cache diagnostic telemetry.'],
    tips: ['Check here first whenever live quotes freeze or Upstox asks for a daily morning OAuth refresh.'],
  },

  reports: {
    title: 'Fiscal Accounting & Statutory Tax Studio',
    badge: 'TAX & REPORTS // WORKSPACE',
    summary:
      'Complete Indian capital-markets tax and reconciliation engine implementing FY25/26 STCG (20%) & LTCG (12.5% above ₹1.25L), Section 112A grandfathering, AIS/26AS verification, FIFO P&L, and Section 194 dividend tracking.',
    diagram: {
      title: 'Tax Compliance & Lot-Matching Pipeline',
      flow: [
        { title: 'Multi-Broker Tradebooks', sub: 'Buy & Sell contract timestamps', tone: 'indigo' },
        { title: 'FIFO Cost Basis Match', sub: 'Oldest buy lots consumed first', tone: 'cyan' },
        { title: 'Classify STCG / LTCG', sub: '< 12M (20%) vs >= 12M (12.5%)', tone: 'amber' },
        { title: 'AIS / Schedule 112A / Harvest', sub: 'ITR-ready export & tax savings', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'FY25/26 Equity STCG & LTCG Tax Rates (Union Budget)',
        formula: 'STCG_Tax = Net_STCG * 20%\nLTCG_Tax = max(0, Net_LTCG - ₹1,25,000) * 12.5%',
        example:
          'Booked ₹80,000 STCG + ₹2,25,000 LTCG -> STCG tax = ₹16,000; LTCG tax = (2,25,000 - 1,25,000) * 12.5% = ₹12,500. Total Tax = ₹28,500.',
      },
    ],
    features: ['9 integrated statutory & backoffice modules plus specialist Indian tax sieves and RFC-4180 CSV/JSON exports.'],
    tips: ['Set your FY date range cleanly at the top filter bar before exporting CSVs for your Chartered Accountant.'],
  },

  reportsHarvesting: {
    title: 'FY25/26 Tax-Loss Harvesting Studio',
    badge: 'TAX // LOSS HARVESTING',
    summary:
      'Scans unrealized losing equity & MF lots to offset realized FY25/26 STCG (20%) or LTCG (12.5%) gains, while pairing correlated liquid proxy stocks so market upside isn’t missed during wash swaps.',
    diagram: {
      title: 'Statutory Section 70/74 Set-Off Hierarchy',
      flow: [
        { title: 'Detect Unrealized Losses', sub: 'Separate STCL vs LTCL lots', tone: 'rose' },
        { title: 'Apply Statutory Set-Off Rule', sub: 'STCL offsets BOTH STCG & LTCG; LTCL offsets ONLY LTCG', tone: 'amber' },
        { title: 'Check Statutory Slippage', sub: 'Harvest only if TaxSaved >> STT+Charges', tone: 'cyan' },
        { title: 'Optional Correlated Proxy Buy', sub: 'e.g. HDFCBANK <-> ICICIBANK', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Net Tax Harvest Alpha (After Transaction Cost)',
        formula: 'Gross_Tax_Saved = Harvested_STCL * 20%  (or LTCL * 12.5%)\nRoundTrip_Cost ≈ Notional * 0.24% (Buy+Sell CNC STT & Fees)\nNet_Harvest_Savings = Gross_Tax_Saved - RoundTrip_Cost',
        example:
          'Sell ₹3,00,000 stock at -₹50,000 STCL loss against realized STCG gains -> Tax Saved = 50,000 × 20% = ₹10,000. Round-trip brokerage/STT ≈ ₹720 -> Net Risk-Free Cash Saved = ₹9,280!',
      },
    ],
    features: ['Live FY realized gain tally, eligible harvesting candidates sorted by net tax rupee savings, and proxy pair suggestions.'],
    tips: ['Always prioritize harvesting Short-Term Capital Losses (STCL) first—under Section 70 they offset BOTH 20% STCG and 12.5% LTCG!'],
  },

  reportsSchedule112a: {
    title: 'Schedule 112A & Jan 31, 2018 Grandfathering Exporter',
    badge: 'TAX // ITR-2 / ITR-3 SCHEDULE 112A',
    summary:
      'Generates exact scrip-wise Schedule 112A LTCG & Schedule 111A STCG statements with January 31, 2018 FMV grandfathering, Section 234C installments, 1-click CA Audit ZIP packs, and a formula-live 4-sheet Excel (.xlsx) Tax Workbook across 35 statutory compliance sieves.',
    diagram: {
      title: 'Section 112A Grandfathered Cost Formula',
      flow: [
        { title: 'Acquired Before Feb 1, 2018?', sub: 'No -> Use Actual Cost; Yes -> Step 2', tone: 'indigo' },
        { title: 'Compute Capped FMV', sub: 'StepA = min(FMV_31Jan2018, SalePrice)', tone: 'cyan' },
        { title: 'Grandfathered Cost', sub: 'Cost_112A = max(ActualPurchase, StepA)', tone: 'amber' },
        { title: 'Taxable LTCG Output', sub: 'SalePrice - TransferExp - Cost_112A', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Statutory Grandfathered Cost Basis u/s 55(2)(ac)',
        formula: 'Cost_of_Acquisition = max(Actual_Cost, min(FMV_31_Jan_2018, Full_Value_of_Consideration))',
        example:
          'Bought TCS in 2015 @ ₹1,200, Jan 31, 2018 FMV = ₹1,550, Sold today @ ₹4,100 -> min(1550, 4100)=1550 -> max(1200, 1550) = ₹1,550 step-up cost basis (saves tax on ₹350/share)! If sold @ ₹1,400: min(1550, 1400)=1400 -> ₹0 artificial loss allowed above cost.',
      },
    ],
    features: ['ISIN-level JSON/CSV export, formula-live 4-sheet .xlsx workbook (Executive Summary + 112A + 111A + 234C), and 35 Indian ITR compliance sieves.'],
    tips: ['Verify corporate splits/bonuses between 2018 and sale date are normalized to split-adjusted quantities before filing ITR.'],
  },

  reportsAis: {
    title: 'AIS (SFT-17) & Form 26AS Reconciliation',
    badge: 'TAX // AUDIT INVARIANTS',
    summary:
      'Reconciles broker realized turnover, STCG/LTCG totals, and dividend credits against Income Tax Department Annual Information Statement (AIS SFT-17) & Form 26AS records to prevent tax notices.',
    diagram: {
      title: 'AIS / Broker Delta Verification Flow',
      flow: [
        { title: 'Broker FIFO Tradebook', sub: 'Aggregated ISIN sales & P&L', tone: 'indigo' },
        { title: 'AIS / SFT-17 Statement', sub: 'Exchange & Depository reported sales', tone: 'cyan' },
        { title: 'ISIN-Level Diff Match', sub: 'Highlight unmapped off-market / Demat transfers', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'SFT-17 Variance Check',
        formula: 'AIS_Variance = Broker_Sale_Consideration - AIS_Reported_Consideration',
        example: 'AIS reports ₹24,10,500 sale value while Broker reports ₹23,60,500 -> Delta = ₹50,000 flags an off-market/IPO/Gifted share sale missing cost in broker ledger.',
      },
    ],
    features: ['Dumbbell diff visualization, SFT-17 mismatch alerts, and TDS credit verification checklist.'],
    tips: ['If AIS shows higher sale value than your broker P&L, add your original IPO allotment or gifted cost basis via Schedule 112A!'],
  },

  reportsPnl: {
    title: 'Realized P&L & FIFO Lot Consumption Ledger',
    badge: 'TAX // REALIZED P&L',
    summary:
      'Matches historical buy lots against closed sells strictly via statutory First-In-First-Out (FIFO) sequencing across Equity, F&O, Currency, Commodity, and Mutual Funds.',
    diagram: {
      title: 'FIFO Lot Matching Engine',
      flow: [
        { title: 'Sort Buy Lots by Date', sub: 'Oldest Buy Tranche -> Queue Front', tone: 'indigo' },
        { title: 'Consume Lots on Sell', sub: 'Calculate Net Proceeds - Buy Cost', tone: 'cyan' },
        { title: 'Compute Holding Days', sub: 'Hold_Days >= 365 -> LTCG else STCG', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'FIFO Multi-Tranche Realized P&L',
        formula: 'Tranche1 (100sh @ ₹200) + Tranche2 (100sh @ ₹260); Sell 150sh @ ₹310:\nCost = (100 × ₹200) + (50 × ₹260) = ₹33,000\nProceeds = 150 × ₹310 = ₹46,500 -> Realized P&L = +₹13,500',
        example: 'Remaining open inventory stays strictly 50 shares @ ₹260 buy basis (not averaged!).',
      },
    ],
    features: ['Segment filter (EQ/FO/MF), sortable columns, and CA-ready CSV download.'],
    tips: ['Always use Tax-P&L FIFO cost basis—never simple average price—for Income Tax computations!'],
  },

  reportsTradebook: {
    title: 'Multi-Broker Execution Tradebook',
    badge: 'REPORTS // TRADEBOOK',
    summary:
      'Unified historical blotter of every exchange-verified trade execution across family accounts with exact Trade ID, Exchange Order ID, timestamp, price, and segment audit trail.',
    diagram: {
      title: 'Exchange Confirmation Normalization',
      flow: [
        { title: 'Zerodha + Upstox Tradebooks', sub: 'Raw exchange contract fills', tone: 'indigo' },
        { title: 'Normalize Symbol & Segment', sub: 'EQ / NFO / BFO / MF', tone: 'cyan' },
        { title: 'Filter, Sort & CSV Export', sub: 'Audit-ready execution archive', tone: 'emerald' },
      ],
    },
    features: ['Fuzzy symbol search, date-range filtering, segment toggles, and RFC-4180 CSV exports.'],
    tips: ['Match Exchange Trade IDs against broker Contract Notes when auditing fractional split fills.'],
  },

  reportsLedger: {
    title: 'Double-Entry Account Cash Ledger',
    badge: 'REPORTS // CASH LEDGER',
    summary:
      'Complete chronological debit/credit accounting ledger showing UPI/NEFT deposits, payouts, MTM settlements, STT/AMC charges, and running net ledger cash balances.',
    diagram: {
      title: 'Running Cash Ledger Identity',
      flow: [
        { title: 'Opening Balance', sub: 'Start-of-period cash', tone: 'indigo' },
        { title: '+ Credits (Payins / Profits)', sub: 'Net inflows & F&O gains', tone: 'emerald' },
        { title: '- Debits (Payouts / Charges / Losses)', sub: 'STT, DP fees, AMC, MTM loss', tone: 'rose' },
        { title: 'Closing Ledger Balance', sub: 'Verified against broker margin', tone: 'cyan' },
      ],
    },
    calculations: [
      {
        name: 'Closing Balance Proof',
        formula: 'Closing_Balance = Opening_Balance + Total_Credits - Total_Debits',
        example: 'Open ₹1,00,000 + Credits ₹3,50,000 - Debits ₹2,15,420 = Closing ₹2,34,580.',
      },
    ],
    features: ['Instant credit/debit reconciliation and hidden DP/AMC fee visibility.'],
    tips: ['Check quarterly Running Account Settlement entries in the ledger to distinguish automated broker bank payouts from trading losses.'],
  },

  reportsToday: {
    title: "Today's Execution Summary",
    badge: 'REPORTS // INTRADAY FILLS',
    summary:
      'Live consolidated view of all today’s filled trades across connected vaults with buy/sell value totals, average fill prices, and net intraday turnover.',
    diagram: {
      title: 'Same-Day Fill Consolidation',
      flow: [
        { title: 'Real-Time Broker Fills', sub: 'Today 09:00–15:30 IST', tone: 'indigo' },
        { title: 'Compute Avg Price & Turnover', sub: 'Sum(Qty × FillPx)', tone: 'cyan' },
        { title: 'Spot Churn or Slippage', sub: 'Review before 15:30 close', tone: 'emerald' },
      ],
    },
    features: ['Consolidated multi-account today-fills tape separated by symbol, side, and vault.'],
    tips: ['Compare Total Intraday Turnover against your fee budget before afternoon re-entries.'],
  },

  reportsFunds: {
    title: 'Fund & Peak Margin Balance Matrix',
    badge: 'REPORTS // MARGIN & COLLATERAL',
    summary:
      'Audits live cash ledger balance, pledged equity/liquid-ETF collateral after haircut, SPAN + Exposure margin utilized, and SEBI peak-margin compliance buffers across every vault.',
    diagram: {
      title: 'SEBI 50:50 Cash-Collateral Margin Rule',
      flow: [
        { title: 'Net Cash Margin', sub: 'Available Cash + Unsettled Payin', tone: 'emerald' },
        { title: 'Pledged Collateral (Post Haircut)', sub: 'Equity/ETF Value × (1 - Haircut%)', tone: 'cyan' },
        { title: 'SPAN + Exposure Utilized', sub: 'F&O open position requirement', tone: 'amber' },
        { title: '50:50 Cash Rule Alert', sub: 'Warn if cash < 50% of overnight NRML', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'Collateral Value After Haircut & SEBI 50:50 Cash Rule',
        formula: 'Effective_Collateral = Market_Value * (1 - Haircut_Pct)\nOvernight_Interest_Free_Max = min(Total_Margin, 2 * Net_Cash)',
        example:
          'Pledged ₹10,00,000 LIQUIDBEES (8% haircut -> ₹9,20,000 collateral) + ₹2,00,000 Cash -> Total ₹11.2L. If NRML margin used = ₹6,00,000 (needs ₹3L cash), short ₹1L cash incurs ~18% p.a. broker delayed-payment interest on that ₹1L shortfall!',
      },
    ],
    features: ['Per-account margin progress bars, collateral breakdown, and cash-ratio adequacy checks.'],
    tips: ['Maintain at least 50% free ledger cash against overnight NRML F&O margins to pay ₹0 delayed-payment interest charges.'],
  },

  reportsDividends: {
    title: 'Section 194 Dividend Income & TDS Studio',
    badge: 'TAX // SECTION 194 DIVIDENDS',
    summary:
      'Tracks domestic corporate dividend payouts per company, monitors the statutory Section 194 ₹5,000 annual TDS threshold (10% deduction above ₹5,000 per issuer), and reconciles AIS dividend credits.',
    diagram: {
      title: 'Section 194 Dividend TDS Threshold Logic',
      flow: [
        { title: 'Aggregate Yearly Div / Issuer', sub: 'Sum across demat lots', tone: 'indigo' },
        { title: 'Check Issuer > ₹5,000?', sub: 'No -> 0% TDS · Yes -> 10% TDS', tone: 'amber' },
        { title: 'Verify Form 26AS Credit', sub: 'Reconcile Net + TDS == Gross', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Section 194 Tax Deducted at Source (TDS)',
        formula: 'If Annual_Dividend_From_Company > ₹5,000:\n  TDS_Deducted = 10% * Annual_Dividend\nNet_Bank_Credit = Annual_Dividend - TDS_Deducted',
        example:
          'Receive ₹8,400 dividend from ITC in FY -> Crosses ₹5,000 threshold -> Company deducts 10% = ₹840 TDS -> Bank receives ₹7,560 net; declare gross ₹8,400 in ITR & claim ₹840 credit.',
      },
    ],
    features: ['Per-issuer TDS flags, portfolio dividend yield metrics, and exportable ITR Income from Other Sources totals.'],
    tips: ['Hold high-dividend yield PSUs cleanly across PANs if total family dividend from one PSU crosses ₹5,000 and you want simplified cashflow.'],
  },
};
