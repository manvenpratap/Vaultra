import { useState, useEffect, useMemo } from 'react';
import { AccountCard } from '../components/AccountCard';
import { AccountModal } from '../components/AccountModal';
import { BrokerLogo } from '../components/BrokerLogo';
import { useAccounts } from '../hooks/useAccounts';
import { useAppModal } from '../context/AppModalContext';
import { Account } from '../types';
import { formatCurrency } from '../utils/formatters';
import { apiFetch } from '../utils/api';
import { 
  Plus, 
  RefreshCw, 
  Sliders, 
  ShieldCheck, 
  PieChart, 
  RotateCcw, 
  Equal, 
  Save, 
  CheckCircle2, 
  AlertTriangle,
  Smartphone,
  Copy,
  Check,
  X,
  ExternalLink,
  Wifi
} from 'lucide-react';

const PALETTE = ['#00d4ff', '#7c4dff', '#00e676', '#ffab00', '#ff5252', '#e91e63', '#00bcd4', '#9c27b0'];

export function Accounts() {
  const { accounts, margins, reconnect, saveAccount, deleteAccount, updateWeights, reconnectAll } = useAccounts();
  const { showSuccess, showError, showConfirm } = useAppModal();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isReconnectingAll, setIsReconnectingAll] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>({});
  const [isSavingTargets, setIsSavingTargets] = useState(false);
  const [showPairModal, setShowPairModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedEmulatorUrl, setCopiedEmulatorUrl] = useState(false);
  const [serverInfo, setServerInfo] = useState<{
    endpoint: string;
    lan_ip?: string;
    emulator_endpoint?: string;
    status: string;
    authenticated_vaults?: number;
  } | null>(null);
  const [serverPingMs, setServerPingMs] = useState<number | null>(null);
  const [serverTesting, setServerTesting] = useState(false);

  const probeServer = async () => {
    setServerTesting(true);
    const start = performance.now();
    try {
      const res = await apiFetch<any>('/server-info', {}, null);
      const elapsed = Math.round(performance.now() - start);
      if (res && res.status === 'online') {
        setServerInfo(res);
        setServerPingMs(elapsed);
      } else {
        const hRes = await apiFetch<any>('/health', {}, null);
        const elapsed2 = Math.round(performance.now() - start);
        if (hRes && hRes.status === 'ok') {
          setServerInfo({
            endpoint: 'http://192.168.1.5:8001',
            emulator_endpoint: 'http://10.0.2.2:8001',
            status: 'online',
            lan_ip: '192.168.1.5'
          });
          setServerPingMs(elapsed2);
        }
      }
    } catch {
      setServerPingMs(null);
    } finally {
      setServerTesting(false);
    }
  };

  useEffect(() => {
    if (showPairModal) {
      probeServer();
    }
  }, [showPairModal]);

  // Sync target weights from accounts when loaded - default to current holdings weights!
  useEffect(() => {
    if (accounts.length > 0) {
      setTargetWeights(prev => {
        const hasExistingNonZero = Object.values(prev).some(v => v > 0);
        const next: Record<string, number> = { ...prev };
        accounts.forEach(a => {
          const hPct = a.holdingsAllocationPct !== undefined ? a.holdingsAllocationPct : 0;
          if (next[a.id] === undefined || !hasExistingNonZero) {
            next[a.id] = Number(hPct.toFixed(1));
          }
        });
        return next;
      });
    }
  }, [accounts]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleOpenAddModal = () => {
    setEditingAccount(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (account: Account) => {
    setEditingAccount(account);
    setIsModalOpen(true);
  };

  const handleDeleteAccount = (id: string) => {
    const acc = accounts.find(a => a.id === id);
    showConfirm({
      title: `Remove Account ${acc?.label || id}?`,
      badge: 'VAULT_SECURITY // UNLINK',
      message: `Are you sure you want to remove ${acc?.label || id} (${acc?.broker.toUpperCase()} - ${acc?.userId})? Local credentials will be deleted from your secure vault.`,
      confirmLabel: 'Remove Account',
      cancelLabel: 'Keep Account',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteAccount(id);
          showSuccess({
            title: 'Account Removed',
            badge: 'VAULT // UNLINKED',
            message: `Account ${acc?.label || id} was unlinked and deleted successfully.`
          });
        } catch (err) {
          showError({
            title: 'Failed to Remove Account',
            badge: 'VAULT // DELETE_ERROR',
            message: 'An error occurred while deleting account credentials.'
          });
        }
      }
    });
  };

  const handleSaveAccount = async (accountData: any) => {
    await saveAccount(accountData);
    showToast(`Account '${accountData.label}' saved & credentials updated successfully!`);
  };

  const handleReconnectAll = async () => {
    setIsReconnectingAll(true);
    try {
      await reconnectAll();
      showSuccess({
        title: 'All Vault Accounts Reconnected',
        badge: 'BROKER_LINK // ACTIVE',
        message: 'Active sessions refreshed across all connected Zerodha and Upstox family vaults.'
      });
    } catch (err) {
      showError({
        title: 'Reconnection Failed',
        badge: 'BROKER_LINK // ERROR',
        message: 'Failed to reconnect one or more broker accounts. Please verify active credentials.'
      });
    } finally {
      setIsReconnectingAll(false);
    }
  };

  const totalHoldingsValue = useMemo(() => {
    return accounts.reduce((sum, a) => sum + (a.holdingsValue || 0), 0);
  }, [accounts]);

  const totalTargetSum = useMemo(() => {
    return Object.values(targetWeights).reduce((sum, val) => sum + (Number(val) || 0), 0);
  }, [targetWeights]);

  const isTargetSumValid = Math.abs(totalTargetSum - 100) <= 0.5;

  const handleResetToHoldings = () => {
    const matched: Record<string, number> = {};
    accounts.forEach(a => {
      matched[a.id] = Number((a.holdingsAllocationPct || 0).toFixed(1));
    });
    setTargetWeights(matched);
    showToast('Target rebalancing allocations reset to match current live holdings.');
  };

  const handleEqualize = () => {
    if (accounts.length === 0) return;
    const eq = Number((100 / accounts.length).toFixed(1));
    const equalized: Record<string, number> = {};
    accounts.forEach(a => {
      equalized[a.id] = eq;
    });
    setTargetWeights(equalized);
    showToast(`Target rebalancing allocations equalized to ${eq}% each.`);
  };

  const handleTargetWeightChange = (accId: string, value: number) => {
    setTargetWeights(prev => ({
      ...prev,
      [accId]: Math.max(0, Math.min(100, Number(value) || 0))
    }));
  };

  const handleSaveRebalanceTargets = async () => {
    if (!isTargetSumValid) {
      showError({
        title: 'Target Allocations Invalid',
        badge: 'REBALANCE // VALIDATION_ERROR',
        message: `Target allocations currently sum to ${totalTargetSum.toFixed(1)}%. They must equal exactly 100.0% before saving.`
      });
      return;
    }
    setIsSavingTargets(true);
    try {
      const weightsMap: Record<string, number> = {};
      Object.entries(targetWeights).forEach(([accId, pct]) => {
        weightsMap[accId] = Number((pct / 100).toFixed(4));
      });
      await updateWeights(weightsMap);
      showSuccess({
        title: 'Rebalancing Allocations Saved',
        badge: 'REBALANCE // SAVED',
        message: 'Family vault rebalancing target weights have been saved successfully.'
      });
    } catch (err: any) {
      showError({
        title: 'Failed to Save Allocations',
        badge: 'REBALANCE // ERROR',
        message: 'Could not persist target rebalancing allocations to server.'
      });
    } finally {
      setIsSavingTargets(false);
    }
  };

  return (
    <div className="page-container">
      {/* Notification Toast */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: 'rgba(0, 230, 118, 0.95)',
          color: '#000',
          padding: '12px 20px',
          borderRadius: '12px',
          fontWeight: '600',
          boxShadow: '0 8px 32px rgba(0, 230, 118, 0.3)',
          zIndex: 2000,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <ShieldCheck size={18} />
          {toastMessage}
        </div>
      )}

      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>Family Vaults</h2>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '2px 8px',
            borderRadius: '6px',
            fontSize: '10px',
            fontWeight: 700,
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            color: 'var(--profit-green)'
          }}>
            <ShieldCheck size={12} /> AES-128 Encrypted
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button 
            className="btn-secondary" 
            onClick={() => setShowPairModal(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '4px 10px', minHeight: '30px' }}
            title="Connect your mobile phone to this desktop vault"
          >
            <Smartphone size={14} /> Pair Mobile
          </button>

          <button 
            className="btn-secondary" 
            onClick={handleReconnectAll}
            disabled={isReconnectingAll}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '4px 10px', minHeight: '30px' }}
          >
            <RefreshCw size={14} className={isReconnectingAll ? 'spin' : ''} />
            {isReconnectingAll ? 'Reconnecting...' : 'Reconnect All'}
          </button>
          
          <button 
            className="btn-primary" 
            onClick={handleOpenAddModal}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '4px 10px', minHeight: '30px' }}
          >
            <Plus size={14} /> Add Account
          </button>
        </div>
      </div>

      {/* Accounts Cards Grid */}
      {accounts.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '40px 24px', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '16px', fontWeight: '700', marginBottom: '8px', color: 'var(--text-primary)' }}>No Family Accounts Connected</p>
          <p style={{ fontSize: '13px', marginBottom: '24px', color: 'var(--text-muted)', maxWidth: '520px', margin: '0 auto 24px auto' }}>
            If you already added your accounts on your desktop workstation, sync them directly to this device over your local network without re-entering credentials.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button 
              className="btn-primary" 
              onClick={() => {
                localStorage.setItem('multitrader_api_base', 'http://192.168.1.5:8001');
                window.location.reload();
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <RefreshCw size={16} /> Sync From Desktop Vault (192.168.1.5)
            </button>
            <a 
              href="/settings" 
              className="btn-secondary" 
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}
            >
              <Smartphone size={16} /> Server Settings
            </a>
            <button className="btn-secondary" onClick={handleOpenAddModal} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Plus size={16} /> Add Manually
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3">
          {accounts.map(acc => (
            <AccountCard 
              key={acc.id} 
              account={acc} 
              margin={margins[acc.id]} 
              onReconnect={reconnect}
              onEdit={handleOpenEditModal}
              onDelete={handleDeleteAccount}
            />
          ))}
        </div>
      )}

      {/* Family Holdings Allocation & Consolidated Rebalancing Section */}
      {accounts.length > 0 && (
        <div className="glass-card" style={{ marginTop: '28px', padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px' }}>
                <PieChart size={18} className="icon-blue" /> Family Holdings Allocation & Consolidated Rebalancing
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', marginBottom: 0 }}>
                Live percentages reflect real holdings. When rebalancing all accounts together, modify the target rebalancing weights below.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={handleResetToHoldings}
                style={{ fontSize: '12px', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                title="Reset target weights to match exact current holdings"
              >
                <RotateCcw size={14} /> Match Holdings
              </button>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={handleEqualize}
                style={{ fontSize: '12px', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                title="Distribute 100% equally across all family accounts"
              >
                <Equal size={14} /> Equalize (1/N)
              </button>
              <button 
                type="button" 
                className="btn-primary" 
                onClick={handleSaveRebalanceTargets}
                disabled={!isTargetSumValid || isSavingTargets}
                style={{ fontSize: '12px', padding: '6px 14px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Save size={14} /> {isSavingTargets ? 'Saving...' : 'Save Rebalance Targets'}
              </button>
            </div>
          </div>

          {/* Bar 1: Current Holdings Allocation (Real breakdown) */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Current Holdings Breakdown ({formatCurrency(totalHoldingsValue)} Total)
              </span>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Based on Live Stock + MF Holdings
              </span>
            </div>
            
            <div style={{ height: '26px', display: 'flex', borderRadius: '10px', overflow: 'hidden', width: '100%', background: 'rgba(255, 255, 255, 0.05)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)' }}>
              {accounts.map((acc, i) => {
                const color = PALETTE[i % PALETTE.length];
                const pct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
                return (
                  <div 
                    key={acc.id}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#000',
                      fontSize: '11px',
                      fontWeight: '800',
                      transition: 'width 0.4s ease'
                    }}
                    title={`${acc.label}: ${pct.toFixed(1)}% (${formatCurrency(acc.holdingsValue)})`}
                  >
                    {pct >= 6 ? `${acc.label} (${pct.toFixed(0)}%)` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bar 2: Target Consolidated Rebalancing Allocation */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Sliders size={14} /> Target Consolidated Rebalancing Weights
              </span>
              <span 
                className="mono" 
                style={{ 
                  fontSize: '12px', 
                  fontWeight: 700, 
                  color: isTargetSumValid ? 'var(--profit-green)' : 'var(--loss-red)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {isTargetSumValid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                Total Target: {totalTargetSum.toFixed(1)}% {isTargetSumValid ? '✓' : '(Must sum to 100%)'}
              </span>
            </div>
            
            <div style={{ height: '26px', display: 'flex', borderRadius: '10px', overflow: 'hidden', width: '100%', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(0, 245, 212, 0.25)' }}>
              {accounts.map((acc, i) => {
                const color = PALETTE[i % PALETTE.length];
                const targetPct = targetWeights[acc.id] ?? (acc.holdingsAllocationPct || 0);
                return (
                  <div 
                    key={acc.id}
                    style={{
                      width: `${targetPct}%`,
                      backgroundColor: color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#000',
                      fontSize: '11px',
                      fontWeight: '800',
                      transition: 'width 0.2s ease'
                    }}
                    title={`${acc.label} Target: ${targetPct.toFixed(1)}%`}
                  >
                    {targetPct >= 6 ? `${acc.label} (${targetPct.toFixed(0)}%)` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Account Modifiable Target Controls */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
            {accounts.map((acc, i) => {
              const color = PALETTE[i % PALETTE.length];
              const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
              const targetPct = targetWeights[acc.id] ?? currentPct;
              const drift = Number((targetPct - currentPct).toFixed(1));
              const isOver = drift < -0.5;
              const isUnder = drift > 0.5;

              return (
                <div 
                  key={acc.id} 
                  style={{ 
                    background: 'rgba(255,255,255,0.02)', 
                    padding: '16px', 
                    borderRadius: '12px', 
                    border: '1px solid rgba(255,255,255,0.07)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '12px', height: '12px', backgroundColor: color, borderRadius: '50%', flexShrink: 0 }}></div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-primary)' }}>{acc.label}</span>
                        <BrokerLogo broker={acc.broker} size="xs" />
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        Current Weight: <strong style={{ color: 'var(--text-primary)' }}>{currentPct.toFixed(1)}%</strong>
                      </div>
                      {acc.holdingsValue !== undefined && acc.holdingsValue > 0 && (
                        <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {formatCurrency(acc.holdingsValue)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Target modifier input & slider */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Target Rebalance Weight:</span>
                    <span className="mono" style={{ fontWeight: 700, color: color }}>{targetPct.toFixed(1)}%</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input
                      type="range"
                      min="0.0"
                      max="100.0"
                      step="0.5"
                      value={targetPct}
                      onChange={e => handleTargetWeightChange(acc.id, parseFloat(e.target.value))}
                      style={{ flex: 1, accentColor: color, cursor: 'pointer' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={targetPct}
                        onChange={e => handleTargetWeightChange(acc.id, parseFloat(e.target.value))}
                        style={{
                          width: '64px',
                          padding: '4px 6px',
                          background: 'var(--bg-secondary)',
                          border: `1px solid ${color}`,
                          color: 'var(--text-primary)',
                          borderRadius: '6px',
                          fontSize: '13px',
                          fontWeight: 700,
                          textAlign: 'right'
                        }}
                      />
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>%</span>
                    </div>
                  </div>

                  {/* Drift Indicator */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Rebalance Drift:</span>
                    <span 
                      className="mono" 
                      style={{ 
                        fontWeight: 700, 
                        color: isUnder ? 'var(--profit-green)' : (isOver ? 'var(--accent-amber)' : 'var(--text-muted)') 
                      }}
                    >
                      {isUnder && `▲ +${drift.toFixed(1)}% (Inflow Target)`}
                      {isOver && `▼ ${drift.toFixed(1)}% (Trim Target)`}
                      {!isUnder && !isOver && 'Aligned with Holdings'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Account Add/Edit Modal */}
      <AccountModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveAccount}
        accountToEdit={editingAccount}
      />

      {/* Pair Mobile Device Modal */}
      {showPairModal && (
        <div className="modal-overlay" onClick={() => setShowPairModal(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '560px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(0, 245, 212, 0.15)', color: 'var(--accent-cyan)' }}>
                  <Smartphone size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Pair Mobile App</h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Zero-credential live synchronization with your desktop vault</div>
                </div>
              </div>
              <button className="btn-secondary" onClick={() => setShowPairModal(false)} style={{ padding: '6px' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Live Server Telemetry Banner */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                background: serverPingMs !== null ? 'rgba(0, 230, 118, 0.08)' : 'rgba(255, 171, 0, 0.08)',
                border: `1px solid ${serverPingMs !== null ? 'rgba(0, 230, 118, 0.3)' : 'rgba(255, 171, 0, 0.3)'}`,
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ 
                    width: '8px', 
                    height: '8px', 
                    borderRadius: '50%', 
                    background: serverPingMs !== null ? 'var(--profit-green)' : 'var(--accent-amber)',
                    boxShadow: serverPingMs !== null ? '0 0 8px var(--profit-green)' : 'none' 
                  }} />
                  <span style={{ fontWeight: 700, color: serverPingMs !== null ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                    {serverTesting ? 'Probing Vault Server...' : serverPingMs !== null ? `DESKTOP VAULT ONLINE (${serverPingMs}ms)` : 'SERVER PROBE TIMED OUT'}
                  </span>
                  {serverInfo?.authenticated_vaults !== undefined && (
                    <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                      · {serverInfo.authenticated_vaults} Active Vaults
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={serverTesting}
                  onClick={probeServer}
                  style={{ padding: '3px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCw size={11} className={serverTesting ? 'spin' : ''} /> {serverTesting ? 'Testing' : 'Re-test'}
                </button>
              </div>

              {/* Wi-Fi LAN Endpoint */}
              <div style={{ background: 'rgba(0, 245, 212, 0.06)', border: '1px solid rgba(0, 245, 212, 0.25)', borderRadius: '10px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Wifi size={13} /> Local Wi-Fi Endpoint (Physical Phones)
                  </div>
                  <a 
                    href={`http://${serverInfo?.lan_ip || '192.168.1.5'}:8001/`} 
                    target="_blank" 
                    rel="noreferrer"
                    style={{ fontSize: '11px', color: 'var(--accent-cyan)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                  >
                    Test in Browser <ExternalLink size={11} />
                  </a>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', padding: '8px 12px', borderRadius: '8px' }}>
                  <span className="mono" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    http://{serverInfo?.lan_ip || '192.168.1.5'}:8001
                  </span>
                  <button 
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    onClick={() => {
                      const url = `http://${serverInfo?.lan_ip || '192.168.1.5'}:8001`;
                      navigator.clipboard.writeText(url);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                  >
                    {copiedUrl ? <><Check size={13} color="var(--profit-green)" /> Copied</> : <><Copy size={13} /> Copy</>}
                  </button>
                </div>
              </div>

              {/* Android Emulator Endpoint */}
              <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Smartphone size={13} /> Android Emulator Loopback Endpoint
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', padding: '6px 10px', borderRadius: '8px' }}>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    http://10.0.2.2:8001
                  </span>
                  <button 
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    onClick={() => {
                      navigator.clipboard.writeText('http://10.0.2.2:8001');
                      setCopiedEmulatorUrl(true);
                      setTimeout(() => setCopiedEmulatorUrl(false), 2000);
                    }}
                  >
                    {copiedEmulatorUrl ? <><Check size={12} color="var(--profit-green)" /> Copied</> : <><Copy size={12} /> Copy</>}
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>How to Connect in 10 Seconds:</div>
                <ol style={{ fontSize: '12.5px', color: 'var(--text-secondary)', paddingLeft: '20px', margin: 0, display: 'flex', flexDirection: 'column', gap: '8px', lineHeight: 1.5 }}>
                  <li>Ensure your phone is connected to the same Wi-Fi network (or use emulator loopback).</li>
                  <li>Open the MultiTrader app on your mobile device.</li>
                  <li>Go to <strong>Settings → Mobile & Remote Connection</strong> (or tap <strong>Sync From Desktop Vault</strong> on the Accounts tab).</li>
                  <li>Paste <strong>http://{serverInfo?.lan_ip || '192.168.1.5'}:8001</strong> and tap <strong>Save</strong>.</li>
                  <li>All your linked accounts, active margins, and portfolios appear instantly!</li>
                </ol>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--profit-green)', marginBottom: '4px' }}>
                  <ShieldCheck size={14} /> Security Guarantee
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  No credentials, passwords, or TOTP secrets are stored inside the mobile app. All sensitive authentication materials remain strictly encrypted in your local desktop vault.
                </div>
              </div>

              <button className="btn-primary" onClick={() => setShowPairModal(false)} style={{ width: '100%', marginTop: '6px' }}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
