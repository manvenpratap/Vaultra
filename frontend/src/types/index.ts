export interface Account {
  id: string;
  account_id?: string;
  broker: 'ZERODHA' | 'UPSTOX' | 'zerodha' | 'upstox';
  label: string;
  userId: string;
  user_id?: string;
  allocationWeight: number;
  stockValue?: number;
  stock_value?: number;
  mfValue?: number;
  mf_value?: number;
  holdingsValue?: number;
  holdings_value?: number;
  cashBalance?: number;
  cash_balance?: number;
  totalAccountValue?: number;
  total_account_value?: number;
  holdingsAllocationPct?: number;
  holdings_allocation_pct?: number;
  wealthAllocationPct?: number;
  wealth_allocation_pct?: number;
  sip_commitment?: number;
  monthly_sip_commitment?: number;
  periodic_sip_commitment?: number;
  has_weekly_sip?: boolean;
  sips_count?: number;
  status: 'connected' | 'disconnected' | 'error';
  auth_error?: string;
  hasPassword?: boolean;
  hasTotp?: boolean;
  totpMasked?: string;
  proxy_url?: string;
  proxyUrl?: string;
  avatarUrl?: string;
  avatar_url?: string;
}

export interface AccountSaveRequest {
  account_id?: string;
  user_id: string;
  password: string;
  totp_secret: string;
  broker: 'zerodha' | 'upstox';
  label: string;
  allocation_weight?: number;
  proxy_url?: string;
  avatar_url?: string;
}

export interface Holding {
  symbol: string;
  qty: number;
  avgPrice: number;
  avg_price?: number;
  currentPrice: number;
  current_price?: number;
  closePrice?: number;
  close_price?: number;
  dayChange?: number;
  day_change?: number;
  dayChangePct?: number;
  day_change_pct?: number;
  pnl: number;
  pnlPct: number;
  pnl_pct?: number;
  broker: string;
  accountId: string;
  account_id?: string;
}

export interface MFHolding {
  fund_name: string;
  fundName?: string;
  tradingsymbol?: string;
  symbol?: string;
  isin?: string;
  folio: string;
  quantity: number;
  average_nav: number;
  averageNav?: number;
  last_nav: number;
  lastNav?: number;
  invested_amount: number;
  investedAmount?: number;
  current_value: number;
  currentValue?: number;
  pnl: number;
  pnl_pct: number;
  pnlPct?: number;
  broker: string;
  account_id: string;
  accountId?: string;
}

export interface SIPItem {
  sip_id: string;
  sipId?: string;
  fund_name: string;
  fundName?: string;
  tradingsymbol?: string;
  symbol?: string;
  installment_amount: number;
  installmentAmount?: number;
  frequency: string;
  monthly_equivalent?: number;
  monthlyEquivalent?: number;
  is_weekly?: boolean;
  isWeekly?: boolean;
  next_trigger_date: string;
  nextTriggerDate?: string;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | string;
  completed_installments: number;
  completedInstallments?: number;
  broker: string;
  account_id: string;
  accountId?: string;
}

export interface OpenOrder {
  order_id: string;
  orderId?: string;
  symbol: string;
  transaction_type: 'BUY' | 'SELL' | string;
  transactionType?: 'BUY' | 'SELL' | string;
  quantity: number;
  qty?: number;
  price: number;
  trigger_price?: number;
  triggerPrice?: number;
  order_type: 'LIMIT' | 'MARKET' | 'SL' | 'SL-M' | string;
  orderType?: string;
  product: 'CNC' | 'MIS' | 'NRML' | string;
  status: string;
  timestamp?: string;
  broker: string;
  account_id: string;
  accountId?: string;
}

export interface Position {
  symbol: string;
  qty: number;
  avgPrice: number;
  currentPrice: number;
  pnl: number;
  product: string;
  broker: string;
  accountId: string;
}

export interface MarginInfo {
  availableCash: number;
  usedMargin: number;
  totalCollateral: number;
  broker: string;
  accountId: string;
}

export interface Quote {
  symbol: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  changePct: number;
  change?: number;
  year_high?: number;
  year_low?: number;
  prev_close?: number;
}

export interface PortfolioSummary {
  totalValue?: number;
  total_value?: number;
  totalInvested?: number;
  total_invested?: number;
  totalPnl?: number;
  total_pnl?: number;
  totalPnlPct?: number;
  total_pnl_pct?: number;
  totalCash?: number;
  total_cash?: number;

  // Direct Stock Performance
  totalStockValue?: number;
  total_stock_value?: number;
  totalStockInvested?: number;
  total_stock_invested?: number;
  totalStockPnl?: number;
  total_stock_pnl?: number;
  totalStockPnlPct?: number;
  total_stock_pnl_pct?: number;

  // Mutual Funds Performance
  totalMfValue?: number;
  total_mf_value?: number;
  totalMfInvested?: number;
  total_mf_invested?: number;
  totalMfPnl?: number;
  total_mf_pnl?: number;
  totalMfPnlPct?: number;
  total_mf_pct?: number;

  activeSipsCount?: number;
  active_sips_count?: number;
  monthlySipCommitment?: number;
  monthly_sip_commitment?: number;
  periodicSipCommitment?: number;
  periodic_sip_commitment?: number;
  sipCommitment?: number;
  sip_commitment?: number;
  hasWeeklySip?: boolean;
  has_weekly_sip?: boolean;
  openOrdersCount?: number;
  open_orders_count?: number;

