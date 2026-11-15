import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Briefcase,
  Send,
  ShieldCheck, 
  Activity 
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
        viewTransition
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <LayoutDashboard size={19} className="tab-icon" />
        <span className="tab-label">Cockpit</span>
      </NavLink>

      <NavLink 
        to="/portfolio" 
        viewTransition
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Briefcase size={19} className="tab-icon" />
        <span className="tab-label">Portfolio</span>
      </NavLink>

      <NavLink 
        to="/trading" 
        viewTransition
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Send size={19} className="tab-icon" />
        <span className="tab-label">Orders</span>
      </NavLink>

      <NavLink 
        to="/vaults" 
        viewTransition
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <ShieldCheck size={19} className="tab-icon" />
        <span className="tab-label">Governance</span>
      </NavLink>

      <NavLink 
        to="/lab" 
        viewTransition
        className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <Activity size={19} className="tab-icon" />
        <span className="tab-label">Quant Lab</span>
      </NavLink>
    </nav>
  );
}
