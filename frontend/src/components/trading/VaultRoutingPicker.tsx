import React from 'react';
import {
  Zap,
  Layers,
  Receipt,
  ChevronDown,
  ChevronUp,
  SplitSquareVertical,
} from 'lucide-react';
import { AccountAvatar } from '../common/AccountAvatar';
import { SmartOrderRouterStrip } from './SmartOrderRouterStrip';
import { SplitResult } from '../../utils/orderSplit';
import { formatCurrency } from '../../utils/formatters';

export interface VaultAccountLite {
  id: string;
  label: string;
  broker: string;
  allocationWeight: number;
  avatarUrl?: string;
  avatar_url?: string;
}

export interface VaultRoutingPickerProps {
  isSingleAccountMode: boolean;
  singleAccount?: VaultAccountLite | null;
  activeAccounts: VaultAccountLite[];
  targetAccounts: VaultAccountLite[];
  routingMode: 'SOR' | 'PRO_RATA' | 'SINGLE';
  setRoutingMode: (mode: 'SOR' | 'PRO_RATA' | 'SINGLE') => void;
  isAllAccounts: boolean;
  setIsAllAccounts: (val: boolean) => void;
  selectedAccounts: string[];
  setSelectedAccounts: (ids: string[]) => void;
  autoSlice: boolean;
  setAutoSlice: (val: boolean) => void;
  showPanel: boolean;
  setShowPanel: (val: boolean) => void;
  isVaultsExpanded: boolean;
  setIsVaultsExpanded: (val: boolean) => void;
  proRataAllocations: SplitResult[];
  symbol: string;
  qty: number;
  txType: 'BUY' | 'SELL';
  product: 'CNC' | 'MIS' | 'NRML' | 'MTF';
  orderType: 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
  price: number;
  onOpenAuditLogs: () => void;
  onAnalysisUpdate: (analysis: any) => void;
}

