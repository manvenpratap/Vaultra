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
  Layers,
  Clock,
  AlertCircle
} from 'lucide-react';
import {
  CapitalLoss74Record,
  CapitalLoss74Response,
  CapitalLossAgingItem,
  fetchCapitalLoss74Records,
  runCapitalLoss74AutoAudit,
  fetchCapitalLoss74Memorandum,
  updateCapitalLoss74Record,
  ingestCapitalLoss74Records,
  deleteCapitalLoss74Record,
  getCapitalLoss74CsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './CapitalLoss74SieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface CapitalLoss74SieveViewProps {
  pan?: string;
}

const LOSS_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Capital Loss Types' },
  { value: 'STCL_111A', label: 'Short-Term Capital Loss (STCL u/s 111A)' },
  { value: 'LTCL_112A', label: 'Long-Term Capital Loss (LTCL u/s 112A)' },
  { value: 'LTCL_112', label: 'Long-Term Capital Loss (LTCL u/s 112 unlisted/other)' },
  { value: 'LTCG_ABSORPTION_YEAR', label: 'Capital Gain Absorption Year' }
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Loss Statuses' },
  { value: 'ACTIVE_CARRIED_FORWARD', label: 'Active Carried Forward (Within 8 Years)' },
  { value: 'ILLEGAL_LTCL_VS_STCG_SETOFF', label: 'Illegal LTCL vs STCG Setoff u/s 70(3)' },
  { value: 'ILLEGAL_INTER_HEAD_SETOFF', label: 'Illegal Inter-Head Setoff u/s 71(3)' },
  { value: 'FORFEITED_BELATED_RETURN', label: 'Forfeited u/s 80 (Belated Return u/s 139(4))' },
  { value: 'EXPIRED_UNABSORBED', label: 'Expired (Breached 8-Year Limit u/s 74)' },
  { value: 'FULLY_ABSORBED', label: 'Fully Absorbed by Capital Gains' },
  { value: 'PROFIT_YEAR_ABSORBING', label: 'Capital Gain Absorption Year' }
];

