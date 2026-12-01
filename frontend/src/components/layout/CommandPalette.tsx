import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  ShieldAlert, 
  FileText, 
  Activity, 
  Zap, 
  Globe, 
  User, 
  TrendingUp, 
  X, 
  CornerDownLeft,
  Landmark,
  Receipt,
  CheckCircle2,
  AlertOctagon,
  Palette,
  Layers,
  LineChart,
  ListOrdered,
  ShieldCheck
} from 'lucide-react';
import { useCommandPalette } from '../../context/CommandPaletteContext';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useTheme } from '../../context/ThemeContext';
import { NAV_SECTIONS } from '../../navigation/navRoutes';
import './CommandPalette.css';

interface CommandItem {
  id: string;
  category: 'Navigation' | 'Tactical Actions' | 'Account Vaults' | 'Asset Lookup';
  title: string;
  subtitle?: string;
  badge?: string;
  keywords?: string[];
  icon: any;
  perform: () => void;
}

interface CommandPaletteProps {
  onQuickTrade?: () => void;
}

const HUB_SUBTITLES: Record<string, string> = {
  '/': 'Multi-vault family wealth overview, consolidated trajectory & macro market status',
  '/portfolio': 'Consolidated equity assets, dynamic rebalancing & drift control',
  '/trading': 'Sub-second order dispatch, Hamilton router & institutional beta hedge',
  '/vaults': 'Multi-broker credentials, execution guardrails & risk policies',
  '/lab': 'Quantitative signals, algorithmic execution & backtesting engine',
};

