import { useState, useEffect } from 'react';
import { Layers, ShieldCheck, Zap, ArrowUpRight, CheckCircle, RefreshCw, Layers3 } from 'lucide-react';
import { fetchSmallcaseBaskets, fetchSmallcaseInvestments, executeSmallcaseBasket, fetchAccounts } from '../utils/api';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Account } from '../types';
import './SmallcaseManager.css';

export function SmallcaseManager() {
  const [baskets, setBaskets] = useState<any[]>([]);
  const [investments, setInvestments] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedBasket, setSelectedBasket] = useState<any | null>(null);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [multiplier, setMultiplier] = useState<number>(1);
  const [executing, setExecuting] = useState<boolean>(false);
  const [executionMessage, setExecutionMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'baskets' | 'holdings'>('baskets');

  useEffect(() => {
    fetchSmallcaseBaskets().then(setBaskets).catch(console.error);
    fetchSmallcaseInvestments().then(setInvestments).catch(console.error);
    fetchAccounts().then(accs => {
      setAccounts(accs);
      setSelectedAccounts(accs.map(a => a.id));
    }).catch(console.error);
  }, []);

  const handleExecute = async () => {
    if (!selectedBasket || selectedAccounts.length === 0) return;
    setExecuting(true);
    setExecutionMessage(null);

    try {
      const res = await executeSmallcaseBasket({
        smallcase_id: selectedBasket.id,
        account_ids: selectedAccounts,
        multiplier
      });
      setExecutionMessage(res.message);
      fetchSmallcaseInvestments().then(setInvestments);
      setTimeout(() => {
        setSelectedBasket(null);
        setExecuting(false);
      }, 2000);
    } catch (err: any) {
      setExecutionMessage(`Execution Error: ${err.message || err}`);
      setExecuting(false);
    }
  };

  const totalSmallcaseInvested = investments.reduce((sum, inv) => sum + (inv.invested_amount || 0), 0);
  const totalSmallcaseValue = investments.reduce((sum, inv) => sum + (inv.current_value || 0), 0);
  const totalSmallcasePnl = investments.reduce((sum, inv) => sum + (inv.pnl || 0), 0);
  const smallcasePnlPct = totalSmallcaseInvested > 0 ? (totalSmallcasePnl / totalSmallcaseInvested) * 100 : 0;

  return (
    <div className="smallcase-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Smallcase Gateway Header Bar */}
      <div className="glass-card stat-card-amber" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: 'rgba(255, 159, 28, 0.15)', padding: '12px', borderRadius: '12px', color: 'var(--accent-amber)' }}>
            <Layers3 size={28} />
          </div>
          <div>
            <span className="section-tag">[ SMALLCASE_GATEWAY_V2 ]</span>
            <h2 className="section-title">Thematic Smallcase Baskets & Portfolio Gateway</h2>
          </div>
        </div>

        <div className="mono" style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>SMALLCASE VALUE</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
              {formatCurrency(totalSmallcaseValue)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>TOTAL YIELD P&L</div>
            <div className={getPnlClass(totalSmallcasePnl)} style={{ fontSize: '18px', fontWeight: '800' }}>
              {formatCurrency(totalSmallcasePnl)} ({formatPercent(smallcasePnlPct)})
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div style={{ display: 'flex', gap: '12px' }}>
        <button
          className={activeTab === 'baskets' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('baskets')}
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Layers size={16} /> Explore Smallcases ({baskets.length})
        </button>
        <button
          className={activeTab === 'holdings' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('holdings')}
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <ShieldCheck size={16} /> Active Smallcase Holdings ({investments.length})
        </button>
      </div>

      {/* Tab 1: Explore Baskets Catalog */}
      {activeTab === 'baskets' && (
        <div className="grid grid-cols-3">
          {baskets.map(basket => (
            <div key={basket.id} className="glass-card smallcase-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <span className="badge badge-zerodha" style={{ fontSize: '10px' }}>
                    {basket.publisher}
                  </span>
                  <span className={`badge ${basket.risk_level === 'Low' ? 'badge-success' : basket.risk_level === 'Medium' ? 'badge-warning' : 'badge-danger'}`}>
                    {basket.risk_level.toUpperCase()} RISK
                  </span>
                </div>

                <h3 style={{ fontSize: '18px', fontWeight: '800', margin: '4px 0 6px 0', color: 'var(--text-primary)' }}>
                  {basket.name}
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.4, minHeight: '36px' }}>
                  {basket.description}
                </p>
              </div>

              {/* Stats Bar */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>3Y CAGR YIELD</div>
                  <div className="mono profit" style={{ fontSize: '16px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <ArrowUpRight size={14} /> +{basket.cagr_3y}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>MIN INVESTMENT</div>
                  <div className="mono" style={{ fontSize: '16px', fontWeight: '800', color: 'var(--accent-amber)' }}>
                    {formatCurrency(basket.min_investment)}
                  </div>
                </div>
              </div>

              {/* Constituents Stock List Preview */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>
                  Constituent Basket ({basket.constituents.length} stocks):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {basket.constituents.map((item: any) => (
                    <span key={item.symbol} className="mono" style={{ fontSize: '10px', background: 'rgba(255,255,255,0.05)', padding: '3px 8px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}>
                      {item.symbol} ({item.weight_pct}%)
                    </span>
                  ))}
                </div>
              </div>

              {/* Execution Button */}
              <button
                className="btn-primary"
                onClick={() => setSelectedBasket(basket)}
                style={{ width: '100%', marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Zap size={16} /> Invest in {basket.name} →
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Active Smallcase Holdings */}
      {activeTab === 'holdings' && (
        <div className="glass-card">
          <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Smallcase Theme</th>
                <th>Account Vault</th>
                <th>Invested Amount</th>
                <th>Current Value</th>
                <th>P&L Returns</th>
                <th>Rebalance Status</th>
                <th>Last Invested</th>
              </tr>
            </thead>
            <tbody>
              {investments.map((inv, i) => (
                <tr key={i}>
                  <td>
                    <strong style={{ color: 'var(--text-primary)' }}>{inv.smallcase_name}</strong>
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                    {inv.account_id}
                  </td>
                  <td className="mono">{formatCurrency(inv.invested_amount)}</td>
                  <td className="mono" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                    {formatCurrency(inv.current_value)}
                  </td>
                  <td className={`mono ${getPnlClass(inv.pnl)}`} style={{ fontWeight: '700' }}>
                    {formatCurrency(inv.pnl)} ({formatPercent(inv.pnl_pct)})
                  </td>
                  <td>
                    {inv.rebalance_available ? (
                      <span className="badge badge-warning" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <RefreshCw size={10} className="spin-slow" /> Rebalance Ready
                      </span>
                    ) : (
                      <span className="badge badge-success" style={{ fontSize: '10px' }}>
                        Balanced
                      </span>
                    )}
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {inv.last_invested_date}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Smallcase Execution Modal Overlay */}
      {selectedBasket && (
        <div className="modal-overlay" onClick={() => setSelectedBasket(null)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">[ SMALLCASE_BASKET_DISPATCH ]</span>
                <h3 style={{ fontSize: '20px', fontWeight: '800', margin: 0 }}>
                  Invest in {selectedBasket.name}
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setSelectedBasket(null)}>✕</button>
            </div>

            {executionMessage ? (
              <div style={{ textAlign: 'center', padding: '24px' }}>
                <CheckCircle size={48} color="var(--profit-green)" style={{ marginBottom: '12px' }} />
                <p className="mono" style={{ fontSize: '14px', color: 'var(--profit-green)', fontWeight: '700' }}>
                  {executionMessage}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    SELECT FAMILY TARGET ACCOUNTS:
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {accounts.map(acc => (
                      <label key={acc.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={selectedAccounts.includes(acc.id)}
                          onChange={e => {
                            if (e.target.checked) setSelectedAccounts([...selectedAccounts, acc.id]);
                            else setSelectedAccounts(selectedAccounts.filter(id => id !== acc.id));
                          }}
                        />
                        <span><strong>{acc.label}</strong> ({acc.broker.toUpperCase()} - {acc.userId})</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                    BASKET MULTIPLIER (UNITS):
                  </label>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {[1, 2, 3, 5].map(m => (
                      <button
                        key={m}
                        className={multiplier === m ? 'btn-primary' : 'btn-secondary'}
                        onClick={() => setMultiplier(m)}
                        style={{ flex: 1, padding: '8px' }}
                      >
                        {m}x Basket
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ background: 'rgba(255, 159, 28, 0.08)', padding: '14px', borderRadius: '8px', border: '1px solid var(--accent-amber)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                    <span>Estimated Capital Per Account:</span>
                    <strong className="mono" style={{ color: 'var(--accent-amber)' }}>
                      {formatCurrency(selectedBasket.min_investment * multiplier)}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginTop: '6px' }}>
                    <span>Total Family Outlay ({selectedAccounts.length} Accounts):</span>
                    <strong className="mono" style={{ color: 'var(--profit-green)', fontSize: '15px' }}>
                      {formatCurrency(selectedBasket.min_investment * multiplier * selectedAccounts.length)}
                    </strong>
                  </div>
                </div>

                <button
                  className="btn-primary"
                  onClick={handleExecute}
                  disabled={executing || selectedAccounts.length === 0}
                  style={{ padding: '14px', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <Zap size={18} /> {executing ? 'Executing Orders...' : `Execute ${selectedBasket.name} Basket Now`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
