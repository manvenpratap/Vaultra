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
  Receipt
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { resolveDirectConflict, ResolveDirectConflictPayload } from '../utils/api';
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
      <div className="conflict-modal-container" onClick={e => e.stopPropagation()}>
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
                      <div className="trim-calculator-subpanel" onClick={e => e.stopPropagation()}>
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

                        <div className="calc-charges-row mono">
                          <Receipt size={12} />
                          <span>Est. Statutory Selling Charges: STT: ₹{estimatedCharges.stt} · Turnover/GST: ₹{estimatedCharges.exch + estimatedCharges.gst} · Total: ₹{estimatedCharges.total}</span>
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