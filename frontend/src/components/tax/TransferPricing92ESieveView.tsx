import React, { useState, useEffect } from 'react';
import { formatInrZero as formatINR } from '../../utils/formatters';
import {
  Globe,
  FileCheck2,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  Building2,
  BookOpen,
  DollarSign,
  Percent,
  CheckCircle2,
} from 'lucide-react';
import {
  getTransferPricing92EList,
  runTransferPricing92EAutoAudit,
  getTransferPricing92EForm3CEB,
  getTransferPricing92EMemorandum,
  updateTransferPricing92ETransaction,
  ingestTransferPricing92ETransaction,
  deleteTransferPricing92ETransaction,
  getTransferPricing92ECsvUrl,
  AssociatedEnterprise,
  InternationalTransaction,
  TPExecutiveSummary,
  AccountantDetails,
  Form3CEBScheduleData,
  TPDefenseMemoResponse,
} from '../../utils/api';
import './TransferPricing92ESieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab = 'TRANSACTIONS' | 'FORM_3CEB' | 'FAR_MEMORANDUM' | 'AE_DIRECTORY' | 'SAFE_HARBOUR';

export const TransferPricing92ESieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('TRANSACTIONS');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<TPExecutiveSummary | null>(null);
  const [aes, setAes] = useState<AssociatedEnterprise[]>([]);
  const [transactions, setTransactions] = useState<InternationalTransaction[]>([]);
  const [accountant, setAccountant] = useState<AccountantDetails | null>(null);
  const [form3CebData, setForm3CebData] = useState<Form3CEBScheduleData | null>(null);
  const [memoData, setMemoData] = useState<TPDefenseMemoResponse | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');

  // Modals
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingTxn, setEditingTxn] = useState<InternationalTransaction | null>(null);

  // Ingest form state
  const [formData, setFormData] = useState<Partial<InternationalTransaction>>({
    ae_id: 'AE-US-001',
    ae_name: 'AlphaQuant Capital LLC',
    txn_date: new Date().toISOString().split('T')[0],
    form_3ceb_clause: 'Clause 14',
    clause_description: 'Provision of services',
    nature: 'IT_SOFTWARE_DEV',
    description: '',
    currency: 'USD',
    foreign_amount: 10000.0,
    fx_rate: 84.0,
    inr_amount: 840000.0,
    invoice_ref: '',
    method_selected: 'TNMM',
    pli: 'OP/OC',
    tested_party: 'INDIAN_ENTITY',
    tested_party_margin: 16.0,
    alp_benchmark_median: 15.0,
    alp_range_35th: 14.0,
    alp_range_65th: 17.5,
    tolerance_band_pct: 3.0,
    form_3ceb_status: 'REPORTED_IN_3CEB',
    rule_10d_doc_status: 'MAINTAINED_ROBUST',
    audit_notes: '',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getTransferPricing92EList();
      if (res.status === 'success') {
        setSummary(res.summary);
        setAes(res.associated_enterprises);
        setTransactions(res.transactions);
        setAccountant(res.accountant_details);
      }
    } catch (err) {
      console.error('Failed to load Transfer Pricing 92E data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchForm3CEB = async () => {
    try {
      const res = await getTransferPricing92EForm3CEB();
      if (res.status === 'success') {
        setForm3CebData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Form 3CEB schedule:', err);
    }
  };

  const fetchMemorandum = async () => {
    try {
      const res = await getTransferPricing92EMemorandum('ALL');
      if (res.status === 'success') {
        setMemoData(res.data);
      }
    } catch (err) {
      console.error('Failed to load TP memorandum:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_3CEB' && !form3CebData) {
      fetchForm3CEB();
    } else if (activeTab === 'FAR_MEMORANDUM' && !memoData) {
      fetchMemorandum();
    }
  }, [activeTab]);

  const handleAutoAudit = async () => {
    setRefreshing(true);
    try {
      await runTransferPricing92EAutoAudit();
      await fetchData();
      if (form3CebData) await fetchForm3CEB();
      if (memoData) await fetchMemorandum();
    } catch (err) {
      console.error('Auto audit failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async (txnId: string) => {
    if (!(await requestAppConfirm(`Delete transaction ${txnId} from the Transfer Pricing ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteTransferPricing92ETransaction(txnId);
      await fetchData();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedAE = aes.find((a) => a.ae_id === formData.ae_id);
      const payload: Partial<InternationalTransaction> = {
        ...formData,
        ae_name: selectedAE ? selectedAE.legal_name : formData.ae_name,
        inr_amount: (formData.foreign_amount || 0) * (formData.fx_rate || 1),
      };
      await ingestTransferPricing92ETransaction(payload);
      setShowAddModal(false);
      await fetchData();
    } catch (err) {
      console.error('Ingest failed:', err);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTxn) return;
    try {
      await updateTransferPricing92ETransaction(editingTxn);
      setEditingTxn(null);
      await fetchData();
    } catch (err) {
      console.error('Update failed:', err);
    }
  };

  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch =
      t.txn_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.ae_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.nature.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMethod = methodFilter === 'ALL' || t.method_selected === methodFilter;
    const matchesRisk = riskFilter === 'ALL' || t.risk_level === riskFilter;
    return matchesSearch && matchesMethod && matchesRisk;
  });

  return (
    <div className="tp-container">
      {/* Header */}
      <div className="tp-header">
        <div className="tp-title-area">
          <h2>
            <Globe className="w-6 h-6 text-sky-400" />
            Section 92E Transfer Pricing Audit &amp; Form 3CEB Sieve
          </h2>
          <p>
            Arm's Length Benchmarking (Rule 10CA), CA Form 3CEB Certification, FAR Defense Memorandum &amp; Section 271AA 2% Penalty Sieve
          </p>
          {accountant && (
            <div className="text-xs text-sky-300/80 mt-1">
              Statutory Auditor: {accountant.ca_partner_name} ({accountant.ca_firm_name}) | UDIN: {accountant.udin}
            </div>
          )}
        </div>
        <div className="tp-header-actions">
          <button className="tp-btn tp-btn-secondary" onClick={handleAutoAudit} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Re-Auditing...' : 'Run Auto Audit'}
          </button>
          <a
            href={getTransferPricing92ECsvUrl()}
            download="Section_92E_Form_3CEB_Ledger.csv"
            className="tp-btn tp-btn-secondary"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
          <button className="tp-btn tp-btn-primary" onClick={() => setShowAddModal(true)}>
            <Plus className="w-4 h-4" />
            Log Cross-Border Txn
          </button>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center p-8 text-sky-400 gap-2">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span>Auditing Associated Enterprise cross-border transactions and benchmarking Arm's Length Prices...</span>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="tp-kpi-grid">
          <div className="tp-kpi-card">
            <div className="tp-kpi-label">International Transactions Value</div>
            <div className="tp-kpi-val">{formatINR(summary.total_international_value_inr)}</div>
            <div className="tp-kpi-sub">
              {summary.total_transactions_count} Transactions across {summary.total_ae_count} Associated Enterprises
            </div>
          </div>
          <div className={`tp-kpi-card ${summary.total_primary_tp_adjustment_inr > 0 ? 'warning' : 'success'}`}>
            <div className="tp-kpi-label">Primary TP Adjustments (Sec 92C)</div>
            <div className="tp-kpi-val">{formatINR(summary.total_primary_tp_adjustment_inr)}</div>
            <div className="tp-kpi-sub">
              {summary.total_primary_tp_adjustment_inr > 0
                ? 'Arm\'s length pricing variance detected'
                : 'All transactions conform to statutory ALP'}
            </div>
          </div>
          <div className={`tp-kpi-card ${summary.total_sec_271aa_penalty_exposure_inr > 0 ? 'danger' : 'success'}`}>
            <div className="tp-kpi-label">Sec 271AA 2% Penalty Exposure</div>
            <div className="tp-kpi-val">{formatINR(summary.total_sec_271aa_penalty_exposure_inr)}</div>
            <div className="tp-kpi-sub">
              {summary.form_3ceb_omitted_count > 0
                ? `${summary.form_3ceb_omitted_count} Omitted transactions attract 2% penalty`
                : 'Zero 271AA failure exposures'}
            </div>
          </div>
          <div className="tp-kpi-card">
            <div className="tp-kpi-label">Form 3CEB Filing Status</div>
            <div className="tp-kpi-val">
              {summary.form_3ceb_reported_count} / {summary.total_transactions_count}
            </div>
            <div className="tp-kpi-sub">
              Grade: <span className="font-semibold text-sky-400">{summary.overall_compliance_grade}</span>
            </div>
          </div>
          <div className="tp-kpi-card success">
            <div className="tp-kpi-label">Safe Harbour Eligible (Rule 10TD)</div>
            <div className="tp-kpi-val">{summary.safe_harbour_qualifying_count} Txns</div>
            <div className="tp-kpi-sub">Operating margins meet CBDT safe harbour threshold</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="tp-tabs-nav">
        <button
          className={`tp-tab-btn ${activeTab === 'TRANSACTIONS' ? 'active' : ''}`}
          onClick={() => setActiveTab('TRANSACTIONS')}
        >
          <DollarSign className="w-4 h-4" />
          AE Transactions & Benchmarking
        </button>
        <button
          className={`tp-tab-btn ${activeTab === 'FORM_3CEB' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_3CEB')}
        >
          <FileCheck2 className="w-4 h-4" />
          Form No. 3CEB CA Schedule
        </button>
        <button
          className={`tp-tab-btn ${activeTab === 'FAR_MEMORANDUM' ? 'active' : ''}`}
          onClick={() => setActiveTab('FAR_MEMORANDUM')}
        >
          <BookOpen className="w-4 h-4" />
          FAR & Sec 271AA Defense Memorandum
        </button>
        <button
          className={`tp-tab-btn ${activeTab === 'AE_DIRECTORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('AE_DIRECTORY')}
        >
          <Building2 className="w-4 h-4" />
          Associated Enterprises (AE Directory)
        </button>
        <button
          className={`tp-tab-btn ${activeTab === 'SAFE_HARBOUR' ? 'active' : ''}`}
          onClick={() => setActiveTab('SAFE_HARBOUR')}
        >
          <Percent className="w-4 h-4" />
          Rule 10TD Safe Harbour Screener
        </button>
      </div>

      {/* Tab 1: Transactions Table */}
      {activeTab === 'TRANSACTIONS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="tp-filter-bar">
            <input
              type="text"
              placeholder="Search by ID, AE name, nature..."
              className="tp-search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="tp-select"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
            >
              <option value="ALL">All Methods</option>
              <option value="TNMM">TNMM (Rule 10B(1)(e))</option>
              <option value="CUP">CUP (Rule 10B(1)(a))</option>
              <option value="CPM">CPM (Rule 10B(1)(c))</option>
              <option value="RPM">RPM (Rule 10B(1)(b))</option>
              <option value="OTHER_METHOD">Other Method (Rule 10AB)</option>
            </select>
            <select
              className="tp-select"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="ALL">All Risk Levels</option>
              <option value="LOW">Low Risk</option>
              <option value="MEDIUM">Medium Risk</option>
              <option value="HIGH">High Risk</option>
              <option value="CRITICAL">Critical (271AA Penalty)</option>
            </select>
          </div>

          <div className="tp-table-wrap">
            <table className="tp-table">
              <thead>
                <tr>
                  <th>Txn ID</th>
                  <th>AE Name & Country</th>
                  <th>Form 3CEB Clause</th>
                  <th>Amount</th>
                  <th>Method & PLI</th>
                  <th>Margin vs Range</th>
                  <th>Primary TP Adj</th>
                  <th>3CEB & 10D Status</th>
                  <th>2% Penalty</th>
                  <th>Risk</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((t) => (
                  <tr key={t.txn_id}>
                    <td>
                      <span className="font-mono text-sky-400 font-semibold">{t.txn_id}</span>
                      <div className="text-xs text-slate-500">{t.txn_date}</div>
                    </td>
                    <td>
                      <div className="font-medium text-slate-200">{t.ae_name}</div>
                      <div className="text-xs text-slate-400">{t.nature}</div>
                    </td>
                    <td>
                      <span className="font-semibold text-slate-300">{t.form_3ceb_clause}</span>
                      <div className="text-xs text-slate-400 truncate max-w-xs">{t.description}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-slate-100">{formatINR(t.inr_amount)}</div>
                      <div className="text-xs text-slate-400">
                        {t.currency} {t.foreign_amount.toLocaleString()} @ {t.fx_rate}
                      </div>
                    </td>
                    <td>
                      <span className="font-semibold text-amber-400">{t.method_selected}</span>
                      <div className="text-xs text-slate-400">PLI: {t.pli}</div>
                    </td>
                    <td>
                      <div>
                        Tested: <span className="font-semibold">{t.tested_party_margin}%</span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Range: {t.alp_range_35th}% - {t.alp_range_65th}% (Med: {t.alp_benchmark_median}%)
                      </div>
                    </td>
                    <td>
                      {t.tp_adjustment_inr > 0 ? (
                        <span className="text-rose-400 font-semibold">{formatINR(t.tp_adjustment_inr)}</span>
                      ) : (
                        <span className="text-emerald-400 font-medium">₹0 (At ALP)</span>
                      )}
                    </td>
                    <td>
                      <div>
                        {t.form_3ceb_status === 'REPORTED_IN_3CEB' ? (
                          <span className="text-xs font-semibold text-emerald-400">3CEB: REPORTED</span>
                        ) : (
                          <span className="text-xs font-semibold text-rose-400">3CEB: OMITTED</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">Doc: {t.rule_10d_doc_status}</div>
                    </td>
                    <td>
                      {t.penalty_271aa_exposure > 0 ? (
                        <span className="text-rose-400 font-semibold">
                          {formatINR(t.penalty_271aa_exposure)}
                        </span>
                      ) : (
                        <span className="text-slate-400">₹0</span>
                      )}
                    </td>
                    <td>
                      <span className={`tp-badge badge-${t.risk_level.toLowerCase()}`}>
                        {t.risk_level}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="tp-btn tp-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => setEditingTxn(t)}
                          title="Edit Transaction"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-sky-400" />
                        </button>
                        <button
                          className="tp-btn tp-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => handleDelete(t.txn_id)}
                          title="Delete Transaction"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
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

      {/* Tab 2: Form 3CEB Schedule */}
      {activeTab === 'FORM_3CEB' && !form3CebData && (
        <div className="tp-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Generating Form 3CEB Schedule &amp; CA Certificate…
        </div>
      )}
      {activeTab === 'FORM_3CEB' && form3CebData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="tp-card">
            <h3 className="text-lg font-bold text-sky-400 mb-2 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5" />
              Chartered Accountant Statutory Certificate under Section 92E
            </h3>
            <div className="tp-pre-box">{form3CebData.ca_certificate_text}</div>
          </div>

          <div className="tp-card">
            <h3 className="text-lg font-bold text-slate-200 mb-3">
              Official Form 3CEB Annexure Clauses (Clauses 11 to 20)
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {Object.entries(form3CebData.clauses).map(([clauseKey, clauseData]) => (
                <div
                  key={clauseKey}
                  style={{
                    background: 'rgba(30, 41, 59, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '8px',
                    padding: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="font-semibold text-sky-300">
                      {clauseKey}: {clauseData.title}
                    </div>
                    <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                      {clauseData.items.length} {clauseData.items.length === 1 ? 'Entry' : 'Entries'}
                    </span>
                  </div>

                  {clauseData.items.length > 0 && (
                    <div className="tp-table-wrap" style={{ marginTop: '0.75rem' }}>
                      <table className="tp-table">
                        <thead>
                          <tr>
                            <th>Txn ID</th>
                            <th>AE Legal Name & Country</th>
                            <th>Nature</th>
                            <th>Value (INR)</th>
                            <th>Method Selected</th>
                            <th>Arm's Length Value</th>
                            <th>Adjustment</th>
                          </tr>
                        </thead>
                        <tbody>
                          {clauseData.items.map((item: any) => (
                            <tr key={item.txn_id}>
                              <td className="font-mono text-sky-400">{item.txn_id}</td>
                              <td>
                                <div className="font-medium text-slate-200">{item.ae_legal_name}</div>
                                <div className="text-xs text-slate-400">{item.ae_country} (TIN: {item.ae_tax_id})</div>
                              </td>
                              <td>{item.nature}</td>
                              <td className="font-semibold">{formatINR(item.inr_amount)}</td>
                              <td>{item.method_selected} ({item.pli})</td>
                              <td>{formatINR(item.arm_length_price_inr)}</td>
                              <td>
                                {item.tp_adjustment_inr > 0 ? (
                                  <span className="text-rose-400 font-semibold">{formatINR(item.tp_adjustment_inr)}</span>
                                ) : (
                                  <span className="text-emerald-400">₹0</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: FAR & Defense Memorandum */}
      {activeTab === 'FAR_MEMORANDUM' && !memoData && (
        <div className="tp-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Loading Transfer Pricing FAR &amp; Defense Memorandum…
        </div>
      )}
      {activeTab === 'FAR_MEMORANDUM' && memoData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="tp-card">
            <h3 className="text-lg font-bold text-sky-400 mb-1 flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              Transfer Pricing Study & Section 271AA Penalty Defense Memorandum
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Functions, Assets, Risks (FAR) Profiling, Economic Search Methodology (CMIE Prowess IQ / Capitaline), and Section 273B Immunity Dossier
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {memoData.memorandums.map((m) => (
                <div
                  key={m.txn_id}
                  style={{
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(56, 189, 248, 0.2)',
                    borderRadius: '8px',
                    padding: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div className="font-bold text-slate-100 text-base">
                      {m.txn_id} - {m.ae_name} ({m.ae_country})
                    </div>
                    <span className="text-xs text-sky-300 bg-sky-950 px-2.5 py-1 rounded border border-sky-800">
                      {m.dtaa_reference}
                    </span>
                  </div>

                  <div className="text-sm text-slate-300 mb-3 bg-slate-900/60 p-3 rounded border border-slate-800">
                    <div className="font-semibold text-amber-300 mb-1">Benchmarking Methodology:</div>
                    <div>{m.method_justification}</div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3 text-xs">
                    <div className="bg-slate-900/70 p-3 rounded border border-slate-800">
                      <div className="font-semibold text-sky-400 mb-1">Functions Performed</div>
                      <div className="text-slate-400">{m.far_analysis.functions_performed}</div>
                    </div>
                    <div className="bg-slate-900/70 p-3 rounded border border-slate-800">
                      <div className="font-semibold text-sky-400 mb-1">Assets Employed</div>
                      <div className="text-slate-400">{m.far_analysis.assets_employed}</div>
                    </div>
                    <div className="bg-slate-900/70 p-3 rounded border border-slate-800">
                      <div className="font-semibold text-sky-400 mb-1">Risks Assumed</div>
                      <div className="text-slate-400">{m.far_analysis.risks_assumed}</div>
                    </div>
                  </div>

                  <div className="text-xs bg-slate-950 p-3 rounded border border-slate-800 text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Comparable Database Search: </span>
                    {m.comparable_database_search.database_used} | {m.comparable_database_search.search_filters} (Comparables count: {m.comparable_database_search.final_comparables_count})
                  </div>

                  <div className="text-xs bg-rose-950/20 border border-rose-900/40 p-3 rounded text-rose-300 font-medium">
                    {m.penalty_271aa_defense}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: AE Directory */}
      {activeTab === 'AE_DIRECTORY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="tp-card">
            <h3 className="text-lg font-bold text-sky-400 mb-3 flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Associated Enterprises Directory under Section 92A
            </h3>
            <div className="tp-table-wrap">
              <table className="tp-table">
                <thead>
                  <tr>
                    <th>AE ID</th>
                    <th>Legal Name</th>
                    <th>Jurisdiction</th>
                    <th>Tax ID / EIN</th>
                    <th>Relationship Code & Basis</th>
                    <th>DTAA Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {aes.map((ae) => (
                    <tr key={ae.ae_id}>
                      <td className="font-mono text-sky-400 font-semibold">{ae.ae_id}</td>
                      <td>
                        <div className="font-bold text-slate-200">{ae.legal_name}</div>
                        <div className="text-xs text-slate-400">{ae.registered_address}</div>
                      </td>
                      <td>
                        <span className="font-semibold text-slate-300">{ae.country}</span>
                        <div className="text-xs text-slate-400">{ae.jurisdiction}</div>
                      </td>
                      <td className="font-mono text-xs">{ae.tax_id}</td>
                      <td>
                        <span className="font-semibold text-amber-300">{ae.relationship_code}</span>
                        <div className="text-xs text-slate-400 max-w-sm">{ae.relationship_description}</div>
                      </td>
                      <td className="text-xs text-sky-300">{ae.dtaa_article_reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Safe Harbour Screener */}
      {activeTab === 'SAFE_HARBOUR' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="tp-card">
            <h3 className="text-lg font-bold text-sky-400 mb-2 flex items-center gap-2">
              <Percent className="w-5 h-5" />
              CBDT Safe Harbour Rules (Rule 10TD / 10THD) Verification Screener
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Eligible international transactions where operating margins exceed statutory CBDT safe harbour minimums, conferring immunity from transfer pricing audits.
            </p>

            <div className="tp-table-wrap">
              <table className="tp-table">
                <thead>
                  <tr>
                    <th>Txn ID</th>
                    <th>AE Name</th>
                    <th>Service Category</th>
                    <th>Amount (INR)</th>
                    <th>Operating Margin %</th>
                    <th>Safe Harbour Floor %</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => {
                    const isEligible = t.safe_harbour_eligible;
                    return (
                      <tr key={t.txn_id}>
                        <td className="font-mono text-sky-400">{t.txn_id}</td>
                        <td className="font-semibold">{t.ae_name}</td>
                        <td>{t.nature}</td>
                        <td>{formatINR(t.inr_amount)}</td>
                        <td className="font-bold text-slate-100">{t.tested_party_margin}%</td>
                        <td className="text-slate-400">17.00% (IT/KPO) / 15.00% (SW)</td>
                        <td>
                          {isEligible ? (
                            <span className="tp-badge badge-low flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> SAFE HARBOUR IMMUNITY
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Benchmark Mode</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showAddModal && (
        <div className="tp-modal-overlay">
          <div className="tp-modal">
            <div className="tp-modal-header">
              <h3>Log International Transaction</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit} className="tp-form-grid">
              <div className="tp-form-group">
                <label>Associated Enterprise (AE)</label>
                <select
                  value={formData.ae_id}
                  onChange={(e) => setFormData({ ...formData, ae_id: e.target.value })}
                >
                  {aes.map((ae) => (
                    <option key={ae.ae_id} value={ae.ae_id}>
                      {ae.legal_name} ({ae.country})
                    </option>
                  ))}
                </select>
              </div>

              <div className="tp-form-group">
                <label>Transaction Date</label>
                <input
                  type="date"
                  value={formData.txn_date}
                  onChange={(e) => setFormData({ ...formData, txn_date: e.target.value })}
                />
              </div>

              <div className="tp-form-group">
                <label>Form 3CEB Clause</label>
                <select
                  value={formData.form_3ceb_clause}
                  onChange={(e) => setFormData({ ...formData, form_3ceb_clause: e.target.value })}
                >
                  <option value="Clause 11">Clause 11 (Tangible Property)</option>
                  <option value="Clause 12">Clause 12 (Capital Assets)</option>
                  <option value="Clause 13">Clause 13 (Intangible Property / Algo IP)</option>
                  <option value="Clause 14">Clause 14 (Provision of Services)</option>
                  <option value="Clause 15">Clause 15 (Intercompany Loans / Interest)</option>
                  <option value="Clause 16">Clause 16 (Guarantees)</option>
                  <option value="Clause 18">Clause 18 (Cost Contribution Arrangements)</option>
                  <option value="Clause 20">Clause 20 (Other Transactions)</option>
                </select>
              </div>

              <div className="tp-form-group">
                <label>Nature / Head</label>
                <input
                  type="text"
                  value={formData.nature}
                  onChange={(e) => setFormData({ ...formData, nature: e.target.value })}
                />
              </div>

              <div className="tp-form-group">
                <label>Foreign Currency Amount</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.foreign_amount}
                  onChange={(e) => setFormData({ ...formData, foreign_amount: parseFloat(e.target.value) || 0 })}
                />
              </div>

              <div className="tp-form-group">
                <label>Currency & FX Rate</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <select
                    style={{ width: '80px' }}
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  >
                    <option value="USD">USD</option>
                    <option value="AED">AED</option>
                    <option value="SGD">SGD</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="FX Rate"
                    value={formData.fx_rate}
                    onChange={(e) => setFormData({ ...formData, fx_rate: parseFloat(e.target.value) || 1 })}
                  />
                </div>
              </div>

              <div className="tp-form-group">
                <label>Method Selected</label>
                <select
                  value={formData.method_selected}
                  onChange={(e) => setFormData({ ...formData, method_selected: e.target.value })}
                >
                  <option value="TNMM">TNMM (Transactional Net Margin Method)</option>
                  <option value="CUP">CUP (Comparable Uncontrolled Price)</option>
                  <option value="CPM">CPM (Cost Plus Method)</option>
                  <option value="RPM">RPM (Resale Price Method)</option>
                  <option value="OTHER_METHOD">Other Method (Rule 10AB)</option>
                </select>
              </div>

              <div className="tp-form-group">
                <label>Tested Party Margin %</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.tested_party_margin}
                  onChange={(e) => setFormData({ ...formData, tested_party_margin: parseFloat(e.target.value) || 0 })}
                />
              </div>

              <div className="tp-form-group full">
                <label>Transaction Description</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Details of services, intellectual property, infrastructure or intercompany financial arrangements..."
                />
              </div>

              <div className="tp-modal-actions full">
                <button
                  type="button"
                  className="tp-btn tp-btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="tp-btn tp-btn-primary">
                  Ingest & Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTxn && (
        <div className="tp-modal-overlay">
          <div className="tp-modal">
            <div className="tp-modal-header">
              <h3>Edit Transaction: {editingTxn.txn_id}</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setEditingTxn(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="tp-form-grid">
              <div className="tp-form-group">
                <label>Form 3CEB Reporting Status</label>
                <select
                  value={editingTxn.form_3ceb_status}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      form_3ceb_status: e.target.value as any,
                    })
                  }
                >
                  <option value="REPORTED_IN_3CEB">REPORTED_IN_3CEB</option>
                  <option value="OMITTED_IN_3CEB">OMITTED_IN_3CEB (Attracts 2% Sec 271AA Penalty)</option>
                  <option value="EXEMPT_BELOW_THRESHOLD">EXEMPT_BELOW_THRESHOLD</option>
                </select>
              </div>

              <div className="tp-form-group">
                <label>Rule 10D Documentation Status</label>
                <select
                  value={editingTxn.rule_10d_doc_status}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      rule_10d_doc_status: e.target.value as any,
                    })
                  }
                >
                  <option value="MAINTAINED_ROBUST">MAINTAINED_ROBUST</option>
                  <option value="DEFICIENT_PARTIAL">DEFICIENT_PARTIAL</option>
                  <option value="MISSING">MISSING (Attracts 2% Sec 271AA Penalty)</option>
                </select>
              </div>

              <div className="tp-form-group">
                <label>Tested Party Margin %</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingTxn.tested_party_margin}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      tested_party_margin: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="tp-form-group">
                <label>ALP Benchmark Median %</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingTxn.alp_benchmark_median}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      alp_benchmark_median: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="tp-form-group full">
                <label>Audit & Defense Notes</label>
                <textarea
                  rows={3}
                  value={editingTxn.audit_notes}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      audit_notes: e.target.value,
                    })
                  }
                />
              </div>

              <div className="tp-modal-actions full">
                <button
                  type="button"
                  className="tp-btn tp-btn-secondary"
                  onClick={() => setEditingTxn(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="tp-btn tp-btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
