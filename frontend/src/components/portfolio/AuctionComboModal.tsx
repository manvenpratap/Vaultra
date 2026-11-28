import React, { useState, useEffect, useMemo } from 'react';
import { X, Zap, CheckCircle2, ArrowRight, AlertTriangle, Gavel } from 'lucide-react';
import {
  AuctionOpportunity,
  AuctionCombinationExecutePayload,
  AuctionCombinationExecuteResponse,
  executeAuctionCombination
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './AuctionComboModal.css';

interface AuctionComboModalProps {
  opportunity: AuctionOpportunity | null;
  isOpen: boolean;
  onClose: () => void;
  onExecuted?: (res: AuctionCombinationExecuteResponse) => void;
}

export const AuctionComboModal: React.FC<AuctionComboModalProps> = ({
  opportunity,
  isOpen,
  onClose,
  onExecuted
}) => {
  const [qty, setQty] = useState<number>(10);
  const [reinstatementMode, setReinstatementMode] = useState<'IMMEDIATE_PARALLEL' | 'LIMIT_PROTECTED'>('IMMEDIATE_PARALLEL');
  const [sellVault, setSellVault] = useState<string>('zerodha');
  const [buyVault, setBuyVault] = useState<string>('zerodha');
  const [dryRun, setDryRun] = useState<boolean>(true);
  const [executing, setExecuting] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<AuctionCombinationExecuteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize form whenever opportunity changes
  useEffect(() => {
    if (opportunity) {
      const initialQty = opportunity.eligible_qty > 0 ? opportunity.eligible_qty : (opportunity.combination_order?.recommended_qty || 10);
      setQty(initialQty);
      
      const vaultKeys = Object.keys(opportunity.vault_distribution || {});
      const defaultVault = vaultKeys.length > 0 ? vaultKeys[0] : (opportunity.account_id || 'zerodha');
      setSellVault(defaultVault);
      setBuyVault(defaultVault);
      setReinstatementMode('IMMEDIATE_PARALLEL');
      setDryRun(true);
      setExecutionResult(null);
      setError(null);
    }
  }, [opportunity]);

  const marketLtp = opportunity?.market_ltp || 0;
  const estAuctionPrice = opportunity?.est_auction_price || 0;
  const isHeld = opportunity?.is_held_in_demat || false;
  const eligibleQty = opportunity?.eligible_qty || 0;

  // Real-time roundtrip statutory calculation matching DalalStreetChargesEngine
  const calculations = useMemo(() => {
    const safeQty = Math.max(1, qty || 1);
    const buyTurnover = safeQty * marketLtp;
    const sellTurnover = safeQty * estAuctionPrice;
    const totalTurnover = buyTurnover + sellTurnover;
    const grossProfit = (estAuctionPrice - marketLtp) * safeQty;
    const grossYieldPct = marketLtp > 0 ? ((estAuctionPrice - marketLtp) / marketLtp) * 100 : 0;

    // Delivery brokerage (₹0 for Zerodha/AngelOne, ₹20 max for Upstox)
    const isUpstox = sellVault.toLowerCase().includes('upstox');
    const brokerage = isUpstox ? 40.0 : 0.0;

    // STT delivery buy 0.1% + sell 0.1%
    const stt = Math.round(buyTurnover * 0.001) + Math.round(sellTurnover * 0.001);
    // Stamp duty buy side 0.015%
    const stampDuty = Number((buyTurnover * 0.00015).toFixed(2));
    // Exchange turnover 0.00297%
    const exchangeCharges = Number((totalTurnover * 0.0000297).toFixed(2));
    // SEBI fee ₹10/crore
    const sebiCharges = Number((totalTurnover * 0.000001).toFixed(2));
    // DP charges ₹13.50 + 18% GST = ~₹15.93 per scrip
    const dpCharges = 15.93;
    // GST 18% on financial services
    const gst = Number(((brokerage + exchangeCharges + sebiCharges) * 0.18).toFixed(2));

    const totalCharges = Number((brokerage + stt + stampDuty + exchangeCharges + sebiCharges + dpCharges + gst).toFixed(2));
    const netProfit = Number((grossProfit - totalCharges).toFixed(2));
    const netYieldPct = buyTurnover > 0 ? Number(((netProfit / buyTurnover) * 100).toFixed(2)) : 0;
    const chargesPerShare = safeQty > 0 ? totalCharges / safeQty : 0;
    const breakevenPrice = Number((estAuctionPrice - chargesPerShare).toFixed(2));
    const safetyBuffer = Number((breakevenPrice - marketLtp).toFixed(2));

    return {
      buyTurnover,
      sellTurnover,
      totalTurnover,
      grossProfit,
      grossYieldPct,
      brokerage,
      stt,
      stampDuty,
      exchangeCharges,
      sebiCharges,
      dpCharges,
      gst,
      totalCharges,
      netProfit,
      netYieldPct,
      breakevenPrice,
      safetyBuffer
    };
  }, [qty, marketLtp, estAuctionPrice, sellVault]);

  if (!isOpen || !opportunity) return null;

  const handleExecute = async () => {
    setExecuting(true);
    setError(null);
    try {
      const payload: AuctionCombinationExecutePayload = {
        symbol: opportunity.symbol,
        qty: qty,
        auction_type: opportunity.type === 'BUYBACK_TENDER' ? 'BUYBACK_TENDER' : 'AUCTION',
        auction_number: opportunity.auction_number,
        est_auction_price: estAuctionPrice,
        market_ltp: marketLtp,
        sell_vault: sellVault,
        buy_vault: buyVault,
        reinstatement_mode: reinstatementMode,
        dry_run: dryRun
      };

      const res = await executeAuctionCombination(payload);
      setExecutionResult(res);
      if (onExecuted) onExecuted(res);
    } catch (err: any) {
      console.error('Auction combination order execution failed:', err);
      setError(err?.message || 'Failed to dispatch combination order');
    } finally {
      setExecuting(false);
    }
  };

  const vaultKeys = Object.keys(opportunity.vault_distribution || {});

  return (
    <div role="presentation" className="acm-overlay" onClick={onClose}>
      <div role="presentation" className="acm-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="acm-header">
          <div className="acm-header-left">
            <div className="acm-icon-box">
              <Gavel size={18} color="var(--accent-amber, #f59e0b)" />
            </div>
            <div>
              <h3 className="acm-title">
                {opportunity.symbol} · {opportunity.type === 'BUYBACK_TENDER' ? 'Corporate Buyback Tender' : 'Exchange Short-Delivery Auction'}
              </h3>
              <div className="acm-subtitle">
                Dual-Leg Combination Order · Net Arbitrage with Synchronized Re-instatement
              </div>
            </div>
          </div>
          <button type="button" className="acm-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="acm-body">
          {executionResult ? (
            <div className="acm-success-card">
              <div className="acm-success-icon">
                <CheckCircle2 size={32} />
              </div>
              <h4 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Combination Order {executionResult.status === 'SIMULATED' ? 'Simulated Successfully' : 'Dispatched to Market'}
              </h4>
              <p className="mono" style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                Combo ID: {executionResult.combination_id}
              </p>
              <div style={{ width: '100%', margin: '12px 0', padding: '12px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Status:</span>
                  <span className="mono bold" style={{ color: 'var(--profit-green)' }}>{executionResult.message}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Re-instatement Mode:</span>
                  <span className="mono">{executionResult.reinstatement_mode}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Locked Net Arbitrage:</span>
                  <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                    +{formatCurrency(executionResult.arbitrage_summary?.net_profit_inr ?? calculations.netProfit)}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="acm-preset-btn"
                  style={{ padding: '8px 16px', fontSize: '12px' }}
                  onClick={() => setExecutionResult(null)}
                >
                  Adjust Parameters
                </button>
                <button
                  type="button"
                  className="acm-submit-btn"
                  onClick={onClose}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Parallel Execution Diagram */}
              <div className="acm-legs-grid">
                {/* Leg 1: Exit into Auction */}
                <div className="acm-leg-card sell-leg">
                  <div className="acm-leg-label" style={{ color: 'var(--accent-amber)' }}>
                    <span>LEG 1: TENDER EXIT (CNC SELL)</span>
                    <span className="mono" style={{ fontSize: '10px', opacity: 0.8 }}>LIMIT</span>
                  </div>
                  <div className="acm-leg-price mono">
                    {formatCurrency(estAuctionPrice)}
                  </div>
                  <div className="acm-leg-sub">
                    Tender into {opportunity.type === 'BUYBACK_TENDER' ? 'Buyback' : 'Auction'}
                  </div>
                  <div className="acm-leg-sub mono" style={{ color: 'var(--accent-amber)', fontSize: '10px' }}>
                    {opportunity.auction_number || `AUC-${opportunity.symbol}`}
                  </div>
                </div>

                {/* Synced Connector */}
                <div className="acm-connector">
                  <ArrowRight size={18} />
                  <span className="acm-connector-badge mono">SYNCED</span>
                </div>

                {/* Leg 2: Re-instate in Cash */}
                <div className="acm-leg-card buy-leg">
                  <div className="acm-leg-label" style={{ color: 'var(--profit-green)' }}>
                    <span>LEG 2: RE-INSTATE (CNC BUY)</span>
                    <span className="mono" style={{ fontSize: '10px', opacity: 0.8 }}>
                      {reinstatementMode === 'LIMIT_PROTECTED' ? 'LIMIT' : 'MARKET'}
                    </span>
                  </div>
                  <div className="acm-leg-price mono">
                    {formatCurrency(marketLtp)}
                  </div>
                  <div className="acm-leg-sub">
                    Instant cash delivery buy
                  </div>
                  <div className="acm-leg-sub mono" style={{ color: 'var(--profit-green)', fontSize: '10px' }}>
                    Zero delta drift exposure
                  </div>
                </div>
              </div>

              {/* Configuration Inputs */}
              <div className="acm-config-row">
                {/* Quantity */}
                <div className="acm-input-group">
                  <label className="acm-input-label">Tender Quantity (Shares)</label>
                  <input
                    type="number"
                    min="1"
                    max={isHeld ? eligibleQty : 10000}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="acm-number-input mono"
                  />
                  {isHeld && eligibleQty > 0 && (
                    <div className="acm-quick-presets">
                      <button
                        type="button"
                        className="acm-preset-btn"
                        onClick={() => setQty(Math.max(1, Math.floor(eligibleQty * 0.25)))}
                      >
                        25%
                      </button>
                      <button
                        type="button"
                        className="acm-preset-btn"
                        onClick={() => setQty(Math.max(1, Math.floor(eligibleQty * 0.5)))}
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        className="acm-preset-btn"
                        onClick={() => setQty(eligibleQty)}
                      >
                        100% ({eligibleQty} Held)
                      </button>
                    </div>
                  )}
                </div>

                {/* Reinstatement Strategy */}
                <div className="acm-input-group">
                  <label className="acm-input-label">Re-instatement Mode</label>
                  <select
                    className="acm-select mono"
                    value={reinstatementMode}
                    onChange={(e: any) => setReinstatementMode(e.target.value)}
                  >
                    <option value="IMMEDIATE_PARALLEL">Immediate Market Buy (Zero Drift)</option>
                    <option value="LIMIT_PROTECTED">Limit at LTP (Strict Price Protection)</option>
                  </select>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Leg 2 fires synchronously with Leg 1 to preserve long inventory.
                  </div>
                </div>
              </div>

              {/* Vault Selection Row */}
              <div className="acm-config-row">
                <div className="acm-input-group">
                  <label className="acm-input-label">Sell Vault (Demat Exit)</label>
                  <select
                    className="acm-select mono"
                    value={sellVault}
                    onChange={(e) => setSellVault(e.target.value)}
                  >
                    {vaultKeys.length > 0 ? (
                      vaultKeys.map((v) => (
                        <option key={v} value={v}>
                          {v.toUpperCase()} ({opportunity.vault_distribution[v]?.qty ?? 0} shares)
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="zerodha">ZERODHA VAULT</option>
                        <option value="upstox">UPSTOX VAULT</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="acm-input-group">
                  <label className="acm-input-label">Buy Vault (Re-instatement)</label>
                  <select
                    className="acm-select mono"
                    value={buyVault}
                    onChange={(e) => setBuyVault(e.target.value)}
                  >
                    {vaultKeys.length > 0 ? (
                      vaultKeys.map((v) => (
                        <option key={v} value={v}>{v.toUpperCase()}</option>
                      ))
                    ) : (
                      <>
                        <option value="zerodha">ZERODHA VAULT</option>
                        <option value="upstox">UPSTOX VAULT</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* Itemized Cost Breakdown Table */}
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Statutory Charges & Brokerage Deduction (April 2026 Schedule)
                </div>
                <table className="acm-cost-table mono">
                  <tbody>
                    <tr>
                      <td>Securities Transaction Tax (STT 0.1% Buy + 0.1% Sell)</td>
                      <td>{formatCurrency(calculations.stt)}</td>
                    </tr>
                    <tr>
                      <td>Stamp Duty (0.015% Delivery Buy Side)</td>
                      <td>{formatCurrency(calculations.stampDuty)}</td>
                    </tr>
                    <tr>
                      <td>Exchange Turnover Charges (0.00297%) & SEBI Fee (0.0001%)</td>
                      <td>{formatCurrency(Number((calculations.exchangeCharges + calculations.sebiCharges).toFixed(2)))}</td>
                    </tr>
                    <tr>
                      <td>DP Charges (Delivery Sell Exit + 18% GST)</td>
                      <td>{formatCurrency(calculations.dpCharges)}</td>
                    </tr>
                    <tr>
                      <td>GST on Financial Services (18%) & Brokerage</td>
                      <td>{formatCurrency(Number((calculations.gst + calculations.brokerage).toFixed(2)))}</td>
                    </tr>
                    <tr className="acm-cost-total-row">
                      <td>Total Statutory Costs Deducted</td>
                      <td>{formatCurrency(calculations.totalCharges)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Profit & Yield Summary Banner */}
              <div className="acm-profit-banner">
                <div>
                  <div className="acm-profit-label">Net Arbitrage Profit</div>
                  <div className="acm-profit-val mono">
                    +{formatCurrency(calculations.netProfit)}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Gross: +{formatCurrency(calculations.grossProfit)} (+{calculations.grossYieldPct.toFixed(2)}%)
                  </div>
                </div>
                <div className="acm-profit-sub mono">
                  <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--profit-green)' }}>
                    +{calculations.netYieldPct.toFixed(2)}% Net Yield
                  </div>
                  <div style={{ marginTop: '3px' }}>
                    Breakeven: {formatCurrency(calculations.breakevenPrice)}
                  </div>
                  <div style={{ color: 'var(--accent-amber)', fontSize: '10.5px' }}>
                    Safety Buffer: +{formatCurrency(calculations.safetyBuffer)}/sh
                  </div>
                </div>
              </div>

              {error && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--error-red, #ef4444)', fontSize: '12px', background: 'rgba(239,68,68,0.1)', padding: '10px 14px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.2)' }}>
                  <AlertTriangle size={15} />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {!executionResult && (
          <div className="acm-footer">
            <label className="acm-mode-toggle">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
              />
              <span>Dry Run Simulation (No real orders)</span>
            </label>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="acm-preset-btn"
                style={{ padding: '8px 14px', fontSize: '12px' }}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="acm-submit-btn"
                onClick={handleExecute}
                disabled={executing || qty <= 0}
              >
                <Zap size={14} />
                {executing ? 'Dispatching...' : dryRun ? 'Simulate Combination' : 'Execute Live Combination'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
