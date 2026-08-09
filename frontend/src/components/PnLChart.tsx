import { useRef } from 'react';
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

interface PnLChartProps {
  data: number[];
  labels: string[];
}

export function PnLChart({ data, labels }: PnLChartProps) {
  const chartRef = useRef<ChartJS<"line">>(null);

  const chartData = {
    labels,
    datasets: [
      {
        fill: true,
        label: 'Consolidated Asset Growth',
        data,
        borderColor: '#00f2fe',
        borderWidth: 3,
        backgroundColor: (context: any) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 250);
          gradient.addColorStop(0, 'rgba(0, 242, 254, 0.4)');
          gradient.addColorStop(0.5, 'rgba(157, 78, 221, 0.15)');
          gradient.addColorStop(1, 'rgba(7, 10, 30, 0.0)');
          return gradient;
        },
        pointRadius: 0,
        pointHoverRadius: 6,
        pointBackgroundColor: '#00f2fe',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        tension: 0.4,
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
        backgroundColor: 'rgba(7, 10, 30, 0.95)',
        titleColor: '#cbd5e1',
        bodyColor: '#00f2fe',
        borderColor: 'rgba(0, 242, 254, 0.3)',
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
          color: '#64748b',
          font: { family: 'Inter', size: 11 },
          maxTicksLimit: 6,
        }
      },
      y: {
        grid: {
          color: 'rgba(255, 255, 255, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: '#64748b',
          font: { family: 'JetBrains Mono', size: 11 },
          callback: function(value: any) {
            const num = Number(value);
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
    <div className="glass-card stat-card-cyan" style={{ height: '320px', padding: '20px 24px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>Consolidated Asset Valuation Growth</h3>
        <span className="badge badge-success" style={{ fontSize: '10px' }}>Live Portfolio Tracking</span>
      </div>
      <div style={{ flex: 1, minHeight: '240px', position: 'relative' }}>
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

