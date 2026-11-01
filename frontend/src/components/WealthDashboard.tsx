import { useState, useEffect } from 'react';
import { fetchWealthDashboard, fetchAccounts, Account, InvestmentProfile } from '../utils/api';
import { InvestmentProfileWizard } from './InvestmentProfileWizard';
import { formatCurrency } from '../utils/formatters';
import { 
  Calendar, 
  CheckCircle2, 
  ArrowUpRight, 
  ArrowDownRight, 
  SlidersHorizontal, 
  Sparkles, 
  Layers, 
  ShieldCheck, 
  RefreshCw,
  Edit3
} from 'lucide-react';
import { BrokerLogo } from './BrokerLogo';
import './WealthDashboard.css';

interface WealthDashboardProps {
  onSwitchToRebalance: (accountId?: string) => void;
  onSwitchToAllocationEditor: (accountId?: string) => void;
  initialAccountId?: string;
}

export function WealthDashboard({ onSwitchToRebalance, onSwitchToAllocationEditor, initialAccountId = 'ALL' }: WealthDashboardProps) {
  const [selectedAccount, setSelectedAccount] = useState<string>(initialAccountId);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);

  const loadAccounts = async () => {
    try {
      const accs = await fetchAccounts();
      setAccounts(Array.isArray(accs) ? accs : []);
    } catch (e) {
      console.warn('Notice loading accounts in WealthDashboard:', e);
    }
  };

  const loadDashboardData = async (accId: string) => {
    setLoading(true);
    try {
      const res = await fetchWealthDashboard(accId);
      setData(res);
    } catch (e) {
      console.warn('Notice loading wealth dashboard data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    loadDashboardData(selectedAccount);
  }, [selectedAccount]);

  const handleAccountChange = (accId: string) => {
    setSelectedAccount(accId);
  };

  const handleProfileComplete = (_updatedProfile: InvestmentProfile) => {
    setShowWizard(false);
    loadDashboardData(selectedAccount);
  };

  const currentAccObj = accounts.find(a => a.id === selectedAccount || (a as any).account_id === selectedAccount);
  const isConsolidated = selectedAccount === 'ALL';

  if (loading && !data) {
    return (
      <div className="wealth-dashboard" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <RefreshCw size={24} className="spin text-accent-cyan" style={{ marginBottom: 12 }} />
        <div>Analyzing Multi-Vault Wealth & Strategies...</div>
      </div>
    );
  }

  if (!data) return <div className="wealth-dashboard">Failed to load wealth data. Please retry.</div>;

  const score = data.wealth_score || 82;
  let scoreColor = '#00e676';
  let riskLevel = 'EXCELLENT';
  if (score < 45) { scoreColor = '#ff1744'; riskLevel = 'ELEVATED RISK'; }
  else if (score < 70) { scoreColor = 'var(--accent-amber)'; riskLevel = 'MODERATE'; }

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
    if (name === 'Mutual Fund') return 'var(--accent-violet, #c084fc)';
    return '#00e676';
  };

  const profile = data.profile || {};
  const targetAlloc = data.target_allocation || {};

  return (
    <div className="wealth-dashboard">
      {/* Account Vault Selector Bar */}
      <div className="glass-card" style={{ padding: '8px 14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(0, 245, 212, 0.1)', color: 'var(--accent-cyan)' }}>
            <Layers size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
              Strategy Scope
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {isConsolidated ? 'Consolidated Family Net Worth' : `${currentAccObj?.label || selectedAccount} (${currentAccObj?.broker.toUpperCase() || 'VAULT'})`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>SELECT VAULT:</label>
          <select
            value={selectedAccount}
            onChange={(e) => handleAccountChange(e.target.value)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: 'var(--bg-dark)',
              color: 'var(--text-primary)',
              border: '1px solid var(--accent-cyan)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <option value="ALL">Consolidated (All Vaults Overview)</option>
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>
                {acc.label} · {acc.broker.toUpperCase()} ({acc.userId})
              </option>
            ))}
          </select>

          {!isConsolidated && (
            <button
              className="btn-secondary"
              onClick={() => setShowWizard(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '12px', fontWeight: 700 }}
            >
              <Edit3 size={14} /> Edit Strategy Profile
            </button>
          )}
        </div>
      </div>

      {/* Account Specific Strategy Header Banner */}
      {!isConsolidated && (
        <div className="glass-card" style={{ padding: '18px 24px', marginBottom: '24px', borderTop: '2px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span className="badge badge-success" style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Independent Strategy
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Horizon: <strong style={{ color: 'var(--accent-amber)' }}>{profile.horizon || '5-10 YEARS'}</strong>
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Risk Appetite: <strong style={{ color: 'var(--accent-cyan)' }}>{profile.risk_tolerance || 'MODERATE'}</strong>
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="var(--accent-cyan)" /> {profile.strategy_name || 'Balanced Alpha Creation'}
              </h3>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn-primary" onClick={() => onSwitchToRebalance(selectedAccount)} style={{ padding: '8px 18px', fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <RefreshCw size={14} />
                <span>Rebalance This Vault</span>
              </button>
              <button className="btn-secondary" onClick={() => onSwitchToAllocationEditor(selectedAccount)} style={{ padding: '8px 14px', fontSize: '13px' }}>
                <SlidersHorizontal size={14} /> Target Asset Split
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Consolidated Strategy Matrix: Displays every account with its own independent strategy */}
      {isConsolidated && data.account_strategies && data.account_strategies.length > 0 && (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-display)' }}>
                <ShieldCheck size={18} color="var(--color-accent)" /> Multi-Vault Strategy &amp; Health Matrix
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                Each account operates under its own isolated profile, risk parameters, and rebalancing plan without strategy dilution.
              </p>
            </div>
            <span className="mono" style={{ fontSize: '12px', color: 'var(--color-accent)', fontWeight: 700 }}>
              {data.account_strategies.length} Connected Vaults
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="vault-matrix-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: '11px', fontWeight: 600 }}>Vault / Account</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: '11px', fontWeight: 600 }}>Assigned Strategy</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: '11px', fontWeight: 600 }}>Horizon &amp; Risk</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: '11px', fontWeight: 600 }}>Portfolio Value</th>
                  <th style={{ padding: '10px 14px', textAlign: 'center', fontSize: '11px', fontWeight: 600 }}>Health Score</th>
                  <th style={{ padding: '10px 14px', textAlign: 'center', fontSize: '11px', fontWeight: 600 }}>Drift Status</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: '11px', fontWeight: 600 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.account_strategies.map((ast: any) => (
                  <tr key={ast.account_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>{ast.label}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                        <BrokerLogo broker={ast.broker} size="xs" />
                        <span className="mono">{ast.user_id}</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ color: 'var(--color-accent)', fontWeight: 700 }}>{ast.strategy_name}</span>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Goal: {ast.goal.replace(/_/g, ' ')}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--color-accent-2)' }}>{ast.horizon}</span>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{ast.risk_tolerance}</div>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                      <strong>{formatCurrency(ast.total_value)}</strong>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <span className="mono" style={{ 
                        padding: '3px 8px', 
                        borderRadius: '6px', 
                        fontWeight: 800,
                        fontSize: '11px',
                        background: ast.wealth_score >= 70 ? 'rgba(16, 185, 129, 0.15)' : 'oklch(83% 0.095 62 / 0.15)',
                        color: ast.wealth_score >= 70 ? 'var(--profit-green)' : 'var(--color-accent-2)'
                      }}>
                        {ast.wealth_score}/100
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <span className={`badge badge-${ast.drift_status === 'ALIGNED' ? 'success' : ast.drift_status === 'CRITICAL_DRIFT' ? 'danger' : 'warning'}`} style={{ fontSize: '11px' }}>
                        {ast.drift_status.replace(/_/g, ' ')} ({ast.max_drift_pct > 0 ? `±${ast.max_drift_pct}%` : '0%'})
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <button 
                        type="button"
                        className="btn-secondary" 
                        onClick={() => handleAccountChange(ast.account_id)}
                        style={{ padding: '4px 10px', fontSize: '11px', fontWeight: 600 }}
                      >
                        Inspect Vault
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main KPI Row: Health Score Ring & Asset Allocation */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 320px) 1fr', gap: '24px', marginBottom: '24px' }}>
        <div className="wealth-score-card" style={{ marginBottom: 0 }}>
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
          <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
            Wealth Health: <span style={{ color: scoreColor }}>{riskLevel}</span>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            {isConsolidated ? 'Consolidated Multi-Vault Health Index' : `Strategy Alignment for ${currentAccObj?.label || 'Selected Vault'}`}
          </div>
        </div>

        <div className="allocation-chart" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
              Asset Allocation Split <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>({targetAlloc.source || 'AUTO'})</span>
            </h3>
            <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700 }} className="mono">
              Total: {formatCurrency(data.current_allocation?.total_value || 0)}
            </span>
          </div>
          {buckets.map((b: any) => (
            <div key={b.name} className="allocation-row">
              <div className="allocation-labels">
                <span style={{ fontWeight: 600 }}>{b.name} ({formatCurrency(b.value)})</span>
                <span className="mono">Actual: <strong>{b.actual}%</strong> &nbsp;|&nbsp; Target: <strong>{b.target}%</strong></span>
              </div>
              <div className="allocation-bar-container">
                <div className="allocation-bar-target" style={{ width: `${b.target}%`, backgroundColor: getColorForBucket(b.name) }}></div>
                <div className="allocation-bar-actual" style={{ width: `${b.actual}%`, backgroundColor: getColorForBucket(b.name) }}></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Drift Analysis Grid */}
      <div className="drift-grid">
        {driftAnalysis.map((d: any) => (
          <div key={d.name} className={`drift-card severity-${d.severity}`}>
            <div className="drift-header">
              <strong style={{ color: 'var(--text-primary)' }}>{d.name}</strong>
              <span className={`badge badge-${d.severity === 'ALIGNED' ? 'success' : d.severity === 'CRITICAL' ? 'danger' : 'warning'}`} style={{ fontSize: '11px' }}>
                {d.severity}
              </span>
            </div>
            <div className="drift-bar-container">
               <div className="drift-bar" style={{ 
                 width: `${Math.min(Math.abs(d.drift) * 5, 100)}%`, 
                 backgroundColor: d.severity === 'ALIGNED' ? 'var(--profit-green)' : d.severity === 'CRITICAL' ? 'var(--loss-red)' : 'var(--color-accent-2)',
                 left: d.drift < 0 ? `calc(50% - ${Math.min(Math.abs(d.drift) * 5, 50)}%)` : '50%'
               }}></div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Target {d.target}% → Actual {d.actual}%<br/>
              Drift: {d.drift > 0 ? '+' : ''}{d.drift}%
            </div>
            <div style={{ marginTop: '8px', fontSize: '12px', fontWeight: 700, color: d.direction === 'ALIGNED' ? 'var(--profit-green)' : 'var(--text-primary)' }}>
              {d.direction === 'OVERWEIGHT' ? <ArrowUpRight size={14} style={{verticalAlign:'middle'}}/> : d.direction === 'UNDERWEIGHT' ? <ArrowDownRight size={14} style={{verticalAlign:'middle'}}/> : <CheckCircle2 size={14} style={{verticalAlign:'middle'}}/>} {d.direction}
            </div>
          </div>
        ))}
      </div>

      {/* Schedule & Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
        <div className="schedule-card" style={{ margin: 0 }}>
          <div>
            <h4 style={{ margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={16} /> Rebalance Review Schedule
            </h4>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Frequency: <strong style={{ color: 'var(--accent-amber)' }}>{data.schedule?.frequency || 'QUARTERLY'}</strong> · Next review in {data.schedule?.days_to_review || 14} days
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Drift Tolerance Threshold: ±{data.schedule?.drift_threshold_pct || 5}%
            </div>
          </div>
          <button className="btn-secondary" onClick={() => onSwitchToAllocationEditor(selectedAccount)}>
            Configure
          </button>
        </div>

        <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '10px' }}>
          <button 
            className="btn-primary" 
            onClick={() => onSwitchToRebalance(selectedAccount)} 
            style={{ width: '100%', padding: '12px', fontWeight: 700, fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            <Sparkles size={16} /> Launch Intelligence Rebalancing Planner
          </button>
        </div>
      </div>

      {/* Wizard Modal */}
      {showWizard && (
        <InvestmentProfileWizard
          accountId={selectedAccount}
          accountLabel={currentAccObj?.label}
          isEditMode={true}
          initialProfile={profile}
          onComplete={handleProfileComplete}
          onSkip={() => setShowWizard(false)}
        />
      )}
    </div>
  );
}
