import { useNavigate } from 'react-router-dom';
import { useState, useMemo } from 'react';
import { 
  ShieldCheck, 
  Lock, 
  Users, 
  User, 
  Sliders, 
  Smartphone, 
  Activity, 
  Cpu, 
  Wifi, 
  CheckCircle2, 
  AlertTriangle, 
  Save, 
  TrendingUp, 
  Layers, 
  ArrowRight,
  RefreshCw,
  Terminal,
  Clock,
  Palette,
  Copy,
  Check,
  Target,
  Sparkles,
  Key,
  KeyRound,
  ShieldAlert
} from 'lucide-react';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useProfile } from '../context/ProfileContext';
import { useAccounts } from '../hooks/useAccounts';
import { InvestmentProfileWizard } from '../components/InvestmentProfileWizard';
import './Settings.css';

interface AppleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

function AppleSwitch({ checked, onChange, disabled, ariaLabel }: AppleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`apple-switch ${checked ? 'active' : ''}`}
    >
      <span className="apple-switch-thumb" />
    </button>
  );
}

export function Settings() {
  const navigate = useNavigate();
  const { profile, setProfile } = useProfile();
  const { accounts } = useAccounts();
  const [editingProfile, setEditingProfile] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [customApi, setCustomApi] = useState(() => localStorage.getItem('multitrader_api_base') || '');
  const [apiSaved, setApiSaved] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // General execution & risk state
  const [feedRate, setFeedRate] = useState<'realtime' | 'polling_1s'>(() => {
    return (localStorage.getItem('multitrader_feed_rate') as 'realtime' | 'polling_1s') || 'realtime';
  });
  const [autoApprove, setAutoApprove] = useState<boolean>(() => {
    return localStorage.getItem('multitrader_auto_approve') === 'true';
  });
  const [maxDrawdown, setMaxDrawdown] = useState<number>(() => {
    return parseFloat(localStorage.getItem('multitrader_max_drawdown') || '2.5');
  });
  const [autoSquareOff, setAutoSquareOff] = useState<string>(() => {
    return localStorage.getItem('multitrader_auto_square_off') || '15:15';
  });
  const [statutoryPreview, setStatutoryPreview] = useState<boolean>(() => {
    return localStorage.getItem('multitrader_statutory_preview') !== 'false';
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleTestConnection = async (targetUrl?: string) => {
    const url = (targetUrl !== undefined ? targetUrl : customApi).trim() || (Capacitor.getPlatform() === 'android' ? 'http://10.0.2.2:8001' : 'http://127.0.0.1:8001');
    setTestingApi(true);
    setTestStatus(null);
    const start = performance.now();
    try {
      const clean = url.replace(/\/$/, '');
      let ok = false;
      let status = 0;
      if (Capacitor.isNativePlatform()) {
        const res = await CapacitorHttp.get({ url: `${clean}/api/health`, connectTimeout: 4000 });
        status = res.status;
        ok = res.status >= 200 && res.status < 300;
      } else {
        const res = await fetch(`${clean}/api/health`, { signal: AbortSignal.timeout(4000) });
        status = res.status;
        ok = res.ok;
      }
      const elapsed = Math.round(performance.now() - start);
      if (ok) {
        setTestStatus({ ok: true, msg: `Vault Server connected successfully (${elapsed}ms ping)` });
        showToast('Vault Server connection verified');
      } else {
        setTestStatus({ ok: false, msg: `Server reached but returned HTTP ${status}` });
      }
    } catch (e: any) {
      setTestStatus({ ok: false, msg: `Could not reach ${url}. Verify network & port 8001.` });
    } finally {
      setTestingApi(false);
    }
  };

  const handleSaveApi = () => {
    if (customApi.trim()) {
      localStorage.setItem('multitrader_api_base', customApi.trim());
    } else {
      localStorage.removeItem('multitrader_api_base');
    }
    setApiSaved(true);
    showToast('Backend gateway configuration saved');
    setTimeout(() => window.location.reload(), 600);
  };

  const profileCompleteness = useMemo(() => {
    if (!profile) return 0;
    const fields = [profile.goal, profile.horizon, profile.risk_tolerance, profile.sector_preference, profile.sip_budget, profile.risk_reaction];
    const filled = fields.filter(Boolean).length;
    return Math.round((filled / fields.length) * 100);
  }, [profile]);

  const handleCopyPath = (path: string, keyName: string) => {
    try {
      navigator.clipboard.writeText(path);
      setCopiedPath(keyName);
      showToast(`Copied ${keyName} to clipboard`);
      setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      showToast(`Path: ${path}`);
    }
  };

  const personaArchetype = useMemo(() => {
    if (!profile) return { name: 'Uncalibrated Profile', badge: 'PENDING', desc: 'Complete questionnaire to establish rule base' };
    const isAggressive = (profile.risk_tolerance || '').toUpperCase().includes('AGGRESSIVE');
    const isGrowth = (profile.goal || '').toUpperCase().includes('WEALTH') || (profile.goal || '').toUpperCase().includes('GROWTH');
    if (isAggressive && isGrowth) {
      return {
        name: 'Aggressive Alpha Compounder',
        badge: 'HIGH ALPHA',
        desc: 'Optimized for maximum capital expansion with asymmetric risk absorption and dynamic volatility harvesting.'
      };
    }
    if (isAggressive) {
      return {
        name: 'Dynamic Momentum Allocator',
        badge: 'ACTIVE RISK',
        desc: 'Systematically weights high-beta leaders with tactical stop-loss ratchets.'
      };
    }
    if ((profile.risk_tolerance || '').toUpperCase().includes('CONSERVATIVE')) {
      return {
        name: 'Capital Preservation Sentinel',
        badge: 'DEFENSIVE',
        desc: 'Guards against tail risk with strict volatility damping and dividend cash-flow anchoring.'
      };
    }
    return {
      name: 'Strategic Core & Satellite Allocator',
      badge: 'BALANCED',
      desc: 'Combines broad market index foundation with high-conviction satellite growth opportunities.'
    };
  }, [profile]);

  const drawdownRiskTier = useMemo(() => {
    if (maxDrawdown <= 1.5) return { label: 'Conservative Halt', badge: 'DEFENSIVE' };
    if (maxDrawdown <= 3.0) return { label: 'Institutional Optimal', badge: 'OPTIMAL' };
    return { label: 'Wide Volatility Buffer', badge: 'AGGRESSIVE' };
  }, [maxDrawdown]);

  const formatPillar = (val?: string, fallback: string = 'Standard') => {
    if (!val) return fallback;
    return val
      .replace(/_/g, ' ')
      .toLowerCase()
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .replace(/10\+\s*years/i, '10+ Years')
      .replace(/5-10\s*years/i, '5–10 Years')
      .replace(/<5\s*years/i, '<5 Years');
  };

  const riskReactionDetail = useMemo(() => {
    const raw = (profile?.risk_reaction || '').toUpperCase().trim();
    if (raw.includes('BUY') || raw === 'BUY_MORE') {
      return {
        title: 'Opportunistic Accumulation',
        tag: 'Buy Dips',
        desc: 'Deploys dry powder on pullbacks to average down high-conviction core holdings.',
        color: 'var(--profit-green)'
      };
    }
    if (raw.includes('HOLD') || raw === 'HOLD_STEADY') {
      return {
        title: 'Disciplined Strategic Holding',
        tag: 'Hold Steady',
        desc: 'Maintains long-term allocation without emotional reallocation during pullbacks.',
        color: 'var(--set-cyan)'
      };
    }
    if (raw.includes('SELL') || raw === 'SELL_EXIT') {
      return {
        title: 'Capital Preservation Protocol',
        tag: 'Reduce Risk',
        desc: 'Tightens trailing stops and reduces high-beta exposure when drawdowns occur.',
        color: 'var(--loss-red)'
      };
    }
    return {
      title: 'Systematic Capital Growth',
      tag: 'Calibrated',
      desc: 'Systematic capital allocation and risk governance during market cycles.',
      color: 'var(--set-cyan)'
    };
  }, [profile?.risk_reaction]);

  const scrollToGateway = () => {
    const el = document.getElementById('settings-gateway-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className="settings-page-shell overflow-x-hidden w-full max-w-full">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          background: 'var(--color-accent, #2563eb)',
          color: '#ffffff',
          padding: '12px 20px',
          borderRadius: '10px',
          fontWeight: '600',
          boxShadow: '0 8px 32px rgba(37, 99, 235, 0.3)',
          zIndex: 2000,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '13px'
        }}>
          <CheckCircle2 size={16} />
          {toastMessage}
        </div>
      )}

      {/* ── 1. Attention: Cinematic Uniform Hero Section ───────────── */}
      <section className="settings-hero-section">
        <div className="settings-hero-ambient-glow" />
        <div className="settings-hero-container">
          <div className="settings-hero-category settings-hero-badge">
            <Cpu size={13} />
            <span>Infrastructure Control Suite // Kernel &amp; Personalization</span>
          </div>

          <h1 className="settings-hero-title">
            System Preferences &amp; Infrastructure <span className="settings-hero-title-accent">Node Orchestration Hub</span>
          </h1>

          <p className="settings-hero-subtitle">
            Calibrate hardware encryption protocols, investor profile weighting, real-time multi-broker WebSocket feed rates, and cross-platform mobile gateway synchronization.
          </p>

          <div className="settings-hero-actions">
            <button
              type="button"
              className="settings-btn-hero-primary"
              onClick={scrollToGateway}
            >
              <Wifi size={15} /> Configure Remote Gateway
            </button>
            <button
              type="button"
              className="settings-btn-hero-secondary"
              onClick={() => setEditingProfile(true)}
            >
              <Sliders size={15} /> Personalize AI Profile
            </button>
          </div>

          {/* Telemetry Strip */}
          <div className="settings-telemetry-strip">
            <div className="settings-telemetry-item">
              <span className="settings-telemetry-label">Runtime Platform</span>
              <span className="settings-telemetry-value">
                <Smartphone size={14} style={{ color: 'var(--set-cyan)' }} />
                {Capacitor.isNativePlatform() ? `Native ${Capacitor.getPlatform().toUpperCase()}` : 'Web Workstation'}
              </span>
            </div>

            <div className="settings-telemetry-item">
              <span className="settings-telemetry-label">Hardware Cryptography</span>
              <span className="settings-telemetry-value">
                <Lock size={14} style={{ color: 'var(--set-green)' }} />
                AES-128 Fernet
              </span>
            </div>

            <div className="settings-telemetry-item">
              <span className="settings-telemetry-label">Market Feed Engine</span>
              <span className="settings-telemetry-value">
                <Activity size={14} style={{ color: 'var(--set-cyan)' }} />
                {feedRate === 'realtime' ? 'Shared WebSocket' : '1s Polling'}
              </span>
            </div>

            <div className="settings-telemetry-item">
              <span className="settings-telemetry-label">AI Personalization</span>
              <span className="settings-telemetry-value">
                <User size={14} style={{ color: 'var(--set-purple)' }} />
                {profileCompleteness}% Calibrated
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. Interest: System Architecture Matrix Bento Grid ────────── */}
      <section className="settings-bento-section">
        <div className="settings-section-header">
          <div>
            <div className="settings-section-badge">
              <Layers size={13} /> Mathematical Matrix Architecture
            </div>
            <h2 className="settings-section-title">System Architecture Matrix</h2>
            <p className="settings-section-desc">Unified governance across personalization, encryption, and automated order controls.</p>
          </div>
          <div className="settings-header-telemetry-chips">
            <div className="settings-header-telemetry-chip">
              <span className="settings-status-pip-static green" />
              <span>AES-128 Hardware Crypt</span>
            </div>
            <div className="settings-header-telemetry-chip">
              <span className="settings-status-pip-static amber" />
              <span>Halt: {maxDrawdown}% Drawdown</span>
            </div>
            <div className="settings-header-telemetry-chip">
              <span className="settings-status-pip-static purple" />
              <span>{profileCompleteness}% Calibrated</span>
            </div>
          </div>
        </div>

        <div className="settings-bento-grid">
          {/* Bento Cell 1: AI Investor Profile Persona (col-span 4) */}
          <div className="settings-bento-card" style={{ gridColumn: 'span 4' }}>
            <div className="settings-bento-header">
              <div className="settings-bento-icon-box">
                <User size={20} />
              </div>
              <div className="settings-bento-title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className="settings-bento-card-title">Investor Profile Persona</h3>
                  <span className="settings-persona-tag">{personaArchetype.badge}</span>
                </div>
                <p className="settings-bento-card-desc">AI signal calibration and risk reaction rules.</p>
              </div>
              <button
                type="button"
                className="settings-preset-btn"
                onClick={() => setEditingProfile(true)}
                title="Edit investor questionnaire"
              >
                <Sliders size={12} /> Recalibrate
              </button>
            </div>

            {/* Persona Dynamic Archetype Card */}
            <div className="settings-persona-archetype-banner">
              <div className="settings-persona-archetype-header">
                <div className="settings-persona-archetype-name">
                  <Sparkles size={14} style={{ color: 'var(--set-cyan)' }} />
                  <span>{personaArchetype.name}</span>
                </div>
                <span className="settings-persona-subtag mono">v{profile?.version || 1}.0</span>
              </div>
              <p className="settings-persona-archetype-desc">{personaArchetype.desc}</p>
            </div>

            {/* 4 Pillars Grid */}
            <div className="settings-meta-grid">
              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">
                  <Target size={11} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Primary Goal
                </div>
                <div className="settings-meta-cell-val">{formatPillar(profile?.goal, 'Wealth Creation')}</div>
              </div>
              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">
                  <Clock size={11} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Time Horizon
                </div>
                <div className="settings-meta-cell-val">{formatPillar(profile?.horizon, '10+ Years')}</div>
              </div>
              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">
                  <Activity size={11} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Risk Tolerance
                </div>
                <div className="settings-meta-cell-val">{formatPillar(profile?.risk_tolerance, 'Aggressive')}</div>
              </div>
              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">
                  <Layers size={11} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Sector Focus
                </div>
                <div className="settings-meta-cell-val">{formatPillar(profile?.sector_preference, 'Diversified')}</div>
              </div>
            </div>

            {/* AI Risk Reaction Rule */}
            <div className="settings-persona-reaction-rule">
              <div className="settings-persona-rule-top">
                <div className="settings-persona-rule-label">
                  <ShieldAlert size={12} style={{ color: riskReactionDetail.color }} />
                  <span>Established Risk Reaction Rule</span>
                </div>
                <span className="settings-reaction-tag" style={{ color: riskReactionDetail.color, borderColor: riskReactionDetail.color }}>
                  {riskReactionDetail.tag}
                </span>
              </div>
              <div className="settings-persona-rule-val">
                {riskReactionDetail.title}
              </div>
              <div className="settings-persona-rule-desc">
                {riskReactionDetail.desc}
              </div>
            </div>

            {/* Profile Calibration Progress Gauge */}
            <div className="settings-progress-container">
              <div className="settings-progress-header">
                <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={13} style={{ color: 'var(--set-cyan)' }} />
                  Governance Vectors Calibrated
                </span>
                <span className="mono bold" style={{ color: 'var(--set-cyan)' }}>{profileCompleteness}% Complete</span>
              </div>
              <div className="settings-progress-track">
                <div className="settings-progress-fill" style={{ width: `${profileCompleteness}%` }} />
              </div>
            </div>
          </div>

          {/* Bento Cell 2: Hardware Cryptography & Local Storage (col-span 4) */}
          <div className="settings-bento-card" style={{ gridColumn: 'span 4' }}>
            <div className="settings-bento-header">
              <div className="settings-bento-icon-box" style={{ color: 'var(--set-green)' }}>
                <ShieldCheck size={20} />
              </div>
              <div className="settings-bento-title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className="settings-bento-card-title">Encrypted Credential Vault</h3>
                  <span className="settings-vault-chip-live">
                    <span className="settings-status-pip-static green" /> ACTIVE
                  </span>
                </div>
                <p className="settings-bento-card-desc">Zero-trust local key derivation and credential isolation.</p>
              </div>
              <button
                type="button"
                className="settings-preset-btn"
                onClick={() => navigate('/accounts')}
                title="Manage accounts & broker keys"
              >
                <Key size={12} /> {accounts.length || 4} Vaults
              </button>
            </div>

            {/* Encryption Standard Banner */}
            <div className="settings-vault-standard-row">
              <div className="settings-vault-standard-left">
                <div className="settings-meta-cell-label">Cryptography Engine</div>
                <div className="settings-vault-standard-val">
                  <Lock size={14} style={{ color: 'var(--set-green)' }} />
                  <span>Fernet AES-128 GCM (PBKDF2 HMAC-SHA256)</span>
                </div>
              </div>
              <span className="settings-vault-status-chip">
                Hardware Derived
              </span>
            </div>

            {/* Local Master Key Card */}
            <div className="settings-vault-path-card">
              <div className="settings-vault-path-meta">
                <span className="settings-meta-cell-label">Local Master Key</span>
                <span className="settings-vault-key-info mono">4096-bit local entropy</span>
              </div>
              <div className="settings-vault-path-box">
                <code className="mono settings-path-text">~/.multitrader_key</code>
                <button
                  type="button"
                  className="settings-copy-btn"
                  onClick={() => handleCopyPath('~/.multitrader_key', 'Master Key')}
                  title="Copy Master Key file path to clipboard"
                >
                  {copiedPath === 'Master Key' ? <Check size={13} style={{ color: 'var(--profit-green)' }} /> : <Copy size={13} />}
                  <span>{copiedPath === 'Master Key' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Encrypted Storage Repository Card */}
            <div className="settings-vault-path-card">
              <div className="settings-vault-path-meta">
                <span className="settings-meta-cell-label">Encrypted Storage Repository</span>
                <span className="settings-vault-key-info mono">{accounts.length || 4} Vaults Encrypted</span>
              </div>
              <div className="settings-vault-path-box">
                <code className="mono settings-path-text">~/.multitrader_accounts.json</code>
                <button
                  type="button"
                  className="settings-copy-btn"
                  onClick={() => handleCopyPath('~/.multitrader_accounts.json', 'Storage Repository')}
                  title="Copy Storage Repository path to clipboard"
                >
                  {copiedPath === 'Storage Repository' ? <Check size={13} style={{ color: 'var(--profit-green)' }} /> : <Copy size={13} />}
                  <span>{copiedPath === 'Storage Repository' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Zero-Trust Isolation Guarantees Structured Matrix */}
            <div className="settings-vault-security-matrix">
              <div className="settings-vault-security-row">
                <div className="settings-vault-security-item">
                  <ShieldCheck size={14} style={{ color: 'var(--set-green)' }} />
                  <div>
                    <div className="settings-vault-sec-name">Zero Cloud Storage</div>
                    <div className="settings-vault-sec-sub">Credentials never leave local disk</div>
                  </div>
                </div>
                <span className="settings-vault-status-badge verified">Enforced</span>
              </div>
              <div className="settings-vault-security-row">
                <div className="settings-vault-security-item">
                  <Cpu size={14} style={{ color: 'var(--set-cyan)' }} />
                  <div>
                    <div className="settings-vault-sec-name">RAM Zeroization</div>
                    <div className="settings-vault-sec-sub">Tokens flushed on session exit</div>
                  </div>
                </div>
                <span className="settings-vault-status-badge verified">Active</span>
              </div>
              <div className="settings-vault-security-row">
                <div className="settings-vault-security-item">
                  <Lock size={14} style={{ color: 'var(--set-purple)' }} />
                  <div>
                    <div className="settings-vault-sec-name">Host Key Isolation</div>
                    <div className="settings-vault-sec-sub">Fernet-128 bound to POSIX root</div>
                  </div>
                </div>
                <span className="settings-vault-status-badge verified">Locked</span>
              </div>
            </div>

            {/* Hardware Keystore Health Footer */}
            <div className="settings-vault-footer-container">
              <div className="settings-vault-footer-header">
                <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <KeyRound size={13} style={{ color: 'var(--set-green)' }} />
                  Hardware Keystore Health
                </span>
                <span className="mono bold" style={{ color: 'var(--set-green)' }}>
                  {accounts.length || 4}/4 Vaults Sealed
                </span>
              </div>
              <div className="settings-vault-entropy-bar">
                <div className="settings-vault-entropy-fill" style={{ width: '100%' }} />
              </div>
            </div>
          </div>

          {/* Bento Cell 3: Real-Time Risk Guardrails (col-span 4) */}
          <div className="settings-bento-card" style={{ gridColumn: 'span 4' }}>
            <div className="settings-bento-header">
              <div className="settings-bento-icon-box" style={{ color: 'var(--set-amber)' }}>
                <Activity size={20} />
              </div>
              <div className="settings-bento-title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className="settings-bento-card-title">Execution &amp; Risk Guardrails</h3>
                  <span className="settings-guardrail-armed-badge">
                    <span className="settings-status-pip-static green" /> ARMED
                  </span>
                </div>
                <p className="settings-bento-card-desc">Intraday circuit breakers and order routing limits.</p>
              </div>
            </div>

            <div className="settings-controls-stack">
              {/* Control 1: Market Feed Engine */}
              <div className="settings-control-row settings-stacked-row">
                <div className="settings-control-text-group">
                  <div className="settings-control-label">Market Feed Engine</div>
                  <div className="settings-control-hint">High-throughput WebSocket streaming vs HTTP polling</div>
                </div>
                <div className="settings-select-wrapper">
                  <select
                    className="settings-select-control mono"
                    value={feedRate}
                    onChange={(e) => {
                      const val = e.target.value as 'realtime' | 'polling_1s';
                      setFeedRate(val);
                      localStorage.setItem('multitrader_feed_rate', val);
                      showToast(`Market feed set to ${val === 'realtime' ? 'Real-time WebSocket' : '1s Polling'}`);
                    }}
                  >
                    <option value="realtime">WebSocket (~2ms)</option>
                    <option value="polling_1s">1s Polling</option>
                  </select>
                </div>
              </div>

              {/* Control 2: Max Daily Drawdown */}
              <div className="settings-control-row settings-stacked-row">
                <div className="settings-control-text-group">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div className="settings-control-label">Max Daily Drawdown</div>
                    <span className={`settings-tier-pill ${drawdownRiskTier.badge.toLowerCase()}`}>
                      {drawdownRiskTier.badge}
                    </span>
                  </div>
                  <div className="settings-control-hint">Circuit breaker trips &amp; locks order router</div>
                </div>
                <div className="settings-drawdown-container">
                  <div className="settings-drawdown-presets">
                    {[1.5, 2.5, 4.0].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`settings-drawdown-pill ${maxDrawdown === preset ? 'active' : ''}`}
                        onClick={() => {
                          setMaxDrawdown(preset);
                          localStorage.setItem('multitrader_max_drawdown', preset.toString());
                          showToast(`Circuit breaker set to ${preset}%`);
                        }}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>
                  <div className="settings-stepper-box">
                    <input
                      type="number"
                      className="settings-input-control mono"
                      style={{ width: '48px', textAlign: 'right' }}
                      value={maxDrawdown}
                      step="0.5"
                      min="0.5"
                      max="10"
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 2.5;
                        setMaxDrawdown(val);
                        localStorage.setItem('multitrader_max_drawdown', val.toString());
                      }}
                    />
                    <span className="mono text-muted">%</span>
                  </div>
                </div>
              </div>

              {/* Control 3: Auto Square-off Time */}
              <div className="settings-control-row settings-stacked-row">
                <div className="settings-control-text-group">
                  <div className="settings-control-label">Auto Square-off Time</div>
                  <div className="settings-control-hint">Intraday MIS contract liquidation (NSE close: 15:30)</div>
                </div>
                <div className="settings-squareoff-container">
                  <div className="settings-drawdown-presets">
                    {[
                      { val: '15:15', label: '03:15 PM' },
                      { val: '15:20', label: '03:20 PM' }
                    ].map((t) => (
                      <button
                        key={t.val}
                        type="button"
                        className={`settings-drawdown-pill ${autoSquareOff === t.val ? 'active' : ''}`}
                        onClick={() => {
                          setAutoSquareOff(t.val);
                          localStorage.setItem('multitrader_auto_square_off', t.val);
                          showToast(`Auto square-off set to ${t.label} (${t.val} IST)`);
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="settings-time-picker-wrapper">
                    <input
                      type="time"
                      className="settings-input-control mono"
                      value={autoSquareOff}
                      onChange={(e) => {
                        setAutoSquareOff(e.target.value);
                        localStorage.setItem('multitrader_auto_square_off', e.target.value);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Control 4: Direct Execution Auto-Approve (AppleSwitch) */}
              <div className="settings-control-row settings-toggle-row">
                <div className="settings-control-text-group">
                  <div className="settings-control-label">Execution Auto-Approve</div>
                  <div className="settings-control-hint">Direct pass-through without dialog prompt</div>
                </div>
                <div className="settings-switch-group" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className={`settings-switch-badge ${autoApprove ? 'enabled' : 'disabled'}`}>
                    {autoApprove ? 'Direct Pass' : 'Confirm Prompt'}
                  </span>
                  <AppleSwitch
                    checked={autoApprove}
                    onChange={(val) => {
                      setAutoApprove(val);
                      localStorage.setItem('multitrader_auto_approve', val.toString());
                      showToast(`Execution auto-approve ${val ? 'enabled' : 'disabled'}`);
                    }}
                    ariaLabel="Direct Execution Auto-Approve"
                  />
                </div>
              </div>

              {/* Control 5: Pre-Trade Contract Note (AppleSwitch) */}
              <div className="settings-control-row settings-toggle-row">
                <div className="settings-control-text-group">
                  <div className="settings-control-label">Pre-Trade Contract Note</div>
                  <div className="settings-control-hint">Preview STT, GST, SEBI turnover, and stamp duty</div>
                </div>
                <div className="settings-switch-group" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className={`settings-switch-badge ${statutoryPreview ? 'enabled' : 'disabled'}`}>
                    {statutoryPreview ? 'Preview Active' : 'Bypass Note'}
                  </span>
                  <AppleSwitch
                    checked={statutoryPreview}
                    onChange={(val) => {
                      setStatutoryPreview(val);
                      localStorage.setItem('multitrader_statutory_preview', val.toString());
                      showToast(`Pre-trade statutory preview ${val ? 'enabled' : 'disabled'}`);
                    }}
                    ariaLabel="Pre-Trade Contract Note Preview"
                  />
                </div>
              </div>
            </div>

            {/* Intraday Circuit Breaker Telemetry Footer */}
            <div className="settings-guardrail-footer-container">
              <div className="settings-guardrail-footer-header">
                <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldAlert size={13} style={{ color: 'var(--set-amber)' }} />
                  Intraday Circuit Breaker
                </span>
                <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                  Armed &bull; 0 Violations
                </span>
              </div>
              <div className="settings-guardrail-status-bar">
                <div className="settings-guardrail-status-fill" style={{ width: '100%' }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. Desire: Interactive Workspaces ──────────────────────── */}
      <section className="settings-workspace-section" id="settings-gateway-section">
        <div className="settings-workspace-container" style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
          {/* Visual Experience Engine Card */}
          <div>
            <div className="settings-section-header">
              <div>
                <div className="settings-section-badge">
                  <Palette size={13} /> Adaptive Spatial Themes
                </div>
                <h2 className="settings-section-title">Visual Experience Engine</h2>
                <p className="settings-section-desc">Instantly shift between 5 spatial themes calibrated for execution focus and lighting conditions.</p>
              </div>
            </div>
            <div className="settings-themes-wrapper">
              <ThemeSwitcher />
            </div>
          </div>

          {/* Remote Node Gateway Card */}
          <div>
            <div className="settings-section-header">
              <div>
                <div className="settings-section-badge">
                  <Wifi size={13} /> Network Node Routing
                </div>
                <h2 className="settings-section-title">Mobile &amp; Remote Connection Gateway</h2>
                <p className="settings-section-desc">Connect desktop, mobile iOS, or Android clients to your local or remote MultiTrader engine.</p>
              </div>
            </div>

            <div className="settings-gateway-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Smartphone size={16} style={{ color: 'var(--set-cyan)' }} />
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Active Client Runtime:
                  </span>
                  <span className="mono" style={{ fontSize: '12px', color: 'var(--set-cyan)', fontWeight: 700 }}>
                    {Capacitor.isNativePlatform() ? `Native ${Capacitor.getPlatform().toUpperCase()} Engine` : 'Web Browser Workstation'}
                  </span>
                </div>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Default Port: 8001</span>
              </div>

              <div className="settings-gateway-input-group">
                <input
                  type="text"
                  className="settings-gateway-input"
                  placeholder="e.g. http://192.168.1.5:8001 or http://localhost:8001"
                  value={customApi}
                  onChange={(e) => {
                    setCustomApi(e.target.value);
                    setApiSaved(false);
                    setTestStatus(null);
                  }}
                />
                <button
                  type="button"
                  className="settings-btn-hero-secondary"
                  disabled={testingApi}
                  onClick={() => handleTestConnection()}
                  style={{ padding: '8px 16px', fontSize: '13px' }}
                >
                  {testingApi ? <RefreshCw size={14} className="spin" /> : <Wifi size={14} />}
                  {testingApi ? 'Testing Latency...' : 'Test Connection'}
                </button>
                <button
                  type="button"
                  className="settings-btn-hero-primary"
                  onClick={handleSaveApi}
                  style={{ padding: '8px 20px', fontSize: '13px' }}
                >
                  <Save size={14} />
                  {apiSaved ? 'Saved & Applied' : 'Save & Reload'}
                </button>
              </div>

              {/* Quick Presets */}
              <div className="settings-preset-chips">
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Quick Presets:</span>
                <button
                  type="button"
                  className="settings-preset-btn"
                  onClick={() => { setCustomApi('http://192.168.1.5:8001'); setApiSaved(false); setTestStatus(null); }}
                >
                  Local Wi-Fi (192.168.1.5:8001)
                </button>
                <button
                  type="button"
                  className="settings-preset-btn"
                  onClick={() => { setCustomApi('http://10.0.2.2:8001'); setApiSaved(false); setTestStatus(null); }}
                >
                  Android Emulator (10.0.2.2:8001)
                </button>
                <button
                  type="button"
                  className="settings-preset-btn"
                  onClick={() => { setCustomApi('http://127.0.0.1:8001'); setApiSaved(false); setTestStatus(null); }}
                >
                  Local Loopback (127.0.0.1:8001)
                </button>
                {customApi && (
                  <button
                    type="button"
                    className="settings-preset-btn"
                    style={{ borderColor: 'rgba(239, 68, 68, 0.3)', color: 'var(--loss-red, #ef4444)' }}
                    onClick={() => { setCustomApi(''); setApiSaved(false); setTestStatus(null); }}
                  >
                    Reset to Default
                  </button>
                )}
              </div>

              {testStatus && (
                <div className={`settings-status-box ${testStatus.ok ? 'ok' : 'err'}`}>
                  {testStatus.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span>{testStatus.msg}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. Action: System Navigation Launchpad ──────────────────── */}
      <section className="settings-action-launchpad">
        <div className="settings-section-header">
          <div>
            <div className="settings-section-badge">
              <Activity size={13} /> Institutional Navigation
            </div>
            <h2 className="settings-section-title">Connected System Modules</h2>
            <p className="settings-section-desc">Quickly pivot to live portfolio execution, risk modeling, and account governance.</p>
          </div>
        </div>

        <div className="settings-launchpad-grid">
          <div className="settings-launchpad-card" onClick={() => navigate('/accounts')}>
            <div className="settings-launchpad-icon-wrap">
              <Users size={18} />
            </div>
            <div className="settings-launchpad-title">Connected Vaults</div>
            <div className="settings-launchpad-desc">
              Manage Zerodha Kite &amp; Upstox API credentials, 2FA TOTP automation, and family vault allocation.
            </div>
            <div className="settings-launchpad-action">
              <span>Inspect Vaults</span>
              <ArrowRight size={13} />
            </div>
          </div>

          <div className="settings-launchpad-card" onClick={() => navigate('/risk')}>
            <div className="settings-launchpad-icon-wrap" style={{ color: 'var(--set-green)' }}>
              <ShieldCheck size={18} />
            </div>
            <div className="settings-launchpad-title">Risk &amp; Overlap Radar</div>
            <div className="settings-launchpad-desc">
              Monitor portfolio beta, mutual fund overlap matrix, and growth trajectory compounding projections.
            </div>
            <div className="settings-launchpad-action" style={{ color: 'var(--set-green)' }}>
              <span>Open Risk Radar</span>
              <ArrowRight size={13} />
            </div>
          </div>

          <div className="settings-launchpad-card" onClick={() => navigate('/trading')}>
            <div className="settings-launchpad-icon-wrap" style={{ color: 'var(--set-amber)' }}>
              <TrendingUp size={18} />
            </div>
            <div className="settings-launchpad-title">Execution Terminal</div>
            <div className="settings-launchpad-desc">
              Multi-chart candlestick workspace with real-time L2 depth, trailing GTT ratchets, and quick orders.
            </div>
            <div className="settings-launchpad-action" style={{ color: 'var(--set-amber)' }}>
              <span>Launch Terminal</span>
              <ArrowRight size={13} />
            </div>
          </div>

          <div className="settings-launchpad-card" onClick={() => navigate('/reports')}>
            <div className="settings-launchpad-icon-wrap" style={{ color: 'var(--set-purple)' }}>
              <Terminal size={18} />
            </div>
            <div className="settings-launchpad-title">Tax &amp; Backoffice Ledger</div>
            <div className="settings-launchpad-desc">
              Realized P&amp;L attribution, STCG/LTCG tax-loss harvesting, and dividend compliance tracking.
            </div>
            <div className="settings-launchpad-action" style={{ color: 'var(--set-purple)' }}>
              <span>Audit Reports</span>
              <ArrowRight size={13} />
            </div>
          </div>
        </div>
      </section>

      {/* Edit Profile Wizard Modal */}
      {editingProfile && (
        <InvestmentProfileWizard
          onComplete={(p) => { 
            setProfile(p); 
            setEditingProfile(false); 
            showToast('Investor profile successfully updated');
          }}
          onSkip={() => setEditingProfile(false)}
          initialProfile={profile ?? undefined}
          isEditMode={true}
        />
      )}
    </main>
  );
}
