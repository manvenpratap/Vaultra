import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Briefcase,
  Send,
  FlaskConical,
  Wallet,
  Layers,
  Activity,
  PieChart,
  ScanSearch,
  Scale,
  TrendingUp,
  LineChart,
  Gavel,
  FolderKanban,
  CalendarClock,
  RefreshCw,
  ArrowDownToLine,
  GitCompareArrows,
  LayoutGrid,
  Gauge,
  SendHorizontal,
  ClipboardList,
  ListOrdered,
  Repeat,
  Timer,
  Target,
  Radar,
  Radio,
  ArrowUpRight,
  Zap,
  GitMerge,
  AlertTriangle,
  Compass,
  Newspaper,
  CalendarDays,
  Clock,
  TableProperties,
  Crosshair,
  Shield,
  ArrowLeftRight,
  Cpu,
  Bot,
  TestTube2,
  History,
  Wrench,
  Calculator,
  Columns2,
  Users,
  ShieldAlert,
  HeartPulse,
  BarChartHorizontal,
  TrendingDown,
  Receipt,
  SlidersHorizontal,
  ShieldCheck,
  Sliders,
  Gem
} from 'lucide-react';

export interface SubNavItem {
  id: string;
  tabKey: string;
  path?: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  description?: string;
  keywords?: string[];
  children?: SubNavItem[];
}

export interface NavSectionItem {
  path: string;
  icon: LucideIcon;
  label: string;
  shortLabel: string;
  defaultTab?: string;
  description?: string;
  keywords?: string[];
  subItems?: SubNavItem[];
}

