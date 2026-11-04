import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AccountCard } from '../components/AccountCard';
import { AccountModal } from '../components/AccountModal';
import { FamilyRebalancingSection } from '../components/FamilyRebalancingSection';
import { useAccounts } from '../hooks/useAccounts';
import { useAppModal } from '../context/AppModalContext';
import { Account } from '../types';
import { apiFetch } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { 
  Plus, 
  RefreshCw, 
  ShieldCheck, 
  Smartphone, 
  Copy, 
  Check, 
  X, 
  ExternalLink, 
  Wifi,
  Lock,
  Key,
  Shield,
  Activity,
  ArrowRight,
  TrendingUp,
  Sliders,
  Cpu,
  BarChart2
} from 'lucide-react';
import './Accounts.css';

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

  const handleReconnectAll = async () => {
    setIsReconnectingAll(true);
    try {
      await reconnectAll();
      showSuccess({
        title: 'All Vault Accounts Reconnected',
        badge: 'BROKER_LINK // ACTIVE',
        message: 'Active sessions refreshed across all connected Zerodha and Upstox family vaults.'
      });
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
      const tgt = targetWeights[a.id] ?? cur;
      const diff = Math.abs(tgt - cur);
      if (diff > maxD) maxD = diff;
    });
    return maxD;
  }, [accounts, targetWeights]);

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
    } catch {
      showError({
        title: 'Failed to Save Allocations',
        badge: 'REBALANCE // ERROR',
        message: 'Could not persist target rebalancing allocations to server.'
      });
    } finally {
      setIsSavingTargets(false);
    }
  };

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

      {/* ── 1. Attention: Cinematic Hero ────────────────────────── */}
      <section className="accounts-hero-section">
        <div className="accounts-hero-ambient-glow" />
        <div className="accounts-hero-container">
          <div className="accounts-hero-category accounts-hero-badge">
            <Activity size={13} />
            <span>Vault Security Architecture // AES-256 GCM</span>
          </div>

          <h1 className="accounts-hero-title">
            Family Vaults &amp; Gateway Security <span className="accounts-hero-title-accent">Multi-Broker Access Hub</span>
          </h1>

          <p className="accounts-hero-subtitle">
            Enterprise credential isolation across Zerodha Kite and Upstox with local hardware token validation, bi-directional mobile synchronization, and mathematical portfolio rebalancing.
          </p>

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

      {/* ── 2. Interest: 36-Unit Mathematical Bento Grid ────────── */}
      <section className="accounts-bento-section">
        <div className="accounts-bento-container">
          <div className="accounts-bento-header">
            <div className="accounts-bento-badge">
              <Activity size={13} />
              <span>Multi-Broker Infrastructure Matrix</span>
            </div>
            <h2 className="accounts-bento-title">Vault Health & Capital Deployment Radar</h2>
            <p className="accounts-bento-sub">
              Hardware-secured session telemetry, cryptographic credentials validation, and real-time family allocation balance.
            </p>
          </div>

          <div className="accounts-bento-grid">
            {/* Card 1 (Cols 1-8, Rows 1-2 = 16 units): Security & Multi-Broker Radar */}
            <div className="accounts-bento-card accounts-bento-c1">
              <div className="accounts-bento-card-header">
                <div className="accounts-bento-card-title-wrap">
                  <div className="accounts-bento-icon-box">
                    <Shield size={18} />
                  </div>
                  <div>
                    <h3 className="accounts-bento-card-title">Institutional Security & Multi-Broker Gateway</h3>
                    <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>Local master keystore with automated TOTP session maintenance</div>
                  </div>
                </div>
                <span className="accounts-bento-pill">Hardware Isolated</span>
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

            {/* Card 2 (Cols 9-12, Rows 1-2 = 8 units): Vault Rebalancing & Drift Scorecard */}
            <div className="accounts-bento-card accounts-bento-c2">
              <div className="accounts-bento-card-header">
                <div className="accounts-bento-card-title-wrap">
                  <div className="accounts-bento-icon-box" style={{ color: 'var(--acc-amber)' }}>
                    <Sliders size={18} />
                  </div>
                  <div>
                    <h3 className="accounts-bento-card-title">Family Allocation Drift</h3>
                    <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>Target vs actual equity weights</div>
                  </div>
                </div>
                <span className="accounts-bento-pill" style={{ color: isTargetSumValid ? 'var(--acc-green)' : 'var(--acc-amber)' }}>
                  {totalTargetSum.toFixed(0)}% Budgeted
                </span>
              </div>

              <div className="accounts-rebalance-member-list">
                {accounts.map(acc => {
                  const cur = acc.holdingsAllocationPct || 0;
                  const tgt = targetWeights[acc.id] ?? cur;
                  const drift = tgt - cur;
                  const initial = acc.label ? acc.label.charAt(0).toUpperCase() : 'A';
                  return (
                    <div key={acc.id} className="accounts-rebalance-member-row">
                      <div className="accounts-rebalance-member-info">
                        <div className="accounts-rebalance-avatar" style={{ background: acc.broker.toUpperCase() === 'ZERODHA' ? '#0043a8' : '#6b21a8' }}>
                          {initial}
                        </div>
                        <div>
                          <div className="accounts-rebalance-member-name">{acc.label}</div>
                          <div style={{ fontSize: '12px', color: 'var(--acc-text-muted)' }}>{acc.broker.toUpperCase()}</div>
                        </div>
                      </div>
                      <div className="accounts-rebalance-member-weights">
                        <div style={{ textAlign: 'right' }}>
                          <span className="mono" style={{ fontWeight: 700 }}>{cur.toFixed(1)}%</span>
                          <span style={{ color: 'var(--acc-text-muted)', margin: '0 4px' }}>-&gt;</span>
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

              <div style={{ marginTop: 'auto', display: 'flex', gap: '8px' }}>
                <button 
                  className="btn-secondary" 
                  onClick={handleEqualize} 
                  style={{ flex: 1, fontSize: '11px', padding: '6px 8px' }}
                >
                  Equalize All
                </button>
                <button 
                  className="btn-secondary" 
                  onClick={handleResetToHoldings} 
                  style={{ flex: 1, fontSize: '11px', padding: '6px 8px' }}
                >
                  Match Live
                </button>
              </div>
            </div>

            {/* Card 3 (Cols 1-3, Row 3 = 3 units): Mobile Device & QR Biometric Pairing */}
            <div className="accounts-bento-card accounts-bento-c3" onClick={() => setShowPairModal(true)}>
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
            <div className="accounts-bento-card accounts-bento-c4" onClick={handleReconnectAll}>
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
            <div className="accounts-bento-card accounts-bento-c5" onClick={scrollToWorkspace}>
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
            <div className="accounts-bento-card accounts-bento-c6" onClick={handleOpenAddModal}>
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
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
                >
                  <RefreshCw size={16} /> Sync Desktop Vault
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
            <div className="grid grid-cols-3" style={{ marginBottom: '2.5rem' }}>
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
            <FamilyRebalancingSection
              accounts={accounts}
              totalHoldingsValue={totalHoldingsValue}
              targetWeights={targetWeights}
              totalTargetSum={totalTargetSum}
              isTargetSumValid={isTargetSumValid}
              isSavingTargets={isSavingTargets}
              onResetToHoldings={handleResetToHoldings}
              onEqualize={handleEqualize}
              onTargetWeightChange={handleTargetWeightChange}
              onSaveTargets={handleSaveRebalanceTargets}
            />
          )}
        </div>
      </section>

      {/* ── 4. Action: Executive Command Launchpad ──────────────── */}
      <section className="accounts-launchpad-section">
        <div className="accounts-launchpad-container">
          <div className="accounts-launchpad-header">
            <div className="accounts-launchpad-badge">
              <TrendingUp size={13} />
              <span>Multi-Module Navigation</span>
            </div>
            <h2 className="accounts-launchpad-title">MultiTrader Production Command Hub</h2>
            <p className="accounts-launchpad-sub">
              Execute live trades across family accounts, run algorithmic backtests, or hedge systemic portfolio tail risk.
            </p>
          </div>

          <div className="accounts-launchpad-grid">
            <a href="/trading" className="accounts-launchpad-card">
              <div>
                <div className="accounts-launchpad-card-header">
                  <div className="accounts-launchpad-icon-wrap">
                    <Activity size={18} />
                  </div>
                  <h3 className="accounts-launchpad-card-title">Trading Terminal Suite</h3>
                </div>
                <p className="accounts-launchpad-card-desc">
                  Low-latency live DOM, Hamilton algorithm order routing, and rapid options ladder execution.
                </p>
              </div>
              <div className="accounts-launchpad-card-link">
                <span>Launch Terminal</span>
                <ArrowRight size={14} />
              </div>
            </a>

            <a href="/backtest" className="accounts-launchpad-card">
              <div>
                <div className="accounts-launchpad-card-header">
                  <div className="accounts-launchpad-icon-wrap" style={{ color: 'var(--acc-green)' }}>
                    <BarChart2 size={18} />
                  </div>
                  <h3 className="accounts-launchpad-card-title">Quant Backtest Engine</h3>
                </div>
                <p className="accounts-launchpad-card-desc">
                  VectorBT high-performance historical strategy simulation and Monte Carlo risk validation.
                </p>
              </div>
              <div className="accounts-launchpad-card-link" style={{ color: 'var(--acc-green)' }}>
                <span>Run Strategy Backtest</span>
                <ArrowRight size={14} />
              </div>
            </a>

            <a href="/risk" className="accounts-launchpad-card">
              <div>
                <div className="accounts-launchpad-card-header">
                  <div className="accounts-launchpad-icon-wrap" style={{ color: 'var(--acc-amber)' }}>
                    <Shield size={18} />
                  </div>
                  <h3 className="accounts-launchpad-card-title">Risk Center & Hedging</h3>
                </div>
                <p className="accounts-launchpad-card-desc">
                  Family portfolio tail risk scores, mutual fund overlap radar, and derivatives hedge planner.
                </p>
              </div>
              <div className="accounts-launchpad-card-link" style={{ color: 'var(--acc-amber)' }}>
                <span>Open Risk Center</span>
                <ArrowRight size={14} />
              </div>
            </a>

            <a href="/portfolio" className="accounts-launchpad-card">
              <div>
                <div className="accounts-launchpad-card-header">
                  <div className="accounts-launchpad-icon-wrap" style={{ color: 'var(--acc-purple)' }}>
                    <Sliders size={18} />
                  </div>
                  <h3 className="accounts-launchpad-card-title">Portfolio Holdings & Allocator</h3>
                </div>
                <p className="accounts-launchpad-card-desc">
                  Consolidated multi-vault asset allocation, sector concentration metrics, and performance analytics.
                </p>
              </div>
              <div className="accounts-launchpad-card-link" style={{ color: 'var(--acc-purple)' }}>
                <span>Inspect Portfolios</span>
                <ArrowRight size={14} />
              </div>
            </a>
          </div>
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
          <div className="accounts-pair-modal-content" onClick={e => e.stopPropagation()}>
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--acc-cyan)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Wifi size={13} /> Local Wi-Fi Endpoint (Physical Phones)
                  </div>
                  <a 
                    href={`http://${serverInfo?.lan_ip || '192.168.1.5'}:8001/`} 
                    target="_blank" 
                    rel="noreferrer"
                    style={{ fontSize: '11px', color: 'var(--acc-cyan)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                  >
                    Test in Browser <ExternalLink size={11} />
                  </a>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'var(--acc-bg)', border: '1px solid var(--acc-border)', padding: '8px 12px', borderRadius: '8px' }}>
                  <span className="mono" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--acc-text-primary)' }}>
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
    </main>
  );
}
