import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  X,
  Home,
  TrendingUp,
  CheckCircle2,
  Trash2,
  Building,
  Info
} from 'lucide-react';
import {
  fetchCapitalGainsExemptions,
  addCapitalGainsExemptionEntry,
  deleteCapitalGainsExemptionEntry,
  getCapitalGainsExemptionsCsvUrl,
  ExemptionsEvaluationResult,
  ExemptionEntry
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './CapitalGainsExemptionView.css';

interface CapitalGainsExemptionViewProps {
  accountId?: string;
  pan?: string;
}

export const CapitalGainsExemptionView: React.FC<CapitalGainsExemptionViewProps> = ({
  accountId = 'ALL',
  pan = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<ExemptionsEvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Simulation inputs
  const [ltcgInput, setLtcgInput] = useState<string>('8500000');
  const [netSalesInput, setNetSalesInput] = useState<string>('24000000');
  const [selectedPan, setSelectedPan] = useState<string>(pan || 'ALL');

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'54EC' | '54F_CGAS' | 'COMPARATOR'>('54EC');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalSection, setModalSection] = useState<'54EC' | '54F' | 'CGAS_1988'>('54EC');
  const [amount, setAmount] = useState<string>('1500000');
  const [invDate, setInvDate] = useState<string>(new Date().toISOString().substring(0, 10));
  const [issuerCode, setIssuerCode] = useState<string>('REC');
  const [propertyTitle, setPropertyTitle] = useState<string>('');
  const [acquisitionType, setAcquisitionType] = useState<string>('PURCHASE');
  const [bankName, setBankName] = useState<string>('State Bank of India');
  const [cgasType, setCgasType] = useState<string>('TYPE_B_TERM_DEPOSIT');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    const ltcgVal = parseFloat(ltcgInput) || 0;
    const netSalesVal = parseFloat(netSalesInput) || 0;

    fetchCapitalGainsExemptions(ltcgVal, netSalesVal, selectedPan, accountId)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to evaluate capital gains statutory exemptions.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [selectedPan, accountId]);

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return;

    setSubmitting(true);
    try {
      const payload: Partial<ExemptionEntry> = {
        section: modalSection,
        taxpayer_pan: selectedPan === 'ALL' ? 'ABCDE1234F' : selectedPan,
        investment_amount: amt,
        deposit_amount: amt,
        investment_date: invDate,
        deposit_date: invDate,
        notes: notes.trim()
      };

      if (modalSection === '54EC') {
        const issuerName =
          issuerCode === 'REC'
            ? 'Rural Electrification Corporation (REC 54EC Bonds)'
            : issuerCode === 'PFC'
            ? 'Power Finance Corporation (PFC 54EC Bonds)'
            : issuerCode === 'NHAI'
            ? 'National Highways Authority of India (NHAI 54EC Bonds)'
            : 'Indian Railway Finance Corporation (IRFC 54EC Bonds)';
        payload.issuer_code = issuerCode;
        payload.issuer_name = issuerName;
      } else if (modalSection === '54F') {
        payload.property_title = propertyTitle.trim() || 'Residential House Property';
        payload.acquisition_type = acquisitionType;
      } else if (modalSection === 'CGAS_1988') {
        payload.bank_name = bankName;
        payload.account_type = cgasType;
        payload.account_number = accountNumber.trim() || 'CGAS-NEW-01';
      }

      await addCapitalGainsExemptionEntry(payload);
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to record exemption entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!confirm('Are you sure you want to delete this statutory exemption record?')) return;
    try {
      await deleteCapitalGainsExemptionEntry(entryId);
      loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to delete entry.');
    }
  };

  const entries = data?.entries || [];
  const entries54ec = entries.filter(e => e.section === '54EC');
  const entries54f = entries.filter(e => e.section === '54F');
  const entriesCgas = entries.filter(e => e.section === 'CGAS_1988');

  return (
    <div className="cg-exemption-container">
      {/* ── Top Header & Actions ── */}
      <div className="cg-header">
        <div className="cg-header-left">
          <div className="cg-title-badge">
            <ShieldCheck size={16} />
            <span>Section 54F &amp; 54EC Capital Gains Shelter</span>
          </div>
          <h3>Capital Gains Exemption, Real Estate Rollover &amp; CGAS 1988</h3>
          <p className="cg-subtitle">
            Model statutory tax exemptions under Section 54EC (₹50L cap in notified REC/PFC/NHAI bonds), Section 54F
            (residential house property rollover with Budget 2023 ₹10 Cr cap), and track Capital Gains Account Scheme (CGAS) deposit deadlines.
          </p>
        </div>

        <div className="cg-header-actions">
          <a
            href={getCapitalGainsExemptionsCsvUrl(selectedPan)}
            download
            className="cg-btn cg-btn-secondary"
            title="Download CA-ready Section 54/54F Exemption Schedule in CSV"
          >
            <Download size={15} />
            <span>Export Exemption CSV</span>
          </a>

          <button
            className="cg-btn cg-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Record a new Section 54EC bond, Section 54F property, or CGAS deposit"
          >
            <Plus size={15} />
            <span>Record Exemption / Deposit</span>
          </button>
        </div>
      </div>

      {/* ── Simulation & Input Bar ── */}
      <form onSubmit={handleSimulate} className="cg-sim-bar">
        <div className="cg-sim-field">
          <label>LTCG to Shelter (INR):</label>
          <input
            type="number"
            step="50000"
            value={ltcgInput}
            onChange={(e) => setLtcgInput(e.target.value)}
            placeholder="e.g. 8500000"
          />
        </div>

        <div className="cg-sim-field">
          <label>Net Sales Consideration (INR):</label>
          <input
            type="number"
            step="100000"
            value={netSalesInput}
            onChange={(e) => setNetSalesInput(e.target.value)}
            placeholder="e.g. 24000000"
          />
        </div>

        <div className="cg-sim-field">
          <label>Taxpayer PAN:</label>
          <select value={selectedPan} onChange={(e) => setSelectedPan(e.target.value)}>
            <option value="ALL">All Family PANs</option>
            <option value="ABCDE1234F">Manvendra (ABCDE1234F)</option>
            <option value="BCDEF5678G">Nitu (BCDEF5678G)</option>
            <option value="CDEFG9012H">Minu (CDEFG9012H)</option>
          </select>
        </div>

        <button type="submit" className="cg-btn cg-btn-sim">
          <RefreshCw size={14} className={loading ? 'cg-spin' : ''} />
          <span>Recalculate Shelter</span>
        </button>
      </form>

      {error && (
        <div className="cg-alert cg-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="cg-loading-box">
          <RefreshCw size={28} className="cg-spin text-cyan-400" />
          <span>Evaluating Section 54EC headroom, Section 54F proportionate ratios &amp; CGAS deadlines...</span>
        </div>
      ) : data ? (
        <>
          {/* ── Top Summary Scorecards (4 Cards) ── */}
          <div className="cg-kpis-grid">
            <div className="cg-kpi-card">
              <span className="cg-kpi-lbl">Gross LTCG &amp; Baseline Tax</span>
              <span className="cg-kpi-val text-white font-mono">
                {formatCurrency(data.summary.gross_ltcg)}
              </span>
              <span className="cg-kpi-sub">
                Baseline Tax Liability (@ 13%): <strong className="text-rose-400 font-mono">{formatCurrency(data.summary.baseline_tax)}</strong>
              </span>
            </div>

            <div className="cg-kpi-card highlight-green">
              <span className="cg-kpi-lbl" style={{ color: '#34d399' }}>
                Total LTCG Tax Sheltered
              </span>
              <span className="cg-kpi-val text-emerald-400 font-mono">
                {formatCurrency(data.summary.total_tax_saved)}
              </span>
              <span className="cg-kpi-sub">
                {formatCurrency(data.summary.total_exempt_ltcg)} capital gains exempted ({data.summary.effective_tax_relief_pct}% relief)
              </span>
            </div>

            <div className="cg-kpi-card highlight-amber">
              <span className="cg-kpi-lbl" style={{ color: '#fbbf24' }}>
                Section 54EC Bond Headroom
              </span>
              <span className="cg-kpi-val text-amber-400 font-mono">
                {formatCurrency(data.section_54ec.remaining_headroom)}
              </span>
              <span className="cg-kpi-sub">
                Invested: {formatCurrency(data.section_54ec.invested_amount)} of ₹50 Lakh annual statutory cap
              </span>
            </div>

            <div className="cg-kpi-card highlight-cyan">
              <span className="cg-kpi-lbl" style={{ color: '#38bdf8' }}>
                CGAS 1988 Escrow Balance
              </span>
              <span className="cg-kpi-val text-cyan-400 font-mono">
                {formatCurrency(data.cgas_1988.unutilized_balance)}
              </span>
              <span className="cg-kpi-sub">
                Deposited: {formatCurrency(data.cgas_1988.total_deposited)} &middot; Utilized: {formatCurrency(data.cgas_1988.total_utilized)}
              </span>
            </div>
          </div>

          {/* ── Sub-Tabs Navigation ── */}
          <div className="cg-tabs-nav">
            <button
              type="button"
              className={`cg-tab-btn ${activeTab === '54EC' ? 'active' : ''}`}
              onClick={() => setActiveTab('54EC')}
            >
              <Building size={14} />
              <span>Section 54EC Capital Gains Bonds ({entries54ec.length})</span>
            </button>

            <button
              type="button"
              className={`cg-tab-btn ${activeTab === '54F_CGAS' ? 'active' : ''}`}
              onClick={() => setActiveTab('54F_CGAS')}
            >
              <Home size={14} />
              <span>Section 54F Real Estate &amp; CGAS 1988 ({entries54f.length + entriesCgas.length})</span>
            </button>

            <button
              type="button"
              className={`cg-tab-btn ${activeTab === 'COMPARATOR' ? 'active' : ''}`}
              onClick={() => setActiveTab('COMPARATOR')}
            >
              <TrendingUp size={14} />
              <span>3-Way Opportunity Cost &amp; Terminal Wealth</span>
            </button>
          </div>

          {/* ── TAB 1: Section 54EC Capital Gains Bonds ── */}
          {activeTab === '54EC' && (
            <div className="cg-tab-content">
              {/* Notified Issuers Showcase */}
              <div className="cg-section-card">
                <div className="cg-card-header">
                  <div className="cg-header-flex">
                    <div>
                      <h4>Notified Section 54EC Issuers &amp; Statutory Guidelines</h4>
                      <p className="cg-card-sub">
                        Section 54EC exempts long-term capital gains if invested within <strong>6 months</strong> from transfer date.
                        Statutory cap: <strong>₹50,00,000</strong> per financial year. Mandatory lock-in: <strong>5 years</strong>.
                      </p>
                    </div>
                    <div className="cg-stat-pill">
                      <span>Annual Coupon:</span>
                      <strong className="text-amber-400 font-mono">5.25% p.a.</strong>
                    </div>
                  </div>
                </div>

                <div className="cg-issuers-grid">
                  {data.section_54ec.notified_issuers.map((iss) => (
                    <div key={iss.issuer_code} className="cg-issuer-box">
                      <div className="cg-issuer-top">
                        <span className="cg-issuer-code">{iss.issuer_code}</span>
                        <span className="cg-issuer-rating">{iss.rating}</span>
                      </div>
                      <h5 className="cg-issuer-name">{iss.name}</h5>
                      <div className="cg-issuer-meta">
                        <div>
                          <span className="lbl">Payout:</span>
                          <span className="val">{iss.interest_frequency}</span>
                        </div>
                        <div>
                          <span className="lbl">Min / Max:</span>
                          <span className="val">{formatCurrency(iss.min_investment)} / {formatCurrency(iss.max_investment)}</span>
                        </div>
                        <div>
                          <span className="lbl">Mode:</span>
                          <span className="val">{iss.application_mode}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active 54EC Investments Table */}
              <div className="cg-section-card mt-4">
                <div className="cg-card-header">
                  <h4>Active Section 54EC Bond Holdings</h4>
                </div>

                <div className="cg-table-wrap">
                  <table className="cg-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Issuer</th>
                        <th>Taxpayer PAN</th>
                        <th className="text-right">Investment Amount</th>
                        <th className="text-center">Coupon Rate</th>
                        <th className="text-right">Annual Interest</th>
                        <th className="text-center">Investment Date</th>
                        <th className="text-center">5-Year Lock-in Maturity</th>
                        <th className="text-center">Status</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries54ec.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="cg-empty-cell">
                            No Section 54EC bond investments recorded yet. Click "Record Exemption / Deposit" above to allocate.
                          </td>
                        </tr>
                      ) : (
                        entries54ec.map((e) => (
                          <tr key={e.entry_id}>
                            <td className="font-mono text-xs text-zinc-400">{e.entry_id}</td>
                            <td>
                              <span className="font-semibold text-white">{e.issuer_name}</span>
                              {e.folio_or_cert_no && (
                                <span className="block text-[11px] text-zinc-500 font-mono">Folio: {e.folio_or_cert_no}</span>
                              )}
                            </td>
                            <td className="font-mono text-xs">{e.taxpayer_pan}</td>
                            <td className="text-right font-mono font-bold text-white">
                              {formatCurrency(e.investment_amount || 0)}
                            </td>
                            <td className="text-center font-mono text-amber-400">{e.coupon_rate_pct}%</td>
                            <td className="text-right font-mono text-emerald-400">
                              {formatCurrency(e.annual_interest || 0)}
                            </td>
                            <td className="text-center font-mono text-xs text-zinc-400">{e.investment_date}</td>
                            <td className="text-center font-mono text-xs text-zinc-300">
                              {e.lockin_maturity_date}
                            </td>
                            <td className="text-center">
                              <span className="cg-badge cg-badge-locked">{e.status}</span>
                            </td>
                            <td className="text-center">
                              <button
                                className="cg-action-icon"
                                onClick={() => handleDeleteEntry(e.entry_id)}
                                title="Delete bond entry"
                              >
                                <Trash2 size={14} className="text-rose-400" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: Section 54F Real Estate & CGAS 1988 ── */}
          {activeTab === '54F_CGAS' && (
            <div className="cg-tab-content">
              {/* Section 54F Formula & Ratio Card */}
              <div className="cg-section-card">
                <div className="cg-card-header">
                  <h4>Section 54F Statutory Proportionate Rollover Calculator</h4>
                  <p className="cg-card-sub">
                    Reinvest net sales consideration from equity/mutual fund sales into one residential house in India.
                    Statutory formula: <code className="text-cyan-400">Exemption = Remaining LTCG &times; (New House Cost / Net Consideration)</code>.
                    Budget 2023 Statutory Cap: <strong className="text-amber-400">₹10,00,00,000 (₹10 Cr)</strong>.
                  </p>
                </div>

                <div className="cg-54f-stats-grid">
                  <div className="cg-stat-box">
                    <span className="lbl">Net Consideration:</span>
                    <span className="val font-mono">{formatCurrency(data.inputs.net_sales_consideration)}</span>
                  </div>
                  <div className="cg-stat-box">
                    <span className="lbl">Total House Cost + CGAS:</span>
                    <span className="val font-mono text-cyan-400">{formatCurrency(data.section_54f.effective_total_cost_new_house)}</span>
                  </div>
                  <div className="cg-stat-box">
                    <span className="lbl">Reinvestment Ratio:</span>
                    <span className="val font-mono text-amber-400">{data.section_54f.reinvestment_ratio_pct}%</span>
                  </div>
                  <div className="cg-stat-box highlight">
                    <span className="lbl">Section 54F Exemption:</span>
                    <span className="val font-mono text-emerald-400 font-bold">{formatCurrency(data.section_54f.exempt_capital_gain)}</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="cg-progress-wrap mt-4">
                  <div className="cg-progress-lbl">
                    <span>Reinvestment Coverage:</span>
                    <span className="font-mono">{data.section_54f.reinvestment_ratio_pct}%</span>
                  </div>
                  <div className="cg-progress-bar">
                    <div
                      className="cg-progress-fill"
                      style={{ width: `${Math.min(100, data.section_54f.reinvestment_ratio_pct)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* CGAS 1988 Compliance Accounts */}
              <div className="cg-section-card mt-4">
                <div className="cg-card-header">
                  <div className="cg-header-flex">
                    <div>
                      <h4>Capital Gains Account Scheme (CGAS 1988) Escrow Accounts</h4>
                      <p className="cg-card-sub">
                        Unutilized consideration must be deposited before ITR Section 139(1) deadline (31st July) to claim Section 54F.
                        Must be utilized within 2 years (purchase) or 3 years (construction).
                      </p>
                    </div>
                  </div>
                </div>

                <div className="cg-table-wrap">
                  <table className="cg-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Bank &amp; Account</th>
                        <th>Account Type</th>
                        <th className="text-right">Deposited</th>
                        <th className="text-right">Utilized</th>
                        <th className="text-right">Unutilized Balance</th>
                        <th className="text-center">Deposit Date</th>
                        <th className="text-center">3-Year Deadline</th>
                        <th className="text-center">Days Remaining</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entriesCgas.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="cg-empty-cell">
                            No CGAS 1988 escrow accounts recorded.
                          </td>
                        </tr>
                      ) : (
                        entriesCgas.map((c) => {
                          const isExpired = (c.days_remaining_to_utilize || 0) <= 0;
                          return (
                            <tr key={c.entry_id}>
                              <td className="font-mono text-xs text-zinc-400">{c.entry_id}</td>
                              <td>
                                <span className="font-semibold text-white">{c.bank_name}</span>
                                <span className="block text-[11px] text-zinc-500 font-mono">A/C: {c.account_number}</span>
                              </td>
                              <td className="text-xs">{c.account_type?.replace(/_/g, ' ')}</td>
                              <td className="text-right font-mono font-bold text-white">
                                {formatCurrency(c.deposit_amount || 0)}
                              </td>
                              <td className="text-right font-mono text-emerald-400">
                                {formatCurrency(c.amount_utilized || 0)}
                              </td>
                              <td className="text-right font-mono text-cyan-400 font-bold">
                                {formatCurrency((c.deposit_amount || 0) - (c.amount_utilized || 0))}
                              </td>
                              <td className="text-center font-mono text-xs">{c.deposit_date}</td>
                              <td className="text-center font-mono text-xs">{c.utilization_deadline}</td>
                              <td className="text-center font-mono">
                                <span className={`cg-deadline-pill ${isExpired ? 'expired' : ''}`}>
                                  {c.days_remaining_to_utilize} days left
                                </span>
                              </td>
                              <td className="text-center">
                                <button
                                  className="cg-action-icon"
                                  onClick={() => handleDeleteEntry(c.entry_id)}
                                  title="Delete CGAS record"
                                >
                                  <Trash2 size={14} className="text-rose-400" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Acquired 54F Properties Table */}
              <div className="cg-section-card mt-4">
                <div className="cg-card-header">
                  <h4>Acquired Section 54F Residential Properties</h4>
                </div>

                <div className="cg-table-wrap">
                  <table className="cg-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Property Title</th>
                        <th>Type</th>
                        <th className="text-right">Acquisition Cost</th>
                        <th className="text-center">Acquisition Date</th>
                        <th className="text-center">3-Year Lock-in Expiry</th>
                        <th>Developer / Builder</th>
                        <th className="text-center">Status</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries54f.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="cg-empty-cell">
                            No Section 54F residential properties recorded.
                          </td>
                        </tr>
                      ) : (
                        entries54f.map((p) => (
                          <tr key={p.entry_id}>
                            <td className="font-mono text-xs text-zinc-400">{p.entry_id}</td>
                            <td className="font-semibold text-white">{p.property_title}</td>
                            <td className="text-xs">{p.acquisition_type}</td>
                            <td className="text-right font-mono font-bold text-white">
                              {formatCurrency(p.investment_amount || 0)}
                            </td>
                            <td className="text-center font-mono text-xs">{p.investment_date}</td>
                            <td className="text-center font-mono text-xs text-amber-400">{p.lockin_maturity_date}</td>
                            <td className="text-xs text-zinc-400">{p.seller_or_builder || '—'}</td>
                            <td className="text-center">
                              <span className="cg-badge cg-badge-locked">{p.status}</span>
                            </td>
                            <td className="text-center">
                              <button
                                className="cg-action-icon"
                                onClick={() => handleDeleteEntry(p.entry_id)}
                                title="Delete property record"
                              >
                                <Trash2 size={14} className="text-rose-400" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: 3-Way Opportunity Cost & Terminal Wealth ── */}
          {activeTab === 'COMPARATOR' && (
            <div className="cg-tab-content">
              {/* Assumptions Strip */}
              <div className="cg-assumptions-strip">
                <div className="cg-assump-item">
                  <span className="lbl">Equity Compounding:</span>
                  <span className="val text-cyan-400">12.0% CAGR</span>
                </div>
                <div className="cg-assump-item">
                  <span className="lbl">54EC Bond Coupon:</span>
                  <span className="val text-amber-400">5.25% p.a. (3.68% Post-Tax)</span>
                </div>
                <div className="cg-assump-item">
                  <span className="lbl">Real Estate Appreciation:</span>
                  <span className="val text-emerald-400">8.0% CAGR</span>
                </div>
                <div className="cg-assump-item">
                  <span className="lbl">Net Rental Yield:</span>
                  <span className="val text-emerald-400">2.5% p.a.</span>
                </div>
              </div>

              {/* 3 Strategy Bento Cards */}
              <div className="cg-strategy-grid">
                {data.opportunity_cost_comparison.strategies.map((strat, idx) => (
                  <div key={strat.strategy_id} className={`cg-strat-card ${idx === 0 ? 'strat-equity' : idx === 1 ? 'strat-bond' : 'strat-re'}`}>
                    <div className="cg-strat-header">
                      <span className="cg-strat-tag">Option {String.fromCharCode(65 + idx)}</span>
                      <h4 className="cg-strat-title">{strat.title}</h4>
                    </div>

                    <div className="cg-strat-metrics">
                      <div className="cg-strat-metric-row">
                        <span>Upfront Tax Paid:</span>
                        <span className={`font-mono font-bold ${strat.tax_paid_upfront > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {strat.tax_paid_upfront > 0 ? `-${formatCurrency(strat.tax_paid_upfront)}` : '₹0.00 (100% Tax Free)'}
                        </span>
                      </div>
                      <div className="cg-strat-metric-row">
                        <span>Capital Deployed:</span>
                        <span className="font-mono text-white font-bold">{formatCurrency(strat.capital_deployed)}</span>
                      </div>
                    </div>

                    <div className="cg-strat-terminal-box">
                      <div className="cg-terminal-row">
                        <span>5-Year Terminal Wealth:</span>
                        <span className="val font-mono font-bold text-white">{formatCurrency(strat.wealth_5y)}</span>
                      </div>
                      <div className="cg-terminal-row">
                        <span>10-Year Terminal Wealth:</span>
                        <span className="val font-mono font-bold text-emerald-400 text-base">{formatCurrency(strat.wealth_10y)}</span>
                      </div>
                    </div>

                    <div className="cg-strat-pro-con">
                      <div className="pro">
                        <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                        <span>{strat.pros}</span>
                      </div>
                      <div className="con">
                        <Info size={13} className="text-amber-400 shrink-0 mt-0.5" />
                        <span>{strat.cons}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* ── Record Exemption Modal ── */}
      {isModalOpen && (
        <div className="cg-modal-overlay">
          <div className="cg-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="cg-modal-box">
            <div className="cg-modal-header">
              <div>
                <h4>Record Statutory Capital Gains Exemption / Deposit</h4>
                <p>Select Section 54EC Bonds, Section 54F Property, or CGAS 1988 Escrow Account</p>
              </div>
              <button className="cg-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateEntry} className="cg-modal-form">
              <div className="cg-form-field">
                <label>Statutory Exemption Category</label>
                <div className="cg-sec-toggle-row">
                  <button
                    type="button"
                    className={`cg-sec-btn ${modalSection === '54EC' ? 'active' : ''}`}
                    onClick={() => {
                      setModalSection('54EC');
                      setAmount('2500000');
                    }}
                  >
                    Section 54EC Bonds
                  </button>
                  <button
                    type="button"
                    className={`cg-sec-btn ${modalSection === '54F' ? 'active' : ''}`}
                    onClick={() => {
                      setModalSection('54F');
                      setAmount('15000000');
                    }}
                  >
                    Section 54F Property
                  </button>
                  <button
                    type="button"
                    className={`cg-sec-btn ${modalSection === 'CGAS_1988' ? 'active' : ''}`}
                    onClick={() => {
                      setModalSection('CGAS_1988');
                      setAmount('3500000');
                    }}
                  >
                    CGAS 1988 Escrow
                  </button>
                </div>
              </div>

              <div className="cg-form-row">
                <div className="cg-form-field">
                  <label>Amount (INR)</label>
                  <input
                    type="number"
                    min="10000"
                    step="10000"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>

                <div className="cg-form-field">
                  <label>Transaction / Deposit Date</label>
                  <input
                    type="date"
                    required
                    value={invDate}
                    onChange={(e) => setInvDate(e.target.value)}
                  />
                </div>
              </div>

              {modalSection === '54EC' && (
                <div className="cg-form-field">
                  <label>Notified Bond Issuer</label>
                  <select value={issuerCode} onChange={(e) => setIssuerCode(e.target.value)}>
                    <option value="REC">Rural Electrification Corp (REC 54EC Bonds) - 5.25%</option>
                    <option value="PFC">Power Finance Corp (PFC 54EC Bonds) - 5.25%</option>
                    <option value="NHAI">National Highways Authority of India (NHAI 54EC Bonds) - 5.25%</option>
                    <option value="IRFC">Indian Railway Finance Corp (IRFC 54EC Bonds) - 5.25%</option>
                  </select>
                </div>
              )}

              {modalSection === '54F' && (
                <div className="cg-form-row">
                  <div className="cg-form-field">
                    <label>Property Title / Address</label>
                    <input
                      type="text"
                      placeholder="e.g. Sobha Windsor Apt #102, Whitefield"
                      required
                      value={propertyTitle}
                      onChange={(e) => setPropertyTitle(e.target.value)}
                    />
                  </div>
                  <div className="cg-form-field">
                    <label>Acquisition Type</label>
                    <select value={acquisitionType} onChange={(e) => setAcquisitionType(e.target.value)}>
                      <option value="PURCHASE">Purchase of Ready/Under-Construction House (2 Years)</option>
                      <option value="CONSTRUCTION">Self-Construction / Villa Development (3 Years)</option>
                    </select>
                  </div>
                </div>
              )}

              {modalSection === 'CGAS_1988' && (
                <>
                  <div className="cg-form-row">
                    <div className="cg-form-field">
                      <label>Authorized Bank</label>
                      <select value={bankName} onChange={(e) => setBankName(e.target.value)}>
                        <option value="State Bank of India">State Bank of India</option>
                        <option value="HDFC Bank">HDFC Bank</option>
                        <option value="ICICI Bank">ICICI Bank</option>
                        <option value="Bank of Baroda">Bank of Baroda</option>
                        <option value="Punjab National Bank">Punjab National Bank</option>
                      </select>
                    </div>
                    <div className="cg-form-field">
                      <label>Account Type</label>
                      <select value={cgasType} onChange={(e) => setCgasType(e.target.value)}>
                        <option value="TYPE_B_TERM_DEPOSIT">Type B: Term Deposit (Higher Yield)</option>
                        <option value="TYPE_A_SAVINGS">Type A: Savings Deposit (Liquid Withdrawals)</option>
                      </select>
                    </div>
                  </div>
                  <div className="cg-form-field">
                    <label>CGAS Account Number</label>
                    <input
                      type="text"
                      placeholder="e.g. 5010082910394"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className="cg-form-field">
                <label>Notes / Asset Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Funded from LTCG on commercial plot sale in Gurgaon"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="cg-modal-footer">
                <button type="button" className="cg-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="cg-btn-submit" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Exemption Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
