import { Suspense } from 'react';
import { Outlet, useSearchParams, Navigate, useLocation } from 'react-router-dom';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { LoadingState } from '../components/common/StateView';

export function VaultsLayout() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const legacyTab = searchParams.get('tab');
  if (legacyTab && location.pathname === '/vaults') return <Navigate to={`/vaults/${legacyTab}`} replace />;
  return (
    <div className="vaults-mgmt-page-shell">
      <ScopeIndicatorBanner />
      <Suspense fallback={<div style={{ padding: '48px 16px' }}><LoadingState title="Loading Governance Workspace…" compact /></div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
