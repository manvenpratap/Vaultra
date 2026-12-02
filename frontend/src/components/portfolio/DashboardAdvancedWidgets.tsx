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
    if (!orbitRef.current || vaultSlices.arcs.length === 0) return;
    const paths = orbitRef.current.querySelectorAll('.dash-orbit-arc');
    const satDots = orbitRef.current.querySelectorAll('.dash-orbit-sat-dot');
    anime.remove(paths);
    anime({
      targets: paths,
      opacity: [0, 1],
      scale: [0.85, 1],
      delay: anime.stagger(55),
      duration: 600,
      easing: 'easeOutElastic(1, 0.8)',
    });
    if (satDots.length > 0) {
      anime.remove(satDots);
      anime({
        targets: satDots,
        scale: [1, 1.35],
        opacity: [0.8, 1],
        direction: 'alternate',
        loop: true,
        delay: anime.stagger(200),
        duration: 1400,
        easing: 'easeInOutSine',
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

  // ── Widget 5: Deck Cascade, Summary KPI & Regime Bar Animations ─────────
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const deckGridRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!deckGridRef.current) return;
    const cards = deckGridRef.current.querySelectorAll('.dash-adv-card');
    const kpis = deckGridRef.current.querySelectorAll('.dash-summary-kpi, .dash-orbit-kpi');
    const regimeSegs = deckGridRef.current.querySelectorAll('.dash-regime-seg');
    if (cards.length > 0) {
      anime.remove(cards);
      anime({
        targets: cards,
        opacity: [0.85, 1],
        translateY: [8, 0],
        delay: anime.stagger(35),
        duration: 420,
        easing: 'easeOutCubic',
      });
    }
    if (kpis.length > 0) {
      anime.remove(kpis);
      anime({
        targets: kpis,
        opacity: [0, 1],
        translateY: [5, 0],
        delay: anime.stagger(25),
        duration: 380,
        easing: 'easeOutQuad',
      });
    }
    if (regimeSegs.length > 0) {
      anime.remove(regimeSegs);
      anime({
        targets: regimeSegs,
        scaleX: [0, 1],
        delay: anime.stagger(65),
        duration: 520,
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
          delay: anime.stagger(30),
          duration: 460,
          easing: 'easeOutQuart',
        });
      }
    }
  }, [algoStatus, markovRegime, analyzerData, dailySummary, dailyView, deck]);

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
                : `${treemapRects.length} Positions`}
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
      const utilOverallPct = totalFreeAll + totalUsedAll > 0 ? (totalUsedAll / (totalFreeAll + totalUsedAll)) * 100 : 0;
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card dash-adv-card-wide ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Layers size={12} /></span>
              VAULT MARGIN MATRIX
            </span>
            <span className="dash-widget-pill mono"><span className="dash-live-dot" />Live Liquidity</span>
          </div>

          {vaultSlices.arcs.length === 0 ? (
            <div className="dash-widget-empty">Connect accounts to monitor vault cash &amp; margin.</div>
          ) : (
            <div className="dash-orbit-wrap dash-matrix-wrap">
              <div className="dash-matrix-list dash-matrix-grid-2col" ref={matrixRef}>
                {vaultSlices.arcs.slice(0, 6).map((v) => {
                  const totalCashPool = Math.max(1, v.freeMargin + v.usedMargin);
                  const utilPct = Math.min(100, Math.round((v.usedMargin / totalCashPool) * 100));
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className="dash-matrix-row"
                      onClick={() => navigate('/vaults/vaults')}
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
                          className="dash-matrix-bar-fill dash-bar-shimmer"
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
              <div className="dash-orbit-kpis">
                <div className="dash-orbit-kpi">
                  <span>Pooled Free Cash</span>
                  <strong className="mono" style={{ color: 'var(--profit-green)' }}>{formatCurrency(totalFreeAll)}</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Total Used Margin</span>
                  <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{formatCurrency(totalUsedAll)}</strong>
                </div>
                <div className="dash-orbit-kpi">
                  <span>Margin Utilization</span>
                  <strong className="mono">{utilOverallPct.toFixed(1)}% used</strong>
                </div>
              </div>
            </div>
          )}

          <Link to="/vaults/guardrails" className="dash-adv-foot dash-adv-foot-link">
            <span className="dash-adv-foot-note">Click vault row for credentials · Pooled limits</span>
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
      const activeCount = Array.isArray(algoStatus?.today_active_strategies) ? algoStatus.today_active_strategies.length : 0;
      const activeRatioPct = Math.min(100, Math.round((activeCount / 12) * 100));
      const openPaper = Number(paperPositions?.open_count ?? 0);
      const closedPaper = Number(paperPositions?.closed_count ?? 0);
      const netMtm = Number(paperPositions?.net_mtm ?? 0);
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><Cpu size={12} /></span>
              12 ALGOS ENGINE
            </span>
            <span className={`dash-widget-pill mono ${armed ? 'dash-pill-pos' : ''}`}>
              <span className="dash-live-dot" />
              {armed ? 'ARMED' : 'STANDBY'}
            </span>
          </div>

          <div className="dash-regime-spectrum" title={`Active strategy slots: ${activeCount} / 12`}>
            <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(4, activeRatioPct)}%`, background: '#6366f1' }} />
            <div className="dash-regime-seg" style={{ width: `${Math.max(2, 100 - activeRatioPct)}%`, background: 'color-mix(in srgb, var(--text-muted) 22%, transparent)' }} />
          </div>

          <div className="dash-summary-kpi-grid">
            <Link to="/lab/algos" className="dash-summary-kpi dash-summary-kpi-link">
              <span>Scheduler Phase</span>
              <strong className="mono">{phase}</strong>
            </Link>
            <Link to="/lab/algos" className="dash-summary-kpi dash-summary-kpi-link">
              <span>Active Strategies</span>
              <strong className="mono">{activeCount} / 12</strong>
            </Link>
            <Link to="/lab/blotter" className="dash-summary-kpi dash-summary-kpi-link">
              <span>Paper Positions</span>
              <strong className="mono">{openPaper} open · {closedPaper} closed</strong>
            </Link>
            <Link to="/lab/blotter" className="dash-summary-kpi dash-summary-kpi-link">
              <span>Paper Net MTM</span>
              <strong className={`mono ${netMtm >= 0 ? 'profit' : 'loss'}`}>
                {netMtm >= 0 ? '+' : '-'}{formatCurrency(Math.abs(netMtm))}
              </strong>
            </Link>
          </div>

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
      return (
        <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
          {() => (<>
          <div className="dash-widget-head">
            <span className="dash-widget-kicker">
              <span className="dash-widget-icon-badge"><ShieldAlert size={12} /></span>
              MARKOV REGIME &amp; RISK
            </span>
            <span className="dash-widget-pill mono">
              <span className="dash-live-dot" />
              {markovRegime?.available ? `${regimeName.toUpperCase()} HMM` : 'Offline'}
            </span>
          </div>

          {markovRegime?.available ? (
            <>
              <div className="dash-regime-spectrum" title={`Bull ${bullPct.toFixed(1)}% · Chop ${chopPct.toFixed(1)}% · Bear ${bearPct.toFixed(1)}%`}>
                <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(2, bullPct)}%`, background: '#10b981' }} />
                <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(2, chopPct)}%`, background: '#f59e0b' }} />
                <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(2, bearPct)}%`, background: '#f43f5e' }} />
              </div>

              <div className="dash-summary-kpi-grid">
                <div className="dash-summary-kpi">
                  <span>Bull / Chop / Bear</span>
                  <strong className="mono">{bullPct.toFixed(0)}% / {chopPct.toFixed(0)}% / {bearPct.toFixed(0)}%</strong>
                </div>
                <div className="dash-summary-kpi">
                  <span>E[Duration]</span>
                  <strong className="mono">{expectedDays > 0 ? `${expectedDays.toFixed(1)} days` : '--'}</strong>
                </div>
                <div className="dash-summary-kpi">
                  <span>India VIX</span>
                  <strong className="mono">{markovRegime.latest_vix != null ? Number(markovRegime.latest_vix).toFixed(2) : '--'}</strong>
                </div>
                <div className="dash-summary-kpi">
                  <span>HMM Sample</span>
                  <strong className="mono">{Number(markovRegime.observations ?? 0).toLocaleString('en-IN')}d</strong>
                </div>
              </div>
            </>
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
    const eqRetPct = analyzerData?.yield_by_asset_class?.Equities;
    const mfRetPct = analyzerData?.yield_by_asset_class?.['Mutual Funds'];
    const topSector = analyzerData?.sector_breakdown?.[0];
    const totalWealthPool = Math.max(1, eqVal + mfVal + totalAvailableCash);
    const eqSharePct = (eqVal / totalWealthPool) * 100;
    const mfSharePct = (mfVal / totalWealthPool) * 100;
    const cashSharePct = Math.max(0, 100 - eqSharePct - mfSharePct);
    return (
      <WidgetCardShell key={w.id} id={w.id} label={w.label} accentColor={w.color} className={`dash-widget-card dash-adv-card dash-adv-card-wide ${customizing ? 'customizing' : ''}`} dragProps={dragProps} reorderBar={reorderBar}>
        {() => (<>
        <div className="dash-widget-head">
          <span className="dash-widget-kicker">
            <span className="dash-widget-icon-badge"><Receipt size={12} /></span>
            YIELD, SIP &amp; TAX HUB
          </span>
          <span className={`dash-widget-pill mono ${totalRetPct >= 0 ? 'dash-pill-pos' : ''}`}>
            <span className="dash-live-dot" />
            {analyzerData ? `${totalRetPct >= 0 ? '+' : ''}${totalRetPct.toFixed(1)}% Return` : 'Syncing'}
          </span>
        </div>

        <div className="dash-regime-spectrum" title={`Eq ${eqSharePct.toFixed(0)}% · MF ${mfSharePct.toFixed(0)}% · Cash ${cashSharePct.toFixed(0)}%`}>
          <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(4, eqSharePct)}%`, background: '#6366f1' }} />
          <div className="dash-regime-seg dash-bar-shimmer" style={{ width: `${Math.max(4, mfSharePct)}%`, background: '#14b8a6' }} />
          <div className="dash-regime-seg" style={{ width: `${Math.max(2, cashSharePct)}%`, background: '#10b981' }} />
        </div>

        {analyzerData ? (
          <div className="dash-summary-kpi-grid">
            <div className="dash-summary-kpi">
              <span>Equities vs MF Yield</span>
              <strong className="mono">
                {eqRetPct != null ? `${Number(eqRetPct).toFixed(1)}%` : '--'} / {mfRetPct != null ? `${Number(mfRetPct).toFixed(1)}%` : '--'}
              </strong>
            </div>
            <div className="dash-summary-kpi">
              <span>Monthly SIP Commitment</span>
              <strong className="mono">{formatCurrency(monthlySip)} / mo</strong>
            </div>
            <div className="dash-summary-kpi">
              <span>Net Family Gain</span>
              <strong className={`mono ${Number(analyzerData.family_total_pnl ?? 0) >= 0 ? 'profit' : 'loss'}`}>
                {Number(analyzerData.family_total_pnl ?? 0) >= 0 ? '+' : '-'}{formatCurrency(Math.abs(Number(analyzerData.family_total_pnl ?? 0)))}
              </strong>
            </div>
            <div className="dash-summary-kpi">
              <span>Top Sector Exposure</span>
              <strong className="mono" title={topSector?.sector}>
                {topSector ? `${String(topSector.sector).split(' ')[0]} ${Number(topSector.percentage).toFixed(1)}%` : '--'}
              </strong>
            </div>
          </div>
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
