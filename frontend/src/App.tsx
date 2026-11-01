import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ProfileProvider, useProfile } from './context/ProfileContext';
import { PortfolioScopeProvider } from './context/PortfolioScopeContext';
import { MobileNavProvider } from './context/MobileNavContext';
import { AppModalProvider } from './context/AppModalContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { SessionMonitorBanner } from './components/SessionMonitorBanner';
import { InvestmentProfileWizard } from './components/InvestmentProfileWizard';
import { NoInternetBanner } from './components/common/StateView';

import { Dashboard } from './pages/Dashboard';
import { Accounts } from './pages/Accounts';
import { Trading } from './pages/Trading';
import { Portfolio } from './pages/Portfolio';
import { AICommand } from './pages/AICommand';
import { Backtest } from './pages/Backtest';
import { RiskCenter } from './pages/RiskCenter';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import './index.css';

import { MobileTabBar } from './components/MobileTabBar';
import { QuickTradeDrawer } from './components/QuickTradeDrawer';
import { useState } from 'react';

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
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/trading" element={<Trading />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/risk" element={<RiskCenter />} />
            <Route path="/ai" element={<AICommand />} />
            <Route path="/backtest" element={<Backtest />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </div>
        <MobileTabBar onQuickTrade={() => setIsQuickTradeOpen(true)} />
      </div>
      <QuickTradeDrawer isOpen={isQuickTradeOpen} onClose={() => setIsQuickTradeOpen(false)} />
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
                <AppInner />
              </Router>
            </AppModalProvider>
          </MobileNavProvider>
        </PortfolioScopeProvider>
      </ProfileProvider>
    </ThemeProvider>
  );
}

export default App;
