import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  Edit2,
  Download,
  ShieldCheck,
  Globe,
  Building
} from 'lucide-react';
import {
  LrsTcs206c1gRecord,
  LrsTcs206c1gResponse,
  fetchLrs206c1gRecords,
  runLrs206c1gAutoAudit,
  fetchLrs206c1gNotice,
  updateLrs206c1gRecord,
  ingestLrs206c1gRecords,
  deleteLrs206c1gRecord,
  getLrs206c1gCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './LrsTcs206c1gSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface LrsTcs206c1gSieveViewProps {
  pan?: string;
}

const PURPOSE_OPTIONS = [
  { value: 'ALL', label: 'All Remittance Purposes' },
  { value: 'INVESTMENT_EQUITY_SECURITIES', label: 'Overseas Securities / Equity (20% on >₹7L)' },
  { value: 'OVERSEAS_TOUR_PACKAGE', label: 'Overseas Tour Package (5% upto ₹7L, 20% on excess)' },
  { value: 'EDUCATION_SELF_FUNDED', label: 'Education Self-Funded (0% upto ₹7L, 5% on excess)' },
  { value: 'EDUCATION_LOAN_FUNDED', label: 'Education Loan Funded Sec 80E (0.5% on excess)' },
  { value: 'MEDICAL_TREATMENT', label: 'Medical Treatment Overseas (5% on excess)' }
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Compliance Statuses' },
  { value: 'COMPLIANT_MATCHED', label: 'Compliant & Matched in Form 26AS' },
  { value: 'EXCESS_TCS_COLLECTED', label: 'Excess TCS Over-Collected by Bank' },
  { value: 'TCS_UNCREDITED_IN_26AS', label: 'Bank TCS Missing in Form 26AS Part B' }
];

