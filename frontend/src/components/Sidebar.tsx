import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, LineChart, Briefcase, Bot, Activity, Settings } from 'lucide-react';
import { VaultraLogo } from './VaultraLogo';
import './Sidebar.css';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard', tag: '01' },
  { path: '/accounts', icon: Users, label: 'Accounts & Vault', tag: '02' },
  { path: '/trading', icon: LineChart, label: 'Multi-Terminal', tag: '03' },
  { path: '/portfolio', icon: Briefcase, label: 'Consolidated Assets', tag: '04' },
  { path: '/ai', icon: Bot, label: 'AI Signal Control', tag: '05' },
  { path: '/backtest', icon: Activity, label: 'Strategy Backtest', tag: '06' },
  { path: '/settings', icon: Settings, label: 'System Settings', tag: '07' }
];

export function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-header" style={{ padding: '20px 24px' }}>
        <VaultraLogo size={32} showText={true} />
      </div>
      
      <nav className="sidebar-nav">
        {navItems.map(({ path, icon: Icon, label, tag }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-tag mono">{tag}</span>
            <Icon size={18} />
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="connection-status">
          <div className="status-dot connected"></div>
          <div>
            <div className="status-title">VAULTRA ONLINE</div>
            <div className="status-sub mono">NSE / BSE LIVE FEED</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
