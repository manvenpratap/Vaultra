import { SectionHelpContent } from '../../components/common/SectionHelpModal';

export const CORE_AND_PORTFOLIO_GUIDES: Record<string, SectionHelpContent> = {
  cockpit: {
    title: 'Executive Family Cockpit',
    badge: 'HOME // EXECUTIVE OVERVIEW',
    summary:
      'Consolidated multi-vault family command deck combining Zerodha and Upstox equities, mutual fund folios, free margin cash, valuation trajectory, and 8-factor portfolio risk.',
    diagram: {
      title: 'Live Family Net Worth & Risk Aggregation Pipeline',
      caption: 'WebSocket ticks + 15s MF/broker polling merge into single-vault or consolidated family NAV',
      flow: [
        { title: '4 Zerodha + 1 Upstox', sub: 'Holdings, MF units, Free cash', tone: 'indigo' },
        { title: 'Mark-to-Market Engine', sub: 'Qty × Live LTP + MF NAV', tone: 'cyan' },
        { title: 'Capital Spectrum & Trajectory', sub: 'Invested vs Current vs Cash', tone: 'emerald' },
        { title: 'Risk & Regime Guard', sub: 'HHI + 252D Beta + Nifty Trend', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Consolidated Family Net Asset Value (NAV)',
        formula: 'NAV = Sum(Qty_eq * LTP_eq) + Sum(Units_mf * LatestNAV_mf) + AvailableCashCollateral',
        variables: [
          'Qty_eq, LTP_eq = demat equity quantity & live NSE/BSE price',
          'Units_mf, LatestNAV_mf = AMFI/exchange folio units & scheme NAV',
          'AvailableCashCollateral = net ledger cash + pledged haircut-adjusted collateral',
        ],
        example:
          'Equities ₹38,40,000 + Mutual Funds ₹60,89,940 + Free Cash ₹3,70,060 = Total Family NAV ₹1,03,00,000.',
      },
      {
        name: 'Aggregate Portfolio Return %',
        formula: 'Return_Pct = ((Current_NAV - Total_Invested) / Total_Invested) * 100',
        example:
          'Current Value ₹99,29,940 on Cost ₹71,10,000 -> Gain = +₹28,19,940 -> (+28,19,940 / 71,10,000) * 100 = +39.66%.',
      },
    ],
    examples: [
      {
        title: 'Switching Scope from Family to Individual Vault',
        setup: 'Family NAV is ₹1.03 Cr across 5 vaults; Manv vault holds ₹48L.',
        steps: [
          'Select Single Vault -> Manv in the left sidebar scope pill.',
          'All cards, Risk Gauge score, and Quick Trade defaults scope strictly to Manv.',
        ],
        result: 'Zero cross-account spillover when evaluating single-member risk or executing orders.',
      },
    ],
    features: [
      'Real-time WebSocket MTM ticks with 15-second fallback sync for non-streaming MF NAVs.',
      'Interactive Capital Trajectory curves across 1M, 6M, 1Y, 3Y, and ALL horizons.',
      'Global Cmd+K palette, 1-click Quick Trade ticket, and unified AccountAvatar hover cards (300ms delay) on every vault.',
      'Broker Session Loss banner can be minimized into the Sidebar Telemetry Tray and restored anytime.',
      'Optional Docked AI Co-Pilot telemetry strip (off by default; enable in Vaults -> System Settings).',
    ],
    tips: [
      'Press Cmd+K (or Ctrl+K) anywhere to jump directly to any symbol, vault, or analytics module.',
    ],
  },

  cockpitWidgets: {
    title: 'Modular Live Intelligence Deck',
    badge: 'HOME // INTERACTIVE WIDGETS',
    summary:
      'Customizable 12-card live overview summarizing Daily Gain & Loss (today’s MTM delta, gross gains/losses waterfall, winners/drags, and per-vault attribution), Capital Spectrum, Portfolio Movers, Market Mood & FII/DII Flow, Holdings Heatmap, Alpha Sunburst, Vault Margins, 12 Algos, Markov Risk, and Yield/SIP/Tax hubs.',
    diagram: {
      title: 'Summary-to-Workspace Drilldown Architecture',
      flow: [
        { title: 'Live Telemetry Feed', sub: 'Day Quotes, FII/DII, HMM, Algo State', tone: 'cyan' },
        { title: 'Reorderable Widget Deck', sub: 'Show / hide & drag priority', tone: 'indigo' },
        { title: 'Deep-Link Navigation', sub: '1 click to full quant page', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Daily Mark-to-Market Net P&L',
        formula: 'Net_Day_PnL = Sum((LTP_i - PrevClose_i) * Qty_i) + Intraday_Positions_MTM',
        example: 'Equities 1D delta -₹21,984 across 56 priced stocks (12 advancing, 44 declining) + ₹0 intraday F&O = -₹21,984 (-0.77%).',
      },
      {
        name: 'Pooled Algo Margin Recycling Ratio',
        formula: 'Efficiency_Ratio = Sum(Algo_Standalone_Caps) / Peak_Concurrent_Day_Capital',
        example: '₹10,85,000 combined 12-algo capital staggered on ₹3,25,000 margin = 3.34x capital efficiency.',
      },
    ],
    features: [
      'Toggle any card via Customize Deck and reorder by importance; preferences persist across sessions.',
      'Zero hardcoded synthetic fallback metrics: unavailable feeds show explicit offline states.',
    ],
    tips: [
      'Click any summary card header link to jump directly into its dedicated workstation route.',
    ],
  },

  portfolioIndex: {
    title: 'Portfolio & Wealth Hub Overview',
    badge: 'PORTFOLIO // HUB INDEX',
    summary:
      'Unified entry point across Direct Equities, Open F&O Positions, Mutual Funds & SIPs, Fund X-Ray diagnostics, Pro-Rata Family Rebalancing, 20-Year Wealth Projection, and Sovereign Bond/Auction Yields.',
    diagram: {
      title: 'Portfolio Hub Taxonomy',
      branches: [
        { group: 'Direct Markets', items: ['Equity Holdings', 'Open F&O / MIS Positions', 'Bonds & T-Bills Auctions'], tone: 'indigo' },
        { group: 'Mutual Funds & SIPs', items: ['My Funds (Folio Ledger)', 'Scheme Holdings & Profiles', 'My SIPs & Dip-Catcher', 'SIP Sweep & SWP'], tone: 'cyan' },
        { group: 'Fund X-Ray & Modeling', items: ['7 Exclusive X-Ray Modules', 'Hamilton Rebalancer', '6-View Wealth Projection'], tone: 'emerald' },
      ],
    },
    features: ['Switch between Family consolidated and single-vault views without leaving any Portfolio tool.'],
    tips: ['Start with Fund X-Ray -> Overlap Matrix if holding more than 6 mutual fund schemes.'],
  },

  portfolio: {
    title: 'Portfolio & Wealth Engine',
    badge: 'PORTFOLIO // EMBEDDED WORKSPACE',
    summary:
      'Combined workspace view across Equity Holdings, Open Positions, Mutual Funds, SIP mandates, Family Rebalancing, Wealth Trajectory, and Exchange Auctions.',
    diagram: {
      title: 'Asset Aggregation & Drift Pipeline',
      flow: [
        { title: 'Holdings & Folios', sub: 'Eq Demat + MF Units', tone: 'indigo' },
        { title: 'Weight Calibration', sub: 'Actual % vs Target %', tone: 'cyan' },
        { title: 'Hamilton Solver / Harvest', sub: 'Rebalance or Tax-Harvest', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Asset Class Portfolio Weight',
        formula: 'Weight_Pct = (Asset_Current_Value / (Equity_Value + MF_Value + Cash)) * 100',
        example: 'Equities ₹38.4L out of ₹100.0L total = 38.4% equity weight.',
      },
    ],
    features: ['Unified toolbar density toggle (Compact Matrix / Default Ledger / Detailed Cards) and Quick Trade triggers.'],
    tips: ['Use dedicated sidebar routes under Portfolio and Fund X-Ray for zero-scroll single-purpose workspaces.'],
  },

  equityHoldings: {
    title: 'Consolidated Equity Holdings Ledger',
    badge: 'PORTFOLIO // DIRECT EQUITIES',
    summary:
      'Per-vault and family-consolidated NSE/BSE equity holdings ledger tracking buy average, T1/demat quantity, unrealized P&L, day change %, weight %, and 5-model AI Conviction badges.',
    diagram: {
      title: 'Equity P&L & Conviction Evaluation Flow',
      flow: [
        { title: 'Broker Holdings Sync', sub: 'Zerodha CNC + Upstox Demat', tone: 'indigo' },
        { title: 'MTM Valuation', sub: 'Qty × Live LTP vs Avg Cost', tone: 'cyan' },
        { title: 'Day Attribution', sub: 'Qty × (LTP - PrevClose)', tone: 'emerald' },
        { title: 'AI Conviction & Quick Trade', sub: 'Buy/Sell prefilled order drawer', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Unrealized P&L & Return %',
        formula: 'Unrealized_PnL = Qty * (LTP - Avg_Price)\nReturn_Pct = ((LTP - Avg_Price) / Avg_Price) * 100',
        variables: ['Qty = Demat + T1 quantity', 'LTP = Live NSE/BSE Last Traded Price', 'Avg_Price = FIFO weighted buy average'],
        example: '150 RELIANCE @ Avg ₹1,220, LTP ₹1,380 -> P&L = 150 * (1,380 - 1,220) = +₹24,000 (+13.11%).',
      },
      {
        name: 'Intraday MTM Change',
        formula: 'Day_PnL = Qty * (LTP - Prev_Close)',
        example: '150 shares held, Prev Close ₹1,365, LTP ₹1,380 -> Day P&L = 150 * (+15) = +₹2,250.',
      },
    ],
    features: [
      'Filter by symbol, ISIN, or broker vault; collapse/expand individual family accounts.',
      'Sort dynamically by Market Value, Unrealized P&L, Day %, or Weight % and switch between 3 density modes.',
    ],
    tips: ['Keep single-stock weight under 10% of total net worth to avoid idiosyncratic earnings shocks.'],
  },

  openPositions: {
    title: 'Intraday & F&O Open Positions',
    badge: 'PORTFOLIO // LIVE POSITIONS',
    summary:
      'Real-time monitor for active MIS intraday trades, NRML Futures & Options carry positions, net quantity, average entry, overnight vs day MTM, and instant square-off actions.',
    diagram: {
      title: 'Position Netting & MTM Cycle',
      flow: [
        { title: 'MIS / NRML Fills', sub: 'Buy/Sell Qty & Avg', tone: 'indigo' },
        { title: 'Net Exposure', sub: 'BuyQty - SellQty', tone: 'cyan' },
        { title: 'Live MTM Calculation', sub: 'NetQty × (LTP - AvgEntry)', tone: 'amber' },
        { title: 'Square-Off / Convert', sub: 'Opposite market/limit leg', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'F&O / Intraday Net Position MTM',
        formula: 'MTM = (Buy_Value - Sell_Value) + (Net_Qty * LTP)\nShort Position: Net_Qty < 0 -> profits when LTP < Sell_Avg',
        example: 'Short 150 NIFTY 24500 CE @ ₹140 (Sell Value ₹21,000), LTP ₹95 -> MTM = (0 - (-21,000))? Using standard signed formula: CashFlow(+21,000) + (-150 * 95 = -14,250) = +₹6,750 profit.',
      },
    ],
    features: ['One-click opposite-side Quick Trade ticket prefilled with exact Net Qty for instant flattening.'],
    tips: ['Always confirm MIS positions are squared off before 15:15 IST to avoid broker auto-square-off charges (₹50 + GST).'],
  },

  rebalance: {
    title: 'Multi-Vault Rebalancer & Ledoit-Wolf HRP / NCO / Min-CVaR Optimizer',
    badge: 'PORTFOLIO // WEIGHTS & QUANT OPTIMIZER',
    summary:
      'Detects capital weight imbalances across connected family vaults and runs institutional Ledoit-Wolf Shrinkage Covariance optimization (López de Prado HRP, Nested Clustered NCO, or Rockafellar-Uryasev Min-CVaR) on live 1Y equity returns to inspect optimal holding weights and risk contributions.',
    diagram: {
      title: 'Target Drift & Quantitative Weight Optimization Flow',
      flow: [
        { title: 'Current Vault & Equity Weights', sub: 'Sum holdings + 1Y return series', tone: 'indigo' },
        { title: 'Ledoit-Wolf Shrinkage', sub: 'Condition-number stabilized Σ', tone: 'cyan' },
        { title: 'HRP / NCO / Min-CVaR Solve', sub: 'Optimal % + Risk Contrib %', tone: 'amber' },
        { title: 'Tax-Aware Share Rebalance', sub: 'Hamilton split + integer lots', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Vault Capital Drift & HRP Recursive Risk Allocation',
        formula: 'Target_Rupees = Total_Family_Holdings * (Target_Pct / 100)\nw_L / w_R inversely proportional to cluster variance in Ward dendrogram',
        example:
          'Family equity pool ₹50,00,000. Run HRP Optimizer across live equity holdings -> trims high-beta single-stock risk contributions cleanly into defensive low-correlation leaders.',
      },
    ],
    examples: [
      {
        title: 'Equalizing 4 Family Vaults Without Selling Short-Term Winners',
        setup: 'Account A grew 4% overweight due to small-cap rally; Account B is 4% underweight.',
        steps: [
          'Click Save Targets after setting 25% per vault (total = 100.0%).',
          'Prefer allocating fresh monthly savings / SIP surplus into underweight Account B before liquidating <12-month STCG lots in Account A.',
        ],
        result: 'Rebalances family exposure back within ±1% band while deferring 20% STCG tax.',
      },
    ],
    features: ['1-click Equalize Splits, Reset to Holdings, Weight Validation (must equal 100.0%), and Tax-Aware Execution Modal.'],
    tips: ['Rebalance only when any vault drifts beyond ±5% band to avoid unnecessary STT (0.1%) turnover drag.'],
  },

  analyzerOverview: {
    title: 'Wealth Projection — Executive Brief',
    badge: 'WEALTH PROJECTION // OVERVIEW',
    summary:
      'Macro synthesis of multi-horizon compounding trajectories, Portfolio Health Score (0–100), liquid cash runway in months, SIP compounding cone, and consolidated family yields.',
    diagram: {
      title: '20-Year Wealth Compounding & Health Model',
      flow: [
        { title: 'Current Base + Monthly SIP', sub: 'Holdings + Normalized SIP/mo', tone: 'indigo' },
        { title: 'CAGR Scenario Fan', sub: 'Conservative 9% · Base 12% · Bull 15%', tone: 'cyan' },
        { title: 'Health Score Scoring', sub: 'Cash Runway + Diversification + Drift', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Future Value of Base Corpus + Monthly SIP',
        formula: 'FV = P * (1 + r)^t + SIP * (((1 + r_m)^n - 1) / r_m) * (1 + r_m)',
        variables: ['P = Current Corpus', 'r = Annual CAGR (e.g. 0.12)', 'r_m = r/12 (or (1+r)^(1/12)-1)', 'n = Years * 12'],
        example:
          'P = ₹60,00,000, Monthly SIP = ₹1,00,000, r = 12% over t = 10 years -> P grows to ₹1.86 Cr + SIPs grow to ₹2.32 Cr = Total Projected Wealth ₹4.18 Cr.',
      },
      {
        name: 'SIP Liquidity Runway (Months)',
        formula: 'Runway_Months = Available_Free_Cash / Monthly_SIP_Commitment',
        example: 'Free Cash ₹4,20,000 / Monthly SIP ₹1,05,000 = 4.0 Months automated buffer.',
      },
    ],
    features: ['Normalized weekly-to-monthly SIP conversion, multi-scenario wealth cone, and real-time Health Score gauge.'],
    tips: ['Maintain at least 3 months of SIP commitments in liquid cash/overnight funds so market dips never bounce SIP debits.'],
  },

  analyzerAllocation: {
    title: 'Asset Allocation & Drift Matrix',
    badge: 'WEALTH PROJECTION // ALLOCATION',
    summary:
      'Visualizes capital proportions across Direct Equities, Mutual Funds, and Cash Reserves via interactive SVG Donut Orbit and heatmap matrix to spot idle cash drag or over-exposure.',
    diagram: {
      title: 'Asset-Mix Normalization & Cash Drag Check',
      flow: [
        { title: 'Demat Equities', sub: 'Live MTM Value', tone: 'amber' },
        { title: 'Mutual Fund Corpus', sub: 'Units × NAV across folios', tone: 'emerald' },
        { title: 'Cash Collateral', sub: 'Broker ledger balances', tone: 'cyan' },
        { title: 'Drift Diagnostic', sub: 'Compare vs strategic mix', tone: 'indigo' },
      ],
    },
    calculations: [
      {
        name: 'Cash Drag on Annualized Portfolio Return',
        formula: 'Cash_Drag_Bps = Cash_Weight * (Equity_Return - Cash_Yield)',
        example: '15% uninvested cash earning 0% while equities return 12% costs 0.15 * 12% = -1.80% (-180 bps/yr) portfolio drag.',
      },
    ],
    features: ['Toggle between Radial Orbit Donut and Structured Matrix modes with instant slice highlighting.'],
    tips: ['Sweep idle ledger cash >5% into Liquid BeES (LIQUIDBEES / LIQUIDCASE) so cash earns ~6.5% yield while remaining usable as F&O margin collateral.'],
  },

  analyzerVaults: {
    title: 'Multi-Vault Capital Distribution Matrix',
    badge: 'WEALTH PROJECTION // VAULTS',
    summary:
      'Compares equity, mutual fund, margin cash, and return contribution across each family member vault so tax brackets and SIP commitments stay evenly balanced.',
    diagram: {
      title: 'Multi-Account Contribution Breakdown',
      branches: [
        { group: 'Per Vault Split', items: ['Direct Equity Value', 'MF Folio Corpus', 'Free Margin Cash'], tone: 'indigo' },
        { group: 'Tax & Risk Benefit', items: ['₹1.25L LTCG exemption per PAN!', 'Parallel order execution', 'Isolated drawdown risk'], tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Family Tax-Free LTCG Multiplication',
        formula: 'TaxFree_LTCG_Pool = Number_of_Distinct_PAN_Vaults * ₹1,25,000',
        example: '4 distinct PANs (Manv, Nitu, Devendra, Aryan) -> 4 * ₹1,25,000 = ₹5,00,000 tax-free LTCG harvest capacity every Financial Year (saving up to ₹62,500/yr at 12.5%!).',
      },
    ],
    features: ['Side-by-side vault comparison bars, individual account P&L %, and capital share breakdown.'],
    tips: ['Grow long-term core compounders evenly across PAN vaults to legally utilize each family member’s ₹1.25L annual LTCG exemption.'],
  },

  analyzerSectors: {
    title: 'Direct Equity Sector Treemap',
    badge: 'WEALTH PROJECTION // SECTORS',
    summary:
      'Hierarchical D3 treemap and sector concentration table showing how much of your direct capital depends on Financial Services, IT, Healthcare, Auto, Energy, and Capital Goods.',
    diagram: {
      title: 'Demat Sector Concentration Mapping',
      flow: [
        { title: 'Holding Symbol -> NSE Sector', sub: 'Financials, IT, FMCG, etc.', tone: 'indigo' },
        { title: 'D3 Squarified Treemap', sub: 'Area proportional to ₹ value', tone: 'cyan' },
        { title: 'Cap Breach Flag', sub: 'Highlight sectors >25% of portfolio', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'Sector Weight % & Max Limit Check',
        formula: 'Sector_Pct = (Sum(Stocks_in_Sector) / Total_Equity_Value) * 100',
        example: '₹11.4L in HDFC/ICICI/SBI out of ₹38.0L Direct Equity = 30.0% Financials (exceeds prudent 25% sector ceiling).',
      },
    ],
    features: ['Zoomable proportional treemap tiles color-coded by return % and sector share.'],
    tips: ['Cross-check this Demat-only view against Fund X-Ray -> Sector Mix to ensure your Mutual Funds aren’t doubling up on the exact same sector!'],
  },

  analyzerHoldings: {
    title: 'Top Equity Leaders & Weight Concentration',
    badge: 'WEALTH PROJECTION // TOP HOLDINGS',
    summary:
      'Ranks top direct equity positions by rupee value and profit contribution, revealing Pareto 80/20 concentration where a handful of core holdings drive most portfolio variance.',
    diagram: {
      title: 'Top-N Single Stock Risk Audit',
      flow: [
        { title: 'Rank Holdings by ₹ Value', sub: 'Consolidated across all vaults', tone: 'indigo' },
        { title: 'Cumulative Top-5 Share', sub: 'Sum top 5 weights %', tone: 'amber' },
        { title: 'Return Attribution', sub: 'Contribution to Portfolio P&L', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Holding Return Contribution (bps)',
        formula: 'Contribution_Pct = Weight_Pct * Stock_Return_Pct / 100',
        example: 'A 10% position up +40% contributes +4.0% (+400 bps) to total portfolio return.',
      },
    ],
    features: ['Instant visibility into top portfolio winners, concentration tails, and unrealized rupee exposure.'],
    tips: ['When a single stock grows >15% of total equity net worth, consider trailing stop protection or partial profit booking.'],
  },

  analyzerSankey: {
    title: 'Kinetic Capital Sankey Flow',
    badge: 'WEALTH PROJECTION // SANKEY',
    summary:
      'End-to-end money-flow schematic tracing capital from Gross Family Corpus through individual broker accounts (Zerodha/Upstox), into Asset Classes (Equities/MF/Cash) and top instruments.',
    diagram: {
      title: '4-Column Capital Flow Topology',
      flow: [
        { title: 'Col 1: Family Pool', sub: 'Total AUM 100%', tone: 'indigo' },
        { title: 'Col 2: Broker Vaults', sub: 'Manv · Nitu · Dev · Aryan', tone: 'cyan' },
        { title: 'Col 3: Asset Buckets', sub: 'Equities · MF · Cash', tone: 'emerald' },
        { title: 'Col 4: Top Destinations', sub: 'Largest stocks & schemes', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Flow Conservation Identity',
        formula: 'Flow_In(Node) = Flow_Out(Node) = Sum(Connected_Riibbons)',
        example: 'If Family Pool = ₹1.03 Cr, Col 2 ribbons sum to ₹1.03 Cr, and Col 3 ribbons (₹38.4L + ₹60.9L + ₹3.7L) also sum strictly to ₹1.03 Cr.',
      },
    ],
    features: ['Hover any ribbon or node to trace exact rupee paths across accounts and asset buckets.'],
    tips: ['Spot unbalanced silos immediately—for instance, all cash stranded inside a single inactive broker vault.'],
  },

  auctions: {
    title: 'Exchange Auctions & Buyback Tender Scanner',
    badge: 'PORTFOLIO // SPECIAL SITUATIONS',
    summary:
      'Scans NSE/BSE short-delivery auction windows (14:00–14:45 IST) and SEBI open corporate buyback tenders matching stocks you ALREADY hold in connected family Demat accounts.',
    diagram: {
      title: 'Auction / Buyback Net Arbitrage Pipeline',
      flow: [
        { title: 'Scan Live Windows', sub: 'Short-delivery + Buybacks', tone: 'indigo' },
        { title: 'Match Demat T+1 Free Qty', sub: 'Zerodha & Upstox holdings', tone: 'cyan' },
        { title: 'Deduct 2026 Statutory Costs', sub: 'STT, Stamp, DP, Taxes', tone: 'amber' },
        { title: 'Sort Net Yield Curve', sub: 'Trade only net > +0.5% opportunities', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Indicative Net Auction / Tender Yield',
        formula: 'Gross_Spread = (Offer_Price - Current_LTP) * Eligible_Qty\nNet_Yield_₹ = Gross_Spread - (STT + ExchangeTxn + SEBI + DP_Charges + GST)\nNet_Yield_Pct = (Net_Yield_₹ / (Current_LTP * Eligible_Qty)) * 100',
        example:
          'Hold 100 INFIBEAM @ LTP ₹32, Auction Offer ₹33.40 -> Gross +₹140. Less ~₹8.50 charges -> Net +₹131.50 (+4.11% 2-day special yield)!',
      },
    ],
    examples: [
      {
        title: 'Why Negative Yields Appear on the Curve',
        setup: 'An auction notice has Offer Ceiling ₹118 while spot rallied to ₹155.',
        steps: [
          'Gross Spread = ₹118 - ₹155 = -₹37 (-23.87%).',
          'The scanner highlights this in negative territory below 0.0% so you NEVER tender shares below open market price!',
        ],
        result: 'Prevents accidental below-market tenders; only positive above-0% points are actionable.',
      },
    ],
    features: ['D3 smooth MonotoneX yield curve split cleanly at 0.0%, focus telemetry bar, and eligible vault Breakdown.'],
    tips: ['Only shares already settled in your CDSL/NSDL Demat (not T1 unsettled buys) are eligible for NSE short-delivery auction delivery.'],
  },

  mfFolioLedger: {
    title: 'My Funds — Mutual Fund Folio Ledger',
    badge: 'MUTUAL FUNDS // FOLIO LEDGER',
    summary:
      'Consolidated view of every mutual fund scheme held across Zerodha Coin and imported CAMS/KFintech CAS statements, with 1-click Regular-to-Direct switching and CAS parser.',
    diagram: {
      title: 'Folio Lifecycle & Regular-to-Direct Switch Engine',
      flow: [
        { title: 'Coin API + CAS PDF/JSON', sub: 'Holdings, units, buy NAV', tone: 'indigo' },
        { title: 'TER Commission Check', sub: 'Spot 0.8%–1.2% Regular drag', tone: 'amber' },
        { title: 'Exit Load & Tax Preview', sub: 'LTCG >1yr vs STCG <1yr', tone: 'cyan' },
        { title: 'Switch / Invest / SIP', sub: 'Direct Growth execution', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Regular vs Direct Plan Commission Leakage',
        formula: 'Annual_TER_Drag = Corpus * (TER_Regular - TER_Direct)\n10Y_Compounding_Loss ≈ Corpus * ((1+r-TER_D)^10 - (1+r-TER_R)^10)',
        example:
          '₹15,00,000 in Regular fund (TER 1.85%) vs Direct (TER 0.65%): 1.20% drag costs ₹18,000 in Year 1 alone, compounding to >₹3,10,000 over 10 years at 12% gross return!',
      },
    ],
    features: [
      'Filter by scheme, folio, or ISIN; Expand/Collapse per account owner.',
      'Import external CAMS/KFintech CAS PDFs so non-Zerodha folios appear in unified analytics.',
    ],
    tips: ['Always use the "Switch to Direct" tool for units held >12 months (equity) to eliminate trailing commissions under LTCG ₹1.25L exemption!'],
  },

  mfSchemes: {
    title: 'Scheme Holdings & Profiles',
    badge: 'MUTUAL FUNDS // FACTSHEET PROFILES',
    summary:
      'Resolves live monthly AMFI/AMC portfolio disclosures and top-30 equity constituents for every mutual fund you hold, tagged cleanly by Active SIP vs Legacy status and family vault owner.',
    diagram: {
      title: 'AMFI Disclosure & Rupee Look-Through Attribution',
      flow: [
        { title: 'Folio ISIN / Scheme Name', sub: 'From Coin / CAS Ledger', tone: 'indigo' },
        { title: 'Monthly Factsheet Resolver', sub: 'Top 30 Equity Weights %', tone: 'cyan' },
        { title: 'Scaled Rupee Look-Through', sub: 'FolioValue × StockWeight%', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Underlying Stock Rupee Look-Through Value',
        formula: 'Stock_Rupees_in_Scheme = Scheme_Value_₹ * (Disclosed_Stock_Weight_Pct / 100)\nMF_Share_Pct = (Scheme_Value_₹ / Total_MF_Corpus_₹) * 100',
        example:
          'Scheme Value = ₹6,97,748; top holding HDFC Bank = 5.05% -> Your effective HDFC Bank stake inside this scheme = ₹6,97,748 × 0.0505 = ₹35,236.',
      },
    ],
    features: [
      'Filter instantly by All / Active SIP / Legacy schemes or search by fund name, ISIN, or category.',
      'Click "View all 30" inside any card to inspect the complete disclosed equity basket.',
    ],
    tips: ['Check Legacy schemes with <5% portfolio share and overlapping mandates for simplification via Fund Overlap.'],
  },

  mfSips: {
    title: 'My SIPs Schedule & Ledger',
    badge: 'MUTUAL FUNDS // SYSTEMATIC INFLOWS',
    summary:
      'Manages active broker SIP schedules across Zerodha Coin and family vaults with pause/resume, amount modification, and direct ETF sweep redirects.',
    diagram: {
      title: 'Broker SIP Schedule & Redirect Flow',
      flow: [
        { title: 'Active Vault Mandates', sub: 'Zerodha Coin SIP sync', tone: 'indigo' },
        { title: 'Monthly / Weekly Normalization', sub: 'True monthly commitment ₹', tone: 'cyan' },
        { title: 'Modify / Pause / Resume', sub: 'Instant mandate update', tone: 'amber' },
        { title: 'Smart Sweep or Auto-Rebalance', sub: 'Route to low-TER ETF or Dip/Peak', tone: 'emerald' },
      ],
    },
    features: [
      'Step-by-step Pause / Resume / Modify amount & SIP day directly synced with Zerodha Coin.',
      'Vault-grouped monthly & weekly outflow totals with 1-click Smart SIP Sweep.',
    ],
    tips: ['Use the dedicated Auto-Rebalance SIPs sub-menu (/mf/dip-catcher) to automatically scale SIPs up on market dips and down on overbought peaks.'],
  },

  mfDipCatcher: {
    title: 'Auto-Rebalance SIPs (Dip & Peak Engine)',
    badge: 'MUTUAL FUNDS // BIDIRECTIONAL AUTO-REBALANCER',
    summary:
      'Monitors live Nifty 50 intraday moves, 14-day RSI, and India VIX to increase SIP installments on oversold dips (1.20x–1.50x) and suggest decreasing installments on overbought peaks (0.50x–0.85x) while reserving dry powder.',
    diagram: {
      title: 'Bidirectional SIP Auto-Rebalancing Decision Flow',
      flow: [
        { title: 'Nifty 50 + RSI(14) + VIX', sub: 'Real-time market check', tone: 'indigo' },
        { title: 'Dip vs Peak Tier', sub: 'Dip 1.2–1.5x · Peak 0.5–0.85x', tone: 'amber' },
        { title: 'Adjust Allocation', sub: 'Boost Dips / Reserve Dry Powder', tone: 'cyan' },
        { title: 'Superior Unit Efficiency', sub: 'Buy more low, trim euphoria', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Bidirectional Rupee-Cost Averaging & Peak Dry Powder',
        formula: 'Units_Bought = Adjusted_SIP / Current_NAV\nMultiplier = 1.20x–1.50x (Dip Increase) | 1.0x (Neutral) | 0.50x–0.85x (Peak Decrease)',
        example:
          'On a -3% crash (1.50x boost), ₹20,000 becomes ₹30,000 (+50% more units bought cheap). On an overbought RSI>=68 peak (0.70x trim), ₹20,000 steps down to ₹14,000, saving ₹6,000 dry powder for the next dip.',
      },
    ],
    features: [
      'Dedicated Auto-Rebalance SIP screen (/mf/dip-catcher), separate from My SIPs (/mf/sips), driven strictly by live market conditions without holding-age bias.',
      'Bidirectional Market Condition Banner: Live Dip Boost (1.20x–1.50x) on oversold drops and Peak Throttle (0.50x–0.85x) on overbought rallies.',
      'Interactive Scenario Tester (both Crash Dip & Euphoria Peak presets) + IRR Compounding Simulator.',
    ],
    tips: ['Set realistic monthly Max Cap limits (typically 1.5x–2.0x base SIP) and route Peak-trimmed dry powder into Dip Boost days.'],
  },

  mfSweep: {
    title: 'Smart SIP Sweep Engine',
    badge: 'MUTUAL FUNDS // FEE & FACTOR SWEEP',
    summary:
      'Compares any recurring high-TER active mutual fund SIP against ultra-low-cost NSE Nifty/Factor ETFs and lets you pause/redirect future SIP flows without triggering unnecessary capital gains on existing units.',
    diagram: {
      title: 'TER-Aware SIP Redirect Architecture',
      flow: [
        { title: 'Select Active High-TER SIP', sub: 'e.g. TER 0.90%–1.75%', tone: 'rose' },
        { title: 'Match Smart Beta / Index ETF', sub: 'TER ~0.05%–0.30%', tone: 'cyan' },
        { title: 'Project 10Y Fee Savings', sub: 'Compound ΔTER delta', tone: 'amber' },
        { title: 'Pause Old SIP & Start ETF', sub: 'Zero tax hit on old units!', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: '10-Year Compounded Fee Alpha from Lower TER',
        formula: 'Savings_10Y ≈ FV(SIP, r - TER_target, 10) - FV(SIP, r - TER_source, 10)',
        example:
          'Switching a ₹30,000/mo SIP from a 1.15% TER underperforming fund to a 0.08% Nifty/Factor ETF (ΔTER = 1.07% saved/yr @ 12% return) saves ~₹4,12,000 over 10 years!',
      },
    ],
    features: ['Compares Dip-Boosted Sweep Curves via D3 charts and preserves existing tax-free holding periods on legacy units.'],
    tips: ['Always redirect FUTURE SIP installments first before redeeming old units—no exit load and no immediate tax liability!'],
  },

  mfSwp: {
    title: 'Systematic Withdrawal Planner (SWP)',
    badge: 'MUTUAL FUNDS // TAX-OPTIMIZED CASHFLOW',
    summary:
      'Designs monthly retirement/income cashflows from mutual fund holdings by sequencing FIFO redemptions to harvest tax-free ₹1.25L annual LTCG headroom before triggering STCG.',
    diagram: {
      title: 'Tax-Minimized FIFO Sequencing Flow',
      flow: [
        { title: 'Target Monthly Cashflow', sub: 'e.g. ₹50,000/month', tone: 'indigo' },
        { title: 'Classify Purchase Lots', sub: 'LTCG (>=12mo) vs STCG (<12mo)', tone: 'cyan' },
        { title: 'Use ₹1.25L LTCG Allowance', sub: '0% tax up to threshold', tone: 'emerald' },
        { title: 'Execute Ranked Units', sub: 'Minimize net statutory tax', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Net Post-Tax Withdrawal Efficiency',
        formula: 'Units_to_Redeem = Monthly_Cashflow_₹ / Current_NAV\nGain_Realized = Units_to_Redeem * (Current_NAV - Buy_NAV)\nTax = max(0, Total_FY_LTCG - ₹1,25,000) * 12.5% + STCG * 20%',
        example:
          'Withdrawing ₹50,000/mo where gain component is ₹9,500/mo = ₹1,14,000 FY gain. Since ₹1,14,000 < ₹1,25,000 Section 112A exemption, tax payable = ₹0 vs ₹22,800 if redeemed accidentally from <1-year STCG lots!',
      },
    ],
    features: ['Compares Tax-Minimized FIFO vs Pro-Rata naive redemptions side by side with standing SWP registration.'],
    tips: ['Update your "Already Used LTCG Exemption" field if you booked equity profits earlier in the same Financial Year.'],
  },

  mfOverlap: {
    title: 'Pairwise Scheme Overlap Matrix',
    badge: 'FUND X-RAY // OVERLAP MATRIX',
    summary:
      'Measures exact portfolio intersection % across every pair of mutual funds using Min-Weight overlap, surfacing dual active SIPs buying the same stocks twice via chord diagrams and force networks.',
    diagram: {
      title: 'Pairwise Overlap & Dual-SIP Audit Flow',
      flow: [
        { title: 'Extract Top Stocks (Fund A & B)', sub: 'Stock weights w_A(i), w_B(i)', tone: 'indigo' },
        { title: 'Sum Minimum Weights', sub: 'Overlap(A,B) = Σ min(w_A, w_B)', tone: 'cyan' },
        { title: 'Check Concurrent Active SIPs', sub: 'Red ribbons = active dual SIP', tone: 'rose' },
        { title: 'Consolidate Redundant Pair', sub: 'Merge >50% overlap into lowest TER', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Exact Weight Overlap % Formula (Morningstar / SEBI Method)',
        formula: 'Overlap_Pct(A, B) = Σ_{s ∈ (A ∩ B)} min(Weight_A(s), Weight_B(s))',
        variables: ['Weight_A(s) = % weight of stock s inside Scheme A', 'Weight_B(s) = % weight of stock s inside Scheme B'],
        example:
          'Fund A & Fund B both hold 25 identical Nifty Midcap 150 Momentum stocks at identical ~4% average weights -> Σ min(w_A, w_B) = 100.0% overlap! Paying two expense ratios for 1 identical basket.',
      },
    ],
    examples: [
      {
        title: 'Dual Active SIP vs Passive Legacy Overlap',
        setup: 'Two 100% overlapping Midcap Momentum index funds across two accounts with active SIPs running in both.',
        steps: [
          'Crimson Chord Ribbon flags Dual Active SIP Drag.',
          'Stop the higher-TER scheme SIP and consolidate into the lower-cost direct fund.',
        ],
        result: 'Eliminates redundant tracking administration and cuts fee dispersion without losing factor exposure.',
      },
    ],
    features: [
      'Switch seamlessly between Chord Matrix (pairwise overlap flow) and Stock Network (shared cluster topology).',
      'Displays both Shared Constituents (common overlapping stocks) and Remaining / Unique Constituents for each compared fund so you see true diversification alongside duplication.',
    ],
    tips: ['Target pairwise overlap below 25%–30% between any two active equity funds in the same market-cap category.'],
  },

  mfStocks: {
    title: 'Cross-Asset Underlying Stocks',
    badge: 'FUND X-RAY // LOOK-THROUGH EQUITIES',
    summary:
      'Aggregates EVERY stock you hold directly in Demat PLUS indirectly across all mutual funds so hidden single-stock over-exposure (Direct + MF double counting) becomes immediately visible.',
    diagram: {
      title: 'Direct + Indirect Stock Consolidation',
      flow: [
        { title: 'Direct Demat Stock Value', sub: 'CNC Holdings MTM', tone: 'indigo' },
        { title: 'Indirect MF Look-Through', sub: 'Σ (Folio_k × Weight_k(s))', tone: 'cyan' },
        { title: 'Combined True Stake ₹ & %', sub: 'Total Exposure / Equity AUM', tone: 'amber' },
        { title: 'Conflict Resolver', sub: 'Trim redundant direct overlap', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'True Look-Through Single-Stock Exposure',
        formula: 'True_Exposure_₹(s) = Direct_Demat_₹(s) + Σ_k [Scheme_Value_k * (Weight_k(s) / 100)]\nCombined_Pct(s) = (True_Exposure_₹(s) / Total_Equity_Plus_MF_Equity) * 100',
        example:
          'You hold ₹1,50,000 RELIANCE directly + ₹3,10,000 via 6 mutual funds (5.0% avg) = ₹4,60,000 True Stake! Notice even if direct looks small, combined exposure can silently cross 8–10%.',
      },
    ],
    features: ['Filter Direct Equity Conflicts, inspect per-scheme breakdown bars, and launch Resolve Cross-Asset Conflict orders.'],
    tips: ['Use the "Filter Direct Overlaps" toggle before buying new large-cap stocks—many Nifty/ELSS funds already allocate 8–10% to HDFC Bank and Reliance!'],
  },

  mfAllocation: {
    title: 'Look-Through Sector Mix vs Benchmark',
    badge: 'FUND X-RAY // SECTOR ATTRIBUTION',
    summary:
      'Merges direct Demat stocks and mutual fund underlying stocks into unified industry weights and compares each sector directly against Nifty 50 benchmark weights.',
    diagram: {
      title: 'Unified Sector & Active Weight Computation',
      flow: [
        { title: 'Classify Every Holding Sector', sub: 'Direct Eq + MF Look-Through', tone: 'indigo' },
        { title: 'Sum Consolidated Rupee Exposure', sub: 'Per GICS / NSE Industry', tone: 'cyan' },
        { title: 'Subtract Nifty 50 Weight', sub: 'Active Tilt = Portfolio% - Nifty%', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Active Sector Overweight / Deficit %',
        formula: 'Active_Sector_Tilt = Unified_Sector_Pct - Nifty50_Benchmark_Pct',
        example:
          'Financials: Demat ₹1,20,000 + MF ₹6,81,085 = 7.62% portfolio weight vs Nifty 50 ~33.5% = -25.88% underweight (defensive financial tilt), whereas Diversified/Other is +27.7% overcrowded.',
      },
    ],
    features: ['Switch views across Consolidated, Active Risk (±Δ), Direct Demat, and Mutual Funds only.'],
    tips: ['Click any sector rebalancing button to inspect the exact underlying stocks driving an overweight sector.'],
  },

  mfMcap: {
    title: 'SEBI Market-Cap Drift Radar',
    badge: 'FUND X-RAY // CAPITALIZATION DRIFT',
    summary:
      'Measures your true consolidated Large Cap (Top 100 NSE), Mid Cap (101–250), and Small & Micro Cap (251+) split against Conservative (75/20/5), Moderate (60/25/15), and Aggressive (45/35/20) SEBI risk models.',
    diagram: {
      title: 'Normalized Cap Tier Drift Measurement',
      flow: [
        { title: 'Classify Mapped Equity', sub: 'Large (<100) · Mid (101–250) · Small (251+)', tone: 'indigo' },
        { title: 'Normalize Sum to 100%', sub: 'Note unmapped scheme % separately', tone: 'cyan' },
        { title: 'Compute L1 Drift Score', sub: '0.5 × Σ |Actual_i - Target_i|', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Market-Cap Drift Index Formula',
        formula: 'Drift_Score = 0.5 * (|Actual_L - Target_L| + |Actual_M - Target_M| + |Actual_S - Target_S|)',
        variables: ['Target Conservative: 75% / 20% / 5%', 'Target Moderate: 60% / 25% / 15%', 'Target Aggressive: 45% / 35% / 20%'],
        example:
          'Portfolio shows Large 93.17%, Mid 3.14%, Small 3.69% vs Moderate (60/25/15): 0.5 * (|33.17| + |-21.86| + |-11.31|) = 33.17% -> HIGH DRIFT (Large-Cap Heavy).',
      },
    ],
    features: ['Interactive Conservative / Moderate / Aggressive model switcher + expandable Demat vs MF contributor lists.'],
    tips: ['Any schemes lacking monthly disclosures are explicitly flagged as unmapped rather than guessed or fabricated.'],
  },

  mfFactors: {
    title: 'Smart Beta Factor Radar & 3×3 Style Box',
    badge: 'FUND X-RAY // FACTOR & STYLE BOX',
    summary:
      'Maps every mutual fund into a 3×3 Morningstar Style Box (Large/Mid/Small × Value/Blend/Growth) alongside a 5-Factor Quantitative Radar (Quality, Momentum, Value, Low Volatility, Alpha) and Smart Beta ETF hedging blueprints.',
    diagram: {
      title: 'Style Classification & Factor Hedge Pipeline',
      flow: [
        { title: 'SEBI Category & Constituents', sub: 'Map Cap × Value/Blend/Growth', tone: 'indigo' },
        { title: 'Compute 5 Factor Exposures', sub: 'Actual % vs Indian Factor Norm', tone: 'cyan' },
        { title: 'Factor Concentration Index', sub: 'FCI = Sum |Active Factor Tilts|', tone: 'amber' },
        { title: 'ETF Hedge / SIP Sweep', sub: 'Route ETF ticket or redirect SIP', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Factor Concentration Index (FCI) & ETF Gap Sizing',
        formula: 'FCI = 0.5 * Σ |Portfolio_Factor_Pct(f) - Benchmark_Factor_Pct(f)|\nHedge_Capital_₹(f) = Total_MF_Corpus * (max(0, Benchmark(f) - Portfolio(f)) / 100)',
        example:
          'On a ₹60L portfolio, if Quality exposure is 19% vs 28% target (9% deficit): Hedge Gap = ₹60,00,000 * 0.09 = ₹5,40,000 phased via monthly NIFTY200QUALITY30 ETF allocations.',
      },
    ],
    features: ['Click any of the 9 Style Box cells to inspect exact contributing schemes and rupee weights.'],
    tips: ['Avoid letting FCI exceed 15–20 (heavy single-style bias); pair Momentum tilts with Quality or Low-Volatility ETFs.'],
  },

  mfStress: {
    title: 'Crisis & Crash Stress Simulator',
    badge: 'FUND X-RAY // HISTORICAL SHOCKS',
    summary:
      'Stress-tests your actual look-through Direct Equity + Mutual Fund portfolio across historic Indian market drawdowns (COVID-19 2020, 2008 GFC, 2013 Taper Tantrum, IT/Midcap selloffs) with adjustable 0.5x–2.0x severity scaling.',
    diagram: {
      title: 'Look-Through Beta-Scaled Shock Bridge',
      flow: [
        { title: 'Initial Value (Demat + MF)', sub: 'Exact live corpus', tone: 'indigo' },
        { title: 'Apply Direct Equity Shock', sub: 'Per-sector historical beta drawdown', tone: 'rose' },
        { title: 'Apply MF Look-Through Shock', sub: 'Cap + sector sensitivity × Multiplier', tone: 'rose' },
        { title: 'Post-Crash Value + Recovery', sub: 'VaR, Cash Cushion & Recovery Months', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Projected Crisis Drawdown & Recovery Math',
        formula: 'Projected_Loss_₹ = (Direct_Loss + MF_Loss) * Shock_Multiplier\nPost_Shock_NAV = Initial_NAV - |Projected_Loss_₹|',
        example:
          'Initial Portfolio ₹90,00,000 in COVID-2020 scenario (-29.4% blended shock @ 1.0x): Projected Loss = -₹26,46,000 -> Projected Valuation = ₹63,54,000 (~11 months median recovery).',
      },
    ],
    features: ['D3 Financial Bridge Waterfall chart, scenario presets, 0.5x–2.0x stress multiplier, and sector vulnerability ranking.'],
    tips: ['Test 1.5x Severe scenario to verify whether your emergency cash reserve survives without panic-selling equity funds at bottom prices.'],
  },

  mfObservations: {
    title: 'Diagnostic Portfolio Audit Desk',
    badge: 'FUND X-RAY // AI AUDIT',
    summary:
      'Categorizes all mutual fund diagnostic findings into 4 prioritized action buckets: Dual Active SIP Drag, Cross-Asset Equity vs MF Conflicts, Sector/Style Tilts, and Consolidation Actions.',
    diagram: {
      title: 'Diagnostic Severity & Filter Matrix',
      branches: [
        { group: 'CRITICAL', items: ['Dual Active SIP Overlap >= 35%', 'Buying identical basket at double TER'], tone: 'rose' },
        { group: 'WARNING', items: ['Moderate Dual SIP (20%–35%)', 'High single-stock or sector tilt'], tone: 'amber' },
        { group: 'INFO / ACTIONABLE', items: ['Passive legacy holding overlap (0 dual flow)', 'Direct + MF cross-asset resolver ready'], tone: 'cyan' },
      ],
    },
    calculations: [
      {
        name: 'Dual Active SIP Annual Fee Drag',
        formula: 'Monthly_Duplicate_Inflow = min(SIP_A, SIP_B) * Overlap_Pct\nAnnual_Wasted_Fee ≈ (Monthly_Duplicate_Inflow * 12) * ΔTER',
        example:
          'SIP A ₹17,333/mo + SIP B ₹43,333/mo with 100% overlap: ₹17,333/mo (₹2.08L/yr) is purely redundant duplication!',
      },
    ],
    features: ['Filter pills (All Findings / SIP & Overlaps / Cross-Asset Conflicts / Sector & Style Bias) + expandable rationale.'],
    tips: ['Always resolve CRITICAL dual-SIP alerts first—stopping an overlapping recurring debit requires zero exit load or capital gains tax!'],
  },
};
