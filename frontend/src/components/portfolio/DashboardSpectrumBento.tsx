import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import anime from 'animejs';
import {
  PieChart,
  TrendingUp,
  Zap,
  Activity,
  ArrowUpRight,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import './DashboardSpectrumBento.css';

interface DashboardSpectrumBentoProps {
  eqVal: number;
  mfVal: number;
  totalAvailableCash: number;
  totalUsedMargin: number;
  liveHoldings: any[];
  fiiDiiData: any | null;
  marketMoodData?: any | null;
}

const SLICE_GRADIENTS = [
  { id: 'specGradEq', label: 'Equity', start: '#6366f1', end: '#06b6d4', dot: '#6366f1', route: '/portfolio/holdings' },
  { id: 'specGradMf', label: 'Mutual Funds', start: '#8b5cf6', end: '#ec4899', dot: '#8b5cf6', route: '/portfolio/mutual_funds' },
  { id: 'specGradCash', label: 'Liquid Cash', start: '#06b6d4', end: '#10b981', dot: '#06b6d4', route: '/vaults/vaults' },
  { id: 'specGradMargin', label: 'Margin Used', start: '#f59e0b', end: '#f97316', dot: '#f59e0b', route: '/vaults/guardrails' },
];

export function DashboardSpectrumBento({
  eqVal,
  mfVal,
  totalAvailableCash,
  totalUsedMargin,
  liveHoldings,
  fiiDiiData,
  marketMoodData,
}: DashboardSpectrumBentoProps) {
  const navigate = useNavigate();

  // ── 1. Capital Spectrum D3 Donut ────────────────────────────────────────
  const donutRef = useRef<SVGSVGElement | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  const spectrumData = useMemo(() => {
    const raw = [
      { ...SLICE_GRADIENTS[0], value: Math.max(0, eqVal) },
      { ...SLICE_GRADIENTS[1], value: Math.max(0, mfVal) },
      { ...SLICE_GRADIENTS[2], value: Math.max(0, totalAvailableCash) },
      { ...SLICE_GRADIENTS[3], value: Math.max(0, totalUsedMargin) },
    ];
    const total = Math.max(1, raw.reduce((s, r) => s + r.value, 0));
    const nonZero = raw.filter((r) => r.value > 0);

    const pie = d3
      .pie<typeof raw[number]>()
      .value((d) => d.value)
      .padAngle(0.04)
      .sort(null);

    const arcGen = d3
      .arc<d3.PieArcDatum<typeof raw[number]>>()
      .innerRadius(37)
      .outerRadius(52)
      .cornerRadius(6);

    const arcs = pie(nonZero).map((d) => ({
      ...d.data,
      pct: (d.data.value / total) * 100,
      path: arcGen(d) || '',
    }));

    const legend = raw.map((r) => ({
      ...r,
      pct: (r.value / total) * 100,
    }));

    return { arcs, legend, total };
  }, [eqVal, mfVal, totalAvailableCash, totalUsedMargin]);

  useEffect(() => {
    if (!donutRef.current || spectrumData.arcs.length === 0) return;
    const paths = donutRef.current.querySelectorAll('.spec-donut-arc');
    anime.remove(paths);
    anime({
      targets: paths,
      opacity: [0, 1],
      scale: [0.86, 1],
      delay: anime.stagger(55),
      duration: 560,
      easing: 'easeOutElastic(1, 0.8)',
    });
  }, [spectrumData.arcs]);

  const activeSlice =
    spectrumData.legend.find((s) => s.label === hoveredSlice) ||
    spectrumData.legend[0];

  // ── 2. Portfolio Movers ─────────────────────────────────────────────────
  const [moverMode, setMoverMode] = useState<'pct' | 'pnl'>('pct');
  const moversRef = useRef<HTMLDivElement | null>(null);

  const { gainers, losers, maxMoverAbs } = useMemo(() => {
    const mapped = [...liveHoldings]
      .map((h) => {
        const sym = String(h.symbol || h.tradingsymbol || '').trim();
        const pct = Number(h.pnl_pct ?? h.pnlPct ?? h.pnlPercentage ?? 0);
        const pnl = Number(h.total_pnl ?? h.pnl ?? h.unrealized_pnl ?? 0);
        const metric = moverMode === 'pct' ? pct : pnl;
        const val = Number(
          h.current_value ??
            h.currentValue ??
            Number(h.quantity ?? h.qty ?? 0) * Number(h.last_price ?? h.ltp ?? h.currentPrice ?? 0)
        );
        return { sym, pct, pnl, metric, val };
      })
      .filter((x) => x.sym && Number.isFinite(x.metric));

    const g = [...mapped].sort((a, b) => b.metric - a.metric).slice(0, 3);
    const l = [...mapped].sort((a, b) => a.metric - b.metric).slice(0, 3);
    const maxAbs = Math.max(
      1,
      ...g.map((x) => Math.abs(x.metric)),
      ...l.map((x) => Math.abs(x.metric))
    );
    return { gainers: g, losers: l, maxMoverAbs: maxAbs };
  }, [liveHoldings, moverMode]);

  useEffect(() => {
    if (!moversRef.current || (gainers.length === 0 && losers.length === 0)) return;
    const bars = moversRef.current.querySelectorAll('.spec-mover-bar-fill');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      delay: anime.stagger(35),
      duration: 480,
      easing: 'easeOutQuart',
    });
  }, [gainers, losers]);

  // ── 3. Institutional Flow & Launchpad ───────────────────────────────────
  const flowRef = useRef<HTMLDivElement | null>(null);
  const fiiNet = Number(
    fiiDiiData?.today_fii_net_cr ?? fiiDiiData?.fii_net ?? fiiDiiData?.fii?.net ?? 0
  );
  const diiNet = Number(
    fiiDiiData?.today_dii_net_cr ?? fiiDiiData?.dii_net ?? fiiDiiData?.dii?.net ?? 0
  );
  const netCombined = Number(fiiDiiData?.today_net_total_cr ?? fiiNet + diiNet);
  const fii5d = Number(fiiDiiData?.rolling_5d_fii_net_cr ?? 0);
  const dii5d = Number(fiiDiiData?.rolling_5d_dii_net_cr ?? 0);
  const longPct = Number(fiiDiiData?.fii_index_futures?.long_pct ?? 0);
  const shortPct = Number(fiiDiiData?.fii_index_futures?.short_pct ?? 0);
  const hasFiiDii = Boolean(
    fiiDiiData &&
      (fiiDiiData.status === 'success' ||
        fiiDiiData.date ||
        fiiNet !== 0 ||
        diiNet !== 0)
  );
  const maxFlow = Math.max(1, Math.abs(fiiNet), Math.abs(diiNet));

  useEffect(() => {
    if (!flowRef.current) return;
    const fills = flowRef.current.querySelectorAll('.spec-flow-anim, .spec-mood-meter-fill');
    anime.remove(fills);
    anime({
      targets: fills,
      scaleX: [0, 1],
      delay: anime.stagger(55),
      duration: 540,
      easing: 'easeOutQuart',
    });
  }, [fiiNet, diiNet, hasFiiDii, marketMoodData]);

  const spectrumCardRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!spectrumCardRef.current) return;
    const bars = spectrumCardRef.current.querySelectorAll('.spec-legend-bar-fill');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      delay: anime.stagger(45),
      duration: 500,
      easing: 'easeOutQuart',
    });
  }, [spectrumData.legend]);

  return (
    <section className="dash-colorful-bento" aria-label="Portfolio Spectrum and Market Movers">
      {/* Widget 1: Capital Spectrum Donut */}
      <div
        className="dash-widget-card dash-spec-card"
        style={{ '--w-accent': '#6366f1' } as React.CSSProperties}
        data-widget-copy="capital-spectrum"
        data-widget-label="Capital Spectrum"
        ref={spectrumCardRef}
      >
        <div className="dash-widget-head">
          <span className="dash-widget-kicker">
            <span className="dash-widget-icon-badge"><PieChart size={12} /></span>
            CAPITAL SPECTRUM
          </span>
          <span className="dash-widget-pill mono">
            <span className="dash-live-dot" />
            {formatCurrency(eqVal + mfVal + totalAvailableCash)}
          </span>
        </div>

        <div className="dash-donut-row">
          <svg
            ref={donutRef}
            viewBox="-58 -58 116 116"
            className="dash-donut-svg"
            aria-label="Asset Mix Donut"
          >
            <defs>
              {SLICE_GRADIENTS.map((g) => (
                <linearGradient key={g.id} id={g.id} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={g.start} />
                  <stop offset="100%" stopColor={g.end} />
                </linearGradient>
              ))}
            </defs>
            <circle
              cx="0"
              cy="0"
              r="44"
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="13"
              opacity="0.35"
            />
            {spectrumData.arcs.map((s) => (
              <path
                key={s.label}
                d={s.path}
                fill={`url(#${s.id})`}
                className="spec-donut-arc"
                fillOpacity={hoveredSlice && hoveredSlice !== s.label ? 0.35 : 0.96}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredSlice(s.label)}
                onMouseLeave={() => setHoveredSlice(null)}
                onClick={() => navigate(s.route)}
              />
            ))}
            <text
              x="0"
              y="-3"
              textAnchor="middle"
              fill="var(--text-primary)"
              fontSize="13"
              fontWeight="800"
              fontFamily="var(--font-mono, monospace)"
            >
              {activeSlice ? `${activeSlice.pct.toFixed(0)}%` : '0%'}
            </text>
            <text
              x="0"
              y="10"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="7.5"
              fontWeight="700"
            >
              {(activeSlice?.label || 'EQUITY').toUpperCase()}
            </text>
          </svg>

          <div className="dash-spectrum-legend">
            {spectrumData.legend.map((s) => (
              <button
                key={s.label}
                type="button"
                className={`spec-legend-row ${hoveredSlice === s.label ? 'active' : ''}`}
                onMouseEnter={() => setHoveredSlice(s.label)}
                onMouseLeave={() => setHoveredSlice(null)}
                onClick={() => navigate(s.route)}
              >
                <div className="spec-legend-top">
                  <span className="dash-legend-dot" style={{ background: s.dot }} />
                  <span className="dash-legend-name">{s.label}</span>
                  <strong className="mono dash-legend-val">{formatCurrency(s.value)}</strong>
                </div>
                <div className="spec-legend-bar-bg">
                  <div
                    className="spec-legend-bar-fill dash-bar-shimmer"
                    style={{
                      width: `${Math.max(s.value > 0 ? 4 : 0, s.pct)}%`,
                      background: `linear-gradient(90deg, ${s.start}, ${s.end})`,
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        <Link to="/portfolio/holdings" className="spec-summary-foot-link">
          <span>
            {spectrumData.legend[0]?.pct.toFixed(0)}% Equities · {spectrumData.legend[1]?.pct.toFixed(0)}% Mutual Funds
          </span>
          <span className="spec-foot-cta">
            Holdings Matrix <ArrowUpRight size={12} />
          </span>
        </Link>
      </div>

      {/* Widget 2: Portfolio Top Movers */}
      <div
        className="dash-widget-card dash-spec-card"
        style={{ '--w-accent': '#10b981' } as React.CSSProperties}
        data-widget-copy="portfolio-movers"
        data-widget-label="Portfolio Movers"
      >
        <div className="dash-widget-head">
          <span className="dash-widget-kicker">
            <span className="dash-widget-icon-badge"><TrendingUp size={12} /></span>
            PORTFOLIO MOVERS
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <div className="spec-pill-toggle" role="group" aria-label="Mover metric">
              <button
                type="button"
                className={moverMode === 'pct' ? 'active' : ''}
                onClick={() => setMoverMode('pct')}
              >
                % Ret
              </button>
              <button
                type="button"
                className={moverMode === 'pnl' ? 'active' : ''}
                onClick={() => setMoverMode('pnl')}
              >
                ₹ P&amp;L
              </button>
            </div>
          </div>
        </div>

        {gainers.length === 0 && losers.length === 0 ? (
          <div className="dash-widget-empty">
            Connect a vault with live equity holdings to track top gainers and laggards.
          </div>
        ) : (
          <div className="spec-movers-stack" ref={moversRef}>
            <div className="dash-movers-col">
              <div className="dash-movers-subhead profit">Top Gainers</div>
              {gainers.map((m) => (
                <button
                  key={`g-${m.sym}`}
                  type="button"
                  className="spec-mover-row"
                  title={`${m.sym}: ${formatCurrency(m.val)} — Open in Kite Terminal`}
                  onClick={() => navigate('/trading/terminal', { state: { symbol: m.sym } })}
                >
                  <span className="spec-mover-left">
                    <span className="spec-mover-sym">{m.sym}</span>
                    <span className="spec-mover-val mono">{formatCurrency(m.val)}</span>
                  </span>
                  <span className="spec-mover-bar-wrap">
                    <span
                      className="spec-mover-bar-fill dash-bar-shimmer profit"
                      style={{
                        width: `${Math.min(100, Math.max(14, (Math.abs(m.metric) / maxMoverAbs) * 100))}%`,
                      }}
                    />
                  </span>
                  <span className="mono spec-mover-pct profit">
                    {moverMode === 'pct'
                      ? `${m.metric >= 0 ? '+' : ''}${m.metric.toFixed(1)}%`
                      : `${m.metric >= 0 ? '+' : '-'}${formatCurrency(Math.abs(m.metric))}`}
                  </span>
                </button>
              ))}
            </div>
            <div className="dash-movers-col">
              <div className="dash-movers-subhead loss">Watchlist Laggards</div>
              {losers.map((m) => (
                <button
                  key={`l-${m.sym}`}
                  type="button"
                  className="spec-mover-row"
                  title={`${m.sym}: ${formatCurrency(m.val)} — Open in Kite Terminal`}
                  onClick={() => navigate('/trading/terminal', { state: { symbol: m.sym } })}
                >
                  <span className="spec-mover-left">
                    <span className="spec-mover-sym">{m.sym}</span>
                    <span className="spec-mover-val mono">{formatCurrency(m.val)}</span>
                  </span>
                  <span className="spec-mover-bar-wrap">
                    <span
                      className="spec-mover-bar-fill dash-bar-shimmer loss"
                      style={{
                        width: `${Math.min(100, Math.max(14, (Math.abs(m.metric) / maxMoverAbs) * 100))}%`,
                      }}
                    />
                  </span>
                  <span className="mono spec-mover-pct loss">
                    {moverMode === 'pct'
                      ? `${m.metric >= 0 ? '+' : ''}${m.metric.toFixed(1)}%`
                      : `${m.metric >= 0 ? '+' : '-'}${formatCurrency(Math.abs(m.metric))}`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <Link to="/portfolio/holdings" className="spec-summary-foot-link">
          <span>{liveHoldings.length} live holdings · Click stock to trade</span>
          <span className="spec-foot-cta">
            Full Portfolio <ArrowUpRight size={12} />
          </span>
        </Link>
      </div>

      {/* Widget 3: Market Mood, Breadth & Institutional Flow */}
      <div
        className="dash-widget-card dash-spec-card"
        style={{ '--w-accent': '#f59e0b' } as React.CSSProperties}
        data-widget-copy="institutional-flow"
        data-widget-label="Market Mood & Institutional Flow"
        ref={flowRef}
      >
        <div className="dash-widget-head">
          <span className="dash-widget-kicker">
            <span className="dash-widget-icon-badge"><Zap size={12} /></span>
            MOOD &amp; FII/DII FLOW
          </span>
          <span
            className={`dash-widget-pill mono ${
              marketMoodData?.sentiment
                ? marketMoodData.market_mood_score >= 55
                  ? 'spec-pill-pos'
                  : marketMoodData.market_mood_score <= 40
                    ? 'spec-pill-neg'
                    : ''
                : hasFiiDii
                  ? netCombined >= 0
                    ? 'spec-pill-pos'
                    : 'spec-pill-neg'
                  : ''
            }`}
          >
            <span className="dash-live-dot" />
            {marketMoodData?.market_mood_score != null
              ? `${marketMoodData.sentiment} · ${Number(marketMoodData.market_mood_score).toFixed(0)}/100`
              : hasFiiDii
                ? `Net ${netCombined >= 0 ? '+' : ''}${netCombined.toFixed(0)} Cr`
                : 'Offline'}
          </span>
        </div>

        {/* Live Market Mood & Breadth Summary */}
        {marketMoodData?.market_mood_score != null && (
          <div className="spec-mood-summary-box">
            <div className="spec-mood-head-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, fontSize: '11.5px', color: 'var(--text-primary)' }}>
                <Activity size={12} color="#8b5cf6" />
                Nifty 50 {marketMoodData.indices?.[0]?.ltp ? marketMoodData.indices[0].ltp.toLocaleString('en-IN') : ''}
              </span>
              {marketMoodData.indices?.[0]?.change_pct != null && (
                <span className={`mono ${marketMoodData.indices[0].change_pct >= 0 ? 'profit' : 'loss'}`} style={{ fontSize: '11px', fontWeight: 800 }}>
                  {marketMoodData.indices[0].change_pct >= 0 ? '+' : ''}
                  {Number(marketMoodData.indices[0].change_pct).toFixed(2)}%
                </span>
              )}
            </div>
            <div className="spec-mood-meter-bg" title={`Market Mood Score: ${Number(marketMoodData.market_mood_score).toFixed(1)}`}>
              <div
                className="spec-mood-meter-fill dash-bar-shimmer"
                style={{ width: `${Math.min(100, Math.max(4, Number(marketMoodData.market_mood_score)))}%` }}
              />
            </div>
            {marketMoodData.breadth && (
              <div className="spec-mood-breadth-row">
                <span className="profit mono">{marketMoodData.breadth.advances} Adv</span>
                <span className="loss mono">{marketMoodData.breadth.declines} Dec</span>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  A/D {Number(marketMoodData.breadth.advance_decline_ratio || 0).toFixed(2)}
                </span>
              </div>
            )}
          </div>
        )}

        {hasFiiDii ? (
          <div className="dash-flow-rows">
            <div className="dash-flow-item">
              <span className="dash-flow-label">FII</span>
              <div className="dash-flow-track">
                <div
                  className={`spec-flow-fill spec-flow-anim dash-bar-shimmer ${fiiNet >= 0 ? 'profit' : 'loss'}`}
                  style={{
                    width: `${Math.min(100, Math.max(12, (Math.abs(fiiNet) / maxFlow) * 100))}%`,
                  }}
                />
              </div>
              <strong className={`mono ${fiiNet >= 0 ? 'profit' : 'loss'}`}>
                {fiiNet >= 0 ? '+' : ''}
                {fiiNet.toFixed(0)} Cr
              </strong>
            </div>
            <div className="dash-flow-item">
              <span className="dash-flow-label">DII</span>
              <div className="dash-flow-track">
                <div
                  className={`spec-flow-fill spec-flow-anim dash-bar-shimmer ${diiNet >= 0 ? 'profit' : 'loss'}`}
                  style={{
                    width: `${Math.min(100, Math.max(12, (Math.abs(diiNet) / maxFlow) * 100))}%`,
                  }}
                />
              </div>
              <strong className={`mono ${diiNet >= 0 ? 'profit' : 'loss'}`}>
                {diiNet >= 0 ? '+' : ''}
                {diiNet.toFixed(0)} Cr
              </strong>
            </div>

            <div className="spec-flow-meta-grid">
              <div className="spec-flow-meta-box">
                <span>5D FII</span>
                <strong className={`mono ${fii5d >= 0 ? 'profit' : 'loss'}`}>
                  {fii5d >= 0 ? '+' : ''}
                  {fii5d.toFixed(0)} Cr
                </strong>
              </div>
              <div className="spec-flow-meta-box">
                <span>5D DII</span>
                <strong className={`mono ${dii5d >= 0 ? 'profit' : 'loss'}`}>
                  {dii5d >= 0 ? '+' : ''}
                  {dii5d.toFixed(0)} Cr
                </strong>
              </div>
              <div className="spec-flow-meta-box">
                <span>Idx Fut L/S</span>
                <strong className="mono">
                  {longPct.toFixed(0)}% / {shortPct.toFixed(0)}%
                </strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="dash-widget-empty" style={{ padding: '6px 0' }}>
            Live FII/DII exchange cash flow unavailable right now.
          </div>
        )}

        <Link to="/lab/mood" className="spec-summary-foot-link">
          <span>Sentiment, Sector Scope &amp; Delivery Flows</span>
          <span className="spec-foot-cta">
            Market Mood Hub <ArrowUpRight size={12} />
          </span>
        </Link>
      </div>
    </section>
  );
}
