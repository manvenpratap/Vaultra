import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Account } from '../types';
import { fetchAccounts } from '../utils/api';
import { syncPreferenceKey } from '../utils/preferencesSync';

export type PortfolioScopeMode = 'consolidated' | 'individual';
export type TradeExecutionFilter = 'REAL' | 'PAPER';

interface PortfolioScopeContextType {
  scope: PortfolioScopeMode;
  selectedAccountId: string; // 'ALL' if consolidated, or account_id if individual
  activeAccount: Account | null;
  accounts: Account[];
  loading: boolean;
  tradeExecutionFilter: TradeExecutionFilter;
  setTradeExecutionFilter: (filter: TradeExecutionFilter) => void;
  toggleTradeExecutionFilter: () => void;
  setConsolidatedScope: () => void;
  setIndividualScope: (accountId: string) => void;
  toggleScope: () => void;
  refreshAccounts: () => Promise<void>;
}

const PortfolioScopeContext = createContext<PortfolioScopeContextType | undefined>(undefined);

const STORAGE_SCOPE_KEY = 'vaultra_portfolio_scope_mode';
const STORAGE_ACCOUNT_KEY = 'vaultra_portfolio_selected_account';
const STORAGE_TRADE_FILTER_KEY = 'vaultra_trade_execution_filter';

