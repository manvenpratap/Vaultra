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
  Download,
  ArrowRight
} from 'lucide-react';
import {
  StrippingRecord,
  StrippingResponse,
  fetchStrippingRecords,
  runStrippingAutoAudit,
  fetchStrippingMemorandum,
  updateStrippingRecord,
  ingestStrippingRecords,
  deleteStrippingRecord,
  getStrippingCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './DividendBonusStrippingSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

interface DividendBonusStrippingSieveViewProps {
  pan?: string;
}

export const DividendBonusStrippingSieveView: React.FC<DividendBonusStrippingSieveViewProps> = ({
  pan = 'ALL'
}) => {
  const [data, setData] = useState<StrippingResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedActionType, setSelectedActionType] = useState<string>('ALL');
  const [selectedSecType, setSelectedSecType] = useState<string>('ALL');

  // Memorandum Modal
  const [activeMemoModal, setActiveMemoModal] = useState<string | null>(null);
  const [memoLoading, setMemoLoading] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Edit Modal
  const [editingTxn, setEditingTxn] = useState<StrippingRecord | null>(null);
  const [editNotes, setEditNotes] = useState<string>('');
  const [editDivPerShare, setEditDivPerShare] = useState<number>(0);
  const [editBonusRetained, setEditBonusRetained] = useState<number>(0);

  // Ingest Modal
  const [showIngestModal, setShowIngestModal] = useState<boolean>(false);
  const [newTxn, setNewTxn] = useState({
    taxpayer_name: 'Manvendra Pratap Singh',
    taxpayer_pan: pan !== 'ALL' ? pan : '',
    account_id: 'zerodha_LV5439',
    broker: 'ZERODHA',
    demat_account: '1208160012345678',
    security_type: 'EQUITY_SHARE',
    symbol: 'VEDL',
    isin: 'INE205A01025',
    company_name: 'VEDANTA LIMITED',
    action_type: 'DIVIDEND' as 'DIVIDEND' | 'BONUS',
    buy_date: '2024-11-20',
    record_date: '2024-12-24',
    sell_date: '2025-01-20',
    quantity: 1000,
    buy_price: 480.0,
    sell_price: 450.0,
    dividend_per_share: 20.0,
    total_dividend_received: 20000.0,
    bonus_ratio: '',
    bonus_units_allotted: 0,
    bonus_units_retained: 0,
    notes: 'Bought before record date; sold after at loss.'
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStrippingRecords({
        pan,
        status: selectedStatus,
        action_type: selectedActionType,
        security_type: selectedSecType
      });
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load stripping disallowance records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pan, selectedStatus, selectedActionType, selectedSecType]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    setError(null);
    try {
      const res = await runStrippingAutoAudit(pan);
      setData(res);
      setAuditMessage(`Automated audit complete. Total Disallowed Losses Sieved: ${formatCurrency(res.metrics.total_disallowed_loss)}, CPC Demand Averted: ${formatCurrency(res.metrics.averted_cpc_demand)}`);
      setTimeout(() => setAuditMessage(null), 5000);
    } catch (e: any) {
      setError(e.message || 'Failed to execute stripping statutory audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenMemo = async () => {
    setMemoLoading(true);
    setActiveMemoModal('');
    try {
      const res = await fetchStrippingMemorandum(pan);
      setActiveMemoModal(res.memorandum_text);
    } catch (e: any) {
      setError(e.message || 'Failed to generate CA disallowance memorandum.');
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
      link.download = `Section_94_7_94_8_Disallowance_Memo_${pan}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const handleStartEdit = (t: StrippingRecord) => {
    setEditingTxn(t);
    setEditNotes(t.notes || '');
    setEditDivPerShare(t.dividend_per_share || 0);
    setEditBonusRetained(t.bonus_units_retained || 0);
  };

  const handleSaveEdit = async () => {
    if (!editingTxn) return;
    try {
      await updateStrippingRecord({
        txn_id: editingTxn.txn_id,
        notes: editNotes,
        dividend_per_share: editDivPerShare,
        bonus_units_retained: editBonusRetained
      });
      setEditingTxn(null);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update transaction.');
    }
  };

  const handleDeleteTxn = async (txnId: string) => {
    if (!(await requestAppConfirm(`Are you sure you want to remove trade lot ${txnId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true }))) return;
    try {
      await deleteStrippingRecord(txnId);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete transaction.');
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestStrippingRecords([newTxn]);
      setShowIngestModal(false);
      await loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to ingest corporate action trade lot.');
    }
  };

  const metrics = data?.metrics || {
    total_monitored_transactions: 0,
    total_gross_losses: 0,
    total_disallowed_loss: 0,
    total_allowable_loss: 0,
    sec94_7_disallowed_loss: 0,
    sec94_8_disallowed_loss: 0,
    bonus_cost_basis_capitalized: 0,
    averted_cpc_demand: 0,
    sec94_7_count: 0,
    sec94_8_count: 0,
    safe_count: 0,
    compliance_score: 100.0
  };

  const transactions = data?.transactions || [];

  if (loading && !data) {
    return (
      <div className="stripping-sieve-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Auditing Section 94(7) &amp; 94(8) dividend/bonus stripping windows…
      </div>
    );
  }

  return (
    <div className="stripping-sieve-container">
      {/* Header Row */}
      <div className="stripping-header-row">
        <div className="stripping-header-left">
          <div className="stripping-title-badge">
            <Scale size={13} />
            <span>SECTION 94(7) &amp; SECTION 94(8) ANTI-AVOIDANCE SIEVE</span>
          </div>
          <h2 className="stripping-main-title">
            Dividend Stripping &amp; Bonus Stripping Loss Disallowance Engine
          </h2>
          <p className="stripping-subtitle">
            Forensic monitoring of corporate action trade lots across family PANs. Disallows artificial capital losses
            under Section 94(7) (trades within 3 months prior to dividend record date and sold within 3 months for shares
            or 9 months for units) and Section 94(8) (original units sold within 9 months after bonus issue), while capitalizing
            disallowed losses into retained bonus units cost basis to prevent CPC Section 143(1)(a) discrepancy demands.
          </p>
        </div>

        <div className="stripping-top-actions">
          <button
            className="stripping-btn stripping-btn-audit"
            onClick={handleRunAudit}
            disabled={auditing}
            title="Re-evaluate Section 94(7) and 94(8) holding period windows and loss disallowance amounts"
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing...' : 'Run Sieve Audit'}</span>
          </button>

          <button
            className="stripping-btn stripping-btn-memo"
            onClick={handleOpenMemo}
            title="Generate CA-Certified Statutory Disallowance Schedule & Form 3CD Memorandum"
          >
            <FileText size={13} />
            <span>Form 3CD Memo</span>
          </button>

          <button
            className="stripping-btn stripping-btn-ingest"
            onClick={() => setShowIngestModal(true)}
            title="Ingest new trade lot subject to corporate action"
          >
            <PlusCircle size={13} />
            <span>Ingest Lot</span>
          </button>

          <a
            href={getStrippingCsvUrl(pan, selectedStatus)}
            className="stripping-btn stripping-btn-export"
            download
            title="Export statutory disallowance schedule in RFC-4180 CSV format"
          >
            <FileSpreadsheet size={13} />
            <span>Export CSV</span>
          </a>

          <button
            className="stripping-btn stripping-btn-icon"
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
        <div className="stripping-alert stripping-alert-success">
          <CheckCircle2 size={15} />
          <span>{auditMessage}</span>
        </div>
      )}

      {error && (
        <div className="stripping-alert stripping-alert-danger">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Scorecards */}
      <div className="stripping-kpi-grid">
        <div className="stripping-kpi-card">
          <div className="stripping-kpi-label">TOTAL CORPORATE ACTION TRADES</div>
          <div className="stripping-kpi-value">{metrics.total_monitored_transactions}</div>
          <div className="stripping-kpi-sub">
            Gross Losses Realized: <strong>{formatCurrency(metrics.total_gross_losses)}</strong>
          </div>
        </div>

        <div className="stripping-kpi-card stripping-kpi-sec94-7">
          <div className="stripping-kpi-label">SECTION 94(7) DISALLOWED LOSSES</div>
          <div className="stripping-kpi-value text-rose">
            {formatCurrency(metrics.sec94_7_disallowed_loss)}
          </div>
          <div className="stripping-kpi-sub">
            {metrics.sec94_7_count} lots dividend-stripped | Capped at dividend income
          </div>
        </div>

        <div className="stripping-kpi-card stripping-kpi-sec94-8">
          <div className="stripping-kpi-label">SECTION 94(8) DISALLOWED LOSSES</div>
          <div className="stripping-kpi-value text-amber">
            {formatCurrency(metrics.sec94_8_disallowed_loss)}
          </div>
          <div className="stripping-kpi-sub">
            {metrics.sec94_8_count} lots bonus-stripped | Shifted to bonus unit cost basis
          </div>
        </div>

        <div className="stripping-kpi-card stripping-kpi-safe">
          <div className="stripping-kpi-label">ALLOWABLE LOSS / CPC DEMAND AVERTED</div>
          <div className="stripping-kpi-value text-emerald">
            {formatCurrency(metrics.total_allowable_loss)}
          </div>
          <div className="stripping-kpi-sub">
            CPC Scrutiny Demand Averted: <strong>{formatCurrency(metrics.averted_cpc_demand)}</strong> (Score: {metrics.compliance_score}/100)
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="stripping-filter-row">
        <div className="stripping-filter-group">
          <label>Corporate Action:</label>
          <select
            value={selectedActionType}
            onChange={(e) => setSelectedActionType(e.target.value)}
          >
            <option value="ALL">All Corporate Actions</option>
            <option value="DIVIDEND">Dividends (Section 94(7))</option>
            <option value="BONUS">Bonus Issues (Section 94(8))</option>
          </select>
        </div>

        <div className="stripping-filter-group">
          <label>Asset Class:</label>
          <select
            value={selectedSecType}
            onChange={(e) => setSelectedSecType(e.target.value)}
          >
            <option value="ALL">All Asset Classes</option>
            <option value="EQUITY_SHARE">Equity Shares (3M/3M Window)</option>
            <option value="MUTUAL_FUND_UNIT">Mutual Fund Units (3M/9M Window)</option>
            <option value="BUSINESS_TRUST_REIT_INVIT">REITs &amp; InvITs (3M/9M Window)</option>
          </select>
        </div>

        <div className="stripping-filter-group">
          <label>Compliance Sieve:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="DISALLOWED_SEC_94_7">Disallowed under Section 94(7)</option>
            <option value="DISALLOWED_SEC_94_8">Disallowed under Section 94(8)</option>
            <option value="SAFE_ALLOWABLE_LOSS">Safe / Allowable Capital Loss</option>
            <option value="PROFITABLE_NO_DISALLOWANCE">Profitable Trades (No Loss)</option>
          </select>
        </div>

        <div className="stripping-filter-count">
          Showing <strong>{transactions.length}</strong> monitored trade lots
        </div>
      </div>

      {/* Table */}
      <div className="stripping-table-wrapper">
        <table className="stripping-table">
          <thead>
            <tr>
              <th>Trade ID &amp; Demat</th>
              <th>Security &amp; Type</th>
              <th>Action &amp; Details</th>
              <th>Statutory Stripping Timeline</th>
              <th>Holding Window</th>
              <th>Gross Loss</th>
              <th>Disallowed Loss</th>
              <th>Allowable Loss</th>
              <th>Bonus Basis Shift</th>
              <th>Status &amp; Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="stripping-table-empty">
                  <RefreshCw size={16} className="spin" />
                  <span>Loading stripping disallowance ledger...</span>
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={10} className="stripping-table-empty">
                  No trade lots match the selected filters.
                </td>
              </tr>
            ) : (
              transactions.map((t) => {
                const isDisallowed = t.disallowed_loss > 0;
                return (
                  <tr key={t.txn_id} className={isDisallowed ? 'row-disallowed' : ''}>
                    <td>
                      <div className="font-mono font-bold text-amber">{t.txn_id}</div>
                      <div className="text-xs text-muted">PAN: {t.taxpayer_pan}</div>
                      <div className="font-mono text-xs text-secondary">{t.demat_account}</div>
                    </td>

                    <td>
                      <div className="font-bold text-primary">{t.symbol}</div>
                      <div className="text-xs text-muted">{t.company_name}</div>
                      <span className="stripping-pill-asset">
                        {t.security_type === 'EQUITY_SHARE' ? 'EQUITY' : 'MF UNIT'}
                      </span>
                    </td>

                    <td>
                      <span className={`stripping-pill ${t.action_type === 'DIVIDEND' ? 'pill-div' : 'pill-bonus'}`}>
                        {t.action_type}
                      </span>
                      {t.action_type === 'DIVIDEND' ? (
                        <div className="text-xs text-secondary mt-1">
                          DPS: ₹{t.dividend_per_share} | Tot: <strong>{formatCurrency(t.total_dividend_received)}</strong>
                        </div>
                      ) : (
                        <div className="text-xs text-secondary mt-1">
                          Ratio: {t.bonus_ratio} | Retained: {t.bonus_units_retained} units
                        </div>
                      )}
                    </td>

                    <td>
                      <div className="stripping-timeline-box">
                        <span className="text-xs font-mono">Buy: {t.buy_date}</span>
                        <ArrowRight size={10} className="text-muted" />
                        <span className="text-xs font-mono text-amber">Rec: {t.record_date}</span>
                        <ArrowRight size={10} className="text-muted" />
                        <span className="text-xs font-mono">Sell: {t.sell_date}</span>
                      </div>
                    </td>

                    <td>
                      <div className="text-xs">
                        Pre: <strong className={t.is_pre_record_breach ? 'text-rose' : 'text-emerald'}>{t.pre_record_days}d</strong>
                        <span className="text-muted"> (Limit: 92d)</span>
                      </div>
                      <div className="text-xs">
                        Post: <strong className={t.is_post_record_breach ? 'text-rose' : 'text-emerald'}>{t.post_record_days}d</strong>
                        <span className="text-muted"> ({t.security_type === 'EQUITY_SHARE' && t.action_type === 'DIVIDEND' ? 'Limit: 92d' : 'Limit: 275d'})</span>
                      </div>
                    </td>

                    <td>
                      <div className="font-mono text-xs text-muted">
                        Qty: {t.quantity} @ ₹{t.buy_price} &rarr; ₹{t.sell_price}
                      </div>
                      <div className="font-mono font-bold text-rose">
                        {formatCurrency(Math.abs(t.gross_realized_pnl))}
                      </div>
                    </td>

                    <td>
                      {t.disallowed_loss > 0 ? (
                        <div>
                          <div className="font-mono font-bold text-rose">
                            {formatCurrency(t.disallowed_loss)}
                          </div>
                          <div className="text-xs text-muted">{t.audit_clause}</div>
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-emerald">₹0.00 (None)</span>
                      )}
                    </td>

                    <td>
                      <div className="font-mono font-bold text-emerald">
                        {formatCurrency(t.allowable_loss)}
                      </div>
                      <div className="text-xs text-muted">Report in Sched CG</div>
                    </td>

                    <td>
                      {t.bonus_cost_basis_added > 0 ? (
                        <div>
                          <div className="font-mono font-bold text-amber">
                            +{formatCurrency(t.bonus_cost_basis_added)}
                          </div>
                          <div className="text-xs text-muted">
                            Added to {t.bonus_units_retained} bonus shares
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted font-mono">-</span>
                      )}
                    </td>

                    <td>
                      <div className="flex flex-col gap-1">
                        <span className={`stripping-badge badge-${t.compliance_status.toLowerCase()}`}>
                          {t.compliance_status === 'DISALLOWED_SEC_94_7' && 'DISALLOWED S.94(7)'}
                          {t.compliance_status === 'DISALLOWED_SEC_94_8' && 'DISALLOWED S.94(8)'}
                          {t.compliance_status === 'SAFE_ALLOWABLE_LOSS' && 'SAFE / ALLOWABLE'}
                          {t.compliance_status === 'PROFITABLE_NO_DISALLOWANCE' && 'PROFITABLE'}
                        </span>
                        <div className="flex items-center gap-1 mt-1">
                          <button
                            className="stripping-btn-action"
                            onClick={() => handleStartEdit(t)}
                            title="Edit trade parameters"
                          >
                            <Edit2 size={11} />
                          </button>
                          <button
                            className="stripping-btn-action stripping-btn-delete"
                            onClick={() => handleDeleteTxn(t.txn_id)}
                            title="Delete record"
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

      {/* CA Memorandum Modal */}
      {activeMemoModal !== null && (
        <div className="stripping-modal-overlay">
          <div className="stripping-modal-dialog">
            <div className="stripping-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-amber" />
                <h3 className="stripping-modal-title">
                  Statutory Loss Disallowance Memorandum &amp; Form 3CD Clause 33 Schedule
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="stripping-btn stripping-btn-icon"
                  onClick={handleCopyMemo}
                  title="Copy Memorandum text"
                >
                  {copiedMemo ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                </button>
                <button
                  className="stripping-btn stripping-btn-icon"
                  onClick={handleDownloadMemo}
                  title="Download Memorandum (.txt)"
                >
                  <Download size={14} />
                </button>
                <button
                  className="stripping-modal-close"
                  onClick={() => setActiveMemoModal(null)}
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="stripping-modal-body">
              {memoLoading ? (
                <div className="p-8 text-center text-muted">
                  <RefreshCw size={20} className="spin mx-auto mb-2" />
                  <span>Drafting Section 94(7) &amp; Section 94(8) audit schedule...</span>
                </div>
              ) : (
                <pre className="stripping-memo-pre">{activeMemoModal}</pre>
              )}
            </div>

            <div className="stripping-modal-footer">
              <span className="text-xs text-muted">
                Statutory certificate pursuant to Section 94(7), Section 94(8) &amp; Form 3CD Tax Audit Guidance Note.
              </span>
              <button
                className="stripping-btn stripping-btn-export"
                onClick={() => setActiveMemoModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTxn && (
        <div className="stripping-modal-overlay">
          <div className="stripping-modal-dialog stripping-modal-sm">
            <div className="stripping-modal-header">
              <h3 className="stripping-modal-title">
                Edit Trade Lot ({editingTxn.txn_id} - {editingTxn.symbol})
              </h3>
              <button
                className="stripping-modal-close"
                onClick={() => setEditingTxn(null)}
              >
                &times;
              </button>
            </div>

            <div className="stripping-modal-body">
              {editingTxn.action_type === 'DIVIDEND' && (
                <div className="stripping-form-group">
                  <label>Dividend Per Share (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editDivPerShare}
                    onChange={(e) => setEditDivPerShare(parseFloat(e.target.value) || 0)}
                  />
                </div>
              )}

              {editingTxn.action_type === 'BONUS' && (
                <div className="stripping-form-group">
                  <label>Bonus Units Retained on Sale Date:</label>
                  <input
                    type="number"
                    value={editBonusRetained}
                    onChange={(e) => setEditBonusRetained(parseInt(e.target.value) || 0)}
                  />
                </div>
              )}

              <div className="stripping-form-group">
                <label>Tax Auditor &amp; Compliance Notes:</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes on dividend credit verification or bonus allotment..."
                />
              </div>
            </div>

            <div className="stripping-modal-footer">
              <button
                className="stripping-btn stripping-btn-icon"
                onClick={() => setEditingTxn(null)}
              >
                Cancel
              </button>
              <button
                className="stripping-btn stripping-btn-audit"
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
        <div className="stripping-modal-overlay">
          <div className="stripping-modal-dialog stripping-modal-lg">
            <div className="stripping-modal-header">
              <div className="flex items-center gap-2">
                <PlusCircle size={16} className="text-amber" />
                <h3 className="stripping-modal-title">Ingest Corporate Action Trade Lot</h3>
              </div>
              <button
                className="stripping-modal-close"
                onClick={() => setShowIngestModal(false)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleIngestSubmit}>
              <div className="stripping-modal-body stripping-form-grid">
                <div className="stripping-form-group">
                  <label>Taxpayer PAN:</label>
                  <input
                    type="text"
                    required
                    value={newTxn.taxpayer_pan}
                    onChange={(e) => setNewTxn({ ...newTxn, taxpayer_pan: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Demat Account:</label>
                  <input
                    type="text"
                    required
                    value={newTxn.demat_account}
                    onChange={(e) => setNewTxn({ ...newTxn, demat_account: e.target.value })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Corporate Action:</label>
                  <select
                    value={newTxn.action_type}
                    onChange={(e) => setNewTxn({ ...newTxn, action_type: e.target.value as any })}
                  >
                    <option value="DIVIDEND">DIVIDEND (Section 94(7))</option>
                    <option value="BONUS">BONUS ISSUE (Section 94(8))</option>
                  </select>
                </div>

                <div className="stripping-form-group">
                  <label>Security Type:</label>
                  <select
                    value={newTxn.security_type}
                    onChange={(e) => setNewTxn({ ...newTxn, security_type: e.target.value })}
                  >
                    <option value="EQUITY_SHARE">Equity Share</option>
                    <option value="MUTUAL_FUND_UNIT">Mutual Fund Unit</option>
                    <option value="BUSINESS_TRUST_REIT_INVIT">REIT / InvIT Unit</option>
                  </select>
                </div>

                <div className="stripping-form-group">
                  <label>Symbol / Scrip:</label>
                  <input
                    type="text"
                    required
                    value={newTxn.symbol}
                    onChange={(e) => setNewTxn({ ...newTxn, symbol: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Company Name:</label>
                  <input
                    type="text"
                    required
                    value={newTxn.company_name}
                    onChange={(e) => setNewTxn({ ...newTxn, company_name: e.target.value })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>ISIN:</label>
                  <input
                    type="text"
                    required
                    value={newTxn.isin}
                    onChange={(e) => setNewTxn({ ...newTxn, isin: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Quantity Bought:</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newTxn.quantity}
                    onChange={(e) => setNewTxn({ ...newTxn, quantity: parseInt(e.target.value) || 0 })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Buy Date:</label>
                  <input
                    type="date"
                    required
                    value={newTxn.buy_date}
                    onChange={(e) => setNewTxn({ ...newTxn, buy_date: e.target.value })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Corporate Action Record Date:</label>
                  <input
                    type="date"
                    required
                    value={newTxn.record_date}
                    onChange={(e) => setNewTxn({ ...newTxn, record_date: e.target.value })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Sell Date:</label>
                  <input
                    type="date"
                    required
                    value={newTxn.sell_date}
                    onChange={(e) => setNewTxn({ ...newTxn, sell_date: e.target.value })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Buy Price (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newTxn.buy_price}
                    onChange={(e) => setNewTxn({ ...newTxn, buy_price: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                <div className="stripping-form-group">
                  <label>Sell Price (₹):</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newTxn.sell_price}
                    onChange={(e) => setNewTxn({ ...newTxn, sell_price: parseFloat(e.target.value) || 0 })}
                  />
                </div>

                {newTxn.action_type === 'DIVIDEND' ? (
                  <div className="stripping-form-group">
                    <label>Dividend Per Share (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newTxn.dividend_per_share}
                      onChange={(e) => setNewTxn({
                        ...newTxn,
                        dividend_per_share: parseFloat(e.target.value) || 0,
                        total_dividend_received: (parseFloat(e.target.value) || 0) * newTxn.quantity
                      })}
                    />
                  </div>
                ) : (
                  <>
                    <div className="stripping-form-group">
                      <label>Bonus Ratio (e.g. 1:1, 1:2):</label>
                      <input
                        type="text"
                        value={newTxn.bonus_ratio}
                        onChange={(e) => setNewTxn({ ...newTxn, bonus_ratio: e.target.value })}
                      />
                    </div>
                    <div className="stripping-form-group">
                      <label>Bonus Units Retained on Sale:</label>
                      <input
                        type="number"
                        min={0}
                        value={newTxn.bonus_units_retained}
                        onChange={(e) => setNewTxn({ ...newTxn, bonus_units_retained: parseInt(e.target.value) || 0 })}
                      />
                    </div>
                  </>
                )}

                <div className="stripping-form-group col-span-2">
                  <label>Audit Notes:</label>
                  <input
                    type="text"
                    value={newTxn.notes}
                    onChange={(e) => setNewTxn({ ...newTxn, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="stripping-modal-footer">
                <button
                  type="button"
                  className="stripping-btn stripping-btn-icon"
                  onClick={() => setShowIngestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stripping-btn stripping-btn-ingest"
                >
                  Ingest &amp; Sieve Disallowance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
