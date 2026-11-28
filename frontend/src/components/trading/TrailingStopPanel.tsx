import { useState, useEffect } from 'react';
import { Target, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';


import './TrailingStopPanel.css';

interface TrailingStopPanelProps {
  symbol: string;
  currentPrice: number;
  embedded?: boolean;
}

export function TrailingStopPanel({ symbol, currentPrice, embedded = false }: TrailingStopPanelProps) {
  const [enabled, setEnabled] = useState(false);
  const [stopPct, setStopPct] = useState(3.0); // Default 3% trailing stop
  const [initialStop, setInitialStop] = useState(currentPrice * (1 - 3.0 / 100));
  const [trailFactor, setTrailFactor] = useState(0.5); // 0-1 trailing acceleration
  const [peakPrice, setPeakPrice] = useState(currentPrice);

  // Sync peak price and initial stop when symbol or currentPrice changes
  useEffect(() => {
    if (currentPrice > 0) {
      setPeakPrice(prev => Math.max(prev, currentPrice));
      setInitialStop(currentPrice * (1 - stopPct / 100));
    }
  }, [symbol, currentPrice, stopPct]);

  // Dynamic Stop Calculation
  const priceGain = Math.max(0, peakPrice - (initialStop / (1 - stopPct / 100)));
  const trailAmount = priceGain * trailFactor;
  const currentStop = enabled 
    ? Math.max(initialStop, peakPrice * (1 - stopPct / 100) + trailAmount)
    : initialStop;

  const stopDistancePct = currentPrice > 0 ? ((currentPrice - currentStop) / currentPrice) * 100 : 0;

  const handleApplyPresetPct = (pct: number) => {
    setStopPct(pct);
    setInitialStop(currentPrice * (1 - pct / 100));
  };

  return (
    <div className={embedded ? 'tsl-panel tsl-embedded' : 'glass-card tsl-panel'}>
      <div className="tsl-header">
        {!embedded ? (
          <div className="tsl-title">
            <div style={{ background: 'rgba(255, 171, 0, 0.15)', padding: '6px', borderRadius: '8px', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center' }}>
              <Target size={18} />
            </div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>Smart Trailing Stop Loss</h3>
          </div>
        ) : (
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Auto-Trail Shield ({symbol})</span>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className={`badge ${enabled ? 'badge-success' : 'badge-secondary'}`} style={{ fontSize: '10px' }}>
            {enabled ? 'SHIELD ACTIVE' : 'STANDBY'}
          </span>
          <label className="toggle-switch">
            <input 
              type="checkbox" 
              checked={enabled} 
              onChange={(e) => setEnabled(e.target.checked)} 
            />
            <span className="slider round"></span>
          </label>
        </div>
      </div>

      <div className={`tsl-content ${!enabled ? 'disabled' : ''}`}>
        {/* Symbol & Live Price Header Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--border-subtle)', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', border: '1px solid var(--border-color)' }}>
          <div>
            <div className="mono" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{symbol}</div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>TARGET ASSET</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="mono" style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>{formatCurrency(currentPrice)}</div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>LIVE MARKET PRICE</div>
          </div>
        </div>
        
        {/* Grid Stats Bar */}
        <div className="tsl-grid">
          <div className="tsl-field">
            <label>Peak Price Tracked</label>
            <span className="mono text-success" style={{ fontWeight: 800, fontSize: '15px' }}>{formatCurrency(peakPrice)}</span>
          </div>
          <div className="tsl-field">
            <label>Active Stop Loss</label>
            <span className="mono text-danger" style={{ fontWeight: 800, fontSize: '15px' }}>{formatCurrency(currentStop)}</span>
          </div>
        </div>

        {/* Preset Percentage Quick Buttons */}
        <div style={{ marginBottom: '16px' }}>
          <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>Quick Stop Distance Presets:</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[1.5, 2.5, 3.0, 5.0, 8.0].map(pct => (
              <button
                key={pct}
                type="button"
                className={`tf-btn ${stopPct === pct ? 'active' : ''}`}
                style={{ flex: 1, padding: '4px 0', fontSize: '11px', fontWeight: 700 }}
                onClick={() => handleApplyPresetPct(pct)}
                disabled={!enabled}
              >
                -{pct}%
              </button>
            ))}
          </div>
        </div>

        {/* Input Controls */}
        <div className="tsl-inputs">
          <div className="input-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Initial Trigger Price (₹)</label>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>-{stopDistancePct.toFixed(2)}% distance</span>
            </div>
            <input 
              type="number" 
              className="mono"
              step="0.1"
              value={initialStop.toFixed(2)} 
              onChange={e => {
                const val = Number(e.target.value);
                setInitialStop(val);
                if (currentPrice > 0) {
                  setStopPct(((currentPrice - val) / currentPrice) * 100);
                }
              }}
              disabled={!enabled}
              style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '8px 12px', borderRadius: '6px' }}
            />
          </div>
          
          <div className="input-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Trail Acceleration Factor: <strong className="mono" style={{ color: 'var(--accent-amber)' }}>{trailFactor.toFixed(2)}</strong></label>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>0 = Static, 1 = Aggressive</span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.05"
              value={trailFactor} 
              onChange={e => setTrailFactor(Number(e.target.value))}
              disabled={!enabled}
              style={{ width: '100%', cursor: enabled ? 'pointer' : 'default' }}
            />
          </div>
        </div>

        {/* Dynamic Distance Progress Gauge */}
        <div className="tsl-visual">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '6px' }}>
            <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>SL: {formatCurrency(currentStop)}</span>
            <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>LTP: {formatCurrency(currentPrice)}</span>
          </div>
          <div className="tsl-line-bg">
            <div 
              className="tsl-progress-bar" 
              style={{ 
                width: `${Math.min(100, Math.max(0, 100 - stopDistancePct * 5))}%`,
                background: 'linear-gradient(90deg, var(--loss-red) 0%, var(--profit-green) 100%)',
                height: '100%',
                borderRadius: '2px'
              }} 
            />
          </div>
        </div>
        
        {enabled ? (
          <div className="tsl-active-alert text-success" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', background: 'rgba(0, 230, 118, 0.08)', border: '1px solid rgba(0, 230, 118, 0.2)', padding: '8px 12px', borderRadius: '6px', marginTop: '12px' }}>
            <ShieldCheck size={16} /> Real-time Trailing Shield Active - Auto-lock profits as price rises.
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '12px' }}>
            Toggle switch at top right to activate dynamic trailing stop-loss.
          </div>
        )}
      </div>
    </div>
  );
}
