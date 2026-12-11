// Dev-only adversarial fixtures for /break-ui stress testing.
// Excluded completely from production builds via `import.meta.env.DEV`.

export type DevDataMode = 'live' | 'worst' | 'empty' | 'one' | 'huge';

const STORAGE_KEY = 'vaultra_break_ui_mode';
const VALID_MODES: ReadonlySet<string> = new Set(['live', 'worst', 'empty', 'one', 'huge']);

export function getDevDataMode(): DevDataMode {
  if (typeof window === 'undefined') return 'live';
  try {
    const param = new URLSearchParams(window.location.search).get('data');
    if (param && VALID_MODES.has(param)) {
      if (param === 'live') {
        sessionStorage.removeItem(STORAGE_KEY);
      } else {
        sessionStorage.setItem(STORAGE_KEY, param);
      }
      return param as DevDataMode;
    }
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored && VALID_MODES.has(stored)) {
      return stored as DevDataMode;
    }
  } catch {
    // Ignore storage access errors in private browsing
  }
  return 'live';
}

export function setDevDataMode(mode: DevDataMode): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (mode === 'live') {
      sessionStorage.removeItem(STORAGE_KEY);
      url.searchParams.delete('data');
      url.searchParams.delete('breakui');
    } else {
      sessionStorage.setItem(STORAGE_KEY, mode);
      url.searchParams.set('data', mode);
    }
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    window.location.reload();
  } catch {
    window.location.reload();
  }
}

const WORST_ACCOUNTS = [
  {
    id: 'zerodha_AWK9981234567890',
    account_id: 'zerodha_AWK9981234567890',
    broker: 'zerodha',
    label: 'Aleksandra Wiśniewska-Kowalczyk',
    userId: 'AWK998123456789012345678901234567890',
    user_id: 'AWK998123456789012345678901234567890',
    allocationWeight: 0.42,
    allocation_weight: 0.42,
    stockValue: 112345678.9,
    stock_value: 112345678.9,
    mfValue: 16111110.55,
    mf_value: 16111110.55,
    holdingsValue: 128456789.45,
    holdings_value: 128456789.45,
    cashBalance: 1234567.89,
    cash_balance: 1234567.89,
    totalAccountValue: 129691357.34,
    total_account_value: 129691357.34,
    holdingsAllocationPct: 92.4,
    holdings_allocation_pct: 92.4,
    wealthAllocationPct: 91.8,
    wealth_allocation_pct: 91.8,
    sip_commitment: 250000,
    monthly_sip_commitment: 250000,
    periodic_sip_commitment: 250000,
    has_weekly_sip: true,
    sips_count: 1,
    status: 'error',
    auth_error:
      'Token invalid for bartholomew.fitzgerald@northwind-industries-holdings.example.com at https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved',
    avatarUrl: 'https://example.com/missing-avatar-404.png',
    avatar_url: 'https://example.com/missing-avatar-404.png',
    hasPassword: true,
    hasTotp: true,
    totpMasked: 'JBSWY3DPEHPK3PXP',
  },
  {
    id: 'upstox_J',
    account_id: 'upstox_J',
    broker: 'upstox',
    label: 'J',
    userId: 'J',
    user_id: 'J',
    allocationWeight: 0.01,
    stockValue: 0,
    mfValue: 0,
    holdingsValue: 0,
    cashBalance: 0,
    totalAccountValue: 0,
    total_account_value: 0,
    sip_commitment: 0,
    sips_count: 0,
    status: 'connected',
    avatarUrl: '',
    avatar_url: '',
  },
  {
    id: 'zerodha_DTNH',
    account_id: 'zerodha_DTNH',
    broker: 'zerodha',
    label: 'Đặng Thị Ngọc Hân',
    userId: 'DTN_VAN_88',
    user_id: 'DTN_VAN_88',
    allocationWeight: 0.25,
    stockValue: 8765432.1,
    mfValue: 1111111.11,
    holdingsValue: 9876543.21,
    cashBalance: -42500.5,
    totalAccountValue: 9834042.71,
    total_account_value: 9834042.71,
    sip_commitment: 1,
    sips_count: 1,
    status: 'connected',
  },
  {
    id: 'upstox_PRIYA',
    account_id: 'upstox_PRIYA',
    broker: 'upstox',
    label: '👩🏽‍💻 Priya',
    userId: 'PRIYA_ZWJ_04',
    user_id: 'PRIYA_ZWJ_04',
    allocationWeight: 0.17,
    stockValue: 1542300.0,
    mfValue: 450000.0,
    holdingsValue: 1992300.0,
    cashBalance: 18420.25,
    totalAccountValue: 2010720.25,
    status: 'disconnected',
    auth_error: '<script>alert(1)</script> &amp; **Benachrichtigungseinstellungen**',
  },
  {
    id: 'zerodha_NOOR',
    account_id: 'zerodha_NOOR',
    broker: 'zerodha',
    label: 'نور الهدى عبد الرحمن',
    userId: 'NOOR_RTL_01',
    user_id: 'NOOR_RTL_01',
    allocationWeight: 0.15,
    stockValue: 45210.0,
    mfValue: 12000.0,
    holdingsValue: 57210.0,
    cashBalance: 100.0,
    totalAccountValue: 57310.0,
    status: 'connected',
  },
];

