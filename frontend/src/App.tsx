import { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ProfileProvider, useProfile } from './context/ProfileContext';
import { PortfolioScopeProvider } from './context/PortfolioScopeContext';
import { MobileNavProvider } from './context/MobileNavContext';
import { AppModalProvider } from './context/AppModalContext';
import { CommandPaletteProvider } from './context/CommandPaletteContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { SessionMonitorBanner } from './components/SessionMonitorBanner';
import { InvestmentProfileWizard } from './components/InvestmentProfileWizard';
import { NoInternetBanner } from './components/common/StateView';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Route-level code-splitting to minimize initial bundle size
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Trading = lazy(() => import('./pages/Trading').then(m => ({ default: m.Trading })));
const Portfolio = lazy(() => import('./pages/Portfolio').then(m => ({ default: m.Portfolio })));
const RiskCenter = lazy(() => import('./pages/RiskCenter').then(m => ({ default: m.RiskCenter })));
const QuantLab = lazy(() => import('./pages/QuantLab').then(m => ({ default: m.QuantLab })));
const VaultsManagement = lazy(() => import('./pages/VaultsManagement').then(m => ({ default: m.VaultsManagement })));

import './index.css';
import { MobileTabBar } from './components/MobileTabBar';
import { QuickTradeDrawer } from './components/QuickTradeDrawer';
import { CommandPalette } from './components/CommandPalette';

function AppInner() {
  const { showWizard, setProfile, setShowWizard } = useProfile();
  const [isQuickTradeOpen, setIsQuickTradeOpen] = useState(false);

  return (
    <>
      {showWizard && (
        <InvestmentProfileWizard
          onComplete={(p) => setProfile(p)}
          onSkip={() => setShowWizard(false)}
        />
      )}
      <div className="app-layout">
        <Sidebar />
        <div className="main-content">
          <NoInternetBanner />
          <SessionMonitorBanner />
          <Header />
          <ErrorBoundary>
            <Suspense fallback={
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '320px', color: 'var(--text-muted)' }}>
                <span className="mono" style={{ fontSize: '12px', letterSpacing: '0.05em' }}>LOADING MODULE…</span>
              </div>
            }>
              <Routes>
                {/* ── 5 Consolidated Core Hubs ── */}
                <Route path="/" element={<Dashboard />} />
                <Route path="/portfolio" element={<Portfolio />} />
                <Route path="/trading" element={<Trading />} />
                <Route path="/lab" element={<QuantLab />} />
                <Route path="/vaults" element={<VaultsManagement />} />

                {/* ── Legacy Backward-Compatible Redirects ── */}
                <Route path="/accounts" element={<Navigate to="/vaults?tab=vaults" replace />} />
                <Route path="/settings" element={<Navigate to="/vaults?tab=guardrails" replace />} />
                <Route path="/reports" element={<Navigate to="/vaults?tab=tax" replace />} />
                <Route path="/backtest" element={<Navigate to="/lab?tab=backtest" replace />} />
                <Route path="/ai" element={<Navigate to="/lab?tab=signals" replace />} />
                <Route path="/risk" element={<RiskCenter />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
        <MobileTabBar onQuickTrade={() => setIsQuickTradeOpen(true)} />
      </div>
      <QuickTradeDrawer isOpen={isQuickTradeOpen} onClose={() => setIsQuickTradeOpen(false)} />
      <CommandPalette onQuickTrade={() => setIsQuickTradeOpen(true)} />
    </>
  );
}

function App() {
  return (
    <ThemeProvider>
      <ProfileProvider>
        <PortfolioScopeProvider>
          <MobileNavProvider>
            <AppModalProvider>
              <Router>
                <CommandPaletteProvider>
                  <AppInner />
                </CommandPaletteProvider>
              </Router>
            </AppModalProvider>
          </MobileNavProvider>
        </PortfolioScopeProvider>
      </ProfileProvider>
    </ThemeProvider>
  );
}

export default App;
