import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { 
  ShieldCheck, 
  ShieldAlert, 
  X, 
  Zap, 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  Lock, 
  Sliders, 
  Trash2, 
  AlertOctagon, 
  ArrowRight,
  Info
} from 'lucide-react';
import { AccountAvatar } from './AccountAvatar';
import { useAccounts } from '../../hooks/useAccounts';
import { formatCurrency } from '../../utils/formatters';
import './OrderPreFlightModal.css';

export type PreFlightInstructionType = 'PLACE' | 'MODIFY' | 'CANCEL' | 'CANCEL_ALL';

export interface PreFlightAllocation {
  accountId: string;
  label: string;
  broker: string;
  qty: number;
  weight: number;
  estValue: number;
  availableCash?: number;
}

export interface PreFlightCharges {
  brokerage?: number;
  stt?: number;
  exchange_turnover_charge?: number;
  stamp_duty?: number;
  sebi_turnover_charge?: number;
  gst?: number;
  total?: number;
}

export interface PreFlightInstruction {
  type: PreFlightInstructionType;
  symbol: string;
  exchange?: string;
  side: 'BUY' | 'SELL';
  orderType: string;
  product: string;
  price?: number;
  triggerPrice?: number;
  quantity: number;
  estTotalValue: number;
  requiredMargin?: number;
  allocations?: PreFlightAllocation[];
  chargesBreakdown?: PreFlightCharges;
  variety?: 'regular' | 'amo';
  is_amo?: boolean;
  sorRecommendation?: {
    recommendedRoute?: string;
    strategyUsed?: string;
    priceImprovement?: number;
    statutorySavings?: number;
    totalAdvantage?: number;
    latencyAdvantageMs?: number;
    reasoning?: string;
  };
  // For Modify
  originalOrder?: {
    orderId: string;
    accountId?: string;
    broker?: string;
    qty: number;
    price: number;
    triggerPrice?: number;
    orderType: string;
    product: string;
  };
  // For Cancel
  orderId?: string;
  exchangeOrderId?: string;
  accountId?: string;
  broker?: string;
  // For Bulk Cancel
  bulkOrders?: {
    orderId: string;
    symbol: string;
    side: 'BUY' | 'SELL';
    qty: number;
    price: number;
    accountId: string;
    broker?: string;
  }[];
}

