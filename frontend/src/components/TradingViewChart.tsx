import { useState, useMemo } from 'react';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import './TradingViewChart.css';

interface OHLCPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface TradingViewChartProps {
  symbol: string;
  ohlcData: OHLCPoint[];
  currentPrice?: number;
}

export function TradingViewChart({ symbol, ohlcData, currentPrice }: TradingViewChartProps) {
  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M'>('1M');
  const [hoveredPoint, setHoveredPoint] = useState<OHLCPoint | null>(null);

  const filteredData = useMemo(() => {
    if (!ohlcData || ohlcData.length === 0) return [];
    if (timeframe === '1W') return ohlcData.slice(-7);
    if (timeframe === '1M') return ohlcData.slice(-20);
    return ohlcData.slice(-30);
  }, [ohlcData, timeframe]);

  // Chart Dimension Math
  const width = 740;
  const height = 260;
  const chartHeight = 180;
  const volumeHeight = 50;

  const minPrice = useMemo(() => filteredData.length ? Math.min(...filteredData.map(d => d.low)) * 0.995 : 1, [filteredData]);
  const maxPrice = useMemo(() => filteredData.length ? Math.max(...filteredData.map(d => d.high)) * 1.005 : 1, [filteredData]);
  const maxVolume = useMemo(() => filteredData.length ? Math.max(...filteredData.map(d => d.volume)) || 1 : 1, [filteredData]);
  const priceRange = maxPrice - minPrice || 1;

  const activeHover = hoveredPoint || (filteredData.length ? filteredData[filteredData.length - 1] : null);
  const firstClose = filteredData.length ? filteredData[0].close : 1;
  const lastClose = currentPrice || (activeHover ? activeHover.close : firstClose);
  const changePct = ((lastClose - firstClose) / firstClose) * 100;

  const candleWidth = filteredData.length > 0 ? (width / filteredData.length) * 0.65 : 10;
  const stepX = filteredData.length > 0 ? width / filteredData.length : 10;

  return (
    <div className="chart-container-card">
      <div className="chart-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-tag">Interactive Candlestick Chart</span>

            <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: '700' }}>
              {symbol}.NS
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '2px' }}>
            <h3 className="mono" style={{ fontSize: '22px', fontWeight: '800', margin: 0, color: '#ffffff' }}>
              {formatCurrency(lastClose)}
            </h3>
            <span className={`mono ${getPnlClass(changePct)}`} style={{ fontSize: '13px', fontWeight: '800' }}>
              {changePct >= 0 ? '+' : ''}{formatPercent(changePct)} ({timeframe})
            </span>
          </div>
        </div>

        <div className="chart-timeframe-selector">
          {(['1W', '1M', '3M'] as const).map(tf => (
            <button
              key={tf}
              className={`tf-btn ${timeframe === tf ? 'active' : ''}`}
              onClick={() => setTimeframe(tf)}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* OHLC Interactive Info Bar */}
      {activeHover && (
        <div className="mono" style={{ display: 'flex', gap: '16px', fontSize: '11px', background: 'rgba(255,255,255,0.02)', padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <span>DATE: <strong style={{ color: 'var(--accent-cyan)' }}>{activeHover.date}</strong></span>
          <span>O: <strong style={{ color: '#fff' }}>{formatCurrency(activeHover.open)}</strong></span>
          <span>H: <strong style={{ color: 'var(--accent-lime)' }}>{formatCurrency(activeHover.high)}</strong></span>
          <span>L: <strong style={{ color: 'var(--accent-rose)' }}>{formatCurrency(activeHover.low)}</strong></span>
          <span>C: <strong style={{ color: '#fff' }}>{formatCurrency(activeHover.close)}</strong></span>
          <span>VOL: <strong style={{ color: 'var(--accent-amber)' }}>{activeHover.volume.toLocaleString('en-IN')}</strong></span>
        </div>
      )}

      {/* Main SVG Candlestick & Volume Chart Canvas */}
      <div className="chart-svg-wrapper">
        {filteredData.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }} className="mono">
            Loading Candlestick Data...
          </div>
        ) : (
          <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: 'visible' }}>
            {/* Horizontal Grid lines */}
            {[0.2, 0.5, 0.8].map((ratio, idx) => {
              const yVal = chartHeight * ratio;
              const priceVal = maxPrice - (ratio * priceRange);
              return (
                <g key={idx}>
                  <line x1="0" y1={yVal} x2={width} y2={yVal} stroke="rgba(255, 255, 255, 0.05)" strokeDasharray="4,4" />
                  <text x={width - 50} y={yVal - 4} fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono)">
                    ₹{priceVal.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* Candlesticks & Volume Bars */}
            {filteredData.map((d, i) => {
              const x = (i * stepX) + (stepX / 2);
              const isBullish = d.close >= d.open;

              // Price Y scaling
              const yHigh = chartHeight - ((d.high - minPrice) / priceRange) * chartHeight;
              const yLow = chartHeight - ((d.low - minPrice) / priceRange) * chartHeight;
              const yOpen = chartHeight - ((d.open - minPrice) / priceRange) * chartHeight;
              const yClose = chartHeight - ((d.close - minPrice) / priceRange) * chartHeight;
              
              const candleTop = Math.min(yOpen, yClose);
              const candleBodyHeight = Math.max(2, Math.abs(yClose - yOpen));

              // Volume Y scaling
              const volBarHeight = (d.volume / maxVolume) * volumeHeight;
              const yVolTop = height - volBarHeight;

              return (
                <g 
                  key={i} 
                  onMouseEnter={() => setHoveredPoint(d)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* Volume Bar below candle */}
                  <rect
                    x={x - (candleWidth / 2)}
                    y={yVolTop}
                    width={candleWidth}
                    height={volBarHeight}
                    className={isBullish ? 'volume-green' : 'volume-red'}
                    rx="1"
                  />

                  {/* High/Low Wick Line */}
                  <line
                    x1={x}
                    y1={yHigh}
                    x2={x}
                    y2={yLow}
                    stroke={isBullish ? 'var(--accent-lime)' : 'var(--accent-rose)'}
                    strokeWidth="1.5"
                  />

                  {/* Open/Close Candle Body */}
                  <rect
                    x={x - (candleWidth / 2)}
                    y={candleTop}
                    width={candleWidth}
                    height={candleBodyHeight}
                    className={isBullish ? 'candle-green' : 'candle-red'}
                    rx="1.5"
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
