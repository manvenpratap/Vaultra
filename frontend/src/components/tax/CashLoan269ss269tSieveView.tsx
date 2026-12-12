import React, { useState, useEffect } from 'react';
import {
  Banknote,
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
  Scale,
  Landmark
} from 'lucide-react';
import {
  CashLoan269ss269tTransaction,
  CashLoanResponse,
  CashLoanAuditFinding,
  fetchCashLoan269ss269tList,
  runCashLoan269ss269tAutoAudit,
  fetchCashLoan269ss269tMemorandum,
  updateCashLoan269ss269tTransaction,
  ingestCashLoan269ss269tTransaction,
  deleteCashLoan269ss269tTransaction,
  getCashLoan269ss269tCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './CashLoan269ss269tSieveView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

export const CashLoan269ss269tSieveView: React.FC = () => {
  const [data, setData] = useState<CashLoanResponse | null>(null);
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

  // Add / Edit Modal
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [formData, setFormData] = useState<Partial<CashLoan269ss269tTransaction>>({
    txn_id: '',
    transaction_date: new Date().toISOString().split('T')[0],
    transaction_type: 'ACCEPTANCE_LOAN',
    statutory_section: 'Section 269SS',
    party_name: '',
    party_pan: '',
    party_relationship: 'Third Party / Associate',
    transaction_amount_inr: 0,
    payment_mode: 'ACCOUNT_PAYEE_CHEQUE',
    bank_name: '',
    cheque_or_utr_no: '',
    is_account_payee: true,
    form_3cd_clause: 'Clause 31(a)',
    reasonable_cause_invoked: false,
    reasonable_cause_grounds: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCashLoan269ss269tList();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Section 269SS/269T audit ledger');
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
      const res = await runCashLoan269ss269tAutoAudit();
      await loadData();
      setStatusMessage(`Audit complete: ${res.findings_count || 0} statutory contraventions & reasonable cause pleas evaluated`);
    } catch (err: any) {
      setError(err.message || 'Failed to run 269SS/269T audit');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemo = async (txnId: string = 'ALL') => {
    setMemoModalOpen(true);
    setMemoLoading(true);
    setCopiedMemo(false);
    try {
      const res = await fetchCashLoan269ss269tMemorandum(txnId);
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
      txn_id: `TXN-269-${Date.now().toString().slice(-6)}`,
      transaction_date: new Date().toISOString().split('T')[0],
      transaction_type: 'ACCEPTANCE_LOAN',
      statutory_section: 'Section 269SS',
      party_name: '',
      party_pan: '',
      party_relationship: 'Third Party / Associate',
      transaction_amount_inr: 0,
      payment_mode: 'ACCOUNT_PAYEE_CHEQUE',
      bank_name: '',
      cheque_or_utr_no: '',
      is_account_payee: true,
      form_3cd_clause: 'Clause 31(a)',
      reasonable_cause_invoked: false,
      reasonable_cause_grounds: '',
      notes: '',
    });
    setEditModalOpen(true);
  };

  const handleOpenEditModal = (txn: CashLoan269ss269tTransaction) => {
    setIsEditing(true);
    setFormData({ ...txn });
    setEditModalOpen(true);
  };

  const handleSaveTransaction = async () => {
    try {
      if (isEditing) {
        await updateCashLoan269ss269tTransaction(formData as any);
        setStatusMessage(`Transaction '${formData.txn_id}' updated successfully.`);
      } else {
        await ingestCashLoan269ss269tTransaction(formData);
        setStatusMessage(`New transaction '${formData.txn_id}' ingested into Section 269SS/269T ledger.`);
      }
      setEditModalOpen(false);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to save transaction: ${err.message}`);
    }
  };

  const handleDeleteTransaction = async (txnId: string) => {
    if (!(await requestAppConfirm(`Delete transaction '${txnId}' from the Section 269SS/269T ledger?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) {
      return;
    }
    try {
      await deleteCashLoan269ss269tTransaction(txnId);
      setStatusMessage(`Transaction '${txnId}' deleted.`);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to delete transaction: ${err.message}`);
    }
  };

  const summary = data?.summary;
  const txns = data?.transactions || [];
  const findings = data?.audit_findings || [];

  return (
    <div className="cash-loan-container">
      {/* Header */}
      <div className="cash-loan-header">
        <div className="cash-loan-title-area">
          <h2>
            <Banknote size={26} />
            Section 269SS &amp; Section 269T Cash Loan / Deposit Prohibition &amp; 100% Penalty Sieve
          </h2>
          <p className="cash-loan-subtitle">
            Forensic compliance auditor enforcing statutory prohibitions under Section 269SS (accepting loans/deposits $\ge ₹20,000$ in cash) and Section 269T (repaying loans/deposits $\ge ₹20,000$ in cash), tracking 100% mandatory penalties under Section 271D &amp; Section 271E, and compiling Form 3CD Clause 31 audit dockets with Section 273B reasonable cause safeguards.
          </p>
        </div>
        <div className="cash-loan-actions">
          <button
            className="cash-loan-btn cash-loan-btn-secondary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={15} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>
          <button
            className="cash-loan-btn cash-loan-btn-warning"
            onClick={() => handleOpenMemo('ALL')}
          >
            <FileText size={15} />
            Form 3CD Clause 31 Memo
          </button>
          <button
            className="cash-loan-btn cash-loan-btn-success"
            onClick={handleOpenAddModal}
          >
            <PlusCircle size={15} />
            Ingest Transaction
          </button>
          <a
            className="cash-loan-btn cash-loan-btn-secondary"
            href={getCashLoan269ss269tCsvUrl()}
            download="Form_3CD_Clause_31_Cash_Loans_Ledger.csv"
          >
            <Download size={15} />
            Export CSV
          </a>
        </div>
      </div>

      {/* Status Messages */}
      {statusMessage && (
        <div className="cash-loan-banner cash-loan-banner-succ">
          <Check size={18} />
          <span>{statusMessage}</span>
        </div>
      )}
      {error && (
        <div className="cash-loan-banner cash-loan-banner-crit">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
          <RefreshCw size={28} className="spin" style={{ margin: '0 auto 12px auto' }} />
          <div>Evaluating Section 269SS &amp; 269T compliance and Section 271D/271E 100% penalties...</div>
        </div>
      ) : (
        <>
          {/* Summary KPI Cards Grid */}
          {summary && (
            <div className="cash-loan-summary-grid">
              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Total Audited Loans &amp; Deposits</div>
                <div className="cash-loan-card-value">{formatCurrency(summary.total_txns_amount_inr)}</div>
                <div className="cash-loan-card-sub">{summary.total_txns_count} transactions across acceptances &amp; repayments</div>
              </div>

              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Compliant Banking Mode</div>
                <div className="cash-loan-card-value" style={{ color: '#34d399' }}>
                  {formatCurrency(summary.compliant_amount_inr)}
                </div>
                <div className="cash-loan-card-sub">
                  {summary.audit_compliance_score}% compliance ({summary.compliant_count} transactions via account payee/ECS)
                </div>
              </div>

              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Unmitigated Contraventions</div>
                <div className="cash-loan-card-value" style={{ color: summary.contravention_amount_inr > 0 ? '#f87171' : '#f8fafc' }}>
                  {formatCurrency(summary.contravention_amount_inr)}
                </div>
                <div className="cash-loan-card-sub">
                  {summary.contravention_count} transactions violating Section 269SS/269T
                </div>
              </div>

              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Sec 273B Reasonable Cause Defended</div>
                <div className="cash-loan-card-value" style={{ color: '#38bdf8' }}>
                  {formatCurrency(summary.defended_amount_inr)}
                </div>
                <div className="cash-loan-card-sub">
                  {summary.defended_count} transactions backed by medical / banking exigencies
                </div>
              </div>

              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Sec 271D Penalty (100% Acceptances)</div>
                <div className="cash-loan-card-value" style={{ color: summary.total_penalty_271d_inr > 0 ? '#f59e0b' : '#f8fafc' }}>
                  {formatCurrency(summary.total_penalty_271d_inr)}
                </div>
                <div className="cash-loan-card-sub">Mandatory penalty imposable by JCIT u/s 271D</div>
              </div>

              <div className="cash-loan-card">
                <div className="cash-loan-card-label">Sec 271E Penalty (100% Repayments)</div>
                <div className="cash-loan-card-value" style={{ color: summary.total_penalty_271e_inr > 0 ? '#ef4444' : '#f8fafc' }}>
                  {formatCurrency(summary.total_penalty_271e_inr)}
                </div>
                <div className="cash-loan-card-sub">Mandatory penalty imposable by JCIT u/s 271E</div>
              </div>
            </div>
          )}

          {/* Audit Findings Alert Box */}
          {findings.length > 0 && (
            <div className="cash-loan-findings-box">
              <div className="cash-loan-findings-header">
                <h3>
                  <AlertTriangle size={18} color="#f59e0b" />
                  Statutory Contraventions &amp; Form 3CD Audit Discrepancies ({findings.length})
                </h3>
              </div>
              <div className="cash-loan-findings-list">
                {findings.map((f: CashLoanAuditFinding) => (
                  <div
                    key={f.finding_id}
                    className={`cash-loan-finding-card ${f.severity === 'CRITICAL' ? 'finding-crit' : 'finding-warn'}`}
                  >
                    <div>
                      <div className="finding-title">{f.title}</div>
                      <div className="finding-desc">{f.description}</div>
                      <div className="finding-action">Action Mandate: {f.action_required}</div>
                      <div className="finding-ref">Statutory Ref: {f.statutory_ref}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Master Transaction Table */}
          <div className="cash-loan-table-wrapper">
            <div className="cash-loan-table-header">
              <h3>
                <Landmark size={18} />
                Form 3CD Clause 31 Audit Ledger (Section 269SS &amp; 269T)
              </h3>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                ₹20,000 Statutory Limit | 100% Penalty u/s 271D &amp; 271E
              </span>
            </div>
            <div className="cash-loan-table-responsive">
              <table className="cash-loan-table">
                <thead>
                  <tr>
                    <th>Txn ID &amp; Date</th>
                    <th>Type &amp; Section</th>
                    <th>Counterparty Name &amp; PAN</th>
                    <th>Payment Mode &amp; Ref</th>
                    <th>Account Payee?</th>
                    <th>Amount (INR)</th>
                    <th>Form 3CD Clause</th>
                    <th>Status</th>
                    <th>100% Penalty Exposure</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {txns.map((t: CashLoan269ss269tTransaction) => {
                    const isCompliant = t.status === 'COMPLIANT_PRESCRIBED_MODE' || t.status === 'JOURNAL_ENTRY_DEFENDED';
                    const isDefended = t.status === 'REASONABLE_CAUSE_DEFENDED';
                    return (
                      <tr key={t.txn_id}>
                        <td>
                          <div style={{ fontWeight: 600, color: '#f8fafc' }}>{t.txn_id}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.transaction_date}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.transaction_type.replace(/_/g, ' ')}</div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{t.statutory_section}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{t.party_name}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            PAN: {t.party_pan} | {t.party_relationship}
                          </div>
                        </td>
                        <td>
                          <div>{t.payment_mode.replace(/_/g, ' ')}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {t.bank_name} | Ref: {t.cheque_or_utr_no}
                          </div>
                        </td>
                        <td>
                          {t.is_account_payee ? (
                            <span style={{ color: '#34d399', fontWeight: 600 }}>Yes (A/c Payee)</span>
                          ) : (
                            <span style={{ color: '#f87171', fontWeight: 600 }}>No (Breach)</span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{formatCurrency(t.transaction_amount_inr)}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500, color: '#94a3b8' }}>{t.form_3cd_clause}</div>
                        </td>
                        <td>
                          {isCompliant && (
                            <span className="cash-loan-badge badge-compliant">
                              <Check size={11} />
                              Compliant
                            </span>
                          )}
                          {isDefended && (
                            <span className="cash-loan-badge badge-defended">
                              <Scale size={11} />
                              Sec 273B Defended
                            </span>
                          )}
                          {!isCompliant && !isDefended && (
                            <span className="cash-loan-badge badge-contravention">
                              <AlertTriangle size={11} />
                              100% Contravention
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: isCompliant || isDefended ? '#64748b' : '#ef4444' }}>
                            {formatCurrency(t.total_penalty_exposure_inr || 0)}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="cash-loan-icon-btn"
                              title="Generate Form 3CD Memo"
                              onClick={() => handleOpenMemo(t.txn_id)}
                            >
                              <FileText size={14} />
                            </button>
                            <button
                              className="cash-loan-icon-btn"
                              title="Edit Transaction"
                              onClick={() => handleOpenEditModal(t)}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              className="cash-loan-icon-btn cash-loan-icon-btn-danger"
                              title="Delete Transaction"
                              onClick={() => handleDeleteTransaction(t.txn_id)}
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
        <div role="presentation" className="cash-loan-modal-overlay" onClick={() => setMemoModalOpen(false)}>
          <div role="presentation" className="cash-loan-modal" onClick={e => e.stopPropagation()}>
            <div className="cash-loan-modal-header">
              <h3>
                <Scale size={20} />
                {memoTitle || 'Form 3CD Clause 31 Audit Docket'}
              </h3>
              <button className="cash-loan-icon-btn" onClick={() => setMemoModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="cash-loan-modal-body">
              {memoLoading ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                  <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto' }} />
                  Compiling Form 3CD Clause 31 audit docket and JCIT defense memorandum...
                </div>
              ) : (
                <div className="cash-loan-memo-box">{memoText}</div>
              )}
            </div>
            <div className="cash-loan-modal-footer">
              <button
                className="cash-loan-btn cash-loan-btn-warning"
                onClick={handleCopyMemo}
                disabled={memoLoading}
              >
                {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                {copiedMemo ? 'Copied to Clipboard!' : 'Copy to Clipboard'}
              </button>
              <button
                className="cash-loan-btn cash-loan-btn-secondary"
                onClick={() => setMemoModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Transaction Modal */}
      {editModalOpen && (
        <div role="presentation" className="cash-loan-modal-overlay" onClick={() => setEditModalOpen(false)}>
          <div role="presentation" className="cash-loan-modal" onClick={e => e.stopPropagation()}>
            <div className="cash-loan-modal-header">
              <h3>
                <Banknote size={20} />
                {isEditing ? `Edit Loan / Deposit Transaction (${formData.txn_id})` : 'Ingest New Loan / Deposit Transaction'}
              </h3>
              <button className="cash-loan-icon-btn" onClick={() => setEditModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="cash-loan-modal-body">
              <div className="cash-loan-form-grid">
                <div className="cash-loan-form-group">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    value={formData.transaction_date}
                    onChange={e => setFormData({ ...formData, transaction_date: e.target.value })}
                  />
                </div>

                <div className="cash-loan-form-group">
                  <label>Transaction Amount (INR)</label>
                  <input
                    type="number"
                    step="500"
                    value={formData.transaction_amount_inr}
                    onChange={e => setFormData({ ...formData, transaction_amount_inr: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="cash-loan-form-group">
                  <label>Transaction Type</label>
                  <select
                    value={formData.transaction_type}
                    onChange={e => {
                      const ttype = e.target.value;
                      const sec = ttype.includes('ACCEPTANCE') ? 'Section 269SS' : 'Section 269T';
                      const clause = ttype.includes('ACCEPTANCE') ? 'Clause 31(a)' : 'Clause 31(c)';
                      setFormData({
                        ...formData,
                        transaction_type: ttype,
                        statutory_section: sec,
                        form_3cd_clause: clause
                      });
                    }}
                  >
                    <option value="ACCEPTANCE_LOAN">Acceptance of Loan / Deposit (Sec 269SS)</option>
                    <option value="REPAYMENT_LOAN">Repayment of Loan / Deposit (Sec 269T)</option>
                  </select>
                </div>

                <div className="cash-loan-form-group">
                  <label>Payment Mode</label>
                  <select
                    value={formData.payment_mode}
                    onChange={e => {
                      const mode = e.target.value;
                      const isAp = mode === 'ACCOUNT_PAYEE_CHEQUE' || mode === 'ELECTRONIC_CLEARING';
                      setFormData({
                        ...formData,
                        payment_mode: mode,
                        is_account_payee: isAp
                      });
                    }}
                  >
                    <option value="ACCOUNT_PAYEE_CHEQUE">Account Payee Cheque / Draft</option>
                    <option value="ELECTRONIC_CLEARING">Electronic Clearing (RTGS / NEFT / IMPS / UPI)</option>
                    <option value="CASH">Cash (Violates Section 269SS/269T if ≥ ₹20,000)</option>
                    <option value="BEARER_CHEQUE">Bearer Cheque (Violates Section 269SS/269T)</option>
                    <option value="JOURNAL_ENTRY_SETTLEMENT">Journal Entry Settlement (Book Adjustment)</option>
                  </select>
                </div>

                <div className="cash-loan-form-group">
                  <label>Counterparty Name</label>
                  <input
                    type="text"
                    value={formData.party_name}
                    onChange={e => setFormData({ ...formData, party_name: e.target.value })}
                    placeholder="e.g. Rohan Gupta"
                  />
                </div>

                <div className="cash-loan-form-group">
                  <label>Counterparty PAN</label>
                  <input
                    type="text"
                    value={formData.party_pan}
                    onChange={e => setFormData({ ...formData, party_pan: e.target.value.toUpperCase() })}
                    placeholder="e.g. ABCPG4412K"
                  />
                </div>

                <div className="cash-loan-form-group">
                  <label>Relationship / Commercial Context</label>
                  <input
                    type="text"
                    value={formData.party_relationship}
                    onChange={e => setFormData({ ...formData, party_relationship: e.target.value })}
                    placeholder="e.g. Business Associate, HUF, Sub-broker"
                  />
                </div>

                <div className="cash-loan-form-group">
                  <label>Bank Name &amp; Cheque / UTR Ref</label>
                  <input
                    type="text"
                    value={formData.cheque_or_utr_no}
                    onChange={e => setFormData({ ...formData, cheque_or_utr_no: e.target.value })}
                    placeholder="e.g. HDFC Bank - CHQ 881902"
                  />
                </div>

                <div className="cash-loan-form-group-full" style={{ display: 'flex', gap: 24, padding: '8px 0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.is_account_payee}
                      onChange={e => setFormData({ ...formData, is_account_payee: e.target.checked })}
                    />
                    Instrument Has &apos;Account Payee&apos; Crossing
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.reasonable_cause_invoked}
                      onChange={e => setFormData({ ...formData, reasonable_cause_invoked: e.target.checked })}
                    />
                    Invoke Section 273B Reasonable Cause (Emergency Defense)
                  </label>
                </div>

                {formData.reasonable_cause_invoked && (
                  <div className="cash-loan-form-group cash-loan-form-group-full">
                    <label style={{ color: '#f59e0b' }}>Section 273B Reasonable Cause Grounds &amp; Evidentiary Narration</label>
                    <textarea
                      rows={2}
                      value={formData.reasonable_cause_grounds || ''}
                      onChange={e => setFormData({ ...formData, reasonable_cause_grounds: e.target.value })}
                      placeholder="Detail hospital emergency, bank strike, or urgent commercial exigency backed by contemporaneous documents."
                    />
                  </div>
                )}

                <div className="cash-loan-form-group cash-loan-form-group-full">
                  <label>Auditor Notes &amp; Form 3CD Remarks</label>
                  <textarea
                    rows={2}
                    value={formData.notes || ''}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="cash-loan-modal-footer">
              <button
                className="cash-loan-btn cash-loan-btn-secondary"
                onClick={() => setEditModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="cash-loan-btn cash-loan-btn-warning"
                onClick={handleSaveTransaction}
              >
                {isEditing ? 'Save Changes' : 'Ingest Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