const WORST_HOLDINGS = [
  {
    symbol: 'TATA-MOTORS-DVR-EXTENDED-2026',
    qty: 1284500,
    avgPrice: 542.125,
    currentPrice: 984.75,
    closePrice: 920.0,
    dayChange: 64.75,
    dayChangePct: 142.5,
    pnl: 569194812.5,
    pnlPct: 81.65,
    broker: 'zerodha',
    accountId: 'zerodha_AWK9981234567890',
  },
  {
    symbol: 'J',
    qty: 1,
    avgPrice: 100.0,
    currentPrice: 57.5,
    closePrice: 60.0,
    dayChange: -2.5,
    dayChangePct: -4.17,
    pnl: -42.5,
    pnlPct: -42.5,
    broker: 'upstox',
    accountId: 'upstox_J',
  },
  {
    symbol: 'SGBNOV28IX-SENIOR-TRANCHE-EXT',
    qty: 12,
    avgPrice: 8250.3333,
    currentPrice: 312.45,
    closePrice: 312.45,
    dayChange: 0,
    dayChangePct: 0,
    pnl: -95254.6,
    pnlPct: -96.21,
    broker: 'zerodha',
    accountId: 'zerodha_DTNH',
  },
  {
    symbol: '<script>alert(1)</script>',
    qty: 250,
    avgPrice: 0,
    currentPrice: 420.1,
    closePrice: 410.0,
    dayChange: 10.1,
    dayChangePct: 2.46,
    pnl: 105025.0,
    pnlPct: 0,
    broker: 'upstox',
    accountId: 'upstox_PRIYA',
  },
  {
    symbol: 'L&TFINANCE-HOLDINGS-2026',
    qty: 4000,
    avgPrice: 199.9,
    currentPrice: 499.75,
    closePrice: 499.0,
    dayChange: 0.75,
    dayChangePct: 0.15,
    pnl: 1199400.0,
    pnlPct: 150.0,
    broker: 'zerodha',
    accountId: 'zerodha_NOOR',
  },
];

const WORST_POSITIONS = [
  {
    symbol: 'BANKNIFTY-25DEC26-64500-PE-WEEKLY',
    qty: -12840,
    avgPrice: 412.5,
    currentPrice: 768.25,
    pnl: -4567890.5,
    product: 'NRML',
    broker: 'zerodha',
    accountId: 'zerodha_AWK9981234567890',
  },
  {
    symbol: 'J',
    qty: 1,
    avgPrice: 99.0,
    currentPrice: 100.0,
    pnl: 1.0,
    product: 'MIS',
    broker: 'upstox',
    accountId: 'upstox_J',
  },
];

