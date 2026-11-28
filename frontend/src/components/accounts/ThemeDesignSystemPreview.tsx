import { 
  Terminal, 
  Shield, 
  LayoutGrid, 
  Command, 
  ArrowUpRight, 
  Zap, 
  TrendingUp,
  Apple,
  FileSpreadsheet
} from 'lucide-react';
import { ThemeMode } from '../../context/ThemeContext';
import './ThemeDesignSystemPreview.css';

export interface ThemeDesignSystemPreviewProps {
  themeKey: ThemeMode;
  compact?: boolean;
}

export function ThemeDesignSystemPreview({ themeKey, compact = false }: ThemeDesignSystemPreviewProps) {
  switch (themeKey) {
    case 'dusk':
      return (
        <div className={`sys-preview-wrap sys-preview-dusk ${compact ? 'compact' : ''}`} aria-hidden="true">
          {/* Mini App Nav */}
          <div className="dusk-chrome-bar">
            <div className="dusk-branch-tag">
              <Zap size={compact ? 9 : 11} style={{ color: '#818cf8' }} />
              <span>VAULTRA // COCKPIT</span>
            </div>
            <span className="dusk-pr-badge">5 VAULTS</span>
          </div>

          {/* Core MultiTrader Ticker & P&L */}
          <div className="dusk-metric-row">
            <div>
              <div className="dusk-metric-label">RELIANCE · NSE</div>
              <div className="dusk-metric-val">₹2,984.50</div>
            </div>
            <span className="dusk-gain-pill">
              <TrendingUp size={10} /> +2.4%
            </span>
          </div>

          {/* Linear Precision Hairline Wave with Electric Indigo Area */}
          <div className="dusk-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="dusk-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M 0 24 Q 40 22 75 14 T 160 4 L 160 28 L 0 28 Z" fill="url(#dusk-grad)" />
              <path d="M 0 24 Q 40 22 75 14 T 160 4" fill="none" stroke="#6366f1" strokeWidth="1.75" />
            </svg>
          </div>

          {/* MultiTrader Execution Controls */}
          <div className="dusk-actions-row">
            <div className="dusk-trade-btns">
              <span className="dusk-btn-buy">BUY</span>
              <span className="dusk-btn-sell">SELL</span>
            </div>
            <span className="dusk-action-btn">
              <span>Quick Trade</span>
              <kbd><Command size={9} />K</kbd>
            </span>
          </div>
        </div>
      );

    case 'bloomberg':
      return (
        <div className={`sys-preview-wrap sys-preview-bloomberg ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="bbg-crt-scanline" />
          
          {/* Bloomberg Terminal Top Bar */}
          <div className="bbg-chrome-bar">
            <span className="bbg-terminal-title">
              <Terminal size={compact ? 9 : 11} /> BBG TERMINAL // NSE &lt;GO&gt;
            </span>
            <span className="bbg-blink-cursor">_</span>
          </div>

          {/* Ticker Tape */}
          <div className="bbg-ticker-strip">
            <span>NIFTY: 24,148.20 ▲ +0.82%</span>
            {!compact && <span>BNF: 51,840 ▲</span>}
          </div>

          {/* Metrics Grid */}
          <div className="bbg-metric-grid">
            <div className="bbg-cell">
              <div className="bbg-cell-hdr">NAV.VAL &lt;GO&gt;</div>
              <div className="bbg-cell-num">₹54,49,200</div>
            </div>
            <div className="bbg-cell right">
              <div className="bbg-cell-hdr">P&amp;L 1D</div>
              <div className="bbg-cell-gain">+₹8.49L (+18.4%)</div>
            </div>
          </div>

          {/* Bloomberg Stepped CRT Data Wave */}
          <div className="bbg-sparkline-wrap">
            <svg viewBox="0 0 160 24" className="sys-spark-svg" preserveAspectRatio="none">
              <path
                d="M 0 20 H 25 V 16 H 55 V 18 H 80 V 11 H 115 V 14 H 140 V 6 H 160"
                fill="none"
                stroke="#00ff66"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          {/* Bloomberg Terminal Function Key Buttons */}
          <div className="bbg-keys-row">
            <span className="bbg-fn-key buy">&lt;F3 BUY&gt;</span>
            <span className="bbg-fn-key sell">&lt;F4 SELL&gt;</span>
            <span className="bbg-fn-key">&lt;F1 HELP&gt;</span>
          </div>
        </div>
      );

    case 'zen':
      return (
        <div className={`sys-preview-wrap sys-preview-zen ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="zen-specular-sheen" />
          
          {/* Apple Cupertino Vault Top Bar */}
          <div className="zen-chrome-bar">
            <div className="zen-traffic-lights">
              <span className="zen-traffic-dot close" />
              <span className="zen-traffic-dot minimize" />
              <span className="zen-traffic-dot zoom" />
            </div>
            <div className="zen-os-pill">
              <Apple size={compact ? 9 : 11} />
              <span>Cupertino Vault</span>
            </div>
          </div>

          {/* Instrument & Wealth Metric */}
          <div className="zen-metric-box">
            <div className="zen-metric-caption">HDFCBANK · Apple Private Vault</div>
            <div className="zen-metric-split">
              <span className="zen-metric-amt">₹1,742.10</span>
              <span className="zen-pill-gain">+1.8% Today</span>
            </div>
          </div>

          {/* Apple System Blue Precision Curve */}
          <div className="zen-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="zen-apple-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0a84ff" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#0a84ff" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M 0 22 C 35 24, 60 14, 90 15 C 120 16, 135 6, 160 4 L 160 28 L 0 28 Z" fill="url(#zen-apple-grad)" />
              <path d="M 0 22 C 35 24, 60 14, 90 15 C 120 16, 135 6, 160 4" fill="none" stroke="#0a84ff" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>

          {/* Liquid Glass Segmented Horizon Control */}
          {!compact && (
            <div className="zen-segmented-control">
              <span className="zen-seg-item active">1D</span>
              <span className="zen-seg-item">1W</span>
              <span className="zen-seg-item">1M</span>
              <span className="zen-seg-item">1Y</span>
              <span className="zen-seg-item">ALL</span>
            </div>
          )}

          {/* Apple Pill Action Buttons */}
          <div className="zen-actions-row">
            <span className="zen-apple-btn primary">Allocate</span>
            <span className="zen-apple-btn secondary">Audit</span>
          </div>
        </div>
      );

    case 'swiss':
      return (
        <div className={`sys-preview-wrap sys-preview-swiss ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="swiss-grid-guide" />
          
          {/* Swiss Modernist Header */}
          <div className="swiss-header-strip">
            <span className="swiss-arch-tag">
              <LayoutGrid size={compact ? 9 : 11} /> ZURICH GRID // DIN 476
            </span>
            <span className="swiss-grid-spec">MODULAR 1:1.618</span>
          </div>

          {/* Modular Grid Telemetry */}
          <div className="swiss-modular-grid">
            <div className="swiss-cell main-cell">
              <span className="swiss-cell-label">TCS.NSE · EXECUTION TICKET</span>
              <div className="swiss-val-row">
                <span className="swiss-display-num">₹4,120.00</span>
                <span className="swiss-signal-badge">+1.6%</span>
              </div>
            </div>

            {!compact && (
              <div className="swiss-cell meta-cell">
                <span className="swiss-cell-label">GRID RULE</span>
                <span className="swiss-mono-stat">12-COL FIXED</span>
              </div>
            )}
          </div>

          {/* Swiss Modernist Signal Orthogonal Waveform */}
          <div className="swiss-sparkline-wrap">
            <svg viewBox="0 0 160 24" className="sys-spark-svg" preserveAspectRatio="none">
              <path
                d="M 0 20 L 24 20 L 24 14 L 52 14 L 52 18 L 84 18 L 84 8 L 118 8 L 118 12 L 140 12 L 140 4 L 160 4"
                fill="none"
                stroke="#000000"
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* Swiss Order Dispatch Button */}
          <div className="swiss-actions-row">
            <span className="swiss-action-btn primary">
              <span>DISPATCH ORDER</span>
              <ArrowUpRight size={10} />
            </span>
            {!compact && (
              <span className="swiss-action-btn secondary">
                <span>AUDIT GRID</span>
              </span>
            )}
          </div>
        </div>
      );

    case 'light':
      return (
        <div className={`sys-preview-wrap sys-preview-light ${compact ? 'compact' : ''}`} aria-hidden="true">
          {/* Executive Publication Masthead */}
          <div className="light-chrome-bar">
            <span className="light-pub-volume">VAULTRA EXECUTIVE // VOL. 26</span>
            <span className="light-audit-badge">
              <Shield size={compact ? 9 : 10} /> AUDITED
            </span>
          </div>

          {/* Editorial Asset Card */}
          <div className="light-editorial-box">
            <div className="light-editorial-title">INFY · Equity Wealth Holding</div>
            <div className="light-editorial-val-row">
              <span className="light-editorial-value">₹1,890.00</span>
              <span className="light-mint-badge">+3.1% YTD</span>
            </div>
          </div>

          {/* Stripe Daylight Editorial Area Chart */}
          <div className="light-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="light-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M 0 24 C 35 22, 60 16, 95 16 C 125 16, 140 8, 160 5 L 160 28 L 0 28 Z" fill="url(#light-grad)" />
              <path d="M 0 24 C 35 22, 60 16, 95 16 C 125 16, 140 8, 160 5" fill="none" stroke="#2563eb" strokeWidth="2" />
            </svg>
          </div>

          {!compact && (
            <div className="light-ratio-divider">
              <span className="light-ratio-caption">Alpha Spread</span>
              <span className="light-ratio-stat">+6.4% vs Nifty 50</span>
            </div>
          )}

          {/* Publication Order Action Buttons */}
          <div className="light-actions-row">
            <span className="light-btn-primary">Allocate Capital</span>
            <span className="light-btn-secondary">Export</span>
          </div>
        </div>
      );

    case 'financial':
      return (
        <div className={`sys-preview-wrap sys-preview-financial ${compact ? 'compact' : ''}`} aria-hidden="true">
          {/* CFO Statement Bar */}
          <div className="financial-chrome-bar">
            <span className="financial-pub-title">
              <FileSpreadsheet size={compact ? 9 : 11} style={{ color: '#059669' }} />
              <span>P&amp;L STATEMENT // FY27</span>
            </span>
            <span className="financial-audit-badge">STATUTORY</span>
          </div>

          {/* Statement Line with Variance and F/U tag */}
          <div className="financial-statement-box">
            <div className="financial-line-row">
              <span className="financial-line-name">NET PORTFOLIO SURPLUS</span>
              <span className="financial-actual-val">₹54,49,200.00</span>
            </div>
            <div className="financial-variance-row">
              <span className="financial-budget-ref">BUDGET: ₹50,00,000.00</span>
              <span className="financial-variance-pill favorable">
                +₹4,49,200.00 (+9.0%) F
              </span>
            </div>
          </div>

          {/* Mini Signed Waterfall Graphic */}
          <div className="financial-waterfall-preview">
            <svg viewBox="0 0 160 22" className="sys-spark-svg" preserveAspectRatio="none">
              {/* Step 1: Base Invested Capital */}
              <rect x="5" y="10" width="24" height="12" fill="#1F2937" rx="1" />
              {/* Step 2: Realized Yield Inflow (Green) */}
              <rect x="35" y="4" width="24" height="8" fill="#059669" rx="1" />
              {/* Step 3: Margin Draw (Red) */}
              <rect x="65" y="6" width="24" height="4" fill="#DC2626" rx="1" />
              {/* Step 4: Alpha Dividend Inflow (Green) */}
              <rect x="95" y="2" width="24" height="6" fill="#059669" rx="1" />
              {/* Step 5: Ending Net Asset Value */}
              <rect x="125" y="2" width="28" height="20" fill="#2563EB" rx="1" />
              {/* Connector hairlines */}
              <line x1="29" y1="10" x2="35" y2="10" stroke="#9CA3AF" strokeWidth="1" strokeDasharray="2,2" />
              <line x1="59" y1="6" x2="65" y2="6" stroke="#9CA3AF" strokeWidth="1" strokeDasharray="2,2" />
              <line x1="89" y1="6" x2="95" y2="6" stroke="#9CA3AF" strokeWidth="1" strokeDasharray="2,2" />
              <line x1="119" y1="2" x2="125" y2="2" stroke="#9CA3AF" strokeWidth="1" strokeDasharray="2,2" />
            </svg>
          </div>

          {/* Statement Action Controls */}
          <div className="financial-actions-row">
            <span className="financial-btn-primary">DRILL STATEMENT</span>
            {!compact && <span className="financial-btn-secondary">AUDIT EXPORT</span>}
          </div>
        </div>
      );

    default:
      return null;
  }
}
