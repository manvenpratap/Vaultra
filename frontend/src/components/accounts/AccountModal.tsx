import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Account } from '../../types';
import { 
  X, 
  Eye, 
  EyeOff, 
  Key, 
  Lock, 
  User, 
  Percent, 
  Tag, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Copy, 
  MapPin, 
  FlaskConical,
  Globe,
  Server,
  HelpCircle,
  ShieldCheck,
  Zap,
  ExternalLink,
  Camera
} from 'lucide-react';
import { testAccountCredentials, testProxyUrl, registerUpstoxStaticIp, inspectUpstoxToken, exchangeUpstoxAuthCode } from '../../utils/api';
import { BrokerLogo } from './BrokerLogo';
import { AccountAvatar, resizeImageToAvatarDataUrl } from '../common/AccountAvatar';
import { useAppModal } from '../../context/AppModalContext';
import { SectionHelpModal } from '../common/SectionHelpModal';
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
  const [avatarUrl, setAvatarUrl] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showTotp, setShowTotp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [publicIp, setPublicIp] = useState<string>('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [proxyUrl, setProxyUrl] = useState<string>('');
  const [isTestingProxy, setIsTestingProxy] = useState(false);
  const [proxyTestResult, setProxyTestResult] = useState<{ success: boolean; egress_ip?: string; latency_ms?: number; message: string } | null>(null);
  const [isRegisteringIp, setIsRegisteringIp] = useState(false);
  const [showProxyGuideModal, setShowProxyGuideModal] = useState(false);
  const [upstoxTokenMeta, setUpstoxTokenMeta] = useState<{
    is_read_only?: boolean;
    token_type?: string;
    can_trade?: boolean;
    exp?: number;
  } | null>(null);
  const [showOauthHelper, setShowOauthHelper] = useState(false);
  const [oauthApiKey, setOauthApiKey] = useState('');
  const [oauthApiSecret, setOauthApiSecret] = useState('');
  const [oauthRedirectUri, setOauthRedirectUri] = useState('https://127.0.0.1:8001/api/accounts/upstox/callback');
  const [oauthCode, setOauthCode] = useState('');
  const [isExchangingCode, setIsExchangingCode] = useState(false);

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
      setAvatarUrl(accountToEdit.avatarUrl || accountToEdit.avatar_url || '');
    } else {
      setBroker('zerodha');
      setLabel('');
      setUserId('');
      setPassword('');
      setTotpSecret('');
      setProxyUrl('');
      setAllocationWeight(0.0);
      setAvatarUrl('');
    }
  }, [accountToEdit, isOpen]);

  // Live inspect Upstox token permissions (Analytics Read-Only vs Interactive Trading)
  useEffect(() => {
    if (broker !== 'upstox') {
      setUpstoxTokenMeta(null);
      return;
    }
    const tokenToInspect = password.trim();
    if (tokenToInspect) {
      inspectUpstoxToken({ token: tokenToInspect })
        .then(res => setUpstoxTokenMeta(res))
        .catch(() => setUpstoxTokenMeta(null));
    } else if (accountToEdit && accountToEdit.broker.toLowerCase() === 'upstox') {
      inspectUpstoxToken({ account_id: accountToEdit.id })
        .then(res => setUpstoxTokenMeta(res))
        .catch(() => setUpstoxTokenMeta(null));
    } else {
      setUpstoxTokenMeta(null);
    }
  }, [broker, password, accountToEdit]);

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

  const handleTestProxy = async () => {
    if (!proxyUrl.trim()) {
      showError({
        title: 'Proxy URL Required',
        badge: 'PROXY // VALIDATION',
        message: 'Please enter a proxy URL (e.g. http://user:pass@host:port) to test.'
      });
      return;
    }
    setIsTestingProxy(true);
    setProxyTestResult(null);
    try {
      const res = await testProxyUrl(proxyUrl.trim());
      setProxyTestResult(res);
      if (res.success && res.egress_ip) {
        showSuccess({
          title: 'Proxy Verified Successfully',
          badge: 'PROXY // EGRESS_OK',
          message: `Verified static egress IP: ${res.egress_ip} (${res.latency_ms}ms). You can now register this IP in Upstox.`
        });
      } else {
        showError({
          title: 'Proxy Verification Failed',
          badge: 'PROXY // FAILED',
          message: res.message || 'Unable to connect to proxy server.'
        });
      }
    } catch (err: any) {
      setProxyTestResult({
        success: false,
        message: err.message || 'Failed to reach proxy server.'
      });
    } finally {
      setIsTestingProxy(false);
    }
  };

  const handleRegisterIpToUpstox = async () => {
    const targetIp = proxyTestResult?.egress_ip || publicIp;
    if (!targetIp) {
      showError({
        title: 'No IP Detected',
        badge: 'UPSTOX_IP // ERROR',
        message: 'Unable to detect a public IP to register.'
      });
      return;
    }
    if (!password.trim() && !accountToEdit) {
      showError({
        title: 'Access Token Required',
        badge: 'UPSTOX_IP // AUTH',
        message: 'Please paste your Upstox OAuth Access Token first to register your static IP.'
      });
      return;
    }
    setIsRegisteringIp(true);
    try {
      const res = await registerUpstoxStaticIp({
        account_id: accountToEdit?.id,
        access_token: password.trim() || undefined,
        primary_ip: targetIp,
        proxy_url: proxyUrl.trim() || undefined
      });
      if (res.status === 'success' || res.data) {
        showSuccess({
          title: 'Static IP Registered on Upstox!',
          badge: 'UPSTOX_IP // SUCCESS',
          message: `Successfully set Primary Static IP to ${targetIp} on Upstox. Note: Upstox invalidates active tokens after IP updates; please re-authenticate.`
        });
      } else {
        showError({
          title: 'IP Registration Failed',
          badge: 'UPSTOX_IP // REJECTED',
          message: res.message || (res.errors?.[0]?.message) || 'Failed to register IP with Upstox API.'
        });
      }
    } catch (err: any) {
      showError({
        title: 'Upstox IP Update Error',
        badge: 'UPSTOX_IP // ERROR',
        message: err.message || 'Failed to communicate with Upstox IP registration API.'
      });
    } finally {
      setIsRegisteringIp(false);
    }
  };

  const handleExchangeOauthCode = async () => {
    if (!oauthCode.trim()) {
      showError({
        title: 'Authorization Code Required',
        badge: 'OAUTH // CODE_MISSING',
        message: 'Please paste the authorization code from the redirected browser URL (after ?code=...).'
      });
      return;
    }
    if (!oauthApiKey.trim() || !oauthApiSecret.trim()) {
      showError({
        title: 'API Credentials Required',
        badge: 'OAUTH // CREDS_MISSING',
        message: 'Please enter your Upstox App API Key and API Secret to exchange the authorization code.'
      });
      return;
    }
    setIsExchangingCode(true);
    try {
      const res = await exchangeUpstoxAuthCode({
        code: oauthCode.trim(),
        client_id: oauthApiKey.trim(),
        client_secret: oauthApiSecret.trim(),
        redirect_uri: oauthRedirectUri.trim(),
        account_id: accountToEdit?.id,
        proxy_url: proxyUrl.trim() || undefined
      });
      if (res.access_token) {
        setPassword(res.access_token);
        showSuccess({
          title: 'Interactive Trading Token Generated!',
          badge: 'UPSTOX // TRADING_ENABLED',
          message: `Successfully generated a daily Interactive Trading Access Token for ${res.user_name || res.user_id || 'Upstox User'}! Live orders can now be executed.`
        });
        setOauthCode('');
        setShowOauthHelper(false);
      }
    } catch (err: any) {
      showError({
        title: 'Token Exchange Failed',
        badge: 'OAUTH // EXCHANGE_FAILED',
        message: err.message || 'Upstox rejected the authorization code. Check your API key, secret, and registered redirect URI.'
      });
    } finally {
      setIsExchangingCode(false);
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

    // Optionally test connection if credentials were entered and not yet verified,
    // but never block saving profile details (name, photo, allocation, proxy) on auth failure.
    const credsProvided = Boolean(password.trim() || totpSecret.trim());
    let verified = testResult?.success;
    if (!verified && (!accountToEdit || credsProvided)) {
      setIsTesting(true);
      try {
        const res = await testAccountCredentials({
          account_id: accountToEdit ? accountToEdit.id : undefined,
          user_id: userId.trim(),
          password: password.trim(),
          totp_secret: totpSecret.trim().toUpperCase().replace(/\s+/g, ''),
          broker: broker,
          label: label.trim(),
          allocation_weight: Number(allocationWeight),
          proxy_url: proxyUrl.trim()
        });
        const success = res.is_authenticated || res.status === 'success';
        setTestResult({
          success,
          message: res.message || (success ? 'Credentials authenticated successfully!' : 'Saved locally — connection not verified')
        });
        verified = success;
      } catch (err: any) {
        const errMsg = err?.message || 'Connection test failed — saving profile details locally.';
        setTestResult({ success: false, message: errMsg });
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
        allocation_weight: Number(allocationWeight),
        proxy_url: proxyUrl.trim(),
        avatar_url: avatarUrl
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
      <div role="presentation" className="modal-card glass-card" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{accountToEdit ? `Edit Account: ${accountToEdit.label}` : 'Add Family Account & Credentials'}</h3>
            <p className="modal-subtitle">Directly manage Zerodha and Upstox accounts from the UI</p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form-shell">
          <div className="modal-form-body">
            {/* Profile Photo Attachment */}
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)', background: 'rgba(255, 255, 255, 0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <AccountAvatar
                  label={label || 'A'}
                  broker={broker}
                  avatarUrl={avatarUrl}
                  size={44}
                  rounded="md"
                />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Holder Profile Photo
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Shown across watchlists, order router, and vault switchers
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label
                  className="btn-secondary"
                  style={{ padding: '6px 10px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', margin: 0 }}
                >
                  <Camera size={13} />
                  <span>{avatarUrl ? 'Change' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    name="avatarPhoto"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const resized = await resizeImageToAvatarDataUrl(file, 128);
                        setAvatarUrl(resized);
                      } catch {
                        showError({
                          title: 'Photo Upload Failed',
                          badge: 'AVATAR // ERROR',
                          message: 'Could not process the selected image file.'
                        });
                      }
                    }}
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '6px 8px', fontSize: '11px', color: 'var(--loss-red)' }}
                    onClick={() => setAvatarUrl('')}
                    title="Remove photo"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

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
              <label htmlFor="acct-label-input" className="form-label">
                <Tag size={14} /> Family Member / Account Label
              </label>
              <input
                id="acct-label-input"
                name="accountLabel"
                type="text"
                className="input-field"
                placeholder="e.g. Father, Mother, Self"
                value={label}
                maxLength={64}
                autoComplete="off"
                onChange={e => setLabel(e.target.value)}
                required
              />
            </div>

            {/* User ID / Client ID */}
            <div className="form-group">
              <label htmlFor="acct-userid-input" className="form-label">
                <User size={14} /> {broker === 'zerodha' ? 'Zerodha User ID' : 'Upstox Client ID'}
              </label>
              <input
                id="acct-userid-input"
                name="brokerUserId"
                type="text"
                className="input-field mono"
                placeholder={broker === 'zerodha' ? 'e.g. AB1234' : 'e.g. 9876543210 / API Key'}
                value={userId}
                maxLength={51}
                autoComplete="username"
                spellCheck={false}
                onChange={e => { setUserId(e.target.value); setTestResult(null); }}
                aria-describedby="acct-userid-hint"
                required
              />
              <small id="acct-userid-hint" style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
                {broker === 'zerodha' ? 'Format: 6-character Zerodha Client ID (e.g. XP0909).' : 'Format: Upstox Client ID or Developer App API Key.'}
              </small>
            </div>
          </div>

          <div className="grid-2">
            {/* Password / App Secret / Access Token */}
            <div className="form-group">
              <label htmlFor="acct-password-input" className="form-label">
                <Lock size={14} /> {broker === 'zerodha' ? 'Zerodha Password' : 'Upstox OAuth Access Token'}
              </label>
              <div className="password-input-wrapper">
                <input
                  id="acct-password-input"
                  name="brokerCredential"
                  type={showPassword ? 'text' : 'password'}
                  className="input-field mono"
                  placeholder={accountToEdit ? '•••••••• (Enter new to update)' : broker === 'zerodha' ? 'Enter password' : 'Paste OAuth Access Token (eyJhbGci…)'}
                  value={password}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={e => { setPassword(e.target.value); setTestResult(null); }}
                  required={!accountToEdit}
                />
                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {broker === 'upstox' && upstoxTokenMeta && (
                <div className={`upstox-token-status-pill ${upstoxTokenMeta.is_read_only ? 'warning' : 'success'}`}>
                  {upstoxTokenMeta.is_read_only ? (
                    <div className="utsp-inner">
                      <div className="utsp-title">
                        <AlertTriangle size={13} color="var(--accent-amber)" />
                        <strong>1-Year Analytics Token Detected (Read-Only)</strong>
                      </div>
                      <p className="utsp-desc">
                        Upstox permits market data with this token but blocks order placement. To place real trades, generate a daily <strong>Interactive Trading Token</strong> via OAuth.
                      </p>
                      <button 
                        type="button" 
                        className="btn-utsp-toggle"
                        onClick={() => setShowOauthHelper(!showOauthHelper)}
                      >
                        {showOauthHelper ? '▲ Hide OAuth Generator' : '▼ Generate Daily Trading Token (OAuth)'}
                      </button>
                    </div>
                  ) : (
                    <div className="utsp-title">
                      <CheckCircle2 size={13} color="var(--profit-green)" />
                      <span>Interactive Trading Token Active (Order Placement Permitted)</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2FA TOTP Secret Key */}
            <div className="form-group">
              <label htmlFor="acct-totp-input" className="form-label">
                <Key size={14} /> 2FA TOTP Base32 Secret Key {broker === 'upstox' && <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>(Optional for Upstox)</span>}
              </label>
              <div className="password-input-wrapper">
                <input
                  id="acct-totp-input"
                  name="totpSecret"
                  type={showTotp ? 'text' : 'password'}
                  className="input-field mono"
                  placeholder={broker === 'upstox' ? 'Optional (Not required for Upstox)' : accountToEdit ? '•••••••• (Enter new to change)' : 'e.g. JBSWY3DPEHPK3PXP'}
                  value={totpSecret}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={e => { setTotpSecret(e.target.value); setTestResult(null); }}
                  aria-describedby="acct-totp-hint"
                  required={broker === 'zerodha' && !accountToEdit}
                />

                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowTotp(!showTotp)}
                  aria-label={showTotp ? 'Hide TOTP secret' : 'Show TOTP secret'}
                >
                  {showTotp ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <small id="acct-totp-hint" style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
                Base32 key (A–Z, 2–7, spaces ignored, paste supported).
              </small>
            </div>
          </div>

          {broker === 'upstox' && showOauthHelper && (
            <div className="upstox-oauth-station animated-fade-in">
              <div className="uos-title">
                <Zap size={14} color="var(--accent-cyan)" />
                <span>Upstox OAuth 2.0 Daily Trading Token Generator</span>
              </div>
              <p className="uos-sub">
                Upstox requires a daily interactive login to permit order placement. Follow these 2 quick steps:
              </p>
              <div className="grid-2" style={{ gap: '10px' }}>
                <div className="form-group">
                  <label htmlFor="upstox-api-key" className="form-label" style={{ fontSize: '11px' }}>Upstox App API Key (Client ID)</label>
                  <input 
                    id="upstox-api-key"
                    name="oauthApiKey"
                    type="text" 
                    className="input-field mono" 
                    placeholder="e.g. 5xxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" 
                    value={oauthApiKey} 
                    autoComplete="off"
                    spellCheck={false}
                    onChange={e => setOauthApiKey(e.target.value)} 
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="upstox-api-secret" className="form-label" style={{ fontSize: '11px' }}>Upstox App API Secret</label>
                  <input 
                    id="upstox-api-secret"
                    name="oauthApiSecret"
                    type="password" 
                    className="input-field mono" 
                    placeholder="e.g. 7xxxxxxxx" 
                    value={oauthApiSecret} 
                    autoComplete="off"
                    spellCheck={false}
                    onChange={e => setOauthApiSecret(e.target.value)} 
                  />
                </div>
              </div>
              <div className="form-group" style={{ marginTop: '8px' }}>
                <label htmlFor="upstox-redirect-uri" className="form-label" style={{ fontSize: '11px' }}>Registered Redirect URI (Must match Upstox App Console)</label>
                <input 
                  id="upstox-redirect-uri"
                  name="oauthRedirectUri"
                  type="url" 
                  className="input-field mono" 
                  value={oauthRedirectUri} 
                  autoComplete="off"
                  spellCheck={false}
                  onChange={e => setOauthRedirectUri(e.target.value)} 
                />
              </div>

              <div className="uos-actions-bar">
                <a
                  href={oauthApiKey ? `https://api.upstox.com/v2/login/authorization/dialog?response_type=code&client_id=${encodeURIComponent(oauthApiKey)}&redirect_uri=${encodeURIComponent(oauthRedirectUri)}` : '#'}
                  target="_blank"
                  rel="noreferrer"
                  className={`btn-uos-login ${!oauthApiKey ? 'disabled' : ''}`}
                  onClick={e => {
                    if (!oauthApiKey) {
                      e.preventDefault();
                      showError({ title: 'API Key Required', message: 'Enter your Upstox App API Key above before opening the login dialog.' });
                    }
                  }}
                >
                  <ExternalLink size={13} />
                  Step 1: Open Upstox Login Dialog ↗
                </a>
              </div>

              <div className="uos-code-exchange-strip">
                <input 
                  name="oauthCode"
                  type="text" 
                  aria-label="Upstox authorization code"
                  className="input-field mono" 
                  placeholder="Step 2: Paste the 'code' parameter from the redirected URL (?code=XXXXXX)" 
                  value={oauthCode} 
                  autoComplete="off"
                  spellCheck={false}
                  onChange={e => setOauthCode(e.target.value)} 
                />
                <button
                  type="button"
                  className="btn-uos-exchange"
                  onClick={handleExchangeOauthCode}
                  disabled={isExchangingCode || !oauthCode.trim()}
                >
                  {isExchangingCode ? <RefreshCw size={13} className="spin-icon" /> : <ShieldCheck size={13} />}
                  Exchange &amp; Apply
                </button>
              </div>
            </div>
          )}

          {broker === 'upstox' && (
            <div className="upstox-gateway-card">
              {/* Header & Egress Status */}
              <div className="upstox-gateway-header">
                <div className="upstox-gateway-title">
                  <Globe size={14} className="upstox-globe-icon" />
                  <span>Upstox SEBI Static IP Compliance &amp; Egress Gateway</span>
                </div>
                <span className={`upstox-ip-status-badge ${proxyTestResult?.success ? 'proxy' : 'direct'}`}>
                  {proxyTestResult?.success ? '✓ Proxy Static Egress' : 'Direct Broadband'}
                </span>
              </div>

              {/* Egress IP Display & Copy Bar */}
              <div className="upstox-ip-banner">
                <div className="upstox-ip-info">
                  <span className="upstox-ip-label">
                    <MapPin size={12} /> Active Egress IP seen by Upstox:
                  </span>
                  <code className="upstox-ip-value">
                    {proxyTestResult?.egress_ip || publicIp || 'Fetching IP…'}
                  </code>
                  {proxyTestResult?.latency_ms && (
                    <span className="upstox-latency-pill mono">
                      <Zap size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />{proxyTestResult.latency_ms}ms
                    </span>
                  )}
                </div>
                <div className="upstox-ip-actions">
                  <button
                    type="button"
                    className="upstox-btn-copy"
                    onClick={() => {
                      const ipToCopy = proxyTestResult?.egress_ip || publicIp;
                      if (ipToCopy) {
                        navigator.clipboard.writeText(ipToCopy);
                        setCopiedIp(true);
                        setTimeout(() => setCopiedIp(false), 2500);
                      }
                    }}
                  >
                    {copiedIp ? '✓ Copied!' : <><Copy size={11} /> Copy IP</>}
                  </button>
                  <button
                    type="button"
                    className="upstox-btn-sync"
                    disabled={isRegisteringIp || (!password.trim() && !accountToEdit)}
                    onClick={handleRegisterIpToUpstox}
                    title="Call Upstox PUT /v2/user/ip to register this static IP (Allowed once per week)"
                  >
                    {isRegisteringIp ? (
                      <><RefreshCw size={11} className="spin" /> Registering…</>
                    ) : (
                      <><ShieldCheck size={11} /> Register IP to Upstox</>
                    )}
                  </button>
                </div>
              </div>

              {/* Static IP Proxy Gateway (The Workaround) */}
              <div className="upstox-proxy-section">
                <div className="upstox-proxy-label-row">
                  <label htmlFor="upstox-proxy-url" className="upstox-proxy-label">
                    <Server size={12} /> Static IP Proxy Workaround (Recommended for Dynamic Home Wi-Fi)
                  </label>
                  <button
                    type="button"
                    className="upstox-proxy-guide-toggle"
                    onClick={() => setShowProxyGuideModal(true)}
                  >
                    <HelpCircle size={11} /> Setup Guide &amp; Script
                  </button>
                </div>
                <div className="upstox-proxy-input-group">
                  <input
                    id="upstox-proxy-url"
                    name="proxyUrl"
                    type="url"
                    className="input-field mono upstox-proxy-input"
                    placeholder="e.g. http://user:pass@13.233.45.67:8888 (Optional)"
                    value={proxyUrl}
                    maxLength={512}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={e => {
                      setProxyUrl(e.target.value);
                      setProxyTestResult(null);
                    }}
                  />
                  <button
                    type="button"
                    className="upstox-btn-test-proxy"
                    disabled={isTestingProxy || !proxyUrl.trim()}
                    onClick={handleTestProxy}
                  >
                    {isTestingProxy ? (
                      <><RefreshCw size={11} className="spin" /> Testing…</>
                    ) : (
                      <><Zap size={11} /> Test Proxy</>
                    )}
                  </button>
                </div>
                {proxyTestResult && (
                  <div className={`upstox-proxy-feedback ${proxyTestResult.success ? 'success' : 'error'}`}>
                    {proxyTestResult.message}
                  </div>
                )}
              </div>
            </div>
          )}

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
              <span>{isTesting ? 'Testing Credentials…' : 'Test Connection'}</span>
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
                  ? 'Saving Credentials…'
                  : isTesting
                  ? 'Authenticating…'
                  : testResult?.success
                  ? 'Save Verified Credentials'
                  : 'Save Credentials & Connect'}
              </button>
            </div>
          </div>

        </form>
      </div>

      <SectionHelpModal
        isOpen={showProxyGuideModal}
        onClose={() => setShowProxyGuideModal(false)}
        content={{
          title: 'Upstox SEBI Static IP Compliance & Forward Proxy Guide',
          badge: 'SEBI REGULATORY WORKAROUND',
          summary: 'SEBI mandates that all algo/API order requests must originate from a registered static IP. Indian home broadbands (Jio/Airtel) rotate dynamic IPs frequently, and Upstox only permits changing your registered IP once per calendar week.',
          features: [
            'Option A (Turnkey Proxy Service): Subscribe to a dedicated trader static IP provider (TrueIP.in, StaticIP.in) and paste the proxy URL.',
            'Option B (Self-Hosted Mumbai Cloud VPS): Spin up a cloud VM (AWS Mumbai ap-south-1 nano or Oracle Free Tier) with an Elastic IP.',
            'Automated 1-Line Setup: Run bash scripts/upstox_proxy_setup.sh 8888 trader MySecretPass99 on your cloud server.',
            'Weekly IP Registration: Use the "Register IP to Upstox" button once per week to update Upstox server records directly.'
          ],
          methodology: [
            {
              label: 'FORWARD PROXY EGRESS (proxy_url)',
              text: 'MultiTrader routes API calls through http://user:pass@IP:port using a dedicated httpx proxy mount, presenting the static server IP to Upstox.'
            },
            {
              label: 'LATENCY BENCHMARK',
              text: 'Proxies deployed in Mumbai (AWS ap-south-1) maintain sub-15ms round-trip latency to Upstox exchange gateways.'
            }
          ],
          tips: [
            'Always click "Test Proxy" to verify egress IP and latency before saving credentials.',
            'Ensure port 8888 (or your chosen proxy port) is open in your cloud security group.'
          ]
        }}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
