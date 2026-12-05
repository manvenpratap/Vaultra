import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Sliders, 
  X, 
  Check, 
  RotateCcw
} from 'lucide-react';
import './IndicatorSelectorModal.css';

export interface ActiveIndicatorsConfig {
  sma20: boolean;
  sma50: boolean;
  sma100: boolean;
  sma200: boolean;
  ema9: boolean;
  ema21: boolean;
  ema50: boolean;
  ema200: boolean;
  vwap: boolean;
  bollingerBands: boolean;
  supertrend: boolean;
  donchian: boolean;
  pivotPoints: boolean;
  rsi: boolean;
  macd: boolean;
  stochastic: boolean;
  atr: boolean;
  volume: boolean;
  smcOrderBlocks: boolean;
  smcFVG: boolean;
  smcStructure?: boolean;
  smcLiquidity?: boolean;
}

export const DEFAULT_INDICATORS_CONFIG: ActiveIndicatorsConfig = {
  sma20: true,
  sma50: true,
  sma100: false,
  sma200: false,
  ema9: false,
  ema21: false,
  ema50: false,
  ema200: false,
  vwap: false,
  bollingerBands: false,
  supertrend: false,
  donchian: false,
  pivotPoints: false,
  rsi: false,
  macd: false,
  stochastic: false,
  atr: false,
  volume: true,
  smcOrderBlocks: true,
  smcFVG: false,
  smcStructure: false,
  smcLiquidity: false,
};

interface IndicatorItem {
  id: keyof ActiveIndicatorsConfig;
  name: string;
  shortName: string;
  category: 'trend' | 'channels' | 'oscillators' | 'levels';
  description: string;
  color: string;
  badge?: string;
}

