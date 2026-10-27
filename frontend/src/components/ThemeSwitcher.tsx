import { useTheme, THEME_DETAILS, ThemeMode } from '../context/ThemeContext';
import { Palette, Check, Zap, Terminal, Sparkles, Sun, Compass } from 'lucide-react';
import './ThemeSwitcher.css';

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  dusk: <Compass size={18} color="var(--color-accent, #a594fd)" />,
  cyberpunk: <Zap size={18} color="var(--accent-cyan)" />,
  bloomberg: <Terminal size={18} color="var(--accent-amber)" />,
  zen: <Sparkles size={18} color="var(--accent-violet)" />,
  light: <Sun size={18} color="var(--accent-blue)" />
};

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="theme-switcher-container">
      <div className="theme-switcher-header">
        <Palette size={20} color="var(--accent-cyan)" />
        <div>
          <h3>Visual Experience Engine</h3>
          <p className="mono text-muted">Select an immersive interface layout and spatial vibe theme</p>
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

              <p className="theme-desc">{detail.description}</p>

              <div className="theme-preview-bar">
                <span className="preview-dot" style={{ backgroundColor: detail.primaryAccent }}></span>
                <span className="preview-label mono">{themeKey.toUpperCase()} MODE</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
