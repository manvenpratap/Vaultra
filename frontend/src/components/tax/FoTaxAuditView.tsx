import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  Plus,
  Trash2,
  RefreshCw,
  Download,
  X,
  Scale,
  FileCheck2
} from 'lucide-react';
import {
  fetchFoTaxAuditEvaluation,
  logFoLossLedgerEntry,
  deleteFoLossLedgerEntry,
  getFoTaxAuditCsvUrl,
  FoTaxAuditResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './FoTaxAuditView.css';
import { notifyAppError } from '../../context/AppModalContext';

interface FoTaxAuditViewProps {
  fy: string;
  accountId?: string;
  pan?: string;
}

export const FoTaxAuditView: React.FC<FoTaxAuditViewProps> = ({
  fy,
  accountId = 'ALL',
  pan = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<FoTaxAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Income for 44AD exemption evaluation
  const [income, setIncome] = useState<number>(1200000);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [modalAy, setModalAy] = useState<string>('AY 2024-25');
  const [modalFy, setModalFy] = useState<string>('FY 2023-24');
  const [modalLossType, setModalLossType] = useState<string>('FO_NON_SPECULATIVE_BUSINESS');
  const [modalDesc, setModalDesc] = useState<string>('');
  const [modalAmount, setModalAmount] = useState<string>('');
  const [modalSetOff, setModalSetOff] = useState<string>('0');
  const [modalAck, setModalAck] = useState<string>('');

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchFoTaxAuditEvaluation(fy, accountId, pan, income)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to evaluate Section 44AB tax audit status.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [fy, accountId, pan, income]);

  const handleAddLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    const orig = parseFloat(modalAmount);
    if (isNaN(orig) || orig <= 0) return;
    const setOff = parseFloat(modalSetOff) || 0.0;

    setSubmitting(true);
    try {
      await logFoLossLedgerEntry({
        assessment_year: modalAy,
        financial_year: modalFy,
        loss_type: modalLossType,
        description: modalDesc.trim() || `${modalLossType.replace(/_/g, ' ')} carried forward`,
        original_loss_amount: orig,
        set_off_in_prior_years: setOff,
        acknowledgement_no: modalAck.trim(),
        taxpayer_pan: pan !== 'ALL' ? pan : '',
        taxpayer_name: 'Manvendra Pratap Singh'
      });
      setIsModalOpen(false);
      setModalAmount('');
      setModalSetOff('0');
      setModalDesc('');
      setModalAck('');
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to log loss carry-forward entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLoss = async (lossId: string) => {
    if (!confirm('Are you sure you want to delete this loss carry-forward entry?')) return;
    try {
      await deleteFoLossLedgerEntry(lossId);
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to delete loss entry.');
    }
  };

  const audit = data?.audit_evaluation;
  const turnover = data?.turnover_summary;
  const isAuditRequired = audit?.is_audit_mandatory || false;

  return (
    <div className="fo-audit-container">
      {/* ── Top Header & Actions ── */}
      <div className="fo-header">
        <div className="fo-header-left">
          <div className="fo-title-badge">
            <Scale size={16} />
            <span>Section 44AB &amp; 44AD Statutory Assessment</span>
          </div>
          <h3>F&amp;O Statutory Turnover &amp; Tax Audit Compliance Engine</h3>
          <p className="fo-subtitle">
            Calculates official F&amp;O turnover under the Revised ICAI Guidance Note (2022),
            evaluates mandatory Section 44AB CA Tax Audit requirements (₹10 Cr digital vs 6% Sec 44AD limit),
            and tracks the statutory 8-year loss carry-forward ledger.
          </p>
        </div>

        <div className="fo-header-actions">
          <div className="fo-income-box">
            <span className="fo-income-lbl">Total Taxable Income:</span>
            <div className="fo-income-input-wrap">
              <span className="fo-currency-symbol">₹</span>
              <input
                type="number"
                step="50000"
                min="0"
                max="10000000"
                value={income}
                onChange={(e) => setIncome(Number(e.target.value))}
                className="fo-income-input"
              />
            </div>
          </div>

          <a
            href={getFoTaxAuditCsvUrl(fy, accountId, pan, income)}
            download
            className="fo-btn fo-btn-secondary"
            title="Download CA-ready Section 44AB Tax Audit & Turnover Summary in CSV"
          >
            <Download size={15} />
            <span>Export 44AB CSV</span>
          </a>

          <button
            className="fo-btn fo-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Record unabsorbed loss from prior ITR filing"
          >
            <Plus size={15} />
            <span>Log Loss Carry-Forward</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="fo-alert fo-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="fo-loading-box">
          <RefreshCw size={28} className="fo-spin text-amber-400" />
          <span>Evaluating Section 44AB statutory turnover &amp; presumptive thresholds...</span>
        </div>
      ) : data ? (
        <>
          {/* ── Section 44AB Audit Verdict Banner ── */}
          {audit && (
            <div className={`fo-verdict-banner ${isAuditRequired ? 'audit-required' : 'audit-exempt'}`}>
              <div className="fo-verdict-left">
                <div className="fo-verdict-icon">
                  {isAuditRequired ? <AlertCircle size={28} /> : <FileCheck2 size={28} />}
                </div>
                <div>
                  <div className="fo-verdict-tag-row">
                    <span className="fo-verdict-tag">{audit.applicable_section}</span>
                    <span className={`fo-verdict-status-pill ${isAuditRequired ? 'required' : 'exempt'}`}>
                      {isAuditRequired ? 'TAX AUDIT MANDATORY' : 'TAX AUDIT EXEMPT'}
                    </span>
                  </div>
                  <h4 className="fo-verdict-title">{audit.headline}</h4>
                  <p className="fo-verdict-reason">{audit.reason}</p>
                </div>
              </div>

              <div className="fo-verdict-right">
                <div className="fo-verdict-stat">
                  <span className="fo-verdict-lbl">ITR Filing Deadline</span>
                  <span className="fo-verdict-val font-mono">{audit.filing_deadline}</span>
                </div>
                {isAuditRequired && (
                  <div className="fo-verdict-stat">
                    <span className="fo-verdict-lbl">Form 3CD Due Date</span>
                    <span className="fo-verdict-val font-mono text-amber-400">
                      {audit.tax_audit_report_due_date}
                    </span>
                  </div>
                )}
                <div className="fo-verdict-forms">
                  <span className="fo-verdict-lbl">Mandatory Forms:</span>
                  <div className="fo-forms-pills">
                    {audit.required_forms.map((f, i) => (
                      <span key={i} className="fo-form-pill">{f}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Turnover Scorecard Cards (4 Grid KPIs) ── */}
          {turnover && (
            <div className="fo-kpis-grid">
              <div className="fo-kpi-card highlight-turnover">
                <div className="fo-kpi-top">
                  <span className="fo-kpi-lbl">Total Statutory Turnover</span>
                  <span className="fo-kpi-sub">ICAI 2022 Guidelines</span>
                </div>
                <div className="fo-kpi-val text-white">
                  {formatCurrency(turnover.total_statutory_turnover)}
                </div>
                <div className="fo-kpi-progress-bar">
                  <div
                    className="fo-kpi-fill"
                    style={{
                      width: `${Math.min(100, (turnover.total_statutory_turnover / 100000000) * 100)}%`
                    }}
                  />
                </div>
                <span className="fo-kpi-foot">
                  {((turnover.total_statutory_turnover / 100000000) * 100).toFixed(2)}% of ₹10 Cr Digital Limit
                </span>
              </div>

              <div className="fo-kpi-card">
                <div className="fo-kpi-top">
                  <span className="fo-kpi-lbl">Futures Turnover</span>
                  <span className="fo-kpi-sub">Sum of Absolute Differences</span>
                </div>
                <div className="fo-kpi-val text-cyan-400">
                  {formatCurrency(turnover.futures_turnover)}
                </div>
                <div className="fo-kpi-sub-pnl">
                  <span>Futures Net P&amp;L:</span>
                  <span className={`font-mono font-semibold ${turnover.futures_net_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {turnover.futures_net_pnl >= 0 ? '+' : ''}{formatCurrency(turnover.futures_net_pnl)}
                  </span>
                </div>
              </div>

              <div className="fo-kpi-card">
                <div className="fo-kpi-top">
                  <span className="fo-kpi-lbl">Options Turnover</span>
                  <span className="fo-kpi-sub">Abs P&amp;L + Sale Premium</span>
                </div>
                <div className="fo-kpi-val text-violet-400">
                  {formatCurrency(turnover.options_turnover)}
                </div>
                <div className="fo-kpi-sub-pnl">
                  <span>Options Net P&amp;L:</span>
                  <span className={`font-mono font-semibold ${turnover.options_net_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {turnover.options_net_pnl >= 0 ? '+' : ''}{formatCurrency(turnover.options_net_pnl)}
                  </span>
                </div>
              </div>

              <div className="fo-kpi-card">
                <div className="fo-kpi-top">
                  <span className="fo-kpi-lbl">Net Business P&amp;L</span>
                  <span className="fo-kpi-sub">Section 44AD Margin</span>
                </div>
                <div className={`fo-kpi-val ${turnover.total_net_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {turnover.total_net_pnl >= 0 ? '+' : ''}{formatCurrency(turnover.total_net_pnl)}
                </div>
                <div className="fo-kpi-sub-pnl">
                  <span>Net Margin:</span>
                  <span className={`font-mono font-semibold ${turnover.net_profit_margin_pct >= 6.0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {turnover.net_profit_margin_pct}% (Req: &ge;6.0%)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ── F&O Trades Turnover Breakdown Table ── */}
          {turnover && turnover.trade_breakdown.length > 0 && (
            <div className="fo-table-card">
              <div className="fo-card-header">
                <div>
                  <h4>F&amp;O Trades Statutory Turnover Breakdown ({turnover.trade_breakdown.length})</h4>
                  <span className="fo-card-sub">Individual trade contributions computed under paragraph 5.14 of the ICAI Tax Audit Guidance Note</span>
                </div>
              </div>

              <div className="fo-table-wrap">
                <table className="fo-table">
                  <thead>
                    <tr>
                      <th>Trade ID</th>
                      <th>Instrument Symbol</th>
                      <th>Category</th>
                      <th>Trade Date</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Buy Price</th>
                      <th className="text-right">Sell Price</th>
                      <th className="text-right">Net P&amp;L</th>
                      <th className="text-right bold text-white">Statutory Turnover Contribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {turnover.trade_breakdown.map((t) => (
                      <tr key={t.trade_id}>
                        <td className="font-mono text-zinc-400 text-xs">{t.trade_id}</td>
                        <td className="font-semibold text-white">{t.tradingsymbol}</td>
                        <td>
                          <span className={`fo-seg-badge ${t.category.toLowerCase()}`}>
                            {t.category}
                          </span>
                        </td>
                        <td className="font-mono text-zinc-400 text-xs">{t.trade_date}</td>
                        <td className="text-right font-mono">{t.quantity}</td>
                        <td className="text-right font-mono">{formatCurrency(t.buy_price)}</td>
                        <td className="text-right font-mono">{formatCurrency(t.sell_price)}</td>
                        <td className={`text-right font-mono font-bold ${t.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {t.pnl >= 0 ? '+' : ''}{formatCurrency(t.pnl)}
                        </td>
                        <td className="text-right font-mono font-bold text-amber-400">
                          {formatCurrency(t.statutory_turnover_contribution)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── 8-Year Statutory Loss Carry-Forward & Set-off Matrix ── */}
          <div className="fo-table-card">
            <div className="fo-card-header">
              <div>
                <h4>8-Year Statutory Loss Carry-Forward Ledger ({data.loss_ledger.length})</h4>
                <span className="fo-card-sub">
                  Track unabsorbed F&amp;O business losses (8-year validity) and speculative intraday losses (4-year validity) under Section 71 / 72
                </span>
              </div>
              <button className="fo-btn-mini" onClick={() => setIsModalOpen(true)}>
                <Plus size={13} /> Add Carried-Forward Loss
              </button>
            </div>

            <div className="fo-table-wrap">
              <table className="fo-table">
                <thead>
                  <tr>
                    <th>Loss ID</th>
                    <th>Assessment Year</th>
                    <th>Loss Nature &amp; Type</th>
                    <th className="text-right">Original Loss</th>
                    <th className="text-right">Set-off Utilized</th>
                    <th className="text-right bold text-white">Unabsorbed Balance</th>
                    <th>Expiry AY</th>
                    <th className="text-center">Validity Left</th>
                    <th>Eligible Set-off Head</th>
                    <th>ITR Filing Audit</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.loss_ledger.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="fo-empty-cell">
                        No carried-forward business or capital losses recorded.
                      </td>
                    </tr>
                  ) : (
                    data.loss_ledger.map((l) => (
                      <tr key={l.loss_id}>
                        <td className="font-mono text-zinc-400 text-xs">{l.loss_id}</td>
                        <td className="font-semibold text-white">{l.assessment_year}</td>
                        <td>
                          <div className="fo-loss-cell">
                            <span className="fo-loss-title">{l.description}</span>
                            <span className="fo-loss-tag">{l.loss_type}</span>
                          </div>
                        </td>
                        <td className="text-right font-mono text-rose-400 font-semibold">
                          {formatCurrency(l.original_loss_amount)}
                        </td>
                        <td className="text-right font-mono text-zinc-400">
                          {formatCurrency(l.set_off_in_prior_years)}
                        </td>
                        <td className="text-right font-mono font-bold text-emerald-400">
                          {formatCurrency(l.unabsorbed_loss_balance)}
                        </td>
                        <td className="font-mono font-semibold text-white">{l.expiry_assessment_year}</td>
                        <td className="text-center font-mono">
                          <span className={`fo-years-pill ${l.years_remaining_to_expire <= 2 ? 'expiring-soon' : 'active'}`}>
                            {l.years_remaining_to_expire} Years
                          </span>
                        </td>
                        <td className="fo-notes-cell">
                          <span className="text-zinc-300 text-xs">{l.can_set_off_against}</span>
                        </td>
                        <td>
                          <div className="fo-ack-cell">
                            <span className="fo-timely-badge">Filed On-Time</span>
                            {l.acknowledgement_no && (
                              <span className="fo-ack-no mono">Ack: {l.acknowledgement_no}</span>
                            )}
                          </div>
                        </td>
                        <td className="text-right">
                          <button
                            className="fo-delete-btn"
                            onClick={() => handleDeleteLoss(l.loss_id)}
                            title="Delete loss entry"
                          >
                            <Trash2 size={14} />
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

      {/* ── Log Carried-Forward Loss Modal ── */}
      {isModalOpen && (
        <div className="fo-modal-overlay">
          <div role="presentation" className="fo-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="fo-modal-box">
            <div className="fo-modal-header">
              <div>
                <h4>Log Carried-Forward Tax Loss</h4>
                <p>Record unabsorbed loss from prior year ITR-3 / ITR-4 acknowledgements.</p>
              </div>
              <button className="fo-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddLoss} className="fo-modal-form">
              <div className="fo-form-row">
                <div className="fo-form-field">
                  <label>Assessment Year of Incurrence</label>
                  <select
                    value={modalAy}
                    onChange={(e) => {
                      const ay = e.target.value;
                      setModalAy(ay);
                      if (ay === 'AY 2024-25') setModalFy('FY 2023-24');
                      else if (ay === 'AY 2023-24') setModalFy('FY 2022-23');
                      else if (ay === 'AY 2022-23') setModalFy('FY 2021-22');
                    }}
                  >
                    <option value="AY 2024-25">AY 2024-25 (FY 2023-24)</option>
                    <option value="AY 2023-24">AY 2023-24 (FY 2022-23)</option>
                    <option value="AY 2022-23">AY 2022-23 (FY 2021-22)</option>
                    <option value="AY 2021-22">AY 2021-22 (FY 2020-21)</option>
                  </select>
                </div>

                <div className="fo-form-field">
                  <label>Statutory Loss Nature</label>
                  <select
                    value={modalLossType}
                    onChange={(e) => setModalLossType(e.target.value)}
                  >
                    <option value="FO_NON_SPECULATIVE_BUSINESS">F&amp;O Non-Speculative Business Loss (8 Yrs)</option>
                    <option value="INTRADAY_SPECULATIVE_LOSS">Intraday Speculative Loss (4 Yrs)</option>
                    <option value="SHORT_TERM_CAPITAL_LOSS">Short-Term Capital Loss (STCL) (8 Yrs)</option>
                    <option value="LONG_TERM_CAPITAL_LOSS">Long-Term Capital Loss (LTCL) (8 Yrs)</option>
                  </select>
                </div>
              </div>

              <div className="fo-form-row">
                <div className="fo-form-field">
                  <label>Original Loss Amount (₹ INR)</label>
                  <input
                    type="number"
                    step="100"
                    min="1"
                    required
                    placeholder="e.g. 150000"
                    value={modalAmount}
                    onChange={(e) => setModalAmount(e.target.value)}
                  />
                </div>

                <div className="fo-form-field">
                  <label>Prior Set-off Utilized (₹ INR)</label>
                  <input
                    type="number"
                    step="100"
                    min="0"
                    placeholder="e.g. 25000"
                    value={modalSetOff}
                    onChange={(e) => setModalSetOff(e.target.value)}
                  />
                </div>
              </div>

              <div className="fo-form-row">
                <div className="fo-form-field">
                  <label>ITR Acknowledgement Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 992182910293812"
                    value={modalAck}
                    onChange={(e) => setModalAck(e.target.value)}
                  />
                </div>

                <div className="fo-form-field">
                  <label>Description / Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. Nifty option buying loss"
                    value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                  />
                </div>
              </div>

              <div className="fo-modal-footer">
                <button type="button" className="fo-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="fo-btn-submit" disabled={submitting}>
                  {submitting ? 'Recording...' : 'Record Carried Loss'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
