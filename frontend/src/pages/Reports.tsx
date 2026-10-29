import { useState, useEffect } from 'react';
import { 
  fetchPnlReport, 
  fetchTradebook, 
  fetchLedger, 
  fetchFundBalance, 
  fetchTodayTrades,
  fetchMargins
} from '../utils/api';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { Info, RefreshCw } from 'lucide-react';

export function Reports() {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
  } = usePortfolioScope();

  const [activeTab, setActiveTab] = useState<'pnl' | 'tradebook' | 'ledger' | 'today' | 'funds'>('pnl');
  
  // Filters
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [segment, setSegment] = useState<string>('ALL');
  
  // Data states
  const [pnlData, setPnlData] = useState<any>(null);
  const [tradebookData, setTradebookData] = useState<any>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [todayTrades, setTodayTrades] = useState<any[]>([]);
  const [fundData, setFundData] = useState<any>(null);
  const [marginsData, setMarginsData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Sorting and Search
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Default dates to current FY
  useEffect(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const startYear = month >= 3 ? year : year - 1;
    const startDate = new Date(startYear, 3, 1); // April 1
    
    setFromDate(startDate.toISOString().split('T')[0]);
    setToDate(today.toISOString().split('T')[0]);
  }, []);

  const loadData = async () => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    setSortConfig(null);
    try {
      if (activeTab === 'pnl') {
        const data = await fetchPnlReport(fromDate, toDate, segment === 'ALL' ? undefined : segment, selectedAccountId);
        setPnlData(data);
      } else if (activeTab === 'tradebook') {
        const data = await fetchTradebook(fromDate, toDate, segment === 'ALL' ? undefined : segment, selectedAccountId);
        setTradebookData(data);
      } else if (activeTab === 'ledger') {
        const data = await fetchLedger(fromDate, toDate, selectedAccountId);
        setLedgerData(data);
      } else if (activeTab === 'today') {
        const data = await fetchTodayTrades(selectedAccountId);
        setTodayTrades(data);
      } else if (activeTab === 'funds') {
        const [data, marginsRes] = await Promise.all([
          fetchFundBalance(selectedAccountId),
          fetchMargins()
        ]);
        setFundData(data);
        setMarginsData(marginsRes?.margins || []);
      }
    } catch (err) {
      console.warn('Notice loading report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (fromDate && toDate) {
      loadData();
    }
  }, [activeTab, fromDate, toDate, selectedAccountId, segment]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortData = (data: any[]) => {
    if (!sortConfig || !Array.isArray(data)) return data || [];
    return [...data].sort((a, b) => {
      if (a[sortConfig.key] < b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (a[sortConfig.key] > b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  };

  const renderSortIcon = (key: string) => {
    if (sortConfig?.key === key) {
      return sortConfig.direction === 'asc' ? ' ▲' : ' ▼';
    }
    return '';
  };

  return (
    <div className="page-container" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
      {/* Scope Indicator Banner (Desktop only — mobile shows scope in top header) */}
      <div className="desktop-only-banner">
        <ScopeIndicatorBanner 
          customConsolidatedMessage="Consolidated Backoffice Summary - Showing combined tradebook, realized P&L and fund ledger across all vaults."
          customIndividualMessage={`Individual Backoffice Vault: ${activeAccount?.label || selectedAccountId} - Showing dedicated P&L statements, ledger debits/credits, and tradebook.`}
        />
      </div>

      <header className="page-header desktop-only-header" style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', color: 'var(--text-primary)' }}>Reports &amp; Tax Center</h1>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Backoffice Console Statements, Realized P&amp;L, Tradebook &amp; Fund Balance</span>
        </div>
        <button className="btn-secondary" onClick={loadData} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', minHeight: '36px', padding: '6px 12px' }}>
          <RefreshCw size={14} /> Refresh Data
        </button>
      </header>
      
      {/* Filter Bar */}
      <div className="glass-card reports-filter-bar" style={{ padding: '14px 16px', marginBottom: '16px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>FROM DATE</label>
          <input 
            type="date" 
            value={fromDate} 
            onChange={(e) => setFromDate(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', outline: 'none' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>TO DATE</label>
          <input 
            type="date" 
            value={toDate} 
            onChange={(e) => setToDate(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', outline: 'none' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>ACCOUNT VAULT</label>
          <select 
            value={selectedAccountId} 
            onChange={(e) => {
              if (e.target.value === 'ALL') {
                setConsolidatedScope();
              } else {
                setIndividualScope(e.target.value);
              }
            }}
            style={{ 
              padding: '8px 12px', 
              borderRadius: '6px', 
              background: 'var(--bg-card)', 
              color: scope === 'consolidated' ? 'var(--accent-cyan)' : '#a5b4fc', 
              border: scope === 'consolidated' ? '1px solid var(--accent-cyan)' : '1px solid #6366f1', 
              outline: 'none',
              fontWeight: 700
            }}
          >
            <option value="ALL">All Accounts (Consolidated)</option>
            {accounts.map(acc => {
              const aId = acc.id || (acc as any).account_id || acc.userId;
              return (
                <option key={aId} value={aId}>{acc.label} ({acc.broker.toUpperCase()} - {acc.userId})</option>
              );
            })}
          </select>
        </div>
        {(activeTab === 'pnl' || activeTab === 'tradebook') && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 600 }}>SEGMENT</label>
            <select 
              value={segment} 
              onChange={(e) => setSegment(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', outline: 'none' }}
            >
              <option value="ALL">All Segments</option>
              <option value="EQ">Equity (EQ)</option>
              <option value="FO">Futures & Options (FO)</option>
              <option value="CD">Currency (CD)</option>
              <option value="COM">Commodity (COM)</option>
              <option value="MF">Mutual Funds (MF)</option>
            </select>
          </div>
        )}
        <div style={{ marginTop: '18px' }}>
          <button className="btn-primary" onClick={loadData} disabled={loading} style={{ padding: '8px 20px', borderRadius: '6px', fontWeight: 600 }}>
            {loading ? 'Fetching...' : 'Apply Filters'}
          </button>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="mobile-scroll-tabs" style={{ borderBottom: '1px solid var(--glass-border-bright)', marginBottom: '24px', position: 'relative' }}>
        {[
          { id: 'pnl', label: 'Realized P&L Report' },
          { id: 'tradebook', label: 'Tradebook History' },
          { id: 'ledger', label: 'Account Ledger' },
          { id: 'today', label: 'Today\'s Trades' },
          { id: 'funds', label: 'Fund & Margin Balance' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              padding: '12px 18px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab.id ? '2px solid var(--accent-amber)' : '2px solid transparent',
              color: activeTab === tab.id ? 'var(--accent-amber)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: activeTab === tab.id ? 700 : 500,
              fontSize: '13px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'color 0.2s ease',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="tab-content">
        {loading && <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>Fetching backoffice statements...</div>}
        
        {!loading && activeTab === 'pnl' && (
          <div>
            <div className="glass-card" style={{ padding: '24px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Realized P&L Summary</h3>
                <div className="mono" style={{ 
                  fontSize: '32px', 
                  fontWeight: 800,
                  color: (pnlData?.total_realized_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' 
                }}>
                  {(pnlData?.total_realized_pnl || 0) >= 0 ? '+' : ''}₹{(pnlData?.total_realized_pnl || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right', maxWidth: 300 }}>
                Realized gains/losses from fully closed trades in FY {fromDate.substring(0, 4)}-{toDate.substring(2, 4)}. Paper gains are shown under Consolidated Assets.
              </div>
            </div>
            
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('segment')}>Segment {renderSortIcon('segment')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('buy_qty')}>Buy Qty {renderSortIcon('buy_qty')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('buy_value')}>Buy Value {renderSortIcon('buy_value')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('sell_qty')}>Sell Qty {renderSortIcon('sell_qty')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('sell_value')}>Sell Value {renderSortIcon('sell_value')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('realized_pnl')}>Realized P&L {renderSortIcon('realized_pnl')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pnlData?.data && pnlData.data.length > 0 ? sortData(pnlData.data).map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '14px 16px' }}>{row.exchange}</td>
                        <td style={{ padding: '14px 16px' }}>{row.segment}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.buy_qty}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.buy_value?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.sell_qty}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.sell_value?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${row.realized_pnl >= 0 ? 'profit' : 'loss'}`}>
                           {row.realized_pnl >= 0 ? '+' : ''}₹{row.realized_pnl?.toFixed(2)}
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={8} style={{ padding: '40px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                            <Info size={28} color="var(--accent-amber)" />
                            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>No Realized Closed Trades in Date Range</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 480 }}>
                              Realized P&L measures booked profit/loss from sold positions. All your current active holdings are open paper positions. Check <strong>Tradebook</strong> tab for holding acquisition records or <strong>Consolidated Assets</strong> for unrealized portfolio gains.
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Realized P&L Cards */}
              <div className="mobile-cards-view" style={{ padding: '12px' }}>
                {pnlData?.data && pnlData.data.length > 0 ? sortData(pnlData.data).map((row: any, i: number) => (
                  <div key={i} className="mobile-holding-card">
                    <div className="mobile-card-row-top">
                      <div className="mobile-card-symbol-block">
                        <span className="mobile-card-symbol">{row.tradingsymbol}</span>
                        <span className="mobile-card-tag">{row.exchange} · {row.segment}</span>
                      </div>
                      <span className={`mono bold ${row.realized_pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontSize: '14px' }}>
                        {row.realized_pnl >= 0 ? '+' : ''}₹{row.realized_pnl?.toFixed(2)}
                      </span>
                    </div>
                    <div className="mobile-card-metrics-grid">
                      <div>
                        <span className="card-metric-label">Buy Qty &amp; Val</span>
                        <div className="card-metric-value mono">{row.buy_qty} @ ₹{row.buy_value?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Sell Qty &amp; Val</span>
                        <div className="card-metric-value mono">{row.sell_qty} @ ₹{row.sell_value?.toFixed(2)}</div>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    No Realized Closed Trades in Date Range.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {!loading && activeTab === 'tradebook' && (
          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <input 
                type="text" 
                placeholder="Search Symbol in Tradebook..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', width: '280px', outline: 'none' }}
              />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Showing {tradebookData?.count || 0} executed trade records</span>
            </div>
            <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('trade_id')}>Trade ID {renderSortIcon('trade_id')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tx_type')}>Side {renderSortIcon('tx_type')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('price')}>Price {renderSortIcon('price')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('trade_date')}>Trade Date {renderSortIcon('trade_date')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tradebookData?.data && tradebookData.data.length > 0 ? 
                    sortData(tradebookData.data)
                      .filter((r: any) => !searchQuery || r.tradingsymbol?.toLowerCase().includes(searchQuery.toLowerCase()))
                      .map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '14px 16px', fontSize: '11px', color: 'var(--text-muted)' }} className="mono">{row.trade_id}</td>
                        <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '14px 16px' }}>{row.exchange}</td>
                        <td style={{ padding: '14px 16px' }}>
                          <span className={row.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                            {row.tx_type}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.quantity}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.price?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px', fontSize: '12px' }}>{row.trade_date}</td>
                        <td style={{ padding: '14px 16px' }}>{row.product}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={8} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No tradebook records found for selected filters.</td></tr>
                    )}
                </tbody>
              </table>
            </div>

            {/* Mobile Tradebook Cards View */}
            <div className="mobile-cards-view" style={{ padding: '12px' }}>
              {tradebookData?.data && tradebookData.data.length > 0 ? 
                sortData(tradebookData.data)
                  .filter((r: any) => !searchQuery || r.tradingsymbol?.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((row: any, i: number) => (
                  <div key={i} className="mobile-holding-card">
                    <div className="mobile-card-row-top">
                      <div className="mobile-card-symbol-block">
                        <span className="mobile-card-symbol">{row.tradingsymbol}</span>
                        <span className={row.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 800 }}>
                          {row.tx_type}
                        </span>
                        <span className="mobile-card-tag">{row.exchange} · {row.product}</span>
                      </div>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.trade_date}</span>
                    </div>
                    <div className="mobile-card-metrics-grid">
                      <div>
                        <span className="card-metric-label">Executed Qty</span>
                        <div className="card-metric-value mono">{row.quantity}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Execution Price</span>
                        <div className="card-metric-value mono">₹{row.price?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Gross Value</span>
                        <div className="card-metric-value mono">₹{(row.quantity * row.price)?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Trade ID</span>
                        <div className="card-metric-value mono" style={{ fontSize: '10px', opacity: 0.8 }}>{row.trade_id}</div>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    No tradebook records found.
                  </div>
                )}
            </div>
          </div>
        )}

        {!loading && activeTab === 'ledger' && (
          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <th style={{ padding: '14px 16px' }}>Date</th>
                    <th style={{ padding: '14px 16px' }}>Particulars / Narration</th>
                    <th style={{ padding: '14px 16px', textAlign: 'right' }}>Debit (₹)</th>
                    <th style={{ padding: '14px 16px', textAlign: 'right' }}>Credit (₹)</th>
                    <th style={{ padding: '14px 16px', textAlign: 'right' }}>Balance (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerData?.data && ledgerData.data.length > 0 ? ledgerData.data.map((row: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '14px 16px' }}>{row.date || row.transaction_date}</td>
                      <td style={{ padding: '14px 16px' }}>{row.particulars || row.narration}</td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }} className="mono loss">
                        {row.debit > 0 ? `₹${row.debit?.toFixed(2)}` : '-'}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }} className="mono profit">
                        {row.credit > 0 ? `₹${row.credit?.toFixed(2)}` : '-'}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }} className="mono">₹{row.balance?.toFixed(2)}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={5} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No ledger debit/credit entries found for date range.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Ledger Cards View */}
            <div className="mobile-cards-view" style={{ padding: '12px' }}>
              {ledgerData?.data && ledgerData.data.length > 0 ? ledgerData.data.map((row: any, i: number) => (
                <div key={i} className="mobile-holding-card">
                  <div className="mobile-card-row-top">
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{row.particulars || row.narration}</div>
                      <div className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{row.date || row.transaction_date}</div>
                    </div>
                    <div className="mono" style={{ fontSize: '13.5px', fontWeight: 800, color: row.credit > 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                      {row.credit > 0 ? `+₹${row.credit?.toFixed(2)}` : `-₹${row.debit?.toFixed(2)}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', paddingTop: '4px', borderTop: '1px solid var(--glass-border)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Account Balance:</span>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>₹{row.balance?.toFixed(2)}</span>
                  </div>
                </div>
              )) : (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                  No ledger records found.
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && activeTab === 'today' && (
          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('transaction_type')}>Side {renderSortIcon('transaction_type')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('average_price')}>Price {renderSortIcon('average_price')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange_timestamp')}>Time {renderSortIcon('exchange_timestamp')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('account_id')}>Account {renderSortIcon('account_id')}</th>
                  </tr>
                </thead>
                <tbody>
                  {todayTrades.length > 0 ? sortData(todayTrades).map((row: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={row.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                          {row.transaction_type}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }} className="mono">{row.quantity}</td>
                      <td style={{ padding: '14px 16px' }} className="mono">₹{row.average_price?.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px' }}>{row.product}</td>
                      <td style={{ padding: '14px 16px' }}>{row.exchange_timestamp ? new Date(row.exchange_timestamp).toLocaleTimeString() : '-'}</td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }}>{row.account_id}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No trades executed today. Market order executions will appear here in real-time.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View for Today's Trades */}
            <div className="mobile-cards-view" style={{ padding: '12px' }}>
              {todayTrades.length > 0 ? sortData(todayTrades).map((row: any, i: number) => (
                <div key={i} className="mobile-holding-card">
                  <div className="mobile-card-row-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>{row.tradingsymbol}</span>
                      <span className={row.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 800 }}>
                        {row.transaction_type}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      ₹{row.average_price?.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', fontSize: '11px', paddingTop: '6px', borderTop: '1px solid var(--glass-border)' }}>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>QTY</div>
                      <div className="mono" style={{ fontWeight: 700 }}>{row.quantity}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>PRODUCT</div>
                      <div style={{ fontWeight: 600 }}>{row.product}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px' }}>TIME</div>
                      <div className="mono" style={{ fontSize: '10px' }}>{row.exchange_timestamp ? new Date(row.exchange_timestamp).toLocaleTimeString() : '-'}</div>
                    </div>
                  </div>
                </div>
              )) : (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                  No trades executed today.
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && activeTab === 'funds' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Consolidated Summary Cards */}
            {fundData?.data && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
                {Object.entries(fundData.data).map(([key, val]: [string, any]) => {
                  if (typeof val !== 'number') return null;
                  return (
                    <div key={key} className="glass-card" style={{ padding: '20px 24px' }}>
                      <h4 style={{ color: 'var(--text-muted)', marginBottom: '8px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 1 }}>
                        {key.replace(/_/g, ' ')}
                      </h4>
                      <div className="mono" style={{ fontSize: '22px', fontWeight: 800, color: key.includes('cash') ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                        ₹{val?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Individual Account Margin Breakdowns */}
            {((fundData?.margins && fundData.margins.length > 0) || marginsData.length > 0) && (
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>
                  Broker Account Margins & Collateral
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                  {(fundData?.margins && fundData.margins.length > 0 ? fundData.margins : marginsData).map((m: any, idx: number) => {
                    const cash = m.available_cash ?? m.availableCash ?? 0;
                    const used = m.used_margin ?? m.usedMargin ?? 0;
                    const collateral = m.total_collateral ?? m.totalCollateral ?? 0;

                    return (
                      <div key={idx} className="glass-card" style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                          <h4 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)', fontWeight: 700 }}>
                            {(m.broker || 'BROKER').toUpperCase()} Vault
                          </h4>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--accent-cyan)', background: 'rgba(0,245,212,0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                            {m.account_id || m.accountId || 'UNKNOWN'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Available Cash</span>
                            <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 800, fontSize: 16 }}>
                              ₹{cash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Used Margin</span>
                            <span className="mono" style={{ fontWeight: 700, fontSize: 14, color: used > 0 ? 'var(--loss-red)' : 'var(--text-primary)' }}>
                              ₹{used.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Collateral Value</span>
                            <span className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                              ₹{collateral.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
