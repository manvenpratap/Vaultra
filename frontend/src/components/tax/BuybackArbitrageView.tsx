import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  RefreshCw,
  Download,
  X,
  Award,
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import {
  fetchBuybackArbitrage,
  recordBuybackTender,
  getBuybackArbitrageCsvUrl,
  BuybackArbitrageResult,
  BuybackOpportunity
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './BuybackArbitrageView.css';
import { notifyAppError, notifyAppSuccess } from '../../context/AppModalContext';

interface BuybackArbitrageViewProps {
  accountId?: string;
}

export const BuybackArbitrageView: React.FC<BuybackArbitrageViewProps> = ({
  accountId = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<BuybackArbitrageResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Slab rate selector (default 30%)
  const [slabRate, setSlabRate] = useState<number>(0.30);

  // Modal for tendering shares
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedOpp, setSelectedOpp] = useState<BuybackOpportunity | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [tenderQty, setTenderQty] = useState<string>('');
  const [depository, setDepository] = useState<string>('CDSL');
  const [notes, setNotes] = useState<string>('');

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchBuybackArbitrage(accountId, slabRate)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to scan portfolio for corporate share buybacks.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [accountId, slabRate]);

  const handleOpenTenderModal = (opp: BuybackOpportunity) => {
    setSelectedOpp(opp);
    setTenderQty(String(opp.holding_qty));
    setIsModalOpen(true);
  };

  const handleTenderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp) return;
    const qty = parseFloat(tenderQty);
    if (isNaN(qty) || qty <= 0) return;

    setSubmitting(true);
    try {
      await recordBuybackTender({
        buyback_id: selectedOpp.buyback_id,
        symbol: selectedOpp.symbol,
        tendered_qty: qty,
        buyback_price: selectedOpp.buyback_price,
        depository,
        notes: notes.trim() || `Tendered ${qty} shares in ${selectedOpp.category} category`,
        account_id: selectedOpp.account_id,
        taxpayer_pan: selectedOpp.taxpayer_pan
      });
      setIsModalOpen(false);
      notifyAppSuccess(`Registered buyback tender instruction for ${qty} shares of ${selectedOpp.symbol}. Authenticate with CDSL e-DIS T-PIN on your broker terminal.`, "Buyback Tender Registered");
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to submit buyback tender.');
    } finally {
      setSubmitting(false);
    }
  };

  const opportunities = data?.opportunities || [];
  const panOptimizationCount = opportunities.filter(o => o.pan_optimization_recommended).length;

  return (
    <div className="bb-arbitrage-container">
      {/* ── Top Header & Controls ── */}
      <div className="bb-header">
        <div className="bb-header-left">
          <div className="bb-title-badge">
            <Award size={16} />
            <span>Corporate Action &amp; Tender Arbitrage</span>
          </div>
          <h3>Share Buyback Tender Arbitrage &amp; Retail Optimizer</h3>
          <p className="bb-subtitle">
            Scan family holdings against tender buyback offers, exploit SEBI Retail (&le; ₹2 Lakh) entitlement ratios (up to 80% AR),
            and model post-Oct 1, 2024 Section 115QA deemed dividend taxation with created capital loss offsets.
          </p>
        </div>

        <div className="bb-header-actions">
          <div className="bb-slab-box">
            <span className="bb-slab-lbl">Tax Slab:</span>
            <select
              value={slabRate}
              onChange={(e) => setSlabRate(parseFloat(e.target.value))}
              className="bb-slab-select"
            >
              <option value="0.30">30% (+4% Cess = 31.2%)</option>
              <option value="0.20">20% (+4% Cess = 20.8%)</option>
              <option value="0.15">15% (+4% Cess = 15.6%)</option>
              <option value="0.39">39% (Highest Surcharge)</option>
              <option value="0.00">0% (Tax Exempt Trust)</option>
            </select>
          </div>

          <a
            href={getBuybackArbitrageCsvUrl(accountId, slabRate)}
            download
            className="bb-btn bb-btn-secondary"
            title="Download CA-ready Corporate Action Buyback Arbitrage Report in CSV"
          >
            <Download size={15} />
            <span>Export Buyback CSV</span>
          </a>

          <button
            className="bb-btn bb-btn-refresh"
            onClick={loadData}
            title="Rescan portfolio holdings against corporate actions"
          >
            <RefreshCw size={15} className={loading ? 'bb-spin' : ''} />
            <span>Rescan</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bb-alert bb-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bb-loading-box">
          <RefreshCw size={28} className="bb-spin text-amber-400" />
          <span>Scanning portfolio holdings against active buyback tender offers &amp; calculating SEBI retail ratios...</span>
        </div>
      ) : data ? (
        <>
          {/* ── KPI Scorecards (4 Columns) ── */}
          <div className="bb-kpis-grid">
            <div className="bb-kpi-card">
              <span className="bb-kpi-lbl">Eligible Buybacks</span>
              <span className="bb-kpi-val text-white font-mono">
                {data.matched_opportunities_count} Holdings
              </span>
              <span className="bb-kpi-sub">
                Holding shares in companies with active/announced tender buybacks
              </span>
            </div>

            <div className="bb-kpi-card highlight-green">
              <span className="bb-kpi-lbl" style={{ color: '#34d399' }}>
                Est. Net Arbitrage Profit
              </span>
              <span className="bb-kpi-val text-emerald-400 font-mono">
                {formatCurrency(data.total_potential_arbitrage_profit)}
              </span>
              <span className="bb-kpi-sub">
                Post deemed dividend tax &amp; capital loss tax shielding
              </span>
            </div>

            <div className="bb-kpi-card highlight-cyan">
              <span className="bb-kpi-lbl" style={{ color: '#38bdf8' }}>
                Created Capital Loss
              </span>
              <span className="bb-kpi-val text-cyan-400 font-mono">
                {formatCurrency(data.total_created_capital_loss)}
              </span>
              <span className="bb-kpi-sub">
                Statutory capital loss generated to shelter STCG/LTCG capital gains
              </span>
            </div>

            <div className="bb-kpi-card">
              <span className="bb-kpi-lbl">SEBI Retail Advantage</span>
              <span className="bb-kpi-val text-amber-400 font-mono">
                ~4.8&times; Multiplier
              </span>
              <span className="bb-kpi-sub">
                Average Retail Acceptance (~65%) vs General Category (~14%)
              </span>
            </div>
          </div>

          {/* ── Multi-PAN Optimization Advice Card ── */}
          {panOptimizationCount > 0 && (
            <div className="bb-advice-card">
              <div className="bb-advice-left">
                <div className="bb-advice-icon">
                  <AlertTriangle size={24} className="text-amber-400" />
                </div>
                <div>
                  <h4 className="bb-advice-title">
                    Multi-PAN Arbitrage Opportunity Detected ({panOptimizationCount} Holdings Exceed ₹2 Lakh)
                  </h4>
                  <p className="bb-advice-desc">
                    By default, holdings exceeding ₹2,00,000 on the Record Date are demoted to the General category (10-15% acceptance).
                    Transfer excess shares to family PAN accounts (e.g. Spouse/Parent) via off-market CDSL Easiest / Zerodha Gift before the Record Date
                    to qualify ALL accounts for the 15% statutory Retail reservation (~65-80% acceptance)!
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── Buyback Opportunities Table ── */}
          <div className="bb-table-card">
            <div className="bb-card-header">
              <div>
                <h4>Active &amp; Upcoming Corporate Share Buyback Arbitrage Opportunities</h4>
                <span className="bb-card-sub">
                  Post-Oct 1, 2024 Section 115QA Modeled: Buyback proceeds taxed as Deemed Dividend @ {Math.round(slabRate * 100)}% with purchase cost generating offsetting Capital Losses
                </span>
              </div>
            </div>

            <div className="bb-table-wrap">
              <table className="bb-table">
                <thead>
                  <tr>
                    <th>Company / Symbol</th>
                    <th>Status</th>
                    <th>Record Date</th>
                    <th className="text-right">CMP</th>
                    <th className="text-right">Buyback Price</th>
                    <th className="text-center">Spread Premium</th>
                    <th className="text-right">Held Qty</th>
                    <th className="text-center">SEBI Category</th>
                    <th className="text-center">Est. Acceptance</th>
                    <th className="text-right">Accepted Qty</th>
                    <th className="text-right">Gross Value</th>
                    <th className="text-right">Dividend Tax</th>
                    <th className="text-right">Capital Loss Shield</th>
                    <th className="text-right bold text-emerald-400">Net Profit</th>
                    <th className="text-right">Yield %</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {opportunities.length === 0 ? (
                    <tr>
                      <td colSpan={16} className="bb-empty-cell">
                        No portfolio holdings currently match active or announced corporate share buybacks.
                      </td>
                    </tr>
                  ) : (
                    opportunities.map((opp) => (
                      <tr key={opp.buyback_id} className={opp.pan_optimization_recommended ? 'bb-row-warning' : ''}>
                        <td>
                          <div className="bb-sym-cell">
                            <span className="font-semibold text-white">{opp.symbol}</span>
                            <span className="bb-comp-name">{opp.company_name}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`bb-status-badge ${opp.status.toLowerCase()}`}>
                            {opp.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="font-mono text-zinc-300 text-xs">{opp.record_date}</td>
                        <td className="text-right font-mono">{formatCurrency(opp.cmp)}</td>
                        <td className="text-right font-mono font-bold text-white">
                          {formatCurrency(opp.buyback_price)}
                        </td>
                        <td className="text-center font-mono">
                          <span className="bb-spread-pill">+{opp.spread_premium_pct}%</span>
                        </td>
                        <td className="text-right font-mono">{opp.holding_qty}</td>
                        <td className="text-center">
                          <span className={`bb-cat-badge ${opp.category.toLowerCase()}`}>
                            {opp.category}
                          </span>
                          <span className="block text-zinc-500 text-[10px] mt-1 font-mono">
                            {formatCurrency(opp.holding_value_at_cmp)}
                          </span>
                        </td>
                        <td className="text-center font-mono font-semibold text-amber-400">
                          {opp.acceptance_ratio_pct}%
                        </td>
                        <td className="text-right font-mono font-bold text-white">
                          {opp.expected_accepted_shares}
                        </td>
                        <td className="text-right font-mono">
                          {formatCurrency(opp.gross_tender_consideration)}
                        </td>
                        <td className="text-right font-mono text-rose-400">
                          {opp.deemed_dividend_tax > 0 ? `-${formatCurrency(opp.deemed_dividend_tax)}` : '₹0.00'}
                        </td>
                        <td className="text-right font-mono text-cyan-400">
                          {opp.tax_shield_value > 0 ? `+${formatCurrency(opp.tax_shield_value)}` : '₹0.00'}
                        </td>
                        <td className="text-right font-mono font-bold text-emerald-400">
                          +{formatCurrency(opp.net_arbitrage_profit)}
                        </td>
                        <td className="text-right font-mono font-bold text-emerald-400">
                          +{opp.effective_yield_pct}%
                        </td>
                        <td className="text-center">
                          <button
                            className="bb-tender-btn"
                            onClick={() => handleOpenTenderModal(opp)}
                            title="Register tender instruction"
                          >
                            Tender <ArrowRight size={12} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* ── Tender Instruction Modal ── */}
      {isModalOpen && selectedOpp && (
        <div className="bb-modal-overlay">
          <div role="presentation" className="bb-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="bb-modal-box">
            <div className="bb-modal-header">
              <div>
                <h4>Tender Shares in {selectedOpp.company_name} Buyback</h4>
                <p>Buyback Price: {formatCurrency(selectedOpp.buyback_price)} &middot; CMP: {formatCurrency(selectedOpp.cmp)} (+{selectedOpp.spread_premium_pct}%)</p>
              </div>
              <button className="bb-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTenderSubmit} className="bb-modal-form">
              <div className="bb-form-row">
                <div className="bb-form-field">
                  <label>Shares to Tender (Max: {selectedOpp.holding_qty})</label>
                  <input
                    type="number"
                    min="1"
                    max={selectedOpp.holding_qty}
                    required
                    value={tenderQty}
                    onChange={(e) => setTenderQty(e.target.value)}
                  />
                </div>

                <div className="bb-form-field">
                  <label>Depository Participant</label>
                  <select value={depository} onChange={(e) => setDepository(e.target.value)}>
                    <option value="CDSL">CDSL (Zerodha / Upstox)</option>
                    <option value="NSDL">NSDL (Traditional Bank DP)</option>
                  </select>
                </div>
              </div>

              <div className="bb-tender-preview-box">
                <div className="bb-preview-row">
                  <span>Gross Consideration:</span>
                  <span className="mono bold text-white">
                    {formatCurrency(Number(tenderQty || 0) * selectedOpp.buyback_price)}
                  </span>
                </div>
                <div className="bb-preview-row">
                  <span>Est. Acceptance ({selectedOpp.acceptance_ratio_pct}% in {selectedOpp.category}):</span>
                  <span className="mono font-semibold text-amber-400">
                    {Math.round(Number(tenderQty || 0) * (selectedOpp.acceptance_ratio_pct / 100))} Shares
                  </span>
                </div>
                <div className="bb-preview-row">
                  <span>Deemed Dividend Tax (@ {Math.round(slabRate * 100)}%):</span>
                  <span className="mono text-rose-400">
                    -{formatCurrency(Number(tenderQty || 0) * (selectedOpp.acceptance_ratio_pct / 100) * selectedOpp.buyback_price * (slabRate * 1.04))}
                  </span>
                </div>
                <div className="bb-preview-row">
                  <span>Offsetting Capital Loss Created:</span>
                  <span className="mono text-cyan-400">
                    +{formatCurrency(Number(tenderQty || 0) * (selectedOpp.acceptance_ratio_pct / 100) * selectedOpp.avg_price)}
                  </span>
                </div>
              </div>

              <div className="bb-form-field">
                <label>Notes / Order Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Tendered via Zerodha Console Corporate Action window"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="bb-modal-footer">
                <button type="button" className="bb-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="bb-btn-submit" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Register Tender Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
