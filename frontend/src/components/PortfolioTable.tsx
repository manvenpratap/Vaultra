import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Holding, Position, Account } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { 
  ChevronDown, ChevronUp, ChevronRight, Search, Info, RefreshCw, Sparkles, 
  TrendingUp, TrendingDown, Minus, Loader2, AlignJustify, LayoutList, 
  GanttChart, Users, User, Tag
} from 'lucide-react';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
import { convertPosition, analyzeSymbolAI } from '../utils/api';
import './PortfolioTable.css';

interface PortfolioTableProps {
  data: (Holding | Position | any)[];
  type: 'holdings' | 'positions';
  onQuickTrade?: (symbol: string, side?: 'BUY' | 'SELL', price?: number) => void;
  onRefresh?: () => void;
  accounts?: Account[];
  selectedAccountId?: string;
}

// ─── AI Recommendation Pill Component ────────────────────────────────────────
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

  if (status === 'idle' || status === 'loading') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-muted)', fontSize: '11px' }}>
        <Loader2 size={12} className="spin" />
        <span>Analyzing…</span>
      </div>
    );
  }

  if (status === 'error' || !rec) {
    return <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>—</span>;
  }

  const action: string = rec.action ?? 'NEUTRAL';
  const confidence: number = rec.confidence ?? 0;
  const target: number = rec.target ?? 0;
  const cmp: number = rec.cmp ?? 0;
  const roi: number = rec.potential_roi ?? 0;
  const reasons: string[] = rec.reasoning ?? [];

  const styleMap: Record<string, { bg: string; border: string; color: string; label: string }> = {
    STRONG_BUY: { bg: 'color-mix(in srgb, var(--profit-green) 15%, transparent)', border: 'color-mix(in srgb, var(--profit-green) 40%, transparent)', color: 'var(--profit-green)', label: 'STRONG BUY' },
    BUY:        { bg: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-cyan) 25%, transparent)', color: 'var(--accent-cyan)', label: 'BUY' },
    NEUTRAL:    { bg: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-amber) 25%, transparent)', color: 'var(--accent-amber)', label: 'HOLD' },
    SELL:       { bg: 'color-mix(in srgb, var(--loss-red) 15%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 25%, transparent)', color: 'var(--loss-red)', label: 'SELL' },
    STRONG_SELL:{ bg: 'color-mix(in srgb, var(--loss-red) 25%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 40%, transparent)', color: 'var(--loss-red)', label: 'STRONG SELL' },
  };

  const s = styleMap[action] ?? styleMap['NEUTRAL'];
  const IconComponent = action.includes('BUY') ? TrendingUp : action.includes('SELL') ? TrendingDown : Minus;

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }} ref={tooltipRef}>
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

// ─── Main PortfolioTable Component ────────────────────────────────────────────

