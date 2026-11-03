import { Account, MarginInfo } from '../types';
import { RefreshCw, Edit3, Trash2, Key, Lock } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { BrokerLogo } from './BrokerLogo';
import './AccountCard.css';

interface AccountCardProps {
  account: Account;
  margin?: MarginInfo;
  onReconnect?: (id: string) => void;
  onEdit?: (account: Account) => void;
  onDelete?: (id: string) => void;
}

export function AccountCard({ account, margin, onReconnect, onEdit, onDelete }: AccountCardProps) {
  const isZerodha = account.broker.toUpperCase() === 'ZERODHA';
  const isConnected = account.status === 'connected';

  // Get initial for colorful avatar
  const initial = account.label ? account.label.charAt(0).toUpperCase() : 'A';
  const avatarGradient = isZerodha 
    ? 'linear-gradient(135deg, #0052cc, #00d4ff)' 
    : 'linear-gradient(135deg, #7928ca, #ff0080)';

  return (
    <div className={`glass-card account-card ${isZerodha ? 'stat-card-cyan' : 'stat-card-purple'}`}>
      <div className="account-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ 
            width: '42px', 
            height: '42px', 
            borderRadius: '12px', 
            background: avatarGradient, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            fontWeight: '800', 
            fontSize: '18px', 
            color: '#fff',
            boxShadow: '0 4px 14px rgba(0,0,0,0.3)'
          }}>
            {initial}
          </div>
          <div>
            <h3 className="account-label" style={{ fontSize: '16px', fontWeight: '700' }}>{account.label}</h3>
            <span className="account-userid mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{account.userId || account.id}</span>
          </div>
        </div>
        <BrokerLogo broker={account.broker} size="sm" />
      </div>

      <div className="account-status-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div className="status-indicator" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`}></div>
          <span className="status-text" style={{ fontSize: '13px', textTransform: 'capitalize', fontWeight: '600', color: isConnected ? 'var(--profit-green)' : 'var(--loss-red)' }}>
            {account.status}
          </span>
        </div>

        {/* Action icons */}
        <div className="account-card-actions" style={{ display: 'flex', gap: '8px' }}>
          {onReconnect && (
            <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => onReconnect(account.id)} title="Reconnect Account">
              <RefreshCw size={13} />
            </button>
          )}
          {onEdit && (
            <button className="btn-secondary" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => onEdit(account)} title="Edit Credentials">
              <Edit3 size={13} />
            </button>
          )}
          {onDelete && (
            <button className="btn-danger" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={() => onDelete(account.id)} title="Delete Account">
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Credential Indicators */}
      <div className="credential-badges" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
        <span className="badge badge-success" style={{ fontSize: '10px' }}>
          <Lock size={11} /> Password Encrypted
        </span>
        <span className="badge badge-zerodha" style={{ fontSize: '10px' }}>
          <Key size={11} /> 2FA: {account.totpMasked || 'Configured'}
        </span>
      </div>

      <div className="margin-info" style={{ background: 'rgba(255,255,255,0.03)', padding: '14px 16px', borderRadius: '12px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px' }}>
        <div className="margin-item" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span className="margin-label" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>Available Cash</span>
          <span className="margin-val mono" style={{ fontSize: '15px', fontWeight: '800', color: 'var(--accent-cyan)' }}>
            {formatCurrency(margin?.availableCash)}
          </span>
        </div>
        <div className="margin-item" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <span className="margin-label" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>Used Margin</span>
          <span className="margin-val mono" style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>
            {formatCurrency(margin?.usedMargin)}
          </span>
        </div>
      </div>

      <div className="allocation-section">
        <div className="allocation-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>Holdings Allocation</span>
            {account.holdingsValue !== undefined && account.holdingsValue > 0 && (
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                ({formatCurrency(account.holdingsValue)})
              </span>
            )}
          </span>
          <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: '700' }}>
            {((account.holdingsAllocationPct !== undefined ? account.holdingsAllocationPct : (account.allocationWeight * 100))).toFixed(1)}%
          </span>
        </div>
        <div className="allocation-bar-bg" style={{ background: 'rgba(255,255,255,0.1)', height: '6px', borderRadius: '4px', overflow: 'hidden' }}>
          <div 
            className="allocation-bar-fill"
            style={{ 
              width: `${Math.min(100, Math.max(0, account.holdingsAllocationPct !== undefined ? account.holdingsAllocationPct : (account.allocationWeight * 100)))}%`, 
              height: '100%', 
              background: isZerodha ? 'var(--zerodha-gradient)' : 'var(--upstox-gradient)',
              borderRadius: '4px'
            }}
          ></div>
        </div>
      </div>
    </div>
  );
}
