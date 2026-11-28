import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { fetchInstrumentAnalytics, fetchMultibaggerAnalysis, MultibaggerAnalysis } from '../../utils/api';
import { formatCurrency, getPnlClass } from '../../utils/formatters';
import { X, TrendingUp, BarChart2, Zap, Activity, Info, Gem, AlertTriangle, CheckCircle2 } from 'lucide-react';
import './InstrumentDetailsModal.css';

interface InstrumentDetailsModalProps {
  symbol: string | null;
  onClose: () => void;
  onQuickTrade?: (symbol: string) => void;
}

export function InstrumentDetailsModal({ symbol, onClose, onQuickTrade }: InstrumentDetailsModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'technicals' | 'fundamentals' | 'history' | 'multibagger'>('technicals');
  const [mbData, setMbData] = useState<MultibaggerAnalysis | null>(null);
  const [mbLoading, setMbLoading] = useState<boolean>(false);

  useEffect(() => {
    setMbData(null);
  }, [symbol]);

  useEffect(() => {
    if (!symbol || activeTab !== 'multibagger' || mbData || mbLoading) return;
    setMbLoading(true);
    fetchMultibaggerAnalysis(symbol)
      .then(setMbData)
      .catch(() => {})
      .finally(() => setMbLoading(false));
  }, [symbol, activeTab, mbData, mbLoading]);

  useEffect(() => {
    if (!symbol) return;
    setLoading(true);
    setError(null);
    fetchInstrumentAnalytics(symbol)
      .then(res => {
        if (!res) throw new Error(`Could not fetch analytics for ${symbol}`);
        setData(res);
      })
      .catch(err => {
        console.error('Instrument analytics error:', err);
        setError(err.message || 'Failed to load instrument data');
      })
      .finally(() => setLoading(false));
  }, [symbol]);

  // Lock background body scroll while modal is mounted
  useEffect(() => {
    if (!symbol) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [symbol]);

  // Close on ESC keypress
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!symbol) return null;

  const technicals = data?.technicals || {};
  const fundamentals = data?.fundamentals || {};
  const ohlc = data?.ohlc_history || [];

  // Calculate 52W position percentage
  const low52 = fundamentals.fifty_two_low || technicals.day_low || 1;
  const high52 = fundamentals.fifty_two_high || technicals.day_high || 1;
  const ltp = technicals.ltp || 0;
  const pos52Pct = high52 > low52 ? Math.max(0, Math.min(100, ((ltp - low52) / (high52 - low52)) * 100)) : 50;

  // Simple SVG Sparkline points calculation
  const sparklinePoints = ohlc.length > 1 ? (() => {
    const closes = ohlc.map((d: any) => d.close);
    const minC = Math.min(...closes);
    const maxC = Math.max(...closes);
    const range = maxC - minC || 1;
    const width = 760;
    const height = 120;
    return closes.map((val: number, i: number) => {
      const x = (i / (closes.length - 1)) * width;
      const y = height - ((val - minC) / range) * (height - 20) - 10;
      return `${x},${y}`;
    }).join(' ');
  })() : '';

  const modalContent = (
    <div className="instrument-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="instrument-modal-content" onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="instrument-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <span className="badge badge-success" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>NSE LISTED</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{data?.clean_symbol || symbol}</span>
            </div>
            <h2 style={{ fontSize: '24px', fontWeight: '800', margin: '2px 0', color: 'var(--text-primary)' }}>
              {symbol}
            </h2>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {data?.company_name || 'NSE Instrument Analytics'} • <strong style={{ color: 'var(--accent-amber)' }}>{data?.sector || 'NSE'}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {technicals.ltp !== undefined && (
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {formatCurrency(technicals.ltp)}
                </div>
                <div className={`mono ${getPnlClass(technicals.change_pct)}`} style={{ fontSize: '13px', fontWeight: '700' }}>
                  {technicals.change_pct >= 0 ? '+' : ''}{technicals.change_pct}%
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
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px' }}
              >
                <Zap size={16} /> Quick Trade
              </button>
            )}

            <button 
              onClick={onClose}
              aria-label="Close modal"
              style={{ background: 'var(--border-subtle)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', borderRadius: '50%', width: '36px', height: '36px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X size={20} />
            </button>

          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div style={{ display: 'flex', gap: '12px', padding: '12px 24px 0 24px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <button
            className={activeTab === 'technicals' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('technicals')}
            style={{ padding: '8px 16px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Activity size={15} /> Technical Analysis
          </button>
          <button
            className={activeTab === 'fundamentals' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('fundamentals')}
            style={{ padding: '8px 16px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <BarChart2 size={15} /> Fundamental Valuation
          </button>
          <button
            className={activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('history')}
            style={{ padding: '8px 16px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <TrendingUp size={15} /> Daily OHLC History ({ohlc.length})
          </button>
          <button
            className={activeTab === 'multibagger' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('multibagger')}
            style={{ padding: '8px 16px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Gem size={15} /> Multibagger Score
          </button>
        </div>

        {/* Modal Body Content */}
        <div className="instrument-modal-body">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--accent-cyan)' }} className="mono">
              <div className="pulse-glow" style={{ fontSize: '16px', fontWeight: '700' }}>
                Fetching Live Fundamental & Technical Data from NSE for {symbol}...
              </div>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--accent-rose)' }}>
              <Info size={32} style={{ marginBottom: '12px' }} />
              <div>{error}</div>
            </div>
          ) : (
            <>
              {/* TAB 1: TECHNICAL ANALYSIS */}
              {activeTab === 'technicals' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Sentiment Badge */}
                  <div className={`glass-card stat-card-${technicals.sentiment_class || 'cyan'}`} style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span className="section-tag">Technical Sentiment</span>

                      <h3 style={{ fontSize: '16px', fontWeight: '800', margin: '2px 0 0 0' }}>
                        {technicals.sentiment || 'NEUTRAL'}
                      </h3>
                    </div>
                    <div className="mono" style={{ fontSize: '13px', display: 'flex', gap: '16px' }}>
                      <span>RSI (14): <strong style={{ color: 'var(--accent-cyan)' }}>{technicals.rsi_14 || '-'}</strong></span>
                      <span>SMA (20): <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(technicals.sma_20)}</strong></span>
                      <span>SMA (50): <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(technicals.sma_50)}</strong></span>
                    </div>
                  </div>

                  {/* 52-Week Price Range Slider Bar */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                      <span>52W Low: <strong className="mono" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(low52)}</strong></span>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>52-WEEK RANGE</span>
                      <span>52W High: <strong className="mono" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(high52)}</strong></span>
                    </div>
                    <div className="range-bar-container">
                      <div className="range-bar-fill" style={{ width: `${pos52Pct}%` }}></div>
                      <div className="range-bar-marker" style={{ left: `${pos52Pct}%` }} title={`LTP: ₹${ltp}`}></div>
                    </div>
                  </div>

                  {/* Dynamic Price Sparkline Chart */}
                  {sparklinePoints && (
                    <div className="sparkline-container">
                      <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '12px', display: 'flex', justifyContent: 'space-between' }}>
                        <span>3-MONTH PRICE TRAJECTORY</span>
                        <span className="mono" style={{ color: 'var(--accent-cyan)' }}>30 TRADING DAYS</span>
                      </div>
                      <svg width="100%" height="120" viewBox="0 0 760 120" style={{ overflow: 'visible' }}>
                        <defs>
                          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        <polyline
                          fill="none"
                          stroke="var(--accent-cyan)"
                          strokeWidth="2.5"
                          points={sparklinePoints}
                        />
                      </svg>
                    </div>
                  )}

                  {/* Technical Pivots & Moving Averages Grid */}
                  <div className="grid grid-cols-4">
                    <div className="metric-box">
                      <div className="metric-label">Pivot Point (P)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-amber)' }}>{formatCurrency(technicals.pivot)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Resistance 1 (R1)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(technicals.resistance_r1)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Support 1 (S1)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(technicals.support_s1)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">EMA 20</div>
                      <div className="metric-value">{formatCurrency(technicals.ema_20)}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: FUNDAMENTAL VALUATION */}
              {activeTab === 'fundamentals' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div className="grid grid-cols-3">
                    <div className="metric-box">
                      <div className="metric-label">Market Cap (₹ Cr)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-cyan)' }}>
                        {fundamentals.market_cap_cr ? `₹${fundamentals.market_cap_cr.toLocaleString('en-IN')} Cr` : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">P/E Ratio (TTM)</div>
                      <div className="metric-value" style={{ color: 'var(--accent-amber)' }}>
                        {fundamentals.pe_ratio ? fundamentals.pe_ratio : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Forward P/E</div>
                      <div className="metric-value">
                        {fundamentals.forward_pe ? fundamentals.forward_pe : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Price-to-Book (P/B)</div>
                      <div className="metric-value">
                        {fundamentals.pb_ratio ? fundamentals.pb_ratio : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Dividend Yield %</div>
                      <div className="metric-value" style={{ color: 'var(--accent-lime)' }}>
                        {fundamentals.dividend_yield_pct !== null ? `${fundamentals.dividend_yield_pct}%` : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Debt-to-Equity</div>
                      <div className="metric-value">
                        {fundamentals.debt_to_equity !== null ? fundamentals.debt_to_equity : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">EPS (TTM)</div>
                      <div className="metric-value">
                        {fundamentals.eps ? formatCurrency(fundamentals.eps) : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Book Value</div>
                      <div className="metric-value">
                        {fundamentals.book_value ? formatCurrency(fundamentals.book_value) : 'N/A'}
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-label">Industry Classification</div>
                      <div className="metric-value" style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        {data?.industry || 'NSE Equity'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: DAILY OHLC HISTORY */}
              {activeTab === 'history' && (
                <div>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Open</th>
                        <th>High</th>
                        <th>Low</th>
                        <th>Close (LTP)</th>
                        <th>Volume</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ohlc.slice().reverse().map((row: any, i: number) => (
                        <tr key={i}>
                          <td className="mono" style={{ color: 'var(--accent-cyan)' }}>{row.date}</td>
                          <td className="mono">{formatCurrency(row.open)}</td>
                          <td className="mono" style={{ color: 'var(--accent-lime)' }}>{formatCurrency(row.high)}</td>
                          <td className="mono" style={{ color: 'var(--accent-rose)' }}>{formatCurrency(row.low)}</td>
                          <td className="mono" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(row.close)}</td>
                          <td className="mono" style={{ color: 'var(--text-secondary)' }}>{row.volume.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 4: MULTIBAGGER SCORECARD */}
              {activeTab === 'multibagger' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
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
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
