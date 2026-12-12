import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  RefreshCw,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  Edit2,
  Download,
  ShieldCheck,
  Building,
  CreditCard,
  AlertCircle
} from 'lucide-react';
import {
  CashWithdrawal194nRecord,
  CashWithdrawal194nResponse,
  BankThresholdSummary,
  fetchCash194nRecords,
  runCash194nAutoAudit,
  fetchCash194nNotice,
  updateCash194nRecord,
  ingestCash194nRecords,
  deleteCash194nRecord,
  getCash194nCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './CashWithdrawal194nSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface CashWithdrawal194nSieveViewProps {
  pan?: string;
}

const EXEMPTION_OPTIONS = [
  { value: 'ALL', label: 'All Exemption Categories' },
  { value: 'NONE', label: 'No Exemption (Standard Threshold)' },
  { value: 'EXEMPT_STOCK_BROKER_SETTLEMENT', label: 'Exempt Stock Broker Settlement (Notif 70/2019)' },
  { value: 'EXEMPT_APMC_TRADER_COMMISSION', label: 'Exempt APMC Mandi Trader (Notif 70/2019 & 80/2019)' },
  { value: 'EXEMPT_RBI_FFMC', label: 'Exempt RBI Authorized FFMC (Notif 9/2020)' },
  { value: 'EXEMPT_WHITE_LABEL_ATM', label: 'Exempt White Label ATM / BC' }
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Compliance Statuses' },
  { value: 'COMPLIANT_MATCHED', label: 'Compliant & Matched in Form 26AS' },
  { value: 'WRONGFUL_NON_FILER_HIGHER_RATE', label: 'Wrongful Non-Filer Higher Rate (2% / 5%)' },
  { value: 'UNCREDITED_TDS_26AS_MISMATCH', label: 'TDS Missing in Form 26AS Part A' },
  { value: 'SECTION_269ST_AUDITED', label: 'Audited under Section 269ST (>= ₹2 Lakhs)' },
  { value: 'EXEMPT_TRANSACTION_WRONGFULLY_TAXED', label: 'Exempt Category Wrongfully Taxed' }
];

