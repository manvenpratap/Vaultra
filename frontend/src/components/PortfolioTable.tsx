import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Holding, Position } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { ChevronDown, ChevronRight, Search, Info, RefreshCw, Sparkles, TrendingUp, TrendingDown, Minus, Loader2, AlignJustify, LayoutList, GanttChart } from 'lucide-react';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
import { convertPosition, analyzeSymbolAI } from '../utils/api';
import './PortfolioTable.css';

interface PortfolioTableProps {
  data: (Holding | Position | any)[];
  type: 'holdings' | 'positions';
  onQuickTrade?: (symbol: string) => void;
  onRefresh?: () => void;
}

// ─── AI Recommendation Pill Component ────────────────────────────────────────
// Fetches analysis lazily once the component mounts (with per-symbol cache).

const recCache: Record<string, any> = {};

type RecStatus = 'idle' | 'loading' | 'done' | 'error';

function AIRecommendationPill({ symbol }: { symbol: string }) {
  const [status, setStatus] = useState<RecStatus>('idle');
  const [rec, setRec] = useState<any | null>(recCache[symbol] ?? null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hasFetched = useRef(false);

  useEffect(() => {
    if (recCache[symbol]) {
      setRec(recCache[symbol]);
      setStatus('done');
      return;
    }
    if (hasFetched.current) return;
    hasFetched.current = true;

    setStatus('loading');
    analyzeSymbolAI(symbol)
      .then((data: any) => {
        recCache[symbol] = data;
        setRec(data);
        setStatus('done');
      })
      .catch(() => setStatus('error'));
  }, [symbol]);

  // Close tooltip on outside click
  useEffect(() => {
    if (!tooltipVisible) return;
    const handler = (e: MouseEvent) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target as Node)) {
        setTooltipVisible(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [tooltipVisible]);

  // ── Loading state
  if (status === 'idle' || status === 'loading') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-muted)', fontSize: '11px' }}>
        <Loader2 size={12} className="spin" />
        <span>Analyzing…</span>
      </div>
    );
  }

  // ── Error state
  if (status === 'error' || !rec) {
    return <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>—</span>;
  }

  const action: string = rec.action ?? 'NEUTRAL';
  const confidence: number = rec.confidence ?? 0;
  const target: number = rec.target ?? 0;
  const cmp: number = rec.cmp ?? 0;
  const roi: number = rec.potential_roi ?? 0;
  const reasons: string[] = rec.reasoning ?? [];

  // Color & icon mapping
  const styleMap: Record<string, { bg: string; border: string; color: string; label: string }> = {
    STRONG_BUY: { bg: 'color-mix(in srgb, var(--profit-green) 15%, transparent)', border: 'color-mix(in srgb, var(--profit-green) 40%, transparent)', color: 'var(--profit-green)', label: 'STRONG BUY' },
    BUY:        { bg: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-cyan) 25%, transparent)', color: 'var(--accent-cyan)', label: 'BUY' },
    NEUTRAL:    { bg: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-amber) 25%, transparent)', color: 'var(--accent-amber)', label: 'HOLD' },
    SELL:       { bg: 'color-mix(in srgb, var(--loss-red) 15%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 25%, transparent)', color: 'var(--loss-red)', label: 'SELL' },
    STRONG_SELL:{ bg: 'color-mix(in srgb, var(--loss-red) 25%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 40%, transparent)', color: 'var(--loss-red)', label: 'STRONG SELL' },
  };

  const s = styleMap[action] ?? styleMap['NEUTRAL'];

  const IconComponent =
    action.includes('BUY') ? TrendingUp :
    action.includes('SELL') ? TrendingDown :
    Minus;

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }} ref={tooltipRef}>
      {/* Pill */}
      <button
        onClick={(e) => { e.stopPropagation(); setTooltipVisible(v => !v); }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 9px',
          borderRadius: '20px',
          background: s.bg,
          border: `1px solid ${s.border}`,
          color: s.color,
          fontSize: '11px',
          fontWeight: 700,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          fontFamily: 'var(--font-mono, monospace)',
        }}
        title="Click to see AI reasoning"
      >
        <IconComponent size={11} />
        {s.label}
        <span style={{ opacity: 0.75, fontWeight: 500, marginLeft: '2px' }}>
          {confidence.toFixed(0)}%
        </span>
      </button>

      {/* Tooltip Popover */}
      {tooltipVisible && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            zIndex: 9999,
            top: 'calc(100% + 8px)',
            right: 0,
            width: '300px',
            background: 'var(--bg-card, #1a1a2e)',
            border: `1px solid ${s.border}`,
            borderRadius: '10px',
            padding: '14px 16px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(16px)',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={13} color="var(--accent-cyan)" />
              <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-primary)' }}>
                AI Analysis · {symbol}
              </span>
            </div>
            <span style={{
              padding: '2px 8px', borderRadius: '20px',
              background: s.bg, border: `1px solid ${s.border}`,
              color: s.color, fontSize: '10px', fontWeight: 700
            }}>
              {s.label} · {confidence.toFixed(0)}%
            </span>
          </div>

          {/* Price targets */}
          {cmp > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
              <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '6px', padding: '8px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>Current Price</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)', fontSize: '13px' }}>
                  ₹{cmp.toFixed(2)}
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '6px', padding: '8px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>Target Price</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: s.color, fontSize: '13px' }}>
                  ₹{target.toFixed(2)}
                  {roi !== 0 && (
                    <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.8 }}>
                      ({roi > 0 ? '+' : ''}{roi.toFixed(1)}%)
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reasoning */}
          {reasons.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                AI Reasoning
              </div>
              {reasons.slice(0, 3).map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: '6px', marginBottom: '5px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  <span style={{ color: s.color, flexShrink: 0, marginTop: '1px' }}>›</span>
                  <span>{r}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: '10px', fontSize: '9.5px', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.6 }}>
            Based on real-time technical analysis • Not financial advice
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main PortfolioTable ──────────────────────────────────────────────────────

