import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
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
  X
} from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { VaultraLogo } from './VaultraLogo';
import './Sidebar.css';

interface NavSectionItem {
  path: string;
  icon: any;
  label: string;
  scopeTag?: string;
  scopeType?: 'family' | 'vault';
}

const consolidatedNav: NavSectionItem[] = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', scopeTag: 'FAMILY', scopeType: 'family' },
  { path: '/portfolio', icon: Briefcase, label: 'Assets & Holdings', scopeTag: 'HYBRID', scopeType: 'family' },
  { path: '/risk', icon: ShieldAlert, label: 'Risk & Overlap', scopeTag: 'FAMILY', scopeType: 'family' },
  { path: '/ai', icon: Bot, label: 'Wealth Engine', scopeTag: 'REBALANCE', scopeType: 'family' },
  { path: '/trading', icon: LineChart, label: 'Multi-Terminal', scopeTag: 'BASKET', scopeType: 'family' },
];

const individualNav: NavSectionItem[] = [
  { path: '/accounts', icon: Users, label: 'Account Vaults', scopeTag: 'AUTH', scopeType: 'vault' },
  { path: '/reports', icon: FileText, label: 'Reports & Tax', scopeTag: 'LEDGER', scopeType: 'vault' },
  { path: '/backtest', icon: Activity, label: 'Strategy Backtest', scopeTag: 'QUANT', scopeType: 'vault' },
];

const systemNav: NavSectionItem[] = [
  { path: '/settings', icon: Settings, label: 'System Settings' },
];

export function Sidebar() {
  const location = useLocation();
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
        <div className="sidebar-header">
          <VaultraLogo size={28} showText={!isCollapsed || isSidebarOpen} />
          <button 
            className="collapse-toggle-btn desktop-only-btn"
            onClick={toggleCollapse}
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            className="mobile-sidebar-close-btn"
            onClick={closeSidebar}
            aria-label="Close Sidebar"
          >
            <X size={18} />
          </button>
        </div>
      
      <nav className="sidebar-nav">
        {/* Section 1: Consolidated Family Wealth */}
        <div className="sidebar-section">
          <div className={`sidebar-section-header ${scope === 'consolidated' ? 'consolidated' : ''}`}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Globe size={11} /> Consolidated Wealth
            </span>
            {scope === 'consolidated' && <span className="nav-scope-tag family">ACTIVE</span>}
          </div>
          {consolidatedNav.map(({ path, icon: Icon, label, scopeTag, scopeType }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              data-tooltip={label}
              onClick={closeSidebar}
            >
              <Icon size={18} className="nav-icon" />
              <span className="nav-label">{label}</span>
              {scopeTag && <span className={`nav-scope-tag ${scopeType}`}>{scopeTag}</span>}
            </NavLink>
          ))}
        </div>

        {/* Section 2: Individual Account Vaults */}
        <div className="sidebar-section">
          <div className={`sidebar-section-header ${scope === 'individual' ? 'individual' : ''}`}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <User size={11} /> Individual Vaults
            </span>
            {scope === 'individual' && <span className="nav-scope-tag vault">ACTIVE</span>}
          </div>
          {individualNav.map(({ path, icon: Icon, label, scopeTag, scopeType }) => (
            <NavLink
              key={path}
              to={path}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              data-tooltip={label}
              onClick={closeSidebar}
            >
              <Icon size={18} className="nav-icon" />
              <span className="nav-label">{label}</span>
              {scopeTag && <span className={`nav-scope-tag ${scopeType}`}>{scopeTag}</span>}
            </NavLink>
          ))}
        </div>

        {/* Section 3: System Control */}
        <div className="sidebar-section">
          <div className="sidebar-section-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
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
              <Icon size={18} className="nav-icon" />
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>


      <div className="sidebar-footer">
        <div className="connection-status">
          <div className="status-dot connected" title="NSE / BSE Live Feed Online"></div>
          {!isCollapsed && (
            <div className="status-text-wrap">
              <div className="status-title">VAULTRA ONLINE</div>
              <div className="status-sub mono">NSE / BSE LIVE FEED</div>
            </div>
          )}
        </div>
      </div>
      </aside>
    </>
  );
}
