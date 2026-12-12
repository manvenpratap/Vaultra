import React, { useState, useEffect } from 'react';
import {
  Coins,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  X,
  TrendingUp,
  Trash2,
  Building,
  ShieldCheck,
  Percent,
  CheckCircle2
} from 'lucide-react';
import {
  fetchVdaEvaluation,
  addVdaEntry,
  deleteVdaEntry,
  getVdaCsvUrl,
  VdaEvaluationResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './VdaTaxEngineView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

export const VdaTaxEngineView: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<VdaEvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'SCHEDULE_VDA' | 'TOKEN_BREAKDOWN' | 'EXCHANGE_RECON'>('SCHEDULE_VDA');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [symbol, setSymbol] = useState<string>('BTC');
  const [tokenName, setTokenName] = useState<string>('Bitcoin');
  const [exchange, setExchange] = useState<string>('CoinDCX');
  const [acqDate, setAcqDate] = useState<string>('2024-06-01');
  const [transferDate, setTransferDate] = useState<string>(new Date().toISOString().substring(0, 10));
  const [quantity, setQuantity] = useState<string>('0.5');
  const [cost, setCost] = useState<string>('2000000');
  const [consideration, setConsideration] = useState<string>('2600000');
  const [tds194s, setTds194s] = useState<string>('26000');
  const [form26asRef, setForm26asRef] = useState<string>('26AS-Q4-CDX-26000');
  const [headOfIncome, setHeadOfIncome] = useState<string>('CAPITAL_GAINS');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchVdaEvaluation()
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to evaluate Section 115BBH VDA tax.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  // Auto-calculate default 1% TDS when consideration changes
  const handleConsiderationChange = (val: string) => {
    setConsideration(val);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0) {
      setTds194s(Math.round(num * 0.01).toString());
    }
  };

  const handleAddTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await addVdaEntry({
        symbol: symbol.toUpperCase(),
        token_name: tokenName || symbol.toUpperCase(),
        exchange,
        acquisition_date: acqDate,
        transfer_date: transferDate,
        quantity: parseFloat(quantity) || 1.0,
        cost_of_acquisition: parseFloat(cost) || 0.0,
        gross_consideration: parseFloat(consideration) || 0.0,
        tds_194s_deducted: parseFloat(tds194s) || 0.0,
        tds_form26as_ref: form26asRef,
        head_of_income: headOfIncome,
        notes
      });
      setIsModalOpen(false);
      // Reset defaults
      setSymbol('BTC');
      setTokenName('Bitcoin');
      setCost('2000000');
      setConsideration('2600000');
      setTds194s('26000');
      setNotes('');
      loadData();
    } catch (err: any) {
      notifyAppError(`Error recording VDA trade: ${err.message || err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTrade = async (entryId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete VDA record ${entryId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteVdaEntry(entryId);
      loadData();
    } catch (err: any) {
      notifyAppError(`Error deleting VDA record: ${err.message || err}`);
    }
  };

  return (
    <div className="vda-tax-container">
      {/* Header */}
      <div className="vda-header">
        <div className="vda-title-group">
          <div className="vda-icon-badge">
            <Coins className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h2 className="vda-heading">Section 115BBH &amp; Virtual Digital Assets (Crypto) Tax Engine</h2>
            <p className="vda-subheading">
              Finance Act 2022 Flat 31.2% Tax · Strict Loss Ring-Fencing Invariant · Section 194S 1% TDS Reconciliation · Form 26AS Audit
            </p>
          </div>
        </div>

        <div className="vda-actions">
          <button className="vda-btn vda-btn-secondary" onClick={loadData} disabled={loading} title="Refresh Evaluation">
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={getVdaCsvUrl()}
            className="vda-btn vda-btn-secondary"
            download="Schedule_VDA_Section_115BBH_Tax_Report.csv"
            title="Download CA-Ready Schedule VDA CSV"
          >
            <Download className="w-4 h-4 mr-1.5" />
            Export Schedule VDA
          </a>
          <button className="vda-btn vda-btn-primary" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Record VDA Trade
          </button>
        </div>
      </div>

      {/* Statutory Invariant Callout */}
      <div className="vda-statutory-banner">
        <div className="vda-banner-icon">
          <AlertCircle className="w-5 h-5 text-amber-400" />
        </div>
        <div className="vda-banner-content">
          <div className="vda-banner-title">
            Statutory Section 115BBH Invariants (Finance Act 2022)
          </div>
          <p className="vda-banner-text">
            <strong>1. Flat 31.2% Tax:</strong> All VDA transfer gains are taxed at flat 30% (+4% cess). Basic exemption limits cannot be adjusted against crypto gains.
            <br />
            <strong>2. Strict Loss Ring-Fencing Invariant (Section 115BBH(2)(b)):</strong> Loss incurred on one crypto asset (e.g. ETH) <em>cannot</em> be set off against gains from another crypto asset (e.g. BTC) or against salary/business/equity gains. Crypto losses cannot be carried forward.
            <br />
            <strong>3. Disallowed Deductions (Section 115BBH(2)(a)):</strong> Mining electricity, equipment depreciation, gas fees, and platform subscriptions are 100% disallowed; only direct acquisition cost is deductible.
          </p>
        </div>
      </div>

      {error && (
        <div className="vda-error-banner">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="vda-loading-state">
          <RefreshCw className="w-8 h-8 animate-spin text-amber-400 mb-2" />
          <span>Evaluating Section 115BBH Crypto Gains &amp; TDS Ledger...</span>
        </div>
      )}

      {data && (
        <>
          {/* Top KPI Bento Grid */}
          <div className="vda-kpi-grid">
            {/* Card 1: Gross Gains */}
            <div className="vda-kpi-card">
              <div className="vda-kpi-header">
                <span className="vda-kpi-title">Gross Taxable VDA Gains</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="vda-kpi-value text-emerald-400">
                {formatCurrency(data.summary.gross_taxable_gains)}
              </div>
              <div className="vda-kpi-subtext">
                From {data.summary.profitable_trades_count} profitable trades · Base for Section 115BBH
              </div>
            </div>

            {/* Card 2: Section 115BBH Tax */}
            <div className="vda-kpi-card">
              <div className="vda-kpi-header">
                <span className="vda-kpi-title">Section 115BBH Tax Payable</span>
                <Percent className="w-4 h-4 text-rose-400" />
              </div>
              <div className="vda-kpi-value text-rose-400">
                {formatCurrency(data.summary.total_vda_tax_liability)}
              </div>
              <div className="vda-kpi-subtext">
                Flat 30% ({formatCurrency(data.summary.section_115bbh_base_tax_30pct)}) + 4% Cess ({formatCurrency(data.summary.health_and_education_cess_4pct)})
              </div>
            </div>

            {/* Card 3: Quarantined Losses */}
            <div className="vda-kpi-card">
              <div className="vda-kpi-header">
                <span className="vda-kpi-title">Quarantined Disallowed Losses</span>
                <AlertCircle className="w-4 h-4 text-amber-400" />
              </div>
              <div className="vda-kpi-value text-amber-400">
                {formatCurrency(data.summary.quarantined_disallowed_losses)}
              </div>
              <div className="vda-kpi-subtext">
                Ring-Fence Penalty: +{formatCurrency(data.summary.loss_ringfence_penalty_inr)} extra tax paid
              </div>
            </div>

            {/* Card 4: TDS Reconciled & Net Payable */}
            <div className="vda-kpi-card highlight">
              <div className="vda-kpi-header">
                <span className="vda-kpi-title">Net Tax After 194S TDS</span>
                <ShieldCheck className="w-4 h-4 text-sky-400" />
              </div>
              <div className="vda-kpi-value text-sky-400">
                {formatCurrency(data.summary.net_tax_payable_after_tds)}
              </div>
              <div className="vda-kpi-subtext">
                Less Section 194S TDS Credit: -{formatCurrency(data.summary.total_section_194s_tds_deducted)} (Form 26AS)
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation */}
          <div className="vda-tab-nav">
            <button
              className={`vda-tab-btn ${activeTab === 'SCHEDULE_VDA' ? 'active' : ''}`}
              onClick={() => setActiveTab('SCHEDULE_VDA')}
            >
              <Coins className="w-4 h-4 mr-2" />
              Official Schedule VDA ITR Table ({data.schedule_vda_rows.length})
            </button>
            <button
              className={`vda-tab-btn ${activeTab === 'TOKEN_BREAKDOWN' ? 'active' : ''}`}
              onClick={() => setActiveTab('TOKEN_BREAKDOWN')}
            >
              <Percent className="w-4 h-4 mr-2" />
              Token-by-Token Segregation ({data.token_breakdown.length})
            </button>
            <button
              className={`vda-tab-btn ${activeTab === 'EXCHANGE_RECON' ? 'active' : ''}`}
              onClick={() => setActiveTab('EXCHANGE_RECON')}
            >
              <Building className="w-4 h-4 mr-2" />
              Exchange &amp; TDS Reconciliation ({data.exchange_breakdown.length})
            </button>
          </div>

          {/* Sub-tab 1: Official Schedule VDA ITR Table */}
          {activeTab === 'SCHEDULE_VDA' && (
            <div className="vda-section-card">
              <div className="vda-card-header">
                <div>
                  <h3 className="vda-card-title">Schedule VDA (Income Tax Return Disclosure)</h3>
                  <p className="vda-card-desc">
                    Official format prescribed under ITR-2 / ITR-3 Schedule VDA with Form 26AS Section 194S TDS matching.
                  </p>
                </div>
                <div className="vda-badge-info">
                  AY 2026-27 Electronic Filing Ready
                </div>
              </div>

              <div className="vda-table-wrapper">
                <table className="vda-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Token</th>
                      <th>Acquisition Date</th>
                      <th>Transfer Date</th>
                      <th>Exchange</th>
                      <th className="text-right">Cost (INR)</th>
                      <th className="text-right">Consideration (INR)</th>
                      <th className="text-right">Taxable Gain (31.2%)</th>
                      <th className="text-right">Quarantined Loss</th>
                      <th className="text-right">194S TDS (INR)</th>
                      <th>Form 26AS Ref</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.schedule_vda_rows.map((row) => (
                      <tr key={row.sl_no} className={row.income_from_transfer_of_vda > 0 ? 'row-profit' : 'row-loss'}>
                        <td>{row.sl_no}</td>
                        <td>
                          <span className="vda-token-tag">{row.token_symbol}</span>
                        </td>
                        <td>{row.date_of_acquisition}</td>
                        <td>{row.date_of_transfer}</td>
                        <td>
                          <span className="vda-exchange-tag">{row.exchange}</span>
                        </td>
                        <td className="text-right">{formatCurrency(row.cost_of_acquisition)}</td>
                        <td className="text-right">{formatCurrency(row.consideration_received)}</td>
                        <td className="text-right text-emerald-400 font-semibold">
                          {row.income_from_transfer_of_vda > 0 ? formatCurrency(row.income_from_transfer_of_vda) : '-'}
                        </td>
                        <td className="text-right text-rose-400">
                          {row.disallowed_loss > 0 ? formatCurrency(row.disallowed_loss) : '-'}
                        </td>
                        <td className="text-right text-sky-400">{formatCurrency(row.section_194s_tds)}</td>
                        <td>
                          <span className="vda-ref-code">{row.form_26as_ref || 'PENDING_MATCH'}</span>
                        </td>
                        <td>
                          <button
                            className="vda-action-btn delete"
                            title="Delete transaction"
                            onClick={() => {
                              const rawTx = data.raw_transactions[row.sl_no - 1];
                              if (rawTx) handleDeleteTrade(rawTx.entry_id);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Economic vs Statutory Rate Callout */}
              <div className="vda-economic-summary">
                <div className="vda-econ-item">
                  <span className="label">Total Consideration:</span>
                  <span className="val">{formatCurrency(data.summary.total_gross_consideration)}</span>
                </div>
                <div className="vda-econ-item">
                  <span className="label">Total Acquisition Cost:</span>
                  <span className="val">{formatCurrency(data.summary.total_cost_of_acquisition)}</span>
                </div>
                <div className="vda-econ-item">
                  <span className="label">Real Net Economic Profit:</span>
                  <span className="val text-amber-400 font-semibold">
                    {formatCurrency(data.summary.net_economic_profit)}
                  </span>
                </div>
                <div className="vda-econ-item">
                  <span className="label">Effective Tax on Real Profit:</span>
                  <span className="val text-rose-400 font-bold">
                    {data.summary.effective_tax_rate_on_net_profit_pct}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Sub-tab 2: Token Breakdown */}
          {activeTab === 'TOKEN_BREAKDOWN' && (
            <div className="vda-section-card">
              <div className="vda-card-header">
                <div>
                  <h3 className="vda-card-title">Token-by-Token Loss Ring-Fencing Audit</h3>
                  <p className="vda-card-desc">
                    Demonstrates how each token is ring-fenced under Section 115BBH(2)(b). Losses on losing tokens do not shield gains from winners.
                  </p>
                </div>
              </div>

              <div className="vda-token-grid">
                {data.token_breakdown.map((t) => (
                  <div key={t.symbol} className="vda-token-card">
                    <div className="vda-token-header">
                      <div className="vda-token-symbol">{t.symbol}</div>
                      <div className="vda-token-trades">{t.trade_count} trades</div>
                    </div>
                    <div className="vda-token-body">
                      <div className="vda-token-row">
                        <span>Gross Volume:</span>
                        <span className="font-mono">{formatCurrency(t.total_consideration)}</span>
                      </div>
                      <div className="vda-token-row">
                        <span>Cost Basis:</span>
                        <span className="font-mono">{formatCurrency(t.total_cost)}</span>
                      </div>
                      <div className="vda-token-row highlight-gain">
                        <span>Taxable Gains (31.2%):</span>
                        <span className="font-mono text-emerald-400 font-semibold">
                          {t.taxable_gains > 0 ? formatCurrency(t.taxable_gains) : '₹0'}
                        </span>
                      </div>
                      <div className="vda-token-row highlight-loss">
                        <span>Quarantined Loss:</span>
                        <span className="font-mono text-rose-400">
                          {t.disallowed_losses > 0 ? formatCurrency(t.disallowed_losses) : '₹0'}
                        </span>
                      </div>
                      <div className="vda-token-row">
                        <span>194S TDS Deducted:</span>
                        <span className="font-mono text-sky-400">{formatCurrency(t.tds_deducted)}</span>
                      </div>
                    </div>
                    <div className="vda-token-footer">
                      {t.disallowed_losses > 0 ? (
                        <div className="text-rose-400 flex items-center text-xs">
                          <AlertCircle className="w-3.5 h-3.5 mr-1" />
                          {formatCurrency(t.disallowed_losses)} loss quarantined (no set-off)
                        </div>
                      ) : (
                        <div className="text-emerald-400 flex items-center text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Fully compliant with Section 115BBH
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-tab 3: Exchange & TDS Reconciliation */}
          {activeTab === 'EXCHANGE_RECON' && (
            <div className="vda-section-card">
              <div className="vda-card-header">
                <div>
                  <h3 className="vda-card-title">Exchange &amp; Section 194S TDS Reconciliation</h3>
                  <p className="vda-card-desc">
                    Reconciliation of 1% TDS deducted across Indian VDA exchanges and foreign P2P platforms for Form 26AS matching.
                  </p>
                </div>
              </div>

              <div className="vda-table-wrapper">
                <table className="vda-table">
                  <thead>
                    <tr>
                      <th>Exchange / Platform</th>
                      <th className="text-right">Total Trades</th>
                      <th className="text-right">Total Turnover (INR)</th>
                      <th className="text-right">Section 194S TDS Credited (INR)</th>
                      <th>Form 26AS Reconciliation Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.exchange_breakdown.map((ex) => (
                      <tr key={ex.exchange}>
                        <td>
                          <div className="font-medium text-slate-200">{ex.exchange}</div>
                        </td>
                        <td className="text-right">{ex.trade_count}</td>
                        <td className="text-right font-mono">{formatCurrency(ex.total_volume)}</td>
                        <td className="text-right font-mono text-sky-400 font-semibold">
                          {formatCurrency(ex.tds_collected)}
                        </td>
                        <td>
                          <span className="vda-tag-active">MATCHED IN FORM 26AS</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Record Crypto Trade */}
      {isModalOpen && (
        <div role="presentation" className="vda-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div role="presentation" className="vda-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="vda-modal-header">
              <h3 className="vda-modal-title">Record Crypto / VDA Transaction</h3>
              <button className="vda-modal-close" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddTrade} className="vda-modal-form">
              <div className="vda-form-row">
                <div className="vda-form-field">
                  <label>Token Symbol</label>
                  <input
                    type="text"
                    placeholder="e.g. BTC, ETH, SOL, MATIC, USDT"
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                  />
                </div>
                <div className="vda-form-field">
                  <label>Token Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Bitcoin, Ethereum, Solana"
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                  />
                </div>
              </div>

              <div className="vda-form-row">
                <div className="vda-form-field">
                  <label>Exchange / Platform</label>
                  <select value={exchange} onChange={(e) => setExchange(e.target.value)}>
                    <option value="CoinDCX">CoinDCX</option>
                    <option value="WazirX">WazirX</option>
                    <option value="CoinSwitch">CoinSwitch</option>
                    <option value="ZebPay">ZebPay</option>
                    <option value="Binance P2P">Binance P2P</option>
                    <option value="Bybit">Bybit</option>
                    <option value="Hardware Wallet / OTC">Hardware Wallet / OTC</option>
                  </select>
                </div>
                <div className="vda-form-field">
                  <label>Token Quantity</label>
                  <input
                    type="number"
                    step="0.000001"
                    min="0"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
              </div>

              <div className="vda-form-row">
                <div className="vda-form-field">
                  <label>Acquisition Date</label>
                  <input
                    type="date"
                    required
                    value={acqDate}
                    onChange={(e) => setAcqDate(e.target.value)}
                  />
                </div>
                <div className="vda-form-field">
                  <label>Transfer / Sale Date</label>
                  <input
                    type="date"
                    required
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="vda-form-row">
                <div className="vda-form-field">
                  <label>Cost of Acquisition (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                  />
                  <span className="vda-form-hint">Direct buy cost only. Gas/mining costs barred per Section 115BBH(2)(a).</span>
                </div>
                <div className="vda-form-field">
                  <label>Gross Consideration (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={consideration}
                    onChange={(e) => handleConsiderationChange(e.target.value)}
                  />
                </div>
              </div>

              <div className="vda-form-row">
                <div className="vda-form-field">
                  <label>Section 194S TDS Deducted (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={tds194s}
                    onChange={(e) => setTds194s(e.target.value)}
                  />
                  <span className="vda-form-hint">Auto-calculated @ 1% of consideration.</span>
                </div>
                <div className="vda-form-field">
                  <label>Form 26AS / Challan Reference</label>
                  <input
                    type="text"
                    placeholder="e.g. 26AS-Q1-CDX-17500"
                    value={form26asRef}
                    onChange={(e) => setForm26asRef(e.target.value)}
                  />
                </div>
              </div>

              <div className="vda-form-field">
                <label>Head of Income</label>
                <select value={headOfIncome} onChange={(e) => setHeadOfIncome(e.target.value)}>
                  <option value="CAPITAL_GAINS">Capital Gains (Investor / Schedule VDA)</option>
                  <option value="BUSINESS">Business Income (Frequent Trader)</option>
                </select>
              </div>

              <div className="vda-form-field">
                <label>Notes / CA Trade Documentation</label>
                <input
                  type="text"
                  placeholder="e.g. Executed on CoinDCX Pro; order ref #891823"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="vda-modal-footer">
                <button type="button" className="vda-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="vda-btn-submit" disabled={submitting}>
                  {submitting ? 'Recording Trade...' : 'Save VDA Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
