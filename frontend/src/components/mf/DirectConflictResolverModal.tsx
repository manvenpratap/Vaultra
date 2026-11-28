import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Scale, 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  Loader2, 
  Check, 
  Layers, 
  Receipt,
  Sparkles,
  Percent
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { 
  resolveDirectConflict, 
  ResolveDirectConflictPayload,
  simulateTransitionTax,
  TransitionTaxSimulationResult
} from '../../utils/api';
import './DirectConflictResolverModal.css';

export interface DirectConflictResolverModalProps {
  isOpen: boolean;
  onClose: () => void;
  stock: any | null;
  accountId?: string;
  onSuccess?: (res: any) => void;
}

export const DirectConflictResolverModal: React.FC<DirectConflictResolverModalProps> = ({
  isOpen,
  onClose,
  stock,
  accountId = 'ALL',
  onSuccess
}) => {
  const [selectedAction, setSelectedAction] = useState<'TRIM_DIRECT_EQUITY' | 'HEDGE_DERIVATIVE' | 'ACKNOWLEDGE'>('TRIM_DIRECT_EQUITY');
  const [trimShares, setTrimShares] = useState<number>(0);
  const targetCapPct = 10.0;
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Folio Tax-Loss & Gain Transition Sieve State
  const [holdingPeriod, setHoldingPeriod] = useState<'LTCG' | 'STCG'>('LTCG');
  const [taxSim, setTaxSim] = useState<TransitionTaxSimulationResult | null>(null);
  const [isSimulatingTax, setIsSimulatingTax] = useState(false);
  const [applyGainNeutralizer, setApplyGainNeutralizer] = useState(true);

  // Initialize shares when stock opens
  useEffect(() => {
    if (stock) {
      setExecutionResult(null);
      setExecutionError(null);
      setIsExecuting(false);
      setSelectedAction('TRIM_DIRECT_EQUITY');

      const recShares = stock.recommended_trim_shares || (stock.ltp > 0 && stock.recommended_trim_val ? Math.max(1, Math.round(stock.recommended_trim_val / stock.ltp)) : 10);
      setTrimShares(recShares);
    }
  }, [stock, isOpen]);

  // Lock body scroll
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = orig;
    };
  }, [isOpen]);

  // Keyboard Escape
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

  const ltp = stock?.ltp || (stock?.direct_stock_val && stock?.recommended_trim_shares ? stock.direct_stock_val / (stock.recommended_trim_shares * 2) : 2500);
  const trimAmount = useMemo(() => {
    return trimShares * ltp;
  }, [trimShares, ltp]);

  const projectedNewWeight = useMemo(() => {
    if (!stock || stock.combined_total_val <= 0) return 0;
    const currentCombined = stock.combined_total_val;
    const currentWeight = stock.effective_lookthrough_weight_pct || 12.5;
    const newCombined = Math.max(0, currentCombined - trimAmount);
    return Math.max(0, Math.round((newCombined / currentCombined) * currentWeight * 10) / 10);
  }, [stock, trimAmount]);

  const estimatedCharges = useMemo(() => {
    // STT (0.1%), Exchange txn (0.00297%), GST, SEBI fee
    const stt = Math.round(trimAmount * 0.001);
    const exch = Math.round(trimAmount * 0.0000297 * 100) / 100;
    const gst = Math.round(exch * 0.18 * 100) / 100;
    const total = Math.round((stt + exch + gst) * 100) / 100;
    return { stt, exch, gst, total };
  }, [trimAmount]);

  // Transition Tax Simulation Effect
  useEffect(() => {
    if (!isOpen || !stock || trimShares <= 0 || selectedAction !== 'TRIM_DIRECT_EQUITY') {
      return;
    }
    let cancelled = false;
    const runTaxSim = async () => {
      setIsSimulatingTax(true);
      try {
        const days = holdingPeriod === 'LTCG' ? 400 : 180;
        const res = await simulateTransitionTax({
          symbol: stock.symbol,
          asset_type: 'EQUITY',
          quantity: trimShares,
          price: ltp,
          holding_days: days,
          account_id: accountId
        });
        if (!cancelled) {
          setTaxSim(res);
        }
      } catch (err) {
        console.warn('Tax transition simulation failed:', err);
      } finally {
        if (!cancelled) {
          setIsSimulatingTax(false);
        }
      }
    };
    runTaxSim();
    return () => {
      cancelled = true;
    };
  }, [isOpen, stock, trimShares, ltp, holdingPeriod, selectedAction, accountId]);

  const activeTaxLiability = useMemo(() => {
    if (!taxSim) return 0;
    if (applyGainNeutralizer && taxSim.pairing_suggestion?.has_pairing) {
      return taxSim.pairing_suggestion.net_tax_with_harvesting;
    }
    return taxSim.estimated_tax;
  }, [taxSim, applyGainNeutralizer]);

  const activeNetProceeds = useMemo(() => {
    if (!taxSim) return Math.max(0, trimAmount - estimatedCharges.total);
    const statutory = taxSim.statutory_charges?.total || estimatedCharges.total;
    const exitLoad = taxSim.exit_load_amount || 0;
    return Math.max(0, Math.round((taxSim.gross_proceeds - activeTaxLiability - exitLoad - statutory) * 100) / 100);
  }, [taxSim, activeTaxLiability, trimAmount, estimatedCharges]);

  const handleExecute = async () => {
    if (!stock || isExecuting) return;
    setIsExecuting(true);
    setExecutionError(null);
    try {
      const payload: ResolveDirectConflictPayload = {
        symbol: stock.symbol,
        direct_value: stock.direct_stock_val || 0,
        mf_value: stock.mf_exposure_val || 0,
        combined_value: stock.combined_total_val || 0,
        effective_weight_pct: stock.effective_lookthrough_weight_pct || 0,
        target_weight_pct: targetCapPct,
        action: selectedAction,
        trim_shares: selectedAction === 'TRIM_DIRECT_EQUITY' ? trimShares : undefined,
        trim_amount: selectedAction === 'TRIM_DIRECT_EQUITY' ? trimAmount : undefined,
        price: ltp,
        account_id: accountId
      };

      const res = await resolveDirectConflict(payload);
      setExecutionResult(res);
      if (onSuccess) {
        onSuccess(res);
      }
    } catch (err: any) {
      setExecutionError(err?.message || 'Failed to resolve cross-asset conflict.');
    } finally {
      setIsExecuting(false);
    }
  };

  if (!isOpen || !stock) return null;

  const isCritical = (stock.effective_lookthrough_weight_pct || 0) >= 15.0;
  const isElevated = (stock.effective_lookthrough_weight_pct || 0) >= 10.0;
  const holdingFunds = stock.holding_funds || [];

  return (
    <div className="conflict-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="conflict-modal-title">
      <div role="presentation" className="conflict-modal-container" onClick={e => e.stopPropagation()}>
        {/* ── Header ── */}
        <div className="conflict-modal-header">
          <div className="conflict-title-stack">
            <div className="conflict-badge-row">
              <span className="conflict-pill-badge amber">
                <Scale size={11} /> CROSS-ASSET CONFLICT RESOLVER
              </span>
              <span className="conflict-pill-badge cyan">
                <ShieldCheck size={11} /> FOLIO DE-DUPLICATOR
              </span>
            </div>
            <h2 id="conflict-modal-title" className="conflict-title">
              Direct Equity vs Mutual Fund Exposure Optimizer
            </h2>
            <div className="conflict-meta-sub">
              <span>Asset: <strong className="mono">{stock.symbol}</strong> ({stock.name})</span>
              <span className="meta-dot">·</span>
              <span>Sector: <strong>{stock.sector}</strong></span>
            </div>
          </div>

          <button 
            type="button" 
            className="conflict-close-btn" 
            onClick={onClose}
            disabled={isExecuting}
            aria-label="Close Conflict Resolver modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── Body ── */}
        <div className="conflict-modal-body">
          {/* Error Banner */}
          {executionError && (
            <div className="conflict-alert error">
              <AlertTriangle size={16} />
              <div>
                <strong>Resolution Error</strong>
                <p>{executionError}</p>
              </div>
            </div>
          )}

          {/* Result View */}
          {executionResult ? (
            <div className="conflict-result-view">
              <div className="conflict-result-banner success">
                <CheckCircle2 size={28} className="text-emerald" />
                <div>
                  <h3 className="result-heading">Cross-Asset Conflict Resolved</h3>
                  <p className="result-sub">{executionResult.message}</p>
                </div>
              </div>

              <div className="conflict-receipt-card">
                <div className="receipt-row">
                  <span className="label">Resolution Action:</span>
                  <span className="val"><strong className="text-cyan">{executionResult.action}</strong></span>
                </div>
                {executionResult.quantity_sold > 0 && (
                  <>
                    <div className="receipt-row">
                      <span className="label">Direct Shares Liquidated:</span>
                      <span className="val mono">{executionResult.quantity_sold} Shares @ ₹{ltp.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="receipt-row">
                      <span className="label">Capital De-Concentrated:</span>
                      <span className="val mono text-amber">{formatCurrency(executionResult.amount_trimmed)}</span>
                    </div>
                    <div className="receipt-row">
                      <span className="label">New Look-Through Weight:</span>
                      <span className="val mono text-emerald">{executionResult.new_lookthrough_weight}% (was {executionResult.previous_lookthrough_weight}%)</span>
                    </div>
                  </>
                )}
                {executionResult.orders && executionResult.orders.length > 0 && (
                  <div className="receipt-row">
                    <span className="label">Exchange Order ID:</span>
                    <span className="val mono">#{executionResult.orders[0]?.order_id || 'DISPATCHED'}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Telemetry Overview Strip */}
              <div className="conflict-kpi-grid">
                <div className="conflict-kpi-card">
                  <span className="kpi-label">Direct Demat Holding</span>
                  <span className="kpi-val cyan mono">
                    {formatCurrency(stock.direct_stock_val)}
                  </span>
                  <span className="kpi-sub">
                    Direct Equity Portfolio
                  </span>
                </div>

                <div className="conflict-kpi-card">
                  <span className="kpi-label">Indirect MF Exposure</span>
                  <span className="kpi-val purple mono">
                    {formatCurrency(stock.mf_exposure_val)}
                  </span>
                  <span className="kpi-sub">
                    Across {stock.fund_count || holdingFunds.length} mutual funds
                  </span>
                </div>

                <div className="conflict-kpi-card">
                  <span className="kpi-label">True Look-Through Weight</span>
                  <div className="kpi-val-row">
                    <span className={`kpi-val mono ${isCritical ? 'text-rose' : (isElevated ? 'text-amber' : 'text-emerald')}`}>
                      {stock.effective_lookthrough_weight_pct || stock.mf_weight_pct}%
                    </span>
                    <span className={`risk-pill ${isCritical ? 'critical' : (isElevated ? 'elevated' : 'balanced')}`}>
                      {isCritical ? 'CRITICAL' : (isElevated ? 'ELEVATED' : 'BALANCED')}
                    </span>
                  </div>
                  <span className="kpi-sub">
                    Total Exposure: {formatCurrency(stock.combined_total_val)}
                  </span>
                </div>
              </div>

              {/* Look-Through Mutual Funds Scheme List */}
              <div className="conflict-schemes-card">
                <div className="card-title">
                  <Layers size={13} color="var(--accent-purple)" />
                  <span>Indirect Exposure Across Active Mutual Funds</span>
                </div>
                <div className="schemes-list">
                  {holdingFunds.map((hf: any, idx: number) => (
                    <div key={idx} className="scheme-row">
                      <div className="scheme-left">
                        <strong className="scheme-name">{hf.fund_name}</strong>
                        <span className="scheme-weight mono">Portfolio Weight: {hf.fund_weight}%</span>
                      </div>
                      <div className="scheme-right mono">
                        <span className="scheme-val">{formatCurrency(hf.allocated_value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Resolution Action Selector */}
              <div className="resolution-strategy-card">
                <div className="strategy-header">
                  <span className="card-title">
                    <Scale size={13} color="var(--accent-cyan)" />
                    <span>Select Conflict Resolution Directive</span>
                  </span>
                </div>

                <div className="strategy-options-list">
                  {/* Option 1: Trim Direct Equity */}
                  <div 
                    className={`strategy-option-box ${selectedAction === 'TRIM_DIRECT_EQUITY' ? 'selected' : ''}`}
                    onClick={() => setSelectedAction('TRIM_DIRECT_EQUITY')}
                  >
                    <div className="option-radio-row">
                      <input 
                        type="radio" 
                        name="conflictAction" 
                        checked={selectedAction === 'TRIM_DIRECT_EQUITY'} 
                        onChange={() => setSelectedAction('TRIM_DIRECT_EQUITY')}
                        className="option-radio"
                      />
                      <div className="option-title-wrap">
                        <strong>Trim Direct Demat Holding (Recommended)</strong>
                        <span className="option-desc">
                          Liquidate direct equity shares to cap consolidated exposure below {targetCapPct}%.
                        </span>
                      </div>
                      <span className="option-recommended-tag">BEST PRACTICE</span>
                    </div>

                    {selectedAction === 'TRIM_DIRECT_EQUITY' && (
                      <div role="presentation" className="trim-calculator-subpanel" onClick={e => e.stopPropagation()}>
                        <div className="calc-inputs-row">
                          <div className="calc-field">
                            <label className="calc-label">Shares to Sell:</label>
                            <input 
                              type="number"
                              min="1"
                              value={trimShares}
                              onChange={e => setTrimShares(Math.max(1, parseInt(e.target.value) || 0))}
                              className="calc-input mono"
                            />
                          </div>

                          <div className="calc-field">
                            <label className="calc-label">Est. LTP Price:</label>
                            <span className="calc-static-val mono">₹{ltp.toLocaleString('en-IN')}</span>
                          </div>

                          <div className="calc-field">
                            <label className="calc-label">Est. Capital Release:</label>
                            <span className="calc-static-val mono text-amber">{formatCurrency(trimAmount)}</span>
                          </div>

                          <div className="calc-field">
                            <label className="calc-label">New Look-Through:</label>
                            <span className="calc-static-val mono text-emerald">{projectedNewWeight}%</span>
                          </div>
                        </div>

                        {/* Folio Tax-Loss & Gain Transition Sieve */}
                        <div className="tax-sieve-container">
                          <div className="tax-sieve-header">
                            <div className="tax-sieve-title-row">
                              <span className="tax-sieve-badge">
                                <Percent size={11} /> TAX-DRAG TRANSITION SIEVE
                              </span>
                              <span className="tax-regime-sub">
                                Budget 2024 Sched. ({holdingPeriod === 'LTCG' ? 'Sec 112A @ 12.5%' : 'Sec 111A @ 20.0%'})
                              </span>
                              {isSimulatingTax && <Loader2 size={12} className="spinning text-cyan" />}
                            </div>

                            {/* Holding Period Switcher */}
                            <div className="holding-period-pill-group">
                              <button
                                type="button"
                                className={`holding-pill-btn ${holdingPeriod === 'LTCG' ? 'active' : ''}`}
                                onClick={() => setHoldingPeriod('LTCG')}
                              >
                                LTCG (&gt;365d · 12.5%)
                              </button>
                              <button
                                type="button"
                                className={`holding-pill-btn ${holdingPeriod === 'STCG' ? 'active' : ''}`}
                                onClick={() => setHoldingPeriod('STCG')}
                              >
                                STCG (≤365d · 20.0%)
                              </button>
                            </div>
                          </div>

                          {/* Sieve Metrics Strip */}
                          <div className="tax-sieve-metrics">
                            <div className="sieve-metric-item">
                              <span className="sieve-label">Gross Capital</span>
                              <span className="sieve-val mono">{formatCurrency(taxSim?.gross_proceeds || trimAmount)}</span>
                            </div>
                            <div className="sieve-metric-item">
                              <span className="sieve-label">Est. Gain</span>
                              <span className={`sieve-val mono ${(taxSim?.gross_gain || 0) >= 0 ? 'text-emerald' : 'text-rose'}`}>
                                {formatCurrency(taxSim?.gross_gain || (trimAmount * 0.15))}
                              </span>
                            </div>
                            {holdingPeriod === 'LTCG' && (
                              <div className="sieve-metric-item">
                                <span className="sieve-label">₹1.25L Exemption</span>
                                <span className="sieve-val mono text-cyan">
                                  -{formatCurrency(taxSim?.exemption_utilized || 0)}
                                </span>
                              </div>
                            )}
                            <div className="sieve-metric-item">
                              <span className="sieve-label">Tax Drag</span>
                              <span className={`sieve-val mono ${activeTaxLiability > 0 ? 'text-amber' : 'text-emerald'}`}>
                                {formatCurrency(activeTaxLiability)}
                              </span>
                            </div>
                            <div className="sieve-metric-item highlight">
                              <span className="sieve-label">Net Inflow</span>
                              <span className="sieve-val mono text-emerald font-bold">
                                {formatCurrency(activeNetProceeds)}
                              </span>
                            </div>
                          </div>

                          {/* Gain Neutralizer Banner */}
                          {taxSim?.pairing_suggestion?.has_pairing && (
                            <div className="gain-neutralizer-banner">
                              <div className="neutralizer-left">
                                <Sparkles size={16} className="text-amber flex-shrink-0" />
                                <div className="neutralizer-copy">
                                  <strong className="neutralizer-title">Gain Neutralizer Pairing Available</strong>
                                  <p className="neutralizer-desc">{taxSim.pairing_suggestion.headline}</p>
                                </div>
                              </div>
                              <label className="neutralizer-toggle-label">
                                <input 
                                  type="checkbox" 
                                  checked={applyGainNeutralizer} 
                                  onChange={e => setApplyGainNeutralizer(e.target.checked)}
                                  className="neutralizer-checkbox"
                                />
                                <span>Pair with {taxSim.pairing_suggestion.recommended_candidate?.symbol}</span>
                              </label>
                            </div>
                          )}

                          {taxSim && !taxSim.pairing_suggestion?.has_pairing && taxSim.taxable_gain === 0 && (
                            <div className="zero-tax-banner">
                              <CheckCircle2 size={14} className="text-emerald flex-shrink-0" />
                              <span>Zero Tax Drag: Gain of {formatCurrency(taxSim.gross_gain)} is 100% sheltered by Section 112A ₹1.25L exemption.</span>
                            </div>
                          )}

                          <div className="calc-charges-row mono">
                            <Receipt size={12} />
                            <span>Statutory Charges: STT: ₹{taxSim?.statutory_charges?.stt ?? estimatedCharges.stt} · Turnover/GST: ₹{((taxSim?.statutory_charges?.exchange_txn || estimatedCharges.exch) + (taxSim?.statutory_charges?.gst || estimatedCharges.gst)).toFixed(2)} · Total: ₹{taxSim?.statutory_charges?.total ?? estimatedCharges.total} · Efficiency: {taxSim?.tax_efficiency_ratio || 99.1}%</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Option 2: Derivatives Hedge */}
                  <div 
                    className={`strategy-option-box ${selectedAction === 'HEDGE_DERIVATIVE' ? 'selected' : ''}`}
                    onClick={() => setSelectedAction('HEDGE_DERIVATIVE')}
                  >
                    <div className="option-radio-row">
                      <input 
                        type="radio" 
                        name="conflictAction" 
                        checked={selectedAction === 'HEDGE_DERIVATIVE'} 
                        onChange={() => setSelectedAction('HEDGE_DERIVATIVE')}
                        className="option-radio"
                      />
                      <div className="option-title-wrap">
                        <strong>Synthetic Protective Hedge (F&amp;O)</strong>
                        <span className="option-desc">
                          Neutralize downside single-stock beta without triggering capital gains taxes on Demat holdings.
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Option 3: Acknowledge */}
                  <div 
                    className={`strategy-option-box ${selectedAction === 'ACKNOWLEDGE' ? 'selected' : ''}`}
                    onClick={() => setSelectedAction('ACKNOWLEDGE')}
                  >
                    <div className="option-radio-row">
                      <input 
                        type="radio" 
                        name="conflictAction" 
                        checked={selectedAction === 'ACKNOWLEDGE'} 
                        onChange={() => setSelectedAction('ACKNOWLEDGE')}
                        className="option-radio"
                      />
                      <div className="option-title-wrap">
                        <strong>Intentional High-Conviction Overweight</strong>
                        <span className="option-desc">
                          Acknowledge that {stock.effective_lookthrough_weight_pct}% look-through exposure is deliberate. Keep current positions.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="conflict-modal-footer">
          <div className="footer-left">
            <span className="protection-note">
              <ShieldCheck size={13} className="text-cyan" />
              <span>SEBI-compliant Virtual Execution Environment &middot; MPP 1.0% limit protection</span>
            </span>
          </div>

          <div className="footer-right">
            {executionResult ? (
              <button 
                type="button" 
                className="conflict-btn-confirm finish" 
                onClick={onClose}
              >
                <Check size={14} /> Done &amp; Refresh
              </button>
            ) : (
              <>
                <button 
                  type="button" 
                  className="conflict-btn-cancel" 
                  onClick={onClose}
                  disabled={isExecuting}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  className="conflict-btn-confirm" 
                  onClick={handleExecute}
                  disabled={isExecuting}
                >
                  {isExecuting ? (
                    <>
                      <Loader2 size={14} className="spinning" />
                      <span>Executing...</span>
                    </>
                  ) : (
                    <>
                      <Scale size={14} />
                      <span>Authorize Conflict Resolution</span>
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