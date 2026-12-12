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
  Scale,
  Edit2,
  Download
} from 'lucide-react';
import {
  GiftTaxRecord,
  GiftTaxResponse,
  fetchGiftTaxRecords,
  runGiftTaxAutoAudit,
  fetchGiftTaxDeed,
  updateGiftTaxRecord,
  ingestGiftTaxRecords,
  deleteGiftTaxRecord,
  getGiftTaxCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './GiftTaxSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface GiftTaxSieveViewProps {
  pan?: string;
}

const RELATIONSHIP_OPTIONS = [
  { value: 'ALL', label: 'All Relationships' },
  { value: 'SPOUSE', label: 'Spouse (Exempt)' },
  { value: 'LINEAL_ASCENDANT', label: 'Lineal Ascendant (Parents/Grandparents) (Exempt)' },
  { value: 'LINEAL_DESCENDANT', label: 'Lineal Descendant (Children/Grandchildren) (Exempt)' },
  { value: 'BROTHER', label: 'Brother (Exempt)' },
  { value: 'SISTER', label: 'Sister (Exempt)' },
  { value: 'BROTHER_OF_SPOUSE', label: 'Brother of Spouse (Exempt)' },
  { value: 'SISTER_OF_SPOUSE', label: 'Sister of Spouse (Exempt)' },
  { value: 'LINEAL_ASCENDANT_OF_SPOUSE', label: 'Parents of Spouse (Exempt)' },
  { value: 'NON_RELATIVE', label: 'Non-Relative / Third Party (Subject to ₹50K Limit)' }
];

