import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, X, ChevronUp } from 'lucide-react';
import { fetchAlgoDeploymentStatus, fetchEventCalendar } from '../../utils/api';
import './AICoPilotStrip.css';

export function AICoPilotStrip() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('multitrader_show_copilot_strip') === 'true';
    } catch {
      return false;
    }
  });
  const [collapsed, setCollapsed] = useState(false);
  const [summary, setSummary] = useState({
    tier: 'PAPER',
    armed: false,
    drift: 'STANDBY',
    eventRisk: 'NORMAL',
  });

  useEffect(() => {
    const onPrefChange = () => {
      try {
        setEnabled(localStorage.getItem('multitrader_show_copilot_strip') === 'true');
      } catch {
        setEnabled(false);
      }
    };
    window.addEventListener('vaultra-copilot-strip-changed', onPrefChange);
    window.addEventListener('storage', onPrefChange);
    return () => {
      window.removeEventListener('vaultra-copilot-strip-changed', onPrefChange);
      window.removeEventListener('storage', onPrefChange);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const sync = () => {
      Promise.allSettled([
        fetchAlgoDeploymentStatus(),
        fetchEventCalendar(30),
      ]).then(([dep, ev]) => {
        if (!active) return;
        const depVal: any = dep.status === 'fulfilled' ? dep.value : null;
        setSummary({
          tier: depVal?.promotion_ladder?.current_tier || 'PAPER',
          armed: Boolean(depVal?.is_armed),
          drift: depVal?.alpha_drift?.status || 'STANDBY',
          eventRisk: ev.status === 'fulfilled' ? (ev.value?.risk_level || 'NORMAL') : 'NORMAL',
        });
      });
    };
    sync();
    const timer = window.setInterval(sync, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [enabled]);

  if (!enabled) {
    return null;
  }

  if (collapsed) {
    return (
      <button
        type="button"
        className="vaultra-copilot-pill mono"
        onClick={() => setCollapsed(false)}
        aria-label="Expand Vaultra AI Co-Pilot strip"
        data-tooltip="Show Vaultra Co-Pilot status bar"
      >
        <ChevronUp size={13} />
        <span>VAULTRA CO-PILOT</span>
      </button>
    );
  }

  return (
    <aside className="vaultra-copilot-strip" aria-label="Vaultra AI Co-Pilot Telemetry Strip">
      <div className="vcop-left">
        <Cpu size={14} className="vcop-icon" aria-hidden="true" />
        <span className="vcop-brand mono">VAULTRA CO-PILOT</span>
        <span className="vcop-wave" aria-hidden="true">
          <i /><i /><i /><i />
        </span>
      </div>
      <div className="vcop-metrics mono">
        <button type="button" className="vcop-chip" onClick={() => navigate('/lab/algos')}>
          Tier: {summary.tier} · {summary.armed ? 'ARMED' : 'STANDBY'}
        </button>
        <button type="button" className={`vcop-chip ${summary.drift === 'DRIFT_ALERT' ? 'warn' : ''}`} onClick={() => navigate('/lab/algos')}>
          Drift: {summary.drift}
        </button>
        <button type="button" className={`vcop-chip ${summary.eventRisk !== 'NORMAL' ? 'warn' : ''}`} onClick={() => navigate('/lab/calendar')}>
          Events: {summary.eventRisk}
        </button>
        <button type="button" className="vcop-chip accent" onClick={() => navigate('/lab/signals')}>
          7-Agent Desk
        </button>
      </div>
      <button
        type="button"
        className="vcop-close"
        onClick={() => setCollapsed(true)}
        aria-label="Minimize AI Co-Pilot strip"
        data-tooltip="Minimize telemetry strip"
      >
        <X size={13} />
      </button>
    </aside>
  );
}