const WORST_MFS = [
  {
    fund_name:
      'Motilal Oswal Nifty India Defence Index Fund Direct Growth - Unclaimed Dividend Reinvestment Plan (IDCW Option Extended Series)',
    tradingsymbol: 'INF247L01999',
    isin: 'INF247L01999',
    folio: '9102837465/82910-A-EXTENDED',
    quantity: 128450.123,
    average_nav: 88.42,
    last_nav: 142.85,
    invested_amount: 11357550.87,
    current_value: 18349100.07,
    pnl: 6991549.2,
    pnl_pct: 61.56,
    broker: 'zerodha',
    account_id: 'zerodha_AWK9981234567890',
  },
  {
    fund_name: 'Đặng Thị Ngọc Hân Regular Equity Opportunities Plan (IDCW)',
    tradingsymbol: 'INF109K01001',
    isin: 'INF109K01001',
    folio: '1',
    quantity: 1,
    average_nav: 120.0,
    last_nav: 68.5,
    invested_amount: 120.0,
    current_value: 68.5,
    pnl: -51.5,
    pnl_pct: -42.92,
    broker: 'zerodha',
    account_id: 'zerodha_DTNH',
  },
];

const WORST_SIPS = [
  {
    sip_id: '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f',
    fund_name:
      'Parag Parikh Conservative Flexi Cap Hybrid Direct Growth Plan - Systematic Step-Up Mandate',
    tradingsymbol: 'INF879O01027',
    installment_amount: 250000,
    frequency: 'WEEKLY',
    monthly_equivalent: 1083333,
    is_weekly: true,
    next_trigger_date: '2026-12-31T23:30:00-08:00',
    status: 'PAUSED',
    completed_installments: 1284,
    broker: 'zerodha',
    account_id: 'zerodha_AWK9981234567890',
  },
  {
    sip_id: '1',
    fund_name: 'J',
    tradingsymbol: 'J',
    installment_amount: 1,
    frequency: 'MONTHLY',
    next_trigger_date: '1970-01-01',
    status: 'ACTIVE',
    completed_installments: 1,
    broker: 'upstox',
    account_id: 'upstox_J',
  },
];

const WORST_ORDERS = [
  {
    order_id: '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f',
    symbol: 'TAMO-DVR-2026-SERIES-A',
    transaction_type: 'SELL',
    quantity: 128400,
    price: 984.75,
    trigger_price: 980.0,
    order_type: 'SL-M',
    product: 'NRML',
    status: 'TRIGGER PENDING VERIFICATION',
    timestamp: '2026-12-11T08:45:00+05:30',
    broker: 'zerodha',
    account_id: 'zerodha_AWK9981234567890',
  },
  {
    order_id: '2',
    symbol: 'J',
    transaction_type: 'BUY',
    quantity: 1,
    price: 57.5,
    order_type: 'MARKET',
    product: 'CNC',
    status: 'REJECTED',
    timestamp: '2026-12-11T08:49:59+05:30',
    broker: 'upstox',
    account_id: 'upstox_J',
  },
];

const WORST_SIGNALS = [
  {
    ticket_id: 'sig-9f8e7d6c-5b4a-4c3d-8e2f',
    symbol: 'TATA-MOTORS-DVR-EXTENDED-2026',
    action: 'STRONG BUY',
    category: 'LONG-TERM OPPORTUNITY',
    confidence: 99.4,
    votes_for: 7,
    votes_total: 7,
    current_price: 984.75,
    target_price: 12840.5,
    stop_loss: 912.25,
    time_horizon: '2-8 weeks extended',
    reasoning: [
      'Line one: Strong multi-timeframe accumulation by Aleksandra Wiśniewska-Kowalczyk.\nLine two: Handles newline splitting cleanly.',
      'Benachrichtigungseinstellungen long-compound German identifier with zero spaces and bartholomew.fitzgerald@northwind-industries-holdings.example.com embedded.',
      'Raw markup test: <script>alert(1)</script> &amp; **bold** should render verbatim without executing.',
      'Extended thesis note #4 exceeding 3-line collapse preview so expand/collapse behavior is tested under 200% zoom.',
    ],
  },
];

