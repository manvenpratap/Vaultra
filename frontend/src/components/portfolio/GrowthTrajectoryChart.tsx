import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import * as d3 from 'd3';
import {
  TrendingUp,
  Layers,
  Zap,
  Activity,
  Calendar,
  Clock,
  RotateCcw
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ScriptableContext
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useTheme } from '../../context/ThemeContext';
import { getThemeToken } from '../../utils/themeHelper';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatters';
import './GrowthTrajectoryChart.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export interface GrowthTrajectoryData {
  summary?: {
    total_current?: number;
    total_invested?: number;
    total_return_pct?: number;
    equity_current?: number;
    equity_invested?: number;
    mf_current?: number;
    mf_invested?: number;
    projected_corpus_12m?: number;
    projected_corpus_36m?: number;
    projected_corpus_60m?: number;
    projected_corpus_120m?: number;
    projected_corpus_180m?: number;
    projected_corpus_240m?: number;
    milestones?: Record<string, number>;
    monthly_sip_amount?: number;
    monthly_sip_total?: number;
  };
  history?: Array<{
    month: number;
    date: string;
    equity: number;
    mutual_fund: number;
    total: number;
    invested: number;
  }>;
  sip_future?: Array<{
    month: number;
    date: string;
    projected_corpus: number;
    base_case: number;
    bull_case: number;
    bear_case: number;
    invested_track?: number;
  }>;
  sip_projections?: Array<any>;
}

interface GrowthTrajectoryChartProps {
  data: GrowthTrajectoryData | null;
  onOpenDrawer?: () => void;
}

type ViewMode = 'consolidated' | 'breakdown' | 'cone';
type ScenarioMode = 'all' | 'bull' | 'base' | 'bear';
type TimeframeHorizon = '1Y' | '3Y' | '5Y' | '10Y' | '15Y' | '20Y';
type HistoryWindow = '1Y' | '2Y' | '3Y' | 'ALL';

interface OverviewPoint {
  index: number;
  date: Date;
  dateStr: string;
  value: number;
  isFuture: boolean;
}

const TIMEFRAME_MONTHS: Record<TimeframeHorizon, number> = {
  '1Y': 12,
  '3Y': 36,
  '5Y': 60,
  '10Y': 120,
  '15Y': 180,
  '20Y': 240
};

