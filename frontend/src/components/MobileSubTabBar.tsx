import { useRef, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { NAV_SECTIONS, SubNavItem } from '../navigation/navRoutes';
import './MobileSubTabBar.css';

export function MobileSubTabBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Find the current active hub section
  const currentSection = NAV_SECTIONS.find(s => s.path === location.pathname);

  // Only render if current section has subItems
  const subItems = currentSection?.subItems;
  const currentTab = searchParams.get('tab') || currentSection?.defaultTab;
  const currentTaxSection = searchParams.get('tax_section');

  const isItemActive = (item: SubNavItem) => {
    if (item.tabKey.includes('tax_section=')) {
      const sectionVal = item.tabKey.split('tax_section=')[1]?.split('&')[0];
      return currentTaxSection === sectionVal;
    }
    if (item.tabKey.includes('mode=')) {
      const modeVal = item.tabKey.split('mode=')[1]?.split('&')[0];
      return searchParams.get('mode') === modeVal;
    }
    return currentTab === item.tabKey && !searchParams.get('mode');
  };

  // Auto-scroll active pill into view when tab changes
  useEffect(() => {
    if (activeBtnRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest'
      });
    }
  }, [currentTab, currentTaxSection, searchParams, location.pathname]);

  if (!subItems || subItems.length === 0) {
    return null;
  }

  const handleTabClick = (item: SubNavItem) => {
    const tabKey = item.tabKey;
    if (tabKey.includes('mode=')) {
      const modeVal = tabKey.split('mode=')[1]?.split('&')[0];
      navigate(`${location.pathname}?mode=${encodeURIComponent(modeVal)}`);
    } else if (tabKey.includes('?')) {
      navigate(`${location.pathname}${tabKey}`);
    } else if (tabKey.includes('&') || tabKey.includes('=')) {
      navigate(`${location.pathname}?${tabKey}`);
    } else {
      navigate(`${location.pathname}?tab=${encodeURIComponent(tabKey)}`);
    }
    
    // Also scroll content below header into view if needed
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <nav className="mobile-subtab-bar" aria-label="Hub Sub-Navigation">
      <div className="mobile-subtab-track">
        {subItems.map((item) => {
          const isActive = isItemActive(item);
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

      {/* Snap-Scrolling Indicator Dots */}
      <div className="mobile-subtab-indicator-strip" aria-hidden="true">
        {subItems.map((item) => {
          const isActive = isItemActive(item);
          return (
            <button
              key={`dot-${item.id}`}
              type="button"
              className={`mobile-subtab-dot ${isActive ? 'active' : ''}`}
              onClick={() => handleTabClick(item)}
              tabIndex={-1}
              title={item.label}
            />
          );
        })}
      </div>
    </nav>
  );
}
