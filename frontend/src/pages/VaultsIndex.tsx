import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { useAccounts } from '../hooks/useAccounts';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { ShieldCheck, ShieldAlert, Users, Landmark, Sliders } from 'lucide-react';
import './VaultsManagement.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  guardrails: 'Configure hard execution limits, maximum drawdown kill-switches, per-trade capital sizing ceilings, and session risk guards.',
  risk: 'Institutional-grade portfolio risk center measuring aggregate family beta, Value-at-Risk (VaR), stress tests, and derivative hedge ratios.',
  vaults: 'Manage multi-broker API credentials, validate Fernet-encrypted authentication secrets, and monitor real-time OAuth session heartbeat.',
  accounting: 'Statutory capital gains tax engine calculating realized STCG and LTCG under Section 112A & 111A with exportable compliance audit trails.',
  system: 'System-wide configuration center managing algorithmic scan frequencies, UI theme palettes, and backend microservice health.',
};

export function VaultsIndex() {
  const vaultsSection = NAV_SECTIONS.find(s => s.path === '/vaults');
  const subItems = vaultsSection?.subItems || [];
  const { accounts, loading: accountsLoading } = useAccounts();
  const connectedCount = useMemo(() => accounts.filter(a => a.status === 'connected').length, [accounts]);

  return (
    <div className="vaults-index">
      {/* Hero Section */}
      <section className="vaults-hero-section v-hero-section">
        <div className="vaults-hero-ambient-glow" />
        <div className="vaults-hero-container v-hero-container">
          <div className="v-hero-eyebrow">
            <span className="cockpit-live-beacon" />
            <span>CONNECTED ACCOUNTS, RISK &amp; TAX</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="vaults-hero-title v-hero-title" style={{ margin: 0 }}>
              Accounts, Risk &amp; Tax
            </h1>
            <SectionHelpButton guideKey="vaultsIndex" label="Hub Guide" />
          </div>

          <p className="v-hero-description">
            Manage broker logins, monitor portfolio risk and stress tests, export Schedule 112A &amp; AIS tax reports, and configure daily trading limits across all family accounts.
          </p>

          <div className="vaults-hero-actions v-hero-actions">
            <Link to="/vaults/vaults" className="vaults-btn-hero-primary">
              <Users size={14} /> Broker Accounts
            </Link>
            <Link to="/vaults/risk" className="vaults-btn-hero-secondary">
              <ShieldAlert size={14} /> Risk &amp; Stress Test
            </Link>
            <Link to="/vaults/accounting" className="vaults-btn-hero-secondary">
              <Landmark size={14} /> Tax &amp; Reports
            </Link>
            <Link to="/vaults/guardrails" className="vaults-btn-hero-secondary">
              <ShieldCheck size={14} /> Trading Limits
            </Link>
            <Link to="/vaults/system" className="vaults-btn-hero-secondary">
              <Sliders size={14} /> App Settings
            </Link>
          </div>

          <div className="vaults-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Connected Vaults</span>
              <span className="vaults-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                {accountsLoading && accounts.length === 0 ? 'Syncing…' : `${connectedCount} / ${accounts.length} Live`}
              </span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">SEBI Circuit Kill-Switch</span>
              <span className="vaults-telemetry-value" style={{ color: 'var(--profit-green, #10b981)' }}>Armed &amp; Monitored</span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Risk Budget Protocol</span>
              <span className="vaults-telemetry-value">Beta Target 0.85</span>
            </div>
            <div className="vaults-telemetry-item v-hero-telemetry-item">
              <span className="vaults-telemetry-label">Statutory Compliance</span>
              <span className="vaults-telemetry-value" style={{ color: 'var(--accent-amber)' }}>Section 112A / 111A</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tool Arsenal Grid */}
      <div className="quant-lab-tools-grid">
        {subItems.map(item => {
          const Icon = item.icon;
          return (
            <Link key={item.id} to={item.path || `/vaults/${item.id}`} className="quant-lab-tool-card">
              <div className="tool-card-header">
                <Icon size={18} className="tool-card-icon" />
                <span className="tool-card-label">{item.label}</span>
                {item.badge && <span className="tool-card-badge mono">{item.badge}</span>}
              </div>
              <p className="tool-card-desc">{item.description || TOOL_DESCRIPTIONS[item.id] || ''}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
