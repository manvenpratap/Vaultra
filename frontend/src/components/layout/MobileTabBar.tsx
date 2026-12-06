import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Plus, X, Zap, Sparkles, ShieldCheck, Activity } from 'lucide-react';
import { NAV_SECTIONS, findNavMatch } from '../../navigation/navRoutes';
import { useAccounts } from '../../hooks/useAccounts';
import './MobileTabBar.css';

interface MobileTabBarProps {
  onQuickTrade?: () => void;
}

export function MobileTabBar({ onQuickTrade }: MobileTabBarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { accounts } = useAccounts();
  const activeMatch = findNavMatch(pathname);

  const [arcOpen, setArcOpen] = useState(false);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const lastScrollY = useRef(0);

  // Pattern #5 (Hide on scroll): maximize reading & chart viewport while scrolling down
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const delta = y - lastScrollY.current;
      if (y > 72 && delta > 10) {
        setHiddenOnScroll(true);
        setArcOpen(false);
      } else if (delta < -6 || y <= 40) {
        setHiddenOnScroll(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close quick-action arc on route change
  useEffect(() => {
    setArcOpen(false);
  }, [pathname]);

  const disconnectedCount = accounts.filter((a) => String(a.status || '').toLowerCase() !== 'connected').length;
  const leftTabs = NAV_SECTIONS.slice(0, 2);
  const rightTabs = NAV_SECTIONS.slice(2);

  const renderTab = (section: (typeof NAV_SECTIONS)[number]) => {
    const Icon = section.icon;
    const isActive = activeMatch?.section.path === section.path;
    const showBadge = section.path === '/accounts' && disconnectedCount > 0;

    return (
      <NavLink
        key={section.path}
        to={section.path}
        end={section.path === '/'}
        viewTransition
        className={() => `mobile-tab-item ${isActive ? 'active' : ''}`}
      >
        <span className="mobile-tab-icon-wrap">
          <Icon size={18} className="tab-icon" />
          {/* Pattern #6 (Badges): unobtrusive status badge without popups */}
          {showBadge && (
            <span className="mobile-tab-badge mono" aria-label={`${disconnectedCount} disconnected`}>
              {disconnectedCount}
            </span>
          )}
        </span>
        <span className="tab-label">{section.shortLabel}</span>
        {/* Pattern #1 & #8 (Sliding bar + calm dot indicator) */}
        {isActive && <span className="mobile-tab-dot" aria-hidden="true" />}
      </NavLink>
    );
  };

  return (
    <>
      {/* Pattern #3 (Center CTA Quick-Action Arc) */}
      {arcOpen && (
        <div
          className="mobile-arc-backdrop"
          onClick={() => setArcOpen(false)}
          aria-hidden="true"
        />
      )}
      {arcOpen && (
        <div className="mobile-quick-arc" role="menu" aria-label="Quick Navigation Actions">
          {onQuickTrade && (
            <button
              type="button"
              role="menuitem"
              className="mobile-arc-pill"
              onClick={() => {
                setArcOpen(false);
                onQuickTrade();
              }}
            >
              <Zap size={14} />
              <span>Quick Trade</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="mobile-arc-pill"
            onClick={() => {
              setArcOpen(false);
              navigate('/lab/opportunities');
            }}
          >
            <Sparkles size={14} />
            <span>Opportunities</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="mobile-arc-pill"
            onClick={() => {
              setArcOpen(false);
              navigate('/vaults/risk');
            }}
          >
            <ShieldCheck size={14} />
            <span>Risk Audit</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="mobile-arc-pill"
            onClick={() => {
              setArcOpen(false);
              navigate('/ai');
            }}
          >
            <Activity size={14} />
            <span>Live Signals</span>
          </button>
        </div>
      )}

      {/* Pattern #4 (Floating Dock) + #5 (Hide on Scroll) */}
      <nav
        className={`mobile-tab-bar ${hiddenOnScroll && !arcOpen ? 'is-hidden-scroll' : ''}`}
        aria-label="Mobile Navigation"
      >
        <div className="mobile-tab-dock">
          {leftTabs.map(renderTab)}

          {/* Pattern #3 (Center Action Button) */}
          <button
            type="button"
            className={`mobile-center-cta ${arcOpen ? 'open' : ''}`}
            onClick={() => setArcOpen((prev) => !prev)}
            aria-expanded={arcOpen}
            aria-label={arcOpen ? 'Close quick actions' : 'Open quick actions'}
            title="Quick Actions"
          >
            {arcOpen ? <X size={19} /> : <Plus size={20} />}
          </button>

          {rightTabs.map(renderTab)}
        </div>
      </nav>
    </>
  );
}