export const PortfolioScopeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize trade execution filter from localStorage - strictly defaults to 'REAL'
  const [tradeExecutionFilter, setTradeExecutionFilterState] = useState<TradeExecutionFilter>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_TRADE_FILTER_KEY);
      if (saved === 'PAPER') return 'PAPER';
    }
    return 'REAL'; // Auto-filter paper trades by default
  });

  const setTradeExecutionFilter = useCallback((filter: TradeExecutionFilter) => {
    setTradeExecutionFilterState(filter);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_TRADE_FILTER_KEY, filter);
    }
  }, []);

  const toggleTradeExecutionFilter = useCallback(() => {
    setTradeExecutionFilterState(prev => {
      const next = prev === 'REAL' ? 'PAPER' : 'REAL';
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_TRADE_FILTER_KEY, next);
      }
      return next;
    });
  }, []);

  // Initialize scope mode from localStorage
  const [scope, setScopeState] = useState<PortfolioScopeMode>(() => {
    const saved = localStorage.getItem(STORAGE_SCOPE_KEY);
    return (saved === 'individual' || saved === 'consolidated') ? saved : 'consolidated';
  });

  // Initialize selected account ID from localStorage
  const [selectedAccountId, setSelectedAccountIdState] = useState<string>(() => {
    const savedScope = localStorage.getItem(STORAGE_SCOPE_KEY);
    const savedAccount = localStorage.getItem(STORAGE_ACCOUNT_KEY);
    if (savedScope === 'individual' && savedAccount && savedAccount !== 'ALL') {
      return savedAccount;
    }
    return 'ALL';
  });

  const loadAccounts = useCallback(async () => {
    try {
      setLoading(true);
      const accs = await fetchAccounts();
      setAccounts(accs);

      // If in individual mode and selectedAccountId is invalid or 'ALL', default to first account
      if (accs.length > 0) {
        setSelectedAccountIdState((prev) => {
          const currentScope = localStorage.getItem(STORAGE_SCOPE_KEY);
          if (currentScope === 'individual') {
            const found = accs.find((a) => a.id === prev || (a as any).account_id === prev || a.userId === prev);
            if (!found) {
              const defaultId = accs[0].id || (accs[0] as any).account_id || accs[0].userId;
              localStorage.setItem(STORAGE_ACCOUNT_KEY, defaultId);
              return defaultId;
            }
          }
          return prev;
        });
      }
    } catch (err) {
      console.error('Error fetching accounts in PortfolioScopeProvider:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const activeAccount = useMemo(() => {
    if (scope === 'consolidated' || selectedAccountId === 'ALL') {
      return null;
    }
    return (
      accounts.find(
        (a) => a.id === selectedAccountId || (a as any).account_id === selectedAccountId || a.userId === selectedAccountId
      ) || null
    );
  }, [scope, selectedAccountId, accounts]);

  const setConsolidatedScope = useCallback(() => {
    setScopeState('consolidated');
    setSelectedAccountIdState('ALL');
    localStorage.setItem(STORAGE_SCOPE_KEY, 'consolidated');
    localStorage.setItem(STORAGE_ACCOUNT_KEY, 'ALL');
    syncPreferenceKey(STORAGE_SCOPE_KEY, 'consolidated');
    syncPreferenceKey(STORAGE_ACCOUNT_KEY, 'ALL');
  }, []);

  const setIndividualScope = useCallback(
    (accountId: string) => {
      setScopeState('individual');
      setSelectedAccountIdState(accountId);
      localStorage.setItem(STORAGE_SCOPE_KEY, 'individual');
      localStorage.setItem(STORAGE_ACCOUNT_KEY, accountId);
      syncPreferenceKey(STORAGE_SCOPE_KEY, 'individual');
      syncPreferenceKey(STORAGE_ACCOUNT_KEY, accountId);
    },
    []
  );

  const toggleScope = useCallback(() => {
    if (scope === 'consolidated') {
      const targetId =
        selectedAccountId !== 'ALL'
          ? selectedAccountId
          : accounts.length > 0
          ? accounts[0].id || (accounts[0] as any).account_id || accounts[0].userId
          : 'ALL';
      setIndividualScope(targetId);
    } else {
      setConsolidatedScope();
    }
  }, [scope, selectedAccountId, accounts, setIndividualScope, setConsolidatedScope]);

  const value = useMemo(
    () => ({
      scope,
      selectedAccountId,
      activeAccount,
      accounts,
      loading,
      tradeExecutionFilter,
      setTradeExecutionFilter,
      toggleTradeExecutionFilter,
      setConsolidatedScope,
      setIndividualScope,
      toggleScope,
      refreshAccounts: loadAccounts,
    }),
    [
      scope,
      selectedAccountId,
      activeAccount,
      accounts,
      loading,
      tradeExecutionFilter,
      setTradeExecutionFilter,
      toggleTradeExecutionFilter,
      setConsolidatedScope,
      setIndividualScope,
      toggleScope,
      loadAccounts,
    ]
  );

  return (
    <PortfolioScopeContext.Provider value={value}>
      {children}
    </PortfolioScopeContext.Provider>
  );
};

export const usePortfolioScope = (): PortfolioScopeContextType => {
  const context = useContext(PortfolioScopeContext);
  if (!context) {
    throw new Error('usePortfolioScope must be used within a PortfolioScopeProvider');
  }
  return context;
};

/** Authoritative detection of paper / simulated trade, position, or order records */
export function isPaperRecord(record: any): boolean {
  if (!record) return false;
  if (record.is_paper === true) return true;
  const prod = String(record.product || '');
  if (prod.includes('[PAPER]')) return true;
  const orderId = String(record.order_id || record.id || record.pos_id || '');
  if (orderId.startsWith('PAPER-')) return true;
  const symbol = String(record.symbol || record.tradingsymbol || '');
  if (symbol.startsWith('PAPER-')) return true;
  const msg = String(record.status_message || record.statusMessage || '').toLowerCase();
  if (msg.includes('paper trade') || msg.includes('simulated')) return true;
  return false;
}

/** Standardized array filter applying active execution scope (REAL vs PAPER) */
export function filterByExecutionFilter<T>(items: T[], filter: TradeExecutionFilter): T[] {
  if (!Array.isArray(items)) return [];
  if (filter === 'PAPER') {
    return items.filter(item => isPaperRecord(item));
  }
  return items.filter(item => !isPaperRecord(item));
}

