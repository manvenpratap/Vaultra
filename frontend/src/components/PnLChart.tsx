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
import { TrendingUp } from 'lucide-react';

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

  const chartData = {
    labels: filteredLabels,
    datasets: [
      {
        fill: true,
        label: 'Consolidated Asset Growth',
        data: filteredData,
        borderColor: isLight ? '#2563eb' : isBloomberg ? '#ffb703' : isZen ? '#6366f1' : '#00f2fe',
        borderWidth: 3,
        backgroundColor: (context: any) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 260);
          if (isLight) {
            gradient.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
            gradient.addColorStop(0.6, 'rgba(37, 99, 235, 0.06)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
          } else if (isBloomberg) {
            gradient.addColorStop(0, 'rgba(255, 183, 3, 0.35)');
            gradient.addColorStop(0.7, 'rgba(255, 183, 3, 0.08)');
            gradient.addColorStop(1, 'rgba(8, 10, 14, 0)');
          } else if (isZen) {
            gradient.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
            gradient.addColorStop(0.7, 'rgba(99, 102, 241, 0.08)');
            gradient.addColorStop(1, 'rgba(7, 12, 26, 0)');
          } else {
            gradient.addColorStop(0, 'rgba(0, 242, 254, 0.4)');
            gradient.addColorStop(0.5, 'rgba(157, 78, 221, 0.15)');
            gradient.addColorStop(1, 'rgba(7, 10, 30, 0.0)');
          }
          return gradient;
        },
        pointRadius: 0,
        pointHoverRadius: 6,
        pointBackgroundColor: isLight ? '#2563eb' : isBloomberg ? '#ffb703' : isZen ? '#6366f1' : '#00f2fe',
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
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(7, 10, 30, 0.95)',
        titleColor: isLight ? '#0f172a' : '#cbd5e1',
        bodyColor: isLight ? '#2563eb' : isBloomberg ? '#ffb703' : '#00f2fe',
        borderColor: isLight ? 'rgba(37, 99, 235, 0.3)' : 'rgba(0, 242, 254, 0.3)',
        borderWidth: 1,
        padding: 12,
        boxPadding: 6,
        usePointStyle: true,
        callbacks: {
          label: function(context: any) {
            let label = context.dataset.label || '';
            if (label) label += ': ';
            if (context.parsed.y !== null) {
              label += new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(context.parsed.y);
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
          color: isLight ? '#64748b' : '#64748b',
          font: { family: isBloomberg ? 'IBM Plex Mono' : 'Outfit, sans-serif', size: 11 },
          maxTicksLimit: 7,
        }
      },
      y: {
        grid: {
          color: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: isLight ? '#64748b' : '#64748b',
          font: { family: isBloomberg ? 'IBM Plex Mono, monospace' : 'JetBrains Mono, -apple-system, system-ui, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', size: 11 },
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

  return (
    <div className="glass-card stat-card-cyan" style={{ height: '100%', minHeight: '348px', padding: '18px 22px', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      {/* Header with Title and Timeframe Switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={16} color={isLight ? '#2563eb' : isBloomberg ? '#ffb703' : '#00f2fe'} />
            <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
              Consolidated Asset Valuation Growth
            </h3>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>{timeframe} Return: <strong style={{ color: periodMetrics.gain >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
              {periodMetrics.gain >= 0 ? '+' : ''}₹{Math.abs(Math.round(periodMetrics.gain)).toLocaleString('en-IN')} ({periodMetrics.gain >= 0 ? '+' : ''}{periodMetrics.gainPct.toFixed(1)}%)
            </strong></span>
          </div>
        </div>

        {/* Timeframe Switcher Buttons */}
        <div 
          onClick={e => e.stopPropagation()}
          style={{
            display: 'flex',
            background: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(0, 0, 0, 0.4)',
            border: isLight ? '1px solid rgba(15, 23, 42, 0.08)' : '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '8px',
            padding: '2px',
            gap: '2px'
          }}
        >
          {(['1M', '6M', '1Y', '3Y', '5Y', 'MAX'] as PnLTimeframe[]).map(tf => {
            const isActive = timeframe === tf;
            return (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                style={{
                  padding: '3px 8px',
                  fontSize: '10px',
                  fontWeight: 700,
                  borderRadius: '5px',
                  border: 'none',
                  cursor: 'pointer',
                  background: isActive ? (isLight ? '#2563eb' : isBloomberg ? '#ffb703' : isZen ? '#6366f1' : '#00f2fe') : 'transparent',
                  color: isActive ? (isLight ? '#ffffff' : isBloomberg ? '#000000' : '#05070f') : (isLight ? '#475569' : 'var(--text-muted)'),
                  transition: 'all 0.15s ease'
                }}
              >
                {tf}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Canvas */}
      <div style={{ flex: 1, minHeight: '230px', position: 'relative' }}>
        {isLoading ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            Loading asset valuation stream...
          </div>
        ) : (
          <Line ref={chartRef} options={options} data={chartData} />
        )}
      </div>
    </div>
  );
}

