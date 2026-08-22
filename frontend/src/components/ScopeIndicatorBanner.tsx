import React from 'react';
import { Globe, User } from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';

interface ScopeIndicatorBannerProps {
  customConsolidatedMessage?: string;
  customIndividualMessage?: string;
  className?: string;
  style?: React.CSSProperties;
}

export function ScopeIndicatorBanner({
  customConsolidatedMessage,
  customIndividualMessage,
  className = '',
  style,
}: ScopeIndicatorBannerProps) {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
  } = usePortfolioScope();

  if (scope === 'consolidated') {
    return (
      <div
        className={`glass-card ${className}`}
        style={{
          padding: '10px 18px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'linear-gradient(90deg, rgba(0, 245, 212, 0.08) 0%, rgba(255, 159, 28, 0.06) 100%)',
          border: '1px solid rgba(0, 245, 212, 0.25)',
          borderRadius: '12px',
          ...style,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              padding: '6px',
              borderRadius: '8px',
              background: 'rgba(0, 245, 212, 0.15)',
              color: 'var(--accent-cyan)',
              display: 'flex',
            }}
          >
            <Globe size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--accent-cyan)',
                }}
              >
                🌐 Consolidated Family View
              </span>
              <span
                className="mono"
                style={{
                  fontSize: '10px',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: 'var(--text-muted)',
                }}
              >
                {accounts.length} Linked Vaults
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {customConsolidatedMessage ||
                'Aggregated cross-broker wealth picture across all connected family member accounts.'}
            </div>
          </div>
        </div>

        {accounts.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Focus Single Vault:</span>
            <select
              value={selectedAccountId}
              onChange={(e) => {
                if (e.target.value !== 'ALL') {
                  setIndividualScope(e.target.value);
                }
              }}
              style={{
                background: 'rgba(0, 0, 0, 0.4)',
                color: 'var(--text-primary)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '6px',
                padding: '4px 8px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="ALL">Switch to Account...</option>
              {accounts.map((a) => {
                const aId = a.id || (a as any).account_id || a.userId;
                return (
                  <option key={aId} value={aId}>
                    {a.label} ({a.broker.toUpperCase()} - {a.userId})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>
    );
  }

  // Individual Mode Banner
  return (
    <div
      className={`glass-card ${className}`}
      style={{
        padding: '10px 18px',
        marginBottom: '20px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'linear-gradient(90deg, rgba(99, 102, 241, 0.12) 0%, rgba(168, 85, 247, 0.08) 100%)',
        border: '1px solid rgba(99, 102, 241, 0.35)',
        borderRadius: '12px',
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
          style={{
            padding: '6px',
            borderRadius: '8px',
            background: 'rgba(99, 102, 241, 0.2)',
            color: '#a5b4fc',
            display: 'flex',
          }}
        >
          <User size={18} />
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#a5b4fc',
              }}
            >
              👤 Individual Vault Mode: {activeAccount?.label || selectedAccountId}
            </span>
            {activeAccount && (
              <>
                <span
                  style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    padding: '1px 5px',
                    borderRadius: '4px',
                    background:
                      activeAccount.broker === 'ZERODHA'
                        ? 'rgba(255, 87, 34, 0.2)'
                        : 'rgba(124, 58, 237, 0.2)',
                    color: activeAccount.broker === 'ZERODHA' ? '#ff7043' : '#a78bfa',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                  }}
                >
                  {activeAccount.broker.toUpperCase()} · {activeAccount.userId}
                </span>
                <span
                  className="mono"
                  style={{
                    fontSize: '10px',
                    color: 'var(--text-muted)',
                  }}
                >
                  Weight: {Math.round((activeAccount.allocationWeight ?? 1.0) * 100)}%
                </span>
              </>
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {customIndividualMessage ||
              `Isolated view showing holdings, orders, margins, and reports strictly for this account.`}
          </div>
        </div>
      </div>

      <button
        onClick={setConsolidatedScope}
        className="btn-secondary"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '11px',
          padding: '6px 12px',
          fontWeight: 700,
          background: 'rgba(0, 245, 212, 0.1)',
          borderColor: 'rgba(0, 245, 212, 0.3)',
          color: 'var(--accent-cyan)',
        }}
      >
        <Globe size={13} /> Switch to Consolidated View
      </button>
    </div>
  );
}