  totalUsedMargin?: number;
  total_used_margin?: number;

  accounts?: AccountSummary[];
  topHoldings?: Holding[];
}

export interface AccountSummary {
  id: string;
  label: string;
  broker: string;
  value: number;
  pnl: number;
  pnlPct: number;
}

export interface OrderRequest {
  symbol: string;
  quantity: number;
  transactionType: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
  product: 'CNC' | 'MIS' | 'NRML' | 'MTF';
  price?: number;
  triggerPrice?: number;
  accounts: string[] | 'ALL' | 'SOR' | 'SMART_ROUTER';
  autoslice?: boolean;
  smart_route?: boolean;
  strategy_preference?: string;
  variety?: 'regular' | 'amo' | 'iceberg' | 'co' | 'auction';
  is_amo?: boolean;
  validity?: 'DAY' | 'IOC' | 'TTL';
  validity_ttl?: number;
  disclosed_quantity?: number;
  iceberg_legs?: number;
  iceberg_quantity?: number;
  market_protection?: number;
  tag?: string;
}

export interface AmoStatusResponse {
  is_amo_open: boolean;
  is_weekend: boolean;
  current_ist_time: string;
  current_ist_date: string;
  status_text: string;
  timing_description: string;
  segment: string;
  window_start: string;
  window_end: string;
}

export interface TradeSignal {
  ticketId: string;
  symbol: string;
  action: string;
  confidence: number;
  targetPrice: number;
  stopLoss: number;
  rationale: string;
  status: 'pending' | 'approved' | 'rejected' | 'executed';
}

export interface HoldingDividend {
  symbol: string;
  company_name: string;
  account_id: string;
  broker: string;
  quantity: number;
  avg_price: number;
  current_price: number;
  invested_value: number;
  current_value: number;
  annual_dps: number;
  dividend_yield_pct: number;
  yield_on_cost_pct: number;
  projected_annual_income: number;
  quarterly_payout_est: number;
  monthly_payout_est: number;
  payout_frequency: string;
  last_ex_date: string;
  next_expected_date: string;
  tds_applicable: boolean;
  tds_amount_est: number;
}

export interface DividendSummary {
  total_annual_dividend_income: number;
  portfolio_yield_pct: number;
  portfolio_yield_on_cost_pct: number;
  monthly_run_rate: number;
  quarterly_run_rate: number;
  total_portfolio_value: number;
  total_invested_value: number;
  total_holdings_count: number;
  dividend_paying_stocks_count: number;
  nifty50_benchmark_yield: number;
  yield_spread_over_benchmark: number;
  total_estimated_tds: number;
  net_dividend_post_tds: number;
  financial_year?: string;
  financial_year_range?: string;
  total_paid_fy_to_date?: number;
  total_projected_remaining?: number;
}

export interface MonthlyDividendSchedule {
  month: string;
  year?: number;
  label?: string;
  full_label?: string;
  financial_year?: string;
  status?: 'PAID' | 'CURRENT' | 'UPCOMING';
  is_past?: boolean;
  is_current?: boolean;
  projected_amount: number;
  paid_amount?: number;
  upcoming_amount?: number;
  contributing_stocks: string[];
}

export interface DividendTimelineEvent {
  date: string;
  symbol: string;
  dps: number;
  total_payout: number;
  status: 'PAID' | 'UPCOMING';
  type: string;
  account_id: string;
  broker: string;
}

export interface DividendReportResponse {
  status: string;
  summary: DividendSummary;
  holdings: HoldingDividend[];
  monthly_schedule: MonthlyDividendSchedule[];
  timeline: DividendTimelineEvent[];
}

export interface DailyPnlMoverRow {
  symbol: string;
  qty: number;
  ltp: number;
  prev_close: number;
  day_change: number;
  day_change_pct: number;
  day_pnl: number;
  current_value: number;
  prev_value: number;
  broker: string;
}

export interface DailyVaultBreakdown {
  account_id: string;
  label: string;
  broker: string;
  equity_day_pnl: number;
  positions_day_pnl: number;
  net_day_pnl: number;
  prev_value: number;
  day_pct: number | null;
  gainers: number;
  losers: number;
  priced_count: number;
}

export interface PortfolioDailySummary {
  available: boolean;
  net_day_pnl: number;
  equity_day_pnl: number;
  equity_day_pct: number | null;
  equity_prev_value: number;
  equity_curr_value: number;
  positions_day_pnl: number;
  positions_count: number;
  gross_gains_inr: number;
  gross_losses_inr: number;
  gainers_count: number;
  losers_count: number;
  flat_count: number;
  priced_symbols: number;
  unpriced_symbols: number;
  total_symbols: number;
  coverage_pct: number;
  mf_count: number;
  mf_value: number;
  mf_note: string;
  top_gainers: DailyPnlMoverRow[];
  top_losers: DailyPnlMoverRow[];
  by_vault: DailyVaultBreakdown[];
  symbol_daily: Record<string, {
    ltp: number;
    prev_close: number;
    day_change: number;
    day_change_pct: number;
  }>;
  data_source: string;
  as_of: string;
}
