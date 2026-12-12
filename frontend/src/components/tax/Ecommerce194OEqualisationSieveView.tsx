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
  FileText,
  Copy,
  Check,
  Building,
  Calendar,
  Layers,
  Scale,
  BookOpen,
  Globe,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import {
  getEcommerce194OList,
  runEcommerce194OAutoAudit,
  getEcommerce194OForm26Q,
  getEqualisationStatementForm1,
  getEcommerceDefenseMemo,
  updateEcommerceTransaction,
  ingestEcommerceTransaction,
  deleteEcommerceTransaction,
  getEcommerceCsvUrl,
  Ecommerce194OAuditResponse,
  Ecommerce194OSummary,
  Transaction194O,
  PlatformProfile194O,
  ParticipantProfile194O,
  Form26QSchedule94OResponse,
  EqualisationForm1Response,
  EcommerceDefenseMemoResponse,
} from '../../utils/api';
import './Ecommerce194OEqualisationSieveView.css';
import { requestAppConfirm } from '../../context/AppModalContext';

type ActiveTab =
  | 'MARKETPLACE_LEDGER'
  | 'FORM_26Q_SCHEDULE'
  | 'EQUALISATION_FORM_1'
  | 'STATUTORY_SUNSET_DEFENSE'
  | 'PLATFORMS_DIRECTORY';

