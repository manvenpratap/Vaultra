import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Key, Lock, Users } from 'lucide-react';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function Settings() {
  const navigate = useNavigate();

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Theme Switcher Experience Card */}
      <div className="glass-card" style={{ borderLeft: '4px solid var(--accent-cyan)' }}>
        <ThemeSwitcher />
      </div>

      <div className="grid grid-cols-2">
        {/* Credential Vault & Security Status */}
        <div className="glass-card" style={{ gridColumn: '1 / -1', borderLeft: '4px solid var(--profit-green)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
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
          <h3 style={{ marginBottom: '24px' }}>General Settings</h3>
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
          <h3 style={{ marginBottom: '24px' }}>Risk Parameters</h3>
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
      </div>
    </div>
  );
}
