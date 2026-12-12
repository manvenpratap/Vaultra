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
  Flame,
  Clock,
  AlertCircle
} from 'lucide-react';
import {
  SpeculativeLoss73Record,
  SpeculativeLoss73Response,
  SpeculativeAgingMatrixItem,
  fetchSpeculative73Records,
  runSpeculative73AutoAudit,
  fetchSpeculative73Memorandum,
  updateSpeculative73Record,
  ingestSpeculative73Records,
  deleteSpeculative73Record,
  getSpeculative73CsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './SpeculativeLoss73SieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface SpeculativeLoss73SieveViewProps {
  pan?: string;
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Loss Statuses' },
  { value: 'ACTIVE_CARRIED_FORWARD', label: 'Active Carried Forward (Within 4 Years)' },
  { value: 'ILLEGAL_CROSS_SETOFF_DETECTED', label: 'Illegal Cross-Setoff vs F&O / Cap Gains' },
  { value: 'FORFEITED_BELATED_RETURN', label: 'Forfeited u/s 80 (Belated Return u/s 139(4))' },
  { value: 'EXPIRED_UNABSORBED', label: 'Expired (Breached 4-Year Limit u/s 73(2))' },
  { value: 'FULLY_ABSORBED', label: 'Fully Absorbed by Speculative Profit' },
  { value: 'PROFIT_YEAR_ABSORBING', label: 'Current Year Speculative Profit' }
];

