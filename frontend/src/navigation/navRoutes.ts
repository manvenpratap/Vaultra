import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Briefcase,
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
  Newspaper,
  ShieldCheck,
  Columns2,
  Sliders,
  ArrowLeftRight,
  Landmark,
  Calendar,
  Zap,
  AlertTriangle,
  Compass,
  Calculator
} from 'lucide-react';

export interface SubNavItem {
  id: string;
  tabKey: string;
  path?: string;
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
      { id: 'rebalance', tabKey: 'rebalance', path: '/portfolio/rebalance', label: 'Family Rebalancing', icon: Scale, badge: 'Rebalance' },
      { id: 'holdings', tabKey: 'holdings', path: '/portfolio/holdings', label: 'Equity Holdings', icon: Layers },
      { id: 'positions', tabKey: 'positions', path: '/portfolio/positions', label: 'Open Positions', icon: Activity },
      { id: 'analyzer', tabKey: 'analyzer', path: '/portfolio/analyzer', label: 'Allocation & Trajectory', icon: BarChart3 },
      { id: 'auctions', tabKey: 'auctions', path: '/portfolio/auctions', label: 'Auction Yields', icon: Gavel },
    ],
  },
  {
    path: '/mf',
    icon: PieChart,
    label: 'Mutual Funds',
    shortLabel: 'Mutual Funds',
    defaultTab: 'schemes',
    subItems: [
      { id: 'schemes', tabKey: 'schemes', path: '/mf/schemes', label: 'Scheme Holdings & Profiles', icon: Briefcase },
      { id: 'overlap', tabKey: 'overlap', path: '/mf/overlap', label: 'Overlap & Duplication', icon: Layers },
      { id: 'allocation', tabKey: 'allocation', path: '/mf/allocation', label: 'Sector & Cap Drift', icon: PieChart },
      { id: 'factors', tabKey: 'factors', path: '/mf/factors', label: 'Factor Radar & Hedging', icon: Sliders },
      { id: 'sips', tabKey: 'sips', path: '/mf/sips', label: 'Active SIPs & Dip-Catcher', icon: Calendar },
      { id: 'sweep', tabKey: 'sweep', path: '/mf/sweep', label: 'Smart SIP Sweep', icon: Repeat },
      { id: 'swp', tabKey: 'swp', path: '/mf/swp', label: 'SWP & Cashflow', icon: ShieldAlert },
    ],
  },
  {
    path: '/trading',
    icon: Send,
    label: 'Multi-Vault Order Flow',
    shortLabel: 'Orders',
    defaultTab: 'order_form',
    subItems: [
      { id: 'order_form', tabKey: 'order_form', path: '/trading/order_form', label: 'Order Router', icon: Send, badge: 'Hamilton' },
      { id: 'trailing_stop', tabKey: 'trailing_stop', path: '/trading/trailing_stop', label: 'Smart Trailing Stop', icon: Target },
      { id: 'gtt', tabKey: 'gtt', path: '/trading/gtt', label: 'GTT Manager', icon: Repeat },
      { id: 'market_depth', tabKey: 'market_depth', path: '/trading/market_depth', label: 'L2 Market Depth', icon: BarChart3 },
      { id: 'audit_log', tabKey: 'audit_log', path: '/trading/audit_log', label: 'Order Book & Blotter', icon: BookOpen },
    ],
  },
  {
    path: '/vaults',
    icon: ShieldCheck,
    label: 'Risk Governance & Vaults',
    shortLabel: 'Governance',
    defaultTab: 'guardrails',
    subItems: [
      { id: 'guardrails', tabKey: 'guardrails', path: '/vaults/guardrails', label: 'Execution Guardrails', icon: ShieldCheck, badge: 'Armed' },
      { id: 'risk', tabKey: 'risk', path: '/vaults/risk', label: 'Risk & Attribution', icon: ShieldAlert },
      { id: 'sectors', tabKey: 'sectors', path: '/vaults/sectors', label: 'Sectors, Alerts & SIP', icon: BarChart3 },
      { id: 'stress', tabKey: 'stress', path: '/vaults/stress', label: 'Crisis Stress & VaR', icon: Activity },
      { id: 'vaults', tabKey: 'vaults', path: '/vaults/vaults', label: 'Connected Vaults', icon: Users },
      { id: 'accounting', tabKey: 'accounting', path: '/vaults/accounting', label: 'Statutory Tax & Accounting', icon: Landmark, badge: 'Ledger' },
      { id: 'system', tabKey: 'system', path: '/vaults/system', label: 'System Configuration', icon: Sliders },
    ],
  },
  {
    path: '/lab',
    icon: Activity,
    label: 'Quant Lab & Alpha Engine',
    shortLabel: 'Quant Lab',
    defaultTab: 'algos',
    subItems: [
      { id: 'algos', tabKey: 'algos', path: '/lab/algos', label: '12 Algos & Portfolio', icon: Cpu, badge: '12 Algos' },
      { id: 'blotter', tabKey: 'blotter', path: '/lab/blotter', label: 'Active Paper Blotter', icon: Activity, badge: 'Paper' },
      { id: 'smc', tabKey: 'smc', path: '/lab/smc', label: 'SMC & Order Blocks', icon: Crosshair },
      { id: 'options', tabKey: 'options', path: '/lab/options', label: 'Options & Flow Matrix', icon: Clock },
      { id: 'backtest', tabKey: 'backtest', path: '/lab/backtest', label: 'Strategy Backtester', icon: BarChart3 },
      { id: 'signals', tabKey: 'signals', path: '/lab/signals', label: 'Live Quant Signals', icon: Activity, badge: 'Live' },
      { id: 'news', tabKey: 'news', path: '/lab/news', label: 'Market News & Sentiment', icon: Newspaper },
      { id: 'arbitrage', tabKey: 'arbitrage', path: '/lab/arbitrage', label: 'Cross-Vault Arbitrage', icon: ArrowLeftRight },
      { id: 'vcp', tabKey: 'vcp', path: '/lab/vcp', label: 'Minervini VCP', icon: Target },
      { id: 'stockbee', tabKey: 'stockbee', path: '/lab/stockbee', label: 'Stockbee Momentum', icon: Zap },
      { id: 'pairs', tabKey: 'pairs', path: '/lab/pairs', label: 'Statistical Pairs', icon: Scale },
      { id: 'exhaustion', tabKey: 'exhaustion', path: '/lab/exhaustion', label: 'Exhaustion Reversals', icon: AlertTriangle },
      { id: 'rrg', tabKey: 'rrg', path: '/lab/rrg', label: 'Sector Rotation RRG™', icon: Compass },
      { id: 'charges', tabKey: 'charges', path: '/lab/charges', label: 'Broker Charges (2026)', icon: Calculator },
      { id: 'calendar', tabKey: 'calendar', path: '/lab/calendar', label: 'Event & Expiry Calendar', icon: Calendar },
      { id: 'hedge', tabKey: 'hedge', path: '/lab/hedge', label: 'Beta Hedge', icon: Shield, badge: 'Hedge' },
      { id: 'cockpit', tabKey: 'mode=cockpit', path: '/lab/cockpit', label: 'Dual Cockpit Comparison', icon: Columns2, badge: 'Dual' },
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
  rebalance: 'Family Rebalancing',
  holdings: 'Equity Holdings',
  mf: 'Mutual Funds',
  sips: 'Active SIPs',
  funds: 'Mutual Funds & Smart SIP',
  tax: 'Tax-Loss Harvesting',
  arbitrage: 'Cross-Vault Arbitrage',
  analyzer: 'Allocation & Trajectory',
  auctions: 'Auction Yields',
};

export function getRouteWayfinding(pathname: string, tabParam?: string | null, taxSectionParam?: string | null) {
  for (const section of NAV_SECTIONS) {
    if (section.path !== '/' && pathname.startsWith(section.path) && section.subItems) {
      const sub = section.subItems.find(item => item.path === pathname);
      if (sub) {
        return { hubLabel: section.label, shortLabel: section.shortLabel, subLabel: sub.label };
      }
    }
  }
  const section = NAV_SECTIONS.find((s) => s.path === pathname);
  if (section) {
    const activeKey = tabParam || section.defaultTab || null;
    let sub: SubNavItem | undefined;
    if (taxSectionParam && section.subItems) {
      sub = section.subItems.find((item) => item.tabKey.includes('tax_section=' + taxSectionParam));
    }
    if (!sub && activeKey && section.subItems) {
      sub = section.subItems.find((item) => item.tabKey === activeKey);
    }
    const subLabel = sub?.label ?? (pathname === '/portfolio' && activeKey ? EXTRA_PORTFOLIO_TABS[activeKey] ?? null : null);
    return { hubLabel: section.label, shortLabel: section.shortLabel, subLabel };
  }
  const extra = EXTRA_ROUTES[pathname];
  if (extra) {
    return { hubLabel: extra.label, shortLabel: extra.shortLabel, subLabel: null };
  }
  return { hubLabel: 'Vaultra Terminal', shortLabel: 'Vaultra', subLabel: null };
}
