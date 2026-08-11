import React from 'react';

export function MiniBar({ pct, color = 'var(--accent-amber)' }: { pct: number; color?: string }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 4, height: 6, overflow: 'hidden', flex: 1 }}>
      <div 
        style={{ 
          width: '100%', 
          height: '100%', 
          background: color, 
          borderRadius: 4, 
          transform: `scaleX(${Math.min(Math.abs(pct) / 100, 1)})`, 
          transformOrigin: 'left', 
          transition: 'transform 0.6s ease',
          willChange: 'transform'
        }} 
      />
    </div>
  );
}

export function StatRow({ label, value, sub, valueClass = '' }: { label: string; value: string; sub?: string; valueClass?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      <div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</div>
        {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div className={`mono ${valueClass}`} style={{ fontSize: 14, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

export function SectionHeader({ icon, title, color = 'var(--accent-amber)' }: { icon: React.ReactNode; title: string; color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, marginTop: 20 }}>
      <div style={{ color, display: 'flex' }}>{icon}</div>
      <span style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{title}</span>
    </div>
  );
}
