import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Bell, 
  Zap, 
  Palette,
  Menu
} from 'lucide-react';
import { QuickTradeDrawer } from './QuickTradeDrawer';
import { NotificationDrawer } from './NotificationDrawer';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { useMobileNav } from '../context/MobileNavContext';
import './Header.css';

export function Header() {
  const [time, setTime] = useState(new Date());
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(1);
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { scope, activeAccount, selectedAccountId } = usePortfolioScope();
  const { openSidebar } = useMobileNav();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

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

        {/* Right Section: Curated Controls & Actions (Telemetry moved to Sidebar bottom station) */}
        <div className="header-right">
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
