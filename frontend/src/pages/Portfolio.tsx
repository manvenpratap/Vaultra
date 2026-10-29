import React, { useState, useEffect } from 'react';
import { PortfolioTable } from '../components/PortfolioTable';
import { QuickTradeDrawer } from '../components/QuickTradeDrawer';
import { AssetAllocationDonutChart } from '../components/AssetAllocationDonutChart';
import { SectorDistributionChart } from '../components/SectorDistributionChart';
import { AccountComparisonChart } from '../components/AccountComparisonChart';
import { SmallcaseManager } from '../components/SmallcaseManager';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { fetchHoldings, fetchMFHoldings, fetchPositions, fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchSips, fetchOpenOrders } from '../utils/api';
import { Holding, MFHolding, Position, PortfolioSummary, Account, SIPItem, OpenOrder } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Layers, Activity, PieChart, BarChart3, UserCheck, Layers3, Calendar, Clock, Plus, RefreshCw, X, Play, Pause, AlignJustify, LayoutList, GanttChart, User, Globe } from 'lucide-react';
import { placeMFOrder, placeMFSIP, cancelMFSIP, modifyMFSIP } from '../utils/api';

export function Portfolio() {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
  } = usePortfolioScope();

  const [mfModalState, setMfModalState] = useState<{ isOpen: boolean; mode: 'buy' | 'redeem' | 'sip'; symbol?: string; accountId?: string } | null>(null);
  const [tradeModal, setTradeModal] = useState<{ isOpen: boolean; symbol: string; side: 'BUY' | 'SELL'; price: number }>({ isOpen: false, symbol: 'NIFTY 50', side: 'BUY', price: 0 });
  const [mfForm, setMfForm] = useState({ symbol: '', amount: 1000, qty: 0, type: 'amount', freq: 'monthly', date: 1, accountId: '' });
  const [mfLoading, setMfLoading] = useState(false);

  const handleMfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfLoading(true);
    try {
      if (mfModalState?.mode === 'sip') {
        await placeMFSIP({
          account_id: mfForm.accountId,
          tradingsymbol: mfForm.symbol.toUpperCase(),
          amount: mfForm.amount,
          frequency: mfForm.freq,
          instalment_day: mfForm.date
        });
        alert('SIP Placed Successfully');
      } else {
        await placeMFOrder({
          account_id: mfForm.accountId,
          tradingsymbol: mfForm.symbol.toUpperCase(),
          transaction_type: mfModalState?.mode === 'buy' ? 'BUY' : 'SELL',
          ...(mfForm.type === 'amount' ? { amount: mfForm.amount } : { quantity: mfForm.qty })
        });
        alert(`Mutual Fund ${mfModalState?.mode === 'buy' ? 'Buy' : 'Redeem'} Order Placed Successfully`);
      }
      setMfModalState(null);
    } catch (err: any) {
      alert(err.message || 'Action failed');
    } finally {
      setMfLoading(false);
    }
  };

  const handleCancelSip = async (sipId: string, accId: string) => {
    if (!confirm('Are you sure you want to cancel this SIP?')) return;
    try {
      await cancelMFSIP(sipId, accId);
      alert('SIP Cancelled');
    } catch(err:any) {
      alert(err.message);
    }
  };

  const handlePauseSip = async (sipId: string, accId: string, currentStatus: string) => {
    try {
      await modifyMFSIP({ account_id: accId, sip_id: sipId, status: currentStatus === 'ACTIVE' ? 'paused' : 'active' });
      alert(`SIP ${currentStatus === 'ACTIVE' ? 'Paused' : 'Resumed'}`);
    } catch(err:any) {
      alert(err.message);
    }
  };
  const [activeTab, setActiveTab] = useState<'holdings' | 'mf' | 'sips' | 'positions' | 'open_orders' | 'smallcase' | 'analyzer'>('holdings');
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>('default');
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mfHoldings, setMfHoldings] = useState<MFHolding[]>([]);
  const [sips, setSips] = useState<SIPItem[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any>(null);

  useEffect(() => {
    fetchPortfolioAnalyzer().then(setAnalyzerData).catch(err => console.warn('[Portfolio] Analyzer notice:', err?.message || err));
  }, []);

  useEffect(() => {
    Promise.all([
      fetchHoldings(selectedAccountId).then(setHoldings),
      fetchMFHoldings(selectedAccountId).then(setMfHoldings),
      fetchSips(selectedAccountId).then(setSips),
      fetchPositions(selectedAccountId).then(setPositions),
      fetchOpenOrders(selectedAccountId).then(setOpenOrders),
      fetchPortfolioSummary(selectedAccountId).then(setSummary),
    ]).catch(err => console.warn('[Portfolio] Data load notice:', err?.message || err));
  }, [selectedAccountId]);

  const totalMfInvested = mfHoldings.reduce((sum, m) => sum + (m.invested_amount || m.investedAmount || 0), 0);
  const totalMfValue = mfHoldings.reduce((sum, m) => sum + (m.current_value || m.currentValue || 0), 0);
  const totalMfPnl = mfHoldings.reduce((sum, m) => sum + (m.pnl || 0), 0);
  const mfPnlPct = totalMfInvested > 0 ? (totalMfPnl / totalMfInvested) * 100 : 0;

  const totalSipCommitment = sips.reduce((sum, s) => sum + (s.status === 'ACTIVE' ? (s.installment_amount || s.installmentAmount || 0) : 0), 0);

  const selectedAccountLabel = scope === 'consolidated' 
    ? 'CONSOLIDATED (ALL FAMILY ACCOUNTS)' 
    : activeAccount ? `${activeAccount.label} (${activeAccount.broker.toUpperCase()} - ${activeAccount.userId})` : selectedAccountId;

  const mfByAccount = mfHoldings.reduce((acc: Record<string, any[]>, mf) => {
    const key = mf.account_id || mf.accountId || 'default';
    if (!acc[key]) acc[key] = [];
    acc[key].push(mf);
    return acc;
  }, {});

  const sipsByAccount = sips.reduce((acc: Record<string, SIPItem[]>, s) => {
    const key = s.account_id || (s as any).accountId || 'default';
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});

  const openOrdersByAccount = openOrders.reduce((acc: Record<string, OpenOrder[]>, o: OpenOrder) => {
    const key = o.account_id || (o as any).accountId || (o as any).broker || 'default';
    if (!acc[key]) acc[key] = [];
    acc[key].push(o);
    return acc;
  }, {});

  const accountLabel = (accId: string) => {
    const found = accounts.find((a: Account) => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found ? `${found.label} · ${found.broker.toUpperCase()} · ${found.userId}` : accId;
  };

  return (
    <div className="page-container">
      {/* Scope Indicator Banner (Desktop only — mobile shows scope in sticky top bar) */}
      <div className="desktop-only-banner">
        <ScopeIndicatorBanner />
      </div>

      <div className="glass-card portfolio-scope-header-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', marginBottom: '16px' }}>
        <div>
          <span className="section-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            {scope === 'consolidated' ? <><Globe size={12} /> Family Asset Base</> : <><User size={12} /> Single Account Vault</>}
          </span>
          <h2 className="section-title">
            {selectedAccountLabel}
          </h2>
        </div>

        <div className="desktop-only-scope-select" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>SCOPE SELECTOR:</label>
          <select
            value={selectedAccountId}
            onChange={e => {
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
            <option value="ALL">CONSOLIDATED (ALL FAMILY VAULTS)</option>
            {accounts.map(acc => {
              const accId = acc.id || (acc as any).account_id || acc.userId;
              return (
                <option key={accId} value={accId}>
                  {acc.label} ({acc.broker.toUpperCase()} - {acc.userId})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Portfolio Summary Header Bar — Responsive 4-col desktop, 2x2 grid mobile */}
      <div className="glass-card stat-card-cyan portfolio-summary-bar">
        <div className="summary-stat-cell">
          <div className="summary-stat-label">CONSOLIDATED VALUE</div>
          <div className="mono summary-stat-value" style={{ color: 'var(--text-primary)' }}>
            {formatCurrency(summary?.totalValue)}
          </div>
        </div>
        <div className="summary-stat-cell">
          <div className="summary-stat-label">AGGREGATED P&amp;L</div>
          <div className={`mono summary-stat-value ${getPnlClass(summary?.totalPnl)}`}>
            {formatCurrency(summary?.totalPnl)}
          </div>
        </div>
        <div className="summary-stat-cell">
          <div className="summary-stat-label">EQUITY STOCKS ({holdings.length})</div>
          <div className="mono summary-stat-value" style={{ color: 'var(--accent-amber)' }}>
            {formatCurrency(holdings.reduce((s, h) => s + (h.qty * h.currentPrice), 0))}
          </div>
        </div>
        <div className="summary-stat-cell">
          <div className="summary-stat-label">MUTUAL FUNDS ({mfHoldings.length})</div>
          <div className="mono summary-stat-value" style={{ color: 'var(--accent-lime)' }}>
            {formatCurrency(totalMfValue)}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mobile-scroll-tabs" style={{ gap: '10px', marginBottom: '4px' }}>
        <button 
          className={activeTab === 'holdings' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('holdings')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Layers size={16} /> Equity Holdings ({holdings.length})
        </button>
        <button 
          className={activeTab === 'mf' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('mf')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <PieChart size={16} /> Mutual Funds ({mfHoldings.length})
        </button>
        <button 
          className={activeTab === 'sips' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('sips')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Calendar size={16} color="var(--accent-cyan)" /> Active SIPs ({sips.length})
        </button>
        <button 
          className={activeTab === 'positions' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('positions')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Activity size={16} /> Open Positions ({positions.length})
        </button>
        <button 
          className={activeTab === 'open_orders' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('open_orders')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Clock size={16} color="var(--accent-amber)" /> Open Orders ({openOrders.length})
        </button>
        <button 
          className={activeTab === 'smallcase' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('smallcase')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <Layers3 size={16} color="var(--accent-amber)" /> Smallcase Baskets
        </button>
        <button 
          className={activeTab === 'analyzer' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('analyzer')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <BarChart3 size={16} color="var(--accent-amber)" /> Visual Charts & Family Analyzer
        </button>
      </div>

      {/* Tab 1: Equity Holdings */}
      {activeTab === 'holdings' && (
        <PortfolioTable 
          data={holdings} 
          type="holdings" 
          accounts={accounts} 
          selectedAccountId={selectedAccountId} 
          onQuickTrade={(sym, side, px) => setTradeModal({ isOpen: true, symbol: sym, side: side || 'BUY', price: px || 0 })}
        />
      )}

      {/* Tab 2: Mutual Funds */}
      {activeTab === 'mf' && (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">Mutual Funds Portfolio</span>
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                Consolidated Mutual Fund Folios
                <button className="btn-primary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => { setMfModalState({ isOpen: true, mode: 'buy' }); setMfForm(prev => ({...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || ''})); }}>
                  <Plus size={14} /> Invest
                </button>
                <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => { setMfModalState({ isOpen: true, mode: 'sip' }); setMfForm(prev => ({...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || ''})); }}>
                  <RefreshCw size={14} /> New SIP
                </button>
              </h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
              <div className="mono" style={{ fontSize: '13px', display: 'flex', gap: '16px' }}>
                <span>Invested: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(totalMfInvested)}</strong></span>
                <span>Value: <strong style={{ color: 'var(--accent-lime)' }}>{formatCurrency(totalMfValue)}</strong></span>
                <span>P&L: <strong className={getPnlClass(totalMfPnl)}>{formatCurrency(totalMfPnl)} ({formatPercent(mfPnlPct)})</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '20px', padding: '2px' }}>
                <button className={`density-btn ${density === 'compact' ? 'active' : ''}`} onClick={() => setDensity('compact')} title="Compact" style={{ borderRadius: '18px 0 0 18px', padding: '4px 10px', border: 'none', background: density === 'compact' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'compact' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <AlignJustify size={14} />
                </button>
                <button className={`density-btn ${density === 'default' ? 'active' : ''}`} onClick={() => setDensity('default')} title="Default" style={{ padding: '4px 10px', border: 'none', background: density === 'default' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'default' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <LayoutList size={14} />
                </button>
                <button className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} onClick={() => setDensity('comfortable')} title="Comfortable" style={{ borderRadius: '0 18px 18px 0', padding: '4px 10px', border: 'none', background: density === 'comfortable' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'comfortable' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <GanttChart size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
              <thead>
                <tr>
                  <th>Mutual Fund Scheme</th>
                  <th>Folio No.</th>
                  <th>Units</th>
                  <th>Avg NAV</th>
                  <th>Current NAV</th>
                  <th>Invested</th>
                  <th>Current Value</th>
                  <th>P&L</th>
                </tr>
              </thead>
              <tbody>
                {mfHoldings.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                      No Mutual Fund positions found for {selectedAccountLabel}.
                    </td>
                  </tr>
                ) : (
                  Object.entries(mfByAccount).map(([accId, items]) => {
                    const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav)), 0);
                    const acctValue = items.reduce((sum, mf) => sum + (mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav)), 0);
                    const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                    const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                    return (
                      <React.Fragment key={accId}>
                        <tr>
                          <td colSpan={8} style={{
                            background: 'rgba(255,159,28,0.06)',
                            borderTop: '1px solid rgba(255,159,28,0.2)',
                            borderBottom: '1px solid rgba(255,159,28,0.1)',
                            padding: '8px 20px',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: 'var(--accent-amber)',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                          }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <User size={12} />
                              <span>{accountLabel(accId)} &nbsp;·&nbsp; {items.length} schemes</span>
                            </div>
                          </td>
                        </tr>
                        {items.map((mf, i) => {
                          const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav);
                          const curVal = mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav);
                          const pnl = mf.pnl;
                          const pnlPct = mf.pnl_pct || mf.pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                          return (
                            <tr key={`${accId}-${i}`}>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                                    {mf.fund_name || mf.fundName}
                                  </strong>
                                  {(mf.tradingsymbol || mf.symbol || mf.isin) && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span className="mono" style={{ fontSize: '10.5px', color: 'var(--accent-amber)', background: 'rgba(255, 159, 28, 0.08)', padding: '1px 6px', borderRadius: '4px', border: '1px solid rgba(255, 159, 28, 0.2)' }}>
                                        {mf.tradingsymbol || mf.symbol || mf.isin}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                                {mf.folio}
                              </td>
                              <td className="mono">{mf.quantity.toFixed(3)}</td>
                              <td className="mono">{formatCurrency(mf.average_nav || mf.averageNav)}</td>
                              <td className="mono">{formatCurrency(mf.last_nav || mf.lastNav)}</td>
                              <td className="mono">{formatCurrency(inv)}</td>
                              <td className="mono" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(curVal)}</td>
                              <td className={`mono ${getPnlClass(pnl)}`} style={{ fontWeight: '700' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                                  <span>{formatCurrency(pnl)} ({formatPercent(pnlPct)})</span>
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '2px 6px', fontSize: '10px', color: 'var(--accent-rose)', borderColor: 'var(--accent-rose)' }}
                                    onClick={() => {
                                      setMfForm(prev => ({ ...prev, symbol: mf.fund_name || mf.fundName || '', accountId: mf.account_id || selectedAccountId }));
                                      setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.fund_name || mf.fundName, accountId: mf.account_id || selectedAccountId });
                                    }}
                                  >
                                    Redeem
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        <tr style={{ background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                          <td colSpan={5} style={{ padding: '6px 20px', fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right' }}>Account Subtotal</td>
                          <td className="mono" style={{ fontWeight: 700, fontSize: '12px' }}>{formatCurrency(acctInvested)}</td>
                          <td className="mono" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-primary)' }}>{formatCurrency(acctValue)}</td>
                          <td className={`mono ${getPnlClass(acctPnl)}`} style={{ fontWeight: 700, fontSize: '12px' }}>{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})</td>
                        </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density Mutual Fund Cards View (Zero Sideways Scroll) */}
          <div className="mobile-cards-view">
            {mfHoldings.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                No Mutual Fund positions found for {selectedAccountLabel}.
              </div>
            ) : (
              Object.entries(mfByAccount).map(([accId, items]) => {
                const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav)), 0);
                const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                return (
                  <div key={accId} className="mobile-account-group">
                    <div className="mobile-account-group-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={13} color="var(--accent-amber)" />
                        <span className="mobile-account-title">{accountLabel(accId)}</span>
                      </div>
                      <span className={`mobile-account-pnl mono ${getPnlClass(acctPnl)}`}>
                        {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                      </span>
                    </div>

                    <div className="mobile-cards-list">
                      {items.map((mf, i) => {
                        const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav);
                        const curVal = mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav);
                        const pnl = mf.pnl;
                        const pnlPct = mf.pnl_pct || mf.pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                        return (
                          <div key={`${accId}-${i}`} className="mobile-holding-card">
                            <div className="mobile-card-row-top">
                              <div className="mobile-card-symbol-block">
                                <span className="mobile-card-symbol" style={{ fontSize: '13.5px' }}>{mf.fund_name || mf.fundName}</span>
                              </div>
                            </div>
                            {(mf.folio_number || mf.folioNumber || mf.tradingsymbol || mf.isin) && (
                              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                Folio: <span className="mono">{mf.folio_number || mf.folioNumber || '-'}</span> · <span className="mono" style={{ color: 'var(--accent-amber)' }}>{mf.tradingsymbol || mf.isin || ''}</span>
                              </div>
                            )}

                            <div className="mobile-card-metrics-grid">
                              <div>
                                <span className="card-metric-label">Units &amp; NAV</span>
                                <div className="card-metric-value mono">{(mf.quantity || mf.units || 0).toFixed(3)} @ ₹{(mf.average_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current NAV</span>
                                <div className="card-metric-value mono">₹{(mf.last_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Invested</span>
                                <div className="card-metric-value mono">{formatCurrency(inv)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current Value</span>
                                <div className="card-metric-value mono">{formatCurrency(curVal)}</div>
                              </div>
                            </div>

                            <div className="mobile-card-footer">
                              <span className={`mono bold ${getPnlClass(pnl)}`} style={{ fontSize: '12px' }}>
                                P&amp;L: {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                              </span>
                              <div className="mobile-card-actions">
                                <button
                                  type="button"
                                  className="mobile-action-btn buy"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'buy', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  INVEST
                                </button>
                                <button
                                  type="button"
                                  className="mobile-action-btn sell"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  REDEEM
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Systematic Investment Plans (SIPs) */}
      {activeTab === 'sips' && (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">SIP Automation Hub</span>
              <h3 className="section-title">Active Systematic Investment Plans (SIPs)</h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
              <div className="mono" style={{ fontSize: '13px', display: 'flex', gap: '16px' }}>
                <span>Active SIPs: <strong style={{ color: 'var(--accent-cyan)' }}>{sips.filter(s => s.status === 'ACTIVE').length}</strong></span>
                <span>Monthly Commitment: <strong style={{ color: 'var(--accent-amber)' }}>{formatCurrency(totalSipCommitment)}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '20px', padding: '2px' }}>
                <button className={`density-btn ${density === 'compact' ? 'active' : ''}`} onClick={() => setDensity('compact')} title="Compact" style={{ borderRadius: '18px 0 0 18px', padding: '4px 10px', border: 'none', background: density === 'compact' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'compact' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <AlignJustify size={14} />
                </button>
                <button className={`density-btn ${density === 'default' ? 'active' : ''}`} onClick={() => setDensity('default')} title="Default" style={{ padding: '4px 10px', border: 'none', background: density === 'default' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'default' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <LayoutList size={14} />
                </button>
                <button className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} onClick={() => setDensity('comfortable')} title="Comfortable" style={{ borderRadius: '0 18px 18px 0', padding: '4px 10px', border: 'none', background: density === 'comfortable' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'comfortable' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <GanttChart size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
            <thead>
              <tr>
                <th>Mutual Fund Scheme</th>
                <th>Monthly Installment</th>
                <th>Frequency</th>
                <th>Next Trigger Date</th>
                <th>Installments Done</th>
                <th>Status</th>
                <th>Account Vault</th>
              </tr>
            </thead>
            <tbody>
              {sips.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    No active SIP commitments found for {selectedAccountLabel}.
                  </td>
                </tr>
              ) : (
                Object.entries(sipsByAccount).map(([accId, items]) => {
                  const acctMonthlyTotal = items.reduce((sum, s) => sum + (s.status === 'ACTIVE' ? (s.installment_amount || s.installmentAmount || 0) : 0), 0);

                  return (
                    <React.Fragment key={accId}>
                      {/* Account Section Header */}
                      <tr>
                        <td colSpan={7} style={{
                          background: 'rgba(255,159,28,0.06)',
                          borderTop: '1px solid rgba(255,159,28,0.2)',
                          borderBottom: '1px solid rgba(255,159,28,0.1)',
                          padding: '8px 20px',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--accent-amber)',
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                        }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <User size={12} />
                            <span>{accountLabel(accId)} &nbsp;·&nbsp; {items.length} SIP commitments</span>
                          </div>
                        </td>
                      </tr>

                      {items.map((sip, i) => {
                        const amt = sip.installment_amount || sip.installmentAmount || 0;
                        const fund = sip.fund_name || sip.fundName;
                        const date = sip.next_trigger_date || sip.nextTriggerDate;
                        const inst = sip.completed_installments || sip.completedInstallments || 0;

                        return (
                          <tr key={sip.sip_id || i}>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{fund}</strong>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  {(sip.tradingsymbol || sip.symbol) && (
                                    <span className="mono" style={{ fontSize: '10px', color: 'var(--accent-amber)', background: 'rgba(255, 159, 28, 0.08)', padding: '1px 5px', borderRadius: '4px', border: '1px solid rgba(255, 159, 28, 0.2)' }}>
                                      {sip.tradingsymbol || sip.symbol}
                                    </span>
                                  )}
                                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>ID: {sip.sip_id}</span>
                                </div>
                              </div>
                            </td>
                            <td className="mono" style={{ fontWeight: '800', color: 'var(--accent-amber)' }}>
                              {formatCurrency(amt)}
                            </td>
                            <td className="mono">{sip.frequency}</td>
                            <td className="mono" style={{ color: 'var(--accent-cyan)' }}>{date}</td>
                            <td className="mono">{inst} Months</td>
                            <td>
                              <span className={`badge ${sip.status === 'ACTIVE' ? 'badge-success' : 'badge-danger'}`}>
                                {sip.status}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span className="badge badge-success" style={{ fontSize: '10px' }}>
                                  {(sip.broker || 'ZERODHA').toUpperCase()}
                                </span>
                                <button 
                                  className="btn-secondary" 
                                  style={{ padding: '2px 4px' }}
                                  title={sip.status === 'ACTIVE' ? "Pause SIP" : "Resume SIP"}
                                  onClick={() => handlePauseSip(sip.sip_id || sip.sipId || '', sip.account_id || sip.accountId || '', sip.status)}
                                >
                                  {sip.status === 'ACTIVE' ? <Pause size={12} color="var(--accent-amber)" /> : <Play size={12} color="var(--accent-cyan)" />}
                                </button>
                                <button 
                                  className="btn-secondary" 
                                  style={{ padding: '2px 4px' }}
                                  title="Cancel SIP"
                                  onClick={() => handleCancelSip(sip.sip_id || sip.sipId || '', sip.account_id || sip.accountId || '')}
                                >
                                  <X size={12} color="var(--accent-rose)" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Account Subtotal */}
                      <tr style={{ background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '6px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>Account Active Commitment</td>
                        <td className="mono" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--accent-amber)' }}>{formatCurrency(acctMonthlyTotal)} / mo</td>
                        <td colSpan={5}></td>
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density Mutual Fund Cards View (Zero Sideways Scroll) */}
          <div className="mobile-cards-view">
            {mfHoldings.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                No Mutual Fund positions found for {selectedAccountLabel}.
              </div>
            ) : (
              Object.entries(mfByAccount).map(([accId, items]) => {
                const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav)), 0);
                const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                return (
                  <div key={accId} className="mobile-account-group">
                    <div className="mobile-account-group-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={13} color="var(--accent-amber)" />
                        <span className="mobile-account-title">{accountLabel(accId)}</span>
                      </div>
                      <span className={`mobile-account-pnl mono ${getPnlClass(acctPnl)}`}>
                        {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                      </span>
                    </div>

                    <div className="mobile-cards-list">
                      {items.map((mf, i) => {
                        const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav);
                        const curVal = mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav);
                        const pnl = mf.pnl;
                        const pnlPct = mf.pnl_pct || mf.pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                        return (
                          <div key={`${accId}-${i}`} className="mobile-holding-card">
                            <div className="mobile-card-row-top">
                              <div className="mobile-card-symbol-block">
                                <span className="mobile-card-symbol" style={{ fontSize: '13.5px' }}>{mf.fund_name || mf.fundName}</span>
                              </div>
                            </div>
                            {(mf.folio_number || mf.folioNumber || mf.tradingsymbol || mf.isin) && (
                              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                Folio: <span className="mono">{mf.folio_number || mf.folioNumber || '-'}</span> · <span className="mono" style={{ color: 'var(--accent-amber)' }}>{mf.tradingsymbol || mf.isin || ''}</span>
                              </div>
                            )}

                            <div className="mobile-card-metrics-grid">
                              <div>
                                <span className="card-metric-label">Units &amp; NAV</span>
                                <div className="card-metric-value mono">{(mf.quantity || mf.units || 0).toFixed(3)} @ ₹{(mf.average_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current NAV</span>
                                <div className="card-metric-value mono">₹{(mf.last_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Invested</span>
                                <div className="card-metric-value mono">{formatCurrency(inv)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current Value</span>
                                <div className="card-metric-value mono">{formatCurrency(curVal)}</div>
                              </div>
                            </div>

                            <div className="mobile-card-footer">
                              <span className={`mono bold ${getPnlClass(pnl)}`} style={{ fontSize: '12px' }}>
                                P&amp;L: {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                              </span>
                              <div className="mobile-card-actions">
                                <button
                                  type="button"
                                  className="mobile-action-btn buy"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'buy', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  INVEST
                                </button>
                                <button
                                  type="button"
                                  className="mobile-action-btn sell"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  REDEEM
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Open Positions */}
      {activeTab === 'positions' && (
        <PortfolioTable 
          data={positions} 
          type="positions" 
          accounts={accounts} 
          selectedAccountId={selectedAccountId} 
          onQuickTrade={(sym, side, px) => setTradeModal({ isOpen: true, symbol: sym, side: side || 'BUY', price: px || 0 })}
        />
      )}

      {/* Tab 5: Open Pending Orders */}
      {activeTab === 'open_orders' && (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">Pending Orders Monitor</span>
              <h3 className="section-title">Open & Pending Limit / Stop-Loss Orders</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
              <div className="mono" style={{ fontSize: '13px' }}>
                Open Orders Count: <strong style={{ color: 'var(--accent-amber)' }}>{openOrders.length}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '20px', padding: '2px' }}>
                <button className={`density-btn ${density === 'compact' ? 'active' : ''}`} onClick={() => setDensity('compact')} title="Compact" style={{ borderRadius: '18px 0 0 18px', padding: '4px 10px', border: 'none', background: density === 'compact' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'compact' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <AlignJustify size={14} />
                </button>
                <button className={`density-btn ${density === 'default' ? 'active' : ''}`} onClick={() => setDensity('default')} title="Default" style={{ padding: '4px 10px', border: 'none', background: density === 'default' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'default' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <LayoutList size={14} />
                </button>
                <button className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} onClick={() => setDensity('comfortable')} title="Comfortable" style={{ borderRadius: '0 18px 18px 0', padding: '4px 10px', border: 'none', background: density === 'comfortable' ? 'rgba(255,255,255,0.1)' : 'transparent', color: density === 'comfortable' ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                  <GanttChart size={14} />
                </button>
              </div>
            </div>
          </div>

          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Instrument Symbol</th>
                <th>Side</th>
                <th>Quantity</th>
                <th>Limit Price</th>
                <th>Trigger Price</th>
                <th>Order Type</th>
                <th>Status</th>
                <th>Account Vault</th>
              </tr>
            </thead>
            <tbody>
              {openOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    No pending open orders found for {selectedAccountLabel}.
                  </td>
                </tr>
              ) : (
                Object.entries(openOrdersByAccount).map(([accId, items]) => {
                  const acctPendingValue = items.reduce((sum, ord) => sum + ((ord.price || 0) * (ord.quantity || ord.qty || 0)), 0);

                  return (
                    <React.Fragment key={accId}>
                      {/* Account Section Header */}
                      <tr>
                        <td colSpan={9} style={{
                          background: 'rgba(255,159,28,0.06)',
                          borderTop: '1px solid rgba(255,159,28,0.2)',
                          borderBottom: '1px solid rgba(255,159,28,0.1)',
                          padding: '8px 20px',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--accent-amber)',
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                        }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <User size={12} />
                            <span>{accountLabel(accId)} &nbsp;·&nbsp; {items.length} pending orders</span>
                          </div>
                        </td>
                      </tr>

                      {items.map((ord, i) => {
                        const side = ord.transaction_type || ord.transactionType;
                        const price = ord.price;
                        const trigger = ord.trigger_price || ord.triggerPrice || 0;
                        const isBuy = side === 'BUY';

                        return (
                          <tr key={ord.order_id || i}>
                            <td className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                              {ord.order_id || ord.orderId}
                            </td>
                            <td>
                              <strong style={{ color: 'var(--text-primary)' }}>{ord.symbol}</strong>
                            </td>
                            <td>
                              <span className={`badge ${isBuy ? 'badge-success' : 'badge-danger'}`}>
                                {side}
                              </span>
                            </td>
                            <td className="mono">{ord.quantity || ord.qty}</td>
                            <td className="mono" style={{ fontWeight: '700' }}>{formatCurrency(price)}</td>
                            <td className="mono" style={{ color: 'var(--accent-amber)' }}>
                              {trigger > 0 ? formatCurrency(trigger) : '—'}
                            </td>
                            <td className="mono">{ord.order_type || ord.orderType}</td>
                            <td>
                              <span className="badge badge-success" style={{ background: 'rgba(255, 159, 28, 0.15)', color: 'var(--accent-amber)', borderColor: 'var(--accent-amber)' }}>
                                {ord.status}
                              </span>
                            </td>
                            <td>
                              <span className="badge badge-success" style={{ fontSize: '10px' }}>
                                {(ord.broker || 'ZERODHA').toUpperCase()}
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Account Subtotal */}
                      <tr style={{ background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <td colSpan={3} style={{ padding: '6px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>Vault Pending Capital Commitment</td>
                        <td className="mono" style={{ fontWeight: 700, fontSize: '12px' }}>{items.reduce((s, it) => s + (it.quantity || it.qty || 0), 0)} Qty</td>
                        <td className="mono" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--accent-cyan)' }}>{formatCurrency(acctPendingValue)}</td>
                        <td colSpan={4}></td>
                      </tr>
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density Mutual Fund Cards View (Zero Sideways Scroll) */}
          <div className="mobile-cards-view">
            {mfHoldings.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                No Mutual Fund positions found for {selectedAccountLabel}.
              </div>
            ) : (
              Object.entries(mfByAccount).map(([accId, items]) => {
                const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav)), 0);
                const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                return (
                  <div key={accId} className="mobile-account-group">
                    <div className="mobile-account-group-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={13} color="var(--accent-amber)" />
                        <span className="mobile-account-title">{accountLabel(accId)}</span>
                      </div>
                      <span className={`mobile-account-pnl mono ${getPnlClass(acctPnl)}`}>
                        {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                      </span>
                    </div>

                    <div className="mobile-cards-list">
                      {items.map((mf, i) => {
                        const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * mf.average_nav);
                        const curVal = mf.current_value || mf.currentValue || (mf.quantity * mf.last_nav);
                        const pnl = mf.pnl;
                        const pnlPct = mf.pnl_pct || mf.pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                        return (
                          <div key={`${accId}-${i}`} className="mobile-holding-card">
                            <div className="mobile-card-row-top">
                              <div className="mobile-card-symbol-block">
                                <span className="mobile-card-symbol" style={{ fontSize: '13.5px' }}>{mf.fund_name || mf.fundName}</span>
                              </div>
                            </div>
                            {(mf.folio_number || mf.folioNumber || mf.tradingsymbol || mf.isin) && (
                              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                Folio: <span className="mono">{mf.folio_number || mf.folioNumber || '-'}</span> · <span className="mono" style={{ color: 'var(--accent-amber)' }}>{mf.tradingsymbol || mf.isin || ''}</span>
                              </div>
                            )}

                            <div className="mobile-card-metrics-grid">
                              <div>
                                <span className="card-metric-label">Units &amp; NAV</span>
                                <div className="card-metric-value mono">{(mf.quantity || mf.units || 0).toFixed(3)} @ ₹{(mf.average_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current NAV</span>
                                <div className="card-metric-value mono">₹{(mf.last_nav || 0).toFixed(2)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Invested</span>
                                <div className="card-metric-value mono">{formatCurrency(inv)}</div>
                              </div>
                              <div>
                                <span className="card-metric-label">Current Value</span>
                                <div className="card-metric-value mono">{formatCurrency(curVal)}</div>
                              </div>
                            </div>

                            <div className="mobile-card-footer">
                              <span className={`mono bold ${getPnlClass(pnl)}`} style={{ fontSize: '12px' }}>
                                P&amp;L: {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                              </span>
                              <div className="mobile-card-actions">
                                <button
                                  type="button"
                                  className="mobile-action-btn buy"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'buy', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  INVEST
                                </button>
                                <button
                                  type="button"
                                  className="mobile-action-btn sell"
                                  onClick={() => {
                                    setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                    setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                  }}
                                >
                                  REDEEM
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 6: Smallcase Thematic Baskets & Gateway */}
      {activeTab === 'smallcase' && (
        <SmallcaseManager />
      )}

      {/* Tab 7: Advanced Portfolio Analytics */}
      {activeTab === 'analyzer' && analyzerData && (

        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Top Visual Row: Donut Chart & Sector Breakdown */}
          <div className="grid grid-cols-2">
            {/* Chart 1: Donut Asset Allocation Chart */}
            <div className="glass-card stat-card-amber">
              <span className="section-tag">Asset Class Allocation</span>
              <h3 className="section-title" style={{ marginBottom: '12px' }}>Asset Allocation Donut Matrix</h3>
              <AssetAllocationDonutChart
                stocks={analyzerData.asset_allocation.stocks}
                mutualFunds={analyzerData.asset_allocation.mutual_funds}
                cash={analyzerData.asset_allocation.cash}
                totalValue={analyzerData.family_total_value}
              />
            </div>

            {/* Chart 2: Sector Exposure Graph */}
            <div className="glass-card stat-card-cyan">
              <span className="section-tag">Sector Exposure Analysis</span>
              <h3 className="section-title" style={{ marginBottom: '12px' }}>Industry Sector Diversification</h3>
              <SectorDistributionChart sectors={analyzerData.sector_breakdown} />
            </div>
          </div>

          {/* Chart 3: Account Comparison Bar Graphs */}
          <div className="glass-card stat-card-purple">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Family Vault Comparison</span>
                <h3 className="section-title">Family Account Capital Comparison</h3>
              </div>
              <span className="badge badge-success">
                {analyzerData.accounts_breakdown.length} ACTIVE VAULTS
              </span>
            </div>

            <AccountComparisonChart accounts={analyzerData.accounts_breakdown} />
          </div>

          {/* Per-Account Detailed Analytics Cards */}
          <div>
            <span className="section-tag">Individual Account Breakdown</span>
            <h3 className="section-title" style={{ marginBottom: '16px' }}>Family Member Account Analytics</h3>
            <div className="grid grid-cols-2">
              {analyzerData.accounts_breakdown.map((acc: any) => (
                <div key={acc.account_id} className="glass-card stat-card-purple" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <UserCheck size={20} color="var(--accent-violet)" />
                      <div>
                        <h4 style={{ fontSize: '16px', fontWeight: '800', margin: 0 }}>{acc.label}</h4>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {acc.broker} - {acc.user_id}
                        </span>
                      </div>
                    </div>
                    <span className="badge badge-success" style={{ fontSize: '11px' }}>
                      SHARE: {acc.share_of_family_wealth_pct}%
                    </span>
                  </div>

                  <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {formatCurrency(acc.total_account_value)}
                    <span className={`mono ${getPnlClass(acc.total_account_pnl)}`} style={{ fontSize: '13px', marginLeft: '10px' }}>
                      ({formatCurrency(acc.total_account_pnl)} P&L)
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', fontSize: '12px' }}>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>STOCKS ({acc.stock_holdings_count})</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-amber)' }}>{formatCurrency(acc.stock_value)}</div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>MUTUAL FUNDS ({acc.mf_holdings_count})</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-lime)' }}>{formatCurrency(acc.mf_value)}</div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>CASH BAL</div>
                      <div className="mono" style={{ fontWeight: '700', color: 'var(--accent-cyan)' }}>{formatCurrency(acc.cash_balance)}</div>
                    </div>
                  </div>

                  <button
                    className="btn-secondary"
                    style={{ width: '100%', padding: '8px', fontSize: '12px', marginTop: '6px' }}
                    onClick={() => {
                      const targetId = acc.account_id || acc.id || acc.userId;
                      setIndividualScope(targetId);
                      setActiveTab('holdings');
                    }}
                  >
                    Analyze {acc.label}'s Individual Portfolio →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* MF Modal */}
      {mfModalState?.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-card" style={{ maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ marginTop: 0, marginBottom: '16px', display: 'flex', justifyContent: 'space-between' }}>
              {mfModalState.mode === 'buy' ? 'Invest in Mutual Fund' : mfModalState.mode === 'redeem' ? 'Redeem Mutual Fund' : 'Start SIP'}
              <button onClick={() => setMfModalState(null)} className="btn-secondary" style={{ padding: '4px' }}><X size={16} /></button>
            </h3>
            <form onSubmit={handleMfSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="mono" style={{ fontSize: '10px' }}>ACCOUNT</label>
                <select 
                  className="mono"
                  style={{ width: '100%', padding: '8px' }}
                  value={mfForm.accountId}
                  onChange={e => setMfForm({...mfForm, accountId: e.target.value})}
                  required
                >
                  <option value="">Select Account</option>
                  {accounts.filter((a: Account) => a.status === 'connected').map((a: Account) => (
                    <option key={a.id} value={a.id}>{a.label} ({a.broker})</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="mono" style={{ fontSize: '10px' }}>SCHEME SYMBOL</label>
                <input 
                  type="text" 
                  className="mono" 
                  style={{ width: '100%', padding: '8px', textTransform: 'uppercase' }}
                  value={mfForm.symbol}
                  onChange={e => setMfForm({...mfForm, symbol: e.target.value})}
                  placeholder="e.g. INF200K01VW8"
                  required
                />
              </div>

              {mfModalState.mode === 'redeem' ? (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'amount'} onChange={() => setMfForm({...mfForm, type: 'amount'})} /> Amount
                  </label>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'qty'} onChange={() => setMfForm({...mfForm, type: 'qty'})} /> Units
                  </label>
                </div>
              ) : null}

              {(!mfModalState.mode.includes('redeem') || mfForm.type === 'amount') && (
                <div>
                  <label className="mono" style={{ fontSize: '10px' }}>AMOUNT (₹)</label>
                  <input 
                    type="number" 
                    className="mono" 
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.amount}
                    onChange={e => setMfForm({...mfForm, amount: Number(e.target.value)})}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'redeem' && mfForm.type === 'qty' && (
                <div>
                  <label className="mono" style={{ fontSize: '10px' }}>UNITS</label>
                  <input 
                    type="number" 
                    className="mono" 
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.qty}
                    onChange={e => setMfForm({...mfForm, qty: Number(e.target.value)})}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'sip' && (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '10px' }}>FREQUENCY</label>
                    <select className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.freq} onChange={e => setMfForm({...mfForm, freq: e.target.value})}>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '10px' }}>INSTALLMENT DAY</label>
                    <input type="number" min={1} max={31} className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.date} onChange={e => setMfForm({...mfForm, date: Number(e.target.value)})} />
                  </div>
                </div>
              )}

              <button type="submit" className="btn-primary" style={{ padding: '12px', marginTop: '12px' }} disabled={mfLoading}>
                {mfLoading ? 'Processing...' : 'Confirm'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Quick Trade Portal Drawer */}
      <QuickTradeDrawer
        isOpen={tradeModal.isOpen}
        onClose={() => setTradeModal(p => ({ ...p, isOpen: false }))}
        initialSymbol={tradeModal.symbol}
        initialTxType={tradeModal.side}
        initialPrice={tradeModal.price}
      />
    </div>
  );
}
