import { lazy, Suspense, useEffect, useState } from 'react';
import { hydratePreferencesFromBackend } from './utils/preferencesSync';
import { initGlobalTableSorting } from './utils/tableSort';
import { isAndroidBackendReady, isAndroidStandaloneMode, waitForNativeBackendReady } from './utils/api';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ProfileProvider, useProfile } from './context/ProfileContext';
import { PortfolioScopeProvider } from './context/PortfolioScopeContext';
import { MobileNavProvider } from './context/MobileNavContext';
import { AppModalProvider } from './context/AppModalContext';
import { CommandPaletteProvider, useCommandPalette } from './context/CommandPaletteContext';
import { QuickTradeProvider, useQuickTrade } from './context/QuickTradeContext';
import { GuideProvider } from './context/GuideContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { SessionMonitorBanner } from './components/layout/SessionMonitorBanner';
import { NoInternetBanner, LoadingState } from './components/common/StateView';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { DesignSpellsLayer } from './components/common/DesignSpellsLayer';
import './styles/designSpells.css';

const InvestmentProfileWizard = lazy(() =>
  import('./components/accounts/InvestmentProfileWizard').then(m => ({ default: m.InvestmentProfileWizard })),
);
const QuickTradeDrawer = lazy(() =>
  import('./components/trading/QuickTradeDrawer').then(m => ({ default: m.QuickTradeDrawer })),
);
const DevBreakUiToggle = import.meta.env.DEV
  ? lazy(() => import('./dev/BreakUiToggle').then(m => ({ default: m.BreakUiToggle })))
  : null;

// Layout components (thin wrappers, not lazy)
import { QuantLabLayout } from './layouts/QuantLabLayout';
import { PortfolioLayout } from './layouts/PortfolioLayout';
import { TradingLayout } from './layouts/TradingLayout';
import { VaultsLayout } from './layouts/VaultsLayout';

// Route-level code-splitting — each tool is a separate chunk
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));

// Portfolio routes
const PortfolioIndex = lazy(() => import('./pages/PortfolioIndex').then(m => ({ default: m.PortfolioIndex })));
const Portfolio = lazy(() => import('./pages/Portfolio').then(m => ({ default: m.Portfolio })));

// Trading routes (monolithic — same component for all dock tabs)
const Trading = lazy(() => import('./pages/Trading').then(m => ({ default: m.Trading })));

// Vaults routes
const VaultsIndex = lazy(() => import('./pages/VaultsIndex').then(m => ({ default: m.VaultsIndex })));

// Quant Lab routes
const QuantLabIndex = lazy(() => import('./pages/QuantLabIndex').then(m => ({ default: m.QuantLabIndex })));
const CockpitView = lazy(() => import('./pages/CockpitView').then(m => ({ default: m.CockpitView })));
const AlgoMarketplace = lazy(() => import('./components/research/AlgoMarketplace').then(m => ({ default: m.AlgoMarketplace })));
const SMCScanner = lazy(() => import('./components/research/SMCScanner').then(m => ({ default: m.SMCScanner })));
const OptionsMatrix = lazy(() => import('./components/research/OptionsMatrix').then(m => ({ default: m.OptionsMatrix })));
const Backtest = lazy(() => import('./pages/Backtest').then(m => ({ default: m.Backtest })));
const AICommand = lazy(() => import('./pages/AICommand').then(m => ({ default: m.AICommand })));
const MultibaggerResearchView = lazy(() => import('./components/research/MultibaggerResearchView').then(m => ({ default: m.MultibaggerResearchView })));
const MarketNewsFeed = lazy(() => import('./components/research/MarketNewsFeed').then(m => ({ default: m.MarketNewsFeed })));
const MarketMoodHub = lazy(() => import('./components/research/MarketMoodHub').then(m => ({ default: m.MarketMoodHub })));
const ArbitrageSpreadScanner = lazy(() => import('./components/research/ArbitrageSpreadScanner').then(m => ({ default: m.ArbitrageSpreadScanner })));
const AlphaScreeners = lazy(() => import('./components/research/AlphaScreeners').then(m => ({ default: m.AlphaScreeners })));
const OpportunityCombinator = lazy(() => import('./components/research/OpportunityCombinator').then(m => ({ default: m.OpportunityCombinator })));
const SectorRotationRRG = lazy(() => import('./components/research/SectorRotationRRG').then(m => ({ default: m.SectorRotationRRG })));
const BrokerChargesComparison = lazy(() => import('./components/research/BrokerChargesComparison').then(m => ({ default: m.BrokerChargesComparison })));
const EventCalendarWidget = lazy(() => import('./components/research/EventCalendarWidget').then(m => ({ default: m.EventCalendarWidget })));
const DerivativesHedgingConsole = lazy(() => import('./components/research/DerivativesHedgingConsole').then(m => ({ default: m.DerivativesHedgingConsole })));
const DerivativesStrategyBuilder = lazy(() => import('./components/research/DerivativesStrategyBuilder').then(m => ({ default: m.DerivativesStrategyBuilder })));
const GlobalTimezoneScanner = lazy(() => import('./components/research/GlobalTimezoneScanner').then(m => ({ default: m.GlobalTimezoneScanner })));
const StrategySecondBrainPanel = lazy(() => import('./components/research/StrategySecondBrainPanel').then(m => ({ default: m.StrategySecondBrainPanel })));

