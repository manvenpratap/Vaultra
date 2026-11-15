import { Suspense, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, ShieldCheck, Sliders, ShieldAlert, KeyRound, Scale, AlertOctagon, Landmark } from 'lucide-react';
import { Accounts } from './Accounts';
import { Settings } from './Settings';
import { Reports } from './Reports';
import { RiskCenter } from './RiskCenter';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { LoadingState } from '../components/common/StateView';
import { useAccounts } from '../hooks/useAccounts';
import { VaultsTouchDrawer } from '../components/VaultsTouchDrawer';
import { AccountModal } from '../components/AccountModal';
import { MobileConnectModal } from '../components/MobileConnectModal';
import { Account } from '../types';
import './VaultsManagement.css';

export function VaultsManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'guardrails';
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Mobile Touch Drawer & Modal states
  const { accounts, saveAccount } = useAccounts();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'credentials' | 'allocations' | 'killswitch'>('credentials');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [pairModalOpen, setPairModalOpen] = useState(false);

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

  const handleOpenDrawer = (tab: 'credentials' | 'allocations' | 'killswitch') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const setTab = (tab: string) => {
    setSearchParams({ tab });
  };

  const connectedAccountsCount = useMemo(() => {
    return accounts.filter(a => a.status === 'connected').length;
  }, [accounts]);

  return (
    <div className="vaults-mgmt-page-shell">
      {/* ── Sleek Scope Ribbon ── */}
      <ScopeIndicatorBanner />

      {/* ──────────────────────────────────────────────────────────────────
          RISK GOVERNANCE & VAULTS HERO
          Presented dynamically on top with resolution-based sizing
          ────────────────────────────────────────────────────────────────── */}
      <section className="vaults-hero-section v-hero-section">
        <div className="vaults-hero-ambient-glow" />
        <div className="vaults-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="vaults-hero-title v-hero-title" style={{ margin: 0 }}>
              Risk Governance &amp; Multi-Broker Vaults
            </h1>
            <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Governance Guide" />
          </div>

          <div className="vaults-hero-actions v-hero-actions">
            <button
              type="button"
              className="vaults-btn-hero-primary"
              onClick={() => handleOpenDrawer('killswitch')}
            >
              <AlertOctagon size={15} /> Emergency Kill-Switch
            </button>
            <button
              type="button"
              className="vaults-btn-hero-secondary"
              onClick={() => handleOpenDrawer('allocations')}
            >
              <Scale size={15} /> Capital Allocations
            </button>
            <button
              type="button"
              className="vaults-btn-hero-secondary"
              onClick={() => handleOpenDrawer('credentials')}
            >
              <KeyRound size={15} /> Broker Credentials
            </button>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="vaults-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Connected Vaults</span>
              <span className="vaults-telemetry-value">
                {connectedAccountsCount} / {accounts.length} Live
              </span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">SEBI Circuit Kill-Switch</span>
              <span className="vaults-telemetry-value" style={{ color: 'var(--profit-green, #10b981)' }}>
                Armed &amp; Monitored
              </span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Risk Budget Protocol</span>
              <span className="vaults-telemetry-value">
                Beta Target 0.85
              </span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Statutory Compliance</span>
              <span className="vaults-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                Section 112A / 111A
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Subnav Segmented Switcher ──────────────────────────────── */}
      <div className="vaults-mgmt-tab-bar v-subnav-bar" role="tablist" aria-label="Vaults Management Sections">
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'guardrails'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'guardrails' ? 'active' : ''}`}
            onClick={() => setTab('guardrails')}
          >
            <ShieldCheck size={14} />
            <span>Execution Guardrails</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'risk'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'risk' ? 'active' : ''}`}
            onClick={() => setTab('risk')}
          >
            <ShieldAlert size={14} />
            <span>Risk &amp; Hedging</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'vaults'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'vaults' ? 'active' : ''}`}
            onClick={() => setTab('vaults')}
          >
            <Users size={14} />
            <span>Connected Vaults</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'accounting' || currentTab === 'tax'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'accounting' || currentTab === 'tax' ? 'active' : ''}`}
            onClick={() => setTab('accounting')}
          >
            <Landmark size={14} />
            <span>Statutory Tax &amp; Accounting</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'system'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'system' ? 'active' : ''}`}
            onClick={() => setTab('system')}
          >
            <Sliders size={14} />
            <span>System Configuration</span>
          </button>
        </div>

      {/* ── Active View Rendering ───────────────────────────────────── */}
      <div className="vaults-mgmt-content">
        <Suspense fallback={
          <div style={{ padding: '48px 16px' }}>
            <LoadingState title="Loading Governance Workspace…" compact />
          </div>
        }>
          {currentTab === 'guardrails' && <Settings mode="guardrails" embedded />}
          {currentTab === 'risk' && <RiskCenter embedded />}
          {currentTab === 'vaults' && <Accounts embedded />}
          {(currentTab === 'accounting' || currentTab === 'tax') && <Reports embedded defaultTab="harvesting" />}
          {currentTab === 'system' && <Settings mode="system" embedded />}
        </Suspense>
      </div>

      {/* Section Documentation & Methodology Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.vaults}
      />

      {/* ── Mobile Touch Sticky Action Dock — Visible on Touch Viewports ──── */}
      <div className="mobile-vaults-action-bar" role="toolbar" aria-label="Quick Governance Actions">
        <div className="mobile-vaults-bar-tabs">
          <button
            type="button"
            className={`mobile-vaults-bar-btn ${drawerOpen && drawerTab === 'credentials' ? 'active' : ''}`}
            onClick={() => handleOpenDrawer('credentials')}
            aria-label="Open Account Credentials Drawer"
          >
            <KeyRound size={15} />
            <span>Credentials</span>
            <span className="mobile-vaults-badge mono">{accounts.length}</span>
          </button>

          <button
            type="button"
            className={`mobile-vaults-bar-btn ${drawerOpen && drawerTab === 'allocations' ? 'active' : ''}`}
            onClick={() => handleOpenDrawer('allocations')}
            aria-label="Open Capital Allocations Drawer"
          >
            <Scale size={15} />
            <span>Allocations</span>
            <span className="mobile-vaults-badge mono">{maxDriftPct > 0 ? `±${maxDriftPct.toFixed(0)}%` : '0%'}</span>
          </button>
        </div>

        <button
          type="button"
          className={`mobile-vaults-killswitch-btn ${drawerOpen && drawerTab === 'killswitch' ? 'active' : ''}`}
          onClick={() => handleOpenDrawer('killswitch')}
          aria-label="Open SEBI Kill-Switch Controls"
        >
          <AlertOctagon size={16} />
          <span>Kill-Switch</span>
          <span className="mobile-vaults-status-dot" />
        </button>
      </div>

      {/* ── Vaults Touch Bottom Sheet Drawer ───────────────────────── */}
      <VaultsTouchDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialTab={drawerTab}
        onOpenAccountModal={(acc) => {
          setEditingAccount(acc || null);
          setAccountModalOpen(true);
        }}
        onOpenPairModal={() => setPairModalOpen(true)}
      />

      {/* Account Add/Edit Modal */}
      <AccountModal
        isOpen={accountModalOpen}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={async (accData) => {
          await saveAccount(accData);
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        accountToEdit={editingAccount}
      />

      {/* Mobile Connect QR Modal */}
      <MobileConnectModal
        isOpen={pairModalOpen}
        onClose={() => setPairModalOpen(false)}
      />
    </div>
  );
}
