import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import anime from 'animejs';
import {
  Flame,
  Orbit,
  BarChart3,
  Sun,
  Layers,
  Cpu,
  ShieldAlert,
  Receipt,
  TrendingUp,
  ArrowUpRight,
  SlidersHorizontal,
  Eye,
  EyeOff,
  RotateCcw,
  GripVertical,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Account, MarginInfo, PortfolioDailySummary } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { prefersReducedMotion } from '../../utils/motionBudget';
import {
  CapitalSpectrumCardContent,
  MoodFlowCardContent,
  PortfolioMoversCardContent,
} from './DashboardSpectrumBento';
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
  algoStatus?: any | null;
  paperPositions?: any | null;
  markovRegime?: any | null;
  analyzerData?: any | null;
  taxHarvestData?: any | null;
  dailySummary?: PortfolioDailySummary | null;
  eqVal?: number;
  mfVal?: number;
  totalAvailableCash?: number;
  totalUsedMargin?: number;
  fiiDiiData?: any | null;
  marketMoodData?: any | null;
}

type WidgetId =
  | 'daily_pnl'
  | 'capital_spectrum'
  | 'portfolio_movers'
  | 'mood_flow'
  | 'heatmap'
  | 'orbit'
  | 'momentum'
  | 'sunburst'
  | 'vault_matrix'
  | 'algo_engine'
  | 'markov_risk'
  | 'wealth_tax';

interface WidgetConfig {
  id: WidgetId;
  label: string;
  color: string;
  visible: boolean;
}

const DEFAULT_WIDGET_DECK: WidgetConfig[] = [
  { id: 'daily_pnl', label: 'Daily Gain & Loss', color: '#10b981', visible: true },
  { id: 'capital_spectrum', label: 'Capital Spectrum', color: '#6366f1', visible: true },
  { id: 'portfolio_movers', label: 'Portfolio Movers', color: '#10b981', visible: true },
  { id: 'mood_flow', label: 'Mood & FII/DII Flow', color: '#f59e0b', visible: true },
  { id: 'heatmap', label: 'Holdings Heatmap', color: '#f43f5e', visible: true },
  { id: 'sunburst', label: 'Alpha Tier Sunburst', color: '#f59e0b', visible: true },
  { id: 'momentum', label: 'Alpha Momentum', color: '#8b5cf6', visible: true },
  { id: 'orbit', label: 'Vault Capital Orbit', color: '#06b6d4', visible: true },
  { id: 'vault_matrix', label: 'Vault Margin Matrix', color: '#10b981', visible: true },
  { id: 'algo_engine', label: '12 Algos Engine', color: '#6366f1', visible: true },
  { id: 'markov_risk', label: 'Markov Regime & Risk', color: '#ec4899', visible: true },
  { id: 'wealth_tax', label: 'Yield, SIP & Tax Hub', color: '#14b8a6', visible: true },
];

const DECK_STORAGE_KEY = 'vaultra_home_widget_deck_v4';

const VAULT_PALETTE = [
  '#6366f1', // Indigo
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Rose-Pink
  '#8b5cf6', // Violet
];

