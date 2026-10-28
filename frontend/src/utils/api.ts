import { Account, AccountSaveRequest, Holding, MFHolding, Position, PortfolioSummary, OrderRequest, MarginInfo, Quote, SIPItem, OpenOrder } from '../types';
import { Capacitor } from '@capacitor/core';
export type { Account };

export function getApiBase(): string {
  const custom = typeof window !== 'undefined' ? localStorage.getItem('multitrader_api_base') : null;
  if (custom) return custom.replace(/\/$/, '') + '/api';

  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      return 'http://10.0.2.2:8001/api';
    }
    return 'http://127.0.0.1:8001/api';
  }

  const envUrl = (import.meta as any).env?.VITE_API_URL;
  return (envUrl ? envUrl.replace(/\/$/, '') : '') + '/api';
}

const API_BASE = getApiBase();

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

const API_CACHE = new Map<string, CacheEntry<any>>();
const IN_FLIGHT_REQUESTS = new Map<string, Promise<any>>();

export function invalidateCache(pattern?: string) {
  if (!pattern) {
    API_CACHE.clear();
    return;
  }
  for (const key of API_CACHE.keys()) {
    if (key.includes(pattern)) {
      API_CACHE.delete(key);
    }
  }
}

async function apiFetch<T>(
  endpoint: string, 
  options: RequestInit = {}, 
  fallback: T | null = null,
  cacheTtlMs: number = 3500
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const cacheKey = `${method}:${endpoint}`;

  // Check cache for GET requests
  if (isGet && cacheTtlMs > 0) {
    const cached = API_CACHE.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp) < cached.ttl) {
      return cached.data as T;
    }
  }

  // Mutating requests invalidate cache
  if (!isGet) {
    invalidateCache();
  }

  // In-flight deduplication for identical concurrent GET requests
  if (isGet && IN_FLIGHT_REQUESTS.has(cacheKey)) {
    return IN_FLIGHT_REQUESTS.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });
      
      if (!res.ok) {
        const errorText = await res.text();
        let errorMsg = `HTTP Error ${res.status}`;
        try {
          const errorJson = JSON.parse(errorText);
          errorMsg = errorJson.detail || errorMsg;
        } catch (e) {
          errorMsg = errorText || errorMsg;
        }
        throw new Error(errorMsg);
      }
      
      const data = await res.json();
      if (isGet && cacheTtlMs > 0) {
        API_CACHE.set(cacheKey, {
          data,
          timestamp: Date.now(),
          ttl: cacheTtlMs
        });
      }
      return data;
    } catch (error) {
      if (fallback !== null) {
        return fallback;
      }
      throw error;
    } finally {
      IN_FLIGHT_REQUESTS.delete(cacheKey);
    }
  })();

  if (isGet) {
    IN_FLIGHT_REQUESTS.set(cacheKey, fetchPromise);
  }

  return fetchPromise;
}

export const fetchAccounts = async (): Promise<Account[]> => {
  const raw = await apiFetch<any[]>('/accounts/', {}, []);
  const mapped: Account[] = raw.map(acc => {
    const userId = acc.user_id || acc.userId || acc.account_id || acc.id || '';
    const accId = acc.account_id || acc.id || userId;
    const stockVal = Number(acc.stock_value || 0);
    const mfVal = Number(acc.mf_value || 0);
    const holdingsVal = acc.holdings_value !== undefined ? Number(acc.holdings_value) : (stockVal + mfVal);
    const totalVal = acc.total_account_value !== undefined ? Number(acc.total_account_value) : holdingsVal;
    return {
      id: accId,
      account_id: accId,
      userId: userId,
      user_id: userId,
      broker: (acc.broker || '').toUpperCase() as any,
      label: acc.label || 'Account',
      allocationWeight: acc.allocation_weight !== undefined ? Number(acc.allocation_weight) : 0,
      stockValue: stockVal,
      mfValue: mfVal,
      holdingsValue: holdingsVal,
      cashBalance: Number(acc.cash_balance || 0),
      totalAccountValue: totalVal,
      holdingsAllocationPct: acc.holdings_allocation_pct !== undefined ? Number(acc.holdings_allocation_pct) : undefined,
      wealthAllocationPct: acc.wealth_allocation_pct !== undefined ? Number(acc.wealth_allocation_pct) : undefined,
      status: acc.is_authenticated ? 'connected' : (acc.status || 'disconnected'),
      hasPassword: acc.has_password,
      hasTotp: acc.has_totp,
      totpMasked: acc.totp_masked
    };
  });

  const totalHoldings = mapped.reduce((sum, a) => sum + (a.holdingsValue || 0), 0);
  mapped.forEach(acc => {
    if (acc.holdingsAllocationPct === undefined || isNaN(acc.holdingsAllocationPct)) {
      acc.holdingsAllocationPct = totalHoldings > 0
        ? Number((((acc.holdingsValue || 0) / totalHoldings) * 100).toFixed(1))
        : 0;
    }
  });

  return mapped;
};