export const CashWithdrawal194nSieveView: React.FC<CashWithdrawal194nSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<CashWithdrawal194nResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedExemption, setSelectedExemption] = useState<string>('ALL');
  const [selectedFilerStatus, setSelectedFilerStatus] = useState<string>('ALL');

  // Legal Notice Modal
  const [activeNoticeModal, setActiveNoticeModal] = useState<{ withdrawalId: string; text: string } | null>(null);
  const [noticeLoading, setNoticeLoading] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<CashWithdrawal194nRecord | null>(null);
  const [editActualTds, setEditActualTds] = useState<number>(0);
  const [editActualTdsRate, setEditActualTdsRate] = useState<number>(0);
  const [editDeposited26as, setEditDeposited26as] = useState<number>(0);
  const [editForm26asRef, setEditForm26asRef] = useState<string>('');
  const [editChallanBsr, setEditChallanBsr] = useState<string>('');
  const [editChallanSerial, setEditChallanSerial] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newRecord, setNewRecord] = useState({
    taxpayer_name: 'Manvendra Pratap Singh',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    financial_year: '2024-25',
    transaction_date: new Date().toISOString().split('T')[0],
    bank_name: 'HDFC BANK LIMITED',
    bank_branch: 'Koramangala, Bangalore',
    account_number: '50200012345678',
    account_type: 'CURRENT_ACCOUNT',
    deductor_tan: 'BLRH01928F',
    withdrawal_amount: 3000000.0,
    withdrawal_purpose: 'TRADING_FLOOR_OPERATIONS',
    purpose_description: 'Trading desk cash liquidity & collateral settlement',
    is_regular_filer: true,
    exemption_category: 'NONE',
    actual_tds_deducted: 0.0,
    actual_tds_rate_pct: 0.0,
    tds_deposited_26as: 0.0,
    form_26as_ref: '',
    challan_bsr_code: '0510012',
    challan_serial_no: '00341',
    notes: 'Cash withdrawal for desk trading operations.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCash194nRecords({ pan });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 194N cash withdrawal records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan]);

  const handleRunAutoAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    try {
      const res = await runCash194nAutoAudit(pan);
      setAuditMessage(
        `Audit completed. Monitored ${res.metrics?.total_monitored_records || 0} withdrawals across ${res.metrics?.banks_monitored || 0} banks. Detected ${res.metrics?.anomalies_detected || 0} anomalies.`
      );
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Auto-audit execution failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenNotice = async (withdrawalId: string) => {
    setNoticeLoading(true);
    setActiveNoticeModal(null);
    setCopiedNotice(false);
    try {
      const res = await fetchCash194nNotice(withdrawalId);
      setActiveNoticeModal({ withdrawalId, text: res.notice_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate Section 194N Requisition Notice.');
    } finally {
      setNoticeLoading(false);
    }
  };

  const handleCopyNotice = () => {
    if (!activeNoticeModal) return;
    navigator.clipboard.writeText(activeNoticeModal.text);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const handleOpenEdit = (rec: CashWithdrawal194nRecord) => {
    setEditingRecord(rec);
    setEditActualTds(rec.actual_tds_deducted);
    setEditActualTdsRate(rec.actual_tds_rate_pct);
    setEditDeposited26as(rec.tds_deposited_26as);
    setEditForm26asRef(rec.form_26as_ref || '');
    setEditChallanBsr(rec.challan_bsr_code || '');
    setEditChallanSerial(rec.challan_serial_no || '');
    setEditNotes(rec.notes || '');
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateCash194nRecord({
        withdrawal_id: editingRecord.withdrawal_id,
        actual_tds_deducted: editActualTds,
        actual_tds_rate_pct: editActualTdsRate,
        tds_deposited_26as: editDeposited26as,
        form_26as_ref: editForm26asRef,
        challan_bsr_code: editChallanBsr,
        challan_serial_no: editChallanSerial,
        notes: editNotes
      });
      setEditingRecord(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update record.');
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestCash194nRecords([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest new cash withdrawal.');
    }
  };

  const handleDelete = async (withdrawalId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete cash withdrawal record ${withdrawalId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteCash194nRecord(withdrawalId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  // Filter records
  const filteredRecords = (data?.records || []).filter(r => {
    if (selectedStatus !== 'ALL' && r.compliance_status !== selectedStatus) return false;
    if (selectedExemption !== 'ALL' && r.exemption_category !== selectedExemption) return false;
    if (selectedFilerStatus === 'REGULAR' && !r.is_regular_filer) return false;
    if (selectedFilerStatus === 'NON_FILER' && r.is_regular_filer) return false;
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLIANT_MATCHED':
        return (
          <span className="cash-badge cash-badge-success">
            <CheckCircle2 size={12} /> Compliant
          </span>
        );
      case 'WRONGFUL_NON_FILER_HIGHER_RATE':
        return (
          <span className="cash-badge cash-badge-danger">
            <AlertTriangle size={12} /> Wrongful Non-Filer Rate
          </span>
        );
      case 'UNCREDITED_TDS_26AS_MISMATCH':
        return (
          <span className="cash-badge cash-badge-warning">
            <AlertCircle size={12} /> Missing in 26AS Part A
          </span>
        );
      case 'SECTION_269ST_AUDITED':
        return (
          <span className="cash-badge cash-badge-info">
            <ShieldCheck size={12} /> Sec 269ST Audited
          </span>
        );
      case 'EXEMPT_TRANSACTION_WRONGFULLY_TAXED':
        return (
          <span className="cash-badge cash-badge-purple">
            <AlertTriangle size={12} /> Exempt Category Taxed
          </span>
        );
      default:
        return <span className="cash-badge cash-badge-info">{status}</span>;
    }
  };

  return (
    <div className="cash-194n-container">
      {/* Header */}
      <div className="cash-194n-header">
        <div className="cash-194n-title-area">
          <h2>
            <Building size={24} /> Section 194N & 269SU Cash Banking TDS Sieve
          </h2>
          <p className="cash-194n-subtitle">
            Statutory Banking Cash Withdrawal Auditor · ₹1 Crore / ₹20 Lakhs Threshold Monitor · 
            Regular Filer ITR-V Verification u/s 139(1) · Section 269ST Form 3CD Clause 31 Audit Trail
          </p>
        </div>

        <div className="cash-194n-actions">
          <button
            className="cash-194n-btn cash-194n-btn-secondary"
            onClick={handleRunAutoAudit}
            disabled={auditing || loading}
            title="Re-run automated audit across bank accounts"
          >
            <RefreshCw size={14} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>

          <button
            className="cash-194n-btn cash-194n-btn-primary"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} /> Ingest Cash Withdrawal
          </button>

          <a
            href={getCash194nCsvUrl(pan)}
            className="cash-194n-btn cash-194n-btn-accent"
            download
          >
            <Download size={14} /> Export CSV
          </a>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="cash-194n-alert-banner cash-194n-alert-warning">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {auditMessage && (
        <div className="cash-194n-alert-banner cash-194n-alert-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      {data?.metrics && (
        <div className="cash-194n-kpi-grid">
          <div className="cash-194n-kpi-card">
            <span className="cash-194n-kpi-title">Total Monitored Withdrawals</span>
            <span className="cash-194n-kpi-val">{formatCurrency(data.metrics.total_withdrawal_volume)}</span>
            <span className="cash-194n-kpi-sub">{data.metrics.total_monitored_records} transactions recorded</span>
          </div>

          <div className="cash-194n-kpi-card">
            <span className="cash-194n-kpi-title">Statutory TDS Due</span>
            <span className="cash-194n-kpi-val">{formatCurrency(data.metrics.total_statutory_tds)}</span>
            <span className="cash-194n-kpi-sub">Regular Filer Schedule (2% &gt;₹1Cr)</span>
          </div>

          <div className="cash-194n-kpi-card">
            <span className="cash-194n-kpi-title">Actual Bank TDS Deducted</span>
            <span className="cash-194n-kpi-val">{formatCurrency(data.metrics.total_actual_tds)}</span>
            <span className="cash-194n-kpi-sub">Across {data.metrics.banks_monitored} Banking Partners</span>
          </div>

          <div className={`cash-194n-kpi-card ${data.metrics.total_excess_tds_recoverable > 0 ? 'cash-194n-kpi-warn' : ''}`}>
            <span className="cash-194n-kpi-title">Recoverable Excess TDS</span>
            <span className="cash-194n-kpi-val">{formatCurrency(data.metrics.total_excess_tds_recoverable)}</span>
            <span className={`cash-194n-kpi-sub ${data.metrics.total_excess_tds_recoverable > 0 ? 'cash-194n-kpi-warn-sub' : ''}`}>
              {data.metrics.total_excess_tds_recoverable > 0 ? 'Wrongful Non-Filer Deductions' : 'Zero Excess Deductions'}
            </span>
          </div>

          <div className={`cash-194n-kpi-card ${data.metrics.total_uncredited_tds_26as > 0 ? 'cash-194n-kpi-caution' : ''}`}>
            <span className="cash-194n-kpi-title">Uncredited in 26AS Part A</span>
            <span className="cash-194n-kpi-val">{formatCurrency(data.metrics.total_uncredited_tds_26as)}</span>
            <span className="cash-194n-kpi-sub">
              {data.metrics.total_uncredited_tds_26as > 0 ? 'Form 26Q Pending Upload' : 'Fully Credited in 26AS'}
            </span>
          </div>

          <div className="cash-194n-kpi-card">
            <span className="cash-194n-kpi-title">Sec 269ST Audited Items</span>
            <span className="cash-194n-kpi-val">{data.metrics.total_section_269st_flags}</span>
            <span className="cash-194n-kpi-sub">Form 3CD Clause 31 Disclosed</span>
          </div>
        </div>
      )}

      {/* Bank-Wise Threshold Consumption Cards */}
      {data?.bank_threshold_summary && data.bank_threshold_summary.length > 0 && (
        <div className="cash-194n-bank-summary-section">
          <div className="cash-194n-bank-summary-title">
            <CreditCard size={16} /> Bank-Wise ₹1.00 Crore Statutory Threshold Utilization
          </div>
          <div className="cash-194n-bank-cards-grid">
            {data.bank_threshold_summary.map((b: BankThresholdSummary) => {
              const pct = Math.min(100, Math.round((b.cumulative_withdrawals / b.threshold_limit) * 100));
              const isExceeded = b.excess_over_threshold > 0;
              return (
                <div key={b.bank_name} className="cash-194n-bank-card">
                  <div className="cash-194n-bank-card-header">
                    <span>{b.bank_name}</span>
                    <span>{pct}% Utilized</span>
                  </div>
                  <div className="cash-194n-bank-bar-track">
                    <div
                      className={`cash-194n-bank-bar-fill ${isExceeded ? 'exceeded' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="cash-194n-bank-card-meta">
                    <span>Withdrawn: {formatCurrency(b.cumulative_withdrawals)}</span>
                    {isExceeded ? (
                      <span style={{ color: '#f87171' }}>Excess: {formatCurrency(b.excess_over_threshold)}</span>
                    ) : (
                      <span>Remaining: {formatCurrency(b.threshold_remaining)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="cash-194n-filter-bar">
        <select
          className="cash-194n-filter-select"
          value={selectedFilerStatus}
          onChange={(e) => setSelectedFilerStatus(e.target.value)}
        >
          <option value="ALL">All Filer Classifications</option>
          <option value="REGULAR">Regular Assessee u/s 139(1) (₹1 Cr Threshold)</option>
          <option value="NON_FILER">Non-Filer / Defaulter (₹20 Lakhs Threshold)</option>
        </select>

        <select
          className="cash-194n-filter-select"
          value={selectedExemption}
          onChange={(e) => setSelectedExemption(e.target.value)}
        >
          {EXEMPTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <select
          className="cash-194n-filter-select"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="cash-194n-table-wrapper">
        <table className="cash-194n-table">
          <thead>
            <tr>
              <th>ID & Date</th>
              <th>Bank & Account</th>
              <th>Withdrawal Amount</th>
              <th>Cumulative (Bank)</th>
              <th>Filer Status</th>
              <th>Statutory TDS</th>
              <th>Actual TDS</th>
              <th>Excess / Recoverable</th>
              <th>26AS Status</th>
              <th>Compliance Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px' }}>
                  Loading Section 194N cash withdrawal records...
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px' }}>
                  No cash withdrawal records matching current filters.
                </td>
              </tr>
            ) : (
              filteredRecords.map((r) => (
                <tr key={r.withdrawal_id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.withdrawal_id}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{r.transaction_date}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.bank_name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      {r.account_number} · <span style={{ color: '#38bdf8' }}>{r.account_type}</span>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{formatCurrency(r.withdrawal_amount)}</div>
                    {r.section_269st_risk && (
                      <span style={{ fontSize: '0.7rem', color: '#fbbf24' }}>
                        Sec 269ST Disclosed
                      </span>
                    )}
                  </td>
                  <td>{formatCurrency(r.cumulative_fy_bank_withdrawals)}</td>
                  <td>
                    {r.is_regular_filer ? (
                      <span className="cash-badge cash-badge-success" title="ITR filed u/s 139(1)">
                        Regular Filer
                      </span>
                    ) : (
                      <span className="cash-badge cash-badge-danger" title="Non-Filer Proviso">
                        Non-Filer
                      </span>
                    )}
                  </td>
                  <td>
                    <div>{formatCurrency(r.statutory_tds_amount)}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{r.statutory_tds_rate_pct}%</div>
                  </td>
                  <td>
                    <div>{formatCurrency(r.actual_tds_deducted)}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{r.actual_tds_rate_pct}%</div>
                  </td>
                  <td>
                    {r.excess_tds_deducted > 0 ? (
                      <span style={{ color: '#f87171', fontWeight: 700 }}>
                        {formatCurrency(r.excess_tds_deducted)}
                      </span>
                    ) : (
                      <span style={{ color: '#64748b' }}>₹0.00</span>
                    )}
                  </td>
                  <td>
                    {r.actual_tds_deducted > 0 && r.tds_uncredited_amount > 0 ? (
                      <span style={{ color: '#fbbf24', fontSize: '0.75rem' }}>
                        Missing ({formatCurrency(r.tds_uncredited_amount)})
                      </span>
                    ) : r.actual_tds_deducted > 0 ? (
                      <span style={{ color: '#34d399', fontSize: '0.75rem' }}>Credited in 26AS</span>
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Nil Deduction</span>
                    )}
                  </td>
                  <td>{getStatusBadge(r.compliance_status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="cash-194n-btn cash-194n-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenNotice(r.withdrawal_id)}
                        disabled={noticeLoading}
                        title="Generate CA Declaration & Requisition Notice"
                      >
                        <FileText size={12} /> {noticeLoading ? 'Loading...' : 'Notice'}
                      </button>
                      <button
                        className="cash-194n-btn cash-194n-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenEdit(r)}
                        title="Edit record details"
                      >
                        <Edit2 size={12} />
                      </button>
                      <button
                        className="cash-194n-btn cash-194n-btn-secondary"
                        style={{ padding: '4px 8px', color: '#f87171' }}
                        onClick={() => handleDelete(r.withdrawal_id)}
                        title="Delete record"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Notice Modal */}
      {activeNoticeModal && (
        <div className="cash-modal-overlay">
          <div className="cash-modal-content">
            <div className="cash-modal-header">
              <h3>
                <FileText size={18} /> CA Section 194N Declaration & Refund Requisition
              </h3>
              <button
                className="cash-modal-close-btn"
                onClick={() => setActiveNoticeModal(null)}
              >
                ✕
              </button>
            </div>
            <div className="cash-modal-body">
              <pre className="cash-notice-pre">{activeNoticeModal.text}</pre>
            </div>
            <div className="cash-modal-footer">
              <button
                className="cash-194n-btn cash-194n-btn-primary"
                onClick={handleCopyNotice}
              >
                {copiedNotice ? <Check size={14} /> : <Copy size={14} />}
                {copiedNotice ? 'Copied to Clipboard!' : 'Copy Formal Declaration'}
              </button>
              <button
                className="cash-194n-btn cash-194n-btn-secondary"
                onClick={() => setActiveNoticeModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRecord && (
        <div className="cash-modal-overlay">
          <div className="cash-modal-content">
            <div className="cash-modal-header">
              <h3>
                <Edit2 size={18} /> Edit Cash Withdrawal & TDS Credentials
              </h3>
              <button
                className="cash-modal-close-btn"
                onClick={() => setEditingRecord(null)}
              >
                ✕
              </button>
            </div>
            <div className="cash-modal-body">
              <div className="cash-form-grid">
                <div className="cash-form-group">
                  <label>Actual Bank TDS Deducted (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cash-form-input"
                    value={editActualTds}
                    onChange={(e) => setEditActualTds(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cash-form-group">
                  <label>Actual Bank TDS Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="cash-form-input"
                    value={editActualTdsRate}
                    onChange={(e) => setEditActualTdsRate(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cash-form-group">
                  <label>TDS Deposited in Form 26AS Part A (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cash-form-input"
                    value={editDeposited26as}
                    onChange={(e) => setEditDeposited26as(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cash-form-group">
                  <label>Form 26AS Reference / Ack</label>
                  <input
                    type="text"
                    className="cash-form-input"
                    value={editForm26asRef}
                    onChange={(e) => setEditForm26asRef(e.target.value)}
                  />
                </div>
                <div className="cash-form-group">
                  <label>Challan BSR Code</label>
                  <input
                    type="text"
                    className="cash-form-input"
                    value={editChallanBsr}
                    onChange={(e) => setEditChallanBsr(e.target.value)}
                  />
                </div>
                <div className="cash-form-group">
                  <label>Challan Serial Number</label>
                  <input
                    type="text"
                    className="cash-form-input"
                    value={editChallanSerial}
                    onChange={(e) => setEditChallanSerial(e.target.value)}
                  />
                </div>
                <div className="cash-form-group full-width">
                  <label>Audit & Rectification Notes</label>
                  <textarea
                    rows={3}
                    className="cash-form-textarea"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="cash-modal-footer">
              <button
                className="cash-194n-btn cash-194n-btn-primary"
                onClick={handleSaveEdit}
              >
                Save & Recalculate Audit
              </button>
              <button
                className="cash-194n-btn cash-194n-btn-secondary"
                onClick={() => setEditingRecord(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showIngestModal && (
        <div className="cash-modal-overlay">
          <div className="cash-modal-content">
            <div className="cash-modal-header">
              <h3>
                <PlusCircle size={18} /> Ingest Banking Cash Withdrawal
              </h3>
              <button
                className="cash-modal-close-btn"
                onClick={() => setShowIngestModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit}>
              <div className="cash-modal-body">
                <div className="cash-form-grid">
                  <div className="cash-form-group">
                    <label>Bank Name</label>
                    <input
                      type="text"
                      className="cash-form-input"
                      value={newRecord.bank_name}
                      onChange={(e) => setNewRecord({ ...newRecord, bank_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>Branch & City</label>
                    <input
                      type="text"
                      className="cash-form-input"
                      value={newRecord.bank_branch}
                      onChange={(e) => setNewRecord({ ...newRecord, bank_branch: e.target.value })}
                      required
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>Account Number</label>
                    <input
                      type="text"
                      className="cash-form-input"
                      value={newRecord.account_number}
                      onChange={(e) => setNewRecord({ ...newRecord, account_number: e.target.value })}
                      required
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>Account Type</label>
                    <select
                      className="cash-form-select"
                      value={newRecord.account_type}
                      onChange={(e) => setNewRecord({ ...newRecord, account_type: e.target.value })}
                    >
                      <option value="CURRENT_ACCOUNT">Current Account</option>
                      <option value="SAVINGS_ACCOUNT">Savings Account</option>
                      <option value="OVERDRAFT_ACCOUNT">Overdraft (OD) Account</option>
                    </select>
                  </div>
                  <div className="cash-form-group">
                    <label>Withdrawal Date</label>
                    <input
                      type="date"
                      className="cash-form-input"
                      value={newRecord.transaction_date}
                      onChange={(e) => setNewRecord({ ...newRecord, transaction_date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>Withdrawal Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cash-form-input"
                      value={newRecord.withdrawal_amount}
                      onChange={(e) => setNewRecord({ ...newRecord, withdrawal_amount: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>Exemption Category</label>
                    <select
                      className="cash-form-select"
                      value={newRecord.exemption_category}
                      onChange={(e) => setNewRecord({ ...newRecord, exemption_category: e.target.value })}
                    >
                      <option value="NONE">None (Standard ₹1Cr Threshold)</option>
                      <option value="EXEMPT_STOCK_BROKER_SETTLEMENT">Stock Broker Settlement (Notif 70/2019)</option>
                      <option value="EXEMPT_APMC_TRADER_COMMISSION">APMC Mandi Commission Agent</option>
                      <option value="EXEMPT_RBI_FFMC">RBI Authorized Money Changer</option>
                      <option value="EXEMPT_WHITE_LABEL_ATM">White Label ATM Operator</option>
                    </select>
                  </div>
                  <div className="cash-form-group">
                    <label>Filer Classification</label>
                    <select
                      className="cash-form-select"
                      value={newRecord.is_regular_filer ? 'REGULAR' : 'NON_FILER'}
                      onChange={(e) => setNewRecord({ ...newRecord, is_regular_filer: e.target.value === 'REGULAR' })}
                    >
                      <option value="REGULAR">Regular Filer u/s 139(1) (₹1 Cr Threshold)</option>
                      <option value="NON_FILER">Non-Filer Defaulter (₹20L / ₹1Cr Proviso)</option>
                    </select>
                  </div>
                  <div className="cash-form-group">
                    <label>Actual Bank TDS Deducted (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cash-form-input"
                      value={newRecord.actual_tds_deducted}
                      onChange={(e) => setNewRecord({ ...newRecord, actual_tds_deducted: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cash-form-group">
                    <label>TDS Deposited in 26AS Part A (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cash-form-input"
                      value={newRecord.tds_deposited_26as}
                      onChange={(e) => setNewRecord({ ...newRecord, tds_deposited_26as: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cash-form-group full-width">
                    <label>Notes & Audit Trail</label>
                    <textarea
                      rows={2}
                      className="cash-form-textarea"
                      value={newRecord.notes}
                      onChange={(e) => setNewRecord({ ...newRecord, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="cash-modal-footer">
                <button type="submit" className="cash-194n-btn cash-194n-btn-primary">
                  Save & Ingest
                </button>
                <button
                  type="button"
                  className="cash-194n-btn cash-194n-btn-secondary"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default CashWithdrawal194nSieveView;
