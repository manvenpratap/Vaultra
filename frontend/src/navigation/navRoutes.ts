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
  Columns2,
  Sliders,
  ArrowLeftRight,
  Landmark,
  Receipt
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
    label: 'Executive Cockpit',
    shortLabel: 'Cockpit',
  },
  {
    path: '/portfolio',
    icon: Briefcase,
    label: 'Portfolio & Rebalancing',
    shortLabel: 'Portfolio',
    defaultTab: 'rebalance',
    subItems: [
      { id: 'rebalance', tabKey: 'rebalance', label: 'Target Drift & Rebalance', icon: Scale, badge: 'Rebalance' },
      { id: 'holdings', tabKey: 'holdings', label: 'Multi-Vault Holdings', icon: PieChart },
      { id: 'funds', tabKey: 'funds', label: 'Mutual Funds & Smart SIP', icon: Layers },
      { id: 'risk', tabKey: 'risk', label: 'Factor Attribution & Risk', icon: ShieldAlert },
      { id: 'arbitrage', tabKey: 'arbitrage', label: 'Cross-Vault Arbitrage', icon: ArrowLeftRight, badge: 'Arbitrage' },
      { id: 'tax', tabKey: 'tax', label: 'Tax-Loss Harvesting Studio', icon: Receipt, badge: 'Harvest' },
      { id: 'analyzer', tabKey: 'analyzer', label: 'Compounding Studio', icon: LineChart },
      { id: 'auctions', tabKey: 'auctions', label: 'Short-Delivery Auctions', icon: Gavel },
    ],
  },
  {
    path: '/trading',
    icon: Send,
    label: 'Multi-Vault Order Flow',
    shortLabel: 'Orders',
    defaultTab: 'order_form',
    subItems: [
      { id: 'order_form', tabKey: 'order_form', label: 'Hamilton Multi-Vault Router', icon: Send, badge: 'Hamilton' },
      { id: 'hedge', tabKey: 'hedge', label: 'Institutional Beta Hedge', icon: Shield, badge: 'Hedge' },
      { id: 'gtt', tabKey: 'gtt', label: 'Multi-Vault GTT Replicator', icon: Repeat },
      { id: 'trailing_stop', tabKey: 'trailing_stop', label: 'Smart Trailing Stop', icon: Target },
      { id: 'market_depth', tabKey: 'market_depth', label: 'L2 Market Depth', icon: BarChart3 },
      { id: 'audit_log', tabKey: 'audit_log', label: 'Execution Blotter & Orders', icon: BookOpen },
    ],
  },
  {
    path: '/vaults',
    icon: ShieldCheck,
    label: 'Risk Governance & Vaults',
    shortLabel: 'Governance',
    defaultTab: 'guardrails',
    subItems: [
      { id: 'guardrails', tabKey: 'guardrails', label: 'Execution Guardrails & Kill-Switch', icon: ShieldCheck, badge: 'Armed' },
      { id: 'risk', tabKey: 'risk', label: 'Institutional Risk & Beta Budget', icon: ShieldAlert },
      { id: 'vaults', tabKey: 'vaults', label: 'Connected Broker Vaults & Keys', icon: Users },
      { id: 'accounting', tabKey: 'accounting', label: 'Statutory Tax & Accounting Ledger', icon: Landmark, badge: 'Ledger' },
      { id: 'system', tabKey: 'system', label: 'System Configuration', icon: Sliders },
    ],
  },
  {
    path: '/lab',
    icon: Activity,
    label: 'Quant Lab & Alpha Engine',
    shortLabel: 'Quant Lab',
    defaultTab: 'signals',
    subItems: [
      { id: 'signals', tabKey: 'signals', label: 'Live Quant Alpha Signals', icon: Sparkles, badge: 'Live' },
      { id: 'cockpit', tabKey: 'mode=cockpit', label: 'Dual Cockpit Comparison', icon: Columns2, badge: 'Dual' },
      { id: 'algos', tabKey: 'algos', label: '12 Algos & Allocation Engine', icon: Cpu, badge: '12 Algos' },
      { id: 'smc', tabKey: 'smc', label: 'Smart Money Concepts & OB', icon: Crosshair },
      { id: 'options', tabKey: 'options', label: 'Radial Option Clock & Buildup', icon: Clock },
      { id: 'backtest', tabKey: 'backtest', label: 'Institutional Strategy Backtest', icon: Activity },
      { id: 'arbitrage', tabKey: 'arbitrage', label: 'Cash-Futures Basis & Spreads', icon: ArrowLeftRight },
      { id: 'blotter', tabKey: 'blotter', label: 'Paper Blotter & Real-Time MTM', icon: Activity, badge: 'Paper' },
      { id: 'news', tabKey: 'news', label: 'Market News & Sentiment', icon: Newspaper },
    ],
  },
];

export const EXTRA_ROUTES: Record<string, { label: string; shortLabel: string }> = {
  '/reports': { label: 'Statutory Tax & Accounting Suite', shortLabel: 'Tax Ledger' },
  '/accounts': { label: 'Account Vaults', shortLabel: 'Vaults' },
  '/risk': { label: 'Risk & Hedging', shortLabel: 'Risk' },
  '/ai': { label: 'Quant Signals Radar', shortLabel: 'Signals' },
  '/backtest': { label: 'Strategy Backtest', shortLabel: 'Backtest' },
  '/settings': { label: 'Execution Guardrails', shortLabel: 'Settings' },
};

const EXTRA_PORTFOLIO_TABS: Record<string, string> = {
  rebalance: 'Target Drift & Family Rebalance',
  holdings: 'Multi-Vault Holdings',
  mf: 'Mutual Funds & SIPs',
  sips: 'Active SIPs',
  funds: 'Mutual Funds & Smart SIP',
  tax: 'Tax-Loss Harvesting Studio',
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
