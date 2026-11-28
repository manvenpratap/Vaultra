import { NavLink, useLocation } from 'react-router-dom';
import { NAV_SECTIONS, findNavMatch } from '../../navigation/navRoutes';
import './MobileTabBar.css';

interface MobileTabBarProps {
  onQuickTrade?: () => void;
}

export function MobileTabBar({ onQuickTrade: _onQuickTrade }: MobileTabBarProps) {
  const { pathname } = useLocation();
  const activeMatch = findNavMatch(pathname);

  return (
    <nav className="mobile-tab-bar" aria-label="Mobile Navigation">
      {NAV_SECTIONS.map((section) => {
        const Icon = section.icon;
        const isActive = activeMatch?.section.path === section.path;
        return (
          <NavLink
            key={section.path}
            to={section.path}
            end={section.path === '/'}
            viewTransition
            className={() => `mobile-tab-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={19} className="tab-icon" />
            <span className="tab-label">{section.shortLabel}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
