import React, { useState, useRef, useEffect } from 'react';
import { Palette, ChevronDown, Check, Sparkles } from 'lucide-react';
import { useTheme, ThemeOption, ThemeMode } from '../context/ThemeContext';
import { ThemeDesignSystemPreview } from './ThemeDesignSystemPreview';
import './HeaderThemeDropdown.css';

export const HeaderThemeDropdown: React.FC = () => {
  const { theme, setTheme, themeConfig, allThemes } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (mode: ThemeMode) => {
    setTheme(mode);
    setIsOpen(false);
  };

  return (
    <div className="header-theme-dropdown-wrap" ref={dropdownRef}>
      {/* Top Bar Compact Button */}
      <button
        type="button"
        className={`header-theme-btn ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="Customize Theme, Fonts & Color Palette"
      >
        <Palette size={13} style={{ color: themeConfig.primaryAccent }} />
        <span className="header-theme-label">{themeConfig.tag}</span>

        {/* Live Mini Swatch Dots */}
        <div className="header-theme-swatches" aria-hidden="true">
          <span className="swatch-dot" style={{ background: themeConfig.palette.accent }} />
          <span className="swatch-dot" style={{ background: themeConfig.palette.profit }} />
          <span className="swatch-dot" style={{ background: themeConfig.palette.loss }} />
        </div>

        <ChevronDown size={11} className={`header-theme-chevron ${isOpen ? 'open' : ''}`} />
      </button>

      {/* Rich Flyout Popover with Live Mini-Cockpit Previews */}
      {isOpen && (
        <div className="theme-popover-menu" role="listbox" aria-label="Visual Workspace Themes">
          <div className="theme-popover-header">
            <div className="header-title-flex">
              <Sparkles size={14} style={{ color: 'var(--accent-cyan)' }} />
              <span className="header-title-text">Architectural design systems</span>
            </div>
            <p className="header-subtitle-text">
              Switch entire design philosophies: geometry, elevation, typography and palettes.
            </p>
          </div>

          <div className="theme-cards-container">
            {allThemes.map((opt: ThemeOption) => {
              const isSelected = theme === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`theme-selection-card theme-specimen-${opt.id} ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleSelect(opt.id)}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelect(opt.id);
                    }
                  }}
                >
                  {/* Top: Name, Badge, Active Checkmark */}
                  <div className="card-header-row">
                    <div className="card-name-wrap">
                      <span className="card-theme-name">{opt.name}</span>
                      {opt.badge && (
                        <span className="card-theme-badge">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {isSelected ? (
                      <div className="card-selected-check" style={{ color: opt.primaryAccent }}>
                        <Check size={14} strokeWidth={2.5} />
                      </div>
                    ) : (
                      <span className="card-unselected-tag">
                        {opt.tag}
                      </span>
                    )}
                  </div>

                  {/* Authentic Living Preview Zone */}
                  <div className="card-preview-zone" style={{ margin: '8px 0' }}>
                    <ThemeDesignSystemPreview themeKey={opt.id} compact={true} />
                  </div>

                  {/* Color Palette Preview Swatches */}
                  <div className="palette-preview-section" style={{ borderBottom: 'none', marginBottom: 0, paddingBottom: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <div className="palette-pills-row" style={{ gap: '4px' }}>
                        <span className="swatch-pill" style={{ width: '16px', height: '8px', borderRadius: '2px', background: opt.palette.bg, border: '1px solid rgba(255,255,255,0.16)' }} title={`Base: ${opt.palette.bg}`} />
                        <span className="swatch-pill" style={{ width: '16px', height: '8px', borderRadius: '2px', background: opt.palette.surface, border: '1px solid rgba(255,255,255,0.16)' }} title={`Surface: ${opt.palette.surface}`} />
                        <span className="swatch-pill" style={{ width: '16px', height: '8px', borderRadius: '2px', background: opt.palette.accent }} title={`Accent: ${opt.palette.accent}`} />
                        <span className="swatch-pill" style={{ width: '16px', height: '8px', borderRadius: '2px', background: opt.palette.profit }} title={`Gain: ${opt.palette.profit}`} />
                        <span className="swatch-pill" style={{ width: '16px', height: '8px', borderRadius: '2px', background: opt.palette.loss }} title={`Loss: ${opt.palette.loss}`} />
                      </div>
                      <span className="card-geometry-caption" style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                        {opt.geometry}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
