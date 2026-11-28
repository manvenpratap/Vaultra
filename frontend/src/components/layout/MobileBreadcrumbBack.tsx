import { useLocation, Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { findNavMatch } from '../../navigation/navRoutes';

/**
 * Mobile breadcrumb-style back navigation.
 * Shows "← Research" when viewing a tool under /lab/blotter, or "← Portfolio" under /mf/schemes.
 * Hidden on index/landing pages and on desktop.
 */
export function MobileBreadcrumbBack() {
  const { pathname } = useLocation();
  const match = findNavMatch(pathname);
  const parentSection = match?.section;

  // Only show when on a child route (not the hub index)
  if (!parentSection || pathname === parentSection.path) return null;

  return (
    <Link to={parentSection.path} className="mobile-breadcrumb-back" aria-label={`Back to ${parentSection.shortLabel}`}>
      <ChevronLeft size={16} />
      <span>{parentSection.shortLabel}</span>
    </Link>
  );
}
