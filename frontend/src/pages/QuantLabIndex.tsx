import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { Shield, Activity, Crosshair, Clock, BarChart2, Compass } from 'lucide-react';
import './QuantLab.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  algos: '12 index algo strategies across NIFTY & SENSEX with multi-broker execution.',
  blotter: 'Synthetic paper trading blotter for strategy validation without exchange margin.',
  smc: 'Smart Money Concept scanner detecting institutional order blocks & liquidity sweeps.',
  options: 'Real-time options flow matrix with OI buildup, PCR, and max pain analysis.',
  backtest: 'Multi-timeframe backtesting engine with walk-forward optimization.',
  signals: 'AI-powered quantitative signals radar with live alerts.',
  news: 'Aggregated market news feed with sentiment scoring.',
  arbitrage: 'Cross-vault spread scanner for index & equity arbitrage opportunities.',
  vcp: 'Minervini Volatility Contraction Pattern scanner for breakout setups.',
  stockbee: 'Momentum breakout scanner following the Stockbee methodology.',
  pairs: 'Statistical pairs trading scanner with cointegration analysis.',
  exhaustion: 'Exhaustion reversal signals for mean-reversion entries.',
  rrg: 'Relative Rotation Graph for sector rotation and momentum analysis.',
  charges: 'Broker charges comparison calculator for 2026 fee structures.',
  calendar: 'F&O expiry calendar with event tracking and earnings dates.',
  cockpit: 'Dual-pane comparison cockpit with SMC Radar & Option Clock side-by-side.',
};

export function QuantLabIndex() {
  const labSection = NAV_SECTIONS.find(s => s.path === '/lab');
  const subItems = labSection?.subItems || [];
  return (
    <div className="quant-lab-index">
      <section className="quant-lab-hero-section v-hero-section">
        <div className="quant-lab-hero-ambient-glow" />
        <div className="quant-lab-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="quant-lab-hero-title v-hero-title" style={{ margin: 0 }}>Quant Lab &amp; Strategy Studio</h1>
          </div>
          <div className="quant-lab-hero-actions v-hero-actions">
            <Link to="/lab/algos" className="quant-lab-btn-hero-primary"><Shield size={15} /> 12-Algo Portfolio</Link>
            <Link to="/lab/blotter" className="quant-lab-btn-hero-secondary"><Activity size={15} /> Paper Blotter</Link>
            <Link to="/lab/smc" className="quant-lab-btn-hero-secondary"><Crosshair size={15} /> SMC Order Blocks</Link>
            <Link to="/lab/options" className="quant-lab-btn-hero-secondary"><Clock size={15} /> Option Clock</Link>
            <Link to="/lab/backtest" className="quant-lab-btn-hero-secondary"><BarChart2 size={15} /> Backtest Engine</Link>
            <Link to="/lab/rrg" className="quant-lab-btn-hero-secondary"><Compass size={15} /> Sector RRG Radar</Link>
          </div>
          <div className="quant-lab-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="quant-lab-telemetry-item v-hero-telemetry-item"><span className="quant-lab-telemetry-label">Active Strategy Models</span><span className="quant-lab-telemetry-value">12 Index Algos (Nifty + Sensex)</span></div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item"><span className="quant-lab-telemetry-label">Capital Recycling Ratio</span><span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>~3.3x Daily Margin Reuse</span></div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item"><span className="quant-lab-telemetry-label">Execution Posture</span><span className="quant-lab-telemetry-value">Paper &amp; Live Multi-Broker</span></div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item"><span className="quant-lab-telemetry-label">Session Schedule</span><span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-amber)' }}>09:20 Entry · 15:15 Exit</span></div>
          </div>
        </div>
      </section>
      <div className="quant-lab-tools-grid">
        {subItems.map(item => { const Icon = item.icon; return (
          <Link key={item.id} to={item.path || `/lab/${item.id}`} className="quant-lab-tool-card">
            <div className="tool-card-header"><Icon size={18} className="tool-card-icon" /><span className="tool-card-label">{item.label}</span>{item.badge && <span className="tool-card-badge mono">{item.badge}</span>}</div>
            <p className="tool-card-desc">{TOOL_DESCRIPTIONS[item.id] || ''}</p>
          </Link>); })}
      </div>
    </div>
  );
}
