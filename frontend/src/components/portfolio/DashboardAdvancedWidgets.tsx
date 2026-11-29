import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import anime from 'animejs';
import { Flame, Orbit, BarChart3, ArrowUpRight } from 'lucide-react';
import { Account, MarginInfo } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import './DashboardAdvancedWidgets.css';

interface HoldingItem {
  symbol?: string;
  tradingsymbol?: string;
  current_value?: number;
  currentValue?: number;
  quantity?: number;
  last_price?: number;
  ltp?: number;
  pnl?: number;
  unrealized_pnl?: number;
  pnl_pct?: number;
  pnlPercentage?: number;
  day_change_pct?: number;
}

interface DashboardAdvancedWidgetsProps {
  holdings: HoldingItem[];
  accounts: Account[];
  margins: Record<string, MarginInfo>;
}

const VAULT_PALETTE = [
  '#6366f1', // Indigo
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Rose-Pink
  '#8b5cf6', // Violet
];

function getHeatColor(pct: number): string {
  if (pct >= 8) return '#059669';
  if (pct >= 3) return '#10b981';
  if (pct > 0.2) return '#34d399';
  if (pct >= -0.2) return '#64748b';
  if (pct > -3) return '#fb7185';
  if (pct > -8) return '#f43f5e';
  return '#e11d48';
}

