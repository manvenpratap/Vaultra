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

      const normalizedAccounts: Account[] = accData.map((acc: any) => ({
        id: acc.account_id || acc.id,
        broker: acc.broker.toUpperCase(),
        label: acc.label,
        userId: acc.user_id || acc.userId || acc.account_id,
        allocationWeight: acc.allocation_weight !== undefined ? acc.allocation_weight : acc.allocationWeight,
        status: acc.is_authenticated ? 'connected' : (acc.status || 'disconnected'),
        hasPassword: acc.has_password,
        hasTotp: acc.has_totp,
        totpMasked: acc.totp_masked
      }));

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

  const reconnect = async (id: string) => {
    try {
      await apiReconnect(id);
      await loadData();
    } catch (err: any) {
      console.error('Reconnect failed', err);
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

  const reconnectAll = async () => {
    await apiReconnectAll();
    await loadData();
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