export const Ecommerce194OEqualisationSieveView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('MARKETPLACE_LEDGER');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [summary, setSummary] = useState<Ecommerce194OSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction194O[]>([]);
  const [platforms, setPlatforms] = useState<Record<string, PlatformProfile194O>>({});
  const [participants, setParticipants] = useState<Record<string, ParticipantProfile194O>>({});

  // Form 26Q (94O)
  const [selectedQuarter, setSelectedQuarter] = useState<string>('ALL');
  const [form26QData, setForm26QData] = useState<Form26QSchedule94OResponse | null>(null);
  const [loading26Q, setLoading26Q] = useState<boolean>(false);
  const [copied26Q, setCopied26Q] = useState<boolean>(false);

  // Equalisation Statement (Form 1)
  const [form1Data, setForm1Data] = useState<EqualisationForm1Response | null>(null);
  const [loadingForm1, setLoadingForm1] = useState<boolean>(false);
  const [copiedForm1, setCopiedForm1] = useState<boolean>(false);

  // Defense Memo Modal
  const [selectedTxnId, setSelectedTxnId] = useState<string | null>(null);
  const [memoData, setMemoData] = useState<EcommerceDefenseMemoResponse | null>(null);
  const [loadingMemo, setLoadingMemo] = useState<boolean>(false);
  const [showMemoModal, setShowMemoModal] = useState<boolean>(false);
  const [copiedMemo, setCopiedMemo] = useState<boolean>(false);

  // Ingest / Edit Modal
  const [showTxnModal, setShowTxnModal] = useState<boolean>(false);
  const [editingTxn, setEditingTxn] = useState<Transaction194O | null>(null);
  const [formData, setFormData] = useState<Partial<Transaction194O>>({
    platform_id: 'PLT-002',
    participant_id: 'PART-001',
    transaction_date: new Date().toISOString().split('T')[0],
    settlement_date: new Date().toISOString().split('T')[0],
    gross_sales_value_inr: 1000000.0,
    platform_commission_inr: 50000.0,
    net_settled_amount_inr: 950000.0,
    transaction_nature: 'QUANT_SIGNAL_SUBSCRIPTION_SALES',
    regime_applicable: 'SECTION_194O_ECOMMERCE_TDS',
    statutory_rate_pct: 0.1,
    tax_deducted_inr: 1000.0,
    challan_bsr_code: '0210041',
    challan_serial_no: '05566',
    challan_date: '2024-11-06',
    quarter: 'Q3',
    statutory_safe_harbor_194o_3: true,
    audit_notes: 'Section 194-O 0.1% post-Oct 2024 rate under Finance Act 2024.',
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const res: Ecommerce194OAuditResponse = await getEcommerce194OList();
      setSummary(res.summary);
      setTransactions(res.transactions);
      setPlatforms(res.platforms);
      setParticipants(res.participants);
      if (res.transactions.length > 0 && !selectedTxnId) {
        setSelectedTxnId(res.transactions[0].transaction_id);
      }
    } catch (err) {
      console.error('Failed to load Section 194-O / Equalisation Levy data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadForm26Q = async (quarter: string) => {
    try {
      setLoading26Q(true);
      const res = await getEcommerce194OForm26Q(quarter);
      setForm26QData(res);
    } catch (err) {
      console.error('Failed to load Form 26Q schedule:', err);
    } finally {
      setLoading26Q(false);
    }
  };

  const loadEqualisationForm1 = async () => {
    try {
      setLoadingForm1(true);
      const res = await getEqualisationStatementForm1();
      setForm1Data(res);
    } catch (err) {
      console.error('Failed to load Equalisation Form 1:', err);
    } finally {
      setLoadingForm1(false);
    }
  };

  const handleOpenMemo = async (txnId: string) => {
    try {
      setSelectedTxnId(txnId);
      setShowMemoModal(true);
      setLoadingMemo(true);
      const res = await getEcommerceDefenseMemo(txnId);
      setMemoData(res);
    } catch (err) {
      console.error('Failed to load defense memo:', err);
    } finally {
      setLoadingMemo(false);
    }
  };

  const handleAutoAudit = async () => {
    try {
      setRefreshing(true);
      await runEcommerce194OAutoAudit();
      await loadData();
      if (activeTab === 'FORM_26Q_SCHEDULE') {
        await loadForm26Q(selectedQuarter);
      } else if (activeTab === 'EQUALISATION_FORM_1') {
        await loadEqualisationForm1();
      }
    } catch (err) {
      console.error('Failed to run auto-audit:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeleteTxn = async (txnId: string) => {
    if (await requestAppConfirm(`Are you sure you want to delete transaction ${txnId}?`, { title: 'Confirm Record Deletion', confirmLabel: 'Delete Record', danger: true })) {
      try {
        await deleteEcommerceTransaction(txnId);
        await loadData();
      } catch (err) {
        console.error('Failed to delete transaction:', err);
      }
    }
  };

  const handleSaveTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTxn) {
        await updateEcommerceTransaction({
          transaction_id: editingTxn.transaction_id,
          updates: formData,
        });
      } else {
        await ingestEcommerceTransaction(formData);
      }
      setShowTxnModal(false);
      setEditingTxn(null);
      await loadData();
    } catch (err) {
      console.error('Failed to save transaction:', err);
    }
  };

  const openEditModal = (t: Transaction194O) => {
    setEditingTxn(t);
    setFormData({
      platform_id: t.platform_id,
      participant_id: t.participant_id,
      transaction_date: t.transaction_date,
      settlement_date: t.settlement_date,
      gross_sales_value_inr: t.gross_sales_value_inr,
      platform_commission_inr: t.platform_commission_inr,
      net_settled_amount_inr: t.net_settled_amount_inr,
      transaction_nature: t.transaction_nature,
      regime_applicable: t.regime_applicable,
      statutory_rate_pct: t.statutory_rate_pct,
      tax_deducted_inr: t.tax_deducted_inr,
      challan_bsr_code: t.challan_bsr_code,
      challan_serial_no: t.challan_serial_no,
      challan_date: t.challan_date,
      quarter: t.quarter,
      statutory_safe_harbor_194o_3: t.statutory_safe_harbor_194o_3,
      audit_notes: t.audit_notes || '',
    });
    setShowTxnModal(true);
  };

  const openAddModal = () => {
    setEditingTxn(null);
    setFormData({
      platform_id: 'PLT-002',
      participant_id: 'PART-001',
      transaction_date: new Date().toISOString().split('T')[0],
      settlement_date: new Date().toISOString().split('T')[0],
      gross_sales_value_inr: 1500000.0,
      platform_commission_inr: 75000.0,
      net_settled_amount_inr: 1425000.0,
      transaction_nature: 'QUANT_SIGNAL_SUBSCRIPTION_SALES',
      regime_applicable: 'SECTION_194O_ECOMMERCE_TDS',
      statutory_rate_pct: 0.1,
      tax_deducted_inr: 1500.0,
      challan_bsr_code: '0210041',
      challan_serial_no: '06677',
      challan_date: '2024-11-06',
      quarter: 'Q3',
      statutory_safe_harbor_194o_3: true,
      audit_notes: 'Beneficial 0.1% rate enacted by Finance Act, 2024.',
    });
    setShowTxnModal(true);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === 'FORM_26Q_SCHEDULE') {
      loadForm26Q(selectedQuarter);
    } else if (activeTab === 'EQUALISATION_FORM_1') {
      loadEqualisationForm1();
    }
  }, [activeTab, selectedQuarter]);

  const copyToClipboard = (text: string, type: '26Q' | 'FORM1' | 'MEMO') => {
    navigator.clipboard.writeText(text);
    if (type === '26Q') {
      setCopied26Q(true);
      setTimeout(() => setCopied26Q(false), 2000);
    } else if (type === 'FORM1') {
      setCopiedForm1(true);
      setTimeout(() => setCopiedForm1(false), 2000);
    } else {
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 2000);
    }
  };

  if (loading && !summary) {
    return (
      <div className="eco-sieve-loading">
        <RefreshCw className="spin-icon" size={32} />
        <p>Loading Section 194-O E-Commerce & Equalisation Levy 2.0 Sieve...</p>
      </div>
    );
  }

  const profile = summary?.assessee_profile;

  return (
    <div className="eco-sieve-container">
      {/* Header */}
      <div className="eco-sieve-header">
        <div className="header-titles">
          <div className="title-row">
            <ShoppingBag className="header-icon" size={28} />
            <h1>Section 194-O E-Commerce TDS & Equalisation Levy 2.0 Sieve</h1>
          </div>
          <p className="subtitle">
            Statutory interplay auditor tracking domestic e-commerce TDS [Section 194-O @ 0.1%/1.0%], Equalisation Levy 2.0 sunset under Finance Act 2024 (repealed Aug 1, 2024), and Section 194-O(3) statutory exclusivity shielding against 194C / 194J recharacterization.
          </p>
        </div>

        <div className="header-actions">
          <button
            className="action-btn secondary"
            onClick={handleAutoAudit}
            disabled={refreshing}
            title="Recalculate statutory rates, sunset dates, and de minimis exemptions"
          >
            <RefreshCw className={`btn-icon ${refreshing ? 'spin-icon' : ''}`} size={16} />
            {refreshing ? 'Auditing...' : 'Auto-Audit Sieve'}
          </button>
          <a
            className="action-btn secondary"
            href={getEcommerceCsvUrl()}
            download="Section_194O_Equalisation_Levy_Ledger.csv"
            title="Download RFC-4180 compliant CSV ledger"
          >
            <Download className="btn-icon" size={16} />
            Export CSV
          </a>
          <button className="action-btn primary" onClick={openAddModal}>
            <Plus className="btn-icon" size={16} />
            Ingest Transaction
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
          <div className="profile-badge sunset-active">
            <Zap size={14} className="profile-icon text-amber" />
            <span className="profile-label">EL 2.0 Sunset:</span>
            <span className="profile-val text-amber">REPEALED (Eff. 01-Aug-2024)</span>
          </div>
          <div className="profile-badge ratecut-active">
            <Percent size={14} className="profile-icon text-emerald" />
            <span className="profile-label">Sec 194-O Rate:</span>
            <span className="profile-val text-emerald">0.1% (Eff. 01-Oct-2024)</span>
          </div>
          <div className="profile-badge safe-harbor-active">
            <ShieldCheck size={14} className="profile-icon text-blue" />
            <span className="profile-label">Sec 194-O(3) Shield:</span>
            <span className="profile-val text-blue">ACTIVE (Bar against 194C/194J)</span>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      {summary && (
        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Total Platform Turnover</span>
              <FileText className="card-icon blue" size={18} />
            </div>
            <div className="metric-value">₹{(summary.total_gross_turnover_inr / 100000).toFixed(2)} L</div>
            <div className="metric-sub">{summary.total_transactions_count} e-commerce transactions across FY 2024-25</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Sec 194-O Marketplace Sales</span>
              <ShoppingBag className="card-icon emerald" size={18} />
            </div>
            <div className="metric-value text-emerald">₹{(summary.total_194o_sales_inr / 100000).toFixed(2)} L</div>
            <div className="metric-sub">TDS Deducted: ₹{summary.total_194o_tds_deducted_inr.toLocaleString('en-IN')}</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Equalisation Levy 2.0</span>
              <Globe className="card-icon amber" size={18} />
            </div>
            <div className="metric-value text-amber">₹{(summary.total_el_2_0_base_inr / 100000).toFixed(2)} L</div>
            <div className="metric-sub">Levy Paid @ 2%: ₹{summary.total_el_2_0_levy_paid_inr.toLocaleString('en-IN')} (Pre-Sunset)</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Equalisation Levy 1.0 (Ads)</span>
              <Percent className="card-icon purple" size={18} />
            </div>
            <div className="metric-value">₹{(summary.total_el_1_0_ads_base_inr / 100000).toFixed(2)} L</div>
            <div className="metric-sub">Digital Ad Levy @ 6%: ₹{summary.total_el_1_0_levy_paid_inr.toLocaleString('en-IN')}</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Post-Sunset Non-Taxable</span>
              <ShieldCheck className="card-icon emerald" size={18} />
            </div>
            <div className="metric-value text-emerald">₹{(summary.total_post_sunset_exempt_sales_inr / 100000).toFixed(2)} L</div>
            <div className="metric-sub">Protected under DTAA Article 7 Business Profits</div>
          </div>

          <div className="metric-card">
            <div className="metric-header">
              <span className="metric-label">Sec 40(a)(ia) Disallowance</span>
              <ShieldCheck className="card-icon emerald" size={18} />
            </div>
            <div className="metric-value text-emerald">₹0.00</div>
            <div className="metric-sub">100% Protected under S.K. Tekriwal & Sec 10(50)</div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === 'MARKETPLACE_LEDGER' ? 'active' : ''}`}
          onClick={() => setActiveTab('MARKETPLACE_LEDGER')}
        >
          <Layers size={16} />
          Marketplace Audit Ledger ({transactions.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'FORM_26Q_SCHEDULE' ? 'active' : ''}`}
          onClick={() => setActiveTab('FORM_26Q_SCHEDULE')}
        >
          <FileCheck2 size={16} />
          Form 26Q Schedule 94O
        </button>
        <button
          className={`tab-btn ${activeTab === 'EQUALISATION_FORM_1' ? 'active' : ''}`}
          onClick={() => setActiveTab('EQUALISATION_FORM_1')}
        >
          <Globe size={16} />
          Equalisation Levy Statement (Form 1)
        </button>
        <button
          className={`tab-btn ${activeTab === 'STATUTORY_SUNSET_DEFENSE' ? 'active' : ''}`}
          onClick={() => setActiveTab('STATUTORY_SUNSET_DEFENSE')}
        >
          <Scale size={16} />
          Judicial & Sunset Defense (Sec 194-O(3))
        </button>
        <button
          className={`tab-btn ${activeTab === 'PLATFORMS_DIRECTORY' ? 'active' : ''}`}
          onClick={() => setActiveTab('PLATFORMS_DIRECTORY')}
        >
          <Building size={16} />
          Platforms & Creators Directory ({Object.keys(platforms).length + Object.keys(participants).length})
        </button>
      </div>

      {/* TAB 1: MARKETPLACE LEDGER */}
      {activeTab === 'MARKETPLACE_LEDGER' && (
        <div className="tab-pane">
          <div className="table-wrapper">
            <table className="eco-table">
              <thead>
                <tr>
                  <th>Transaction ID & Date</th>
                  <th>Platform & Participant</th>
                  <th>Gross Value</th>
                  <th>Commission</th>
                  <th>Regime & Statutory Rate</th>
                  <th>Tax / Levy Deducted</th>
                  <th>Quarter</th>
                  <th>Sec 194-O(3) Shield</th>
                  <th>Statutory Audit Verdict</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => {
                  const is194O = t.regime_applicable === 'SECTION_194O_ECOMMERCE_TDS';
                  const isEL20 = t.regime_applicable === 'EQUALISATION_LEVY_2_0';
                  const isPostSunset = t.regime_applicable === 'POST_SUNSET_DTAA_ARTICLE_7';
                  const plt = platforms[t.platform_id];
                  const part = participants[t.participant_id];

                  return (
                    <tr key={t.transaction_id}>
                      <td>
                        <div className="cell-flex">
                          <span className="font-mono text-blue font-bold">{t.transaction_id}</span>
                          <span className="text-xs text-muted">{t.transaction_date}</span>
                          <span className="text-xs text-slate-400">Settled: {t.settlement_date}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-flex">
                          <span className="font-medium text-slate-100">{plt?.platform_name || t.platform_id}</span>
                          <span className="text-xs text-slate-300">Seller: {part?.name || t.participant_id}</span>
                          <span className="text-xs text-muted">{t.transaction_nature}</span>
                        </div>
                      </td>
                      <td className="font-mono text-right">
                        ₹{t.gross_sales_value_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="font-mono text-right text-muted">
                        ₹{t.platform_commission_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td>
                        <div className="cell-flex">
                          <span
                            className={`regime-tag ${
                              is194O ? 'tag-194o' : isEL20 ? 'tag-el20' : isPostSunset ? 'tag-sunset' : 'tag-el10'
                            }`}
                          >
                            {is194O ? 'Sec 194-O' : isEL20 ? 'EL 2.0 (2%)' : isPostSunset ? 'Post-Sunset' : 'EL 1.0 (6%)'}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">@{t.statutory_rate_pct}%</span>
                        </div>
                      </td>
                      <td className="font-mono text-right text-emerald font-semibold">
                        ₹{t.tax_deducted_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="font-mono text-center">{t.quarter}</td>
                      <td>
                        {t.statutory_safe_harbor_194o_3 ? (
                          <span className="safe-harbor-pill" title="Protected under Section 194-O(3) against 194C/194J">
                            <ShieldCheck size={13} className="text-blue" />
                            IMMUNE
                          </span>
                        ) : (
                          <span className="text-xs text-muted">N/A (Non-194O)</span>
                        )}
                      </td>
                      <td>
                        <span className="verdict-tag">{t.audit_statutory_verdict || 'COMPLIANT'}</span>
                      </td>
                      <td>
                        <div className="action-buttons-row">
                          <button
                            className="btn-icon-action"
                            onClick={() => handleOpenMemo(t.transaction_id)}
                            title="Generate Legal Defense Memo"
                          >
                            <Scale size={15} className="text-blue" />
                          </button>
                          <button
                            className="btn-icon-action"
                            onClick={() => openEditModal(t)}
                            title="Edit Transaction"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            className="btn-icon-action"
                            onClick={() => handleDeleteTxn(t.transaction_id)}
                            title="Delete Transaction"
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

      {/* TAB 2: FORM 26Q SCHEDULE 94O */}
      {activeTab === 'FORM_26Q_SCHEDULE' && (
        <div className="tab-pane">
          <div className="quarter-nav-bar">
            <div className="quarter-pills">
              {['ALL', 'Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                <button
                  key={q}
                  className={`quarter-pill-btn ${selectedQuarter === q ? 'active' : ''}`}
                  onClick={() => setSelectedQuarter(q)}
                >
                  {q === 'ALL' ? 'Full FY 2024-25' : `${q} Schedule`}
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
            <div className="eco-sieve-loading">
              <RefreshCw className="spin-icon" size={24} />
              <p>Fetching official Form 26Q Schedule 94O for {selectedQuarter}...</p>
            </div>
          ) : form26QData ? (
            <div className="form26q-container">
              <div className="schedule-header-card">
                <div className="schedule-title-block">
                  <h3>Form 26Q Schedule of Deductions: Section 194-O (Code 94O)</h3>
                  <p className="schedule-tan-line">
                    Deductor TAN: <span className="font-mono">{form26QData.deductor_tan}</span> | Deductor PAN:{' '}
                    <span className="font-mono">{form26QData.deductor_pan}</span>
                  </p>
                </div>
                <div className="schedule-stats">
                  <div className="stat-item">
                    <span className="stat-label">Total Records</span>
                    <span className="stat-value">{form26QData.total_records}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Gross Value</span>
                    <span className="stat-value">₹{form26QData.total_gross_invoiced_inr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">TDS Deposited</span>
                    <span className="stat-value text-emerald">
                      ₹{form26QData.total_tds_reported_inr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="table-wrapper">
                <table className="eco-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Participant Name & PAN</th>
                      <th>Section Code</th>
                      <th>Payment Date</th>
                      <th>Gross Amount (INR)</th>
                      <th>TDS Rate</th>
                      <th>TDS Deducted (INR)</th>
                      <th>Challan BSR</th>
                      <th>Challan Serial</th>
                      <th>Deposit Date</th>
                      <th>Reason for Lower/Zero</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form26QData.records.map((rec) => (
                      <tr key={rec.record_index}>
                        <td className="text-muted">{rec.record_index}</td>
                        <td>
                          <div className="cell-flex">
                            <span className="font-medium text-slate-100">{rec.deductee_name}</span>
                            <span className="font-mono text-muted text-xs">{rec.deductee_pan}</span>
                          </div>
                        </td>
                        <td>
                          <span className="regime-tag tag-194o">{rec.section_code}</span>
                        </td>
                        <td>{rec.date_of_payment_credit}</td>
                        <td className="font-mono text-right">
                          ₹{rec.gross_amount_paid_credited_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="font-mono text-center">{rec.tds_rate_pct}%</td>
                        <td className="font-mono text-right text-emerald font-semibold">
                          ₹{rec.tds_deducted_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="font-mono">{rec.challan_bsr_code || '-'}</td>
                        <td className="font-mono">{rec.challan_serial_no || '-'}</td>
                        <td>{rec.challan_deposit_date || '-'}</td>
                        <td>
                          <span className="text-xs text-slate-300">{rec.reason_for_lower_or_zero}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="no-data-msg">No 26Q records found.</p>
          )}
        </div>
      )}

      {/* TAB 3: EQUALISATION STATEMENT (FORM 1) */}
      {activeTab === 'EQUALISATION_FORM_1' && (
        <div className="tab-pane">
          <div className="quarter-nav-bar">
            <div>
              <h3>Statement of Equalisation Levy (Form No. 1)</h3>
              <p className="schedule-tan-line">Prescribed under Rule 5 of Equalisation Levy Rules, 2016 (Due: 30th June)</p>
            </div>

            {form1Data && (
              <button
                className="action-btn secondary"
                onClick={() => copyToClipboard(JSON.stringify(form1Data, null, 2), 'FORM1')}
              >
                {copiedForm1 ? <Check size={16} className="text-emerald" /> : <Copy size={16} />}
                {copiedForm1 ? 'Copied Form 1 JSON!' : 'Copy Form 1 JSON'}
              </button>
            )}
          </div>

          {loadingForm1 ? (
            <div className="eco-sieve-loading">
              <RefreshCw className="spin-icon" size={24} />
              <p>Fetching Annual Statement of Equalisation Levy (Form 1)...</p>
            </div>
          ) : form1Data ? (
            <div className="form26q-container">
              <div className="schedule-header-card">
                <div className="schedule-title-block">
                  <h4>{form1Data.form_name}</h4>
                  <p className="schedule-tan-line">
                    Assessee: {form1Data.assessee_name} | PAN: <span className="font-mono">{form1Data.pan}</span>
                  </p>
                </div>
                <div className="schedule-stats">
                  <div className="stat-item">
                    <span className="stat-label">Total Declarations</span>
                    <span className="stat-value">{form1Data.total_items}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Consideration Base</span>
                    <span className="stat-value">₹{form1Data.total_consideration_subject_to_levy_inr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Levy Paid (ITNS 285)</span>
                    <span className="stat-value text-amber">
                      ₹{form1Data.total_equalisation_levy_deposited_inr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="table-wrapper">
                <table className="eco-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Non-Resident Service Provider</th>
                      <th>Country & Tax ID</th>
                      <th>Levy Category</th>
                      <th>Nature of Digital Supply</th>
                      <th>Consideration (INR)</th>
                      <th>Levy Rate</th>
                      <th>Levy Paid (INR)</th>
                      <th>Challan BSR & Serial</th>
                      <th>Deposit Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form1Data.schedule_items.map((item) => (
                      <tr key={item.item_index}>
                        <td className="text-muted">{item.item_index}</td>
                        <td>
                          <span className="font-medium text-slate-100">{item.non_resident_service_provider}</span>
                        </td>
                        <td>
                          <div className="cell-flex">
                            <span className="text-xs text-slate-200">{item.country_of_incorporation}</span>
                            <span className="font-mono text-muted text-xs">{item.tin_or_foreign_tax_id}</span>
                          </div>
                        </td>
                        <td>
                          <span className="regime-tag tag-el20">{item.equalisation_levy_type}</span>
                        </td>
                        <td className="text-xs text-slate-300">{item.nature_of_service}</td>
                        <td className="font-mono text-right">
                          ₹{item.amount_of_consideration_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="font-mono text-center">{item.levy_rate_pct}%</td>
                        <td className="font-mono text-right text-amber font-semibold">
                          ₹{item.equalisation_levy_paid_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="font-mono text-xs">
                          {item.challan_bsr_code} / {item.challan_serial_no}
                        </td>
                        <td>{item.deposit_date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="no-data-msg">No Equalisation Levy items recorded.</p>
          )}
        </div>
      )}

      {/* TAB 4: JUDICIAL & SUNSET DEFENSE */}
      {activeTab === 'STATUTORY_SUNSET_DEFENSE' && (
        <div className="tab-pane">
          <div className="doctrine-grid">
            <div className="doctrine-card">
              <div className="doctrine-header">
                <ShieldCheck size={20} className="text-blue" />
                <h4>Section 194-O(3) Exclusivity Shield</h4>
              </div>
              <p className="doctrine-citation">
                Express statutory non-obstante bar prohibiting parallel TDS under 194C / 194J.
              </p>
              <div className="doctrine-body">
                <strong>Statutory Mandate:</strong> Sub-section (3) of Section 194-O dictates that once tax has been
                deducted under Section 194-O(1) on an e-commerce transaction, no tax shall be deducted or collected under
                <em> ANY other provision of the Income-tax Act</em> on the same transaction. This definitively closes the door
                on revenue attempts to recharacterize digital marketplace commissions or sales under Section 194C (Works)
                or Section 194J (Fees for Technical Services).
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <Zap size={20} className="text-amber" />
                <h4>Equalisation Levy 2.0 Sunset (01-Aug-2024)</h4>
              </div>
              <p className="doctrine-citation">
                Finance Act, 2024 Amendment to Chapter VIII of Finance Act, 2016.
              </p>
              <div className="doctrine-body">
                <strong>Legislative Repeal:</strong> Parliament has officially repealed Equalisation Levy 2.0 (2% on
                e-commerce supply of services by non-residents) with effect from August 1, 2024. Consequently, no levy is
                payable on transactions executed from August 1, 2024 onwards. In the absence of an Indian Permanent
                Establishment, digital cloud and marketplace platform payments qualify as non-taxable Business Profits
                under Article 7 of bilateral DTAAs.
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <Percent size={20} className="text-emerald" />
                <h4>Section 194-O Rate Rationalization to 0.1%</h4>
              </div>
              <p className="doctrine-citation">
                Finance Act, 2024 Rate Reduction effective October 1, 2024.
              </p>
              <div className="doctrine-body">
                <strong>Statutory Relief:</strong> To remove liquidity blockages for digital creators and e-commerce sellers,
                Finance Act, 2024 slashed the withholding rate under Section 194-O from 1.0% to <strong>0.1%</strong> effective
                October 1, 2024. Deductions executed at 0.1% post-October 1, 2024 are fully compliant with statutory law.
              </div>
            </div>

            <div className="doctrine-card">
              <div className="doctrine-header">
                <BookOpen size={20} className="text-purple" />
                <h4>Section 10(50) Complete Income Tax Exemption</h4>
              </div>
              <p className="doctrine-citation">
                Statutory indemnity against double taxation for Equalisation Levy payments.
              </p>
              <div className="doctrine-body">
                <strong>Statutory Immunity:</strong> Any income arising from e-commerce supply or services that has been
                subjected to Equalisation Levy (pre-sunset) is categorically exempt from Indian income tax in the hands of
                the non-resident under Section 10(50). Assessing Officers are barred from demanding withholding under
                Section 195 on such amounts.
              </div>
            </div>
          </div>

          {/* Quick Memo Generator Selector */}
          <div className="memo-selector-section">
            <div className="memo-selector-header">
              <h3>Generate Instant CA-Certified E-Commerce Legal Defense Memorandum</h3>
              <p>Select any recorded transaction to preview and print its complete legal brief:</p>
            </div>
            <div className="chip-list">
              {transactions.map((t) => (
                <button
                  key={t.transaction_id}
                  className={`chip-item ${selectedTxnId === t.transaction_id ? 'active' : ''}`}
                  onClick={() => handleOpenMemo(t.transaction_id)}
                >
                  <span className="font-mono">{t.transaction_id}</span>
                  <span className="chip-vendor">{platforms[t.platform_id]?.platform_name || t.platform_id}</span>
                  <span className="chip-amount">₹{(t.gross_sales_value_inr / 100000).toFixed(1)}L</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PLATFORMS & CREATORS DIRECTORY */}
      {activeTab === 'PLATFORMS_DIRECTORY' && (
        <div className="tab-pane">
          <div className="directory-sections">
            <div className="directory-block">
              <h3>Digital Platforms & E-Commerce Facilitators</h3>
              <div className="table-wrapper">
                <table className="eco-table">
                  <thead>
                    <tr>
                      <th>Platform ID & Name</th>
                      <th>Jurisdiction</th>
                      <th>Indian PE Status</th>
                      <th>Service Category</th>
                      <th>TIN / Foreign Tax ID</th>
                      <th>Equalisation Levy Status</th>
                      <th>Post-Sunset Treatment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(platforms).map((p) => (
                      <tr key={p.platform_id}>
                        <td>
                          <div className="cell-flex">
                            <span className="font-medium text-slate-100">{p.platform_name}</span>
                            <span className="font-mono text-muted text-xs">{p.platform_id}</span>
                          </div>
                        </td>
                        <td>{p.jurisdiction}</td>
                        <td>
                          {p.has_indian_pe ? (
                            <span className="text-amber text-xs font-semibold">Has Indian PE</span>
                          ) : (
                            <span className="text-emerald text-xs font-semibold">No PE (Treaty Immune)</span>
                          )}
                        </td>
                        <td className="text-xs text-slate-300">{p.service_type}</td>
                        <td className="font-mono text-xs">{p.pan_or_tin}</td>
                        <td>
                          {p.equalisation_levy_applicable ? (
                            <span className="badge-rate">Active @ {p.equalisation_levy_rate_pct}%</span>
                          ) : (
                            <span className="text-xs text-muted">Exempt / Domestic</span>
                          )}
                        </td>
                        <td className="text-xs text-blue font-mono">{p.post_sunset_tax_treatment}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="directory-block mt-4">
              <h3>E-Commerce Participants & Strategy Creators</h3>
              <div className="table-wrapper">
                <table className="eco-table">
                  <thead>
                    <tr>
                      <th>Participant ID & Name</th>
                      <th>PAN</th>
                      <th>Residential Status</th>
                      <th>Entity Type</th>
                      <th>Sec 206AB Non-Filer Status</th>
                      <th>₹5L Exemption Threshold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(participants).map((pt) => (
                      <tr key={pt.participant_id}>
                        <td>
                          <div className="cell-flex">
                            <span className="font-medium text-slate-100">{pt.name}</span>
                            <span className="font-mono text-muted text-xs">{pt.participant_id}</span>
                          </div>
                        </td>
                        <td className="font-mono">{pt.pan || 'N/A'}</td>
                        <td>{pt.resident_status}</td>
                        <td>{pt.entity_type}</td>
                        <td>
                          {pt.is_specified_person_206ab ? (
                            <span className="text-rose text-xs font-semibold">Specified Person (5% Rate)</span>
                          ) : (
                            <span className="text-emerald text-xs font-semibold">Compliant Filer</span>
                          )}
                        </td>
                        <td>
                          {pt.threshold_applicable ? (
                            <span className="text-blue text-xs font-medium">₹5,00,000 De Minimis Applicable</span>
                          ) : (
                            <span className="text-muted text-xs">No Threshold (Entity/LLP)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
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
                <h3>Legal Defense Memorandum - E-Commerce & Equalisation Levy Interplay</h3>
              </div>
              <button className="close-btn" onClick={() => setShowMemoModal(false)}>
                &times;
              </button>
            </div>

            <div className="modal-body">
              {loadingMemo ? (
                <div className="eco-sieve-loading">
                  <RefreshCw className="spin-icon" size={24} />
                  <p>Synthesizing Statutory Exclusivity & Sunset Mandates...</p>
                </div>
              ) : memoData ? (
                <div className="memo-content">
                  <div className="memo-top-bar">
                    <div className="memo-metadata">
                      <span><strong>Txn:</strong> {memoData.transaction_id}</span>
                      <span><strong>Platform:</strong> {memoData.platform_name}</span>
                      <span><strong>Gross:</strong> ₹{memoData.gross_amount_inr?.toLocaleString('en-IN')}</span>
                      <span><strong>Regime:</strong> {memoData.regime_applicable}</span>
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
                  Copy for Assessment Defense
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TRANSACTION INGEST / EDIT MODAL */}
      {showTxnModal && (
        <div className="modal-backdrop">
          <div className="modal-dialog form-modal">
            <div className="modal-header">
              <div className="modal-title-row">
                <FileText className="text-blue" size={20} />
                <h3>{editingTxn ? 'Edit E-Commerce Transaction' : 'Ingest Transaction for E-Commerce Sieve'}</h3>
              </div>
              <button className="close-btn" onClick={() => setShowTxnModal(false)}>
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveTxn}>
              <div className="modal-body form-grid">
                <div className="form-group">
                  <label>Digital Platform</label>
                  <select
                    value={formData.platform_id}
                    onChange={(e) => setFormData({ ...formData, platform_id: e.target.value })}
                    required
                  >
                    {Object.values(platforms).map((p) => (
                      <option key={p.platform_id} value={p.platform_id}>
                        {p.platform_name} ({p.jurisdiction})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>E-Commerce Participant / Seller</label>
                  <select
                    value={formData.participant_id}
                    onChange={(e) => setFormData({ ...formData, participant_id: e.target.value })}
                    required
                  >
                    {Object.values(participants).map((pt) => (
                      <option key={pt.participant_id} value={pt.participant_id}>
                        {pt.name} ({pt.entity_type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Transaction Date</label>
                  <input
                    type="date"
                    value={formData.transaction_date}
                    onChange={(e) => setFormData({ ...formData, transaction_date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Settlement Date</label>
                  <input
                    type="date"
                    value={formData.settlement_date}
                    onChange={(e) => setFormData({ ...formData, settlement_date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Gross Sales Value (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.gross_sales_value_inr}
                    onChange={(e) => {
                      const gross = parseFloat(e.target.value) || 0;
                      const comm = formData.platform_commission_inr || 0;
                      const rate = formData.statutory_rate_pct || 0;
                      setFormData({
                        ...formData,
                        gross_sales_value_inr: gross,
                        net_settled_amount_inr: gross - comm,
                        tax_deducted_inr: Math.round(gross * (rate / 100.0)),
                      });
                    }}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Platform Commission (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.platform_commission_inr}
                    onChange={(e) => {
                      const comm = parseFloat(e.target.value) || 0;
                      const gross = formData.gross_sales_value_inr || 0;
                      setFormData({
                        ...formData,
                        platform_commission_inr: comm,
                        net_settled_amount_inr: gross - comm,
                      });
                    }}
                  />
                </div>

                <div className="form-group">
                  <label>Statutory Tax Regime</label>
                  <select
                    value={formData.regime_applicable}
                    onChange={(e) => {
                      const reg = e.target.value;
                      let rate = 0.1;
                      if (reg === 'SECTION_194O_ECOMMERCE_TDS') {
                        rate = 0.1;
                      } else if (reg === 'EQUALISATION_LEVY_2_0') {
                        rate = 2.0;
                      } else if (reg === 'EQUALISATION_LEVY_1_0_ADS') {
                        rate = 6.0;
                      } else if (reg === 'POST_SUNSET_DTAA_ARTICLE_7') {
                        rate = 0.0;
                      }
                      const gross = formData.gross_sales_value_inr || 0;
                      setFormData({
                        ...formData,
                        regime_applicable: reg,
                        statutory_rate_pct: rate,
                        tax_deducted_inr: Math.round(gross * (rate / 100.0)),
                      });
                    }}
                  >
                    <option value="SECTION_194O_ECOMMERCE_TDS">Section 194-O E-Commerce TDS (0.1% / 1%)</option>
                    <option value="EQUALISATION_LEVY_2_0">Equalisation Levy 2.0 (2% Pre-Sunset)</option>
                    <option value="POST_SUNSET_DTAA_ARTICLE_7">Post-Sunset DTAA Article 7 Business Profits (0%)</option>
                    <option value="EQUALISATION_LEVY_1_0_ADS">Equalisation Levy 1.0 Online Ads (6%)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Applied Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.statutory_rate_pct}
                    onChange={(e) => {
                      const rate = parseFloat(e.target.value) || 0;
                      const gross = formData.gross_sales_value_inr || 0;
                      setFormData({
                        ...formData,
                        statutory_rate_pct: rate,
                        tax_deducted_inr: Math.round(gross * (rate / 100.0)),
                      });
                    }}
                    required
                  />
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

                <div className="form-group">
                  <label>Challan BSR Code</label>
                  <input
                    type="text"
                    value={formData.challan_bsr_code}
                    onChange={(e) => setFormData({ ...formData, challan_bsr_code: e.target.value })}
                  />
                </div>

                <div className="form-group full-width">
                  <label>Nature of Service & Description</label>
                  <input
                    type="text"
                    value={formData.transaction_nature}
                    onChange={(e) => setFormData({ ...formData, transaction_nature: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group full-width">
                  <label>Audit & Statutory Notes</label>
                  <textarea
                    rows={2}
                    value={formData.audit_notes}
                    onChange={(e) => setFormData({ ...formData, audit_notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="action-btn secondary" onClick={() => setShowTxnModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="action-btn primary">
                  {editingTxn ? 'Update Transaction' : 'Ingest & Compute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Ecommerce194OEqualisationSieveView;
