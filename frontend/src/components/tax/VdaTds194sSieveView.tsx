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
  ArrowRight,
  Coins
} from 'lucide-react';
import {
  VdaTds194sRecord,
  VdaTds194sResponse,
  fetchVda194sRecords,
  runVda194sAutoAudit,
  fetchVda194sNotice,
  updateVda194sRecord,
  ingestVda194sRecords,
  deleteVda194sRecord,
  getVda194sCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './VdaTds194sSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface VdaTds194sSieveViewProps {
  pan?: string;
}

const PLATFORM_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Platform Channels' },
  { value: 'DOMESTIC_EXCHANGE', label: 'Domestic Exchanges (CoinDCX, WazirX, etc.)' },
  { value: 'FOREIGN_P2P', label: 'P2P Counterparty Transfers (Binance, KuCoin)' },
  { value: 'OTC_DESK', label: 'Institutional OTC Desks' }
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Compliance Statuses' },
  { value: 'COMPLIANT_MATCHED', label: 'Compliant & Matched in Form 26AS' },
  { value: 'EXCESS_206AB_DEDUCTED', label: 'Wrongful 5% Section 206AB Higher Rate' },
  { value: 'TDS_UNCREDITED_IN_26AS', label: 'Broker Withheld TDS Uncredited in 26AS' },
  { value: 'P2P_FORM_16E_MISSING', label: 'P2P Buyer Form 16E Missing' }
];