export const NAV_SECTIONS: NavSectionItem[] = [
  {
    path: '/',
    icon: LayoutDashboard,
    label: 'Home',
    shortLabel: 'Home',
    description: 'Net worth, today’s P&L, available cash, and quick actions.',
    keywords: ['cockpit', 'dashboard', 'overview', 'home'],
  },
  {
    path: '/trading',
    icon: Send,
    label: 'Trade',
    shortLabel: 'Trade',
    defaultTab: 'terminal',
    description: 'Customizable Kite-style terminal, order routing, live charts, depth, and triggers.',
    keywords: ['orders', 'buy', 'sell', 'execute', 'order flow', 'terminal', 'kite'],
    subItems: [
      {
        id: 'terminal',
        tabKey: 'terminal',
        path: '/trading/terminal',
        label: 'Kite Terminal',
        icon: LayoutGrid,
        description: 'Customizable multi-pane trading workspace with drag-to-resize and pop-out windows.',
        keywords: ['kite', 'terminal', 'workspace', 'multi pane', 'customizable'],
      },
      {
        id: 'order_form',
        tabKey: 'order_form',
        path: '/trading/order_form',
        label: 'Place Order',
        icon: SendHorizontal,
        description: 'Route orders across one or more broker accounts.',
        keywords: ['order router', 'hamilton', 'buy', 'sell'],
      },
      {
        id: 'charts',
        tabKey: 'charts',
        path: '/trading/charts',
        label: 'Live Charts',
        icon: LineChart,
        description: 'Multi-timeframe candlestick charts and technical overlays.',
        keywords: ['chart', 'graph', 'candlestick', 'tradingview', 'ohlc'],
      },
      {
        id: 'audit_log',
        tabKey: 'audit_log',
        path: '/trading/audit_log',
        label: 'Order History',
        icon: ClipboardList,
        description: 'Open orders, executed trades, and order log.',
        keywords: ['order book', 'blotter', 'audit log', 'trades'],
      },
      {
        id: 'market_depth',
        tabKey: 'market_depth',
        path: '/trading/market_depth',
        label: 'Market Depth',
        icon: ListOrdered,
        description: 'Live bid/ask order book depth.',
        keywords: ['l2', 'orderbook', 'bids', 'asks'],
      },
      {
        id: 'gtt',
        tabKey: 'gtt',
        path: '/trading/gtt',
        label: 'Automated Orders',
        icon: Repeat,
        description: 'Good-Till-Triggered (GTT) and trailing stop-loss rules.',
        keywords: ['gtt', 'trailing stop', 'automation'],
        children: [
          { id: 'gtt', tabKey: 'gtt', path: '/trading/gtt', label: 'GTT Orders', icon: Timer, keywords: ['gtt manager', 'trigger'] },
          { id: 'trailing_stop', tabKey: 'trailing_stop', path: '/trading/trailing_stop', label: 'Trailing Stop-Loss', icon: Target, keywords: ['smart trailing stop', 'sl'] },
        ],
      },
    ],
  },
  {
    path: '/portfolio',
    icon: Briefcase,
    label: 'Portfolio',
    shortLabel: 'Portfolio',
    defaultTab: 'holdings',
    description: 'Stocks, open positions, mutual funds, SIPs, and rebalancing.',
    keywords: ['holdings', 'positions', 'mutual funds', 'sip', 'rebalance'],
    subItems: [
      {
        id: 'holdings',
        tabKey: 'holdings',
        path: '/portfolio/holdings',
        label: 'Equity Holdings',
        icon: Layers,
        description: 'Long-term stocks across connected accounts.',
        keywords: ['stocks', 'equity', 'demat', 'holdings'],
      },
      {
        id: 'positions',
        tabKey: 'positions',
        path: '/portfolio/positions',
        label: 'Open Positions',
        icon: Activity,
        description: 'Live intraday and F&O positions.',
        keywords: ['intraday', 'fno', 'positions', 'mis', 'nrml'],
      },
      {
        id: 'mf',
        tabKey: 'schemes',
        path: '/mf/schemes',
        label: 'Mutual Funds & SIPs',
        icon: PieChart,
        description: 'Your mutual funds, active SIPs, dip-boost sweeps, and SWP.',
        keywords: ['mutual funds', 'mf', 'schemes', 'sip', 'sweep', 'swp'],
        children: [
          { id: 'schemes', tabKey: 'schemes', path: '/mf/schemes', label: 'My Funds', icon: FolderKanban, keywords: ['schemes', 'holdings', 'ter', 'factsheet'] },
          { id: 'sips', tabKey: 'sips', path: '/mf/sips', label: 'My SIPs', icon: CalendarClock, keywords: ['sip', 'dip catcher', 'installment'] },
          { id: 'sweep', tabKey: 'sweep', path: '/mf/sweep', label: 'SIP Sweep', icon: RefreshCw, keywords: ['smart sip sweep', 'auto dip boost'] },
          { id: 'swp', tabKey: 'swp', path: '/mf/swp', label: 'Withdrawals (SWP)', icon: ArrowDownToLine, keywords: ['swp', 'cashflow', 'withdrawal'] },
        ],
      },
      {
        id: 'mf_xray',
        tabKey: 'overlap',
        path: '/mf/overlap',
        label: 'Fund X-Ray',
        icon: ScanSearch,
        description: 'Check duplicate stocks, sector mix, and style balance.',
        keywords: ['overlap', 'duplication', 'sector', 'cap drift', 'factor'],
        children: [
          { id: 'overlap', tabKey: 'overlap', path: '/mf/overlap', label: 'Fund Overlap', icon: GitCompareArrows, keywords: ['duplication', 'common stocks'] },
          { id: 'allocation', tabKey: 'allocation', path: '/mf/allocation', label: 'Sector & Size Mix', icon: LayoutGrid, keywords: ['cap drift', 'large mid small'] },
          { id: 'factors', tabKey: 'factors', path: '/mf/factors', label: 'Style & Risk Mix', icon: Gauge, keywords: ['factor radar', 'hedging'] },
        ],
      },
      {
        id: 'rebalance',
        tabKey: 'rebalance',
        path: '/portfolio/rebalance',
        label: 'Rebalance',
        icon: Scale,
        description: 'Align asset mix across family accounts.',
        keywords: ['family rebalancing', 'allocation', 'drift'],
      },
      {
        id: 'analyzer',
        tabKey: 'analyzer',
        path: '/portfolio/analyzer',
        label: 'Wealth Projection',
        icon: TrendingUp,
        description: 'Portfolio growth trajectory and target mix.',
        keywords: ['trajectory', 'projection', 'growth'],
      },
      {
        id: 'auctions',
        tabKey: 'auctions',
        path: '/portfolio/auctions',
        label: 'Bonds & T-Bills',
        icon: Gavel,
        description: 'Government securities, T-bills, and auction yields.',
        keywords: ['auction yields', 'tbills', 'gsec', 'bonds'],
      },
    ],
  },
  {
    path: '/lab',
    icon: FlaskConical,
    label: 'Research',
    shortLabel: 'Research',
    defaultTab: 'signals',
    description: 'Stock scanners, options chain, algo strategies, and calculators.',
    keywords: ['quant lab', 'alpha', 'scanners', 'algos', 'backtest'],
    subItems: [
      {
        id: 'signals',
        tabKey: 'signals',
        path: '/lab/signals',
        label: 'Market & Scanners',
        icon: Radar,
        description: 'Live signals, breakout/momentum scans, sector rotation, and news.',
        keywords: ['vcp', 'stockbee', 'pairs', 'exhaustion', 'rrg', 'news', 'calendar'],
        children: [
          { id: 'signals', tabKey: 'signals', path: '/lab/signals', label: 'Live Signals', icon: Radio, badge: 'Live', keywords: ['quant signals', 'ai'] },
          { id: 'multibagger', tabKey: 'multibagger', path: '/lab/multibagger', label: 'Multibagger', icon: Gem, badge: '80pt', keywords: ['multibagger', 'hidden gems', 'roce', 'peg', 'india equity'] },
          { id: 'vcp', tabKey: 'vcp', path: '/lab/vcp', label: 'Breakout (VCP)', icon: ArrowUpRight, keywords: ['minervini', 'vcp'] },
          { id: 'stockbee', tabKey: 'stockbee', path: '/lab/stockbee', label: 'Momentum', icon: Zap, keywords: ['stockbee'] },
          { id: 'pairs', tabKey: 'pairs', path: '/lab/pairs', label: 'Pairs', icon: GitMerge, keywords: ['statistical pairs'] },
          { id: 'exhaustion', tabKey: 'exhaustion', path: '/lab/exhaustion', label: 'Reversals', icon: AlertTriangle, keywords: ['exhaustion reversals'] },
          { id: 'rrg', tabKey: 'rrg', path: '/lab/rrg', label: 'Sector Rotation', icon: Compass, keywords: ['rrg'] },
          { id: 'news', tabKey: 'news', path: '/lab/news', label: 'News', icon: Newspaper, keywords: ['market news', 'sentiment'] },
          { id: 'calendar', tabKey: 'calendar', path: '/lab/calendar', label: 'Events & Expiry', icon: CalendarDays, keywords: ['event calendar', 'expiry'] },
        ],
      },
      {
        id: 'options',
        tabKey: 'options',
        path: '/lab/options',
        label: 'Options & Hedging',
        icon: Clock,
        description: 'Options chain, smart money zones, beta hedging, and arbitrage.',
        keywords: ['options', 'smc', 'order blocks', 'hedge', 'arbitrage'],
        children: [
          { id: 'strategy_builder', tabKey: 'strategy_builder', path: '/lab/strategy-builder', label: 'Strategy Builder', icon: Layers, badge: 'Pro', keywords: ['sensibull', 'payoff', 'options strategy', 'straddle', 'iron condor', 'greeks'] },
          { id: 'options', tabKey: 'options', path: '/lab/options', label: 'Options Chain & Flow', icon: TableProperties, keywords: ['options matrix'] },
          { id: 'smc', tabKey: 'smc', path: '/lab/smc', label: 'Smart Money Zones', icon: Crosshair, keywords: ['smc', 'order blocks'] },
          { id: 'hedge', tabKey: 'hedge', path: '/lab/hedge', label: 'Beta Hedging', icon: Shield, keywords: ['beta hedge'] },
          { id: 'arbitrage', tabKey: 'arbitrage', path: '/lab/arbitrage', label: 'Price Arbitrage', icon: ArrowLeftRight, keywords: ['cross-vault arbitrage'] },
        ],
      },
      {
        id: 'algos',
        tabKey: 'algos',
        path: '/lab/algos',
        label: 'Algos & Backtest',
        icon: Cpu,
        description: 'Automated strategies, paper trades, and historical backtests.',
        keywords: ['12 algos', 'blotter', 'paper', 'backtest'],
        children: [
          { id: 'algos', tabKey: 'algos', path: '/lab/algos', label: 'Algo Strategies', icon: Bot, keywords: ['12 algos'] },
          { id: 'blotter', tabKey: 'blotter', path: '/lab/blotter', label: 'Paper Trades', icon: TestTube2, badge: 'Paper', keywords: ['paper blotter'] },
          { id: 'backtest', tabKey: 'backtest', path: '/lab/backtest', label: 'Strategy Backtester', icon: History, keywords: ['backtest'] },
        ],
      },
      {
        id: 'charges',
        tabKey: 'charges',
        path: '/lab/charges',
        label: 'Tools & Compare',
        icon: Wrench,
        description: 'Brokerage fee calculator and side-by-side account comparison.',
        keywords: ['broker charges', 'dual cockpit', 'compare'],
        children: [
          { id: 'charges', tabKey: 'charges', path: '/lab/charges', label: 'Brokerage Calculator', icon: Calculator, keywords: ['charges', 'fees'] },
          { id: 'cockpit', tabKey: 'mode=cockpit', path: '/lab/cockpit', label: 'Compare Accounts', icon: Columns2, keywords: ['dual cockpit'] },
        ],
      },
    ],
  },
  {
    path: '/vaults',
    icon: Wallet,
    label: 'Accounts & Tax',
    shortLabel: 'Accounts',
    defaultTab: 'vaults',
    description: 'Broker connections, risk checks, tax reports, and trading limits.',
    keywords: ['vaults', 'governance', 'risk', 'tax', 'settings'],
    subItems: [
      {
        id: 'vaults',
        tabKey: 'vaults',
        path: '/vaults/vaults',
        label: 'Broker Accounts',
        icon: Users,
        description: 'Connect, sync, and manage your broker accounts.',
        keywords: ['connected vaults', 'zerodha', 'upstox', 'groww', 'angel'],
      },
      {
        id: 'risk',
        tabKey: 'risk',
        path: '/vaults/risk',
        label: 'Risk & Stress Test',
        icon: ShieldAlert,
        description: 'Portfolio risk score, sector limits, and crash stress tests.',
        keywords: ['var', 'stress', 'sectors', 'risk'],
        children: [
          { id: 'risk', tabKey: 'risk', path: '/vaults/risk', label: 'Risk Overview', icon: HeartPulse, keywords: ['attribution'] },
          { id: 'sectors', tabKey: 'sectors', path: '/vaults/sectors', label: 'Sector Limits', icon: BarChartHorizontal, keywords: ['sectors', 'alerts', 'sip'] },
          { id: 'stress', tabKey: 'stress', path: '/vaults/stress', label: 'Stress Test', icon: TrendingDown, keywords: ['crisis stress', 'var'] },
        ],
      },
      {
        id: 'accounting',
        tabKey: 'accounting',
        path: '/vaults/accounting',
        label: 'Tax & Reports',
        icon: Receipt,
        description: 'Tax harvesting, Schedule 112A, AIS reconciliation, and audit.',
        keywords: ['statutory tax', 'accounting', 'ledger', '112a', 'ais', '94b'],
      },
      {
        id: 'guardrails',
        tabKey: 'guardrails',
        path: '/vaults/guardrails',
        label: 'Limits & Settings',
        icon: SlidersHorizontal,
        description: 'Daily loss/order limits and app preferences.',
        keywords: ['execution guardrails', 'armed', 'system configuration'],
        children: [
          { id: 'guardrails', tabKey: 'guardrails', path: '/vaults/guardrails', label: 'Trading Limits', icon: ShieldCheck, keywords: ['guardrails'] },
          { id: 'system', tabKey: 'system', path: '/vaults/system', label: 'App Settings', icon: Sliders, keywords: ['system configuration'] },
          { id: 'diagnostics', tabKey: 'diagnostics', path: '/vaults/diagnostics', label: 'System Diagnostics', icon: Activity, keywords: ['health', 'connectivity', 'diagnostics', 'probes', 'latency'] },
        ],
      },
    ],
  },
];

