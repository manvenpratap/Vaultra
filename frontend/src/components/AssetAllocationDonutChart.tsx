import { formatCurrency } from '../utils/formatters';

interface AssetAllocationProps {
  stocks: number;
  mutualFunds: number;
  cash: number;
  totalValue: number;
}

export function AssetAllocationDonutChart({ stocks, mutualFunds, cash, totalValue }: AssetAllocationProps) {
  const safeTotal = totalValue > 0 ? totalValue : 1;
  const stocksPct = Math.round((stocks / safeTotal) * 100);
  const mfPct = Math.round((mutualFunds / safeTotal) * 100);
  const cashPct = Math.max(0, 100 - stocksPct - mfPct);

  // Calculate SVG Pie/Donut Slices
  const radius = 70;
  const circumference = 2 * Math.PI * radius;

  const stocksDash = (stocksPct / 100) * circumference;
  const mfDash = (mfPct / 100) * circumference;
  const cashDash = (cashPct / 100) * circumference;

  const stocksOffset = 0;
  const mfOffset = -stocksDash;
  const cashOffset = -(stocksDash + mfDash);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '32px', padding: '12px 0' }}>
      {/* SVG Donut */}
      <div style={{ position: 'relative', width: '180px', height: '180px', flexShrink: 0 }}>
        <svg width="180" height="180" viewBox="0 0 180 180" style={{ transform: 'rotate(-90deg)' }}>
          {/* Background Ring */}
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="var(--glass-border-bright, rgba(128, 128, 128, 0.15))"
            strokeWidth="18"
          />

          {/* Stocks Slice (Amber) */}
          {stocksPct > 0 && (
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="var(--accent-amber)"
              strokeWidth="18"
              strokeDasharray={`${stocksDash} ${circumference}`}
              strokeDashoffset={stocksOffset}
              style={{ transition: 'stroke-dasharray 0.6s ease' }}
            />
          )}

          {/* Mutual Funds Slice (Lime) */}
          {mfPct > 0 && (
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="var(--accent-lime)"
              strokeWidth="18"
              strokeDasharray={`${mfDash} ${circumference}`}
              strokeDashoffset={mfOffset}
              style={{ transition: 'stroke-dasharray 0.6s ease' }}
            />
          )}

          {/* Cash Slice (Cyan) */}
          {cashPct > 0 && (
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="var(--accent-cyan)"
              strokeWidth="18"
              strokeDasharray={`${cashDash} ${circumference}`}
              strokeDashoffset={cashOffset}
              style={{ transition: 'stroke-dasharray 0.6s ease' }}
            />
          )}
        </svg>

        {/* Center Label */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center'
        }}>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            TOTAL VALUE
          </span>
          <span className="mono" style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)', marginTop: '2px' }}>
            {formatCurrency(totalValue)}
          </span>
        </div>
      </div>

      {/* Breakdown Legend List */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255, 159, 28, 0.08)', padding: '10px 14px', borderRadius: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--accent-amber)' }}></span>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>Direct Equity Stocks</span>
          </div>
          <div className="mono" style={{ fontSize: '13px', fontWeight: '700', color: 'var(--accent-amber)' }}>
            {formatCurrency(stocks)} ({stocksPct}%)
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0, 245, 212, 0.08)', padding: '10px 14px', borderRadius: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--accent-lime)' }}></span>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>Mutual Fund Folios</span>
          </div>
          <div className="mono" style={{ fontSize: '13px', fontWeight: '700', color: 'var(--accent-lime)' }}>
            {formatCurrency(mutualFunds)} ({mfPct}%)
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(1, 244, 255, 0.08)', padding: '10px 14px', borderRadius: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--accent-cyan)' }}></span>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>Unallocated Cash Margin</span>
          </div>
          <div className="mono" style={{ fontSize: '13px', fontWeight: '700', color: 'var(--accent-cyan)' }}>
            {formatCurrency(cash)} ({cashPct}%)
          </div>
        </div>
      </div>
    </div>
  );
}
