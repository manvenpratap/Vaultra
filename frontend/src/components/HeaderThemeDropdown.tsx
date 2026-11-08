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
        <span className="header-theme-label mono">{themeConfig.tag}</span>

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
              <span className="header-title-text">5 Architectural Design Systems</span>
            </div>
            <p className="header-subtitle-text">
              Switch entire design philosophies: geometry, elevation, typography & palettes.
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
                        <span className={`card-theme-badge ${opt.id === 'dusk' ? 'badge-dusk' : ''} mono`}>
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {isSelected ? (
                      <div className="card-selected-check" style={{ color: opt.primaryAccent }}>
                        <Check size={14} strokeWidth={2.5} />
                      </div>
                    ) : (
                      <span className="card-unselected-tag mono" style={{ fontSize: '10px', opacity: 0.6 }}>
                        {opt.tag}
                      </span>
                    )}
                  </div>

                  {/* Design System Archetype & Principles */}
                  <div className="card-design-system-tag mono">
                    {opt.designSystem}
                  </div>
                  <div className="card-specs-row mono">
                    <span className="card-spec-pill">{opt.geometry}</span>
                    <span className="card-spec-pill">{opt.borderStyle}</span>
                  </div>
                  <div className="card-principles-row mono">
                    {opt.principles?.map((p, idx) => (
                      <span key={idx} className="principle-chip">{p}</span>
                    ))}
                  </div>

                  {/* Description */}
                  <p className="card-desc-text">{opt.description}</p>

                  {/* Color Palette Preview Swatches */}
                  <div className="palette-preview-section">
                    <span className="preview-section-label mono">PALETTE</span>
                    <div className="palette-pills-row">
                      <div className="swatch-wrapper" title={`Base Ground: ${opt.palette.bg}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.bg, border: '1px solid rgba(255,255,255,0.15)' }} />
                        <span className="swatch-micro-label mono">BASE</span>
                      </div>
                      <div className="swatch-wrapper" title={`Card Surface: ${opt.palette.surface}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.surface, border: '1px solid rgba(255,255,255,0.15)' }} />
                        <span className="swatch-micro-label mono">SURF</span>
                      </div>
                      <div className="swatch-wrapper" title={`Primary Accent: ${opt.palette.accent}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.accent }} />
                        <span className="swatch-micro-label mono">ACCENT</span>
                      </div>
                      {opt.palette.accent2 && (
                        <div className="swatch-wrapper" title={`Secondary Accent: ${opt.palette.accent2}`}>
                          <span className="swatch-pill" style={{ background: opt.palette.accent2 }} />
                          <span className="swatch-micro-label mono">AMBER</span>
                        </div>
                      )}
                      <div className="swatch-wrapper" title={`Profit Signal: ${opt.palette.profit}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.profit }} />
                        <span className="swatch-micro-label mono">PROFIT</span>
                      </div>
                      <div className="swatch-wrapper" title={`Loss Signal: ${opt.palette.loss}`}>
                        <span className="swatch-pill" style={{ background: opt.palette.loss }} />
                        <span className="swatch-micro-label mono">LOSS</span>
                      </div>
                    </div>
                  </div>

                  {/* Font Typography Preview */}
                  <div className="font-preview-section">
                    <div className="font-heading-row">
                      <span className="preview-section-label mono">TYPOGRAPHY</span>
                      <span className="font-pairing-badge mono">{opt.fontPairing}</span>
                    </div>
                    <div className="font-live-sample-box" style={{ background: opt.palette.surface }}>
                      <div className="font-sample-headline" style={{ fontFamily: opt.fontDisplay }}>
                        Executive Wealth Terminal
                      </div>
                      <div className="font-sample-metric mono" style={{ fontFamily: opt.fontMono, color: opt.palette.profit }}>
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

