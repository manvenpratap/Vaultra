import { useState, useEffect } from 'react';
import {
  Gem,
  Search,
  AlertTriangle,
  TrendingUp,
  Briefcase,
  Sparkles,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Target,
} from 'lucide-react';
import {
  fetchMultibaggerAnalysis,
  fetchMultibaggerThemes,
  fetchMultibaggerPortfolioAudit,
  MultibaggerAnalysis,
  IndiaThemeInfo,
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { InstrumentLogo } from '../common/InstrumentLogo';
import { LoadingState } from '../common/StateView';
import './MultibaggerResearchView.css';

type ViewMode = 'deep_dive' | 'portfolio_audit' | 'themes';

const fmtVal = (v: number | null | undefined, suffix = '') =>
  v === null || v === undefined ? 'N/A' : `${v}${suffix}`;

const fmtCr = (v: number | null | undefined) => {
  if (v === null || v === undefined) return 'N/A';
  const cr = v / 1e7;
  if (cr >= 1000) return `₹${(cr / 1000).toFixed(2)}k Cr`;
  return `₹${cr.toFixed(0)} Cr`;
};

export function MultibaggerResearchView() {
  const [mode, setMode] = useState<ViewMode>('deep_dive');
  const [symbolInput, setSymbolInput] = useState('BEL');
  const [analysis, setAnalysis] = useState<MultibaggerAnalysis | null>(null);
  const [loadingDeep, setLoadingDeep] = useState(false);

  const [auditList, setAuditList] = useState<MultibaggerAnalysis[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [themes, setThemes] = useState<IndiaThemeInfo[]>([]);
  const [selectedTheme, setSelectedTheme] = useState<string>('defence_indigenisation');
  const [themeCandidates, setThemeCandidates] = useState<MultibaggerAnalysis[]>([]);
  const [loadingTheme, setLoadingTheme] = useState(false);

  const runDeepDive = async (sym: string, force = false) => {
    const clean = sym.trim().toUpperCase();
    if (!clean) return;
    setLoadingDeep(true);
    try {
      const res = await fetchMultibaggerAnalysis(clean, force);
      setAnalysis(res);
    } finally {
      setLoadingDeep(false);
    }
  };

  const runPortfolioAudit = async () => {
    setLoadingAudit(true);
    try {
      const res = await fetchMultibaggerPortfolioAudit();
      setAuditList(res);
    } finally {
      setLoadingAudit(false);
    }
  };

  const loadThemeScan = async (themeId: string, scan = true) => {
    setSelectedTheme(themeId);
    setLoadingTheme(true);
    try {
      const res = await fetchMultibaggerThemes(themeId, scan);
      if (res.themes.length) setThemes(res.themes);
      setThemeCandidates(res.candidates);
    } finally {
      setLoadingTheme(false);
    }
  };

  useEffect(() => {
    runDeepDive('BEL');
    fetchMultibaggerThemes().then((res) => {
      if (res.themes.length) setThemes(res.themes);
    });
  }, []);

  useEffect(() => {
    if (mode === 'portfolio_audit' && auditList.length === 0 && !loadingAudit) {
      runPortfolioAudit();
    } else if (mode === 'themes' && themeCandidates.length === 0 && !loadingTheme) {
      loadThemeScan(selectedTheme, true);
    }
  }, [mode]);

  const tierClass = (tier: string) =>
    tier === 'STRONG_BUY'
      ? 'tier-strong'
      : tier === 'BUY_ON_DIPS'
        ? 'tier-buy'
        : tier === 'WATCH'
          ? 'tier-watch'
          : 'tier-avoid';

  return (
    <div className="mb-research-container">
      <div className="mb-header-card glass-card">
        <div className="mb-header-top">
          <div className="mb-title-group">
            <Gem size={22} className="text-cyan" />
            <div>
              <h2 className="mb-title">India Multibagger Research</h2>
              <p className="mb-subtitle">
                80-point fundamental, technical, promoter, and India-theme scorecard from live market feeds.
              </p>
            </div>
          </div>

          <div className="mb-mode-pills">
            <button
              type="button"
              className={`mb-mode-pill ${mode === 'deep_dive' ? 'active' : ''}`}
              onClick={() => setMode('deep_dive')}
            >
              <Search size={14} /> Stock Deep Dive
            </button>
            <button
              type="button"
              className={`mb-mode-pill ${mode === 'portfolio_audit' ? 'active' : ''}`}
              onClick={() => setMode('portfolio_audit')}
            >
              <Briefcase size={14} /> My Holdings Audit
            </button>
            <button
              type="button"
              className={`mb-mode-pill ${mode === 'themes' ? 'active' : ''}`}
              onClick={() => setMode('themes')}
            >
              <Sparkles size={14} /> India Themes
            </button>
          </div>
        </div>

        {mode === 'deep_dive' && (
          <form
            className="mb-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              runDeepDive(symbolInput, false);
            }}
          >
            <input
              type="text"
              className="mb-search-input mono"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
              placeholder="Enter NSE symbol (e.g. BEL, CDSL, DIXON, KAYNES, TRENT)"
            />
            <button type="submit" className="btn-primary mb-analyze-btn" disabled={loadingDeep}>
              {loadingDeep ? <RefreshCw size={14} className="spin" /> : <Search size={14} />}
              {loadingDeep ? 'Analyzing…' : 'Analyze Stock'}
            </button>
            <div className="mb-quick-chips">
              {['BEL', 'CDSL', 'DIXON', 'HAL', 'PERSISTENT', 'SRF'].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="mb-quick-chip mono"
                  onClick={() => {
                    setSymbolInput(s);
                    runDeepDive(s);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </form>
        )}
      </div>

      {/* ── MODE 1: STOCK DEEP DIVE ── */}
      {mode === 'deep_dive' && (
        <>
          {loadingDeep && !analysis ? (
            <div className="glass-card" style={{ padding: '40px' }}>
              <LoadingState compact title={`Running 80-point multibagger audit for ${symbolInput}…`} />
            </div>
          ) : analysis ? (
            <div className="mb-deep-grid">
              {/* Top Scorecard Summary */}
              <div className="glass-card mb-scorecard-hero">
                <div className="mb-hero-left">
                  <InstrumentLogo symbol={analysis.symbol} name={analysis.company_name} type="equity" size={40} />
                  <div>
                    <div className="mb-company-row">
                      <h3 className="mb-company-name">{analysis.company_name}</h3>
                      <span className="mb-ticker-pill mono">{analysis.symbol}</span>
                    </div>
                    <div className="mb-meta-row">
                      <span>{analysis.sector}</span>
                      <span>·</span>
                      <span>{analysis.industry}</span>
                      <span>·</span>
                      <span>Mkt Cap: <strong className="mono">{fmtCr(analysis.market_cap)}</strong></span>
                      <span>·</span>
                      <span>CMP: <strong className="mono">{analysis.cmp ? formatCurrency(analysis.cmp) : 'N/A'}</strong></span>
                    </div>
                    {analysis.themes.length > 0 && (
                      <div className="mb-theme-tags">
                        {analysis.themes.map((t) => (
                          <span key={t.id} className="mb-theme-tag">
                            <Sparkles size={11} /> {t.name} ({t.cycle_stage})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className={`mb-score-box ${tierClass(analysis.conviction_tier)}`}>
                  <div className="mb-score-val mono">
                    {analysis.score}<span>/{analysis.max_score}</span>
                  </div>
                  <div className="mb-score-pct mono">{analysis.score_pct}%</div>
                  <div className="mb-conviction-label">{analysis.conviction}</div>
                </div>
              </div>

              {/* 8-Dimension Breakdown */}
              <div className="glass-card mb-panel">
                <h4 className="mb-panel-title"><TrendingUp size={15} /> 8-Dimension Scorecard</h4>
                <div className="mb-dim-list">
                  {analysis.dimensions.map((d) => (
                    <div key={d.key} className="mb-dim-row">
                      <span className="mb-dim-label">{d.label}</span>
                      <div className="mb-dim-bar-track">
                        <div
                          className="mb-dim-bar-fill"
                          style={{ width: `${(d.score / d.max) * 100}%` }}
                        />
                      </div>
                      <span className="mb-dim-score mono">{d.score}/{d.max}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Red-Flag Detector */}
              <div className="glass-card mb-panel">
                <h4 className="mb-panel-title"><ShieldAlert size={15} /> Automated Red-Flag Detector</h4>
                {analysis.red_flags.length === 0 ? (
                  <div className="mb-clean-flags">
                    <CheckCircle2 size={18} className="text-emerald" />
                    <span>No major fundamental or technical red flags detected across available feeds.</span>
                  </div>
                ) : (
                  <div className="mb-flag-list">
                    {analysis.red_flags.map((rf, i) => (
                      <div key={i} className={`mb-flag-item sev-${rf.severity.toLowerCase()}`}>
                        <AlertTriangle size={15} />
                        <div>
                          <strong>{rf.title}</strong>
                          <p>{rf.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Financial Health Snapshot */}
              <div className="glass-card mb-panel">
                <h4 className="mb-panel-title">Financial Health &amp; Valuation</h4>
                <div className="mb-metrics-grid">
                  <div className="mb-metric"><span>Rev CAGR (3Y)</span><strong className="mono">{fmtVal(analysis.financials.rev_cagr_3y, '%')}</strong></div>
                  <div className="mb-metric"><span>PAT CAGR (3Y)</span><strong className="mono">{fmtVal(analysis.financials.pat_cagr_3y, '%')}</strong></div>
                  <div className="mb-metric"><span>ROCE</span><strong className="mono">{fmtVal(analysis.financials.roce_pct, '%')}</strong></div>
                  <div className="mb-metric"><span>ROE</span><strong className="mono">{fmtVal(analysis.financials.roe_pct, '%')}</strong></div>
                  <div className="mb-metric"><span>Op. Margin</span><strong className="mono">{fmtVal(analysis.financials.op_margin_pct, '%')}</strong></div>
                  <div className="mb-metric"><span>Debt / Equity</span><strong className="mono">{fmtVal(analysis.financials.debt_to_equity, 'x')}</strong></div>
                  <div className="mb-metric"><span>OCF / PAT</span><strong className="mono">{fmtVal(analysis.financials.ocf_to_pat, 'x')}</strong></div>
                  <div className="mb-metric"><span>P/E (TTM)</span><strong className="mono">{fmtVal(analysis.financials.pe_ratio, 'x')}</strong></div>
                  <div className="mb-metric"><span>PEG Ratio</span><strong className="mono">{fmtVal(analysis.financials.peg_ratio, 'x')}</strong></div>
                  <div className="mb-metric"><span>EV / EBITDA</span><strong className="mono">{fmtVal(analysis.financials.ev_ebitda, 'x')}</strong></div>
                  <div className="mb-metric"><span>Promoter / Insider</span><strong className="mono">{fmtVal(analysis.shareholding.promoter_pct, '%')}</strong></div>
                  <div className="mb-metric"><span>Institutional</span><strong className="mono">{fmtVal(analysis.shareholding.institutional_pct, '%')}</strong></div>
                </div>
              </div>

              {/* Technical Setup & Entry/Target Plan */}
              <div className="glass-card mb-panel">
                <h4 className="mb-panel-title"><Target size={15} /> Technical Setup &amp; Entry Plan</h4>
                <div className="mb-metrics-grid" style={{ marginBottom: '14px' }}>
                  <div className="mb-metric"><span>50 DMA</span><strong className="mono">{analysis.technicals.sma_50 ? formatCurrency(analysis.technicals.sma_50) : 'N/A'}</strong></div>
                  <div className="mb-metric"><span>200 DMA</span><strong className="mono">{analysis.technicals.sma_200 ? formatCurrency(analysis.technicals.sma_200) : 'N/A'}</strong></div>
                  <div className="mb-metric"><span>14D RSI</span><strong className="mono">{fmtVal(analysis.technicals.rsi_14)}</strong></div>
                  <div className="mb-metric"><span>6M RS vs Nifty</span><strong className="mono">{fmtVal(analysis.technicals.rs_6m_vs_nifty, '%')}</strong></div>
                </div>

                {analysis.trade_plan.entry_zone && (
                  <div className="mb-targets-table">
                    <div className="mb-target-row">
                      <span>Ideal Entry Zone</span>
                      <strong className="mono text-cyan">
                        {formatCurrency(analysis.trade_plan.entry_zone[0])} – {formatCurrency(analysis.trade_plan.entry_zone[1])}
                      </strong>
                    </div>
                    <div className="mb-target-row">
                      <span>Swing-Low Stop Loss</span>
                      <strong className="mono text-rose">
                        {analysis.trade_plan.stop_loss ? formatCurrency(analysis.trade_plan.stop_loss) : 'N/A'}
                      </strong>
                    </div>
                    {(['short_term', 'medium_term', 'long_term'] as const).map((k) => {
                      const t = analysis.trade_plan.targets[k];
                      if (!t) return null;
                      return (
                        <div key={k} className="mb-target-row">
                          <span>Target ({t.horizon})</span>
                          <strong className="mono text-emerald">
                            {formatCurrency(t.target)} (+{t.upside_pct}%)
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mb-disclaimer">
                <AlertTriangle size={14} />
                <span>{analysis.disclaimer}</span>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* ── MODE 2: PORTFOLIO HOLDINGS AUDIT ── */}
      {mode === 'portfolio_audit' && (
        <div className="glass-card mb-panel">
          <div className="mb-panel-head-row">
            <h4 className="mb-panel-title"><Briefcase size={15} /> Connected Holdings Multibagger Audit</h4>
            <button type="button" className="btn-secondary" onClick={runPortfolioAudit} disabled={loadingAudit}>
              <RefreshCw size={13} className={loadingAudit ? 'spin' : ''} /> Refresh Audit
            </button>
          </div>
          {loadingAudit ? (
            <LoadingState compact title="Auditing your connected equity holdings…" />
          ) : auditList.length === 0 ? (
            <p className="text-muted" style={{ fontSize: '13px' }}>No connected equity holdings found to audit.</p>
          ) : (
            <div className="mb-table-wrap">
              <table className="mb-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th>CMP</th>
                    <th>Score (/80)</th>
                    <th>Conviction</th>
                    <th>ROCE</th>
                    <th>P/E</th>
                    <th>Red Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {auditList.map((row) => (
                    <tr
                      key={row.symbol}
                      className="mb-clickable-row"
                      onClick={() => {
                        setSymbolInput(row.symbol);
                        setAnalysis(row);
                        setMode('deep_dive');
                      }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={22} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.sector}</div>
                          </div>
                        </div>
                      </td>
                      <td className="mono">{row.cmp ? formatCurrency(row.cmp) : 'N/A'}</td>
                      <td className="mono"><strong>{row.score}</strong>/80 ({row.score_pct}%)</td>
                      <td><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{row.conviction_tier.replace(/_/g, ' ')}</span></td>
                      <td className="mono">{fmtVal(row.financials.roce_pct, '%')}</td>
                      <td className="mono">{fmtVal(row.financials.pe_ratio, 'x')}</td>
                      <td className="mono">{row.red_flags.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── MODE 3: INDIA THEMES SCREENER ── */}
      {mode === 'themes' && (
        <div className="glass-card mb-panel">
          <h4 className="mb-panel-title"><Sparkles size={15} /> India Structural Themes</h4>
          <div className="mb-theme-selector">
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`mb-theme-btn ${selectedTheme === t.id ? 'active' : ''}`}
                onClick={() => loadThemeScan(t.id, true)}
              >
                <strong>{t.name}</strong>
                <span>{t.cycle_stage}</span>
              </button>
            ))}
          </div>
          {loadingTheme ? (
            <LoadingState compact title="Scoring theme leaders from live NSE data…" />
          ) : (
            <div className="mb-table-wrap">
              <table className="mb-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th>CMP</th>
                    <th>Score (/80)</th>
                    <th>Conviction</th>
                    <th>Rev 3Y CAGR</th>
                    <th>ROCE</th>
                    <th>6M RS vs Nifty</th>
                  </tr>
                </thead>
                <tbody>
                  {themeCandidates.map((row) => (
                    <tr
                      key={row.symbol}
                      className="mb-clickable-row"
                      onClick={() => {
                        setSymbolInput(row.symbol);
                        setAnalysis(row);
                        setMode('deep_dive');
                      }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={22} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.company_name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="mono">{row.cmp ? formatCurrency(row.cmp) : 'N/A'}</td>
                      <td className="mono"><strong>{row.score}</strong>/80 ({row.score_pct}%)</td>
                      <td><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{row.conviction_tier.replace(/_/g, ' ')}</span></td>
                      <td className="mono">{fmtVal(row.financials.rev_cagr_3y, '%')}</td>
                      <td className="mono">{fmtVal(row.financials.roce_pct, '%')}</td>
                      <td className="mono">{fmtVal(row.technicals.rs_6m_vs_nifty, '%')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
