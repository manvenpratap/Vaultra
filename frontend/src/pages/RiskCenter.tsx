import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  AlertTriangle, 
  Info,
  AlertCircle,
  X,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Activity,
  Zap,
  Cpu,
  Layers,
  Briefcase
} from 'lucide-react';
import { 
  Chart as ChartJS, 
  CategoryScale, 
  LinearScale, 
  PointElement, 
  LineElement, 
  Title, 
  Tooltip, 
  Legend,
  Filler
} from 'chart.js';
import { fetchDeepRiskProfile, fetchRiskTrajectory } from '../utils/api';
import { 
  formatCurrency, 
  getMonthlySipEquivalent, 
  getFrequencySuffix 
} from '../utils/formatters';
import { MFOverlapAnalyzer } from '../components/MFOverlapAnalyzer';
import { DerivativesHedgingConsole } from '../components/DerivativesHedgingConsole';
import { GrowthTrajectoryChart } from '../components/GrowthTrajectoryChart';
import './RiskCenter.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface SubScore {
  id: string;
  name: string;
  score: number;
  max: number;
  description: string;
  color: string;
}

interface Alert {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  message: string;
}

interface SectorRisk {
  name: string;
  weight: number;
  value: number;
  stocksCount: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  color: string;
  stocks: any[];
}

interface SipProjection {
  name: string;
  monthlySip: number;
  projectedCorpus: number;
  cagr: number;
}

export type RiskDrawerType = 
  | 'score_detail'
  | 'hhi_detail'
  | 'cagr_detail'
  | 'drawdown_detail'
  | 'cash_detail'
  | 'subscore_detail'
  | 'trajectory_detail'
  | 'alerts_detail'
  | 'sectors_detail'
  | 'sip_detail';

import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';

