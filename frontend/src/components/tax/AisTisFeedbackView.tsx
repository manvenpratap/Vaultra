import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileCode2,
  RefreshCw,
  PlusCircle,
  Edit3,
  Trash2,
  Copy,
  Check,
  Layers
} from 'lucide-react';
import {
  AisFeedbackRecord,
  AisFeedbackResponse,
  fetchAisFeedbackRecords,
  runAisAutoAudit,
  updateAisFeedback,
  ingestAisFeedbackRecords,
  deleteAisFeedbackRecord,
  fetchAisPortalJson,
  getAisFeedbackCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './AisTisFeedbackView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

interface AisTisFeedbackViewProps {
  pan?: string;
  ay?: string;
}

export const AisTisFeedbackView: React.FC<AisTisFeedbackViewProps> = ({
  pan = '',
  ay = '2026-27'
}) => {
  const [data, setData] = useState<AisFeedbackResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedSft, setSelectedSft] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Edit Feedback Modal
  const [editingRecord, setEditingRecord] = useState<AisFeedbackRecord | null>(null);
  const [feedbackStatus, setFeedbackStatus] = useState<string>('CORRECT');
  const [modifiedValue, setModifiedValue] = useState<number>(0);
  const [remarks, setRemarks] = useState<string>('');
  const [citation, setCitation] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Ingest Modal
  const [isIngestModalOpen, setIsIngestModalOpen] = useState<boolean>(false);
  const [ingestSecurity, setIngestSecurity] = useState<string>('HDFC BANK LIMITED');
  const [ingestIsin, setIngestIsin] = useState<string>('INE040A01034');
  const [ingestSft, setIngestSft] = useState<string>('SFT-018');
  const [ingestEntity, setIngestEntity] = useState<string>('CDSL (CENTRAL DEPOSITORY SERVICES)');
  const [ingestSource, setIngestSource] = useState<string>('DEPOSITORY');
  const [ingestDate, setIngestDate] = useState<string>('2025-12-05');
  const [ingestQty, setIngestQty] = useState<number>(50);
  const [ingestAmount, setAmount] = useState<number>(85000);
  const [ingestTradebookAmount, setIngestTradebookAmount] = useState<number>(0);
  const [ingestRef, setIngestRef] = useState<string>('DP-CDSL-OFFMARKET-09');
  const [isOffMarket, setIsOffMarket] = useState<boolean>(true);
  const [isGift, setIsGift] = useState<boolean>(true);

  // Copy state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAisFeedbackRecords(pan, ay, selectedSft, selectedStatus);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch AIS transaction records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, [pan, ay, selectedSft, selectedStatus]);

  const handleRunAutoAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    try {
      const res = await runAisAutoAudit(pan, ay);
      setAuditMessage(
        `Audit Complete: Audited ${res.records_audited} records. Detected ${res.duplicates_found} duplicates, ` +
        `${res.exemptions_found} gifts/exemptions, and ${res.modifications_found} gross inflations. ` +
        `Saved ₹${res.potential_taxable_reduction.toLocaleString('en-IN')} in taxable consideration!`
      );
      await loadRecords();
    } catch (err: any) {
      setError(err?.message || 'Failed to run auto-audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenEdit = (rec: AisFeedbackRecord) => {
    setEditingRecord(rec);
    setFeedbackStatus(rec.feedback_status);
    setModifiedValue(rec.modified_value);
    setRemarks(rec.official_remarks);
    setCitation(rec.legal_citation);
  };

  const handleSaveFeedback = async () => {
    if (!editingRecord) return;
    setSavingEdit(true);
    try {
      await updateAisFeedback({
        txn_id: editingRecord.txn_id,
        feedback_status: feedbackStatus,
        modified_value: modifiedValue,
        remarks: remarks,
        legal_citation: citation
      });
      setEditingRecord(null);
      await loadRecords();
    } catch (err: any) {
      notifyAppError(`Error saving feedback: ${err?.message || err}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (txnId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to remove AIS transaction ${txnId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteAisFeedbackRecord(txnId);
      await loadRecords();
    } catch (err: any) {
      notifyAppError(`Error deleting record: ${err?.message || err}`);
    }
  };

  const handleDownloadPortalJson = async () => {
    try {
      const portalJson = await fetchAisPortalJson(pan, ay);
      const blob = new Blob([JSON.stringify(portalJson, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AIS_Feedback_Portal_${pan}_${ay}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      notifyAppError(`Failed to export Portal JSON: ${err?.message || err}`);
    }
  };

  const handleCopyRemarks = (txnId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(txnId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestAisFeedbackRecords([
        {
          pan,
          ay,
          fy: '2025-26',
          sft_code: ingestSft,
          sft_description: `${ingestSft}: External transaction reported in AIS`,
          reporting_entity_name: ingestEntity,
          source_type: ingestSource,
          isin: ingestIsin,
          security_name: ingestSecurity,
          transaction_date: ingestDate,
          quantity: ingestQty,
          reported_amount: ingestAmount,
          tradebook_amount: ingestTradebookAmount,
          contract_note_ref: ingestRef,
          is_off_market: isOffMarket,
          is_gift_transfer: isGift
        }
      ]);
      setIsIngestModalOpen(false);
      await handleRunAutoAudit();
    } catch (err: any) {
      notifyAppError(`Error ingesting transaction: ${err?.message || err}`);
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'CORRECT':
        return <span className="ais-status-badge badge-correct">CORRECT</span>;
      case 'DUPLICATE':
        return <span className="ais-status-badge badge-duplicate">DUPLICATE</span>;
      case 'INCOME_NOT_TAXABLE':
        return <span className="ais-status-badge badge-exempt">NOT TAXABLE (GIFT)</span>;
      case 'NOT_FULLY_CORRECT':
        return <span className="ais-status-badge badge-modified">NOT FULLY CORRECT</span>;
      case 'DENIED':
        return <span className="ais-status-badge badge-denied">DENIED</span>;
      default:
        return <span className="ais-status-badge badge-pending">{st}</span>;
    }
  };

  const metrics = data?.metrics || {
    total_records: 0,
    flagged_count: 0,
    total_reported_value: 0,
    total_modified_value: 0,
    potential_taxable_reduction: 0,
    estimated_tax_saved: 0
  };

  if (loading && !data) {
    return (
      <div className="ais-feedback-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Reconciling AIS / TIS feedback and statutory mismatch records…
      </div>
    );
  }

  return (
    <div className="ais-feedback-container">
      {/* ── Top Header & Actions ── */}
      <div className="ais-header-row">
        <div>
          <div className="ais-title-badge">
            <ShieldAlert size={14} color="var(--accent-cyan)" />
            <span>ANNUAL INFORMATION STATEMENT (AIS / TIS) COMPLIANCE MODULE</span>
          </div>
          <h2 className="ais-main-title">AIS / TIS Feedback Ingestion &amp; SFT Error Flagging Engine</h2>
          <p className="ais-subtitle">
            Audits broker SFT-018/SFT-017 transaction turnover against contract notes, flags duplicate depository entries,
            identifies non-taxable off-market gifts, and compiles official Income Tax Compliance Portal feedback.
          </p>
        </div>

        <div className="ais-top-actions">
          <button
            type="button"
            className="ais-btn ais-btn-primary"
            onClick={handleRunAutoAudit}
            disabled={auditing}
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing AIS...' : 'Run Auto-Audit & SFT Detection'}</span>
          </button>

          <button
            type="button"
            className="ais-btn ais-btn-accent"
            onClick={handleDownloadPortalJson}
          >
            <FileCode2 size={13} />
            <span>Download Portal JSON</span>
          </button>

          <a
            href={getAisFeedbackCsvUrl(pan, ay)}
            className="ais-btn ais-btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            <FileSpreadsheet size={13} />
            <span>Export CA CSV</span>
          </a>

          <button
            type="button"
            className="ais-btn ais-btn-outline"
            onClick={() => setIsIngestModalOpen(true)}
          >
            <PlusCircle size={13} />
            <span>Ingest Record</span>
          </button>
        </div>
      </div>

      {auditMessage && (
        <div className="ais-alert-banner success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
          <button type="button" className="ais-banner-dismiss" onClick={() => setAuditMessage(null)}>&times;</button>
        </div>
      )}

      {error && (
        <div className="ais-alert-banner error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Scorecards Grid ── */}
      <div className="ais-kpi-grid">
        <div className="ais-kpi-card">
          <span className="ais-kpi-lbl">AIS Records Audited</span>
          <div className="ais-kpi-val-row">
            <span className="ais-kpi-val mono">{metrics.total_records}</span>
            <span className="ais-kpi-pill">AY {ay}</span>
          </div>
          <span className="ais-kpi-sub">PAN: {pan}</span>
        </div>

        <div className="ais-kpi-card highlight-amber">
          <span className="ais-kpi-lbl" style={{ color: 'var(--accent-amber)' }}>
            Flagged SFT Discrepancies
          </span>
          <div className="ais-kpi-val-row">
            <span className="ais-kpi-val mono text-amber">{metrics.flagged_count}</span>
            <span className="ais-kpi-pill pill-amber">
              {metrics.total_records > 0 ? Math.round((metrics.flagged_count / metrics.total_records) * 100) : 0}% Error Rate
            </span>
          </div>
          <span className="ais-kpi-sub">Duplicates, Off-market gifts, and Gross inflation</span>
        </div>

        <div className="ais-kpi-card">
          <span className="ais-kpi-lbl">Gross Reported SFT Consideration</span>
          <div className="ais-kpi-val-row">
            <span className="ais-kpi-val mono text-primary">{formatCurrency(metrics.total_reported_value)}</span>
          </div>
          <span className="ais-kpi-sub">Total sales consideration reported by DPs &amp; Brokers</span>
        </div>

        <div className="ais-kpi-card highlight-green">
          <span className="ais-kpi-lbl" style={{ color: 'var(--profit-green)' }}>
            Net Taxable Consideration (After Feedback)
          </span>
          <div className="ais-kpi-val-row">
            <span className="ais-kpi-val mono text-green">{formatCurrency(metrics.total_modified_value)}</span>
          </div>
          <span className="ais-kpi-sub">Matches Schedule 112A / 111A gross considerations</span>
        </div>

        <div className="ais-kpi-card highlight-cyan">
          <span className="ais-kpi-lbl" style={{ color: 'var(--accent-cyan)' }}>
            Unjustified Capital Gains Shielded
          </span>
          <div className="ais-kpi-val-row">
            <span className="ais-kpi-val mono text-cyan">{formatCurrency(metrics.potential_taxable_reduction)}</span>
          </div>
          <span className="ais-kpi-sub bold" style={{ color: 'var(--profit-green)' }}>
            Tax Saved @ 12.5%: {formatCurrency(metrics.estimated_tax_saved)}
          </span>
        </div>
      </div>

      {/* ── Filters & Search ── */}
      <div className="ais-filters-bar">
        <div className="ais-filter-group">
          <label className="ais-filter-lbl">SFT Head:</label>
          <select
            value={selectedSft}
            onChange={(e) => setSelectedSft(e.target.value)}
            className="ais-select"
          >
            <option value="ALL">All SFT Categories</option>
            <option value="SFT-018">SFT-018 (Sale of Listed Shares / Units)</option>
            <option value="SFT-017">SFT-017 (Purchase of Listed Shares / Units)</option>
            <option value="SFT-015">SFT-015 (Mutual Fund Redemptions)</option>
          </select>
        </div>

        <div className="ais-filter-group">
          <label className="ais-filter-lbl">Feedback Status:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="ais-select"
          >
            <option value="ALL">All Feedback Statuses</option>
            <option value="DUPLICATE">DUPLICATE (Double-counting in TIS)</option>
            <option value="INCOME_NOT_TAXABLE">INCOME NOT TAXABLE (Gifts u/s 56(2)(x))</option>
            <option value="NOT_FULLY_CORRECT">NOT FULLY CORRECT (Charges Inflation)</option>
            <option value="CORRECT">CORRECT (Clean Match)</option>
            <option value="DENIED">DENIED (Other PAN / Joint)</option>
          </select>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="mono text-muted" style={{ fontSize: '11px' }}>
            Showing {data?.records?.length || 0} Transactions
          </span>
        </div>
      </div>

      {/* ── Transaction Table ── */}
      <div className="ais-table-wrapper">
        <table className="ais-table">
          <thead>
            <tr>
              <th>Txn ID &amp; Date</th>
              <th>SFT Code &amp; Security</th>
              <th>Reporting Entity</th>
              <th className="text-right">Reported (₹)</th>
              <th className="text-right">Contract Note (₹)</th>
              <th className="text-center">Feedback Status</th>
              <th className="text-right">Modified (₹)</th>
              <th className="text-right">Variance Saved (₹)</th>
              <th className="text-center">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="text-center" style={{ padding: '36px' }}>
                  <RefreshCw size={20} className="spin" style={{ display: 'inline-block', marginBottom: '8px' }} />
                  <div>Loading AIS records...</div>
                </td>
              </tr>
            ) : !data?.records || data.records.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center" style={{ padding: '36px', color: 'var(--text-muted)' }}>
                  No AIS transaction records match the current filter.
                </td>
              </tr>
            ) : (
              data.records.map((r) => {
                const rep = r.reported_amount;
                const mod = r.modified_value;
                const saved = Math.max(0, rep - mod);

                return (
                  <tr key={r.txn_id} className={r.feedback_status !== 'CORRECT' ? 'row-discrepancy' : ''}>
                    <td>
                      <div className="mono bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                        {r.txn_id}
                      </div>
                      <div className="mono text-muted" style={{ fontSize: '11px' }}>
                        {r.transaction_date}
                      </div>
                    </td>
                    <td>
                      <div className="bold" style={{ fontSize: '12.5px' }}>{r.security_name}</div>
                      <div className="mono text-muted" style={{ fontSize: '10.5px' }}>
                        {r.sft_code} &middot; ISIN: {r.isin} &middot; Qty: {r.quantity}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-primary)' }}>{r.reporting_entity_name}</div>
                      <div className="mono text-muted" style={{ fontSize: '10.5px' }}>
                        Source: {r.source_type} &middot; Ref: {r.contract_note_ref || 'N/A'}
                      </div>
                    </td>
                    <td className="text-right mono bold text-primary">
                      {formatCurrency(rep)}
                    </td>
                    <td className="text-right mono">
                      {r.tradebook_amount > 0 ? formatCurrency(r.tradebook_amount) : '₹0.00'}
                    </td>
                    <td className="text-center">
                      {getStatusBadge(r.feedback_status)}
                    </td>
                    <td className="text-right mono bold text-green">
                      {formatCurrency(mod)}
                    </td>
                    <td className="text-right mono bold text-cyan">
                      {saved > 0 ? `-${formatCurrency(saved)}` : '₹0.00'}
                    </td>
                    <td className="text-center">
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="ais-icon-btn"
                          title="Edit Feedback & Remarks"
                          onClick={() => handleOpenEdit(r)}
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="ais-icon-btn danger"
                          title="Delete Record"
                          onClick={() => handleDelete(r.txn_id)}
                        >
                          <Trash2 size={13} />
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

      {/* ── Flagged Discrepancy & Official Legal Explanations ── */}
      {data?.records && data.records.filter(r => r.feedback_status !== 'CORRECT').length > 0 && (
        <div className="ais-discrepancy-deck">
          <div className="ais-deck-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} color="var(--accent-amber)" />
              <span className="bold" style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                Automated Flagging Diagnostic &amp; Portal Feedback Remarks ({data.records.filter(r => r.feedback_status !== 'CORRECT').length} Items)
              </span>
            </div>
            <span className="mono text-muted" style={{ fontSize: '11px' }}>
              Statutory explanations citing Sections 47(iii), 56(2)(x), and CBDT AIS Instructions
            </span>
          </div>

          <div className="ais-card-grid">
            {data.records.filter(r => r.feedback_status !== 'CORRECT').map((r) => (
              <div key={r.txn_id} className="ais-flagged-card">
                <div className="ais-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {getStatusBadge(r.feedback_status)}
                    <span className="mono bold" style={{ fontSize: '12px' }}>{r.txn_id}</span>
                  </div>
                  <span className="mono bold text-cyan" style={{ fontSize: '12px' }}>
                    Saved: {formatCurrency(Math.max(0, r.reported_amount - r.modified_value))}
                  </span>
                </div>

                <div className="ais-card-issue bold">
                  {r.flagged_reason}
                </div>

                <div className="ais-card-citation">
                  <span className="mono text-amber">Statutory Ground:</span> {r.legal_citation}
                </div>

                <div className="ais-card-remarks-box">
                  <div className="ais-remarks-header">
                    <span>Income Tax Portal Feedback Remarks:</span>
                    <button
                      type="button"
                      className="ais-copy-btn"
                      onClick={() => handleCopyRemarks(r.txn_id, r.official_remarks)}
                    >
                      {copiedId === r.txn_id ? (
                        <>
                          <Check size={11} color="var(--profit-green)" />
                          <span style={{ color: 'var(--profit-green)' }}>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={11} />
                          <span>Copy Remarks</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="ais-remarks-text">{r.official_remarks}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Edit Feedback Modal ── */}
      {editingRecord && (
        <div role="presentation" className="ais-modal-backdrop" onClick={() => setEditingRecord(null)}>
          <div role="presentation" className="ais-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="ais-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit3 size={16} color="var(--accent-cyan)" />
                <h3 className="ais-modal-title">Edit Official AIS Feedback</h3>
              </div>
              <button type="button" className="ais-modal-close" onClick={() => setEditingRecord(null)}>&times;</button>
            </div>

            <div className="ais-modal-body">
              <div className="ais-form-group">
                <label className="ais-lbl">Transaction Reference:</label>
                <div className="mono bold">{editingRecord.txn_id} &middot; {editingRecord.security_name}</div>
                <div className="mono text-muted" style={{ fontSize: '11px' }}>
                  Original Reported Value: {formatCurrency(editingRecord.reported_amount)} ({editingRecord.reporting_entity_name})
                </div>
              </div>

              <div className="ais-form-group">
                <label className="ais-lbl">Official Portal Feedback Code:</label>
                <select
                  value={feedbackStatus}
                  onChange={(e) => setFeedbackStatus(e.target.value)}
                  className="ais-modal-select"
                >
                  <option value="CORRECT">Code 1: Information is correct</option>
                  <option value="INCOME_NOT_TAXABLE">Code 2: Income is not taxable / exempt (Gift u/s 56(2)(x))</option>
                  <option value="NOT_FULLY_CORRECT">Code 3: Information is not fully correct (Charges Inflation)</option>
                  <option value="DUPLICATE">Code 4: Information is duplicate (Double-counting in TIS)</option>
                  <option value="DENIED">Code 5: Information is denied (Relates to other PAN)</option>
                  <option value="OTHER_YEAR">Code 6: Information relates to other Assessment Year</option>
                </select>
              </div>

              <div className="ais-form-group">
                <label className="ais-lbl">Modified / Corrected Consideration (₹):</label>
                <input
                  type="number"
                  step="0.01"
                  value={modifiedValue}
                  onChange={(e) => setModifiedValue(parseFloat(e.target.value) || 0)}
                  className="ais-modal-input"
                />
                <span className="mono text-muted" style={{ fontSize: '10.5px' }}>
                  Set to 0.00 for duplicates or non-taxable gifts, or net contract note delivery value.
                </span>
              </div>

              <div className="ais-form-group">
                <label className="ais-lbl">Statutory Citation:</label>
                <input
                  type="text"
                  value={citation}
                  onChange={(e) => setCitation(e.target.value)}
                  className="ais-modal-input"
                  placeholder="e.g. Section 47(iii) r.w. Section 56(2)(x)"
                />
              </div>

              <div className="ais-form-group">
                <label className="ais-lbl">Official Remarks (Text submitted on Income Tax Portal):</label>
                <textarea
                  rows={4}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="ais-modal-textarea"
                />
              </div>
            </div>

            <div className="ais-modal-footer">
              <button
                type="button"
                className="ais-btn ais-btn-secondary"
                onClick={() => setEditingRecord(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ais-btn ais-btn-primary"
                onClick={handleSaveFeedback}
                disabled={savingEdit}
              >
                {savingEdit ? 'Saving...' : 'Update Feedback'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ingest Transaction Modal ── */}
      {isIngestModalOpen && (
        <div role="presentation" className="ais-modal-backdrop" onClick={() => setIsIngestModalOpen(false)}>
          <div role="presentation" className="ais-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleIngestSubmit}>
              <div className="ais-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <PlusCircle size={16} color="var(--accent-cyan)" />
                  <h3 className="ais-modal-title">Ingest AIS / TIS Transaction Line</h3>
                </div>
                <button type="button" className="ais-modal-close" onClick={() => setIsIngestModalOpen(false)}>&times;</button>
              </div>

              <div className="ais-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Security / Company Name:</label>
                    <input
                      type="text"
                      required
                      value={ingestSecurity}
                      onChange={(e) => setIngestSecurity(e.target.value)}
                      className="ais-modal-input"
                    />
                  </div>
                  <div className="ais-form-group">
                    <label className="ais-lbl">ISIN:</label>
                    <input
                      type="text"
                      required
                      value={ingestIsin}
                      onChange={(e) => setIngestIsin(e.target.value)}
                      className="ais-modal-input"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ais-form-group">
                    <label className="ais-lbl">SFT Code:</label>
                    <select
                      value={ingestSft}
                      onChange={(e) => setIngestSft(e.target.value)}
                      className="ais-modal-select"
                    >
                      <option value="SFT-018">SFT-018: Sale of shares/units</option>
                      <option value="SFT-017">SFT-017: Purchase of shares/units</option>
                      <option value="SFT-015">SFT-015: Mutual fund redemptions</option>
                    </select>
                  </div>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Source Type:</label>
                    <select
                      value={ingestSource}
                      onChange={(e) => setIngestSource(e.target.value)}
                      className="ais-modal-select"
                    >
                      <option value="DEPOSITORY">DEPOSITORY (CDSL / NSDL)</option>
                      <option value="BROKER">BROKER (Zerodha / Upstox)</option>
                      <option value="AMC">AMC / Mutual Fund</option>
                    </select>
                  </div>
                </div>

                <div className="ais-form-group">
                  <label className="ais-lbl">Reporting Entity Name:</label>
                  <input
                    type="text"
                    required
                    value={ingestEntity}
                    onChange={(e) => setIngestEntity(e.target.value)}
                    className="ais-modal-input"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Transaction Date:</label>
                    <input
                      type="date"
                      required
                      value={ingestDate}
                      onChange={(e) => setIngestDate(e.target.value)}
                      className="ais-modal-input"
                    />
                  </div>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Quantity:</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={ingestQty}
                      onChange={(e) => setIngestQty(parseFloat(e.target.value) || 0)}
                      className="ais-modal-input"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Reported Consideration (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingestAmount}
                      onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                      className="ais-modal-input"
                    />
                  </div>
                  <div className="ais-form-group">
                    <label className="ais-lbl">Tradebook / Contract Note (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={ingestTradebookAmount}
                      onChange={(e) => setIngestTradebookAmount(parseFloat(e.target.value) || 0)}
                      className="ais-modal-input"
                    />
                  </div>
                </div>

                <div className="ais-form-group">
                  <label className="ais-lbl">Contract Note / DIS Slip Reference:</label>
                  <input
                    type="text"
                    value={ingestRef}
                    onChange={(e) => setIngestRef(e.target.value)}
                    className="ais-modal-input"
                    placeholder="e.g. CN-2025-08-14-Z-08912 or DIS-SLIP-77123"
                  />
                </div>

                <div style={{ display: 'flex', gap: '20px', marginTop: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '12px' }}>
                    <input
                      type="checkbox"
                      checked={isOffMarket}
                      onChange={(e) => setIsOffMarket(e.target.checked)}
                    />
                    <span>Is Off-Market Transfer</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '12px' }}>
                    <input
                      type="checkbox"
                      checked={isGift}
                      onChange={(e) => setIsGift(e.target.checked)}
                    />
                    <span>Is Gift to Relative u/s 56(2)(x)</span>
                  </label>
                </div>
              </div>

              <div className="ais-modal-footer">
                <button
                  type="button"
                  className="ais-btn ais-btn-secondary"
                  onClick={() => setIsIngestModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ais-btn ais-btn-primary"
                >
                  Ingest &amp; Auto-Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
