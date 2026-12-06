import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { Shield, Activity, Clock, BarChart2 } from 'lucide-react';
import './QuantLab.css';

const TOOL_DESCRIPTIONS: Record<string, string> = {
  algos: 'Execute 12 automated algorithmic strategies across NIFTY and SENSEX with multi-broker sizing and real-time execution telemetry.',
  blotter: 'Live synthetic paper trading engine with intraday MTM tracking to validate strategies without exchange margin locks.',
  smc: 'Institutional Smart Money Concept scanner tracking order blocks, liquidity sweeps, fair value gaps (FVG), and market structure shifts.',
  options: 'Radial option clock and open interest matrix visualizing call/put buildup, max pain levels, PCR trends, and implied volatility skews.',
  backtest: 'Multi-timeframe backtesting engine with walk-forward parameter optimization, max drawdown analysis, and slippage simulation.',
  signals: 'Live AI quantitative signals radar detecting multi-timeframe trend breakouts, volatility contractions, and momentum surges.',
  news: 'Curated institutional market news and macro headlines with algorithmic sentiment scoring and market impact ratings.',
  arbitrage: 'Cross-vault arbitrage scanner identifying price discrepancies between spot, futures, and synthetic options across brokers.',
  vcp: 'Mark Minervini Volatility Contraction Pattern scanner scanning NSE stocks for progressive supply dry-ups before explosive breakouts.',
  stockbee: 'Stockbee momentum scanner identifying 4% gainers with volume bursts and episodic pivots for swing trading momentum.',
  pairs: 'Statistical arbitrage scanner analyzing cointegration and Z-scores across correlated stock pairs for mean-reversion trades.',
  exhaustion: 'Counter-trend reversal radar scanning extreme RSI divergences and volume exhaustion for high-probability pivot entries.',
  rrg: 'Relative Rotation Graph (RRG) visualizing sector rotation phases (Leading, Weakening, Lagging, Improving) against Nifty 50.',
  timezone: 'Cross-timezone macro lead-lag radar tracking US, European & Asian sessions, Crude, Gold & USD/INR correlations against NSE open.',
  brain: 'Closed-loop trade Post-Mortem diagnostics, Bot Survival Mode ROI monitor, and searchable Strategy Second Brain markdown repository.',
  bt_robustness: '6-Test Institutional Robustness Battery: Monte Carlo, OHLC Noise Stress, Parameter Neighbors, Execution Delay, Cross-Symbol Peers & Rolling Periods.',
  charges: 'SEBI, STT, exchange, and GST broker charges comparison calculator for 2026 fee structures across major discount brokers.',
  calendar: 'F&O weekly and monthly expiry calendar with RBI policy meetings, corporate earnings announcements, and macroeconomic releases.',
  cockpit: 'High-speed dual-pane comparison cockpit displaying the SMC Radar and Option Clock side-by-side on a synchronized timeline.',
};

export function QuantLabIndex() {
  const labSection = NAV_SECTIONS.find(s => s.path === '/lab');
  const subItems = labSection?.subItems || [];

  return (
    <div className="quant-lab-index">
      {/* ── Hero Section ── */}
      <section className="quant-lab-hero-section v-hero-section">
        <div className="quant-lab-hero-ambient-glow" />
        <div className="quant-lab-hero-container v-hero-container">
          <div className="v-hero-eyebrow">
            <span className="cockpit-live-beacon" />
            <span>MARKET SCANNERS, OPTIONS &amp; ALGOS</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="quant-lab-hero-title v-hero-title" style={{ margin: 0 }}>
              Research &amp; Algos
            </h1>
            <SectionHelpButton guideKey="quantLabIndex" label="Hub Guide" />
          </div>

          <p className="v-hero-description">
            Scan stocks for breakouts and momentum, inspect live options chains, backtest automated strategies, practice with paper trades, and compare brokerage fees.
          </p>

          <div className="quant-lab-hero-actions v-hero-actions">
            <Link to="/lab/opportunities" className="quant-lab-btn-hero-primary">
              <Activity size={14} /> Opportunity Finder
            </Link>
            <Link to="/lab/signals" className="quant-lab-btn-hero-secondary">
              <Activity size={14} /> Market Intelligence
            </Link>
            <Link to="/lab/multibagger" className="quant-lab-btn-hero-secondary">
              <BarChart2 size={14} /> Alpha Screeners
            </Link>
            <Link to="/lab/strategy-builder" className="quant-lab-btn-hero-secondary">
              <Clock size={14} /> Options &amp; Hedging
            </Link>
            <Link to="/lab/algos" className="quant-lab-btn-hero-secondary">
              <Shield size={14} /> 12 Algos Portfolio
            </Link>
            <Link to="/lab/backtest" className="quant-lab-btn-hero-secondary">
              <BarChart2 size={14} /> Backtest &amp; Tools
            </Link>
          </div>

          <div className="quant-lab-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="quant-lab-telemetry-item v-hero-telemetry-item">
              <span className="quant-lab-telemetry-label">Active Strategy Models</span>
              <span className="quant-lab-telemetry-value">12 Index Algos (Nifty + Sensex)</span>
            </div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item">
              <span className="quant-lab-telemetry-label">Capital Recycling Ratio</span>
              <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>~3.3x Daily Margin Reuse</span>
            </div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item">
              <span className="quant-lab-telemetry-label">Execution Posture</span>
              <span className="quant-lab-telemetry-value">Paper &amp; Live Multi-Broker</span>
            </div>
            <div className="quant-lab-telemetry-item v-hero-telemetry-item">
              <span className="quant-lab-telemetry-label">Session Schedule</span>
              <span className="quant-lab-telemetry-value" style={{ color: 'var(--accent-amber)' }}>09:20 Entry · 15:15 Exit</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Tool Arsenal Grid ── */}
      <div className="quant-lab-tools-grid">
        {subItems.map(item => {
          const Icon = item.icon;
          return (
            <Link key={item.id} to={item.path || `/lab/${item.id}`} className="quant-lab-tool-card">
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