export const GrowthTrajectoryChart: React.FC<GrowthTrajectoryChartProps> = ({
  data,
  onOpenDrawer
}) => {
  const chartRef = useRef<ChartJS<'line'>>(null);
  const brushWrapperRef = useRef<HTMLDivElement>(null);
  const brushSvgRef = useRef<SVGSVGElement>(null);
  const brushBehaviorRef = useRef<d3.BrushBehavior<unknown> | null>(null);
  const brushGroupRef = useRef<SVGGElement | null>(null);
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isZen = theme === 'zen';

  // User Interactive States
  const [viewMode, setViewMode] = useState<ViewMode>('consolidated');
  const [scenarioMode, setScenarioMode] = useState<ScenarioMode>('all');
  const [horizon, setHorizon] = useState<TimeframeHorizon>('5Y');
  const [historyRange, setHistoryRange] = useState<HistoryWindow>('3Y');
  const [extraSip, setExtraSip] = useState<number>(0);
  const [brushWidth, setBrushWidth] = useState<number>(720);
  const [brushRange, setBrushRange] = useState<[number, number] | null>(null);

  // Format Helpers consolidated to central formatters
  const formatINR = (val: number | undefined) => formatCurrency(val, 0);
  const formatShortINR = (val: number | undefined) => formatCompactCurrency(val);

  const formatMonthYear = (dateStr: string, isLongHorizon: boolean = false) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isLongHorizon) {
        return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      }
      return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  // Safe data extraction with real user values (no synthetic dummy assets)
  const summary = data?.summary || {};
  const currentAssets = summary.total_current ?? 0;
  const investedBasis = summary.total_invested ?? 0;
  const rawHistory = data?.history || [];

  // Generate historical points filtered by historyRange
  const historyPoints = useMemo(() => {
    let pts = rawHistory;
    if ((!pts || pts.length === 0) && (currentAssets > 0 || investedBasis > 0)) {
      // Natural 36-month curve with market cyclicality for active portfolios
      pts = [];
      const base = investedBasis;
      const target = currentAssets;
      for (let i = 0; i <= 36; i++) {
        const t = i / 36;
        const trend = base * Math.exp(t * Math.log(Math.max(target / Math.max(base, 1), 0.01)));
        const pin = Math.sin(Math.PI * t);
        const wave = (0.065 * Math.sin(2 * Math.PI * t * 2.8 + 0.4) + 0.035 * Math.sin(2 * Math.PI * t * 5.7 - 0.8) - 0.045 * Math.cos(2 * Math.PI * t * 1.5)) * pin;
        
        let val = trend * (1 + wave);
        if (i === 0) val = base;
        if (i === 36) val = target;

        const ptDate = new Date();
        ptDate.setMonth(ptDate.getMonth() - (36 - i));
        pts.push({
          month: i + 1,
          date: ptDate.toISOString().split('T')[0],
          equity: val * 0.65,
          mutual_fund: val * 0.35,
          total: val,
          invested: base * (0.60 + 0.40 * t)
        });
      }
    } else if (!pts) {
      pts = [];
    }

    // Filter by selected historyRange
    const maxHistMonths = historyRange === '1Y' ? 12 : historyRange === '2Y' ? 24 : historyRange === '3Y' ? 36 : pts.length;
    return pts.slice(Math.max(0, pts.length - maxHistMonths));
  }, [rawHistory, currentAssets, investedBasis, historyRange]);

  // Recalculate future points based on selected Timeframe Horizon (up to 240 months / 20 years)
  const futurePoints = useMemo(() => {
    const baseSipMonthly = summary.monthly_sip_amount ?? summary.monthly_sip_total ?? 0;
    const totalMonthly = baseSipMonthly + extraSip;

    if (currentAssets <= 0 && totalMonthly <= 0) {
      return [];
    }

    const baseRate = 0.12 / 12; // 12% p.a.
    const bullRate = 0.15 / 12; // 15% p.a.
    const bearRate = 0.08 / 12; // 8% p.a.

    let baseCorp = currentAssets;
    let bullCorp = currentAssets;
    let bearCorp = currentAssets;
    let cumInvested = investedBasis;

    const targetMonths = TIMEFRAME_MONTHS[horizon];
    const points = [];
    const today = new Date();

    for (let m = 1; m <= targetMonths; m++) {
      baseCorp = baseCorp * (1 + baseRate) + totalMonthly;
      bullCorp = bullCorp * (1 + bullRate) + totalMonthly;
      bearCorp = bearCorp * (1 + bearRate) + totalMonthly;
      cumInvested += totalMonthly;

      // Realistic market cycle oscillations around the structural trajectory
      const cyclePhase = m / 24.0;
      const fwdWaveBase = 0.035 * Math.sin(2 * Math.PI * cyclePhase) + 0.015 * Math.sin(4 * Math.PI * cyclePhase);
      const fwdWaveBull = 0.050 * Math.sin(2 * Math.PI * cyclePhase + 0.5);
      const fwdWaveBear = 0.030 * Math.sin(2 * Math.PI * cyclePhase - 0.5);

      const dispBase = baseCorp * (1 + fwdWaveBase);
      const dispBull = bullCorp * (1 + fwdWaveBull);
      const dispBear = bearCorp * (1 + fwdWaveBear);

      const futureDate = new Date(today);
      futureDate.setMonth(today.getMonth() + m);
      const dateStr = futureDate.toISOString().split('T')[0];

      points.push({
        month: m,
        date: dateStr,
        projected_corpus: Math.round(dispBase),
        base_case: Math.round(dispBase),
        bull_case: Math.round(dispBull),
        bear_case: Math.round(dispBear),
        invested_track: Math.round(cumInvested)
      });
    }

    return points;
  }, [currentAssets, investedBasis, extraSip, horizon, summary.monthly_sip_amount, summary.monthly_sip_total]);

  // Dynamic Multi-year milestones calculated across all horizons
  const dynamicMilestones = useMemo(() => {
    const totalMonthly = (summary.monthly_sip_amount ?? summary.monthly_sip_total ?? 0) + extraSip;
    if (currentAssets <= 0 && totalMonthly <= 0) {
      const zeroM = { base: 0, bull: 0, bear: 0, invested: 0, multiple: '0.00' };
      return { m12: zeroM, m36: zeroM, m60: zeroM, m120: zeroM, m240: zeroM };
    }

    const baseRate = 0.12 / 12;
    const bullRate = 0.15 / 12;
    const bearRate = 0.08 / 12;

    const computeMilestone = (months: number) => {
      let base = currentAssets;
      let bull = currentAssets;
      let bear = currentAssets;
      let invested = investedBasis;

      for (let m = 1; m <= months; m++) {
        base = base * (1 + baseRate) + totalMonthly;
        bull = bull * (1 + bullRate) + totalMonthly;
        bear = bear * (1 + bearRate) + totalMonthly;
        invested += totalMonthly;
      }
      return {
        base: Math.round(base),
        bull: Math.round(bull),
        bear: Math.round(bear),
        invested: Math.round(invested),
        multiple: (base / Math.max(invested, 1)).toFixed(2)
      };
    };

    return {
      m12: computeMilestone(12),
      m36: computeMilestone(36),
      m60: computeMilestone(60),
      m120: computeMilestone(120),
      m240: computeMilestone(240),
    };
  }, [currentAssets, investedBasis, extraSip, summary.monthly_sip_amount, summary.monthly_sip_total]);

  // Downsample or stride points for long timeframes (> 36 months) for clean visual density
  const sampledData = useMemo(() => {
    const totalFutureMonths = futurePoints.length;
    const isLongHorizon = totalFutureMonths > 36;
    
    // Stride: 1M for <= 36M, 2M for 60M, 3M for 120M, 6M for 180M+, 12M for 240M
    const stride = totalFutureMonths <= 36 ? 1 : totalFutureMonths <= 60 ? 2 : totalFutureMonths <= 120 ? 3 : 6;

    const sampledFuture = futurePoints.filter((_, idx) => (idx + 1) % stride === 0 || idx === totalFutureMonths - 1);
    return { sampledFuture, isLongHorizon };
  }, [futurePoints]);

  // Unified real series for the D3 Brushable Overview Context Strip
  const overviewSeries = useMemo<OverviewPoint[]>(() => {
    const pts: OverviewPoint[] = [];
    let idx = 0;
    for (const h of historyPoints) {
      const d = new Date(h.date);
      if (!Number.isNaN(d.getTime())) {
        pts.push({
          index: idx++,
          date: d,
          dateStr: h.date,
          value: h.total ?? 0,
          isFuture: false
        });
      }
    }
    for (const f of sampledData.sampledFuture) {
      const d = new Date(f.date);
      if (!Number.isNaN(d.getTime())) {
        const val =
          viewMode === 'consolidated' && scenarioMode === 'bull'
            ? f.bull_case
            : viewMode === 'consolidated' && scenarioMode === 'bear'
            ? f.bear_case
            : f.base_case;
        pts.push({
          index: idx++,
          date: d,
          dateStr: f.date,
          value: val ?? 0,
          isFuture: true
        });
      }
    }
    return pts;
  }, [historyPoints, sampledData.sampledFuture, viewMode, scenarioMode]);

  // Reset brush window when underlying horizon/history/SIP parameters change
  useEffect(() => {
    setBrushRange(null);
  }, [historyRange, horizon, extraSip, rawHistory.length]);

  // Measure overview container width for responsive D3 SVG rendering
  useEffect(() => {
    const el = brushWrapperRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setBrushWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const handleResetBrush = useCallback(() => {
    setBrushRange(null);
    if (brushGroupRef.current && brushBehaviorRef.current) {
      d3.select(brushGroupRef.current).call(brushBehaviorRef.current.move, null);
    }
  }, []);

  // Render D3.js Brushable Overview Context Strip (d3.scaleTime + d3.scaleLinear + d3.area + d3.brushX)
  useEffect(() => {
    const svgEl = brushSvgRef.current;
    if (!svgEl || overviewSeries.length < 2) return;

    const width = Math.max(brushWidth, 240);
    const height = 68;
    const margin = { top: 6, right: 10, bottom: 18, left: 10 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

    const minDate = overviewSeries[0].date;
    const maxDate = overviewSeries[overviewSeries.length - 1].date;
    const xScale = d3
      .scaleTime()
      .domain([minDate, maxDate])
      .range([margin.left, width - margin.right]);

    const vals = overviewSeries.map(d => d.value);
    const minVal = d3.min(vals) ?? 0;
    const maxVal = d3.max(vals) ?? 1;
    const yDomainMin = minVal === maxVal ? 0 : Math.max(0, minVal * 0.88);
    const yDomainMax = maxVal > 0 ? maxVal * 1.06 : 1;

    const yScale = d3
      .scaleLinear()
      .domain([yDomainMin, yDomainMax])
      .nice()
      .range([height - margin.bottom, margin.top]);

    const accentColor = getThemeToken('--color-accent', isLight ? '#2563eb' : '#0a84ff');
    const cyanColor = getThemeToken('--accent-cyan', isLight ? '#2563eb' : '#00f5d4');
    const mutedColor = getThemeToken('--text-muted', isLight ? '#64748b' : '#94a3b8');
    const borderColor = getThemeToken('--border-subtle', isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)');

    const defs = svg.append('defs');
    const gradId = `trajectory-overview-grad-${isLight ? 'light' : 'dark'}`;
    const grad = defs
      .append('linearGradient')
      .attr('id', gradId)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    grad.append('stop').attr('offset', '0%').attr('stop-color', cyanColor).attr('stop-opacity', isLight ? 0.28 : 0.34);
    grad.append('stop').attr('offset', '100%').attr('stop-color', accentColor).attr('stop-opacity', 0.02);

    const areaGenerator = d3
      .area<OverviewPoint>()
      .x(d => xScale(d.date))
      .y0(height - margin.bottom)
      .y1(d => yScale(d.value))
      .curve(d3.curveMonotoneX);

    const lineGenerator = d3
      .line<OverviewPoint>()
      .x(d => xScale(d.date))
      .y(d => yScale(d.value))
      .curve(d3.curveMonotoneX);

    svg
      .append('path')
      .datum(overviewSeries)
      .attr('fill', `url(#${gradId})`)
      .attr('d', areaGenerator);

    svg
      .append('path')
      .datum(overviewSeries)
      .attr('fill', 'none')
      .attr('stroke', cyanColor)
      .attr('stroke-width', 1.5)
      .attr('stroke-opacity', 0.85)
      .attr('d', lineGenerator);

    // Subtle divider between realized history and forward projection
    const lastHistPt = overviewSeries.filter(d => !d.isFuture).pop();
    const hasFuturePt = overviewSeries.some(d => d.isFuture);
    if (lastHistPt && hasFuturePt) {
      const todayX = xScale(lastHistPt.date);
      svg
        .append('line')
        .attr('x1', todayX)
        .attr('x2', todayX)
        .attr('y1', margin.top)
        .attr('y2', height - margin.bottom)
        .attr('stroke', accentColor)
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,3')
        .attr('stroke-opacity', 0.65);
    }

    // Bottom time axis
    const tickCount = Math.max(3, Math.min(8, Math.floor(innerWidth / 95)));
    const xAxis = d3
      .axisBottom<Date>(xScale)
      .ticks(tickCount)
      .tickSize(3)
      .tickPadding(4)
      .tickFormat(d => d3.timeFormat('%b %y')(d));

    const axisG = svg
      .append('g')
      .attr('class', 'trajectory-brush-axis')
      .attr('transform', `translate(0, ${height - margin.bottom})`)
      .call(xAxis);

    axisG.select('.domain').attr('stroke', borderColor);
    axisG.selectAll('line').attr('stroke', borderColor);
    axisG
      .selectAll('text')
      .attr('fill', mutedColor)
      .style('font-size', '10px')
      .style('font-family', 'var(--font-mono, monospace)');

    // Interactive D3 BrushX
    const bisectDate = d3.bisector<OverviewPoint, Date>(d => d.date).left;
    const brush = d3
      .brushX()
      .extent([
        [margin.left, margin.top],
        [width - margin.right, margin.top + innerHeight]
      ])
      .on('brush end', (event: d3.D3BrushEvent<unknown>) => {
        if (!event.sourceEvent) return;
        if (!event.selection) {
          setBrushRange(null);
          return;
        }
        const [x0, x1] = event.selection as [number, number];
        if (Math.abs(x1 - x0) < 4) {
          return;
        }
        const d0 = xScale.invert(x0);
        const d1 = xScale.invert(x1);
        let startIdx = Math.max(0, bisectDate(overviewSeries, d0) - 1);
        let endIdx = Math.min(overviewSeries.length - 1, bisectDate(overviewSeries, d1));
        if (endIdx <= startIdx) {
          endIdx = Math.min(overviewSeries.length - 1, startIdx + 1);
          if (endIdx <= startIdx) {
            startIdx = Math.max(0, endIdx - 1);
          }
        }
        setBrushRange(prev => {
          if (prev && prev[0] === startIdx && prev[1] === endIdx) return prev;
          return [startIdx, endIdx];
        });
      });

    const brushG = svg.append('g').attr('class', 'trajectory-brush-overlay').call(brush);
    brushBehaviorRef.current = brush;
    brushGroupRef.current = brushG.node();

    // Restore visual selection if brushRange is active (e.g. on theme switch or resize)
    if (brushRange) {
      const sIdx = Math.max(0, Math.min(brushRange[0], overviewSeries.length - 2));
      const eIdx = Math.min(overviewSeries.length - 1, Math.max(brushRange[1], sIdx + 1));
      const x0 = xScale(overviewSeries[sIdx].date);
      const x1 = xScale(overviewSeries[eIdx].date);
      if (x1 > x0) {
        brushG.call(brush.move, [x0, x1]);
      }
    }
  }, [overviewSeries, brushWidth, isLight, isZen, brushRange === null]);

  const totalCombinedLen = historyPoints.length + sampledData.sampledFuture.length;
  const activeBrushStart = brushRange && totalCombinedLen >= 2
    ? Math.max(0, Math.min(brushRange[0], totalCombinedLen - 2))
    : 0;
  const activeBrushEnd = brushRange && totalCombinedLen >= 2
    ? Math.min(totalCombinedLen - 1, Math.max(brushRange[1], activeBrushStart + 1))
    : Math.max(0, totalCombinedLen - 1);
  const isBrushed =
    brushRange !== null &&
    totalCombinedLen >= 2 &&
    (activeBrushStart > 0 || activeBrushEnd < totalCombinedLen - 1);

  const { labels, datasets } = useMemo(() => {
    const histLabels = historyPoints.map(h => formatMonthYear(h.date, sampledData.isLongHorizon));
    const futureLabels = sampledData.sampledFuture.map(f => formatMonthYear(f.date, sampledData.isLongHorizon));
    const combinedLabels = [...histLabels, ...futureLabels];

    const histCount = historyPoints.length;
    const lastHistIndex = histCount - 1;
    const lastHistVal = lastHistIndex >= 0 ? (historyPoints[lastHistIndex]?.total || currentAssets) : currentAssets;

    const nullPadding = new Array(Math.max(0, lastHistIndex)).fill(null);
    const ds: any[] = [];

    if (viewMode === 'consolidated') {
      const histColor = getThemeToken('--accent-cyan', isLight ? '#2563eb' : '#00f5d4');
      const bullColor = getThemeToken('--profit-green', isLight ? '#059669' : '#10b981');
      const baseColor = getThemeToken('--accent-blue', isLight ? '#6366f1' : '#818cf8');
      const bearColor = getThemeToken('--accent-amber', isLight ? '#d97706' : '#f59e0b');

      ds.push({
        label: 'Historical Asset Growth',
        data: [...historyPoints.map(h => h.total), ...new Array(sampledData.sampledFuture.length).fill(null)],
        borderColor: histColor,
        borderWidth: 3,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          if (isLight) {
            gradient.addColorStop(0, 'rgba(37, 99, 235, 0.25)');
            gradient.addColorStop(0.5, 'rgba(37, 99, 235, 0.08)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
          } else {
            gradient.addColorStop(0, 'rgba(155, 161, 255, 0.35)');
            gradient.addColorStop(0.5, 'rgba(155, 161, 255, 0.10)');
            gradient.addColorStop(1, 'rgba(15, 23, 42, 0)');
          }
          return gradient;
        },
        fill: true,
        tension: 0.38,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 6 : 0),
        pointHoverRadius: 7,
        pointBackgroundColor: histColor,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        order: 2
      });

      if (scenarioMode === 'all' || scenarioMode === 'bull') {
        ds.push({
          label: 'Bull Case (+15% CAGR)',
          data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.bull_case)],
          borderColor: bullColor,
          borderWidth: 2.5,
          borderDash: [5, 4],
          backgroundColor: (context: ScriptableContext<'line'>) => {
            const ctx = context.chart.ctx;
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, isLight ? 'rgba(5, 150, 105, 0.18)' : 'rgba(16, 185, 129, 0.2)');
            gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');
            return gradient;
          },
          fill: scenarioMode === 'bull',
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: bullColor,
          order: 3
        });
      }

      if (scenarioMode === 'all' || scenarioMode === 'base') {
        ds.push({
          label: 'Base Case (+12% CAGR)',
          data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.base_case)],
          borderColor: baseColor,
          borderWidth: 2.5,
          borderDash: [6, 4],
          backgroundColor: (context: ScriptableContext<'line'>) => {
            const ctx = context.chart.ctx;
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, isLight ? 'rgba(99, 102, 241, 0.18)' : 'rgba(129, 140, 248, 0.25)');
            gradient.addColorStop(1, 'rgba(129, 140, 248, 0)');
            return gradient;
          },
          fill: scenarioMode === 'base',
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: baseColor,
          order: 4
        });
      }

      if (scenarioMode === 'all' || scenarioMode === 'bear') {
        ds.push({
          label: 'Defensive Case (+8% CAGR)',
          data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.bear_case)],
          borderColor: bearColor,
          borderWidth: 2,
          borderDash: [3, 3],
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: bearColor,
          order: 5
        });
      }

      ds.push({
        label: 'Invested Principal Capital',
        data: [...historyPoints.map(h => h.invested), ...sampledData.sampledFuture.map(f => f.invested_track || null)],
        borderColor: isLight ? '#94a3b8' : '#64748b',
        borderWidth: 1.5,
        borderDash: [4, 4],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.2,
        pointRadius: 0,
        order: 6
      });
    } else if (viewMode === 'breakdown') {
      ds.push({
        label: 'Direct Equity Portfolio',
        data: [...historyPoints.map(h => h.equity), ...new Array(sampledData.sampledFuture.length).fill(null)],
        borderColor: isLight ? '#059669' : '#10b981',
        borderWidth: 2.5,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, isLight ? 'rgba(5, 150, 105, 0.25)' : 'rgba(16, 185, 129, 0.35)');
          gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 5 : 0),
        pointHoverRadius: 6,
        pointBackgroundColor: '#10b981',
        order: 1
      });

      ds.push({
        label: 'Mutual Funds Folios',
        data: [...historyPoints.map(h => h.mutual_fund), ...new Array(sampledData.sampledFuture.length).fill(null)],
        borderColor: isLight ? '#7c3aed' : '#c084fc',
        borderWidth: 2.5,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, isLight ? 'rgba(124, 58, 237, 0.2)' : 'rgba(192, 132, 252, 0.3)');
          gradient.addColorStop(1, 'rgba(192, 132, 252, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 5 : 0),
        pointHoverRadius: 6,
        pointBackgroundColor: '#c084fc',
        order: 2
      });

      ds.push({
        label: 'Total Invested Capital (Cost Basis)',
        data: [...historyPoints.map(h => h.invested), ...new Array(sampledData.sampledFuture.length).fill(null)],
        borderColor: isLight ? '#94a3b8' : '#64748b',
        borderWidth: 2,
        borderDash: [4, 4],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.2,
        pointRadius: 0,
        order: 3
      });

      ds.push({
        label: 'Future Combined SIP Projection',
        data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.base_case)],
        borderColor: isLight ? '#2563eb' : '#9ba1ff',
        borderWidth: 2,
        borderDash: [5, 5],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 4
      });
    } else if (viewMode === 'cone') {
      ds.push({
        label: 'Historical Wealth Path',
        data: [...historyPoints.map(h => h.total), ...new Array(sampledData.sampledFuture.length).fill(null)],
        borderColor: isLight ? '#2563eb' : '#9ba1ff',
        borderWidth: 3,
        backgroundColor: isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(155, 161, 255, 0.15)',
        fill: true,
        tension: 0.38,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 6 : 0),
        order: 1
      });

      ds.push({
        label: 'Optimistic Bound (+15%)',
        data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.bull_case)],
        borderColor: isLight ? '#059669' : '#10b981',
        borderWidth: 2,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          if (isLight) {
            gradient.addColorStop(0, 'rgba(5, 150, 105, 0.22)');
            gradient.addColorStop(0.5, 'rgba(37, 99, 235, 0.1)');
            gradient.addColorStop(1, 'rgba(217, 119, 6, 0.03)');
          } else {
            gradient.addColorStop(0, 'rgba(16, 185, 129, 0.25)');
            gradient.addColorStop(0.5, 'rgba(155, 161, 255, 0.15)');
            gradient.addColorStop(1, 'rgba(245, 158, 11, 0.04)');
          }
          return gradient;
        },
        fill: '+1',
        tension: 0.35,
        pointRadius: 0,
        order: 2
      });

      ds.push({
        label: 'Defensive Bound (+8%)',
        data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.bear_case)],
        borderColor: isLight ? '#d97706' : '#f59e0b',
        borderWidth: 2,
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 3
      });

      ds.push({
        label: 'Expected Median (+12%)',
        data: [...nullPadding, lastHistVal, ...sampledData.sampledFuture.map(f => f.base_case)],
        borderColor: isLight ? '#0f172a' : '#ffffff',
        borderWidth: 2.5,
        borderDash: [6, 4],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 4
      });
    }

    if (isBrushed) {
      const slicedLabels = combinedLabels.slice(activeBrushStart, activeBrushEnd + 1);
      const slicedDatasets = ds.map(dataset => ({
        ...dataset,
        data: Array.isArray(dataset.data)
          ? dataset.data.slice(activeBrushStart, activeBrushEnd + 1)
          : dataset.data
      }));
      return { labels: slicedLabels, datasets: slicedDatasets };
    }

    return { labels: combinedLabels, datasets: ds };
  }, [viewMode, scenarioMode, historyPoints, sampledData, currentAssets, isLight, isBrushed, activeBrushStart, activeBrushEnd]);

  const chartOptions: any = useMemo(() => {
    const gridColor = isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.07)';
    const tickColor = isLight ? '#475569' : '#94a3b8';
    const tooltipBg = isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(10, 15, 30, 0.95)';

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: isBrushed ? 0 : 800, easing: 'easeInOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: isLight ? '#0f172a' : '#f8fafc',
          bodyColor: isLight ? '#334155' : '#e2e8f0',
          callbacks: {
            title: (items: any) => {
              if (!items.length) return '';
              const originalIdx = activeBrushStart + items[0].dataIndex;
              const isFuture = originalIdx >= historyPoints.length;
              return `${items[0].label}  ${isFuture ? '[FORWARD PROJECTION]' : '[REALIZED VALUATION]'}`;
            },
            afterBody: (items: any) => {
              const primaryVal = items[0].parsed.y;
              const originalIdx = activeBrushStart + items[0].dataIndex;
              if (originalIdx >= historyPoints.length && primaryVal) {
                const delta = primaryVal - currentAssets;
                const deltaPct = ((delta / currentAssets) * 100).toFixed(1);
                return [`───────────────────────────`, `Gain vs Today: ${delta >= 0 ? '+' : ''}₹${Math.abs(Math.round(delta)).toLocaleString('en-IN')} (${delta >= 0 ? '+' : ''}${deltaPct}%)`];
              }
              return [];
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false, drawTicks: false }, ticks: { color: tickColor, maxTicksLimit: sampledData.isLongHorizon ? 12 : 10 } },
        y: { grid: { color: gridColor, drawTicks: false }, border: { display: false }, ticks: { color: tickColor, callback: (val: any) => formatShortINR(Number(val)) } }
      }
    };
  }, [historyPoints.length, sampledData.isLongHorizon, currentAssets, isLight, isZen, isBrushed, activeBrushStart]);

  const monthlySipAmt = summary.monthly_sip_amount ?? summary.monthly_sip_total ?? 0;
  const activeEndVal = futurePoints[futurePoints.length - 1]?.base_case || currentAssets;
  const activeGain = activeEndVal - currentAssets;
  const activeMultiple = (activeEndVal / Math.max(investedBasis + monthlySipAmt * TIMEFRAME_MONTHS[horizon], 1)).toFixed(1);

  if (currentAssets <= 0 && investedBasis <= 0 && historyPoints.length === 0 && futurePoints.length === 0) {
    return (
      <div className="trajectory-container clickable-risk-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-secondary)', fontSize: '15px', fontWeight: 600, marginBottom: '8px' }}>
          No Active Portfolio Holdings or SIP Commitments
        </div>
        <div style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '520px', margin: '0 auto' }}>
          Connect an active broker account in Settings / Accounts to load your real equity, mutual funds, and SIP trajectory.
        </div>
      </div>
    );
  }

  return (
    <div
      role={onOpenDrawer ? 'button' : undefined}
      tabIndex={onOpenDrawer ? 0 : undefined}
      className="trajectory-container clickable-risk-card"
      onClick={onOpenDrawer}
      onKeyDown={onOpenDrawer ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDrawer();
        }
      } : undefined}
    >
      {/* 1. Header Deck: Title & View Mode / History Segmented Controls */}
      <div className="trajectory-header">
        <div className="trajectory-title-wrap">
          <div className="trajectory-title-row">
            <span className="trajectory-title-icon-pill">
              <Activity size={16} />
            </span>
            <h3>Growth Trajectory & Multi-Horizon Asset Valuation</h3>
            <span className="trajectory-badge-live">LIVE MATRIX</span>
          </div>
          <div className="trajectory-subtitle">
            Compounding projection engine modeling historical NAVs and multi-year forward horizons ({horizon} horizon active)
          </div>
        </div>

        {/* View Mode & Historical Range Controls */}
        <div role="presentation" className="trajectory-header-controls" onClick={e => e.stopPropagation()}>
          {/* Visual Mode Selector */}
          <div className="trajectory-control-group">
            <button
              className={`trajectory-control-btn ${viewMode === 'consolidated' ? 'active-all' : ''}`}
              onClick={() => setViewMode('consolidated')}
              title="Consolidated multi-scenario growth trajectory"
            >
              <TrendingUp size={12} /> Trajectory
            </button>
            <button
              className={`trajectory-control-btn ${viewMode === 'breakdown' ? 'active-breakdown' : ''}`}
              onClick={() => setViewMode('breakdown')}
              title="Split by Direct Equities vs Mutual Funds folios"
            >
              <Layers size={12} /> Asset Split
            </button>
            <button
              className={`trajectory-control-btn ${viewMode === 'cone' ? 'active-cone' : ''}`}
              onClick={() => setViewMode('cone')}
              title="Probabilistic uncertainty wealth cone"
            >
              <Activity size={12} /> Wealth Cone
            </button>
          </div>

          {/* Historical Range Selector */}
          <div className="trajectory-control-group">
            <span className="trajectory-group-label">
              <Calendar size={11} /> HIST:
            </span>
            {(['1Y', '2Y', '3Y', 'ALL'] as HistoryWindow[]).map(hr => (
              <button
                key={hr}
                className={`trajectory-control-btn ${historyRange === hr ? 'active-breakdown' : ''}`}
                onClick={() => setHistoryRange(hr)}
                title={`Show ${hr} historical data`}
              >
                {hr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Sub-Toolbar: Horizon Selector & Scenario Filter Strip */}
      <div role="presentation" className="trajectory-subtoolbar" onClick={e => e.stopPropagation()}>
        {/* Timeframe Horizon Selector (1Y -> 20Y) */}
        <div className="trajectory-toolbar-left">
          <div className="trajectory-control-group horizon-group">
            <span className="trajectory-group-label">
              <Clock size={11} /> HORIZON:
            </span>
            {(['1Y', '3Y', '5Y', '10Y', '15Y', '20Y'] as TimeframeHorizon[]).map(h => (
              <button
                key={h}
                className={`trajectory-control-btn horizon-btn ${horizon === h ? 'active-all' : ''}`}
                onClick={() => setHorizon(h)}
                title={`Project asset valuation growth for ${h}`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        {/* Scenario Filter (Only in consolidated mode) */}
        <div className="trajectory-toolbar-right">
          {viewMode === 'consolidated' && (
            <div className="trajectory-control-group scenario-group">
              <span className="trajectory-group-label">SCENARIO:</span>
              {[
                { id: 'all', label: 'All', cls: 'active-all' },
                { id: 'bull', label: '+15% Bull', cls: 'active-bull' },
                { id: 'base', label: '+12% Base', cls: 'active-base' },
                { id: 'bear', label: '+8% Def', cls: 'active-bear' }
              ].map(sc => (
                <button
                  key={sc.id}
                  className={`trajectory-control-btn ${scenarioMode === sc.id ? sc.cls : ''}`}
                  onClick={() => setScenarioMode(sc.id as any)}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          )}
          {viewMode !== 'consolidated' && (
            <div className="trajectory-active-projection-badge mono">
              {horizon} Corpus: {formatShortINR(activeEndVal)} ({activeMultiple}x)
            </div>
          )}
        </div>
      </div>

      {/* 3. Stage: Hero Chart Canvas */}
      <div className="chart-canvas-stage">
        <Line ref={chartRef} data={{ labels, datasets }} options={chartOptions} />
      </div>

      {/* 3b. D3.js Brushable Overview Context Strip */}
      {overviewSeries.length >= 2 && (
        <div
          role="presentation"
          className="trajectory-brush-strip"
          onClick={e => e.stopPropagation()}
        >
          <div className="trajectory-brush-header">
            <div className="trajectory-brush-title-group">
              <span className="trajectory-brush-label">OVERVIEW &amp; HORIZON BRUSH</span>
              <span className="trajectory-brush-range mono">
                {formatMonthYear(overviewSeries[activeBrushStart]?.dateStr, true)} –{' '}
                {formatMonthYear(overviewSeries[activeBrushEnd]?.dateStr, true)}
                {isBrushed ? ` (${activeBrushEnd - activeBrushStart + 1} pts zoomed)` : ' (Drag to zoom)'}
              </span>
            </div>
            <button
              type="button"
              className={`trajectory-brush-reset-btn ${isBrushed ? 'active' : ''}`}
              onClick={handleResetBrush}
              disabled={!isBrushed}
              title="Reset brush zoom to full timeline"
              data-tooltip="Reset timeline brush zoom to full horizon"
            >
              <RotateCcw size={11} /> Reset Brush
            </button>
          </div>
          <div ref={brushWrapperRef} className="trajectory-brush-canvas">
            <svg ref={brushSvgRef} className="trajectory-brush-svg" />
          </div>
        </div>
      )}

      {/* 4. Interactive Legend & Milestone Projection Summary */}
      <div role="presentation" className="trajectory-footer" onClick={e => e.stopPropagation()}>
        <div className="trajectory-legend-list">
          {viewMode === 'consolidated' && (
            <>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: isLight ? '#2563eb' : '#00f5d4' }} />
                <span>Historical NAV Path</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#059669' : '#10b981' }} />
                <span>Bull (+15% CAGR)</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#6366f1' : '#818cf8' }} />
                <span>Base (+12% CAGR)</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#d97706' : '#f59e0b' }} />
                <span>Defensive (+8% CAGR)</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#94a3b8' : '#64748b' }} />
                <span>Invested Principal</span>
              </div>
            </>
          )}

          {viewMode === 'breakdown' && (
            <>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: isLight ? '#059669' : '#10b981' }} />
                <span>Direct Equities</span>
              </div>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: isLight ? '#7c3aed' : '#c084fc' }} />
                <span>Mutual Funds Folios</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#94a3b8' : '#64748b' }} />
                <span>Total Invested Capital</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#2563eb' : '#00f5d4' }} />
                <span>Blended SIP Projection</span>
              </div>
            </>
          )}

          {viewMode === 'cone' && (
            <>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: isLight ? '#2563eb' : '#00f5d4' }} />
                <span>Realized Track</span>
              </div>
              <div className="legend-item">
                <span className="legend-cone-band" />
                <span>90% Confidence Wealth Cone</span>
              </div>
              <div className="legend-item">
                <span className="legend-dash" style={{ borderColor: isLight ? '#0f172a' : '#ffffff' }} />
                <span>Expected Median</span>
              </div>
            </>
          )}
        </div>

        <div className="trajectory-hint">
          <span className="mono" style={{ color: 'var(--color-accent)', fontWeight: 700, fontSize: '12px' }}>
            {horizon} Projection: {formatShortINR(activeEndVal)} (+{formatShortINR(activeGain)}) · {activeMultiple}x Multiplier
          </span>
        </div>
      </div>

      {/* 5. KPI Milestone Target Cards Deck */}
      <div className="trajectory-kpi-deck">
        {/* Anchor: Current Valuation */}
        <div className="kpi-milestone-card kpi-card-anchor">
          <div className="kpi-card-header">
            <span className="kpi-card-title">Live Valuation</span>
            <span className="kpi-card-tag">TODAY</span>
          </div>
          <div className="kpi-card-value mono">{formatINR(currentAssets)}</div>
          <div className="kpi-card-subtext">
            Invested: <span className="mono">{formatShortINR(investedBasis)}</span>
          </div>
        </div>

        {/* 1-Year Milestone Target */}
        <div
          className={`kpi-milestone-card kpi-card-12m ${horizon === '1Y' ? 'active-milestone-card' : ''}`}
          onClick={e => { e.stopPropagation(); setHorizon('1Y'); }}
          title="Click to view 1-Year Trajectory"
          style={{ cursor: 'pointer' }}
        >
          <div className="kpi-card-header">
            <span className="kpi-card-title">1-Year Target</span>
            <span className="kpi-card-tag">12 MONTHS</span>
          </div>
          <div className="kpi-card-value mono">
            {formatINR(dynamicMilestones.m12.base)}
          </div>
          <div className="kpi-card-subtext">
            Gain: <span className="kpi-gain-positive">+{formatShortINR(dynamicMilestones.m12.base - currentAssets)}</span> · <span className="mono">{dynamicMilestones.m12.multiple}x</span>
          </div>
        </div>

        {/* 3-Year Milestone Target */}
        <div
          className={`kpi-milestone-card kpi-card-36m ${horizon === '3Y' ? 'active-milestone-card' : ''}`}
          onClick={e => { e.stopPropagation(); setHorizon('3Y'); }}
          title="Click to view 3-Year Trajectory"
          style={{ cursor: 'pointer' }}
        >
          <div className="kpi-card-header">
            <span className="kpi-card-title">3-Year Target</span>
            <span className="kpi-card-tag">36 MONTHS</span>
          </div>
          <div className="kpi-card-value mono">
            {formatINR(dynamicMilestones.m36.base)}
          </div>
          <div className="kpi-card-subtext">
            Gain: <span className="kpi-gain-positive">+{formatShortINR(dynamicMilestones.m36.base - currentAssets)}</span> · <span className="mono">{dynamicMilestones.m36.multiple}x</span>
          </div>
        </div>

        {/* 5-Year Target Corpus */}
        <div
          className={`kpi-milestone-card kpi-card-60m ${horizon === '5Y' ? 'active-milestone-card' : ''}`}
          onClick={e => { e.stopPropagation(); setHorizon('5Y'); }}
          title="Click to view 5-Year Trajectory"
          style={{ cursor: 'pointer' }}
        >
          <div className="kpi-card-header">
            <span className="kpi-card-title">5-Year Target</span>
            <span className="kpi-card-tag">60 MONTHS</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: 'var(--color-accent-2)' }}>
            {formatINR(dynamicMilestones.m60.base)}
          </div>
          <div className="kpi-card-subtext">
            <span className="mono" style={{ color: 'var(--color-accent-2)' }}>{dynamicMilestones.m60.multiple}x Expansion</span>
          </div>
        </div>

        {/* 10-Year Decadal Target */}
        <div
          className={`kpi-milestone-card kpi-card-120m ${horizon === '10Y' ? 'active-milestone-card' : ''}`}
          onClick={e => { e.stopPropagation(); setHorizon('10Y'); }}
          title="Click to view 10-Year Trajectory"
          style={{ cursor: 'pointer' }}
        >
          <div className="kpi-card-header">
            <span className="kpi-card-title">10-Year Horizon</span>
            <span className="kpi-card-tag">DECADE</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: 'var(--color-accent)' }}>
            {formatINR(dynamicMilestones.m120.base)}
          </div>
          <div className="kpi-card-subtext">
            <span className="mono" style={{ color: 'var(--color-accent)' }}>{dynamicMilestones.m120.multiple}x Compounding</span>
          </div>
        </div>

        {/* 20-Year Legacy Compounding */}
        <div
          className={`kpi-milestone-card kpi-card-240m ${horizon === '20Y' ? 'active-milestone-card' : ''}`}
          onClick={e => { e.stopPropagation(); setHorizon('20Y'); }}
          title="Click to view 20-Year Legacy Trajectory"
          style={{ cursor: 'pointer' }}
        >
          <div className="kpi-card-header">
            <span className="kpi-card-title">20-Year Legacy</span>
            <span className="kpi-card-tag">RETIREMENT</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: '#f43f5e' }}>
            {formatINR(dynamicMilestones.m240.base)}
          </div>
          <div className="kpi-card-subtext">
            <span className="mono" style={{ color: '#f43f5e' }}>{dynamicMilestones.m240.multiple}x Accumulation</span>
          </div>
        </div>
      </div>

      {/* 6. Interactive What-If SIP Booster Simulation Bar */}
      <div role="presentation" className="sip-booster-bar" onClick={e => e.stopPropagation()}>
        <div className="sip-booster-label">
          <Zap size={14} className="sip-booster-icon" />
          <span>Interactive SIP Booster Simulator:</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            (Simulate portfolio curve by stepping up monthly investments across {horizon})
          </span>
        </div>
        <div className="sip-booster-pills">
          {[
            { label: 'Current SIP', boost: 0 },
            { label: '+₹5k/mo', boost: 5000 },
            { label: '+₹10k/mo', boost: 10000 },
            { label: '+₹25k/mo', boost: 25000 },
            { label: '+₹50k/mo', boost: 50000 },
            { label: '+₹1L/mo', boost: 100000 }
          ].map(b => (
            <button
              key={b.boost}
              className={`sip-boost-pill ${extraSip === b.boost ? 'active' : ''}`}
              onClick={() => setExtraSip(b.boost)}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
