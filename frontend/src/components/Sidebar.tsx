import { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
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
  FileText
} from 'lucide-react';
import { VaultraLogo } from './VaultraLogo';
import './Sidebar.css';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', tag: '01' },
  { path: '/accounts', icon: Users, label: 'Accounts & Vault', tag: '02' },
  { path: '/trading', icon: LineChart, label: 'Multi-Terminal', tag: '03' },
  { path: '/portfolio', icon: Briefcase, label: 'Consolidated Assets', tag: '04' },
  { path: '/risk', icon: ShieldAlert, label: 'Risk & Trajectory', tag: '05' },
  { path: '/ai', icon: Bot, label: 'AI Signal Control', tag: '06' },
  { path: '/backtest', icon: Activity, label: 'Strategy Backtest', tag: '07' },
  { path: '/reports', icon: FileText, label: 'Reports & Tax', tag: '08' },
  { path: '/settings', icon: Settings, label: 'System Settings', tag: '09' }
];

export function Sidebar() {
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

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-header">
        <VaultraLogo size={28} showText={!isCollapsed} />
        <button 
          className="collapse-toggle-btn"
          onClick={toggleCollapse}
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      
      <nav className="sidebar-nav">
        {navItems.map(({ path, icon: Icon, label, tag }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            data-tooltip={label}
          >
            <span className="nav-tag mono">{tag}</span>
            <Icon size={18} className="nav-icon" />
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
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
  );
}
