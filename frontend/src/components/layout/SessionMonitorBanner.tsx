import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ShieldAlert, 
  RefreshCw, 
  ArrowRight, 
  CheckCircle2, 
  X, 
  Copy, 
  ExternalLink, 
  Globe,
  ChevronDown,
  ChevronUp,
  RotateCcw
} from 'lucide-react';
import { fetchSessionHealth, reconnectAllAccounts, resetReconnectAttempts } from '../../utils/api';
import './SessionMonitorBanner.css';

export interface SessionHealthState {
  total_accounts: number;
  active_sessions: number;
  lost_sessions_count: number;
  has_lost_session: boolean;
  has_ip_error?: boolean;
  ip_error_sessions?: any[];
  lost_sessions: any[];
  accounts: any[];
  max_reconnect_retries?: number;
  any_max_retries_exceeded?: boolean;
}

export function SessionMonitorBanner() {
  const [health, setHealth] = useState<SessionHealthState | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedIp, setCopiedIp] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vaultra_session_banner_minimized');
      if (saved !== null) return saved === 'true';
      // On mobile screens (<= 768px), default to sleek minimized status bar to protect screen real estate
      if (typeof window !== 'undefined' && window.innerWidth <= 768) return true;
      return false;
    } catch {
      return false;
    }
  });
  const [retryCount, setRetryCount] = useState<number>(0);
  const MAX_RETRIES = 3;
  const prevLostIdsRef = useRef<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    checkHealth();
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        checkHealth();
      }
    }, 20000); // Poll every 20s when tab is visible
    return () => clearInterval(interval);
  }, []);

  const checkHealth = async () => {
    try {
      const res = await fetchSessionHealth();
      setHealth(res);

      const currentLostIds = (res.lost_sessions || []).map((s: any) => s.account_id || s.user_id).sort();
      const hasNewDisconnections = currentLostIds.some((id: string) => !prevLostIdsRef.current.includes(id));

      if (hasNewDisconnections) {
        // A newly disconnected session was detected that was not in the previous set
        setDismissed(false);
        prevLostIdsRef.current = currentLostIds;
      } else if (currentLostIds.length === 0) {
        // All accounts restored; clean up dismissed state and retries
        setDismissed(false);
        setRetryCount(0);
        prevLostIdsRef.current = [];
      } else {
        // Same disconnected sessions as before: preserve user's dismissal
        prevLostIdsRef.current = currentLostIds;
      }

      if (res.any_max_retries_exceeded) {
        setRetryCount(MAX_RETRIES);
      }
    } catch (err) {
      console.error('Failed to poll broker session health:', err);
    }
  };

  const handleToggleMinimize = (minimized: boolean) => {
    setIsMinimized(minimized);
    try {
      localStorage.setItem('vaultra_session_banner_minimized', minimized ? 'true' : 'false');
    } catch {}
  };

  const handleReconnectAll = async () => {
    if (retryCount >= MAX_RETRIES) {
      setNotice(`Retry limit reached (${MAX_RETRIES}/${MAX_RETRIES}). Please update credentials in Manage Accounts.`);
      return;
    }

    setReconnecting(true);
    setNotice(null);
    try {
      const res = await reconnectAllAccounts();
      const updatedHealth = await fetchSessionHealth();
      setHealth(updatedHealth);

      if (res && res.status === 'success' && !updatedHealth.has_lost_session) {
        setNotice('All broker sessions auto-restored successfully!');
        setRetryCount(0);
      } else {
        const nextAttempts = retryCount + 1;
        setRetryCount(nextAttempts);

        const failedCount = res?.failed_accounts?.length || updatedHealth.lost_sessions_count;
        const isUpstox = updatedHealth.lost_sessions.some((s: any) => s.broker?.toLowerCase() === 'upstox');

        if (nextAttempts >= MAX_RETRIES || res?.max_retries_reached) {
          if (isUpstox) {
            setNotice(`Retry limit reached (${MAX_RETRIES}/${MAX_RETRIES}). Upstox access token expired — please click 'Manage Accounts' to paste a new token.`);
          } else {
            setNotice(`Retry limit reached (${MAX_RETRIES}/${MAX_RETRIES}). ${failedCount} account(s) could not authenticate. Please check credentials in Vaults.`);
          }
        } else {
          const remaining = MAX_RETRIES - nextAttempts;
          if (isUpstox) {
            setNotice(`Attempt ${nextAttempts}/${MAX_RETRIES} failed (${remaining} retry left). Upstox access token expired - update in Manage Accounts.`);
          } else {
            setNotice(`Attempt ${nextAttempts}/${MAX_RETRIES} failed (${remaining} retry left). Check account credentials in Vaults.`);
          }
        }
      }
    } catch (err: any) {
      const nextAttempts = retryCount + 1;
      setRetryCount(nextAttempts);
      setNotice(err.message || `Reconnection failed (Attempt ${nextAttempts}/${MAX_RETRIES}).`);
    } finally {
      setReconnecting(false);
    }
  };

  const handleResetRetries = async () => {
    setRetryCount(0);
    setNotice(null);
    try {
      await resetReconnectAttempts();
    } catch {}
  };

  const handleCopyIp = (ip: string) => {
    if (!ip) return;
    navigator.clipboard.writeText(ip);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 3000);
  };

  if (!health || (!health.has_lost_session && !health.has_ip_error) || dismissed) {
    return null;
  }

  const isIpError = Boolean(health.has_ip_error && health.ip_error_sessions && health.ip_error_sessions.length > 0);
  const ipSession = isIpError ? health.ip_error_sessions![0] : null;

  const lostLabels = health.lost_sessions
    .map(s => `${s.label} · ${s.broker.toUpperCase()} (${s.user_id})`)
    .join(', ');

  // ─────────────────────────────────────────────────────────────
  // 1. IP ERROR BANNER (AMBER)
  // ─────────────────────────────────────────────────────────────
  if (isIpError && ipSession) {
    const pubIp = ipSession.public_ip || '182.69.182.32';
    const devUrl = ipSession.developer_url || 'https://upstox.com/developer/apps';

    // Minimized View
    if (isMinimized) {
      return (
        <div className="session-monitor-banner banner-ip is-minimized">
          <div
            className="banner-min-trigger"
            onClick={() => handleToggleMinimize(false)}
            title="Click to view IP whitelist details"
          >
            <div className="banner-min-pill">
              <Globe size={12} className="pulse-amber" />
              <span className="banner-label-desktop">IP MISMATCH</span>
              <span className="banner-label-mobile">IP ERROR</span>
            </div>
            <div className="banner-min-text">
              <span className="banner-min-count">
                Broadband IP: <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>{pubIp}</strong>
              </span>
              <span className="banner-min-sep">·</span>
              <span className="banner-min-target mono">
                {ipSession.label} · {ipSession.broker.toUpperCase()} ({ipSession.user_id})
              </span>
            </div>
          </div>

          <div className="banner-min-actions">
            <button
              className="banner-btn-secondary"
              onClick={() => handleCopyIp(pubIp)}
              title="Copy public IP"
            >
              {copiedIp ? <CheckCircle2 size={12} color="var(--profit-green)" /> : <Copy size={12} />}
              <span>{copiedIp ? 'Copied' : 'Copy IP'}</span>
            </button>

            <button
              className="banner-btn-secondary"
              onClick={() => window.open(devUrl, '_blank', 'noopener,noreferrer')}
              title="Open Upstox Developer Portal"
            >
              <ExternalLink size={12} />
              <span>Whitelist</span>
            </button>

            <button
              className="banner-btn-control"
              onClick={() => handleToggleMinimize(false)}
              title="Expand Notification"
              aria-label="Expand Notification"
            >
              <ChevronDown size={13} />
            </button>

            <button
              className="banner-btn-close"
              onClick={() => setDismissed(true)}
              title="Dismiss Alert"
              aria-label="Dismiss Alert"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      );
    }

    // Full Expanded View
    return (
      <div className="session-monitor-banner banner-ip is-expanded">
        <div className="banner-exp-main">
          <div className="banner-icon-bubble">
            <Globe size={18} color="var(--accent-amber)" />
          </div>
          <div className="banner-exp-text">
            <div className="banner-exp-title">
              UPSTOX SEBI STATIC IP MISMATCH DETECTED ({ipSession.label} · {ipSession.user_id})
            </div>
            <div className="banner-exp-desc">
              Your broadband IP changed to <strong style={{ color: 'var(--accent-cyan)' }}>{pubIp}</strong>. Upstox security policy requires updating your developer app whitelist.
            </div>
            {notice && (
              <div className="banner-notice-badge" style={{ color: 'var(--profit-green, #5eead4)' }}>
                <CheckCircle2 size={12} /> {notice}
              </div>
            )}
          </div>
          <div className="banner-mobile-top-controls">
            <button
              className="banner-btn-close"
              onClick={() => handleToggleMinimize(true)}
              title="Minimize Notification"
            >
              <ChevronUp size={14} />
            </button>
            <button
              className="banner-btn-close"
              onClick={() => setDismissed(true)}
              title="Dismiss Alert"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="banner-exp-actions">
          <button
            className="banner-btn-reconnect"
            style={{ background: '#ffb703', color: '#000', boxShadow: '0 0 12px rgba(255, 159, 28, 0.4)' }}
            onClick={() => handleCopyIp(pubIp)}
            title="Copy current public IP address"
          >
            {copiedIp ? <CheckCircle2 size={14} color="#000" /> : <Copy size={14} />}
            <span>{copiedIp ? 'IP Copied!' : `Copy IP (${pubIp})`}</span>
          </button>

          <button
            className="banner-btn-secondary"
            onClick={() => window.open(devUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink size={14} /> Upstox Portal
          </button>

          <button
            className="banner-btn-secondary"
            onClick={handleReconnectAll}
            disabled={reconnecting || retryCount >= MAX_RETRIES}
          >
            <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
            <span>
              {reconnecting 
                ? `Verifying (${retryCount + 1}/${MAX_RETRIES})...` 
                : (retryCount >= MAX_RETRIES 
                    ? `Retry Limit (${MAX_RETRIES}/${MAX_RETRIES})` 
                    : (retryCount > 0 ? `Auto-Detect (${MAX_RETRIES - retryCount} left)` : 'Auto-Detect & Retry'))}
            </span>
          </button>

          {retryCount >= MAX_RETRIES && (
            <button
              className="banner-btn-secondary"
              onClick={handleResetRetries}
              title="Reset retry count"
              style={{ color: '#ffb703', borderColor: 'rgba(255, 183, 3, 0.35)' }}
            >
              <RotateCcw size={13} /> Reset
            </button>
          )}

          <button
            className="banner-btn-control banner-desktop-only-btn"
            onClick={() => handleToggleMinimize(true)}
            title="Minimize Notification"
          >
            <ChevronUp size={14} /> Minimize
          </button>

          <button
            className="banner-btn-close banner-desktop-only-btn"
            onClick={() => setDismissed(true)}
            title="Dismiss Alert"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 2. FALLBACK SESSION LOSS BANNER (RED)
  // ─────────────────────────────────────────────────────────────

  // Minimized View
  if (isMinimized) {
    return (
      <div className="session-monitor-banner banner-lost is-minimized">
        <div
          className="banner-min-trigger"
          onClick={() => handleToggleMinimize(false)}
          title="Click to view session loss details"
        >
          <div className="banner-min-pill">
            <ShieldAlert size={12} className="pulse-red" />
            <span className="banner-label-desktop">SESSION OFFLINE</span>
            <span className="banner-label-mobile">OFFLINE</span>
          </div>
          <div className="banner-min-text">
            <span className="banner-min-count">
              {health.lost_sessions_count} {health.lost_sessions_count > 1 ? 'Accounts' : 'Account'} Disconnected
            </span>
            <span className="banner-min-sep">·</span>
            <span className="banner-min-target mono">
              {lostLabels}
            </span>
          </div>
          {retryCount >= MAX_RETRIES && (
            <span className="banner-min-retry-tag mono">
              Max Retries (3/3)
            </span>
          )}
        </div>

        <div className="banner-min-actions">
          <button
            className="banner-btn-reconnect"
            onClick={handleReconnectAll}
            disabled={reconnecting || retryCount >= MAX_RETRIES}
          >
            <RefreshCw size={12} className={reconnecting ? 'spin' : ''} />
            <span>{reconnecting ? 'Connecting…' : 'Reconnect'}</span>
          </button>

          <button
            className="banner-btn-secondary"
            onClick={() => navigate('/vaults/vaults')}
          >
            <span>Manage</span>
            <ArrowRight size={12} />
          </button>

          <button
            className="banner-btn-control"
            onClick={() => handleToggleMinimize(false)}
            title="Expand Notification"
            aria-label="Expand Notification"
          >
            <ChevronDown size={13} />
          </button>

          <button
            className="banner-btn-close"
            onClick={() => setDismissed(true)}
            title="Dismiss Alert"
            aria-label="Dismiss Alert"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  }

  // Full Expanded View
  return (
    <div className="session-monitor-banner banner-lost is-expanded">
      <div className="banner-exp-main">
        <div className="banner-icon-bubble">
          <ShieldAlert size={18} color="var(--loss-red)" />
        </div>
        <div className="banner-exp-text">
          <div className="banner-exp-title">
            BROKER SESSION LOSS DETECTED ({health.lost_sessions_count} Account{health.lost_sessions_count > 1 ? 's' : ''} Disconnected)
          </div>
          <div className="banner-exp-desc">
            Token expired or session unauthenticated for: <strong>{lostLabels}</strong>. Live market orders & telemetry disabled for lost accounts.
          </div>
          {notice && (
            <div className="banner-notice-badge" style={{
              color: notice.includes('expired') || notice.includes('could not') || notice.includes('disconnected') || notice.includes('limit reached') ? '#ffb703' : 'var(--profit-green, #5eead4)'
            }}>
              {notice.includes('expired') || notice.includes('could not') || notice.includes('disconnected') || notice.includes('limit reached') ? (
                <ShieldAlert size={12} color="#ffb703" />
              ) : (
                <CheckCircle2 size={12} />
              )}
              {notice}
            </div>
          )}
        </div>
        <div className="banner-mobile-top-controls">
          <button
            className="banner-btn-close"
            onClick={() => handleToggleMinimize(true)}
            title="Minimize Notification"
          >
            <ChevronUp size={14} />
          </button>
          <button
            className="banner-btn-close"
            onClick={() => setDismissed(true)}
            title="Dismiss Alert"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="banner-exp-actions">
        <button
          className={`banner-btn-reconnect ${retryCount >= MAX_RETRIES ? 'disabled' : ''}`}
          onClick={handleReconnectAll}
          disabled={reconnecting || retryCount >= MAX_RETRIES}
        >
          <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
          <span>
            {reconnecting 
              ? `Reconnecting (${retryCount + 1}/${MAX_RETRIES})...` 
              : (retryCount >= MAX_RETRIES 
                  ? `Retry Limit (${MAX_RETRIES}/${MAX_RETRIES})` 
                  : (retryCount > 0 
                      ? `Retry Reconnect (${MAX_RETRIES - retryCount} left)` 
                      : 'Auto-Reconnect Sessions'))}
          </span>
        </button>

        {retryCount >= MAX_RETRIES && (
          <button
            className="banner-btn-secondary"
            onClick={handleResetRetries}
            title="Reset retry count"
            style={{ color: '#ffb703', borderColor: 'rgba(255, 183, 3, 0.35)' }}
          >
            <RotateCcw size={13} /> Reset
          </button>
        )}

        <button
          className="banner-btn-secondary"
          onClick={() => navigate('/vaults/vaults')}
        >
          Manage Accounts <ArrowRight size={14} />
        </button>

        <button
          className="banner-btn-control banner-desktop-only-btn"
          onClick={() => handleToggleMinimize(true)}
          title="Minimize Notification"
        >
          <ChevronUp size={14} /> Minimize
        </button>

        <button
          className="banner-btn-close banner-desktop-only-btn"
          onClick={() => setDismissed(true)}
          title="Dismiss Alert"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
