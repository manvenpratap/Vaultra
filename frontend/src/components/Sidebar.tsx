import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  X,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { NAV_SECTIONS } from '../navigation/navRoutes';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { useCommandPalette } from '../context/CommandPaletteContext';
import { VaultraLogo } from './VaultraLogo';
import { SidebarTelemetryCard } from './SidebarTelemetryCard';
import { PortfolioScopeBar } from './PortfolioScopeBar';
import './Sidebar.css';

const primaryNav = NAV_SECTIONS;

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { scope } = usePortfolioScope();
  const { isSidebarOpen, closeSidebar } = useMobileNav();
  const { openPalette, isOpen: isPaletteOpen } = useCommandPalette();
  
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('vaultra_sidebar_collapsed') === 'true';
  });

  // Accordion state: map of path -> boolean. Defaults to active hub only for maximum clarity.
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const current = typeof window !== 'undefined' ? window.location.pathname : '/';
    return {
      [current]: true
    };
  });

  // Hover state for collapsed flyout popover
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);

  const toggleCollapse = () => {
    const nextState = !isCollapsed;
    setIsCollapsed(nextState);
    localStorage.setItem('vaultra_sidebar_collapsed', String(nextState));
    document.documentElement.setAttribute('data-sidebar-collapsed', String(nextState));
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar-collapsed', String(isCollapsed));
  }, [isCollapsed]);

  // Keep active section expanded on route changes
  useEffect(() => {
    const currentPath = location.pathname;
    if (currentPath !== '/') {
      setExpandedSections({
        [currentPath]: true
      });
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

  const handleSubItemClick = (path: string, tabKey: string) => {
    closeSidebar();
    setHoveredPath(null);
    if (tabKey.includes('?')) {
      navigate(`${path}${tabKey}`);
    } else if (tabKey.includes('&') || tabKey.includes('=')) {
      navigate(`${path}?${tabKey}`);
    } else {
      navigate(`${path}?tab=${encodeURIComponent(tabKey)}`);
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
      <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${isSidebarOpen ? 'mobile-open' : ''}`}>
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

        {/* Master Scope Controller */}
        <div className="sidebar-scope-wrap">
          <PortfolioScopeBar isCollapsed={isCollapsed && !isSidebarOpen} />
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
              <Sparkles size={14} className="sidebar-quick-icon" />
              <span className="sidebar-quick-label">AI Wealth Command</span>
            </span>
            <span className="sidebar-quick-kbd">CMD+K</span>
          </button>
        </div>
      
        {/* Navigation Groups with Logical Sub-Navigations */}
        <nav className="sidebar-nav">
          <div className="sidebar-section">
            <div className="sidebar-section-header">
              <span className="sidebar-section-title">
                <Globe size={11} /> Master Navigation
              </span>
              <span className={`nav-scope-indicator ${scope === 'consolidated' ? 'family' : 'vault'}`}>
                {scope === 'consolidated' ? 'FAMILY' : 'VAULT'}
              </span>
            </div>

            {primaryNav.map((item) => {
              const { path, icon: Icon, label, subItems, defaultTab } = item;
              const isParentActive = location.pathname === path;
              const isExpanded = !!expandedSections[path];
              const hasSubItems = subItems && subItems.length > 0;
              const currentTab = searchParams.get('tab') || defaultTab;

              return (
                <div 
                  key={path} 
                  className={`nav-item-wrap ${isParentActive ? 'parent-active' : ''}`}
                  onMouseEnter={() => isCollapsed && hasSubItems && setHoveredPath(path)}
                  onMouseLeave={() => isCollapsed && setHoveredPath(null)}
                >
                  <div className="nav-item-row">
                    <NavLink
                      to={defaultTab ? `${path}?tab=${defaultTab}` : path}
                      className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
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
                      <span className="nav-active-pip" />
                    </NavLink>

                    {hasSubItems && !isCollapsed && (
                      <button
                        type="button"
                        className={`nav-chevron-btn ${isExpanded ? 'expanded' : ''}`}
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
                        const isSubActive = isParentActive && (
                          (sub.tabKey.includes('tax_section=') && searchParams.get('tax_section') === sub.tabKey.split('tax_section=')[1]) ||
                          (!sub.tabKey.includes('tax_section=') && (currentTab === sub.tabKey || searchParams.get('tab') === sub.tabKey))
                        );

                        return (
                          <button
                            key={sub.id}
                            type="button"
                            className={`sub-nav-item ${isSubActive ? 'active' : ''}`}
                            onClick={() => handleSubItemClick(path, sub.tabKey)}
                            title={sub.label}
                          >
                            <span className="sub-nav-pip" />
                            <SubIcon size={13} className="sub-nav-icon" />
                            <span className="sub-nav-label">{sub.label}</span>
                            {sub.badge && (
                              <span className="sub-nav-badge mono">{sub.badge}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Flyout Popover in Collapsed Sidebar Mode */}
                  {hasSubItems && isCollapsed && hoveredPath === path && (
                    <div className="sidebar-flyout-popover anim-fade-in">
                      <div className="flyout-header">
                        <Icon size={14} className="flyout-header-icon" />
                        <span className="flyout-title">{label}</span>
                      </div>
                      <div className="flyout-list">
                        {subItems.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = isParentActive && (
                            (sub.tabKey.includes('tax_section=') && searchParams.get('tax_section') === sub.tabKey.split('tax_section=')[1]) ||
                            (!sub.tabKey.includes('tax_section=') && (currentTab === sub.tabKey || searchParams.get('tab') === sub.tabKey))
                          );
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              className={`flyout-item ${isSubActive ? 'active' : ''}`}
                              onClick={() => handleSubItemClick(path, sub.tabKey)}
                            >
                              <SubIcon size={13} className="flyout-item-icon" />
                              <span className="flyout-item-label">{sub.label}</span>
                              {sub.badge && (
                                <span className="sub-nav-badge mono">{sub.badge}</span>
                              )}
                            </button>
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

        {/* Live Telemetry Station Footer */}
        <div className="sidebar-footer">
          <SidebarTelemetryCard isCollapsed={isCollapsed} />
        </div>
      </aside>
    </>
  );
}
