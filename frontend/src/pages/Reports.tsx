import { useState, useEffect } from 'react';
import { 
  fetchPnlReport, 
  fetchTradebook, 
  fetchLedger, 
  fetchFundBalance, 
  fetchTodayTrades,
  fetchAccounts
} from '../utils/api';
import { Account } from '../types';

export function Reports() {
  const [activeTab, setActiveTab] = useState<'pnl' | 'tradebook' | 'ledger' | 'today' | 'funds'>('pnl');
  
  // Filters
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('ALL');
  const [segment, setSegment] = useState<string>('ALL');
  
  // Data states
  const [pnlData, setPnlData] = useState<any>(null);
  const [tradebookData, setTradebookData] = useState<any>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [todayTrades, setTodayTrades] = useState<any[]>([]);
  const [fundData, setFundData] = useState<any>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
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

    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const accs = await fetchAccounts();
      setAccounts(accs);
    } catch (err) {
      console.error('Failed to load accounts', err);
    }
  };

  const loadData = async () => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    setSortConfig(null);
    try {
      if (activeTab === 'pnl') {
        const data = await fetchPnlReport(fromDate, toDate, segment === 'ALL' ? undefined : segment, accountId);
        setPnlData(data);
      } else if (activeTab === 'tradebook') {
        const data = await fetchTradebook(fromDate, toDate, segment === 'ALL' ? undefined : segment, accountId);
        setTradebookData(data);
      } else if (activeTab === 'ledger') {
        const data = await fetchLedger(fromDate, toDate, accountId);
        setLedgerData(data);
      } else if (activeTab === 'today') {
        const data = await fetchTodayTrades(accountId);
        setTodayTrades(data);
      } else if (activeTab === 'funds') {
        const data = await fetchFundBalance(accountId);
        setFundData(data);
      }
    } catch (err) {
      console.error('Failed to load report data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (fromDate && toDate) {
      loadData();
    }
  }, [activeTab, fromDate, toDate, accountId, segment]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortData = (data: any[]) => {
    if (!sortConfig) return data;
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
      return sortConfig.direction === 'asc' ? ' ↑' : ' ↓';
    }
    return '';
  };

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Reports & Tax</h1>
      </header>
      
      <div className="glass-card" style={{ padding: '16px', marginBottom: '24px', display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>From Date</label>
          <input 
            type="date" 
            value={fromDate} 
            onChange={(e) => setFromDate(e.target.value)}
            style={{ padding: '8px', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-light)' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>To Date</label>
          <input 
            type="date" 
            value={toDate} 
            onChange={(e) => setToDate(e.target.value)}
            style={{ padding: '8px', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-light)' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Account</label>
          <select 
            value={accountId} 
            onChange={(e) => setAccountId(e.target.value)}
            style={{ padding: '8px', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-light)' }}
          >
            <option value="ALL">All Accounts</option>
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>{acc.label} ({acc.broker})</option>
            ))}
          </select>
        </div>
        {(activeTab === 'pnl' || activeTab === 'tradebook') && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <label style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '4px' }}>Segment</label>
            <select 
              value={segment} 
              onChange={(e) => setSegment(e.target.value)}
              style={{ padding: '8px', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-light)' }}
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
        <div style={{ marginTop: '20px' }}>
          <button className="btn-primary" onClick={loadData} disabled={loading}>
            {loading ? 'Loading...' : 'Apply Filters'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-light)', marginBottom: '24px' }}>
        {[
          { id: 'pnl', label: 'P&L Report' },
          { id: 'tradebook', label: 'Tradebook' },
          { id: 'ledger', label: 'Ledger' },
          { id: 'today', label: 'Today\'s Trades' },
          { id: 'funds', label: 'Fund Balance' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              padding: '12px 24px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab.id ? '2px solid var(--accent-amber)' : '2px solid transparent',
              color: activeTab === tab.id ? 'var(--accent-amber)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: activeTab === tab.id ? 600 : 400
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="tab-content">
        {loading && <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading data...</div>}
        
        {!loading && activeTab === 'pnl' && pnlData && (
          <div>
            <div className="glass-card" style={{ padding: '24px', marginBottom: '24px', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--text-secondary)', marginBottom: '8px', fontSize: '14px' }}>Total Realized P&L</h3>
              <div className="mono" style={{ 
                fontSize: '32px', 
                color: pnlData.total_realized_pnl >= 0 ? 'var(--color-success)' : 'var(--color-danger)' 
              }}>
                {pnlData.total_realized_pnl >= 0 ? '+' : ''}{pnlData.total_realized_pnl?.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
              </div>
            </div>
            
            <div className="glass-card">
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-secondary)', fontSize: '12px' }}>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('segment')}>Segment {renderSortIcon('segment')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('buy_qty')}>Buy Qty {renderSortIcon('buy_qty')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('buy_value')}>Buy Value {renderSortIcon('buy_value')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('sell_qty')}>Sell Qty {renderSortIcon('sell_qty')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('sell_value')}>Sell Value {renderSortIcon('sell_value')}</th>
                      <th style={{ padding: '12px', cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('realized_pnl')}>Realized P&L {renderSortIcon('realized_pnl')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pnlData.data && pnlData.data.length > 0 ? sortData(pnlData.data).map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '12px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '12px' }}>{row.exchange}</td>
                        <td style={{ padding: '12px' }}>{row.segment}</td>
                        <td style={{ padding: '12px' }} className="mono">{row.buy_qty}</td>
                        <td style={{ padding: '12px' }} className="mono">₹{row.buy_value?.toFixed(2)}</td>
                        <td style={{ padding: '12px' }} className="mono">{row.sell_qty}</td>
                        <td style={{ padding: '12px' }} className="mono">₹{row.sell_value?.toFixed(2)}</td>
                        <td style={{ padding: '12px', textAlign: 'right' }} className={`mono ${row.realized_pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                           {row.realized_pnl >= 0 ? '+' : ''}{row.realized_pnl?.toFixed(2)}
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>No P&L data found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {!loading && activeTab === 'tradebook' && tradebookData && (
          <div className="glass-card">
            <div style={{ padding: '16px', borderBottom: '1px solid var(--border-light)' }}>
              <input 
                type="text" 
                placeholder="Search Symbol..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px', borderRadius: '4px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-light)', width: '250px' }}
              />
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-secondary)', fontSize: '12px' }}>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('trade_id')}>Trade ID {renderSortIcon('trade_id')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('tx_type')}>Side {renderSortIcon('tx_type')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('price')}>Price {renderSortIcon('price')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('trade_date')}>Trade Date {renderSortIcon('trade_date')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tradebookData.data && tradebookData.data.length > 0 ? 
                    sortData(tradebookData.data)
                      .filter((r: any) => !searchQuery || r.tradingsymbol?.toLowerCase().includes(searchQuery.toLowerCase()))
                      .map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '12px', fontSize: '12px', color: 'var(--text-secondary)' }} className="mono">{row.trade_id}</td>
                        <td style={{ padding: '12px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '12px' }}>{row.exchange}</td>
                        <td style={{ padding: '12px' }}>
                          <span className={row.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>
                            {row.tx_type}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }} className="mono">{row.quantity}</td>
                        <td style={{ padding: '12px' }} className="mono">₹{row.price?.toFixed(2)}</td>
                        <td style={{ padding: '12px' }}>{row.trade_date}</td>
                        <td style={{ padding: '12px' }}>{row.product}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>No tradebook data found.</td></tr>
                    )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && activeTab === 'ledger' && ledgerData && (
          <div className="glass-card">
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-secondary)', fontSize: '12px' }}>
                    <th style={{ padding: '12px' }}>Date</th>
                    <th style={{ padding: '12px' }}>Particulars</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>Debit</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>Credit</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerData.data && ledgerData.data.length > 0 ? ledgerData.data.map((row: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: '12px' }}>{row.date || row.transaction_date}</td>
                      <td style={{ padding: '12px' }}>{row.particulars || row.narration}</td>
                      <td style={{ padding: '12px', textAlign: 'right' }} className="mono text-danger">
                        {row.debit > 0 ? `₹${row.debit?.toFixed(2)}` : '-'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right' }} className="mono text-success">
                        {row.credit > 0 ? `₹${row.credit?.toFixed(2)}` : '-'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right' }} className="mono">₹{row.balance?.toFixed(2)}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>No ledger entries found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && activeTab === 'today' && (
          <div className="glass-card">
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-secondary)', fontSize: '12px' }}>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('transaction_type')}>Side {renderSortIcon('transaction_type')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('average_price')}>Price {renderSortIcon('average_price')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('exchange_timestamp')}>Time {renderSortIcon('exchange_timestamp')}</th>
                    <th style={{ padding: '12px', cursor: 'pointer' }} onClick={() => handleSort('account_id')}>Account {renderSortIcon('account_id')}</th>
                  </tr>
                </thead>
                <tbody>
                  {todayTrades.length > 0 ? sortData(todayTrades).map((row: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: '12px' }}><strong>{row.tradingsymbol}</strong></td>
                      <td style={{ padding: '12px' }}>
                        <span className={row.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' }}>
                          {row.transaction_type}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }} className="mono">{row.quantity}</td>
                      <td style={{ padding: '12px' }} className="mono">₹{row.average_price?.toFixed(2)}</td>
                      <td style={{ padding: '12px' }}>{row.product}</td>
                      <td style={{ padding: '12px' }}>{new Date(row.exchange_timestamp).toLocaleTimeString()}</td>
                      <td style={{ padding: '12px', fontSize: '12px' }}>{row.account_id}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>No trades executed today.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && activeTab === 'funds' && fundData && fundData.data && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px' }}>
            {Object.entries(fundData.data).map(([key, val]: [string, any]) => {
              if (typeof val !== 'number') return null;
              return (
                <div key={key} className="glass-card" style={{ padding: '24px' }}>
                  <h4 style={{ color: 'var(--text-secondary)', marginBottom: '12px', fontSize: '14px', textTransform: 'capitalize' }}>
                    {key.replace(/_/g, ' ')}
                  </h4>
                  <div className="mono" style={{ fontSize: '24px' }}>
                    ₹{val?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
