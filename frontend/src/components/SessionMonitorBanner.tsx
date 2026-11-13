import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, RefreshCw, ArrowRight, CheckCircle2, X, Copy, ExternalLink, Globe } from 'lucide-react';
import { fetchSessionHealth, reconnectAllAccounts } from '../utils/api';

export interface SessionHealthState {
  total_accounts: number;
  active_sessions: number;
  lost_sessions_count: number;
  has_lost_session: boolean;
  has_ip_error?: boolean;
  ip_error_sessions?: any[];
  lost_sessions: any[];
  accounts: any[];
}

export function SessionMonitorBanner() {
  const [health, setHealth] = useState<SessionHealthState | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedIp, setCopiedIp] = useState(false);
  const [dismissed, setDismissed] = useState(false);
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
      if (res.has_lost_session || res.has_ip_error) {
        setDismissed(false); // Reset dismissal if a new issue is detected
      }
    } catch (err) {
      console.error('Failed to poll broker session health:', err);
    }
  };

  const handleReconnectAll = async () => {
    setReconnecting(true);
    setNotice(null);
    try {
      const res = await reconnectAllAccounts();
      const updatedHealth = await fetchSessionHealth();
      setHealth(updatedHealth);
      if (res && res.status === 'success' && !updatedHealth.has_lost_session) {
        setNotice('All broker sessions auto-restored successfully!');
      } else {
        const failedCount = res?.failed_accounts?.length || updatedHealth.lost_sessions_count;
        const isUpstox = updatedHealth.lost_sessions.some((s: any) => s.broker?.toLowerCase() === 'upstox');
        if (isUpstox) {
          setNotice(`Reconnection attempted (${failedCount} disconnected). Upstox access token expired — please click 'Manage Accounts' to paste a new token.`);
        } else {
          setNotice(`Reconnection attempted: ${failedCount} account(s) could not be restored. Please check credentials in Vaults.`);
        }
      }
    } catch (err: any) {
      setNotice(err.message || 'Failed to reconnect broker sessions.');
    } finally {
      setReconnecting(false);
    }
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

  // Render IP Error Auto-Recovery Banner if Static IP issue is active
  if (isIpError && ipSession) {
    const pubIp = ipSession.public_ip || '182.69.182.32';
    const devUrl = ipSession.developer_url || 'https://upstox.com/developer/apps';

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
            disabled={reconnecting}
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
            <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
            {reconnecting ? 'Verifying...' : 'Auto-Detect & Retry'}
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

  // Fallback Session Loss Banner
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
              color: notice.includes('expired') || notice.includes('could not') || notice.includes('disconnected') ? '#ffb703' : '#00e676',
              fontWeight: 700,
              marginTop: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}>
              {notice.includes('expired') || notice.includes('could not') || notice.includes('disconnected') ? (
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
          disabled={reconnecting}
          style={{
            background: 'var(--loss-red)',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            padding: '8px 16px',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: '0 0 12px rgba(255, 23, 68, 0.5)'
          }}
        >
          <RefreshCw size={14} className={reconnecting ? 'spin' : ''} />
          <span>{reconnecting ? 'Reconnecting...' : 'Auto-Reconnect Sessions'}</span>
        </button>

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
