import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  LineChart, 
  Briefcase, 
  Bot, 
  Activity, 
  Settings, 
  PanelLeftClose, 
  PanelLeftOpen,
  ShieldAlert,
  FileText,
  Globe,
  User,
  X,
  Sparkles
} from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { VaultraLogo } from './VaultraLogo';
import { SidebarTelemetryCard } from './SidebarTelemetryCard';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import './Sidebar.css';

interface NavSectionItem {
  path: string;
  icon: any;
  label: string;
  scopeType?: 'family' | 'vault';
}

const consolidatedNav: NavSectionItem[] = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', scopeType: 'family' },
  { path: '/portfolio', icon: Briefcase, label: 'Assets & Holdings', scopeType: 'family' },
  { path: '/risk', icon: ShieldAlert, label: 'Risk & Overlap', scopeType: 'family' },
  { path: '/ai', icon: Bot, label: 'Wealth Engine', scopeType: 'family' },
  { path: '/trading', icon: LineChart, label: 'Multi-Terminal', scopeType: 'family' },
];

const individualNav: NavSectionItem[] = [
  { path: '/accounts', icon: Users, label: 'Account Vaults', scopeType: 'vault' },
  { path: '/reports', icon: FileText, label: 'Reports & Tax', scopeType: 'vault' },
  { path: '/backtest', icon: Activity, label: 'Strategy Backtest', scopeType: 'vault' },
];

const systemNav: NavSectionItem[] = [
  { path: '/settings', icon: Settings, label: 'System Settings' },
];

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { scope } = usePortfolioScope();
  const { isSidebarOpen, closeSidebar } = useMobileNav();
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

  // Global ⌘K / Ctrl+K keyboard shortcut to launch AI Wealth Command
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigate('/ai');
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [navigate]);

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
          <NavLink 
            to="/ai" 
            className={({ isActive }) => `sidebar-quick-action ${isActive ? 'active' : ''}`}
            data-tooltip="AI Wealth Command (⌘K)"
            onClick={closeSidebar}
          >
            <span className="sidebar-quick-content">
              <Sparkles size={14} className="sidebar-quick-icon" />
              <span className="sidebar-quick-label">AI Wealth Command</span>
            </span>
            <span className="sidebar-quick-kbd">⌘K</span>
          </NavLink>
        </div>
      
        {/* Navigation Groups */}
        <nav className="sidebar-nav">
          {/* Section 1: Consolidated Family Wealth */}
          <div className="sidebar-section">
            <div className={`sidebar-section-header ${scope === 'consolidated' ? 'consolidated' : ''}`}>
              <span className="sidebar-section-title">
                <Globe size={11} /> Consolidated Wealth
              </span>
              {scope === 'consolidated' && <span className="nav-scope-indicator family">ACTIVE</span>}
            </div>
            {consolidatedNav.map(({ path, icon: Icon, label }) => (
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

          {/* Section 2: Individual Account Vaults */}
          <div className="sidebar-section">
            <div className={`sidebar-section-header ${scope === 'individual' ? 'individual' : ''}`}>
              <span className="sidebar-section-title">
                <User size={11} /> Individual Vaults
              </span>
              {scope === 'individual' && <span className="nav-scope-indicator vault">ACTIVE</span>}
            </div>
            {individualNav.map(({ path, icon: Icon, label }) => (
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

          {/* Section 3: System Control */}
          <div className="sidebar-section">
            <div className="sidebar-section-header">
              <span className="sidebar-section-title">
                <Settings size={11} /> System
              </span>
            </div>
            {systemNav.map(({ path, icon: Icon, label }) => (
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