export function PortfolioTable({ data, type: _type, onQuickTrade, onRefresh, accounts = [], selectedAccountId: _selectedAccountId = 'ALL' }: PortfolioTableProps) {
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>('default');
  const [groupBy, setGroupBy] = useState<'account' | 'symbol'>('account');
  const [converting, setConverting] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [sortCol, setSortCol] = useState<string>('symbol');
  const [sortAsc, setSortAsc] = useState(true);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);

  const getAccountLabel = (accId: string) => {
    const found = accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found ? `${found.label} · ${found.broker.toUpperCase()} · ${found.userId}` : accId;
  };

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

  // Group by Account
  const dataByAccount = useMemo(() => {
    const groups: Record<string, any[]> = {};
    const filteredData = filter 
      ? data.filter(i => (i.symbol || '').toLowerCase().includes(filter.toLowerCase()))
      : data;

    filteredData.forEach(item => {
      if (!item || !item.symbol) return;
      const key = item.accountId || item.account_id || item.broker || 'Default Vault';
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });

    return groups;
  }, [data, filter]);

  // Group by Symbol (Consolidated View)
  const dataBySymbol = useMemo(() => {
    const groups: Record<string, any[]> = {};
    const filteredData = filter 
      ? data.filter(i => (i.symbol || '').toLowerCase().includes(filter.toLowerCase()))
      : data;

    filteredData.forEach(item => {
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
  }, [data, filter]);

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

  const isHoldings = _type === 'holdings';

  return (
    <div className="glass-card portfolio-table-container">
      {/* ── Toolbar: Search, Group By Mode, Density & Info ── */}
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          {/* Group By Switcher */}
          <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '2px', border: '1px solid var(--border-subtle)' }}>
            <button 
              className={`mode-btn ${groupBy === 'account' ? 'active' : ''}`}
              onClick={() => setGroupBy('account')}
              style={{ fontSize: '11px', padding: '4px 8px' }}
              title="Group holdings by broker account vaults"
            >
              <Users size={12} /> By Account
            </button>
            <button 
              className={`mode-btn ${groupBy === 'symbol' ? 'active' : ''}`}
              onClick={() => setGroupBy('symbol')}
              style={{ fontSize: '11px', padding: '4px 8px' }}
              title="Group holdings consolidated by symbol"
            >
              <Tag size={12} /> By Symbol
            </button>
          </div>

          {/* Density Control */}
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

          {isHoldings && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
              <Sparkles size={12} color="var(--accent-cyan)" />
              <span>AI recommendations live</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Table Wrapper (Desktop Multi-Column) ── */}
      <div className="table-wrapper desktop-table-view" data-density={density}>
        <table data-density={density}>
          <thead>
            <tr>
              {groupBy === 'symbol' && <th></th>}
              <th onClick={() => handleSort('symbol')} className="sortable">Symbol</th>
              <th onClick={() => handleSort('qty')} className="sortable right-align">Qty</th>
              <th onClick={() => handleSort('avgPrice')} className="sortable right-align">Avg Price</th>
              <th onClick={() => handleSort('currentPrice')} className="sortable right-align">LTP</th>
              <th onClick={() => handleSort('pnl')} className="sortable right-align">P&amp;L</th>
              <th onClick={() => handleSort('pnlPct')} className="sortable right-align">P&amp;L %</th>
              {isHoldings && (
                <th style={{ minWidth: '148px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Sparkles size={12} color="var(--accent-cyan)" />
                    AI Recommendation
                  </div>
                </th>
              )}
              {!isHoldings && <th className="right-align">Product / Action</th>}
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={isHoldings ? 8 : 7} className="empty-state">
                  No {isHoldings ? 'stock holdings' : 'open positions'} found.
                </td>
              </tr>
            ) : groupBy === 'account' ? (
              /* ── Grouped by Account Vaults (Matching Mutual Funds) ── */
              Object.entries(dataByAccount).map(([accId, items]) => {
                const acctInvested = items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
                const acctValue = items.reduce((sum, i) => sum + ((i.currentPrice ?? i.current_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
                const acctPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                return (
                  <React.Fragment key={accId}>
                    {/* Account Section Header */}
                    <tr>
                      <td colSpan={isHoldings ? 7 : 7} style={{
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
                          <span>{getAccountLabel(accId)} &nbsp;·&nbsp; {items.length} {isHoldings ? 'equities' : 'positions'}</span>
                        </div>
                      </td>
                    </tr>

                    {/* Account Stock Rows */}
                    {items.map((item: any, i: number) => {
                      const itemQty = item.qty ?? item.total_qty ?? 0;
                      const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                      const itemCur = item.currentPrice ?? item.current_price ?? 0;
                      const itemPnl = item.pnl ?? item.total_pnl ?? 0;
                      const itemInvested = itemQty * itemAvg;
                      const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? (itemInvested > 0 ? (itemPnl / itemInvested) * 100 : 0);

                      return (
                        <tr key={`${accId}-${item.symbol}-${i}`}>
                          <td className="font-bold mono" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>{item.symbol}</span>
                              <button
                                onClick={() => setSelectedSymbolAnalytics(item.symbol)}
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
                                }}
                                title="View Analytics"
                              >
                                <Info size={12} />
                              </button>
                            </div>
                          </td>
                          <td className="mono right-align">{itemQty}</td>
                          <td className="mono right-align">{formatCurrency(itemAvg)}</td>
                          <td className="mono right-align">{formatCurrency(itemCur)}</td>
                          <td className={`mono right-align ${getPnlClass(itemPnl)}`}>{formatCurrency(itemPnl)}</td>
                          <td className={`mono right-align ${getPnlClass(itemPnlPct)}`}>{formatPercent(itemPnlPct)}</td>

                          {isHoldings && (
                            <td style={{ verticalAlign: 'middle' }}>
                              <AIRecommendationPill symbol={item.symbol} />
                            </td>
                          )}

                          {!isHoldings && (
                            <td className="right-align">
                              {item.product === 'MIS' ? (
                                <button
                                  onClick={() => handleConvert(item)}
                                  disabled={converting === item.symbol}
                                  className="btn-secondary"
                                  style={{
                                    padding: '2px 6px',
                                    fontSize: '10px',
                                    color: 'var(--accent-amber)',
                                    borderColor: 'var(--accent-amber)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                >
                                  <RefreshCw size={10} /> {converting === item.symbol ? 'Converting…' : 'Convert to CNC'}
                                </button>
                              ) : (
                                <span className="badge badge-success" style={{ fontSize: '10px' }}>
                                  {item.product || 'CNC'}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {/* Account Subtotal Row */}
                    <tr style={{ background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                      <td style={{ padding: '6px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>Vault Subtotal</td>
                      <td className="mono right-align" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{items.reduce((s, it) => s + (it.qty ?? it.total_qty ?? 0), 0)}</td>
                      <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px' }}>{formatCurrency(acctInvested)}</td>
                      <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-primary)' }}>{formatCurrency(acctValue)}</td>
                      <td className={`mono right-align ${getPnlClass(acctPnl)}`} style={{ fontWeight: 700, fontSize: '12px' }}>{formatCurrency(acctPnl)}</td>
                      <td className={`mono right-align ${getPnlClass(acctPnl)}`} style={{ fontWeight: 700, fontSize: '12px' }}>{formatPercent(acctPnlPct)}</td>
                      <td></td>
                    </tr>
                  </React.Fragment>
                );
              })
            ) : (
              /* ── Grouped by Symbol (Consolidated View with Expandable Rows) ── */
              dataBySymbol.map(group => (
                <React.Fragment key={group.symbol}>
                  <tr
                    className={`group-row ${getPnlClass(group.pnl)}-row`}
                    onClick={() => toggleExpand(group.symbol)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="expand-cell">
                      {expandedRows.has(group.symbol) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </td>

                    <td className="font-bold mono" style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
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
                          }}
                          title="View Analytics"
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

                    {isHoldings && (
                      <td style={{ verticalAlign: 'middle' }}>
                        <AIRecommendationPill symbol={group.symbol} />
                      </td>
                    )}
                    {!isHoldings && <td className="right-align">-</td>}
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
                            {getAccountLabel(itemAcc)}
                          </span>
                        </td>
                        <td className="mono right-align">{itemQty}</td>
                        <td className="mono right-align">{formatCurrency(itemAvg)}</td>
                        <td className="mono right-align">
                          {!isHoldings && item.product === 'MIS' && (
                            <button
                              onClick={() => handleConvert(item)}
                              disabled={converting === item.symbol}
                              className="btn-secondary"
                              style={{
                                padding: '2px 6px',
                                fontSize: '10px',
                                color: 'var(--accent-amber)',
                                borderColor: 'var(--accent-amber)',
                              }}
                            >
                              <RefreshCw size={10} /> {converting === item.symbol ? 'Converting…' : 'Convert to CNC'}
                            </button>
                          )}
                          {isHoldings || item.product !== 'MIS' ? '-' : null}
                        </td>
                        <td className={`mono right-align ${getPnlClass(itemPnl)}`}>{formatCurrency(itemPnl)}</td>
                        <td className={`mono right-align ${getPnlClass(itemPnlPct)}`}>
                          {formatPercent(itemPnlPct)}
                        </td>
                        <td></td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ── Native Mobile High-Density Cards View (Zero Sideways Scroll) ── */}
      <div className="mobile-cards-view">
        {data.length === 0 ? (
          <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
            No {isHoldings ? 'stock holdings' : 'open positions'} found.
          </div>
        ) : groupBy === 'account' ? (
          Object.entries(dataByAccount).map(([accId, items]) => {
            const acctInvested = items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
            const acctPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
            const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

            return (
              <div key={accId} className="mobile-account-group">
                <div className="mobile-account-group-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <User size={13} color="var(--accent-amber)" />
                    <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                  </div>
                  <span className={`mobile-account-pnl mono ${getPnlClass(acctPnl)}`}>
                    {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                  </span>
                </div>

                <div className="mobile-cards-list">
                  {items.map((item: any, i: number) => {
                    const itemQty = item.qty ?? item.total_qty ?? 0;
                    const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                    const itemCur = item.currentPrice ?? item.current_price ?? 0;
                    const itemPnl = item.pnl ?? item.total_pnl ?? 0;
                    const itemInvested = itemQty * itemAvg;
                    const itemCurVal = itemQty * itemCur;
                    const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? (itemInvested > 0 ? (itemPnl / itemInvested) * 100 : 0);

                    return (
                      <div key={`${accId}-${item.symbol}-${i}`} className="mobile-holding-card">
                        <div className="mobile-card-row-top">
                          <div className="mobile-card-symbol-block">
                            <span className="mobile-card-symbol">{item.symbol}</span>
                            <span className="mobile-card-tag">EQ</span>
                          </div>
                          <div className="mobile-card-ltp-block">
                            <span className="mobile-card-ltp mono">{formatCurrency(itemCur)}</span>
                            <span className={`mobile-card-pct mono ${getPnlClass(itemPnlPct)}`}>
                              {formatPercent(itemPnlPct)}
                            </span>
                          </div>
                        </div>

                        <div className="mobile-card-metrics-grid">
                          <div>
                            <span className="card-metric-label">Qty &amp; Avg</span>
                            <div className="card-metric-value mono">{itemQty} <span style={{ opacity: 0.6 }}>@</span> {formatCurrency(itemAvg)}</div>
                          </div>
                          <div>
                            <span className="card-metric-label">Invested</span>
                            <div className="card-metric-value mono">{formatCurrency(itemInvested)}</div>
                          </div>
                          <div>
                            <span className="card-metric-label">Current Value</span>
                            <div className="card-metric-value mono">{formatCurrency(itemCurVal)}</div>
                          </div>
                          <div>
                            <span className="card-metric-label">Unrealized P&amp;L</span>
                            <div className={`card-metric-value mono bold ${getPnlClass(itemPnl)}`}>
                              {itemPnl >= 0 ? '+' : ''}{formatCurrency(itemPnl)}
                            </div>
                          </div>
                        </div>

                        <div className="mobile-card-footer">
                          {isHoldings ? (
                            <AIRecommendationPill symbol={item.symbol} />
                          ) : (
                            <span className="badge badge-success" style={{ fontSize: '10px' }}>{item.product || 'CNC'}</span>
                          )}

                          <div className="mobile-card-actions">
                            <button 
                              type="button" 
                              className="mobile-action-btn buy"
                              onClick={() => onQuickTrade?.(item.symbol, 'BUY', itemCur)}
                            >
                              BUY
                            </button>
                            <button 
                              type="button" 
                              className="mobile-action-btn sell"
                              onClick={() => onQuickTrade?.(item.symbol, 'SELL', itemCur)}
                            >
                              SELL
                            </button>
                            <button 
                              type="button" 
                              className="mobile-action-btn info"
                              onClick={() => setSelectedSymbolAnalytics(item.symbol)}
                              title="Analytics"
                            >
                              <Info size={13} />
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
        ) : (
          /* Grouped by Symbol for Consolidated View */
          dataBySymbol.map(group => {
            const isExpanded = expandedRows.has(group.symbol);
            return (
              <div key={group.symbol} className="mobile-holding-card">
                <div 
                  className="mobile-card-row-top"
                  onClick={() => toggleExpand(group.symbol)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="mobile-card-symbol-block">
                    <span className="mobile-card-symbol">{group.symbol}</span>
                    <span className="mobile-card-tag">{group.items.length} Vaults</span>
                  </div>
                  <div className="mobile-card-ltp-block">
                    <span className="mobile-card-ltp mono">{formatCurrency(group.currentPrice)}</span>
                    <span className={`mobile-card-pct mono ${getPnlClass(group.pnlPct)}`}>
                      {formatPercent(group.pnlPct)}
                    </span>
                  </div>
                </div>

                <div className="mobile-card-metrics-grid">
                  <div>
                    <span className="card-metric-label">Total Qty</span>
                    <div className="card-metric-value mono">{group.qty}</div>
                  </div>
                  <div>
                    <span className="card-metric-label">Avg Price</span>
                    <div className="card-metric-value mono">{formatCurrency(group.avgPrice)}</div>
                  </div>
                  <div>
                    <span className="card-metric-label">Current Value</span>
                    <div className="card-metric-value mono">{formatCurrency(group.qty * group.currentPrice)}</div>
                  </div>
                  <div>
                    <span className="card-metric-label">Combined P&amp;L</span>
                    <div className={`card-metric-value mono bold ${getPnlClass(group.pnl)}`}>
                      {group.pnl >= 0 ? '+' : ''}{formatCurrency(group.pnl)}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mobile-expanded-vaults">
                    {group.items.map((it: any, idx: number) => {
                      const itQty = it.qty ?? it.total_qty ?? 0;
                      const itAvg = it.avgPrice ?? it.avg_price ?? 0;
                      const itPnl = it.pnl ?? it.total_pnl ?? 0;
                      const itAcc = it.accountId ?? it.account_id ?? it.broker ?? 'broker';
                      return (
                        <div key={idx} className="mobile-vault-breakdown-row">
                          <span className="breakdown-vault-name">{getAccountLabel(itAcc)}</span>
                          <span className="mono">{itQty} @ {formatCurrency(itAvg)}</span>
                          <span className={`mono ${getPnlClass(itPnl)}`}>{formatCurrency(itPnl)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mobile-card-footer">
                  <button 
                    type="button" 
                    className="mobile-expand-toggle-btn"
                    onClick={() => toggleExpand(group.symbol)}
                  >
                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    <span>{isExpanded ? 'Hide Vaults' : 'View Vault Breakdown'}</span>
                  </button>

                  <div className="mobile-card-actions">
                    <button 
                      type="button" 
                      className="mobile-action-btn buy"
                      onClick={() => onQuickTrade?.(group.symbol, 'BUY', group.currentPrice)}
                    >
                      BUY
                    </button>
                    <button 
                      type="button" 
                      className="mobile-action-btn sell"
                      onClick={() => onQuickTrade?.(group.symbol, 'SELL', group.currentPrice)}
                    >
                      SELL
                    </button>
                    <button 
                      type="button" 
                      className="mobile-action-btn info"
                      onClick={() => setSelectedSymbolAnalytics(group.symbol)}
                    >
                      <Info size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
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
