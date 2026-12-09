import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import { Shield, Activity, Clock, BarChart2, ArrowRight } from 'lucide-react';
import {
  fetchAlgoDeploymentStatus,
  fetchEventCalendar,
  fetchStrategyBrainNotes,
  apiFetch,
} from '../utils/api';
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
  const [pipelineTelemetry, setPipelineTelemetry] = useState<{
    backfillSymbols: number;
    algoArmed: boolean;
    promoTier: string;
    driftStatus: string;
    brainCount: number;
    eventRisk: string;
  }>({
    backfillSymbols: 515,
    algoArmed: false,
    promoTier: 'PAPER',
    driftStatus: 'STANDBY',
    brainCount: 0,
    eventRisk: 'NORMAL',
  });

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch<any>('/backtest/backfill-status', {}, null, 0),
      fetchAlgoDeploymentStatus(),
      fetchStrategyBrainNotes('', 'all', 'ALL'),
      fetchEventCalendar(30),
    ]).then(([bf, dep, br, ev]) => {
      if (!active) return;
      const depVal: any = dep.status === 'fulfilled' ? dep.value : null;
      setPipelineTelemetry({
        backfillSymbols: bf.status === 'fulfilled' && bf.value?.daily_symbols ? Number(bf.value.daily_symbols) : 515,
        algoArmed: Boolean(depVal?.is_armed),
        promoTier: depVal?.promotion_ladder?.current_tier || 'PAPER',
        driftStatus: depVal?.alpha_drift?.status || 'STANDBY',
        brainCount: br.status === 'fulfilled' ? Number(br.value?.count || 0) : 0,
        eventRisk: ev.status === 'fulfilled' ? (ev.value?.risk_level || 'NORMAL') : 'NORMAL',
      });
    });
    return () => { active = false; };
  }, []);

  const pipelineNodes = [
    { step: '01', title: 'Inputs & Events', route: '/lab/calendar', status: pipelineTelemetry.eventRisk, tone: pipelineTelemetry.eventRisk === 'NORMAL' ? 'ok' : 'warn', detail: 'NSE Macro & Expiry Watcher' },
    { step: '02', title: 'Data Factory', route: '/lab/backtest', status: `${pipelineTelemetry.backfillSymbols} SYMS`, tone: 'ok', detail: '4-Gate Hygiene & Snapshots' },
    { step: '03', title: '7-Agent Brain', route: '/lab/signals', status: 'CONSENSUS', tone: 'info', detail: 'L2 OFI · Catalysts · Half-Kelly' },
    { step: '04', title: 'Gauntlet 8-Test', route: '/lab/backtest/robustness', status: 'CPCV/PBO', tone: 'info', detail: 'Funnel · Stress · Failure Triage' },
    { step: '05', title: 'Promotion & Risk', route: '/lab/algos', status: `${pipelineTelemetry.promoTier}${pipelineTelemetry.algoArmed ? ' · ARMED' : ''}`, tone: pipelineTelemetry.algoArmed ? 'ok' : 'neutral', detail: '4-Rung Ladder · Kill Card' },
    { step: '06', title: 'Drift & Journal', route: '/lab/brain', status: `${pipelineTelemetry.brainCount} NOTES`, tone: pipelineTelemetry.driftStatus === 'DRIFT_ALERT' ? 'warn' : 'ok', detail: 'KEPT / WORSE / DROPPED' },
  ];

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

      {/* ── One Connected Machine: Quant Factory Pipeline Map ── */}
      <section className="ql-pipeline-map" aria-label="Quant Factory Architecture Pipeline">
        <div className="ql-pipeline-head">
          <span className="mono ql-pipeline-kicker">ONE CONNECTED MACHINE · QUANT FACTORY PIPELINE</span>
          <span className="mono ql-pipeline-sub">Click any stage node to inspect or run</span>
        </div>
        <div className="ql-pipeline-track">
          {pipelineNodes.map((node, idx) => (
            <div key={node.step} className="ql-pipeline-node-wrap">
              <Link to={node.route} className="ql-pipeline-node">
                <div className="ql-node-top">
                  <span className="ql-node-step mono">{node.step}</span>
                  <span className={`ql-node-pill mono tone-${node.tone}`}>{node.status}</span>
                </div>
                <div className="ql-node-title">{node.title}</div>
                <div className="ql-node-detail">{node.detail}</div>
              </Link>
              {idx < pipelineNodes.length - 1 && (
                <ArrowRight size={15} className="ql-pipeline-arrow" aria-hidden="true" />
              )}
            </div>
          ))}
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
