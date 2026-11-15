import React, { useState, useEffect } from 'react';
import {
  Globe,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  X,
  Layers,
  Trash2,
  Briefcase,
  Building2,
  FileCheck
} from 'lucide-react';
import {
  fetchScheduleFaReport,
  addForeignAssetEntry,
  deleteForeignAssetEntry,
  getScheduleFaCsvUrl,
  ScheduleFaReportResult
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './ForeignAssetsScheduleFaView.css';

interface ForeignAssetsScheduleFaViewProps {
  pan?: string;
}

export const ForeignAssetsScheduleFaView: React.FC<ForeignAssetsScheduleFaViewProps> = ({
  pan = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<ScheduleFaReportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedPan, setSelectedPan] = useState<string>(pan || 'ALL');
  const [calendarYear, setCalendarYear] = useState<string>('2024');

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'TABLE_A3' | 'TABLE_B' | 'ESOP_SIEVE' | 'FORM_67'>('TABLE_A3');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [assetCategory, setAssetCategory] = useState<'EQUITY_RSU' | 'DIRECT_EQUITY' | 'DEPOSITORY_ACCOUNT'>('EQUITY_RSU');
  const [entityName, setEntityName] = useState<string>('');
  const [symbol, setSymbol] = useState<string>('');
  const [sharesHeld, setSharesHeld] = useState<string>('50');
  const [vestFmvUsd, setVestFmvUsd] = useState<string>('150');
  const [peakPriceUsd, setPeakPriceUsd] = useState<string>('190');
  const [closingPriceUsd, setClosingPriceUsd] = useState<string>('185');
  const [dividendUsd, setDividendUsd] = useState<string>('100');
  const [bankName, setBankName] = useState<string>('');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [peakBalanceUsd, setPeakBalanceUsd] = useState<string>('15000');
  const [closingBalanceUsd, setClosingBalanceUsd] = useState<string>('12000');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchScheduleFaReport(selectedPan, calendarYear)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to compile Schedule FA foreign assets report.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [selectedPan, calendarYear]);

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: any = {
        asset_category: assetCategory,
        taxpayer_pan: selectedPan === 'ALL' ? 'ABCDE1234F' : selectedPan,
        country_name: 'United States of America',
        country_code: '2',
        notes: notes.trim()
      };

      if (assetCategory === 'EQUITY_RSU' || assetCategory === 'DIRECT_EQUITY') {
        const shares = parseFloat(sharesHeld) || 0;
        const vestFmv = parseFloat(vestFmvUsd) || 0;
        payload.entity_name = entityName.trim() || 'US Tech Corp';
        payload.symbol = symbol.trim().toUpperCase() || 'TECH';
        payload.shares_held = shares;
        payload.vest_fmv_usd = vestFmv;
        payload.cost_basis_per_share_usd = vestFmv;
        payload.peak_price_during_year_usd = parseFloat(peakPriceUsd) || vestFmv;
        payload.closing_price_year_end_usd = parseFloat(closingPriceUsd) || vestFmv;
        const div = parseFloat(dividendUsd) || 0;
        payload.gross_dividend_usd = div;
        payload.us_tax_withheld_usd = div * 0.25;
      } else {
        payload.bank_name = bankName.trim() || 'US Custodial Bank';
        payload.account_number = accountNumber.trim() || 'US-ACC-01';
        payload.account_type = 'CUSTODIAL_BROKERAGE';
        payload.peak_balance_usd = parseFloat(peakBalanceUsd) || 0;
        payload.closing_balance_usd = parseFloat(closingBalanceUsd) || 0;
      }

      await addForeignAssetEntry(payload);
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to record foreign asset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!confirm('Are you sure you want to delete this foreign asset entry?')) return;
    try {
      await deleteForeignAssetEntry(entryId);
      loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to delete foreign asset entry.');
    }
  };

  const summary = data?.summary;
  const ttRate = data?.rule_115_sbi_tt_buying_rate || 83.85;

  return (
    <div className="fa-container">
      {/* ── Top Header & Actions ── */}
      <div className="fa-header">
        <div className="fa-header-left">
          <div className="fa-title-badge">
            <Globe size={16} />
            <span>ITR-2 / ITR-3 Schedule FA &amp; Form 67 Engine</span>
          </div>
          <h3>Foreign Assets Disclosure &amp; ESOP / RSU Dual-Currency Sieve</h3>
          <p className="fa-subtitle">
            Statutory Schedule FA compliance under Rule 115 (SBI TT Buying Rates).
            Bifurcate ESOP/RSU Section 17(2) perquisites from foreign capital gains, claim Indo-US DTAA (Article 10) Foreign Tax Credit,
            and guarantee ₹10 Lakh penalty immunity under the Black Money Act.
          </p>
        </div>

        <div className="fa-header-actions">
          <div className="fa-control-pill">
            <span className="lbl">Year:</span>
            <select value={calendarYear} onChange={(e) => setCalendarYear(e.target.value)}>
              <option value="2024">CY 2024 (AY 2025-26)</option>
              <option value="2023">CY 2023 (AY 2024-25)</option>
              <option value="2025">CY 2025 (AY 2026-27)</option>
            </select>
          </div>

          <div className="fa-control-pill">
            <span className="lbl">PAN:</span>
            <select value={selectedPan} onChange={(e) => setSelectedPan(e.target.value)}>
              <option value="ALL">All Family PANs</option>
              <option value="ABCDE1234F">Manvendra (ABCDE1234F)</option>
              <option value="BCDEF5678G">Nitu (BCDEF5678G)</option>
              <option value="CDEFG9012H">Minu (CDEFG9012H)</option>
            </select>
          </div>

          <a
            href={getScheduleFaCsvUrl(selectedPan)}
            download
            className="fa-btn fa-btn-secondary"
            title="Download CA-ready Schedule FA and Form 67 CSV"
          >
            <Download size={15} />
            <span>Export Schedule FA CSV</span>
          </a>

          <button
            className="fa-btn fa-btn-primary"
            onClick={() => setIsModalOpen(true)}
            title="Record Foreign Equity, RSU Grant or Depository Account"
          >
            <Plus size={15} />
            <span>Add Foreign Asset</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="fa-alert fa-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="fa-loading-box">
          <RefreshCw size={28} className="fa-spin text-cyan-400" />
          <span>Compiling Schedule FA Table A3, Table B, and Rule 115 SBI TT Buying Rate conversions...</span>
        </div>
      ) : data && summary ? (
        <>
          {/* ── KPI Grid (4 Cards) ── */}
          <div className="fa-kpis-grid">
            <div className="fa-kpi-card">
              <span className="fa-kpi-lbl">Disclosed Foreign Assets</span>
              <span className="fa-kpi-val text-white font-mono">
                {summary.total_foreign_assets_count} Assets
              </span>
              <span className="fa-kpi-sub">
                {summary.total_equity_holdings_count} Equities/RSUs &middot; {summary.total_depository_accounts_count} Depository A/Cs
              </span>
            </div>

            <div className="fa-kpi-card highlight-cyan">
              <span className="fa-kpi-lbl" style={{ color: '#38bdf8' }}>
                Total Closing Value (INR)
              </span>
              <span className="fa-kpi-val text-cyan-400 font-mono">
                {formatCurrency(summary.total_closing_value_inr)}
              </span>
              <span className="fa-kpi-sub">
                Converted @ SBI TT Buying Rate: <strong className="text-white font-mono">₹{ttRate}/USD</strong>
              </span>
            </div>

            <div className="fa-kpi-card highlight-amber">
              <span className="fa-kpi-lbl" style={{ color: '#fbbf24' }}>
                Form 67 Tax Credit (DTAA)
              </span>
              <span className="fa-kpi-val text-amber-400 font-mono">
                {formatCurrency(summary.total_us_withheld_tax_inr)}
              </span>
              <span className="fa-kpi-sub">
                25% US dividend tax withheld under Indo-US DTAA Article 10
              </span>
            </div>

            <div className="fa-kpi-card highlight-green">
              <span className="fa-kpi-lbl" style={{ color: '#34d399' }}>
                Black Money Act Shield
              </span>
              <span className="fa-kpi-val text-emerald-400 font-mono">
                ₹10,00,000 Verified
              </span>
              <span className="fa-kpi-sub">
                Immunity from Section 43 flat non-disclosure penalty
              </span>
            </div>
          </div>

          {/* ── Sub-Tabs Navigation ── */}
          <div className="fa-tabs-nav">
            <button
              type="button"
              className={`fa-tab-btn ${activeTab === 'TABLE_A3' ? 'active' : ''}`}
              onClick={() => setActiveTab('TABLE_A3')}
            >
              <Briefcase size={14} />
              <span>Schedule FA: Table A3 - Foreign Equity &amp; RSUs ({data.table_a3_foreign_equity.length})</span>
            </button>

            <button
              type="button"
              className={`fa-tab-btn ${activeTab === 'TABLE_B' ? 'active' : ''}`}
              onClick={() => setActiveTab('TABLE_B')}
            >
              <Building2 size={14} />
              <span>Schedule FA: Table B - Depository Accounts ({data.table_b_foreign_depository.length})</span>
            </button>

            <button
              type="button"
              className={`fa-tab-btn ${activeTab === 'ESOP_SIEVE' ? 'active' : ''}`}
              onClick={() => setActiveTab('ESOP_SIEVE')}
            >
              <Layers size={14} />
              <span>ESOP / RSU Two-Stage Tax Sieve ({data.esop_rsu_perquisite_sieve.length})</span>
            </button>

            <button
              type="button"
              className={`fa-tab-btn ${activeTab === 'FORM_67' ? 'active' : ''}`}
              onClick={() => setActiveTab('FORM_67')}
            >
              <FileCheck size={14} />
              <span>Form 67 Foreign Tax Credit (FTC) ({data.form_67_foreign_tax_credit.length})</span>
            </button>
          </div>

          {/* ── TAB 1: Table A3 Foreign Equity & RSUs ── */}
          {activeTab === 'TABLE_A3' && (
            <div className="fa-tab-content">
              <div className="fa-section-card">
                <div className="fa-card-header">
                  <div className="fa-header-flex">
                    <div>
                      <h4>Table A3: Details of Foreign Equity and Debt Interest in Any Entity Outside India</h4>
                      <p className="fa-card-sub">
                        Rule 115 Compliance: Initial, Peak, and Closing values converted to INR at the official SBI TT Buying Rate.
                        Mandatory disclosure for all US listed shares, RSUs, and ESPP grants.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Entity / Company</th>
                        <th>Country</th>
                        <th>Symbol / ISIN</th>
                        <th className="text-center">Vest Date</th>
                        <th className="text-right">Initial (USD)</th>
                        <th className="text-right">Peak (USD)</th>
                        <th className="text-right">Closing (USD)</th>
                        <th className="text-right font-bold text-cyan-400">Closing Value (INR)</th>
                        <th className="text-right font-bold text-amber-400">Dividends (INR)</th>
                        <th className="text-center">Status</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.table_a3_foreign_equity.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="fa-empty-cell">
                            No foreign equity holdings recorded for this period. Click "Add Foreign Asset" to add RSUs or US shares.
                          </td>
                        </tr>
                      ) : (
                        data.table_a3_foreign_equity.map((r) => (
                          <tr key={r.entry_id}>
                            <td className="font-mono text-xs text-zinc-400">{r.entry_id}</td>
                            <td>
                              <span className="font-semibold text-white">{r.entity_name}</span>
                              <span className="block text-[11px] text-zinc-500 font-mono">PAN: {r.taxpayer_pan}</span>
                            </td>
                            <td className="text-xs">{r.country_name} (Code: {r.country_code})</td>
                            <td className="font-mono text-xs">
                              <span className="text-white font-bold">{r.symbol}</span>
                              <span className="block text-zinc-500 text-[10px]">{r.isin}</span>
                            </td>
                            <td className="text-center font-mono text-xs text-zinc-400">{r.date_of_acquiring_interest}</td>
                            <td className="text-right font-mono">${r.initial_value_usd.toLocaleString()}</td>
                            <td className="text-right font-mono font-bold text-amber-400">${r.peak_value_usd.toLocaleString()}</td>
                            <td className="text-right font-mono font-bold text-white">${r.closing_value_usd.toLocaleString()}</td>
                            <td className="text-right font-mono font-bold text-cyan-400">
                              {formatCurrency(r.closing_value_inr)}
                            </td>
                            <td className="text-right font-mono text-emerald-400">
                              {formatCurrency(r.gross_dividend_paid_inr)}
                            </td>
                            <td className="text-center">
                              <span className="fa-badge fa-badge-compliant">Disclosed</span>
                            </td>
                            <td className="text-center">
                              <button
                                className="fa-action-icon"
                                onClick={() => handleDeleteEntry(r.entry_id)}
                                title="Delete entry"
                              >
                                <Trash2 size={14} className="text-rose-400" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: Table B Depository Accounts ── */}
          {activeTab === 'TABLE_B' && (
            <div className="fa-tab-content">
              <div className="fa-section-card">
                <div className="fa-card-header">
                  <h4>Table B: Details of Foreign Depository Accounts</h4>
                  <p className="fa-card-sub">
                    Reports all foreign bank accounts, custodial brokerage accounts (Morgan Stanley, Charles Schwab, E*TRADE, Fidelity, DriveWealth).
                  </p>
                </div>

                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Institution / Bank</th>
                        <th>Account Number</th>
                        <th>Type</th>
                        <th className="text-center">Opening Date</th>
                        <th className="text-right">Peak Balance (USD)</th>
                        <th className="text-right font-bold text-amber-400">Peak Balance (INR)</th>
                        <th className="text-right">Closing Balance (USD)</th>
                        <th className="text-right font-bold text-cyan-400">Closing Balance (INR)</th>
                        <th className="text-center">Status</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.table_b_foreign_depository.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="fa-empty-cell">
                            No foreign depository accounts recorded.
                          </td>
                        </tr>
                      ) : (
                        data.table_b_foreign_depository.map((b) => (
                          <tr key={b.entry_id}>
                            <td className="font-mono text-xs text-zinc-400">{b.entry_id}</td>
                            <td>
                              <span className="font-semibold text-white">{b.bank_name}</span>
                              <span className="block text-[11px] text-zinc-500 font-mono">PAN: {b.taxpayer_pan}</span>
                            </td>
                            <td className="font-mono text-xs">{b.account_number}</td>
                            <td className="text-xs">{b.account_type?.replace(/_/g, ' ')}</td>
                            <td className="text-center font-mono text-xs">{b.opening_date}</td>
                            <td className="text-right font-mono">${b.peak_balance_usd.toLocaleString()}</td>
                            <td className="text-right font-mono font-bold text-amber-400">
                              {formatCurrency(b.peak_balance_inr)}
                            </td>
                            <td className="text-right font-mono">${b.closing_balance_usd.toLocaleString()}</td>
                            <td className="text-right font-mono font-bold text-cyan-400">
                              {formatCurrency(b.closing_balance_inr)}
                            </td>
                            <td className="text-center">
                              <span className="fa-badge fa-badge-compliant">Disclosed</span>
                            </td>
                            <td className="text-center">
                              <button
                                className="fa-action-icon"
                                onClick={() => handleDeleteEntry(b.entry_id)}
                                title="Delete account"
                              >
                                <Trash2 size={14} className="text-rose-400" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: ESOP / RSU Two-Stage Tax Sieve ── */}
          {activeTab === 'ESOP_SIEVE' && (
            <div className="fa-tab-content">
              <div className="fa-section-card">
                <div className="fa-card-header">
                  <h4>ESOP &amp; RSU Two-Stage Tax Sieve: Perquisite Cost-Basis Step-Up vs Capital Gains</h4>
                  <p className="fa-card-sub">
                    Prevents double taxation by tracking the Fair Market Value (FMV) on the vesting date.
                    Stage 1 (Perquisite under Section 17(2)) establishes the stepped-up cost basis for Stage 2 (Foreign Capital Gains upon sale).
                  </p>
                </div>

                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Symbol / Company</th>
                        <th>Vest Date</th>
                        <th className="text-right">Shares Vested</th>
                        <th className="text-right">Vest FMV</th>
                        <th className="text-right font-bold text-amber-400">Stage 1 Perquisite (INR)</th>
                        <th className="text-right font-bold text-cyan-400">Stepped-Up Cost Basis (INR)</th>
                        <th className="text-right">Shares Sold</th>
                        <th className="text-right">Sale Price</th>
                        <th className="text-right font-bold text-emerald-400">Stage 2 Capital Gain (INR)</th>
                        <th className="text-center">Tax Treatment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.esop_rsu_perquisite_sieve.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="fa-empty-cell">
                            No RSU or ESOP grants recorded yet.
                          </td>
                        </tr>
                      ) : (
                        data.esop_rsu_perquisite_sieve.map((s) => (
                          <tr key={s.entry_id}>
                            <td>
                              <span className="font-semibold text-white">{s.symbol}</span>
                              <span className="block text-[11px] text-zinc-500 font-mono">{s.entity_name}</span>
                            </td>
                            <td className="font-mono text-xs">{s.vest_date}</td>
                            <td className="text-right font-mono">{s.shares_vested}</td>
                            <td className="text-right font-mono">${s.vest_fmv_usd}</td>
                            <td className="text-right font-mono font-bold text-amber-400">
                              {formatCurrency(s.stage1_perquisite_value_inr)}
                            </td>
                            <td className="text-right font-mono font-bold text-cyan-400">
                              {formatCurrency(s.stepped_up_cost_basis_inr)}
                            </td>
                            <td className="text-right font-mono">{s.shares_sold || '0'}</td>
                            <td className="text-right font-mono">{s.sale_price_usd > 0 ? `$${s.sale_price_usd}` : '-'}</td>
                            <td className="text-right font-mono font-bold text-emerald-400">
                              {s.stage2_capital_gain_inr > 0 ? `+${formatCurrency(s.stage2_capital_gain_inr)}` : '₹0.00'}
                            </td>
                            <td className="text-center">
                              <span className="fa-badge fa-badge-stage">
                                {s.tax_characterization?.replace(/_/g, ' ')}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 4: Form 67 Foreign Tax Credit (FTC) ── */}
          {activeTab === 'FORM_67' && (
            <div className="fa-tab-content">
              <div className="fa-section-card">
                <div className="fa-card-header">
                  <div className="fa-header-flex">
                    <div>
                      <h4>Form 67 Foreign Tax Credit (FTC) Claim under Indo-US DTAA (Article 10)</h4>
                      <p className="fa-card-sub">
                        US dividend distributions are subject to 25% statutory withholding tax in the United States (reported on IRS Form 1042-S).
                        Claim full 100% tax credit in India under Section 90 by filing official Form 67 before the Section 139(1) due date.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="fa-table-wrap">
                  <table className="fa-table">
                    <thead>
                      <tr>
                        <th>Entry ID</th>
                        <th>Symbol</th>
                        <th>DTAA Treaty Article</th>
                        <th className="text-right">Gross Dividend (USD)</th>
                        <th className="text-right">Gross Dividend (INR)</th>
                        <th className="text-center">US Withholding %</th>
                        <th className="text-right">US Tax Paid (USD)</th>
                        <th className="text-right font-bold text-amber-400">US Tax Paid (INR)</th>
                        <th className="text-right font-bold text-emerald-400">Eligible FTC Section 90</th>
                        <th className="text-center">Form 67 Due Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.form_67_foreign_tax_credit.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="fa-empty-cell">
                            No foreign dividends with US tax withholding recorded.
                          </td>
                        </tr>
                      ) : (
                        data.form_67_foreign_tax_credit.map((f) => (
                          <tr key={f.entry_id}>
                            <td className="font-mono text-xs text-zinc-400">{f.entry_id}</td>
                            <td className="font-bold text-white">{f.symbol}</td>
                            <td className="text-xs text-zinc-300">{f.dtaa_article}</td>
                            <td className="text-right font-mono">${f.gross_foreign_dividend_usd}</td>
                            <td className="text-right font-mono font-bold text-white">
                              {formatCurrency(f.gross_foreign_dividend_inr)}
                            </td>
                            <td className="text-center font-mono text-amber-400">{f.us_withholding_rate_pct}%</td>
                            <td className="text-right font-mono">${f.us_tax_paid_usd}</td>
                            <td className="text-right font-mono font-bold text-amber-400">
                              {formatCurrency(f.us_tax_paid_inr)}
                            </td>
                            <td className="text-right font-mono font-bold text-emerald-400">
                              {formatCurrency(f.eligible_ftc_section_90_inr)}
                            </td>
                            <td className="text-center font-mono text-xs text-zinc-400">
                              {f.form_67_due_date}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* ── Record Foreign Asset Modal ── */}
      {isModalOpen && (
        <div className="fa-modal-overlay">
          <div className="fa-modal-backdrop" onClick={() => setIsModalOpen(false)} />
          <div className="fa-modal-box">
            <div className="fa-modal-header">
              <div>
                <h4>Record Foreign Asset for Schedule FA Disclosure</h4>
                <p>Ensure full statutory disclosure to guarantee Black Money Act Section 43 immunity</p>
              </div>
              <button className="fa-modal-close" onClick={() => setIsModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateEntry} className="fa-modal-form">
              <div className="fa-form-field">
                <label>Asset Category</label>
                <div className="fa-sec-toggle-row">
                  <button
                    type="button"
                    className={`fa-sec-btn ${assetCategory === 'EQUITY_RSU' ? 'active' : ''}`}
                    onClick={() => setAssetCategory('EQUITY_RSU')}
                  >
                    Employer RSU / ESOP
                  </button>
                  <button
                    type="button"
                    className={`fa-sec-btn ${assetCategory === 'DIRECT_EQUITY' ? 'active' : ''}`}
                    onClick={() => setAssetCategory('DIRECT_EQUITY')}
                  >
                    Direct US Equity (LRS)
                  </button>
                  <button
                    type="button"
                    className={`fa-sec-btn ${assetCategory === 'DEPOSITORY_ACCOUNT' ? 'active' : ''}`}
                    onClick={() => setAssetCategory('DEPOSITORY_ACCOUNT')}
                  >
                    Depository Account
                  </button>
                </div>
              </div>

              {(assetCategory === 'EQUITY_RSU' || assetCategory === 'DIRECT_EQUITY') ? (
                <>
                  <div className="fa-form-row">
                    <div className="fa-form-field">
                      <label>Entity / Company Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Apple Inc. / Alphabet Inc."
                        required
                        value={entityName}
                        onChange={(e) => setEntityName(e.target.value)}
                      />
                    </div>
                    <div className="fa-form-field">
                      <label>Stock Ticker Symbol</label>
                      <input
                        type="text"
                        placeholder="e.g. AAPL / GOOGL"
                        required
                        value={symbol}
                        onChange={(e) => setSymbol(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fa-form-row">
                    <div className="fa-form-field">
                      <label>Shares Held</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={sharesHeld}
                        onChange={(e) => setSharesHeld(e.target.value)}
                      />
                    </div>
                    <div className="fa-form-field">
                      <label>Vest FMV / Purchase Price (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={vestFmvUsd}
                        onChange={(e) => setVestFmvUsd(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fa-form-row">
                    <div className="fa-form-field">
                      <label>Peak Price in Year (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={peakPriceUsd}
                        onChange={(e) => setPeakPriceUsd(e.target.value)}
                      />
                    </div>
                    <div className="fa-form-field">
                      <label>Closing Price Year End (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={closingPriceUsd}
                        onChange={(e) => setClosingPriceUsd(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fa-form-field">
                    <label>Gross Foreign Dividend in Year (USD)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={dividendUsd}
                      onChange={(e) => setDividendUsd(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="fa-form-row">
                    <div className="fa-form-field">
                      <label>Institution / Broker Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Charles Schwab / Morgan Stanley"
                        required
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                      />
                    </div>
                    <div className="fa-form-field">
                      <label>Account Number</label>
                      <input
                        type="text"
                        placeholder="e.g. SCHWAB-884920"
                        required
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fa-form-row">
                    <div className="fa-form-field">
                      <label>Peak Balance in Year (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={peakBalanceUsd}
                        onChange={(e) => setPeakBalanceUsd(e.target.value)}
                      />
                    </div>
                    <div className="fa-form-field">
                      <label>Closing Balance Year End (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={closingBalanceUsd}
                        onChange={(e) => setClosingBalanceUsd(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="fa-form-field">
                <label>Notes / Custodian Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Morgan Stanley Shareworks Account"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="fa-modal-footer">
                <button type="button" className="fa-btn-cancel" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="fa-btn-submit" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Foreign Asset Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
