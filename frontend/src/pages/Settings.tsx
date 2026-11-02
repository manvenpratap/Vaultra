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
  Percent,
  Palette
} from 'lucide-react';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useProfile } from '../context/ProfileContext';
import { InvestmentProfileWizard } from '../components/InvestmentProfileWizard';
import './Settings.css';

export function Settings() {
  const navigate = useNavigate();
  const { profile, setProfile } = useProfile();
  const [editingProfile, setEditingProfile] = useState(false);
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
    return localStorage.getItem('multitrader_auto_approve') !== 'false';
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

      {/* ── 2. Interest: Gapless Bento Grid ────────────────────────── */}
      <section className="settings-bento-section">
        <div className="settings-section-header">
          <div>
            <div className="settings-section-badge">
              <Layers size={13} /> Mathematical Matrix Architecture
            </div>
            <h2 className="settings-section-title">System Architecture Matrix</h2>
            <p className="settings-section-desc">Unified governance across personalization, encryption, and automated order controls.</p>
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
                <h3 className="settings-bento-card-title">Investor Profile Persona</h3>
                <p className="settings-bento-card-desc">AI signal calibration and risk reaction rules.</p>
              </div>
              <button
                type="button"
                className="settings-preset-btn"
                onClick={() => setEditingProfile(true)}
                title="Edit investor questionnaire"
              >
                <Sliders size={12} /> Edit
              </button>
            </div>

            {profile ? (
              <div className="settings-meta-grid">
                <div className="settings-meta-cell">
                  <div className="settings-meta-cell-label">Primary Goal</div>
                  <div className="settings-meta-cell-val">{profile.goal?.replace(/_/g, ' ') || 'Growth'}</div>
                </div>
                <div className="settings-meta-cell">
                  <div className="settings-meta-cell-label">Horizon</div>
                  <div className="settings-meta-cell-val">{profile.horizon || '5+ Years'}</div>
                </div>
                <div className="settings-meta-cell">
                  <div className="settings-meta-cell-label">Risk Tolerance</div>
                  <div className="settings-meta-cell-val">{profile.risk_tolerance || 'Moderate'}</div>
                </div>
                <div className="settings-meta-cell">
                  <div className="settings-meta-cell-label">Sector Focus</div>
                  <div className="settings-meta-cell-val">{profile.sector_preference?.replace(/_/g, ' ') || 'Diversified'}</div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                Profile not yet configured. Complete the investment wizard to personalize targets.
              </div>
            )}

            <div className="settings-progress-container">
              <div className="settings-progress-header">
                <span style={{ color: 'var(--text-secondary)' }}>Profile Completeness</span>
                <span className="mono" style={{ color: 'var(--set-cyan)', fontWeight: 700 }}>{profileCompleteness}%</span>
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
                <h3 className="settings-bento-card-title">Encrypted Credential Vault</h3>
                <p className="settings-bento-card-desc">Zero-trust local key derivation and credential isolation.</p>
              </div>
              <button
                type="button"
                className="settings-preset-btn"
                onClick={() => navigate('/accounts')}
                title="Manage accounts & broker keys"
              >
                <Users size={12} /> Accounts
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
              <div className="settings-meta-cell" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="settings-meta-cell-label">Encryption Standard</div>
                  <div className="settings-meta-cell-val" style={{ color: 'var(--set-green)' }}>Fernet AES-128 GCM</div>
                </div>
                <Lock size={16} style={{ color: 'var(--set-green)' }} />
              </div>

              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">Local Master Key</div>
                <div className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  ~/.multitrader_key
                </div>
              </div>

              <div className="settings-meta-cell">
                <div className="settings-meta-cell-label">Encrypted Storage Repository</div>
                <div className="mono" style={{ fontSize: '12px', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  ~/.multitrader_accounts.json
                </div>
              </div>
            </div>

            <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
              Broker API secrets, access tokens, and TOTP seeds never touch external cloud servers.
            </p>
          </div>

          {/* Bento Cell 3: Real-Time Risk Guardrails (col-span 4) */}
          <div className="settings-bento-card" style={{ gridColumn: 'span 4' }}>
            <div className="settings-bento-header">
              <div className="settings-bento-icon-box" style={{ color: 'var(--set-amber)' }}>
                <Activity size={20} />
              </div>
              <div className="settings-bento-title-group">
                <h3 className="settings-bento-card-title">Execution &amp; Risk Guardrails</h3>
                <p className="settings-bento-card-desc">Intraday circuit breakers and order routing limits.</p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div className="settings-control-row">
                <div>
                  <div className="settings-control-label">Market Feed Rate</div>
                  <div className="settings-control-hint">Shared WebSocket vs HTTP poll</div>
                </div>
                <select
                  className="settings-select-control"
                  value={feedRate}
                  onChange={(e) => {
                    const val = e.target.value as 'realtime' | 'polling_1s';
                    setFeedRate(val);
                    localStorage.setItem('multitrader_feed_rate', val);
                    showToast(`Market feed set to ${val === 'realtime' ? 'Real-time WebSocket' : '1s Polling'}`);
                  }}
                >
                  <option value="realtime">Real-time (Shared WebSocket)</option>
                  <option value="polling_1s">1 Second Polling</option>
                </select>
              </div>

              <div className="settings-control-row">
                <div>
                  <div className="settings-control-label">Max Daily Drawdown</div>
                  <div className="settings-control-hint">Circuit breaker halt trigger</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="number"
                    className="settings-input-control"
                    style={{ width: '64px', textAlign: 'right' }}
                    value={maxDrawdown}
                    step="0.5"
                    min="1"
                    max="10"
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 2.5;
                      setMaxDrawdown(val);
                      localStorage.setItem('multitrader_max_drawdown', val.toString());
                    }}
                  />
                  <Percent size={13} style={{ color: 'var(--text-muted)' }} />
                </div>
              </div>

              <div className="settings-control-row">
                <div>
                  <div className="settings-control-label">Auto Square-off Time</div>
                  <div className="settings-control-hint">End-of-day intraday liquidation</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input
                    type="time"
                    className="settings-input-control"
                    value={autoSquareOff}
                    onChange={(e) => {
                      setAutoSquareOff(e.target.value);
                      localStorage.setItem('multitrader_auto_square_off', e.target.value);
                    }}
                  />
                  <Clock size={13} style={{ color: 'var(--text-muted)' }} />
                </div>
              </div>

              <div className="settings-control-row">
                <div>
                  <div className="settings-control-label">Execution Auto-Approve</div>
                  <div className="settings-control-hint">Direct pass-through without dialog</div>
                </div>
                <input
                  type="checkbox"
                  className="settings-toggle-control"
                  checked={autoApprove}
                  onChange={(e) => {
                    setAutoApprove(e.target.checked);
                    localStorage.setItem('multitrader_auto_approve', e.target.checked.toString());
                    showToast(`Execution auto-approve ${e.target.checked ? 'enabled' : 'disabled'}`);
                  }}
                />
              </div>

              <div className="settings-control-row">
                <div>
                  <div className="settings-control-label">Pre-Trade Contract Note</div>
                  <div className="settings-control-hint">Preview STT, GST, and Stamp Duty</div>
                </div>
                <input
                  type="checkbox"
                  className="settings-toggle-control"
                  checked={statutoryPreview}
                  onChange={(e) => {
                    setStatutoryPreview(e.target.checked);
                    localStorage.setItem('multitrader_statutory_preview', e.target.checked.toString());
                    showToast(`Pre-trade statutory preview ${e.target.checked ? 'enabled' : 'disabled'}`);
                  }}
                />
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
            <div className="settings-gateway-card">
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
