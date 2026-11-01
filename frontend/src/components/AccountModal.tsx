import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Account } from '../types';
import { X, Eye, EyeOff, Key, Lock, User, Percent, Tag, CheckCircle2, AlertTriangle, RefreshCw, Copy, MapPin, FlaskConical } from 'lucide-react';
import { testAccountCredentials } from '../utils/api';
import { BrokerLogo } from './BrokerLogo';
import { useAppModal } from '../context/AppModalContext';
import './AccountModal.css';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (accountData: any) => Promise<void>;
  accountToEdit?: Account | null;
}

export function AccountModal({ isOpen, onClose, onSave, accountToEdit }: AccountModalProps) {
  const { showSuccess, showError } = useAppModal();
  const [broker, setBroker] = useState<'zerodha' | 'upstox'>('zerodha');
  const [label, setLabel] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [allocationWeight, setAllocationWeight] = useState(0.0);
  const [showPassword, setShowPassword] = useState(false);
  const [showTotp, setShowTotp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [publicIp, setPublicIp] = useState<string>('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [proxyUrl, setProxyUrl] = useState<string>('');

  useEffect(() => {
    fetch('https://api.ipify.org?format=json')
      .then(res => res.json())
      .then(data => setPublicIp(data.ip))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setTestResult(null);
    if (accountToEdit) {
      setBroker(accountToEdit.broker.toLowerCase() as 'zerodha' | 'upstox');
      setLabel(accountToEdit.label || '');
      setUserId(accountToEdit.userId || '');
      setPassword(''); // Blank by default when editing for security
      setTotpSecret('');
      setProxyUrl((accountToEdit as any).proxyUrl || (accountToEdit as any).proxy_url || '');
      setAllocationWeight(accountToEdit.allocationWeight || (accountToEdit.holdingsAllocationPct ? accountToEdit.holdingsAllocationPct / 100 : 0.0));
    } else {
      setBroker('zerodha');
      setLabel('');
      setUserId('');
      setPassword('');
      setTotpSecret('');
      setProxyUrl('');
      setAllocationWeight(0.0);
    }
  }, [accountToEdit, isOpen]);

  // Lock background body scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Close on ESC keypress
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTestCredentials = async () => {
    if (!userId.trim() || !password.trim()) {
      showError({
        title: 'Missing Required Credentials',
        badge: 'AUTH_TEST // VALIDATION',
        message: 'Please enter your Client ID and Password / Access Token to perform authentication test.'
      });
      return;
    }
    if (broker === 'zerodha' && !totpSecret.trim()) {
      showError({
        title: 'Missing 2FA TOTP Key',
        badge: 'AUTH_TEST // 2FA_REQUIRED',
        message: 'Please enter your 2FA TOTP Secret Key for automated Zerodha login verification.'
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testAccountCredentials({
        account_id: accountToEdit ? accountToEdit.id : undefined,
        user_id: userId.trim(),
        password: password.trim(),
        totp_secret: totpSecret.trim().toUpperCase().replace(/\s+/g, ''),
        broker: broker,
        label: label.trim() || 'Test Account',
        allocation_weight: Number(allocationWeight),
        proxy_url: proxyUrl.trim()
      });
      setTestResult({
        success: res.is_authenticated || res.status === 'success',
        message: res.message || (res.is_authenticated ? 'Authentication successful!' : 'Authentication failed')
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Credential test failed. Please verify inputs.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!userId.trim() || !label.trim()) {
      showError({
        title: 'Missing Required Fields',
        badge: 'ACCOUNT // VALIDATION',
        message: 'Please fill in all required credential fields (Client ID and Account Label).'
      });
      return;
    }
    if (!accountToEdit && (!password.trim() || (broker === 'zerodha' && !totpSecret.trim()))) {
      showError({
        title: 'Incomplete Credentials',
        badge: 'ACCOUNT // VALIDATION',
        message: 'Please provide both password and 2FA TOTP secret key for new accounts.'
      });
      return;
    }

    // Automatically test connection if not yet verified or if credentials changed
    let verified = testResult?.success;
    if (!verified) {
      setIsTesting(true);
      try {
        const res = await testAccountCredentials({
          account_id: accountToEdit ? accountToEdit.id : undefined,
          user_id: userId.trim(),
          password: password.trim(),
          totp_secret: totpSecret.trim().toUpperCase().replace(/\s+/g, ''),
          broker: broker,
          label: label.trim(),
          allocation_weight: Number(allocationWeight)
        });
        const success = res.is_authenticated || res.status === 'success';
        setTestResult({
          success,
          message: res.message || (success ? 'Credentials authenticated successfully!' : 'Authentication failed')
        });
        if (!success) {
          setIsTesting(false);
          showError({
            title: 'Authentication Test Failed',
            badge: 'BROKER_AUTH // FAILED',
            message: `${res.message || 'Authentication failed'}. Please check your credentials and try again.`
          });
          return;
        }
        verified = true;
      } catch (err: any) {
        setIsTesting(false);
        const errMsg = err?.message || 'Connection test failed. Check server connection.';
        setTestResult({ success: false, message: errMsg });
        showError({
          title: 'Authentication Test Failed',
          badge: 'BROKER_AUTH // ERROR',
          message: `${errMsg}`
        });
        return;
      } finally {
        setIsTesting(false);
      }
    }

    setIsSubmitting(true);
    try {
      await onSave({
        account_id: accountToEdit ? accountToEdit.id : undefined,
        user_id: userId.trim(),
        password: password.trim(),
        totp_secret: totpSecret.trim().toUpperCase().replace(/\s+/g, ''),
        broker: broker,
        label: label.trim(),
        allocation_weight: Number(allocationWeight)
      });
      onClose();
    } catch (err) {
      console.error(err);
      showError({
        title: 'Save Account Failed',
        badge: 'VAULT // SAVE_ERROR',
        message: 'Failed to save account credentials to secure storage.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };


  const modalContent = (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card glass-card" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{accountToEdit ? `Edit Account: ${accountToEdit.label}` : 'Add Family Account & Credentials'}</h3>
            <p className="modal-subtitle">Directly manage Zerodha and Upstox accounts from the UI</p>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form-shell">
          <div className="modal-form-body">
            {/* Broker Selector */}
          <div className="form-group">
            <label className="form-label">Select Broker Platform</label>
            <div className="broker-tabs">
              <button
                type="button"
                className={`broker-tab zerodha ${broker === 'zerodha' ? 'active' : ''}`}
                onClick={() => setBroker('zerodha')}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <BrokerLogo broker="zerodha" size="xs" />
                <span>Zerodha (Kite Web API)</span>
              </button>
              <button
                type="button"
                className={`broker-tab upstox ${broker === 'upstox' ? 'active' : ''}`}
                onClick={() => setBroker('upstox')}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <BrokerLogo broker="upstox" size="xs" />
                <span>Upstox (Official Developer API)</span>
              </button>
            </div>
          </div>

          <div className="grid-2">
            {/* Account Label */}
            <div className="form-group">
              <label className="form-label">
                <Tag size={14} /> Family Member / Account Label
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g. Father, Mother, Self"
                value={label}
                onChange={e => setLabel(e.target.value)}
                required
              />
            </div>

            {/* User ID / Client ID */}
            <div className="form-group">
              <label className="form-label">
                <User size={14} /> {broker === 'zerodha' ? 'Zerodha User ID' : 'Upstox Client ID'}
              </label>
              <input
                type="text"
                className="input-field mono"
                placeholder={broker === 'zerodha' ? 'e.g. AB1234' : 'e.g. 9876543210 / API Key'}
                value={userId}
                onChange={e => { setUserId(e.target.value); setTestResult(null); }}
                required
              />
            </div>
          </div>

          <div className="grid-2">
            {/* Password / App Secret / Access Token */}
            <div className="form-group">
              <label className="form-label">
                <Lock size={14} /> {broker === 'zerodha' ? 'Zerodha Password' : 'Upstox OAuth Access Token'}
              </label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field mono"
                  placeholder={accountToEdit ? '•••••••• (Enter new to update)' : broker === 'zerodha' ? 'Enter password' : 'Paste OAuth Access Token (eyJhbGci...)'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setTestResult(null); }}
                  required={!accountToEdit}
                />
                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {broker === 'upstox' && (
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '8px', background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.25)', borderRadius: '10px', padding: '10px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', paddingBottom: '8px', borderBottom: '1px solid rgba(255,159,28,0.15)' }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <MapPin size={12} color="var(--accent-amber)" /> Your Public IP for Upstox Console:
                      </span>{' '}
                      <code style={{ color: 'var(--accent-cyan)', fontWeight: 'bold', fontSize: '12px' }}>{publicIp || 'Fetching...'}</code>
                    </div>
                    {publicIp && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(publicIp);
                          setCopiedIp(true);
                          setTimeout(() => setCopiedIp(false), 3000);
                        }}
                        style={{
                          background: copiedIp ? 'var(--profit-green)' : 'linear-gradient(135deg, #00f5d4 0%, #00b4d8 100%)',
                          color: '#000',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '4px 10px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        {copiedIp ? '✓ Copied IP!' : <><Copy size={11} /> Copy IP</>}
                      </button>
                    )}
                  </div>
                  <div style={{ color: 'var(--accent-amber)', fontWeight: 600, marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Key size={13} /> How to connect Upstox:
                  </div>
                  <ol style={{ paddingLeft: '16px', margin: '2px 0 0 0', lineHeight: 1.5 }}>
                    <li>Open <a href="https://upstox.com/developer/" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-cyan)', textDecoration: 'underline' }}>upstox.com/developer</a> and go to <strong>My Apps → Static IPs</strong>.</li>
                    <li>Paste your Public IP (<code style={{ color: 'var(--accent-cyan)' }}>{publicIp}</code>) into <strong>Primary IP</strong> and click Save.</li>
                    <li>Generate your <strong>OAuth Access Token</strong>, paste it above, and click <strong>Test Connection</strong>.</li>
                  </ol>
                </div>
              )}
            </div>

            {/* 2FA TOTP Secret Key */}
            <div className="form-group">
              <label className="form-label">
                <Key size={14} /> 2FA TOTP Base32 Secret Key {broker === 'upstox' && <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>(Optional for Upstox)</span>}
              </label>
              <div className="password-input-wrapper">
                <input
                  type={showTotp ? 'text' : 'password'}
                  className="input-field mono"
                  placeholder={broker === 'upstox' ? 'Optional (Not required for Upstox)' : accountToEdit ? '•••••••• (Enter new to change)' : 'e.g. JBSWY3DPEHPK3PXP'}
                  value={totpSecret}
                  onChange={e => { setTotpSecret(e.target.value); setTestResult(null); }}
                  required={broker === 'zerodha' && !accountToEdit}
                />

                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowTotp(!showTotp)}
                >
                  {showTotp ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          {/* Capital Weight Information */}
          <div className="form-group" style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div className="weight-header" style={{ marginBottom: '6px' }}>
              <label className="form-label" style={{ marginBottom: 0 }}>
                <Percent size={14} /> Holdings-Based Allocation
              </label>
              <span className="weight-badge mono" style={{ color: 'var(--accent-cyan)' }}>
                {accountToEdit?.holdingsAllocationPct !== undefined
                  ? `${accountToEdit.holdingsAllocationPct.toFixed(1)}% of Holdings`
                  : 'Computed Live from Holdings'}
              </span>
            </div>
            <p className="field-hint" style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
              Account percentage allocations are not pre-defined. Instead, they dynamically reflect actual holdings across connected family vaults, and can be customized when rebalancing all accounts together.
            </p>
          </div>


          {/* Live Test Connection Result Banner */}
          {testResult && (
            <div style={{
              padding: '12px 16px',
              borderRadius: '8px',
              marginBottom: '16px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              background: testResult.success ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
              border: `1px solid ${testResult.success ? 'var(--profit-green)' : 'var(--loss-red)'}`,
              color: testResult.success ? 'var(--profit-green)' : 'var(--loss-red)'
            }}>
              {testResult.success ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              <div style={{ flex: 1 }}>
                <span>{testResult.message}</span>
                {(() => {
                  const match = testResult.message.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
                  if (match) {
                    const extractedIp = match[0];
                    return (
                      <div style={{ marginTop: '8px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(extractedIp);
                            showSuccess({
                              title: 'IP Address Copied',
                              badge: 'NETWORK // CLIPBOARD',
                              message: `Copied ${extractedIp} to clipboard. You can paste it into your Upstox Developer App console.`
                            });
                          }}
                          style={{
                            background: 'var(--accent-amber)',
                            color: '#000',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Copy size={11} />
                          <span>Copy IP ({extractedIp}) to Clipboard</span>
                        </button>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>
          )}


          {/* Encrypted Vault Assurance Badge */}

          <div style={{
            background: 'rgba(0, 245, 212, 0.08)',
            border: '1px solid rgba(0, 245, 212, 0.25)',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '11px',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            marginTop: '8px'
          }}>
            <Lock size={16} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ color: 'var(--accent-cyan)' }}>Zero Re-login Encrypted Local Vault:</strong> Passwords and 2FA TOTP Base32 secret keys are encrypted with AES-128 Fernet and saved locally in <code style={{ color: '#fff' }}>~/.omnitrader_accounts.json</code>. You will <strong>never</strong> have to type your password or 2FA key again when sessions expire.
            </div>
          </div>
          </div>


          {/* Actions */}
          <div className="modal-actions">

            <button
              type="button"
              className="btn-secondary"
              onClick={handleTestCredentials}
              disabled={isTesting || isSubmitting}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-amber)', borderColor: 'rgba(255,159,28,0.3)', padding: '10px 16px' }}
            >
              {isTesting ? <RefreshCw size={14} className="spin" /> : <FlaskConical size={14} />}
              <span>{isTesting ? 'Testing Credentials...' : 'Test Connection'}</span>
            </button>

            <div style={{ display: 'flex', gap: '10px', marginLeft: 'auto' }}>
              <button type="button" className="btn-secondary" onClick={onClose} disabled={isSubmitting || isTesting} style={{ padding: '10px 16px' }}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={isSubmitting || isTesting}
                style={{
                  padding: '10px 20px',
                  fontWeight: '700',
                  minWidth: '200px',
                  background: testResult?.success ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : undefined,
                  boxShadow: testResult?.success ? '0 4px 14px rgba(16, 185, 129, 0.4)' : undefined
                }}
              >
                {isSubmitting
                  ? 'Saving Credentials...'
                  : isTesting
                  ? 'Authenticating...'
                  : testResult?.success
                  ? 'Save Verified Credentials'
                  : 'Save Credentials & Connect'}
              </button>
            </div>
          </div>

        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