export const fetchSessionHealth = () => 
  apiFetch<{
    total_accounts: number;
    active_sessions: number;
    lost_sessions_count: number;
    has_lost_session: boolean;
    has_ip_error?: boolean;
    ip_error_sessions?: any[];
    lost_sessions: any[];
    accounts: any[];
  }>('/accounts/health', {}, {
    total_accounts: 0,
    active_sessions: 0,
    lost_sessions_count: 0,
    has_lost_session: false,
    has_ip_error: false,
    ip_error_sessions: [],
    lost_sessions: [],
    accounts: []
  });

export const reconnectAccount = (accountId: string) =>
  apiFetch<any>(`/accounts/${accountId}/reconnect`, { method: 'POST' });

export const reconnectAllAccounts = () =>
  apiFetch<any>('/accounts/reconnect-all', { method: 'POST' });


export const fetchHoldings = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<Holding[]>(`/portfolio/holdings${query}`, {}, []);
};

export const fetchMFHoldings = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<MFHolding[]>(`/portfolio/mf-holdings${query}`, {}, []);
};

export const fetchPositions = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<Position[]>(`/portfolio/positions${query}`, {}, []);
};

export const fetchSips = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<SIPItem[]>(`/portfolio/sips${query}`, {}, []);
};

export const fetchOpenOrders = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<OpenOrder[]>(`/orders/open${query}`, {}, []);
};

export const fetchPortfolioSummary = async (accountId?: string): Promise<PortfolioSummary> => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  const [summary, holdings] = await Promise.all([
    apiFetch<any>(`/portfolio/summary${query}`, {}, null),
    fetchHoldings(accountId)
  ]);

  if (!summary) {
    return {
      totalValue: 0,
      totalPnl: 0,
      totalPnlPct: 0,
      totalInvested: 0,
      accounts: [],
      topHoldings: []
    };
  }

  return {
    ...summary,
    totalValue: summary.total_value ?? summary.totalValue ?? 0,
    totalInvested: summary.total_invested ?? summary.totalInvested ?? 0,
    totalPnl: summary.total_pnl ?? summary.totalPnl ?? 0,
    totalPnlPct: summary.total_pnl_pct ?? summary.totalPnlPct ?? 0,
    totalCash: summary.total_cash ?? summary.totalCash ?? 0,
    totalStockValue: summary.total_stock_value ?? summary.totalStockValue ?? 0,
    totalStockInvested: summary.total_stock_invested ?? summary.totalStockInvested ?? 0,
    totalStockPnl: summary.total_stock_pnl ?? summary.totalStockPnl ?? 0,
    totalStockPnlPct: summary.total_stock_pnl_pct ?? summary.totalStockPnlPct ?? 0,
    totalMfValue: summary.total_mf_value ?? summary.totalMfValue ?? 0,
    totalMfInvested: summary.total_mf_invested ?? summary.totalMfInvested ?? 0,
    totalMfPnl: summary.total_mf_pnl ?? summary.totalMfPnl ?? 0,
    totalMfPnlPct: summary.total_mf_pnl_pct ?? summary.totalMfPnlPct ?? 0,
    accounts: [],
    topHoldings: holdings.slice(0, 5)
  };
};

export const fetchPortfolioAnalyzer = () => apiFetch<any>('/portfolio/analyzer', {}, null);

