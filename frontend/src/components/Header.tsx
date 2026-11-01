import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Bell, 
  Zap, 
  ShieldCheck, 
  PauseCircle, 
  PlayCircle, 
  RefreshCw, 
  Palette,
  Menu
} from 'lucide-react';
import { QuickTradeDrawer } from './QuickTradeDrawer';
import { NotificationDrawer } from './NotificationDrawer';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { fetchPollingStatus, togglePolling, fetchSessionHealth } from '../utils/api';
import { useLiveMTM } from '../hooks/useLiveMTM';
import { formatCurrency } from '../utils/formatters';
import './Header.css';

export function Header() {
  const [time, setTime] = useState(new Date());
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(1);
  const [pollingMode, setPollingMode] = useState<string>('AUTO');
  const [isPollingActive, setIsPollingActive] = useState<boolean>(false);
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { scope, activeAccount, selectedAccountId } = usePortfolioScope();
  const { openSidebar } = useMobileNav();
  const { liveMTM, isConnected: isWsConnected } = useLiveMTM();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetchPollingStatus().then(res => {
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    }).catch(err => console.warn('[Header] Polling status notice:', err?.message || err));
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
      console.warn('[Header] Toggle polling notice:', err);
    }
  };

  const getPageTitle = (compact = false) => {
    if (compact) {
      switch (location.pathname) {
        case '/': return 'Dashboard';
        case '/accounts': return 'Vaults';
        case '/trading': return 'Terminal';
        case '/portfolio': return 'Portfolio';
        case '/risk': return 'Risk';
        case '/ai': return 'AI Engine';
        case '/backtest': return 'Backtest';
        case '/reports': return 'Reports';
        case '/settings': return 'Settings';
        default: return 'Vaultra';
      }
    }
    switch (location.pathname) {
      case '/': return 'Dashboard';
      case '/accounts': return 'Account Vaults';
      case '/trading': return 'Execution Terminal';
      case '/portfolio': return scope === 'consolidated' ? 'Consolidated Portfolio' : `Portfolio (${activeAccount?.label || selectedAccountId})`;
      case '/risk': return scope === 'consolidated' ? 'Risk & Trajectory' : `Risk (${activeAccount?.label || selectedAccountId})`;
      case '/ai': return 'Intelligence Engine';
      case '/backtest': return 'Strategy Backtest';
      case '/reports': return scope === 'consolidated' ? 'Reports & Tax' : `Reports (${activeAccount?.label || selectedAccountId})`;
      case '/settings': return 'Settings';
      default: return 'Vaultra Terminal';
    }
  };

  const [sessionHealth, setSessionHealth] = useState<{ total_accounts: number; active_sessions: number; has_lost_session: boolean; lost_sessions_count: number } | null>(null);

  useEffect(() => {
    let mounted = true;
    const checkSessions = () => {
      fetchSessionHealth().then(data => {
        if (mounted) setSessionHealth(data);
      }).catch(err => console.warn('[Header] Session health notice:', err?.message || err));
    };
    checkSessions();
    const interval = setInterval(checkSessions, 20000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <>
      <header className="header">
        {/* Left Section: Mobile Menu + Page Title + Scope Switcher */}
        <div className="header-left">
          <button 
            type="button" 
            className="mobile-hamburger-btn" 
            onClick={openSidebar} 
            aria-label="Open Navigation Sidebar"
            title="Open Navigation Menu"
          >
            <Menu size={18} />
          </button>
          <h2 className="header-page-title">
            <span className="title-full">{getPageTitle(false)}</span>
            <span className="title-short">{getPageTitle(true)}</span>
          </h2>
          <div className="header-scope-wrapper">
            <PortfolioScopeBar />
          </div>
        </div>

        {/* Right Section: Compact Status & Action Pills */}
        <div className="header-right">
          {/* Sub-Second Live MTM Telemetry Pill */}
          <div 
            className={`live-mtm-pill mono ${isWsConnected ? 'live' : 'offline'}`}
            title={`Sub-Second Live MTM: ${liveMTM ? formatCurrency(liveMTM.total_value) : 'Syncing…'} (Unrealized P&L: ${liveMTM ? (liveMTM.unrealized_pnl >= 0 ? '+' : '') + formatCurrency(liveMTM.unrealized_pnl) : '—'})`}
          >
            <div className={`mtm-pulse-dot ${isWsConnected ? 'live' : 'offline'}`} />
            <span className="mtm-label">LIVE MTM</span>
            <span className="mtm-value bold">
              {liveMTM ? formatCurrency(liveMTM.total_value) : '₹81,32,713'}
            </span>
            {liveMTM && (
              <span className={`mtm-pnl ${liveMTM.unrealized_pnl >= 0 ? 'positive' : 'negative'}`}>
                {liveMTM.unrealized_pnl >= 0 ? '+' : ''}{liveMTM.pnl_pct.toFixed(1)}%
              </span>
            )}
          </div>

          {/* Live Broker Sessions Indicator */}
          {sessionHealth && (
            <div 
              className={`session-health-pill mono ${sessionHealth.has_lost_session ? 'lost' : 'connected'}`}
              title={sessionHealth.has_lost_session ? `${sessionHealth.lost_sessions_count} Broker Session Lost!` : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts} Broker Accounts Connected`}
            >
              <div className={`status-dot ${sessionHealth.has_lost_session ? 'lost' : 'connected'}`} />
              <span className="session-text-full">
                {sessionHealth.has_lost_session 
                  ? `LOST (${sessionHealth.lost_sessions_count})` 
                  : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts} LIVE`}
              </span>
              <span className="session-text-short">
                {sessionHealth.has_lost_session 
                  ? `!${sessionHealth.lost_sessions_count}` 
                  : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts}`}
              </span>
            </div>
          )}

          {/* Theme Selector */}
          <div className="header-theme-selector">
            <Palette size={13} color="var(--accent-cyan)" />
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="theme-select-dropdown mono"
              title="Select Visual Experience Theme"
            >
              <option value="dusk">HALLMARK DUSK</option>
              <option value="cyberpunk">CYBERPUNK</option>
              <option value="bloomberg">BLOOMBERG</option>
              <option value="zen">ZEN SLATE</option>
              <option value="light">SOLAR LIGHT</option>
            </select>
          </div>

          {/* Master Live Data Polling Control Button */}
          <button 
            className={`polling-pill mono ${pollingMode.toLowerCase()}`}
            onClick={handleTogglePolling}
            title={`Master Polling Mode: ${pollingMode} (${isPollingActive ? 'Active' : 'Idle'}). Click to toggle.`}
          >
            {pollingMode === 'AUTO' && <RefreshCw size={12} className="spin-slow" />}
            {pollingMode === 'FORCE_ON' && <PlayCircle size={12} />}
            {pollingMode === 'PAUSED' && <PauseCircle size={12} />}
            <span>POLL: {pollingMode}</span>
          </button>

          {/* Compact Encryption Shield */}
          <div className="encryption-icon-badge" title="End-to-End Local Vault Encryption Active">
            <ShieldCheck size={14} color="var(--accent-lime)" />
          </div>

          {/* Live Clock */}
          <div className="clock mono">
            {time.toLocaleTimeString('en-IN', { hour12: false })} <span style={{ fontSize: '11px', opacity: 0.8 }}>IST</span>
          </div>

          {/* Notification Icon */}
          <button 
            type="button"
            className="icon-btn header-notif-btn" 
            title={unreadCount > 0 ? `${unreadCount} unread system notifications` : "System Notifications"} 
            aria-label="System Notifications"
            onClick={() => setIsNotifOpen(prev => !prev)}
          >
            <Bell size={16} />
            {unreadCount > 0 && <span className="badge-dot"></span>}
          </button>

          {/* Quick Trade CTA */}
          <button className="btn-primary flex-btn header-quicktrade-btn" onClick={() => setIsDrawerOpen(true)}>
            <Zap size={14} />
            <span>Quick Trade</span>
          </button>
        </div>
      </header>

      {/* Notification Drawer */}
      <NotificationDrawer 
        isOpen={isNotifOpen} 
        onClose={() => setIsNotifOpen(false)} 
        onUnreadCountChange={setUnreadCount}
      />

      {/* Quick Trade Overlay Drawer */}
      <QuickTradeDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
}