const INDICATORS_CATALOG: IndicatorItem[] = [
  // Trend & Moving Averages
  { id: 'sma20', name: 'SMA 20 (Simple Moving Average)', shortName: 'SMA 20', category: 'trend', description: 'Short-term 20-period price trend line', color: '#ffab00' },
  { id: 'sma50', name: 'SMA 50 (Intermediate Trend)', shortName: 'SMA 50', category: 'trend', description: 'Intermediate 50-day institutional baseline', color: '#0066ff' },
  { id: 'sma100', name: 'SMA 100 (Quarterly Trend)', shortName: 'SMA 100', category: 'trend', description: 'Medium-term 100-day trend average', color: '#a855f7' },
  { id: 'sma200', name: 'SMA 200 (Long-Term Structural)', shortName: 'SMA 200', category: 'trend', description: 'Major 200-day bull/bear market dividing line', color: '#ff2a6d', badge: 'GOLDEN/DEATH CROSS' },
  { id: 'ema9', name: 'EMA 9 (Fast Momentum)', shortName: 'EMA 9', category: 'trend', description: 'Fast 9-period exponential momentum filter', color: '#00f5d4' },
  { id: 'ema21', name: 'EMA 21 (Pullback Trend)', shortName: 'EMA 21', category: 'trend', description: '21-period dynamic pullback support level', color: '#facc15' },
  { id: 'ema50', name: 'EMA 50 (Dynamic Trend)', shortName: 'EMA 50', category: 'trend', description: '50-period exponential baseline', color: '#6366f1' },
  { id: 'ema200', name: 'EMA 200 (Macro Exponential)', shortName: 'EMA 200', category: 'trend', description: 'Macro 200 exponential moving average', color: '#f43f5e' },
  { id: 'vwap', name: 'VWAP (Volume Weighted Avg Price)', shortName: 'VWAP', category: 'trend', description: 'Benchmark true price weighted by trading volume', color: '#38bdf8', badge: 'INSTITUTIONAL' },

  // Channels & Volatility
  { id: 'bollingerBands', name: 'Bollinger Bands (20, 2σ)', shortName: 'Bollinger Bands', category: 'channels', description: 'Volatility envelope (Upper, SMA 20 Middle, Lower)', color: '#00f5d4' },
  { id: 'supertrend', name: 'Supertrend (ATR 10, Mult 3.0)', shortName: 'Supertrend', category: 'channels', description: 'Dynamic ATR trend reversal stop line (Bull/Bear)', color: '#10b981', badge: 'TREND FLIP' },
  { id: 'donchian', name: 'Donchian Channels (20)', shortName: 'Donchian (20)', category: 'channels', description: '20-period Highest High & Lowest Low breakout channel', color: '#fb923c' },

  // Levels & S&R
  { id: 'pivotPoints', name: 'Classic Pivot Points (P, R1/R2, S1/S2)', shortName: 'Pivot Points', category: 'levels', description: 'Calculated mathematical support and resistance targets', color: '#eab308' },
  { id: 'smcOrderBlocks', name: 'Smart Money Order Blocks (Demand/Supply)', shortName: 'Order Blocks', category: 'levels', description: 'Institutional origin candles prior to aggressive displacement', color: '#10b981', badge: 'SMART MONEY' },
  { id: 'smcFVG', name: 'Fair Value Gaps / Imbalances', shortName: 'FVG Imbalance', category: 'levels', description: '3-candle liquidity voids awaiting retest or mitigation', color: '#818cf8', badge: 'LIQUIDITY VOID' },

  // Oscillators
  { id: 'rsi', name: 'RSI 14 (Relative Strength Index)', shortName: 'RSI (14)', category: 'oscillators', description: 'Momentum oscillator with 70 overbought & 30 oversold zones', color: '#c084fc', badge: 'MOMENTUM' },
  { id: 'macd', name: 'MACD (12, 26, 9 Divergence)', shortName: 'MACD', category: 'oscillators', description: 'MACD line, 9 EMA Signal line & green/red Histogram bars', color: '#38bdf8' },
  { id: 'stochastic', name: 'Stochastic Oscillator (14, 3, 3)', shortName: 'Stochastic', category: 'oscillators', description: 'Fast %K & %D oscillators with 80/20 extreme bounds', color: '#f472b6' },
  { id: 'atr', name: 'ATR 14 (Average True Range)', shortName: 'ATR (14)', category: 'oscillators', description: '14-period market volatility measurement', color: '#fbbf24' },
  { id: 'volume', name: 'Volume Histogram', shortName: 'Volume', category: 'oscillators', description: 'Real-time traded volume colored by candle direction', color: '#00f5d4' },
];

interface IndicatorSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ActiveIndicatorsConfig;
  onChange: (newConfig: ActiveIndicatorsConfig) => void;
}

