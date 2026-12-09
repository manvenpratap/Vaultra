import { SectionHelpContent } from '../components/common/SectionHelpModal';
import { CORE_AND_PORTFOLIO_GUIDES } from './guides/coreAndPortfolioGuides';
import { TRADING_AND_VAULT_GUIDES } from './guides/tradingAndVaultGuides';
import { QUANT_LAB_GUIDES } from './guides/quantLabGuides';

export const SECTION_HELP_DATA: Record<string, SectionHelpContent> = {
  ...CORE_AND_PORTFOLIO_GUIDES,
  ...TRADING_AND_VAULT_GUIDES,
  ...QUANT_LAB_GUIDES,
};

const EXACT_ROUTE_GUIDE_MAP: Record<string, string> = {
  '/': 'cockpit',
  '/portfolio': 'portfolioIndex',
  '/portfolio/holdings': 'equityHoldings',
  '/portfolio/positions': 'openPositions',
  '/portfolio/rebalance': 'rebalance',
  '/portfolio/analyzer': 'analyzerOverview',
  '/portfolio/analyzer/allocation': 'analyzerAllocation',
  '/portfolio/analyzer/vaults': 'analyzerVaults',
  '/portfolio/analyzer/sectors': 'analyzerSectors',
  '/portfolio/analyzer/holdings': 'analyzerHoldings',
  '/portfolio/analyzer/sankey': 'analyzerSankey',
  '/portfolio/auctions': 'auctions',
  '/mf': 'mfFolioLedger',
  '/mf/schemes': 'mfFolioLedger',
  '/mf/profiles': 'mfSchemes',
  '/mf/overlap': 'mfOverlap',
  '/mf/stocks': 'mfStocks',
  '/mf/allocation': 'mfAllocation',
  '/mf/mcap': 'mfMcap',
  '/mf/factors': 'mfFactors',
  '/mf/stress': 'mfStress',
  '/mf/observations': 'mfObservations',
  '/mf/sips': 'mfSips',
  '/mf/dip-catcher': 'mfDipCatcher',
  '/mf/sweep': 'mfSweep',
  '/mf/swp': 'mfSwp',
  '/trading': 'trading',
  '/trading/terminal': 'trading',
  '/trading/order_form': 'tradingOrderForm',
  '/trading/charts': 'tradingCharts',
  '/trading/trailing_stop': 'tradingTrailingStop',
  '/trading/gtt': 'tradingGtt',
  '/trading/market_depth': 'tradingMarketDepth',
  '/trading/audit_log': 'tradingAuditLog',
  '/vaults': 'vaultsIndex',
  '/vaults/guardrails': 'settingsGuardrails',
  '/vaults/risk': 'riskCenter',
  '/vaults/sectors': 'riskSectors',
  '/vaults/stress': 'riskStress',
  '/vaults/vaults': 'vaults',
  '/vaults/accounting': 'reportsHarvesting',
  '/vaults/accounting/schedule112a': 'reportsSchedule112a',
  '/vaults/accounting/ais': 'reportsAis',
  '/vaults/accounting/pnl': 'reportsPnl',
  '/vaults/accounting/tradebook': 'reportsTradebook',
  '/vaults/accounting/ledger': 'reportsLedger',
  '/vaults/accounting/today': 'reportsToday',
  '/vaults/accounting/funds': 'reportsFunds',
  '/vaults/accounting/dividends': 'reportsDividends',
  '/vaults/system': 'settingsSystem',
  '/vaults/diagnostics': 'settingsDiagnostics',
  '/lab': 'quantLabIndex',
  '/lab/algos': 'labAlgos',
  '/lab/algos/allocation': 'labAlgosAllocation',
  '/lab/algos/strategies': 'labAlgosStrategies',
  '/lab/algos/correlation': 'labAlgosCorrelation',
  '/lab/blotter': 'labBlotter',
  '/lab/smc': 'labSmc',
  '/lab/options': 'labOptions',
  '/lab/strategy-builder': 'labStrategyBuilder',
  '/lab/backtest': 'backtestOverview',
  '/lab/backtest/replay': 'backtestReplay',
  '/lab/backtest/monte-carlo': 'backtestMonteCarlo',
  '/lab/backtest/walk-forward': 'backtestWalkForward',
  '/lab/backtest/robustness': 'backtestRobustness',
  '/lab/backtest/optimize': 'backtestOptimize',
  '/lab/backtest/compare': 'backtestCompare',
  '/lab/backtest/trades': 'backtestTrades',
  '/lab/backtest/monthly': 'backtestMonthly',
  '/lab/signals': 'labSignals',
  '/lab/mood': 'labMood',
  '/lab/multibagger': 'labMultibagger',
  '/lab/opportunities': 'labOpportunities',
  '/lab/news': 'labNews',
  '/lab/timezone': 'labTimezone',
  '/lab/brain': 'labBrain',
  '/lab/arbitrage': 'labArbitrage',
  '/lab/vcp': 'labVcp',
  '/lab/stockbee': 'labStockbee',
  '/lab/pairs': 'labPairs',
  '/lab/exhaustion': 'labExhaustion',
  '/lab/rrg': 'labRrg',
  '/lab/charges': 'labCharges',
  '/lab/calendar': 'labCalendar',
  '/lab/hedge': 'labHedge',
  '/lab/cockpit': 'labCockpit',
};

export function resolveRouteGuideKey(pathname: string, search?: string): string {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');
  const tab = params.get('tab');

  if (cleanPath === '/reports' || cleanPath === '/vaults/accounting') {
    const reportsTabMap: Record<string, string> = {
      pnl: 'reportsPnl',
      tradebook: 'reportsTradebook',
      ledger: 'reportsLedger',
      today: 'reportsToday',
      funds: 'reportsFunds',
      harvesting: 'reportsHarvesting',
      dividends: 'reportsDividends',
      schedule112a: 'reportsSchedule112a',
      ais_reconciliation: 'reportsAis',
    };
    if (tab && reportsTabMap[tab]) return reportsTabMap[tab];
  }

  if (cleanPath === '/portfolio' && tab) {
    const portTabMap: Record<string, string> = {
      holdings: 'equityHoldings',
      positions: 'openPositions',
      mf: 'mfFolioLedger',
      funds: 'mfFolioLedger',
      sips: 'mfSips',
      analyzer: 'analyzerOverview',
      rebalance: 'rebalance',
      auctions: 'auctions',
    };
    if (portTabMap[tab]) return portTabMap[tab];
  }

  if (EXACT_ROUTE_GUIDE_MAP[cleanPath]) {
    return EXACT_ROUTE_GUIDE_MAP[cleanPath];
  }
  if (cleanPath.startsWith('/trading/popout/')) {
    const panel = cleanPath.replace('/trading/popout/', '');
    const panelMap: Record<string, string> = {
      order_form: 'tradingOrderForm',
      charts: 'tradingCharts',
      trailing_stop: 'tradingTrailingStop',
      gtt: 'tradingGtt',
      market_depth: 'tradingMarketDepth',
      audit_log: 'tradingAuditLog',
      ai_brief: 'labSignals',
    };
    return panelMap[panel] || 'trading';
  }
  if (cleanPath.startsWith('/mf')) return 'mfFolioLedger';
  if (cleanPath.startsWith('/portfolio')) return 'portfolio';
  if (cleanPath.startsWith('/trading')) return 'trading';
  if (cleanPath.startsWith('/vaults')) return 'vaults';
  if (cleanPath.startsWith('/lab')) return 'quantLab';
  return 'cockpit';
}
