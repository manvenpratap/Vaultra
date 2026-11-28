import React, { useState, useEffect } from 'react';
import { 
  X, Zap, CheckCircle2, AlertTriangle, ArrowRightLeft, 
  ShieldCheck, Loader2
} from 'lucide-react';
import { 
  PairAnalysisDetail, 
  executePairBasket, 
  PairBasketExecutePayload,
  PairBasketExecuteResponse 
} from '../../utils/api';
import { useAccounts } from '../../hooks/useAccounts';
import { formatCurrency } from '../../utils/formatters';
import './PairBasketModal.css';

interface PairBasketModalProps {
  pair: PairAnalysisDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onExecuted?: (response: PairBasketExecuteResponse) => void;
}

export const PairBasketModal: React.FC<PairBasketModalProps> = ({
  pair,
  isOpen,
  onClose,
  onExecuted
}) => {
  const { accounts } = useAccounts();
  const [product, setProduct] = useState<'NRML' | 'MIS' | 'CNC'>('NRML');
  const [targetAccount, setTargetAccount] = useState<string>('ALL');
  const [contractsMultiplier, setContractsMultiplier] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [executionResult, setExecutionResult] = useState<PairBasketExecuteResponse | null>(null);

  useEffect(() => {
    if (isOpen) {
      setExecutionResult(null);
      setErrorMsg(null);
      setContractsMultiplier(1);
    }
  }, [isOpen, pair]);

  if (!isOpen || !pair) return null;

  // Determine Leg directions based on signal
  const isLongSpread = pair.signal === 'LONG_SPREAD' || pair.current_zscore <= -1.5;
  const actionA: 'BUY' | 'SELL' = isLongSpread ? 'BUY' : 'SELL';
  const actionB: 'BUY' | 'SELL' = isLongSpread ? 'SELL' : 'BUY';

  const qtyA = (pair.lot_a || 1) * (pair.optimal_contracts_a || 1) * contractsMultiplier;
  const qtyB = (pair.lot_b || 1) * (pair.optimal_contracts_b || 1) * contractsMultiplier;

  const estTurnoverA = qtyA * pair.price_a;
  const estTurnoverB = qtyB * pair.price_b;
  const estGrossTurnover = estTurnoverA + estTurnoverB;

  const handleExecute = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const payload: PairBasketExecutePayload = {
        pair_id: pair.pair_id,
        symbol_a: pair.stock_a,
        symbol_b: pair.stock_b,
        action_a: actionA,
        action_b: actionB,
        qty_a: qtyA,
        qty_b: qtyB,
        product,
        order_type: 'MARKET',
        accounts: targetAccount === 'ALL' ? 'ALL' : [targetAccount],
        autoslice: targetAccount === 'ALL'
      };

      const resp = await executePairBasket(payload);
      setExecutionResult(resp);
      if (onExecuted) {
        onExecuted(resp);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Execution of dual-leg pair basket failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div role="presentation" className="pair-basket-modal-backdrop" onClick={onClose}>
      <div role="presentation" className="pair-basket-modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="pair-basket-header">
          <div className="pair-basket-header-left">
            <div className="pair-basket-badge">
              <ArrowRightLeft size={14} className="text-cyan" />
              <span>STATISTICAL ARBITRAGE BASKET</span>
            </div>
            <h2>
              {pair.symbol_a} / {pair.symbol_b}
              <span className="pair-basket-sector">{pair.sector}</span>
            </h2>
          </div>
          <button type="button" className="pair-basket-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Spread Statistical Metrics Banner */}
        <div className="pair-basket-stat-bar">
          <div className="stat-bar-item">
            <span className="stat-bar-label">Current Spread Z</span>
            <span className={`stat-bar-val font-mono ${
              Math.abs(pair.current_zscore) >= 3.5 ? 'text-rose' :
              Math.abs(pair.current_zscore) >= 2.0 ? 'text-emerald' : 'text-cyan'
            }`}>
              {pair.current_zscore >= 0 ? `+${pair.current_zscore.toFixed(2)}` : pair.current_zscore.toFixed(2)}σ
            </span>
          </div>
          <div className="stat-bar-item">
            <span className="stat-bar-label">Hedge Ratio (β)</span>
            <span className="stat-bar-val font-mono text-cyan">{pair.hedge_ratio_beta.toFixed(3)}</span>
          </div>
          <div className="stat-bar-item">
            <span className="stat-bar-label">Half-Life (τ)</span>
            <span className="stat-bar-val font-mono text-amber">{pair.half_life_days.toFixed(1)} Days</span>
          </div>
          <div className="stat-bar-item">
            <span className="stat-bar-label">Co-Integration</span>
            <span className="stat-bar-val font-mono text-emerald">p = {pair.eg_pvalue.toFixed(3)}</span>
          </div>
        </div>

        {executionResult ? (
          /* Execution Success Confirmation */
          <div className="pair-basket-success-state">
            <div className="success-icon-wrap">
              <CheckCircle2 size={36} className="text-emerald" />
            </div>
            <h3>Pair Basket Dispatched Successfully</h3>
            <p className="success-desc">
              Both legs were transmitted atomically to connected broker terminals.
            </p>

            <div className="execution-legs-summary">
              {executionResult.legs.map((leg) => (
                <div key={leg.leg} className="execution-leg-card">
                  <div className="leg-card-header">
                    <span className={`leg-action-badge ${leg.action.toLowerCase()}`}>
                      {leg.action}
                    </span>
                    <span className="leg-symbol-name font-mono">{leg.symbol}</span>
                    <span className="leg-qty font-mono">{leg.quantity} Qty</span>
                  </div>
                  <div className="leg-orders-list">
                    {leg.orders.map((o: any, idx: number) => (
                      <div key={o.order_id || idx} className="leg-order-item font-mono">
                        <span>Order #{o.order_id || `MT-${idx + 1}`}</span>
                        <span className="text-muted">Account: {o.account_id || targetAccount}</span>
                        <span className="text-emerald">DISPATCHED</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="pair-basket-modal-actions">
              <button 
                type="button" 
                className="pair-basket-btn primary"
                onClick={onClose}
              >
                Close &amp; Monitor Positions
              </button>
            </div>
          </div>
        ) : (
          /* Execution Form */
          <div className="pair-basket-body">
            {errorMsg && (
              <div className="pair-basket-error-banner">
                <AlertTriangle size={16} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Dual-Leg Staging Cards */}
            <div className="dual-legs-grid">
              {/* Leg A */}
              <div className="leg-staging-card">
                <div className="leg-header">
                  <span className="leg-title">LEG A ({pair.stock_a.replace('.NS', '')})</span>
                  <span className={`leg-action-pill ${actionA.toLowerCase()}`}>
                    {actionA}
                  </span>
                </div>
                <div className="leg-symbol-display">
                  <span className="leg-main-sym font-mono">{pair.stock_a.replace('.NS', '')}</span>
                  <span className="leg-ltp font-mono">LTP {formatCurrency(pair.price_a)}</span>
                </div>
                <div className="leg-details-row font-mono">
                  <div>
                    <span className="sub-label">Lot Size</span>
                    <span>{pair.lot_a} Qty</span>
                  </div>
                  <div>
                    <span className="sub-label">Contracts</span>
                    <span>{pair.optimal_contracts_a * contractsMultiplier}x</span>
                  </div>
                  <div>
                    <span className="sub-label">Total Qty</span>
                    <span className="text-cyan font-bold">{qtyA}</span>
                  </div>
                </div>
                <div className="leg-turnover-tag">
                  Est. Turnover: {formatCurrency(estTurnoverA)}
                </div>
              </div>

              {/* Spread Direction Indicator */}
              <div className="legs-connector">
                <div className="connector-circle">
                  <ArrowRightLeft size={16} />
                </div>
                <span className="connector-text font-mono">
                  β = {pair.hedge_ratio_beta.toFixed(2)}
                </span>
              </div>

              {/* Leg B */}
              <div className="leg-staging-card">
                <div className="leg-header">
                  <span className="leg-title">LEG B ({pair.stock_b.replace('.NS', '')})</span>
                  <span className={`leg-action-pill ${actionB.toLowerCase()}`}>
                    {actionB}
                  </span>
                </div>
                <div className="leg-symbol-display">
                  <span className="leg-main-sym font-mono">{pair.stock_b.replace('.NS', '')}</span>
                  <span className="leg-ltp font-mono">LTP {formatCurrency(pair.price_b)}</span>
                </div>
                <div className="leg-details-row font-mono">
                  <div>
                    <span className="sub-label">Lot Size</span>
                    <span>{pair.lot_b} Qty</span>
                  </div>
                  <div>
                    <span className="sub-label">Contracts</span>
                    <span>{pair.optimal_contracts_b * contractsMultiplier}x</span>
                  </div>
                  <div>
                    <span className="sub-label">Total Qty</span>
                    <span className="text-cyan font-bold">{qtyB}</span>
                  </div>
                </div>
                <div className="leg-turnover-tag">
                  Est. Turnover: {formatCurrency(estTurnoverB)}
                </div>
              </div>
            </div>

            {/* Execution Controls Strip */}
            <div className="pair-basket-controls">
              <div className="control-group">
                <label>Basket Multiplier</label>
                <div className="multiplier-stepper">
                  <button 
                    type="button" 
                    onClick={() => setContractsMultiplier(Math.max(1, contractsMultiplier - 1))}
                    disabled={contractsMultiplier <= 1}
                  >
                    -
                  </button>
                  <span className="font-mono">{contractsMultiplier}x</span>
                  <button 
                    type="button" 
                    onClick={() => setContractsMultiplier(contractsMultiplier + 1)}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="control-group">
                <label>Product Type</label>
                <div className="product-segment">
                  <button
                    type="button"
                    className={product === 'NRML' ? 'active' : ''}
                    onClick={() => setProduct('NRML')}
                    title="Normal F&O Margin with Exchange Hedge Benefits"
                  >
                    NRML (F&amp;O)
                  </button>
                  <button
                    type="button"
                    className={product === 'MIS' ? 'active' : ''}
                    onClick={() => setProduct('MIS')}
                    title="Intraday Square-off"
                  >
                    MIS
                  </button>
                  <button
                    type="button"
                    className={product === 'CNC' ? 'active' : ''}
                    onClick={() => setProduct('CNC')}
                    title="Cash Delivery Equities"
                  >
                    CNC (Cash)
                  </button>
                </div>
              </div>

              <div className="control-group">
                <label>Target Vault</label>
                <select
                  value={targetAccount}
                  onChange={(e) => setTargetAccount(e.target.value)}
                  className="vault-select"
                >
                  <option value="ALL">🌐 All Family Vaults (Pro-Rata)</option>
                  {accounts.map((acc) => {
                    const accId = acc.account_id || acc.id;
                    return (
                      <option key={accId} value={accId}>
                        {acc.label || accId} ({acc.broker.toUpperCase()})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Statutory Margin Benefit Notice */}
            <div className="pair-basket-notice">
              <ShieldCheck size={16} className="text-emerald shrink-0" />
              <div className="notice-content">
                <strong>NSE Exchange Hedge Recognition:</strong>
                <span>
                  Simultaneous long/short positions across cointegrated underlyings enjoy up to 70% SPAN margin relief compared to naked positions. Estimated gross turnover: {formatCurrency(estGrossTurnover)}.
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pair-basket-modal-actions">
              <button 
                type="button" 
                className="pair-basket-btn secondary"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="pair-basket-btn primary"
                onClick={handleExecute}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Transmitting Dual Legs...</span>
                  </>
                ) : (
                  <>
                    <Zap size={16} />
                    <span>Execute 2-Leg Pair Basket</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
