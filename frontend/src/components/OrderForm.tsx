import { useState, useEffect } from 'react';
import { useAccounts } from '../hooks/useAccounts';
import { placeOrder, fetchOrderMargins } from '../utils/api';
import { OrderRequest } from '../types';
import { formatCurrency } from '../utils/formatters';
import { Zap, Info, CheckCircle2, AlertTriangle, Sliders, Layers } from 'lucide-react';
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
  const [product, setProduct] = useState<'CNC' | 'MIS' | 'NRML'>('MIS');
  const [price, setPrice] = useState<number | ''>(1335.0);
  const [triggerPrice, setTriggerPrice] = useState<number | ''>('');
  
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [isAllAccounts, setIsAllAccounts] = useState(true);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{msg: string, type: 'success'|'error'} | null>(null);
  const [selectedAnalyticsSymbol, setSelectedAnalyticsSymbol] = useState<string | null>(null);
  const [requiredMargin, setRequiredMargin] = useState<number | null>(null);
  const [marginLoading, setMarginLoading] = useState(false);

  useEffect(() => {
    if (!symbol || !qty || qty <= 0) {
      setRequiredMargin(null);
      return;
    }
    const getMargin = async () => {
      setMarginLoading(true);
      try {
        const res = await fetchOrderMargins([{
          exchange: 'NSE',
          tradingsymbol: symbol.toUpperCase(),
          transaction_type: txType,
          quantity: Number(qty),
          price: orderType === 'LIMIT' || orderType === 'SL' ? Number(price || 0) : 0,
          product,
          order_type: orderType
        }]);
        if (res && res.length > 0 && res[0].total !== undefined) {
           setRequiredMargin(res[0].total);
        } else if (res && res.data && res.data.length > 0 && res.data[0].total !== undefined) {
           setRequiredMargin(res.data[0].total);
        } else {
           setRequiredMargin(null);
        }
      } catch (err) {
        setRequiredMargin(null);
      } finally {
        setMarginLoading(false);
      }
    };
    
    const timer = setTimeout(getMargin, 500);
    return () => clearTimeout(timer);
  }, [symbol, qty, txType, orderType, product, price]);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol.toUpperCase());
    }
  }, [initialSymbol]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const activeAccounts = accounts.filter(a => a.status === 'connected');
  const estTotalValue = Number(qty || 0) * (Number(price) || 1335.0);

  return (
    <div className="glass-card order-form-container" style={{ borderLeft: txType === 'BUY' ? '4px solid var(--accent-cyan)' : '4px solid var(--accent-rose)' }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <span className="section-tag">[ MULTI_VAULT_ORDER_ROUTER ]</span>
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
              <option value="MIS">MIS (Intraday Leverage)</option>
              <option value="CNC">CNC (Delivery Holding)</option>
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

        {/* Submit Execution Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', background: 'rgba(0, 0, 0, 0.2)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(0, 245, 212, 0.1)' }}>
          <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            REQUIRED MARGIN
          </span>
          <span className="mono" style={{ fontSize: '16px', fontWeight: '800', color: marginLoading ? 'var(--text-muted)' : 'var(--accent-cyan)' }}>
            {marginLoading ? 'Calculating...' : (requiredMargin !== null ? formatCurrency(requiredMargin) : '---')}
          </span>
        </div>
        <button 
          type="submit" 
          className={`submit-btn ${txType === 'BUY' ? 'btn-primary' : 'btn-danger'}`}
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
    </div>
  );
}
