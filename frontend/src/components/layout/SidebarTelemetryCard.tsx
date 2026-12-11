import { lazy, Suspense, useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  RefreshCw, 
  PlayCircle, 
  PauseCircle 
} from 'lucide-react';
import { fetchPollingStatus, togglePolling, fetchSessionHealth, fetchBackfillStatus } from '../../utils/api';
import { useLiveMTM } from '../../hooks/useLiveMTM';
import { formatCurrency } from '../../utils/formatters';
import './SidebarTelemetryCard.css';

const SystemDiagnosticsModal = lazy(() =>
  import('../accounts/SystemDiagnosticsModal').then(m => ({ default: m.SystemDiagnosticsModal })),
);

interface SidebarTelemetryCardProps {
  isCollapsed?: boolean;
}

export function SidebarTelemetryCard({ isCollapsed = false }: SidebarTelemetryCardProps) {
  const [isDiagOpen, setIsDiagOpen] = useState<boolean>(false);
  const [isBannerMinimized, setIsBannerMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vaultra_session_banner_minimized') === 'true';
    } catch {
      return false;
    }
  });
  const [pollingMode, setPollingMode] = useState<string>('AUTO');
  const [isPollingActive, setIsPollingActive] = useState<boolean>(false);
  const [sessionHealth, setSessionHealth] = useState<{ 
    total_accounts: number; 
    active_sessions: number; 
    has_lost_session: boolean; 
    lost_sessions_count: number 
  } | null>(null);
  const [backfillProgress, setBackfillProgress] = useState<{
    daily_symbols: number;
    target_symbols: number;
    sync_in_progress: boolean;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const pollBackfill = () => {
      fetchBackfillStatus()
        .then(res => {
          if (!mounted || !res) return;
          setBackfillProgress(res);
          if (res.sync_in_progress) {
            timer = setTimeout(pollBackfill, 10000);
          }
        })
        .catch(() => {});
    };
    pollBackfill();
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const { liveMTM, isConnected: isWsConnected } = useLiveMTM();

  useEffect(() => {
    fetchPollingStatus().then(res => {
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    }).catch(err => console.warn('[SidebarTelemetry] Polling status notice:', err?.message || err));
  }, []);

  useEffect(() => {
    let mounted = true;
    const checkSessions = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchSessionHealth().then(data => {
        if (mounted) setSessionHealth(data);
      }).catch(err => console.warn('[SidebarTelemetry] Session health notice:', err?.message || err));
    };
    checkSessions();
    const interval = setInterval(checkSessions, 20000);
    const onMinEvent = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') setIsBannerMinimized(custom.detail);
    };
    window.addEventListener('vaultra:session-banner-minimized', onMinEvent);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('vaultra:session-banner-minimized', onMinEvent);
    };
  }, []);

  const handleRestoreSessionBanner = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsBannerMinimized(false);
    try {
      localStorage.setItem('vaultra_session_banner_minimized', 'false');
    } catch {}
    window.dispatchEvent(new CustomEvent('vaultra:session-banner-minimized', { detail: false }));
  };

  const handleTogglePolling = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const prevMode = pollingMode;
    const prevActive = isPollingActive;
    let nextMode: 'AUTO' | 'FORCE_ON' | 'PAUSED' = 'AUTO';
    if (pollingMode === 'AUTO') nextMode = 'FORCE_ON';
    else if (pollingMode === 'FORCE_ON') nextMode = 'PAUSED';
    else nextMode = 'AUTO';

    // Optimistic state update for instant toggle feedback
    setPollingMode(nextMode);
    if (nextMode === 'PAUSED') setIsPollingActive(false);
    else if (nextMode === 'FORCE_ON') setIsPollingActive(true);

    try {
      const res = await togglePolling(nextMode);
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    } catch (err) {
      setPollingMode(prevMode);
      setIsPollingActive(prevActive);
      console.warn('[SidebarTelemetry] Toggle polling notice:', err);
    }
  };

  const formatShortVal = (val: number | undefined | null) => {
    if (typeof val !== 'number' || isNaN(val)) return '--';
    if (Math.abs(val) >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)}Cr`;
    }
    if (Math.abs(val) >= 100000) {
      return `₹${(val / 100000).toFixed(2)}L`;
    }
    return formatCurrency(val);
  };

  // ── Collapsed Micro-Telemetry View ──
  if (isCollapsed) {
    return (
      <>
        <div
          className="sidebar-telemetry-collapsed"
          role="button"
          tabIndex={0}
          onClick={() => setIsDiagOpen(true)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsDiagOpen(true); } }}
          title="Click to open System Health & Connectivity Diagnostics"
          style={{ cursor: 'pointer' }}
        >
          <div
            className="collapsed-stat-item"
            title={isWsConnected ? "NSE / BSE Live Feed Online" : "Feed Offline"}
          >
            <div className={`telemetry-pulse-dot ${isWsConnected ? '' : 'offline'}`} />
          </div>

          <div
            className="collapsed-stat-item"
            title="Local Vault Encryption Active"
          >
            <ShieldCheck size={14} color="var(--accent-lime, #a3e635)" />
          </div>

          {sessionHealth && (
            <div
              className="collapsed-stat-item"
              role={sessionHealth.has_lost_session && isBannerMinimized ? 'button' : undefined}
              onClick={sessionHealth.has_lost_session && isBannerMinimized ? handleRestoreSessionBanner : undefined}
              title={sessionHealth.has_lost_session
                ? `${sessionHealth.lost_sessions_count} Broker Session Lost!${isBannerMinimized ? ' Click to expand alert.' : ''}`
                : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts} Broker Sessions Connected`}
            >
              <span style={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                color: sessionHealth.has_lost_session ? 'var(--loss-red, #ef4444)' : 'var(--profit-green, #10b981)'
              }}>
                {sessionHealth.has_lost_session ? `!${sessionHealth.lost_sessions_count}` : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts}`}
              </span>
            </div>
          )}

          <button
            className="telemetry-poll-btn"
            onClick={handleTogglePolling}
            title={`Master Polling Mode: ${pollingMode} (${isPollingActive ? 'Active' : 'Idle'}). Click to toggle.`}
            style={{ padding: '4px', border: 'none', background: 'transparent' }}
          >
            {pollingMode === 'AUTO' && <RefreshCw size={13} className="spin-slow" color="var(--accent-cyan, #00f5d4)" />}
            {pollingMode === 'FORCE_ON' && <PlayCircle size={13} color="var(--profit-green, #10b981)" />}
            {pollingMode === 'PAUSED' && <PauseCircle size={13} color="var(--accent-amber, #f59e0b)" />}
          </button>
        </div>
        {isDiagOpen && (
          <Suspense fallback={null}>
            <SystemDiagnosticsModal
              isOpen={isDiagOpen}
              onClose={() => setIsDiagOpen(false)}
              isWsConnected={isWsConnected}
            />
          </Suspense>
        )}
      </>
    );
  }

  // ── Expanded Telemetry Station Card ──
  return (
    <>
      <div
        className="sidebar-telemetry-card"
        role="button"
        tabIndex={0}
        onClick={() => setIsDiagOpen(true)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsDiagOpen(true); } }}
        title="Click to open full System Health & Connectivity Diagnostics"
      >
      {/* Radiant Top Luminous Hairline */}
      <div className="telemetry-top-glow" />

      {/* Top Header Row */}
      <div className="telemetry-header-row">
        <div className="telemetry-online-tag" title="Sub-second NSE / BSE Webhook Gateway Feed">
          <span className="telemetry-pulse-cluster">
            <span className={`telemetry-pulse-dot ${isWsConnected ? '' : 'offline'}`} />
            <span className={`telemetry-pulse-ring ${isWsConnected ? '' : 'offline'}`} />
          </span>
          <span className="telemetry-online-title">
            {isWsConnected ? 'Vaultra Online' : 'Vaultra Offline'}
          </span>
        </div>

        <div className="telemetry-header-actions">
          <div 
            className="telemetry-shield-badge" 
            title="Local Vault Encryption Active (Argon2id + AES-256-GCM)"
            aria-label="Encrypted"
          >
            <ShieldCheck size={11} className="telemetry-shield-svg" />
          </div>

          <button 
            type="button"
            className={`telemetry-mode-pill mode-${pollingMode.toLowerCase()}`}
            onClick={handleTogglePolling}
            title={`Gateway Polling Mode: ${pollingMode} (${isPollingActive ? 'Active' : 'Idle'}). Click to toggle.`}
          >
            {pollingMode === 'AUTO' && <RefreshCw size={10} className="spin-slow" />}
            {pollingMode === 'FORCE_ON' && <PlayCircle size={10} />}
            {pollingMode === 'PAUSED' && <PauseCircle size={10} />}
            <span className="mono telemetry-mode-text">{pollingMode}</span>
          </button>
        </div>
      </div>

      {/* 2-Column Telemetry Data Grid */}
      <div className="telemetry-grid">
        {/* Metric 1: Broker Sessions */}
        <div className="telemetry-item">
          <span className="telemetry-label">Sessions</span>
          <div className="telemetry-val-wrap">
            <span className={`telemetry-status-pip ${sessionHealth?.has_lost_session ? 'warn' : 'live'}`} />
            <span className="telemetry-val mono">
              {sessionHealth 
                ? (sessionHealth.has_lost_session 
                    ? `Lost (${sessionHealth.lost_sessions_count})` 
                    : `${sessionHealth.active_sessions}/${sessionHealth.total_accounts} Live`)
                : '--'}
            </span>
            {sessionHealth?.has_lost_session && isBannerMinimized && (
              <button
                type="button"
                className="telemetry-tray-restore mono"
                onClick={handleRestoreSessionBanner}
                title="Expand broker session loss alert banner"
                aria-label="Expand broker session loss alert"
              >
                Alert
              </button>
            )}
          </div>
        </div>

        {/* Metric 2: Live Portfolio Net Worth & MTM Return */}
        <div className="telemetry-item right-aligned">
          <span 
            className="telemetry-label"
            title="Consolidated real-time mark-to-market net worth across family vaults"
          >
            Live MTM
          </span>
          <div className="telemetry-val-wrap justify-end">
            <span 
              className="telemetry-val mono"
              title={liveMTM 
                ? `Total Net Worth: ${formatCurrency(liveMTM.total_value)} (Equity: ${formatCurrency(liveMTM.equity_value || 0)})` 
                : 'Live MTM unavailable'}
            >
              {liveMTM ? formatShortVal(liveMTM.total_value) : '--'}
            </span>
            {liveMTM ? (
              <span 
                className={`telemetry-pnl-chip mono ${liveMTM.unrealized_pnl >= 0 ? 'positive' : 'negative'}`}
                title={`Unrealized MTM Profit: ${formatCurrency(liveMTM.unrealized_pnl)} (${liveMTM.pnl_pct.toFixed(2)}%)`}
              >
                {liveMTM.unrealized_pnl >= 0 ? '+' : ''}{liveMTM.pnl_pct.toFixed(1)}%
              </span>
            ) : (
              <span className="telemetry-pnl-chip mono">--</span>
            )}
          </div>
        </div>
      </div>
      {backfillProgress?.sync_in_progress && (
        <div
          className="mono"
          style={{
            marginTop: '6px',
            padding: '3px 8px',
            borderRadius: '999px',
            fontSize: '10px',
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            color: 'var(--accent-amber)',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>backfill ↓ daily prices</span>
          <strong>{backfillProgress.daily_symbols} / {backfillProgress.target_symbols || 515}</strong>
        </div>
      )}
    </div>
    {isDiagOpen && (
      <Suspense fallback={null}>
        {isDiagOpen && (
          <Suspense fallback={null}>
            <SystemDiagnosticsModal
              isOpen={isDiagOpen}
              onClose={() => setIsDiagOpen(false)}
              isWsConnected={isWsConnected}
            />
          </Suspense>
        )}
      </Suspense>
    )}
    </>
  );
}