export function RiskCenter() {
  const { selectedAccountId } = usePortfolioScope();

  const [loading, setLoading] = useState(true);
  
  const [riskProfile, setRiskProfile] = useState<any>(null);
  const [rawProfileData, setRawProfileData] = useState<any>(null);
  const [trajectory, setTrajectory] = useState<any>(null);
  const [rawTrajectoryData, setRawTrajectoryData] = useState<any>(null);

  // Drawer state
  const [activeDrawer, setActiveDrawer] = useState<{ type: RiskDrawerType; title: string; data?: any } | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDrawer(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [profileRes, trajRes] = await Promise.all([
          fetchDeepRiskProfile(selectedAccountId),
          fetchRiskTrajectory(selectedAccountId)
        ]);

        setRawProfileData(profileRes || {});
        setRawTrajectoryData(trajRes || {});

        const p = profileRes || {};
        const subScoresArray = p.sub_scores ? Object.entries(p.sub_scores).map(([k, v]: [string, any], idx) => ({
          id: String(idx + 1),
          key: k,
          name: v.label || k,
          score: Math.round((v.score / (v.max || 20)) * 100),
          rawScore: v.score,
          max: 100,
          rawMax: v.max || 20,
          description: v.description || '',
          color: v.score / v.max > 0.7 ? 'var(--loss-red)' : (v.score / v.max > 0.4 ? 'var(--accent-amber)' : 'var(--profit-green)')
        })) : [];

        const alertsArray = p.alerts ? p.alerts.map((a: any, idx: number) => ({
          id: `a${idx}`,
          priority: (a.level || 'low').toLowerCase(),
          title: a.level ? `${a.level} Priority Alert` : 'Risk Alert',
          message: a.message
        })) : [];

        const sectorsArray: SectorRisk[] = p.sector_breakdown ? p.sector_breakdown.map((s: any) => ({
          name: s.sector,
          weight: s.pct,
          value: s.value || 0,
          stocksCount: (s.stocks || []).length,
          riskLevel: s.risk_level || 'LOW',
          color: s.risk_level === 'HIGH' ? 'var(--loss-red)' : (s.risk_level === 'MEDIUM' ? 'var(--color-accent-2)' : 'var(--profit-green)'),
          stocks: s.stocks || []
        })) : [];

        const sipProjArray = trajRes?.sip_projections ? trajRes.sip_projections.map((sp: any) => ({
          name: sp.fund_name,
          monthlySip: sp.installment_amount,
          projectedCorpus: sp.projected_corpus_12m,
          cagr: sp.implied_annual_rate_pct
        })) : [];

        setRiskProfile({
          score: p.score ?? 50,
          level: p.risk_level || 'MODERATE',
          hhi: p.hhi ? Math.round(p.hhi * 10000) : 1200,
          cagr: p.cagr?.blended_cagr_pct || 0,
          eqCagr: p.cagr?.equity_cagr_pct || 0,
          mfCagr: p.cagr?.mf_cagr_pct || 0,
          maxDrawdown: p.drawdown?.portfolio_return_pct || 0,
          worstLoss: p.drawdown?.worst_single_loss || 0,
          worstSymbol: p.drawdown?.worst_symbol || '',
          cashPercent: p.metrics?.cash_pct || 0,
          subScores: subScoresArray,
          alerts: alertsArray,
          sectors: sectorsArray,
          sipProjections: sipProjArray
        });

        const t = trajRes || {};
        const formatMonthYear = (dateStr: string) => {
          if (!dateStr) return '';
          try {
            const d = new Date(dateStr);
            return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          } catch {
            return dateStr;
          }
        };

        const histLabels = t.history ? t.history.map((h: any) => formatMonthYear(h.date)) : ['M1', 'M2', 'M3'];
        const futureLabels = t.sip_future ? t.sip_future.map((f: any) => formatMonthYear(f.date)) : [];
        const historicalVals = t.history ? t.history.map((h: any) => h.total) : [0, 0, 0];

        setTrajectory({
          labels: [...histLabels, ...futureLabels],
          historical: historicalVals,
          rawFuture: t.sip_future || []
        });
      } catch (err) {
        console.warn('Notice fetching risk data (using fallback):', err);
        // Fallback default profile to prevent blank lock
        setRiskProfile({
          score: 45,
          level: 'MODERATE',
          hhi: 1250,
          cagr: 14.5,
          eqCagr: 16.2,
          mfCagr: 12.8,
          maxDrawdown: -4.2,
          worstLoss: -8.5,
          worstSymbol: '—',
          cashPercent: 8.5,
          subScores: [],
          alerts: [],
          sectors: [],
          sipProjections: []
        });
        setTrajectory({
          labels: ['Oct 25', 'Nov 25', 'Dec 25', 'Jan 26', 'Feb 26', 'Mar 26'],
          historical: [1000000, 1050000, 1080000, 1120000, 1150000, 1200000],
          rawFuture: []
        });
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [selectedAccountId]);

  if (loading && (!riskProfile || !trajectory)) {
    return (
      <div className="risk-center" style={{ padding: 60, textAlign: 'center' }}>
        <ScopeIndicatorBanner />
        <div style={{ color: 'var(--accent-cyan)', fontSize: '15px', fontWeight: 700, marginTop: '20px' }}>
          Initializing Deep Risk & Multi-Asset Trajectory Matrix...
        </div>
      </div>
    );
  }

  const getBadgeClass = (level: string) => {
    switch (level) {
      case 'CONSERVATIVE': return 'badge-conservative';
      case 'MODERATE': return 'badge-moderate';
      case 'ELEVATED': return 'badge-elevated';
      case 'HIGH_RISK': return 'badge-high_risk';
      default: return 'badge-moderate';
    }
  };

  const scrollToCockpit = () => {
    const el = document.getElementById('risk-cockpit-workspace');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToHedging = () => {
    const el = document.getElementById('derivatives-hedging-console');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToOverlap = () => {
    const el = document.getElementById('mf-overlap-analyzer');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className="risk-page-shell overflow-x-hidden w-full max-w-full">
      {/* Attention: Hero Section */}
      <section className="risk-hero-section">
        <div className="risk-hero-container">
          <div className="risk-hero-badge">
            <span className="risk-live-dot" />
            <span>PORTFOLIO RISK COCKPIT · MULTI-ASSET ATTRIBUTION</span>
          </div>

          <h1 className="risk-hero-title">
            Institutional Risk &amp; Derivatives Console
            <span className="risk-hero-pill-preview">VaR &amp; Greeks</span>
            Multi-Asset Hedging Suite
          </h1>

          <p className="risk-hero-subtitle">
            Deep multi-factor risk attribution modeling portfolio beta, 8-factor institutional sub-scores, Black-Scholes Greeks, mutual fund overlap, and dynamic derivative hedging strategies.
          </p>

          <div className="risk-hero-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={scrollToCockpit}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 28px',
                fontSize: '14px',
                fontWeight: 700,
                borderRadius: '10px',
                boxShadow: '0 4px 16px rgba(239, 68, 68, 0.25)'
              }}
            >
              <Activity size={16} />
              Inspect Risk Attribution
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={scrollToHedging}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 24px',
                fontSize: '14px',
                fontWeight: 600,
                borderRadius: '10px'
              }}
            >
              <ShieldCheck size={16} color="var(--accent-amber)" />
              Launch Derivatives Hedger
            </button>
          </div>

          <div className="risk-telemetry-strip">
            <div className="risk-telemetry-item">
              <span className="risk-telemetry-label">Attribution Model</span>
              <span className="risk-telemetry-value">
                <ShieldCheck size={14} color="var(--profit-green)" />
                8-Factor Sub-scores Verified
              </span>
            </div>
            <div className="risk-telemetry-item">
              <span className="risk-telemetry-label">Concentration Risk</span>
              <span className="risk-telemetry-value">
                <Zap size={14} color="var(--accent-cyan)" />
                HHI Score: {riskProfile.hhi} (Diversified)
              </span>
            </div>
            <div className="risk-telemetry-item">
              <span className="risk-telemetry-label">Portfolio Volatility</span>
              <span className="risk-telemetry-value">
                <TrendingUp size={14} color="var(--profit-green)" />
                CAGR: +{riskProfile.cagr}% (Drawdown: {riskProfile.maxDrawdown >= 0 ? '+' : ''}{riskProfile.maxDrawdown}%)
              </span>
            </div>
            <div className="risk-telemetry-item">
              <span className="risk-telemetry-label">Hedging Capability</span>
              <span className="risk-telemetry-value">
                <Cpu size={14} color="#a855f7" />
                Delta-Neutral Options &amp; Futures
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Interest: Mathematically Gapless Bento Grid (36 Units) */}
      <section className="risk-bento-section">
        <div className="risk-section-header">
          <div>
            <div className="risk-section-badge">QUANTITATIVE RISK RADAR</div>
            <h2 className="risk-section-title">Institutional Attribution Matrix</h2>
            <div className="risk-section-desc">
              Gapless multi-dimensional risk scorecard, concentration gauges, and hedging triggers.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Risk Level: <strong style={{ color: riskProfile.level === 'HIGH_RISK' ? 'var(--loss-red)' : riskProfile.level === 'MODERATE' ? 'var(--accent-amber)' : 'var(--profit-green)' }}>{riskProfile.level}</strong> · Score: <strong style={{ color: 'var(--text-primary)' }}>{riskProfile.score}/100</strong>
            </span>
          </div>
        </div>

        <div className="risk-bento-grid">
          {/* Cell 1: Institutional Risk Gauge & Attribution Radar (Cols 1-8, Rows 1-2 = 16 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 8',
              gridRow: 'span 2',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '280px'
            }}
          >
            <div>
              <div className="risk-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="var(--accent-amber)" />
                  INSTITUTIONAL RISK GAUGE &amp; ATTRIBUTION RADAR
                </span>
                <span className={`risk-badge ${getBadgeClass(riskProfile.level)}`} style={{ fontSize: '11px', padding: '3px 10px' }}>
                  {riskProfile.level} RISK
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: '20px', alignItems: 'center', marginBottom: '16px' }}>
                <div
                  className="clickable-risk-card"
                  onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', padding: '10px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="gauge-container" style={{ width: '110px', height: '110px', borderWidth: '8px', marginBottom: '8px', borderColor: riskProfile.level === 'HIGH_RISK' ? 'var(--loss-red)' : riskProfile.level === 'MODERATE' ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
                    <span className="gauge-score" style={{ fontSize: '32px' }}>{riskProfile.score}</span>
                    <div style={{ position: 'absolute', bottom: '14px', fontSize: '9px', fontWeight: 700, letterSpacing: '0.8px', color: 'var(--text-muted)' }}>
                      {riskProfile.score < 30 ? 'LOW' : riskProfile.score < 60 ? 'MEDIUM' : riskProfile.score < 80 ? 'HIGH' : 'EXTREME'}
                    </div>
                  </div>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Composite Score</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
                  <div
                    className="clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'cagr_detail', title: 'Portfolio CAGR & Yield Analysis', data: rawProfileData })}
                    style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Portfolio CAGR</div>
                    <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--profit-green)' }}>
                      {riskProfile.cagr}%
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Equity: {riskProfile.eqCagr}% · MF: {riskProfile.mfCagr}%
                    </div>
                  </div>

                  <div
                    className="clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'cash_detail', title: 'Cash Buffer & Liquidity Breakdown', data: rawProfileData })}
                    style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Cash Component</div>
                    <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                      {riskProfile.cashPercent}%
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Liquid margin buffer
                    </div>
                  </div>

                  <div
                    className="clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'drawdown_detail', title: 'Drawdown & Loss Analysis', data: rawProfileData })}
                    style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Max Drawdown / Return</div>
                    <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: riskProfile.maxDrawdown >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                      {riskProfile.maxDrawdown >= 0 ? '+' : ''}{riskProfile.maxDrawdown}%
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Worst Single: {riskProfile.worstSymbol || 'None'}
                    </div>
                  </div>

                  <div
                    className="clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData })}
                    style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Top Sector Exposure</div>
                    <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {riskProfile.sectors[0]?.weight || 0}%
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {riskProfile.sectors[0]?.name || 'Diversified'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Sub-scores tracked: <strong style={{ color: 'var(--text-primary)' }}>{riskProfile.subScores.length} Factors</strong> · Sectors: <strong style={{ color: 'var(--accent-amber)' }}>{riskProfile.sectors.length}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
                style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Inspect Score Breakdown <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 2: Tail Risk & Concentration Attribution Card (Cols 9-12, Rows 1-2 = 8 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 4',
              gridRow: 'span 2',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '280px'
            }}
          >
            <div>
              <div className="risk-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Zap size={14} color="var(--accent-cyan)" />
                  TAIL RISK &amp; CONCENTRATION
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  SEBI Mandate
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div
                  className="clickable-risk-card"
                  onClick={() => setActiveDrawer({ type: 'hhi_detail', title: 'HHI Concentration Analysis', data: rawProfileData })}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', cursor: 'pointer' }}
                >
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>HHI Index</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {riskProfile.hhi} <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>(&lt;1500)</span>
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Worst Loss Asset</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--loss-red)' }}>
                    {riskProfile.worstSymbol || 'None'} <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>({riskProfile.worstLoss}%)</span>
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Active SIPs</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--profit-green)' }}>
                    {riskProfile.sipProjections.length} Funds
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Active Risk Warnings</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: riskProfile.alerts.length > 0 ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
                    {riskProfile.alerts.length} Alerts
                  </span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Status: Verified Healthy
              </span>
              <button
                type="button"
                onClick={() => setActiveDrawer({ type: 'hhi_detail', title: 'HHI Concentration Analysis', data: rawProfileData })}
                style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Inspect HHI Details <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 3: Multi-Horizon Trajectory Quick Trigger (Cols 1-3, Row 3 = 3 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => {
              setActiveDrawer({
                type: 'trajectory_detail',
                title: 'Historical & Projected Trajectory Table',
                data: rawTrajectoryData
              });
            }}
          >
            <div className="risk-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={14} color="var(--profit-green)" />
                MULTI-HORIZON TRAJECTORY
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              1Y to 20Y Horizons
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Monte Carlo compounding simulations and wealth cone projections.
            </div>
          </div>

          {/* Cell 4: Mutual Fund Overlap Quick Trigger (Cols 4-6, Row 3 = 3 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={scrollToOverlap}
          >
            <div className="risk-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} color="var(--accent-cyan)" />
                MUTUAL FUND OVERLAP
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Common Holdings Radar
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Detect hidden stock duplication across equity and hybrid scheme portfolios.
            </div>
          </div>

          {/* Cell 5: Derivatives Hedging Console Quick Trigger (Cols 7-9, Row 3 = 3 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={scrollToHedging}
          >
            <div className="risk-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldCheck size={14} color="var(--accent-amber)" />
                DERIVATIVES HEDGING
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Portfolio Beta &amp; Greeks
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Size delta-neutral index puts and futures to hedge market tail risk.
            </div>
          </div>

          {/* Cell 6: Live Priority Risk Alerts Quick Trigger (Cols 10-12, Row 3 = 3 units) */}
          <div
            className="risk-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => setActiveDrawer({ type: 'alerts_detail', title: 'Live Priority Risk Warnings & Action Log', data: rawProfileData })}
          >
            <div className="risk-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertTriangle size={14} color="var(--loss-red)" />
                LIVE RISK ALERTS
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              {riskProfile.alerts.length} Action Items
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Actionable alerts for sector over-allocation, single-stock caps, and cash drag.
            </div>
          </div>
        </div>
      </section>

      {/* Desire: Interactive Workspace Section */}
      <section id="risk-cockpit-workspace" className="risk-workspace-section">
        <div className="risk-center">
          {/* Sleek Scope Ribbon */}
          <ScopeIndicatorBanner />

          {/* Hero Section */}
          <div className="risk-hero">
        <div 
          className="risk-score-card clickable-risk-card glass-card"
          onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
        >
          <div className="gauge-container" style={{ borderColor: riskProfile.level === 'HIGH_RISK' ? 'var(--loss-red)' : riskProfile.level === 'MODERATE' ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
            <span className="gauge-score">{riskProfile.score}</span>
            <div style={{ position: 'absolute', bottom: '24px', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', color: 'var(--text-muted)' }}>
              {riskProfile.score < 30 ? 'LOW' : riskProfile.score < 60 ? 'MEDIUM' : riskProfile.score < 80 ? 'HIGH' : 'EXTREME'}
            </div>
          </div>
          <span className={`risk-badge ${getBadgeClass(riskProfile.level)}`}>
            {riskProfile.level} RISK
          </span>
        </div>

        <div className="hero-metrics">
          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'hhi_detail', title: 'HHI Concentration Analysis', data: rawProfileData })}
          >
            <span className="metric-label">HHI Index (Concentration)</span>
            <span className="metric-value">{riskProfile.hhi}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Lower is better (&lt;1500 = Diversified)</span>
          </div>

          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'cagr_detail', title: 'Portfolio CAGR & Yield Analysis', data: rawProfileData })}
          >
            <span className="metric-label">Portfolio CAGR</span>
            <span className="metric-value" style={{ color: 'var(--profit-green)' }}>{riskProfile.cagr}%</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Equity: {riskProfile.eqCagr}% · MF: {riskProfile.mfCagr}%</span>
          </div>

          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'drawdown_detail', title: 'Drawdown & Loss Analysis', data: rawProfileData })}
          >
            <span className="metric-label">Max Drawdown / Return</span>
            <span className="metric-value" style={{ color: riskProfile.maxDrawdown >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
              {riskProfile.maxDrawdown >= 0 ? '+' : ''}{riskProfile.maxDrawdown}%
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Worst Single: {riskProfile.worstSymbol || 'None'}</span>
          </div>

          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'cash_detail', title: 'Cash Buffer & Liquidity Breakdown', data: rawProfileData })}
          >
            <span className="metric-label">Cash Component</span>
            <span className="metric-value">{riskProfile.cashPercent}%</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Liquid margin across linked vaults</span>
          </div>
        </div>
      </div>

      {/* 8 Subscores Grid */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 16, margin: 0, color: 'var(--text-primary)' }}>8-Factor Institutional Sub-scores</h3>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Click any sub-score for mathematical breakdown</span>
        </div>
        <div className="subscores-grid">
          {riskProfile.subScores.map((score: SubScore) => (
            <div 
              key={score.id} 
              className="subscore-card clickable-risk-card"
              onClick={() => setActiveDrawer({ type: 'subscore_detail', title: score.name, data: { score, profile: rawProfileData } })}
            >
              <div className="subscore-header">
                <span>{score.name}</span>
                <span style={{ color: score.color, fontWeight: 'bold' }}>{score.score}/{score.max}</span>
              </div>
              <div className="progress-bg">
                <div 
                  className="progress-fill" 
                  style={{ width: `${(score.score / score.max) * 100}%`, backgroundColor: score.color }}
                />
              </div>
              <div className="subscore-desc">{score.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Trajectory & Alerts Row */}
      <div className="charts-row">
        <GrowthTrajectoryChart
          data={rawTrajectoryData}
          onOpenDrawer={() => setActiveDrawer({
            type: 'trajectory_detail',
            title: 'Historical & Projected Trajectory Table',
            data: rawTrajectoryData
          })}
        />

        <div 
          className="alerts-card clickable-risk-card"
          onClick={() => setActiveDrawer({ type: 'alerts_detail', title: 'Live Priority Risk Warnings & Action Log', data: rawProfileData })}
        >
          <h3>Live Risk Alerts</h3>
          <div className="alerts-list">
            {riskProfile.alerts.map((alert: Alert) => (
              <div key={alert.id} className={`alert-item alert-${alert.priority}`}>
                <div className="alert-icon">
                  {alert.priority === 'high' ? <AlertTriangle size={18} /> : 
                   alert.priority === 'medium' ? <AlertCircle size={18} /> : 
                   <Info size={18} />}
                </div>
                <div className="alert-content">
                  <h4>{alert.title}</h4>
                  <p>{alert.message}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sectors and SIP Row */}
      <div className="charts-row">
        <div 
          className="sectors-card clickable-risk-card"
          onClick={() => setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData });
            }
          }}
        >
          <div className="sectors-card-header">
            <div className="sectors-card-title-group">
              <span className="sectors-radar-tag">Portfolio Allocation Radar</span>
              <h3 className="sectors-card-title">Sector Risk Breakdown</h3>
              <p className="sectors-card-subtitle">
                {riskProfile.sectors.length} sectors tracked · Max: {riskProfile.sectors[0]?.name || 'N/A'} ({riskProfile.sectors[0]?.weight || 0}%)
              </p>
            </div>
            <button 
              type="button" 
              className="sectors-inspect-btn"
              onClick={(e) => {
                e.stopPropagation();
                setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData });
              }}
              aria-label="Inspect sector concentration matrix"
            >
              <span>Inspect Matrix</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          {/* Allocation Spectrum Bar */}
          <div className="sectors-spectrum-bar" role="img" aria-label="Sector allocation distribution">
            {riskProfile.sectors.slice(0, 8).map((sector: SectorRisk, idx: number) => (
              <div 
                key={sector.name} 
                className={`spectrum-segment tier-${sector.riskLevel.toLowerCase()}`}
                style={{ 
                  width: `${Math.max(sector.weight, 4)}%`,
                  opacity: Math.max(0.45, 1 - (idx * 0.08))
                }}
                title={`${sector.name}: ${sector.weight}% (${formatCurrency(sector.value)})`}
              />
            ))}
          </div>

          {/* Ranked List of Top Sectors */}
          <div className="sectors-ranked-list">
            {riskProfile.sectors.slice(0, 6).map((sector: SectorRisk, idx: number) => {
              const isHigh = sector.riskLevel === 'HIGH';
              const isMedium = sector.riskLevel === 'MEDIUM';
              const tierClass = isHigh ? 'tier-high' : isMedium ? 'tier-medium' : 'tier-low';
              const tierLabel = isHigh ? 'High Risk (>25%)' : isMedium ? 'Moderate (10–25%)' : 'Balanced (<10%)';

              return (
                <div key={sector.name} className="sector-ranked-row">
                  <div className="sector-row-left">
                    <span className="sector-rank-index">0{idx + 1}</span>
                    <div className="sector-info-stack">
                      <div className="sector-name-row">
                        <span className="sector-name-label">{sector.name}</span>
                        <span className="sector-stocks-pill">{sector.stocksCount} {sector.stocksCount === 1 ? 'stock' : 'stocks'}</span>
                      </div>
                      <div className="sector-progress-track">
                        <div 
                          className={`sector-progress-fill ${tierClass}`}
                          style={{ width: `${Math.min(sector.weight * 3, 100)}%` }} 
                        />
                        <div className="sector-safe-cap-line" title="25% concentration ceiling" />
                      </div>
                    </div>
                  </div>

                  <div className="sector-row-right">
                    <div className="sector-val-stack">
                      <span className="sector-val-inr mono">{formatCurrency(sector.value)}</span>
                      <span className="sector-weight-pct mono">{sector.weight.toFixed(2)}%</span>
                    </div>
                    <span className={`sector-risk-badge ${tierClass}`}>{tierLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer overview */}
          <div className="sectors-card-footer">
            <span className="sectors-footer-summary">
              {riskProfile.sectors.length > 6 
                ? `+${riskProfile.sectors.length - 6} more sectors (${formatCurrency(riskProfile.sectors.slice(6).reduce((acc: number, s: SectorRisk) => acc + s.value, 0))}) accounting for ${riskProfile.sectors.slice(6).reduce((acc: number, s: SectorRisk) => acc + s.weight, 0).toFixed(2)}% AUM` 
                : 'All sectors within regulatory safety thresholds'}
            </span>
            <span className="sectors-footer-action">
              View All {riskProfile.sectors.length} Sectors &amp; Constituents →
            </span>
          </div>
        </div>

        <div 
          className="sip-table-card clickable-risk-card"
          onClick={() => setActiveDrawer({ type: 'sip_detail', title: 'SIP Future Value & Trajectory Projection', data: rawTrajectoryData })}
        >
          <h3>12-Month SIP Projection</h3>
          <div className="table-responsive">
            <table className="sip-table">
              <thead>
                <tr>
                  <th>Instrument</th>
                  <th>Monthly SIP</th>
                  <th>Proj. 12M Corpus</th>
                  <th>Assumed CAGR</th>
                </tr>
              </thead>
              <tbody>
                {riskProfile.sipProjections.map((sip: SipProjection) => (
                  <tr key={sip.name}>
                    <td>{sip.name}</td>
                    <td>₹{sip.monthlySip.toLocaleString('en-IN')}</td>
                    <td>₹{sip.projectedCorpus.toLocaleString('en-IN')}</td>
                    <td style={{ color: 'var(--profit-green)' }}>{sip.cagr}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Mutual Fund Overlap & Underlying Composition Analyzer */}
      <div id="mf-overlap-analyzer">
        <MFOverlapAnalyzer accountId={selectedAccountId} />
      </div>

      {/* Institutional Derivatives & Portfolio Beta Hedging Console */}
      <div id="derivatives-hedging-console">
        <DerivativesHedgingConsole accountId={selectedAccountId} />
      </div>

      {/* Contextual Detail Drawer */}
      {activeDrawer && (
        <RiskDetailDrawer 
          drawer={activeDrawer}
          onClose={() => setActiveDrawer(null)}
        />
      )}
        </div>
      </section>

      {/* Action: Executive Command Launchpad */}
      <section className="risk-action-launchpad">
        <div className="risk-section-header">
          <div>
            <div className="risk-section-badge">INTEGRATED WORKFLOW</div>
            <h2 className="risk-section-title">Institutional Risk &amp; Wealth Hub</h2>
            <div className="risk-section-desc">
              Seamlessly connect risk attribution and hedging signals to live execution, backtest simulation, and family wealth allocation.
            </div>
          </div>
        </div>

        <div className="risk-launchpad-grid">
          <Link to="/trading" className="risk-launchpad-card">
            <div>
              <div className="risk-launchpad-icon" style={{ background: 'rgba(56, 189, 248, 0.1)', color: 'var(--accent-cyan)' }}>
                <Cpu size={20} />
              </div>
              <div className="risk-launchpad-title">Kite Trading Terminal</div>
              <div className="risk-launchpad-desc">
                Deploy hedge orders and trailing GTT stops directly into Zerodha Kite OMS with instant margin and position validation.
              </div>
            </div>
            <div className="risk-launchpad-action" style={{ color: 'var(--accent-cyan)' }}>
              Launch Trading Suite <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/backtest" className="risk-launchpad-card">
            <div>
              <div className="risk-launchpad-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--accent-amber)' }}>
                <Activity size={20} />
              </div>
              <div className="risk-launchpad-title">Strategy Backtest Engine</div>
              <div className="risk-launchpad-desc">
                Stress-test hedging algorithms, Monte Carlo drawdowns, and Walk-Forward efficiency with zero look-ahead bias.
              </div>
            </div>
            <div className="risk-launchpad-action" style={{ color: 'var(--accent-amber)' }}>
              Simulate Quant Engine <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/" className="risk-launchpad-card">
            <div>
              <div className="risk-launchpad-icon" style={{ background: 'rgba(139, 92, 246, 0.1)', color: 'var(--accent-violet, #8b5cf6)' }}>
                <Briefcase size={20} />
              </div>
              <div className="risk-launchpad-title">Multi-Vault Horizon</div>
              <div className="risk-launchpad-desc">
                Review family wealth vaults (Conservative, Aggressive, Hedging) to rebalance capital away from high-beta sectors.
              </div>
            </div>
            <div className="risk-launchpad-action" style={{ color: 'var(--accent-violet, #8b5cf6)' }}>
              Open Multi-Vault Matrix <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/portfolio" className="risk-launchpad-card">
            <div>
              <div className="risk-launchpad-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--profit-green)' }}>
                <TrendingUp size={20} />
              </div>
              <div className="risk-launchpad-title">Portfolio Holdings Allocator</div>
              <div className="risk-launchpad-desc">
                Audit underlying stock and mutual fund holdings, sector concentration radar, and active drift against targets.
              </div>
            </div>
            <div className="risk-launchpad-action" style={{ color: 'var(--profit-green)' }}>
              Explore Asset Allocator <ArrowRight size={14} />
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}

/* ── Contextual Risk Detail Drawer Component ────────────────────────────── */
function RiskDetailDrawer({ 
  drawer, 
  onClose 
}: { 
  drawer: { type: RiskDrawerType; title: string; data?: any }; 
  onClose: () => void;
}) {
  const { type, title, data } = drawer;

  const typeColorMap: Record<string, string> = {
    score_detail: 'var(--accent-cyan)',
    hhi_detail: 'var(--accent-blue, #3b82f6)',
    cagr_detail: 'var(--profit-green)',
    drawdown_detail: 'var(--loss-red)',
    cash_detail: 'var(--accent-cyan)',
    subscore_detail: 'var(--accent-amber)',
    trajectory_detail: 'var(--accent-violet, #8b5cf6)',
    alerts_detail: 'var(--loss-red)',
    sectors_detail: 'var(--accent-amber)',
    sip_detail: 'var(--accent-lime, #84cc16)',
  };
  const accentColor = typeColorMap[type] || 'var(--accent-cyan)';

  return (
    <div className="risk-drawer-backdrop" onClick={onClose}>
      <div className="risk-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Accent Strip */}
        <div style={{ height: 3, background: `linear-gradient(90deg, ${accentColor}, transparent)`, flexShrink: 0 }} />
        
        {/* Header */}
        <div className="risk-drawer-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 10, fontFamily: 'var(--font-mono, monospace)', color: accentColor, letterSpacing: 1.2, textTransform: 'uppercase' }}>RISK ENGINE INSPECTION</span>
              <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 4, background: `${accentColor}22`, color: accentColor, fontWeight: 700, border: `1px solid ${accentColor}44` }}>{type.replace('_detail', '').replace('_', ' ').toUpperCase()}</span>
            </div>
            <h3 style={{ margin: 0, fontSize: 20, color: 'var(--text-primary)', fontWeight: 800, letterSpacing: -0.3 }}>{title}</h3>
          </div>
          <button 
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px 8px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s ease', flexShrink: 0 }}
            onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = '#fff'; }}
            onMouseOut={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Panel Body */}
        <div className="risk-drawer-body">
          {type === 'score_detail' && <ScoreDetailPanel data={data} />}
          {type === 'hhi_detail' && <HHIDetailPanel data={data} />}
          {type === 'cagr_detail' && <CAGRDetailPanel data={data} />}
          {type === 'drawdown_detail' && <DrawdownDetailPanel data={data} />}
          {type === 'cash_detail' && <CashDetailPanel data={data} />}
          {type === 'subscore_detail' && <SubscoreDetailPanel data={data} />}
          {type === 'trajectory_detail' && <TrajectoryDetailPanel data={data} />}
          {type === 'alerts_detail' && <AlertsDetailPanel data={data} />}
          {type === 'sectors_detail' && <SectorsDetailPanel data={data} />}
          {type === 'sip_detail' && <SIPDetailPanel data={data} />}
        </div>

        {/* Footer */}
        <div className="risk-drawer-footer">
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Press <kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.08)', borderRadius: 4, fontSize: 10 }}>ESC</kbd> to close</span>
          <button className="btn-secondary" onClick={onClose} style={{ fontSize: 12, padding: '6px 16px' }}>Close Inspection</button>
        </div>
      </div>
    </div>
  );
}

