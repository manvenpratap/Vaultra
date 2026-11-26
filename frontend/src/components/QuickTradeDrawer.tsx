import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { 
  X, Zap, ShieldCheck, ArrowUpRight, ArrowDownRight, 
  Layers, Clock, Plus, Minus, AlertTriangle 
} from 'lucide-react';
import { useAccounts } from '../hooks/useAccounts';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { placeOrder, fetchQuotes, fetchAmoStatus } from '../utils/api';
import { getAmoWindowClientStatus, ClientAmoStatus } from '../utils/marketHours';
import { formatCurrency } from '../utils/formatters';
import { calculateProRataSplit, SplitResult } from '../utils/orderSplit';
import { getSpotIndexMapping, TRADABLE_DEFAULT_SYMBOL } from '../utils/indices';
import { FormValidationBadge, SuccessStateModal } from './common/StateView';
import { OrderPreFlightModal, PreFlightInstruction } from './common/OrderPreFlightModal';
import { TickerAutocomplete } from './TickerAutocomplete';
import { BrokerLogo } from './BrokerLogo';
import { AccountAvatar } from './common/AccountAvatar';
import './QuickTradeDrawer.css';

export interface QuickTradeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialSymbol?: string;
  initialTxType?: 'BUY' | 'SELL';
  initialPrice?: number;
  initialQuantity?: number;
  initialAccount?: string;
}

const POPULAR_TICKERS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'SBIN'];