export const VaultRoutingPicker: React.FC<VaultRoutingPickerProps> = ({
  isSingleAccountMode,
  singleAccount,
  activeAccounts,
  targetAccounts,
  routingMode,
  setRoutingMode,
  isAllAccounts,
  setIsAllAccounts,
  selectedAccounts,
  setSelectedAccounts,
  autoSlice,
  setAutoSlice,
  showPanel,
  setShowPanel,
  isVaultsExpanded,
  setIsVaultsExpanded,
  proRataAllocations,
  symbol,
  qty,
  txType,
  product,
  orderType,
  price,
  onOpenAuditLogs,
  onAnalysisUpdate,
}) => {
  if (isSingleAccountMode && singleAccount) {
    return (
      <div className="order-compact-bar">
        <div className="ocb-left">
          <div className="svr-dot live-pulse" />
          <AccountAvatar account={singleAccount} size={20} />
          <span className="ocb-title">{singleAccount.label}</span>
          <span className="ocb-meta mono">({singleAccount.id}) &middot; Direct</span>
        </div>
        <div className="ocb-right">
          <label
            className={`autoslice-toggle-chip ${autoSlice ? 'active' : ''}`}
            title="Automatically split large orders into micro-slices"
          >
            <input
              type="checkbox"
              checked={autoSlice}
              onChange={(e) => setAutoSlice(e.target.checked)}
            />
            <SplitSquareVertical size={12} color={autoSlice ? 'var(--profit-green)' : 'var(--text-muted)'} />
            <span className="mono slice-text">Iceberg</span>
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="order-routing-wrap">
      {/* Compact 1-Line Routing Summary Pill */}
      <div className="order-compact-bar">
        <div className="ocb-left">
          {routingMode === 'SOR' ? (
            <Zap size={13} color="var(--accent-cyan)" />
          ) : (
            <Layers size={13} color="var(--accent-cyan)" />
          )}
          <span className="ocb-title">
            {targetAccounts.length} Account{targetAccounts.length === 1 ? '' : 's'}
          </span>
          <span className="ocb-meta">
            &middot; {routingMode === 'SOR' ? 'Smart Router (SOR)' : isAllAccounts ? 'Auto Pro-Rata' : 'Custom Split'}
            {autoSlice ? ' · Iceberg' : ''}
          </span>
        </div>

        <div className="ocb-right">
          <button
            type="button"
            className="ocb-link-btn"
            onClick={() => setShowPanel(!showPanel)}
            aria-expanded={showPanel}
          >
            <span>{showPanel ? 'Hide' : 'Customize'}</span>
            {showPanel ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Expandable Full Multi-Account Routing & Split Panel */}
      {showPanel && (
        <div className="order-routing-drawer animated-fade-in">
          <div className="routing-mode-selector-bar">
            <div className="rms-tabs">
              <button
                type="button"
                className={`rms-tab ${routingMode === 'SOR' ? 'active sor' : ''}`}
                onClick={() => setRoutingMode('SOR')}
                title="Smart Order Router: Best-execution bid-ask spread & statutory cost routing"
              >
                <Zap size={12} className={routingMode === 'SOR' ? 'sor-pulse' : ''} />
                <span>Smart Router (SOR)</span>
                <span className="rms-badge">Best Execution</span>
              </button>
              <button
                type="button"
                className={`rms-tab ${routingMode === 'PRO_RATA' ? 'active' : ''}`}
                onClick={() => setRoutingMode('PRO_RATA')}
                title="Pro-rata allocation across vaults according to capital allocation weight"
              >
                <Layers size={12} />
                <span>Pro-Rata Vaults</span>
              </button>
            </div>

            <button
              type="button"
              className="rms-audit-btn"
              onClick={onOpenAuditLogs}
              title="View Realized Price Improvements & Statutory Savings Audit Trail"
            >
              <Receipt size={12} />
              <span>SOR Audit Trail</span>
            </button>
          </div>

          {routingMode === 'SOR' ? (
            <SmartOrderRouterStrip
              symbol={symbol}
              quantity={Number(qty) || 1}
              transactionType={txType}
              product={product}
              orderType={orderType}
              price={Number(price) || undefined}
              onOpenAuditLogs={onOpenAuditLogs}
              onAnalysisUpdate={onAnalysisUpdate}
            />
          ) : (
            <div className="vaults-allocation-section">
              <div className="vaults-unified-bar">
                <label className="vaults-toggle-label">
                  <input
                    type="checkbox"
                    checked={isAllAccounts}
                    onChange={(e) => setIsAllAccounts(e.target.checked)}
                  />
                  <span className="vth-text">
                    <Layers size={13} color="var(--accent-cyan)" />
                    <span className="vth-title">Auto-split pro-rata</span>
                  </span>
                </label>

                <div className="vaults-bar-right">
                  <label
                    className={`autoslice-toggle-chip ${autoSlice ? 'active' : ''}`}
                    title="Automatically splits high-volume lots into micro-slices to reduce slippage"
                  >
                    <input
                      type="checkbox"
                      checked={autoSlice}
                      onChange={(e) => setAutoSlice(e.target.checked)}
                    />
                    <SplitSquareVertical size={12} color={autoSlice ? 'var(--profit-green)' : 'var(--text-muted)'} />
                    <span className="mono slice-text">Iceberg Slice</span>
                  </label>

                  {targetAccounts.length > 0 && qty > 0 && (
                    <button
                      type="button"
                      className={`vaults-summary-pill ${isVaultsExpanded ? 'expanded' : ''}`}
                      onClick={() => setIsVaultsExpanded(!isVaultsExpanded)}
                      aria-expanded={isVaultsExpanded}
                    >
                      <span className="mono vsp-badge">{targetAccounts.length} Vaults</span>
                      <span className="mono vsp-shares">{qty} sh</span>
                      {isVaultsExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  )}
                </div>
              </div>

              {!isAllAccounts && (
                <div className="custom-accounts-grid">
                  {activeAccounts.map((acc) => {
                    const isSelected = selectedAccounts.includes(acc.id);
                    return (
                      <label key={acc.id} className={`custom-account-chip ${isSelected ? 'selected' : ''}`}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedAccounts([...selectedAccounts, acc.id]);
                            else setSelectedAccounts(selectedAccounts.filter((id) => id !== acc.id));
                          }}
                        />
                        <div className="chip-content">
                          <span className="chip-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <AccountAvatar account={acc} size={18} />
                            <span>{acc.label}</span>
                          </span>
                          <span className="mono chip-broker" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <span>{(acc.allocationWeight * 100).toFixed(0)}%</span>
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {isVaultsExpanded && targetAccounts.length > 0 && (
                <div className="vault-table-wrapper animated-fade-in">
                  <div className="vault-table-head-info mono">
                    <span>Weight Allocation across {targetAccounts.length} Connected Vaults</span>
                    <span className="text-secondary">{qty} Total Shares</span>
                  </div>
                  <table className="vault-table">
                    <thead>
                      <tr>
                        <th>Vault account</th>
                        <th style={{ textAlign: 'center' }}>Weight</th>
                        <th style={{ textAlign: 'right' }}>Shares</th>
                        <th style={{ textAlign: 'right' }}>Est. value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {proRataAllocations.map((alloc) => {
                        const acct = activeAccounts.find((a) => a.id === alloc.accountId);
                        return (
                        <tr key={alloc.accountId}>
                          <td>
                            <div className="vault-cell-account" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <AccountAvatar account={acct} label={alloc.label} broker={alloc.broker} size={20} />
                              <span className="vault-name">{alloc.label}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'center' }} className="mono text-muted">
                            {(alloc.weight * 100).toFixed(1)}%
                          </td>
                          <td style={{ textAlign: 'right' }} className="mono bold">
                            {alloc.qty} <span className="text-muted" style={{ fontWeight: 400, fontSize: '11px' }}>shares</span>
                          </td>
                          <td style={{ textAlign: 'right' }} className="mono text-secondary">
                            {formatCurrency(alloc.estValue)}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
