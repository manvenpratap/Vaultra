import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { Send, Target, Repeat, BarChart3, BookOpen } from 'lucide-react';
import './TradingTerminal.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  order_form: 'Multi-broker order router with Hamilton-style algorithmic pre-flight validation, margin sufficiency verification, and multi-vault slice execution.',
  trailing_stop: 'Dynamic trailing stop-loss with ATR volatility-adjusted trigger distances, protecting unrealized intraday and swing profits automatically.',
  gtt: 'Good-Till-Triggered order manager for persistent entry, exit, and stop-loss levels monitored server-side without keeping broker terminals open.',
  market_depth: 'Level 2 market depth matrix visualizing real-time top-5 bid/ask orders, cumulative book imbalances, and market liquidity.',
  audit_log: 'Unified execution blotter and statutory order book logging all submitted, modified, filled, and rejected orders across connected accounts.',
};

export function TradingIndex() {
  const tradingSection = NAV_SECTIONS.find(s => s.path === '/trading');
  const subItems = tradingSection?.subItems || [];

  return (
    <div className="trading-index">
      <ScopeIndicatorBanner />

      {/* Hero Section */}
      <section className="trading-hero-section v-hero-section">
        <div className="trading-hero-ambient-glow" />
        <div className="trading-hero-container v-hero-container">
          <div className="v-hero-eyebrow">
            <span className="cockpit-live-beacon" />
            <span>MULTI-BROKER ORDER EXECUTION</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="trading-hero-title v-hero-title" style={{ margin: 0 }}>
              Trade &amp; Orders
            </h1>
            <SectionHelpButton guideKey="tradingIndex" label="Hub Guide" />
          </div>

          <p className="v-hero-description">
            Place orders across your connected Zerodha, Upstox, Angel One, and Groww accounts with pre-trade safety checks, GTT triggers, trailing stop-losses, and live market depth.
          </p>

          <div className="trading-hero-actions v-hero-actions">
            <Link to="/trading/order_form" className="trading-btn-hero-primary">
              <Send size={14} /> Place Order
            </Link>
            <Link to="/trading/audit_log" className="trading-btn-hero-secondary">
              <BookOpen size={14} /> Order History
            </Link>
            <Link to="/trading/market_depth" className="trading-btn-hero-secondary">
              <BarChart3 size={14} /> Market Depth
            </Link>
            <Link to="/trading/gtt" className="trading-btn-hero-secondary">
              <Repeat size={14} /> GTT Orders
            </Link>
            <Link to="/trading/trailing_stop" className="trading-btn-hero-secondary">
              <Target size={14} /> Trailing Stop-Loss
            </Link>
          </div>

          <div className="trading-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Hamilton Safety Protocol</span>
              <span className="trading-telemetry-value" style={{ color: 'var(--profit-green, #10b981)' }}>Pre-Flight Checks Armed</span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Connected Gateway</span>
              <span className="trading-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>Zerodha · Upstox · Angel · Groww</span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Position Sizing Budget</span>
              <span className="trading-telemetry-value">Max 2.5% Drawdown Cap</span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Execution Latency</span>
              <span className="trading-telemetry-value" style={{ color: 'var(--accent-amber)' }}>&lt;45ms Direct WebSocket</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tool Arsenal Grid */}
      <div className="quant-lab-tools-grid">
        {subItems.map(item => {
          const Icon = item.icon;
          return (
            <Link key={item.id} to={item.path || `/trading/${item.id}`} className="quant-lab-tool-card">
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