interface OrderPreFlightModalProps {
  isOpen: boolean;
  instruction: PreFlightInstruction | null;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const OrderPreFlightModal: React.FC<OrderPreFlightModalProps> = ({
  isOpen,
  instruction,
  isSubmitting = false,
  onConfirm,
  onCancel
}) => {
  const { accounts } = useAccounts();
  const [holdProgress, setHoldProgress] = useState<number>(0);
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const HOLD_DURATION = 1000; // 1s hold threshold for institutional safety

  const cancelHold = useCallback(() => {
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setIsHolding(false);
    setHoldProgress(0);
  }, []);

  const startHold = useCallback(() => {
    if (isSubmitting) return;
    setIsHolding(true);
    holdStartRef.current = performance.now();

    const loop = (time: number) => {
      const elapsed = time - holdStartRef.current;
      const progress = Math.min(100, (elapsed / HOLD_DURATION) * 100);
      setHoldProgress(progress);

      if (progress >= 100) {
        setIsHolding(false);
        setHoldProgress(100);
        holdRafRef.current = null;
        onConfirm();
      } else {
        holdRafRef.current = requestAnimationFrame(loop);
      }
    };
    holdRafRef.current = requestAnimationFrame(loop);
  }, [isSubmitting, onConfirm]);

  useEffect(() => {
    return () => {
      if (holdRafRef.current) {
        cancelAnimationFrame(holdRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onCancel]);

  const diffData = useMemo(() => {
    if (!instruction || instruction.type !== 'MODIFY' || !instruction.originalOrder) return null;
    const orig = instruction.originalOrder;
    const origQty = orig.qty;
    const newQty = instruction.quantity;
    const deltaQty = newQty - origQty;

    const origPrice = orig.price;
    const newPrice = instruction.price || 0;
    const deltaPrice = newPrice - origPrice;

    const origValue = origQty * origPrice;
    const newValue = instruction.estTotalValue;
    const deltaValue = newValue - origValue;

    return {
      origQty,
      newQty,
      deltaQty,
      origPrice,
      newPrice,
      deltaPrice,
      origValue,
      newValue,
      deltaValue,
      origTrigger: orig.triggerPrice,
      newTrigger: instruction.triggerPrice
    };
  }, [instruction]);

  if (!isOpen || !instruction) return null;

  const isBuy = instruction.side === 'BUY';
  const type = instruction.type;

  const modalContent = (
    <div 
      className="preflight-modal-backdrop" 
      onClick={() => { if (!isSubmitting) onCancel(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="preflight-modal-title"
    >
      <div role="presentation" className="preflight-modal-card" onClick={e => e.stopPropagation()}>
        {/* Top Header Badge */}
        <div className="preflight-modal-header">
          <div className="preflight-badge-group">
            {type === 'PLACE' && (
              <span className="preflight-type-badge place">
                <ShieldCheck size={13} />
                <span>ORDER INSTRUCTION // PRE-FLIGHT VERIFICATION</span>
              </span>
            )}
            {type === 'MODIFY' && (
              <span className="preflight-type-badge modify">
                <Sliders size={13} />
                <span>EXCHANGE INSTRUCTION // MODIFICATION FLIGHT CHECK</span>
              </span>
            )}
            {type === 'CANCEL' && (
              <span className="preflight-type-badge cancel">
                <ShieldAlert size={13} />
                <span>EXCHANGE INSTRUCTION // ORDER REVOCATION</span>
              </span>
            )}
            {type === 'CANCEL_ALL' && (
              <span className="preflight-type-badge cancel-all">
                <AlertOctagon size={13} />
                <span>EMERGENCY KILL-SWITCH // BULK CANCELLATION</span>
              </span>
            )}
            <h2 id="preflight-modal-title" className="preflight-modal-title">
              {type === 'PLACE' && 'Authorize & Transmit Order'}
              {type === 'MODIFY' && 'Confirm Order Modification'}
              {type === 'CANCEL' && 'Revoke & Cancel Order'}
              {type === 'CANCEL_ALL' && 'Confirm Emergency Order Revocation'}
            </h2>
          </div>
          <button 
            type="button" 
            className="preflight-close-btn"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Close dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="preflight-modal-body">
          {/* 1. Core Summary Banner (Instrument + Action + Price + Qty) */}
          {type !== 'CANCEL_ALL' && (
            <div className="preflight-summary-banner">
              <div className="preflight-summary-left">
                <div className="preflight-symbol-row">
                  <span className={`preflight-side-pill ${isBuy ? 'buy' : 'sell'}`}>
                    {isBuy ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    {instruction.side}
                  </span>
                  <span className="preflight-symbol-name mono">{instruction.symbol}</span>
                  <span className="preflight-exchange-tag">{instruction.exchange || 'NSE'}</span>
                </div>
                <div className="preflight-spec-chips">
                  <span className="preflight-spec-chip mono">
                    {instruction.orderType}
                    {instruction.price && instruction.price > 0 ? ` @ ₹${instruction.price.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : ''}
                  </span>
                  <span className="preflight-spec-chip">{instruction.product}</span>
                  {(instruction.is_amo || instruction.variety === 'amo') && (
                    <span className="preflight-spec-chip amo" title="After Market Order (Queued for exchange open)">
                      AMO
                    </span>
                  )}
                  {instruction.triggerPrice && instruction.triggerPrice > 0 && (
                    <span className="preflight-spec-chip trigger mono">
                      Trig: ₹{instruction.triggerPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  )}
                  {instruction.orderId && (
                    <span className="preflight-spec-chip id mono">#{instruction.orderId}</span>
                  )}
                </div>
              </div>

              <div className="preflight-summary-right">
                <div className="preflight-stat-label">
                  {type === 'CANCEL' ? 'Capital To Release' : 'Gross Value'}
                </div>
                <div className="preflight-stat-val mono">
                  {formatCurrency(instruction.estTotalValue)}
                </div>
                <div className="preflight-stat-sub mono">
                  {instruction.quantity} Total Shares
                </div>
              </div>
            </div>
          )}

          {/* Trade Lifecycle Stage & Gate Triage Strip (#3, #6) */}
          {type !== 'CANCEL_ALL' && (() => {
            const availSum = (instruction.allocations || []).reduce((acc, a) => acc + Number(a.availableCash || 0), 0);
            const hasCashWarn = Boolean(
              type === 'PLACE' && instruction.requiredMargin && instruction.allocations?.length && availSum > 0 && availSum < instruction.requiredMargin
            );
            const stages = [
              { id: '01', label: 'Ticket Spec', state: instruction.quantity > 0 ? 'ok' : 'fail' },
              { id: '02', label: 'Margin Gate', state: hasCashWarn ? 'warn' : 'ok' },
              { id: '03', label: instruction.sorRecommendation ? 'SOR / VPIN OK' : 'Route Ready', state: 'ok' },
              { id: '04', label: type === 'CANCEL' ? 'Cancel Leg' : 'Exchange Post', state: 'active' },
              { id: '05', label: 'MTM & 112A Tax', state: 'next' },
            ];
            return (
              <div className="preflight-lifecycle-rail" aria-label="Order execution lifecycle stages">
                {stages.map((st, i) => (
                  <React.Fragment key={st.id}>
                    <span className={`preflight-lc-step is-${st.state}`}>
                      <span className="mono">{st.id}</span> {st.label}
                    </span>
                    {i < stages.length - 1 && <ArrowRight size={11} className="preflight-lc-arrow" aria-hidden="true" />}
                  </React.Fragment>
                ))}
              </div>
            );
          })()}

          {/* Smart Order Router (SOR) Recommendation Banner */}
          {instruction.sorRecommendation && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(255, 171, 0, 0.12), rgba(0, 230, 118, 0.08))',
              border: '1px solid rgba(255, 171, 0, 0.35)',
              borderRadius: '8px',
              padding: '10px 14px',
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Zap size={16} color="#ffb703" />
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#ffb703', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    SMART ORDER ROUTER // BEST EXECUTION VERIFIED
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>
                    Venue: <strong>{instruction.sorRecommendation.recommendedRoute}</strong> · Strategy: <span className="mono">{instruction.sorRecommendation.strategyUsed}</span>
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Total Realized Advantage
                </div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--profit-green, #5eead4)' }} className="mono">
                  +{formatCurrency(instruction.sorRecommendation.totalAdvantage || 0)}
                </div>
              </div>
            </div>
          )}

          {/* 2. Before vs After Diff View (For Modification) */}
          {type === 'MODIFY' && diffData && (
            <div className="preflight-diff-section">
              <div className="preflight-section-heading">
                <Sliders size={13} /> Exchange Parameter Diff
              </div>
              <div className="preflight-diff-grid">
                <div className="preflight-diff-card old">
                  <span className="diff-card-tag">Current on Exchange</span>
                  <div className="diff-card-row">
                    <span>Quantity:</span>
                    <strong className="mono">{diffData.origQty} sh</strong>
                  </div>
                  <div className="diff-card-row">
                    <span>Price:</span>
                    <strong className="mono">{diffData.origPrice > 0 ? `₹${diffData.origPrice}` : 'MARKET'}</strong>
                  </div>
                  {diffData.origTrigger && diffData.origTrigger > 0 && (
                    <div className="diff-card-row">
                      <span>Trigger:</span>
                      <strong className="mono">₹{diffData.origTrigger}</strong>
                    </div>
                  )}
                  <div className="diff-card-row">
                    <span>Order Value:</span>
                    <strong className="mono">{formatCurrency(diffData.origValue)}</strong>
                  </div>
                </div>

                <div className="preflight-diff-arrow">
                  <ArrowRight size={18} />
                </div>

                <div className="preflight-diff-card new">
                  <span className="diff-card-tag highlight">Modified Instruction</span>
                  <div className="diff-card-row">
                    <span>Quantity:</span>
                    <strong className="mono">
                      {diffData.newQty} sh
                      {diffData.deltaQty !== 0 && (
                        <span className={`diff-delta ${diffData.deltaQty > 0 ? 'pos' : 'neg'}`}>
                          ({diffData.deltaQty > 0 ? '+' : ''}{diffData.deltaQty})
                        </span>
                      )}
                    </strong>
                  </div>
                  <div className="diff-card-row">
                    <span>Price:</span>
                    <strong className="mono">
                      {diffData.newPrice > 0 ? `₹${diffData.newPrice}` : 'MARKET'}
                      {diffData.deltaPrice !== 0 && (
                        <span className={`diff-delta ${diffData.deltaPrice > 0 ? 'pos' : 'neg'}`}>
                          ({diffData.deltaPrice > 0 ? '+' : ''}₹{diffData.deltaPrice.toFixed(2)})
                        </span>
                      )}
                    </strong>
                  </div>
                  {diffData.newTrigger && diffData.newTrigger > 0 && (
                    <div className="diff-card-row">
                      <span>Trigger:</span>
                      <strong className="mono">₹{diffData.newTrigger}</strong>
                    </div>
                  )}
                  <div className="diff-card-row">
                    <span>Order Value:</span>
                    <strong className="mono">
                      {formatCurrency(diffData.newValue)}
                      {diffData.deltaValue !== 0 && (
                        <span className={`diff-delta ${diffData.deltaValue > 0 ? 'pos' : 'neg'}`}>
                          ({diffData.deltaValue > 0 ? '+' : ''}{formatCurrency(diffData.deltaValue)})
                        </span>
                      )}
                    </strong>
                  </div>
                </div>
              </div>
              <div className="preflight-notice-pill">
                <Info size={13} />
                <span>
                  Exchange order priority may be reset in the NSE/BSE matching queue upon price or quantity alteration.
                </span>
              </div>
            </div>
          )}

          {/* 3. Cancellation Details (For Single Order Cancel) */}
          {type === 'CANCEL' && (
            <div className="preflight-cancel-section">
              <div className="preflight-capital-release-box">
                <div className="cr-header">
                  <ShieldCheck size={16} />
                  <span>Margin &amp; Capital Release Schedule</span>
                </div>
                <div className="cr-body">
                  <span>Blocked Capital to Restore:</span>
                  <strong className="mono cr-amount">{formatCurrency(instruction.estTotalValue)}</strong>
                </div>
                <div className="cr-sub">
                  Full cash allocation will immediately revert to available buying power upon broker confirmation.
                </div>
              </div>

              <div className="preflight-cancel-account-meta">
                <div className="cancel-meta-item">
                  <span className="meta-lbl">Target Vault</span>
                  <span className="meta-val mono">
                    {instruction.accountId || 'Primary'} ({instruction.broker || 'ZERODHA'})
                  </span>
                </div>
                {instruction.orderId && (
                  <div className="cancel-meta-item">
                    <span className="meta-lbl">Exchange Ref</span>
                    <span className="meta-val mono">{instruction.orderId}</span>
                  </div>
                )}
                <div className="cancel-meta-item">
                  <span className="meta-lbl">Open Exposure</span>
                  <span className="meta-val mono">{instruction.quantity} shares</span>
                </div>
              </div>
            </div>
          )}

          {/* 4. Multi-Vault Routing Table (For Order Placement & Allocations) */}
          {type === 'PLACE' && instruction.allocations && instruction.allocations.length > 0 && (
            <div className="preflight-allocations-section">
              <div className="preflight-section-heading">
                <Layers size={13} /> Target Vault Allocation Matrix ({instruction.allocations.length} Vaults Armed)
              </div>
              <div className="preflight-alloc-table-wrapper">
                <table className="preflight-alloc-table">
                  <thead>
                    <tr>
                      <th>Vault Account</th>
                      <th style={{ textAlign: 'center' }}>Target Weight</th>
                      <th style={{ textAlign: 'right' }}>Shares</th>
                      <th style={{ textAlign: 'right' }}>Est. Outlay</th>
                      <th style={{ textAlign: 'center' }}>Gateway</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instruction.allocations.map(alloc => (
                      <tr key={alloc.accountId}>
                        <td>
                          <div className="alloc-account-cell">
                            <AccountAvatar account={accounts.find(a => a.id === alloc.accountId || a.userId === alloc.accountId)} label={alloc.label} broker={alloc.broker} size={20} />
                            <span className="alloc-account-name">{alloc.label}</span>
                            <span className="alloc-account-id mono">({alloc.accountId})</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="mono bold alloc-weight">
                            {(alloc.weight * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="mono bold alloc-qty">
                            {alloc.qty} sh
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="mono alloc-val">
                            {formatCurrency(alloc.estValue)}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="alloc-status-pill">
                            <span className="pulse-dot-green" /> Live
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. Statutory Charges & Taxes Preview (On Order Placement) */}
          {type === 'PLACE' && instruction.chargesBreakdown && (
            <div className="preflight-charges-section">
              <div className="preflight-section-heading">
                <ShieldCheck size={13} /> Statutory Levies &amp; Exchange Fee Schedule
              </div>
              <div className="preflight-charges-grid">
                <div className="charge-mini-item">
                  <span className="charge-mini-label">Brokerage:</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.brokerage || 0)}</span>
                </div>
                <div className="charge-mini-item">
                  <span className="charge-mini-label">STT / CTT:</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.stt || 0)}</span>
                </div>
                <div className="charge-mini-item">
                  <span className="charge-mini-label">Exchange Turnover:</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.exchange_turnover_charge || 0)}</span>
                </div>
                <div className="charge-mini-item">
                  <span className="charge-mini-label">Stamp Duty:</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.stamp_duty || 0)}</span>
                </div>
                <div className="charge-mini-item">
                  <span className="charge-mini-label">SEBI Fees:</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.sebi_turnover_charge || 0)}</span>
                </div>
                <div className="charge-mini-item">
                  <span className="charge-mini-label">GST (18%):</span>
                  <span className="charge-mini-val mono">{formatCurrency(instruction.chargesBreakdown.gst || 0)}</span>
                </div>
              </div>
              <div className="preflight-charges-total-row">
                <span>Total Estimated Statutory Taxes &amp; Fees:</span>
                <span className="mono bold">{formatCurrency(instruction.chargesBreakdown.total || 0)}</span>
              </div>
            </div>
          )}

          {/* 6. Bulk Orders Table (For Cancel All) */}
          {type === 'CANCEL_ALL' && instruction.bulkOrders && (
            <div className="preflight-bulk-section">
              <div className="preflight-section-heading">
                <AlertOctagon size={13} /> {instruction.bulkOrders.length} Orders Targeted Across Vaults
              </div>
              <div className="preflight-alloc-table-wrapper">
                <table className="preflight-alloc-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th>Order ID</th>
                      <th>Vault</th>
                      <th style={{ textAlign: 'right' }}>Qty</th>
                      <th style={{ textAlign: 'right' }}>Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instruction.bulkOrders.map(ord => (
                      <tr key={ord.orderId}>
                        <td>
                          <span className="mono bold">{ord.symbol}</span>
                          <span className={`bulk-side ${ord.side.toLowerCase()}`}>{ord.side}</span>
                        </td>
                        <td className="mono text-muted">{ord.orderId}</td>
                        <td className="mono">{ord.accountId}</td>
                        <td style={{ textAlign: 'right' }} className="mono bold">{ord.qty}</td>
                        <td style={{ textAlign: 'right' }} className="mono">₹{ord.price}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="preflight-bulk-total-banner">
                <span>Total Exposure to Terminate:</span>
                <span className="mono bold">{formatCurrency(instruction.estTotalValue)}</span>
              </div>
            </div>
          )}

          {/* Security & Isolation Seal */}
          <div className="preflight-security-footer">
            <Lock size={12} />
            <span>Direct Broker API Routing · Hardware-Isolated Master Keystore · Zero Cloud Storage</span>
          </div>
        </div>

        {/* Modal Action Controls */}
        <div className="preflight-modal-actions">
          <button 
            type="button" 
            className="btn-secondary preflight-cancel-btn" 
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {type === 'CANCEL' ? 'Keep Order Open' : type === 'CANCEL_ALL' ? 'Abort / Keep Active' : 'Back / Adjust Order'}
          </button>
          
          <button 
            type="button" 
            className={`btn-primary preflight-confirm-btn ${type.toLowerCase()} ${isBuy ? 'buy' : 'sell'} ${isHolding ? 'is-holding' : ''}`} 
            onMouseDown={startHold}
            onMouseUp={cancelHold}
            onMouseLeave={cancelHold}
            onTouchStart={startHold}
            onTouchEnd={cancelHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onConfirm();
              }
            }}
            disabled={isSubmitting}
            title="Press and hold 1.0s to authorize execution, or press Enter"
          >
            <span 
              className="preflight-hold-fill-bar"
              style={{
                width: `${holdProgress}%`,
                transition: isHolding ? 'none' : 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
              }}
            />
            <span className="preflight-btn-label-wrap">
              {isSubmitting ? (
                <span>Transmitting to Broker Gateway…</span>
              ) : (
                <>
                  {type === 'PLACE' && <Zap size={15} />}
                  {type === 'MODIFY' && <Sliders size={15} />}
                  {type === 'CANCEL' && <Trash2 size={15} />}
                  {type === 'CANCEL_ALL' && <AlertOctagon size={15} />}
                  <span>
                    {isHolding ? (
                      `Hold to Confirm (${Math.max(0, Math.ceil((HOLD_DURATION * (1 - holdProgress / 100)) / 100) / 10).toFixed(1)}s)…`
                    ) : (
                      <>
                        {type === 'PLACE' && `Hold to Authorize (${instruction.allocations?.length || 1} Vaults)`}
                        {type === 'MODIFY' && 'Hold to Transmit Modification'}
                        {type === 'CANCEL' && 'Hold to Revoke Order'}
                        {type === 'CANCEL_ALL' && `Hold to Cancel All (${instruction.bulkOrders?.length || 0} Orders)`}
                      </>
                    )}
                  </span>
                </>
              )}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

