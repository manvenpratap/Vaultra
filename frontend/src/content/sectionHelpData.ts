import { SectionHelpContent } from '../components/common/SectionHelpModal';

export const SECTION_HELP_DATA: Record<string, SectionHelpContent> = {
  cockpit: {
    title: 'Executive Cockpit',
    badge: 'EXECUTIVE OVERVIEW',
    summary: 'Consolidated real-time family capital intelligence tracking synchronized multi-vault net asset values, active margin deployment, and portfolio risk attribution.',
    features: [
      'Multi-Vault Aggregation: Continuous balance tracking across Zerodha and Upstox family accounts.',
      'Valuation Trajectory: Multi-horizon (1M, 6M, 1Y, 3Y, ALL) compounding equity & mutual fund curves.',
      'Portfolio Risk Index: Real-time 8-factor risk scoring and concentration telemetry.',
      'Quick Trade Dispatch: Pro-rata multi-account order execution drawer.'
    ],
    methodology: [
      {
        label: 'NET ASSET VALUE (NAV)',
        text: 'Calculated as Sum(Equity Holdings MTM + Mutual Fund Units * Latest NAV + Available Cash Collateral) across all connected family vaults.'
      },
      {
        label: 'AGGREGATE RETURN %',
        text: '((Current Net Valuation - Total Invested Capital) / Total Invested Capital) * 100.'
      },
      {
        label: 'SYNC TELEMETRY',
        text: 'Real-time WebSocket streaming aggregated with 15-second polling fallbacks for non-streaming mutual fund holdings.'
      }
    ],
    tips: [
      'Press Cmd+K (or Ctrl+K) anywhere to trigger the Command Palette for instant symbol lookups and vault switching.',
      'Tap any KPI card in the telemetry grid to view detailed sector allocations and concentration breakdown drawers.'
    ]
  },

  portfolio: {
    title: 'Portfolio & Wealth Engine',
    badge: 'WEALTH ALLOCATION & FISCAL HARVESTING',
    summary: 'Institutional multi-asset allocator managing consolidated direct equities, mutual fund SIP schedules, target drift rebalancing, and Union Budget FY25/26 tax-loss harvesting.',
    features: [
      'Consolidated Equity Assets: Real-time price tracking, unrealized P&L, day change, and quantity across family accounts.',
      'Mutual Funds & Smart SIPs: Active SIP schedule run-rates, NAV progression, and automated dip-buying rules.',
      'Target Drift Rebalancer: Real-time drift detection against user-defined target allocation weights with 1-click rebalancing orders.',
      'Tax-Loss Harvesting Studio: Identifies capital loss harvesting opportunities under FY25/26 Budget rules with correlated proxy pairs to prevent market absence.',
      'Exchange Auction Yields: Settlement penalty arbitrage scanner on existing holdings.'
    ],
    methodology: [
      {
        label: 'UNION BUDGET FY25/26 TAX RULES',
        text: 'STCG taxed at flat 20% (held < 12 months). LTCG taxed at 12.5% above the ₹1,25,000 statutory exemption threshold (held >= 12 months).'
      },
      {
        label: 'HAMILTON PRO-RATA REBALANCING',
        text: 'Calculates the target share adjustment per vault based on dynamic holdings weights: Target Units = round((Total Capital * Target Weight) / LTP).'
      },
      {
        label: 'PROXY ASSET PAIRING',
        text: 'Harvesting pairs correlated liquid stocks (e.g. HDFCBANK ↔ ICICIBANK, INFOSYS ↔ TCS) to harvest statutory capital loss without market under-exposure.'
      }
    ],
    tips: [
      'Use the sticky sub-tab bar to quickly switch between Equity Holdings, Mutual Funds, Rebalancing, and Tax Harvesting.',
      'Sort holdings by P&L % or Invested Capital by tapping table column headers.'
    ]
  },

  trading: {
    title: 'Execution Terminal (OMS)',
    badge: 'ORDER MANAGEMENT SYSTEM',
    summary: 'Sub-second multi-broker order execution terminal with automated pro-rata family basket distribution, trailing stop-loss GTT management, and 4-blotter order books.',
    features: [
      'Pro-Rata Slicing: Distribute basket orders across 4 family vaults proportionally based on predefined weights.',
      'Smart Trailing Stop: Ratchets stop-loss triggers upward as market price advances while never widening downside risk.',
      'Multi-Vault GTT Replicator: Deploy exchange-level Good-Till-Triggered orders across multiple broker accounts in one click.',
      'Integrated 4-Blotter Ledger: All Orders, Open/Trigger Pending, Executed Fills, and Rejected/Cancelled audits.'
    ],
    methodology: [
      {
        label: 'HAMILTON LARGEST REMAINDER METHOD',
        text: 'Ensures zero lost shares when distributing fractional orders across family accounts: integer lots are assigned first, and remainders are allocated by descending decimal fractions.'
      },
      {
        label: 'SEBI MARGIN & VIRTUAL CONTRACT NOTE',
        text: 'Calculates exact statutory brokerage, STT (0.1%), Exchange turnover charges, SEBI fees, GST (18%), and Stamp duty before execution.'
      }
    ],
    tips: [
      'Press B for Quick Buy or S for Quick Sell when focused on the execution form.',
      'Use the L2 Market Depth matrix to inspect the best 5 bid/ask levels and volume wall resistance.'
    ]
  },

  quantLab: {
    title: 'Quant Lab & Strategy Studio',
    badge: 'QUANTITATIVE ALGORITHMS & BACKTESTING',
    summary: 'Algorithmic trading laboratory featuring 12 proprietary index option strategies, Smart Money Concepts (SMC) order-block detection, radial option clock flow, and a 13-model institutional backtesting engine.',
    features: [
      '12 Mindfluential Option Algos (IA-1 to IA-12): Intraday Nifty & Sensex option strategies spanning 0 DTE to 4 DTE with nightly capital recycling (~3.3x efficiency).',
      'Smart Money Concepts (SMC): Algorithmic detection of institutional order blocks, Fair Value Gaps (FVG), and liquidity sweeps.',
      'Radial Option Clock: Time-segmented delta OI velocity and institutional call/put volume flow.',
      '13-Model Backtest Engine: Zero look-ahead bias execution, Monte Carlo bootstrap resampling (1,000 iterations), and Walk-Forward analysis.'
    ],
    methodology: [
      {
        label: 'ZERO LOOK-AHEAD BIAS',
        text: 'Signals evaluated at bar t are strictly filled at bar t+1 Open with realistic slippage, avoiding synthetic close fills.'
      },
      {
        label: 'CAPITAL RECYCLING (~3.3x)',
        text: 'Nightly auto-square-off frees 100% of margin before market close, enabling ₹10.85L worth of standalone strategy execution on ₹3.25L capital.'
      },
      {
        label: 'MONTE CARLO BOOTSTRAP (1,000 RESAMPLES)',
        text: 'Resamples trade order sequence 1,000 times to compute 95% confidence worst-case drawdown distributions.'
      }
    ],
    tips: [
      'Switch between 12 Index Algos, SMC Scanner, and Backtester using the sticky mobile sub-tab bar.',
      'Run a Universe Backtest to benchmark all 13 quantitative models across Indian equity archetypes.'
    ]
  },

  vaults: {
    title: 'Vaults & Governance Center',
    badge: 'SECURITY, REGULATION & RISK CONTROLS',
    summary: 'Zero-trust multi-broker credentials vault with AES-256 GCM encryption, SEBI static IP proxy egress compliance, institutional derivatives hedging suite, and execution guardrails.',
    features: [
      'Multi-Broker Credential Isolation: Encrypted client-side storage for Zerodha, Upstox, Angel One, and Groww API keys and TOTP secrets.',
      'SEBI Static IP Proxy Gateway: Dedicated proxy routing (proxy_url) to satisfy SEBI static IP compliance for dynamic broadband users.',
      'Institutional Risk & Hedging: Multi-factor portfolio beta calculation, Black-Scholes options Greeks, and automated delta-neutral hedging wizard.',
      'Execution Guardrails: Capital allocation ceilings, max single-order size limits, and emergency kill switches.'
    ],
    methodology: [
      {
        label: 'SEBI STATIC IP COMPLIANCE',
        text: 'API orders must originate from a registered static IP. MultiTrader routes requests through a configured forward proxy to provide a fixed egress IP.'
      },
      {
        label: 'ZERO-TRUST ENCRYPTION',
        text: 'All account passwords and TOTP keys are encrypted via Fernet (AES-128-CBC with HMAC-SHA256) or AES-256-GCM. Plaintext secrets never touch disk.'
      },
      {
        label: 'PORTFOLIO BETA & VAR',
        text: 'Beta calculated against Nifty 50 over a 252-trading-day rolling window. Value at Risk (VaR 95%) modeled using historical parametric simulation.'
      }
    ],
    tips: [
      'Click "Test Proxy" in the Upstox account modal to measure forward proxy latency and verify the registered egress IP.',
      'Set individual vault capital allocation weights under Connected Vaults to customize order distribution splits.'
    ]
  },

  riskCenter: {
    title: 'Risk & Hedging Center',
    badge: 'INSTITUTIONAL RISK ATTRIBUTION',
    summary: 'Institutional multi-factor risk engine calculating real-time portfolio beta against benchmark indices, 8-factor risk decomposition, Black-Scholes Greeks, mutual fund portfolio overlap, and automated derivative hedging triggers.',
    features: [
      '8-Factor Subscores: Real-time decomposition across Sector Concentration, Single Stock exposure, Volatility, Leverage/Margin, HHI, SEBI MF Band, SIP Overlap, and Cash Buffers.',
      'Portfolio Beta & VaR: 252-day rolling beta estimation and parametric Value at Risk (95% confidence).',
      'Derivatives Hedging Console: Black-Scholes delta-neutral hedge sizing using index futures and options.',
      'Mutual Fund Overlap Analyzer: Detects duplicate stock holdings across AMCs and schemes.'
    ],
    methodology: [
      {
        label: 'HERFINDAHL-HIRSCHMAN INDEX (HHI)',
        text: 'Quantifies portfolio concentration by summing squared percentage weights. HHI < 1500 indicates well-diversified, 1500-2500 moderate, and > 2500 high concentration.'
      },
      {
        label: 'PORTFOLIO BETA SENSITIVITY',
        text: 'Regresses portfolio returns against Nifty 50 over a 252-trading-day window. Beta > 1.0 indicates heightened market sensitivity; < 1.0 indicates defensive posture.'
      },
      {
        label: 'BLACK-SCHOLES GREEKS',
        text: 'Computes analytical Delta, Gamma, Vega, and Theta for active options positions using implied volatility surfaces.'
      }
    ],
    tips: [
      'Use the Derivatives Hedger button to calculate exact Nifty/Sensex lot requirements for hedging downside market risk.',
      'Review high-priority risk alerts at the top of the cockpit to address concentration breaches immediately.'
    ]
  },

  reports: {
    title: 'Reports & Fiscal Ledger',
    badge: 'TAXATION, AUDIT & RECONCILIATION',
    summary: 'Comprehensive financial accounting and statutory audit suite reconciling multi-broker realized P&L, tradebook execution fills, cash ledger balances, and Section 194 dividend compliance.',
    features: [
      'Realized P&L Ledger: Exact profit & loss breakdown by trade, holding duration, and tax category.',
      'Tradebook Blotter: Comprehensive log of executed orders, exchange order IDs, and trade timestamps.',
      'Cash Ledger: Complete accounting of margin debits, credits, fund transfers, and broker charges.',
      'Tax-Loss Harvesting Studio: Capital loss harvesting recommendations under Union Budget rules.',
      'Dividend Tracker: Section 194 TDS deduction ledger and dividend yield cash receipts.'
    ],
    methodology: [
      {
        label: 'FIRST-IN, FIRST-OUT (FIFO)',
        text: 'Statutory Indian tax law mandates FIFO accounting for cost-basis determination on partial liquidations.'
      },
      {
        label: 'SECTION 194 TDS RULES',
        text: 'Domestic equity dividends are subject to 10% TDS when annual receipts from a single company exceed ₹5,000.'
      }
    ],
    tips: [
      'Filter reports by custom date ranges or pre-set Fiscal Years using the date selectors at the top.',
      'Export P&L or Ledger tables to CSV for easy tax filing and chartered accountant review.'
    ]
  },

  settings: {
    title: 'Preferences & System Controls',
    badge: 'INFRASTRUCTURE & ORCHESTRATION',
    summary: 'Hardware-level encryption controls, investor risk profiling, real-time WebSocket telemetry rates, execution safety guardrails, and mobile pairing gateway.',
    features: [
      'Investor Risk Profiling: Calibrate investment horizon, emergency liquidity reserves, and risk reaction profiles.',
      'Execution Safety Guardrails: Maximum intraday drawdown circuit breakers, auto-square-off cutoff timers, and one-click auto-approve tolerances.',
      'WebSocket Telemetry Rates: Switch between high-frequency sub-second streaming and bandwidth-efficient polling modes.',
      'Local LAN Gateway: Seamlessly pair mobile apps over zero-cloud local Wi-Fi without transmitting passwords to external servers.'
    ],
    methodology: [
      {
        label: 'DRAWDOWN CIRCUIT BREAKERS',
        text: 'When net intraday account loss breaches the user-configured max drawdown threshold, automated trading algorithms immediately halt execution.'
      },
      {
        label: 'AUTO-SQUARE-OFF PROTOCOL',
        text: 'Liquidates all intraday MIS and derivative positions at the designated cutoff time (e.g., 15:15 IST) to prevent broker penalty charges.'
      }
    ],
    tips: [
      'Pair mobile devices by scanning the local LAN IP displayed in the Remote Gateway section.',
      'Enable statutory fee previews to verify STT, stamp duty, and exchange turnover charges before firing trades.'
    ]
  },

  algoProtocol: {
    title: 'Institutional Execution & Pre-Deployment Protocol',
    badge: 'SEBI REGULATORY READY',
    summary: 'Compliance standards, execution latency buffers, static IP regulatory mandates, and MultiTrader broker connectivity for the 12-strategy portfolio.',
    features: [
      'Virtual Execution Environment (VEE): SEBI-compliant fixed static IP routing via local daemons with zero third-party cloud leakage.',
      'Market Protection Percentage (MPP): Limit triggers configured with 1.0%-3.0% protection bounds to prevent illiquid slippage.',
      'Intraday Margin Turnover: All 12 algos square off before 15:15 IST, releasing 100% of collateral for the next trading day.',
      'Multi-Broker Orchestration: Validated against AlgoTest benchmarks and natively routed across Zerodha Kite and Upstox.'
    ],
    methodology: [
      {
        label: 'VEE & STATIC IP RESOLUTION',
        text: 'SEBI mandates fixed static IP resolution for all institutional and retail automated trading pipelines. MultiTrader routes broker API sessions through isolated master gateway daemons with zero third-party cloud leakage.'
      },
      {
        label: 'EXECUTION LATENCY & MPP',
        text: 'All intraday orders utilize Market Protection Percentage (MPP = 1.0% to 3.0%) limit triggers rather than raw market fills, protecting fills against illiquid spikes on weekly Sensex and Nifty expiry options.'
      },
      {
        label: 'INTRADAY SETTLEMENT',
        text: 'All 12 strategies close before 15:15 IST. Positions are never carried overnight, freeing 100% of deployed margins for the following session setups. Holiday shifts are dynamically handled by trading one day prior.'
      },
      {
        label: 'MULTI-BROKER COMPATIBILITY',
        text: 'Fully verified against AlgoTest benchmarks and natively deployable through MultiTrader MultiBroker router (Zerodha Kite, Upstox, DhanHQ, AngelOne, Fyers).'
      }
    ],
    tips: [
      'Ensure the active broker vault has sufficient peak day margin (₹3.25L for full allocation) before arming live execution.',
      'Test execution in Paper mode at 09:20 IST to verify sub-second order dispatch timing before switching to live.'
    ]
  },

  mfSchemes: {
    title: 'Scheme Holdings & Profiles Guide',
    badge: 'MUTUAL FUND HOLDINGS & CONSTITUENTS',
    summary: 'Audits each mutual fund scheme in your family folios, resolving live monthly AMC portfolio disclosures, expense ratios (TER), and active vs legacy SIP status.',
    features: [
      'Live Monthly Factsheet Resolution: Automatically fetches disclosed equity constituents from NSE index feeds and AMFI/Groww scheme disclosures.',
      'Direct vs Regular Audit: Highlights expense ratio drag and lets you switch eligible regular plans to direct plans.',
      'Corpus Weighting: Ranks each scheme by its share of your total mutual fund corpus across connected family vaults.'
    ],
    methodology: [
      {
        label: 'CONSTITUENT ATTRIBUTION',
        text: 'Each scheme maps up to its top 30 disclosed equity holdings, weighted by % of scheme AUM and scaled to your invested rupee value.'
      },
      {
        label: 'ACTIVE VS LEGACY TAGGING',
        text: 'Matches folio ISINs and scheme names against active broker SIP mandates to separate ongoing inflows from legacy holdings.'
      }
    ],
    tips: [
      'Click "+N more" on any scheme card to inspect the full top-30 constituent breakdown.',
      'Use "Switch to Direct" in the holdings toolbar to spot Regular-plan commission drag.'
    ]
  },

  mfAllocation: {
    title: 'Sector & Market-Cap Drift Guide',
    badge: 'LOOK-THROUGH ASSET ALLOCATION',
    summary: 'Combines your direct Demat equities and look-through mutual fund holdings into a unified sector and market-cap exposure map.',
    features: [
      'Unified Sector Mix: Compares combined Demat + MF sector weights against Nifty 50 benchmark weights.',
      'Market-Cap Drift Radar: Measures Large Cap (Top 100), Mid Cap (101–250), and Small & Micro Cap (251+) weights against SEBI risk profiles.',
      'Normalized Equity Basis: Percentages sum to 100% across classified equity, with any unmapped MF corpus explicitly noted.'
    ],
    methodology: [
      {
        label: 'DRIFT INDEX',
        text: 'Half the sum of absolute weight deviations across Large, Mid, and Small Cap tiers relative to your selected Conservative, Moderate, or Aggressive target.'
      },
      {
        label: 'LOOK-THROUGH COMBINATION',
        text: 'Direct equity value and underlying MF stock value are summed per sector and cap tier before computing consolidated weights.'
      }
    ],
    tips: [
      'Switch between Conservative (75/20/5), Moderate (60/25/15), and Aggressive (45/35/20) targets to test drift sensitivity.',
      'Expand any sector or cap tier card to inspect the top contributing stocks and mutual fund schemes.'
    ]
  },

  mfFactors: {
    title: 'Factor Radar & Hedging Guide',
    badge: 'SMART BETA & STRESS TESTING',
    summary: 'Deconstructs your unified equity + MF portfolio across 5 quantitative style factors and pairs deficits with actionable Smart Beta ETF hedges and crisis stress simulations.',
    features: [
      '5-Factor Style Radar: Tracks Quality, Momentum, Value, Low Volatility, and Alpha tilts vs benchmark baselines.',
      'Actionable Hedging Blueprint: Route Smart Beta ETF buy orders directly via the Order Router or redirect an existing SIP using Smart SIP Sweep.',
      'Crisis Stress Simulator: Stress-tests your look-through sector and cap exposure against historical market drawdowns.'
    ],
    methodology: [
      {
        label: 'FACTOR CONCENTRATION INDEX (FCI)',
        text: 'Measures aggregate active style tilt across all 5 factors; readings above 14% indicate high single-style cyclicality.'
      },
      {
        label: 'TACTICAL ETF HEDGING',
        text: 'Calculates the rupee capital gap for each underweight factor and sizes a monthly SIP boost into the corresponding NSE Smart Beta ETF.'
      }
    ],
    tips: [
      'Use "Route ETF Order" for immediate lumpsum rebalancing or "SIP Sweep" to reallocate recurring MF inflows.'
    ]
  },

  mfSips: {
    title: 'Active SIPs & Dip-Catcher Guide',
    badge: 'SYSTEMATIC INFLOW AUTOMATION',
    summary: 'Manages your recurring mutual fund SIPs alongside the live Momentum Dip-Catcher engine to deploy opportunistic top-ups during oversold market pullbacks.',
    features: [
      'Live Technical Radar: Monitors Nifty 50 change %, 14-day Wilder RSI, and India VIX to compute a 1.0x–1.5x dip multiplier.',
      'Personalized SIP Recommendations: Automatically reads your active SIPs to suggest 25% dip top-up rules and monthly caps.',
      'Smart SIP Sweep: Redirect high-TER active SIPs into low-cost index or Smart Beta ETFs.'
    ],
    methodology: [
      {
        label: 'DYNAMIC DIP MULTIPLIER',
        text: 'Arms 1.20x (Mild), 1.35x (Oversold), or 1.50x (Severe Shock) capital scaling when Nifty drops >=1%–3%, 14-day RSI falls below thresholds, or India VIX spikes.'
      },
      {
        label: 'IRR ALPHA SIMULATOR',
        text: 'Models multi-year compounding uplift from deploying extra installments during market drawdowns vs static monthly SIPs.'
      }
    ],
    tips: [
      'Use the Scenario Tester buttons to preview how your armed dip rules scale during -1.5%, -2.5%, or -3.5% market drops.'
    ]
  },

  mfSwp: {
    title: 'SWP & Cashflow Planner Guide',
    badge: 'TAX-OPTIMIZED WITHDRAWAL ENGINE',
    summary: 'Plans recurring monthly Systematic Withdrawal cashflows while minimizing short-term and long-term capital gains tax leakage.',
    features: [
      'Tax-Minimized FIFO vs Pro-Rata: Compares unit redemption sequencing to preserve LTCG ₹1.25L annual exemption headroom.',
      'Standing SWP Schedules: Register and execute monthly withdrawal plans with cumulative tax-saved tracking.',
      'Diagnostic Observations: Surfaces actionable portfolio hygiene and fee-reduction opportunities.'
    ],
    methodology: [
      {
        label: 'LTCG EXEMPTION HARVESTING',
        text: 'Prioritizes redeeming units held >12 months up to the annual ₹1.25L LTCG tax-free threshold before touching STCG-taxable lots.'
      }
    ],
    tips: [
      'Enter your already-utilized LTCG exemption for the FY so the optimizer accurately estimates net tax impact.'
    ]
  },

  mfOverlap: {
    title: 'Mutual Fund Overlap & Look-Through Guide',
    badge: 'PORTFOLIO HYGIENE & FACTOR EXPOSURE',
    summary: 'Analyzes underlying stock holdings across all mutual funds to uncover portfolio duplication, cross-asset concentration, and active SIP cash-flow drag.',
    features: [
      'Pairwise Overlap Matrix: Calculates portfolio intersection % and shared holding count between any two mutual funds.',
      'Direct Demat Stock Conflict: Identifies when mutual funds hold identical stocks already present in your direct equity demat accounts.',
      'Sector & Asset Concentration: Aggregates look-through sector weights to detect inadvertent concentration in single industries.',
      '1-Click Folio Optimization: Consolidate overlapping funds and redirect SIP schedules to reduce expense ratio leakage.'
    ],
    methodology: [
      {
        label: 'OVERLAP INDEX FORMULA',
        text: 'Min(Weight in Fund A, Weight in Fund B) summed across all common stocks, normalized between 0% (pure diversification) and 100% (exact duplicate).'
      },
      {
        label: 'DIRECT HOLDING CONFLICTS',
        text: 'Cross-references active Demat holdings against scheme monthly fact sheets to detect hidden single-stock over-allocation.'
      },
      {
        label: 'EXPENSE RATIO DRAG',
        text: 'Eliminates redundant fund holdings to streamline management fees and avoid paying duplicate active management costs for index-like overlap.'
      }
    ],
    tips: [
      'Keep pairwise overlap below 30% to ensure true diversification across fund managers and market caps.',
      'Use the "Consolidate" button on high-overlap pairs (>50%) to switch directly into the lower expense-ratio fund.'
    ]
  }
};
