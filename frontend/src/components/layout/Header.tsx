import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Bell, 
  Zap, 
  Menu, 
  ChevronRight, 
  ChevronDown, 
  QrCode, 
  Activity, 
  ArrowUpRight, 
  Clock, 
  RefreshCw,
  BookOpen,
  X 
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';

const NotificationDrawer = lazy(() =>
  import('./NotificationDrawer').then(m => ({ default: m.NotificationDrawer })),
);
const MobileConnectModal = lazy(() =>
  import('../accounts/MobileConnectModal').then(m => ({ default: m.MobileConnectModal })),
);

function LiveIstClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        setNow(new Date());
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return <span>{now.toLocaleTimeString('en-IN', { hour12: false })} IST</span>;
}
import { getRouteWayfinding } from '../../navigation/navRoutes';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useMobileNav } from '../../context/MobileNavContext';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { useGuide } from '../../context/guideStore';
import { 
  fetchMarketRegime, 
  fetchInstitutionalFlow, 
  fetchMarketBreadth,
  fetchEventCalendar,
  fetchQuotes,
  MarketRegimeData, 
  InstitutionalFlowData,
  MarketBreadthData,
  EventCalendarReport
} from '../../utils/api';
import { Quote } from '../../types';
import './Header.css';

export function Header() {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isMarketOpen, setIsMarketOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(1);
  const [regime, setRegime] = useState<MarketRegimeData | null>(null);
  const [fiiFlow, setFiiFlow] = useState<InstitutionalFlowData | null>(null);
  const [breadth, setBreadth] = useState<MarketBreadthData | null>(null);
  const [calendar, setCalendar] = useState<EventCalendarReport | null>(null);
  const [indexQuotes, setIndexQuotes] = useState<Record<string, Quote>>({});
  const [isRefreshing, setIsRefreshing] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { scope, activeAccount, selectedAccountId } = usePortfolioScope();
  const { openSidebar } = useMobileNav();
  const { openQuickTrade } = useQuickTrade();
  const { openGuide } = useGuide();
  const marketPulseRef = useRef<HTMLDivElement>(null);

  // Close Market Pulse popover on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (marketPulseRef.current && !marketPulseRef.current.contains(e.target as Node)) {
        setIsMarketOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMarketOpen(false);
      }
    };
    if (isMarketOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMarketOpen]);

  // Load telemetry data on mount, on refresh, and once per minute
  const loadIntel = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    try {
      const [rData, fData, bData, cData, qData] = await Promise.all([
        fetchMarketRegime('^NSEI'),
        fetchInstitutionalFlow(),
        fetchMarketBreadth(forceRefresh),
        fetchEventCalendar(14),
        fetchQuotes(['NIFTY 50', 'NIFTY BANK', 'INDIA VIX']).catch(() => [])
      ]);
      setRegime(rData);
      setFiiFlow(fData);
      setBreadth(bData);
      setCalendar(cData);
      if (Array.isArray(qData)) {
        const qMap: Record<string, Quote> = {};
        for (const q of qData) {
          if (q.symbol) qMap[q.symbol.toUpperCase()] = q;
        }
        setIndexQuotes(qMap);
      }
    } catch (e) {
      // Fallback quiet
    } finally {
      if (forceRefresh) {
        setTimeout(() => setIsRefreshing(false), 300);
      }
    }
  };

  useEffect(() => {
    let mounted = true;
    loadIntel();
    const interval = setInterval(() => {
      if (mounted && (typeof document === 'undefined' || !document.hidden)) {
        loadIntel();
      }
    }, 60000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleRefreshIntel = (e: React.MouseEvent) => {
    e.stopPropagation();
    loadIntel(true);
  };

  const { hubLabel, shortLabel, subLabel, leafLabel } = getRouteWayfinding(
    location.pathname,
    searchParams.get('tab'),
    searchParams.get('tax_section')
  );
  const scopeLabel = scope === 'consolidated' ? 'Family' : (activeAccount?.label || selectedAccountId || 'Account');

  const getRegimeShortText = () => {
    if (!regime) return 'Markets';
    switch (regime.regime_state) {
      case 'CONFIRMED_UPTREND': return 'Uptrend';
      case 'UPTREND_UNDER_PRESSURE': return 'Pressure';
      case 'RALLY_ATTEMPT': return 'Rally';
      case 'MARKET_IN_CORRECTION': return 'Correction';
      default: return 'Markets';
    }
  };

  const hasExpiryShift = Boolean(calendar?.active_expiry_shifts && calendar.active_expiry_shifts.length > 0);

  return (
    <>
      <header className="header">
        {/* Dynamic Market Regime Horizon Aurora */}
        <div 
          className={`header-horizon-aurora ${regime ? `regime-${regime.regime_state.toLowerCase()}` : 'regime-default'}`} 
          title={regime ? `Market Regime: ${regime.posture_label} (${regime.d25_count} DD)` : 'Market Regime Horizon'}
          aria-hidden="true"
        />

        {/* Left Section: Mobile Menu + Calm Wayfinding Breadcrumb */}
        <div className="header-left">
          <button 
            type="button" 
            className="mobile-hamburger-btn spell-haptic" 
            onClick={openSidebar} 
            aria-label="Open Navigation Sidebar"
            title="Open Navigation Menu"
          >
            <Menu size={18} />
          </button>

          <div className="header-wayfinding">
            <h2 className="header-page-title">
              <span className="title-full">{hubLabel}</span>
              <span className="title-short">{shortLabel}</span>
            </h2>

            {subLabel && (
              <div className="header-breadcrumb-item">
                <ChevronRight size={13} className="header-breadcrumb-sep" aria-hidden="true" />
                <span className="header-subview-label" title={subLabel}>{subLabel}</span>
              </div>
            )}

            {leafLabel && (
              <div className="header-breadcrumb-item">
                <ChevronRight size={13} className="header-breadcrumb-sep" aria-hidden="true" />
                <span className="header-subview-label" title={leafLabel}>{leafLabel}</span>
              </div>
            )}

            <span className="header-scope-badge" title={`Active portfolio scope: ${scopeLabel}`}>
              {scopeLabel}
            </span>
          </div>
        </div>

        {/* Right Section: Streamlined Market Pulse + Utilities + Quick Trade */}
        <div className="header-right">
          {/* Consolidated Market Pulse Capsule & Popover */}
          {(regime || fiiFlow || breadth) && (
            <div className="header-pulse-wrap" ref={marketPulseRef}>
              <button
                type="button"
                className={`header-pulse-capsule ${isMarketOpen ? 'active' : ''} ${regime ? `regime-${regime.regime_state.toLowerCase()}` : ''} spell-haptic`}
                onClick={() => setIsMarketOpen(prev => !prev)}
                aria-haspopup="dialog"
                aria-expanded={isMarketOpen}
                title="Market Pulse: NIFTY Regime, FII Sentiment & Breadth (Click for details)"
              >
                <span className="pulse-indicator-dot" />
                <span className="pulse-market-label">NIFTY</span>
                <span className="pulse-status-text">{getRegimeShortText()}</span>
                {breadth && (
                  <span className="pulse-score-pill mono" title={`Market Breadth Health Score: ${breadth.breadth_health_score}/100`}>
                    {breadth.breadth_health_score}
                  </span>
                )}
                {hasExpiryShift && (
                  <span className="pulse-shift-warning" title="Active Holiday Expiry Shift" aria-hidden="true">
                    !
                  </span>
                )}
                <ChevronDown size={11} className={`pulse-chevron ${isMarketOpen ? 'open' : ''}`} />
              </button>

              {/* Flyout Popover for Deep Market Telemetry */}
              {isMarketOpen && (
                <div className="market-pulse-popover" role="dialog" aria-label="Market Intelligence Summary">
                  {/* Popover Header */}
                  <div className="pulse-popover-header">
                    <div className="pulse-popover-title-row">
                      <Activity size={14} className="pulse-title-icon" />
                      <span className="pulse-popover-title">Market Pulse &amp; Intelligence</span>
                    </div>
                    <div className="pulse-popover-header-right">
                      <div className="pulse-popover-clock mono">
                        <Clock size={12} />
                        <LiveIstClock />
                      </div>
                      <button
                        type="button"
                        className="pulse-refresh-btn"
                        onClick={handleRefreshIntel}
                        disabled={isRefreshing}
                        title="Refresh live market telemetry"
                        aria-label="Refresh market telemetry"
                      >
                        <RefreshCw size={12} className={isRefreshing ? 'spin-icon' : ''} />
                      </button>
                      <button
                        type="button"
                        className="pulse-close-btn"
                        onClick={() => setIsMarketOpen(false)}
                        aria-label="Close Market Pulse"
                        title="Close (Esc)"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Benchmark Indices Live Strip */}
                  <div className="pulse-indices-ribbon">
                    <div className="pulse-index-chip">
                      <span className="pulse-index-name">NIFTY 50</span>
                      <span className="pulse-index-price mono">
                        {regime?.current_price ? Number(regime.current_price).toLocaleString('en-IN') : '--'}
                      </span>
                      <span className={`pulse-index-chg mono ${(regime?.change_pct || 0) < 0 ? 'neg' : 'pos'}`}>
                        {regime?.change_pct !== undefined && regime?.change_pct !== null
                          ? `${regime.change_pct >= 0 ? '+' : ''}${Number(regime.change_pct).toFixed(2)}%`
                          : '--'}
                      </span>
                    </div>
                    <div className="pulse-index-chip">
                      <span className="pulse-index-name">BANK NIFTY</span>
                      <span className="pulse-index-price mono">
                        {indexQuotes['NIFTY BANK']?.ltp ? Number(indexQuotes['NIFTY BANK'].ltp).toLocaleString('en-IN') : '--'}
                      </span>
                      <span className={`pulse-index-chg mono ${(indexQuotes['NIFTY BANK']?.change || 0) < 0 ? 'neg' : 'pos'}`}>
                        {indexQuotes['NIFTY BANK']?.change !== undefined && indexQuotes['NIFTY BANK']?.change !== null
                          ? `${indexQuotes['NIFTY BANK'].change >= 0 ? '+' : ''}${Number(indexQuotes['NIFTY BANK'].change).toFixed(2)}%`
                          : '--'}
                      </span>
                    </div>
                    <div className="pulse-index-chip">
                      <span className="pulse-index-name">INDIA VIX</span>
                      <span className="pulse-index-price mono">
                        {indexQuotes['INDIA VIX']?.ltp ? Number(indexQuotes['INDIA VIX'].ltp).toFixed(2) : '--'}
                      </span>
                      {(() => {
                        const vix = indexQuotes['INDIA VIX']?.ltp ? Number(indexQuotes['INDIA VIX'].ltp) : 0;
                        if (vix <= 0) return <span className="pulse-index-tag">--</span>;
                        if (vix < 15) return <span className="pulse-index-tag calm">Calm</span>;
                        if (vix < 22) return <span className="pulse-index-tag">Moderate</span>;
                        return <span className="pulse-index-tag" style={{ color: 'var(--loss-red)' }}>Elevated</span>;
                      })()}
                    </div>
                  </div>

                  {/* 2x2 Bento Intelligence Grid */}
                  <div className="pulse-popover-grid">
                    {/* 1. Market Regime Card */}
                    <div className="pulse-card">
                      <div className="pulse-card-header">
                        <span className="pulse-card-title">NIFTY Regime</span>
                        {regime && (
                          <span className={`pulse-badge regime-${regime.regime_state.toLowerCase()}`}>
                            {getRegimeShortText()}
                          </span>
                        )}
                      </div>
                      {regime ? (
                        <div className="pulse-card-body">
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">Distribution Days:</span>
                            <span className="pulse-metric-val mono">{regime.d25_count} / 25 Days</span>
                          </div>
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">Exposure Cap:</span>
                            <span className="pulse-metric-val mono">{regime.exposure_ceiling_pct}%</span>
                          </div>
                          <div className="pulse-progress-track" title={`Equity Exposure Ceiling: ${regime.exposure_ceiling_pct}%`}>
                            <div 
                              className={`pulse-progress-fill ${regime.exposure_ceiling_pct >= 80 ? 'fill-green' : regime.exposure_ceiling_pct >= 50 ? 'fill-amber' : 'fill-red'}`} 
                              style={{ transform: `scaleX(${Math.min(1, Math.max(0, regime.exposure_ceiling_pct / 100))})` }} 
                            />
                          </div>
                          <p className="pulse-card-subtext">{regime.posture_label}</p>
                          <button 
                            type="button" 
                            className="pulse-link-btn"
                            onClick={() => {
                              setIsMarketOpen(false);
                              navigate('/lab/signals');
                            }}
                          >
                            <span>Market Signals</span>
                            <ArrowUpRight size={12} />
                          </button>
                        </div>
                      ) : (
                        <p className="pulse-card-subtext">Awaiting market telemetry…</p>
                      )}
                    </div>

                    {/* 2. Institutional Flow Card */}
                    <div className="pulse-card">
                      <div className="pulse-card-header">
                        <span className="pulse-card-title">FII Flow</span>
                        {fiiFlow && (
                          <span className={`pulse-badge sentiment-${fiiFlow.sentiment_category.toLowerCase()}`}>
                            {fiiFlow.sentiment_category}
                          </span>
                        )}
                      </div>
                      {fiiFlow ? (
                        <div className="pulse-card-body">
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">Futures Long:</span>
                            <span className="pulse-metric-val mono">{fiiFlow.fii_long_ratio_pct}%</span>
                          </div>
                          <div className="pulse-progress-track" title={`FII Index Futures Long Ratio: ${fiiFlow.fii_long_ratio_pct}%`}>
                            <div 
                              className={`pulse-progress-fill ${fiiFlow.fii_long_ratio_pct >= 55 ? 'fill-green' : fiiFlow.fii_long_ratio_pct >= 40 ? 'fill-amber' : 'fill-red'}`} 
                              style={{ transform: `scaleX(${Math.min(1, Math.max(0, fiiFlow.fii_long_ratio_pct / 100))})` }} 
                            />
                          </div>
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">5D Net Cash:</span>
                            <span className="pulse-metric-val mono" style={{ color: fiiFlow.fii_cash_5d_net_cr >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                              {fiiFlow.fii_cash_5d_net_cr >= 0 ? '+' : '-'}₹{Math.abs(fiiFlow.fii_cash_5d_net_cr).toLocaleString('en-IN')} Cr
                            </span>
                          </div>
                          <p className="pulse-card-subtext">
                            {fiiFlow.smart_money_bias === 'ACCUMULATION' 
                              ? 'Institutional Accumulation' 
                              : fiiFlow.smart_money_bias === 'DISTRIBUTION'
                              ? 'Institutional Distribution'
                              : (fiiFlow.smart_money_bias || fiiFlow.summary_text)}
                          </p>
                          <button 
                            type="button" 
                            className="pulse-link-btn"
                            onClick={() => {
                              setIsMarketOpen(false);
                              navigate('/lab/options');
                            }}
                          >
                            <span>Options Matrix</span>
                            <ArrowUpRight size={12} />
                          </button>
                        </div>
                      ) : (
                        <p className="pulse-card-subtext">Awaiting FII flow data…</p>
                      )}
                    </div>

                    {/* 3. Market Breadth Card */}
                    <div className="pulse-card">
                      <div className="pulse-card-header">
                        <span className="pulse-card-title">Market Breadth</span>
                        {breadth && (
                          <span className={`pulse-badge ${breadth.breadth_health_score >= 60 ? 'pulse-badge-green' : breadth.breadth_health_score >= 40 ? 'pulse-badge-amber' : 'pulse-badge-red'}`}>
                            {breadth.breadth_health_score}/100
                          </span>
                        )}
                      </div>
                      {breadth ? (
                        <div className="pulse-card-body">
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">&gt; 50 DMA:</span>
                            <span className="pulse-metric-val mono">{breadth.pct_above_50dma}%</span>
                          </div>
                          <div className="pulse-progress-track" title={`Stocks Above 50 DMA: ${breadth.pct_above_50dma}%`}>
                            <div 
                              className={`pulse-progress-fill ${breadth.pct_above_50dma >= 60 ? 'fill-green' : breadth.pct_above_50dma >= 40 ? 'fill-amber' : 'fill-red'}`} 
                              style={{ transform: `scaleX(${Math.min(1, Math.max(0, breadth.pct_above_50dma / 100))})` }} 
                            />
                          </div>
                          <div className="pulse-metric-row">
                            <span className="pulse-metric-name">&gt; 200 DMA:</span>
                            <span className="pulse-metric-val mono">{breadth.pct_above_200dma}%</span>
                          </div>
                          <div className="pulse-progress-track" title={`Stocks Above 200 DMA: ${breadth.pct_above_200dma}%`}>
                            <div 
                              className={`pulse-progress-fill ${breadth.pct_above_200dma >= 60 ? 'fill-green' : breadth.pct_above_200dma >= 40 ? 'fill-amber' : 'fill-red'}`} 
                              style={{ transform: `scaleX(${Math.min(1, Math.max(0, breadth.pct_above_200dma / 100))})` }} 
                            />
                          </div>
                          <p className="pulse-card-subtext">
                            {breadth.breadth_health_score >= 60 ? 'Broad participation across NSE indices.' : 'Selective breadth; caution recommended.'}
                          </p>
                          <button 
                            type="button" 
                            className="pulse-link-btn"
                            onClick={() => {
                              setIsMarketOpen(false);
                              navigate('/lab/rrg');
                            }}
                          >
                            <span>Open RRG Screener</span>
                            <ArrowUpRight size={12} />
                          </button>
                        </div>
                      ) : (
                        <p className="pulse-card-subtext">Awaiting breadth metrics…</p>
                      )}
                    </div>

                    {/* 4. Holiday Expiry Calendar Card */}
                    <div className="pulse-card">
                      <div className="pulse-card-header">
                        <span className="pulse-card-title">Expiry Schedule</span>
                        {hasExpiryShift ? (
                          <span className="pulse-badge pulse-badge-amber">Shift Active</span>
                        ) : (
                          <span className="pulse-badge pulse-badge-subtle">Normal</span>
                        )}
                      </div>
                      <div className="pulse-card-body">
                        {hasExpiryShift && calendar?.active_expiry_shifts && calendar.active_expiry_shifts.length > 0 ? (
                          <>
                            <div className="pulse-metric-row">
                              <span className="pulse-metric-name">Affected F&amp;O:</span>
                              <span className="pulse-metric-val mono">{calendar.active_expiry_shifts[0].affected_index.split(' ')[0]}</span>
                            </div>
                            <div className="pulse-metric-row">
                              <span className="pulse-metric-name">Shifted Expiry:</span>
                              <span className="pulse-metric-val mono" style={{ color: 'var(--accent-amber, #f59e0b)' }}>
                                {(() => {
                                  try {
                                    const d = new Date(calendar.active_expiry_shifts[0].shifted_to_date);
                                    if (!isNaN(d.getTime())) {
                                      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                                    }
                                  } catch {}
                                  return calendar.active_expiry_shifts[0].shifted_to_date.slice(5);
                                })()} (Early)
                              </span>
                            </div>
                            <p className="pulse-card-subtext">Pre-closure 1 session early due to holiday.</p>
                          </>
                        ) : (
                          <>
                            <div className="pulse-metric-row">
                              <span className="pulse-metric-name">Weekly Index:</span>
                              <span className="pulse-metric-val mono">NIFTY &amp; BANKNIFTY</span>
                            </div>
                            <div className="pulse-metric-row">
                              <span className="pulse-metric-name">Cycle Status:</span>
                              <span className="pulse-metric-val mono" style={{ color: 'var(--profit-green, #30d158)' }}>On Schedule</span>
                            </div>
                            <p className="pulse-card-subtext">Regular contract expiry schedule active.</p>
                          </>
                        )}
                        <button 
                          type="button" 
                          className="pulse-link-btn"
                          onClick={() => {
                            setIsMarketOpen(false);
                            navigate('/lab/calendar');
                          }}
                        >
                          <span>Event Calendar</span>
                          <ArrowUpRight size={12} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Popover Footer Shortcut */}
                  <div className="pulse-popover-footer">
                    <button 
                      type="button" 
                      className="pulse-footer-btn"
                      onClick={() => {
                        setIsMarketOpen(false);
                        navigate('/lab');
                      }}
                    >
                      <span>Explore Full Quant Intelligence Lab</span>
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Subtle Hairline Divider */}
          <div className="header-divider" aria-hidden="true" />

          {/* Curated Utility Actions: Guide + Mobile QR + Notifications */}
          <div className="header-utility-cluster">
            {/* Page & Section Documentation Guide (Diagrams, Math & Examples) */}
            <button
              type="button"
              className="header-guide-btn spell-haptic"
              onClick={() => openGuide()}
              title="Open detailed guide for this screen (diagrams, formulas & worked examples)"
              data-tooltip="Detailed Guide (Diagrams, Formulas & Examples)"
              aria-label="Open Page Guide"
            >
              <BookOpen size={14} />
              <span className="header-guide-label">Guide</span>
            </button>

            {/* Mobile Safari QR Connect Icon Button */}
            <button 
              type="button"
              className="icon-btn header-utility-btn spell-haptic" 
              title="Scan QR Code to open on iPhone Safari" 
              aria-label="Connect Mobile Safari"
              onClick={() => setIsMobileModalOpen(true)}
            >
              <QrCode size={15} />
            </button>

            {/* Notification Bell */}
            <button 
              type="button"
              className="icon-btn header-utility-btn header-notif-btn spell-haptic" 
              title={unreadCount > 0 ? `${unreadCount} unread system notifications` : "System Notifications"} 
              aria-label="System Notifications"
              onClick={() => setIsNotifOpen(prev => !prev)}
            >
              <Bell size={15} />
              {unreadCount > 0 && <span className="badge-dot" />}
            </button>
          </div>

          {/* Primary Quick Trade CTA (desktop web only; mobile uses bottom tab bar) */}
          {!Capacitor.isNativePlatform() && (
            <button 
              type="button"
              className="btn-primary flex-btn header-quicktrade-btn spell-shimmer-btn spell-haptic" 
              onClick={() => openQuickTrade()}
              title="Open Quick Trade Execution Drawer"
            >
              <Zap size={14} />
              <span className="quicktrade-text">Quick Trade</span>
            </button>
          )}
        </div>
      </header>

      {/* Notification Drawer */}
      {isNotifOpen && (
        <Suspense fallback={null}>
          <NotificationDrawer 
            isOpen={isNotifOpen} 
            onClose={() => setIsNotifOpen(false)} 
            onUnreadCountChange={setUnreadCount}
          />
        </Suspense>
      )}

      {/* Mobile Connect QR Modal */}
      {isMobileModalOpen && (
        <Suspense fallback={null}>
          <MobileConnectModal
            isOpen={isMobileModalOpen}
            onClose={() => setIsMobileModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