export const fetchPortfolioRiskScore = (accountId?: string) => {
  const query = accountId ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/portfolio/risk-score${query}`, {}, null);
};

export const fetchSmallcaseStatus = () => apiFetch<{ is_connected: boolean; gateway_user_id: string; connected_broker: string; connected_accounts_count: number }>('/smallcase/status', {}, { is_connected: false, gateway_user_id: '', connected_broker: '', connected_accounts_count: 0 });

export const connectSmallcaseGateway = (broker: string = 'ZERODHA') => apiFetch<{ status: string; message: string; is_connected: boolean }>('/smallcase/connect', {
  method: 'POST',
  body: JSON.stringify({ broker })
});

export const disconnectSmallcaseGateway = () => apiFetch<{ status: string; message: string; is_connected: boolean }>('/smallcase/disconnect', {
  method: 'POST'
});

export const fetchSmallcaseBaskets = () => apiFetch<any[]>('/smallcase/baskets', {}, []);

export const fetchSmallcaseInvestments = (accountId?: string) => {
  const query = accountId ? `?account_id=${accountId}` : '';
  return apiFetch<any[]>(`/smallcase/investments${query}`, {}, []);
};

export const addSmallcaseHolding = (payload: { smallcase_name: string; account_id: string; invested_amount: number; current_value: number }) =>
  apiFetch<{ status: string; message: string }>('/smallcase/add-holding', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const executeSmallcaseBasket = (payload: { smallcase_id: string; account_ids: string[]; multiplier?: number }) => 
  apiFetch<{ status: string; message: string; total_investment: number }>('/smallcase/execute', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const fetchMargins = () => apiFetch<{margins: MarginInfo[]}>('/portfolio/margins', {}, { margins: [] });

export const placeOrder = (order: OrderRequest) => apiFetch<{status: string, message: string}>('/orders/place', {
  method: 'POST',
  body: JSON.stringify(order)
});

export const fetchAISignals = () => apiFetch<{ active_signals: any[]; history: any[] }>('/ai/signals', {}, { active_signals: [], history: [] });

export const approveSignal = (ticketId: string) => apiFetch<{status: string}>(`/ai/signals/${ticketId}/approve`, {
  method: 'POST'
});

export const rejectSignal = (ticketId: string) => apiFetch<{status: string}>(`/ai/signals/${ticketId}/reject`, {
  method: 'POST'
});

// Market News & AI Rebalancing API
export const fetchMarketNews = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/news${params}`, {}, { all_news: [], holding_specific_news: [], rebalance_suggestions: [] });
};

export const fetchHoldingNewsImpact = (symbol?: string) => {
  const params = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
  return apiFetch<any>(`/news/holding-impact${params}`, {}, null);
};

export const executeNewsRebalanceAction = (req: {
  account_id?: string;
  symbol: string;
  action: string;
  amount: number;
  order_type?: string;
}) => apiFetch<any>('/news/rebalance-action', {
  method: 'POST',
  body: JSON.stringify(req)
});


export const fetchQuotes = async (symbols: string[]): Promise<Quote[]> => {
  if (symbols.length === 0) return [];
  const query = symbols.join(',');
  const rawMap = await apiFetch<Record<string, any>>(`/market/quotes/${query}`, {}, {});
  return Object.values(rawMap).map((q: any) => ({
    symbol: q.symbol,
    ltp: q.ltp,
    open: q.open,
    high: q.high,
    low: q.low,
    close: q.close,
    volume: q.volume,
    changePct: q.changePct ?? q.change_pct ?? 0
  }));
};

export const saveAccount = (req: AccountSaveRequest) => apiFetch<{status: string, message: string}>('/accounts/save', {
  method: 'POST',
  body: JSON.stringify(req)
});

export const testAccountCredentials = (req: AccountSaveRequest) => apiFetch<{status: string, message: string, is_authenticated: boolean}>('/accounts/test-credentials', {
  method: 'POST',
  body: JSON.stringify(req)
});

export const deleteAccount = (accountId: string) => apiFetch<{status: string, message: string}>(`/accounts/${accountId}`, {
  method: 'DELETE'
});

export const reauthenticateAccount = (accountId: string) => apiFetch<any>(`/accounts/${accountId}/reauthenticate`, {
  method: 'POST'
});

export const reauthenticateAllAccounts = () => apiFetch<any>('/accounts/reauthenticate-all', {
  method: 'POST'
});


export const updateWeights = (weightsMap: Record<string, number>) => apiFetch<{status: string}>('/accounts/weights', {

  method: 'POST',
  body: JSON.stringify({ weights: weightsMap })
});

