import { Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, ShieldCheck, FileText, Sliders, ShieldAlert } from 'lucide-react';
import { Accounts } from './Accounts';
import { Settings } from './Settings';
import { Reports } from './Reports';
import { RiskCenter } from './RiskCenter';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { LoadingState } from '../components/common/StateView';
import './VaultsManagement.css';

export function VaultsManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') || 'vaults';
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const setTab = (tab: string) => {
    setSearchParams({ tab });
  };

  return (
    <div className="vaults-mgmt-page-shell">
      {/* ── Top Hub Segmented Switcher ──────────────────────────────── */}
      <div className="vaults-mgmt-nav-header v-subnav-bar">
        <div className="vaults-mgmt-title-group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <h1 className="vaults-mgmt-title" style={{ margin: 0 }}>Vaults &amp; Governance</h1>
          <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Governance Guide" />
        </div>

        <div className="vaults-mgmt-tab-bar" role="tablist" aria-label="Vaults Management Sections">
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
            aria-selected={currentTab === 'tax'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'tax' ? 'active' : ''}`}
            onClick={() => setTab('tax')}
          >
            <FileText size={14} />
            <span>Tax &amp; Fiscal Ledger</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'system'}
            className={`vaults-mgmt-tab-btn ${currentTab === 'system' ? 'active' : ''}`}
            onClick={() => setTab('system')}
          >
            <Sliders size={14} />
            <span>System Settings</span>
          </button>
        </div>
      </div>

      {/* ── Active View Rendering ───────────────────────────────────── */}
      <div className="vaults-mgmt-content">
        <Suspense fallback={
          <div style={{ padding: '48px 16px' }}>
            <LoadingState title="Loading Governance Workspace…" compact />
          </div>
        }>
          {currentTab === 'vaults' && <Accounts />}
          {currentTab === 'guardrails' && <Settings mode="guardrails" />}
          {currentTab === 'risk' && <RiskCenter />}
          {currentTab === 'tax' && <Reports />}
          {currentTab === 'system' && <Settings mode="system" />}
        </Suspense>
      </div>

      {/* Section Documentation & Methodology Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.vaults}
      />
    </div>
  );
}
