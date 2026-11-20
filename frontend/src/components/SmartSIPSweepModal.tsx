import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Sparkles, 
  TrendingUp, 
  ShieldCheck, 
  ArrowRight, 
  CheckCircle2, 
  AlertTriangle, 
  Loader2, 
  Check
} from 'lucide-react';
import { Account, SIPItem } from '../types';
import { BrokerLogo } from './BrokerLogo';
import { formatCurrency, resolveSipFundDisplay } from '../utils/formatters';
import { executeSmartSIPSweep } from '../utils/api';
import './SmartSIPSweepModal.css';

export interface IndexETFOption {
  symbol: string;
  name: string;
  category: string;
  ter: number; // Total Expense Ratio %
  trackingError: string;
  aum: string;
}

export const POPULAR_INDEX_ETFS: IndexETFOption[] = [
  {
    symbol: 'NIFTYBEES',
    name: 'Nippon India Nifty 50 BeES ETF',
    category: 'Large Cap (India Top 50)',
    ter: 0.04,
    trackingError: '0.03%',
    aum: '₹32,400 Cr'
  },
  {
    symbol: 'JUNIORBEES',
    name: 'Nippon India Nifty Next 50 Junior BeES',
    category: 'Next 50 (Large-Mid Cap)',
    ter: 0.12,
    trackingError: '0.06%',
    aum: '₹6,800 Cr'
  },
  {
    symbol: 'MID150BEES',
    name: 'Mirae Asset Nifty Midcap 150 ETF',
    category: 'Mid Cap (Top 150 Midcaps)',
    ter: 0.05,
    trackingError: '0.05%',
    aum: '₹3,200 Cr'
  },
  {
    symbol: 'MON100',
    name: 'Motilal Oswal Nasdaq 100 ETF',
    category: 'US Mega-Cap Tech / Global',
    ter: 0.58,
    trackingError: '0.12%',
    aum: '₹7,500 Cr'
  }
];

export interface SmartSIPSweepModalProps {
  isOpen: boolean;
  onClose: () => void;
  sip: SIPItem | null;
  accounts: Account[];
  onSuccess?: (res: any) => void;
}