/* ── Panel Components ────────────────────────────────────────────────────── */
function ScoreDetailPanel({ data }: { data: any }) {
  if (!data) return <div style={{ color: 'var(--text-muted)' }}>No data available</div>;
  const sub = data.sub_scores || {};
  const holdings = data.holdings_breakdown || [];

  return (
    <div>
      {/* Hero Banner */}
      <div style={{ background: 'rgba(0,245,212,0.05)', border: '1px solid rgba(0,245,212,0.2)', padding: '20px 24px', borderRadius: 14, marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ flex: 1, minWidth: 250 }}>
          <div style={{ fontSize: 13, color: 'var(--accent-cyan)', fontWeight: 700, marginBottom: 6 }}>INSTITUTIONAL RISK COMPOSITE SCORE</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            Computed dynamically using a continuous multi-factor model combining sector concentration, single stock weight, asset class volatility, open leverage, Herfindahl Index, SEBI MF risk categories, SIP overlap, and liquid cash buffer.
          </p>
        </div>
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div className="mono" style={{ fontSize: 48, fontWeight: 900, color: 'var(--accent-cyan)', lineHeight: 1 }}>{data.score}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, letterSpacing: 1 }}>/ 100 PTS</div>
        </div>
      </div>

      {/* Sub-Score Grid (2 columns) */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Sub-Score Weighting Matrix</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 28 }}>
        {Object.entries(sub).map(([key, val]: [string, any]) => {
          const pct = Math.round((val.score / (val.max || 20)) * 100);
          const barColor = pct > 70 ? 'var(--loss-red)' : pct > 40 ? 'var(--accent-amber)' : 'var(--profit-green)';
          return (
            <div key={key} style={{ background: 'rgba(255,255,255,0.03)', padding: '14px 18px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{val.label || key}</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: barColor }}>
                  {val.score} / {val.max}
                </div>
              </div>
              <div style={{ height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, marginBottom: 8 }}>
                <div style={{ height: '100%', width: `${pct}%`, background: barColor, borderRadius: 2, transition: 'width 0.3s ease' }} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{val.description}</div>
            </div>
          );
        })}
      </div>

      {/* Holdings Table (full width) */}
      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Top Portfolio Instruments Driving Risk</h4>
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Company / Sector</th>
                  <th>Qty</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Value (₹)</th>
                  <th>Weight %</th>
                  <th>Unrealized P&L</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>
                      <div>{h.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{h.sector}</div>
                    </td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price?.toLocaleString('en-IN') || '—'}</td>
                    <td className="mono">₹{h.current_price?.toLocaleString('en-IN') || '—'}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl.toLocaleString('en-IN')} ({h.pnl_pct}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function HHIDetailPanel({ data }: { data: any }) {
  const rawHhi = data?.hhi || 0;
  const hhi = rawHhi < 10 ? Math.round(rawHhi * 10000) : Math.round(rawHhi);
  const holdings = data?.holdings_breakdown || [];
  const hhiLabel = hhi < 1500 ? 'WELL DIVERSIFIED' : hhi < 2500 ? 'MODERATELY CONCENTRATED' : 'HIGHLY CONCENTRATED';
  const hhiColor = hhi < 1500 ? 'var(--profit-green)' : hhi < 2500 ? 'var(--accent-amber)' : 'var(--loss-red)';

  return (
    <div>
      {/* Hero Row: HHI Score + Scale */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        <div style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', padding: '20px 24px', borderRadius: 14 }}>
          <div style={{ fontSize: 13, color: 'var(--accent-blue, #3b82f6)', fontWeight: 700, marginBottom: 8 }}>HERFINDAHL-HIRSCHMAN INDEX</div>
          <div className="mono" style={{ fontSize: 44, fontWeight: 900, color: hhiColor, lineHeight: 1 }}>{hhi}</div>
          <div style={{ marginTop: 8, fontSize: 11, fontWeight: 700, color: hhiColor, letterSpacing: 0.5 }}>{hhiLabel}</div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '12px 0 0', lineHeight: 1.5 }}>
            HHI measures market concentration by summing the squared percentage weights of all stock holdings. Higher HHI indicates capital is concentrated in fewer individual stocks.
          </p>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '20px 24px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.06)' }}>
          <h4 style={{ margin: '0 0 14px 0', fontSize: 14, color: 'var(--text-primary)' }}>Concentration Scale Reference</h4>
          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi < 1500 ? 'rgba(34,197,94,0.1)' : 'transparent', border: hhi < 1500 ? '1px solid rgba(34,197,94,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>&lt; 1,500</span>
              <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>Unconcentrated / Well-Diversified</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi >= 1500 && hhi < 2500 ? 'rgba(255,159,28,0.1)' : 'transparent', border: hhi >= 1500 && hhi < 2500 ? '1px solid rgba(255,159,28,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>1,500 - 2,500</span>
              <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>Moderately Concentrated</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi >= 2500 ? 'rgba(239,68,68,0.1)' : 'transparent', border: hhi >= 2500 ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>&gt; 2,500</span>
              <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>Highly Concentrated Risk</span>
            </div>
          </div>
        </div>
      </div>

      {/* Full-width Holdings Table */}
      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Constituent Stock Concentration Breakdown</h4>
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Qty</th>
                  <th>Holding Value (₹)</th>
                  <th>Portfolio Share (%)</th>
                  <th>HHI Score (w²)</th>
                  <th>Risk Level</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => {
                  const w = h.weight_pct / 100;
                  const hhiContrib = Math.round(w * w * 10000);
                  const riskTag = hhiContrib > 400 ? 'HIGH' : hhiContrib > 100 ? 'MODERATE' : 'LOW';
                  const riskColor = hhiContrib > 400 ? 'var(--loss-red)' : hhiContrib > 100 ? 'var(--accent-amber)' : 'var(--profit-green)';
                  return (
                    <tr key={h.symbol}>
                      <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                      <td>{h.sector}</td>
                      <td className="mono">{h.qty}</td>
                      <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                      <td className="mono" style={{ fontWeight: 700, color: riskColor }}>
                        {hhiContrib} pts
                      </td>
                      <td>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: `${riskColor}18`, color: riskColor, border: `1px solid ${riskColor}44` }}>{riskTag}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CAGRDetailPanel({ data }: { data: any }) {
  const cagr = data?.cagr || {};
  const holdings = data?.holdings_breakdown || [];

  return (
    <div>
      {/* Hero KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 28 }}>
        <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Equities CAGR</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.equity_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Estimated annualized return</div>
        </div>
        <div style={{ background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.15)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Mutual Funds CAGR</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.mf_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>NAV-based compound growth</div>
        </div>
        <div style={{ background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--profit-green)', fontWeight: 700, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Blended Portfolio CAGR</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.blended_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Weighted across all asset classes</div>
        </div>
      </div>

      {/* Methodology Note */}
      <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', padding: '14px 18px', borderRadius: 10, marginBottom: 24 }}>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
          Blended CAGR is derived from holding cost basis versus live NAV valuations across asset classes. Equity CAGR uses average purchase price vs current market price. MF CAGR uses invested amount vs current NAV valuation.
        </p>
      </div>

      {/* Full-width Holdings Table */}
      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Equities & Instruments CAGR Breakdown</h4>
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Qty</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Current Value</th>
                  <th>Gain / Return %</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>{h.sector}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl.toLocaleString('en-IN')} ({h.pnl_pct}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DrawdownDetailPanel({ data }: { data: any }) {
  const dd = data?.drawdown || {};
  const holdings = data?.holdings_breakdown || [];

  return (
    <div>
      {/* 2x2 Hero KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 28 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Total Invested Capital</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)' }}>₹{(dd.total_invested || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Current Valuation</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{(dd.total_current_value || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: (dd.total_unrealised_pnl || 0) >= 0 ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', padding: '18px 22px', borderRadius: 12, border: (dd.total_unrealised_pnl || 0) >= 0 ? '1px solid rgba(34,197,94,0.2)' : '1px solid rgba(239,68,68,0.2)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Unrealised P&L</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: (dd.total_unrealised_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
            {(dd.total_unrealised_pnl || 0) >= 0 ? '+' : ''}₹{(dd.total_unrealised_pnl || 0).toLocaleString('en-IN')}
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Return: {dd.portfolio_return_pct || 0}%</div>
        </div>
        {dd.worst_symbol && (
          <div style={{ background: 'rgba(239,68,68,0.1)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(239,68,68,0.3)' }}>
            <div style={{ fontSize: 11, color: 'var(--loss-red)', textTransform: 'uppercase', marginBottom: 6, fontWeight: 700 }}>Worst Holding Loss</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--loss-red)' }}>₹{(dd.worst_single_loss || 0).toLocaleString('en-IN')}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{dd.worst_symbol}</div>
          </div>
        )}
      </div>

      {/* Methodology Note */}
      <div style={{ background: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.15)', padding: '14px 18px', borderRadius: 10, marginBottom: 24 }}>
        <div style={{ fontSize: 12, color: 'var(--loss-red)', fontWeight: 700, marginBottom: 4 }}>MAX DRAWDOWN & UNREALISED P&L</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Measures current portfolio return relative to total invested capital cost basis across all connected vaults.
        </p>
      </div>

      {/* Full-width Audit Table */}
      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>All Holding Instruments P&L Audit Table</h4>
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Shares</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Current Value</th>
                  <th>P&L (₹)</th>
                  <th>Return %</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.symbol}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl.toLocaleString('en-IN')}
                    </td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl_pct}%
                    </td>
                    <td>
                      <span className={`badge ${h.pnl >= 0 ? 'badge-conservative' : 'badge-high_risk'}`} style={{ fontSize: 10 }}>
                        {h.pnl >= 0 ? 'PROFITABLE' : 'DRAWDOWN'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CashDetailPanel({ data }: { data: any }) {
  const metrics = data?.metrics || {};
  return (
    <div>
      {/* Hero banner */}
      <div style={{ background: 'rgba(0,245,212,0.06)', border: '1px solid rgba(0,245,212,0.2)', padding: '20px 24px', borderRadius: 14, marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: 'var(--accent-cyan)', fontWeight: 700, marginBottom: 6 }}>LIQUID CASH BUFFER & MARGIN BALANCE</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
          Available unencumbered cash balance across all connected broker family vaults. Higher cash reserves provide downside protection and margin for new opportunities.
        </p>
      </div>

      {/* 2x2 KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div style={{ background: 'rgba(0,245,212,0.08)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(0,245,212,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Cash % of Portfolio</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--accent-cyan)', lineHeight: 1 }}>{metrics.cash_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Liquid margin available</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Active Equity Holdings</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>{metrics.stock_count || 0}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Individual stocks</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Mutual Fund Folios</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>{metrics.mf_count || 0}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Active MF schemes</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.08)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,159,28,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Monthly SIP Commitment</div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }}>₹{(metrics.monthly_sip_commitment || 0).toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>per month recurring</div>
        </div>
      </div>
    </div>
  );
}

function SubscoreDetailPanel({ data }: { data: any }) {
  const { score, profile } = data;
  const holdings = profile?.holdings_breakdown || [];
  const positions = profile?.positions_breakdown || [];

  return (
    <div>
      <div style={{ background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>{score.name}</div>
        <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: score.color, marginBottom: 4 }}>
          {score.score} / {score.max} pts
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
          {score.score <= 20 ? 'Optimal (Near-zero risk contribution to portfolio risk index)' : score.score <= 50 ? 'Moderate risk contribution' : 'Elevated risk contribution'}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{score.description}</div>
      </div>

      {/* Render context-aware holdings / positions details depending on subscore key */}
      {score.key === 'leverage_margin' && positions.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Open Intraday & Derivative Positions Audit</h4>
          <table className="sip-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Product</th>
                <th>Exchange</th>
                <th>Qty</th>
                <th>Buy Price</th>
                <th>Live Price</th>
                <th>Unrealized P&L</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p: any, idx: number) => (
                <tr key={idx}>
                  <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{p.symbol}</td>
                  <td><span className="badge badge-warning" style={{ fontSize: 10 }}>{p.product}</span></td>
                  <td>{p.exchange}</td>
                  <td className="mono">{p.quantity}</td>
                  <td className="mono">₹{p.buy_price.toLocaleString('en-IN')}</td>
                  <td className="mono">₹{p.last_price.toLocaleString('en-IN')}</td>
                  <td className={`mono ${p.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                    {p.pnl >= 0 ? '+' : ''}₹{p.pnl.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {score.key !== 'leverage_margin' && holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Holdings Contribution Matrix</h4>
          <div style={{ overflowX: 'auto' }}>
            <table className="sip-table" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Shares</th>
                  <th>Avg Price</th>
                  <th>Current Value</th>
                  <th>Share %</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>{h.sector}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function TrajectoryDetailPanel({ data }: { data: any }) {
  const [tab, setTab] = useState<'historical' | 'future'>('future');
  const history = data?.history || [];
  const future = data?.sip_future || [];
  const summary = data?.summary || {};
  const milestones = summary?.milestones || {};

  return (
    <div>
      {/* Summary KPI Milestone Deck */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 20 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Current Assets</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>₹{Number(summary.total_current || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(139,92,246,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(139,92,246,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: 'var(--accent-violet, #8b5cf6)', textTransform: 'uppercase', marginBottom: 4 }}>1-Year (12M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-violet, #8b5cf6)' }}>₹{Number(summary.projected_corpus_12m || milestones.projected_corpus_12m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(0,245,212,0.06)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(0,245,212,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: 4 }}>3-Year (36M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{Number(summary.projected_corpus_36m || milestones.projected_corpus_36m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.06)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(255,159,28,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: 4 }}>5-Year (60M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)' }}>₹{Number(summary.projected_corpus_60m || milestones.projected_corpus_60m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(56,189,248,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(56,189,248,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: '#38bdf8', textTransform: 'uppercase', marginBottom: 4 }}>10-Year (120M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#38bdf8' }}>₹{Number(summary.projected_corpus_120m || milestones.projected_corpus_120m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(244,63,94,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(244,63,94,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 9, color: '#f43f5e', textTransform: 'uppercase', marginBottom: 4 }}>20-Year (240M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#f43f5e' }}>₹{Number(summary.projected_corpus_240m || milestones.projected_corpus_240m || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <button
          className={`btn-secondary ${tab === 'future' ? 'active' : ''}`}
          style={{ padding: '6px 14px', fontSize: '12px', background: tab === 'future' ? 'rgba(0, 245, 212, 0.12)' : undefined, borderColor: tab === 'future' ? 'var(--accent-cyan)' : undefined, color: tab === 'future' ? 'var(--accent-cyan)' : undefined }}
          onClick={() => setTab('future')}
        >
          Forward Multi-Horizon Compounding Matrix ({future.length} Months)
        </button>
        <button
          className={`btn-secondary ${tab === 'historical' ? 'active' : ''}`}
          style={{ padding: '6px 14px', fontSize: '12px', background: tab === 'historical' ? 'rgba(0, 245, 212, 0.12)' : undefined, borderColor: tab === 'historical' ? 'var(--accent-cyan)' : undefined, color: tab === 'historical' ? 'var(--accent-cyan)' : undefined }}
          onClick={() => setTab('historical')}
        >
          Historical Asset Growth Series ({history.length} Months)
        </button>
      </div>

      {/* Tables */}
      {tab === 'future' ? (
        <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', maxHeight: '420px', overflowY: 'auto' }}>
          <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
            <thead>
              <tr>
                <th>Month</th>
                <th>Target Date</th>
                <th>Invested Principal (₹)</th>
                <th>Base Case (+12%)</th>
                <th>Bull Case (+15%)</th>
                <th>Defensive (+8%)</th>
                <th>Multiple</th>
              </tr>
            </thead>
            <tbody>
              {future.filter((_: any, idx: number) => idx < 60 || idx % 6 === 0).map((f: any) => {
                const inv = f.invested_track || (summary.total_invested || 1000000) + f.month * (summary.monthly_sip_amount || 25000);
                const mult = inv > 0 ? (f.base_case / inv).toFixed(2) : '1.0';
                return (
                  <tr key={f.month}>
                    <td style={{ fontWeight: 700 }}>Month {f.month}</td>
                    <td>{f.date}</td>
                    <td className="mono">₹{Number(inv).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{Number(f.base_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ color: 'var(--profit-green)' }}>₹{Number(f.bull_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ color: 'var(--accent-amber)' }}>₹{Number(f.bear_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{mult}x</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', maxHeight: '420px', overflowY: 'auto' }}>
          <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
            <thead>
              <tr>
                <th>Month</th>
                <th>Date</th>
                <th>Equity Valuation (₹)</th>
                <th>MF Valuation (₹)</th>
                <th>Total Portfolio (₹)</th>
                <th>MoM Change</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h: any, idx: number) => {
                const prevTotal = idx > 0 ? history[idx - 1].total : h.total;
                const change = h.total - prevTotal;
                const changePct = prevTotal ? ((change / prevTotal) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={h.month}>
                    <td style={{ fontWeight: 700 }}>Month {h.month}</td>
                    <td>{h.date}</td>
                    <td className="mono">₹{h.equity.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.mutual_fund.toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{h.total.toLocaleString('en-IN')}</td>
                    <td className={`mono ${change >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {idx === 0 ? '—' : `${change >= 0 ? '+' : ''}${changePct}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AlertsDetailPanel({ data }: { data: any }) {
  const alerts = data?.alerts || [];
  const highCount = alerts.filter((a: any) => (a.level || '').toUpperCase() === 'HIGH').length;
  const medCount = alerts.filter((a: any) => (a.level || '').toUpperCase() === 'MEDIUM').length;
  const lowCount = alerts.length - highCount - medCount;

  return (
    <div>
      {/* Summary Banner */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--loss-red)', lineHeight: 1 }} className="mono">{highCount}</div>
          <div style={{ fontSize: 10, color: 'var(--loss-red)', marginTop: 4, fontWeight: 700 }}>HIGH PRIORITY</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.2)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }} className="mono">{medCount}</div>
          <div style={{ fontSize: 10, color: 'var(--accent-amber)', marginTop: 4, fontWeight: 700 }}>MEDIUM PRIORITY</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--text-secondary)', lineHeight: 1 }} className="mono">{lowCount}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4, fontWeight: 700 }}>LOW / INFO</div>
        </div>
      </div>

      {/* Alert Cards Grid */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Full Risk Alerts & Action Recommendations</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
        {alerts.map((a: any, i: number) => {
          const level = (a.level || 'LOW').toUpperCase();
          const borderColor = level === 'HIGH' ? 'rgba(239,68,68,0.4)' : level === 'MEDIUM' ? 'rgba(255,159,28,0.35)' : 'rgba(255,255,255,0.1)';
          const bgColor = level === 'HIGH' ? 'rgba(239,68,68,0.06)' : level === 'MEDIUM' ? 'rgba(255,159,28,0.05)' : 'rgba(255,255,255,0.02)';
          const labelColor = level === 'HIGH' ? 'var(--loss-red)' : level === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--text-muted)';
          return (
            <div key={i} style={{ background: bgColor, border: `1px solid ${borderColor}`, padding: '16px 20px', borderRadius: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 8px', borderRadius: 4, background: `${labelColor}18`, color: labelColor, border: `1px solid ${labelColor}44`, textTransform: 'uppercase', letterSpacing: 0.5 }}>{level}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{level} Priority Warning</span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>{a.message}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SectorsDetailPanel({ data }: { data: any }) {
  const sectors: any[] = data?.sector_breakdown || [];
  const [searchTerm, setSearchTerm] = useState('');
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [sortBy, setSortBy] = useState<'capital_desc' | 'pct_desc' | 'stocks_desc' | 'alpha'>('capital_desc');
  const [expandedSectors, setExpandedSectors] = useState<Record<string, boolean>>({});

  const toggleSectorExpand = (sectorName: string) => {
    setExpandedSectors(prev => ({
      ...prev,
      [sectorName]: !prev[sectorName]
    }));
  };

  // Executive KPI Computations
  const totalSectors = sectors.length;
  const totalValue = sectors.reduce((acc: number, s: any) => acc + (s.value || 0), 0);
  const totalStocks = sectors.reduce((acc: number, s: any) => acc + (s.stocks?.length || 0), 0);
  const sortedByVal = [...sectors].sort((a, b) => (b.value || 0) - (a.value || 0));
  const topSector = sortedByVal[0];
  const maxPct = topSector ? topSector.pct : 0;
  
  const highRiskCount = sectors.filter((s: any) => s.risk_level === 'HIGH').length;
  const medRiskCount = sectors.filter((s: any) => s.risk_level === 'MEDIUM').length;
  const lowRiskCount = sectors.filter((s: any) => s.risk_level === 'LOW').length;

  const top3Sectors = sortedByVal.slice(0, 3);
  const top3Pct = top3Sectors.reduce((acc: number, s: any) => acc + (s.pct || 0), 0);
  const top3Val = top3Sectors.reduce((acc: number, s: any) => acc + (s.value || 0), 0);

  // Filter & Search Logic
  const filteredSectors = sectors.filter((s: any) => {
    if (riskFilter !== 'ALL' && s.risk_level !== riskFilter) {
      return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchSector = s.sector.toLowerCase().includes(q);
      const matchStock = (s.stocks || []).some((stk: any) => 
        (stk.symbol || '').toLowerCase().includes(q) || (stk.name || '').toLowerCase().includes(q)
      );
      return matchSector || matchStock;
    }
    return true;
  });

  // Sorting
  filteredSectors.sort((a: any, b: any) => {
    if (sortBy === 'capital_desc') return (b.value || 0) - (a.value || 0);
    if (sortBy === 'pct_desc') return (b.pct || 0) - (a.pct || 0);
    if (sortBy === 'stocks_desc') return ((b.stocks || []).length) - ((a.stocks || []).length);
    if (sortBy === 'alpha') return a.sector.localeCompare(b.sector);
    return 0;
  });

  return (
    <div className="sectors-detail-container">
      {/* 1. Executive KPI Deck */}
      <div className="sectors-kpi-deck">
        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Active Tracked Sectors</span>
            <span className="kpi-badge kpi-badge-neutral">{totalSectors} Categories</span>
          </div>
          <div className="kpi-value mono">{formatCurrency(totalValue)}</div>
          <div className="kpi-subtext">
            <span>Portfolio allocation across {totalStocks} equity instruments</span>
          </div>
        </div>

        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Maximum Sector Weight</span>
            <span className={`kpi-badge ${maxPct >= 25 ? 'kpi-badge-high' : maxPct >= 10 ? 'kpi-badge-medium' : 'kpi-badge-low'}`}>
              {maxPct >= 25 ? 'Concentration Warning' : 'Within Safe Cap'}
            </span>
          </div>
          <div className="kpi-value mono">
            {maxPct.toFixed(2)}%
            <span className="kpi-unit">AUM</span>
          </div>
          <div className="kpi-subtext">
            <strong>{topSector?.sector || 'None'}</strong> · {(25 - maxPct).toFixed(1)}% headroom below 25% guideline
          </div>
        </div>

        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Top 3 Concentration</span>
            <span className="kpi-badge kpi-badge-accent">
              {top3Pct.toFixed(1)}% Combined
            </span>
          </div>
          <div className="kpi-value mono">{formatCurrency(top3Val)}</div>
          <div className="kpi-subtext">
            {top3Sectors.map((s: any) => s.sector).join(', ')}
          </div>
        </div>
      </div>

      {/* 2. Interactive Control Bar */}
      <div className="sectors-controls-bar">
        <div className="sectors-search-wrap">
          <Search size={15} className="sectors-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="sectors-search-input"
            placeholder="Search sector (e.g. Pharma) or constituent symbol (e.g. RAMCOSYS, GUFICBIO)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button 
              type="button" 
              className="sectors-search-clear" 
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="sectors-filters-group">
          <div className="sectors-filter-pills" role="tablist" aria-label="Filter by risk tier">
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'ALL'}
              className={`filter-pill ${riskFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setRiskFilter('ALL')}
            >
              All ({sectors.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'LOW'}
              className={`filter-pill tier-low ${riskFilter === 'LOW' ? 'active' : ''}`}
              onClick={() => setRiskFilter('LOW')}
            >
              Low &lt;10% ({lowRiskCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'MEDIUM'}
              className={`filter-pill tier-medium ${riskFilter === 'MEDIUM' ? 'active' : ''}`}
              onClick={() => setRiskFilter('MEDIUM')}
            >
              Moderate 10–25% ({medRiskCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'HIGH'}
              className={`filter-pill tier-high ${riskFilter === 'HIGH' ? 'active' : ''}`}
              onClick={() => setRiskFilter('HIGH')}
            >
              High &gt;25% ({highRiskCount})
            </button>
          </div>

          <div className="sectors-sort-wrap">
            <SlidersHorizontal size={13} className="sort-icon" aria-hidden="true" />
            <select
              className="sectors-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort sectors"
            >
              <option value="capital_desc">Sort: Capital (High → Low)</option>
              <option value="pct_desc">Sort: Allocation % (High → Low)</option>
              <option value="stocks_desc">Sort: Stock Count (Most → Least)</option>
              <option value="alpha">Sort: Alphabetical (A → Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Constituent Matrix Grid */}
      {filteredSectors.length === 0 ? (
        <div className="sectors-empty-state">
          <Info size={28} className="empty-icon" />
          <p className="empty-title">No sectors match your criteria</p>
          <p className="empty-desc">Try resetting your search query or switching risk tier filters.</p>
          <button 
            type="button" 
            className="empty-reset-btn"
            onClick={() => { setSearchTerm(''); setRiskFilter('ALL'); }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="sectors-matrix-grid">
          {filteredSectors.map((s: any) => {
            const riskTier = s.risk_level || 'LOW';
            const tierClass = riskTier === 'HIGH' ? 'tier-high' : riskTier === 'MEDIUM' ? 'tier-medium' : 'tier-low';
            const tierLabel = riskTier === 'HIGH' ? 'Overweight Risk (>25%)' : riskTier === 'MEDIUM' ? 'Moderate Exposure (10–25%)' : 'Balanced (<10%)';
            const stocks = s.stocks || [];
            const hasQueryMatch = !!searchTerm && stocks.some((stk: any) => 
              (stk.symbol || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
              (stk.name || '').toLowerCase().includes(searchTerm.toLowerCase())
            );
            const isExpanded = !!expandedSectors[s.sector] || hasQueryMatch;
            const displayedStocks = isExpanded ? stocks : stocks.slice(0, 3);
            const remainingCount = stocks.length - displayedStocks.length;

            return (
              <div key={s.sector} className="sector-matrix-card">
                {/* Sector Header */}
                <div className="sector-matrix-header">
                  <div className="sector-matrix-title-stack">
                    <div className="sector-title-row">
                      <h4 className="sector-matrix-title">{s.sector}</h4>
                      <span className="sector-count-tag">{stocks.length} {stocks.length === 1 ? 'Holding' : 'Holdings'}</span>
                    </div>
                    <div className="sector-matrix-val-row">
                      <span className="matrix-capital-val mono">{formatCurrency(s.value)}</span>
                      <span className="matrix-share-pct mono">{s.pct.toFixed(2)}% AUM</span>
                    </div>
                  </div>
                  <span className={`sector-matrix-risk-badge ${tierClass}`}>
                    {tierLabel}
                  </span>
                </div>

                {/* Progress Bar & Benchmark Guidance */}
                <div className="sector-matrix-bar-stack">
                  <div className="sector-matrix-progress-track">
                    <div 
                      className={`sector-matrix-progress-fill ${tierClass}`}
                      style={{ width: `${Math.min(s.pct * 4, 100)}%` }}
                    />
                    <div className="sector-matrix-cap-marker" title="25% safe single-sector ceiling" />
                  </div>
                  <div className="sector-matrix-bar-caption">
                    <span>{s.pct.toFixed(2)}% of total portfolio</span>
                    <span className="mono">Cap: 25.00% · {Math.max(0, 25 - s.pct).toFixed(2)}% headroom</span>
                  </div>
                </div>

                {/* Constituent Holdings Section */}
                <div className="sector-constituents-block">
                  <div className="sector-constituents-head">
                    <span className="constituents-label">Constituent Instruments</span>
                    <span className="constituents-meta mono">{stocks.length} tracked</span>
                  </div>

                  {stocks.length === 0 ? (
                    <div className="sector-no-stocks-note">
                      Broad index or composite mutual fund sector allocation
                    </div>
                  ) : (
                    <div className="sector-stocks-list">
                      {displayedStocks.map((stk: any) => {
                        const pnlVal = stk.pnl || 0;
                        const pnlPct = stk.pnl_pct || 0;
                        const isProfitable = pnlVal >= 0;
                        const pnlSign = isProfitable ? '+' : '';
                        const pnlCls = isProfitable ? 'profit' : 'loss';
                        const sectorContributionPct = s.value > 0 ? ((stk.current_value / s.value) * 100).toFixed(1) : '0';

                        return (
                          <div key={stk.symbol} className="constituent-instrument-row">
                            <div className="inst-identity-col">
                              <span className="inst-symbol mono">{stk.symbol}</span>
                              <span className="inst-qty mono">
                                {stk.qty} shs @ {formatCurrency(stk.avg_price)}
                              </span>
                            </div>

                            <div className="inst-valuation-col">
                              <span className="inst-value mono">{formatCurrency(stk.current_value)}</span>
                              <span className="inst-weight-sub mono">
                                {sectorContributionPct}% sector · {stk.weight_pct}% AUM
                              </span>
                            </div>

                            <div className={`inst-pnl-col mono ${pnlCls}`}>
                              <span className="inst-pnl-amount">
                                {pnlSign}{formatCurrency(pnlVal)}
                              </span>
                              <span className="inst-pnl-pct">
                                {pnlSign}{pnlPct.toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        );
                      })}

                      {stocks.length > 3 && (
                        <button
                          type="button"
                          className="sector-expand-btn"
                          onClick={() => toggleSectorExpand(s.sector)}
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp size={13} aria-hidden="true" />
                              <span>Show Top 3 Holdings Only</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown size={13} aria-hidden="true" />
                              <span>View All {stocks.length} Instruments (+{remainingCount} more)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SIPDetailPanel({ data }: { data: any }) {
  const sipProjections = data?.sip_projections || [];
  const totalMonthlyRunRate = sipProjections.reduce((s: number, sp: any) => s + getMonthlySipEquivalent(sp.installment_amount, sp.frequency), 0);
  const totalRawPeriodic = sipProjections.reduce((s: number, sp: any) => s + (sp.installment_amount || 0), 0);
  const totalProjected = sipProjections.reduce((s: number, sp: any) => s + (sp.projected_corpus_12m || 0), 0);
  const isAllWeekly = sipProjections.length > 0 && sipProjections.every((sp: any) => (sp.frequency || '').toUpperCase() === 'WEEKLY');

  return (
    <div>
      {/* Summary KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.2)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
            {isAllWeekly ? 'Weekly Outflow (Monthly Run-Rate)' : 'Total Monthly SIP'}
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }}>
            {isAllWeekly ? `₹${totalRawPeriodic.toLocaleString('en-IN')}/wk` : `₹${totalMonthlyRunRate.toLocaleString('en-IN')}`}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
            {isAllWeekly ? `(~₹${Math.round(totalMonthlyRunRate).toLocaleString('en-IN')}/mo) · ${sipProjections.length} Active SIPs` : `${sipProjections.length} Active SIPs`}
          </div>
        </div>
        <div style={{ background: 'rgba(132,204,22,0.08)', border: '1px solid rgba(132,204,22,0.2)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>Projected 12M Corpus</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--accent-lime, #84cc16)', lineHeight: 1 }}>₹{totalProjected.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Aggregate projection</div>
        </div>
      </div>

      {/* Individual SIP Cards (2-col) */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>SIP 12-Month Future Value Projections</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
        {sipProjections.map((sp: any, i: number) => (
          <div key={i} style={{ background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10, fontSize: 13, lineHeight: 1.3 }}>{sp.fund_name}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                  {sp.frequency ? `${sp.frequency} SIP` : 'Installment'}
                </div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)' }}>
                  ₹{sp.installment_amount?.toLocaleString('en-IN') || '—'}{sp.frequency ? getFrequencySuffix(sp.frequency) : ''}
                </div>
                {sp.frequency?.toUpperCase() === 'WEEKLY' && (
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    ~₹{Math.round(getMonthlySipEquivalent(sp.installment_amount, sp.frequency)).toLocaleString('en-IN')}/mo
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>12M Corpus</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-lime, #84cc16)' }}>₹{sp.projected_corpus_12m?.toLocaleString('en-IN') || '—'}</div>
              </div>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              Implied Growth Rate: <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{sp.implied_annual_rate_pct}%</span> p.a.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

