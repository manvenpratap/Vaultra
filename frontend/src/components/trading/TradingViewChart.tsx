import { useEffect, useRef, useState, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { getThemeToken } from '../../utils/themeHelper';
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
  HistogramSeriesOptions
} from 'lightweight-charts';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { 
  Activity, 
  Sliders, 
  Maximize2, 
  Minimize2, 
  X, 
  Search, 
  ChevronDown,
  TrendingUp,
  TrendingDown,
  Layers
} from 'lucide-react';
import { 
  OHLCPoint, 
  calculateSMA, 
  calculateEMA, 
  calculateBollingerBands, 
  calculateVWAP, 
  calculateSupertrend, 
  calculateDonchian, 
  calculatePivotPoints, 
  calculateRSI, 
  calculateMACD, 
  calculateStochastic, 
  calculateATR,
  calculateSMC
} from '../../utils/indicators';
import { 
  IndicatorSelectorModal, 
  ActiveIndicatorsConfig, 
  DEFAULT_INDICATORS_CONFIG 
} from './IndicatorSelectorModal';
import { fetchInstrumentAnalytics } from '../../utils/api';
import { TickerAutocomplete } from './TickerAutocomplete';
import './TradingViewChart.css';

export interface TradingViewChartProps {
  symbol: string;
  ohlcData?: OHLCPoint[];
  currentPrice?: number;
  height?: number;
  isSelected?: boolean;
  onSelect?: () => void;
  allowSymbolChange?: boolean;
  onSymbolChange?: (newSymbol: string) => void;
  onRemove?: () => void;
  onMaximize?: () => void;
  isMaximized?: boolean;
  availableSymbols?: string[];
  holdingSymbols?: string[];
  initialConfig?: ActiveIndicatorsConfig;
  onQuickTrade?: (symbol: string, side: 'BUY' | 'SELL') => void;
}

