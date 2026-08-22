import { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  Info,
  AlertCircle,
  X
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
import { Line } from 'react-chartjs-2';
import { fetchDeepRiskProfile, fetchRiskTrajectory } from '../utils/api';
import { MFOverlapAnalyzer } from '../components/MFOverlapAnalyzer';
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
  color: string;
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
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
  } = usePortfolioScope();

  const [loading, setLoading] = useState(true);
  
  const [riskProfile, setRiskProfile] = useState<any>(null);
  const [rawProfileData, setRawProfileData] = useState<any>(null);
  const [trajectory, setTrajectory] = useState<any>(null);
  const [rawTrajectoryData, setRawTrajectoryData] = useState<any>(null);

  // Drawer & scenario state
  const [scenarioMode, setScenarioMode] = useState<'all' | 'base' | 'bull' | 'bear'>('all');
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

        const sectorsArray = p.sector_breakdown ? p.sector_breakdown.map((s: any) => ({
          name: s.sector,
          weight: s.pct,
          value: s.value,
          color: s.risk_level === 'HIGH' ? 'var(--loss-red)' : (s.risk_level === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--profit-green)')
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
        console.error('Error fetching risk data:', err);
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
          ⚡ Initializing Deep Risk & Multi-Asset Trajectory Matrix...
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

  const rawFuturePoints = trajectory.rawFuture || [];
  const baseFutureData = rawFuturePoints.map((pt: any) => pt.base_case || pt.projected_corpus || 0);
  const bullFutureData = rawFuturePoints.map((pt: any) => pt.bull_case || (pt.projected_corpus * 1.03) || 0);
  const bearFutureData = rawFuturePoints.map((pt: any) => pt.bear_case || (pt.projected_corpus * 0.96) || 0);

  const histLastVal = trajectory.historical[trajectory.historical.length - 1] || 0;
  const nullPadding = new Array(trajectory.historical.length - 1).fill(null);

  const datasets = [];

  // 1. Historical dataset (plotted from index 0 to N-1)
  datasets.push({
    label: 'Historical Asset Growth',
    data: trajectory.historical,
    borderColor: 'var(--accent-blue)',
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
    fill: true,
    tension: 0.3,
    pointRadius: 3,
    pointHoverRadius: 6,
  });

  // 2. Base Case (+12% CAGR) (plotted starting from index N-1 at histLastVal)
  if (scenarioMode === 'all' || scenarioMode === 'base') {
    datasets.push({
      label: 'Base Case (+12% CAGR)',
      data: [...nullPadding, histLastVal, ...baseFutureData],
      borderColor: 'var(--accent-violet)',
      borderDash: [6, 4],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0.3,
      pointRadius: 2,
      pointHoverRadius: 5,
    });
  }

  // 3. Bull Case (+15% CAGR) (plotted starting from index N-1 at histLastVal)
  if (scenarioMode === 'all' || scenarioMode === 'bull') {
    datasets.push({
      label: 'Bull Case (+15% CAGR)',
      data: [...nullPadding, histLastVal, ...bullFutureData],
      borderColor: 'var(--accent-cyan)',
      borderDash: [4, 4],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0.3,
      pointRadius: 2,
      pointHoverRadius: 5,
    });
  }

  // 4. Bear Case (+8% CAGR) (plotted starting from index N-1 at histLastVal)
  if (scenarioMode === 'all' || scenarioMode === 'bear') {
    datasets.push({
      label: 'Defensive Case (+8% CAGR)',
      data: [...nullPadding, histLastVal, ...bearFutureData],
      borderColor: 'var(--accent-amber)',
      borderDash: [3, 3],
      backgroundColor: 'transparent',
      fill: false,
      tension: 0.3,
      pointRadius: 2,
      pointHoverRadius: 5,
    });
  }

  const chartData = {
    labels: trajectory.labels,
    datasets
  };


  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: { 
          color: '#cbd5e1',
          font: { family: 'Space Grotesk', size: 11, weight: 'bold' as const },
          usePointStyle: true,
          padding: 14
        }
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        titleColor: '#f1f5f9',
        bodyColor: 'var(--accent-cyan)',
        borderColor: 'rgba(255,255,255,0.15)',
        borderWidth: 1,
        padding: 12,
        callbacks: {
          label: (context: any) => {
            const val = context.raw || 0;
            return `${context.dataset.label}: ₹${Number(val).toLocaleString('en-IN')}`;
          }
        }
      }
    },
    scales: {
      y: {
        grid: { color: 'rgba(255,255,255,0.06)' },
        ticks: { 
          color: '#94a3b8',
          font: { family: 'JetBrains Mono', size: 10 },
          callback: (val: any) => `₹${(Number(val) / 100000).toFixed(1)}L`
        }
      },
      x: {
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: { 
          color: '#94a3b8', 
          font: { family: 'Space Grotesk', size: 10 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 10
        }
      }
    }
  };

  return (
    <div className="risk-center">
      {/* Scope Indicator Banner */}
      <ScopeIndicatorBanner />

      <div className="risk-header glass-card" style={{ padding: '16px 24px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag" style={{ color: scope === 'consolidated' ? 'var(--accent-cyan)' : '#a5b4fc' }}>
            {scope === 'consolidated' ? '🌐 Family Risk & Trajectory Engine' : `👤 Single Vault Risk: ${activeAccount?.label || selectedAccountId}`}
          </span>
          <h2 style={{ margin: '4px 0 0 0' }}>Institutional Risk Engine & Scenario Matrix</h2>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Click any metric card below for mathematical breakdown, underlying assets, and concentration analysis</span>
        </div>
        <div className="risk-filter">
          <select
            value={selectedAccountId}
            onChange={(e) => {
              if (e.target.value === 'ALL') {
                setConsolidatedScope();
              } else {
                setIndividualScope(e.target.value);
              }
            }}
            className="mono"
            style={{
              background: 'var(--bg-secondary)',
              border: scope === 'consolidated' ? '1px solid var(--accent-cyan)' : '1px solid #6366f1',
              color: scope === 'consolidated' ? 'var(--accent-cyan)' : '#a5b4fc',
              padding: '8px 14px',
              borderRadius: '8px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <option value="ALL">🌐 Consolidated (All Family Vaults)</option>
            {accounts.map((acc) => {
              const aId = acc.id || (acc as any).account_id || acc.userId;
              return (
                <option key={aId} value={aId}>
                  👤 {acc.label} ({acc.broker.toUpperCase()} - {acc.userId})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Hero Section */}
      <div className="risk-hero">
        <div 
          className="risk-score-card clickable-risk-card glass-card"
          onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
        >
          <span className="click-hint-badge">↗ DETAILS</span>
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
            <span className="click-hint-badge">↗ DETAILS</span>
            <span className="metric-label">HHI Index (Concentration)</span>
            <span className="metric-value">{riskProfile.hhi}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Lower is better (&lt;1500 = Diversified)</span>
          </div>

          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'cagr_detail', title: 'Portfolio CAGR & Yield Analysis', data: rawProfileData })}
          >
            <span className="click-hint-badge">↗ DETAILS</span>
            <span className="metric-label">Portfolio CAGR</span>
            <span className="metric-value" style={{ color: 'var(--profit-green)' }}>{riskProfile.cagr}%</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Equity: {riskProfile.eqCagr}% · MF: {riskProfile.mfCagr}%</span>
          </div>

          <div 
            className="hero-metric-card clickable-risk-card"
            onClick={() => setActiveDrawer({ type: 'drawdown_detail', title: 'Drawdown & Loss Analysis', data: rawProfileData })}
          >
            <span className="click-hint-badge">↗ DETAILS</span>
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
            <span className="click-hint-badge">↗ DETAILS</span>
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
              <span className="click-hint-badge">↗</span>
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
        <div 
          className="chart-card clickable-risk-card glass-card" 
          style={{ display: 'flex', flexDirection: 'column' }}
          onClick={() => setActiveDrawer({ type: 'trajectory_detail', title: 'Historical & Projected Trajectory Table', data: rawTrajectoryData })}
        >
          <span className="click-hint-badge">↗ PROJECTIONS</span>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>Growth Trajectory & Projection</h3>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Historical performance blended with multi-scenario compound forecasting</div>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: 6, padding: 3, gap: 2 }}>
                {[
                  { id: 'all', label: 'All Cases' },
                  { id: 'base', label: 'Base (+12%)' },
                  { id: 'bull', label: 'Bull (+15%)' },
                  { id: 'bear', label: 'Bear (+8%)' }
                ].map(sc => (
                  <button
                    key={sc.id}
                    onClick={(e) => { e.stopPropagation(); setScenarioMode(sc.id as any); }}
                    style={{
                      padding: '4px 8px',
                      fontSize: 10,
                      fontWeight: 700,
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: scenarioMode === sc.id ? 'var(--accent-amber)' : 'transparent',
                      color: scenarioMode === sc.id ? '#000' : 'var(--text-secondary)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Top KPI Overlay Bar */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: 12,
            marginBottom: 16,
            background: 'rgba(255,255,255,0.03)',
            borderRadius: 8,
            padding: 10,
            border: '1px solid rgba(255,255,255,0.05)'
          }}>
            <div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Current Assets</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'JetBrains Mono, monospace' }}>
                ₹{Number(rawTrajectoryData?.summary?.total_current || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--accent-violet)', textTransform: 'uppercase' }}>12M Base (+12%)</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-violet)', fontFamily: 'JetBrains Mono, monospace' }}>
                ₹{Number(rawTrajectoryData?.summary?.projected_corpus_12m || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>36M (3Y Milestone)</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-cyan)', fontFamily: 'JetBrains Mono, monospace' }}>
                ₹{Number(rawTrajectoryData?.summary?.projected_corpus_36m || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--accent-amber)', textTransform: 'uppercase' }}>60M (5Y Target)</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-amber)', fontFamily: 'JetBrains Mono, monospace' }}>
                ₹{Number(rawTrajectoryData?.summary?.projected_corpus_60m || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div style={{ height: 260, position: 'relative' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>

        <div 
          className="alerts-card clickable-risk-card"
          onClick={() => setActiveDrawer({ type: 'alerts_detail', title: 'Live Priority Risk Warnings & Action Log', data: rawProfileData })}
        >
          <span className="click-hint-badge">↗ ALL ALERTS</span>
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
        >
          <span className="click-hint-badge">↗ SECTOR MATRIX</span>
          <h3>Sector Risk Breakdown</h3>
          <div className="sectors-grid">
            {riskProfile.sectors.map((sector: SectorRisk) => (
              <div key={sector.name} className="sector-card" style={{ backgroundColor: sector.color }}>
                <span>{sector.name}</span>
                <span>{sector.weight}%</span>
              </div>
            ))}
          </div>
        </div>

        <div 
          className="sip-table-card clickable-risk-card"
          onClick={() => setActiveDrawer({ type: 'sip_detail', title: 'SIP Future Value & Trajectory Projection', data: rawTrajectoryData })}
        >
          <span className="click-hint-badge">↗ PROJECTION DETAILS</span>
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
      <MFOverlapAnalyzer accountId={selectedAccountId} />

      {/* Contextual Detail Drawer */}
      {activeDrawer && (
        <RiskDetailDrawer 
          drawer={activeDrawer}
          onClose={() => setActiveDrawer(null)}
        />
      )}
    </div>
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
        <div style={{ padding: '20px 32px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexShrink: 0 }}>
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
          >
            <X size={18} />
          </button>
        </div>

        {/* Panel Body */}
        <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto' }}>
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
        <div style={{ padding: '14px 32px', borderTop: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.25)', flexShrink: 0 }}>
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
  const hhi = data?.hhi || 0;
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
        <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: score.color, marginBottom: 8 }}>
          {score.score} / {score.max} pts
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
  const history = data?.history || [];
  const summary = data?.summary || {};
  return (
    <div>
      {/* Summary KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Current Assets</div>
          <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>₹{Number(summary.total_current || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(139,92,246,0.08)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(139,92,246,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--accent-violet, #8b5cf6)', textTransform: 'uppercase', marginBottom: 6 }}>12M Projection</div>
          <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-violet, #8b5cf6)' }}>₹{Number(summary.projected_corpus_12m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(0,245,212,0.06)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(0,245,212,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: 6 }}>36M (3Y)</div>
          <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{Number(summary.projected_corpus_36m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.06)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(255,159,28,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: 6 }}>60M (5Y)</div>
          <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-amber)' }}>₹{Number(summary.projected_corpus_60m || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Full-width Trajectory Table */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Monthly Trajectory Data Points</h4>
      <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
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
  const sectors = data?.sector_breakdown || [];
  return (
    <div>
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Sector Exposure & Constituent Instruments Matrix</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
        {sectors.map((s: any) => {
          const riskColor = s.risk_level === 'HIGH' ? 'var(--loss-red)' : s.risk_level === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--profit-green)';
          return (
            <div key={s.sector} style={{ background: 'rgba(255,255,255,0.03)', padding: '18px 22px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{s.sector}</h4>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                    Value: <strong className="mono" style={{ color: '#fff' }}>₹{s.value.toLocaleString('en-IN')}</strong> · Share: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{s.pct}%</strong>
                  </div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 6, background: `${riskColor}18`, color: riskColor, border: `1px solid ${riskColor}44` }}>
                  {s.risk_level} RISK
                </span>
              </div>

              {/* Weight Progress Bar */}
              <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 3, marginBottom: 12 }}>
                <div style={{ height: '100%', width: `${Math.min(s.pct, 100)}%`, background: riskColor, borderRadius: 3, transition: 'width 0.3s ease' }} />
              </div>

              {/* Constituent Stocks */}
              {s.stocks && s.stocks.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {s.stocks.map((stk: any) => (
                    <div key={stk.symbol} style={{ background: 'rgba(0,0,0,0.3)', padding: '5px 10px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                      <span style={{ fontWeight: 800, color: 'var(--accent-cyan)', marginRight: 5 }}>{stk.symbol}</span>
                      <span className="mono" style={{ color: 'var(--text-secondary)' }}>₹{stk.current_value.toLocaleString('en-IN')} ({stk.weight_pct}%)</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Broad market sector allocation</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SIPDetailPanel({ data }: { data: any }) {
  const sipProjections = data?.sip_projections || [];
  const totalMonthly = sipProjections.reduce((s: number, sp: any) => s + (sp.installment_amount || 0), 0);
  const totalProjected = sipProjections.reduce((s: number, sp: any) => s + (sp.projected_corpus_12m || 0), 0);

  return (
    <div>
      {/* Summary KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.2)', padding: '20px 24px', borderRadius: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>Total Monthly SIP</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }}>₹{totalMonthly.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>{sipProjections.length} Active SIPs</div>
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
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Monthly SIP</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)' }}>₹{sp.installment_amount?.toLocaleString('en-IN') || '—'}</div>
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

