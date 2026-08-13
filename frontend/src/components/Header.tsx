import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, Zap, ShieldCheck, PauseCircle, PlayCircle, RefreshCw, Palette } from 'lucide-react';
import { QuickTradeDrawer } from './QuickTradeDrawer';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { fetchPollingStatus, togglePolling } from '../utils/api';
import './Header.css';

export function Header() {
  const [time, setTime] = useState(new Date());
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [pollingMode, setPollingMode] = useState<string>('AUTO');
  const [isPollingActive, setIsPollingActive] = useState<boolean>(false);
  const location = useLocation();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetchPollingStatus().then(res => {
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    }).catch(console.error);
  }, []);

  const handleTogglePolling = async () => {
    let nextMode: 'AUTO' | 'FORCE_ON' | 'PAUSED' = 'AUTO';
    if (pollingMode === 'AUTO') nextMode = 'FORCE_ON';
    else if (pollingMode === 'FORCE_ON') nextMode = 'PAUSED';
    else nextMode = 'AUTO';

    try {
      const res = await togglePolling(nextMode);
      setPollingMode(res.mode);
      setIsPollingActive(res.is_active);
    } catch (err) {
      console.error(err);
    }
  };

  const getPageTitle = () => {
    switch (location.pathname) {
      case '/': return 'Dashboard';
      case '/accounts': return 'Account Vault';
      case '/trading': return 'Multi-Execution Terminal';
      case '/portfolio': return 'Consolidated Portfolio';
      case '/risk': return 'Risk & Trajectory Engine';
      case '/ai': return 'AI Signal Control System';
      case '/backtest': return 'Strategy Backtest Engine';
      case '/reports': return 'Reports & Tax Center';
      case '/settings': return 'System Settings';
      default: return 'Vaultra Terminal';
    }
  };

  const [sessionHealth, setSessionHealth] = useState<{ total_accounts: number; active_sessions: number; has_lost_session: boolean; lost_sessions_count: number } | null>(null);

  useEffect(() => {
    const checkSessions = () => {
      import('../utils/api').then(m => m.fetchSessionHealth()).then(setSessionHealth).catch(console.error);
    };
    checkSessions();
    const interval = setInterval(checkSessions, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <>
      <header className="header">
        <div className="header-left">
          <h2>{getPageTitle()}</h2>
          <span className="header-breadcrumb">
            {time.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · IST
          </span>
        </div>
        <div className="header-right">
          {/* Live Broker Session Health Indicator */}
          {sessionHealth && (
            <div 
              className="mono" 
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '6px 12px',
                borderRadius: '6px',
                background: sessionHealth.has_lost_session ? 'rgba(255, 23, 68, 0.15)' : 'rgba(0, 245, 212, 0.15)',
                border: sessionHealth.has_lost_session ? '1px solid rgba(255, 23, 68, 0.4)' : '1px solid rgba(0, 245, 212, 0.4)',
                color: sessionHealth.has_lost_session ? '#ff1744' : '#00f5d4',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              title={sessionHealth.has_lost_session ? `${sessionHealth.lost_sessions_count} Broker Session Lost!` : 'All Broker Accounts Connected'}
            >
              <div style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: sessionHealth.has_lost_session ? '#ff1744' : '#00f5d4',
                boxShadow: sessionHealth.has_lost_session ? '0 0 8px #ff1744' : '0 0 8px #00f5d4'
              }} />
              <span>
                {sessionHealth.has_lost_session 
                  ? `BROKER SESSION LOST (${sessionHealth.lost_sessions_count})` 
                  : `SESSIONS: ${sessionHealth.active_sessions}/${sessionHealth.total_accounts} CONNECTED`}
              </span>
            </div>
          )}

          {/* Quick Theme Experience Switcher */}

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Palette size={14} color="var(--accent-cyan)" />
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="btn-secondary mono"
              style={{
                padding: '5px 10px',
                fontSize: '11px',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer',
                borderColor: 'var(--glass-border-bright)'
              }}
              title="Select Visual Experience Theme"
            >
              <option value="cyberpunk" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>⚡ CYBERPUNK HUD</option>
              <option value="bloomberg" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>📊 BLOOMBERG PRO</option>
              <option value="zen" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>✨ NEUMORPHIC ZEN</option>
              <option value="light" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>☀️ SOLAR AURORA (LIGHT)</option>
            </select>
          </div>

          {/* Master Live Data Polling Control Button */}
          <button 
            className="btn-secondary mono"
            onClick={handleTogglePolling}
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              borderColor: pollingMode === 'FORCE_ON' ? 'var(--accent-cyan)' : pollingMode === 'PAUSED' ? 'var(--loss-red)' : 'rgba(255,255,255,0.15)',
              color: pollingMode === 'FORCE_ON' ? 'var(--accent-cyan)' : pollingMode === 'PAUSED' ? 'var(--loss-red)' : 'var(--accent-amber)'
            }}
            title="Click to cycle Master Live Polling mode (AUTO -> FORCE ON -> PAUSED)"
          >
            {pollingMode === 'AUTO' && <RefreshCw size={13} className="spin-slow" />}
            {pollingMode === 'FORCE_ON' && <PlayCircle size={13} />}
            {pollingMode === 'PAUSED' && <PauseCircle size={13} />}
            <span>POLLING: {pollingMode} ({isPollingActive ? 'ACTIVE' : 'IDLE'})</span>
          </button>

          <div className="system-badge mono">
            <ShieldCheck size={14} color="var(--accent-lime)" />
            <span>ENCRYPTION ACTIVE</span>
          </div>

          <div className="clock mono">
            {time.toLocaleTimeString('en-IN', { hour12: false })} IST
          </div>

          <button className="icon-btn" title="System Notifications" aria-label="System Notifications">
            <Bell size={18} />
            <span className="badge-dot"></span>
          </button>


          <button className="btn-primary flex-btn" onClick={() => setIsDrawerOpen(true)}>
            <Zap size={16} />
            <span>Quick Trade</span>
          </button>
        </div>
      </header>

      {/* Quick Trade Overlay Drawer */}
      <QuickTradeDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
}
