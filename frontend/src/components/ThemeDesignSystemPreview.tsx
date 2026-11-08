import { GitBranch, Terminal, Shield, Sparkles, Zap, Command, ArrowUpRight } from 'lucide-react';
import { ThemeMode } from '../context/ThemeContext';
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
          <div className="dusk-chrome-bar">
            <div className="dusk-branch-tag">
              <GitBranch size={compact ? 9 : 11} />
              <span>main // f62385f</span>
            </div>
            <span className="dusk-pr-badge">PR-104 MERGED</span>
          </div>

          <div className="dusk-metric-row">
            <div>
              <div className="dusk-metric-label">PORTFOLIO NAV</div>
              <div className="dusk-metric-val">₹54,49,200</div>
            </div>
            <span className="dusk-gain-pill">+18.4%</span>
          </div>

          {/* Linear Precision Hairline Wave */}
          <div className="dusk-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="dusk-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M 0 24 Q 40 22 75 14 T 160 4 L 160 28 L 0 28 Z" fill="url(#dusk-grad)" />
              <path d="M 0 24 Q 40 22 75 14 T 160 4" fill="none" stroke="#6366f1" strokeWidth="1.75" />
            </svg>
          </div>

          {!compact && (
            <div className="dusk-cmd-chip">
              <span className="dusk-prompt">$</span>
              <code>multitrader rebalance --dry-run</code>
            </div>
          )}

          <div className="dusk-actions-row">
            <span className="dusk-action-btn">
              <span>Quick Trade</span>
              <kbd><Command size={9} />K</kbd>
            </span>
            <span className="dusk-tag-pill">P1 Priority</span>
          </div>
        </div>
      );

    case 'bloomberg':
      return (
        <div className={`sys-preview-wrap sys-preview-bloomberg ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="bbg-crt-scanline" />
          <div className="bbg-chrome-bar">
            <span className="bbg-terminal-title">
              <Terminal size={compact ? 9 : 11} /> BBG TERMINAL // NSE &lt;GO&gt;
            </span>
            <span className="bbg-blink-cursor">_</span>
          </div>

          <div className="bbg-ticker-strip">
            <span>NIFTY: 24,148.20 ▲ +0.82%</span>
            {!compact && <span>BANKNIFTY: 51,840.10 ▲</span>}
          </div>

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

          {!compact && (
            <div className="bbg-data-strip">
              <span>BID: 24,146 [1.4K]</span>
              <span>ASK: 24,150 [820]</span>
              <span>DELTA: +0.64</span>
            </div>
          )}

          <div className="bbg-keys-row">
            <span className="bbg-fn-key">&lt;F1 HELP&gt;</span>
            <span className="bbg-fn-key buy">&lt;F3 BUY&gt;</span>
            <span className="bbg-fn-key sell">&lt;F4 SELL&gt;</span>
          </div>
        </div>
      );

    case 'zen':
      return (
        <div className={`sys-preview-wrap sys-preview-zen ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="zen-specular-sheen" />
          <div className="zen-chrome-bar">
            <div className="zen-os-pill">
              <Sparkles size={compact ? 9 : 11} />
              <span>visionOS Spatial</span>
            </div>
            <div className="zen-status-dots">
              <span className="zen-dot" />
              <span className="zen-dot active" />
            </div>
          </div>

          <div className="zen-metric-box">
            <div className="zen-metric-caption">Consolidated Net Worth</div>
            <div className="zen-metric-split">
              <span className="zen-metric-amt">₹54.49 Lakh</span>
              <span className="zen-pill-gain">+18.4% Today</span>
            </div>
          </div>

          {/* Apple Liquid Spline Curve */}
          <div className="zen-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="zen-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d="M 0 22 C 35 24, 60 14, 90 15 C 120 16, 135 6, 160 4 L 160 28 L 0 28 Z" fill="url(#zen-grad)" />
              <path d="M 0 22 C 35 24, 60 14, 90 15 C 120 16, 135 6, 160 4" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>

          {!compact && (
            <div className="zen-segmented-control">
              <span className="zen-seg-item active">1D</span>
              <span className="zen-seg-item">1W</span>
              <span className="zen-seg-item">1M</span>
              <span className="zen-seg-item">1Y</span>
              <span className="zen-seg-item">ALL</span>
            </div>
          )}

          <div className="zen-actions-row">
            <span className="zen-apple-btn primary">Invest</span>
            <span className="zen-apple-btn secondary">Rebalance</span>
          </div>
        </div>
      );

    case 'cyberpunk':
      return (
        <div className={`sys-preview-wrap sys-preview-cyberpunk ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="cyber-grid-mesh" />
          <div className="cyber-corner-tick tl">[+]</div>
          <div className="cyber-corner-tick tr">[+]</div>

          <div className="cyber-chrome-bar">
            <span className="cyber-hud-title">
              <Zap size={compact ? 9 : 11} /> // SYS.HUD: NIGHT_CITY
            </span>
            <span className="cyber-hud-coord">LAT 35.68</span>
          </div>

          <div className="cyber-telemetry-box">
            <div className="cyber-telemetry-hdr">CORE_NAV // TELEMETRY</div>
            <div className="cyber-val-split">
              <span className="cyber-nav-val">₹54.49L</span>
              <span className="cyber-surge-tag">OVERCLOCK +18.4%</span>
            </div>
          </div>

          {/* Cyberpunk Sawtooth Telemetry Waveform */}
          <div className="cyber-sparkline-wrap">
            <svg viewBox="0 0 160 24" className="sys-spark-svg" preserveAspectRatio="none">
              <path
                d="M 0 18 L 18 22 L 32 10 L 48 24 L 68 8 L 88 20 L 108 5 L 126 16 L 144 3 L 160 7"
                fill="none"
                stroke="#01f4ff"
                strokeWidth="1.8"
                style={{ filter: 'drop-shadow(0 0 4px #01f4ff)' }}
              />
            </svg>
          </div>

          {!compact && (
            <div className="cyber-laser-gauge">
              <div className="cyber-gauge-track">
                <div className="cyber-gauge-fill" />
              </div>
              <div className="cyber-gauge-labels">
                <span>SIGNAL: ASYMMETRIC LONG</span>
                <span>82% PEAK</span>
              </div>
            </div>
          )}

          <div className="cyber-actions-row">
            <span className="cyber-tactical-btn">
              <span>DEPLOY HEDGE // 01</span>
              <ArrowUpRight size={10} />
            </span>
          </div>
        </div>
      );

    case 'light':
      return (
        <div className={`sys-preview-wrap sys-preview-light ${compact ? 'compact' : ''}`} aria-hidden="true">
          <div className="light-chrome-bar">
            <span className="light-pub-volume">VOL. 26 // ISSUE 04</span>
            <span className="light-audit-badge">
              <Shield size={compact ? 9 : 10} /> AUDITED
            </span>
          </div>

          <div className="light-editorial-box">
            <div className="light-editorial-title">Assets Under Management</div>
            <div className="light-editorial-val-row">
              <span className="light-editorial-value">₹54,49,200</span>
              <span className="light-mint-badge">+18.4% YTD</span>
            </div>
          </div>

          {/* Stripe Daylight Editorial Area Chart */}
          <div className="light-sparkline-wrap">
            <svg viewBox="0 0 160 28" className="sys-spark-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="light-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.2" />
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
