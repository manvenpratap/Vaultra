import { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import {
  Gem,
  Search,
  AlertTriangle,
  TrendingUp,
  Briefcase,
  Layers,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Target,
  Activity,
  BookmarkCheck,
} from 'lucide-react';
import {
  fetchMultibaggerAnalysis,
  fetchMultibaggerThemes,
  fetchMultibaggerPortfolioAudit,
  fetchMultibaggerWatchlistAudit,
  fetchWatchlists,
  startMultibaggerMarketScan,
  fetchMultibaggerMarketScanStatus,
  fetchMultibaggerMarketScanResults,
  cancelMultibaggerMarketScan,
  MultibaggerAnalysis,
  IndiaThemeInfo,
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { InstrumentLogo } from '../common/InstrumentLogo';
import { LoadingState } from '../common/StateView';
import './MultibaggerResearchView.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

type ViewMode = 'deep_dive' | 'market_scan' | 'portfolio_audit' | 'watchlist_audit' | 'themes';

const fmtVal = (v: number | null | undefined, suffix = '') => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return 'N/A';
  const decimals = suffix === 'x' ? 2 : 1;
  return `${Number(v).toFixed(decimals)}${suffix}`;
};

const fmtCr = (v: number | null | undefined) => {
  if (v === null || v === undefined) return 'N/A';
  const cr = v / 1e7;
  if (cr >= 1000) return `₹${(cr / 1000).toFixed(2)}k Cr`;
  return `₹${cr.toFixed(0)} Cr`;
};

interface RawTrajectoryRow {
  year?: string | number;
  fy?: string | number;
  period?: string | number;
  date?: string;
  label?: string;
  revenue?: number | null;
  rev?: number | null;
  sales?: number | null;
  total_revenue?: number | null;
  pat?: number | null;
  net_income?: number | null;
  net_profit?: number | null;
  profit_after_tax?: number | null;
  roce_pct?: number | null;
  roce?: number | null;
  debt_to_equity?: number | null;
  de_ratio?: number | null;
  d_e?: number | null;
}

interface TrajectoryPoint {
  label: string;
  revenue: number | null;
  pat: number | null;
  roce_pct: number | null;
  debt_to_equity: number | null;
}

type MultibaggerAnalysisWithHistory = MultibaggerAnalysis & {
  financial_history?: RawTrajectoryRow[];
  annual_financials?: RawTrajectoryRow[];
  history?: RawTrajectoryRow[];
};

const pickNum = (...vals: Array<number | null | undefined>): number | null => {
  for (const v of vals) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
};

function extractTrajectoryPoints(analysis: MultibaggerAnalysis): TrajectoryPoint[] {
  const ext = analysis as MultibaggerAnalysisWithHistory;
  const finObj = analysis.financials as unknown as Record<string, unknown> | undefined;
  const rawList =
    ext.financial_history ??
    ext.annual_financials ??
    ext.history ??
    (Array.isArray(finObj?.history) ? (finObj.history as RawTrajectoryRow[]) : undefined) ??
    (Array.isArray(finObj?.series) ? (finObj.series as RawTrajectoryRow[]) : undefined);

  if (!Array.isArray(rawList) || rawList.length === 0) return [];

  return rawList
    .slice(-5)
    .map((row, idx) => {
      const rawLabel = row.fy ?? row.year ?? row.period ?? row.label ?? row.date;
      const label = rawLabel !== undefined && rawLabel !== null && String(rawLabel).trim() !== ''
        ? String(rawLabel)
        : `Y${idx + 1}`;
      return {
        label,
        revenue: pickNum(row.revenue, row.total_revenue, row.sales, row.rev),
        pat: pickNum(row.pat, row.profit_after_tax, row.net_profit, row.net_income),
        roce_pct: pickNum(row.roce_pct, row.roce),
        debt_to_equity: pickNum(row.debt_to_equity, row.de_ratio, row.d_e),
      };
    })
    .filter(
      (pt) =>
        pt.revenue !== null ||
        pt.pat !== null ||
        pt.roce_pct !== null ||
        pt.debt_to_equity !== null,
    );
}

interface SmallMultipleMetricConfig {
  key: 'revenue' | 'pat' | 'roce_pct' | 'debt_to_equity';
  title: string;
  color: string;
  format: (v: number | null) => string;
}

const TRAJECTORY_METRICS: SmallMultipleMetricConfig[] = [
  { key: 'revenue', title: 'Revenue', color: 'var(--accent-cyan, #38bdf8)', format: (v) => fmtCr(v) },
  { key: 'pat', title: 'PAT', color: 'var(--profit-green, #10b981)', format: (v) => fmtCr(v) },
  { key: 'roce_pct', title: 'ROCE %', color: 'var(--accent-amber, #f59e0b)', format: (v) => (v === null ? 'N/A' : `${v.toFixed(1)}%`) },
  { key: 'debt_to_equity', title: 'Debt / Equity', color: 'var(--accent-rose, #f43f5e)', format: (v) => (v === null ? 'N/A' : `${v.toFixed(2)}x`) },
];

const SM_WIDTH = 280;
const SM_HEIGHT = 116;
const SM_MARGIN = { top: 10, right: 12, bottom: 22, left: 12 };

function FinancialTrajectorySmallMultiples({ analysis }: { analysis: MultibaggerAnalysis }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const points = useMemo(() => extractTrajectoryPoints(analysis), [analysis]);

  const hasEnoughPoints = points.length >= 2;
  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < points.length
      ? hoveredIdx
      : points.length > 0
        ? points.length - 1
        : null;

  return (
    <div className="glass-card mb-panel mb-trajectory-panel">
      <div className="mb-panel-head-row" style={{ marginBottom: '12px' }}>
        <h4
          className="mb-panel-title"
          style={{ margin: 0 }}
          data-tooltip="Synchronized 5-year annual trajectories for Revenue, PAT, ROCE%, and Debt/Equity from live fundamental feeds."
        >
          <Activity size={15} /> 5Y Financial Trajectory (Small Multiples)
        </h4>
        {hasEnoughPoints && activeIdx !== null && (
          <span className="mb-trajectory-period mono">
            {hoveredIdx !== null ? 'Inspecting: ' : 'Latest: '}
            <strong>{points[activeIdx].label}</strong>
          </span>
        )}
      </div>

      {!hasEnoughPoints ? (
        <div className="mb-trajectory-empty">
          <AlertTriangle size={16} className="text-muted" />
          <div>
            <strong>5Y historical annual series unavailable for {analysis.symbol}</strong>
            <p>
              The live fundamental feed currently provides point-in-time snapshot ratios (3Y Rev CAGR{' '}
              <span className="mono">{fmtVal(analysis.financials.rev_cagr_3y, '%')}</span>, 3Y PAT CAGR{' '}
              <span className="mono">{fmtVal(analysis.financials.pat_cagr_3y, '%')}</span>, ROCE{' '}
              <span className="mono">{fmtVal(analysis.financials.roce_pct, '%')}</span>, D/E{' '}
              <span className="mono">{fmtVal(analysis.financials.debt_to_equity, 'x')}</span>) without a
              multi-year annual time series.
            </p>
          </div>
        </div>
      ) : (
        <div className="mb-small-multiples-grid">
          {TRAJECTORY_METRICS.map((metric) => {
            const validPairs = points
              .map((pt, idx) => ({ idx, label: pt.label, val: pt[metric.key] }))
              .filter((d): d is { idx: number; label: string; val: number } => d.val !== null);

            const xScale = d3
              .scalePoint<number>()
              .domain(points.map((_, i) => i))
              .range([SM_MARGIN.left, SM_WIDTH - SM_MARGIN.right])
              .padding(0.15);

            const vals = validPairs.map((d) => d.val);
            const minVal = vals.length ? Math.min(0, d3.min(vals) ?? 0) : 0;
            const maxVal = vals.length ? (d3.max(vals) ?? 1) : 1;
            const pad = (maxVal - minVal) * 0.14 || 1;
            const yScale = d3
              .scaleLinear()
              .domain([minVal === 0 ? 0 : minVal - pad * 0.5, maxVal + pad])
              .range([SM_HEIGHT - SM_MARGIN.bottom, SM_MARGIN.top]);

            const lineGen = d3
              .line<{ idx: number; val: number }>()
              .x((d) => xScale(d.idx) ?? SM_MARGIN.left)
              .y((d) => yScale(d.val))
              .curve(d3.curveMonotoneX);

            const areaGen = d3
              .area<{ idx: number; val: number }>()
              .x((d) => xScale(d.idx) ?? SM_MARGIN.left)
              .y0(SM_HEIGHT - SM_MARGIN.bottom)
              .y1((d) => yScale(d.val))
              .curve(d3.curveMonotoneX);

            const linePath = validPairs.length >= 2 ? (lineGen(validPairs) ?? '') : '';
            const areaPath = validPairs.length >= 2 ? (areaGen(validPairs) ?? '') : '';
            const gradId = `mb-traj-grad-${analysis.symbol}-${metric.key}`;

            const activeVal = activeIdx !== null ? points[activeIdx][metric.key] : null;
            const hoverX = hoveredIdx !== null ? xScale(hoveredIdx) : undefined;
            const hoverY = hoveredIdx !== null && activeVal !== null ? yScale(activeVal) : undefined;

            const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const svgX = ((e.clientX - rect.left) / rect.width) * SM_WIDTH;
              let bestIdx = 0;
              let bestDist = Infinity;
              points.forEach((_, i) => {
                const px = xScale(i) ?? 0;
                const dist = Math.abs(svgX - px);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestIdx = i;
                }
              });
              setHoveredIdx(bestIdx);
            };

            return (
              <div key={metric.key} className="mb-sm-card">
                <div className="mb-sm-header">
                  <span className="mb-sm-title">{metric.title}</span>
                  <strong className="mb-sm-readout mono" style={{ color: metric.color }}>
                    {metric.format(activeVal)}
                  </strong>
                </div>

                {validPairs.length < 2 ? (
                  <div className="mb-sm-nodata">Series unavailable</div>
                ) : (
                  <svg
                    viewBox={`0 0 ${SM_WIDTH} ${SM_HEIGHT}`}
                    className="mb-sm-svg"
                    role="img"
                    aria-label={`${metric.title} 5-year trajectory`}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <defs>
                      <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={metric.color} stopOpacity={0.28} />
                        <stop offset="100%" stopColor={metric.color} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>

                    <line
                      x1={SM_MARGIN.left}
                      x2={SM_WIDTH - SM_MARGIN.right}
                      y1={SM_HEIGHT - SM_MARGIN.bottom}
                      y2={SM_HEIGHT - SM_MARGIN.bottom}
                      className="mb-sm-baseline"
                    />

                    <path d={areaPath} fill={`url(#${gradId})`} />
                    <path d={linePath} fill="none" stroke={metric.color} strokeWidth={2} />

                    {validPairs.map((d) => (
                      <circle
                        key={d.idx}
                        cx={xScale(d.idx)}
                        cy={yScale(d.val)}
                        r={hoveredIdx === d.idx ? 4 : 2.5}
                        fill={metric.color}
                        className="mb-sm-dot"
                      />
                    ))}

                    {hoverX !== undefined && (
                      <line
                        x1={hoverX}
                        x2={hoverX}
                        y1={SM_MARGIN.top}
                        y2={SM_HEIGHT - SM_MARGIN.bottom}
                        className="mb-sm-crosshair"
                      />
                    )}

                    {hoverX !== undefined && hoverY !== undefined && (
                      <circle
                        cx={hoverX}
                        cy={hoverY}
                        r={5}
                        fill="var(--bg-surface, #0f172a)"
                        stroke={metric.color}
                        strokeWidth={2}
                      />
                    )}

                    {points.map((pt, i) => (
                      <text
                        key={`${pt.label}-${i}`}
                        x={xScale(i)}
                        y={SM_HEIGHT - 5}
                        textAnchor="middle"
                        className={`mb-sm-xlabel ${hoveredIdx === i ? 'active' : ''}`}
                      >
                        {pt.label}
                      </text>
                    ))}
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MultibaggerResearchView() {
  const [mode, setMode] = useState<ViewMode>('deep_dive');
  const [symbolInput, setSymbolInput] = useState('BEL');
  const [analysis, setAnalysis] = useState<MultibaggerAnalysis | null>(null);
  const [loadingDeep, setLoadingDeep] = useState(false);

  const [auditList, setAuditList] = useState<MultibaggerAnalysis[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [watchlistsMeta, setWatchlistsMeta] = useState<any[]>([]);
  const [selectedWatchlistId, setSelectedWatchlistId] = useState<string>('ALL_CUSTOM');
  const [watchlistAuditList, setWatchlistAuditList] = useState<MultibaggerAnalysis[]>([]);
  const [loadingWatchlistAudit, setLoadingWatchlistAudit] = useState(false);

  const [themes, setThemes] = useState<IndiaThemeInfo[]>([]);
  const [selectedTheme, setSelectedTheme] = useState<string>('defence_indigenisation');
  const [themeCandidates, setThemeCandidates] = useState<MultibaggerAnalysis[]>([]);
  const [loadingTheme, setLoadingTheme] = useState(false);

  // Market-Span Scan State
  const [scanScope, setScanScope] = useState<'ALL_500' | 'ABOVE_200DMA'>('ALL_500');
  const [scanMaxSymbols, setScanMaxSymbols] = useState<number>(50);
  const [scanStatus, setScanStatus] = useState<any>(null);
  const [scanResults, setScanResults] = useState<any[]>([]);
  const [scanTierCounts, setScanTierCounts] = useState<Record<string, number>>({});
  const [scanFilters, setScanFilters] = useState({
    min_score: 40,
    cap_10x_only: true,
    above_200dma: false,
    tier: 'ALL',
  });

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

  const runWatchlistAudit = async (wlId = selectedWatchlistId) => {
    setLoadingWatchlistAudit(true);
    try {
      const res = await fetchMultibaggerWatchlistAudit(wlId);
      setWatchlistAuditList(res);
    } finally {
      setLoadingWatchlistAudit(false);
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
    fetchWatchlists().then((res) => {
      const nonIndices = (res?.watchlists || []).filter((w: any) => w.category !== 'indices');
      setWatchlistsMeta(nonIndices);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode === 'portfolio_audit' && auditList.length === 0 && !loadingAudit) {
      runPortfolioAudit();
    } else if (mode === 'watchlist_audit' && watchlistAuditList.length === 0 && !loadingWatchlistAudit) {
      runWatchlistAudit(selectedWatchlistId);
    } else if (mode === 'themes' && themeCandidates.length === 0 && !loadingTheme) {
      loadThemeScan(selectedTheme, true);
    }
  }, [mode]);

  const loadMarketScanResults = async (filters = scanFilters) => {
    const res = await fetchMultibaggerMarketScanResults(filters);
    if (res) {
      setScanResults(Array.isArray(res.results) ? res.results : []);
      setScanTierCounts(res.tier_counts || {});
    }
  };

  const handleStartMarketScan = async () => {
    const st = await startMultibaggerMarketScan({ scope: scanScope, max_symbols: scanMaxSymbols });
    if (st) setScanStatus(st);
  };

  useEffect(() => {
    if (scanStatus?.status !== 'running') return;
    const t = window.setInterval(async () => {
      const st = await fetchMultibaggerMarketScanStatus();
      if (st) {
        setScanStatus(st);
        if (st.status !== 'running') {
          await loadMarketScanResults();
        }
      }
    }, 1500);
    return () => window.clearInterval(t);
  }, [scanStatus?.status]);

  useEffect(() => {
    if (mode === 'market_scan') {
      fetchMultibaggerMarketScanStatus().then((st) => {
        if (st) setScanStatus(st);
      }).catch(() => {});
      loadMarketScanResults();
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
              data-testid="mb-tab-market-scan"
              className={`mb-mode-pill ${mode === 'market_scan' ? 'active' : ''}`}
              onClick={() => setMode('market_scan')}
            >
              <Activity size={14} /> Market Span Scan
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
              data-testid="mb-tab-watchlist"
              className={`mb-mode-pill ${mode === 'watchlist_audit' ? 'active' : ''}`}
              onClick={() => setMode('watchlist_audit')}
            >
              <BookmarkCheck size={14} /> Watchlist Scan
            </button>
            <button
              type="button"
              className={`mb-mode-pill ${mode === 'themes' ? 'active' : ''}`}
              onClick={() => setMode('themes')}
            >
              <Layers size={14} /> India Themes
            </button>
            <SectionHelpButton guideKey="labMultibagger" title="Multibagger 8-Dimension Guide" />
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
                            <Layers size={11} /> {t.name} ({t.cycle_stage})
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

              {/* Technical Setup & Entry/Target Plan (Paired Side-by-Side with Financial Health) */}
              <div className="glass-card mb-panel">
                <h4 className="mb-panel-title"><Target size={15} /> Technical Setup &amp; Entry Plan</h4>
                <div className="mb-metrics-grid-4" style={{ marginBottom: '14px' }}>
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
                            {formatCurrency(t.target)} (+{Number(t.upside_pct).toFixed(1)}%)
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <FinancialTrajectorySmallMultiples analysis={analysis} />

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
              <table className="mb-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="right-align">CMP</th>
                    <th className="right-align">Score (/80)</th>
                    <th>Conviction</th>
                    <th className="right-align">ROCE</th>
                    <th className="right-align">P/E</th>
                    <th className="right-align">Red Flags</th>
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={24} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.sector}</div>
                          </div>
                        </div>
                      </td>
                      <td className="right-align mono" data-label="CMP">{row.cmp ? formatCurrency(row.cmp) : 'N/A'}</td>
                      <td className="right-align mono" data-label="Score (/80)">
                        <span className="mb-score-cell">
                          <span className="mb-score-track">
                            <span
                              className="mb-score-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, row.score_pct))}%`,
                                background: row.score_pct >= 70 ? 'var(--profit-green)' : row.score_pct >= 50 ? 'var(--accent-cyan)' : 'var(--accent-amber)',
                              }}
                            />
                          </span>
                          <span><strong>{row.score}</strong>/80 ({Number(row.score_pct).toFixed(0)}%)</span>
                        </span>
                      </td>
                      <td data-label="Conviction"><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{row.conviction_tier.replace(/_/g, ' ')}</span></td>
                      <td className="right-align mono" data-label="ROCE">{fmtVal(row.financials.roce_pct, '%')}</td>
                      <td className="right-align mono" data-label="P/E">{fmtVal(row.financials.pe_ratio, 'x')}</td>
                      <td className="right-align mono" data-label="Red Flags">
                        <span className={`mb-flag-pill ${row.red_flags.length === 0 ? 'clean' : 'warn'}`}>
                          {row.red_flags.length === 0 ? '0 Clean' : `${row.red_flags.length} Flag${row.red_flags.length > 1 ? 's' : ''}`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── MODE 2B: WATCHLIST MULTIBAGGER SCAN ── */}
      {mode === 'watchlist_audit' && (
        <div className="glass-card mb-panel" data-testid="mb-watchlist-panel">
          <div className="mb-panel-head-row" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <h4 className="mb-panel-title" style={{ margin: 0 }}>
              <BookmarkCheck size={15} /> Watchlist 80-Pt Multibagger Scan
            </h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                className="mb-search-input mono"
                style={{ minWidth: '190px', padding: '7px 10px', fontSize: '12px' }}
                value={selectedWatchlistId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedWatchlistId(nextId);
                  runWatchlistAudit(nextId);
                }}
                aria-label="Select Watchlist to Scan"
              >
                <option value="ALL_CUSTOM">All Custom Watchlists</option>
                <option value="ALL">All Watchlists (Excl. Indices)</option>
                {watchlistsMeta.map((wl: any) => (
                  <option key={wl.id} value={wl.id}>
                    {wl.name} ({(wl.symbols || []).length})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => runWatchlistAudit(selectedWatchlistId)}
                disabled={loadingWatchlistAudit}
              >
                <RefreshCw size={13} className={loadingWatchlistAudit ? 'spin' : ''} /> Refresh Scan
              </button>
            </div>
          </div>
          {loadingWatchlistAudit ? (
            <LoadingState compact title="Scanning watchlisted stocks with 80-pt Multibagger engine…" />
          ) : watchlistAuditList.length === 0 ? (
            <p className="text-muted" style={{ fontSize: '13px' }}>No watchlisted equity stocks found for the selected list.</p>
          ) : (
            <div className="mb-table-wrap">
              <table className="mb-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="right-align">CMP</th>
                    <th className="right-align">Score (/80)</th>
                    <th>Conviction</th>
                    <th className="right-align">ROCE</th>
                    <th className="right-align">P/E</th>
                    <th className="right-align">Red Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {watchlistAuditList.map((row) => (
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={24} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.sector}</div>
                          </div>
                        </div>
                      </td>
                      <td className="right-align mono" data-label="CMP">{row.cmp ? formatCurrency(row.cmp) : 'N/A'}</td>
                      <td className="right-align mono" data-label="Score (/80)">
                        <span className="mb-score-cell">
                          <span className="mb-score-track">
                            <span
                              className="mb-score-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, row.score_pct))}%`,
                                background: row.score_pct >= 70 ? 'var(--profit-green)' : row.score_pct >= 50 ? 'var(--accent-cyan)' : 'var(--accent-amber)',
                              }}
                            />
                          </span>
                          <span><strong>{row.score}</strong>/80 ({Number(row.score_pct).toFixed(0)}%)</span>
                        </span>
                      </td>
                      <td data-label="Conviction"><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{row.conviction_tier.replace(/_/g, ' ')}</span></td>
                      <td className="right-align mono" data-label="ROCE">{fmtVal(row.financials.roce_pct, '%')}</td>
                      <td className="right-align mono" data-label="P/E">{fmtVal(row.financials.pe_ratio, 'x')}</td>
                      <td className="right-align mono" data-label="Red Flags">
                        <span className={`mb-flag-pill ${row.red_flags.length === 0 ? 'clean' : 'warn'}`}>
                          {row.red_flags.length === 0 ? '0 Clean' : `${row.red_flags.length} Flag${row.red_flags.length > 1 ? 's' : ''}`}
                        </span>
                      </td>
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
          <h4 className="mb-panel-title"><Layers size={15} /> India Structural Themes</h4>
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
              <table className="mb-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="right-align">CMP</th>
                    <th className="right-align">Score (/80)</th>
                    <th>Conviction</th>
                    <th className="right-align">Rev 3Y CAGR</th>
                    <th className="right-align">ROCE</th>
                    <th className="right-align">6M RS vs Nifty</th>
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={24} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.company_name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="right-align mono" data-label="CMP">{row.cmp ? formatCurrency(row.cmp) : 'N/A'}</td>
                      <td className="right-align mono" data-label="Score (/80)">
                        <span className="mb-score-cell">
                          <span className="mb-score-track">
                            <span
                              className="mb-score-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, row.score_pct))}%`,
                                background: row.score_pct >= 70 ? 'var(--profit-green)' : row.score_pct >= 50 ? 'var(--accent-cyan)' : 'var(--accent-amber)',
                              }}
                            />
                          </span>
                          <span><strong>{row.score}</strong>/80 ({Number(row.score_pct).toFixed(0)}%)</span>
                        </span>
                      </td>
                      <td data-label="Conviction"><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{row.conviction_tier.replace(/_/g, ' ')}</span></td>
                      <td className="right-align mono" data-label="Rev 3Y CAGR">{fmtVal(row.financials.rev_cagr_3y, '%')}</td>
                      <td className="right-align mono" data-label="ROCE">{fmtVal(row.financials.roce_pct, '%')}</td>
                      <td className="right-align mono" data-label="6M RS vs Nifty">{fmtVal(row.technicals.rs_6m_vs_nifty, '%')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {mode === 'market_scan' && (
        <div className="mb-audit-card glass-card">
          <div className="mb-audit-head">
            <div>
              <h3>Entire Market-Span Multibagger Scanner (Nifty 500 / Market-Lab NSE Mainboard)</h3>
              <p className="mb-subtitle">
                Stage 1 pre-screens NSE Mainboard equities locally; Stage 2 runs concurrent 80-point fundamental &amp; technical scoring.
              </p>
            </div>
            <div className="mb-scan-controls">
              <select
                className="mb-select"
                value={scanScope}
                onChange={(e) => setScanScope(e.target.value as 'ALL_500' | 'ABOVE_200DMA')}
                aria-label="Market span universe scope"
              >
                <option value="ALL_500">Full Nifty 500 / Market-Lab</option>
                <option value="ABOVE_200DMA">Above 200 DMA Only</option>
              </select>
              <select
                className="mb-select"
                value={scanMaxSymbols}
                onChange={(e) => setScanMaxSymbols(Number(e.target.value))}
                aria-label="Max symbols to deeply score"
              >
                <option value={30}>Top 30 Candidates</option>
                <option value={50}>Top 50 Candidates</option>
                <option value={100}>Top 100 Candidates</option>
                <option value={150}>Top 150 Candidates</option>
              </select>
              {scanStatus?.status === 'running' ? (
                <button type="button" className="mb-refresh-btn" onClick={() => cancelMultibaggerMarketScan().then(setScanStatus)}>
                  Cancel ({scanStatus.completed}/{scanStatus.total})
                </button>
              ) : (
                <button type="button" className="mb-search-btn" onClick={handleStartMarketScan}>
                  <RefreshCw size={14} /> Start Market Scan
                </button>
              )}
            </div>
          </div>

          {scanStatus?.status === 'running' && (
            <div className="mb-scan-progress">
              <div className="mb-scan-progress-meta mono">
                <span>Scanning {scanStatus.current_symbol || '...'} ({scanStatus.completed}/{scanStatus.total})</span>
                <span>{scanStatus.progress_pct}% · Stage-1 Universe: {scanStatus.stage1_universe_count}</span>
              </div>
              <div className="mb-score-track" style={{ width: '100%', height: '8px' }}>
                <div className="mb-score-fill" style={{ width: `${scanStatus.progress_pct || 0}%`, background: 'var(--accent-cyan)' }} />
              </div>
            </div>
          )}

          <div className="mb-scan-filter-bar">
            <label className="mb-filter-chip">
              <span>Min Score</span>
              <input
                type="number"
                min={0}
                max={80}
                value={scanFilters.min_score}
                onChange={(e) => {
                  const next = { ...scanFilters, min_score: Number(e.target.value) || 0 };
                  setScanFilters(next);
                  loadMarketScanResults(next);
                }}
              />
            </label>
            <label className="mb-filter-chip">
              <input
                type="checkbox"
                checked={scanFilters.cap_10x_only}
                onChange={(e) => {
                  const next = { ...scanFilters, cap_10x_only: e.target.checked };
                  setScanFilters(next);
                  loadMarketScanResults(next);
                }}
              />
              <span>10x Plausibility (&le; ₹1.5L Cr)</span>
            </label>
            <label className="mb-filter-chip">
              <input
                type="checkbox"
                checked={scanFilters.above_200dma}
                onChange={(e) => {
                  const next = { ...scanFilters, above_200dma: e.target.checked };
                  setScanFilters(next);
                  loadMarketScanResults(next);
                }}
              />
              <span>Above 200 DMA</span>
            </label>
            <select
              className="mb-select"
              value={scanFilters.tier}
              onChange={(e) => {
                const next = { ...scanFilters, tier: e.target.value };
                setScanFilters(next);
                loadMarketScanResults(next);
              }}
              aria-label="Filter by Market Cap Tier"
            >
              <option value="ALL">All Cap Tiers</option>
              <option value="TIER_A_LARGE">Large (&ge;₹50k Cr) ({scanTierCounts.TIER_A_LARGE || 0})</option>
              <option value="TIER_B_MID">Mid (₹10k–50k Cr) ({scanTierCounts.TIER_B_MID || 0})</option>
              <option value="TIER_C_SMALL">Small (₹2k–10k Cr) ({scanTierCounts.TIER_C_SMALL || 0})</option>
              <option value="TIER_D_MICRO">Micro (&lt;₹2k Cr) ({scanTierCounts.TIER_D_MICRO || 0})</option>
            </select>
          </div>

          {scanResults.length > 0 && (() => {
            const pts = scanResults.filter((r) => r.market_cap_cr && r.market_cap_cr > 0);
            const xMin = Math.max(100, d3.min(pts, (d) => Number(d.market_cap_cr)) || 100);
            const xMax = Math.max(xMin * 2, d3.max(pts, (d) => Number(d.market_cap_cr)) || 200000);
            const xScale = d3.scaleLog().domain([xMin, xMax]).range([54, 720]);
            const yScale = d3.scaleLinear().domain([0, 80]).range([190, 20]);
            return (
              <div className="mb-scatter-card">
                <div className="mono mb-scatter-title">QUALITY SCORE (/80) VS MARKET CAP (₹ CR · LOG) · CLICK BUBBLE FOR DEEP DIVE</div>
                <svg viewBox="0 0 760 220" className="mb-scatter-svg" role="img" aria-label="Multibagger Quality vs Market Cap scatter">
                  <line x1={54} x2={720} y1={190} y2={190} stroke="var(--border-subtle)" />
                  <line x1={54} x2={54} y1={20} y2={190} stroke="var(--border-subtle)" />
                  <line x1={54} x2={720} y1={yScale(56)} y2={yScale(56)} stroke="var(--profit-green)" strokeDasharray="4 4" opacity={0.5} />
                  {pts.map((r) => {
                    const cx = xScale(Number(r.market_cap_cr));
                    const cy = yScale(Number(r.score || 0));
                    const fill = r.score >= 56 ? 'var(--profit-green)' : r.score >= 42 ? 'var(--accent-cyan)' : 'var(--accent-amber)';
                    return (
                      <g
                        key={r.symbol}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setSymbolInput(r.symbol);
                          setAnalysis(r);
                          setMode('deep_dive');
                        }}
                      >
                        <circle cx={cx} cy={cy} r={6} fill={fill} opacity={0.85} />
                        <text x={cx + 8} y={cy + 3} fontSize="9.5" fill="var(--text-secondary)" className="mono">{r.symbol}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            );
          })()}

          {scanResults.length === 0 ? (
            <div className="mb-empty-note">
              Click <strong>Start Market Scan</strong> to discover top-scoring Nifty 500 / Market-Lab NSE Mainboard multibagger candidates.
            </div>
          ) : (
            <div className="mb-table-wrap">
              <table className="mb-table mobile-card-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="right-align">MCap</th>
                    <th className="right-align">Score</th>
                    <th>Tier</th>
                    <th className="right-align">ROCE</th>
                    <th className="right-align">D/E</th>
                    <th className="right-align">6M RS</th>
                  </tr>
                </thead>
                <tbody>
                  {scanResults.map((row) => (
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <InstrumentLogo symbol={row.symbol} name={row.company_name} type="equity" size={24} />
                          <div>
                            <strong className="mono">{row.symbol}</strong>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.sector}</div>
                          </div>
                        </div>
                      </td>
                      <td className="right-align mono" data-label="MCap">{fmtCr(row.market_cap)}</td>
                      <td className="right-align mono" data-label="Score"><strong>{row.score}</strong>/80</td>
                      <td data-label="Tier"><span className={`mb-tier-pill ${tierClass(row.conviction_tier)}`}>{String(row.conviction_tier).replace(/_/g, ' ')}</span></td>
                      <td className="right-align mono" data-label="ROCE">{fmtVal(row.financials?.roce_pct, '%')}</td>
                      <td className="right-align mono" data-label="D/E">{fmtVal(row.financials?.debt_to_equity, 'x')}</td>
                      <td className="right-align mono" data-label="6M RS">{fmtVal(row.technicals?.rs_6m_vs_nifty, '%')}</td>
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
