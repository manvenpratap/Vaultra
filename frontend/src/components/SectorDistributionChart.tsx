import { formatCurrency } from '../utils/formatters';

interface SectorItem {
  sector: string;
  value: number;
  percentage: number;
}

interface SectorDistributionProps {
  sectors: SectorItem[];
}

const SECTOR_COLORS = [
  'var(--accent-cyan)',
  'var(--accent-amber)',
  'var(--accent-lime)',
  'var(--accent-violet)',
  '#ff2a6d',
  '#0066ff',
  '#ffb703'
];

export function SectorDistributionChart({ sectors }: SectorDistributionProps) {
  const sortedSectors = [...sectors].sort((a, b) => b.percentage - a.percentage);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {sortedSectors.map((sec, idx) => {
        const color = SECTOR_COLORS[idx % SECTOR_COLORS.length];
        return (
          <div key={sec.sector} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
              <span style={{ 
                fontWeight: sec.sector === 'Other Equities' ? '400' : '700', 
                fontStyle: sec.sector === 'Other Equities' ? 'italic' : 'normal',
                color: sec.sector === 'Other Equities' ? 'var(--text-muted)' : 'var(--text-primary)' 
              }}>
                {sec.sector}
              </span>
              <div className="mono" style={{ display: 'flex', gap: '12px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{formatCurrency(sec.value)}</span>
                <span style={{ fontWeight: '800', color }}>{sec.percentage}%</span>
              </div>
            </div>

            {/* Custom Styled Gradient Bar */}
            <div style={{ height: '10px', background: 'rgba(255, 255, 255, 0.05)', borderRadius: '6px', overflow: 'hidden', position: 'relative' }}>
              <div 
                style={{ 
                  width: '100%', 
                  height: '100%', 
                  background: color,
                  borderRadius: '6px',
                  boxShadow: `0 0 10px ${color}`,
                  transform: `scaleX(${Math.max(sec.percentage / 100, 0.03)})`,
                  transformOrigin: 'left',
                  transition: 'transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)' 

                }} 
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
