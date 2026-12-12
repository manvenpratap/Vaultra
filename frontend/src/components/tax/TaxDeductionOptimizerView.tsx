import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  AlertCircle,
  Plus,
  Trash2,
  RefreshCw,
  Clock,
  X,
  Scale,
  Layers,
  Unlock,
  Lock
} from 'lucide-react';
import {
  fetchTaxDeductionsOptimizer,
  logTaxDeductionEntry,
  deleteTaxDeductionEntry,
  TaxDeductionOptimizerResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './TaxDeductionOptimizerView.css';
import { notifyAppError } from '../../context/AppModalContext';

interface TaxDeductionOptimizerViewProps {
  fy: string;
  pan?: string;
}

export const TaxDeductionOptimizerView: React.FC<TaxDeductionOptimizerViewProps> = ({
  fy,
  pan = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<TaxDeductionOptimizerResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Income slider for live regime comparison
  const [income, setIncome] = useState<number>(1800000);

  // ELSS lot filter
  const [elssFilter, setElssFilter] = useState<'ALL' | 'LOCKED' | 'UNLOCKED'>('ALL');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [modalSection, setModalSection] = useState<'80C' | '80CCD_1B' | '80D'>('80C');
  const [modalCategory, setModalCategory] = useState<string>('PPF');
  const [modalDesc, setModalDesc] = useState<string>('');
  const [modalAmount, setModalAmount] = useState<string>('');
  const [modalInstitution, setModalInstitution] = useState<string>('');
  const [modalReceiptRef, setModalReceiptRef] = useState<string>('');

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchTaxDeductionsOptimizer(fy, pan, income)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to compute tax deduction optimization.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [fy, pan, income]);

  const handleAddDeduction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(modalAmount);
    if (isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    try {
      await logTaxDeductionEntry({
        financial_year: fy,
        section: modalSection,
        category: modalCategory,
        description: modalDesc.trim() || `${modalCategory} Contribution`,
        amount: amt,
        institution: modalInstitution.trim(),
        receipt_ref: modalReceiptRef.trim(),
        taxpayer_pan: pan !== 'ALL' ? pan : ''
      });
      setIsModalOpen(false);
      setModalAmount('');
      setModalDesc('');
      setModalInstitution('');
      setModalReceiptRef('');
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to log tax deduction receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDeduction = async (entryId: string) => {
    if (!confirm('Are you sure you want to delete this deduction receipt?')) return;
    try {
      await deleteTaxDeductionEntry(entryId);
      loadData();
    } catch (err: any) {
      notifyAppError(err?.message || 'Failed to delete deduction entry.');
    }
  };

  const sec80c = data?.section_80c;
  const sec80ccd = data?.section_80ccd_1b;
  const sec80d = data?.section_80d;
  const regime = data?.regime_comparison;

  const filteredElssLots = (data?.elss_lots || []).filter(l => {
    if (elssFilter === 'LOCKED') return l.is_locked;
    if (elssFilter === 'UNLOCKED') return !l.is_locked;
    return true;
  });

  return (
    <div className="ded-optimizer-container">
      {/* ── Top Header & Actions ── */}
      <div className="ded-header">
        <div className="ded-header-left">
          <div className="ded-title-badge">
            <ShieldCheck size={16} />
            <span>Section 80C, 80CCD &amp; 80D Statutory Optimization</span>
          </div>
          <h3>Tax Deduction Optimizer &amp; ELSS 3-Year Lock-in Rebalancer</h3>
          <p className="ded-subtitle">
            Maximize allowable deductions under Chapter VI-A (₹1.5L 80C, ₹50k NPS 80CCD, ₹75k 80D),
            track mandatory 36-month ELSS lock-in release dates, and discover high-alpha Direct tax-saving allocations.
          </p>
        </div>

        <div className="ded-header-actions">
          <div className="ded-income-box">
            <span className="ded-income-lbl">Annual Gross Income:</span>
            <div className="ded-income-input-wrap">
              <span className="ded-currency-symbol">₹</span>
              <input
                type="number"
                step="50000"
                min="300000"
                max="10000000"
                value={income}
                onChange={(e) => setIncome(Number(e.target.value))}
                className="ded-income-input"
              />
            </div>
          </div>

          <button
            className="ded-btn ded-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Log new PPF, EPF, NPS, or Health Insurance receipt"
          >
            <Plus size={15} />
            <span>Log Deduction Receipt</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="ded-alert ded-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="ded-loading-box">
          <RefreshCw size={28} className="ded-spin text-emerald-400" />
          <span>Analyzing Chapter VI-A statutory deduction limits and regime efficiency...</span>
        </div>
      ) : data ? (
        <>
          {/* ── Deduction Headroom Progress Cards (3 Columns) ── */}
          <div className="ded-meters-grid">
            {/* Section 80C Card */}
            <div className="ded-meter-card">
              <div className="ded-meter-top">
                <span className="ded-meter-title">Section 80C Cap</span>
                <span className="ded-meter-limit">Limit: ₹1,50,000</span>
              </div>

              <div className="ded-meter-hero">
                <span className="ded-meter-val text-emerald-400">
                  {formatCurrency(sec80c?.statutory_allowed || 0)}
                </span>
                <span className="ded-meter-pct">{sec80c?.compliance_pct}% Claimed</span>
              </div>

              <div className="ded-progress-bar">
                <div
                  className="ded-progress-fill fill-green"
                  style={{ width: `${sec80c?.compliance_pct || 0}%` }}
                />
              </div>

              <div className="ded-meter-footer">
                <span>Remaining 80C Headroom:</span>
                <span className={`bold ${(sec80c?.remaining_headroom || 0) > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                  {formatCurrency(sec80c?.remaining_headroom || 0)}
                </span>
              </div>
            </div>

            {/* Section 80CCD(1B) NPS Card */}
            <div className="ded-meter-card">
              <div className="ded-meter-top">
                <span className="ded-meter-title">Section 80CCD(1B) NPS</span>
                <span className="ded-meter-limit">Limit: ₹50,000 (Tier-1)</span>
              </div>

              <div className="ded-meter-hero">
                <span className="ded-meter-val text-cyan-400">
                  {formatCurrency(sec80ccd?.statutory_allowed || 0)}
                </span>
                <span className="ded-meter-pct">
                  {Math.round(((sec80ccd?.statutory_allowed || 0) / 50000) * 100)}% Claimed
                </span>
              </div>

              <div className="ded-progress-bar">
                <div
                  className="ded-progress-fill fill-cyan"
                  style={{ width: `${Math.min(100, ((sec80ccd?.statutory_allowed || 0) / 50000) * 100)}%` }}
                />
              </div>

              <div className="ded-meter-footer">
                <span>Remaining NPS Headroom:</span>
                <span className={`bold ${(sec80ccd?.remaining_headroom || 0) > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                  {formatCurrency(sec80ccd?.remaining_headroom || 0)}
                </span>
              </div>
            </div>

            {/* Section 80D Health Insurance Card */}
            <div className="ded-meter-card">
              <div className="ded-meter-top">
                <span className="ded-meter-title">Section 80D Health Cover</span>
                <span className="ded-meter-limit">Limit: ₹75,000 (Family + Parents)</span>
              </div>

              <div className="ded-meter-hero">
                <span className="ded-meter-val text-violet-400">
                  {formatCurrency(sec80d?.statutory_allowed || 0)}
                </span>
                <span className="ded-meter-pct">{sec80d?.compliance_pct}% Claimed</span>
              </div>

              <div className="ded-progress-bar">
                <div
                  className="ded-progress-fill fill-violet"
                  style={{ width: `${sec80d?.compliance_pct || 0}%` }}
                />
              </div>

              <div className="ded-meter-footer">
                <span>Remaining 80D Headroom:</span>
                <span className={`bold ${(sec80d?.remaining_headroom || 0) > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                  {formatCurrency(sec80d?.remaining_headroom || 0)}
                </span>
              </div>
            </div>
          </div>

          {/* ── Old vs New Tax Regime Comparator Card ── */}
          {regime && (
            <div className="ded-regime-card">
              <div className="ded-regime-header">
                <div className="ded-regime-badge">
                  <Scale size={16} />
                  <span>REGIME COMPARISON ADVISOR</span>
                </div>
                <div className={`ded-regime-verdict-pill ${regime.recommended_regime}`}>
                  {regime.headline}
                </div>
              </div>

              <p className="ded-regime-desc">{regime.description}</p>

              <div className="ded-regime-tables-wrap">
                <div className="ded-regime-box old-regime-box">
                  <div className="ded-regime-box-title">
                    <span>Old Tax Regime</span>
                    <span className="ded-regime-tag">Includes Chapter VI-A</span>
                  </div>
                  <div className="ded-regime-rows">
                    <div className="ded-regime-row">
                      <span>Standard Deduction:</span>
                      <span className="mono">{formatCurrency(regime.old_regime.standard_deduction)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Section 80C Deductions:</span>
                      <span className="mono text-emerald-400">{formatCurrency(regime.old_regime.section_80c_deduction)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Section 80CCD(1B) NPS:</span>
                      <span className="mono text-cyan-400">{formatCurrency(regime.old_regime.section_80ccd_1b_deduction)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Section 80D Health Insurance:</span>
                      <span className="mono text-violet-400">{formatCurrency(regime.old_regime.section_80d_deduction)}</span>
                    </div>
                    <div className="ded-regime-row total-row">
                      <span className="bold">Total Deductions Claimed:</span>
                      <span className="mono bold">{formatCurrency(regime.old_regime.total_deductions)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Net Taxable Income:</span>
                      <span className="mono">{formatCurrency(regime.old_regime.taxable_income)}</span>
                    </div>
                    <div className="ded-regime-row tax-highlight">
                      <span className="bold">Tax Payable (incl. Cess):</span>
                      <span className="mono bold text-amber-400">{formatCurrency(regime.old_regime.tax_payable)}</span>
                    </div>
                  </div>
                </div>

                <div className="ded-regime-box new-regime-box">
                  <div className="ded-regime-box-title">
                    <span>New Tax Regime (Sec 115BAC)</span>
                    <span className="ded-regime-tag">Budget 2024 Slabs</span>
                  </div>
                  <div className="ded-regime-rows">
                    <div className="ded-regime-row">
                      <span>Standard Deduction:</span>
                      <span className="mono">{formatCurrency(regime.new_regime.standard_deduction)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Chapter VI-A Deductions:</span>
                      <span className="mono text-zinc-500">Not Allowed</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>HRA / Home Loan Exemption:</span>
                      <span className="mono text-zinc-500">Not Allowed</span>
                    </div>
                    <div className="ded-regime-row total-row">
                      <span className="bold">Total Deductions:</span>
                      <span className="mono bold">{formatCurrency(regime.new_regime.total_deductions)}</span>
                    </div>
                    <div className="ded-regime-row">
                      <span>Net Taxable Income:</span>
                      <span className="mono">{formatCurrency(regime.new_regime.taxable_income)}</span>
                    </div>
                    <div className="ded-regime-row tax-highlight">
                      <span className="bold">Tax Payable (incl. Cess):</span>
                      <span className="mono bold text-cyan-400">{formatCurrency(regime.new_regime.tax_payable)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ded-breakeven-banner">
                <span>Break-even Chapter VI-A Deductions needed for Old Regime to win:</span>
                <span className="mono bold text-amber-400">
                  {formatCurrency(regime.breakeven_deductions_needed_for_old)}
                </span>
              </div>
            </div>
          )}

          {/* ── Recommended 31st March Direct ELSS Allocations ── */}
          {data.recommended_elss_allocations.length > 0 && (
            <div className="ded-table-card">
              <div className="ded-card-header">
                <div className="ded-card-title-stack">
                  <div className="ded-card-title-flex">
                    <ShieldCheck size={16} className="text-amber-400" />
                    <h4>Recommended Direct ELSS Allocations (Exhaust Remaining 80C Cap)</h4>
                  </div>
                  <span className="ded-card-sub">
                    Statutory allocation of remaining ₹{sec80c?.remaining_headroom?.toLocaleString('en-IN')} headroom across top-quartile Direct ELSS schemes
                  </span>
                </div>
              </div>

              <div className="ded-table-wrap">
                <table className="ded-table">
                  <thead>
                    <tr>
                      <th>Direct ELSS Scheme</th>
                      <th>Category &amp; AMC</th>
                      <th className="text-center">Weight</th>
                      <th className="text-right">Recommended Lump-Sum</th>
                      <th className="text-right">Monthly SIP</th>
                      <th className="text-right">3Y CAGR</th>
                      <th className="text-right">5Y CAGR</th>
                      <th className="text-right">Expense Ratio (TER)</th>
                      <th>Investment Rationale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recommended_elss_allocations.map((rec) => (
                      <tr key={rec.isin}>
                        <td>
                          <div className="ded-scheme-cell">
                            <span className="font-semibold text-white">{rec.scheme_name}</span>
                            <span className="ded-isin mono">{rec.isin}</span>
                          </div>
                        </td>
                        <td>
                          <span className="ded-tag">{rec.category}</span>
                          <span className="text-zinc-400 text-xs block mt-1">{rec.amc}</span>
                        </td>
                        <td className="text-center font-mono font-semibold">{rec.weight_pct}%</td>
                        <td className="text-right font-mono font-bold text-emerald-400">
                          {formatCurrency(rec.recommended_lump_sum)}
                        </td>
                        <td className="text-right font-mono text-cyan-400">
                          {formatCurrency(rec.recommended_monthly_sip)}
                        </td>
                        <td className="text-right font-mono text-emerald-400 font-semibold">+{rec.cagr_3y}%</td>
                        <td className="text-right font-mono text-emerald-400 font-semibold">+{rec.cagr_5y}%</td>
                        <td className="text-right font-mono text-zinc-300">{rec.expense_ratio_pct}%</td>
                        <td className="ded-notes-cell">
                          <span className="text-zinc-400 text-xs">{rec.rationale}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── 3-Year Mandatory ELSS Lock-in Maturity Calendar ── */}
          <div className="ded-table-card">
            <div className="ded-card-header">
              <div className="ded-card-title-stack">
                <div className="ded-card-title-flex">
                  <Clock size={16} className="text-cyan-400" />
                  <h4>ELSS 3-Year Lock-in Maturity Calendar ({data.elss_lots.length} Lots)</h4>
                </div>
                <span className="ded-card-sub">
                  Track individual 36-month lock-in periods; unlocked units can be redeemed tax-free under Section 112A annual ₹1.25L exemption
                </span>
              </div>

              <div className="ded-filters-pills">
                <button
                  className={`ded-filter-pill ${elssFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setElssFilter('ALL')}
                >
                  All ({data.elss_lots.length})
                </button>
                <button
                  className={`ded-filter-pill ${elssFilter === 'LOCKED' ? 'active' : ''}`}
                  onClick={() => setElssFilter('LOCKED')}
                >
                  <Lock size={12} /> Locked ({data.elss_lots.filter(l => l.is_locked).length})
                </button>
                <button
                  className={`ded-filter-pill ${elssFilter === 'UNLOCKED' ? 'active' : ''}`}
                  onClick={() => setElssFilter('UNLOCKED')}
                >
                  <Unlock size={12} /> Unlocked ({data.elss_lots.filter(l => !l.is_locked).length})
                </button>
              </div>
            </div>

            <div className="ded-table-wrap">
              <table className="ded-table">
                <thead>
                  <tr>
                    <th>Scheme Name</th>
                    <th>Purchase Date</th>
                    <th>Unlock Date</th>
                    <th className="text-center">Days to Unlock</th>
                    <th className="text-right">Units</th>
                    <th className="text-right">Invested</th>
                    <th className="text-right">Current Value</th>
                    <th className="text-right">Unrealized Gain</th>
                    <th>Lock-in Status</th>
                    <th>Harvest Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredElssLots.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="ded-empty-cell">
                        No ELSS investment lots matching the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredElssLots.map((lot) => (
                      <tr key={lot.lot_id}>
                        <td>
                          <div className="ded-scheme-cell">
                            <span className="font-semibold text-white">{lot.scheme_name}</span>
                            <span className="ded-isin mono">Folio: {lot.folio_number}</span>
                          </div>
                        </td>
                        <td className="font-mono text-zinc-400">{lot.purchase_date}</td>
                        <td className="font-mono font-semibold text-white">{lot.unlock_date_label}</td>
                        <td className="text-center font-mono">
                          {lot.is_locked ? (
                            <span className="ded-lock-pill locked">
                              {lot.days_remaining_in_lockin} days
                            </span>
                          ) : (
                            <span className="ded-lock-pill unlocked">
                              Unlocked
                            </span>
                          )}
                        </td>
                        <td className="text-right font-mono">{lot.units}</td>
                        <td className="text-right font-mono">{formatCurrency(lot.invested_amount)}</td>
                        <td className="text-right font-mono font-semibold text-white">
                          {formatCurrency(lot.current_value)}
                        </td>
                        <td className={`text-right font-mono font-bold ${lot.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {lot.unrealized_pnl >= 0 ? '+' : ''}{formatCurrency(lot.unrealized_pnl)} ({lot.unrealized_pnl_pct}%)
                        </td>
                        <td>
                          <span className={`ded-status-badge ${lot.status.toLowerCase()}`}>
                            {lot.is_locked ? '3Y LOCKED' : 'UNLOCKED'}
                          </span>
                        </td>
                        <td className="ded-notes-cell">
                          <span className="text-zinc-400 text-xs">{lot.recommendation}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Logged Deductions Table (EPF, PPF, Life Insurance, NPS, 80D) ── */}
          <div className="ded-table-card">
            <div className="ded-card-header">
              <div className="ded-card-title-stack">
                <div className="ded-card-title-flex">
                  <Layers size={16} className="text-emerald-400" />
                  <h4>Logged Chapter VI-A Deduction Receipts</h4>
                </div>
                <span className="ded-card-sub">
                  Recorded tax deduction receipts verified against Form 16 Part B
                </span>
              </div>
              <button className="ded-btn-mini" onClick={() => setIsModalOpen(true)}>
                <Plus size={13} /> Add Receipt
              </button>
            </div>

            <div className="ded-table-wrap">
              <table className="ded-table">
                <thead>
                  <tr>
                    <th>Section</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Institution / Issuer</th>
                    <th>Receipt / Policy Ref</th>
                    <th className="text-right">Amount (₹)</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...(sec80c?.items || []),
                    ...(sec80ccd?.items || []),
                    ...(sec80d?.items || [])
                  ].map((item, idx) => (
                    <tr key={item.entry_id || idx}>
                      <td>
                        <span className="ded-sec-badge">{item.category?.includes('HEALTH') || item.category === 'PREVENTIVE_CHECKUP' ? '80D' : item.category === 'NPS_TIER_1' ? '80CCD(1B)' : '80C'}</span>
                      </td>
                      <td>
                        <span className="ded-tag">{item.category}</span>
                      </td>
                      <td className="font-semibold text-white">{item.label}</td>
                      <td className="text-zinc-400 text-xs">{item.institution || '-'}</td>
                      <td className="font-mono text-zinc-400 text-xs">{item.receipt_ref || '-'}</td>
                      <td className="text-right font-mono font-bold text-emerald-400">
                        {formatCurrency(item.amount)}
                      </td>
                      <td className="text-right">
                        {item.entry_id && (
                          <button
                            className="ded-delete-btn"
                            onClick={() => handleDeleteDeduction(item.entry_id!)}
                            title="Delete deduction entry"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* ── Log Tax Deduction Receipt Modal ── */}
      {isModalOpen && (
        <div className="ded-modal-overlay">
          <div role="presentation" className="ded-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="ded-modal-box">
            <div className="ded-modal-header">
              <div>
                <h4>Log Chapter VI-A Tax Deduction Receipt</h4>
                <p>Record verified payment receipts for PPF, EPF, NPS, Life Insurance, or Health Insurance.</p>
              </div>
              <button className="ded-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddDeduction} className="ded-modal-form">
              <div className="ded-form-row">
                <div className="ded-form-field">
                  <label>Statutory Tax Section</label>
                  <select
                    value={modalSection}
                    onChange={(e) => {
                      const sec = e.target.value as any;
                      setModalSection(sec);
                      if (sec === '80C') setModalCategory('PPF');
                      else if (sec === '80CCD_1B') setModalCategory('NPS_TIER_1');
                      else if (sec === '80D') setModalCategory('HEALTH_INSURANCE_SELF');
                    }}
                  >
                    <option value="80C">Section 80C (₹1.5 Lakh Limit)</option>
                    <option value="80CCD_1B">Section 80CCD(1B) NPS (₹50k Limit)</option>
                    <option value="80D">Section 80D Health Insurance (₹75k Limit)</option>
                  </select>
                </div>

                <div className="ded-form-field">
                  <label>Investment / Expense Category</label>
                  {modalSection === '80C' && (
                    <select value={modalCategory} onChange={(e) => setModalCategory(e.target.value)}>
                      <option value="PPF">Public Provident Fund (PPF)</option>
                      <option value="EPF">Employees' Provident Fund (EPF)</option>
                      <option value="LIFE_INSURANCE">Life Insurance Premium (Term / LIC)</option>
                      <option value="HOME_LOAN_PRINCIPAL">Home Loan Principal Repayment</option>
                      <option value="CHILDREN_TUITION">Children Tuition Fees</option>
                      <option value="SSY_NSC">Sukanya Samriddhi / NSC</option>
                      <option value="TAX_FD">5-Year Tax Saver Fixed Deposit</option>
                    </select>
                  )}
                  {modalSection === '80CCD_1B' && (
                    <select value={modalCategory} onChange={(e) => setModalCategory(e.target.value)}>
                      <option value="NPS_TIER_1">NPS Tier-1 Voluntary Contribution</option>
                    </select>
                  )}
                  {modalSection === '80D' && (
                    <select value={modalCategory} onChange={(e) => setModalCategory(e.target.value)}>
                      <option value="HEALTH_INSURANCE_SELF">Health Insurance (Self / Family)</option>
                      <option value="HEALTH_INSURANCE_PARENTS">Health Insurance (Senior Parents)</option>
                      <option value="PREVENTIVE_CHECKUP">Preventive Health Checkup</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="ded-form-row">
                <div className="ded-form-field">
                  <label>Amount Paid (₹ INR)</label>
                  <input
                    type="number"
                    step="100"
                    min="1"
                    required
                    placeholder="e.g. 50000"
                    value={modalAmount}
                    onChange={(e) => setModalAmount(e.target.value)}
                  />
                </div>

                <div className="ded-form-field">
                  <label>Institution / Issuer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SBI, EPFO, HDFC Life, Care Health"
                    value={modalInstitution}
                    onChange={(e) => setModalInstitution(e.target.value)}
                  />
                </div>
              </div>

              <div className="ded-form-row">
                <div className="ded-form-field">
                  <label>Receipt / Policy / Account Ref</label>
                  <input
                    type="text"
                    placeholder="e.g. POL-991823 or PPF-A/C-0918"
                    value={modalReceiptRef}
                    onChange={(e) => setModalReceiptRef(e.target.value)}
                  />
                </div>

                <div className="ded-form-field">
                  <label>Notes / Description (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Annual term insurance premium"
                    value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                  />
                </div>
              </div>

              <div className="ded-modal-footer">
                <button type="button" className="ded-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ded-btn-submit" disabled={submitting}>
                  {submitting ? 'Recording...' : 'Record Tax Deduction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