export const VdaTds194sSieveView: React.FC<VdaTds194sSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<VdaTds194sResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('ALL');

  // Legal Notice Modal
  const [activeNoticeModal, setActiveNoticeModal] = useState<{ recordId: string; text: string } | null>(null);
  const [noticeLoading, setNoticeLoading] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<VdaTds194sRecord | null>(null);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editActualRate, setEditActualRate] = useState<number>(1.0);
  const [editDeposited26as, setEditDeposited26as] = useState<number>(0);
  const [edit26asRef, setEdit26asRef] = useState<string>('');
  const [editForm16e, setEditForm16e] = useState<boolean>(false);

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newRecord, setNewRecord] = useState({
    taxpayer_name: 'Manvendra Pratap Singh',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    financial_year: '2024-25',
    assessment_year: '2025-26',
    platform_or_counterparty: 'CoinDCX (Neblio Technologies Pvt Ltd)',
    deductor_tan: 'MUMN01928F',
    platform_type: 'DOMESTIC_EXCHANGE',
    token_symbol: 'BTC',
    token_name: 'Bitcoin',
    transaction_date: new Date().toISOString().split('T')[0],
    gross_consideration: 500000.0,
    statutory_rate_pct: 1.0,
    actual_rate_deducted_pct: 1.0,
    tds_deposited_26as: 5000.0,
    form_26as_ack_ref: '26AS-Q3-CDX-5000',
    form_16e_issued: true,
    itr_filed_under_139_1: true,
    itr_ack_number: '281920391823901',
    notes: 'Spot transfer; 1% TDS deducted and verified.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVda194sRecords({
        pan,
        platform_type: selectedPlatform,
        status: selectedStatus
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 194S VDA TDS records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedPlatform, selectedStatus]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runVda194sAutoAudit(pan);
      setData(res);
      setAuditMessage(
        `Audit completed. Excess 206AB Withheld: ${formatCurrency(res.metrics.total_excess_206ab)}, Uncredited 26AS TDS: ${formatCurrency(res.metrics.total_uncredited_tds)} across ${res.metrics.discrepancy_count} discrepancies.`
      );
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to run Section 194S statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenNotice = async (recordId: string) => {
    setNoticeLoading(true);
    setActiveNoticeModal({ recordId, text: '' });
    try {
      const res = await fetchVda194sNotice(recordId);
      setActiveNoticeModal({ recordId, text: res.notice_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate statutory requisition notice.');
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
    link.download = `VDA_TDS_Reconciliation_Notice_${activeNoticeModal.recordId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenEdit = (rec: VdaTds194sRecord) => {
    setEditingRecord(rec);
    setEditNotes(rec.notes || '');
    setEditActualRate(rec.actual_rate_deducted_pct);
    setEditDeposited26as(rec.tds_deposited_26as);
    setEdit26asRef(rec.form_26as_ack_ref || '');
    setEditForm16e(rec.form_16e_issued);
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateVda194sRecord({
        record_id: editingRecord.record_id,
        notes: editNotes,
        actual_rate_deducted_pct: editActualRate,
        tds_deposited_26as: editDeposited26as,
        form_26as_ack_ref: edit26asRef,
        form_16e_issued: editForm16e
      });
      setEditingRecord(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update record.');
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete VDA TDS record ${recordId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteVda194sRecord(recordId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  const handleSaveNewRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestVda194sRecords([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest VDA record.');
    }
  };

  const metrics = data?.metrics || {
    total_monitored_records: 0,
    total_gross_consideration: 0,
    total_statutory_tds: 0,
    total_actual_tds: 0,
    total_excess_206ab: 0,
    total_deposited_26as: 0,
    total_uncredited_tds: 0,
    compliant_count: 0,
    excess_206ab_count: 0,
    uncredited_count: 0,
    p2p_missing_count: 0,
    discrepancy_count: 0,
    compliance_score: 100
  };

  if (loading && !data) {
    return (
      <div className="vda-194s-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Auditing Section 194S VDA TDS ledger and challan status…
      </div>
    );
  }

  return (
    <div className="vda-194s-container">
      {/* Header */}
      <div className="vda-194s-header">
        <div className="header-left">
          <div className="title-row">
            <h2>Section 194S & Section 206AB VDA/Crypto Broker TDS Discrepancy Sieve</h2>
            <span className="badge-statutory">CBDT SEC 194S / 206AB</span>
          </div>
          <p className="subtitle">
            Forensic reconciliation engine auditing 1.0% TDS under Section 194S across crypto exchanges (CoinDCX, WazirX, CoinSwitch, ZebPay) and foreign P2P transactions, detecting wrongful 5% higher deductions under Section 206AB, reconciling against Form 26AS Part A2, and generating formal legal demand notices and Form 16E requisitions.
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
            {auditing ? 'Auditing...' : 'Run Statutory 194S Audit'}
          </button>
          <button
            className="btn btn-accent"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} />
            Add VDA TDS Record
          </button>
          <a
            href={getVda194sCsvUrl(pan, selectedStatus)}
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
          <div className="card-label">Monitored VDA Sales & 1% TDS</div>
          <div className="card-value">{formatCurrency(metrics.total_gross_consideration)}</div>
          <div className="card-meta">
            Across <strong>{metrics.total_monitored_records}</strong> transfers (Statutory 1% TDS: {formatCurrency(metrics.total_statutory_tds)})
          </div>
        </div>

        <div className={`scorecard ${metrics.total_excess_206ab > 0 ? 'card-alert' : 'card-neutral'}`}>
          <div className="card-label">Wrongful 5% Section 206AB Excess</div>
          <div className="card-value highlight-excess">{formatCurrency(metrics.total_excess_206ab)}</div>
          <div className="card-meta">
            From <strong>{metrics.excess_206ab_count}</strong> platform deductions (Deducted 5% vs 1% normal)
          </div>
        </div>

        <div className={`scorecard ${metrics.total_uncredited_tds > 0 ? 'card-warning' : 'card-neutral'}`}>
          <div className="card-label">Uncredited TDS (Missing in 26AS)</div>
          <div className="card-value highlight-warning">{formatCurrency(metrics.total_uncredited_tds)}</div>
          <div className="card-meta">
            {metrics.uncredited_count} broker delay(s) &bull; {metrics.p2p_missing_count} P2P Form 16E missing
          </div>
        </div>

        <div className="scorecard card-compliant">
          <div className="card-label">26AS Deposited Credit & Health</div>
          <div className="card-value highlight-credit">{formatCurrency(metrics.total_deposited_26as)}</div>
          <div className="card-meta">
            Health Score: <strong>{metrics.compliance_score} / 100</strong> ({metrics.compliant_count} Fully Matched)
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <label>Platform / Channel:</label>
          <select
            value={selectedPlatform}
            onChange={(e) => setSelectedPlatform(e.target.value)}
          >
            {PLATFORM_TYPE_OPTIONS.map((opt) => (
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
        <table className="vda-194s-table">
          <thead>
            <tr>
              <th>Record ID</th>
              <th>Taxpayer & PAN</th>
              <th>Platform / Counterparty</th>
              <th>Channel Type</th>
              <th>Token & Date</th>
              <th>Gross Consideration</th>
              <th>Rate (1% vs Actual)</th>
              <th>Actual Deducted</th>
              <th>Deposited in 26AS</th>
              <th>Discrepancy Gap</th>
              <th>Compliance Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={12} className="text-center py-4">
                  <RefreshCw size={20} className="spin inline-icon" />
                  Loading Section 194S VDA TDS ledger...
                </td>
              </tr>
            ) : !data?.records || data.records.length === 0 ? (
              <tr>
                <td colSpan={12} className="text-center py-4 text-muted">
                  No VDA transactions match the current filter criteria.
                </td>
              </tr>
            ) : (
              data.records.map((r) => {
                const isDiscrepant = r.excess_tds_deducted > 0 || r.tds_uncredited_amount > 0;
                return (
                  <tr key={r.record_id} className={isDiscrepant ? 'row-discrepant' : ''}>
                    <td className="font-mono text-xs">{r.record_id}</td>
                    <td>
                      <div className="font-semibold">{r.taxpayer_name}</div>
                      <div className="font-mono text-xs text-muted">{r.taxpayer_pan}</div>
                    </td>
                    <td>
                      <div className="font-semibold">{r.platform_or_counterparty}</div>
                      <div className="font-mono text-xs text-muted">TAN: {r.deductor_tan}</div>
                    </td>
                    <td>
                      <span className={`badge ${r.platform_type === 'DOMESTIC_EXCHANGE' ? 'badge-info' : 'badge-purple'}`}>
                        {r.platform_type === 'DOMESTIC_EXCHANGE' ? 'Exchange' : 'P2P Transfer'}
                      </span>
                    </td>
                    <td>
                      <div className="token-cell">
                        <Coins size={14} className="text-accent" />
                        <span className="font-semibold">{r.token_symbol}</span>
                      </div>
                      <div className="text-xs text-muted font-mono">{r.transaction_date}</div>
                    </td>
                    <td className="font-numeric">{formatCurrency(r.gross_consideration)}</td>
                    <td>
                      <div className="rate-comparison">
                        <span>{r.statutory_rate_pct}% base</span>
                        <ArrowRight size={12} className="inline-icon" />
                        <span className={r.actual_rate_deducted_pct > r.statutory_rate_pct ? 'text-danger font-semibold' : 'text-success'}>
                          {r.actual_rate_deducted_pct}%
                        </span>
                      </div>
                    </td>
                    <td className="font-numeric font-semibold">
                      {formatCurrency(r.actual_tds_deducted)}
                    </td>
                    <td className="font-numeric">
                      {r.tds_deposited_26as > 0 ? (
                        <span className="text-success">{formatCurrency(r.tds_deposited_26as)}</span>
                      ) : (
                        <span className="text-danger">₹0.00</span>
                      )}
                      {r.form_26as_ack_ref && (
                        <div className="text-xs text-muted font-mono mt-1">Ref: {r.form_26as_ack_ref}</div>
                      )}
                    </td>
                    <td className="font-numeric">
                      {r.excess_tds_deducted > 0 && (
                        <div className="gap-excess">
                          Excess 206AB: +{formatCurrency(r.excess_tds_deducted)}
                        </div>
                      )}
                      {r.tds_uncredited_amount > 0 && (
                        <div className="gap-uncredited">
                          Missing in 26AS: -{formatCurrency(r.tds_uncredited_amount)}
                        </div>
                      )}
                      {r.excess_tds_deducted === 0 && r.tds_uncredited_amount === 0 && (
                        <span className="text-success font-semibold">Matched ₹0.00</span>
                      )}
                    </td>
                    <td>
                      {r.compliance_status === 'COMPLIANT_MATCHED' && (
                        <span className="badge badge-success">MATCHED</span>
                      )}
                      {r.compliance_status === 'EXCESS_206AB_DEDUCTED' && (
                        <span className="badge badge-danger">EXCESS 206AB (5%)</span>
                      )}
                      {r.compliance_status === 'TDS_UNCREDITED_IN_26AS' && (
                        <span className="badge badge-warning">26AS MISSING</span>
                      )}
                      {r.compliance_status === 'P2P_FORM_16E_MISSING' && (
                        <span className="badge badge-purple">FORM 16E MISSING</span>
                      )}
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn-icon"
                          title="Generate Section 194S Legal Requisition Notice"
                          onClick={() => handleOpenNotice(r.record_id)}
                        >
                          <FileText size={15} />
                        </button>
                        <button
                          className="btn-icon"
                          title="Edit VDA Record / Update 26AS Status"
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

      {/* Legal Requisition Notice Modal */}
      {activeNoticeModal && (
        <div role="presentation" className="modal-backdrop" onClick={() => setActiveNoticeModal(null)}>
          <div role="presentation" className="modal-content modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="title-row">
                <FileText size={18} className="text-accent" />
                <h3>Section 194S & Section 206AB Legal Requisition & Discrepancy Notice</h3>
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
                  <p className="mt-2">Generating CA legal requisition notice citing ITR-V filing credentials...</p>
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
              <h3>Edit VDA TDS Record: {editingRecord.record_id}</h3>
              <button className="btn-close" onClick={() => setEditingRecord(null)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Taxpayer & Platform:</label>
                <div className="text-sm font-semibold">{editingRecord.taxpayer_name} &rarr; {editingRecord.platform_or_counterparty} ({editingRecord.token_symbol})</div>
              </div>
              <div className="form-group">
                <label>Actual Rate Deducted (%):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editActualRate}
                  onChange={(e) => setEditActualRate(parseFloat(e.target.value) || 0)}
                />
                <small className="form-hint">Normal statutory rate is 1.0%. Set to 1.0% if exchange rectified excess 206AB deduction.</small>
              </div>
              <div className="form-group">
                <label>TDS Deposited in Form 26AS (₹):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editDeposited26as}
                  onChange={(e) => setEditDeposited26as(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div className="form-group">
                <label>Form 26AS Ack Reference / Challan ID:</label>
                <input
                  type="text"
                  value={edit26asRef}
                  onChange={(e) => setEdit26asRef(e.target.value)}
                  placeholder="e.g. 26AS-2024Q2-CDX-17500"
                />
              </div>
              <div className="form-group form-checkbox">
                <label>
                  <input
                    type="checkbox"
                    checked={editForm16e}
                    onChange={(e) => setEditForm16e(e.target.checked)}
                  />
                  <span>Form 16E TDS Certificate Received (for P2P sales)</span>
                </label>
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
              <h3>Add New VDA Transfer / TDS Record</h3>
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
                    <label>Platform / Counterparty:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.platform_or_counterparty}
                      onChange={(e) => setNewRecord({ ...newRecord, platform_or_counterparty: e.target.value })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Deductor TAN / Identification:</label>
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
                    <label>Platform Channel:</label>
                    <select
                      value={newRecord.platform_type}
                      onChange={(e) => setNewRecord({ ...newRecord, platform_type: e.target.value })}
                    >
                      <option value="DOMESTIC_EXCHANGE">Domestic Exchange (CoinDCX, WazirX, etc.)</option>
                      <option value="FOREIGN_P2P">Foreign P2P Transfer (Binance, KuCoin)</option>
                      <option value="OTC_DESK">Institutional OTC Desk</option>
                    </select>
                  </div>
                  <div className="form-group col-half">
                    <label>Token Symbol & Name:</label>
                    <input
                      type="text"
                      required
                      value={newRecord.token_symbol}
                      onChange={(e) => setNewRecord({ ...newRecord, token_symbol: e.target.value.toUpperCase() })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-half">
                    <label>Gross Consideration (₹):</label>
                    <input
                      type="number"
                      required
                      value={newRecord.gross_consideration}
                      onChange={(e) => setNewRecord({ ...newRecord, gross_consideration: parseFloat(e.target.value) || 0 })}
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
                    <label>TDS Deposited in 26AS (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newRecord.tds_deposited_26as}
                      onChange={(e) => setNewRecord({ ...newRecord, tds_deposited_26as: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group col-half">
                    <label>Form 26AS Reference:</label>
                    <input
                      type="text"
                      value={newRecord.form_26as_ack_ref}
                      onChange={(e) => setNewRecord({ ...newRecord, form_26as_ack_ref: e.target.value })}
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
