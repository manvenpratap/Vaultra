import React, { useState, useEffect } from 'react';
import {
  Landmark,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  CreditCard,
  Building2,
  DollarSign,
  ShieldCheck,
  Edit2
} from 'lucide-react';
import {
  BankingComplianceRecord,
  BankingComplianceResponse,
  fetchBankingComplianceRecords,
  runBankingComplianceAutoAudit,
  fetchBankingComplianceDossier,
  updateBankingComplianceRecord,
  ingestBankingComplianceRecords,
  deleteBankingComplianceRecord,
  getBankingComplianceCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './BankingComplianceSieveView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

interface BankingComplianceSieveViewProps {
  pan?: string;
  fy?: string;
}

export const BankingComplianceSieveView: React.FC<BankingComplianceSieveViewProps> = ({
  pan = 'ALL',
  fy = '2025-26'
}) => {
  const [data, setData] = useState<BankingComplianceResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Dossier Modal
  const [activeDossierModal, setActiveDossierModal] = useState<string | null>(null);
  const [dossierLoading, setDossierLoading] = useState<boolean>(false);
  const [copiedDossier, setCopiedDossier] = useState<boolean>(false);

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newTxn, setNewTxn] = useState({
    pan: pan !== 'ALL' ? pan : '',
    taxpayer_name: 'Manvendra Pratap Singh',
    financial_year: fy,
    bank_name: 'HDFC BANK LIMITED',
    account_number: 'XXXX-4812',
    txn_date: new Date().toISOString().split('T')[0],
    txn_type: 'CREDIT_CARD_PAYMENT',
    amount: 150000,
    payment_mode: 'ELECTRONIC_NEFT_RTGS_UPI',
    sft_category: 'SFT_003_CREDIT_CARD',
    source_of_funds: 'Realized F&O Trading Profits',
    discrepancy_remarks: 'Settlement from trading bank account'
  });

  // Edit Source of Funds Modal
  const [editingRecord, setEditingRecord] = useState<BankingComplianceRecord | null>(null);
  const [editSourceOfFunds, setEditSourceOfFunds] = useState<string>('');
  const [editStatus, setEditStatus] = useState<string>('COMPLIANT');
  const [editRemarks, setEditRemarks] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBankingComplianceRecords({
        pan,
        financial_year: fy,
        txn_type: selectedType,
        status: selectedStatus
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load banking compliance records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, fy, selectedType, selectedStatus]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runBankingComplianceAutoAudit({ pan, financial_year: fy });
      setData(res);
      setAuditMessage(`Automated audit complete. Banking Audit Readiness Score: ${res.metrics.audit_readiness_score}%`);
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute automated compliance audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenDossier = async () => {
    setDossierLoading(true);
    setActiveDossierModal('');
    try {
      const res = await fetchBankingComplianceDossier({ pan, financial_year: fy });
      setActiveDossierModal(res.dossier_text);
    } catch (e: any) {
      notifyAppError(`Failed to load dossier: ${e.message}`);
      setActiveDossierModal(null);
    } finally {
      setDossierLoading(false);
    }
  };

  const handleCopyDossier = () => {
    if (!activeDossierModal) return;
    navigator.clipboard.writeText(activeDossierModal);
    setCopiedDossier(true);
    setTimeout(() => setCopiedDossier(false), 2500);
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestBankingComplianceRecords([newTxn]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to ingest transaction: ${e.message}`);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      await updateBankingComplianceRecord({
        txn_id: editingRecord.txn_id,
        source_of_funds: editSourceOfFunds,
        compliance_status: editStatus,
        discrepancy_remarks: editRemarks
      });
      setEditingRecord(null);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to update record: ${e.message}`);
    }
  };

  const handleDeleteRecord = async (txnId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete transaction ${txnId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteBankingComplianceRecord(txnId);
      await loadData();
    } catch (e: any) {
      notifyAppError(`Failed to delete transaction: ${e.message}`);
    }
  };

  const metrics = data?.metrics || {
    total_transactions: 0,
    audit_readiness_score: 100,
    sec269st_breaches: 0,
    potential_penalty_271da: 0,
    cumulative_credit_card_spend: 0,
    credit_card_sft_headroom: 1000000,
    cumulative_cash_deposits: 0,
    cash_deposit_sft_headroom: 1000000,
    cumulative_time_deposits: 0,
    time_deposit_sft_headroom: 1000000,
    compliant_count: 0,
    warning_count: 0,
    violation_count: 0
  };

  const records = data?.records || [];

  if (loading && !data) {
    return (
      <div className="banking-sieve-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Scanning SFT cash, credit card, and Section 271DA thresholds…
      </div>
    );
  }

  return (
    <div className="banking-sieve-container">
      {/* Top Header Row */}
      <div className="banking-header-row">
        <div className="banking-header-left">
          <div className="banking-title-badge">
            <Landmark size={13} />
            <span>SECTION 269ST &amp; SFT RULE 114E BANKING COMPLIANCE SIEVE</span>
          </div>
          <h2 className="banking-main-title">
            Section 269ST Cash Sieve &amp; High-Value SFT Banking Reconciliation
          </h2>
          <p className="banking-subtitle">
            Monitors statutory cash receipt limits under Section 269ST (₹2 Lakhs/day) to prevent 100% penalties under Section 271DA, reconciles annual credit card (SFT-003) and savings cash (SFT-005) deposits against verified trading gains, and generates CA-ready source of funds audit dossiers.
          </p>
        </div>

        <div className="banking-top-actions">
          <button
            type="button"
            className="banking-btn banking-btn-primary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing...' : 'Run Auto-Audit'}</span>
          </button>

          <button
            type="button"
            className="banking-btn banking-btn-secondary"
            onClick={handleOpenDossier}
          >
            <FileText size={13} />
            <span>Source Dossier</span>
          </button>

          <a
            href={getBankingComplianceCsvUrl(pan, fy)}
            download={`Banking_Compliance_Audit_${pan}_${fy}.csv`}
            className="banking-btn banking-btn-secondary"
          >
            <FileSpreadsheet size={13} />
            <span>Export CA CSV</span>
          </a>

          <button
            type="button"
            className="banking-btn banking-btn-accent"
            onClick={() => setShowIngestModal(true)}
          >
            <PlusCircle size={13} />
            <span>Ingest Transaction</span>
          </button>
        </div>
      </div>

      {auditMessage && (
        <div className="banking-banner banking-banner-success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
        </div>
      )}

      {error && (
        <div className="banking-banner banking-banner-danger">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Metric Cards */}
      <div className="banking-metrics-grid">
        {/* Card 1: Audit Readiness Score */}
        <div className="banking-card">
          <div className="banking-card-header">
            <span className="banking-card-label">Audit Readiness Score</span>
            <ShieldCheck size={16} className={metrics.audit_readiness_score >= 80 ? 'text-green' : 'text-amber'} />
          </div>
          <div className="banking-card-value-row">
            <span className={`banking-card-value ${metrics.audit_readiness_score >= 80 ? 'text-green' : 'text-amber'}`}>
              {metrics.audit_readiness_score.toFixed(1)}%
            </span>
          </div>
          <div className="banking-progress-track">
            <div
              className={`banking-progress-fill ${metrics.audit_readiness_score >= 80 ? 'bg-green' : 'bg-amber'}`}
              style={{ width: `${Math.min(100, Math.max(5, metrics.audit_readiness_score))}%` }}
            />
          </div>
          <span className="banking-card-subtext">
            {metrics.compliant_count} Compliant | {metrics.warning_count} SFT Warnings | {metrics.violation_count} Violations
          </span>
        </div>

        {/* Card 2: Section 269ST Breaches & 271DA Penalty Risk */}
        <div className="banking-card">
          <div className="banking-card-header">
            <span className="banking-card-label">Sec 269ST Cash Risk (100% Penalty)</span>
            <AlertTriangle size={16} className={metrics.sec269st_breaches > 0 ? 'text-red' : 'text-green'} />
          </div>
          <div className="banking-card-value-row">
            <span className={`banking-card-value ${metrics.sec269st_breaches > 0 ? 'text-red' : 'text-green'}`}>
              {formatCurrency(metrics.potential_penalty_271da)}
            </span>
          </div>
          <span className="banking-card-subtext">
            {metrics.sec269st_breaches === 0
              ? 'Zero cash receipts >= ₹2L. 100% Section 271DA safe.'
              : `${metrics.sec269st_breaches} breach(es) detected under Section 269ST.`}
          </span>
        </div>

        {/* Card 3: Credit Card Spend vs SFT-003 */}
        <div className="banking-card">
          <div className="banking-card-header">
            <span className="banking-card-label">Credit Card Spend (SFT-003)</span>
            <CreditCard size={16} className="text-cyan" />
          </div>
          <div className="banking-card-value-row">
            <span className="banking-card-value text-cyan">
              {formatCurrency(metrics.cumulative_credit_card_spend)}
            </span>
            <span className="banking-limit-badge">₹10L SFT Threshold</span>
          </div>
          <div className="banking-progress-track">
            <div
              className="banking-progress-fill bg-cyan"
              style={{ width: `${Math.min(100, (metrics.cumulative_credit_card_spend / 1000000) * 100)}%` }}
            />
          </div>
          <span className="banking-card-subtext">
            Headroom: {formatCurrency(metrics.credit_card_sft_headroom)} before AIS SFT-003 reporting
          </span>
        </div>

        {/* Card 4: Savings Cash Deposits vs SFT-005 */}
        <div className="banking-card">
          <div className="banking-card-header">
            <span className="banking-card-label">Savings Cash Inflow (SFT-005)</span>
            <DollarSign size={16} className="text-purple" />
          </div>
          <div className="banking-card-value-row">
            <span className="banking-card-value text-purple">
              {formatCurrency(metrics.cumulative_cash_deposits)}
            </span>
            <span className="banking-limit-badge">₹10L SFT Limit</span>
          </div>
          <div className="banking-progress-track">
            <div
              className="banking-progress-fill bg-purple"
              style={{ width: `${Math.min(100, (metrics.cumulative_cash_deposits / 1000000) * 100)}%` }}
            />
          </div>
          <span className="banking-card-subtext">
            Headroom: {formatCurrency(metrics.cash_deposit_sft_headroom)} before AIS SFT-005 reporting
          </span>
        </div>
      </div>

      {/* Filter Row */}
      <div className="banking-filter-bar">
        <div className="banking-filter-group">
          <label htmlFor="txn-type-select">Transaction Type:</label>
          <select
            id="txn-type-select"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="banking-select"
          >
            <option value="ALL">All Types</option>
            <option value="CREDIT_CARD_PAYMENT">Credit Card Payment</option>
            <option value="CASH_DEPOSIT">Cash Deposit</option>
            <option value="TIME_DEPOSIT_FD">Time Deposit (FD)</option>
            <option value="HIGH_VALUE_TRANSFER">High Value Transfer</option>
          </select>
        </div>

        <div className="banking-filter-group">
          <label htmlFor="status-select">Compliance Status:</label>
          <select
            id="status-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="banking-select"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLIANT">Compliant</option>
            <option value="NEARING_SFT_THRESHOLD">Nearing SFT Threshold</option>
            <option value="POTENTIAL_VIOLATION">Potential Violation</option>
          </select>
        </div>
      </div>

      {/* Table Section */}
      <div className="banking-table-wrapper">
        {loading ? (
          <div className="banking-loading-state">
            <RefreshCw size={24} className="spin text-cyan" />
            <span>Auditing high-value banking and credit card cashflows...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="banking-empty-state">
            <Building2 size={32} className="text-secondary" />
            <span>No banking transactions matching filter criteria.</span>
          </div>
        ) : (
          <table className="banking-table">
            <thead>
              <tr>
                <th>Txn ID</th>
                <th>Date &amp; Account</th>
                <th>Type &amp; Mode</th>
                <th>Amount (₹)</th>
                <th>SFT Category</th>
                <th>Declared Source of Funds</th>
                <th>Status &amp; Risk</th>
                <th>Remarks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => {
                const isViolation = r.compliance_status === 'POTENTIAL_VIOLATION' || r.sec269st_violation;
                const isWarning = r.compliance_status === 'NEARING_SFT_THRESHOLD';

                return (
                  <tr key={r.txn_id} className={isViolation ? 'row-violation' : isWarning ? 'row-warning' : ''}>
                    <td className="font-mono text-cyan">{r.txn_id}</td>
                    <td>
                      <div className="font-semibold">{r.txn_date}</div>
                      <div className="text-secondary text-xs">{r.bank_name} ({r.account_number})</div>
                    </td>
                    <td>
                      <span className="badge-type">{r.txn_type.replace(/_/g, ' ')}</span>
                      <div className="text-secondary text-xs mt-0.5">{r.payment_mode}</div>
                    </td>
                    <td className="font-mono font-bold text-right">
                      {formatCurrency(r.amount)}
                    </td>
                    <td>
                      <span className="badge-sft">{r.sft_category}</span>
                    </td>
                    <td className="source-funds-cell">
                      <span className="source-funds-text">{r.source_of_funds}</span>
                    </td>
                    <td>
                      {isViolation ? (
                        <span className="badge-status badge-violation">
                          <AlertTriangle size={11} />
                          <span>Sec 269ST Breach (100% 271DA Risk)</span>
                        </span>
                      ) : isWarning ? (
                        <span className="badge-status badge-warning">
                          <AlertTriangle size={11} />
                          <span>Nearing SFT Limit</span>
                        </span>
                      ) : (
                        <span className="badge-status badge-compliant">
                          <CheckCircle2 size={11} />
                          <span>Compliant</span>
                        </span>
                      )}
                    </td>
                    <td className="remarks-cell text-secondary text-xs">
                      {r.discrepancy_remarks || '-'}
                    </td>
                    <td>
                      <div className="action-buttons-cell">
                        <button
                          type="button"
                          className="table-icon-btn text-cyan"
                          title="Edit Source of Funds"
                          onClick={() => {
                            setEditingRecord(r);
                            setEditSourceOfFunds(r.source_of_funds);
                            setEditStatus(r.compliance_status);
                            setEditRemarks(r.discrepancy_remarks || '');
                          }}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="table-icon-btn text-red"
                          title="Delete Transaction"
                          onClick={() => handleDeleteRecord(r.txn_id)}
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

      {/* Compliance Dossier Modal */}
      {activeDossierModal !== null && (
        <div role="presentation" className="banking-modal-overlay" onClick={() => setActiveDossierModal(null)}>
          <div role="presentation" className="banking-modal-card dossier-modal" onClick={(e) => e.stopPropagation()}>
            <div className="banking-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-cyan" />
                <h3 className="text-base font-bold text-white">
                  Section 269ST &amp; SFT Source of Funds Dossier
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="banking-btn banking-btn-secondary"
                  onClick={handleCopyDossier}
                >
                  {copiedDossier ? <Check size={13} className="text-green" /> : <Copy size={13} />}
                  <span>{copiedDossier ? 'Copied' : 'Copy Dossier'}</span>
                </button>
                <button
                  type="button"
                  className="banking-modal-close"
                  onClick={() => setActiveDossierModal(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="banking-modal-body">
              {dossierLoading ? (
                <div className="banking-loading-state">
                  <RefreshCw size={24} className="spin text-cyan" />
                  <span>Drafting statutory compliance dossier...</span>
                </div>
              ) : (
                <pre className="dossier-pre">{activeDossierModal}</pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRecord && (
        <div role="presentation" className="banking-modal-overlay" onClick={() => setEditingRecord(null)}>
          <div role="presentation" className="banking-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="banking-modal-header">
              <h3 className="text-base font-bold text-white">
                Edit Source of Funds &amp; Compliance Status ({editingRecord.txn_id})
              </h3>
              <button
                type="button"
                className="banking-modal-close"
                onClick={() => setEditingRecord(null)}
              >
                ✕
              </button>
            </div>
            <div className="banking-modal-body flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Declared Source of Funds:</label>
                <textarea
                  className="banking-input w-full"
                  rows={2}
                  value={editSourceOfFunds}
                  onChange={(e) => setEditSourceOfFunds(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Compliance Status:</label>
                <select
                  className="banking-select w-full"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                >
                  <option value="COMPLIANT">COMPLIANT</option>
                  <option value="NEARING_SFT_THRESHOLD">NEARING_SFT_THRESHOLD</option>
                  <option value="POTENTIAL_VIOLATION">POTENTIAL_VIOLATION</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Auditor Remarks / Defense Notes:</label>
                <textarea
                  className="banking-input w-full"
                  rows={2}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  className="banking-btn banking-btn-secondary"
                  onClick={() => setEditingRecord(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="banking-btn banking-btn-primary"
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
        <div role="presentation" className="banking-modal-overlay" onClick={() => setShowIngestModal(false)}>
          <div role="presentation" className="banking-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="banking-modal-header">
              <h3 className="text-base font-bold text-white">Ingest Banking or Credit Card Transaction</h3>
              <button
                type="button"
                className="banking-modal-close"
                onClick={() => setShowIngestModal(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleIngestSubmit} className="banking-modal-body flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Date:</label>
                  <input
                    type="date"
                    required
                    className="banking-input w-full"
                    value={newTxn.txn_date}
                    onChange={(e) => setNewTxn({ ...newTxn, txn_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Bank Name:</label>
                  <input
                    type="text"
                    required
                    className="banking-input w-full"
                    value={newTxn.bank_name}
                    onChange={(e) => setNewTxn({ ...newTxn, bank_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Account Number / Card Last 4:</label>
                  <input
                    type="text"
                    required
                    className="banking-input w-full"
                    value={newTxn.account_number}
                    onChange={(e) => setNewTxn({ ...newTxn, account_number: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Amount (INR):</label>
                  <input
                    type="number"
                    required
                    min={1}
                    className="banking-input w-full"
                    value={newTxn.amount}
                    onChange={(e) => setNewTxn({ ...newTxn, amount: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Transaction Type:</label>
                  <select
                    className="banking-select w-full"
                    value={newTxn.txn_type}
                    onChange={(e) => setNewTxn({ ...newTxn, txn_type: e.target.value })}
                  >
                    <option value="CREDIT_CARD_PAYMENT">Credit Card Payment</option>
                    <option value="CASH_DEPOSIT">Cash Deposit</option>
                    <option value="TIME_DEPOSIT_FD">Time Deposit (FD)</option>
                    <option value="HIGH_VALUE_TRANSFER">High Value Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1">Payment Mode:</label>
                  <select
                    className="banking-select w-full"
                    value={newTxn.payment_mode}
                    onChange={(e) => setNewTxn({ ...newTxn, payment_mode: e.target.value })}
                  >
                    <option value="ELECTRONIC_NEFT_RTGS_UPI">Electronic (NEFT/RTGS/UPI)</option>
                    <option value="CASH">Cash</option>
                    <option value="ACCOUNT_PAYEE_CHEQUE">Account Payee Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-secondary block mb-1">Declared Source of Funds:</label>
                <input
                  type="text"
                  required
                  className="banking-input w-full"
                  value={newTxn.source_of_funds}
                  onChange={(e) => setNewTxn({ ...newTxn, source_of_funds: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  className="banking-btn banking-btn-secondary"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="banking-btn banking-btn-accent"
                >
                  Ingest Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
