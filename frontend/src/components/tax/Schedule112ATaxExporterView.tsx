import React, { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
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
  ShoppingBag,
  Search,
  X,
  LucideIcon
} from 'lucide-react';
import {
  fetchSchedule112AReport,
  getSchedule112ACsvUrl,
  getSchedule111ACsvUrl,
  getUnifiedTaxPackZipUrl,
  getTaxUnifiedPackXlsxUrl,
  getTaxExecutiveSummaryHtmlUrl,
  Schedule112AResult
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
const TaxAuditVaultDrawer = lazy(() => import('./TaxAuditVaultDrawer').then(m => ({ default: m.TaxAuditVaultDrawer })));
const AdvanceTaxComplianceView = lazy(() => import('./AdvanceTaxComplianceView').then(m => ({ default: m.AdvanceTaxComplianceView })));
const TaxDeductionOptimizerView = lazy(() => import('./TaxDeductionOptimizerView').then(m => ({ default: m.TaxDeductionOptimizerView })));
const FoTaxAuditView = lazy(() => import('./FoTaxAuditView').then(m => ({ default: m.FoTaxAuditView })));
const BuybackArbitrageView = lazy(() => import('./BuybackArbitrageView').then(m => ({ default: m.BuybackArbitrageView })));
const CapitalGainsExemptionView = lazy(() => import('./CapitalGainsExemptionView').then(m => ({ default: m.CapitalGainsExemptionView })));
const ForeignAssetsScheduleFaView = lazy(() => import('./ForeignAssetsScheduleFaView').then(m => ({ default: m.ForeignAssetsScheduleFaView })));
const HufTaxOptimizerView = lazy(() => import('./HufTaxOptimizerView').then(m => ({ default: m.HufTaxOptimizerView })));
const VdaTaxEngineView = lazy(() => import('./VdaTaxEngineView').then(m => ({ default: m.VdaTaxEngineView })));
const MultiBrokerTaxSieveView = lazy(() => import('./MultiBrokerTaxSieveView').then(m => ({ default: m.MultiBrokerTaxSieveView })));
const ItrJsonExporterView = lazy(() => import('./ItrJsonExporterView').then(m => ({ default: m.ItrJsonExporterView })));
const CpcIntimationDiffView = lazy(() => import('./CpcIntimationDiffView').then(m => ({ default: m.CpcIntimationDiffView })));
const AisTisFeedbackView = lazy(() => import('./AisTisFeedbackView').then(m => ({ default: m.AisTisFeedbackView })));
const PeakMarginAuditView = lazy(() => import('./PeakMarginAuditView').then(m => ({ default: m.PeakMarginAuditView })));
const BankingComplianceSieveView = lazy(() => import('./BankingComplianceSieveView').then(m => ({ default: m.BankingComplianceSieveView })));
const IepfRecoveryConciergeView = lazy(() => import('./IepfRecoveryConciergeView').then(m => ({ default: m.IepfRecoveryConciergeView })));
const GiftTaxSieveView = lazy(() => import('./GiftTaxSieveView').then(m => ({ default: m.GiftTaxSieveView })));
const DividendBonusStrippingSieveView = lazy(() => import('./DividendBonusStrippingSieveView').then(m => ({ default: m.DividendBonusStrippingSieveView })));
const IncomeClubbingSieveView = lazy(() => import('./IncomeClubbingSieveView').then(m => ({ default: m.IncomeClubbingSieveView })));
const TdsTcs206AbSieveView = lazy(() => import('./TdsTcs206AbSieveView').then(m => ({ default: m.TdsTcs206AbSieveView })));
const VdaTds194sSieveView = lazy(() => import('./VdaTds194sSieveView').then(m => ({ default: m.VdaTds194sSieveView })));
const LrsTcs206c1gSieveView = lazy(() => import('./LrsTcs206c1gSieveView').then(m => ({ default: m.LrsTcs206c1gSieveView })));
const CashWithdrawal194nSieveView = lazy(() => import('./CashWithdrawal194nSieveView').then(m => ({ default: m.CashWithdrawal194nSieveView })));
const SpeculativeLoss73SieveView = lazy(() => import('./SpeculativeLoss73SieveView').then(m => ({ default: m.SpeculativeLoss73SieveView })));
const CapitalLoss74SieveView = lazy(() => import('./CapitalLoss74SieveView').then(m => ({ default: m.CapitalLoss74SieveView })));
const ForeignRetirement89ASieveView = lazy(() => import('./ForeignRetirement89ASieveView').then(m => ({ default: m.ForeignRetirement89ASieveView })));
const UnexplainedCredits115BbeSieveView = lazy(() => import('./UnexplainedCredits115BbeSieveView').then(m => ({ default: m.UnexplainedCredits115BbeSieveView })));
const CashLoan269ss269tSieveView = lazy(() => import('./CashLoan269ss269tSieveView').then(m => ({ default: m.CashLoan269ss269tSieveView })));
const TransferPricing92ESieveView = lazy(() => import('./TransferPricing92ESieveView').then(m => ({ default: m.TransferPricing92ESieveView })));
const BrokerPerks194RSieveView = lazy(() => import('./BrokerPerks194RSieveView').then(m => ({ default: m.BrokerPerks194RSieveView })));
const NonResidentRemittance195SieveView = lazy(() => import('./NonResidentRemittance195SieveView').then(m => ({ default: m.NonResidentRemittance195SieveView })));
const TcsTds206C194QSieveView = lazy(() => import('./TcsTds206C194QSieveView').then(m => ({ default: m.TcsTds206C194QSieveView })));
const ThinCapitalization94BSieveView = lazy(() => import('./ThinCapitalization94BSieveView').then(m => ({ default: m.ThinCapitalization94BSieveView })));
const Tds194J194CSieveView = lazy(() => import('./Tds194J194CSieveView').then(m => ({ default: m.Tds194J194CSieveView })));
const Ecommerce194OEqualisationSieveView = lazy(() => import('./Ecommerce194OEqualisationSieveView').then(m => ({ default: m.Ecommerce194OEqualisationSieveView })));
import './Schedule112ATaxExporterView.css';

const validSections = ['112A', '111A', 'ADVANCE_TAX', 'DEDUCTIONS_80C', 'FO_TAX_AUDIT', 'BUYBACK_ARBITRAGE', 'EXEMPTIONS_54', 'FOREIGN_ASSETS_FA', 'HUF_TAX_OPTIMIZER', 'VDA_TAX_115BBH', 'MULTI_BROKER_SIEVE', 'OFFICIAL_ITR_JSON', 'CPC_INTIMATION_DIFF', 'AIS_TIS_FEEDBACK', 'PEAK_MARGIN_AUDIT', 'BANKING_COMPLIANCE', 'IEPF_RECOVERY', 'GIFT_TAX_56_2_X', 'STRIPPING_94_7_8', 'CLUBBING_SEC_64', 'TDS_TCS_206AB', 'VDA_TDS_194S', 'LRS_TCS_206C1G', 'CASH_TDS_194N', 'SPECULATIVE_LOSS_73', 'CAPITAL_LOSS_74', 'FOREIGN_RETIREMENT_89A', 'UNEXPLAINED_CREDITS_115BBE', 'CASH_LOAN_269SS_269T', 'TRANSFER_PRICING_92E', 'BROKER_PERKS_194R', 'NON_RESIDENT_REMITTANCE_195', 'TCS_TDS_206C_194Q', 'THIN_CAP_94B', 'TDS_194J_194C', 'ECOMMERCE_194O_EL'] as const;
type TaxSectionType = typeof validSections[number];

type TaxCategory = 'ALL' | 'CAPITAL_GAINS' | 'TDS_TCS_SIEVES' | 'INTERNATIONAL_CORP' | 'CASH_BANKING_CREDITS' | 'ITR_AUDIT_COMPLIANCE';

interface SectionMeta {
  id: TaxSectionType;
  category: Exclude<TaxCategory, 'ALL'>;
  label: string;
  shortLabel: string;
  badge?: string;
  icon: LucideIcon;
  keywords: string[];
}

const TAX_CATEGORIES = [
  { id: 'ALL' as const, label: 'All Sections', count: 36 },
  { id: 'CAPITAL_GAINS' as const, label: 'Capital Gains & Losses', count: 8 },
  { id: 'TDS_TCS_SIEVES' as const, label: 'TDS & TCS Sieves', count: 9 },
  { id: 'INTERNATIONAL_CORP' as const, label: 'International & Corp', count: 4 },
  { id: 'CASH_BANKING_CREDITS' as const, label: 'Cash & Banking', count: 4 },
  { id: 'ITR_AUDIT_COMPLIANCE' as const, label: 'ITR & Compliance', count: 11 },
];

const TAX_SECTIONS_REGISTRY: SectionMeta[] = [
  // Capital Gains & Losses (8)
  { id: '112A', category: 'CAPITAL_GAINS', label: 'Schedule 112A (LTCG with Grandfathering)', shortLabel: '112A LTCG', icon: FileSpreadsheet, keywords: ['112a', 'ltcg', 'equity', 'grandfathering', 'long term', 'capital gains'] },
  { id: '111A', category: 'CAPITAL_GAINS', label: 'Schedule 111A (STCG @ 20%)', shortLabel: '111A STCG', icon: FileText, keywords: ['111a', 'stcg', 'short term', '20%', 'capital gains'] },
  { id: 'EXEMPTIONS_54', category: 'CAPITAL_GAINS', label: 'Section 54/54EC Capital Gains Shelter', shortLabel: 'Sec 54/54EC', icon: Home, keywords: ['54', '54ec', 'exemption', 'bonds', 'residential house'] },
  { id: 'BUYBACK_ARBITRAGE', category: 'CAPITAL_GAINS', label: 'Share Buyback & Tender Arbitrage', shortLabel: 'Buyback 115QA', icon: Award, keywords: ['buyback', '115qa', 'tender offer', 'arbitrage'] },
  { id: 'STRIPPING_94_7_8', category: 'CAPITAL_GAINS', label: 'Section 94(7)/(8) Bonus & Dividend Stripping', shortLabel: 'Sec 94(7)/(8)', icon: Scissors, keywords: ['stripping', '94(7)', '94(8)', 'bonus', 'dividend', 'record date'] },
  { id: 'CAPITAL_LOSS_74', category: 'CAPITAL_GAINS', label: 'Section 70-74 Capital Loss Sieve', shortLabel: 'Sec 70-74 Losses', icon: Layers, keywords: ['70', '71', '72', '74', 'loss', 'carry forward', 'set off', 'inter-head'] },
  { id: 'SPECULATIVE_LOSS_73', category: 'CAPITAL_GAINS', label: 'Section 43(5) & 73 Speculative Loss Sieve', shortLabel: 'Sec 73 Speculative', icon: Flame, keywords: ['43(5)', '73', 'speculative', 'intraday', 'equity delivery'] },
  { id: 'VDA_TAX_115BBH', category: 'CAPITAL_GAINS', label: 'Schedule VDA & Crypto (115BBH)', shortLabel: 'VDA 115BBH', icon: Coins, keywords: ['vda', 'crypto', '115bbh', 'bitcoin', 'virtual digital asset', '30%'] },

  // TDS & TCS Sieves (9)
  { id: 'ECOMMERCE_194O_EL', category: 'TDS_TCS_SIEVES', label: 'Section 194-O & Equalisation Levy Sieve', shortLabel: 'Sec 194-O / EL', badge: 'Sec 194-O', icon: ShoppingBag, keywords: ['194-o', '194o', 'equalisation levy', 'ecommerce', 'marketplace', 'sunset', 'fa 2024'] },
  { id: 'TDS_194J_194C', category: 'TDS_TCS_SIEVES', label: 'Section 194J vs 194C TDS Sieve', shortLabel: 'Sec 194J / 194C', badge: 'Tekriwal', icon: Scale, keywords: ['194j', '194c', 'tds', 'tekriwal', 'professional', 'contractual', '2%', '10%', 'form 26q'] },
  { id: 'BROKER_PERKS_194R', category: 'TDS_TCS_SIEVES', label: 'Section 194R Broker Perks & Form 26Q', shortLabel: 'Sec 194R Perks', badge: '10% TDS', icon: Gift, keywords: ['194r', 'perks', 'referral', 'brokerage voucher', 'cashback', '20000', 'form 26q'] },
  { id: 'TCS_TDS_206C_194Q', category: 'TDS_TCS_SIEVES', label: 'Section 206C(1H) vs 194Q TCS-TDS Sieve', shortLabel: 'Sec 206C / 194Q', badge: 'Priority Rule', icon: ArrowLeftRight, keywords: ['206c', '206c(1h)', '194q', 'goods', 'turnover', '50 lakh', 'tie breaker'] },
  { id: 'NON_RESIDENT_REMITTANCE_195', category: 'TDS_TCS_SIEVES', label: 'Section 195 Remittances & Form 15CA/CB', shortLabel: 'Sec 195 / 15CA', badge: 'Form 15CA', icon: Send, keywords: ['195', '15ca', '15cb', 'non-resident', 'nre', 'nro', 'dtaa', 'trc', 'remittance'] },
  { id: 'CASH_TDS_194N', category: 'TDS_TCS_SIEVES', label: 'Section 194N Cash TDS Sieve', shortLabel: 'Sec 194N Cash', icon: CreditCard, keywords: ['194n', 'cash withdrawal', 'bank', '1 crore', '20 lakh', 'non filer'] },
  { id: 'LRS_TCS_206C1G', category: 'TDS_TCS_SIEVES', label: 'Section 206C(1G) LRS TCS Sieve', shortLabel: 'Sec 206C(1G) LRS', badge: '20% TCS', icon: Globe, keywords: ['206c(1g)', 'lrs', 'foreign remittance', '7 lakh', '20%', 'overseas investing'] },
  { id: 'VDA_TDS_194S', category: 'TDS_TCS_SIEVES', label: 'Section 194S VDA TDS Sieve', shortLabel: 'Sec 194S 1% TDS', icon: Coins, keywords: ['194s', 'vda', 'crypto tds', '1%', '50000', '10000'] },
  { id: 'TDS_TCS_206AB', category: 'TDS_TCS_SIEVES', label: 'Section 206AB/CCA TDS Non-Filer Sieve', shortLabel: 'Sec 206AB/CCA', icon: FileCheck, keywords: ['206ab', '206cca', 'higher rate', 'non-filer', 'specified person', '2x rate'] },

  // International & Corporate Tax (4)
  { id: 'THIN_CAP_94B', category: 'INTERNATIONAL_CORP', label: 'Section 94B Thin Cap & Clause 30B', shortLabel: 'Sec 94B Thin Cap', badge: '30% EBITDA', icon: Percent, keywords: ['94b', 'thin cap', 'thin capitalization', 'interest limitation', 'clause 30b', 'associated enterprise', 'ebitda'] },
  { id: 'TRANSFER_PRICING_92E', category: 'INTERNATIONAL_CORP', label: 'Section 92E Transfer Pricing & Form 3CEB', shortLabel: 'Sec 92E / 3CEB', badge: 'Form 3CEB', icon: Globe, keywords: ['92e', '3ceb', 'transfer pricing', 'arm length', 'alp', 'international transaction', 'ae'] },
  { id: 'FOREIGN_RETIREMENT_89A', category: 'INTERNATIONAL_CORP', label: 'Section 89A Foreign Retirement & Form 67 FTC', shortLabel: 'Sec 89A / Form 67', badge: 'Form 67 FTC', icon: Globe, keywords: ['89a', 'form 67', 'ftc', 'foreign tax credit', '401k', 'ira', 'superannuation', 'dtaa'] },
  { id: 'FOREIGN_ASSETS_FA', category: 'INTERNATIONAL_CORP', label: 'Schedule FA & Foreign Assets Reporting', shortLabel: 'Schedule FA', badge: 'Black Money Act', icon: Globe, keywords: ['schedule fa', 'fa', 'foreign assets', 'foreign shares', 'esop', 'rsu', 'black money act', '10 lakh penalty'] },

  // Cash, Banking & Unexplained Credits (4)
  { id: 'CASH_LOAN_269SS_269T', category: 'CASH_BANKING_CREDITS', label: 'Section 269SS & 269T Cash Loans', shortLabel: 'Sec 269SS / 269T', badge: '100% Pen 271D', icon: Banknote, keywords: ['269ss', '269t', '271d', '271e', 'cash loan', 'deposit', '20000 limit', 'penalty'] },
  { id: 'UNEXPLAINED_CREDITS_115BBE', category: 'CASH_BANKING_CREDITS', label: 'Section 68/69 & 115BBE Cash Credits', shortLabel: 'Sec 115BBE Credits', badge: '78% Tax', icon: ShieldAlert, keywords: ['68', '69', '69a', '69b', '69c', '69d', '115bbe', 'unexplained', 'undisclosed', '78% tax'] },
  { id: 'BANKING_COMPLIANCE', category: 'CASH_BANKING_CREDITS', label: 'Section 269ST & Banking Compliance Sieve', shortLabel: 'Sec 269ST Banking', icon: Landmark, keywords: ['269st', '271da', 'banking', '2 lakh', 'cash receipt', 'bearer cheque'] },
  { id: 'PEAK_MARGIN_AUDIT', category: 'CASH_BANKING_CREDITS', label: 'SEBI Peak Margin & Shortfall Penalty Sieve', shortLabel: 'SEBI Peak Margin', badge: 'SEBI', icon: Scale, keywords: ['peak margin', 'sebi', 'margin shortfall', 'penalty', 'clearing corporation'] },

  // Intimations, ITR & Compliance (11)
  { id: 'ADVANCE_TAX', category: 'ITR_AUDIT_COMPLIANCE', label: 'Section 234C Advance Tax (4 Quarters)', shortLabel: 'Sec 234C Advance', icon: Clock, keywords: ['advance tax', '234c', '234b', '234a', 'interest', 'instalments', '15%', '45%', '75%', '100%'] },
  { id: 'DEDUCTIONS_80C', category: 'ITR_AUDIT_COMPLIANCE', label: 'Section 80C/80D Deductions & ELSS Rebalancer', shortLabel: '80C / 80D Deductions', icon: ShieldCheck, keywords: ['80c', '80d', 'elss', 'nps', '80ccd', 'deductions', '1.5 lakh'] },
  { id: 'FO_TAX_AUDIT', category: 'ITR_AUDIT_COMPLIANCE', label: 'Section 44AB F&O Turnover & Tax Audit', shortLabel: 'Sec 44AB F&O Audit', icon: Scale, keywords: ['44ab', 'f&o turnover', 'audit', 'tax audit', 'futures', 'options turnover', '10 crore'] },
  { id: 'HUF_TAX_OPTIMIZER', category: 'ITR_AUDIT_COMPLIANCE', label: 'HUF Tax Partition & Arbitrage Optimizer', shortLabel: 'HUF Optimizer', icon: Users, keywords: ['huf', 'hindu undivided family', 'karta', 'coparcener', 'partition', 'tax bracket'] },
  { id: 'CLUBBING_SEC_64', category: 'ITR_AUDIT_COMPLIANCE', label: 'Section 64 Spousal & Minor Clubbing Sieve', shortLabel: 'Sec 64 Clubbing', icon: Users, keywords: ['64', 'clubbing', 'spouse', 'minor child', 'gift to wife', 'cross transfer'] },
  { id: 'GIFT_TAX_56_2_X', category: 'ITR_AUDIT_COMPLIANCE', label: 'Section 56(2)(x) Relative & Trust Gift Sieve', shortLabel: 'Sec 56(2)(x) Gifts', icon: Gift, keywords: ['56(2)(x)', 'gift', 'relatives', '50000', 'deemed income', 'trust'] },
  { id: 'IEPF_RECOVERY', category: 'ITR_AUDIT_COMPLIANCE', label: 'IEPF Inactive Folios & Sec 124(6) Recovery', shortLabel: 'IEPF Recovery', badge: 'Sec 124(6)', icon: Building, keywords: ['iepf', '124(6)', 'unclaimed dividend', 'inactive folios', 'demat recovery'] },
  { id: 'AIS_TIS_FEEDBACK', category: 'ITR_AUDIT_COMPLIANCE', label: 'AIS / TIS Feedback & SFT Discrepancies', shortLabel: 'AIS / TIS Feedback', badge: 'AIS', icon: ShieldAlert, keywords: ['ais', 'tis', 'annual information statement', 'sft', 'feedback', 'discrepancy', 'mismatch'] },
  { id: 'CPC_INTIMATION_DIFF', category: 'ITR_AUDIT_COMPLIANCE', label: 'CPC 143(1) Intimation Diff & Sec 154 Rectifier', shortLabel: 'CPC 143(1) Diff', icon: FileDiff, keywords: ['143(1)', 'cpc', 'intimation', '154', 'rectification', 'demand', 'refund'] },
  { id: 'OFFICIAL_ITR_JSON', category: 'ITR_AUDIT_COMPLIANCE', label: 'Official ITR-2/3 JSON Schema (E-Filer)', shortLabel: 'Official ITR JSON', badge: 'e-Filing', icon: FileCode2, keywords: ['itr json', 'itr-2', 'itr-3', 'schema', 'e-filing', 'portal upload'] },
  { id: 'MULTI_BROKER_SIEVE', category: 'ITR_AUDIT_COMPLIANCE', label: 'Multi-Broker Tax P&L Sieve & Ledger Merge', shortLabel: 'Multi-Broker Sieve', icon: Layers, keywords: ['multi-broker', 'zerodha', 'groww', 'upstox', 'angel', 'icici', 'consolidated tax'] },
];

interface Schedule112ATaxExporterViewProps {
  accountId?: string;
}

export const Schedule112ATaxExporterView: React.FC<Schedule112ATaxExporterViewProps> = ({
  accountId = 'ALL'
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [fy, setFy] = useState<string>('2024-25');
  const [selectedTaxpayer, setSelectedTaxpayer] = useState<string>('ALL');

  const urlSection = searchParams.get('tax_section') as TaxSectionType | null;
  const [activeSection, setActiveSection] = useState<TaxSectionType>(() => {
    if (urlSection && (validSections as readonly string[]).includes(urlSection)) {
      return urlSection;
    }
    return '112A';
  });

  const [activeCategory, setActiveCategory] = useState<TaxCategory>(() => {
    if (urlSection) {
      const match = TAX_SECTIONS_REGISTRY.find(s => s.id === urlSection);
      if (match) return match.category;
    }
    return 'ALL';
  });
  const [sectionFilterQuery, setSectionFilterQuery] = useState<string>('');
  const deferredSectionFilter = useDeferredValue(sectionFilterQuery);

  useEffect(() => {
    if (urlSection && (validSections as readonly string[]).includes(urlSection) && urlSection !== activeSection) {
      setActiveSection(urlSection);
      const match = TAX_SECTIONS_REGISTRY.find(s => s.id === urlSection);
      if (match && activeCategory !== 'ALL' && activeCategory !== match.category) {
        setActiveCategory(match.category);
      }
    }
  }, [urlSection]);

  const filteredSections = useMemo(() => {
    const q = deferredSectionFilter.trim().toLowerCase();
    return TAX_SECTIONS_REGISTRY.filter(item => {
      const matchesCategory = activeCategory === 'ALL' || item.category === activeCategory;
      if (!q) return matchesCategory;
      const matchesText = item.id.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        item.keywords.some(k => k.includes(q));
      return matchesText;
    });
  }, [activeCategory, deferredSectionFilter]);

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
  const deferredSearchQuery = useDeferredValue(searchQuery);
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

  const filtered112ARows = useMemo(() => (data?.schedule_112a || []).filter(r => {
    if (!deferredSearchQuery) return true;
    const q = deferredSearchQuery.toLowerCase();
    return (
      r.share_unit_name.toLowerCase().includes(q) ||
      r.isin.toLowerCase().includes(q) ||
      r.taxpayer_name.toLowerCase().includes(q)
    );
  }), [data?.schedule_112a, deferredSearchQuery]);

  const filtered111ARows = useMemo(() => (data?.schedule_111a || []).filter(r => {
    if (!deferredSearchQuery) return true;
    const q = deferredSearchQuery.toLowerCase();
    return (
      r.share_unit_name.toLowerCase().includes(q) ||
      r.isin.toLowerCase().includes(q) ||
      r.taxpayer_name.toLowerCase().includes(q)
    );
  }), [data?.schedule_111a, deferredSearchQuery]);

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
              <option value="ALL">Consolidated (All Connected Accounts)</option>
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
            href={getTaxUnifiedPackXlsxUrl(fy, accountId)}
            download={`Unified_Tax_Pack_FY${fy}.xlsx`}
            className="itr-btn itr-btn-secondary"
            title="Download formula-live 4-sheet Excel Workbook (.xlsx) with Schedule 112A, 111A, 234C & Executive Summary"
          >
            <FileSpreadsheet size={13} /> Export Excel (.xlsx)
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

          {/* ── Categorized Statutory Tax Navigation System ── */}
          <div className="itr-navigation-hub">
            <div className="itr-categories-header">
              <div className="itr-categories-pills" role="tablist" aria-label="Tax Section Categories">
                {TAX_CATEGORIES.map(cat => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`itr-category-pill spell-haptic ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        setActiveCategory(cat.id);
                        setSectionFilterQuery('');
                      }}
                    >
                      <span>{cat.label}</span>
                      <span className="itr-category-count mono">{cat.count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="itr-search-box-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search 36 tax sections (e.g. 194-O, 94B, 112A, Tekriwal)..."
                  value={sectionFilterQuery}
                  onChange={e => setSectionFilterQuery(e.target.value)}
                  className="itr-section-search-input"
                  aria-label="Search statutory tax sections"
                />
                {sectionFilterQuery && (
                  <button
                    type="button"
                    className="itr-search-clear-btn"
                    onClick={() => setSectionFilterQuery('')}
                    title="Clear filter"
                    aria-label="Clear filter"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Dropdown Quick Selector */}
            <div className="itr-mobile-select-wrap">
              <select
                className="itr-mobile-section-select"
                value={activeSection}
                onChange={e => handleSectionSelect(e.target.value as TaxSectionType)}
                aria-label="Jump to statutory tax section"
              >
                {TAX_CATEGORIES.filter(c => c.id !== 'ALL').map(category => (
                  <optgroup key={category.id} label={category.label}>
                    {TAX_SECTIONS_REGISTRY.filter(s => s.category === category.id).map(sec => (
                      <option key={sec.id} value={sec.id}>
                        {sec.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Desktop / Tablet Section Pills */}
            <div className="itr-tabs-nav" role="tablist" aria-label="Statutory Tax Sections">
              {filteredSections.map(sec => {
                const isActive = activeSection === sec.id;
                const IconComponent = sec.icon;
                const recordCount = sec.id === '112A' ? data?.schedule_112a?.length : (sec.id === '111A' ? data?.schedule_111a?.length : undefined);

                return (
                  <button
                    key={sec.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`itr-tab-btn spell-haptic ${isActive ? 'active' : ''}`}
                    onClick={() => handleSectionSelect(sec.id)}
                  >
                    <IconComponent size={13} />
                    <span>{sec.label}</span>
                    {recordCount !== undefined && (
                      <span className="itr-tab-pill mono">{recordCount}</span>
                    )}
                    {sec.badge && (
                      <span className="itr-tab-badge mono">{sec.badge}</span>
                    )}
                  </button>
                );
              })}
              {filteredSections.length === 0 && (
                <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  No tax sections match "{sectionFilterQuery}". Try searching for section numbers (e.g. 194, 94, 112) or keywords.
                </div>
              )}
            </div>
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
                            {r.acquired_before_feb2018 ? formatCurrency(r.fair_market_value_31jan2018_per_unit) : '-'}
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
          <Suspense fallback={<div style={{ padding: '24px', color: 'var(--text-muted)' }}>Loading tax module…</div>}>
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
            <ItrJsonExporterView defaultPan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : ''} defaultFy={fy} />
          )}

          {/* ── CPC Section 143(1) Intimation Diff & Section 154 Rectification ── */}
          {activeSection === 'CPC_INTIMATION_DIFF' && (
            <CpcIntimationDiffView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : ''} ay="2026-27" />
          )}

          {/* ── AIS / TIS Feedback Ingestion & Automated SFT Error Flagging ── */}
          {activeSection === 'AIS_TIS_FEEDBACK' && (
            <AisTisFeedbackView pan={selectedTaxpayer !== 'ALL' ? selectedTaxpayer : ''} ay="2026-27" />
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
          </Suspense>
        </>
      ) : null}

      <Suspense fallback={null}>
        <TaxAuditVaultDrawer
          isOpen={isVaultOpen}
          onClose={() => setIsVaultOpen(false)}
          currentFy={fy}
          accountId={accountId}
        />
      </Suspense>
    </div>
  );
};
