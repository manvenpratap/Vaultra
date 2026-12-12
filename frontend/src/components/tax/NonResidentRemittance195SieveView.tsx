import React, { useState, useEffect } from 'react';
import { formatInrZero as formatINR } from '../../utils/formatters';
import {
  Send,
  FileCheck2,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  BookOpen,
  Building2,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import {
  getNonResidentRemittance195List,
  runNonResidentRemittance195AutoAudit,
  getNonResidentRemittance195Form15CB,
  getNonResidentRemittance195Form15CA,
  getNonResidentRemittance195Memorandum,
  updateNonResidentRemittance195Transaction,
  ingestNonResidentRemittance195Transaction,
  deleteNonResidentRemittance195Transaction,
  getNonResidentRemittance195CsvUrl,
  ForeignBeneficiary,
  NonResidentRemittance,
  RemittanceAuditSummary,
  AccountantDetails,
  Form15CBCertificateData,
  Form15CADocketData,
  DTAADefenseMemoResponse,
} from '../../utils/api';
import './NonResidentRemittance195SieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab = 'REMITTANCES_LEDGER' | 'FORM_15CB_CERT' | 'FORM_15CA_PARTS' | 'DTAA_DEFENSE_MEMO' | 'BENEFICIARY_DIRECTORY';

export const NonResidentRemittance195SieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('REMITTANCES_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<RemittanceAuditSummary | null>(null);
  const [accountant, setAccountant] = useState<AccountantDetails | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<ForeignBeneficiary[]>([]);
  const [remittances, setRemittances] = useState<NonResidentRemittance[]>([]);
  const [form15CBData, setForm15CBData] = useState<Form15CBCertificateData | null>(null);
  const [form15CAData, setForm15CAData] = useState<Form15CADocketData | null>(null);
  const [memoData, setMemoData] = useState<DTAADefenseMemoResponse | null>(null);
  const [selectedRemId, setSelectedRemId] = useState<string>('REM-2025-003');

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [partFilter, setPartFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');

  // Modals
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingRem, setEditingRem] = useState<NonResidentRemittance | null>(null);

  // Ingest form state
  const [formData, setFormData] = useState<Partial<NonResidentRemittance>>({
    beneficiary_id: 'BEN-US-AWS',
    beneficiary_name: 'Amazon Web Services Inc.',
    remittance_date: new Date().toISOString().split('T')[0],
    nature_of_remittance: 'CLOUD_DATA_INFRASTRUCTURE',
    description: '',
    currency: 'USD',
    foreign_amount: 10000.0,
    fx_rate: 84.0,
    inr_amount: 840000.0,
    bank_name: 'HDFC Bank Ltd',
    bank_branch: 'Koramangala, Bengaluru',
    bank_bsr_code: '0510029',
    proposed_date_of_remittance: new Date().toISOString().split('T')[0],
    statutory_section: 'Section 195',
    domestic_tax_rate_pct: 20.0,
    dtaa_treaty_article: 'Article 7 (Business Profits)',
    dtaa_treaty_rate_pct: 0.0,
    applied_tds_rate_pct: 0.0,
    tax_actually_deducted_inr: 0.0,
    form_15ca_part: 'PART_D',
    form_15cb_status: 'NOT_APPLICABLE_PART_D',
    form_15cb_cert_no: 'N/A',
    audit_notes: '',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getNonResidentRemittance195List();
      if (res.status === 'success') {
        setSummary(res.summary);
        setAccountant(res.accountant_details);
        setBeneficiaries(res.foreign_beneficiaries);
        setRemittances(res.remittances);
        if (res.remittances.length > 0 && !selectedRemId) {
          setSelectedRemId(res.remittances[0].remittance_id);
        }
      }
    } catch (err) {
      console.error('Failed to load Non-Resident Remittance 195 data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchForm15CB = async (remId?: string) => {
    try {
      const idToFetch = remId || selectedRemId;
      const res = await getNonResidentRemittance195Form15CB(idToFetch);
      if (res.status === 'success') {
        setForm15CBData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Form 15CB certificate:', err);
    }
  };

  const fetchForm15CA = async () => {
    try {
      const res = await getNonResidentRemittance195Form15CA();
      if (res.status === 'success') {
        setForm15CAData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Form 15CA docket:', err);
    }
  };

  const fetchMemorandum = async () => {
    try {
      const res = await getNonResidentRemittance195Memorandum('ALL');
      if (res.status === 'success') {
        setMemoData(res.data);
      }
    } catch (err) {
      console.error('Failed to load DTAA memorandum:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_15CB_CERT') {
      fetchForm15CB();
    } else if (activeTab === 'FORM_15CA_PARTS' && !form15CAData) {
      fetchForm15CA();
    } else if (activeTab === 'DTAA_DEFENSE_MEMO' && !memoData) {
      fetchMemorandum();
    }
  }, [activeTab, selectedRemId]);

  const handleAutoAudit = async () => {
    setRefreshing(true);
    try {
      await runNonResidentRemittance195AutoAudit();
      await fetchData();
      if (activeTab === 'FORM_15CB_CERT') await fetchForm15CB();
      if (activeTab === 'FORM_15CA_PARTS') await fetchForm15CA();
      if (activeTab === 'DTAA_DEFENSE_MEMO') await fetchMemorandum();
    } catch (err) {
      console.error('Auto audit failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async (remId: string) => {
    if (!(await requestAppConfirm(`Delete remittance ${remId} from the ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteNonResidentRemittance195Transaction(remId);
      await fetchData();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedBen = beneficiaries.find((b) => b.beneficiary_id === formData.beneficiary_id);
      const payload: Partial<NonResidentRemittance> = {
        ...formData,
        beneficiary_name: selectedBen ? selectedBen.legal_name : formData.beneficiary_name,
        inr_amount: (formData.foreign_amount || 0) * (formData.fx_rate || 1),
      };
      await ingestNonResidentRemittance195Transaction(payload);
      setShowAddModal(false);
      await fetchData();
    } catch (err) {
      console.error('Ingest failed:', err);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRem) return;
    try {
      await updateNonResidentRemittance195Transaction(editingRem);
      setEditingRem(null);
      await fetchData();
    } catch (err) {
      console.error('Update failed:', err);
    }
  };

  const filteredRemittances = remittances.filter((r) => {
    const matchesSearch =
      r.remittance_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.beneficiary_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.nature_of_remittance.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesPart = partFilter === 'ALL' || r.form_15ca_part === partFilter;
    const matchesRisk = riskFilter === 'ALL' || r.risk_level === riskFilter;
    return matchesSearch && matchesPart && matchesRisk;
  });

  return (
    <div className="remittance-container">
      {/* Header */}
      <div className="remittance-header">
        <div className="remittance-title-area">
          <h2>
            <Send className="w-6 h-6 text-cyan-400" />
            Section 195 Non-Resident Outward Remittance &amp; Form 15CA/15CB Sieve
          </h2>
          <p>
            DTAA Royalty &amp; FTS Withholding, Form 15CB CA Certification, Electronic Form 15CA Parts A-D &amp; Section 40(a)(i) 100% Disallowance Sieve
          </p>
          {accountant && (
            <div className="text-xs text-cyan-300/80 mt-1">
              Certifying Accountant: {accountant.ca_partner_name} ({accountant.ca_firm_name}) | UDIN: {accountant.udin}
            </div>
          )}
        </div>
        <div className="remittance-header-actions">
          <button className="remittance-btn remittance-btn-secondary" onClick={handleAutoAudit} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Re-Auditing...' : 'Run Auto Audit'}
          </button>
          <a
            href={getNonResidentRemittance195CsvUrl()}
            download="Section_195_Outward_Remittances_Ledger.csv"
            className="remittance-btn remittance-btn-secondary"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
          <button className="remittance-btn remittance-btn-primary" onClick={() => setShowAddModal(true)}>
            <Plus className="w-4 h-4" />
            Log Foreign Remittance
          </button>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center p-8 text-cyan-400 gap-2">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span>Auditing non-resident remittances and evaluating DTAA treaty withholding rates...</span>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="remittance-kpi-grid">
          <div className="remittance-kpi-card">
            <div className="remittance-kpi-label">Total Outward Remittances</div>
            <div className="remittance-kpi-val">{formatINR(summary.total_gross_remittance_value_inr)}</div>
            <div className="remittance-kpi-sub">
              {summary.total_remittances_count} Remittances to {summary.total_beneficiaries_count} Foreign Beneficiaries
            </div>
          </div>
          <div className="remittance-kpi-card success">
            <div className="remittance-kpi-label">Section 195 TDS Withheld</div>
            <div className="remittance-kpi-val">{formatINR(summary.total_tds_withheld_inr)}</div>
            <div className="remittance-kpi-sub">
              Treaty Savings: <span className="text-emerald-400 font-semibold">{formatINR(summary.treaty_relief_savings_inr)}</span>
            </div>
          </div>
          <div className={`remittance-kpi-card ${summary.total_section_40_a_i_disallowance_inr > 0 ? 'danger' : 'success'}`}>
            <div className="remittance-kpi-label">Section 40(a)(i) 100% Disallowance</div>
            <div className="remittance-kpi-val">{formatINR(summary.total_section_40_a_i_disallowance_inr)}</div>
            <div className="remittance-kpi-sub">
              {summary.total_section_40_a_i_disallowance_inr > 0
                ? 'Unwithheld remittance disallowed in PGBP'
                : 'Zero disallowance exposure'}
            </div>
          </div>
          <div className="remittance-kpi-card">
            <div className="remittance-kpi-label">Form 15CB CA Certificates</div>
            <div className="remittance-kpi-val">{summary.form_15cb_certificates_count} Certificates</div>
            <div className="remittance-kpi-sub">Issued under Rule 37BB with UDIN verification</div>
          </div>
          <div className={`remittance-kpi-card ${summary.total_section_271_i_penalty_exposure_inr > 0 ? 'danger' : 'success'}`}>
            <div className="remittance-kpi-label">Section 271-I Penalty Risk</div>
            <div className="remittance-kpi-val">{formatINR(summary.total_section_271_i_penalty_exposure_inr)}</div>
            <div className="remittance-kpi-sub">₹1,00,000 per default in Form 15CA/15CB</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="remittance-tabs-nav">
        <button
          className={`remittance-tab-btn ${activeTab === 'REMITTANCES_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('REMITTANCES_LEDGER')}
        >
          <Send className="w-4 h-4" />
          Remittances &amp; Withholding Ledger
        </button>
        <button
          className={`remittance-tab-btn ${activeTab === 'FORM_15CB_CERT' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_15CB_CERT')}
        >
          <FileCheck2 className="w-4 h-4" />
          Form No. 15CB CA Certificate
        </button>
        <button
          className={`remittance-tab-btn ${activeTab === 'FORM_15CA_PARTS' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_15CA_PARTS')}
        >
          <Globe className="w-4 h-4" />
          Form 15CA Electronic Docket
        </button>
        <button
          className={`remittance-tab-btn ${activeTab === 'DTAA_DEFENSE_MEMO' ? 'active' : ''}`}
          onClick={() => setActiveTab('DTAA_DEFENSE_MEMO')}
        >
          <BookOpen className="w-4 h-4" />
          DTAA Treaty &amp; Sec 40(a)(i) Defense
        </button>
        <button
          className={`remittance-tab-btn ${activeTab === 'BENEFICIARY_DIRECTORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('BENEFICIARY_DIRECTORY')}
        >
          <Building2 className="w-4 h-4" />
          Foreign Beneficiaries (TRC &amp; 10F)
        </button>
      </div>

      {/* Tab 1: Remittances Table */}
      {activeTab === 'REMITTANCES_LEDGER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="remittance-filter-bar">
            <input
              type="text"
              placeholder="Search by ID, beneficiary, nature..."
              className="remittance-search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="remittance-select"
              value={partFilter}
              onChange={(e) => setPartFilter(e.target.value)}
            >
              <option value="ALL">All Form 15CA Parts</option>
              <option value="PART_A">Part A (&le; 5 Lakhs)</option>
              <option value="PART_C">Part C (&gt; 5 Lakhs + Form 15CB)</option>
              <option value="PART_D">Part D (Not Chargeable)</option>
            </select>
            <select
              className="remittance-select"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="ALL">All Risk Levels</option>
              <option value="LOW">Low Risk</option>
              <option value="MEDIUM">Medium Risk</option>
              <option value="CRITICAL">Critical (Sec 40(a)(i) Disallowance)</option>
            </select>
          </div>

          <div className="remittance-table-wrap">
            <table className="remittance-table">
              <thead>
                <tr>
                  <th>Remittance ID</th>
                  <th>Beneficiary Name</th>
                  <th>Nature &amp; Currency</th>
                  <th>Amount (INR)</th>
                  <th>Treaty Article</th>
                  <th>Applied Rate</th>
                  <th>TDS Deducted</th>
                  <th>15CA / 15CB Status</th>
                  <th>Sec 40(a)(i) Risk</th>
                  <th>Risk</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRemittances.map((r) => (
                  <tr key={r.remittance_id}>
                    <td>
                      <span className="font-mono text-cyan-400 font-semibold">{r.remittance_id}</span>
                      <div className="text-xs text-slate-500">{r.remittance_date}</div>
                    </td>
                    <td>
                      <div className="font-medium text-slate-200">{r.beneficiary_name}</div>
                      <div className="text-xs text-slate-400">{r.bank_name} ({r.bank_bsr_code})</div>
                    </td>
                    <td>
                      <span className="font-semibold text-slate-300">{r.nature_of_remittance}</span>
                      <div className="text-xs text-slate-400">
                        {r.currency} {r.foreign_amount.toLocaleString()} @ {r.fx_rate}
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-slate-100">{formatINR(r.inr_amount)}</div>
                    </td>
                    <td>
                      <span className="text-amber-300 font-semibold">{r.dtaa_treaty_article}</span>
                      <div className="text-xs text-slate-400">
                        Treaty: {r.dtaa_treaty_rate_pct}% vs Dom: {r.domestic_tax_rate_pct}%
                      </div>
                    </td>
                    <td>
                      <span className="font-bold text-slate-200">{r.applied_tds_rate_pct}%</span>
                    </td>
                    <td>
                      {r.tax_deductible_inr > 0 ? (
                        <div>
                          <div className="font-semibold text-emerald-400">{formatINR(r.tax_actually_deducted_inr)}</div>
                          <div className="text-xs text-slate-400">Due: {formatINR(r.tax_deductible_inr)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">₹0 (Treaty 0%)</span>
                      )}
                    </td>
                    <td>
                      <div>
                        <span className="text-xs font-semibold text-cyan-300">{r.form_15ca_part}</span>
                      </div>
                      <div className="text-xs text-slate-400 font-mono">{r.form_15cb_status}</div>
                    </td>
                    <td>
                      {r.section_40_a_i_disallowance_risk > 0 ? (
                        <span className="text-rose-400 font-bold">{formatINR(r.section_40_a_i_disallowance_risk)}</span>
                      ) : (
                        <span className="text-emerald-400">₹0</span>
                      )}
                    </td>
                    <td>
                      <span className={`remittance-badge badge-${r.risk_level.toLowerCase()}`}>
                        {r.risk_level}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="remittance-btn remittance-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => {
                            setSelectedRemId(r.remittance_id);
                            setActiveTab('FORM_15CB_CERT');
                          }}
                          title="View Form 15CB"
                        >
                          <FileCheck2 className="w-3.5 h-3.5 text-cyan-400" />
                        </button>
                        <button
                          className="remittance-btn remittance-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => setEditingRem(r)}
                          title="Edit Remittance"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                        </button>
                        <button
                          className="remittance-btn remittance-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => handleDelete(r.remittance_id)}
                          title="Delete Remittance"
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

      {/* Tab 2: Form 15CB Certificate */}
      {activeTab === 'FORM_15CB_CERT' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="remittance-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 className="text-lg font-bold text-cyan-400 flex items-center gap-2 m-0">
                <FileCheck2 className="w-5 h-5" />
                Chartered Accountant Certificate in Form No. 15CB
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="text-xs text-slate-400">Select Remittance:</span>
                <select
                  className="remittance-select"
                  value={selectedRemId}
                  onChange={(e) => {
                    setSelectedRemId(e.target.value);
                    fetchForm15CB(e.target.value);
                  }}
                >
                  {remittances.map((r) => (
                    <option key={r.remittance_id} value={r.remittance_id}>
                      {r.remittance_id} - {r.beneficiary_name} ({formatINR(r.inr_amount)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!form15CBData ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                Generating Form 15CB CA Certificate…
              </div>
            ) : (
              <div className="remittance-pre-box">{form15CBData.certificate_text}</div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Form 15CA Multi-Part Docket */}
      {activeTab === 'FORM_15CA_PARTS' && !form15CAData && (
        <div className="remittance-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Loading Electronic Form 15CA Multi-Part Docket…
        </div>
      )}
      {activeTab === 'FORM_15CA_PARTS' && form15CAData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="remittance-card">
            <h3 className="text-lg font-bold text-cyan-400 mb-2 flex items-center gap-2">
              <Globe className="w-5 h-5" />
              Electronic Form 15CA Multi-Part Portal Docket (Rule 37BB)
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Classification of cross-border remittances across statutory Form 15CA parts for filing on incometax.gov.in.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {Object.entries(form15CAData.parts).map(([partTitle, partRemittances]) => (
                <div
                  key={partTitle}
                  style={{
                    background: 'rgba(30, 41, 59, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '8px',
                    padding: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="font-semibold text-cyan-300">
                      {partTitle}
                    </div>
                    <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                      {partRemittances.length} {partRemittances.length === 1 ? 'Transaction' : 'Transactions'}
                    </span>
                  </div>

                  {partRemittances.length > 0 && (
                    <div className="remittance-table-wrap" style={{ marginTop: '0.75rem' }}>
                      <table className="remittance-table">
                        <thead>
                          <tr>
                            <th>Remittance ID</th>
                            <th>Beneficiary Name</th>
                            <th>Currency &amp; Amount</th>
                            <th>INR Equivalent</th>
                            <th>Treaty Article</th>
                            <th>Withholding Rate</th>
                            <th>TDS Deducted</th>
                          </tr>
                        </thead>
                        <tbody>
                          {partRemittances.map((item) => (
                            <tr key={item.remittance_id}>
                              <td className="font-mono text-cyan-400">{item.remittance_id}</td>
                              <td className="font-medium text-slate-200">{item.beneficiary_name}</td>
                              <td>{item.currency} {item.foreign_amount.toLocaleString()}</td>
                              <td className="font-semibold">{formatINR(item.inr_amount)}</td>
                              <td>{item.dtaa_treaty_article}</td>
                              <td className="font-bold">{item.applied_tds_rate_pct}%</td>
                              <td className="text-emerald-400 font-semibold">{formatINR(item.tax_actually_deducted_inr)}</td>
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

      {/* Tab 4: DTAA Defense Memorandum */}
      {activeTab === 'DTAA_DEFENSE_MEMO' && memoData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="remittance-card">
            <h3 className="text-lg font-bold text-cyan-400 mb-1 flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              Section 195 DTAA Treaty Defense &amp; Section 40(a)(i) Expense Protection Docket
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Grounds of defense grounded in *Engineering Analysis Centre (SC)* [432 ITR 471] and Section 90(2) treaty override principles.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {memoData.memorandums.map((m) => (
                <div
                  key={m.remittance_id}
                  style={{
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(6, 182, 212, 0.2)',
                    borderRadius: '8px',
                    padding: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div className="font-bold text-slate-100 text-base">
                      {m.remittance_id} - {m.beneficiary_name} ({m.country})
                    </div>
                    <span className="text-xs text-cyan-300 bg-cyan-950 px-2.5 py-1 rounded border border-cyan-800">
                      {m.treaty_reference}
                    </span>
                  </div>

                  <div className="text-sm text-slate-300 mb-3 bg-slate-900/60 p-3 rounded border border-slate-800">
                    <div className="font-semibold text-amber-300 mb-1">Chargeability Analysis:</div>
                    <div>{m.chargeability_analysis}</div>
                  </div>

                  <div className="text-xs bg-slate-950 p-3 rounded border border-slate-800 text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Supreme Court Precedent: </span>
                    {m.engineering_analysis_precedent}
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3 text-xs">
                    <div className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400">TRC Available: </span>
                      <span className={m.evidentiary_documents.trc_verified ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {m.evidentiary_documents.trc_verified ? 'YES' : 'NO'}
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400">Electronic Form 10F: </span>
                      <span className={m.evidentiary_documents.form_10f_filed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {m.evidentiary_documents.form_10f_filed ? 'YES' : 'NO'}
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400">No-PE Certificate: </span>
                      <span className={m.evidentiary_documents.no_pe_on_record ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {m.evidentiary_documents.no_pe_on_record ? 'YES' : 'NO'}
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400">Beneficial Owner: </span>
                      <span className={m.evidentiary_documents.beneficial_ownership ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {m.evidentiary_documents.beneficial_ownership ? 'YES' : 'NO'}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs bg-rose-950/20 border border-rose-900/40 p-3 rounded text-rose-300 font-medium">
                    {m.section_40_a_i_exposure}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Beneficiary Directory */}
      {activeTab === 'BENEFICIARY_DIRECTORY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="remittance-card">
            <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Foreign Beneficiaries &amp; TRC / Form 10F Verification Directory
            </h3>
            <div className="remittance-table-wrap">
              <table className="remittance-table">
                <thead>
                  <tr>
                    <th>Beneficiary ID</th>
                    <th>Legal Name</th>
                    <th>Country &amp; Tax ID</th>
                    <th>Treaty &amp; Article</th>
                    <th>TRC Valid Until</th>
                    <th>Electronic 10F</th>
                    <th>No-PE Status</th>
                    <th>Treaty Relief Status</th>
                  </tr>
                </thead>
                <tbody>
                  {beneficiaries.map((b) => (
                    <tr key={b.beneficiary_id}>
                      <td className="font-mono text-cyan-400 font-semibold">{b.beneficiary_id}</td>
                      <td>
                        <div className="font-bold text-slate-200">{b.legal_name}</div>
                        <div className="text-xs text-slate-400">{b.address}</div>
                      </td>
                      <td>
                        <span className="font-semibold text-slate-300">{b.country}</span>
                        <div className="text-xs text-slate-400 font-mono">TIN: {b.tax_id}</div>
                      </td>
                      <td>
                        <span className="font-semibold text-amber-300">{b.dtaa_treaty_country}</span>
                        <div className="text-xs text-slate-400">{b.treaty_article}</div>
                      </td>
                      <td>
                        <span className={`font-mono text-xs ${b.trc_available ? 'text-emerald-400' : 'text-rose-400 font-bold'}`}>
                          {b.trc_valid_until}
                        </span>
                      </td>
                      <td>
                        {b.form_10f_electronically_filed ? (
                          <span className="text-emerald-400 text-xs font-semibold">FILED (PORTAL)</span>
                        ) : (
                          <span className="text-rose-400 text-xs font-semibold">MISSING</span>
                        )}
                      </td>
                      <td>
                        {b.no_pe_certificate_obtained ? (
                          <span className="text-emerald-400 text-xs font-semibold">ON RECORD</span>
                        ) : (
                          <span className="text-rose-400 text-xs font-semibold">DEFAULT</span>
                        )}
                      </td>
                      <td>
                        {b.trc_available && b.form_10f_electronically_filed ? (
                          <span className="remittance-badge badge-low flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> TREATY ELIGIBLE
                          </span>
                        ) : (
                          <span className="remittance-badge badge-critical flex items-center gap-1">
                            DOMESTIC 20% ONLY
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showAddModal && (
        <div className="remittance-modal-overlay">
          <div className="remittance-modal">
            <div className="remittance-modal-header">
              <h3>Log Non-Resident Outward Remittance</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit} className="remittance-form-grid">
              <div className="remittance-form-group">
                <label>Foreign Beneficiary</label>
                <select
                  value={formData.beneficiary_id}
                  onChange={(e) => setFormData({ ...formData, beneficiary_id: e.target.value })}
                >
                  {beneficiaries.map((b) => (
                    <option key={b.beneficiary_id} value={b.beneficiary_id}>
                      {b.legal_name} ({b.country})
                    </option>
                  ))}
                </select>
              </div>

              <div className="remittance-form-group">
                <label>Remittance Date</label>
                <input
                  type="date"
                  value={formData.remittance_date}
                  onChange={(e) => setFormData({ ...formData, remittance_date: e.target.value })}
                />
              </div>

              <div className="remittance-form-group">
                <label>Nature of Remittance</label>
                <input
                  type="text"
                  value={formData.nature_of_remittance}
                  onChange={(e) => setFormData({ ...formData, nature_of_remittance: e.target.value })}
                />
              </div>

              <div className="remittance-form-group">
                <label>Foreign Currency Amount</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.foreign_amount}
                  onChange={(e) =>
                    setFormData({ ...formData, foreign_amount: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="remittance-form-group">
                <label>Currency &amp; FX Rate</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <select
                    style={{ width: '80px' }}
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  >
                    <option value="USD">USD</option>
                    <option value="SGD">SGD</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                    <option value="AED">AED</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="FX Rate"
                    value={formData.fx_rate}
                    onChange={(e) =>
                      setFormData({ ...formData, fx_rate: parseFloat(e.target.value) || 1 })
                    }
                  />
                </div>
              </div>

              <div className="remittance-form-group">
                <label>DTAA Treaty Article</label>
                <select
                  value={formData.dtaa_treaty_article}
                  onChange={(e) => setFormData({ ...formData, dtaa_treaty_article: e.target.value })}
                >
                  <option value="Article 12 (Royalties)">Article 12 (Royalties - 10%)</option>
                  <option value="Article 7 (Business Profits)">Article 7 (Business Profits - 0%)</option>
                  <option value="Article 12 (Fees for Included Services)">Article 12 (FTS/FIS - 10%)</option>
                </select>
              </div>

              <div className="remittance-form-group">
                <label>Authorized Dealer Bank</label>
                <input
                  type="text"
                  value={formData.bank_name}
                  onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                />
              </div>

              <div className="remittance-form-group">
                <label>TDS Actually Deducted (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.tax_actually_deducted_inr}
                  onChange={(e) =>
                    setFormData({ ...formData, tax_actually_deducted_inr: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="remittance-form-group full">
                <label>Description of Technology / IP Remitted</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Details of algorithmic models, FPGA cores, cloud GPU clusters or data licenses..."
                />
              </div>

              <div className="remittance-modal-actions full">
                <button
                  type="button"
                  className="remittance-btn remittance-btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="remittance-btn remittance-btn-primary">
                  Ingest &amp; Certify
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRem && (
        <div className="remittance-modal-overlay">
          <div className="remittance-modal">
            <div className="remittance-modal-header">
              <h3>Edit Remittance: {editingRem.remittance_id}</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setEditingRem(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="remittance-form-grid">
              <div className="remittance-form-group">
                <label>TDS Actually Deducted (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingRem.tax_actually_deducted_inr}
                  onChange={(e) =>
                    setEditingRem({
                      ...editingRem,
                      tax_actually_deducted_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="remittance-form-group">
                <label>Form 15CB Status</label>
                <select
                  value={editingRem.form_15cb_status}
                  onChange={(e) =>
                    setEditingRem({
                      ...editingRem,
                      form_15cb_status: e.target.value as any,
                    })
                  }
                >
                  <option value="CERTIFIED_BY_CA">CERTIFIED_BY_CA</option>
                  <option value="PENDING_CERTIFICATION">PENDING_CERTIFICATION</option>
                  <option value="NOT_APPLICABLE_PART_D">NOT_APPLICABLE_PART_D</option>
                  <option value="NOT_APPLICABLE_PART_A">NOT_APPLICABLE_PART_A</option>
                </select>
              </div>

              <div className="remittance-form-group full">
                <label>Audit &amp; Treaty Notes</label>
                <textarea
                  rows={3}
                  value={editingRem.audit_notes}
                  onChange={(e) =>
                    setEditingRem({
                      ...editingRem,
                      audit_notes: e.target.value,
                    })
                  }
                />
              </div>

              <div className="remittance-modal-actions full">
                <button
                  type="button"
                  className="remittance-btn remittance-btn-secondary"
                  onClick={() => setEditingRem(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="remittance-btn remittance-btn-primary">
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
