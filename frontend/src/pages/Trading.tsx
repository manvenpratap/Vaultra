import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, useLocation, useParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { KiteTerminalWorkspace, TerminalPanelId, PANEL_META } from '../components/trading/KiteTerminalWorkspace';
import { useQuickTrade } from '../context/QuickTradeContext';
import { TickerAutocomplete } from '../components/trading/TickerAutocomplete';
import { MarketTicker } from '../components/research/MarketTicker';
import { EmptyState, LoadingState } from '../components/common/StateView';
import { useMarketData } from '../hooks/useMarketData';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { AccountAvatar } from '../components/common/AccountAvatar';
import { HoldToConfirmButton } from '../components/common/HoldToConfirmButton';
import { onButtonKeyDown } from '../utils/a11y';
import type { PreFlightInstruction } from '../components/common/OrderPreFlightModal';
import { useTablePagination } from '../hooks/useTablePagination';
import { TablePagination } from '../components/common/TablePagination';
import { fetchInstrumentAnalytics, fetchHoldings, fetchWatchlists, cancelAllOrders, triggerUpstoxPanicKill, fetchPositions, fetchAllOrders, cancelOrder, modifyOrder, fetchPaperPositions } from '../utils/api';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { usePortfolioScope, filterByExecutionFilter, isPaperRecord } from '../context/PortfolioScopeContext';
import { SectionHelpButton } from '../components/common/SectionHelpModal';
import type { MobileExecSheetTab } from '../components/trading/MobileExecutionBottomSheet';

const OrderForm = lazy(() =>
  import('../components/trading/OrderForm').then(m => ({ default: m.OrderForm })),
);
const TrailingStopPanel = lazy(() =>
  import('../components/trading/TrailingStopPanel').then(m => ({ default: m.TrailingStopPanel })),
);
const WatchlistManager = lazy(() =>
  import('../components/trading/WatchlistManager').then(m => ({ default: m.WatchlistManager })),
);
const MultiChartGrid = lazy(() =>
  import('../components/trading/MultiChartGrid').then(m => ({ default: m.MultiChartGrid })),
);
const MarketDepthMatrix = lazy(() =>
  import('../components/trading/MarketDepthMatrix').then(m => ({ default: m.MarketDepthMatrix })),
);
const TerminalAiBriefPanel = lazy(() =>
  import('../components/trading/TerminalAiBriefPanel').then(m => ({ default: m.TerminalAiBriefPanel })),
);
const GTTManager = lazy(() =>
  import('../components/trading/GTTManager').then(m => ({ default: m.GTTManager })),
);
const MobileExecutionBottomSheet = lazy(() =>
  import('../components/trading/MobileExecutionBottomSheet').then(m => ({ default: m.MobileExecutionBottomSheet })),
);
const OrderPreFlightModal = lazy(() =>
  import('../components/common/OrderPreFlightModal').then(m => ({ default: m.OrderPreFlightModal })),
);
import { playKillSwitchSound, playRiskAlertSound } from '../utils/soundService';
import { ShimmerPrice } from '../components/common/ShimmerPrice';
import {
  CheckCircle2, ShieldCheck, Target, Zap, Activity, BarChart2,
  LayoutGrid, Eye, EyeOff, Maximize2, SplitSquareVertical,
  TrendingUp, TrendingDown, AlertOctagon, AlertTriangle, X,
  Layers, BookOpen, Briefcase, Clock,
  Edit3, Search, RefreshCw, Shield,
  ArrowUpDown
} from 'lucide-react';
import './TradingTerminal.css';

interface ExecutionRecord {
  id: string;
  time: string;
  symbol: string;
  txType: 'BUY' | 'SELL';
  qty: number;
  price: number;
  triggerPrice?: number;
  avgPrice?: number;
  filledQty?: number;
  orderType: string;
  product: string;
  estValue: number;
  accountsCount: number;
  status: string;
  message: string;
  broker?: string;
  accountId?: string;
  exchangeOrderId?: string;
  is_paper?: boolean;
  isToday?: boolean;
  dateLabel?: string;
}

const isLocalToday = (rawTs?: string): { isToday: boolean; dateLabel?: string } => {
  if (!rawTs) return { isToday: true };
  const parsed = new Date(rawTs);
  if (Number.isNaN(parsed.getTime())) return { isToday: true };
  const now = new Date();
  const sameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();
  return {
    isToday: sameDay,
    dateLabel: sameDay ? undefined : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  };
};

type WorkspaceMode = 'standard' | 'chart_pro' | 'split_exec' | 'surveillance';
type DockTab = 'terminal' | 'popout' | 'order_form' | 'charts' | 'trailing_stop' | 'gtt' | 'market_depth' | 'audit_log';

const DEFAULT_BENCHMARKS = [
  'NIFTY50', 'NIFTY 50', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX',
  'NIFTY IT', 'NIFTY AUTO', 'NIFTY PHARMA', 'NIFTY FMCG', 'NIFTY METAL'
];

export interface TradingProps {
  section?: DockTab;
}

