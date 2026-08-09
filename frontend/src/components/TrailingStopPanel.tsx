import { useState } from 'react';
import { Target, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import './TrailingStopPanel.css';

interface TrailingStopPanelProps {
  symbol: string;
  currentPrice: number;
}

export function TrailingStopPanel({ symbol, currentPrice }: TrailingStopPanelProps) {
  const [enabled, setEnabled] = useState(false);
  const [initialStop, setInitialStop] = useState(currentPrice * 0.95);
  const [trailFactor, setTrailFactor] = useState(0.5); // 0-1
  
  // Mock peak price logic
  const [peakPrice, _setPeakPrice] = useState(currentPrice);
  
  // Simulated dynamic stop
  const trailAmount = (peakPrice - initialStop) * trailFactor;
  const currentStop = enabled ? Math.max(initialStop, initialStop + trailAmount) : initialStop;

  return (
    <div className="glass-card tsl-panel">
      <div className="tsl-header">
        <div className="tsl-title">
          <Target size={18} className="tsl-icon" />
          <span>Smart Trailing Stop</span>
        </div>
        <label className="toggle-switch">
          <input 
            type="checkbox" 
            checked={enabled} 
            onChange={(e) => setEnabled(e.target.checked)} 
          />
          <span className="slider round"></span>
        </label>
      </div>

      <div className={`tsl-content ${!enabled ? 'disabled' : ''}`}>
        <div className="tsl-symbol">{symbol}</div>
        
        <div className="tsl-grid">
          <div className="tsl-field">
            <label>Current Price</label>
            <span className="mono">{formatCurrency(currentPrice)}</span>
          </div>
          <div className="tsl-field">
            <label>Peak Price</label>
            <span className="mono profit">{formatCurrency(peakPrice)}</span>
          </div>
        </div>

        <div className="tsl-inputs">
          <div className="input-group">
            <label>Initial Stop Price</label>
            <input 
              type="number" 
              className="mono"
              value={initialStop.toFixed(2)} 
              onChange={e => setInitialStop(Number(e.target.value))}
              disabled={!enabled}
            />
          </div>
          
          <div className="input-group">
            <label>Trail Factor: {trailFactor.toFixed(2)}</label>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.05"
              value={trailFactor} 
              onChange={e => setTrailFactor(Number(e.target.value))}
              disabled={!enabled}
            />
          </div>
        </div>

        <div className="tsl-visual">
          <div className="tsl-line-bg">
            <div className="tsl-point current" style={{ left: '100%' }}>
              <span>LTP</span>
            </div>
            <div className="tsl-point stop" style={{ left: `${(currentStop / peakPrice) * 100}%` }}>
              <span>SL {formatCurrency(currentStop)}</span>
            </div>
          </div>
        </div>
        
        {enabled && (
          <div className="tsl-active-alert">
            <TrendingUp size={14} /> Active monitoring started
          </div>
        )}
      </div>
    </div>
  );
}
