import { useState, useMemo, useRef, useCallback } from 'react';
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
export type PnLViewMode = 'total' | 'split' | 'alpha';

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
  const isBloomberg = theme === 'bloomberg';
  const isZen = theme === 'zen';
  const isSwiss = theme === 'swiss';
  const isFinancial = theme === 'financial';

  const [timeframe, setTimeframe] = useState<PnLTimeframe>('1Y');
  const [viewMode, setViewMode] = useState<PnLViewMode>('total');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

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
        investedBasis: liveInv,
        unrealizedAlpha: livePnl,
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
    let low = Infinity;
    let lowDate = '';

    filteredPoints.forEach(pt => {
      if (pt.total > high) {
        high = pt.total;
        highDate = pt.date;
      }
      if (pt.total < low) {
        low = pt.total;
        lowDate = pt.date;
      }
    });

    const investedBasis = endPt.invested || (summary?.totalInvested) || 0;
    const unrealizedAlpha = currentVal - investedBasis;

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
      low: low === Infinity ? currentVal : low,
      lowDate: formatDateStr(lowDate),
      investedBasis,
      unrealizedAlpha,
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

  // Theme-aware palette colors
  const primaryColor = isSwiss ? '#000000' : isFinancial ? '#059669' : isLight ? '#2563eb' : isBloomberg ? '#ffb703' : isZen ? '#0a84ff' : '#9ba1ff';
  const secondaryColor = isSwiss ? '#B38B6D' : isFinancial ? '#2563EB' : isLight ? '#059669' : '#10b981'; // Direct Equities
  const benchmarkColor = isSwiss ? '#808080' : isFinancial ? '#9CA3AF' : isLight ? '#94a3b8' : '#64748b'; // Cost Basis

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

  // Build Chart.js datasets based on view mode
  const datasets = useMemo(() => {
    if (filteredPoints.length === 0) return [];

    if (viewMode === 'split') {
      // Direct Equities vs Mutual Funds
      return [
        {
          label: 'Direct Equities',
          data: filteredPoints.map(p => p.equity || 0),
          borderColor: secondaryColor,
          borderWidth: 2.2,
          backgroundColor: (context: any) => {
            if (isSwiss) return 'rgba(179, 139, 109, 0.08)';
            const ctx = context.chart.ctx;
            const grad = ctx.createLinearGradient(0, 0, 0, 260);
            grad.addColorStop(0, 'rgba(16, 185, 129, 0.20)');
            grad.addColorStop(0.7, 'rgba(16, 185, 129, 0.02)');
            grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
            return grad;
          },
          fill: true,
          pointRadius: (ctx: any) => (ctx.dataIndex === filteredPoints.length - 1 ? 5 : 0),
          pointHoverRadius: 6,
          pointBackgroundColor: secondaryColor,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          tension: 0.35,
          order: 2
        },
        {
          label: 'Mutual Funds',
          data: filteredPoints.map(p => p.mutual_fund || 0),
          borderColor: primaryColor,
          borderWidth: 2.2,
          backgroundColor: (context: any) => {
            if (isSwiss) return 'rgba(0, 0, 0, 0.04)';
            const ctx = context.chart.ctx;
            const grad = ctx.createLinearGradient(0, 0, 0, 260);
            grad.addColorStop(0, 'rgba(155, 161, 255, 0.20)');
            grad.addColorStop(0.7, 'rgba(155, 161, 255, 0.02)');
            grad.addColorStop(1, 'rgba(155, 161, 255, 0)');
            return grad;
          },
          fill: true,
          pointRadius: (ctx: any) => (ctx.dataIndex === filteredPoints.length - 1 ? 5 : 0),
          pointHoverRadius: 6,
          pointBackgroundColor: primaryColor,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          tension: 0.35,
          order: 1
        }
      ];
    }

    if (viewMode === 'alpha') {
      // Valuation vs Cost Basis Benchmark
      return [
        {
          label: 'Consolidated Valuation',
          data: filteredPoints.map(p => p.total),
          borderColor: primaryColor,
          borderWidth: 2.5,
          backgroundColor: (context: any) => {
            if (isSwiss) return 'rgba(0, 0, 0, 0.04)';
            const ctx = context.chart.ctx;
            const grad = ctx.createLinearGradient(0, 0, 0, 260);
            grad.addColorStop(0, 'rgba(155, 161, 255, 0.25)');
            grad.addColorStop(0.7, 'rgba(155, 161, 255, 0.04)');
            grad.addColorStop(1, 'rgba(155, 161, 255, 0)');
            return grad;
          },
          fill: '+1', // Fill down to dataset index 1 (Cost basis)
          pointRadius: (ctx: any) => (ctx.dataIndex === filteredPoints.length - 1 ? 5 : 0),
          pointHoverRadius: 6,
          pointBackgroundColor: primaryColor,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          tension: 0.35,
          order: 1
        },
        {
          label: 'Cost Basis (Capital Invested)',
          data: filteredPoints.map(p => p.invested || 0),
          borderColor: benchmarkColor,
          borderWidth: 1.8,
          borderDash: [5, 4],
          backgroundColor: 'transparent',
          fill: false,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointBackgroundColor: benchmarkColor,
          tension: 0.2,
          order: 2
        }
      ];
    }

    // Default: Total Valuation
    return [
      {
        label: 'Consolidated Valuation',
        data: filteredPoints.map(p => p.total),
        borderColor: primaryColor,
        borderWidth: 2.5,
        backgroundColor: (context: any) => {
          if (isSwiss) return 'rgba(0, 0, 0, 0.04)';
          const ctx = context.chart.ctx;
          const grad = ctx.createLinearGradient(0, 0, 0, 260);
          grad.addColorStop(0, isLight ? 'rgba(37, 99, 235, 0.22)' : 'rgba(155, 161, 255, 0.24)');
          grad.addColorStop(0.7, isLight ? 'rgba(37, 99, 235, 0.03)' : 'rgba(155, 161, 255, 0.04)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          return grad;
        },
        fill: true,
        pointRadius: (ctx: any) => (ctx.dataIndex === filteredPoints.length - 1 ? 5 : 0),
        pointHoverRadius: 6,
        pointBackgroundColor: primaryColor,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        tension: 0.35,
        order: 1
      }
    ];
  }, [filteredPoints, viewMode, primaryColor, secondaryColor, benchmarkColor, isLight, isSwiss]);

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
        backgroundColor: (isSwiss || isFinancial) ? '#FFFFFF' : isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(15, 18, 26, 0.96)',
        titleColor: isSwiss ? '#000000' : isFinancial ? '#1F2937' : isLight ? '#0f172a' : '#cbd5e1',
        titleFont: { family: isSwiss ? '"Helvetica Neue", Helvetica, Arial, sans-serif' : 'JetBrains Mono, monospace', size: 11, weight: 'bold' as const },
        bodyColor: (isSwiss || isFinancial) ? '#4B5563' : isLight ? '#334155' : '#f1f5f9',
        bodyFont: { family: isSwiss ? '"Helvetica Neue", Helvetica, Arial, sans-serif' : 'JetBrains Mono, monospace', size: 11 },
        borderColor: isSwiss ? '#000000' : isFinancial ? '#E5E7EB' : isLight ? 'rgba(37, 99, 235, 0.25)' : 'rgba(255, 255, 255, 0.12)',
        borderWidth: isSwiss ? 2 : 1,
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
          color: (isLight || isSwiss || isFinancial) ? '#4B5563' : '#8f9ba8',
          font: { family: isSwiss ? '"Helvetica Neue", Helvetica, Arial, sans-serif' : isBloomberg ? 'IBM Plex Mono, monospace' : 'JetBrains Mono, monospace', size: 11 },
          maxTicksLimit: 7
        }
      },
      y: {
        grid: {
          color: (isLight || isSwiss || isFinancial) ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.05)',
          drawBorder: false
        },
        ticks: {
          color: (isLight || isSwiss || isFinancial) ? '#4B5563' : '#8f9ba8',
          font: { family: isSwiss ? '"Helvetica Neue", Helvetica, Arial, sans-serif' : 'JetBrains Mono, monospace', size: 11 },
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
  }), [isLight, isBloomberg, isSwiss, filteredPoints]);

  const chartDataObj = useMemo(() => ({ labels: chartLabels, datasets }), [chartLabels, datasets]);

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
    <div className="valuation-growth-card">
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
        <div className="valuation-controls-row" onClick={e => e.stopPropagation()}>
          {/* View Mode Selector */}
          <div className="valuation-mode-switch" role="tablist" aria-label="Valuation perspective">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'total'}
              className={`mode-pill-btn ${viewMode === 'total' ? 'active' : ''}`}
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
              onClick={() => setViewMode('alpha')}
              title="Valuation vs invested capital spread"
            >
              <ShieldCheck size={11} aria-hidden="true" /> Alpha Spread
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
        <div className="hud-metric-tile">
          <div className="hud-tile-label">
            {hoveredIndex !== null ? 'Inspected Point' : 'Live Portfolio Valuation'}
          </div>
          <div className="hud-tile-value mono">
            {formatCurrency(activePt ? activePt.total : metrics.currentVal)}
          </div>
          <div className="hud-tile-subtext">
            {activePt?.date ? formatDateDisplay(activePt.date) : (metrics.endDate || 'Current NAV')}
          </div>
        </div>

        {/* Metric 2: Period Delta */}
        <div className="hud-metric-tile">
          <div className="hud-tile-label">
            {timeframe} Trajectory Return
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
            {activeDelta.isPos ? '+' : ''}{activeDelta.pct.toFixed(2)}% over period
          </div>
        </div>

        {/* Metric 3: Unrealized Wealth Creation (Alpha) */}
        <div className="hud-metric-tile hide-mobile">
          <div className="hud-tile-label">Unrealized Capital Wealth</div>
          <div className="hud-tile-value mono" style={{ color: metrics.unrealizedAlpha >= 0 ? 'var(--color-accent-2)' : 'var(--loss-red, #ef4444)' }}>
            {metrics.unrealizedAlpha >= 0 ? '+' : ''}{formatCurrency(metrics.unrealizedAlpha)}
          </div>
          <div className="hud-tile-subtext mono">
            Invested Basis: {formatCurrency(metrics.investedBasis)}
          </div>
        </div>

        {/* Metric 4: Watermark Band & Peak */}
        <div className="hud-metric-tile hide-mobile">
          <div className="hud-tile-label">Trajectory Range &amp; Peak</div>
          <div className="hud-tile-value mono" style={{ color: 'var(--text-secondary)' }}>
            ₹{(metrics.low / 100000).toFixed(1)}L to ₹{(metrics.high / 100000).toFixed(1)}L
          </div>
          <div className="hud-tile-subtext">
            {metrics.cagr > 0 ? (
              <span style={{ color: 'var(--color-accent)' }}>{metrics.cagr.toFixed(1)}% p.a. CAGR</span>
            ) : (
              <span>Peak: ₹{(metrics.high / 100000).toFixed(1)}L ({metrics.highDate})</span>
            )}
          </div>
        </div>
      </div>

      {/* ── Chart Canvas Stage ── */}
      <div 
        className="valuation-chart-canvas-wrap"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {isLoading ? (
          <div className="valuation-chart-loading">
            <div className="skeleton-line-placeholder" />
            <span>Assembling consolidated multi-vault valuation stream…</span>
          </div>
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
          />
        )}
      </div>

      {/* ── Footer Micro-Bar: Legend & Details Shortcut ── */}
      <div className="valuation-footer-strip">
        <div className="valuation-legend-group">
          {viewMode === 'total' && (
            <div className="legend-chip">
              <span className="legend-dot total" />
              <span className="legend-txt">Combined Multi-Vault Net Worth</span>
            </div>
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