export function Trading({ section }: TradingProps = {}) {
  const [tradeSymbol, setTradeSymbol] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const sym = sp.get('symbol');
      if (sym) return sym.toUpperCase();
    }
    return 'RELIANCE';
  });
  const [availableSymbols, setAvailableSymbols] = useState<string[]>([
    ...DEFAULT_BENCHMARKS
  ]);
  const [holdingSymbols, setHoldingSymbols] = useState<string[]>([]);
  const [tickerSymbols, setTickerSymbols] = useState<string[]>([
    'NIFTY50', 'NIFTY 50', 'BANKNIFTY'
  ]);
  const { quotes } = useMarketData(tickerSymbols);
  const { openQuickTrade } = useQuickTrade();
  const [ohlcHistory, setOhlcHistory] = useState<any[]>([]);

  const handleSelectTradeSymbol = (sym: string, broadcast = true) => {
    const cleanSym = sym.trim().toUpperCase();
    if (!cleanSym) return;
    setTradeSymbol(cleanSym);
    setAvailableSymbols(prev => prev.includes(cleanSym) ? prev : [cleanSym, ...prev]);
    setTickerSymbols(prev => prev.includes(cleanSym) ? prev : [cleanSym, ...prev]);
    if (broadcast && typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('multitrader_terminal_sync');
      ch.postMessage({ type: 'SYMBOL_CHANGE', symbol: cleanSym });
      ch.close();
    }
  };

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('multitrader_terminal_sync');
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'SYMBOL_CHANGE' && typeof ev.data.symbol === 'string') {
        handleSelectTradeSymbol(ev.data.symbol, false);
      }
    };
    return () => ch.close();
  }, []);

  const { panelId: popoutPanelParam } = useParams<{ panelId?: string }>();

  const handlePopoutPanel = (panelId: TerminalPanelId) => {
    const url = `/trading/popout/${panelId}?symbol=${encodeURIComponent(tradeSymbol)}`;
    window.open(url, `multitrader_popout_${panelId}`, 'width=1040,height=720,resizable=yes,scrollbars=yes');
  };

  // Workspace Modes: 'standard' | 'chart_pro' | 'split_exec' | 'surveillance'
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => {
    return (localStorage.getItem('vaultra_workspace_mode') as WorkspaceMode) || 'standard';
  });

  // Mobile Ergonomic Viewport Segment
  type MobileTerminalTab = 'chart' | 'order' | 'watchlist';
  const [mobileTab, setMobileTab] = useState<MobileTerminalTab>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tab = sp.get('tab');
      if (tab && ['order_form', 'trailing_stop', 'gtt', 'hedge', 'market_depth', 'audit_log'].includes(tab)) {
        return 'order';
      }
    }
    return 'chart';
  });

  // Mobile Bottom Sheet Execution Dock State
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<MobileExecSheetTab>('order');

  // Collapsible Surveillance Sidebar
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    return localStorage.getItem('vaultra_show_sidebar') !== 'false';
  });

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as DockTab | null;
  const urlSymbol = searchParams.get('symbol');
  const rawSide = (searchParams.get('side') || '').toUpperCase();
  const urlSide: 'BUY' | 'SELL' | undefined = rawSide === 'BUY' || rawSide === 'SELL' ? rawSide : undefined;
  const urlTriggerPrice = searchParams.get('trigger_price') ? parseFloat(searchParams.get('trigger_price')!) : undefined;
  const urlStopLoss = searchParams.get('stop_loss') ? parseFloat(searchParams.get('stop_loss')!) : undefined;
  const urlTarget1 = searchParams.get('target_1') ? parseFloat(searchParams.get('target_1')!) : undefined;
  const urlPattern = searchParams.get('pattern') || undefined;
  const urlSetupMeta = urlPattern ? {
    target2: searchParams.get('target_2') ? parseFloat(searchParams.get('target_2')!) : undefined,
    score: searchParams.get('score') ? parseFloat(searchParams.get('score')!) : undefined,
    rr: searchParams.get('rr') ? parseFloat(searchParams.get('rr')!) : undefined,
    atrExt: searchParams.get('atr_ext') ? parseFloat(searchParams.get('atr_ext')!) : undefined,
    volSurge: searchParams.get('vol_surge') ? parseFloat(searchParams.get('vol_surge')!) : undefined,
    wick: searchParams.get('wick') ? parseFloat(searchParams.get('wick')!) : undefined,
    directive: searchParams.get('directive') || undefined,
    fno: searchParams.get('fno') === '1'
  } : undefined;

  // Dock Active Tab
  const [activeDockTab, setActiveDockTab] = useState<DockTab>(() => {
    const pathTab = location.pathname.replace('/trading/', '') as DockTab;
    if (['order_form', 'trailing_stop', 'gtt', 'market_depth', 'audit_log'].includes(pathTab)) {
      return pathTab;
    }
    if (urlTab && ['order_form', 'trailing_stop', 'gtt', 'market_depth'].includes(urlTab)) {
      return urlTab;
    }
    return 'order_form';
  });

  useEffect(() => {
    if (section === 'audit_log') {
      setActiveLowerTab('audit_log');
      return;
    }
    if (section) return;
    const pathTab = location.pathname.replace('/trading/', '') as DockTab;
    const effectiveTab = (['order_form', 'trailing_stop', 'gtt', 'market_depth', 'audit_log'].includes(pathTab) ? pathTab : urlTab);

    if (effectiveTab === 'audit_log' || (effectiveTab as any) === 'orders') {
      setActiveLowerTab('audit_log');
      setMobileTab('order');
      const timer = setTimeout(() => {
        const el = document.getElementById('terminal-positions-and-orders');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => clearTimeout(timer);
    } else if ((effectiveTab as any) === 'positions' || (effectiveTab as any) === 'holdings') {
      setActiveLowerTab((effectiveTab as any) === 'holdings' ? 'holdings' : 'positions');
      setMobileTab('order');
      const timer = setTimeout(() => {
        const el = document.getElementById('terminal-positions-and-orders');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => clearTimeout(timer);
    } else if (effectiveTab && ['order_form', 'trailing_stop', 'gtt', 'market_depth'].includes(effectiveTab)) {
      setActiveDockTab(effectiveTab);
      setMobileTab('order');
      const timer = setTimeout(() => {
        const el = document.querySelector('.terminal-pane-order');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [urlTab, location.pathname]);

  useEffect(() => {
    if (urlSymbol) {
      setTradeSymbol(urlSymbol.toUpperCase());
    }
  }, [urlSymbol]);

  const handleDockTabChange = (t: DockTab) => {
    setActiveDockTab(t);
    navigate(`/trading/${t}${location.search}`, { replace: true });
  };
  const [executionLogs, setExecutionLogs] = useState<ExecutionRecord[]>([]);
  const [showPanicModal, setShowPanicModal] = useState(false);
  const [flushPositions, setFlushPositions] = useState(false);
  const [isCancellingAll, setIsCancellingAll] = useState(false);
  const [panicToast, setPanicToast] = useState<{ msg: string; type: 'success' | 'error' | 'warning' } | null>(null);

  // Unified Order Book Sub-Views & Filters
  type OrderBookSubView = 'all' | 'open' | 'executed' | 'failed' | 'history';
  const [orderBookSubView, setOrderBookSubView] = useState<OrderBookSubView>('all');
  const [orderBookSearch, setOrderBookSearch] = useState<string>('');
  const [orderBookAccountFilter, setOrderBookAccountFilter] = useState<string>('ALL');
  const [isModifyingOrder, setIsModifyingOrder] = useState<ExecutionRecord | null>(null);
  const [modifyQty, setModifyQty] = useState<number>(0);
  const [modifyPrice, setModifyPrice] = useState<number>(0);
  const [modifyTriggerPrice, setModifyTriggerPrice] = useState<number>(0);
  const [isSubmittingModify, setIsSubmittingModify] = useState<boolean>(false);
  const [preFlightInstruction, setPreFlightInstruction] = useState<PreFlightInstruction | null>(null);
  const [isSubmittingPreFlight, setIsSubmittingPreFlight] = useState<boolean>(false);
  const [isRefreshingOrders, setIsRefreshingOrders] = useState<boolean>(true);
  const [isRefreshingPositions, setIsRefreshingPositions] = useState<boolean>(true);

  const { accounts: accountsList, tradeExecutionFilter, setTradeExecutionFilter } = usePortfolioScope();

  // Real-Time Positions & Lower Console State
  type LowerConsoleTab = 'positions' | 'holdings' | 'audit_log';
  const [activeLowerTab, setActiveLowerTab] = useState<LowerConsoleTab>(
    section === 'audit_log' ? 'audit_log' : 'positions'
  );
  const [positions, setPositions] = useState<any[]>([]);
  const [paperPositions, setPaperPositions] = useState<any[]>([]);
  const [holdingsList, setHoldingsList] = useState<any[]>([]);

  // Strict mutual exclusivity: Real vs Paper trades
  const activePositions = useMemo(() => {
    if (tradeExecutionFilter === 'PAPER') {
      return paperPositions;
    }
    return filterByExecutionFilter(positions, 'REAL');
  }, [tradeExecutionFilter, paperPositions, positions]);

  const activeHoldings = useMemo(() => {
    if (tradeExecutionFilter === 'PAPER') {
      return [];
    }
    return holdingsList;
  }, [tradeExecutionFilter, holdingsList]);

  const activeExecutionLogs = useMemo(() => {
    return filterByExecutionFilter(executionLogs, tradeExecutionFilter);
  }, [tradeExecutionFilter, executionLogs]);

  const todayExecutionLogs = useMemo(() => {
    return activeExecutionLogs.filter(o => o.isToday !== false);
  }, [activeExecutionLogs]);

  const historicalOrdersList = useMemo(() => {
    return activeExecutionLogs.filter(o => o.isToday === false);
  }, [activeExecutionLogs]);

  // ── Derived Order Book Views & Metrics ──
  const openOrdersList = useMemo(() => {
    return todayExecutionLogs.filter(o => ['OPEN', 'TRIGGER PENDING', 'PENDING', 'SUBMITTED'].includes((o.status || '').toUpperCase()));
  }, [todayExecutionLogs]);

  const executedOrdersList = useMemo(() => {
    return todayExecutionLogs.filter(o => ['COMPLETE', 'COMPLETED', 'FILLED'].includes((o.status || '').toUpperCase()));
  }, [todayExecutionLogs]);

  const failedOrdersList = useMemo(() => {
    return todayExecutionLogs.filter(o => ['CANCELLED', 'CANCELED', 'REJECTED'].includes((o.status || '').toUpperCase()));
  }, [todayExecutionLogs]);

  const displayedOrders = useMemo(() => {
    let list = todayExecutionLogs;
    if (orderBookSubView === 'open') list = openOrdersList;
    else if (orderBookSubView === 'executed') list = executedOrdersList;
    else if (orderBookSubView === 'failed') list = failedOrdersList;
    else if (orderBookSubView === 'history') list = historicalOrdersList;

    if (orderBookAccountFilter !== 'ALL') {
      list = list.filter(o => (o.accountId || '') === orderBookAccountFilter);
    }
    if (orderBookSearch.trim()) {
      const q = orderBookSearch.toLowerCase();
      list = list.filter(o =>
        (o.symbol || '').toLowerCase().includes(q) ||
        (o.id || '').toLowerCase().includes(q) ||
        ((o.message || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [todayExecutionLogs, orderBookSubView, orderBookAccountFilter, orderBookSearch, openOrdersList, executedOrdersList, failedOrdersList, historicalOrdersList]);

  // ── Blotter & Positions Sorting ──
  const [orderSortCol, setOrderSortCol] = useState<'time' | 'id' | 'symbol' | 'side' | 'qty' | 'price' | 'value' | 'status' | 'account'>('time');
  const [orderSortAsc, setOrderSortAsc] = useState<boolean>(false);

  const handleOrderSort = (col: typeof orderSortCol) => {
    if (orderSortCol === col) setOrderSortAsc(prev => !prev);
    else {
      setOrderSortCol(col);
      setOrderSortAsc(col === 'symbol' || col === 'id' || col === 'account');
    }
  };

  const [posSortCol, setPosSortCol] = useState<'symbol' | 'qty' | 'price' | 'pnl'>('pnl');
  const [posSortAsc, setPosSortAsc] = useState<boolean>(false);

  const handlePosSort = (col: typeof posSortCol) => {
    if (posSortCol === col) setPosSortAsc(prev => !prev);
    else {
      setPosSortCol(col);
      setPosSortAsc(col === 'symbol');
    }
  };

  const sortedOrders = useMemo(() => {
    return [...displayedOrders].sort((a, b) => {
      let valA: any = 0;
      let valB: any = 0;
      switch (orderSortCol) {
        case 'time':
          valA = a.time || '';
          valB = b.time || '';
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'id':
          valA = a.id || '';
          valB = b.id || '';
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'symbol':
          valA = (a.symbol || '').toLowerCase();
          valB = (b.symbol || '').toLowerCase();
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'side':
          valA = a.txType || '';
          valB = b.txType || '';
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'status':
          valA = a.status || '';
          valB = b.status || '';
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'account':
          valA = (a.accountId || '').toLowerCase();
          valB = (b.accountId || '').toLowerCase();
          return orderSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'qty':
          valA = Number(a.qty || 0);
          valB = Number(b.qty || 0);
          break;
        case 'price':
          valA = Number(a.avgPrice || a.price || 0);
          valB = Number(b.avgPrice || b.price || 0);
          break;
        case 'value':
        default:
          valA = Number(a.qty || 0) * Number(a.avgPrice || a.price || 0);
          valB = Number(b.qty || 0) * Number(b.avgPrice || b.price || 0);
          break;
      }
      return orderSortAsc ? valA - valB : valB - valA;
    });
  }, [displayedOrders, orderSortCol, orderSortAsc]);

  const sortedPositions = useMemo(() => {
    return [...activePositions].sort((a, b) => {
      let valA: any = 0;
      let valB: any = 0;
      switch (posSortCol) {
        case 'symbol':
          valA = (a.symbol || '').toLowerCase();
          valB = (b.symbol || '').toLowerCase();
          return posSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'qty':
          valA = Number(a.qty || a.total_qty || 0);
          valB = Number(b.qty || b.total_qty || 0);
          break;
        case 'price':
          valA = Number(a.currentPrice || a.current_price || 0);
          valB = Number(b.currentPrice || b.current_price || 0);
          break;
        case 'pnl':
        default:
          valA = Number(a.pnl || a.total_pnl || 0);
          valB = Number(b.pnl || b.total_pnl || 0);
          break;
      }
      return posSortAsc ? valA - valB : valB - valA;
    });
  }, [activePositions, posSortCol, posSortAsc]);

  // Pagination for order blotter & open positions
  const orderPagination = useTablePagination(sortedOrders, 10);
  const paginatedOrders = orderPagination.paginatedItems;

  const positionsPagination = useTablePagination(sortedPositions, 10);
  const paginatedPositions = positionsPagination.paginatedItems;

  const holdingsPagination = useTablePagination(activeHoldings, 10);
  const paginatedHoldings = holdingsPagination.paginatedItems;

  // Executed summary metrics
  const executedMetrics = useMemo(() => {
    const totalFilledVal = executedOrdersList.reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const buyVal = executedOrdersList.filter(o => o.txType === 'BUY').reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const sellVal = executedOrdersList.filter(o => o.txType === 'SELL').reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const totalShares = executedOrdersList.reduce((sum, o) => sum + o.qty, 0);
    return { totalFilledVal, buyVal, sellVal, totalShares, count: executedOrdersList.length };
  }, [executedOrdersList]);

  const loadPositionsData = async () => {
    setIsRefreshingOrders(true);
    setIsRefreshingPositions(true);
    try {
      const [posData, hData, ordData, paperData] = await Promise.all([
        fetchPositions(),
        fetchHoldings(),
        fetchAllOrders(),
        fetchPaperPositions().catch(() => ({ positions: [], net_mtm: 0, total_invested: 0 }))
      ]);
      if (Array.isArray(posData)) {
        setPositions(posData);
      }
      if (Array.isArray(hData)) {
        setHoldingsList(hData);
      }
      if (paperData && Array.isArray(paperData.positions)) {
        const formattedPaper = paperData.positions.map((p: any) => ({
          symbol: p.symbol || p.contract_symbol,
          qty: p.qty || 0,
          total_qty: p.qty || 0,
          avgPrice: p.entry_price || 0,
          avg_price: p.entry_price || 0,
          currentPrice: p.current_price || 0,
          current_price: p.current_price || 0,
          pnl: p.pnl || 0,
          total_pnl: p.pnl || 0,
          product: 'MIS [PAPER]',
          broker: p.broker || 'PAPER',
          accountId: p.account_id || 'PAPER_SIM',
          account_id: p.account_id || 'PAPER_SIM',
          is_paper: true,
          direction: p.direction || 'Bullish',
          strategy_name: p.strategy_name || ''
        }));
        setPaperPositions(formattedPaper);
      }
      if (Array.isArray(ordData)) {
        const mapped: ExecutionRecord[] = ordData.map((o: any) => {
          const qty = Number(o.quantity || o.qty || 0);
          const price = Number(o.price || 0);
          const avgPrice = Number(o.average_price || o.averagePrice || o.avg_price || 0);
          const rawStatus = String(o.status || 'COMPLETE').toUpperCase();
          const st = (rawStatus === 'CANCELLED' || rawStatus === 'CANCELED')
            ? 'CANCELLED'
            : ((rawStatus === 'TRIGGER PENDING' || rawStatus === 'TRIGGER_PENDING') ? 'TRIGGER PENDING' : rawStatus);
          const filled = Number(o.filled_quantity || o.filled_qty || (st === 'COMPLETE' ? qty : 0));
          const orderIdStr = String(o.order_id || o.orderId || '');
          const isPaper = isPaperRecord(o);
          const rawTs = o.timestamp || o.order_timestamp;
          const { isToday, dateLabel } = isLocalToday(rawTs);
          return {
            id: orderIdStr || `ORD-${Date.now().toString().slice(-6)}`,
            time: o.timestamp ? new Date(o.timestamp).toLocaleTimeString('en-US', { hour12: false }) : (o.order_timestamp || new Date().toLocaleTimeString('en-US', { hour12: false })),
            isToday,
            dateLabel,
            symbol: (o.symbol || o.tradingsymbol || '').toUpperCase(),
            txType: (o.transaction_type || o.transactionType || o.tx_type || 'BUY').toUpperCase() as 'BUY' | 'SELL',
            qty,
            price,
            triggerPrice: Number(o.trigger_price || o.triggerPrice || 0),
            avgPrice,
            filledQty: filled,
            orderType: o.order_type || o.orderType || 'LIMIT',
            product: o.product || 'CNC',
            estValue: qty * (avgPrice || price || 0),
            accountsCount: 1,
            status: st,
            message: o.status_message || o.statusMessage || (st === 'COMPLETE' ? (isPaper ? 'Simulated algorithmic fill' : 'Executed on exchange') : ''),
            broker: (o.broker || (isPaper ? 'PAPER' : 'ZERODHA')).toUpperCase(),
            accountId: o.account_id || o.accountId || (isPaper ? 'PAPER_SIM' : (accountsList[0]?.id || 'DEFAULT')),
            exchangeOrderId: o.exchange_order_id || '',
            is_paper: isPaper
          };
        });

        setExecutionLogs(prev => {
          const mappedIds = new Set(mapped.map(m => m.id));
          const sessionPending = prev.filter(p => !mappedIds.has(p.id) && (p.id.startsWith('LOCAL-') || p.id.startsWith('PANIC-')));
          return [...sessionPending, ...mapped];
        });
      }
    } catch (err) {
      console.warn('[Trading] Failed to load positions/audit data:', err);
    } finally {
      setIsRefreshingOrders(false);
      setIsRefreshingPositions(false);
    }
  };

  const handleCancelSingleOrder = async (orderId: string, accountId: string, symbol: string) => {
    try {
      await cancelOrder(orderId, accountId);
      setPanicToast({
        msg: `Cancelled order ${orderId} for ${symbol} on ${accountId}.`,
        type: 'success'
      });
      setExecutionLogs(prev => prev.map(o => o.id === orderId ? { ...o, status: 'CANCELLED', message: 'Order cancelled by user' } : o));
      loadPositionsData();
    } catch (err: any) {
      playRiskAlertSound();
      setPanicToast({
        msg: `Failed to cancel order ${orderId}: ${err?.message || err}`,
        type: 'warning'
      });
    }
  };

  const handlePromptCancelSingleOrder = (ord: ExecutionRecord) => {
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';
    if (isAutoApprove) {
      handleCancelSingleOrder(ord.id, ord.accountId || accountsList[0]?.id || '', ord.symbol);
    } else {
      const estVal = ord.estValue || (ord.qty * (ord.price || ord.avgPrice || 0));
      setPreFlightInstruction({
        type: 'CANCEL',
        symbol: ord.symbol,
        exchange: 'NSE',
        side: ord.txType,
        orderType: ord.orderType,
        product: ord.product,
        quantity: ord.qty,
        price: ord.price || ord.avgPrice,
        estTotalValue: estVal,
        orderId: ord.id,
        exchangeOrderId: ord.exchangeOrderId,
        accountId: ord.accountId || accountsList[0]?.id || '',
        broker: ord.broker
      });
    }
  };

  const handleOpenModifyModal = (ord: ExecutionRecord) => {
    setIsModifyingOrder(ord);
    setModifyQty(ord.qty);
    setModifyPrice(ord.price || ord.avgPrice || 0);
    setModifyTriggerPrice(ord.triggerPrice || 0);
  };

  const executeModification = async () => {
    if (!isModifyingOrder) return;
    setIsSubmittingModify(true);
    setIsSubmittingPreFlight(true);
    try {
      await modifyOrder(isModifyingOrder.id, isModifyingOrder.accountId || accountsList[0]?.id || '', {
        quantity: modifyQty,
        price: modifyPrice,
        trigger_price: modifyTriggerPrice > 0 ? modifyTriggerPrice : undefined
      });
      setPanicToast({
        msg: `Order ${isModifyingOrder.id} successfully updated (Qty: ${modifyQty}, Price: ₹${modifyPrice}).`,
        type: 'success'
      });
      setExecutionLogs(prev => prev.map(o => o.id === isModifyingOrder.id ? {
        ...o,
        qty: modifyQty,
        price: modifyPrice,
        triggerPrice: modifyTriggerPrice,
        message: 'Modified by user'
      } : o));
      setIsModifyingOrder(null);
      setPreFlightInstruction(null);
      loadPositionsData();
    } catch (err: any) {
      playRiskAlertSound();
      setPanicToast({
        msg: `Order modification failed: ${err?.message || err}`,
        type: 'warning'
      });
    } finally {
      setIsSubmittingModify(false);
      setIsSubmittingPreFlight(false);
    }
  };

  const handleConfirmModify = async () => {
    if (!isModifyingOrder) return;
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';
    if (isAutoApprove) {
      executeModification();
    } else {
      setPreFlightInstruction({
        type: 'MODIFY',
        symbol: isModifyingOrder.symbol,
        exchange: 'NSE',
        side: isModifyingOrder.txType,
        orderType: isModifyingOrder.orderType,
        product: isModifyingOrder.product,
        quantity: modifyQty,
        price: modifyPrice,
        triggerPrice: modifyTriggerPrice > 0 ? modifyTriggerPrice : undefined,
        estTotalValue: modifyQty * modifyPrice,
        orderId: isModifyingOrder.id,
        exchangeOrderId: isModifyingOrder.exchangeOrderId,
        accountId: isModifyingOrder.accountId || accountsList[0]?.id || '',
        broker: isModifyingOrder.broker,
        originalOrder: {
          orderId: isModifyingOrder.id,
          accountId: isModifyingOrder.accountId,
          broker: isModifyingOrder.broker,
          qty: isModifyingOrder.qty,
          price: isModifyingOrder.price || isModifyingOrder.avgPrice || 0,
          triggerPrice: isModifyingOrder.triggerPrice,
          orderType: isModifyingOrder.orderType,
          product: isModifyingOrder.product
        }
      });
    }
  };

  const handleRefreshOrders = async () => {
    setIsRefreshingOrders(true);
    await loadPositionsData();
    setTimeout(() => setIsRefreshingOrders(false), 500);
  };

  const handleRefreshPositions = async () => {
    setIsRefreshingPositions(true);
    await loadPositionsData();
    setTimeout(() => setIsRefreshingPositions(false), 500);
  };

  const handlePromptCancelAll = () => {
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';
    if (isAutoApprove) {
      setShowPanicModal(true);
    } else {
      const openOrders = executionLogs.filter(o => o.status === 'OPEN' || o.status === 'TRIGGER_PENDING');
      const totalExposure = openOrders.reduce((sum, o) => sum + (o.estValue || (o.qty * (o.price || o.avgPrice || 0))), 0);
      setPreFlightInstruction({
        type: 'CANCEL_ALL',
        symbol: 'ALL OPEN ORDERS',
        exchange: 'NSE',
        side: 'SELL',
        orderType: 'CANCEL_ALL',
        product: 'EMERGENCY_KILL_SWITCH',
        quantity: openOrders.reduce((sum, o) => sum + o.qty, 0),
        estTotalValue: totalExposure,
        bulkOrders: openOrders.map(o => ({
          orderId: o.id,
          symbol: o.symbol,
          side: o.txType,
          qty: o.qty,
          price: o.price || o.avgPrice || 0,
          accountId: o.accountId || accountsList[0]?.id || '',
          broker: o.broker
        }))
      });
    }
  };

  const handleConfirmPreFlight = async () => {
    if (!preFlightInstruction) return;
    setIsSubmittingPreFlight(true);
    try {
      if (preFlightInstruction.type === 'CANCEL') {
        await cancelOrder(preFlightInstruction.orderId!, preFlightInstruction.accountId || accountsList[0]?.id || '');
        setPanicToast({
          msg: `Cancelled order ${preFlightInstruction.orderId} for ${preFlightInstruction.symbol}.`,
          type: 'success'
        });
        setExecutionLogs(prev => prev.map(o => o.id === preFlightInstruction.orderId ? { ...o, status: 'CANCELLED', message: 'Order cancelled by user' } : o));
        loadPositionsData();
      } else if (preFlightInstruction.type === 'MODIFY') {
        await executeModification();
      } else if (preFlightInstruction.type === 'CANCEL_ALL') {
        await handleCancelAllOrders();
      }
    } catch (err: any) {
      playRiskAlertSound();
      setPanicToast({
        msg: `Action failed: ${err?.message || err}`,
        type: 'error'
      });
    } finally {
      setIsSubmittingPreFlight(false);
      setPreFlightInstruction(null);
    }
  };

  const handleCancelAllOrders = async () => {
    playKillSwitchSound();
    setIsCancellingAll(true);
    try {
      const res = await cancelAllOrders();
      const count = res?.count ?? 0;
      let extraMsg = '';

      if (flushPositions) {
        try {
          const panicRes = await triggerUpstoxPanicKill();
          if (panicRes?.status === 'success') {
            extraMsg = ' + SEBI position flush & segment lock submitted.';
          }
        } catch (flushErr: any) {
          console.warn('Upstox panic position flush notice:', flushErr);
        }
      }

      setPanicToast({
        msg: `Emergency Kill-Switch: Cancelled ${count} pending orders across all vaults${extraMsg}`,
        type: 'success'
      });
      setExecutionLogs(prev => [
        {
          id: `PANIC-${Date.now().toString().slice(-6)}`,
          time: new Date().toLocaleTimeString('en-US', { hour12: false }),
          symbol: 'ALL',
          txType: 'SELL',
          qty: 0,
          price: 0,
          orderType: 'CANCEL_ALL',
          product: flushPositions ? 'EMERGENCY_FLUSH' : 'EMERGENCY',
          estValue: 0,
          accountsCount: 4,
          status: 'CANCELLED',
          message: `Emergency Kill-Switch: Cancelled ${count} orders${extraMsg}`
        },
        ...prev
      ]);
    } catch (err: any) {
      playRiskAlertSound();
      setPanicToast({
        msg: `Failed to cancel orders: ${err?.message || err}`,
        type: 'error'
      });
    } finally {
      setIsCancellingAll(false);
      setShowPanicModal(false);
      setFlushPositions(false);
      setTimeout(() => setPanicToast(null), 5000);
    }
  };

  useEffect(() => {
    localStorage.setItem('vaultra_workspace_mode', workspaceMode);
  }, [workspaceMode]);

  useEffect(() => {
    localStorage.setItem('vaultra_show_sidebar', String(isRightPanelOpen));
  }, [isRightPanelOpen]);

  useEffect(() => {
    // Fetch all portfolio holdings and watchlists to construct the complete symbol universe
    Promise.all([
      fetchHoldings(),
      fetchWatchlists()
    ]).then(([holdingsData, watchlistsData]) => {
      const syms = Array.isArray(holdingsData)
        ? holdingsData.map((h: any) => (h.symbol || h.tradingsymbol || '').toUpperCase()).filter(Boolean)
        : [];

      if (syms.length > 0) {
        setHoldingSymbols(syms);
      }

      const wlSyms: string[] = [];
      if (watchlistsData && Array.isArray(watchlistsData.watchlists)) {
        watchlistsData.watchlists.forEach((wl: any) => {
          if (Array.isArray(wl.symbols)) {
            wl.symbols.forEach((s: string) => {
              if (s) wlSyms.push(s.toUpperCase());
            });
          }
        });
      }

      const combined = Array.from(new Set([
        ...DEFAULT_BENCHMARKS,
        ...syms,
        ...wlSyms
      ]));

      setAvailableSymbols(combined);
      setTickerSymbols(Array.from(new Set([tradeSymbol, ...DEFAULT_BENCHMARKS, ...syms])));

      if (urlSymbol) {
        setTradeSymbol(urlSymbol.toUpperCase());
      }
    }).catch(err => console.warn('[Trading] Initial symbols notice:', err?.message || err));

    loadPositionsData();
  }, []);

  useEffect(() => {
    fetchInstrumentAnalytics(tradeSymbol)
      .then(res => {
        if (res && res.ohlc_history) {
          setOhlcHistory(res.ohlc_history);
        }
      })
      .catch(err => console.warn('[Trading] Analytics notice:', err?.message || err));
  }, [tradeSymbol]);

  const [isOrderFlyoutOpen, setIsOrderFlyoutOpen] = useState(false);
  const [orderFlyoutSide, setOrderFlyoutSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderFlyoutPrice, setOrderFlyoutPrice] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!isOrderFlyoutOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOrderFlyoutOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOrderFlyoutOpen]);

  const handleQuickTrade = (sym: string, side: 'BUY' | 'SELL' = 'BUY', price?: number, qty?: number, targetAccount?: string) => {
    handleSelectTradeSymbol(sym);
    const resolvedPrice = price || quotes[sym.toUpperCase()]?.ltp || currentLtp;
    if (section === 'terminal') {
      setOrderFlyoutSide(side);
      setOrderFlyoutPrice(resolvedPrice);
      setIsOrderFlyoutOpen(true);
      return;
    }
    openQuickTrade({
      symbol: sym,
      initialTxType: side,
      initialPrice: resolvedPrice,
      initialQuantity: qty,
      targetAccount: targetAccount
    });
  };

  const handleNewOrderExecuted = (newRecord: ExecutionRecord) => {
    setExecutionLogs(prev => [newRecord, ...prev]);
    loadPositionsData();
  };

  // Active Symbol Metrics
  const normalizedKey = (tradeSymbol || 'NIFTY50').toUpperCase();
  const activeQuote = quotes[normalizedKey] ||
    (normalizedKey === 'NIFTY50' ? quotes['NIFTY 50'] : normalizedKey === 'NIFTY 50' ? quotes['NIFTY50'] : undefined);
  const currentLtp = activeQuote?.ltp || (ohlcHistory.length ? ohlcHistory[ohlcHistory.length - 1].close : (normalizedKey.startsWith('NIFTY') ? 25044.65 : 1335.0));
  const changePct = activeQuote?.changePct || 0;
  const isUp = changePct >= 0;
  const highPrice = activeQuote?.high || (currentLtp * 1.018);
  const lowPrice = activeQuote?.low || (currentLtp * 0.982);
  const volume = activeQuote?.volume || 1450200;

  // Render unified execution dock body
  const renderDockBody = () => {
    switch (activeDockTab) {
      case 'order_form':
        return (
          <OrderForm
            initialSymbol={tradeSymbol}
            initialPrice={currentLtp}
            availableSymbols={availableSymbols}
            initialSide={urlSide}
            initialTriggerPrice={urlTriggerPrice}
            initialStopLoss={urlStopLoss}
            initialTarget={urlTarget1}
            setupPattern={urlPattern}
            setupMeta={urlSetupMeta}
            onOrderExecuted={handleNewOrderExecuted}
          />
        );
      case 'trailing_stop':
        return (
          <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
        );
      case 'gtt':
        return (
          <GTTManager />
        );
      case 'market_depth':
        return (
          <MarketDepthMatrix
            symbol={tradeSymbol}
            currentPrice={currentLtp}
            onSelectPrice={(price, side) => handleQuickTrade(tradeSymbol, side, price)}
          />
        );
      case 'audit_log':
        return renderUnifiedOrderBook();
      default:
        return null;
    }
  };

  const renderUnifiedOrderBook = () => {
    return (
      <div className="unified-order-book-dock">
        {/* ── Subnav & Filter Bar ── */}
        <div className="order-book-subnav-bar">
          <div className="order-book-pills" role="tablist">
            <button
              type="button"
              className={`order-book-subnav-btn ${orderBookSubView === 'all' ? 'active' : ''}`}
              onClick={() => setOrderBookSubView('all')}
            >
              <span>All Orders (Today)</span>
              <span className="order-book-pill-count mono">{todayExecutionLogs.length}</span>
            </button>

            <button
              type="button"
              className={`order-book-subnav-btn open ${orderBookSubView === 'open' ? 'active' : ''}`}
              onClick={() => setOrderBookSubView('open')}
            >
              <Clock size={12} />
              <span>Open &amp; Trigger Pending</span>
              <span className="order-book-pill-count mono" style={{ color: openOrdersList.length > 0 ? 'var(--accent-amber)' : undefined }}>
                {openOrdersList.length}
              </span>
            </button>

            <button
              type="button"
              className={`order-book-subnav-btn executed ${orderBookSubView === 'executed' ? 'active' : ''}`}
              onClick={() => setOrderBookSubView('executed')}
            >
              <CheckCircle2 size={12} />
              <span>Executed / Filled Today</span>
              <span className="order-book-pill-count mono" style={{ color: executedOrdersList.length > 0 ? 'var(--profit-green)' : undefined }}>
                {executedOrdersList.length}
              </span>
            </button>

            <button
              type="button"
              className={`order-book-subnav-btn failed ${orderBookSubView === 'failed' ? 'active' : ''}`}
              onClick={() => setOrderBookSubView('failed')}
            >
              <AlertTriangle size={12} />
              <span>Cancelled &amp; Rejected</span>
              <span className="order-book-pill-count mono" style={{ color: failedOrdersList.length > 0 ? 'var(--accent-rose)' : undefined }}>
                {failedOrdersList.length}
              </span>
            </button>

            <button
              type="button"
              className={`order-book-subnav-btn ${orderBookSubView === 'history' ? 'active' : ''}`}
              onClick={() => setOrderBookSubView('history')}
            >
              <Clock size={12} />
              <span>Historical</span>
              <span className="order-book-pill-count mono">{historicalOrdersList.length}</span>
            </button>
          </div>

          <div className="order-book-toolbar-actions">
            {/* Search Input */}
            <div className="order-book-search">
              <Search size={12} color="var(--text-muted)" />
              <input
                type="text"
                placeholder="Filter symbol or ID..."
                value={orderBookSearch}
                onChange={e => setOrderBookSearch(e.target.value)}
              />
              {orderBookSearch && (
                <button
                  type="button"
                  onClick={() => setOrderBookSearch('')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                  title="Clear filter"
                  aria-label="Clear filter"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Account Selector */}
            <select
              className="order-book-account-select mono"
              value={orderBookAccountFilter}
              onChange={e => setOrderBookAccountFilter(e.target.value)}
              title="Filter by broker vault"
            >
              <option value="ALL">All Vaults (Consolidated)</option>
              {accountsList.map((acc: any) => (
                <option key={acc.id} value={acc.id}>
                  {acc.label || acc.name || acc.id} ({acc.id})
                </option>
              ))}
              {!accountsList.length && (
                <option value="" disabled>No vaults loaded</option>
              )}
            </select>

            {/* Refresh Button */}
            <button
              type="button"
              className="btn-dock-expand"
              onClick={handleRefreshOrders}
              title="Refresh order blotter"
              style={{ padding: '4px 8px', fontSize: '11px' }}
            >
              <RefreshCw size={11} className={isRefreshingOrders ? 'spin-icon' : ''} />
              <span>Refresh</span>
            </button>

            {/* Panic Cancel on Open Tab */}
            {orderBookSubView === 'open' && openOrdersList.length > 0 && (
              <button
                type="button"
                className="btn-panic-cancel"
                onClick={handlePromptCancelAll}
                title="Cancel all open orders across vaults"
                style={{ padding: '4px 8px', fontSize: '11px' }}
              >
                <AlertOctagon size={11} /> Cancel All Open
              </button>
            )}
          </div>
        </div>

        {/* ── Executed KPI Summary Strip (only in executed view) ── */}
        {orderBookSubView === 'executed' && executedOrdersList.length > 0 && (
          <div className="order-book-kpi-ribbon">
            <div className="order-book-kpi-card">
              <span className="order-book-kpi-label">Gross Value Filled</span>
              <span className="order-book-kpi-value mono" style={{ color: 'var(--profit-green)' }}>
                {formatCurrency(executedMetrics.totalFilledVal)}
              </span>
            </div>
            <div className="order-book-kpi-card">
              <span className="order-book-kpi-label">Executed Trades</span>
              <span className="order-book-kpi-value mono">
                {executedMetrics.count} Trades ({executedMetrics.totalShares} sh)
              </span>
            </div>
            <div className="order-book-kpi-card">
              <span className="order-book-kpi-label">Buy Turnover</span>
              <span className="order-book-kpi-value mono" style={{ color: 'var(--accent-cyan)' }}>
                {formatCurrency(executedMetrics.buyVal)}
              </span>
            </div>
            <div className="order-book-kpi-card">
              <span className="order-book-kpi-label">Sell Turnover</span>
              <span className="order-book-kpi-value mono" style={{ color: 'var(--accent-rose)' }}>
                {formatCurrency(executedMetrics.sellVal)}
              </span>
            </div>
          </div>
        )}

        {/* ── Table Content ── */}
        <div style={{ overflowX: 'auto', width: '100%' }}>
          {displayedOrders.length === 0 ? (
            <div style={{ padding: '32px 16px' }}>
              {isRefreshingOrders ? (
                <LoadingState
                  compact
                  title="Syncing Broker Order Book"
                  telemetrySteps={['Polling Zerodha & Upstox order ledgers…', 'Reconciling execution statuses…']}
                />
              ) : (
                <EmptyState
                compact
                badge={orderBookSubView.toUpperCase()}
                title={
                  orderBookSubView === 'open' ? 'No Open or Pending Orders' :
                    orderBookSubView === 'executed' ? 'No Executed Trades Today' :
                      orderBookSubView === 'failed' ? 'Zero Cancelled or Rejected Orders' :
                        'No Orders Found for Today'
                }
                description={
                  orderBookSearch ? `No orders match filter "${orderBookSearch}".` :
                    orderBookSubView === 'open' ? 'All broker execution queues are clear. Use the Order Router dock to deploy new limit or trigger orders.' :
                      orderBookSubView === 'executed' ? 'No orders have been filled yet during this session.' :
                        orderBookSubView === 'failed' ? 'All dispatched orders have executed smoothly without exchange rejections.' :
                          'No orders logged for the current trading session.'
                }
                primaryAction={orderBookSubView === 'open' ? {
                  label: "Open Order Router",
                  onClick: () => setActiveDockTab('order_form')
                } : undefined}
              />
              )}
            </div>
          ) : (
            <table className="terminal-positions-table">
              <thead>
                <tr>
                  <th onClick={() => handleOrderSort('time')} className="sortable">
                    <div className="th-content">
                      <span>Time</span>
                      {orderSortCol === 'time' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleOrderSort('id')} className="sortable">
                    <div className="th-content">
                      <span>Order ID</span>
                      {orderSortCol === 'id' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleOrderSort('symbol')} className="sortable">
                    <div className="th-content">
                      <span>Instrument</span>
                      {orderSortCol === 'symbol' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleOrderSort('side')} className="sortable">
                    <div className="th-content">
                      <span>Side</span>
                      {orderSortCol === 'side' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  {orderBookSubView === 'executed' ? (
                    <>
                      <th onClick={() => handleOrderSort('qty')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Executed Qty</span>
                          {orderSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleOrderSort('price')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Avg Fill Price</span>
                          {orderSortCol === 'price' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleOrderSort('value')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Trade Value</span>
                          {orderSortCol === 'value' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                    </>
                  ) : orderBookSubView === 'open' ? (
                    <>
                      <th onClick={() => handleOrderSort('qty')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Pending Qty</span>
                          {orderSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleOrderSort('price')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Limit Price</span>
                          {orderSortCol === 'price' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th className="right-align">Trigger Price</th>
                      <th>Order Type</th>
                    </>
                  ) : orderBookSubView === 'failed' ? (
                    <>
                      <th onClick={() => handleOrderSort('qty')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Attempted Qty</span>
                          {orderSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleOrderSort('price')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Price &amp; Type</span>
                          {orderSortCol === 'price' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th>Reason / Explanation</th>
                    </>
                  ) : (
                    <>
                      <th onClick={() => handleOrderSort('qty')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Qty (Filled / Total)</span>
                          {orderSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handleOrderSort('price')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Price / Avg</span>
                          {orderSortCol === 'price' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th>Type &amp; Product</th>
                    </>
                  )}
                  <th onClick={() => handleOrderSort('status')} className="sortable">
                    <div className="th-content">
                      <span>Status</span>
                      {orderSortCol === 'status' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleOrderSort('account')} className="sortable">
                    <div className="th-content">
                      <span>Account Vault</span>
                      {orderSortCol === 'account' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  {(orderBookSubView === 'open' || orderBookSubView === 'all') && (
                    <th className="right-align">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {paginatedOrders.map(ord => {
                  const isBuy = ord.txType === 'BUY';
                  const st = ord.status.toUpperCase();
                  const isComplete = ['COMPLETE', 'COMPLETED', 'FILLED'].includes(st);
                  const isOpen = ['OPEN', 'TRIGGER PENDING', 'PENDING', 'SUBMITTED'].includes(st);
                  const isFailed = ['CANCELLED', 'CANCELED', 'REJECTED'].includes(st);
                  const isRejected = st === 'REJECTED';
                  const tradeVal = ord.qty * (ord.avgPrice || ord.price || 0);

                  return (
                    <tr key={ord.id} className="terminal-pos-row">
                      <td className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {ord.dateLabel ? `${ord.dateLabel} · ` : ''}{ord.time}
                      </td>
                      <td className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>
                        <span title={ord.exchangeOrderId ? `Exchange ID: ${ord.exchangeOrderId}` : undefined}>
                          {ord.id}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong className="mono" style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
                            {ord.symbol}
                          </strong>
                          <span className="terminal-pos-tag" style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}>
                            {ord.product}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${isBuy ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '10px' }}>
                          {ord.txType}
                        </span>
                      </td>

                      {/* Custom columns per subview */}
                      {orderBookSubView === 'executed' ? (
                        <>
                          <td className="mono right-align" style={{ fontWeight: 700 }}>
                            {ord.filledQty || ord.qty}
                          </td>
                          <td className="mono right-align" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>
                            {formatCurrency(ord.avgPrice || ord.price || 0)}
                          </td>
                          <td className="mono right-align" style={{ fontWeight: 800 }}>
                            {formatCurrency(tradeVal)}
                          </td>
                        </>
                      ) : orderBookSubView === 'open' ? (
                        <>
                          <td className="mono right-align" style={{ fontWeight: 700 }}>
                            {ord.qty}
                          </td>
                          <td className="mono right-align" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>
                            {formatCurrency(ord.price || 0)}
                          </td>
                          <td className="mono right-align" style={{ color: ord.triggerPrice ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                            {ord.triggerPrice ? formatCurrency(ord.triggerPrice) : '-'}
                          </td>
                          <td className="mono" style={{ fontSize: '11px' }}>
                            {ord.orderType}
                          </td>
                        </>
                      ) : orderBookSubView === 'failed' ? (
                        <>
                          <td className="mono right-align" style={{ fontWeight: 700 }}>
                            {ord.qty}
                          </td>
                          <td className="mono right-align">
                            <span className="mono">{formatCurrency(ord.price || 0)}</span>
                            <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>({ord.orderType})</span>
                          </td>
                          <td>
                            <div className={`order-reason-chip ${isRejected ? 'rejected' : 'cancelled'}`} title={ord.message || 'No reason specified'}>
                              {isRejected ? <AlertTriangle size={11} style={{ flexShrink: 0 }} /> : <X size={11} style={{ flexShrink: 0 }} />}
                              <span>{ord.message || (isRejected ? 'Exchange rejected order' : 'User cancelled')}</span>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="mono right-align">
                            <span style={{ fontWeight: 700 }}>{ord.filledQty || (isComplete ? ord.qty : 0)}</span>
                            <span style={{ color: 'var(--text-muted)', margin: '0 2px' }}>/</span>
                            <span>{ord.qty}</span>
                          </td>
                          <td className="mono right-align">
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                              <span style={{ fontWeight: 700 }}>{formatCurrency(ord.price || 0)}</span>
                              {ord.avgPrice && ord.avgPrice !== ord.price ? (
                                <span style={{ fontSize: '10px', color: 'var(--profit-green)' }}>
                                  Fill: {formatCurrency(ord.avgPrice)}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="mono" style={{ fontSize: '11px' }}>
                            {ord.orderType} · {ord.product}
                          </td>
                        </>
                      )}

                      <td>
                        <span
                          className="badge"
                          style={{
                            fontSize: '10px',
                            background: isComplete ? 'rgba(16, 185, 129, 0.15)' :
                              isOpen ? 'rgba(245, 158, 11, 0.15)' :
                                isRejected ? 'rgba(239, 68, 68, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                            color: isComplete ? 'var(--profit-green)' :
                              isOpen ? 'var(--accent-amber)' :
                                isRejected ? 'var(--accent-rose)' : 'var(--text-muted)',
                            borderColor: isComplete ? 'var(--profit-green)' :
                              isOpen ? 'var(--accent-amber)' :
                                isRejected ? 'var(--accent-rose)' : 'var(--text-muted)'
                          }}
                        >
                          {ord.status}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <AccountAvatar account={accountsList.find(a => a.id === ord.accountId || a.userId === ord.accountId)} label={ord.accountId || accountsList[0]?.label || '-'} broker={ord.broker || 'ZERODHA'} size={18} />
                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            {ord.accountId || accountsList[0]?.id || '-'}
                          </span>
                        </div>
                      </td>

                      {(orderBookSubView === 'open' || orderBookSubView === 'all') && (
                        <td className="right-align">
                          {isOpen ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '2px 7px', fontSize: '11px', color: 'var(--accent-cyan)', borderColor: 'rgba(0,245,212,0.3)' }}
                                onClick={() => handleOpenModifyModal(ord)}
                                title="Modify Price &amp; Quantity"
                              >
                                <Edit3 size={11} />
                                <span style={{ marginLeft: '3px' }}>Modify</span>
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '2px 7px', fontSize: '11px', color: 'var(--accent-rose)', borderColor: 'rgba(239,68,68,0.3)' }}
                                onClick={() => handlePromptCancelSingleOrder(ord)}
                                title="Cancel Order"
                                aria-label="Cancel Order"
                              >
                                <X size={11} />
                                <span style={{ marginLeft: '3px' }}>Cancel</span>
                              </button>
                            </div>
                          ) : isFailed ? (
                            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Unfilled</span>
                          ) : (
                            <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)' }}>
                              {formatCurrency(tradeVal)}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {displayedOrders.length > 0 && (
            <TablePagination
              currentPage={orderPagination.currentPage}
              totalItems={orderPagination.totalItems}
              pageSize={orderPagination.pageSize}
              onPageChange={orderPagination.setCurrentPage}
              onPageSizeChange={orderPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}
        </div>

        {/* ── Modal: Modify Order Popover ── */}
        {isModifyingOrder && (
          <div role="presentation" className="order-modify-modal-backdrop" onClick={() => setIsModifyingOrder(null)}>
            <div role="presentation" className="order-modify-modal-card" onClick={e => e.stopPropagation()}>
              <div className="order-modify-modal-header">
                <div>
                  <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Modify Order · {isModifyingOrder.symbol}
                  </h3>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {isModifyingOrder.id} · {isModifyingOrder.txType} {isModifyingOrder.orderType} ({isModifyingOrder.accountId})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModifyingOrder(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="order-modify-modal-body">
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Quantity (Shares)
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="number"
                      className="mono"
                      value={modifyQty}
                      onChange={e => setModifyQty(Math.max(1, parseInt(e.target.value) || 0))}
                      style={{
                        flex: 1,
                        background: 'rgba(0,0,0,0.25)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '6px',
                        padding: '8px 12px',
                        color: 'var(--text-primary)',
                        fontSize: '14px',
                        fontWeight: 700
                      }}
                      min={1}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModifyQty(prev => prev + 10)}
                      style={{ padding: '0 12px' }}
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModifyQty(prev => Math.max(1, prev - 10))}
                      style={{ padding: '0 12px' }}
                    >
                      -10
                    </button>
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Limit Price (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => setModifyPrice(currentLtp)}
                      className="mono"
                      style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', cursor: 'pointer', padding: 0 }}
                    >
                      Snap LTP ({formatCurrency(currentLtp)})
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="number"
                      step="0.05"
                      className="mono"
                      value={modifyPrice}
                      onChange={e => setModifyPrice(parseFloat(e.target.value) || 0)}
                      style={{
                        flex: 1,
                        background: 'rgba(0,0,0,0.25)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '6px',
                        padding: '8px 12px',
                        color: 'var(--text-primary)',
                        fontSize: '14px',
                        fontWeight: 700
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModifyPrice(prev => Number((prev + 0.5).toFixed(2)))}
                      style={{ padding: '0 10px' }}
                    >
                      +0.5
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModifyPrice(prev => Number(Math.max(0, prev - 0.5).toFixed(2)))}
                      style={{ padding: '0 10px' }}
                    >
                      -0.5
                    </button>
                  </div>
                </div>

                {isModifyingOrder.orderType.includes('SL') && (
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--accent-amber)', marginBottom: '4px' }}>
                      Trigger Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      className="mono"
                      value={modifyTriggerPrice}
                      onChange={e => setModifyTriggerPrice(parseFloat(e.target.value) || 0)}
                      style={{
                        width: '100%',
                        background: 'rgba(0,0,0,0.25)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '6px',
                        padding: '8px 12px',
                        color: 'var(--accent-amber)',
                        fontSize: '14px',
                        fontWeight: 700,
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}

                <div style={{ padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                    <span>Estimated Commitment</span>
                    <span className="mono bold" style={{ color: 'var(--accent-cyan)' }}>
                      {formatCurrency(modifyQty * modifyPrice)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="order-modify-modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsModifyingOrder(null)}
                  disabled={isSubmittingModify}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleConfirmModify}
                  disabled={isSubmittingModify || modifyQty <= 0 || modifyPrice <= 0}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  {isSubmittingModify ? <RefreshCw size={12} className="spin-icon" /> : <CheckCircle2 size={12} />}
                  <span>Confirm Modification</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const getPnlClass = (val: number) => {
    if (val > 0) return 'text-profit';
    if (val < 0) return 'text-loss';
    return '';
  };

  const renderPositionsAndAuditDock = () => {
    const totalPnl = activePositions.reduce((sum, p) => sum + (p.pnl || p.total_pnl || 0), 0);
    const totalInvested = activePositions.reduce((sum, p) => sum + ((p.avgPrice || p.avg_price || 0) * (p.qty || p.total_qty || 0)), 0);
    const todayAllLogs = executionLogs.filter(o => o.isToday !== false);
    const realOrdersCount = filterByExecutionFilter(todayAllLogs, 'REAL').length;
    const paperOrdersCount = filterByExecutionFilter(todayAllLogs, 'PAPER').length;

    return (
      <div id="terminal-positions-and-orders" className="dock-card terminal-pane-positions">
        <div className="dock-header">
          <div className="dock-tabs">
            <button
              type="button"
              className={`dock-tab-btn ${activeLowerTab === 'positions' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('positions')}
            >
              <Layers size={14} /> {tradeExecutionFilter === 'PAPER' ? 'Paper Positions' : 'Open Positions'}
              <span className="dock-badge-count mono">{activePositions.length}</span>
            </button>

            <button
              type="button"
              className={`dock-tab-btn ${activeLowerTab === 'holdings' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('holdings')}
            >
              <Briefcase size={14} /> Demat Holdings
              <span className="dock-badge-count mono">{activeHoldings.length}</span>
            </button>

            <button
              type="button"
              className={`dock-tab-btn audit ${activeLowerTab === 'audit_log' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('audit_log')}
            >
              <BookOpen size={14} /> {tradeExecutionFilter === 'PAPER' ? 'Paper Order Book' : 'Order Book & Blotter'}
              <span className="dock-badge-count mono">{todayExecutionLogs.length}</span>
            </button>
          </div>

          <div className="terminal-pos-header-actions">
            {/* Mutual Exclusivity Switcher: Real vs Paper Trades */}
            <div className="trade-mode-segmented-toggle" role="group" aria-label="Trade Execution Mode Switcher">
              <button
                type="button"
                className={`trade-mode-toggle-btn real ${tradeExecutionFilter === 'REAL' ? 'active' : ''}`}
                onClick={() => setTradeExecutionFilter('REAL')}
                title="Strictly view real broker trades, orders, and positions"
              >
                <Shield size={12} />
                <span>Real Trades</span>
                <span className="mode-count-pill real">
                  {realOrdersCount}
                </span>
              </button>
              <button
                type="button"
                className={`trade-mode-toggle-btn paper ${tradeExecutionFilter === 'PAPER' ? 'active' : ''}`}
                onClick={() => setTradeExecutionFilter('PAPER')}
                title="Strictly view simulated algorithmic paper trades and positions"
              >
                <Zap size={12} />
                <span>Paper Trades</span>
                <span className="mode-count-pill paper">
                  {paperOrdersCount}
                </span>
              </button>
            </div>

            <div className="terminal-pos-meta-group">
              <span className="mono bold terminal-pos-mtm" style={{ fontSize: '11.5px', whiteSpace: 'nowrap', flexShrink: 0, color: totalPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                MTM: {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
              </span>
              <button
                type="button"
                className="btn-dock-action"
                onClick={handleRefreshPositions}
                title="Refresh Real-Time Positions & Execution Log"
              >
                <RefreshCw size={11} className={isRefreshingPositions ? 'spin-icon' : ''} />
                <span>Refresh</span>
              </button>
              <SectionHelpButton guideKey="tradingAuditLog" title="Order Books & Audit Log Guide" />
            </div>
          </div>
        </div>

        <div className="dock-body" style={{ padding: 0 }}>
          {tradeExecutionFilter === 'PAPER' && (
            <div className="trade-mode-notice-banner">
              <span>
                <strong>Paper Simulation View Active:</strong> Showing simulated algorithmic positions and orders. Live broker funds are completely isolated.
              </span>
              <button
                type="button"
                onClick={() => setTradeExecutionFilter('REAL')}
              >
                Switch to Real Trades
              </button>
            </div>
          )}

          {activeLowerTab === 'positions' && (
            <div>
              {/* Desktop 5-Column High-Density Table */}
              <div className="terminal-positions-table-wrap">
                <table className="terminal-positions-table">
                  <thead>
                    <tr>
                      <th onClick={() => handlePosSort('symbol')} className="sortable">
                        <div className="th-content">
                          <span>Instrument</span>
                          {posSortCol === 'symbol' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handlePosSort('qty')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Qty &amp; Product</span>
                          {posSortCol === 'qty' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handlePosSort('price')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Avg / LTP</span>
                          {posSortCol === 'price' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th onClick={() => handlePosSort('pnl')} className="sortable right-align">
                        <div className="th-content right-align">
                          <span>Unrealized P&amp;L</span>
                          {posSortCol === 'pnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                        </div>
                      </th>
                      <th className="right-align">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activePositions.length > 0 ? (
                      paginatedPositions.map((pos, pIdx) => {
                        const pnl = pos.pnl || pos.total_pnl || 0;
                        const avg = pos.avgPrice || pos.avg_price || 0;
                        const ltp = pos.currentPrice || pos.current_price || 0;
                        const pnlPct = avg > 0 ? ((ltp - avg) / avg) * 100 : 0;
                        const isDerivative = pos.symbol.includes('CE') || pos.symbol.includes('PE') || pos.symbol.includes('FUT');

                        return (
                          <tr key={pIdx} className="terminal-pos-row">
                            <td>
                              <div className="terminal-pos-symbol-group">
                                <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{pos.symbol}</span>
                                <span className={`terminal-pos-tag ${pos.is_paper ? 'paper' : (isDerivative ? 'nrml' : 'cnc')}`}>
                                  {pos.is_paper ? 'PAPER' : (isDerivative ? 'F&O' : 'EQ')}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className="mono bold">{pos.qty || pos.total_qty}</span>
                              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>
                                {pos.product || (pos.is_paper ? 'MIS [PAPER]' : 'NRML')}
                              </span>
                            </td>
                            <td className="mono right-align">
                              <span>₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                              <span style={{ color: 'var(--text-muted)', margin: '0 3px' }}>/</span>
                              <span className="bold">₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                            </td>
                            <td className={`mono right-align bold ${getPnlClass(pnl)}`}>
                              {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                            </td>
                            <td className="right-align">
                              <div className="terminal-pos-actions" style={{ justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="terminal-btn-exit"
                                  onClick={() => handleQuickTrade(pos.symbol, 'SELL', ltp, pos.qty || pos.total_qty, pos.account_id || pos.accountId)}
                                  title={`Square off ${pos.symbol}`}
                                >
                                  Exit
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ padding: '24px 16px' }}>
                          <EmptyState
                            compact
                            badge={tradeExecutionFilter === 'PAPER' ? 'PAPER SIMULATION' : 'EXECUTION DESK'}
                            title={tradeExecutionFilter === 'PAPER' ? 'No Active Paper Positions' : 'No Open Real Positions'}
                            description={
                              tradeExecutionFilter === 'PAPER'
                                ? 'No simulated algorithmic paper positions are currently active. Run paper trading or deploy algos from the Quant Lab.'
                                : 'No intraday or F&O real positions require active squaring off. View your CNC equities under Demat Holdings.'
                            }
                            primaryAction={{
                              label: tradeExecutionFilter === 'PAPER' ? 'Deploy Algos in Quant Lab' : 'Route New Trade',
                              icon: <Zap size={13} />,
                              onClick: () => {
                                if (tradeExecutionFilter === 'PAPER') {
                                  navigate('/lab/algos');
                                } else {
                                  setActiveDockTab('order_form');
                                  document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
                                }
                              }
                            }}
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Native Position Cards (0 horizontal scroll) */}
              <div className="terminal-positions-mobile-list">
                {activePositions.length > 0 ? (
                  paginatedPositions.map((pos, pIdx) => {
                    const pnl = pos.pnl || pos.total_pnl || 0;
                    const avg = pos.avgPrice || pos.avg_price || 0;
                    const ltp = pos.currentPrice || pos.current_price || 0;
                    const pnlPct = avg > 0 ? ((ltp - avg) / avg) * 100 : 0;
                    const isDerivative = pos.symbol.includes('CE') || pos.symbol.includes('PE') || pos.symbol.includes('FUT');

                    return (
                      <div key={pIdx} className="terminal-pos-card">
                        <div className="terminal-pos-card-row">
                          <div className="terminal-pos-symbol-group">
                            <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{pos.symbol}</span>
                            <span className={`terminal-pos-tag ${pos.is_paper ? 'paper' : (isDerivative ? 'nrml' : 'cnc')}`}>
                              {pos.is_paper ? 'PAPER' : (isDerivative ? 'F&O' : 'EQ')}
                            </span>
                          </div>
                          <div className={`mono bold ${getPnlClass(pnl)}`}>
                            {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                          </div>
                        </div>
                        <div className="terminal-pos-card-meta">
                          <span className="mono">Qty: <strong>{pos.qty || pos.total_qty}</strong> ({pos.product || 'NRML'})</span>
                          <span className="mono">Avg: ₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                          <span className="mono">LTP: ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                          <button
                            type="button"
                            className="terminal-btn-exit"
                            onClick={() => handleQuickTrade(pos.symbol, 'SELL', ltp, pos.qty || pos.total_qty, pos.account_id || pos.accountId)}
                            title={`Square off ${pos.symbol}`}
                          >
                            Exit
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ padding: '16px 8px' }}>
                    <EmptyState
                      compact
                      badge={tradeExecutionFilter === 'PAPER' ? 'PAPER SIMULATION' : 'NO POSITIONS'}
                      title={tradeExecutionFilter === 'PAPER' ? 'No Active Paper Positions' : 'No Open Real Positions'}
                      description={
                        tradeExecutionFilter === 'PAPER'
                          ? 'No simulated positions active.'
                          : 'No open intraday or F&O positions found.'
                      }
                      primaryAction={{
                        label: 'Route New Trade',
                        icon: <Zap size={12} />,
                        onClick: () => {
                          setActiveDockTab('order_form');
                          document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              {activePositions.length > 0 && (
                <TablePagination
                  currentPage={positionsPagination.currentPage}
                  totalItems={positionsPagination.totalItems}
                  pageSize={positionsPagination.pageSize}
                  onPageChange={positionsPagination.setCurrentPage}
                  onPageSizeChange={positionsPagination.setPageSize}
                  pageSizeOptions={[10, 25, 50, 100]}
                />
              )}

              {/* Positions Summary Telemetry Footer */}
              <div className="terminal-pos-summary-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <span>
                    <span className="text-muted">Net Open MTM: </span>
                    <strong className={`mono ${getPnlClass(totalPnl)}`}>
                      {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
                    </strong>
                  </span>
                  <span>
                    <span className="text-muted">Invested Capital: </span>
                    <strong className="mono">{formatCurrency(totalInvested)}</strong>
                  </span>
                </div>
                <div>
                  <span className="text-muted">Multi-Broker Gateway: </span>
                  <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                    {accountsList.length > 0 ? `${accountsList[0].label || accountsList[0].broker || 'Gateway'} Online` : 'Gateways Connected'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeLowerTab === 'holdings' && (() => {
            const totalHoldingsPnl = activeHoldings.reduce((acc, h) => acc + (h.pnl || h.total_pnl || 0), 0);
            const totalHoldingsInvested = activeHoldings.reduce((acc, h) => {
              const qty = h.qty || h.total_qty || 0;
              const avg = h.avgPrice || h.avg_price || 0;
              return acc + (qty * avg);
            }, 0);

            return (
              <div className="terminal-positions-wrap">
                <div className="terminal-positions-table-wrap">
                  <table className="terminal-positions-table">
                    <thead>
                      <tr>
                        <th>INSTRUMENT</th>
                        <th>QTY & PRODUCT</th>
                        <th className="right-align">AVG / LTP</th>
                        <th className="right-align">UNREALIZED P&L</th>
                        <th className="right-align">ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeHoldings.length > 0 ? (
                        paginatedHoldings.map((h, hIdx) => {
                          const pnl = h.pnl || h.total_pnl || 0;
                          const avg = h.avgPrice || h.avg_price || 0;
                          const ltp = h.currentPrice || h.current_price || 0;
                          const pnlPct = h.pnlPct || h.pnl_pct || 0;

                          return (
                            <tr key={h.symbol || hIdx} className="terminal-pos-row">
                              <td>
                                <div className="terminal-pos-symbol-group">
                                  <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{h.symbol}</span>
                                  <span className="terminal-pos-tag cnc">HELD</span>
                                </div>
                              </td>
                              <td>
                                <span className="mono bold">{h.qty || h.total_qty}</span>
                                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>CNC</span>
                              </td>
                              <td className="mono right-align">
                                <span>₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                                <span style={{ color: 'var(--text-muted)', margin: '0 3px' }}>/</span>
                                <span className="bold">₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                              </td>
                              <td className={`mono right-align bold ${getPnlClass(pnl)}`}>
                                {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                              </td>
                              <td className="right-align">
                                <div className="terminal-pos-actions" style={{ justifyContent: 'flex-end' }}>
                                  <button
                                    type="button"
                                    className="terminal-btn-trade"
                                    onClick={() => handleSelectTradeSymbol(h.symbol)}
                                    title={`Load ${h.symbol} in router`}
                                  >
                                    Trade
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} style={{ padding: '24px 16px' }}>
                            <EmptyState
                              compact
                              badge="DEMAT HOLDINGS"
                              title="No Demat Holdings Found"
                              description={
                                tradeExecutionFilter === 'PAPER'
                                  ? 'Demat holdings are only tracked for live broker vaults. Switch to Real Trades to view your CNC equity holdings.'
                                  : 'No long-term CNC equity holdings were found across the selected vaults.'
                              }
                              primaryAction={{
                                label: 'Route New Trade',
                                icon: <Zap size={13} />,
                                onClick: () => {
                                  setActiveDockTab('order_form');
                                  document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
                                }
                              }}
                            />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Native Holdings Cards (0 horizontal scroll) */}
                <div className="terminal-positions-mobile-list">
                  {activeHoldings.length > 0 ? (
                    paginatedHoldings.map((h, hIdx) => {
                      const pnl = h.pnl || h.total_pnl || 0;
                      const avg = h.avgPrice || h.avg_price || 0;
                      const ltp = h.currentPrice || h.current_price || 0;
                      const pnlPct = h.pnlPct || h.pnl_pct || 0;

                      return (
                        <div key={h.symbol || hIdx} className="terminal-pos-card">
                          <div className="terminal-pos-card-row">
                            <div className="terminal-pos-symbol-group">
                              <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{h.symbol}</span>
                              <span className="terminal-pos-tag cnc">HELD</span>
                            </div>
                            <div className={`mono bold ${getPnlClass(pnl)}`}>
                              {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)} ({formatPercent(pnlPct)})
                            </div>
                          </div>
                          <div className="terminal-pos-card-meta">
                            <span className="mono">Qty: <strong>{h.qty || h.total_qty}</strong></span>
                            <span className="mono">Avg: ₹{avg.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                            <span className="mono">LTP: ₹{ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}</span>
                            <button
                              type="button"
                              className="terminal-btn-trade"
                              onClick={() => handleSelectTradeSymbol(h.symbol)}
                              title={`Trade ${h.symbol}`}
                            >
                              Trade
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ padding: '16px 8px' }}>
                      <EmptyState
                        compact
                        badge="DEMAT HOLDINGS"
                        title="No Demat Holdings Found"
                        description={
                          tradeExecutionFilter === 'PAPER'
                            ? 'Switch to Real Trades to view CNC holdings.'
                            : 'No equity holdings found in selected vaults.'
                        }
                      />
                    </div>
                  )}
                </div>

                {activeHoldings.length > 0 && (
                  <TablePagination
                    currentPage={holdingsPagination.currentPage}
                    totalItems={holdingsPagination.totalItems}
                    pageSize={holdingsPagination.pageSize}
                    onPageChange={holdingsPagination.setCurrentPage}
                    onPageSizeChange={holdingsPagination.setPageSize}
                    pageSizeOptions={[10, 25, 50, 100]}
                  />
                )}

                {/* Holdings Summary Telemetry Footer */}
                <div className="terminal-pos-summary-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <span>
                      <span className="text-muted">Holdings Unrealized P&L: </span>
                      <strong className={`mono ${getPnlClass(totalHoldingsPnl)}`}>
                        {totalHoldingsPnl >= 0 ? '+' : ''}{formatCurrency(totalHoldingsPnl)}
                      </strong>
                    </span>
                    <span>
                      <span className="text-muted">Invested Value: </span>
                      <strong className="mono">{formatCurrency(totalHoldingsInvested)}</strong>
                    </span>
                  </div>
                  <div>
                    <span className="text-muted">Multi-Broker Gateway: </span>
                    <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                      {accountsList.length > 0 ? `${accountsList[0].label || accountsList[0].broker || 'Gateway'} Online` : 'Gateways Connected'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeLowerTab === 'audit_log' && renderUnifiedOrderBook()}
        </div>
      </div>
    );
  };

  const renderTerminalPanel = (panelId: TerminalPanelId) => {
    switch (panelId) {
      case 'watchlist':
        return (
          <WatchlistManager
            onSelectSymbol={sym => handleSelectTradeSymbol(sym)}
            onQuickTrade={handleQuickTrade}
            holdings={holdingsList}
            accounts={accountsList}
          />
        );
      case 'charts':
        return (
          <MultiChartGrid
            initialSymbol={tradeSymbol}
            availableSymbols={availableSymbols}
            holdingSymbols={holdingSymbols}
            activeTradeSymbol={tradeSymbol}
            quotes={quotes}
            onSelectTradeSymbol={sym => handleSelectTradeSymbol(sym)}
            onQuickTrade={(sym, side) => handleQuickTrade(sym, side)}
          />
        );
      case 'order_form':
        return (
          <OrderForm
            initialSymbol={tradeSymbol}
            initialPrice={currentLtp}
            availableSymbols={availableSymbols}
            initialSide={urlSide}
            initialTriggerPrice={urlTriggerPrice}
            initialStopLoss={urlStopLoss}
            initialTarget={urlTarget1}
            setupPattern={urlPattern}
            setupMeta={urlSetupMeta}
            onOrderExecuted={handleNewOrderExecuted}
          />
        );
      case 'market_depth':
        return (
          <MarketDepthMatrix
            symbol={tradeSymbol}
            currentPrice={currentLtp}
            onSelectPrice={(price, side) => handleQuickTrade(tradeSymbol, side, price)}
          />
        );
      case 'ai_brief':
        return (
          <TerminalAiBriefPanel
            symbol={tradeSymbol}
            currentPrice={currentLtp}
            onQuickTrade={(sym, side, price) => handleQuickTrade(sym, side, price)}
          />
        );
      case 'audit_log':
        return renderPositionsAndAuditDock();
      case 'gtt':
        return <GTTManager embedded />;
      case 'trailing_stop':
        return <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} embedded />;
    }
  };

  if (section === 'popout') {
    const validPanels: TerminalPanelId[] = ['watchlist', 'charts', 'order_form', 'market_depth', 'ai_brief', 'audit_log', 'gtt', 'trailing_stop'];
    const targetPanel: TerminalPanelId = validPanels.includes(popoutPanelParam as TerminalPanelId)
      ? (popoutPanelParam as TerminalPanelId)
      : 'charts';
    const meta = PANEL_META[targetPanel];
    return (
      <div className="kite-popout-shell">
        <div className="kite-popout-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontWeight: 700, fontSize: '14px' }}>{meta.label}</span>
            <span className="acb-exchange-tag mono">{tradeSymbol} &middot; {formatCurrency(currentLtp)}</span>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--profit-green)', fontWeight: 600 }}>
            Live Synced with Kite Terminal
          </span>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <Suspense fallback={<LoadingState title="Loading panel…" compact />}>
            {renderTerminalPanel(targetPanel)}
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <main className={`trading-page-shell terminal-container overflow-x-hidden w-full max-w-full mobile-active-${mobileTab}`}>
      <Suspense fallback={<LoadingState title="Loading Trading Console…" compact />}>
      {/* Scope Ribbon (Desktop) */}
      <ScopeIndicatorBanner />

      {/* ── Top Market Ticker Strip ── */}
      <MarketTicker quotes={quotes} />

      {section ? (
        <section className="trading-focused-section" style={{ marginTop: '12px' }}>
          {section === 'terminal' && (
            <>
              <KiteTerminalWorkspace
                tradeSymbol={tradeSymbol}
                renderPanel={renderTerminalPanel}
                onPopoutPanel={handlePopoutPanel}
                onOpenOrderFlyout={(side) => {
                  setOrderFlyoutSide(side);
                  setOrderFlyoutPrice(currentLtp);
                  setIsOrderFlyoutOpen(true);
                }}
              />
              {isOrderFlyoutOpen && typeof document !== 'undefined' && createPortal(
                <div
                  className="kite-order-flyout-backdrop"
                  onClick={() => setIsOrderFlyoutOpen(false)}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Order Router Flyout"
                >
                  <aside
                    className="kite-order-flyout-drawer"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="kite-order-flyout-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Zap size={16} color="var(--accent-cyan)" />
                        <span style={{ fontWeight: 800, fontSize: '14px' }}>Order Router</span>
                        <span className="acb-exchange-tag mono">{tradeSymbol}</span>
                      </div>
                      <button
                        type="button"
                        className="kite-pane-action-btn"
                        onClick={() => setIsOrderFlyoutOpen(false)}
                        aria-label="Close Order Router"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="kite-order-flyout-body">
                      <OrderForm
                        initialSymbol={tradeSymbol}
                        initialPrice={orderFlyoutPrice ?? currentLtp}
                        availableSymbols={availableSymbols}
                        initialSide={orderFlyoutSide}
                        initialTriggerPrice={urlTriggerPrice}
                        initialStopLoss={urlStopLoss}
                        initialTarget={urlTarget1}
                        setupPattern={urlPattern}
                        setupMeta={urlSetupMeta}
                        onOrderExecuted={(rec) => {
                          handleNewOrderExecuted(rec);
                          setIsOrderFlyoutOpen(false);
                        }}
                      />
                    </div>
                  </aside>
                </div>,
                document.body
              )}
            </>
          )}

          {section === 'order_form' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
              <div className="terminal-layout-split_exec">
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                  <div className="dock-card">
                    <div className="dock-header">
                      <span style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <Zap size={15} color="var(--accent-cyan)" /> Place Order
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn-panic-cancel"
                          onClick={handlePromptCancelAll}
                          title="Cancel all open/pending orders across connected accounts"
                        >
                          <AlertOctagon size={12} /> Cancel All
                        </button>
                        <span className="acb-exchange-tag mono">{tradeSymbol}</span>
                        <SectionHelpButton guideKey="tradingOrderForm" title="Order Router & Safety Guide" />
                      </div>
                    </div>
                    <div className="dock-body">
                      <OrderForm
                        initialSymbol={tradeSymbol}
                        initialPrice={currentLtp}
                        availableSymbols={availableSymbols}
                        initialSide={urlSide}
                        initialTriggerPrice={urlTriggerPrice}
                        initialStopLoss={urlStopLoss}
                        initialTarget={urlTarget1}
                        setupPattern={urlPattern}
                        setupMeta={urlSetupMeta}
                        onOrderExecuted={handleNewOrderExecuted}
                      />
                    </div>
                  </div>
                </div>
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
                  <MultiChartGrid
                    initialSymbol={tradeSymbol}
                    availableSymbols={availableSymbols}
                    holdingSymbols={holdingSymbols}
                    activeTradeSymbol={tradeSymbol}
                    quotes={quotes}
                    onSelectTradeSymbol={handleSelectTradeSymbol}
                    onQuickTrade={(sym, side) => handleQuickTrade(sym, side)}
                  />
                </div>
              </div>
              <WatchlistManager
                onSelectSymbol={handleSelectTradeSymbol}
                onQuickTrade={handleQuickTrade}
                holdings={holdingsList}
                accounts={accountsList}
              />
            </div>
          )}

          {section === 'charts' && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Interactive Price Chart · {tradeSymbol}
                </span>
                <SectionHelpButton guideKey="tradingCharts" title="Live Charting Guide" label="Guide" />
              </div>
              <MultiChartGrid
                initialSymbol={tradeSymbol}
                availableSymbols={availableSymbols}
                holdingSymbols={holdingSymbols}
                activeTradeSymbol={tradeSymbol}
                quotes={quotes}
                onSelectTradeSymbol={handleSelectTradeSymbol}
                onQuickTrade={(sym, side) => handleQuickTrade(sym, side)}
              />
            </div>
          )}

          {section === 'audit_log' && renderPositionsAndAuditDock()}

          {section === 'market_depth' && (
            <div className="dock-card" style={{ width: '100%' }}>
              <div className="dock-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <span style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <BarChart2 size={15} color="var(--accent-cyan)" /> Live Market Depth (L2)
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ width: '240px' }}>
                    <TickerAutocomplete
                      id="depth-symbol-input"
                      value={tradeSymbol}
                      onChange={val => setTradeSymbol(val.toUpperCase())}
                      onSelect={sym => handleSelectTradeSymbol(sym)}
                      placeholder="Switch symbol..."
                      size="compact"
                    />
                  </div>
                  <span className="acb-exchange-tag mono">{tradeSymbol} &middot; {formatCurrency(currentLtp)}</span>
                  <SectionHelpButton guideKey="tradingMarketDepth" title="L2 Market Depth & OFI Guide" />
                </div>
              </div>
              <div className="dock-body">
                <MarketDepthMatrix
                  symbol={tradeSymbol}
                  currentPrice={currentLtp}
                  onSelectPrice={(price, side) => handleQuickTrade(tradeSymbol, side, price)}
                />
              </div>
            </div>
          )}

          {section === 'gtt' && (
            <div className="dock-card" style={{ width: '100%' }}>
              <div className="dock-header">
                <span style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <Activity size={15} color="var(--accent-cyan)" /> GTT Orders (Good Till Triggered)
                </span>
                <SectionHelpButton guideKey="tradingGtt" title="Multi-Vault GTT Triggers Guide" />
              </div>
              <div className="dock-body">
                <GTTManager embedded />
              </div>
            </div>
          )}

          {section === 'trailing_stop' && (
            <div className="terminal-layout-split_exec">
              <div style={{ minWidth: 0, width: '100%' }}>
                <div className="dock-card">
                  <div className="dock-header">
                    <span style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <Target size={15} color="var(--accent-cyan)" /> Smart Trailing Stop
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="acb-exchange-tag mono">{tradeSymbol} &middot; {formatCurrency(currentLtp)}</span>
                      <SectionHelpButton guideKey="tradingTrailingStop" title="Ratchet Trailing Stop Guide" />
                    </div>
                  </div>
                  <div className="dock-body">
                    <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} embedded />
                  </div>
                </div>
              </div>
              <div style={{ minWidth: 0, width: '100%' }}>
                <WatchlistManager
                  onSelectSymbol={handleSelectTradeSymbol}
                  onQuickTrade={handleQuickTrade}
                  holdings={holdingsList}
                  accounts={accountsList}
                />
              </div>
            </div>
          )}
        </section>
      ) : (
      <>
      {/* ──────────────────────────────────────────────────────────────────
          EXECUTION TERMINAL HERO
          Clean, dignified workstation header with Section Help
          ────────────────────────────────────────────────────────────────── */}
      <section className="trading-hero-section v-hero-section">
        <div className="trading-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="trading-hero-title v-hero-title" style={{ margin: 0 }}>
              Execution Terminal (OMS)
            </h1>
            <SectionHelpButton guideKey="trading" label="Terminal Guide" />
          </div>

          <div className="trading-hero-actions v-hero-actions">
            <button
              className="trading-btn-hero-primary"
              onClick={() => {
                setActiveDockTab('order_form');
                const el = document.querySelector('.dock-card');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <Zap size={16} /> Order Router
            </button>
            <button
              className="trading-btn-hero-secondary"
              onClick={handlePromptCancelAll}
            >
              <AlertOctagon size={16} /> Emergency Kill-Switch
            </button>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="trading-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Active Symbol</span>
              <span className="trading-telemetry-value">
                {tradeSymbol} · NSE
              </span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Last Traded Price</span>
              <span className={`trading-telemetry-value ${isUp ? 'profit' : 'loss'}`}>
                {formatCurrency(currentLtp)} ({formatPercent(changePct)})
              </span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Session Range</span>
              <span className="trading-telemetry-value">
                {formatCurrency(lowPrice)} - {formatCurrency(highPrice)}
              </span>
            </div>
            <div className="trading-telemetry-item v-hero-telemetry-item">
              <span className="trading-telemetry-label">Routing Status</span>
              <span className="trading-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                Hamilton Split Active
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          EXECUTION WORKSPACE & DEPTH
          ────────────────────────────────────────────────────────────────── */}
      <section className="trading-bento-section">
        <div className="trading-section-header">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <h2 className="trading-section-heading">Execution Workspace &amp; Depth</h2>
            <SectionHelpButton guideKey="trading" />
          </div>
        </div>

        <div className="trading-bento-grid">
          {/* Cell 1: Active Symbol Telemetry & Price Channel Radar (8 cols x 2 rows = 16 units) */}
          <div className="trading-cell-radar">
            <div role="button" tabIndex={0} className="trading-bento-card" onClick={() => setActiveDockTab('order_form')} onKeyDown={onButtonKeyDown(() => setActiveDockTab('order_form'))}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                    Active Symbol Telemetry · {tradeSymbol}
                  </span>
                  <span className="mono" style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                    OPEN ROUTER →
                  </span>
                </div>

                <div className="trading-radar-body">
                  <div className="trading-radar-hero-price">
                    <div>
                      <div className="trading-radar-ltp"><ShimmerPrice value={currentLtp} /></div>
                      <div className={`mono ${isUp ? 'profit' : 'loss'}`} style={{ fontSize: '12px', fontWeight: 700, marginTop: '2px' }}>
                        {isUp ? '+' : ''}{formatPercent(changePct)} Today
                      </div>
                    </div>

                    <div role="presentation" className="trading-radar-quick-actions" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        className="trading-fast-buy-btn"
                        onClick={() => handleQuickTrade(tradeSymbol, 'BUY', currentLtp)}
                        title={`Instant Buy ${tradeSymbol}`}
                      >
                        <TrendingUp size={13} /> Quick BUY
                      </button>
                      <button
                        type="button"
                        className="trading-fast-sell-btn"
                        onClick={() => handleQuickTrade(tradeSymbol, 'SELL', currentLtp)}
                        title={`Instant Sell ${tradeSymbol}`}
                      >
                        <TrendingDown size={13} /> Quick SELL
                      </button>
                    </div>
                  </div>

                  <div className="trading-channel-bar-wrap">
                    <div className="trading-channel-labels">
                      <span>Low: {formatCurrency(lowPrice)}</span>
                      <span>Volume: {volume.toLocaleString()}</span>
                      <span>High: {formatCurrency(highPrice)}</span>
                    </div>
                    <div className="trading-channel-track">
                      <div
                        className="trading-channel-fill"
                        style={{
                          width: `${Math.max(10, Math.min(95, highPrice > lowPrice ? ((currentLtp - lowPrice) / (highPrice - lowPrice)) * 100 : 50))}%`
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Exchange: National Stock Exchange (NSE)</span>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  Live Tick Data Synced
                </span>
              </div>
            </div>
          </div>

          {/* Cell 2: Multi-Broker Gateway Health & Status (4 cols x 2 rows = 8 units) */}
          <div className="trading-cell-health">
            <div role="button" tabIndex={0} className="trading-bento-card" onClick={() => setActiveDockTab('audit_log')} onKeyDown={onButtonKeyDown(() => setActiveDockTab('audit_log'))}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                    Gateway Health
                  </span>
                  <span
                    className="mono"
                    style={{ fontSize: '10px', color: 'var(--accent-cyan)', fontWeight: 700, cursor: 'pointer' }}
                    onClick={() => {
                      setActiveLowerTab('audit_log');
                      document.querySelector('.terminal-pane-positions')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    ORDER BOOK →
                  </span>
                </div>

                <div className="trading-health-body">
                  <div className="trading-health-item">
                    <span className="trading-health-label">Broker Link</span>
                    <span className="trading-health-val" style={{ color: 'var(--profit-green)' }}>
                      Zerodha / Upstox Online
                    </span>
                  </div>
                  <div className="trading-health-item">
                    <span className="trading-health-label">Order Distribution</span>
                    <span className="trading-health-val" style={{ color: 'var(--accent-amber)' }}>
                      Hamilton Pro-Rata
                    </span>
                  </div>
                  <div className="trading-health-item">
                    <span className="trading-health-label">Orders Logged</span>
                    <span className="trading-health-val mono">
                      {activeExecutionLogs.length} Executions
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCircle2 size={12} /> Execution Latency: Sub-second
                </span>
              </div>
            </div>
          </div>

          {/* Cell 3: Order Router Dock Trigger (3 cols x 1 row = 3 units) */}
          <div className="trading-cell-metric-1">
            <div
              className="trading-bento-card"
              onClick={() => {
                setActiveDockTab('order_form');
                document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Order Router</span>
                <Zap size={14} color="var(--accent-cyan)" />
              </div>
              <div className="mono" style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15, marginBottom: '6px' }}>
                Multi-Vault Basket
              </div>
              <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>
                Split by weights →
              </div>
            </div>
          </div>

          {/* Cell 4: Smart Trailing Stop Trigger (3 cols x 1 row = 3 units) */}
          <div className="trading-cell-metric-2">
            <div
              className="trading-bento-card"
              onClick={() => {
                setActiveDockTab('trailing_stop');
                document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Trailing Stop</span>
                <Target size={14} color="var(--accent-amber)" />
              </div>
              <div className="mono" style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent-amber)', lineHeight: 1.15, marginBottom: '6px' }}>
                Dynamic SL Engine
              </div>
              <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>
                Auto-ratchet protection →
              </div>
            </div>
          </div>

          {/* Cell 5: GTT Manager Trigger (3 cols x 1 row = 3 units) */}
          <div className="trading-cell-metric-3">
            <div
              className="trading-bento-card"
              onClick={() => {
                setActiveDockTab('gtt');
                document.querySelector('.terminal-pane-order')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>GTT Manager</span>
                <Activity size={14} color="var(--accent-violet)" />
              </div>
              <div className="mono" style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent-violet)', lineHeight: 1.15, marginBottom: '6px' }}>
                Standing Triggers
              </div>
              <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-violet)' }}>
                1-Year Good-Til-Triggered →
              </div>
            </div>
          </div>

          {/* Cell 6: Unified Order Book Trigger (3 cols x 1 row = 3 units) */}
          <div className="trading-cell-metric-4">
            <div
              className="trading-bento-card"
              onClick={() => {
                setActiveLowerTab('audit_log');
                document.querySelector('.terminal-pane-positions')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Unified Order Book</span>
                <BookOpen size={14} color="var(--accent-cyan)" />
              </div>
              <div className="mono" style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent-cyan)', lineHeight: 1.15, marginBottom: '6px' }}>
                {todayExecutionLogs.length} Orders Today
              </div>
              <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>
                Open ({openOrdersList.length}) · Fills ({executedOrdersList.length}) →
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Asset Command & Workspace Controls Header ── */}
      <div className="asset-command-bar">
        <div className="acb-left">
          <div className="acb-symbol-block">
            <span className="acb-symbol-name">{tradeSymbol}</span>
            <span className="acb-exchange-tag mono">NSE · EQ</span>
          </div>

          <div className="acb-price-block">
            <span className="acb-ltp mono"><ShimmerPrice value={currentLtp} /></span>
            <span className={`acb-change mono ${isUp ? 'profit' : 'loss'}`}>
              {isUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {formatPercent(changePct)}
            </span>
          </div>

          <span className="badge badge-success acb-guard-badge" style={{ fontSize: '10px', padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <ShieldCheck size={11} /> Guard Active
          </span>

          {/* Direct Buy & Sell Action Buttons */}
          <div className="acb-trade-actions">
            <button
              type="button"
              className="acb-buy-btn"
              onClick={() => {
                handleQuickTrade(tradeSymbol, 'BUY', currentLtp);
              }}
              title={`Execute Buy order for ${tradeSymbol}`}
            >
              <TrendingUp size={13} /> BUY
            </button>
            <button
              type="button"
              className="acb-sell-btn"
              onClick={() => {
                handleQuickTrade(tradeSymbol, 'SELL', currentLtp);
              }}
              title={`Execute Sell order for ${tradeSymbol}`}
            >
              <TrendingDown size={13} /> SELL
            </button>
          </div>

          <div className="acb-stats-divider" />

          <div className="acb-metrics-group">
            <div className="acb-metric">
              <span className="acb-metric-label">24h High</span>
              <span className="acb-metric-val mono">{formatCurrency(highPrice)}</span>
            </div>

            <div className="acb-metric">
              <span className="acb-metric-label">24h Low</span>
              <span className="acb-metric-val mono">{formatCurrency(lowPrice)}</span>
            </div>

            <div className="acb-metric">
              <span className="acb-metric-label">Volume</span>
              <span className="acb-metric-val mono">{volume.toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="acb-right">
          {/* Workspace Layout Switcher */}
          <div className="workspace-mode-selector" title="Switch Terminal Workspace Layout">
            <button
              className={`mode-btn ${workspaceMode === 'standard' ? 'active' : ''}`}
              onClick={() => setWorkspaceMode('standard')}
              title="Standard Dual-Pane Layout"
            >
              <LayoutGrid size={13} /> Standard
            </button>
            <button
              className={`mode-btn ${workspaceMode === 'chart_pro' ? 'active' : ''}`}
              onClick={() => setWorkspaceMode('chart_pro')}
              title="Chart Pro Expanded Mode"
            >
              <Maximize2 size={13} /> Chart Pro
            </button>
            <button
              className={`mode-btn ${workspaceMode === 'split_exec' ? 'active' : ''}`}
              onClick={() => setWorkspaceMode('split_exec')}
              title="Dual Execution Split Mode"
            >
              <SplitSquareVertical size={13} /> Split Exec
            </button>
            <button
              className={`mode-btn ${workspaceMode === 'surveillance' ? 'active' : ''}`}
              onClick={() => setWorkspaceMode('surveillance')}
              title="Surveillance & Depth Mode"
            >
              <BarChart2 size={13} /> Surveillance
            </button>
          </div>

          {/* Quick Toggle for Watchlist Sidebar */}
          {workspaceMode !== 'surveillance' && (
            <button
              className="btn-secondary toggle-sidebar-btn"
              onClick={() => setIsRightPanelOpen(!isRightPanelOpen)}
              title={isRightPanelOpen ? 'Collapse Watchlist' : 'Expand Watchlist'}
            >
              {isRightPanelOpen ? <EyeOff size={13} /> : <Eye size={13} />}
              {isRightPanelOpen ? 'Hide List' : 'Show List'}
            </button>
          )}
        </div>
      </div>

      {/* ── Mobile Viewport 3-Way Segment Switcher ── */}
      <div className="mobile-terminal-tabs">
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'chart' ? 'active' : ''}`}
          onClick={() => setMobileTab('chart')}
        >
          <BarChart2 size={13} /> Chart
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'order' ? 'active' : ''}`}
          onClick={() => setMobileTab('order')}
        >
          <Zap size={13} /> Order Router
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'watchlist' ? 'active' : ''}`}
          onClick={() => setMobileTab('watchlist')}
        >
          <LayoutGrid size={13} /> Watchlists
        </button>
      </div>

      {/* Panic Status Toast */}
      {panicToast && (
        <div className={`panic-toast-banner ${panicToast.type}`}>
          <AlertOctagon size={16} />
          <span>{panicToast.msg}</span>
        </div>
      )}

      {/* ── Terminal Workspace Layouts ── */}

      {/* 1. Standard Dual-Pane Layout */}
      {workspaceMode === 'standard' && (
        <div className="terminal-standard-flow" style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          {/* Top Surveillance & Chart Section */}
          <div className={`terminal-layout-standard ${!isRightPanelOpen ? 'sidebar-closed' : ''}`}>
            {/* Chart Column */}
            <div className="terminal-pane-chart" style={{ minWidth: 0, width: '100%' }}>
              <MultiChartGrid
                initialSymbol={tradeSymbol}
                availableSymbols={availableSymbols}
                holdingSymbols={holdingSymbols}
                activeTradeSymbol={tradeSymbol}
                quotes={quotes}
                onSelectTradeSymbol={handleSelectTradeSymbol}
                onQuickTrade={(sym, side) => handleQuickTrade(sym, side)}
              />
            </div>

            {/* Right Surveillance Sidebar */}
            {isRightPanelOpen && (
              <div className="terminal-pane-watchlist" style={{ minWidth: 0, width: '100%' }}>
                <WatchlistManager
                  onSelectSymbol={handleSelectTradeSymbol}
                  onQuickTrade={handleQuickTrade}
                  holdings={holdingsList}
                  accounts={accountsList}
                />
              </div>
            )}
          </div>

          {/* Full-Width Unified Execution Dock */}
          <div className="dock-card terminal-pane-order" style={{ width: '100%' }}>
            <div className="dock-header">
              <div className="dock-tabs">
                <button
                  className={`dock-tab-btn ${activeDockTab === 'order_form' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('order_form')}
                >
                  <Zap size={14} /> Order Router
                </button>
                <button
                  className={`dock-tab-btn trailing ${activeDockTab === 'trailing_stop' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('trailing_stop')}
                >
                  <Target size={14} /> Smart Trailing Stop
                </button>
                <button
                  className={`dock-tab-btn gtt ${activeDockTab === 'gtt' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('gtt')}
                >
                  <Activity size={14} /> GTT Manager
                </button>
                <button
                  className={`dock-tab-btn depth ${activeDockTab === 'market_depth' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('market_depth')}
                >
                  <BarChart2 size={14} /> L2 Market Depth
                </button>
              </div>

              <div className="dock-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn-dock-expand"
                  onClick={() => {
                    openQuickTrade({ symbol: tradeSymbol, initialPrice: currentLtp });
                  }}
                  title="Open Order Ticket in floating window"
                >
                  <Maximize2 size={12} /> Order Ticket
                </button>
                <button
                  type="button"
                  className="btn-panic-cancel"
                  onClick={handlePromptCancelAll}
                  title="Emergency Panic Switch: Cancel all open/pending orders across all connected vaults"
                >
                  <AlertOctagon size={13} /> Cancel All Orders
                </button>
              </div>
            </div>

            <div className="dock-body">
              {renderDockBody()}
            </div>
          </div>

          {/* Full-Width Real-Time Positions & Execution Console */}
          <div style={{ width: '100%' }}>
            {renderPositionsAndAuditDock()}
          </div>
        </div>
      )}

      {/* 2. Chart Pro Mode */}
      {workspaceMode === 'chart_pro' && (
        <div className="terminal-layout-chart_pro" style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          <div className="terminal-pane-chart" style={{ width: '100%' }}>
            <MultiChartGrid
              initialSymbol={tradeSymbol}
              availableSymbols={availableSymbols}
              holdingSymbols={holdingSymbols}
              activeTradeSymbol={tradeSymbol}
              quotes={quotes}
              onSelectTradeSymbol={handleSelectTradeSymbol}
              onQuickTrade={(sym, side) => handleQuickTrade(sym, side)}
            />
          </div>

          {/* If right panel is open in Chart Pro mode, show surveillance strip */}
          {isRightPanelOpen && (
            <div className="chart-pro-surveillance-row" style={{ width: '100%' }}>
              <div className="terminal-pane-watchlist" style={{ width: '100%' }}>
                <WatchlistManager
                  onSelectSymbol={handleSelectTradeSymbol}
                  onQuickTrade={handleQuickTrade}
                  holdings={holdingsList}
                  accounts={accountsList}
                />
              </div>
            </div>
          )}

          {/* Full-Width Unified Execution Dock */}
          <div className="dock-card terminal-pane-order" style={{ width: '100%' }}>
            <div className="dock-header">
              <div className="dock-tabs">
                <button
                  className={`dock-tab-btn ${activeDockTab === 'order_form' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('order_form')}
                >
                  <Zap size={14} /> Order Router
                </button>
                <button
                  className={`dock-tab-btn trailing ${activeDockTab === 'trailing_stop' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('trailing_stop')}
                >
                  <Target size={14} /> Smart Trailing Stop
                </button>
                <button
                  className={`dock-tab-btn gtt ${activeDockTab === 'gtt' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('gtt')}
                >
                  <Activity size={14} /> GTT Manager
                </button>
                <button
                  className={`dock-tab-btn depth ${activeDockTab === 'market_depth' ? 'active' : ''}`}
                  onClick={() => handleDockTabChange('market_depth')}
                >
                  <BarChart2 size={14} /> L2 Market Depth
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn-dock-expand"
                  onClick={() => {
                    openQuickTrade({ symbol: tradeSymbol, initialPrice: currentLtp });
                  }}
                  title="Open Order Ticket in floating window"
                >
                  <Maximize2 size={12} /> Order Ticket
                </button>
                <button
                  type="button"
                  className="btn-panic-cancel"
                  onClick={handlePromptCancelAll}
                  title="Emergency Panic Switch: Cancel all open/pending orders across all connected vaults"
                >
                  <AlertOctagon size={13} /> Cancel All Orders
                </button>
              </div>
            </div>
            <div className="dock-body">
              {renderDockBody()}
            </div>
          </div>

          {/* Full-Width Real-Time Positions & Execution Console */}
          <div style={{ width: '100%' }}>
            {renderPositionsAndAuditDock()}
          </div>
        </div>
      )}

      {/* 3. Split Execution Mode */}
      {workspaceMode === 'split_exec' && (
        <div className="terminal-layout-split_exec">
          {/* Left Split: Order Router & Fill Audit */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
            <div className="dock-card">
              <div className="dock-header">
                <span style={{ fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Zap size={15} color="var(--accent-cyan)" /> Fast Multi-Vault Order Router
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn-panic-cancel"
                    onClick={handlePromptCancelAll}
                    title="Emergency Panic Switch: Cancel all open/pending orders across all connected vaults"
                  >
                    <AlertOctagon size={12} /> Cancel All
                  </button>
                  <span className="acb-exchange-tag mono">{tradeSymbol}</span>
                </div>
              </div>
              <div className="dock-body">
                <OrderForm
                  initialSymbol={tradeSymbol}
                  initialPrice={currentLtp}
                  availableSymbols={availableSymbols}
                  initialSide={urlSide}
                  initialTriggerPrice={urlTriggerPrice}
                  initialStopLoss={urlStopLoss}
                  initialTarget={urlTarget1}
                  setupPattern={urlPattern}
                  setupMeta={urlSetupMeta}
                  onOrderExecuted={handleNewOrderExecuted}
                />
              </div>
            </div>

            {/* Real-Time Positions & Execution Console */}
            {renderPositionsAndAuditDock()}
          </div>

          {/* Right Split: Watchlist & Quick Execution */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
            <WatchlistManager
              onSelectSymbol={handleSelectTradeSymbol}
              onQuickTrade={handleQuickTrade}
              holdings={holdingsList}
              accounts={accountsList}
            />
          </div>
        </div>
      )}

      {/* 4. Surveillance & Depth Mode */}
      {workspaceMode === 'surveillance' && (
        <div className="terminal-layout-surveillance">
          {/* Col 1: Watchlist Manager */}
          <div style={{ minWidth: 0, width: '100%' }}>
            <WatchlistManager
              onSelectSymbol={handleSelectTradeSymbol}
              onQuickTrade={handleQuickTrade}
              holdings={holdingsList}
              accounts={accountsList}
            />
          </div>

          {/* Col 2: L2 Market Depth & Technicals */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
            <MarketDepthMatrix
              symbol={tradeSymbol}
              currentPrice={currentLtp}
              onSelectPrice={(price, side) => handleQuickTrade(tradeSymbol, side, price)}
            />
          </div>

          {/* Col 3: Fast Order Form & Real-Time Positions */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
            <div className="dock-card">
              <div className="dock-header">
                <span style={{ fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Zap size={14} color="var(--accent-cyan)" /> Direct Order Execution
                </span>
                <span className="acb-exchange-tag mono">{tradeSymbol}</span>
              </div>
              <div className="dock-body">
                <OrderForm
                  initialSymbol={tradeSymbol}
                  initialPrice={currentLtp}
                  availableSymbols={availableSymbols}
                  initialSide={urlSide}
                  initialTriggerPrice={urlTriggerPrice}
                  initialStopLoss={urlStopLoss}
                  initialTarget={urlTarget1}
                  setupPattern={urlPattern}
                  setupMeta={urlSetupMeta}
                  onOrderExecuted={handleNewOrderExecuted}
                />
              </div>
            </div>

            {/* Real-Time Positions & Execution Console */}
            {renderPositionsAndAuditDock()}
          </div>
        </div>
      )}
      </>
      )}

      {/* Mobile Sticky Quick Execution Action Bar */}
      <div className="mobile-trading-action-bar">
        <div className="mobile-bar-quick-tabs">
          <button
            type="button"
            className={`mobile-bar-tab-btn ${isMobileSheetOpen && mobileSheetTab === 'order' ? 'active' : ''}`}
            onClick={() => {
              setMobileSheetTab('order');
              setIsMobileSheetOpen(true);
            }}
          >
            <Zap size={13} />
            <span>Router</span>
          </button>
          <button
            type="button"
            className={`mobile-bar-tab-btn ${isMobileSheetOpen && mobileSheetTab === 'book' ? 'active' : ''}`}
            onClick={() => {
              setMobileSheetTab('book');
              setIsMobileSheetOpen(true);
            }}
          >
            <BookOpen size={13} />
            <span>Book ({activeExecutionLogs.length})</span>
          </button>
          <button
            type="button"
            className={`mobile-bar-tab-btn ${isMobileSheetOpen && mobileSheetTab === 'positions' ? 'active' : ''}`}
            onClick={() => {
              setMobileSheetTab('positions');
              setIsMobileSheetOpen(true);
            }}
          >
            <Layers size={13} />
            <span>Pos ({activePositions.length})</span>
          </button>
        </div>

        <div className="mobile-bar-trade-actions">
          <button
            type="button"
            className="mobile-bar-buy-btn"
            onClick={() => {
              handleQuickTrade(tradeSymbol, 'BUY', currentLtp);
            }}
          >
            <TrendingUp size={14} /> BUY
          </button>
          <button
            type="button"
            className="mobile-bar-sell-btn"
            onClick={() => {
              handleQuickTrade(tradeSymbol, 'SELL', currentLtp);
            }}
          >
            <TrendingDown size={14} /> SELL
          </button>
        </div>
      </div>

      {/* Touch-Friendly Mobile Execution Bottom Sheet */}
      <MobileExecutionBottomSheet
        isOpen={isMobileSheetOpen}
        onClose={() => setIsMobileSheetOpen(false)}
        activeTab={mobileSheetTab}
        onTabChange={setMobileSheetTab}
        tradeSymbol={tradeSymbol}
        currentLtp={currentLtp}
        availableSymbols={availableSymbols}
        onOrderExecuted={handleNewOrderExecuted}
        positions={positions}
        holdings={activeHoldings}
        executionLogs={executionLogs}
        tradeExecutionFilter={tradeExecutionFilter}
        setTradeExecutionFilter={setTradeExecutionFilter}
        onSquareOffPosition={(sym, side, price) => handleQuickTrade(sym, side, price)}
        onCancelOrder={(orderId) => handleCancelSingleOrder(orderId, accountsList[0]?.id || '', tradeSymbol)}
        onRefreshOrders={handleRefreshOrders}
        isRefreshingOrders={isRefreshingOrders}
      />

      {/* Emergency Panic Switch Confirmation Modal */}
      {showPanicModal && typeof document !== 'undefined' && createPortal(
        <div role="presentation" className="panic-modal-overlay" onClick={() => setShowPanicModal(false)}>
          <div role="presentation" className="panic-modal-card" onClick={e => e.stopPropagation()}>
            <div className="panic-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-rose)' }}>
                <AlertOctagon size={20} />
                <span style={{ fontWeight: 800, fontSize: '14px', letterSpacing: '0.04em' }}>EMERGENCY KILL-SWITCH: CANCEL ALL ORDERS</span>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px', border: 'none', background: 'transparent' }}
                onClick={() => setShowPanicModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="panic-modal-body">
              <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.5', color: 'var(--text-secondary)' }}>
                Are you sure you want to trigger the <strong style={{ color: 'var(--accent-rose)' }}>Emergency Kill-Switch</strong>?
              </p>
              <div className="panic-warning-box">
                <AlertTriangle size={16} style={{ flexShrink: 0, color: 'var(--accent-amber)' }} />
                <span>
                  This immediately sends bulk cancellation requests for <strong>ALL open, pending, and SL/GTT orders</strong> across all connected multi-broker family vaults (Zerodha, Upstox, Groww, AngelOne).
                </span>
              </div>

              <div style={{ marginTop: '12px', padding: '10px 12px', background: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.25)', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <input
                  type="checkbox"
                  id="panic-flush-positions"
                  checked={flushPositions}
                  onChange={e => setFlushPositions(e.target.checked)}
                  style={{ marginTop: '3px', cursor: 'pointer' }}
                />
                <label htmlFor="panic-flush-positions" style={{ fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer', lineHeight: '1.4' }}>
                  <strong>SEBI Emergency Position Flusher &amp; Segment Freeze</strong>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Square off open positions immediately with Market Price Protection (MPP) and engage SEBI Kill Switch on F&amp;O segments.
                  </div>
                </label>
              </div>
            </div>

            <div className="panic-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowPanicModal(false)}
                disabled={isCancellingAll}
              >
                Cancel &amp; Keep Orders Active
              </button>
              <HoldToConfirmButton
                className="btn-panic-confirm"
                onConfirm={handleCancelAllOrders}
                holdHint="Hold to cancel all"
                disabled={isCancellingAll}
              >
                {isCancellingAll ? 'Cancelling All Orders...' : 'Yes, Cancel All Open Orders Now'}
              </HoldToConfirmButton>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* Universal Pre-Flight Instruction Verification Modal */}
      {Boolean(preFlightInstruction) && (
        <OrderPreFlightModal
          isOpen={true}
          instruction={preFlightInstruction}
          isSubmitting={isSubmittingPreFlight}
          onConfirm={handleConfirmPreFlight}
          onCancel={() => setPreFlightInstruction(null)}
        />
      )}
      </Suspense>
    </main>
  );
}
