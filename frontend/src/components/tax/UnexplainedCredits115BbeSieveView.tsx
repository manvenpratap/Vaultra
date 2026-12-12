import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  FileText,
  RefreshCw,
  PlusCircle,
  Download,
  Trash2,
  Edit2,
  Copy,
  Check,
  AlertCircle,
  Landmark,
  Scale
} from 'lucide-react';
import {
  UnexplainedCreditRecord,
  UnexplainedCreditsResponse,
  UnexplainedCreditsAuditFinding,
  fetchUnexplainedCredits115BbeList,
  runUnexplainedCredits115BbeAutoAudit,
  fetchUnexplainedCredits115BbeMemorandum,
  updateUnexplainedCredits115BbeCredit,
  ingestUnexplainedCredits115BbeCredit,
  deleteUnexplainedCredits115BbeCredit,
  getUnexplainedCredits115BbeCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './UnexplainedCredits115BbeSieveView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

export const UnexplainedCredits115BbeSieveView: React.FC = () => {
  const [data, setData] = useState<UnexplainedCreditsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Memorandum Modal
  const [memoModalOpen, setMemoModalOpen] = useState<boolean>(false);
  const [memoTitle, setMemoTitle] = useState<string>('');
  const [memoText, setMemoText] = useState<string>('');
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Add / Edit Credit Modal
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [formData, setFormData] = useState<Partial<UnexplainedCreditRecord>>({
    credit_id: '',
    transaction_date: new Date().toISOString().split('T')[0],
    credit_amount_inr: 0,
    inflow_category: 'BROKER_MARGIN_DEPOSIT',
    destination_account: 'Zerodha Broking Limited (Pool A/c)',
    source_name: '',
    source_pan: '',
    source_bank: '',
    source_account_no: '',
    payment_mode: 'RTGS',
    utr_ref_number: '',
    statutory_section: 'Section 68',
    identity_verified: true,
    creditworthiness_verified: false,
    genuineness_verified: false,
    documentary_proof_status: 'PARTIAL',
    supporting_documents: [],
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUnexplainedCredits115BbeList();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Section 115BBE cash credits ledger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunAudit = async () => {
    setAuditing(true);
    setStatusMessage(null);
    try {
      const res = await runUnexplainedCredits115BbeAutoAudit();
      await loadData();
      setStatusMessage(`Audit complete: ${res.findings_count || 0} substantiation vulnerabilities evaluated`);
    } catch (err: any) {
      setError(err.message || 'Failed to run 115BBE audit');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemo = async (creditId: string = 'ALL') => {
    setMemoModalOpen(true);
    setMemoLoading(true);
    setCopiedMemo(false);
    try {
      const res = await fetchUnexplainedCredits115BbeMemorandum(creditId);
      setMemoTitle(res.title);
      setMemoText(res.memorandum);
    } catch (err: any) {
      setMemoText(`Error loading memorandum: ${err.message}`);
    } finally {
      setMemoLoading(false);
    }
  };

  const handleCopyMemo = () => {
    if (!memoText) return;
    navigator.clipboard.writeText(memoText);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2500);
  };

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setFormData({
      credit_id: `CR-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`,
      transaction_date: new Date().toISOString().split('T')[0],
      credit_amount_inr: 0,
      inflow_category: 'BROKER_MARGIN_DEPOSIT',
      destination_account: 'Zerodha Broking Limited (Pool A/c)',
      source_name: '',
      source_pan: '',
      source_bank: '',
      source_account_no: '',
      payment_mode: 'RTGS',
      utr_ref_number: '',
      statutory_section: 'Section 68',
      identity_verified: true,
      creditworthiness_verified: false,
      genuineness_verified: false,
      documentary_proof_status: 'PARTIAL',
      supporting_documents: [],
      notes: '',
    });
    setEditModalOpen(true);
  };

  const handleOpenEditModal = (cr: UnexplainedCreditRecord) => {
    setIsEditing(true);
    setFormData({ ...cr });
    setEditModalOpen(true);
  };

  const handleSaveCredit = async () => {
    try {
      if (isEditing) {
        await updateUnexplainedCredits115BbeCredit(formData as any);
        setStatusMessage(`Credit '${formData.credit_id}' updated successfully.`);
      } else {
        await ingestUnexplainedCredits115BbeCredit(formData);
        setStatusMessage(`New credit '${formData.credit_id}' ingested into Section 115BBE defence ledger.`);
      }
      setEditModalOpen(false);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to save credit record: ${err.message}`);
    }
  };

  const handleDeleteCredit = async (creditId: string) => {
    if (!(await requestAppConfirm(`Delete credit entry '${creditId}' from the Section 115BBE defence ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) {
      return;
    }
    try {
      await deleteUnexplainedCredits115BbeCredit(creditId);
      setStatusMessage(`Credit entry '${creditId}' deleted.`);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to delete credit entry: ${err.message}`);
    }
  };

  const summary = data?.summary;
  const credits = data?.credits || [];
  const findings = data?.audit_findings || [];

  return (
    <div className="credits-115bbe-container">
      {/* Header */}
      <div className="credits-115bbe-header">
        <div className="credits-115bbe-title-area">
          <h2>
            <ShieldAlert size={26} />
            Section 68, 69 &amp; Section 115BBE Unexplained Cash Credits &amp; 78% Penal Tax Defence Sieve
          </h2>
          <p className="credits-115bbe-subtitle">
            Forensic source-of-funds substantiation engine under Section 68/69 enforcing the 3 mandatory judicial limbs (Identity, Creditworthiness, and Genuineness under <em>Lovely Exports</em> &amp; <em>Sumati Dayal</em>), safeguarding multi-broker margin deposits and family transfers from punitive 78% Section 115BBE additions and 10% Section 271AAC penalties.
          </p>
        </div>
        <div className="credits-115bbe-actions">
          <button
            className="credits-115bbe-btn credits-115bbe-btn-secondary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={15} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>
          <button
            className="credits-115bbe-btn credits-115bbe-btn-danger"
            onClick={() => handleOpenMemo('ALL')}
          >
            <FileText size={15} />
            Legal Substantiation Dossier
          </button>
          <button
            className="credits-115bbe-btn credits-115bbe-btn-success"
            onClick={handleOpenAddModal}
          >
            <PlusCircle size={15} />
            Ingest Credit Inflow
          </button>
          <a
            className="credits-115bbe-btn credits-115bbe-btn-secondary"
            href={getUnexplainedCredits115BbeCsvUrl()}
            download="Section_115BBE_Unexplained_Credits_Ledger.csv"
          >
            <Download size={15} />
            Export CSV
          </a>
        </div>
      </div>

      {/* Status Messages */}
      {statusMessage && (
        <div className="credits-115bbe-banner banner-succ">
          <Check size={18} />
          <span>{statusMessage}</span>
        </div>
      )}
      {error && (
        <div className="credits-115bbe-banner banner-crit">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
          <RefreshCw size={28} className="spin" style={{ margin: '0 auto 12px auto' }} />
          <div>Evaluating Section 68/69 cash credit substantiations and Section 115BBE risk metrics...</div>
        </div>
      ) : (
        <>
          {/* Summary KPI Cards Grid */}
          {summary && (
            <div className="credits-115bbe-summary-grid">
              <div className="credits-115bbe-card">
                <div className="card-label">Monitored Credit Inflows</div>
                <div className="card-value">{formatCurrency(summary.total_inflows_inr)}</div>
                <div className="card-sub">{summary.total_credits_count} bank credits, margin deposits &amp; transfers</div>
              </div>

              <div className="credits-115bbe-card">
                <div className="card-label">Substantiated Safe Inflows</div>
                <div className="card-value" style={{ color: '#34d399' }}>
                  {formatCurrency(summary.substantiated_amount_inr)}
                </div>
                <div className="card-sub">
                  {summary.portfolio_readiness_score}% compliance score ({summary.substantiated_count} credits fully proven)
                </div>
              </div>

              <div className="credits-115bbe-card">
                <div className="card-label">Vulnerable / Incomplete Inflows</div>
                <div className="card-value" style={{ color: summary.vulnerable_amount_inr > 0 ? '#fbbf24' : '#f8fafc' }}>
                  {formatCurrency(summary.vulnerable_amount_inr)}
                </div>
                <div className="card-sub">
                  {summary.vulnerable_count} credits missing loan agreements or capacity docs
                </div>
              </div>

              <div className="credits-115bbe-card">
                <div className="card-label">High-Risk Unexplained Inflows</div>
                <div className="card-value" style={{ color: summary.high_risk_amount_inr > 0 ? '#f43f5e' : '#f8fafc' }}>
                  {formatCurrency(summary.high_risk_amount_inr)}
                </div>
                <div className="card-sub">
                  {summary.high_risk_count} credits with severe evidentiary deficiency
                </div>
              </div>

              <div className="credits-115bbe-card">
                <div className="card-label">Potential Sec 115BBE Tax (78%)</div>
                <div className="card-value" style={{ color: '#f43f5e' }}>
                  {formatCurrency(summary.total_tax_115bbe_exposure_inr)}
                </div>
                <div className="card-sub">
                  60% base tax + 25% surcharge + 4% cess on vulnerable credits
                </div>
              </div>

              <div className="credits-115bbe-card">
                <div className="card-label">Max Penal Exposure (84%)</div>
                <div className="card-value" style={{ color: '#e11d48' }}>
                  {formatCurrency(summary.total_worst_case_exposure_inr)}
                </div>
                <div className="card-sub">
                  Includes 10% penalty u/s 271AAC; no loss set-off u/s 115BBE(2)
                </div>
              </div>
            </div>
          )}

          {/* Audit Findings Alert Box */}
          {findings.length > 0 && (
            <div className="credits-115bbe-findings-box">
              <div className="findings-header">
                <h3>
                  <AlertTriangle size={18} color="#f43f5e" />
                  Statutory Vulnerabilities &amp; Evidentiary Gaps ({findings.length})
                </h3>
              </div>
              <div className="findings-list">
                {findings.map((f: UnexplainedCreditsAuditFinding) => (
                  <div
                    key={f.finding_id}
                    className={`finding-card ${f.severity === 'CRITICAL' ? 'finding-card-crit' : 'finding-card-warn'}`}
                  >
                    <div>
                      <div className="finding-title">{f.title}</div>
                      <div className="finding-desc">{f.description}</div>
                      <div className="finding-act">Required Action: {f.action_required}</div>
                      <div className="finding-ref">Statutory Ref: {f.statutory_ref}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Master Credit Ledger Table */}
          <div className="credits-115bbe-table-wrapper">
            <div className="table-header">
              <h3>
                <Landmark size={18} />
                Cash Credits &amp; Bank Inflows Ledger (Section 68/69 Substantiation)
              </h3>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                3-Limbed Test: Identity | Creditworthiness | Genuineness
              </span>
            </div>
            <div className="table-responsive">
              <table className="credits-115bbe-table">
                <thead>
                  <tr>
                    <th>Credit ID &amp; Date</th>
                    <th>Inflow Category</th>
                    <th>Source &amp; Destination</th>
                    <th>Payment Trail</th>
                    <th>3 Judicial Limbs</th>
                    <th>Amount (INR)</th>
                    <th>Substantiation Score</th>
                    <th>Compliance Status</th>
                    <th>Sec 115BBE Tax (78%)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {credits.map((cr: UnexplainedCreditRecord) => {
                    const isSubstantiated = cr.status === 'SUBSTANTIATED_SAFE';
                    const isVulnerable = cr.status === 'VULNERABLE_INCOMPLETE_DOCS';
                    return (
                      <tr key={cr.credit_id}>
                        <td>
                          <div style={{ fontWeight: 600, color: '#f8fafc' }}>{cr.credit_id}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{cr.transaction_date}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{cr.inflow_category.replace(/_/g, ' ')}</div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{cr.statutory_section}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>From: {cr.source_name}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            PAN: {cr.source_pan} | To: {cr.destination_account}
                          </div>
                        </td>
                        <td>
                          <div>{cr.payment_mode}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Ref: {cr.utr_ref_number}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                            <span className={`limb-indicator ${cr.identity_verified ? 'limb-ok' : 'limb-missing'}`}>
                              ID: {cr.identity_verified ? '✓' : '✗'}
                            </span>
                            <span className={`limb-indicator ${cr.creditworthiness_verified ? 'limb-ok' : 'limb-missing'}`}>
                              CW: {cr.creditworthiness_verified ? '✓' : '✗'}
                            </span>
                            <span className={`limb-indicator ${cr.genuineness_verified ? 'limb-ok' : 'limb-missing'}`}>
                              GEN: {cr.genuineness_verified ? '✓' : '✗'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{formatCurrency(cr.credit_amount_inr)}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: cr.substantiation_score_pct === 100 ? '#34d399' : cr.substantiation_score_pct && cr.substantiation_score_pct >= 66 ? '#fbbf24' : '#f43f5e' }}>
                            {cr.substantiation_score_pct}%
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{cr.documentary_proof_status}</div>
                        </td>
                        <td>
                          {isSubstantiated && (
                            <span className="credits-115bbe-badge badge-substantiated">
                              <Check size={11} />
                              Substantiated
                            </span>
                          )}
                          {isVulnerable && (
                            <span className="credits-115bbe-badge badge-vulnerable">
                              <AlertTriangle size={11} />
                              Vulnerable
                            </span>
                          )}
                          {!isSubstantiated && !isVulnerable && (
                            <span className="credits-115bbe-badge badge-high-risk">
                              <AlertTriangle size={11} />
                              High Risk (Unexplained)
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: isSubstantiated ? '#64748b' : '#f43f5e' }}>
                            {formatCurrency(cr.tax_115bbe_inr || 0)}
                          </div>
                          {!isSubstantiated && (
                            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                              +Pen: {formatCurrency(cr.penalty_271aac_inr || 0)}
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="icon-btn"
                              title="Generate Transaction Dossier"
                              onClick={() => handleOpenMemo(cr.credit_id)}
                            >
                              <FileText size={14} />
                            </button>
                            <button
                              className="icon-btn"
                              title="Edit Credit"
                              onClick={() => handleOpenEditModal(cr)}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              className="icon-btn icon-btn-danger"
                              title="Delete Credit"
                              onClick={() => handleDeleteCredit(cr.credit_id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Memorandum Modal */}
      {memoModalOpen && (
        <div role="presentation" className="credits-115bbe-modal-overlay" onClick={() => setMemoModalOpen(false)}>
          <div role="presentation" className="credits-115bbe-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <Scale size={20} />
                {memoTitle || 'Section 115BBE Legal Substantiation Dossier'}
              </h3>
              <button className="icon-btn" onClick={() => setMemoModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {memoLoading ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                  <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto' }} />
                  Compiling legal dossier under Section 68/69 and judicial precedents...
                </div>
              ) : (
                <div className="memo-box">{memoText}</div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="credits-115bbe-btn credits-115bbe-btn-danger"
                onClick={handleCopyMemo}
                disabled={memoLoading}
              >
                {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                {copiedMemo ? 'Copied to Clipboard!' : 'Copy to Clipboard'}
              </button>
              <button
                className="credits-115bbe-btn credits-115bbe-btn-secondary"
                onClick={() => setMemoModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Credit Modal */}
      {editModalOpen && (
        <div role="presentation" className="credits-115bbe-modal-overlay" onClick={() => setEditModalOpen(false)}>
          <div role="presentation" className="credits-115bbe-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <Landmark size={20} />
                {isEditing ? `Edit Cash Credit Inflow (${formData.credit_id})` : 'Ingest New Cash Credit Inflow'}
              </h3>
              <button className="icon-btn" onClick={() => setEditModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    value={formData.transaction_date}
                    onChange={e => setFormData({ ...formData, transaction_date: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Credit Amount (INR)</label>
                  <input
                    type="number"
                    step="1000"
                    value={formData.credit_amount_inr}
                    onChange={e => setFormData({ ...formData, credit_amount_inr: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="form-group">
                  <label>Inflow Category</label>
                  <select
                    value={formData.inflow_category}
                    onChange={e => setFormData({ ...formData, inflow_category: e.target.value })}
                  >
                    <option value="BROKER_MARGIN_DEPOSIT">Broker Margin Deposit</option>
                    <option value="UNSECURED_FAMILY_LOAN">Unsecured Family Loan</option>
                    <option value="OFF_MARKET_SHARE_CREDIT">Off-Market Share Transfer (DIS)</option>
                    <option value="THIRD_PARTY_BUSINESS_ADVANCE">Third-Party Business Advance</option>
                    <option value="NBFC_MARGIN_FUNDING">NBFC Margin Funding (MTF)</option>
                    <option value="CRYPTO_FIAT_ONRAMP">Crypto / VDA Fiat On-Ramp Credit</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Statutory Section</label>
                  <select
                    value={formData.statutory_section}
                    onChange={e => setFormData({ ...formData, statutory_section: e.target.value })}
                  >
                    <option value="Section 68">Section 68 (Cash Credits)</option>
                    <option value="Section 69">Section 69 (Unexplained Investments)</option>
                    <option value="Section 69A">Section 69A (Unexplained Money)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Source / Creditor Name</label>
                  <input
                    type="text"
                    value={formData.source_name}
                    onChange={e => setFormData({ ...formData, source_name: e.target.value })}
                    placeholder="e.g. Rajesh Kumar Sharma"
                  />
                </div>

                <div className="form-group">
                  <label>Source PAN / Tax ID</label>
                  <input
                    type="text"
                    value={formData.source_pan}
                    onChange={e => setFormData({ ...formData, source_pan: e.target.value.toUpperCase() })}
                    placeholder="e.g. AAAPM9012J"
                  />
                </div>

                <div className="form-group">
                  <label>Source Bank &amp; Account</label>
                  <input
                    type="text"
                    value={formData.source_bank}
                    onChange={e => setFormData({ ...formData, source_bank: e.target.value })}
                    placeholder="e.g. HDFC Bank Ltd - A/c 50200088192014"
                  />
                </div>

                <div className="form-group">
                  <label>Destination Account</label>
                  <input
                    type="text"
                    value={formData.destination_account}
                    onChange={e => setFormData({ ...formData, destination_account: e.target.value })}
                    placeholder="e.g. Zerodha Broking Limited (Pool A/c)"
                  />
                </div>

                <div className="form-group">
                  <label>Payment Mode &amp; UTR Reference</label>
                  <input
                    type="text"
                    value={formData.utr_ref_number}
                    onChange={e => setFormData({ ...formData, utr_ref_number: e.target.value })}
                    placeholder="e.g. RTGS UTR / CDSL DIS Ref"
                  />
                </div>

                <div className="form-group">
                  <label>Documentary Proof Status</label>
                  <select
                    value={formData.documentary_proof_status}
                    onChange={e => setFormData({ ...formData, documentary_proof_status: e.target.value })}
                  >
                    <option value="COMPLETE">COMPLETE (All 3 Limbs Proven)</option>
                    <option value="PARTIAL">PARTIAL (Agreement / ITR Pending)</option>
                    <option value="CRITICAL_MISSING">CRITICAL_MISSING (No Evidence)</option>
                  </select>
                </div>

                <div className="form-group-full" style={{ display: 'flex', gap: 20, padding: '10px 0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.identity_verified}
                      onChange={e => setFormData({ ...formData, identity_verified: e.target.checked })}
                    />
                    Limb 1: Identity Verified (PAN/Aadhaar)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.creditworthiness_verified}
                      onChange={e => setFormData({ ...formData, creditworthiness_verified: e.target.checked })}
                    />
                    Limb 2: Creditworthiness Verified (ITR-V/Bank)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.genuineness_verified}
                      onChange={e => setFormData({ ...formData, genuineness_verified: e.target.checked })}
                    />
                    Limb 3: Genuineness Verified (Banking/Deed)
                  </label>
                </div>

                <div className="form-group form-group-full">
                  <label>Auditor Notes &amp; Legal Observations</label>
                  <textarea
                    rows={2}
                    value={formData.notes || ''}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="credits-115bbe-btn credits-115bbe-btn-secondary"
                onClick={() => setEditModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="credits-115bbe-btn credits-115bbe-btn-danger"
                onClick={handleSaveCredit}
              >
                {isEditing ? 'Save Changes' : 'Ingest Credit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
