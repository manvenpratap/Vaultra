import { Suspense } from 'react';
import { Outlet, useSearchParams, Navigate, useLocation } from 'react-router-dom';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { LoadingState } from '../components/common/StateView';

export function PortfolioLayout() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const legacyTab = searchParams.get('tab');
  if (legacyTab && location.pathname === '/portfolio') {
    const mapped = legacyTab === 'funds' ? 'mf' : legacyTab;
    return <Navigate to={`/portfolio/${mapped}`} replace />;
  }
  return (
    <div className="portfolio-page-shell">
      <ScopeIndicatorBanner />
      <Suspense fallback={<div style={{ padding: '48px 16px' }}><LoadingState title="Loading Portfolio Workspace…" compact /></div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
