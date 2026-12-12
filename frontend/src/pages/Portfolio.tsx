import React, { lazy, Suspense, useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { PortfolioTable } from '../components/portfolio/PortfolioTable';
import '../components/portfolio/PortfolioTable.css';
import { useQuickTrade } from '../context/QuickTradeContext';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { BrokerLogo } from '../components/accounts/BrokerLogo';
import { AccountAvatar } from '../components/common/AccountAvatar';
import { InstrumentLogo } from '../components/common/InstrumentLogo';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useAppModal } from '../context/AppModalContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { LoadingState } from '../components/common/StateView';
import {
  fetchHoldings,
  fetchMFHoldings,
  fetchPositions,
  fetchPortfolioSummary,
  fetchPortfolioAnalyzer,
  fetchSips,
  fetchOpenOrders,
  placeMFOrder,
  placeMFSIP,
  cancelMFSIP,
  modifyMFSIP,
  fetchRiskTrajectory,
  updateWeights,
  fetchMFConviction,
  MFConvictionSignal
} from '../utils/api';
import { Holding, MFHolding, Position, PortfolioSummary, Account, SIPItem, OpenOrder } from '../types';
import { formatCurrency, formatPercent, getPnlClass, calculateSipCommitment, getMonthlySipEquivalent, resolveSipFundDisplay } from '../utils/formatters';
import { SectionHelpButton } from '../components/common/SectionHelpModal';

const FamilyWealthAnalyzer = lazy(() =>
  import('../components/portfolio/FamilyWealthAnalyzer').then(m => ({ default: m.FamilyWealthAnalyzer })),
);
const AuctionYieldScanner = lazy(() =>
  import('../components/portfolio/AuctionYieldScanner').then(m => ({ default: m.AuctionYieldScanner })),
);
const MFOverlapAnalyzer = lazy(() =>
  import('../components/mf/MFOverlapAnalyzer').then(m => ({ default: m.MFOverlapAnalyzer })),
);
const FamilyRebalancingSection = lazy(() =>
  import('../components/portfolio/FamilyRebalancingSection').then(m => ({ default: m.FamilyRebalancingSection })),
);
const SmartSIPSweepModal = lazy(() =>
  import('../components/mf/SmartSIPSweepModal').then(m => ({ default: m.SmartSIPSweepModal })),
);
const CASImporterModal = lazy(() =>
  import('../components/mf/CASImporterModal').then(m => ({ default: m.CASImporterModal })),
);
const RegularToDirectSwitchModal = lazy(() =>
  import('../components/mf/RegularToDirectSwitchModal').then(m => ({ default: m.RegularToDirectSwitchModal })),
);
import {
  Layers, Activity, PieChart, BarChart3, Plus,
  RefreshCw, X, Play, Pause, AlignJustify, LayoutList, GanttChart,
  Search, ChevronRight, ChevronDown, ChevronsDownUp, ChevronsUpDown, ArrowUpDown,
  Wallet, Percent, ArrowDown, Cpu, Repeat, Zap, UploadCloud,
  TrendingUp, TrendingDown, Minus, AlertTriangle
} from 'lucide-react';
import './Portfolio.css';

