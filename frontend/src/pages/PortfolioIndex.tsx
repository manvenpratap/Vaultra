import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import './Portfolio.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  rebalance: 'Cross-vault family rebalancing with target weight allocation and drift monitoring.',
  holdings: 'Consolidated equity holdings across all vaults with real-time P&L tracking.',
  mf: 'Mutual fund portfolio with NAV tracking, SIP management, and overlap analysis.',
  sips: 'Active SIP dashboard with installment tracking and smart sweep optimization.',
  analyzer: 'Capital trajectory analytics with asset allocation donut and growth curves.',
  risk: 'Institutional-grade risk center with VaR, beta analysis, and drawdown controls.',
  arbitrage: 'Cross-vault spread scanner detecting mispriced opportunities across brokers.',
  auctions: 'Auction yield scanner for identifying T-bill and G-sec opportunities.',
  tax: 'Tax-loss harvesting engine with Section 112A/111A computation and audit trail.',
};

export function PortfolioIndex() {
  const portfolioSection = NAV_SECTIONS.find(s => s.path === '/portfolio');
  const subItems = portfolioSection?.subItems || [];
  return (
    <div className="portfolio-index">
      <section className="portfolio-hero-section v-hero-section">
        <div className="portfolio-hero-ambient-glow" />
        <div className="portfolio-hero-container v-hero-container">
          <h1 className="portfolio-hero-title v-hero-title" style={{ margin: 0 }}>Portfolio &amp; Rebalancing</h1>
          <div className="portfolio-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="portfolio-telemetry-item v-hero-telemetry-item"><span className="portfolio-telemetry-label">Vault Coverage</span><span className="portfolio-telemetry-value">Family-Wide Consolidated</span></div>
            <div className="portfolio-telemetry-item v-hero-telemetry-item"><span className="portfolio-telemetry-label">Rebalancing Protocol</span><span className="portfolio-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>Drift-Aware Allocation</span></div>
          </div>
        </div>
      </section>
      <div className="quant-lab-tools-grid">
        {subItems.map(item => { const Icon = item.icon; return (
          <Link key={item.id} to={item.path || `/portfolio/${item.id}`} className="quant-lab-tool-card">
            <div className="tool-card-header"><Icon size={18} className="tool-card-icon" /><span className="tool-card-label">{item.label}</span>{item.badge && <span className="tool-card-badge mono">{item.badge}</span>}</div>
            <p className="tool-card-desc">{TOOL_DESCRIPTIONS[item.id] || ''}</p>
          </Link>); })}
      </div>
    </div>
  );
}