export const SmartSIPSweepModal: React.FC<SmartSIPSweepModalProps> = ({
  isOpen,
  onClose,
  sip,
  accounts,
  onSuccess
}) => {
  const [selectedSweepMode, setSelectedSweepMode] = useState<'ETF' | 'VAULT'>('ETF');
  const [selectedEtfSymbol, setSelectedEtfSymbol] = useState<string>('NIFTYBEES');
  const [selectedVaultId, setSelectedVaultId] = useState<string>('');
  const [pauseSourceSip, setPauseSourceSip] = useState(true);
  const [expectedCagr, setExpectedCagr] = useState<number>(12.0);
  const [sourceExpenseRatio, setSourceExpenseRatio] = useState<number>(1.85);

  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Initialize vault selection
  useEffect(() => {
    if (accounts.length > 0 && !selectedVaultId) {
      setSelectedVaultId(accounts[0].id);
    }
  }, [accounts, selectedVaultId]);

  // Reset modal state on open
  useEffect(() => {
    if (isOpen) {
      setExecutionResult(null);
      setExecutionError(null);
      setIsExecuting(false);
    }
  }, [isOpen, sip]);

  // Lock body scroll
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = orig;
    };
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExecuting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExecuting, onClose]);

  const activeEtf = useMemo(() => {
    return POPULAR_INDEX_ETFS.find(e => e.symbol === selectedEtfSymbol) || POPULAR_INDEX_ETFS[0];
  }, [selectedEtfSymbol]);

  const monthlyAmount = useMemo(() => {
    if (!sip) return 5000;
    const amt = sip.installment_amount ?? (sip as any).installmentAmount ?? 5000;
    if (sip.frequency?.toUpperCase() === 'WEEKLY') {
      return amt * 4.33;
    }
    return amt;
  }, [sip]);

  const targetExpenseRatio = useMemo(() => {
    return selectedSweepMode === 'ETF' ? activeEtf.ter : 0.0;
  }, [selectedSweepMode, activeEtf]);

  const terDelta = useMemo(() => {
    return Math.max(0, sourceExpenseRatio - targetExpenseRatio);
  }, [sourceExpenseRatio, targetExpenseRatio]);

  const annualSavings = useMemo(() => {
    return (monthlyAmount * 12 * terDelta) / 100;
  }, [monthlyAmount, terDelta]);

  // Compounding math: 3Y, 5Y, 10Y
  const projections = useMemo(() => {
    const calc = (years: number, ter: number) => {
      const netCagr = Math.max(0.01, (expectedCagr - ter) / 100);
      const monthlyRate = Math.pow(1 + netCagr, 1 / 12) - 1;
      const months = years * 12;
      const invested = monthlyAmount * months;
      const corpus = monthlyRate > 0 
        ? monthlyAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
        : invested;
      return { invested, corpus };
    };

    return [3, 5, 10].map(years => {
      const base = calc(years, sourceExpenseRatio);
      const sweep = calc(years, targetExpenseRatio);
      const wealthGain = sweep.corpus - base.corpus;
      return {
        years,
        invested: base.invested,
        baseCorpus: base.corpus,
        sweepCorpus: sweep.corpus,
        wealthGain,
        wealthGainPct: ((wealthGain / base.corpus) * 100)
      };
    });
  }, [monthlyAmount, expectedCagr, sourceExpenseRatio, targetExpenseRatio]);

  const handleExecute = async () => {
    if (!sip || isExecuting) return;
    setIsExecuting(true);
    setExecutionError(null);
    try {
      const sipId = sip.sip_id || (sip as any).sipId || 'SIP-UNKNOWN';
      const fundDisplay = resolveSipFundDisplay(sip);
      const fundSymbol = fundDisplay.displaySymbol || sip.tradingsymbol || (sip as any).symbol || 'MF-SCHEME';
      const fundName = fundDisplay.displayName;
      const accId = sip.account_id || (sip as any).accountId || 'ALL';

      const res = await executeSmartSIPSweep({
        source_sip_id: sipId,
        source_fund_symbol: fundSymbol,
        source_fund_name: fundName,
        monthly_amount: monthlyAmount,
        action: selectedSweepMode === 'ETF' ? 'SWEEP_TO_ETF' : 'SWEEP_TO_VAULT',
        target_symbol: selectedSweepMode === 'ETF' ? activeEtf.symbol : `VAULT:${selectedVaultId}`,
        target_name: selectedSweepMode === 'ETF' ? activeEtf.name : `Vault Allocation (${selectedVaultId})`,
        target_account_id: selectedSweepMode === 'ETF' ? accId : selectedVaultId,
        pause_source: pauseSourceSip,
        expected_cagr: expectedCagr,
        source_expense_ratio: sourceExpenseRatio,
        target_expense_ratio: targetExpenseRatio,
        account_id: accId
      });

      setExecutionResult(res);
      if (onSuccess) {
        onSuccess(res);
      }
    } catch (err: any) {
      setExecutionError(err?.message || 'Failed to execute Smart SIP Sweep. Please verify broker connectivity.');
    } finally {
      setIsExecuting(false);
    }
  };

  if (!isOpen || !sip) return null;

  const fundDisplay = resolveSipFundDisplay(sip);
  const fundName = fundDisplay.displayName;
  const sipId = sip.sip_id || (sip as any).sipId || 'N/A';
  const brokerName = sip.broker || 'ZERODHA';

  return (
    <div className="sip-sweep-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="sip-sweep-title">
      <div className="sip-sweep-container" onClick={e => e.stopPropagation()}>
        {/* ── Modal Header ── */}
        <div className="sip-sweep-header">
          <div className="sip-sweep-title-stack">
            <div className="sip-sweep-badge-row">
              <span className="sip-sweep-pill-badge amber">
                <Sparkles size={11} /> SMART SIP SWEEP ROUTER
              </span>
              <span className="sip-sweep-pill-badge cyan">
                <ShieldCheck size={11} /> ZERO EXPENSE DRAG
              </span>
            </div>
            <h2 id="sip-sweep-title" className="sip-sweep-title">
              SIP Pause &amp; Direct Reallocation Router
            </h2>
            <div className="sip-sweep-meta-sub">
              <span>Source Commitment: <strong>{formatCurrency(monthlyAmount)}/mo</strong></span>
              <span className="meta-dot">·</span>
              <span className="mono">SIP #{sipId}</span>
              <span className="meta-dot">·</span>
              <span>Vault: <strong>{sip.account_id || 'Primary'}</strong> ({brokerName})</span>
            </div>
          </div>

          <button 
            type="button" 
            className="sip-sweep-close-btn" 
            onClick={onClose}
            disabled={isExecuting}
            aria-label="Close Smart SIP Sweep modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── Modal Body ── */}
        <div className="sip-sweep-body">
          {/* Execution Error Banner */}
          {executionError && (
            <div className="sip-sweep-alert error">
              <AlertTriangle size={16} />
              <div>
                <strong>Reallocation Error</strong>
                <p>{executionError}</p>
              </div>
            </div>
          )}

          {/* Results View */}
          {executionResult ? (
            <div className="sip-sweep-result-view">
              <div className="sip-sweep-result-banner success">
                <CheckCircle2 size={28} className="text-emerald" />
                <div>
                  <h3 className="result-heading">Smart SIP Sweep Executed Successfully</h3>
                  <p className="result-sub">
                    Source monthly outflow of {formatCurrency(monthlyAmount)} redirected to <strong>{executionResult.target_name}</strong>.
                  </p>
                </div>
              </div>

              {/* Annual Savings Trophy */}
              <div className="sip-sweep-savings-trophy">
                <div className="trophy-metric">
                  <span className="label">ANNUAL TER FEE ELIMINATED</span>
                  <span className="val text-amber mono">
                    +{formatCurrency(executionResult.annual_fee_savings)} / year
                  </span>
                </div>
                <div className="trophy-metric">
                  <span className="label">FEE DRAG REDUCTION</span>
                  <span className="val text-emerald mono">
                    -{executionResult.ter_savings_pct}% TER
                  </span>
                </div>
                <div className="trophy-metric">
                  <span className="label">10-YEAR COMPOUNDING BONUS</span>
                  <span className="val text-cyan mono">
                    +{formatCurrency(executionResult.projections?.[2]?.wealth_gain || 0)}
                  </span>
                </div>
              </div>

              {/* Receipt Box */}
              <div className="sip-sweep-receipt-card">
                <div className="receipt-row">
                  <span className="label">Source Scheme:</span>
                  <span className="val">{executionResult.source_fund_name}</span>
                </div>
                <div className="receipt-row">
                  <span className="label">Source SIP Status:</span>
                  <span className="val"><strong className="text-amber">{executionResult.pause_status}</strong></span>
                </div>
                <div className="receipt-row">
                  <span className="label">Redirected Target:</span>
                  <span className="val"><strong>{executionResult.target_symbol}</strong> ({executionResult.target_name})</span>
                </div>
                <div className="receipt-row">
                  <span className="label">Target Monthly Commitment:</span>
                  <span className="val mono">{formatCurrency(executionResult.monthly_reallocated_amount)}</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Source Scheme Overview Card */}
              <div className="sip-source-overview-card">
                <div className="source-top-row">
                  <div className="source-info">
                    <span className="source-label">ACTIVE OUTFLOW SOURCE</span>
                    <h3 className="source-fund-name">{fundName}</h3>
                    <div className="source-meta-tags">
                      <span className="tag mono">{sip.tradingsymbol || 'MF_SCHEME'}</span>
                      <span className="tag">{sip.frequency || 'MONTHLY'}</span>
                      <span className="tag">Installment: {formatCurrency(monthlyAmount)}</span>
                    </div>
                  </div>

                  <div className="source-ter-box">
                    <span className="ter-label">EST. EXPENSE RATIO (TER)</span>
                    <div className="ter-input-wrap">
                      <input 
                        type="number" 
                        step="0.05"
                        min="0.1" 
                        max="3.0"
                        value={sourceExpenseRatio}
                        onChange={e => setSourceExpenseRatio(parseFloat(e.target.value) || 0)}
                        className="ter-input mono"
                        aria-label="Source fund expense ratio"
                      />
                      <span className="unit">%</span>
                    </div>
                    <span className="ter-sub">Active Fund Drag</span>
                  </div>
                </div>

                <div className="source-toggle-row">
                  <label className="source-checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={pauseSourceSip}
                      onChange={e => setPauseSourceSip(e.target.checked)}
                      className="source-checkbox"
                    />
                    <span>Pause source SIP commitment immediately upon sweep (prevent duplicate cash outflow)</span>
                  </label>
                </div>
              </div>

              {/* Target Reallocation Strategy Selector */}
              <div className="sip-target-section">
                <div className="section-header-row">
                  <span className="section-title">
                    <ArrowRight size={13} className="text-cyan" /> Select Sweep Target Reallocation Strategy
                  </span>
                  <div className="sweep-mode-tabs">
                    <button 
                      type="button" 
                      className={`sweep-tab-btn ${selectedSweepMode === 'ETF' ? 'active' : ''}`}
                      onClick={() => setSelectedSweepMode('ETF')}
                    >
                      Low-Cost Index ETF (Recommended)
                    </button>
                    <button 
                      type="button" 
                      className={`sweep-tab-btn ${selectedSweepMode === 'VAULT' ? 'active' : ''}`}
                      onClick={() => setSelectedSweepMode('VAULT')}
                    >
                      Target Family Vault
                    </button>
                  </div>
                </div>

                {selectedSweepMode === 'ETF' ? (
                  /* ETF Selection Grid */
                  <div className="etf-selection-grid">
                    {POPULAR_INDEX_ETFS.map(etf => {
                      const isSelected = selectedEtfSymbol === etf.symbol;
                      const expenseSaving = Math.max(0, sourceExpenseRatio - etf.ter);

                      return (
                        <div 
                          key={etf.symbol}
                          className={`etf-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => setSelectedEtfSymbol(etf.symbol)}
                        >
                          <div className="etf-card-top">
                            <div>
                              <strong className="etf-symbol mono">{etf.symbol}</strong>
                              <div className="etf-category">{etf.category}</div>
                            </div>
                            <span className="etf-ter-pill mono">
                              {etf.ter}% TER
                            </span>
                          </div>

                          <div className="etf-name">{etf.name}</div>

                          <div className="etf-card-footer">
                            <span className="etf-meta">AUM: {etf.aum}</span>
                            <span className="etf-saving-tag text-emerald">
                              Save ~{expenseSaving.toFixed(2)}% fee/yr
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Vault Selection */
                  <div className="vault-selection-card">
                    <span className="vault-selector-label">
                      Select Target Family Account to Absorb Monthly Capital:
                    </span>
                    <div className="vault-options-grid">
                      {accounts.map(acc => {
                        const isSelected = selectedVaultId === acc.id;
                        return (
                          <div 
                            key={acc.id}
                            className={`vault-option-card ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedVaultId(acc.id)}
                          >
                            <BrokerLogo broker={acc.broker || 'ZERODHA'} size="sm" />
                            <div>
                              <strong>{acc.label}</strong>
                              <div className="vault-acc-id mono">ID: {acc.id}</div>
                            </div>
                            {isSelected && <Check size={14} className="text-cyan checkmark" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Compounding Simulation Studio */}
              <div className="compounding-studio-card">
                <div className="compounding-header">
                  <div className="compounding-title">
                    <TrendingUp size={14} color="var(--accent-cyan)" />
                    <span>Compounding Wealth Delta Simulation Studio</span>
                  </div>

                  <div className="cagr-control-group">
                    <span className="cagr-label">Benchmark Market CAGR:</span>
                    <div className="cagr-preset-pills">
                      {[10, 12, 14].map(cagr => (
                        <button
                          key={cagr}
                          type="button"
                          className={`cagr-pill ${expectedCagr === cagr ? 'active' : ''}`}
                          onClick={() => setExpectedCagr(cagr)}
                        >
                          {cagr}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Savings Trophy Banner */}
                <div className="compounding-summary-strip">
                  <div className="summary-item">
                    <span className="sub">Annual Expense Savings</span>
                    <span className="main text-amber mono">
                      +{formatCurrency(annualSavings)} / year
                    </span>
                  </div>
                  <div className="summary-item">
                    <span className="sub">10-Year Fee Arbitrage Delta</span>
                    <span className="main text-emerald mono">
                      +{formatCurrency(projections[2].wealthGain)} ({projections[2].wealthGainPct.toFixed(1)}% extra corpus)
                    </span>
                  </div>
                </div>

                {/* Horizon Grid */}
                <div className="projections-horizon-grid">
                  {projections.map(p => (
                    <div key={p.years} className="horizon-card">
                      <div className="horizon-title mono">{p.years}-YEAR HORIZON</div>
                      <div className="horizon-invested">Invested: {formatCurrency(p.invested)}</div>
                      <div className="horizon-compare">
                        <div className="corpus-row">
                          <span className="corpus-label">Active Scheme (TER {sourceExpenseRatio}%):</span>
                          <span className="corpus-val mono">{formatCurrency(p.baseCorpus)}</span>
                        </div>
                        <div className="corpus-row highlight">
                          <span className="corpus-label">Index Sweep (TER {targetExpenseRatio}%):</span>
                          <span className="corpus-val text-emerald mono">{formatCurrency(p.sweepCorpus)}</span>
                        </div>
                      </div>
                      <div className="horizon-delta text-cyan mono">
                        Net Profit Delta: +{formatCurrency(p.wealthGain)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── Modal Footer ── */}
        <div className="sip-sweep-footer">
          <div className="footer-left">
            <span className="protection-note">
              <ShieldCheck size={13} className="text-cyan" />
              <span>Automated exchange mandate modification via Kite Coin API</span>
            </span>
          </div>

          <div className="footer-right">
            {executionResult ? (
              <button 
                type="button" 
                className="sip-btn-confirm finish" 
                onClick={onClose}
              >
                <Check size={14} /> Done &amp; Refresh SIPs
              </button>
            ) : (
              <>
                <button 
                  type="button" 
                  className="sip-btn-cancel" 
                  onClick={onClose}
                  disabled={isExecuting}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  className="sip-btn-confirm" 
                  onClick={handleExecute}
                  disabled={isExecuting}
                >
                  {isExecuting ? (
                    <>
                      <Loader2 size={14} className="spinning" />
                      <span>Executing Sweep...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>Authorize Smart SIP Sweep</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