export const fetchPollingStatus = () => apiFetch<{mode: string, is_active: boolean}>('/market/polling-status', {}, { mode: 'AUTO', is_active: false });

export const togglePolling = (mode: 'AUTO' | 'FORCE_ON' | 'PAUSED') => apiFetch<{status: string, mode: string, is_active: boolean}>('/market/polling-toggle', {
  method: 'POST',
  body: JSON.stringify({ mode })
});

export const fetchInstrumentAnalytics = (symbol: string) => apiFetch<any>(`/market/instrument/${symbol}/analytics`, {}, null);

export const fetchWatchlists = () => apiFetch<{watchlists: any[]}>('/watchlists/', {}, { watchlists: [] });

export const createWatchlist = (name: string, symbols: string[] = []) => apiFetch<{status: string, watchlist: any}>('/watchlists/', {
  method: 'POST',
  body: JSON.stringify({ name, symbols })
});

export const addSymbolToWatchlist = (watchlistId: string, symbol: string) => apiFetch<{status: string, watchlist: any}>(`/watchlists/${watchlistId}/symbols`, {
  method: 'POST',
  body: JSON.stringify({ symbol })
});

export const removeSymbolFromWatchlist = (watchlistId: string, symbol: string) => apiFetch<{status: string, watchlist: any}>(`/watchlists/${watchlistId}/symbols/${symbol}`, {
  method: 'DELETE'
});

export const deleteWatchlist = (watchlistId: string) => apiFetch<{status: string, message: string}>(`/watchlists/${watchlistId}`, {
  method: 'DELETE'
});

// Reports API
export const fetchPnlReport = (fromDate: string, toDate: string, segment?: string, accountId?: string) => {
  const params = new URLSearchParams({ from_date: fromDate, to_date: toDate });
  if (segment) params.append('segment', segment);
  if (accountId && accountId !== 'ALL') params.append('account_id', accountId);
  return apiFetch<any>(`/reports/pnl?${params}`, {}, null);
};

export const fetchPnlSummary = (fromDate: string, toDate: string, accountId?: string) => {
  const params = new URLSearchParams({ from_date: fromDate, to_date: toDate });
  if (accountId && accountId !== 'ALL') params.append('account_id', accountId);
  return apiFetch<any>(`/reports/pnl/summary?${params}`, {}, null);
};

export const fetchTradebook = (fromDate: string, toDate: string, segment?: string, accountId?: string) => {
  const params = new URLSearchParams({ from_date: fromDate, to_date: toDate });
  if (segment) params.append('segment', segment);
  if (accountId && accountId !== 'ALL') params.append('account_id', accountId);
  return apiFetch<any>(`/reports/tradebook?${params}`, {}, null);
};

export const fetchLedger = (fromDate: string, toDate: string, accountId?: string) => {
  const params = new URLSearchParams({ from_date: fromDate, to_date: toDate });
  if (accountId && accountId !== 'ALL') params.append('account_id', accountId);
  return apiFetch<any>(`/reports/ledger?${params}`, {}, null);
};

export const fetchFundBalance = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/reports/fund-balance${params}`, {}, null);
};

export const fetchTodayTrades = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any[]>(`/market/kite/trades${params}`, {}, []);
};

// GTT APIs
export const fetchGTTOrders = () => apiFetch<any[]>('/gtt/', {}, []);

export const placeGTTOrder = (req: {
  account_id: string;
  symbol: string;
  exchange: string;
  trigger_type: 'single' | 'two-leg';
  trigger_values: number[];
  last_price: number;
  orders: Array<{
    transaction_type: 'BUY' | 'SELL';
    quantity: number;
    product: string;
    order_type: string;
    price: number;
  }>;
}) => apiFetch<any>('/gtt/place', { method: 'POST', body: JSON.stringify(req) });

export const modifyGTTOrder = (triggerId: number, req: any) => apiFetch<any>(`/gtt/${triggerId}`, { method: 'PUT', body: JSON.stringify(req) });

export const deleteGTTOrder = (triggerId: number, accountId: string) => apiFetch<any>(`/gtt/${triggerId}?account_id=${accountId}`, { method: 'DELETE' });

// Deep Risk & Trajectory APIs
export const fetchDeepRiskProfile = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/portfolio/risk/deep${query}`, {}, null);
};

