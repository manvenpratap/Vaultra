import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  CheckCircle2, 
  AlertTriangle, 
  TrendingUp, 
  TrendingDown, 
  Scale, 
  Layers, 
  ShieldCheck, 
  Sparkles, 
  Loader2, 
  Check,
  ChevronDown,
  ChevronUp,
  Receipt
} from 'lucide-react';
import { Account } from '../../types';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { formatCurrency } from '../../utils/formatters';
import { executeRebalancePlan } from '../../utils/api';
import './RebalanceExecutionModal.css';

export interface RebalanceExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: any;
  accounts: Account[];
  onSuccess?: (result: any) => void;
}

export const RebalanceExecutionModal: React.FC<RebalanceExecutionModalProps> = ({
  isOpen,
  onClose,
  plan,
  accounts,
  onSuccess
}) => {
  const [selectedActionIds, setSelectedActionIds] = useState<Set<string>>(new Set());
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [showChargesBreakdown, setShowChargesBreakdown] = useState(false);

  // Initialize selected actions when plan changes
  useEffect(() => {
    if (plan && plan.actions) {
      const allIds = new Set<string>(plan.actions.map((a: any) => a.id || a.symbol || a.asset));
      setSelectedActionIds(allIds);
      setExecutionResult(null);
      setExecutionError(null);
    }
  }, [plan]);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = orig;
    };
  }, [isOpen]);

  // Keyboard escape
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

  // Map account IDs to account objects
  const accountsMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach(a => {
      map.set(a.id, a);
      if (a.broker) map.set(a.broker.toLowerCase(), a);
    });
    return map;
  }, [accounts]);

  // Filter actions based on selection
  const actions: any[] = plan?.actions || [];
  const selectedActions = useMemo(() => {
    return actions.filter(a => selectedActionIds.has(a.id || a.symbol || a.asset));
  }, [actions, selectedActionIds]);

  // Compute selected metrics
  const selectedTotalValue = useMemo(() => {
    return selectedActions.reduce((sum, a) => sum + (a.estimated_value || a.amount || 0), 0);
  }, [selectedActions]);

  const selectedChargesSummary = useMemo(() => {
    const total = {
      brokerage: 0,
      stt: 0,
      exchange_txn: 0,
      stamp_duty: 0,
      sebi: 0,
      gst: 0,
      total: 0
    };
    selectedActions.forEach(a => {
      const c = a.charges;
      if (c) {
        total.brokerage += c.brokerage || 0;
        total.stt += c.stt || 0;
        total.exchange_txn += (c.exchange_txn || c.exchange_turnover_charge || 0);
        total.stamp_duty += c.stamp_duty || 0;
        total.sebi += (c.sebi || c.sebi_turnover_charge || 0);
        total.gst += c.gst || 0;
        total.total += c.total || 0;
      }
    });
    // Round all
    for (const k of Object.keys(total) as (keyof typeof total)[]) {
      total[k] = Math.round(total[k] * 100) / 100;
    }
    return total;
  }, [selectedActions]);

  const toggleAction = (id: string) => {
    if (isExecuting) return;
    setSelectedActionIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (isExecuting) return;
    const all = new Set<string>(actions.map(a => a.id || a.symbol || a.asset));
    setSelectedActionIds(all);
  };

  const handleDeselectAll = () => {
    if (isExecuting) return;
    setSelectedActionIds(new Set());
  };

  const handleExecute = async () => {
    if (!plan || selectedActions.length === 0 || isExecuting) return;
    setIsExecuting(true);
    setExecutionError(null);
    try {
      const res = await executeRebalancePlan(plan.plan_id, selectedActions, plan.account_id || 'ALL');
      setExecutionResult(res);
      if (onSuccess) {
        onSuccess(res);
      }
    } catch (err: any) {
      setExecutionError(err?.message || 'Rebalancing execution failed. Please check broker connectivity.');
    } finally {
      setIsExecuting(false);
    }
  };

  if (!isOpen || !plan) return null;

  return (
    <div className="rebal-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="rebal-modal-title">
      <div role="presentation" className="rebal-modal-container" onClick={e => e.stopPropagation()}>
        {/* ── Modal Header ── */}
        <div className="rebal-modal-header">
          <div className="rebal-header-title-stack">
            <div className="rebal-badge-row">
              <span className="rebal-pill-badge cyan">
                <Sparkles size={11} /> 1-CLICK MULTI-VAULT REBALANCE
              </span>
              <span className="rebal-pill-badge purple">
                <ShieldCheck size={11} /> HAMILTON APPORTIONMENT
              </span>
            </div>
            <h2 id="rebal-modal-title" className="rebal-title">
              Auto-Drift Alignment Execution Engine
            </h2>
            <div className="rebal-meta-sub">
              <span className="rebal-plan-id mono">PLAN #{plan.plan_id}</span>
              <span className="rebal-meta-dot">·</span>
              <span>{accounts.length} Connected Vaults</span>
              <span className="rebal-meta-dot">·</span>
              <span>Mode: <strong>{plan.mode || 'TACTICAL'}</strong></span>
            </div>
          </div>

          <button 
            type="button" 
            className="rebal-close-btn" 
            onClick={onClose}
            disabled={isExecuting}
            aria-label="Close rebalance execution modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── Modal Content Body ── */}
        <div className="rebal-modal-body">
          {/* Top KPI Telemetry Strip */}
          <div className="rebal-kpi-grid">
            <div className="rebal-kpi-card">
              <span className="rebal-kpi-label">Target Rebalance Capital</span>
              <span className="rebal-kpi-value cyan mono">
                {formatCurrency(selectedTotalValue)}
              </span>
              <span className="rebal-kpi-desc">
                {selectedActions.length} of {actions.length} directives selected
              </span>
            </div>

            <div className="rebal-kpi-card">
              <span className="rebal-kpi-label">Estimated Statutory Charges</span>
              <div className="rebal-kpi-val-row">
                <span className="rebal-kpi-value amber mono">
                  {formatCurrency(selectedChargesSummary.total)}
                </span>
                <button 
                  type="button" 
                  className="rebal-charges-toggle-btn"
                  onClick={() => setShowChargesBreakdown(!showChargesBreakdown)}
                  title="View itemized statutory charges breakdown"
                >
                  <Receipt size={12} />
                  <span>Breakdown</span>
                  {showChargesBreakdown ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              </div>
              <span className="rebal-kpi-desc">
                STT, GST, Stamp Duty &amp; Exchange turnover
              </span>
            </div>

            <div className="rebal-kpi-card">
              <span className="rebal-kpi-label">Execution Architecture</span>
              <span className="rebal-kpi-value green">
                Multi-Broker Smart Router
              </span>
              <span className="rebal-kpi-desc">
                Pro-rata allocation across Kite &amp; Upstox
              </span>
            </div>
          </div>

          {/* Expandable Statutory Charges Breakdown Box */}
          {showChargesBreakdown && (
            <div className="rebal-charges-breakdown-card">
              <div className="rebal-breakdown-title">
                <Receipt size={13} color="var(--accent-amber)" />
                <span>Statutory &amp; Regulatory Schedule Itemization (Indian Markets)</span>
              </div>
              <div className="rebal-breakdown-grid mono">
                <div className="breakdown-item">
                  <span className="label">Securities Transaction Tax (STT):</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.stt)}</span>
                </div>
                <div className="breakdown-item">
                  <span className="label">Exchange Turnover Charge:</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.exchange_txn)}</span>
                </div>
                <div className="breakdown-item">
                  <span className="label">State Stamp Duty:</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.stamp_duty)}</span>
                </div>
                <div className="breakdown-item">
                  <span className="label">SEBI Turnover Fee:</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.sebi)}</span>
                </div>
                <div className="breakdown-item">
                  <span className="label">Goods &amp; Services Tax (GST 18%):</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.gst)}</span>
                </div>
                <div className="breakdown-item">
                  <span className="label">Brokerage (CNC Zero Delivery):</span>
                  <span className="val">{formatCurrency(selectedChargesSummary.brokerage)}</span>
                </div>
                <div className="breakdown-item total">
                  <span className="label">Total Statutory Execution Cost:</span>
                  <span className="val text-amber">{formatCurrency(selectedChargesSummary.total)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Execution Error Banner */}
          {executionError && (
            <div className="rebal-alert-banner error">
              <AlertTriangle size={16} />
              <div>
                <strong>Execution Dispatch Error</strong>
                <p>{executionError}</p>
              </div>
            </div>
          )}

          {/* Execution Results View */}
          {executionResult ? (
            <div className="rebal-result-view">
              <div className="rebal-result-banner success">
                <CheckCircle2 size={24} className="text-emerald" />
                <div>
                  <h3 className="result-heading">Rebalance Plan Dispatched Successfully</h3>
                  <p className="result-sub">
                    {executionResult.total_orders || executionResult.results?.length || 0} order basket directive(s) transmitted across family vaults.
                  </p>
                </div>
              </div>

              <div className="rebal-orders-receipt-list">
                <div className="receipt-list-header">
                  <span>DISPATCHED EXECUTION RECEIPTS</span>
                  <span className="mono">STATUS: COMMITTED</span>
                </div>
                {executionResult.results?.map((res: any, idx: number) => (
                  <div key={idx} className="receipt-item-row">
                    <div className="receipt-item-left">
                      <span className="receipt-status-icon">
                        <Check size={13} />
                      </span>
                      <div>
                        <div className="receipt-item-title">
                          <strong className="mono">{res.symbol || res.asset}</strong>
                          {res.tx_type && (
                            <span className={`receipt-tx-badge ${res.tx_type.toLowerCase()}`}>
                              {res.tx_type}
                            </span>
                          )}
                          {res.quantity && res.quantity > 0 && (
                            <span className="receipt-qty mono">{res.quantity} Shares</span>
                          )}
                        </div>
                        <div className="receipt-item-meta">
                          {res.account_id && <span>Vault: {res.account_id}</span>}
                          {res.order_id && <span className="mono">Order ID: #{res.order_id}</span>}
                          {res.message && <span>{res.message}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="receipt-item-right mono">
                      <span className="receipt-status-pill success">
                        {res.status || 'FILLED'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Action Directives Table View */
            <div className="rebal-actions-section">
              <div className="rebal-actions-toolbar">
                <div className="rebal-toolbar-left">
                  <span className="rebal-section-subtitle">
                    Actionable Directives &amp; Apportioned Orders ({selectedActions.length}/{actions.length})
                  </span>
                </div>
                <div className="rebal-toolbar-right">
                  <button 
                    type="button" 
                    className="rebal-text-action-btn"
                    onClick={handleSelectAll}
                    disabled={isExecuting || selectedActions.length === actions.length}
                  >
                    Select All
                  </button>
                  <span className="divider">·</span>
                  <button 
                    type="button" 
                    className="rebal-text-action-btn"
                    onClick={handleDeselectAll}
                    disabled={isExecuting || selectedActions.length === 0}
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {actions.length === 0 ? (
                <div className="rebal-empty-state">
                  <CheckCircle2 size={32} className="text-emerald" />
                  <h4>Portfolio is Perfectly Balanced</h4>
                  <p>All connected family vaults and asset weights match your calibrated target allocations within tolerance limits.</p>
                </div>
              ) : (
                <div className="rebal-actions-list">
                  {actions.map((act: any, idx: number) => {
                    const actId = act.id || act.symbol || act.asset || `act-${idx}`;
                    const isSelected = selectedActionIds.has(actId);
                    const isSell = act.action === 'SELL' || act.action === 'TRIM';
                    const isBuy = act.action === 'BUY' || act.action === 'BUY_OPPORTUNITY' || act.action === 'INFLOW';
                    const isRealign = act.action === 'CAPITAL_REALIGN';
                    const isMf = act.action === 'CONSOLIDATE_MF' || act.action === 'REDEEM_MF' || act.bucket === 'Mutual Fund';
                    const accObj = act.account_id ? accountsMap.get(act.account_id) : null;
                    const brokerName = accObj?.broker || (act.account_id?.toLowerCase().includes('upstox') ? 'UPSTOX' : 'ZERODHA');

                    return (
                      <div 
                        key={actId} 
                        className={`rebal-action-card ${isSelected ? 'selected' : 'deselected'}`}
                        onClick={() => toggleAction(actId)}
                      >
                        <div className="rebal-action-checkbox-wrap">
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={() => toggleAction(actId)}
                            className="rebal-checkbox"
                            aria-label={`Select rebalance action for ${act.asset || act.symbol}`}
                          />
                        </div>

                        <div className="rebal-action-content">
                          <div className="rebal-action-top-row">
                            <div className="rebal-action-badges">
                              {/* Action Type Badge */}
                              {isSell && (
                                <span className="action-type-pill sell">
                                  <TrendingDown size={11} /> TRIM / SELL
                                </span>
                              )}
                              {isBuy && (
                                <span className="action-type-pill buy">
                                  <TrendingUp size={11} /> DEPLOY / INFLOW
                                </span>
                              )}
                              {isRealign && (
                                <span className="action-type-pill realign">
                                  <Scale size={11} /> VAULT REALIGN
                                </span>
                              )}
                              {isMf && !isSell && !isBuy && !isRealign && (
                                <span className="action-type-pill mf">
                                  <Layers size={11} /> MF OPTIMIZE
                                </span>
                              )}

                              {/* Account Badge */}
                              <span className="action-account-badge">
                                <BrokerLogo broker={brokerName} size={12} />
                                <span>{accObj?.label || act.account_id || 'All Vaults'}</span>
                              </span>
                            </div>

                            <div className="rebal-action-val mono">
                              {formatCurrency(act.estimated_value || act.amount || 0)}
                            </div>
                          </div>

                          <div className="rebal-action-main-row">
                            <div className="rebal-asset-title">
                              <strong>{act.asset || act.symbol}</strong>
                              {act.quantity > 0 && (
                                <span className="rebal-asset-qty mono">
                                  {act.quantity} Shares {act.price > 0 ? `@ ₹${act.price.toLocaleString('en-IN')}` : ''}
                                </span>
                              )}
                            </div>
                            {act.charges?.total > 0 && (
                              <span className="rebal-item-charges mono" title="Itemized statutory charges for this order">
                                Tax: {formatCurrency(act.charges.total)}
                              </span>
                            )}
                          </div>

                          <p className="rebal-action-rationale">
                            {act.rationale}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Modal Footer Controls ── */}
        <div className="rebal-modal-footer">
          <div className="rebal-footer-left">
            <span className="rebal-protection-note">
              <ShieldCheck size={13} className="text-cyan" />
              <span>SEBI-compliant Virtual Execution Environment (VEE) &middot; MPP 1.0% Protection</span>
            </span>
          </div>

          <div className="rebal-footer-right">
            {executionResult ? (
              <button 
                type="button" 
                className="rebal-btn-confirm finish" 
                onClick={onClose}
              >
                <Check size={14} /> Done &amp; Dismiss
              </button>
            ) : (
              <>
                <button 
                  type="button" 
                  className="rebal-btn-cancel" 
                  onClick={onClose}
                  disabled={isExecuting}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  className="rebal-btn-confirm" 
                  onClick={handleExecute}
                  disabled={isExecuting || selectedActions.length === 0}
                >
                  {isExecuting ? (
                    <>
                      <Loader2 size={14} className="spinning" />
                      <span>Dispatching Orders...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>Confirm &amp; Dispatch ({selectedActions.length})</span>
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