import { Suspense } from 'react';
import { Outlet, useSearchParams, Navigate, useLocation } from 'react-router-dom';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { LoadingState } from '../components/common/StateView';

export function QuantLabLayout() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const legacyTab = searchParams.get('tab');
  const legacyMode = searchParams.get('mode');
  if (legacyTab && location.pathname === '/lab') return <Navigate to={`/lab/${legacyTab}`} replace />;
  if (legacyMode === 'cockpit' && location.pathname === '/lab') return <Navigate to="/lab/cockpit" replace />;
  return (
    <div className="quant-lab-page-shell">
      <ScopeIndicatorBanner />
      <Suspense fallback={<div style={{ padding: '48px 16px' }}><LoadingState title="Loading Quantitative Strategy Studio…" compact /></div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
