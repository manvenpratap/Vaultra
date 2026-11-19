import { Suspense } from 'react';
import { Outlet, useSearchParams, Navigate, useLocation } from 'react-router-dom';
import { LoadingState } from '../components/common/StateView';

export function TradingLayout() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const legacyTab = searchParams.get('tab');
  if (legacyTab && location.pathname === '/trading') return <Navigate to={`/trading/${legacyTab}`} replace />;
  return (
    <Suspense fallback={<div style={{ padding: '48px 16px' }}><LoadingState title="Loading Execution Terminal…" compact /></div>}>
      <Outlet />
    </Suspense>
  );
}