export const SpeculativeLoss73SieveView: React.FC<SpeculativeLoss73SieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<SpeculativeLoss73Response | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedAy, setSelectedAy] = useState<string>('ALL');

  // Memorandum Modal
  const [activeMemoModal, setActiveMemoModal] = useState<{ recordId: string; text: string } | null>(null);
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<SpeculativeLoss73Record | null>(null);
  const [editSpeculativePnl, setEditSpeculativePnl] = useState<number>(0);
  const [editIntradayTurnover, setEditIntradayTurnover] = useState<number>(0);
  const [editFoPnl, setEditFoPnl] = useState<number>(0);
  const [editCgPnl, setEditCgPnl] = useState<number>(0);
  const [editFilingDate, setEditFilingDate] = useState<string>('');
  const [editDueDate, setEditDueDate] = useState<string>('');
  const [editCrossSetoff, setEditCrossSetoff] = useState<number>(0);
  const [editScheduleCflRef, setEditScheduleCflRef] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newRecord, setNewRecord] = useState({
    taxpayer_name: 'Manvendra Pratap Singh',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    assessment_year: '2025-26',
    financial_year: '2024-25',
    broker: 'ZERODHA',
    intraday_equity_turnover: 5000000.0,
    speculative_pnl: -200000.0,
    fo_derivative_pnl: 1200000.0,
    capital_gains_stcg_ltcg: 450000.0,
    itr_filing_date: new Date().toISOString().split('T')[0],
    itr_due_date: '2025-07-31',
    filed_under_section: '139(1)',
    attempted_illegal_cross_setoff: 0.0,
    schedule_cfl_ref: 'ITR3-CFL-AY2526-SPEC',
    notes: 'Intraday cash equity position for speculative audit.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSpeculative73Records({ pan });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 43(5) & Section 73 speculative loss records.');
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
      const res = await runSpeculative73AutoAudit(pan);
      setAuditMessage(
        `Audit completed. Monitored ${res.metrics?.total_monitored_records || 0} assessment years. Active carried forward loss: ${formatCurrency(res.metrics?.total_active_carried_forward || 0)}.`
      );
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Auto-audit execution failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemorandum = async (recordId: string) => {
    setMemoLoading(true);
    setActiveMemoModal(null);
    setCopiedMemo(false);
    try {
      const res = await fetchSpeculative73Memorandum(recordId);
      setActiveMemoModal({ recordId, text: res.memorandum_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate Clause 32 Reconciliation Memorandum.');
    } finally {
      setMemoLoading(false);
    }
  };

  const handleCopyMemo = () => {
    if (!activeMemoModal) return;
    navigator.clipboard.writeText(activeMemoModal.text);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2500);
  };

  const handleOpenEdit = (rec: SpeculativeLoss73Record) => {
    setEditingRecord(rec);
    setEditSpeculativePnl(rec.speculative_pnl);
    setEditIntradayTurnover(rec.intraday_equity_turnover);
    setEditFoPnl(rec.fo_derivative_pnl);
    setEditCgPnl(rec.capital_gains_stcg_ltcg);
    setEditFilingDate(rec.itr_filing_date || '');
    setEditDueDate(rec.itr_due_date || '');
    setEditCrossSetoff(rec.attempted_illegal_cross_setoff || 0);
    setEditScheduleCflRef(rec.schedule_cfl_ref || '');
    setEditNotes(rec.notes || '');
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateSpeculative73Record({
        record_id: editingRecord.record_id,
        speculative_pnl: editSpeculativePnl,
        intraday_equity_turnover: editIntradayTurnover,
        fo_derivative_pnl: editFoPnl,
        capital_gains_stcg_ltcg: editCgPnl,
        itr_filing_date: editFilingDate,
        itr_due_date: editDueDate,
        attempted_illegal_cross_setoff: editCrossSetoff,
        schedule_cfl_ref: editScheduleCflRef,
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
      await ingestSpeculative73Records([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest new speculative record.');
    }
  };

  const handleDelete = async (recordId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete speculative record ${recordId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteSpeculative73Record(recordId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  // Filter records
  const filteredRecords = (data?.records || []).filter(r => {
    if (selectedStatus !== 'ALL' && r.loss_status !== selectedStatus) return false;
    if (selectedAy !== 'ALL' && r.assessment_year !== selectedAy) return false;
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE_CARRIED_FORWARD':
        return (
          <span className="spec-badge spec-badge-orange">
            <Clock size={12} /> Active Carried Forward
          </span>
        );
      case 'ILLEGAL_CROSS_SETOFF_DETECTED':
        return (
          <span className="spec-badge spec-badge-danger">
            <AlertTriangle size={12} /> Illegal Cross-Setoff
          </span>
        );
      case 'FORFEITED_BELATED_RETURN':
        return (
          <span className="spec-badge spec-badge-danger">
            <AlertCircle size={12} /> Forfeited u/s 80
          </span>
        );
      case 'EXPIRED_UNABSORBED':
        return (
          <span className="spec-badge spec-badge-warning">
            <Clock size={12} /> Expired u/s 73(2)
          </span>
        );
      case 'FULLY_ABSORBED':
        return (
          <span className="spec-badge spec-badge-success">
            <CheckCircle2 size={12} /> Fully Absorbed
          </span>
        );
      case 'PROFIT_YEAR_ABSORBING':
        return (
          <span className="spec-badge spec-badge-purple">
            <Flame size={12} /> Profit Year
          </span>
        );
      default:
        return <span className="spec-badge spec-badge-orange">{status}</span>;
    }
  };

  return (
    <div className="spec-73-container">
      {/* Header */}
      <div className="spec-73-header">
        <div className="spec-73-title-area">
          <h2>
            <Flame size={24} /> Section 43(5) & 73 Speculative Loss Quarantine
          </h2>
          <p className="spec-73-subtitle">
            Intraday Equity Cash Speculative Loss Quarantine · Strict Intra-Head Isolation vs F&amp;O u/s 73(1) · 
            4-Year Carry-Forward Horizon Monitor u/s 73(2) · Section 80 Timeliness &amp; Clause 32 Audit
          </p>
        </div>

        <div className="spec-73-actions">
          <button
            className="spec-73-btn spec-73-btn-secondary"
            onClick={handleRunAutoAudit}
            disabled={auditing || loading}
            title="Re-run automated speculative audit across assessment years"
          >
            <RefreshCw size={14} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>

          <button
            className="spec-73-btn spec-73-btn-primary"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} /> Ingest Speculative Year
          </button>

          <a
            href={getSpeculative73CsvUrl(pan)}
            className="spec-73-btn spec-73-btn-accent"
            download
          >
            <Download size={14} /> Export CSV
          </a>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="spec-73-alert-banner spec-73-alert-warning">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {auditMessage && (
        <div className="spec-73-alert-banner spec-73-alert-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      {data?.metrics && (
        <div className="spec-73-kpi-grid">
          <div className="spec-73-kpi-card">
            <span className="spec-73-kpi-title">Intraday Cash Turnover</span>
            <span className="spec-73-kpi-val">{formatCurrency(data.metrics.total_intraday_turnover)}</span>
            <span className="spec-73-kpi-sub">{data.metrics.total_monitored_records} assessment years audited</span>
          </div>

          <div className="spec-73-kpi-card">
            <span className="spec-73-kpi-title">Speculative Losses Incurred</span>
            <span className="spec-73-kpi-val">{formatCurrency(data.metrics.total_speculative_loss_incurred)}</span>
            <span className="spec-73-kpi-sub">Strictly Quarantined u/s 73(1)</span>
          </div>

          <div className="spec-73-kpi-card">
            <span className="spec-73-kpi-title">Active Carried Forward</span>
            <span className="spec-73-kpi-val" style={{ color: '#fb923c' }}>
              {formatCurrency(data.metrics.total_active_carried_forward)}
            </span>
            <span className="spec-73-kpi-sub">Within 4-Year Limit u/s 73(2)</span>
          </div>

          <div className="spec-73-kpi-card">
            <span className="spec-73-kpi-title">Absorbed by Profit</span>
            <span className="spec-73-kpi-val" style={{ color: '#34d399' }}>
              {formatCurrency(data.metrics.total_absorbed_by_profit)}
            </span>
            <span className="spec-73-kpi-sub">Offset Against Speculative Income</span>
          </div>

          <div className={`spec-73-kpi-card ${data.metrics.illegal_cross_setoff_amount > 0 ? 'spec-73-kpi-warn' : ''}`}>
            <span className="spec-73-kpi-title">Illegal Cross-Setoffs</span>
            <span className="spec-73-kpi-val">{formatCurrency(data.metrics.illegal_cross_setoff_amount)}</span>
            <span className="spec-73-kpi-sub">
              {data.metrics.illegal_cross_setoff_amount > 0 ? 'Improper F&O / Cap Gain Offsets' : 'Zero Illegal Offsets'}
            </span>
          </div>

          <div className={`spec-73-kpi-card ${data.metrics.total_forfeited_belated_sec80 > 0 ? 'spec-73-kpi-caution' : ''}`}>
            <span className="spec-73-kpi-title">Sec 80 Belated Forfeiture</span>
            <span className="spec-73-kpi-val">{formatCurrency(data.metrics.total_forfeited_belated_sec80)}</span>
            <span className="spec-73-kpi-sub">Disallowed Due to Sec 139(4) Filing</span>
          </div>
        </div>
      )}

      {/* 4-Year Aging Matrix Visualization */}
      {data?.aging_matrix && data.aging_matrix.length > 0 && (
        <div className="spec-73-aging-section">
          <div className="spec-73-aging-title">
            <Clock size={16} /> Section 73(2) 4-Year Carry-Forward Expiry Horizon
          </div>
          <div className="spec-73-aging-grid">
            {data.aging_matrix.map((item: SpeculativeAgingMatrixItem) => {
              const elapsedBlocks = Math.min(4, item.years_elapsed);
              const isExpired = item.years_elapsed >= 4 || item.status === 'EXPIRED_UNABSORBED';
              const isForfeited = !item.sec80_compliant || item.status === 'FORFEITED_BELATED_RETURN';

              return (
                <div key={item.record_id} className="spec-73-aging-card">
                  <div className="spec-73-aging-card-header">
                    <span>AY {item.assessment_year}</span>
                    <span>{formatCurrency(item.closing_loss > 0 ? item.closing_loss : item.initial_loss)}</span>
                  </div>

                  {/* 4-block track representing the 4 statutory carry-forward years */}
                  <div className="spec-73-timeline-track">
                    {[1, 2, 3, 4].map((yr) => {
                      const isElapsed = yr <= elapsedBlocks;
                      return (
                        <div
                          key={yr}
                          className={`spec-73-timeline-block ${isElapsed ? (isExpired ? 'expired' : 'elapsed') : ''}`}
                          title={`Year ${yr} of 4`}
                        />
                      );
                    })}
                  </div>

                  <div className="spec-73-aging-card-meta">
                    <span>
                      {isForfeited
                        ? 'Forfeited u/s 80'
                        : isExpired
                        ? 'Expired'
                        : `${item.years_remaining} yr${item.years_remaining === 1 ? '' : 's'} remaining`}
                    </span>
                    <span>Expires AY: {item.expiry_ay}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="spec-73-filter-bar">
        <select
          className="spec-73-filter-select"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <select
          className="spec-73-filter-select"
          value={selectedAy}
          onChange={(e) => setSelectedAy(e.target.value)}
        >
          <option value="ALL">All Assessment Years</option>
          <option value="2025-26">AY 2025-26 (FY 2024-25)</option>
          <option value="2024-25">AY 2024-25 (FY 2023-24)</option>
          <option value="2023-24">AY 2023-24 (FY 2022-23)</option>
          <option value="2022-23">AY 2022-23 (FY 2021-22)</option>
        </select>
      </div>

      {/* Table */}
      <div className="spec-73-table-wrapper">
        <table className="spec-73-table">
          <thead>
            <tr>
              <th>Record &amp; AY</th>
              <th>Broker &amp; Turnover</th>
              <th>Speculative P&amp;L</th>
              <th>F&amp;O Derivative P&amp;L</th>
              <th>Capital Gains P&amp;L</th>
              <th>Filing Date &amp; Section</th>
              <th>Years Remaining</th>
              <th>Closing Loss</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: '30px' }}>
                  Loading Section 43(5) &amp; Section 73 speculative loss records...
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: '30px' }}>
                  No speculative records matching current filters.
                </td>
              </tr>
            ) : (
              filteredRecords.map((r) => (
                <tr key={r.record_id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.record_id}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      AY {r.assessment_year} (FY {r.financial_year})
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.broker}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      TO: {formatCurrency(r.intraday_equity_turnover)}
                    </div>
                  </td>
                  <td>
                    <div
                      style={{
                        fontWeight: 700,
                        color: r.speculative_pnl < 0 ? '#f87171' : '#34d399'
                      }}
                    >
                      {formatCurrency(r.speculative_pnl)}
                    </div>
                    {r.attempted_illegal_cross_setoff > 0 && (
                      <span style={{ fontSize: '0.7rem', color: '#f87171' }}>
                        Illegal Offset: {formatCurrency(r.attempted_illegal_cross_setoff)}
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{ color: '#38bdf8' }}>{formatCurrency(r.fo_derivative_pnl)}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Non-Speculative</div>
                  </td>
                  <td>
                    <div>{formatCurrency(r.capital_gains_stcg_ltcg)}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Sec 111A/112A</div>
                  </td>
                  <td>
                    <div>{r.itr_filing_date || 'Pending'}</div>
                    <div style={{ fontSize: '0.75rem' }}>
                      {r.section_80_compliant ? (
                        <span style={{ color: '#34d399' }}>u/s {r.filed_under_section} (On-time)</span>
                      ) : (
                        <span style={{ color: '#f87171' }}>u/s {r.filed_under_section} (Belated)</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {r.speculative_pnl < 0 ? (
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {r.years_remaining_until_expiry} / 4 yrs
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                          Exp: AY {r.expiry_assessment_year}
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: '#64748b' }}>N/A (Profit)</span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: r.closing_unabsorbed_loss > 0 ? '#fb923c' : '#64748b' }}>
                      {formatCurrency(r.closing_unabsorbed_loss)}
                    </div>
                    {r.set_off_current_year > 0 && (
                      <div style={{ fontSize: '0.7rem', color: '#34d399' }}>
                        Absorbed: {formatCurrency(r.set_off_current_year)}
                      </div>
                    )}
                  </td>
                  <td>{getStatusBadge(r.loss_status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="spec-73-btn spec-73-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenMemorandum(r.record_id)}
                        disabled={memoLoading}
                        title="Generate CA Clause 32 & Schedule CFL Memorandum"
                      >
                        <FileText size={12} /> {memoLoading ? '...' : 'Memo'}
                      </button>
                      <button
                        className="spec-73-btn spec-73-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenEdit(r)}
                        title="Edit record details"
                      >
                        <Edit2 size={12} />
                      </button>
                      <button
                        className="spec-73-btn spec-73-btn-secondary"
                        style={{ padding: '4px 8px', color: '#f87171' }}
                        onClick={() => handleDelete(r.record_id)}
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

      {/* Memorandum Modal */}
      {activeMemoModal && (
        <div className="spec-modal-overlay">
          <div className="spec-modal-content">
            <div className="spec-modal-header">
              <h3>
                <FileText size={18} /> CA Form 3CD Clause 32 &amp; Schedule CFL Memorandum
              </h3>
              <button
                className="spec-modal-close-btn"
                onClick={() => setActiveMemoModal(null)}
              >
                ✕
              </button>
            </div>
            <div className="spec-modal-body">
              <pre className="spec-memo-pre">{activeMemoModal.text}</pre>
            </div>
            <div className="spec-modal-footer">
              <button
                className="spec-73-btn spec-73-btn-primary"
                onClick={handleCopyMemo}
              >
                {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                {copiedMemo ? 'Copied to Clipboard!' : 'Copy Memorandum'}
              </button>
              <button
                className="spec-73-btn spec-73-btn-secondary"
                onClick={() => setActiveMemoModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRecord && (
        <div className="spec-modal-overlay">
          <div className="spec-modal-content">
            <div className="spec-modal-header">
              <h3>
                <Edit2 size={18} /> Edit Speculative Trading Credentials
              </h3>
              <button
                className="spec-modal-close-btn"
                onClick={() => setEditingRecord(null)}
              >
                ✕
              </button>
            </div>
            <div className="spec-modal-body">
              <div className="spec-form-grid">
                <div className="spec-form-group">
                  <label>Speculative Intraday P&amp;L (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="spec-form-input"
                    value={editSpeculativePnl}
                    onChange={(e) => setEditSpeculativePnl(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>Intraday Equity Turnover (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="spec-form-input"
                    value={editIntradayTurnover}
                    onChange={(e) => setEditIntradayTurnover(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>F&amp;O Derivative P&amp;L (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="spec-form-input"
                    value={editFoPnl}
                    onChange={(e) => setEditFoPnl(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>Capital Gains P&amp;L (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="spec-form-input"
                    value={editCgPnl}
                    onChange={(e) => setEditCgPnl(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>ITR Filing Date</label>
                  <input
                    type="date"
                    className="spec-form-input"
                    value={editFilingDate}
                    onChange={(e) => setEditFilingDate(e.target.value)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>ITR Statutory Due Date</label>
                  <input
                    type="date"
                    className="spec-form-input"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>Attempted Illegal Cross-Setoff (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="spec-form-input"
                    value={editCrossSetoff}
                    onChange={(e) => setEditCrossSetoff(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="spec-form-group">
                  <label>Schedule CFL Reference</label>
                  <input
                    type="text"
                    className="spec-form-input"
                    value={editScheduleCflRef}
                    onChange={(e) => setEditScheduleCflRef(e.target.value)}
                  />
                </div>
                <div className="spec-form-group full-width">
                  <label>Audit &amp; Quarantine Notes</label>
                  <textarea
                    rows={3}
                    className="spec-form-textarea"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="spec-modal-footer">
              <button
                className="spec-73-btn spec-73-btn-primary"
                onClick={handleSaveEdit}
              >
                Save &amp; Recalculate
              </button>
              <button
                className="spec-73-btn spec-73-btn-secondary"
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
        <div className="spec-modal-overlay">
          <div className="spec-modal-content">
            <div className="spec-modal-header">
              <h3>
                <PlusCircle size={18} /> Ingest Speculative Trading Position
              </h3>
              <button
                className="spec-modal-close-btn"
                onClick={() => setShowIngestModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit}>
              <div className="spec-modal-body">
                <div className="spec-form-grid">
                  <div className="spec-form-group">
                    <label>Assessment Year</label>
                    <select
                      className="spec-form-select"
                      value={newRecord.assessment_year}
                      onChange={(e) => setNewRecord({ ...newRecord, assessment_year: e.target.value })}
                    >
                      <option value="2025-26">AY 2025-26 (FY 2024-25)</option>
                      <option value="2024-25">AY 2024-25 (FY 2023-24)</option>
                      <option value="2023-24">AY 2023-24 (FY 2022-23)</option>
                      <option value="2022-23">AY 2022-23 (FY 2021-22)</option>
                    </select>
                  </div>
                  <div className="spec-form-group">
                    <label>Broker</label>
                    <input
                      type="text"
                      className="spec-form-input"
                      value={newRecord.broker}
                      onChange={(e) => setNewRecord({ ...newRecord, broker: e.target.value })}
                      required
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>Speculative Intraday P&amp;L (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="spec-form-input"
                      value={newRecord.speculative_pnl}
                      onChange={(e) => setNewRecord({ ...newRecord, speculative_pnl: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>Intraday Equity Turnover (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="spec-form-input"
                      value={newRecord.intraday_equity_turnover}
                      onChange={(e) => setNewRecord({ ...newRecord, intraday_equity_turnover: parseFloat(e.target.value) || 0 })}
                      required
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>F&amp;O Derivative P&amp;L (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="spec-form-input"
                      value={newRecord.fo_derivative_pnl}
                      onChange={(e) => setNewRecord({ ...newRecord, fo_derivative_pnl: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>Capital Gains P&amp;L (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="spec-form-input"
                      value={newRecord.capital_gains_stcg_ltcg}
                      onChange={(e) => setNewRecord({ ...newRecord, capital_gains_stcg_ltcg: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>ITR Filing Date</label>
                    <input
                      type="date"
                      className="spec-form-input"
                      value={newRecord.itr_filing_date}
                      onChange={(e) => setNewRecord({ ...newRecord, itr_filing_date: e.target.value })}
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>ITR Due Date</label>
                    <input
                      type="date"
                      className="spec-form-input"
                      value={newRecord.itr_due_date}
                      onChange={(e) => setNewRecord({ ...newRecord, itr_due_date: e.target.value })}
                    />
                  </div>
                  <div className="spec-form-group">
                    <label>Filing Section</label>
                    <select
                      className="spec-form-select"
                      value={newRecord.filed_under_section}
                      onChange={(e) => setNewRecord({ ...newRecord, filed_under_section: e.target.value })}
                    >
                      <option value="139(1)">Section 139(1) (On-Time Filer)</option>
                      <option value="139(4)">Section 139(4) (Belated Return)</option>
                    </select>
                  </div>
                  <div className="spec-form-group">
                    <label>Attempted Illegal Cross-Setoff (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="spec-form-input"
                      value={newRecord.attempted_illegal_cross_setoff}
                      onChange={(e) => setNewRecord({ ...newRecord, attempted_illegal_cross_setoff: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="spec-form-group full-width">
                    <label>Notes &amp; Audit Trail</label>
                    <textarea
                      rows={2}
                      className="spec-form-textarea"
                      value={newRecord.notes}
                      onChange={(e) => setNewRecord({ ...newRecord, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="spec-modal-footer">
                <button type="submit" className="spec-73-btn spec-73-btn-primary">
                  Save &amp; Ingest
                </button>
                <button
                  type="button"
                  className="spec-73-btn spec-73-btn-secondary"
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
export default SpeculativeLoss73SieveView;
