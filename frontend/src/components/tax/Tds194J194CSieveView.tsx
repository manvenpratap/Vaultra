import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Percent,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Copy,
  Check,
  Building,
  Calendar,
  Layers,
  Scale,
  BookOpen,
} from 'lucide-react';
import {
  getTds194J194CList,
  runTds194J194CAutoAudit,
  getTds194J194CForm26Q,
  getTds194J194CDefenseMemo,
  updateTds194J194CInvoice,
  ingestTds194J194CInvoice,
  deleteTds194J194CInvoice,
  getTds194J194CCsvUrl,
  Tds194J194CSummary,
  Invoice194J194C,
  Vendor194J194C,
  Form26QScheduleResponse,
  TdsClassificationMemoResponse,
} from '../../utils/api';
import './Tds194J194CSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab =
  | 'ARBITRAGE_LEDGER'
  | 'FORM_26Q_SCHEDULES'
  | 'JUDICIAL_DEFENSE_REPOSITORY'
  | 'VENDOR_DIRECTORY';

const toFinite = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const fmtInr = (v: unknown, minFractionDigits = 0): string =>
  toFinite(v).toLocaleString(
    'en-IN',
    minFractionDigits > 0 ? { minimumFractionDigits: minFractionDigits } : undefined,
  );

const fmtLakh = (v: unknown, decimals = 2): string => (toFinite(v) / 100000).toFixed(decimals);

/** Normalize backend summary fields across legacy and canonical schemas. */
const normalizeSummary = (raw: any): Tds194J194CSummary | null => {
  if (!raw || typeof raw !== 'object') return null;
  const profile = raw.assessee_profile ?? (raw.assessee_name || raw.assessee_pan || raw.assessee_tan
    ? {
        assessee_name: raw.assessee_name || 'Assessee',
        pan: raw.assessee_pan || '',
        tan: raw.assessee_tan || '',
        financial_year: raw.financial_year || '',
        assessment_year: raw.assessment_year || '',
        filing_status_form_26q: raw.filing_status_form_26q || '',
      }
    : undefined);

  return {
    ...raw,
    assessee_profile: profile,
    total_invoices_audited: toFinite(raw.total_invoices_audited ?? raw.total_invoices_count),
    total_gross_disbursed_inr: toFinite(raw.total_gross_disbursed_inr ?? raw.total_gross_invoiced_inr),
    total_tds_deducted_inr: toFinite(raw.total_tds_deducted_inr),
    total_194j_tech_fts_inr: toFinite(raw.total_194j_tech_fts_inr ?? raw.total_section_194j_fts_gross_inr),
    total_194j_professional_inr: toFinite(raw.total_194j_professional_inr ?? raw.total_section_194j_prof_gross_inr),
    total_194c_contractor_inr: toFinite(raw.total_194c_contractor_inr ?? raw.total_section_194c_gross_inr),
    total_potential_short_deduction_inr: toFinite(
      raw.total_potential_short_deduction_inr ?? raw.total_potential_short_deduction_exposure_inr,
    ),
    total_section_201_1a_interest_inr: toFinite(
      raw.total_section_201_1a_interest_inr ?? raw.total_section_201_1a_interest_exposure_inr,
    ),
  };
};