export function TradingViewChart({
  symbol,
  ohlcData: externalOhlc,
  currentPrice,
  height = 340,
  isSelected = false,
  onSelect,
  allowSymbolChange = true,
  onSymbolChange,
  onRemove,
  onMaximize,
  isMaximized = false,
  availableSymbols = ['NIFTY 50', 'BANKNIFTY', 'RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS', 'ITC', 'LT', 'SBIN'],
  holdingSymbols = [],
  initialConfig = DEFAULT_INDICATORS_CONFIG,
  onQuickTrade
}: TradingViewChartProps) {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);

  // Series References
  const candlestickSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  // Moving Average Series
  const sma20Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma100Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const sma200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema9Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema21Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema200Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const vwapRef = useRef<ISeriesApi<'Line'> | null>(null);

  // Channels & Levels
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbMiddleRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const supertrendRef = useRef<ISeriesApi<'Line'> | null>(null);
  const donchianUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const donchianMiddleRef = useRef<ISeriesApi<'Line'> | null>(null);
  const donchianLowerRef = useRef<ISeriesApi<'Line'> | null>(null);
  const pivotRef = useRef<ISeriesApi<'Line'> | null>(null);
  const pivotR1Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const pivotS1Ref = useRef<ISeriesApi<'Line'> | null>(null);

  // Sub-scale Oscillators
  const rsiRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSignalRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const stochKRef = useRef<ISeriesApi<'Line'> | null>(null);
  const stochDRef = useRef<ISeriesApi<'Line'> | null>(null);
  const atrRef = useRef<ISeriesApi<'Line'> | null>(null);
  const smcLinesRef = useRef<any[]>([]);

  // State
  const [internalOhlc, setInternalOhlc] = useState<OHLCPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [timeframe, setTimeframe] = useState<'1W' | '1M' | '3M' | '1Y' | 'ALL'>('3M');
  const [indicatorsConfig, setIndicatorsConfig] = useState<ActiveIndicatorsConfig>(() => {
    const saved = localStorage.getItem(`vaultra_chart_ind_${symbol}`);
    if (saved) {
      try { return { ...initialConfig, ...JSON.parse(saved) }; } catch (e) {}
    }
    return initialConfig;
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hoveredPoint, setHoveredPoint] = useState<OHLCPoint | null>(null);
  const [hoveredIndicators, setHoveredIndicators] = useState<Record<string, number | string>>({});

  // Symbol Picker Search & State
  const [isSymbolDropdownOpen, setIsSymbolDropdownOpen] = useState(false);
  const [symbolSearchQuery, setSymbolSearchQuery] = useState('');
  const [symbolCategory, setSymbolCategory] = useState<'ALL' | 'HOLDINGS' | 'INDICES' | 'FNO'>('ALL');
  const symbolDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    if (!isSymbolDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (symbolDropdownRef.current && !symbolDropdownRef.current.contains(e.target as Node)) {
        setIsSymbolDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isSymbolDropdownOpen]);

  // Fetch OHLC data if external data is missing or symbol changes
  useEffect(() => {
    if (externalOhlc && externalOhlc.length > 0) {
      setInternalOhlc(externalOhlc);
      return;
    }

    setInternalOhlc([]);
    setLoadingHistory(true);
    fetchInstrumentAnalytics(symbol)
      .then(res => {
        if (res && Array.isArray(res.ohlc_history) && res.ohlc_history.length > 0) {
          setInternalOhlc(res.ohlc_history);
        } else {
          setInternalOhlc([]);
        }
      })
      .catch((err) => {
        console.warn('fetchInstrumentAnalytics notice:', err);
        setInternalOhlc([]);
      })
      .finally(() => setLoadingHistory(false));
  }, [symbol, externalOhlc]);

  // Live tick streaming: update the active real-time candle as currentPrice ticks
  useEffect(() => {
    if (!candlestickSeriesRef.current || !currentPrice || currentPrice <= 0 || filteredData.length === 0) return;
    const lastBar = filteredData[filteredData.length - 1];
    if (!lastBar) return;
    try {
      candlestickSeriesRef.current.update({
        time: lastBar.date as any,
        open: lastBar.open,
        high: Math.max(lastBar.high, currentPrice),
        low: Math.min(lastBar.low, currentPrice),
        close: currentPrice,
      });
    } catch {}
  }, [currentPrice]);

  // Persist indicators config
  useEffect(() => {
    localStorage.setItem(`vaultra_chart_ind_${symbol}`, JSON.stringify(indicatorsConfig));
  }, [indicatorsConfig, symbol]);

  // Sanitize & Deduplicate Data
  const sanitizedData = useMemo(() => {
    const raw = (externalOhlc && externalOhlc.length > 0) ? externalOhlc : internalOhlc;
    if (!raw || raw.length === 0) return [];
    
    const sorted = [...raw].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const map = new Map<string, OHLCPoint>();
    sorted.forEach(d => {
      const dateStr = d.date.split('T')[0];
      map.set(dateStr, { ...d, date: dateStr });
    });
    return Array.from(map.values());
  }, [externalOhlc, internalOhlc]);

  // Filter Data by Timeframe
  const filteredData = useMemo(() => {
    if (sanitizedData.length === 0) return [];
    if (timeframe === '1W') return sanitizedData.slice(-7);
    if (timeframe === '1M') return sanitizedData.slice(-22);
    if (timeframe === '3M') return sanitizedData.slice(-65);
    if (timeframe === '1Y') return sanitizedData.slice(-252);
    return sanitizedData;
  }, [sanitizedData, timeframe]);

  // ─── Mathematical Indicator Calculations ────────────────────────────────────
  const sma20Data = useMemo(() => indicatorsConfig.sma20 ? calculateSMA(filteredData, 20) : [], [filteredData, indicatorsConfig.sma20]);
  const sma50Data = useMemo(() => indicatorsConfig.sma50 ? calculateSMA(filteredData, 50) : [], [filteredData, indicatorsConfig.sma50]);
  const sma100Data = useMemo(() => indicatorsConfig.sma100 ? calculateSMA(filteredData, 100) : [], [filteredData, indicatorsConfig.sma100]);
  const sma200Data = useMemo(() => indicatorsConfig.sma200 ? calculateSMA(filteredData, 200) : [], [filteredData, indicatorsConfig.sma200]);

  const ema9Data = useMemo(() => indicatorsConfig.ema9 ? calculateEMA(filteredData, 9) : [], [filteredData, indicatorsConfig.ema9]);
  const ema21Data = useMemo(() => indicatorsConfig.ema21 ? calculateEMA(filteredData, 21) : [], [filteredData, indicatorsConfig.ema21]);
  const ema50Data = useMemo(() => indicatorsConfig.ema50 ? calculateEMA(filteredData, 50) : [], [filteredData, indicatorsConfig.ema50]);
  const ema200Data = useMemo(() => indicatorsConfig.ema200 ? calculateEMA(filteredData, 200) : [], [filteredData, indicatorsConfig.ema200]);
  const vwapData = useMemo(() => indicatorsConfig.vwap ? calculateVWAP(filteredData) : [], [filteredData, indicatorsConfig.vwap]);

  const bbData = useMemo(() => indicatorsConfig.bollingerBands ? calculateBollingerBands(filteredData, 20, 2) : { upper: [], middle: [], lower: [] }, [filteredData, indicatorsConfig.bollingerBands]);
  const supertrendData = useMemo(() => indicatorsConfig.supertrend ? calculateSupertrend(filteredData, 10, 3) : { supertrend: [], direction: [] }, [filteredData, indicatorsConfig.supertrend]);
  const donchianData = useMemo(() => indicatorsConfig.donchian ? calculateDonchian(filteredData, 20) : { upper: [], middle: [], lower: [] }, [filteredData, indicatorsConfig.donchian]);
  const pivotData = useMemo(() => indicatorsConfig.pivotPoints ? calculatePivotPoints(filteredData) : { pivot: [], r1: [], r2: [], s1: [], s2: [] }, [filteredData, indicatorsConfig.pivotPoints]);

  const rsiData = useMemo(() => indicatorsConfig.rsi ? calculateRSI(filteredData, 14) : [], [filteredData, indicatorsConfig.rsi]);
  const macdData = useMemo(() => indicatorsConfig.macd ? calculateMACD(filteredData, 12, 26, 9) : { macd: [], signal: [], histogram: [] }, [filteredData, indicatorsConfig.macd]);
  const stochData = useMemo(() => indicatorsConfig.stochastic ? calculateStochastic(filteredData, 14, 3, 3) : { k: [], d: [] }, [filteredData, indicatorsConfig.stochastic]);
  const atrData = useMemo(() => indicatorsConfig.atr ? calculateATR(filteredData, 14) : [], [filteredData, indicatorsConfig.atr]);
  const smcData = useMemo(() => {
    if (indicatorsConfig.smcOrderBlocks || indicatorsConfig.smcFVG) {
      return calculateSMC(filteredData);
    }
    return { orderBlocks: [], fairValueGaps: [], bias: 'NEUTRAL' as const };
  }, [filteredData, indicatorsConfig.smcOrderBlocks, indicatorsConfig.smcFVG]);

  // Determine whether any oscillator is active to reserve bottom sub-pane margin
  const hasOscillator = indicatorsConfig.rsi || indicatorsConfig.macd || indicatorsConfig.stochastic || indicatorsConfig.atr;

  // Initialize Lightweight Chart Instance
  useEffect(() => {
    if (!chartContainerRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
      chartInstanceRef.current = null;
    }

    const container = chartContainerRef.current;
    const chart = createChart(container, {
      width: container.clientWidth || 600,
      height: height,
      layout: {
        background: { color: isLight ? '#ffffff' : 'transparent' },
        textColor: getThemeToken('--text-secondary', isLight ? '#475569' : '#94a3b8'),
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.04)' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: getThemeToken('--accent-cyan', isLight ? '#2563eb' : '#00f5d4'), width: 1, style: 3, labelBackgroundColor: isLight ? '#1e293b' : '#0c101d' },
        horzLine: { color: getThemeToken('--accent-cyan', isLight ? '#2563eb' : '#00f5d4'), width: 1, style: 3, labelBackgroundColor: isLight ? '#1e293b' : '#0c101d' },
      },
      rightPriceScale: {
        borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.08)',
        alignLabels: true,
        scaleMargins: {
          top: 0.08,
          bottom: hasOscillator ? 0.38 : (indicatorsConfig.volume ? 0.22 : 0.08),
        },
      },
      timeScale: {
        borderColor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.08)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
    });

    chartInstanceRef.current = chart;

    // 1. Candlestick Series
    const upColor = getThemeToken('--profit-green', isLight ? '#047857' : '#10b981');
    const downColor = getThemeToken('--loss-red', isLight ? '#dc2626' : '#fb7185');
    candlestickSeriesRef.current = chart.addSeries(CandlestickSeries, {
      upColor,
      downColor,
      borderUpColor: upColor,
      borderDownColor: downColor,
      wickUpColor: upColor,
      wickDownColor: downColor,
    } as Partial<CandlestickSeriesOptions>);

    // 2. Volume Series
    volumeSeriesRef.current = chart.addSeries(HistogramSeries, {
      color: isLight ? 'rgba(4, 120, 87, 0.25)' : 'rgba(0, 245, 212, 0.3)',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    } as Partial<HistogramSeriesOptions>);

    try {
      chart.priceScale('volume').applyOptions({
        scaleMargins: {
          top: hasOscillator ? 0.58 : 0.76,
          bottom: hasOscillator ? 0.28 : 0.0,
        },
      });
    } catch (e) {
      // Ignored if scale auto-configures
    }

    // 3. Moving Averages Overlays
    sma20Ref.current = chart.addSeries(LineSeries, { color: '#ffab00', lineWidth: 1, priceLineVisible: false, title: 'SMA 20' });
    sma50Ref.current = chart.addSeries(LineSeries, { color: '#0066ff', lineWidth: 1, priceLineVisible: false, title: 'SMA 50' });
    sma100Ref.current = chart.addSeries(LineSeries, { color: '#a855f7', lineWidth: 1, priceLineVisible: false, title: 'SMA 100' });
    sma200Ref.current = chart.addSeries(LineSeries, { color: '#ff2a6d', lineWidth: 2, priceLineVisible: false, title: 'SMA 200' });

    ema9Ref.current = chart.addSeries(LineSeries, { color: '#00f5d4', lineWidth: 1, priceLineVisible: false, title: 'EMA 9' });
    ema21Ref.current = chart.addSeries(LineSeries, { color: '#facc15', lineWidth: 1, priceLineVisible: false, title: 'EMA 21' });
    ema50Ref.current = chart.addSeries(LineSeries, { color: '#6366f1', lineWidth: 1, priceLineVisible: false, title: 'EMA 50' });
    ema200Ref.current = chart.addSeries(LineSeries, { color: '#f43f5e', lineWidth: 2, priceLineVisible: false, title: 'EMA 200' });
    vwapRef.current = chart.addSeries(LineSeries, { color: '#38bdf8', lineWidth: 2, lineStyle: 2, priceLineVisible: false, title: 'VWAP' });

    // 4. Bollinger Bands Overlays
    bbUpperRef.current = chart.addSeries(LineSeries, { color: '#00f5d4', lineWidth: 1, lineStyle: 2, priceLineVisible: false, title: 'BB Upper' });
    bbMiddleRef.current = chart.addSeries(LineSeries, { color: '#ffab00', lineWidth: 1, lineStyle: 3, priceLineVisible: false, title: 'BB Mid' });
    bbLowerRef.current = chart.addSeries(LineSeries, { color: '#ff2a6d', lineWidth: 1, lineStyle: 2, priceLineVisible: false, title: 'BB Lower' });

    // 5. Supertrend Overlay
    supertrendRef.current = chart.addSeries(LineSeries, { color: '#10b981', lineWidth: 2, priceLineVisible: false, title: 'Supertrend' });

    // 6. Donchian Channel Overlays
    donchianUpperRef.current = chart.addSeries(LineSeries, { color: '#fb923c', lineWidth: 1, priceLineVisible: false, title: 'Donchian Up' });
    donchianMiddleRef.current = chart.addSeries(LineSeries, { color: '#fdba74', lineWidth: 1, lineStyle: 2, priceLineVisible: false, title: 'Donchian Mid' });
    donchianLowerRef.current = chart.addSeries(LineSeries, { color: '#fb923c', lineWidth: 1, priceLineVisible: false, title: 'Donchian Low' });

    // 7. Pivot Points
    pivotRef.current = chart.addSeries(LineSeries, { color: '#eab308', lineWidth: 1, lineStyle: 2, priceLineVisible: false, title: 'Pivot (P)' });
    pivotR1Ref.current = chart.addSeries(LineSeries, { color: '#ff2a6d', lineWidth: 1, lineStyle: 3, priceLineVisible: false, title: 'R1' });
    pivotS1Ref.current = chart.addSeries(LineSeries, { color: '#10b981', lineWidth: 1, lineStyle: 3, priceLineVisible: false, title: 'S1' });

    // 8. Oscillator Sub-Panes (Bound to dedicated bottom priceScaleId: 'oscillator')
    rsiRef.current = chart.addSeries(LineSeries, { color: '#c084fc', lineWidth: 1, priceScaleId: 'oscillator', title: 'RSI 14' });
    macdRef.current = chart.addSeries(LineSeries, { color: '#38bdf8', lineWidth: 1, priceScaleId: 'oscillator', title: 'MACD' });
    macdSignalRef.current = chart.addSeries(LineSeries, { color: '#f59e0b', lineWidth: 1, lineStyle: 2, priceScaleId: 'oscillator', title: 'Signal' });
    macdHistRef.current = chart.addSeries(HistogramSeries, { priceScaleId: 'oscillator', title: 'Hist' });

    stochKRef.current = chart.addSeries(LineSeries, { color: '#38bdf8', lineWidth: 1, priceScaleId: 'oscillator', title: '%K' });
    stochDRef.current = chart.addSeries(LineSeries, { color: '#f472b6', lineWidth: 1, lineStyle: 2, priceScaleId: 'oscillator', title: '%D' });
    atrRef.current = chart.addSeries(LineSeries, { color: '#fbbf24', lineWidth: 1, priceScaleId: 'oscillator', title: 'ATR' });

    try {
      chart.priceScale('oscillator').applyOptions({
        scaleMargins: {
          top: 0.72,
          bottom: 0.02,
        },
      });
    } catch (e) {
      // Ignored if scale auto-configures
    }

    // Crosshair Tooltip Subscription
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoveredPoint(null);
        setHoveredIndicators({});
        return;
      }
      const candle = param.seriesData.get(candlestickSeriesRef.current!) as CandlestickData;
      const vol = param.seriesData.get(volumeSeriesRef.current!) as HistogramData;

      if (candle) {
        setHoveredPoint({
          date: String(param.time),
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: vol ? vol.value : 0,
        });

        // Extract Indicator Values at Hover Point
        const curInd: Record<string, number | string> = {};
        if (sma20Ref.current) {
          const val = param.seriesData.get(sma20Ref.current) as LineData;
          if (val) curInd['SMA20'] = val.value;
        }
        if (sma50Ref.current) {
          const val = param.seriesData.get(sma50Ref.current) as LineData;
          if (val) curInd['SMA50'] = val.value;
        }
        if (sma200Ref.current) {
          const val = param.seriesData.get(sma200Ref.current) as LineData;
          if (val) curInd['SMA200'] = val.value;
        }
        if (ema9Ref.current) {
          const val = param.seriesData.get(ema9Ref.current) as LineData;
          if (val) curInd['EMA9'] = val.value;
        }
        if (vwapRef.current) {
          const val = param.seriesData.get(vwapRef.current) as LineData;
          if (val) curInd['VWAP'] = val.value;
        }
        if (rsiRef.current) {
          const val = param.seriesData.get(rsiRef.current) as LineData;
          if (val) curInd['RSI'] = val.value;
        }
        if (macdRef.current) {
          const val = param.seriesData.get(macdRef.current) as LineData;
          if (val) curInd['MACD'] = val.value;
        }
        if (supertrendRef.current) {
          const val = param.seriesData.get(supertrendRef.current) as LineData;
          if (val) curInd['ST'] = val.value;
        }
        setHoveredIndicators(curInd);
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      if (entries.length === 0 || !entries[0].contentRect) return;
      const { width: newWidth, height: newHeight } = entries[0].contentRect;
      if (chartInstanceRef.current && newWidth > 0) {
        chartInstanceRef.current.applyOptions({ width: newWidth, height: newHeight || height });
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
  }, [height, hasOscillator, indicatorsConfig.volume, theme]);

  // Push Data into Series whenever filteredData or indicator computations change
  useEffect(() => {
    if (!candlestickSeriesRef.current || !volumeSeriesRef.current) return;

    // 1. Candlestick
    const cData: CandlestickData[] = filteredData.map(d => ({
      time: d.date as any,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));
    candlestickSeriesRef.current.setData(cData);

    // 2. Volume
    if (indicatorsConfig.volume) {
      const vData: HistogramData[] = filteredData.map(d => ({
        time: d.date as any,
        value: d.volume,
        color: d.close >= d.open 
          ? (isLight ? 'rgba(4, 120, 87, 0.4)' : 'rgba(0, 245, 212, 0.35)') 
          : (isLight ? 'rgba(220, 38, 38, 0.4)' : 'rgba(255, 42, 109, 0.35)'),
      }));
      volumeSeriesRef.current.setData(vData);
    } else {
      volumeSeriesRef.current.setData([]);
    }

    // 3. Moving Averages
    if (sma20Ref.current) sma20Ref.current.setData(indicatorsConfig.sma20 ? sma20Data as any : []);
    if (sma50Ref.current) sma50Ref.current.setData(indicatorsConfig.sma50 ? sma50Data as any : []);
    if (sma100Ref.current) sma100Ref.current.setData(indicatorsConfig.sma100 ? sma100Data as any : []);
    if (sma200Ref.current) sma200Ref.current.setData(indicatorsConfig.sma200 ? sma200Data as any : []);

    if (ema9Ref.current) ema9Ref.current.setData(indicatorsConfig.ema9 ? ema9Data as any : []);
    if (ema21Ref.current) ema21Ref.current.setData(indicatorsConfig.ema21 ? ema21Data as any : []);
    if (ema50Ref.current) ema50Ref.current.setData(indicatorsConfig.ema50 ? ema50Data as any : []);
    if (ema200Ref.current) ema200Ref.current.setData(indicatorsConfig.ema200 ? ema200Data as any : []);
    if (vwapRef.current) vwapRef.current.setData(indicatorsConfig.vwap ? vwapData as any : []);

    // 4. Bollinger Bands
    if (bbUpperRef.current) bbUpperRef.current.setData(indicatorsConfig.bollingerBands ? bbData.upper as any : []);
    if (bbMiddleRef.current) bbMiddleRef.current.setData(indicatorsConfig.bollingerBands ? bbData.middle as any : []);
    if (bbLowerRef.current) bbLowerRef.current.setData(indicatorsConfig.bollingerBands ? bbData.lower as any : []);

    // 5. Supertrend
    if (supertrendRef.current) {
      if (indicatorsConfig.supertrend && supertrendData.supertrend.length > 0) {
        supertrendRef.current.setData(supertrendData.supertrend as any);
      } else {
        supertrendRef.current.setData([]);
      }
    }

    // 6. Donchian Channels
    if (donchianUpperRef.current) donchianUpperRef.current.setData(indicatorsConfig.donchian ? donchianData.upper as any : []);
    if (donchianMiddleRef.current) donchianMiddleRef.current.setData(indicatorsConfig.donchian ? donchianData.middle as any : []);
    if (donchianLowerRef.current) donchianLowerRef.current.setData(indicatorsConfig.donchian ? donchianData.lower as any : []);

    // 7. Pivot Points
    if (pivotRef.current) pivotRef.current.setData(indicatorsConfig.pivotPoints ? pivotData.pivot as any : []);
    if (pivotR1Ref.current) pivotR1Ref.current.setData(indicatorsConfig.pivotPoints ? pivotData.r1 as any : []);
    if (pivotS1Ref.current) pivotS1Ref.current.setData(indicatorsConfig.pivotPoints ? pivotData.s1 as any : []);

    // 8. Oscillators
    if (rsiRef.current) rsiRef.current.setData(indicatorsConfig.rsi ? rsiData as any : []);
    if (macdRef.current) macdRef.current.setData(indicatorsConfig.macd ? macdData.macd as any : []);
    if (macdSignalRef.current) macdSignalRef.current.setData(indicatorsConfig.macd ? macdData.signal as any : []);
    if (macdHistRef.current) macdHistRef.current.setData(indicatorsConfig.macd ? macdData.histogram as any : []);
    if (stochKRef.current) stochKRef.current.setData(indicatorsConfig.stochastic ? stochData.k as any : []);
    if (stochDRef.current) stochDRef.current.setData(indicatorsConfig.stochastic ? stochData.d as any : []);
    if (atrRef.current) atrRef.current.setData(indicatorsConfig.atr ? atrData as any : []);

    // 9. SMC Dynamic Order Blocks & Fair Value Gaps
    smcLinesRef.current.forEach(line => {
      try {
        candlestickSeriesRef.current?.removePriceLine(line);
      } catch (e) {
        // Ignored
      }
    });
    smcLinesRef.current = [];

    if (candlestickSeriesRef.current) {
      if (indicatorsConfig.smcOrderBlocks && smcData.orderBlocks.length > 0) {
        const unmitigated = smcData.orderBlocks.filter(o => !o.mitigated).slice(-3);
        unmitigated.forEach(ob => {
          const isBull = ob.direction === 'BULLISH';
          const color = isBull ? '#10b981' : '#f43f5e';
          try {
            const lineTop = candlestickSeriesRef.current!.createPriceLine({
              price: ob.high,
              color,
              lineWidth: 1,
              lineStyle: 0,
              axisLabelVisible: true,
              title: isBull ? 'DEMAND OB' : 'SUPPLY OB',
            });
            const lineBottom = candlestickSeriesRef.current!.createPriceLine({
              price: ob.low,
              color,
              lineWidth: 1,
              lineStyle: 2,
              axisLabelVisible: true,
              title: isBull ? 'DEMAND INV' : 'SUPPLY INV',
            });
            smcLinesRef.current.push(lineTop, lineBottom);
          } catch (e) {
            // Price line creation error
          }
        });
      }

      if (indicatorsConfig.smcFVG && smcData.fairValueGaps.length > 0) {
        const activeFVGs = smcData.fairValueGaps.filter(f => !f.mitigated).slice(-2);
        activeFVGs.forEach(fvg => {
          try {
            const lineTop = candlestickSeriesRef.current!.createPriceLine({
              price: fvg.top,
              color: '#818cf8',
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: 'FVG TOP',
            });
            const lineBottom = candlestickSeriesRef.current!.createPriceLine({
              price: fvg.bottom,
              color: '#818cf8',
              lineWidth: 1,
              lineStyle: 1,
              axisLabelVisible: true,
              title: 'FVG BOT',
            });
            smcLinesRef.current.push(lineTop, lineBottom);
          } catch (e) {
            // Price line creation error
          }
        });
      }

      if (indicatorsConfig.smcLiquidity && filteredData.length >= 2) {
        const prevBar = filteredData[filteredData.length - 2];
        try {
          const pdh = candlestickSeriesRef.current!.createPriceLine({
            price: prevBar.high,
            color: '#f59e0b',
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: 'PDH LIQ',
          });
          const pdl = candlestickSeriesRef.current!.createPriceLine({
            price: prevBar.low,
            color: '#06b6d4',
            lineWidth: 1,
            lineStyle: 2,
            axisLabelVisible: true,
            title: 'PDL LIQ',
          });
          smcLinesRef.current.push(pdh, pdl);
        } catch {
          // Price line creation error
        }
      }

      if (indicatorsConfig.smcStructure && filteredData.length >= 12) {
        const priorSlice = filteredData.slice(-20, -1);
        const swingHigh = Math.max(...priorSlice.map(b => b.high));
        const swingLow = Math.min(...priorSlice.map(b => b.low));
        const lastBar = filteredData[filteredData.length - 1];
        const bosUp = lastBar.close > swingHigh;
        const bosDn = lastBar.close < swingLow;
        try {
          const bosLine = candlestickSeriesRef.current!.createPriceLine({
            price: bosDn && !bosUp ? swingLow : swingHigh,
            color: bosDn && !bosUp ? '#f43f5e' : '#34d399',
            lineWidth: 1,
            lineStyle: 0,
            axisLabelVisible: true,
            title: bosUp ? 'BOS UP' : bosDn ? 'BOS DN' : 'STRUCT HI',
          });
          smcLinesRef.current.push(bosLine);
        } catch {
          // Price line creation error
        }
      }
    }

    if (chartInstanceRef.current && cData.length > 0) {
      chartInstanceRef.current.timeScale().fitContent();
    }
  }, [
    filteredData, indicatorsConfig,
    sma20Data, sma50Data, sma100Data, sma200Data,
    ema9Data, ema21Data, ema50Data, ema200Data, vwapData,
    bbData, supertrendData, donchianData, pivotData,
    rsiData, macdData, stochData, atrData, smcData
  ]);

  // Derived price stats
  const activeHover = hoveredPoint || (filteredData.length ? filteredData[filteredData.length - 1] : null);
  const firstClose = filteredData.length ? filteredData[0].close : 1;
  const lastClose = currentPrice || (activeHover ? activeHover.close : firstClose);
  const changePct = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

  const toggleOverlayLayer = (key: keyof ActiveIndicatorsConfig) => {
    const updated = { ...indicatorsConfig, [key]: !indicatorsConfig[key] };
    setIndicatorsConfig(updated);
    try {
      localStorage.setItem(`vaultra_chart_ind_${symbol}`, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }
  };

  const microEvents = useMemo(() => {
    if (filteredData.length < 2) return [];
    const last = filteredData[filteredData.length - 1];
    const prev = filteredData[filteredData.length - 2];
    const events: Array<{ tag: string; tone: 'bull' | 'bear' | 'neutral' }> = [];
    if (prev.close > 0) {
      const gapPct = ((last.open - prev.close) / prev.close) * 100;
      if (Math.abs(gapPct) >= 0.15) {
        events.push({
          tag: `${gapPct >= 0 ? 'Gap up' : 'Gap down'} ${gapPct >= 0 ? '+' : ''}${gapPct.toFixed(2)}%`,
          tone: gapPct >= 0 ? 'bull' : 'bear',
        });
      }
    }
    if (last.high > prev.high && last.close < prev.high) {
      events.push({ tag: `PDH swept @ ${formatCurrency(prev.high)}`, tone: 'bear' });
    } else if (last.high > prev.high) {
      events.push({ tag: `PDH cleared ${formatCurrency(prev.high)}`, tone: 'bull' });
    }
    if (last.low < prev.low && last.close > prev.low) {
      events.push({ tag: `PDL swept @ ${formatCurrency(prev.low)}`, tone: 'bull' });
    }
    if (filteredData.length >= 12) {
      const priorSlice = filteredData.slice(-20, -1);
      const sHi = Math.max(...priorSlice.map(b => b.high));
      const sLo = Math.min(...priorSlice.map(b => b.low));
      if (last.close > sHi) events.push({ tag: 'BOS up', tone: 'bull' });
      else if (last.close < sLo) events.push({ tag: 'BOS down', tone: 'bear' });
    }
    const openOB = smcData.orderBlocks.filter(o => !o.mitigated).slice(-1)[0];
    if (openOB) {
      events.push({
        tag: `Order block (${openOB.direction === 'BULLISH' ? 'Bull' : 'Bear'})`,
        tone: openOB.direction === 'BULLISH' ? 'bull' : 'bear',
      });
    }
    const openFVGs = smcData.fairValueGaps.filter(f => !f.mitigated).length;
    if (openFVGs > 0) {
      events.push({ tag: `${openFVGs} open FVG`, tone: 'neutral' });
    }
    return events;
  }, [filteredData, smcData]);
  const isUp = changePct >= 0;

  const activeIndicatorCount = Object.values(indicatorsConfig).filter(Boolean).length;

  const isFno = (sym: string) => {
    const s = sym.toUpperCase();
    return s.startsWith('NFO:') || s.endsWith('FUT') || s.endsWith('CE') || s.endsWith('PE');
  };

  const isIndex = (sym: string) => {
    const s = sym.toUpperCase();
    if (isFno(s)) return false;
    return s.startsWith('NIFTY') || s.startsWith('BANKNIFTY') || s.startsWith('SENSEX') || s.startsWith('FINNIFTY') || s.startsWith('MIDCPNIFTY');
  };

  const isHolding = (sym: string) => {
    return holdingSymbols.includes(sym.toUpperCase());
  };

  const trimmedSearch = symbolSearchQuery.trim().toUpperCase();

  const filteredSymbolOptions = useMemo(() => {
    return availableSymbols.filter(s => {
      const sUpper = s.toUpperCase();
      if (symbolCategory === 'HOLDINGS' && !isHolding(sUpper)) return false;
      if (symbolCategory === 'INDICES' && !isIndex(sUpper)) return false;
      if (symbolCategory === 'FNO' && !isFno(sUpper)) return false;
      if (trimmedSearch && !sUpper.includes(trimmedSearch)) return false;
      return true;
    });
  }, [availableSymbols, symbolCategory, trimmedSearch, holdingSymbols]);

  const exactMatch = availableSymbols.some(s => s.toUpperCase() === trimmedSearch);

  const handleSelectSymbol = (newSym: string) => {
    const clean = newSym.trim().toUpperCase();
    if (!clean) return;
    onSymbolChange?.(clean);
    setIsSymbolDropdownOpen(false);
    setSymbolSearchQuery('');
  };

  return (
    <div 
      className={`chart-container-card ${isSelected ? 'chart-tile-active' : ''}`}
      onClick={onSelect}
    >
      {/* ── Tile Header ── */}
      <div className="chart-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {/* Symbol Title & Interactive Dropdown */}
          <div className="symbol-dropdown-wrapper" ref={symbolDropdownRef}>
            {allowSymbolChange ? (
              <div 
                className="symbol-badge-btn"
                onClick={e => {
                  e.stopPropagation();
                  setIsSymbolDropdownOpen(!isSymbolDropdownOpen);
                }}
              >
                <span className="symbol-title mono">{symbol}</span>
                <ChevronDown size={14} color="var(--accent-cyan)" />
              </div>
            ) : (
              <div className="symbol-title mono">{symbol}</div>
            )}

            {/* Dropdown Menu */}
            {isSymbolDropdownOpen && (
              <div role="presentation" className="symbol-dropdown-popover glass-card" onClick={e => e.stopPropagation()}>
                <div style={{ padding: '4px', marginBottom: '8px' }}>
                  <TickerAutocomplete
                    value={symbolSearchQuery}
                    onChange={val => setSymbolSearchQuery(val)}
                    onSelect={sym => handleSelectSymbol(sym)}
                    placeholder="Search symbols & F&O contracts (e.g. RELIANCE, NIFTY FUT)..."
                    autoFocus
                    size="compact"
                  />
                </div>

                {/* Category Filter Chips */}
                <div className="dropdown-category-chips">
                  <button 
                    type="button" 
                    className={`cat-chip ${symbolCategory === 'ALL' ? 'active' : ''}`}
                    onClick={() => setSymbolCategory('ALL')}
                  >
                    All ({availableSymbols.length})
                  </button>
                  <button 
                    type="button" 
                    className={`cat-chip ${symbolCategory === 'HOLDINGS' ? 'active' : ''}`}
                    onClick={() => setSymbolCategory('HOLDINGS')}
                  >
                    Holdings ({holdingSymbols.length || availableSymbols.filter(isHolding).length})
                  </button>
                  <button 
                    type="button" 
                    className={`cat-chip ${symbolCategory === 'INDICES' ? 'active' : ''}`}
                    onClick={() => setSymbolCategory('INDICES')}
                  >
                    Indices ({availableSymbols.filter(isIndex).length})
                  </button>
                  <button 
                    type="button" 
                    className={`cat-chip ${symbolCategory === 'FNO' ? 'active' : ''}`}
                    onClick={() => setSymbolCategory('FNO')}
                  >
                    F&O ({availableSymbols.filter(isFno).length})
                  </button>
                </div>

                {/* Options List */}
                <div className="dropdown-options-list">
                  {trimmedSearch && !exactMatch && (
                    <div
                      className="dropdown-opt custom-add-opt"
                      onPointerDown={() => handleSelectSymbol(trimmedSearch)}
                      onClick={() => handleSelectSymbol(trimmedSearch)}
                    >
                      <span className="mono" style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                        <Search size={12} />
                        <span>Load <strong>"{trimmedSearch}"</strong></span>
                      </span>
                      <span className="mono enter-pill">↵ Enter</span>
                    </div>
                  )}

                  {filteredSymbolOptions.map(sym => {
                    const symUpper = sym.toUpperCase();
                    const isHold = isHolding(symUpper);
                    const isIdx = isIndex(symUpper);
                    const isDerivative = isFno(symUpper);

                    return (
                      <div
                        key={sym}
                        className={`dropdown-opt ${sym === symbol ? 'active' : ''}`}
                        onPointerDown={() => handleSelectSymbol(sym)}
                        onClick={() => handleSelectSymbol(sym)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="mono" style={{ fontWeight: 700 }}>{sym}</span>
                          {isHold && <span className="sym-badge holding">HOLDING</span>}
                          {isIdx && <span className="sym-badge index">INDEX</span>}
                          {isDerivative && (
                            <span 
                              className="sym-badge fno mono" 
                              style={{ 
                                background: 'color-mix(in srgb, var(--accent-purple, #ba68c8) 18%, transparent)', 
                                color: 'var(--accent-purple, #ba68c8)',
                                border: '1px solid color-mix(in srgb, var(--accent-purple, #ba68c8) 30%, transparent)' 
                              }}
                            >
                              F&O
                            </span>
                          )}
                        </div>
                        {sym === symbol && <span className="current-dot">●</span>}
                      </div>
                    );
                  })}

                  {filteredSymbolOptions.length === 0 && !trimmedSearch && (
                    <div className="dropdown-empty-hint mono">No tickers in this category</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Price & Change Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="chart-ltp mono">{formatCurrency(lastClose)}</span>
            <span className={`chart-chg-badge mono ${isUp ? 'profit' : 'loss'}`}>
              {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {formatPercent(changePct)}
            </span>
          </div>

          {/* Quick Buy / Sell Direct Execution Pills */}
          {onQuickTrade && (
            <div role="presentation" className="quick-trade-pills" onClick={e => e.stopPropagation()}>
              <button 
                className="qtrade-btn buy" 
                onClick={() => onQuickTrade(symbol, 'BUY')}
                title={`Quick Buy 1 share of ${symbol}`}
              >
                BUY
              </button>
              <button 
                className="qtrade-btn sell" 
                onClick={() => onQuickTrade(symbol, 'SELL')}
                title={`Quick Sell 1 share of ${symbol}`}
              >
                SELL
              </button>
            </div>
          )}
        </div>

        {/* Action Controls & Indicators Modal Button */}
        <div role="presentation" className="chart-header-controls" onClick={e => e.stopPropagation()}>
          {/* Granular Microstructure & Overlay Layer Pills */}
          <div className="chart-layer-pills" role="group" aria-label="Chart microstructure overlay layers">
            <button
              type="button"
              className={`tf-btn smc-zone-toggle-btn ${indicatorsConfig.smcOrderBlocks ? 'active' : ''}`}
              onClick={() => toggleOverlayLayer('smcOrderBlocks')}
              title="Toggle Institutional Demand / Supply Order Blocks"
            >
              <Layers size={11} />
              <span>Order Block</span>
            </button>
            <button
              type="button"
              className={`tf-btn smc-zone-toggle-btn ${indicatorsConfig.smcFVG ? 'active' : ''}`}
              onClick={() => toggleOverlayLayer('smcFVG')}
              title="Toggle Unmitigated Fair Value Gaps (FVG)"
            >
              <span>FVGs</span>
            </button>
            <button
              type="button"
              className={`tf-btn smc-zone-toggle-btn ${indicatorsConfig.smcStructure ? 'active' : ''}`}
              onClick={() => toggleOverlayLayer('smcStructure')}
              title="Toggle Swing Break-of-Structure (BOS) Levels"
            >
              <span>Structure</span>
            </button>
            <button
              type="button"
              className={`tf-btn smc-zone-toggle-btn ${indicatorsConfig.smcLiquidity ? 'active' : ''}`}
              onClick={() => toggleOverlayLayer('smcLiquidity')}
              title="Toggle Prior-Day High / Low (PDH / PDL) Liquidity Levels"
            >
              <span>PDH/PDL</span>
            </button>
            <button
              type="button"
              className={`tf-btn smc-zone-toggle-btn ${indicatorsConfig.vwap ? 'active' : ''}`}
              onClick={() => toggleOverlayLayer('vwap')}
              title="Toggle Volume-Weighted Average Price (VWAP)"
            >
              <span>VWAP</span>
            </button>
          </div>

          {/* Indicators Trigger */}
          <button
            className={`tf-btn indicator-trigger ${activeIndicatorCount > 0 ? 'active' : ''}`}
            onClick={() => setIsModalOpen(true)}
            title="Configure Technical Indicators (SMA, EMA, BB, Supertrend, RSI, MACD)"
          >
            <Sliders size={12} color={activeIndicatorCount > 0 ? 'var(--accent-cyan)' : 'currentColor'} />
            <span>Indicators ({activeIndicatorCount})</span>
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

          {/* Maximize / Restore Toggle */}
          {onMaximize && (
            <button className="icon-action-btn" onClick={onMaximize} title={isMaximized ? 'Restore View' : 'Maximize Chart'}>
              {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}

          {/* Close Tile Button in Multi-Chart Mode */}
          {onRemove && (
            <button className="icon-action-btn close" onClick={onRemove} title="Remove this chart tile">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* ── Interactive Crosshair Legend Bar ── */}
      <div className="chart-interactive-legend">
        {activeHover ? (
          <div className="mono legend-data-row">
            <span>D: <strong style={{ color: 'var(--accent-cyan)' }}>{activeHover.date}</strong></span>
            <span>O: <strong>{formatCurrency(activeHover.open)}</strong></span>
            <span>H: <strong style={{ color: 'var(--profit-green)' }}>{formatCurrency(activeHover.high)}</strong></span>
            <span>L: <strong style={{ color: 'var(--loss-red)' }}>{formatCurrency(activeHover.low)}</strong></span>
            <span>C: <strong>{formatCurrency(activeHover.close)}</strong></span>
            {indicatorsConfig.volume && <span>VOL: <strong style={{ color: 'var(--accent-amber)' }}>{activeHover.volume.toLocaleString('en-IN')}</strong></span>}
            
            {/* Live Indicator Values on Crosshair */}
            {Object.entries(hoveredIndicators).map(([name, val]) => (
              <span key={name} className="live-ind-pill">
                {name}: <strong style={{ color: 'var(--accent-cyan)' }}>{typeof val === 'number' ? val.toFixed(2) : val}</strong>
              </span>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Hover over candles to inspect precise OHLCV & technical signals.</div>
        )}

        {/* Active Indicators Pills Legend */}
        <div className="active-indicators-pills">
          {indicatorsConfig.sma20 && <span className="ind-pill"><span style={{ color: '#ffab00' }}>●</span> SMA 20</span>}
          {indicatorsConfig.sma50 && <span className="ind-pill"><span style={{ color: '#60a5fa' }}>●</span> SMA 50</span>}
          {indicatorsConfig.sma200 && <span className="ind-pill"><span style={{ color: '#ff2a6d' }}>●</span> SMA 200</span>}
          {indicatorsConfig.ema9 && <span className="ind-pill"><span style={{ color: '#00f5d4' }}>●</span> EMA 9</span>}
          {indicatorsConfig.ema21 && <span className="ind-pill"><span style={{ color: '#facc15' }}>●</span> EMA 21</span>}
          {indicatorsConfig.vwap && <span className="ind-pill"><span style={{ color: '#38bdf8' }}>●</span> VWAP</span>}
          {indicatorsConfig.bollingerBands && <span className="ind-pill"><span style={{ color: '#00f5d4' }}>●</span> BB (20,2)</span>}
          {indicatorsConfig.supertrend && <span className="ind-pill"><span style={{ color: '#10b981' }}>●</span> Supertrend</span>}
          {indicatorsConfig.rsi && <span className="ind-pill"><span style={{ color: '#c084fc' }}>●</span> RSI (14)</span>}
          {indicatorsConfig.macd && <span className="ind-pill"><span style={{ color: '#38bdf8' }}>●</span> MACD (12,26,9)</span>}
        </div>
      </div>

      {/* ── TradingView Lightweight Canvas Container ── */}
      <div 
        ref={chartContainerRef} 
        style={{ 
          width: '100%', 
          height: `${height}px`, 
          position: 'relative',
          borderRadius: '8px',
          overflow: 'hidden',
          background: isLight ? '#ffffff' : 'rgba(10, 14, 26, 0.7)',
          border: isLight ? '1px solid rgba(15, 23, 42, 0.08)' : '1px solid rgba(255, 255, 255, 0.05)'
        }}
      >
        {loadingHistory && (
          <div className="chart-loading-overlay mono">
            <Activity size={16} style={{ color: 'var(--accent-cyan)', marginRight: 8 }} />
            Loading {symbol} candlestick data...
          </div>
        )}
        {!loadingHistory && filteredData.length === 0 && (
          <div className="chart-loading-overlay mono" style={{ color: 'var(--text-secondary)' }}>
            No historical candle data available for {symbol}.
          </div>
        )}
      </div>

      {/* Timestamped Microstructure Event Strip */}
      {microEvents.length > 0 && (
        <div className="chart-micro-strip mono" aria-label="Detected microstructure events">
          <span className="chart-micro-label">BAR EVENTS</span>
          {microEvents.map((ev, i) => (
            <span key={i} className={`chart-micro-pill tone-${ev.tone}`}>
              {ev.tag}
            </span>
          ))}
        </div>
      )}

      {/* Indicators Configuration Modal */}
      <IndicatorSelectorModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        config={indicatorsConfig}
        onChange={setIndicatorsConfig}
      />
    </div>
  );
}
