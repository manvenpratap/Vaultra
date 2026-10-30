import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { ShieldCheck, Key, Lock, Users, User, Sliders, Smartphone } from 'lucide-react';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useProfile } from '../context/ProfileContext';
import { InvestmentProfileWizard } from '../components/InvestmentProfileWizard';

export function Settings() {
  const navigate = useNavigate();
  const { profile, setProfile } = useProfile();
  const [editingProfile, setEditingProfile] = useState(false);
  const [customApi, setCustomApi] = useState(() => localStorage.getItem('multitrader_api_base') || '');
  const [apiSaved, setApiSaved] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);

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
        setTestStatus({ ok: true, msg: `Vault Server connected successfully (${elapsed}ms)` });
      } else {
        setTestStatus({ ok: false, msg: `Server reached but returned HTTP ${status}` });
      }
    } catch (e: any) {
      setTestStatus({ ok: false, msg: `Could not reach ${url}. Verify Wi-Fi network & port 8001.` });
    } finally {
      setTestingApi(false);
    }
  };

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Theme Switcher Experience Card */}
      <div className="glass-card">
        <ThemeSwitcher />
      </div>

      {/* Investment Profile Card */}
      <div className="glass-card" style={{ borderTop: '2px solid var(--accent-cyan)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <span className="section-tag">Personalization</span>
            <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0 0 0' }}>
              <User size={20} style={{ color: 'var(--accent-cyan)' }} /> My Investment Profile
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px' }}>
              AI signals, targets, and news are personalised to your answers.
            </p>
          </div>
          <button className="btn-primary" onClick={() => setEditingProfile(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sliders size={14} /> Edit Profile
          </button>
        </div>

        {profile && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '16px' }}>
              {[
                { label: 'Goal', value: profile.goal?.replace(/_/g, ' ') },
                { label: 'Horizon', value: profile.horizon },
                { label: 'Risk Tolerance', value: profile.risk_tolerance },
                { label: 'Sector Focus', value: profile.sector_preference?.replace(/_/g, ' ') },
                { label: 'Monthly SIP Budget', value: profile.sip_budget },
                { label: 'On Market Drop', value: profile.risk_reaction?.replace(/_/g, ' ') },
              ].map(item => (
                <div key={item.label} style={{ background: 'rgba(0,0,0,0.2)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '4px' }}>{item.label}</div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{item.value || 'Not set'}</div>
                </div>
              ))}
            </div>
            
            {/* Completeness Bar */}
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '12px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Profile Completeness</span>
                <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  {Math.round([profile.goal, profile.horizon, profile.risk_tolerance, profile.sector_preference, profile.sip_budget, profile.risk_reaction].filter(Boolean).length / 6 * 100)}%
                </span>
              </div>
              <div style={{ height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ 
                  height: '100%', 
                  background: 'var(--accent-cyan)', 
                  width: `${Math.round([profile.goal, profile.horizon, profile.risk_tolerance, profile.sector_preference, profile.sip_budget, profile.risk_reaction].filter(Boolean).length / 6 * 100)}%`,
                  transition: 'width 0.5s ease-out'
                }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {editingProfile && (
        <InvestmentProfileWizard
          onComplete={(p) => { setProfile(p); setEditingProfile(false); }}
          onSkip={() => setEditingProfile(false)}
          initialProfile={profile ?? undefined}
          isEditMode={true}
        />
      )}

      <div className="grid grid-cols-2">
        {/* Credential Vault & Security Status */}
        <div className="glass-card" style={{ gridColumn: '1 / -1' }}>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">Security & Encryption</span>
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0 0 0' }}>
                <ShieldCheck size={20} style={{ color: 'var(--profit-green)' }} /> Encrypted Credential Vault
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                All passwords, secrets, and 2FA TOTP keys are encrypted at rest on your local machine using Fernet AES-128
              </p>
            </div>
            <button className="btn-primary" onClick={() => navigate('/accounts')} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Users size={16} /> Manage Family Credentials
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginTop: '16px' }}>
            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={12} /> Encryption Algorithm
              </div>
              <div className="mono" style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--profit-green)' }}>AES-128 (Fernet)</div>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Key size={12} /> Master Encryption Key
              </div>
              <div className="mono" style={{ fontSize: '13px', color: 'var(--accent-blue)' }}>~/.multitrader_key</div>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldCheck size={12} /> Encrypted Storage File
              </div>
              <div className="mono" style={{ fontSize: '13px', color: 'var(--accent-violet)' }}>~/.multitrader_accounts.json</div>
            </div>
          </div>
        </div>

        {/* General Settings */}
        <div className="glass-card">
          <h3 className="section-title" style={{ marginBottom: '24px', margin: 0 }}>General Settings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Market Feed Rate</span>
              <select style={{ width: 'auto', padding: '6px 12px' }}>
                <option>Real-time (Shared WebSocket)</option>
                <option>1 Second Polling</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Execution Auto-Approve</span>
              <input type="checkbox" defaultChecked />
            </div>
          </div>
        </div>
        
        {/* Risk Parameters */}
        <div className="glass-card">
          <h3 className="section-title" style={{ marginBottom: '24px', margin: 0 }}>Risk Parameters</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Max Daily Drawdown (%)</span>
              <input type="number" defaultValue={2.5} style={{ width: '80px', textAlign: 'right', padding: '6px 10px' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Auto Square-off Time</span>
              <input type="time" defaultValue="15:15" style={{ width: '120px', padding: '6px 10px' }} />
            </div>
          </div>
        </div>

        {/* Mobile & Remote Connection */}
        <div className="glass-card">
          <h3 className="section-title" style={{ marginBottom: '16px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Smartphone size={18} style={{ color: 'var(--accent-cyan)' }} /> Mobile & Remote Connection
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            MultiTrader iOS and Android builds connect seamlessly to your local or remote backend engine.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Runtime Platform</span>
              <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
                {Capacitor.isNativePlatform() ? `Native ${Capacitor.getPlatform().toUpperCase()}` : 'Web Workstation'}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Backend URL Endpoint (IP & Port)</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="e.g. http://192.168.1.5:8001"
                  value={customApi}
                  onChange={(e) => {
                    setCustomApi(e.target.value);
                    setApiSaved(false);
                    setTestStatus(null);
                  }}
                  style={{ flex: 1, minWidth: '220px', padding: '8px 12px', fontSize: '13px' }}
                />
                <button
                  className="btn-secondary"
                  disabled={testingApi}
                  style={{ padding: '8px 14px', fontSize: '12px' }}
                  onClick={() => handleTestConnection()}
                >
                  {testingApi ? 'Testing...' : 'Test Connection'}
                </button>
                <button
                  className="btn-primary"
                  style={{ padding: '8px 16px', fontSize: '13px' }}
                  onClick={() => {
                    if (customApi.trim()) {
                      localStorage.setItem('multitrader_api_base', customApi.trim());
                    } else {
                      localStorage.removeItem('multitrader_api_base');
                    }
                    setApiSaved(true);
                    setTimeout(() => window.location.reload(), 600);
                  }}
                >
                  {apiSaved ? 'Saved!' : 'Save'}
                </button>
              </div>

              {/* Quick Presets */}
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', alignSelf: 'center' }}>Presets:</span>
                <button
                  type="button"
                  className="badge-tag"
                  style={{ fontSize: '11px', cursor: 'pointer', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '4px', color: 'var(--text-secondary)' }}
                  onClick={() => { setCustomApi('http://192.168.1.5:8001'); setApiSaved(false); setTestStatus(null); }}
                >
                  Local Wi-Fi (192.168.1.5:8001)
                </button>
                <button
                  type="button"
                  className="badge-tag"
                  style={{ fontSize: '11px', cursor: 'pointer', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '4px', color: 'var(--text-secondary)' }}
                  onClick={() => { setCustomApi('http://10.0.2.2:8001'); setApiSaved(false); setTestStatus(null); }}
                >
                  Emulator (10.0.2.2:8001)
                </button>
                {customApi && (
                  <button
                    type="button"
                    className="badge-tag"
                    style={{ fontSize: '11px', cursor: 'pointer', background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.2)', padding: '2px 8px', borderRadius: '4px', color: 'var(--loss-red)' }}
                    onClick={() => { setCustomApi(''); setApiSaved(false); setTestStatus(null); }}
                  >
                    Reset
                  </button>
                )}
              </div>

              {testStatus && (
                <div style={{
                  marginTop: '8px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  background: testStatus.ok ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)',
                  border: `1px solid ${testStatus.ok ? 'var(--profit-green)' : 'var(--loss-red)'}`,
                  color: testStatus.ok ? 'var(--profit-green)' : 'var(--loss-red)'
                }}>
                  {testStatus.msg}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
