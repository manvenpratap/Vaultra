import { SectionHelpContent } from '../../components/common/SectionHelpModal';

export const QUANT_LAB_GUIDES: Record<string, SectionHelpContent> = {
  quantLabIndex: {
    title: 'Research & Algos Hub Overview',
    badge: 'QUANT LAB // HUB INDEX',
    summary:
      'Institutional quantitative research workstation featuring the 6-Stage Connected Quant Factory Pipeline Map (/lab) connecting Market Intelligence (7-Agent AI Consensus, Mood, RRG, Macro Timezones, Event Watcher, Second Brain), Alpha Screeners (Multibagger Market Scan, VCP, Stockbee, Kalman & 3-Leg Johansen Pairs, Exhaustion), Options & SMC, 12 Index Algos, and the 27-Model Backtest & Gauntlet Engine.',
    diagram: {
      title: '6-Stage Connected Quant Factory Pipeline',
      flow: [
        { title: '1. Universe & Data Factory', sub: 'Market-Lab 515 · Macro · News', tone: 'indigo' },
        { title: '2. Alpha Discovery', sub: 'Screeners · 7-Agent · SMC', tone: 'cyan' },
        { title: '3. Backtest & 8-Test Gauntlet', sub: 'CPCV/PBO · Romano-Wolf · Gates', tone: 'amber' },
        { title: '4. 4-Rung Promotion & Brain', sub: 'Paper -> Canary -> Live · Journal', tone: 'emerald' },
      ],
    },
    features: [
      'Interactive 6-Stage Connected Quant Factory Pipeline Map linking every research, validation, promotion, and post-mortem stage.',
      'Direct entry cards into all 20+ specialized research, scanner, derivatives, algo, and backtest modules.',
      'Optional Docked AI Co-Pilot telemetry strip (disabled by default; toggle in System Settings).',
    ],
    tips: ['Follow the 4-stage pipeline: screen candidates -> verify robustness in Backtester -> validate in Paper Blotter -> promote to live.'],
  },

  labOpportunities: {
    title: 'Multi-Method Opportunity Finder',
    badge: 'PURPOSE 2 // CONFLUENCE ENGINE',
    summary:
      'Aggregates live breakouts (Minervini VCP), momentum bursts (Stockbee), Market-Lab 5Y swing signals, exhaustion reversals, and cointegrated pairs into an interactive Ease-vs-Upside visual quadrant with progressive matrix reveal.',
    diagram: {
      title: 'Multi-Method Confluence Funnel',
      flow: [
        { title: '5 Live Scanners', sub: 'VCP · Stockbee · Swing · Reversals · Pairs', tone: 'indigo' },
        { title: 'Ease × Upside Scoring', sub: 'Tight stop-loss % + Multi-method overlap bonus', tone: 'cyan' },
        { title: '1-Click Stage or Backtest', sub: 'QuickTrade ticket or 5Y strategy audit', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Setup Ease Score',
        formula: 'Ease = clamp(20..96, 100 - 6.5 * Risk%) + 8 * (Methods - 1)',
        example: 'A VCP + Stockbee overlap with 3.0% stop risk gets 80.5 + 8 = 88.5 Ease Score.',
      },
    ],
    features: ['Visual Confluence Quadrant, animated Method Pipeline diagram, Top-6 visual picks, and Progressive Reveal matrix table.'],
    tips: ['Prioritize top-right quadrant setups where 2+ independent methods fire simultaneously with tight stop-loss risk.'],
  },

  quantLab: {
    title: 'Quant Lab & Strategy Studio',
    badge: 'QUANT LAB // OVERVIEW',
    summary: 'Unified research hub combining algorithmic market scanning, options analytics, 12 automated index strategies, and institutional backtesting.',
    diagram: {
      title: 'Quant Studio Modules',
      flow: [
        { title: 'Market Intel', sub: '7-Agent AI · Mood · RRG', tone: 'indigo' },
        { title: 'Screeners & Options', sub: 'VCP · Kalman/Johansen · SABR', tone: 'cyan' },
        { title: 'Algos & Backtest', sub: '12 Algos · 24+ Models + 8 Tests', tone: 'emerald' },
      ],
    },
    features: ['Zero look-ahead backtests, empirical statutory fee deductions, and closed-loop post-mortem learning.'],
    tips: ['Use the top Header Guide button on any Research page to inspect that screen’s exact formulas and examples.'],
  },

  labSignals: {
    title: '7-Agent Consensus Desk & 5-Desk Liquidity Scanner',
    badge: 'MARKET INTEL // AI SIGNALS',
    summary:
      'Runs every stock through a 7-Agent Quantitative Consensus Desk (Scout, Technical Analyst DMI/ADX/ROC/HV, L2 Orderflow OFI, Risk Manager, Execution Officer 2026 STT-adjusted expectancy, Journaler empirical prior + news catalysts, Portfolio Manager Half-Kelly vote) plus a 5-Desk NSE rupee-turnover liquidity scan.',
    diagram: {
      title: 'Spotter -> Closer 7-Agent Quantitative Pipeline',
      flow: [
        { title: '1. Scout & Tech (ADX/DMI/HV)', sub: 'Trend + Vol + 52W Location', tone: 'indigo' },
        { title: '2. L2 OFI & Journaler Prior', sub: 'Orderbook + 20D Hit Rate + News', tone: 'cyan' },
        { title: '3. Execution Fee Sieve', sub: 'Empirical Edge - 2026 STT/Fees', tone: 'amber' },
        { title: '4. PM Half-Kelly + Stage Ticket', sub: 'Auto-archived to Second Brain', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Half-Kelly Position Fraction & 2026 Net Expectancy',
        formula: 'Full_Kelly f* = (p * b - q) / b   where b = AvgWin / AvgLoss, q = 1 - p\nHalf_Kelly = 0.5 * f*  (capped strictly <= 15% per trade)\nNet_Expectancy = Gross_20D_Expectancy - Statutory_RoundTrip_Drag_Pct',
        example:
          'Win probability p = 58%, Win/Loss ratio b = 1.65: Full Kelly = (0.58*1.65 - 0.42)/1.65 = 32.5%. Half-Kelly = 16.25%, Risk-Capped at 15% (~₹1.5L on ₹10L book)! After ~0.24% CNC statutory drag, Net Edge = +1.85% -> BUY SIGNAL.',
      },
    ],
    features: ['Concurrently scans Nifty Largecap, Midcap/IT, Defence & Railways, Pharma, and Energy/Auto desks via 5-Desk Scanner.'],
    tips: ['Click "Stage Ticket" right inside the PM Verdict to prefill Order Router with Half-Kelly size and ATR Stop-Loss.'],
  },

  labMood: {
    title: 'Market Mood, Advance/Decline Breadth & FII Flow',
    badge: 'MARKET INTEL // REGIME & FLOW',
    summary:
      'Combines NSE 500 advance/decline market breadth, India VIX regime volatility, Nifty 50 25-day distribution day count, FII cash & index-futures long/short ratio, and sector leadership heat.',
    diagram: {
      title: 'Market Posture Regime Classification',
      flow: [
        { title: 'Nifty Trend + Distribution Days', sub: 'Institutional selling count (25D)', tone: 'indigo' },
        { title: 'India VIX + Advance/Decline', sub: 'Fear index + broad participation', tone: 'cyan' },
        { title: 'FII Cash & Futures Ratio', sub: 'Smart-money hedging posture', tone: 'amber' },
        { title: 'Equity Exposure Cap %', sub: '100% Bull -> 25% Correction', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'FII Index Futures Long Ratio & Breadth Health',
        formula: 'FII_Long_Pct = (FII_Long_Contracts / (FII_Long_Contracts + FII_Short_Contracts)) * 100\nAD_Ratio = Advancing_Stocks / Declining_Stocks',
        example: 'FII Long = 62,000 vs Short = 1,38,000 -> Long Ratio = 31.0% (Heavy FII Hedging); Nifty breadth drops below 0.55 AD -> Reduce leveraged breakouts.',
      },
    ],
    features: ['Real-time Nifty regime banner synced with Header pulse + sector breadth strip.'],
    tips: ['Highest breakout win-rates occur when Market Mood is Uptrend AND FII Long Ratio crosses above 45% rising.'],
  },

  labRrg: {
    title: 'Relative Rotation Graph (JdK RRG™ Sector Quadrants)',
    badge: 'MARKET INTEL // SECTOR ROTATION',
    summary:
      'Plots all NSE sector indices on two normalized orthogonal axes—JdK RS-Ratio (relative strength trend vs Nifty 50) and JdK RS-Momentum (rate-of-change acceleration)—revealing clockwise sector rotation.',
    diagram: {
      title: 'Clockwise 4-Quadrant Sector Cycle vs Nifty 50 (Center 100, 100)',
      branches: [
        { group: 'Top-Right: LEADING', items: ['RS-Ratio > 100 & RS-Mom > 100', 'Strongest institutional leaders'], tone: 'emerald' },
        { group: 'Bottom-Right: WEAKENING', items: ['RS-Ratio > 100 & RS-Mom < 100', 'Trend intact, momentum fading — tighten stops'], tone: 'amber' },
        { group: 'Bottom-Left: LAGGING', items: ['RS-Ratio < 100 & RS-Mom < 100', 'Avoid new long swings'], tone: 'rose' },
        { group: 'Top-Left: IMPROVING', items: ['RS-Ratio < 100 & RS-Mom > 100', 'Early turnarounds entering leadership!'], tone: 'cyan' },
      ],
    },
    calculations: [
      {
        name: 'JdK RS-Ratio & RS-Momentum Normalization',
        formula: 'RS_Raw = (Sector_Index / Nifty_50) * 100\nJdK_RS_Ratio = 100 + ((EMA_Short(RS_Raw) - Mean_RS) / StdDev_RS) * 10\nJdK_RS_Momentum = 100 + ((RateOfChange(RS_Ratio) - Mean_ROC) / StdDev_ROC) * 10',
        example: 'Nifty PSU Bank moves from (97.2, 102.4) [Improving] -> (101.8, 103.5) [Leading] while Nifty IT drops to (101.1, 97.6) [Weakening] -> Rotate fresh capital out of IT longs into PSU Banks!',
      },
    ],
    features: ['Interactive animated multi-week tail trails slider + quadrant table ranking every NSE sector.'],
    tips: ['Watch vectors hooking UP and RIGHT inside the Improving quadrant—those catch early multi-week institutional rotations!'],
  },

  labTimezone: {
    title: 'Global Timezones Macro Lead-Lag Radar',
    badge: 'MARKET INTEL // MACRO CORRELATION',
    summary:
      'Tracks live market clocks and returns across US (S&P 500, NASDAQ), Europe (DAX, FTSE), and Asia (Nikkei, Hang Seng, GIFT Nifty) alongside Crude, Gold, US10Y, and USD/INR to estimate opening Nifty gap probabilities.',
    diagram: {
      title: 'Overnight Global Session -> NSE Open Cascade',
      flow: [
        { title: 'US Close (01:30 IST)', sub: 'NASDAQ + S&P 500 + US10Y Yield', tone: 'indigo' },
        { title: 'Asia Early Open (05:30 IST)', sub: 'Nikkei + Crude + USD/INR + GIFT', tone: 'cyan' },
        { title: 'Empirical OLS Beta Bridge', sub: 'Overnight Factor -> Nifty Gap %', tone: 'amber' },
        { title: 'NSE Pre-Open (09:00 IST)', sub: 'IT vs Banks gap sensitivity alerts', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Expected Overnight NSE Opening Bias',
        formula: 'Nifty_Implied_Gap ≈ β_SPX * SPX_Ret + β_Crude * Brent_Delta + β_INR * USDINR_Delta',
        example: 'NASDAQ +1.8%, Brent Crude -2.1%, USD/INR flat -> Nifty IT carries high positive beta (+0.68 to NASDAQ); Auto/Aviation benefits from lower crude -> Bullish Pre-Open bias.',
      },
    ],
    features: ['Live DST-aware market open/closed timers and cross-asset regression betas.'],
    tips: ['Check Crude Oil & USD/INR overnight spikes before sizing gap-sensitive OMCs, Paints, or IT futures at 09:15 IST.'],
  },

  labNews: {
    title: 'Institutional Market News & Sentiment Engine',
    badge: 'MARKET INTEL // NEWS TELEMETRY',
    summary:
      'Aggregates Dalal Street corporate announcements, RBI macro releases, FII regulatory updates, and financial feeds scored quantitatively via domain sentiment dictionaries.',
    diagram: {
      title: 'Catalyst Extraction & Sentiment Pipeline',
      flow: [
        { title: 'Live RSS & Exchange Feeds', sub: 'NSE Corp · Macro · Sector News', tone: 'indigo' },
        { title: 'Ticker & Theme Entity Tagging', sub: 'Link articles to your symbols', tone: 'cyan' },
        { title: 'Lexicon Polarity Score (-1..+1)', sub: 'Bullish · Neutral · Bearish Risk', tone: 'emerald' },
      ],
    },
    features: ['Filter by Bullish / Bearish catalyst impact and search directly by company name.'],
    tips: ['Pair high negative news catalyst alerts with Technical Breakdowns before scaling into falling knives.'],
  },

  labCalendar: {
    title: 'Macro Hazard, RBI Policy & F&O Expiry Calendar',
    badge: 'MARKET INTEL // EVENT SENTINEL',
    summary:
      'Maps monthly NSE/BSE Equity & Index F&O expiry days, SEBI T+1/holiday settlement shifts, RBI MPC rate meetings, Union Budget dates, US FOMC, and quarterly earnings clusters.',
    diagram: {
      title: 'Event Risk Window Protection Logic',
      flow: [
        { title: 'Exchange & Macro Schedule', sub: 'Expiry · RBI MPC · FOMC · Holidays', tone: 'indigo' },
        { title: 'Holiday Preponement Detector', sub: 'Weekly expiry shifts 1 day early', tone: 'amber' },
        { title: 'Gamma & Overnight Risk Flag', sub: 'Triggers Pre-Trade Event Advisory', tone: 'rose' },
      ],
    },
    features: [
      'Active News-Candle Event Watcher highlighting live macro/earnings candles and real-time volatility windows.',
      'Countdown alerts for active expiry shifts and high-volatility macro policy announcements.',
    ],
    tips: ['Never sell naked unhedged overnight strangles 24 hours ahead of RBI MPC or US CPI/FOMC windows.'],
  },

  labBrain: {
    title: 'Strategy Second Brain & Survival ROI Audit',
    badge: 'MARKET INTEL // CLOSED-LOOP LEARNING',
    summary:
      'Stores searchable markdown trading post-mortems, automatically archives high-conviction 7-Agent signal logs, diagnoses closed-loop trade failures, and tracks rolling Strategy Survival ROI (win-rate & expectancy decay).',
    diagram: {
      title: 'Closed-Loop Quant Edge Feedback Cycle',
      flow: [
        { title: 'Executed Trade / AI Signal', sub: 'Entry rationale & parameters', tone: 'indigo' },
        { title: 'Post-Mortem Outcome Attribution', sub: 'Was loss Regime / Sizing / Stop error?', tone: 'rose' },
        { title: 'Survival Mode ROI Tracker', sub: 'Expectancy decay vs Backtest norm', tone: 'amber' },
        { title: 'Tune in Backtester', sub: '1-click deep link back to /lab/backtest', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Rolling Edge Expectancy & Survival Score',
        formula: 'Expectancy_₹ = (WinRate * AvgWin_₹) - ((1 - WinRate) * AvgLoss_₹)\nEdge_Decay_Pct = ((Live_Expectancy - Backtest_Expectancy) / |Backtest_Expectancy|) * 100',
        example:
          'Strategy backtested +₹2,400/trade expectations; last 20 live paper trades average -₹450 -> Edge Decay > 100% triggers SURVIVAL PAUSE warning in Algo Scheduler!',
      },
    ],
    features: [
      'Experiment Journal verdict filter pills (ALL, PASSED, KILLED, DRIFT, PENDING) to isolate surviving vs retired strategies.',
      'Full-text searchable Strategy Note repository, Survival ROI scoreboard, and direct "Tune in Backtester" links.',
    ],
    tips: ['Document EVERY outlier losing trade immediately after market close while memory of orderflow context is fresh.'],
  },

  labMultibagger: {
    title: 'India 8-Dimension Multibagger Research',
    badge: 'ALPHA SCREENERS // FUNDAMENTAL DEEP-DIVE',
    summary:
      'Runs an 8-pillar fundamental, forensic, valuation, and Stage-2 technical deep-dive on any NSE stock—checking ROCE, Sales/PAT 3Y CAGR, Debt/Equity, Promoter Pledging, OCF/PAT cash conversion, and institutional FII/DII accumulation.',
    diagram: {
      title: '8-Pillar Multibagger Forensic Framework',
      branches: [
        { group: 'Quality & Growth (4 Pillars)', items: ['ROCE >= 18%', 'Sales CAGR >= 15%', 'PAT CAGR >= 18%', 'OPM Expansion'], tone: 'emerald' },
        { group: 'Governance & Safety (2 Pillars)', items: ['Debt/Equity <= 0.5x', 'Promoter Pledge = 0% & CFO/PAT >= 0.8'], tone: 'cyan' },
        { group: 'Valuation & Timing (2 Pillars)', items: ['PEG <= 1.5x Growth', 'Technical Stage-2 Uptrend (Above 200 SMA)'], tone: 'indigo' },
      ],
    },
    calculations: [
      {
        name: 'PEG Ratio & Operating Cash Conversion Quality',
        formula: 'PEG = P_E_Ratio / 3Y_EPS_CAGR_Pct\nCash_Conversion = Cash_Flow_From_Operations (CFO) / Net_Profit (PAT)',
        example: 'Stock trades at P/E 28 with 32% PAT growth -> PEG = 28 / 32 = 0.87x (Attractively valued GARP!), while CFO/PAT = 1.08 confirms earnings are real cash, not accounting receivables.',
      },
    ],
    features: [
      'Entire Market Span Scan tab ("Market Scan") screening broad NSE universes alongside single-stock 8-Dimension deep dives.',
      'Automated governance Red-Flag detector, India structural theme explorer, and connected holdings audit.',
    ],
    tips: ['Zero out candidates with CFO/PAT < 0.6 over 3 years or rising promoter pledges regardless of low headline P/E.'],
  },

  labVcp: {
    title: 'Minervini VCP (Volatility Contraction Pattern)',
    badge: 'ALPHA SCREENERS // STAGE-2 VCP',
    summary:
      'Screens NSE universe strictly for Mark Minervini Stage-2 Trend Template alignment (Price > 50 > 150 > 200 SMA, 200 SMA rising >= 1 month, within 25% of 52W High) paired with progressive narrowing T1/T2/T3 price contractions and dry-up volume.',
    diagram: {
      title: '3-Contraction VCP Supply Absorption Pattern',
      flow: [
        { title: 'Trend Template Filter', sub: 'Price > 50 > 150 > 200 SMA', tone: 'indigo' },
        { title: 'T1 (-18%) -> T2 (-9%) -> T3 (-4%)', sub: 'Depth shrinks rightwards as weak hands exit', tone: 'cyan' },
        { title: 'Volume Pocket Pivot', sub: 'Tight range on <0.5x Avg Vol', tone: 'amber' },
        { title: 'Breakout > Pivot (+1.8x Vol)', sub: 'Buy with tight 3–5% stop at T3 low', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Contraction Ratio & Tight Stop Risk',
        formula: 'Depth_k = ((SwingHigh_k - SwingLow_k) / SwingHigh_k) * 100\nValid VCP: Depth_3 < Depth_2 < Depth_1 & Pivot_Stop_Risk <= 6%',
        example: 'Base 1 drops 22%, Base 2 pulls back 11%, Base 3 tightens to 4.2% around ₹1,040 pivot -> Entry above ₹1,042 with SL @ ₹996 limits stop distance to just 4.4%!',
      },
    ],
    features: ['Tightness contraction count badges, distance from 52W High, and 1-click Quick Trade entry staging.'],
    tips: ['Never buy a VCP breakout if general Market Mood is in Correction (Stage 4)—Stage-2 breakouts fail rapidly in downtrends!'],
  },

  labStockbee: {
    title: 'Stockbee Momentum Bursts & Episodic Pivots',
    badge: 'ALPHA SCREENERS // MOMENTUM THRUST',
    summary:
      'Detects Pradeep Bonde (Stockbee) 4%+ single-day explosive momentum bursts accompanied by >= 1.5x–2.0x relative volume expansion breaking out cleanly from calm 10–20 day consolidations.',
    diagram: {
      title: '4% Momentum Thrust Confirmation Flow',
      flow: [
        { title: 'Prior Range Compression', sub: 'Low 10-day ATR/range tightness', tone: 'indigo' },
        { title: 'Impulse Bar: +4.0% Close', sub: 'Strong closing range >= 70%', tone: 'cyan' },
        { title: 'Volume >= 1.8x 20D Avg', sub: 'Institutional footprint confirmed', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Candle Close Strength & Relative Volume',
        formula: 'Range_Close_Pct = ((Close - Low) / (High - Low)) * 100\nRel_Vol = Today_Volume / Avg_Volume_20D',
        example: 'Stock opens ₹400, Low ₹398, High ₹422, Close ₹420 (+5.0%): Close Strength = (420-398)/24 = 91.7%, Rel Vol = 2.4x -> Pure institutional burst.',
      },
    ],
    features: ['Separate tabs for 4% Breakouts, 5-day Dollar Volume leaders, and Ant-setup tight flags.'],
    tips: ['Avoid stocks already extended 3+ consecutive green bars prior to today—fresh day-1 thrusts out of tight bases have highest follow-through.'],
  },

  labPairs: {
    title: 'Statistical Arbitrage — Kalman Pairs & Johansen Baskets',
    badge: 'ALPHA SCREENERS // KALMAN + JOHANSEN',
    summary:
      'Scans sector peer pairs (HDFCBANK/ICICIBANK, TCS/INFY, etc.) using statsmodels AIC ADF cointegration, state-space Kalman Filter dynamic hedge ratio β_t, and 3-leg Johansen Trace Test sector baskets.',
    diagram: {
      title: 'Dynamic Kalman β_t & Johansen Basket Pipeline',
      flow: [
        { title: 'Fit OLS + Kalman Filter β_t', sub: 'Adapts hedge ratio in real time', tone: 'indigo' },
        { title: 'AIC ADF & Johansen Trace', sub: 'Verify stationarity + 3-leg coint.', tone: 'cyan' },
        { title: 'Enter on |Z| >= 2.0', sub: 'Short expensive leg + Long cheap leg', tone: 'amber' },
        { title: 'Close on Mean Reversion |Z| <= 0.3', sub: 'Beta-neutral alpha harvested', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Pairs Log-Spread, Kalman Drift & Standard Score (Z)',
        formula: 'Spread_t = ln(Price_A) - β_t * ln(Price_B)\nZ_t = (Spread_t - Rolling_Mean(Spread, 60)) / Rolling_Std(Spread, 60)',
        example:
          'HDFC/ICICI OLS β = 1.05 vs Kalman β_t = 1.09 (+3.8% drift). Rolling spread drops -2.28σ below mean -> Execute β-weighted Pair Basket targeting 0σ reversion.',
      },
    ],
    features: ['Kalman β_t & beta drift %, statsmodels AIC ADF p-value, half-life τ, and 3-leg Johansen sector basket cards.'],
    tips: ['Check Johansen Trace > Critical 5% and watch Kalman β drift before sizing when sector leaders decouple structurally.'],
  },

  labExhaustion: {
    title: 'Climax Volume Exhaustion Reversal Radar',
    badge: 'ALPHA SCREENERS // CAPITULATION TRAP',
    summary:
      'Spots extreme climax blow-offs and panic capitulation reversals where >= 2.5σ–3.0σ climax volume spikes coincide with stretched RSI(14) (<25 or >78) and long rejection wicks.',
    diagram: {
      title: 'Climax Reversal Confirmation Sequence',
      flow: [
        { title: 'Extended 10+ Bar Run', sub: 'Stretched distance from 20 EMA', tone: 'indigo' },
        { title: 'Volume Spike >= 2.5x–3x Avg', sub: 'Final panic / euphoria blow-off', tone: 'rose' },
        { title: 'Rejection Wick / RSI Flip', sub: 'Trapped late buyers/sellers squeeze back', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Volume Z-Score Spike Metric',
        formula: 'Vol_Z = (Volume_Today - Avg_Vol_20D) / StdDev_Vol_20D',
        example: 'Stock drops -14% over 5 days, today drops -6% early on Vol_Z = +3.4σ then closes top 25% of range leaving a long lower hammer tail -> Selling exhaustion complete; counter-trend snapback setup!',
      },
    ],
    features: ['Distinguishes Bullish Capitulation Bottoms vs Bearish Blow-Off Tops with strict wick/RSI thresholds.'],
    tips: ['Wait for confirmation bar close—calling bottoms solely on high volume in an active crash catches falling knives!'],
  },

  labStrategyBuilder: {
    title: 'Derivatives Strategy Builder — Black-76, 2nd-Order Greeks & Fill Realism',
    badge: 'OPTIONS // BLACK-76 & TAYLOR ATTRIBUTION',
    summary:
      'Construct multi-leg Nifty/BankNifty/Sensex option & futures structures across 16 templates using Black-76 forward pricing, XBOM 252-day trading-session fractions, exact vollib IV inversion, 1st + 2nd-order Greeks (Delta..Vanna/Volga/Charm), Taylor P&L attribution, and bid/ask fill realism + Dalal Street statutory fees.',
    diagram: {
      title: 'Black-76 Forward Pricing, 2nd-Order Greeks & Execution Pipeline',
      flow: [
        { title: 'Infer Forward F + XBOM T', sub: 'Live Fut / PCP F · Session Calendar', tone: 'indigo' },
        { title: 'Invert True Market IV', sub: 'vollib Black-76 (Zero 15% fallback)', tone: 'cyan' },
        { title: '1st/2nd Order Greeks + Fill Mode', sub: 'Δ,Γ,Θ,ν + Vanna/Volga/Charm + Bid/Ask', tone: 'amber' },
        { title: 'Taylor P&L Attr + NRML Basket', sub: 'Exact statutory fee & POP envelope', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: '2nd-Order Taylor P&L Attribution & Bid/Ask Fill Drag',
        formula: 'dPnL ≈ Δ·dS + ½Γ·dS² + Θ·dDays + ν·dVol + Vanna·dS·dVol + ½Volga·dVol² - Fees',
        example:
          'Select Fill: Cross Bid/Ask vs Patient Limit vs Theoretical Mid to inspect true execution slippage & STT/stamp/exchange statutory drag on spread expected value.',
      },
    ],
    features: ['16 prebuilt strategy templates, Fill Mode selector (Cross Bid/Ask, Limit, Mid), Vanna/Volga/Charm & Taylor P&L decomposition.'],
    tips: ['Inspect Vanna & Volga on short straddles/condors before RBI/Fed events—spot crashes spike IV simultaneously via negative Vanna!'],
  },

  labOptions: {
    title: 'Option Clock, GEX/Vanna Walls & SABR/SVI Vol Smile',
    badge: 'OPTIONS // SABR SMILE & GEX PROFILE',
    summary:
      'Time-segmented intraday Option Clock, live strike OI buildup, Put-Call Ratio, Dealer GEX + Net Vanna exposure, ±1σ Expected Move bands, and Hagan 2002 SABR + Gatheral SVI volatility smile calibration flagging overpriced wings vs cheap tails.',
    diagram: {
      title: 'SABR/SVI Smile Calibration & Dealer Gamma/Vanna Flow',
      flow: [
        { title: 'Live NSE OC + Forward F', sub: 'Exact vollib market IV per strike', tone: 'indigo' },
        { title: 'Fit SABR (Hagan) + SVI', sub: 'Identify rich wings vs cheap tails', tone: 'cyan' },
        { title: 'Compute GEX, Flip & Vanna', sub: 'Pinning vs volatile dealer flow', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Dealer GEX, Net Vanna & Wing Mispricing Edge',
        formula: 'Edge_Vol(K) = Market_IV(K) - SABR_Model_IV(K)\nOverpriced_Wing if Edge >= +1.0 vol pt | Cheap_Tail if Edge <= -1.0 pt',
        example:
          '25,800 CE trades at 14.1% Market IV while SABR fit suggests 12.7% (+1.4 pt rich wing) -> Sell overpriced wing, hedge or buy underpriced OTM Put tail!',
      },
    ],
    features: ['SVG SABR vs SVI Volatility Smile Overlay, Net Vanna Cr & Gamma Flip telemetry, Radial Option Clock, and D3 Max Pain curve.'],
    tips: ['Positive Dealer GEX pins intraday range around Max Pain; negative GEX + negative Net Vanna amplifies trending breakouts.'],
  },

  labSmc: {
    title: 'Smart Money Concepts (SMC) & Order Block Scanner',
    badge: 'OPTIONS & PRICE // SMC STRUCTURE',
    summary:
      'Algorithmically scans stocks and index futures for ICT/Smart Money market structure shifts (BOS Break of Structure, CHoCH Change of Character), unmitigated Demand/Supply Order Blocks, Fair Value Gaps (FVG), and Stop-Liquidity Sweeps.',
    diagram: {
      title: 'Institutional SMC Setup Sequence',
      flow: [
        { title: 'Liquidity Sweep (Stop Hunt)', sub: 'Wick sweeps equal highs/lows', tone: 'rose' },
        { title: 'Displacement + CHoCH / BOS', sub: 'Fast impulse candle breaking structure', tone: 'indigo' },
        { title: 'Unmitigated OB + FVG Retrace', sub: 'Wait for pullback into zone!', tone: 'cyan' },
        { title: 'Precision Entry + Zone Stop', sub: 'Tight stop just beyond OB tail', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Fair Value Gap (FVG Imbalance) & Zone Proximity',
        formula: 'Bullish_FVG: Low(Bar t) > High(Bar t-2)  [Gap Size = Low_t - High_{t-2}]\nProximity_Pct = ((Current_LTP - OB_Mid) / Current_LTP) * 100',
        example:
          'Bar 1 High = ₹1,402, Bar 2 rallies to ₹1,425, Bar 3 Low = ₹1,414 -> Valid Bullish FVG zone from ₹1,402–₹1,414. Waiting for pullback into ₹1,408 cuts risk in half vs chasing ₹1,425!',
      },
    ],
    features: ['Momentum vs Zone Proximity scatter map, setup modal previews, and direct Order Router triggers.'],
    tips: ['Best entries sit at overlapping Demand Order Block + unmitigated Fair Value Gap with Proximity within ±1.5%.'],
  },

  labArbitrage: {
    title: 'Cash-Futures Basis & Cross-Vault Spread Scanner',
    badge: 'ARBITRAGE // CASH-FUTURES BASIS',
    summary:
      'Compares spot equity prices against near/next-month Stock Futures to calculate annualized risk-free Cash-Carry basis yields (Buy Spot + Short Future locked till expiry) and inter-exchange spreads.',
    diagram: {
      title: 'Zero-Directional Cash-Futures Arbitrage',
      flow: [
        { title: 'Buy Spot Equity (Cash/Collateral)', sub: 'LTP = ₹S today', tone: 'indigo' },
        { title: 'Simultaneously Short 1 Future Lot', sub: 'Future = ₹F expiring in DTE days', tone: 'cyan' },
        { title: 'Lock Spread = (F - S) Guaranteed', sub: 'At expiry F === S identically!', tone: 'amber' },
        { title: 'Net Yield After Costs', sub: 'Compare Annualized Yield vs 7% T-Bill', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Annualized Cash-Futures Arbitrage Yield %',
        formula: 'Raw_Basis_Pct = ((Futures_Price - Spot_Price) / Spot_Price) * 100\nAnnualized_Yield_Pct = Raw_Basis_Pct * (365 / Days_To_Expiry)',
        example:
          'SBIN Spot ₹800, 22-DTE Future ₹807.20 -> Raw Basis = (7.20 / 800) = +0.90%. Annualized = 0.90% × (365 / 22) = +14.93% p.a.! Less ~0.22% transaction cost -> attractive double-digit hedged carry!',
      },
    ],
    features: ['Multi-vault execution support and net yield ranking net of STT/brokerage.'],
    tips: ['Always execute both Spot Buy and Future Short simultaneously (marketable limit orders) to avoid legging directional slippage!'],
  },

  labHedge: {
    title: 'Institutional Portfolio Beta Hedging Console',
    badge: 'HEDGING // BETA-NEUTRAL INSURANCE',
    summary:
      'Calculates your family equity portfolio’s real-time beta-weighted Nifty equivalent exposure and sizes exact Nifty/BankNifty Futures shorts, Protective Puts, or Collar overlays to neutralize systemic crash risk without selling core compounding holdings.',
    diagram: {
      title: 'Beta-Weighted Portfolio Hedge Sizing',
      flow: [
        { title: 'Holdings Value × Portfolio Beta', sub: 'Compute Beta-Adjusted Exposure', tone: 'indigo' },
        { title: 'Divide by 1 Nifty Future Notional', sub: 'Nifty Spot × LotSize (75)', tone: 'cyan' },
        { title: 'Choose Hedge Ratio (25%..100%)', sub: 'Futures · Put Spread · Zero-Cost Collar', tone: 'amber' },
        { title: 'Inspect Combined Downside Curve', sub: 'Hedged vs Unhedged Payoff', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Exact Index Futures Hedge Lots Formula',
        formula: 'Nifty_Notional_1_Lot = Nifty_LTP * Lot_Size\nFull_Hedge_Lots = (Equity_Portfolio_₹ * Portfolio_Beta) / Nifty_Notional_1_Lot',
        example:
          'Portfolio ₹65,00,000, Beta = 1.15 -> Beta-Adjusted Exposure = ₹74,75,000. Nifty = 24,500, Lot = 75 -> 1 Lot = ₹18,37,500. Exact Lots for 100% Beta-Neutral Hedge = 74,75,000 / 18,37,500 = 4.07 -> 4 Nifty Lots!',
      },
    ],
    features: ['Payoff overlay SVG plotting unhedged linear loss vs put-protected portfolio floor, plus instant basket deployment.'],
    tips: ['Use a Zero-Cost Collar (Buy ATM/OTM Put + Sell Covered OTM Call) when VIX is high so option theta decay does not erode your hedge cost.'],
  },

  algoProtocol: {
    title: '12-Algo Execution & Pre-Deployment Protocol',
    badge: '12 ALGOS // SEBI & MPP RULES',
    summary:
      'Institutional compliance protocol governing SEBI static-IP VEE daemons, Market Protection Percentage (MPP 1–3%) limit triggers, nightly 15:15 IST capital freeing, and AlgoTest parity validation.',
    diagram: {
      title: 'SEBI-Ready Automated Dispatch Pipeline',
      flow: [
        { title: 'Strategy Entry Window (IST)', sub: '09:16 – 14:30 Signal Fires', tone: 'indigo' },
        { title: 'Risk Guardrails & Warmup Check', sub: 'Drawdown · Lots · Duplicate Lock', tone: 'amber' },
        { title: 'MPP Limit Trigger (1%–3%)', sub: 'Protects against spike slippage', tone: 'cyan' },
        { title: 'Hard Auto-Square-Off (15:15)', sub: '100% overnight cash release', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Market Protection Percentage (MPP) Guard Bound',
        formula: 'Buy_Order_Cap_Price = Option_LTP * (1 + MPP_Pct)\nSell_Order_Floor_Price = Option_LTP * (1 - MPP_Pct)',
        example: 'Expiry Sensex option LTP ₹120 with MPP = 2.0% -> Buy Limit submits strictly @ ₹122.40 (never an uncapped market sweep!).',
      },
    ],
    features: ['Pre-deployment risk gate verification across Paper and Live accounts before arming strategies.'],
    tips: ['Always verify peak margin sufficiency (₹3.25L for balanced 12-algo rotation) before market open.'],
  },

  labAlgos: {
    title: '12-Algo Live Orchestration Engine & Promotion Gate',
    badge: '12 ALGOS // EXECUTION ENGINE',
    summary:
      'Controls arming/disarming, round-robin vs staggered family rotation, pre-deploy risk limits (Daily Loss ₹, Max Open Positions, Order Rate Limits), Survival ROI badges, and the quantitative Sandbox-to-Live Promotion Readiness Gate.',
    diagram: {
      title: 'Sandbox -> Promotion Gate -> Live Engine Workflow',
      flow: [
        { title: 'Paper Mode Sandbox', sub: 'Log live-tick fills in SQLite', tone: 'indigo' },
        { title: 'Promotion Readiness Check', sub: 'Min Trades, WinRate, DD% & Expectancy', tone: 'amber' },
        { title: 'Live Risk Guards Active', sub: 'Round-Robin / Staggered Rotation', tone: 'cyan' },
        { title: '1-Click Kill-Switch Flatten', sub: 'Instant emergency halt', tone: 'rose' },
      ],
    },
    calculations: [
      {
        name: 'Promotion Readiness Gate & Intraday Drawdown Math',
        formula: 'Readiness Checks:\n  1) Closed Paper Trades >= Threshold\n  2) Realized Net Expectancy > ₹0\n  3) Rolling Win Rate >= Baseline * 0.85\n  4) Paper Max Drawdown <= Configured Limit',
        example:
          'Sensex Expiry Alpha logs 14 closed paper trades (+₹38,400 net, 64% win rate, 2.8% DD <= 5% cap) -> Gate flips GREEN ("PROMOTE TO LIVE READY").',
      },
    ],
    features: [
      '4-Rung Promotion Ladder (Research -> Paper -> Canary -> Live) with quantitative acceptance gates.',
      'Alpha-Drift Watchdog and 1-click Kill Card to pause or flatten strategies whose live expectancy decays.',
      'AI Plain-English Draft Generator, edit-while-running Risk Guards, and multi-account Round-Robin scheduling.',
    ],
    tips: ['Keep newly drafted or tuned algos in Paper mode until they pass at least 10 live intraday expiry/session fills!'],
  },

  labAlgosAllocation: {
    title: '12-Algo Margin Recycling, Ledoit-Wolf HRP & GARCH Kelly',
    badge: '12 ALGOS // HRP & CAPITAL ALLOCATION',
    summary:
      'Visualizes how staggering non-overlapping Nifty/Sensex expiry windows recycles ₹3,25,000 base margin across ₹10,85,000 standalone margin (3.34x efficiency), paired with Ledoit-Wolf Hierarchical Risk Parity (HRP) clustering & GJR-GARCH(1,1,1)-t volatility-targeted Fractional Kelly capital allocation.',
    diagram: {
      title: 'HRP Clustering & GJR-GARCH Volatility Targeting',
      flow: [
        { title: 'Daily Correlation & Drawdowns', sub: 'Ledoit-Wolf Shrinkage + Ward Linkage', tone: 'indigo' },
        { title: 'GJR-GARCH(1,1,1)-t Vol Scalar', sub: 'target_vol / forecast_vol ∈ [0.25, 1.5]', tone: 'cyan' },
        { title: 'Staggered Capital & 1/2-Kelly', sub: 'Div. Ratio + Risk Parity per Algo', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'GARCH-Targeted Kelly & Diversification Ratio',
        formula: 'Div_Ratio = (w · σ) / sqrt(w^T Σ w)\nVol_Scalar = clamp(Target_Vol_15% / GARCH_Annual_Vol, 0.25, 1.50)',
        example: 'GJR-GARCH forecasts 16.52% annualized vol -> Scalar = 15% / 16.52% = 0.908× Fractional Kelly size across HRP clustered weights.',
      },
    ],
    features: ['Monthly return heatmap, peak margin chart, live HRP weight grid, Diversification Ratio, and GJR-GARCH Kelly scaling.'],
    tips: ['Never manually hold losing intraday option legs past 15:15 IST; auto square-off protects the next morning margin pool.'],
  },

  labAlgosStrategies: {
    title: '12 Institutional Index Option Strategies (IA-1 to IA-12)',
    badge: '12 ALGOS // STRATEGY CATALOG',
    summary:
      'Library of 12 systematic 0-DTE to 4-DTE Nifty & Sensex option selling/momentum strategies (straddles, iron flies, opening-range gamma scalps, and ratio spreads) with regime compatibility profiles and synergy pairs.',
    diagram: {
      title: 'Strategy Selection by Volatility & Expiry Regime',
      branches: [
        { group: 'Low/Neutral VIX (Theta Collect)', items: ['Morning Short Straddles', 'Afternoon Iron Condor Flies', 'Tight ATM Decay Boxes'], tone: 'emerald' },
        { group: 'Trending / Expiry Momentum', items: ['Sensex Weekly Breakout Opener', 'Gamma Impulse Buyer', 'VWAP Directional Skew'], tone: 'cyan' },
      ],
    },
    calculations: [
      {
        name: 'Calmar & Annualized Return on Margin',
        formula: 'Annual_ROM = (Total_Yearly_Net_Profit / Peak_Day_Margin) * 100\nCalmar_Ratio = CAGR_Pct / |Max_Drawdown_Pct|',
        example: '₹2,60,000 yearly profit on ₹3,25,000 peak margin = 80.0% ROM; if Max Drawdown = 8.0%, Calmar = 80 / 8 = 10.0.',
      },
    ],
    features: ['Detailed inspection modal per strategy showing entry logic, historical regime character, and recommended non-correlated pair.'],
    tips: ['Diversify across BOTH Theta Neutral sellers AND Directional Gamma buyers so sharp trend days offset straddle stop-outs.'],
  },

  labAlgosCorrelation: {
    title: 'Same-Day Correlation Matrix & Non-Overlapping Risk',
    badge: '12 ALGOS // PORTFOLIO CORRELATION',
    summary:
      'Computes pairwise daily return correlation ρ across all 12 option strategies (range -1.0 to +1.0) so you pair low/negative correlation systems to flatten portfolio equity volatility.',
    diagram: {
      title: 'Portfolio Variance Reduction via Low Correlation',
      flow: [
        { title: 'Pair High +Corr (+0.85)', sub: 'Doubles drawdown simultaneously!', tone: 'rose' },
        { title: 'Pair Near-Zero/Neg (-0.15..+0.20)', sub: 'Losses offset wins cleanly', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: '2-Strategy Combined Volatility Formula',
        formula: 'Sigma_Portfolio = sqrt(w1^2 * σ1^2 + w2^2 * σ2^2 + 2 * w1 * w2 * σ1 * σ2 * ρ_{1,2})',
        example: 'Two 10% vol strategies equally weighted: if ρ = +1.0 -> Portfolio Vol = 10.0%. If ρ = 0.0 -> Vol drops to sqrt(0.5*100 + 0.5*100... / 2) = 7.07% (-29.3% volatility FREE)!',
      },
    ],
    features: ['Color-coded 12×12 correlation matrix plus completely independent zero-overlap session groups.'],
    tips: ['Avoid running more than 2 positively correlated (ρ > 0.65) short-straddle bots on the same expiry day without hedges.'],
  },

  labBlotter: {
    title: '12-Algo Paper Trading MTM Blotter',
    badge: '12 ALGOS // PAPER EXECUTION',
    summary:
      'Live simulated paper trading desk recording every algo signal into SQLite with virtual fill prices, statutory slippages, active vs closed contract history, and cumulative unrealized + realized MTM P&L.',
    diagram: {
      title: 'Paper Contract Persistence & Lifecycle',
      flow: [
        { title: 'Algo Fires Armed Paper Order', sub: 'Logged to SQLite vaultra_state.db', tone: 'indigo' },
        { title: 'Real-Time Option Premium Tick', sub: 'Mark-to-Market open legs live', tone: 'cyan' },
        { title: 'Stop / Target / 15:15 Close', sub: 'Closed record preserved permanently', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Virtual Paper Contract Net MTM',
        formula: 'Gross_MTM = (Side_Sign) * (Current_Or_Exit_Px - Fill_Entry_Px) * Lot_Qty\nNet_Paper_PnL = Gross_MTM - Simulated_Brokerage_And_STT',
        example: 'Paper Short 100 Sensex 79500 CE @ ₹185, Covered @ ₹122 -> Gross (+63 × 100) = +₹6,300 less ~₹145 charges = Net +₹6,155.',
      },
    ],
    features: ['Persistent closed history across restarts/disarms, live MTM polling, and feed into Sandbox Promotion Gate.'],
    tips: ['Compare paper fill slippage against live brokerage quotes before scaling a strategy from 1 lot to 5+ lots live.'],
  },

  labCharges: {
    title: '2026 Broker Fees & Statutory Breakeven Comparator',
    badge: 'RESEARCH // STATUTORY CHARGES',
    summary:
      'Exact 2026 SEBI, STT, NSE Exchange Transaction, Stamp Duty, SEBI Turnover (₹10/Cr), DP, and 18% GST calculator comparing Zerodha, Upstox, Angel One, Groww, and Flat-Fee brokers across Delivery, Intraday, Futures, and Options.',
    diagram: {
      title: 'Indian Statutory Charge Stack Breakdown',
      branches: [
        { group: 'Exchange & Government', items: ['STT (0.1% Del / 0.025% MIS / 0.1% Opt Sell)', 'Stamp Duty (Buy only: 0.015% Del / 0.003% MIS)', 'NSE Txn + SEBI ₹10/Cr + IPFT'], tone: 'amber' },
        { group: 'Broker & Tax on Services', items: ['Brokerage (₹0 CNC Zerodha or ₹20/order)', '18% GST on (Brokerage + NSE Txn + SEBI)', 'Calculates exact ₹ & Points Breakeven'], tone: 'cyan' },
      ],
    },
    calculations: [
      {
        name: 'Intraday Equity Breakeven Points Calculation',
        formula: 'Total_Tax_RoundTrip = 2*Brokerage + Sell_STT(0.025%) + Exch(0.00297%)*2 + StampBuy(0.003%) + SEBI + 18%_GST\nBreakeven_Move_Pct = (Total_Tax_RoundTrip / Trade_Value) * 100',
        example: 'Buy + Sell ₹1,00,000 Intraday on ₹20 flat broker: Brokerage ₹40 + STT ₹25 + Exch/SEBI/Stamp ~₹10 + GST ~₹8 = ₹83 total cost -> Stock must move +0.083% just to break even!',
      },
    ],
    features: ['D3 sensitivity curve showing where flat ₹20 brokers beat %-fee brokers as ticket size scales.'],
    tips: ['Tiny ₹2,000 trades on a ₹20/leg broker suffer ~2.1% fee drag! Batch smaller orders to keep charges < 0.25%.'],
  },

  labCockpit: {
    title: 'Dual Radar Quant Cockpit (SMC + Option Clock)',
    badge: 'QUANT LAB // DUAL COCKPIT',
    summary:
      'Side-by-side split cockpit synchronizing Smart Money Concepts (Order Blocks / FVG structure) on the left pane with real-time Radial Option Clock OI velocity on the right pane.',
    diagram: {
      title: 'Structural Confluence Trading Flow',
      flow: [
        { title: 'Left Pane: SMC Order Block Zone', sub: 'Price enters unmitigated demand', tone: 'indigo' },
        { title: 'Right Pane: Option Clock Spike', sub: 'Put writers build fresh OI defense', tone: 'cyan' },
        { title: 'Double Confluence -> Fire Trade', sub: 'Order Router @ zone tightness', tone: 'emerald' },
      ],
    },
    features: ['Resizable 50-50 / 60-40 / Focus modes with shared underlying quick filter chips (NIFTY / BANKNIFTY / FINNIFTY).'],
    tips: ['Highest-probability index reversals happen when Price tags an SMC Order Block AT THE EXACT SAME TIME Option Clock shows Put-writing surge!'],
  },

  backtestOverview: {
    title: '27-Model Institutional Backtest Engine',
    badge: 'BACKTEST // ZERO LOOK-AHEAD ENGINE',
    summary:
      'Point-in-time NumPy/SciPy strategy simulator testing 27 preset models (16 core quant models + 11 Market-Lab vectorized swing/intraday models across 515 NSE 5Y bars) under zero look-ahead t+1 Open fills, trailing stops, break-even ratchets, 2026 Indian taxes, and plain-language health verdicts.',
    diagram: {
      title: 'Zero Look-Ahead Simulation Loop (t -> t+1)',
      flow: [
        { title: 'Signal at Bar t Close', sub: 'Uses strictly Data[0..t]', tone: 'indigo' },
        { title: 'Fill Next Bar t+1 Open ± Slippage', sub: 'Conservative Stop-First intrabar check', tone: 'amber' },
        { title: 'Deduct 2026 STT + Fees', sub: 'CNC / MIS / NRML statutory model', tone: 'cyan' },
        { title: 'Sharpe · Sortino · SQN · RoR · PDF/HTML', sub: 'Stats + Export Tearsheet', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Van Tharp System Quality Number (SQN) & Adjusted Sortino',
        formula: 'SQN = sqrt(min(Trades, 100)) * (Mean(R_Multiple) / StdDev(R_Multiple))\nAdjusted_Sortino = (Annual_Return - Rf) / (sqrt(2) * Downside_Deviation)',
        variables: ['SQN < 1.6 = Weak', '1.6–2.4 = Tradable', '2.5–3.0 = Strong Institutional', '> 3.0 = Elite Edge'],
        example: '64 trades, avg profit +0.85R with 1.9R std dev: sqrt(64) * (0.85 / 1.9) = 8 * 0.447 = SQN 3.58 (Elite consistency!).',
      },
      {
        name: 'Kaufman Efficiency Ratio (Noise Sieve)',
        formula: 'ER = |Close_t - Close_{t-n}| / Σ_{k=t-n+1..t} |Close_k - Close_{k-1}|',
        example: 'Net 10-day move ₹10 vs ₹50 cumulative zig-zag chop -> ER = 10/50 = 0.20 (Choppy noise -> Trend signals suppressed!).',
      },
    ],
    features: [
      'Data Factory & 8-Test Institutional Gauntlet acceptance gates (CPCV/PBO, Romano-Wolf, Meta-Labeling) integrated directly into the run pipeline.',
      'Auto-Infer Strategy Optimizer, .set.json parameter export/import, Trailing Stop & Break-Even config, and standalone HTML Tearsheets.',
    ],
    tips: ['Always leave "Noise Reduction Filter (ER/ADX)" and "Conservative (Stop-First)" ON so paper profits don’t evaporate in real trading!'],
  },

  backtestReplay: {
    title: 'Interactive Bar-by-Bar Strategy Replay Studio',
    badge: 'BACKTEST // REPLAY STUDIO',
    summary:
      'Steps chronologically forward through historical candles with Play/Pause speed controls, live entry/exit signal markers, open trade MTM readout, and running equity curve animation—impossible to peek ahead at future candles.',
    diagram: {
      title: 'Chronological Walk-Forward Candle Reveal',
      flow: [
        { title: 'Reveal Bar k (1x / 5x / Step)', sub: 'Future bars strictly hidden', tone: 'indigo' },
        { title: 'Evaluate Active Signals', sub: 'Highlight entries, SL, trailing stop', tone: 'cyan' },
        { title: 'Update Live Replay Equity', sub: 'Verify entry discipline visually', tone: 'emerald' },
      ],
    },
    features: ['Multi-speed playback (1x to 10x), frame-by-frame scrub, and trade marker inspection.'],
    tips: ['Replay your worst drawdown period slowly to see whether whipsaws happened cleanly at stop-loss boundaries or due to illiquid gaps.'],
  },

  backtestMonteCarlo: {
    title: 'Monte Carlo 1,000× Bootstrap Resampling',
    badge: 'BACKTEST // TAIL DRAWDOWN RISK',
    summary:
      'Shuffles your historical closed trade returns 1,000 times with replacement to construct unbiased 5th (Worst-Case), 50th (Median), and 95th (Best-Case) equity confidence cones and worst drawdown distributions.',
    diagram: {
      title: '1,000-Path Bootstrap Resampling Engine',
      flow: [
        { title: 'Observed N Trade Returns', sub: '[r_1, r_2, ..., r_N]', tone: 'indigo' },
        { title: 'Sample 1,000 Random Orderings', sub: 'Randomizes luck & loss streaks', tone: 'cyan' },
        { title: 'Measure 95% Tail Drawdown', sub: 'P(Ruin) & P95 MaxDD ceiling', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Bootstrap Risk-of-Ruin & 95% Drawdown Rule',
        formula: 'Safe_Leverage_Test: Account endures P95_Monte_Carlo_Drawdown * 1.5x without margin call',
        example: 'Historical backtest showed -12% MaxDD, yet shuffling losing streaks reveals 95th-percentile Monte Carlo Drawdown = -21.4%! Size lots for -21.4% worst case, not lucky -12%!',
      },
    ],
    features: ['Smooth D3 percentile fan curves + probability of profit above benchmark.'],
    tips: ['If P5 (worst 5% luck path) drops negative over 100 trades, the strategy edge is statistically too fragile for real capital.'],
  },

  backtestWalkForward: {
    title: 'In-Sample / Out-of-Sample Walk-Forward Matrix',
    badge: 'BACKTEST // OUT-OF-SAMPLE VALIDATION',
    summary:
      'Splits history into anchored/rolling training windows (In-Sample 70%) followed strictly by unseen test windows (Out-of-Sample 30%) to compute Walk-Forward Efficiency (WFE) and expose curve-fitting.',
    diagram: {
      title: 'Rolling Train (IS) -> Test (OOS) Progression',
      flow: [
        { title: 'Window 1 IS (Optimize Params)', sub: 'e.g. Find best Fast/Slow MA', tone: 'indigo' },
        { title: 'Freeze & Test Unseen OOS', sub: 'Evaluate strict out-of-sample return', tone: 'cyan' },
        { title: 'Calculate WFE Ratio', sub: 'WFE = OOS Annualized / IS Annualized', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Walk-Forward Efficiency (WFE %)',
        formula: 'WFE_Pct = (OOS_Annualized_Return / IS_Annualized_Return) * 100\nPass Benchmark: WFE >= 50%',
        example: 'In-Sample CAGR = +26%, unseen Out-of-Sample CAGR = +16.9% -> WFE = (16.9 / 26) * 100 = 65.0% (Robust generalization!). Below 35% = Overfit warning!',
      },
    ],
    features: ['Anchored IS/OOS equity split visualization and automated overfitting alerts.'],
    tips: ['Always reject eye-popping IS returns if OOS drops negative or WFE stays below 40%.'],
  },

  backtestRobustness: {
    title: '8-Test Institutional Robustness Battery & Meta-Labeling',
    badge: 'BACKTEST // ADVERSARIAL & CAUSAL STRESS',
    summary:
      'Subjects your strategy to 8 institutional overfitting & causality tests simultaneously: (1) Monte Carlo Shuffling, (2) ±0.15% OHLC Noise Perturbation, (3) Parameter Plateau (±20%), (4) +1-Bar Execution Delay, (5) Cross-Symbol Sector Peers, (6) Rolling Sub-Period Stability, (7) Combinatorial Purged CV C(6,3)=20 & PBO%, and (8) Romano-Wolf Stepdown + Rulelint Zero-Lookahead Causal Audit, plus Purged-CV Triple-Barrier Meta-Labeling.',
    diagram: {
      title: '8-Gate Institutional Stress & Meta-Label Checklist',
      branches: [
        { group: 'Noise, Lag & CPCV', items: ['MC Sequence Resampling', '±0.15% OHLC Wick Noise', 'CPCV C(6,3)=20 (Embargo=5) -> PBO%'], tone: 'rose' },
        { group: 'Causality & Meta-Labeling', items: ['Rulelint Prefix-Truncation (0 leaks)', 'Romano-Wolf Stepdown p-value', 'Triple-Barrier P(Hit 2R before 1R)'], tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Bailey–López de Prado PBO & Triple-Barrier Kelly Multiplier',
        formula: 'PBO = % of C(6,3)=20 IS Champions scoring below median OOS Sharpe\nMeta_Kelly_Mult ∈ [0.25x, 1.50x] from P(Hit +2R before -1R | Causal Bar-t Features)',
        example: 'CPCV PBO = 15% (<50% target), Causal Audit = 0 mismatches, and Triple-Barrier Logistic Meta-Labeler predicts P(2R) = 60% -> Scale trade size ×0.96 Kelly.',
      },
    ],
    features: ['8-Test Scorecard, CPCV/PBO, Meta-Label & Causal Audit strip, QuantStats HTML tearsheet, and Market-Lab 11 strategies + 7 exit rules.'],
    tips: ['Require >= 6/8 Robustness passes, PBO < 50%, and 0 prefix-truncation lookahead errors before arming a strategy live!'],
  },

  backtestOptimize: {
    title: 'Grid & Overfit-Aware Parameter Optimizer',
    badge: 'BACKTEST // GRID SEARCH',
    summary:
      'Sweeps strategy hyperparameter combinations over your historical series, evaluating both Training IS Sharpe and Holdout OOS retention to highlight wide stable plateaus rather than brittle curve-fit spikes, plus 1-click Send-to-Algo export.',
    diagram: {
      title: 'Overfit-Filtered Parameter Selection',
      flow: [
        { title: 'Generate Grid Combinations', sub: 'Fast/Slow MA · RSI · ATR steps', tone: 'indigo' },
        { title: 'Rank by IS Sharpe + OOS Retention', sub: 'Compute OOS_Sharpe / IS_Sharpe', tone: 'cyan' },
        { title: 'Verdict: ROBUST vs OVERFIT', sub: 'Highlight center of flat plateau', tone: 'amber' },
        { title: '1-Click Send-to-Algo', sub: 'Exports locked config to Engine', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'OOS Retention Ratio & Verdict Rule',
        formula: 'Retention_Pct = (OOS_Metric / IS_Metric) * 100\nVerdict: ROBUST if Retention >= 55%, FRAGILE if 30–55%, OVERFIT if < 30%',
        example: 'Param set A scores IS Sharpe 2.90, OOS Sharpe 0.45 (15.5% retention -> OVERFIT). Param set B scores IS Sharpe 1.75, OOS Sharpe 1.35 (77.1% retention -> ROBUST CHAMPION!).',
      },
    ],
    features: ['Heatmap plateau exploration, IS vs OOS comparison columns, and instant Send-to-Algo integration.'],
    tips: ['Pick the median parameter in the center of a consistently green neighborhood rather than the absolute highest single row.'],
  },

  backtestCompare: {
    title: 'Multi-Strategy Leaderboard & Romano-Wolf Multiple Testing',
    badge: 'BACKTEST // UNIVERSE COMPARISON',
    summary:
      'Runs all quantitative strategy archetypes side-by-side on the identical symbol, timeframe, capital, and Indian tax assumptions—ranking them cleanly with Romano-Wolf stepdown multiple-testing p-values (RW p-val) to separate genuine alpha from data-mining luck.',
    diagram: {
      title: 'Apple-to-Apple Strategy Tournament',
      flow: [
        { title: 'Same Symbol + Same Dates', sub: 'Zero data-window cherry picking', tone: 'indigo' },
        { title: 'Execute All 13+ Models', sub: 'Identical slippage & statutory drag', tone: 'cyan' },
        { title: 'Rank by Risk-Adjusted Sharpe', sub: 'Pick strategy fit for ticker DNA', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Profit Factor & Risk-Adjusted Alpha',
        formula: 'Profit_Factor = Gross_Profits_All_Winners / |Gross_Losses_All_Losers|',
        example: 'Trend-following Donchian wins ₹4.2L / loses ₹1.8L (PF = 2.33) on trending Energy, while Mean-Reversion Connors RSI2 dominates range-bound FMCG!',
      },
    ],
    features: ['Side-by-side sortable scorecard highlighting best model per asset archetype.'],
    tips: ['Always check whether Trend models beat Mean Reversion on that stock—matching strategy family to stock beta prevents endless whipsaws.'],
  },

  backtestTrades: {
    title: 'Trade Ledger, MAE/MFE Scatter & CSV Analyzer',
    badge: 'BACKTEST // EXECUTION DIAGNOSTICS',
    summary:
      'Audits every simulated buy/sell trade with entry/exit timestamps, statutory fees, Maximum Adverse Excursion (MAE — worst heat suffered during trade), Maximum Favorable Excursion (MFE — peak open profit reached), plus External CSV Trade-List Analyzer.',
    diagram: {
      title: 'MAE / MFE Trade Efficiency Diagnostic',
      flow: [
        { title: 'During Open Trade [Entry..Exit]', sub: 'Track Lowest Dip & Peak Profit', tone: 'indigo' },
        { title: 'MAE = Max Adverse Dip %', sub: 'Shows optimal Tight Stop placement', tone: 'rose' },
        { title: 'MFE = Max Profit Reached %', sub: 'Reveals if Trailing Stop gave back gain!', tone: 'emerald' },
      ],
    },
    calculations: [
      {
        name: 'Profit Giveback % & Optimal Stop Distance',
        formula: 'Giveback_Pct = ((MFE_₹ - Realized_Exit_₹) / MFE_₹) * 100',
        example:
          'Winning trade reached +₹42,000 peak unrealized gain (MFE) before exiting at +₹14,000 -> Giveback = 66.7%! Tighten your Break-Even trigger or Trailing Stop % to retain more of the move.',
      },
    ],
    features: ['Searchable trade tape, D3 MAE vs MFE scatter plot, and external TradingView/Zerodha CSV trade importer.'],
    tips: ['Look for the cluster ceiling of winning trade MAEs—any stop loss tighter than 80% of winning MAEs cuts good winners early!'],
  },

  backtestMonthly: {
    title: 'Monthly & Annual Calendar Returns Heatmap',
    badge: 'BACKTEST // CALENDAR SEASONALITY',
    summary:
      'Breaks simulated equity performance into a Month × Year performance grid with YTD row totals, positive vs negative month percentages, and Indian equity seasonality patterns.',
    diagram: {
      title: 'Calendar Seasonality Consistency Grid',
      flow: [
        { title: 'Resample Equity Curve Monthly', sub: 'EOM NAV / Prev EOM NAV - 1', tone: 'indigo' },
        { title: 'Compute YTD Annual Compound', sub: 'Π (1 + m_k) - 1 across Jan–Dec', tone: 'cyan' },
        { title: 'Spot Seasonal Cluster Drawdowns', sub: 'Highlight consecutive red months', tone: 'amber' },
      ],
    },
    calculations: [
      {
        name: 'Monthly Compounded Return %',
        formula: 'Annual_Return = [(1 + r_Jan) * (1 + r_Feb) * ... * (1 + r_Dec)] - 1',
        example: 'Months average +1.5% except two -3% quarters -> Full compounded annual yield = +11.9%, highlighting drawdowns by exact calendar quarter.',
      },
    ],
    features: ['Color-coded green/rose monthly cells showing worst month, best month, and annual consistency at a glance.'],
    tips: ['Check whether strategy loses consistently in choppy low-volume pre-Budget/holiday months across multiple years.'],
  },
};
