import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileSpreadsheet,
  Download,
  Printer,
  ShieldCheck,
  Calendar,
  Users,
  AlertCircle,
  Loader2,
  FileText,
  Clock,
  Archive,
  ExternalLink,
  Lock,
  Scale,
  Award,
  Home,
  Globe,
  Coins,
  Layers,
  FileCode2,
  FileDiff,
  ShieldAlert,
  Landmark,
  Building,
  Gift,
  Scissors,
  FileCheck,
  CreditCard,
  Flame,
  Banknote,
  Send,
  ArrowLeftRight,
  Percent,
  ShoppingBag
} from 'lucide-react';
import {
  fetchSchedule112AReport,
  getSchedule112ACsvUrl,
  getSchedule111ACsvUrl,
  getUnifiedTaxPackZipUrl,
  getTaxExecutiveSummaryHtmlUrl,
  Schedule112AResult
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { TaxAuditVaultDrawer } from './TaxAuditVaultDrawer';
import { AdvanceTaxComplianceView } from './AdvanceTaxComplianceView';
import { TaxDeductionOptimizerView } from './TaxDeductionOptimizerView';
import { FoTaxAuditView } from './FoTaxAuditView';
import { BuybackArbitrageView } from './BuybackArbitrageView';
import { CapitalGainsExemptionView } from './CapitalGainsExemptionView';
import { ForeignAssetsScheduleFaView } from './ForeignAssetsScheduleFaView';
import { HufTaxOptimizerView } from './HufTaxOptimizerView';
import { VdaTaxEngineView } from './VdaTaxEngineView';
import { MultiBrokerTaxSieveView } from './MultiBrokerTaxSieveView';
import { ItrJsonExporterView } from './ItrJsonExporterView';
import { CpcIntimationDiffView } from './CpcIntimationDiffView';
import { AisTisFeedbackView } from './AisTisFeedbackView';
import { PeakMarginAuditView } from './PeakMarginAuditView';
import { BankingComplianceSieveView } from './BankingComplianceSieveView';
import { IepfRecoveryConciergeView } from './IepfRecoveryConciergeView';
import { GiftTaxSieveView } from './GiftTaxSieveView';
import { DividendBonusStrippingSieveView } from './DividendBonusStrippingSieveView';
import { IncomeClubbingSieveView } from './IncomeClubbingSieveView';
import { TdsTcs206AbSieveView } from './TdsTcs206AbSieveView';
import { VdaTds194sSieveView } from './VdaTds194sSieveView';
import { LrsTcs206c1gSieveView } from './LrsTcs206c1gSieveView';
import { CashWithdrawal194nSieveView } from './CashWithdrawal194nSieveView';
import { SpeculativeLoss73SieveView } from './SpeculativeLoss73SieveView';
import { CapitalLoss74SieveView } from './CapitalLoss74SieveView';
import { ForeignRetirement89ASieveView } from './ForeignRetirement89ASieveView';
import { UnexplainedCredits115BbeSieveView } from './UnexplainedCredits115BbeSieveView';
import { CashLoan269ss269tSieveView } from './CashLoan269ss269tSieveView';
import { TransferPricing92ESieveView } from './TransferPricing92ESieveView';
import { BrokerPerks194RSieveView } from './BrokerPerks194RSieveView';
import { NonResidentRemittance195SieveView } from './NonResidentRemittance195SieveView';
import { TcsTds206C194QSieveView } from './TcsTds206C194QSieveView';
import { ThinCapitalization94BSieveView } from './ThinCapitalization94BSieveView';
import { Tds194J194CSieveView } from './Tds194J194CSieveView';
import { Ecommerce194OEqualisationSieveView } from './Ecommerce194OEqualisationSieveView';
import './Schedule112ATaxExporterView.css';

interface Schedule112ATaxExporterViewProps {
  accountId?: string;
}

export const Schedule112ATaxExporterView: React.FC<Schedule112ATaxExporterViewProps> = ({
  accountId = 'ALL'
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [fy, setFy] = useState<string>('2024-25');
  const [selectedTaxpayer, setSelectedTaxpayer] = useState<string>('ALL');

  const validSections = ['112A', '111A', 'ADVANCE_TAX', 'DEDUCTIONS_80C', 'FO_TAX_AUDIT', 'BUYBACK_ARBITRAGE', 'EXEMPTIONS_54', 'FOREIGN_ASSETS_FA', 'HUF_TAX_OPTIMIZER', 'VDA_TAX_115BBH', 'MULTI_BROKER_SIEVE', 'OFFICIAL_ITR_JSON', 'CPC_INTIMATION_DIFF', 'AIS_TIS_FEEDBACK', 'PEAK_MARGIN_AUDIT', 'BANKING_COMPLIANCE', 'IEPF_RECOVERY', 'GIFT_TAX_56_2_X', 'STRIPPING_94_7_8', 'CLUBBING_SEC_64', 'TDS_TCS_206AB', 'VDA_TDS_194S', 'LRS_TCS_206C1G', 'CASH_TDS_194N', 'SPECULATIVE_LOSS_73', 'CAPITAL_LOSS_74', 'FOREIGN_RETIREMENT_89A', 'UNEXPLAINED_CREDITS_115BBE', 'CASH_LOAN_269SS_269T', 'TRANSFER_PRICING_92E', 'BROKER_PERKS_194R', 'NON_RESIDENT_REMITTANCE_195', 'TCS_TDS_206C_194Q', 'THIN_CAP_94B', 'TDS_194J_194C', 'ECOMMERCE_194O_EL'] as const;
  type TaxSectionType = typeof validSections[number];

  const urlSection = searchParams.get('tax_section') as TaxSectionType | null;
  const [activeSection, setActiveSection] = useState<TaxSectionType>(() => {
    if (urlSection && (validSections as readonly string[]).includes(urlSection)) {
      return urlSection;
    }
    return '112A';
  });

  useEffect(() => {
    if (urlSection && (validSections as readonly string[]).includes(urlSection) && urlSection !== activeSection) {
      setActiveSection(urlSection);
    }
  }, [urlSection]);

  const handleSectionSelect = (section: TaxSectionType) => {
    setActiveSection(section);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tax_section', section);
      return next;
    });
  };

  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<Schedule112AResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isVaultOpen, setIsVaultOpen] = useState<boolean>(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchSchedule112AReport(fy, accountId, selectedTaxpayer)
      .then(res => {
        setData(res);
      })
      .catch(err => {
        setError(err?.message || 'Failed to generate Schedule 112A / 111A capital gains statements.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [fy, accountId, selectedTaxpayer]);

  const handlePrint = () => {
    window.print();
  };

  const filtered112ARows = (data?.schedule_112a || []).filter(r => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.share_unit_name.toLowerCase().includes(q) ||
      r.isin.toLowerCase().includes(q) ||
      r.taxpayer_name.toLowerCase().includes(q)
    );
  });

  const filtered111ARows = (data?.schedule_111a || []).filter(r => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.share_unit_name.toLowerCase().includes(q) ||
      r.isin.toLowerCase().includes(q) ||
      r.taxpayer_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="itr-tax-exporter-container">
      {/* ── Top Bar Controls ── */}
      <div className="itr-controls-bar">
        <div className="itr-controls-left">
          <div className="itr-selector-group">
            <label className="itr-label">
              <Calendar size={13} /> Financial Year:
            </label>
            <select
              value={fy}
              onChange={e => setFy(e.target.value)}
              className="itr-select"
            >
              <option value="2024-25">FY 2024-25 (AY 2025-26) · Budget 2024</option>
              <option value="2025-26">FY 2025-26 (AY 2026-27) · Budget 2024</option>
              <option value="2023-24">FY 2023-24 (AY 2024-25) · Pre-Budget</option>
            </select>
          </div>

          <div className="itr-selector-group">
            <label className="itr-label">
              <Users size={13} /> Taxpayer Scope:
            </label>
            <select
              value={selectedTaxpayer}
              onChange={e => setSelectedTaxpayer(e.target.value)}
              className="itr-select"
            >
              <option value="ALL">Consolidated Family (All Taxpayers)</option>
              <option value="Manvendra Pratap Singh">Manvendra Pratap Singh (ABCDE1234F)</option>
              <option value="Nitu Singh">Nitu Singh (FGHIJ5678K)</option>
              <option value="Minu Singh">Minu Singh (KLMNO9012P)</option>
            </select>
          </div>
        </div>

        <div className="itr-controls-right">
          <a
            href={getUnifiedTaxPackZipUrl(fy, accountId)}
            download
            className="itr-btn itr-btn-primary"
            style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#ffffff' }}
            title="Download complete CA Tax Audit Pack (ZIP) containing 112A, 111A, 234C, AIS matrix, Family JSON, and Executive HTML report"
          >
            <Archive size={14} /> CA Filing Pack (ZIP)
          </a>

          <a
            href={getTaxExecutiveSummaryHtmlUrl(fy, accountId)}
            target="_blank"
            rel="noopener noreferrer"
            className="itr-btn itr-btn-secondary"
            title="Open printable standalone Executive Tax Audit HTML Report in new tab"
          >
            <ExternalLink size={13} /> Executive Audit HTML
          </a>

          <a
            href={getSchedule112ACsvUrl(fy, accountId)}
            download
            className="itr-btn itr-btn-secondary"
            title="Download Schedule 112A formatted for direct upload into ITR offline utility or ClearTax"
          >
            <Download size={13} /> Schedule 112A CSV
          </a>

          <a
            href={getSchedule111ACsvUrl(fy, accountId)}
            download
            className="itr-btn itr-btn-secondary"
            title="Download Schedule 111A CSV"
          >
            <Download size={13} /> Schedule 111A CSV
          </a>

          <button
            type="button"
            onClick={() => setIsVaultOpen(true)}
            className="itr-btn itr-btn-secondary"
            title="Open Historical Tax Audit Vault to inspect versioned archives and SHA-256 integrity"
          >
            <Lock size={13} className="text-emerald-400" /> Historical Tax Vault
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="itr-btn itr-btn-icon"
            title="Print or Save Official PDF Statement"
          >
            <Printer size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="itr-loading-state">
          <Loader2 size={28} className="spin" style={{ color: 'var(--accent-cyan)' }} />
          <h4 className="bold">Computing Section 112A &amp; 111A Capital Gains Schedules…</h4>
          <p className="mono text-muted">
            Executing FIFO lot matching, applying Section 55(2)(ac) grandfathering, and computing quarterly advance tax buckets
          </p>
        </div>
      ) : error ? (
        <div className="itr-error-box">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : data ? (
        <>
          {/* ── Statutory Summary Scorecards (4 Cards) ── */}
          <div className="itr-kpi-grid">
            <div className="itr-kpi-card">
              <span className="itr-kpi-lbl">Gross Schedule 112A LTCG</span>
              <span className="itr-kpi-val mono bold text-primary">
                {formatCurrency(data.summary.gross_ltcg_112a)}
              </span>
              <span className="itr-kpi-sub">
                {data.summary.total_ltcg_lots_112a} lots held &gt; 365 days
                {data.summary.grandfathering_applied_count > 0 && (
                  <span className="itr-badge-grand">
                    {data.summary.grandfathering_applied_count} Grandfathered
                  </span>
                )}
              </span>
            </div>

            <div className="itr-kpi-card highlight-green">
              <span className="itr-kpi-lbl" style={{ color: 'var(--profit-green)' }}>
                Section 112A Statutory Exemption
              </span>
              <span className="itr-kpi-val mono bold" style={{ color: 'var(--profit-green)' }}>
                {formatCurrency(data.summary.total_exemption_utilized_across_family)}
              </span>
              <span className="itr-kpi-sub">
                ₹1,25,000 exemption per PAN under Union Budget 2024
              </span>
            </div>

            <div className="itr-kpi-card">
              <span className="itr-kpi-lbl">Taxable 112A LTCG @ 12.5%</span>
              <span className="itr-kpi-val mono bold text-cyan">
                {formatCurrency(data.summary.taxable_ltcg_112a)}
              </span>
              <span className="itr-kpi-sub mono">
                Tax Liability: {formatCurrency(data.summary.estimated_ltcg_tax_payable)}
              </span>
            </div>

            <div className="itr-kpi-card highlight-amber">
              <span className="itr-kpi-lbl" style={{ color: 'var(--accent-amber)' }}>
                Schedule 111A STCG &amp; Total Tax
              </span>
              <span className="itr-kpi-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                {formatCurrency(data.summary.gross_stcg_111a)}
              </span>
              <span className="itr-kpi-sub mono bold">
                STCG Tax @ 20%: {formatCurrency(data.summary.estimated_stcg_tax_payable)} &middot; Total Tax: {formatCurrency(data.summary.total_capital_gains_tax_payable)}
              </span>
            </div>
          </div>

          {/* ── Multi-Taxpayer Family Exemption Breakdown ── */}
          {data.taxpayer_breakdown && data.taxpayer_breakdown.length > 0 && (
            <div className="itr-taxpayer-section">
              <div className="itr-section-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={16} color="var(--accent-cyan)" />
                  <span className="bold" style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                    Family Taxpayer Statutory Exemption Allocation (Section 112A ₹1,25,000 / PAN)
                  </span>
                </div>
                <span className="mono text-muted" style={{ fontSize: '11px' }}>
                  Every family member's PAN receives an independent ₹1.25L statutory LTCG exemption
                </span>
              </div>

              <div className="itr-taxpayer-grid">
                {data.taxpayer_breakdown.map((tp, idx) => (
                  <div key={idx} className="itr-taxpayer-card">
                    <div className="itr-tp-header">
                      <div className="itr-tp-left">
                        <span className="itr-tp-avatar">{tp.taxpayer_name.charAt(0)}</span>
                        <div>
                          <span className="itr-tp-name bold">{tp.taxpayer_name}</span>
                          <span className="itr-tp-pan mono text-muted">PAN: {tp.pan}</span>
                        </div>
                      </div>
                      <span className="itr-tp-lots mono">{tp.lots_count} Lots</span>
                    </div>

                    <div className="itr-tp-metrics">
                      <div className="itr-tp-metric-row">
                        <span>Gross 112A LTCG:</span>
                        <span className="mono bold">{formatCurrency(tp.gross_ltcg_112a)}</span>
                      </div>
                      <div className="itr-tp-metric-row">
                        <span style={{ color: 'var(--profit-green)' }}>Sec 112A Exemption Sheltered:</span>
                        <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                          -{formatCurrency(tp.exemption_utilized)}
                        </span>
                      </div>
                      <div className="itr-tp-metric-row">
                        <span>Net Taxable LTCG:</span>
                        <span className="mono bold">{formatCurrency(tp.taxable_ltcg_112a)}</span>
                      </div>
                      <div className="itr-tp-metric-row" style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px', marginTop: '4px' }}>
                        <span className="bold">Total Tax Liability:</span>
                        <span className="mono bold" style={{ color: 'var(--accent-amber)' }}>
                          {formatCurrency(tp.total_capital_gains_tax)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Sub-Section Tabs (Schedule 112A vs Schedule 111A vs Advance Tax) ── */}
          <div className="itr-tabs-nav">
            <button
              type="button"
              className={`itr-tab-btn ${activeSection === '112A' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('112A')}
            >
              <FileSpreadsheet size={13} />
              <span>Schedule 112A (LTCG with Grandfathering)</span>
              <span className="itr-tab-pill">{data.schedule_112a.length}</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === '111A' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('111A')}
            >
              <FileText size={13} />
              <span>Schedule 111A (STCG @ 20%)</span>
              <span className="itr-tab-pill">{data.schedule_111a.length}</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'ADVANCE_TAX' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('ADVANCE_TAX')}
            >
              <Clock size={13} />
              <span>Section 234C Advance Tax (4 Quarters)</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'DEDUCTIONS_80C' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('DEDUCTIONS_80C')}
            >
              <ShieldCheck size={13} />
              <span>Section 80C/80D Deductions &amp; ELSS Rebalancer</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'FO_TAX_AUDIT' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('FO_TAX_AUDIT')}
            >
              <Scale size={13} />
              <span>Section 44AB F&amp;O Turnover &amp; Tax Audit</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'BUYBACK_ARBITRAGE' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('BUYBACK_ARBITRAGE')}
            >
              <Award size={13} />
              <span>Share Buyback &amp; Tender Arbitrage</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'EXEMPTIONS_54' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('EXEMPTIONS_54')}
            >
              <Home size={13} />
              <span>Section 54/54EC Capital Gains Shelter</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'FOREIGN_ASSETS_FA' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('FOREIGN_ASSETS_FA')}
            >
              <Globe size={13} />
              <span>Schedule FA &amp; Foreign Assets</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'HUF_TAX_OPTIMIZER' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('HUF_TAX_OPTIMIZER')}
            >
              <Users size={13} />
              <span>HUF Tax Split &amp; Arbitrage</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'VDA_TAX_115BBH' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('VDA_TAX_115BBH')}
            >
              <Coins size={13} />
              <span>Schedule VDA &amp; Crypto (115BBH)</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'MULTI_BROKER_SIEVE' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('MULTI_BROKER_SIEVE')}
            >
              <Layers size={13} />
              <span>Multi-Broker Tax Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'OFFICIAL_ITR_JSON' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('OFFICIAL_ITR_JSON')}
            >
              <FileCode2 size={13} />
              <span>Official ITR JSON (E-Filer)</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'CPC_INTIMATION_DIFF' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('CPC_INTIMATION_DIFF')}
            >
              <FileDiff size={13} />
              <span>CPC 143(1) &amp; 154 Rectifier</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'AIS_TIS_FEEDBACK' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('AIS_TIS_FEEDBACK')}
            >
              <ShieldAlert size={13} />
              <span>AIS Feedback &amp; SFT Flagging</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'PEAK_MARGIN_AUDIT' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('PEAK_MARGIN_AUDIT')}
            >
              <Scale size={13} />
              <span>Peak Margin &amp; Shortfall Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'BANKING_COMPLIANCE' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('BANKING_COMPLIANCE')}
            >
              <Landmark size={13} />
              <span>Section 269ST &amp; Banking Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'IEPF_RECOVERY' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('IEPF_RECOVERY')}
            >
              <Building size={13} />
              <span>IEPF Recovery &amp; Inactive Folios</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'GIFT_TAX_56_2_X' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('GIFT_TAX_56_2_X')}
            >
              <Gift size={13} />
              <span>Section 56(2)(x) Gift Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'STRIPPING_94_7_8' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('STRIPPING_94_7_8')}
            >
              <Scissors size={13} />
              <span>Section 94(7)/(8) Stripping Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'CLUBBING_SEC_64' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('CLUBBING_SEC_64')}
            >
              <Users size={13} />
              <span>Section 64 Clubbing Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'TDS_TCS_206AB' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('TDS_TCS_206AB')}
            >
              <FileCheck size={13} />
              <span>Section 206AB/CCA TDS Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'VDA_TDS_194S' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('VDA_TDS_194S')}
            >
              <Coins size={13} />
              <span>Section 194S VDA TDS Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'LRS_TCS_206C1G' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('LRS_TCS_206C1G')}
            >
              <Globe size={13} />
              <span>Section 206C(1G) LRS TCS Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'CASH_TDS_194N' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('CASH_TDS_194N')}
            >
              <CreditCard size={13} />
              <span>Section 194N Cash TDS Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'SPECULATIVE_LOSS_73' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('SPECULATIVE_LOSS_73')}
            >
              <Flame size={13} />
              <span>Section 43(5) &amp; 73 Speculative Loss Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'CAPITAL_LOSS_74' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('CAPITAL_LOSS_74')}
            >
              <Layers size={13} />
              <span>Section 70-74 Capital Loss Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'FOREIGN_RETIREMENT_89A' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('FOREIGN_RETIREMENT_89A')}
            >
              <Globe size={13} />
              <span>Section 89A Foreign Retirement &amp; Form 67 FTC</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'UNEXPLAINED_CREDITS_115BBE' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('UNEXPLAINED_CREDITS_115BBE')}
            >
              <ShieldAlert size={13} />
              <span>Section 68/69 &amp; 115BBE Cash Credits</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'CASH_LOAN_269SS_269T' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('CASH_LOAN_269SS_269T')}
            >
              <Banknote size={13} />
              <span>Section 269SS &amp; 269T Cash Loans</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'TRANSFER_PRICING_92E' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('TRANSFER_PRICING_92E')}
            >
              <Globe size={13} />
              <span>Section 92E Transfer Pricing &amp; Form 3CEB</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'BROKER_PERKS_194R' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('BROKER_PERKS_194R')}
            >
              <Gift size={13} />
              <span>Section 194R Broker Perks &amp; Form 26Q</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'NON_RESIDENT_REMITTANCE_195' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('NON_RESIDENT_REMITTANCE_195')}
            >
              <Send size={13} />
              <span>Section 195 Remittances &amp; Form 15CA/CB</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'TCS_TDS_206C_194Q' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('TCS_TDS_206C_194Q')}
            >
              <ArrowLeftRight size={13} />
              <span>Section 206C(1H) vs 194Q TCS-TDS</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'THIN_CAP_94B' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('THIN_CAP_94B')}
            >
              <Percent size={13} />
              <span>Section 94B Thin Cap &amp; Clause 30B</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'TDS_194J_194C' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('TDS_194J_194C')}
            >
              <Scale size={13} />
              <span>Section 194J vs 194C TDS Sieve</span>
            </button>

            <button
              type="button"
              className={`itr-tab-btn ${activeSection === 'ECOMMERCE_194O_EL' ? 'active' : ''}`}
              onClick={() => handleSectionSelect('ECOMMERCE_194O_EL')}
            >
              <ShoppingBag size={13} />
              <span>Section 194-O &amp; Equalisation Levy Sieve</span>
            </button>
          </div>

          {/* ── Section 112A Table View ── */}
          {activeSection === '112A' && (
            <div className="itr-table-container">
              <div className="itr-table-search-row">
                <input
                  type="text"
                  placeholder="Filter by instrument, ISIN, or taxpayer..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="itr-search-input"
                />
                <span className="mono text-muted" style={{ fontSize: '11px' }}>
                  Showing {filtered112ARows.length} of {data.schedule_112a.length} records
                </span>
              </div>

              <div className="itr-scroll-table-wrapper">
                <table className="itr-table">
                  <thead>
                    <tr>
                      <th>ISIN Code</th>
                      <th>Share / Unit Name</th>
                      <th className="right-align">Qty</th>
                      <th className="right-align">Sale Price</th>
                      <th className="right-align">Sale Value</th>
                      <th className="right-align">Actual Cost</th>
                      <th className="center-align">Grandfathered? (Sec 55(2)(ac))</th>
                      <th className="right-align">FMV (31-Jan-2018)</th>
                      <th className="right-align">Grandfathered Cost</th>
                      <th className="right-align bold" style={{ color: 'var(--accent-cyan)' }}>
                        Item 7: Capital Gain (LTCG)
                      </th>
                      <th>Taxpayer (PAN)</th>
                      <th>Advance Quarter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered112ARows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="itr-empty-cell">
                          No Schedule 112A long-term capital gains records found for this criteria.
                        </td>
                      </tr>
                    ) : (
                      filtered112ARows.map((r, i) => (
                        <tr key={i}>
                          <td className="mono text-cyan bold" style={{ fontSize: '11.5px' }}>{r.isin}</td>
                          <td className="bold">{r.share_unit_name}</td>
                          <td className="mono right-align">{r.num_shares_units}</td>
                          <td className="mono right-align">{formatCurrency(r.sale_price_per_unit)}</td>
                          <td className="mono right-align">{formatCurrency(r.full_value_consideration)}</td>
                          <td className="mono right-align">{formatCurrency(r.cost_of_acquisition_original)}</td>
                          <td className="center-align">
                            <span className={`itr-grand-pill ${r.acquired_before_feb2018 ? 'yes' : 'no'}`}>
                              {r.acquired_before_feb2018 ? 'YES (Pre-2018)' : 'NO (Post-2018)'}
                            </span>
                          </td>
                          <td className="mono right-align">
                            {r.acquired_before_feb2018 ? formatCurrency(r.fair_market_value_31jan2018_per_unit) : '—'}
                          </td>
                          <td className="mono right-align bold">
                            {formatCurrency(r.cost_of_acquisition_grandfathered)}
                          </td>
                          <td className={`mono right-align bold ${r.capital_gain_112a >= 0 ? 'text-profit' : 'text-loss'}`}>
                            {r.capital_gain_112a >= 0 ? '+' : ''}{formatCurrency(r.capital_gain_112a)}
                          </td>
                          <td>
                            <div className="itr-cell-stack">
                              <span className="bold">{r.taxpayer_name}</span>
                              <span className="mono text-muted" style={{ fontSize: '10px' }}>{r.pan}</span>
                            </div>
                          </td>
                          <td className="mono text-muted" style={{ fontSize: '11px' }}>{r.quarter}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Section 111A Table View ── */}
          {activeSection === '111A' && (
            <div className="itr-table-container">
              <div className="itr-table-search-row">
                <input
                  type="text"
                  placeholder="Filter by instrument, ISIN, or taxpayer..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="itr-search-input"
                />
                <span className="mono text-muted" style={{ fontSize: '11px' }}>
                  Showing {filtered111ARows.length} of {data.schedule_111a.length} records
                </span>
              </div>

              <div className="itr-scroll-table-wrapper">
                <table className="itr-table">
                  <thead>
                    <tr>
                      <th>ISIN Code</th>
                      <th>Share / Unit Name</th>
                      <th className="right-align">Qty</th>
                      <th>Buy Date</th>
                      <th>Sell Date</th>
                      <th className="right-align">Holding Days</th>
                      <th className="right-align">Sale Consideration</th>
                      <th className="right-align">Cost of Acquisition</th>
                      <th className="right-align bold" style={{ color: 'var(--accent-amber)' }}>
                        STCG Gain (Sec 111A)
                      </th>
                      <th className="right-align">Tax @ 20%</th>
                      <th>Taxpayer (PAN)</th>
                      <th>Quarter</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered111ARows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="itr-empty-cell">
                          No Schedule 111A short-term capital gains records found for this criteria.
                        </td>
                      </tr>
                    ) : (
                      filtered111ARows.map((r, i) => (
                        <tr key={i}>
                          <td className="mono text-cyan bold" style={{ fontSize: '11.5px' }}>{r.isin}</td>
                          <td className="bold">{r.share_unit_name}</td>
                          <td className="mono right-align">{r.num_shares_units}</td>
                          <td className="mono text-muted">{r.buy_date}</td>
                          <td className="mono">{r.sell_date}</td>
                          <td className="mono right-align">{r.holding_days} d</td>
                          <td className="mono right-align">{formatCurrency(r.sale_value)}</td>
                          <td className="mono right-align">{formatCurrency(r.cost_value)}</td>
                          <td className={`mono right-align bold ${r.capital_gain_111a >= 0 ? 'text-profit' : 'text-loss'}`}>
                            {r.capital_gain_111a >= 0 ? '+' : ''}{formatCurrency(r.capital_gain_111a)}
                          </td>
                          <td className="mono right-align bold" style={{ color: 'var(--accent-amber)' }}>
                            {formatCurrency(r.estimated_stcg_tax)}
                          </td>
                          <td>
                            <div className="itr-cell-stack">
                              <span className="bold">{r.taxpayer_name}</span>
                              <span className="mono text-muted" style={{ fontSize: '10px' }}>{r.pan}</span>
                            </div>
                          </td>
                          <td className="mono text-muted" style={{ fontSize: '11px' }}>{r.quarter}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Section 234C Advance Tax Schedule & ITNS 280 Challan Tracker ── */}
          {activeSection === 'ADVANCE_TAX' && (
            <AdvanceTaxComplianceView fy={fy} accountId={accountId} />
          )}

          {/* ── Section 80C/80D Tax Deductions & ELSS Rebalancer ── */}
          {activeSection === 'DEDUCTIONS_80C' && (
            <TaxDeductionOptimizerView fy={fy} pan={selectedTaxpayer} />
          )}

          {/* ── Section 44AB F&O Turnover & Tax Audit ── */}
          {activeSection === 'FO_TAX_AUDIT' && (
            <FoTaxAuditView fy={fy} accountId={accountId} pan={selectedTaxpayer} />
          )}

          {/* ── Corporate Share Buyback & Tender Arbitrage ── */}
          {activeSection === 'BUYBACK_ARBITRAGE' && (
            <BuybackArbitrageView accountId={accountId} />
          )}

          {/* ── Section 54F & 54EC Capital Gains Shelter & CGAS 1988 ── */}
          {activeSection === 'EXEMPTIONS_54' && (
            <CapitalGainsExemptionView accountId={accountId} pan={selectedTaxpayer} />
          )}

          {/* ── Schedule FA Foreign Assets & Form 67 ── */}
          {activeSection === 'FOREIGN_ASSETS_FA' && (
            <ForeignAssetsScheduleFaView pan={selectedTaxpayer} />
          )}

          {/* ── Family HUF Tax Split & Arbitrage ── */}
          {activeSection === 'HUF_TAX_OPTIMIZER' && (
            <HufTaxOptimizerView />
          )}

          {/* ── Section 115BBH & Schedule VDA Crypto Tax Engine ── */}
          {activeSection === 'VDA_TAX_115BBH' && (
            <VdaTaxEngineView />
          )}

          {/* ── Multi-Broker Tax P&L Statement Sieve ── */}
          {activeSection === 'MULTI_BROKER_SIEVE' && (
            <MultiBrokerTaxSieveView />
          )}

          {/* ── Official ITR-2 / ITR-3 JSON Generator ── */}
          {activeSection === 'OFFICIAL_ITR_JSON' && (
            <ItrJsonExporterView defaultPan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ABCDE1234F'} defaultFy={fy} />
          )}

          {/* ── CPC Section 143(1) Intimation Diff & Section 154 Rectification ── */}
          {activeSection === 'CPC_INTIMATION_DIFF' && (
            <CpcIntimationDiffView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ABCDE1234F'} ay="2026-27" />
          )}

          {/* ── AIS / TIS Feedback Ingestion & Automated SFT Error Flagging ── */}
          {activeSection === 'AIS_TIS_FEEDBACK' && (
            <AisTisFeedbackView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ABCDE1234F'} ay="2026-27" />
          )}

          {/* ── SEBI Peak Margin Penalty Audit & Broker Margin Shortfall Dispute Sieve ── */}
          {activeSection === 'PEAK_MARGIN_AUDIT' && (
            <PeakMarginAuditView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} accountId={accountId} />
          )}

          {/* ── Section 269ST Cash Limit Monitoring & SFT Banking Compliance Sieve ── */}
          {activeSection === 'BANKING_COMPLIANCE' && (
            <BankingComplianceSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} fy={fy} />
          )}

          {/* ── SEBI Unclaimed Dividends, Inactive Folios & Section 124(6) IEPF Recovery ── */}
          {activeSection === 'IEPF_RECOVERY' && (
            <IepfRecoveryConciergeView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 56(2)(x) Deemed Gift Tax & Below-FMV Off-Market Transfer Sieve ── */}
          {activeSection === 'GIFT_TAX_56_2_X' && (
            <GiftTaxSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 94(7) Dividend Stripping & Section 94(8) Bonus Stripping Sieve ── */}
          {activeSection === 'STRIPPING_94_7_8' && (
            <DividendBonusStrippingSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 64(1) Spousal & Minor Income Clubbing Sieve & Asset Trace Engine ── */}
          {activeSection === 'CLUBBING_SEC_64' && (
            <IncomeClubbingSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 206AB & Section 206CCA Higher Rate TDS/TCS Non-Filer Verification Sieve ── */}
          {activeSection === 'TDS_TCS_206AB' && (
            <TdsTcs206AbSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 194S & Section 206AB VDA/Crypto Broker TDS Discrepancy Sieve ── */}
          {activeSection === 'VDA_TDS_194S' && (
            <VdaTds194sSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 206C(1G) LRS Foreign Remittance TCS Sieve ── */}
          {activeSection === 'LRS_TCS_206C1G' && (
            <LrsTcs206c1gSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 194N & Section 269SU Cash Withdrawal Banking TDS Sieve ── */}
          {activeSection === 'CASH_TDS_194N' && (
            <CashWithdrawal194nSieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 43(5) & Section 73 Speculative Loss Quarantine Sieve ── */}
          {activeSection === 'SPECULATIVE_LOSS_73' && (
            <SpeculativeLoss73SieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 70, 71 & 74 Capital Loss Quarantine Sieve ── */}
          {activeSection === 'CAPITAL_LOSS_74' && (
            <CapitalLoss74SieveView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : 'ALL'} />
          )}

          {/* ── Section 89A Foreign Retirement Accounts & Form 67 FTC Sieve ── */}
          {activeSection === 'FOREIGN_RETIREMENT_89A' && (
            <ForeignRetirement89ASieveView />
          )}

          {/* ── Section 68, 69 & Section 115BBE Cash Credits Defence Sieve ── */}
          {activeSection === 'UNEXPLAINED_CREDITS_115BBE' && (
            <UnexplainedCredits115BbeSieveView />
          )}

          {/* ── Section 269SS & Section 269T Cash Loan Prohibition Sieve ── */}
          {activeSection === 'CASH_LOAN_269SS_269T' && (
            <CashLoan269ss269tSieveView />
          )}

          {/* ── Section 92E Transfer Pricing Audit & Form 3CEB Sieve ── */}
          {activeSection === 'TRANSFER_PRICING_92E' && (
            <TransferPricing92ESieveView />
          )}

          {/* ── Section 194R Broker Perks & Form 26Q Sieve ── */}
          {activeSection === 'BROKER_PERKS_194R' && (
            <BrokerPerks194RSieveView />
          )}

          {/* ── Section 195 Non-Resident Remittance & Form 15CA/15CB Sieve ── */}
          {activeSection === 'NON_RESIDENT_REMITTANCE_195' && (
            <NonResidentRemittance195SieveView />
          )}

          {/* ── Section 206C(1H) vs Section 194Q TCS-TDS Arbitrage Sieve ── */}
          {activeSection === 'TCS_TDS_206C_194Q' && (
            <TcsTds206C194QSieveView />
          )}

          {/* ── Section 94B Thin Capitalization Sieve ── */}
          {activeSection === 'THIN_CAP_94B' && (
            <ThinCapitalization94BSieveView />
          )}

          {/* ── Section 194J vs 194C TDS Arbitrage Sieve & Form 26Q ── */}
          {activeSection === 'TDS_194J_194C' && (
            <Tds194J194CSieveView />
          )}

          {/* ── Section 194-O E-Commerce TDS & Equalisation Levy 2.0 Sieve ── */}
          {activeSection === 'ECOMMERCE_194O_EL' && (
            <Ecommerce194OEqualisationSieveView />
          )}
        </>
      ) : null}

      <TaxAuditVaultDrawer
        isOpen={isVaultOpen}
        onClose={() => setIsVaultOpen(false)}
        currentFy={fy}
        accountId={accountId}
      />
    </div>
  );
};