export function DashboardAdvancedWidgets({
  holdings,
  accounts,
  margins,
}: DashboardAdvancedWidgetsProps) {
  const navigate = useNavigate();

  // ── 1. Normalized Holdings for Treemap & Momentum ───────────────────────
  const normalizedHoldings = useMemo(() => {
    return holdings
      .map((h) => {
        const sym = String(h.symbol || h.tradingsymbol || '').trim();
        const val = Number(
          h.current_value ??
            h.currentValue ??
            Number(h.quantity || 0) * Number(h.last_price ?? h.ltp ?? 0)
        );
        const pct = Number(h.pnl_pct ?? h.pnlPercentage ?? h.day_change_pct ?? 0);
        const dayPct = Number(h.day_change_pct ?? h.pnl_pct ?? h.pnlPercentage ?? 0);
        const pnl = Number(h.pnl ?? h.unrealized_pnl ?? 0);
        return { sym, val, pct, dayPct, pnl };
      })
      .filter((x) => x.sym && Number.isFinite(x.val) && x.val > 0)
      .sort((a, b) => b.val - a.val);
  }, [holdings]);

  const totalHoldingsValue = useMemo(
    () => normalizedHoldings.reduce((acc, h) => acc + h.val, 0),
    [normalizedHoldings]
  );

  // ── Widget A: D3 Holdings Heat-Treemap ──────────────────────────────────
  const treemapRef = useRef<HTMLDivElement | null>(null);
  const [hoveredTile, setHoveredTile] = useState<{
    sym: string;
    val: number;
    pct: number;
    weight: number;
  } | null>(null);

  const treemapRects = useMemo(() => {
    const top = normalizedHoldings.slice(0, 12);
    if (top.length === 0) return [];
    const root = d3
      .hierarchy<{ name: string; value?: number; children?: typeof top }>({
        name: 'root',
        children: top,
      })
      .sum((d: any) => d.val || 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    d3.treemap<{ name: string; value?: number; children?: typeof top }>()
      .size([320, 176])
      .paddingInner(3)
      .round(true)(root);

    return root.leaves().map((leaf: any) => ({
      sym: leaf.data.sym as string,
      val: leaf.data.val as number,
      pct: leaf.data.pct as number,
      weight: totalHoldingsValue > 0 ? (leaf.data.val / totalHoldingsValue) * 100 : 0,
      x0: leaf.x0 as number,
      y0: leaf.y0 as number,
      w: Math.max(0, (leaf.x1 as number) - (leaf.x0 as number)),
      h: Math.max(0, (leaf.y1 as number) - (leaf.y0 as number)),
    }));
  }, [normalizedHoldings, totalHoldingsValue]);

  useEffect(() => {
    if (!treemapRef.current || treemapRects.length === 0) return;
    const nodes = treemapRef.current.querySelectorAll('.dash-treemap-tile');
    anime.remove(nodes);
    anime({
      targets: nodes,
      opacity: [0, 1],
      scale: [0.88, 1],
      delay: anime.stagger(28),
      duration: 480,
      easing: 'easeOutCubic',
    });
  }, [treemapRects]);

  // ── Widget B: D3 Multi-Vault Radial Capital Orbit ───────────────────────
  const orbitRef = useRef<SVGSVGElement | null>(null);
  const [hoveredVault, setHoveredVault] = useState<{
    label: string;
    broker: string;
    capital: number;
    freeMargin: number;
    color: string;
  } | null>(null);

  const vaultSlices = useMemo(() => {
    const items = accounts
      .map((acc, idx) => {
        const m = margins[acc.id];
        const free = Number(m?.availableCash ?? acc.cashBalance ?? 0);
        const hold = Number(acc.holdingsValue ?? 0);
        const capital = Math.max(0, hold + free);
        return {
          id: acc.id,
          label: acc.label || acc.id,
          broker: acc.broker,
          capital,
          freeMargin: free,
          connected: acc.status === 'connected',
          color: VAULT_PALETTE[idx % VAULT_PALETTE.length],
        };
      })
      .filter((x) => x.capital > 0);

    if (items.length === 0) return { arcs: [], total: 0 };

    const total = items.reduce((s, i) => s + i.capital, 0);
    const pie = d3
      .pie<typeof items[number]>()
      .value((d) => d.capital)
      .padAngle(0.035)
      .sort(null);

    const arcGen = d3
      .arc<d3.PieArcDatum<typeof items[number]>>()
      .innerRadius(42)
      .outerRadius(62)
      .cornerRadius(5);

    const innerArcGen = d3
      .arc<d3.PieArcDatum<typeof items[number]>>()
      .innerRadius(30)
      .outerRadius(37)
      .cornerRadius(3);

    const arcs = pie(items).map((d) => ({
      ...d.data,
      path: arcGen(d) || '',
      innerPath: innerArcGen(d) || '',
      pct: total > 0 ? (d.data.capital / total) * 100 : 0,
    }));

    return { arcs, total };
  }, [accounts, margins]);

  useEffect(() => {
    if (!orbitRef.current || vaultSlices.arcs.length === 0) return;
    const paths = orbitRef.current.querySelectorAll('.dash-orbit-arc');
    anime.remove(paths);
    anime({
      targets: paths,
      opacity: [0, 1],
      scale: [0.85, 1],
      delay: anime.stagger(55),
      duration: 600,
      easing: 'easeOutElastic(1, 0.8)',
    });
  }, [vaultSlices]);

  // ── Widget C: D3 Diverging Momentum & P&L Spectrum ──────────────────────
  const [momentumMode, setMomentumMode] = useState<'pct' | 'pnl'>('pnl');
  const momentumRef = useRef<HTMLDivElement | null>(null);

  const momentumBars = useMemo(() => {
    if (normalizedHoldings.length === 0) return [];
    const sorted = [...normalizedHoldings]
      .sort((a, b) =>
        momentumMode === 'pnl'
          ? Math.abs(b.pnl) - Math.abs(a.pnl)
          : Math.abs(b.dayPct) - Math.abs(a.dayPct)
      )
      .slice(0, 6);

    const maxAbs = Math.max(
      1,
      ...sorted.map((d) => Math.abs(momentumMode === 'pnl' ? d.pnl : d.dayPct))
    );

    const scale = d3.scaleLinear().domain([0, maxAbs]).range([8, 100]);
    return sorted.map((d) => {
      const metric = momentumMode === 'pnl' ? d.pnl : d.dayPct;
      return {
        ...d,
        metric,
        widthPct: scale(Math.abs(metric)),
        isPos: metric >= 0,
      };
    });
  }, [normalizedHoldings, momentumMode]);

  useEffect(() => {
    if (!momentumRef.current || momentumBars.length === 0) return;
    const fills = momentumRef.current.querySelectorAll('.dash-momentum-fill');
    anime.remove(fills);
    anime({
      targets: fills,
      scaleX: [0, 1],
      opacity: [0.2, 1],
      delay: anime.stagger(40),
      duration: 520,
      easing: 'easeOutQuart',
    });
  }, [momentumBars]);

  const activeVaultDisplay = hoveredVault || vaultSlices.arcs[0] || null;

  return (
    <section
      className="dash-advanced-widgets-grid"
      aria-label="Advanced Portfolio Telemetry Widgets"
    >
      {/* 1. D3 Holdings Heat-Treemap */}
      <div className="dash-widget-card dash-adv-card">
        <div className="dash-widget-head">
          <span className="dash-widget-kicker" style={{ color: '#f43f5e', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Flame size={13} />
            HOLDINGS HEATMAP
          </span>
          <span className="dash-widget-pill mono">
            {hoveredTile
              ? `${hoveredTile.sym} · ${hoveredTile.pct >= 0 ? '+' : ''}${hoveredTile.pct.toFixed(1)}%`
              : `${treemapRects.length} Top Positions`}
          </span>
        </div>

        {treemapRects.length === 0 ? (
          <div className="dash-widget-empty">
            Live holdings required to render interactive position heatmap.
          </div>
        ) : (
          <div className="dash-treemap-wrap" ref={treemapRef}>
            <svg viewBox="0 0 320 176" className="dash-treemap-svg" role="img" aria-label="Holdings Value and P&L Heatmap">
              {treemapRects.map((tile) => {
                const bg = getHeatColor(tile.pct);
                const showLabel = tile.w >= 44 && tile.h >= 28;
                const showPct = tile.w >= 54 && tile.h >= 40;
                return (
                  <g
                    key={tile.sym}
                    className="dash-treemap-tile"
                    style={{ transformOrigin: `${tile.x0 + tile.w / 2}px ${tile.y0 + tile.h / 2}px`, cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredTile(tile)}
                    onMouseLeave={() => setHoveredTile(null)}
                    onClick={() => navigate('/trading/terminal', { state: { symbol: tile.sym } })}
                  >
                    <rect
                      x={tile.x0}
                      y={tile.y0}
                      width={tile.w}
                      height={tile.h}
                      rx={5}
                      fill={bg}
                      fillOpacity={0.86}
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth={1}
                    />
                    {showLabel && (
                      <text
                        x={tile.x0 + 6}
                        y={tile.y0 + 15}
                        fill="#ffffff"
                        fontSize={tile.w > 78 ? '10.5' : '9'}
                        fontWeight="800"
                        fontFamily="var(--font-mono, monospace)"
                      >
                        {tile.sym.slice(0, tile.w > 78 ? 10 : 6)}
                      </text>
                    )}
                    {showPct && (
                      <text
                        x={tile.x0 + 6}
                        y={tile.y0 + 28}
                        fill="rgba(255,255,255,0.9)"
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono, monospace)"
                      >
                        {tile.pct >= 0 ? '+' : ''}{tile.pct.toFixed(1)}%
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="dash-adv-foot">
              <span className="dash-adv-foot-note">
                {hoveredTile
                  ? `${hoveredTile.sym}: ${formatCurrency(hoveredTile.val)} (${hoveredTile.weight.toFixed(1)}% wt)`
                  : 'Area = Position Value · Colour = Return %'}
              </span>
              <span className="dash-adv-foot-action">
                Trade <ArrowUpRight size={11} />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 2. D3 Radial Multi-Vault Capital Orbit */}
      <div className="dash-widget-card dash-adv-card">
        <div className="dash-widget-head">
          <span className="dash-widget-kicker" style={{ color: '#06b6d4', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Orbit size={13} />
            VAULT CAPITAL ORBIT
          </span>
          <span className="dash-widget-pill mono">
            {accounts.length} Vaults
          </span>
        </div>

        {vaultSlices.arcs.length === 0 ? (
          <div className="dash-widget-empty">
            Connect family broker accounts to inspect capital &amp; margin orbit.
          </div>
        ) : (
          <div className="dash-orbit-layout">
            <svg
              ref={orbitRef}
              viewBox="-72 -72 144 144"
              className="dash-orbit-svg"
              role="img"
              aria-label="Family Vault Capital Orbit"
            >
              {vaultSlices.arcs.map((arc) => (
                <g
                  key={arc.id}
                  className="dash-orbit-arc"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredVault(arc)}
                  onMouseLeave={() => setHoveredVault(null)}
                >
                  <path
                    d={arc.path}
                    fill={arc.color}
                    fillOpacity={hoveredVault && hoveredVault.label !== arc.label ? 0.35 : 0.92}
                  />
                  <path
                    d={arc.innerPath}
                    fill={arc.connected ? '#10b981' : '#f59e0b'}
                    fillOpacity={0.75}
                  />
                </g>
              ))}
              <text
                x="0"
                y="-4"
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="10.5"
                fontWeight="800"
                fontFamily="var(--font-mono, monospace)"
              >
                {activeVaultDisplay ? activeVaultDisplay.label.slice(0, 8) : 'FAMILY'}
              </text>
              <text
                x="0"
                y="10"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="var(--font-mono, monospace)"
              >
                {activeVaultDisplay ? formatCurrency(activeVaultDisplay.capital) : ''}
              </text>
            </svg>

            <div className="dash-orbit-legend">
              {vaultSlices.arcs.slice(0, 5).map((arc) => (
                <div
                  key={arc.id}
                  className="dash-orbit-legend-row"
                  onMouseEnter={() => setHoveredVault(arc)}
                  onMouseLeave={() => setHoveredVault(null)}
                >
                  <span className="dash-legend-dot" style={{ background: arc.color }} />
                  <span className="dash-orbit-name">{arc.label}</span>
                  <span className="mono dash-orbit-pct">{arc.pct.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. D3 Diverging Momentum & P&L Pulse */}
      <div className="dash-widget-card dash-adv-card">
        <div className="dash-widget-head">
          <span className="dash-widget-kicker" style={{ color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <BarChart3 size={13} />
            ALPHA MOMENTUM PULSE
          </span>
          <div className="dash-momentum-toggle" role="group" aria-label="Momentum metric">
            <button
              type="button"
              className={momentumMode === 'pnl' ? 'active' : ''}
              onClick={() => setMomentumMode('pnl')}
            >
              ₹ P&amp;L
            </button>
            <button
              type="button"
              className={momentumMode === 'pct' ? 'active' : ''}
              onClick={() => setMomentumMode('pct')}
            >
              Day %
            </button>
          </div>
        </div>

        {momentumBars.length === 0 ? (
          <div className="dash-widget-empty">
            No live equity P&amp;L bars available yet.
          </div>
        ) : (
          <div className="dash-momentum-list" ref={momentumRef}>
            {momentumBars.map((item) => (
              <button
                key={item.sym}
                type="button"
                className="dash-momentum-row"
                onClick={() => navigate('/trading/terminal', { state: { symbol: item.sym } })}
              >
                <span className="dash-momentum-sym">{item.sym}</span>
                <span className="dash-momentum-track">
                  <span
                    className={`dash-momentum-fill ${item.isPos ? 'pos' : 'neg'}`}
                    style={{ width: `${item.widthPct}%` }}
                  />
                </span>
                <span className={`mono dash-momentum-val ${item.isPos ? 'profit' : 'loss'}`}>
                  {momentumMode === 'pnl'
                    ? `${item.metric >= 0 ? '+' : '-'}${formatCurrency(Math.abs(item.metric))}`
                    : `${item.metric >= 0 ? '+' : ''}${item.metric.toFixed(1)}%`}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
