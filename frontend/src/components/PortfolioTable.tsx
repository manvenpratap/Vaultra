import React, { useState, useMemo } from 'react';
import { Holding, Position } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { ChevronDown, ChevronRight, Search, Info, RefreshCw } from 'lucide-react';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
import { convertPosition } from '../utils/api';
import './PortfolioTable.css';

interface PortfolioTableProps {
  data: (Holding | Position | any)[];
  type: 'holdings' | 'positions';
  onQuickTrade?: (symbol: string) => void;
  onRefresh?: () => void;
}

export function PortfolioTable({ data, type: _type, onQuickTrade, onRefresh }: PortfolioTableProps) {
  const [converting, setConverting] = useState<string | null>(null);

  const handleConvert = async (item: any) => {
    try {
      setConverting(item.symbol);
      await convertPosition({
        account_id: item.accountId ?? item.account_id,
        exchange: item.exchange || 'NSE',
        tradingsymbol: item.symbol,
        transaction_type: item.transaction_type || (item.qty > 0 ? 'BUY' : 'SELL'),
        position_type: 'day',
        quantity: Math.abs(item.qty ?? item.total_qty ?? 0),
        old_product: 'MIS',
        new_product: 'CNC'
      });
      if (onRefresh) onRefresh();
      alert('Position converted successfully');
    } catch (err: any) {
      alert(`Conversion failed: ${err.message}`);
    } finally {
      setConverting(null);
    }
  };
  const [filter, setFilter] = useState('');
  const [sortCol, setSortCol] = useState<string>('symbol');
  const [sortAsc, setSortAsc] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);

  // Group by symbol
  const groupedData = useMemo(() => {
    const groups: Record<string, any[]> = {};
    data.forEach(item => {
      if (!item || !item.symbol) return;
      if (!groups[item.symbol]) groups[item.symbol] = [];
      groups[item.symbol].push(item);
    });

    return Object.entries(groups).map(([symbol, items]) => {
      const totalQty = items.reduce((sum, i) => sum + (i.qty ?? i.total_qty ?? 0), 0);
      const avgPrice = totalQty > 0 
        ? items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0) / totalQty
        : 0;
      const currentPrice = items[0].currentPrice ?? items[0].current_price ?? 0;
      const totalPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
      const totalInvested = avgPrice * totalQty;
      const pnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

      return {
        symbol,
        qty: totalQty,
        avgPrice,
        currentPrice,
        pnl: totalPnl,
        pnlPct,
        items
      };
    });
  }, [data]);

  const filteredAndSorted = useMemo(() => {
    let result = groupedData;
    if (filter) {
      const lowerFilter = filter.toLowerCase();
      result = result.filter(g => g.symbol.toLowerCase().includes(lowerFilter));
    }
    
    result.sort((a: any, b: any) => {
      const valA = a[sortCol];
      const valB = b[sortCol];
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    return result;
  }, [groupedData, filter, sortCol, sortAsc]);

  const handleSort = (col: string) => {
    if (sortCol === col) setSortAsc(!sortAsc);
    else {
      setSortCol(col);
      setSortAsc(true);
    }
  };

  const toggleExpand = (symbol: string) => {
    const newSet = new Set(expandedRows);
    if (newSet.has(symbol)) newSet.delete(symbol);
    else newSet.add(symbol);
    setExpandedRows(newSet);
  };

  return (
    <div className="glass-card portfolio-table-container">
      <div className="table-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input 
            type="text" 
            placeholder="Filter symbols..." 
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />
        </div>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th></th>
              <th onClick={() => handleSort('symbol')} className="sortable">Symbol</th>
              <th onClick={() => handleSort('qty')} className="sortable right-align">Total Qty</th>
              <th onClick={() => handleSort('avgPrice')} className="sortable right-align">Avg Price</th>
              <th onClick={() => handleSort('currentPrice')} className="sortable right-align">LTP</th>
              <th onClick={() => handleSort('pnl')} className="sortable right-align">P&L</th>
              <th onClick={() => handleSort('pnlPct')} className="sortable right-align">P&L %</th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-state">No stock holdings found.</td>
              </tr>
            ) : (
              filteredAndSorted.map(group => (
                <React.Fragment key={group.symbol}>
                  <tr 
                    className={`group-row ${getPnlClass(group.pnl)}-row`}
                    onClick={() => toggleExpand(group.symbol)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="expand-cell">
                      {expandedRows.has(group.symbol) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </td>
                    <td className="font-bold mono" style={{ fontSize: '14px', color: '#ffffff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>{group.symbol}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSymbolAnalytics(group.symbol);
                          }}
                          style={{
                            background: 'rgba(0, 245, 212, 0.1)',
                            border: '1px solid rgba(0, 245, 212, 0.3)',
                            color: 'var(--accent-cyan)',
                            borderRadius: '4px',
                            padding: '2px 6px',
                            fontSize: '10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            cursor: 'pointer'
                          }}
                          title="Open Fundamental & Technical Analytics"
                        >
                          <Info size={11} /> Analytics
                        </button>
                      </div>
                    </td>
                    <td className="mono right-align">{group.qty}</td>
                    <td className="mono right-align">{formatCurrency(group.avgPrice)}</td>
                    <td className="mono right-align">{formatCurrency(group.currentPrice)}</td>
                    <td className={`mono right-align ${getPnlClass(group.pnl)}`}>{formatCurrency(group.pnl)}</td>
                    <td className={`mono right-align ${getPnlClass(group.pnl)}`}>{formatPercent(group.pnlPct)}</td>
                  </tr>
                  
                  {expandedRows.has(group.symbol) && group.items.map((item, idx) => {
                    const itemQty = item.qty ?? item.total_qty ?? 0;
                    const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                    const itemPnl = item.pnl ?? item.total_pnl ?? 0;
                    const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? ((itemQty * itemAvg > 0) ? (itemPnl / (itemQty * itemAvg) * 100) : 0);
                    const itemAcc = item.accountId ?? item.account_id ?? item.broker ?? 'broker';

                    return (
                      <tr key={`${group.symbol}-${idx}`} className="sub-row">
                        <td></td>
                        <td>
                          <span className="account-badge">
                            {itemAcc} ({item.broker || 'zerodha'})
                          </span>
                        </td>
                        <td className="mono right-align">{itemQty}</td>
                        <td className="mono right-align">{formatCurrency(itemAvg)}</td>
                        <td className="mono right-align">
                          {_type === 'positions' && item.product === 'MIS' && (
                            <button
                              onClick={() => handleConvert(item)}
                              disabled={converting === item.symbol}
                              style={{
                                background: 'rgba(255, 159, 28, 0.1)',
                                border: '1px solid rgba(255, 159, 28, 0.3)',
                                color: 'var(--accent-amber)',
                                borderRadius: '4px',
                                padding: '2px 6px',
                                fontSize: '10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                marginLeft: '8px'
                              }}
                            >
                              <RefreshCw size={11} /> {converting === item.symbol ? 'Converting...' : 'Convert to CNC'}
                            </button>
                          )}
                          {_type !== 'positions' || item.product !== 'MIS' ? '-' : null}
                        </td>
                        <td className={`mono right-align ${getPnlClass(itemPnl)}`}>{formatCurrency(itemPnl)}</td>
                        <td className={`mono right-align ${getPnlClass(itemPnlPct)}`}>
                          {formatPercent(itemPnlPct)}
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Fundamental & Technical Details Modal */}
      {selectedSymbolAnalytics && (
        <InstrumentDetailsModal
          symbol={selectedSymbolAnalytics}
          onClose={() => setSelectedSymbolAnalytics(null)}
          onQuickTrade={onQuickTrade}
        />
      )}
    </div>
  );
}
