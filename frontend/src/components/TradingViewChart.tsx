import { useEffect, useRef, useState, useMemo } from 'react';
import { 
  createChart, 
  IChartApi, 
  ISeriesApi, 
  CandlestickSeries, 
  HistogramSeries, 
  LineSeries, 
  CandlestickData, 
  HistogramData, 
  LineData,
  CandlestickSeriesOptions,
  HistogramSeriesOptions,
  LineSeriesOptions
} from 'lightweight-charts';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { Sparkles, Eye, EyeOff } from 'lucide-react';
import './TradingViewChart.css';

export interface OHLCPoint {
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
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const sma20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const sma50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);

  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M' | '1Y' | 'ALL'>('1M');
  const [showIndicators, setShowIndicators] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<OHLCPoint | null>(null);

  // Sanitize & Filter OHLC data for lightweight-charts format
  const sanitizedData = useMemo(() => {
    if (!ohlcData || ohlcData.length === 0) return [];
    
    // Sort chronologically by date
    const sorted = [...ohlcData].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    // Deduplicate by date string
    const map = new Map<string, OHLCPoint>();
    sorted.forEach(d => {
      // Ensure date is formatted as YYYY-MM-DD
      const dateStr = d.date.split('T')[0];
      map.set(dateStr, { ...d, date: dateStr });
    });
    
    return Array.from(map.values());
  }, [ohlcData]);

  const filteredData = useMemo(() => {
    if (sanitizedData.length === 0) return [];
    if (timeframe === '1W') return sanitizedData.slice(-7);
    if (timeframe === '1M') return sanitizedData.slice(-22);
    if (timeframe === '3M') return sanitizedData.slice(-65);
    if (timeframe === '1Y') return sanitizedData.slice(-252);
    return sanitizedData;
  }, [sanitizedData, timeframe]);

  // Calculate Simple Moving Averages (SMA 20 & SMA 50)
  const sma20Data = useMemo(() => {
    const result: LineData[] = [];
    for (let i = 0; i < filteredData.length; i++) {
      if (i < 19) continue;
      const slice = filteredData.slice(i - 19, i + 1);
      const avg = slice.reduce((sum, p) => sum + p.close, 0) / 20;
      result.push({ time: filteredData[i].date as any, value: avg });
    }
    return result;
  }, [filteredData]);

  const sma50Data = useMemo(() => {
    const result: LineData[] = [];
    for (let i = 0; i < filteredData.length; i++) {
      if (i < 49) continue;
      const slice = filteredData.slice(i - 49, i + 1);
      const avg = slice.reduce((sum, p) => sum + p.close, 0) / 50;
      result.push({ time: filteredData[i].date as any, value: avg });
    }
    return result;
  }, [filteredData]);

  // Initialize TradingView Lightweight Chart Engine
  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Clean up previous instance if re-rendering
    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    const container = chartContainerRef.current;
    const chart = createChart(container, {
      width: container.clientWidth || 740,
      height: 320,
      layout: {
        background: { color: 'transparent' },
        textColor: '#94a3b8',
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
      },
      crosshair: {
        mode: 1, // CrosshairMode.Normal
        vertLine: {
          color: '#00f5d4',
          width: 1,
          style: 3, // LineStyle.Dashed
          labelBackgroundColor: '#0c101d',
        },
        horzLine: {
          color: '#00f5d4',
          width: 1,
          style: 3,
          labelBackgroundColor: '#0c101d',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        alignLabels: true,
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    chartInstanceRef.current = chart;

    // 1. Candlestick Series
    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00f5d4',
      downColor: '#ff2a6d',
      borderUpColor: '#00f5d4',
      borderDownColor: '#ff2a6d',
      wickUpColor: '#00f5d4',
      wickDownColor: '#ff2a6d',
    } as Partial<CandlestickSeriesOptions>);
    candlestickSeriesRef.current = candlestickSeries;

    // 2. Volume Histogram Series (Separate scale at bottom)
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: 'rgba(0, 245, 212, 0.3)',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    } as Partial<HistogramSeriesOptions>);

    chart.priceScale('volume').applyOptions({
      scaleMargins: {
        top: 0.75, // Volume occupies bottom 25% of chart height
        bottom: 0,
      },
    });
    volumeSeriesRef.current = volumeSeries;

    // 3. Technical Indicators (SMA 20 & SMA 50 lines)
    const sma20Series = chart.addSeries(LineSeries, {
      color: '#ffab00',
      lineWidth: 2,
      priceLineVisible: false,
      title: 'SMA 20',
    } as Partial<LineSeriesOptions>);
    sma20SeriesRef.current = sma20Series;

    const sma50Series = chart.addSeries(LineSeries, {
      color: '#0066ff',
      lineWidth: 2,
      priceLineVisible: false,
      title: 'SMA 50',
    } as Partial<LineSeriesOptions>);
    sma50SeriesRef.current = sma50Series;

    // Hover Crosshair Event Listener
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoveredPoint(null);
        return;
      }
      const candle = param.seriesData.get(candlestickSeries) as CandlestickData;
      const volData = param.seriesData.get(volumeSeries) as HistogramData;

      if (candle) {
        setHoveredPoint({
          date: String(param.time),
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: volData ? volData.value : 0,
        });
      }
    });

    // Auto-Resize observer
    const resizeObserver = new ResizeObserver((entries) => {
      if (entries.length === 0 || !entries[0].contentRect) return;
      const { width: newWidth } = entries[0].contentRect;
      if (chartInstanceRef.current && newWidth > 0) {
        chartInstanceRef.current.applyOptions({ width: newWidth });
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (chartInstanceRef.current) {
        chartInstanceRef.current.remove();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  // Update Data on Chart when filteredData or showIndicators changes
  useEffect(() => {
    if (!candlestickSeriesRef.current || !volumeSeriesRef.current) return;

    // Format Candlestick Data
    const cData: CandlestickData[] = filteredData.map(d => ({
      time: d.date as any,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));

    // Format Volume Data
    const vData: HistogramData[] = filteredData.map(d => ({
      time: d.date as any,
      value: d.volume,
      color: d.close >= d.open ? 'rgba(0, 245, 212, 0.35)' : 'rgba(255, 42, 109, 0.35)',
    }));

    candlestickSeriesRef.current.setData(cData);
    volumeSeriesRef.current.setData(vData);

    if (sma20SeriesRef.current) {
      sma20SeriesRef.current.setData(showIndicators ? sma20Data : []);
    }
    if (sma50SeriesRef.current) {
      sma50SeriesRef.current.setData(showIndicators ? sma50Data : []);
    }

    if (chartInstanceRef.current && cData.length > 0) {
      chartInstanceRef.current.timeScale().fitContent();
    }
  }, [filteredData, sma20Data, sma50Data, showIndicators]);

  // Derived price stats
  const activeHover = hoveredPoint || (filteredData.length ? filteredData[filteredData.length - 1] : null);
  const firstClose = filteredData.length ? filteredData[0].close : 1;
  const lastClose = currentPrice || (activeHover ? activeHover.close : firstClose);
  const changePct = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

  return (
    <div className="chart-container-card">
      <div className="chart-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-tag">TradingView Financial Engine</span>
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

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Indicators Toggle */}
          <button
            className="tf-btn"
            onClick={() => setShowIndicators(!showIndicators)}
            style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', padding: '4px 10px' }}
            title="Toggle Moving Average Overlays (SMA 20 & SMA 50)"
          >
            {showIndicators ? <Eye size={12} color="var(--accent-cyan)" /> : <EyeOff size={12} />}
            <span>SMA 20/50</span>
          </button>

          {/* Timeframe Selector */}
          <div className="chart-timeframe-selector">
            {(['1W', '1M', '3M', '1Y', 'ALL'] as const).map(tf => (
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
      </div>

      {/* OHLC Interactive Info Bar & Indicator Legend */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
        {activeHover ? (
          <div className="mono" style={{ display: 'flex', gap: '14px', fontSize: '11px', background: 'rgba(255,255,255,0.02)', padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)', flexWrap: 'wrap' }}>
            <span>DATE: <strong style={{ color: 'var(--accent-cyan)' }}>{activeHover.date}</strong></span>
            <span>O: <strong style={{ color: '#fff' }}>{formatCurrency(activeHover.open)}</strong></span>
            <span>H: <strong style={{ color: 'var(--profit-green)' }}>{formatCurrency(activeHover.high)}</strong></span>
            <span>L: <strong style={{ color: 'var(--loss-red)' }}>{formatCurrency(activeHover.low)}</strong></span>
            <span>C: <strong style={{ color: '#fff' }}>{formatCurrency(activeHover.close)}</strong></span>
            <span>VOL: <strong style={{ color: 'var(--accent-amber)' }}>{activeHover.volume.toLocaleString('en-IN')}</strong></span>
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Hover over candlesticks to inspect exact OHLCV ticks.</div>
        )}

        {showIndicators && (
          <div className="mono" style={{ display: 'flex', gap: '12px', fontSize: '10px', fontWeight: 700 }}>
            <span style={{ color: '#ffab00' }}>● SMA 20</span>
            <span style={{ color: '#0066ff' }}>● SMA 50</span>
            <span style={{ color: 'rgba(0, 245, 212, 0.7)' }}>📊 VOL</span>
          </div>
        )}
      </div>

      {/* TradingView Lightweight Chart Container */}
      <div 
        ref={chartContainerRef} 
        style={{ 
          width: '100%', 
          height: '320px', 
          position: 'relative',
          borderRadius: '8px',
          overflow: 'hidden',
          background: 'rgba(12, 16, 29, 0.6)',
          border: '1px solid rgba(255, 255, 255, 0.05)'
        }}
      >
        {filteredData.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }} className="mono">
            <Sparkles size={16} style={{ marginRight: 8 }} /> Loading TradingView Canvas Chart...
          </div>
        )}
      </div>
    </div>
  );
}
