import { useState, useEffect } from 'react';
import { useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Bell, 
  Zap, 
  Menu,
  ChevronRight,
  QrCode,
  AlertTriangle
} from 'lucide-react';
import { NotificationDrawer } from './NotificationDrawer';
import { MobileConnectModal } from './MobileConnectModal';
import { HeaderThemeDropdown } from './HeaderThemeDropdown';
import { getRouteWayfinding } from '../navigation/navRoutes';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useMobileNav } from '../context/MobileNavContext';
import { useQuickTrade } from '../context/QuickTradeContext';
import { 
  fetchMarketRegime, 
  fetchInstitutionalFlow, 
  fetchMarketBreadth,
  fetchEventCalendar,
  MarketRegimeData, 
  InstitutionalFlowData,
  MarketBreadthData,
  EventCalendarReport
} from '../utils/api';
import './Header.css';

function LiveClock() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="clock mono">
      {time.toLocaleTimeString('en-IN', { hour12: false })} <span style={{ fontSize: '11px', opacity: 0.8 }}>IST</span>
    </div>
  );
}

export function Header() {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(1);
  const [regime, setRegime] = useState<MarketRegimeData | null>(null);
  const [fiiFlow, setFiiFlow] = useState<InstitutionalFlowData | null>(null);
  const [breadth, setBreadth] = useState<MarketBreadthData | null>(null);
  const [calendar, setCalendar] = useState<EventCalendarReport | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { scope, activeAccount, selectedAccountId } = usePortfolioScope();
  const { openSidebar } = useMobileNav();
  const { openQuickTrade } = useQuickTrade();

  useEffect(() => {
    let mounted = true;
    const loadIntel = async () => {
      try {
        const [rData, fData, bData, cData] = await Promise.all([
          fetchMarketRegime('^NSEI'),
          fetchInstitutionalFlow(),
          fetchMarketBreadth(),
          fetchEventCalendar(14)
        ]);
        if (mounted) {
          setRegime(rData);
          setFiiFlow(fData);
          setBreadth(bData);
          setCalendar(cData);
        }
      } catch (e) {
        // Fallback quiet
      }
    };
    loadIntel();
    const interval = setInterval(loadIntel, 60000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const { hubLabel, shortLabel, subLabel } = getRouteWayfinding(
    location.pathname,
    searchParams.get('tab'),
    searchParams.get('tax_section')
  );
  const scopeLabel = scope === 'consolidated' ? 'Family' : (activeAccount?.label || selectedAccountId || 'Vault');

  return (
    <>
      <header className="header">
        {/* Left Section: Mobile Menu + Hub Title + Active Sub-View & Scope Wayfinding */}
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
          <h2 className="header-page-title">
            <span className="title-full">{subLabel ? (shortLabel || hubLabel) : hubLabel}</span>
            <span className="title-short">{shortLabel}</span>
          </h2>
          {subLabel && (
            <span className="header-subview-pill" title={subLabel}>
              <ChevronRight size={12} aria-hidden="true" />
              <span>{subLabel}</span>
            </span>
          )}
          <span className="header-scope-pill" title={`Active scope: ${scopeLabel}`}>
            {scopeLabel}
          </span>
        </div>

        {/* Right Section: Curated Controls & Actions (Telemetry moved to Sidebar bottom station) */}
        <div className="header-right">
          {/* Market Regime Pill */}
          {regime && (
            <div 
              className={`header-regime-pill regime-${regime.regime_state.toLowerCase()} spell-haptic`}
              title={`${regime.posture_label} • Exposure Ceiling: ${regime.exposure_ceiling_pct}%`}
            >
              <span className="regime-dot" />
              <span className="regime-text">
                NIFTY: {regime.regime_state === 'CONFIRMED_UPTREND' ? 'UPTREND' : regime.regime_state === 'UPTREND_UNDER_PRESSURE' ? 'PRESSURE' : regime.regime_state === 'RALLY_ATTEMPT' ? 'RALLY' : 'CORRECTION'} 
                <span className="regime-sub"> ({regime.d25_count} DD)</span>
              </span>
            </div>
          )}

          {/* FII Sentiment Pill */}
          {fiiFlow && (
            <div 
              className={`header-fii-pill sentiment-${fiiFlow.sentiment_category.toLowerCase()} spell-haptic`}
              title={`${fiiFlow.summary_text} • 5D Net: ₹${fiiFlow.fii_cash_5d_net_cr >= 0 ? '+' : ''}${fiiFlow.fii_cash_5d_net_cr.toLocaleString()} Cr`}
            >
              <span className="fii-label">FII:</span>
              <span className="fii-value mono">{fiiFlow.fii_long_ratio_pct}% L</span>
            </div>
          )}

          {/* Market Breadth Pill */}
          {breadth && (
            <div 
              className="header-breadth-pill spell-haptic"
              title={`Breadth: ${breadth.breadth_health_score}/100 • ${breadth.status} • ${breadth.pct_above_50dma}% > 50 DMA`}
              onClick={() => navigate('/quant?tab=rrg')}
              style={{ cursor: 'pointer' }}
            >
              <span className="breadth-label">BREADTH:</span>
              <span className="breadth-value mono" style={{ color: breadth.breadth_health_score >= 60 ? '#10b981' : '#f59e0b' }}>
                {breadth.breadth_health_score}
              </span>
            </div>
          )}

          {/* Active Holiday Expiry Shift Pill */}
          {calendar && calendar.active_expiry_shifts && calendar.active_expiry_shifts.length > 0 && (
            <div 
              className="header-expiry-pill spell-haptic"
              title={calendar.active_expiry_shifts.map(s => s.warning).join(' | ')}
              onClick={() => navigate('/quant?tab=calendar')}
              style={{ cursor: 'pointer' }}
            >
              <AlertTriangle size={12} className="text-amber" />
              <span className="expiry-label">SHIFT:</span>
              <span className="expiry-value mono text-amber">
                {calendar.active_expiry_shifts[0].affected_index.split(' ')[0]} ➔ {calendar.active_expiry_shifts[0].shifted_to_date.slice(5)}
              </span>
            </div>
          )}

          {/* Live Clock */}
          <LiveClock />

          {/* Architectural Design System & Theme Engine */}
          <HeaderThemeDropdown />

          {/* Mobile Safari QR Connect Button */}
          <button 
            type="button"
            className="header-mobile-qr-btn spell-haptic" 
            title="Scan QR Code to open on iPhone Safari" 
            aria-label="Connect Mobile Safari"
            onClick={() => setIsMobileModalOpen(true)}
          >
            <QrCode size={15} />
            <span className="mobile-qr-label">Mobile</span>
          </button>

          {/* Notification Icon */}
          <button 
            type="button"
            className="icon-btn header-notif-btn spell-haptic" 
            title={unreadCount > 0 ? `${unreadCount} unread system notifications` : "System Notifications"} 
            aria-label="System Notifications"
            onClick={() => setIsNotifOpen(prev => !prev)}
          >
            <Bell size={16} />
            {unreadCount > 0 && <span className="badge-dot"></span>}
          </button>

          {/* Quick Trade CTA */}
          <button className="btn-primary flex-btn header-quicktrade-btn spell-shimmer-btn spell-haptic" onClick={() => openQuickTrade()}>
            <Zap size={14} />
            <span>Quick Trade</span>
          </button>
        </div>
      </header>

      {/* Notification Drawer */}
      <NotificationDrawer 
        isOpen={isNotifOpen} 
        onClose={() => setIsNotifOpen(false)} 
        onUnreadCountChange={setUnreadCount}
      />

      {/* Mobile Connect QR Modal */}
      <MobileConnectModal
        isOpen={isMobileModalOpen}
        onClose={() => setIsMobileModalOpen(false)}
      />
    </>
  );
}
