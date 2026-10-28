import { useState, useRef, useEffect } from 'react';
import { Globe, User, ChevronDown, Check } from 'lucide-react';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import './PortfolioScopeBar.css';

export function PortfolioScopeBar() {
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
        setDropdownOpen(false);
      }
    }
  };

  return (
    <div className="portfolio-scope-container" ref={dropdownRef}>
      <div className="scope-pill-switch">
        {/* Consolidated Tab */}
        <button
          type="button"
          className={`scope-btn ${scope === 'consolidated' ? 'active consolidated' : ''}`}
          onClick={() => handleScopeBtnClick('consolidated')}
          title="Consolidated Family Mode - Aggregates all linked accounts"
        >
          <Globe size={14} />
          <span>Consolidated</span>
          <span className="scope-badge-count">{accounts.length || 0}</span>
        </button>

        {/* Individual Tab */}
        <button
          type="button"
          className={`scope-btn ${scope === 'individual' ? 'active individual' : ''}`}
          onClick={() => handleScopeBtnClick('individual')}
          title="Individual Vault Mode - Shows isolated account data"
        >
          <User size={14} />
          <span>
            {activeAccount ? activeAccount.label : 'Single Vault'}
          </span>
          <ChevronDown
            size={12}
            style={{
              transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s',
            }}
          />
        </button>
      </div>

      {/* Dropdown for picking accounts */}
      {dropdownOpen && (
        <div className="account-dropdown-menu">
          <div className="account-dropdown-header">
            <span>Select Account Vault</span>
            <span>{accounts.length} Connected</span>
          </div>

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
                    <span className={`account-broker-tag ${broker}`}>
                      {broker.toUpperCase()}
                    </span>
                    <span className="mono">{acc.userId}</span>
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="account-weight-tag mono">{weightPct}%</span>
                  {isSelected && <Check size={14} color="#6366f1" />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
