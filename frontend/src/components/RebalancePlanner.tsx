import { useState, useEffect } from 'react';
import { 
  fetchTargetAllocation, updateTargetAllocation, 
  generateRebalancePlan, executeRebalancePlan,
  fetchRebalanceSchedule, updateRebalanceSchedule,
  fetchRebalanceHistory 
} from '../utils/api';
import { Scale, Play, Settings, Clock, ArrowRight, History } from 'lucide-react';
import './WealthDashboard.css';

export function RebalancePlanner() {
  const [allocation, setAllocation] = useState({ equity: 0, mutual_fund: 0, cash: 0 });
  const [schedule, setSchedule] = useState({ frequency: 'Quarterly', drift_threshold_pct: 5, auto_execute: false });
  const [plan, setPlan] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedActions, setSelectedActions] = useState<string[]>([]);

  useEffect(() => {
    fetchTargetAllocation().then(res => setAllocation(res || { equity: 60, mutual_fund: 30, cash: 10 })).catch(console.error);
    fetchRebalanceSchedule().then(res => setSchedule(res || { frequency: 'Quarterly', drift_threshold_pct: 5, auto_execute: false })).catch(console.error);
    fetchRebalanceHistory().then(res => setHistory(res || [])).catch(console.error);
  }, []);

  const totalAllocation = allocation.equity + allocation.mutual_fund + allocation.cash;

  const handleSaveAllocation = () => {
    if (totalAllocation !== 100) return alert('Total allocation must be 100%');
    updateTargetAllocation(allocation).then(() => alert('Saved allocation')).catch(console.error);
  };

  const handleUpdateSchedule = () => {
    updateRebalanceSchedule(schedule).then(() => alert('Saved schedule')).catch(console.error);
  };

  const handleGeneratePlan = async () => {
    setLoading(true);
    try {
      const res = await generateRebalancePlan();
      setPlan(res || { 
        plan_id: 'PLN-' + Date.now(), 
        timestamp: new Date().toISOString(), 
        total_value: 50000,
        simulation: [
          { bucket: 'Equity', current: 60, target: 70 },
          { bucket: 'Mutual Fund', current: 30, target: 20 },
          { bucket: 'Cash', current: 10, target: 10 }
        ],
        actions: [
          { id: '1', action: 'SELL', asset: 'TCS', bucket: 'Equity', current_weight: 5, target_weight: 3, amount: 20000, tax: 'LTCG_LIKELY', account: 'ZERODHA' }
        ]
      });
      setSelectedActions(res?.actions?.map((a: any) => a.id) || ['1']);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleExecute = async () => {
    if (!plan) return;
    try {
      await executeRebalancePlan(plan.plan_id, plan.actions.filter((a: any) => selectedActions.includes(a.id)));
      alert('Plan executed');
      setPlan(null);
      fetchRebalanceHistory().then(res => setHistory(res || []));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="rebalance-planner">
      <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}><Settings size={18}/> Target Allocation Editor</h3>
        <div className="allocation-editor">
          <div>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Equity %</label>
            <input type="number" value={allocation.equity} onChange={e => setAllocation({...allocation, equity: Number(e.target.value)})} style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Mutual Fund %</label>
            <input type="number" value={allocation.mutual_fund} onChange={e => setAllocation({...allocation, mutual_fund: Number(e.target.value)})} style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Cash %</label>
            <input type="number" value={allocation.cash} onChange={e => setAllocation({...allocation, cash: Number(e.target.value)})} style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px' }} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: totalAllocation === 100 ? '#00e676' : '#ff1744' }}>Total: {totalAllocation}%</span>
          <div style={{ display: 'flex', gap: '8px' }}>
             <button className="btn-secondary" onClick={() => setAllocation({equity: 60, mutual_fund: 30, cash: 10})}>Reset to Defaults</button>
             <button className="btn-primary" onClick={handleSaveAllocation}>Save</button>
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}><Clock size={18}/> Schedule Configuration</h3>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Frequency</label>
            <select value={schedule.frequency} onChange={e => setSchedule({...schedule, frequency: e.target.value})} style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px' }}>
              <option>Monthly</option>
              <option>Quarterly</option>
              <option>Semi-Annual</option>
              <option>Annual</option>
              <option>Manual</option>
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Drift Threshold (%)</label>
            <input type="number" value={schedule.drift_threshold_pct} step="0.5" onChange={e => setSchedule({...schedule, drift_threshold_pct: Number(e.target.value)})} style={{ width: '100%', padding: '8px', background: 'var(--bg-dark)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px' }} />
          </div>
          <div style={{ flex: 1 }}>
             <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'not-allowed' }} title="Coming soon">
               <input type="checkbox" disabled checked={schedule.auto_execute} onChange={e => setSchedule({...schedule, auto_execute: e.target.checked})} /> Auto-execute
             </label>
          </div>
          <button className="btn-secondary" onClick={handleUpdateSchedule}>Update Schedule</button>
        </div>
      </div>

      {!plan ? (
        <button className="btn-primary" onClick={handleGeneratePlan} disabled={loading} style={{ width: '100%', padding: '16px', fontSize: '16px', fontWeight: 700, marginBottom: '24px' }}>
          {loading ? 'Generating...' : 'Generate Rebalance Plan'}
        </button>
      ) : (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
          <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}><Scale size={18}/> Rebalance Action Plan</h3>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px' }}>Plan ID: {plan.plan_id} | Generated: {new Date(plan.timestamp).toLocaleString()} | Total Value: ₹{plan.total_value}</div>
          
          <div className="simulation-preview">
            {plan.simulation?.map((s: any) => (
              <div key={s.bucket} style={{ padding: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>{s.bucket}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '16px', fontWeight: 700 }}>
                  <span>{s.current}%</span> <ArrowRight size={14} color="var(--accent-cyan)" /> <span>{s.target}%</span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
            <table className="action-plan-table">
              <thead>
                <tr>
                  <th><input type="checkbox" onChange={e => setSelectedActions(e.target.checked ? plan.actions.map((a:any)=>a.id) : [])} checked={selectedActions.length === plan.actions.length} /></th>
                  <th>Action</th>
                  <th>Asset</th>
                  <th>Bucket</th>
                  <th>Weight (Cur → Tgt)</th>
                  <th>Amount</th>
                  <th>Tax</th>
                </tr>
              </thead>
              <tbody>
                {plan.actions?.map((a: any) => (
                  <tr key={a.id}>
                    <td><input type="checkbox" checked={selectedActions.includes(a.id)} onChange={e => {
                      if (e.target.checked) setSelectedActions([...selectedActions, a.id]);
                      else setSelectedActions(selectedActions.filter(id => id !== a.id));
                    }} /></td>
                    <td>
                      <span className={`badge badge-${a.action === 'SELL' ? 'danger' : a.action.includes('BUY') || a.action.includes('DEPLOY') || a.action.includes('INVEST') ? 'success' : a.action === 'REDEEM' ? 'warning' : 'secondary'}`}>
                        {a.action}
                      </span>
                    </td>
                    <td>{a.asset}</td>
                    <td>{a.bucket}</td>
                    <td className="mono">{a.current_weight}% → {a.target_weight}%</td>
                    <td className="mono">₹{a.amount}</td>
                    <td><span className={`badge badge-${a.tax === 'LTCG_LIKELY' ? 'success' : a.tax === 'STCG_LIKELY' ? 'warning' : 'secondary'}`}>{a.tax}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button className="btn-secondary" onClick={() => setPlan(null)}>Cancel</button>
            <button className="btn-primary" onClick={handleExecute}><Play size={16} style={{verticalAlign:'middle', marginRight: '6px'}}/> Execute Selected Actions</button>
          </div>
        </div>
      )}

      <div className="glass-card" style={{ padding: '24px' }}>
        <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}><History size={18}/> Rebalance History</h3>
        {history.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>No rebalancing events yet</div>
        ) : (
          <div className="history-timeline">
            {history.map((h: any, i: number) => (
               <div key={i} style={{ padding: '12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between' }}>
                 <div>
                   <div style={{ fontWeight: 700 }}>{h.plan_id}</div>
                   <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{new Date(h.timestamp || h.date).toLocaleString()} • {h.action_count} actions</div>
                 </div>
                 <div style={{ textAlign: 'right' }}>
                   <div className="mono">₹{h.total_value}</div>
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