const SUB_ITEM_METADATA: Record<string, { subtitle: string; badge?: string; keywords?: string[] }> = {
  // Portfolio Hub
  'rebalance': {
    subtitle: 'Dynamic multi-asset rebalancing, target drift tracking & zero-tax tranches',
    badge: 'REBALANCE',
    keywords: ['drift', 'weights', 'allocation', 'tranches', 'target', 'portfolio rebalance'],
  },
  'holdings': {
    subtitle: 'Consolidated equity holdings across all vaults with day change, P&L & sector weights',
    badge: 'HOLDINGS',
    keywords: ['stocks', 'equities', 'shares', 'positions', 'unrealized pnl', 'holdings table'],
  },
  'mf': {
    subtitle: 'Mutual fund schemes, AMC holdings, category breakdown & NAV telemetry',
    badge: 'MUTUAL FUNDS',
    keywords: ['mutual funds', 'mf', 'amc', 'schemes', 'nav', 'units'],
  },
  'sips': {
    subtitle: 'Active SIP schedules, frequency, monthly outflow & systematic plans',
    badge: 'ACTIVE SIPS',
    keywords: ['sip', 'sips', 'systematic investment', 'monthly sip', 'schedules'],
  },
  'funds': {
    subtitle: 'Active SIP schedules, portfolio overlap audit, NAV telemetry & AMC holdings',
    badge: 'SMART SIP',
    keywords: ['mutual funds', 'mf', 'sip', 'amc', 'overlap', 'nav', 'etf'],
  },
  'portfolio:risk': {
    subtitle: 'Factor attribution, portfolio beta exposure, Sharpe ratio & stress testing',
    badge: 'RISK',
    keywords: ['factor', 'beta', 'drawdown', 'stress test', 'attribution', 'risk metrics'],
  },
  'portfolio:arbitrage': {
    subtitle: 'Cross-broker price discrepancies, triangular spreads & statutory cost margins',
    badge: 'ARBITRAGE',
    keywords: ['arbitrage', 'inter broker', 'spread', 'statutory', 'margin', 'cross vault'],
  },
  'tax': {
    subtitle: 'Budget FY25/26 STCG/LTCG tax-loss harvesting, loss pairing & replacement baskets',
    badge: 'HARVEST',
    keywords: ['tax', 'stcg', 'ltcg', 'loss harvesting', 'savings', 'capital gains', 'tax loss'],
  },
  'analyzer': {
    subtitle: 'Long-term wealth compounding simulator, CAGR trajectory & dividend reinvestment',
    badge: 'COMPOUNDING',
    keywords: ['analyzer', 'compounding', 'cagr', 'projection', 'trajectory', 'wealth growth'],
  },
  'auctions': {
    subtitle: 'Exchange auction market yield scanner, corporate buyback tender opportunities',
    badge: 'AUCTIONS',
    keywords: ['short delivery', 'auction', 'buyback', 'tender yield', 'settlement', 'exchange auctions'],
  },

  // Trading Hub
  'order_form': {
    subtitle: 'Hamilton pro-rata sliced execution, Smart Order Router (SOR) & best execution',
    badge: 'HAMILTON',
    keywords: ['place order', 'buy', 'sell', 'sor', 'smart order router', 'hamilton', 'order form'],
  },
  'hedge': {
    subtitle: 'Portfolio beta hedging, NIFTY index options delta hedge & futures carry protection',
    badge: 'BETA HEDGE',
    keywords: ['hedge', 'beta', 'delta', 'nifty options', 'futures carry', 'downside protection'],
  },
  'gtt': {
    subtitle: 'Multi-vault GTT order replicator across connected broker accounts with trigger rules',
    badge: 'GTT',
    keywords: ['gtt', 'good till triggered', 'replicator', 'triggers', 'oco', 'limit trigger'],
  },
  'trailing_stop': {
    subtitle: 'Volatility-adjusted trailing stop-loss, ATR ratcheting & profit protection',
    badge: 'TRAILING STOP',
    keywords: ['trailing stop', 'tsl', 'stop loss', 'atr', 'ratchet', 'protect profit'],
  },
  'market_depth': {
    subtitle: 'Multi-broker 5/10/20-level order book ladder, WAFP comparison & liquidity imbalance',
    badge: 'L2 DEPTH',
    keywords: ['l2', 'level 2', 'order book', 'ladder', 'depth', 'wafp', 'bids', 'asks'],
  },
  'audit_log': {
    subtitle: 'Real-time trade fills, unified order book, execution blotter & panic cancel switch',
    badge: 'BLOTTER',
    keywords: ['blotter', 'orders', 'fills', 'tradebook', 'execution', 'audit log', 'trades'],
  },

  // Vaults Hub
  'guardrails': {
    subtitle: 'Capital allocation ceilings, drawdown circuit breakers & emergency panic cancel',
    badge: 'ARMED',
    keywords: ['circuit breaker', 'kill switch', 'limits', 'panic', 'safety', 'guardrails', 'lockout'],
  },
  'vaults:risk': {
    subtitle: 'Value at Risk (VaR), portfolio beta budget, margin utilization & risk sentinel',
    badge: 'RISK',
    keywords: ['var', 'value at risk', 'beta budget', 'margin', 'sentinel', 'risk governance'],
  },
  'vaults:vaults': {
    subtitle: 'Zerodha, Upstox, Angel One & Groww session credentials & TOTP tokens',
    badge: 'VAULTS',
    keywords: ['broker accounts', 'auth', 'keys', 'totp', 'login', 'credentials', 'vaults'],
  },
  'accounting': {
    subtitle: '34 CA audit sieves, Schedule 112A capital gains & Advance Tax compliance ledger',
    badge: 'LEDGER',
    keywords: ['accounting', 'tax ledger', 'ca audit', 'sieves', 'advance tax', 'schedule 112a'],
  },
  'system': {
    subtitle: 'System environment configuration, telemetry feeds, latency monitoring & alerts',
    badge: 'CONFIG',
    keywords: ['system', 'config', 'settings', 'environment', 'latency', 'telemetry'],
  },

  // Quant Lab Hub
  'signals': {
    subtitle: 'AI multi-agent quantitative alpha radar, technical scans & buy/sell signals',
    badge: 'SIGNALS',
    keywords: ['signals', 'alpha', 'quant', 'radar', 'momentum', 'vcp', 'technical scans'],
  },
  'cockpit': {
    subtitle: 'Side-by-side strategy and portfolio performance analytics dual cockpit',
    badge: 'DUAL COCKPIT',
    keywords: ['cockpit', 'dual', 'comparison', 'strategy vs portfolio', 'side by side'],
  },
  'algos': {
    subtitle: '12 deployable algorithmic trading models, automated capital allocation & bots',
    badge: '12 ALGOS',
    keywords: ['algos', 'algorithms', 'bots', 'automated trading', 'allocation engine'],
  },
  'smc': {
    subtitle: 'Institutional order blocks, fair value gaps (FVG) & break of structure (BOS)',
    badge: 'SMC',
    keywords: ['smc', 'smart money', 'order block', 'fvg', 'fair value gap', 'bos'],
  },
  'options': {
    subtitle: 'Real-time open interest (OI) buildup, Max Pain strike & radial option clock',
    badge: 'OPTIONS',
    keywords: ['options', 'oi', 'open interest', 'max pain', 'radial clock', 'iv', 'greeks'],
  },
  'strategy_builder': {
    subtitle: 'Sensibull-grade multi-leg payoff simulator, T+N Greeks, POP, 1SD/2SD bands & margin',
    badge: 'STRATEGY',
    keywords: ['sensibull', 'strategy builder', 'payoff', 'straddle', 'strangle', 'iron condor', 'greeks', 'pop'],
  },
  'backtest': {
    subtitle: '13 institutional quantitative models, Monte Carlo bootstrap & Walk-Forward analysis',
    badge: 'BACKTEST',
    keywords: ['backtest', 'monte carlo', 'walk forward', 'historical', 'simulation', 'testing'],
  },
  'lab:arbitrage': {
    subtitle: 'Cash-futures spread scanner, annualized basis yield & roll arbitrage engine',
    badge: 'BASIS SPREAD',
    keywords: ['cash futures', 'basis', 'spread', 'roll arbitrage', 'futures carry'],
  },
  'blotter': {
    subtitle: 'Simulated paper execution blotter, fill telemetry & real-time MTM dashboard',
    badge: 'PAPER MTM',
    keywords: ['paper blotter', 'paper trading', 'virtual mtms', 'simulated fills'],
  },
  'news': {
    subtitle: 'AI sentiment extraction, Dalal Street breaking news & macroeconomic triggers',
    badge: 'NEWS',
    keywords: ['news', 'sentiment', 'dalal street', 'macro', 'fii dii flow', 'headlines'],
  },
  'vcp': {
    subtitle: 'Minervini Volatility Contraction Pattern (VCP) stage-2 screener & pivots',
    badge: 'VCP',
    keywords: ['vcp', 'minervini', 'volatility contraction', 'stage 2', 'pivot', 'alpha'],
  },
  'stockbee': {
    subtitle: 'Stockbee momentum bursts, episodic pivots & high-volume breakout scanner',
    badge: 'MOMENTUM',
    keywords: ['stockbee', 'momentum bursts', 'episodic pivot', 'breakout', 'gap up'],
  },
  'pairs': {
    subtitle: 'Statistical arbitrage pairs trading, cointegration & z-score reversion',
    badge: 'PAIRS',
    keywords: ['pairs', 'statistical arbitrage', 'cointegration', 'z-score', 'mean reversion'],
  },
  'exhaustion': {
    subtitle: 'Climax volume exhaustion reversal detector & capitulation scanner',
    badge: 'REVERSAL',
    keywords: ['exhaustion', 'climax volume', 'reversal', 'capitulation', 'turnaround'],
  },
  'rrg': {
    subtitle: 'Relative Rotation Graph (RRG™) sector quadrant momentum & benchmark ranking',
    badge: 'RRG',
    keywords: ['rrg', 'relative rotation', 'sector rotation', 'leading', 'lagging', 'quadrant'],
  },
  'charges': {
    subtitle: 'Dalal Street statutory costs, 2026 STT schedules & multi-broker comparison',
    badge: 'CHARGES',
    keywords: ['broker charges', 'stt', 'statutory charges', 'stamp duty', 'brokerage comparison'],
  },
  'calendar': {
    subtitle: 'NSE/BSE corporate event calendar, F&O expiry shifts & trading holidays',
    badge: 'CALENDAR',
    keywords: ['calendar', 'expiry calendar', 'holidays', 'nse calendar', 'earnings'],
  },
};

