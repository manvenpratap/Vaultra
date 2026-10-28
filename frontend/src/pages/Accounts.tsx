import { useState } from 'react';
import { AccountCard } from '../components/AccountCard';
import { AccountModal } from '../components/AccountModal';
import { useAccounts } from '../hooks/useAccounts';
import { Account } from '../types';
import { Plus, RefreshCw, Sliders, ShieldCheck } from 'lucide-react';

export function Accounts() {
  const { accounts, margins, reconnect, saveAccount, deleteAccount, updateWeights, reconnectAll } = useAccounts();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isReconnectingAll, setIsReconnectingAll] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const handleWeightChange = (accId: string, newWeight: number) => {
    const updated = { ...accounts.reduce((map, a) => ({ ...map, [a.id]: a.allocationWeight }), {}), [accId]: newWeight };
    updateWeights(updated);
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
            Manage multiple Zerodha & Upstox accounts from a single interface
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

      {/* Global Capital Allocation Weighting Adjuster */}
      <div className="glass-card" style={{ marginTop: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sliders size={18} className="icon-blue" /> Interactive Capital Allocation Weights
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Adjust capital weights for multi-account basket trade executions
            </p>
          </div>
        </div>

        {/* Visual Allocation Bar */}
        <div style={{ height: '24px', display: 'flex', borderRadius: '12px', overflow: 'hidden', width: '100%', marginBottom: '24px', background: 'rgba(255, 255, 255, 0.05)' }}>
          {accounts.map((acc, i) => {
            const colors = ['#00d4ff', '#7c4dff', '#00e676', '#ffab00', '#ff5252', '#e91e63'];
            return (
              <div 
                key={acc.id}
                style={{
                  width: `${acc.allocationWeight * 100}%`,
                  backgroundColor: colors[i % colors.length],
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#000',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  opacity: acc.status === 'connected' ? 1 : 0.4,
                  transformOrigin: 'left',
                  transition: 'transform 0.3s ease'

                }}
                title={`${acc.label}: ${(acc.allocationWeight * 100).toFixed(0)}%`}
              >
                {acc.allocationWeight > 0.08 ? `${acc.label} (${(acc.allocationWeight * 100).toFixed(0)}%)` : ''}
              </div>
            );
          })}
        </div>

        {/* Per-Account Weight Sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
          {accounts.map((acc, i) => {
            const colors = ['#00d4ff', '#7c4dff', '#00e676', '#ffab00', '#ff5252', '#e91e63'];
            return (
              <div key={acc.id} style={{ background: 'rgba(0,0,0,0.2)', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}>
                    <div style={{ width: '10px', height: '10px', backgroundColor: colors[i % colors.length], borderRadius: '50%' }}></div>
                    {acc.label}
                  </span>
                  <span className="mono" style={{ color: 'var(--accent-blue)', fontWeight: 'bold' }}>
                    {(acc.allocationWeight * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.05"
                  value={acc.allocationWeight}
                  onChange={e => handleWeightChange(acc.id, parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: colors[i % colors.length], cursor: 'pointer' }}
                />
              </div>
            );
          })}
        </div>
      </div>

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
