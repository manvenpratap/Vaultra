import { NavLink, useLocation } from 'react-router-dom';
import { findNavMatch } from '../../navigation/navRoutes';
import './SubPageTabs.css';

export function SubPageTabs() {
  const { pathname } = useLocation();
  const match = findNavMatch(pathname);
  const children = match?.sub?.children;

  if (!children || children.length <= 1) {
    return null;
  }

  return (
    <nav className="subpage-tabs-bar" aria-label={`${match?.sub?.label || 'Section'} views`}>
      <div className="subpage-tabs-scroll">
        {children.map((item) => {
          const Icon = item.icon;
          const target = item.path || '#';
          const isActive = pathname === item.path;
          return (
            <NavLink
              key={item.id}
              to={target}
              viewTransition
              className={`subpage-tab-pill ${isActive ? 'active' : ''}`}
            >
              <Icon size={14} className="subpage-tab-icon" />
              <span>{item.label}</span>
              {item.badge && <span className="subpage-tab-badge mono">{item.badge}</span>}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
