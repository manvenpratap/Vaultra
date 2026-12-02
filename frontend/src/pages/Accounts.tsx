import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState, LoadingState } from '../components/common/StateView';
import { AccountCard } from '../components/accounts/AccountCard';
import { AccountModal } from '../components/accounts/AccountModal';
import { AccountAvatar } from '../components/common/AccountAvatar';
import { useAccounts } from '../hooks/useAccounts';
import { useAppModal } from '../context/AppModalContext';
import { Account } from '../types';
import { apiFetch } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import {
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Copy,
  Check,
  X,
  Wifi,
  Lock,
  Key,
  Shield,
  ArrowRight,
  Cpu,
  BarChart2,
  Scale,
  QrCode
} from 'lucide-react';
import { MobileConnectModal } from '../components/accounts/MobileConnectModal';
import './Accounts.css';

export interface AccountsProps {
  embedded?: boolean;
}

export function Accounts({ embedded = false }: AccountsProps = {}) {
  const { accounts, margins, loading: accountsLoading, reconnect, saveAccount, deleteAccount, reconnectAll } = useAccounts();
  const { showSuccess, showError, showConfirm } = useAppModal();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isReconnectingAll, setIsReconnectingAll] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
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
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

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
        } catch {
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

  const handleReconnectSingle = async (id: string) => {
    try {
      const res = await reconnect(id);
      const acc = accounts.find(a => a.id === id);
      const label = acc?.label || id;
      if (res && (res.status === 'failed' || res.is_authenticated === false)) {
        showError({
          title: 'Session Authentication Failed',
          badge: 'AUTH // 401_EXPIRED',
          message: res.message || `Failed to authenticate '${label}'. Token is expired or invalid. Please click 'Edit' to update credentials.`
        });
      } else {
        showSuccess({
          title: 'Broker Session Restored',
          badge: 'BROKER_LINK // ACTIVE',
          message: `Active session for '${label}' restored successfully.`
        });
      }
    } catch (err: any) {
      showError({
        title: 'Reconnection Error',
        badge: 'NETWORK // ERROR',
        message: err.message || 'Failed to reconnect broker account.'
      });
    }
  };

  const handleReconnectAll = async () => {
    setIsReconnectingAll(true);
    try {
      const res = await reconnectAll();
      if (res && res.status === 'failed') {
        showError({
          title: 'Reconnection Failed',
          badge: 'BROKER_LINK // FAILED',
          message: res.message || 'Failed to reconnect broker accounts. Please verify active credentials.'
        });
      } else if (res && res.status === 'partial') {
        showError({
          title: 'Partial Reconnection',
          badge: 'BROKER_LINK // PARTIAL',
          message: res.message || 'Some accounts could not be authenticated. One or more tokens may have expired.'
        });
      } else {
        showSuccess({
          title: 'All Vault Accounts Reconnected',
          badge: 'BROKER_LINK // ACTIVE',
          message: 'Active sessions refreshed across all connected Zerodha and Upstox family vaults.'
        });
      }
    } catch {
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

  const totalAvailableMargin = useMemo(() => {
    return Object.values(margins).reduce((sum, m) => sum + (m?.availableCash || 0), 0);
  }, [margins]);

  const totalUsedMargin = useMemo(() => {
    return Object.values(margins).reduce((sum, m) => sum + (m?.usedMargin || 0), 0);
  }, [margins]);

  const connectedAccountsCount = useMemo(() => {
    return accounts.filter(a => a.status === 'connected').length;
  }, [accounts]);

  const maxDriftPct = useMemo(() => {
    let maxD = 0;
    accounts.forEach(a => {
      const cur = a.holdingsAllocationPct || 0;
      const tgt = (a.allocationWeight ? (a.allocationWeight <= 1 ? a.allocationWeight * 100 : a.allocationWeight) : (accounts.length ? 100 / accounts.length : cur));
      const diff = Math.abs(tgt - cur);
      if (diff > maxD) maxD = diff;
    });
    return maxD;
  }, [accounts]);

  const scrollToWorkspace = () => {
    const el = document.getElementById('accounts-workspace');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <main className="accounts-page-shell overflow-x-hidden w-full max-w-full">
      {/* Notification Toast */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: 'rgba(0, 230, 118, 0.95)',
          color: '#020617',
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

      {/* ── 1. Clean Workstation Hero (Standalone Only) ────────────────────────── */}
      {!embedded && (
        <section className="accounts-hero-section">
          <div className="accounts-hero-ambient-glow" />
          <div className="accounts-hero-container">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
              <h1 className="accounts-hero-title" style={{ margin: 0 }}>
                Connected Broker Vaults
              </h1>
              <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Vaults Guide" />
            </div>

            <div className="accounts-hero-actions">
              <button
                className="accounts-btn-hero-primary accounts-btn-primary"
                onClick={handleOpenAddModal}
              >
                <Plus size={16} /> Add Broker Vault
              </button>
              <button
                className="accounts-btn-hero-secondary accounts-btn-secondary"
                onClick={() => setShowPairModal(true)}
              >
                <Smartphone size={16} /> Pair Mobile Device
              </button>
              <button
                className="accounts-btn-hero-secondary accounts-btn-secondary"
                onClick={handleReconnectAll}
                disabled={isReconnectingAll}
              >
                <RefreshCw size={15} className={isReconnectingAll ? 'spin' : ''} />
                {isReconnectingAll ? 'Reconnecting...' : 'Refresh All Sessions'}
              </button>
            </div>

            {/* 4-Metric Ambient Telemetry Strip */}
            <div className="accounts-hero-telemetry-bar accounts-telemetry-strip">
              <div className="accounts-telemetry-item">
                <span className="accounts-telemetry-lbl">Total Family AUM</span>
                <span className="accounts-telemetry-val mono">{formatCurrency(totalHoldingsValue)}</span>
              </div>
              <div className="accounts-telemetry-item">
                <span className="accounts-telemetry-lbl">Active Sessions</span>
                <span className="accounts-telemetry-val mono" style={{ color: 'var(--acc-green)' }}>
                  {connectedAccountsCount} / {accounts.length} Live
                </span>
              </div>
              <div className="accounts-telemetry-item">
                <span className="accounts-telemetry-lbl">Available Cash Margin</span>
                <span className="accounts-telemetry-val mono">{formatCurrency(totalAvailableMargin)}</span>
              </div>
              <div className="accounts-telemetry-item">
                <span className="accounts-telemetry-lbl">Allocation Drift</span>
                <span className="accounts-telemetry-val mono" style={{ color: maxDriftPct > 5 ? 'var(--acc-amber)' : 'var(--acc-cyan)' }}>
                  {maxDriftPct > 0 ? `+/- ${maxDriftPct.toFixed(1)}% Max` : '0.0% Aligned'}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 2. Vault Health & Telemetry Bento Grid ────────── */}
      <section className="accounts-bento-section">
        <div className="accounts-bento-container">
          <div className="accounts-bento-header">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <h2 className="accounts-bento-title" style={{ margin: 0 }}>Vault Health &amp; Margins</h2>
              <SectionHelpButton guideKey="vaults" title="Connected Broker Vaults & Margins Guide" />
            </div>
          </div>

          <div className="accounts-bento-grid">
            {/* Card 1: Security & Multi-Broker Radar */}
            <div className="accounts-bento-card accounts-bento-c1">
              <div className="accounts-bento-card-header">
                <div className="accounts-bento-card-title-wrap">
                  <div className="accounts-bento-icon-box">
                    <Shield size={18} />
                  </div>
                  <div>
                    <h3 className="accounts-bento-card-title">Multi-Broker Gateway Health</h3>
                  </div>
                </div>
              </div>

              <div className="accounts-radar-hero-stats">
                <div className="accounts-radar-stat-tile">
                  <span className="accounts-radar-stat-lbl">Aggregate AUM</span>
                  <span className="accounts-radar-stat-val mono" style={{ color: 'var(--acc-green)' }}>
                    {formatCurrency(totalHoldingsValue)}
                  </span>
                </div>
                <div className="accounts-radar-stat-tile">
                  <span className="accounts-radar-stat-lbl">Deployed / Used Margin</span>
                  <span className="accounts-radar-stat-val mono" style={{ color: 'var(--acc-amber)' }}>
                    {formatCurrency(totalUsedMargin)}
                  </span>
                </div>
                <div className="accounts-radar-stat-tile">
                  <span className="accounts-radar-stat-lbl">Active Master Gateways</span>
                  <span className="accounts-radar-stat-val mono" style={{ color: 'var(--acc-cyan)' }}>
                    {connectedAccountsCount} Accounts Online
                  </span>
                </div>
              </div>

              <div className="accounts-radar-architecture-grid">
                <div className="accounts-radar-arch-item">
                  <div className="accounts-radar-arch-header">
                    <Lock size={14} color="var(--acc-green)" />
                    <span>AES-256 GCM Storage</span>
                  </div>
                  <div className="accounts-radar-arch-desc">
                    API keys, secrets, and authorization tokens encrypted client-side before committing to local SQLite database.
                  </div>
                </div>

                <div className="accounts-radar-arch-item">
                  <div className="accounts-radar-arch-header">
                    <Key size={14} color="var(--acc-cyan)" />
                    <span>Automated TOTP 2FA</span>
                  </div>
                  <div className="accounts-radar-arch-desc">
                    Time-based one-time password engine handles morning broker session handshakes without manual OTP input.
                  </div>
                </div>

                <div className="accounts-radar-arch-item">
                  <div className="accounts-radar-arch-header">
                    <Cpu size={14} color="var(--acc-purple)" />
                    <span>Zero Cloud Exposure</span>
                  </div>
                  <div className="accounts-radar-arch-desc">
                    Full execution pipeline operates strictly on local machine hardware. No third-party relays or proxies.
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2 (Cols 9-12, Rows 1-2 = 8 units): Vault Rebalancing & Drift Overview */}
            <div className="accounts-bento-card accounts-bento-c2">
              <div className="accounts-bento-card-header">
                <div className="accounts-bento-card-title-wrap">
                  <div className="accounts-bento-icon-box" style={{ color: 'var(--acc-cyan)' }}>
                    <Scale size={18} />
                  </div>
                  <div>
                    <h3 className="accounts-bento-card-title">Family Allocation &amp; Drift</h3>
                    <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>Managed centrally in Portfolio Hub</div>
                  </div>
                </div>
                <span className="accounts-bento-pill" style={{ color: 'var(--acc-cyan)' }}>
                  {accounts.length} Active Vaults
                </span>
              </div>

              <div className="accounts-rebalance-member-list">
                {accounts.map(acc => {
                  const cur = acc.holdingsAllocationPct || 0;
                  const tgt = (acc.allocationWeight ? (acc.allocationWeight <= 1 ? acc.allocationWeight * 100 : acc.allocationWeight) : (accounts.length ? 100 / accounts.length : cur));
                  const drift = tgt - cur;
                  return (
                    <div key={acc.id} className="accounts-rebalance-member-row">
                      <div className="accounts-rebalance-member-info">
                        <AccountAvatar
                          account={acc}
                          size={32}
                          rounded="md"
                          className="accounts-rebalance-avatar"
                        />
                        <div>
                          <div className="accounts-rebalance-member-name">{acc.label}</div>
                          <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>{acc.broker.toUpperCase()}</div>
                        </div>
                      </div>
                      <div className="accounts-rebalance-member-weights">
                        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <span className="mono" style={{ fontWeight: 700 }}>{cur.toFixed(1)}%</span>
                          <span style={{ color: 'var(--acc-text-muted)', margin: '0 3px' }}>&rarr;</span>
                          <span className="mono" style={{ fontWeight: 700, color: 'var(--acc-cyan)' }}>{tgt.toFixed(1)}%</span>
                        </div>
                        <div className={`accounts-rebalance-drift-tag ${drift > 0.05 ? 'pos' : drift < -0.05 ? 'neg' : 'zero'}`}>
                          {drift > 0 ? `+${drift.toFixed(1)}%` : `${drift.toFixed(1)}%`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
                <a
                  href="/portfolio/rebalance"
                  className="btn-primary"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px 12px',
                    fontSize: '12px',
                    textDecoration: 'none'
                  }}
                >
                  <Scale size={14} />
                  <span>Execute Family Rebalancing</span>
                  <ArrowRight size={14} />
                </a>
              </div>
            </div>

            {/* Card 3 (Cols 1-3, Row 3 = 3 units): Mobile Device & QR Biometric Pairing */}
            <div role="button" tabIndex={0} className="accounts-bento-card accounts-bento-c3" onClick={() => setShowPairModal(true)}>
              <div className="accounts-trigger-content">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <Smartphone size={16} color="var(--acc-cyan)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--acc-cyan)', textTransform: 'uppercase' }}>
                    Mobile Sync
                  </span>
                </div>
                <div className="accounts-trigger-title">Local LAN Pairing</div>
                <div className="accounts-trigger-sub">
                  Sync family accounts with mobile terminal over zero-cloud local Wi-Fi.
                </div>
              </div>
              <div className="accounts-trigger-action-row">
                <span>Configure Pairing</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 4 (Cols 4-6, Row 3 = 3 units): Automated Zerodha TOTP & Token Re-auth */}
            <div role="button" tabIndex={0} className="accounts-bento-card accounts-bento-c4" onClick={handleReconnectAll}>
              <div className="accounts-trigger-content">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <RefreshCw size={16} color="var(--acc-green)" className={isReconnectingAll ? 'spin' : ''} />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--acc-green)', textTransform: 'uppercase' }}>
                    Session Auth
                  </span>
                </div>
                <div className="accounts-trigger-title">Re-authenticate All</div>
                <div className="accounts-trigger-sub">
                  Refresh active WebSocket feeds and access tokens for all family members.
                </div>
              </div>
              <div className="accounts-trigger-action-row" style={{ color: 'var(--acc-green)' }}>
                <span>{isReconnectingAll ? 'Refreshing...' : 'Execute Handshake'}</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 5 (Cols 7-9, Row 3 = 3 units): Family Vault Capital Matrix Quick Trigger */}
            <div role="button" tabIndex={0} className="accounts-bento-card accounts-bento-c5" onClick={scrollToWorkspace}>
              <div className="accounts-trigger-content">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <BarChart2 size={16} color="var(--acc-amber)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--acc-amber)', textTransform: 'uppercase' }}>
                    Capital Allocation
                  </span>
                </div>
                <div className="accounts-trigger-title">Rebalance Matrix</div>
                <div className="accounts-trigger-sub">
                  Review calculated turnover, trim requirements, and cash deployment orders.
                </div>
              </div>
              <div className="accounts-trigger-action-row" style={{ color: 'var(--acc-amber)' }}>
                <span>Inspect Matrix</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 6 (Cols 10-12, Row 3 = 3 units): Add New Broker Gateway Quick Trigger */}
            <div role="button" tabIndex={0} className="accounts-bento-card accounts-bento-c6" onClick={handleOpenAddModal}>
              <div className="accounts-trigger-content">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <Plus size={16} color="var(--acc-purple)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--acc-purple)', textTransform: 'uppercase' }}>
                    New Gateway
                  </span>
                </div>
                <div className="accounts-trigger-title">Connect Broker</div>
                <div className="accounts-trigger-sub">
                  Link an additional Zerodha, Upstox, Groww, or AngelOne account.
                </div>
              </div>
              <div className="accounts-trigger-action-row" style={{ color: 'var(--acc-purple)' }}>
                <span>Add Account</span>
                <ArrowRight size={14} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. Desire: Interactive Vault Workspace ──────────────── */}
      <section id="accounts-workspace" className="accounts-workspace-section">
        <div className="accounts-workspace-container">
          <div className="accounts-workspace-header">
            <div>
              <h2 className="accounts-workspace-title">
                Connected Family Vaults
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '6px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  color: 'var(--acc-green)'
                }}>
                  {accounts.length} Active Accounts
                </span>
              </h2>
              <div style={{ fontSize: '12.5px', color: 'var(--acc-text-secondary)', marginTop: '4px' }}>
                Manage individual broker credentials, live session status, margin limits, and portfolio allocation.
              </div>
            </div>

            <div className="accounts-workspace-actions">
              <button
                className="btn-secondary"
                onClick={() => setShowPairModal(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '6px 12px' }}
                title="Connect your mobile phone to this desktop vault"
              >
                <Smartphone size={14} /> Pair Mobile
              </button>

              <button
                className="btn-secondary"
                onClick={handleReconnectAll}
                disabled={isReconnectingAll}
                style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '6px 12px' }}
              >
                <RefreshCw size={14} className={isReconnectingAll ? 'spin' : ''} />
                {isReconnectingAll ? 'Reconnecting...' : 'Reconnect All'}
              </button>

              <button
                className="btn-primary"
                onClick={handleOpenAddModal}
                style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '6px 12px' }}
              >
                <Plus size={14} /> Add Account
              </button>
            </div>
          </div>

          {/* Accounts Cards Grid */}
          {accountsLoading && accounts.length === 0 ? (
            <div className="glass-card" style={{ padding: '24px' }}>
              <LoadingState compact title="Loading Family Vaults" telemetrySteps={['Connecting to vault store…', 'Checking broker sessions…']} />
            </div>
          ) : accounts.length === 0 ? (
            <div className="glass-card" style={{ padding: '24px' }}>
              <EmptyState
                title="No Family Accounts Connected"
                description="If you already added your accounts on your desktop workstation, sync them directly to this device over your local network without re-entering credentials."
                primaryAction={{
                  label: "Sync Desktop Vault",
                  onClick: () => {
                    localStorage.setItem('multitrader_api_base', 'http://192.168.1.5:8001');
                    window.location.reload();
                  }
                }}
                secondaryAction={{
                  label: "Add Manually",
                  onClick: handleOpenAddModal
                }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-3" style={{ marginBottom: '2.5rem' }}>
              {accounts.map(acc => (
                <AccountCard
                  key={acc.id}
                  account={acc}
                  margin={margins[acc.id]}
                  onReconnect={handleReconnectSingle}
                  onEdit={handleOpenEditModal}
                  onDelete={handleDeleteAccount}
                />
              ))}
            </div>
          )}

        </div>
      </section>

      {/* Account Add/Edit Modal */}
      <AccountModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveAccount}
        accountToEdit={editingAccount}
      />

      {/* Pair Mobile Device Modal */}
      {showPairModal && typeof document !== 'undefined' && createPortal(
        <div className="accounts-pair-modal-backdrop" onClick={() => setShowPairModal(false)} role="dialog" aria-modal="true">
          <div role="presentation" className="accounts-pair-modal-content" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--acc-border)', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(0, 245, 212, 0.15)', color: 'var(--acc-cyan)' }}>
                  <Smartphone size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Pair Mobile App</h3>
                  <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>Zero-credential live synchronization with your desktop vault</div>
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
                    background: serverPingMs !== null ? 'var(--acc-green)' : 'var(--acc-amber)',
                    boxShadow: serverPingMs !== null ? '0 0 8px var(--acc-green)' : 'none'
                  }} />
                  <span style={{ fontWeight: 700, color: serverPingMs !== null ? 'var(--acc-green)' : 'var(--acc-amber)' }}>
                    {serverTesting ? 'Probing Vault Server...' : serverPingMs !== null ? `DESKTOP VAULT ONLINE (${serverPingMs}ms)` : 'SERVER PROBE TIMED OUT'}
                  </span>
                  {serverInfo?.authenticated_vaults !== undefined && (
                    <span style={{ color: 'var(--acc-text-muted)', fontSize: '11px' }}>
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--acc-cyan)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Wifi size={13} /> Local Wi-Fi Web App (iPhone Safari)
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setIsQrModalOpen(true)}
                    style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px', borderRadius: '6px' }}
                  >
                    <QrCode size={13} /> View QR Code
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--acc-bg)', border: '1px solid var(--acc-border)', padding: '8px 12px', borderRadius: '8px' }}>
                  <span className="mono" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--acc-text-primary)' }}>
                    http://{serverInfo?.lan_ip || (typeof window !== 'undefined' ? window.location.hostname : 'localhost')}:{typeof window !== 'undefined' && window.location.port ? window.location.port : '5173'}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    onClick={() => {
                      const host = serverInfo?.lan_ip || (typeof window !== 'undefined' ? window.location.hostname : 'localhost');
                      const port = typeof window !== 'undefined' && window.location.port ? window.location.port : '5173';
                      const url = `http://${host}:${port}`;
                      navigator.clipboard.writeText(url);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                  >
                    {copiedUrl ? <><Check size={13} color="var(--acc-green)" /> Copied</> : <><Copy size={13} /> Copy</>}
                  </button>
                </div>
              </div>

              {/* Android Emulator Endpoint */}
              <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--acc-text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Smartphone size={13} /> Android Emulator Loopback Endpoint
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--acc-bg)', border: '1px solid var(--acc-border)', padding: '6px 10px', borderRadius: '8px' }}>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--acc-text-secondary)' }}>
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
                    {copiedEmulatorUrl ? <><Check size={12} color="var(--acc-green)" /> Copied</> : <><Copy size={12} /> Copy</>}
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>How to Connect in 10 Seconds:</div>
                <ol style={{ fontSize: '12.5px', color: 'var(--acc-text-secondary)', paddingLeft: '20px', margin: 0, display: 'flex', flexDirection: 'column', gap: '8px', lineHeight: 1.5 }}>
                  <li>Ensure your phone is connected to the same Wi-Fi network (or use emulator loopback).</li>
                  <li>Open the MultiTrader app on your mobile device.</li>
                  <li>Go to <strong>Settings -&gt; Mobile & Remote Connection</strong> (or tap <strong>Sync From Desktop Vault</strong> on the Accounts tab).</li>
                  <li>Paste <strong>http://{serverInfo?.lan_ip || '192.168.1.5'}:8001</strong> and tap <strong>Save</strong>.</li>
                  <li>All your linked accounts, active margins, and portfolios appear instantly!</li>
                </ol>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--acc-green)', marginBottom: '4px' }}>
                  <ShieldCheck size={14} /> Security Guarantee
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--acc-text-muted)', lineHeight: 1.4 }}>
                  No credentials, passwords, or TOTP secrets are stored inside the mobile app. All sensitive authentication materials remain strictly encrypted in your local desktop vault.
                </div>
              </div>

              <button className="btn-primary" onClick={() => setShowPairModal(false)} style={{ width: '100%', marginTop: '6px' }}>
                Got it
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Ubiquitous Contextual Section Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.vaults}
      />

      {/* Mobile Connect QR Modal */}
      <MobileConnectModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />
    </main>
  );
}
