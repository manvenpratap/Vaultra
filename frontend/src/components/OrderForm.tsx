import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAccounts } from '../hooks/useAccounts';
import { placeOrder, fetchOrderMargins, fetchVirtualContractNote } from '../utils/api';
import { OrderRequest } from '../types';
import { formatCurrency } from '../utils/formatters';
import { Zap, Info, CheckCircle2, AlertTriangle, Sliders, Layers, Receipt, X, Clock, ShieldAlert } from 'lucide-react';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
import './OrderForm.css';

interface OrderFormProps {
  initialSymbol?: string;
  onOrderExecuted?: (orderRecord: any) => void;
}

export function OrderForm({ initialSymbol, onOrderExecuted }: OrderFormProps) {
  const { accounts } = useAccounts();
  const [symbol, setSymbol] = useState(initialSymbol || '');
  const [qty, setQty] = useState<number>(50);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol);
    }
  }, [initialSymbol]);
  const [txType, setTxType] = useState<'BUY' | 'SELL'>('BUY');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'SL' | 'SL-M'>('MARKET');
  const [product, setProduct] = useState<'CNC' | 'MIS' | 'NRML'>('CNC');
  const [price, setPrice] = useState<number | ''>(1335.0);
  const [triggerPrice, setTriggerPrice] = useState<number | ''>('');
  
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [isAllAccounts, setIsAllAccounts] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showSafetyConfirm, setShowSafetyConfirm] = useState(false);
  const [toast, setToast] = useState<{msg: string, type: 'success'|'error'} | null>(null);
  const [selectedAnalyticsSymbol, setSelectedAnalyticsSymbol] = useState<string | null>(null);
  const [requiredMargin, setRequiredMargin] = useState<number | null>(null);
  const [chargesNote, setChargesNote] = useState<any | null>(null);
  const [showChargesModal, setShowChargesModal] = useState(false);
  const [marginLoading, setMarginLoading] = useState(false);

  useEffect(() => {
    if (!symbol || !qty || qty <= 0) {
      setRequiredMargin(null);
      setChargesNote(null);
      return;
    }
    const getMargin = async () => {
      setMarginLoading(true);
      try {
        const orderPayload = {
          exchange: 'NSE',
          tradingsymbol: symbol.toUpperCase(),
          transaction_type: txType,
          quantity: Number(qty),
          price: Number(price || 1335.0),
          product,
          order_type: orderType
        };
        const [marginRes, noteRes] = await Promise.allSettled([
          fetchOrderMargins([orderPayload]),
          fetchVirtualContractNote([orderPayload])
        ]);
        if (marginRes.status === 'fulfilled' && marginRes.value) {
          const res = marginRes.value;
          const total = res.data?.[0]?.total ?? res[0]?.total ?? res.data?.total ?? null;
          setRequiredMargin(total !== null ? Number(total) : null);
        } else {
          setRequiredMargin(null);
        }
        if (noteRes.status === 'fulfilled' && noteRes.value) {
          const res = noteRes.value;
          const note = res.data?.[0] ?? res[0] ?? null;
          setChargesNote(note);
        } else {
          setChargesNote(null);
        }
      } catch (err) {
        setRequiredMargin(null);
        setChargesNote(null);
      } finally {
        setMarginLoading(false);
      }
    };
    
    const timer = setTimeout(getMargin, 400);
    return () => clearTimeout(timer);
  }, [symbol, qty, txType, orderType, product, price]);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol.toUpperCase());
    }
  }, [initialSymbol]);

  const activeAccounts = accounts.filter(a => a.status === 'connected');
  const estTotalValue = Number(qty || 0) * (Number(price) || 1335.0);

  const executeOrder = async () => {
    if (!symbol || !qty || qty <= 0) return;

    setLoading(true);
    const req: OrderRequest = {
      symbol: symbol.toUpperCase(),
      quantity: Number(qty),
      transactionType: txType,
      orderType,
      product,
      price: orderType === 'LIMIT' || orderType === 'SL' ? Number(price) : undefined,
      triggerPrice: orderType === 'SL' || orderType === 'SL-M' ? Number(triggerPrice) : undefined,
      accounts: isAllAccounts ? 'ALL' : selectedAccounts
    };

    try {
      const res = await placeOrder(req);
      const executionRecord = {
        id: `ORD-${Date.now().toString().slice(-6)}`,
        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
        symbol: symbol.toUpperCase(),
        txType,
        qty: Number(qty),
        orderType,
        product,
        estValue: Number(qty) * (Number(price) || 1000),
        accountsCount: isAllAccounts ? activeAccounts.length : selectedAccounts.length,
        status: 'EXECUTED',
        message: res.message || 'Multi-broker order placed successfully'
      };

      setToast({ msg: `Order ${executionRecord.id} executed successfully across ${executionRecord.accountsCount} vaults`, type: 'success' });
      
      if (onOrderExecuted) {
        onOrderExecuted(executionRecord);
      }
    } catch (err: any) {
      setToast({ msg: err.message || 'Order execution failed', type: 'error' });
    } finally {
      setLoading(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symbol || !qty || qty <= 0) return;

    const isHighValue = estTotalValue >= 100000;
    const isMultiAccount = isAllAccounts ? activeAccounts.length > 1 : selectedAccounts.length > 1;

    if (isHighValue || isMultiAccount) {
      setShowSafetyConfirm(true);
    } else {
      executeOrder();
    }
  };

  const fallbackBrokerage = product === 'CNC' ? 0.0 : Math.min(20.0, Math.round(estTotalValue * 0.0003 * 100) / 100);
  const fallbackStt = product === 'CNC' ? Math.round(estTotalValue * 0.001 * 100) / 100 : (txType === 'SELL' ? Math.round(estTotalValue * 0.00025 * 100) / 100 : 0.0);
  const fallbackExch = Math.round(estTotalValue * 0.0000297 * 100) / 100;
  const fallbackStamp = txType === 'BUY' ? Math.round(estTotalValue * 0.00015 * 100) / 100 : 0.0;
  const fallbackSebi = Math.round(estTotalValue * 0.000001 * 100) / 100;
  const fallbackGst = Math.round((fallbackBrokerage + fallbackExch + fallbackSebi) * 0.18 * 100) / 100;
  const fallbackTotalCharges = Math.round((fallbackBrokerage + fallbackStt + fallbackExch + fallbackStamp + fallbackSebi + fallbackGst) * 100) / 100;
  const fallbackBE = Number(qty) > 0 ? Math.round((fallbackTotalCharges / Number(qty)) * 100) / 100 : 0.0;

  const activeNote = chargesNote || {
    tradingsymbol: symbol || 'STOCK',
    transaction_type: txType,
    turnover: estTotalValue,
    charges: {
      brokerage: fallbackBrokerage,
      stt: fallbackStt,
      exchange_turnover_charge: fallbackExch,
      stamp_duty: fallbackStamp,
      sebi_turnover_charge: fallbackSebi,
      gst: fallbackGst,
      total: fallbackTotalCharges
    },
    breakeven_points: fallbackBE
  };

  const effectiveMargin = requiredMargin !== null 
    ? requiredMargin 
    : Math.round(estTotalValue * (product === 'CNC' ? 1.0 : (product === 'MIS' ? 0.20 : 0.25)) * 100) / 100;

  return (
    <div className="glass-card order-form-container" style={{ borderTop: txType === 'BUY' ? '2px solid var(--accent-cyan)' : '2px solid var(--loss-red)' }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <span className="section-tag">Multi-Vault Order Router</span>

          <h3 className="form-title" style={{ margin: '2px 0 0 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            Multi-Broker Trade Execution
          </h3>
        </div>

        <button
          type="button"
          className="btn-secondary"
          style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setSelectedAnalyticsSymbol(symbol)}
        >
          <Info size={14} color="var(--accent-cyan)" /> Inspect {symbol} Analytics
        </button>
      </div>

      <form onSubmit={handleSubmit} className="order-form">
        {/* BUY / SELL Action Toggle */}
        <div className="tx-toggle">
          <button 
            type="button" 
            className={`toggle-btn ${txType === 'BUY' ? 'buy-active' : ''}`}
            onClick={() => setTxType('BUY')}
            style={{ fontWeight: '800', letterSpacing: '0.5px' }}
          >
            BUY INSTRUMENT
          </button>
          <button 
            type="button" 
            className={`toggle-btn ${txType === 'SELL' ? 'sell-active' : ''}`}
            onClick={() => setTxType('SELL')}
            style={{ fontWeight: '800', letterSpacing: '0.5px' }}
          >
            SELL INSTRUMENT
          </button>
        </div>

        {/* Symbol & Quantity Grid */}
        <div className="form-grid grid-cols-2">
          <div className="form-group">
            <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>SYMBOL TICKER</label>
            <input 
              type="text" 
              value={symbol} 
              onChange={e => setSymbol(e.target.value.toUpperCase())} 
              placeholder="e.g. RELIANCE, TCS, INFY"
              className="mono"
              style={{ fontSize: '15px', fontWeight: '800', textTransform: 'uppercase' }}
              required 
            />
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>TOTAL QUANTITY</label>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>EST: {formatCurrency(estTotalValue)}</span>
            </div>
            <input 
              type="number" 
              value={qty} 
              onChange={e => setQty(Math.max(1, Number(e.target.value)))} 
              placeholder="0"
              className="mono"
              style={{ fontSize: '15px', fontWeight: '800' }}
              required 
            />
          </div>
        </div>

        {/* Quantity Quick Presets & Range Slider */}
        <div style={{ background: 'rgba(0, 0, 0, 0.2)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Sliders size={12} /> QUANTITY PRESETS
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[10, 25, 50, 100, 500, 1000].map(preset => (
                <button
                  key={preset}
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '2px 8px', fontSize: '10px', fontFamily: 'var(--font-mono)' }}
                  onClick={() => setQty(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            min={1}
            max={2000}
            step={5}
            value={qty}
            onChange={e => setQty(Number(e.target.value))}
            style={{ width: '100%', accentColor: txType === 'BUY' ? 'var(--accent-cyan)' : 'var(--accent-rose)', cursor: 'pointer' }}
          />
        </div>

        {/* Order Options Grid */}
        <div className="form-grid grid-cols-3">
          <div className="form-group">
            <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>PRODUCT</label>
            <select value={product} onChange={e => setProduct(e.target.value as any)} className="mono">
              <option value="CNC">CNC (Delivery Holding)</option>
              <option value="MIS">MIS (Intraday Leverage)</option>
              <option value="NRML">NRML (Futures/Options)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>ORDER TYPE</label>
            <select value={orderType} onChange={e => setOrderType(e.target.value as any)} className="mono">
              <option value="MARKET">MARKET (Instant LTP)</option>
              <option value="LIMIT">LIMIT (Target Price)</option>
              <option value="SL">SL (Stop Loss Limit)</option>
              <option value="SL-M">SL-M (Stop Loss Market)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>LIMIT PRICE (₹)</label>
            <input 
              type="number" 
              step="0.05"
              value={price} 
              onChange={e => setPrice(Number(e.target.value))} 
              disabled={orderType === 'MARKET' || orderType === 'SL-M'}
              className="mono"
              placeholder="1335.00"
            />
          </div>
        </div>

        {product === 'MIS' && (
          <div className="intraday-advisory-pill">
            <Clock size={13} style={{ flexShrink: 0 }} />
            <span>Intraday Advisory: MIS positions auto square-off at 3:15 PM IST. Unclosed orders liquidated by broker.</span>
          </div>
        )}

        {(orderType === 'SL' || orderType === 'SL-M') && (
          <div className="form-group">
            <label className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>TRIGGER PRICE (₹)</label>
            <input 
              type="number" 
              step="0.05"
              value={triggerPrice} 
              onChange={e => setTriggerPrice(Number(e.target.value))} 
              className="mono"
              placeholder="Trigger Price"
              required
            />
          </div>
        )}

        {/* Multi-Account Capital Allocation Section */}
        <div className="accounts-selection">
          <div className="selection-header">
            <label className="checkbox-label" style={{ fontWeight: '700' }}>
              <input 
                type="checkbox" 
                checked={isAllAccounts} 
                onChange={e => setIsAllAccounts(e.target.checked)} 
              />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={15} color="var(--accent-amber)" /> Auto-Split Pro-Rata Across ALL Connected Vaults
              </span>
            </label>
          </div>
          
          {!isAllAccounts && (
            <div className="accounts-list">
              {activeAccounts.map(acc => (
                <label key={acc.id} className="checkbox-label account-checkbox">
                  <input 
                    type="checkbox" 
                    checked={selectedAccounts.includes(acc.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedAccounts([...selectedAccounts, acc.id]);
                      else setSelectedAccounts(selectedAccounts.filter(id => id !== acc.id));
                    }}
                  />
                  <span>{acc.label} <small className="mono">({acc.allocationWeight*100}%)</small></span>
                </label>
              ))}
            </div>
          )}

          {isAllAccounts && qty > 0 && (
            <div className="split-preview">
              <p className="preview-title mono" style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between' }}>
                <span>PRO-RATA ALLOCATION PREVIEW</span>
                <span>{activeAccounts.length} VAULTS READY</span>
              </p>
              <div className="preview-bars">
                {activeAccounts.map(acc => {
                  const splitQty = Math.floor(Number(qty) * acc.allocationWeight);
                  const splitVal = splitQty * (Number(price) || 1335.0);
                  return (
                    <div key={acc.id} className="preview-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="badge badge-success" style={{ fontSize: '9px' }}>{acc.broker}</span>
                        <span className="preview-label" style={{ fontWeight: '700' }}>{acc.label}</span>
                      </div>
                      <div className="mono" style={{ fontSize: '12px', display: 'flex', gap: '12px' }}>
                        <span style={{ color: 'var(--accent-cyan)', fontWeight: '700' }}>{splitQty} Qty</span>
                        <span style={{ color: 'var(--text-muted)' }}>({formatCurrency(splitVal)})</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Required Margin & Virtual Contract Note Preview */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
          <div style={{ background: 'rgba(0, 0, 0, 0.25)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(0, 245, 212, 0.15)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>REQUIRED MARGIN</span>
              <span className="badge badge-outline mono" style={{ fontSize: '9px', textTransform: 'uppercase' }}>{product}</span>
            </div>
            <div className="mono" style={{ fontSize: '16px', fontWeight: '800', marginTop: '4px', color: marginLoading ? 'var(--text-muted)' : 'var(--accent-cyan)' }}>
              {marginLoading ? 'Calculating...' : formatCurrency(effectiveMargin)}
            </div>
          </div>

          <div 
            id="charges-preview-btn"
            onClick={() => setShowChargesModal(true)}
            style={{ 
              background: 'rgba(0, 0, 0, 0.25)', 
              padding: '10px 12px', 
              borderRadius: '8px', 
              border: '1px solid rgba(255, 183, 3, 0.3)',
              cursor: 'pointer',
              transition: 'border-color 0.2s ease'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Receipt size={12} /> EST. TAX & CHARGES
              </span>
              <span className="mono" style={{ fontSize: '9px', color: 'var(--accent-cyan)', textDecoration: 'underline' }}>
                Breakdown &rarr;
              </span>
            </div>
            <div className="mono" style={{ fontSize: '15px', fontWeight: '800', marginTop: '4px', color: 'var(--text-primary)' }}>
              {formatCurrency(activeNote.charges?.total ?? 0)}
              {activeNote?.breakeven_points > 0 && (
                <span style={{ fontSize: '10px', fontWeight: '600', color: 'var(--text-muted)', marginLeft: '6px' }}>
                  (BE: +₹{activeNote.breakeven_points})
                </span>
              )}
            </div>
          </div>
        </div>

        <button 
          type="submit" 
          className={`submit-btn ${txType === 'BUY' ? 'btn-buy-execute' : 'btn-sell-execute'}`}
          disabled={loading || (!isAllAccounts && selectedAccounts.length === 0)}
          style={{ width: '100%', padding: '16px', fontSize: '15px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
        >
          <Zap size={18} />
          {loading ? 'ROUTING ORDERS ACROSS BROKER VAULTS...' : `EXECUTE ${txType} ORDER (${qty} SHARES • ${formatCurrency(estTotalValue)})`}
        </button>

        {toast && (
          <div className={`toast toast-${toast.type}`} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {toast.msg}
          </div>
        )}
      </form>

      {/* Fundamental & Technical Details Modal */}
      {selectedAnalyticsSymbol && (
        <InstrumentDetailsModal
          symbol={selectedAnalyticsSymbol}
          onClose={() => setSelectedAnalyticsSymbol(null)}
        />
      )}

      {/* Kite Virtual Contract Note Modal */}
      {showChargesModal && chargesNote && (
        <div className="modal-backdrop" onClick={() => setShowChargesModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Receipt size={18} color="var(--accent-amber)" /> Virtual Contract Note
              </h3>
              <button onClick={() => setShowChargesModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }} className="mono">
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Trading Symbol</span>
                <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{activeNote.tradingsymbol} ({activeNote.transaction_type})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Estimated Turnover</span>
                <span>{formatCurrency(activeNote.turnover)}</span>
              </div>
              <hr style={{ border: 'none', borderTop: '1px dashed var(--border-color)', margin: '4px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Brokerage</span>
                <span>{formatCurrency(activeNote.charges?.brokerage ?? 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>STT / CTT</span>
                <span>{formatCurrency(activeNote.charges?.stt ?? 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Exchange Txn Charge</span>
                <span>{formatCurrency(activeNote.charges?.exchange_turnover_charge ?? 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Stamp Duty</span>
                <span>{formatCurrency(activeNote.charges?.stamp_duty ?? 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>SEBI Turnover Fee</span>
                <span>{formatCurrency(activeNote.charges?.sebi_turnover_charge ?? 0)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>GST (18%)</span>
                <span>{formatCurrency(activeNote.charges?.gst ?? 0)}</span>
              </div>
              <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px', fontWeight: '800', color: 'var(--accent-amber)' }}>
                <span>TOTAL CHARGES</span>
                <span>{formatCurrency(activeNote.charges?.total ?? 0)}</span>
              </div>
              {activeNote.breakeven_points > 0 && (
                <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(0, 245, 212, 0.08)', borderRadius: '6px', textAlign: 'center', fontSize: '12px', color: 'var(--accent-cyan)' }}>
                  Breakeven: Price needs to move <strong>+₹{activeNote.breakeven_points}</strong> to cover all taxes.
                </div>
              )}
            </div>

            <button 
              id="close-charges-modal-btn"
              onClick={() => setShowChargesModal(false)}
              className="btn-secondary"
              style={{ width: '100%', marginTop: '18px', padding: '10px' }}
            >
              Close Breakdown
            </button>
          </div>
        </div>
      )}

      {/* High-Value Order Safety Guard Modal */}
      {showSafetyConfirm && typeof document !== 'undefined' && createPortal(
        <div className="order-safety-modal-overlay" onClick={() => setShowSafetyConfirm(false)}>
          <div className="order-safety-modal" onClick={e => e.stopPropagation()}>
            <div className="safety-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert size={18} color="var(--accent-amber)" />
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  High-Value Order Safety Confirmation
                </h4>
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
                  Target Accounts Split ({isAllAccounts ? activeAccounts.length : selectedAccounts.length} Vaults)
                </div>
                <div className="safety-breakdown-table">
                  {activeAccounts
                    .filter(a => isAllAccounts || selectedAccounts.includes(a.id))
                    .map(acc => {
                      const shareQty = Math.round(Number(qty) * (acc.allocationWeight / 100));
                      const shareVal = shareQty * (Number(price) || 1000);
                      return (
                        <div key={acc.id} className="safety-breakdown-row">
                          <span style={{ fontWeight: 600 }}>{acc.label} ({acc.broker.toUpperCase()})</span>
                          <span className="mono">{acc.allocationWeight}%</span>
                          <span className="mono bold">{shareQty} shares</span>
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
                disabled={loading}
              >
                {loading ? 'Dispatching...' : `Confirm & Dispatch to ${isAllAccounts ? activeAccounts.length : selectedAccounts.length} Vaults`}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
