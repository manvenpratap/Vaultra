import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { useAccounts } from '../hooks/useAccounts';
import './VaultsManagement.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  guardrails: 'Configure execution limits, position sizing rules, and circuit breaker thresholds.',
  risk: 'Portfolio risk analytics with beta hedging, drawdown controls, and VaR monitoring.',
  vaults: 'Manage multi-broker vault connections, API credentials, and session health.',
  accounting: 'Statutory tax computation under Section 112A/111A with P&L ledger and audit trail.',
  system: 'System-wide configuration, theme preferences, and API endpoint management.',
};

export function VaultsIndex() {
  const vaultsSection = NAV_SECTIONS.find(s => s.path === '/vaults');
  const subItems = vaultsSection?.subItems || [];
  const { accounts } = useAccounts();
  const connectedCount = useMemo(() => accounts.filter(a => a.status === 'connected').length, [accounts]);
  return (
    <div className="vaults-index">
      <section className="vaults-hero-section v-hero-section">
        <div className="vaults-hero-ambient-glow" />
        <div className="vaults-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="vaults-hero-title v-hero-title" style={{ margin: 0 }}>Risk Governance &amp; Multi-Broker Vaults</h1>
          </div>
          <div className="vaults-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="vaults-telemetry-item v-hero-telemetry-item"><span className="vaults-telemetry-label">Connected Vaults</span><span className="vaults-telemetry-value">{connectedCount} / {accounts.length} Live</span></div>
            <div className="vaults-telemetry-item v-hero-telemetry-item"><span className="vaults-telemetry-label">SEBI Circuit Kill-Switch</span><span className="vaults-telemetry-value" style={{ color: 'var(--profit-green, #10b981)' }}>Armed &amp; Monitored</span></div>
            <div className="vaults-telemetry-item v-hero-telemetry-item"><span className="vaults-telemetry-label">Risk Budget Protocol</span><span className="vaults-telemetry-value">Beta Target 0.85</span></div>
            <div className="vaults-telemetry-item v-hero-telemetry-item"><span className="vaults-telemetry-label">Statutory Compliance</span><span className="vaults-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>Section 112A / 111A</span></div>
          </div>
        </div>
      </section>
      <div className="quant-lab-tools-grid">
        {subItems.map(item => { const Icon = item.icon; return (
          <Link key={item.id} to={item.path || `/vaults/${item.id}`} className="quant-lab-tool-card">
            <div className="tool-card-header"><Icon size={18} className="tool-card-icon" /><span className="tool-card-label">{item.label}</span>{item.badge && <span className="tool-card-badge mono">{item.badge}</span>}</div>
            <p className="tool-card-desc">{TOOL_DESCRIPTIONS[item.id] || ''}</p>
          </Link>); })}
      </div>
    </div>
  );
}
