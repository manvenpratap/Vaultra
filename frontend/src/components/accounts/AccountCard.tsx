import { useState } from 'react';
import { Account, MarginInfo } from '../../types';
import { RefreshCw, Edit3, Trash2, Key, Lock } from 'lucide-react';
import { formatCurrency, middleTruncate } from '../../utils/formatters';
import { BrokerLogo } from './BrokerLogo';
import { AccountAvatar } from '../common/AccountAvatar';
import './AccountCard.css';

interface AccountCardProps {
  account: Account;
  margin?: MarginInfo;
  onReconnect?: (id: string) => Promise<any> | void;
  onEdit?: (account: Account) => void;
  onDelete?: (id: string) => void;
  isReconnecting?: boolean;
}

export function AccountCard({ account, margin, onReconnect, onEdit, onDelete, isReconnecting }: AccountCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [localReconnecting, setLocalReconnecting] = useState(false);
  const isZerodha = account.broker.toUpperCase() === 'ZERODHA';
  const isConnected = account.status === 'connected';

  const handleReconnectClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onReconnect || localReconnecting || isReconnecting) return;
    setLocalReconnecting(true);
    try {
      await onReconnect(account.id);
    } finally {
      setLocalReconnecting(false);
    }
  };

  const allocPct = account.holdingsAllocationPct !== undefined 
    ? account.holdingsAllocationPct 
    : (account.allocationWeight * 100);

  return (
    <div 
      className={`glass-card account-card ${isZerodha ? 'stat-card-cyan' : 'stat-card-purple'} ${isExpanded ? 'is-expanded' : ''}`}
      onClick={() => setIsExpanded(prev => !prev)}
    >
      {/* ── Native Mobile Compact Row ── */}
      <div className="account-card-mobile-main">
        <div className="account-card-mobile-left">
          <AccountAvatar
            account={account}
            size={36}
            rounded="md"
            className="account-avatar-mobile"
          />
          <div className="account-info-mobile">
            <div className="account-name-line">
              <span className="account-label-mobile">{account.label}</span>
              <span className={`status-dot-mini ${isConnected ? 'connected' : 'disconnected'}`} />
              <BrokerLogo broker={account.broker} size="xs" />
            </div>
            <div className="account-sub-mobile">
              <span className="account-userid-mobile mono" title={account.userId || account.id}>
                {middleTruncate(account.userId || account.id, 14)}
              </span>
              <span className="dot-sep">·</span>
              <span className="account-alloc-mobile mono bold">{allocPct.toFixed(1)}% Alloc</span>
            </div>
          </div>
        </div>

        <div className="account-card-mobile-right">
          <div className="account-cash-val mono bold">
            {formatCurrency(margin?.availableCash)}
          </div>
          <div className="account-cash-label">Available Cash</div>
        </div>
      </div>

      {/* Hairline Allocation Meter Track */}
      <div className="account-hairline-track" title={`Allocation: ${allocPct.toFixed(1)}%`}>
        <div 
          className="account-hairline-fill" 
          style={{ width: `${Math.min(100, Math.max(0, allocPct))}%` }} 
        />
      </div>

      {/* ── Mobile Expandable Detail Drawer ── */}
      <div role="presentation" className="account-card-mobile-drawer" onClick={e => e.stopPropagation()}>
        <div className="account-drawer-stats">
          <div className="drawer-stat">
            <span className="drawer-stat-label">Used Margin</span>
            <span className="drawer-stat-val mono bold">{formatCurrency(margin?.usedMargin)}</span>
          </div>
          <div className="drawer-stat">
            <span className="drawer-stat-label">Holdings Value</span>
            <span className="drawer-stat-val mono">{formatCurrency(account.holdingsValue)}</span>
          </div>
          <div className="drawer-stat">
            <span className="drawer-stat-label">Gateway Status</span>
            <span className="drawer-stat-val" style={{ color: isConnected ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 600, fontSize: '11px', textTransform: 'capitalize' }}>
              {account.status}
            </span>
          </div>
        </div>

        <div className="account-drawer-badges">
          <span className="cred-badge">
            <Lock size={10} /> Password Encrypted
          </span>
          <span className="cred-badge totp">
            <Key size={10} /> 2FA: {account.totpMasked || 'Configured'}
          </span>
        </div>

        <div className="account-drawer-actions">
          {onReconnect && (
            <button 
              className="account-action-btn reconnect" 
              onClick={handleReconnectClick}
              disabled={localReconnecting || isReconnecting}
              title="Reconnect Account"
            >
              <RefreshCw size={12} className={localReconnecting || isReconnecting ? 'spin' : ''} /> {localReconnecting || isReconnecting ? 'Testing...' : 'Reconnect'}
            </button>
          )}
          {onEdit && (
            <button 
              className="account-action-btn edit" 
              onClick={(e) => { e.stopPropagation(); onEdit(account); }}
              title="Edit Credentials"
            >
              <Edit3 size={12} /> Edit
            </button>
          )}
          {onDelete && (
            <button 
              className="account-action-btn delete" 
              onClick={(e) => { e.stopPropagation(); onDelete(account.id); }}
              title="Delete Account"
            >
              <Trash2 size={12} /> Delete
            </button>
          )}
        </div>
      </div>

      {/* ── Desktop Full Card View ── */}
      <div className="account-card-desktop-body">
        <div className="account-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <AccountAvatar
              account={account}
              size={42}
              rounded="md"
              style={{ boxShadow: '0 4px 14px rgba(0,0,0,0.3)' }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <h3 className="account-label" style={{ fontSize: '16px', fontWeight: '700' }} title={account.label}>{account.label}</h3>
              <span className="account-userid mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }} title={account.userId || account.id}>
                {middleTruncate(account.userId || account.id, 18)}
              </span>
            </div>
          </div>
          <div style={{ flexShrink: 0 }}>
            <BrokerLogo broker={account.broker} size="sm" />
          </div>
        </div>

        <div className="account-status-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
          <div className="status-indicator" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`}></div>
            <span className="status-text" style={{ fontSize: '13px', textTransform: 'capitalize', fontWeight: '600', color: isConnected ? 'var(--profit-green)' : 'var(--loss-red)' }}>
              {isConnected ? 'Connected' : (account.auth_error ? 'Token Expired' : 'Disconnected')}
            </span>
            {!isConnected && onEdit && (
              <button 
                type="button"
                className="btn-accent-subtle" 
                style={{ 
                  padding: '2px 8px', 
                  fontSize: '10px', 
                  fontWeight: 700, 
                  borderRadius: '4px', 
                  background: 'rgba(255, 23, 68, 0.15)', 
                  color: '#ff5252', 
                  border: '1px solid rgba(255, 23, 68, 0.3)',
                  cursor: 'pointer'
                }}
                onClick={(e) => { e.stopPropagation(); onEdit(account); }}
                title="Update Expired Token / Credentials"
              >
                Renew Token ↗
              </button>
            )}
          </div>

          <div className="account-card-actions" style={{ display: 'flex', gap: '8px' }}>
            {onReconnect && (
              <button 
                className="btn-secondary" 
                style={{ padding: '6px 10px', fontSize: '12px' }} 
                onClick={handleReconnectClick} 
                disabled={localReconnecting || isReconnecting}
                title="Reconnect / Refresh Session"
              >
                <RefreshCw size={13} className={localReconnecting || isReconnecting ? 'spin' : ''} />
              </button>
            )}
            {onEdit && (
              <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={(e) => { e.stopPropagation(); onEdit(account); }} title="Edit Credentials">
                <Edit3 size={13} />
              </button>
            )}
            {onDelete && (
              <button className="btn-danger" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={(e) => { e.stopPropagation(); onDelete(account.id); }} title="Delete Account">
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Credential Indicators */}
        <div className="credential-badges" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
          <span className="badge badge-success" style={{ fontSize: '11px' }}>
            <Lock size={11} /> Password Encrypted
          </span>
          <span className="badge badge-zerodha" style={{ fontSize: '11px' }}>
            <Key size={11} /> 2FA: {account.totpMasked || 'Configured'}
          </span>
        </div>

        <div className="margin-info" style={{ background: 'rgba(255,255,255,0.03)', padding: '14px 16px', borderRadius: '12px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
          <div className="margin-item" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
            <span className="margin-label" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>Available Cash</span>
            <span className="margin-val mono" style={{ fontSize: '15px', fontWeight: '800', color: 'var(--accent-cyan)' }}>
              {formatCurrency(margin?.availableCash)}
            </span>
          </div>
          <div className="margin-item" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
            <span className="margin-label" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>Used Margin</span>
            <span className="margin-val mono" style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>
              {formatCurrency(margin?.usedMargin)}
            </span>
          </div>
        </div>

        <div className="allocation-section">
          <div className="allocation-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', minWidth: 0 }}>
              <span>Holdings Allocation</span>
              {account.holdingsValue !== undefined && account.holdingsValue > 0 && (
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                  ({formatCurrency(account.holdingsValue)})
                </span>
              )}
            </span>
            <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: '700' }}>
              {allocPct.toFixed(1)}%
            </span>
          </div>
          <div className="allocation-bar-bg" style={{ background: 'rgba(255,255,255,0.1)', height: '6px', borderRadius: '4px', overflow: 'hidden' }}>
            <div 
              className="allocation-bar-fill"
              style={{ 
                width: `${Math.min(100, Math.max(0, allocPct))}%`, 
                height: '100%', 
                background: isZerodha ? 'var(--zerodha-gradient)' : 'var(--upstox-gradient)',
                borderRadius: '4px'
              }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
}
