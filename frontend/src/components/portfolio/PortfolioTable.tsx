import React, { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { Holding, Position, Account } from '../../types';
import { formatCurrency, formatPercent, getPnlClass } from '../../utils/formatters';
import {
  ChevronDown, ChevronRight, Search, Info, RefreshCw, Cpu,
  TrendingUp, TrendingDown, Minus, Loader2, AlignJustify, LayoutList,
  GanttChart, Users, Tag, ChevronsDownUp, ChevronsUpDown, X, ArrowUpDown
} from 'lucide-react';
import { convertPosition, analyzeSymbolAI, prefetchInstrumentAnalytics } from '../../utils/api';
import { EmptyState, LoadingState, NoSearchResults } from '../common/StateView';
import { AccountAvatar } from '../common/AccountAvatar';
import { InstrumentLogo } from '../common/InstrumentLogo';
import { useAppModal } from '../../context/AppModalContext';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { ShimmerPrice } from '../common/ShimmerPrice';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import './PortfolioTable.css';

const InstrumentDetailsModal = lazy(() =>
  import('../research/InstrumentDetailsModal').then(m => ({ default: m.InstrumentDetailsModal })),
);

interface PortfolioTableProps {
  data: (Holding | Position | any)[];
  type: 'holdings' | 'positions';
  loading?: boolean;
  onQuickTrade?: (symbol: string, side?: 'BUY' | 'SELL', price?: number, quantity?: number, targetAccount?: string) => void;
  onRefresh?: () => void;
  accounts?: Account[];
  selectedAccountId?: string;
}

// ─── AI Recommendation Pill Component ────────────────────────────────────────
const recCache: Record<string, any> = {};
const recPromiseCache = new Map<string, Promise<any>>();
const _aiPillQueue: Array<() => void> = [];
let _aiPillActive = 0;
const _MAX_AI_PILL_CONCURRENCY = 3;

function fetchAiPillThrottled(symbol: string): Promise<any> {
  if (recCache[symbol]) return Promise.resolve(recCache[symbol]);
  const existing = recPromiseCache.get(symbol);
  if (existing) return existing;

  const p = new Promise<any>((resolve, reject) => {
    const run = () => {
      _aiPillActive++;
      analyzeSymbolAI(symbol)
        .then(data => {
          recCache[symbol] = data;
          resolve(data);
        })
        .catch(reject)
        .finally(() => {
          _aiPillActive--;
          recPromiseCache.delete(symbol);
          const next = _aiPillQueue.shift();
          if (next) next();
        });
    };
    if (_aiPillActive < _MAX_AI_PILL_CONCURRENCY) {
      run();
    } else {
      _aiPillQueue.push(run);
    }
  });
  recPromiseCache.set(symbol, p);
  return p;
}

type RecStatus = 'idle' | 'loading' | 'done' | 'error';

function AIRecommendationPill({ symbol, compact = false }: { symbol: string; compact?: boolean }) {
  const [status, setStatus] = useState<RecStatus>(() => (recCache[symbol] ? 'done' : 'idle'));
  const [rec, setRec] = useState<any | null>(() => recCache[symbol] ?? null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (recCache[symbol]) {
      setRec(recCache[symbol]);
      setStatus('done');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    fetchAiPillThrottled(symbol)
      .then((data: any) => {
        if (cancelled) return;
        setRec(data);
        setStatus('done');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => { cancelled = true; };
  }, [symbol]);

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
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '11px' }}>
        <Loader2 size={11} className="spin" />
        <span style={{ fontSize: '11px' }}>Analyzing…</span>
      </div>
    );
  }

  if (status === 'error' || !rec || rec.status === 'unavailable' || rec.status === 'error') {
    return <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>-</span>;
  }

  const action: string = rec.action ?? 'NEUTRAL';
  const confidence: number = rec.confidence ?? 0;
  const target: number = rec.target ?? 0;
  const cmp: number = rec.cmp ?? 0;
  const roi: number = rec.potential_roi ?? 0;
  const reasons: string[] = rec.reasoning ?? [];

  const styleMap: Record<string, { bg: string; border: string; color: string; label: string }> = {
    STRONG_BUY: { bg: 'color-mix(in srgb, var(--profit-green) 15%, transparent)', border: 'color-mix(in srgb, var(--profit-green) 40%, transparent)', color: 'var(--profit-green)', label: 'STRONG BUY' },
    BUY: { bg: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-cyan) 25%, transparent)', color: 'var(--accent-cyan)', label: 'BUY' },
    NEUTRAL: { bg: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', border: 'color-mix(in srgb, var(--accent-amber) 25%, transparent)', color: 'var(--accent-amber)', label: 'HOLD' },
    SELL: { bg: 'color-mix(in srgb, var(--loss-red) 14%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 25%, transparent)', color: 'color-mix(in srgb, var(--loss-red) 85%, #ffffff)', label: 'SELL' },
    STRONG_SELL: { bg: 'color-mix(in srgb, var(--loss-red) 20%, transparent)', border: 'color-mix(in srgb, var(--loss-red) 40%, transparent)', color: 'color-mix(in srgb, var(--loss-red) 85%, #ffffff)', label: 'STRONG SELL' },
  };

  const s = styleMap[action] ?? styleMap['NEUTRAL'];
  const IconComponent = action.includes('BUY') ? TrendingUp : action.includes('SELL') ? TrendingDown : Minus;

  return (
    <div className="ai-rec-pill-wrap" ref={tooltipRef}>
      <button
        onClick={(e) => { e.stopPropagation(); setTooltipVisible(v => !v); }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: compact ? '2px 6px' : '3px 8px',
          borderRadius: compact ? '4px' : '20px',
          background: s.bg,
          border: `1px solid ${s.border}`,
          color: s.color,
          fontSize: '11px',
          fontWeight: 700,
          letterSpacing: '0.03em',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          fontFamily: 'var(--font-mono, monospace)',
          lineHeight: compact ? '1.3' : '1.4',
        }}
        title={`AI Conviction: ${s.label} (${confidence.toFixed(0)}%) - Click for reasoning`}
      >
        <IconComponent size={compact ? 9 : 11} />
        {compact ? (
          <span>{confidence.toFixed(0)}%</span>
        ) : (
          <>
            {s.label}
            <span style={{ opacity: 0.8, fontWeight: 600, marginLeft: '2px' }}>
              {confidence.toFixed(0)}%
            </span>
          </>
        )}
      </button>

      {tooltipVisible && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            zIndex: 9999,
            top: 'calc(100% + 8px)',
            right: 0,
            width: '290px',
            background: 'var(--bg-secondary)',
            border: `1px solid ${s.border}`,
            borderRadius: '10px',
            padding: '14px 16px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
            backdropFilter: 'blur(16px)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Cpu size={13} color="var(--accent-cyan)" />
              <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-primary)' }}>
                AI Analysis · {symbol}
              </span>
            </div>
            <span style={{
              padding: '2px 8px', borderRadius: '20px',
              background: s.bg, border: `1px solid ${s.border}`,
              color: s.color, fontSize: '11px', fontWeight: 700
            }}>
              {s.label} · {confidence.toFixed(0)}%
            </span>
          </div>

          {cmp > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
              <div style={{ background: 'color-mix(in srgb, var(--text-primary) 5%, transparent)', borderRadius: '6px', padding: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Current Price</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)', fontSize: '13px' }}>
                  ₹{cmp.toFixed(2)}
                </div>
              </div>
              <div style={{ background: 'color-mix(in srgb, var(--text-primary) 5%, transparent)', borderRadius: '6px', padding: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Target Price</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: s.color, fontSize: '13px' }}>
                  ₹{target.toFixed(2)}
                  {roi !== 0 && (
                    <span style={{ fontSize: '11px', marginLeft: '4px', opacity: 0.8 }}>
                      ({roi > 0 ? '+' : ''}{roi.toFixed(1)}%)
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {reasons.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Conviction Signals
              </div>
              {reasons.slice(0, 3).map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: '6px', marginBottom: '5px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  <span style={{ color: s.color, flexShrink: 0, marginTop: '1px' }}>›</span>
                  <span>{r}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: '10px', fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.7 }}>
            Algorithmic technical indicator • Not financial advice
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main PortfolioTable Component ────────────────────────────────────────────

export function PortfolioTable({
  data,
  type: _type,
  loading = false,
  onQuickTrade,
  onRefresh,
  accounts = [],
  selectedAccountId: _selectedAccountId = 'ALL'
}: PortfolioTableProps) {
  const { showSuccess, showError } = useAppModal();
  const isMobileView = useMediaQuery('(max-width: 768px)');
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vaultra_table_density');
      if (saved === 'compact' || saved === 'default' || saved === 'comfortable') return saved;
    }
    return 'default';
  });
  const updateDensity = (next: 'compact' | 'default' | 'comfortable') => {
    setDensity(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vaultra_table_density', next);
    }
  };
  const [groupBy, setGroupBy] = useState<'account' | 'symbol'>('account');
  const [converting, setConverting] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [sortCol, setSortCol] = useState<string>('currentValue');
  const [sortAsc, setSortAsc] = useState(false);
  const [isDefaultTablesCollapsed, setIsDefaultTablesCollapsed] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('multitrader_tables_collapsed_default') !== 'false' : true;
  });
  // Track expanded groups. If default is collapsed, expandedGroups is empty (0 initial DOM rows).
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [hasInitializedDefault, setHasInitializedDefault] = useState(false);
  const [accountPageLimits, setAccountPageLimits] = useState<Record<string, number>>({});
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [expandedMobileCards, setExpandedMobileCards] = useState<Set<string>>(new Set());
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);

  const toggleMobileCard = (cardKey: string) => {
    setExpandedMobileCards(prev => {
      const next = new Set(prev);
      if (next.has(cardKey)) {
        next.delete(cardKey);
      } else {
        next.add(cardKey);
      }
      return next;
    });
  };

  const isHoldings = _type === 'holdings';

  const getAccountLabel = (accId: string) => {
    const found = accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found ? `${found.label} (${found.userId})` : accId;
  };

  const getAccountBroker = (accId: string) => {
    const found = accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found?.broker ? found.broker.toLowerCase() : 'zerodha';
  };

  const handleConvert = async (item: any) => {
    const accId = item.accountId ?? item.account_id;
    const sym = item.symbol || item.tradingsymbol;
    const qty = Math.abs(item.qty ?? item.total_qty ?? 0);

    try {
      setConverting(item.symbol);
      await convertPosition({
        account_id: accId,
        exchange: item.exchange || 'NSE',
        tradingsymbol: sym,
        transaction_type: item.transaction_type || (item.qty > 0 ? 'BUY' : 'SELL'),
        position_type: 'day',
        quantity: qty,
        old_product: 'MIS',
        new_product: 'CNC'
      });
      if (onRefresh) onRefresh();
      showSuccess({
        title: 'Position Converted Successfully',
        badge: 'POSITION_CONVERT // VERIFIED',
        message: `${sym} intraday position converted to CNC delivery holding.`,
        receipt: [
          { label: 'SYMBOL', value: sym },
          { label: 'QUANTITY', value: `${qty} Units` },
          { label: 'FROM PRODUCT', value: 'MIS (Intraday)' },
          { label: 'TO PRODUCT', value: 'CNC (Delivery)' },
          { label: 'VAULT ACCOUNT', value: accId },
        ]
      });
    } catch (err: any) {
      showError({
        title: 'Position Conversion Failed',
        badge: 'POSITION_CONVERT // ERROR',
        message: err.message || 'Broker could not convert position product.'
      });
    } finally {
      setConverting(null);
    }
  };

  // Total Portfolio Valuation & Invested
  const totalPortfolioValue = useMemo(() => {
    return data.reduce((sum, item) => {
      const qty = item.qty ?? item.total_qty ?? 0;
      const curPrice = item.currentPrice ?? item.current_price ?? 0;
      return sum + (qty * curPrice);
    }, 0);
  }, [data]);

  const totalPortfolioInvested = useMemo(() => {
    return data.reduce((sum, item) => {
      const qty = item.qty ?? item.total_qty ?? 0;
      const avgPrice = item.avgPrice ?? item.avg_price ?? 0;
      return sum + (qty * avgPrice);
    }, 0);
  }, [data]);

  const totalPortfolioPnl = useMemo(() => {
    return data.reduce((sum, item) => {
      const qty = item.qty ?? item.total_qty ?? 0;
      const avgPrice = item.avgPrice ?? item.avg_price ?? 0;
      const curPrice = item.currentPrice ?? item.current_price ?? 0;
      const pnl = item.pnl ?? item.total_pnl ?? ((curPrice - avgPrice) * qty);
      return sum + pnl;
    }, 0);
  }, [data]);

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

    // Apply sorting inside each account vault
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => {
        let valA: any;
        let valB: any;
        const qtyA = a.qty ?? a.total_qty ?? 0;
        const qtyB = b.qty ?? b.total_qty ?? 0;
        const avgA = a.avgPrice ?? a.avg_price ?? 0;
        const avgB = b.avgPrice ?? b.avg_price ?? 0;
        const curA = a.currentPrice ?? a.current_price ?? 0;
        const curB = b.currentPrice ?? b.current_price ?? 0;
        const pnlA = a.pnl ?? a.total_pnl ?? ((curA - avgA) * qtyA);
        const pnlB = b.pnl ?? b.total_pnl ?? ((curB - avgB) * qtyB);
        const valCurA = qtyA * curA;
        const valCurB = qtyB * curB;
        const valInvA = qtyA * avgA;
        const valInvB = qtyB * avgB;

        switch (sortCol) {
          case 'symbol':
            valA = (a.symbol || '').toUpperCase();
            valB = (b.symbol || '').toUpperCase();
            break;
          case 'qty':
            valA = qtyA;
            valB = qtyB;
            break;
          case 'avgPrice':
            valA = avgA;
            valB = avgB;
            break;
          case 'currentPrice':
            valA = curA;
            valB = curB;
            break;
          case 'currentValue':
          case 'weight':
            valA = valCurA;
            valB = valCurB;
            break;
          case 'invested':
            valA = valInvA;
            valB = valInvB;
            break;
          case 'pnl':
            valA = pnlA;
            valB = pnlB;
            break;
          case 'pnlPct':
            valA = valInvA > 0 ? (pnlA / valInvA) * 100 : 0;
            valB = valInvB > 0 ? (pnlB / valInvB) * 100 : 0;
            break;
          case 'conviction': {
            const getConvScore = (sym: string) => {
              const r = recCache[sym];
              if (!r) return 0;
              const weights: Record<string, number> = { STRONG_BUY: 5, BUY: 4, NEUTRAL: 3, SELL: 2, STRONG_SELL: 1 };
              return (weights[r.action] || 2) * 1000 + (r.confidence || 0);
            };
            valA = getConvScore(a.symbol);
            valB = getConvScore(b.symbol);
            break;
          }
          default:
            valA = valCurA;
            valB = valCurB;
        }

        if (valA < valB) return sortAsc ? -1 : 1;
        if (valA > valB) return sortAsc ? 1 : -1;
        return 0;
      });
    });

    return groups;
  }, [data, filter, sortCol, sortAsc]);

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

    const result = Object.entries(groups).map(([symbol, items]) => {
      const totalQty = items.reduce((sum, i) => sum + (i.qty ?? i.total_qty ?? 0), 0);
      const avgPrice = totalQty > 0
        ? items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0) / totalQty
        : 0;
      const currentPrice = items[0].currentPrice ?? items[0].current_price ?? 0;
      const totalPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
      const totalInvested = avgPrice * totalQty;
      const currentValue = currentPrice * totalQty;
      const pnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
      const weight = totalPortfolioValue > 0 ? (currentValue / totalPortfolioValue) * 100 : 0;

      return {
        symbol,
        qty: totalQty,
        avgPrice,
        currentPrice,
        currentValue,
        invested: totalInvested,
        pnl: totalPnl,
        pnlPct,
        weight,
        items
      };
    });

    result.sort((a, b) => {
      let valA: any;
      let valB: any;
      switch (sortCol) {
        case 'symbol':
          valA = a.symbol.toUpperCase();
          valB = b.symbol.toUpperCase();
          break;
        case 'qty':
          valA = a.qty;
          valB = b.qty;
          break;
        case 'avgPrice':
          valA = a.avgPrice;
          valB = b.avgPrice;
          break;
        case 'currentPrice':
          valA = a.currentPrice;
          valB = b.currentPrice;
          break;
        case 'currentValue':
        case 'weight':
          valA = a.currentValue;
          valB = b.currentValue;
          break;
        case 'invested':
          valA = a.invested;
          valB = b.invested;
          break;
        case 'pnl':
          valA = a.pnl;
          valB = b.pnl;
          break;
        case 'pnlPct':
          valA = a.pnlPct;
          valB = b.pnlPct;
          break;
        case 'conviction': {
          const getConvScore = (sym: string) => {
            const r = recCache[sym];
            if (!r) return 0;
            const weights: Record<string, number> = { STRONG_BUY: 5, BUY: 4, NEUTRAL: 3, SELL: 2, STRONG_SELL: 1 };
            return (weights[r.action] || 2) * 1000 + (r.confidence || 0);
          };
          valA = getConvScore(a.symbol);
          valB = getConvScore(b.symbol);
          break;
        }
        default:
          valA = a.currentValue;
          valB = b.currentValue;
      }
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    return result;
  }, [data, filter, sortCol, sortAsc, totalPortfolioValue]);

  // Handle Sort Toggle
  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      // Default to descending for numbers/values, ascending for symbol
      setSortAsc(col === 'symbol');
    }
  };

  // Master Collapse/Expand logic
  const allAccountKeys = useMemo(() => Object.keys(dataByAccount), [dataByAccount]);
  const isAllAccountsCollapsed = allAccountKeys.length > 0 && expandedGroups.size === 0;

  useEffect(() => {
    const handleStorage = () => {
      setIsDefaultTablesCollapsed(localStorage.getItem('multitrader_tables_collapsed_default') !== 'false');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (!hasInitializedDefault && allAccountKeys.length > 0) {
      if (!isDefaultTablesCollapsed) {
        setExpandedGroups(new Set(allAccountKeys));
      }
      setHasInitializedDefault(true);
    }
  }, [allAccountKeys, hasInitializedDefault, isDefaultTablesCollapsed]);

  const allSymbolKeys = useMemo(() => dataBySymbol.map(s => s.symbol), [dataBySymbol]);
  const isAllSymbolsExpanded = allSymbolKeys.length > 0 && allSymbolKeys.every(k => expandedRows.has(k));

  const symbolPagination = useTablePagination(dataBySymbol, 10);
  const paginatedDataBySymbol = symbolPagination.paginatedItems;

  const toggleGroupCollapse = (groupId: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const toggleSymbolExpand = (symbol: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(symbol)) {
        next.delete(symbol);
      } else {
        next.add(symbol);
      }
      return next;
    });
  };

  const handleToggleCollapseAll = () => {
    if (groupBy === 'account') {
      if (isAllAccountsCollapsed) {
        setExpandedGroups(new Set(allAccountKeys)); // Expand all
      } else {
        setExpandedGroups(new Set()); // Collapse all
      }
      setExpandedMobileCards(new Set());
    } else {
      if (isAllSymbolsExpanded) {
        setExpandedRows(new Set()); // Collapse all
      } else {
        setExpandedRows(new Set(allSymbolKeys)); // Expand all
      }
      setExpandedMobileCards(new Set());
    }
  };

  const visibleHoldingCount = useMemo(() => {
    if (filter) {
      return data.filter(i => (i.symbol || '').toLowerCase().includes(filter.toLowerCase())).length;
    }
    return data.length;
  }, [data, filter]);

  return (
    <div className="glass-card portfolio-table-container">
      {/* ── Toolbar: Search, Group By Mode, Collapse All, Density & AI status ── */}
      <div className="table-toolbar">
        <div className="toolbar-left-group">
          <div className="search-box">
            <Search size={14} />
            <input
              type="text"
              placeholder={`Filter ${visibleHoldingCount} ${isHoldings ? (visibleHoldingCount === 1 ? 'holding' : 'holdings') : (visibleHoldingCount === 1 ? 'position' : 'positions')}…`}
              value={filter}
              onChange={e => setFilter(e.target.value)}
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                className="search-clear-btn"
                title="Clear filter"
              >
                <X size={13} />
              </button>
            )}
            <span className="search-count-pill mono">{visibleHoldingCount}</span>
          </div>

          <div className="toolbar-count-badge">
            <span className="mono bold">{visibleHoldingCount}</span>{' '}
            <span style={{ opacity: 0.7 }}>
              {isHoldings ? (visibleHoldingCount === 1 ? 'Holding' : 'Holdings') : (visibleHoldingCount === 1 ? 'Position' : 'Positions')}
            </span>
            {filter ? (
              <span className="filtered-tag">filtered</span>
            ) : totalPortfolioValue > 0 ? (
              <span className="mono" style={{ fontSize: '11px', opacity: 0.9, marginLeft: '4px' }}>
                · {formatCurrency(totalPortfolioValue)}
                <span className={getPnlClass(totalPortfolioPnl)} style={{ marginLeft: '4px', fontWeight: 600 }}>
                  ({formatPercent(totalPortfolioInvested > 0 ? (totalPortfolioPnl / totalPortfolioInvested) * 100 : 0)})
                </span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="toolbar-right-group">
          {/* Group By Switcher */}
          <div className="mode-toggle-group">
            <button
              type="button"
              className={`mode-btn ${groupBy === 'account' ? 'active' : ''}`}
              onClick={() => setGroupBy('account')}
              title="Group holdings by broker account vaults"
            >
              <Users size={12} /> By Account
            </button>
            <button
              type="button"
              className={`mode-btn ${groupBy === 'symbol' ? 'active' : ''}`}
              onClick={() => setGroupBy('symbol')}
              title="Group holdings consolidated across family by symbol"
            >
              <Tag size={12} /> By Symbol
            </button>
          </div>

          {/* Master Expand / Collapse All Toggle */}
          <button
            type="button"
            className="collapse-toggle-all-btn"
            onClick={handleToggleCollapseAll}
            title={
              groupBy === 'account'
                ? (isAllAccountsCollapsed ? 'Expand all account vaults' : 'Collapse all account vaults')
                : (isAllSymbolsExpanded ? 'Collapse all symbol breakdowns' : 'Expand all symbol breakdowns')
            }
          >
            {groupBy === 'account' ? (
              isAllAccountsCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />
            ) : (
              isAllSymbolsExpanded ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />
            )}
            <span>
              {groupBy === 'account'
                ? (isAllAccountsCollapsed ? 'Expand All' : 'Collapse All')
                : (isAllSymbolsExpanded ? 'Collapse All' : 'Expand All')
              }
            </span>
          </button>

          {/* Density Control */}
          <div className="density-toggle-group" role="group" aria-label="Table View Style">
            <button
              type="button"
              className={`density-btn ${density === 'compact' ? 'active' : ''}`}
              onClick={() => updateDensity('compact')}
              title="Compact Matrix — Dense Single-Line Tape"
              data-tooltip="Compact Matrix (Single-Line)"
              aria-label="Compact Matrix View"
            >
              <AlignJustify size={13} />
            </button>
            <button
              type="button"
              className={`density-btn ${density === 'default' ? 'active' : ''}`}
              onClick={() => updateDensity('default')}
              title="Default Ledger — Balanced 2-Line View"
              data-tooltip="Default Ledger (Balanced)"
              aria-label="Default Ledger View"
            >
              <LayoutList size={13} />
            </button>
            <button
              type="button"
              className={`density-btn ${density === 'comfortable' ? 'active' : ''}`}
              onClick={() => updateDensity('comfortable')}
              title="Detailed Cards — Expanded Row Cards"
              data-tooltip="Detailed Cards (Expanded)"
              aria-label="Detailed Cards View"
            >
              <GanttChart size={13} />
            </button>
          </div>
          <SectionHelpButton
            guideKey={_type === 'positions' ? 'openPositions' : 'equityHoldings'}
            title={_type === 'positions' ? 'Open Positions Guide' : 'Equity Holdings Guide'}
          />
        </div>
      </div>

      {/* ── Table Wrapper (Desktop Multi-Column — unmounted on mobile) ── */}
      {!isMobileView && (
      <div 
        className="table-wrapper desktop-table-view" 
        data-density={density}
        tabIndex={0}
        role="region"
        aria-label="Investment portfolio holdings and positions"
      >
        <table data-density={density}>
          <thead>
            <tr>
              {groupBy === 'symbol' && <th scope="col" style={{ width: '38px', padding: '0 8px' }}></th>}
              <th 
                scope="col"
                aria-sort={sortCol === 'symbol' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('symbol')} 
                className="sortable"
              >
                <div className="th-content">
                  <span>Instrument</span>
                  {sortCol === 'symbol' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              <th 
                scope="col"
                aria-sort={sortCol === 'qty' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('qty')} 
                className="sortable right-align"
              >
                <div className="th-content right-align">
                  <span>Quantity &amp; Avg</span>
                  {sortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              <th 
                scope="col"
                aria-sort={sortCol === 'currentPrice' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('currentPrice')} 
                className="sortable right-align"
              >
                <div className="th-content right-align">
                  <span>LTP &amp; Spread</span>
                  {sortCol === 'currentPrice' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              <th 
                scope="col"
                aria-sort={sortCol === 'currentValue' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('currentValue')} 
                className="sortable right-align"
              >
                <div className="th-content right-align">
                  <span>Valuation (Invested)</span>
                  {sortCol === 'currentValue' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              <th 
                scope="col"
                aria-sort={sortCol === 'weight' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('weight')} 
                className="sortable right-align" 
                style={{ minWidth: '76px' }}
              >
                <div className="th-content right-align">
                  <span>Weight</span>
                  {sortCol === 'weight' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              <th 
                scope="col"
                aria-sort={sortCol === 'pnl' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                onClick={() => handleSort('pnl')} 
                className="sortable right-align"
              >
                <div className="th-content right-align">
                  <span>Unrealized P&amp;L</span>
                  {sortCol === 'pnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                </div>
              </th>
              {isHoldings && (
                <th 
                  scope="col" 
                  aria-sort={sortCol === 'conviction' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                  onClick={() => handleSort('conviction')}
                  className="sortable"
                  style={{ minWidth: '115px' }}
                >
                  <div className="th-content">
                    <Cpu size={11} color="var(--accent-cyan)" />
                    <span>AI Conviction</span>
                    {sortCol === 'conviction' && <ArrowUpDown size={11} className="sort-icon-active" />}
                  </div>
                </th>
              )}
              <th scope="col" className="right-align" style={{ minWidth: '95px' }}>
                Quick Trade
              </th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={isHoldings ? (groupBy === 'symbol' ? 9 : 8) : 8} style={{ padding: '24px 16px' }}>
                  {loading ? (
                    <LoadingState
                      compact
                      title={isHoldings ? 'Loading Equity Holdings' : 'Loading Open Positions'}
                      telemetrySteps={['Syncing broker demat ledger…', 'Computing live MTM…']}
                    />
                  ) : filter ? (
                    <NoSearchResults
                      query={filter}
                      onSelectSuggestion={(s) => setFilter(s)}
                      onClear={() => setFilter('')}
                    />
                  ) : (
                    <EmptyState
                      compact
                      title={isHoldings ? "No Equity Holdings" : "No Open Positions"}
                      description={isHoldings
                        ? "No equity holdings found in the selected vault scope."
                        : "No open intraday or F&O positions in the selected vault scope."}
                    />
                  )}
                </td>
              </tr>
            ) : groupBy === 'account' ? (
              /* ── Grouped by Account Vaults (Minimizable Accordion Sections) ── */
              Object.entries(dataByAccount).map(([accId, items]) => {
                const isCollapsed = !expandedGroups.has(accId);
                const acctInvested = items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
                const acctValue = items.reduce((sum, i) => sum + ((i.currentPrice ?? i.current_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
                const acctPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;
                const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;
                const brokerName = getAccountBroker(accId);

                return (
                  <React.Fragment key={accId}>
                    {/* Collapsible Account Section Banner */}
                    <tr
                      className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                      onClick={() => toggleGroupCollapse(accId)}
                    >
                      {/* 1. Instrument / Account Vault */}
                      <td>
                        <div className="account-group-left">
                          <button
                            type="button"
                            className={`group-collapse-btn ${isCollapsed ? 'collapsed' : 'expanded'}`}
                            aria-label={isCollapsed ? 'Expand vault' : 'Collapse vault'}
                          >
                            <ChevronRight size={14} className="collapse-chevron" />
                          </button>

                          <div className="account-vault-badge">
                            <AccountAvatar
                              account={accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId)}
                              label={getAccountLabel(accId)}
                              broker={brokerName}
                              size={24}
                              rounded="md"
                            />
                            <span className="account-vault-label" title={getAccountLabel(accId)}>{getAccountLabel(accId)}</span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Quantity & Avg */}
                      <td className="right-align">
                        <span className="group-items-badge">
                          {items.length} {isHoldings ? (items.length === 1 ? 'Equity' : 'Equities') : (items.length === 1 ? 'Position' : 'Positions')}
                        </span>
                      </td>

                      {/* 3. LTP & Spread */}
                      <td className="right-align mono text-muted" style={{ opacity: 0.4 }}>
                        -
                      </td>

                      {/* 4. Valuation (Invested) */}
                      <td className="mono right-align">
                        <div className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                          {formatCurrency(acctValue)}
                        </div>
                        <div className="mono sub-metric" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          inv {formatCurrency(acctInvested)}
                        </div>
                      </td>

                      {/* 5. Weight */}
                      <td className="mono right-align" style={{ minWidth: '76px' }}>
                        <span className="vault-weight-badge" title={`${acctWeight.toFixed(1)}% of total consolidated family portfolio`}>
                          {acctWeight.toFixed(1)}%
                        </span>
                      </td>

                      {/* 6. Unrealized P&L */}
                      <td className="mono right-align">
                        <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '13px' }}>
                          {acctPnl > 0 ? '+' : ''}{formatCurrency(acctPnl)}
                        </div>
                        <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '11px', opacity: 0.9 }}>
                          {' '}{formatPercent(acctPnlPct)}
                        </div>
                      </td>

                      {/* 7. AI Conviction (only rendered when isHoldings is true) */}
                      {isHoldings && (
                        <td className="center-align" style={{ minWidth: '115px' }}>
                          <span className="mono text-muted" style={{ opacity: 0.4 }}>-</span>
                        </td>
                      )}

                      {/* 8. Quick Trade column spacer for account group row */}
                      <td className="right-align" style={{ minWidth: '95px' }}>
                        <span className="mono text-muted" style={{ opacity: 0.4 }}>—</span>
                      </td>
                    </tr>

                    {/* Stock Rows (Rendered when expanded) */}
                    {!isCollapsed && (() => {
                      const pageSize = accountPageLimits[accId] || 25;
                      const visibleItems = items.slice(0, pageSize);
                      return (
                        <>
                          {visibleItems.map((item: any, i: number) => {
                            const itemQty = item.qty ?? item.total_qty ?? 0;
                            const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                            const itemCur = item.currentPrice ?? item.current_price ?? 0;
                            const itemInvested = itemQty * itemAvg;
                            const itemCurVal = itemQty * itemCur;
                            const itemPnl = item.pnl ?? item.total_pnl ?? (itemCurVal - itemInvested);
                            const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? (itemInvested > 0 ? (itemPnl / itemInvested) * 100 : 0);
                            const itemWeight = totalPortfolioValue > 0 ? (itemCurVal / totalPortfolioValue) * 100 : 0;
                            const spread = itemCur - itemAvg;

                            return (
                              <tr key={`${accId}-${item.symbol}-${i}`} className="holding-data-row">
                                {/* Symbol & Metadata */}
                                <td className="symbol-cell">
                                  <div className="symbol-flex">
                                    <InstrumentLogo
                                      symbol={item.symbol}
                                      type={_type === 'positions' ? 'fno' : 'equity'}
                                      size={22}
                                    />
                                    <span className="symbol-name mono bold">{item.symbol}</span>
                                    <span className="exchange-tag">NSE · EQ</span>
                                    <button
                                      type="button"
                                      onMouseEnter={() => prefetchInstrumentAnalytics(item.symbol)}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedSymbolAnalytics(item.symbol);
                                      }}
                                      className="symbol-info-btn"
                                      title="View Fundamental & Technical Analysis"
                                    >
                                      <Info size={12} />
                                    </button>
                                  </div>
                                </td>

                                {/* Quantity & Avg Price */}
                                <td className="mono right-align cell-metric-stack">
                                  <div className="cell-metric-pair">
                                    <div className="mono bold cell-primary">
                                      {itemQty}
                                    </div>
                                    <div className="mono sub-metric">
                                      @ {formatCurrency(itemAvg)}
                                    </div>
                                  </div>
                                </td>

                                {/* LTP with Per-Share Spread */}
                                <td className="mono right-align cell-metric-stack">
                                  <div className="cell-metric-pair">
                                    <div className="mono bold cell-primary">
                                      <ShimmerPrice value={itemCur} />
                                    </div>
                                    <div className={`mono sub-metric ${getPnlClass(spread)}`}>
                                      {spread > 0 ? '+' : ''}{formatCurrency(spread)} / sh
                                    </div>
                                  </div>
                                </td>

                                {/* Current Valuation & Invested Capital */}
                                <td className="mono right-align cell-metric-stack">
                                  <div className="cell-metric-pair">
                                    <div className="mono bold cell-primary">
                                      {formatCurrency(itemCurVal)}
                                    </div>
                                    <div className="mono sub-metric">
                                      inv {formatCurrency(itemInvested)}
                                    </div>
                                  </div>
                                </td>

                                {/* Portfolio Weight & Micro Bar */}
                                <td className="mono right-align">
                                  <div className="weight-cell-flex">
                                    <span className="mono bold cell-weight-pct">
                                      {itemWeight.toFixed(1)}%
                                    </span>
                                    <div className="weight-meter-track" title={`${itemWeight.toFixed(2)}% of total portfolio`}>
                                      <div
                                        className="weight-meter-fill"
                                        style={{ width: `${Math.min(Math.max(itemWeight * 3, 4), 100)}%` }}
                                      />
                                    </div>
                                  </div>
                                </td>

                                {/* Unrealized P&L & Return % */}
                                <td className="mono right-align cell-metric-stack">
                                  <div className="cell-metric-pair">
                                    <div className={`mono bold cell-primary ${getPnlClass(itemPnl)}`}>
                                      {itemPnl > 0 ? '+' : ''}{formatCurrency(itemPnl)}
                                    </div>
                                    <div className={`mono bold sub-metric cell-pnl-pct ${getPnlClass(itemPnl)}`}>
                                      {formatPercent(itemPnlPct)}
                                    </div>
                                  </div>
                                </td>

                                {/* AI Conviction */}
                                {isHoldings && (
                                  <td style={{ verticalAlign: 'middle' }}>
                                    <AIRecommendationPill symbol={item.symbol} />
                                  </td>
                                )}

                                {/* Quick Trade Direct Action */}
                                <td className="right-align">
                                  <div className="table-actions-cell">
                                    <button
                                      type="button"
                                      className={`btn-table-action ${isHoldings ? 'btn-add' : 'btn-buy'}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onQuickTrade?.(item.symbol, 'BUY', itemCur, undefined, item.accountId || item.account_id || accId);
                                      }}
                                      title={isHoldings ? `Add ${item.symbol}` : `Quick Buy ${item.symbol}`}
                                    >
                                      {isHoldings ? 'ADD' : 'BUY'}
                                    </button>
                                    <button
                                      type="button"
                                      className={`btn-table-action ${isHoldings ? 'btn-exit' : 'btn-sell'}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onQuickTrade?.(item.symbol, 'SELL', itemCur, itemQty, item.accountId || item.account_id || accId);
                                      }}
                                      title={isHoldings ? `Exit ${item.symbol} (${itemQty} held units)` : `Quick Sell ${item.symbol}`}
                                    >
                                      {isHoldings ? 'EXIT' : 'SELL'}
                                    </button>

                                    {!isHoldings && item.product === 'MIS' && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleConvert(item);
                                        }}
                                        disabled={converting === item.symbol}
                                        className="btn-table-action btn-convert"
                                        title="Convert MIS to CNC"
                                      >
                                        <RefreshCw size={10} /> CNC
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}

                          {items.length > visibleItems.length && (
                            <tr className="account-pagination-row">
                              <td colSpan={isHoldings ? 8 : 7} style={{ padding: '8px 14px', background: 'rgba(255,255,255,0.02)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                  <span>Showing {visibleItems.length} of {items.length} {isHoldings ? (items.length === 1 ? 'equity' : 'equities') : (items.length === 1 ? 'position' : 'positions')}</span>
                                  <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                      type="button"
                                      className="btn-table-action"
                                      style={{ padding: '3px 9px', fontSize: '11px', height: '24px' }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setAccountPageLimits(prev => ({ ...prev, [accId]: (prev[accId] || 25) + 25 }));
                                      }}
                                    >
                                      Show 25 More
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-table-action"
                                      style={{ padding: '3px 9px', fontSize: '11px', height: '24px' }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setAccountPageLimits(prev => ({ ...prev, [accId]: items.length }));
                                      }}
                                    >
                                      Show All ({items.length})
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })()}

                    {/* Account Subtotal Row (when expanded) */}
                    {!isCollapsed && (
                      <tr className="vault-subtotal-row">
                        <td style={{ padding: '8px 16px', fontSize: '11px', color: 'var(--text-muted)' }}>
                          <span className="mono bold" style={{ letterSpacing: '0.04em' }}>
                            VAULT TOTAL ({items.length} {isHoldings ? (items.length === 1 ? 'EQUITY' : 'EQUITIES') : (items.length === 1 ? 'POSITION' : 'POSITIONS')})
                          </span>
                        </td>
                        <td className="mono right-align" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {items.reduce((s, it) => s + (it.qty ?? it.total_qty ?? 0), 0)} Units
                        </td>
                        <td></td>
                        <td className="mono right-align bold" style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                          {formatCurrency(acctValue)}
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                            inv {formatCurrency(acctInvested)}
                          </div>
                        </td>
                        <td className="mono right-align bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                          {acctWeight.toFixed(1)}%
                        </td>
                        <td className={`mono right-align bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '12.5px' }}>
                          {acctPnl > 0 ? '+' : ''}{formatCurrency(acctPnl)}
                          <div style={{ fontSize: '11px' }}>{' '}{formatPercent(acctPnlPct)}</div>
                        </td>
                        <td colSpan={isHoldings ? 2 : 1}></td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            ) : (
              /* ── Grouped by Symbol (Consolidated View with Expandable Rows) ── */
              paginatedDataBySymbol.map(group => {
                const isExpanded = expandedRows.has(group.symbol);
                return (
                  <React.Fragment key={group.symbol}>
                    <tr
                      className={`group-row ${getPnlClass(group.pnl)}-row`}
                      onClick={() => toggleSymbolExpand(group.symbol)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="expand-cell" style={{ width: '38px', textAlign: 'center' }}>
                        {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </td>

                      <td className="symbol-cell">
                        <div className="symbol-flex">
                          <InstrumentLogo
                            symbol={group.symbol}
                            type={_type === 'positions' ? 'fno' : 'equity'}
                            size={24}
                          />
                          <span className="symbol-name mono bold" style={{ fontSize: '14px' }}>
                            {group.symbol}
                          </span>
                          <span className="exchange-tag">
                            {group.items.length} {group.items.length === 1 ? 'Account' : 'Accounts'}
                          </span>
                          <button
                            type="button"
                            onMouseEnter={() => prefetchInstrumentAnalytics(group.symbol)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedSymbolAnalytics(group.symbol);
                            }}
                            className="symbol-info-btn"
                            title="View Fundamental & Technical Analysis"
                          >
                            <Info size={12} />
                          </button>
                        </div>
                      </td>

                      {/* Total Quantity & Weighted Avg Price */}
                      <td className="mono right-align cell-metric-stack">
                        <div className="cell-metric-pair">
                          <div className="mono bold cell-primary">
                            {group.qty}
                          </div>
                          <div className="mono sub-metric">
                            @ {formatCurrency(group.avgPrice)}
                          </div>
                        </div>
                      </td>

                      {/* LTP */}
                      <td className="mono right-align cell-metric-stack">
                        <div className="cell-metric-pair">
                          <div className="mono bold cell-primary">
                            <ShimmerPrice value={group.currentPrice} />
                          </div>
                        </div>
                      </td>

                      {/* Total Consolidated Valuation & Total Invested */}
                      <td className="mono right-align cell-metric-stack">
                        <div className="cell-metric-pair">
                          <div className="mono bold cell-primary">
                            {formatCurrency(group.currentValue)}
                          </div>
                          <div className="mono sub-metric">
                            inv {formatCurrency(group.invested)}
                          </div>
                        </div>
                      </td>

                      {/* Portfolio Weight & Micro Bar */}
                      <td className="mono right-align">
                        <div className="weight-cell-flex">
                          <span className="mono bold cell-weight-pct">
                            {group.weight.toFixed(1)}%
                          </span>
                          <div className="weight-meter-track" title={`${group.weight.toFixed(2)}% of total portfolio`}>
                            <div
                              className="weight-meter-fill"
                              style={{ width: `${Math.min(Math.max(group.weight * 3, 4), 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Total Consolidated P&L */}
                      <td className="mono right-align cell-metric-stack">
                        <div className="cell-metric-pair">
                          <div className={`mono bold cell-primary ${getPnlClass(group.pnl)}`}>
                            {group.pnl > 0 ? '+' : ''}{formatCurrency(group.pnl)}
                          </div>
                          <div className={`mono bold sub-metric cell-pnl-pct ${getPnlClass(group.pnl)}`}>
                            {formatPercent(group.pnlPct)}
                          </div>
                        </div>
                      </td>

                      {/* AI Conviction */}
                      {isHoldings && (
                        <td style={{ verticalAlign: 'middle' }}>
                          <AIRecommendationPill symbol={group.symbol} />
                        </td>
                      )}

                      {/* Quick Trade Direct Action */}
                      <td className="right-align">
                        <div className="table-actions-cell">
                          <button
                            type="button"
                            className={`btn-table-action ${isHoldings ? 'btn-add' : 'btn-buy'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const singleAcc = group.items?.length === 1 ? (group.items[0].accountId || group.items[0].account_id) : undefined;
                              onQuickTrade?.(group.symbol, 'BUY', group.currentPrice, undefined, singleAcc);
                            }}
                            title={isHoldings ? `Add ${group.symbol}` : `Quick Buy ${group.symbol}`}
                          >
                            {isHoldings ? 'ADD' : 'BUY'}
                          </button>
                          <button
                            type="button"
                            className={`btn-table-action ${isHoldings ? 'btn-exit' : 'btn-sell'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const singleAcc = group.items?.length === 1 ? (group.items[0].accountId || group.items[0].account_id) : undefined;
                              onQuickTrade?.(group.symbol, 'SELL', group.currentPrice, group.qty, singleAcc);
                            }}
                            title={isHoldings ? `Exit ${group.symbol} (${group.qty} held units)` : `Quick Sell ${group.symbol}`}
                          >
                            {isHoldings ? 'EXIT' : 'SELL'}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Constituent Sub-Rows (Expanded) */}
                    {isExpanded && group.items.map((item: any, idx: number) => {
                      const itemQty = item.qty ?? item.total_qty ?? 0;
                      const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                      const itemCur = item.currentPrice ?? item.current_price ?? 0;
                      const itemInvested = itemQty * itemAvg;
                      const itemCurVal = itemQty * itemCur;
                      const itemPnl = item.pnl ?? item.total_pnl ?? (itemCurVal - itemInvested);
                      const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? (itemInvested > 0 ? (itemPnl / itemInvested) * 100 : 0);
                      const itemAcc = item.accountId ?? item.account_id ?? item.broker ?? 'broker';
                      const itemWeightInHolding = group.currentValue > 0 ? (itemCurVal / group.currentValue) * 100 : 0;

                      return (
                        <tr key={`${group.symbol}-${idx}`} className="sub-row">
                          <td></td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '8px' }}>
                              <span className="account-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <AccountAvatar
                                  account={accounts.find(a => a.id === itemAcc || (a as any).account_id === itemAcc || a.userId === itemAcc)}
                                  label={getAccountLabel(itemAcc)}
                                  broker={getAccountBroker(itemAcc)}
                                  size={18}
                                />
                                <span>{getAccountLabel(itemAcc)}</span>
                              </span>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                ({itemWeightInHolding.toFixed(0)}% of holding)
                              </span>
                            </div>
                          </td>
                          <td className="mono right-align">{itemQty} @ {formatCurrency(itemAvg)}</td>
                          <td className="mono right-align"><ShimmerPrice value={itemCur} /></td>
                          <td className="mono right-align">{formatCurrency(itemCurVal)}</td>
                          <td className="mono right-align" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {itemWeightInHolding.toFixed(0)}%
                          </td>
                          <td className={`mono right-align ${getPnlClass(itemPnl)}`}>
                            {itemPnl > 0 ? '+' : ''}{formatCurrency(itemPnl)} ({formatPercent(itemPnlPct)})
                          </td>
                          <td></td>
                          <td className="right-align">
                            <div className="table-actions-cell" style={{ justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className={`btn-table-action ${isHoldings ? 'btn-add' : 'btn-buy'}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onQuickTrade?.(group.symbol, 'BUY', itemCur, undefined, itemAcc);
                                }}
                                title={isHoldings ? `Add ${group.symbol} to ${getAccountLabel(itemAcc)}` : `Buy for ${getAccountLabel(itemAcc)}`}
                              >
                                {isHoldings ? 'ADD' : 'BUY'}
                              </button>
                              <button
                                type="button"
                                className={`btn-table-action ${isHoldings ? 'btn-exit' : 'btn-sell'}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onQuickTrade?.(group.symbol, 'SELL', itemCur, itemQty, itemAcc);
                                }}
                                title={isHoldings ? `Exit ${group.symbol} (${itemQty} units) from ${getAccountLabel(itemAcc)}` : `Sell from ${getAccountLabel(itemAcc)}`}
                              >
                                {isHoldings ? 'EXIT' : 'SELL'}
                              </button>
                              {!isHoldings && item.product === 'MIS' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleConvert(item);
                                  }}
                                  disabled={converting === item.symbol}
                                  className="btn-table-action btn-convert"
                                >
                                  <RefreshCw size={10} /> CNC
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* ── Native Mobile High-Density Cards View (Zero Sideways Scroll — unmounted on desktop) ── */}
      {isMobileView && (
      <div className={`mobile-cards-view density-${density}`} data-density={density}>
        {data.length === 0 ? (
          <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
            No {isHoldings ? 'stock holdings' : 'open positions'} found in this portfolio view.
          </div>
        ) : groupBy === 'account' ? (
          Object.entries(dataByAccount).map(([accId, items]) => {
            const isCollapsed = !expandedGroups.has(accId);
            const acctInvested = items.reduce((sum, i) => sum + ((i.avgPrice ?? i.avg_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
            const acctValue = items.reduce((sum, i) => sum + ((i.currentPrice ?? i.current_price ?? 0) * (i.qty ?? i.total_qty ?? 0)), 0);
            const acctPnl = items.reduce((sum, i) => sum + (i.pnl ?? i.total_pnl ?? 0), 0);
            const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;
            const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;

            return (
              <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                {/* Mobile Accordion Header */}
                <button
                  type="button"
                  className="mobile-account-group-header"
                  onClick={() => toggleGroupCollapse(accId)}
                  aria-expanded={!isCollapsed}
                >
                  <div className="mobile-header-left">
                    <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                      <ChevronRight size={15} />
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                        <AccountAvatar account={accounts.find(a => a.id === accId || a.userId === accId)} label={getAccountLabel(accId)} broker={getAccountBroker(accId)} size={20} />
                        <span className="mobile-account-title" title={getAccountLabel(accId)}>{getAccountLabel(accId)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <span>{items.length} {isHoldings ? (items.length === 1 ? 'Equity' : 'Equities') : (items.length === 1 ? 'Position' : 'Positions')}</span>
                        <span>·</span>
                        <span>{acctWeight.toFixed(1)}% of Portfolio</span>
                      </div>
                    </div>
                  </div>

                  <div className="mobile-header-right">
                    <span className="mobile-header-val mono bold">{formatCurrency(acctValue)}</span>
                    <span className={`mobile-account-pnl mono bold ${getPnlClass(acctPnl)}`}>
                      {acctPnl > 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                    </span>
                  </div>
                </button>

                {/* Cards List (Rendered when expanded) */}
                {!isCollapsed && (
                  <div className={`mobile-cards-list density-${density}`}>
                    {(() => {
                      const pageSize = accountPageLimits[accId] || 25;
                      const visibleItems = items.slice(0, pageSize);
                      return (
                        <>
                          {visibleItems.map((item: any, i: number) => {
                            const itemQty = item.qty ?? item.total_qty ?? 0;
                            const itemAvg = item.avgPrice ?? item.avg_price ?? 0;
                            const itemCur = item.currentPrice ?? item.current_price ?? 0;
                            const itemInvested = itemQty * itemAvg;
                            const itemCurVal = itemQty * itemCur;
                            const itemPnl = item.pnl ?? item.total_pnl ?? (itemCurVal - itemInvested);
                            const itemPnlPct = item.pnlPct ?? item.pnl_pct ?? (itemInvested > 0 ? (itemPnl / itemInvested) * 100 : 0);
                            const itemWeight = totalPortfolioValue > 0 ? (itemCurVal / totalPortfolioValue) * 100 : 0;
                            const cardKey = `${accId}-${item.symbol}-${i}`;
                            const isCardExpanded = expandedMobileCards.has(cardKey) || density === 'comfortable';

                            return (
                              <div
                                key={cardKey}
                                className={`mobile-holding-card ${isCardExpanded ? 'is-expanded' : ''} density-${density}`}
                                onClick={() => toggleMobileCard(cardKey)}
                              >
                                <div className="mobile-card-main-row">
                                  <div className="mobile-card-left">
                                    <div className="mobile-card-title-line">
                                      <span className="mobile-card-symbol">{item.symbol}</span>
                                      <span className="mobile-card-tag">{item.product || 'EQ'}</span>
                                      {isHoldings ? (
                                        <AIRecommendationPill symbol={item.symbol} compact />
                                      ) : (
                                        <span className="mobile-card-tag product-tag">{item.product || 'MIS'}</span>
                                      )}
                                    </div>
                                    <div className="mobile-card-sub-line">
                                      <span className="mono">{itemQty} <span className="sub-at">@</span> {formatCurrency(itemAvg)}</span>
                                      <span className="dot-sep">·</span>
                                      <span className="mono ltp-val">LTP <ShimmerPrice value={itemCur} /></span>
                                    </div>
                                  </div>

                                  <div className="mobile-card-right">
                                    <div className="mobile-card-val mono bold">
                                      {formatCurrency(itemCurVal)}
                                    </div>
                                    <div className={`mobile-card-pnl mono bold ${getPnlClass(itemPnl)}`}>
                                      <span className="mobile-card-pnl-amt">{itemPnl > 0 ? '+' : ''}{formatCurrency(itemPnl)}</span>
                                      <span className="mobile-card-pct">({formatPercent(itemPnlPct)})</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Hairline Weight Meter */}
                                <div className="mobile-card-hairline-track" title={`Weight: ${itemWeight.toFixed(1)}%`}>
                                  <div
                                    className="mobile-card-hairline-fill"
                                    style={{ width: `${Math.min(Math.max(itemWeight * 3, 2), 100)}%` }}
                                  />
                                </div>

                                {/* Expandable Action Drawer */}
                                {isCardExpanded && (
                                  <div role="presentation" className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                    <div className="mobile-drawer-stats">
                                      <div className="drawer-stat">
                                        <span className="drawer-stat-label">Invested Capital</span>
                                        <span className="drawer-stat-value mono">{formatCurrency(itemInvested)}</span>
                                      </div>
                                      <div className="drawer-stat">
                                        <span className="drawer-stat-label">Portfolio Weight</span>
                                        <span className="drawer-stat-value mono bold">{itemWeight.toFixed(1)}%</span>
                                      </div>
                                      <div className="drawer-stat">
                                        <span className="drawer-stat-label">Avg Buy Price</span>
                                        <span className="drawer-stat-value mono">{formatCurrency(itemAvg)}</span>
                                      </div>
                                      {isHoldings && (
                                        <div className="drawer-stat">
                                          <span className="drawer-stat-label">AI Signal</span>
                                          <div style={{ marginTop: '2px' }}>
                                            <AIRecommendationPill symbol={item.symbol} />
                                          </div>
                                        </div>
                                      )}
                                    </div>

                                    <div className="mobile-drawer-actions">
                                      <button
                                        type="button"
                                        className={`mobile-action-btn ${isHoldings ? 'add' : 'buy'}`}
                                        onClick={() => onQuickTrade?.(item.symbol, 'BUY', itemCur, undefined, item.accountId || item.account_id || accId)}
                                      >
                                        {isHoldings ? 'ADD' : 'BUY'}
                                      </button>
                                      <button
                                        type="button"
                                        className={`mobile-action-btn ${isHoldings ? 'exit' : 'sell'}`}
                                        onClick={() => onQuickTrade?.(item.symbol, 'SELL', itemCur, itemQty, item.accountId || item.account_id || accId)}
                                      >
                                        {isHoldings ? 'EXIT' : 'SELL'}
                                      </button>
                                      {!isHoldings && item.product === 'MIS' && (
                                        <button
                                          type="button"
                                          className="mobile-action-btn convert"
                                          onClick={() => handleConvert(item)}
                                          disabled={converting === item.symbol}
                                        >
                                          {converting === item.symbol ? '...' : 'Convert to CNC'}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="mobile-action-btn info"
                                        onClick={() => setSelectedSymbolAnalytics(item.symbol)}
                                        title="Instrument Analytics"
                                      >
                                        <Info size={13} />
                                        <span>Analytics</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {items.length > visibleItems.length && (
                            <div className="mobile-chunk-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', fontSize: '11px', color: 'var(--text-muted)' }}>
                              <span>Showing {visibleItems.length} of {items.length} {isHoldings ? (items.length === 1 ? 'equity' : 'equities') : (items.length === 1 ? 'position' : 'positions')}</span>
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  className="btn-table-action"
                                  style={{ padding: '4px 10px', fontSize: '11px', height: '26px' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAccountPageLimits(prev => ({ ...prev, [accId]: (prev[accId] || 25) + 25 }));
                                  }}
                                >
                                  Show 25 More
                                </button>
                                <button
                                  type="button"
                                  className="btn-table-action"
                                  style={{ padding: '4px 10px', fontSize: '11px', height: '26px' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAccountPageLimits(prev => ({ ...prev, [accId]: items.length }));
                                  }}
                                >
                                  Show All ({items.length})
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          /* Grouped by Symbol for Consolidated View */
          paginatedDataBySymbol.map(group => {
            const isCardExpanded = expandedRows.has(group.symbol) || density === 'comfortable';
            return (
              <div
                key={group.symbol}
                className={`mobile-holding-card ${isCardExpanded ? 'is-expanded' : ''} density-${density}`}
                onClick={() => toggleSymbolExpand(group.symbol)}
              >
                <div className="mobile-card-main-row">
                  <div className="mobile-card-left">
                    <div className="mobile-card-title-line">
                      <span className="mobile-card-symbol">{group.symbol}</span>
                      <span className="mobile-card-tag">{group.items.length} {group.items.length === 1 ? 'Vault' : 'Vaults'}</span>
                      {isHoldings && (
                        <AIRecommendationPill symbol={group.symbol} compact />
                      )}
                    </div>
                    <div className="mobile-card-sub-line">
                      <span className="mono">{group.qty} <span className="sub-at">@</span> {formatCurrency(group.avgPrice)}</span>
                      <span className="dot-sep">·</span>
                      <span className="mono ltp-val">LTP <ShimmerPrice value={group.currentPrice} /></span>
                    </div>
                  </div>

                  <div className="mobile-card-right">
                    <div className="mobile-card-val mono bold">
                      {formatCurrency(group.currentValue)}
                    </div>
                    <div className={`mobile-card-pnl mono bold ${getPnlClass(group.pnl)}`}>
                      <span className="mobile-card-pnl-amt">{group.pnl > 0 ? '+' : ''}{formatCurrency(group.pnl)}</span>
                      <span className="mobile-card-pct">({formatPercent(group.pnlPct)})</span>
                    </div>
                  </div>
                </div>

                {/* Hairline Weight Meter */}
                <div className="mobile-card-hairline-track" title={`Weight: ${group.weight.toFixed(1)}%`}>
                  <div
                    className="mobile-card-hairline-fill"
                    style={{ width: `${Math.min(Math.max(group.weight * 3, 2), 100)}%` }}
                  />
                </div>

                {/* Expanded Constituent Vault Breakdown & Trade Actions */}
                {isCardExpanded && (
                  <div role="presentation" className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                    <div className="mobile-drawer-stats">
                      <div className="drawer-stat">
                        <span className="drawer-stat-label">Total Invested</span>
                        <span className="drawer-stat-value mono">{formatCurrency(group.invested)}</span>
                      </div>
                      <div className="drawer-stat">
                        <span className="drawer-stat-label">Portfolio Weight</span>
                        <span className="drawer-stat-value mono bold">{group.weight.toFixed(1)}%</span>
                      </div>
                      <div className="drawer-stat">
                        <span className="drawer-stat-label">Weighted Avg</span>
                        <span className="drawer-stat-value mono">{formatCurrency(group.avgPrice)}</span>
                      </div>
                      {isHoldings && (
                        <div className="drawer-stat">
                          <span className="drawer-stat-label">AI Signal</span>
                          <div style={{ marginTop: '2px' }}>
                            <AIRecommendationPill symbol={group.symbol} />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mobile-expanded-vaults">
                      <div className="drawer-stat-label" style={{ marginBottom: '4px' }}>
                        Constituent Family Vaults ({group.items.length})
                      </div>
                      {group.items.map((it: any, idx: number) => {
                        const itQty = it.qty ?? it.total_qty ?? 0;
                        const itAvg = it.avgPrice ?? it.avg_price ?? 0;
                        const itPnl = it.pnl ?? it.total_pnl ?? 0;
                        const itAcc = it.accountId ?? it.account_id ?? it.broker ?? 'broker';
                        return (
                          <div key={idx} className="mobile-vault-breakdown-row">
                            <span className="breakdown-vault-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <AccountAvatar account={accounts.find(a => a.id === itAcc || a.userId === itAcc)} label={getAccountLabel(itAcc)} broker={getAccountBroker(itAcc)} size={18} />
                              <span>{getAccountLabel(itAcc)}</span>
                            </span>
                            <span className="mono">{itQty} @ {formatCurrency(itAvg)}</span>
                            <span className={`mono bold ${getPnlClass(itPnl)}`}>{formatCurrency(itPnl)}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mobile-drawer-actions" style={{ marginTop: '8px' }}>
                      <button
                        type="button"
                        className={`mobile-action-btn ${isHoldings ? 'add' : 'buy'}`}
                        onClick={() => {
                          const singleAcc = group.items?.length === 1 ? (group.items[0].accountId || group.items[0].account_id) : undefined;
                          onQuickTrade?.(group.symbol, 'BUY', group.currentPrice, undefined, singleAcc);
                        }}
                      >
                        {isHoldings ? 'ADD' : 'BUY'}
                      </button>
                      <button
                        type="button"
                        className={`mobile-action-btn ${isHoldings ? 'exit' : 'sell'}`}
                        onClick={() => {
                          const singleAcc = group.items?.length === 1 ? (group.items[0].accountId || group.items[0].account_id) : undefined;
                          onQuickTrade?.(group.symbol, 'SELL', group.currentPrice, group.qty, singleAcc);
                        }}
                      >
                        {isHoldings ? 'EXIT' : 'SELL'}
                      </button>
                      <button
                        type="button"
                        className="mobile-action-btn info"
                        onClick={() => setSelectedSymbolAnalytics(group.symbol)}
                        title="Instrument Analytics"
                      >
                        <Info size={13} />
                        <span>Analytics</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      )}

      {groupBy === 'symbol' && dataBySymbol.length > 0 && (
        <TablePagination
          currentPage={symbolPagination.currentPage}
          totalItems={symbolPagination.totalItems}
          pageSize={symbolPagination.pageSize}
          onPageChange={symbolPagination.setCurrentPage}
          onPageSizeChange={symbolPagination.setPageSize}
          pageSizeOptions={[10, 25, 50, 100]}
        />
      )}

      {/* Fundamental & Technical Details Modal */}
      {selectedSymbolAnalytics && (
        <Suspense fallback={null}>
          <InstrumentDetailsModal
            symbol={selectedSymbolAnalytics}
            onClose={() => setSelectedSymbolAnalytics(null)}
            onQuickTrade={onQuickTrade}
          />
        </Suspense>
      )}
    </div>
  );
}
