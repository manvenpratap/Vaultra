import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import anime from 'animejs';
import {
  Flame,
  Orbit,
  BarChart3,
  Sun,
  Layers,
  ArrowUpRight,
  SlidersHorizontal,
  Eye,
  EyeOff,
  RotateCcw,
  GripVertical,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Account, MarginInfo } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import './DashboardAdvancedWidgets.css';

interface HoldingItem {
  symbol?: string;
  tradingsymbol?: string;
  current_value?: number;
  currentValue?: number;
  quantity?: number;
  qty?: number;
  last_price?: number;
  ltp?: number;
  currentPrice?: number;
  current_price?: number;
  pnl?: number;
  unrealized_pnl?: number;
  pnl_pct?: number;
  pnlPercentage?: number;
  pnlPct?: number;
  day_change_pct?: number;
  broker?: string;
  accountId?: string;
  account_id?: string;
}

interface DashboardAdvancedWidgetsProps {
  holdings: HoldingItem[];
  accounts: Account[];
  margins: Record<string, MarginInfo>;
}

type WidgetId = 'heatmap' | 'orbit' | 'momentum' | 'sunburst' | 'vault_matrix';

interface WidgetConfig {
  id: WidgetId;
  label: string;
  color: string;
  visible: boolean;
}

const DEFAULT_WIDGET_DECK: WidgetConfig[] = [
  { id: 'heatmap', label: 'Holdings Heatmap', color: '#f43f5e', visible: true },
  { id: 'orbit', label: 'Vault Capital Orbit', color: '#06b6d4', visible: true },
  { id: 'momentum', label: 'Alpha Momentum', color: '#8b5cf6', visible: true },
  { id: 'sunburst', label: 'Alpha Tier Sunburst', color: '#f59e0b', visible: true },
  { id: 'vault_matrix', label: 'Vault Margin Matrix', color: '#10b981', visible: true },
];

const DECK_STORAGE_KEY = 'vaultra_home_widget_deck_v1';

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

function loadSavedDeck(): WidgetConfig[] {
  try {
    const raw = localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGET_DECK;
    const parsed = JSON.parse(raw) as Array<{ id: WidgetId; visible: boolean }>;
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_WIDGET_DECK;
    const map = new Map(DEFAULT_WIDGET_DECK.map((w) => [w.id, w]));
    const restored: WidgetConfig[] = [];
    for (const item of parsed) {
      const def = map.get(item.id);
      if (def) {
        restored.push({ ...def, visible: Boolean(item.visible) });
        map.delete(item.id);
      }
    }
    for (const rem of map.values()) {
      restored.push(rem);
    }
    return restored;
  } catch {
    return DEFAULT_WIDGET_DECK;
  }
}

function WidgetCardShell({
  id,
  label,
  className,
  dragProps,
  reorderBar,
  children,
}: {
  id: WidgetId;
  label: string;
  className: string;
  dragProps: Record<string, any>;
  reorderBar: React.ReactNode;
  children: () => React.ReactNode;
}) {
  return (
    <div
      className={className}
      data-widget-copy={`vaultra-${id}`}
      data-widget-label={label}
      {...dragProps}
    >
      {reorderBar}
      {children()}
    </div>
  );
}