function resolveSubItemUrl(path: string, tabKey: string): string {
  if (tabKey.includes('?')) {
    return `${path}${tabKey}`;
  } else if (tabKey.includes('&') || tabKey.includes('=')) {
    return `${path}?${tabKey}`;
  } else {
    return `${path}?tab=${encodeURIComponent(tabKey)}`;
  }
}

export function CommandPalette({ onQuickTrade }: CommandPaletteProps) {
  const { isOpen, closePalette } = useCommandPalette();
  const { accounts, setConsolidatedScope, setIndividualScope } = usePortfolioScope();
  const { setTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Focus input automatically on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    // 1. Primary Navigation Hubs (from NAV_SECTIONS)
    for (const section of NAV_SECTIONS) {
      items.push({
        id: `nav-hub-${section.path.replace('/', '') || 'cockpit'}`,
        category: 'Navigation',
        title: section.label,
        subtitle: HUB_SUBTITLES[section.path] || `Primary Hub: ${section.label}`,
        badge: 'HUB',
        keywords: [section.shortLabel.toLowerCase(), section.label.toLowerCase(), 'hub'],
        icon: section.icon,
        perform: () => navigate(section.path),
      });

      // 2. All Sub-Menu Items (L2) and nested views (L3) under this hub
      if (section.subItems) {
        for (const sub of section.subItems) {
          const metaKey = `${section.path.replace('/', '')}:${sub.id}`;
          const meta = SUB_ITEM_METADATA[metaKey] || SUB_ITEM_METADATA[sub.id] || {};
          const SubIcon = sub.icon;
          const targetUrl = sub.path || resolveSubItemUrl(section.path, sub.tabKey);

          items.push({
            id: `nav-sub-${section.path.replace('/', '')}-${sub.id}`,
            category: 'Navigation',
            title: sub.label,
            subtitle: `${section.shortLabel} · ${sub.description || meta.subtitle || sub.label}`,
            badge: meta.badge || sub.badge || section.shortLabel.toUpperCase(),
            keywords: [
              section.shortLabel.toLowerCase(),
              section.label.toLowerCase(),
              sub.label.toLowerCase(),
              sub.id.toLowerCase(),
              ...(sub.keywords || []),
              ...(meta.keywords || []),
            ],
            icon: SubIcon,
            perform: () => navigate(targetUrl),
          });

          if (sub.children) {
            for (const child of sub.children) {
              const ChildIcon = child.icon;
              const childUrl = child.path || resolveSubItemUrl(section.path, child.tabKey);
              if (childUrl === targetUrl && child.label === sub.label) continue;
              items.push({
                id: `nav-leaf-${section.path.replace('/', '')}-${sub.id}-${child.id}`,
                category: 'Navigation',
                title: child.label,
                subtitle: `${section.shortLabel} · ${sub.label}`,
                badge: child.badge || sub.label.toUpperCase(),
                keywords: [
                  section.shortLabel.toLowerCase(),
                  sub.label.toLowerCase(),
                  child.label.toLowerCase(),
                  child.id.toLowerCase(),
                  ...(sub.keywords || []),
                  ...(child.keywords || []),
                ],
                icon: ChildIcon,
                perform: () => navigate(childUrl),
              });

              if (child.children) {
                for (const leaf of child.children) {
                  const LeafIcon = leaf.icon;
                  const leafUrl = leaf.path || resolveSubItemUrl(section.path, leaf.tabKey);
                  if (leafUrl === childUrl && leaf.label === child.label) continue;
                  items.push({
                    id: `nav-l4-${section.path.replace('/', '')}-${sub.id}-${child.id}-${leaf.id}`,
                    category: 'Navigation',
                    title: leaf.label,
                    subtitle: `${section.shortLabel} · ${sub.label} · ${child.label}`,
                    badge: leaf.badge || child.label.toUpperCase(),
                    keywords: [
                      section.shortLabel.toLowerCase(),
                      sub.label.toLowerCase(),
                      child.label.toLowerCase(),
                      leaf.label.toLowerCase(),
                      leaf.id.toLowerCase(),
                      ...(child.keywords || []),
                      ...(leaf.keywords || []),
                    ],
                    icon: LeafIcon,
                    perform: () => navigate(leafUrl),
                  });
                }
              }
            }
          }
        }
      }
    }

    // 3. Standalone & Specialized Routes from EXTRA_ROUTES / Reporting tools
    items.push(
      {
        id: 'nav-extra-reports',
        category: 'Navigation',
        title: 'Statutory Tax & Accounting Suite',
        subtitle: 'Tax Ledger · 34 CA audit sieves, Schedule 112A capital gains & Advance Tax compliance',
        badge: 'TAX SUITE',
        keywords: ['tax', 'reports', 'ca audit', 'sieves', 'compliance', 'accounting', 'ledger', 'pnl'],
        icon: FileText,
        perform: () => navigate('/vaults/accounting'),
      },
      {
        id: 'nav-extra-schedule112a',
        category: 'Navigation',
        title: 'Schedule 112A Capital Gains Exporter',
        subtitle: 'Tax Ledger · SEBI/ITD compliant grandfathering Schedule 112A CSV/Excel exporter',
        badge: '112A EXPORT',
        keywords: ['112a', 'schedule 112a', 'grandfathering', 'capital gains', 'tax export'],
        icon: Receipt,
        perform: () => navigate('/vaults/accounting?tab=schedule112a'),
      },
      {
        id: 'nav-extra-ais',
        category: 'Navigation',
        title: 'AIS / TIS Dividend & Tax Reconciliation',
        subtitle: 'Tax Ledger · Annual Information Statement cross-reconciliation & 26AS verification',
        badge: 'RECONCILE',
        keywords: ['ais', 'tis', '26as', 'reconciliation', 'dividend tax', 'tax verification'],
        icon: CheckCircle2,
        perform: () => navigate('/vaults/accounting?tab=ais_reconciliation'),
      },
      {
        id: 'nav-extra-adv-tax',
        category: 'Navigation',
        title: 'Advance Tax Compliance Estimator',
        subtitle: 'Tax Ledger · Quarterly Advance Tax liability calculator under Section 234B/234C',
        badge: 'ADVANCE TAX',
        keywords: ['advance tax', 'challans', '234b', '234c', 'quarterly tax', 'tax liability'],
        icon: Landmark,
        perform: () => navigate('/vaults/accounting?tab=ledger'),
      },
      {
        id: 'nav-extra-stress',
        category: 'Navigation',
        title: 'Crisis Stress Simulator',
        subtitle: 'Risk · Replay 2008 GFC, 2020 COVID & historical tail shocks against live portfolio',
        badge: 'STRESS TEST',
        keywords: ['stress', 'crisis', '2008', 'covid', 'crash', 'drawdown', 'shock'],
        icon: ShieldAlert,
        perform: () => navigate('/vaults/stress'),
      },
      {
        id: 'nav-extra-sectors',
        category: 'Navigation',
        title: 'Sector Exposure & Trajectory',
        subtitle: 'Risk · Sector concentration limits & long-term wealth growth curves',
        badge: 'SECTORS',
        keywords: ['sectors', 'exposure', 'concentration', 'trajectory'],
        icon: TrendingUp,
        perform: () => navigate('/vaults/sectors'),
      },
      {
        id: 'nav-extra-diagnostics',
        category: 'Navigation',
        title: 'System Diagnostics & API Telemetry',
        subtitle: 'Vaults · Live WebSocket health, broker API latency & backend diagnostics',
        badge: 'DIAGNOSTICS',
        keywords: ['diagnostics', 'health', 'websocket', 'latency', 'telemetry', 'api'],
        icon: Activity,
        perform: () => navigate('/vaults/diagnostics'),
      },
      {
        id: 'nav-extra-pnl-report',
        category: 'Navigation',
        title: 'P&L & Realized Capital Gains Report',
        subtitle: 'Tax Ledger · Consolidated realized P&L, STCG/LTCG breakdown & turnover',
        badge: 'P&L',
        keywords: ['pnl', 'realized', 'capital gains', 'stcg', 'ltcg', 'turnover'],
        icon: FileText,
        perform: () => navigate('/vaults/accounting?tab=pnl'),
      },
      {
        id: 'nav-extra-fo-tax',
        category: 'Navigation',
        title: 'F&O Tax Audit & Section 44AB Turnover',
        subtitle: 'Tax Ledger · Speculative vs non-speculative F&O turnover & tax audit threshold check',
        badge: 'F&O AUDIT',
        keywords: ['fo tax', '44ab', 'turnover', 'audit', 'futures', 'options tax'],
        icon: ShieldCheck,
        perform: () => navigate('/vaults/accounting?tab=schedule112a'),
      }
    );

    // 4. Tactical Actions & Theme Switchers
    items.push(
      {
        id: 'action-theme-dusk',
        category: 'Tactical Actions',
        title: 'Switch Theme: Linear Dusk',
        subtitle: 'Apply dark Linear Geist engineering workspace theme',
        badge: 'THEME',
        keywords: ['theme', 'dark', 'dusk', 'linear', 'appearance'],
        icon: Palette,
        perform: () => setTheme('dusk'),
      },
      {
        id: 'action-theme-zen',
        category: 'Tactical Actions',
        title: 'Switch Theme: Apple HIG (Zen)',
        subtitle: 'Apply OLED pure-black Apple Cupertino Vault theme',
        badge: 'THEME',
        keywords: ['theme', 'zen', 'apple', 'oled', 'black', 'appearance'],
        icon: Palette,
        perform: () => setTheme('zen'),
      },
      {
        id: 'action-theme-light',
        category: 'Tactical Actions',
        title: 'Switch Theme: Stripe Daylight',
        subtitle: 'Apply crisp light editorial workspace theme',
        badge: 'THEME',
        keywords: ['theme', 'light', 'daylight', 'stripe', 'white', 'appearance'],
        icon: Palette,
        perform: () => setTheme('light'),
      },
      {
        id: 'action-strategy-builder',
        category: 'Tactical Actions',
        title: 'Open Derivatives Strategy Builder',
        subtitle: 'Build multi-leg options payoffs, inspect Greeks, POP & live basket margin',
        badge: 'F&O',
        keywords: ['strategy builder', 'sensibull', 'payoff', 'iron condor', 'straddle'],
        icon: Layers,
        perform: () => navigate('/lab/strategy-builder'),
      },
      {
        id: 'action-quicktrade',
        category: 'Tactical Actions',
        title: 'Launch Quick Trade Drawer',
        subtitle: 'Deploy pro-rata sliced basket orders across family vaults (Keyboard: Q)',
        badge: 'ACTION',
        keywords: ['quick trade', 'fast order', 'place trade', 'basket', 'slice'],
        icon: Zap,
        perform: () => {
          if (onQuickTrade) onQuickTrade();
        },
      },
      {
        id: 'action-panic-cancel',
        category: 'Tactical Actions',
        title: 'Emergency Kill Switch / Panic Cancel',
        subtitle: 'Immediately cancel all open orders across connected broker accounts',
        badge: 'PANIC',
        keywords: ['panic', 'kill switch', 'cancel all', 'emergency', 'circuit breaker'],
        icon: AlertOctagon,
        perform: () => navigate('/vaults/guardrails'),
      },
      {
        id: 'action-scope-consolidated',
        category: 'Tactical Actions',
        title: 'Switch Scope: Consolidated Family',
        subtitle: 'Aggregate all linked family vaults in unified multi-broker view',
        badge: 'SCOPE',
        keywords: ['consolidated', 'all accounts', 'family scope', 'switch view'],
        icon: Globe,
        perform: () => setConsolidatedScope(),
      },
      {
        id: 'action-ai-scan',
        category: 'Tactical Actions',
        title: 'Run AI Market Quantitative Scan',
        subtitle: 'Trigger multi-agent quantitative scan across 110+ liquid equities',
        badge: 'AI SCAN',
        keywords: ['ai scan', 'quant scan', 'radar', 'signals', 'multi agent'],
        icon: Activity,
        perform: () => navigate('/lab/signals'),
      },
      {
        id: 'action-universe-backtest',
        category: 'Tactical Actions',
        title: 'Run Universe Backtest Pattern Sweep',
        subtitle: 'Launch background simulation across 13 models and 10 instruments',
        badge: 'QUANT',
        keywords: ['universe', 'pattern sweep', 'backtest simulation', '13 models'],
        icon: Activity,
        perform: () => navigate('/lab/backtest'),
      }
    );

    // 5. Connected Account Vaults (Dynamic)
    for (const acc of accounts) {
      const accId = acc.id || (acc as any).account_id || acc.userId;
      items.push({
        id: `vault-${accId}`,
        category: 'Account Vaults',
        title: `Switch Scope: ${acc.label} (${acc.userId})`,
        subtitle: `Isolate views to ${acc.label}'s portfolio on ${acc.broker || 'Broker'}`,
        badge: `${acc.broker || 'VAULT'}`,
        keywords: [acc.label.toLowerCase(), acc.userId.toLowerCase(), (acc.broker || '').toLowerCase(), 'switch account', 'vault'],
        icon: User,
        perform: () => setIndividualScope(accId),
      });
    }

    // 6. Dynamic Symbol / Asset Actions
    const trimmed = query.trim().toUpperCase();
    if (trimmed.length >= 2) {
      items.unshift(
        {
          id: `symbol-trade-${trimmed}`,
          category: 'Asset Lookup',
          title: `Trade ${trimmed} in Terminal`,
          subtitle: `Open ${trimmed} with live market depth and pro-rata order form`,
          badge: 'TICKER',
          keywords: [trimmed.toLowerCase(), 'trade', 'order form'],
          icon: TrendingUp,
          perform: () => navigate('/trading', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-charts-${trimmed}`,
          category: 'Asset Lookup',
          title: `Open ${trimmed} in Live Charts`,
          subtitle: `Multi-timeframe candlestick chart & technical overlays for ${trimmed}`,
          badge: 'CHARTS',
          keywords: [trimmed.toLowerCase(), 'chart', 'candlestick', 'tradingview'],
          icon: LineChart,
          perform: () => navigate('/trading/charts', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-depth-${trimmed}`,
          category: 'Asset Lookup',
          title: `Inspect ${trimmed} Market Depth (L2)`,
          subtitle: `Live bid/ask order book depth and liquidity imbalance for ${trimmed}`,
          badge: 'DEPTH',
          keywords: [trimmed.toLowerCase(), 'depth', 'l2', 'orderbook'],
          icon: ListOrdered,
          perform: () => navigate('/trading/market_depth', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-ai-${trimmed}`,
          category: 'Asset Lookup',
          title: `Analyze ${trimmed} with AI Engine`,
          subtitle: `Run institutional valuation, regime detection, and news sentiment`,
          badge: 'AI',
          keywords: [trimmed.toLowerCase(), 'analyze', 'signals'],
          icon: Activity,
          perform: () => navigate('/lab/signals', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-backtest-${trimmed}`,
          category: 'Asset Lookup',
          title: `Backtest ${trimmed} Strategies`,
          subtitle: `Benchmark 13 institutional quantitative models on ${trimmed}`,
          badge: 'BACKTEST',
          keywords: [trimmed.toLowerCase(), 'backtest', 'models'],
          icon: Activity,
          perform: () => navigate('/lab/backtest', { state: { symbol: trimmed } }),
        }
      );
    }

    return items;
  }, [accounts, navigate, onQuickTrade, query, setConsolidatedScope, setIndividualScope, setTheme]);

  // Multi-token intelligent filtering matching all typed tokens
  const filteredItems = useMemo(() => {
    if (!query.trim()) return allItems;
    const q = query.toLowerCase().trim();
    const queryTokens = q.split(/\s+/).filter(Boolean);

    return allItems.filter(item => {
      const kw = item.keywords ? item.keywords.join(' ') : '';
      const targetText = `${item.title} ${item.subtitle || ''} ${item.badge || ''} ${item.category} ${kw}`.toLowerCase();
      return queryTokens.every(token => targetText.includes(token));
    });
  }, [allItems, query]);

  // Reset selected index when filtered items change
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredItems.length]);

  // Keyboard navigation inside list
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        filteredItems[selectedIndex].perform();
        closePalette();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  };

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('.command-item.selected') as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div className="command-palette-backdrop" onClick={closePalette} role="dialog" aria-modal="true" aria-label="Command Palette">
      <div role="presentation" className="command-palette-container" onClick={(e) => e.stopPropagation()}>
        {/* Search Input Bar */}
        <div className="command-palette-search">
          <Search size={18} className="command-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="command-search-input"
            placeholder="Type a command, menu, page, vault, or ticker (e.g. Depth, GTT, Tax, RELIANCE)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-autocomplete="list"
          />
          {query ? (
            <button 
              type="button" 
              className="command-clear-btn" 
              onClick={() => { setQuery(''); inputRef.current?.focus(); }}
              aria-label="Clear input"
            >
              <X size={15} />
            </button>
          ) : (
            <span className="command-esc-badge mono">ESC</span>
          )}
        </div>

        {/* Results List */}
        <div className="command-palette-list" ref={listRef} role="listbox">
          {filteredItems.length === 0 ? (
            <div className="command-empty-state">
              <Search size={24} className="command-empty-icon" />
              <div className="command-empty-title">No matching commands found</div>
              <div className="command-empty-desc">
                Try searching for any menu item (e.g. "GTT", "Depth", "Tax", "SMC", "Hedge", "Rebalance"), a vault name, or a stock ticker (e.g. "TCS").
              </div>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;

              return (
                <div
                  key={item.id}
                  className={`command-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    item.perform();
                    closePalette();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="command-item-left">
                    <div className="command-item-icon-wrap">
                      <Icon size={16} />
                    </div>
                    <div className="command-item-text">
                      <div className="command-item-title">{item.title}</div>
                      {item.subtitle && <div className="command-item-subtitle">{item.subtitle}</div>}
                    </div>
                  </div>

                  <div className="command-item-right">
                    {item.badge && <span className="command-item-badge mono">{item.badge}</span>}
                    {isSelected && <CornerDownLeft size={13} className="command-enter-icon" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Navigation Hints */}
        <div className="command-palette-footer">
          <div className="command-footer-hints">
            <span className="command-hint-item">
              <span className="command-key-kbd mono">↑</span>
              <span className="command-key-kbd mono">↓</span>
              <span>to navigate</span>
            </span>
            <span className="command-hint-item">
              <span className="command-key-kbd mono">↵</span>
              <span>to select</span>
            </span>
            <span className="command-hint-item">
              <span className="command-key-kbd mono">esc</span>
              <span>to dismiss</span>
            </span>
          </div>

          <div className="command-footer-badge mono">
            VAULTRA COMMAND
          </div>
        </div>
      </div>
    </div>
  );
}
