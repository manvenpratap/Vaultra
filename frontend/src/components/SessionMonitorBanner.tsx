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
import { fetchSessionHealth, reconnectAllAccounts, resetReconnectAttempts } from '../utils/api';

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
      return localStorage.getItem('vaultra_session_banner_minimized') === 'true';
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
    .map(s => `${s.label} (${s.broker.toUpperCase()} - ${s.user_id})`)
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
        <div
          style={{
            background: 'linear-gradient(90deg, rgba(255, 159, 28, 0.22), rgba(217, 119, 6, 0.32))',
            backdropFilter: 'blur(10px)',
            borderBottom: '1px solid rgba(255, 159, 28, 0.45)',
            color: '#ffb703',
            padding: '5px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            position: 'sticky',
            top: 0,
            zIndex: 1100,
            boxShadow: '0 2px 10px rgba(255, 159, 28, 0.2)',
            animation: 'fadeIn 0.2s ease-in-out',
            minHeight: '34px'
          }}
        >
          <div
            onClick={() => handleToggleMinimize(false)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, cursor: 'pointer', overflow: 'hidden' }}
            title="Click to expand details"
          >
            <Globe size={14} color="#ffb703" className="pulse-amber" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#ffb703', flexShrink: 0 }}>
              STATIC IP MISMATCH:
            </span>
            <span style={{ fontSize: '11.5px', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              Broadband IP changed to <strong style={{ color: 'var(--accent-cyan)' }}>{pubIp}</strong> ({ipSession.label} · {ipSession.user_id})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              onClick={() => handleCopyIp(pubIp)}
              style={{
                background: copiedIp ? 'rgba(0, 230, 118, 0.2)' : 'rgba(0, 245, 212, 0.15)',
                color: copiedIp ? '#00e676' : 'var(--accent-cyan)',
                border: `1px solid ${copiedIp ? '#00e676' : 'var(--accent-cyan)'}`,
                borderRadius: '4px',
                padding: '3px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              {copiedIp ? <CheckCircle2 size={12} /> : <Copy size={12} />}
              {copiedIp ? 'Copied' : 'Copy IP'}
            </button>

            <button
              onClick={() => handleToggleMinimize(false)}
              title="Expand Notification"
              style={{
                background: 'rgba(255, 159, 28, 0.2)',
                color: '#ffb703',
                border: '1px solid rgba(255, 159, 28, 0.4)',
                borderRadius: '4px',
                padding: '3px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <ChevronDown size={13} /> Expand
            </button>

            <button
              onClick={() => setDismissed(true)}
              title="Dismiss Alert"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '3px',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      );
    }

    // Full Expanded View
    return (
      <div style={{
        background: 'linear-gradient(90deg, rgba(255, 159, 28, 0.22), rgba(217, 119, 6, 0.35))',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(255, 159, 28, 0.5)',
        color: '#ffb703',
        padding: '12px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        position: 'sticky',
        top: 0,
        zIndex: 1100,
        boxShadow: '0 4px 20px rgba(255, 159, 28, 0.25)',
        animation: 'fadeIn 0.3s ease-in-out'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'rgba(255, 159, 28, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Globe size={18} color="#ffb703" className="pulse-amber" />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.3px', textTransform: 'uppercase', color: '#ffb703' }}>
              UPSTOX SEBI STATIC IP MISMATCH DETECTED ({ipSession.label} · {ipSession.user_id})
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>
              Your broadband IP changed to <strong style={{ color: 'var(--accent-cyan)' }}>{pubIp}</strong>. Upstox security policy requires updating your developer app whitelist.
            </div>
            {notice && (
              <div style={{ fontSize: '11px', color: '#00e676', fontWeight: 700, marginTop: '4px', display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={12} /> {notice}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          <button
            onClick={() => handleCopyIp(pubIp)}
            style={{
              background: copiedIp ? 'rgba(0, 230, 118, 0.2)' : 'rgba(0, 245, 212, 0.15)',
              color: copiedIp ? '#00e676' : 'var(--accent-cyan)',
              border: `1px solid ${copiedIp ? '#00e676' : 'var(--accent-cyan)'}`,
              borderRadius: '6px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            {copiedIp ? <CheckCircle2 size={14} /> : <Copy size={14} />}
            {copiedIp ? 'IP Copied!' : `Copy IP (${pubIp})`}
          </button>

          <button
            onClick={() => window.open(devUrl, '_blank')}
            style={{
              background: 'var(--accent-amber)',
              color: '#000',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 0 12px rgba(255, 159, 28, 0.4)'
            }}
          >
            <ExternalLink size={14} /> Upstox Portal
          </button>

          <button
            onClick={handleReconnectAll}
            disabled={reconnecting || retryCount >= MAX_RETRIES}
            style={{
              background: retryCount >= MAX_RETRIES ? 'rgba(255, 159, 28, 0.15)' : 'rgba(255, 255, 255, 0.1)',
              color: retryCount >= MAX_RETRIES ? 'var(--text-muted)' : 'var(--text-primary)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '6px',
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: retryCount >= MAX_RETRIES ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
            {reconnecting 
              ? `Verifying (${retryCount + 1}/${MAX_RETRIES})...` 
              : (retryCount >= MAX_RETRIES 
                  ? `Retry Limit Reached (${MAX_RETRIES}/${MAX_RETRIES})` 
                  : (retryCount > 0 ? `Auto-Detect & Retry (${MAX_RETRIES - retryCount} left)` : 'Auto-Detect & Retry'))}
          </button>

          {retryCount >= MAX_RETRIES && (
            <button
              onClick={handleResetRetries}
              title="Reset retry count"
              style={{
                background: 'rgba(255, 183, 3, 0.15)',
                color: '#ffb703',
                border: '1px solid rgba(255, 183, 3, 0.35)',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <RotateCcw size={13} /> Reset Retries
            </button>
          )}

          <button
            onClick={() => handleToggleMinimize(true)}
            title="Minimize Notification"
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              color: 'var(--text-secondary)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <ChevronUp size={14} /> Minimize
          </button>

          <button
            onClick={() => setDismissed(true)}
            title="Dismiss Alert"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center'
            }}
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
      <div
        style={{
          background: 'linear-gradient(90deg, rgba(255, 23, 68, 0.22), rgba(180, 0, 0, 0.28))',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid rgba(255, 23, 68, 0.4)',
          color: '#ff1744',
          padding: '5px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          position: 'sticky',
          top: 0,
          zIndex: 1100,
          boxShadow: '0 2px 10px rgba(255, 23, 68, 0.2)',
          animation: 'fadeIn 0.2s ease-in-out',
          minHeight: '34px'
        }}
      >
        <div
          onClick={() => handleToggleMinimize(false)}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, cursor: 'pointer', overflow: 'hidden' }}
          title="Click to expand details"
        >
          <ShieldAlert size={14} color="#ff1744" className="pulse-red" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#ff1744', flexShrink: 0 }}>
            SESSION LOSS:
          </span>
          <span style={{ fontSize: '11.5px', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
            {health.lost_sessions_count} Account{health.lost_sessions_count > 1 ? 's' : ''} Disconnected ({lostLabels})
          </span>
          {retryCount >= MAX_RETRIES && (
            <span 
              className="mono bold" 
              style={{ 
                fontSize: '10px', 
                color: '#ffb703', 
                background: 'rgba(255, 183, 3, 0.15)', 
                border: '1px solid rgba(255, 183, 3, 0.35)', 
                padding: '1px 5px', 
                borderRadius: '3px',
                flexShrink: 0
              }}
            >
              Max Retries (3/3)
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            onClick={() => navigate('/vaults?tab=vaults')}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              color: 'var(--text-primary)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '4px',
              padding: '3px 8px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            Manage <ArrowRight size={11} />
          </button>

          <button
            onClick={() => handleToggleMinimize(false)}
            title="Expand Notification"
            style={{
              background: 'rgba(255, 23, 68, 0.2)',
              color: '#fff',
              border: '1px solid rgba(255, 23, 68, 0.4)',
              borderRadius: '4px',
              padding: '3px 8px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <ChevronDown size={13} /> Expand
          </button>

          <button
            onClick={() => setDismissed(true)}
            title="Dismiss Alert"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '3px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  }

  // Full Expanded View
  return (
    <div style={{
      background: 'linear-gradient(90deg, rgba(255, 23, 68, 0.2), rgba(213, 0, 0, 0.3))',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid rgba(255, 23, 68, 0.5)',
      color: '#ff1744',
      padding: '12px 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '16px',
      position: 'sticky',
      top: 0,
      zIndex: 1100,
      boxShadow: '0 4px 20px rgba(255, 23, 68, 0.25)',
      animation: 'fadeIn 0.3s ease-in-out'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          background: 'rgba(255, 23, 68, 0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <ShieldAlert size={18} color="#ff1744" className="pulse-red" />
        </div>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.3px', textTransform: 'uppercase' }}>
            BROKER SESSION LOSS DETECTED ({health.lost_sessions_count} Account{health.lost_sessions_count > 1 ? 's' : ''} Disconnected)
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>
            Token expired or session unauthenticated for: <strong>{lostLabels}</strong>. Live market orders & telemetry disabled for lost accounts.
          </div>
          {notice && (
            <div style={{
              fontSize: '11px',
              color: notice.includes('expired') || notice.includes('could not') || notice.includes('disconnected') || notice.includes('limit reached') ? '#ffb703' : '#00e676',
              fontWeight: 700,
              marginTop: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: 4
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
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        <button
          onClick={handleReconnectAll}
          disabled={reconnecting || retryCount >= MAX_RETRIES}
          style={{
            background: retryCount >= MAX_RETRIES ? 'rgba(255, 23, 68, 0.25)' : 'var(--loss-red)',
            color: retryCount >= MAX_RETRIES ? 'var(--text-muted)' : '#fff',
            border: retryCount >= MAX_RETRIES ? '1px solid rgba(255, 23, 68, 0.4)' : 'none',
            borderRadius: '6px',
            padding: '8px 16px',
            fontSize: '12px',
            fontWeight: 800,
            cursor: retryCount >= MAX_RETRIES ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: retryCount >= MAX_RETRIES ? 'none' : '0 0 12px rgba(255, 23, 68, 0.5)',
            transition: 'all 0.2s ease'
          }}
        >
          <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
          <span>
            {reconnecting 
              ? `Reconnecting (${retryCount + 1}/${MAX_RETRIES})...` 
              : (retryCount >= MAX_RETRIES 
                  ? `Retry Limit Reached (${MAX_RETRIES}/${MAX_RETRIES})` 
                  : (retryCount > 0 
                      ? `Retry Reconnect (${MAX_RETRIES - retryCount} left)` 
                      : 'Auto-Reconnect Sessions'))}
          </span>
        </button>

        {retryCount >= MAX_RETRIES && (
          <button
            onClick={handleResetRetries}
            title="Reset retry count"
            style={{
              background: 'rgba(255, 183, 3, 0.15)',
              color: '#ffb703',
              border: '1px solid rgba(255, 183, 3, 0.35)',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <RotateCcw size={13} /> Reset Retries
          </button>
        )}

        <button
          onClick={() => navigate('/vaults?tab=vaults')}
          style={{
            background: 'rgba(255, 255, 255, 0.1)',
            color: 'var(--text-primary)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            borderRadius: '6px',
            padding: '8px 14px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          Manage Accounts <ArrowRight size={14} />
        </button>

        <button
          onClick={() => handleToggleMinimize(true)}
          title="Minimize Notification"
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            color: 'var(--text-secondary)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '6px',
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px'
          }}
        >
          <ChevronUp size={14} /> Minimize
        </button>

        <button
          onClick={() => setDismissed(true)}
          title="Dismiss Alert"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '4px',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
