import { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  X,
  ChevronDown,
  ChevronRight,
  Command,
  Layers,
  Apple,
  Sun,
} from 'lucide-react';
import { NAV_SECTIONS, SubNavItem, findNavMatch, hasDescendantPath } from '../../navigation/navRoutes';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useMobileNav } from '../../context/MobileNavContext';
import { useCommandPalette } from '../../context/CommandPaletteContext';
import { useTheme, ThemeMode } from '../../context/ThemeContext';
import { VaultraLogo } from './VaultraLogo';
import { SidebarTelemetryCard } from './SidebarTelemetryCard';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import './Sidebar.css';

const primaryNav = NAV_SECTIONS;

const SIDEBAR_THEME_OPTIONS: { id: ThemeMode; label: string; title: string; icon: typeof Layers }[] = [
  { id: 'dusk', label: 'Linear', title: 'Linear Midnight Amber', icon: Layers },
  { id: 'zen', label: 'Glass', title: 'Apple Liquid Glass', icon: Apple },
  { id: 'light', label: 'Light', title: 'Editorial Daylight', icon: Sun },
];

// Responsive resolution tiers:
// - 'mobile': <= 768px (off-canvas drawer with backdrop)
// - 'compact': 769px - 1100px (tablet/half-screen: auto-collapses to 72px rail)
// - 'desktop': 1101px - 1799px (standard desktop: 260px expanded by default)
// - 'ultrawide': >= 1800px (2K/4K/wide desktop: 280px spacious layout)
const getViewportTier = (): 'mobile' | 'compact' | 'desktop' | 'ultrawide' => {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w <= 768) return 'mobile';
  if (w <= 1100) return 'compact';
  if (w >= 1800) return 'ultrawide';
  return 'desktop';
};

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { scope } = usePortfolioScope();
  const { isSidebarOpen, closeSidebar } = useMobileNav();
  const { openPalette, isOpen: isPaletteOpen } = useCommandPalette();
  const { theme, setTheme, themeConfig } = useTheme();

  const cycleSidebarTheme = () => {
    const idx = SIDEBAR_THEME_OPTIONS.findIndex((o) => o.id === theme);
    const next = SIDEBAR_THEME_OPTIONS[(idx + 1) % SIDEBAR_THEME_OPTIONS.length];
    setTheme(next.id);
  };
  
  // Track explicit manual collapse/expand overrides within current session
  const userManualOverride = useRef<boolean>(
    typeof window !== 'undefined' && sessionStorage.getItem('vaultra_sidebar_manual_override') === 'true'
  );

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const tier = getViewportTier();
    const saved = localStorage.getItem('vaultra_sidebar_collapsed');
    if (saved !== null && sessionStorage.getItem('vaultra_sidebar_manual_override') === 'true') {
      return saved === 'true';
    }
    // In compact/tablet mode (769px - 1100px), default to collapsed icon rail to maximize screen real-estate
    if (tier === 'compact') {
      return true;
    }
    return saved === 'true';
  });

  // Accordion state: map of path -> boolean. Defaults to active hub only for maximum clarity.
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const current = typeof window !== 'undefined' ? window.location.pathname : '/';
    return {
      [current]: true
    };
  });

  // Hover state for collapsed flyout popover & 3rd/4th-level sub-flyout
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [hoveredSubId, setHoveredSubId] = useState<string | null>(null);
  const [hoveredChildId, setHoveredChildId] = useState<string | null>(null);
  const [expandedSubSections, setExpandedSubSections] = useState<Record<string, boolean>>({});
  const [expandedThirdSections, setExpandedThirdSections] = useState<Record<string, boolean>>({});
  const [isNavFocused, setIsNavFocused] = useState(false);
  const hoverCloseTimer = useRef<number | null>(null);

  const openFlyout = (path: string) => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    if (hoveredPath !== path) {
      setHoveredSubId(null);
      setHoveredChildId(null);
    }
    setHoveredPath(path);
  };

  const scheduleCloseFlyout = () => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
    }
    hoverCloseTimer.current = window.setTimeout(() => {
      setHoveredPath(null);
      setHoveredSubId(null);
      setHoveredChildId(null);
      hoverCloseTimer.current = null;
    }, 180);
  };

  const toggleSubSection = (subId: string, currentlyExpanded: boolean, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedSubSections(prev => ({ ...prev, [subId]: !currentlyExpanded }));
  };

  const toggleThirdSection = (childId: string, currentlyExpanded: boolean, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedThirdSections(prev => ({ ...prev, [childId]: !currentlyExpanded }));
  };

  useEffect(() => {
    return () => {
      if (hoverCloseTimer.current) {
        window.clearTimeout(hoverCloseTimer.current);
      }
    };
  }, []);

  const toggleCollapse = () => {
    userManualOverride.current = true;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('vaultra_sidebar_manual_override', 'true');
    }
    const nextState = !isCollapsed;
    setIsCollapsed(nextState);
    setHoveredPath(null);
    setHoveredSubId(null);
    setHoveredChildId(null);
    setIsNavFocused(false);
    localStorage.setItem('vaultra_sidebar_collapsed', String(nextState));
    document.documentElement.setAttribute('data-sidebar-collapsed', String(nextState));
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', String(isCollapsed));
  }, [isCollapsed]);

  // Dynamic window resizing & resolution responsiveness
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let prevTier = getViewportTier();
    document.documentElement.setAttribute('data-viewport-tier', prevTier);
    document.documentElement.setAttribute('data-sidebar-collapsed', String(isCollapsed));

    let resizeTimer: any = null;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const currentTier = getViewportTier();
        document.documentElement.setAttribute('data-viewport-tier', currentTier);

        // Auto close mobile drawer if resized to tablet or desktop
        if (currentTier !== 'mobile' && isSidebarOpen) {
          closeSidebar();
        }

        // Dynamically adjust sidebar collapse based on screen width/resolution
        if (currentTier !== prevTier) {
          if (!userManualOverride.current) {
            if (currentTier === 'compact') {
              setIsCollapsed(true);
              document.documentElement.setAttribute('data-sidebar-collapsed', 'true');
            } else if (currentTier === 'desktop' || currentTier === 'ultrawide') {
              const saved = localStorage.getItem('vaultra_sidebar_collapsed');
              const shouldCollapse = saved === 'true';
              setIsCollapsed(shouldCollapse);
              document.documentElement.setAttribute('data-sidebar-collapsed', String(shouldCollapse));
            }
          }
          prevTier = currentTier;
        }
      }, 50);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });

    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [isSidebarOpen, closeSidebar]);

  // Keep active section and active nested branches synchronized cleanly on route changes
  useEffect(() => {
    const currentPath = location.pathname;
    if (currentPath !== '/') {
      const match = findNavMatch(currentPath);
      const matchedParent = match?.section;
      if (matchedParent && matchedParent.path !== '/') {
        setExpandedSections(prev => ({
          ...prev,
          [matchedParent.path]: true
        }));
      }
      setExpandedSubSections(match?.sub?.children ? { [match.sub.id]: true } : {});
      setExpandedThirdSections(match?.child?.children ? { [match.child.id]: true } : {});
    } else {
      setExpandedSubSections({});
      setExpandedThirdSections({});
    }
    closeSidebar();
  }, [location.pathname]);

  const toggleSection = (path: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setExpandedSections(prev => ({
      ...prev,
      [path]: !prev[path]
    }));
  };

  const handleSubItemClick = (path: string, sub: SubNavItem) => {
    closeSidebar();
    setHoveredPath(null);
    setIsNavFocused(false);
    if (sub.path) {
      navigate(sub.path, { viewTransition: true });
    } else if (sub.tabKey.includes('?')) {
      navigate(`${path}${sub.tabKey}`, { viewTransition: true });
    } else if (sub.tabKey.includes('&') || sub.tabKey.includes('=')) {
      navigate(`${path}?${sub.tabKey}`, { viewTransition: true });
    } else {
      navigate(`${path}?tab=${encodeURIComponent(sub.tabKey)}`, { viewTransition: true });
    }
  };

  return (
    <>
      {isSidebarOpen && (
        <div 
          className="sidebar-backdrop" 
          onClick={closeSidebar}
          aria-label="Close Navigation Sidebar"
        />
      )}
      {(isNavFocused || hoveredPath !== null) && (
        <div
          className={`sidebar-focus-backdrop ${isCollapsed ? 'collapsed' : ''}`}
          onClick={() => {
            setHoveredPath(null);
            setIsNavFocused(false);
          }}
          aria-hidden="true"
        />
      )}
      <aside
        className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isSidebarOpen ? 'mobile-open' : ''}`}
        onMouseLeave={() => {
          setIsNavFocused(false);
          if (isCollapsed) scheduleCloseFlyout();
        }}
      >
        {/* Brand Header */}
        <div className="sidebar-header">
          <div className="sidebar-brand-wrap">
            <VaultraLogo size={28} showText={!isCollapsed || isSidebarOpen} />
          </div>
          <button 
            type="button"
            className="collapse-toggle-btn desktop-only-btn"
            onClick={toggleCollapse}
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            type="button"
            className="mobile-sidebar-close-btn"
            onClick={closeSidebar}
            aria-label="Close Sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Groups with Logical Sub-Navigations */}
        <nav
          className="sidebar-nav"
          aria-label="Main Navigation"
          onMouseEnter={() => setIsNavFocused(true)}
          onMouseLeave={() => {
            if (!hoveredPath) setIsNavFocused(false);
          }}
        >
          <div className="sidebar-section">
            <div className="sidebar-section-header">
              <span className="sidebar-section-title">
                <Globe size={11} /> Navigation
              </span>
              <span className={`nav-scope-indicator ${scope === 'consolidated' ? 'family' : 'vault'}`}>
                {scope === 'consolidated' ? 'FAMILY' : 'ACCOUNT'}
              </span>
            </div>

            {primaryNav.map((item) => {
              const { path, icon: Icon, label, subItems, defaultTab } = item;
              const activeMatch = findNavMatch(location.pathname);
              const isParentActive = activeMatch?.section.path === path;
              const isExpanded = !!expandedSections[path];
              const hasSubItems = subItems && subItems.length > 0;
              const currentTab = searchParams.get('tab') || defaultTab;

              return (
                <div 
                  key={path} 
                  className={`nav-item-wrap ${isParentActive ? 'parent-active' : ''}`}
                  onMouseEnter={() => isCollapsed && hasSubItems && openFlyout(path)}
                  onMouseLeave={() => isCollapsed && scheduleCloseFlyout()}
                >
                  <div className="nav-item-row">
                    <NavLink
                      to={path}
                      end={path === '/'}
                      viewTransition
                      className={({ isActive }) => `nav-item ${isActive || (isParentActive && !hasSubItems) ? 'active' : ''} ${hasSubItems ? 'has-subitems' : ''}`}
                      data-tooltip={label}
                      onClick={() => {
                        if (!isExpanded && hasSubItems) {
                          setExpandedSections(prev => ({ ...prev, [path]: true }));
                        }
                        closeSidebar();
                      }}
                    >
                      <Icon size={17} className="nav-icon" />
                      <span className="nav-label">{label}</span>
                      {!hasSubItems && <span className="nav-active-pip" />}
                    </NavLink>

                    {hasSubItems && !isCollapsed && (
                      <button
                        type="button"
                        className={`nav-chevron-btn ${isExpanded ? 'expanded' : ''} ${isParentActive ? 'parent-active' : ''}`}
                        onClick={(e) => toggleSection(path, e)}
                        title={isExpanded ? `Collapse ${label} sub-navigation` : `Expand ${label} sub-navigation`}
                        aria-label={isExpanded ? `Collapse ${label} sub-navigation` : `Expand ${label} sub-navigation`}
                      >
                        <ChevronDown size={14} />
                      </button>
                    )}
                  </div>

                  {/* Expanded Sub-Navigation Accordion (Normal / Mobile mode) */}
                  {hasSubItems && !isCollapsed && isExpanded && (
                    <div className="sidebar-sub-nav-list anim-slide-down">
                      {subItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const hasChildren = !!(sub.children && sub.children.length > 0);
                        const isChildRouteActive = hasChildren && hasDescendantPath(sub, location.pathname);
                        const isSubActive = hasChildren
                          ? isChildRouteActive
                          : sub.path
                            ? location.pathname === sub.path
                            : isParentActive && (
                                (sub.tabKey.includes('tax_section=') && searchParams.get('tax_section') === sub.tabKey.split('tax_section=')[1]) ||
                                (!sub.tabKey.includes('tax_section=') && (currentTab === sub.tabKey || searchParams.get('tab') === sub.tabKey))
                              );
                        const isSubExpanded = expandedSubSections[sub.id] ?? isChildRouteActive;

                        return (
                          <div key={sub.id} className="sub-nav-group">
                            <div className="sub-nav-row">
                              <button
                                type="button"
                                className={`sub-nav-item ${isSubActive ? 'active' : ''}`}
                                onClick={() => handleSubItemClick(path, sub)}
                                title={sub.label}
                              >
                                <span className="sub-nav-pip" />
                                <SubIcon size={13} className="sub-nav-icon" />
                                <span className="sub-nav-label">{sub.label}</span>
                                {sub.badge && (
                                  <span className="sub-nav-badge mono">{sub.badge}</span>
                                )}
                              </button>
                              {hasChildren && (
                                <button
                                  type="button"
                                  className={`sub-nav-chevron-btn ${isSubExpanded ? 'expanded' : ''}`}
                                  onClick={(e) => toggleSubSection(sub.id, isSubExpanded, e)}
                                  title={isSubExpanded ? `Collapse ${sub.label}` : `Expand ${sub.label}`}
                                  aria-label={isSubExpanded ? `Collapse ${sub.label}` : `Expand ${sub.label}`}
                                >
                                  <ChevronDown size={12} />
                                </button>
                              )}
                            </div>

                            {hasChildren && isSubExpanded && (
                              <div className="sidebar-third-nav-list anim-slide-down">
                                {sub.children!.map((child) => {
                                  const ChildIcon = child.icon;
                                  const hasLeaves = !!(child.children && child.children.length > 0);
                                  const isLeafDescendantActive = hasLeaves && hasDescendantPath(child, location.pathname);
                                  const isChildActive = hasLeaves
                                    ? isLeafDescendantActive
                                    : (child.path ? location.pathname === child.path : false);
                                  const isThirdExpanded = expandedThirdSections[child.id] ?? isLeafDescendantActive;
                                  return (
                                    <div key={child.id} className="third-nav-group">
                                      <div className="third-nav-row">
                                        <button
                                          type="button"
                                          className={`third-nav-item ${isChildActive ? 'active' : ''}`}
                                          onClick={() => handleSubItemClick(path, child)}
                                          title={child.label}
                                        >
                                          <ChildIcon size={12} className="third-nav-icon" />
                                          <span className="third-nav-label">{child.label}</span>
                                          {child.badge && (
                                            <span className="sub-nav-badge mono">{child.badge}</span>
                                          )}
                                        </button>
                                        {hasLeaves && (
                                          <button
                                            type="button"
                                            className={`sub-nav-chevron-btn third-nav-chevron ${isThirdExpanded ? 'expanded' : ''}`}
                                            onClick={(e) => toggleThirdSection(child.id, isThirdExpanded, e)}
                                            title={isThirdExpanded ? `Collapse ${child.label}` : `Expand ${child.label}`}
                                            aria-label={isThirdExpanded ? `Collapse ${child.label}` : `Expand ${child.label}`}
                                          >
                                            <ChevronDown size={11} />
                                          </button>
                                        )}
                                      </div>

                                      {hasLeaves && isThirdExpanded && (
                                        <div className="sidebar-fourth-nav-list anim-slide-down">
                                          {child.children!.map((leaf) => {
                                            const LeafIcon = leaf.icon;
                                            const isLeafActive = leaf.path ? location.pathname === leaf.path : false;
                                            return (
                                              <button
                                                key={leaf.id}
                                                type="button"
                                                className={`fourth-nav-item ${isLeafActive ? 'active' : ''}`}
                                                onClick={() => handleSubItemClick(path, leaf)}
                                                title={leaf.label}
                                              >
                                                <LeafIcon size={11} className="fourth-nav-icon" />
                                                <span className="fourth-nav-label">{leaf.label}</span>
                                                {leaf.badge && (
                                                  <span className="sub-nav-badge mono">{leaf.badge}</span>
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Flyout Popover in Collapsed Sidebar Mode */}
                  {hasSubItems && isCollapsed && hoveredPath === path && (
                    <div
                      className="sidebar-flyout-popover anim-fade-in"
                      onMouseEnter={() => openFlyout(path)}
                      onMouseLeave={() => scheduleCloseFlyout()}
                    >
                      <div className="flyout-header">
                        <Icon size={14} className="flyout-header-icon" />
                        <span className="flyout-title">{label}</span>
                      </div>
                      <div className="flyout-list">
                        {subItems.map((sub) => {
                          const SubIcon = sub.icon;
                          const hasChildren = !!(sub.children && sub.children.length > 0);
                          const isSubActive = hasChildren
                            ? hasDescendantPath(sub, location.pathname)
                            : sub.path
                              ? location.pathname === sub.path
                              : isParentActive && (
                                  (sub.tabKey.includes('tax_section=') && searchParams.get('tax_section') === sub.tabKey.split('tax_section=')[1]) ||
                                  (!sub.tabKey.includes('tax_section=') && (currentTab === sub.tabKey || searchParams.get('tab') === sub.tabKey))
                                );
                          return (
                            <div
                              key={sub.id}
                              className="flyout-item-wrap"
                              onMouseEnter={() => {
                                setHoveredSubId(hasChildren ? sub.id : null);
                                setHoveredChildId(null);
                              }}
                            >
                              <button
                                type="button"
                                className={`flyout-item ${isSubActive ? 'active' : ''}`}
                                onClick={() => handleSubItemClick(path, sub)}
                              >
                                <SubIcon size={13} className="flyout-item-icon" />
                                <span className="flyout-item-label">{sub.label}</span>
                                {sub.badge && (
                                  <span className="sub-nav-badge mono">{sub.badge}</span>
                                )}
                                {hasChildren && (
                                  <ChevronRight size={12} className="flyout-item-chevron" />
                                )}
                              </button>

                              {hasChildren && hoveredSubId === sub.id && (
                                <div className="sidebar-flyout-subpopover anim-fade-in">
                                  <div className="flyout-header">
                                    <SubIcon size={13} className="flyout-header-icon" />
                                    <span className="flyout-title">{sub.label}</span>
                                  </div>
                                  <div className="flyout-list">
                                    {sub.children!.map((child) => {
                                      const ChildIcon = child.icon;
                                      const hasLeaves = !!(child.children && child.children.length > 0);
                                      const isLeafBranchActive = hasLeaves && hasDescendantPath(child, location.pathname);
                                      const isChildActive = hasLeaves
                                        ? isLeafBranchActive
                                        : (child.path ? location.pathname === child.path : false);
                                      const showLeaves = hasLeaves && (hoveredChildId === child.id || (hoveredChildId === null && isLeafBranchActive));
                                      return (
                                        <div
                                          key={child.id}
                                          className="flyout-child-group"
                                          onMouseEnter={() => hasLeaves && setHoveredChildId(child.id)}
                                        >
                                          <button
                                            type="button"
                                            className={`flyout-item ${isChildActive ? 'active' : ''}`}
                                            onClick={() => handleSubItemClick(path, child)}
                                          >
                                            <ChildIcon size={12} className="flyout-item-icon" />
                                            <span className="flyout-item-label">{child.label}</span>
                                            {child.badge && (
                                              <span className="sub-nav-badge mono">{child.badge}</span>
                                            )}
                                            {hasLeaves && (
                                              <ChevronDown size={11} className={`flyout-item-chevron ${showLeaves ? 'rotated' : ''}`} />
                                            )}
                                          </button>
                                          {showLeaves && (
                                            <div className="flyout-nested-leaves">
                                              {child.children!.map((leaf) => {
                                                const LeafIcon = leaf.icon;
                                                const isLeafActive = leaf.path ? location.pathname === leaf.path : false;
                                                return (
                                                  <button
                                                    key={leaf.id}
                                                    type="button"
                                                    className={`flyout-item flyout-leaf-item ${isLeafActive ? 'active' : ''}`}
                                                    onClick={() => handleSubItemClick(path, leaf)}
                                                  >
                                                    <LeafIcon size={11} className="flyout-item-icon" />
                                                    <span className="flyout-item-label">{leaf.label}</span>
                                                    {leaf.badge && (
                                                      <span className="sub-nav-badge mono">{leaf.badge}</span>
                                                    )}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Master Scope Controller */}
        <div className="sidebar-scope-wrap">
          <PortfolioScopeBar isCollapsed={isCollapsed && !isSidebarOpen} />
        </div>

        {/* Quick Theme Switcher */}
        <div className="sidebar-theme-wrap">
          {isCollapsed && !isSidebarOpen ? (
            <button
              type="button"
              className="sidebar-theme-cycle-btn"
              onClick={cycleSidebarTheme}
              data-tooltip={`Theme: ${themeConfig.name} (Click to switch)`}
              title={`Theme: ${themeConfig.name} — Click to switch`}
              aria-label={`Switch theme from ${themeConfig.name}`}
            >
              {(() => {
                const ActiveIcon = SIDEBAR_THEME_OPTIONS.find((o) => o.id === theme)?.icon || Sun;
                return (
                  <ActiveIcon
                    size={14}
                    className="sidebar-theme-cycle-icon"
                    style={{ color: themeConfig.primaryAccent }}
                  />
                );
              })()}
            </button>
          ) : (
            <div className="sidebar-theme-track" role="radiogroup" aria-label="Workspace theme">
              {SIDEBAR_THEME_OPTIONS.map((opt) => {
                const ThemeIcon = opt.icon;
                const isActive = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={`sidebar-theme-btn ${isActive ? 'active' : ''}`}
                    onClick={() => setTheme(opt.id)}
                    title={opt.title}
                    data-tooltip={opt.title}
                  >
                    <ThemeIcon size={11} className="sidebar-theme-btn-icon" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Action / Command Palette Trigger */}
        <div className="sidebar-quick-action-wrap">
          <button
            type="button"
            className={`sidebar-quick-action ${isPaletteOpen ? 'active' : ''}`}
            data-tooltip="Open Command Palette (CMD+K)"
            onClick={() => {
              closeSidebar();
              openPalette();
            }}
            aria-label="Open Command Palette"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <span className="sidebar-quick-content">
              <Command size={14} className="sidebar-quick-icon" />
              <span className="sidebar-quick-label">AI Wealth Command</span>
            </span>
            <span className="sidebar-quick-kbd">CMD+K</span>
          </button>
        </div>

        {/* Live Telemetry Station Footer */}
        <div className="sidebar-footer">
          <SidebarTelemetryCard isCollapsed={isCollapsed} />
        </div>
      </aside>
    </>
  );
}
