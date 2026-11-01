import { useState, useEffect } from 'react';
import { 
  fetchTargetAllocation, updateTargetAllocation, 
  generateRebalancePlan, executeRebalancePlan,
  fetchRebalanceSchedule, updateRebalanceSchedule,
  fetchRebalanceHistory, fetchAccounts, updateWeights, Account,
  fetchDriftAnalysis
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { 
  Scale, 
  Play, 
  Settings, 
  Clock, 
  ArrowRight, 
  History, 
  Layers, 
  Sparkles, 
  Leaf, 
  Zap, 
  RefreshCw,
  RotateCcw,
  Equal,
  Save,
  CheckCircle2,
  AlertTriangle,
  Sliders
} from 'lucide-react';
import { BrokerLogo } from './BrokerLogo';
import './WealthDashboard.css';

interface RebalancePlannerProps {
  initialAccountId?: string;
}

export function RebalancePlanner({ initialAccountId = 'ALL' }: RebalancePlannerProps) {
  const [selectedAccount, setSelectedAccount] = useState<string>(initialAccountId);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [rebalanceMode, setRebalanceMode] = useState<'TACTICAL' | 'SIP_REBALANCE'>('SIP_REBALANCE');
  
  const [allocation, setAllocation] = useState({ equity: 60, mutual_fund: 30, cash: 10 });
  const [currentAssetAllocation, setCurrentAssetAllocation] = useState<{ equity: number; mutual_fund: number; cash: number } | null>(null);
  const [schedule, setSchedule] = useState({ frequency: 'Quarterly', drift_threshold_pct: 5, auto_execute: false });
  const [accountTargets, setAccountTargets] = useState<Record<string, number>>({});
  const [isSavingAccountTargets, setIsSavingAccountTargets] = useState(false);
  const [plan, setPlan] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [selectedActions, setSelectedActions] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const loadAccounts = async () => {
    try {
      const accs = await fetchAccounts();
      const validAccs = Array.isArray(accs) ? accs : [];
      setAccounts(validAccs);
      
      // Initialize accountTargets: target rebalancing weights show the current weights!
      setAccountTargets(prev => {
        const hasExistingNonZero = Object.values(prev).some(v => v > 0);
        const next: Record<string, number> = { ...prev };
        validAccs.forEach(a => {
          const currentWeight = Number((a.holdingsAllocationPct || 0).toFixed(1));
          if (next[a.id] === undefined || !hasExistingNonZero) {
            next[a.id] = currentWeight;
          }
        });
        return next;
      });
    } catch (e) {
      console.error('Failed to load accounts in RebalancePlanner:', e);
    }
  };

  const loadAccountConfig = async (accId: string) => {
    try {
      const [allocRes, schedRes, histRes, driftRes] = await Promise.all([
        fetchTargetAllocation(accId),
        fetchRebalanceSchedule(accId),
        fetchRebalanceHistory(accId),
        fetchDriftAnalysis(accId)
      ]);

      if (driftRes?.current) {
        const curAlloc = {
          equity: Number((driftRes.current.equity || 0).toFixed(1)),
          mutual_fund: Number((driftRes.current.mutual_fund || 0).toFixed(1)),
          cash: Number((driftRes.current.cash || 0).toFixed(1))
        };
        setCurrentAssetAllocation(curAlloc);

        // If target allocation is not yet customized, default targets to current weights
        if (!allocRes?.allocation && (!allocRes || typeof allocRes.equity !== 'number')) {
          setAllocation({
            equity: Math.round(curAlloc.equity),
            mutual_fund: Math.round(curAlloc.mutual_fund),
            cash: Math.max(0, 100 - Math.round(curAlloc.equity) - Math.round(curAlloc.mutual_fund))
          });
        }
      }

      if (allocRes?.allocation) {
        setAllocation(allocRes.allocation);
      } else if (allocRes && typeof allocRes.equity === 'number') {
        setAllocation({ equity: allocRes.equity, mutual_fund: allocRes.mutual_fund, cash: allocRes.cash });
      }

      if (schedRes) {
        setSchedule({
          frequency: schedRes.frequency || 'Quarterly',
          drift_threshold_pct: schedRes.drift_threshold_pct || 5,
          auto_execute: schedRes.auto_execute || false
        });
      }

      setHistory(Array.isArray(histRes) ? histRes : []);
    } catch (e) {
      console.error('Failed to load account wealth config:', e);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    setPlan(null);
    loadAccountConfig(selectedAccount);
  }, [selectedAccount]);

  const totalAllocation = (Number(allocation.equity) || 0) + (Number(allocation.mutual_fund) || 0) + (Number(allocation.cash) || 0);

  const showStatus = (text: string, type: 'success' | 'error' = 'success') => {
    setStatusMsg({ text, type });
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleSaveAllocation = async () => {
    if (totalAllocation !== 100) {
      showStatus('Total allocation must sum to exactly 100%', 'error');
      return;
    }
    setSavingAlloc(true);
    try {
      await updateTargetAllocation(allocation, selectedAccount);
      showStatus(`Target allocation saved for ${selectedAccount === 'ALL' ? 'Consolidated Portfolio' : selectedAccount}`);
    } catch (e: any) {
      showStatus(e.message || 'Failed to save allocation', 'error');
    } finally {
      setSavingAlloc(false);
    }
  };

  const handleUpdateSchedule = async () => {
    try {
      await updateRebalanceSchedule(schedule, selectedAccount);
      showStatus('Rebalance schedule updated');
    } catch (e: any) {
      showStatus(e.message || 'Failed to update schedule', 'error');
    }
  };

  const totalAccountTargetSum = Object.values(accountTargets).reduce((s, v) => s + (Number(v) || 0), 0);
  const isAccountTargetSumValid = Math.abs(totalAccountTargetSum - 100) <= 0.5;

  const handleMatchHoldings = () => {
    const matched: Record<string, number> = {};
    accounts.forEach(a => {
      matched[a.id] = Number((a.holdingsAllocationPct || 0).toFixed(1));
    });
    setAccountTargets(matched);
    showStatus('Target vault allocations matched to live holdings percentages');
  };

  const handleEqualizeVaults = () => {
    if (accounts.length === 0) return;
    const eq = Number((100 / accounts.length).toFixed(1));
    const equalized: Record<string, number> = {};
    accounts.forEach(a => {
      equalized[a.id] = eq;
    });
    setAccountTargets(equalized);
    showStatus(`Target vault allocations equalized to ${eq}% each`);
  };

  const handleSaveAccountTargets = async () => {
    if (!isAccountTargetSumValid) {
      showStatus(`Vault targets sum to ${totalAccountTargetSum.toFixed(1)}%. Must equal 100%`, 'error');
      return;
    }
    setIsSavingAccountTargets(true);
    try {
      const weightsMap: Record<string, number> = {};
      Object.entries(accountTargets).forEach(([accId, pct]) => {
        weightsMap[accId] = Number((pct / 100).toFixed(4));
      });
      await updateWeights(weightsMap);
      showStatus('Consolidated vault target allocations saved successfully');
    } catch (err: any) {
      showStatus(err?.message || 'Failed to save vault weights', 'error');
    } finally {
      setIsSavingAccountTargets(false);
    }
  };

  const handleGeneratePlan = async () => {
    setLoading(true);
    try {
      const res = await generateRebalancePlan(
        selectedAccount, 
        rebalanceMode, 
        selectedAccount === 'ALL' ? accountTargets : undefined
      );
      setPlan(res);
      if (res?.actions && Array.isArray(res.actions)) {
        setSelectedActions(res.actions.map((a: any) => a.id));
      }
      showStatus(`Generated ${rebalanceMode === 'SIP_REBALANCE' ? 'Tax-Smart SIP' : 'Tactical'} rebalance plan`);
    } catch (e: any) {
      showStatus(e.message || 'Failed to generate plan', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleExecute = async () => {
    if (!plan) return;
    try {
      const actionsToRun = (plan.actions || []).filter((a: any) => selectedActions.includes(a.id));
      await executeRebalancePlan(plan.plan_id, actionsToRun, selectedAccount);
      showStatus(`Successfully dispatched ${actionsToRun.length} rebalance actions`);
      setPlan(null);
      const updatedHist = await fetchRebalanceHistory(selectedAccount);
      setHistory(Array.isArray(updatedHist) ? updatedHist : []);
    } catch (e: any) {
      showStatus(e.message || 'Execution error', 'error');
    }
  };

  const currentAccObj = accounts.find(a => a.id === selectedAccount || (a as any).account_id === selectedAccount);
  const isConsolidated = selectedAccount === 'ALL';

  return (
    <div className="rebalance-planner">
      <div className="glass-card" style={{ padding: '16px 20px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', borderRadius: '10px', background: 'rgba(0, 245, 212, 0.1)', color: 'var(--accent-cyan)' }}>
            <Layers size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
              Rebalancing Target Vault
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {isConsolidated ? 'Consolidated Family Portfolio' : `${currentAccObj?.label || selectedAccount} (${currentAccObj?.broker.toUpperCase() || 'VAULT'})`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>SELECT VAULT:</label>
          <select
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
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
            <option value="ALL">Consolidated (All Vaults)</option>
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>
                {acc.label} · {acc.broker.toUpperCase()} ({acc.userId})
              </option>
            ))}
          </select>
        </div>
      </div>

      {statusMsg && (
        <div style={{ 
          padding: '12px 18px', 
          marginBottom: '20px', 
          borderRadius: '8px', 
          background: statusMsg.type === 'success' ? 'rgba(0,230,118,0.1)' : 'rgba(255,23,68,0.1)',
          border: `1px solid ${statusMsg.type === 'success' ? '#00e676' : '#ff1744'}`,
          color: statusMsg.type === 'success' ? '#00e676' : '#ff1744',
          fontSize: '13px',
          fontWeight: 700
        }}>
          {statusMsg.text}
        </div>
      )}

      <div className="glass-card" style={{ padding: '20px 24px', marginBottom: '24px' }}>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, marginBottom: '12px' }}>
          Select Analytical Rebalance Engine Mode
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div 
            onClick={() => setRebalanceMode('SIP_REBALANCE')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: rebalanceMode === 'SIP_REBALANCE' ? '2px solid #00e676' : '1px solid rgba(255,255,255,0.08)',
              background: rebalanceMode === 'SIP_REBALANCE' ? 'rgba(0, 230, 118, 0.08)' : 'rgba(255,255,255,0.02)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Leaf size={18} color="#00e676" />
              <strong style={{ color: '#00e676', fontSize: '14px' }}>Tax-Free SIP Rebalancing (Zero Tax Drag)</strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Cures drift over 3–6 months by directing new monthly SIP inflows toward under-allocated assets. Avoids triggering LTCG/STCG taxes from unnecessary selling.
            </p>
          </div>

          <div 
            onClick={() => setRebalanceMode('TACTICAL')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: rebalanceMode === 'TACTICAL' ? '2px solid var(--accent-cyan)' : '1px solid rgba(255,255,255,0.08)',
              background: rebalanceMode === 'TACTICAL' ? 'rgba(0, 245, 212, 0.08)' : 'rgba(255,255,255,0.02)',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Zap size={18} color="var(--accent-cyan)" />
              <strong style={{ color: 'var(--accent-cyan)', fontSize: '14px' }}>⚡ Tactical Rebalancing (Direct Capital Realignment)</strong>
            </div>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Immediately realigns buckets by trimming concentrated / technically weak holdings (&gt;15% cap or &lt;200 SMA) and deploying excess cash into high-conviction AI picks.
            </p>
          </div>
        </div>
      </div>

      {isConsolidated && accounts.length > 0 && (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '14px' }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px' }}>
                <Sliders size={18} color="var(--accent-cyan)" /> Family Vault Target Allocations (Consolidated Rebalancing)
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                Account percentage allocations reflect live holdings. When rebalancing all accounts together, customize target weights below.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={handleMatchHoldings}
                style={{ fontSize: '11px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                title="Reset targets to match exact current holdings"
              >
                <RotateCcw size={12} /> Match Holdings
              </button>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={handleEqualizeVaults}
                style={{ fontSize: '11px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                title="Distribute 100% equally across all vaults"
              >
                <Equal size={12} /> Equalize (1/N)
              </button>
              <button 
                type="button" 
                className="btn-primary" 
                onClick={handleSaveAccountTargets}
                disabled={!isAccountTargetSumValid || isSavingAccountTargets}
                style={{ fontSize: '11px', padding: '5px 12px', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <Save size={12} /> {isSavingAccountTargets ? 'Saving...' : 'Save Vault Targets'}
              </button>
            </div>
          </div>

          {/* Target Sum validation indicator */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
            <span 
              className="mono" 
              style={{ 
                fontSize: '12px', 
                fontWeight: 700, 
                color: isAccountTargetSumValid ? 'var(--profit-green)' : 'var(--loss-red)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              {isAccountTargetSumValid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              Vault Targets Sum: {totalAccountTargetSum.toFixed(1)}% {isAccountTargetSumValid ? '✓' : '(Must sum to 100%)'}
            </span>
          </div>

          {/* Interactive Vault Slider Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
            {accounts.map((acc, i) => {
              const colors = ['#00d4ff', '#7c4dff', '#00e676', '#ffab00', '#ff5252', '#e91e63'];
              const color = colors[i % colors.length];
              const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
              const targetPct = accountTargets[acc.id] ?? currentPct;
              const drift = Number((targetPct - currentPct).toFixed(1));
              const isOver = drift < -0.5;
              const isUnder = drift > 0.5;

              return (
                <div 
                  key={acc.id}
                  style={{ 
                    background: 'rgba(0,0,0,0.25)', 
                    padding: '14px', 
                    borderRadius: '10px', 
                    border: '1px solid rgba(255,255,255,0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '10px', height: '10px', backgroundColor: color, borderRadius: '50%' }}></div>
                      <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-primary)' }}>{acc.label}</span>
                      <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{acc.broker.toUpperCase()}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        Current Weight: <strong style={{ color: 'var(--text-primary)' }}>{currentPct.toFixed(1)}%</strong>
                      </div>
                      {acc.holdingsValue !== undefined && acc.holdingsValue > 0 && (
                        <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {formatCurrency(acc.holdingsValue)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Target Rebalance Weight:</span>
                    <span className="mono" style={{ fontWeight: 700, color: color }}>{targetPct.toFixed(1)}%</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="range"
                      min="0.0"
                      max="100.0"
                      step="0.5"
                      value={targetPct}
                      onChange={e => setAccountTargets(prev => ({ ...prev, [acc.id]: parseFloat(e.target.value) || 0 }))}
                      style={{ flex: 1, accentColor: color, cursor: 'pointer' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={targetPct}
                        onChange={e => setAccountTargets(prev => ({ ...prev, [acc.id]: parseFloat(e.target.value) || 0 }))}
                        style={{
                          width: '56px',
                          padding: '3px 6px',
                          background: 'var(--bg-secondary)',
                          border: `1px solid ${color}`,
                          color: 'var(--text-primary)',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: 700,
                          textAlign: 'right'
                        }}
                      />
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>%</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', paddingTop: '2px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Rebalance Drift:</span>
                    <span className="mono" style={{ fontWeight: 700, color: isUnder ? 'var(--profit-green)' : (isOver ? 'var(--accent-amber)' : 'var(--text-muted)') }}>
                      {isUnder && `▲ +${drift.toFixed(1)}% (Inflow Target)`}
                      {isOver && `▼ ${drift.toFixed(1)}% (Trim Target)`}
                      {!isUnder && !isOver && 'Aligned (0.0%)'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px', marginBottom: '24px' }}>
        <div className="glass-card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18}/> Target Asset Allocation for {isConsolidated ? 'Consolidated Portfolio' : currentAccObj?.label || selectedAccount}
          </h3>
          <div className="allocation-editor" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>Equity %</label>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Current: <strong style={{ color: 'var(--accent-cyan)' }}>{currentAssetAllocation ? `${currentAssetAllocation.equity.toFixed(1)}%` : '--'}</strong>
                </span>
              </div>
              <input 
                type="number" 
                value={allocation.equity} 
                onChange={e => setAllocation({...allocation, equity: Number(e.target.value)})} 
                style={{ width: '100%', padding: '8px 12px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '6px', fontSize: '14px', fontWeight: 700 }} 
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>Mutual Fund %</label>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Current: <strong style={{ color: 'var(--accent-cyan)' }}>{currentAssetAllocation ? `${currentAssetAllocation.mutual_fund.toFixed(1)}%` : '--'}</strong>
                </span>
              </div>
              <input 
                type="number" 
                value={allocation.mutual_fund} 
                onChange={e => setAllocation({...allocation, mutual_fund: Number(e.target.value)})} 
                style={{ width: '100%', padding: '8px 12px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '6px', fontSize: '14px', fontWeight: 700 }} 
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>Cash %</label>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Current: <strong style={{ color: 'var(--accent-cyan)' }}>{currentAssetAllocation ? `${currentAssetAllocation.cash.toFixed(1)}%` : '--'}</strong>
                </span>
              </div>
              <input 
                type="number" 
                value={allocation.cash} 
                onChange={e => setAllocation({...allocation, cash: Number(e.target.value)})} 
                style={{ width: '100%', padding: '8px 12px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '6px', fontSize: '14px', fontWeight: 700 }} 
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ color: totalAllocation === 100 ? '#00e676' : '#ff1744', fontWeight: 700, fontSize: '13px' }}>
              Sum: {totalAllocation}% {totalAllocation === 100 ? '✓' : '(Must equal 100%)'}
            </span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {currentAssetAllocation && (
                <button 
                  type="button"
                  className="btn-secondary" 
                  onClick={() => setAllocation({
                    equity: Math.round(currentAssetAllocation.equity),
                    mutual_fund: Math.round(currentAssetAllocation.mutual_fund),
                    cash: Math.max(0, 100 - Math.round(currentAssetAllocation.equity) - Math.round(currentAssetAllocation.mutual_fund))
                  })}
                  style={{ fontSize: '12px' }}
                  title="Match current actual asset weights"
                >
                  Match Current Weights
                </button>
              )}
              <button className="btn-secondary" onClick={() => setAllocation({equity: 60, mutual_fund: 30, cash: 10})}>
                Reset
              </button>
              <button className="btn-primary" onClick={handleSaveAllocation} disabled={savingAlloc}>
                {savingAlloc ? 'Saving...' : 'Save Target'}
              </button>
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18}/> Review Schedule
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', gap: '12px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Review Cadence</label>
                <select 
                  value={schedule.frequency} 
                  onChange={e => setSchedule({...schedule, frequency: e.target.value})} 
                  style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '6px', fontSize: '13px' }}
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Semi-Annual">Semi-Annual</option>
                  <option value="Annual">Annual</option>
                  <option value="Manual">Manual Only</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Drift Alert (±%)</label>
                <input 
                  type="number" 
                  value={schedule.drift_threshold_pct} 
                  step="0.5" 
                  onChange={e => setSchedule({...schedule, drift_threshold_pct: Number(e.target.value)})} 
                  style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '6px', fontSize: '13px' }} 
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
              <button className="btn-secondary" onClick={handleUpdateSchedule}>
                Update Schedule
              </button>
            </div>
          </div>
        </div>
      </div>

      {!plan ? (
        <button 
          className="btn-primary" 
          onClick={handleGeneratePlan} 
          disabled={loading} 
          style={{ width: '100%', padding: '16px', fontSize: '15px', fontWeight: 800, marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
        >
          {loading ? <RefreshCw size={18} className="spin" /> : <Sparkles size={18} />}
          {loading ? 'Running Multi-Factor Intelligence Analysis...' : `Generate ${rebalanceMode === 'SIP_REBALANCE' ? 'Tax-Smart SIP' : 'Tactical'} Rebalance Plan for ${isConsolidated ? 'Consolidated Portfolio' : currentAccObj?.label || selectedAccount}`}
        </button>
      ) : (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '24px', border: '1px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span className={`badge badge-${plan.mode === 'SIP_REBALANCE' ? 'success' : 'warning'}`}>
                  {plan.mode === 'SIP_REBALANCE' ? 'TAX-SMART SIP PLAN' : 'TACTICAL REBALANCE PLAN'}
                </span>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  ID: {plan.plan_id}
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Scale size={18} color="var(--accent-cyan)"/> Intelligence Rebalance Actions
              </h3>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                Total Rebalance Capital: {formatCurrency(plan.total_rebalance_amount || plan.total_value || 0)}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Generated: {new Date(plan.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>

          {plan.simulation && (
            <div className="simulation-preview" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '20px' }}>
              {plan.simulation.map((s: any) => (
                <div key={s.bucket} style={{ padding: '12px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px', fontWeight: 600 }}>{s.bucket}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '15px', fontWeight: 800 }}>
                    <span className="mono">{s.current}%</span> 
                    <ArrowRight size={14} color="var(--accent-cyan)" /> 
                    <span className="mono" style={{ color: 'var(--accent-cyan)' }}>{s.target}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
            <table className="action-plan-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px', width: '36px' }}>
                    <input 
                      type="checkbox" 
                      onChange={e => setSelectedActions(e.target.checked ? (plan.actions || []).map((a:any)=>a.id) : [])} 
                      checked={selectedActions.length === (plan.actions || []).length && (plan.actions || []).length > 0} 
                    />
                  </th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Action</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Asset / Symbol</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Analytical Rationale</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Amount / Qty</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Tax Impact</th>
                  <th style={{ padding: '8px 12px', textAlign: 'left' }}>Vault</th>
                </tr>
              </thead>
              <tbody>
                {(plan.actions || []).map((a: any) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <input 
                        type="checkbox" 
                        checked={selectedActions.includes(a.id)} 
                        onChange={e => {
                          if (e.target.checked) setSelectedActions([...selectedActions, a.id]);
                          else setSelectedActions(selectedActions.filter(id => id !== a.id));
                        }} 
                      />
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span className={`badge badge-${a.action === 'SELL' || a.action === 'TRIM' ? 'danger' : a.action.includes('SIP') || a.action.includes('DEPLOY') || a.action.includes('BUY') ? 'success' : 'warning'}`}>
                        {a.action}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <strong>{a.asset || a.symbol}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{a.bucket}</div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                        {a.rationale || a.notes || 'Rebalance adjustment'}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }} className="mono">
                      <strong>{formatCurrency(a.amount || 0)}</strong>
                      {a.quantity && a.quantity > 0 && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Qty: {a.quantity}</div>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span className={`badge badge-${a.tax === 'ZERO_TAX_INFLOW' || a.tax === 'LTCG_LIKELY' ? 'success' : a.tax === 'STCG_LIKELY' ? 'warning' : 'secondary'}`}>
                        {a.tax ? a.tax.replace(/_/g, ' ') : 'N/A'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                      {(() => {
                        const accKey = a.account || a.account_id;
                        const found = accounts.find(acc => acc.id === accKey || acc.userId === accKey);
                        if (!found) return accKey || 'AUTO';
                        return (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <BrokerLogo broker={found.broker} size="xs" />
                            <span>{found.label}</span>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', alignItems: 'center' }}>
            <button className="btn-secondary" onClick={() => setPlan(null)}>
              Dismiss Plan
            </button>
            <button 
              className="btn-primary" 
              onClick={handleExecute}
              disabled={selectedActions.length === 0}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', fontWeight: 800 }}
            >
              <Play size={16} /> Execute {selectedActions.length} Selected Actions
            </button>
          </div>
        </div>
      )}

      <div className="glass-card" style={{ padding: '24px' }}>
        <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <History size={18}/> Rebalance History for {isConsolidated ? 'Consolidated Vaults' : currentAccObj?.label || selectedAccount}
        </h3>
        {history.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
            No past rebalancing events recorded for this vault
          </div>
        ) : (
          <div className="history-timeline" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {history.map((h: any, i: number) => (
              <div key={i} style={{ padding: '14px 18px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px' }}>{h.plan_id}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {new Date(h.timestamp || h.date).toLocaleString()} • {h.action_count || (h.actions ? h.actions.length : 0)} actions
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontWeight: 700 }}>{formatCurrency(h.total_value || 0)}</div>
                  <span className="badge badge-success">{h.status || 'EXECUTED'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
