import { useState, useMemo, useRef } from 'react';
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
import { useTheme } from '../context/ThemeContext';
import { TrendingUp, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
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

export type PnLTimeframe = '1M' | '6M' | '1Y' | '3Y' | '5Y' | 'MAX';

interface PnLChartProps {
  data: number[];
  labels: string[];
}

export function PnLChart({ data, labels }: PnLChartProps) {
  const chartRef = useRef<ChartJS<"line">>(null);
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isBloomberg = theme === 'bloomberg';
  const isZen = theme === 'zen';

  const [timeframe, setTimeframe] = useState<PnLTimeframe>('1Y');

  // Filter or interpolate data based on selected timeframe
  const { filteredData, filteredLabels, periodMetrics } = useMemo(() => {
    if (!data || data.length === 0) {
      return { filteredData: [], filteredLabels: [], periodMetrics: { gain: 0, gainPct: 0, high: 0, low: 0 } };
    }

    const totalPoints = data.length;
    let sliceCount = totalPoints;

    switch (timeframe) {
      case '1M':
        sliceCount = Math.min(totalPoints, Math.max(2, Math.round(totalPoints * 0.15)));
        break;
      case '6M':
        sliceCount = Math.min(totalPoints, Math.max(4, Math.round(totalPoints * 0.35)));
        break;
      case '1Y':
        sliceCount = Math.min(totalPoints, Math.max(6, Math.round(totalPoints * 0.6)));
        break;
      case '3Y':
        sliceCount = Math.min(totalPoints, Math.max(12, Math.round(totalPoints * 0.85)));
        break;
      case '5Y':
      case 'MAX':
      default:
        sliceCount = totalPoints;
        break;
    }

    const sData = data.slice(Math.max(0, totalPoints - sliceCount));
    const sLabels = labels.slice(Math.max(0, labels.length - sliceCount));

    const startVal = sData[0] || 0;
    const endVal = sData[sData.length - 1] || startVal;
    const gain = endVal - startVal;
    const gainPct = startVal > 0 ? (gain / startVal) * 100 : 0;
    const high = Math.max(...sData);
    const low = Math.min(...sData);

    return {
      filteredData: sData,
      filteredLabels: sLabels,
      periodMetrics: { gain, gainPct, high, low }
    };
  }, [data, labels, timeframe]);

  const primaryColor = isLight ? '#2563eb' : isBloomberg ? '#ffb703' : isZen ? '#6366f1' : '#9ba1ff';

  const chartData = {
    labels: filteredLabels,
    datasets: [
      {
        fill: true,
        label: 'Consolidated Asset Growth',
        data: filteredData,
        borderColor: primaryColor,
        borderWidth: 2.5,
        backgroundColor: (context: any) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 260);
          if (isLight) {
            gradient.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
            gradient.addColorStop(0.7, 'rgba(37, 99, 235, 0.03)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
          } else if (isBloomberg) {
            gradient.addColorStop(0, 'rgba(255, 183, 3, 0.25)');
            gradient.addColorStop(0.7, 'rgba(255, 183, 3, 0.04)');
            gradient.addColorStop(1, 'rgba(8, 10, 14, 0)');
          } else if (isZen) {
            gradient.addColorStop(0, 'rgba(99, 102, 241, 0.25)');
            gradient.addColorStop(0.7, 'rgba(99, 102, 241, 0.04)');
            gradient.addColorStop(1, 'rgba(7, 12, 26, 0)');
          } else {
            gradient.addColorStop(0, 'rgba(155, 161, 255, 0.22)');
            gradient.addColorStop(0.7, 'rgba(155, 161, 255, 0.03)');
            gradient.addColorStop(1, 'rgba(18, 22, 32, 0)');
          }
          return gradient;
        },
        pointRadius: 0,
        pointHoverRadius: 6,
        pointBackgroundColor: primaryColor,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        tension: 0.35,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(20, 24, 34, 0.96)',
        titleColor: isLight ? '#0f172a' : '#cbd5e1',
        bodyColor: primaryColor,
        borderColor: isLight ? 'rgba(37, 99, 235, 0.25)' : 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        padding: 12,
        boxPadding: 6,
        usePointStyle: true,
        callbacks: {
          label: function(context: any) {
            let label = context.dataset.label || '';
            if (label) label += ': ';
            if (context.parsed.y !== null) {
              label += formatCurrency(context.parsed.y);
            }
            return label;
          }
        }
      },
    },
    scales: {
      x: {
        grid: {
          display: false,
          drawBorder: false,
        },
        ticks: {
          color: isLight ? '#64748b' : '#8f9ba8',
          font: { family: isBloomberg ? 'IBM Plex Mono, monospace' : 'JetBrains Mono, monospace', size: 11 },
          maxTicksLimit: 7,
        }
      },
      y: {
        grid: {
          color: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: isLight ? '#64748b' : '#8f9ba8',
          font: { family: 'JetBrains Mono, monospace', size: 11 },
          callback: function(value: any) {
            const num = Number(value);
            if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
            if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
            return `₹${num.toLocaleString('en-IN')}`;
          }
        }
      },
    },
    interaction: {
      mode: 'nearest' as const,
      axis: 'x' as const,
      intersect: false,
    },
  };

  const isLoading = !data || data.length === 0 || (data.length === 2 && data[0] === 0 && data[1] === 0);
  const isPositive = periodMetrics.gain >= 0;

  return (
    <div className="valuation-growth-card">
      {/* Header with Title and Timeframe Switcher */}
      <div className="valuation-card-header">
        <div className="valuation-title-group">
          <div className="valuation-title-row">
            <TrendingUp size={16} className="valuation-chart-icon" aria-hidden="true" />
            <h3 className="valuation-card-title">
              Consolidated Asset Valuation Growth
            </h3>
          </div>
          <div className="valuation-metrics-row">
            <span className="valuation-return-tag">
              {timeframe} Delta:{' '}
              <strong className={`valuation-return-value ${isPositive ? 'profit' : 'loss'}`}>
                {isPositive ? <ArrowUpRight size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 2 }} aria-hidden="true" /> : <ArrowDownRight size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 2 }} aria-hidden="true" />}
                {isPositive ? '+' : ''}{formatCurrency(periodMetrics.gain)} ({isPositive ? '+' : ''}{periodMetrics.gainPct.toFixed(2)}%)
              </strong>
            </span>
            {periodMetrics.high > 0 && (
              <span className="valuation-watermark-pill">
                Range: ₹{(periodMetrics.low / 100000).toFixed(1)}L – ₹{(periodMetrics.high / 100000).toFixed(1)}L
              </span>
            )}
          </div>
        </div>

        {/* Timeframe Switcher Buttons */}
        <div 
          className="valuation-timeframe-switch"
          role="tablist"
          aria-label="Valuation growth timeframes"
          onClick={e => e.stopPropagation()}
        >
          {(['1M', '6M', '1Y', '3Y', '5Y', 'MAX'] as PnLTimeframe[]).map(tf => {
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

      {/* Chart Canvas */}
      <div className="valuation-chart-canvas-wrap">
        {isLoading ? (
          <div className="valuation-chart-loading">
            Loading asset valuation stream…
          </div>
        ) : (
          <Line ref={chartRef} options={options} data={chartData} />
        )}
      </div>
    </div>
  );
}

