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
  Users
} from 'lucide-react';
import {
  ClubbingRecord,
  ClubbingResponse,
  fetchClubbingRecords,
  runClubbingAutoAudit,
  fetchClubbingMemorandum,
  updateClubbingRecord,
  ingestClubbingRecords,
  deleteClubbingRecord,
  getClubbingCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './IncomeClubbingSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface IncomeClubbingSieveViewProps {
  pan?: string;
}

const RELATIONSHIP_OPTIONS = [
  { value: 'ALL', label: 'All Family Relationships' },
  { value: 'SPOUSE', label: 'Spouse (Section 64(1)(iv))' },
  { value: 'MINOR_CHILD', label: 'Minor Child (Section 64(1A))' },
  { value: 'SONS_WIFE', label: "Son's Wife (Section 64(1)(vi))" }
];

export const IncomeClubbingSieveView: React.FC<IncomeClubbingSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<ClubbingResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedRelationship, setSelectedRelationship] = useState<string>('ALL');

  // Memorandum Modal
  const [activeMemoModal, setActiveMemoModal] = useState<string | null>(null);
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Edit Modal
  const [editingTransfer, setEditingTransfer] = useState<ClubbingRecord | null>(null);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editAccretion, setEditAccretion] = useState<number>(0);
  const [editStatus, setEditStatus] = useState<string>('CLUBBABLE_IN_TRANSFEROR_ITR');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newTransfer, setNewTransfer] = useState({
    transferor_name: 'Manvendra Pratap Singh',
    transferor_pan: pan !== 'ALL' ? pan : '',
    transferee_name: 'Nitu Singh',
    transferee_pan: '',
    relationship: 'SPOUSE',
    transferee_account_id: 'upstox_8588859886',
    broker: 'UPSTOX',
    demat_account: '1208160098765432',
    asset_description: 'Capital transfer to spousal demat account for equity trading',
    transfer_date: new Date().toISOString().split('T')[0],
    original_capital_transferred: 300000.0,
    current_portfolio_value: 360000.0,
    realized_stcg: 40000.0,
    realized_ltcg: 20000.0,
    dividend_income: 8000.0,
    reinvested_accretion_income: 8000.0,
    compliance_status: 'CLUBBABLE_IN_TRANSFEROR_ITR',
    notes: 'Transferred without adequate consideration. Subject to Section 64(1)(iv) clubbing.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClubbingRecords({
        pan,
        relationship: selectedRelationship,
        status: selectedStatus
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load cross-PAN income clubbing records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedRelationship, selectedStatus]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runClubbingAutoAudit(pan);
      setData(res);
      setAuditMessage(`Automated audit complete. Total Net Clubbable Income: ${formatCurrency(res.metrics.total_net_clubbable_income)}, Non-Clubbable Accretions Protected: ${formatCurrency(res.metrics.total_accretion_exempt)}`);
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute Section 64 statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemo = async () => {
    setMemoLoading(true);
    setActiveMemoModal('');
    try {
      const res = await fetchClubbingMemorandum(pan);
      setActiveMemoModal(res.memorandum_text);
    } catch (e: any) {
      setError(e.message || 'Failed to generate Schedule SPI memorandum.');
      setActiveMemoModal(null);
    } finally {
      setMemoLoading(false);
    }
  };

  const handleCopyMemo = () => {
    if (activeMemoModal) {
      navigator.clipboard.writeText(activeMemoModal);
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 2000);
    }
  };

  const handleDownloadMemo = () => {
    if (activeMemoModal) {
      const blob = new Blob([activeMemoModal], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Schedule_SPI_Section64_Memorandum_${pan}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const handleStartEdit = (t: ClubbingRecord) => {
    setEditingTransfer(t);
    setEditNotes(t.notes || '');
    setEditAccretion(t.reinvested_accretion_income || 0);
    setEditStatus(t.compliance_status || 'CLUBBABLE_IN_TRANSFEROR_ITR');
  };

  const handleSaveEdit = async () => {
    if (!editingTransfer) return;
    try {
      await updateClubbingRecord({
        transfer_id: editingTransfer.transfer_id,
        notes: editNotes,
        reinvested_accretion_income: editAccretion,
        compliance_status: editStatus
      });
      setEditingTransfer(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update transfer record.');
    }
  };

  const handleDeleteTransfer = async (transferId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to remove transfer record ${transferId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteClubbingRecord(transferId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete transfer record.');
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestClubbingRecords([newTransfer]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest cross-PAN transfer.');
    }
  };

  const metrics = data?.metrics || {
    total_monitored_transfers: 0,
    total_original_capital: 0,
    total_gross_income: 0,
    total_accretion_exempt: 0,
    total_sec10_32_deduction: 0,
    total_net_clubbable_income: 0,
    total_clubbable_stcg: 0,
    total_clubbable_ltcg: 0,
    total_clubbable_dividend: 0,
    total_transferor_tax: 0,
    averted_penalty_exposure: 0,
    spousal_clubbed_count: 0,
    minor_clubbed_count: 0,
    exempt_count: 0,
    compliance_score: 100.0
  };

  const transfers = data?.transfers || [];

  if (loading && !data) {
    return (
      <div className="clubbing-sieve-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Evaluating Section 64 family income clubbing attributions…
      </div>
    );
  }

  return (
    <div className="clubbing-sieve-container">
      {/* Header Row */}
      <div className="clubbing-header-row">
        <div className="clubbing-header-left">
          <div className="clubbing-title-badge">
            <Users size={13} />
            <span>SECTION 64(1)(iv) &amp; SECTION 64(1A) SCHEDULE SPI ENGINE</span>
          </div>
          <h2 className="clubbing-main-title">
            Spousal &amp; Minor Child Income Clubbing Sieve &amp; Asset Trace
          </h2>
          <p className="clubbing-subtitle">
            Forensic monitoring of cross-PAN capital flows and spousal/child trading folios. Automatically enforces
            Section 64(1)(iv) spousal clubbing, Section 64(1A) minor child clubbing with Section 10(32) ₹1,500 deductions,
            and applies the landmark <em>CIT v. Keshavji Morarji</em> doctrine to isolate non-clubbable reinvested accretions,
            compiling official Schedule SPI disclosures for ITR-2/3.
          </p>
        </div>

        <div className="clubbing-top-actions">
          <button
            className="clubbing-btn clubbing-btn-audit"
            onClick={handleRunAudit}
            disabled={auditing}
            title="Recalculate Section 64 clubbing allocations, accretion exemptions, and transferor tax liability"
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing...' : 'Run Clubbing Audit'}</span>
          </button>

          <button
            className="clubbing-btn clubbing-btn-memo"
            onClick={handleOpenMemo}
            title="Generate CA-Certified Schedule SPI Dossier & Form 3CD Asset Trace Memorandum"
          >
            <FileText size={13} />
            <span>Schedule SPI Memo</span>
          </button>

          <button
            className="clubbing-btn clubbing-btn-ingest"
            onClick={() => setShowIngestModal(true)}
            title="Ingest new cross-PAN capital transfer or spousal trading ledger"
          >
            <PlusCircle size={13} />
            <span>Ingest Transfer</span>
          </button>

          <a
            href={getClubbingCsvUrl(pan, selectedStatus)}
            className="clubbing-btn clubbing-btn-export"
            download
            title="Export Schedule SPI audit schedule in RFC-4180 CSV format"
          >
            <FileSpreadsheet size={13} />
            <span>Export CSV</span>
          </a>

          <button
            className="clubbing-btn clubbing-btn-icon"
            onClick={loadData}
            disabled={loading}
            title="Refresh records"
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Notifications */}
      {auditMessage && (
        <div className="clubbing-alert clubbing-alert-success">
          <CheckCircle2 size={15} />
          <span>{auditMessage}</span>
        </div>
      )}

      {error && (
        <div className="clubbing-alert clubbing-alert-danger">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Scorecards */}
      <div className="clubbing-kpi-grid">
        <div className="clubbing-kpi-card">
          <div className="clubbing-kpi-label">TOTAL CAPITAL TRANSFERRED</div>
          <div className="clubbing-kpi-value">{formatCurrency(metrics.total_original_capital)}</div>
          <div className="clubbing-kpi-sub">
            {metrics.total_monitored_transfers} transfers across family PANs
          </div>
        </div>

        <div className="clubbing-kpi-card clubbing-kpi-clubbed">
          <div className="clubbing-kpi-label">NET CLUBBABLE IN TRANSFEROR ITR</div>
          <div className="clubbing-kpi-value text-rose">
            {formatCurrency(metrics.total_net_clubbable_income)}
          </div>
          <div className="clubbing-kpi-sub">
            STCG: {formatCurrency(metrics.total_clubbable_stcg)} | LTCG: {formatCurrency(metrics.total_clubbable_ltcg)}
          </div>
        </div>

        <div className="clubbing-kpi-card clubbing-kpi-accretion">
          <div className="clubbing-kpi-label">EXEMPT ACCRETION / REINVESTMENT</div>
          <div className="clubbing-kpi-value text-emerald">
            {formatCurrency(metrics.total_accretion_exempt)}
          </div>
          <div className="clubbing-kpi-sub">
            Non-clubbable under <em>Keshavji Morarji</em> doctrine
          </div>
        </div>

        <div className="clubbing-kpi-card clubbing-kpi-tax">
          <div className="clubbing-kpi-label">TRANSFEROR TAX &amp; PENALTY AVERTED</div>
          <div className="clubbing-kpi-value text-amber">
            {formatCurrency(metrics.total_transferor_tax)}
          </div>
          <div className="clubbing-kpi-sub">
            Section 270A Penalty Averted: <strong>{formatCurrency(metrics.averted_penalty_exposure)}</strong> (Health: {metrics.compliance_score}/100)
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="clubbing-filter-row">
        <div className="clubbing-filter-group">
          <label>Relationship Sieve:</label>
          <select
            value={selectedRelationship}
            onChange={(e) => setSelectedRelationship(e.target.value)}
          >
            {RELATIONSHIP_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="clubbing-filter-group">
          <label>Statutory Status:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="ALL">All Statutory Findings</option>
            <option value="CLUBBABLE_IN_TRANSFEROR_ITR">Clubbable in Transferor ITR</option>
            <option value="EXEMPT_ADEQUATE_CONSIDERATION">Exempt (Adequate Consideration / Independent Source)</option>
          </select>
        </div>

        <div className="clubbing-filter-count">
          Showing <strong>{transfers.length}</strong> monitored cross-PAN transfers
        </div>
      </div>

      {/* Transfers Table */}
      <div className="clubbing-table-wrapper">
        <table className="clubbing-table">
          <thead>
            <tr>
              <th>Transfer ID &amp; Date</th>
              <th>Transferor (Original Donor)</th>
              <th>Transferee (Beneficiary)</th>
              <th>Demat &amp; Asset Traced</th>
              <th>Capital Transferred &amp; Value</th>
              <th>Gross Income</th>
              <th>Accretion Exemption</th>
              <th>Net Clubbable in Transferor ITR</th>
              <th>Transferor Tax</th>
              <th>Status &amp; Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="clubbing-table-empty">
                  <RefreshCw size={16} className="spin" />
                  <span>Loading Section 64 income clubbing ledger...</span>
                </td>
              </tr>
            ) : transfers.length === 0 ? (
              <tr>
                <td colSpan={10} className="clubbing-table-empty">
                  No cross-PAN transfers match the selected filters.
                </td>
              </tr>
            ) : (
              transfers.map((t) => {
                const isClubbed = t.net_clubbable_income > 0;
                return (
                  <tr key={t.transfer_id} className={isClubbed ? 'row-clubbed' : ''}>
                    <td>
                      <div className="font-mono font-bold text-amber">{t.transfer_id}</div>
                      <div className="text-xs text-muted">{t.transfer_date}</div>
                    </td>

                    <td>
                      <div className="font-medium">{t.transferor_name}</div>
                      <div className="font-mono text-xs text-muted">PAN: {t.transferor_pan}</div>
                    </td>

                    <td>
                      <div className="font-medium">{t.transferee_name}</div>
                      <div className="font-mono text-xs text-muted">PAN: {t.transferee_pan}</div>
                      <span className={`clubbing-pill ${t.relationship === 'SPOUSE' ? 'pill-spouse' : 'pill-minor'}`}>
                        {t.relationship}
                      </span>
                    </td>

                    <td>
                      <div className="text-xs font-medium text-primary">{t.asset_description}</div>
                      <div className="font-mono text-xs text-secondary mt-1">
                        {t.broker} • {t.demat_account}
                      </div>
                    </td>

                    <td>
                      <div className="font-mono text-xs">
                        Capital: <strong>{formatCurrency(t.original_capital_transferred)}</strong>
                      </div>
                      <div className="font-mono text-xs text-muted">
                        Current: <strong>{formatCurrency(t.current_portfolio_value)}</strong>
                      </div>
                    </td>

                    <td>
                      <div className="font-mono font-bold text-primary">
                        {formatCurrency(t.gross_income_generated)}
                      </div>
                      <div className="text-xs text-muted">
                        STCG: {formatCurrency(t.realized_stcg)} | LTCG: {formatCurrency(t.realized_ltcg)}
                      </div>
                    </td>

                    <td>
                      {t.reinvested_accretion_income > 0 ? (
                        <div>
                          <div className="font-mono font-bold text-emerald">
                            -{formatCurrency(t.reinvested_accretion_income)}
                          </div>
                          <div className="text-xs text-muted">Keshavji Morarji</div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted font-mono">₹0.00</span>
                      )}
                      {t.sec10_32_exemption > 0 && (
                        <div className="text-xs text-emerald mt-1">
                          -₹{t.sec10_32_exemption} (Sec 10(32))
                        </div>
                      )}
                    </td>

                    <td>
                      {t.net_clubbable_income > 0 ? (
                        <div>
                          <div className="font-mono font-bold text-rose">
                            {formatCurrency(t.net_clubbable_income)}
                          </div>
                          <div className="text-xs text-muted">
                            STCG: ₹{Math.round(t.clubbable_stcg)} | LTCG: ₹{Math.round(t.clubbable_ltcg)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-emerald font-mono">₹0.00 (Exempt)</span>
                      )}
                    </td>

                    <td>
                      {t.estimated_transferor_tax > 0 ? (
                        <div className="font-mono font-bold text-amber">
                          {formatCurrency(t.estimated_transferor_tax)}
                        </div>
                      ) : (
                        <span className="text-xs text-muted font-mono">-</span>
                      )}
                    </td>

                    <td>
                      <div className="flex flex-col gap-1">
                        <span className={`clubbing-badge badge-${t.compliance_status.toLowerCase()}`}>
                          {t.compliance_status === 'CLUBBABLE_IN_TRANSFEROR_ITR' && 'CLUBBED (SCHED SPI)'}
                          {t.compliance_status === 'EXEMPT_ADEQUATE_CONSIDERATION' && 'EXEMPT (CONSIDERATION)'}
                        </span>
                        <div className="flex items-center gap-1 mt-1">
                          <button
                            className="clubbing-btn-action"
                            onClick={() => handleStartEdit(t)}
                            title="Edit accretion or notes"
                          >
                            <Edit2 size={11} />
                          </button>
                          <button
                            className="clubbing-btn-action clubbing-btn-delete"
                            onClick={() => handleDeleteTransfer(t.transfer_id)}
                            title="Delete transfer record"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Schedule SPI Memorandum Modal */}
      {activeMemoModal !== null && (
        <div className="clubbing-modal-overlay">
          <div className="clubbing-modal-dialog">
            <div className="clubbing-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-amber" />
                <h3 className="clubbing-modal-title">
                  Schedule SPI Statutory Dossier &amp; Form 3CD Asset Trace Memorandum
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="clubbing-btn clubbing-btn-icon"
                  onClick={handleCopyMemo}
                  title="Copy Memorandum text"
                >
                  {copiedMemo ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                </button>
                <button
                  className="clubbing-btn clubbing-btn-icon"
                  onClick={handleDownloadMemo}
                  title="Download Memorandum (.txt)"
                >
                  <Download size={14} />
                </button>
                <button
                  className="clubbing-modal-close"
                  onClick={() => setActiveMemoModal(null)}
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="clubbing-modal-body">
              {memoLoading ? (
                <div className="p-8 text-center text-muted">
                  <RefreshCw size={20} className="spin mx-auto mb-2" />
                  <span>Drafting Schedule SPI allocation table and Keshavji Morarji citations...</span>
                </div>
              ) : (
                <pre className="clubbing-memo-pre">{activeMemoModal}</pre>
              )}
            </div>

            <div className="clubbing-modal-footer">
              <span className="text-xs text-muted">
                Statutory certificate pursuant to Section 64(1)(iv), Section 64(1A) &amp; Form 3CD Tax Audit Guidance Note.
              </span>
              <button
                className="clubbing-btn clubbing-btn-export"
                onClick={() => setActiveMemoModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTransfer && (
        <div className="clubbing-modal-overlay">
          <div className="clubbing-modal-dialog clubbing-modal-sm">
            <div className="clubbing-modal-header">
              <h3 className="clubbing-modal-title">
                Edit Transfer ({editingTransfer.transfer_id})
              </h3>
              <button
                className="clubbing-modal-close"
                onClick={() => setEditingTransfer(null)}
              >
                &times;
              </button>
            </div>

            <div className="clubbing-modal-body">
              <div className="clubbing-form-group">
                <label>Reinvested Accretion Income (₹ - Non-Clubbable):</label>
                <input
                  type="number"
                  step="0.01"
                  value={editAccretion}
                  onChange={(e) => setEditAccretion(parseFloat(e.target.value) || 0)}
                />
              </div>

              <div className="clubbing-form-group">
                <label>Compliance Finding:</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                >
                  <option value="CLUBBABLE_IN_TRANSFEROR_ITR">Clubbable in Transferor ITR (Schedule SPI)</option>
                  <option value="EXEMPT_ADEQUATE_CONSIDERATION">Exempt (Adequate Consideration / Independent Source)</option>
                </select>
              </div>

              <div className="clubbing-form-group">
                <label>Audit &amp; Source Notes:</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes on source of funds, accretion proofs, or Stridhan verification..."
                />
              </div>
            </div>

            <div className="clubbing-modal-footer">
              <button
                className="clubbing-btn clubbing-btn-icon"
                onClick={() => setEditingTransfer(null)}
              >
                Cancel
              </button>
              <button
                className="clubbing-btn clubbing-btn-audit"
                onClick={handleSaveEdit}
              >
                Save &amp; Recalculate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showIngestModal && (
        <div className="clubbing-modal-overlay">
          <div className="clubbing-modal-dialog clubbing-modal-lg">
            <div className="clubbing-modal-header">
              <div className="flex items-center gap-2">
                <PlusCircle size={16} className="text-amber" />
                <h3 className="clubbing-modal-title">Ingest Cross-PAN Asset Transfer</h3>
              </div>
              <button
                className="clubbing-modal-close"
                onClick={() => setShowIngestModal(false)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleIngestSubmit}>
              <div className="clubbing-modal-body clubbing-form-grid">
                <div className="clubbing-form-group">
                  <label>Transferor Name (Donor):</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.transferor_name}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transferor_name: e.target.value })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Transferor PAN:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.transferor_pan}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transferor_pan: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Transferee Name (Beneficiary):</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.transferee_name}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transferee_name: e.target.value })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Transferee PAN:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.transferee_pan}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transferee_pan: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Statutory Relationship:</label>
                  <select
                    value={newTransfer.relationship}
                    onChange={(e) => setNewTransfer({ ...newTransfer, relationship: e.target.value })}
                  >
                    {RELATIONSHIP_OPTIONS.filter((o) => o.value !== 'ALL').map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="clubbing-form-group">
                  <label>Broker &amp; Demat Account:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.demat_account}
                    onChange={(e) => setNewTransfer({ ...newTransfer, demat_account: e.target.value })}
                  />
                </div>

                <div className="clubbing-form-group col-span-2">
                  <label>Asset Description / Inflow Route:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.asset_description}
                    onChange={(e) => setNewTransfer({ ...newTransfer, asset_description: e.target.value })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Transfer Date:</label>
                  <input
                    type="date"
                    required
                    value={newTransfer.transfer_date}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transfer_date: e.target.value })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Original Capital Transferred (₹):</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={newTransfer.original_capital_transferred}
                    onChange={(e) => setNewTransfer({ ...newTransfer, original_capital_transferred: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Current Portfolio Value (₹):</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={newTransfer.current_portfolio_value}
                    onChange={(e) => setNewTransfer({ ...newTransfer, current_portfolio_value: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Realized STCG (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newTransfer.realized_stcg}
                    onChange={(e) => setNewTransfer({ ...newTransfer, realized_stcg: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Realized LTCG (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newTransfer.realized_ltcg}
                    onChange={(e) => setNewTransfer({ ...newTransfer, realized_ltcg: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Dividend &amp; Interest Income (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newTransfer.dividend_income}
                    onChange={(e) => setNewTransfer({ ...newTransfer, dividend_income: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Reinvested Accretion (₹ - Non-Clubbable):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newTransfer.reinvested_accretion_income}
                    onChange={(e) => setNewTransfer({ ...newTransfer, reinvested_accretion_income: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="clubbing-form-group">
                  <label>Compliance Finding:</label>
                  <select
                    value={newTransfer.compliance_status}
                    onChange={(e) => setNewTransfer({ ...newTransfer, compliance_status: e.target.value })}
                  >
                    <option value="CLUBBABLE_IN_TRANSFEROR_ITR">Clubbable in Transferor ITR (Schedule SPI)</option>
                    <option value="EXEMPT_ADEQUATE_CONSIDERATION">Exempt (Adequate Consideration / Independent Source)</option>
                  </select>
                </div>

                <div className="clubbing-form-group col-span-2">
                  <label>Audit &amp; Source Notes:</label>
                  <input
                    type="text"
                    value={newTransfer.notes}
                    onChange={(e) => setNewTransfer({ ...newTransfer, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="clubbing-modal-footer">
                <button
                  type="button"
                  className="clubbing-btn clubbing-btn-icon"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="clubbing-btn clubbing-btn-ingest"
                >
                  Ingest &amp; Sieve Clubbing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