export const LrsTcs206c1gSieveView: React.FC<LrsTcs206c1gSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<LrsTcs206c1gResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPurpose, setSelectedPurpose] = useState<string>('ALL');

  // Legal Notice Modal
  const [activeNoticeModal, setActiveNoticeModal] = useState<{ remittanceId: string; text: string } | null>(null);
  const [noticeLoading, setNoticeLoading] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<LrsTcs206c1gRecord | null>(null);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editActualTcs, setEditActualTcs] = useState<number>(0);
  const [editDeposited26as, setEditDeposited26as] = useState<number>(0);
  const [edit26asRef, setEdit26asRef] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newRecord, setNewRecord] = useState({
    taxpayer_name: 'Manvendra Pratap Singh',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    financial_year: '2024-25',
    remittance_date: new Date().toISOString().split('T')[0],
    bank_name: 'HDFC BANK LIMITED',
    bank_branch: 'Koramangala, Bangalore',
    ad_code: '0510012',
    deductor_tan: 'BLRH01928F',
    remittance_purpose: 'INVESTMENT_EQUITY_SECURITIES',
    purpose_description: 'Funding foreign brokerage account for US equities',
    currency: 'USD',
    foreign_amount: 5000.0,
    fx_rate: 84.0,
    inr_amount: 420000.0,
    actual_tcs_collected: 0.0,
    tcs_deposited_26as: 0.0,
    form_26as_ref: '',
    schedule_fa_linked_account: 'DRIVEWEALTH-ACC-88129',
    notes: 'Outward remittance under LRS.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLrs206c1gRecords({
        pan,
        purpose: selectedPurpose,
        status: selectedStatus
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 206C(1G) LRS TCS records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedPurpose, selectedStatus]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runLrs206c1gAutoAudit(pan);
      setData(res);
      setAuditMessage(
        `Audit completed. Excess Bank TCS Claimable: ${formatCurrency(res.metrics.total_excess_tcs)}, Uncredited 26AS TCS: ${formatCurrency(res.metrics.total_uncredited_tcs)} across ${res.metrics.total_monitored_records} remittances.`
      );
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute Section 206C(1G) statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenNotice = async (remittanceId: string) => {
    setNoticeLoading(true);
    setActiveNoticeModal({ remittanceId, text: '' });
    try {
      const res = await fetchLrs206c1gNotice(remittanceId);
      setActiveNoticeModal({ remittanceId, text: res.notice_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate bank declaration notice.');
      setActiveNoticeModal(null);
    } finally {
      setNoticeLoading(false);
    }
  };

  const handleCopyNotice = () => {
    if (activeNoticeModal) {
      navigator.clipboard.writeText(activeNoticeModal.text);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    }
  };

  const handleDownloadNotice = () => {
    if (!activeNoticeModal) return;
    const blob = new Blob([activeNoticeModal.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LRS_TCS_Declaration_Notice_${activeNoticeModal.remittanceId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenEdit = (rec: LrsTcs206c1gRecord) => {
    setEditingRecord(rec);
    setEditNotes(rec.notes || '');
    setEditActualTcs(rec.actual_tcs_collected);
    setEditDeposited26as(rec.tcs_deposited_26as);
    setEdit26asRef(rec.form_26as_ref || '');
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateLrs206c1gRecord({
        remittance_id: editingRecord.remittance_id,
        notes: editNotes,
        actual_tcs_collected: editActualTcs,
        tcs_deposited_26as: editDeposited26as,
        form_26as_ref: edit26asRef
      });
      setEditingRecord(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update remittance record.');
    }
  };

  const handleDeleteRecord = async (remittanceId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete remittance record ${remittanceId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteLrs206c1gRecord(remittanceId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  const handleSaveNewRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestLrs206c1gRecords([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest remittance record.');
    }
  };

  const metrics = data?.metrics || {
    total_monitored_records: 0,
    total_remittance_inr: 0,
    threshold_utilized: 0,
    threshold_remaining: 700000,
    total_statutory_tcs: 0,
    total_actual_tcs: 0,
    total_excess_tcs: 0,
    total_deposited_26as: 0,
    total_uncredited_tcs: 0,
    compliant_count: 0,
    excess_tcs_count: 0,
    uncredited_count: 0,
    discrepancy_count: 0,
    compliance_score: 100
  };

  if (loading && !data) {
    return (
      <div className="lrs-tcs-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Auditing LRS ₹7L/₹10L threshold &amp; Section 206C(1G) TCS credits…
      </div>
    );
  }

  return (
    <div className="lrs-tcs-container">
      {/* Header */}
      <div className="lrs-tcs-header">
        <div className="header-left">
          <div className="title-row">
            <h2>Section 206C(1G) LRS Foreign Remittance TCS Sieve</h2>
            <span className="badge-statutory">CBDT SEC 206C(1G) / LRS</span>
          </div>
          <p className="subtitle">
            Statutory multi-bank threshold tracking under the RBI Liberalised Remittance Scheme ($250,000 annual limit), evaluating 20% TCS on overseas securities/equity transfers above the ₹7,00,000 threshold, auditing bank Form 26AS Part B deposits, and generating CA-certified multi-bank declarations and refund requisitions.
          </p>
        </div>
        <div className="header-actions">
          <button
            className="btn btn-secondary"
            onClick={loadData}
            disabled={loading || auditing}
            title="Refresh Ledger"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button
            className="btn btn-primary"
            onClick={handleRunAudit}
            disabled={loading || auditing}
          >
            <ShieldCheck size={14} />
            {auditing ? 'Auditing...' : 'Run Statutory LRS Audit'}
          </button>
          <button
            className="btn btn-accent"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} />
            Add Remittance Record
          </button>
          <a
            href={getLrs206c1gCsvUrl(pan, selectedStatus)}
            className="btn btn-outline"
            download
            title="Export RFC-4180 CSV"
          >
            <FileSpreadsheet size={14} />
            Export CSV
          </a>
        </div>
      </div>

      {/* Notifications */}
      {auditMessage && (
        <div className="banner-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}
      {error && (
        <div className="banner-error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Scorecards */}
      <div className="scorecard-grid">
        <div className="scorecard card-monitored">
          <div className="card-label">Total FY Remittances & ₹7L Threshold</div>
          <div className="card-value">{formatCurrency(metrics.total_remittance_inr)}</div>
          <div className="card-meta">
            Threshold Used: <strong>{formatCurrency(metrics.threshold_utilized)}</strong> / ₹7.0L (Unused: {formatCurrency(metrics.threshold_remaining)})
          </div>
        </div>

        <div className={`scorecard ${metrics.total_excess_tcs > 0 ? 'card-alert' : 'card-neutral'}`}>
          <div className="card-label">Wrongful Excess TCS Collected</div>
          <div className="card-value highlight-excess">{formatCurrency(metrics.total_excess_tcs)}</div>
          <div className="card-meta">
            From <strong>{metrics.excess_tcs_count}</strong> bank collection(s) ignoring ₹7L exemption balance
          </div>
        </div>

        <div className={`scorecard ${metrics.total_uncredited_tcs > 0 ? 'card-warning' : 'card-neutral'}`}>
          <div className="card-label">Uncredited Bank TCS (Missing in 26AS)</div>
          <div className="card-value highlight-warning">{formatCurrency(metrics.total_uncredited_tcs)}</div>
          <div className="card-meta">
            Across <strong>{metrics.uncredited_count}</strong> bank remittance(s) with delayed Form 27EQ filing
          </div>
        </div>

        <div className="scorecard card-compliant">
          <div className="card-label">26AS Part B Deposited Credit & Health</div>
          <div className="card-value highlight-credit">{formatCurrency(metrics.total_deposited_26as)}</div>
          <div className="card-meta">
            Compliance Score: <strong>{metrics.compliance_score} / 100</strong> ({metrics.compliant_count} Matched)
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <label>Remittance Purpose:</label>
          <select
            value={selectedPurpose}
            onChange={(e) => setSelectedPurpose(e.target.value)}
          >
            {PURPOSE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Compliance Status:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="table-responsive">
        <table className="lrs-tcs-table">
          <thead>
            <tr>
              <th>Remittance ID</th>
              <th>Date & Remitter</th>
              <th>Bank & Branch (AD Code)</th>
              <th>Purpose & Schedule FA</th>
              <th>Foreign Amount & FX</th>
              <th>Gross Remittance (INR)</th>
              <th>Cumulative FY Total</th>
              <th>Statutory Rate & TCS</th>
              <th>Bank Collected TCS</th>
              <th>26AS Part B Credit</th>
              <th>Compliance Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={12} className="text-center py-4">
                  <RefreshCw size={20} className="spin inline-icon" />
                  Loading Section 206C(1G) LRS TCS ledger...
                </td>
              </tr>
            ) : !data?.records || data.records.length === 0 ? (
              <tr>
                <td colSpan={12} className="text-center py-4 text-muted">
                  No LRS remittances match the current filter criteria.
                </td>
              </tr>
            ) : (
              data.records.map((r) => {
                const isDiscrepant = r.excess_tcs_collected > 0 || r.tcs_uncredited_amount > 0;
                return (
                  <tr key={r.remittance_id} className={isDiscrepant ? 'row-discrepant' : ''}>
                    <td className="font-mono text-xs">{r.remittance_id}</td>
                    <td>
                      <div className="font-semibold">{r.remittance_date}</div>
                      <div className="text-xs text-muted font-mono">{r.taxpayer_name} ({r.taxpayer_pan})</div>
                    </td>
                    <td>
                      <div className="font-semibold flex-bank">
                        <Building size={13} className="text-accent inline-icon" />
                        <span>{r.bank_name}</span>
                      </div>
                      <div className="text-xs text-muted font-mono">{r.bank_branch} (AD: {r.ad_code})</div>
                    </td>
                    <td>
                      <span className="badge badge-info">
                        {r.remittance_purpose === 'INVESTMENT_EQUITY_SECURITIES' ? 'Securities / Equity' : r.remittance_purpose}
                      </span>
                      {r.schedule_fa_linked_account && (
                        <div className="text-xs text-muted font-mono mt-1">
                          FA: {r.schedule_fa_linked_account}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="token-cell">
                        <Globe size={13} className="text-accent" />
                        <span className="font-semibold">{r.currency} {r.foreign_amount.toLocaleString()}</span>
                      </div>
                      <div className="text-xs text-muted font-mono">@ ₹{r.fx_rate.toFixed(2)}</div>
                    </td>
                    <td className="font-numeric font-semibold">{formatCurrency(r.inr_amount)}</td>
                    <td className="font-numeric">
                      <div>{formatCurrency(r.cumulative_fy_total_remittances)}</div>
                      <div className="text-xs text-muted">
                        Prior: {formatCurrency(r.cumulative_fy_prior_remittances)}
                      </div>
                    </td>
                    <td className="font-numeric">
                      <div>{formatCurrency(r.statutory_tcs_amount)}</div>
                      <div className="text-xs text-muted">({r.statutory_tcs_rate_pct}% on excess)</div>
                    </td>
                    <td className="font-numeric font-semibold">
                      {formatCurrency(r.actual_tcs_collected)}
                    </td>
                    <td className="font-numeric">
                      {r.tcs_deposited_26as > 0 ? (
                        <span className="text-success">{formatCurrency(r.tcs_deposited_26as)}</span>
                      ) : (
                        <span className="text-danger">₹0.00</span>
                      )}
                      {r.form_26as_ref && (
                        <div className="text-xs text-muted font-mono mt-1">Ref: {r.form_26as_ref}</div>
                      )}
                    </td>
                    <td>
                      {r.compliance_status === 'COMPLIANT_MATCHED' && (
                        <span className="badge badge-success">MATCHED</span>
                      )}
                      {r.compliance_status === 'EXCESS_TCS_COLLECTED' && (
                        <span className="badge badge-danger">EXCESS COLLECTED</span>
                      )}
                      {r.compliance_status === 'TCS_UNCREDITED_IN_26AS' && (
                        <span className="badge badge-warning">26AS MISSING</span>
                      )}
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn-icon"
                          title="Generate Section 206C(1G) Bank Declaration & Requisition Notice"
                          onClick={() => handleOpenNotice(r.remittance_id)}
                        >
                          <FileText size={15} />
                        </button>
                        <button
                          className="btn-icon"
                          title="Edit Remittance / 26AS Status"
                          onClick={() => handleOpenEdit(r)}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          className="btn-icon btn-icon-danger"
                          title="Delete Record"
                          onClick={() => handleDeleteRecord(r.remittance_id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bank Requisition Notice Modal */}
      {activeNoticeModal && (
        <div role="presentation" className="modal-backdrop" onClick={() => setActiveNoticeModal(null)}>
          <div role="presentation" className="modal-content modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="title-row">
                <FileText size={18} className="text-accent" />
                <h3>Section 206C(1G) Multi-Bank Declaration & Bank Refund Requisition</h3>
              </div>
              <div className="modal-actions">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyNotice}
                  disabled={noticeLoading}
                >
                  {copiedNotice ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                  {copiedNotice ? 'Copied!' : 'Copy Notice'}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleDownloadNotice}
                  disabled={noticeLoading}
                >
                  <Download size={14} />
                  Download .txt
                </button>
                <button
                  className="btn-close"
                  onClick={() => setActiveNoticeModal(null)}
                >
                  &times;
                </button>
              </div>
            </div>
            <div className="modal-body">
              {noticeLoading ? (
                <div className="text-center py-8">
                  <RefreshCw size={24} className="spin inline-icon" />
                  <p className="mt-2">Generating CA-certified bank requisition notice...</p>
                </div>
              ) : (
                <pre className="notice-text">{activeNoticeModal.text}</pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRecord && (
        <div role="presentation" className="modal-backdrop" onClick={() => setEditingRecord(null)}>
          <div role="presentation" className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Remittance Record: {editingRecord.remittance_id}</h3>
              <button className="btn-close" onClick={() => setEditingRecord(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Taxpayer & Bank:</label>
                <div className="text-sm font-semibold">{editingRecord.taxpayer_name} &rarr; {editingRecord.bank_name} ({editingRecord.currency} {editingRecord.foreign_amount})</div>
              </div>
              <div className="form-group">
                <label>Actual TCS Collected by Bank (₹):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editActualTcs}
                  onChange={(e) => setEditActualTcs(parseFloat(e.target.value) || 0)}
                />
                <small className="form-hint">Statutory TCS is {formatCurrency(editingRecord.statutory_tcs_amount)}. Set to statutory amount if bank reversed excess charge.</small>
              </div>
              <div className="form-group">
                <label>TCS Deposited in Form 26AS Part B (₹):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editDeposited26as}
                  onChange={(e) => setEditDeposited26as(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="form-group">
                <label>Form 26AS Part B Ref / BSR Challan:</label>
                <input
                  type="text"
                  value={edit26asRef}
                  onChange={(e) => setEdit26asRef(e.target.value)}
                  placeholder="e.g. 26AS-2024Q2-HDFC-6800"
                />
              </div>
              <div className="form-group">
                <label>Audit & Reconciliation Notes:</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setEditingRecord(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveEdit}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showIngestModal && (
        <div role="presentation" className="modal-backdrop" onClick={() => setShowIngestModal(false)}>
          <div role="presentation" className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New LRS Foreign Remittance</h3>
              <button className="btn-close" onClick={() => setShowIngestModal(false)}>
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveNewRecord}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Taxpayer Name:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.taxpayer_name}
                      onChange={(e) => setNewRecord({ ...newRecord, taxpayer_name: e.target.value })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Taxpayer PAN:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.taxpayer_pan}
                      onChange={(e) => setNewRecord({ ...newRecord, taxpayer_pan: e.target.value.toUpperCase() })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Bank Name:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.bank_name}
                      onChange={(e) => setNewRecord({ ...newRecord, bank_name: e.target.value })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Bank Branch / AD Code:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.bank_branch}
                      onChange={(e) => setNewRecord({ ...newRecord, bank_branch: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Remittance Purpose:</label>
                    <select
                      value={newRecord.remittance_purpose}
                      onChange={(e) => setNewRecord({ ...newRecord, remittance_purpose: e.target.value })}
                    >
                      <option value="INVESTMENT_EQUITY_SECURITIES">Overseas Equity / Securities (20% on &gt;₹7L)</option>
                      <option value="OVERSEAS_TOUR_PACKAGE">Overseas Tour Package (5% upto ₹7L, 20% on excess)</option>
                      <option value="EDUCATION_SELF_FUNDED">Education Self-Funded (5% on excess)</option>
                      <option value="EDUCATION_LOAN_FUNDED">Education Loan Funded (0.5% on excess)</option>
                      <option value="MEDICAL_TREATMENT">Medical Treatment (5% on excess)</option>
                    </select>
                  </div>
                  <div className="form-group col-half">
                    <label>Schedule FA Account Link:</label>
                    <input
                      type="text"
                      value={newRecord.schedule_fa_linked_account}
                      onChange={(e) => setNewRecord({ ...newRecord, schedule_fa_linked_account: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Foreign Amount (USD):</label>
                    <input
                      type="number"
                      required
                      value={newRecord.foreign_amount}
                      onChange={(e) => {
                        const fa = parseFloat(e.target.value) || 0;
                        setNewRecord({ ...newRecord, foreign_amount: fa, inr_amount: fa * newRecord.fx_rate });
                      }}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>FX Rate (₹ / USD):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newRecord.fx_rate}
                      onChange={(e) => {
                        const fx = parseFloat(e.target.value) || 0;
                        setNewRecord({ ...newRecord, fx_rate: fx, inr_amount: newRecord.foreign_amount * fx });
                      }}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Actual TCS Collected by Bank (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newRecord.actual_tcs_collected}
                      onChange={(e) => setNewRecord({ ...newRecord, actual_tcs_collected: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>TCS Deposited in 26AS (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newRecord.tcs_deposited_26as}
                      onChange={(e) => setNewRecord({ ...newRecord, tcs_deposited_26as: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowIngestModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save & Ingest Remittance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
