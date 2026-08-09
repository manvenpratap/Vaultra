import { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  Info,
  AlertCircle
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

export function RiskCenter() {
  const [accountId, setAccountId] = useState('ALL');
  const [loading, setLoading] = useState(true);
  
  // Mock Data since real API might return anything or be empty
  const [riskProfile, setRiskProfile] = useState<any>(null);
  const [trajectory, setTrajectory] = useState<any>(null);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [profileRes, trajRes] = await Promise.all([
          fetchDeepRiskProfile(accountId),
          fetchRiskTrajectory(accountId)
        ]);

        if (profileRes && profileRes.score !== undefined) {
          const subScoresArray = profileRes.sub_scores ? Object.entries(profileRes.sub_scores).map(([k, v]: [string, any], idx) => ({
            id: String(idx + 1),
            name: v.label || k,
            score: Math.round((v.score / (v.max || 20)) * 100),
            max: 100,
            description: v.description || '',
            color: v.score / v.max > 0.7 ? '#ef4444' : (v.score / v.max > 0.4 ? '#eab308' : '#22c55e')
          })) : [];

          const alertsArray = profileRes.alerts ? profileRes.alerts.map((a: any, idx: number) => ({
            id: `a${idx}`,
            priority: (a.level || 'low').toLowerCase(),
            title: a.level ? `${a.level} Risk Alert` : 'Risk Alert',
            message: a.message
          })) : [];

          const sectorsArray = profileRes.sector_breakdown ? profileRes.sector_breakdown.map((s: any) => ({
            name: s.sector,
            weight: s.pct,
            color: s.risk_level === 'HIGH' ? '#ef4444' : (s.risk_level === 'MEDIUM' ? '#eab308' : '#22c55e')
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
            maxDrawdown: profileRes.drawdown?.portfolio_return_pct || 0,
            cashPercent: profileRes.metrics?.cash_pct || 0,
            subScores: subScoresArray,
            alerts: alertsArray,
            sectors: sectorsArray,
            sipProjections: sipProjArray
          });
        }

        if (trajRes && trajRes.history) {
          const labels = trajRes.history.map((h: any) => h.date ? h.date.substring(5, 7) : `M${h.month}`);
          const historicalVals = trajRes.history.map((h: any) => h.total);
          const projectedVals = trajRes.sip_future ? trajRes.sip_future.map((f: any) => f.projected_corpus) : [];

          setTrajectory({
            labels: labels.concat(trajRes.sip_future ? trajRes.sip_future.map((_: any, i: number) => `+${i+1}M`) : []),
            historical: historicalVals,
            projected: new Array(historicalVals.length - 1).fill(null).concat([historicalVals[historicalVals.length - 1]]).concat(projectedVals)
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
    return <div className="risk-center">Loading risk data...</div>;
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

  const chartData = {
    labels: trajectory.labels,
    datasets: [
      {
        label: 'Historical Growth',
        data: trajectory.historical,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        fill: true,
        tension: 0.4
      },
      {
        label: 'Projected Growth (12M Forward)',
        data: trajectory.projected.map((val: number, i: number) => i === 0 ? trajectory.historical[trajectory.historical.length - 1] : val),
        borderColor: '#8b5cf6',
        borderDash: [5, 5],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.4
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: { color: '#9ca3af' }
      }
    },
    scales: {
      y: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: { color: '#9ca3af' }
      },
      x: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: { color: '#9ca3af' }
      }
    }
  };

  return (
    <div className="risk-center">
      <div className="risk-header">
        <h2>Risk & Trajectory</h2>
        <div className="risk-filter">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="ALL">Consolidated Portfolio</option>
            <option value="acc_1">Zerodha (Equity)</option>
            <option value="acc_2">Groww (MF)</option>
          </select>
        </div>
      </div>

      <div className="risk-hero">
        <div className="risk-score-card">
          <div className="gauge-container" style={{ borderColor: riskProfile.level === 'HIGH_RISK' ? '#ef4444' : riskProfile.level === 'MODERATE' ? '#eab308' : '#22c55e' }}>
            <span className="gauge-score">{riskProfile.score}</span>
          </div>
          <span className={`risk-badge ${getBadgeClass(riskProfile.level)}`}>
            {riskProfile.level} RISK
          </span>
        </div>

        <div className="hero-metrics">
          <div className="hero-metric-card">
            <span className="metric-label">HHI Index (Concentration)</span>
            <span className="metric-value">{riskProfile.hhi}</span>
          </div>
          <div className="hero-metric-card">
            <span className="metric-label">Portfolio CAGR</span>
            <span className="metric-value" style={{ color: '#22c55e' }}>{riskProfile.cagr}%</span>
          </div>
          <div className="hero-metric-card">
            <span className="metric-label">Max Drawdown</span>
            <span className="metric-value" style={{ color: '#ef4444' }}>{riskProfile.maxDrawdown}%</span>
          </div>
          <div className="hero-metric-card">
            <span className="metric-label">Cash Component</span>
            <span className="metric-value">{riskProfile.cashPercent}%</span>
          </div>
        </div>
      </div>

      <div className="subscores-grid">
        {riskProfile.subScores.map((score: SubScore) => (
          <div key={score.id} className="subscore-card">
            <div className="subscore-header">
              <span>{score.name}</span>
              <span style={{ color: score.color }}>{score.score}/{score.max}</span>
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

      <div className="charts-row">
        <div className="chart-card">
          <h3>Growth Trajectory & Projection</h3>
          <Line data={chartData} options={chartOptions} height={100} />
        </div>
        <div className="alerts-card">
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

      <div className="charts-row">
        <div className="sectors-card">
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
        <div className="sip-table-card">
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
                    <td style={{ color: '#22c55e' }}>{sip.cagr}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
