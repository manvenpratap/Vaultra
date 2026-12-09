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

export function useAccounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [margins, setMargins] = useState<Record<string, MarginInfo>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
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

      // Calculate holdingsAllocationPct if needed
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

      setAccounts(normalizedAccounts);
      setMargins(marginMap);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch accounts data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const reconnect = async (id: string): Promise<any> => {
    try {
      const res = await apiReconnect(id);
      await loadData();
      return res;
    } catch (err: any) {
      console.error('Reconnect failed', err);
      throw err;
    }
  };

  const saveAccount = async (accountData: any) => {
    await apiSaveAccount(accountData);
    await loadData();
  };

  const deleteAccount = async (id: string) => {
    await apiDeleteAccount(id);
    await loadData();
  };

  const updateWeights = async (weightsMap: Record<string, number>) => {
    await apiUpdateWeights(weightsMap);
    await loadData();
  };

  const reconnectAll = async (): Promise<any> => {
    try {
      const res = await apiReconnectAll();
      await loadData();
      return res;
    } catch (err: any) {
      console.error('Reconnect all failed', err);
      throw err;
    }
  };

  return { 
    accounts, 
    margins, 
    loading, 
    error, 
    refetch: loadData, 
    reconnect,
    saveAccount,
    deleteAccount,
    updateWeights,
    reconnectAll
  };
}
