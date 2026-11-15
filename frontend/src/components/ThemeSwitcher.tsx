import React from 'react';
import { useTheme, THEME_DETAILS, ThemeMode } from '../context/ThemeContext';
import { 
  Palette, 
  Check, 
  LayoutGrid, 
  Terminal, 
  ShieldCheck, 
  Sun, 
  Layers, 
  ArrowRight
} from 'lucide-react';
import { ThemeDesignSystemPreview } from './ThemeDesignSystemPreview';
import './ThemeSwitcher.css';

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  dusk: <Layers size={18} />,
  swiss: <LayoutGrid size={18} />,
  bloomberg: <Terminal size={18} />,
  zen: <ShieldCheck size={18} />,
  light: <Sun size={18} />
};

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
              {/* Top Specular Bar */}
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

              {/* Architectural Living Design System Preview (Hero Window) */}
              <div className="theme-system-specimen-container">
                <ThemeDesignSystemPreview themeKey={themeKey} />
              </div>

              {/* Architectural DNA Strip */}
              <div className="theme-dna-strip">
                <div className="theme-dna-meta">
                  <span className="theme-dna-font">{detail.fontPairing}</span>
                  <span className="theme-dna-geo">{detail.geometry}</span>
                </div>

                {/* 5-Color Palette Spectrum */}
                <div className="theme-palette-spectrum" title="Base, Surface, Accent, Gain, Loss">
                  <span className="spectrum-dot" style={{ background: detail.palette.bg }} title={`Base: ${detail.palette.bg}`} />
                  <span className="spectrum-dot" style={{ background: detail.palette.surface }} title={`Surface: ${detail.palette.surface}`} />
                  <span className="spectrum-dot" style={{ background: detail.palette.accent }} title={`Accent: ${detail.palette.accent}`} />
                  <span className="spectrum-dot" style={{ background: detail.palette.profit }} title={`Profit: ${detail.palette.profit}`} />
                  <span className="spectrum-dot" style={{ background: detail.palette.loss }} title={`Loss: ${detail.palette.loss}`} />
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
