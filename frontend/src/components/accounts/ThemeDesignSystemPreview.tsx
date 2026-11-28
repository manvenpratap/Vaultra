import { 
  Shield, 
  Command, 
  Zap, 
  TrendingUp,
  Apple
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

    default:
      return null;
  }
}
