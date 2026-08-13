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

export function RiskCenter() {
  const [accountId, setAccountId] = useState('ALL');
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
          fetchDeepRiskProfile(accountId),
          fetchRiskTrajectory(accountId)
        ]);

        setRawProfileData(profileRes);
        setRawTrajectoryData(trajRes);

        if (profileRes && profileRes.score !== undefined) {
          const subScoresArray = profileRes.sub_scores ? Object.entries(profileRes.sub_scores).map(([k, v]: [string, any], idx) => ({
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

          const alertsArray = profileRes.alerts ? profileRes.alerts.map((a: any, idx: number) => ({
            id: `a${idx}`,
            priority: (a.level || 'low').toLowerCase(),
            title: a.level ? `${a.level} Priority Alert` : 'Risk Alert',
            message: a.message
          })) : [];

          const sectorsArray = profileRes.sector_breakdown ? profileRes.sector_breakdown.map((s: any) => ({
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
            score: profileRes.score,
            level: profileRes.risk_level,
            hhi: profileRes.hhi ? Math.round(profileRes.hhi * 10000) : 0,
            cagr: profileRes.cagr?.blended_cagr_pct || 0,
            eqCagr: profileRes.cagr?.equity_cagr_pct || 0,
            mfCagr: profileRes.cagr?.mf_cagr_pct || 0,
            maxDrawdown: profileRes.drawdown?.portfolio_return_pct || 0,
            worstLoss: profileRes.drawdown?.worst_single_loss || 0,
            worstSymbol: profileRes.drawdown?.worst_symbol || '',
            cashPercent: profileRes.metrics?.cash_pct || 0,
            subScores: subScoresArray,
            alerts: alertsArray,
            sectors: sectorsArray,
            sipProjections: sipProjArray
          });
        }

        if (trajRes && trajRes.history) {
          const formatMonthYear = (dateStr: string) => {
            if (!dateStr) return '';
            try {
              const d = new Date(dateStr);
              return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            } catch {
              return dateStr;
            }
          };

          const histLabels = trajRes.history.map((h: any) => formatMonthYear(h.date));
          const futureLabels = trajRes.sip_future ? trajRes.sip_future.map((f: any) => formatMonthYear(f.date)) : [];
          const historicalVals = trajRes.history.map((h: any) => h.total);

          setTrajectory({
            labels: [...histLabels, ...futureLabels],
            historical: historicalVals,
            rawFuture: trajRes.sip_future || []
          });
        }
      } catch (err) {
        console.error('Error fetching risk data:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [accountId]);

  if (loading || !riskProfile || !trajectory) {
    return <div className="risk-center" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading risk engine data...</div>;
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
      <div className="risk-header">
        <div>
          <h2>Risk & Portfolio Trajectory Engine</h2>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Click any card below for deep mathematical breakdown & underlying assets</span>
        </div>
        <div className="risk-filter">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="ALL">🌐 Consolidated (All Family Vaults)</option>
            <option value="acc_1">Zerodha (Equity)</option>
            <option value="acc_2">Groww (MF)</option>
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

  return (
    <div className="risk-drawer-backdrop" onClick={onClose}>
      <div className="risk-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: 10, fontFamily: 'monospace', color: 'var(--accent-cyan)', letterSpacing: 1 }}>[ RISK_ENGINE_INSPECTION ]</span>
            <h3 style={{ margin: 0, fontSize: 18, color: 'var(--text-primary)', fontWeight: 700 }}>{title}</h3>
          </div>
          <button 
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Panel Body */}
        <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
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
        <div style={{ padding: '14px 24px', borderTop: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.2)' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Press <kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.08)', borderRadius: 4 }}>ESC</kbd> to close</span>
          <button className="btn-secondary" onClick={onClose} style={{ fontSize: 12, padding: '4px 12px' }}>Close Inspection</button>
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
      <div style={{ background: 'rgba(0,245,212,0.05)', border: '1px solid rgba(0,245,212,0.2)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--accent-cyan)', fontWeight: 700, marginBottom: 4 }}>INSTITUTIONAL RISK COMPOSITE SCORE: {data.score}/100</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Computed dynamically using a continuous multi-factor model combining sector concentration, single stock weight, asset class volatility, open leverage, Herfindahl Index, SEBI MF risk categories, SIP overlap, and liquid cash buffer.
        </p>
      </div>

      <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Sub-Score Weighting Matrix</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
        {Object.entries(sub).map(([key, val]: [string, any]) => (
          <div key={key} style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(255,255,255,0.05)' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{val.label || key}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{val.description}</div>
            </div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent-amber)' }}>
              {val.score} / {val.max} pts
            </div>
          </div>
        ))}
      </div>

      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Top Portfolio Instruments Driving Risk</h4>
          <div style={{ overflowX: 'auto' }}>
            <table className="sip-table" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Company / Sector</th>
                  <th>Value (₹)</th>
                  <th>Weight %</th>
                  <th>Unrealized P&L</th>
                </tr>
              </thead>
              <tbody>
                {holdings.slice(0, 5).map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>
                      <div>{h.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{h.sector}</div>
                    </td>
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

  return (
    <div>
      <div style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--accent-blue)', fontWeight: 700, marginBottom: 4 }}>HERFINDAHL-HIRSCHMAN INDEX (HHI): {hhi}</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          HHI measures market concentration by summing the squared percentage weights ($w_i^2$) of all stock holdings. Higher HHI indicates capital is concentrated in fewer individual stocks.
        </p>
      </div>

      <div style={{ background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, marginBottom: 24 }}>
        <h4 style={{ margin: '0 0 12px 0', fontSize: 14, color: 'var(--text-primary)' }}>Concentration Scale Reference</h4>
        <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <span>&lt; 1,500</span>
            <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>Unconcentrated / Well-Diversified</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <span>1,500 - 2,500</span>
            <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>Moderately Concentrated</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
            <span>&gt; 2,500</span>
            <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>Highly Concentrated Risk</span>
          </div>
        </div>
      </div>

      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Constituent Stock Concentration Breakdown</h4>
          <div style={{ overflowX: 'auto' }}>
            <table className="sip-table" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Holding Value (₹)</th>
                  <th>Portfolio Share (%)</th>
                  <th>HHI Score (w²)</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => {
                  const w = h.weight_pct / 100;
                  const hhiContrib = Math.round(w * w * 10000);
                  return (
                    <tr key={h.symbol}>
                      <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                      <td>{h.sector}</td>
                      <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                      <td className="mono" style={{ fontWeight: 700, color: hhiContrib > 400 ? 'var(--loss-red)' : 'var(--profit-green)' }}>
                        {hhiContrib} pts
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
      <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--profit-green)', fontWeight: 700, marginBottom: 4 }}>ANNUALISED COMPOUND GROWTH (CAGR)</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Blended CAGR derived from holding cost basis vs live NAV valuations across asset classes.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span>Equities Estimated CAGR</span>
          <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>+{cagr.equity_cagr_pct || 0}%</span>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span>Mutual Funds CAGR</span>
          <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>+{cagr.mf_cagr_pct || 0}%</span>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', padding: 16, borderRadius: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700 }}>Blended Portfolio CAGR</span>
          <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 800, fontSize: 16 }}>+{cagr.blended_cagr_pct || 0}%</span>
        </div>
      </div>

      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Equities & Instruments CAGR Breakdown</h4>
          <div style={{ overflowX: 'auto' }}>
            <table className="sip-table" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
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
      <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--loss-red)', fontWeight: 700, marginBottom: 4 }}>MAX DRAWDOWN & UNREALISED P&L</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Measures current portfolio return relative to total invested capital cost basis across all connected vaults.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Total Invested Capital</span>
          <span className="mono">₹{(dd.total_invested || 0).toLocaleString('en-IN')}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Current Valuation</span>
          <span className="mono" style={{ fontWeight: 700 }}>₹{(dd.total_current_value || 0).toLocaleString('en-IN')}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Unrealised P&L</span>
          <span className="mono" style={{ color: (dd.total_unrealised_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 700 }}>
            {(dd.total_unrealised_pnl || 0) >= 0 ? '+' : ''}₹{(dd.total_unrealised_pnl || 0).toLocaleString('en-IN')} ({dd.portfolio_return_pct || 0}%)
          </span>
        </div>
        {dd.worst_symbol && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'rgba(239,68,68,0.1)', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)' }}>
            <span>Worst Holding Loss ({dd.worst_symbol})</span>
            <span className="mono" style={{ color: 'var(--loss-red)', fontWeight: 700 }}>₹{(dd.worst_single_loss || 0).toLocaleString('en-IN')}</span>
          </div>
        )}
      </div>

      {holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>All Holding Instruments P&L Audit Table</h4>
          <div style={{ overflowX: 'auto' }}>
            <table className="sip-table" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Shares</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Current Value</th>
                  <th>P&L (₹)</th>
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
      <div style={{ background: 'rgba(0,245,212,0.08)', border: '1px solid rgba(0,245,212,0.2)', padding: 16, borderRadius: 12, marginBottom: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--accent-cyan)', fontWeight: 700, marginBottom: 4 }}>LIQUID CASH BUFFER & MARGIN BALANCE</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Available unencumbered cash balance across all connected broker family vaults.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Cash Percentage of Portfolio</span>
          <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{metrics.cash_pct || 0}%</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Active Equity Holdings Count</span>
          <span className="mono" style={{ fontWeight: 700 }}>{metrics.stock_count || 0} Stocks</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Active Mutual Fund Folios</span>
          <span className="mono" style={{ fontWeight: 700 }}>{metrics.mf_count || 0} Folios</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
          <span>Monthly SIP Capital Commitment</span>
          <span className="mono" style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>₹{(metrics.monthly_sip_commitment || 0).toLocaleString('en-IN')} / mo</span>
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
  return (
    <div>
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Monthly Trajectory Data Points (24 Months)</h4>
      <div style={{ overflowX: 'auto' }}>
        <table className="sip-table" style={{ fontSize: 12 }}>
          <thead>
            <tr>
              <th>Month</th>
              <th>Date</th>
              <th>Equity Valuation (₹)</th>
              <th>MF Valuation (₹)</th>
              <th>Total Portfolio (₹)</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h: any) => (
              <tr key={h.month}>
                <td style={{ fontWeight: 700 }}>Month {h.month}</td>
                <td>{h.date}</td>
                <td className="mono">₹{h.equity.toLocaleString('en-IN')}</td>
                <td className="mono">₹{h.mutual_fund.toLocaleString('en-IN')}</td>
                <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{h.total.toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AlertsDetailPanel({ data }: { data: any }) {
  const alerts = data?.alerts || [];
  return (
    <div>
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Full Risk Alerts & Action Recommendations</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {alerts.map((a: any, i: number) => (
          <div key={i} className={`alert-item alert-${(a.level || 'low').toLowerCase()}`}>
            <div className="alert-content">
              <h4 style={{ fontSize: 14, fontWeight: 700 }}>{a.level} Priority Warning</h4>
              <p style={{ fontSize: 12 }}>{a.message}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SectorsDetailPanel({ data }: { data: any }) {
  const sectors = data?.sector_breakdown || [];
  return (
    <div>
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Sector Exposure & Constituent Instruments Matrix</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {sectors.map((s: any) => (
          <div key={s.sector} style={{ background: 'rgba(255,255,255,0.03)', padding: 16, borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{s.sector}</h4>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Valuation: <strong className="mono" style={{ color: '#fff' }}>₹{s.value.toLocaleString('en-IN')}</strong> | Share: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{s.pct}%</strong>
                </div>
              </div>
              <span className={`badge ${s.risk_level === 'HIGH' ? 'badge-high_risk' : (s.risk_level === 'MEDIUM' ? 'badge-moderate' : 'badge-conservative')}`} style={{ fontSize: 10 }}>
                {s.risk_level} RISK
              </span>
            </div>

            {/* List constituent stock symbols inside this sector */}
            {s.stocks && s.stocks.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {s.stocks.map((stk: any) => (
                  <div key={stk.symbol} style={{ background: 'rgba(0,0,0,0.3)', padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                    <span style={{ fontWeight: 800, color: 'var(--accent-cyan)', marginRight: 6 }}>{stk.symbol}</span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>₹{stk.current_value.toLocaleString('en-IN')} ({stk.weight_pct}%)</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Broad market sector allocation</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SIPDetailPanel({ data }: { data: any }) {
  const sipProjections = data?.sip_projections || [];
  return (
    <div>
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>SIP 12-Month Future Value Projections</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sipProjections.map((sp: any, i: number) => (
          <div key={i} style={{ background: 'rgba(255,255,255,0.03)', padding: 14, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{sp.fund_name}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 8 }}>
              <span>Monthly Commitment: <strong className="mono" style={{ color: 'var(--accent-amber)' }}>₹{sp.installment_amount}</strong></span>
              <span>Projected 12M Corpus: <strong className="mono" style={{ color: 'var(--accent-lime)' }}>₹{sp.projected_corpus_12m.toLocaleString('en-IN')}</strong></span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              Implied NAV Growth Rate: {sp.implied_annual_rate_pct}% p.a.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

