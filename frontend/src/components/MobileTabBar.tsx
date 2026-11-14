import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Briefcase,
  Landmark,
  LineChart, 
  Activity, 
  Users 
} from 'lucide-react';
import './MobileTabBar.css';

interface MobileTabBarProps {
  onQuickTrade?: () => void;
}

export function MobileTabBar({ onQuickTrade: _onQuickTrade }: MobileTabBarProps) {
  return (
    <nav className="mobile-tab-bar" aria-label="Mobile Navigation">
      <NavLink 
        to="/" 
        end 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <LayoutDashboard size={19} className="tab-icon" />
        <span className="tab-label">Cockpit</span>
      </NavLink>

      <NavLink 
        to="/portfolio" 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Briefcase size={19} className="tab-icon" />
        <span className="tab-label">Portfolio</span>
      </NavLink>

      <NavLink 
        to="/reports?tab=tax" 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Landmark size={19} className="tab-icon" />
        <span className="tab-label">Tax</span>
      </NavLink>

      <NavLink 
        to="/trading" 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <LineChart size={19} className="tab-icon" />
        <span className="tab-label">Terminal</span>
      </NavLink>

      <NavLink 
        to="/lab" 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Activity size={19} className="tab-icon" />
        <span className="tab-label">Lab</span>
      </NavLink>

      <NavLink 
        to="/vaults" 
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Users size={19} className="tab-icon" />
        <span className="tab-label">Vaults</span>
      </NavLink>
    </nav>
  );
}