export function PortfolioTable({ data, type: _type, onQuickTrade, onRefresh }: PortfolioTableProps) {
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>('default');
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

      return { symbol, qty: totalQty, avgPrice, currentPrice, pnl: totalPnl, pnlPct, items };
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
    else { setSortCol(col); setSortAsc(true); }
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
            placeholder="Filter symbols…"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
            <Sparkles size={12} color="var(--accent-cyan)" />
            <span>AI recommendations load live per holding</span>
          </div>
        </div>
      </div>

      <div className="table-wrapper" data-density={density}>
        <table data-density={density}>
          <thead>
            <tr>
              <th></th>
              <th onClick={() => handleSort('symbol')} className="sortable">Symbol {sortCol === 'symbol' ? (sortAsc ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('qty')} className="sortable right-align">Total Qty {sortCol === 'qty' ? (sortAsc ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('avgPrice')} className="sortable right-align">Avg Price {sortCol === 'avgPrice' ? (sortAsc ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('currentPrice')} className="sortable right-align">LTP {sortCol === 'currentPrice' ? (sortAsc ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('pnl')} className="sortable right-align">P&amp;L {sortCol === 'pnl' ? (sortAsc ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('pnlPct')} className="sortable right-align">P&amp;L % {sortCol === 'pnlPct' ? (sortAsc ? '↑' : '↓') : ''}</th>
              {/* New AI Recommendation column — only for holdings, not positions */}
              {_type === 'holdings' && (
                <th style={{ minWidth: '148px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Sparkles size={12} color="var(--accent-cyan)" />
                    AI Recommendation
                  </div>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={_type === 'holdings' ? 8 : 7} className="empty-state">
                  No stock holdings found.
                </td>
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

                    {/* Symbol cell — clean, no tag clutter */}
                    <td className="font-bold mono" style={{ fontSize: '14px', color: '#ffffff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{group.symbol}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSymbolAnalytics(group.symbol);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            padding: '2px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            borderRadius: '3px',
                            opacity: 0.6,
                            transition: 'opacity 0.15s',
                          }}
                          onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
                          onMouseLeave={e => (e.currentTarget.style.opacity = '0.6')}
                          title="Open Fundamental & Technical Analytics"
                        >
                          <Info size={13} />
                        </button>
                      </div>
                    </td>

                    <td className="mono right-align">{group.qty}</td>
                    <td className="mono right-align">{formatCurrency(group.avgPrice)}</td>
                    <td className="mono right-align">{formatCurrency(group.currentPrice)}</td>
                    <td className={`mono right-align ${getPnlClass(group.pnl)}`}>{formatCurrency(group.pnl)}</td>
                    <td className={`mono right-align ${getPnlClass(group.pnl)}`}>{formatPercent(group.pnlPct)}</td>

                    {/* AI Recommendation pill */}
                    {_type === 'holdings' && (
                      <td style={{ verticalAlign: 'middle' }}>
                        <AIRecommendationPill symbol={group.symbol} />
                      </td>
                    )}
                  </tr>

                  {expandedRows.has(group.symbol) && group.items.map((item: any, idx: number) => {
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
                              <RefreshCw size={11} /> {converting === item.symbol ? 'Converting…' : 'Convert to CNC'}
                            </button>
                          )}
                          {_type !== 'positions' || item.product !== 'MIS' ? '-' : null}
                        </td>
                        <td className={`mono right-align ${getPnlClass(itemPnl)}`}>{formatCurrency(itemPnl)}</td>
                        <td className={`mono right-align ${getPnlClass(itemPnlPct)}`}>
                          {formatPercent(itemPnlPct)}
                        </td>
                        {/* Empty cell in sub-rows to keep column alignment */}
                        {_type === 'holdings' && <td></td>}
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
