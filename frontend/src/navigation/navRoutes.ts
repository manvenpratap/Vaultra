import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Briefcase,
  LineChart,
  Activity,
  Users,
  PieChart,
  Layers,
  ShieldAlert,
  Scale,
  Gavel,
  Send,
  Target,
  Repeat,
  Shield,
  BarChart3,
  BookOpen,
  Cpu,
  Crosshair,
  Clock,
  Sparkles,
  Newspaper,
  ShieldCheck,
  FileText,
  Columns2,
  Sliders,
  ArrowLeftRight,
  Landmark,
  Building,
  Receipt,
  FileSpreadsheet,
  FileCode2,
  FileDiff,
  Award,
  Home,
  Globe,
  Coins,
  Gift,
  Scissors,
  FileCheck,
  CreditCard,
  Flame,
  Banknote,
  Percent,
  ShoppingBag
} from 'lucide-react';

export interface SubNavItem {
  id: string;
  tabKey: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
}

export interface NavSectionItem {
  path: string;
  icon: LucideIcon;
  label: string;
  shortLabel: string;
  defaultTab?: string;
  subItems?: SubNavItem[];
}

export const NAV_SECTIONS: NavSectionItem[] = [
  {
    path: '/',
    icon: LayoutDashboard,
    label: 'Cockpit',
    shortLabel: 'Cockpit',
  },
  {
    path: '/portfolio',
    icon: Briefcase,
    label: 'Portfolio & Wealth',
    shortLabel: 'Portfolio',
    defaultTab: 'holdings',
    subItems: [
      { id: 'holdings', tabKey: 'holdings', label: 'Equity Holdings', icon: PieChart },
      { id: 'funds', tabKey: 'funds', label: 'Mutual Funds & SIPs', icon: Layers },
      { id: 'rebalance', tabKey: 'rebalance', label: 'Target Drift & Rebalance', icon: Scale },
      { id: 'arbitrage', tabKey: 'arbitrage', label: 'Cross-Vault Arbitrage', icon: ArrowLeftRight, badge: 'Arbitrage' },
      { id: 'risk', tabKey: 'risk', label: 'Factor Radar & Risk', icon: ShieldAlert },
      { id: 'tax', tabKey: 'tax', label: 'Tax-Loss Harvesting Studio', icon: Receipt },
      { id: 'analyzer', tabKey: 'analyzer', label: 'Compounding Studio', icon: LineChart },
      { id: 'auctions', tabKey: 'auctions', label: 'Short-Delivery Auctions', icon: Gavel },
    ],
  },
  {
    path: '/reports',
    icon: Landmark,
    label: 'Statutory Tax & IEPF Suite',
    shortLabel: 'Tax Suite',
    defaultTab: 'tax',
    subItems: [
      { id: 'tax_ecommerce_194o_el', tabKey: 'tax&tax_section=ECOMMERCE_194O_EL', label: 'Section 194-O & Equalisation Levy', icon: ShoppingBag, badge: 'Sec 194-O' },
      { id: 'tax_tds_194j_194c', tabKey: 'tax&tax_section=TDS_194J_194C', label: 'Section 194J vs 194C TDS Sieve', icon: Scale, badge: 'Sec 194J/C' },
      { id: 'tax_thin_capitalization_94b', tabKey: 'tax&tax_section=THIN_CAP_94B', label: 'Section 94B Thin Cap & Clause 30B', icon: Percent, badge: 'Sec 94B' },
      { id: 'tax_tcs_tds_206c_194q', tabKey: 'tax&tax_section=TCS_TDS_206C_194Q', label: 'Section 206C(1H) vs 194Q TCS-TDS', icon: ArrowLeftRight, badge: 'Sec 206C/194Q' },
      { id: 'tax_non_resident_remittance_195', tabKey: 'tax&tax_section=NON_RESIDENT_REMITTANCE_195', label: 'Section 195 Remittances & Form 15CA/CB', icon: Send, badge: 'Form 15CA/CB' },
      { id: 'tax_broker_perks_194r', tabKey: 'tax&tax_section=BROKER_PERKS_194R', label: 'Section 194R Broker Perks & Form 26Q', icon: Gift, badge: '194R TDS' },
      { id: 'tax_transfer_pricing_92e', tabKey: 'tax&tax_section=TRANSFER_PRICING_92E', label: 'Section 92E Transfer Pricing & Form 3CEB', icon: Globe, badge: 'Form 3CEB' },
      { id: 'tax_cash_loan_269ss_269t', tabKey: 'tax&tax_section=CASH_LOAN_269SS_269T', label: 'Section 269SS/269T Cash Loans', icon: Banknote, badge: '100% Pen' },
      { id: 'tax_unexplained_credits_115bbe', tabKey: 'tax&tax_section=UNEXPLAINED_CREDITS_115BBE', label: 'Section 68/69 & 115BBE Cash Credits', icon: ShieldAlert, badge: '78% Tax' },
      { id: 'tax_foreign_retirement_89a', tabKey: 'tax&tax_section=FOREIGN_RETIREMENT_89A', label: 'Section 89A Foreign Retirement & Form 67', icon: Globe, badge: 'New' },
      { id: 'tax_capital_loss_74', tabKey: 'tax&tax_section=CAPITAL_LOSS_74', label: 'Section 70-74 Capital Loss Sieve', icon: Layers, badge: 'New' },
      { id: 'tax_speculative_73', tabKey: 'tax&tax_section=SPECULATIVE_LOSS_73', label: 'Section 43(5)/73 Speculative Loss', icon: Flame, badge: 'New' },
      { id: 'tax_cash_194n', tabKey: 'tax&tax_section=CASH_TDS_194N', label: 'Section 194N Cash TDS Sieve', icon: CreditCard, badge: 'New' },
      { id: 'tax_lrs_206c1g', tabKey: 'tax&tax_section=LRS_TCS_206C1G', label: 'Section 206C(1G) LRS TCS Sieve', icon: Globe, badge: 'New' },
      { id: 'tax_vda_194s', tabKey: 'tax&tax_section=VDA_TDS_194S', label: 'Section 194S Crypto TDS Sieve', icon: Coins, badge: 'New' },
      { id: 'tax_206ab', tabKey: 'tax&tax_section=TDS_TCS_206AB', label: 'Section 206AB/CCA TDS Non-Filer Sieve', icon: FileCheck, badge: 'New' },
      { id: 'tax_clubbing', tabKey: 'tax&tax_section=CLUBBING_SEC_64', label: 'Section 64 Spousal/Minor Clubbing', icon: Users, badge: 'New' },
      { id: 'tax_stripping', tabKey: 'tax&tax_section=STRIPPING_94_7_8', label: 'Section 94(7)/(8) Stripping Sieve', icon: Scissors, badge: 'New' },
      { id: 'tax_gift', tabKey: 'tax&tax_section=GIFT_TAX_56_2_X', label: 'Section 56(2)(x) Gift Sieve', icon: Gift, badge: 'New' },
      { id: 'tax_iepf', tabKey: 'tax&tax_section=IEPF_RECOVERY', label: 'IEPF Inactive Folios & Sec 124(6)', icon: Building, badge: 'New' },
      { id: 'tax_banking', tabKey: 'tax&tax_section=BANKING_COMPLIANCE', label: 'Section 269ST & Banking Sieve', icon: Landmark, badge: 'New' },
      { id: 'tax_peak_margin', tabKey: 'tax&tax_section=PEAK_MARGIN_AUDIT', label: 'SEBI Peak Margin Penalty Sieve', icon: Scale, badge: 'SEBI' },
      { id: 'tax_ais_tis', tabKey: 'tax&tax_section=AIS_TIS_FEEDBACK', label: 'AIS / TIS Feedback & SFT Errors', icon: ShieldCheck, badge: 'AIS' },
      { id: 'tax_cpc', tabKey: 'tax&tax_section=CPC_INTIMATION_DIFF', label: 'CPC 143(1) Diff & Section 154', icon: FileDiff },
      { id: 'tax_itr_json', tabKey: 'tax&tax_section=OFFICIAL_ITR_JSON', label: 'Official ITR-2/3 JSON Schema', icon: FileCode2, badge: 'e-Filing' },
      { id: 'tax_multi_broker', tabKey: 'tax&tax_section=MULTI_BROKER_SIEVE', label: 'Multi-Broker Tax P&L Sieve', icon: Layers },
      { id: 'tax_vda', tabKey: 'tax&tax_section=VDA_TAX_115BBH', label: 'Crypto & VDA Section 115BBH', icon: Coins },
      { id: 'tax_huf', tabKey: 'tax&tax_section=HUF_TAX_OPTIMIZER', label: 'HUF Tax Partition Optimizer', icon: Users },
      { id: 'tax_fa', tabKey: 'tax&tax_section=FOREIGN_ASSETS_FA', label: 'Foreign Assets Schedule FA', icon: Globe },
      { id: 'tax_sec54', tabKey: 'tax&tax_section=EXEMPTIONS_54', label: 'Section 54/54EC Capital Gains', icon: Home },
      { id: 'tax_buyback', tabKey: 'tax&tax_section=BUYBACK_ARBITRAGE', label: 'Buyback Arbitrage & 115QA', icon: Award },
      { id: 'tax_fo', tabKey: 'tax&tax_section=FO_TAX_AUDIT', label: 'F&O Section 44AB Tax Audit', icon: Briefcase },
      { id: 'tax_advance', tabKey: 'tax&tax_section=ADVANCE_TAX', label: 'Advance Tax & 80C Deductions', icon: Clock },
      { id: 'tax_112a', tabKey: 'tax&tax_section=112A', label: 'Schedule 112A & 111A Capital Gains', icon: FileSpreadsheet },
    ],
  },
  {
    path: '/trading',
    icon: LineChart,
    label: 'Execution Terminal',
    shortLabel: 'Terminal',
    defaultTab: 'order_form',
    subItems: [
      { id: 'order_form', tabKey: 'order_form', label: 'Order Router & Slicing', icon: Send },
      { id: 'trailing_stop', tabKey: 'trailing_stop', label: 'Smart Trailing Stop', icon: Target },
      { id: 'gtt', tabKey: 'gtt', label: 'Multi-Vault GTT Replicator', icon: Repeat },
      { id: 'market_depth', tabKey: 'market_depth', label: 'L2 Market Depth', icon: BarChart3 },
      { id: 'hedge', tabKey: 'hedge', label: 'Institutional Beta Hedge', icon: Shield },
      { id: 'audit_log', tabKey: 'audit_log', label: 'Execution Blotter & Orders', icon: BookOpen },
    ],
  },
  {
    path: '/lab',
    icon: Activity,
    label: 'Quant Lab',
    shortLabel: 'Quant Lab',
    defaultTab: 'signals',
    subItems: [
      { id: 'signals', tabKey: 'signals', label: 'Live Quant Signals', icon: Sparkles, badge: 'Live' },
      { id: 'cockpit', tabKey: 'mode=cockpit', label: 'Dual Cockpit', icon: Columns2, badge: 'Dual' },
      { id: 'algos', tabKey: 'algos', label: '12 Algos & Allocation Engine', icon: Cpu, badge: '12 Algos' },
      { id: 'smc', tabKey: 'smc', label: 'SMC & Order Blocks', icon: Crosshair },
      { id: 'options', tabKey: 'options', label: 'Radial Option Clock', icon: Clock },
      { id: 'backtest', tabKey: 'backtest', label: 'Strategy Backtester', icon: Activity },
      { id: 'arbitrage', tabKey: 'arbitrage', label: 'Cash-Futures Basis & Spreads', icon: ArrowLeftRight },
      { id: 'blotter', tabKey: 'blotter', label: 'Active Paper Blotter & MTM', icon: Activity, badge: 'Paper' },
      { id: 'news', tabKey: 'news', label: 'Market News & Sentiment', icon: Newspaper },
    ],
  },
  {
    path: '/vaults',
    icon: Users,
    label: 'Vaults & Governance',
    shortLabel: 'Vaults',
    defaultTab: 'vaults',
    subItems: [
      { id: 'vaults', tabKey: 'vaults', label: 'Connected Vaults & Keys', icon: Users },
      { id: 'guardrails', tabKey: 'guardrails', label: 'Execution Guardrails', icon: ShieldCheck },
      { id: 'risk', tabKey: 'risk', label: 'Institutional Risk & Beta', icon: ShieldAlert },
      { id: 'tax', tabKey: 'tax', label: 'Family Tax Entities & HUF', icon: FileText, badge: 'HUF' },
      { id: 'system', tabKey: 'system', label: 'System Configuration', icon: Sliders },
    ],
  },
];