function MFConvictionCell({ signal, fundName }: { signal?: MFConvictionSignal; fundName: string }) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (!signal) {
    return <span style={{ color: 'var(--text-muted)', fontSize: '11px', opacity: 0.5 }}>-</span>;
  }

  const styleMap: Record<string, { bg: string; border: string; color: string; label: string }> = {
    ACCUMULATE: {
      bg: 'color-mix(in srgb, var(--profit-green) 16%, transparent)',
      border: 'color-mix(in srgb, var(--profit-green) 38%, transparent)',
      color: 'var(--profit-green)',
      label: 'ACCUMULATE',
    },
    STRONG_HOLD: {
      bg: 'color-mix(in srgb, var(--accent-cyan) 14%, transparent)',
      border: 'color-mix(in srgb, var(--accent-cyan) 35%, transparent)',
      color: 'var(--accent-cyan)',
      label: 'STRONG HOLD',
    },
    HOLD: {
      bg: 'color-mix(in srgb, var(--text-muted) 12%, transparent)',
      border: 'color-mix(in srgb, var(--text-muted) 28%, transparent)',
      color: 'var(--text-secondary)',
      label: 'HOLD',
    },
    REVIEW_OVERLAP: {
      bg: 'color-mix(in srgb, var(--accent-amber) 16%, transparent)',
      border: 'color-mix(in srgb, var(--accent-amber) 38%, transparent)',
      color: 'var(--accent-amber)',
      label: 'OVERLAP',
    },
    SWITCH_DIRECT: {
      bg: 'color-mix(in srgb, var(--loss-red) 18%, transparent)',
      border: 'color-mix(in srgb, var(--loss-red) 40%, transparent)',
      color: 'color-mix(in srgb, var(--loss-red) 85%, #ffffff)',
      label: 'SWITCH DIRECT',
    },
  };

  const s = styleMap[signal.action] ?? styleMap.HOLD;
  const IconComp =
    signal.action === 'ACCUMULATE' || signal.action === 'STRONG_HOLD'
      ? TrendingUp
      : signal.action === 'SWITCH_DIRECT'
        ? TrendingDown
        : signal.action === 'REVIEW_OVERLAP'
          ? AlertTriangle
          : Minus;

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }} ref={popRef}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 8px',
          borderRadius: '20px',
          background: s.bg,
          border: `1px solid ${s.border}`,
          color: s.color,
          fontSize: '10.5px',
          fontWeight: 700,
          letterSpacing: '0.03em',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          fontFamily: 'var(--font-mono, monospace)',
          lineHeight: '1.4',
        }}
        title={`MF AI Conviction: ${s.label} (${signal.confidence.toFixed(0)}%) - Click for reasoning`}
      >
        <IconComp size={11} />
        <span>{s.label}</span>
        {signal.is_top_sip_pick && (
          <span
            style={{
              padding: '0 4px',
              borderRadius: '4px',
              background: 'var(--accent-amber)',
              color: '#090d16',
              fontSize: '9px',
              fontWeight: 800,
              letterSpacing: '0.04em',
            }}
            title="Highest forward regime potential with portfolio headroom"
          >
            TOP SIP
          </span>
        )}
        <span style={{ opacity: 0.85, fontWeight: 600, marginLeft: '2px' }}>{signal.confidence.toFixed(0)}%</span>
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            zIndex: 9999,
            top: 'calc(100% + 8px)',
            right: 0,
            width: '310px',
            background: 'var(--bg-secondary)',
            border: `1px solid ${s.border}`,
            borderRadius: '10px',
            padding: '14px 16px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(16px)',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Cpu size={13} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
              <span style={{ fontWeight: 700, fontSize: '11.5px', color: 'var(--text-primary)', lineHeight: 1.3 }}>
                MF AI Analysis · {fundName}
              </span>
            </div>
            <span style={{
              padding: '2px 7px', borderRadius: '20px', flexShrink: 0,
              background: s.bg, border: `1px solid ${s.border}`,
              color: s.color, fontSize: '10px', fontWeight: 700,
            }}>
              {s.label} · {signal.confidence.toFixed(0)}%
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
            <div style={{ background: 'color-mix(in srgb, var(--text-primary) 5%, transparent)', borderRadius: '6px', padding: '7px 8px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>Category &amp; Plan</div>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '11.5px' }}>
                {signal.category} · {signal.plan_type}
              </div>
            </div>
            <div style={{ background: 'color-mix(in srgb, var(--text-primary) 5%, transparent)', borderRadius: '6px', padding: '7px 8px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '2px' }}>Regime Fit · Weight</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: s.color, fontSize: '11.5px' }}>
                {signal.regime_fit_delta !== undefined ? `${signal.regime_fit_delta >= 0 ? '+' : ''}${signal.regime_fit_delta.toFixed(0)} · ` : ''}
                {signal.weight_pct.toFixed(1)}% ({signal.peer_count}f)
              </div>
            </div>
          </div>

          {signal.reasons.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                MF Conviction Signals
              </div>
              {signal.reasons.map((r, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', marginBottom: '5px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  <span style={{ color: s.color, flexShrink: 0, marginTop: '1px' }}>›</span>
                  <span>{r}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: '8px', fontSize: '10px', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.75 }}>
            MF-specific AI diagnostic (TER, overlap, sizing, alpha)
          </div>
        </div>
      )}
    </div>
  );
}

type StyleBoxCap = 'Large' | 'Mid' | 'Small';
type StyleBoxStyle = 'Value' | 'Blend' | 'Growth';

const STYLE_BOX_CAPS: StyleBoxCap[] = ['Large', 'Mid', 'Small'];
const STYLE_BOX_STYLES: StyleBoxStyle[] = ['Value', 'Blend', 'Growth'];

const DEBT_ONLY_RE = /\b(liquid|overnight|money market|gilt|corporate bond|short duration|ultra short|low duration|banking & psu|dynamic bond|credit risk|floater|medium duration|long duration|target maturity)\b/i;

function classifyMFStyleCell(
  mf: MFHolding,
  signal?: MFConvictionSignal
): { cap: StyleBoxCap; style: StyleBoxStyle } | null {
  const name = (mf.fund_name || mf.fundName || mf.tradingsymbol || mf.symbol || '').trim();
  const category = (signal?.category || '').trim();
  const text = `${category} ${name}`.toLowerCase();
  if (!text.trim() || DEBT_ONLY_RE.test(text)) return null;

  let cap: StyleBoxCap = 'Large';
  if (/small[\s-]?cap|smallcap|micro[\s-]?cap/i.test(text)) {
    cap = 'Small';
  } else if (/mid[\s-]?cap|midcap/i.test(text)) {
    cap = 'Mid';
  }

  let style: StyleBoxStyle = 'Blend';
  if (/\b(value|contra|dividend yield|enhanced value|psu)\b/i.test(text)) {
    style = 'Value';
  } else if (/\b(growth|momentum|alpha|opportunit|emerging|innovation|tech|digital|consumption)\b/i.test(text)) {
    style = 'Growth';
  }

  return { cap, style };
}

interface StyleBoxCellDatum {
  cap: StyleBoxCap;
  style: StyleBoxStyle;
  value: number;
  weightPct: number;
  count: number;
  funds: string[];
}

function MFStyleBoxMatrix({
  mfHoldings,
  mfConvictionMap
}: {
  mfHoldings: MFHolding[];
  mfConvictionMap: Record<string, MFConvictionSignal>;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { cells, totalValue, maxPct, capTotals, styleTotals, topCellKey } = useMemo(() => {
    const acc = new Map<string, { value: number; count: number; funds: string[] }>();
    for (const cap of STYLE_BOX_CAPS) {
      for (const style of STYLE_BOX_STYLES) {
        acc.set(`${cap}-${style}`, { value: 0, count: 0, funds: [] });
      }
    }

    let total = 0;
    for (const mf of mfHoldings) {
      const val = Number(mf.current_value ?? mf.currentValue ?? 0);
      if (!Number.isFinite(val) || val <= 0) continue;

      const key = (mf.tradingsymbol || mf.symbol || mf.isin || mf.fund_name || mf.fundName || '').toUpperCase();
      const classified = classifyMFStyleCell(mf, mfConvictionMap[key]);
      if (!classified) continue;

      const cellKey = `${classified.cap}-${classified.style}`;
      const bucket = acc.get(cellKey)!;
      bucket.value += val;
      bucket.count += 1;
      const label = mf.fund_name || mf.fundName || mf.tradingsymbol || mf.symbol || 'Scheme';
      if (!bucket.funds.includes(label)) bucket.funds.push(label);
      total += val;
    }

    const list: StyleBoxCellDatum[] = [];
    const capMap: Record<StyleBoxCap, number> = { Large: 0, Mid: 0, Small: 0 };
    const styleMap: Record<StyleBoxStyle, number> = { Value: 0, Blend: 0, Growth: 0 };
    let peakPct = 0;
    let peakKey: string | null = null;

    for (const cap of STYLE_BOX_CAPS) {
      for (const style of STYLE_BOX_STYLES) {
        const entry = acc.get(`${cap}-${style}`)!;
        const weightPct = total > 0 ? (entry.value / total) * 100 : 0;
        capMap[cap] += weightPct;
        styleMap[style] += weightPct;
        const cellKey = `${cap}-${style}`;
        if (weightPct > peakPct) {
          peakPct = weightPct;
          peakKey = cellKey;
        }
        list.push({
          cap,
          style,
          value: entry.value,
          weightPct,
          count: entry.count,
          funds: entry.funds
        });
      }
    }

    return {
      cells: list,
      totalValue: total,
      maxPct: peakPct,
      capTotals: capMap,
      styleTotals: styleMap,
      topCellKey: peakKey
    };
  }, [mfHoldings, mfConvictionMap]);

  const styleColors: Record<StyleBoxStyle, string> = {
    Value: '#3b82f6',
    Blend: '#8b5cf6',
    Growth: '#10b981'
  };

  const activeKey = selectedKey ?? topCellKey;
  const activeCell = cells.find((c) => `${c.cap}-${c.style}` === activeKey) || null;
  const activeAccent = activeCell ? styleColors[activeCell.style] : '#8b5cf6';

  return (
    <div className="glass-card mf-stylebox-card">
      <div className="mf-stylebox-header">
        <div>
          <h3 className="mf-stylebox-title">Factor &amp; Style Box Matrix</h3>
          <p className="mf-stylebox-sub">
            3×3 equity style &amp; market-cap exposure derived from live mutual fund holdings
          </p>
        </div>
        {totalValue > 0 && (
          <div className="mf-stylebox-corpus-pill mono">
            Classified Corpus: <strong>{formatCurrency(totalValue)}</strong>
          </div>
        )}
      </div>

      {totalValue <= 0 ? (
        <div className="mf-stylebox-empty">
          <PieChart size={28} style={{ color: 'var(--text-muted)', opacity: 0.55, margin: '0 auto 8px' }} />
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
            No Equity Style Box Exposure Available
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Add or sync equity mutual fund holdings to populate the Value / Blend / Growth × Large / Mid / Small matrix.
          </div>
        </div>
      ) : (
        <div className="mf-stylebox-workspace">
          {/* Left: 3x3 Heatmap & Proportional Style Grid */}
          <div className="mf-stylebox-matrix" role="grid" aria-label="Factor and Style Box 3x3 Matrix">
            <div className="mf-stylebox-corner" />
            {STYLE_BOX_STYLES.map((styleCol) => {
              const colColor = styleColors[styleCol];
              const colPct = styleTotals[styleCol] ?? 0;
              return (
                <div key={`col-${styleCol}`} className="mf-stylebox-col-head" style={{ '--sb-accent': colColor } as React.CSSProperties}>
                  <span className="mf-stylebox-col-name">{styleCol}</span>
                  <span className="mono mf-stylebox-col-pct">{colPct.toFixed(1)}%</span>
                </div>
              );
            })}

            {STYLE_BOX_CAPS.map((capRow) => {
              const rowPct = capTotals[capRow] ?? 0;
              return (
                <div key={`row-${capRow}`} className="mf-stylebox-row-group" role="row">
                  <div className="mf-stylebox-row-head">
                    <span className="mf-stylebox-row-name">{capRow} Cap</span>
                    <span className="mono mf-stylebox-row-pct">{rowPct.toFixed(1)}%</span>
                  </div>
                  {STYLE_BOX_STYLES.map((styleCol) => {
                    const cell = cells.find((c) => c.cap === capRow && c.style === styleCol)!;
                    const cellKey = `${cell.cap}-${cell.style}`;
                    const accent = styleColors[styleCol];
                    const isSelected = activeKey === cellKey;
                    const isZero = cell.value <= 0;
                    const intensity = maxPct > 0 ? Math.min(22, Math.max(5, Math.round((cell.weightPct / maxPct) * 20))) : 5;
                    const bubbleSize = isZero ? 0 : Math.min(20, Math.max(8, 8 + Math.sqrt(cell.weightPct / Math.max(1, maxPct)) * 12));

                    return (
                      <button
                        key={cellKey}
                        type="button"
                        role="gridcell"
                        aria-selected={isSelected}
                        disabled={isZero}
                        onClick={() => setSelectedKey(cellKey)}
                        className={`mf-stylebox-cell ${isZero ? 'empty' : ''} ${isSelected ? 'selected' : ''}`}
                        style={{
                          '--sb-accent': accent,
                          '--sb-heat': `${intensity}%`
                        } as React.CSSProperties}
                        title={
                          isZero
                            ? `${capRow} Cap · ${styleCol}: 0%`
                            : `${capRow} Cap · ${styleCol}: ${cell.weightPct.toFixed(1)}% (${formatCurrency(cell.value)}) across ${cell.count} schemes`
                        }
                      >
                        {isZero ? (
                          <span className="mono mf-stylebox-zero">0%</span>
                        ) : (
                          <>
                            <div className="mf-stylebox-cell-top">
                              <span
                                className="mf-stylebox-orb"
                                style={{ width: `${bubbleSize}px`, height: `${bubbleSize}px` }}
                                aria-hidden="true"
                              />
                              <span className="mono mf-stylebox-cell-pct">{cell.weightPct.toFixed(1)}%</span>
                            </div>
                            <div className="mf-stylebox-cell-mid">
                              <span className="mono mf-stylebox-cell-val">{formatCurrency(cell.value)}</span>
                              <span className="mf-stylebox-cell-count">
                                {cell.count} {cell.count === 1 ? 'fund' : 'funds'}
                              </span>
                            </div>
                            <div className="mf-stylebox-cell-bar-bg">
                              <div
                                className="mf-stylebox-cell-bar-fill"
                                style={{ width: `${Math.min(100, Math.max(6, cell.weightPct))}%` }}
                              />
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Right: Live Factor Axis Distribution & Selected Box Schemes */}
          <aside className="mf-stylebox-inspector" aria-label="Selected Style Box Details">
            <div className="mf-stylebox-axis-block">
              <div className="mf-stylebox-axis-title">Market-Cap &amp; Style Distribution</div>
              <div className="mf-stylebox-axis-bars">
                {STYLE_BOX_CAPS.map((cap) => {
                  const pct = capTotals[cap] ?? 0;
                  return (
                    <div key={`axis-cap-${cap}`} className="mf-stylebox-axis-row">
                      <span>{cap} Cap</span>
                      <div className="mf-stylebox-axis-track">
                        <div className="mf-stylebox-axis-fill cap" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                      <strong className="mono">{pct.toFixed(1)}%</strong>
                    </div>
                  );
                })}
              </div>
              <div className="mf-stylebox-axis-bars" style={{ marginTop: '6px' }}>
                {STYLE_BOX_STYLES.map((st) => {
                  const pct = styleTotals[st] ?? 0;
                  return (
                    <div
                      key={`axis-st-${st}`}
                      className="mf-stylebox-axis-row"
                      style={{ '--sb-accent': styleColors[st] } as React.CSSProperties}
                    >
                      <span className="mf-stylebox-style-lbl">{st}</span>
                      <div className="mf-stylebox-axis-track">
                        <div
                          className="mf-stylebox-axis-fill"
                          style={{ width: `${Math.min(100, pct)}%`, background: styleColors[st] }}
                        />
                      </div>
                      <strong className="mono">{pct.toFixed(1)}%</strong>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeCell && (
              <div className="mf-stylebox-selected-card" style={{ '--sb-accent': activeAccent } as React.CSSProperties}>
                <div className="mf-stylebox-selected-head">
                  <div>
                    <div className="mf-stylebox-selected-kicker">SELECTED QUADRANT</div>
                    <div className="mf-stylebox-selected-name">
                      {activeCell.cap} Cap · {activeCell.style}
                    </div>
                  </div>
                  <span className="mono mf-stylebox-selected-badge">
                    {activeCell.weightPct.toFixed(1)}%
                  </span>
                </div>

                <div className="mf-stylebox-selected-stats">
                  <div>
                    <span>Allocated Corpus</span>
                    <strong className="mono">{formatCurrency(activeCell.value)}</strong>
                  </div>
                  <div>
                    <span>Contributing Schemes</span>
                    <strong className="mono">{activeCell.count} {activeCell.count === 1 ? 'scheme' : 'schemes'}</strong>
                  </div>
                </div>

                {activeCell.funds.length > 0 && (
                  <ul className="mf-stylebox-fund-list">
                    {activeCell.funds.slice(0, 5).map((fn) => (
                      <li key={fn} title={fn}>{fn}</li>
                    ))}
                    {activeCell.funds.length > 5 && (
                      <li className="mf-stylebox-more">+{activeCell.funds.length - 5} more schemes</li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

type PortfolioTab = 'holdings' | 'positions' | 'mf' | 'sips' | 'funds' | 'analyzer' | 'rebalance' | 'auctions';

type MFSection = 'schemes' | 'profiles' | 'overlap' | 'stocks' | 'allocation' | 'mcap' | 'factors' | 'stress' | 'observations' | 'sips' | 'dip_catcher' | 'sweep' | 'swp';

type AnalyzerSection = 'overview' | 'allocation' | 'vaults' | 'sectors' | 'holdings' | 'sankey';

interface PortfolioProps {
  defaultTab?: PortfolioTab;
  mfSection?: MFSection;
  analyzerSection?: AnalyzerSection;
}

export function Portfolio({ defaultTab, mfSection, analyzerSection }: PortfolioProps = {}) {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setIndividualScope,
  } = usePortfolioScope();

  const { showSuccess, showError, showConfirm } = useAppModal();
  const { openQuickTrade } = useQuickTrade();

  const [mfModalState, setMfModalState] = useState<{ isOpen: boolean; mode: 'buy' | 'redeem' | 'sip'; symbol?: string; accountId?: string } | null>(null);
  const [mfForm, setMfForm] = useState({ symbol: '', amount: 1000, qty: 0, type: 'amount', freq: 'monthly', date: 1, accountId: '' });
  const [mfLoading, setMfLoading] = useState(false);
  const [modifySipModal, setModifySipModal] = useState<{ sip: SIPItem; amount: number; frequency: string; day: number } | null>(null);
  const [isModifyingSip, setIsModifyingSip] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const urlTab = searchParams.get('tab');
  const isDedicatedRoute = Boolean(defaultTab) || (location.pathname !== '/portfolio' && (location.pathname.startsWith('/portfolio/') || location.pathname.startsWith('/mf')));

  const [trajectoryData, setTrajectoryData] = useState<any>(null);
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>({});
  const [isSavingTargets, setIsSavingTargets] = useState(false);
  const isMobileView = useMediaQuery('(max-width: 768px)');

  type PortfolioTab = 'holdings' | 'positions' | 'mf' | 'sips' | 'funds' | 'analyzer' | 'rebalance' | 'auctions';

  const [activeTab, setActiveTab] = useState<PortfolioTab>(() => {
    if (defaultTab) return defaultTab;
    if (typeof window !== 'undefined') {
      const pathSegment = window.location.pathname.replace('/portfolio/', '') as PortfolioTab;
      if (['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(pathSegment)) {
        return pathSegment === 'funds' ? 'mf' : pathSegment;
      }
      const search = new URLSearchParams(window.location.search);
      const qTab = search.get('tab');
      if (search.get('tax_section') || window.location.pathname === '/reports') {
        navigate('/vaults/accounting', { replace: true });
        return 'rebalance';
      }
      if (qTab === 'open_orders') {
        window.location.href = '/trading';
        return 'holdings';
      }
      if (qTab === 'funds') return 'mf';
      if (qTab && ['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(qTab)) {
        return qTab as PortfolioTab;
      }
      if (window.location.hash) {
        const h = window.location.hash.replace(/^#/, '').toLowerCase();
        if (h === 'open_orders') {
          window.location.href = '/trading';
          return 'holdings';
        }
        if (h === 'funds') return 'mf';
        if (['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(h)) {
          return h as PortfolioTab;
        }
      }
    }
    return 'rebalance';
  });

  const [isDetailedCollapsed, setIsDetailedCollapsed] = useState<boolean>(() => {
    if (isDedicatedRoute) return false;
    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const qTab = search.get('tab');
      if (qTab && ['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(qTab)) {
        return false;
      }
      if (window.location.hash) {
        const h = window.location.hash.replace(/^#/, '').toLowerCase();
        if (['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(h)) {
          return false;
        }
      }
    }
    return false;
  });

  useEffect(() => {
    if (defaultTab) {
      setActiveTab(defaultTab);
      setIsDetailedCollapsed(false);
      return;
    }
    const pathSegment = location.pathname.replace('/portfolio/', '') as PortfolioTab;
    if (['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(pathSegment)) {
      setActiveTab(pathSegment === 'funds' ? 'mf' : pathSegment);
      setIsDetailedCollapsed(false);
      return;
    }
    if (urlTab === 'open_orders') {
      window.location.href = '/trading';
      return;
    }
    if (window.location.pathname === '/reports' || searchParams.get('tax_section')) {
      navigate('/vaults/accounting', { replace: true });
      return;
    }
    if (urlTab === 'funds') {
      setActiveTab('mf');
      setIsDetailedCollapsed(false);
      return;
    }
    if (urlTab && ['holdings', 'positions', 'mf', 'sips', 'funds', 'analyzer', 'risk', 'rebalance', 'auctions'].includes(urlTab)) {
      setActiveTab(urlTab as PortfolioTab);
      setIsDetailedCollapsed(false);
    }
  }, [defaultTab, location.pathname, urlTab, searchParams]);

  useEffect(() => {
    fetchRiskTrajectory(selectedAccountId || 'ALL')
      .then(d => setTrajectoryData(d))
      .catch(() => { });
  }, [selectedAccountId]);

  useEffect(() => {
    if (accounts.length > 0) {
      const initial: Record<string, number> = {};
      let sum = 0;
      accounts.forEach(acc => {
        const raw = (acc as any).allocationWeight !== undefined
          ? (acc as any).allocationWeight
          : ((acc as any).allocation_weight ?? 0);
        sum += Number(raw) || 0;
      });

      // If backend weights are expressed as decimal fractions (0.0 to 1.0), convert to percentage points (0 to 100)
      const isFractionRange = sum > 0 && sum <= 1.5;

      accounts.forEach(acc => {
        const raw = (acc as any).allocationWeight !== undefined
          ? (acc as any).allocationWeight
          : ((acc as any).allocation_weight ?? 0);
        const cur = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
        let tgt: number;
        if (raw !== undefined && raw !== null && raw > 0) {
          tgt = isFractionRange ? Number(raw) * 100 : (Number(raw) <= 1.0 ? Number(raw) * 100 : Number(raw));
        } else {
          tgt = accounts.length ? 100 / accounts.length : cur;
        }
        initial[acc.id] = Math.round(tgt * 10) / 10;
      });
      setTargetWeights(initial);
    }
  }, [accounts]);

  const totalTargetSum = useMemo(() => {
    return Object.values(targetWeights).reduce((a, b) => a + (Number(b) || 0), 0);
  }, [targetWeights]);

  const isTargetSumValid = Math.abs(totalTargetSum - 100) < 0.5;

  const handleTargetWeightChange = (accId: string, val: number) => {
    setTargetWeights(prev => ({ ...prev, [accId]: val }));
  };

  const handleEqualize = () => {
    if (!accounts.length) return;
    const count = accounts.length;
    const base = Math.floor(1000 / count) / 10;
    const remainder = Math.round((100 - base * count) * 10) / 10;
    const next: Record<string, number> = {};
    accounts.forEach((acc, i) => {
      next[acc.id] = i === 0 ? Math.round((base + remainder) * 10) / 10 : base;
    });
    setTargetWeights(next);
  };

  const handleResetToHoldings = () => {
    const totalVal = accounts.reduce((acc, a) => acc + (a.holdingsValue || 0), 0);
    if (totalVal <= 0) return;
    const next: Record<string, number> = {};
    accounts.forEach(acc => {
      const pct = Math.round(((acc.holdingsValue || 0) / totalVal) * 1000) / 10;
      next[acc.id] = pct;
    });
    setTargetWeights(next);
  };

  const handleSaveRebalanceTargets = async () => {
    if (!isTargetSumValid) {
      showError({
        title: 'Target Allocations Invalid',
        badge: 'REBALANCE // VALIDATION_ERROR',
        message: 'The sum of all vault target weights must equal exactly 100.0% before saving.',
        actionLabel: 'Understood'
      });
      return;
    }
    try {
      setIsSavingTargets(true);
      // Normalize to 0.0 - 1.0 range for backend API (/accounts/weights expects 0.0 to 1.0)
      const normalizedMap: Record<string, number> = {};
      Object.entries(targetWeights).forEach(([id, val]) => {
        normalizedMap[id] = val > 1.0 ? Number((val / 100).toFixed(4)) : Number(val);
      });
      await updateWeights(normalizedMap);
      showSuccess({
        title: 'Target Allocations Saved',
        badge: 'REBALANCE // COMMITTED',
        message: 'Family vault weights have been updated and synchronized.',
        actionLabel: 'Dismiss'
      });
    } catch (err: any) {
      showError({
        title: 'Failed to Save Allocations',
        badge: 'REBALANCE // ERROR',
        message: err?.message || 'Failed to update target weights',
        actionLabel: 'Dismiss'
      });
    } finally {
      setIsSavingTargets(false);
    }
  };

  const handleSwitchTabAndScroll = useCallback((tab: PortfolioTab) => {
    setIsDetailedCollapsed(false);
    setActiveTab(tab);
    if (isDedicatedRoute) {
      navigate(`/portfolio/${tab}`, { replace: true });
    } else {
      setSearchParams({ tab });
    }
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById('portfolio-tabs-section');
        if (el) {
          const shell = el.closest('.portfolio-page-shell') as HTMLElement | null;
          if (shell) {
            const elRect = el.getBoundingClientRect();
            const shellRect = shell.getBoundingClientRect();
            const targetScroll = elRect.top - shellRect.top + shell.scrollTop - 12;
            shell.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
          } else {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }, 50);
    }
  }, [isDedicatedRoute, navigate, setSearchParams]);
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
  const [expandedMfId, setExpandedMfId] = useState<string | null>(null);
  const [expandedSipId, setExpandedSipId] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mfHoldings, setMfHoldings] = useState<MFHolding[]>([]);
  const [mfConvictionMap, setMfConvictionMap] = useState<Record<string, MFConvictionSignal>>({});
  const [sips, setSips] = useState<SIPItem[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [, setOpenOrders] = useState<OpenOrder[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [analyzerData, setAnalyzerData] = useState<any>(null);
  const [selectedSweepSip, setSelectedSweepSip] = useState<SIPItem | null>(null);
  const [isSweepModalOpen, setIsSweepModalOpen] = useState(false);
  const [isCasModalOpen, setIsCasModalOpen] = useState(false);
  const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);

  const handleOpenSweepModal = (sipItem?: SIPItem) => {
    if (sipItem) {
      setSelectedSweepSip(sipItem);
    } else if (sips.length > 0) {
      const activeOne = sips.find(s => s.status === 'ACTIVE') || sips[0];
      setSelectedSweepSip(activeOne);
    }
    setIsSweepModalOpen(true);
  };

  const loadData = useCallback(async (refresh: boolean = false) => {
    if (refresh) setIsRefreshing(true);
    else setLoading(true);
    try {
      const [h, mf, s, p, o, sum, mfConv] = await Promise.all([
        fetchHoldings(selectedAccountId),
        fetchMFHoldings(selectedAccountId),
        fetchSips(selectedAccountId, refresh),
        fetchPositions(selectedAccountId),
        fetchOpenOrders(selectedAccountId),
        fetchPortfolioSummary(selectedAccountId),
        fetchMFConviction(selectedAccountId).catch(() => ({} as Record<string, MFConvictionSignal>)),
      ]);
      setHoldings(h);
      setMfHoldings(mf);
      setSips(s);
      setPositions(p);
      setOpenOrders(o);
      setSummary(sum);
      setMfConvictionMap(mfConv);
    } catch (err: any) {
      console.warn('[Portfolio] Data load notice:', err?.message || err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    fetchPortfolioAnalyzer().then(setAnalyzerData).catch(err => console.warn('[Portfolio] Analyzer notice:', err?.message || err));
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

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
        setMfModalState(null);
        await loadData(true);
        showSuccess({
          title: 'SIP Registered Successfully',
          badge: 'MUTUAL_FUND_SIP // CREATED',
          message: `Systematic Investment Plan for ${mfForm.symbol.toUpperCase()} has been registered.`,
          receipt: [
            { label: 'SCHEME', value: mfForm.symbol.toUpperCase() },
            { label: 'AMOUNT', value: `₹${mfForm.amount.toLocaleString('en-IN')}` },
            { label: 'FREQUENCY', value: mfForm.freq.toUpperCase() },
            { label: 'INSTALLMENT DAY', value: `${mfForm.date}th of month` },
            { label: 'VAULT ACCOUNT', value: mfForm.accountId },
          ]
        });
      } else {
        const mode = mfModalState?.mode === 'buy' ? 'BUY' : 'REDEEM';
        await placeMFOrder({
          account_id: mfForm.accountId,
          tradingsymbol: mfForm.symbol.toUpperCase(),
          transaction_type: mfModalState?.mode === 'buy' ? 'BUY' : 'SELL',
          ...(mfForm.type === 'amount' ? { amount: mfForm.amount } : { quantity: mfForm.qty })
        });
        setMfModalState(null);
        await loadData(true);
        showSuccess({
          title: `Mutual Fund ${mode === 'BUY' ? 'Purchase' : 'Redemption'} Executed`,
          badge: `MUTUAL_FUND // ${mode}`,
          message: `${mode === 'BUY' ? 'Purchase' : 'Redemption'} order for ${mfForm.symbol.toUpperCase()} placed successfully.`,
          receipt: [
            { label: 'SCHEME', value: mfForm.symbol.toUpperCase() },
            { label: 'TRANSACTION', value: mode },
            { label: 'VALUE / QTY', value: mfForm.type === 'amount' ? `₹${mfForm.amount.toLocaleString('en-IN')}` : `${mfForm.qty} units` },
            { label: 'VAULT ACCOUNT', value: mfForm.accountId },
          ]
        });
      }
    } catch (err: any) {
      showError({
        title: 'Mutual Fund Order Failed',
        badge: 'MUTUAL_FUND // ORDER_ERROR',
        message: err.message || 'Broker could not process this transaction.'
      });
    } finally {
      setMfLoading(false);
    }
  };

  const handleCancelSip = (sipId: string, accId: string, fundName?: string) => {
    showConfirm({
      title: 'Cancel Recurring SIP Commitment?',
      badge: 'SIP_CANCELLATION // CONFIRMATION',
      message: `Are you sure you want to cancel the active SIP for ${fundName || sipId}? This will terminate future scheduled debits for this scheme across vault ${accId}.`,
      confirmLabel: 'Confirm & Cancel SIP',
      cancelLabel: 'Keep Active',
      danger: true,
      onConfirm: async () => {
        try {
          await cancelMFSIP(sipId, accId);
          // Instant optimistic removal
          setSips(prev => prev.filter(s => (s.sip_id || (s as any).sipId) !== sipId));
          loadData(true);
          showSuccess({
            title: 'SIP Cancelled Successfully',
            badge: 'SIP_CANCELLATION // EXECUTED',
            message: `The SIP commitment for ${fundName || sipId} has been cancelled. No further debits will occur.`,
            receipt: [
              { label: 'SIP ID', value: sipId },
              { label: 'SCHEME', value: fundName || sipId },
              { label: 'STATUS', value: 'CANCELLED' },
              { label: 'VAULT ACCOUNT', value: accId },
            ]
          });
        } catch (err: any) {
          showError({
            title: 'Failed to Cancel SIP',
            badge: 'SIP_CANCELLATION // ERROR',
            message: err.message || 'Broker rejected SIP cancellation request.'
          });
        }
      }
    });
  };

  const handlePauseSip = async (sipId: string, accId: string, currentStatus: string, fundName?: string) => {
    const isCurrentlyActive = (currentStatus || '').toUpperCase() === 'ACTIVE';
    const nextStatus = isCurrentlyActive ? 'PAUSED' : 'ACTIVE';

    // 1. Instant optimistic state update
    setSips(prev => prev.map(s => {
      const id = s.sip_id || (s as any).sipId;
      if (id === sipId) {
        return { ...s, status: nextStatus };
      }
      return s;
    }));

    try {
      await modifyMFSIP({
        account_id: accId,
        sip_id: sipId,
        status: isCurrentlyActive ? 'paused' : 'active'
      });

      // 2. Refetch in background with cache invalidation
      loadData(true);

      // 3. Integrated celebratory modal
      showSuccess({
        title: `SIP ${nextStatus === 'PAUSED' ? 'Paused' : 'Resumed'} Successfully`,
        badge: `SIP_SCHEDULE // ${nextStatus}`,
        message: `Recurring monthly investment commitment has been ${nextStatus.toLowerCase()}.`,
        receipt: [
          { label: 'SIP ID', value: sipId },
          { label: 'SCHEME', value: fundName || sipId },
          { label: 'NEW STATUS', value: nextStatus },
          { label: 'VAULT ACCOUNT', value: accId },
        ]
      });
    } catch (err: any) {
      // Rollback on error
      setSips(prev => prev.map(s => {
        const id = s.sip_id || (s as any).sipId;
        if (id === sipId) {
          return { ...s, status: currentStatus };
        }
        return s;
      }));
      showError({
        title: `Failed to ${isCurrentlyActive ? 'Pause' : 'Resume'} SIP`,
        badge: 'SIP_SCHEDULE // ERROR',
        message: err.message || 'Broker could not modify SIP status.'
      });
    }
  };

  const totalMfInvested = mfHoldings.reduce((sum, m) => sum + (m.invested_amount || m.investedAmount || 0), 0);
  const totalMfValue = mfHoldings.reduce((sum, m) => sum + (m.current_value || m.currentValue || 0), 0);
  const totalMfPnl = mfHoldings.reduce((sum, m) => sum + (m.pnl || 0), 0);
  const mfPnlPct = totalMfInvested > 0 ? (totalMfPnl / totalMfInvested) * 100 : 0;

  const totalEquityInvested = holdings.reduce((s, h) => s + (h.qty * (h.avgPrice || (h as any).avg_price || 0)), 0);
  const totalEquityValue = holdings.reduce((s, h) => s + (h.qty * (h.currentPrice || (h as any).current_price || 0)), 0);
  const totalEquityPnl = totalEquityValue - totalEquityInvested;
  const equityPnlPct = totalEquityInvested > 0 ? (totalEquityPnl / totalEquityInvested) * 100 : 0;

  const totalPortfolioValue = summary?.totalValue || (totalEquityValue + totalMfValue);
  const totalPortfolioInvested = summary?.totalInvested || (totalEquityInvested + totalMfInvested);
  const totalPortfolioPnl = summary?.totalPnl !== undefined ? summary.totalPnl : (totalPortfolioValue - totalPortfolioInvested);
  const portfolioPnlPct = totalPortfolioInvested > 0 ? (totalPortfolioPnl / totalPortfolioInvested) * 100 : 0;
  const equityWeightPct = totalPortfolioValue > 0 ? (totalEquityValue / totalPortfolioValue) * 100 : 0;
  const mfWeightPct = totalPortfolioValue > 0 ? (totalMfValue / totalPortfolioValue) * 100 : 0;

  const overallSipCommitment = useMemo(() => calculateSipCommitment(sips), [sips]);

  const topHoldings = useMemo(() => {
    return [...holdings]
      .sort((a, b) => {
        const valA = a.qty * (a.currentPrice || (a as any).current_price || 0);
        const valB = b.qty * (b.currentPrice || (b as any).current_price || 0);
        return valB - valA;
      })
      .slice(0, 3);
  }, [holdings]);

  const selectedAccountLabel = scope === 'consolidated'
    ? 'CONSOLIDATED (ALL FAMILY ACCOUNTS)'
    : activeAccount ? `${activeAccount.label} (${activeAccount.broker.toUpperCase()} - ${activeAccount.userId})` : selectedAccountId;

  // ── Mutual Funds Search, Sorting & Collapsible State ────────────────────────
  const [isDefaultTablesCollapsed, setIsDefaultTablesCollapsed] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('multitrader_tables_collapsed_default') !== 'false' : true;
  });

  useEffect(() => {
    const handleStorage = () => {
      setIsDefaultTablesCollapsed(localStorage.getItem('multitrader_tables_collapsed_default') !== 'false');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const [mfFilter, setMfFilter] = useState('');
  const [mfSortCol, setMfSortCol] = useState<'fundName' | 'folio' | 'units' | 'avgNav' | 'lastNav' | 'invested' | 'currentValue' | 'pnl' | 'conviction'>('currentValue');
  const [mfSortAsc, setMfSortAsc] = useState(false);
  const [mfCollapsedGroups, setMfCollapsedGroups] = useState<Set<string>>(new Set());
  const [hasInitMfCollapse, setHasInitMfCollapse] = useState(false);

  // ── SIPs Search, Sorting & Collapsible State ────────────────────────────────
  const [sipsFilter, setSipsFilter] = useState('');
  const [sipsSortCol, setSipsSortCol] = useState<'fundName' | 'amount' | 'frequency' | 'date' | 'installments' | 'status' | 'account'>('amount');
  const [sipsSortAsc, setSipsSortAsc] = useState(false);
  const [sipsCollapsedGroups, setSipsCollapsedGroups] = useState<Set<string>>(new Set());
  const [hasInitSipsCollapse, setHasInitSipsCollapse] = useState(false);


  // ── Filtered & Grouped Mutual Funds (deferred search keeps input 60fps) ─────
  const deferredMfFilter = useDeferredValue(mfFilter);
  const filteredMfHoldings = useMemo(() => {
    if (!deferredMfFilter.trim()) return mfHoldings;
    const term = deferredMfFilter.toLowerCase().trim();
    return mfHoldings.filter(mf =>
      (mf.fund_name || mf.fundName || '').toLowerCase().includes(term) ||
      (mf.tradingsymbol || mf.symbol || '').toLowerCase().includes(term) ||
      (mf.folio || (mf as any).folio_number || (mf as any).folioNumber || '').toLowerCase().includes(term) ||
      (mf.isin || '').toLowerCase().includes(term)
    );
  }, [mfHoldings, deferredMfFilter]);

  const mfByAccount = useMemo(() => {
    const grouped = filteredMfHoldings.reduce((acc: Record<string, MFHolding[]>, mf) => {
      const key = mf.account_id || (mf as any).accountId || 'default';
      if (!acc[key]) acc[key] = [];
      acc[key].push(mf);
      return acc;
    }, {});

    Object.keys(grouped).forEach(accId => {
      grouped[accId].sort((a, b) => {
        let valA = 0;
        let valB = 0;
        const invA = a.invested_amount || a.investedAmount || (a.quantity * (a.average_nav || a.averageNav || 0));
        const invB = b.invested_amount || b.investedAmount || (b.quantity * (b.average_nav || b.averageNav || 0));
        const curA = a.current_value || a.currentValue || (a.quantity * (a.last_nav || a.lastNav || 0));
        const curB = b.current_value || b.currentValue || (b.quantity * (b.last_nav || b.lastNav || 0));

        if (mfSortCol === 'fundName') {
          const nameA = (a.fund_name || a.fundName || '').toLowerCase();
          const nameB = (b.fund_name || b.fundName || '').toLowerCase();
          return mfSortAsc ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
        } else if (mfSortCol === 'folio') {
          const fA = (a.folio || (a as any).folio_number || (a as any).folioNumber || '').toLowerCase();
          const fB = (b.folio || (b as any).folio_number || (b as any).folioNumber || '').toLowerCase();
          return mfSortAsc ? fA.localeCompare(fB) : fB.localeCompare(fA);
        } else if (mfSortCol === 'avgNav') {
          valA = a.average_nav || (a as any).averageNav || (a as any).avgNav || 0;
          valB = b.average_nav || (b as any).averageNav || (b as any).avgNav || 0;
        } else if (mfSortCol === 'lastNav') {
          valA = a.last_nav || (a as any).lastNav || (a as any).nav || 0;
          valB = b.last_nav || (b as any).lastNav || (b as any).nav || 0;
        } else if (mfSortCol === 'units') {
          valA = a.quantity || 0;
          valB = b.quantity || 0;
        } else if (mfSortCol === 'invested') {
          valA = invA;
          valB = invB;
        } else if (mfSortCol === 'pnl') {
          valA = a.pnl || 0;
          valB = b.pnl || 0;
        } else if (mfSortCol === 'conviction') {
          const kA = (a.tradingsymbol || a.symbol || a.isin || a.fund_name || a.fundName || '').toUpperCase();
          const kB = (b.tradingsymbol || b.symbol || b.isin || b.fund_name || b.fundName || '').toUpperCase();
          valA = mfConvictionMap[kA]?.score || 0;
          valB = mfConvictionMap[kB]?.score || 0;
        } else {
          valA = curA;
          valB = curB;
        }
        return mfSortAsc ? valA - valB : valB - valA;
      });
    });

    return grouped;
  }, [filteredMfHoldings, mfSortCol, mfSortAsc, mfConvictionMap]);

  const allMfAccountKeys = useMemo(() => Object.keys(mfByAccount), [mfByAccount]);
  const isAllMfCollapsed = allMfAccountKeys.length > 0 && allMfAccountKeys.every(k => mfCollapsedGroups.has(k));

  useEffect(() => {
    if (!hasInitMfCollapse && allMfAccountKeys.length > 0) {
      if (isDefaultTablesCollapsed) {
        setMfCollapsedGroups(new Set(allMfAccountKeys));
      }
      setHasInitMfCollapse(true);
    }
  }, [allMfAccountKeys, hasInitMfCollapse, isDefaultTablesCollapsed]);

  const toggleMfGroupCollapse = (groupId: string) => {
    setMfCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleMfCollapseAll = () => {
    if (isAllMfCollapsed) {
      setMfCollapsedGroups(new Set());
    } else {
      setMfCollapsedGroups(new Set(allMfAccountKeys));
    }
  };

  const handleMfSort = (col: 'fundName' | 'folio' | 'units' | 'avgNav' | 'lastNav' | 'invested' | 'currentValue' | 'pnl' | 'conviction') => {
    if (mfSortCol === col) {
      setMfSortAsc(!mfSortAsc);
    } else {
      setMfSortCol(col);
      setMfSortAsc(col === 'fundName' || col === 'folio');
    }
  };

  // ── Filtered & Grouped SIPs (deferred search keeps input 60fps) ─────────────
  const deferredSipsFilter = useDeferredValue(sipsFilter);
  const filteredSips = useMemo(() => {
    if (!deferredSipsFilter.trim()) return sips;
    const term = deferredSipsFilter.toLowerCase().trim();
    return sips.filter(s => {
      const fundDisplay = resolveSipFundDisplay(s, mfHoldings);
      return (
        fundDisplay.displayName.toLowerCase().includes(term) ||
        fundDisplay.displaySymbol.toLowerCase().includes(term) ||
        (s.fund_name || s.fundName || '').toLowerCase().includes(term) ||
        (s.tradingsymbol || s.symbol || '').toLowerCase().includes(term) ||
        (s.sip_id || (s as any).sipId || '').toLowerCase().includes(term) ||
        (s.broker || '').toLowerCase().includes(term)
      );
    });
  }, [sips, deferredSipsFilter, mfHoldings]);

  const sipsByAccount = useMemo(() => {
    const grouped = filteredSips.reduce((acc: Record<string, SIPItem[]>, s) => {
      const key = s.account_id || (s as any).accountId || 'default';
      if (!acc[key]) acc[key] = [];
      acc[key].push(s);
      return acc;
    }, {});

    Object.keys(grouped).forEach(accId => {
      grouped[accId].sort((a, b) => {
        if (sipsSortCol === 'fundName') {
          const nameA = resolveSipFundDisplay(a, mfHoldings).displayName.toLowerCase();
          const nameB = resolveSipFundDisplay(b, mfHoldings).displayName.toLowerCase();
          return sipsSortAsc ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
        } else if (sipsSortCol === 'frequency') {
          const fA = (a.frequency || '').toLowerCase();
          const fB = (b.frequency || '').toLowerCase();
          return sipsSortAsc ? fA.localeCompare(fB) : fB.localeCompare(fA);
        } else if (sipsSortCol === 'account') {
          const accA = (a.account_id || (a as any).accountId || '').toLowerCase();
          const accB = (b.account_id || (b as any).accountId || '').toLowerCase();
          return sipsSortAsc ? accA.localeCompare(accB) : accB.localeCompare(accA);
        } else if (sipsSortCol === 'date') {
          const dateA = a.next_trigger_date || a.nextTriggerDate || '';
          const dateB = b.next_trigger_date || b.nextTriggerDate || '';
          return sipsSortAsc ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
        } else if (sipsSortCol === 'status') {
          const stA = a.status || '';
          const stB = b.status || '';
          return sipsSortAsc ? stA.localeCompare(stB) : stB.localeCompare(stA);
        } else if (sipsSortCol === 'installments') {
          const instA = a.completed_installments || a.completedInstallments || 0;
          const instB = b.completed_installments || b.completedInstallments || 0;
          return sipsSortAsc ? instA - instB : instB - instA;
        } else {
          const amtA = a.installment_amount || a.installmentAmount || 0;
          const amtB = b.installment_amount || b.installmentAmount || 0;
          return sipsSortAsc ? amtA - amtB : amtB - amtA;
        }
      });
    });

    return grouped;
  }, [filteredSips, sipsSortCol, sipsSortAsc]);

  const allSipsAccountKeys = useMemo(() => Object.keys(sipsByAccount), [sipsByAccount]);
  const isAllSipsCollapsed = allSipsAccountKeys.length > 0 && allSipsAccountKeys.every(k => sipsCollapsedGroups.has(k));

  useEffect(() => {
    if (!hasInitSipsCollapse && allSipsAccountKeys.length > 0) {
      if (isDefaultTablesCollapsed) {
        setSipsCollapsedGroups(new Set(allSipsAccountKeys));
      }
      setHasInitSipsCollapse(true);
    }
  }, [allSipsAccountKeys, hasInitSipsCollapse, isDefaultTablesCollapsed]);

  const toggleSipsGroupCollapse = (groupId: string) => {
    setSipsCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleSipsCollapseAll = () => {
    if (isAllSipsCollapsed) {
      setSipsCollapsedGroups(new Set());
    } else {
      setSipsCollapsedGroups(new Set(allSipsAccountKeys));
    }
  };

  const handleSipsSort = (col: 'fundName' | 'amount' | 'frequency' | 'date' | 'installments' | 'status' | 'account') => {
    if (sipsSortCol === col) {
      setSipsSortAsc(!sipsSortAsc);
    } else {
      setSipsSortCol(col);
      setSipsSortAsc(col === 'fundName' || col === 'frequency' || col === 'status' || col === 'account');
    }
  };


  const getAccountBroker = (accId: string) => {
    const found = accounts.find((a: Account) => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found?.broker ? found.broker.toLowerCase() : 'zerodha';
  };

  const getAccountLabel = (accId: string) => {
    const found = accounts.find((a: Account) => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found ? `${found.label} (${found.userId})` : accId;
  };

  return (
    <main className="portfolio-page-shell overflow-x-hidden w-full max-w-full">
      {/* Sleek Scope Ribbon */}
      {!isDedicatedRoute && <ScopeIndicatorBanner />}

      {!isDedicatedRoute && (
        <>
          {/* ──────────────────────────────────────────────────────────────────
              PORTFOLIO & WEALTH HERO
              Clean, dignified workstation header with Section Help
              ────────────────────────────────────────────────────────────────── */}
          <section className="portfolio-hero-section v-hero-section">
            <div className="portfolio-hero-ambient-glow" />
            <div className="portfolio-hero-container v-hero-container">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
                <h1 className="portfolio-hero-title v-hero-title" style={{ margin: 0 }}>
                  Portfolio &amp; Wealth Allocator
                </h1>
                <SectionHelpButton guideKey="portfolio" label="Portfolio Guide" />
              </div>

              <div className="portfolio-hero-actions v-hero-actions">
                <button
                  className="portfolio-btn-hero-primary"
                  onClick={() => handleSwitchTabAndScroll('analyzer')}
                >
                  <BarChart3 size={16} /> Asset Breakdown
                </button>
                <a href="/vaults" className="portfolio-btn-hero-secondary">
                  <Layers size={16} /> Rebalance Weights
                </a>
              </div>

              {/* Ambient Live Telemetry Strip */}
              <div className="portfolio-hero-telemetry-bar v-hero-telemetry-bar">
                <div className="portfolio-telemetry-item v-hero-telemetry-item">
                  <span className="portfolio-telemetry-label">Net Asset Value</span>
                  <span className="portfolio-telemetry-value">
                    {formatCurrency(totalPortfolioValue)}
                  </span>
                </div>
                <div className="portfolio-telemetry-item v-hero-telemetry-item">
                  <span className="portfolio-telemetry-label">Aggregated Return</span>
                  <span className={`portfolio-telemetry-value ${getPnlClass(totalPortfolioPnl)}`}>
                    {formatPercent(portfolioPnlPct)}
                  </span>
                </div>
                <div className="portfolio-telemetry-item v-hero-telemetry-item">
                  <span className="portfolio-telemetry-label">Equity / Fund Ratio</span>
                  <span className="portfolio-telemetry-value">
                    {equityWeightPct.toFixed(0)}% / {mfWeightPct.toFixed(0)}%
                  </span>
                </div>
                <div className="portfolio-telemetry-item v-hero-telemetry-item">
                  <span className="portfolio-telemetry-label">Scope Protocol</span>
                  <span className="portfolio-telemetry-value" style={{ color: 'var(--accent-violet)' }}>
                    {scope === 'consolidated' ? 'Consolidated All Vaults' : activeAccount?.label || selectedAccountId}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* ──────────────────────────────────────────────────────────────────
          ASSET TELEMETRY & BREAKDOWN
          ────────────────────────────────────────────────────────────────── */}
          {!mfSection && (
          <section className="portfolio-bento-section">
            <div className="portfolio-section-header">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <h2 className="portfolio-section-heading">Asset Telemetry &amp; Breakdown</h2>
                <SectionHelpButton guideKey="portfolio" />
              </div>
            </div>

            <div className="portfolio-bento-grid">
              {/* Cell 1: Asset Allocation Radar & Proportions (7 cols x 2 rows = 14 units) */}
              <div className="portfolio-cell-allocation">
                <div
                  className={`portfolio-bento-card ${activeTab === 'analyzer' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('analyzer')}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                          Asset Class Weighting
                        </span>
                        {activeTab === 'analyzer' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      </div>
                      <button
                        type="button"
                        className="portfolio-link-btn"
                        onClick={(e) => { e.stopPropagation(); handleSwitchTabAndScroll('analyzer'); }}
                      >
                        ANALYZE CHARTS →
                      </button>
                    </div>
                    <div className="portfolio-alloc-box">
                      <div className="portfolio-alloc-bar-track">
                        <div
                          className="portfolio-alloc-bar-equity"
                          style={{ width: `${Math.max(4, Math.min(96, equityWeightPct))}%` }}
                          title={`Equities: ${equityWeightPct.toFixed(1)}%`}
                        />
                        <div
                          className="portfolio-alloc-bar-mf"
                          style={{ width: `${Math.max(4, Math.min(96, mfWeightPct))}%` }}
                          title={`Mutual Funds: ${mfWeightPct.toFixed(1)}%`}
                        />
                      </div>

                      <div className="portfolio-alloc-legend">
                        <div className="portfolio-legend-item">
                          <div className="portfolio-legend-header">
                            <span className="portfolio-legend-dot" style={{ background: 'var(--accent-amber)' }} />
                            <span>Direct Equities ({holdings.length})</span>
                          </div>
                          <div className="portfolio-legend-val" style={{ color: 'var(--accent-amber)' }}>
                            {formatCurrency(totalEquityValue)}
                          </div>
                          <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            {equityWeightPct.toFixed(1)}% of net portfolio
                          </span>
                        </div>

                        <div className="portfolio-legend-item">
                          <div className="portfolio-legend-header">
                            <span className="portfolio-legend-dot" style={{ background: 'var(--profit-green)' }} />
                            <span>Mutual Funds ({mfHoldings.length})</span>
                          </div>
                          <div className="portfolio-legend-val" style={{ color: 'var(--profit-green)' }}>
                            {formatCurrency(totalMfValue)}
                          </div>
                          <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            {mfWeightPct.toFixed(1)}% of net portfolio
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Invested: {formatCurrency(totalPortfolioInvested)}</span>
                    <span className={`mono bold ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '12px' }}>
                      {totalPortfolioPnl > 0 ? '+' : ''}{formatCurrency(totalPortfolioPnl)} ({formatPercent(portfolioPnlPct)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Cell 2: Top Asset Concentration Deck (5 cols x 2 rows = 10 units) */}
              <div className="portfolio-cell-exposure">
                <div
                  className={`portfolio-bento-card ${activeTab === 'holdings' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('holdings')}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                          Top Holdings Concentration
                        </span>
                        {activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      </div>
                      <button
                        type="button"
                        className="portfolio-link-btn"
                        onClick={(e) => { e.stopPropagation(); handleSwitchTabAndScroll('holdings'); }}
                      >
                        ALL STOCKS →
                      </button>
                    </div>

                    <div className="portfolio-exposure-list">
                      {topHoldings.length > 0 ? (
                        topHoldings.map((h, i) => {
                          const val = h.qty * (h.currentPrice || (h as any).current_price || 0);
                          const sharePct = totalPortfolioValue > 0 ? (val / totalPortfolioValue) * 100 : 0;
                          return (
                            <div key={h.symbol || i} className="portfolio-exposure-row">
                              <div>
                                <div className="portfolio-exposure-sym">{h.symbol}</div>
                                <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                  {h.qty} shares · {formatCurrency(h.currentPrice || (h as any).current_price || 0)}
                                </div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div className="portfolio-exposure-weight">{sharePct.toFixed(1)}%</div>
                                <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                  {formatCurrency(val)}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                          No stock positions in current scope.
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Total {holdings.length} stocks · {mfHoldings.length} funds held
                    </span>
                  </div>
                </div>
              </div>

              {/* Cell 3: Consolidated Portfolio Pillar (3 cols x 1 row = 3 units) */}
              <div className="portfolio-cell-metric-1">
                <div
                  className={`portfolio-bento-card ${activeTab === 'holdings' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('holdings')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Consolidated Portfolio</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      <Wallet size={14} color="var(--accent-violet)" />
                    </div>
                  </div>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15, marginBottom: '6px' }}>
                    {formatCurrency(totalPortfolioValue)}
                  </div>
                  <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Invested: {formatCurrency(totalPortfolioInvested)}
                  </div>
                  <div className="portfolio-card-action-cue">
                    <span>{activeTab === 'holdings' ? 'Viewing Holdings Below' : 'Inspect Holdings'}</span>
                    <ArrowDown size={11} />
                  </div>
                </div>
              </div>

              {/* Cell 4: Aggregated Net Return Pillar (3 cols x 1 row = 3 units) */}
              <div className="portfolio-cell-metric-2">
                <div
                  className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'analyzer' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('analyzer')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Net Return P&amp;L</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {!isDetailedCollapsed && activeTab === 'analyzer' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      <Percent size={14} color={totalPortfolioPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'} />
                    </div>
                  </div>
                  <div className={`mono ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '20px', fontWeight: 800, lineHeight: 1.15, marginBottom: '6px' }}>
                    {totalPortfolioPnl > 0 ? '+' : ''}{formatCurrency(totalPortfolioPnl)}
                  </div>
                  <div className={`mono bold ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '12px' }}>
                    {formatPercent(portfolioPnlPct)} Lifetime
                  </div>
                  <div className="portfolio-card-action-cue">
                    <span>{isDetailedCollapsed ? 'Inspect Analytics' : (activeTab === 'analyzer' ? 'Viewing Analytics Below' : 'Inspect Analytics')}</span>
                    <ArrowDown size={11} />
                  </div>
                </div>
              </div>

              {/* Cell 5: Direct Equities Pillar (3 cols x 1 row = 3 units) */}
              <div className="portfolio-cell-metric-3">
                <div
                  className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'holdings' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('holdings')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Direct Equities</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {!isDetailedCollapsed && activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      <Layers size={14} color="var(--accent-amber)" />
                    </div>
                  </div>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-amber)', lineHeight: 1.15, marginBottom: '6px' }}>
                    {formatCurrency(totalEquityValue)}
                  </div>
                  <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {holdings.length} Stocks ({formatPercent(equityPnlPct)}) · {equityWeightPct.toFixed(1)}% Weight
                  </div>
                  <div className="portfolio-card-action-cue">
                    <span>{isDetailedCollapsed ? `Inspect ${holdings.length} Equities` : (activeTab === 'holdings' ? 'Viewing Equities Below' : `Inspect ${holdings.length} Equities`)}</span>
                    <ArrowDown size={11} />
                  </div>
                </div>
              </div>

              {/* Cell 6: Mutual Funds & SIPs Pillar (3 cols x 1 row = 3 units) */}
              <div className="portfolio-cell-metric-4">
                <div
                  className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'mf' ? 'active-selection' : ''}`}
                  onClick={() => handleSwitchTabAndScroll('mf')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Mutual Funds &amp; SIPs</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {!isDetailedCollapsed && activeTab === 'mf' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                      <PieChart size={14} color="var(--profit-green)" />
                    </div>
                  </div>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--profit-green)', lineHeight: 1.15, marginBottom: '6px' }}>
                    {formatCurrency(totalMfValue)}
                  </div>
                  <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {mfHoldings.length} {mfHoldings.length === 1 ? 'Fund' : 'Funds'} · {sips.length} Active {sips.length === 1 ? 'SIP' : 'SIPs'}
                  </div>
                  <div className="portfolio-card-action-cue">
                    <span>{isDetailedCollapsed ? `Inspect ${mfHoldings.length} Funds` : (activeTab === 'mf' ? 'Viewing Funds Below' : `Inspect ${mfHoldings.length} Funds`)}</span>
                    <ArrowDown size={11} />
                  </div>
                </div>
              </div>
            </div>
          </section>
          )}

          {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 3: DESIRE - INTERACTIVE MULTI-ASSET TABS & ANALYSIS
          Segmented glass tab bar with badge counts and smooth active states
          ────────────────────────────────────────────────────────────────── */}
          <section id="portfolio-tabs-section" className={`portfolio-tabs-section ${isDetailedCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
            {!mfSection && (
            <>
            <div
              className="portfolio-collapsible-header"
              onClick={() => setIsDetailedCollapsed(prev => !prev)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsDetailedCollapsed(prev => !prev);
                }
              }}
              aria-expanded={!isDetailedCollapsed}
            >
              <div className="portfolio-header-left">
                <h2 className="portfolio-section-heading" style={{ margin: 0 }}>Detailed Holdings &amp; Exposure</h2>
                <span className="portfolio-section-sub">
                  {holdings.length} {holdings.length === 1 ? 'Equity' : 'Equities'} · {mfHoldings.length} {mfHoldings.length === 1 ? 'Fund' : 'Funds'} · {sips.length} {sips.length === 1 ? 'SIP' : 'SIPs'} · {formatCurrency(totalPortfolioValue)}
                </span>
              </div>
              <button
                type="button"
                className="portfolio-collapse-toggle-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDetailedCollapsed(prev => !prev);
                }}
              >
                <span>{isDetailedCollapsed ? 'Expand Details' : 'Collapse Details'}</span>
                {isDetailedCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>

            </>
            )}
          </section>
        </>
      )}

      {(!isDetailedCollapsed || isDedicatedRoute) && (
        <>
          {/* Tab 1: Equity Holdings */}
          {activeTab === 'holdings' && (
            <PortfolioTable
              data={holdings}
              type="holdings"
              loading={loading && holdings.length === 0}
              accounts={accounts}
              selectedAccountId={selectedAccountId}
              onQuickTrade={(sym, side, px, qty, acc) => openQuickTrade({
                symbol: sym,
                initialTxType: side || 'BUY',
                initialPrice: px || 0,
                initialQuantity: qty,
                targetAccount: acc
              })}
            />
          )}

          {/* Tab 1b: Dedicated Open Positions Screen */}
          {activeTab === 'positions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '4px 2px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Activity size={16} color="var(--accent-cyan)" />
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Open Positions ({positions.length})
                    </h3>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {loading && positions.length === 0
                        ? 'Syncing intraday and F&O positions from connected brokers…'
                        : 'Live intraday MIS and F&O NRML positions across connected family vaults.'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isRefreshing || loading}
                  style={{ padding: '5px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => loadData(true)}
                >
                  <RefreshCw size={13} className={isRefreshing || loading ? 'animate-spin' : ''} />
                  <span>{isRefreshing ? 'Refreshing…' : 'Refresh Positions'}</span>
                </button>
              </div>
              <PortfolioTable
                data={positions}
                type="positions"
                loading={loading && positions.length === 0}
                accounts={accounts}
                selectedAccountId={selectedAccountId}
                onRefresh={() => loadData(true)}
                onQuickTrade={(sym, side, px, qty, acc) => openQuickTrade({
                  symbol: sym,
                  initialTxType: side || 'BUY',
                  initialPrice: px || 0,
                  initialQuantity: qty,
                  targetAccount: acc
                })}
              />
            </div>
          )}

          {/* Tab 2: Mutual Funds */}
          {activeTab === 'mf' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {(!mfSection || mfSection === 'schemes') && (
              <div className="glass-card portfolio-table-container">
                {/* ── Toolbar: Search, Count, Collapse All, Actions & Density ── */}
                <div className="table-toolbar">
                  <div className="toolbar-left-group">
                    <div className="search-box">
                      <Search size={15} />
                      <input
                        type="text"
                        placeholder="Filter by fund name, folio, or ISIN…"
                        value={mfFilter}
                        onChange={e => setMfFilter(e.target.value)}
                      />
                      {mfFilter && (
                        <button
                          type="button"
                          onClick={() => setMfFilter('')}
                          className="search-clear-btn"
                          title="Clear filter"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <div className="toolbar-count-badge">
                      <span className="mono bold">{filteredMfHoldings.length}</span>
                      <span style={{ opacity: 0.7 }}>{filteredMfHoldings.length === 1 ? 'Scheme' : 'Schemes'}</span>
                      {mfFilter ? (
                        <span className="filtered-tag">filtered</span>
                      ) : (
                        <span className="mono" style={{ fontSize: '11px', opacity: 0.9, marginLeft: '4px' }}>
                          · {formatCurrency(totalMfValue)}
                          <span className={getPnlClass(totalMfPnl)} style={{ marginLeft: '4px', fontWeight: 600 }}>
                            ({formatPercent(mfPnlPct)})
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="toolbar-right-group">
                    {/* Master Expand / Collapse All Toggle */}
                    <button
                      type="button"
                      className="collapse-toggle-all-btn"
                      onClick={handleToggleMfCollapseAll}
                      title={isAllMfCollapsed ? 'Expand all account folios' : 'Collapse all account folios'}
                    >
                      {isAllMfCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
                      <span>{isAllMfCollapsed ? 'Expand All' : 'Collapse All'}</span>
                    </button>

                    {/* Action Modals */}
                    <button
                      className="btn-primary toolbar-action-btn"
                      onClick={() => { setMfModalState({ isOpen: true, mode: 'buy' }); setMfForm(prev => ({ ...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || '' })); }}
                    >
                      <Plus size={13} /> Invest
                    </button>
                    <button
                      className="btn-secondary toolbar-action-btn"
                      onClick={() => { setMfModalState({ isOpen: true, mode: 'sip' }); setMfForm(prev => ({ ...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || '' })); }}
                    >
                      <RefreshCw size={13} /> New SIP
                    </button>
                    <button
                      className="btn-secondary toolbar-action-btn"
                      onClick={() => setIsCasModalOpen(true)}
                      title="Import CAMS / KFintech CAS Mutual Fund Statement"
                    >
                      <UploadCloud size={13} color="var(--accent-cyan)" /> Import CAS
                    </button>
                    <button
                      className="btn-secondary toolbar-action-btn"
                      onClick={() => setIsSwitchModalOpen(true)}
                      title="1-Click Regular-to-Direct Switch Engine (Tax & Exit Load Optimized)"
                    >
                      <Repeat size={13} color="var(--accent-amber)" /> Switch to Direct
                    </button>

                    {/* Density Toggle */}
                    <div className="density-toggle-group" role="group" aria-label="Mutual Funds View Style">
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
                    <SectionHelpButton guideKey="mfFolioLedger" title="My Funds Folio Ledger Guide" />
                  </div>
                </div>

                {/* Desktop Multi-Column Table View (unmounted on mobile) */}
                {!isMobileView && (
                <div className="table-wrapper desktop-table-view" data-density={density}>
                  <table data-density={density}>
                    <thead>
                      <tr>
                        <th onClick={() => handleMfSort('fundName')} className="sortable">
                          <div className="th-content">
                            <span>Mutual Fund Scheme</span>
                            {mfSortCol === 'fundName' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('folio')} className="sortable">
                          <div className="th-content">
                            <span>Folio No.</span>
                            {mfSortCol === 'folio' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('units')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Units</span>
                            {mfSortCol === 'units' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('avgNav')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Avg NAV</span>
                            {mfSortCol === 'avgNav' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('lastNav')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Current NAV</span>
                            {mfSortCol === 'lastNav' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('invested')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Invested</span>
                            {mfSortCol === 'invested' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('currentValue')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Current Value</span>
                            {mfSortCol === 'currentValue' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('pnl')} className="sortable right-align">
                          <div className="th-content right-align">
                            <span>Unrealized P&amp;L</span>
                            {mfSortCol === 'pnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th onClick={() => handleMfSort('conviction')} className="sortable right-align">
                          <div className="th-content right-align">
                            <Cpu size={11} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                            <span>AI Conviction</span>
                            {mfSortCol === 'conviction' && <ArrowUpDown size={11} className="sort-icon-active" />}
                          </div>
                        </th>
                        <th scope="col" className="right-align" style={{ minWidth: '95px' }}>
                          <span>Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMfHoldings.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="empty-state">
                            {mfFilter ? `No mutual fund schemes match "${mfFilter}".` : `No Mutual Fund positions found for ${selectedAccountLabel}.`}
                          </td>
                        </tr>
                      ) : (
                        Object.entries(mfByAccount).map(([accId, items]) => {
                          const isCollapsed = mfCollapsedGroups.has(accId);
                          const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0))), 0);
                          const acctValue = items.reduce((sum, mf) => sum + (mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0))), 0);
                          const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                          const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;
                          const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;
                          const brokerName = getAccountBroker(accId);

                          return (
                            <React.Fragment key={accId}>
                              {/* Interactive Collapsible Account Header */}
                              <tr
                                className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                                onClick={() => toggleMfGroupCollapse(accId)}
                              >
                                {/* 1. Mutual Fund Scheme */}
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
                                      />
                                      <span className="account-vault-label">{getAccountLabel(accId)}</span>
                                    </div>
                                  </div>
                                </td>

                                {/* 2. Folio No. */}
                                <td>
                                  <span className="group-items-badge">
                                    {items.length} {items.length === 1 ? 'Scheme' : 'Schemes'}
                                  </span>
                                </td>

                                {/* 3. Units */}
                                <td className="mono right-align text-muted" style={{ opacity: 0.4 }}>-</td>

                                {/* 4. Avg NAV */}
                                <td className="mono right-align text-muted" style={{ opacity: 0.4 }}>-</td>

                                {/* 5. Current NAV / Weight */}
                                <td className="mono right-align">
                                  <span className="vault-weight-badge" title={`${acctWeight.toFixed(1)}% of total consolidated family portfolio`}>
                                    {acctWeight.toFixed(1)}%
                                  </span>
                                </td>

                                {/* 6. Invested */}
                                <td className="mono right-align bold" style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                                  {formatCurrency(acctInvested)}
                                </td>

                                {/* 7. Current Value */}
                                <td className="mono right-align bold" style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                                  {formatCurrency(acctValue)}
                                </td>

                                {/* 8. Unrealized P&L */}
                                <td className="mono right-align">
                                  <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '12.5px' }}>
                                    {acctPnl > 0 ? '+' : ''}{formatCurrency(acctPnl)}
                                  </div>
                                  <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '11px', opacity: 0.9 }}>
                                    {formatPercent(acctPnlPct)}
                                  </div>
                                </td>

                                {/* 9. AI Conviction */}
                                <td className="mono right-align text-muted" style={{ opacity: 0.4 }}>-</td>

                                {/* 10. Actions / Expand Toggle */}
                                <td className="right-align" style={{ minWidth: '95px' }}>
                                  <span className="vault-toggle-pill">
                                    {isCollapsed ? 'Expand' : 'Collapse'}
                                  </span>
                                </td>
                              </tr>

                              {/* Scheme Rows (Visible when expanded) */}
                              {!isCollapsed && items.map((mf, i) => {
                                const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0));
                                const curVal = mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0));
                                const pnl = mf.pnl;
                                const pnlPct = mf.pnl_pct || (mf as any).pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                                return (
                                  <tr key={`${accId}-${i}`} className="holding-data-row">
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                        <InstrumentLogo
                                          symbol={mf.tradingsymbol || mf.symbol || mf.isin || mf.fund_name || mf.fundName || 'MF'}
                                          name={mf.fund_name || mf.fundName || ''}
                                          type="mf"
                                          size={28}
                                        />
                                        <div className="mf-scheme-stack" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                                          <strong className="mf-scheme-name" style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                                            {mf.fund_name || mf.fundName}
                                          </strong>
                                          {(mf.tradingsymbol || mf.symbol || mf.isin) && (
                                            <div className="exchange-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', width: 'fit-content' }}>
                                              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>
                                                {mf.tradingsymbol || mf.symbol || mf.isin}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                                      {mf.folio || '-'}
                                    </td>
                                    <td className="mono right-align">{mf.quantity.toFixed(3)}</td>
                                    <td className="mono right-align">{formatCurrency(mf.average_nav || (mf as any).averageNav)}</td>
                                    <td className="mono right-align">{formatCurrency(mf.last_nav || (mf as any).lastNav)}</td>
                                    <td className="mono right-align">{formatCurrency(inv)}</td>
                                    <td className="mono right-align bold" style={{ color: 'var(--text-primary)' }}>{formatCurrency(curVal)}</td>
                                    <td className="mono right-align cell-metric-stack">
                                      <div className="cell-metric-pair">
                                        <div className={`mono bold cell-primary ${getPnlClass(pnl)}`}>
                                          {pnl > 0 ? '+' : ''}{formatCurrency(pnl)}
                                        </div>
                                        <div className={`mono sub-metric cell-pnl-pct ${getPnlClass(pnl)}`}>
                                          {formatPercent(pnlPct)}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="right-align">
                                      <MFConvictionCell
                                        signal={mfConvictionMap[(mf.tradingsymbol || mf.symbol || mf.isin || mf.fund_name || mf.fundName || '').toUpperCase()]}
                                        fundName={mf.fund_name || mf.fundName || 'Mutual Fund'}
                                      />
                                    </td>
                                    <td className="right-align" style={{ minWidth: '95px' }}>
                                      <div className="table-actions-cell" style={{ justifyContent: 'flex-end' }}>
                                        <button
                                          type="button"
                                          className="btn-secondary"
                                          style={{ padding: '3px 10px', fontSize: '11px', color: 'var(--accent-rose)', borderColor: 'var(--accent-rose)' }}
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

                              {/* Account Subtotal Row (Visible when expanded) */}
                              {!isCollapsed && (
                                <tr className="vault-subtotal-row" style={{ background: 'color-mix(in srgb, var(--text-primary) 1.5%, transparent)', borderTop: '1px solid var(--border-subtle)' }}>
                                  <td colSpan={5} style={{ padding: '8px 20px', fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right' }}>
                                    Vault Subtotal ({items.length} {items.length === 1 ? 'Scheme' : 'Schemes'})
                                  </td>
                                  <td className="mono right-align bold" style={{ fontSize: '12px' }}>{formatCurrency(acctInvested)}</td>
                                  <td className="mono right-align bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{formatCurrency(acctValue)}</td>
                                  <td className="mono right-align">
                                    <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '12px' }}>
                                      {acctPnl > 0 ? '+' : ''}{formatCurrency(acctPnl)}
                                    </div>
                                    <div className={`mono bold ${getPnlClass(acctPnl)}`} style={{ fontSize: '10.5px', opacity: 0.9 }}>
                                      {formatPercent(acctPnlPct)}
                                    </div>
                                  </td>
                                  <td style={{ minWidth: '95px' }}></td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                )}

                {/* Native Mobile High-Density Mutual Fund Cards View (unmounted on desktop) */}
                {isMobileView && (
                <div className={`mobile-cards-view density-${density}`} data-density={density}>
                  {filteredMfHoldings.length === 0 ? (
                    <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                      {mfFilter ? `No mutual fund schemes match "${mfFilter}".` : `No Mutual Fund positions found for ${selectedAccountLabel}.`}
                    </div>
                  ) : (
                    Object.entries(mfByAccount).map(([accId, items]) => {
                      const isCollapsed = mfCollapsedGroups.has(accId);
                      const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0))), 0);
                      const acctValue = items.reduce((sum, mf) => sum + (mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0))), 0);
                      const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                      const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                      const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;

                      return (
                        <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                          {/* Collapsible Mobile Account Header Button */}
                          <button
                            type="button"
                            className="mobile-account-group-header"
                            onClick={() => toggleMfGroupCollapse(accId)}
                            aria-expanded={!isCollapsed}
                          >
                            <div className="mobile-header-left">
                              <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                                <ChevronRight size={15} />
                              </span>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <AccountAvatar
                                    account={accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId)}
                                    label={getAccountLabel(accId)}
                                    broker={getAccountBroker(accId)}
                                    size={22}
                                  />
                                  <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                                  <span>{items.length} {items.length === 1 ? 'Scheme' : 'Schemes'}</span>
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
                              {items.map((mf, i) => {
                                const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0));
                                const curVal = mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0));
                                const pnl = mf.pnl;
                                const pnlPct = mf.pnl_pct || (mf as any).pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);
                                const cardKey = `mf-${accId}-${i}-${mf.tradingsymbol || mf.isin || i}`;
                                const isExpanded = expandedMfId === cardKey || density === 'comfortable';
                                const mfWeight = totalMfValue > 0 ? (curVal / totalMfValue) * 100 : 0;

                                return (
                                  <div
                                    key={cardKey}
                                    className={`mobile-holding-card ${isExpanded ? 'is-expanded' : ''} density-${density}`}
                                    onClick={() => setExpandedMfId(isExpanded ? null : cardKey)}
                                  >
                                    <div className="mobile-card-main-row">
                                      <div className="mobile-card-left">
                                        <div className="mobile-card-title-line">
                                          <InstrumentLogo
                                            symbol={mf.tradingsymbol || mf.symbol || mf.isin || mf.fund_name || mf.fundName || 'MF'}
                                            name={mf.fund_name || mf.fundName || ''}
                                            type="mf"
                                            size={24}
                                          />
                                          <span className="mobile-card-symbol">{mf.fund_name || mf.fundName}</span>
                                          <span className="mobile-card-tag mf">MF</span>
                                        </div>
                                        <div className="mobile-card-sub-line">
                                          <span>{(mf.quantity || (mf as any).units || 0).toFixed(2)}u <span className="dot-sep">·</span> <span className="ltp-val">Folio <span className="mono" style={{ color: 'var(--accent-cyan)' }}>{mf.folio || (mf as any).folio_number || '-'}</span></span></span>
                                          <span className="dot-sep">·</span>
                                          <span className="mono ltp-val">NAV ₹{((mf.last_nav || (mf as any).lastNav) || 0).toFixed(2)}</span>
                                        </div>
                                      </div>

                                      <div className="mobile-card-right">
                                        <div className="mobile-card-val mono bold">
                                          {formatCurrency(curVal)}
                                        </div>
                                        <div className={`mobile-card-pnl mono bold ${getPnlClass(pnlPct)}`}>
                                          <span className="mobile-card-pnl-amt">{pnl > 0 ? '+' : ''}{formatCurrency(pnl)}</span>
                                          <span className="mobile-card-pct">({formatPercent(pnlPct)})</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Hairline Weight Meter */}
                                    <div className="mobile-card-hairline-track" title={`Weight: ${mfWeight.toFixed(1)}%`}>
                                      <div
                                        className="mobile-card-hairline-fill"
                                        style={{
                                          width: `${Math.min(Math.max(mfWeight * 3, 2), 100)}%`,
                                          background: pnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'
                                        }}
                                      />
                                    </div>

                                    {/* Expandable Action Drawer */}
                                    {isExpanded && (
                                      <div role="presentation" className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                        <div className="mobile-drawer-stats">
                                          <div className="drawer-stat">
                                            <span className="drawer-stat-label">Units & Avg NAV</span>
                                            <span className="drawer-stat-value mono">{(mf.quantity || (mf as any).units || 0).toFixed(3)} @ ₹{((mf.average_nav || (mf as any).averageNav) || 0).toFixed(2)}</span>
                                          </div>
                                          <div className="drawer-stat">
                                            <span className="drawer-stat-label">Invested Capital</span>
                                            <span className="drawer-stat-value mono">{formatCurrency(inv)}</span>
                                          </div>
                                          <div className="drawer-stat">
                                            <span className="drawer-stat-label">Total P&L</span>
                                            <span className={`drawer-stat-value mono bold ${getPnlClass(pnl)}`}>
                                              {pnl > 0 ? '+' : ''}{formatCurrency(pnl)}
                                            </span>
                                          </div>
                                          <div className="drawer-stat">
                                            <span className="drawer-stat-label">MF Allocation</span>
                                            <span className="drawer-stat-value mono bold" style={{ color: 'var(--accent-cyan)' }}>
                                              {mfWeight.toFixed(1)}%
                                            </span>
                                          </div>
                                        </div>

                                        <div className="mobile-drawer-actions">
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
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                )}
              </div>
              )}
              {mfSection === 'factors' && (
                <MFStyleBoxMatrix mfHoldings={mfHoldings} mfConvictionMap={mfConvictionMap} />
              )}
              {mfSection !== 'schemes' && (
              <Suspense fallback={<LoadingState title="Loading Mutual Fund Overlap & Analytics…" compact />}>
                <MFOverlapAnalyzer
                  accountId={selectedAccountId}
                  accounts={accounts}
                  sips={sips}
                  initialTab={
                    mfSection === 'profiles' ? 'funds'
                      : mfSection === 'overlap' ? 'matrix'
                      : mfSection === 'stocks' ? 'stocks'
                      : mfSection === 'allocation' ? 'sectors'
                      : mfSection === 'mcap' ? 'mcap'
                      : mfSection === 'factors' ? 'factors'
                      : mfSection === 'stress' ? 'stress'
                      : mfSection === 'observations' ? 'observations'
                      : mfSection === 'swp' ? 'smart_swp'
                      : undefined
                  }
                  visibleTabs={
                    mfSection === 'profiles' ? ['funds']
                      : mfSection === 'overlap' ? ['matrix']
                      : mfSection === 'stocks' ? ['stocks']
                      : mfSection === 'allocation' ? ['sectors']
                      : mfSection === 'mcap' ? ['mcap']
                      : mfSection === 'factors' ? ['factors']
                      : mfSection === 'stress' ? ['stress']
                      : mfSection === 'observations' ? ['observations']
                      : mfSection === 'swp' ? ['smart_swp']
                      : undefined
                  }
                  pageTitle={
                    mfSection === 'profiles' ? 'Scheme Holdings & Profiles'
                      : mfSection === 'overlap' ? 'Overlap Matrix'
                      : mfSection === 'stocks' ? 'Cross-Asset Stocks'
                      : mfSection === 'allocation' ? 'Sector Mix'
                      : mfSection === 'mcap' ? 'Market-Cap Drift'
                      : mfSection === 'factors' ? 'Factor Radar & Box'
                      : mfSection === 'stress' ? 'Crisis Stress Simulator'
                      : mfSection === 'observations' ? 'Diagnostic Audit'
                      : mfSection === 'swp' ? 'Withdrawals (SWP)'
                      : undefined
                  }
                  pageSubtitle={
                    mfSection === 'profiles' ? 'Mutual fund folio holdings, TER profiles, factsheet mapping, and top underlying constituents.'
                      : mfSection === 'overlap' ? 'Pairwise scheme overlap chord matrix, stock-cluster network topology, and high-overlap consolidation.'
                      : mfSection === 'stocks' ? 'Look-through equity exposure combining direct Demat shares and mutual fund underlying holdings.'
                      : mfSection === 'allocation' ? 'Consolidated Demat + Mutual Fund industry exposure benchmarked against Nifty 50 sector weights.'
                      : mfSection === 'mcap' ? 'SEBI Large, Mid, and Small-Cap distribution compared against Conservative, Moderate, and Aggressive risk targets.'
                      : mfSection === 'factors' ? 'Smart Beta 5-factor Quality / Momentum / Value / Low-Vol / Alpha tilts and tactical ETF hedging blueprints.'
                      : mfSection === 'stress' ? 'Historical Black Swan & severe market crash simulation across your combined equity and fund exposure.'
                      : mfSection === 'observations' ? 'Categorized AI diagnostic observations covering dual-SIP fee drag, Demat conflicts, and folio hygiene.'
                      : mfSection === 'swp' ? 'Tax-minimized FIFO Systematic Withdrawal planner preserving your ₹1.25L annual LTCG exemption.'
                      : undefined
                  }
                  hideKpiStrip={mfSection === 'allocation' || mfSection === 'mcap' || mfSection === 'factors' || mfSection === 'stress' || mfSection === 'observations' || mfSection === 'sips' || mfSection === 'swp'}
                />
              </Suspense>
              )}
            </div>
          )}

          {/* Tab 3: Systematic Investment Plans (SIPs) or Dedicated Smart SIP Sweep Page */}
          {activeTab === 'sips' && mfSection === 'sweep' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '4px 2px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Smart SIP Sweep
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                    Select an active SIP mandate to compare against low-TER index/factor ETFs and execute a tax-aware sweep.
                  </p>
                </div>
                {sips.length > 0 && (
                  <select
                    className="form-input"
                    aria-label="Select SIP mandate for Smart SIP Sweep"
                    style={{ minWidth: '280px', padding: '7px 10px', fontSize: '12.5px' }}
                    value={String((selectedSweepSip || sips[0])?.sip_id || '')}
                    onChange={(e) => {
                      const found = sips.find((s) => String(s.sip_id || (s as any).sipId) === e.target.value);
                      if (found) setSelectedSweepSip(found);
                    }}
                  >
                    {sips.map((s, idx) => {
                      const fd = resolveSipFundDisplay(s, mfHoldings);
                      const amt = s.installment_amount || (s as any).installmentAmount || 0;
                      const sid = String(s.sip_id || (s as any).sipId || idx);
                      return (
                        <option key={sid} value={sid}>
                          {fd.displayName} — {formatCurrency(amt)}/mo ({s.status})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              {loading && sips.length === 0 ? (
                <div className="glass-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                  Loading active SIP mandates for Smart SIP Sweep…
                </div>
              ) : sips.length === 0 ? (
                <div className="glass-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                  No active SIP mandates found in the current vault scope.
                </div>
              ) : (
                <SmartSIPSweepModal
                  embedded
                  isOpen={true}
                  onClose={() => {}}
                  sip={selectedSweepSip || sips[0]}
                  accounts={accounts}
                  onSuccess={() => loadData(true)}
                />
              )}
            </div>
          )}

          {activeTab === 'sips' && mfSection === 'dip_catcher' && (
            <MFOverlapAnalyzer
              accountId={selectedAccountId}
              accounts={accounts}
              sips={sips}
              initialTab="smart_sip"
              visibleTabs={['smart_sip']}
              pageTitle="Auto-Rebalance SIPs (Dip & Peak)"
              pageSubtitle="Bidirectional market-condition SIP engine: increase installments on dips and decrease on overbought peaks."
              hideKpiStrip={true}
            />
          )}

          {activeTab === 'sips' && mfSection !== 'sweep' && mfSection !== 'dip_catcher' && (
            <div className="glass-card portfolio-table-container">
              {/* ── Toolbar: Search, Count, Collapse All, Actions & Density ── */}
              <div className="table-toolbar">
                <div className="toolbar-left-group">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      type="text"
                      placeholder="Filter by scheme name, symbol, or SIP ID…"
                      value={sipsFilter}
                      onChange={e => setSipsFilter(e.target.value)}
                    />
                    {sipsFilter && (
                      <button
                        type="button"
                        onClick={() => setSipsFilter('')}
                        className="search-clear-btn"
                        title="Clear filter"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="toolbar-count-badge">
                    <span className="mono bold">{filteredSips.length}</span>
                    <span style={{ opacity: 0.7 }}>{filteredSips.length === 1 ? 'SIP' : 'SIPs'}</span>
                    {sipsFilter ? (
                      <span className="filtered-tag">filtered</span>
                    ) : (
                      <span className="mono" style={{ fontSize: '11px', opacity: 0.9, marginLeft: '4px' }}>
                        · {overallSipCommitment.label} Outflow: <strong style={{ color: 'var(--accent-amber)' }}>{formatCurrency(overallSipCommitment.rawTotal)} {overallSipCommitment.suffix}</strong>
                        {overallSipCommitment.suffix !== '/ mo' && (
                          <span style={{ opacity: 0.8, marginLeft: '5px' }}>
                            (~{formatCurrency(overallSipCommitment.monthlyTotal)}/mo)
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="toolbar-right-group">
                  {/* Master Expand / Collapse All Toggle */}
                  <button
                    type="button"
                    className="collapse-toggle-all-btn"
                    onClick={handleToggleSipsCollapseAll}
                    title={isAllSipsCollapsed ? 'Expand all account SIPs' : 'Collapse all account SIPs'}
                  >
                    {isAllSipsCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
                    <span>{isAllSipsCollapsed ? 'Expand All' : 'Collapse All'}</span>
                  </button>

                  {/* Action Modals */}
                  <button
                    type="button"
                    className="btn-secondary toolbar-action-btn sip-sweep-btn"
                    style={{ color: 'var(--accent-amber)', borderColor: 'color-mix(in srgb, var(--accent-amber) 40%, transparent)', background: 'color-mix(in srgb, var(--accent-amber) 10%, transparent)' }}
                    onClick={() => handleOpenSweepModal()}
                    title="Smart SIP Sweep: Pause high-cost active funds and reallocate into low-expense index ETFs"
                  >
                    <Zap size={13} color="var(--accent-amber)" /> Smart SIP Sweep
                  </button>
                  <button
                    className="btn-primary toolbar-action-btn"
                    onClick={() => { setMfModalState({ isOpen: true, mode: 'sip' }); setMfForm(prev => ({ ...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || '' })); }}
                  >
                    <Plus size={13} /> New SIP
                  </button>

                  {/* Density Toggle */}
                  <div className="density-toggle-group" role="group" aria-label="SIP View Style">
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
                  <SectionHelpButton guideKey="mfSips" title="My SIPs Guide" />
                </div>
              </div>

              {/* Desktop Multi-Column Table View (unmounted on mobile) */}
              {!isMobileView && (
              <div className="table-wrapper desktop-table-view" data-density={density}>
                <table data-density={density}>
                  <thead>
                    <tr>
                      <th onClick={() => handleSipsSort('fundName')} className="sortable">
                        <div className="th-content">
                          <span>Mutual Fund Scheme</span>
                          {sipsSortCol === 'fundName' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('amount')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Installment Amount</span>
                          {sipsSortCol === 'amount' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('frequency')} className="sortable">
                        <div className="th-content">
                          <span>Frequency</span>
                          {sipsSortCol === 'frequency' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('date')} className="sortable">
                        <div className="th-content">
                          <span>Next Trigger Date</span>
                          {sipsSortCol === 'date' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('installments')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Installments Done</span>
                          {sipsSortCol === 'installments' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('status')} className="sortable">
                        <div className="th-content">
                          <span>Status</span>
                          {sipsSortCol === 'status' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleSipsSort('account')} className="sortable">
                        <div className="th-content">
                          <span>Account Vault &amp; Actions</span>
                          {sipsSortCol === 'account' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSips.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty-state">
                          {sipsFilter ? `No SIP commitments match "${sipsFilter}".` : `No active SIP commitments found for ${selectedAccountLabel}.`}
                        </td>
                      </tr>
                    ) : (
                      Object.entries(sipsByAccount).map(([accId, items]) => {
                        const isCollapsed = sipsCollapsedGroups.has(accId);
                        const acctCommitment = calculateSipCommitment(items);
                        const acctSipWeight = overallSipCommitment.monthlyTotal > 0 ? (acctCommitment.monthlyTotal / overallSipCommitment.monthlyTotal) * 100 : 0;
                        const brokerName = getAccountBroker(accId);

                        return (
                          <React.Fragment key={accId}>
                            {/* Interactive Collapsible Account Header */}
                            <tr
                              className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                              onClick={() => toggleSipsGroupCollapse(accId)}
                            >
                              {/* 1. Mutual Fund Scheme / Account Vault */}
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
                                    />
                                    <span className="account-vault-label">{getAccountLabel(accId)}</span>
                                  </div>

                                  <span className="group-items-badge">
                                    {items.length} {items.length === 1 ? 'SIP' : 'SIPs'}
                                  </span>
                                </div>
                              </td>

                              {/* 2. Installment Amount */}
                              <td className="mono right-align">
                                <div className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                                  {formatCurrency(acctCommitment.monthlyTotal)} / mo
                                </div>
                                <div className="mono sub-metric" style={{ fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 600 }}>
                                  {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                                </div>
                              </td>

                              {/* 3. Frequency */}
                              <td className="mono text-muted" style={{ opacity: 0.4 }}>-</td>

                              {/* 4. Next Trigger Date */}
                              <td className="mono text-muted" style={{ opacity: 0.4 }}>-</td>

                              {/* 5. Installments Done */}
                              <td className="mono right-align text-muted" style={{ opacity: 0.4 }}>-</td>

                              {/* 6. Status / Share */}
                              <td>
                                <span className="vault-weight-badge" title={`${acctSipWeight.toFixed(1)}% of total monthly family SIP outflows`}>
                                  {acctSipWeight.toFixed(1)}% Outflow
                                </span>
                              </td>

                              {/* 7. Actions & Expand Toggle */}
                              <td className="right-align">
                                <span className="vault-toggle-pill">
                                  {isCollapsed ? 'Expand' : 'Collapse'}
                                </span>
                              </td>
                            </tr>

                            {/* SIP Item Rows (Visible when expanded) */}
                            {!isCollapsed && items.map((sip, i) => {
                              const amt = sip.installment_amount || sip.installmentAmount || 0;
                              const fundDisplay = resolveSipFundDisplay(sip, mfHoldings);
                              const date = sip.next_trigger_date || sip.nextTriggerDate;
                              const inst = sip.completed_installments || sip.completedInstallments || 0;

                              return (
                                <tr key={sip.sip_id || i} className="holding-data-row">
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                      <InstrumentLogo
                                        symbol={fundDisplay.displaySymbol || sip.tradingsymbol || fundDisplay.displayName || 'MF'}
                                        name={fundDisplay.displayName || ''}
                                        type="mf"
                                        size={28}
                                      />
                                      <div className="sip-scheme-stack" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                                        <strong className="sip-scheme-name" style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{fundDisplay.displayName}</strong>
                                        <div className="exchange-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', width: 'fit-content' }}>
                                          {fundDisplay.showSymbolTag && (
                                            <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>
                                              {fundDisplay.displaySymbol}
                                            </span>
                                          )}
                                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }} title={sip.sip_id}>
                                            ID: {String(sip.sip_id || '').slice(0, 8)}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="mono right-align cell-metric-stack" style={{ fontWeight: '800', color: 'var(--accent-amber)' }}>
                                    <div className="cell-metric-pair">
                                      <div className="cell-primary" style={{ color: 'var(--accent-amber)' }}>{formatCurrency(amt)}</div>
                                      {sip.frequency?.toUpperCase() === 'WEEKLY' && (
                                        <div className="sub-metric" style={{ fontWeight: 400 }}>
                                          ~{formatCurrency(getMonthlySipEquivalent(amt, sip.frequency))}/mo
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="mono">{sip.frequency}</td>
                                  <td className="mono" style={{ color: 'var(--accent-cyan)' }}>{date}</td>
                                  <td className="mono right-align">{inst} Months</td>
                                  <td>
                                    <span className={`badge ${sip.status === 'ACTIVE' ? 'badge-success' : 'badge-danger'}`}>
                                      {sip.status}
                                    </span>
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <BrokerLogo broker={sip.broker || 'ZERODHA'} size="xs" />
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                        style={{ padding: '2px 8px', fontSize: '11px', color: 'var(--accent-amber)', borderColor: 'color-mix(in srgb, var(--accent-amber) 35%, transparent)', background: 'color-mix(in srgb, var(--accent-amber) 10%, transparent)' }}
                                        title="Smart SIP Sweep: Pause this active SIP and redirect outflow into a low-expense Index ETF"
                                        onClick={() => handleOpenSweepModal(sip)}
                                      >
                                        <Zap size={11} color="var(--accent-amber)" />
                                        <span style={{ marginLeft: '4px' }}>Sweep</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-secondary"
                                        style={{ padding: '2px 8px', fontSize: '11px' }}
                                        title="Modify SIP amount, frequency, or installment day"
                                        onClick={() => {
                                          const rawDate = sip.next_trigger_date || (sip as any).nextTriggerDate || '';
                                          const parsedDay = rawDate ? (new Date(rawDate).getDate() || 5) : 5;
                                          setModifySipModal({
                                            sip,
                                            amount: Number(amt) || 1000,
                                            frequency: (sip.frequency || 'monthly').toLowerCase(),
                                            day: parsedDay,
                                          });
                                        }}
                                      >
                                        <span>Modify</span>
                                      </button>
                                      <button
                                        className="btn-secondary"
                                        style={{ padding: '2px 8px', fontSize: '11px' }}
                                        title={sip.status === 'ACTIVE' ? "Pause SIP" : "Resume SIP"}
                                        onClick={() => handlePauseSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.status, sip.fund_name || sip.tradingsymbol)}
                                      >
                                        {sip.status === 'ACTIVE' ? <Pause size={12} color="var(--accent-amber)" /> : <Play size={12} color="var(--accent-cyan)" />}
                                        <span style={{ marginLeft: '4px' }}>{sip.status === 'ACTIVE' ? 'Pause' : 'Resume'}</span>
                                      </button>
                                      <button
                                        className="btn-secondary"
                                        style={{ padding: '2px 8px', fontSize: '11px' }}
                                        title="Cancel SIP"
                                        onClick={() => handleCancelSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.fund_name || sip.tradingsymbol)}
                                      >
                                        <X size={12} color="var(--accent-rose)" />
                                        <span style={{ marginLeft: '4px', color: 'var(--accent-rose)' }}>Cancel</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}

                            {/* Account Subtotal Row (Visible when expanded) */}
                            {!isCollapsed && (
                              <tr className="vault-subtotal-row" style={{ background: 'color-mix(in srgb, var(--text-primary) 1.5%, transparent)', borderTop: '1px solid var(--border-subtle)' }}>
                                <td style={{ padding: '8px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>
                                  Vault Active Commitment ({acctCommitment.label})
                                </td>
                                <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--accent-amber)' }}>
                                  {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                                  {acctCommitment.suffix !== '/ mo' && (
                                    <span style={{ fontSize: '11px', opacity: 0.7, fontWeight: 400, marginLeft: '4px' }}>
                                      (~{formatCurrency(acctCommitment.monthlyTotal)}/mo)
                                    </span>
                                  )}
                                </td>
                                <td colSpan={5}></td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              )}

              {/* Native Mobile High-Density SIP Cards View (unmounted on desktop) */}
              {isMobileView && (
              <div className={`mobile-cards-view density-${density}`} data-density={density}>
                {filteredSips.length === 0 ? (
                  <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                    {sipsFilter ? `No SIP commitments match "${sipsFilter}".` : `No active SIP commitments found for ${selectedAccountLabel}.`}
                  </div>
                ) : (
                  Object.entries(sipsByAccount).map(([accId, items]) => {
                    const isCollapsed = sipsCollapsedGroups.has(accId);
                    const acctCommitment = calculateSipCommitment(items);
                    const acctSipWeight = overallSipCommitment.monthlyTotal > 0 ? (acctCommitment.monthlyTotal / overallSipCommitment.monthlyTotal) * 100 : 0;

                    return (
                      <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                        {/* Collapsible Mobile Account Header Button */}
                        <button
                          type="button"
                          className="mobile-account-group-header"
                          onClick={() => toggleSipsGroupCollapse(accId)}
                          aria-expanded={!isCollapsed}
                        >
                          <div className="mobile-header-left">
                            <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                              <ChevronRight size={15} />
                            </span>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <AccountAvatar
                                  account={accounts.find(a => a.id === accId || (a as any).account_id === accId || a.userId === accId)}
                                  label={getAccountLabel(accId)}
                                  broker={getAccountBroker(accId)}
                                  size={22}
                                />
                                <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                                <span>{items.length} {items.length === 1 ? 'SIP' : 'SIPs'} · {acctCommitment.label}</span>
                                <span>·</span>
                                <span>{acctSipWeight.toFixed(1)}% Outflow</span>
                              </div>
                            </div>
                          </div>

                          <div className="mobile-header-right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                            <span className="mobile-header-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                              {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                            </span>
                            {acctCommitment.suffix !== '/ mo' && (
                              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                ~{formatCurrency(acctCommitment.monthlyTotal)} / mo
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Cards List (Rendered when expanded) */}
                        {!isCollapsed && (
                          <div className={`mobile-cards-list density-${density}`}>
                            {items.map((sip, i) => {
                              const amt = sip.installment_amount || sip.installmentAmount || 0;
                              const fundDisplay = resolveSipFundDisplay(sip, mfHoldings);
                              const date = sip.next_trigger_date || sip.nextTriggerDate;
                              const inst = sip.completed_installments || sip.completedInstallments || 0;
                              const cardKey = `sip-${sip.sip_id || (sip as any).sipId || i}`;
                              const isExpanded = expandedSipId === cardKey || density === 'comfortable';

                              return (
                                <div
                                  key={cardKey}
                                  className={`mobile-holding-card ${isExpanded ? 'is-expanded' : ''} density-${density}`}
                                  onClick={() => setExpandedSipId(isExpanded ? null : cardKey)}
                                >
                                  <div className="mobile-card-main-row">
                                    <div className="mobile-card-left">
                                      <div className="mobile-card-title-line">
                                        <InstrumentLogo
                                          symbol={fundDisplay.displaySymbol || sip.tradingsymbol || fundDisplay.displayName || 'MF'}
                                          name={fundDisplay.displayName || ''}
                                          type="mf"
                                          size={24}
                                        />
                                        <span className="mobile-card-symbol">{fundDisplay.displayName}</span>
                                        <span className="mobile-card-tag sip">SIP</span>
                                      </div>
                                      <div className="mobile-card-sub-line">
                                        {fundDisplay.showSymbolTag && (
                                          <>
                                            <span className="mono ltp-val" style={{ color: 'var(--accent-amber)', fontSize: '11px' }}>{fundDisplay.displaySymbol}</span>
                                            <span className="dot-sep">·</span>
                                          </>
                                        )}
                                        <span>{sip.frequency || 'MONTHLY'}</span>
                                        <span className="dot-sep">·</span>
                                        <span className="mono ltp-val" style={{ color: 'var(--accent-cyan)' }}>Next: {date || '-'}</span>
                                      </div>
                                    </div>

                                    <div className="mobile-card-right">
                                      <div className="mobile-card-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                                        {formatCurrency(amt)}
                                      </div>
                                      <span className={`badge mobile-card-pct ${sip.status === 'ACTIVE' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '11px', padding: '1px 5px' }}>
                                        {sip.status}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Hairline Progress Meter */}
                                  <div className="mobile-card-hairline-track">
                                    <div
                                      className="mobile-card-hairline-fill"
                                      style={{
                                        width: `${Math.min(100, Math.max(5, (inst / 24) * 100))}%`,
                                        background: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--text-muted)'
                                      }}
                                    />
                                  </div>

                                  {/* Expandable Action Drawer */}
                                  {isExpanded && (
                                    <div role="presentation" className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                      <div className="mobile-drawer-stats">
                                        <div className="drawer-stat">
                                          <span className="drawer-stat-label">SIP ID</span>
                                          <span className="drawer-stat-value mono" title={sip.sip_id || (sip as any).sipId || '-'}>
                                            {sip.sip_id || (sip as any).sipId ? String(sip.sip_id || (sip as any).sipId).slice(0, 8) : '-'}
                                          </span>
                                        </div>
                                        <div className="drawer-stat">
                                          <span className="drawer-stat-label">Completed Months</span>
                                          <span className="drawer-stat-value mono">{inst} Installments</span>
                                        </div>
                                        <div className="drawer-stat">
                                          <span className="drawer-stat-label">Vault & Broker</span>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                                            <BrokerLogo broker={sip.broker || 'ZERODHA'} size="xs" />
                                            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{sip.account_id || accId}</span>
                                          </div>
                                        </div>
                                        {sip.frequency?.toUpperCase() === 'WEEKLY' && (
                                          <div className="drawer-stat">
                                            <span className="drawer-stat-label">Monthly Equiv</span>
                                            <span className="drawer-stat-value mono">~{formatCurrency(getMonthlySipEquivalent(amt, sip.frequency))}/mo</span>
                                          </div>
                                        )}
                                      </div>

                                      <div className="mobile-drawer-actions">
                                        <button
                                          type="button"
                                          className="mobile-action-btn"
                                          style={{ borderColor: 'color-mix(in srgb, var(--accent-amber) 40%, transparent)', color: 'var(--accent-amber)', background: 'color-mix(in srgb, var(--accent-amber) 10%, transparent)' }}
                                          onClick={() => handleOpenSweepModal(sip)}
                                        >
                                          SWEEP TO ETF
                                        </button>
                                        <button
                                          type="button"
                                          className="mobile-action-btn"
                                          onClick={() => {
                                            const rawDate = sip.next_trigger_date || (sip as any).nextTriggerDate || '';
                                            const parsedDay = rawDate ? (new Date(rawDate).getDate() || 5) : 5;
                                            setModifySipModal({
                                              sip,
                                              amount: Number(amt) || 1000,
                                              frequency: (sip.frequency || 'monthly').toLowerCase(),
                                              day: parsedDay,
                                            });
                                          }}
                                        >
                                          MODIFY SIP
                                        </button>
                                        <button
                                          type="button"
                                          className="mobile-action-btn"
                                          style={{ borderColor: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--accent-cyan)', color: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--accent-cyan)' }}
                                          onClick={() => handlePauseSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.status, sip.fund_name || sip.tradingsymbol)}
                                        >
                                          {sip.status === 'ACTIVE' ? 'PAUSE SIP' : 'RESUME SIP'}
                                        </button>
                                        <button
                                          type="button"
                                          className="mobile-action-btn sell"
                                          onClick={() => handleCancelSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.fund_name || sip.tradingsymbol)}
                                        >
                                          CANCEL SIP
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              )}

              {/* ── Smart SIP Sweep Modal ── */}
              {isSweepModalOpen && (
                <Suspense fallback={null}>
                  <SmartSIPSweepModal
                    isOpen={isSweepModalOpen}
                    onClose={() => setIsSweepModalOpen(false)}
                    sip={selectedSweepSip}
                    accounts={accounts}
                    onSuccess={() => loadData(true)}
                  />
                </Suspense>
              )}

              {/* ── Modify SIP Modal ── */}
              {modifySipModal && (
                <div className="sip-sweep-overlay" onClick={() => !isModifyingSip && setModifySipModal(null)} role="dialog" aria-modal="true">
                  <div role="presentation" className="glass-card" style={{ width: '100%', maxWidth: '420px', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Modify SIP Mandate
                      </h3>
                      <button type="button" className="btn-secondary" style={{ padding: '4px 8px' }} onClick={() => setModifySipModal(null)} disabled={isModifyingSip}>
                        <X size={14} />
                      </button>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                      {resolveSipFundDisplay(modifySipModal.sip, mfHoldings).displayName}
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setIsModifyingSip(true);
                        try {
                          const sid = modifySipModal.sip.sip_id || (modifySipModal.sip as any).sipId || '';
                          const acc = modifySipModal.sip.account_id || (modifySipModal.sip as any).accountId || selectedAccountId;
                          await modifyMFSIP({
                            account_id: acc,
                            sip_id: sid,
                            amount: modifySipModal.amount,
                            frequency: modifySipModal.frequency,
                            instalment_day: modifySipModal.day,
                          });
                          showSuccess({ title: 'SIP Modified', message: `Updated installment to ${formatCurrency(modifySipModal.amount)} (${modifySipModal.frequency}).` });
                          setModifySipModal(null);
                          await loadData(true);
                        } catch (err: any) {
                          showError({ title: 'Failed to Modify SIP', message: err?.message || 'Broker rejected SIP modification.' });
                        } finally {
                          setIsModifyingSip(false);
                        }
                      }}
                      style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
                    >
                      <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                        <span>Installment Amount (₹)</span>
                        <input
                          type="number"
                          min={100}
                          step={100}
                          required
                          className="form-input mono"
                          value={modifySipModal.amount}
                          onChange={(e) => setModifySipModal((prev) => prev ? { ...prev, amount: Number(e.target.value) || 0 } : prev)}
                        />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                        <span>Frequency</span>
                        <select
                          className="form-input"
                          value={modifySipModal.frequency}
                          onChange={(e) => setModifySipModal((prev) => prev ? { ...prev, frequency: e.target.value } : prev)}
                        >
                          <option value="monthly">Monthly</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                        <span>Installment Day (1–28)</span>
                        <input
                          type="number"
                          min={1}
                          max={28}
                          required
                          className="form-input mono"
                          value={modifySipModal.day}
                          onChange={(e) => setModifySipModal((prev) => prev ? { ...prev, day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) } : prev)}
                        />
                      </label>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                        <button type="button" className="btn-secondary" onClick={() => setModifySipModal(null)} disabled={isModifyingSip}>
                          Cancel
                        </button>
                        <button type="submit" className="btn-primary" disabled={isModifyingSip}>
                          {isModifyingSip ? 'Saving…' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

            </div>
          )}


          {/* Tab: Advanced Portfolio Analytics & Visual Family Wealth Analyzer */}
          {activeTab === 'analyzer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {analyzerData ? (
                <Suspense fallback={<LoadingState title="Loading Wealth Analyzer…" compact />}>
                  <FamilyWealthAnalyzer
                    analyzerData={analyzerData}
                    initialSection={analyzerSection}
                    trajectoryData={trajectoryData}
                    onSelectAccountScope={(accId) => {
                      setIndividualScope(accId);
                      handleSwitchTabAndScroll('holdings');
                    }}
                    onSwitchToRebalance={() => {
                      handleSwitchTabAndScroll('rebalance');
                    }}
                    onSwitchToAllocationEditor={() => {
                      handleSwitchTabAndScroll('rebalance');
                    }}
                  />
                </Suspense>
              ) : (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Activity size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--accent-cyan)' }} />
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>Loading Wealth Architecture &amp; Analytics...</div>
                  <div style={{ fontSize: '12px', marginTop: '4px' }}>Calculating multi-vault weights and exposure curves</div>
                </div>
              )}
            </div>
          )}

          {/* Tab: Family Vault Target Allocations & Drift Rebalancing */}
          {activeTab === 'rebalance' && (
            <div className="portfolio-rebalance-tab-wrap">
              <Suspense fallback={<LoadingState title="Loading Rebalancing Engine…" compact />}>
                <FamilyRebalancingSection
                  accounts={accounts}
                  totalHoldingsValue={totalPortfolioValue}
                  targetWeights={targetWeights}
                  totalTargetSum={totalTargetSum}
                  isTargetSumValid={isTargetSumValid}
                  isSavingTargets={isSavingTargets}
                  onResetToHoldings={handleResetToHoldings}
                  onEqualize={handleEqualize}
                  onTargetWeightChange={handleTargetWeightChange}
                  onSaveTargets={handleSaveRebalanceTargets}
                  onRebalanceComplete={() => loadData(true)}
                />
              </Suspense>
            </div>
          )}

          {/* Tab: Exchange Auction Market Yield Scanner (Kite v3) */}
          {activeTab === 'auctions' && (
            <Suspense fallback={<LoadingState title="Loading Auction Yield Scanner…" compact />}>
              <AuctionYieldScanner accountId={selectedAccountId} />
            </Suspense>
          )}
        </>
      )}
      {/* MF Modal */}
      {mfModalState?.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-card" style={{ maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ marginTop: 0, marginBottom: '16px', display: 'flex', justifyContent: 'space-between' }}>
              {mfModalState.mode === 'buy' ? 'Invest in Mutual Fund' : mfModalState.mode === 'redeem' ? 'Redeem Mutual Fund' : 'Start SIP'}
              <button type="button" onClick={() => setMfModalState(null)} className="btn-secondary" style={{ padding: '4px' }} aria-label="Close modal"><X size={16} /></button>
            </h3>
            <form onSubmit={handleMfSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="mf-order-account" className="mono" style={{ fontSize: '11px' }}>ACCOUNT</label>
                <select
                  id="mf-order-account"
                  name="accountId"
                  className="mono"
                  style={{ width: '100%', padding: '8px' }}
                  value={mfForm.accountId}
                  onChange={e => setMfForm({ ...mfForm, accountId: e.target.value })}
                  required
                >
                  <option value="">Select Account</option>
                  {accounts.filter((a: Account) => a.status === 'connected').map((a: Account) => (
                    <option key={a.id} value={a.id}>{a.label} ({a.broker})</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mf-order-symbol" className="mono" style={{ fontSize: '11px' }}>SCHEME SYMBOL</label>
                <input
                  id="mf-order-symbol"
                  name="schemeSymbol"
                  type="text"
                  className="mono"
                  style={{ width: '100%', padding: '8px', textTransform: 'uppercase' }}
                  value={mfForm.symbol}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={e => setMfForm({ ...mfForm, symbol: e.target.value })}
                  placeholder="e.g. INF200K01VW8"
                  required
                />
              </div>

              {mfModalState.mode === 'redeem' ? (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'amount'} onChange={() => setMfForm({ ...mfForm, type: 'amount' })} /> Amount
                  </label>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'qty'} onChange={() => setMfForm({ ...mfForm, type: 'qty' })} /> Units
                  </label>
                </div>
              ) : null}

              {(!mfModalState.mode.includes('redeem') || mfForm.type === 'amount') && (
                <div>
                  <label className="mono" style={{ fontSize: '11px' }}>AMOUNT (₹)</label>
                  <input
                    type="number"
                    className="mono"
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.amount}
                    onChange={e => setMfForm({ ...mfForm, amount: Number(e.target.value) })}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'redeem' && mfForm.type === 'qty' && (
                <div>
                  <label className="mono" style={{ fontSize: '11px' }}>UNITS</label>
                  <input
                    type="number"
                    className="mono"
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.qty}
                    onChange={e => setMfForm({ ...mfForm, qty: Number(e.target.value) })}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'sip' && (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '11px' }}>FREQUENCY</label>
                    <select className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.freq} onChange={e => setMfForm({ ...mfForm, freq: e.target.value })}>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '11px' }}>INSTALLMENT DAY</label>
                    <input type="number" min={1} max={31} className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.date} onChange={e => setMfForm({ ...mfForm, date: Number(e.target.value) })} />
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
      {/* Mutual Fund CAS Statement Importer Modal */}
      {isCasModalOpen && (
        <Suspense fallback={null}>
          <CASImporterModal
            isOpen={isCasModalOpen}
            onClose={() => setIsCasModalOpen(false)}
            onImportSuccess={() => loadData(true)}
            accounts={accounts}
          />
        </Suspense>
      )}

      {/* 1-Click Regular-to-Direct Switch Engine Modal */}
      {isSwitchModalOpen && (
        <Suspense fallback={null}>
          <RegularToDirectSwitchModal
            isOpen={isSwitchModalOpen}
            onClose={() => setIsSwitchModalOpen(false)}
            onSwitchSuccess={() => loadData(true)}
            accountId={selectedAccountId}
          />
        </Suspense>
      )}
    </main>
  );
}
