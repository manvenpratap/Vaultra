import React, { useState, useEffect } from 'react';
import { formatInrZero as formatINR } from '../../utils/formatters';
import {
  Percent,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Copy,
  Check,
  Building,
  Calendar,
  Sliders,
} from 'lucide-react';
import {
  getThinCapitalization94BList,
  runThinCapitalization94BAutoAudit,
  getThinCapitalization94BForm3CD30B,
  getThinCapitalization94BMemorandum,
  updateThinCapitalization94BFacility,
  ingestThinCapitalization94BFacility,
  deleteThinCapitalization94BFacility,
  getThinCapitalization94BCsvUrl,
  ThinCapAuditSummary,
  DebtFacility94B,
  CarryForwardYear94B,
  Form3CDClause30BResponse,
  ThinCapMemoResponse,
} from '../../utils/api';
import './ThinCapitalization94BSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab =
  | 'DEBT_FACILITIES_LEDGER'
  | 'EBITDA_SCRUBBER_SIMULATOR'
  | 'CARRY_FORWARD_AGING_MATRIX'
  | 'FORM_3CD_CLAUSE_30B'
  | 'BEPS_ACTION_4_MEMORANDUM';

export const ThinCapitalization94BSieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('DEBT_FACILITIES_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<ThinCapAuditSummary | null>(null);
  const [financialMetrics, setFinancialMetrics] = useState<any>(null);
  const [debtFacilities, setDebtFacilities] = useState<DebtFacility94B[]>([]);
  const [carryForwardHistory, setCarryForwardHistory] = useState<CarryForwardYear94B[]>([]);
  const [form3CDData, setForm3CDData] = useState<Form3CDClause30BResponse['data'] | null>(null);
  const [memoData, setMemoData] = useState<ThinCapMemoResponse['data'] | null>(null);
  const [copied3CD, setCopied3CD] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Modals & Editing
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingFacility, setEditingFacility] = useState<DebtFacility94B | null>(null);

  // Scrubber simulator state
  const [simulatedMetrics, setSimulatedMetrics] = useState({
    net_profit_before_tax_inr: 28000000.0,
    depreciation_inr: 8500000.0,
    amortization_inr: 3500000.0,
  });

  // Ingest form state
  const [formData, setFormData] = useState<Partial<DebtFacility94B>>({
    lender_name: 'Vaultra Global Capital LLC',
    lender_jurisdiction: 'United States',
    lender_category: 'NON_RESIDENT_ASSOCIATED_ENTERPRISE',
    relationship_type: 'DIRECT_AE_HOLDING_75_PERCENT',
    facility_type: 'SUBORDINATED_MEZZANINE_DEBT',
    principal_amount_inr: 50000000.0,
    interest_rate_pct: 9.5,
    interest_incurred_fy_inr: 4750000.0,
    is_ae_guaranteed_third_party: false,
    guarantor_ae_name: 'N/A',
    purpose: 'Quant research GPU clusters',
    status: 'ACTIVE_SERVICING',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getThinCapitalization94BList();
      if (res.status === 'success') {
        setSummary(res.summary);
        setFinancialMetrics(res.financial_metrics);
        setDebtFacilities(res.debt_facilities);
        setCarryForwardHistory(res.carry_forward_history);
        setSimulatedMetrics({
          net_profit_before_tax_inr: res.financial_metrics.net_profit_before_tax_inr,
          depreciation_inr: res.financial_metrics.depreciation_inr,
          amortization_inr: res.financial_metrics.amortization_inr,
        });
      }
    } catch (err) {
      console.error('Failed to load Section 94B data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchForm3CD = async () => {
    try {
      const res = await getThinCapitalization94BForm3CD30B();
      if (res.status === 'success') {
        setForm3CDData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Form 3CD Clause 30B:', err);
    }
  };

  const fetchMemo = async () => {
    try {
      const res = await getThinCapitalization94BMemorandum();
      if (res.status === 'success') {
        setMemoData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Section 94B memo:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_3CD_CLAUSE_30B') {
      fetchForm3CD();
    } else if (activeTab === 'BEPS_ACTION_4_MEMORANDUM') {
      fetchMemo();
    }
  }, [activeTab]);

  const handleAutoAudit = async () => {
    setRefreshing(true);
    try {
      await runThinCapitalization94BAutoAudit();
      await fetchData();
    } catch (err) {
      console.error('Auto audit failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveEditFacility = async () => {
    if (!editingFacility) return;
    try {
      await updateThinCapitalization94BFacility(editingFacility);
      setEditingFacility(null);
      await fetchData();
    } catch (err) {
      console.error('Failed to update facility:', err);
    }
  };

  const handleApplySimulatedMetrics = async () => {
    try {
      await updateThinCapitalization94BFacility({
        financial_metrics: simulatedMetrics,
      });
      await fetchData();
    } catch (err) {
      console.error('Failed to apply simulated metrics:', err);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestThinCapitalization94BFacility(formData);
      setShowAddModal(false);
      await fetchData();
    } catch (err) {
      console.error('Failed to add facility:', err);
    }
  };

  const handleDeleteFacility = async (facId: string) => {
    if (!(await requestAppConfirm(`Delete debt facility ${facId} from Section 94B ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteThinCapitalization94BFacility(facId);
      await fetchData();
    } catch (err) {
      console.error('Failed to delete facility:', err);
    }
  };

  const handleCopy3CD = () => {
    if (form3CDData) {
      navigator.clipboard.writeText(JSON.stringify(form3CDData, null, 2));
      setCopied3CD(true);
      setTimeout(() => setCopied3CD(false), 2500);
    }
  };

  const handleCopyMemo = () => {
    if (memoData?.memorandum_text) {
      navigator.clipboard.writeText(memoData.memorandum_text);
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 2500);
    }
  };

  if (loading && !summary) {
    return (
      <div className="thincap-loading">
        <RefreshCw className="spin-icon" size={24} />
        <span>Loading Section 94B Thin Capitalization Sieve...</span>
      </div>
    );
  }

  return (
    <div className="thincap-container">
      {/* Header */}
      <div className="thincap-header">
        <div className="thincap-title-group">
          <div className="thincap-icon-badge">
            <Percent size={24} className="accent-icon" />
          </div>
          <div>
            <div className="thincap-badge-row">
              <span className="badge badge-accent">OECD BEPS Action 4</span>
              <span className="badge badge-subtle">AY 2025-26 (FY 2024-25)</span>
              <span className="badge badge-highlight">30% EBITDA Cap</span>
              <span className="badge badge-gold">₹1Cr De Minimis</span>
            </div>
            <h1 className="thincap-title">Section 94B Thin Capitalization & Excess Interest Sieve</h1>
            <p className="thincap-subtitle">
              Enforces OECD BEPS Action 4 borrowing caps under Section 94B, limits non-resident AE interest deductions to
              30% of EBITDA, audits deemed AE debt guarantees, automates 8-year carry-forward absorption under Section 94B(4),
              and compiles Form 3CD Clause 30B tax audit schedules.
            </p>
          </div>
        </div>

        <div className="thincap-action-bar">
          <button
            className="btn btn-secondary"
            onClick={handleAutoAudit}
            disabled={refreshing}
            title="Re-run thin capitalization audit against 30% EBITDA ceiling"
          >
            <RefreshCw size={15} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Auditing...' : 'Run Audit'}</span>
          </button>
          <a
            className="btn btn-secondary"
            href={getThinCapitalization94BCsvUrl()}
            download
            title="Export complete Section 94B facilities and 8-year aging matrix as CSV"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </a>
          <button
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
            title="Add a new AE loan, ECB, or third-party guaranteed facility"
          >
            <Plus size={15} />
            <span>Add Facility</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      {summary && (
        <div className="thincap-kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Computed EBITDA (Sec 94B)</div>
            <div className="kpi-value">{formatINR(summary.computed_ebitda_inr)}</div>
            <div className="kpi-subtext">
              PBT: {formatINR(summary.net_profit_before_tax_inr)} | Deprec: {formatINR(summary.depreciation_inr)}
            </div>
          </div>

          <div className="kpi-card highlight-accent">
            <div className="kpi-label">30% Statutory EBITDA Cap</div>
            <div className="kpi-value">{formatINR(summary.statutory_ebitda_cap_30pct_inr)}</div>
            <div className="kpi-subtext">Maximum deductible AE borrowing expense</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Total AE / Deemed AE Interest</div>
            <div className="kpi-value">{formatINR(summary.total_ae_interest_inr)}</div>
            <div className="kpi-subtext">
              {summary.is_threshold_exceeded_1cr ? 'Threshold > ₹1Cr Breached (Triggered)' : 'Below ₹1Cr Threshold (Exempt)'}
            </div>
          </div>

          <div className={`kpi-card ${summary.current_year_disallowed_interest_inr > 0 ? 'alert-red' : 'status-clean'}`}>
            <div className="kpi-label">Current Disallowed Interest</div>
            <div className="kpi-value">{formatINR(summary.current_year_disallowed_interest_inr)}</div>
            <div className="kpi-subtext">
              {summary.current_year_disallowed_interest_inr > 0
                ? 'Disallowed under PGBP; carried forward'
                : '100% of current AE interest allowable'}
            </div>
          </div>

          <div className="kpi-card highlight-green">
            <div className="kpi-label">B/F Disallowed Interest Absorbed</div>
            <div className="kpi-value">{formatINR(summary.total_absorbed_brought_forward_interest_inr)}</div>
            <div className="kpi-subtext">
              Remaining Headroom: {formatINR(summary.unabsorbed_capacity_for_bf_interest_inr)}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Total Closing C/F Disallowed</div>
            <div className="kpi-value">{formatINR(summary.total_closing_carried_forward_disallowed_interest_inr)}</div>
            <div className="kpi-subtext">
              Available for offset in next 8 Assessment Years
            </div>
          </div>

          <div className="kpi-card highlight-gold">
            <div className="kpi-label">Total Allowable Finance Deduction</div>
            <div className="kpi-value">{formatINR(summary.total_allowable_finance_deduction_inr)}</div>
            <div className="kpi-subtext">
              Tax Shield Saved (at 25.17%): {formatINR(summary.tax_shield_saved_at_25pct_inr)}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="thincap-tabs">
        <button
          className={`tab-btn ${activeTab === 'DEBT_FACILITIES_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('DEBT_FACILITIES_LEDGER')}
        >
          <Building size={16} />
          <span>Debt Facilities &amp; AE Borrowings ({debtFacilities.length})</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'EBITDA_SCRUBBER_SIMULATOR' ? 'active' : ''}`}
          onClick={() => setActiveTab('EBITDA_SCRUBBER_SIMULATOR')}
        >
          <Sliders size={16} />
          <span>EBITDA Sensitivity Scrubber</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'CARRY_FORWARD_AGING_MATRIX' ? 'active' : ''}`}
          onClick={() => setActiveTab('CARRY_FORWARD_AGING_MATRIX')}
        >
          <Calendar size={16} />
          <span>8-Year Carry-Forward Matrix (Sec 94B(4))</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'FORM_3CD_CLAUSE_30B' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_3CD_CLAUSE_30B')}
        >
          <FileCheck2 size={16} />
          <span>Form 3CD Clause 30B Schedule</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'BEPS_ACTION_4_MEMORANDUM' ? 'active' : ''}`}
          onClick={() => setActiveTab('BEPS_ACTION_4_MEMORANDUM')}
        >
          <FileText size={16} />
          <span>BEPS Action 4 Legal Memorandum</span>
        </button>
      </div>

      {/* Tab 1: Debt Facilities & AE Borrowings */}
      {activeTab === 'DEBT_FACILITIES_LEDGER' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Cross-Border AE Borrowings &amp; Deemed AE Guarantees</h2>
              <p className="pane-subtitle">
                Under Section 94B(1)(b), debt issued by a third-party lender where an AE provides an implicit/explicit
                guarantee is statutorily treated as AE debt subject to the 30% EBITDA ceiling.
              </p>
            </div>
          </div>

          <div className="table-responsive">
            <table className="thincap-table">
              <thead>
                <tr>
                  <th>Facility ID</th>
                  <th>Lender / Jurisdiction</th>
                  <th>Category &amp; Relationship</th>
                  <th>Facility Type</th>
                  <th>Principal (INR)</th>
                  <th>Interest Rate</th>
                  <th>FY Interest Incurred</th>
                  <th>AE Guarantee?</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {debtFacilities.map((f) => (
                  <tr key={f.facility_id}>
                    <td>
                      <div className="font-mono text-sm">{f.facility_id}</div>
                    </td>
                    <td>
                      <div className="font-medium">{f.lender_name}</div>
                      <div className="text-xs text-muted">{f.lender_jurisdiction}</div>
                    </td>
                    <td>
                      <span className={`pill-cat pill-${f.lender_category.toLowerCase()}`}>
                        {f.lender_category.replace(/_/g, ' ')}
                      </span>
                      <div className="text-xs text-muted mt-1">{f.relationship_type.replace(/_/g, ' ')}</div>
                    </td>
                    <td>
                      <div className="text-xs font-mono">{f.facility_type.replace(/_/g, ' ')}</div>
                      <div className="text-xs text-muted desc-truncate" title={f.purpose}>
                        {f.purpose}
                      </div>
                    </td>
                    <td className="font-mono font-medium">{formatINR(f.principal_amount_inr)}</td>
                    <td className="font-mono">{f.interest_rate_pct}%</td>
                    <td className="font-mono font-medium text-gold">{formatINR(f.interest_incurred_fy_inr)}</td>
                    <td>
                      {f.is_ae_guaranteed_third_party ? (
                        <div>
                          <span className="badge badge-warning">
                            <AlertTriangle size={12} /> Deemed AE Guarantee
                          </span>
                          <div className="text-xs text-muted mt-1">By: {f.guarantor_ae_name}</div>
                        </div>
                      ) : (
                        <span className="badge badge-subtle">Direct / Unguaranteed</span>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-clean">
                        <CheckCircle2 size={12} /> {f.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn-icon"
                          title="Edit Facility"
                          onClick={() => setEditingFacility(f)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          className="btn-icon text-danger"
                          title="Delete Facility"
                          onClick={() => handleDeleteFacility(f.facility_id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: EBITDA Sensitivity Scrubber */}
      {activeTab === 'EBITDA_SCRUBBER_SIMULATOR' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">EBITDA &amp; 30% Statutory Ceiling Sensitivity Simulator</h2>
              <p className="pane-subtitle">
                Adjust Profit Before Tax (PBT), depreciation, and amortization to model their real-time impact on the
                Section 94B 30% EBITDA ceiling and capacity to absorb brought-forward disallowed interest.
              </p>
            </div>
            <button className="btn btn-primary" onClick={handleApplySimulatedMetrics}>
              <Check size={14} />
              <span>Apply to Statutory Ledger</span>
            </button>
          </div>

          <div className="scrubber-card">
            <div className="scrubber-grid">
              <div className="form-group">
                <label>Net Profit Before Tax (PBT): {formatINR(simulatedMetrics.net_profit_before_tax_inr)}</label>
                <input
                  type="range"
                  min="0"
                  max="100000000"
                  step="1000000"
                  value={simulatedMetrics.net_profit_before_tax_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      net_profit_before_tax_inr: parseFloat(e.target.value),
                    })
                  }
                  className="range-slider"
                />
                <input
                  type="number"
                  value={simulatedMetrics.net_profit_before_tax_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      net_profit_before_tax_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Depreciation: {formatINR(simulatedMetrics.depreciation_inr)}</label>
                <input
                  type="range"
                  min="0"
                  max="30000000"
                  step="500000"
                  value={simulatedMetrics.depreciation_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      depreciation_inr: parseFloat(e.target.value),
                    })
                  }
                  className="range-slider"
                />
                <input
                  type="number"
                  value={simulatedMetrics.depreciation_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      depreciation_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Amortization of Intangibles: {formatINR(simulatedMetrics.amortization_inr)}</label>
                <input
                  type="range"
                  min="0"
                  max="20000000"
                  step="500000"
                  value={simulatedMetrics.amortization_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      amortization_inr: parseFloat(e.target.value),
                    })
                  }
                  className="range-slider"
                />
                <input
                  type="number"
                  value={simulatedMetrics.amortization_inr}
                  onChange={(e) =>
                    setSimulatedMetrics({
                      ...simulatedMetrics,
                      amortization_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
            </div>

            {financialMetrics && (
              <div className="simulated-results-strip">
                <div className="sim-res-item">
                  <span className="text-muted">Simulated EBITDA:</span>
                  <span className="font-mono font-bold text-accent">
                    {formatINR(
                      simulatedMetrics.net_profit_before_tax_inr +
                        simulatedMetrics.depreciation_inr +
                        simulatedMetrics.amortization_inr +
                        financialMetrics.non_ae_interest_inr +
                        financialMetrics.total_ae_interest_inr
                    )}
                  </span>
                </div>
                <div className="sim-res-item">
                  <span className="text-muted">Simulated 30% Cap:</span>
                  <span className="font-mono font-bold text-gold">
                    {formatINR(
                      (simulatedMetrics.net_profit_before_tax_inr +
                        simulatedMetrics.depreciation_inr +
                        simulatedMetrics.amortization_inr +
                        financialMetrics.non_ae_interest_inr +
                        financialMetrics.total_ae_interest_inr) *
                        0.3
                    )}
                  </span>
                </div>
                <div className="sim-res-item">
                  <span className="text-muted">AE Interest:</span>
                  <span className="font-mono font-medium">{formatINR(financialMetrics.total_ae_interest_inr)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: 8-Year Carry-Forward Aging Matrix */}
      {activeTab === 'CARRY_FORWARD_AGING_MATRIX' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">8-Assessment-Year Carry-Forward Aging Matrix [Section 94B(4)]</h2>
              <p className="pane-subtitle">
                Disallowed interest is eligible to be carried forward for up to 8 Assessment Years and set off against
                future business profits, provided total interest does not exceed 30% of that year&apos;s EBITDA.
              </p>
            </div>
          </div>

          <div className="table-responsive">
            <table className="thincap-table">
              <thead>
                <tr>
                  <th>Origination AY / FY</th>
                  <th>Initial Disallowed</th>
                  <th>Previously Absorbed</th>
                  <th>Brought Forward Balance</th>
                  <th>Absorbed Current Year</th>
                  <th>Closing Carried Forward</th>
                  <th>Expiry AY</th>
                  <th>Years Remaining</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {carryForwardHistory.map((c) => (
                  <tr key={c.origination_ay}>
                    <td>
                      <div className="font-mono font-medium">AY {c.origination_ay}</div>
                      <div className="text-xs text-muted">FY {c.origination_fy}</div>
                    </td>
                    <td className="font-mono">{formatINR(c.initial_disallowed_interest_inr)}</td>
                    <td className="font-mono text-muted">{formatINR(c.previously_absorbed_inr)}</td>
                    <td className="font-mono text-gold">{formatINR(c.brought_forward_balance_inr)}</td>
                    <td className="font-mono font-medium text-success">
                      {formatINR(c.absorbed_current_year_inr)}
                    </td>
                    <td className="font-mono font-medium">{formatINR(c.carried_forward_closing_inr)}</td>
                    <td className="font-mono text-sm text-muted">AY {c.expiry_ay}</td>
                    <td>
                      <span className="badge badge-accent">{c.remaining_years_to_expire} Years</span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          c.status === 'FULLY_ABSORBED'
                            ? 'badge-clean'
                            : c.status === 'PARTIALLY_ABSORBED'
                            ? 'badge-warning'
                            : 'badge-subtle'
                        }`}
                      >
                        {c.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Form 3CD Clause 30B Schedule */}
      {activeTab === 'FORM_3CD_CLAUSE_30B' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Tax Audit Report: Form 3CD Clause 30B Schedule</h2>
              <p className="pane-subtitle">
                Official disclosures required by the Institute of Chartered Accountants of India (ICAI) and Income Tax Rules.
              </p>
            </div>
            <button className="btn btn-secondary" onClick={handleCopy3CD}>
              {copied3CD ? <Check size={14} className="text-success" /> : <Copy size={14} />}
              <span>{copied3CD ? 'Copied JSON!' : 'Copy Form 3CD Schedule'}</span>
            </button>
          </div>

          {!form3CDData ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              Generating Form 3CD Clause 30B Schedule…
            </div>
          ) : (
            <div className="clause-30b-card">
              <div className="clause-header">
                <div>
                  <span className="badge badge-accent">{form3CDData.tax_audit_form}</span>
                  <h3 className="clause-heading">{form3CDData.clause}</h3>
                </div>
                <div className="clause-meta">
                  <span>Assessee: {form3CDData.assessee_name}</span>
                  <span>PAN: {form3CDData.pan}</span>
                  <span>AY: {form3CDData.assessment_year}</span>
                </div>
              </div>

              <div className="clause-subclauses-list">
                <div className="subclause-item">
                  <div className="subclause-title">30B(a): Threshold Trigger Exceeding ₹1 Crore</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_a'].question}
                  </div>
                  <div className="subclause-val">
                    <span className="badge badge-clean">{form3CDData.sub_clauses['30b_a'].answer}</span>
                  </div>
                </div>

                <div className="subclause-item">
                  <div className="subclause-title">30B(b): Interest Incurred to Associated Enterprises</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_b'].field}
                  </div>
                  <div className="subclause-val font-mono">
                    {formatINR(form3CDData.sub_clauses['30b_b'].value_inr)}
                  </div>
                </div>

                <div className="subclause-item">
                  <div className="subclause-title">30B(c): Computed EBITDA for Previous Year</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_c'].field}
                  </div>
                  <div className="subclause-val font-mono text-accent">
                    {formatINR(form3CDData.sub_clauses['30b_c'].value_inr)}
                  </div>
                </div>

                <div className="subclause-item">
                  <div className="subclause-title">30B(d): 30% of EBITDA Limitation</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_d'].field}
                  </div>
                  <div className="subclause-val font-mono text-gold">
                    {formatINR(form3CDData.sub_clauses['30b_d'].value_inr)}
                  </div>
                </div>

                <div className="subclause-item">
                  <div className="subclause-title">30B(e): Excess Interest Disallowed under Section 94B(1)</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_e'].field}
                  </div>
                  <div className="subclause-val font-mono text-danger">
                    {formatINR(form3CDData.sub_clauses['30b_e'].value_inr)}
                  </div>
                </div>

                <div className="subclause-item">
                  <div className="subclause-title">30B(f): Multi-Year Absorption &amp; Set-off Summary</div>
                  <div className="subclause-desc">
                    {form3CDData.sub_clauses['30b_f'].field}
                  </div>
                  <div className="subclause-val font-mono">
                    Brought Forward: {formatINR(form3CDData.sub_clauses['30b_f'].brought_forward_balance_inr)} | Absorbed: {formatINR(form3CDData.sub_clauses['30b_f'].absorbed_during_year_inr)} | Closing C/F: {formatINR(form3CDData.sub_clauses['30b_f'].carried_forward_closing_inr)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 5: BEPS Action 4 Legal Memorandum */}
      {activeTab === 'BEPS_ACTION_4_MEMORANDUM' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Statutory Legal Defense &amp; BEPS Action 4 Memorandum</h2>
              <p className="pane-subtitle">
                Comprehensive legal defense note prepared under Section 94B for Income Tax Department scrutiny assessments.
              </p>
            </div>
            <button className="btn btn-secondary" onClick={handleCopyMemo}>
              {copiedMemo ? <Check size={14} className="text-success" /> : <Copy size={14} />}
              <span>{copiedMemo ? 'Copied to Clipboard!' : 'Copy Memorandum'}</span>
            </button>
          </div>

          {!memoData ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              Preparing Section 94B / BEPS Action 4 Legal Memorandum…
            </div>
          ) : (
            <div className="memo-container">
              <pre className="memo-text-block">{memoData.memorandum_text}</pre>
            </div>
          )}
        </div>
      )}

      {/* Edit Facility Modal */}
      {editingFacility && (
        <div className="modal-backdrop">
          <div className="modal-dialog">
            <div className="modal-header">
              <h3>Edit Facility: {editingFacility.facility_id}</h3>
              <button className="modal-close" onClick={() => setEditingFacility(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Lender Name</label>
                <input
                  type="text"
                  value={editingFacility.lender_name}
                  onChange={(e) =>
                    setEditingFacility({ ...editingFacility, lender_name: e.target.value })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Principal Amount (INR)</label>
                <input
                  type="number"
                  value={editingFacility.principal_amount_inr}
                  onChange={(e) =>
                    setEditingFacility({
                      ...editingFacility,
                      principal_amount_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Interest Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingFacility.interest_rate_pct}
                  onChange={(e) =>
                    setEditingFacility({
                      ...editingFacility,
                      interest_rate_pct: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>FY Interest Incurred (INR)</label>
                <input
                  type="number"
                  value={editingFacility.interest_incurred_fy_inr}
                  onChange={(e) =>
                    setEditingFacility({
                      ...editingFacility,
                      interest_incurred_fy_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={editingFacility.is_ae_guaranteed_third_party}
                    onChange={(e) =>
                      setEditingFacility({
                        ...editingFacility,
                        is_ae_guaranteed_third_party: e.target.checked,
                      })
                    }
                  />{' '}
                  Third-Party Debt Backed by Associated Enterprise Guarantee [Sec 94B(1)(b)]
                </label>
              </div>
              {editingFacility.is_ae_guaranteed_third_party && (
                <div className="form-group">
                  <label>Guarantor AE Name</label>
                  <input
                    type="text"
                    value={editingFacility.guarantor_ae_name}
                    onChange={(e) =>
                      setEditingFacility({
                        ...editingFacility,
                        guarantor_ae_name: e.target.value,
                      })
                    }
                    className="input-field"
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setEditingFacility(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveEditFacility}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Facility Modal */}
      {showAddModal && (
        <div className="modal-backdrop">
          <div className="modal-dialog">
            <div className="modal-header">
              <h3>Ingest New Debt Facility</h3>
              <button className="modal-close" onClick={() => setShowAddModal(false)}>
                &times;
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Lender Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Vaultra Global Capital LLC"
                    value={formData.lender_name || ''}
                    onChange={(e) => setFormData({ ...formData, lender_name: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Lender Jurisdiction</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. USA (Delaware)"
                    value={formData.lender_jurisdiction || ''}
                    onChange={(e) => setFormData({ ...formData, lender_jurisdiction: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Lender Category</label>
                  <select
                    value={formData.lender_category}
                    onChange={(e) => setFormData({ ...formData, lender_category: e.target.value })}
                    className="select-field"
                  >
                    <option value="NON_RESIDENT_ASSOCIATED_ENTERPRISE">Non-Resident Associated Enterprise</option>
                    <option value="DEEMED_ASSOCIATED_ENTERPRISE">Deemed Associated Enterprise (Guaranteed)</option>
                    <option value="INDEPENDENT_DOMESTIC_LENDER">Independent Domestic Lender</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Principal Amount (INR)</label>
                  <input
                    type="number"
                    required
                    value={formData.principal_amount_inr || 0}
                    onChange={(e) =>
                      setFormData({ ...formData, principal_amount_inr: parseFloat(e.target.value) || 0 })
                    }
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Interest Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.interest_rate_pct || 0}
                    onChange={(e) =>
                      setFormData({ ...formData, interest_rate_pct: parseFloat(e.target.value) || 0 })
                    }
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>FY Interest Incurred (INR)</label>
                  <input
                    type="number"
                    required
                    value={formData.interest_incurred_fy_inr || 0}
                    onChange={(e) =>
                      setFormData({ ...formData, interest_incurred_fy_inr: parseFloat(e.target.value) || 0 })
                    }
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={formData.is_ae_guaranteed_third_party || false}
                      onChange={(e) =>
                        setFormData({ ...formData, is_ae_guaranteed_third_party: e.target.checked })
                      }
                    />{' '}
                    Third-Party Debt Backed by Associated Enterprise Guarantee [Sec 94B(1)(b)]
                  </label>
                </div>
                {formData.is_ae_guaranteed_third_party && (
                  <div className="form-group">
                    <label>Guarantor AE Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Vaultra DMCC (Dubai)"
                      value={formData.guarantor_ae_name || ''}
                      onChange={(e) => setFormData({ ...formData, guarantor_ae_name: e.target.value })}
                      className="input-field"
                    />
                  </div>
                )}
                <div className="form-group">
                  <label>Commercial Purpose</label>
                  <input
                    type="text"
                    placeholder="e.g. GPU hardware compute cluster financing"
                    value={formData.purpose || ''}
                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Ingest Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