export const fetchRiskTrajectory = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/portfolio/risk/trajectory${query}`, {}, null);
};

export const fetchMFOverlapAnalysis = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/portfolio/risk/mf-overlap${query}`, {}, null);
};

// MF Order & SIP Management APIs
export const fetchMFInstruments = () => apiFetch<any>('/mf/instruments', {}, null);
export const fetchMFOrders = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/mf/orders${query}`, {}, null);
};

export const placeMFOrder = (req: {
  account_id: string;
  tradingsymbol: string;
  transaction_type: 'BUY' | 'SELL';
  amount?: number;
  quantity?: number;
  tag?: string;
}) => apiFetch<any>('/mf/order/place', { method: 'POST', body: JSON.stringify(req) });

export const cancelMFOrder = (orderId: string, accountId: string) =>
  apiFetch<any>(`/mf/order/${orderId}?account_id=${accountId}`, { method: 'DELETE' });

export const placeMFSIP = (req: {
  account_id: string;
  tradingsymbol: string;
  amount: number;
  frequency: string;
  instalment_day: number;
  instalments?: number;
  initial_amount?: number;
}) => apiFetch<any>('/mf/sip/place', { method: 'POST', body: JSON.stringify(req) });

export const modifyMFSIP = (req: {
  account_id: string;
  sip_id: string;
  amount?: number;
  frequency?: string;
  instalment_day?: number;
  status?: 'active' | 'paused';
}) => apiFetch<any>('/mf/sip/modify', { method: 'PUT', body: JSON.stringify(req) });

export const cancelMFSIP = (sipId: string, accountId: string) =>
  apiFetch<any>(`/mf/sip/${sipId}?account_id=${accountId}`, { method: 'DELETE' });

// Pre-trade Margin Calculation & Virtual Contract Note (Kite v3)
export const fetchOrderMargins = (orders: any[], accountId: string = 'ALL') =>
  apiFetch<any>('/market/kite/order-margins', {
    method: 'POST',
    body: JSON.stringify({ account_id: accountId, orders: Array.isArray(orders) ? orders : [orders] })
  }, null);

export const fetchBasketMargins = (orders: any[], accountId: string = 'ALL') =>
  apiFetch<any>('/market/kite/basket-margins', {
    method: 'POST',
    body: JSON.stringify({ account_id: accountId, orders: Array.isArray(orders) ? orders : [orders] })
  }, null);

export const fetchVirtualContractNote = (orders: any[], accountId: string = 'ALL') =>
  apiFetch<any>('/market/kite/contract-note', {
    method: 'POST',
    body: JSON.stringify({ account_id: accountId, orders: Array.isArray(orders) ? orders : [orders] })
  }, null);

// Position Conversion (MIS -> CNC)
export const convertPosition = (params: {
  account_id: string;
  exchange: string;
  tradingsymbol: string;
  transaction_type: string;
  position_type: string;
  quantity: number;
  old_product: string;
  new_product: string;
}) => apiFetch<any>('/portfolio/positions/convert', { method: 'POST', body: JSON.stringify(params) }, null);

// Full Order History
export const fetchAllOrders = (accountId?: string) => {
  const query = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any[]>(`/orders/${query}`, {}, []);
};

// Strategy Backtest API
export interface BacktestRunRequest {
  symbol: string;
  strategy_type: string;
  from_date?: string;
  to_date?: string;
  initial_capital?: number;
  position_size_pct?: number;
  stop_loss_pct?: number;
  target_pct?: number;
  slippage_pct?: number;
  brokerage_per_trade?: number;
  params?: Record<string, any>;
}

export const runBacktest = (req: BacktestRunRequest) =>
  apiFetch<any>('/backtest/run', { method: 'POST', body: JSON.stringify(req) }, null);

export const fetchBacktestPresets = () =>
  apiFetch<{ strategies: any[] }>('/backtest/preset-strategies', {}, { strategies: [] });

// AI Signals API
export const analyzeSymbolAI = (symbol: string) =>
  apiFetch<any>(`/ai/analyze/${symbol}`, { method: 'POST' }, null);

export const scanAIMarket = (universe: string = 'ALL') =>
  apiFetch<any>(`/ai/scan?universe=${universe}`, { method: 'POST' }, null);


export const scanAIPortfolio = () =>
  apiFetch<any>('/ai/scan-portfolio', { method: 'POST' }, null);

export const approveAISignal = (ticketId: string, accountIds?: string[]) =>
  apiFetch<any>(`/ai/signals/${ticketId}/approve`, { method: 'POST', body: JSON.stringify({ account_ids: accountIds }) });

export const rejectAISignal = (ticketId: string) =>
  apiFetch<any>(`/ai/signals/${ticketId}/reject`, { method: 'POST' });

export const clearAIHistory = () =>
  apiFetch<any>('/ai/history', { method: 'DELETE' });

// ─── Investment Profile API ───────────────────────────────────────────────────
export interface InvestmentProfile {
  account_id?: string;
  goal: string;
  horizon: string;
  risk_reaction: string;
  sector_preference: string;
  sip_budget: string;
  risk_tolerance: string;
  strategy_name?: string;
  completed: boolean;
  version: number;
}

export const fetchInvestmentProfile = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<InvestmentProfile>(`/profile${params}`, {}, {
    goal: 'WEALTH_CREATION', horizon: '5-10 YEARS', risk_reaction: 'HOLD_STEADY',
    sector_preference: 'DIVERSIFIED', sip_budget: '25K-1L',
    risk_tolerance: 'MODERATE', strategy_name: 'Balanced Alpha Creation', completed: false, version: 1
  });
};

export const fetchAllProfiles = () =>
  apiFetch<any>('/profile/all', {}, { global: {}, accounts: {} });

export const saveInvestmentProfile = (profile: Partial<InvestmentProfile>, accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  const fallback = {
    status: 'saved',
    account_id: accountId || 'global',
    profile: {
      goal: 'WEALTH_CREATION',
      horizon: '5-10 YEARS',
      risk_reaction: 'HOLD_STEADY',
      sector_preference: 'DIVERSIFIED',
      sip_budget: '25K-1L',
      risk_tolerance: 'MODERATE',
      strategy_name: 'Balanced Alpha Creation',
      ...profile,
      completed: true,
      version: 1,
    }
  };
  return apiFetch<any>(`/profile${params}`, { 
    method: 'POST', 
    body: JSON.stringify({ ...profile, account_id: accountId || profile.account_id }) 
  }, fallback);
};

export const resetInvestmentProfile = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/profile${params}`, { method: 'DELETE' });
};

