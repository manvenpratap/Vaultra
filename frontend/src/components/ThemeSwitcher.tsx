import React from 'react';
import { useTheme, THEME_DETAILS, ThemeMode } from '../context/ThemeContext';
import { 
  Palette, 
  Check, 
  Zap, 
  Terminal, 
  Sparkles, 
  Sun, 
  Layers, 
  ArrowRight,
  Shield,
  Activity
} from 'lucide-react';
import './ThemeSwitcher.css';

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  dusk: <Layers size={18} />,
  cyberpunk: <Zap size={18} />,
  bloomberg: <Terminal size={18} />,
  zen: <Sparkles size={18} />,
  light: <Sun size={18} />
};

// Generates an SVG sparkline path from numeric data
function generateSparklinePath(points: number[] = [20, 24, 28, 25, 34, 40, 38, 48, 54], width = 160, height = 36): { linePath: string; areaPath: string } {
  if (!points || points.length === 0) {
    return { linePath: '', areaPath: '' };
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const step = width / (points.length - 1);

  const coords = points.map((p, idx) => {
    const x = idx * step;
    const y = height - ((p - min) / range) * (height - 8) - 4;
    return { x, y };
  });

  const linePath = coords.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, '');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return { linePath, areaPath };
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="theme-switcher-container">
      {/* Top Banner & Architectural Overview */}
      <div className="theme-switcher-header">
        <div className="theme-switcher-header-left">
          <div className="theme-header-icon-box">
            <Palette size={20} />
          </div>
          <div>
            <div className="theme-super-badge mono">5 ARCHITECTURAL DESIGN SYSTEMS</div>
            <h3 className="theme-header-title">Visual Workspace &amp; Ergonomics Engine</h3>
            <p className="theme-header-subtitle">
              Select an iconic design philosophy. Every theme enforces distinct geometric radii, surface elevation, typographic hierarchy, and phosphor chromatics.
            </p>
          </div>
        </div>

        <div className="theme-current-active-pill mono">
          <span className="theme-active-pulse-dot" />
          ACTIVE: <strong>{THEME_DETAILS[theme]?.name}</strong>
        </div>
      </div>

      {/* 5-Card Responsive Architectural Grid */}
      <div className="theme-grid" role="radiogroup" aria-label="Visual Workspace Themes">
        {(Object.keys(THEME_DETAILS) as ThemeMode[]).map((themeKey) => {
          const detail = THEME_DETAILS[themeKey];
          const isActive = theme === themeKey;
          const sparkline = detail.sparkline || [20, 25, 22, 32, 28, 40, 44, 42, 52];
          const { linePath, areaPath } = generateSparklinePath(sparkline, 160, 36);

          return (
            <div
              key={themeKey}
              role="radio"
              aria-checked={isActive}
              tabIndex={0}
              className={`theme-card theme-card-${themeKey} ${isActive ? 'active' : ''}`}
              onClick={() => setTheme(themeKey)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setTheme(themeKey);
                }
              }}
            >
              {/* Card Ambient Glow / Top Specular Accent */}
              <div className="theme-card-specular-bar" style={{ background: detail.primaryAccent }} />

              {/* Card Header: Icon, Name, and Status Badge */}
              <div className="theme-card-header">
                <div className="theme-icon-wrap" style={{ color: detail.primaryAccent }}>
                  {THEME_ICONS[themeKey]}
                </div>
                <div className="theme-name-group">
                  <div className="theme-title-row">
                    <span className="theme-name">{detail.name}</span>
                    {detail.badge && (
                      <span className="theme-archetype-badge mono">{detail.badge}</span>
                    )}
                  </div>
                  <div className="theme-system-label mono">{detail.designSystem}</div>
                </div>

                {isActive ? (
                  <div className="theme-active-check-badge" title="Active Workspace">
                    <Check size={14} strokeWidth={3} />
                  </div>
                ) : (
                  <div className="theme-unselected-indicator mono">
                    {detail.tag}
                  </div>
                )}
              </div>

              {/* Architectural Specs: Geometry & Border DNA */}
              <div className="theme-specs-strip mono">
                <span className="theme-spec-pill">
                  <Shield size={10} /> {detail.geometry || 'Balanced Radii'}
                </span>
                <span className="theme-spec-pill">
                  <Activity size={10} /> {detail.borderStyle || 'Hairline 1px'}
                </span>
              </div>

              {/* Live Interactive Mini UI Viewport / Micro Terminal Canvas */}
              <div className="theme-mini-viewport" aria-hidden="true">
                {/* Micro Window Header */}
                <div className="mini-viewport-titlebar">
                  <div className="mini-window-dots">
                    <span className="mini-dot dot-red" />
                    <span className="mini-dot dot-yellow" />
                    <span className="mini-dot dot-green" />
                  </div>
                  <span className="mini-viewport-title mono">{detail.tag} TERMINAL</span>
                  <span className="mini-viewport-status mono">SYS.OK</span>
                </div>

                {/* Micro Metric & Live Sparkline */}
                <div className="mini-viewport-body">
                  <div className="mini-metric-row">
                    <div>
                      <div className="mini-metric-label mono">PORTFOLIO NAV</div>
                      <div className="mini-metric-value mono" style={{ color: detail.primaryAccent }}>
                        ₹54.49L
                      </div>
                    </div>
                    <div className="mini-metric-change mono" style={{ color: detail.palette.profit, background: `${detail.palette.profit}18` }}>
                      +18.4%
                    </div>
                  </div>

                  {/* SVG Micro Area Sparkline */}
                  <div className="mini-sparkline-wrap">
                    <svg viewBox="0 0 160 36" className="mini-sparkline-svg" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id={`gradient-${themeKey}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={detail.palette.profit} stopOpacity="0.35" />
                          <stop offset="100%" stopColor={detail.palette.profit} stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      <path d={areaPath} fill={`url(#gradient-${themeKey})`} />
                      <path d={linePath} fill="none" stroke={detail.palette.profit} strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </div>

                  {/* Micro Actions Pills */}
                  <div className="mini-actions-row mono">
                    <span className="mini-action-pill pill-buy">BUY NIFTY</span>
                    <span className="mini-action-pill pill-hedge">HEDGE DELTA</span>
                  </div>
                </div>
              </div>

              {/* Design Principles Chips */}
              <div className="theme-principles-chips mono">
                {detail.principles?.map((p, idx) => (
                  <span key={idx} className="theme-principle-chip">{p}</span>
                ))}
              </div>

              {/* Typography Preview */}
              <div className="theme-typography-row mono">
                <span className="theme-font-pairing-label">TYPE:</span>
                <span className="theme-font-pairing-value">{detail.fontPairing}</span>
              </div>

              {/* 5-Color Spectrum Swatches */}
              <div className="theme-palette-spectrum" title="Ground, Surface, Accent, Profit, Loss">
                <div className="spectrum-pill-wrap" title={`Base Ground: ${detail.palette.bg}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.bg, border: '1px solid rgba(255,255,255,0.18)' }} />
                  <span className="spectrum-label mono">BASE</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Surface Card: ${detail.palette.surface}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.surface, border: '1px solid rgba(255,255,255,0.18)' }} />
                  <span className="spectrum-label mono">SURF</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Primary Accent: ${detail.palette.accent}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.accent }} />
                  <span className="spectrum-label mono">ACCENT</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Profit Signal: ${detail.palette.profit}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.profit }} />
                  <span className="spectrum-label mono">GAIN</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Loss Signal: ${detail.palette.loss}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.loss }} />
                  <span className="spectrum-label mono">LOSS</span>
                </div>
              </div>

              {/* Card Footer / Action Button */}
              <div className="theme-card-footer">
                {isActive ? (
                  <button type="button" className="theme-action-btn btn-active" tabIndex={-1}>
                    <Check size={13} strokeWidth={2.5} /> Active Workspace
                  </button>
                ) : (
                  <button type="button" className="theme-action-btn btn-activate" tabIndex={-1}>
                    Apply {detail.tag} <ArrowRight size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