function buildHugeList<T>(seed: T[], factory: (idx: number, base: T) => T, count = 1000): T[] {
  const out: T[] = [];
  for (let i = 0; i < count; i++) {
    out.push(factory(i, seed[i % seed.length]));
  }
  return out;
}

function normalizePath(endpoint: string): string {
  const [path] = endpoint.split('?');
  return path.replace(/\/+$/, '') || '/';
}

export function maybeGetDevFixture<T>(endpoint: string): T | undefined {
  const mode = getDevDataMode();
  if (mode === 'live') return undefined;

  const path = normalizePath(endpoint);

  // Accounts
  if (path === '/accounts') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_ACCOUNTS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_ACCOUNTS, (i, base) => ({
        ...base,
        id: `${base.id}_${i}`,
        account_id: `${base.id}_${i}`,
        label: i === 0 ? base.label : `${base.label} #${i + 1}`,
      }), 40) as unknown as T;
    }
    return WORST_ACCOUNTS as unknown as T;
  }

  if (path === '/accounts/session-health') {
    if (mode === 'empty') {
      return { has_lost_session: false, lost_sessions_count: 0, active_sessions: 0, total_accounts: 0, accounts: [] } as unknown as T;
    }
    if (mode === 'one') {
      return { has_lost_session: true, lost_sessions_count: 1, active_sessions: 0, total_accounts: 1, lost_accounts: [WORST_ACCOUNTS[0]] } as unknown as T;
    }
    return {
      has_lost_session: true,
      lost_sessions_count: 2,
      active_sessions: 3,
      total_accounts: 5,
      lost_accounts: [WORST_ACCOUNTS[0], WORST_ACCOUNTS[3]],
    } as unknown as T;
  }

  // Portfolio holdings / positions / MFs / SIPs
  if (path === '/portfolio/holdings') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_HOLDINGS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_HOLDINGS, (i, base) => ({
        ...base,
        symbol: i < 5 ? base.symbol : `EQ_${String(i).padStart(4, '0')}`,
      }), 1000) as unknown as T;
    }
    return WORST_HOLDINGS as unknown as T;
  }

  if (path === '/portfolio/positions') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_POSITIONS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_POSITIONS, (i, base) => ({
        ...base,
        symbol: i < 2 ? base.symbol : `FUT_IDX_${i}`,
      }), 1000) as unknown as T;
    }
    return WORST_POSITIONS as unknown as T;
  }

  if (path === '/portfolio/mf-holdings') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_MFS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_MFS, (i, base) => ({
        ...base,
        folio: `${base.folio}-${i}`,
      }), 1000) as unknown as T;
    }
    return WORST_MFS as unknown as T;
  }

  if (path === '/portfolio/sips') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_SIPS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_SIPS, (i, base) => ({
        ...base,
        sip_id: `${base.sip_id}-${i}`,
      }), 1000) as unknown as T;
    }
    return WORST_SIPS as unknown as T;
  }

  if (path === '/orders/open') {
    if (mode === 'empty') return [] as unknown as T;
    if (mode === 'one') return [WORST_ORDERS[0]] as unknown as T;
    if (mode === 'huge') {
      return buildHugeList(WORST_ORDERS, (i, base) => ({
        ...base,
        order_id: `ord-${i}`,
      }), 1000) as unknown as T;
    }
    return WORST_ORDERS as unknown as T;
  }

  if (path === '/portfolio/summary') {
    if (mode === 'empty') {
      return {
        totalValue: 0, totalInvested: 0, totalPnl: 0, totalPnlPct: 0, totalCash: 0,
        totalStockValue: 0, totalStockInvested: 0, totalStockPnl: 0, totalStockPnlPct: 0,
        totalMfValue: 0, totalMfInvested: 0, totalMfPnl: 0, totalMfPnlPct: 0,
        activeSipsCount: 0, monthlySipCommitment: 0, openOrdersCount: 0, totalUsedMargin: 0,
        accounts: [], topHoldings: [],
      } as unknown as T;
    }
    if (mode === 'one') {
      return {
        totalValue: 123456.78, totalInvested: 120000, totalPnl: 3456.78, totalPnlPct: 2.88, totalCash: 1000,
        totalStockValue: 100000, totalStockInvested: 95000, totalStockPnl: 5000, totalStockPnlPct: 5.26,
        totalMfValue: 23456.78, totalMfInvested: 25000, totalMfPnl: -1543.22, totalMfPnlPct: -6.17,
        activeSipsCount: 1, monthlySipCommitment: 5000, openOrdersCount: 1, totalUsedMargin: 1200,
        accounts: [{ id: WORST_ACCOUNTS[0].id, label: WORST_ACCOUNTS[0].label, broker: 'zerodha', value: 123456.78, pnl: 3456.78, pnlPct: 2.88 }],
        topHoldings: [WORST_HOLDINGS[0]],
      } as unknown as T;
    }
    return {
      totalValue: 141593430.3, totalInvested: 82450000, totalPnl: 59143430.3, totalPnlPct: 71.73, totalCash: 1210487.64,
      totalStockValue: 123456789.45, totalStockInvested: 68000000, totalStockPnl: 55456789.45, totalStockPnlPct: 81.55,
      totalMfValue: 18136640.85, totalMfInvested: 14450000, totalMfPnl: 3686640.85, totalMfPnlPct: 25.51,
      activeSipsCount: mode === 'huge' ? 1000 : 12, monthlySipCommitment: 1083333, openOrdersCount: mode === 'huge' ? 1000 : 2, totalUsedMargin: 4567890.5,
      accounts: WORST_ACCOUNTS.map(a => ({ id: a.id, label: a.label, broker: a.broker, value: a.totalAccountValue || 0, pnl: -42.5, pnlPct: -0.4 })),
      topHoldings: WORST_HOLDINGS,
    } as unknown as T;
  }

  if (path === '/ai/signals') {
    if (mode === 'empty') return { active_signals: [], history: [] } as unknown as T;
    if (mode === 'one') return { active_signals: WORST_SIGNALS, history: [] } as unknown as T;
    if (mode === 'huge') {
      return {
        active_signals: buildHugeList(WORST_SIGNALS, (i, b) => ({ ...b, ticket_id: `sig-${i}`, symbol: `${b.symbol}-${i}` }), 120),
        history: [],
      } as unknown as T;
    }
    return { active_signals: WORST_SIGNALS, history: WORST_SIGNALS } as unknown as T;
  }

  if (path === '/news') {
    if (mode === 'empty') return { all_news: [], holding_specific_news: [], rebalance_suggestions: [] } as unknown as T;
    const sampleNews = [
      {
        id: 'news-1',
        title: 'Benachrichtigungseinstellungen & Aleksandra Wiśniewska-Kowalczyk cross-border disclosure <script>alert(1)</script>',
        source: 'Northwind Holdings Disclosure Desk',
        category: 'REGULATORY',
        published_at: '1970-01-01T00:00:00Z',
        url: 'https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved',
        summary: 'Line one summary.\nLine two summary with **bold** text.',
      },
    ];
    return {
      all_news: mode === 'huge' ? buildHugeList(sampleNews, (i, b) => ({ ...b, id: `n-${i}` }), 200) : sampleNews,
      holding_specific_news: mode === 'one' ? sampleNews : [],
      rebalance_suggestions: [],
    } as unknown as T;
  }

  return undefined;
}
