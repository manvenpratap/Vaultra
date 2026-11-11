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
  Sliders,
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
      { id: 'tax', tabKey: 'tax', label: 'Tax-Loss Harvesting', icon: FileText },
      { id: 'analyzer', tabKey: 'analyzer', label: 'Compounding Studio', icon: LineChart },
      { id: 'auctions', tabKey: 'auctions', label: 'Short-Delivery Auctions', icon: Gavel },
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
      { id: 'gtt', tabKey: 'gtt', label: 'Multi-Vault GTT Replicator', icon: Repeat },
      { id: 'trailing_stop', tabKey: 'trailing_stop', label: 'Smart Trailing Stop', icon: Target },
      { id: 'market_depth', tabKey: 'market_depth', label: 'L2 Market Depth', icon: BarChart3 },
      { id: 'audit_log', tabKey: 'audit_log', label: 'Execution Blotter & Orders', icon: BookOpen },
      { id: 'hedge', tabKey: 'hedge', label: 'Institutional Beta Hedge', icon: Shield },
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
      { id: 'algos', tabKey: 'algos', label: '12 Algos & Allocation Engine', icon: Cpu, badge: '12 Algos' },
      { id: 'smc', tabKey: 'smc', label: 'SMC & Order Blocks', icon: Crosshair },
      { id: 'options', tabKey: 'options', label: 'Radial Option Clock', icon: Clock },
      { id: 'backtest', tabKey: 'backtest', label: 'Strategy Backtester', icon: Activity },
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
      { id: 'system', tabKey: 'system', label: 'System Configuration', icon: Sliders },
    ],
  },
];

const EXTRA_ROUTES: Record<string, { label: string; shortLabel: string }> = {
  '/accounts': { label: 'Account Vaults', shortLabel: 'Vaults' },
  '/risk': { label: 'Risk & Hedging', shortLabel: 'Risk' },
  '/ai': { label: 'Quant Signals Radar', shortLabel: 'Signals' },
  '/backtest': { label: 'Strategy Backtest', shortLabel: 'Backtest' },
  '/reports': { label: 'Tax-Loss Harvesting', shortLabel: 'Tax' },
  '/settings': { label: 'Execution Guardrails', shortLabel: 'Settings' },
};

const EXTRA_PORTFOLIO_TABS: Record<string, string> = {
  mf: 'Mutual Funds & SIPs',
  sips: 'Active SIPs',
  funds: 'Mutual Funds & SIPs',
  tax: 'Tax-Loss Harvesting',
};

export function getRouteWayfinding(pathname: string, tabParam: string | null) {
  const section = NAV_SECTIONS.find((s) => s.path === pathname);
  if (section) {
    const activeKey = tabParam || section.defaultTab || null;
    const sub = activeKey ? section.subItems?.find((item) => item.tabKey === activeKey) : undefined;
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
