import { useState, useEffect, useCallback } from 'react';
import { Account, MarginInfo } from '../types';
import { 
  fetchAccounts, 
  fetchMargins, 
  reconnectAccount as apiReconnect,
  saveAccount as apiSaveAccount,
  deleteAccount as apiDeleteAccount,
  updateWeights as apiUpdateWeights,
  reconnectAllAccounts as apiReconnectAll
} from '../utils/api';

interface SharedAccountsState {
  accounts: Account[];
  margins: Record<string, MarginInfo>;
  loading: boolean;
  error: string | null;
}

let _sharedAccounts: SharedAccountsState = {
  accounts: [],
  margins: {},
  loading: true,
  error: null,
};
let _lastAccountsFetchMs = 0;
let _sharedInFlight: Promise<void> | null = null;
const _accountSubscribers = new Set<(s: SharedAccountsState) => void>();

function _publishAccountsState(next: SharedAccountsState) {
  _sharedAccounts = next;
  _accountSubscribers.forEach(cb => cb(next));
}

async function _loadSharedAccounts(force = false): Promise<void> {
  if (!force && _sharedAccounts.accounts.length > 0 && (Date.now() - _lastAccountsFetchMs) < 12000) {
    return;
  }
  if (_sharedInFlight && !force) {
    return _sharedInFlight;
  }
  _sharedInFlight = (async () => {
    try {
      if (_sharedAccounts.accounts.length === 0) {
        _publishAccountsState({ ..._sharedAccounts, loading: true });
      }
      const [accData, marginRes] = await Promise.all([
        fetchAccounts(),
        fetchMargins()
      ]);

      const normalizedAccounts: Account[] = accData.map((acc: any) => {
        const id = acc.account_id || acc.id;
        const stockVal = Number(acc.stockValue ?? acc.stock_value ?? 0);
        const mfVal = Number(acc.mfValue ?? acc.mf_value ?? 0);
        const holdingsVal = Number(acc.holdingsValue ?? acc.holdings_value ?? (stockVal + mfVal));
        const cashBal = Number(acc.cashBalance ?? acc.cash_balance ?? 0);
        const totalVal = Number(acc.totalAccountValue ?? acc.total_account_value ?? (holdingsVal + cashBal));
        return {
          id,
          account_id: id,
          broker: (acc.broker || '').toUpperCase(),
          label: acc.label,
          userId: acc.userId || acc.user_id || id,
          user_id: acc.user_id || acc.userId || id,
          allocationWeight: acc.allocationWeight !== undefined ? acc.allocationWeight : (acc.allocation_weight ?? 0),
          stockValue: stockVal,
          mfValue: mfVal,
          holdingsValue: holdingsVal,
          cashBalance: cashBal,
          totalAccountValue: totalVal,
          holdingsAllocationPct: acc.holdingsAllocationPct ?? acc.holdings_allocation_pct,
          wealthAllocationPct: acc.wealthAllocationPct ?? acc.wealth_allocation_pct,
          status: acc.status || (acc.is_authenticated ? 'connected' : 'disconnected'),
          auth_error: acc.auth_error || '',
          hasPassword: acc.hasPassword ?? acc.has_password,
          hasTotp: acc.hasTotp ?? acc.has_totp,
          totpMasked: acc.totpMasked ?? acc.totp_masked,
          avatarUrl: acc.avatarUrl || acc.avatar_url || '',
          avatar_url: acc.avatar_url || acc.avatarUrl || '',
        };
      });

      const totalHoldings = normalizedAccounts.reduce((sum, a) => sum + (a.holdingsValue || 0), 0);
      normalizedAccounts.forEach(acc => {
        if (acc.holdingsAllocationPct === undefined || isNaN(acc.holdingsAllocationPct)) {
          acc.holdingsAllocationPct = totalHoldings > 0
            ? Number(((acc.holdingsValue || 0) / totalHoldings * 100).toFixed(2))
            : (normalizedAccounts.length > 0 ? Number((100 / normalizedAccounts.length).toFixed(2)) : 0);
        }
      });

      const marginMap: Record<string, MarginInfo> = {};
      if (marginRes && marginRes.margins) {
        marginRes.margins.forEach((m: any) => {
          const accId = m.account_id || m.accountId;
          if (accId) {
            marginMap[accId] = {
              availableCash: m.available_cash ?? m.availableCash ?? 0,
              usedMargin: m.used_margin ?? m.usedMargin ?? 0,
              totalCollateral: m.total_collateral ?? m.totalCollateral ?? 0,
              broker: m.broker,
              accountId: accId
            };
          }
        });
      }

      _lastAccountsFetchMs = Date.now();
      _publishAccountsState({
        accounts: normalizedAccounts,
        margins: marginMap,
        loading: false,
        error: null,
      });
    } catch (err: any) {
      _publishAccountsState({
        ..._sharedAccounts,
        loading: false,
        error: err.message || 'Failed to fetch accounts data',
      });
    } finally {
      _sharedInFlight = null;
    }
  })();
  return _sharedInFlight;
}

export function useAccounts() {
  const [state, setState] = useState<SharedAccountsState>(_sharedAccounts);

  const loadData = useCallback(async (force = true) => {
    await _loadSharedAccounts(force);
  }, []);

  useEffect(() => {
    _accountSubscribers.add(setState);
    _loadSharedAccounts(false);
    return () => {
      _accountSubscribers.delete(setState);
    };
  }, []);

  const reconnect = useCallback(async (id: string): Promise<any> => {
    try {
      const res = await apiReconnect(id);
      await loadData(true);
      return res;
    } catch (err: any) {
      console.error('Reconnect failed', err);
      throw err;
    }
  }, [loadData]);

  const saveAccount = useCallback(async (accountData: any) => {
    await apiSaveAccount(accountData);
    await loadData(true);
  }, [loadData]);

  const deleteAccount = useCallback(async (id: string) => {
    await apiDeleteAccount(id);
    await loadData(true);
  }, [loadData]);

  const updateWeights = useCallback(async (weightsMap: Record<string, number>) => {
    await apiUpdateWeights(weightsMap);
    await loadData(true);
  }, [loadData]);

  const reconnectAll = useCallback(async (): Promise<any> => {
    try {
      const res = await apiReconnectAll();
      await loadData(true);
      return res;
    } catch (err: any) {
      console.error('Reconnect all failed', err);
      throw err;
    }
  }, [loadData]);

  return { 
    accounts: state.accounts, 
    margins: state.margins, 
    loading: state.loading, 
    error: state.error, 
    refetch: loadData, 
    reconnect,
    saveAccount,
    deleteAccount,
    updateWeights,
    reconnectAll
  };
}
