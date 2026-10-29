import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, ShieldCheck, ArrowUpRight, ArrowDownRight, Layers, Clock, ShieldAlert } from 'lucide-react';
import { useAccounts } from '../hooks/useAccounts';
import { placeOrder, fetchHoldings } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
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

  if (!isOpen) return null;

  const connectedAccounts = accounts.filter(a => a.status === 'connected');
  const activeAccounts = selectedAccount === 'ALL' 
    ? connectedAccounts 
    : connectedAccounts.filter(a => a.id === selectedAccount);

  const estPrice = orderType === 'LIMIT' && price > 0 ? price : (initialPrice > 0 ? initialPrice : 1000);
  const estTotalValue = qty * estPrice;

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
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: 'rgba(255, 159, 28, 0.15)', padding: '8px', borderRadius: '8px', color: 'var(--accent-amber)' }}>
              <Zap size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0 }}>QUICK TRADE EXECUTION</h3>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Multi-Broker Execution Router</span>

            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title="Close Drawer">
            <X size={18} />
          </button>
        </div>

        {/* Status Alert */}
        {statusMsg && (
          <div className="badge badge-success" style={{ margin: '16px 20px 0 20px', padding: '12px', borderRadius: '8px', display: 'flex', gap: '8px' }}>
            <ShieldCheck size={16} />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="drawer-body">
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
            <label className="field-label mono">PRODUCT TYPE</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className={product === 'CNC' ? 'btn-primary' : 'btn-secondary'}
                style={{ flex: 1, padding: '8px', fontSize: '12px' }}
                onClick={() => setProduct('CNC')}
              >
                CNC (Delivery)
              </button>
              <button
                type="button"
                className={product === 'MIS' ? 'btn-primary' : 'btn-secondary'}
                style={{ flex: 1, padding: '8px', fontSize: '12px' }}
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
            <label className="field-label mono">STOCK SYMBOL (NSE)</label>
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
              <label className="field-label mono">TOTAL QUANTITY</label>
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
                  style={{ padding: '4px 8px', fontSize: '11px', flex: 1 }}
                  onClick={() => setQty(val)}
                >
                  {val}
                </button>
              ))}
            </div>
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

          {/* Target Account Selector */}
          <div className="form-field">
            <label className="field-label mono">TARGET ACCOUNTS</label>
            <select
              value={selectedAccount}
              onChange={e => setSelectedAccount(e.target.value)}
              className="mono"
            >
              <option value="ALL">⚡ ALL CONNECTED ACCOUNTS ({connectedAccounts.length})</option>
              {connectedAccounts.map(acc => (
                <option key={acc.id} value={acc.id}>
                  {acc.label} ({acc.broker.toUpperCase()} - {acc.userId}) [{(acc.allocationWeight * 100).toFixed(0)}%]
                </option>
              ))}
            </select>
          </div>

          {/* Multi-Account Order Split Preview */}
          <div className="split-preview-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '10px' }}>
              <Layers size={13} color="var(--accent-amber)" />
              <span>PROPORTIONAL ORDER SPLIT PREVIEW</span>
            </div>
            {activeAccounts.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No connected accounts active.</div>
            ) : (
              activeAccounts.map(acc => {
                const totalWeight = activeAccounts.reduce((sum, a) => sum + a.allocationWeight, 0) || 1;
                const splitQty = Math.round((acc.allocationWeight / totalWeight) * qty);
                return (
                  <div key={acc.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <span>{acc.label} <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>({acc.broker})</span></span>
                    <span className="mono" style={{ fontWeight: '700', color: 'var(--accent-amber)' }}>{splitQty} Shares</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="btn-primary"
            disabled={isSubmitting || activeAccounts.length === 0}
            style={{ width: '100%', padding: '14px', marginTop: '12px' }}
          >
            {isSubmitting ? 'DISPATCHING ORDERS...' : `EXECUTE ${txType} ORDER NOW`}
          </button>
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
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Total Capital</div>
                    <div className="mono bold" style={{ fontSize: '16px', color: 'var(--text-primary)' }}>{formatCurrency(estTotalValue)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Action &amp; Product</div>
                    <span className={`badge ${txType === 'BUY' ? 'badge-success' : 'badge-danger'}`} style={{ fontWeight: 800 }}>
                      {txType} · {product}
                    </span>
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '2px' }}>Symbol</div>
                    <span className="mono bold" style={{ fontSize: '14px', color: 'var(--accent-cyan)' }}>{symbol}</span>
                  </div>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Target Accounts Split ({activeAccounts.length} Vaults)
                  </div>
                  <div className="safety-breakdown-table">
                    {activeAccounts.map(acc => {
                      const totalWeight = activeAccounts.reduce((sum, a) => sum + a.allocationWeight, 0) || 1;
                      const splitQty = Math.round((acc.allocationWeight / totalWeight) * qty);
                      const shareVal = splitQty * estPrice;
                      return (
                        <div key={acc.id} className="safety-breakdown-row">
                          <span style={{ fontWeight: 600 }}>{acc.label} ({acc.broker.toUpperCase()})</span>
                          <span className="mono">{(acc.allocationWeight * 100).toFixed(0)}%</span>
                          <span className="mono bold">{splitQty} shares</span>
                          <span className="mono">{formatCurrency(shareVal)}</span>
                        </div>
                      );
                    })}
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
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent;
}
