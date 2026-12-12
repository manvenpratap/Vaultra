import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  Building,
  DollarSign,
  TrendingUp,
  Clock,
  Edit2
} from 'lucide-react';
import {
  IepfClaimRecord,
  IepfRecoveryResponse,
  fetchIepfClaims,
  runIepfAutoAudit,
  fetchIepfDocket,
  updateIepfClaim,
  ingestIepfClaims,
  deleteIepfClaim,
  getIepfCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './IepfRecoveryConciergeView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

interface IepfRecoveryConciergeViewProps {
  pan?: string;
}

export const IepfRecoveryConciergeView: React.FC<IepfRecoveryConciergeViewProps> = ({
  pan = 'ALL'
}) => {
  const [data, setData] = useState<IepfRecoveryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedHoldingType, setSelectedHoldingType] = useState<string>('ALL');

  // Docket Modal
  const [activeDocketModal, setActiveDocketModal] = useState<{ claimId: string; text: string } | null>(null);
  const [docketLoading, setDocketLoading] = useState<boolean>(false);
  const [copiedDocket, setCopiedDocket] = useState<boolean>(false);

  // Edit Modal
  const [editingClaim, setEditingClaim] = useState<IepfClaimRecord | null>(null);
  const [editStatus, setEditStatus] = useState<string>('ACTION_REQUIRED_RTA_STAGE');
  const [editSrn, setEditSrn] = useState<string>('');
  const [editTargetDemat, setEditTargetDemat] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newClaim, setNewClaim] = useState({
    pan: pan !== 'ALL' ? pan : '',
    claimant_name: 'Manvendra Pratap Singh',
    company_name: 'ITC LIMITED',
    symbol: 'ITC',
    isin: 'INE154A01025',
    folio_or_client_id: 'ITC-FOL-9988',
    holding_type: 'PHYSICAL_FOLIO',
    rta_name: 'Link Intime India Pvt Ltd',
    rta_contact: 'iepf.shares@linkintime.co.in',
    shares_count: 500,
    current_market_price: 470.0,
    shares_market_value: 235000.0,
    unclaimed_dividends_total: 12500.0,
    unclaimed_years_count: 4.0,
    oldest_dividend_fy: '2020-21',
    newest_dividend_fy: '2024-25',
    status: 'ACTION_REQUIRED_RTA_STAGE',
    days_to_forfeiture: 520,
    target_demat_account: '1208160012345678 (Zerodha Broking Ltd)',
    discrepancy_reason: 'Physical share certificate held in old family address',
    notes: 'Direct claim to Link Intime initiated'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchIepfClaims({
        pan,
        status: selectedStatus,
        holding_type: selectedHoldingType
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load IEPF recovery records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedStatus, selectedHoldingType]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runIepfAutoAudit(pan);
      setData(res);
      setAuditMessage(`Automated audit complete. Total Recoverable Wealth: ${formatCurrency(res.metrics.total_recoverable_value)}`);
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute automated IEPF audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenDocket = async (claimId: string) => {
    setDocketLoading(true);
    setActiveDocketModal({ claimId, text: '' });
    try {
      const res = await fetchIepfDocket(claimId);
      setActiveDocketModal({ claimId, text: res.docket_text });
    } catch (e: any) {
      notifyAppError(`Failed to load IEPF-5 docket: ${e.message}`);
      setActiveDocketModal(null);
    } finally {
      setDocketLoading(false);
    }
  };

  const handleCopyDocket = () => {
    if (!activeDocketModal?.text) return;
    navigator.clipboard.writeText(activeDocketModal.text);
    setCopiedDocket(true);
    setTimeout(() => setCopiedDocket(false), 2500);
  };

  const handleSaveEdit = async () => {
    if (!editingClaim) return;
    try {
      await updateIepfClaim({
        claim_id: editingClaim.claim_id,
        status: editStatus,
        iepf5_srn: editSrn || undefined,
        target_demat_account: editTargetDemat || undefined,
        notes: editNotes || undefined
      });
      setEditingClaim(null);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to update claim: ${e.message}`);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const totalVal = newClaim.shares_count * newClaim.current_market_price;
      const claimPayload = {
        ...newClaim,
        shares_market_value: totalVal
      };
      await ingestIepfClaims([claimPayload]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to ingest claim: ${e.message}`);
    }
  };

  const handleDeleteClaim = async (claimId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete claim ${claimId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteIepfClaim(claimId);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to delete claim: ${e.message}`);
    }
  };

  const metrics = data?.metrics || {
    total_claims: 0,
    total_recoverable_value: 0,
    total_shares_market_value: 0,
    total_unclaimed_dividends: 0,
    critical_forfeiture_count: 0,
    rta_stage_count: 0,
    iepf_stage_count: 0,
    recovered_count: 0,
    safe_active_count: 0,
    recovery_health_score: 100
  };

  const claims = data?.claims || [];

  if (loading && !data) {
    return (
      <div className="iepf-recovery-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Scanning unclaimed dividends and IEPF 7-year forfeiture folios…
      </div>
    );
  }

  return (
    <div className="iepf-recovery-container">
      {/* Top Header Row */}
      <div className="iepf-header-row">
        <div className="iepf-header-left">
          <div className="iepf-title-badge">
            <Building size={13} />
            <span>SEBI &amp; COMPANIES ACT SECTION 124(6) IEPF RECOVERY CONCIERGE</span>
          </div>
          <h2 className="iepf-main-title">
            SEBI Unclaimed Dividends, Inactive Folios &amp; IEPF Recovery Concierge
          </h2>
          <p className="iepf-subtitle">
            Forensic recovery pipeline for historical unclaimed dividends and inactive physical/demat equity folios. Enforces Section 124(6) forfeiture countdowns, separates direct RTA claims from IEPF Authority filings, and auto-generates official Form IEPF-5 statutory recovery packages.
          </p>
        </div>

        <div className="iepf-top-actions">
          <button
            type="button"
            className="iepf-btn iepf-btn-primary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing...' : 'Run Auto-Audit'}</span>
          </button>

          <a
            href={getIepfCsvUrl(pan, selectedStatus)}
            download={`IEPF_Recovery_Audit_${pan}.csv`}
            className="iepf-btn iepf-btn-secondary"
          >
            <FileSpreadsheet size={13} />
            <span>Export CA CSV</span>
          </a>

          <button
            type="button"
            className="iepf-btn iepf-btn-accent"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={13} />
            <span>Ingest Folio</span>
          </button>
        </div>
      </div>

      {auditMessage && (
        <div className="iepf-banner iepf-banner-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}

      {error && (
        <div className="iepf-banner iepf-banner-danger">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Metric Cards */}
      <div className="iepf-metrics-grid">
        {/* Card 1: Total Recoverable Wealth */}
        <div className="iepf-card">
          <div className="iepf-card-header">
            <span className="iepf-card-label">Total Recoverable Wealth</span>
            <TrendingUp size={16} className="text-cyan" />
          </div>
          <div className="iepf-card-value-row">
            <span className="iepf-card-value text-cyan">
              {formatCurrency(metrics.total_recoverable_value)}
            </span>
          </div>
          <span className="iepf-card-subtext">
            Shares Value: {formatCurrency(metrics.total_shares_market_value)} | Dividends: {formatCurrency(metrics.total_unclaimed_dividends)}
          </span>
        </div>

        {/* Card 2: Critical Section 124(6) Forfeiture Alerts */}
        <div className="iepf-card">
          <div className="iepf-card-header">
            <span className="iepf-card-label">Section 124(6) Forfeiture Risk (&lt;180 Days)</span>
            <AlertTriangle size={16} className={metrics.critical_forfeiture_count > 0 ? 'text-red' : 'text-green'} />
          </div>
          <div className="iepf-card-value-row">
            <span className={`iepf-card-value ${metrics.critical_forfeiture_count > 0 ? 'text-red' : 'text-green'}`}>
              {metrics.critical_forfeiture_count} Folio(s)
            </span>
          </div>
          <span className="iepf-card-subtext">
            {metrics.critical_forfeiture_count > 0
              ? 'Urgent: Approaching 7 consecutive years uncredited. Direct RTA claim required immediately.'
              : 'Zero folios approaching imminent 7-year statutory forfeiture.'}
          </span>
        </div>

        {/* Card 3: Transferred to IEPF Authority */}
        <div className="iepf-card">
          <div className="iepf-card-header">
            <span className="iepf-card-label">Transferred to IEPF Authority</span>
            <ShieldAlert size={16} className="text-amber" />
          </div>
          <div className="iepf-card-value-row">
            <span className="iepf-card-value text-amber">
              {metrics.iepf_stage_count} Claim(s)
            </span>
            <span className="iepf-badge-sub">Form IEPF-5 Required</span>
          </div>
          <span className="iepf-card-subtext">
            Under Section 124(6), underlying shares transferred to IEPF demat; recoverable via MCA21 e-filing.
          </span>
        </div>

        {/* Card 4: Direct RTA Stage Claims */}
        <div className="iepf-card">
          <div className="iepf-card-header">
            <span className="iepf-card-label">Direct RTA Recoverable Claims</span>
            <DollarSign size={16} className="text-purple" />
          </div>
          <div className="iepf-card-value-row">
            <span className="iepf-card-value text-purple">
              {metrics.rta_stage_count} Claim(s)
            </span>
            <span className="iepf-badge-sub">Pre-IEPF Window</span>
          </div>
          <span className="iepf-card-subtext">
            Claimable directly through KFintech / Link Intime via Form ISR-1/ISR-2 with zero MCA filing fees.
          </span>
        </div>
      </div>

      {/* Filter Row */}
      <div className="iepf-filter-bar">
        <div className="iepf-filter-group">
          <label htmlFor="claim-status-select">Claim Status:</label>
          <select
            id="claim-status-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="iepf-select"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTION_REQUIRED_RTA_STAGE">Action Required (RTA Stage)</option>
            <option value="TRANSFERRED_TO_IEPF">Transferred to IEPF Authority</option>
            <option value="IEPF5_FILED_PENDING_VERIFICATION">IEPF-5 Filed (Verification Pending)</option>
            <option value="RECOVERED">Recovered</option>
            <option value="SAFE_ACTIVE">Safe Active (Zero Unclaimed)</option>
          </select>
        </div>

        <div className="iepf-filter-group">
          <label htmlFor="holding-type-select">Holding Type:</label>
          <select
            id="holding-type-select"
            value={selectedHoldingType}
            onChange={(e) => setSelectedHoldingType(e.target.value)}
            className="iepf-select"
          >
            <option value="ALL">All Holding Types</option>
            <option value="PHYSICAL_FOLIO">Physical Share Certificate</option>
            <option value="INACTIVE_DEMAT">Inactive Demat Account</option>
            <option value="ACTIVE_DEMAT">Active Demat Account</option>
          </select>
        </div>
      </div>

      {/* Table Section */}
      <div className="iepf-table-wrapper">
        {loading ? (
          <div className="iepf-loading-state">
            <RefreshCw size={24} className="spin text-cyan" />
            <span>Auditing inactive folios and historical dividend records...</span>
          </div>
        ) : claims.length === 0 ? (
          <div className="iepf-empty-state">
            <Building size={32} className="text-secondary" />
            <span>No folios or unclaimed dividend records matching filter criteria.</span>
          </div>
        ) : (
          <table className="iepf-table">
            <thead>
              <tr>
                <th>Claim ID</th>
                <th>Company &amp; Symbol</th>
                <th>Folio / DP ID &amp; Type</th>
                <th>Shares &amp; Market Value</th>
                <th>Unclaimed Dividends</th>
                <th>RTA &amp; Contact</th>
                <th>Status &amp; Risk</th>
                <th>Notes / SRN</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => {
                const isCritical = c.days_to_forfeiture <= 180 && c.status === 'ACTION_REQUIRED_RTA_STAGE';
                const isIepf = c.status === 'TRANSFERRED_TO_IEPF';
                const isSafe = c.status === 'SAFE_ACTIVE';

                return (
                  <tr key={c.claim_id} className={isCritical ? 'row-critical' : isIepf ? 'row-iepf' : ''}>
                    <td className="font-mono text-cyan">{c.claim_id}</td>
                    <td>
                      <div className="font-bold text-white">{c.company_name}</div>
                      <div className="text-secondary text-xs">{c.symbol} ({c.isin})</div>
                    </td>
                    <td>
                      <div className="font-mono text-xs">{c.folio_or_client_id}</div>
                      <span className="badge-type">{c.holding_type.replace(/_/g, ' ')}</span>
                    </td>
                    <td>
                      <div className="font-bold text-white">{c.shares_count} Shares</div>
                      <div className="text-cyan text-xs font-mono">{formatCurrency(c.shares_market_value)}</div>
                    </td>
                    <td>
                      <div className="font-bold text-purple">{formatCurrency(c.unclaimed_dividends_total)}</div>
                      <div className="text-secondary text-xs">{c.unclaimed_years_count} Yrs ({c.oldest_dividend_fy} - {c.newest_dividend_fy})</div>
                    </td>
                    <td>
                      <div className="text-xs font-semibold">{c.rta_name}</div>
                      <div className="text-secondary text-xs">{c.rta_contact}</div>
                    </td>
                    <td>
                      {isCritical ? (
                        <div className="badge-status badge-critical">
                          <AlertTriangle size={11} />
                          <span>Forfeits in {c.days_to_forfeiture} Days (Sec 124(6))</span>
                        </div>
                      ) : isIepf ? (
                        <div className="badge-status badge-iepf">
                          <ShieldAlert size={11} />
                          <span>Transferred to IEPF</span>
                        </div>
                      ) : isSafe ? (
                        <div className="badge-status badge-safe">
                          <CheckCircle2 size={11} />
                          <span>Active &amp; Compliant</span>
                        </div>
                      ) : (
                        <div className="badge-status badge-warning">
                          <Clock size={11} />
                          <span>Direct RTA Recovery</span>
                        </div>
                      )}
                    </td>
                    <td className="notes-cell">
                      {c.iepf5_srn && (
                        <div className="font-mono text-xs text-amber font-semibold">
                          SRN: {c.iepf5_srn}
                        </div>
                      )}
                      <div className="text-secondary text-xs truncate max-w-xs">{c.notes || c.discrepancy_reason}</div>
                    </td>
                    <td>
                      <div className="action-buttons-cell">
                        <button
                          type="button"
                          className="table-btn-action"
                          title="Generate Form IEPF-5 Docket"
                          onClick={() => handleOpenDocket(c.claim_id)}
                        >
                          <FileText size={12} />
                          <span>IEPF-5</span>
                        </button>
                        <button
                          type="button"
                          className="table-icon-btn text-cyan"
                          title="Edit Claim"
                          onClick={() => {
                            setEditingClaim(c);
                            setEditStatus(c.status);
                            setEditSrn(c.iepf5_srn || '');
                            setEditTargetDemat(c.target_demat_account || '');
                            setEditNotes(c.notes || '');
                          }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="table-icon-btn text-red"
                          title="Delete Claim"
                          onClick={() => handleDeleteClaim(c.claim_id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* IEPF-5 Statutory Docket Modal */}
      {activeDocketModal !== null && (
        <div role="presentation" className="iepf-modal-overlay" onClick={() => setActiveDocketModal(null)}>
          <div role="presentation" className="iepf-modal-card docket-modal" onClick={(e) => e.stopPropagation()}>
            <div className="iepf-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-cyan" />
                <h3 className="text-base font-bold text-white">
                  Form IEPF-5 Statutory Recovery Package &amp; Indemnity Bond ({activeDocketModal.claimId})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="iepf-btn iepf-btn-secondary"
                  onClick={handleCopyDocket}
                  disabled={docketLoading}
                >
                  {copiedDocket ? <Check size={13} className="text-green" /> : <Copy size={13} />}
                  <span>{copiedDocket ? 'Copied' : 'Copy Package'}</span>
                </button>
                <button
                  type="button"
                  className="iepf-modal-close"
                  onClick={() => setActiveDocketModal(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="iepf-modal-body">
              {docketLoading ? (
                <div className="iepf-loading-state">
                  <RefreshCw size={24} className="spin text-cyan" />
                  <span>Drafting statutory Form IEPF-5 recovery docket &amp; indemnity deed...</span>
                </div>
              ) : (
                <pre className="docket-pre">{activeDocketModal.text}</pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Claim Modal */}
      {editingClaim && (
        <div role="presentation" className="iepf-modal-overlay" onClick={() => setEditingClaim(null)}>
          <div role="presentation" className="iepf-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="iepf-modal-header">
              <h3 className="text-base font-bold text-white">
                Edit Recovery Claim ({editingClaim.claim_id})
              </h3>
              <button
                type="button"
                className="iepf-modal-close"
                onClick={() => setEditingClaim(null)}
              >
                ✕
              </button>
            </div>
            <div className="iepf-modal-body flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Claim Status:</label>
                <select
                  className="iepf-select w-full"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                >
                  <option value="ACTION_REQUIRED_RTA_STAGE">ACTION_REQUIRED_RTA_STAGE</option>
                  <option value="TRANSFERRED_TO_IEPF">TRANSFERRED_TO_IEPF</option>
                  <option value="IEPF5_FILED_PENDING_VERIFICATION">IEPF5_FILED_PENDING_VERIFICATION</option>
                  <option value="RECOVERED">RECOVERED</option>
                  <option value="SAFE_ACTIVE">SAFE_ACTIVE</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">MCA21 / IEPF-5 Service Request Number (SRN):</label>
                <input
                  type="text"
                  className="iepf-input w-full font-mono"
                  placeholder="e.g. SRN-V9812401"
                  value={editSrn}
                  onChange={(e) => setEditSrn(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Designated Credit Demat Account:</label>
                <input
                  type="text"
                  className="iepf-input w-full"
                  value={editTargetDemat}
                  onChange={(e) => setEditTargetDemat(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Auditor / Legal Notes:</label>
                <textarea
                  className="iepf-input w-full"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  className="iepf-btn iepf-btn-secondary"
                  onClick={() => setEditingClaim(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="iepf-btn iepf-btn-primary"
                  onClick={handleSaveEdit}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ingest Modal */}
      {showIngestModal && (
        <div role="presentation" className="iepf-modal-overlay" onClick={() => setShowIngestModal(false)}>
          <div role="presentation" className="iepf-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="iepf-modal-header">
              <h3 className="text-base font-bold text-white">Ingest Inactive Folio or Unclaimed Dividend Claim</h3>
              <button
                type="button"
                className="iepf-modal-close"
                onClick={() => setShowIngestModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit} className="iepf-modal-body flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Company Name:</label>
                  <input
                    type="text"
                    required
                    className="iepf-input w-full"
                    value={newClaim.company_name}
                    onChange={(e) => setNewClaim({ ...newClaim, company_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Symbol:</label>
                  <input
                    type="text"
                    required
                    className="iepf-input w-full uppercase"
                    value={newClaim.symbol}
                    onChange={(e) => setNewClaim({ ...newClaim, symbol: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Folio No. / Client ID:</label>
                  <input
                    type="text"
                    required
                    className="iepf-input w-full"
                    value={newClaim.folio_or_client_id}
                    onChange={(e) => setNewClaim({ ...newClaim, folio_or_client_id: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Holding Type:</label>
                  <select
                    className="iepf-select w-full"
                    value={newClaim.holding_type}
                    onChange={(e) => setNewClaim({ ...newClaim, holding_type: e.target.value as any })}
                  >
                    <option value="PHYSICAL_FOLIO">Physical Share Certificate</option>
                    <option value="INACTIVE_DEMAT">Inactive Demat Account</option>
                    <option value="ACTIVE_DEMAT">Active Demat Account</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Shares Count:</label>
                  <input
                    type="number"
                    required
                    min={1}
                    className="iepf-input w-full"
                    value={newClaim.shares_count}
                    onChange={(e) => setNewClaim({ ...newClaim, shares_count: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Market Price (INR):</label>
                  <input
                    type="number"
                    required
                    min={0.1}
                    className="iepf-input w-full"
                    value={newClaim.current_market_price}
                    onChange={(e) => setNewClaim({ ...newClaim, current_market_price: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Unclaimed Dividends (INR):</label>
                  <input
                    type="number"
                    required
                    min={0}
                    className="iepf-input w-full"
                    value={newClaim.unclaimed_dividends_total}
                    onChange={(e) => setNewClaim({ ...newClaim, unclaimed_dividends_total: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Unclaimed Age (Years):</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    min={0}
                    className="iepf-input w-full"
                    value={newClaim.unclaimed_years_count}
                    onChange={(e) => setNewClaim({ ...newClaim, unclaimed_years_count: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">RTA Name:</label>
                  <input
                    type="text"
                    required
                    className="iepf-input w-full"
                    value={newClaim.rta_name}
                    onChange={(e) => setNewClaim({ ...newClaim, rta_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">RTA Contact Email:</label>
                  <input
                    type="email"
                    required
                    className="iepf-input w-full"
                    value={newClaim.rta_contact}
                    onChange={(e) => setNewClaim({ ...newClaim, rta_contact: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Target Credit Demat Account:</label>
                <input
                  type="text"
                  required
                  className="iepf-input w-full"
                  value={newClaim.target_demat_account}
                  onChange={(e) => setNewClaim({ ...newClaim, target_demat_account: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  className="iepf-btn iepf-btn-secondary"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="iepf-btn iepf-btn-accent"
                >
                  Ingest Folio Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
