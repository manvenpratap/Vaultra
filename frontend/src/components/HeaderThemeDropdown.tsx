import React, { useState, useRef, useEffect } from 'react';
import { Palette, ChevronDown, Check, Sparkles } from 'lucide-react';
import { useTheme, ThemeOption, ThemeMode } from '../context/ThemeContext';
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

      {/* Rich Flyout Popover with Color & Font Previews */}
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

                  {/* Design System Archetype & Principles */}
                  <div className="card-design-system-tag">
                    {opt.designSystem}
                  </div>
                  <div className="card-specs-row">
                    <span className="card-spec-pill">{opt.geometry}</span>
                    <span className="card-spec-pill">{opt.borderStyle}</span>
                  </div>
                  <div className="card-principles-row">
                    {opt.principles?.map((p, idx) => (
                      <span key={idx} className="principle-chip">{p}</span>
                    ))}
                  </div>

                  {/* Description */}
                  <p className="card-desc-text">{opt.description}</p>

                  {/* Color Palette Preview Swatches */}
                  <div className="palette-preview-section">
                    <span className="preview-section-label">Palette</span>
                    <div className="palette-pills-row">
                      <div className="swatch-wrapper" title={`Base ground: ${opt.palette.bg}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.bg, border: '1px solid rgba(255,255,255,0.16)' }} />
                        <span className="swatch-micro-label">Base</span>
                      </div>
                      <div className="swatch-wrapper" title={`Card surface: ${opt.palette.surface}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.surface, border: '1px solid rgba(255,255,255,0.16)' }} />
                        <span className="swatch-micro-label">Surf</span>
                      </div>
                      <div className="swatch-wrapper" title={`Primary accent: ${opt.palette.accent}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.accent }} />
                        <span className="swatch-micro-label">Accent</span>
                      </div>
                      {opt.palette.accent2 && (
                        <div className="swatch-wrapper" title={`Secondary accent: ${opt.palette.accent2}`}>
                          <span className="swatch-pill" style={{ background: opt.palette.accent2 }} />
                          <span className="swatch-micro-label">Amber</span>
                        </div>
                      )}
                      <div className="swatch-wrapper" title={`Profit signal: ${opt.palette.profit}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.profit }} />
                        <span className="swatch-micro-label">Gain</span>
                      </div>
                      <div className="swatch-wrapper" title={`Loss signal: ${opt.palette.loss}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.loss }} />
                        <span className="swatch-micro-label">Loss</span>
                      </div>
                    </div>
                  </div>

                  {/* Font Typography Preview */}
                  <div className="font-preview-section">
                    <div className="font-heading-row">
                      <span className="preview-section-label">Typography</span>
                      <span className="font-pairing-badge">{opt.fontPairing}</span>
                    </div>
                    <div className="font-live-sample-box" style={{ background: opt.palette.surface }}>
                      <div className="font-sample-headline" style={{ fontFamily: opt.fontDisplay }}>
                        Executive Wealth Terminal
                      </div>
                      <div className="font-sample-metric" style={{ fontFamily: opt.fontMono, color: opt.palette.profit }}>
                        {opt.sampleText}
                      </div>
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
