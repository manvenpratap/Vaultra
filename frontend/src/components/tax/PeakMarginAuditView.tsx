import React, { useState, useEffect } from 'react';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  PlusCircle,
  Trash2,
  Copy,
  Check,
  Layers,
  FileCode2
} from 'lucide-react';
import {
  PeakMarginPenalty,
  PeakMarginResponse,
  fetchPeakMarginPenalties,
  runPeakMarginAutoAudit,
  fetchPeakMarginDisputeLetter,
  updatePeakMarginPenalty,
  ingestPeakMarginPenalties,
  deletePeakMarginPenalty,
  getPeakMarginCsvUrl
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './PeakMarginAuditView.css';

interface PeakMarginAuditViewProps {
  pan?: string;
  accountId?: string;
}

export const PeakMarginAuditView: React.FC<PeakMarginAuditViewProps> = ({
  pan = 'ALL',
  accountId = 'ALL'
}) => {
  const [data, setData] = useState<PeakMarginResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [auditing, setAuditing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [auditMessage, setAuditMessage] = useState<string | null>(null);

  // Filters
  const [selectedBroker, setSelectedBroker] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Dispute Letter Modal
  const [activeLetterModal, setActiveLetterModal] = useState<{
    penaltyId: string;
    letter: string;
    penalty: PeakMarginPenalty;
  } | null>(null);
  const [copiedLetter, setCopiedLetter] = useState<boolean>(false);

  // Status Update state inside modal
  const [updateStatusVal, setUpdateStatusVal] = useState<string>('DISPUTED_WITH_BROKER');
  const [ticketRefVal, setTicketRefVal] = useState<string>('');
  const [refundVal, setRefundVal] = useState<number>(0);
  const [savingStatus, setSavingStatus] = useState<boolean>(false);

  // Ingest Modal
  const [isIngestOpen, setIsIngestOpen] = useState<boolean>(false);
  const [ingestAccountId, setIngestAccountId] = useState<string>('zerodha_LV5439');
  const [ingestBroker, setIngestBroker] = useState<string>('ZERODHA');
  const [ingestTradeDate, setIngestTradeDate] = useState<string>('2025-11-28');
  const [ingestDebitDate, setIngestDebitDate] = useState<string>('2025-12-02');
  const [ingestExchange, setIngestExchange] = useState<string>('NSE');
  const [ingestSegment, setIngestSegment] = useState<string>('F&O');
  const [ingestWindow, setIngestWindow] = useState<string>('WINDOW_3 (12:30 - 14:00)');
  const [ingestShortfall, setIngestShortfall] = useState<number>(120000);
  const [ingestPenalty, setIngestPenalty] = useState<number>(1200);
  const [ingestNarration, setIngestNarration] = useState<string>('Margin Shortfall Penalty NSE FO 28-Nov-2025');
  const [ingestRootCause, setIngestRootCause] = useState<string>('HEDGE_EXECUTION_LAG');

  const loadPenalties = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPeakMarginPenalties(accountId, pan, selectedStatus, selectedBroker);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch peak margin penalty records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPenalties();
  }, [pan, accountId, selectedStatus, selectedBroker]);

  const handleRunAudit = async () => {
    setAuditing(true);
    setAuditMessage(null);
    try {
      const res = await runPeakMarginAutoAudit(pan, accountId);
      setData(res);
      setAuditMessage(
        `Forensic Audit Complete: Scanned ${res.metrics.total_penalties_count} margin penalty debits. ` +
        `Identified ${res.metrics.disputable_count} disputable synthetic shortfalls totaling ₹${res.metrics.total_disputable_amount.toLocaleString('en-IN')}. ` +
        `Tracked ₹${res.metrics.total_tax_disallowed_sec37.toLocaleString('en-IN')} for Section 37(1) ITR disallowance.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to run forensic audit.');
    } finally {
      setAuditing(false);
    }
  };

  const handleOpenLetter = async (penalty: PeakMarginPenalty) => {
    try {
      const res = await fetchPeakMarginDisputeLetter(penalty.penalty_id);
      setActiveLetterModal({
        penaltyId: penalty.penalty_id,
        letter: res.dispute_letter,
        penalty
      });
      setUpdateStatusVal(penalty.dispute_status);
      setTicketRefVal(penalty.dispute_ticket_ref || '');
      setRefundVal(penalty.refund_amount || penalty.total_debit);
    } catch (err: any) {
      alert(`Error loading dispute letter: ${err?.message || err}`);
    }
  };

  const handleCopyLetter = () => {
    if (!activeLetterModal) return;
    navigator.clipboard.writeText(activeLetterModal.letter);
    setCopiedLetter(true);
    setTimeout(() => setCopiedLetter(false), 2500);
  };

  const handleSaveModalStatus = async () => {
    if (!activeLetterModal) return;
    setSavingStatus(true);
    try {
      await updatePeakMarginPenalty({
        penalty_id: activeLetterModal.penaltyId,
        dispute_status: updateStatusVal,
        refund_amount: updateStatusVal === 'REFUNDED_WAIVED' ? refundVal : 0,
        dispute_ticket_ref: ticketRefVal
      });
      setActiveLetterModal(null);
      await loadPenalties();
    } catch (err: any) {
      alert(`Error updating penalty status: ${err?.message || err}`);
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDelete = async (penaltyId: string) => {
    if (!window.confirm(`Are you sure you want to remove penalty record ${penaltyId}?`)) return;
    try {
      await deletePeakMarginPenalty(penaltyId);
      await loadPenalties();
    } catch (err: any) {
      alert(`Error deleting record: ${err?.message || err}`);
    }
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ingestPeakMarginPenalties([
        {
          account_id: ingestAccountId,
          broker: ingestBroker,
          taxpayer_name: 'Manvendra Pratap Singh',
          pan: '',
          trade_date: ingestTradeDate,
          debit_date: ingestDebitDate,
          exchange: ingestExchange,
          segment: ingestSegment,
          snapshot_window: ingestWindow,
          shortfall_amount: ingestShortfall,
          penalty_rate_pct: ingestShortfall >= 100000 ? 1.0 : 0.5,
          penalty_amount: ingestPenalty,
          ledger_narration: ingestNarration,
          root_cause_type: ingestRootCause,
          flagged_reason: 'External penalty ledger debit ingested for audit',
          statutory_basis: 'SEBI Cir CIR/HO/MIRSD/DOP1/CIR/P/2020/146',
          dispute_strength_score: 85.0
        }
      ]);
      setIsIngestOpen(false);
      await handleRunAudit();
    } catch (err: any) {
      alert(`Error ingesting penalty: ${err?.message || err}`);
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'POTENTIAL_DISPUTE':
        return <span className="peak-status-badge badge-disputable">POTENTIAL DISPUTE</span>;
      case 'DISPUTED_WITH_BROKER':
        return <span className="peak-status-badge badge-pending">DISPUTED WITH BROKER</span>;
      case 'REFUNDED_WAIVED':
        return <span className="peak-status-badge badge-refunded">REFUNDED / WAIVED</span>;
      case 'VALID_PENALTY':
        return <span className="peak-status-badge badge-valid">VALID PENALTY</span>;
      case 'REJECTED':
        return <span className="peak-status-badge badge-rejected">DISPUTE REJECTED</span>;
      default:
        return <span className="peak-status-badge badge-pending">{st}</span>;
    }
  };

  const metrics = data?.metrics || {
    total_penalties_count: 0,
    disputable_count: 0,
    refunded_count: 0,
    valid_count: 0,
    total_debited_amount: 0,
    total_disputable_amount: 0,
    total_refunded_amount: 0,
    total_tax_disallowed_sec37: 0
  };

  if (loading && !data) {
    return (
      <div className="peak-audit-container" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Auditing peak margin penalty ledgers and intraday snapshots…
      </div>
    );
  }

  return (
    <div className="peak-audit-container">
      {/* ── Header ── */}
      <div className="peak-header-row">
        <div>
          <div className="peak-title-badge">
            <Scale size={14} color="var(--accent-cyan)" />
            <span>SEBI PEAK MARGIN &amp; SHORTFALL RECONCILIATION ENGINE</span>
          </div>
          <h2 className="peak-main-title">Peak Margin Penalty Audit &amp; Broker Dispute Sieve</h2>
          <p className="peak-subtitle">
            Audits broker ledger margin shortfall debits under SEBI Circular CIR/HO/MIRSD/DOP1/CIR/P/2020/146.
            Identifies false shortfalls from hedge execution lag and collateral sync delays, and drafts formal waiver applications.
          </p>
        </div>

        <div className="peak-top-actions">
          <button
            type="button"
            className="peak-btn peak-btn-primary"
            onClick={handleRunAudit}
            disabled={auditing}
          >
            <RefreshCw size={13} className={auditing ? 'spin' : ''} />
            <span>{auditing ? 'Auditing Ledgers...' : 'Run Forensic Margin Audit'}</span>
          </button>

          <a
            href={getPeakMarginCsvUrl(pan, accountId)}
            className="peak-btn peak-btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            <FileSpreadsheet size={13} />
            <span>Export CA CSV</span>
          </a>

          <button
            type="button"
            className="peak-btn peak-btn-outline"
            onClick={() => setIsIngestOpen(true)}
          >
            <PlusCircle size={13} />
            <span>Ingest Penalty Debit</span>
          </button>
        </div>
      </div>

      {auditMessage && (
        <div className="peak-alert-banner success">
          <CheckCircle2 size={16} />
          <span>{auditMessage}</span>
          <button type="button" className="peak-banner-dismiss" onClick={() => setAuditMessage(null)}>&times;</button>
        </div>
      )}

      {error && (
        <div className="peak-alert-banner error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── KPI Grid ── */}
      <div className="peak-kpi-grid">
        <div className="peak-kpi-card">
          <span className="peak-kpi-lbl">Total Penalty Debits</span>
          <div className="peak-kpi-val-row">
            <span className="peak-kpi-val mono">{formatCurrency(metrics.total_debited_amount)}</span>
            <span className="peak-kpi-pill">{metrics.total_penalties_count} debits</span>
          </div>
          <span className="peak-kpi-sub">Debited to broker ledger with 18% GST</span>
        </div>

        <div className="peak-kpi-card highlight-amber">
          <span className="peak-kpi-lbl" style={{ color: 'var(--accent-amber)' }}>
            Disputable Synthetic Shortfalls
          </span>
          <div className="peak-kpi-val-row">
            <span className="peak-kpi-val mono text-amber">{formatCurrency(metrics.total_disputable_amount)}</span>
            <span className="peak-kpi-pill pill-amber">{metrics.disputable_count} claims</span>
          </div>
          <span className="peak-kpi-sub">Hedge sequence lags &amp; collateral sync delays</span>
        </div>

        <div className="peak-kpi-card highlight-green">
          <span className="peak-kpi-lbl" style={{ color: 'var(--profit-green)' }}>
            Reclaimed &amp; Refunded
          </span>
          <div className="peak-kpi-val-row">
            <span className="peak-kpi-val mono text-green">{formatCurrency(metrics.total_refunded_amount)}</span>
            <span className="peak-kpi-pill" style={{ background: 'rgba(16, 185, 129, 0.2)', color: 'var(--profit-green)' }}>
              {metrics.refunded_count} credited
            </span>
          </div>
          <span className="peak-kpi-sub">Reversed by clearing member / exchange</span>
        </div>

        <div className="peak-kpi-card highlight-red">
          <span className="peak-kpi-lbl" style={{ color: '#f87171' }}>
            Section 37(1) Tax Disallowance
          </span>
          <div className="peak-kpi-val-row">
            <span className="peak-kpi-val mono" style={{ color: '#f87171' }}>{formatCurrency(metrics.total_tax_disallowed_sec37)}</span>
          </div>
          <span className="peak-kpi-sub">Regulatory penalties cannot be claimed as business expense</span>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="peak-filters-bar">
        <div className="peak-filter-group">
          <label className="peak-filter-lbl">Broker Vault:</label>
          <select
            value={selectedBroker}
            onChange={(e) => setSelectedBroker(e.target.value)}
            className="peak-select"
          >
            <option value="ALL">All Brokers (Zerodha + Upstox)</option>
            <option value="ZERODHA">Zerodha (4 Vaults)</option>
            <option value="UPSTOX">Upstox (1 Vault)</option>
          </select>
        </div>

        <div className="peak-filter-group">
          <label className="peak-filter-lbl">Dispute Status:</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="peak-select"
          >
            <option value="ALL">All Dispute Statuses</option>
            <option value="POTENTIAL_DISPUTE">POTENTIAL DISPUTE (Ready to Dispute)</option>
            <option value="DISPUTED_WITH_BROKER">DISPUTED WITH BROKER (Pending Ticket)</option>
            <option value="REFUNDED_WAIVED">REFUNDED / WAIVED (Reversed)</option>
            <option value="VALID_PENALTY">VALID PENALTY (Genuine Shortfall)</option>
          </select>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="mono text-muted" style={{ fontSize: '11px' }}>
            Showing {data?.records?.length || 0} Penalty Ledgers
          </span>
        </div>
      </div>

      {/* ── Penalty Ledger Table ── */}
      <div className="peak-table-wrapper">
        <table className="peak-table">
          <thead>
            <tr>
              <th>Penalty ID &amp; Dates</th>
              <th>Account &amp; Broker</th>
              <th>Segment &amp; Window</th>
              <th className="text-right">Shortfall (₹)</th>
              <th className="text-right">Penalty + GST (₹)</th>
              <th className="text-right">Total Debit (₹)</th>
              <th>Root Cause &amp; Confidence</th>
              <th className="text-center">Status</th>
              <th className="text-center">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="text-center" style={{ padding: '36px' }}>
                  <RefreshCw size={20} className="spin" style={{ display: 'inline-block', marginBottom: '8px' }} />
                  <div>Loading peak margin audit...</div>
                </td>
              </tr>
            ) : !data?.records || data.records.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center" style={{ padding: '36px', color: 'var(--text-muted)' }}>
                  No peak margin shortfall penalties match the selected criteria.
                </td>
              </tr>
            ) : (
              data.records.map((p) => (
                <tr key={p.penalty_id} className={p.dispute_status === 'POTENTIAL_DISPUTE' ? 'row-highlight' : ''}>
                  <td>
                    <div className="mono bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                      {p.penalty_id}
                    </div>
                    <div className="mono text-muted" style={{ fontSize: '11px' }}>
                      Trade: {p.trade_date} &middot; Debit: {p.debit_date}
                    </div>
                  </td>
                  <td>
                    <div className="bold" style={{ fontSize: '12px' }}>{p.taxpayer_name}</div>
                    <div className="mono text-muted" style={{ fontSize: '10.5px' }}>
                      {p.account_id} &middot; {p.broker}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-primary)' }}>{p.exchange} {p.segment}</div>
                    <div className="mono text-muted" style={{ fontSize: '10.5px' }}>
                      {p.snapshot_window}
                    </div>
                  </td>
                  <td className="text-right mono">
                    <div className="bold text-primary">{formatCurrency(p.shortfall_amount)}</div>
                    <div className="text-muted" style={{ fontSize: '10.5px' }}>Rate: {p.penalty_rate_pct}%</div>
                  </td>
                  <td className="text-right mono">
                    <div>{formatCurrency(p.penalty_amount)}</div>
                    <div className="text-muted" style={{ fontSize: '10.5px' }}>+GST: {formatCurrency(p.gst_amount)}</div>
                  </td>
                  <td className="text-right mono bold text-amber">
                    {formatCurrency(p.total_debit)}
                  </td>
                  <td>
                    <div className="bold text-cyan" style={{ fontSize: '11.5px' }}>
                      {p.root_cause_type}
                    </div>
                    <div className="mono text-muted" style={{ fontSize: '10.5px' }}>
                      Strength: <span style={{ color: p.dispute_strength_score >= 80 ? 'var(--profit-green)' : 'inherit' }}>{p.dispute_strength_score}%</span>
                    </div>
                  </td>
                  <td className="text-center">
                    {getStatusBadge(p.dispute_status)}
                  </td>
                  <td className="text-center">
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="peak-action-btn primary"
                        title="Draft Legal Dispute Letter"
                        onClick={() => handleOpenLetter(p)}
                      >
                        <FileText size={13} />
                        <span>Dispute</span>
                      </button>
                      <button
                        type="button"
                        className="peak-action-btn danger"
                        title="Delete Record"
                        onClick={() => handleDelete(p.penalty_id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ── Diagnostic Cards Deck ── */}
      {data?.records && data.records.filter(p => p.dispute_status === 'POTENTIAL_DISPUTE').length > 0 && (
        <div className="peak-discrepancy-deck">
          <div className="peak-deck-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={16} color="var(--accent-amber)" />
              <span className="bold" style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                Actionable Synthetic Penalty Invariants ({data.records.filter(p => p.dispute_status === 'POTENTIAL_DISPUTE').length} Disputable Debits)
              </span>
            </div>
            <span className="mono text-muted" style={{ fontSize: '11px' }}>
              Eligible for full refund under NSE/INSP/49929 and SEBI penalty waiver guidelines
            </span>
          </div>

          <div className="peak-card-grid">
            {data.records.filter(p => p.dispute_status === 'POTENTIAL_DISPUTE').map((p) => (
              <div key={p.penalty_id} className="peak-flagged-card">
                <div className="peak-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {getStatusBadge(p.dispute_status)}
                    <span className="mono bold">{p.penalty_id}</span>
                  </div>
                  <span className="mono bold text-amber">
                    Claimable Refund: {formatCurrency(p.total_debit)}
                  </span>
                </div>

                <div className="peak-card-issue bold">
                  {p.flagged_reason}
                </div>

                <div className="peak-card-basis">
                  <span className="mono text-cyan">Regulatory Authority:</span> {p.statutory_basis}
                </div>

                <div className="peak-card-evidence">
                  <span className="mono text-muted">Execution Audit Trail:</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '11.5px', color: 'var(--text-secondary)' }}>{p.notes}</p>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                  <button
                    type="button"
                    className="peak-btn peak-btn-accent"
                    onClick={() => handleOpenLetter(p)}
                  >
                    <FileCode2 size={13} />
                    <span>Generate Broker Notice</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Dispute Letter Modal ── */}
      {activeLetterModal && (
        <div role="presentation" className="peak-modal-backdrop" onClick={() => setActiveLetterModal(null)}>
          <div role="presentation" className="peak-modal-box wide" onClick={(e) => e.stopPropagation()}>
            <div className="peak-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={16} color="var(--accent-cyan)" />
                <h3 className="peak-modal-title">
                  Statutory Penalty Dispute Notice &middot; {activeLetterModal.penaltyId}
                </h3>
              </div>
              <button type="button" className="peak-modal-close" onClick={() => setActiveLetterModal(null)}>&times;</button>
            </div>

            <div className="peak-modal-body">
              <div className="peak-letter-actions-bar">
                <button
                  type="button"
                  className="peak-btn peak-btn-primary"
                  onClick={handleCopyLetter}
                >
                  {copiedLetter ? (
                    <>
                      <Check size={13} />
                      <span>Copied to Clipboard!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>Copy Letter to Submit Ticket</span>
                    </>
                  )}
                </button>
                <span className="mono text-muted" style={{ fontSize: '11px', marginLeft: 'auto' }}>
                  Cite in Zerodha Support Portal / Upstox Grievance
                </span>
              </div>

              <textarea
                className="peak-letter-textarea mono"
                readOnly
                rows={16}
                value={activeLetterModal.letter}
              />

              {/* Status Update Strip */}
              <div className="peak-status-update-box">
                <h4 style={{ margin: '0 0 10px 0', fontSize: '12.5px', color: 'var(--text-primary)' }}>
                  Update Dispute Tracking
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                  <div>
                    <label className="peak-lbl">Status:</label>
                    <select
                      value={updateStatusVal}
                      onChange={(e) => setUpdateStatusVal(e.target.value)}
                      className="peak-modal-select"
                    >
                      <option value="POTENTIAL_DISPUTE">POTENTIAL DISPUTE</option>
                      <option value="DISPUTED_WITH_BROKER">DISPUTED WITH BROKER</option>
                      <option value="REFUNDED_WAIVED">REFUNDED / WAIVED</option>
                      <option value="VALID_PENALTY">VALID PENALTY</option>
                    </select>
                  </div>
                  <div>
                    <label className="peak-lbl">Broker Ticket / Ref #:</label>
                    <input
                      type="text"
                      value={ticketRefVal}
                      onChange={(e) => setTicketRefVal(e.target.value)}
                      className="peak-modal-input"
                      placeholder="e.g. TKT-ZH-2025-10291"
                    />
                  </div>
                  <div>
                    <label className="peak-lbl">Refunded Amount (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      value={refundVal}
                      onChange={(e) => setRefundVal(parseFloat(e.target.value) || 0)}
                      className="peak-modal-input"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="peak-modal-footer">
              <button
                type="button"
                className="peak-btn peak-btn-secondary"
                onClick={() => setActiveLetterModal(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="peak-btn peak-btn-primary"
                onClick={handleSaveModalStatus}
                disabled={savingStatus}
              >
                {savingStatus ? 'Saving...' : 'Save Tracking Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ingest Modal ── */}
      {isIngestOpen && (
        <div role="presentation" className="peak-modal-backdrop" onClick={() => setIsIngestOpen(false)}>
          <div role="presentation" className="peak-modal-box" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleIngestSubmit}>
              <div className="peak-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <PlusCircle size={16} color="var(--accent-cyan)" />
                  <h3 className="peak-modal-title">Ingest Peak Margin Penalty Debit</h3>
                </div>
                <button type="button" className="peak-modal-close" onClick={() => setIsIngestOpen(false)}>&times;</button>
              </div>

              <div className="peak-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Broker Vault:</label>
                    <select
                      value={ingestBroker}
                      onChange={(e) => {
                        setIngestBroker(e.target.value);
                        setIngestAccountId(e.target.value === 'ZERODHA' ? 'zerodha_LV5439' : 'upstox_UP9988');
                      }}
                      className="peak-modal-select"
                    >
                      <option value="ZERODHA">Zerodha (Kite)</option>
                      <option value="UPSTOX">Upstox (RKSV)</option>
                    </select>
                  </div>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Account ID:</label>
                    <input
                      type="text"
                      required
                      value={ingestAccountId}
                      onChange={(e) => setIngestAccountId(e.target.value)}
                      className="peak-modal-input"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Trade Date:</label>
                    <input
                      type="date"
                      required
                      value={ingestTradeDate}
                      onChange={(e) => setIngestTradeDate(e.target.value)}
                      className="peak-modal-input"
                    />
                  </div>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Debit Date:</label>
                    <input
                      type="date"
                      required
                      value={ingestDebitDate}
                      onChange={(e) => setIngestDebitDate(e.target.value)}
                      className="peak-modal-input"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Exchange:</label>
                    <select
                      value={ingestExchange}
                      onChange={(e) => setIngestExchange(e.target.value)}
                      className="peak-modal-select"
                    >
                      <option value="NSE">NSE</option>
                      <option value="BSE">BSE</option>
                      <option value="MCX">MCX</option>
                    </select>
                  </div>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Segment:</label>
                    <select
                      value={ingestSegment}
                      onChange={(e) => setIngestSegment(e.target.value)}
                      className="peak-modal-select"
                    >
                      <option value="F&O">F&amp;O (Derivatives)</option>
                      <option value="EQUITY_CASH">Cash (Equity)</option>
                      <option value="CURRENCY">Currency (CDS)</option>
                    </select>
                  </div>
                </div>

                <div className="peak-form-group">
                  <label className="peak-lbl">Snapshot Window:</label>
                  <select
                    value={ingestWindow}
                    onChange={(e) => setIngestWindow(e.target.value)}
                    className="peak-modal-select"
                  >
                    <option value="WINDOW_1 (09:15 - 11:00)">Window 1 (09:15 - 11:00)</option>
                    <option value="WINDOW_2 (11:00 - 12:30)">Window 2 (11:00 - 12:30)</option>
                    <option value="WINDOW_3 (12:30 - 14:00)">Window 3 (12:30 - 14:00)</option>
                    <option value="WINDOW_4 (14:00 - 15:30)">Window 4 (14:00 - 15:30)</option>
                    <option value="EOD">End of Day (EOD)</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Alleged Shortfall (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingestShortfall}
                      onChange={(e) => setIngestShortfall(parseFloat(e.target.value) || 0)}
                      className="peak-modal-input"
                    />
                  </div>
                  <div className="peak-form-group">
                    <label className="peak-lbl">Penalty Amount (₹):</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ingestPenalty}
                      onChange={(e) => setIngestPenalty(parseFloat(e.target.value) || 0)}
                      className="peak-modal-input"
                    />
                  </div>
                </div>

                <div className="peak-form-group">
                  <label className="peak-lbl">Suspected Root Cause:</label>
                  <select
                    value={ingestRootCause}
                    onChange={(e) => setIngestRootCause(e.target.value)}
                    className="peak-modal-select"
                  >
                    <option value="HEDGE_EXECUTION_LAG">Hedge Execution Lag (Spread legs filled sequentially in same window)</option>
                    <option value="COLLATERAL_PLEDGE_DELAY">Collateral Pledge Delay (CDSL pledge active, broker BOD sync lag)</option>
                    <option value="INTRADAY_SQUARE_OFF">Intraday Square-off (Position squared off before 15:30)</option>
                    <option value="GENUINE_SHORTFALL">Genuine Shortfall (MTM breach / leverage violation)</option>
                  </select>
                </div>

                <div className="peak-form-group">
                  <label className="peak-lbl">Ledger Narration:</label>
                  <input
                    type="text"
                    required
                    value={ingestNarration}
                    onChange={(e) => setIngestNarration(e.target.value)}
                    className="peak-modal-input"
                  />
                </div>
              </div>

              <div className="peak-modal-footer">
                <button
                  type="button"
                  className="peak-btn peak-btn-secondary"
                  onClick={() => setIsIngestOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="peak-btn peak-btn-primary"
                >
                  Ingest &amp; Run Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