const VAULT_GRADIENTS = [
  ['#6366f1', '#06b6d4'],
  ['#06b6d4', '#10b981'],
  ['#10b981', '#34d399'],
  ['#f59e0b', '#f97316'],
  ['#ec4899', '#8b5cf6'],
  ['#8b5cf6', '#6366f1'],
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
  accentColor,
  className,
  dragProps,
  reorderBar,
  children,
}: {
  id: WidgetId;
  label: string;
  accentColor: string;
  className: string;
  dragProps: Record<string, any>;
  reorderBar: React.ReactNode;
  children: () => React.ReactNode;
}) {
  return (
    <div
      className={className}
      style={{ '--w-accent': accentColor } as React.CSSProperties}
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
  algoStatus,
  paperPositions,
  markovRegime,
  analyzerData,
  taxHarvestData = null,
  dailySummary = null,
  eqVal = 0,
  mfVal = 0,
  totalAvailableCash = 0,
  totalUsedMargin = 0,
  fiiDiiData = null,
  marketMoodData = null,
}: DashboardAdvancedWidgetsProps) {
  const navigate = useNavigate();

  // ── Notion-Style Customizable Deck State ────────────────────────────────
  const [deck, setDeck] = useState<WidgetConfig[]>(loadSavedDeck);
  const [customizing, setCustomizing] = useState(false);
  const [draggedId, setDraggedId] = useState<WidgetId | null>(null);
  const [dailyView, setDailyView] = useState<'movers' | 'vaults'>('movers');
  const dailyBodyRef = useRef<HTMLDivElement | null>(null);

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
      .size([320, 158])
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

  const animatedDeckRefs = useRef<{ treemap?: boolean; orbit?: boolean; sunburst?: boolean }>({});

  useEffect(() => {
    if (!treemapRef.current || treemapRects.length === 0 || animatedDeckRefs.current.treemap || prefersReducedMotion()) return;
    animatedDeckRefs.current.treemap = true;
    const nodes = treemapRef.current.querySelectorAll('.dash-treemap-tile');
    anime.remove(nodes);
    anime({
      targets: nodes,
      opacity: [0, 1],
      scale: [0.94, 1],
      delay: anime.stagger(20),
      duration: 240,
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
      .innerRadius(44)
      .outerRadius(61)
      .cornerRadius(6);

    const innerArcGen = d3
      .arc<d3.PieArcDatum<typeof items[number]>>()
      .innerRadius(34)
      .outerRadius(39)
      .cornerRadius(3);

    const satRadius = 67;
    const arcs = pie(items).map((d, idx) => {
      const mid = (d.startAngle + d.endAngle) / 2 - Math.PI / 2;
      const grad = VAULT_GRADIENTS[idx % VAULT_GRADIENTS.length];
      return {
        ...d.data,
        gradId: `vaultOrbitGrad${idx}`,
        gradStart: grad[0],
        gradEnd: grad[1],
        path: arcGen(d) || '',
        innerPath: innerArcGen(d) || '',
        satX: satRadius * Math.cos(mid),
        satY: satRadius * Math.sin(mid),
        pct: total > 0 ? (d.data.capital / total) * 100 : 0,
      };
    });

    const totalFree = items.reduce((s, i) => s + i.freeMargin, 0);
    const totalHold = items.reduce((s, i) => s + i.holdingsValue, 0);
    const totalUsed = items.reduce((s, i) => s + i.usedMargin, 0);
    return { arcs, total, totalFree, totalHold, totalUsed };
  }, [accounts, margins]);

  useEffect(() => {
    if (!orbitRef.current || vaultSlices.arcs.length === 0 || animatedDeckRefs.current.orbit || prefersReducedMotion()) return;
    animatedDeckRefs.current.orbit = true;
    const paths = orbitRef.current.querySelectorAll('.dash-orbit-arc');
    const satDots = orbitRef.current.querySelectorAll('.dash-orbit-sat-dot');
    anime.remove(paths);
    anime({
      targets: paths,
      opacity: [0, 1],
      scale: [0.93, 1],
      delay: anime.stagger(35),
      duration: 260,
      easing: 'easeOutCubic',
    });
    if (satDots.length > 0) {
      anime.remove(satDots);
      anime({
        targets: satDots,
        scale: [0.85, 1],
        opacity: [0, 1],
        delay: anime.stagger(40),
        duration: 240,
        easing: 'easeOutCubic',
      });
    }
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
      .slice(0, 8);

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
    if (!momentumRef.current || momentumBars.length === 0 || prefersReducedMotion()) return;
    const fills = momentumRef.current.querySelectorAll('.dash-momentum-fill');
    anime.remove(fills);
    anime({
      targets: fills,
      scaleX: [0, 1],
      opacity: [0.3, 1],
      delay: anime.stagger(25),
      duration: 240,
      easing: 'easeOutQuart',
    });
  }, [momentumMode]);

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
      'Alpha ≥10%': { color: '#10b981' },
      'Compound 0–10%': { color: '#06b6d4' },
      'Mild Dip -5–0%': { color: '#f59e0b' },
      'Drawdown <-5%': { color: '#f43f5e' },
    };
    const getTier = (pct: number) => {
      if (pct >= 10) return 'Alpha ≥10%';
      if (pct >= 0) return 'Compound 0–10%';
      if (pct >= -5) return 'Mild Dip -5–0%';
      return 'Drawdown <-5%';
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
      .innerRadius((d) => (d.depth === 1 ? 30 : 49))
      .outerRadius((d) => (d.depth === 1 ? 47 : 68))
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
    if (!sunburstRef.current || sunburstNodes.length === 0 || animatedDeckRefs.current.sunburst || prefersReducedMotion()) return;
    animatedDeckRefs.current.sunburst = true;
    const arcs = sunburstRef.current.querySelectorAll('.dash-sunburst-arc');
    anime.remove(arcs);
    anime({
      targets: arcs,
      opacity: [0, 1],
      scale: [0.94, 1],
      delay: anime.stagger(16),
      duration: 240,
      easing: 'easeOutCubic',
    });
  }, [sunburstNodes, deck]);

  // ── Widget 5: Deck Cascade, Summary KPI & Regime Bar Animations ─────────
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const deckGridRef = useRef<HTMLDivElement | null>(null);
  const [marginChartMode, setMarginChartMode] = useState<'stack' | 'liquidity'>('stack');
  const [hoveredMatrixVault, setHoveredMatrixVault] = useState<string | null>(null);
  const [algoChartMode, setAlgoChartMode] = useState<'wheel' | 'blotter'>('wheel');
  const [hoveredAlgoSlot, setHoveredAlgoSlot] = useState<string | null>(null);
  const [markovChartMode, setMarkovChartMode] = useState<'graph' | 'timeline'>('graph');
  const [hoveredMarkovState, setHoveredMarkovState] = useState<string | null>(null);
  const [wealthTaxMode, setWealthTaxMode] = useState<'overview' | 'sip_tax'>('overview');
  const [hoveredWealthSlice, setHoveredWealthSlice] = useState<string | null>(null);

  const vaultMatrixViz = useMemo(() => {
    const rows = vaultSlices.arcs.slice(0, 6).map((v) => {
      const liqPool = Math.max(0, v.freeMargin + v.usedMargin);
      const totalCap = Math.max(0, v.holdingsValue + liqPool);
      const utilPct = liqPool > 0 ? Math.min(100, (v.usedMargin / liqPool) * 100) : 0;
      return {
        ...v,
        liqPool,
        totalCap,
        utilPct,
      };
    });

    const maxScale =
      marginChartMode === 'stack'
        ? Math.max(1, ...rows.map((r) => r.totalCap))
        : Math.max(1, ...rows.map((r) => r.liqPool));

    const chartLeft = 74;
    const chartWidth = 214;
    const rightLabelX = chartLeft + chartWidth + 8;
    const rowHeight = 22;
    const topPad = 14;
    const xScale = d3.scaleLinear().domain([0, maxScale]).range([0, chartWidth]);

    const totalFree = vaultSlices.totalFree ?? 0;
    const totalUsed = vaultSlices.totalUsed ?? 0;
    const pooledPool = Math.max(1, totalFree + totalUsed);
    const usedRatio = Math.min(1, Math.max(0, totalUsed / pooledPool));
    const gaugeAngleScale = d3.scaleLinear().domain([0, 1]).range([-Math.PI / 2, Math.PI / 2]);
    const gaugeBgPath =
      d3.arc<any>()({ innerRadius: 36, outerRadius: 48, startAngle: -Math.PI / 2, endAngle: Math.PI / 2, cornerRadius: 4 }) || '';
    const gaugeUsedPath =
      usedRatio > 0
        ? d3.arc<any>()({
            innerRadius: 36,
            outerRadius: 48,
            startAngle: -Math.PI / 2,
            endAngle: gaugeAngleScale(usedRatio),
            cornerRadius: 4,
          }) || ''
        : '';

    return {
      rows: rows.map((r, i) => {
        const y = topPad + i * rowHeight;
        const holdW = marginChartMode === 'stack' ? xScale(Math.max(0, r.holdingsValue)) : 0;
        const freeW = xScale(Math.max(0, r.freeMargin));
        const usedW = xScale(Math.max(0, r.usedMargin));
        return { ...r, y, holdW, freeW, usedW };
      }),
      ticks: [0, 0.5, 1].map((t) => ({
        x: chartLeft + chartWidth * t,
        val: maxScale * t,
      })),
      svgHeight: Math.max(118, topPad + rows.length * rowHeight + 18),
      chartLeft,
      chartWidth,
      rightLabelX,
      utilOverall: (totalUsed / pooledPool) * 100,
      gaugeBgPath,
      gaugeUsedPath,
    };
  }, [vaultSlices, marginChartMode]);

  const algoEngineViz = useMemo(() => {
    const activeCodes = new Set<string>(
      (Array.isArray(algoStatus?.today_active_strategies) ? algoStatus.today_active_strategies : []).map((s: any) =>
        typeof s === 'string' ? s : String(s?.code || s?.strategy_code || '')
      )
    );
    const positions = Array.isArray(paperPositions?.positions) ? paperPositions.positions : [];
    const byCode = new Map<
      string,
      {
        code: string;
        name: string;
        index: string;
        openCount: number;
        closedCount: number;
        notional: number;
        pnl: number;
        lots: number;
      }
    >();

    for (const p of positions) {
      const code = String(p?.strategy_code || 'UNKNOWN');
      const cur = byCode.get(code) || {
        code,
        name: String(p?.strategy_name || code),
        index: String(p?.index || ''),
        openCount: 0,
        closedCount: 0,
        notional: 0,
        pnl: 0,
        lots: 0,
      };
      const cost = Number(p?.entry_price || 0) * Number(p?.qty || 0);
      cur.notional += cost;
      cur.lots += Number(p?.lots || 0);
      cur.pnl += Number(p?.pnl || 0);
      if (p?.status === 'OPEN') cur.openCount += 1;
      else cur.closedCount += 1;
      byCode.set(code, cur);
    }

    const codes = Array.from({ length: 12 }, (_, i) => `IA-${i + 1}`);
    const pie = d3.pie<string>().value(() => 1).sort(null);
    const slotArcGen = d3.arc<d3.PieArcDatum<string>>().innerRadius(42).outerRadius(63).padAngle(0.055).cornerRadius(3);

    const sectors = pie(codes).map((d) => {
      const code = d.data;
      const stats = byCode.get(code);
      const isActive = activeCodes.has(code);
      let stateLabel = 'Standby';
      let color = 'color-mix(in srgb, var(--text-muted) 26%, transparent)';
      let opacity = 0.72;
      if (stats?.openCount) {
        stateLabel = `Open (${stats.openCount})`;
        color = '#06b6d4';
        opacity = 1;
      } else if (isActive) {
        stateLabel = 'Active Today';
        color = '#3b82f6';
        opacity = 0.96;
      } else if (stats) {
        stateLabel = stats.pnl > 0 ? 'Profit Settled' : stats.pnl < 0 ? 'Loss Settled' : 'Logged Closed';
        color = stats.pnl > 0 ? '#10b981' : stats.pnl < 0 ? '#f43f5e' : '#6366f1';
        opacity = 0.92;
      }
      return {
        code,
        stats,
        isActive,
        stateLabel,
        color,
        opacity,
        path: slotArcGen(d) || '',
        centroid: slotArcGen.centroid(d),
      };
    });

    const closedTrades = Number(paperPositions?.closed_count ?? algoStatus?.promotion_readiness?.closed_paper_trades ?? 0);
    const gatePct = Math.min(1, Math.max(0, closedTrades / 3));
    const gateTrackPath = d3.arc<any>()({ innerRadius: 34, outerRadius: 37.5, startAngle: 0, endAngle: 2 * Math.PI }) || '';
    const gateFillPath =
      gatePct > 0
        ? d3.arc<any>()({
            innerRadius: 34,
            outerRadius: 37.5,
            startAngle: 0,
            endAngle: gatePct * 2 * Math.PI,
            cornerRadius: 2,
          }) || ''
        : '';

    const blotterBarsRaw = Array.from(byCode.values())
      .sort((a, b) => b.notional - a.notional)
      .slice(0, 5);
    const maxNotional = Math.max(1, ...blotterBarsRaw.map((b) => b.notional));
    const blotterScale = d3.scaleLinear().domain([0, maxNotional]).range([6, 100]);
    const blotterBars = blotterBarsRaw.map((b) => ({
      ...b,
      widthPct: blotterScale(b.notional),
    }));

    return {
      sectors,
      loggedCount: byCode.size,
      activeCount: activeCodes.size,
      gateTrackPath,
      gateFillPath,
      closedTrades,
      blotterBars,
    };
  }, [algoStatus, paperPositions]);

  const markovViz = useMemo(() => {
    if (!markovRegime?.available) return null;
    const states: string[] = Array.isArray(markovRegime.states) ? markovRegime.states : ['Bull', 'Chop', 'Bear'];
    const probsObj = markovRegime.current_probabilities || {};
    const matrix: number[][] = Array.isArray(markovRegime.transition_matrix) ? markovRegime.transition_matrix : [];
    const STATE_STYLE: Record<string, { color: string; x: number; y: number; selfLabelX: number; selfLabelY: number; titleY: number }> = {
      Bull: { color: '#10b981', x: 130, y: 34, selfLabelX: 130, selfLabelY: 11, titleY: 61 },
      Chop: { color: '#f59e0b', x: 52, y: 114, selfLabelX: 52, selfLabelY: 144, titleY: 88 },
      Bear: { color: '#f43f5e', x: 208, y: 114, selfLabelX: 208, selfLabelY: 144, titleY: 88 },
    };

    const ringGen = d3.arc<number>().innerRadius(18).outerRadius(22).startAngle(0).endAngle((d) => d).cornerRadius(2);
    const nodes = states.map((st, idx) => {
      const cfg = STATE_STYLE[st] || { color: '#6366f1', x: 130, y: 74, selfLabelX: 130, selfLabelY: 48, titleY: 100 };
      const prob = Math.max(0, Math.min(1, Number(probsObj[st] ?? 0)));
      const stayProb = Number(matrix[idx]?.[idx] ?? 0);
      const durDays = Number(markovRegime.expected_durations_days?.[st] ?? 0);
      const ringBg = ringGen(2 * Math.PI) || '';
      const ringFill = prob > 0.005 ? ringGen(prob * 2 * Math.PI) || '' : '';
      return {
        name: st,
        idx,
        ...cfg,
        prob,
        stayProb,
        durDays,
        ringBg,
        ringFill,
        isCurrent: String(markovRegime.current_regime || '').toLowerCase() === st.toLowerCase(),
      };
    });

    const edges: Array<{
      id: string;
      from: string;
      to: string;
      prob: number;
      pathD: string;
      color: string;
      strokeWidth: number;
    }> = [];
    const strokeScale = d3.scaleLinear().domain([0.005, 0.08]).range([1.2, 3.6]).clamp(true);
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = 0; j < nodes.length; j += 1) {
        if (i === j) continue;
        const p = Number(matrix[i]?.[j] ?? 0);
        if (p < 0.004) continue;
        const src = nodes[i];
        const dst = nodes[j];
        const dx = dst.x - src.x;
        const dy = dst.y - src.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const startR = 24;
        const endR = 25;
        const sx = src.x + ux * startR;
        const sy = src.y + uy * startR;
        const ex = dst.x - ux * endR;
        const ey = dst.y - uy * endR;
        // Offset perpendicular right-hand normal so A->B and B->A arcs stay separated
        const nx = -uy;
        const ny = ux;
        const cx = (sx + ex) / 2 + nx * 16;
        const cy = (sy + ey) / 2 + ny * 16;
        edges.push({
          id: `${src.name}-${dst.name}`,
          from: src.name,
          to: dst.name,
          prob: p,
          pathD: `M ${sx.toFixed(1)},${sy.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`,
          color: src.color,
          strokeWidth: strokeScale(p),
        });
      }
    }

    // Recent live timeline D3 stacked probability area + India VIX spark
    const rawTimeline: any[] = Array.isArray(markovRegime.recent_timeline) ? markovRegime.recent_timeline : [];
    const slice = rawTimeline.slice(-40);
    const tlW = 248;
    const tlH = 92;
    const tlPadL = 6;
    const tlPadTop = 10;
    const tlPadBot = 14;
    const plotW = tlW - tlPadL * 2;
    const plotH = tlH - tlPadTop - tlPadBot;

    const areaPaths: Array<{ key: string; color: string; path: string }> = [];
    let vixPath = '';
    if (slice.length >= 2) {
      const stackInput = slice.map((pt, idx) => ({
        idx,
        Bull: Number(pt?.probs?.Bull ?? 0),
        Chop: Number(pt?.probs?.Chop ?? 0),
        Bear: Number(pt?.probs?.Bear ?? 0),
        vix: Number(pt?.vix_close ?? 0),
      }));
      const xS = d3.scaleLinear().domain([0, stackInput.length - 1]).range([tlPadL, tlPadL + plotW]);
      const yS = d3.scaleLinear().domain([0, 1]).range([tlPadTop + plotH, tlPadTop]);
      const stacked = d3.stack<any>().keys(['Bull', 'Chop', 'Bear'])(stackInput);
      const areaGen = d3
        .area<any>()
        .x((d) => xS(d.data.idx))
        .y0((d) => yS(d[0]))
        .y1((d) => yS(d[1]))
        .curve(d3.curveMonotoneX);
      const COLORS: Record<string, string> = { Bull: '#10b981', Chop: '#f59e0b', Bear: '#f43f5e' };
      for (const s of stacked) {
        areaPaths.push({
          key: s.key,
          color: COLORS[s.key] || '#6366f1',
          path: areaGen(s) || '',
        });
      }
      const validVix = stackInput.filter((d) => d.vix > 0);
      if (validVix.length >= 2) {
        const [vMin, vMax] = d3.extent(validVix, (d) => d.vix) as [number, number];
        const vScale = d3
          .scaleLinear()
          .domain([Math.max(0, vMin - 0.5), vMax + 0.5])
          .range([tlPadTop + plotH - 2, tlPadTop + 2]);
        const lineGen = d3
          .line<typeof stackInput[number]>()
          .defined((d) => d.vix > 0)
          .x((d) => xS(d.idx))
          .y((d) => vScale(d.vix))
          .curve(d3.curveMonotoneX);
        vixPath = lineGen(stackInput) || '';
      }
    }

    return {
      nodes,
      edges,
      areaPaths,
      vixPath,
      startLabel: slice[0]?.date ? String(slice[0].date).slice(5) : '',
      endLabel: slice[slice.length - 1]?.date ? String(slice[slice.length - 1].date).slice(5) : '',
      tlW,
      tlH,
    };
  }, [markovRegime]);

  const wealthTaxViz = useMemo(() => {
    const alloc = analyzerData?.asset_allocation;
    const eqAmt = Number(alloc?.stocks ?? eqVal ?? 0);
    const mfAmt = Number(alloc?.mutual_funds ?? mfVal ?? 0);
    const cashAmt = Math.max(0, Number(alloc?.cash ?? totalAvailableCash ?? 0));
    const mixItems = [
      { key: 'Equities', val: eqAmt, color: '#6366f1', ret: analyzerData?.yield_by_asset_class?.Equities },
      { key: 'Mutual Funds', val: mfAmt, color: '#14b8a6', ret: analyzerData?.yield_by_asset_class?.['Mutual Funds'] },
      { key: 'Cash', val: cashAmt, color: '#10b981', ret: null },
    ].filter((d) => d.val > 0);
    const totalMix = Math.max(1, mixItems.reduce((s, d) => s + d.val, 0));

    const pie = d3.pie<typeof mixItems[number]>().value((d) => d.val).padAngle(0.03).sort(null);
    const outerArc = d3.arc<d3.PieArcDatum<typeof mixItems[number]>>().innerRadius(44).outerRadius(63).cornerRadius(3);
    const innerArc = d3.arc<d3.PieArcDatum<typeof mixItems[number]>>().innerRadius(35).outerRadius(41).cornerRadius(2);
    const donutSlices = pie(mixItems).map((d) => ({
      ...d.data,
      pct: (d.data.val / totalMix) * 100,
      outerPath: outerArc(d) || '',
      innerPath: innerArc(d) || '',
    }));

    const yieldEntries = [
      { label: 'Equities', pct: analyzerData?.yield_by_asset_class?.Equities, color: '#6366f1' },
      { label: 'Mutual Funds', pct: analyzerData?.yield_by_asset_class?.['Mutual Funds'], color: '#14b8a6' },
      { label: 'Portfolio', pct: analyzerData?.family_total_pnl_pct, color: '#10b981' },
    ].filter((y) => y.pct != null && Number.isFinite(Number(y.pct)));
    const maxYieldAbs = Math.max(1, ...yieldEntries.map((y) => Math.abs(Number(y.pct))));
    const yieldScale = d3.scaleLinear().domain([0, maxYieldAbs]).range([8, 100]);

    const rawSectors: any[] = Array.isArray(analyzerData?.sector_breakdown) ? analyzerData.sector_breakdown : [];
    const topSectors = rawSectors.slice(0, 4).map((s) => ({
      name: String(s.sector || '').split('/')[0].trim(),
      fullName: String(s.sector || ''),
      pct: Number(s.percentage ?? 0),
      val: Number(s.value ?? 0),
    }));
    const maxSectorPct = Math.max(1, ...topSectors.map((s) => s.pct));
    const sectorScale = d3.scaleLinear().domain([0, maxSectorPct]).range([10, 100]);

    // SIP & Net Gain per vault for View 2
    const acctList: any[] = Array.isArray(analyzerData?.account_breakdown) ? analyzerData.account_breakdown : [];
    const sipVaultRows = acctList
      .filter((a) => Number(a?.total_account_value ?? 0) > 0 || Number(a?.monthly_sip_commitment ?? 0) > 0)
      .slice(0, 5);
    const maxSip = Math.max(1, ...sipVaultRows.map((a) => Number(a.monthly_sip_commitment ?? 0)));
    const maxAbsPnl = Math.max(1, ...sipVaultRows.map((a) => Math.abs(Number(a.total_account_pnl ?? 0))));
    const sipLeft = 72;
    const sipBarW = 180;
    const sipRowH = 24;
    const sipScale = d3.scaleLinear().domain([0, maxSip]).range([0, sipBarW]);
    const pnlScale = d3.scaleLinear().domain([0, maxAbsPnl]).range([0, sipBarW]);

    const taxSummary = taxHarvestData?.summary || null;
    const harvestAccounts: any[] = Array.isArray(taxSummary?.by_account)
      ? taxSummary.by_account.filter((a: any) => Number(a?.harvestable_losses_total ?? 0) > 0)
      : [];

    return {
      donutSlices,
      yieldBars: yieldEntries.map((y) => ({
        ...y,
        val: Number(y.pct),
        widthPct: yieldScale(Math.abs(Number(y.pct))),
      })),
      sectorBars: topSectors.map((s) => ({
        ...s,
        widthPct: sectorScale(s.pct),
      })),
      sipChart: {
        rows: sipVaultRows.map((a, idx) => {
          const sipVal = Number(a.monthly_sip_commitment ?? 0);
          const pnlVal = Number(a.total_account_pnl ?? 0);
          return {
            id: String(a.account_id || idx),
            label: String(a.label || a.user_id || 'Vault'),
            sipVal,
            pnlVal,
            y: 12 + idx * sipRowH,
            sipW: sipScale(Math.max(0, sipVal)),
            pnlW: pnlScale(Math.abs(pnlVal)),
          };
        }),
        svgH: Math.max(96, 12 + sipVaultRows.length * sipRowH + 14),
        sipLeft,
        sipBarW,
      },
      taxSummary,
      harvestAccounts,
    };
  }, [analyzerData, taxHarvestData, eqVal, mfVal, totalAvailableCash]);

  useEffect(() => {
    if (!matrixRef.current || vaultSlices.arcs.length === 0 || prefersReducedMotion()) return;
    const bars = matrixRef.current.querySelectorAll('.dash-matrix-svg-bar');
    anime.remove(bars);
    anime({
      targets: bars,
      scaleX: [0, 1],
      opacity: [0.35, 1],
      delay: anime.stagger(25),
      duration: 240,
      easing: 'easeOutQuart',
    });
  }, [marginChartMode]);

  useEffect(() => {
    if (!deckGridRef.current || prefersReducedMotion()) return;
    const cards = deckGridRef.current.querySelectorAll('.dash-adv-card');
    const kpis = deckGridRef.current.querySelectorAll('.dash-summary-kpi, .dash-orbit-kpi');
    const regimeSegs = deckGridRef.current.querySelectorAll('.dash-regime-seg');
    if (cards.length > 0) {
      anime.remove(cards);
      anime({
        targets: cards,
        opacity: [0.9, 1],
        translateY: [6, 0],
        delay: anime.stagger(24),
        duration: 220,
        easing: 'easeOutCubic',
      });
    }
    if (kpis.length > 0) {
      anime.remove(kpis);
      anime({
        targets: kpis,
        opacity: [0, 1],
        translateY: [4, 0],
        delay: anime.stagger(20),
        duration: 220,
        easing: 'easeOutCubic',
      });
    }
    if (regimeSegs.length > 0) {
      anime.remove(regimeSegs);
      anime({
        targets: regimeSegs,
        scaleX: [0, 1],
        delay: anime.stagger(35),
        duration: 240,
        easing: 'easeOutQuart',
      });
    }
    if (dailyBodyRef.current) {
      const dailyBars = dailyBodyRef.current.querySelectorAll('.dash-daily-anim-bar');
      if (dailyBars.length > 0) {
        anime.remove(dailyBars);
        anime({
          targets: dailyBars,
          scaleX: [0, 1],
          delay: anime.stagger(25),
          duration: 240,
          easing: 'easeOutQuart',
        });
      }
    }
  }, [dailyView]);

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

    if (w.id === 'daily_pnl') {
      const netDay = Number(dailySummary?.net_day_pnl ?? 0);
      const isDayPos = netDay >= 0;
      const cardAccent = dailySummary?.available ? (isDayPos ? '#10b981' : '#f43f5e') : w.color;
      const eqDay = Number(dailySummary?.equity_day_pnl ?? 0);
      const posDay = Number(dailySummary?.positions_day_pnl ?? 0);
      const grossGains = Math.max(0, Number(dailySummary?.gross_gains_inr ?? 0));
      const grossLossesAbs = Math.abs(Number(dailySummary?.gross_losses_inr ?? 0));
      const grossPool = Math.max(1, grossGains + grossLossesAbs);
      const gainSplitPct = (grossGains / grossPool) * 100;
      const lossSplitPct = (grossLossesAbs / grossPool) * 100;

      const gainersList = dailySummary?.top_gainers || [];
      const losersList = dailySummary?.top_losers || [];
      const vaultList = dailySummary?.by_vault || [];
      const maxMoverAbs = Math.max(
        1,
        ...gainersList.map((g) => Math.abs(g.day_pnl)),
        ...losersList.map((l) => Math.abs(l.day_pnl))
      );
      const maxVaultAbs = Math.max(1, ...vaultList.map((v) => Math.abs(v.net_day_pnl)));
      const moverWidthScale = d3.scaleLinear().domain([0, maxMoverAbs]).range([12, 100]);
      const vaultWidthScale = d3.scaleLinear().domain([0, maxVaultAbs]).range([10, 100]);
      const totalMoversBreadth = Math.max(1, Number(dailySummary?.gainers_count ?? 0) + Number(dailySummary?.losers_count ?? 0));
      const winRatioPct = ((Number(dailySummary?.gainers_count ?? 0) / totalMoversBreadth) * 100).toFixed(0);

      return (
        <WidgetCardShell
          key={w.id}
          id={w.id}
          label={w.label}
          accentColor={cardAccent}
          className={`dash-widget-card dash-adv-card dash-adv-card-wide ${customizing ? 'customizing' : ''}`}
          dragProps={dragProps}
          reorderBar={reorderBar}
        >
          {() => (
            <>
              <div className="dash-widget-head">
                <span className="dash-widget-kicker">
                  <span className="dash-widget-icon-badge"><TrendingUp size={12} /></span>
                  DAILY GAIN &amp; LOSS
                </span>
                <div className="dash-daily-toggle" role="group" aria-label="Daily P&L view">
                  <button
                    type="button"
                    className={dailyView === 'movers' ? 'active' : ''}
                    onClick={() => setDailyView('movers')}
                  >
                    Movers
                  </button>
                  <button
                    type="button"
                    className={dailyView === 'vaults' ? 'active' : ''}
                    onClick={() => setDailyView('vaults')}
                  >
                    By Vault
                  </button>
                </div>
              </div>

              {!dailySummary || !dailySummary.available ? (
                <div className="dash-widget-empty">
                  Daily mark-to-market summary awaits live broker quotes or prior-close exchange data for active holdings.
                </div>
              ) : (
                <div className="dash-daily-body" ref={dailyBodyRef}>
                  {/* Headline Net Session Delta + Gross Gain vs Loss Attribution Meter */}
                  <div className="dash-daily-hero-band">
                    <div className="dash-daily-hero-primary">
                      <span className="dash-daily-eyebrow">
                        Today&apos;s Net MTM Delta · {dailySummary.priced_symbols}/{dailySummary.total_symbols} priced
                      </span>
                      <div className="dash-daily-headline-row">
                        <strong className={`mono dash-daily-net-val ${isDayPos ? 'profit' : 'loss'}`}>
                          {isDayPos ? '+' : '-'}{formatCurrency(Math.abs(netDay))}
                        </strong>
                        {dailySummary.equity_day_pct !== null && (
                          <span className={`mono dash-daily-pct-badge ${dailySummary.equity_day_pct >= 0 ? 'profit' : 'loss'}`}>
                            {dailySummary.equity_day_pct >= 0 ? '+' : ''}{dailySummary.equity_day_pct.toFixed(2)}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="dash-daily-attribution">
                      <div className="dash-daily-attr-labels">
                        <span className="mono profit">
                          Gains +{formatCurrency(grossGains)} · {dailySummary.gainers_count}↑
                        </span>
                        <span className="mono loss">
                          Losses -{formatCurrency(grossLossesAbs)} · {dailySummary.losers_count}↓
                        </span>
                      </div>
                      <div className="dash-daily-attr-track" role="img" aria-label={`Gross daily gains ${formatCurrency(grossGains)} vs losses ${formatCurrency(grossLossesAbs)}`}>
                        <div
                          className="dash-daily-attr-seg profit dash-daily-anim-bar"
                          style={{ width: `${Math.max(grossGains > 0 ? 3 : 0, gainSplitPct)}%` }}
                        />
                        <div
                          className="dash-daily-attr-seg loss dash-daily-anim-bar"
                          style={{ width: `${Math.max(grossLossesAbs > 0 ? 3 : 0, lossSplitPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 4 Compact Summary KPI Tiles */}
                  <div className="dash-daily-kpi-strip">
                    <div className="dash-summary-kpi">
                      <span>Equities 1D</span>
                      <strong className={`mono ${eqDay >= 0 ? 'profit' : 'loss'}`}>
                        {eqDay >= 0 ? '+' : '-'}{formatCurrency(Math.abs(eqDay))}
                      </strong>
                    </div>
                    <div className="dash-summary-kpi">
                      <span>Intraday / F&amp;O ({dailySummary.positions_count})</span>
                      <strong className={`mono ${dailySummary.positions_count > 0 ? (posDay >= 0 ? 'profit' : 'loss') : ''}`}>
                        {dailySummary.positions_count > 0
                          ? `${posDay >= 0 ? '+' : '-'}${formatCurrency(Math.abs(posDay))}`
                          : '0 Open'}
                      </strong>
                    </div>
                    <div className="dash-summary-kpi">
                      <span>Session Breadth</span>
                      <strong className="mono">
                        {winRatioPct}% up ({dailySummary.gainers_count}/{dailySummary.priced_symbols})
                      </strong>
                    </div>
                    <div className="dash-summary-kpi">
                      <span>Mutual Funds ({dailySummary.mf_count})</span>
                      <strong className="mono" title={dailySummary.mf_note || 'AMFI EOD NAV'}>
                        {formatCurrency(dailySummary.mf_value)} · EOD
                      </strong>
                    </div>
                  </div>

                  {/* View Switch: Top Daily Movers vs Per-Vault Attribution */}
                  {dailyView === 'movers' ? (
                    <div className="dash-daily-movers-grid">
                      <div className="dash-daily-movers-col">
                        <div className="dash-movers-subhead profit">Today&apos;s Winners</div>
                        {gainersList.length === 0 ? (
                          <div className="dash-daily-col-empty">No stocks advancing today.</div>
                        ) : (
                          gainersList.map((m) => (
                            <button
                              key={`dg-${m.symbol}`}
                              type="button"
                              className="spec-mover-row"
                              title={`${m.symbol}: ${m.qty} sh · Prev ₹${m.prev_close} -> ₹${m.ltp} — Open Terminal`}
                              onClick={() => navigate('/trading/terminal', { state: { symbol: m.symbol } })}
                            >
                              <span className="spec-mover-left">
                                <span className="spec-mover-sym">{m.symbol}</span>
                                <span className="spec-mover-val mono">+{m.day_change_pct.toFixed(1)}%</span>
                              </span>
                              <span className="spec-mover-bar-wrap">
                                <span
                                  className="spec-mover-bar-fill dash-bar-shimmer dash-daily-anim-bar profit"
                                  style={{ width: `${moverWidthScale(Math.abs(m.day_pnl))}%` }}
                                />
                              </span>
                              <span className="mono spec-mover-pct profit">
                                +{formatCurrency(m.day_pnl)}
                              </span>
                            </button>
                          ))
                        )}
                      </div>

                      <div className="dash-daily-movers-col">
                        <div className="dash-movers-subhead loss">Today&apos;s Drags</div>
                        {losersList.length === 0 ? (
                          <div className="dash-daily-col-empty">Zero declining holdings today.</div>
                        ) : (
                          losersList.map((m) => (
                            <button
                              key={`dl-${m.symbol}`}
                              type="button"
                              className="spec-mover-row"
                              title={`${m.symbol}: ${m.qty} sh · Prev ₹${m.prev_close} -> ₹${m.ltp} — Open Terminal`}
                              onClick={() => navigate('/trading/terminal', { state: { symbol: m.symbol } })}
                            >
                              <span className="spec-mover-left">
                                <span className="spec-mover-sym">{m.symbol}</span>
                                <span className="spec-mover-val mono">{m.day_change_pct.toFixed(1)}%</span>
                              </span>
                              <span className="spec-mover-bar-wrap">
                                <span
                                  className="spec-mover-bar-fill dash-bar-shimmer dash-daily-anim-bar loss"
                                  style={{ width: `${moverWidthScale(Math.abs(m.day_pnl))}%` }}
                                />
                              </span>
                              <span className="mono spec-mover-pct loss">
                                -{formatCurrency(Math.abs(m.day_pnl))}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="dash-daily-vault-list">
                      {vaultList.map((v) => {
                        const vPos = v.net_day_pnl >= 0;
                        return (
                          <button
                            key={v.account_id}
                            type="button"
                            className="dash-daily-vault-row"
                            onClick={() => navigate('/portfolio/holdings')}
                          >
                            <span className="dash-daily-vault-id">
                              <strong>{v.label}</strong>
                              <span className="dash-daily-vault-meta mono">
                                {v.broker} · {v.gainers}↑ {v.losers}↓
                              </span>
                            </span>
                            <span className="spec-mover-bar-wrap">
                              <span
                                className={`spec-mover-bar-fill dash-bar-shimmer dash-daily-anim-bar ${vPos ? 'profit' : 'loss'}`}
                                style={{ width: `${vaultWidthScale(Math.abs(v.net_day_pnl))}%` }}
                              />
                            </span>
                            <span className="dash-daily-vault-nums mono">
                              <span className={vPos ? 'profit' : 'loss'}>
                                {vPos ? '+' : '-'}{formatCurrency(Math.abs(v.net_day_pnl))}
                              </span>
                              {v.day_pct !== null && (
                                <span className="dash-daily-vault-pct">
                                  {v.day_pct >= 0 ? '+' : ''}{v.day_pct.toFixed(2)}%
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <Link to="/portfolio/holdings" className="dash-adv-foot dash-adv-foot-link">
                <span className="dash-adv-foot-note">
                  {dailySummary?.mf_note
                    ? `${dailySummary.data_source} · ${dailySummary.mf_note}`
                    : dailySummary?.data_source || 'Prior Close vs Live LTP Attribution'}
                </span>
                <span className="dash-adv-foot-action">
                  Holdings &amp; Day Book <ArrowUpRight size={11} />
                </span>
              </Link>
            </>
          )}
        </WidgetCardShell>
      );
    }

    if (w.id === 'capital_spectrum') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (
            <CapitalSpectrumCardContent
              eqVal={eqVal}
              mfVal={mfVal}
              totalAvailableCash={totalAvailableCash}
              totalUsedMargin={totalUsedMargin}
            />
          )}
        </WidgetCardShell>
      );
    }

    if (w.id === 'portfolio_movers') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => <PortfolioMoversCardContent liveHoldings={holdings} />}
        </WidgetCardShell>
      );
    }

    if (w.id === 'mood_flow') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => <MoodFlowCardContent fiiDiiData={fiiDiiData} marketMoodData={marketMoodData} />}
        </WidgetCardShell>
      );
    }

    if (w.id === 'heatmap') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Flame size={12} /></span>
              HOLDINGS HEATMAP
            </span>
            <span className="dash-widget-pill mono">
              <span className="dash-live-dot" />
              {hoveredTile
                ? `${hoveredTile.sym} · ${hoveredTile.pct >= 0 ? '+' : ''}${hoveredTile.pct.toFixed(1)}%`
                : `${treemapRects.length} ${treemapRects.length === 1 ? 'Position' : 'Positions'}`}
            </span>
          </div>

          {treemapRects.length === 0 ? (
            <div className="dash-widget-empty">
              Live holdings required to render interactive position heatmap.
            </div>
          ) : (
            <div className="dash-treemap-wrap" ref={treemapRef}>
              <svg viewBox="0 0 320 158" className="dash-treemap-svg" role="img" aria-label="Holdings Value and P&L Heatmap">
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
            </div>
          )}
          <Link to="/portfolio/holdings" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">
              {hoveredTile
                ? `${hoveredTile.sym}: ${formatCurrency(hoveredTile.val)} (${hoveredTile.weight.toFixed(1)}% wt)`
                : 'Click tile to trade · Open Holdings'}
            </span>
            <span className="dash-adv-foot-action">
              Holdings <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'orbit') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Orbit size={12} /></span>
              VAULT CAPITAL ORBIT
            </span>
            <span className="dash-widget-pill mono"><span className="dash-live-dot" />{accounts.length} Vaults</span>
          </div>

          {vaultSlices.arcs.length === 0 ? (
            <div className="dash-widget-empty">
              Connect family broker accounts to inspect capital &amp; margin orbit.
            </div>
          ) : (
            <div className="dash-orbit-wrap">
              <div className="dash-orbit-layout">
                <svg
                  ref={orbitRef}
                  viewBox="-74 -74 148 148"
                  className="dash-orbit-svg"
                  role="img"
                  aria-label="Family Vault Capital Orbit"
                >
                  <defs>
                    {vaultSlices.arcs.map((arc) => (
                      <linearGradient key={arc.gradId} id={arc.gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={arc.gradStart} />
                        <stop offset="100%" stopColor={arc.gradEnd} />
                      </linearGradient>
                    ))}
                  </defs>
                  <circle
                    cx="0"
                    cy="0"
                    r="67"
                    fill="none"
                    stroke="var(--border-subtle, rgba(148,163,184,0.28))"
                    strokeWidth="1"
                    strokeDasharray="2 4"
                    className="dash-orbit-track-ring"
                  />
                  {vaultSlices.arcs.map((arc) => {
                    const dimmed = hoveredVault && hoveredVault.label !== arc.label;
                    return (
                      <g
                        key={arc.id}
                        className="dash-orbit-arc"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredVault(arc)}
                        onMouseLeave={() => setHoveredVault(null)}
                        onClick={() => navigate('/vaults/vaults')}
                      >
                        <path
                          d={arc.path}
                          fill={`url(#${arc.gradId})`}
                          fillOpacity={dimmed ? 0.3 : 0.95}
                        />
                        <path
                          d={arc.innerPath}
                          fill={arc.connected ? '#10b981' : '#f59e0b'}
                          fillOpacity={dimmed ? 0.25 : 0.82}
                        />
                        <circle
                          cx={arc.satX}
                          cy={arc.satY}
                          r={dimmed ? 2 : 3.2}
                          className="dash-orbit-sat-dot"
                          fill={arc.gradEnd}
                          stroke="var(--bg-card)"
                          strokeWidth="1"
                        />
                      </g>
                    );
                  })}
                  <text
                    x="0"
                    y="-6"
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10"
                    fontWeight="800"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {hoveredVault ? hoveredVault.label.slice(0, 9) : 'FAMILY'}
                  </text>
                  <text
                    x="0"
                    y="6"
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="8"
                    fontWeight="700"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {hoveredVault
                      ? formatCurrency(hoveredVault.capital)
                      : formatCurrency(vaultSlices.total)}
                  </text>
                  <text
                    x="0"
                    y="17"
                    textAnchor="middle"
                    fill="#06b6d4"
                    fontSize="7.5"
                    fontWeight="800"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {hoveredVault
                      ? `${((hoveredVault.capital / Math.max(1, vaultSlices.total)) * 100).toFixed(1)}% SHARE`
                      : `${vaultSlices.arcs.filter((a) => a.connected).length} LIVE`}
                  </text>
                </svg>

                <div className="dash-orbit-legend">
                  {vaultSlices.arcs.slice(0, 5).map((arc) => (
                    <div
                      key={arc.id}
                      className={`dash-orbit-legend-row ${hoveredVault?.label === arc.label ? 'active' : ''}`}
                      onMouseEnter={() => setHoveredVault(arc)}
                      onMouseLeave={() => setHoveredVault(null)}
                      onClick={() => navigate('/vaults/vaults')}
                    >
                      <div className="dash-orbit-legend-top">
                        <span className="dash-legend-dot" style={{ background: arc.color }} />
                        <span className="dash-orbit-name">{arc.label}</span>
                        <span className="mono dash-orbit-val">{formatCurrency(arc.capital)}</span>
                        <span className="mono dash-orbit-pct">{arc.pct.toFixed(0)}%</span>
                      </div>
                      <div className="dash-orbit-bar-bg">
                        <div
                          className="dash-orbit-bar-fill"
                          style={{
                            width: `${Math.max(4, arc.pct)}%`,
                            background: `linear-gradient(90deg, ${arc.gradStart}, ${arc.gradEnd})`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="dash-orbit-kpis">
                <div className="dash-orbit-kpi">
                  <span>Holdings</span>
                  <strong className="mono">{formatCurrency(hoveredVault ? hoveredVault.capital - hoveredVault.freeMargin : (vaultSlices.totalHold ?? 0))}</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Free Cash</span>
                  <strong className="mono" style={{ color: 'var(--profit-green)' }}>{formatCurrency(hoveredVault ? hoveredVault.freeMargin : (vaultSlices.totalFree ?? 0))}</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Margin Used</span>
                  <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{formatCurrency(vaultSlices.totalUsed ?? 0)}</strong>
                </div>
              </div>
              <Link to="/vaults/vaults" className="dash-adv-foot dash-adv-foot-link">
                <span className="dash-adv-foot-note">
                  {hoveredVault
                    ? `${hoveredVault.label} · ${hoveredVault.broker.toUpperCase()}`
                    : `${vaultSlices.arcs.filter((a) => a.connected).length} of ${accounts.length} vaults synchronized`}
                </span>
                <span className="dash-adv-foot-action">
                  Manage Vaults <ArrowUpRight size={11} />
                </span>
              </Link>
            </div>
          )}
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'momentum') {
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><BarChart3 size={12} /></span>
              ALPHA MOMENTUM PULSE
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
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
                      className={`dash-momentum-fill dash-bar-shimmer ${item.isPos ? 'pos' : 'neg'}`}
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

          <Link to="/lab/signals" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">Click bar to trade · Live Conviction</span>
            <span className="dash-adv-foot-action">
              AI Signals <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'sunburst') {
      const positiveCount = normalizedHoldings.filter((h) => h.pct > 0).length;
      const winRatePct = normalizedHoldings.length > 0 ? (positiveCount / normalizedHoldings.length) * 100 : 0;
      const topTier = sunburstNodes.find((n) => n.depth === 1 && n.name.startsWith('Alpha'));
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Sun size={12} /></span>
              ALPHA TIER SUNBURST
            </span>
            <span className="dash-widget-pill mono">
              <span className="dash-live-dot" />
              {hoveredArc ? `${hoveredArc.name} · ${hoveredArc.pct.toFixed(1)}%` : 'Return Regimes'}
            </span>
          </div>

          {sunburstNodes.length === 0 ? (
            <div className="dash-widget-empty">Live holdings needed to render alpha tier sunburst.</div>
          ) : (
            <div className="dash-orbit-wrap">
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
                    fontSize="7"
                    fontWeight="700"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {hoveredArc
                      ? `₹${Math.round(hoveredArc.val).toLocaleString('en-IN')}`
                      : `₹${Math.round(totalHoldingsValue).toLocaleString('en-IN')}`}
                  </text>
                </svg>

                <div className="dash-orbit-legend">
                  {sunburstNodes
                    .filter((n) => n.depth === 1)
                    .slice(0, 4)
                    .map((b) => (
                      <div
                        key={b.name}
                        className={`dash-orbit-legend-row ${hoveredArc?.name === b.name ? 'active' : ''}`}
                        onMouseEnter={() => setHoveredArc(b)}
                        onMouseLeave={() => setHoveredArc(null)}
                        onClick={() => navigate('/portfolio/rebalance')}
                      >
                        <div className="dash-orbit-legend-top">
                          <span className="dash-legend-dot" style={{ background: b.color }} />
                          <span className="dash-orbit-name">{b.name}</span>
                          <span className="mono dash-orbit-pct">{b.pct.toFixed(0)}%</span>
                        </div>
                        <div className="dash-orbit-bar-bg">
                          <div
                            className="dash-orbit-bar-fill"
                            style={{
                              width: `${Math.max(4, b.pct)}%`,
                              background: b.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
              <div className="dash-orbit-kpis">
                <div className="dash-orbit-kpi">
                  <span>Win Breadth</span>
                  <strong className="mono" style={{ color: 'var(--profit-green)' }}>{winRatePct.toFixed(0)}% ({positiveCount}/{normalizedHoldings.length})</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Alpha ≥10%</span>
                  <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{topTier ? `${topTier.pct.toFixed(1)}% wt` : '0.0%'}</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Tracked Val</span>
                  <strong className="mono">{formatCurrency(totalHoldingsValue)}</strong>
                </div>
              </div>
            </div>
          )}
          <Link to="/portfolio/rebalance" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">Outer ring to trade · Inner ring tiers</span>
            <span className="dash-adv-foot-action">
              Rebalance <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'vault_matrix') {
      const totalFreeAll = vaultSlices.totalFree ?? 0;
      const totalUsedAll = vaultSlices.totalUsed ?? 0;
      const utilOverallPct = vaultMatrixViz.utilOverall;
      const focusedVault = vaultMatrixViz.rows.find((r) => r.id === hoveredMatrixVault) || null;
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card dash-adv-card-wide ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Layers size={12} /></span>
              VAULT MARGIN MATRIX
            </span>
            <div className="dash-daily-toggle" role="group" aria-label="Vault Margin Matrix chart mode">
              <button
                type="button"
                className={marginChartMode === 'stack' ? 'active' : ''}
                onClick={() => setMarginChartMode('stack')}
              >
                Exposure
              </button>
              <button
                type="button"
                className={marginChartMode === 'liquidity' ? 'active' : ''}
                onClick={() => setMarginChartMode('liquidity')}
              >
                Free / Used
              </button>
            </div>
          </div>

          {vaultSlices.arcs.length === 0 ? (
            <div className="dash-widget-empty">Connect accounts to monitor vault cash &amp; margin.</div>
          ) : (
            <div className="dash-matrix-viz-layout" ref={matrixRef}>
              <div className="dash-matrix-svg-panel">
                <svg
                  viewBox={`0 0 400 ${vaultMatrixViz.svgHeight}`}
                  className="dash-matrix-bar-svg"
                  role="img"
                  aria-label="D3 Vault Capital and Margin Distribution Chart"
                >
                  {vaultMatrixViz.ticks.map((tk, idx) => (
                    <g key={idx}>
                      <line
                        x1={tk.x}
                        y1={6}
                        x2={tk.x}
                        y2={vaultMatrixViz.svgHeight - 16}
                        stroke="var(--border-subtle, rgba(148,163,184,0.22))"
                        strokeDasharray="2 3"
                      />
                      <text
                        x={tk.x}
                        y={vaultMatrixViz.svgHeight - 4}
                        textAnchor={idx === 2 ? 'end' : idx === 0 ? 'start' : 'middle'}
                        className="dash-svg-axis-label mono"
                      >
                        {tk.val === 0 ? '₹0' : formatCurrency(tk.val)}
                      </text>
                    </g>
                  ))}

                  {vaultMatrixViz.rows.map((v) => {
                    const dimmed = hoveredMatrixVault && hoveredMatrixVault !== v.id;
                    const freeX = vaultMatrixViz.chartLeft + v.holdW;
                    const usedX = freeX + v.freeW;
                    return (
                      <g
                        key={v.id}
                        className="dash-matrix-svg-row"
                        style={{ opacity: dimmed ? 0.35 : 1, cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredMatrixVault(v.id)}
                        onMouseLeave={() => setHoveredMatrixVault(null)}
                        onClick={() => navigate('/vaults/vaults')}
                      >
                        <circle cx={6} cy={v.y + 6} r={3.5} fill={v.color} />
                        <text x={14} y={v.y + 9.5} className="dash-svg-row-label">
                          {v.label}
                        </text>
                        <rect
                          x={vaultMatrixViz.chartLeft}
                          y={v.y + 1}
                          width={vaultMatrixViz.chartWidth}
                          height={10}
                          rx={5}
                          fill="var(--bg-surface)"
                        />
                        {marginChartMode === 'stack' && v.holdW > 0.5 && (
                          <rect
                            x={vaultMatrixViz.chartLeft}
                            y={v.y + 1}
                            width={Math.max(2, v.holdW)}
                            height={10}
                            rx={3}
                            fill={v.color}
                            className="dash-matrix-svg-bar"
                          />
                        )}
                        {v.freeW > 0.5 && (
                          <rect
                            x={freeX}
                            y={v.y + 1}
                            width={Math.max(2, v.freeW)}
                            height={10}
                            rx={3}
                            fill="#10b981"
                            className="dash-matrix-svg-bar"
                          />
                        )}
                        {v.usedW > 0.5 && (
                          <rect
                            x={usedX}
                            y={v.y + 1}
                            width={Math.max(2, v.usedW)}
                            height={10}
                            rx={3}
                            fill="#f59e0b"
                            className="dash-matrix-svg-bar"
                          />
                        )}
                        <text x={vaultMatrixViz.rightLabelX} y={v.y + 9.5} className="dash-svg-val-label mono">
                          {formatCurrency(v.freeMargin)} free
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="dash-viz-legend-row">
                  {marginChartMode === 'stack' && (
                    <span className="dash-viz-legend-item">
                      <span className="dash-legend-dot" style={{ background: '#6366f1' }} />
                      Holdings
                    </span>
                  )}
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#10b981' }} />
                    Free Cash
                  </span>
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#f59e0b' }} />
                    Used Margin
                  </span>
                  {focusedVault && (
                    <span className="dash-viz-legend-focus mono">
                      {focusedVault.label}: {focusedVault.utilPct.toFixed(1)}% utilized
                    </span>
                  )}
                </div>
              </div>

              <div className="dash-matrix-gauge-col">
                <svg
                  viewBox="-58 -52 116 68"
                  className="dash-matrix-gauge-svg"
                  role="img"
                  aria-label="Pooled Margin Utilization Arc"
                >
                  <path d={vaultMatrixViz.gaugeBgPath} fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth={0.8} />
                  {vaultMatrixViz.gaugeUsedPath && (
                    <path
                      d={vaultMatrixViz.gaugeUsedPath}
                      fill={utilOverallPct >= 70 ? '#f43f5e' : utilOverallPct >= 40 ? '#f59e0b' : '#10b981'}
                    />
                  )}
                  <text x="0" y="-13" textAnchor="middle" className="dash-viz-gauge-num mono">
                    {utilOverallPct.toFixed(1)}%
                  </text>
                  <text x="0" y="3" textAnchor="middle" className="dash-viz-gauge-label">
                    Margin Used
                  </text>
                </svg>

                <div className="dash-matrix-gauge-kpis">
                  <div className="dash-summary-kpi">
                    <span>Pooled Free</span>
                    <strong className="mono profit">{formatCurrency(totalFreeAll)}</strong>
                  </div>
                  <div className="dash-summary-kpi">
                    <span>Total Used</span>
                    <strong className="mono">{formatCurrency(totalUsedAll)}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          <Link to="/vaults/guardrails" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">Hover vault bar for utilization · Click row for vault details</span>
            <span className="dash-adv-foot-action">
              Trading Limits <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'algo_engine') {
      const armed = Boolean(algoStatus?.is_armed);
      const phase = String(algoStatus?.countdown?.phase || 'STANDBY').replace(/_/g, ' ');
      const openPaper = Number(paperPositions?.open_count ?? 0);
      const closedPaper = Number(paperPositions?.closed_count ?? 0);
      const realizedMtm = Number(paperPositions?.realized_pnl ?? 0);
      const hoveredSlotObj = algoEngineViz.sectors.find((s) => s.code === hoveredAlgoSlot) || null;
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Cpu size={12} /></span>
              12 ALGOS ENGINE
            </span>
            <div className="dash-daily-toggle" role="group" aria-label="12 Algos view mode">
              <button
                type="button"
                className={algoChartMode === 'wheel' ? 'active' : ''}
                onClick={() => setAlgoChartMode('wheel')}
              >
                12-Slot Dial
              </button>
              <button
                type="button"
                className={algoChartMode === 'blotter' ? 'active' : ''}
                onClick={() => setAlgoChartMode('blotter')}
              >
                Blotter
              </button>
            </div>
          </div>

          {algoChartMode === 'wheel' ? (
            <div className="dash-algo-viz-layout">
              <div className="dash-algo-wheel-wrap">
                <svg
                  viewBox="-70 -70 140 140"
                  className="dash-algo-wheel-svg"
                  role="img"
                  aria-label="12-Algo Execution Radial Dial"
                >
                  <path d={algoEngineViz.gateTrackPath} fill="var(--bg-surface)" />
                  {algoEngineViz.gateFillPath && (
                    <path d={algoEngineViz.gateFillPath} fill="#10b981" fillOpacity={0.85} />
                  )}
                  {algoEngineViz.sectors.map((sec) => {
                    const dimmed = hoveredAlgoSlot && hoveredAlgoSlot !== sec.code;
                    return (
                      <path
                        key={sec.code}
                        d={sec.path}
                        fill={sec.color}
                        fillOpacity={dimmed ? 0.28 : sec.opacity}
                        className="dash-algo-wedge"
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredAlgoSlot(sec.code)}
                        onMouseLeave={() => setHoveredAlgoSlot(null)}
                        onClick={() => navigate('/lab/blotter')}
                      />
                    );
                  })}
                  <text x="0" y="-2" textAnchor="middle" className="dash-viz-gauge-num mono">
                    {hoveredSlotObj ? hoveredSlotObj.code : `${algoEngineViz.loggedCount}/12`}
                  </text>
                  <text x="0" y="10" textAnchor="middle" className="dash-viz-gauge-label">
                    {hoveredSlotObj
                      ? hoveredSlotObj.stateLabel
                      : armed
                        ? `${algoEngineViz.activeCount} ARMED`
                        : 'SLOTS'}
                  </text>
                </svg>
                <div className="dash-viz-legend-row dash-algo-legend">
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#06b6d4' }} />Open
                  </span>
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#10b981' }} />Win
                  </span>
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#6366f1' }} />Settled
                  </span>
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#f43f5e' }} />Loss
                  </span>
                </div>
              </div>

              <div className="dash-algo-kpis-col">
                <Link to="/lab/algos" className="dash-summary-kpi dash-summary-kpi-link">
                  <span>Phase · {armed ? 'Armed' : 'Standby'}</span>
                  <strong className="mono">{phase}</strong>
                </Link>
                <Link to="/lab/blotter" className="dash-summary-kpi dash-summary-kpi-link">
                  <span>Contracts</span>
                  <strong className="mono">{openPaper} open · {closedPaper} closed</strong>
                </Link>
                <Link to="/lab/blotter" className="dash-summary-kpi dash-summary-kpi-link">
                  <span>Realized / Gate</span>
                  <strong className={`mono ${realizedMtm >= 0 ? 'profit' : 'loss'}`}>
                    {realizedMtm >= 0 ? '+' : '-'}{formatCurrency(Math.abs(realizedMtm))} · {Math.min(3, algoEngineViz.closedTrades)}/3
                  </strong>
                </Link>
              </div>
            </div>
          ) : (
            <div className="dash-algo-blotter-viz">
              {algoEngineViz.blotterBars.length === 0 ? (
                <div className="dash-widget-empty">No paper contracts logged yet for strategy attribution.</div>
              ) : (
                <div className="dash-momentum-list">
                  {algoEngineViz.blotterBars.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      className="dash-momentum-row"
                      onClick={() => navigate('/lab/blotter')}
                    >
                      <span className="dash-momentum-sym mono">{b.code} · {b.index}</span>
                      <span className="dash-momentum-track">
                        <span
                          className="dash-momentum-fill pos"
                          style={{
                            width: `${b.widthPct}%`,
                            background: b.openCount > 0 ? '#06b6d4' : '#6366f1',
                          }}
                        />
                      </span>
                      <span className="dash-momentum-val mono">{formatCurrency(b.notional)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <Link to="/lab/algos" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">
              {algoStatus?.countdown?.entry_time && algoStatus?.countdown?.exit_time
                ? `Window ${algoStatus.countdown.entry_time} – ${algoStatus.countdown.exit_time}`
                : 'Turn rotation & execution guardrails'}
            </span>
            <span className="dash-adv-foot-action">
              Allocation Engine <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    if (w.id === 'markov_risk') {
      const probs = markovRegime?.current_probabilities || {};
      const bullPct = Number(probs.Bull ?? 0) * 100;
      const chopPct = Number(probs.Chop ?? 0) * 100;
      const bearPct = Number(probs.Bear ?? 0) * 100;
      const regimeName = String(markovRegime?.current_regime || 'Unavailable');
      const expectedDays = Number(markovRegime?.expected_durations_days?.[regimeName] ?? 0);
      const inspectedNode = markovViz?.nodes.find((n) => n.name === hoveredMarkovState) || null;
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><ShieldAlert size={12} /></span>
              MARKOV REGIME &amp; RISK
            </span>
            <div className="dash-daily-toggle" role="group" aria-label="Markov Regime chart mode">
              <button
                type="button"
                className={markovChartMode === 'graph' ? 'active' : ''}
                onClick={() => setMarkovChartMode('graph')}
              >
                State Graph
              </button>
              <button
                type="button"
                className={markovChartMode === 'timeline' ? 'active' : ''}
                onClick={() => setMarkovChartMode('timeline')}
              >
                Regime Drift
              </button>
            </div>
          </div>

          {markovViz ? (
            <div className="dash-markov-viz-body">
              {markovChartMode === 'graph' ? (
                <div className="dash-markov-graph-wrap">
                  <svg
                    viewBox="0 0 260 156"
                    className="dash-markov-svg"
                    role="img"
                    aria-label="3-State Markov Regime Transition Network Diagram"
                  >
                    <defs>
                      {['Bull', 'Chop', 'Bear'].map((k) => {
                        const clr = k === 'Bull' ? '#10b981' : k === 'Chop' ? '#f59e0b' : '#f43f5e';
                        return (
                          <marker
                            key={k}
                            id={`markovArrow${k}`}
                            viewBox="0 0 8 8"
                            refX="6"
                            refY="4"
                            markerWidth="5"
                            markerHeight="5"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1 L 7 4 L 0 7 z" fill={clr} />
                          </marker>
                        );
                      })}
                    </defs>

                    {markovViz.edges.map((e) => {
                      const dimmed = hoveredMarkovState && e.from !== hoveredMarkovState && e.to !== hoveredMarkovState;
                      return (
                        <path
                          key={e.id}
                          d={e.pathD}
                          fill="none"
                          stroke={e.color}
                          strokeOpacity={dimmed ? 0.16 : 0.72}
                          strokeWidth={e.strokeWidth}
                          markerEnd={`url(#markovArrow${e.from})`}
                        />
                      );
                    })}

                    {markovViz.nodes.map((node) => {
                      const dimmed = hoveredMarkovState && hoveredMarkovState !== node.name;
                      return (
                        <g
                          key={node.name}
                          transform={`translate(${node.x}, ${node.y})`}
                          style={{ opacity: dimmed ? 0.35 : 1, cursor: 'pointer' }}
                          onMouseEnter={() => setHoveredMarkovState(node.name)}
                          onMouseLeave={() => setHoveredMarkovState(null)}
                          onClick={() => navigate('/vaults/risk')}
                        >
                          <path d={node.ringBg} fill="var(--bg-surface)" />
                          {node.ringFill && <path d={node.ringFill} fill={node.color} />}
                          <circle
                            r={16}
                            fill="var(--bg-card)"
                            stroke={node.color}
                            strokeWidth={node.isCurrent ? 2.2 : 1.1}
                          />
                          <text x={0} y={-1} textAnchor="middle" className="dash-markov-node-pct mono" fill={node.color}>
                            {(node.prob * 100).toFixed(0)}%
                          </text>
                          <text x={0} y={9} textAnchor="middle" className="dash-markov-node-name">
                            {node.name.toUpperCase()}
                          </text>
                        </g>
                      );
                    })}

                    {markovViz.nodes.map((node) => (
                      <text
                        key={`stay-${node.name}`}
                        x={node.selfLabelX}
                        y={node.selfLabelY}
                        textAnchor="middle"
                        className="dash-svg-stay-label mono"
                      >
                        P(stay) {(node.stayProb * 100).toFixed(1)}%
                      </text>
                    ))}
                  </svg>

                  <div className="dash-markov-summary-strip mono">
                    {inspectedNode ? (
                      <span>
                        {inspectedNode.name}: {(inspectedNode.prob * 100).toFixed(1)}% prob · E[Dur]{' '}
                        {inspectedNode.durDays.toFixed(1)}d
                      </span>
                    ) : (
                      <span>
                        Regime: <strong>{regimeName.toUpperCase()}</strong> ({Math.max(bullPct, chopPct, bearPct).toFixed(1)}%) · VIX{' '}
                        {markovRegime.latest_vix != null ? Number(markovRegime.latest_vix).toFixed(2) : '--'} · E[D]{' '}
                        {expectedDays > 0 ? `${expectedDays.toFixed(1)}d` : '--'}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="dash-markov-timeline-wrap">
                  {markovViz.areaPaths.length === 0 ? (
                    <div className="dash-widget-empty">Historical regime probabilities unavailable.</div>
                  ) : (
                    <>
                      <svg
                        viewBox={`0 0 ${markovViz.tlW} ${markovViz.tlH}`}
                        className="dash-markov-timeline-svg"
                        role="img"
                        aria-label="Historical Markov State Probability Area Chart with India VIX Overlay"
                      >
                        {markovViz.areaPaths.map((a) => (
                          <path key={a.key} d={a.path} fill={a.color} fillOpacity={0.78} className="dash-markov-area" />
                        ))}
                        {markovViz.vixPath && (
                          <path
                            d={markovViz.vixPath}
                            fill="none"
                            stroke="var(--text-primary)"
                            strokeWidth={1.6}
                            strokeDasharray="3 2"
                          />
                        )}
                        <text x={6} y={markovViz.tlH - 2} textAnchor="start" className="dash-svg-axis-label mono">
                          {markovViz.startLabel}
                        </text>
                        <text x={markovViz.tlW - 6} y={markovViz.tlH - 2} textAnchor="end" className="dash-svg-axis-label mono">
                          {markovViz.endLabel} · VIX dashed
                        </text>
                      </svg>
                      <div className="dash-summary-kpi-grid">
                        <div className="dash-summary-kpi">
                          <span>1D → 5D Forecast</span>
                          <strong className="mono">
                            {Math.round(Number(markovRegime.forecast_1d?.[regimeName] ?? 0) * 100)}% →{' '}
                            {Math.round(Number(markovRegime.forecast_5d?.[regimeName] ?? 0) * 100)}%
                          </strong>
                        </div>
                        <div className="dash-summary-kpi">
                          <span>HMM Window</span>
                          <strong className="mono">{Number(markovRegime.observations ?? 0).toLocaleString('en-IN')}d · VIX {Number(markovRegime.latest_vix ?? 0).toFixed(1)}</strong>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="dash-widget-empty">Gaussian HMM regime telemetry syncing from NSE series.</div>
          )}

          <Link to="/vaults/risk" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">Transition matrix &amp; 500-path MCMC stress</span>
            <span className="dash-adv-foot-action">
              Risk &amp; Stress Lab <ArrowUpRight size={11} />
            </span>
          </Link>
          </>)}
        </WidgetCardShell>
      );
    }

    // wealth_tax
    const totalRetPct = Number(analyzerData?.family_total_pnl_pct ?? 0);
    const monthlySip = Number(analyzerData?.monthly_sip_commitment ?? 0);
    const familyPnl = Number(analyzerData?.family_total_pnl ?? 0);
    const hoveredSlice = wealthTaxViz.donutSlices.find((s) => s.key === hoveredWealthSlice) || null;
    const taxSum = wealthTaxViz.taxSummary;
    const harvestLoss = Number(taxSum?.harvestable_losses_total ?? 0);
    const taxSavings = Number(taxSum?.potential_tax_savings ?? 0);
    const eligibleLots = Number(taxSum?.eligible_lots_count ?? 0);

    return (
      <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card dash-adv-card-wide ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
        {() => (<>
        <div className="dash-widget-head">
          <span className="dash-widget-kicker">
            <span className="dash-widget-icon-badge"><Receipt size={12} /></span>
            YIELD, SIP &amp; TAX HUB
          </span>
          <div className="dash-daily-toggle" role="group" aria-label="Yield, SIP and Tax chart mode">
            <button
              type="button"
              className={wealthTaxMode === 'overview' ? 'active' : ''}
              onClick={() => setWealthTaxMode('overview')}
            >
              Mix &amp; Yield
            </button>
            <button
              type="button"
              className={wealthTaxMode === 'sip_tax' ? 'active' : ''}
              onClick={() => setWealthTaxMode('sip_tax')}
            >
              SIP &amp; Tax
            </button>
          </div>
        </div>

        {analyzerData ? (
          wealthTaxMode === 'overview' ? (
            <div className="dash-wealth-viz-layout">
              <div className="dash-wealth-donut-col">
                <svg
                  viewBox="-72 -72 144 144"
                  className="dash-wealth-donut-svg"
                  role="img"
                  aria-label="Family Capital Allocation and Yield Donut Chart"
                >
                  {wealthTaxViz.donutSlices.map((sl) => {
                    const dimmed = hoveredWealthSlice && hoveredWealthSlice !== sl.key;
                    return (
                      <g
                        key={sl.key}
                        style={{ opacity: dimmed ? 0.3 : 1, cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredWealthSlice(sl.key)}
                        onMouseLeave={() => setHoveredWealthSlice(null)}
                        onClick={() => navigate('/portfolio/analyzer')}
                      >
                        <path d={sl.outerPath} fill={sl.color} fillOpacity={0.92} />
                        <path
                          d={sl.innerPath}
                          fill={sl.ret == null ? sl.color : Number(sl.ret) >= 0 ? '#10b981' : '#f43f5e'}
                          fillOpacity={0.75}
                        />
                      </g>
                    );
                  })}
                  <text x="0" y="-3" textAnchor="middle" className="dash-viz-gauge-num mono">
                    {hoveredSlice
                      ? `${hoveredSlice.pct.toFixed(1)}%`
                      : `${totalRetPct >= 0 ? '+' : ''}${totalRetPct.toFixed(1)}%`}
                  </text>
                  <text x="0" y="10" textAnchor="middle" className="dash-viz-gauge-label">
                    {hoveredSlice ? hoveredSlice.key.toUpperCase() : 'NET YIELD'}
                  </text>
                </svg>

                <div className="dash-viz-legend-row dash-algo-legend">
                  {wealthTaxViz.donutSlices.map((sl) => (
                    <span key={sl.key} className="dash-viz-legend-item">
                      <span className="dash-legend-dot" style={{ background: sl.color }} />
                      {sl.key === 'Mutual Funds' ? 'MF' : sl.key} {sl.pct.toFixed(0)}%
                    </span>
                  ))}
                </div>
              </div>

              <div className="dash-wealth-bars-col">
                <div className="dash-wealth-sub-block">
                  <div className="dash-wealth-sub-hdr">
                    <span>Return by Asset Class</span>
                    <span className={`mono ${familyPnl >= 0 ? 'profit' : 'loss'}`}>
                      {familyPnl >= 0 ? '+' : '-'}{formatCurrency(Math.abs(familyPnl))} net
                    </span>
                  </div>
                  <div className="dash-momentum-list">
                    {wealthTaxViz.yieldBars.map((yb) => (
                      <button
                        key={yb.label}
                        type="button"
                        className="dash-momentum-row dash-wealth-bar-row"
                        onClick={() => navigate('/portfolio/analyzer')}
                      >
                        <span className="dash-momentum-sym">{yb.label}</span>
                        <span className="dash-momentum-track">
                          <span
                            className={`dash-momentum-fill ${yb.val >= 0 ? 'pos' : 'neg'}`}
                            style={{ width: `${yb.widthPct}%`, background: yb.color }}
                          />
                        </span>
                        <span className={`dash-momentum-val mono ${yb.val >= 0 ? 'profit' : 'loss'}`}>
                          {yb.val >= 0 ? '+' : ''}{yb.val.toFixed(1)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="dash-wealth-sub-block">
                  <div className="dash-wealth-sub-hdr">
                    <span>Top Sector Weights</span>
                    <span className="mono">{formatCurrency(monthlySip)} / mo SIP</span>
                  </div>
                  <div className="dash-wealth-sectors-grid">
                    {wealthTaxViz.sectorBars.map((sb) => (
                      <button
                        key={sb.fullName}
                        type="button"
                        className="dash-wealth-sector-pill"
                        onClick={() => navigate('/mf/allocation')}
                        title={`${sb.fullName}: ${sb.pct.toFixed(2)}%`}
                      >
                        <div className="dash-wealth-sector-top">
                          <span className="dash-wealth-sector-name">{sb.name}</span>
                          <span className="mono">{sb.pct.toFixed(1)}%</span>
                        </div>
                        <div className="dash-wealth-sector-track">
                          <div className="dash-wealth-sector-fill" style={{ width: `${sb.widthPct}%` }} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="dash-wealth-sip-layout">
              <div className="dash-matrix-svg-panel">
                <svg
                  viewBox={`0 0 360 ${wealthTaxViz.sipChart.svgH}`}
                  className="dash-matrix-bar-svg"
                  role="img"
                  aria-label="Vault Net P&L and Monthly SIP Bar Chart"
                >
                  {wealthTaxViz.sipChart.rows.map((r) => (
                    <g
                      key={r.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate('/vaults/accounting')}
                    >
                      <text x={4} y={r.y + 8} className="dash-svg-row-label">
                        {r.label}
                      </text>
                      <rect
                        x={wealthTaxViz.sipChart.sipLeft}
                        y={r.y - 1}
                        width={wealthTaxViz.sipChart.sipBarW}
                        height={6}
                        rx={3}
                        fill="var(--bg-surface)"
                      />
                      {r.pnlW > 0.5 && (
                        <rect
                          x={wealthTaxViz.sipChart.sipLeft}
                          y={r.y - 1}
                          width={Math.max(2, r.pnlW)}
                          height={6}
                          rx={3}
                          fill={r.pnlVal >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      )}
                      <rect
                        x={wealthTaxViz.sipChart.sipLeft}
                        y={r.y + 7}
                        width={wealthTaxViz.sipChart.sipBarW}
                        height={5}
                        rx={2.5}
                        fill="var(--bg-surface)"
                      />
                      {r.sipW > 0.5 && (
                        <rect
                          x={wealthTaxViz.sipChart.sipLeft}
                          y={r.y + 7}
                          width={Math.max(2, r.sipW)}
                          height={5}
                          rx={2.5}
                          fill="#14b8a6"
                        />
                      )}
                      <text x={258} y={r.y + 5} className="dash-svg-val-label mono">
                        {r.pnlVal >= 0 ? '+' : '-'}{formatCurrency(Math.abs(r.pnlVal))}
                      </text>
                      <text x={258} y={r.y + 14} className="dash-svg-axis-label mono">
                        SIP {formatCurrency(r.sipVal)}/m
                      </text>
                    </g>
                  ))}
                </svg>
                <div className="dash-viz-legend-row">
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#10b981' }} />Net P&amp;L
                  </span>
                  <span className="dash-viz-legend-item">
                    <span className="dash-legend-dot" style={{ background: '#14b8a6' }} />Monthly SIP
                  </span>
                </div>
              </div>

              <div className="dash-wealth-tax-col">
                <div className="dash-summary-kpi">
                  <span>Harvestable Losses</span>
                  <strong className="mono">{taxSum ? formatCurrency(harvestLoss) : '--'} · {eligibleLots} lots</strong>
                </div>
                <div className="dash-summary-kpi">
                  <span>Est. Tax Savings</span>
                  <strong className="mono profit">{taxSum ? formatCurrency(taxSavings) : '--'}</strong>
                </div>
                {wealthTaxViz.harvestAccounts.length > 0 && (
                  <div className="dash-wealth-tax-split">
                    <span className="dash-wealth-sub-hdr">Offset Pool by Vault</span>
                    <div className="dash-regime-spectrum">
                      {wealthTaxViz.harvestAccounts.map((ha: any, i: number) => (
                        <div
                          key={ha.account_id || i}
                          className="dash-regime-seg"
                          title={`${ha.account_label}: ${formatCurrency(Number(ha.harvestable_losses_total ?? 0))}`}
                          style={{
                            width: `${Math.max(6, Number(ha.percentage_of_total_loss ?? 0))}%`,
                            background: i === 0 ? '#14b8a6' : '#f59e0b',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        ) : (
          <div className="dash-widget-empty">Portfolio yield &amp; SIP cashflow summary loading…</div>
        )}

        <Link to="/vaults/accounting" className="dash-adv-foot dash-adv-foot-link">
          <span className="dash-adv-foot-note">112A Schedule, Tax Harvesting &amp; AIS Ledger</span>
          <span className="dash-adv-foot-action">
            Tax &amp; Reports <ArrowUpRight size={11} />
          </span>
        </Link>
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
        <div className="dash-advanced-widgets-grid" ref={deckGridRef}>
          {visibleDeck.map((w) => renderWidget(w))}
        </div>
      )}
    </section>
  );
}
