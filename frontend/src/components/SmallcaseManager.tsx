import { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle, RefreshCw, Layers3, LogIn, LogOut, Lock, KeyRound, PlusCircle, Plus } from 'lucide-react';
import { fetchSmallcaseInvestments, fetchAccounts, fetchSmallcaseStatus, connectSmallcaseGateway, disconnectSmallcaseGateway, addSmallcaseHolding } from '../utils/api';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Account } from '../types';
import './SmallcaseManager.css';

export function SmallcaseManager() {
  const [investments, setInvestments] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [status, setStatus] = useState<{ is_connected: boolean; gateway_user_id: string; connected_broker: string; connected_accounts_count: number }>({
    is_connected: true,
    gateway_user_id: 'sc_user_98412',
    connected_broker: 'ZERODHA',
    connected_accounts_count: 2
  });

  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [connectingBroker, setConnectingBroker] = useState<string>('ZERODHA');

  // Custom Holding Modal
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newHoldingName, setNewHoldingName] = useState<string>('');
  const [newHoldingAccount, setNewHoldingAccount] = useState<string>('');
  const [newHoldingInvested, setNewHoldingInvested] = useState<string>('');
  const [newHoldingCurrent, setNewHoldingCurrent] = useState<string>('');

  useEffect(() => {
    fetchSmallcaseStatus().then(setStatus).catch(console.error);

    fetchSmallcaseInvestments().then(res => {
      if (Array.isArray(res)) setInvestments(res);
    }).catch(console.error);

    fetchAccounts().then(accs => {
      setAccounts(accs);
      if (accs.length > 0) setNewHoldingAccount(accs[0].id);
    }).catch(console.error);
  }, []);

  const handleConnect = async (brokerName: string) => {
    try {
      const res = await connectSmallcaseGateway(brokerName);
      if (res.is_connected) {
        setStatus({
          is_connected: true,
          gateway_user_id: 'sc_user_98412',
          connected_broker: brokerName.toUpperCase(),
          connected_accounts_count: accounts.length
        });
        fetchSmallcaseInvestments().then(setInvestments);
        setShowAuthModal(false);
      }
    } catch (err) {
      console.error('Smallcase connect error:', err);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnectSmallcaseGateway();
      setStatus({
        is_connected: false,
        gateway_user_id: '',
        connected_broker: '',
        connected_accounts_count: 0
      });
      setInvestments([]);
    } catch (err) {
      console.error('Smallcase disconnect error:', err);
    }
  };

  const handleAddHoldingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHoldingName || !newHoldingInvested || !newHoldingCurrent) return;

    try {
      await addSmallcaseHolding({
        smallcase_name: newHoldingName.trim(),
        account_id: newHoldingAccount || 'zerodha_LV5439',
        invested_amount: parseFloat(newHoldingInvested),
        current_value: parseFloat(newHoldingCurrent)
      });
      fetchSmallcaseInvestments().then(setInvestments);
      setShowAddModal(false);
      setNewHoldingName('');
      setNewHoldingInvested('');
      setNewHoldingCurrent('');
    } catch (err) {
      console.error('Add holding error:', err);
    }
  };

  const totalSmallcaseInvested = investments.reduce((sum, inv) => sum + (inv.invested_amount || 0), 0);
  const totalSmallcaseValue = investments.reduce((sum, inv) => sum + (inv.current_value || 0), 0);
  const totalSmallcasePnl = investments.reduce((sum, inv) => sum + (inv.pnl || 0), 0);
  const smallcasePnlPct = totalSmallcaseInvested > 0 ? (totalSmallcasePnl / totalSmallcaseInvested) * 100 : 0;

  return (
    <div className="smallcase-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Smallcase Authentication Banner */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderLeft: `4px solid ${status.is_connected ? 'var(--profit-green)' : 'var(--loss-red)'}`, background: 'rgba(255,255,255,0.02)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: status.is_connected ? 'rgba(0, 245, 212, 0.15)' : 'rgba(255, 42, 109, 0.15)', padding: '8px', borderRadius: '8px', color: status.is_connected ? 'var(--profit-green)' : 'var(--loss-red)' }}>
            {status.is_connected ? <CheckCircle size={20} /> : <Lock size={20} />}
          </div>
          <div>
            <div style={{ fontWeight: '800', fontSize: '14px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Smallcase Gateway Status: 
              <span className={`badge ${status.is_connected ? 'badge-success' : 'badge-danger'}`}>
                {status.is_connected ? `CONNECTED (${status.connected_broker} SSO)` : 'NOT LOGGED IN'}
              </span>
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {status.is_connected 
                ? `User ID: ${status.gateway_user_id} | Authenticated Vault Accounts: ${status.connected_accounts_count}`
                : 'Connect your broker account (Zerodha Kite or Upstox) to sync Smallcase holdings.'}
            </div>
          </div>
        </div>

        <div>
          {status.is_connected ? (
            <button
              className="btn-secondary"
              onClick={handleDisconnect}
              style={{ padding: '6px 14px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <LogOut size={14} /> Disconnect Gateway
            </button>
          ) : (
            <button
              className="btn-primary"
              onClick={() => setShowAuthModal(true)}
              style={{ padding: '8px 16px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <LogIn size={14} /> Connect Smallcase Gateway →
            </button>
          )}
        </div>
      </div>

      {/* Smallcase Gateway Header Bar */}
      <div className="glass-card stat-card-amber" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: 'rgba(255, 159, 28, 0.15)', padding: '12px', borderRadius: '12px', color: 'var(--accent-amber)' }}>
            <Layers3 size={28} />
          </div>
          <div>
            <span className="section-tag">[ SMALLCASE_PORTFOLIO_HUB ]</span>
            <h2 className="section-title">Active Smallcase Account Holdings</h2>
          </div>
        </div>

        <div className="mono" style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>TOTAL SMALLCASE VALUE</div>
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

      {/* Action Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={18} color="var(--accent-cyan)" />
          <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--text-primary)' }}>
            Connected Smallcase Accounts ({investments.length})
          </h3>
        </div>

        {status.is_connected && (
          <button
            className="btn-primary"
            onClick={() => setShowAddModal(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '8px 14px' }}
          >
            <Plus size={16} /> Link / Add Smallcase Portfolio
          </button>
        )}
      </div>

      {/* Active Smallcase Holdings Table */}
      <div className="glass-card">
        {!status.is_connected ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
            <Lock size={40} color="var(--loss-red)" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>Smallcase Gateway Logged Out</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Connect your Zerodha Kite or Upstox account to sync active Smallcase folios and positions.</p>
            <button className="btn-primary" onClick={() => setShowAuthModal(true)}>
              <LogIn size={16} /> Authenticate Smallcase Gateway Now
            </button>
          </div>
        ) : investments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
            <Layers3 size={40} color="var(--accent-amber)" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>No Active Smallcase Portfolios Found</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Link an existing Smallcase portfolio or connect Zerodha to view active positions.</p>
            <button className="btn-primary" onClick={() => setShowAddModal(true)}>
              <Plus size={16} /> Link Smallcase Portfolio Now
            </button>
          </div>
        ) : (
          <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Smallcase Theme</th>
                <th>Account Vault</th>
                <th>Invested Amount</th>
                <th>Current Value</th>
                <th>P&L Returns</th>
                <th>Rebalance Status</th>
              </tr>
            </thead>
            <tbody>
              {investments.map((inv, i) => (
                <tr key={i}>
                  <td>
                    <strong style={{ color: 'var(--text-primary)', fontSize: '15px' }}>{inv.smallcase_name}</strong>
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                    {inv.account_label || inv.account_id}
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
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Custom Smallcase Holding Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">[ SMALLCASE_PORTFOLIO_LINK ]</span>
                <h3 style={{ fontSize: '20px', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <PlusCircle size={20} color="var(--accent-amber)" /> Link Existing Smallcase Portfolio
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setShowAddModal(false)}>✕</button>
            </div>

            <form onSubmit={handleAddHoldingSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  SMALLCASE THEME NAME:
                </label>
                <input
                  type="text"
                  placeholder="e.g. All Weather Investing, Speciality Chemicals"
                  value={newHoldingName}
                  onChange={e => setNewHoldingName(e.target.value)}
                  required
                  style={{ width: '100%', padding: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid var(--glass-border)', color: '#fff', borderRadius: '8px' }}
                />
              </div>

              <div>
                <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  SELECT LINKED BROKER ACCOUNT:
                </label>
                <select
                  value={newHoldingAccount}
                  onChange={e => setNewHoldingAccount(e.target.value)}
                  style={{ width: '100%', padding: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid var(--glass-border)', color: '#fff', borderRadius: '8px' }}
                >
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>
                      {acc.label} ({acc.broker.toUpperCase()} - {acc.userId})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                    TOTAL INVESTED (₹):
                  </label>
                  <input
                    type="number"
                    placeholder="100000"
                    value={newHoldingInvested}
                    onChange={e => setNewHoldingInvested(e.target.value)}
                    required
                    style={{ width: '100%', padding: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid var(--glass-border)', color: '#fff', borderRadius: '8px' }}
                  />
                </div>

                <div>
                  <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                    CURRENT VALUE (₹):
                  </label>
                  <input
                    type="number"
                    placeholder="125000"
                    value={newHoldingCurrent}
                    onChange={e => setNewHoldingCurrent(e.target.value)}
                    required
                    style={{ width: '100%', padding: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid var(--glass-border)', color: '#fff', borderRadius: '8px' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%', padding: '12px', fontSize: '14px', marginTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Plus size={16} /> Link Smallcase Portfolio Now
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Smallcase Gateway Login Modal */}
      {showAuthModal && (
        <div className="modal-overlay" onClick={() => setShowAuthModal(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">[ SMALLCASE_SSO_CONNECT ]</span>
                <h3 style={{ fontSize: '20px', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <KeyRound size={20} color="var(--accent-amber)" /> Connect Smallcase Gateway
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setShowAuthModal(false)}>✕</button>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '20px' }}>
              Select your primary broker authentication gateway to connect your Smallcase account and enable multi-vault portfolio sync:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
              <div 
                className={`glass-card ${connectingBroker === 'ZERODHA' ? 'stat-card-cyan' : ''}`}
                onClick={() => setConnectingBroker('ZERODHA')}
                style={{ padding: '14px', cursor: 'pointer', border: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>Zerodha Kite Connect SSO</div>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Authenticates via Zerodha Family Vault (LV5439)</div>
                </div>
                <span className="badge badge-zerodha">ZERODHA</span>
              </div>

              <div 
                className={`glass-card ${connectingBroker === 'UPSTOX' ? 'stat-card-cyan' : ''}`}
                onClick={() => setConnectingBroker('UPSTOX')}
                style={{ padding: '14px', cursor: 'pointer', border: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>Upstox OAuth Connect SSO</div>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Authenticates via Upstox Active Vault (20492)</div>
                </div>
                <span className="badge badge-upstox">UPSTOX</span>
              </div>
            </div>

            <button
              className="btn-primary"
              onClick={() => handleConnect(connectingBroker)}
              style={{ width: '100%', padding: '14px', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <LogIn size={18} /> Authenticate {connectingBroker} Gateway Session
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
