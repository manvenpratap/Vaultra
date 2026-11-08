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
      {/* Header */}
      <div className="theme-switcher-header">
        <div className="theme-switcher-header-left">
          <div className="theme-header-icon-box">
            <Palette size={20} />
          </div>
          <div>
            <div className="theme-super-badge">Architectural systems</div>
            <h3 className="theme-header-title">Visual workspace engine</h3>
            <p className="theme-header-subtitle">
              Select an iconic design philosophy. Every theme enforces distinct geometric radii, surface elevation, and typographic balance.
            </p>
          </div>
        </div>

        <div className="theme-current-active-pill">
          <span>Active:</span>
          <strong>{THEME_DETAILS[theme]?.name}</strong>
        </div>
      </div>

      {/* Theme Cards Grid */}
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
              {/* Specular Bar */}
              <div className="theme-card-specular-bar" style={{ background: detail.primaryAccent }} />

              {/* Header */}
              <div className="theme-card-header">
                <div className="theme-icon-wrap" style={{ color: detail.primaryAccent }}>
                  {THEME_ICONS[themeKey]}
                </div>
                <div className="theme-name-group">
                  <div className="theme-title-row">
                    <span className="theme-name">{detail.name}</span>
                    {detail.badge && (
                      <span className="theme-archetype-badge">{detail.badge}</span>
                    )}
                  </div>
                  <div className="theme-system-label">{detail.designSystem}</div>
                </div>

                {isActive ? (
                  <div className="theme-active-check-badge" title="Active workspace">
                    <Check size={14} strokeWidth={2.5} />
                  </div>
                ) : (
                  <div className="theme-unselected-indicator">
                    {detail.tag}
                  </div>
                )}
              </div>

              {/* Geometry Specs */}
              <div className="theme-specs-strip">
                <span className="theme-spec-pill">
                  <Shield size={10} /> {detail.geometry || 'Balanced radii'}
                </span>
                <span className="theme-spec-pill">
                  <Activity size={10} /> {detail.borderStyle || 'Hairline border'}
                </span>
              </div>

              {/* Architectural Specimen Viewport */}
              <div className="theme-specimen-viewport" aria-hidden="true">
                <div className="theme-specimen-bar">
                  <span className="theme-specimen-role">{detail.tag}</span>
                  <span className="theme-specimen-status">online</span>
                </div>

                <div className="theme-specimen-body">
                  <div className="theme-specimen-metric-row">
                    <div>
                      <div className="theme-specimen-label">Portfolio NAV</div>
                      <div className="theme-specimen-value" style={{ color: detail.primaryAccent }}>
                        ₹54.49L
                      </div>
                    </div>
                    <div className="theme-specimen-change" style={{ color: detail.palette.profit, background: `${detail.palette.profit}18` }}>
                      +18.4%
                    </div>
                  </div>

                  {/* SVG Micro Area Sparkline */}
                  <div className="theme-sparkline-wrap">
                    <svg viewBox="0 0 160 36" className="theme-sparkline-svg" preserveAspectRatio="none">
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

                  {/* Micro Actions */}
                  <div className="theme-specimen-actions">
                    <span className="theme-action-pill pill-buy">Buy</span>
                    <span className="theme-action-pill pill-hedge">Hedge</span>
                  </div>
                </div>
              </div>

              {/* Design Principles Chips */}
              <div className="theme-principles-chips">
                {detail.principles?.map((p, idx) => (
                  <span key={idx} className="theme-principle-chip">{p}</span>
                ))}
              </div>

              {/* Typography */}
              <div className="theme-typography-row">
                <span className="theme-font-pairing-label">Type:</span>
                <span className="theme-font-pairing-value">{detail.fontPairing}</span>
              </div>

              {/* Palette Spectrum */}
              <div className="theme-palette-spectrum" title="Base, Surface, Accent, Gain, Loss">
                <div className="spectrum-pill-wrap" title={`Base ground: ${detail.palette.bg}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.bg }} />
                  <span className="spectrum-label">Base</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Surface card: ${detail.palette.surface}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.surface }} />
                  <span className="spectrum-label">Surf</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Primary accent: ${detail.palette.accent}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.accent }} />
                  <span className="spectrum-label">Accent</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Profit signal: ${detail.palette.profit}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.profit }} />
                  <span className="spectrum-label">Gain</span>
                </div>
                <div className="spectrum-pill-wrap" title={`Loss signal: ${detail.palette.loss}`}>
                  <span className="spectrum-pill" style={{ background: detail.palette.loss }} />
                  <span className="spectrum-label">Loss</span>
                </div>
              </div>

              {/* Footer */}
              <div className="theme-card-footer">
                {isActive ? (
                  <button type="button" className="theme-action-btn btn-active" tabIndex={-1}>
                    <Check size={12} strokeWidth={2.5} /> Active workspace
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
