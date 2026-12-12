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
  ArrowRight
} from 'lucide-react';
import {
  TdsTcs206AbRecord,
  TdsTcs206AbResponse,
  fetch206AbRecords,
  run206AbAutoAudit,
  fetch206AbDeclaration,
  update206AbRecord,
  ingest206AbRecords,
  delete206AbRecord,
  get206AbCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './TdsTcs206AbSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface TdsTcs206AbSieveViewProps {
  pan?: string;
}

const SECTION_OPTIONS = [
  { value: 'ALL', label: 'All Statutory Sections' },
  { value: '194', label: 'Section 194 (Dividends on Equity/MF)' },
  { value: '194Q', label: 'Section 194Q (Purchase of Securities > ₹50L)' },
  { value: '206C(1H)', label: 'Section 206C(1H) (Sale of Securities / TCS)' }
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Compliance Statuses' },
  { value: 'EXCESS_TDS_REFUND_CLAIMABLE', label: 'Excess TDS/TCS Refund Claimable' },
  { value: 'COMPLIANT_NORMAL_RATE', label: 'Compliant Base Rate Verified' },
  { value: 'SPECIFIED_PERSON_HIGHER_RATE', label: 'Specified Person (Mandatory Higher Rate)' }
];

export const TdsTcs206AbSieveView: React.FC<TdsTcs206AbSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<TdsTcs206AbResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');

  // Declaration Modal
  const [activeDeclModal, setActiveDeclModal] = useState<{ recordId: string; text: string } | null>(null);
  const [declLoading, setDeclLoading] = useState<boolean>(false);
  const [copiedDecl, setCopiedDecl] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<TdsTcs206AbRecord | null>(null);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editActualRate, setEditActualRate] = useState<number>(10.0);
  const [editItrAck, setEditItrAck] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newRecord, setNewRecord] = useState({
    taxpayer_name: '',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    relevant_ay: '',
    itr_filed: false,
    itr_filing_date: '',
    itr_ack_number: '',
    itr_form: '',
    itr_section: '',
    prior_year_tds_tcs_aggregate: 0,
    deductor_name: '',
    deductor_tan: '',
    section_code: '',
    income_nature: '',
    gross_amount: 0,
    normal_rate_pct: 0,
    actual_rate_deducted_pct: 0,
    declaration_reference: '',
    notes: ''
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch206AbRecords({
        pan,
        section_code: selectedSection,
        status: selectedStatus
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 206AB compliance records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedSection, selectedStatus]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await run206AbAutoAudit(pan);
      setData(res);
      setAuditMessage(
        `Automated audit complete. Total Excess TDS/TCS Refund Claimable: ${formatCurrency(res.metrics.total_excess_tds)} across ${res.metrics.excess_refund_count} deductors.`
      );
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute Section 206AB/206CCA statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenDeclaration = async (recordId: string) => {
    setDeclLoading(true);
    setActiveDeclModal({ recordId, text: '' });
    try {
      const res = await fetch206AbDeclaration(recordId);
      setActiveDeclModal({ recordId, text: res.declaration_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate Section 206AB statutory declaration.');
      setActiveDeclModal(null);
    } finally {
      setDeclLoading(false);
    }
  };

  const handleCopyDeclaration = () => {
    if (activeDeclModal) {
      navigator.clipboard.writeText(activeDeclModal.text);
      setCopiedDecl(true);
      setTimeout(() => setCopiedDecl(false), 2000);
    }
  };

  const handleDownloadDeclaration = () => {
    if (!activeDeclModal) return;
    const blob = new Blob([activeDeclModal.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Section_206AB_Declaration_${activeDeclModal.recordId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenEdit = (rec: TdsTcs206AbRecord) => {
    setEditingRecord(rec);
    setEditNotes(rec.notes || '');
    setEditActualRate(rec.actual_rate_deducted_pct);
    setEditItrAck(rec.itr_ack_number || '');
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await update206AbRecord({
        record_id: editingRecord.record_id,
        notes: editNotes,
        actual_rate_deducted_pct: editActualRate,
        itr_ack_number: editItrAck
      });
      setEditingRecord(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update record.');
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete verification record ${recordId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await delete206AbRecord(recordId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  const handleSaveNewRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingest206AbRecords([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest deduction record.');
    }
  };

  const metrics = data?.metrics || {
    total_monitored_records: 0,
    total_gross_income: 0,
    total_normal_tds: 0,
    total_actual_tds: 0,
    total_excess_tds: 0,
    refund_claimable_amount: 0,
    specified_persons_count: 0,
    excess_refund_count: 0,
    compliant_count: 0,
    compliance_score: 100
  };

  if (loading && !data) {
    return (
      <div className="tds-206ab-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Verifying Section 206AB/206CCA filer compliance records…
      </div>
    );
  }

  return (
    <div className="tds-206ab-container">
      {/* Header */}
      <div className="tds-206ab-header">
        <div className="header-left">
          <div className="title-row">
            <h2>Section 206AB & 206CCA Higher Rate TDS/TCS Non-Filer Verification Sieve</h2>
            <span className="badge-statutory">CBDT SEC 206AB / 206CCA</span>
          </div>
          <p className="subtitle">
            Automated statutory audit verifying non-specified person criteria under Section 206AB(3) & 206CCA(3) (ITR-V Ack verification, aggregate TDS &ge; ₹50,000 threshold), identifying wrongful 20% dividend TDS deductions across RTAs, and generating CA-certified refund requisition demand notices.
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
            {auditing ? 'Auditing...' : 'Run Statutory 206AB Audit'}
          </button>
          <button
            className="btn btn-accent"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} />
            Add Deduction Record
          </button>
          <a
            href={get206AbCsvUrl(pan, selectedStatus)}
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
          <div className="card-label">Monitored Deductions & Gross Income</div>
          <div className="card-value">{formatCurrency(metrics.total_gross_income)}</div>
          <div className="card-meta">
            Across <strong>{metrics.total_monitored_records}</strong> transactions (Normal TDS: {formatCurrency(metrics.total_normal_tds)})
          </div>
        </div>

        <div className={`scorecard ${metrics.total_excess_tds > 0 ? 'card-alert' : 'card-neutral'}`}>
          <div className="card-label">Wrongful Excess TDS/TCS Deducted</div>
          <div className="card-value highlight-excess">{formatCurrency(metrics.total_excess_tds)}</div>
          <div className="card-meta">
            Actual Deducted: <strong>{formatCurrency(metrics.total_actual_tds)}</strong> ({metrics.excess_refund_count} Deductions)
          </div>
        </div>

        <div className="scorecard card-compliant">
          <div className="card-label">Specified Person Status Breakdown</div>
          <div className="card-value-inline">
            <span className="count-tag compliant">{metrics.compliant_count} Compliant Non-Filers Negated</span>
            <span className="count-tag specified">{metrics.specified_persons_count} Specified Persons</span>
          </div>
          <div className="card-meta">
            Rule: ITR filed under Sec 139(1) negates 206AB/206CCA higher rates
          </div>
        </div>

        <div className="scorecard card-refund">
          <div className="card-label">Total Refund Claimable & Score</div>
          <div className="card-value highlight-refund">{formatCurrency(metrics.refund_claimable_amount)}</div>
          <div className="card-meta">
            Compliance Score: <strong>{metrics.compliance_score} / 100</strong>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <label>Statutory Section:</label>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
          >
            {SECTION_OPTIONS.map((opt) => (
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
        <table className="tds-206ab-table">
          <thead>
            <tr>
              <th>Record ID</th>
              <th>Taxpayer & PAN</th>
              <th>ITR-V Status (Sec 139(1))</th>
              <th>Specified Person?</th>
              <th>Deductor / RTA Name</th>
              <th>Section & Income</th>
              <th>Gross Income</th>
              <th>Normal vs Actual Rate</th>
              <th>Excess TDS (Refund)</th>
              <th>Compliance Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} className="text-center py-4">
                  <RefreshCw size={20} className="spin inline-icon" />
                  Loading Section 206AB verification ledger...
                </td>
              </tr>
            ) : !data?.records || data.records.length === 0 ? (
              <tr>
                <td colSpan={11} className="text-center py-4 text-muted">
                  No deduction transactions match the current filter criteria.
                </td>
              </tr>
            ) : (
              data.records.map((r) => {
                const isExcess = r.excess_tds_deducted > 0;
                return (
                  <tr key={r.record_id} className={isExcess ? 'row-excess' : ''}>
                    <td className="font-mono text-xs">{r.record_id}</td>
                    <td>
                      <div className="font-semibold">{r.taxpayer_name}</div>
                      <div className="font-mono text-xs text-muted">{r.taxpayer_pan}</div>
                    </td>
                    <td>
                      {r.itr_filed ? (
                        <div>
                          <span className="badge badge-success">FILED {r.itr_section}</span>
                          <div className="text-xs text-muted mt-1 font-mono">
                            Ack: {r.itr_ack_number || 'N/A'}
                          </div>
                          <div className="text-xs text-muted">
                            Prior TDS: {formatCurrency(r.prior_year_tds_tcs_aggregate)}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="badge badge-danger">NOT FILED</span>
                          <div className="text-xs text-danger mt-1">
                            Prior TDS: {formatCurrency(r.prior_year_tds_tcs_aggregate)}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      {r.is_specified_person ? (
                        <span className="badge badge-danger">YES (Higher Rate)</span>
                      ) : (
                        <span className="badge badge-success">NO (Compliant)</span>
                      )}
                    </td>
                    <td>
                      <div className="font-semibold">{r.deductor_name}</div>
                      <div className="font-mono text-xs text-muted">TAN: {r.deductor_tan}</div>
                    </td>
                    <td>
                      <span className="badge badge-info">Sec {r.section_code}</span>
                      <div className="text-xs text-muted mt-1">{r.income_nature}</div>
                    </td>
                    <td className="font-numeric">{formatCurrency(r.gross_amount)}</td>
                    <td>
                      <div className="rate-comparison">
                        <span>{r.normal_rate_pct}% base</span>
                        <ArrowRight size={12} className="inline-icon" />
                        <span className={r.actual_rate_deducted_pct > r.normal_rate_pct ? 'text-danger font-semibold' : 'text-success'}>
                          {r.actual_rate_deducted_pct}%
                        </span>
                      </div>
                      <div className="text-xs text-muted">
                        Deducted: {formatCurrency(r.actual_tds_deducted)}
                      </div>
                    </td>
                    <td className="font-numeric">
                      {r.excess_tds_deducted > 0 ? (
                        <span className="refund-amount">
                          +{formatCurrency(r.excess_tds_deducted)}
                        </span>
                      ) : (
                        <span className="text-muted">₹0.00</span>
                      )}
                    </td>
                    <td>
                      {r.compliance_status === 'EXCESS_TDS_REFUND_CLAIMABLE' && (
                        <span className="badge badge-warning">REFUND CLAIMABLE</span>
                      )}
                      {r.compliance_status === 'COMPLIANT_NORMAL_RATE' && (
                        <span className="badge badge-success">COMPLIANT</span>
                      )}
                      {r.compliance_status === 'SPECIFIED_PERSON_HIGHER_RATE' && (
                        <span className="badge badge-danger">MANDATORY 206AB</span>
                      )}
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn-icon"
                          title="Generate Section 206AB Statutory Declaration & Refund Requisition"
                          onClick={() => handleOpenDeclaration(r.record_id)}
                        >
                          <FileText size={15} />
                        </button>
                        <button
                          className="btn-icon"
                          title="Edit Deduction Record"
                          onClick={() => handleOpenEdit(r)}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          className="btn-icon btn-icon-danger"
                          title="Delete Record"
                          onClick={() => handleDeleteRecord(r.record_id)}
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

      {/* Declaration Modal */}
      {activeDeclModal && (
        <div role="presentation" className="modal-backdrop" onClick={() => setActiveDeclModal(null)}>
          <div role="presentation" className="modal-content modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="title-row">
                <FileText size={18} className="text-accent" />
                <h3>Section 206AB & 206CCA Non-Specified Person Declaration & Refund Requisition</h3>
              </div>
              <div className="modal-actions">
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyDeclaration}
                  disabled={declLoading}
                >
                  {copiedDecl ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                  {copiedDecl ? 'Copied!' : 'Copy Notice'}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleDownloadDeclaration}
                  disabled={declLoading}
                >
                  <Download size={14} />
                  Download .txt
                </button>
                <button
                  className="btn-close"
                  onClick={() => setActiveDeclModal(null)}
                >
                  &times;
                </button>
              </div>
            </div>
            <div className="modal-body">
              {declLoading ? (
                <div className="text-center py-8">
                  <RefreshCw size={24} className="spin inline-icon" />
                  <p className="mt-2">Generating CA-certified declaration citing ITR-V filing credentials...</p>
                </div>
              ) : (
                <pre className="declaration-text">{activeDeclModal.text}</pre>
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
              <h3>Edit Deduction Record: {editingRecord.record_id}</h3>
              <button className="btn-close" onClick={() => setEditingRecord(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Taxpayer & Deductor:</label>
                <div className="text-sm font-semibold">{editingRecord.taxpayer_name} ({editingRecord.taxpayer_pan}) &rarr; {editingRecord.deductor_name}</div>
              </div>
              <div className="form-group">
                <label>Actual Deducted Rate (%):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editActualRate}
                  onChange={(e) => setEditActualRate(parseFloat(e.target.value) || 0)}
                />
                <small className="form-hint">Normal base rate is {editingRecord.normal_rate_pct}%. Set to {editingRecord.normal_rate_pct}% if deductor rectified excess deduction.</small>
              </div>
              <div className="form-group">
                <label>ITR Acknowledgment Number:</label>
                <input
                  type="text"
                  value={editItrAck}
                  onChange={(e) => setEditItrAck(e.target.value)}
                  placeholder="e.g. 281920391823901"
                />
              </div>
              <div className="form-group">
                <label>Audit & Compliance Notes:</label>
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
              <h3>Add New Deduction / Withholding Transaction</h3>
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
                    <label>Deductor Name:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.deductor_name}
                      onChange={(e) => setNewRecord({ ...newRecord, deductor_name: e.target.value })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Deductor TAN:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.deductor_tan}
                      onChange={(e) => setNewRecord({ ...newRecord, deductor_tan: e.target.value.toUpperCase() })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Statutory Section:</label>
                    <select
                      value={newRecord.section_code}
                      onChange={(e) => {
                        const sec = e.target.value;
                        let norm = 10.0;
                        let nature = 'Dividend on Equity Shares';
                        if (sec === '194Q' || sec === '206C(1H)') {
                          norm = 0.1;
                          nature = sec === '194Q' ? 'Off-market Purchase of Shares > ₹50L' : 'Off-market Sale of Securities / TCS';
                        }
                        setNewRecord({ ...newRecord, section_code: sec, normal_rate_pct: norm, income_nature: nature });
                      }}
                    >
                      <option value="194">Section 194 (Dividends)</option>
                      <option value="194Q">Section 194Q (Purchase of Goods &gt; ₹50L)</option>
                      <option value="206C(1H)">Section 206C(1H) (Sale of Goods / TCS)</option>
                    </select>
                  </div>
                  <div className="form-group col-half">
                    <label>Income Nature:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.income_nature}
                      onChange={(e) => setNewRecord({ ...newRecord, income_nature: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Gross Amount (₹):</label>
                    <input
                      type="number"
                      required
                      value={newRecord.gross_amount}
                      onChange={(e) => setNewRecord({ ...newRecord, gross_amount: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Actual Rate Deducted (%):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newRecord.actual_rate_deducted_pct}
                      onChange={(e) => setNewRecord({ ...newRecord, actual_rate_deducted_pct: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>ITR-V Acknowledgment Number:</label>
                    <input
                      type="text"
                      value={newRecord.itr_ack_number}
                      onChange={(e) => setNewRecord({ ...newRecord, itr_ack_number: e.target.value })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Prior Year Aggregate TDS/TCS (₹):</label>
                    <input
                      type="number"
                      value={newRecord.prior_year_tds_tcs_aggregate}
                      onChange={(e) => setNewRecord({ ...newRecord, prior_year_tds_tcs_aggregate: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowIngestModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save & Ingest Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
