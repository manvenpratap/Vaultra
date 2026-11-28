import React, { useRef } from 'react';
import { useTheme, THEME_DETAILS, ThemeMode } from '../../context/ThemeContext';
import { 
  Palette, 
  Check, 
  LayoutGrid, 
  Terminal, 
  Sun, 
  Layers, 
  ArrowUpRight, 
  Sparkles, 
  Activity, 
  Apple,
  FileSpreadsheet
} from 'lucide-react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { ThemeDesignSystemPreview } from './ThemeDesignSystemPreview';
import './ThemeSwitcher.css';

gsap.registerPlugin(useGSAP);

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  dusk: <Layers size={18} strokeWidth={1.75} />,
  bloomberg: <Terminal size={18} strokeWidth={1.75} />,
  swiss: <LayoutGrid size={18} strokeWidth={1.75} />,
  financial: <FileSpreadsheet size={18} strokeWidth={1.75} />,
  zen: <Apple size={18} strokeWidth={1.75} />,
  light: <Sun size={18} strokeWidth={1.75} />
};

const PHILOSOPHY_STREAM = [
  { id: 'dusk', tag: 'LINEAR QUANT', role: 'Systematic Algo Desk', focus: 'Hairline 8px Micro-Radii & Pro-Rata Apportionment' },
  { id: 'bloomberg', tag: 'BLOOMBERG', role: 'Floor Execution Terminal', focus: 'Strict 0px CRT Scanlines & Phosphor Amber Monospace' },
  { id: 'swiss', tag: 'SWISS STYLE', role: 'International Typographic Style', focus: 'Mathematical 12-Col Grid, Helvetica Sans & Generous White Space' },
  { id: 'financial', tag: 'FINANCIAL DASHBOARD', role: 'CFO & Investor Reporting', focus: 'Accounting Parentheses, Budget Variance & Cash Flow Waterfall' },
  { id: 'zen', tag: 'APPLE HIG', role: 'Cupertino Design System', focus: 'Liquid Specular Glass, SF Pro Optical Typography & Continuous Squircles' },
  { id: 'light', tag: 'EDITORIAL', role: 'Statutory Audit Committee', focus: 'Crisp Bond Paper, Deep Navy Ink & Fiscal Daylight Review' }
];

const THEME_ORDER: ThemeMode[] = ['dusk', 'bloomberg', 'swiss', 'financial', 'zen', 'light'];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const activeDetail = THEME_DETAILS[theme];

  // GSAP: High-end kinetic entrance and spring choreography
  useGSAP(
    () => {
      if (!containerRef.current) return;
      gsap.fromTo(
        '.theme-card-shell',
        { opacity: 0, y: 20, scale: 0.98 },
        { 
          opacity: 1, 
          y: 0, 
          scale: 1, 
          duration: 0.55, 
          stagger: 0.07, 
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        }
      );
    },
    { scope: containerRef, dependencies: [theme] }
  );

  return (
    <div ref={containerRef} className="theme-switcher-container overflow-x-hidden w-full max-w-full">
      {/* Background Ambient Radial Mesh Orbs */}
      <div className="theme-ambient-mesh" aria-hidden="true" />

      {/* 1. Floating Architectural Navigation / Status Pill */}
      <div className="theme-nav-pill-bar">
        <div className="theme-nav-pill-left">
          <div className="theme-pulse-node">
            <span className="theme-pulse-dot" />
            <Activity size={14} strokeWidth={2} className="theme-pulse-icon" />
          </div>
          <span className="theme-nav-status-label">Engine Active:</span>
          <span className="theme-nav-active-name">{activeDetail?.name}</span>
          <span className="theme-nav-system-tag">{activeDetail?.tag}</span>
        </div>

        <div className="theme-nav-pill-right">
          <div className="theme-engine-chip">
            <Sparkles size={13} strokeWidth={1.75} />
            <span>6 Institutional Philosophies</span>
          </div>
          <div className="theme-telemetry-chip">
            <span>Sub-millisecond Cascade</span>
          </div>
        </div>
      </div>

      {/* 2. Attention (Hero): Cinematic Center 2-Line Architecture */}
      <div className="theme-hero-section">
        <h2 className="theme-hero-title">
          Visual Workspace Engine
          <span className="theme-hero-inline-badge">
            <Palette size={13} strokeWidth={1.75} />
            Six Institutional Philosophies
          </span>
        </h2>
        <p className="theme-hero-subtitle">
          Calibrated specifically for multi-broker algorithmic execution, high-frequency terminal consoles, 
          Swiss mathematical apportionment, family office vault governance, and statutory audit.
        </p>
      </div>

      {/* 3. Infinite Philosophy Marquee Stream */}
      <div className="theme-marquee-container" aria-hidden="true">
        <div className="theme-marquee-track">
          {[...PHILOSOPHY_STREAM, ...PHILOSOPHY_STREAM].map((item, idx) => (
            <div key={`${item.id}-${idx}`} className={`theme-marquee-item ${theme === item.id ? 'is-active' : ''}`}>
              <span className="theme-marquee-tag">{item.tag}</span>
              <span className="theme-marquee-divider">/</span>
              <span className="theme-marquee-role">{item.role}</span>
              <span className="theme-marquee-focus">· {item.focus}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Interest & Desire: The Gapless Bento Grid with Double-Bezel Enclosures */}
      <div className="theme-bento-grid" role="radiogroup" aria-label="Visual Workspace Themes">
        {THEME_ORDER.map((themeKey) => {
          const detail = THEME_DETAILS[themeKey];
          const isActive = theme === themeKey;

          return (
            <div
              key={themeKey}
              role="radio"
              aria-checked={isActive}
              tabIndex={0}
              className={`theme-card-shell theme-shell-${themeKey} ${isActive ? 'active' : ''}`}
              onClick={() => setTheme(themeKey)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setTheme(themeKey);
                }
              }}
            >
              {/* Inner Core Enclosure */}
              <div className={`theme-card theme-card-${themeKey} ${isActive ? 'active' : ''}`}>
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
                      <Check size={13} strokeWidth={2.5} />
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

                {/* Action: Button-in-Button Architecture */}
                <div className="theme-card-footer">
                  {isActive ? (
                    <button type="button" className="theme-action-btn btn-active" tabIndex={-1}>
                      <span className="theme-btn-text">Active Workspace</span>
                      <span className="theme-btn-icon-chip">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    </button>
                  ) : (
                    <button type="button" className="theme-action-btn btn-activate" tabIndex={-1}>
                      <span className="theme-btn-text">Apply {detail.tag}</span>
                      <span className="theme-btn-icon-chip">
                        <ArrowUpRight size={11} strokeWidth={2.5} />
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
