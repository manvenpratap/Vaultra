import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { Scale, Layers, PieChart, Calendar, BarChart3, Receipt } from 'lucide-react';
import './Portfolio.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  rebalance: 'Cross-vault family rebalancing with target asset weights, algorithmic drift calculation, and multi-broker rebalance order generation.',
  holdings: 'Consolidated equity holdings across all vaults with real-time mark-to-market P&L, day change attribution, and multi-broker breakdown.',
  mf: 'Mutual fund portfolio with scheme NAV tracking, folio management, CAMS/KFintech CAS statement import, and 1-click direct plan switching.',
  sips: 'Active Systematic Investment Plan (SIP) dashboard with installment calendar, mandate health tracking, and smart sweep optimization.',
  analyzer: 'Capital trajectory analytics featuring consolidated asset allocation donuts, multi-year compounding curves, and benchmark alpha spreads.',
  risk: 'Institutional risk intelligence measuring portfolio beta, Value-at-Risk (VaR), stress-test drawdowns, and tail-risk hedging requirements.',
  arbitrage: 'Cross-vault arbitrage scanner detecting price discrepancies between spot, futures, and mispriced derivative spreads across accounts.',
  auctions: 'Government securities, Treasury bills (T-bills), and sovereign gold bond (SGB) primary auction yield scanner and bidding tracker.',
  tax: 'Automated tax-loss harvesting engine computing realized short-term and long-term capital gains under Section 112A & 111A with audit trails.',
};

export function PortfolioIndex() {
  const portfolioSection = NAV_SECTIONS.find(s => s.path === '/portfolio');
  const subItems = portfolioSection?.subItems || [];

  return (
    <div className="portfolio-index">
      {/* ── Hero Section ── */}
      <section className="portfolio-hero-section v-hero-section">
        <div className="portfolio-hero-ambient-glow" />
        <div className="portfolio-hero-container v-hero-container">
          <div className="v-hero-eyebrow">
            <span className="cockpit-live-beacon" />
            <span>CONSOLIDATED PORTFOLIO &amp; MUTUAL FUNDS</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="portfolio-hero-title v-hero-title" style={{ margin: 0 }}>
              Family Portfolio &amp; Mutual Funds
            </h1>
            <SectionHelpButton guideKey="portfolioIndex" label="Hub Guide" />
          </div>

          <p className="v-hero-description">
            Track stocks, live F&amp;O positions, mutual funds, and SIPs across all connected family accounts. Spot overlapping funds, keep your asset mix balanced, and plan long-term wealth growth in one place.
          </p>

          <div className="portfolio-hero-actions v-hero-actions">
            <Link to="/portfolio/holdings" className="portfolio-btn-hero-primary">
              <Layers size={14} /> Equity Holdings
            </Link>
            <Link to="/portfolio/positions" className="portfolio-btn-hero-secondary">
              <Scale size={14} /> Open Positions
            </Link>
            <Link to="/mf/schemes" className="portfolio-btn-hero-secondary">
              <PieChart size={14} /> Mutual Funds &amp; SIPs
            </Link>
            <Link to="/mf/overlap" className="portfolio-btn-hero-secondary">
              <Calendar size={14} /> Fund X-Ray
            </Link>
            <Link to="/portfolio/rebalance" className="portfolio-btn-hero-secondary">
              <Scale size={14} /> Rebalance
            </Link>
            <Link to="/portfolio/analyzer" className="portfolio-btn-hero-secondary">
              <BarChart3 size={14} /> Wealth Projection
            </Link>
            <Link to="/vaults/accounting" className="portfolio-btn-hero-secondary">
              <Receipt size={14} /> Tax &amp; Reports
            </Link>
          </div>

          <div className="portfolio-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="portfolio-telemetry-item v-hero-telemetry-item">
              <span className="portfolio-telemetry-label">Multi-Broker Coverage</span>
              <span className="portfolio-telemetry-value">Family-Wide Consolidated</span>
            </div>
            <div className="portfolio-telemetry-item v-hero-telemetry-item">
              <span className="portfolio-telemetry-label">Rebalancing Protocol</span>
              <span className="portfolio-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>Drift-Aware Target Weights</span>
            </div>
            <div className="portfolio-telemetry-item v-hero-telemetry-item">
              <span className="portfolio-telemetry-label">Statutory Compliance</span>
              <span className="portfolio-telemetry-value">Section 112A / 111A Real-Time</span>
            </div>
            <div className="portfolio-telemetry-item v-hero-telemetry-item">
              <span className="portfolio-telemetry-label">Fund Overlap Sieve</span>
              <span className="portfolio-telemetry-value" style={{ color: 'var(--accent-amber)' }}>Dual Active SIP Detection</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Tool Arsenal Grid ── */}
      <div className="quant-lab-tools-grid">
        {subItems.map(item => {
          const Icon = item.icon;
          return (
            <Link key={item.id} to={item.path || `/portfolio/${item.id}`} className="quant-lab-tool-card">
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
