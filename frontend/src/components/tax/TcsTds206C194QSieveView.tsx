import React, { useState, useEffect } from 'react';
import { formatInrZero as formatINR } from '../../utils/formatters';
import {
  ArrowLeftRight,
  ShieldAlert,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Copy,
  Check,
  Scale,
  Users,
} from 'lucide-react';
import {
  getTcsTds206C194QList,
  runTcsTds206C194QAutoAudit,
  getTcsTds206C194QForm27EQ,
  getTcsTds206C194QConflictNotice,
  updateTcsTds206C194QTransaction,
  ingestTcsTds206C194QTransaction,
  deleteTcsTds206C194QTransaction,
  getTcsTds206C194QCsvUrl,
  TcsTds206C194QSummary,
  Counterparty206C194Q,
  Transaction206C194Q,
  Form27EQScheduleItem,
} from '../../utils/api';
import './TcsTds206C194QSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab = 'ARBITRAGE_LEDGER' | 'FORM_27EQ_SCHEDULES' | 'CONFLICT_RESOLUTION_NOTICES' | 'COUNTERPARTY_DIRECTORY';

export const TcsTds206C194QSieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ARBITRAGE_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<TcsTds206C194QSummary | null>(null);
  const [counterparties, setCounterparties] = useState<Counterparty206C194Q[]>([]);
  const [transactions, setTransactions] = useState<Transaction206C194Q[]>([]);
  const [form27EQSchedules, setForm27EQSchedules] = useState<Form27EQScheduleItem[]>([]);
  const [selectedQuarter, setSelectedQuarter] = useState<string>('ALL');
  const [selectedNoticeTxnId, setSelectedNoticeTxnId] = useState<string>('TXN-TDS-001');
  const [noticeData, setNoticeData] = useState<any>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [editingTxn, setEditingTxn] = useState<Transaction206C194Q | null>(null);

  // Form state
  const [formData, setFormData] = useState<Partial<Transaction206C194Q>>({
    counterparty_id: 'CP-101',
    counterparty_name: 'Alpha Bullion & Gold Refineries Pvt Ltd',
    transaction_date: new Date().toISOString().split('T')[0],
    transaction_type: 'PURCHASE_OF_GOODS',
    description: '',
    gross_amount_inr: 6000000.0,
    is_rse_exchange_traded: false,
    tax_actually_deducted_194q_inr: 1000.0,
    tax_collected_by_seller_206c1h_inr: 0.0,
    form_26q_quarter: 'Q3',
    form_27eq_quarter: 'NONE',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getTcsTds206C194QList();
      if (res.status === 'success') {
        setSummary(res.summary);
        setCounterparties(res.counterparties);
        setTransactions(res.transactions);
      }
    } catch (err) {
      console.error('Failed to load Section 206C(1H)/194Q data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchForm27EQ = async (quarter: string = 'ALL') => {
    try {
      const res = await getTcsTds206C194QForm27EQ(quarter);
      if (res.status === 'success') {
        setForm27EQSchedules(res.data.schedules);
      }
    } catch (err) {
      console.error('Failed to load Form 27EQ schedule:', err);
    }
  };

  const fetchNotice = async (txnId: string) => {
    try {
      const res = await getTcsTds206C194QConflictNotice(txnId);
      if (res.status === 'success') {
        setNoticeData(res.data);
      }
    } catch (err) {
      console.error('Failed to load conflict notice:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_27EQ_SCHEDULES') {
      fetchForm27EQ(selectedQuarter);
    } else if (activeTab === 'CONFLICT_RESOLUTION_NOTICES') {
      fetchNotice(selectedNoticeTxnId);
    }
  }, [activeTab, selectedQuarter, selectedNoticeTxnId]);

  const handleAutoAudit = async () => {
    setRefreshing(true);
    try {
      await runTcsTds206C194QAutoAudit();
      await fetchData();
    } catch (err) {
      console.error('Auto-audit failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyNotice = () => {
    if (noticeData?.notice_text) {
      navigator.clipboard.writeText(noticeData.notice_text);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingTxn) return;
    try {
      await updateTcsTds206C194QTransaction({
        transaction_id: editingTxn.transaction_id,
        gross_amount_inr: editingTxn.gross_amount_inr,
        tax_actually_deducted_194q_inr: editingTxn.tax_actually_deducted_194q_inr,
        tax_collected_by_seller_206c1h_inr: editingTxn.tax_collected_by_seller_206c1h_inr,
        description: editingTxn.description,
      });
      setEditingTxn(null);
      await fetchData();
    } catch (err) {
      console.error('Failed to update transaction:', err);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestTcsTds206C194QTransaction(formData);
      setShowAddModal(false);
      await fetchData();
    } catch (err) {
      console.error('Failed to ingest transaction:', err);
    }
  };

  const handleDelete = async (txnId: string) => {
    if (!(await requestAppConfirm(`Delete transaction ${txnId} from statutory ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteTcsTds206C194QTransaction(txnId);
      await fetchData();
    } catch (err) {
      console.error('Failed to delete transaction:', err);
    }
  };

  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch =
      t.counterparty_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.transaction_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'ALL' || t.transaction_type === typeFilter;
    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  if (loading && !summary) {
    return (
      <div className="tcs-tds-loading">
        <RefreshCw className="spin-icon" size={24} />
        <span>Loading Section 206C(1H) & 194Q Arbitrage Sieve...</span>
      </div>
    );
  }

  return (
    <div className="tcs-tds-sieve-container">
      {/* Header Bar */}
      <div className="tcs-tds-header">
        <div className="tcs-tds-title-group">
          <div className="tcs-tds-icon-badge">
            <ArrowLeftRight size={24} className="accent-icon" />
          </div>
          <div>
            <div className="tcs-tds-badge-row">
              <span className="badge badge-accent">Statutory Interplay Sieve</span>
              <span className="badge badge-subtle">AY 2025-26 (FY 2024-25)</span>
              <span className="badge badge-highlight">₹50L Threshold Sieve</span>
            </div>
            <h1 className="tcs-tds-title">Section 206C(1H) vs Section 194Q TCS-TDS Arbitrage Sieve</h1>
            <p className="tcs-tds-subtitle">
              Automates ₹10Cr turnover prerequisite verification, enforces statutory Section 194Q primacy over Section 206C(1H),
              resolves double-taxation billing conflicts, mitigates Section 40(a)(ia) 30% PGBP disallowances, and generates Form 27EQ schedules.
            </p>
          </div>
        </div>

        <div className="tcs-tds-action-bar">
          <button
            className="btn btn-secondary"
            onClick={handleAutoAudit}
            disabled={refreshing}
            title="Re-run statutory audit against ₹50L thresholds and ₹10Cr turnover tests"
          >
            <RefreshCw size={15} className={refreshing ? 'spin-icon' : ''} />
            <span>{refreshing ? 'Auditing...' : 'Run Audit'}</span>
          </button>
          <a
            className="btn btn-secondary"
            href={getTcsTds206C194QCsvUrl()}
            download
            title="Export complete 206C(1H)/194Q ledger as RFC-4180 CSV"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </a>
          <button
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
            title="Ingest new high-value purchase or sale transaction"
          >
            <Plus size={15} />
            <span>New Transaction</span>
          </button>
        </div>
      </div>

      {/* Statutory KPI Grid */}
      {summary && (
        <div className="tcs-tds-kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Gross Transaction Volume</div>
            <div className="kpi-value">{formatINR(summary.total_gross_volume_inr)}</div>
            <div className="kpi-subtext">
              Purchases: {formatINR(summary.total_purchases_inr)} | Sales: {formatINR(summary.total_sales_inr)}
            </div>
          </div>

          <div className="kpi-card highlight-gold">
            <div className="kpi-label">Taxable Base &gt; ₹50 Lakhs</div>
            <div className="kpi-value">{formatINR(summary.total_taxable_base_over_50l_inr)}</div>
            <div className="kpi-subtext">
              Assessee Prior FY Turnover: &gt; ₹10Cr ({summary.buyer_turnover_exceeds_10cr ? '194Q Primacy Active' : 'Exempt'})
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Section 194Q TDS Deducted</div>
            <div className="kpi-value">{formatINR(summary.total_194q_tds_deducted_inr)}</div>
            <div className="kpi-subtext">
              Deductible: {formatINR(summary.total_194q_tds_deductible_inr)} (0.1% / 5.0% Non-Filer)
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">Section 206C(1H) TCS Collected</div>
            <div className="kpi-value">{formatINR(summary.total_206c1h_tcs_collected_inr)}</div>
            <div className="kpi-subtext">
              Sales to &lt;= ₹10Cr buyers | Form 27EQ Scheduled
            </div>
          </div>

          <div className={`kpi-card ${summary.total_section_40_a_ia_disallowance_exposure_inr > 0 ? 'alert-red' : 'status-clean'}`}>
            <div className="kpi-label">Sec 40(a)(ia) 30% Disallowance Exposure</div>
            <div className="kpi-value">{formatINR(summary.total_section_40_a_ia_disallowance_exposure_inr)}</div>
            <div className="kpi-subtext">
              {summary.total_section_40_a_ia_disallowance_exposure_inr > 0
                ? 'CRITICAL: 194Q TDS Omission detected!'
                : 'Zero disallowance exposure under PGBP'}
            </div>
          </div>

          <div className={`kpi-card ${summary.double_taxation_conflicts_count > 0 ? 'alert-amber' : 'status-clean'}`}>
            <div className="kpi-label">Double Tax Conflicts & Compliance</div>
            <div className="kpi-value">
              {summary.double_taxation_conflicts_count} <span className="kpi-score-badge">Score: {summary.compliance_score_pct}%</span>
            </div>
            <div className="kpi-subtext">
              {summary.double_taxation_conflicts_count > 0
                ? 'Seller billed 206C(1H) TCS despite 194Q TDS'
                : '100% harmonious tax deductions'}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="tcs-tds-tabs">
        <button
          className={`tab-btn ${activeTab === 'ARBITRAGE_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('ARBITRAGE_LEDGER')}
        >
          <Scale size={16} />
          <span>Arbitrage & Interplay Ledger ({transactions.length})</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'FORM_27EQ_SCHEDULES' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_27EQ_SCHEDULES')}
        >
          <FileText size={16} />
          <span>Form 27EQ Quarterly Schedules</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'CONFLICT_RESOLUTION_NOTICES' ? 'active' : ''}`}
          onClick={() => setActiveTab('CONFLICT_RESOLUTION_NOTICES')}
        >
          <ShieldAlert size={16} />
          <span>Section 206C(1H) Reversal Requisitions</span>
        </button>
        <button
          className={`tab-btn ${activeTab === 'COUNTERPARTY_DIRECTORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('COUNTERPARTY_DIRECTORY')}
        >
          <Users size={16} />
          <span>Counterparty ₹50L Threshold Radars ({counterparties.length})</span>
        </button>
      </div>

      {/* Tab 1: Arbitrage & Interplay Ledger */}
      {activeTab === 'ARBITRAGE_LEDGER' && (
        <div className="tab-pane">
          {/* Filter Bar */}
          <div className="filter-bar">
            <div className="search-box">
              <input
                type="text"
                placeholder="Search by counterparty, transaction ID, asset description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field"
              />
            </div>
            <div className="select-group">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="select-field"
              >
                <option value="ALL">All Types (Purchases & Sales)</option>
                <option value="PURCHASE_OF_GOODS">Purchases (Assessee Buyer)</option>
                <option value="SALE_OF_GOODS">Sales (Assessee Seller)</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="select-field"
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLIANT_ZERO_CONFLICT">Compliant (Zero Conflict)</option>
                <option value="DOUBLE_TAXATION_CONFLICT">Double Taxation Conflict</option>
                <option value="TDS_OMISSION_DISALLOWANCE_EXPOSURE">TDS Omission Exposure</option>
                <option value="HIGHER_RATE_NON_FILER_APPLIED">Higher Rate Non-Filer</option>
                <option value="STATUTORILY_EXEMPT">Statutorily Exempt (RSE)</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="table-responsive">
            <table className="tcs-tds-table">
              <thead>
                <tr>
                  <th>Transaction ID / Date</th>
                  <th>Counterparty</th>
                  <th>Type & Asset</th>
                  <th>Gross Value</th>
                  <th>Base &gt; ₹50L</th>
                  <th>Statutory Regime</th>
                  <th>Rate</th>
                  <th>194Q TDS / 206C(1H) TCS</th>
                  <th>Status & Risk</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((t) => (
                  <tr key={t.transaction_id} className={`row-status-${t.status.toLowerCase()}`}>
                    <td>
                      <div className="font-mono text-sm">{t.transaction_id}</div>
                      <div className="text-xs text-muted">{t.transaction_date}</div>
                    </td>
                    <td>
                      <div className="font-medium">{t.counterparty_name}</div>
                      <div className="text-xs text-muted">ID: {t.counterparty_id}</div>
                    </td>
                    <td>
                      <span className={`pill-type pill-${t.transaction_type.toLowerCase()}`}>
                        {t.transaction_type === 'PURCHASE_OF_GOODS' ? 'BUY (Assessee)' : 'SELL (Assessee)'}
                      </span>
                      <div className="text-xs text-muted desc-truncate" title={t.description}>
                        {t.description}
                      </div>
                    </td>
                    <td className="font-mono font-medium">{formatINR(t.gross_amount_inr)}</td>
                    <td className="font-mono text-gold">{formatINR(t.taxable_amount_over_50l_inr)}</td>
                    <td>
                      <span className="pill-regime">
                        {t.statutory_regime_hierarchy.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="font-mono">{t.applicable_rate_pct}%</td>
                    <td>
                      <div className="font-mono text-xs">
                        194Q: {formatINR(t.tax_actually_deducted_194q_inr)}
                      </div>
                      <div className="font-mono text-xs text-muted">
                        206C: {formatINR(t.tax_collected_by_seller_206c1h_inr)}
                      </div>
                    </td>
                    <td>
                      <div className="status-cell">
                        {t.status === 'COMPLIANT_ZERO_CONFLICT' && (
                          <span className="badge badge-clean">
                            <CheckCircle2 size={12} /> Compliant
                          </span>
                        )}
                        {t.status === 'DOUBLE_TAXATION_CONFLICT' && (
                          <span className="badge badge-conflict">
                            <AlertTriangle size={12} /> Double Tax
                          </span>
                        )}
                        {t.status === 'TDS_OMISSION_DISALLOWANCE_EXPOSURE' && (
                          <span className="badge badge-danger">
                            <ShieldAlert size={12} /> Sec 40(a)(ia) Risk
                          </span>
                        )}
                        {t.status === 'HIGHER_RATE_NON_FILER_APPLIED' && (
                          <span className="badge badge-warning">
                            <AlertTriangle size={12} /> 5% Non-Filer
                          </span>
                        )}
                        {t.status === 'STATUTORILY_EXEMPT' && (
                          <span className="badge badge-subtle">
                            <CheckCircle2 size={12} /> RSE Exempt
                          </span>
                        )}
                        {t.section_40_a_ia_disallowance_risk_inr > 0 && (
                          <div className="text-danger text-xs font-mono mt-1">
                            Disallowance: {formatINR(t.section_40_a_ia_disallowance_risk_inr)}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="action-buttons">
                        {t.status === 'DOUBLE_TAXATION_CONFLICT' && (
                          <button
                            className="btn-icon text-amber"
                            title="Generate Section 206C(1H) Reversal Notice"
                            onClick={() => {
                              setSelectedNoticeTxnId(t.transaction_id);
                              setActiveTab('CONFLICT_RESOLUTION_NOTICES');
                            }}
                          >
                            <ShieldAlert size={14} />
                          </button>
                        )}
                        <button
                          className="btn-icon"
                          title="Edit transaction details"
                          onClick={() => setEditingTxn(t)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          className="btn-icon text-danger"
                          title="Delete transaction"
                          onClick={() => handleDelete(t.transaction_id)}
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

      {/* Tab 2: Form 27EQ Quarterly Schedules */}
      {activeTab === 'FORM_27EQ_SCHEDULES' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Quarterly Form 27EQ Electronic TCS Return Ledger</h2>
              <p className="pane-subtitle">
                Official filing schedule for TCS collected under Section 206C(1H) on sales exceeding ₹50 Lakhs.
                Late filing triggers Section 234E late fee of ₹200/day.
              </p>
            </div>
            <div className="quarter-filter-group">
              <span className="text-xs text-muted">Filter Quarter:</span>
              {['ALL', 'Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                <button
                  key={q}
                  className={`btn-quarter ${selectedQuarter === q ? 'active' : ''}`}
                  onClick={() => setSelectedQuarter(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="table-responsive">
            <table className="tcs-tds-table">
              <thead>
                <tr>
                  <th>Transaction ID / Date</th>
                  <th>Quarter</th>
                  <th>Collectee / Customer</th>
                  <th>Collection Code</th>
                  <th>Gross Amount</th>
                  <th>Taxable Base &gt; ₹50L</th>
                  <th>TCS Rate</th>
                  <th>TCS Collected</th>
                  <th>Challan Status</th>
                  <th>Statutory Due Date</th>
                </tr>
              </thead>
              <tbody>
                {form27EQSchedules.map((s) => (
                  <tr key={s.transaction_id}>
                    <td>
                      <div className="font-mono text-sm">{s.transaction_id}</div>
                      <div className="text-xs text-muted">{s.transaction_date}</div>
                    </td>
                    <td>
                      <span className="badge badge-accent">{s.quarter}</span>
                    </td>
                    <td>
                      <div className="font-medium">{s.party_name}</div>
                      <div className="text-xs text-muted">PAN ID: {s.party_id}</div>
                    </td>
                    <td className="text-xs text-muted">{s.collection_code}</td>
                    <td className="font-mono">{formatINR(s.gross_amount)}</td>
                    <td className="font-mono text-gold">{formatINR(s.taxable_amount)}</td>
                    <td className="font-mono">{s.tcs_rate_pct}%</td>
                    <td className="font-mono font-medium text-success">{formatINR(s.tcs_collected_inr)}</td>
                    <td>
                      <span className="badge badge-clean">
                        <CheckCircle2 size={12} /> {s.challan_status}
                      </span>
                    </td>
                    <td className="font-mono text-xs">{s.due_date}</td>
                  </tr>
                ))}
                {form27EQSchedules.length === 0 && (
                  <tr>
                    <td colSpan={10} className="empty-state">
                      {loading
                        ? `Generating Form 27EQ TCS schedules for ${selectedQuarter}…`
                        : `No sales transactions requiring Form 27EQ TCS filing for ${selectedQuarter}.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Section 206C(1H) Reversal Requisitions */}
      {activeTab === 'CONFLICT_RESOLUTION_NOTICES' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Statutory Legal Requisition & Reversal Demand Notice</h2>
              <p className="pane-subtitle">
                Grounded in the Second Proviso to Section 206C(1H) read with CBDT Circular No. 13 of 2021 (Question 4).
                Demands immediate reversal of wrongfully billed TCS when buyer has already deducted Section 194Q TDS.
              </p>
            </div>
            <div className="notice-selector-group">
              <select
                value={selectedNoticeTxnId}
                onChange={(e) => setSelectedNoticeTxnId(e.target.value)}
                className="select-field"
              >
                {transactions
                  .filter((t) => t.status === 'DOUBLE_TAXATION_CONFLICT' || t.transaction_type === 'PURCHASE_OF_GOODS')
                  .map((t) => (
                    <option key={t.transaction_id} value={t.transaction_id}>
                      {t.transaction_id} - {t.counterparty_name} (₹{formatINR(t.tax_collected_by_seller_206c1h_inr)} TCS)
                    </option>
                  ))}
              </select>
              <button className="btn btn-secondary" onClick={handleCopyNotice}>
                {copiedNotice ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                <span>{copiedNotice ? 'Copied to Clipboard!' : 'Copy Notice'}</span>
              </button>
            </div>
          </div>

          {!noticeData ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
              Drafting Section 206C(1H) reversal requisition notice…
            </div>
          ) : (
            <div className="notice-container">
              <div className="notice-metadata-bar">
                <div>
                  <span className="meta-label">Target Transaction:</span> {noticeData.transaction_id}
                </div>
                <div>
                  <span className="meta-label">Vendor / Seller:</span> {noticeData.counterparty_name}
                </div>
                <div>
                  <span className="meta-label">TCS to be Reversed:</span>{' '}
                  <span className="text-danger font-mono font-medium">
                    {formatINR(noticeData.tcs_to_be_reversed_inr)}
                  </span>
                </div>
                <div>
                  <span className="meta-label">Statutory Ground:</span> {noticeData.statutory_ground}
                </div>
              </div>
              <pre className="notice-text-block">{noticeData.notice_text}</pre>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Counterparty Directory & ₹50L Threshold Radars */}
      {activeTab === 'COUNTERPARTY_DIRECTORY' && (
        <div className="tab-pane">
          <div className="pane-header-row">
            <div>
              <h2 className="pane-title">Counterparty ₹50 Lakh Statutory Threshold Tracking</h2>
              <p className="pane-subtitle">
                Monitors aggregate FY transaction volumes against the statutory ₹50,00,000 threshold and verifies
                prior-year &gt; ₹10 Crore turnover status and Section 206AB/206CCA non-filer classifications.
              </p>
            </div>
          </div>

          <div className="counterparty-grid">
            {counterparties.map((cp) => {
              const threshold = 5000000.0;
              const pctUsed = Math.min(100.0, (cp.aggregate_fy_transaction_value_inr / threshold) * 100.0);
              const isBreached = cp.aggregate_fy_transaction_value_inr > threshold;

              return (
                <div key={cp.counterparty_id} className="counterparty-card">
                  <div className="cp-header">
                    <div>
                      <div className="cp-name">{cp.legal_name}</div>
                      <div className="cp-id">ID: {cp.counterparty_id} | PAN: {cp.pan}</div>
                    </div>
                    <span className={`pill-type pill-${cp.nature_of_relationship.toLowerCase()}`}>
                      {cp.nature_of_relationship.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="cp-body">
                    <div className="cp-stat-row">
                      <span className="text-muted">Prior FY Turnover:</span>
                      <span className="font-mono">{formatINR(cp.preceding_fy_turnover_inr)}</span>
                    </div>
                    <div className="cp-stat-row">
                      <span className="text-muted">Turnover &gt; ₹10Cr Test:</span>
                      <span className={`badge ${cp.turnover_exceeds_10cr ? 'badge-clean' : 'badge-subtle'}`}>
                        {cp.turnover_exceeds_10cr ? 'EXCEEDS ₹10CR' : 'BELOW ₹10CR'}
                      </span>
                    </div>
                    <div className="cp-stat-row">
                      <span className="text-muted">206AB / 206CCA Status:</span>
                      <span
                        className={`badge ${
                          cp.section_206ab_206cca_status === 'COMPLIANT_FILER' ? 'badge-clean' : 'badge-danger'
                        }`}
                      >
                        {cp.section_206ab_206cca_status === 'COMPLIANT_FILER' ? 'Compliant Filer (0.1%)' : 'Specified Non-Filer (5.0%)'}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="threshold-meter">
                      <div className="meter-label-row">
                        <span>FY Aggregate Volume: {formatINR(cp.aggregate_fy_transaction_value_inr)}</span>
                        <span className={isBreached ? 'text-gold font-medium' : 'text-muted'}>
                          {isBreached ? 'Threshold Breached (Taxable)' : `${pctUsed.toFixed(0)}% of ₹50L Cap`}
                        </span>
                      </div>
                      <div className="progress-bar-bg">
                        <div
                          className={`progress-bar-fill ${isBreached ? 'fill-gold' : 'fill-accent'}`}
                          style={{ width: `${pctUsed}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTxn && (
        <div className="modal-backdrop">
          <div className="modal-dialog">
            <div className="modal-header">
              <h3>Edit Transaction: {editingTxn.transaction_id}</h3>
              <button className="modal-close" onClick={() => setEditingTxn(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Description</label>
                <input
                  type="text"
                  value={editingTxn.description}
                  onChange={(e) => setEditingTxn({ ...editingTxn, description: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Gross Amount (INR)</label>
                <input
                  type="number"
                  value={editingTxn.gross_amount_inr}
                  onChange={(e) =>
                    setEditingTxn({ ...editingTxn, gross_amount_inr: parseFloat(e.target.value) || 0 })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Actual Section 194Q TDS Deducted (INR)</label>
                <input
                  type="number"
                  value={editingTxn.tax_actually_deducted_194q_inr}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      tax_actually_deducted_194q_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Actual Section 206C(1H) TCS Collected (INR)</label>
                <input
                  type="number"
                  value={editingTxn.tax_collected_by_seller_206c1h_inr}
                  onChange={(e) =>
                    setEditingTxn({
                      ...editingTxn,
                      tax_collected_by_seller_206c1h_inr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="input-field"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setEditingTxn(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveEdit}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {showAddModal && (
        <div className="modal-backdrop">
          <div className="modal-dialog">
            <div className="modal-header">
              <h3>Ingest High-Value Goods/Securities Transaction</h3>
              <button className="modal-close" onClick={() => setShowAddModal(false)}>
                &times;
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Counterparty</label>
                  <select
                    value={formData.counterparty_id}
                    onChange={(e) => {
                      const cp = counterparties.find((c) => c.counterparty_id === e.target.value);
                      setFormData({
                        ...formData,
                        counterparty_id: e.target.value,
                        counterparty_name: cp ? cp.legal_name : '',
                      });
                    }}
                    className="select-field"
                  >
                    {counterparties.map((cp) => (
                      <option key={cp.counterparty_id} value={cp.counterparty_id}>
                        {cp.legal_name} ({cp.counterparty_id})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Transaction Type</label>
                  <select
                    value={formData.transaction_type}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        transaction_type: e.target.value as 'PURCHASE_OF_GOODS' | 'SALE_OF_GOODS',
                      })
                    }
                    className="select-field"
                  >
                    <option value="PURCHASE_OF_GOODS">Purchase of Goods/Securities (Assessee Buyer)</option>
                    <option value="SALE_OF_GOODS">Sale of Goods/Securities (Assessee Seller)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Physical gold bullion bars for treasury"
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Gross Amount (INR)</label>
                  <input
                    type="number"
                    required
                    value={formData.gross_amount_inr || 0}
                    onChange={(e) =>
                      setFormData({ ...formData, gross_amount_inr: parseFloat(e.target.value) || 0 })
                    }
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    required
                    value={formData.transaction_date || ''}
                    onChange={(e) => setFormData({ ...formData, transaction_date: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={formData.is_rse_exchange_traded || false}
                      onChange={(e) => setFormData({ ...formData, is_rse_exchange_traded: e.target.checked })}
                    />{' '}
                    Traded / Cleared via Recognized Stock Exchange (RSE Exempt)
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Ingest & Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