export function QuickTradeDrawer({ 
  isOpen, 
  onClose,
  initialSymbol,
  initialTxType = 'BUY',
  initialPrice = 0,
  initialQuantity,
  initialAccount
}: QuickTradeDrawerProps) {
  const navigate = useNavigate();
  const { accounts } = useAccounts();
  const { scope, selectedAccountId } = usePortfolioScope();
  const [symbol, setSymbol] = useState(initialSymbol || TRADABLE_DEFAULT_SYMBOL);
  const [qty, setQty] = useState<number>(initialQuantity && initialQuantity > 0 ? initialQuantity : 100);
  const [txType, setTxType] = useState<'BUY' | 'SELL'>(initialTxType);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>(initialPrice > 0 ? 'LIMIT' : 'MARKET');
  const [product, setProduct] = useState<'CNC' | 'MIS'>('CNC');
  const [price, setPrice] = useState<number>(initialPrice);
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingPreFlight, setPendingPreFlight] = useState<PreFlightInstruction | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [successModalData, setSuccessModalData] = useState<any | null>(null);
  const [marketPrice, setMarketPrice] = useState<number>(initialPrice || 0);
  const initialAmoStatus = useMemo(() => getAmoWindowClientStatus('EQUITY'), []);
  const [isAmo, setIsAmo] = useState<boolean>(initialAmoStatus.isAmoOpen);
  const [amoStatus, setAmoStatus] = useState<ClientAmoStatus>(initialAmoStatus);

  // Sync AMO window status from server and update client clock
  useEffect(() => {
    if (!isOpen) return;
    const clientNow = getAmoWindowClientStatus('EQUITY');
    setAmoStatus(clientNow);

    fetchAmoStatus('EQUITY')
      .then(res => {
        if (res) {
          setAmoStatus({
            isAmoOpen: res.is_amo_open,
            isWeekend: res.is_weekend,
            currentIstTime: res.current_ist_time,
            currentIstDate: res.current_ist_date,
            statusText: res.status_text,
            timingDescription: res.timing_description,
            segment: res.segment,
            windowStart: res.window_start,
            windowEnd: res.window_end
          });
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const spotIndexInfo = useMemo(() => getSpotIndexMapping(symbol), [symbol]);

  // Sync initial symbol
  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol.toUpperCase());
    } else if (!symbol) {
      setSymbol(TRADABLE_DEFAULT_SYMBOL);
    }
  }, [initialSymbol, isOpen]);

  // Sync initial transaction type
  useEffect(() => {
    if (initialTxType) {
      setTxType(initialTxType);
    }
  }, [initialTxType, isOpen]);

  // Sync initial price
  useEffect(() => {
    if (initialPrice && initialPrice > 0) {
      setPrice(initialPrice);
      setMarketPrice(initialPrice);
      setOrderType('LIMIT');
    }
  }, [initialPrice, isOpen]);

  // Sync initial quantity
  useEffect(() => {
    if (isOpen) {
      if (initialQuantity && initialQuantity > 0) {
        setQty(initialQuantity);
      } else {
        setQty(100);
      }
    }
  }, [initialQuantity, isOpen]);

  const connectedAccounts = useMemo(() => accounts.filter(a => a.status === 'connected'), [accounts]);

  // Sync initial target account or portfolio scope
  useEffect(() => {
    if (!isOpen) return;

    const target = initialAccount || (scope === 'individual' && selectedAccountId && selectedAccountId !== 'ALL' ? selectedAccountId : null);

    if (target) {
      const matched = connectedAccounts.find(a => 
        a.id === target || 
        a.account_id === target || 
        (a.userId && a.userId.toLowerCase() === target.toLowerCase()) ||
        (a.user_id && a.user_id.toLowerCase() === target.toLowerCase()) ||
        (a.label && a.label.toLowerCase() === target.toLowerCase())
      );
      setSelectedAccount(matched ? matched.id : target);
    } else {
      setSelectedAccount('ALL');
    }
  }, [initialAccount, isOpen, connectedAccounts, scope, selectedAccountId]);

  // Fetch live market quote whenever symbol changes
  useEffect(() => {
    if (!symbol || !isOpen) return;
    let isMounted = true;
    fetchQuotes([symbol])
      .then(quotes => {
        if (!isMounted) return;
        if (Array.isArray(quotes) && quotes.length > 0 && quotes[0].ltp) {
          const ltp = quotes[0].ltp;
          setMarketPrice(ltp);
          if (price === 0 || orderType === 'MARKET') {
            setPrice(ltp);
          }
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [symbol, isOpen]);

  const qtyError = useMemo(() => {
    if (qty <= 0) {
      return { 
        msg: 'Quantity must be at least 1 unit', 
        fix: { label: 'Set to 1', onApply: () => setQty(1) } 
      };
    }
    return null;
  }, [qty]);

  const activeAccounts = useMemo(() => {
    if (selectedAccount === 'ALL') return connectedAccounts;
    return connectedAccounts.filter(a => 
      a.id === selectedAccount ||
      a.account_id === selectedAccount ||
      (a.userId && a.userId.toLowerCase() === selectedAccount.toLowerCase()) ||
      (a.user_id && a.user_id.toLowerCase() === selectedAccount.toLowerCase()) ||
      (a.label && a.label.toLowerCase() === selectedAccount.toLowerCase())
    );
  }, [selectedAccount, connectedAccounts]);

  const effectivePrice = orderType === 'LIMIT' && price > 0 ? price : (marketPrice > 0 ? marketPrice : (initialPrice > 0 ? initialPrice : 1000));
  const estTotalValue = qty * effectivePrice;

  // Hamilton Pro-Rata Share Allocations (Zero Lost Shares Guarantee)
  const proRataAllocations: SplitResult[] = useMemo(() => {
    return calculateProRataSplit(qty, activeAccounts, effectivePrice);
  }, [qty, activeAccounts, effectivePrice]);

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  const handleSmoothClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 220);
  }, [isClosing, onClose]);

  // Global hotkeys: Escape to close, Cmd+Enter to dispatch
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSmoothClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        const form = document.getElementById('order-router-form') as HTMLFormElement;
        if (form) form.requestSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleSmoothClose]);

  if (!shouldRender) return null;

  const executeOrder = async () => {
    if (!symbol || !qty || qty <= 0) return;
    if (spotIndexInfo) {
      setStatusMsg(`${symbol} is a non-tradable spot index. Switch to its Future contract or ETF.`);
      return;
    }
    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      const resp = await placeOrder({
        symbol,
        quantity: qty,
        transactionType: txType,
        orderType,
        product,
        price: orderType === 'LIMIT' ? price : 0,
        accounts: selectedAccount === 'ALL' ? 'ALL' : [selectedAccount],
        variety: isAmo ? 'amo' : 'regular',
        is_amo: isAmo
      });
      const brokerResponses = Array.isArray(resp?.responses) ? resp.responses : [];
      const firstSuccess = brokerResponses.find((r: any) => r.status && r.status !== 'REJECTED');
      const allRejected = brokerResponses.length > 0 && brokerResponses.every((r: any) => r.status === 'REJECTED');
      if (allRejected) {
        const reason = brokerResponses.map((r: any) => r.message).filter(Boolean).join('; ') || 'All broker accounts rejected the order';
        setStatusMsg(`Order rejected: ${reason}`);
        setIsSubmitting(false);
        return;
      }
      setStatusMsg(isAmo ? `AMO order queued successfully for ${qty} ${symbol}.` : `Order dispatched successfully for ${qty} ${symbol}.`);
      setSuccessModalData({
        orderId: firstSuccess?.order_id || `ORD-${Date.now().toString().slice(-6)}`,
        symbol,
        quantity: qty,
        price: effectivePrice,
        transactionType: txType,
        product,
        accountsExecutedCount: brokerResponses.filter((r: any) => r.status !== 'REJECTED').length || activeAccounts.length,
        totalDeployedValue: estTotalValue
      });
      setTimeout(() => {
        setIsSubmitting(false);
      }, 400);
    } catch (err: any) {
      setStatusMsg(`Order failed: ${err?.message || 'Unable to reach execution gateway'}`);
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!symbol || !qty || qty <= 0) return;
    if (spotIndexInfo) {
      setStatusMsg(`${symbol} is a non-tradable spot index. Switch to its Future contract or ETF.`);
      return;
    }

    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';

    if (isAutoApprove) {
      executeOrder();
    } else {
      setPendingPreFlight({
        type: 'PLACE',
        symbol: symbol.toUpperCase(),
        exchange: 'NSE',
        side: txType,
        orderType,
        product,
        variety: isAmo ? 'amo' : 'regular',
        is_amo: isAmo,
        price: orderType === 'LIMIT' ? price : undefined,
        quantity: qty,
        estTotalValue,
        allocations: activeAccounts.map(a => {
          const alloc = proRataAllocations.find(p => p.accountId === a.id);
          return {
            accountId: a.id,
            label: a.label,
            broker: a.broker,
            qty: alloc ? alloc.qty : qty,
            weight: alloc ? alloc.weight : (1 / Math.max(1, activeAccounts.length)),
            estValue: alloc ? alloc.estValue : (estTotalValue / Math.max(1, activeAccounts.length))
          };
        })
      });
    }
  };

  const adjustQty = (delta: number) => {
    setQty(prev => Math.max(1, prev + delta));
  };

  const adjustPrice = (delta: number) => {
    setPrice(prev => Math.max(0.05, Math.round((prev + delta) * 100) / 100));
  };

  const drawerContent = (
    <div className={`drawer-overlay ${isClosing ? 'is-closing' : ''}`} onClick={handleSmoothClose}>
      <div 
        className="quick-trade-drawer" 
        onClick={e => e.stopPropagation()} 
        role="dialog" 
        aria-modal="true" 
        aria-labelledby="order-router-modal-title"
      >
        {/* iOS sheet drag affordance */}
        <div className="drawer-drag-handle-bar" onClick={handleSmoothClose} role="button" tabIndex={0} aria-label="Dismiss order router" title="Tap to dismiss">
          <span className="drawer-drag-pill" />
        </div>

        {/* Modal Header */}
        <div className="drawer-header">
          <div className="drawer-header-left">
            <div className="drawer-header-icon" aria-hidden="true">
              <Zap size={18} />
            </div>
            <div>
              <h2 id="order-router-modal-title" className="drawer-header-title">Order router</h2>
              <span className="drawer-header-sub">Multi-vault pro-rata execution engine</span>
            </div>
          </div>

          <div className="drawer-header-quote-pill mono">
            <span className="quote-symbol">{symbol || 'SELECT TICKER'}</span>
            <span className="quote-price">{formatCurrency(effectivePrice)}</span>
            <span className="quote-est">Est: {formatCurrency(estTotalValue)}</span>
          </div>

          <button 
            type="button" 
            className="drawer-close-btn" 
            onClick={handleSmoothClose} 
            title="Close order router (Esc)" 
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div style={{ margin: '16px 24px 0', padding: '10px 14px', borderRadius: '8px', background: 'var(--otr-buy-subtle)', border: '1px solid var(--otr-buy-bg)', color: 'var(--otr-buy-text)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={15} />
            <span>{statusMsg}</span>
          </div>
        )}

        <form id="order-router-form" onSubmit={handleSubmit} className="drawer-body">
          {/* Left Column: Order Parameters */}
          <div className="drawer-col-left">
            {/* BUY / SELL Switch */}
            <div className="tx-toggle-group" role="group" aria-label="Transaction side">
              <button
                type="button"
                className={`tx-btn buy ${txType === 'BUY' ? 'active' : ''}`}
                onClick={() => setTxType('BUY')}
                aria-pressed={txType === 'BUY'}
              >
                <ArrowUpRight size={15} />
                <span>Buy</span>
              </button>
              <button
                type="button"
                className={`tx-btn sell ${txType === 'SELL' ? 'active' : ''}`}
                onClick={() => setTxType('SELL')}
                aria-pressed={txType === 'SELL'}
              >
                <ArrowDownRight size={15} />
                <span>Sell</span>
              </button>
            </div>

            {/* Product Type (CNC vs MIS) */}
            <div className="form-field">
              <label className="field-label" htmlFor="order-product-type">Product type</label>
              <div className="segmented-btn-group" id="order-product-type" role="radiogroup">
                <button
                  type="button"
                  className={`seg-btn ${product === 'CNC' ? 'active' : ''}`}
                  onClick={() => setProduct('CNC')}
                  role="radio"
                  aria-checked={product === 'CNC'}
                >
                  CNC (Delivery)
                </button>
                <button
                  type="button"
                  className={`seg-btn ${product === 'MIS' ? 'active' : ''}`}
                  onClick={() => setProduct('MIS')}
                  role="radio"
                  aria-checked={product === 'MIS'}
                >
                  MIS (Intraday)
                </button>
              </div>
            </div>

            {product === 'MIS' && (
              <div className="intraday-advisory-pill">
                <Clock size={13} style={{ flexShrink: 0 }} />
                <span>Intraday positions auto square-off at 3:15 PM IST.</span>
              </div>
            )}

            {/* Stock Symbol Selection */}
            <div className="form-field">
              <label className="field-label" htmlFor="order-ticker-autocomplete">Stock symbol (NSE)</label>
              <TickerAutocomplete
                id="order-ticker-autocomplete"
                value={symbol}
                onChange={val => setSymbol(val.toUpperCase())}
                onSelect={sym => {
                  setSymbol(sym.toUpperCase());
                }}
                placeholder="Search symbol e.g. RELIANCE, TCS"
                size="normal"
              />
              <div className="quick-ticker-chips" aria-label="Popular symbols">
                {POPULAR_TICKERS.map(t => (
                  <button
                    key={t}
                    type="button"
                    className={`ticker-chip-btn ${symbol === t ? 'active' : ''}`}
                    onClick={() => setSymbol(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {spotIndexInfo && (
                <div className="non-tradable-index-banner" role="alert" style={{ marginTop: '10px' }}>
                  <div className="ntib-top">
                    <div className="ntib-icon-wrap">
                      <AlertTriangle size={15} color="#ffab00" />
                    </div>
                    <div className="ntib-content">
                      <div className="ntib-title">
                        <strong>{spotIndexInfo.name}</strong> is a non-tradable spot index
                      </div>
                      <div className="ntib-desc">
                        Direct cash delivery orders cannot be executed on spot indices. Select a tradable derivative or cash ETF:
                      </div>
                    </div>
                  </div>
                  <div className="ntib-actions">
                    <button
                      type="button"
                      className="ntib-switch-btn future"
                      onClick={() => {
                        setSymbol(spotIndexInfo.future);
                        setQty(spotIndexInfo.lotSize);
                      }}
                    >
                      <Zap size={13} />
                      <span>Switch to <strong>{spotIndexInfo.future}</strong> (Futures · Lot {spotIndexInfo.lotSize})</span>
                    </button>
                    {spotIndexInfo.etf && (
                      <button
                        type="button"
                        className="ntib-switch-btn etf"
                        onClick={() => {
                          setSymbol(spotIndexInfo.etf!);
                          setQty(10);
                        }}
                      >
                        <Layers size={13} />
                        <span>Switch to <strong>{spotIndexInfo.etf}</strong> (Cash ETF · CNC)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Total Quantity Controls */}
            <div className="form-field">
              <label className="field-label" htmlFor="order-qty-input">Total quantity</label>
              <div className="qty-input-row">
                <button
                  type="button"
                  className="qty-stepper-btn"
                  onClick={() => adjustQty(-10)}
                  disabled={qty <= 1}
                  title="Decrease 10 shares"
                  aria-label="Decrease quantity by 10"
                >
                  <Minus size={14} />
                </button>
                <input
                  id="order-qty-input"
                  type="number"
                  min="1"
                  step="1"
                  className="qty-numeric-input mono"
                  value={qty}
                  onChange={e => setQty(Math.max(1, parseInt(e.target.value) || 0))}
                  required
                />
                <button
                  type="button"
                  className="qty-stepper-btn"
                  onClick={() => adjustQty(10)}
                  title="Increase 10 shares"
                  aria-label="Increase quantity by 10"
                >
                  <Plus size={14} />
                </button>
              </div>

              <div className="qty-presets-row" aria-label="Quantity presets">
                {[10, 50, 100, 250, 500].map(val => (
                  <button
                    key={val}
                    type="button"
                    className={`qty-preset-btn ${qty === val ? 'active' : ''}`}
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
              <label className="field-label" htmlFor="order-execution-type">Order type</label>
              <div className="segmented-btn-group" id="order-execution-type" role="radiogroup">
                <button
                  type="button"
                  className={`seg-btn ${orderType === 'MARKET' ? 'active' : ''}`}
                  onClick={() => setOrderType('MARKET')}
                  role="radio"
                  aria-checked={orderType === 'MARKET'}
                >
                  Market
                </button>
                <button
                  type="button"
                  className={`seg-btn ${orderType === 'LIMIT' ? 'active' : ''}`}
                  onClick={() => setOrderType('LIMIT')}
                  role="radio"
                  aria-checked={orderType === 'LIMIT'}
                >
                  Limit
                </button>
              </div>
            </div>

            {/* Limit Price */}
            {orderType === 'LIMIT' && (
              <div className="form-field">
                <label className="field-label" htmlFor="order-limit-price">Limit price (₹)</label>
                <div className="qty-input-row">
                  <button
                    type="button"
                    className="qty-stepper-btn"
                    onClick={() => adjustPrice(-0.05)}
                    title="Decrease price by ₹0.05"
                    aria-label="Decrease price by 5 paise"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    id="order-limit-price"
                    type="number"
                    step="0.05"
                    min="0.05"
                    className="qty-numeric-input mono"
                    value={price}
                    onChange={e => setPrice(Number(e.target.value))}
                    required
                  />
                  <button
                    type="button"
                    className="qty-stepper-btn"
                    onClick={() => adjustPrice(0.05)}
                    title="Increase price by ₹0.05"
                    aria-label="Increase price by 5 paise"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* Execution Window / AMO Toggle */}
            <div className="form-field">
              <div className="amo-field-header">
                <label className="field-label" htmlFor="order-execution-window" style={{ marginBottom: 0 }}>
                  Execution window
                </label>
                <div className={`amo-status-badge ${amoStatus.isAmoOpen ? 'open' : 'closed'}`} title={amoStatus.timingDescription}>
                  <span className="amo-pulse-dot" />
                  <span className="amo-badge-text">
                    {amoStatus.isAmoOpen ? (amoStatus.isWeekend ? 'Weekend AMO' : 'AMO Active') : 'Live Market'}
                  </span>
                </div>
              </div>
              <div className="segmented-btn-group" id="order-execution-window" role="radiogroup">
                <button
                  type="button"
                  className={`seg-btn ${!isAmo ? 'active' : ''}`}
                  onClick={() => setIsAmo(false)}
                  role="radio"
                  aria-checked={!isAmo}
                >
                  Regular
                </button>
                <button
                  type="button"
                  className={`seg-btn amo-toggle-btn ${isAmo ? 'active' : ''}`}
                  onClick={() => setIsAmo(true)}
                  role="radio"
                  aria-checked={isAmo}
                >
                  AMO (After Market)
                </button>
              </div>
              {isAmo && (
                <div className="amo-timing-banner">
                  <Clock size={13} style={{ flexShrink: 0 }} />
                  <span>{amoStatus.timingDescription}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Multi-Account Split & Execution */}
          <div className="drawer-col-right">
            {/* Target Vaults Selection */}
            <div className="form-field">
              <label className="field-label" htmlFor="order-target-vaults">Target vaults</label>
              <select
                id="order-target-vaults"
                value={selectedAccount}
                onChange={e => setSelectedAccount(e.target.value)}
                className="mono seg-btn"
                style={{ textAlign: 'left', minHeight: '40px', width: '100%' }}
              >
                <option value="ALL">All Connected Vaults ({connectedAccounts.length})</option>
                {connectedAccounts.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label} ({acc.broker.toUpperCase()} - {acc.userId}) [{(acc.allocationWeight * 100).toFixed(0)}%]
                  </option>
                ))}
              </select>
            </div>

            {/* Hamilton Pro-Rata Split Ledger Card */}
            <div className="split-preview-card">
              <div className="split-card-header">
                <div className="split-card-title">
                  <Layers size={14} color="var(--otr-amber-text)" />
                  <span>Hamilton pro-rata split</span>
                </div>
                <span className="split-shares-badge mono">
                  {proRataAllocations.reduce((sum, a) => sum + a.qty, 0)} / {qty} Shares
                </span>
              </div>

              {activeAccounts.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--otr-text-muted)', padding: '12px 0' }}>
                  No connected accounts active.
                </div>
              ) : (
                <table className="split-table" aria-label="Hamilton split table">
                  <thead>
                    <tr>
                      <th scope="col">Vault</th>
                      <th scope="col" style={{ textAlign: 'center' }}>Weight</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Shares</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Est Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proRataAllocations.map(alloc => {
                      const acct = accounts.find(a => a.id === alloc.accountId || a.account_id === alloc.accountId);
                      return (
                      <tr key={alloc.accountId}>
                        <td>
                          <div className="split-vault-cell">
                            <AccountAvatar account={acct} label={alloc.label} broker={alloc.broker} size={18} />
                            <BrokerLogo broker={alloc.broker} size="xs" />
                            <span className="split-vault-name">{alloc.label}</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="split-weight-chip mono">
                            {(alloc.weight * 100).toFixed(0)}%
                          </span>
                        </td>
                        <td className="split-qty-cell mono">
                          {alloc.qty}
                        </td>
                        <td className="split-val-cell mono">
                          {formatCurrency(alloc.estValue)}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Telemetry Summary Banner */}
            <div className="drawer-telemetry-banner">
              <div className="dtb-item">
                <span className="dtb-label">Capital required</span>
                <span className="dtb-val mono">{formatCurrency(estTotalValue)}</span>
              </div>
              <div className="dtb-item">
                <span className="dtb-label">Target vaults</span>
                <span className="dtb-val mono">{activeAccounts.length} Connected</span>
              </div>
              <div className="dtb-item">
                <span className="dtb-label">Route</span>
                <span className={`dtb-badge ${txType.toLowerCase()}`}>
                  {txType} · {product} {isAmo ? '· AMO' : ''}
                </span>
              </div>
            </div>
          </div>
        </form>

        {/* Modal Sticky Footer */}
        <div className="drawer-footer">
          <div className="drawer-footer-hint">
            <span>Press</span>
            <kbd className="drawer-kbd-pill mono">⌘ + Enter</kbd>
            <span>to dispatch,</span>
            <kbd className="drawer-kbd-pill mono">Esc</kbd>
            <span>to close</span>
          </div>

          <div className="drawer-actions-row">
            <button
              type="button"
              className="drawer-cancel-btn"
              onClick={handleSmoothClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="order-router-form"
              className={`full-exec-btn ${txType === 'BUY' ? 'btn-buy' : 'btn-sell'}`}
              disabled={isSubmitting || activeAccounts.length === 0 || Boolean(spotIndexInfo)}
            >
              {isSubmitting ? (
                <span>Dispatching orders…</span>
              ) : spotIndexInfo ? (
                <span>Non-Tradable Index · Switch to Future/ETF</span>
              ) : isAmo ? (
                <span>Queue AMO {txType.toLowerCase()} order ({qty} {symbol})</span>
              ) : (
                <span>Dispatch {txType.toLowerCase()} order ({qty} {symbol})</span>
              )}
            </button>
          </div>
        </div>

        {/* Pre-Flight Order & Instruction Verification Modal */}
        <OrderPreFlightModal
          isOpen={!!pendingPreFlight}
          instruction={pendingPreFlight}
          isSubmitting={isSubmitting}
          onConfirm={() => {
            setPendingPreFlight(null);
            executeOrder();
          }}
          onCancel={() => setPendingPreFlight(null)}
        />

        {/* Celebratory Success State Modal */}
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
              navigate('/trading/audit_log');
            }}
            onSetGTT={() => {
              const sym = successModalData.symbol;
              setSuccessModalData(null);
              onClose();
              navigate(`/trading/gtt?symbol=${encodeURIComponent(sym)}`);
            }}
            onViewTrajectory={() => {
              setSuccessModalData(null);
              onClose();
              navigate('/portfolio/analyzer');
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
