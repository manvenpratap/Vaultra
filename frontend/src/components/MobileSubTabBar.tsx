import { useRef, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { NAV_SECTIONS, SubNavItem } from '../navigation/navRoutes';
import './MobileSubTabBar.css';

export function MobileSubTabBar() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Find the current active hub section
  const currentSection = NAV_SECTIONS.find(s => s.path === location.pathname);

  // Only render if current section has subItems
  const subItems = currentSection?.subItems;
  const currentTab = searchParams.get('tab') || currentSection?.defaultTab || (subItems && subItems[0]?.tabKey);

  // Auto-scroll active pill into view when tab changes
  useEffect(() => {
    if (activeBtnRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest'
      });
    }
  }, [currentTab, location.pathname]);

  if (!subItems || subItems.length === 0) {
    return null;
  }

  const handleTabClick = (item: SubNavItem) => {
    setSearchParams({ tab: item.tabKey });
    
    // Also scroll content below header into view if needed
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <nav className="mobile-subtab-bar" aria-label="Hub Sub-Navigation">
      <div className="mobile-subtab-track">
        {subItems.map((item) => {
          const isActive = currentTab === item.tabKey;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              ref={isActive ? activeBtnRef : null}
              type="button"
              className={`mobile-subtab-pill spell-haptic ${isActive ? 'active spell-pill-active' : ''}`}
              onClick={() => handleTabClick(item)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={14} className="subtab-icon" />
              <span className="subtab-label">{item.label}</span>
              {item.badge && (
                <span className="subtab-badge mono">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
