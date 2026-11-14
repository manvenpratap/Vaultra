import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Check,
  Calendar,
  Clock
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import {
  scanRegularDirectPlans,
  executeRegularDirectSwitch,
  RegularDirectScanResult,
  RegularDirectPlanItem
} from '../utils/api';
import './RegularToDirectSwitchModal.css';

export interface RegularToDirectSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchSuccess?: () => void;
  accountId?: string;
}

export const RegularToDirectSwitchModal: React.FC<RegularToDirectSwitchModalProps> = ({
  isOpen,
  onClose,
  onSwitchSuccess,
  accountId = 'ALL'
}) => {
  const [loadingScan, setLoadingScan] = useState(false);
  const [scanResult, setScanResult] = useState<RegularDirectScanResult | null>(null);
  const [selectedTranche, setSelectedTranche] = useState<1 | 2 | 3>(1);
  const [selectedFolios, setSelectedFolios] = useState<Set<string>>(new Set());
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExecutionResult(null);
    setErrorMsg(null);
    setSelectedFolios(new Set());
    setLoadingScan(true);

    scanRegularDirectPlans(accountId)
      .then(res => {
        setScanResult(res);
        // By default, select all items in Tranche 1 (Immediate Zero-Tax)
        const t1 = res.tranches.tranche_1_immediate_zero_tax.items || [];
        const t1Keys = new Set(t1.map(p => p.folio_number));
        setSelectedFolios(t1Keys);
        if (t1.length > 0) {
          setSelectedTranche(1);
        } else if (res.tranches.tranche_2_exit_load_maturing.count > 0) {
          setSelectedTranche(2);
        } else if (res.tranches.tranche_3_exemption_capped.count > 0) {
          setSelectedTranche(3);
        }
      })
      .catch(err => {
        setErrorMsg(err?.message || 'Failed to scan portfolio for Regular plans.');
      })
      .finally(() => {
        setLoadingScan(false);
      });
  }, [isOpen, accountId]);

  if (!isOpen) return null;

  const currentTrancheItems = (() => {
    if (!scanResult) return [];
    if (selectedTranche === 1) return scanResult.tranches.tranche_1_immediate_zero_tax.items;
    if (selectedTranche === 2) return scanResult.tranches.tranche_2_exit_load_maturing.items;
    return scanResult.tranches.tranche_3_exemption_capped.items;
  })();

  const handleToggleFolio = (folioNum: string) => {
    setSelectedFolios(prev => {
      const next = new Set(prev);
      if (next.has(folioNum)) {
        next.delete(folioNum);
      } else {
        next.add(folioNum);
      }
      return next;
    });
  };

  const handleToggleAllInTranche = () => {
    const trancheKeys = currentTrancheItems.map(p => p.folio_number);
    const allSelected = trancheKeys.every(k => selectedFolios.has(k));

    setSelectedFolios(prev => {
      const next = new Set(prev);
      if (allSelected) {
        trancheKeys.forEach(k => next.delete(k));
      } else {
        trancheKeys.forEach(k => next.add(k));
      }
      return next;
    });
  };

  const handleExecute = async () => {
    if (!scanResult) return;
    const toSwitch = scanResult.plans.filter(p => selectedFolios.has(p.folio_number));
    if (toSwitch.length === 0) {
      setErrorMsg('Please select at least one scheme to switch.');
      return;
    }

    setIsExecuting(true);
    setErrorMsg(null);
    try {
      const res = await executeRegularDirectSwitch(toSwitch);
      setExecutionResult(res);
      setTimeout(() => {
        if (onSwitchSuccess) onSwitchSuccess();
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to execute switch transition.');
    } finally {
      setIsExecuting(false);
    }
  };

  const selectedPlans = scanResult ? scanResult.plans.filter(p => selectedFolios.has(p.folio_number)) : [];
  const selectedValuation = selectedPlans.reduce((sum, p) => sum + p.current_value, 0);
  const selectedAnnualSavings = selectedPlans.reduce((sum, p) => sum + p.annual_commission_savings, 0);

  return (
    <div className="switch-direct-overlay" onClick={onClose}>
      <div className="switch-direct-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="switch-direct-header">
          <div className="switch-title-stack">
            <div className="switch-badge-row">
              <span className="switch-category-badge">Statutory Commission Sieve</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Section 112A &middot; Zero-Tax Optimization &middot; FY 2025/26
              </span>
            </div>
            <h3 className="switch-title">
              <Sparkles size={20} color="var(--accent-amber)" />
              1-Click Regular-to-Direct Switch Engine
            </h3>
            <p className="switch-subtitle">
              Eliminate recurring distributor commission drag by migrating Regular folios into Direct Growth equivalents with ₹0 tax & zero exit load.
            </p>
          </div>
          <button className="switch-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="switch-direct-body">
          {executionResult && (
            <div className="cas-alert-success" style={{ padding: '12px 16px', fontSize: '13px' }}>
              <CheckCircle2 size={18} />
              <div>
                <strong>{executionResult.message}</strong>
                <div className="mono" style={{ fontSize: '11.5px', marginTop: '2px', opacity: 0.9 }}>
                  10-Year Compounded Savings: {formatCurrency(executionResult.ten_year_projected_savings)}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="cas-alert-error">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {loadingScan ? (
            <div style={{ textAlign: 'center', padding: '48px 16px' }}>
              <Loader2 size={32} className="spin" style={{ margin: '0 auto 12px auto', color: 'var(--accent-cyan)' }} />
              <div className="mono bold" style={{ fontSize: '13px' }}>Scanning Portfolio for Regular Plans...</div>
              <div className="mono text-muted" style={{ fontSize: '11px', marginTop: '4px' }}>
                Computing Section 112A LTCG exemptions, exit load maturity cliffs, and TER savings
              </div>
            </div>
          ) : !scanResult || !scanResult.summary.has_regular_plans ? (
            <div style={{ textAlign: 'center', padding: '40px 16px', background: 'rgba(16, 185, 129, 0.05)', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
              <ShieldCheck size={36} color="var(--profit-green)" style={{ margin: '0 auto 10px auto' }} />
              <h4 className="bold" style={{ fontSize: '15px', color: 'var(--profit-green)', margin: '0 0 4px 0' }}>
                100% Direct Plan Efficiency!
              </h4>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '460px', margin: '0 auto' }}>
                All mutual fund schemes across your connected vaults and imported CAS folios are already Direct Growth plans. Zero distributor commission leak detected.
              </p>
            </div>
          ) : (
            <>
              {/* KPI Stat Cards */}
              <div className="switch-stats-grid">
                <div className="switch-stat-card warning">
                  <span className="switch-stat-label" style={{ color: 'var(--accent-amber)' }}>Annual Distributor Commission Leak</span>
                  <span className="switch-stat-val mono" style={{ color: 'var(--accent-amber)' }}>
                    {formatCurrency(scanResult.summary.total_annual_commission_leak)} / yr
                  </span>
                  <span className="switch-stat-sub">
                    ~{formatCurrency(scanResult.summary.total_10yr_compounded_leak)} lost over 10 years
                  </span>
                </div>

                <div className="switch-stat-card highlight">
                  <span className="switch-stat-label" style={{ color: 'var(--profit-green)' }}>Immediate Zero-Tax Switchable</span>
                  <span className="switch-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                    {formatCurrency(scanResult.summary.immediate_zero_tax_switchable_value)}
                  </span>
                  <span className="switch-stat-sub">
                    Saves {formatCurrency(scanResult.summary.immediate_annual_savings)}/yr with ₹0 tax & ₹0 load
                  </span>
                </div>

                <div className="switch-stat-card">
                  <span className="switch-stat-label">Sec 112A LTCG Annual Exemption</span>
                  <span className="switch-stat-val mono">
                    {formatCurrency(scanResult.summary.statutory_ltcg_exemption_remaining)}
                  </span>
                  <span className="switch-stat-sub">100% tax-free long-term gain bucket this FY</span>
                </div>
              </div>

              {/* Tranche Selector */}
              <div className="switch-tranche-nav">
                <button
                  type="button"
                  className={`switch-tranche-btn ${selectedTranche === 1 ? 'active' : ''}`}
                  onClick={() => setSelectedTranche(1)}
                >
                  <ShieldCheck size={14} />
                  <span>Tranche 1: Immediate Zero-Tax Switch</span>
                  <span className="switch-tranche-count">{scanResult.tranches.tranche_1_immediate_zero_tax.count}</span>
                </button>

                <button
                  type="button"
                  className={`switch-tranche-btn ${selectedTranche === 2 ? 'active' : ''}`}
                  onClick={() => setSelectedTranche(2)}
                >
                  <Clock size={14} />
                  <span>Tranche 2: Exit Load Maturing</span>
                  <span className="switch-tranche-count">{scanResult.tranches.tranche_2_exit_load_maturing.count}</span>
                </button>

                {scanResult.tranches.tranche_3_exemption_capped.count > 0 && (
                  <button
                    type="button"
                    className={`switch-tranche-btn ${selectedTranche === 3 ? 'active' : ''}`}
                    onClick={() => setSelectedTranche(3)}
                  >
                    <Calendar size={14} />
                    <span>Tranche 3: Exemption Capped</span>
                    <span className="switch-tranche-count">{scanResult.tranches.tranche_3_exemption_capped.count}</span>
                  </button>
                )}
              </div>

              {/* Plans List */}
              <div className="switch-plans-list">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={currentTrancheItems.length > 0 && currentTrancheItems.every(p => selectedFolios.has(p.folio_number))}
                      onChange={handleToggleAllInTranche}
                    />
                    <span>Select all in this tranche ({currentTrancheItems.length})</span>
                  </label>
                  <span>
                    {selectedTranche === 1
                      ? '✓ 0% Exit Load & 100% Tax-Free under Sec 112A'
                      : selectedTranche === 2
                      ? '⚠ Has 1% exit load — recommend waiting until 365-day cliff'
                      : 'ℹ Exceeds annual ₹1.25L exemption — recommend phased execution'}
                  </span>
                </div>

                {currentTrancheItems.map((plan: RegularDirectPlanItem) => {
                  const isSelected = selectedFolios.has(plan.folio_number);
                  return (
                    <div
                      key={plan.folio_number}
                      className={`switch-plan-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleToggleFolio(plan.folio_number)}
                    >
                      <div className="switch-card-top">
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleFolio(plan.folio_number)}
                            onClick={e => e.stopPropagation()}
                            style={{ marginTop: '3px' }}
                          />
                          <div className="switch-schemes-transition">
                            <div className="switch-from-line">
                              <span className="switch-badge-old">REGULAR</span>
                              <span className="bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                                {plan.current_scheme_name}
                              </span>
                            </div>
                            <div className="switch-to-line">
                              <ArrowRight size={13} color="var(--profit-green)" />
                              <span className="switch-badge-new">DIRECT</span>
                              <span className="bold" style={{ fontSize: '13px', color: 'var(--profit-green)' }}>
                                {plan.direct_scheme_name}
                              </span>
                            </div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', paddingLeft: '18px' }}>
                              Folio: {plan.folio_number} &middot; Vault: {plan.account_id} ({plan.broker})
                            </div>
                          </div>
                        </div>

                        <div className="switch-card-metrics">
                          <div>
                            <div className="mono bold" style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
                              {formatCurrency(plan.current_value)}
                            </div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Cost: {formatCurrency(plan.invested_amount)}
                            </div>
                          </div>
                          <div>
                            <div className="mono bold" style={{ fontSize: '13px', color: 'var(--profit-green)' }}>
                              +{formatCurrency(plan.annual_commission_savings)}/yr
                            </div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              TER Savings
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Friction & Recommendation Row */}
                      <div className="switch-friction-row">
                        <div className="switch-friction-tags">
                          {plan.exit_load_amount === 0 ? (
                            <span className="switch-tag zero-load">0% Exit Load</span>
                          ) : (
                            <span className="switch-tag has-load">1.0% Exit Load ({formatCurrency(plan.exit_load_amount)})</span>
                          )}

                          {plan.estimated_tax === 0 ? (
                            <span className="switch-tag zero-tax">₹0 Tax (Sec 112A Exempt)</span>
                          ) : (
                            <span className="switch-tag has-load">{plan.gain_type} Tax: {formatCurrency(plan.estimated_tax)}</span>
                          )}

                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Held {plan.holding_days} days
                          </span>
                        </div>

                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {plan.recommendation}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="switch-direct-footer">
          <div className="switch-footer-summary">
            {scanResult && selectedPlans.length > 0 && (
              <>
                <span className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                  {selectedPlans.length} Schemes ({formatCurrency(selectedValuation)})
                </span>
                <span className="mono bold" style={{ fontSize: '12px', color: 'var(--profit-green)' }}>
                  &middot; Saves +{formatCurrency(selectedAnnualSavings)} / yr in recurring commissions
                </span>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '6px 14px' }}>
              Close
            </button>
            {scanResult && scanResult.summary.has_regular_plans && (
              <button
                type="button"
                className="btn-primary"
                disabled={isExecuting || selectedPlans.length === 0}
                onClick={handleExecute}
                style={{ padding: '6px 18px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {isExecuting ? (
                  <>
                    <Loader2 size={13} className="spin" /> Executing Switch...
                  </>
                ) : (
                  <>
                    <Check size={14} /> Execute Zero-Tax Switch ({selectedPlans.length})
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
