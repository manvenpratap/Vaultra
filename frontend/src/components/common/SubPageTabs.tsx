import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { findNavMatch, hasDescendantPath } from '../../navigation/navRoutes';
import './SubPageTabs.css';

export function SubPageTabs() {
  const { pathname } = useLocation();
  const match = findNavMatch(pathname);
  const children = match?.child?.children || match?.sub?.children;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [indicator, setIndicator] = useState<{ left: number; right: number; visible: boolean }>({
    left: 0,
    right: 0,
    visible: false,
  });

  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const syncIndicator = () => {
      const activeEl = container.querySelector('.subpage-tab-pill.active') as HTMLElement | null;
      if (!activeEl) {
        setIndicator(prev => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const totalWidth = container.scrollWidth || container.clientWidth;
      const right = Math.max(0, totalWidth - (activeEl.offsetLeft + activeEl.offsetWidth));
      setIndicator({
        left: activeEl.offsetLeft,
        right,
        visible: true,
      });
    };
    syncIndicator();
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [pathname, children?.length]);

  if (!children || children.length <= 1) {
    return null;
  }

  return (
    <nav className="subpage-tabs-bar" aria-label={`${match?.child?.label || match?.sub?.label || 'Section'} views`}>
      <div className="subpage-tabs-scroll" ref={scrollRef}>
        <span
          className="subpage-tab-indicator"
          aria-hidden="true"
          style={{
            clipPath: `inset(0px ${indicator.right}px 0px ${indicator.left}px round 8px)`,
            opacity: indicator.visible ? 1 : 0,
          }}
        />
        {children.map((item) => {
          const Icon = item.icon;
          const target = item.path || '#';
          const isActive = hasDescendantPath(item, pathname);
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
