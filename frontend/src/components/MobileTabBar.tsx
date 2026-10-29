import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  LineChart, 
  Briefcase, 
  Users, 
  Menu, 
  X,
  ShieldAlert,
  Bot,
  Activity,
  FileText,
  Settings,
  Palette,
  RefreshCw,
  PlayCircle,
  PauseCircle,
  Zap
} from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { fetchPollingStatus, togglePolling } from '../utils/api';
import './MobileTabBar.css';

interface MobileTabBarProps {
  onQuickTrade?: () => void;
}

export function MobileTabBar({ onQuickTrade }: MobileTabBarProps) {
  const location = useLocation();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const { scope, activeAccount, selectedAccountId } = usePortfolioScope();
  const { theme, setTheme } = useTheme();
  const [pollingMode, setPollingMode] = useState<string>('AUTO');
  const [isPollingActive, setIsPollingActive] = useState<boolean>(false);

  useEffect(() => {
    fetchPollingStatus()
      .then(res => {
        if (res) {
          setPollingMode(res.mode || 'AUTO');
          setIsPollingActive(!!res.is_active);
        }
      })
      .catch(() => {});
  }, []);

  const handleTogglePolling = async () => {
    let nextMode: 'AUTO' | 'FORCE_ON' | 'PAUSED' = 'AUTO';
    if (pollingMode === 'AUTO') nextMode = 'FORCE_ON';
    else if (pollingMode === 'FORCE_ON') nextMode = 'PAUSED';
    else nextMode = 'AUTO';

    try {
      const res = await togglePolling(nextMode);
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    } catch (err) {
      console.warn('[MobileTabBar] Toggle polling notice:', err);
    }
  };

  const isMoreActive = ['/risk', '/ai', '/backtest', '/reports', '/settings'].includes(location.pathname);

  return (
    <>
      {/* ── Fixed Mobile Bottom Tab Bar ──────────────────────────────────────── */}
      <nav className="mobile-tab-bar" aria-label="Mobile Navigation">
        <NavLink 
          to="/" 
          end 
          className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
          onClick={() => setIsMoreOpen(false)}
        >
          <LayoutDashboard size={20} className="tab-icon" />
          <span className="tab-label">Cockpit</span>
        </NavLink>

        <NavLink 
          to="/trading" 
          className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
          onClick={() => setIsMoreOpen(false)}
        >
          <LineChart size={20} className="tab-icon" />
          <span className="tab-label">Terminal</span>
        </NavLink>

        <NavLink 
          to="/portfolio" 
          className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
          onClick={() => setIsMoreOpen(false)}
        >
          <Briefcase size={20} className="tab-icon" />
          <span className="tab-label">Holdings</span>
        </NavLink>

        <NavLink 
          to="/accounts" 
          className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
          onClick={() => setIsMoreOpen(false)}
        >
          <Users size={20} className="tab-icon" />
          <span className="tab-label">Vaults</span>
        </NavLink>

        <button 
          type="button"
          className={`mobile-tab-item ${isMoreActive || isMoreOpen ? 'active' : ''}`}
          onClick={() => setIsMoreOpen(!isMoreOpen)}
          aria-expanded={isMoreOpen}
          aria-label="More navigation options"
        >
          <Menu size={20} className="tab-icon" />
          <span className="tab-label">More</span>
        </button>
      </nav>

      {/* ── Native Bottom Sheet / Drawer for Secondary Screens ─────────────── */}
      {isMoreOpen && (
        <div className="mobile-sheet-backdrop" onClick={() => setIsMoreOpen(false)}>
          <div 
            className="mobile-sheet-content" 
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Extended Navigation"
          >
            {/* Sheet Handle */}
            <div className="sheet-handle-bar">
              <div className="sheet-handle" />
            </div>

            {/* Sheet Header */}
            <div className="sheet-header">
              <div className="sheet-title-group">
                <span className="sheet-tag">VAULTRA WORKSTATION</span>
                <h3 className="sheet-title">Extended Navigation</h3>
              </div>
              <button 
                type="button" 
                className="sheet-close-btn" 
                onClick={() => setIsMoreOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>

            {/* Active Scope Pill */}
            <div className="sheet-scope-pill">
              <span className="sheet-scope-label">ACTIVE SCOPE:</span>
              <span className="sheet-scope-val">
                {scope === 'consolidated' ? '🌐 Family Consolidated (5 Accounts)' : `👤 Vault: ${activeAccount?.label || selectedAccountId}`}
              </span>
            </div>

            {/* Extended Nav Grid */}
            <div className="sheet-nav-grid">
              <NavLink 
                to="/risk" 
                className={({ isActive }) => `sheet-nav-card ${isActive ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(false)}
              >
                <div className="sheet-card-icon" style={{ color: 'var(--color-accent-2)' }}>
                  <ShieldAlert size={20} />
                </div>
                <div className="sheet-card-info">
                  <div className="sheet-card-name">Risk & Trajectory</div>
                  <div className="sheet-card-desc">Drawdown, overlap & circuit</div>
                </div>
              </NavLink>

              <NavLink 
                to="/ai" 
                className={({ isActive }) => `sheet-nav-card ${isActive ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(false)}
              >
                <div className="sheet-card-icon" style={{ color: 'var(--color-accent)' }}>
                  <Bot size={20} />
                </div>
                <div className="sheet-card-info">
                  <div className="sheet-card-name">Wealth Engine</div>
                  <div className="sheet-card-desc">Goal SIPs & AI rebalancing</div>
                </div>
              </NavLink>

              <NavLink 
                to="/reports" 
                className={({ isActive }) => `sheet-nav-card ${isActive ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(false)}
              >
                <div className="sheet-card-icon" style={{ color: 'var(--profit-green)' }}>
                  <FileText size={20} />
                </div>
                <div className="sheet-card-info">
                  <div className="sheet-card-name">Reports & Tax</div>
                  <div className="sheet-card-desc">Tradebook, ledger & P&L</div>
                </div>
              </NavLink>

              <NavLink 
                to="/backtest" 
                className={({ isActive }) => `sheet-nav-card ${isActive ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(false)}
              >
                <div className="sheet-card-icon" style={{ color: '#60a5fa' }}>
                  <Activity size={20} />
                </div>
                <div className="sheet-card-info">
                  <div className="sheet-card-name">Strategy Backtest</div>
                  <div className="sheet-card-desc">Historical quantitative test</div>
                </div>
              </NavLink>

              <NavLink 
                to="/settings" 
                className={({ isActive }) => `sheet-nav-card ${isActive ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(false)}
              >
                <div className="sheet-card-icon" style={{ color: 'var(--color-ink-2)' }}>
                  <Settings size={20} />
                </div>
                <div className="sheet-card-info">
                  <div className="sheet-card-name">Settings & Remote</div>
                  <div className="sheet-card-desc">Profile, themes & mobile IP</div>
                </div>
              </NavLink>
            </div>

            {/* Quick Controls in Sheet */}
            <div className="sheet-footer-controls">
              {/* Theme Picker */}
              <div className="sheet-control-item">
                <div className="control-label">
                  <Palette size={14} color="var(--color-accent)" />
                  <span>Theme</span>
                </div>
                <select 
                  value={theme} 
                  onChange={(e) => setTheme(e.target.value as ThemeMode)}
                  className="sheet-select"
                >
                  <option value="dusk">DUSK (RECOMMENDED)</option>
                  <option value="cyberpunk">CYBERPUNK</option>
                  <option value="bloomberg">BLOOMBERG</option>
                  <option value="zen">ZEN SLATE</option>
                  <option value="light">SOLAR LIGHT</option>
                </select>
              </div>

              {/* Polling Control */}
              <div className="sheet-control-item">
                <div className="control-label">
                  <RefreshCw size={14} color="var(--color-accent-2)" />
                  <span>Market Feed</span>
                </div>
                <button 
                  type="button" 
                  className={`sheet-pill-btn ${pollingMode.toLowerCase()} ${isPollingActive ? 'is-live' : ''}`}
                  onClick={handleTogglePolling}
                >
                  {pollingMode === 'AUTO' && <RefreshCw size={12} className="spin-slow" />}
                  {pollingMode === 'FORCE_ON' && <PlayCircle size={12} />}
                  {pollingMode === 'PAUSED' && <PauseCircle size={12} />}
                  <span>{pollingMode}{isPollingActive ? ' (Live)' : ''}</span>
                </button>
              </div>
            </div>

            {/* Quick Trade Floating Button in Sheet */}
            {onQuickTrade && (
              <button 
                type="button" 
                className="sheet-quicktrade-cta"
                onClick={() => {
                  setIsMoreOpen(false);
                  onQuickTrade();
                }}
              >
                <Zap size={16} />
                <span>Launch Quick Order Ticket</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
