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
  Shuffle,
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
  Gem,
  FileSpreadsheet,
  BookOpen,
  Coins,
  CreditCard,
  FileText,
  GitCommit,
  Flame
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
    description: 'Analyze existing holdings to minimize risk, maximize gains, and act on drift or tax savings.',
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
          { id: 'schemes', tabKey: 'schemes', path: '/mf/schemes', label: 'My Funds', icon: FolderKanban, keywords: ['my funds', 'schemes', 'folios', 'cas', 'direct'] },
          { id: 'scheme_profiles', tabKey: 'profiles', path: '/mf/profiles', label: 'Scheme Holdings & Profiles', icon: Briefcase, keywords: ['scheme holdings', 'scheme profiles', 'factsheet', 'constituents', 'ter', 'top holdings'] },
          { id: 'sips', tabKey: 'sips', path: '/mf/sips', label: 'My SIPs', icon: CalendarClock, keywords: ['sip', 'installment', 'schedule'] },
          { id: 'dip_catcher', tabKey: 'dip_catcher', path: '/mf/dip-catcher', label: 'Auto-Rebalance SIPs', icon: Activity, keywords: ['dip catcher', 'auto rebalance', 'peak trim', 'smart sip', 'sip scale'] },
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
        description: 'Check pairwise overlap, cross-asset stocks, sector mix, cap drift, factors, crash stress & diagnostics.',
        keywords: ['overlap', 'duplication', 'sector', 'cap drift', 'factor', 'stress', 'diagnostic'],
        children: [
          { id: 'overlap_matrix', tabKey: 'overlap', path: '/mf/overlap', label: 'Overlap Matrix', icon: GitCompareArrows, keywords: ['pairwise', 'chord', 'network', 'duplication', 'overlap'] },
          { id: 'overlap_stocks', tabKey: 'stocks', path: '/mf/stocks', label: 'Cross-Asset Stocks', icon: Layers, keywords: ['look-through', 'demat', 'shared stocks', 'constituents'] },
          { id: 'alloc_sectors', tabKey: 'allocation', path: '/mf/allocation', label: 'Sector Mix', icon: PieChart, keywords: ['nifty benchmark', 'sectors', 'sector allocation'] },
          { id: 'alloc_mcap', tabKey: 'mcap', path: '/mf/mcap', label: 'Market-Cap Drift', icon: BarChartHorizontal, keywords: ['sebi large mid small', 'cap drift', 'market cap'] },
          { id: 'factor_radar', tabKey: 'factors', path: '/mf/factors', label: 'Factor Radar & Box', icon: Gauge, keywords: ['style box', 'smart beta', 'factor radar', 'hedging'] },
          { id: 'factor_stress', tabKey: 'stress', path: '/mf/stress', label: 'Crisis Stress Simulator', icon: Flame, keywords: ['crash test', 'drawdown', 'black swan', 'stress'] },
          { id: 'factor_obs', tabKey: 'observations', path: '/mf/observations', label: 'Diagnostic Audit', icon: ShieldAlert, keywords: ['ai observations', 'sip drag', 'diagnostic', 'audit'] },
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
        description: 'Portfolio growth trajectory, allocation drift, multi-vault matrix & flows.',
        keywords: ['trajectory', 'projection', 'growth', 'sankey', 'allocation'],
        children: [
          { id: 'an_overview', tabKey: 'overview', path: '/portfolio/analyzer', label: 'Executive Brief', icon: Activity, keywords: ['health dial', 'trajectory', 'cagr'] },
          { id: 'an_allocation', tabKey: 'allocation', path: '/portfolio/analyzer/allocation', label: 'Asset Allocation & Drift', icon: PieChart, keywords: ['donut matrix', 'heat matrix', 'drift'] },
          { id: 'an_vaults', tabKey: 'vaults', path: '/portfolio/analyzer/vaults', label: 'Multi-Vault Matrix', icon: ShieldCheck, keywords: ['accounts distribution', 'risk spread'] },
          { id: 'an_sectors', tabKey: 'sectors', path: '/portfolio/analyzer/sectors', label: 'Sector Exposure', icon: Layers, keywords: ['sector concentration', 'treemap'] },
          { id: 'an_holdings', tabKey: 'holdings', path: '/portfolio/analyzer/holdings', label: 'Top Equity Holdings', icon: TrendingUp, keywords: ['top 8 stocks', 'leaders'] },
          { id: 'an_sankey', tabKey: 'sankey', path: '/portfolio/analyzer/sankey', label: 'Capital Sankey Flow', icon: GitCommit, keywords: ['kinetic capital flow', 'sankey'] },
        ],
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
    defaultTab: 'opportunities',
    description: 'Find high & easy return opportunities across combined screeners, options, 12-algos & backtests.',
    keywords: ['quant lab', 'alpha', 'scanners', 'algos', 'backtest', 'opportunities'],
    subItems: [
      {
        id: 'opportunities',
        tabKey: 'opportunities',
        path: '/lab/opportunities',
        label: 'Opportunity Finder',
        icon: Radar,
        badge: 'Hub',
        description: 'Combines VCP, Stockbee, Market-Lab Swing, Reversals & Pairs to spotlight high & easy returns.',
        keywords: ['opportunities', 'confluence', 'high return', 'easy return', 'combined scanner'],
      },
      {
        id: 'market_intel',
        tabKey: 'signals',
        path: '/lab/signals',
        label: 'Market Intelligence',
        icon: Radar,
        description: 'Live AI signals, sector rotation RRG, curated news, and F&O calendar.',
        keywords: ['signals', 'rrg', 'news', 'calendar', 'expiry'],
        children: [
          { id: 'signals', tabKey: 'signals', path: '/lab/signals', label: 'Live AI Signals', icon: Radio, badge: 'Live', keywords: ['quant signals', 'ai'] },
          { id: 'mood', tabKey: 'mood', path: '/lab/mood', label: 'Market Mood & Pulse', icon: Gauge, badge: 'Live', keywords: ['mood', 'breadth', 'vix', 'sector pulse', 'fii'] },
          { id: 'rrg', tabKey: 'rrg', path: '/lab/rrg', label: 'Sector Rotation (RRG)', icon: Compass, keywords: ['rrg', 'sector rotation'] },
          { id: 'timezone', tabKey: 'timezone', path: '/lab/timezone', label: 'Global Timezones', icon: Compass, badge: 'Macro', keywords: ['timezone', 'us', 'europe', 'asia', 'nasdaq', 'lead lag', 'crude', 'usdinr'] },
          { id: 'news', tabKey: 'news', path: '/lab/news', label: 'Market News', icon: Newspaper, keywords: ['market news', 'sentiment'] },
          { id: 'calendar', tabKey: 'calendar', path: '/lab/calendar', label: 'Events & Expiry', icon: CalendarDays, keywords: ['event calendar', 'expiry'] },
          { id: 'brain', tabKey: 'brain', path: '/lab/brain', label: 'Strategy Second Brain', icon: BookOpen, badge: 'Audit', keywords: ['second brain', 'post mortem', 'survival', 'thesis', 'notes'] },
        ],
      },
      {
        id: 'screeners',
        tabKey: 'multibagger',
        path: '/lab/multibagger',
        label: 'Alpha Screeners',
        icon: ScanSearch,
        description: '80-pt Multibagger finder, VCP breakouts, Stockbee momentum, pairs & reversals.',
        keywords: ['multibagger', 'vcp', 'stockbee', 'pairs', 'exhaustion', 'screener'],
        children: [
          { id: 'multibagger', tabKey: 'multibagger', path: '/lab/multibagger', label: 'Multibagger 80pt', icon: Gem, badge: '80pt', keywords: ['multibagger', 'hidden gems', 'roce', 'peg'] },
          { id: 'vcp', tabKey: 'vcp', path: '/lab/vcp', label: 'Breakout (VCP)', icon: ArrowUpRight, keywords: ['minervini', 'vcp'] },
          { id: 'stockbee', tabKey: 'stockbee', path: '/lab/stockbee', label: 'Momentum (Stockbee)', icon: Zap, keywords: ['stockbee'] },
          { id: 'pairs', tabKey: 'pairs', path: '/lab/pairs', label: 'Statistical Pairs', icon: GitMerge, keywords: ['statistical pairs'] },
          { id: 'exhaustion', tabKey: 'exhaustion', path: '/lab/exhaustion', label: 'Reversals', icon: AlertTriangle, keywords: ['exhaustion reversals'] },
        ],
      },
      {
        id: 'options',
        tabKey: 'strategy_builder',
        path: '/lab/strategy-builder',
        label: 'Options & Hedging',
        icon: Clock,
        description: 'Options strategy builder, chain flow, smart money zones, beta hedging, and arbitrage.',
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
        id: 'algos_portfolio',
        tabKey: 'algos',
        path: '/lab/algos',
        label: '12 Algos Portfolio',
        icon: Bot,
        badge: '12',
        description: 'Unified 12-algo engine, margin sizing, paper blotter, strategies directory & correlation.',
        keywords: ['12 algos', 'allocation', 'blotter', 'paper', 'strategies', 'correlation'],
        children: [
          { id: 'algos', tabKey: 'algos', path: '/lab/algos', label: 'Allocation Engine', icon: Sliders, keywords: ['deploy', 'ai draft', 'guardrails'] },
          { id: 'algo_allocation', tabKey: 'allocation', path: '/lab/algos/allocation', label: 'Margin & Sizing', icon: Layers, keywords: ['margin recycling', 'monthly pnl', 'constituents'] },
          { id: 'blotter', tabKey: 'blotter', path: '/lab/blotter', label: 'Paper Blotter & MTM', icon: TestTube2, badge: 'Paper', keywords: ['paper blotter', 'scheduler'] },
          { id: 'algo_strategies', tabKey: 'strategies', path: '/lab/algos/strategies', label: '12 Strategies Directory', icon: Cpu, badge: '12', keywords: ['ia-1', 'directory', 'strategies'] },
          { id: 'algo_correlation', tabKey: 'correlation', path: '/lab/algos/correlation', label: 'Correlation Matrix', icon: Crosshair, keywords: ['pearson', 'correlation'] },
        ],
      },
      {
        id: 'backtest_tools',
        tabKey: 'backtest',
        path: '/lab/backtest',
        label: 'Backtest & Tools',
        icon: History,
        description: 'Historical backtesting, replay studio, IS/OOS optimizer, brokerage fees & dual cockpit.',
        keywords: ['backtest', 'replay', 'optimizer', 'monte carlo', 'broker charges', 'dual cockpit'],
        children: [
          {
            id: 'backtest_replay',
            tabKey: 'backtest',
            path: '/lab/backtest',
            label: 'Backtest & Replay',
            icon: History,
            keywords: ['equity curve', 'replay', 'csv'],
            children: [
              { id: 'bt_overview', tabKey: 'overview', path: '/lab/backtest', label: 'Equity & Benchmark', icon: TrendingUp, keywords: ['equity curve', 'benchmark', 'excursion', 'mae', 'mfe'] },
              { id: 'bt_replay', tabKey: 'replay', path: '/lab/backtest/replay', label: 'Replay Studio', icon: History, badge: 'Replay', keywords: ['replay studio', 'playback', 'candles', 'csv'] },
              { id: 'bt_monte_carlo', tabKey: 'monte_carlo', path: '/lab/backtest/monte-carlo', label: 'Monte Carlo (1,000)', icon: Shuffle, keywords: ['monte carlo', 'bootstrap', 'drawdown'] },
              { id: 'bt_walk_forward', tabKey: 'walk_forward', path: '/lab/backtest/walk-forward', label: 'Walk-Forward (70/30)', icon: Activity, keywords: ['walk forward', 'wfa', 'oos'] },
              { id: 'bt_robustness', tabKey: 'robustness', path: '/lab/backtest/robustness', label: 'Robustness (8/8)', icon: ShieldCheck, badge: '8-Test', keywords: ['robustness', 'stress', 'noise', 'delay', 'cross symbol'] },
              { id: 'bt_optimize', tabKey: 'optimize', path: '/lab/backtest/optimize', label: 'IS/OOS Optimizer', icon: Target, keywords: ['optimize', 'sharpe heatmap', '2d grid'] },
              { id: 'bt_compare', tabKey: 'compare', path: '/lab/backtest/compare', label: 'Compare Leaderboard', icon: GitCompareArrows, keywords: ['compare', 'leaderboard', 'strategies'] },
              { id: 'bt_trades', tabKey: 'trades', path: '/lab/backtest/trades', label: 'Executed Trades', icon: ClipboardList, keywords: ['trade log', 'fills', 'mae', 'mfe'] },
              { id: 'bt_monthly', tabKey: 'monthly', path: '/lab/backtest/monthly', label: 'Monthly Heatmap', icon: CalendarDays, keywords: ['monthly returns', 'calendar', 'heatmap'] },
            ],
          },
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
        children: [
          { id: 'rep_harvesting', tabKey: 'harvesting', path: '/vaults/accounting', label: 'Tax-Loss Harvesting', icon: ShieldAlert, keywords: ['stcg', 'ltcg', 'harvest'] },
          { id: 'rep_112a', tabKey: 'schedule112a', path: '/vaults/accounting/schedule112a', label: 'Schedule 112A Exporter', icon: FileSpreadsheet, keywords: ['itr', 'grandfathering', 'ltcg'] },
          { id: 'rep_ais', tabKey: 'ais_reconciliation', path: '/vaults/accounting/ais', label: 'AIS & 26AS Invariants', icon: ShieldCheck, keywords: ['ais', '26as', 'diff'] },
          { id: 'rep_pnl', tabKey: 'pnl', path: '/vaults/accounting/pnl', label: 'Realized P&L Report', icon: Receipt, keywords: ['tax p&l', 'fifo'] },
          { id: 'rep_tradebook', tabKey: 'tradebook', path: '/vaults/accounting/tradebook', label: 'Tradebook History', icon: FileText, keywords: ['fills', 'executed'] },
          { id: 'rep_ledger', tabKey: 'ledger', path: '/vaults/accounting/ledger', label: 'Account Ledger', icon: BookOpen, keywords: ['debits', 'credits', 'vouchers'] },
          { id: 'rep_today', tabKey: 'today', path: '/vaults/accounting/today', label: "Today's Trades", icon: Clock, keywords: ['intraday', 'fills'] },
          { id: 'rep_funds', tabKey: 'funds', path: '/vaults/accounting/funds', label: 'Fund & Margin Balance', icon: CreditCard, keywords: ['collateral', 'cash'] },
          { id: 'rep_dividends', tabKey: 'dividends', path: '/vaults/accounting/dividends', label: 'Dividend Income', icon: Coins, keywords: ['dividends', 'tds'] },
        ],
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
  leaf?: SubNavItem;
}

export function hasDescendantPath(item: SubNavItem, pathname: string): boolean {
  if (item.path === pathname) return true;
  return item.children ? item.children.some((c) => hasDescendantPath(c, pathname)) : false;
}

/** Matches a pathname against all 4 levels of NAV_SECTIONS (deepest match first). */
export function findNavMatch(pathname: string): NavMatch | null {
  for (const section of NAV_SECTIONS) {
    if (section.subItems) {
      for (const sub of section.subItems) {
        if (sub.children) {
          for (const child of sub.children) {
            if (child.children) {
              const leaf = child.children.find((l) => l.path === pathname);
              if (leaf) {
                return { section, sub, child, leaf };
              }
            }
            if (child.path === pathname) {
              return { section, sub, child };
            }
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
    const { section, sub, child, leaf } = match;
    if (leaf && child && sub) {
      return {
        hubLabel: section.label,
        shortLabel: section.shortLabel,
        subLabel: child.label,
        leafLabel: leaf.label,
      };
    }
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
