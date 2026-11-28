import { useState, useRef, useEffect } from 'react';
import { Globe, User, ChevronDown, Check } from 'lucide-react';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { AccountAvatar } from '../common/AccountAvatar';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import './PortfolioScopeBar.css';

interface PortfolioScopeBarProps {
  isCollapsed?: boolean;
}

export function PortfolioScopeBar({ isCollapsed = false }: PortfolioScopeBarProps) {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
  } = usePortfolioScope();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectIndividual = (accId: string) => {
    setIndividualScope(accId);
    setDropdownOpen(false);
  };

  const handleScopeBtnClick = (targetScope: 'consolidated' | 'individual') => {
    if (targetScope === 'consolidated') {
      setConsolidatedScope();
      setDropdownOpen(false);
    } else {
      if (scope === 'individual') {
        // Toggle dropdown if already in individual mode
        setDropdownOpen(!dropdownOpen);
      } else {
        // Switch to individual and pick first or existing account
        const firstId =
          selectedAccountId !== 'ALL'
            ? selectedAccountId
            : accounts.length > 0
            ? accounts[0].id || (accounts[0] as any).account_id || accounts[0].userId
            : 'ALL';
        setIndividualScope(firstId);
        setDropdownOpen(true);
      }
    }
  };

  if (isCollapsed) {
    return (
      <div className="portfolio-scope-container collapsed" ref={dropdownRef}>
        <div className="scope-pill-switch collapsed" role="group" aria-label="Portfolio Scope Switcher">
          <button
            type="button"
            className={`scope-btn mini ${scope === 'consolidated' ? 'active consolidated' : ''}`}
            onClick={() => handleScopeBtnClick('consolidated')}
            data-tooltip={`Consolidated Scope (${accounts.length} linked vaults)`}
            aria-label="Consolidated Scope"
            aria-pressed={scope === 'consolidated'}
          >
            <Globe size={14} />
          </button>

          <button
            type="button"
            className={`scope-btn mini ${scope === 'individual' ? 'active individual' : ''}`}
            onClick={() => handleScopeBtnClick('individual')}
            data-tooltip={`Vault: ${activeAccount ? activeAccount.label : 'Select Vault'}`}
            aria-label="Individual Vault Scope"
            aria-pressed={scope === 'individual'}
          >
            <User size={14} />
          </button>
        </div>

        {dropdownOpen && (
          <div className="account-dropdown-menu collapsed-flyout">
            <div className="account-dropdown-header">
              <span>Select Account Vault</span>
              <span className="mono">{accounts.length} Connected</span>
            </div>

            <div className="account-dropdown-list">
              {accounts.map((acc) => {
                const accId = acc.id || (acc as any).account_id || acc.userId;
                const isSelected = scope === 'individual' && selectedAccountId === accId;
                const broker = (acc.broker || '').toLowerCase();
                const weightPct = acc.holdingsAllocationPct !== undefined 
                  ? Math.round(acc.holdingsAllocationPct) 
                  : Math.round((acc.allocationWeight ?? 0) * 100);

                return (
                  <div
                    key={accId}
                    className={`account-option-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectIndividual(accId)}
                  >
                    <div className="account-option-left">
                      <span className="account-option-name">{acc.label}</span>
                      <span className="account-option-sub">
                        <BrokerLogo broker={broker} size="xs" />
                        <span className="mono">{acc.userId}</span>
                      </span>
                    </div>

                    <div className="account-option-right">
                      <span className="account-weight-tag mono">{weightPct}%</span>
                      {isSelected && <Check size={14} className="account-selected-check" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="portfolio-scope-container" ref={dropdownRef}>
      <div className="scope-pill-switch" role="group" aria-label="Portfolio Scope Switcher">
        {/* Consolidated Tab */}
        <button
          type="button"
          className={`scope-btn ${scope === 'consolidated' ? 'active consolidated' : ''}`}
          onClick={() => handleScopeBtnClick('consolidated')}
          title="Consolidated Family Mode - Aggregates all linked accounts"
          aria-pressed={scope === 'consolidated'}
        >
          <Globe size={13} className="scope-btn-icon" />
          <span className="scope-btn-label">All Vaults</span>
          <span className="scope-badge-count">{accounts.length || 0}</span>
        </button>

        {/* Individual Tab */}
        <button
          type="button"
          className={`scope-btn ${scope === 'individual' ? 'active individual' : ''}`}
          onClick={() => handleScopeBtnClick('individual')}
          title="Individual Vault Mode - Shows isolated account data"
          aria-pressed={scope === 'individual'}
        >
          {activeAccount ? (
            <AccountAvatar account={activeAccount} size={15} />
          ) : (
            <User size={13} className="scope-btn-icon" />
          )}
          <span className="scope-btn-label">
            {activeAccount ? activeAccount.label : 'Single Vault'}
          </span>
          <ChevronDown
            size={11}
            className="scope-chevron-icon"
            style={{
              transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
            }}
          />
        </button>
      </div>

      {/* Dropdown for picking accounts */}
      {dropdownOpen && (
        <div className="account-dropdown-menu">
          <div className="account-dropdown-header">
            <span>Select Account Vault</span>
            <span className="mono">{accounts.length} Connected</span>
          </div>

          <div className="account-dropdown-list">
            {accounts.map((acc) => {
              const accId = acc.id || (acc as any).account_id || acc.userId;
              const isSelected = scope === 'individual' && selectedAccountId === accId;
              const broker = (acc.broker || '').toLowerCase();
              const weightPct = acc.holdingsAllocationPct !== undefined 
                ? Math.round(acc.holdingsAllocationPct) 
                : Math.round((acc.allocationWeight ?? 0) * 100);

              return (
                <div
                  key={accId}
                  className={`account-option-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleSelectIndividual(accId)}
                >
                  <div className="account-option-left" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AccountAvatar account={acc} size={22} />
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span className="account-option-name">{acc.label}</span>
                      <span className="account-option-sub">
                        <BrokerLogo broker={broker} size="xs" />
                        <span className="mono">{acc.userId}</span>
                      </span>
                    </div>
                  </div>

                  <div className="account-option-right">
                    <span className="account-weight-tag mono">{weightPct}%</span>
                    {isSelected && <Check size={14} className="account-selected-check" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