// Vaults tool routes
const Settings = lazy(() => import('./pages/Settings').then(m => ({ default: m.Settings })));
const RiskCenter = lazy(() => import('./pages/RiskCenter').then(m => ({ default: m.RiskCenter })));
const Accounts = lazy(() => import('./pages/Accounts').then(m => ({ default: m.Accounts })));
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })));

import './index.css';
import { MobileTabBar } from './components/layout/MobileTabBar';
import { MobileBreadcrumbBack } from './components/layout/MobileBreadcrumbBack';

const CommandPalette = lazy(() =>
  import('./components/layout/CommandPalette').then(m => ({ default: m.CommandPalette })),
);
const AICoPilotStrip = lazy(() =>
  import('./components/layout/AICoPilotStrip').then(m => ({ default: m.AICoPilotStrip })),
);

const ROUTE_SCROLL_POSITIONS = new Map<string, number>();

function AppInner() {
  const { showWizard, setProfile, setShowWizard } = useProfile();
  const { isOpen, params, openQuickTrade, closeQuickTrade } = useQuickTrade();
  const { isOpen: isPaletteOpen } = useCommandPalette();
  const [copilotEnabled, setCopilotEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('multitrader_show_copilot_strip') === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const navType = useNavigationType();

  useEffect(() => {
    const syncCopilot = () => {
      try {
        setCopilotEnabled(localStorage.getItem('multitrader_show_copilot_strip') === 'true');
      } catch {
        setCopilotEnabled(false);
      }
    };
    window.addEventListener('vaultra-copilot-strip-changed', syncCopilot);
    window.addEventListener('storage', syncCopilot);
    return () => {
      window.removeEventListener('vaultra-copilot-strip-changed', syncCopilot);
      window.removeEventListener('storage', syncCopilot);
    };
  }, []);

  const [showWarmupPill, setShowWarmupPill] = useState(false);

  useEffect(() => {
    if (!isAndroidStandaloneMode() || isAndroidBackendReady()) {
      return;
    }
    const showTimer = window.setTimeout(() => {
      if (!isAndroidBackendReady()) setShowWarmupPill(true);
    }, 600);
    const onReady = () => setShowWarmupPill(false);
    window.addEventListener('vaultra:backend-ready', onReady);
    void waitForNativeBackendReady().then((ok) => {
      if (ok) setShowWarmupPill(false);
    });
    return () => {
      window.clearTimeout(showTimer);
      window.removeEventListener('vaultra:backend-ready', onReady);
    };
  }, []);

  useEffect(() => {
    hydratePreferencesFromBackend();
    return initGlobalTableSorting();
  }, []);

  useEffect(() => {
    const scrollTarget = location.pathname;
    const main = document.querySelector('.main-content');
    const getTop = () => (main ? main.scrollTop : window.scrollY);
    const setTop = (top: number) => {
      if (main) main.scrollTo({ top, behavior: 'auto' });
      else window.scrollTo({ top, behavior: 'auto' });
    };

    if (location.pathname !== '/trading/audit_log') {
      if (navType === 'POP') {
        const saved = ROUTE_SCROLL_POSITIONS.get(scrollTarget) ?? 0;
        requestAnimationFrame(() => setTop(saved));
      } else {
        setTop(0);
      }
    }
    return () => {
      ROUTE_SCROLL_POSITIONS.set(scrollTarget, getTop());
    };
  }, [location.pathname, navType]);

  const isPopout = location.pathname.startsWith('/trading/popout/');

  if (isPopout) {
    return (
      <ErrorBoundary>
        <Suspense fallback={
          <div style={{ padding: '32px 20px' }}>
            <LoadingState compact title="Loading Pop-Out Panel" telemetrySteps={['Syncing terminal context…']} />
          </div>
        }>
          <Routes>
            <Route path="/trading/popout/:panelId" element={<Trading section="popout" />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <>
      {showWizard && (
        <Suspense fallback={null}>
          <InvestmentProfileWizard
            onComplete={(p) => setProfile(p)}
            onSkip={() => setShowWizard(false)}
          />
        </Suspense>
      )}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="app-layout">
        <Sidebar />
        <div id="main-content" className="main-content" tabIndex={-1}>
          {showWarmupPill && (
            <div
              role="status"
              aria-live="polite"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 500,
                background: 'rgba(16, 185, 129, 0.12)',
                borderBottom: '1px solid rgba(16, 185, 129, 0.25)',
                color: 'var(--text-primary, #e2e8f0)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#10b981',
                  flexShrink: 0,
                }}
              />
              <span>Starting on-device Python vault engine (first-time setup may take a moment)…</span>
            </div>
          )}
          <NoInternetBanner />
          <SessionMonitorBanner />
          <Header />
          <MobileBreadcrumbBack />
          <ErrorBoundary>
            <Suspense fallback={
              <div style={{ padding: '32px 20px' }}>
                <LoadingState
                  compact
                  title="Loading Terminal Module"
                  telemetrySteps={['Resolving route bundle…', 'Hydrating vault context…', 'Preparing live canvas…']}
                />
              </div>
            }>
              <Routes>
                {/* ── Dashboard (no sub-items) ── */}
                <Route path="/" element={<Dashboard />} />

                {/* ── Portfolio & Rebalancing ── */}
                <Route path="/portfolio" element={<PortfolioLayout />}>
                  <Route index element={<PortfolioIndex />} />
                  <Route path="rebalance" element={<Portfolio defaultTab="rebalance" />} />
                  <Route path="holdings" element={<Portfolio defaultTab="holdings" />} />
                  <Route path="positions" element={<Portfolio defaultTab="positions" />} />
                  <Route path="mf" element={<Navigate to="/mf/schemes" replace />} />
                  <Route path="sips" element={<Navigate to="/mf/sips" replace />} />
                  <Route path="analyzer" element={<Portfolio defaultTab="analyzer" analyzerSection="overview" />} />
                  <Route path="analyzer/allocation" element={<Portfolio defaultTab="analyzer" analyzerSection="allocation" />} />
                  <Route path="analyzer/vaults" element={<Portfolio defaultTab="analyzer" analyzerSection="vaults" />} />
                  <Route path="analyzer/sectors" element={<Portfolio defaultTab="analyzer" analyzerSection="sectors" />} />
                  <Route path="analyzer/holdings" element={<Portfolio defaultTab="analyzer" analyzerSection="holdings" />} />
                  <Route path="analyzer/sankey" element={<Portfolio defaultTab="analyzer" analyzerSection="sankey" />} />
                  <Route path="risk" element={<Navigate to="/vaults/risk" replace />} />
                  <Route path="arbitrage" element={<Navigate to="/lab/arbitrage" replace />} />
                  <Route path="auctions" element={<Portfolio defaultTab="auctions" />} />
                  <Route path="tax" element={<Navigate to="/vaults/accounting" replace />} />
                </Route>

                {/* ── Mutual Funds & SIP Engine ── */}
                <Route path="/mf">
                  <Route index element={<Navigate to="/mf/schemes" replace />} />
                  <Route path="schemes" element={<Portfolio defaultTab="mf" mfSection="schemes" />} />
                  <Route path="profiles" element={<Portfolio defaultTab="mf" mfSection="profiles" />} />
                  <Route path="overlap" element={<Portfolio defaultTab="mf" mfSection="overlap" />} />
                  <Route path="stocks" element={<Portfolio defaultTab="mf" mfSection="stocks" />} />
                  <Route path="allocation" element={<Portfolio defaultTab="mf" mfSection="allocation" />} />
                  <Route path="mcap" element={<Portfolio defaultTab="mf" mfSection="mcap" />} />
                  <Route path="factors" element={<Portfolio defaultTab="mf" mfSection="factors" />} />
                  <Route path="stress" element={<Portfolio defaultTab="mf" mfSection="stress" />} />
                  <Route path="observations" element={<Portfolio defaultTab="mf" mfSection="observations" />} />
                  <Route path="sips" element={<Portfolio defaultTab="sips" mfSection="sips" />} />
                  <Route path="dip-catcher" element={<Portfolio defaultTab="sips" mfSection="dip_catcher" />} />
                  <Route path="sweep" element={<Portfolio defaultTab="sips" mfSection="sweep" />} />
                  <Route path="swp" element={<Portfolio defaultTab="mf" mfSection="swp" />} />
                </Route>

                {/* ── Multi-Vault Order Flow ── */}
                <Route path="/trading" element={<TradingLayout />}>
                  <Route index element={<Trading section="terminal" />} />
                  <Route path="terminal" element={<Trading section="terminal" />} />
                  <Route path="popout/:panelId" element={<Trading section="popout" />} />
                  <Route path="order_form" element={<Trading section="order_form" />} />
                  <Route path="charts" element={<Trading section="charts" />} />
                  <Route path="trailing_stop" element={<Trading section="trailing_stop" />} />
                  <Route path="gtt" element={<Trading section="gtt" />} />
                  <Route path="market_depth" element={<Trading section="market_depth" />} />
                  <Route path="hedge" element={<Navigate to="/lab/hedge" replace />} />
                  <Route path="audit_log" element={<Trading section="audit_log" />} />
                </Route>

                {/* ── Risk Governance & Vaults ── */}
                <Route path="/vaults" element={<VaultsLayout />}>
                  <Route index element={<VaultsIndex />} />
                  <Route path="guardrails" element={<Settings mode="guardrails" embedded />} />
                  <Route path="risk" element={<RiskCenter embedded defaultSection="overview" />} />
                  <Route path="sectors" element={<RiskCenter embedded defaultSection="sectors" />} />
                  <Route path="stress" element={<RiskCenter embedded defaultSection="stress" />} />
                  <Route path="hedging" element={<Navigate to="/lab/hedge" replace />} />
                  <Route path="vaults" element={<Accounts embedded />} />
                  <Route path="accounting" element={<Reports embedded defaultTab="harvesting" />} />
                  <Route path="accounting/schedule112a" element={<Reports embedded defaultTab="schedule112a" />} />
                  <Route path="accounting/ais" element={<Reports embedded defaultTab="ais_reconciliation" />} />
                  <Route path="accounting/pnl" element={<Reports embedded defaultTab="pnl" />} />
                  <Route path="accounting/tradebook" element={<Reports embedded defaultTab="tradebook" />} />
                  <Route path="accounting/ledger" element={<Reports embedded defaultTab="ledger" />} />
                  <Route path="accounting/today" element={<Reports embedded defaultTab="today" />} />
                  <Route path="accounting/funds" element={<Reports embedded defaultTab="funds" />} />
                  <Route path="accounting/dividends" element={<Reports embedded defaultTab="dividends" />} />
                  <Route path="system" element={<Settings mode="system" embedded />} />
                  <Route path="diagnostics" element={<Settings mode="diagnostics" embedded />} />
                </Route>

                {/* ── Quant Lab & Alpha Engine ── */}
                <Route path="/lab" element={<QuantLabLayout />}>
                  <Route index element={<QuantLabIndex />} />
                  <Route path="algos" element={<AlgoMarketplace embedded initialSection="engine" />} />
                  <Route path="algos/allocation" element={<AlgoMarketplace embedded initialSection="allocation" />} />
                  <Route path="algos/strategies" element={<AlgoMarketplace embedded initialSection="strategies" />} />
                  <Route path="algos/correlation" element={<AlgoMarketplace embedded initialSection="correlation" />} />
                  <Route path="blotter" element={<AlgoMarketplace embedded initialSection="blotter" />} />
                  <Route path="smc" element={<SMCScanner />} />
                  <Route path="options" element={<OptionsMatrix />} />
                  <Route path="strategy-builder" element={<DerivativesStrategyBuilder />} />
                  <Route path="backtest" element={<Backtest embedded initialTab="overview" />} />
                  <Route path="backtest/replay" element={<Backtest embedded initialTab="replay" />} />
                  <Route path="backtest/monte-carlo" element={<Backtest embedded initialTab="monte_carlo" />} />
                  <Route path="backtest/walk-forward" element={<Backtest embedded initialTab="walk_forward" />} />
                  <Route path="backtest/robustness" element={<Backtest embedded initialTab="robustness" />} />
                  <Route path="backtest/validation" element={<Navigate to="/lab/backtest/monte-carlo" replace />} />
                  <Route path="backtest/optimize" element={<Backtest embedded initialTab="optimize" />} />
                  <Route path="backtest/compare" element={<Backtest embedded initialTab="compare" />} />
                  <Route path="backtest/trades" element={<Backtest embedded initialTab="trades" />} />
                  <Route path="backtest/monthly" element={<Backtest embedded initialTab="monthly" />} />
                  <Route path="signals" element={<AICommand />} />
                  <Route path="mood" element={<MarketMoodHub />} />
                  <Route path="multibagger" element={<MultibaggerResearchView />} />
                  <Route path="opportunities" element={<OpportunityCombinator />} />
                  <Route path="news" element={<MarketNewsFeed />} />
                  <Route path="timezone" element={<GlobalTimezoneScanner />} />
                  <Route path="brain" element={<StrategySecondBrainPanel />} />
                  <Route path="arbitrage" element={<ArbitrageSpreadScanner />} />
                  <Route path="vcp" element={<AlphaScreeners initialTab="vcp" />} />
                  <Route path="stockbee" element={<AlphaScreeners initialTab="stockbee" />} />
                  <Route path="pairs" element={<AlphaScreeners initialTab="pairs" />} />
                  <Route path="exhaustion" element={<AlphaScreeners initialTab="exhaustion" />} />
                  <Route path="rrg" element={<SectorRotationRRG />} />
                  <Route path="charges" element={<BrokerChargesComparison />} />
                  <Route path="calendar" element={<EventCalendarWidget />} />
                  <Route path="hedge" element={<DerivativesHedgingConsole />} />
                  <Route path="cockpit" element={<CockpitView />} />
                </Route>

                {/* ── Legacy Backward-Compatible Redirects ── */}
                <Route path="/accounts" element={<Navigate to="/vaults/vaults" replace />} />
                <Route path="/settings" element={<Navigate to="/vaults/guardrails" replace />} />
                <Route path="/backtest" element={<Navigate to="/lab/backtest" replace />} />
                <Route path="/ai" element={<Navigate to="/lab/signals" replace />} />
                <Route path="/risk" element={<Navigate to="/vaults/risk" replace />} />
                <Route path="/algos" element={<Navigate to="/lab/algos" replace />} />
                <Route path="/marketplace" element={<Navigate to="/lab/algos" replace />} />
                <Route path="/reports" element={<Navigate to="/vaults/accounting" replace />} />
                <Route path="/quant" element={<Navigate to="/lab" replace />} />

                {/* ── Wildcard Catch-All ── */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      <MobileTabBar onQuickTrade={() => openQuickTrade()} />
      {isOpen && (
        <Suspense fallback={null}>
          <QuickTradeDrawer
            isOpen={isOpen}
            onClose={closeQuickTrade}
            initialSymbol={params.symbol}
            initialTxType={params.initialTxType}
            initialPrice={params.initialPrice}
            initialQuantity={params.initialQuantity}
            initialAccount={params.targetAccount}
          />
        </Suspense>
      )}
      {isPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette onQuickTrade={() => openQuickTrade()} />
        </Suspense>
      )}
      {copilotEnabled && (
        <Suspense fallback={null}>
          <AICoPilotStrip />
        </Suspense>
      )}
      <DesignSpellsLayer />
      {import.meta.env.DEV && DevBreakUiToggle && typeof window !== 'undefined' && (
        new URLSearchParams(window.location.search).has('data') ||
        new URLSearchParams(window.location.search).has('breakui') ||
        Boolean(sessionStorage.getItem('vaultra_break_ui_mode'))
      ) && (
        <Suspense fallback={null}>
          <DevBreakUiToggle />
        </Suspense>
      )}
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
              <QuickTradeProvider>
                <Router>
                  <CommandPaletteProvider>
                    <GuideProvider>
                      <AppInner />
                    </GuideProvider>
                  </CommandPaletteProvider>
                </Router>
              </QuickTradeProvider>
            </AppModalProvider>
          </MobileNavProvider>
        </PortfolioScopeProvider>
      </ProfileProvider>
    </ThemeProvider>
  );
}

export default App;
