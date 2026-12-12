import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import { HoldToConfirmButton } from '../common/HoldToConfirmButton';
import { formatInrZero } from '../../utils/formatters';
import { onButtonKeyDown } from '../../utils/a11y';
import { 
  Shield, 
  TrendingUp, 
  Zap, 
  Layers, 
  Activity, 
  Sliders, 
  CheckCircle2, 
  AlertCircle, 
  Info, 
  ChevronRight, 
  Crosshair,
  ArrowRight,
  Filter,
  X,
  Play,
  AlertTriangle,
  Radio,
  Users,
  Check,
  RefreshCw,
  AlertOctagon,
  ShieldCheck,
  HelpCircle,
  ArrowUpDown,
  Search,
  AlignJustify,
  LayoutList,
  GanttChart,
  Download,
  Trash2
} from 'lucide-react';
import { SectionHelpModal, SectionHelpButton } from '../common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../../content/sectionHelpData';
import { useRegisterSectionGuide } from '../../context/guideStore';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useAppModal } from '../../context/AppModalContext';
import { AccountAvatar } from '../common/AccountAvatar';
import { NoSearchResults } from '../common/StateView';
import { 
  apiFetch,
  fetchAlgoDeploymentStatus,
  promoteAlgoTier,
  applyAlgoDriftAction,
  rollbackAlgoVersion,
  fetchAlgoPaperPositions,
  fetchAlgoLivePreflight,
  fetchFamilyVaultsPreview,
  deployAlgoStrategy,
  triggerAlgoNow,
  squareOffPaperPosition,
  clearClosedPaperPositions,
  cancelAlgoStrategy,
  updateAlgoRiskGuards,
  triggerKillSwitchFlatten,
  fetchAlgoHrpAllocation
} from '../../utils/api';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { AlgoAiDraftStrip } from './AlgoAiDraftStrip';
import './AlgoMarketplace.css';

// Type definitions for portfolio dataset
interface StrategyCard {
  code: string;
  name: string;
  index: string;
  dte: number;
  day: string;
  type: string;
  direction: string;
  category: string;
  marginPerLot: number;
  minCapitalPerLot: number;
  recCapitalPerLot: number;
  trades: number;
  tradesPerYear: number;
  inConfigurations: number;
  availability: string;
  slip: {
    '0%': {
      winRate: number;
      rr: number;
      expectancy: number;
      profitAt1Lot: number;
      maxDDat1Lot: number;
      maxWinStreak: number;
      maxLoseStreak: number;
      maxDaysInDD: number;
      avgWin: number;
      avgLoss: number;
      maxProfitSinglePeriod: number;
      maxLossSinglePeriod: number;
      card: {
        winRate: string;
        rr: string;
        tradesPerYear: string;
        maxDDat1Lot: string;
      };
    };
    '1%': {
      winRate: number;
      rr: number;
      expectancy: number;
      profitAt1Lot: number;
      maxDDat1Lot: number;
      maxWinStreak: number;
      maxLoseStreak: number;
      maxDaysInDD: number;
      avgWin: number;
      avgLoss: number;
      maxProfitSinglePeriod: number;
      maxLossSinglePeriod: number;
      card: {
        winRate: string;
        rr: string;
        tradesPerYear: string;
        maxDDat1Lot: string;
      };
    };
  };
  mindset: string;
  when_it_works: {
    thrives?: string[];
    quiet?: string[];
    note?: string;
  };
  pair?: {
    partnerId?: string;
    partnerName?: string;
    pairLabel?: string;
    solo_rmdd?: string;
    pair_rmdd?: string;
    pair_improvement?: string;
    rescue_pct?: number;
    why?: string[];
  };
  highlights?: Array<{
    icon: string;
    title: string;
    text: string;
  }>;
}

interface Configuration {
  style: string;
  tier: string;
  tierCapital: number;
  peakDay: string;
  peakCapital: number;
  peakPctOfCapital: number;
  sumAllMargins: number;
  efficiency: number;
  strategyCount: number;
  dailySplit: Record<string, number>;
  slip: {
    '0%': ConfigSlipData;
    '1%': ConfigSlipData;
  };
}

interface ConfigSlipData {
  overallProfit: number;
  maxDD: number;
  ddPctOfCapital: number;
  rmddAvgYears: number;
  rmddWorstYear: number;
  winRate: number;
  rr: number;
  expectancy: number;
  greenMonths: number;
  redMonths: number;
  maxProfitDay: number;
  maxLossDay: number;
  avgProfitWin: number;
  avgLossLose: number;
  maxDaysInDD: number;
  maxWinStreak: number;
  maxLoseStreak: number;
  trades: number;
  avgTradesPerMonth: number;
  brokerage: number;
  taxes: number;
  years: Record<string, {
    total: number;
    maxDD: number;
    rmdd: number;
    pctOfCapital: number;
    ddWindow: string;
    ddDays: number;
  }>;
  monthly: Record<string, Array<number | null>>;
  strategies: Array<{
    code: string;
    lots: number;
    profit: number;
    winRate: number;
    rr: number;
    maxDD: number;
  }>;
}

type AlgoCatalogData = {
  _meta: {
    version: string;
    window: { start: string; end: string; months: number; partialYear: string; partialMonths: number };
    strategyCount: number;
    configurationCount: number;
  };
  correlation: {
    pairCount: number;
    min: number;
    max: number;
    avg: number;
    targetRange: string;
    groups: Array<{
      group: string;
      description: string;
      pairs: Array<{ a: string; b: string; nameA: string; nameB: string; r: number; note: string }>;
    }>;
    standalone: Array<{ code: string; name: string; reason: string }>;
  };
  strategyCards: StrategyCard[];
  configurations: Record<string, Configuration>;
};

const EMPTY_ALGO_DATA: AlgoCatalogData = {
  _meta: {
    version: '',
    window: { start: '', end: '', months: 0, partialYear: '', partialMonths: 0 },
    strategyCount: 0,
    configurationCount: 0,
  },
  correlation: {
    pairCount: 0,
    min: 0,
    max: 0,
    avg: 0,
    targetRange: '',
    groups: [],
    standalone: [],
  },
  strategyCards: [],
  configurations: {},
};

const CAPITAL_TIERS = [
  { value: 50000, label: '50k', tier: '50K' },
  { value: 100000, label: '1L', tier: '1L' },
  { value: 200000, label: '2L', tier: '2L' },
  { value: 300000, label: '3L', tier: '3L' },
  { value: 500000, label: '5L', tier: '5L' },
  { value: 1000000, label: '10L', tier: '10L' }
];

const RISK_STYLES = [
  { id: 'Defensive', title: 'Defensive', desc: 'Capital preservation first. Tighter lot sizing.', dd: '~6-19% Drawdown' },
  { id: 'Conservative', title: 'Conservative', desc: 'Balanced sizing with substantial cash buffer.', dd: '~11-25% Drawdown' },
  { id: 'Balanced', title: 'Balanced', desc: 'Highest return, highest capital deployment.', dd: '~17-35% Drawdown' }
];

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

const STRATEGY_STACK_COLORS = [
  'var(--accent-cyan, #38bdf8)',
  'var(--profit-green, #10b981)',
  'var(--color-accent, #6366f1)',
  'var(--accent-amber, #f59e0b)',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#fb7185',
  '#84cc16',
  '#0ea5e9',
  '#f97316',
  '#8b5cf6',
];

function sortStrategyCodes(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const numA = Number.parseInt(a.replace(/\D+/g, ''), 10);
    const numB = Number.parseInt(b.replace(/\D+/g, ''), 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
    return a.localeCompare(b);
  });
}

interface DayMarginRow {
  day: string;
  total: number;
  [code: string]: string | number;
}

interface DailyMarginStackedTimelineProps {
  dailySplit: Record<string, number>;
  peakCapital: number;
  peakDay: string;
  strategies: ConfigSlipData['strategies'];
  strategyCards: StrategyCard[];
  formatInr: (val: number) => string;
  formatFullInr: (val: number) => string;
}