export const Tds194J194CSieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ARBITRAGE_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<Tds194J194CSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice194J194C[]>([]);
  const [vendors, setVendors] = useState<Record<string, Vendor194J194C>>({});
  
  // Quarterly 26Q
  const [selectedQuarter, setSelectedQuarter] = useState<string>('Q1');
  const [form26QData, setForm26QData] = useState<Form26QScheduleResponse | null>(null);
  const [loading26Q, setLoading26Q] = useState<boolean>(false);
  const [copied26Q, setCopied26Q] = useState<boolean>(false);

  // Defense Memo Modal
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [memoData, setMemoData] = useState<TdsClassificationMemoResponse | null>(null);
  const [loadingMemo, setLoadingMemo] = useState<boolean>(false);
  const [showMemoModal, setShowMemoModal] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Ingest / Edit Modal
  const [showInvoiceModal, setShowInvoiceModal] = useState<boolean>(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice194J194C | null>(null);
  const [formData, setFormData] = useState<Partial<Invoice194J194C>>({
    vendor_id: 'VEND-001',
    vendor_name: 'SigmaQuant Technologies LLP',
    invoice_number: '',
    invoice_date: new Date().toISOString().split('T')[0],
    payment_date: new Date().toISOString().split('T')[0],
    description: '',
    gross_amount_inr: 0,
    statutory_section: '194J(1)(b)',
    classification_label: 'Fees for Technical Services (FTS)',
    applied_rate_pct: 2.0,
    department_contended_section: '194J(1)(a)',
    department_contended_rate_pct: 10.0,
    quarter: 'Q3',
    challan_bsr_code: '0210041',
    challan_serial_no: '03344',
    challan_date: '2024-11-07',
    audit_notes: '',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res: any = await getTds194J194CList();
      const rawInvoices = Array.isArray(res?.invoices) ? res.invoices : [];
      const rawVendors = res?.vendors;
      const vendorMap: Record<string, Vendor194J194C> = Array.isArray(rawVendors)
        ? Object.fromEntries(
            rawVendors.map((v: any) => [
              v.vendor_id,
              {
                ...v,
                vendor_name: v.vendor_name ?? v.legal_name ?? v.vendor_id,
                primary_service_nature: v.primary_service_nature ?? v.service_nature ?? '',
                default_tds_section: v.default_tds_section ?? v.statutory_classification ?? '',
                default_rate_pct: toFinite(v.default_rate_pct ?? v.applied_tds_rate_pct),
              },
            ]),
          )
        : rawVendors || {};

      setSummary(normalizeSummary(res?.summary));
      setInvoices(rawInvoices);
      setVendors(vendorMap);
      if (rawInvoices.length > 0 && !selectedInvoiceId) {
        setSelectedInvoiceId(rawInvoices[0].invoice_id);
      }
    } catch (err) {
      console.error('Failed to load TDS 194J/194C ledger data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadForm26Q = async (quarter: string) => {
    try {
      setLoading26Q(true);
      const raw: any = await getTds194J194CForm26Q(quarter);
      const payload = raw?.data ?? raw;
      if (!payload || typeof payload !== 'object') {
        setForm26QData(null);
        return;
      }
      const rawRows = Array.isArray(payload.records)
        ? payload.records
        : Array.isArray(payload.schedules)
          ? payload.schedules
          : [];
      const records = rawRows.map((rec: any, idx: number) => ({
        ...rec,
        record_index: rec.record_index ?? idx + 1,
        deductee_name: rec.deductee_name ?? rec.vendor_name ?? '—',
        deductee_pan: rec.deductee_pan ?? '',
        section_code: rec.section_code ?? rec.section ?? '—',
        section_description: rec.section_description ?? '',
        payment_credit_date: rec.payment_credit_date ?? rec.payment_date ?? '—',
        amount_paid_credited_inr: toFinite(rec.amount_paid_credited_inr ?? rec.gross_amount),
        tds_rate_pct: toFinite(rec.tds_rate_pct),
        tds_deducted_inr: toFinite(rec.tds_deducted_inr),
        challan_bsr_code: rec.challan_bsr_code ?? '—',
        challan_serial_no: rec.challan_serial_no ?? '—',
        challan_deposit_date: rec.challan_deposit_date ?? rec.deposit_date ?? '—',
      }));
      const computedGross = records.reduce(
        (acc: number, r: any) => acc + toFinite(r.amount_paid_credited_inr),
        0,
      );
      setForm26QData({
        ...payload,
        quarter: payload.quarter ?? payload.quarter_filter ?? quarter,
        quarter_name: payload.quarter_name ?? `${payload.quarter_filter || quarter} Schedule`,
        tan: payload.tan ?? payload.assessee_tan ?? '',
        pan: payload.pan ?? summary?.assessee_profile?.pan ?? '',
        total_records: toFinite(payload.total_records ?? records.length),
        total_gross_payment_inr: toFinite(payload.total_gross_payment_inr ?? computedGross),
        total_tds_reported_inr: toFinite(payload.total_tds_reported_inr),
        records,
      });
    } catch (err) {
      console.error('Failed to load Form 26Q schedule:', err);
    } finally {
      setLoading26Q(false);
    }
  };

  const handleOpenMemo = async (invId: string) => {
    try {
      setSelectedInvoiceId(invId);
      setShowMemoModal(true);
      setLoadingMemo(true);
      const raw: any = await getTds194J194CDefenseMemo(invId);
      const payload = raw?.data ?? raw;
      const matchedInv = invoices.find((i) => i.invoice_id === invId);
      setMemoData(
        payload
          ? {
              ...payload,
              gross_amount_inr: toFinite(payload.gross_amount_inr ?? matchedInv?.gross_amount_inr),
              applied_section: payload.applied_section ?? matchedInv?.statutory_section ?? '—',
            }
          : null,
      );
    } catch (err) {
      console.error('Failed to load defense memo:', err);
    } finally {
      setLoadingMemo(false);
    }
  };

  const handleAutoAudit = async () => {
    try {
      setRefreshing(true);
      await runTds194J194CAutoAudit();
      await loadData();
      if (activeTab === 'FORM_26Q_SCHEDULES') {
        await loadForm26Q(selectedQuarter);
      }
    } catch (err) {
      console.error('Failed to run auto-audit:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteInvoice = async (invId: string) => {
    if (await requestAppConfirm(`Are you sure you want to delete invoice ${invId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true })) {
      try {
        await deleteTds194J194CInvoice(invId);
        await loadData();
      } catch (err) {
        console.error('Failed to delete invoice:', err);
      }
    }
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingInvoice) {
        await updateTds194J194CInvoice({
          invoice_id: editingInvoice.invoice_id,
          updates: formData,
        });
      } else {
        await ingestTds194J194CInvoice(formData);
      }
      setShowInvoiceModal(false);
      setEditingInvoice(null);
      await loadData();
    } catch (err) {
      console.error('Failed to save invoice:', err);
    }
  };

  const openEditModal = (inv: Invoice194J194C) => {
    setEditingInvoice(inv);
    setFormData({
      vendor_id: inv.vendor_id,
      vendor_name: inv.vendor_name,
      invoice_number: inv.invoice_number,
      invoice_date: inv.invoice_date,
      payment_date: inv.payment_date,
      description: inv.description,
      gross_amount_inr: inv.gross_amount_inr,
      statutory_section: inv.statutory_section,
      classification_label: inv.classification_label,
      applied_rate_pct: inv.applied_rate_pct,
      department_contended_section: inv.department_contended_section,
      department_contended_rate_pct: inv.department_contended_rate_pct,
      quarter: inv.quarter,
      challan_bsr_code: inv.challan_bsr_code,
      challan_serial_no: inv.challan_serial_no,
      challan_date: inv.challan_date,
      audit_notes: inv.audit_notes || '',
    });
    setShowInvoiceModal(true);
  };

  const openAddModal = () => {
    setEditingInvoice(null);
    setFormData({
      vendor_id: 'VEND-001',
      vendor_name: 'SigmaQuant Technologies LLP',
      invoice_number: `INV-24-${100 + (typeof crypto !== 'undefined' ? crypto.getRandomValues(new Uint32Array(1))[0] % 900 : 0)}`,
      invoice_date: new Date().toISOString().split('T')[0],
      payment_date: new Date().toISOString().split('T')[0],
      description: 'Co-location network configuration sprint',
      gross_amount_inr: 500000,
      statutory_section: '194J(1)(b)',
      classification_label: 'Fees for Technical Services (FTS)',
      applied_rate_pct: 2.0,
      department_contended_section: '194J(1)(a)',
      department_contended_rate_pct: 10.0,
      quarter: 'Q3',
      challan_bsr_code: '0210041',
      challan_serial_no: '04455',
      challan_date: '2024-11-07',
      audit_notes: 'Section 194J(1)(b) benefit under Finance Act 2020',
    });
    setShowInvoiceModal(true);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_26Q_SCHEDULES') {
      loadForm26Q(selectedQuarter);
    }
  }, [activeTab, selectedQuarter]);

  const copyToClipboard = (text: string, type: '26Q' | 'MEMO') => {
    navigator.clipboard.writeText(text);
    if (type === '26Q') {
      setCopied26Q(true);
      setTimeout(() => setCopied26Q(false), 2000);
    } else {
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 2000);
    }
  };

  if (loading && !summary) {
    return (
      <div className="tds-sieve-loading">
        <RefreshCw className="spin-icon" size={32} />
        <p>Loading Section 194J vs 194C TDS Arbitrage Sieve...</p>
      </div>
    );
  }

  const profile = summary?.assessee_profile;

  return (
    <div className="tds-sieve-container">
      {/* Header */}
      <div className="tds-sieve-header">
        <div className="header-titles">
          <div className="title-row">
            <Scale className="header-icon" size={28} />
            <h1>Section 194J vs Section 194C TDS Arbitrage & Form 26Q Reconciliation</h1>
          </div>
          <p className="subtitle">
            Statutory classification sieve distinguishing Technical Services [194J(1)(b) @ 2%], Works Contracts [194C @ 2%], and Professional Services [194J(1)(a) @ 10%] with S.K. Tekriwal safe harbor against Section 40(a)(ia) disallowance.
          </p>
        </div>

        <div className="header-actions">
          <button
            className="action-btn secondary"
            onClick={handleAutoAudit}
            disabled={refreshing}
            title="Recalculate statutory rates, rate differential exposure, and 201(1A) penal interest"
          >
            <RefreshCw className={`btn-icon ${refreshing ? 'spin-icon' : ''}`} size={16} />
            {refreshing ? 'Auditing...' : 'Auto-Audit Sieve'}
          </button>
          <a
            className="action-btn secondary"
            href={getTds194J194CCsvUrl()}
            download="TDS_194J_194C_Arbitrage_Ledger.csv"
            title="Download RFC-4180 compliant CSV ledger"
          >
            <Download className="btn-icon" size={16} />
            Export CSV
          </a>
          <button className="action-btn primary" onClick={openAddModal}>
            <Plus className="btn-icon" size={16} />
            Ingest Invoice
          </button>
        </div>
      </div>

      {/* Assessee Profile Banner */}
      {profile && (
        <div className="profile-banner">
          <div className="profile-badge">
            <Building size={14} className="profile-icon" />
            <span className="profile-label">Assessee:</span>
            <span className="profile-val">{profile.assessee_name}</span>
          </div>
          <div className="profile-badge">
            <span className="profile-label">PAN:</span>
            <span className="profile-val font-mono">{profile.pan}</span>
          </div>
          <div className="profile-badge">
            <span className="profile-label">TAN:</span>
            <span className="profile-val font-mono">{profile.tan}</span>
          </div>
          <div className="profile-badge">
            <Calendar size={14} className="profile-icon" />
            <span className="profile-label">FY / AY:</span>
            <span className="profile-val">{profile.financial_year} (AY {profile.assessment_year})</span>
          </div>
          <div className="profile-badge safe-harbor-active">
            <ShieldCheck size={14} className="profile-icon text-emerald" />
            <span className="profile-label">S.K. Tekriwal Safe Harbor:</span>
            <span className="profile-val text-emerald">ACTIVE (Sec 40(a)(ia) Disallowance: ₹0.00)</span>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      {summary && (
        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Total Disbursed Gross</span>
              <FileText className="card-icon blue" size={18} />
            </div>
            <div className="metric-value">₹{fmtLakh(summary.total_gross_disbursed_inr)} L</div>
            <div className="metric-sub">{summary.total_invoices_audited} invoices across FY 2024-25</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">TDS Deducted & Deposited</span>
              <CheckCircle2 className="card-icon emerald" size={18} />
            </div>
            <div className="metric-value text-emerald">₹{fmtLakh(summary.total_tds_deducted_inr)} L</div>
            <div className="metric-sub">Form 26Q deposited via OLTAS BSR challans</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">194J(1)(b) FTS @ 2.0%</span>
              <Percent className="card-icon purple" size={18} />
            </div>
            <div className="metric-value">₹{fmtLakh(summary.total_194j_tech_fts_inr)} L</div>
            <div className="metric-sub">Finance Act 2020 beneficial technical rate</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">194C Contractor @ 2.0%</span>
              <Layers className="card-icon amber" size={18} />
            </div>
            <div className="metric-value">₹{fmtLakh(summary.total_194c_contractor_inr)} L</div>
            <div className="metric-sub">Infra & colocation hardware works</div>
          </div>

          <div className="metric-card alert">
            <div className="metric-header">
              <span className="metric-label">Potential Short-Deduction</span>
              <AlertTriangle className="card-icon rose" size={18} />
            </div>
            <div className="metric-value text-rose">₹{fmtLakh(summary.total_potential_short_deduction_inr)} L</div>
            <div className="metric-sub">8% rate differential (if 10% recharacterized)</div>
          </div>

          <div className="metric-card warning">
            <div className="metric-header">
              <span className="metric-label">Sec 201(1A) Penal Interest</span>
              <Percent className="card-icon amber" size={18} />
            </div>
            <div className="metric-value text-amber">₹{fmtInr(summary.total_section_201_1a_interest_inr)}</div>
            <div className="metric-sub">1.0% per month on disputed differential</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === 'ARBITRAGE_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('ARBITRAGE_LEDGER')}
        >
          <Layers size={16} />
          Arbitrage Audit Ledger ({invoices.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'FORM_26Q_SCHEDULES' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_26Q_SCHEDULES')}
        >
          <FileCheck2 size={16} />
          Form 26Q Quarterly Schedules
        </button>
        <button
          className={`tab-btn ${activeTab === 'JUDICIAL_DEFENSE_REPOSITORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('JUDICIAL_DEFENSE_REPOSITORY')}
        >
          <Scale size={16} />
          Judicial Defense Repository (S.K. Tekriwal)
        </button>
        <button
          className={`tab-btn ${activeTab === 'VENDOR_DIRECTORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('VENDOR_DIRECTORY')}
        >
          <Building size={16} />
          Payee / Contractor Directory ({Object.keys(vendors).length})
        </button>
      </div>

      {/* TAB 1: ARBITRAGE LEDGER */}
      {activeTab === 'ARBITRAGE_LEDGER' && (
        <div className="tab-pane">
          <div className="table-wrapper">
            <table className="sieve-table">
              <thead>
                <tr>
                  <th>Invoice ID & Date</th>
                  <th>Vendor & Scope</th>
                  <th>Applied Section</th>
                  <th>Gross Disbursed</th>
                  <th>TDS Deducted</th>
                  <th>Department Contention</th>
                  <th>Potential Short Deduction</th>
                  <th>Sec 201(1A) Interest</th>
                  <th>Sec 40(a)(ia) Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const is194J_FTS = inv.statutory_section.includes('194J(1)(b)');
                  const is194C = inv.statutory_section.includes('194C');
                  const isHighRisk = inv.recharacterization_risk_level === 'HIGH';
                  const isMedRisk = inv.recharacterization_risk_level === 'MEDIUM';

                  return (
                    <tr key={inv.invoice_id}>
                      <td>
                        <div className="inv-cell">
                          <span className="font-mono inv-id">{inv.invoice_id}</span>
                          <span className="inv-num">{inv.invoice_number}</span>
                          <span className="inv-date">{inv.payment_date}</span>
                        </div>
                      </td>
                      <td>
                        <div className="vendor-cell">
                          <span className="vendor-title">{inv.vendor_name}</span>
                          <span className="vendor-desc">{inv.description}</span>
                          <span className="vendor-quarter">Quarter: {inv.quarter}</span>
                        </div>
                      </td>
                      <td>
                        <div className="section-pill-wrapper">
                          <span
                            className={`section-tag ${
                              is194J_FTS ? 'tag-fts' : is194C ? 'tag-contractor' : 'tag-prof'
                            }`}
                          >
                            {inv.statutory_section}
                          </span>
                          <span className="rate-sub">@{inv.applied_rate_pct}%</span>
                        </div>
                      </td>
                      <td className="font-mono text-right">
                        ₹{fmtInr(inv.gross_amount_inr, 2)}
                      </td>
                      <td className="font-mono text-right text-emerald">
                        ₹{fmtInr(inv.tds_deducted_inr, 2)}
                      </td>
                      <td>
                        <div className="contention-cell">
                          <span className="contended-tag">{inv.department_contended_section} @{inv.department_contended_rate_pct}%</span>
                          <span
                            className={`risk-badge ${
                              isHighRisk ? 'risk-high' : isMedRisk ? 'risk-med' : 'risk-low'
                            }`}
                          >
                            {inv.recharacterization_risk_level} RISK
                          </span>
                        </div>
                      </td>
                      <td className="font-mono text-right text-rose">
                        {toFinite(inv.potential_short_deduction_inr) > 0 ? (
                          `₹${fmtInr(inv.potential_short_deduction_inr, 2)}`
                        ) : (
                          <span className="text-muted">₹0.00</span>
                        )}
                      </td>
                      <td className="font-mono text-right text-amber">
                        {toFinite(inv.section_201_1a_interest_inr) > 0 ? (
                          `₹${fmtInr(inv.section_201_1a_interest_inr, 2)}`
                        ) : (
                          <span className="text-muted">₹0.00</span>
                        )}
                      </td>
                      <td>
                        <span className="safe-harbor-tag" title="Protected under CIT v. S.K. Tekriwal (361 ITR 432 Cal HC)">
                          <ShieldCheck size={13} className="text-emerald" />
                          NO DISALLOWANCE
                        </span>
                      </td>
                      <td>
                        <div className="action-buttons-row">
                          <button
                            className="btn-icon-action"
                            onClick={() => handleOpenMemo(inv.invoice_id)}
                            title="Generate Legal Defense Memo"
                          >
                            <Scale size={15} className="text-blue" />
                          </button>
                          <button
                            className="btn-icon-action"
                            onClick={() => openEditModal(inv)}
                            title="Edit Invoice"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            className="btn-icon-action"
                            onClick={() => handleDeleteInvoice(inv.invoice_id)}
                            title="Delete Invoice"
                          >
                            <Trash2 size={15} className="text-rose" />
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
      )}

      {/* TAB 2: FORM 26Q SCHEDULES */}
      {activeTab === 'FORM_26Q_SCHEDULES' && (
        <div className="tab-pane">
          <div className="quarter-nav-bar">
            <div className="quarter-pills">
              {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                <button
                  key={q}
                  className={`quarter-pill-btn ${selectedQuarter === q ? 'active' : ''}`}
                  onClick={() => setSelectedQuarter(q)}
                >
                  {q} Schedule
                </button>
              ))}
            </div>

            {form26QData && (
              <button
                className="action-btn secondary"
                onClick={() => copyToClipboard(JSON.stringify(form26QData, null, 2), '26Q')}
              >
                {copied26Q ? <Check size={16} className="text-emerald" /> : <Copy size={16} />}
                {copied26Q ? 'Copied JSON!' : 'Copy Form 26Q JSON'}
              </button>
            )}
          </div>

          {loading26Q ? (
            <div className="tds-sieve-loading">
              <RefreshCw className="spin-icon" size={24} />
              <p>Fetching official Form 26Q schedule for {selectedQuarter}...</p>
            </div>
          ) : form26QData ? (
            <div className="form26q-container">
              <div className="schedule-header-card">
                <div className="schedule-title-block">
                  <h3>Form 26Q Schedule of Deductions: {form26QData.quarter_name}</h3>
                  <p className="schedule-tan-line">
                    TAN: <span className="font-mono">{form26QData.tan}</span> | Deductor PAN:{' '}
                    <span className="font-mono">{form26QData.pan}</span>
                  </p>
                </div>
                <div className="schedule-stats">
                  <div className="stat-item">
                    <span className="stat-label">Total Records</span>
                    <span className="stat-value">{form26QData.total_records}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Gross Disbursed</span>
                    <span className="stat-value">₹{fmtInr(form26QData.total_gross_payment_inr)}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">TDS Deposited</span>
                    <span className="stat-value text-emerald">
                      ₹{fmtInr(form26QData.total_tds_reported_inr)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="table-wrapper">
                <table className="sieve-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Deductee Name & PAN</th>
                      <th>Section Code</th>
                      <th>Date of Payment</th>
                      <th>Amount Paid (INR)</th>
                      <th>TDS Rate</th>
                      <th>TDS Deducted (INR)</th>
                      <th>Challan BSR</th>
                      <th>Challan Serial</th>
                      <th>Deposit Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form26QData.records.map((rec) => (
                      <tr key={rec.record_index}>
                        <td className="text-muted">{rec.record_index}</td>
                        <td>
                          <div className="vendor-cell">
                            <span className="vendor-title">{rec.deductee_name}</span>
                            <span className="font-mono text-muted">{rec.deductee_pan}</span>
                          </div>
                        </td>
                        <td>
                          <span className="section-tag tag-fts">{rec.section_code}</span>
                          <div className="text-xs text-muted mt-1">{rec.section_description}</div>
                        </td>
                        <td>{rec.payment_credit_date}</td>
                        <td className="font-mono text-right">
                          ₹{fmtInr(rec.amount_paid_credited_inr, 2)}
                        </td>
                        <td className="font-mono text-center">{rec.tds_rate_pct}%</td>
                        <td className="font-mono text-right text-emerald">
                          ₹{fmtInr(rec.tds_deducted_inr, 2)}
                        </td>
                        <td className="font-mono">{rec.challan_bsr_code}</td>
                        <td className="font-mono">{rec.challan_serial_no}</td>
                        <td>{rec.challan_deposit_date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="no-data-msg">No 26Q records found for this quarter.</p>
          )}
        </div>
      )}

      {/* TAB 3: JUDICIAL DEFENSE REPOSITORY */}
      {activeTab === 'JUDICIAL_DEFENSE_REPOSITORY' && (
        <div className="tab-pane">
          <div className="doctrine-grid">
            <div className="doctrine-card">
              <div className="doctrine-header">
                <ShieldCheck size={20} className="text-emerald" />
                <h4>CIT v. S.K. Tekriwal [361 ITR 432 (Cal HC)]</h4>
              </div>
              <p className="doctrine-citation">
                Affirmed by Calcutta HC & approved across multiple ITAT Benches across India.
              </p>
              <div className="doctrine-body">
                <strong>Statutory Holding:</strong> Section 40(a)(ia) 30% business expenditure disallowance applies
                <em> only in cases of complete non-deduction of tax</em>. Where tax has been deducted under a bonafide
                provision (e.g. 194J(1)(b) @ 2% or 194C @ 2%), even if the Assessing Officer contends it should have been
                deducted under Section 194J(1)(a) @ 10%, it is a case of alleged <strong>short-deduction</strong> and
                <strong> NOT non-deduction</strong>. Consequently, 30% expenditure disallowance CANNOT be legally invoked.
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <Scale size={20} className="text-blue" />
                <h4>CIT v. Kotak Securities Ltd. [383 ITR 1 (SC)]</h4>
              </div>
              <p className="doctrine-citation">
                Supreme Court Landmark Precedent on Human Touch in Technical Services.
              </p>
              <div className="doctrine-body">
                <strong>Statutory Holding:</strong> Technical services under Explanation 2 to Section 9(1)(vii) require
                the deployment of specialised <em>human intellect and human touch</em>. Automated computational facilities,
                standard software usage, colocation rack infrastructure, and exchange bandwidth connectivity do not constitute
                Fees for Technical Services (FTS) requiring 10% deduction, but fall squarely under Works/Facilities under
                Section 194C @ 2%.
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <BookOpen size={20} className="text-purple" />
                <h4>Finance Act, 2020 Legislative Amendment</h4>
              </div>
              <p className="doctrine-citation">
                Parliamentary Rationalization of Section 194J(1)(b) FTS Rate to 2%.
              </p>
              <div className="doctrine-body">
                <strong>Legislative Intent:</strong> With effect from April 1, 2020, Parliament amended Section 194J to
                specifically lower the withholding rate for Fees for Technical Services (other than professional services)
                from 10% to 2%. The explicit purpose was to eliminate litigation friction where assessees classified tech
                contracts under 194C (2%) while revenue officers demanded 194J (10%). Both now stand at parity at 2%.
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <CheckCircle2 size={20} className="text-emerald" />
                <h4>Hindustan Coca-Cola Beverages [293 ITR 226 (SC)]</h4>
              </div>
              <p className="doctrine-citation">
                Supreme Court Ruling on Bar against Double Taxation under Section 201(1).
              </p>
              <div className="doctrine-body">
                <strong>Statutory Holding:</strong> Where the payee/contractor has filed its Income Tax Return under
                Section 139, included the gross invoice amount in its computation, and paid taxes due thereon, the revenue
                is strictly precluded from recovering the differential tax from the deductor under Section 201(1). Only
                interest under Section 201(1A) up to the date of payee's return filing can be demanded.
              </div>
            </div>
          </div>

          {/* Quick Memo Generator Selector */}
          <div className="memo-selector-section">
            <div className="memo-selector-header">
              <h3>Generate Instant CA-Certified Classification Defense Memorandum</h3>
              <p>Select any recorded invoice to preview and print its complete legal brief:</p>
            </div>
            <div className="invoice-chip-list">
              {invoices.map((inv) => (
                <button
                  key={inv.invoice_id}
                  className={`invoice-chip ${selectedInvoiceId === inv.invoice_id ? 'active' : ''}`}
                  onClick={() => handleOpenMemo(inv.invoice_id)}
                >
                  <span className="font-mono">{inv.invoice_id}</span>
                  <span className="chip-vendor">{inv.vendor_name}</span>
                  <span className="chip-amount">₹{fmtLakh(inv.gross_amount_inr, 1)}L</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: VENDOR DIRECTORY */}
      {activeTab === 'VENDOR_DIRECTORY' && (
        <div className="tab-pane">
          <div className="table-wrapper">
            <table className="sieve-table">
              <thead>
                <tr>
                  <th>Vendor ID & Name</th>
                  <th>PAN</th>
                  <th>Entity Type</th>
                  <th>Primary Service Scope</th>
                  <th>Default Section</th>
                  <th>Default Rate</th>
                  <th>Payee Declared in ITR</th>
                  <th>Lower TDS Cert (Sec 197)</th>
                  <th>Recharacterization Risk</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(vendors).map((v) => (
                  <tr key={v.vendor_id}>
                    <td>
                      <div className="vendor-cell">
                        <span className="vendor-title">{v.vendor_name}</span>
                        <span className="font-mono text-muted">{v.vendor_id}</span>
                      </div>
                    </td>
                    <td className="font-mono">{v.pan}</td>
                    <td>{v.entity_type}</td>
                    <td>{v.primary_service_nature}</td>
                    <td>
                      <span className="section-tag tag-fts">{v.default_tds_section}</span>
                    </td>
                    <td className="font-mono text-center">{v.default_rate_pct}%</td>
                    <td>
                      {v.payee_declared_itr ? (
                        <span className="text-emerald flex items-center gap-1 font-medium">
                          <CheckCircle2 size={14} /> Yes (Sec 201 Barred)
                        </span>
                      ) : (
                        <span className="text-amber flex items-center gap-1 font-medium">
                          <AlertTriangle size={14} /> Pending Verification
                        </span>
                      )}
                    </td>
                    <td>
                      {v.lower_deduction_cert_197 ? (
                        <span className="badge-cert">Valid @ {v.cert_197_rate_pct}%</span>
                      ) : (
                        <span className="text-muted">None (Standard Rates)</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`risk-badge ${
                          v.recharacterization_risk === 'HIGH'
                            ? 'risk-high'
                            : v.recharacterization_risk === 'MEDIUM'
                            ? 'risk-med'
                            : 'risk-low'
                        }`}
                      >
                        {v.recharacterization_risk}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DEFENSE MEMORANDUM MODAL */}
      {showMemoModal && (
        <div className="modal-backdrop">
          <div className="modal-dialog memo-modal">
            <div className="modal-header">
              <div className="modal-title-row">
                <Scale className="text-blue" size={22} />
                <h3>Legal Defense Memorandum - Statutory Classification</h3>
              </div>
              <button className="close-btn" onClick={() => setShowMemoModal(false)}>
                &times;
              </button>
            </div>

            <div className="modal-body">
              {loadingMemo ? (
                <div className="tds-sieve-loading">
                  <RefreshCw className="spin-icon" size={24} />
                  <p>Synthesizing High Court & Supreme Court Precedents...</p>
                </div>
              ) : memoData ? (
                <div className="memo-content">
                  <div className="memo-top-bar">
                    <div className="memo-metadata">
                      <span><strong>Invoice:</strong> {memoData.invoice_id}</span>
                      <span><strong>Vendor:</strong> {memoData.vendor_name}</span>
                      <span><strong>Gross:</strong> ₹{fmtInr(memoData.gross_amount_inr)}</span>
                      <span><strong>Applied:</strong> {memoData.applied_section}</span>
                    </div>
                    <button
                      className="action-btn secondary btn-sm"
                      onClick={() => copyToClipboard(memoData.memorandum_text, 'MEMO')}
                    >
                      {copiedMemo ? <Check size={14} className="text-emerald" /> : <Copy size={14} />}
                      {copiedMemo ? 'Copied Brief' : 'Copy Memorandum'}
                    </button>
                  </div>

                  <pre className="memo-text-block">{memoData.memorandum_text}</pre>
                </div>
              ) : (
                <p>Failed to generate memorandum.</p>
              )}
            </div>

            <div className="modal-footer">
              <button className="action-btn secondary" onClick={() => setShowMemoModal(false)}>
                Close
              </button>
              {memoData && (
                <button
                  className="action-btn primary"
                  onClick={() => copyToClipboard(memoData.memorandum_text, 'MEMO')}
                >
                  <Copy size={16} />
                  Copy for CA Response
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* INVOICE INGEST / EDIT MODAL */}
      {showInvoiceModal && (
        <div className="modal-backdrop">
          <div className="modal-dialog form-modal">
            <div className="modal-header">
              <div className="modal-title-row">
                <FileText className="text-blue" size={20} />
                <h3>{editingInvoice ? 'Edit Ingested Invoice' : 'Ingest Vendor Invoice for TDS Sieve'}</h3>
              </div>
              <button className="close-btn" onClick={() => setShowInvoiceModal(false)}>
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveInvoice}>
              <div className="modal-body form-grid">
                <div className="form-group">
                  <label>Payee / Vendor</label>
                  <select
                    value={formData.vendor_id}
                    onChange={(e) => {
                      const vId = e.target.value;
                      const v = vendors[vId];
                      setFormData({
                        ...formData,
                        vendor_id: vId,
                        vendor_name: v?.vendor_name || '',
                        statutory_section: v?.default_tds_section || '194J(1)(b)',
                        applied_rate_pct: v?.default_rate_pct || 2.0,
                      });
                    }}
                    required
                  >
                    {Object.values(vendors).map((v) => (
                      <option key={v.vendor_id} value={v.vendor_id}>
                        {v.vendor_name} ({v.default_tds_section})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Invoice Number</label>
                  <input
                    type="text"
                    value={formData.invoice_number}
                    onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Payment / Credit Date</label>
                  <input
                    type="date"
                    value={formData.payment_date}
                    onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Gross Payment Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.gross_amount_inr}
                    onChange={(e) => setFormData({ ...formData, gross_amount_inr: parseFloat(e.target.value) || 0 })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Statutory Applied Section</label>
                  <select
                    value={formData.statutory_section}
                    onChange={(e) => {
                      const sec = e.target.value;
                      let rate = 2.0;
                      let label = 'Fees for Technical Services (FTS)';
                      if (sec === '194J(1)(a)') {
                        rate = 10.0;
                        label = 'Professional Services';
                      } else if (sec === '194C') {
                        rate = 2.0;
                        label = 'Works Contract / Facilities';
                      }
                      setFormData({
                        ...formData,
                        statutory_section: sec,
                        applied_rate_pct: rate,
                        classification_label: label,
                      });
                    }}
                  >
                    <option value="194J(1)(b)">Section 194J(1)(b) - FTS @ 2.0%</option>
                    <option value="194C">Section 194C - Contractor / Facility @ 2.0%</option>
                    <option value="194J(1)(a)">Section 194J(1)(a) - Professional @ 10.0%</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Applied TDS Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.applied_rate_pct}
                    onChange={(e) => setFormData({ ...formData, applied_rate_pct: parseFloat(e.target.value) || 0 })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Department Contended Section</label>
                  <select
                    value={formData.department_contended_section}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        department_contended_section: e.target.value,
                        department_contended_rate_pct: e.target.value === '194J(1)(a)' ? 10.0 : 2.0,
                      })
                    }
                  >
                    <option value="194J(1)(a)">Section 194J(1)(a) - Professional @ 10.0%</option>
                    <option value="194J(1)(b)">Section 194J(1)(b) - FTS @ 2.0%</option>
                    <option value="194C">Section 194C - Works Contract @ 2.0%</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Quarter for Form 26Q</label>
                  <select
                    value={formData.quarter}
                    onChange={(e) => setFormData({ ...formData, quarter: e.target.value })}
                  >
                    <option value="Q1">Q1 (Apr - Jun)</option>
                    <option value="Q2">Q2 (Jul - Sep)</option>
                    <option value="Q3">Q3 (Oct - Dec)</option>
                    <option value="Q4">Q4 (Jan - Mar)</option>
                  </select>
                </div>

                <div className="form-group full-width">
                  <label>Service Description & Scope</label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Challan BSR Code</label>
                  <input
                    type="text"
                    value={formData.challan_bsr_code}
                    onChange={(e) => setFormData({ ...formData, challan_bsr_code: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Challan Serial Number</label>
                  <input
                    type="text"
                    value={formData.challan_serial_no}
                    onChange={(e) => setFormData({ ...formData, challan_serial_no: e.target.value })}
                  />
                </div>

                <div className="form-group full-width">
                  <label>Audit & Classification Notes</label>
                  <textarea
                    rows={2}
                    value={formData.audit_notes}
                    onChange={(e) => setFormData({ ...formData, audit_notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="action-btn secondary" onClick={() => setShowInvoiceModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="action-btn primary">
                  {editingInvoice ? 'Update Invoice' : 'Ingest & Compute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Tds194J194CSieveView;
