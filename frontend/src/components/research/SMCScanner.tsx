import { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import * as d3 from 'd3';
import {
  ShieldCheck, ArrowUpRight, ArrowDownRight, RefreshCw, Search,
  Layers, BarChart2, Eye, Zap, AlertCircle, Clock, Crosshair
} from 'lucide-react';
import { fetchSMCScanner } from '../../utils/api';
import { formatCurrency, formatTargetUpsideSuffix } from '../../utils/formatters';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { useTablePagination, useTableSort } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './SMCScanner.css';

export interface SMCSetup {
  id: string;
  symbol: string;
  timeframe: string;
  setup_type: 'ORDER_BLOCK' | 'FVG' | 'SWEEP';
  direction: 'BULLISH' | 'BEARISH';
  zone_high: number;
  zone_low: number;
  last_price: number;
  distance_pct: number;
  volume_ratio: number;
  displacement_ratio: number;
  score: number;
  timestamp: string;
  status: string;
  lifecycle?: 'UNTOUCHED' | 'TOUCHED' | 'FILLED' | string;
  level_name?: string;
  vwap?: number | null;
  last_structure_event?: { type?: string; direction?: string; price?: number } | null;
}

function SmcZoneLadderSvg({ setup }: { setup: SMCSetup }) {
  const isBull = setup.direction === 'BULLISH';
  const entry = isBull ? setup.zone_high : setup.zone_low;
  const stop = isBull ? setup.zone_low : setup.zone_high;
  const zoneSpan = Math.max(0.01, Math.abs(setup.zone_high - setup.zone_low));
  const target2R = isBull ? entry + 2 * zoneSpan : entry - 2 * zoneSpan;

  const pricePts = [setup.zone_low, setup.zone_high, setup.last_price, target2R];
  if (setup.vwap && setup.vwap > 0) pricePts.push(setup.vwap);
  if (setup.last_structure_event?.price && setup.last_structure_event.price > 0) {
    pricePts.push(Number(setup.last_structure_event.price));
  }
  const minRaw = Math.min(...pricePts);
  const maxRaw = Math.max(...pricePts);
  const pad = Math.max(zoneSpan * 0.65, (maxRaw - minRaw) * 0.16, setup.last_price * 0.002);
  const lo = minRaw - pad;
  const hi = maxRaw + pad;

  const W = 640;
  const H = 220;
  const PL = 22;
  const PR = 176;
  const PT = 22;
  const PB = 20;
  const PW = W - PL - PR;
  const PH = H - PT - PB;
  const toY = (p: number) => PT + PH - ((p - lo) / Math.max(0.0001, hi - lo)) * PH;

  const yHigh = toY(setup.zone_high);
  const yLow = toY(setup.zone_low);
  const yZoneTop = Math.min(yHigh, yLow);
  const yZoneH = Math.max(14, Math.abs(yLow - yHigh));
  const yLtp = toY(setup.last_price);
  const yTarget = toY(target2R);
  const yEntry = toY(entry);
  const yStop = toY(stop);
  const zoneColor = isBull ? 'var(--profit-green, #5eead4)' : 'var(--loss-red, #fb7185)';
  const zoneFill = isBull ? 'rgba(94, 234, 212, 0.14)' : 'rgba(251, 113, 133, 0.14)';

  // Collision-free Y placement for right-side price tags (minimum 20px vertical separation)
  const rawTags = [
    { key: 'target', rawY: yTarget, label: `TARGET 2R · ${formatCurrency(target2R)}${formatTargetUpsideSuffix(target2R, entry, null, setup.direction)}`, color: 'var(--profit-green, #5eead4)' },
    { key: 'entry', rawY: yEntry, label: `ENTRY · ${formatCurrency(entry)}`, color: 'var(--text-primary)' },
    { key: 'stop', rawY: yStop, label: `STOP · ${formatCurrency(stop)}`, color: 'var(--loss-red, #fb7185)' },
  ].sort((a, b) => a.rawY - b.rawY);

  const minGap = 20;
  const placedTags = rawTags.map((t) => ({ ...t, labelY: t.rawY }));
  for (let i = 1; i < placedTags.length; i++) {
    if (placedTags[i].labelY - placedTags[i - 1].labelY < minGap) {
      placedTags[i].labelY = placedTags[i - 1].labelY + minGap;
    }
  }
  const maxAllowedY = H - PB;
  if (placedTags[placedTags.length - 1].labelY > maxAllowedY) {
    const shift = placedTags[placedTags.length - 1].labelY - maxAllowedY;
    for (let i = placedTags.length - 1; i >= 0; i--) {
      placedTags[i].labelY -= shift;
      if (i > 0 && placedTags[i].labelY - placedTags[i - 1].labelY < minGap) {
        placedTags[i - 1].labelY = placedTags[i].labelY - minGap;
      }
    }
  }

  // Place LTP badge cleanly on the live price marker inside the plot (never colliding with right tags)
  const ltpMarkerX = PL + PW * 0.72;
  const ltpPillW = 122;
  const ltpPillX = Math.max(PL + 8, ltpMarkerX - ltpPillW / 2);
  const ltpPillAbove = yLtp - PT > 30;
  const ltpPillY = ltpPillAbove ? yLtp - 26 : yLtp + 8;

  return (
    <svg
      className="smc-zone-ladder-svg"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${setup.symbol} ${setup.setup_type} price zone ladder`}
    >
      {/* Subtle 7% Horizontal Price Gridlines */}
      {[0.2, 0.5, 0.8].map((frac) => {
        const gy = PT + PH * frac;
        return <line key={frac} x1={PL} y1={gy} x2={PL + PW} y2={gy} stroke="var(--chart-grid-h, rgba(255,255,255,0.07))" />;
      })}

      {/* Subtle 1:2 Target Corridor */}
      <rect
        x={PL}
        y={Math.min(yEntry, yTarget)}
        width={PW}
        height={Math.max(4, Math.abs(yTarget - yEntry))}
        rx={4}
        fill={isBull ? 'rgba(94, 234, 212, 0.06)' : 'rgba(251, 113, 133, 0.06)'}
      />

      {/* Order Block / FVG / Sweep Zone Box */}
      <rect
        x={PL}
        y={yZoneTop}
        width={PW}
        height={yZoneH}
        rx={5}
        fill={zoneFill}
        stroke={zoneColor}
        strokeWidth={1.4}
      />
      <text
        x={PL + 10}
        y={yZoneH >= 18 ? yZoneTop + yZoneH / 2 + 3.5 : (isBull ? yZoneTop + yZoneH + 13 : yZoneTop - 5)}
        fontSize="10"
        fontWeight="800"
        fill={zoneColor}
        className="mono"
      >
        {isBull ? 'DEMAND' : 'SUPPLY'} {setup.setup_type.replace('_', ' ')} ({formatCurrency(setup.zone_low)} – {formatCurrency(setup.zone_high)})
      </text>

      {/* Target 1:2, Entry & Stop Horizontal Levels */}
      <line x1={PL} y1={yTarget} x2={PL + PW} y2={yTarget} stroke="var(--profit-green, #5eead4)" strokeWidth={1.3} strokeDasharray="5 3" />
      <line x1={PL} y1={yEntry} x2={PL + PW} y2={yEntry} stroke={zoneColor} strokeWidth={1.2} />
      <line x1={PL} y1={yStop} x2={PL + PW} y2={yStop} stroke="var(--loss-red, #fb7185)" strokeWidth={1.2} strokeDasharray="3 3" />

      {/* Collision-Free Right-Side Price Tags with Leader Elbows */}
      {placedTags.map((t) => (
        <g key={t.key}>
          <path
            d={`M ${PL + PW} ${t.rawY.toFixed(1)} L ${PL + PW + 10} ${t.labelY.toFixed(1)}`}
            fill="none"
            stroke={t.color}
            strokeWidth={1}
            opacity={0.65}
          />
          <text x={PL + PW + 14} y={t.labelY + 3.5} fontSize="10" fontWeight="700" fill={t.color} className="mono">
            {t.label}
          </text>
        </g>
      ))}

      {/* VWAP Reference if present */}
      {setup.vwap != null && setup.vwap > 0 && (
        <g opacity={0.85}>
          <line x1={PL} y1={toY(setup.vwap)} x2={PL + PW} y2={toY(setup.vwap)} stroke="var(--accent-violet, #a59ed1)" strokeWidth={1} strokeDasharray="2 4" />
          <text x={PL + 10} y={toY(setup.vwap) - 4} fontSize="9" fontWeight="700" fill="var(--accent-violet, #a59ed1)" className="mono">
            VWAP {formatCurrency(setup.vwap)}
          </text>
        </g>
      )}

      {/* Live LTP Marker & Inline Plot Pill */}
      <line x1={PL} y1={yLtp} x2={PL + PW} y2={yLtp} stroke="var(--accent-cyan, #78b8c8)" strokeWidth={1.5} />
      <circle cx={ltpMarkerX} cy={yLtp} r={4.5} fill="var(--accent-cyan, #78b8c8)" stroke="var(--bg-card, #1c1f24)" strokeWidth={1.5} />
      <rect x={ltpPillX} y={ltpPillY} width={ltpPillW} height="19" rx="5" fill="var(--bg-card, #1c1f24)" stroke="var(--accent-cyan, #78b8c8)" strokeWidth={1} />
      <text x={ltpPillX + ltpPillW / 2} y={ltpPillY + 13} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="var(--accent-cyan, #78b8c8)" className="mono">
        LTP {formatCurrency(setup.last_price)}
      </text>
    </svg>
  );
}

interface SMCScannerProps {
  onSelectSymbol?: (symbol: string) => void;
  onOpenTrading?: (symbol: string) => void;
  isCockpit?: boolean;
  sharedSearch?: string;
}

export function SMCScanner({ onSelectSymbol, onOpenTrading, isCockpit = false, sharedSearch }: SMCScannerProps) {
  const [timeframe, setTimeframe] = useState<string>('15m');
  const [direction, setDirection] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');
  const [setupType, setSetupType] = useState<'ALL' | 'ORDER_BLOCK' | 'FVG' | 'SWEEP'>('ALL');
  const [minScore, setMinScore] = useState<number>(50);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'scatter'>('scatter');
  const [hoveredSetup, setHoveredSetup] = useState<SMCSetup | null>(null);
  const scatterSvgRef = useRef<SVGSVGElement | null>(null);

  // Sync with shared search from parent cockpit if provided
  useEffect(() => {
    if (sharedSearch !== undefined) {
      setSearchQuery(sharedSearch === 'ALL' ? '' : sharedSearch);
    }
  }, [sharedSearch]);

  // Scatter Map controls
  const [scatterDedupe, setScatterDedupe] = useState<boolean>(true); // default true: 1 prime zone per symbol
  const [scatterLabelMode, setScatterLabelMode] = useState<'smart' | 'hover' | 'all'>('smart');
  const [scatterFilterType, setScatterFilterType] = useState<'ALL' | 'ORDER_BLOCK' | 'FVG' | 'SWEEP'>('ALL');
  const [scatterSearch, setScatterSearch] = useState<string>('');

  const [setups, setSetups] = useState<SMCSetup[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const { openQuickTrade } = useQuickTrade();

  // Detailed zone preview modal
  const [previewSetup, setPreviewSetup] = useState<SMCSetup | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSMCScanner({
        timeframe,
        direction,
        setup_type: setupType,
        min_score: minScore,
      });
      if (res && Array.isArray(res.setups)) {
        setSetups(res.setups);
      } else {
        setSetups([]);
      }
      setLastRefreshed(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    } catch (err: any) {
      setError(err?.message || 'Failed to scan SMC setups');
    } finally {
      setLoading(false);
    }
  }, [timeframe, direction, setupType, minScore]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto refresh interval
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadData();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadData]);

  // Filtered setups by search query (deferred so typing stays 60fps)
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const filteredSetups = useMemo(() => {
    if (!deferredSearchQuery.trim()) return setups;
    const q = deferredSearchQuery.toUpperCase();
    return setups.filter(s => s.symbol.toUpperCase().includes(q));
  }, [setups, deferredSearchQuery]);

  // Telemetry stats
  const stats = useMemo(() => {
    const total = filteredSetups.length;
    const bullish = filteredSetups.filter(s => s.direction === 'BULLISH').length;
    const bearish = filteredSetups.filter(s => s.direction === 'BEARISH').length;
    const topScore = filteredSetups.reduce((max, s) => Math.max(max, s.score), 0);
    return { total, bullish, bearish, topScore };
  }, [filteredSetups]);

  // Unique symbols count
  const uniqueSymbolCount = useMemo(() => {
    return new Set(setups.map(s => s.symbol)).size;
  }, [setups]);

  // Filter and deduplicate for scatter visualization
  const scatterSetups = useMemo(() => {
    let list = setups;

    // Direction filter
    if (direction !== 'ALL') {
      list = list.filter(s => s.direction === direction);
    }

    // Type filter
    if (scatterFilterType !== 'ALL') {
      list = list.filter(s => s.setup_type === scatterFilterType);
    }

    // Search query within scatter
    const query = (scatterSearch || searchQuery).trim().toUpperCase();
    if (query) {
      list = list.filter(s => s.symbol.toUpperCase().includes(query));
    }

    // Deduplicate to show the primary (highest-impact) zone per stock
    if (scatterDedupe) {
      const bySym = new Map<string, SMCSetup>();
      for (const s of list) {
        const existing = bySym.get(s.symbol);
        if (!existing) {
          bySym.set(s.symbol, s);
        } else {
          // Rank by combination of score and proximity
          const existingRank = existing.score - Math.abs(existing.distance_pct) * 4;
          const currentRank = s.score - Math.abs(s.distance_pct) * 4;
          if (currentRank > existingRank) {
            bySym.set(s.symbol, s);
          }
        }
      }
      list = Array.from(bySym.values());
    }

    return list;
  }, [setups, direction, scatterFilterType, scatterSearch, searchQuery, scatterDedupe]);

  const smcSort = useTableSort<SMCSetup>(
    filteredSetups,
    {
      symbol: (s) => s.symbol,
      setup_type: (s) => s.setup_type,
      direction: (s) => s.direction,
      zone: (s) => s.zone_low,
      last_price: (s) => s.last_price,
      distance_pct: (s) => Math.abs(s.distance_pct),
      volume_ratio: (s) => s.volume_ratio,
      score: (s) => s.score,
      status: (s) => s.status,
    },
    'score',
    false
  );
  const setupsPagination = useTablePagination(smcSort.sortedItems, 10);

  // Deterministic pseudo-random jitter based on setup id
  const getJitter = (id: string, seed: number = 0) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = (hash << 5) - hash + id.charCodeAt(i) + seed;
      hash |= 0;
    }
    return ((Math.abs(hash) % 1000) / 1000 - 0.5); // between -0.5 and +0.5
  };

  const SCATTER_W = 920;
  const SCATTER_H = 540;
  const PLOT_LEFT = 68;
  const PLOT_RIGHT = 892;
  const PLOT_TOP = 44;
  const PLOT_BOTTOM = 472;
  const ORIGIN_X = (PLOT_LEFT + PLOT_RIGHT) / 2; // 480
  const ORIGIN_Y = (PLOT_TOP + PLOT_BOTTOM) / 2; // 258
  const HALF_PLOT_W = (PLOT_RIGHT - PLOT_LEFT) / 2 - 14; // 398
  const HALF_PLOT_H = (PLOT_BOTTOM - PLOT_TOP) / 2 - 16; // 198

  const { processedPoints, maxYScale, primeBandOffsetPx } = useMemo(() => {
    if (scatterSetups.length === 0) {
      return { processedPoints: [], maxYScale: 3.0, primeBandOffsetPx: 50 };
    }

    const withRaw = scatterSetups.map((setup) => {
      const isBull = setup.direction === 'BULLISH';

      // X: Directional impulse/conviction distributed across [±0.45, ±3.75]
      const zoneWidthPct = setup.last_price > 0
        ? ((setup.zone_high - setup.zone_low) / setup.last_price) * 100
        : 0;
      const baseImpulse = setup.setup_type === 'ORDER_BLOCK'
        ? Math.max(0, setup.displacement_ratio - 0.8) * 0.9 + Math.max(0, setup.volume_ratio - 1.0) * 0.25
        : Math.min(1.4, zoneWidthPct * 1.8);
      const scoreComponent = Math.max(0, (setup.score - 50) / 50) * 1.35;
      const tieBreak = getJitter(setup.id, 1) * 0.48;
      const magX = Math.max(0.45, Math.min(3.75, 0.45 + scoreComponent + baseImpulse * 0.95 + tieBreak));
      const xVal = isBull ? magX : -magX;

      // Y: Signed spot offset vs zone anchor (%) so Bullish above-demand (+Y) and Bearish below-supply (-Y) spread diagonally
      const anchor = setup.setup_type === 'FVG'
        ? (setup.zone_high + setup.zone_low) / 2
        : (isBull ? setup.zone_high : setup.zone_low);
      const rawSigned = setup.last_price > 0
        ? ((setup.last_price - anchor) / setup.last_price) * 100
        : (isBull ? setup.distance_pct : -setup.distance_pct);
      const tieY = getJitter(setup.id, 2) * 0.08;
      const yVal = rawSigned + tieY;

      return { setup, isBull, xVal, yVal, rawSigned };
    });

    const maxAbs = Math.max(...withRaw.map((p) => Math.abs(p.yVal)), 1.5);
    const maxY = Math.max(2.0, Math.min(4.5, Math.ceil(maxAbs * 2) / 2 + 0.25));
    const projectY = (val: number) => {
      if (val === 0) return ORIGIN_Y;
      const norm = Math.sign(val) * Math.min(1, Math.pow(Math.abs(val) / maxY, 0.62));
      return ORIGIN_Y - norm * HALF_PLOT_H;
    };

    const points = withRaw.map((p) => {
      const cx = ORIGIN_X + (p.xVal / 4.0) * HALF_PLOT_W;
      const cy = projectY(p.yVal);
      const r = Math.max(5.5, 5.5 + ((p.setup.score - 50) / 50) * 6.5);
      return {
        setup: p.setup,
        isBull: p.isBull,
        cx,
        cy,
        r,
        xVal: p.xVal,
        yVal: p.rawSigned,
      };
    });

    const bandPx = Math.abs(ORIGIN_Y - projectY(0.5));
    return { processedPoints: points, maxYScale: maxY, primeBandOffsetPx: bandPx };
  }, [scatterSetups]);

  const delaunay = useMemo(() => {
    if (processedPoints.length === 0) return null;
    return d3.Delaunay.from(
      processedPoints,
      d => d.cx,
      d => d.cy
    );
  }, [processedPoints]);

  const handleScatterMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!delaunay || !scatterSvgRef.current || processedPoints.length === 0) return;
    const [x, y] = d3.pointer(e.nativeEvent, scatterSvgRef.current);
    if (x < PLOT_LEFT - 10 || x > PLOT_RIGHT + 10 || y < PLOT_TOP - 10 || y > PLOT_BOTTOM + 10) {
      if (hoveredSetup) setHoveredSetup(null);
      return;
    }
    const idx = delaunay.find(x, y);
    if (idx >= 0 && idx < processedPoints.length) {
      const nearest = processedPoints[idx];
      if (nearest.setup.id !== hoveredSetup?.id) {
        setHoveredSetup(nearest.setup);
      }
    }
  }, [delaunay, processedPoints, hoveredSetup]);

  const hoveredPoint = useMemo(() => {
    if (!hoveredSetup) return null;
    return processedPoints.find(p => p.setup.id === hoveredSetup.id) || null;
  }, [hoveredSetup, processedPoints]);

  const hoverOnlyId = scatterLabelMode === 'hover' ? hoveredSetup?.id : null;

  const topLabeledIds = useMemo(() => {
    if (scatterLabelMode === 'hover') {
      return hoverOnlyId ? new Set([hoverOnlyId]) : new Set<string>();
    }
    if (scatterLabelMode === 'all') {
      return new Set(scatterSetups.map(s => s.id));
    }

    // 'smart': Balanced top 12 highest-conviction setups across Bullish & Bearish
    const rankOf = (s: SMCSetup) => s.score - Math.abs(s.distance_pct) * 3;
    const bull = [...scatterSetups].filter(s => s.direction === 'BULLISH').sort((a, b) => rankOf(b) - rankOf(a));
    const bear = [...scatterSetups].filter(s => s.direction === 'BEARISH').sort((a, b) => rankOf(b) - rankOf(a));
    const picks: SMCSetup[] = [];
    let bi = 0;
    let si = 0;
    while (picks.length < 12 && (bi < bull.length || si < bear.length)) {
      if (bi < bull.length) picks.push(bull[bi++]);
      if (picks.length < 12 && si < bear.length) picks.push(bear[si++]);
    }
    return new Set(picks.map(s => s.id));
  }, [scatterSetups, scatterLabelMode, hoverOnlyId]);

  // Deterministic ring-search placement solver strictly guaranteeing non-overlapping pill labels near their bubbles
  const resolvedLabels = useMemo(() => {
    const map = new Map<string, { lx: number; ly: number; w: number; h: number; needsLeader: boolean }>();
    const active = processedPoints.filter(p => topLabeledIds.has(p.setup.id));
    if (active.length === 0) return map;

    const quadrantObstacles = [
      { x1: 74, y1: 48, x2: 306, y2: 78 },
      { x1: 654, y1: 48, x2: 886, y2: 78 },
      { x1: 74, y1: 436, x2: 316, y2: 468 },
      { x1: 646, y1: 436, x2: 886, y2: 468 },
      { x1: ORIGIN_X - 190, y1: ORIGIN_Y - primeBandOffsetPx - 18, x2: ORIGIN_X - 6, y2: ORIGIN_Y - primeBandOffsetPx + 2 },
    ];

    // Place highest-score setups first so tight clusters fan outward naturally
    const ordered = [...active].sort((a, b) => b.setup.score - a.setup.score);
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];

    const isFree = (x: number, y: number, w: number, h: number, isBull: boolean) => {
      const minX = isBull ? ORIGIN_X + w / 2 + 8 : PLOT_LEFT + w / 2 + 6;
      const maxX = isBull ? PLOT_RIGHT - w / 2 - 6 : ORIGIN_X - w / 2 - 8;
      if (x < minX || x > maxX || y < PLOT_TOP + h / 2 + 6 || y > PLOT_BOTTOM - h / 2 - 6) return false;

      // Clear quadrant badges
      for (const box of quadrantObstacles) {
        if (x + w / 2 + 6 > box.x1 && x - w / 2 - 6 < box.x2 && y + h / 2 + 6 > box.y1 && y - h / 2 - 6 < box.y2) {
          return false;
        }
      }

      // Clear all bubble circles
      for (const pt of processedPoints) {
        const nx = Math.max(x - w / 2, Math.min(pt.cx, x + w / 2));
        const ny = Math.max(y - h / 2, Math.min(pt.cy, y + h / 2));
        if (Math.hypot(x - nx, y - ny) < pt.r + 5) return false;
      }

      // Clear all already-placed pill labels
      for (const p of placed) {
        if (Math.abs(x - p.x) < (w + p.w) / 2 + 7 && Math.abs(y - p.y) < (h + p.h) / 2 + 5) {
          return false;
        }
      }
      return true;
    };

    const radiiOffsets = [18, 28, 40, 54, 70, 88, 108, 130];
    // Angles ordered to favor direct N/S/diagonal slots close to the bubble before wider swings
    const anglesDeg = [-90, 90, -60, 60, -120, 120, -30, 30, -150, 150, 0, 180];

    for (const p of ordered) {
      const w = Math.max(54, p.setup.symbol.length * 6.8 + 16);
      const h = 19;

      // Prefer vertical side pointing away from edge / crowded half
      const preferUpFirst = p.cy > PLOT_BOTTOM - 105 || (p.cy < ORIGIN_Y - 35 && p.cy > PLOT_TOP + 100);
      const orderedAngles = preferUpFirst
        ? anglesDeg
        : [90, -90, 60, -60, 120, -120, 30, -30, 150, -150, 0, 180];

      let best: { x: number; y: number } | null = null;
      for (const radOff of radiiOffsets) {
        const dist = p.r + radOff;
        for (const deg of orderedAngles) {
          const rad = (deg * Math.PI) / 180;
          const cxTry = p.cx + Math.cos(rad) * dist * 1.15;
          const cyTry = p.cy + Math.sin(rad) * dist;
          if (isFree(cxTry, cyTry, w, h, p.isBull)) {
            best = { x: cxTry, y: cyTry };
            break;
          }
        }
        if (best) break;
      }

      if (best) {
        placed.push({ x: best.x, y: best.y, w, h });
        const d = Math.hypot(best.x - p.cx, best.y - p.cy);
        map.set(p.setup.id, {
          lx: best.x,
          ly: best.y,
          w,
          h,
          needsLeader: d > p.r + 22,
        });
      }
    }
    return map;
  }, [processedPoints, topLabeledIds, primeBandOffsetPx]);

  const handleLaunchTrade = (setup: SMCSetup) => {
    const side: 'BUY' | 'SELL' = setup.direction === 'BULLISH' ? 'BUY' : 'SELL';
    const entryPrice = side === 'BUY' ? setup.zone_high : setup.zone_low;
    openQuickTrade({
      symbol: setup.symbol,
      initialTxType: side,
      initialPrice: entryPrice
    });
  };

  const handleInspectChart = (symbol: string) => {
    if (onOpenTrading) {
      onOpenTrading(symbol);
    } else if (onSelectSymbol) {
      onSelectSymbol(symbol);
    }
  };

  return (
    <div className="smc-scanner-container anim-slide-up">
      {/* Live Scanning Laser Beam */}
      <div className={`smc-scanning-beam ${loading ? 'active' : ''}`} />

      {/* Top Controls / Header */}
      {isCockpit ? (
        <div className="smc-cockpit-compact-bar">
          <div className="smc-cockpit-stats">
            <span className="smc-cockpit-badge font-mono">{stats.total} Setups</span>
            <span className="smc-cockpit-stat text-emerald font-mono">↑{stats.bullish} Dem</span>
            <span className="smc-cockpit-stat text-rose font-mono">↓{stats.bearish} Sup</span>
            <span className="smc-cockpit-stat text-amber font-mono">Top {stats.topScore.toFixed(0)}</span>
          </div>

          <div className="smc-cockpit-controls">
            {/* Timeframe */}
            <div className="smc-btn-toggle-group mini">
              {['5m', '15m', '1h', '1d'].map(tf => (
                <button
                  key={tf}
                  className={`smc-toggle-btn mini ${timeframe === tf ? 'active' : ''}`}
                  onClick={() => setTimeframe(tf)}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Direction */}
            <div className="smc-btn-toggle-group mini">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'BULLISH', label: 'Dem' },
                { id: 'BEARISH', label: 'Sup' },
              ].map(d => (
                <button
                  key={d.id}
                  className={`smc-toggle-btn mini ${direction === d.id ? 'active' : ''}`}
                  onClick={() => setDirection(d.id as any)}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Search filter if user wants to narrow further */}
            <div className="smc-search-box mini">
              <Search size={12} className="smc-search-icon" />
              <input
                type="text"
                placeholder="Ticker..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="smc-search-input mini"
              />
            </div>

            {/* View Switch */}
            <div className="smc-view-toggle mini">
              <button
                className={`smc-view-btn mini ${viewMode === 'scatter' ? 'active' : ''}`}
                onClick={() => setViewMode('scatter')}
                title="Cartesian Dispersion Map"
              >
                <Crosshair size={12} />
                <span>Map</span>
              </button>
              <button
                className={`smc-view-btn mini ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Data Table"
              >
                <BarChart2 size={12} />
                <span>List</span>
              </button>
              <button
                className={`smc-view-btn mini ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Cards Grid"
              >
                <Layers size={12} />
                <span>Cards</span>
              </button>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="smc-refresh-btn mini"
              title="Refresh SMC Feed"
            >
              <RefreshCw size={12} className={loading ? 'spinning' : ''} />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top Telemetry Header */}
          <div className="smc-telemetry-header">
            <div className="smc-header-left">
              <div className="smc-badge-pill">INSTITUTIONAL SMC SCANNER</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 className="smc-title" style={{ margin: 0 }}>Smart Money Concepts & Order Blocks</h2>
                <SectionHelpButton guideKey="labSmc" title="SMC & Order Block Scanner Guide" />
              </div>
              <p className="smc-subtitle">
                Algorithmic detection of institutional demand/supply order blocks, fair value gaps, and liquidity sweeps across NSE F&amp;O.
              </p>
            </div>

            <div className="smc-header-metrics">
              <div className="smc-metric-card">
                <span className="smc-metric-label">ACTIVE SETUPS</span>
                <span className="smc-metric-value">{stats.total}</span>
              </div>
              <div className="smc-metric-card bullish">
                <span className="smc-metric-label">BULLISH DEMAND</span>
                <span className="smc-metric-value text-emerald">{stats.bullish}</span>
              </div>
              <div className="smc-metric-card bearish">
                <span className="smc-metric-label">BEARISH SUPPLY</span>
                <span className="smc-metric-value text-rose">{stats.bearish}</span>
              </div>
              <div className="smc-metric-card">
                <span className="smc-metric-label">TOP SETUP SCORE</span>
                <span className="smc-metric-value text-amber">{stats.topScore.toFixed(0)}/100</span>
              </div>
            </div>
          </div>

          {/* Control & Filter Toolbar */}
          <div className="smc-toolbar">
            <div className="smc-filter-group">
              <label className="smc-label">TIMEFRAME</label>
              <div className="smc-btn-toggle-group">
                {['5m', '15m', '1h', '1d'].map(tf => (
                  <button
                    key={tf}
                    className={`smc-toggle-btn ${timeframe === tf ? 'active' : ''}`}
                    onClick={() => setTimeframe(tf)}
                  >
                    {tf.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">DIRECTION</label>
              <div className="smc-btn-toggle-group">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'BULLISH', label: 'Demand (Bull)' },
                  { id: 'BEARISH', label: 'Supply (Bear)' },
                ].map(d => (
                  <button
                    key={d.id}
                    className={`smc-toggle-btn ${direction === d.id ? 'active' : ''}`}
                    onClick={() => setDirection(d.id as any)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">SETUP TYPE</label>
              <div className="smc-btn-toggle-group">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'ORDER_BLOCK', label: 'Order Blocks' },
                  { id: 'FVG', label: 'FVG Imbalances' },
                  { id: 'SWEEP', label: 'Liquidity Sweeps' },
                ].map(t => (
                  <button
                    key={t.id}
                    className={`smc-toggle-btn ${setupType === t.id ? 'active' : ''}`}
                    onClick={() => setSetupType(t.id as any)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">MIN SCORE: {minScore}</label>
              <input
                type="range"
                min="40"
                max="95"
                step="5"
                value={minScore}
                onChange={e => setMinScore(Number(e.target.value))}
                className="smc-range-slider"
              />
            </div>

            <div className="smc-toolbar-actions">
              <div className="smc-search-box">
                <Search size={14} className="smc-search-icon" />
                <input
                  type="text"
                  placeholder="Search ticker..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="smc-search-input"
                />
              </div>

              <div className="smc-view-toggle">
                <button
                  className={`smc-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                  title="Card Grid"
                >
                  <Layers size={14} />
                </button>
                <button
                  className={`smc-view-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Data Table"
                >
                  <BarChart2 size={14} />
                </button>
                <button
                  className={`smc-view-btn ${viewMode === 'scatter' ? 'active' : ''}`}
                  onClick={() => setViewMode('scatter')}
                  title="Cartesian Dispersion Map"
                >
                  <Crosshair size={14} />
                </button>
              </div>

              <button
                onClick={loadData}
                disabled={loading}
                className="smc-refresh-btn"
                title="Refresh Scan"
              >
                <RefreshCw size={14} className={loading ? 'spinning' : ''} />
                <span>{lastRefreshed || 'Scan'}</span>
              </button>

              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`smc-view-btn ${autoRefresh ? 'active' : ''}`}
                title={autoRefresh ? 'Auto-refresh active (30s)' : 'Auto-refresh paused'}
              >
                <Clock size={14} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Overall Market Structure Summary Strip (Progressive Disclosure) */}
      {!isCockpit && filteredSetups.length > 0 && (() => {
        const bullCount = filteredSetups.filter(s => s.direction === 'BULLISH').length;
        const bullPct = Math.round((bullCount / filteredSetups.length) * 100);
        const obCount = filteredSetups.filter(s => s.setup_type === 'ORDER_BLOCK').length;
        const fvgCount = filteredSetups.filter(s => s.setup_type === 'FVG').length;
        const sweepCount = filteredSetups.filter(s => s.setup_type === 'SWEEP').length;
        const nearCount = filteredSetups.filter(s => Math.abs(s.distance_pct) <= 1.0).length;
        const avgScore = Math.round(filteredSetups.reduce((acc, s) => acc + s.score, 0) / filteredSetups.length);
        return (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '10px 14px',
            marginBottom: '12px',
            borderRadius: '8px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            fontSize: '12px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px' }}>
              <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Liquidity Bias
              </span>
              <div style={{ flex: 1, maxWidth: '180px', height: '6px', borderRadius: '3px', background: 'rgba(244, 63, 94, 0.35)', overflow: 'hidden' }}>
                <div style={{ width: `${bullPct}%`, height: '100%', background: 'var(--profit-green, #10b981)' }} />
              </div>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)' }}>{bullPct}% Demand</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--loss-red)' }}>{100 - bullPct}% Supply</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                OB: <strong>{obCount}</strong> · FVG: <strong>{fvgCount}</strong> · Sweep: <strong>{sweepCount}</strong>
              </span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber, #f59e0b)' }}>
                Near Zone (≤1%): <strong>{nearCount}</strong>
              </span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                Avg Score: <strong>{avgScore}/100</strong>
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {viewMode === 'scatter'
                  ? 'Hover any bubble for telemetry · Click to deploy'
                  : viewMode === 'grid'
                    ? 'Click Inspect for SL/Target levels or Trade to deploy'
                    : 'Click any row to inspect zone details'}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Main Content Area */}
      {error && (
        <div className="smc-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && filteredSetups.length === 0 ? (
        <div className="smc-loading-state">
          <RefreshCw size={24} className="spinning" />
          <p>Scanning NSE F&amp;O universe for institutional order blocks and liquidity voids...</p>
        </div>
      ) : filteredSetups.length === 0 ? (
        <div className="smc-empty-state">
          <ShieldCheck size={32} />
          <h3>No Setups Matching Current Criteria</h3>
          <p>Try lowering the minimum score or switching to a higher timeframe like 1h or 1D.</p>
        </div>
      ) : viewMode === 'grid' ? (
        <>
          <div className="smc-cards-grid">
            {setupsPagination.paginatedItems.map(setup => {
              const isBull = setup.direction === 'BULLISH';
              return (
                <div key={setup.id} className={`smc-card ${isBull ? 'bullish-card' : 'bearish-card'}`}>
                  <div className="smc-card-header">
                    <div className="smc-card-symbol-group">
                      <span className="smc-symbol">{setup.symbol}</span>
                      <span className="smc-timeframe-badge">{setup.timeframe.toUpperCase()}</span>
                    </div>
                    <div className="smc-badges-group">
                      <span className={`smc-direction-tag ${isBull ? 'tag-bullish' : 'tag-bearish'}`}>
                        <span className="smc-beacon-dot" />
                        {isBull ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        {isBull ? 'DEMAND ZONE' : 'SUPPLY ZONE'}
                      </span>
                      <span className="smc-type-tag">
                        {setup.setup_type === 'ORDER_BLOCK' ? 'ORDER BLOCK' : setup.setup_type === 'SWEEP' ? `SWEEP (${setup.level_name || 'LIQ'})` : `FVG${setup.lifecycle ? ` · ${setup.lifecycle}` : ''}`}
                      </span>
                    </div>
                  </div>

                  <div className="smc-card-metrics-grid">
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">ZONE BOUNDARY</span>
                      <span className="smc-subvalue font-mono">
                        {formatCurrency(setup.zone_low)} - {formatCurrency(setup.zone_high)}
                      </span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">LAST PRICE</span>
                      <span className="smc-subvalue font-mono">{formatCurrency(setup.last_price)}</span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">DISTANCE</span>
                      <span className={`smc-subvalue font-mono ${Math.abs(setup.distance_pct) <= 1.0 ? 'text-amber' : ''}`}>
                        {setup.distance_pct > 0 ? `+${setup.distance_pct}%` : `${setup.distance_pct}%`}
                      </span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">SCORE</span>
                      <span className="smc-subvalue text-emerald font-mono font-bold">
                        {setup.score.toFixed(0)}/100
                      </span>
                    </div>
                  </div>

                  <div className="smc-card-footer">
                    <div className="smc-surge-telemetry">
                      <span>Vol: {setup.volume_ratio}x</span>
                      <span>Displ: {setup.displacement_ratio}x</span>
                    </div>
                    <div className="smc-card-actions">
                      <button
                        className="smc-action-btn secondary group"
                        onClick={() => setPreviewSetup(setup)}
                        title="Inspect Zone"
                      >
                        <span className="btn-icon-disc"><Eye size={12} /></span>
                        <span>Inspect</span>
                      </button>
                      <button
                        className="smc-action-btn primary group"
                        onClick={() => handleLaunchTrade(setup)}
                        title="Deploy Limit Order at Zone"
                      >
                        <span className="btn-icon-disc"><Zap size={12} /></span>
                        <span>Trade</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredSetups.length > 0 && (
            <TablePagination
              currentPage={setupsPagination.currentPage}
              totalItems={setupsPagination.totalItems}
              pageSize={setupsPagination.pageSize}
              onPageChange={setupsPagination.setCurrentPage}
              onPageSizeChange={setupsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}
        </>
      ) : viewMode === 'table' ? (
        <div className="smc-table-wrapper">
          <table className="smc-table mobile-card-table">
            <thead>
              <tr>
                {[
                  { key: 'symbol', label: 'SYMBOL' },
                  { key: 'setup_type', label: 'SETUP TYPE' },
                  { key: 'direction', label: 'DIRECTION' },
                  { key: 'zone', label: 'ZONE BOUNDS' },
                  { key: 'last_price', label: 'LAST PRICE' },
                  { key: 'distance_pct', label: 'DISTANCE' },
                  { key: 'volume_ratio', label: 'VOL / DISPL' },
                  { key: 'score', label: 'SCORE' },
                  { key: 'status', label: 'STATUS' },
                ].map((col) => (
                  <th
                    key={col.key}
                    data-sort-managed="true"
                    data-auto-sorted={smcSort.sortCol === col.key ? 'true' : undefined}
                    aria-sort={smcSort.sortCol === col.key ? (smcSort.sortAsc ? 'ascending' : 'descending') : 'none'}
                    onClick={() => smcSort.handleSort(col.key)}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="text-right" data-no-sort="true">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {setupsPagination.paginatedItems.map(setup => {
                const isBull = setup.direction === 'BULLISH';
                return (
                  <tr key={setup.id} onClick={() => setPreviewSetup(setup)} style={{ cursor: 'pointer' }}>
                    <td className="font-bold">{setup.symbol}</td>
                    <td data-label="Setup Type">
                      <span className="smc-type-pill">
                        {setup.setup_type === 'ORDER_BLOCK' ? 'OB' : setup.setup_type === 'SWEEP' ? 'SWEEP' : 'FVG'}
                      </span>
                    </td>
                    <td data-label="Direction">
                      <span className={`smc-dir-pill ${isBull ? 'bull' : 'bear'}`}>
                        {isBull ? 'BULLISH DEMAND' : 'BEARISH SUPPLY'}
                      </span>
                    </td>
                    <td className="font-mono" data-label="Zone Bounds">
                      {formatCurrency(setup.zone_low)} - {formatCurrency(setup.zone_high)}
                    </td>
                    <td className="font-mono" data-label="Last Price">{formatCurrency(setup.last_price)}</td>
                    <td className={`font-mono ${Math.abs(setup.distance_pct) <= 1.0 ? 'text-amber' : ''}`} data-label="Distance">
                      {setup.distance_pct > 0 ? `+${setup.distance_pct}%` : `${setup.distance_pct}%`}
                    </td>
                    <td className="font-mono text-muted" data-label="Vol / Displ">
                      {setup.volume_ratio}x | {setup.displacement_ratio}x
                    </td>
                    <td className="font-mono font-bold text-emerald" data-label="Score">{setup.score.toFixed(0)}</td>
                    <td data-label="Status">
                      <span className="smc-status-pill">{setup.status}</span>
                    </td>
                    <td className="text-right mobile-span-full">
                      <div className="smc-table-actions">
                        <button
                          className="smc-table-btn"
                          onClick={() => setPreviewSetup(setup)}
                          title="View Details"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          className="smc-table-btn trade"
                          onClick={(e) => { e.stopPropagation(); handleLaunchTrade(setup); }}
                          title="Quick Trade"
                        >
                          <Zap size={13} />
                          <span>Trade</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredSetups.length > 0 && (
            <TablePagination
              currentPage={setupsPagination.currentPage}
              totalItems={setupsPagination.totalItems}
              pageSize={setupsPagination.pageSize}
              onPageChange={setupsPagination.setCurrentPage}
              onPageSizeChange={setupsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}
        </div>
      ) : (
        <div className="smc-scatter-container">
          <div className="smc-scatter-header">
            <div className="smc-scatter-title-group">
              <div className="smc-scatter-top-pills">
                <span className="smc-badge-pill">CARTESIAN DISPERSION MAP</span>
                <span className="smc-count-pill mono">
                  {scatterSetups.length} {scatterDedupe ? 'Unique Tickers' : 'Total Zones'}
                </span>
              </div>
              <h3 className="smc-scatter-heading">Momentum vs Zone Proximity Map</h3>
              {!isCockpit && (
                <p className="smc-scatter-desc">
                  X-Axis: Setup Impulse &amp; Score (Bearish Left vs Bullish Right) · Y-Axis: Signed Spot vs Zone Offset (%). Center band (±0.5%) highlights prime retest entries.
                </p>
              )}
            </div>

            {/* In-Chart Control Bar */}
            <div className="smc-scatter-controls">
              {/* Unique Symbols vs All Zones Toggle */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Aggregation">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterDedupe ? 'active' : ''}`}
                  onClick={() => setScatterDedupe(true)}
                  title="Show only the primary zone for each stock (clean view)"
                >
                  Primary ({uniqueSymbolCount})
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${!scatterDedupe ? 'active' : ''}`}
                  onClick={() => setScatterDedupe(false)}
                  title="Show all micro-zones across all stocks"
                >
                  All ({setups.length})
                </button>
              </div>

              {/* Setup Type Filter */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Type Filter">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'ALL' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('ALL')}
                >
                  All Types
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'ORDER_BLOCK' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('ORDER_BLOCK')}
                >
                  OB
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'FVG' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('FVG')}
                >
                  FVG
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'SWEEP' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('SWEEP')}
                >
                  SWEEP
                </button>
              </div>

              {/* Label Density Mode */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Label Density">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'smart' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('smart')}
                  title="Smart Focus: Displays non-overlapping labels for top 12 setups (6 Bull + 6 Bear)"
                >
                  Focus (12)
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'hover' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('hover')}
                  title="Hover Only: Shows 0 floating labels until mouseover"
                >
                  Hover
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'all' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('all')}
                  title="Show all labels"
                >
                  All
                </button>
              </div>

              {/* Ticker Filter */}
              <div className="scatter-search-wrap">
                <Search size={12} className="scatter-search-icon" />
                <input
                  type="text"
                  placeholder="Filter..."
                  value={scatterSearch}
                  onChange={e => setScatterSearch(e.target.value)}
                  className="scatter-search-input mono"
                />
                {scatterSearch && (
                  <button
                    type="button"
                    className="scatter-search-clear"
                    onClick={() => setScatterSearch('')}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          </div>

          <div
            className="smc-scatter-canvas-wrap"
            onMouseLeave={() => setHoveredSetup(null)}
          >
            <svg
              ref={scatterSvgRef}
              viewBox={`0 0 ${SCATTER_W} ${SCATTER_H}`}
              className="smc-scatter-svg"
              onMouseMove={handleScatterMouseMove}
            >
              <defs>
                <radialGradient id="bullGrad" cx="40%" cy="40%" r="60%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.95" />
                  <stop offset="60%" stopColor="#10b981" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.32" />
                </radialGradient>
                <radialGradient id="bearGrad" cx="40%" cy="40%" r="60%">
                  <stop offset="0%" stopColor="#fb7185" stopOpacity="0.95" />
                  <stop offset="60%" stopColor="#f43f5e" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#e11d48" stopOpacity="0.32" />
                </radialGradient>
                <filter id="nodeGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Quadrant Soft Tints */}
              <rect x={ORIGIN_X} y={PLOT_TOP} width={PLOT_RIGHT - ORIGIN_X} height={ORIGIN_Y - PLOT_TOP} fill="rgba(16, 185, 129, 0.045)" rx="4" />
              <rect x={ORIGIN_X} y={ORIGIN_Y} width={PLOT_RIGHT - ORIGIN_X} height={PLOT_BOTTOM - ORIGIN_Y} fill="rgba(16, 185, 129, 0.02)" rx="4" />
              <rect x={PLOT_LEFT} y={PLOT_TOP} width={ORIGIN_X - PLOT_LEFT} height={ORIGIN_Y - PLOT_TOP} fill="rgba(244, 63, 94, 0.02)" rx="4" />
              <rect x={PLOT_LEFT} y={ORIGIN_Y} width={ORIGIN_X - PLOT_LEFT} height={PLOT_BOTTOM - ORIGIN_Y} fill="rgba(244, 63, 94, 0.045)" rx="4" />

              {/* Prime Retest Corridor (±0.5% Band around Zone Edge) */}
              <rect
                x={PLOT_LEFT}
                y={ORIGIN_Y - primeBandOffsetPx}
                width={PLOT_RIGHT - PLOT_LEFT}
                height={primeBandOffsetPx * 2}
                fill="rgba(245, 158, 11, 0.065)"
              />
              <line
                x1={PLOT_LEFT}
                y1={ORIGIN_Y - primeBandOffsetPx}
                x2={PLOT_RIGHT}
                y2={ORIGIN_Y - primeBandOffsetPx}
                stroke="rgba(245, 158, 11, 0.25)"
                strokeDasharray="4 4"
              />
              <line
                x1={PLOT_LEFT}
                y1={ORIGIN_Y + primeBandOffsetPx}
                x2={PLOT_RIGHT}
                y2={ORIGIN_Y + primeBandOffsetPx}
                stroke="rgba(245, 158, 11, 0.25)"
                strokeDasharray="4 4"
              />

              {/* Outer Plot Frame */}
              <rect
                x={PLOT_LEFT}
                y={PLOT_TOP}
                width={PLOT_RIGHT - PLOT_LEFT}
                height={PLOT_BOTTOM - PLOT_TOP}
                fill="none"
                stroke="var(--border-subtle, rgba(148, 163, 184, 0.2))"
                rx="4"
              />

              {/* Grid Lines Y (Dynamic Non-Linear Ticks) */}
              {[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].filter(v => Math.abs(v) <= maxYScale).map(val => {
                const norm = Math.sign(val) * Math.min(1, Math.pow(Math.abs(val) / maxYScale, 0.62));
                const y = ORIGIN_Y - norm * HALF_PLOT_H;
                const isPrimeTick = Math.abs(val) === 0.5;
                return (
                  <g key={`y-${val}`}>
                    {!isPrimeTick && (
                      <line
                        x1={PLOT_LEFT}
                        y1={y}
                        x2={PLOT_RIGHT}
                        y2={y}
                        stroke="var(--border-subtle, rgba(148, 163, 184, 0.14))"
                        strokeDasharray="3 3"
                      />
                    )}
                    <text
                      x={PLOT_LEFT - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill={isPrimeTick ? 'var(--accent-amber, #d97706)' : 'var(--text-muted, #64748b)'}
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight={isPrimeTick ? '700' : '500'}
                    >
                      {val > 0 ? `+${val}%` : `${val}%`}
                    </text>
                  </g>
                );
              })}

              {/* 0% Zone Origin Tick */}
              <text x={PLOT_LEFT - 8} y={ORIGIN_Y + 3.5} textAnchor="end" fill="var(--text-primary)" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                0%
              </text>

              {/* Grid Lines X */}
              {[-3, -2, -1, 0, 1, 2, 3].map(val => {
                const x = ORIGIN_X + (val / 4.0) * HALF_PLOT_W;
                return (
                  <g key={`x-${val}`}>
                    {val !== 0 && (
                      <line
                        x1={x}
                        y1={PLOT_TOP}
                        x2={x}
                        y2={PLOT_BOTTOM}
                        stroke="var(--border-subtle, rgba(148, 163, 184, 0.14))"
                        strokeDasharray="3 3"
                      />
                    )}
                    <text x={x} y={PLOT_BOTTOM + 16} textAnchor="middle" fill={val === 0 ? 'var(--text-primary)' : 'var(--text-muted, #64748b)'} fontSize="9.5" fontFamily="monospace" fontWeight={val === 0 ? '700' : '500'}>
                      {val > 0 ? `+${val}` : `${val}`}
                    </text>
                  </g>
                );
              })}

              {/* Theme-Aware Origin Crosshair Axes */}
              <line x1={PLOT_LEFT} y1={ORIGIN_Y} x2={PLOT_RIGHT} y2={ORIGIN_Y} stroke="var(--border-color, rgba(148, 163, 184, 0.4))" strokeWidth="1.4" />
              <line x1={ORIGIN_X} y1={PLOT_TOP} x2={ORIGIN_X} y2={PLOT_BOTTOM} stroke="var(--border-color, rgba(148, 163, 184, 0.4))" strokeWidth="1.4" />

              {/* Explicit Axis Titles */}
              <text
                x={18}
                y={ORIGIN_Y}
                textAnchor="middle"
                transform={`rotate(-90 18 ${ORIGIN_Y})`}
                fill="var(--text-secondary)"
                fontSize="10"
                fontWeight="700"
                letterSpacing="0.06em"
              >
                SPOT VS ZONE OFFSET (%)
              </text>
              <text
                x={ORIGIN_X}
                y={SCATTER_H - 14}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                fontWeight="700"
                letterSpacing="0.06em"
              >
                ← BEARISH SUPPLY · SETUP IMPULSE INDEX · BULLISH DEMAND →
              </text>

              {/* Prime Retest Watermark Tag */}
              <text
                x={ORIGIN_X - 10}
                y={ORIGIN_Y - primeBandOffsetPx - 6}
                textAnchor="end"
                className="prime-corridor-watermark"
                fill="var(--accent-amber, #d97706)"
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight="700"
                letterSpacing="0.05em"
                opacity="0.9"
              >
                PRIME RETEST CORRIDOR (±0.5%)
              </text>

              {/* Quadrant Corner Badges (Sized with generous padding so text never overflows) */}
              <g className="quadrant-badge top-right" pointerEvents="none">
                <rect x="656" y="52" width="224" height="22" rx="5" fill="rgba(16, 185, 129, 0.14)" stroke="rgba(16, 185, 129, 0.35)" />
                <text x="768" y="66.5" textAnchor="middle" fill="var(--profit-green)" fontSize="9" fontWeight="700" letterSpacing="0.04em">
                  BULLISH DEMAND · Spot Above Zone
                </text>
              </g>

              <g className="quadrant-badge bottom-right" pointerEvents="none">
                <rect x="650" y="440" width="230" height="22" rx="5" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(16, 185, 129, 0.3)" />
                <text x="765" y="454.5" textAnchor="middle" fill="var(--profit-green)" fontSize="9" fontWeight="700" letterSpacing="0.04em">
                  DEMAND SWEEP · Discount Pullback
                </text>
              </g>

              <g className="quadrant-badge top-left" pointerEvents="none">
                <rect x="78" y="52" width="224" height="22" rx="5" fill="rgba(244, 63, 94, 0.12)" stroke="rgba(244, 63, 94, 0.3)" />
                <text x="190" y="66.5" textAnchor="middle" fill="var(--loss-red)" fontSize="9" fontWeight="700" letterSpacing="0.04em">
                  SUPPLY SWEEP · Overhead Retest
                </text>
              </g>

              <g className="quadrant-badge bottom-left" pointerEvents="none">
                <rect x="78" y="440" width="234" height="22" rx="5" fill="rgba(244, 63, 94, 0.14)" stroke="rgba(244, 63, 94, 0.35)" />
                <text x="195" y="454.5" textAnchor="middle" fill="var(--loss-red)" fontSize="9" fontWeight="700" letterSpacing="0.04em">
                  BEARISH SUPPLY · Spot Below Zone
                </text>
              </g>

              {/* Reticle Guides & Axis Value Callouts for Hovered Point */}
              {hoveredPoint && (
                <g className="scatter-reticle" pointerEvents="none">
                  <line
                    x1={PLOT_LEFT} y1={hoveredPoint.cy} x2={PLOT_RIGHT} y2={hoveredPoint.cy}
                    stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'}
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                    strokeOpacity="0.8"
                  />
                  <line
                    x1={hoveredPoint.cx} y1={PLOT_TOP} x2={hoveredPoint.cx} y2={PLOT_BOTTOM}
                    stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'}
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                    strokeOpacity="0.8"
                  />
                  {/* Y-Axis Callout Pill */}
                  <rect
                    x="14"
                    y={hoveredPoint.cy - 9}
                    width="50"
                    height="18"
                    rx="4"
                    className="scatter-reticle-pill"
                    stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'}
                    strokeWidth="1.2"
                  />
                  <text
                    x="39"
                    y={hoveredPoint.cy + 3.5}
                    textAnchor="middle"
                    className="scatter-reticle-text"
                    fontSize="8.5"
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {hoveredPoint.yVal > 0 ? `+${hoveredPoint.yVal.toFixed(2)}%` : `${hoveredPoint.yVal.toFixed(2)}%`}
                  </text>
                  {/* Voronoi Snap Highlight Ring */}
                  <circle
                    cx={hoveredPoint.cx}
                    cy={hoveredPoint.cy}
                    r={hoveredPoint.r + 12}
                    fill="none"
                    stroke={hoveredPoint.isBull ? 'var(--profit-green, #10b981)' : 'var(--loss-red, #f43f5e)'}
                    className="voronoi-snap-ring"
                  />
                </g>
              )}

              {/* Leader Connector Lines (rendered underneath bubbles/pills) */}
              {processedPoints.map(point => {
                const pos = resolvedLabels.get(point.setup.id);
                if (!pos || !pos.needsLeader) return null;
                return (
                  <line
                    key={`leader-${point.setup.id}`}
                    x1={point.cx}
                    y1={point.cy}
                    x2={pos.lx}
                    y2={pos.ly}
                    stroke={hoveredSetup?.id === point.setup.id ? (point.isBull ? '#10b981' : '#f43f5e') : 'var(--text-muted, #64748b)'}
                    strokeOpacity={hoveredSetup?.id === point.setup.id ? 0.9 : 0.45}
                    strokeWidth={hoveredSetup?.id === point.setup.id ? 1.4 : 1}
                    strokeDasharray="2 2"
                    pointerEvents="none"
                  />
                );
              })}

              {/* Bubble Data Points */}
              {processedPoints.map(point => {
                const { setup, isBull, cx, cy, r } = point;
                const isHovered = hoveredSetup?.id === setup.id;

                return (
                  <g
                    key={setup.id}
                    className={`scatter-node ${isHovered ? 'active' : ''}`}
                    onMouseEnter={() => setHoveredSetup(setup)}
                    onClick={() => handleLaunchTrade(setup)}
                    style={{ cursor: 'pointer' }}
                  >
                    {isHovered && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r + 8}
                        fill="none"
                        stroke={isBull ? '#10b981' : '#f43f5e'}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                        className="anim-radar-spin"
                        style={{ transformOrigin: `${cx}px ${cy}px` }}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? r + 3 : r}
                      fill={isBull ? 'url(#bullGrad)' : 'url(#bearGrad)'}
                      stroke={isBull ? '#10b981' : '#f43f5e'}
                      strokeWidth={isHovered ? 2.5 : 1.2}
                      strokeOpacity={isHovered ? 1 : 0.85}
                      filter={isHovered ? 'url(#nodeGlow)' : undefined}
                      className="scatter-circle"
                    />
                  </g>
                );
              })}

              {/* Non-Overlapping Collision-Resolved Pill Labels (rendered cleanly above all dots) */}
              {processedPoints.map(point => {
                const { setup, isBull } = point;
                const pos = resolvedLabels.get(setup.id);
                if (!pos) return null;
                const isHovered = hoveredSetup?.id === setup.id;
                return (
                  <g
                    key={`lbl-${setup.id}`}
                    transform={`translate(${pos.lx}, ${pos.ly})`}
                    pointerEvents="none"
                    className={`scatter-pill-label ${isHovered ? 'is-hovered' : ''}`}
                  >
                    <rect
                      x={-pos.w / 2}
                      y={-pos.h / 2}
                      width={pos.w}
                      height={pos.h}
                      rx={4}
                      className="scatter-pill-rect"
                      stroke={isHovered ? (isBull ? '#10b981' : '#f43f5e') : undefined}
                      strokeWidth={isHovered ? 1.5 : 1}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      className="scatter-pill-text"
                      fontSize="9"
                      fontWeight={isHovered ? '800' : '700'}
                      fontFamily="monospace"
                    >
                      {setup.symbol}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="smc-scatter-legend">
              <span className="legend-chip"><span className="legend-dot bull" /> Demand Block / FVG (Buy)</span>
              <span className="legend-chip"><span className="legend-dot bear" /> Supply Block / FVG (Sell)</span>
              <span className="legend-chip"><span className="legend-band" /> ±0.5% Prime Retest</span>
              <span className="legend-chip mono">Bubble Size = Confidence Score (50–100)</span>
            </div>

            {/* In-Canvas Floating Interactive Tooltip */}
            {hoveredPoint && (
              <div
                className={`smc-floating-tooltip ${hoveredPoint.cy < 160 ? 'flip-down' : 'flip-up'} ${hoveredPoint.cx > 680 ? 'align-left' : hoveredPoint.cx < 220 ? 'align-right' : 'align-center'}`}
                style={{
                  left: `${(hoveredPoint.cx / SCATTER_W) * 100}%`,
                  top: `${(hoveredPoint.cy / SCATTER_H) * 100}%`
                }}
              >
                <div className="sft-header">
                  <div className="sft-title-row">
                    <span className="sft-symbol mono">{hoveredPoint.setup.symbol}</span>
                    <span className={`sft-direction-badge ${hoveredPoint.isBull ? 'bull' : 'bear'}`}>
                      {hoveredPoint.isBull ? 'DEMAND' : 'SUPPLY'} · {hoveredPoint.setup.setup_type === 'ORDER_BLOCK' ? 'OB' : hoveredPoint.setup.setup_type === 'SWEEP' ? 'SWEEP' : 'FVG'}
                    </span>
                  </div>
                  <span className="sft-score-chip mono">
                    Score {hoveredPoint.setup.score.toFixed(0)}/100
                  </span>
                </div>

                <div className="sft-body">
                  <div className="sft-metric">
                    <span className="sft-label">Zone Proximity:</span>
                    <span className={`sft-val mono ${hoveredPoint.isBull ? 'text-emerald' : 'text-rose'}`}>
                      {hoveredPoint.setup.distance_pct > 0 ? `+${hoveredPoint.setup.distance_pct}%` : `${hoveredPoint.setup.distance_pct}%`}
                      {Math.abs(hoveredPoint.setup.distance_pct) <= 0.5 ? ' (Prime Retest)' : ''}
                    </span>
                  </div>
                  <div className="sft-metric">
                    <span className="sft-label">Zone Range:</span>
                    <span className="sft-val mono">
                      {formatCurrency(hoveredPoint.setup.zone_low)} - {formatCurrency(hoveredPoint.setup.zone_high)}
                    </span>
                  </div>
                  <div className="sft-metric">
                    <span className="sft-label">Current LTP:</span>
                    <span className="sft-val mono font-bold">
                      {formatCurrency(hoveredPoint.setup.last_price)}
                    </span>
                  </div>
                </div>

                <div className="sft-footer">
                  <button
                    type="button"
                    className="sft-trade-btn"
                    onClick={() => handleLaunchTrade(hoveredPoint.setup)}
                  >
                    <Zap size={11} /> Deploy Limit / Market Trade
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Selected Order Block / FVG Zone Architecture Visualizer */}
          {(() => {
            const activeVisualSetup = hoveredSetup || filteredSetups[0] || null;
            if (!activeVisualSetup) return null;
            const isBull = activeVisualSetup.direction === 'BULLISH';
            return (
              <div className="smc-zone-visualizer-card" data-testid="smc-zone-visualizer">
                <div className="smc-zone-viz-head">
                  <div>
                    <div className="smc-zone-viz-eyebrow mono">
                      ORDER BLOCK &amp; FVG PRICE ARCHITECTURE · {activeVisualSetup.timeframe.toUpperCase()}
                    </div>
                    <h4 className="smc-zone-viz-title">
                      {activeVisualSetup.symbol} · {isBull ? 'Bullish Demand' : 'Bearish Supply'} {activeVisualSetup.setup_type.replace('_', ' ')}
                    </h4>
                  </div>
                  <div className="smc-zone-viz-pills mono">
                    <span className="smc-status-pill">Horizon: 5–15 Days</span>
                    <button
                      type="button"
                      className="sft-trade-btn"
                      onClick={() => handleLaunchTrade(activeVisualSetup)}
                    >
                      <Zap size={12} /> Stage Trade
                    </button>
                  </div>
                </div>
                <SmcZoneLadderSvg setup={activeVisualSetup} />
              </div>
            );
          })()}
        </div>
      )}

      {/* Contextual Setup Preview Modal */}
      {previewSetup && (
        <div role="presentation" className="smc-modal-overlay" onClick={() => setPreviewSetup(null)}>
          <div role="presentation" className="smc-modal-card" onClick={e => e.stopPropagation()}>
            <div className="smc-modal-header">
              <div>
                <span className="smc-badge-pill">INSTITUTIONAL SPECIFICATION</span>
                <h3 className="smc-modal-title">{previewSetup.symbol} {previewSetup.setup_type}</h3>
              </div>
              <button className="smc-modal-close" onClick={() => setPreviewSetup(null)}>✕</button>
            </div>

            <div className="smc-modal-body">
              <div style={{ marginBottom: '12px' }}>
                <SmcZoneLadderSvg setup={previewSetup} />
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Timeframe</span>
                <span className="smc-spec-val font-mono">{previewSetup.timeframe.toUpperCase()}</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Setup Type</span>
                <span className="smc-spec-val font-mono">
                  {previewSetup.setup_type}
                  {previewSetup.lifecycle ? ` (${previewSetup.lifecycle})` : ''}
                  {previewSetup.level_name ? ` (${previewSetup.level_name})` : ''}
                </span>
              </div>
              {previewSetup.vwap != null && (
                <div className="smc-spec-row">
                  <span className="smc-spec-label">Session VWAP</span>
                  <span className="smc-spec-val font-mono">{formatCurrency(previewSetup.vwap)}</span>
                </div>
              )}
              {previewSetup.last_structure_event?.type && (
                <div className="smc-spec-row">
                  <span className="smc-spec-label">Last Structure Event</span>
                  <span className="smc-spec-val font-mono">
                    {previewSetup.last_structure_event.direction} {previewSetup.last_structure_event.type} @ {formatCurrency(Number(previewSetup.last_structure_event.price || 0))}
                  </span>
                </div>
              )}
              <div className="smc-spec-row">
                <span className="smc-spec-label">Institutional Bias</span>
                <span className={`smc-spec-val font-bold ${previewSetup.direction === 'BULLISH' ? 'text-emerald' : 'text-rose'}`}>
                  {previewSetup.direction === 'BULLISH' ? 'Bullish Demand Block' : 'Bearish Supply Block'}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Zone Range</span>
                <span className="smc-spec-val font-mono font-bold">
                  {formatCurrency(previewSetup.zone_low)} - {formatCurrency(previewSetup.zone_high)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Recommended Entry (Limit)</span>
                <span className="smc-spec-val font-mono text-emerald font-bold">
                  {formatCurrency(previewSetup.direction === 'BULLISH' ? previewSetup.zone_high : previewSetup.zone_low)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Structural Invalidation (Stop Loss)</span>
                <span className="smc-spec-val font-mono text-rose font-bold">
                  {formatCurrency(previewSetup.direction === 'BULLISH' ? previewSetup.zone_low : previewSetup.zone_high)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Target (1:2 Risk-Reward)</span>
                <span className="smc-spec-val font-mono text-amber font-bold">
                  {(() => {
                    const entryPx = previewSetup.direction === 'BULLISH' ? previewSetup.zone_high : previewSetup.zone_low;
                    const tgt2R =
                      previewSetup.direction === 'BULLISH'
                        ? previewSetup.zone_high + 2 * (previewSetup.zone_high - previewSetup.zone_low)
                        : previewSetup.zone_low - 2 * (previewSetup.zone_high - previewSetup.zone_low);
                    return `${formatCurrency(tgt2R)}${formatTargetUpsideSuffix(tgt2R, entryPx, null, previewSetup.direction)}`;
                  })()}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Time Period</span>
                <span className="smc-spec-val font-mono font-bold">5–15 Days (Retest Swing)</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Volume Expansion</span>
                <span className="smc-spec-val font-mono">{previewSetup.volume_ratio}x 20-bar SMA</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Confidence Score</span>
                <span className="smc-spec-val font-mono font-bold text-emerald">{previewSetup.score.toFixed(0)}/100</span>
              </div>
            </div>

            <div className="smc-modal-footer">
              <button
                className="smc-action-btn secondary"
                onClick={() => {
                  handleInspectChart(previewSetup.symbol);
                  setPreviewSetup(null);
                }}
              >
                Open in Trading Terminal
              </button>
              <button
                className="smc-action-btn primary"
                onClick={() => {
                  const target = previewSetup;
                  setPreviewSetup(null);
                  handleLaunchTrade(target);
                }}
              >
                <Zap size={14} />
                Deploy Limit Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
