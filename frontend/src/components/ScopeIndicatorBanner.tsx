import React from 'react';
import { Globe, User } from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import './ScopeIndicatorBanner.css';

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
      <div className={`scope-ribbon consolidated ${className}`} style={style}>
        <div className="scope-ribbon-left">
          <span className="scope-badge-pill">
            <Globe size={12} /> Consolidated · {accounts.length} Vaults
          </span>
          <span className="scope-message-text" title={customConsolidatedMessage || 'Aggregated cross-broker wealth picture across all connected family member accounts.'}>
            {customConsolidatedMessage || 'Aggregated cross-broker family wealth view'}
          </span>
        </div>

        {accounts.length > 0 && (
          <div className="scope-ribbon-right">
            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Focus Vault:</span>
            <select
              value={selectedAccountId}
              onChange={(e) => {
                if (e.target.value !== 'ALL') {
                  setIndividualScope(e.target.value);
                }
              }}
              className="scope-quick-select"
            >
              <option value="ALL">All Vaults...</option>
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

  // Individual Mode Ribbon
  return (
    <div className={`scope-ribbon individual ${className}`} style={style}>
      <div className="scope-ribbon-left">
        <span className="scope-badge-pill">
          <User size={12} /> {activeAccount?.label || selectedAccountId}
        </span>
        {activeAccount && (
          <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            {activeAccount.broker.toUpperCase()} · {activeAccount.userId} ({Math.round((activeAccount.allocationWeight ?? 1.0) * 100)}%)
          </span>
        )}
        <span className="scope-message-text" title={customIndividualMessage || 'Isolated view showing holdings, orders, margins, and reports strictly for this account.'}>
          {customIndividualMessage || 'Isolated vault execution & ledger view'}
        </span>
      </div>

      <div className="scope-ribbon-right">
        <button
          type="button"
          onClick={setConsolidatedScope}
          className="btn-secondary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '10.5px',
            padding: '2px 8px',
            minHeight: '24px',
            fontWeight: 700,
            background: 'rgba(0, 245, 212, 0.1)',
            borderColor: 'rgba(0, 245, 212, 0.3)',
            color: 'var(--accent-cyan)',
          }}
        >
          <Globe size={11} /> All Vaults
        </button>
      </div>
    </div>
  );
}
