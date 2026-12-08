import { useState, useMemo, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useTheme } from '../../context/ThemeContext';
import { 
  TrendingUp, 
  Layers, 
  ShieldCheck, 
  CalendarDays,
  ArrowUpRight, 
  ArrowDownRight, 
  Maximize2 
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import './PnLChart.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

export type PnLTimeframe = '1M' | '6M' | '1Y' | '3Y' | 'ALL';
export type PnLViewMode = 'total' | 'split' | 'alpha' | 'calendar';

export interface PnLPoint {
  month?: number;
  date: string;
  total: number;
  equity?: number;
  mutual_fund?: number;
  invested?: number;
}

interface PnLChartProps {
  data?: number[];
  labels?: string[];
  history?: PnLPoint[];
  summary?: any;
  loading?: boolean;
  onOpenDetails?: () => void;
}

/**
 * Safely parse date representations, properly handling ISO strings, standard date strings,
 * and 2-digit year formats (e.g. "Jun 26" -> June 2026, preventing V8 from interpreting
 * the 2-digit year as day-of-month and defaulting to year 2001).
 */
export function parseDateSafe(dStr: string | null | undefined): Date | null {
  if (!dStr) return null;
  const trimmed = dStr.trim();
  // Match "MMM YY" or "MMM 'YY" (e.g. "Jun 26", "Jun '26", "Sep 25")
  const match = trimmed.match(/^([A-Za-z]{3})\s+['’]?(\d{2})$/);
  if (match) {
    const yr = 2000 + parseInt(match[2], 10);
    return new Date(`${match[1]} 01, ${yr}`);
  }
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

export function PnLChart({ data = [], labels = [], history = [], summary, loading = false, onOpenDetails }: PnLChartProps) {
  const chartRef = useRef<ChartJS<"line">>(null);
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isZen = theme === 'zen';

  const [timeframe, setTimeframe] = useState<PnLTimeframe>('1Y');
  const [viewMode, setViewMode] = useState<PnLViewMode>('total');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{
    key: string;
    dateLabel: string;
    pnl: number | null;
    pct: number | null;
    xPct: number;
    yPct: number;
  } | null>(null);

  // Normalize points into unified PnLPoint array
  const allPoints: PnLPoint[] = useMemo(() => {
    if (history && history.length > 0) {
      return history.map(h => ({
        date: h.date || '',
        month: h.month,
        total: Number(h.total) || 0,
        equity: Number(h.equity) || 0,
        mutual_fund: Number(h.mutual_fund) || 0,
        invested: Number(h.invested) || 0
      }));
    }

    if (data && data.length > 0) {
      return data.map((val, idx) => ({
        date: labels[idx] || `Point ${idx + 1}`,
        total: Number(val) || 0,
        equity: Number(val) * 0.45,
        mutual_fund: Number(val) * 0.55,
        invested: Number(val) * 0.85
      }));
    }

    return [];
  }, [history, data, labels]);

  // Filter data based on selected timeframe (calendar-date aware for daily snapshots)
  const filteredPoints = useMemo(() => {
    if (allPoints.length === 0) return [];
    if (timeframe === 'ALL') return allPoints;

    const latestDate = parseDateSafe(allPoints[allPoints.length - 1]?.date);
    if (!latestDate) return allPoints;

    const daysBack = timeframe === '1M' ? 30 : timeframe === '6M' ? 180 : timeframe === '1Y' ? 365 : 1095;
    const cutoffMs = latestDate.getTime() - daysBack * 86400_000;
    const sliced = allPoints.filter(pt => {
      const d = parseDateSafe(pt.date);
      return d ? d.getTime() >= cutoffMs : true;
    });
    return sliced.length > 0 ? sliced : allPoints;
  }, [allPoints, timeframe]);

  // Telemetry Metrics calculation
  const metrics = useMemo(() => {
    if (filteredPoints.length === 0) {
      const liveVal = Number(summary?.totalValue || 0);
      const liveInv = Number(summary?.totalInvested || 0);
      const livePnl = Number(summary?.totalPnl || (liveVal - liveInv));
      const livePct = liveInv > 0 ? (livePnl / liveInv) * 100 : 0;
      const todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      return {
        startVal: liveInv,
        currentVal: liveVal,
        gain: livePnl,
        gainPct: livePct,
        high: liveVal,
        highDate: todayLabel,
        low: liveVal,
        lowDate: todayLabel,
        highIdx: 0,
        investedBasis: liveInv,
        unrealizedAlpha: livePnl,
        alphaPct: livePct,
        rangePosPct: 100,
        cagr: 0,
        startDate: todayLabel,
        endDate: todayLabel
      };
    }

    const startPt = filteredPoints[0];
    const endPt = filteredPoints[filteredPoints.length - 1];
    const startVal = startPt.total;
    const currentVal = endPt.total;
    const gain = currentVal - startVal;
    const gainPct = startVal > 0 ? (gain / startVal) * 100 : 0;

    let high = -Infinity;
    let highDate = '';
    let highIdx = 0;
    let low = Infinity;
    let lowDate = '';

    filteredPoints.forEach((pt, idx) => {
      if (pt.total > high) {
        high = pt.total;
        highDate = pt.date;
        highIdx = idx;
      }
      if (pt.total < low) {
        low = pt.total;
        lowDate = pt.date;
      }
    });

    const investedBasis = endPt.invested || (summary?.totalInvested) || 0;
    const unrealizedAlpha = currentVal - investedBasis;
    const alphaPct = investedBasis > 0 ? (unrealizedAlpha / investedBasis) * 100 : 0;
    const rangeSpan = high > low ? high - low : 0;
    const rangePosPct = rangeSpan > 0 ? Math.min(100, Math.max(0, ((currentVal - low) / rangeSpan) * 100)) : 50;

    // Real elapsed-days CAGR (only when span >= 365 days)
    let cagr = 0;
    const dStart = parseDateSafe(startPt.date);
    const dEnd = parseDateSafe(endPt.date);
    const elapsedDays = dStart && dEnd ? (dEnd.getTime() - dStart.getTime()) / 86400_000 : 0;
    if (elapsedDays >= 365 && startVal > 0 && currentVal > 0) {
      cagr = (Math.pow(currentVal / startVal, 365.25 / elapsedDays) - 1) * 100;
    }

    const formatDateStr = (dStr: string) => {
      if (!dStr) return '';
      const d = parseDateSafe(dStr);
      if (!d) return dStr;
      const hasExplicitDay = dStr.includes('-') || dStr.includes('/');
      if (hasExplicitDay) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    };

    return {
      startVal,
      currentVal,
      gain,
      gainPct,
      high: high === -Infinity ? currentVal : high,
      highDate: formatDateStr(highDate),
      highIdx,
      low: low === Infinity ? currentVal : low,
      lowDate: formatDateStr(lowDate),
      investedBasis,
      unrealizedAlpha,
      alphaPct,
      rangePosPct,
      cagr,
      startDate: formatDateStr(startPt.date),
      endDate: formatDateStr(endPt.date)
    };
  }, [filteredPoints, timeframe, summary]);

  // Active point for HUD display (either hovered or the end point)
  const activePt: PnLPoint | null = useMemo(() => {
    if (filteredPoints.length === 0) return null;
    if (hoveredIndex !== null && filteredPoints[hoveredIndex]) {
      return filteredPoints[hoveredIndex];
    }
    return filteredPoints[filteredPoints.length - 1];
  }, [filteredPoints, hoveredIndex]);

  // Active delta compared to timeframe start
  const activeDelta = useMemo(() => {
    if (!activePt || filteredPoints.length === 0) return { val: 0, pct: 0, isPos: true };
    const base = filteredPoints[0].total;
    const diff = activePt.total - base;
    const pct = base > 0 ? (diff / base) * 100 : 0;
    return { val: diff, pct, isPos: diff >= 0 };
  }, [activePt, filteredPoints]);

  // Theme-aware luminous palette matching the live widgets deck
  const primaryColor = isLight ? '#7c1d26' : isZen ? '#38bdf8' : '#818cf8';
  const secondaryColor = isLight ? '#059669' : '#10b981'; // Direct Equities (Emerald)
  const cyanColor = isLight ? '#0284c7' : '#22d3ee';      // Luminous Cyan
  const violetColor = isLight ? '#6d28d9' : '#a855f7';    // Violet
  const peakAmberColor = isLight ? '#b45309' : '#f59e0b'; // Sovereign Amber Peak / Cost
  const lossRoseColor = isLight ? '#be123c' : '#fb7185';
  const isGainPeriod = metrics.gain >= 0;

  // Chart Labels
  const chartLabels = useMemo(() => {
    return filteredPoints.map(p => {
      if (!p.date) return `M${p.month || ''}`;
      const d = parseDateSafe(p.date);
      if (!d) return p.date;
      if (p.date.includes('-') || p.date.includes('/')) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
      return `${d.toLocaleDateString('en-US', { month: 'short' })} '${d.toLocaleDateString('en-US', { year: '2-digit' })}`;
    });
  }, [filteredPoints]);

  // Build Chart.js datasets with rich horizontal & vertical multi-stop gradients matching live widgets
  const datasets = useMemo(() => {
    if (filteredPoints.length === 0) return [];
    const lastIdx = filteredPoints.length - 1;
    const peakIdx = metrics.highIdx;

    if (viewMode === 'split') {
      return [
        {
          label: 'Direct Equities',
          data: filteredPoints.map(p => p.equity || 0),
          borderColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return secondaryColor;
            const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, secondaryColor);
            g.addColorStop(1, cyanColor);
            return g;
          },
          borderWidth: 2.5,
          backgroundColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            const topY = chartArea ? chartArea.top : 0;
            const botY = chartArea ? chartArea.bottom : 240;
            const grad = ctx.createLinearGradient(0, topY, 0, botY);
            grad.addColorStop(0, isLight ? 'rgba(5, 150, 105, 0.24)' : 'rgba(16, 185, 129, 0.28)');
            grad.addColorStop(0.55, isLight ? 'rgba(2, 132, 199, 0.09)' : 'rgba(6, 182, 212, 0.10)');
            grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
            return grad;
          },
          fill: true,
          pointRadius: (ctx: any) => (ctx.dataIndex === lastIdx ? 5.5 : 0),
          pointHoverRadius: 6.5,
          pointBackgroundColor: cyanColor,
          pointBorderColor: isLight ? '#ffffff' : '#0f172a',
          pointBorderWidth: 2,
          tension: 0.36,
          order: 2
        },
        {
          label: 'Mutual Funds',
          data: filteredPoints.map(p => p.mutual_fund || 0),
          borderColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return primaryColor;
            const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, primaryColor);
            g.addColorStop(1, violetColor);
            return g;
          },
          borderWidth: 2.5,
          backgroundColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            const topY = chartArea ? chartArea.top : 0;
            const botY = chartArea ? chartArea.bottom : 240;
            const grad = ctx.createLinearGradient(0, topY, 0, botY);
            grad.addColorStop(0, isLight ? 'rgba(124, 29, 38, 0.18)' : 'rgba(168, 85, 247, 0.26)');
            grad.addColorStop(0.55, isLight ? 'rgba(109, 40, 217, 0.08)' : 'rgba(99, 102, 241, 0.10)');
            grad.addColorStop(1, 'rgba(129, 140, 248, 0)');
            return grad;
          },
          fill: true,
          pointRadius: (ctx: any) => (ctx.dataIndex === lastIdx ? 5.5 : 0),
          pointHoverRadius: 6.5,
          pointBackgroundColor: violetColor,
          pointBorderColor: isLight ? '#ffffff' : '#0f172a',
          pointBorderWidth: 2,
          tension: 0.36,
          order: 1
        }
      ];
    }

    if (viewMode === 'alpha') {
      return [
        {
          label: 'Consolidated Valuation',
          data: filteredPoints.map(p => p.total),
          borderColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return cyanColor;
            const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            g.addColorStop(0, primaryColor);
            g.addColorStop(0.5, cyanColor);
            g.addColorStop(1, secondaryColor);
            return g;
          },
          borderWidth: 2.75,
          backgroundColor: (context: any) => {
            const { ctx, chartArea } = context.chart;
            const topY = chartArea ? chartArea.top : 0;
            const botY = chartArea ? chartArea.bottom : 240;
            const grad = ctx.createLinearGradient(0, topY, 0, botY);
            grad.addColorStop(0, isLight ? 'rgba(5, 150, 105, 0.24)' : 'rgba(16, 185, 129, 0.28)');
            grad.addColorStop(0.65, isLight ? 'rgba(2, 132, 199, 0.10)' : 'rgba(56, 189, 248, 0.10)');
            grad.addColorStop(1, 'rgba(99, 102, 241, 0.02)');
            return grad;
          },
          fill: '+1',
          pointRadius: (ctx: any) => (ctx.dataIndex === lastIdx ? 5.5 : 0),
          pointHoverRadius: 6.5,
          pointBackgroundColor: secondaryColor,
          pointBorderColor: isLight ? '#ffffff' : '#0f172a',
          pointBorderWidth: 2,
          tension: 0.36,
          order: 1
        },
        {
          label: 'Cost Basis (Capital Invested)',
          data: filteredPoints.map(p => p.invested || 0),
          borderColor: peakAmberColor,
          borderWidth: 2,
          borderDash: [5, 4],
          backgroundColor: isLight ? 'rgba(180, 83, 9, 0.05)' : 'rgba(245, 158, 11, 0.06)',
          fill: true,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointBackgroundColor: peakAmberColor,
          tension: 0.25,
          order: 2
        }
      ];
    }

    // Default: Total Valuation — Multi-stop Indigo -> Cyan -> Emerald (or Amber -> Rose) curve
    return [
      {
        label: 'Consolidated Valuation',
        data: filteredPoints.map(p => p.total),
        borderColor: (context: any) => {
          const { ctx, chartArea } = context.chart;
          if (!chartArea) return cyanColor;
          const g = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
          if (isLight) {
            g.addColorStop(0, '#7c1d26');
            g.addColorStop(0.5, '#0284c7');
            g.addColorStop(1, isGainPeriod ? '#059669' : '#be123c');
          } else if (isGainPeriod) {
            g.addColorStop(0, '#818cf8');
            g.addColorStop(0.45, '#22d3ee');
            g.addColorStop(1, '#10b981');
          } else {
            g.addColorStop(0, '#818cf8');
            g.addColorStop(0.5, '#f59e0b');
            g.addColorStop(1, '#fb7185');
          }
          return g;
        },
        borderWidth: 2.8,
        backgroundColor: (context: any) => {
          const { ctx, chartArea } = context.chart;
          const topY = chartArea ? chartArea.top : 0;
          const botY = chartArea ? chartArea.bottom : 240;
          const grad = ctx.createLinearGradient(0, topY, 0, botY);
          if (isLight) {
            grad.addColorStop(0, 'rgba(2, 132, 199, 0.24)');
            grad.addColorStop(0.55, 'rgba(124, 29, 38, 0.08)');
            grad.addColorStop(1, 'rgba(5, 150, 105, 0)');
          } else if (isGainPeriod) {
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.30)');
            grad.addColorStop(0.48, 'rgba(99, 102, 241, 0.14)');
            grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          } else {
            grad.addColorStop(0, 'rgba(245, 158, 11, 0.26)');
            grad.addColorStop(0.55, 'rgba(251, 113, 133, 0.10)');
            grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
          }
          return grad;
        },
        fill: true,
        pointRadius: (ctx: any) => {
          if (ctx.dataIndex === lastIdx) return 5.5;
          if (ctx.dataIndex === peakIdx && peakIdx !== lastIdx) return 4.5;
          return 0;
        },
        pointHoverRadius: 7,
        pointBackgroundColor: (ctx: any) =>
          ctx.dataIndex === peakIdx && ctx.dataIndex !== lastIdx
            ? peakAmberColor
            : isGainPeriod
              ? secondaryColor
              : lossRoseColor,
        pointBorderColor: isLight ? '#ffffff' : '#0f172a',
        pointBorderWidth: 2,
        tension: 0.36,
        order: 1
      }
    ];
  }, [filteredPoints, viewMode, primaryColor, secondaryColor, cyanColor, violetColor, peakAmberColor, lossRoseColor, isGainPeriod, isLight, metrics.highIdx]);

  // Subtle luminous glow behind curves to match D3 live widget neon warmth
  const lineGlowPlugin = useMemo(() => ({
    id: 'vaultraLineGlow',
    beforeDatasetsDraw: (chart: any) => {
      const { ctx } = chart;
      ctx.save();
      ctx.shadowColor = isLight
        ? 'rgba(2, 132, 199, 0.18)'
        : isGainPeriod
          ? 'rgba(34, 211, 238, 0.38)'
          : 'rgba(245, 158, 11, 0.34)';
      ctx.shadowBlur = isLight ? 6 : 12;
      ctx.shadowOffsetY = 2;
    },
    afterDatasetsDraw: (chart: any) => {
      chart.ctx.restore();
    }
  }), [isLight, isGainPeriod]);

  // Chart configuration options
  const options = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    layout: {
      padding: {
        top: 8,
        right: 12,
        bottom: 4,
        left: 4
      }
    },
    animation: {
      duration: 400,
      easing: 'easeOutQuart' as const
    },
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(15, 18, 26, 0.96)',
        titleColor: isLight ? '#0f172a' : '#cbd5e1',
        titleFont: { family: 'JetBrains Mono, monospace', size: 11, weight: 'bold' as const },
        bodyColor: isLight ? '#334155' : '#f1f5f9',
        bodyFont: { family: 'JetBrains Mono, monospace', size: 11 },
        borderColor: isLight ? '#E2E8F0' : 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        padding: 12,
        boxPadding: 6,
        usePointStyle: true,
        callbacks: {
          title: function(items: any[]) {
            if (!items.length) return '';
            const idx = items[0].dataIndex;
            const pt = filteredPoints[idx];
            if (!pt) return items[0].label;
            const d = parseDateSafe(pt.date);
            if (!d) return pt.date;
            const hasExplicitDay = pt.date.includes('-') || pt.date.includes('/');
            if (hasExplicitDay) {
              return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            }
            return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
          },
          label: function(context: any) {
            let label = context.dataset.label || '';
            if (label) label += ': ';
            if (context.parsed.y !== null) {
              label += formatCurrency(context.parsed.y);
            }
            return label;
          }
        }
      }
    },
    scales: {
      x: {
        grid: {
          display: false,
          drawBorder: false
        },
        ticks: {
          color: isLight ? '#4B5563' : '#8f9ba8',
          font: { family: 'JetBrains Mono, monospace', size: 11 },
          maxTicksLimit: 7
        }
      },
      y: {
        grid: {
          color: isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.07)',
          drawBorder: false
        },
        ticks: {
          color: isLight ? '#4B5563' : '#8f9ba8',
          font: { family: 'JetBrains Mono, monospace', size: 11 },
          callback: function(value: any) {
            const num = Number(value);
            if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
            if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
            return `₹${num.toLocaleString('en-IN')}`;
          }
        }
      }
    },
    onHover: (_evt: any, elements: any[]) => {
      const nextIdx = elements && elements.length > 0 ? elements[0].index : null;
      setHoveredIndex(prev => (prev === nextIdx ? prev : nextIdx));
    },
    interaction: {
      mode: 'index' as const,
      axis: 'x' as const,
      intersect: false
    }
  }), [isLight, filteredPoints]);

  const chartDataObj = useMemo(() => ({ labels: chartLabels, datasets }), [chartLabels, datasets]);

  // Daily P&L Calendar Heatmap (D3.js scaleDiverging + utcDays + timeFormat)
  const calendarHeatmap = useMemo(() => {
    const isDailyDateStr = (raw: string) => {
      if (!raw) return false;
      const trimmed = raw.trim();
      if (/^[A-Za-z]{3}\s+['’]?\d{2}$/.test(trimmed)) return false;
      return /\d{4}-\d{2}-\d{2}/.test(trimmed) || trimmed.includes('/') || /\b\d{1,2}\b.*\b\d{4}\b/.test(trimmed);
    };

    const utcKeyFmt = d3.utcFormat('%Y-%m-%d');
    const tooltipDateFmt = d3.timeFormat('%a, %d %b %Y');
    const monthFmt = d3.timeFormat('%b');

    const dailyMap = new Map<string, { utcDate: Date; total: number; invested: number }>();
    filteredPoints.forEach(pt => {
      if (!isDailyDateStr(pt.date)) return;
      const parsed = parseDateSafe(pt.date);
      if (!parsed) return;
      const utcDate = new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
      dailyMap.set(utcKeyFmt(utcDate), {
        utcDate,
        total: pt.total,
        invested: pt.invested || 0,
      });
    });

    const sortedDays = Array.from(dailyMap.values()).sort(
      (a, b) => a.utcDate.getTime() - b.utcDate.getTime()
    );

    if (sortedDays.length < 2) {
      return null;
    }

    const pnlByDay = new Map<string, { pnl: number; pct: number }>();
    let winDays = 0;
    let lossDays = 0;
    let maxAbs = 0;

    for (let i = 1; i < sortedDays.length; i++) {
      const prev = sortedDays[i - 1];
      const curr = sortedDays[i];
      const deltaTotal = curr.total - prev.total;
      const deltaInvested = curr.invested > 0 && prev.invested > 0 ? curr.invested - prev.invested : 0;
      const pnl = deltaTotal - deltaInvested;
      const pct = prev.total > 0 ? (pnl / prev.total) * 100 : 0;
      const key = utcKeyFmt(curr.utcDate);
      pnlByDay.set(key, { pnl, pct });
      if (pnl > 0) winDays += 1;
      else if (pnl < 0) lossDays += 1;
      if (Math.abs(pnl) > maxAbs) maxAbs = Math.abs(pnl);
    }

    if (pnlByDay.size === 0) {
      return null;
    }

    const firstDataUtc = sortedDays[1].utcDate;
    const lastDataUtc = sortedDays[sortedDays.length - 1].utcDate;
    // Cap visible calendar span to at most 53 weeks ending at lastDataUtc so cells remain crisp
    const maxSpanStart = d3.utcWeek.offset(lastDataUtc, -52);
    const effectiveStart = firstDataUtc > maxSpanStart ? firstDataUtc : maxSpanStart;
    const gridStart = d3.utcWeek.floor(effectiveStart);
    const days = d3.utcDays(gridStart, d3.utcDay.offset(lastDataUtc, 1));

    const safeMax = Math.max(maxAbs, 1);
    const lossDeep = isLight ? '#9f1239' : '#f43f5e';
    const lossSoft = isLight ? '#e11d48' : '#fb7185';
    const neutralStop = isLight ? '#e7dfd3' : '#253147';
    const profitTeal = isLight ? '#0d9488' : '#22d3ee';
    const profitStop = isLight ? '#059669' : '#10b981';

    const colorScale = d3
      .scaleDiverging<string>(d3.piecewise(d3.interpolateRgb, [lossDeep, lossSoft, neutralStop, profitTeal, profitStop]))
      .domain([-safeMax, 0, safeMax])
      .clamp(true);

    const cellSize = 11;
    const cellGap = 3;
    const cellStep = cellSize + cellGap;
    const leftPad = 28;
    const topPad = 20;
    const rightPad = 8;
    const bottomPad = 6;

    const totalWeeks = d3.utcWeek.count(gridStart, lastDataUtc) + 1;
    const svgWidth = Math.max(leftPad + totalWeeks * cellStep + rightPad, 320);
    const svgHeight = topPad + 7 * cellStep + bottomPad;

    const monthLabels: { weekIdx: number; label: string; x: number }[] = [];
    let lastMonth = -1;

    const cells = days.map(utcDay => {
      const weekIdx = d3.utcWeek.count(gridStart, utcDay);
      const dayOfWeek = utcDay.getUTCDay(); // 0=Sun..6=Sat
      const x = leftPad + weekIdx * cellStep;
      const y = topPad + dayOfWeek * cellStep;
      const key = utcKeyFmt(utcDay);
      const entry = pnlByDay.get(key) || null;
      const localDate = new Date(utcDay.getUTCFullYear(), utcDay.getUTCMonth(), utcDay.getUTCDate());

      if (utcDay.getUTCMonth() !== lastMonth && dayOfWeek === 0) {
        lastMonth = utcDay.getUTCMonth();
        monthLabels.push({ weekIdx, label: monthFmt(localDate), x });
      }

      return {
        key,
        x,
        y,
        xPct: ((x + cellSize / 2) / svgWidth) * 100,
        yPct: (y / svgHeight) * 100,
        dateLabel: tooltipDateFmt(localDate),
        pnl: entry ? entry.pnl : null,
        pct: entry ? entry.pct : null,
        fill: entry ? colorScale(entry.pnl) : undefined,
      };
    });

    return {
      cells,
      monthLabels,
      svgWidth,
      svgHeight,
      cellSize,
      leftPad,
      topPad,
      cellStep,
      winDays,
      lossDays,
      totalDays: pnlByDay.size,
      maxAbs: safeMax,
      colorScale,
    };
  }, [filteredPoints, isLight]);

  const isLoading = loading || (allPoints.length === 0 && !summary?.totalValue);
  const hasEnoughHistory = filteredPoints.length >= 2;

  const formatDateDisplay = useCallback((dateStr: string) => {
    if (!dateStr) return '';
    const d = parseDateSafe(dateStr);
    if (!d) return dateStr;
    const hasExplicitDay = dateStr.includes('-') || dateStr.includes('/');
    if (hasExplicitDay) {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }, []);

  return (
    <div className={`valuation-growth-card ${isGainPeriod ? 'is-gain' : 'is-drawdown'}`} data-mode={viewMode}>
      {/* ── Top Bar: Title, Context Tag & View Switchers ── */}
      <div className="valuation-card-header">
        <div className="valuation-title-group">
          <div className="valuation-title-row">
            <span className="valuation-icon-badge" aria-hidden="true">
              <TrendingUp size={15} />
            </span>
            <h3 className="valuation-card-title">
              Consolidated Asset Valuation Growth
            </h3>
          </div>
          <p className="valuation-card-subtitle">
            Cross-vault compounding equity and mutual fund valuation curve
          </p>
        </div>

        {/* View Mode & Timeframe Controls */}
        <div role="presentation" className="valuation-controls-row" onClick={e => e.stopPropagation()}>
          {/* View Mode Selector */}
          <div className="valuation-mode-switch" role="tablist" aria-label="Valuation perspective">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'total'}
              className={`mode-pill-btn ${viewMode === 'total' ? 'active' : ''}`}
              data-mode="total"
              onClick={() => setViewMode('total')}
              title="Consolidated total portfolio valuation"
            >
              <TrendingUp size={11} aria-hidden="true" /> Consolidated
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'split'}
              className={`mode-pill-btn ${viewMode === 'split' ? 'active' : ''}`}
              data-mode="split"
              onClick={() => setViewMode('split')}
              title="Split direct equities vs mutual funds"
            >
              <Layers size={11} aria-hidden="true" /> Asset Split
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'alpha'}
              className={`mode-pill-btn ${viewMode === 'alpha' ? 'active' : ''}`}
              data-mode="alpha"
              onClick={() => setViewMode('alpha')}
              title="Valuation vs invested capital spread"
            >
              <ShieldCheck size={11} aria-hidden="true" /> Alpha Spread
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendar'}
              className={`mode-pill-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              data-mode="calendar"
              onClick={() => setViewMode('calendar')}
              title="Daily P&L calendar heatmap"
            >
              <CalendarDays size={11} aria-hidden="true" /> Daily P&amp;L
            </button>
          </div>

          {/* Timeframe Selector */}
          <div className="valuation-timeframe-switch" role="tablist" aria-label="Timeframe intervals">
            {(['1M', '6M', '1Y', '3Y', 'ALL'] as PnLTimeframe[]).map(tf => {
              const isActive = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`timeframe-pill-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setTimeframe(tf)}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Interactive Telemetry HUD Strip ── */}
      <div className="valuation-hud-strip">
        {/* Metric 1: Valuation at Inspected Point */}
        <div className="hud-metric-tile hud-cyan">
          <div className="hud-tile-top">
            <span className="hud-tile-dot" aria-hidden="true" />
            <span className="hud-tile-label">
              {hoveredIndex !== null ? 'Inspected NAV' : 'Portfolio NAV'}
            </span>
          </div>
          <div className="hud-tile-value mono">
            {formatCurrency(activePt ? activePt.total : metrics.currentVal)}
          </div>
          <div className="hud-tile-subtext">
            {activePt?.date ? formatDateDisplay(activePt.date) : (metrics.endDate || 'Current NAV')}
          </div>
        </div>

        {/* Metric 2: Period Delta */}
        <div className={`hud-metric-tile ${activeDelta.isPos ? 'hud-emerald' : 'hud-rose'}`}>
          <div className="hud-tile-top">
            <span className="hud-tile-dot" aria-hidden="true" />
            <span className="hud-tile-label">
              {timeframe} Return
            </span>
            <span className={`hud-tile-pill mono ${activeDelta.isPos ? 'profit' : 'loss'}`}>
              {activeDelta.isPos ? '+' : ''}{activeDelta.pct.toFixed(2)}%
            </span>
          </div>
          <div className={`hud-tile-value mono ${activeDelta.isPos ? 'profit' : 'loss'}`}>
            {activeDelta.isPos ? (
              <ArrowUpRight size={15} style={{ display: 'inline', verticalAlign: 'text-bottom' }} aria-hidden="true" />
            ) : (
              <ArrowDownRight size={15} style={{ display: 'inline', verticalAlign: 'text-bottom' }} aria-hidden="true" />
            )}
            {activeDelta.isPos ? '+' : ''}{formatCurrency(activeDelta.val)}
          </div>
          <div className={`hud-tile-subtext ${activeDelta.isPos ? 'profit' : 'loss'}`}>
            Period net delta
          </div>
        </div>

        {/* Metric 3: Unrealized Wealth Creation (Alpha) */}
        <div className={`hud-metric-tile hide-mobile ${metrics.unrealizedAlpha >= 0 ? 'hud-violet' : 'hud-rose'}`}>
          <div className="hud-tile-top">
            <span className="hud-tile-dot" aria-hidden="true" />
            <span className="hud-tile-label">Total Gain</span>
            {metrics.investedBasis > 0 && (
              <span className={`hud-tile-pill mono ${metrics.alphaPct >= 0 ? 'violet' : 'loss'}`}>
                {metrics.alphaPct >= 0 ? '+' : ''}{metrics.alphaPct.toFixed(1)}%
              </span>
            )}
          </div>
          <div className={`hud-tile-value mono ${metrics.unrealizedAlpha >= 0 ? 'violet' : 'loss'}`}>
            {metrics.unrealizedAlpha >= 0 ? '+' : ''}{formatCurrency(metrics.unrealizedAlpha)}
          </div>
          <div className="hud-tile-subtext mono">
            Basis: {formatCurrency(metrics.investedBasis)}
          </div>
        </div>

        {/* Metric 4: Watermark Band & Peak */}
        <div className="hud-metric-tile hide-mobile hud-amber">
          <div className="hud-tile-top">
            <span className="hud-tile-dot" aria-hidden="true" />
            <span className="hud-tile-label">Range</span>
            <span className="hud-tile-pill amber mono">
              Peak ₹{(metrics.high / 100000).toFixed(1)}L
            </span>
          </div>
          <div className="hud-tile-value mono amber">
            ₹{(metrics.low / 100000).toFixed(1)}L – ₹{(metrics.high / 100000).toFixed(1)}L
          </div>
          <div className="hud-range-bar-row">
            <div className="hud-range-track" aria-hidden="true">
              <div className="hud-range-fill" style={{ width: `${Math.max(8, metrics.rangePosPct)}%` }} />
            </div>
            <span className="hud-tile-subtext">
              {metrics.cagr > 0 ? `${metrics.cagr.toFixed(1)}% CAGR` : metrics.highDate}
            </span>
          </div>
        </div>
      </div>

      {/* ── Chart Canvas Stage ── */}
      <div 
        className="valuation-chart-canvas-wrap"
        onMouseLeave={() => {
          setHoveredIndex(null);
          setHoveredCell(null);
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') setHoveredCell(null);
        }}
      >
        {isLoading ? (
          <div className="valuation-chart-loading">
            <div className="skeleton-line-placeholder" />
            <span>Assembling consolidated multi-vault valuation stream…</span>
          </div>
        ) : viewMode === 'calendar' ? (
          !calendarHeatmap ? (
            <div className="valuation-chart-loading pnl-calendar-empty" style={{ gap: '8px', textAlign: 'center', padding: '24px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                No Daily P&amp;L Series Available
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', maxWidth: '440px', lineHeight: 1.5 }}>
                The Daily P&amp;L Calendar Heatmap requires at least 2 consecutive daily valuation snapshots.
                Monthly or single-day summaries cannot be plotted as daily cells.
              </div>
            </div>
          ) : (
            <div className="pnl-calendar-stage">
              <div className="pnl-calendar-svg-wrap">
                <svg
                  className="pnl-calendar-svg"
                  viewBox={`0 0 ${calendarHeatmap.svgWidth} ${calendarHeatmap.svgHeight}`}
                  preserveAspectRatio="xMidYMid meet"
                  role="img"
                  aria-label="Daily P&L Calendar Heatmap"
                >
                  {/* Month labels */}
                  {calendarHeatmap.monthLabels.map(m => (
                    <text
                      key={`${m.label}-${m.weekIdx}`}
                      x={m.x}
                      y={12}
                      className="pnl-calendar-axis-label"
                    >
                      {m.label}
                    </text>
                  ))}

                  {/* Day-of-week labels (Mon, Wed, Fri) */}
                  {[
                    { day: 1, label: 'Mon' },
                    { day: 3, label: 'Wed' },
                    { day: 5, label: 'Fri' },
                  ].map(d => (
                    <text
                      key={d.label}
                      x={0}
                      y={calendarHeatmap.topPad + d.day * calendarHeatmap.cellStep + calendarHeatmap.cellSize - 2}
                      className="pnl-calendar-axis-label"
                    >
                      {d.label}
                    </text>
                  ))}

                  {/* Daily P&L cells */}
                  {calendarHeatmap.cells.map(cell => (
                    <rect
                      key={cell.key}
                      x={cell.x}
                      y={cell.y}
                      width={calendarHeatmap.cellSize}
                      height={calendarHeatmap.cellSize}
                      rx={2.5}
                      ry={2.5}
                      tabIndex={cell.pnl !== null ? 0 : -1}
                      className={`pnl-calendar-cell ${cell.pnl === null ? 'is-empty' : 'has-data'} ${hoveredCell?.key === cell.key ? 'is-active' : ''}`}
                      style={cell.fill ? { fill: cell.fill } : undefined}
                      aria-label={
                        cell.pnl !== null
                          ? `${cell.dateLabel}: ${cell.pnl >= 0 ? '+' : ''}${formatCurrency(cell.pnl)}`
                          : `${cell.dateLabel}: No snapshot`
                      }
                      onMouseEnter={() =>
                        setHoveredCell({
                          key: cell.key,
                          dateLabel: cell.dateLabel,
                          pnl: cell.pnl,
                          pct: cell.pct,
                          xPct: cell.xPct,
                          yPct: cell.yPct,
                        })
                      }
                      onFocus={() =>
                        setHoveredCell({
                          key: cell.key,
                          dateLabel: cell.dateLabel,
                          pnl: cell.pnl,
                          pct: cell.pct,
                          xPct: cell.xPct,
                          yPct: cell.yPct,
                        })
                      }
                      onBlur={() => setHoveredCell(null)}
                    />
                  ))}
                </svg>

                {hoveredCell && (
                  <div
                    className="pnl-calendar-tooltip"
                    role="status"
                    style={{
                      left: `${Math.min(Math.max(hoveredCell.xPct, 12), 88)}%`,
                      top: `${Math.max(hoveredCell.yPct - 4, 4)}%`,
                    }}
                  >
                    <div className="pnl-calendar-tooltip-date">{hoveredCell.dateLabel}</div>
                    {hoveredCell.pnl !== null ? (
                      <div className={`pnl-calendar-tooltip-val mono ${hoveredCell.pnl >= 0 ? 'profit' : 'loss'}`}>
                        {hoveredCell.pnl >= 0 ? '+' : ''}
                        {formatCurrency(hoveredCell.pnl)}
                        {hoveredCell.pct !== null && (
                          <span className="pnl-calendar-tooltip-pct">
                            {' '}({hoveredCell.pct >= 0 ? '+' : ''}{hoveredCell.pct.toFixed(2)}%)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="pnl-calendar-tooltip-empty">No snapshot recorded</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        ) : !hasEnoughHistory ? (
          <div className="valuation-chart-loading" style={{ gap: '8px', textAlign: 'center', padding: '24px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Collecting Daily Valuation Snapshots ({filteredPoints.length} / 2 Days Recorded)
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', maxWidth: '440px', lineHeight: 1.5 }}>
              Today&apos;s live snapshot ({formatCurrency(metrics.currentVal)}) has been saved to your local vault.
              Real historical curves will render automatically once 2+ trading days are recorded.
            </div>
          </div>
        ) : (
          <Line 
            ref={chartRef} 
            options={options} 
            data={chartDataObj}
            plugins={[lineGlowPlugin]}
          />
        )}
      </div>

      {/* ── Footer Micro-Bar: Legend & Details Shortcut ── */}
      <div className="valuation-footer-strip">
        <div className="valuation-legend-group">
          {viewMode === 'total' && (
            <>
              <div className="legend-chip">
                <span className="legend-dot total-grad" />
                <span className="legend-txt">Combined Multi-Vault Net Worth</span>
              </div>
              {filteredPoints.length >= 2 && (
                <div className="legend-chip">
                  <span className="legend-dot peak" />
                  <span className="legend-txt mono">Peak: ₹{(metrics.high / 100000).toFixed(1)}L ({metrics.highDate})</span>
                </div>
              )}
            </>
          )}
          {viewMode === 'split' && (
            <>
              <div className="legend-chip">
                <span className="legend-dot equity" />
                <span className="legend-txt">Direct Equities ({activePt ? ((activePt.equity || 0) / Math.max(activePt.total, 1) * 100).toFixed(1) : 0}%)</span>
              </div>
              <div className="legend-chip">
                <span className="legend-dot mf" />
                <span className="legend-txt">Mutual Funds ({activePt ? ((activePt.mutual_fund || 0) / Math.max(activePt.total, 1) * 100).toFixed(1) : 0}%)</span>
              </div>
            </>
          )}
          {viewMode === 'alpha' && (
            <>
              <div className="legend-chip">
                <span className="legend-dot total" />
                <span className="legend-txt">Mark-to-Market Valuation</span>
              </div>
              <div className="legend-chip">
                <span className="legend-dot cost" />
                <span className="legend-txt">Cumulative Invested Cost</span>
              </div>
            </>
          )}
          {viewMode === 'calendar' && (
            <>
              <div className="legend-chip">
                <span className="pnl-calendar-scale-bar" aria-hidden="true">
                  <span className="scale-stop loss" />
                  <span className="scale-stop neutral" />
                  <span className="scale-stop profit" />
                </span>
                <span className="legend-txt">Loss ↔ Flat ↔ Profit</span>
              </div>
              {calendarHeatmap && (
                <div className="legend-chip">
                  <span className="legend-txt mono">
                    {calendarHeatmap.winDays}W / {calendarHeatmap.lossDays}L ({calendarHeatmap.totalDays}d)
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {onOpenDetails && (
          <button
            type="button"
            className="valuation-details-btn"
            onClick={e => {
              e.stopPropagation();
              onOpenDetails();
            }}
            title="Inspect individual open positions, gainers, and asset breakdown"
          >
            Inspect Holdings &amp; Gainers <Maximize2 size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
