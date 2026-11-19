import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import './TradingTerminal.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  order_form: 'Multi-broker order router with Hamilton-style risk pre-flight checks.',
  trailing_stop: 'Adaptive trailing stop-loss with volatility-adjusted trigger distances.',
  gtt: 'Good-Till-Triggered order manager for set-and-forget entry & exit levels.',
  market_depth: 'Level 2 market depth matrix with bid-ask spread visualization.',
  hedge: 'Beta-neutral hedging console for delta-neutral index puts & futures.',
  audit_log: 'Unified order book and execution blotter across all connected vaults.',
};

export function TradingIndex() {
  const tradingSection = NAV_SECTIONS.find(s => s.path === '/trading');
  const subItems = tradingSection?.subItems || [];
  return (
    <div className="trading-index">
      <ScopeIndicatorBanner />
      <section className="trading-hero-section v-hero-section">
        <div className="trading-hero-ambient-glow" />
        <div className="trading-hero-container v-hero-container">
          <h1 className="trading-hero-title v-hero-title" style={{ margin: 0 }}>Multi-Vault Execution Terminal</h1>
          <div className="trading-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="trading-telemetry-item v-hero-telemetry-item"><span className="trading-telemetry-label">Order Routing</span><span className="trading-telemetry-value">Hamilton Pre-Flight Active</span></div>
            <div className="trading-telemetry-item v-hero-telemetry-item"><span className="trading-telemetry-label">Execution Mode</span><span className="trading-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>Multi-Broker Live</span></div>
          </div>
        </div>
      </section>
      <div className="quant-lab-tools-grid">
        {subItems.map(item => { const Icon = item.icon; return (
          <Link key={item.id} to={item.path || `/trading/${item.id}`} className="quant-lab-tool-card">
            <div className="tool-card-header"><Icon size={18} className="tool-card-icon" /><span className="tool-card-label">{item.label}</span>{item.badge && <span className="tool-card-badge mono">{item.badge}</span>}</div>
            <p className="tool-card-desc">{TOOL_DESCRIPTIONS[item.id] || ''}</p>
          </Link>); })}
      </div>
    </div>
  );
}