const EXTRA_ROUTES: Record<string, { label: string; shortLabel: string }> = {
  '/accounts': { label: 'Account Vaults', shortLabel: 'Vaults' },
  '/risk': { label: 'Risk & Hedging', shortLabel: 'Risk' },
  '/ai': { label: 'Quant Signals Radar', shortLabel: 'Signals' },
  '/backtest': { label: 'Strategy Backtest', shortLabel: 'Backtest' },
  '/reports': { label: 'Statutory Tax & IEPF Suite', shortLabel: 'Tax Suite' },
  '/settings': { label: 'Execution Guardrails', shortLabel: 'Settings' },
};

const EXTRA_PORTFOLIO_TABS: Record<string, string> = {
  mf: 'Mutual Funds & SIPs',
  sips: 'Active SIPs',
  funds: 'Mutual Funds & SIPs',
  tax: 'Statutory Tax Suite',
  arbitrage: 'Cross-Vault Arbitrage',
};

export function getRouteWayfinding(pathname: string, tabParam: string | null, taxSectionParam?: string | null) {
  const section = NAV_SECTIONS.find((s) => s.path === pathname);
  if (section) {
    const activeKey = tabParam || section.defaultTab || null;
    let sub: SubNavItem | undefined;
    if (taxSectionParam && section.subItems) {
      sub = section.subItems.find((item) => item.tabKey.includes(`tax_section=${taxSectionParam}`));
    }
    if (!sub && activeKey && section.subItems) {
      sub = section.subItems.find((item) => item.tabKey === activeKey);
    }
    const subLabel = sub?.label ?? (pathname === '/portfolio' && activeKey ? EXTRA_PORTFOLIO_TABS[activeKey] ?? null : null);
    return {
      hubLabel: section.label,
      shortLabel: section.shortLabel,
      subLabel,
    };
  }
  const extra = EXTRA_ROUTES[pathname];
  if (extra) {
    return { hubLabel: extra.label, shortLabel: extra.shortLabel, subLabel: null };
  }
  return { hubLabel: 'Vaultra Terminal', shortLabel: 'Vaultra', subLabel: null };
}