export function DashboardAdvancedWidgets({
  holdings,
  accounts,
  margins,
}: DashboardAdvancedWidgetsProps) {
  const navigate = useNavigate();

  // ── Notion-Style Customizable Deck State ────────────────────────────────
  const [deck, setDeck] = useState<WidgetConfig[]>(loadSavedDeck);
  const [customizing, setCustomizing] = useState(false);
  const [draggedId, setDraggedId] = useState<WidgetId | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        DECK_STORAGE_KEY,
        JSON.stringify(deck.map((w) => ({ id: w.id, visible: w.visible })))
      );
    } catch {
      // ignore storage quota errors
    }
  }, [deck]);

  const toggleWidget = (id: WidgetId) => {
    setDeck((prev) => prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)));
  };

  const moveWidget = (id: WidgetId, dir: -1 | 1) => {
    setDeck((prev) => {
      const idx = prev.findIndex((w) => w.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleDrop = (targetId: WidgetId) => {
    if (!draggedId || draggedId === targetId) return;
    setDeck((prev) => {
      const fromIdx = prev.findIndex((w) => w.id === draggedId);
      const toIdx = prev.findIndex((w) => w.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
    setDraggedId(null);
  };

  // ── 1. Normalized Holdings ──────────────────────────────────────────────
  const normalizedHoldings = useMemo(() => {
    return holdings
      .map((h) => {
        const sym = String(h.symbol || h.tradingsymbol || '').trim();
        const qty = Number(h.quantity ?? h.qty ?? 0);
        const ltp = Number(h.last_price ?? h.ltp ?? h.currentPrice ?? h.current_price ?? 0);
        const val = Number(h.current_value ?? h.currentValue ?? qty * ltp);
        const pct = Number(h.pnl_pct ?? h.pnlPercentage ?? h.pnlPct ?? h.day_change_pct ?? 0);
        const dayPct = Number(h.day_change_pct ?? h.pnl_pct ?? h.pnlPercentage ?? h.pnlPct ?? 0);
        const pnl = Number(h.pnl ?? h.unrealized_pnl ?? 0);
        const broker = String(h.broker || h.accountId || h.account_id || 'VAULT').toUpperCase();
        return { sym, val, pct, dayPct, pnl, broker };
      })
      .filter((x) => x.sym && Number.isFinite(x.val) && x.val > 0)
      .sort((a, b) => b.val - a.val);
  }, [holdings]);

  const totalHoldingsValue = useMemo(
    () => normalizedHoldings.reduce((acc, h) => acc + h.val, 0),
    [normalizedHoldings]
  );

  // ── Widget 1: D3 Holdings Heat-Treemap ──────────────────────────────────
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
  }, [treemapRects, deck]);

  // ── Widget 2: D3 Multi-Vault Radial Capital Orbit ───────────────────────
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
          usedMargin: Number(m?.usedMargin ?? 0),
          holdingsValue: hold,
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
  }, [vaultSlices, deck]);

  // ── Widget 3: D3 Diverging Momentum & P&L Pulse ─────────────────────────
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
  }, [momentumBars, deck]);

  // ── Widget 4: D3 Alpha Tier & Holdings Sunburst ─────────────────────────
  const sunburstRef = useRef<SVGSVGElement | null>(null);
  const [hoveredArc, setHoveredArc] = useState<{
    name: string;
    val: number;
    pct: number;
    isLeaf: boolean;
  } | null>(null);

  const sunburstNodes = useMemo(() => {
    if (normalizedHoldings.length === 0) return [];
    const TIER_META: Record<string, { color: string }> = {
      'Strong Alpha (≥10%)': { color: '#10b981' },
      'Compounders (0–10%)': { color: '#06b6d4' },
      'Mild Dip (-5–0%)': { color: '#f59e0b' },
      'Drawdown (< -5%)': { color: '#f43f5e' },
    };
    const getTier = (pct: number) => {
      if (pct >= 10) return 'Strong Alpha (≥10%)';
      if (pct >= 0) return 'Compounders (0–10%)';
      if (pct >= -5) return 'Mild Dip (-5–0%)';
      return 'Drawdown (< -5%)';
    };

    const grouped = new Map<string, typeof normalizedHoldings>();
    for (const h of normalizedHoldings.slice(0, 16)) {
      const tier = getTier(h.pct);
      const list = grouped.get(tier) || [];
      list.push(h);
      grouped.set(tier, list);
    }

    const children = Array.from(grouped.entries()).map(([tier, items]) => ({
      name: tier,
      children: items.map((i) => ({ name: i.sym, value: i.val, pct: i.pct })),
    }));

    const root = d3
      .hierarchy<any>({ name: 'Portfolio', children })
      .sum((d: any) => d.value || 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const partition = d3.partition<any>().size([2 * Math.PI, 68]);
    partition(root);

    const arcGen = d3
      .arc<d3.HierarchyRectangularNode<any>>()
      .startAngle((d) => d.x0)
      .endAngle((d) => d.x1)
      .padAngle((d) => Math.min((d.x1 - d.x0) / 2, 0.02))
      .innerRadius((d) => (d.depth === 1 ? 26 : 47))
      .outerRadius((d) => (d.depth === 1 ? 45 : 68))
      .cornerRadius(3);

    const rootVal = root.value || 1;
    return root
      .descendants()
      .filter((d) => d.depth > 0)
      .map((d: any) => {
        const tierName = d.depth === 1 ? d.data.name : d.parent?.data?.name;
        const baseColor = TIER_META[tierName]?.color || '#6366f1';
        return {
          name: String(d.data.name),
          val: Number(d.value || 0),
          pct: (Number(d.value || 0) / rootVal) * 100,
          depth: d.depth as number,
          isLeaf: d.depth === 2,
          color: baseColor,
          opacity: d.depth === 1 ? 0.92 : 0.68,
          path: arcGen(d) || '',
        };
      });
  }, [normalizedHoldings]);

  useEffect(() => {
    if (!sunburstRef.current || sunburstNodes.length === 0) return;
    const arcs = sunburstRef.current.querySelectorAll('.dash-sunburst-arc');
    anime.remove(arcs);
    anime({
      targets: arcs,
      opacity: [0, 1],
      scale: [0.9, 1],
      delay: anime.stagger(18),
      duration: 460,
      easing: 'easeOutCubic',
    });
  }, [sunburstNodes, deck]);

  // ── Widget 5: Vault Margin Matrix Animation ─────────────────────────────
  const matrixRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!matrixRef.current || vaultSlices.arcs.length === 0) return;
    const bars = matrixRef.current.querySelectorAll('.dash-matrix-bar-fill');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      delay: anime.stagger(45),
      duration: 500,
      easing: 'easeOutQuart',
    });
  }, [vaultSlices, deck]);

  const activeVaultDisplay = hoveredVault || vaultSlices.arcs[0] || null;
  const visibleDeck = deck.filter((w) => w.visible);

  const renderWidget = (w: WidgetConfig) => {
    const dragProps = customizing
      ? {
          draggable: true,
          onDragStart: () => setDraggedId(w.id),
          onDragOver: (e: React.DragEvent) => e.preventDefault(),
          onDrop: () => handleDrop(w.id),
        }
      : {};

    const reorderBar = customizing ? (
      <div className="dash-adv-reorder-strip">
        <span className="dash-adv-drag-handle">
          <GripVertical size={12} /> Drag or move
        </span>
        <div className="dash-adv-reorder-btns">
          <button type="button" onClick={() => moveWidget(w.id, -1)} aria-label={`Move ${w.label} left`}>
            <ChevronLeft size={13} />
          </button>
          <button type="button" onClick={() => moveWidget(w.id, 1)} aria-label={`Move ${w.label} right`}>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    ) : null;

    if (w.id === 'heatmap') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker" style={{ color: '#f43f5e', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Flame size={13} />
              HOLDINGS HEATMAP
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span className="dash-widget-pill mono">
                {hoveredTile
                  ? `${hoveredTile.sym} · ${hoveredTile.pct >= 0 ? '+' : ''}${hoveredTile.pct.toFixed(1)}%`
                  : `${treemapRects.length} Top Positions`}
              </span>
            </div>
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
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'orbit') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker" style={{ color: '#06b6d4', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Orbit size={13} />
              VAULT CAPITAL ORBIT
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span className="dash-widget-pill mono">{accounts.length} Vaults</span>
            </div>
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
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'momentum') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker" style={{ color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <BarChart3 size={13} />
              ALPHA MOMENTUM PULSE
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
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
          </div>

          {momentumBars.length === 0 ? (
            <div className="dash-widget-empty">No live equity P&amp;L bars available yet.</div>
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
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'sunburst') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker" style={{ color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Sun size={13} />
              ALPHA TIER SUNBURST
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span className="dash-widget-pill mono">
                {hoveredArc ? `${hoveredArc.name} · ${hoveredArc.pct.toFixed(1)}%` : 'Return Regimes'}
              </span>
            </div>
          </div>

          {sunburstNodes.length === 0 ? (
            <div className="dash-widget-empty">Live holdings needed to render alpha tier sunburst.</div>
          ) : (
            <div className="dash-orbit-layout">
              <svg
                ref={sunburstRef}
                viewBox="-72 -72 144 144"
                className="dash-orbit-svg"
                role="img"
                aria-label="Alpha Tier and Holdings Sunburst"
              >
                {sunburstNodes.map((node, i) => (
                  <path
                    key={`${node.depth}-${node.name}-${i}`}
                    d={node.path}
                    className="dash-sunburst-arc"
                    fill={node.color}
                    fillOpacity={node.opacity}
                    stroke="var(--bg-card)"
                    strokeWidth={0.8}
                    style={{ cursor: node.isLeaf ? 'pointer' : 'default' }}
                    onMouseEnter={() => setHoveredArc(node)}
                    onMouseLeave={() => setHoveredArc(null)}
                    onClick={() => {
                      if (node.isLeaf) navigate('/trading/terminal', { state: { symbol: node.name } });
                    }}
                  />
                ))}
                <text
                  x="0"
                  y="-3"
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="9.5"
                  fontWeight="800"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {hoveredArc ? hoveredArc.name.slice(0, 8) : 'ALPHA'}
                </text>
                <text
                  x="0"
                  y="9"
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="8"
                  fontWeight="700"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {hoveredArc ? formatCurrency(hoveredArc.val) : formatCurrency(totalHoldingsValue)}
                </text>
              </svg>

              <div className="dash-orbit-legend">
                {sunburstNodes
                  .filter((n) => n.depth === 1)
                  .slice(0, 4)
                  .map((b) => (
                    <div key={b.name} className="dash-orbit-legend-row">
                      <span className="dash-legend-dot" style={{ background: b.color }} />
                      <span className="dash-orbit-name">{b.name}</span>
                      <span className="mono dash-orbit-pct">{b.pct.toFixed(0)}%</span>
                    </div>
                  ))}
                <div className="dash-adv-foot-note" style={{ fontSize: '10.5px', paddingLeft: '6px' }}>
                  Click outer ring stock to trade
                </div>
              </div>
            </div>
          )}
          </>)}
        </WidgetCardShell>
      );
    }

    // vault_matrix
    return (
      <WidgetCardShell key={w.id} id={w.id} label={w.label} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
        {() => (<>
        <div className="dash-widget-head">
          <span className="dash-widget-kicker" style={{ color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Layers size={13} />
            VAULT MARGIN MATRIX
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span className="dash-widget-pill mono">Live Liquidity</span>
          </div>
        </div>

        {vaultSlices.arcs.length === 0 ? (
          <div className="dash-widget-empty">Connect accounts to monitor vault cash &amp; margin.</div>
        ) : (
          <div className="dash-matrix-list" ref={matrixRef}>
            {vaultSlices.arcs.slice(0, 5).map((v) => {
              const totalCashPool = Math.max(1, v.freeMargin + v.usedMargin);
              const utilPct = Math.min(100, Math.round((v.usedMargin / totalCashPool) * 100));
              return (
                <button
                  key={v.id}
                  type="button"
                  className="dash-matrix-row"
                  onClick={() => navigate('/vaults/accounts')}
                >
                  <div className="dash-matrix-top">
                    <span className="dash-matrix-name">
                      <span className="dash-legend-dot" style={{ background: v.color }} />
                      {v.label}
                    </span>
                    <span className="mono dash-matrix-cash">{formatCurrency(v.freeMargin)} free</span>
                  </div>
                  <div className="dash-matrix-bar-bg">
                    <div
                      className="dash-matrix-bar-fill"
                      style={{
                        width: `${Math.max(8, 100 - utilPct)}%`,
                        background: `linear-gradient(90deg, ${v.color}, #10b981)`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
        </>)}
      </WidgetCardShell>
    );
  };

  return (
    <section className="dash-widget-studio" aria-label="Modular Portfolio Widget Deck">
      <div className="dash-widget-studio-bar">
        <div className="dash-studio-title-group">
          <span className="dash-studio-pill">LIVE WIDGET DECK</span>
          <span className="dash-studio-sub">Interactive D3 + Anime.js telemetry</span>
        </div>
        <div className="dash-studio-actions">
          {customizing && (
            <button
              type="button"
              className="dash-studio-btn"
              onClick={() => setDeck(DEFAULT_WIDGET_DECK)}
              title="Reset widget layout"
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
          <button
            type="button"
            className={`dash-studio-btn ${customizing ? 'active' : ''}`}
            onClick={() => setCustomizing((c) => !c)}
          >
            <SlidersHorizontal size={12} /> {customizing ? 'Done' : 'Customize'}
          </button>
        </div>
      </div>

      {customizing && (
        <div className="dash-studio-drawer" role="region" aria-label="Toggle homepage widgets">
          {deck.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`dash-studio-chip ${w.visible ? 'on' : 'off'}`}
              onClick={() => toggleWidget(w.id)}
            >
              <span className="dash-legend-dot" style={{ background: w.color }} />
              <span>{w.label}</span>
              {w.visible ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
          ))}
        </div>
      )}

      {visibleDeck.length === 0 ? (
        <div className="dash-widget-card" style={{ textAlign: 'center', padding: '24px' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
            All widgets are hidden. Click <strong>Customize</strong> above to enable widgets.
          </span>
        </div>
      ) : (
        <div className="dash-advanced-widgets-grid">
          {visibleDeck.map((w) => renderWidget(w))}
        </div>
      )}
    </section>
  );
}
