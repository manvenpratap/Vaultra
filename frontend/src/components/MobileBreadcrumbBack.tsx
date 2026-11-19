import { useLocation, Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { NAV_SECTIONS } from '../navigation/navRoutes';

/**
 * Mobile breadcrumb-style back navigation.
 * Shows "← Quant Lab" when viewing a tool under /lab/blotter, etc.
 * Hidden on index/landing pages and on desktop.
 */
export function MobileBreadcrumbBack() {
  const { pathname } = useLocation();

  // Find parent section whose path prefix matches
  const parentSection = NAV_SECTIONS.find(
    s => s.path !== '/' && s.subItems && pathname.startsWith(s.path + '/')
  );

  // Only show when on a child route (not the index)
  if (!parentSection) return null;

  return (
    <Link to={parentSection.path} className="mobile-breadcrumb-back" aria-label={`Back to ${parentSection.shortLabel}`}>
      <ChevronLeft size={16} />
      <span>{parentSection.shortLabel}</span>
    </Link>
  );
}
