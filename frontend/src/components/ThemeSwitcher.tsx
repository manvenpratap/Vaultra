import { useTheme, THEME_DETAILS, ThemeMode } from '../context/ThemeContext';
import { Palette, Check, Zap, Terminal, Sparkles, Sun, Layers } from 'lucide-react';
import './ThemeSwitcher.css';

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  dusk: <Layers size={18} color="#6366f1" />,
  cyberpunk: <Zap size={18} color="#01f4ff" />,
  bloomberg: <Terminal size={18} color="#ffb703" />,
  zen: <Sparkles size={18} color="#8b5cf6" />,
  light: <Sun size={18} color="#2563eb" />
};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="theme-switcher-container">
      <div className="theme-switcher-header">
        <Palette size={20} color="var(--accent-cyan)" />
        <div>
          <h3>5 Architectural Design Systems</h3>
          <p className="mono text-muted">Select an iconic design system philosophy calibrated for execution focus and tactile ergonomics</p>
        </div>
      </div>

      <div className="theme-grid">
        {(Object.keys(THEME_DETAILS) as ThemeMode[]).map((themeKey) => {
          const detail = THEME_DETAILS[themeKey];
          const isActive = theme === themeKey;
          return (
            <div
              key={themeKey}
              className={`theme-card ${isActive ? 'active' : ''}`}
              onClick={() => setTheme(themeKey)}
            >
              <div className="theme-card-header">
                <span className="theme-icon">{THEME_ICONS[themeKey]}</span>
                <span className="theme-name">{detail.name}</span>
                {isActive && <Check size={16} color="var(--profit-green)" className="active-check" />}
              </div>

              <div className="theme-system-label mono">
                {detail.designSystem}
              </div>

              <p className="theme-desc">{detail.description}</p>

              <div className="theme-principles-chips mono">
                {detail.principles?.map((p, idx) => (
                  <span key={idx} className="theme-principle-chip">{p}</span>
                ))}
              </div>

              <div className="theme-preview-bar">
                <span className="preview-dot" style={{ backgroundColor: detail.primaryAccent }}></span>
                <span className="preview-label mono">{detail.tag}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