export const GiftTaxSieveView: React.FC<GiftTaxSieveViewProps> = ({ pan = 'ALL' }) => {
  const [data, setData] = useState<GiftTaxResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedRelationship, setSelectedRelationship] = useState<string>('ALL');

  // Deed Modal
  const [activeDeedModal, setActiveDeedModal] = useState<{ transferId: string; text: string } | null>(null);
  const [deedLoading, setDocketLoading] = useState<boolean>(false);
  const [copiedDeed, setCopiedDeed] = useState<boolean>(false);

  // Edit Modal
  const [editingTransfer, setEditingTransfer] = useState<GiftTaxRecord | null>(null);
  const [editRelationship, setEditRelationship] = useState<string>('SPOUSE');
  const [editDeedRef, setEditDeedRef] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newTransfer, setNewTransfer] = useState({
    transfer_date: new Date().toISOString().split('T')[0],
    depository: 'CDSL',
    slip_reference: 'DIS-' + (1000000 + (typeof crypto !== 'undefined' ? crypto.getRandomValues(new Uint32Array(1))[0] % 9000000 : 0)),
    donor_name: 'Manvendra Pratap Singh',
    donor_pan: pan !== 'ALL' ? pan : '',
    donor_demat: '1208160012345678 (Zerodha)',
    donee_name: 'Nitu Singh',
    donee_pan: '',
    donee_demat: '1208160098765432 (Upstox)',
    relationship: 'SPOUSE',
    company_name: 'RELIANCE INDUSTRIES LIMITED',
    symbol: 'RELIANCE',
    isin: 'INE002A01018',
    quantity: 50,
    consideration_paid: 0.0,
    rule11ua_fmv_per_share: 2950.0,
    deed_reference: 'GIFT-DEED-' + new Date().getFullYear() + '-01',
    notes: 'Off-market share transfer executed via DIS.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchGiftTaxRecords({
        pan,
        status: selectedStatus,
        relationship: selectedRelationship
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load off-market transfer and gift tax records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedStatus, selectedRelationship]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runGiftTaxAutoAudit(pan);
      setData(res);
      setAuditMessage(`Automated audit complete. Total FMV Audited: ${formatCurrency(res.metrics.total_transfer_fmv)}, Taxable Deemed Gift: ${formatCurrency(res.metrics.taxable_deemed_gift_total)}`);
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to run Section 56(2)(x) statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenDeed = async (transferId: string) => {
    setDocketLoading(true);
    setActiveDeedModal({ transferId, text: '' });
    try {
      const res = await fetchGiftTaxDeed(transferId);
      setActiveDeedModal({ transferId, text: res.deed_text });
    } catch (e: any) {
      setError(e.message || 'Failed to generate statutory gift deed.');
      setActiveDeedModal(null);
    } finally {
      setDocketLoading(false);
    }
  };

  const handleCopyDeed = () => {
    if (activeDeedModal?.text) {
      navigator.clipboard.writeText(activeDeedModal.text);
      setCopiedDeed(true);
      setTimeout(() => setCopiedDeed(false), 2000);
    }
  };

  const handleDownloadDeed = () => {
    if (activeDeedModal?.text) {
      const blob = new Blob([activeDeedModal.text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Statutory_Gift_Deed_${activeDeedModal.transferId}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const handleStartEdit = (t: GiftTaxRecord) => {
    setEditingTransfer(t);
    setEditRelationship(t.relationship || 'SPOUSE');
    setEditDeedRef(t.deed_reference || '');
    setEditNotes(t.notes || '');
  };

  const handleSaveEdit = async () => {
    if (!editingTransfer) return;
    try {
      await updateGiftTaxRecord({
        transfer_id: editingTransfer.transfer_id,
        relationship: editRelationship,
        deed_reference: editDeedRef,
        notes: editNotes
      });
      setEditingTransfer(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update transfer record.');
    }
  };

  const handleDeleteTransfer = async (transferId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to remove off-market transfer record ${transferId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteGiftTaxRecord(transferId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete transfer record.');
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestGiftTaxRecords([newTransfer]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest off-market transfer record.');
    }
  };

  const metrics = data?.metrics || {
    total_transfers_count: 0,
    total_transfer_fmv: 0,
    exempt_relative_fmv: 0,
    taxable_deemed_gift_total: 0,
    total_tax_exposure: 0,
    exempt_relative_count: 0,
    de_minimis_count: 0,
    taxable_count: 0,
    compliance_score: 100.0
  };

  const transfers = data?.transfers || [];

  if (loading && !data) {
    return (
      <div className="gift-tax-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Evaluating Section 56(2)(x) gift tax exemptions and transfers…
      </div>
    );
  }

  return (
    <div className="gift-tax-container">
      {/* Header Row */}
      <div className="gift-tax-header-row">
        <div className="gift-tax-header-left">
          <div className="gift-tax-title-badge">
            <Scale size={13} />
            <span>SECTION 56(2)(x) & RULE 11UA STATUTORY OFF-MARKET SIEVE</span>
          </div>
          <h2 className="gift-tax-main-title">
            Off-Market Equity Transfers & Deemed Gift Tax Engine
          </h2>
          <p className="gift-tax-subtitle">
            Forensic monitoring of off-market transfers (CDSL/NSDL DIS slips, EASI) across connected PANs.
            Automates Rule 11UA Fair Market Value determination, Section 56(2)(vii) statutory relative exemptions,
            ₹50,000 de minimis checks, deemed gift tax computation under Income from Other Sources, and CA-certified Gift Deeds.
          </p>
        </div>

        <div className="gift-tax-top-actions">
          <button
            className="gift-tax-btn gift-tax-btn-audit"
            onClick={handleRunAudit}
            disabled={auditing}
            title="Recalculate Rule 11UA FMV, relative exemptions, and deemed gift tax exposure"
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing...' : 'Run Sieve Audit'}</span>
          </button>

          <button
            className="gift-tax-btn gift-tax-btn-ingest"
            onClick={() => setShowIngestModal(true)}
            title="Ingest new off-market share transfer or DIS record"
          >
            <PlusCircle size={13} />
            <span>Ingest Transfer</span>
          </button>

          <a
            href={getGiftTaxCsvUrl(pan, selectedStatus)}
            className="gift-tax-btn gift-tax-btn-export"
            download
            title="Export statutory gift ledger in RFC-4180 CSV format"
          >
            <FileSpreadsheet size={13} />
            <span>Export CSV</span>
          </a>

          <button
            className="gift-tax-btn gift-tax-btn-icon"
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
        <div className="gift-tax-alert gift-tax-alert-success">
          <CheckCircle2 size={15} />
          <span>{auditMessage}</span>
        </div>
      )}

      {error && (
        <div className="gift-tax-alert gift-tax-alert-danger">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Scorecards */}
      <div className="gift-tax-kpi-grid">
        <div className="gift-tax-kpi-card">
          <div className="gift-tax-kpi-label">TOTAL OFF-MARKET TRANSFERS</div>
          <div className="gift-tax-kpi-value">{metrics.total_transfers_count}</div>
          <div className="gift-tax-kpi-sub">
            Aggregate FMV: <strong>{formatCurrency(metrics.total_transfer_fmv)}</strong>
          </div>
        </div>

        <div className="gift-tax-kpi-card gift-tax-kpi-exempt">
          <div className="gift-tax-kpi-label">EXEMPT RELATIVE TRANSFERS</div>
          <div className="gift-tax-kpi-value text-emerald">
            {metrics.exempt_relative_count}
          </div>
          <div className="gift-tax-kpi-sub">
            Exempt FMV: <strong>{formatCurrency(metrics.exempt_relative_fmv)}</strong> (100% Tax-Free)
          </div>
        </div>

        <div className="gift-tax-kpi-card gift-tax-kpi-taxable">
          <div className="gift-tax-kpi-label">TAXABLE DEEMED GIFTS</div>
          <div className="gift-tax-kpi-value text-rose">
            {formatCurrency(metrics.taxable_deemed_gift_total)}
          </div>
          <div className="gift-tax-kpi-sub">
            {metrics.taxable_count} transfers exceed ₹50,000 threshold
          </div>
        </div>

        <div className="gift-tax-kpi-card gift-tax-kpi-score">
          <div className="gift-tax-kpi-label">ESTIMATED TAX EXPOSURE</div>
          <div className="gift-tax-kpi-value text-amber">
            {formatCurrency(metrics.total_tax_exposure)}
          </div>
          <div className="gift-tax-kpi-sub">
            31.2% Slab | Compliance Score: <strong>{metrics.compliance_score}/100</strong>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="gift-tax-filter-row">
        <div className="gift-tax-filter-group">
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

        <div className="gift-tax-filter-group">
          <label>Statutory Status:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="ALL">All Compliance Statuses</option>
            <option value="EXEMPT_RELATIVE_GIFT">Exempt Relative Gift (100% Tax-Free)</option>
            <option value="EXEMPT_DE_MINIMIS">Exempt De Minimis (&le; ₹50,000)</option>
            <option value="DEEMED_GIFT_TAXABLE">Taxable Deemed Gift (&gt; ₹50,000 Below FMV)</option>
          </select>
        </div>

        <div className="gift-tax-filter-count">
          Showing <strong>{transfers.length}</strong> recorded transfers
        </div>
      </div>

      {/* Transfers Table */}
      <div className="gift-tax-table-wrapper">
        <table className="gift-tax-table">
          <thead>
            <tr>
              <th>Transfer & DIS Ref</th>
              <th>Donor & Demat</th>
              <th>Donee & Demat</th>
              <th>Relationship</th>
              <th>Security & Qty</th>
              <th>Consideration vs FMV</th>
              <th>Difference</th>
              <th>Compliance Status</th>
              <th>Tax Exposure</th>
              <th>Statutory Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="gift-tax-table-empty">
                  <RefreshCw size={16} className="spin" />
                  <span>Loading off-market transfer ledger...</span>
                </td>
              </tr>
            ) : transfers.length === 0 ? (
              <tr>
                <td colSpan={10} className="gift-tax-table-empty">
                  No off-market transfer records match the selected filters.
                </td>
              </tr>
            ) : (
              transfers.map((t) => {
                const isExempt = t.compliance_status === 'EXEMPT_RELATIVE_GIFT' || t.compliance_status === 'EXEMPT_DE_MINIMIS';
                return (
                  <tr key={t.transfer_id} className={!isExempt ? 'row-taxable' : ''}>
                    <td>
                      <div className="font-mono font-bold text-amber">{t.transfer_id}</div>
                      <div className="text-muted text-xs">{t.transfer_date} • {t.depository}</div>
                      <div className="font-mono text-xs text-secondary">{t.slip_reference}</div>
                    </td>

                    <td>
                      <div className="font-medium">{t.donor_name}</div>
                      <div className="font-mono text-xs text-muted">PAN: {t.donor_pan}</div>
                      <div className="text-xs text-secondary">{t.donor_demat}</div>
                    </td>

                    <td>
                      <div className="font-medium">{t.donee_name}</div>
                      <div className="font-mono text-xs text-muted">PAN: {t.donee_pan}</div>
                      <div className="text-xs text-secondary">{t.donee_demat}</div>
                    </td>

                    <td>
                      <span className={`gift-tax-pill ${t.is_relative ? 'pill-exempt' : 'pill-warn'}`}>
                        {t.relationship}
                      </span>
                      <div className="text-xs text-muted mt-1">
                        {t.is_relative ? 'Statutory Relative' : 'Non-Relative'}
                      </div>
                    </td>

                    <td>
                      <div className="font-bold text-primary">{t.symbol}</div>
                      <div className="text-xs text-muted">{t.company_name}</div>
                      <div className="font-mono text-xs text-secondary">
                        {t.quantity} Shares @ {formatCurrency(t.rule11ua_fmv_per_share)}
                      </div>
                    </td>

                    <td>
                      <div className="text-xs">
                        Paid: <strong>{formatCurrency(t.consideration_paid)}</strong>
                      </div>
                      <div className="text-xs text-muted">
                        FMV: <strong>{formatCurrency(t.total_fmv)}</strong>
                      </div>
                    </td>

                    <td>
                      <div className="font-mono font-bold text-primary">
                        {formatCurrency(t.fmv_difference)}
                      </div>
                    </td>

                    <td>
                      <span className={`gift-tax-badge badge-${t.compliance_status.toLowerCase()}`}>
                        {t.compliance_status === 'EXEMPT_RELATIVE_GIFT' && 'EXEMPT (RELATIVE)'}
                        {t.compliance_status === 'EXEMPT_DE_MINIMIS' && 'EXEMPT (&le; ₹50K)'}
                        {t.compliance_status === 'DEEMED_GIFT_TAXABLE' && 'TAXABLE DEEMED GIFT'}
                      </span>
                      {t.deed_reference && (
                        <div className="text-xs font-mono text-muted mt-1">
                          Ref: {t.deed_reference}
                        </div>
                      )}
                    </td>

                    <td>
                      {t.taxable_deemed_gift > 0 ? (
                        <div>
                          <div className="font-bold text-rose">{formatCurrency(t.estimated_tax_exposure)}</div>
                          <div className="text-xs text-muted">Slab: {formatCurrency(t.taxable_deemed_gift)}</div>
                        </div>
                      ) : (
                        <span className="text-emerald text-xs font-mono">₹0.00 (Exempt)</span>
                      )}
                    </td>

                    <td>
                      <div className="gift-tax-table-actions">
                        <button
                          className="gift-tax-btn-action gift-tax-btn-deed"
                          onClick={() => handleOpenDeed(t.transfer_id)}
                          title="Generate CA-Certified Gift Deed & Section 56(2)(x) Declaration"
                        >
                          <FileText size={13} />
                          <span>Gift Deed</span>
                        </button>

                        <button
                          className="gift-tax-btn-action gift-tax-btn-edit"
                          onClick={() => handleStartEdit(t)}
                          title="Edit relationship or deed reference"
                        >
                          <Edit2 size={13} />
                        </button>

                        <button
                          className="gift-tax-btn-action gift-tax-btn-delete"
                          onClick={() => handleDeleteTransfer(t.transfer_id)}
                          title="Delete transfer record"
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

      {/* Statutory Gift Deed Modal */}
      {activeDeedModal && (
        <div className="gift-tax-modal-overlay">
          <div className="gift-tax-modal-dialog">
            <div className="gift-tax-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-amber" />
                <h3 className="gift-tax-modal-title">
                  Statutory Gift Deed & Section 56(2)(x) Exemption Declaration
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="gift-tax-btn gift-tax-btn-icon"
                  onClick={handleCopyDeed}
                  title="Copy Gift Deed text"
                >
                  {copiedDeed ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                </button>
                <button
                  className="gift-tax-btn gift-tax-btn-icon"
                  onClick={handleDownloadDeed}
                  title="Download Gift Deed (.txt)"
                >
                  <Download size={14} />
                </button>
                <button
                  className="gift-tax-modal-close"
                  onClick={() => setActiveDeedModal(null)}
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="gift-tax-modal-body">
              {deedLoading ? (
                <div className="p-8 text-center text-muted">
                  <RefreshCw size={20} className="spin mx-auto mb-2" />
                  <span>Drafting statutory gift deed and Rule 11UA valuation covenant...</span>
                </div>
              ) : (
                <pre className="gift-tax-deed-pre">{activeDeedModal.text}</pre>
              )}
            </div>

            <div className="gift-tax-modal-footer">
              <span className="text-xs text-muted">
                Statutory format under Section 122 Transfer of Property Act, 1882 & Section 56(2)(x) Income Tax Act, 1961.
              </span>
              <button
                className="gift-tax-btn gift-tax-btn-export"
                onClick={() => setActiveDeedModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Transfer Modal */}
      {editingTransfer && (
        <div className="gift-tax-modal-overlay">
          <div className="gift-tax-modal-dialog gift-tax-modal-sm">
            <div className="gift-tax-modal-header">
              <h3 className="gift-tax-modal-title">
                Edit Off-Market Transfer ({editingTransfer.transfer_id})
              </h3>
              <button
                className="gift-tax-modal-close"
                onClick={() => setEditingTransfer(null)}
              >
                &times;
              </button>
            </div>

            <div className="gift-tax-modal-body">
              <div className="gift-tax-form-group">
                <label>Statutory Relationship:</label>
                <select
                  value={editRelationship}
                  onChange={(e) => setEditRelationship(e.target.value)}
                >
                  {RELATIONSHIP_OPTIONS.filter((o) => o.value !== 'ALL').map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="gift-tax-form-group">
                <label>Gift Deed / Valuation Certificate Reference:</label>
                <input
                  type="text"
                  value={editDeedRef}
                  onChange={(e) => setEditDeedRef(e.target.value)}
                  placeholder="e.g. GIFT-DEED-2025-01"
                />
              </div>

              <div className="gift-tax-form-group">
                <label>Compliance Audit Notes:</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes on transfer reason, DIS submission, relationship proof..."
                />
              </div>
            </div>

            <div className="gift-tax-modal-footer">
              <button
                className="gift-tax-btn gift-tax-btn-icon"
                onClick={() => setEditingTransfer(null)}
              >
                Cancel
              </button>
              <button
                className="gift-tax-btn gift-tax-btn-audit"
                onClick={handleSaveEdit}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showIngestModal && (
        <div className="gift-tax-modal-overlay">
          <div className="gift-tax-modal-dialog gift-tax-modal-lg">
            <div className="gift-tax-modal-header">
              <div className="flex items-center gap-2">
                <PlusCircle size={16} className="text-amber" />
                <h3 className="gift-tax-modal-title">Ingest Off-Market Share Transfer / DIS Record</h3>
              </div>
              <button
                className="gift-tax-modal-close"
                onClick={() => setShowIngestModal(false)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleIngestSubmit}>
              <div className="gift-tax-modal-body gift-tax-form-grid">
                <div className="gift-tax-form-group">
                  <label>Transfer Date:</label>
                  <input
                    type="date"
                    required
                    value={newTransfer.transfer_date}
                    onChange={(e) => setNewTransfer({ ...newTransfer, transfer_date: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Depository:</label>
                  <select
                    value={newTransfer.depository}
                    onChange={(e) => setNewTransfer({ ...newTransfer, depository: e.target.value })}
                  >
                    <option value="CDSL">CDSL</option>
                    <option value="NSDL">NSDL</option>
                  </select>
                </div>

                <div className="gift-tax-form-group">
                  <label>DIS / Slip Reference:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.slip_reference}
                    onChange={(e) => setNewTransfer({ ...newTransfer, slip_reference: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Relationship (Section 56(2)(vii)):</label>
                  <select
                    value={newTransfer.relationship}
                    onChange={(e) => setNewTransfer({ ...newTransfer, relationship: e.target.value })}
                  >
                    {RELATIONSHIP_OPTIONS.filter((o) => o.value !== 'ALL').map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="gift-tax-form-group">
                  <label>Donor Full Name:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donor_name}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donor_name: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Donor PAN:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donor_pan}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donor_pan: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Donor Demat ID:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donor_demat}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donor_demat: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Donee Full Name:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donee_name}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donee_name: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Donee PAN:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donee_pan}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donee_pan: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Donee Demat ID:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.donee_demat}
                    onChange={(e) => setNewTransfer({ ...newTransfer, donee_demat: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Security Symbol:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.symbol}
                    onChange={(e) => setNewTransfer({ ...newTransfer, symbol: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Company Name:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.company_name}
                    onChange={(e) => setNewTransfer({ ...newTransfer, company_name: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>ISIN:</label>
                  <input
                    type="text"
                    required
                    value={newTransfer.isin}
                    onChange={(e) => setNewTransfer({ ...newTransfer, isin: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Quantity Transferred:</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newTransfer.quantity}
                    onChange={(e) => setNewTransfer({ ...newTransfer, quantity: parseInt(e.target.value) || 0 })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Consideration Paid (₹):</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={newTransfer.consideration_paid}
                    onChange={(e) => setNewTransfer({ ...newTransfer, consideration_paid: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="gift-tax-form-group">
                  <label>Rule 11UA FMV Per Share (₹):</label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={newTransfer.rule11ua_fmv_per_share}
                    onChange={(e) => setNewTransfer({ ...newTransfer, rule11ua_fmv_per_share: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="gift-tax-form-group col-span-2">
                  <label>Deed Reference / Valuation Certificate:</label>
                  <input
                    type="text"
                    value={newTransfer.deed_reference}
                    onChange={(e) => setNewTransfer({ ...newTransfer, deed_reference: e.target.value })}
                  />
                </div>

                <div className="gift-tax-form-group col-span-2">
                  <label>Transfer Notes & Purpose:</label>
                  <input
                    type="text"
                    value={newTransfer.notes}
                    onChange={(e) => setNewTransfer({ ...newTransfer, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="gift-tax-modal-footer">
                <button
                  type="button"
                  className="gift-tax-btn gift-tax-btn-icon"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="gift-tax-btn gift-tax-btn-ingest"
                >
                  Ingest & Audit Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
