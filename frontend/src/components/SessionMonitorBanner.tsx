import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, RefreshCw, ArrowRight, CheckCircle2, X } from 'lucide-react';
import { fetchSessionHealth, reconnectAllAccounts } from '../utils/api';

export interface SessionHealthState {
  total_accounts: number;
  active_sessions: number;
  lost_sessions_count: number;
  has_lost_session: boolean;
  lost_sessions: any[];
  accounts: any[];
}

export function SessionMonitorBanner() {
  const [health, setHealth] = useState<SessionHealthState | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 10000); // Poll every 10s
    return () => clearInterval(interval);
  }, []);

  const checkHealth = async () => {
    try {
      const res = await fetchSessionHealth();
      setHealth(res);
      if (res.has_lost_session) {
        setDismissed(false); // Reset dismissal if a new session loss is detected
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
      if (res && res.status === 'success') {
        setNotice('Session reconnection completed!');
        await checkHealth();
      } else {
        setNotice('Reconnection attempted. Please verify TOTP/Password on Accounts page.');
      }
    } catch (err: any) {
      setNotice(err.message || 'Failed to reconnect broker sessions.');
    } finally {
      setReconnecting(false);
    }
  };

  if (!health || !health.has_lost_session || dismissed) {
    return null;
  }

  const lostLabels = health.lost_sessions
    .map(s => `${s.label} (${s.broker.toUpperCase()} - ${s.user_id})`)
    .join(', ');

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
            ⚠️ BROKER SESSION LOSS DETECTED ({health.lost_sessions_count} Account{health.lost_sessions_count > 1 ? 's' : ''} Disconnected)
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>
            Token expired or session unauthenticated for: <strong>{lostLabels}</strong>. Live market orders & telemetry disabled for lost accounts.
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
          {reconnecting ? 'Reconnecting...' : '⚡ Auto-Reconnect Sessions'}
        </button>

        <button
          onClick={() => navigate('/accounts')}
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