export const EXTRA_ROUTES: Record<string, { label: string; shortLabel: string }> = {
  '/reports': { label: 'Tax & Reports', shortLabel: 'Tax' },
  '/accounts': { label: 'Broker Accounts', shortLabel: 'Accounts' },
  '/risk': { label: 'Risk & Stress Test', shortLabel: 'Risk' },
  '/ai': { label: 'Live Signals', shortLabel: 'Signals' },
  '/backtest': { label: 'Strategy Backtester', shortLabel: 'Backtest' },
  '/settings': { label: 'Trading Limits', shortLabel: 'Limits' },
};

export interface NavMatch {
  section: NavSectionItem;
  sub?: SubNavItem;
  child?: SubNavItem;
}

/** Matches a pathname against all 3 levels of NAV_SECTIONS. */
export function findNavMatch(pathname: string): NavMatch | null {
  for (const section of NAV_SECTIONS) {
    if (section.subItems) {
      for (const sub of section.subItems) {
        if (sub.children) {
          const child = sub.children.find((c) => c.path === pathname);
          if (child) {
            return { section, sub, child };
          }
        }
        if (sub.path === pathname) {
          return { section, sub };
        }
      }
    }
    if (section.path === pathname || (section.path !== '/' && pathname.startsWith(section.path + '/'))) {
      return { section };
    }
  }
  return null;
}