export const CapitalLoss74SieveView: React.FC<CapitalLoss74SieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<CapitalLoss74Response | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedLossType, setSelectedLossType] = useState<string>('ALL');
  const [selectedAy, setSelectedAy] = useState<string>('ALL');

  // Memorandum Modal
  const [activeMemoModal, setActiveMemoModal] = useState<{ recordId: string; text: string } | null>(null);
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<CapitalLoss74Record | null>(null);
  const [editStcl, setEditStcl] = useState<number>(0);
  const [editLtcl, setEditLtcl] = useState<number>(0);
  const [editStcg111a, setEditStcg111a] = useState<number>(0);
  const [editLtcg112a, setEditLtcg112a] = useState<number>(0);
  const [editFilingDate, setEditFilingDate] = useState<string>('');
  const [editDueDate, setEditDueDate] = useState<string>('');
  const [editIllegalStcgOffset, setEditIllegalStcgOffset] = useState<number>(0);
  const [editIllegalBizOffset, setEditIllegalBizOffset] = useState<number>(0);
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
    loss_type: 'LTCL_112A',
    description: 'Long-term loss on delivery equity rebalance',
    stcg_111a_amount: 150000.0,
    stcg_slab_amount: 0.0,
    ltcg_112a_amount: 0.0,
    ltcg_112_amount: 0.0,
    stcl_incurred: 0.0,
    ltcl_incurred: 250000.0,
    fo_business_income: 1100000.0,
    itr_filing_date: new Date().toISOString().split('T')[0],
    itr_due_date: '2025-07-31',
    filed_under_section: '139(1)',
    attempted_illegal_stcg_setoff: 0.0,
    attempted_illegal_business_setoff: 0.0,
    schedule_cfl_ref: 'ITR2-CFL-AY2526-LTCL',
    notes: 'Long-term capital loss position for audit.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCapitalLoss74Records({ pan });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load Section 70, 71 & 74 capital loss records.');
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
      const res = await runCapitalLoss74AutoAudit(pan);
      setAuditMessage(
        `Audit completed. Monitored ${res.metrics?.total_monitored_records || 0} assessment years. Total active carried forward: ${formatCurrency(res.metrics?.total_active_carried_forward || 0)}.`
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
      const res = await fetchCapitalLoss74Memorandum(recordId);
      setActiveMemoModal({ recordId, text: res.memorandum_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate Capital Loss Memorandum.');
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

  const handleOpenEdit = (rec: CapitalLoss74Record) => {
    setEditingRecord(rec);
    setEditStcl(rec.stcl_incurred);
    setEditLtcl(rec.ltcl_incurred);
    setEditStcg111a(rec.stcg_111a_amount);
    setEditLtcg112a(rec.ltcg_112a_amount);
    setEditFilingDate(rec.itr_filing_date || '');
    setEditDueDate(rec.itr_due_date || '');
    setEditIllegalStcgOffset(rec.attempted_illegal_stcg_setoff || 0);
    setEditIllegalBizOffset(rec.attempted_illegal_business_setoff || 0);
    setEditScheduleCflRef(rec.schedule_cfl_ref || '');
    setEditNotes(rec.notes || '');
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateCapitalLoss74Record({
        record_id: editingRecord.record_id,
        stcl_incurred: editStcl,
        ltcl_incurred: editLtcl,
        stcg_111a_amount: editStcg111a,
        ltcg_112a_amount: editLtcg112a,
        itr_filing_date: editFilingDate,
        itr_due_date: editDueDate,
        attempted_illegal_stcg_setoff: editIllegalStcgOffset,
        attempted_illegal_business_setoff: editIllegalBizOffset,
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
      await ingestCapitalLoss74Records([newRecord]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest new capital loss position.');
    }
  };

  const handleDelete = async (recordId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete capital loss record ${recordId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteCapitalLoss74Record(recordId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete record.');
    }
  };

  // Filter records
  const filteredRecords = (data?.records || []).filter(r => {
    if (selectedStatus !== 'ALL' && r.loss_status !== selectedStatus) return false;
    if (selectedLossType !== 'ALL' && r.loss_type !== selectedLossType) return false;
    if (selectedAy !== 'ALL' && r.assessment_year !== selectedAy) return false;
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE_CARRIED_FORWARD':
        return (
          <span className="cap-badge cap-badge-purple">
            <Clock size={12} /> Active Carried Forward
          </span>
        );
      case 'ILLEGAL_LTCL_VS_STCG_SETOFF':
        return (
          <span className="cap-badge cap-badge-danger">
            <AlertTriangle size={12} /> Illegal LTCL vs STCG
          </span>
        );
      case 'ILLEGAL_INTER_HEAD_SETOFF':
        return (
          <span className="cap-badge cap-badge-danger">
            <AlertTriangle size={12} /> Illegal Inter-Head Setoff
          </span>
        );
      case 'FORFEITED_BELATED_RETURN':
        return (
          <span className="cap-badge cap-badge-danger">
            <AlertCircle size={12} /> Forfeited u/s 80
          </span>
        );
      case 'EXPIRED_UNABSORBED':
        return (
          <span className="cap-badge cap-badge-warning">
            <Clock size={12} /> Expired u/s 74
          </span>
        );
      case 'FULLY_ABSORBED':
        return (
          <span className="cap-badge cap-badge-success">
            <CheckCircle2 size={12} /> Fully Absorbed
          </span>
        );
      case 'PROFIT_YEAR_ABSORBING':
        return (
          <span className="cap-badge cap-badge-blue">
            <Layers size={12} /> Gain Absorption Year
          </span>
        );
      default:
        return <span className="cap-badge cap-badge-purple">{status}</span>;
    }
  };

  return (
    <div className="cap-loss-container">
      {/* Header */}
      <div className="cap-loss-header">
        <div className="cap-loss-title-area">
          <h2>
            <Layers size={24} /> Section 70, 71 &amp; 74 Capital Loss Quarantine
          </h2>
          <p className="cap-loss-subtitle">
            Short-Term &amp; Long-Term Capital Loss Quarantine · Mandatory Section 70(3) LTCL vs STCG Prohibition · 
            8-Year Carry-Forward Horizon Monitor u/s 74 · Section 80 Timeliness &amp; Schedule CFL Audit
          </p>
        </div>

        <div className="cap-loss-actions">
          <button
            className="cap-loss-btn cap-loss-btn-secondary"
            onClick={handleRunAutoAudit}
            disabled={auditing || loading}
            title="Re-run automated capital loss audit across assessment years"
          >
            <RefreshCw size={14} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>

          <button
            className="cap-loss-btn cap-loss-btn-primary"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={14} /> Ingest Capital Loss Year
          </button>

          <a
            href={getCapitalLoss74CsvUrl(pan)}
            className="cap-loss-btn cap-loss-btn-accent"
            download
          >
            <Download size={14} /> Export CSV
          </a>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="cap-loss-alert-banner cap-loss-alert-warning">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {auditMessage && (
        <div className="cap-loss-alert-banner cap-loss-alert-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      {data?.metrics && (
        <div className="cap-loss-kpi-grid">
          <div className="cap-loss-kpi-card">
            <span className="cap-loss-kpi-title">Total STCL Incurred</span>
            <span className="cap-loss-kpi-val">{formatCurrency(data.metrics.total_stcl_incurred)}</span>
            <span className="cap-loss-kpi-sub">Offsettable vs STCG &amp; LTCG u/s 70(2)</span>
          </div>

          <div className="cap-loss-kpi-card">
            <span className="cap-loss-kpi-title">Total LTCL Incurred</span>
            <span className="cap-loss-kpi-val">{formatCurrency(data.metrics.total_ltcl_incurred)}</span>
            <span className="cap-loss-kpi-sub">Quarantined vs LTCG only u/s 70(3)</span>
          </div>

          <div className="cap-loss-kpi-card">
            <span className="cap-loss-kpi-title">Active Carried Forward</span>
            <span className="cap-loss-kpi-val" style={{ color: '#a855f7' }}>
              {formatCurrency(data.metrics.total_active_carried_forward)}
            </span>
            <span className="cap-loss-kpi-sub">
              STCL: {formatCurrency(data.metrics.total_active_stcl_cf)} · LTCL: {formatCurrency(data.metrics.total_active_ltcl_cf)}
            </span>
          </div>

          <div className="cap-loss-kpi-card">
            <span className="cap-loss-kpi-title">Absorbed by Capital Gains</span>
            <span className="cap-loss-kpi-val" style={{ color: '#34d399' }}>
              {formatCurrency(data.metrics.total_absorbed_current_year)}
            </span>
            <span className="cap-loss-kpi-sub">Matched u/s 70 &amp; 74</span>
          </div>

          <div className={`cap-loss-kpi-card ${data.metrics.total_illegal_ltcl_vs_stcg > 0 ? 'cap-loss-kpi-warn' : ''}`}>
            <span className="cap-loss-kpi-title">Illegal LTCL vs STCG Offsets</span>
            <span className="cap-loss-kpi-val">{formatCurrency(data.metrics.total_illegal_ltcl_vs_stcg)}</span>
            <span className="cap-loss-kpi-sub">
              {data.metrics.total_illegal_ltcl_vs_stcg > 0 ? 'Prohibited by Sec 70(3)' : 'Zero Illegal Offsets'}
            </span>
          </div>

          <div className={`cap-loss-kpi-card ${data.metrics.total_forfeited_belated_sec80 > 0 ? 'cap-loss-kpi-caution' : ''}`}>
            <span className="cap-loss-kpi-title">Sec 80 Belated Forfeiture</span>
            <span className="cap-loss-kpi-val">{formatCurrency(data.metrics.total_forfeited_belated_sec80)}</span>
            <span className="cap-loss-kpi-sub">Disallowed Due to Sec 139(4) Filing</span>
          </div>
        </div>
      )}

      {/* 8-Year Aging Matrix Visualization */}
      {data?.aging_matrix && data.aging_matrix.length > 0 && (
        <div className="cap-loss-aging-section">
          <div className="cap-loss-aging-title">
            <Clock size={16} /> Section 74 8-Year Carry-Forward Expiry Horizon
          </div>
          <div className="cap-loss-aging-grid">
            {data.aging_matrix.map((item: CapitalLossAgingItem) => {
              const elapsedBlocks = Math.min(8, item.years_elapsed);
              const isExpired = item.years_elapsed >= 8 || item.status === 'EXPIRED_UNABSORBED';
              const isForfeited = !item.sec80_compliant || item.status === 'FORFEITED_BELATED_RETURN';

              return (
                <div key={item.record_id} className="cap-loss-aging-card">
                  <div className="cap-loss-aging-card-header">
                    <span>AY {item.assessment_year} · {item.loss_type}</span>
                    <span>{formatCurrency(item.closing_loss > 0 ? item.closing_loss : item.initial_loss)}</span>
                  </div>

                  {/* 8-block track representing the 8 statutory carry-forward years */}
                  <div className="cap-loss-timeline-track">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((yr) => {
                      const isElapsed = yr <= elapsedBlocks;
                      return (
                        <div
                          key={yr}
                          className={`cap-loss-timeline-block ${isElapsed ? (isExpired ? 'expired' : 'elapsed') : ''}`}
                          title={`Year ${yr} of 8`}
                        />
                      );
                    })}
                  </div>

                  <div className="cap-loss-aging-card-meta">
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
      <div className="cap-loss-filter-bar">
        <select
          className="cap-loss-filter-select"
          value={selectedLossType}
          onChange={(e) => setSelectedLossType(e.target.value)}
        >
          {LOSS_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <select
          className="cap-loss-filter-select"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <select
          className="cap-loss-filter-select"
          value={selectedAy}
          onChange={(e) => setSelectedAy(e.target.value)}
        >
          <option value="ALL">All Assessment Years</option>
          <option value="2025-26">AY 2025-26 (FY 2024-25)</option>
          <option value="2024-25">AY 2024-25 (FY 2023-24)</option>
          <option value="2023-24">AY 2023-24 (FY 2022-23)</option>
          <option value="2022-23">AY 2022-23 (FY 2021-22)</option>
          <option value="2021-22">AY 2021-22 (FY 2020-21)</option>
        </select>
      </div>

      {/* Table */}
      <div className="cap-loss-table-wrapper">
        <table className="cap-loss-table">
          <thead>
            <tr>
              <th>Record &amp; AY</th>
              <th>Loss Classification</th>
              <th>STCL Incurred</th>
              <th>LTCL Incurred</th>
              <th>Current STCG</th>
              <th>Current LTCG</th>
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
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px' }}>
                  Loading Section 70, 71 &amp; 74 capital loss records...
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px' }}>
                  No capital loss records matching current filters.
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
                    <div style={{ fontWeight: 600 }}>{r.loss_type}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{r.broker}</div>
                  </td>
                  <td>
                    {r.stcl_incurred > 0 ? (
                      <div style={{ fontWeight: 700, color: '#f87171' }}>
                        {formatCurrency(r.stcl_incurred)}
                      </div>
                    ) : (
                      <span style={{ color: '#64748b' }}>₹0.00</span>
                    )}
                  </td>
                  <td>
                    {r.ltcl_incurred > 0 ? (
                      <div style={{ fontWeight: 700, color: '#f87171' }}>
                        {formatCurrency(r.ltcl_incurred)}
                      </div>
                    ) : (
                      <span style={{ color: '#64748b' }}>₹0.00</span>
                    )}
                    {r.attempted_illegal_stcg_setoff > 0 && (
                      <span style={{ fontSize: '0.7rem', color: '#f87171' }}>
                        Illegal STCG Offset: {formatCurrency(r.attempted_illegal_stcg_setoff)}
                      </span>
                    )}
                  </td>
                  <td>
                    <div>{formatCurrency(r.stcg_111a_amount + r.stcg_slab_amount)}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Sec 111A / Slab</div>
                  </td>
                  <td>
                    <div>{formatCurrency(r.ltcg_112a_amount + r.ltcg_112_amount)}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Sec 112A / 112</div>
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
                    {r.stcl_incurred > 0 || r.ltcl_incurred > 0 ? (
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {r.years_remaining_until_expiry} / 8 yrs
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                          Exp: AY {r.expiry_assessment_year}
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: '#64748b' }}>N/A (Gain)</span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: r.closing_unabsorbed_loss > 0 ? '#a855f7' : '#64748b' }}>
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
                        className="cap-loss-btn cap-loss-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenMemorandum(r.record_id)}
                        disabled={memoLoading}
                        title="Generate CA Capital Loss Memorandum"
                      >
                        <FileText size={12} /> {memoLoading ? '...' : 'Memo'}
                      </button>
                      <button
                        className="cap-loss-btn cap-loss-btn-secondary"
                        style={{ padding: '4px 8px' }}
                        onClick={() => handleOpenEdit(r)}
                        title="Edit record details"
                      >
                        <Edit2 size={12} />
                      </button>
                      <button
                        className="cap-loss-btn cap-loss-btn-secondary"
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
        <div className="cap-modal-overlay">
          <div className="cap-modal-content">
            <div className="cap-modal-header">
              <h3>
                <FileText size={18} /> CA Section 70/71/74 Capital Loss Reconciliation Memorandum
              </h3>
              <button
                className="cap-modal-close-btn"
                onClick={() => setActiveMemoModal(null)}
              >
                ✕
              </button>
            </div>
            <div className="cap-modal-body">
              <pre className="cap-memo-pre">{activeMemoModal.text}</pre>
            </div>
            <div className="cap-modal-footer">
              <button
                className="cap-loss-btn cap-loss-btn-primary"
                onClick={handleCopyMemo}
              >
                {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                {copiedMemo ? 'Copied to Clipboard!' : 'Copy Memorandum'}
              </button>
              <button
                className="cap-loss-btn cap-loss-btn-secondary"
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
        <div className="cap-modal-overlay">
          <div className="cap-modal-content">
            <div className="cap-modal-header">
              <h3>
                <Edit2 size={18} /> Edit Capital Loss &amp; Gains Credentials
              </h3>
              <button
                className="cap-modal-close-btn"
                onClick={() => setEditingRecord(null)}
              >
                ✕
              </button>
            </div>
            <div className="cap-modal-body">
              <div className="cap-form-grid">
                <div className="cap-form-group">
                  <label>STCL Incurred (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editStcl}
                    onChange={(e) => setEditStcl(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>LTCL Incurred (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editLtcl}
                    onChange={(e) => setEditLtcl(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>Current Year STCG (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editStcg111a}
                    onChange={(e) => setEditStcg111a(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>Current Year LTCG (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editLtcg112a}
                    onChange={(e) => setEditLtcg112a(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>ITR Filing Date</label>
                  <input
                    type="date"
                    className="cap-form-input"
                    value={editFilingDate}
                    onChange={(e) => setEditFilingDate(e.target.value)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>ITR Statutory Due Date</label>
                  <input
                    type="date"
                    className="cap-form-input"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>Attempted Illegal LTCL vs STCG (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editIllegalStcgOffset}
                    onChange={(e) => setEditIllegalStcgOffset(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>Attempted Illegal Inter-Head (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cap-form-input"
                    value={editIllegalBizOffset}
                    onChange={(e) => setEditIllegalBizOffset(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="cap-form-group">
                  <label>Schedule CFL Reference</label>
                  <input
                    type="text"
                    className="cap-form-input"
                    value={editScheduleCflRef}
                    onChange={(e) => setEditScheduleCflRef(e.target.value)}
                  />
                </div>
                <div className="cap-form-group full-width">
                  <label>Audit &amp; Quarantine Notes</label>
                  <textarea
                    rows={3}
                    className="cap-form-textarea"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="cap-modal-footer">
              <button
                className="cap-loss-btn cap-loss-btn-primary"
                onClick={handleSaveEdit}
              >
                Save &amp; Recalculate
              </button>
              <button
                className="cap-loss-btn cap-loss-btn-secondary"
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
        <div className="cap-modal-overlay">
          <div className="cap-modal-content">
            <div className="cap-modal-header">
              <h3>
                <PlusCircle size={18} /> Ingest Capital Loss / Gain Year
              </h3>
              <button
                className="cap-modal-close-btn"
                onClick={() => setShowIngestModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit}>
              <div className="cap-modal-body">
                <div className="cap-form-grid">
                  <div className="cap-form-group">
                    <label>Assessment Year</label>
                    <select
                      className="cap-form-select"
                      value={newRecord.assessment_year}
                      onChange={(e) => setNewRecord({ ...newRecord, assessment_year: e.target.value })}
                    >
                      <option value="2025-26">AY 2025-26 (FY 2024-25)</option>
                      <option value="2024-25">AY 2024-25 (FY 2023-24)</option>
                      <option value="2023-24">AY 2023-24 (FY 2022-23)</option>
                      <option value="2022-23">AY 2022-23 (FY 2021-22)</option>
                      <option value="2021-22">AY 2021-22 (FY 2020-21)</option>
                    </select>
                  </div>
                  <div className="cap-form-group">
                    <label>Broker Execution</label>
                    <input
                      type="text"
                      className="cap-form-input"
                      value={newRecord.broker}
                      onChange={(e) => setNewRecord({ ...newRecord, broker: e.target.value })}
                      required
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>Loss Classification</label>
                    <select
                      className="cap-form-select"
                      value={newRecord.loss_type}
                      onChange={(e) => setNewRecord({ ...newRecord, loss_type: e.target.value })}
                    >
                      <option value="LTCL_112A">Long-Term Capital Loss (LTCL u/s 112A)</option>
                      <option value="STCL_111A">Short-Term Capital Loss (STCL u/s 111A)</option>
                      <option value="LTCL_112">Long-Term Capital Loss (LTCL u/s 112)</option>
                      <option value="LTCG_ABSORPTION_YEAR">Capital Gain Absorption Year</option>
                    </select>
                  </div>
                  <div className="cap-form-group">
                    <label>STCL Incurred (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cap-form-input"
                      value={newRecord.stcl_incurred}
                      onChange={(e) => setNewRecord({ ...newRecord, stcl_incurred: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>LTCL Incurred (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cap-form-input"
                      value={newRecord.ltcl_incurred}
                      onChange={(e) => setNewRecord({ ...newRecord, ltcl_incurred: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>Current Year STCG (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cap-form-input"
                      value={newRecord.stcg_111a_amount}
                      onChange={(e) => setNewRecord({ ...newRecord, stcg_111a_amount: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>Current Year LTCG (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="cap-form-input"
                      value={newRecord.ltcg_112a_amount}
                      onChange={(e) => setNewRecord({ ...newRecord, ltcg_112a_amount: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>ITR Filing Date</label>
                    <input
                      type="date"
                      className="cap-form-input"
                      value={newRecord.itr_filing_date}
                      onChange={(e) => setNewRecord({ ...newRecord, itr_filing_date: e.target.value })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>ITR Statutory Due Date</label>
                    <input
                      type="date"
                      className="cap-form-input"
                      value={newRecord.itr_due_date}
                      onChange={(e) => setNewRecord({ ...newRecord, itr_due_date: e.target.value })}
                    />
                  </div>
                  <div className="cap-form-group">
                    <label>Filing Section</label>
                    <select
                      className="cap-form-select"
                      value={newRecord.filed_under_section}
                      onChange={(e) => setNewRecord({ ...newRecord, filed_under_section: e.target.value })}
                    >
                      <option value="139(1)">Section 139(1) (On-Time Filer)</option>
                      <option value="139(4)">Section 139(4) (Belated Return)</option>
                    </select>
                  </div>
                  <div className="cap-form-group full-width">
                    <label>Description &amp; Scrips</label>
                    <input
                      type="text"
                      className="cap-form-input"
                      value={newRecord.description}
                      onChange={(e) => setNewRecord({ ...newRecord, description: e.target.value })}
                    />
                  </div>
                  <div className="cap-form-group full-width">
                    <label>Notes &amp; Audit Trail</label>
                    <textarea
                      rows={2}
                      className="cap-form-textarea"
                      value={newRecord.notes}
                      onChange={(e) => setNewRecord({ ...newRecord, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="cap-modal-footer">
                <button type="submit" className="cap-loss-btn cap-loss-btn-primary">
                  Save &amp; Ingest
                </button>
                <button
                  type="button"
                  className="cap-loss-btn cap-loss-btn-secondary"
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
export default CapitalLoss74SieveView;
