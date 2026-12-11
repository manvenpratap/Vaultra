import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { fetchInstrumentAnalytics, fetchMultibaggerAnalysis, fetchResearchDossier, fetchSymbolSwingInspector, MultibaggerAnalysis } from '../../utils/api';
import { formatCurrency, formatTargetUpsideSuffix, getPnlClass } from '../../utils/formatters';
import {
  X, TrendingUp, BarChart2, Zap, Activity, Info, Gem,
  AlertTriangle, CheckCircle2, Newspaper, ExternalLink
} from 'lucide-react';
import './InstrumentDetailsModal.css';

interface InstrumentDetailsModalProps {
  symbol: string | null;
  onClose: () => void;
  onQuickTrade?: (symbol: string) => void;
}

type ModalTab = 'technicals' | 'fundamentals' | 'dossier' | 'swing' | 'news' | 'multibagger' | 'history';
type ChartHorizon = '1M' | '3M' | '6M' | '1Y';

const HORIZON_BARS: Record<ChartHorizon, number> = {
  '1M': 21,
  '3M': 63,
  '6M': 126,
  '1Y': 252,
};

function formatCrore(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
  return `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 1 })} Cr`;
}

function formatNum(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
  return `${val}${suffix}`;
}

export function InstrumentDetailsModal({ symbol, onClose, onQuickTrade }: InstrumentDetailsModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>('technicals');
  const [chartHorizon, setChartHorizon] = useState<ChartHorizon>('3M');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mbData, setMbData] = useState<MultibaggerAnalysis | null>(null);
  const [mbLoading, setMbLoading] = useState<boolean>(false);
  const [dossierData, setDossierData] = useState<any>(null);
  const [dossierLoading, setDossierLoading] = useState<boolean>(false);
  const [swingData, setSwingData] = useState<any>(null);
  const [swingLoading, setSwingLoading] = useState<boolean>(false);
  const [swingStrat, setSwingStrat] = useState<string>('vcp_break');

  useEffect(() => {
    setData(null);
    setMbData(null);
    setDossierData(null);
    setSwingData(null);
    setHoverIdx(null);
  }, [symbol]);

  useEffect(() => {
    if (!symbol || activeTab !== 'swing') return;
    let cancelled = false;
    setSwingLoading(true);
    fetchSymbolSwingInspector(symbol, swingStrat)
      .then(res => { if (!cancelled) setSwingData(res); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setSwingLoading(false); });
    return () => { cancelled = true; };
  }, [symbol, activeTab, swingStrat]);

  useEffect(() => {
    if (!symbol || activeTab !== 'dossier' || dossierData) return;
    let cancelled = false;
    setDossierLoading(true);
    fetchResearchDossier(symbol)
      .then(res => { if (!cancelled) setDossierData(res); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setDossierLoading(false); });
    return () => { cancelled = true; };
  }, [symbol, activeTab, dossierData]);

  useEffect(() => {
    if (!symbol || activeTab !== 'multibagger' || mbData) return;
    let cancelled = false;
    setMbLoading(true);
    fetchMultibaggerAnalysis(symbol)
      .then(res => { if (!cancelled) setMbData(res); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMbLoading(false); });
    return () => { cancelled = true; };
  }, [symbol, activeTab, mbData]);

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchInstrumentAnalytics(symbol)
      .then(res => {
        if (cancelled) return;
        if (!res) throw new Error(`Could not fetch analytics for ${symbol}`);
        setData(res);
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Instrument analytics error:', err);
        setError(err.message || 'Failed to load instrument data');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [symbol]);

  useEffect(() => {
    if (!symbol) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [symbol]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const technicals = data?.technicals || {};
  const fundamentals = data?.fundamentals || {};
  const ohlc: any[] = data?.ohlc_history || [];
  const quarterlyFinancials: any[] = data?.quarterly_financials || [];
  const newsItems: any[] = data?.news || [];

  const slicedOhlc = useMemo(() => {
    const bars = HORIZON_BARS[chartHorizon];
    return ohlc.slice(-bars);
  }, [ohlc, chartHorizon]);

  const chartGeometry = useMemo(() => {
    if (slicedOhlc.length < 2) return null;
    const width = 820;
    const height = 160;
    const padY = 14;
    const closes = slicedOhlc.map(d => Number(d.close) || 0);
    const minC = Math.min(...closes);
    const maxC = Math.max(...closes);
    const range = maxC - minC || 1;
    const pts = closes.map((val, i) => {
      const x = (i / (closes.length - 1)) * width;
      const y = height - ((val - minC) / range) * (height - padY * 2) - padY;
      return { x, y, val, date: slicedOhlc[i].date };
    });
    const linePoints = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = `M 0,${height} L ${pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${width},${height} Z`;
    const isPositive = closes[closes.length - 1] >= closes[0];
    return { width, height, pts, linePoints, areaPath, isPositive, minC, maxC };
  }, [slicedOhlc]);

  if (!symbol) return null;

  const low52 = fundamentals.fifty_two_low || technicals.day_low || 1;
  const high52 = fundamentals.fifty_two_high || technicals.day_high || 1;
  const ltp = technicals.ltp || 0;
  const pos52Pct = high52 > low52 ? Math.max(0, Math.min(100, ((ltp - low52) / (high52 - low52)) * 100)) : 50;
  const periodReturns = technicals.returns || {};
  const maSignals = technicals.ma_signals || { bullish_count: 0, total_count: 0, items: [] };
  const consensus = fundamentals.analyst_consensus || {};

  const hoveredPoint =
    hoverIdx !== null && chartGeometry && chartGeometry.pts[hoverIdx]
      ? chartGeometry.pts[hoverIdx]
      : null;

  const modalContent = (
    <div className="instrument-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div role="presentation" className="instrument-modal-content" onClick={e => e.stopPropagation()}>
        {/* ── Hero Header ── */}
        <div className="instrument-modal-header">
          <div style={{ minWidth: 0 }}>
            <div className="im-badge-row">
              <span className="badge badge-success" style={{ fontSize: '10.5px', letterSpacing: '0.5px' }}>NSE LISTED</span>
              <span className="mono im-clean-sym">{data?.clean_symbol || symbol}</span>
              {data?.sector && <span className="im-sector-pill">{data.sector}</span>}
              {data?.industry && <span className="im-industry-pill">{data.industry}</span>}
            </div>
            <h2 className="im-title">{symbol}</h2>
            <div className="im-subtitle">{data?.company_name || 'Loading instrument profile…'}</div>

            {/* Multi-Horizon Return Chips */}
            {!loading && !error && (
              <div className="im-returns-strip">
                {(['1W', '1M', '3M', '6M', '1Y'] as const).map(h => {
                  const val = periodReturns[h];
                  return (
                    <div key={h} className="im-return-chip">
                      <span className="im-ret-label">{h}</span>
                      <span className={`mono im-ret-val ${val !== null && val !== undefined ? getPnlClass(val) : ''}`}>
                        {val !== null && val !== undefined ? `${val >= 0 ? '+' : ''}${val}%` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="im-header-right">
            {technicals.ltp !== undefined && (
              <div style={{ textAlign: 'right' }}>
                <div className="mono im-ltp">{formatCurrency(technicals.ltp)}</div>
                <div className={`mono ${getPnlClass(technicals.change_pct)}`} style={{ fontSize: '13px', fontWeight: 700 }}>
                  {technicals.change_pct >= 0 ? '+' : ''}{technicals.change_pct}% (1D)
                </div>
              </div>
            )}

            {onQuickTrade && (
              <button
                className="btn-primary"
                onClick={() => {
                  onQuickTrade(symbol);
                  onClose();
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 16px' }}
              >
                <Zap size={15} /> Quick Trade
              </button>
            )}

            <button onClick={onClose} aria-label="Close modal" className="im-close-btn">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Navigation Tabs ── */}
        <div className="im-tabs-bar">
          <button className={`im-tab-btn ${activeTab === 'technicals' ? 'active' : ''}`} onClick={() => setActiveTab('technicals')}>
            <Activity size={14} /> Technicals
          </button>
          <button className={`im-tab-btn ${activeTab === 'fundamentals' ? 'active' : ''}`} onClick={() => setActiveTab('fundamentals')}>
            <BarChart2 size={14} /> Fundamentals
          </button>
          <button className={`im-tab-btn ${activeTab === 'dossier' ? 'active' : ''}`} onClick={() => setActiveTab('dossier')}>
            <Info size={14} /> NSE Dossier & SWOT
          </button>
          <button className={`im-tab-btn ${activeTab === 'swing' ? 'active' : ''}`} onClick={() => setActiveTab('swing')}>
            <Zap size={14} /> Swing Inspector
          </button>
          <button className={`im-tab-btn ${activeTab === 'news' ? 'active' : ''}`} onClick={() => setActiveTab('news')}>
            <Newspaper size={14} /> News ({newsItems.length})
          </button>
          <button className={`im-tab-btn ${activeTab === 'multibagger' ? 'active' : ''}`} onClick={() => setActiveTab('multibagger')}>
            <Gem size={14} /> Multibagger Score
          </button>
          <button className={`im-tab-btn ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
            <TrendingUp size={14} /> OHLC ({ohlc.length})
          </button>
        </div>

        {/* ── Body ── */}
        <div className="instrument-modal-body">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--accent-cyan)' }} className="mono">
              <div className="pulse-glow" style={{ fontSize: '15px', fontWeight: 700 }}>
                Fetching Live Technicals, Financials & News for {symbol}…
              </div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '44px', color: 'var(--accent-rose)' }}>
              <Info size={32} style={{ marginBottom: '12px' }} />
              <div>{error}</div>
            </div>
          ) : (
            <>
              {/* ── TAB 1: TECHNICALS ── */}
              {activeTab === 'technicals' && (
                <div className="im-tab-stack">
                  {/* Consensus & Key Momentum Strip */}
                  <div className={`glass-card stat-card-${technicals.sentiment_class || 'cyan'} im-consensus-banner`}>
                    <div>
                      <span className="section-tag">Technical Regime</span>
                      <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '2px 0 0' }}>
                        {technicals.sentiment || 'NEUTRAL'}
                      </h3>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                        Moving Averages: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>
                          {maSignals.bullish_count}/{maSignals.total_count} Bullish
                        </strong>
                      </div>
                    </div>
                    <div className="mono im-consensus-metrics">
                      <div><span>RSI (14)</span><strong>{technicals.rsi_14 ?? '—'}</strong></div>
                      <div><span>MACD</span><strong className={getPnlClass(technicals.macd_hist)}>{technicals.macd ?? '—'}</strong></div>
                      <div><span>ATR (14)</span><strong>{technicals.atr_14 ? `${formatCurrency(technicals.atr_14)} (${technicals.atr_pct}%)` : '—'}</strong></div>
                      <div><span>Vol / 20D</span><strong>{technicals.volume_ratio ? `${technicals.volume_ratio}x` : '—'}</strong></div>
                    </div>
                  </div>

                  {/* Interactive Price Trajectory Chart */}
                  {chartGeometry && (
                    <div className="im-chart-panel">
                      <div className="im-chart-toolbar">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span className="im-panel-title">PRICE TRAJECTORY</span>
                          {hoveredPoint ? (
                            <span className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                              {hoveredPoint.date} · <strong>{formatCurrency(hoveredPoint.val)}</strong>
                            </span>
                          ) : (
                            <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              Range: {formatCurrency(chartGeometry.minC)} – {formatCurrency(chartGeometry.maxC)}
                            </span>
                          )}
                        </div>
                        <div className="im-horizon-pills">
                          {(['1M', '3M', '6M', '1Y'] as const).map(h => (
                            <button
                              key={h}
                              type="button"
                              className={`im-horizon-btn ${chartHorizon === h ? 'active' : ''}`}
                              onClick={() => { setChartHorizon(h); setHoverIdx(null); }}
                            >
                              {h}
                            </button>
                          ))}
                        </div>
                      </div>

                      <svg
                        width="100%"
                        height="160"
                        viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                        style={{ overflow: 'visible', display: 'block' }}
                        onMouseLeave={() => setHoverIdx(null)}
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                          const idx = Math.round(relX * (chartGeometry.pts.length - 1));
                          setHoverIdx(idx);
                        }}
                      >
                        <defs>
                          <linearGradient id="imChartGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={chartGeometry.isPositive ? '#10b981' : '#f43f5e'} stopOpacity="0.34" />
                            <stop offset="100%" stopColor={chartGeometry.isPositive ? '#10b981' : '#f43f5e'} stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        <path d={chartGeometry.areaPath} fill="url(#imChartGrad)" />
                        <polyline
                          fill="none"
                          stroke={chartGeometry.isPositive ? '#10b981' : '#f43f5e'}
                          strokeWidth="2.4"
                          points={chartGeometry.linePoints}
                        />
                        {hoveredPoint && (
                          <>
                            <line
                              x1={hoveredPoint.x}
                              y1={0}
                              x2={hoveredPoint.x}
                              y2={chartGeometry.height}
                              stroke="rgba(255,255,255,0.25)"
                              strokeDasharray="3 3"
                            />
                            <circle
                              cx={hoveredPoint.x}
                              cy={hoveredPoint.y}
                              r={4.5}
                              fill="#00f5d4"
                              stroke="#0b0f19"
                              strokeWidth="2"
                            />
                          </>
                        )}
                      </svg>
                    </div>
                  )}

                  {/* 52-Week Range Bar */}
                  <div className="im-range-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                      <span>52W Low: <strong className="mono" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(low52)}</strong></span>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>52-WEEK POSITION ({pos52Pct.toFixed(0)}%)</span>
                      <span>52W High: <strong className="mono" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(high52)}</strong></span>
                    </div>
                    <div className="range-bar-container" style={{ marginBottom: '4px' }}>
                      <div className="range-bar-fill" style={{ width: `${pos52Pct}%` }} />
                      <div className="range-bar-marker" style={{ left: `${pos52Pct}%` }} title={`LTP: ₹${ltp}`} />
                    </div>
                  </div>

                  {/* Volatility & Bollinger Strip */}
                  <div className="im-grid-4">
                    <div className="metric-box">
                      <div className="metric-label">Bollinger Upper (20,2)</div>
                      <div className="metric-value">{formatCurrency(technicals.bb_upper)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Bollinger Lower (20,2)</div>
                      <div className="metric-value">{formatCurrency(technicals.bb_lower)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">BB Bandwidth</div>
                      <div className="metric-value">{technicals.bb_width_pct !== undefined ? `${technicals.bb_width_pct}%` : 'N/A'}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">20D Avg Volume</div>
                      <div className="metric-value">{technicals.avg_volume_20d ? technicals.avg_volume_20d.toLocaleString('en-IN') : 'N/A'}</div>
                    </div>
                  </div>

                  {/* Moving Averages Matrix */}
                  {maSignals.items && maSignals.items.length > 0 && (
                    <div>
                      <div className="im-section-heading">Moving Averages Matrix</div>
                      <div className="im-grid-4">
                        {maSignals.items.map((m: any) => (
                          <div key={m.label} className="metric-box im-ma-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span className="metric-label" style={{ marginBottom: 0 }}>{m.label}</span>
                              <span className={`im-signal-pill ${m.signal === 'BULLISH' ? 'bull' : 'bear'}`}>
                                {m.signal}
                              </span>
                            </div>
                            <div className="metric-value" style={{ fontSize: '15px' }}>{formatCurrency(m.value)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Floor Pivots */}
                  <div>
                    <div className="im-section-heading">Classic Floor Pivot Levels</div>
                    <div className="im-grid-5">
                      <div className="metric-box">
                        <div className="metric-label">Support 2 (S2)</div>
                        <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(technicals.support_s2)}</div>
                      </div>
                      <div className="metric-box">
                        <div className="metric-label">Support 1 (S1)</div>
                        <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(technicals.support_s1)}</div>
                      </div>
                      <div className="metric-box">
                        <div className="metric-label">Pivot (P)</div>
                        <div className="metric-value" style={{ color: 'var(--accent-amber)' }}>{formatCurrency(technicals.pivot)}</div>
                      </div>
                      <div className="metric-box">
                        <div className="metric-label">Resistance 1 (R1)</div>
                        <div className="metric-value" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(technicals.resistance_r1)}</div>
                      </div>
                      <div className="metric-box">
                        <div className="metric-label">Resistance 2 (R2)</div>
                        <div className="metric-value" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(technicals.resistance_r2)}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 2: FUNDAMENTALS & FINANCIALS ── */}
              {activeTab === 'fundamentals' && (
                <div className="im-tab-stack">
                  <div className="im-grid-4">
                    <div className="metric-box">
                      <div className="metric-label">Market Cap</div>
                      <div className="metric-value" style={{ color: 'var(--accent-cyan)' }}>{formatCrore(fundamentals.market_cap_cr)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">P/E (TTM)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-amber)' }}>{formatNum(fundamentals.pe_ratio)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Forward P/E</div>
                      <div className="metric-value">{formatNum(fundamentals.forward_pe)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Price / Book</div>
                      <div className="metric-value">{formatNum(fundamentals.pb_ratio)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">EV / EBITDA</div>
                      <div className="metric-value">{formatNum(fundamentals.ev_to_ebitda)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">PEG Ratio</div>
                      <div className="metric-value">{formatNum(fundamentals.peg_ratio)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">ROE %</div>
                      <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>{formatNum(fundamentals.roe_pct, '%')}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Operating Margin</div>
                      <div className="metric-value">{formatNum(fundamentals.operating_margin_pct, '%')}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Net Profit Margin</div>
                      <div className="metric-value">{formatNum(fundamentals.profit_margin_pct, '%')}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Debt / Equity</div>
                      <div className="metric-value">{formatNum(fundamentals.debt_to_equity)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Dividend Yield</div>
                      <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>{formatNum(fundamentals.dividend_yield_pct, '%')}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Beta (Volatility)</div>
                      <div className="metric-value">{formatNum(fundamentals.beta)}</div>
                    </div>
                  </div>

                  {/* Quarterly Revenue & Net Income */}
                  {quarterlyFinancials.length > 0 && (
                    <div className="im-panel-box">
                      <div className="im-section-heading" style={{ marginBottom: '12px' }}>Quarterly Revenue &amp; Net Profit (₹ Cr)</div>
                      <div className="im-quarters-grid">
                        {(() => {
                          const maxRev = Math.max(...quarterlyFinancials.map(q => Math.abs(q.revenue_cr || 0)), 1);
                          return quarterlyFinancials.map(q => {
                            const revPct = q.revenue_cr ? Math.max(8, (Math.abs(q.revenue_cr) / maxRev) * 100) : 0;
                            const netPct = q.net_income_cr ? Math.max(6, (Math.abs(q.net_income_cr) / maxRev) * 100) : 0;
                            return (
                              <div key={q.quarter} className="im-quarter-col">
                                <div className="im-quarter-bars">
                                  <div className="im-q-bar rev" style={{ height: `${revPct}%` }} title={`Revenue: ${formatCrore(q.revenue_cr)}`} />
                                  <div className={`im-q-bar net ${(q.net_income_cr ?? 0) < 0 ? 'neg' : ''}`} style={{ height: `${netPct}%` }} title={`Net Profit: ${formatCrore(q.net_income_cr)}`} />
                                </div>
                                <div className="mono im-q-val">{q.revenue_cr ? `₹${Math.round(q.revenue_cr).toLocaleString('en-IN')}` : '—'}</div>
                                <div className="mono im-q-net">{q.net_income_cr ? `PAT ₹${Math.round(q.net_income_cr).toLocaleString('en-IN')}` : ''}</div>
                                <div className="im-q-lbl">{q.quarter}</div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Ownership & Analyst Consensus */}
                  <div className="im-grid-2">
                    <div className="im-panel-box">
                      <div className="im-section-heading" style={{ marginBottom: '10px' }}>Shareholding Pattern</div>
                      {fundamentals.insider_holding_pct !== null || fundamentals.institutional_holding_pct !== null ? (
                        (() => {
                          const ins = fundamentals.insider_holding_pct ?? 0;
                          const inst = fundamentals.institutional_holding_pct ?? 0;
                          const pub = Math.max(0, Number((100 - ins - inst).toFixed(1)));
                          return (
                            <>
                              <div className="im-ownership-bar">
                                <div style={{ width: `${ins}%`, background: '#00f5d4' }} title={`Promoters / Insiders: ${ins}%`} />
                                <div style={{ width: `${inst}%`, background: '#38bdf8' }} title={`Institutions: ${inst}%`} />
                                <div style={{ width: `${pub}%`, background: '#475569' }} title={`Public / Float: ${pub}%`} />
                              </div>
                              <div className="im-ownership-legend mono">
                                <span><i style={{ background: '#00f5d4' }} /> Promoters {ins}%</span>
                                <span><i style={{ background: '#38bdf8' }} /> Institutions {inst}%</span>
                                <span><i style={{ background: '#475569' }} /> Public {pub}%</span>
                              </div>
                            </>
                          );
                        })()
                      ) : (
                        <div className="text-muted" style={{ fontSize: '12px' }}>Shareholding breakdown unavailable for this symbol.</div>
                      )}
                    </div>

                    <div className="im-panel-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span className="im-section-heading" style={{ marginBottom: 0 }}>Analyst Consensus</span>
                        {consensus.recommendation && (
                          <span className="im-signal-pill bull">{consensus.recommendation}</span>
                        )}
                      </div>
                      {consensus.target_mean ? (
                        <div className="im-consensus-targets mono">
                          <div><span>Low</span><strong>{formatCurrency(consensus.target_low)}{formatTargetUpsideSuffix(consensus.target_low, ltp)}</strong></div>
                          <div><span>Mean Target</span><strong style={{ color: 'var(--accent-cyan)' }}>{formatCurrency(consensus.target_mean)}{formatTargetUpsideSuffix(consensus.target_mean, ltp)}</strong></div>
                          <div><span>High</span><strong style={{ color: 'var(--accent-lime)' }}>{formatCurrency(consensus.target_high)}{formatTargetUpsideSuffix(consensus.target_high, ltp)}</strong></div>
                          <div><span>Analysts</span><strong>{consensus.analyst_count ?? '—'}</strong></div>
                        </div>
                      ) : (
                        <div className="text-muted" style={{ fontSize: '12px' }}>Analyst target estimates unavailable for this symbol.</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 3: LIVE NEWS ── */}
              {activeTab === 'news' && (
                <div className="im-tab-stack">
                  {newsItems.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                      No recent news headlines available for {symbol}.
                    </div>
                  ) : (
                    <div className="im-news-list">
                      {newsItems.map((n, idx) => (
                        <a
                          key={idx}
                          href={n.link || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="im-news-card"
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className="im-news-meta">
                              <span className="im-news-pub">{n.publisher}</span>
                              {n.published_at && <span className="mono">{String(n.published_at).slice(0, 16).replace('T', ' ')}</span>}
                            </div>
                            <div className="im-news-title">{n.title}</div>
                          </div>
                          <ExternalLink size={15} style={{ flexShrink: 0, opacity: 0.65 }} />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 3: NSE RESEARCH DOSSIER & SWOT ── */}
              {activeTab === 'dossier' && (
                <div className="im-tab-stack">
                  {dossierLoading ? (
                    <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--accent-cyan)' }} className="mono">
                      Loading official NSE filings, Delivery %, Macro drivers & SWOT for {symbol}…
                    </div>
                  ) : !dossierData || dossierData.status === 'unavailable' ? (
                    <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                      {dossierData?.message || `NSE Research Dossier unavailable for ${symbol}.`}
                    </div>
                  ) : (
                    <>
                      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                            {[dossierData.macro, dossierData.sector, dossierData.basic_industry].filter(Boolean).join(' · ') || 'NSE Listed Equity'}
                          </div>
                          <div style={{ fontSize: '13px', color: 'var(--text-primary)', lineHeight: 1.45 }}>
                            {dossierData.what_it_does}
                          </div>
                          {dossierData.wiki?.text && (
                            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '6px 0 0', lineHeight: 1.45 }}>
                              {dossierData.wiki.text}
                            </p>
                          )}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span className="section-tag">Market-Lab Grade</span>
                          <div className="mono" style={{ fontSize: '22px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                            {dossierData.total_score !== null && dossierData.total_score !== undefined ? `${dossierData.total_score}/100` : 'N/A'}
                          </div>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            {dossierData.grade || 'Unrated'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '8px' }}>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>NSE Delivery %</div>
                          <div className="mono" style={{ fontSize: '14px', fontWeight: 700 }}>{formatNum(dossierData.delivery_pct, '%')}</div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>P/E vs Sector P/E</div>
                          <div className="mono" style={{ fontSize: '14px', fontWeight: 700 }}>{formatNum(dossierData.pe, 'x')} / {formatNum(dossierData.sector_pe, 'x')}</div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>TTM PAT & YoY</div>
                          <div className="mono" style={{ fontSize: '14px', fontWeight: 700 }}>
                            {formatCrore(dossierData.ttm?.profit_cr)} {dossierData.ttm?.profit_growth_yoy != null ? `(${dossierData.ttm.profit_growth_yoy > 0 ? '+' : ''}${dossierData.ttm.profit_growth_yoy}%)` : ''}
                          </div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Debt / Equity</div>
                          <div className="mono" style={{ fontSize: '14px', fontWeight: 700 }}>{formatNum(dossierData.balance?.de, 'x')}</div>
                        </div>
                      </div>

                      {Array.isArray(dossierData.economy) && dossierData.economy.length > 0 && (
                        <div className="glass-card" style={{ padding: '12px 14px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>
                            Macro Sensitivity Drivers (3M Live)
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {dossierData.economy.map((ec: any, idx: number) => (
                              <span
                                key={idx}
                                className="mono"
                                style={{
                                  fontSize: '11.5px',
                                  padding: '4px 9px',
                                  borderRadius: '6px',
                                  background: ec.push === 1 ? 'rgba(16, 185, 129, 0.14)' : ec.push === -1 ? 'rgba(244, 63, 94, 0.14)' : 'var(--bg-surface)',
                                  border: '1px solid var(--border-color)',
                                  color: ec.push === 1 ? 'var(--profit-green)' : ec.push === -1 ? 'var(--loss-red)' : 'var(--text-secondary)',
                                }}
                                title={ec.why}
                              >
                                {ec.name} {ec.reading?.chg3m != null ? `(${ec.reading.chg3m > 0 ? '+' : ''}${ec.reading.chg3m}%)` : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                        {(['Strengths', 'Weaknesses', 'Opportunities', 'Threats'] as const).map((quad) => (
                          <div key={quad} className="glass-card" style={{ padding: '12px 14px' }}>
                            <div style={{
                              fontSize: '11.5px',
                              fontWeight: 700,
                              marginBottom: '6px',
                              color: quad === 'Strengths' || quad === 'Opportunities' ? 'var(--profit-green)' : 'var(--loss-red)',
                            }}>
                              {quad}
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {(dossierData.swot?.[quad] || []).map((pt: string, i: number) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>

                      {Array.isArray(dossierData.results) && dossierData.results.length > 0 && (
                        <div style={{ overflowX: 'auto' }}>
                          <table className="standard-table">
                            <thead>
                              <tr>
                                <th>Quarter</th>
                                <th>Scope</th>
                                <th>Total Income</th>
                                <th>PBT</th>
                                <th>Net Profit</th>
                                <th>EPS</th>
                              </tr>
                            </thead>
                            <tbody>
                              {dossierData.results.slice().reverse().map((qrow: any, i: number) => (
                                <tr key={i}>
                                  <td className="mono">{qrow.label || qrow.quarter}</td>
                                  <td>{qrow.kind || '—'}</td>
                                  <td className="mono">{formatCrore(qrow.income)}</td>
                                  <td className="mono">{formatCrore(qrow.pbt)}</td>
                                  <td className={`mono ${qrow.profit != null ? getPnlClass(qrow.profit) : ''}`}>{formatCrore(qrow.profit)}</td>
                                  <td className="mono">{formatNum(qrow.eps)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ── TAB 4: MULTIBAGGER SCORECARD ── */}
              {activeTab === 'multibagger' && (
                <div className="im-tab-stack">
                  {mbLoading ? (
                    <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--accent-cyan)' }} className="mono">
                      Computing 80-point Multibagger Scorecard for {symbol}…
                    </div>
                  ) : !mbData ? (
                    <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                      Multibagger scorecard unavailable for {symbol}.
                    </div>
                  ) : (
                    <>
                      <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                        <div>
                          <span className="section-tag">Multibagger Conviction</span>
                          <h3 style={{ fontSize: '17px', fontWeight: 800, margin: '2px 0 0' }}>{mbData.conviction}</h3>
                        </div>
                        <div className="mono" style={{ fontSize: '22px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                          {mbData.score}/80 <span style={{ fontSize: '13px', opacity: 0.75 }}>({mbData.score_pct}%)</span>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                        {mbData.dimensions.map((d) => (
                          <div key={d.key} className="glass-card" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                            <span>{d.label}</span>
                            <strong className="mono">{d.score}/{d.max}</strong>
                          </div>
                        ))}
                      </div>

                      {mbData.red_flags.length === 0 ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#34d399' }}>
                          <CheckCircle2 size={15} /> No major fundamental or technical red flags detected.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {mbData.red_flags.map((rf, idx) => (
                            <div key={idx} style={{ display: 'flex', gap: '8px', fontSize: '12px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.1)' }}>
                              <AlertTriangle size={14} color="#fb7185" />
                              <div><strong>{rf.title}:</strong> {rf.detail}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {mbData.trade_plan.entry_zone && (
                        <div className="glass-card" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '12.5px' }}>
                          <span>Entry Zone: <strong className="mono text-cyan">{formatCurrency(mbData.trade_plan.entry_zone[0])} – {formatCurrency(mbData.trade_plan.entry_zone[1])}</strong></span>
                          <span>Stop Loss: <strong className="mono text-rose">{mbData.trade_plan.stop_loss ? formatCurrency(mbData.trade_plan.stop_loss) : 'N/A'}</strong></span>
                          {mbData.trade_plan.targets.medium_term && (
                            <span>12–18M Target: <strong className="mono text-emerald">{formatCurrency(mbData.trade_plan.targets.medium_term.target)} (+{mbData.trade_plan.targets.medium_term.upside_pct}%)</strong></span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ── TAB 4: SWING INSPECTOR (WAITING FOR TRIGGER & NET-R) ── */}
              {activeTab === 'swing' && (
                <div className="im-tab-stack">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <span className="section-tag">SWING SYSTEM · NET OF STATUTORY &amp; SLIPPAGE DRAG</span>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        5Y NSE daily history audit after <strong>{swingData?.cost_pct_assumed ?? 0.342}%</strong> round-trip costs
                      </div>
                    </div>
                    <select
                      aria-label="Select swing strategy"
                      value={swingStrat}
                      onChange={e => setSwingStrat(e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-color)',
                        fontSize: '12px',
                      }}
                    >
                      <option value="vcp_break">VCP Contraction Breakout</option>
                      <option value="pocket_pivot">Pocket Pivot (O'Neil Volume)</option>
                      <option value="rs_leader">RS(63) Leader Breakout</option>
                      <option value="pullback_20ema">20 EMA Uptrend Pullback</option>
                      <option value="rsi2_dip">RSI(2) Uptrend Snapback</option>
                      <option value="nr7_break">NR7 Volatility Expansion</option>
                    </select>
                  </div>

                  {swingLoading && !swingData ? (
                    <div className="mono" style={{ padding: '32px', textAlign: 'center', color: 'var(--accent-cyan)' }}>
                      Evaluating {symbol} Trigger Readiness &amp; 5Y Net-R Stats...
                    </div>
                  ) : swingData?.status === 'success' ? (
                    <>
                      {/* Setup Readiness & Regime Gate Card */}
                      <div className="glass-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span
                              className={`badge mono ${
                                swingData.setup.state === 'SIGNAL_TRIGGERED'
                                  ? 'badge-success'
                                  : swingData.setup.state === 'SETUP_READY'
                                    ? 'badge-warning'
                                    : 'badge-info'
                              }`}
                              style={{ fontSize: '11px' }}
                            >
                              {swingData.setup.state === 'SIGNAL_TRIGGERED'
                                ? 'SIGNAL TRIGGERED'
                                : swingData.setup.state === 'SETUP_READY'
                                  ? 'SETUP READY · Waiting for Trigger'
                                  : 'WATCH'}
                            </span>
                            <span className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                              Buy above <strong>{formatCurrency(swingData.setup.trigger_price)}</strong>{' '}
                              ({swingData.setup.away_pct > 0 ? `+${swingData.setup.away_pct}% away` : 'At/Above pivot'}) · Vol {swingData.setup.vol_ratio}x (req ≥ {swingData.setup.vol_required}x)
                            </span>
                          </div>
                          <span
                            className="mono"
                            style={{
                              fontSize: '11px',
                              padding: '3px 8px',
                              borderRadius: '5px',
                              fontWeight: 600,
                              color: swingData.market_filter.nifty_above_200ema ? 'var(--profit-green)' : 'var(--accent-amber)',
                              background: swingData.market_filter.nifty_above_200ema
                                ? 'color-mix(in srgb, var(--profit-green) 12%, transparent)'
                                : 'color-mix(in srgb, var(--accent-amber) 14%, transparent)',
                            }}
                          >
                            {swingData.market_filter.label}
                          </span>
                        </div>

                        <div className="mono" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', fontSize: '12px' }}>
                          <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>STOP LOSS</span><strong>{formatCurrency(swingData.setup.stop_loss)}</strong></div>
                          <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>TARGET (2.5R)</span><strong style={{ color: 'var(--profit-green)' }}>{formatCurrency(swingData.setup.target)}{formatTargetUpsideSuffix(swingData.setup.target, swingData.setup.trigger_price || ltp)}</strong></div>
                          <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>RISK : REWARD</span><strong>1 : {swingData.setup.rr_ratio}</strong></div>
                          <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>RS 63D</span><strong style={{ color: swingData.setup.rs63_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>{swingData.setup.rs63_pct >= 0 ? '+' : ''}{swingData.setup.rs63_pct}%</strong></div>
                        </div>
                      </div>

                      {/* Symbol Historical Strategy Audit */}
                      <div className="mono" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px' }}>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>TRADES</span>
                          <div style={{ fontSize: '16px', fontWeight: 800 }}>{swingData.historical_stats.trades}</div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>WIN RATE</span>
                          <div style={{ fontSize: '16px', fontWeight: 800 }}>{swingData.historical_stats.win_rate_pct}%</div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>NET R-MULTIPLE</span>
                          <div style={{ fontSize: '16px', fontWeight: 800, color: swingData.historical_stats.net_r >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                            {swingData.historical_stats.net_r >= 0 ? '+' : ''}{swingData.historical_stats.net_r}R
                          </div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>AVG / TRADE</span>
                          <div style={{ fontSize: '16px', fontWeight: 800 }}>
                            {swingData.historical_stats.avg_r_per_trade >= 0 ? '+' : ''}{swingData.historical_stats.avg_r_per_trade}R
                          </div>
                        </div>
                        <div className="glass-card" style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>AVG HOLD</span>
                          <div style={{ fontSize: '16px', fontWeight: 800 }}>{swingData.historical_stats.avg_hold_days}d</div>
                        </div>
                      </div>

                      {Array.isArray(swingData.recent_trades) && swingData.recent_trades.length > 0 && (
                        <div style={{ overflowX: 'auto' }}>
                          <table className="standard-table">
                            <thead>
                              <tr>
                                <th>Entry Date</th>
                                <th>Exit Date</th>
                                <th className="right-align">Entry</th>
                                <th className="right-align">Exit</th>
                                <th className="right-align">Hold</th>
                                <th className="right-align">Net %</th>
                                <th className="right-align">R-Mult</th>
                              </tr>
                            </thead>
                            <tbody>
                              {swingData.recent_trades.map((tr: any, idx: number) => (
                                <tr key={idx}>
                                  <td className="mono">{tr.entry_date}</td>
                                  <td className="mono">{tr.exit_date}</td>
                                  <td className="mono right-align">{formatCurrency(tr.entry_price)}</td>
                                  <td className="mono right-align">{formatCurrency(tr.exit_price)}</td>
                                  <td className="mono right-align">{tr.hold_days}d</td>
                                  <td className={`mono right-align ${getPnlClass(tr.return_pct)}`}>
                                    {tr.return_pct >= 0 ? '+' : ''}{tr.return_pct}%
                                  </td>
                                  <td className={`mono right-align ${getPnlClass(tr.r_multiple)}`}>
                                    {tr.r_multiple >= 0 ? '+' : ''}{tr.r_multiple}R
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ padding: '20px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      {swingData?.message || `No 5Y Market-Lab daily history available for ${symbol}.`}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 5: DAILY OHLC HISTORY ── */}
              {activeTab === 'history' && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="standard-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Open</th>
                        <th>High</th>
                        <th>Low</th>
                        <th>Close (LTP)</th>
                        <th>Day Chg</th>
                        <th>Volume</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ohlc.slice().reverse().map((row: any, i: number, arr: any[]) => {
                        const prev = arr[i + 1]?.close;
                        const chg = prev && prev > 0 ? ((row.close - prev) / prev) * 100 : null;
                        return (
                          <tr key={i}>
                            <td className="mono" style={{ color: 'var(--accent-cyan)' }}>{row.date}</td>
                            <td className="mono">{formatCurrency(row.open)}</td>
                            <td className="mono" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(row.high)}</td>
                            <td className="mono" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(row.low)}</td>
                            <td className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(row.close)}</td>
                            <td className={`mono ${chg !== null ? getPnlClass(chg) : ''}`}>
                              {chg !== null ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                            </td>
                            <td className="mono" style={{ color: 'var(--text-secondary)' }}>{row.volume.toLocaleString('en-IN')}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