export function getRouteWayfinding(pathname: string, tabParam?: string | null, taxSectionParam?: string | null) {
  const match = findNavMatch(pathname);
  if (match) {
    const { section, sub, child } = match;
    if (child && sub) {
      return {
        hubLabel: section.label,
        shortLabel: section.shortLabel,
        subLabel: sub.label,
        leafLabel: child.label !== sub.label ? child.label : null,
      };
    }
    if (sub) {
      return {
        hubLabel: section.label,
        shortLabel: section.shortLabel,
        subLabel: sub.label,
        leafLabel: null,
      };
    }
    const activeKey = tabParam || section.defaultTab || null;
    let fallbackSub: SubNavItem | undefined;
    if (taxSectionParam && section.subItems) {
      fallbackSub = section.subItems.find((item) => item.tabKey.includes('tax_section=' + taxSectionParam));
    }
    if (!fallbackSub && activeKey && section.subItems) {
      fallbackSub = section.subItems.find((item) => item.tabKey === activeKey);
    }
    return {
      hubLabel: section.label,
      shortLabel: section.shortLabel,
      subLabel: fallbackSub?.label ?? null,
      leafLabel: null,
    };
  }
  const extra = EXTRA_ROUTES[pathname];
  if (extra) {
    return { hubLabel: extra.label, shortLabel: extra.shortLabel, subLabel: null, leafLabel: null };
  }
  return { hubLabel: 'Vaultra', shortLabel: 'Vaultra', subLabel: null, leafLabel: null };
}
