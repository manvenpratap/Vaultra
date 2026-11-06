import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  LineChart, 
  Briefcase, 
  Activity, 
  PanelLeftClose, 
  PanelLeftOpen,
  Globe,
  X,
  Sparkles
} from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { useCommandPalette } from '../context/CommandPaletteContext';
import { VaultraLogo } from './VaultraLogo';
import { SidebarTelemetryCard } from './SidebarTelemetryCard';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import './Sidebar.css';

interface NavSectionItem {
  path: string;
  icon: any;
  label: string;
}

const primaryNav: NavSectionItem[] = [
  { path: '/', icon: LayoutDashboard, label: 'Cockpit' },
  { path: '/portfolio', icon: Briefcase, label: 'Portfolio & Wealth' },
  { path: '/trading', icon: LineChart, label: 'Execution Terminal' },
  { path: '/lab', icon: Activity, label: 'Quant Lab' },
  { path: '/vaults', icon: Users, label: 'Vaults & Governance' },
];

export function Sidebar() {
  const location = useLocation();
  const { scope } = usePortfolioScope();
  const { isSidebarOpen, closeSidebar } = useMobileNav();
  const { openPalette, isOpen: isPaletteOpen } = useCommandPalette();
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('vaultra_sidebar_collapsed') === 'true';
  });

  const toggleCollapse = () => {
    const nextState = !isCollapsed;
    setIsCollapsed(nextState);
    localStorage.setItem('vaultra_sidebar_collapsed', String(nextState));
    document.documentElement.setAttribute('data-sidebar-collapsed', String(nextState));
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', String(isCollapsed));
  }, [isCollapsed]);

  // Close mobile sidebar on route change
  useEffect(() => {
    closeSidebar();
  }, [location.pathname]);

  return (
    <>
      {isSidebarOpen && (
        <div 
          className="sidebar-backdrop" 
          onClick={closeSidebar}
          aria-label="Close Navigation Sidebar"
        />
      )}
      <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isSidebarOpen ? 'mobile-open' : ''}`}>
        {/* Brand Header */}
        <div className="sidebar-header">
          <div className="sidebar-brand-wrap">
            <VaultraLogo size={28} showText={!isCollapsed || isSidebarOpen} />
          </div>
          <button 
            className="collapse-toggle-btn desktop-only-btn"
            onClick={toggleCollapse}
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            className="mobile-sidebar-close-btn"
            onClick={closeSidebar}
            aria-label="Close Sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Master Scope Controller */}
        <div className="sidebar-scope-wrap">
          <PortfolioScopeBar isCollapsed={isCollapsed && !isSidebarOpen} />
        </div>

        {/* Quick Action / Command Palette Trigger */}
        <div className="sidebar-quick-action-wrap">
          <button 
            type="button"
            className={`sidebar-quick-action ${isPaletteOpen ? 'active' : ''}`}
            data-tooltip="Open Command Palette (⌘K)"
            onClick={() => {
              closeSidebar();
              openPalette();
            }}
            aria-label="Open Command Palette"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <span className="sidebar-quick-content">
              <Sparkles size={14} className="sidebar-quick-icon" />
              <span className="sidebar-quick-label">AI Wealth Command</span>
            </span>
            <span className="sidebar-quick-kbd">⌘K</span>
          </button>
        </div>
      
        {/* Navigation Groups */}
        <nav className="sidebar-nav">
          <div className="sidebar-section">
            <div className="sidebar-section-header">
              <span className="sidebar-section-title">
                <Globe size={11} /> Master Navigation
              </span>
              <span className={`nav-scope-indicator ${scope === 'consolidated' ? 'family' : 'vault'}`}>
                {scope === 'consolidated' ? 'FAMILY' : 'VAULT'}
              </span>
            </div>
            {primaryNav.map(({ path, icon: Icon, label }) => (
              <NavLink
                key={path}
                to={path}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                data-tooltip={label}
                onClick={closeSidebar}
              >
                <Icon size={17} className="nav-icon" />
                <span className="nav-label">{label}</span>
                <span className="nav-active-pip" />
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Live Telemetry Station Footer */}
        <div className="sidebar-footer">
          <SidebarTelemetryCard isCollapsed={isCollapsed} />
        </div>
      </aside>
    </>
  );
}
