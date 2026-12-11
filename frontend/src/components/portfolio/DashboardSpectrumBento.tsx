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
import { prefersReducedMotion } from '../../utils/motionBudget';
import './DashboardSpectrumBento.css';

export interface SpectrumSliceProps {
  eqVal: number;
  mfVal: number;
  totalAvailableCash: number;
  totalUsedMargin: number;
}

export interface MoversWidgetProps {
  liveHoldings: any[];
}

export interface MoodFlowWidgetProps {
  fiiDiiData: any | null;
  marketMoodData?: any | null;
}

const SLICE_GRADIENTS = [
  { id: 'specGradEq', label: 'Equity', start: '#6366f1', end: '#06b6d4', dot: '#6366f1', route: '/portfolio/holdings' },
  { id: 'specGradMf', label: 'Mutual Funds', start: '#8b5cf6', end: '#ec4899', dot: '#8b5cf6', route: '/portfolio/mutual_funds' },
  { id: 'specGradCash', label: 'Liquid Cash', start: '#06b6d4', end: '#10b981', dot: '#06b6d4', route: '/vaults/vaults' },
  { id: 'specGradMargin', label: 'Margin Used', start: '#f59e0b', end: '#f97316', dot: '#f59e0b', route: '/vaults/guardrails' },
];

export function CapitalSpectrumCardContent({
  eqVal,
  mfVal,
  totalAvailableCash,
  totalUsedMargin,
}: SpectrumSliceProps) {
  const navigate = useNavigate();
  const donutRef = useRef<SVGSVGElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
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
      .innerRadius(36)
      .outerRadius(51)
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

  const hasAnimatedDonut = useRef(false);
  const hasAnimatedLegend = useRef(false);

  useEffect(() => {
    if (!donutRef.current || spectrumData.arcs.length === 0 || hasAnimatedDonut.current || prefersReducedMotion()) return;
    hasAnimatedDonut.current = true;
    const paths = donutRef.current.querySelectorAll('.spec-donut-arc');
    anime.remove(paths);
    anime({
      targets: paths,
      opacity: [0, 1],
      scale: [0.92, 1],
      delay: anime.stagger(35),
      duration: 240,
      easing: 'easeOutCubic',
    });
  }, [spectrumData.arcs]);

  useEffect(() => {
    if (!bodyRef.current || hasAnimatedLegend.current || prefersReducedMotion()) return;
    hasAnimatedLegend.current = true;
    const bars = bodyRef.current.querySelectorAll('.spec-legend-bar-fill');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      delay: anime.stagger(30),
      duration: 240,
      easing: 'easeOutQuart',
    });
  }, [spectrumData.legend]);

  const activeSlice =
    spectrumData.legend.find((s) => s.label === hoveredSlice) ||
    spectrumData.legend[0];

  const eqPct = spectrumData.legend[0]?.pct ?? 0;
  const mfPct = spectrumData.legend[1]?.pct ?? 0;
  const cashPct = spectrumData.legend[2]?.pct ?? 0;

  return (
    <>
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

      <div className="dash-donut-row" ref={bodyRef}>
        <svg
          ref={donutRef}
          viewBox="-56 -56 112 112"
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
            r="43"
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="12"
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

      <div className="spec-flow-meta-grid">
        <div className="spec-flow-meta-box">
          <span>Equities Share</span>
          <strong className="mono">{eqPct.toFixed(1)}%</strong>
        </div>
        <div className="spec-flow-meta-box">
          <span>MF Core</span>
          <strong className="mono">{mfPct.toFixed(1)}%</strong>
        </div>
        <div className="spec-flow-meta-box">
          <span>Liquidity</span>
          <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{cashPct.toFixed(1)}%</strong>
        </div>
      </div>

      <Link to="/portfolio/holdings" className="spec-summary-foot-link">
        <span>{eqPct.toFixed(0)}% Equities · {mfPct.toFixed(0)}% Mutual Funds</span>
        <span className="spec-foot-cta">
          Holdings Matrix <ArrowUpRight size={12} />
        </span>
      </Link>
    </>
  );
}

export function PortfolioMoversCardContent({ liveHoldings }: MoversWidgetProps) {
  const navigate = useNavigate();
  const [moverMode, setMoverMode] = useState<'pct' | 'pnl'>('pct');
  const moversRef = useRef<HTMLDivElement | null>(null);

  const { gainers, losers, maxMoverAbs, winnersCount, losersCount } = useMemo(() => {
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
    return {
      gainers: g,
      losers: l,
      maxMoverAbs: maxAbs,
      winnersCount: mapped.filter((m) => m.metric >= 0).length,
      losersCount: mapped.filter((m) => m.metric < 0).length,
    };
  }, [liveHoldings, moverMode]);

  useEffect(() => {
    if (!moversRef.current || (gainers.length === 0 && losers.length === 0) || prefersReducedMotion()) return;
    const bars = moversRef.current.querySelectorAll('.spec-mover-bar-fill');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      delay: anime.stagger(25),
      duration: 240,
      easing: 'easeOutQuart',
    });
  }, [moverMode]);

  return (
    <>
      <div className="dash-widget-head">
        <span className="dash-widget-kicker">
          <span className="dash-widget-icon-badge"><TrendingUp size={12} /></span>
          PORTFOLIO MOVERS
        </span>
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
        <span>{winnersCount} up · {losersCount} down across {liveHoldings.length} stocks</span>
        <span className="spec-foot-cta">
          Full Portfolio <ArrowUpRight size={12} />
        </span>
      </Link>
    </>
  );
}

export function MoodFlowCardContent({ fiiDiiData, marketMoodData }: MoodFlowWidgetProps) {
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

  const hasAnimatedFlow = useRef(false);

  useEffect(() => {
    if (!flowRef.current || hasAnimatedFlow.current || prefersReducedMotion()) return;
    hasAnimatedFlow.current = true;
    const fills = flowRef.current.querySelectorAll('.spec-flow-anim, .spec-mood-meter-fill');
    anime.remove(fills);
    anime({
      targets: fills,
      scaleX: [0, 1],
      delay: anime.stagger(35),
      duration: 240,
      easing: 'easeOutQuart',
    });
  }, [hasFiiDii]);

  return (
    <div className="spec-mood-flow-body" ref={flowRef}>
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

      {marketMoodData?.market_mood_score != null && (
        <div className="spec-mood-summary-box">
          <div className="spec-mood-head-row">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, fontSize: '11px', color: 'var(--text-primary)' }}>
              <Activity size={11} color="#8b5cf6" />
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
        <div className="dash-widget-empty" style={{ padding: '4px 0' }}>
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
  );
}
