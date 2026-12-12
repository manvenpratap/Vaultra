import React, { useState, useEffect } from 'react';
import { formatInrZero as formatINR } from '../../utils/formatters';
import {
  Gift,
  FileCheck2,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  BookOpen,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import {
  getBrokerPerks194RList,
  runBrokerPerks194RAutoAudit,
  getBrokerPerks194RForm26Q,
  getBrokerPerks194RMemorandum,
  updateBrokerPerks194RTransaction,
  ingestBrokerPerks194RTransaction,
  deleteBrokerPerks194RTransaction,
  getBrokerPerks194RCsvUrl,
  DeductorBroker,
  BrokerPerk,
  PerkAuditSummary,
  Form26QScheduleData,
  PerkDefenseMemoResponse,
} from '../../utils/api';
import './BrokerPerks194RSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab = 'PERKS_LEDGER' | 'FORM_26AS_RECON' | 'FORM_26Q_SCHEDULE' | 'PGBP_MEMORANDUM' | 'CIRCULAR_12_DECISION';

export const BrokerPerks194RSieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('PERKS_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<PerkAuditSummary | null>(null);
  const [brokers, setBrokers] = useState<DeductorBroker[]>([]);
  const [perks, setPerks] = useState<BrokerPerk[]>([]);
  const [form26QData, setForm26QData] = useState<Form26QScheduleData | null>(null);
  const [memoData, setMemoData] = useState<PerkDefenseMemoResponse | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');

  // Modals
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingPerk, setEditingPerk] = useState<BrokerPerk | null>(null);

  // Ingest form state
  const [formData, setFormData] = useState<Partial<BrokerPerk>>({
    broker_id: 'BRK-ZERODHA',
    broker_name: 'Zerodha Broking Limited',
    broker_pan: 'AABCZ9182E',
    receipt_date: new Date().toISOString().split('T')[0],
    category: 'CONFERENCE_SPONSORSHIP',
    perk_nature: 'TRADER_CONFERENCE_SPONSORSHIP',
    description: '',
    valuation_method: 'INVOICED_ACTUAL_COST',
    gross_fair_market_value: 50000.0,
    cash_component: 0.0,
    kind_component: 50000.0,
    cbdt_circular_12_classification: 'TAXABLE_PERQUISITE',
    tds_actually_deducted_inr: 5000.0,
    tds_deposited_challan_no: '',
    audit_notes: '',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getBrokerPerks194RList();
      if (res.status === 'success') {
        setSummary(res.summary);
        setBrokers(res.deductor_brokers);
        setPerks(res.perks);
      }
    } catch (err) {
      console.error('Failed to load Broker Perks 194R data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchForm26Q = async () => {
    try {
      const res = await getBrokerPerks194RForm26Q();
      if (res.status === 'success') {
        setForm26QData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Form 26Q schedule:', err);
    }
  };

  const fetchMemorandum = async () => {
    try {
      const res = await getBrokerPerks194RMemorandum('ALL');
      if (res.status === 'success') {
        setMemoData(res.data);
      }
    } catch (err) {
      console.error('Failed to load PGBP memorandum:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_26Q_SCHEDULE' && !form26QData) {
      fetchForm26Q();
    } else if (activeTab === 'PGBP_MEMORANDUM' && !memoData) {
      fetchMemorandum();
    }
  }, [activeTab]);

  const handleAutoAudit = async () => {
    setRefreshing(true);
    try {
      await runBrokerPerks194RAutoAudit();
      await fetchData();
      if (form26QData) await fetchForm26Q();
      if (memoData) await fetchMemorandum();
    } catch (err) {
      console.error('Auto audit failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async (perkId: string) => {
    if (!(await requestAppConfirm(`Delete perk record ${perkId} from the ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteBrokerPerks194RTransaction(perkId);
      await fetchData();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedBroker = brokers.find((b) => b.broker_id === formData.broker_id);
      const payload: Partial<BrokerPerk> = {
        ...formData,
        broker_name: selectedBroker ? selectedBroker.broker_name : formData.broker_name,
        broker_pan: selectedBroker ? selectedBroker.broker_pan : formData.broker_pan,
      };
      await ingestBrokerPerks194RTransaction(payload);
      setShowAddModal(false);
      await fetchData();
    } catch (err) {
      console.error('Ingest failed:', err);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPerk) return;
    try {
      await updateBrokerPerks194RTransaction(editingPerk);
      setEditingPerk(null);
      await fetchData();
    } catch (err) {
      console.error('Update failed:', err);
    }
  };

  const filteredPerks = perks.filter((p) => {
    const matchesSearch =
      p.perk_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.broker_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === 'ALL' || p.category === categoryFilter;
    const matchesRisk = riskFilter === 'ALL' || p.risk_level === riskFilter;
    return matchesSearch && matchesCategory && matchesRisk;
  });

  return (
    <div className="perks-container">
      {/* Header */}
      <div className="perks-header">
        <div className="perks-title-area">
          <h2>
            <Gift className="w-6 h-6 text-rose-500" />
            Section 194R &amp; Section 28(iv) Broker Perk / Incentive Valuation Sieve
          </h2>
          <p>
            Fair Market Valuation (Rule 11U/11UA), CBDT Circular 12/2022 Decision Matrix, Form 26Q TDS Audit &amp; Section 271C 100% Penalty Defense
          </p>
        </div>
        <div className="perks-header-actions">
          <button className="perks-btn perks-btn-secondary" onClick={handleAutoAudit} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Re-Auditing...' : 'Run Auto Audit'}
          </button>
          <a
            href={getBrokerPerks194RCsvUrl()}
            download="Section_194R_Broker_Perks_Ledger.csv"
            className="perks-btn perks-btn-secondary"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </a>
          <button className="perks-btn perks-btn-primary" onClick={() => setShowAddModal(true)}>
            <Plus className="w-4 h-4" />
            Log Broker Perk / Incentive
          </button>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center p-8 text-rose-400 gap-2">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span>Auditing broker perks and computing Fair Market Value under Section 194R...</span>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="perks-kpi-grid">
          <div className="perks-kpi-card">
            <div className="perks-kpi-label">Gross Benefits &amp; Perks Received</div>
            <div className="perks-kpi-val">{formatINR(summary.total_gross_perk_value_inr)}</div>
            <div className="perks-kpi-sub">
              {summary.total_perks_count} Benefits across {summary.total_brokers_count} Deductor Brokers
            </div>
          </div>
          <div className="perks-kpi-card warning">
            <div className="perks-kpi-label">Section 28(iv) PGBP Taxable Income</div>
            <div className="perks-kpi-val">{formatINR(summary.total_section_28_iv_taxable_inr)}</div>
            <div className="perks-kpi-sub">Taxable under Business &amp; Profession (Schedule BP)</div>
          </div>
          <div className={`perks-kpi-card ${summary.total_194r_tds_shortfall_inr > 0 ? 'danger' : 'success'}`}>
            <div className="perks-kpi-label">Section 194R TDS Deducted vs Shortfall</div>
            <div className="perks-kpi-val">
              {formatINR(summary.total_194r_tds_deducted_inr)}
            </div>
            <div className="perks-kpi-sub">
              {summary.total_194r_tds_shortfall_inr > 0 ? (
                <span className="text-rose-400 font-semibold">
                  Shortfall: {formatINR(summary.total_194r_tds_shortfall_inr)}
                </span>
              ) : (
                '100% Tax Deducted & Deposited'
              )}
            </div>
          </div>
          <div className={`perks-kpi-card ${summary.total_section_271c_penalty_exposure_inr > 0 ? 'danger' : 'success'}`}>
            <div className="perks-kpi-label">Section 271C 100% Penalty Exposure</div>
            <div className="perks-kpi-val">{formatINR(summary.total_section_271c_penalty_exposure_inr)}</div>
            <div className="perks-kpi-sub">
              {summary.total_section_271c_penalty_exposure_inr > 0
                ? 'Mandatory 100% penalty on omitted TDS'
                : 'Zero Penalty Risk (Compliant)'}
            </div>
          </div>
          <div className="perks-kpi-card success">
            <div className="perks-kpi-label">Excluded Trade Rebates (Circ 12/2022)</div>
            <div className="perks-kpi-val">{formatINR(summary.total_excluded_rebates_inr)}</div>
            <div className="perks-kpi-sub">Commercial discounts exempt from 194R TDS</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="perks-tabs-nav">
        <button
          className={`perks-tab-btn ${activeTab === 'PERKS_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('PERKS_LEDGER')}
        >
          <Gift className="w-4 h-4" />
          Perks &amp; Incentives Ledger
        </button>
        <button
          className={`perks-tab-btn ${activeTab === 'FORM_26AS_RECON' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_26AS_RECON')}
        >
          <ShieldCheck className="w-4 h-4" />
          Form 26AS / AIS 194R Recon
        </button>
        <button
          className={`perks-tab-btn ${activeTab === 'FORM_26Q_SCHEDULE' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_26Q_SCHEDULE')}
        >
          <FileCheck2 className="w-4 h-4" />
          Form 26Q Quarterly Schedule
        </button>
        <button
          className={`perks-tab-btn ${activeTab === 'PGBP_MEMORANDUM' ? 'active' : ''}`}
          onClick={() => setActiveTab('PGBP_MEMORANDUM')}
        >
          <BookOpen className="w-4 h-4" />
          Section 28(iv) &amp; 273B Defense Docket
        </button>
        <button
          className={`perks-tab-btn ${activeTab === 'CIRCULAR_12_DECISION' ? 'active' : ''}`}
          onClick={() => setActiveTab('CIRCULAR_12_DECISION')}
        >
          <CheckCircle2 className="w-4 h-4" />
          CBDT Circular 12/2022 Rules
        </button>
      </div>

      {/* Tab 1: Perks Ledger */}
      {activeTab === 'PERKS_LEDGER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="perks-filter-bar">
            <input
              type="text"
              placeholder="Search by ID, broker, category..."
              className="perks-search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="perks-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="CONFERENCE_SPONSORSHIP">Conference Sponsorship</option>
              <option value="CORPORATE_GIFT">Corporate Gifts (Gold/Luxury)</option>
              <option value="HARDWARE_INFRASTRUCTURE">Hardware Infrastructure</option>
              <option value="COMMERCIAL_DISCOUNT">Commercial Volume Rebates</option>
              <option value="COMPETITION_AWARD">Trading Competition Awards</option>
              <option value="INFRASTRUCTURE_SUBSIDY">Colocation &amp; Feed Subsidies</option>
              <option value="PROMOTIONAL_VOUCHER">Promotional Vouchers</option>
            </select>
            <select
              className="perks-select"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="ALL">All Risk Levels</option>
              <option value="LOW">Low Risk</option>
              <option value="MEDIUM">Medium Risk</option>
              <option value="HIGH">High Risk</option>
              <option value="CRITICAL">Critical (271C Penalty)</option>
            </select>
          </div>

          <div className="perks-table-wrap">
            <table className="perks-table">
              <thead>
                <tr>
                  <th>Perk ID</th>
                  <th>Broker &amp; TAN</th>
                  <th>Category &amp; Description</th>
                  <th>Gross FMV</th>
                  <th>Classification</th>
                  <th>194R TDS (10%)</th>
                  <th>Challan / 26AS</th>
                  <th>Sec 28(iv) PGBP</th>
                  <th>Penalty Exposure</th>
                  <th>Risk</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPerks.map((p) => (
                  <tr key={p.perk_id}>
                    <td>
                      <span className="font-mono text-rose-400 font-semibold">{p.perk_id}</span>
                      <div className="text-xs text-slate-500">{p.receipt_date}</div>
                    </td>
                    <td>
                      <div className="font-medium text-slate-200">{p.broker_name}</div>
                      <div className="text-xs text-slate-400 font-mono">PAN: {p.broker_pan}</div>
                    </td>
                    <td>
                      <span className="font-semibold text-slate-300">{p.category}</span>
                      <div className="text-xs text-slate-400 truncate max-w-xs">{p.description}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-slate-100">{formatINR(p.gross_fair_market_value)}</div>
                      <div className="text-xs text-slate-400">
                        {p.valuation_method}
                      </div>
                    </td>
                    <td>
                      <span className={`perks-badge ${
                        p.cbdt_circular_12_classification === 'TAXABLE_PERQUISITE' ? 'badge-high' : 'badge-low'
                      }`}>
                        {p.cbdt_circular_12_classification}
                      </span>
                    </td>
                    <td>
                      {p.tds_deductible_inr > 0 ? (
                        <div>
                          <div className="font-semibold text-slate-200">{formatINR(p.tds_deductible_inr)}</div>
                          <div className="text-xs text-slate-400">
                            Deducted: {formatINR(p.tds_actually_deducted_inr)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">₹0 (Exempt)</span>
                      )}
                    </td>
                    <td>
                      <div className="text-xs font-mono text-slate-300">{p.tds_deposited_challan_no}</div>
                      <div>
                        {p.form_26as_reconciled ? (
                          <span className="text-xs text-emerald-400 font-semibold">26AS: MATCHED</span>
                        ) : (
                          <span className="text-xs text-rose-400 font-semibold">26AS: MISMATCH</span>
                        )}
                      </div>
                    </td>
                    <td>
                      {p.section_28_iv_taxable_amount > 0 ? (
                        <span className="font-semibold text-amber-300">
                          {formatINR(p.section_28_iv_taxable_amount)}
                        </span>
                      ) : (
                        <span className="text-slate-400">₹0</span>
                      )}
                    </td>
                    <td>
                      {p.penal_tds_exposure_271c > 0 ? (
                        <span className="text-rose-400 font-semibold">
                          {formatINR(p.penal_tds_exposure_271c)}
                        </span>
                      ) : (
                        <span className="text-emerald-400">₹0</span>
                      )}
                    </td>
                    <td>
                      <span className={`perks-badge badge-${p.risk_level.toLowerCase()}`}>
                        {p.risk_level}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="perks-btn perks-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => setEditingPerk(p)}
                          title="Edit Perk"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-rose-400" />
                        </button>
                        <button
                          className="perks-btn perks-btn-secondary"
                          style={{ padding: '0.25rem 0.5rem' }}
                          onClick={() => handleDelete(p.perk_id)}
                          title="Delete Perk"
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

      {/* Tab 2: Form 26AS / AIS Reconciliation */}
      {activeTab === 'FORM_26AS_RECON' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="perks-card">
            <h3 className="text-lg font-bold text-rose-400 mb-2 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" />
              Form 26AS &amp; AIS Section 194R Cross-Verification Matrix
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Reconciles Form 26AS Part A2 and AIS records against physical benefits, corporate sponsorships, and broker gifts.
            </p>

            <div className="perks-table-wrap">
              <table className="perks-table">
                <thead>
                  <tr>
                    <th>Perk ID</th>
                    <th>Deductor Broker</th>
                    <th>Benefit Nature</th>
                    <th>Actual FMV</th>
                    <th>194R TDS Due</th>
                    <th>TDS in 26AS</th>
                    <th>Variance / Shortfall</th>
                    <th>Section 201(1A) Interest</th>
                    <th>Reconciliation Status</th>
                  </tr>
                </thead>
                <tbody>
                  {perks.map((p) => {
                    const shortfall = Math.max(0, p.tds_deductible_inr - p.tds_actually_deducted_inr);
                    return (
                      <tr key={p.perk_id}>
                        <td className="font-mono text-rose-400">{p.perk_id}</td>
                        <td className="font-semibold">{p.broker_name}</td>
                        <td>{p.perk_nature}</td>
                        <td className="font-semibold">{formatINR(p.gross_fair_market_value)}</td>
                        <td>{formatINR(p.tds_deductible_inr)}</td>
                        <td className="font-mono">{formatINR(p.tds_actually_deducted_inr)}</td>
                        <td>
                          {shortfall > 0 ? (
                            <span className="text-rose-400 font-bold">{formatINR(shortfall)}</span>
                          ) : (
                            <span className="text-emerald-400 font-medium">₹0 (Matched)</span>
                          )}
                        </td>
                        <td>
                          {p.penal_interest_201_1a > 0 ? (
                            <span className="text-rose-400 font-semibold">{formatINR(p.penal_interest_201_1a)}</span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td>
                          {p.form_26as_reconciled ? (
                            <span className="perks-badge badge-low flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> VERIFIED 26AS
                            </span>
                          ) : (
                            <span className="perks-badge badge-critical flex items-center gap-1">
                              MISMATCH / UNREPORTED
                            </span>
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

      {/* Tab 3: Form 26Q Quarterly Schedule */}
      {activeTab === 'FORM_26Q_SCHEDULE' && !form26QData && (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Generating Form 26Q Schedule…
        </div>
      )}
      {activeTab === 'FORM_26Q_SCHEDULE' && form26QData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="perks-card">
            <h3 className="text-lg font-bold text-rose-400 mb-2 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5" />
              Form 26Q Quarterly TDS Statement Schedule (Section 194R)
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Quarterly breakdown of perquisites and tax deductions for Form 26Q preparation.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {Object.entries(form26QData.quarters).map(([qKey, qData]) => (
                <div
                  key={qKey}
                  style={{
                    background: 'rgba(30, 41, 59, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '8px',
                    padding: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="font-semibold text-rose-300">
                      {qKey}
                    </div>
                    <div className="text-xs text-slate-300">
                      Gross: <span className="font-bold">{formatINR(qData.gross_val)}</span> |
                      TDS Due: <span className="font-bold">{formatINR(qData.tds_deductible)}</span> |
                      TDS Deposited: <span className="font-bold text-emerald-400">{formatINR(qData.tds_deducted)}</span>
                    </div>
                  </div>

                  {qData.perks.length > 0 && (
                    <div className="perks-table-wrap" style={{ marginTop: '0.75rem' }}>
                      <table className="perks-table">
                        <thead>
                          <tr>
                            <th>Perk ID</th>
                            <th>Broker Name</th>
                            <th>Broker TAN</th>
                            <th>Category</th>
                            <th>Gross Value</th>
                            <th>TDS Deductible</th>
                            <th>TDS Deposited</th>
                            <th>Challan No</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {qData.perks.map((item) => (
                            <tr key={item.perk_id}>
                              <td className="font-mono text-rose-400">{item.perk_id}</td>
                              <td className="font-medium text-slate-200">{item.broker_name}</td>
                              <td className="font-mono text-xs text-slate-400">{item.broker_tan}</td>
                              <td>{item.category}</td>
                              <td className="font-semibold">{formatINR(item.gross_val)}</td>
                              <td>{formatINR(item.tds_deductible)}</td>
                              <td className="font-semibold text-emerald-400">{formatINR(item.tds_deducted)}</td>
                              <td className="font-mono text-xs">{item.challan_no}</td>
                              <td>
                                <span className={`perks-badge ${item.status === 'PAID' ? 'badge-low' : 'badge-critical'}`}>
                                  {item.status}
                                </span>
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

      {/* Tab 4: PGBP Defense Memorandum */}
      {activeTab === 'PGBP_MEMORANDUM' && !memoData && (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
          Loading Section 194R PGBP Defense Memorandum…
        </div>
      )}
      {activeTab === 'PGBP_MEMORANDUM' && memoData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="perks-card">
            <h3 className="text-lg font-bold text-rose-400 mb-1 flex items-center gap-2">
              <BookOpen className="w-5 h-5" />
              Section 28(iv) PGBP Defense Memorandum &amp; Section 273B Reasonable Cause Docket
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Grounds of defense for commercial sales rebates and reasonable cause immunity under Section 273B from Section 271C penalties.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {memoData.memorandums.map((m) => (
                <div
                  key={m.perk_id}
                  style={{
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(244, 63, 94, 0.2)',
                    borderRadius: '8px',
                    padding: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div className="font-bold text-slate-100 text-base">
                      {m.perk_id} - {m.broker_name}
                    </div>
                    <span className="text-xs text-rose-300 bg-rose-950 px-2.5 py-1 rounded border border-rose-800">
                      Date: {m.receipt_date}
                    </span>
                  </div>

                  <div className="text-sm text-slate-300 mb-3 bg-slate-900/60 p-3 rounded border border-slate-800">
                    <div className="font-semibold text-amber-300 mb-1">Statutory Chargeability:</div>
                    <div>{m.statutory_chargeability}</div>
                  </div>

                  <div className="text-xs bg-slate-950 p-3 rounded border border-slate-800 text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Valuation Grounding: </span>
                    {m.valuation_grounding}
                  </div>

                  <div className="text-xs bg-slate-900/50 p-3 rounded border border-slate-800 text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Judicial Precedents: </span>
                    <ul className="list-disc pl-4 mt-1 space-y-1">
                      {m.legal_precedents.map((prec, i) => (
                        <li key={i}>{prec}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="text-xs bg-rose-950/20 border border-rose-900/40 p-3 rounded text-rose-300 font-medium">
                    {m.penalty_271c_defense}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Circular 12/2022 Decision Matrix */}
      {activeTab === 'CIRCULAR_12_DECISION' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="perks-card">
            <h3 className="text-lg font-bold text-rose-400 mb-2 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" />
              CBDT Circular No. 12/2022 &amp; Circular No. 18/2022 Decision Matrix
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              Official CBDT classification rules determining whether benefits received from brokers and fintech platforms attract Section 194R 10% TDS.
            </p>

            <div className="perks-table-wrap">
              <table className="perks-table">
                <thead>
                  <tr>
                    <th>Scenario / Perk Nature</th>
                    <th>CBDT Question Reference</th>
                    <th>194R Applicability</th>
                    <th>Valuation Standard</th>
                    <th>Statutory Treatment</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-semibold text-slate-200">Volume Brokerage Discount / Order Rebates</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.2</td>
                    <td><span className="perks-badge badge-low">EXEMPT / EXCLUDED</span></td>
                    <td>Invoice Credit Note</td>
                    <td>Direct reduction of brokerage expense; outside Section 194R.</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Sponsored Overseas Trader Summits (Flights &amp; 5-Star Hotel)</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.8</td>
                    <td><span className="perks-badge badge-critical">10% TDS MANDATORY</span></td>
                    <td>Actual Invoice Cost</td>
                    <td>Taxable as perquisite under Section 28(iv). 10% TDS required.</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Gold Bullion / Festive Gifts (Diwali Coins)</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.3</td>
                    <td><span className="perks-badge badge-critical">10% TDS MANDATORY</span></td>
                    <td>Rule 11UA FMV</td>
                    <td>Benefit in kind; broker must ensure tax paid before physical delivery.</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Gifted Quant Workstations / Trading Terminals</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.3</td>
                    <td><span className="perks-badge badge-critical">10% TDS MANDATORY</span></td>
                    <td>Invoiced Cost</td>
                    <td>Capital asset perquisite taxable under Section 28(iv).</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Trading Championship Cash Prize Pool</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.1</td>
                    <td><span className="perks-badge badge-critical">10% TDS MANDATORY</span></td>
                    <td>Cash Amount</td>
                    <td>TDS deducted at source net of cash payout.</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Free Sandbox API Credits (&le; ₹20,000 in FY)</td>
                    <td className="font-mono text-xs text-sky-400">Section 194R 1st Proviso</td>
                    <td><span className="perks-badge badge-low">BELOW THRESHOLD</span></td>
                    <td>Ordinary Market Price</td>
                    <td>Exempt if aggregate broker perks in FY do not exceed ₹20,000.</td>
                  </tr>
                  <tr>
                    <td className="font-semibold text-slate-200">Co-Location Server Port Fee Waiver</td>
                    <td className="font-mono text-xs text-sky-400">Circular 12/2022 Q.3</td>
                    <td><span className="perks-badge badge-critical">10% TDS MANDATORY</span></td>
                    <td>Market Subscription Rate</td>
                    <td>Taxable benefit; advance tax payment challan required.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showAddModal && (
        <div className="perks-modal-overlay">
          <div className="perks-modal">
            <div className="perks-modal-header">
              <h3>Log Broker Perk / Incentive</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setShowAddModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit} className="perks-form-grid">
              <div className="perks-form-group">
                <label>Deductor Broker</label>
                <select
                  value={formData.broker_id}
                  onChange={(e) => setFormData({ ...formData, broker_id: e.target.value })}
                >
                  {brokers.map((b) => (
                    <option key={b.broker_id} value={b.broker_id}>
                      {b.broker_name} (PAN: {b.broker_pan})
                    </option>
                  ))}
                </select>
              </div>

              <div className="perks-form-group">
                <label>Receipt Date</label>
                <input
                  type="date"
                  value={formData.receipt_date}
                  onChange={(e) => setFormData({ ...formData, receipt_date: e.target.value })}
                />
              </div>

              <div className="perks-form-group">
                <label>Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  <option value="CONFERENCE_SPONSORSHIP">Conference Sponsorship</option>
                  <option value="CORPORATE_GIFT">Corporate Gift (Gold / Luxury)</option>
                  <option value="HARDWARE_INFRASTRUCTURE">Hardware Infrastructure</option>
                  <option value="COMMERCIAL_DISCOUNT">Commercial Volume Rebate</option>
                  <option value="COMPETITION_AWARD">Trading Competition Award</option>
                  <option value="INFRASTRUCTURE_SUBSIDY">Colocation &amp; Data Subsidy</option>
                  <option value="PROMOTIONAL_VOUCHER">Promotional Voucher</option>
                </select>
              </div>

              <div className="perks-form-group">
                <label>Perk Nature / Head</label>
                <input
                  type="text"
                  value={formData.perk_nature}
                  onChange={(e) => setFormData({ ...formData, perk_nature: e.target.value })}
                />
              </div>

              <div className="perks-form-group">
                <label>Gross Fair Market Value (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.gross_fair_market_value}
                  onChange={(e) =>
                    setFormData({ ...formData, gross_fair_market_value: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="perks-form-group">
                <label>Valuation Method</label>
                <select
                  value={formData.valuation_method}
                  onChange={(e) => setFormData({ ...formData, valuation_method: e.target.value })}
                >
                  <option value="INVOICED_ACTUAL_COST">Invoiced Actual Cost</option>
                  <option value="RULE_11UA_FMV">Rule 11UA FMV (Gold / Listed)</option>
                  <option value="COMMERCIAL_INVOICE_CREDIT">Commercial Invoice Credit</option>
                  <option value="CASH_TRANSACTION_VALUE">Cash Transaction Value</option>
                  <option value="FAIR_MARKET_SUBSCRIPTION_RATE">Market Subscription Rate</option>
                </select>
              </div>

              <div className="perks-form-group">
                <label>CBDT Circular 12/2022 Classification</label>
                <select
                  value={formData.cbdt_circular_12_classification}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      cbdt_circular_12_classification: e.target.value as any,
                    })
                  }
                >
                  <option value="TAXABLE_PERQUISITE">Taxable Perquisite (10% TDS)</option>
                  <option value="SALES_REBATE_EXCLUDED">Sales Rebate Excluded (Circular 12 Q.2)</option>
                  <option value="BELOW_STATUTORY_THRESHOLD">Below Statutory Threshold (&le; ₹20,000)</option>
                </select>
              </div>

              <div className="perks-form-group">
                <label>TDS Actually Deducted (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.tds_actually_deducted_inr}
                  onChange={(e) =>
                    setFormData({ ...formData, tds_actually_deducted_inr: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="perks-form-group full">
                <label>Description of Benefit / Incentive</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Details of sponsored conference, gift items, hardware specs or volume rebates..."
                />
              </div>

              <div className="perks-modal-actions full">
                <button
                  type="button"
                  className="perks-btn perks-btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="perks-btn perks-btn-primary">
                  Ingest &amp; Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingPerk && (
        <div className="perks-modal-overlay">
          <div className="perks-modal">
            <div className="perks-modal-header">
              <h3>Edit Perk: {editingPerk.perk_id}</h3>
              <button
                className="text-slate-400 hover:text-white"
                onClick={() => setEditingPerk(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUpdateSubmit} className="perks-form-grid">
              <div className="perks-form-group">
                <label>Gross Fair Market Value (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingPerk.gross_fair_market_value}
                  onChange={(e) =>
                    setEditingPerk({
                      ...editingPerk,
                      gross_fair_market_value: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="perks-form-group">
                <label>TDS Actually Deducted (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingPerk.tds_actually_deducted_inr}
                  onChange={(e) =>
                    setEditingPerk({
                      ...editingPerk,
                      tds_actually_deducted_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="perks-form-group">
                <label>Challan No / BSR Code</label>
                <input
                  type="text"
                  value={editingPerk.tds_deposited_challan_no}
                  onChange={(e) =>
                    setEditingPerk({
                      ...editingPerk,
                      tds_deposited_challan_no: e.target.value,
                    })
                  }
                />
              </div>

              <div className="perks-form-group">
                <label>Form 26AS Reconciled</label>
                <select
                  value={editingPerk.form_26as_reconciled ? 'YES' : 'NO'}
                  onChange={(e) =>
                    setEditingPerk({
                      ...editingPerk,
                      form_26as_reconciled: e.target.value === 'YES',
                    })
                  }
                >
                  <option value="YES">YES (Reflected in 26AS)</option>
                  <option value="NO">NO (Mismatch / Unreported)</option>
                </select>
              </div>

              <div className="perks-form-group full">
                <label>Audit &amp; Legal Notes</label>
                <textarea
                  rows={3}
                  value={editingPerk.audit_notes}
                  onChange={(e) =>
                    setEditingPerk({
                      ...editingPerk,
                      audit_notes: e.target.value,
                    })
                  }
                />
              </div>

              <div className="perks-modal-actions full">
                <button
                  type="button"
                  className="perks-btn perks-btn-secondary"
                  onClick={() => setEditingPerk(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="perks-btn perks-btn-primary">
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
