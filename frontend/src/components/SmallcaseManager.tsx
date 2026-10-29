import React, { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle, RefreshCw, Layers3, LogIn, LogOut, Lock, 
  KeyRound, Search, ChevronRight, ChevronsDownUp, ChevronsUpDown, 
  AlignJustify, LayoutList, GanttChart, Plus
} from 'lucide-react';
import { 
  fetchSmallcaseInvestments, fetchAccounts, fetchSmallcaseStatus, 
  connectSmallcaseGateway, disconnectSmallcaseGateway, addSmallcaseHolding,
  fetchSmallcaseBaskets
} from '../utils/api';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Account } from '../types';
import './SmallcaseManager.css';

export interface SmallcaseManagerProps {
  selectedAccountId?: string;
  density?: 'compact' | 'default' | 'comfortable';
  onInvestmentsUpdated?: (items: any[]) => void;
}

export function SmallcaseManager({ 
  selectedAccountId, 
  density: parentDensity = 'default',
  onInvestmentsUpdated 
}: SmallcaseManagerProps) {
  const [investments, setInvestments] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>(parentDensity);
  const [status, setStatus] = useState<{ 
    is_connected: boolean; 
    gateway_user_id: string; 
    connected_broker: string; 
    connected_accounts_count: number 
  }>({
    is_connected: true,
    gateway_user_id: 'sc_user_98412',
    connected_broker: 'ZERODHA',
    connected_accounts_count: 4
  });

  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [connectingBroker, setConnectingBroker] = useState<string>('ZERODHA');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Custom add holding form state
  const [newHoldingName, setNewHoldingName] = useState<string>('');
  const [newHoldingAccount, setNewHoldingAccount] = useState<string>('');
  const [newHoldingInvested, setNewHoldingInvested] = useState<string>('');
  const [newHoldingCurrent, setNewHoldingCurrent] = useState<string>('');
  const [baskets, setBaskets] = useState<any[]>([]);

  const loadInvestments = (acctId?: string) => {
    fetchSmallcaseInvestments(acctId).then(res => {
      if (Array.isArray(res)) {
        setInvestments(res);
        if (onInvestmentsUpdated) onInvestmentsUpdated(res);
      }
    }).catch(console.error);
  };

  useEffect(() => {
    fetchSmallcaseStatus().then(setStatus).catch(console.error);
    fetchAccounts().then(accs => {
      setAccounts(accs);
      if (accs.length > 0 && accs[0].account_id && !newHoldingAccount) {
        setNewHoldingAccount(accs[0].account_id);
      }
    }).catch(console.error);
    fetchSmallcaseBaskets().then(setBaskets).catch(console.error);
  }, []);

  useEffect(() => {
    loadInvestments(selectedAccountId);
  }, [selectedAccountId]);

  useEffect(() => {
    if (parentDensity) setDensity(parentDensity);
  }, [parentDensity]);

  const handleConnect = async (brokerName: string) => {
    try {
      const res = await connectSmallcaseGateway(brokerName);
      if (res.is_connected) {
        setStatus({
          is_connected: true,
          gateway_user_id: 'sc_user_98412',
          connected_broker: brokerName.toUpperCase(),
          connected_accounts_count: accounts.length || 4
        });
        loadInvestments(selectedAccountId);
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
      if (onInvestmentsUpdated) onInvestmentsUpdated([]);
    } catch (err) {
      console.error('Smallcase disconnect error:', err);
    }
  };

  const handleAddHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHoldingName || !newHoldingAccount || !newHoldingInvested || !newHoldingCurrent) return;

    try {
      await addSmallcaseHolding({
        smallcase_name: newHoldingName,
        account_id: newHoldingAccount,
        invested_amount: parseFloat(newHoldingInvested),
        current_value: parseFloat(newHoldingCurrent)
      });
      setShowAddModal(false);
      setNewHoldingName('');
      setNewHoldingInvested('');
      setNewHoldingCurrent('');
      loadInvestments(selectedAccountId);
    } catch (err) {
      console.error('Failed to add custom smallcase holding:', err);
    }
  };

  // Filtered investments
  const filteredInvestments = useMemo(() => {
    return investments.filter(inv => {
      if (!searchFilter.trim()) return true;
      const q = searchFilter.toLowerCase();
      const name = (inv.smallcase_name || '').toLowerCase();
      const pub = (inv.publisher || '').toLowerCase();
      const acct = (inv.account_label || inv.account_id || '').toLowerCase();
      const matched = (inv.constituents_matched || []).map((s: string) => s.toLowerCase()).join(' ');
      return name.includes(q) || pub.includes(q) || acct.includes(q) || matched.includes(q);
    });
  }, [investments, searchFilter]);

  // Group by account
  const investmentsByAccount = useMemo(() => {
    const grouped: Record<string, any[]> = {};
    filteredInvestments.forEach(inv => {
      const accId = inv.account_id || 'unassigned';
      if (!grouped[accId]) grouped[accId] = [];
      grouped[accId].push(inv);
    });
    return grouped;
  }, [filteredInvestments]);

  const toggleGroupCollapse = (accId: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(accId)) next.delete(accId);
      else next.add(accId);
      return next;
    });
  };

  const collapseAll = () => setCollapsedGroups(new Set(Object.keys(investmentsByAccount)));
  const expandAll = () => setCollapsedGroups(new Set());

  const totalSmallcaseInvested = filteredInvestments.reduce((sum, inv) => sum + (inv.invested_amount || 0), 0);
  const totalSmallcaseValue = filteredInvestments.reduce((sum, inv) => sum + (inv.current_value || 0), 0);
  const totalSmallcasePnl = filteredInvestments.reduce((sum, inv) => sum + (inv.pnl || 0), 0);
  const smallcasePnlPct = totalSmallcaseInvested > 0 ? (totalSmallcasePnl / totalSmallcaseInvested) * 100 : 0;

  return (
    <div className="smallcase-container" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Gateway SSO Session Status Bar */}
      <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', background: 'rgba(255,255,255,0.02)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ 
            background: status.is_connected ? 'rgba(0, 245, 212, 0.15)' : 'rgba(255, 42, 109, 0.15)', 
            padding: '8px', 
            borderRadius: '8px', 
            color: status.is_connected ? 'var(--profit-green)' : 'var(--loss-red)' 
          }}>
            {status.is_connected ? <CheckCircle size={20} /> : <Lock size={20} />}
          </div>
          <div>
            <div style={{ fontWeight: '800', fontSize: '13px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Smallcase Gateway Status: 
              <span className={`badge ${status.is_connected ? 'badge-success' : 'badge-danger'}`}>
                {status.is_connected ? `CONNECTED (${status.connected_broker} SSO)` : 'NOT LOGGED IN'}
              </span>
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {status.is_connected 
                ? `Gateway ID: ${status.gateway_user_id} · Active Broker Vaults: ${status.connected_accounts_count} Accounts`
                : 'Connect your broker account (Zerodha Kite) to sync active Smallcase baskets.'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {status.is_connected ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowAddModal(true)}
                style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Plus size={14} color="var(--accent-cyan)" /> Link Custom Smallcase
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleDisconnect}
                style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <LogOut size={14} /> Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setShowAuthModal(true)}
              style={{ padding: '8px 16px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <LogIn size={14} /> Connect Smallcase Gateway →
            </button>
          )}
        </div>
      </div>

      {/* Smallcase Valuation Summary Metric Bar */}
      <div className="glass-card stat-card-amber" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: 'rgba(255, 159, 28, 0.15)', padding: '12px', borderRadius: '12px', color: 'var(--accent-amber)' }}>
            <Layers3 size={28} />
          </div>
          <div>
            <span className="section-tag">Thematic Basket Portfolios</span>
            <h2 className="section-title">Active Smallcase Holdings</h2>
          </div>
        </div>

        <div className="mono" style={{ display: 'flex', gap: '28px', alignItems: 'center' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>TOTAL INVESTED</div>
            <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-secondary)' }}>
              {formatCurrency(totalSmallcaseInvested)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>CURRENT PORTFOLIO VALUE</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
              {formatCurrency(totalSmallcaseValue)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>UNREALIZED YIELD</div>
            <div className={getPnlClass(totalSmallcasePnl)} style={{ fontSize: '18px', fontWeight: '800' }}>
              {formatCurrency(totalSmallcasePnl)} ({formatPercent(smallcasePnlPct)})
            </div>
          </div>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className="smallcase-controls-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, flexWrap: 'wrap' }}>
          <div className="smallcase-search-box">
            <Search size={14} color="var(--text-muted)" />
            <input 
              type="text" 
              placeholder="Filter by theme, publisher, or constituent..." 
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
            />
            {searchFilter && (
              <button 
                type="button" 
                onClick={() => setSearchFilter('')} 
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button 
              type="button" 
              className="btn-secondary" 
              onClick={expandAll} 
              style={{ fontSize: '11px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <ChevronsUpDown size={13} /> Expand All
            </button>
            <button 
              type="button" 
              className="btn-secondary" 
              onClick={collapseAll} 
              style={{ fontSize: '11px', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <ChevronsDownUp size={13} /> Collapse All
            </button>
          </div>
        </div>

        {/* Density Toggle Group */}
        <div className="density-toggle-group">
          <button 
            type="button"
            className={`density-btn ${density === 'compact' ? 'active' : ''}`} 
            onClick={() => setDensity('compact')} 
            title="Compact View"
          >
            <AlignJustify size={13} />
          </button>
          <button 
            type="button"
            className={`density-btn ${density === 'default' ? 'active' : ''}`} 
            onClick={() => setDensity('default')} 
            title="Default View"
          >
            <LayoutList size={13} />
          </button>
          <button 
            type="button"
            className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} 
            onClick={() => setDensity('comfortable')} 
            title="Comfortable View"
          >
            <GanttChart size={13} />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {!status.is_connected ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
          <Lock size={40} color="var(--loss-red)" style={{ marginBottom: '12px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>Smallcase Gateway Logged Out</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>
            Connect your Zerodha Kite account to sync active Smallcase folios, constituents, and rebalance triggers.
          </p>
          <button className="btn-primary" onClick={() => setShowAuthModal(true)}>
            <LogIn size={16} /> Authenticate Smallcase Gateway Now
          </button>
        </div>
      ) : filteredInvestments.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
          <Layers3 size={40} color="var(--accent-amber)" style={{ marginBottom: '12px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
            {searchFilter ? `No Smallcase Portfolios Match "${searchFilter}"` : 'No Active Smallcase Portfolios Found'}
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>
            {searchFilter ? 'Try clearing your search query.' : 'Link an existing basket or execute a thematic theme to begin.'}
          </p>
          <button className="btn-secondary" onClick={() => setShowAddModal(true)}>
            <Plus size={16} /> Link Custom Smallcase
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Multi-Column Table View */}
          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
              <thead>
                <tr>
                  <th>Smallcase Theme &amp; Publisher</th>
                  <th>Constituents Exposure</th>
                  <th className="right-align">Units</th>
                  <th className="right-align">Invested Amount</th>
                  <th className="right-align">Current Value</th>
                  <th className="right-align">P&amp;L Returns</th>
                  <th>Rebalance Status</th>
                  <th>Last Invested</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(investmentsByAccount).map(([accId, items]) => {
                  const isCollapsed = collapsedGroups.has(accId);
                  const acctLabel = items[0]?.account_label || accId;
                  const acctInvested = items.reduce((sum, inv) => sum + (inv.invested_amount || 0), 0);
                  const acctValue = items.reduce((sum, inv) => sum + (inv.current_value || 0), 0);
                  const acctPnl = acctValue - acctInvested;
                  const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                  return (
                    <React.Fragment key={accId}>
                      {/* Interactive Collapsible Account Header */}
                      <tr 
                        className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                        onClick={() => toggleGroupCollapse(accId)}
                      >
                        <td colSpan={8}>
                          <div className="account-group-header-content">
                            <div className="account-group-left">
                              <button 
                                type="button" 
                                className={`group-collapse-btn ${isCollapsed ? 'collapsed' : 'expanded'}`}
                                aria-label={isCollapsed ? 'Expand Account' : 'Collapse Account'}
                                onClick={(e) => { e.stopPropagation(); toggleGroupCollapse(accId); }}
                              >
                                <ChevronRight size={14} className="collapse-chevron" />
                              </button>
                              <span className="badge badge-zerodha" style={{ fontSize: '10px' }}>ZERODHA</span>
                              <span className="account-vault-badge mono">{acctLabel}</span>
                              <span className="account-holdings-count mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                ({items.length} {items.length === 1 ? 'basket' : 'baskets'})
                              </span>
                            </div>

                            <div className="account-group-right">
                              <span className="group-metrics mono" style={{ fontSize: '12px' }}>
                                Value: <strong>{formatCurrency(acctValue)}</strong>
                                <span className={getPnlClass(acctPnl)} style={{ marginLeft: '10px', fontWeight: '700' }}>
                                  {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                                </span>
                              </span>
                              <span className="collapse-action-hint">
                                {isCollapsed ? 'Click to expand' : 'Click to collapse'}
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Account Smallcase Items */}
                      {!isCollapsed && items.map((inv, idx) => (
                        <tr key={`${accId}-${inv.smallcase_id}-${idx}`}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <strong style={{ color: 'var(--text-primary)', fontSize: '14px' }}>
                                {inv.smallcase_name}
                              </strong>
                              {inv.publisher && (
                                <div>
                                  <span className="publisher-badge">{inv.publisher}</span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="constituent-chips">
                              {(inv.constituents_matched || []).map((symbol: string) => (
                                <span key={symbol} className="constituent-chip">{symbol}</span>
                              ))}
                            </div>
                          </td>
                          <td className="right-align mono">{inv.units || 1}</td>
                          <td className="right-align mono">{formatCurrency(inv.invested_amount)}</td>
                          <td className="right-align mono" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                            {formatCurrency(inv.current_value)}
                          </td>
                          <td className={`right-align mono ${getPnlClass(inv.pnl)}`} style={{ fontWeight: '700' }}>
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
                          <td className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {inv.last_invested_date || 'Live Sync'}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards View (No Sideways Scroll) */}
          <div className="mobile-cards-view">
            {Object.entries(investmentsByAccount).map(([accId, items]) => {
              const isCollapsed = collapsedGroups.has(accId);
              const acctLabel = items[0]?.account_label || accId;
              const acctInvested = items.reduce((sum, inv) => sum + (inv.invested_amount || 0), 0);
              const acctValue = items.reduce((sum, inv) => sum + (inv.current_value || 0), 0);
              const acctPnl = acctValue - acctInvested;
              const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

              return (
                <div key={`m-grp-${accId}`} className="mobile-account-group">
                  <div 
                    className="mobile-account-group-header"
                    onClick={() => toggleGroupCollapse(accId)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
                      <ChevronRight 
                        size={15} 
                        style={{ 
                          flexShrink: 0,
                          transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)', 
                          transition: 'transform 0.2s ease',
                          color: 'var(--accent-amber)'
                        }} 
                      />
                      <span className="badge badge-zerodha" style={{ fontSize: '9px', flexShrink: 0 }}>ZERODHA</span>
                      <span className="mono bold" style={{ fontSize: '11.5px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {acctLabel}
                      </span>
                      <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', flexShrink: 0 }}>
                        ({items.length})
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: '11px', textAlign: 'right', flexShrink: 0, marginLeft: '6px' }}>
                      <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(acctValue)}</span>
                      <span className={getPnlClass(acctPnl)} style={{ marginLeft: '4px', fontWeight: '700' }}>
                        ({formatPercent(acctPnlPct)})
                      </span>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="mobile-cards-list">
                      {items.map((inv, idx) => (
                        <div key={`m-card-${accId}-${idx}`} className="mobile-card smallcase-card">
                          <div className="mobile-card-header">
                            <div>
                              <div style={{ fontWeight: '800', fontSize: '15px', color: 'var(--text-primary)' }}>
                                {inv.smallcase_name}
                              </div>
                              {inv.publisher && (
                                <span className="publisher-badge" style={{ marginTop: '4px' }}>
                                  {inv.publisher}
                                </span>
                              )}
                            </div>
                            <div>
                              {inv.rebalance_available ? (
                                <span className="badge badge-warning" style={{ fontSize: '9.5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <RefreshCw size={9} /> Rebalance
                                </span>
                              ) : (
                                <span className="badge badge-success" style={{ fontSize: '9.5px' }}>
                                  Balanced
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mobile-card-metrics-grid" style={{ margin: '12px 0' }}>
                            <div>
                              <span className="card-metric-label">Invested</span>
                              <div className="card-metric-value mono">{formatCurrency(inv.invested_amount)}</div>
                            </div>
                            <div>
                              <span className="card-metric-label">Current Value</span>
                              <div className="card-metric-value mono bold">{formatCurrency(inv.current_value)}</div>
                            </div>
                            <div>
                              <span className="card-metric-label">Units</span>
                              <div className="card-metric-value mono">{inv.units || 1}</div>
                            </div>
                            <div>
                              <span className="card-metric-label">P&amp;L Return</span>
                              <div className={`card-metric-value mono bold ${getPnlClass(inv.pnl)}`}>
                                {formatCurrency(inv.pnl)} ({formatPercent(inv.pnl_pct)})
                              </div>
                            </div>
                          </div>

                          {inv.constituents_matched && inv.constituents_matched.length > 0 && (
                            <div style={{ marginTop: '8px' }}>
                              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                                Constituents ({inv.constituents_matched.length})
                              </div>
                              <div className="constituent-chips" style={{ maxWidth: '100%' }}>
                                {inv.constituents_matched.map((sym: string) => (
                                  <span key={sym} className="constituent-chip">{sym}</span>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="mobile-card-footer" style={{ marginTop: '10px' }}>
                            <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                              Last Synced: {inv.last_invested_date || 'Live Sync'}
                            </span>
                            <span className="badge badge-secondary" style={{ fontSize: '9.5px' }}>
                              ZERODHA CNC
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Smallcase Gateway Login Modal */}
      {showAuthModal && (
        <div className="modal-overlay" onClick={() => setShowAuthModal(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Smallcase Gateway Authentication</span>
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
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Authenticates via Zerodha Vault (LV5439)</div>
                </div>
                <span className="badge badge-zerodha">ZERODHA</span>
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

      {/* Link Custom Smallcase Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Portfolio Linking</span>
                <h3 style={{ fontSize: '18px', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Plus size={18} color="var(--accent-cyan)" /> Link Smallcase Basket
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setShowAddModal(false)}>✕</button>
            </div>

            <form onSubmit={handleAddHolding} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>
                  Smallcase Theme Name
                </label>
                <input
                  type="text"
                  list="smallcase-basket-options"
                  placeholder="e.g. All Weather Investing, Infra & Capital Goods..."
                  value={newHoldingName}
                  onChange={e => setNewHoldingName(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', color: 'var(--text-primary)' }}
                  required
                />
                <datalist id="smallcase-basket-options">
                  {baskets.map(b => (
                    <option key={b.id || b.name} value={b.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>
                  Target Vault Account
                </label>
                <select
                  value={newHoldingAccount}
                  onChange={e => setNewHoldingAccount(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', color: 'var(--text-primary)' }}
                >
                  {accounts.map(acc => (
                    <option key={acc.account_id} value={acc.account_id}>
                      {acc.label} ({acc.broker.toUpperCase()} - {acc.user_id})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>
                    Invested Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="100000"
                    value={newHoldingInvested}
                    onChange={e => setNewHoldingInvested(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', color: 'var(--text-primary)' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>
                    Current Value (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="115000"
                    value={newHoldingCurrent}
                    onChange={e => setNewHoldingCurrent(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', color: 'var(--text-primary)' }}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%', padding: '12px', fontSize: '14px', marginTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Plus size={16} /> Link Smallcase to Vault
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