// ── Wealth Management APIs ──────────────────────────────────────────────────
export const fetchWealthDashboard = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/dashboard${params}`, {}, null);
};

export const fetchTargetAllocation = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/target-allocation${params}`, {}, null);
};

export const updateTargetAllocation = (allocation: { equity: number; mutual_fund: number; cash: number }, accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/target-allocation${params}`, {
    method: 'PUT',
    body: JSON.stringify({ ...allocation, account_id: accountId }),
  });
};

export const fetchDriftAnalysis = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/drift${params}`, {}, null);
};

export const generateRebalancePlan = (
  accountId?: string, 
  mode: 'TACTICAL' | 'SIP_REBALANCE' = 'TACTICAL',
  accountTargets?: Record<string, number>
) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/rebalance-plan${params}`, {
    method: 'POST',
    body: JSON.stringify({ 
      account_id: accountId && accountId !== 'ALL' ? accountId : undefined, 
      mode,
      account_targets: accountTargets 
    }),
  });
};

export const executeRebalancePlan = (planId: string, actions: any[], accountId?: string) =>
  apiFetch<any>('/wealth/rebalance-plan/execute', {
    method: 'POST',
    body: JSON.stringify({ plan_id: planId, actions, account_id: accountId }),
  });

export const fetchRebalanceSchedule = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/schedule${params}`, {}, null);
};

export const updateRebalanceSchedule = (schedule: { frequency?: string; drift_threshold_pct?: number; auto_execute?: boolean }, accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any>(`/wealth/schedule${params}`, {
    method: 'PUT',
    body: JSON.stringify({ ...schedule, account_id: accountId }),
  });
};

export const fetchRebalanceHistory = (accountId?: string) => {
  const params = accountId && accountId !== 'ALL' ? `?account_id=${accountId}` : '';
  return apiFetch<any[]>(`/wealth/history${params}`, {}, []);
};

