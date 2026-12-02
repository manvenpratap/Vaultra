import { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import { Target, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';


import './TrailingStopPanel.css';

interface TrailingStopPanelProps {
  symbol: string;
  currentPrice: number;
  embedded?: boolean;
}

interface RatchetStep {
  step: number;
  symbol: string;
  entryPrice: number;
  peakPrice: number;
  stopPrice: number;
  trailStep: number;
}

const CHART_WIDTH = 420;
const CHART_HEIGHT = 168;
const CHART_MARGIN = { top: 16, right: 16, bottom: 26, left: 56 };

export function TrailingStopPanel({ symbol, currentPrice, embedded = false }: TrailingStopPanelProps) {
  const [enabled, setEnabled] = useState(false);
  const [stopPct, setStopPct] = useState(3.0); // Default 3% trailing stop
  const [initialStop, setInitialStop] = useState(currentPrice * (1 - 3.0 / 100));
  const [trailFactor, setTrailFactor] = useState(0.5); // 0-1 trailing acceleration
  const [peakPrice, setPeakPrice] = useState(currentPrice);
  const [ratchetSteps, setRatchetSteps] = useState<RatchetStep[]>([]);
  const [hoveredStep, setHoveredStep] = useState<RatchetStep | null>(null);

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

  // Record real trailing SL ratchet steps only while shield is active with a valid price
  useEffect(() => {
    if (!enabled || currentPrice <= 0 || !Number.isFinite(currentStop)) {
      setRatchetSteps([]);
      setHoveredStep(null);
      return;
    }

    setRatchetSteps(prev => {
      if (prev.length === 0 || prev[prev.length - 1].symbol !== symbol) {
        return [{
          step: 1,
          symbol,
          entryPrice: currentPrice,
          peakPrice,
          stopPrice: currentStop,
          trailStep: 0,
        }];
      }

      const last = prev[prev.length - 1];
      if (
        Math.abs(last.stopPrice - currentStop) < 1e-4 &&
        Math.abs(last.peakPrice - peakPrice) < 1e-4
      ) {
        return prev;
      }

      const next: RatchetStep = {
        step: last.step + 1,
        symbol,
        entryPrice: last.entryPrice,
        peakPrice,
        stopPrice: currentStop,
        trailStep: currentStop - last.stopPrice,
      };
      return [...prev.slice(-39), next];
    });
  }, [enabled, symbol, currentPrice, peakPrice, currentStop]);

  const ratchetChart = useMemo(() => {
    if (!enabled || ratchetSteps.length === 0) return null;

    const xMin = ratchetSteps[0].step;
    const xMax = Math.max(xMin + 1, ratchetSteps[ratchetSteps.length - 1].step);
    const xScale = d3.scaleLinear()
      .domain([xMin, xMax])
      .range([CHART_MARGIN.left, CHART_WIDTH - CHART_MARGIN.right]);

    const allPrices = ratchetSteps.flatMap(d => [d.stopPrice, d.peakPrice, d.entryPrice]);
    const rawMin = d3.min(allPrices) ?? currentStop;
    const rawMax = d3.max(allPrices) ?? currentPrice;
    const span = Math.max(rawMax - rawMin, rawMax * 0.008, 1);
    const pad = span * 0.16;

    const yScale = d3.scaleLinear()
      .domain([rawMin - pad, rawMax + pad])
      .nice()
      .range([CHART_HEIGHT - CHART_MARGIN.bottom, CHART_MARGIN.top]);

    const stopLine = d3.line<RatchetStep>()
      .x(d => xScale(d.step))
      .y(d => yScale(d.stopPrice))
      .curve(d3.curveStepAfter);

    const peakLine = d3.line<RatchetStep>()
      .x(d => xScale(d.step))
      .y(d => yScale(d.peakPrice))
      .curve(d3.curveStepAfter);

    const yTicks = yScale.ticks(4);
    const xTicks = xScale.ticks(Math.min(5, Math.max(2, ratchetSteps.length)))
      .filter(t => Number.isInteger(t));

    return {
      xScale,
      yScale,
      stopPath: stopLine(ratchetSteps) ?? '',
      peakPath: peakLine(ratchetSteps) ?? '',
      yTicks,
      xTicks,
      entryY: yScale(ratchetSteps[0].entryPrice),
      latestStopY: yScale(ratchetSteps[ratchetSteps.length - 1].stopPrice),
    };
  }, [enabled, ratchetSteps, currentStop, currentPrice]);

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
              aria-label="Initial Trigger Price"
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
              aria-label="Trail Acceleration Factor"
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

        {/* Trailing Stop Ratchet Step Chart */}
        <div className="tsl-ratchet-section">
          <div className="tsl-ratchet-header">
            <span className="tsl-ratchet-title">Trailing SL Ratchet Progression</span>
            {ratchetChart && (
              <div className="tsl-ratchet-legend">
                <span><i className="tsl-dot-sl" />SL Step</span>
                <span><i className="tsl-dot-peak" />Peak</span>
              </div>
            )}
          </div>

          {!ratchetChart ? (
            <div className="tsl-ratchet-empty">
              {currentPrice <= 0
                ? 'Waiting for live market price to track trailing stop levels.'
                : 'No active trailing stops — activate shield to record SL ratchet steps.'}
            </div>
          ) : (
            <div className="tsl-ratchet-chart-wrap">
              <svg
                className="tsl-ratchet-svg"
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label={`Trailing stop ratchet step chart for ${symbol}`}
                onMouseLeave={() => setHoveredStep(null)}
              >
                {/* Horizontal gridlines & Y axis labels */}
                {ratchetChart.yTicks.map((tick) => {
                  const y = ratchetChart.yScale(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={CHART_MARGIN.left}
                        x2={CHART_WIDTH - CHART_MARGIN.right}
                        y1={y}
                        y2={y}
                        className="tsl-chart-grid"
                      />
                      <text
                        x={CHART_MARGIN.left - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="tsl-chart-axis-text"
                      >
                        {formatCurrency(tick, 0)}
                      </text>
                    </g>
                  );
                })}

                {/* Entry price reference line */}
                <line
                  x1={CHART_MARGIN.left}
                  x2={CHART_WIDTH - CHART_MARGIN.right}
                  y1={ratchetChart.entryY}
                  y2={ratchetChart.entryY}
                  className="tsl-chart-entry-line"
                />

                {/* Active SL horizontal level guide */}
                <line
                  x1={CHART_MARGIN.left}
                  x2={CHART_WIDTH - CHART_MARGIN.right}
                  y1={ratchetChart.latestStopY}
                  y2={ratchetChart.latestStopY}
                  className="tsl-chart-sl-guide"
                />

                {/* Peak price step curve */}
                {ratchetSteps.length > 1 && (
                  <path d={ratchetChart.peakPath} className="tsl-chart-peak-line" />
                )}

                {/* Trailing SL ratchet step curve */}
                {ratchetSteps.length > 1 && (
                  <path d={ratchetChart.stopPath} className="tsl-chart-sl-line" />
                )}

                {/* X axis step ticks */}
                {ratchetChart.xTicks.map((tick) => (
                  <text
                    key={tick}
                    x={ratchetChart.xScale(tick)}
                    y={CHART_HEIGHT - 6}
                    textAnchor="middle"
                    className="tsl-chart-axis-text"
                  >
                    #{tick}
                  </text>
                ))}

                {/* Interactive step nodes */}
                {ratchetSteps.map((pt) => {
                  const cx = ratchetChart.xScale(pt.step);
                  const cy = ratchetChart.yScale(pt.stopPrice);
                  const isHovered = hoveredStep?.step === pt.step;
                  return (
                    <g key={pt.step}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHovered ? 5 : 3.5}
                        className={`tsl-chart-node ${isHovered ? 'active' : ''}`}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={12}
                        fill="transparent"
                        style={{ cursor: 'pointer' }}
                        tabIndex={0}
                        aria-label={`${pt.symbol} step ${pt.step}, SL ${formatCurrency(pt.stopPrice)}`}
                        onMouseEnter={() => setHoveredStep(pt)}
                        onFocus={() => setHoveredStep(pt)}
                        onBlur={() => setHoveredStep(null)}
                      />
                    </g>
                  );
                })}
              </svg>

              {hoveredStep && (
                <div
                  className="tsl-ratchet-tooltip"
                  style={{
                    left: `${Math.min(82, Math.max(18, (ratchetChart.xScale(hoveredStep.step) / CHART_WIDTH) * 100))}%`,
                    top: `${Math.max(8, (ratchetChart.yScale(hoveredStep.stopPrice) / CHART_HEIGHT) * 100)}%`,
                  }}
                >
                  <div className="tsl-tooltip-head">
                    <span className="mono">{hoveredStep.symbol}</span>
                    <span>Step #{hoveredStep.step}</span>
                  </div>
                  <div className="tsl-tooltip-row">
                    <span>Entry / Peak</span>
                    <strong className="mono">
                      {formatCurrency(hoveredStep.entryPrice)} / {formatCurrency(hoveredStep.peakPrice)}
                    </strong>
                  </div>
                  <div className="tsl-tooltip-row">
                    <span>Current SL</span>
                    <strong className="mono text-danger">{formatCurrency(hoveredStep.stopPrice)}</strong>
                  </div>
                  <div className="tsl-tooltip-row">
                    <span>Trail Step</span>
                    <strong className="mono text-success">
                      {hoveredStep.trailStep >= 0 ? '+' : ''}
                      {formatCurrency(hoveredStep.trailStep)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}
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
