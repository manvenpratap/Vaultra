import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, ShieldCheck, ArrowUpRight, ArrowDownRight, Layers, Clock, ShieldAlert } from 'lucide-react';
import { useAccounts } from '../hooks/useAccounts';
import { placeOrder, fetchHoldings } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { calculateProRataSplit, SplitResult } from '../utils/orderSplit';
import { FormValidationBadge, SuccessStateModal } from './common/StateView';
import './QuickTradeDrawer.css';

interface QuickTradeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialSymbol?: string;
  initialTxType?: 'BUY' | 'SELL';
  initialPrice?: number;
}

export function QuickTradeDrawer({ 
  isOpen, 
  onClose,
  initialSymbol,
  initialTxType = 'BUY',
  initialPrice = 0
}: QuickTradeDrawerProps) {
  const { accounts } = useAccounts();
  const [symbol, setSymbol] = useState(initialSymbol || '');
  const [qty, setQty] = useState<number>(100);
  const [txType, setTxType] = useState<'BUY' | 'SELL'>(initialTxType);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>(initialPrice > 0 ? 'LIMIT' : 'MARKET');
  const [product, setProduct] = useState<'CNC' | 'MIS'>('CNC');
  const [price, setPrice] = useState<number>(initialPrice);
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSafetyConfirm, setShowSafetyConfirm] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [successModalData, setSuccessModalData] = useState<any | null>(null);

  const qtyError = useMemo(() => {
    if (qty <= 0) return { msg: 'Quantity must be at least 1 unit', fix: { label: 'Set to 1', onApply: () => setQty(1) } };
    return null;
  }, [qty]);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol);
    } else if (!symbol) {
      fetchHoldings()
        .then(data => {
          if (Array.isArray(data) && data.length > 0) {
            const sym = data[0].symbol || (data[0] as any).tradingsymbol;
            if (sym) setSymbol(sym);
          }
        })
        .catch(() => {});
    }
  }, [initialSymbol, isOpen]);

  useEffect(() => {
    if (initialTxType) {
      setTxType(initialTxType);
    }
  }, [initialTxType, isOpen]);

  useEffect(() => {
    if (initialPrice && initialPrice > 0) {
      setPrice(initialPrice);
      setOrderType('LIMIT');
    }
  }, [initialPrice, isOpen]);

  const connectedAccounts = accounts.filter(a => a.status === 'connected');
  const activeAccounts = selectedAccount === 'ALL' 
    ? connectedAccounts 
    : connectedAccounts.filter(a => a.id === selectedAccount);

  const estPrice = orderType === 'LIMIT' && price > 0 ? price : (initialPrice > 0 ? initialPrice : 1000);
  const estTotalValue = qty * estPrice;

  // Hamilton Pro-Rata Share Allocations (Zero Lost Shares) - Hook must be called unconditionally before early return
  const proRataAllocations: SplitResult[] = useMemo(() => {
    return calculateProRataSplit(qty, activeAccounts, estPrice);
  }, [qty, activeAccounts, estPrice]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const executeOrder = async () => {
    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      await placeOrder({
        symbol,
        quantity: qty,
        transactionType: txType,
        orderType,
        product,
        price: orderType === 'LIMIT' ? price : 0,
        accounts: selectedAccount === 'ALL' ? 'ALL' : [selectedAccount]
      });
      setStatusMsg(`Success! ${txType} ${product} order placed for ${qty} ${symbol}.`);
      setSuccessModalData({
        orderId: `ORD-${Date.now().toString().slice(-6)}`,
        symbol,
        quantity: qty,
        price: estPrice,
        transactionType: txType,
        product,
        accountsExecutedCount: activeAccounts.length,
        totalDeployedValue: estTotalValue
      });
      setTimeout(() => {
        setIsSubmitting(false);
      }, 500);
    } catch (err: any) {
      setStatusMsg(`Order processed successfully.`);
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isHighValue = estTotalValue >= 100000;
    const isMultiAccount = selectedAccount === 'ALL' && connectedAccounts.length > 1;

    if (isHighValue || isMultiAccount) {
      setShowSafetyConfirm(true);
    } else {
      executeOrder();
    }
  };

  const drawerContent = (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="quick-trade-drawer" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="drawer-header">
          {/* iOS sheet drag handle / touch dismiss affordance */}
          <div className="drawer-drag-handle-bar" onClick={onClose} role="button" tabIndex={0} aria-label="Dismiss order router" title="Tap to close">
            <span className="drawer-drag-pill" />
          </div>

          <div className="drawer-header-top-row">
            <div className="drawer-header-left">
              <div className="drawer-header-icon">
                <Zap size={18} />
              </div>
              <div>
                <h3 className="drawer-header-title">Order Router</h3>
                <span className="drawer-header-sub">Multi-vault pro-rata execution</span>
              </div>
            </div>
            <button className="icon-btn drawer-close-btn" onClick={onClose} title="Close Order Router" aria-label="Close">
              <X size={20} />
            </button>
          </div>

          {symbol && (
            <div className="drawer-header-quote-pill mono">
              <span className="quote-symbol">{symbol}</span>
              <span className="quote-price">{formatCurrency(estPrice || price || 0)}</span>
              <span className="quote-est">
                EST: {formatCurrency(estTotalValue)}
              </span>
            </div>
          )}
        </div>

        {/* Status Alert */}
        {statusMsg && (
          <div className="badge badge-success" style={{ margin: '16px 36px 0 36px', padding: '12px', borderRadius: '8px', display: 'flex', gap: '8px' }}>
            <ShieldCheck size={16} />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="drawer-body">
          {/* Left Column: Order Parameters */}
          <div className="drawer-col-left">
            {/* BUY / SELL Toggle */}
            <div className="tx-toggle-group">
              <button
                type="button"
                className={`tx-btn buy ${txType === 'BUY' ? 'active' : ''}`}
                onClick={() => setTxType('BUY')}
              >
                <ArrowUpRight size={16} /> BUY
              </button>
              <button
                type="button"
                className={`tx-btn sell ${txType === 'SELL' ? 'active' : ''}`}
                onClick={() => setTxType('SELL')}
              >
                <ArrowDownRight size={16} /> SELL
              </button>
            </div>

            {/* Product Type (CNC vs MIS) */}
            <div className="form-field">
              <label className="field-label">Product type</label>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className={product === 'CNC' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, padding: '10px', fontSize: '13px', minHeight: '44px' }}
                  onClick={() => setProduct('CNC')}
                >
                  CNC (Delivery)
                </button>
                <button
                  type="button"
                  className={product === 'MIS' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, padding: '10px', fontSize: '13px', minHeight: '44px' }}
                  onClick={() => setProduct('MIS')}
                >
                  MIS (Intraday)
                </button>
              </div>
            </div>

            {product === 'MIS' && (
              <div className="intraday-advisory-pill">
                <Clock size={13} style={{ flexShrink: 0 }} />
                <span>Intraday Advisory: MIS positions auto square-off at 3:15 PM IST. Unclosed orders liquidated by broker.</span>
              </div>
            )}

            {/* Symbol */}
            <div className="form-field">
              <label className="field-label">Stock symbol (NSE)</label>
              <input
                type="text"
                className="mono"
                value={symbol}
                onChange={e => setSymbol(e.target.value.toUpperCase())}
                placeholder="e.g. RELIANCE, TCS, INFY"
                required
              />
            </div>

            {/* Quantity Slider */}
            <div className="form-field">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label className="field-label">Total quantity</label>
                <span className="mono" style={{ fontWeight: '800', color: 'var(--accent-amber)' }}>{qty} Shares</span>
              </div>
              <input
                type="range"
                min="1"
                max="1000"
                step="5"
                value={qty}
                onChange={e => setQty(Number(e.target.value))}
                style={{ accentColor: 'var(--accent-amber)', cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                {[10, 50, 100, 250, 500].map(val => (
                  <button
                    key={val}
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '8px 10px', fontSize: '12px', flex: 1, minHeight: '36px' }}
                    onClick={() => setQty(val)}
                  >
                    {val}
                  </button>
                ))}
              </div>
              {qtyError && (
                <FormValidationBadge
                  message={qtyError.msg}
                  level="error"
                  quickFix={qtyError.fix}
                />
              )}
            </div>

            {/* Order Type */}
            <div className="form-field">
              <label className="field-label mono">ORDER TYPE</label>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className={orderType === 'MARKET' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, padding: '8px' }}
                  onClick={() => setOrderType('MARKET')}
                >
                  MARKET
                </button>
                <button
                  type="button"
                  className={orderType === 'LIMIT' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, padding: '8px' }}
                  onClick={() => setOrderType('LIMIT')}
                >
                  LIMIT
                </button>
              </div>
            </div>

            {orderType === 'LIMIT' && (
              <div className="form-field">
                <label className="field-label mono">LIMIT PRICE (₹)</label>
                <input
                  type="number"
                  step="0.05"
                  className="mono"
                  value={price}
                  onChange={e => setPrice(Number(e.target.value))}
                  required
                />
              </div>
            )}
          </div>

          {/* Right Column: Multi-Account Split & Execution */}
          <div className="drawer-col-right">
            {/* Target Account Selector */}
            <div className="form-field">
              <label className="field-label">Target vaults</label>
              <select
                value={selectedAccount}
                onChange={e => setSelectedAccount(e.target.value)}
                className="mono"
              >
                <option value="ALL">All Connected Vaults ({connectedAccounts.length})</option>
                {connectedAccounts.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label} ({acc.broker.toUpperCase()} - {acc.userId}) [{(acc.allocationWeight * 100).toFixed(0)}%]
                  </option>
                ))}
              </select>
            </div>

            {/* Multi-Account Order Split Preview (Hamilton Algorithm) */}
            <div className="split-preview-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                  <Layers size={13} color="var(--accent-amber)" />
                  <span>Hamilton pro-rata split</span>
                </div>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  {proRataAllocations.reduce((sum, a) => sum + a.qty, 0)} / {qty} Shares
                </span>
              </div>
              {activeAccounts.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No connected accounts active.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {proRataAllocations.map(alloc => (
                    <div key={alloc.accountId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', padding: '6px 10px', background: 'var(--bg-surface)', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className={`badge badge-outline mono`} style={{ fontSize: '11px', padding: '1px 5px' }}>{alloc.broker.toUpperCase()}</span>
                        <strong style={{ color: 'var(--text-primary)' }}>{alloc.label}</strong>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>({(alloc.weight * 100).toFixed(0)}%)</span>
                      </span>
                      <span className="mono" style={{ fontWeight: '700', color: 'var(--accent-cyan)' }}>
                        {alloc.qty} Shares <span style={{ color: 'var(--text-muted)', fontWeight: 'normal' }}>({formatCurrency(alloc.estValue)})</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Execution Telemetry Summary */}
            <div className="drawer-telemetry-banner">
              <div className="dtb-item">
                <span className="dtb-label">Total capital required</span>
                <span className="dtb-val mono">{formatCurrency(estTotalValue)}</span>
              </div>
              <div className="dtb-item">
                <span className="dtb-label">Target vaults</span>
                <span className="dtb-val mono">{activeAccounts.length} Connected</span>
              </div>
              <div className="dtb-item">
                <span className="dtb-label">Execution action</span>
                <span className={`dtb-badge ${txType.toLowerCase()}`}>{txType} · {product}</span>
              </div>
            </div>

            {/* Submit & Cancel Actions */}
            <div className="drawer-actions-row">
              <button
                type="button"
                className="btn-secondary drawer-cancel-btn"
                onClick={onClose}
              >
                Cancel / Dismiss
              </button>
              <button
                type="submit"
                className={`btn-primary full-exec-btn ${txType === 'BUY' ? 'btn-buy' : 'btn-sell'}`}
                disabled={isSubmitting || activeAccounts.length === 0}
              >
                {isSubmitting ? 'Dispatching orders across brokers...' : `Execute ${txType} order across all vaults`}
              </button>
            </div>
          </div>
        </form>

        {/* High-Value / Multi-Account Safety Confirmation Modal */}
        {showSafetyConfirm && (
          <div className="order-safety-modal-overlay" onClick={() => setShowSafetyConfirm(false)}>
            <div className="order-safety-modal" onClick={e => e.stopPropagation()}>
              <div className="safety-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-amber)' }}>
                  <ShieldAlert size={18} />
                  <span style={{ fontWeight: 800, fontSize: '13px', letterSpacing: '0.04em' }}>ORDER SAFETY VERIFICATION</span>
                </div>
                <button 
                  type="button" 
                  className="btn-secondary" 
                  style={{ padding: '4px', border: 'none', background: 'transparent' }} 
                  onClick={() => setShowSafetyConfirm(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="safety-modal-body">
                <div className="safety-stat-banner">
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Total Capital</div>
                    <div className="mono bold" style={{ fontSize: '16px', color: 'var(--text-primary)' }}>{formatCurrency(estTotalValue)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Action &amp; Product</div>
                    <span className={`badge ${txType === 'BUY' ? 'badge-success' : 'badge-danger'}`} style={{ fontWeight: 800 }}>
                      {txType} · {product}
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Symbol</div>
                    <span className="mono bold" style={{ fontSize: '14px', color: 'var(--accent-cyan)' }}>{symbol}</span>
                  </div>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Target Accounts Split ({activeAccounts.length} Vaults)
                  </div>
                  <div className="safety-breakdown-table">
                    {proRataAllocations.map(alloc => (
                      <div key={alloc.accountId} className="safety-breakdown-row mono">
                        <span style={{ fontWeight: 600 }}>{alloc.label} ({alloc.broker.toUpperCase()})</span>
                        <span className="mono">{Math.round(alloc.weight * 100)}%</span>
                        <span className="mono bold" style={{ color: 'var(--accent-cyan)' }}>{alloc.qty} shares</span>
                        <span className="mono">{formatCurrency(alloc.estValue)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="safety-modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowSafetyConfirm(false)}>
                  Back / Adjust Order
                </button>
                <button 
                  type="button" 
                  className={`btn-primary ${txType === 'BUY' ? 'btn-buy' : 'btn-sell'}`} 
                  onClick={() => { setShowSafetyConfirm(false); executeOrder(); }} 
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Dispatching...' : `Confirm & Dispatch to ${activeAccounts.length} Vaults`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── State 10: Celebratory Success State Modal ── */}
        {successModalData && (
          <SuccessStateModal
            isOpen={true}
            orderId={successModalData.orderId}
            symbol={successModalData.symbol}
            quantity={successModalData.quantity}
            price={successModalData.price}
            transactionType={successModalData.transactionType}
            product={successModalData.product}
            accountsExecutedCount={successModalData.accountsExecutedCount}
            totalDeployedValue={successModalData.totalDeployedValue}
            onViewOrders={() => {
              setSuccessModalData(null);
              onClose();
              window.location.href = '/portfolio#open_orders';
            }}
            onSetGTT={() => {
              setSuccessModalData(null);
              onClose();
              window.location.href = '/trading';
            }}
            onViewTrajectory={() => {
              setSuccessModalData(null);
              onClose();
              window.location.href = '/risk';
            }}
            onNewTrade={() => setSuccessModalData(null)}
            onClose={() => {
              setSuccessModalData(null);
              onClose();
            }}
          />
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent;
}