function DailyMarginStackedTimeline({
  dailySplit,
  peakCapital,
  peakDay,
  strategies,
  strategyCards,
  formatInr,
  formatFullInr,
}: DailyMarginStackedTimelineProps) {
  const [hoveredSegment, setHoveredSegment] = useState<{
    day: string;
    code: string;
    name: string;
    lots: number;
    margin: number;
    dayTotal: number;
    x: number;
    y: number;
  } | null>(null);

  const chartModel = useMemo(() => {
    if (!strategies?.length || !strategyCards?.length) return null;

    const cardMap = new Map(strategyCards.map(c => [c.code, c]));
    const activeStrategies = strategies.filter(s => {
      const card = cardMap.get(s.code);
      return Boolean(card && s.lots > 0 && (card.marginPerLot || 0) > 0);
    });
    if (activeStrategies.length === 0) return null;

    const activeCodes = sortStrategyCodes(activeStrategies.map(s => s.code));
    const stratLookup = new Map(
      activeStrategies.map(s => {
        const card = cardMap.get(s.code)!;
        return [
          s.code,
          {
            code: s.code,
            name: card.name,
            day: card.day,
            lots: s.lots,
            margin: (card.marginPerLot || 0) * s.lots,
          },
        ];
      })
    );

    const rows: DayMarginRow[] = WEEKDAYS.map(day => {
      const row: DayMarginRow = { day, total: 0 };
      let sum = 0;
      for (const code of activeCodes) {
        const info = stratLookup.get(code);
        const val = info && info.day === day ? info.margin : 0;
        row[code] = val;
        sum += val;
      }
      // Prefer real dailySplit total if available, else sum of strategy margins
      row.total = dailySplit[day] ?? sum;
      return row;
    });

    const width = 680;
    const height = 250;
    const margin = { top: 28, right: 24, bottom: 34, left: 66 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const xScale = d3
      .scaleBand<string>()
      .domain([...WEEKDAYS])
      .range([0, innerWidth])
      .padding(0.38);

    const maxDayTotal = d3.max(rows, d => d.total) || 0;
    const yMax = Math.max(peakCapital || 0, maxDayTotal, 1) * 1.14;
    const yScale = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

    const stackGen = d3.stack<DayMarginRow, string>().keys(activeCodes);
    const series = stackGen(rows);

    const colorMap = new Map(
      activeCodes.map((code, idx) => [code, STRATEGY_STACK_COLORS[idx % STRATEGY_STACK_COLORS.length]])
    );

    return {
      width,
      height,
      margin,
      innerWidth,
      innerHeight,
      xScale,
      yScale,
      yTicks: yScale.ticks(4),
      series,
      rows,
      activeCodes,
      stratLookup,
      colorMap,
    };
  }, [dailySplit, peakCapital, strategies, strategyCards]);

  if (!chartModel) return null;

  const {
    width,
    height,
    margin,
    innerWidth,
    innerHeight,
    xScale,
    yScale,
    yTicks,
    series,
    rows,
    activeCodes,
    stratLookup,
    colorMap,
  } = chartModel;

  const ceilingY = yScale(peakCapital || 0);

  return (
    <div className="algo-d3-chart-wrap" onMouseLeave={() => setHoveredSegment(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="algo-d3-svg"
        role="img"
        aria-label="Daily Margin Recycling Stacked Bar Timeline"
      >
        <g transform={`translate(${margin.left},${margin.top})`}>
          {/* Y-axis gridlines & labels */}
          {yTicks.map(tick => {
            const ty = yScale(tick);
            return (
              <g key={tick} transform={`translate(0,${ty})`}>
                <line
                  x1={0}
                  x2={innerWidth}
                  stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                  strokeDasharray="3,3"
                />
                <text
                  x={-10}
                  dy="0.32em"
                  textAnchor="end"
                  className="algo-d3-axis-text mono"
                >
                  {formatInr(tick)}
                </text>
              </g>
            );
          })}

          {/* Stacked bars */}
          {series.map((layer: d3.Series<DayMarginRow, string>) => {
            const code = layer.key;
            const fill = colorMap.get(code) || 'var(--accent-cyan, #38bdf8)';
            const info = stratLookup.get(code);
            return (
              <g key={code}>
                {layer.map((d: d3.SeriesPoint<DayMarginRow>) => {
                  const val = d[1] - d[0];
                  if (val <= 0) return null;
                  const day = d.data.day;
                  const bx = xScale(day) ?? 0;
                  const bw = xScale.bandwidth();
                  const by = yScale(d[1]);
                  const bh = Math.max(1, yScale(d[0]) - by);
                  const isHovered =
                    hoveredSegment?.day === day && hoveredSegment?.code === code;
                  const isDimmed =
                    hoveredSegment !== null && hoveredSegment.code !== code;

                  return (
                    <rect
                      key={`${day}-${code}`}
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx={2}
                      fill={fill}
                      opacity={isDimmed ? 0.35 : 0.92}
                      stroke={isHovered ? 'var(--text-primary, #ffffff)' : 'rgba(15,23,42,0.45)'}
                      strokeWidth={isHovered ? 1.5 : 0.75}
                      style={{ cursor: 'pointer', transition: 'opacity 0.15s ease' }}
                      onMouseEnter={() => {
                        setHoveredSegment({
                          day,
                          code,
                          name: info?.name || code,
                          lots: info?.lots || 0,
                          margin: val,
                          dayTotal: d.data.total,
                          x: margin.left + bx + bw / 2,
                          y: margin.top + by,
                        });
                      }}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Day total labels above bars */}
          {rows.map(row => {
            const bx = (xScale(row.day) ?? 0) + xScale.bandwidth() / 2;
            const by = yScale(row.total) - 6;
            return (
              <text
                key={`total-${row.day}`}
                x={bx}
                y={by}
                textAnchor="middle"
                className="algo-d3-bar-total mono"
              >
                {formatInr(row.total)}
              </text>
            );
          })}

          {/* Peak Capital Ceiling reference line */}
          {peakCapital > 0 && (
            <g transform={`translate(0,${ceilingY})`}>
              <line
                x1={0}
                x2={innerWidth}
                stroke="var(--accent-amber, #f59e0b)"
                strokeWidth={1.5}
                strokeDasharray="6,4"
              />
              <rect
                x={innerWidth - 220}
                y={-18}
                width={220}
                height={15}
                rx={3}
                fill="var(--bg-card, #0f172a)"
                opacity={0.9}
              />
              <text
                x={innerWidth - 4}
                y={-7}
                textAnchor="end"
                className="algo-d3-ceiling-label mono"
              >
                Peak Ceiling: {formatInr(peakCapital)} ({peakDay})
              </text>
            </g>
          )}

          {/* X-axis labels */}
          <g transform={`translate(0,${innerHeight})`}>
            <line x1={0} x2={innerWidth} stroke="var(--border-subtle, rgba(255,255,255,0.12))" />
            {WEEKDAYS.map(day => {
              const bx = (xScale(day) ?? 0) + xScale.bandwidth() / 2;
              const isPeak = day === peakDay;
              return (
                <text
                  key={day}
                  x={bx}
                  y={20}
                  textAnchor="middle"
                  className={`algo-d3-axis-text ${isPeak ? 'peak' : ''}`}
                >
                  {day}{isPeak ? ' ★' : ''}
                </text>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Interactive Tooltip */}
      {hoveredSegment && (
        <div
          className="algo-d3-tooltip"
          style={{
            left: `${Math.min(78, Math.max(12, (hoveredSegment.x / width) * 100))}%`,
            top: `${Math.max(4, (hoveredSegment.y / height) * 100 - 4)}%`,
          }}
        >
          <div className="tooltip-title mono">
            {hoveredSegment.code} &bull; {hoveredSegment.name}
          </div>
          <div className="tooltip-row">
            <span>Session:</span>
            <strong className="mono">{hoveredSegment.day} ({hoveredSegment.lots} lots)</strong>
          </div>
          <div className="tooltip-row">
            <span>Strategy Margin:</span>
            <strong className="mono text-cyan">{formatFullInr(hoveredSegment.margin)}</strong>
          </div>
          <div className="tooltip-row">
            <span>Day Total / Ceiling:</span>
            <strong className="mono">
              {formatInr(hoveredSegment.dayTotal)} / {formatInr(peakCapital)}
            </strong>
          </div>
        </div>
      )}

      {/* Strategy Legend */}
      <div className="algo-d3-legend">
        {activeCodes.map(code => {
          const info = stratLookup.get(code);
          return (
            <span key={code} className="algo-d3-legend-item mono">
              <span
                className="algo-d3-legend-swatch"
                style={{ backgroundColor: colorMap.get(code) }}
              />
              {code} ({info?.day})
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface CorrelationHeatmapMatrixProps {
  strategyCards: StrategyCard[];
  correlation: AlgoCatalogData['correlation'];
}

function CorrelationHeatmapMatrix({
  strategyCards,
  correlation,
}: CorrelationHeatmapMatrixProps) {
  const [hoveredCell, setHoveredCell] = useState<{
    row: string;
    col: string;
    rowIdx: number;
    colIdx: number;
    kind: 'self' | 'measured' | 'non-overlapping';
    r: number | null;
    note: string;
    x: number;
    y: number;
  } | null>(null);

  const matrixModel = useMemo(() => {
    if (!strategyCards?.length) return null;

    const cards = [...strategyCards].sort((a, b) => {
      const numA = Number.parseInt(a.code.replace(/\D+/g, ''), 10);
      const numB = Number.parseInt(b.code.replace(/\D+/g, ''), 10);
      if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
      return a.code.localeCompare(b.code);
    });
    const codes = cards.map(c => c.code);
    const cardMap = new Map(cards.map(c => [c.code, c]));

    const pairMap = new Map<string, { r: number; note: string; group: string }>();
    for (const grp of correlation.groups || []) {
      for (const p of grp.pairs || []) {
        pairMap.set(`${p.a}::${p.b}`, { r: p.r, note: p.note, group: grp.group });
        pairMap.set(`${p.b}::${p.a}`, { r: p.r, note: p.note, group: grp.group });
      }
    }

    const width = 640;
    const height = 560;
    const margin = { top: 54, right: 24, bottom: 20, left: 68 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const xScale = d3
      .scaleBand<string>()
      .domain(codes)
      .range([0, innerWidth])
      .padding(0.07);

    const yScale = d3
      .scaleBand<string>()
      .domain(codes)
      .range([0, innerHeight])
      .padding(0.07);

    const colorScale = d3
      .scaleDiverging<string>(d3.interpolateRdBu)
      .domain([1, 0, -1]);

    return {
      width,
      height,
      margin,
      codes,
      cardMap,
      pairMap,
      xScale,
      yScale,
      colorScale,
    };
  }, [strategyCards, correlation]);

  if (!matrixModel) return null;

  const {
    width,
    height,
    margin,
    codes,
    cardMap,
    pairMap,
    xScale,
    yScale,
    colorScale,
  } = matrixModel;

  return (
    <div className="algo-corr-heatmap-wrap" onMouseLeave={() => setHoveredCell(null)}>
      <div className="algo-corr-heatmap-header">
        <span className="heatmap-subtitle">
          12&times;12 Same-Day Correlation Matrix (Measured same-day pairs vs non-overlapping sessions)
        </span>
        <div className="algo-corr-legend mono">
          <span className="legend-stop">-1.0 Hedge</span>
          <span className="legend-gradient" />
          <span className="legend-stop">+1.0 Co-moving</span>
          <span className="legend-na-chip">&mdash; Non-overlapping</span>
        </div>
      </div>

      <div className="algo-d3-chart-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="algo-d3-svg algo-corr-svg"
          role="img"
          aria-label="12-Strategy Same-Day Correlation Heatmap Matrix"
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            {/* Column labels (top) */}
            {codes.map(code => {
              const cx = (xScale(code) ?? 0) + xScale.bandwidth() / 2;
              const isHighlighted = hoveredCell?.col === code;
              return (
                <text
                  key={`col-${code}`}
                  x={cx}
                  y={-12}
                  textAnchor="middle"
                  className={`algo-corr-axis-label mono ${isHighlighted ? 'active' : ''}`}
                >
                  {code}
                </text>
              );
            })}

            {/* Row labels (left) */}
            {codes.map(code => {
              const cy = (yScale(code) ?? 0) + yScale.bandwidth() / 2;
              const isHighlighted = hoveredCell?.row === code;
              return (
                <text
                  key={`row-${code}`}
                  x={-10}
                  y={cy}
                  dy="0.32em"
                  textAnchor="end"
                  className={`algo-corr-axis-label mono ${isHighlighted ? 'active' : ''}`}
                >
                  {code}
                </text>
              );
            })}

            {/* Matrix cells */}
            {codes.map((rowCode, rowIdx) =>
              codes.map((colCode, colIdx) => {
                const bx = xScale(colCode) ?? 0;
                const by = yScale(rowCode) ?? 0;
                const bw = xScale.bandwidth();
                const bh = yScale.bandwidth();

                const isSelf = rowCode === colCode;
                const pair = pairMap.get(`${rowCode}::${colCode}`);
                const kind: 'self' | 'measured' | 'non-overlapping' = isSelf
                  ? 'self'
                  : pair
                    ? 'measured'
                    : 'non-overlapping';

                const fill =
                  kind === 'self'
                    ? colorScale(1)
                    : kind === 'measured' && pair
                      ? colorScale(pair.r)
                      : 'rgba(148, 163, 184, 0.08)';

                const isCrossHighlighted =
                  hoveredCell !== null &&
                  (hoveredCell.row === rowCode || hoveredCell.col === colCode);
                const isActiveCell =
                  hoveredCell?.row === rowCode && hoveredCell?.col === colCode;
                const opacity =
                  hoveredCell === null ? 1 : isCrossHighlighted ? 1 : 0.35;

                const rowCard = cardMap.get(rowCode);
                const colCard = cardMap.get(colCode);
                const cellLabel =
                  kind === 'self'
                    ? '1.0'
                    : kind === 'measured' && pair
                      ? pair.r >= 0
                        ? `+${pair.r.toFixed(2)}`
                        : pair.r.toFixed(2)
                      : '—';

                // High contrast text on strong RdBu fills vs muted text on light/empty cells
                const textFill =
                  kind === 'non-overlapping'
                    ? 'var(--text-muted, #64748b)'
                    : kind === 'self' || (pair && Math.abs(pair.r) > 0.35)
                      ? '#f8fafc'
                      : '#0f172a';

                const defaultNote =
                  kind === 'self'
                    ? 'Identical strategy (self-correlation = 1.00).'
                    : pair
                      ? pair.note
                      : `Non-overlapping sessions (${rowCard?.day || ''} ${rowCard?.index || ''} vs ${colCard?.day || ''} ${colCard?.index || ''}).`;

                return (
                  <g
                    key={`${rowCode}-${colCode}`}
                    opacity={opacity}
                    style={{ cursor: 'pointer', transition: 'opacity 0.14s ease' }}
                    onMouseEnter={() => {
                      setHoveredCell({
                        row: rowCode,
                        col: colCode,
                        rowIdx,
                        colIdx,
                        kind,
                        r: kind === 'self' ? 1 : pair ? pair.r : null,
                        note: defaultNote,
                        x: margin.left + bx + bw / 2,
                        y: margin.top + by,
                      });
                    }}
                  >
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx={4}
                      fill={fill}
                      stroke={
                        isActiveCell
                          ? 'var(--text-primary, #ffffff)'
                          : isCrossHighlighted
                            ? 'var(--accent-cyan, #38bdf8)'
                            : 'var(--border-subtle, rgba(255,255,255,0.08))'
                      }
                      strokeWidth={isActiveCell ? 2 : isCrossHighlighted ? 1 : 0.75}
                    />
                    <text
                      x={bx + bw / 2}
                      y={by + bh / 2}
                      dy="0.34em"
                      textAnchor="middle"
                      fill={textFill}
                      className="algo-corr-cell-text mono"
                    >
                      {cellLabel}
                    </text>
                  </g>
                );
              })
            )}
          </g>
        </svg>

        {hoveredCell && (
          <div
            className="algo-d3-tooltip"
            style={{
              left: `${Math.min(72, Math.max(12, (hoveredCell.x / width) * 100))}%`,
              top: `${Math.max(4, (hoveredCell.y / height) * 100 - 2)}%`,
            }}
          >
            <div className="tooltip-title mono">
              {hoveredCell.row} &times; {hoveredCell.col}
            </div>
            <div className="tooltip-row">
              <span>Strategies:</span>
              <strong>
                {cardMap.get(hoveredCell.row)?.name || hoveredCell.row} vs{' '}
                {cardMap.get(hoveredCell.col)?.name || hoveredCell.col}
              </strong>
            </div>
            <div className="tooltip-row">
              <span>Correlation (r):</span>
              <strong className="mono text-cyan">
                {hoveredCell.r === null
                  ? 'No Same-Day Overlap'
                  : hoveredCell.r >= 0
                    ? `+${hoveredCell.r.toFixed(2)}`
                    : hoveredCell.r.toFixed(2)}
              </strong>
            </div>
            <div className="tooltip-note">{hoveredCell.note}</div>
          </div>
        )}
      </div>
    </div>
  );
}

interface AlgoMarketplaceProps {
  initialSection?: 'engine' | 'allocation' | 'strategies' | 'correlation' | 'specs' | 'blotter';
  embedded?: boolean;
}

const ALGO_SECTION_ROUTES: Record<'engine' | 'allocation' | 'blotter' | 'strategies' | 'correlation', string> = {
  engine: '/lab/algos',
  allocation: '/lab/algos/allocation',
  blotter: '/lab/blotter',
  strategies: '/lab/algos/strategies',
  correlation: '/lab/algos/correlation',
};

export function AlgoMarketplace({ initialSection, embedded = false }: AlgoMarketplaceProps = {}) {
  const [activeSection, setActiveSection] = useState<'engine' | 'allocation' | 'strategies' | 'correlation' | 'blotter'>(
    initialSection === 'specs' ? 'engine' : (initialSection || 'engine')
  );
  const algoGuideMap: Record<typeof activeSection, string> = {
    engine: 'labAlgos',
    allocation: 'labAlgosAllocation',
    strategies: 'labAlgosStrategies',
    correlation: 'labAlgosCorrelation',
    blotter: 'labBlotter',
  };
  const currentAlgoGuideKey = algoGuideMap[activeSection] || 'labAlgos';
  useRegisterSectionGuide(currentAlgoGuideKey);
  const [isProtocolModalOpen, setIsProtocolModalOpen] = useState(initialSection === 'specs');
  const [isCorrHelpOpen, setIsCorrHelpOpen] = useState(false);

  useEffect(() => {
    if (initialSection === 'specs') {
      setIsProtocolModalOpen(true);
      setActiveSection('engine');
    } else if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);
  const [algoData, setAlgoData] = useState<AlgoCatalogData>(EMPTY_ALGO_DATA);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    apiFetch<AlgoCatalogData>('/algos/catalog')
      .then(data => {
        if (!active) return;
        if (data && data.configurations) {
          setAlgoData(data);
          setCatalogStatus('ready');
        } else {
          setCatalogStatus('error');
        }
      })
      .catch(() => {
        if (active) setCatalogStatus('error');
      });
    return () => { active = false; };
  }, []);

  const [selectedCapital, setSelectedCapital] = useState<number>(500000);
  const [selectedStyle, setSelectedStyle] = useState<'Defensive' | 'Conservative' | 'Balanced'>('Balanced');
  const [slippage, setSlippage] = useState<'0%' | '1%'>('0%');
  const [selectedStrategyModal, setSelectedStrategyModal] = useState<StrategyCard | null>(null);
  
  // Strategy directory filters
  const [filterIndex, setFilterIndex] = useState<string>('ALL');
  const [filterDay, setFilterDay] = useState<string>('ALL');
  const [filterType, setFilterType] = useState<string>('ALL');

  // Scope from global context
  const { scope, selectedAccountId, activeAccount, accounts } = usePortfolioScope();

  // Pre-Flight Confirmation Modal State
  const [showPreFlightModal, setShowPreFlightModal] = useState<boolean>(false);
  const [preFlightLoading, setPreFlightLoading] = useState<boolean>(false);
  const [preFlightData, setPreFlightData] = useState<any>(null);
  const [executionMode, setExecutionMode] = useState<'PAPER' | 'LIVE'>('PAPER');
  const [brokerTargetMode, setBrokerTargetMode] = useState<string>('ALL_VAULTS');
  const [liveDisclaimerConfirmed, setLiveDisclaimerConfirmed] = useState<boolean>(false);
  const [showStrategyMatrixBreakdown, setShowStrategyMatrixBreakdown] = useState<boolean>(false);
  const [livePreflightData, setLivePreflightData] = useState<any>(null);
  const [loadingLivePreflight, setLoadingLivePreflight] = useState<boolean>(false);
  const [deployError, setDeployError] = useState<string | null>(null);

  // Sync brokerTargetMode with global app scope
  useEffect(() => {
    if (scope === 'individual' && selectedAccountId && selectedAccountId !== 'ALL') {
      setBrokerTargetMode(selectedAccountId);
    } else {
      setBrokerTargetMode('ALL_VAULTS');
    }
  }, [scope, selectedAccountId]);

  // Scheduler & Paper Trading State
  const navigate = useNavigate();
  const switchAlgoSection = (sec: 'engine' | 'allocation' | 'blotter' | 'strategies' | 'correlation') => {
    setActiveSection(sec);
    const dest = ALGO_SECTION_ROUTES[sec];
    if (dest) navigate(dest);
  };
  const [rotationMode, setRotationMode] = useState<'PRO_RATA' | 'ROUND_ROBIN' | 'STAGGERED_FAMILY'>('PRO_RATA');
  const [riskGuards, setRiskGuards] = useState({
    max_order_size_lots: 20,
    max_open_positions: 12,
    orders_per_min_limit: 24,
    daily_loss_limit_inr: 25000,
    warmup_bars_required: 50,
    mpp_protection_pct: 2.0,
    stop_loss_pct: 30,
    nifty_spread_width_pts: 200,
    sensex_spread_width_pts: 500,
  });
  const [showLiveGuardEditor, setShowLiveGuardEditor] = useState<boolean>(false);
  const [isKilling, setIsKilling] = useState<boolean>(false);
  const [journalFilter, setJournalFilter] = useState<'ALL' | 'TRIGGER' | 'RISK'>('ALL');
  const [backtestPrefill, setBacktestPrefill] = useState<any>(null);

  const [schedulerStatus, setSchedulerStatus] = useState<any>(null);
  const [paperPositionsData, setPaperPositionsData] = useState<any>(null);
  const [isSquaringOff, setIsSquaringOff] = useState<boolean>(false);
  const [isClearingSettled, setIsClearingSettled] = useState<boolean>(false);
  const [showTelemetryDrawer, setShowTelemetryDrawer] = useState<boolean>(false);
  const [isTriggeringNow, setIsTriggeringNow] = useState<boolean>(false);
  const [triggerNotice, setTriggerNotice] = useState<string | null>(null);
  const [hrpAlloc, setHrpAlloc] = useState<any>(null);

  useEffect(() => {
    if (activeSection !== 'allocation') return;
    let active = true;
    fetchAlgoHrpAllocation(selectedCapital, slippage, 0.5)
      .then((res) => { if (active && res) setHrpAlloc(res); })
      .catch(() => {});
    return () => { active = false; };
  }, [activeSection, selectedCapital, slippage]);

  // Deployment state
  const [deployStatus, setDeployStatus] = useState<'IDLE' | 'DEPLOYING' | 'DEPLOYED'>('IDLE');
  const [showPeakInfo, setShowPeakInfo] = useState<boolean>(false);

  // Paper Positions Toolbar, Filtering, Sorting & Density
  const [paperSearchQuery, setPaperSearchQuery] = useState<string>('');
  const [paperStatusFilter, setPaperStatusFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const [paperDensity, setPaperDensity] = useState<'compact' | 'default' | 'comfortable'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vaultra_table_density');
      if (saved === 'compact' || saved === 'default' || saved === 'comfortable') return saved;
    }
    return 'default';
  });
  const [expandedMobilePaperId, setExpandedMobilePaperId] = useState<string | null>(null);
  const [paperSortCol, setPaperSortCol] = useState<
    'strategy' | 'symbol' | 'account' | 'side' | 'qty' | 'avgPrice' | 'ltp' | 'unrealizedPnl' | 'realizedPnl' | 'status'
  >('status');
  const [paperSortAsc, setPaperSortAsc] = useState<boolean>(false);

  const updatePaperDensity = (next: 'compact' | 'default' | 'comfortable') => {
    setPaperDensity(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vaultra_table_density', next);
    }
  };

  const accountLookup = useMemo(() => {
    const map = new Map<string, any>();
    (accounts || []).forEach((acc: any) => {
      const id = acc.id || acc.account_id || acc.userId;
      if (id) map.set(id, acc);
      if (acc.label) map.set(acc.label, acc);
    });
    return map;
  }, [accounts]);

  const handlePaperSort = (col: typeof paperSortCol) => {
    if (paperSortCol === col) {
      setPaperSortAsc(prev => !prev);
    } else {
      setPaperSortCol(col);
      setPaperSortAsc(col === 'strategy' || col === 'symbol' || col === 'account');
    }
  };

  const getRowUnrealized = (pos: any): number =>
    pos?.status === 'OPEN' ? Number(pos?.unrealized_pnl ?? pos?.pnl ?? 0) : 0;

  const getRowRealized = (pos: any): number =>
    pos?.status === 'CLOSED' ? Number(pos?.realized_pnl ?? pos?.pnl ?? 0) : 0;

  const sortedPaperPositions = useMemo(() => {
    if (!paperPositionsData?.positions) return [];
    const q = paperSearchQuery.trim().toLowerCase();

    const filtered = paperPositionsData.positions.filter((pos: any) => {
      const rowStatus = (pos.status || 'OPEN').toUpperCase();
      if (paperStatusFilter !== 'ALL' && rowStatus !== paperStatusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        pos.strategy_name,
        pos.strategy_code,
        pos.symbol,
        pos.index,
        pos.label,
        pos.account_id,
        pos.broker,
        pos.tx_type,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...filtered].sort((a: any, b: any) => {
      let valA = 0;
      let valB = 0;
      switch (paperSortCol) {
        case 'strategy': {
          const strA = (a.strategy_name || a.strategy_code || '').toLowerCase();
          const strB = (b.strategy_name || b.strategy_code || '').toLowerCase();
          return paperSortAsc ? strA.localeCompare(strB) : strB.localeCompare(strA);
        }
        case 'symbol': {
          const sA = (a.symbol || '').toLowerCase();
          const sB = (b.symbol || '').toLowerCase();
          return paperSortAsc ? sA.localeCompare(sB) : sB.localeCompare(sA);
        }
        case 'account': {
          const accA = (a.label || a.account_id || '').toLowerCase();
          const accB = (b.label || b.account_id || '').toLowerCase();
          return paperSortAsc ? accA.localeCompare(accB) : accB.localeCompare(accA);
        }
        case 'side': {
          const sideA = (a.tx_type || '').toLowerCase();
          const sideB = (b.tx_type || '').toLowerCase();
          return paperSortAsc ? sideA.localeCompare(sideB) : sideB.localeCompare(sideA);
        }
        case 'status': {
          const stA = (a.status || '').toLowerCase();
          const stB = (b.status || '').toLowerCase();
          if (stA !== stB) {
            return paperSortAsc ? stA.localeCompare(stB) : stB.localeCompare(stA);
          }
          return Number(b.pnl || 0) - Number(a.pnl || 0);
        }
        case 'qty':
          valA = Number(a.qty || a.lots || 0);
          valB = Number(b.qty || b.lots || 0);
          break;
        case 'avgPrice':
          valA = Number(a.entry_price || 0);
          valB = Number(b.entry_price || 0);
          break;
        case 'ltp':
          valA = Number(a.exit_price ?? a.current_price ?? 0);
          valB = Number(b.exit_price ?? b.current_price ?? 0);
          break;
        case 'unrealizedPnl':
          valA = getRowUnrealized(a);
          valB = getRowUnrealized(b);
          break;
        case 'realizedPnl':
        default:
          valA = getRowRealized(a);
          valB = getRowRealized(b);
          break;
      }
      return paperSortAsc ? valA - valB : valB - valA;
    });
  }, [paperPositionsData?.positions, paperSearchQuery, paperStatusFilter, paperSortCol, paperSortAsc]);

  const filteredPaperTotals = useMemo(() => {
    return sortedPaperPositions.reduce(
      (acc: any, pos: any) => {
        const qty = Number(pos.qty || 0);
        const entry = Number(pos.entry_price || 0);
        const cost = entry * qty;
        const unreal = getRowUnrealized(pos);
        const real = getRowRealized(pos);
        acc.qty += qty;
        acc.lots += Number(pos.lots || 0);
        acc.invested += cost;
        acc.unrealized += unreal;
        acc.realized += real;
        acc.net += unreal + real;
        if (pos.status === 'OPEN') acc.openCount += 1;
        else acc.closedCount += 1;
        return acc;
      },
      { qty: 0, lots: 0, invested: 0, unrealized: 0, realized: 0, net: 0, openCount: 0, closedCount: 0 }
    );
  }, [sortedPaperPositions]);

  const handleExportPaperCsv = () => {
    if (!sortedPaperPositions.length) return;
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      'Position ID',
      'Strategy Code',
      'Strategy Name',
      'Index',
      'Symbol',
      'Account',
      'Broker',
      'Side',
      'Lots',
      'Qty',
      'Avg Fill Price',
      'LTP / Exit Price',
      'Unrealized MTM',
      'Realized PnL',
      'Return Pct',
      'Status',
      'Entry Time',
      'Exit Time',
    ];
    const rows = sortedPaperPositions.map((pos: any) => [
      pos.position_id || '',
      pos.strategy_code || '',
      pos.strategy_name || '',
      pos.index || '',
      pos.symbol || '',
      pos.label || pos.account_id || '',
      pos.broker || '',
      pos.tx_type || '',
      pos.lots ?? 0,
      pos.qty ?? 0,
      Number(pos.entry_price || 0).toFixed(2),
      Number(pos.status === 'CLOSED' ? (pos.exit_price ?? pos.current_price ?? 0) : (pos.current_price ?? 0)).toFixed(2),
      getRowUnrealized(pos).toFixed(2),
      getRowRealized(pos).toFixed(2),
      Number(pos.pnl_pct || 0).toFixed(2),
      pos.status || '',
      pos.entry_time || '',
      pos.exit_time || '',
    ]);
    const csvContent = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaultra_paper_blotter_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Strategy Directory Sorting
  const [strategySortCol, setStrategySortCol] = useState<'code' | 'name' | 'index' | 'session' | 'type' | 'lots' | 'margin' | 'winRate' | 'rr' | 'profit' | 'maxDD'>('profit');
  const [strategySortAsc, setStrategySortAsc] = useState<boolean>(false);

  const handleStrategySort = (col: typeof strategySortCol) => {
    if (strategySortCol === col) {
      setStrategySortAsc(prev => !prev);
    } else {
      setStrategySortCol(col);
      setStrategySortAsc(col === 'code' || col === 'name' || col === 'index' || col === 'type');
    }
  };

  // Scheduler Status Polling
  const fetchSchedulerStatus = async () => {
    try {
      const data = await fetchAlgoDeploymentStatus();
      if (data) {
        setSchedulerStatus(data);
      }
    } catch {
      // ignore
    }
  };

  const [loadingPaperPositions, setLoadingPaperPositions] = useState(true);

  // Paper Positions Polling
  const fetchPaperPositions = async () => {
    try {
      const data = await fetchAlgoPaperPositions();
      if (data) {
        setPaperPositionsData(data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingPaperPositions(false);
    }
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem('multitrader_algo_prefill');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (!parsed.ts || Date.now() - parsed.ts < 30 * 60 * 1000)) {
          setBacktestPrefill(parsed);
          if (typeof parsed.capital === 'number') {
            const closest = CAPITAL_TIERS.reduce((best, cur) =>
              Math.abs(cur.value - parsed.capital) < Math.abs(best.value - parsed.capital) ? cur : best
            );
            setSelectedCapital(closest.value);
          }
        }
      }
    } catch {
      // ignore invalid storage
    }

    fetchSchedulerStatus();
    fetchPaperPositions();
    const interval = setInterval(() => {
      fetchSchedulerStatus();
      fetchPaperPositions();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  // Refresh fail-closed LIVE readiness checks whenever modal is open in LIVE mode
  useEffect(() => {
    if (!showPreFlightModal || executionMode !== 'LIVE') {
      if (executionMode !== 'LIVE') setLivePreflightData(null);
      return;
    }
    let active = true;
    setLoadingLivePreflight(true);
    setDeployError(null);
    fetchAlgoLivePreflight({
      capital: selectedCapital,
      style: selectedStyle,
      slippage,
      broker_account_id: brokerTargetMode,
      max_order_size_lots: riskGuards.max_order_size_lots,
      mpp_protection_pct: riskGuards.mpp_protection_pct,
      stop_loss_pct: riskGuards.stop_loss_pct,
      nifty_spread_width_pts: riskGuards.nifty_spread_width_pts,
      sensex_spread_width_pts: riskGuards.sensex_spread_width_pts,
    })
      .then((res) => {
        if (active) setLivePreflightData(res);
      })
      .catch((err) => {
        if (active) {
          setLivePreflightData({ ready: false, blockers: [err?.message || 'Unable to run live safety check'], checks: [] });
        }
      })
      .finally(() => {
        if (active) setLoadingLivePreflight(false);
      });
    return () => {
      active = false;
    };
  }, [
    showPreFlightModal,
    executionMode,
    selectedCapital,
    selectedStyle,
    slippage,
    brokerTargetMode,
    riskGuards.max_order_size_lots,
    riskGuards.mpp_protection_pct,
    riskGuards.stop_loss_pct,
    riskGuards.nifty_spread_width_pts,
    riskGuards.sensex_spread_width_pts,
  ]);

  // Pre-flight modal opener
  const handleOpenPreFlight = async (targetOverride?: string) => {
    setShowPreFlightModal(true);
    setPreFlightLoading(true);
    setDeployError(null);
    setTriggerNotice(null);
    const target = targetOverride !== undefined 
      ? targetOverride 
      : (scope === 'individual' && selectedAccountId && selectedAccountId !== 'ALL' ? selectedAccountId : brokerTargetMode);
    setBrokerTargetMode(target);
    try {
      const data = await fetchFamilyVaultsPreview(selectedCapital, selectedStyle, slippage, target);
      if (data) {
        setPreFlightData(data);
      }
    } catch (err) {
      console.error('Failed to load family vaults preview:', err);
    } finally {
      setPreFlightLoading(false);
    }
  };

  // Switch target vault inside modal
  const handleSwitchTarget = async (newTarget: string) => {
    setBrokerTargetMode(newTarget);
    setPreFlightLoading(true);
    try {
      const data = await fetchFamilyVaultsPreview(selectedCapital, selectedStyle, slippage, newTarget);
      if (data) {
        setPreFlightData(data);
      }
    } catch (err) {
      console.error('Failed to switch target vault preview:', err);
    } finally {
      setPreFlightLoading(false);
    }
  };

  // Authorize and Arm Deployment
  const handleAuthorizeDeployment = async () => {
    setDeployStatus('DEPLOYING');
    setDeployError(null);
    try {
      const resp = await deployAlgoStrategy({
        capital: selectedCapital,
        style: selectedStyle,
        slippage: slippage,
        broker_account_id: brokerTargetMode,
        execution_mode: executionMode,
        rotation_mode: rotationMode,
        risk_guards: riskGuards,
        force_replace: true,
        family_allocations: preFlightData?.accounts
      });
      if (resp && resp.status !== 'error') {
        setDeployStatus('DEPLOYED');
        setShowPreFlightModal(false);
        fetchSchedulerStatus();
        setTriggerNotice(`Deployment armed in ${executionMode} (${rotationMode}) with risk guardrails active! Monitoring for 09:20 IST entry.`);
        setTimeout(() => setDeployStatus('IDLE'), 6000);
      } else {
        setDeployStatus('IDLE');
        setDeployError(resp?.detail || resp?.message || 'Deployment rejected by safety gate.');
      }
    } catch (err: any) {
      console.error('Failed to deploy portfolio:', err);
      setDeployError(err?.message || 'Failed to arm deployment.');
      setDeployStatus('IDLE');
    }
  };

  // Edit-while-running guardrail update
  const handleUpdateLiveGuards = async () => {
    try {
      const res = await updateAlgoRiskGuards({
        ...riskGuards,
        rotation_mode: rotationMode,
      });
      if (res?.deployment) {
        fetchSchedulerStatus();
        setShowLiveGuardEditor(false);
        setTriggerNotice('Live risk guardrails and account rotation mode updated in place without interrupting active bots.');
      }
    } catch (err) {
      console.error('Failed to update live risk guards:', err);
    }
  };

  const [safetyActionMsg, setSafetyActionMsg] = useState<string | null>(null);

  const { showConfirm } = useAppModal();
  const handlePromoteTier = (tier: 'PAPER' | 'MICRO' | 'HALF' | 'FULL') => {
    const executePromote = async () => {
      try {
        const res = await promoteAlgoTier(tier, true);
        if (res?.status === 'success') {
          setSafetyActionMsg(`Promoted to ${res.promotion_tier}`);
          fetchSchedulerStatus();
        } else {
          setSafetyActionMsg(res?.detail || 'Promotion blocked');
        }
      } catch {
        setSafetyActionMsg('Promotion request failed');
      }
    };
    if (tier === 'PAPER') {
      void executePromote();
      return;
    }
    showConfirm({
      title: `Promote Strategy Sizing to ${tier}`,
      message: `Confirm human sign-off to promote active execution sizing to the ${tier} real-money allocation tier.`,
      confirmLabel: `Promote to ${tier}`,
      cancelLabel: 'Keep Current Tier',
      danger: true,
      onConfirm: executePromote,
    });
  };

  const handleDriftAction = async (action: 'PAUSE_ENTRIES' | 'RESUME_ENTRIES' | 'RETIRE') => {
    try {
      const res = await applyAlgoDriftAction(action);
      if (res?.status === 'success') {
        setSafetyActionMsg(`Drift Watchdog: ${action.replace(/_/g, ' ')}`);
        fetchSchedulerStatus();
      }
    } catch {
      setSafetyActionMsg('Drift action failed');
    }
  };

  const handleRollbackVersion = async (version: string) => {
    try {
      const res = await rollbackAlgoVersion(version);
      if (res?.status === 'success') {
        setSafetyActionMsg(`Rolled back to ${res.active_version}`);
        fetchSchedulerStatus();
      }
    } catch {
      setSafetyActionMsg('Rollback failed');
    }
  };

  // Emergency Kill-Switch Flatten
  const handleKillSwitchFlatten = async () => {
    setIsKilling(true);
    try {
      const data = await triggerKillSwitchFlatten('Operator Emergency Kill-Switch');
      if (data?.paper_positions) {
        setPaperPositionsData(data.paper_positions);
      }
      fetchSchedulerStatus();
      fetchPaperPositions();
      setTriggerNotice(`KILL-SWITCH EXECUTED: ${data?.closed_positions ?? 0} open position(s) flattened & active bot disarmed.`);
    } catch (err) {
      console.error('Kill switch failed:', err);
    } finally {
      setIsKilling(false);
    }
  };

  // Trigger immediate execution test
  const handleTriggerNow = async () => {
    setIsTriggeringNow(true);
    setTriggerNotice(null);
    try {
      const data = await triggerAlgoNow('', '');
      if (data) {
        fetchSchedulerStatus();
        fetchPaperPositions();
        setTriggerNotice(`Manual execution completed: ${data.orders?.length || 0} orders dispatched in ${data.execution_mode} mode across family vaults.`);
      }
    } catch (err) {
      console.error('Trigger now failed:', err);
    } finally {
      setIsTriggeringNow(false);
    }
  };

  // Square off all active paper positions early
  const handleSquareOffPaper = async () => {
    setIsSquaringOff(true);
    try {
      const data = await squareOffPaperPosition('ALL');
      if (data) {
        setPaperPositionsData(data);
        fetchSchedulerStatus();
        setTriggerNotice('All active paper positions successfully squared off. Day MTM locked in.');
      }
    } catch (err) {
      console.error('Square off failed:', err);
    } finally {
      setIsSquaringOff(false);
    }
  };

  // Purge historical/settled CLOSED rows while leaving any OPEN paper legs active
  const handleClearSettledPaper = async () => {
    setIsClearingSettled(true);
    try {
      const data = await clearClosedPaperPositions();
      if (data) {
        setPaperPositionsData(data);
        fetchSchedulerStatus();
        setTriggerNotice('Cleared settled paper contracts from the blotter.');
      }
    } catch (err) {
      console.error('Clear settled paper blotter failed:', err);
    } finally {
      setIsClearingSettled(false);
    }
  };

  // Cancel / Disarm deployment
  const handleCancelDeployment = async () => {
    try {
      await cancelAlgoStrategy('ALL');
      fetchSchedulerStatus();
      fetchPaperPositions();
      setTriggerNotice('Portfolio deployment disarmed. Background daemon monitoring stopped.');
    } catch (err) {
      console.error('Cancel failed:', err);
    }
  };

  // Active configuration lookup
  const currentTier = useMemo(() => {
    const match = CAPITAL_TIERS.find(t => t.value === selectedCapital);
    return match ? match.tier : '5L';
  }, [selectedCapital]);

  const configKey = `${selectedStyle}_${currentTier}`;
  const config = algoData.configurations[configKey] || algoData.configurations['Balanced_5L'];
  const slipData = config?.slip?.[slippage] || config?.slip?.['0%'];

  const sortedSlipStrategies = useMemo(() => {
    if (!slipData?.strategies) return [];
    return [...slipData.strategies].sort((a, b) => {
      const cardA = algoData.strategyCards.find(c => c.code === a.code);
      const cardB = algoData.strategyCards.find(c => c.code === b.code);
      let valA: any = 0;
      let valB: any = 0;
      switch (strategySortCol) {
        case 'code':
          return strategySortAsc ? a.code.localeCompare(b.code) : b.code.localeCompare(a.code);
        case 'name':
          valA = (cardA?.name || a.code).toLowerCase();
          valB = (cardB?.name || b.code).toLowerCase();
          return strategySortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'index':
          valA = (cardA?.index || '').toLowerCase();
          valB = (cardB?.index || '').toLowerCase();
          return strategySortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'session':
          valA = (cardA?.day || '').toLowerCase();
          valB = (cardB?.day || '').toLowerCase();
          return strategySortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'type':
          valA = (cardA?.type || '').toLowerCase();
          valB = (cardB?.type || '').toLowerCase();
          return strategySortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'lots':
          valA = a.lots;
          valB = b.lots;
          break;
        case 'margin':
          valA = (cardA?.marginPerLot || 0) * a.lots;
          valB = (cardB?.marginPerLot || 0) * b.lots;
          break;
        case 'winRate':
          valA = a.winRate;
          valB = b.winRate;
          break;
        case 'rr':
          valA = a.rr;
          valB = b.rr;
          break;
        case 'profit':
          valA = a.profit;
          valB = b.profit;
          break;
        case 'maxDD':
          valA = a.maxDD;
          valB = b.maxDD;
          break;
      }
      return strategySortAsc ? valA - valB : valB - valA;
    });
  }, [slipData?.strategies, strategySortCol, strategySortAsc]);

  const paperPositionsPagination = useTablePagination<any>(sortedPaperPositions, 10);
  const slipStrategiesPagination = useTablePagination<any>(sortedSlipStrategies, 15);

  // Formatter helpers
  const formatInr = (val: number) => {
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
    if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
    return `${sign}₹${abs.toFixed(0)}`;
  };

  const formatFullInr = formatInrZero;

  // Filtered strategies
  const filteredStrategies = useMemo(() => {
    return algoData.strategyCards.filter(s => {
      if (filterIndex !== 'ALL' && s.index !== filterIndex) return false;
      if (filterDay !== 'ALL' && s.day !== filterDay) return false;
      if (filterType !== 'ALL') {
        if (filterType === 'BUY' && s.type !== 'Option Buying') return false;
        if (filterType === 'SPREAD' && s.type !== 'Option Spread') return false;
      }
      return true;
    });
  }, [filterIndex, filterDay, filterType, algoData.strategyCards]);

  const renderSchedulerBanner = () => {
    if (!schedulerStatus?.is_armed) return null;
    return (
      <div className={`algo-scheduler-banner ${schedulerStatus.deployment?.execution_mode === 'LIVE' ? 'live-mode' : ''}`}>
        <div className="scheduler-banner-top">
          <div className="scheduler-status-group">
            <div className="radar-pulse-dot" />
            <div className="scheduler-headline">
              <h3 className="scheduler-title">
                Portfolio Armed &amp; Monitored by Background Scheduler
                <span className={`scheduler-mode-badge ${schedulerStatus.deployment?.execution_mode === 'LIVE' ? 'live' : 'paper'}`}>
                  {schedulerStatus.deployment?.execution_mode === 'LIVE' ? 'Live Multi-Broker' : 'Paper Trading Engine'}
                </span>
                {schedulerStatus.deployment?.broker_target && schedulerStatus.deployment?.broker_target !== 'ALL_VAULTS' ? (
                  <span className="scope-pill-tag individual">
                    Single Vault Target
                  </span>
                ) : (
                  <span className="scope-pill-tag consolidated">
                    Consolidated Family (4 Vaults)
                  </span>
                )}
                {schedulerStatus?.is_holiday && (
                  <span className="scheduler-mode-badge" style={{ background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.4)' }}>
                    Holiday: {schedulerStatus.holiday}
                  </span>
                )}
                {schedulerStatus?.survival_guard && (
                  <span
                    className="scheduler-mode-badge"
                    title={schedulerStatus.survival_guard.reason}
                    style={{
                      background: schedulerStatus.survival_guard.state === 'SURVIVAL_TRIGGERED'
                        ? 'var(--loss-red-soft)'
                        : schedulerStatus.survival_guard.state === 'HEALTHY_POSITIVE_EDGE'
                        ? 'var(--profit-green-soft)'
                        : 'var(--bg-section)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    Survival Guard: {schedulerStatus.survival_guard.state.replace(/_/g, ' ')}
                  </span>
                )}
                {schedulerStatus?.promotion_readiness && (
                  <span
                    className="scheduler-mode-badge"
                    title={schedulerStatus.promotion_readiness.note}
                    style={{
                      background: schedulerStatus.promotion_readiness.ready ? 'var(--profit-green-soft)' : 'var(--bg-section)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    {schedulerStatus.promotion_readiness.ready ? 'LIVE PROMOTION READY' : `SANDBOX GATE (${schedulerStatus.promotion_readiness.closed_paper_trades}/3)`}
                  </span>
                )}
              </h3>
              <p className="scheduler-desc">
                Scope: <strong className="mono text-cyan">{schedulerStatus.deployment?.broker_target && schedulerStatus.deployment?.broker_target !== 'ALL_VAULTS' ? `Single Vault (${schedulerStatus.deployment.broker_target})` : 'Consolidated Family'}</strong>
                {' '}&bull; Rotation: <strong className="mono text-cyan">{schedulerStatus.deployment?.rotation_mode || 'PRO_RATA'}</strong>
                {' '}&bull; Loss Cap: <strong className="mono text-amber">₹{(schedulerStatus.deployment?.risk_guards?.daily_loss_limit_inr ?? 25000).toLocaleString('en-IN')}</strong>
                {' '}&bull; Auto SL: <strong className="mono text-amber">{schedulerStatus.deployment?.risk_guards?.stop_loss_pct ?? 30}%</strong>
                {' '}&bull; MPP: <strong className="mono text-cyan">{schedulerStatus.deployment?.risk_guards?.mpp_protection_pct ?? 2}%</strong>
                {schedulerStatus.deployment?.execution_mode === 'LIVE' && (
                  <>
                    {' '}&bull; Live Open: <strong className="mono text-emerald">{schedulerStatus.live_positions_open ?? 0}</strong>
                  </>
                )}
                {' '}&bull; Phase: <strong className="mono">{schedulerStatus.countdown?.status_text || 'Active Monitoring'}</strong>
              </p>
            </div>
          </div>

          <div className="scheduler-actions-group">
            {schedulerStatus.deployment?.execution_mode !== 'LIVE' && (
              <button
                type="button"
                className="scheduler-btn-trigger"
                onClick={handleTriggerNow}
                disabled={isTriggeringNow}
                title="Simulate 09:20 IST entry immediately in Paper mode"
              >
                <Play size={13} />
                <span>{isTriggeringNow ? 'Firing Orders...' : 'Test Trigger Now'}</span>
              </button>
            )}

            <button
              type="button"
              className="scheduler-telemetry-toggle"
              onClick={() => {
                if (schedulerStatus.deployment?.risk_guards) {
                  setRiskGuards({
                    max_order_size_lots: schedulerStatus.deployment.risk_guards.max_order_size_lots ?? 20,
                    max_open_positions: schedulerStatus.deployment.risk_guards.max_open_positions ?? 12,
                    orders_per_min_limit: schedulerStatus.deployment.risk_guards.orders_per_min_limit ?? 24,
                    daily_loss_limit_inr: schedulerStatus.deployment.risk_guards.daily_loss_limit_inr ?? 25000,
                    warmup_bars_required: schedulerStatus.deployment.risk_guards.warmup_bars_required ?? 50,
                    mpp_protection_pct: schedulerStatus.deployment.risk_guards.mpp_protection_pct ?? 2.0,
                    stop_loss_pct: schedulerStatus.deployment.risk_guards.stop_loss_pct ?? 30,
                    nifty_spread_width_pts: schedulerStatus.deployment.risk_guards.nifty_spread_width_pts ?? 200,
                    sensex_spread_width_pts: schedulerStatus.deployment.risk_guards.sensex_spread_width_pts ?? 500,
                  });
                }
                if (schedulerStatus.deployment?.rotation_mode) {
                  setRotationMode(schedulerStatus.deployment.rotation_mode);
                }
                setShowLiveGuardEditor((prev) => !prev);
              }}
              title="Modify risk guardrails or turn rotation while running"
            >
              <Sliders size={13} />
              <span>Edit Limits</span>
            </button>

            <HoldToConfirmButton
              className="scheduler-btn-killswitch"
              onConfirm={handleKillSwitchFlatten}
              holdHint="Hold to flatten"
              disabled={isKilling}
              title="Emergency Kill-Switch: flatten all open positions and disarm active bots"
            >
              <AlertOctagon size={13} />
              <span>{isKilling ? 'Flattening...' : 'Kill-Switch Flatten'}</span>
            </HoldToConfirmButton>

            <button
              type="button"
              className="scheduler-btn-disarm"
              onClick={handleCancelDeployment}
              title="Disarm background daemon"
            >
              <X size={13} />
              <span>Disarm Schedule</span>
            </button>

            <button
              type="button"
              className="scheduler-telemetry-toggle"
              onClick={() => setShowTelemetryDrawer(!showTelemetryDrawer)}
            >
              <Activity size={13} />
              <span>Journal ({schedulerStatus.telemetry_log?.length || 0})</span>
            </button>
          </div>
        </div>

        {/* Phase 2: 4-Rung Promotion Ladder, Live Drift Watchdog & Hardware Kill Card */}
        <div className="algo-safety-cockpit-grid">
          <div className="algo-safety-card">
            <div className="algo-safety-head">
              <span className="mono">PROMOTION LADDER</span>
              <span className="mono algo-safety-meta">
                Tier: {schedulerStatus.promotion_ladder?.current_tier || 'PAPER'} (×{schedulerStatus.promotion_ladder?.size_multiplier ?? 0})
              </span>
            </div>
            <div className="algo-ladder-steps" role="group" aria-label="4-rung capital promotion ladder">
              {(['PAPER', 'MICRO', 'HALF', 'FULL'] as const).map((tier) => {
                const isCurrent = (schedulerStatus.promotion_ladder?.current_tier || 'PAPER') === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    className={`algo-ladder-btn ${isCurrent ? 'active' : ''}`}
                    onClick={() => handlePromoteTier(tier)}
                    data-tooltip={`Set capital allocation rung to ${tier} (requires Human Sign-Off for live tiers)`}
                  >
                    {tier}
                  </button>
                );
              })}
            </div>
            <div className="algo-safety-foot mono">
              {schedulerStatus.promotion_ladder?.human_signoff?.approved
                ? `Human Sign-Off: APPROVED (${schedulerStatus.promotion_ladder.human_signoff.approved_at || ''})`
                : 'Human Sign-Off: PENDING FOR LIVE TIERS'}
            </div>
          </div>

          <div className="algo-safety-card">
            <div className="algo-safety-head">
              <span className="mono">ALPHA-DRIFT WATCHDOG</span>
              <span className={`algo-drift-status ${schedulerStatus.alpha_drift?.status === 'DRIFT_ALERT' ? 'alert' : 'ok'} mono`}>
                {schedulerStatus.alpha_drift?.status || 'STANDBY'}
              </span>
            </div>
            <div className="algo-drift-flags">
              <span className={`algo-link-pill ${schedulerStatus.alpha_drift?.regime_changed ? 'warn' : 'ok'}`}>
                Regime: {schedulerStatus.alpha_drift?.regime_changed ? 'CHANGED' : 'STABLE'}
              </span>
              <span className={`algo-link-pill ${schedulerStatus.alpha_drift?.costs_rose ? 'warn' : 'ok'}`}>
                Costs: {schedulerStatus.alpha_drift?.costs_rose ? 'ROSE' : 'NOMINAL'}
              </span>
              <span className={`algo-link-pill ${schedulerStatus.alpha_drift?.edge_decayed ? 'warn' : 'ok'}`}>
                Edge: {schedulerStatus.alpha_drift?.edge_decayed ? 'DECAYED' : 'HOLDING'}
              </span>
            </div>
            <div className="algo-drift-actions">
              <button
                type="button"
                className="algo-mini-action"
                onClick={() => handleDriftAction(schedulerStatus.entries_paused ? 'RESUME_ENTRIES' : 'PAUSE_ENTRIES')}
              >
                {schedulerStatus.entries_paused ? 'Resume Entries' : 'Pause Entries'}
              </button>
              <button
                type="button"
                className="algo-mini-action"
                onClick={() => navigate('/lab/backtest')}
              >
                Re-Test in Backtester
              </button>
              <button
                type="button"
                className="algo-mini-action danger"
                onClick={() => handleDriftAction('RETIRE')}
              >
                Retire
              </button>
            </div>
          </div>

          <div className="algo-safety-card algo-kill-hardware-card">
            <div className="algo-safety-head">
              <span className="mono">ONE SWITCH · EVERYTHING FLAT</span>
              {safetyActionMsg && <span className="mono algo-safety-msg">{safetyActionMsg}</span>}
            </div>
            <div className="algo-system-links">
              <span className={`algo-link-pill ${schedulerStatus.system_links?.heartbeat === 'ONLINE' ? 'ok' : 'warn'}`}>
                Heartbeat: {schedulerStatus.system_links?.heartbeat || 'STANDBY'}
              </span>
              <span className={`algo-link-pill ${schedulerStatus.system_links?.broker_link === 'CONNECTED' ? 'ok' : 'warn'}`}>
                Broker: {schedulerStatus.system_links?.broker_link || 'DISCONNECTED'}
              </span>
              <span className={`algo-link-pill ${schedulerStatus.system_links?.data_feed === 'READY' ? 'ok' : 'warn'}`}>
                Feed: {schedulerStatus.system_links?.data_feed || 'READY'}
              </span>
              <span className={`algo-link-pill ${schedulerStatus.system_links?.risk_engine === 'PAUSED' ? 'warn' : 'ok'}`}>
                Risk: {schedulerStatus.system_links?.risk_engine || 'STANDBY'}
              </span>
            </div>
            <HoldToConfirmButton
              className="scheduler-btn-killswitch algo-kill-wide"
              onConfirm={handleKillSwitchFlatten}
              holdHint="Hold to flatten"
              disabled={isKilling}
              data-tooltip="Hold 1.2s to flatten all open positions and disarm scheduler"
            >
              <AlertOctagon size={14} />
              <span>{isKilling ? 'FLATTENING...' : 'KILL · FLATTEN ALL POSITIONS'}</span>
            </HoldToConfirmButton>
          </div>

          {Array.isArray(schedulerStatus.strategy_versions) && schedulerStatus.strategy_versions.length > 0 && (
            <div className="algo-safety-card">
              <div className="algo-safety-head">
                <span className="mono">CHAMPION / CHALLENGER</span>
                <span className="mono algo-safety-meta">1-Click Rollback</span>
              </div>
              <div className="algo-version-list">
                {schedulerStatus.strategy_versions.slice(-3).map((v: any) => (
                  <div key={v.version} className={`algo-version-row ${v.is_active ? 'active' : ''}`}>
                    <div>
                      <strong className="mono">{v.version}</strong> · <span>{v.label}</span>
                    </div>
                    {v.is_active ? (
                      <span className="algo-link-pill ok">ACTIVE</span>
                    ) : (
                      <button type="button" className="algo-mini-action" onClick={() => handleRollbackVersion(v.version)}>
                        Rollback
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Edit-While-Running Guardrails Panel */}
        {showLiveGuardEditor && (
          <div className="live-guard-editor-panel">
            <div className="live-guard-grid">
              <div className="live-guard-field">
                <label>DAILY LOSS CAP (₹)</label>
                <input
                  type="number"
                  value={riskGuards.daily_loss_limit_inr}
                  onChange={(e) => setRiskGuards((g) => ({ ...g, daily_loss_limit_inr: Number(e.target.value) }))}
                  className="algo-guard-input mono"
                />
              </div>
              <div className="live-guard-field">
                <label>MAX OPEN POSITIONS</label>
                <input
                  type="number"
                  value={riskGuards.max_open_positions}
                  onChange={(e) => setRiskGuards((g) => ({ ...g, max_open_positions: Number(e.target.value) }))}
                  className="algo-guard-input mono"
                />
              </div>
              <div className="live-guard-field">
                <label>MAX ORDER SIZE (LOTS)</label>
                <input
                  type="number"
                  value={riskGuards.max_order_size_lots}
                  onChange={(e) => setRiskGuards((g) => ({ ...g, max_order_size_lots: Number(e.target.value) }))}
                  className="algo-guard-input mono"
                />
              </div>
                <div className="live-guard-field">
                  <label>ACCOUNT ROTATION</label>
                  <select
                    value={rotationMode}
                    onChange={(e) => setRotationMode(e.target.value as any)}
                    className="algo-guard-input mono"
                  >
                    <option value="PRO_RATA">Pro-Rata Family</option>
                    <option value="ROUND_ROBIN">Round-Robin Turns</option>
                    <option value="STAGGERED_FAMILY">Staggered Dispatch</option>
                  </select>
                </div>
                <div className="live-guard-field">
                  <label>AUTO STOP-LOSS (%)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="90"
                    value={riskGuards.stop_loss_pct}
                    onChange={(e) => setRiskGuards((g) => ({ ...g, stop_loss_pct: Number(e.target.value) }))}
                    className="algo-guard-input mono"
                  />
                </div>
                <div className="live-guard-field">
                  <label>MPP LIMIT COLLAR (%)</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="10"
                    value={riskGuards.mpp_protection_pct}
                    onChange={(e) => setRiskGuards((g) => ({ ...g, mpp_protection_pct: Number(e.target.value) }))}
                    className="algo-guard-input mono"
                  />
                </div>
              </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button type="button" className="btn-secondary" style={{ fontSize: '11.5px', padding: '5px 12px' }} onClick={() => setShowLiveGuardEditor(false)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" style={{ fontSize: '11.5px', padding: '5px 14px' }} onClick={handleUpdateLiveGuards}>
                Apply Live Changes
              </button>
            </div>
          </div>
        )}

        {/* Toast / feedback if triggered */}
        {triggerNotice && (
          <div className="trigger-result-toast">
            <span>{triggerNotice}</span>
            <button type="button" onClick={() => setTriggerNotice(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={12} /></button>
          </div>
        )}

        {/* Execution Journal / Telemetry log drawer with filter pills */}
        {showTelemetryDrawer && schedulerStatus.telemetry_log && (
          <div className="scheduler-telemetry-drawer">
            <div className="journal-filter-row">
              {(['ALL', 'TRIGGER', 'RISK'] as const).map((jf) => (
                <button
                  key={jf}
                  type="button"
                  className={`journal-filter-pill mono ${journalFilter === jf ? 'active' : ''}`}
                  onClick={() => setJournalFilter(jf)}
                >
                  {jf === 'ALL' ? 'All Events' : jf === 'TRIGGER' ? 'Orders & Triggers' : 'Guardrails & Kill-Switch'}
                </button>
              ))}
            </div>
            {schedulerStatus.telemetry_log
              .filter((log: any) => {
                if (journalFilter === 'ALL') return true;
                const et = String(log.event_type || '');
                return journalFilter === 'TRIGGER' ? et.includes('TRIGGER') || et.includes('ARMED') || et.includes('PAPER') : et.includes('GUARD') || et.includes('RISK') || et.includes('KILL');
              })
              .map((log: any, idx: number) => (
                <div key={idx} className="telemetry-row">
                  <span className="telemetry-time">{log.timestamp}</span>
                  <span className="telemetry-msg">
                    <strong className="mono" style={{ marginRight: '6px', color: 'var(--accent-cyan)' }}>[{log.event_type}]</strong>
                    {log.message}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  };

  const renderPaperBlotter = (_showBannerIfArmed: boolean = false) => {
    const allPositions = paperPositionsData?.positions || [];
    const hasPositions = allPositions.length > 0;
    const netMtm = Number(paperPositionsData?.net_mtm ?? 0);
    const mtmPct = Number(paperPositionsData?.mtm_pct ?? 0);
    const realizedPnl = Number(
      paperPositionsData?.realized_pnl ??
        allPositions.reduce((acc: number, p: any) => acc + (p.status === 'CLOSED' ? Number(p.realized_pnl ?? p.pnl ?? 0) : 0), 0)
    );
    const realizedPct = Number(paperPositionsData?.realized_pct ?? 0);
    const unrealizedPnl = Number(
      paperPositionsData?.unrealized_pnl ??
        allPositions.reduce((acc: number, p: any) => acc + (p.status === 'OPEN' ? Number(p.unrealized_pnl ?? p.pnl ?? 0) : 0), 0)
    );
    const unrealizedPct = Number(paperPositionsData?.unrealized_pct ?? 0);
    const openCount = Number(paperPositionsData?.open_count ?? 0);
    const closedCount = Number(paperPositionsData?.closed_count ?? Math.max(0, allPositions.length - openCount));
    const totalCount = allPositions.length;
    const totalInvested = Number(paperPositionsData?.total_invested ?? 0);
    const openInvested = Number(paperPositionsData?.open_invested ?? 0);
    const closedInvested = Number(paperPositionsData?.closed_invested ?? 0);
    const winCount = Number(paperPositionsData?.win_count ?? 0);
    const lossCount = Number(paperPositionsData?.loss_count ?? 0);
    const hasActiveFilter = paperSearchQuery.trim().length > 0 || paperStatusFilter !== 'ALL';

    const formatSignedInr = (val: number) => {
      const sign = val > 0 ? '+' : val < 0 ? '-' : '';
      return `${sign}₹${Math.abs(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const getPnlTone = (val: number, pos = 'is-profit', neg = 'is-loss', flat = 'is-flat') =>
      val > 0 ? pos : val < 0 ? neg : flat;

    const formatCompactTs = (raw?: string, fallbackPos?: any) => {
      if (!raw) return '—';
      const cleaned = raw.replace(/\s*IST$/i, '').trim();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/);
      if (m) {
        const mon = months[Number(m[2]) - 1] || m[2];
        return `${String(Number(m[3])).padStart(2, '0')} ${mon} · ${m[4]}`;
      }
      const posId = String(fallbackPos?.position_id || '');
      const idDate = posId.match(/(\d{4})-(\d{2})-(\d{2})$/);
      const timeOnly = cleaned.match(/^(\d{2}:\d{2}(?::\d{2})?)/);
      if (idDate && timeOnly) {
        const mon = months[Number(idDate[2]) - 1] || idDate[2];
        return `${String(Number(idDate[3])).padStart(2, '0')} ${mon} · ${timeOnly[1]}`;
      }
      return cleaned.slice(0, 18);
    };

    const formatExitReason = (reason?: string) => {
      switch (reason) {
        case 'KILL_SWITCH':
          return 'Kill-Switch';
        case 'INTRADAY_SQUARE_OFF_1515':
          return 'Auto Square-Off';
        case 'MANUAL_SQUARE_OFF':
          return 'Squared Off';
        case 'DISARMED':
          return 'Disarmed';
        default:
          return reason ? reason.replace(/_/g, ' ') : '';
      }
    };

    const allSettledWithoutExitTick =
      openCount === 0 &&
      closedCount > 0 &&
      Math.abs(realizedPnl) < 0.005 &&
      allPositions.every((p: any) => {
        const entry = Number(p.entry_price || 0);
        const exitPx = Number(p.exit_price ?? p.current_price ?? 0);
        return Math.abs(entry - exitPx) < 0.005;
      });

    const resetPaperFilters = () => {
      setPaperSearchQuery('');
      setPaperStatusFilter('ALL');
      paperPositionsPagination.setCurrentPage(1);
    };

    return (
      <div className="paper-monitor-card" id="paper-positions-blotter">
        <div className="paper-monitor-header">
          <div className="paper-monitor-title-group">
            <div className={`radar-pulse-dot ${openCount > 0 ? '' : 'idle'}`} />
            <h3 className="paper-monitor-title">
              Active Paper Positions &amp; Intraday MTM Blotter
            </h3>
            <span className={`scheduler-mode-badge ${openCount > 0 ? 'paper' : 'idle'}`}>
              {openCount > 0 ? 'Paper Simulation · Real-Time MTM' : 'Paper Simulation · Standby'}
            </span>
            {schedulerStatus?.is_armed && (
              <span className="preflight-sec-badge" style={{ fontSize: '10px' }}>
                <CheckCircle2 size={10} /> Scheduler Armed
              </span>
            )}
          </div>

          <div className="paper-header-actions">
            <button
              type="button"
              className="btn-paper-refresh"
              onClick={fetchPaperPositions}
              title="Poll latest mark-to-market prices"
              data-tooltip="Refresh live paper mark-to-market ticks and realized settlement figures"
            >
              <RefreshCw size={12} />
              <span>Refresh MTM</span>
            </button>
            <SectionHelpButton guideKey="labBlotter" title="12-Algo Paper MTM Blotter Guide" />

            {openCount > 0 ? (
              <HoldToConfirmButton
                className="btn-paper-squareoff"
                onConfirm={handleSquareOffPaper}
                holdHint="Hold to square off"
                disabled={isSquaringOff}
                title="Square off all open paper positions"
                data-tooltip="Hold 1.2s to close all open paper contracts and lock MTM into Realized P&L"
              >
                <AlertOctagon size={12} />
                <span>{isSquaringOff ? 'Squaring Off...' : 'Square Off All Positions'}</span>
              </HoldToConfirmButton>
            ) : (
              <button
                type="button"
                className="scheduler-btn-trigger"
                style={{ padding: '5px 12px', fontSize: '12px' }}
                onClick={handleTriggerNow}
                disabled={isTriggeringNow}
                title="Simulate 09:20 IST entry immediately"
                data-tooltip="Trigger simulated 09:20 IST paper option entries right now"
              >
                <Play size={12} />
                <span>{isTriggeringNow ? 'Firing Orders...' : 'Test Trigger Now'}</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="paper-kpi-strip">
          <div className="paper-kpi-cell" data-tooltip="Combined Realized Gain/Loss plus live Unrealized MTM across all blotter contracts">
            <span className="paper-kpi-label">Net Paper P&amp;L</span>
            <span className={`paper-kpi-value ${getPnlTone(netMtm, 'pnl-green', 'pnl-red', 'pnl-flat')} mono`}>
              {formatSignedInr(netMtm)}
              <span className="paper-kpi-pct">
                ({mtmPct > 0 ? '+' : ''}{mtmPct.toFixed(2)}%)
              </span>
            </span>
            <span className="paper-kpi-sub-text">
              {openCount} live · {closedCount} settled contracts
            </span>
          </div>

          <div className="paper-kpi-cell paper-kpi-realized" data-tooltip="Locked profits and losses from squared-off paper contracts persisted in SQLite">
            <span className="paper-kpi-label">Realized Gain / Loss</span>
            <span className={`paper-kpi-value ${getPnlTone(realizedPnl, 'pnl-green', 'pnl-red', 'pnl-flat')} mono`}>
              {formatSignedInr(realizedPnl)}
              <span className="paper-kpi-pct">
                ({realizedPct > 0 ? '+' : ''}{realizedPct.toFixed(2)}%)
              </span>
            </span>
            <span className="paper-kpi-sub-text">
              {closedCount} squared-off · ₹{Math.round(closedInvested).toLocaleString('en-IN')} notional
            </span>
          </div>

          <div className="paper-kpi-cell" data-tooltip="Live floating profit and loss across currently OPEN paper positions">
            <span className="paper-kpi-label">Unrealized MTM</span>
            <span className={`paper-kpi-value ${getPnlTone(unrealizedPnl, 'pnl-green', 'pnl-red', 'pnl-flat')} mono`}>
              {formatSignedInr(unrealizedPnl)}
              <span className="paper-kpi-pct">
                ({unrealizedPct > 0 ? '+' : ''}{unrealizedPct.toFixed(2)}%)
              </span>
            </span>
            <span className="paper-kpi-sub-text">
              {openCount} open · ₹{Math.round(openInvested).toLocaleString('en-IN')} active exposure
            </span>
          </div>

          <div className="paper-kpi-cell" data-tooltip="Cumulative notional option premium value committed across blotter contracts">
            <span className="paper-kpi-label">Capital Employed</span>
            <span className="paper-kpi-value paper-kpi-value-capital mono">
              ₹{Math.abs(totalInvested).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
            <span className="paper-kpi-sub-text">
              {totalCount} total contracts tracked
            </span>
          </div>

          <div className="paper-kpi-cell" data-tooltip="Win/Loss contract split and mandatory auto square-off schedule">
            <span className="paper-kpi-label">Win / Square-Off</span>
            <span className="paper-kpi-value paper-kpi-value-window mono">
              {winCount}W / {lossCount}L
            </span>
            <span className="paper-kpi-sub-text">
              15:15 IST ({openCount > 0 ? 'Mandatory' : 'Standby'})
            </span>
          </div>
        </div>

        {allSettledWithoutExitTick && (
          <div className="paper-legacy-flat-banner" role="status">
            <span className="paper-legacy-flat-copy">
              <Info size={14} />
              <span>
                Showing {closedCount} settled historical contract{closedCount === 1 ? '' : 's'} without recorded exit ticks
                (entry = exit price, ₹0.00 P&amp;L). Click <strong>Test Trigger Now</strong> to simulate live MTM, or clear settled history.
              </span>
            </span>
            <button
              type="button"
              className="btn-paper-clear-settled"
              onClick={handleClearSettledPaper}
              disabled={isClearingSettled}
              data-tooltip="Remove historical ₹0.00 settled rows from the paper ledger"
            >
              <Trash2 size={12} />
              <span>{isClearingSettled ? 'Clearing...' : 'Clear Settled'}</span>
            </button>
          </div>
        )}

        {/* App-Standard Table Container + Toolbar */}
        {hasPositions ? (
          <div className="paper-table-container">
            <div className="paper-table-toolbar">
              <div className="paper-toolbar-left">
                <div className="search-box paper-search-box">
                  <Search size={14} className="search-icon" />
                  <input
                    type="text"
                    value={paperSearchQuery}
                    onChange={e => {
                      setPaperSearchQuery(e.target.value);
                      paperPositionsPagination.setCurrentPage(1);
                    }}
                    placeholder="Search strategy, contract, vault..."
                    aria-label="Search paper blotter contracts"
                  />
                  {paperSearchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => {
                        setPaperSearchQuery('');
                        paperPositionsPagination.setCurrentPage(1);
                      }}
                      title="Clear search"
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <span className="paper-toolbar-count-badge mono">
                  {hasActiveFilter ? (
                    <>
                      <span className="filtered-tag">Filtered</span>
                      <span>
                        {sortedPaperPositions.length} / {totalCount}
                      </span>
                    </>
                  ) : (
                    <span>{totalCount} {totalCount === 1 ? 'contract' : 'contracts'}</span>
                  )}
                </span>
              </div>

              <div className="paper-toolbar-right">
                <div className="paper-mode-toggle-group" role="group" aria-label="Filter paper contracts by status">
                  {(
                    [
                      { key: 'ALL', label: `All (${totalCount})` },
                      { key: 'OPEN', label: `Open (${openCount})` },
                      { key: 'CLOSED', label: `Closed (${closedCount})` },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`paper-mode-btn ${paperStatusFilter === opt.key ? 'active' : ''}`}
                      onClick={() => {
                        setPaperStatusFilter(opt.key);
                        paperPositionsPagination.setCurrentPage(1);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="paper-density-group" role="group" aria-label="Blotter table row density">
                  <button
                    type="button"
                    className={`paper-density-btn ${paperDensity === 'compact' ? 'active' : ''}`}
                    onClick={() => updatePaperDensity('compact')}
                    title="Compact Table Density"
                    aria-label="Compact density"
                  >
                    <AlignJustify size={14} />
                  </button>
                  <button
                    type="button"
                    className={`paper-density-btn ${paperDensity === 'default' ? 'active' : ''}`}
                    onClick={() => updatePaperDensity('default')}
                    title="Default Ledger Density"
                    aria-label="Default density"
                  >
                    <LayoutList size={14} />
                  </button>
                  <button
                    type="button"
                    className={`paper-density-btn ${paperDensity === 'comfortable' ? 'active' : ''}`}
                    onClick={() => updatePaperDensity('comfortable')}
                    title="Comfortable Card-Row Density"
                    aria-label="Comfortable density"
                  >
                    <GanttChart size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  className="paper-export-btn"
                  onClick={handleExportPaperCsv}
                  disabled={sortedPaperPositions.length === 0}
                  title="Export filtered paper blotter to CSV"
                >
                  <Download size={13} />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {sortedPaperPositions.length === 0 ? (
              <div className="paper-no-results-wrap">
                <NoSearchResults
                  query={paperSearchQuery || paperStatusFilter}
                  popularCandidates={['NIFTY', 'SENSEX', 'BANKNIFTY', 'CE', 'PE']}
                  onSelectSuggestion={(sym) => {
                    setPaperSearchQuery(sym);
                    setPaperStatusFilter('ALL');
                    paperPositionsPagination.setCurrentPage(1);
                  }}
                  onClear={resetPaperFilters}
                />
              </div>
            ) : (
              <>
                {/* Desktop Ledger Table */}
                <div className="paper-desktop-table-view">
                  <div className="paper-positions-table-wrap">
                    <table className="paper-positions-table" data-density={paperDensity}>
                      <thead>
                        <tr>
                          <th onClick={() => handlePaperSort('strategy')} className="sortable">
                            <div className="th-content">
                              <span>Strategy</span>
                              {paperSortCol === 'strategy' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('symbol')} className="sortable">
                            <div className="th-content">
                              <span>Derivative Contract</span>
                              {paperSortCol === 'symbol' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('account')} className="sortable">
                            <div className="th-content">
                              <span>Target Account</span>
                              {paperSortCol === 'account' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('side')} className="sortable">
                            <div className="th-content">
                              <span>Side</span>
                              {paperSortCol === 'side' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('qty')} className="sortable right-align">
                            <div className="th-content right-align">
                              <span>Lots / Qty</span>
                              {paperSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('avgPrice')} className="sortable right-align">
                            <div className="th-content right-align">
                              <span>Avg Fill Price</span>
                              {paperSortCol === 'avgPrice' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('ltp')} className="sortable right-align">
                            <div className="th-content right-align">
                              <span>LTP / Exit Px</span>
                              {paperSortCol === 'ltp' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('unrealizedPnl')} className="sortable right-align">
                            <div className="th-content right-align">
                              <span>Unrealized MTM</span>
                              {paperSortCol === 'unrealizedPnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('realizedPnl')} className="sortable right-align">
                            <div className="th-content right-align">
                              <span>Realized P&amp;L</span>
                              {paperSortCol === 'realizedPnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                          <th onClick={() => handlePaperSort('status')} className="sortable">
                            <div className="th-content">
                              <span>Status</span>
                              {paperSortCol === 'status' && <ArrowUpDown size={11} className="sort-icon-active" />}
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {paperPositionsPagination.paginatedItems.map((pos: any, idx: number) => {
                          const isClosed = pos.status === 'CLOSED';
                          const unrealizedVal = getRowUnrealized(pos);
                          const realizedVal = getRowRealized(pos);
                          const pnlPctVal = Number(pos.pnl_pct || 0);
                          const matchedAcc = accountLookup.get(pos.account_id) || accountLookup.get(pos.label);
                          const effectivePx = isClosed
                            ? Number(pos.exit_price ?? pos.current_price ?? 0)
                            : Number(pos.current_price ?? 0);

                          return (
                            <tr key={pos.position_id || idx} className="paper-data-row">
                              <td>
                                <div className="paper-strategy-cell">
                                  <strong className="paper-strategy-name">{pos.strategy_name}</strong>
                                  <div className="mono sub-metric">
                                    {pos.strategy_code} · {pos.index}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className="mono paper-symbol-text">{pos.symbol}</span>
                              </td>
                              <td>
                                <div className="paper-account-cell">
                                  <AccountAvatar
                                    account={matchedAcc}
                                    label={pos.label || pos.account_id}
                                    broker={pos.broker}
                                    size={22}
                                  />
                                  <div className="paper-account-meta">
                                    <span className="paper-account-label">{pos.label || pos.account_id}</span>
                                    {pos.broker && (
                                      <span className="mono paper-broker-sub">{String(pos.broker).toUpperCase()}</span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className={`badge ${pos.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '10px' }}>
                                  {pos.tx_type}
                                </span>
                              </td>
                              <td className="right-align mono">
                                <div className="cell-metric-pair">
                                  <span className="cell-primary">{pos.lots} {Number(pos.lots) === 1 ? 'lot' : 'lots'}</span>
                                  <span className="sub-metric">{pos.qty} sh</span>
                                </div>
                              </td>
                              <td className="right-align mono">
                                <div className="cell-metric-pair">
                                  <span className="cell-primary">₹{Number(pos.entry_price || 0).toFixed(2)}</span>
                                  <span className="sub-metric" title={pos.entry_time || ''}>
                                    {formatCompactTs(pos.entry_time || '09:20 IST', pos)}
                                  </span>
                                </div>
                              </td>
                              <td className="right-align mono">
                                <div className="cell-metric-pair">
                                  <span className="cell-primary font-bold">₹{effectivePx.toFixed(2)}</span>
                                  <span
                                    className="sub-metric"
                                    title={pos.exit_reason ? `${pos.exit_reason}${pos.exit_time ? ` · ${pos.exit_time}` : ''}` : (pos.exit_time || '')}
                                  >
                                    {isClosed
                                      ? (Math.abs(realizedVal) < 0.005 && Math.abs(effectivePx - Number(pos.entry_price || 0)) < 0.005
                                          ? `No Exit Tick · ${formatExitReason(pos.exit_reason) || formatCompactTs(pos.exit_time || '15:15', pos)}`
                                          : `Exit ${formatCompactTs(pos.exit_time || '15:15', pos)}`)
                                      : 'Live Tick'}
                                  </span>
                                </div>
                              </td>
                              <td className="right-align mono">
                                {isClosed ? (
                                  <span className="paper-pnl-na" title="Settled into Realized P&L">
                                    —
                                  </span>
                                ) : (
                                  <div className={`cell-metric-pair paper-pnl-cell ${getPnlTone(unrealizedVal)}`}>
                                    <span className="paper-pnl-amt">{formatSignedInr(unrealizedVal)}</span>
                                    <span className="paper-pnl-pct">
                                      ({pnlPctVal > 0 ? '+' : ''}{pnlPctVal.toFixed(2)}%)
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="right-align mono">
                                {!isClosed ? (
                                  <span className="paper-pnl-na" title="Open contract — live in Unrealized MTM">
                                    —
                                  </span>
                                ) : (
                                  <div className={`cell-metric-pair paper-pnl-cell ${getPnlTone(realizedVal)}`}>
                                    <span className="paper-pnl-amt">{formatSignedInr(realizedVal)}</span>
                                    <span className="paper-pnl-pct">
                                      ({pnlPctVal > 0 ? '+' : ''}{pnlPctVal.toFixed(2)}%)
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td>
                                {isClosed ? (
                                  <div className="paper-status-stack" title={pos.exit_time || ''}>
                                    <span className="paper-status-pill is-closed">CLOSED</span>
                                    <span className="paper-status-time sub-metric">
                                      {formatExitReason(pos.exit_reason) || 'Settled'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="paper-status-pill is-open">
                                    <CheckCircle2 size={10} /> OPEN
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="paper-totals-row">
                          <td colSpan={4}>
                            <span className="paper-totals-label">
                              Filtered Totals ({sortedPaperPositions.length}{' '}
                              {sortedPaperPositions.length === 1 ? 'contract' : 'contracts'})
                            </span>
                          </td>
                          <td className="right-align mono">
                            <div className="cell-metric-pair">
                              <span className="cell-primary font-bold">{filteredPaperTotals.lots} lots</span>
                              <span className="sub-metric">{filteredPaperTotals.qty.toLocaleString('en-IN')} sh</span>
                            </div>
                          </td>
                          <td colSpan={2} className="right-align mono">
                            <div className="cell-metric-pair">
                              <span className="sub-metric">Notional Deployed</span>
                              <span className="cell-primary font-bold">
                                ₹{Math.round(filteredPaperTotals.invested).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </td>
                          <td className="right-align mono">
                            <span className={`paper-total-pnl ${getPnlTone(filteredPaperTotals.unrealized)}`}>
                              {formatSignedInr(filteredPaperTotals.unrealized)}
                            </span>
                          </td>
                          <td className="right-align mono">
                            <span className={`paper-total-pnl ${getPnlTone(filteredPaperTotals.realized)}`}>
                              {formatSignedInr(filteredPaperTotals.realized)}
                            </span>
                          </td>
                          <td className="mono">
                            <span className={`paper-total-net ${getPnlTone(filteredPaperTotals.net)}`}>
                              Net {formatSignedInr(filteredPaperTotals.net)}
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Responsive Mobile Card Ledger (<= 768px) */}
                <div className={`paper-mobile-cards-view density-${paperDensity}`}>
                  <div className={`paper-mobile-cards-list density-${paperDensity}`}>
                    {paperPositionsPagination.paginatedItems.map((pos: any, idx: number) => {
                      const rowId = pos.position_id || `paper-mob-${idx}`;
                      const isClosed = pos.status === 'CLOSED';
                      const primaryPnl = isClosed ? getRowRealized(pos) : getRowUnrealized(pos);
                      const mobPnlPct = Number(pos.pnl_pct || 0);
                      const isExpanded = expandedMobilePaperId === rowId;
                      const matchedAcc = accountLookup.get(pos.account_id) || accountLookup.get(pos.label);
                      const effectivePx = isClosed
                        ? Number(pos.exit_price ?? pos.current_price ?? 0)
                        : Number(pos.current_price ?? 0);

                      return (
                        <div
                          key={rowId}
                          className={`paper-mobile-card density-${paperDensity} ${isExpanded ? 'is-expanded' : ''}`}
                          onClick={() => setExpandedMobilePaperId(prev => (prev === rowId ? null : rowId))}
                          role="button"
                          tabIndex={0}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setExpandedMobilePaperId(prev => (prev === rowId ? null : rowId));
                            }
                          }}
                          aria-expanded={isExpanded}
                        >
                          <div className="paper-mobile-card-main">
                            <div className="paper-mobile-card-left">
                              <div className="paper-mobile-title-line">
                                <span className="paper-mobile-symbol mono">{pos.symbol}</span>
                                <span className={`badge ${pos.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '9.5px' }}>
                                  {pos.tx_type}
                                </span>
                                <span className={`paper-mobile-status-dot ${isClosed ? 'is-closed' : 'is-open'}`}>
                                  {isClosed ? 'CLOSED' : 'OPEN'}
                                </span>
                              </div>
                              <div className="paper-mobile-sub-line">
                                <AccountAvatar
                                  account={matchedAcc}
                                  label={pos.label || pos.account_id}
                                  broker={pos.broker}
                                  size={16}
                                />
                                <span className="paper-mobile-acct">{pos.label || pos.account_id}</span>
                                <span className="paper-mobile-dot">·</span>
                                <span className="mono">{pos.qty} sh</span>
                                <span className="paper-mobile-dot">·</span>
                                <span className="mono">
                                  ₹{Number(pos.entry_price || 0).toFixed(1)} → ₹{effectivePx.toFixed(1)}
                                </span>
                              </div>
                            </div>

                            <div className="paper-mobile-card-right">
                              <span className="paper-mobile-pnl-kind">
                                {isClosed ? 'Realized P&L' : 'Unrealized MTM'}
                              </span>
                              <span className={`paper-mobile-pnl-val mono ${getPnlTone(primaryPnl)}`}>
                                {formatSignedInr(primaryPnl)}
                              </span>
                              <span className={`paper-mobile-pnl-pct mono ${getPnlTone(primaryPnl)}`}>
                                {mobPnlPct > 0 ? '+' : ''}{mobPnlPct.toFixed(2)}%
                              </span>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="paper-mobile-card-details">
                              <div className="paper-mobile-detail-item">
                                <span>Strategy</span>
                                <strong>{pos.strategy_name} ({pos.strategy_code})</strong>
                              </div>
                              <div className="paper-mobile-detail-item">
                                <span>Entry / Exit</span>
                                <strong className="mono">
                                  {formatCompactTs(pos.entry_time || '09:20', pos)}{' '}
                                  {isClosed ? `→ ${formatCompactTs(pos.exit_time || '15:15', pos)}` : '(Open)'}
                                </strong>
                              </div>
                              <div className="paper-mobile-detail-item">
                                <span>Lots / Index</span>
                                <strong className="mono">{pos.lots} lots · {pos.index}</strong>
                              </div>
                              <div className="paper-mobile-detail-item">
                                <span>Unrealized / Realized</span>
                                <strong className="mono">
                                  {isClosed ? `— / ${formatSignedInr(primaryPnl)}` : `${formatSignedInr(primaryPnl)} / —`}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {sortedPaperPositions.length > 0 && (
                  <TablePagination
                    currentPage={paperPositionsPagination.currentPage}
                    totalItems={paperPositionsPagination.totalItems}
                    pageSize={paperPositionsPagination.pageSize}
                    onPageChange={paperPositionsPagination.setCurrentPage}
                    onPageSizeChange={paperPositionsPagination.setPageSize}
                    pageSizeOptions={[10, 25, 50, 100]}
                  />
                )}
              </>
            )}
          </div>
        ) : loadingPaperPositions && !paperPositionsData ? (
          <div className="paper-empty-blotter">
            <div className="paper-empty-icon-wrap">
              <RefreshCw size={22} className="spin" />
            </div>
            <h4 className="paper-empty-title">Loading Paper Trading Blotter…</h4>
            <p className="paper-empty-desc">
              Syncing active simulated positions and MTM from the 12-Algo Paper Engine.
            </p>
          </div>
        ) : (
          <div className="paper-empty-blotter">
            <div className="paper-empty-icon-wrap">
              <Activity size={24} />
            </div>
            <h4 className="paper-empty-title">No Active Paper Contracts</h4>
            <p className="paper-empty-desc">
              The 12-Algo Paper Simulation engine places synthetic trades across index options at 09:20 IST daily when armed. You can trigger an immediate test simulation or customize capital sizing and deploy now.
            </p>
            <div className="paper-empty-actions">
              <button
                type="button"
                className="btn-paper-primary"
                onClick={() => handleOpenPreFlight()}
              >
                <Shield size={14} />
                <span>Deploy Paper Simulation</span>
              </button>
              <button
                type="button"
                className="btn-paper-secondary"
                onClick={handleTriggerNow}
                disabled={isTriggeringNow}
              >
                <Play size={13} />
                <span>{isTriggeringNow ? 'Firing Orders...' : 'Test Trigger 09:20 Entry Now'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="paper-monitor-note">
          <Shield size={12} className="text-cyan flex-shrink-0" />
          <span>
            Paper trades execute synthetically without exchange margin locks. All executed paper orders are also recorded into the session ledger and visible in the <strong>Execution Terminal (/trading) Order Blotter</strong>.
          </span>
        </div>
      </div>
    );
  };

  if (!config || !slipData) {
    return (
      <div className={`algo-marketplace-container ${embedded ? 'embedded-mode' : ''}`}>
        <div className="algo-empty-state" style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          {catalogStatus === 'error'
            ? 'Algo portfolio catalog is currently unavailable from the backend.'
            : 'Loading algo portfolio catalog...'}
        </div>
      </div>
    );
  }

  return (
    <div className={`algo-marketplace-container ${embedded ? 'embedded-mode' : ''}`}>
      {/* ── Institutional Hero Header (Standalone Only) ────────────────────────── */}
      {!embedded && (
        <div className="algo-hero-banner">
          <div className="algo-hero-content">
            <div className="algo-hero-tags">
              <span className="algo-badge-primary">
                <Shield size={12} /> INSTITUTIONAL QUANT SUITE
              </span>
              <span className="algo-badge-secondary mono">
                12 STRATEGIES &bull; 34-MONTH AUDITED BACKTEST
              </span>
              <span className="algo-badge-accent mono">
                JAN 2024 - OCT 2026
              </span>
            </div>

            <h1 className="algo-hero-title">
              12 Index Option Algos &amp; Allocation Engine
            </h1>
            <p className="algo-hero-desc">
              Engineered exclusively on Nifty and Sensex weekly index options. Pure intraday execution with daily margin recycling.
              Run all 12 as a synchronized institutional book, or inspect and deploy individual strategy alphas.
            </p>

            <div className="algo-hero-stat-row">
              <div className="algo-hero-stat-card">
                <span className="stat-label">HEADLINE R/MDD</span>
                <span className="stat-value mono text-cyan">19.0 R/MDD</span>
                <span className="stat-sub">Return / Max Drawdown ratio</span>
              </div>
              <div className="algo-hero-stat-card">
                <span className="stat-label">WIN RATE &amp; ASYMMETRY</span>
                <span className="stat-value mono text-emerald">53.5%</span>
                <span className="stat-sub">2.63 : 1 Reward / Risk ratio</span>
              </div>
              <div className="algo-hero-stat-card">
                <span className="stat-label">CAPITAL EFFICIENCY</span>
                <span className="stat-value mono text-amber">~3.3x</span>
                <span className="stat-sub">Daily margin reuse across Mon-Fri</span>
              </div>
              <div className="algo-hero-stat-card">
                <span className="stat-label">PROFITABLE MONTHS</span>
                <span className="stat-value mono text-purple">30 / 34</span>
                <span className="stat-sub">88.2% positive monthly sessions</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Subnav Section Switcher & Protocol Access ── */}
      <div className="algo-section-tabs-wrapper">
        <div className="algo-section-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'engine'}
            className={`algo-tab-btn ${activeSection === 'engine' ? 'active' : ''}`}
            onClick={() => switchAlgoSection('engine')}
          >
            <Sliders size={15} />
            <span>Allocation Engine</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'allocation'}
            className={`algo-tab-btn ${activeSection === 'allocation' ? 'active' : ''}`}
            onClick={() => switchAlgoSection('allocation')}
          >
            <Layers size={15} />
            <span>Margin &amp; Sizing</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'blotter'}
            className={`algo-tab-btn ${activeSection === 'blotter' ? 'active' : ''}`}
            onClick={() => switchAlgoSection('blotter')}
          >
            <Activity size={15} />
            <span>Paper Blotter &amp; MTM</span>
            {paperPositionsData?.positions && paperPositionsData.positions.length > 0 ? (
              <span className="blotter-active-count-badge">
                {paperPositionsData.open_count > 0
                  ? `${paperPositionsData.open_count} Open`
                  : `${paperPositionsData.positions.length} Logged`}
              </span>
            ) : (
              <span className="blotter-active-count-badge idle">
                0 Active
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'strategies'}
            className={`algo-tab-btn ${activeSection === 'strategies' ? 'active' : ''}`}
            onClick={() => switchAlgoSection('strategies')}
          >
            <Layers size={15} />
            <span>12 Strategies Directory</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'correlation'}
            className={`algo-tab-btn ${activeSection === 'correlation' ? 'active' : ''}`}
            onClick={() => switchAlgoSection('correlation')}
          >
            <Crosshair size={15} />
            <span>Correlation Matrix</span>
          </button>
        </div>

        <button
          type="button"
          className="algo-protocol-trigger-btn"
          onClick={() => setIsProtocolModalOpen(true)}
          title="Open Institutional Execution & Pre-Deployment Protocol"
        >
          <ShieldCheck size={14} className="text-cyan" />
          <span>Execution Protocol</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── SECTION 1: ALLOCATION ENGINE ────────────────────── */}
      {/* ══════════════════════════════════════════════════════ */}
      {activeSection === 'engine' && (
        <div className="algo-engine-layout anim-fade-in">
          {/* Imported Backtest Prefill Callout if sent from Backtest Studio */}
          {backtestPrefill && (
            <div className="algo-backtest-import-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <CheckCircle2 size={15} color="var(--profit-green)" />
                <span className="mono" style={{ fontSize: '12px' }}>
                  Backtest Strategy Staged: <strong>{backtestPrefill.symbol}</strong> ({String(backtestPrefill.strategy_type || '').toUpperCase()})
                  {' · '}SL: <strong>{backtestPrefill.stop_loss_pct ?? 'Off'}%</strong>
                  {' · '}TP: <strong>{backtestPrefill.target_pct ?? 'Off'}%</strong>
                  {backtestPrefill.trailing_stop_pct ? ` · Trail: ${backtestPrefill.trailing_stop_pct}%` : ''}
                  {backtestPrefill.breakeven_trigger_pct ? ` · BE: ${backtestPrefill.breakeven_trigger_pct}%` : ''}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ fontSize: '11px', padding: '4px 10px' }}
                  onClick={() => handleOpenPreFlight()}
                >
                  Open Pre-Flight Gatekeeper
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBacktestPrefill(null);
                    localStorage.removeItem('multitrader_algo_prefill');
                  }}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  aria-label="Dismiss staged backtest banner"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* AI Strategy Draft Assistant (Plain-English Prompt -> Config & Guardrails Diff) */}
          <AlgoAiDraftStrip
            currentCapital={selectedCapital}
            currentStyle={selectedStyle}
            currentSlippage={slippage}
            currentRotationMode={rotationMode}
            currentGuards={riskGuards}
            onApplyDraft={(d) => {
              const allowedTiers = CAPITAL_TIERS.map((t) => t.value);
              if (allowedTiers.includes(d.capital)) setSelectedCapital(d.capital);
              setSelectedStyle(d.style);
              setSlippage(d.slippage);
              setRotationMode(d.rotation_mode);
              setRiskGuards((prev) => ({ ...prev, ...d.risk_guards }));
            }}
            onOpenInBacktest={(prefill) => {
              localStorage.setItem('multitrader_backtest_draft', JSON.stringify(prefill));
              navigate('/lab/backtest');
            }}
          />

          {/* Controls Bar */}
          <div className="algo-engine-controls-card">
            <div className="algo-control-group">
              <div className="algo-control-header">
                <span className="algo-control-label">CAPITAL ALLOCATION</span>
                <span className="algo-control-value mono">{formatFullInr(selectedCapital)}</span>
              </div>
              <div className="algo-preset-pills">
                {CAPITAL_TIERS.map(tier => (
                  <button
                    key={tier.value}
                    type="button"
                    className={`algo-pill-btn ${selectedCapital === tier.value ? 'active' : ''}`}
                    onClick={() => setSelectedCapital(tier.value)}
                  >
                    Rs {tier.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="algo-control-group">
              <div className="algo-control-header">
                <span className="algo-control-label">RISK POSTURE</span>
                <span className="algo-control-sub mono">
                  {RISK_STYLES.find(r => r.id === selectedStyle)?.dd}
                </span>
              </div>
              <div className="algo-style-segmented">
                {RISK_STYLES.map(style => (
                  <button
                    key={style.id}
                    type="button"
                    className={`algo-style-btn ${selectedStyle === style.id ? 'active' : ''}`}
                    onClick={() => setSelectedStyle(style.id as 'Defensive' | 'Conservative' | 'Balanced')}
                  >
                    <span className="style-title">{style.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="algo-control-group">
              <div className="algo-control-header">
                <span className="algo-control-label">EXECUTION SLIPPAGE MODEL</span>
                <span className="algo-control-sub mono">
                  {slippage === '0%' ? 'Raw Backtest' : '+1% execution buffer per leg'}
                </span>
              </div>
              <div className="algo-slip-toggle">
                <button
                  type="button"
                  className={`algo-pill-btn ${slippage === '0%' ? 'active' : ''}`}
                  onClick={() => setSlippage('0%')}
                >
                  0% Raw
                </button>
                <button
                  type="button"
                  className={`algo-pill-btn ${slippage === '1%' ? 'active' : ''}`}
                  onClick={() => setSlippage('1%')}
                >
                  1% Slippage
                </button>
              </div>
            </div>
          </div>

          {/* KPI Dashboard */}
          <div className="algo-kpi-grid">
            <div className="algo-kpi-card">
              <span className="kpi-label">TOTAL PROFIT (34 MO)</span>
              <span className="kpi-value mono text-emerald">{formatInr(slipData.overallProfit)}</span>
              <span className="kpi-sub mono text-muted">
                {((slipData.overallProfit / selectedCapital) * 100).toFixed(0)}% on capital base
              </span>
            </div>

            <div className="algo-kpi-card">
              <span className="kpi-label">MAX DRAWDOWN</span>
              <span className="kpi-value mono text-rose">{formatInr(slipData.maxDD)}</span>
              <span className="kpi-sub mono text-muted">
                {slipData.ddPctOfCapital.toFixed(1)}% of total capital
              </span>
            </div>

            <div className="algo-kpi-card">
              <span className="kpi-label">R / MDD (RETURN : MAX DD)</span>
              <span className="kpi-value mono text-cyan">{slipData.rmddAvgYears.toFixed(1)} R/MDD</span>
              <span className="kpi-sub mono text-muted">
                Worst year: {slipData.rmddWorstYear.toFixed(1)}x
              </span>
            </div>

            <div className="algo-kpi-card relative">
              <div className="flex items-center justify-between">
                <span className="kpi-label">PEAK DAY USAGE</span>
                <button 
                  type="button" 
                  className="info-icon-btn" 
                  onClick={() => setShowPeakInfo(!showPeakInfo)}
                  aria-label="Peak capital explanation"
                >
                  <Info size={13} />
                </button>
              </div>
              <span className="kpi-value mono text-amber">{config.peakPctOfCapital}%</span>
              <span className="kpi-sub mono text-muted">
                {formatInr(config.peakCapital)} deployed on {config.peakDay}
              </span>

              {showPeakInfo && (
                <div className="algo-tooltip-popover">
                  <div className="popover-header">
                    <span>Peak Capital Deployment</span>
                    <button type="button" onClick={() => setShowPeakInfo(false)}><X size={12} /></button>
                  </div>
                  <p>
                    Because all 12 strategies close before market close, capital deployed on Monday is freed for Tuesday.
                    Your real requirement is only the busiest single day ({config.peakDay}), leaving the remaining {100 - config.peakPctOfCapital}%
                    as a safe cash cushion to absorb drawdowns.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Primary Pre-Flight Deploy & Quick Analytics Bar (No Long Scroll Required) */}
          <div className="algo-bento-card" style={{ padding: '16px 20px' }}>
            <div className="algo-card-header" style={{ marginBottom: 0 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                  <h3 className="algo-card-title" style={{ margin: 0 }}>
                    Deployment Readiness &bull; {formatFullInr(selectedCapital)} ({selectedStyle})
                  </h3>
                  <span className={`scope-pill-tag ${scope === 'consolidated' ? 'consolidated' : 'individual'}`}>
                    {scope === 'consolidated' ? (
                      <>
                        <Users size={11} />
                        <span>Family Consolidated Scope</span>
                      </>
                    ) : (
                      <>
                        <Shield size={11} />
                        <span>Single Vault: {activeAccount?.label || selectedAccountId}</span>
                      </>
                    )}
                  </span>
                  <SectionHelpButton guideKey="labAlgos" title="12-Algo Execution Engine Guide" />
                </div>
                <p className="algo-card-desc">
                  Peak margin <strong className="mono">{formatFullInr(config.peakCapital)}</strong> ({config.peakPctOfCapital}% on {config.peakDay}) &bull;{' '}
                  Efficiency <strong className="mono text-cyan">~{config.efficiency.toFixed(1)}x</strong> &bull;{' '}
                  <button
                    type="button"
                    onClick={() => switchAlgoSection('allocation')}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', cursor: 'pointer', fontWeight: 600, padding: 0 }}
                  >
                    View Margin Timeline &amp; Constituent Matrix &rarr;
                  </button>
                </p>
              </div>
              <button
                type="button"
                className={`algo-deploy-btn ${deployStatus === 'DEPLOYED' || schedulerStatus?.is_armed ? 'deployed' : ''}`}
                onClick={() => handleOpenPreFlight()}
                disabled={deployStatus === 'DEPLOYING'}
                title={deployStatus === 'DEPLOYING' ? 'Broker pre-flight arming is in progress' : undefined}
              >
                {deployStatus === 'DEPLOYING' ? (
                  <span>Arming Broker Gateway...</span>
                ) : schedulerStatus?.is_armed ? (
                  <>
                    <Shield size={14} />
                    <span>
                      Portfolio Armed ({schedulerStatus.deployment?.execution_mode || 'PAPER'}) &bull; {schedulerStatus.deployment?.broker_target && schedulerStatus.deployment?.broker_target !== 'ALL_VAULTS' ? 'Single Vault' : 'Family'}
                    </span>
                  </>
                ) : (
                  <>
                    <Shield size={14} />
                    <span>
                      {scope === 'individual'
                        ? `Deploy to ${activeAccount?.label || 'Single Vault'}`
                        : 'Deploy Portfolio to Family Vaults'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Active Scheduler Daemon Monitoring Banner */}
          {renderSchedulerBanner()}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── SECTION 1B: MARGIN RECYCLING, MONTHLY P&L & SIZING ── */}
      {/* ══════════════════════════════════════════════════════ */}
      {activeSection === 'allocation' && (
        <div className="algo-engine-layout anim-fade-in">
          {/* Daily Margin Recycling & Efficiency Visualizer */}
          <div className="algo-bento-card">
            <div className="algo-card-header">
              <div>
                <h3 className="algo-card-title">Daily Margin Recycling &amp; Capital Efficiency</h3>
                <p className="algo-card-desc">
                  Sum of all 12 standalone margins is <strong className="mono">{formatFullInr(config.sumAllMargins)}</strong>.
                  With daily turnover, you only need <strong className="mono">{formatFullInr(config.peakCapital)}</strong> on peak day -
                  achieving <strong className="mono text-cyan">~{config.efficiency.toFixed(2)}x capital efficiency</strong>.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div className="algo-efficiency-badge mono">
                  ~{config.efficiency.toFixed(1)}x Efficiency
                </div>
                <SectionHelpButton guideKey="labAlgosAllocation" title="Margin Recycling & Allocation Guide" />
              </div>
            </div>

            <DailyMarginStackedTimeline
              dailySplit={config.dailySplit}
              peakCapital={config.peakCapital}
              peakDay={config.peakDay}
              strategies={slipData.strategies}
              strategyCards={algoData.strategyCards}
              formatInr={formatInr}
              formatFullInr={formatFullInr}
            />

            <div className="algo-day-grid">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(day => {
                const dayMargin = config.dailySplit[day] || 0;
                const isPeak = day === config.peakDay;
                const pctOfPeak = config.peakCapital > 0 ? (dayMargin / config.peakCapital) * 100 : 0;
                return (
                  <div key={day} className={`algo-day-col ${isPeak ? 'peak-col' : ''}`}>
                    <div className="day-header">
                      <span className="day-name">{day}</span>
                      {isPeak && <span className="peak-tag">PEAK DAY</span>}
                    </div>
                    <div className="day-progress-bar-bg">
                      <div className="day-progress-bar-fill" style={{ height: `${pctOfPeak}%` }} />
                    </div>
                    <div className="day-footer mono">
                      <span className="day-margin">{formatInr(dayMargin)}</span>
                      <span className="day-strats">
                        {day === 'Mon' && '1 Algo (IA-1)'}
                        {day === 'Tue' && '4 Algos (IA-3, 4, 6, 12)'}
                        {day === 'Wed' && '2 Algos (IA-7, 8)'}
                        {day === 'Thu' && '1 Algo (IA-5)'}
                        {day === 'Fri' && '4 Algos (IA-2, 9, 10, 11)'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Month by Month P&L Heatmap */}
          <div className="algo-bento-card">
            <div className="algo-card-header">
              <div>
                <h3 className="algo-card-title">Monthly P&amp;L Performance Heatmap</h3>
                <p className="algo-card-desc">
                  Net of all exchange taxes, STT, and brokerage charges. 30 profitable months out of 34 total backtested sessions.
                </p>
              </div>
              <div className="algo-month-legend">
                <span className="legend-item"><span className="legend-box green" /> Positive Month</span>
                <span className="legend-item"><span className="legend-box red" /> Drawdown Month</span>
              </div>
            </div>

            <div className="algo-table-responsive">
              <table className="algo-matrix-table">
                <thead>
                  <tr>
                    <th>YEAR</th>
                    {MONTH_NAMES.map(m => <th key={m}>{m}</th>)}
                    <th>TOTAL</th>
                    <th>MAX DD</th>
                    <th>R/MDD</th>
                  </tr>
                </thead>
                <tbody>
                  {['2024', '2025', '2026'].map(year => {
                    const row = slipData.monthly[year] || [];
                    const yearStat = slipData.years[year];
                    return (
                      <tr key={year}>
                        <td className="year-cell mono">{year}</td>
                        {row.map((val, idx) => {
                          if (val === null || val === undefined) {
                            return <td key={idx} className="empty-cell mono">-</td>;
                          }
                          const isPos = val >= 0;
                          return (
                            <td key={idx} className={`pnl-cell mono ${isPos ? 'pos' : 'neg'}`}>
                              {formatInr(val)}
                            </td>
                          );
                        })}
                        <td className="total-cell mono text-cyan">
                          {yearStat ? formatInr(yearStat.total) : '-'}
                        </td>
                        <td className="dd-cell mono text-rose">
                          {yearStat ? formatInr(yearStat.maxDD) : '-'}
                        </td>
                        <td className="rmdd-cell mono text-emerald font-bold">
                          {yearStat ? `${yearStat.rmdd.toFixed(1)}x` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

      {/* Constituent Strategy Sizing Table for Active Tier */}
          <div className="algo-bento-card">
            <div className="algo-card-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                  <h3 className="algo-card-title" style={{ margin: 0 }}>
                    Constituent Sizing for {formatFullInr(selectedCapital)} ({selectedStyle})
                  </h3>
                  <span className={`scope-pill-tag ${scope === 'consolidated' ? 'consolidated' : 'individual'}`}>
                    {scope === 'consolidated' ? (
                      <>
                        <Users size={11} />
                        <span>Family Consolidated Scope</span>
                      </>
                    ) : (
                      <>
                        <Shield size={11} />
                        <span>Single Vault: {activeAccount?.label || selectedAccountId}</span>
                      </>
                    )}
                  </span>
                  <SectionHelpButton guideKey="labAlgos" title="12-Algo Execution Engine Guide" />
                </div>
                <p className="algo-card-desc">
                  Active lot sizing, total profit contribution, and standalone max drawdown under current allocation.
                </p>
              </div>
              <button
                type="button"
                className={`algo-deploy-btn ${deployStatus === 'DEPLOYED' || schedulerStatus?.is_armed ? 'deployed' : ''}`}
                onClick={() => handleOpenPreFlight()}
                disabled={deployStatus === 'DEPLOYING'}
                title={deployStatus === 'DEPLOYING' ? 'Broker pre-flight arming is in progress' : undefined}
              >
                {deployStatus === 'DEPLOYING' ? (
                  <span>Arming Broker Gateway...</span>
                ) : schedulerStatus?.is_armed ? (
                  <>
                    <Shield size={14} />
                    <span>
                      Portfolio Armed ({schedulerStatus.deployment?.execution_mode || 'PAPER'}) &bull; {schedulerStatus.deployment?.broker_target && schedulerStatus.deployment?.broker_target !== 'ALL_VAULTS' ? 'Single Vault' : 'Family'}
                    </span>
                  </>
                ) : (
                  <>
                    <Shield size={14} />
                    <span>
                      {scope === 'individual'
                        ? `Deploy to ${activeAccount?.label || 'Single Vault'}`
                        : 'Deploy Portfolio to Family Vaults'}
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="algo-table-responsive">
              <table className="algo-matrix-table">
                <thead>
                  <tr>
                    <th onClick={() => handleStrategySort('code')} className="sortable">
                      <div className="th-content">
                        <span>CODE</span>
                        {strategySortCol === 'code' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('name')} className="sortable">
                      <div className="th-content">
                        <span>STRATEGY NAME</span>
                        {strategySortCol === 'name' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('index')} className="sortable">
                      <div className="th-content">
                        <span>INDEX</span>
                        {strategySortCol === 'index' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('session')} className="sortable">
                      <div className="th-content">
                        <span>SESSION</span>
                        {strategySortCol === 'session' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('type')} className="sortable">
                      <div className="th-content">
                        <span>TYPE</span>
                        {strategySortCol === 'type' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('lots')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>LOTS</span>
                        {strategySortCol === 'lots' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('margin')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>MARGIN</span>
                        {strategySortCol === 'margin' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('winRate')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>WIN RATE</span>
                        {strategySortCol === 'winRate' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('rr')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>R : R</span>
                        {strategySortCol === 'rr' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('profit')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>PROFIT (34MO)</span>
                        {strategySortCol === 'profit' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                    <th onClick={() => handleStrategySort('maxDD')} className="sortable right-align">
                      <div className="th-content right-align">
                        <span>MAX DD</span>
                        {strategySortCol === 'maxDD' && <ArrowUpDown size={11} className="sort-icon-active" />}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {slipStrategiesPagination.paginatedItems.map(s => {
                    const card = algoData.strategyCards.find(c => c.code === s.code);
                    return (
                      <tr key={s.code} onClick={() => card && setSelectedStrategyModal(card)} className="clickable-row">
                        <td className="mono font-bold text-cyan">{s.code}</td>
                        <td className="font-semibold">{card?.name || s.code}</td>
                        <td>
                          <span className={`index-tag ${card?.index?.toLowerCase()}`}>
                            {card?.index}
                          </span>
                        </td>
                        <td className="mono">{card?.day} ({card?.dte} DTE)</td>
                        <td>
                          <span className={`type-tag ${card?.type?.includes('Spread') ? 'spread' : 'buying'}`}>
                            {card?.type}
                          </span>
                        </td>
                        <td className="mono font-bold">{s.lots} {s.lots === 1 ? 'lot' : 'lots'}</td>
                        <td className="mono">{formatInr((card?.marginPerLot || 0) * s.lots)}</td>
                        <td className="mono">{s.winRate.toFixed(1)}%</td>
                        <td className="mono">{s.rr.toFixed(2)}x</td>
                        <td className="mono text-emerald font-bold">{formatInr(s.profit)}</td>
                        <td className="mono text-rose">{formatInr(s.maxDD)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {sortedSlipStrategies.length > 0 && (
                <TablePagination
                  currentPage={slipStrategiesPagination.currentPage}
                  totalItems={slipStrategiesPagination.totalItems}
                  pageSize={slipStrategiesPagination.pageSize}
                  onPageChange={slipStrategiesPagination.setCurrentPage}
                  onPageSizeChange={slipStrategiesPagination.setPageSize}
                  pageSizeOptions={[15, 25, 50]}
                />
              )}
            </div>
          </div>

          {hrpAlloc?.strategies?.length > 0 && (
            <div className="algo-bento-card">
              <div className="algo-card-header">
                <div>
                  <h3 className="algo-card-title">Ledoit-Wolf HRP &amp; GARCH-Targeted Fractional Kelly</h3>
                  <p className="algo-card-desc">
                    Hierarchical Risk Parity clustered weights across IA-1..IA-12 paired with GJR-GARCH(1,1,1)-t volatility scaling
                    {hrpAlloc.garch_volatility?.next_day_annual_vol_pct ? ` (Forecast Vol: ${hrpAlloc.garch_volatility.next_day_annual_vol_pct}% · ${hrpAlloc.garch_volatility.regime || 'NORMAL'})` : ''}.
                  </p>
                </div>
                <span className="algo-efficiency-badge mono">
                  Div. Ratio {hrpAlloc.diversification_ratio ?? '—'}x
                </span>
              </div>
              <div className="algo-hrp-grid">
                {hrpAlloc.strategies.slice(0, 12).map((s: any) => (
                  <div key={s.code} className="algo-hrp-tile font-mono">
                    <div className="algo-hrp-top">
                      <strong>{s.code}</strong>
                      <span className="text-cyan">{s.hrp_weight_pct}%</span>
                    </div>
                    <div className="algo-hrp-name">{s.name}</div>
                    <div className="algo-hrp-sub">
                      <span>HRP: {formatFullInr(s.hrp_capital_inr)}</span>
                      <span>½-Kelly: {s.recommended_pct ?? 0}% (×{s.vol_scalar ?? 1})</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── SECTION 2: 12 STRATEGIES DIRECTORY ──────────────── */}
      {/* ══════════════════════════════════════════════════════ */}
      {activeSection === 'strategies' && (
        <div className="algo-strategies-layout anim-fade-in">
          {/* Filters Bar */}
          <div className="algo-filter-bar">
            <div className="filter-group">
              <span className="filter-label"><Filter size={12} /> Index:</span>
              <button
                type="button"
                className={`filter-btn ${filterIndex === 'ALL' ? 'active' : ''}`}
                onClick={() => setFilterIndex('ALL')}
              >
                All (12)
              </button>
              <button
                type="button"
                className={`filter-btn ${filterIndex === 'NIFTY' ? 'active' : ''}`}
                onClick={() => setFilterIndex('NIFTY')}
              >
                Nifty (8)
              </button>
              <button
                type="button"
                className={`filter-btn ${filterIndex === 'SENSEX' ? 'active' : ''}`}
                onClick={() => setFilterIndex('SENSEX')}
              >
                Sensex (4)
              </button>
            </div>

            <div className="filter-group">
              <span className="filter-label">Day:</span>
              {['ALL', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(day => (
                <button
                  key={day}
                  type="button"
                  className={`filter-btn ${filterDay === day ? 'active' : ''}`}
                  onClick={() => setFilterDay(day)}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="filter-group">
              <span className="filter-label">Structure:</span>
              <button
                type="button"
                className={`filter-btn ${filterType === 'ALL' ? 'active' : ''}`}
                onClick={() => setFilterType('ALL')}
              >
                All
              </button>
              <button
                type="button"
                className={`filter-btn ${filterType === 'BUY' ? 'active' : ''}`}
                onClick={() => setFilterType('BUY')}
              >
                Option Buying (8)
              </button>
              <button
                type="button"
                className={`filter-btn ${filterType === 'SPREAD' ? 'active' : ''}`}
                onClick={() => setFilterType('SPREAD')}
              >
                Option Spreads (4)
              </button>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <SectionHelpButton guideKey="labAlgosStrategies" label="12 Algos Guide" />
            </div>
          </div>

          {/* Cards Grid */}
          <div className="algo-cards-grid">
            {filteredStrategies.map(card => {
              const s0 = card.slip['0%'];
              const s1 = card.slip['1%'];
              const curSlip = slippage === '0%' ? s0 : s1;

              return (
                <div role="button" tabIndex={0} key={card.code} className="algo-strategy-card" onClick={() => setSelectedStrategyModal(card)} onKeyDown={onButtonKeyDown(() => setSelectedStrategyModal(card))}>
                  <div className="card-top-bar">
                    <div className="card-badge-cluster">
                      <span className="card-code mono">{card.code}</span>
                      <span className={`index-tag ${card.index.toLowerCase()}`}>{card.index}</span>
                      <span className="dte-tag mono">{card.day} &bull; {card.dte} DTE</span>
                    </div>
                    <span className={`dir-tag ${card.direction.toLowerCase()}`}>
                      {card.direction}
                    </span>
                  </div>

                  <h3 className="card-strat-name">{card.name}</h3>
                  <p className="card-tagline">{card.mindset}</p>

                  <div className="card-stats-matrix">
                    <div className="stat-tile">
                      <span className="st-label">WIN RATE</span>
                      <span className="st-val mono">{curSlip.card.winRate}</span>
                    </div>
                    <div className="stat-tile">
                      <span className="st-label">REWARD / RISK</span>
                      <span className="st-val mono">{curSlip.card.rr}</span>
                    </div>
                    <div className="stat-tile">
                      <span className="st-label">TRADES / YR</span>
                      <span className="st-val mono">{curSlip.card.tradesPerYear}</span>
                    </div>
                    <div className="stat-tile">
                      <span className="st-label">MARGIN / LOT</span>
                      <span className="st-val mono">{formatInr(card.marginPerLot)}</span>
                    </div>
                  </div>

                  <div className="card-pnl-strip">
                    <div className="pnl-left">
                      <span className="pnl-lbl">34-MO PROFIT (1 LOT)</span>
                      <span className="pnl-val mono text-emerald">{formatInr(curSlip.profitAt1Lot)}</span>
                    </div>
                    <div className="pnl-right">
                      <span className="pnl-lbl">MAX DD (1 LOT)</span>
                      <span className="pnl-val mono text-rose">{curSlip.card.maxDDat1Lot}</span>
                    </div>
                  </div>

                  <div className="card-action-bar">
                    <span className="type-tag-sub mono">{card.type}</span>
                    <button type="button" className="card-details-btn">
                      <span>Inspect Blueprint</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── SECTION 3: SAME-DAY CORRELATION MATRIX ──────────── */}
      {/* ══════════════════════════════════════════════════════ */}
      {activeSection === 'correlation' && (
        <div className="algo-correlation-layout anim-fade-in">
          <div className="algo-bento-card">
            <div className="algo-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h3 className="algo-card-title">Same-Day Correlation Matrix &amp; Non-Overlapping Risk</h3>
                <button
                  type="button"
                  className="algo-protocol-trigger-btn"
                  style={{ padding: '3px 8px', fontSize: '11px' }}
                  onClick={() => setIsCorrHelpOpen(true)}
                  title="View Correlation Principles & Drawdown Diversification Logic"
                >
                  <HelpCircle size={12} className="text-cyan" />
                  <span>Methodology</span>
                </button>
              </div>
              <div className="algo-corr-summary-pill mono">
                9 Pairs &bull; Avg +0.07 &bull; Target [-0.30, +0.30]
              </div>
            </div>

            <CorrelationHeatmapMatrix
              strategyCards={algoData.strategyCards}
              correlation={algoData.correlation}
            />

            {/* Groups */}
            <div className="algo-corr-groups-wrapper">
              {algoData.correlation.groups.map(group => (
                <div key={group.group} className="algo-corr-group-box">
                  <div className="corr-group-header">
                    <h4>{group.group}</h4>
                    <span className="corr-desc">{group.description}</span>
                  </div>

                  <div className="corr-pairs-list">
                    {group.pairs.map((p, idx) => {
                      const isHigh = Math.abs(p.r) > 0.3;
                      const isNeg = p.r < 0;
                      return (
                        <div key={idx} className="corr-pair-card">
                          <div className="pair-names">
                            <span className="mono font-bold text-cyan">{p.a} &bull; {p.nameA}</span>
                            <span className="pair-sep">vs</span>
                            <span className="mono font-bold text-purple">{p.b} &bull; {p.nameB}</span>
                          </div>
                          <div className="pair-meta-row">
                            <span className="pair-note">{p.note}</span>
                            <span className={`pair-val mono ${isNeg ? 'neg' : isHigh ? 'high' : 'normal'}`}>
                              {p.r >= 0 ? `+${p.r.toFixed(2)}` : p.r.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Standalone Strategies */}
            <div className="algo-standalone-section">
              <h4 className="standalone-title">Completely Independent Sessions (Zero Same-Day Pair Overlap)</h4>
              <div className="standalone-grid">
                {algoData.correlation.standalone.map(item => (
                  <div key={item.code} className="standalone-item">
                    <span className="mono font-bold text-cyan">{item.code}</span>
                    <span className="font-semibold">{item.name}</span>
                    <span className="text-muted text-xs">{item.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── SECTION 4: ACTIVE PAPER BLOTTER & MTM ───────────── */}
      {/* ══════════════════════════════════════════════════════ */}
      {activeSection === 'blotter' && (
        <div className="algo-blotter-layout anim-fade-in">
          {renderSchedulerBanner()}
          {renderPaperBlotter(true)}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════ */}
      {/* ── MODAL: STRATEGY BLUEPRINT INSPECTOR ─────────────── */}
      {/* ══════════════════════════════════════════════════════ */}
      {selectedStrategyModal && (
        <div role="presentation" className="algo-modal-backdrop" onClick={() => setSelectedStrategyModal(null)}>
          <div role="presentation" className="algo-modal-sheet" onClick={e => e.stopPropagation()}>
            <div className="algo-modal-header">
              <div className="modal-title-cluster">
                <span className="card-code mono">{selectedStrategyModal.code}</span>
                <span className={`index-tag ${selectedStrategyModal.index.toLowerCase()}`}>{selectedStrategyModal.index}</span>
                <span className="dte-tag mono">{selectedStrategyModal.day} &bull; {selectedStrategyModal.dte} DTE</span>
                <span className={`dir-tag ${selectedStrategyModal.direction.toLowerCase()}`}>{selectedStrategyModal.direction}</span>
              </div>
              <button 
                type="button" 
                className="modal-close-btn" 
                onClick={() => setSelectedStrategyModal(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="algo-modal-body">
              <h2 className="modal-strat-title">{selectedStrategyModal.name}</h2>
              <p className="modal-strat-mindset">{selectedStrategyModal.mindset}</p>

              {/* Stats Bar */}
              <div className="modal-stats-bar">
                <div className="modal-stat">
                  <span className="m-label">WIN RATE (0% / 1%)</span>
                  <span className="m-val mono">{selectedStrategyModal.slip['0%'].card.winRate} / {selectedStrategyModal.slip['1%'].card.winRate}</span>
                </div>
                <div className="modal-stat">
                  <span className="m-label">REWARD / RISK</span>
                  <span className="m-val mono">{selectedStrategyModal.slip['0%'].card.rr} / {selectedStrategyModal.slip['1%'].card.rr}</span>
                </div>
                <div className="modal-stat">
                  <span className="m-label">34-MO PROFIT (1 LOT)</span>
                  <span className="m-val mono text-emerald">{formatInr(selectedStrategyModal.slip['0%'].profitAt1Lot)}</span>
                </div>
                <div className="modal-stat">
                  <span className="m-label">MAX DD (1 LOT)</span>
                  <span className="m-val mono text-rose">{selectedStrategyModal.slip['0%'].card.maxDDat1Lot}</span>
                </div>
              </div>

              {/* When it works */}
              {selectedStrategyModal.when_it_works && (
                <div className="modal-regime-box">
                  <h4 className="regime-title">Market Regime Character &amp; Conditions</h4>
                  <div className="regime-cols">
                    <div className="regime-thrives">
                      <span className="r-head text-emerald"><TrendingUp size={14} /> Thrives in:</span>
                      <ul>
                        {selectedStrategyModal.when_it_works.thrives?.map((t, idx) => <li key={idx}>{t}</li>)}
                      </ul>
                    </div>
                    <div className="regime-quiet">
                      <span className="r-head text-amber"><AlertCircle size={14} /> Sits quiet in:</span>
                      <ul>
                        {selectedStrategyModal.when_it_works.quiet?.map((q, idx) => <li key={idx}>{q}</li>)}
                      </ul>
                    </div>
                  </div>
                  {selectedStrategyModal.when_it_works.note && (
                    <div className="regime-note">
                      <strong>Design Note:</strong> {selectedStrategyModal.when_it_works.note}
                    </div>
                  )}
                </div>
              )}

              {/* Pairing */}
              {selectedStrategyModal.pair && selectedStrategyModal.pair.partnerId && (
                <div className="modal-pair-box">
                  <div className="pair-header">
                    <h4 className="pair-title">Recommended Synergy Pair: {selectedStrategyModal.pair.pairLabel}</h4>
                    <span className="pair-boost-badge mono text-emerald font-bold">
                      {selectedStrategyModal.pair.pair_improvement} R/MDD
                    </span>
                  </div>
                  <p className="pair-explainer">
                    Solo R/MDD: <strong className="mono">{selectedStrategyModal.pair.solo_rmdd}</strong> &rarr; Paired R/MDD: <strong className="mono text-cyan">{selectedStrategyModal.pair.pair_rmdd}</strong>
                    &bull; Rescue rate: <strong className="mono text-emerald">{selectedStrategyModal.pair.rescue_pct}%</strong>
                  </p>
                  <ul className="pair-reasons">
                    {selectedStrategyModal.pair.why?.map((reason, idx) => <li key={idx}>{reason}</li>)}
                  </ul>
                </div>
              )}

              {/* Highlights */}
              {selectedStrategyModal.highlights && (
                <div className="modal-highlights-list">
                  {selectedStrategyModal.highlights.map((h, idx) => (
                    <div key={idx} className="highlight-item">
                      <div className="h-dot" />
                      <div>
                        <strong className="h-title">{h.title}:</strong>
                        <span className="h-text"> {h.text}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="algo-modal-footer">
              <button 
                type="button" 
                className="modal-action-btn secondary"
                onClick={() => setSelectedStrategyModal(null)}
              >
                Close Blueprint
              </button>
              <button 
                type="button" 
                className="modal-action-btn primary"
                onClick={() => {
                  setSelectedStrategyModal(null);
                  setActiveSection('engine');
                }}
              >
                <span>Allocate in Portfolio Engine</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pre-Flight Multi-Broker Confirmation Modal ──────────────── */}
      {showPreFlightModal && (
        <div role="presentation" className="algo-modal-backdrop" onClick={() => setShowPreFlightModal(false)}>
          <div role="presentation" className="algo-modal-sheet preflight-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="algo-modal-header">
              <div className="modal-title-cluster">
                <Shield size={18} className="text-cyan" />
                <div className="preflight-badge-cluster">
                  <span className="card-code mono">PRE-FLIGHT GATEWAY CHECK</span>
                  <span className="preflight-sec-badge">
                    <CheckCircle2 size={11} /> SEBI VEE &bull; STATIC IP COMPLIANT
                  </span>
                </div>
              </div>
              <button 
                type="button" 
                className="modal-close-btn"
                onClick={() => setShowPreFlightModal(false)}
                aria-label="Close Pre-flight Modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="algo-modal-body">
              <h2 className="modal-strat-title">
                Multi-Broker Pre-Flight Dispatch Confirmation
              </h2>
              <p className="modal-strat-mindset">
                Review automated 09:20 IST entry schedule and pro-rata lot distributions across connected family vaults before arming the portfolio.
              </p>

              {/* Execution Mode Toggle: Paper Trading vs Live Multi-Broker */}
              <div className="preflight-mode-container">
                <label className="preflight-strip-label">EXECUTION GATEWAY POSTURE</label>
                <div className="mode-toggle-grid">
                  <div
                    className={`mode-card paper ${executionMode === 'PAPER' ? 'active' : ''}`}
                    onClick={() => setExecutionMode('PAPER')}
                  >
                    <div className="mode-header">
                      <span className="mode-title">
                        <Radio size={14} className="text-cyan" />
                        Paper Trading Simulation
                      </span>
                      <span className="mode-tag">ZERO RISK</span>
                    </div>
                    <p className="mode-desc">
                      Live market tick feeds with synthetic order fill execution. Ideal for validating strategy sync without capital at risk.
                    </p>
                  </div>

                  <div
                    className={`mode-card live ${executionMode === 'LIVE' ? 'active' : ''}`}
                    onClick={() => {
                      setDeployError(null);
                      setExecutionMode('LIVE');
                    }}
                  >
                    <div className="mode-header">
                      <span className="mode-title">
                        <Zap size={14} className="text-amber" />
                        Live Multi-Broker Execution
                      </span>
                      <span className="mode-tag">REAL CAPITAL</span>
                    </div>
                    <p className="mode-desc">
                      Real orders dispatched via MultiBrokerOrchestrator to Zerodha / Upstox accounts at 09:20 IST with MPP Limit, Auto SL &amp; 15:15 IST square-off.
                    </p>
                  </div>
                </div>

                {/* Live Mode Warning & Checkbox */}
                {executionMode === 'LIVE' && (
                  <div className="live-warning-banner">
                    <div className="live-warning-row">
                      <AlertTriangle size={18} className="text-amber flex-shrink-0" />
                      <div>
                        <strong>Live Execution Warning:</strong> Real <strong>LIMIT (MPP {riskGuards.mpp_protection_pct}% collar)</strong> entries with automatic <strong>{riskGuards.stop_loss_pct}% Broker SL-Limit</strong> orders will submit at <strong>09:20:00 IST</strong> on ATM/spread strikes ({riskGuards.nifty_spread_width_pts} pt NIFTY / {riskGuards.sensex_spread_width_pts} pt SENSEX wings, hedge-first) and auto square-off at <strong>15:15:00 IST</strong>.
                      </div>
                    </div>
                    <label className="live-confirm-checkbox-label">
                      <input
                        type="checkbox"
                        checked={liveDisclaimerConfirmed}
                        onChange={(e) => setLiveDisclaimerConfirmed(e.target.checked)}
                      />
                      <span>I understand and authorize live order dispatch across connected family vaults</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Execution Summary Strip */}
              <div className="preflight-summary-strip">
                <div className="preflight-strip-item">
                  <span className="preflight-strip-label">Capital Tier</span>
                  <span className="preflight-strip-val mono text-cyan">{formatFullInr(selectedCapital)}</span>
                </div>
                <div className="preflight-strip-item">
                  <span className="preflight-strip-label">Risk Style</span>
                  <span className="preflight-strip-val">{selectedStyle}</span>
                </div>
                <div className="preflight-strip-item">
                  <span className="preflight-strip-label">Peak Margin Req</span>
                  <span className="preflight-strip-val mono text-amber">
                    {formatInr(preFlightData?.peakMargin || config.peakCapital)} ({config.peakPctOfCapital}%)
                  </span>
                </div>
                <div className="preflight-strip-item">
                  <span className="preflight-strip-label">Cash Cushion</span>
                  <span className="preflight-strip-val mono text-emerald">
                    {formatInr(preFlightData?.cashCushion || (selectedCapital - config.peakCapital))} ({100 - config.peakPctOfCapital}%)
                  </span>
                </div>
                <div className="preflight-strip-item">
                  <span className="preflight-strip-label">Scheduled Entry</span>
                  <span className="preflight-strip-val mono">09:20 IST</span>
                </div>
              </div>

              {/* Target Dispatch Destination */}
              <div style={{ marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="preflight-strip-label">DISPATCH ROUTING &bull; SELECT PORTFOLIO SCOPE:</span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn-secondary text-xs ${brokerTargetMode === 'ALL_VAULTS' ? 'active font-bold text-cyan' : ''}`}
                      onClick={() => handleSwitchTarget('ALL_VAULTS')}
                      style={{ padding: '4px 10px', fontSize: '11px', background: brokerTargetMode === 'ALL_VAULTS' ? 'rgba(14, 165, 233, 0.2)' : undefined, borderColor: brokerTargetMode === 'ALL_VAULTS' ? 'rgba(14, 165, 233, 0.5)' : undefined }}
                    >
                      <Users size={12} /> Consolidated Family (Pro-Rata)
                    </button>
                    {preFlightData?.accounts?.map((acc: any) => (
                      <button
                        key={acc.account_id}
                        type="button"
                        className={`btn-secondary text-xs ${brokerTargetMode === acc.account_id ? 'active font-bold text-amber' : ''}`}
                        onClick={() => handleSwitchTarget(acc.account_id)}
                        style={{ padding: '4px 10px', fontSize: '11px', background: brokerTargetMode === acc.account_id ? 'rgba(245, 158, 11, 0.2)' : undefined, borderColor: brokerTargetMode === acc.account_id ? 'rgba(245, 158, 11, 0.5)' : undefined }}
                      >
                        <Shield size={12} /> Single: {acc.label} ({acc.user_id})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Single Vault Callout if active */}
                {preFlightData?.isSingleVault && (
                  <div style={{ padding: '8px 12px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', fontSize: '11.5px', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Shield size={14} className="flex-shrink-0" />
                    <span>
                      <strong>Single Portfolio Mode:</strong> 100% of all strategy lots ({preFlightData.totalLots} lots) and capital ({formatFullInr(selectedCapital)}) will be routed exclusively to <strong>{preFlightData.targetAccountLabel}</strong>. Intraday margin and positions are isolated strictly to this account.
                    </span>
                  </div>
                )}
              </div>

              {/* Family Vault Distribution Matrix */}
              <div className="preflight-section-header">
                <span className="preflight-section-title">
                  <Users size={14} className="text-cyan" />
                  {preFlightData?.isSingleVault 
                    ? `Single Vault Allocation Matrix (${preFlightData.targetAccountLabel})` 
                    : 'Family Vault Pro-Rata Lot Distributions (Hamilton Apportionment)'}
                </span>
                <span className="text-muted text-xs mono">
                  {preFlightData?.isSingleVault ? '1 Target Account Active' : `${preFlightData?.accounts?.length || 4} Connected Vaults`}
                </span>
              </div>

              <div className="preflight-table-wrap">
                <table className="preflight-vault-table">
                  <thead>
                    <tr>
                      <th>VAULT / HOLDER</th>
                      <th>BROKER GATEWAY</th>
                      <th>WEIGHT</th>
                      <th>ALLOCATED CAPITAL</th>
                      <th>TOTAL LOTS</th>
                      <th>GATEWAY STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preFlightLoading ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '24px' }} className="mono text-muted">
                          Calculating exact pro-rata lot distributions...
                        </td>
                      </tr>
                    ) : (
                      preFlightData?.accounts?.map((acc: any) => (
                        <tr 
                          key={acc.account_id}
                          style={{
                            background: acc.is_target ? 'rgba(16, 185, 129, 0.08)' : undefined,
                            borderLeft: acc.is_target ? '3px solid #10b981' : undefined,
                            opacity: preFlightData?.isSingleVault && !acc.is_target ? 0.45 : 1
                          }}
                        >
                          <td>
                            <strong>{acc.label}</strong>
                            {acc.is_target && (
                              <span className="badge badge-success" style={{ marginLeft: '6px', fontSize: '9px' }}>
                                TARGET VAULT
                              </span>
                            )}
                          </td>
                          <td>
                            <span className={`broker-pill ${acc.broker?.toLowerCase()}`}>
                              {acc.broker} &bull; {acc.user_id}
                            </span>
                          </td>
                          <td className="mono text-cyan">
                            {(acc.weight * 100).toFixed(1)}%
                          </td>
                          <td className="mono font-semibold">
                            {formatFullInr(acc.allocated_capital)}
                          </td>
                          <td className="mono font-bold text-amber">
                            {acc.total_lots} lots
                          </td>
                          <td>
                            {preFlightData?.isSingleVault && !acc.is_target ? (
                              <span className="mono text-xs text-muted">Excluded</span>
                            ) : acc.is_authenticated === false ? (
                              <span className="preflight-sec-badge is-disconnected">
                                <AlertOctagon size={10} /> Disconnected
                              </span>
                            ) : acc.is_target ? (
                              <span className="preflight-sec-badge">
                                <CheckCircle2 size={10} /> 100% Target
                              </span>
                            ) : (
                              <span className="preflight-sec-badge">
                                <CheckCircle2 size={10} /> Active
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Toggle to see granular Strategy Lot Breakdown */}
              <div style={{ marginBottom: '16px' }}>
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => setShowStrategyMatrixBreakdown(!showStrategyMatrixBreakdown)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Layers size={12} />
                  <span>{showStrategyMatrixBreakdown ? 'Hide' : 'View'} Per-Strategy Lot Matrix (IA-1 to IA-12)</span>
                </button>

                {showStrategyMatrixBreakdown && preFlightData?.strategyMatrix && (
                  <div className="preflight-table-wrap" style={{ marginTop: '10px' }}>
                    <table className="preflight-vault-table">
                      <thead>
                        <tr>
                          <th>CODE</th>
                          <th>STRATEGY</th>
                          <th>INDEX</th>
                          <th>SESSION</th>
                          <th>TOTAL</th>
                          {preFlightData.accounts?.map((acc: any) => (
                            <th key={acc.account_id}>{acc.label} ({acc.user_id})</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preFlightData.strategyMatrix.map((sm: any) => (
                          <tr key={sm.code}>
                            <td className="mono font-bold text-cyan">{sm.code}</td>
                            <td>{sm.name}</td>
                            <td><span className={`index-tag ${sm.index?.toLowerCase()}`}>{sm.index}</span></td>
                            <td className="mono text-xs">{sm.day}</td>
                            <td className="mono font-bold">{sm.totalLots}</td>
                            {preFlightData.accounts?.map((acc: any) => (
                              <td key={acc.account_id} className="mono text-amber">
                                {sm.vaultSplit?.[acc.account_id] || 0}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Multi-Account Turn Rotation & Pre-Deploy Risk Guardrails */}
              <div className="preflight-guardrails-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <span className="preflight-strip-label">MULTI-ACCOUNT TURN ROTATION</span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {([
                      { id: 'PRO_RATA', label: 'Pro-Rata Family Split' },
                      { id: 'ROUND_ROBIN', label: 'Round-Robin Account Turns' },
                      { id: 'STAGGERED_FAMILY', label: 'Staggered Dispatch (+0.4s)' },
                    ] as const).map((rm) => (
                      <button
                        key={rm.id}
                        type="button"
                        className={`btn-secondary text-xs ${rotationMode === rm.id ? 'active font-bold text-cyan' : ''}`}
                        style={{
                          padding: '4px 10px',
                          fontSize: '11px',
                          background: rotationMode === rm.id ? 'rgba(14, 165, 233, 0.2)' : undefined,
                          borderColor: rotationMode === rm.id ? 'rgba(14, 165, 233, 0.5)' : undefined,
                        }}
                        onClick={() => setRotationMode(rm.id)}
                      >
                        {rm.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="preflight-guardrails-grid">
                  <div className="live-guard-field">
                    <label>DAILY LOSS CIRCUIT BREAKER (₹)</label>
                    <input
                      type="number"
                      value={riskGuards.daily_loss_limit_inr}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, daily_loss_limit_inr: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>MAX OPEN POSITIONS</label>
                    <input
                      type="number"
                      value={riskGuards.max_open_positions}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, max_open_positions: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>MAX ORDER SIZE (LOTS)</label>
                    <input
                      type="number"
                      value={riskGuards.max_order_size_lots}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, max_order_size_lots: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>ORDER RATE LIMIT (/MIN) &bull; WARMUP</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="number"
                        value={riskGuards.orders_per_min_limit}
                        onChange={(e) => setRiskGuards((g) => ({ ...g, orders_per_min_limit: Number(e.target.value) }))}
                        className="algo-guard-input mono"
                        style={{ width: '72px' }}
                      />
                      <span className="preflight-sec-badge mono" style={{ whiteSpace: 'nowrap' }}>
                        <CheckCircle2 size={10} /> 252/{riskGuards.warmup_bars_required} bars
                      </span>
                    </div>
                  </div>
                  <div className="live-guard-field">
                    <label>AUTO STOP-LOSS (%)</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="90"
                      value={riskGuards.stop_loss_pct}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, stop_loss_pct: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>MPP LIMIT COLLAR (%)</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      max="10"
                      value={riskGuards.mpp_protection_pct}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, mpp_protection_pct: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>NIFTY WING WIDTH (PTS)</label>
                    <input
                      type="number"
                      step="50"
                      min="50"
                      max="1000"
                      value={riskGuards.nifty_spread_width_pts}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, nifty_spread_width_pts: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                  <div className="live-guard-field">
                    <label>SENSEX WING WIDTH (PTS)</label>
                    <input
                      type="number"
                      step="100"
                      min="100"
                      max="2000"
                      value={riskGuards.sensex_spread_width_pts}
                      onChange={(e) => setRiskGuards((g) => ({ ...g, sensex_spread_width_pts: Number(e.target.value) }))}
                      className="algo-guard-input mono"
                    />
                  </div>
                </div>
              </div>

              {/* Gatekeeper Checklist */}
              <div className="gatekeeper-checklist">
                {executionMode === 'LIVE' ? (
                  loadingLivePreflight ? (
                    <div className="check-item">
                      <RefreshCw size={14} className="spin" />
                      <span>Verifying target vault tokens, NFO/BFO contract master, live spots &amp; free cash margins...</span>
                    </div>
                  ) : (livePreflightData?.checks || []).length > 0 ? (
                    (livePreflightData.checks as any[]).map((chk) => (
                      <div key={chk.key} className={`check-item ${chk.ok ? 'is-pass' : 'is-fail'}`}>
                        {chk.ok ? <Check size={14} /> : <AlertOctagon size={14} />}
                        <span>
                          <strong>{chk.label}:</strong>
                          <span className="preflight-check-detail">{chk.detail}</span>
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="check-item is-fail">
                      <AlertOctagon size={14} />
                      <span>Live readiness checks unavailable.</span>
                    </div>
                  )
                ) : (
                  <>
                    <div className="check-item">
                      <Check size={14} />
                      <span>Local Keyring: AES-256 GCM Hardware Isolated</span>
                    </div>
                    <div className="check-item">
                      <Check size={14} />
                      <span>Paper Engine: Zero-Capital Simulation Mode</span>
                    </div>
                    <div className="check-item">
                      <Check size={14} />
                      <span>Background Scheduler: 09:20 IST Entry &amp; 15:15 IST Exit Armed</span>
                    </div>
                  </>
                )}
              </div>

              {(deployError || (executionMode === 'LIVE' && livePreflightData && !livePreflightData.ready)) && (
                <div className="preflight-blocker-box" role="alert">
                  <AlertOctagon size={15} />
                  <div>
                    <strong>LIVE Fail-Closed Safety Gate Blocked Deployment:</strong>{' '}
                    {deployError || (livePreflightData?.blockers || []).join(' | ')}
                  </div>
                </div>
              )}
            </div>

            <div className="algo-modal-footer">
              <button 
                type="button" 
                className="modal-action-btn secondary"
                onClick={() => setShowPreFlightModal(false)}
              >
                Abort
              </button>
              <button 
                type="button" 
                className="modal-action-btn primary"
                onClick={handleAuthorizeDeployment}
                disabled={
                  deployStatus === 'DEPLOYING' ||
                  (executionMode === 'LIVE' && (
                    !liveDisclaimerConfirmed ||
                    loadingLivePreflight ||
                    !livePreflightData?.ready
                  ))
                }
              >
                {deployStatus === 'DEPLOYING' ? (
                  <span>Arming Gateway...</span>
                ) : executionMode === 'LIVE' ? (
                  <>
                    <Zap size={14} />
                    <span>
                      {brokerTargetMode !== 'ALL_VAULTS'
                        ? `Authorize Live Single-Vault (${preFlightData?.targetAccountLabel || 'Vault'} · 09:20 IST)`
                        : 'Authorize Live Multi-Broker Execution (09:20 IST)'}
                    </span>
                  </>
                ) : (
                  <>
                    <Shield size={14} />
                    <span>
                      {brokerTargetMode !== 'ALL_VAULTS'
                        ? `Arm Paper Single-Vault (${preFlightData?.targetAccountLabel || 'Vault'} · 09:20 IST)`
                        : 'Arm Paper Trading Engine (09:20 IST)'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Execution & Pre-Deployment Protocol Modal */}
      <SectionHelpModal
        isOpen={isProtocolModalOpen}
        onClose={() => setIsProtocolModalOpen(false)}
        content={SECTION_HELP_DATA.algoProtocol}
      />

      {/* Same-Day Correlation & Diversification Principles Modal */}
      <SectionHelpModal
        isOpen={isCorrHelpOpen}
        onClose={() => setIsCorrHelpOpen(false)}
        content={{
          title: 'Same-Day Correlation Matrix & Drawdown Diversification',
          badge: 'PORTFOLIO DIVERSIFICATION LOGIC',
          summary: 'Why this 12-strategy portfolio achieves a 19.0 R/MDD: Drawdowns do not align. Correlation is measured strictly on days where two strategies are both active in the market.',
          features: [
            'Same-Day Pairs Only: Correlation is only computed on days when both strategies actively trade.',
            'Target Range [-0.30 to +0.30]: Low correlation confirms non-overlapping exposure.',
            'Smooth Drawdown Curve: When one strategy experiences a pullback, its partner cushions performance.',
            '5 Standalone Models: IA-1, IA-5, IA-7, IA-8, and IA-12 operate with pure structural independence with 0 same-day overlap.'
          ],
          methodology: [
            {
              label: 'PAIR CORRELATION FORMULA',
              text: 'Pearson correlation coefficient r computed on joint daily PnL series for same-day pairs over the 34-month backtest.'
            },
            {
              label: 'STRUCTURAL INDEPENDENCE',
              text: 'Strategies on different trading days or different DTEs have zero margin overlap, allowing capital to be recycled with zero compounding risk.'
            }
          ],
          tips: [
            'Aim to deploy paired strategies together (e.g. IA-2 & IA-3 on Tuesday) to capture reciprocal drawdown dampening.',
            'Monitor the Correlation matrix whenever adding custom lot multipliers.'
          ]
        }}
      />
    </div>
  );
}
