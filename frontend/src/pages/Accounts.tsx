import { useState, useEffect, useMemo } from 'react';
import { AccountCard } from '../components/AccountCard';
import { AccountModal } from '../components/AccountModal';
import { useAccounts } from '../hooks/useAccounts';
import { Account } from '../types';
import { formatCurrency } from '../utils/formatters';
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
  AlertTriangle 
} from 'lucide-react';

const PALETTE = ['#00d4ff', '#7c4dff', '#00e676', '#ffab00', '#ff5252', '#e91e63', '#00bcd4', '#9c27b0'];

export function Accounts() {
  const { accounts, margins, reconnect, saveAccount, deleteAccount, updateWeights, reconnectAll } = useAccounts();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isReconnectingAll, setIsReconnectingAll] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>({});
  const [isSavingTargets, setIsSavingTargets] = useState(false);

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

  const handleDeleteAccount = async (id: string) => {
    const acc = accounts.find(a => a.id === id);
    if (window.confirm(`Are you sure you want to remove ${acc?.label || id}?`)) {
      try {
        await deleteAccount(id);
        showToast(`Account ${acc?.label || id} deleted.`);
      } catch (err) {
        alert('Failed to delete account.');
      }
    }
  };

  const handleSaveAccount = async (accountData: any) => {
    await saveAccount(accountData);
    showToast(`Account '${accountData.label}' saved & credentials updated successfully!`);
  };

  const handleReconnectAll = async () => {
    setIsReconnectingAll(true);
    try {
      await reconnectAll();
      showToast('All family broker accounts reconnected!');
    } catch (err) {
      alert('Failed to reconnect accounts.');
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
      alert(`Target allocations sum to ${totalTargetSum.toFixed(1)}%. They must equal 100% to save.`);
      return;
    }
    setIsSavingTargets(true);
    try {
      const weightsMap: Record<string, number> = {};
      Object.entries(targetWeights).forEach(([accId, pct]) => {
        weightsMap[accId] = Number((pct / 100).toFixed(4));
      });
      await updateWeights(weightsMap);
      showToast('Consolidated rebalancing target allocations saved successfully!');
    } catch (err: any) {
      alert('Failed to save rebalancing weights.');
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0 }}>Family Accounts & Credential Vault</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Multi-broker holdings aggregation across Zerodha & Upstox accounts
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button 
            className="btn-secondary" 
            onClick={handleReconnectAll}
            disabled={isReconnectingAll}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={16} className={isReconnectingAll ? 'spin' : ''} />
            {isReconnectingAll ? 'Reconnecting...' : 'Reconnect All'}
          </button>
          
          <button 
            className="btn-primary" 
            onClick={handleOpenAddModal}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> Add Family Account
          </button>
        </div>
      </div>

      {/* Security Banner */}
      <div className="glass-card" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        padding: '14px 20px',
        marginBottom: '24px',
        background: 'rgba(16, 185, 129, 0.08)',
        border: '1px solid rgba(16, 185, 129, 0.25)',
        borderRadius: '12px'
      }}>
        <ShieldCheck size={22} style={{ color: 'var(--profit-green)', flexShrink: 0 }} />
        <div>
          <strong style={{ color: 'var(--text-primary)', fontSize: '13px', display: 'block', marginBottom: '2px' }}>
            🔒 Fernet AES-128 Local Vault Encryption Active
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            All broker credentials & TOTP secrets are encrypted locally with a master key stored in <code style={{ color: 'var(--profit-green)', fontFamily: 'JetBrains Mono, monospace' }}>~/.multitrader_key</code>. Credentials never leave your machine.
          </span>
        </div>
      </div>

      {/* Accounts Cards Grid */}
      {accounts.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-secondary)' }}>
          <p style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px', color: 'var(--text-primary)' }}>No Family Accounts Configured</p>
          <p style={{ fontSize: '13px', marginBottom: '20px', color: 'var(--text-muted)' }}>
            Add your Zerodha or Upstox account credentials to begin managing family portfolios.
          </p>
          <button className="btn-primary" onClick={handleOpenAddModal} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Plus size={16} /> Add Your First Account
          </button>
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
                      <div>
                        <span style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-primary)' }}>{acc.label}</span>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '6px' }}>
                          {acc.broker.toUpperCase()}
                        </span>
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
                          background: 'rgba(0,0,0,0.4)',
                          border: `1px solid ${color}`,
                          color: '#fff',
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
    </div>
  );
}