export function IndicatorSelectorModal({ isOpen, onClose, config, onChange }: IndicatorSelectorModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'trend' | 'channels' | 'levels' | 'oscillators'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Lock background body scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Close on ESC keypress
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleToggle = (id: keyof ActiveIndicatorsConfig) => {
    onChange({
      ...config,
      [id]: !config[id]
    });
  };

  const applyPreset = (preset: 'default' | 'scalper' | 'trend' | 'all_in_one') => {
    if (preset === 'default') {
      onChange(DEFAULT_INDICATORS_CONFIG);
    } else if (preset === 'scalper') {
      onChange({
        ...DEFAULT_INDICATORS_CONFIG,
        sma20: false,
        sma50: false,
        ema9: true,
        ema21: true,
        vwap: true,
        supertrend: true,
        rsi: true,
        volume: true,
      });
    } else if (preset === 'trend') {
      onChange({
        ...DEFAULT_INDICATORS_CONFIG,
        sma20: false,
        sma50: true,
        sma200: true,
        bollingerBands: true,
        macd: true,
        volume: true,
      });
    } else if (preset === 'all_in_one') {
      onChange({
        ...DEFAULT_INDICATORS_CONFIG,
        sma20: true,
        sma50: true,
        bollingerBands: true,
        supertrend: true,
        rsi: true,
        macd: true,
        volume: true,
      });
    }
  };

  const filteredIndicators = INDICATORS_CATALOG.filter(ind => {
    const matchesCat = selectedCategory === 'all' || ind.category === selectedCategory;
    const matchesSearch = ind.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          ind.shortName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          ind.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const activeCount = Object.values(config).filter(Boolean).length;

  const modalContent = (
    <div className="indicator-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div role="presentation" className="indicator-modal-content glass-card" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="indicator-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="icon-badge">
              <Sliders size={18} color="var(--accent-cyan)" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Advanced Technical Indicators
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {activeCount} active indicator{activeCount !== 1 ? 's' : ''} on chart
              </span>
            </div>
          </div>
          <button className="close-btn" onClick={onClose} title="Close Modal">
            <X size={18} />
          </button>
        </div>

        {/* 1-Click Strategy Presets Bar */}
        <div className="presets-bar">
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Presets:
          </span>
          <button className="preset-btn" onClick={() => applyPreset('default')}>
            Default (SMA 20/50)
          </button>
          <button className="preset-btn" onClick={() => applyPreset('scalper')}>
            Scalper Pro (EMA + Supertrend + RSI)
          </button>
          <button className="preset-btn" onClick={() => applyPreset('trend')}>
            Swing Trend (SMA 50/200 + MACD)
          </button>
          <button className="preset-btn" onClick={() => applyPreset('all_in_one')}>
            Full Suite (BB + ST + RSI + MACD)
          </button>
        </div>

        {/* Search & Categories Tab Bar */}
        <div className="indicator-filters-row">
          <input
            type="text"
            placeholder="Search indicators (e.g. RSI, Supertrend, EMA)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="indicator-search-input"
          />

          <div className="category-pills">
            <button className={`cat-pill ${selectedCategory === 'all' ? 'active' : ''}`} onClick={() => setSelectedCategory('all')}>
              All ({INDICATORS_CATALOG.length})
            </button>
            <button className={`cat-pill ${selectedCategory === 'trend' ? 'active' : ''}`} onClick={() => setSelectedCategory('trend')}>
              Trend & MA
            </button>
            <button className={`cat-pill ${selectedCategory === 'channels' ? 'active' : ''}`} onClick={() => setSelectedCategory('channels')}>
              Channels
            </button>
            <button className={`cat-pill ${selectedCategory === 'oscillators' ? 'active' : ''}`} onClick={() => setSelectedCategory('oscillators')}>
              Oscillators
            </button>
            <button className={`cat-pill ${selectedCategory === 'levels' ? 'active' : ''}`} onClick={() => setSelectedCategory('levels')}>
              Pivot Levels
            </button>
          </div>
        </div>

        {/* Indicators List */}
        <div className="indicators-list-scroll">
          {filteredIndicators.map(item => {
            const isActive = !!config[item.id];
            return (
              <div 
                key={item.id} 
                className={`indicator-row ${isActive ? 'active' : ''}`}
                onClick={() => handleToggle(item.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                  <div className={`checkbox-box ${isActive ? 'checked' : ''}`}>
                    {isActive && <Check size={13} color="#000" strokeWidth={3} />}
                  </div>
                  <div className="indicator-color-dot" style={{ background: item.color }} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="indicator-title">{item.name}</span>
                      {item.badge && <span className="indicator-badge">{item.badge}</span>}
                    </div>
                    <p className="indicator-desc">{item.description}</p>
                  </div>
                </div>

                <div className="indicator-toggle-switch">
                  <div className={`switch-track ${isActive ? 'on' : 'off'}`}>
                    <div className="switch-thumb" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="indicator-modal-footer">
          <button className="btn-secondary" onClick={() => onChange(DEFAULT_INDICATORS_CONFIG)} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <button className="btn-primary" onClick={onClose} style={{ padding: '8px 24px', fontSize: '13px' }}>
            Done ({activeCount} Enabled)
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
