import { useState, useEffect } from 'react';
import { fetchWealthDashboard } from '../utils/api';
import { Calendar, CheckCircle2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import './WealthDashboard.css';

interface WealthDashboardProps {
  onSwitchToRebalance: () => void;
  onSwitchToAllocationEditor: () => void;
}

export function WealthDashboard({ onSwitchToRebalance, onSwitchToAllocationEditor }: WealthDashboardProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWealthDashboard()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="wealth-dashboard" style={{ padding: '60px', textAlign: 'center' }}>Loading Wealth Dashboard...</div>;
  if (!data) return <div className="wealth-dashboard">Failed to load data</div>;

  const score = data.wealth_score || 85;
  let scoreColor = '#00e676';
  let riskLevel = 'EXCELLENT';
  if (score < 40) { scoreColor = '#ff1744'; riskLevel = 'POOR'; }
  else if (score < 70) { scoreColor = 'var(--accent-amber)'; riskLevel = 'FAIR'; }

  const circumference = 2 * Math.PI * 68;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const buckets = data.buckets || [
    { name: 'Equity', actual: 60, target: 70, value: 600000 },
    { name: 'Mutual Fund', actual: 30, target: 20, value: 300000 },
    { name: 'Cash', actual: 10, target: 10, value: 100000 }
  ];
  
  const driftAnalysis = data.drift_analysis || [
    { name: 'Equity', target: 70, actual: 60, drift: -10, severity: 'MODERATE', direction: 'UNDERWEIGHT' },
    { name: 'Mutual Fund', target: 20, actual: 30, drift: 10, severity: 'MODERATE', direction: 'OVERWEIGHT' },
    { name: 'Cash', target: 10, actual: 10, drift: 0, severity: 'ALIGNED', direction: 'ALIGNED' }
  ];

  const getColorForBucket = (name: string) => {
    if (name === 'Equity') return 'var(--accent-cyan)';
    if (name === 'Mutual Fund') return 'var(--accent-amber)';
    return '#00e676';
  };

  return (
    <div className="wealth-dashboard">
      <div className="wealth-score-card">
        <div className="wealth-score-ring">
          <svg width="160" height="160">
            <circle className="track" cx="80" cy="80" r="68" />
            <circle 
              className="progress" 
              cx="80" cy="80" r="68" 
              stroke={scoreColor}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="wealth-score-value mono" style={{ color: scoreColor }}>{score}</div>
        </div>
        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-secondary)' }}>Wealth Score: {riskLevel}</div>
      </div>

      <div className="allocation-chart">
        <h3 style={{ margin: '0 0 16px 0' }}>Asset Allocation <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>(AUTO)</span></h3>
        {buckets.map((b: any) => (
          <div key={b.name} className="allocation-row">
            <div className="allocation-labels">
              <span>{b.name} (₹{b.value.toLocaleString()})</span>
              <span>Actual: {b.actual}% | Target: {b.target}%</span>
            </div>
            <div className="allocation-bar-container">
              <div className="allocation-bar-target" style={{ width: `${b.target}%`, backgroundColor: getColorForBucket(b.name) }}></div>
              <div className="allocation-bar-actual" style={{ width: `${b.actual}%`, backgroundColor: getColorForBucket(b.name) }}></div>
            </div>
          </div>
        ))}
      </div>

      <div className="drift-grid">
        {driftAnalysis.map((d: any) => (
          <div key={d.name} className={`drift-card severity-${d.severity}`}>
            <div className="drift-header">
              <strong>{d.name}</strong>
              <span className={`badge badge-${d.severity === 'ALIGNED' ? 'success' : d.severity === 'CRITICAL' ? 'danger' : 'warning'}`}>{d.severity}</span>
            </div>
            <div className="drift-bar-container">
               <div className="drift-bar" style={{ 
                 width: `${Math.min(Math.abs(d.drift) * 5, 100)}%`, 
                 backgroundColor: d.severity === 'ALIGNED' ? '#00e676' : d.severity === 'CRITICAL' ? '#ff1744' : 'var(--accent-amber)',
                 left: d.drift < 0 ? `calc(50% - ${Math.min(Math.abs(d.drift) * 5, 50)}%)` : '50%'
               }}></div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Target {d.target}% → Actual {d.actual}%<br/>
              Drift: {d.drift > 0 ? '+' : ''}{d.drift}%
            </div>
            <div style={{ marginTop: '8px', fontSize: '12px', fontWeight: 700, color: d.direction === 'ALIGNED' ? '#00e676' : 'var(--text-primary)' }}>
              {d.direction === 'OVERWEIGHT' ? <ArrowUpRight size={14} style={{verticalAlign:'middle'}}/> : d.direction === 'UNDERWEIGHT' ? <ArrowDownRight size={14} style={{verticalAlign:'middle'}}/> : <CheckCircle2 size={14} style={{verticalAlign:'middle'}}/>} {d.direction}
            </div>
          </div>
        ))}
      </div>

      <div className="schedule-card">
        <div>
          <h4 style={{ margin: '0 0 4px 0' }}><Calendar size={16} style={{verticalAlign:'middle', marginRight: '6px'}}/> Rebalance Schedule</h4>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Next review in {data.schedule?.days_to_review || 14} days (QUARTERLY)</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Drift Threshold: ±{data.schedule?.drift_threshold_pct || 5}%</div>
        </div>
        <button className="btn-secondary" onClick={onSwitchToAllocationEditor}>Edit Schedule</button>
      </div>

      <div className="wealth-quick-actions">
        <button className="btn-primary" onClick={onSwitchToRebalance} style={{ flex: 1, padding: '12px', fontWeight: 700 }}>Generate Rebalance Plan</button>
        <button className="btn-secondary" onClick={onSwitchToAllocationEditor} style={{ flex: 1, padding: '12px', fontWeight: 700 }}>Edit Target Allocation</button>
      </div>
    </div>
  );
}
