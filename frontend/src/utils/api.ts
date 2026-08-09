import { Account, AccountSaveRequest, Holding, MFHolding, Position, PortfolioSummary, OrderRequest, TradeSignal, MarginInfo, Quote } from '../types';

const API_BASE = '/api';

async function apiFetch<T>(endpoint: string, options: RequestInit = {}, fallback: T | null = null): Promise<T> {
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
    
    return await res.json();
  } catch (error) {
    if (fallback !== null) {
      return fallback;
    }
    throw error;
  }
}

export const fetchAccounts = async (): Promise<Account[]> => {
  const raw = await apiFetch<any[]>('/accounts/', {}, []);
  return raw.map(acc => {
    const userId = acc.user_id || acc.userId || acc.account_id || acc.id || '';
    const accId = acc.account_id || acc.id || userId;
    return {
      id: accId,
      account_id: accId,
      userId: userId,
      user_id: userId,
      broker: (acc.broker || '').toUpperCase() as any,
      label: acc.label || 'Account',
      allocationWeight: acc.allocation_weight !== undefined ? acc.allocation_weight : (acc.allocationWeight ?? 1.0),
      status: acc.is_authenticated ? 'connected' : (acc.status || 'disconnected'),
      hasPassword: acc.has_password,
      hasTotp: acc.has_totp,
      totpMasked: acc.totp_masked
    };
  });
};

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

  const totalInvested = holdings.reduce((sum, h) => sum + (h.qty * h.avgPrice), 0);
  const totalValue = summary.total_value || 0;
  const totalPnl = summary.total_pnl || 0;
  const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

  return {
    totalValue,
    totalPnl,
    totalPnlPct: Number(totalPnlPct.toFixed(2)),
    totalInvested: Number(totalInvested.toFixed(2)),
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

export const fetchAISignals = () => apiFetch<TradeSignal[]>('/ai/signals', {}, []);

export const approveSignal = (ticketId: string) => apiFetch<{status: string}>(`/ai/signals/${ticketId}/approve`, {
  method: 'POST'
});

export const rejectSignal = (ticketId: string) => apiFetch<{status: string}>(`/ai/signals/${ticketId}/reject`, {
  method: 'POST'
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

export const deleteAccount = (accountId: string) => apiFetch<{status: string, message: string}>(`/accounts/${accountId}`, {
  method: 'DELETE'
});

export const reconnectAllAccounts = () => apiFetch<{status: string}>(`/accounts/reconnect-all`, {
  method: 'POST'
});

export const reconnectAccount = (_accountId: string) => apiFetch<{status: string}>(`/accounts/reconnect-all`, {
  method: 'POST'
});

export const updateWeights = (weightsMap: Record<string, number>) => apiFetch<{status: string}>(`/accounts/save`, {
  method: 'POST',
  body: JSON.stringify(weightsMap)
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
