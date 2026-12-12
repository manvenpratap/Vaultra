import React, { useState, useEffect } from 'react';
import {
  Globe,
  ShieldCheck,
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
  Coins
} from 'lucide-react';
import {
  ForeignRetirementAccount,
  ForeignRetirementResponse,
  ForeignRetirementAuditFinding,
  fetchForeignRetirement89AList,
  runForeignRetirement89AAutoAudit,
  fetchForeignRetirement89AMemorandum,
  updateForeignRetirement89AAccount,
  ingestForeignRetirement89AAccount,
  deleteForeignRetirement89AAccount,
  getForeignRetirement89ACsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './ForeignRetirement89ASieveView.css';
import { requestAppConfirm, notifyAppError } from '../../context/AppModalContext';

export const ForeignRetirement89ASieveView: React.FC = () => {
  const [data, setData] = useState<ForeignRetirementResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Memorandum Modal
  const [memoModalOpen, setMemoModalOpen] = useState<boolean>(false);
  const [memoDocType, setMemoDocType] = useState<'10EE' | '67'>('10EE');
  const [memoTitle, setMemoTitle] = useState<string>('');
  const [memoText, setMemoText] = useState<string>('');
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Add / Edit Account Modal
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [formData, setFormData] = useState<Partial<ForeignRetirementAccount>>({
    account_id: '',
    account_name: '',
    country_code: 'USA',
    country_name: 'United States of America',
    plan_type: '401(k)',
    custodian: '',
    account_number: '',
    year_opened: new Date().getFullYear().toString(),
    form_10ee_status: 'EXERCISED',
    form_10ee_ack_number: '',
    form_10ee_filing_date: '',
    currency: 'USD',
    exchange_rate_sbi_ttbr: 84.50,
    closing_balance_foreign: 0,
    annual_accrual_income_foreign: 0,
    current_year_distribution_foreign: 0,
    foreign_tax_withheld_foreign: 0,
    schedule_fa_table: 'Table B (Depository/Custodian)',
    schedule_fa_reported: true,
    form_67_required: false,
    form_67_status: 'NOT_APPLICABLE',
    form_67_ack_number: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchForeignRetirement89AList();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load Foreign Retirement 89A ledger');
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
      const res = await runForeignRetirement89AAutoAudit();
      await loadData();
      setStatusMessage(`Audit complete: ${res.findings_count || 0} statutory discrepancies identified`);
    } catch (err: any) {
      setError(err.message || 'Failed to execute auto-audit');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemo = async (type: '10EE' | '67') => {
    setMemoDocType(type);
    setMemoModalOpen(true);
    setMemoLoading(true);
    setCopiedMemo(false);
    try {
      const res = await fetchForeignRetirement89AMemorandum(type);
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
      account_id: `FRA-US-${Date.now().toString().slice(-6)}`,
      account_name: '',
      country_code: 'USA',
      country_name: 'United States of America',
      plan_type: '401(k)',
      custodian: '',
      account_number: '',
      year_opened: new Date().getFullYear().toString(),
      form_10ee_status: 'EXERCISED',
      form_10ee_ack_number: '',
      form_10ee_filing_date: '',
      currency: 'USD',
      exchange_rate_sbi_ttbr: 84.50,
      closing_balance_foreign: 0,
      annual_accrual_income_foreign: 0,
      current_year_distribution_foreign: 0,
      foreign_tax_withheld_foreign: 0,
      schedule_fa_table: 'Table B (Depository/Custodian)',
      schedule_fa_reported: true,
      form_67_required: false,
      form_67_status: 'NOT_APPLICABLE',
      form_67_ack_number: '',
      notes: '',
    });
    setEditModalOpen(true);
  };

  const handleOpenEditModal = (acc: ForeignRetirementAccount) => {
    setIsEditing(true);
    setFormData({ ...acc });
    setEditModalOpen(true);
  };

  const handleSaveAccount = async () => {
    try {
      if (isEditing) {
        await updateForeignRetirement89AAccount(formData as any);
        setStatusMessage(`Account '${formData.account_name}' updated successfully.`);
      } else {
        await ingestForeignRetirement89AAccount(formData);
        setStatusMessage(`New account '${formData.account_name}' ingested into statutory ledger.`);
      }
      setEditModalOpen(false);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to save account: ${err.message}`);
    }
  };

  const handleDeleteAccount = async (accId: string, accName: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to delete foreign retirement account '${accName}' (${accId})?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) {
      return;
    }
    try {
      await deleteForeignRetirement89AAccount(accId);
      setStatusMessage(`Account '${accName}' deleted.`);
      await loadData();
    } catch (err: any) {
      notifyAppError(`Failed to delete account: ${err.message}`);
    }
  };

  const handleCountryChange = (cCode: string) => {
    let name = 'United States of America';
    let cur = 'USD';
    let rate = 84.50;
    let defPlan = '401(k)';

    if (cCode === 'UK') {
      name = 'United Kingdom';
      cur = 'GBP';
      rate = 108.20;
      defPlan = 'SIPP';
    } else if (cCode === 'CAN') {
      name = 'Canada';
      cur = 'CAD';
      rate = 61.80;
      defPlan = 'RRSP';
    } else if (cCode === 'AUS') {
      name = 'Australia';
      cur = 'AUD';
      rate = 55.40;
      defPlan = 'Superannuation Fund';
    }

    setFormData(prev => ({
      ...prev,
      country_code: cCode,
      country_name: name,
      currency: cur,
      exchange_rate_sbi_ttbr: rate,
      plan_type: defPlan
    }));
  };

  const summary = data?.summary;
  const accounts = data?.accounts || [];
  const findings = data?.audit_findings || [];

  return (
    <div className="foreign-ret-container">
      {/* Header */}
      <div className="foreign-ret-header">
        <div className="foreign-ret-title-area">
          <h2>
            <Globe size={26} />
            Section 89A Foreign Retirement Accounts & Form 67 DTAA FTC Sieve
          </h2>
          <p className="foreign-ret-subtitle">
            Statutory tax relief engine under Section 89A read with Rule 21AAA (Form 10-EE tax deferral on 401(k), IRA, SIPP, RRSP, and Superannuation accruals until distribution), Rule 128 Form 67 foreign tax credit (FTC) capping under DTAA, and Rule 115 SBI TTBR currency conversion.
          </p>
        </div>
        <div className="foreign-ret-actions">
          <button
            className="foreign-ret-btn foreign-ret-btn-secondary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={15} className={auditing ? 'spin' : ''} />
            {auditing ? 'Auditing...' : 'Run Auto-Audit'}
          </button>
          <button
            className="foreign-ret-btn foreign-ret-btn-primary"
            onClick={() => handleOpenMemo('10EE')}
          >
            <FileText size={15} />
            Form 10-EE Memo
          </button>
          <button
            className="foreign-ret-btn foreign-ret-btn-primary"
            onClick={() => handleOpenMemo('67')}
          >
            <ShieldCheck size={15} />
            Form 67 FTC Docket
          </button>
          <button
            className="foreign-ret-btn foreign-ret-btn-success"
            onClick={handleOpenAddModal}
          >
            <PlusCircle size={15} />
            Add Account
          </button>
          <a
            className="foreign-ret-btn foreign-ret-btn-secondary"
            href={getForeignRetirement89ACsvUrl()}
            download="Section_89A_Form67_Foreign_Retirement_Ledger.csv"
          >
            <Download size={15} />
            Export CSV
          </a>
        </div>
      </div>

      {/* Status or Error Banners */}
      {statusMessage && (
        <div className="foreign-ret-banner foreign-ret-banner-success">
          <Check size={18} />
          <span>{statusMessage}</span>
        </div>
      )}
      {error && (
        <div className="foreign-ret-banner foreign-ret-banner-critical">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
          <RefreshCw size={28} className="spin" style={{ margin: '0 auto 12px auto' }} />
          <div>Loading Section 89A Foreign Retirement Accounts and Form 67 FTC records...</div>
        </div>
      ) : (
        <>
          {/* Summary KPI Cards Grid */}
      {summary && (
        <div className="foreign-ret-summary-grid">
          <div className="foreign-ret-card">
            <div className="foreign-ret-card-label">Total Foreign Corpus</div>
            <div className="foreign-ret-card-value">
              {formatCurrency(summary.total_portfolio_balance_inr)}
            </div>
            <div className="foreign-ret-card-sub">
              {summary.total_accounts} Foreign Accounts across USA, UK, Canada & Australia
            </div>
          </div>

          <div className="foreign-ret-card">
            <div className="foreign-ret-card-label">Tax-Deferred Accrual (Sec 89A)</div>
            <div className="foreign-ret-card-value" style={{ color: '#34d399' }}>
              {formatCurrency(summary.total_deferred_accrual_inr)}
            </div>
            <div className="foreign-ret-card-sub">
              {summary.form_10ee_active_count} accounts with Form 10-EE active deferral
            </div>
          </div>

          <div className="foreign-ret-card">
            <div className="foreign-ret-card-label">At-Risk Accrual (No Form 10-EE)</div>
            <div className="foreign-ret-card-value" style={{ color: summary.total_at_risk_accrual_inr > 0 ? '#f87171' : '#f8fafc' }}>
              {formatCurrency(summary.total_at_risk_accrual_inr)}
            </div>
            <div className="foreign-ret-card-sub">
              Est. Indian tax liability: {formatCurrency(summary.total_at_risk_tax_inr)}
            </div>
          </div>

          <div className="foreign-ret-card">
            <div className="foreign-ret-card-label">Eligible Foreign Tax Credit (FTC)</div>
            <div className="foreign-ret-card-value" style={{ color: '#38bdf8' }}>
              {formatCurrency(summary.total_eligible_ftc_inr)}
            </div>
            <div className="foreign-ret-card-sub">
              Rule 128 DTAA credit against {formatCurrency(summary.total_distributions_inr)} distributions
            </div>
          </div>

          <div className="foreign-ret-card">
            <div className="foreign-ret-card-label">Form 67 Pending Filings</div>
            <div className="foreign-ret-card-value" style={{ color: summary.form_67_pending_count > 0 ? '#f59e0b' : '#34d399' }}>
              {summary.form_67_pending_count} Pending
            </div>
            <div className="foreign-ret-card-sub">
              Required before ITR filing u/s 139(1) to avoid CPC credit disallowance
            </div>
          </div>
        </div>
      )}

      {/* Audit Findings Drawer / Alert Box */}
      {findings.length > 0 && (
        <div className="foreign-ret-findings-box">
          <div className="foreign-ret-findings-header">
            <h3>
              <AlertTriangle size={18} color="#f59e0b" />
              Statutory Audit Discrepancies & Compliance Directives ({findings.length})
            </h3>
          </div>
          <div className="foreign-ret-findings-list">
            {findings.map((f: ForeignRetirementAuditFinding) => (
              <div
                key={f.finding_id}
                className={`foreign-ret-finding-item ${
                  f.severity === 'CRITICAL' ? 'finding-crit' : f.severity === 'WARNING' ? 'finding-warn' : 'finding-info'
                }`}
              >
                <div>
                  <div className="finding-title">{f.title}</div>
                  <div className="finding-desc">{f.description}</div>
                  <div className="finding-action">Direct Action: {f.action_required}</div>
                  <div className="finding-ref">Statutory Ref: {f.statutory_ref}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Master Foreign Accounts Table */}
      <div className="foreign-ret-table-wrapper">
        <div className="foreign-ret-table-header">
          <h3>
            <Coins size={18} />
            Foreign Retirement Accounts Ledger & DTAA Schedule FSI Mapping
          </h3>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
            SBI TTBR Rates under Rule 115 applied on specified dates
          </span>
        </div>
        <div className="foreign-ret-table-responsive">
          <table className="foreign-ret-table">
            <thead>
              <tr>
                <th>Account ID & Name</th>
                <th>Jurisdiction & Plan</th>
                <th>Custodian & Account #</th>
                <th>Form 10-EE Status</th>
                <th>Balance (Foreign / INR)</th>
                <th>Annual Accrual (INR)</th>
                <th>Distributions & Withholding</th>
                <th>Eligible FTC u/s 90</th>
                <th>Form 67 Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((acc: ForeignRetirementAccount) => {
                const isExercised = acc.form_10ee_status === 'EXERCISED';
                const hasDist = acc.current_year_distribution_foreign > 0;
                return (
                  <tr key={acc.account_id}>
                    <td>
                      <div style={{ fontWeight: 600, color: '#f8fafc' }}>{acc.account_name}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{acc.account_id} (Opened {acc.year_opened})</div>
                    </td>
                    <td>
                      <div>
                        <span style={{ fontWeight: 600 }}>{acc.country_code}</span> - {acc.plan_type}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{acc.currency} @ ₹{acc.exchange_rate_sbi_ttbr}</div>
                    </td>
                    <td>
                      <div>{acc.custodian}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{acc.account_number}</div>
                    </td>
                    <td>
                      {isExercised ? (
                        <span className="foreign-ret-badge badge-exercised">
                          <Check size={11} />
                          Exercised
                        </span>
                      ) : (
                        <span className="foreign-ret-badge badge-pending">
                          <AlertTriangle size={11} />
                          Pending Form 10-EE
                        </span>
                      )}
                      {acc.form_10ee_ack_number && (
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 3 }}>
                          Ack: {acc.form_10ee_ack_number}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{formatCurrency(acc.closing_balance_inr || 0)}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                        {acc.currency} {acc.closing_balance_foreign.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: isExercised ? '#34d399' : '#f87171' }}>
                        {formatCurrency(acc.annual_accrual_income_inr || 0)}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                        {isExercised ? 'Tax-Deferred u/s 89A' : 'At-Risk (Accrual Tax)'}
                      </div>
                    </td>
                    <td>
                      {hasDist ? (
                        <div>
                          <div>Dist: {formatCurrency(acc.current_year_distribution_inr || 0)}</div>
                          <div style={{ fontSize: '0.72rem', color: '#f59e0b' }}>
                            Tax Withheld: {formatCurrency(acc.foreign_tax_withheld_inr || 0)}
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: '#64748b' }}>Nil Distribution</span>
                      )}
                    </td>
                    <td>
                      {hasDist ? (
                        <div>
                          <div style={{ fontWeight: 600, color: '#38bdf8' }}>
                            {formatCurrency(acc.eligible_ftc_inr || 0)}
                          </div>
                          {(acc.excess_foreign_tax_inr || 0) > 0 && (
                            <div style={{ fontSize: '0.7rem', color: '#ef4444' }}>
                              Capped Excess: {formatCurrency(acc.excess_foreign_tax_inr || 0)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: '#64748b' }}>-</span>
                      )}
                    </td>
                    <td>
                      {acc.form_67_status === 'VERIFIED_FILED' && (
                        <span className="foreign-ret-badge badge-verified">
                          <Check size={11} />
                          Form 67 Filed
                        </span>
                      )}
                      {acc.form_67_status === 'PENDING_FILING' && (
                        <span className="foreign-ret-badge badge-pending">
                          <AlertTriangle size={11} />
                          Pending Form 67
                        </span>
                      )}
                      {acc.form_67_status === 'NOT_APPLICABLE' && (
                        <span className="foreign-ret-badge badge-na">N/A (No Dist)</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="foreign-ret-icon-btn"
                          title="Edit Account"
                          onClick={() => handleOpenEditModal(acc)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          className="foreign-ret-icon-btn foreign-ret-icon-btn-danger"
                          title="Delete Account"
                          onClick={() => handleDeleteAccount(acc.account_id, acc.account_name)}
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

      {/* Memorandum / Docket Viewer Modal */}
      {memoModalOpen && (
        <div role="presentation" className="foreign-ret-modal-overlay" onClick={() => setMemoModalOpen(false)}>
          <div role="presentation" className="foreign-ret-modal" onClick={e => e.stopPropagation()}>
            <div className="foreign-ret-modal-header">
              <h3>
                <FileText size={20} />
                {memoTitle || 'Statutory Memorandum'}
              </h3>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  className="foreign-ret-btn foreign-ret-btn-secondary"
                  onClick={() => handleOpenMemo(memoDocType === '10EE' ? '67' : '10EE')}
                >
                  Switch to {memoDocType === '10EE' ? 'Form 67 (FTC)' : 'Form 10-EE (89A)'}
                </button>
                <button className="foreign-ret-icon-btn" onClick={() => setMemoModalOpen(false)}>
                  ✕
                </button>
              </div>
            </div>
            <div className="foreign-ret-modal-body">
              {memoLoading ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
                  <RefreshCw size={24} className="spin" style={{ margin: '0 auto 12px auto' }} />
                  Compiling statutory docket with Rule 115 SBI TTBR rates...
                </div>
              ) : (
                <div className="foreign-ret-memo-text">{memoText}</div>
              )}
            </div>
            <div className="foreign-ret-modal-footer">
              <button
                className="foreign-ret-btn foreign-ret-btn-primary"
                onClick={handleCopyMemo}
                disabled={memoLoading}
              >
                {copiedMemo ? <Check size={14} /> : <Copy size={14} />}
                {copiedMemo ? 'Copied to Clipboard!' : 'Copy to Clipboard'}
              </button>
              <button
                className="foreign-ret-btn foreign-ret-btn-secondary"
                onClick={() => setMemoModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Account Modal */}
      {editModalOpen && (
        <div role="presentation" className="foreign-ret-modal-overlay" onClick={() => setEditModalOpen(false)}>
          <div role="presentation" className="foreign-ret-modal" onClick={e => e.stopPropagation()}>
            <div className="foreign-ret-modal-header">
              <h3>
                <Globe size={20} />
                {isEditing ? `Edit Foreign Retirement Account (${formData.account_id})` : 'Ingest New Foreign Retirement Account'}
              </h3>
              <button className="foreign-ret-icon-btn" onClick={() => setEditModalOpen(false)}>
                ✕
              </button>
            </div>
            <div className="foreign-ret-modal-body">
              <div className="foreign-ret-form-grid">
                <div className="foreign-ret-form-group">
                  <label>Jurisdiction / Country</label>
                  <select
                    value={formData.country_code}
                    onChange={e => handleCountryChange(e.target.value)}
                  >
                    <option value="USA">United States of America (USA)</option>
                    <option value="UK">United Kingdom (UK)</option>
                    <option value="CAN">Canada</option>
                    <option value="AUS">Australia</option>
                  </select>
                </div>

                <div className="foreign-ret-form-group">
                  <label>Plan Type</label>
                  <input
                    type="text"
                    value={formData.plan_type}
                    onChange={e => setFormData({ ...formData, plan_type: e.target.value })}
                    placeholder="e.g. 401(k), Traditional IRA, SIPP, RRSP"
                  />
                </div>

                <div className="foreign-ret-form-group foreign-ret-form-group-full">
                  <label>Account / Scheme Name</label>
                  <input
                    type="text"
                    value={formData.account_name}
                    onChange={e => setFormData({ ...formData, account_name: e.target.value })}
                    placeholder="e.g. Fidelity Investments 401(k) Plan"
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Custodian / Depository</label>
                  <input
                    type="text"
                    value={formData.custodian}
                    onChange={e => setFormData({ ...formData, custodian: e.target.value })}
                    placeholder="e.g. Fidelity, Vanguard, Charles Schwab"
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Account Number</label>
                  <input
                    type="text"
                    value={formData.account_number}
                    onChange={e => setFormData({ ...formData, account_number: e.target.value })}
                    placeholder="e.g. FID-401K-889104"
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Currency & SBI TTBR Rate (Rule 115)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      style={{ width: '80px' }}
                      value={formData.currency}
                      readOnly
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={formData.exchange_rate_sbi_ttbr}
                      onChange={e => setFormData({ ...formData, exchange_rate_sbi_ttbr: parseFloat(e.target.value) || 1 })}
                    />
                  </div>
                </div>

                <div className="foreign-ret-form-group">
                  <label>Closing Balance ({formData.currency})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.closing_balance_foreign}
                    onChange={e => setFormData({ ...formData, closing_balance_foreign: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Annual Accrued Income ({formData.currency})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.annual_accrual_income_foreign}
                    onChange={e => setFormData({ ...formData, annual_accrual_income_foreign: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Current Year Distribution ({formData.currency})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.current_year_distribution_foreign}
                    onChange={e => setFormData({ ...formData, current_year_distribution_foreign: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Foreign Tax Withheld ({formData.currency})</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.foreign_tax_withheld_foreign}
                    onChange={e => setFormData({ ...formData, foreign_tax_withheld_foreign: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Form 10-EE Status (Section 89A)</label>
                  <select
                    value={formData.form_10ee_status}
                    onChange={e => setFormData({ ...formData, form_10ee_status: e.target.value })}
                  >
                    <option value="EXERCISED">EXERCISED (Deferred until withdrawal)</option>
                    <option value="PENDING">PENDING (At risk of accrual taxation)</option>
                    <option value="NOT_APPLICABLE">NOT_APPLICABLE</option>
                  </select>
                </div>

                <div className="foreign-ret-form-group">
                  <label>Form 10-EE Acknowledgement #</label>
                  <input
                    type="text"
                    value={formData.form_10ee_ack_number || ''}
                    onChange={e => setFormData({ ...formData, form_10ee_ack_number: e.target.value })}
                    placeholder="e.g. 10EE2023249018472"
                  />
                </div>

                <div className="foreign-ret-form-group">
                  <label>Form 67 FTC Status (Rule 128)</label>
                  <select
                    value={formData.form_67_status}
                    onChange={e => setFormData({ ...formData, form_67_status: e.target.value })}
                  >
                    <option value="NOT_APPLICABLE">NOT_APPLICABLE (No distribution)</option>
                    <option value="PENDING_FILING">PENDING_FILING (Required for FTC)</option>
                    <option value="VERIFIED_FILED">VERIFIED_FILED (Claim submitted)</option>
                  </select>
                </div>

                <div className="foreign-ret-form-group foreign-ret-form-group-full">
                  <label>Notes & Compliance Observations</label>
                  <textarea
                    rows={2}
                    value={formData.notes || ''}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="foreign-ret-modal-footer">
              <button
                className="foreign-ret-btn foreign-ret-btn-secondary"
                onClick={() => setEditModalOpen(false)}
              >
                Cancel
              </button>
              <button
                className="foreign-ret-btn foreign-ret-btn-primary"
                onClick={handleSaveAccount}
              >
                {isEditing ? 'Save Changes' : 'Ingest Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
