import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { OrderForm } from '../components/OrderForm';
import { TrailingStopPanel } from '../components/TrailingStopPanel';
import { WatchlistManager } from '../components/WatchlistManager';
import { QuickTradeDrawer } from '../components/QuickTradeDrawer';
import { MultiChartGrid } from '../components/MultiChartGrid';
import { MarketDepthMatrix } from '../components/MarketDepthMatrix';
import { MarketTicker } from '../components/MarketTicker';
import { GTTManager } from '../components/GTTManager';
import { EmptyState } from '../components/common/StateView';
import { useMarketData } from '../hooks/useMarketData';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { BrokerLogo } from '../components/BrokerLogo';
import { OrderPreFlightModal, PreFlightInstruction } from '../components/common/OrderPreFlightModal';
import { fetchInstrumentAnalytics, fetchHoldings, fetchWatchlists, cancelAllOrders, fetchPositions, fetchAllOrders, cancelOrder, modifyOrder, fetchAccounts } from '../utils/api';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { 
  CheckCircle2, ShieldCheck, Target, Zap, Activity, BarChart2, 
  LayoutGrid, Eye, EyeOff, Maximize2, SplitSquareVertical,
  TrendingUp, TrendingDown, AlertOctagon, AlertTriangle, X,
  ArrowRight, FileSpreadsheet, Sliders, Layers, BookOpen, Clock,
  Edit3, Search, RefreshCw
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
}

type WorkspaceMode = 'standard' | 'chart_pro' | 'split_exec' | 'surveillance';
type DockTab = 'order_form' | 'trailing_stop' | 'gtt' | 'market_depth' | 'audit_log';

const DEFAULT_BENCHMARKS = [
  'NIFTY 50', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX',
  'NIFTY IT', 'NIFTY AUTO', 'NIFTY PHARMA', 'NIFTY FMCG', 'NIFTY METAL'
];

const DEFAULT_POPULAR_EQUITIES = [
  'RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'BHARTIARTL',
  'ITC', 'SBIN', 'LT', 'KOTAKBANK', 'AXISBANK', 'BAJFINANCE',
  'TATAMOTORS', 'MARUTI', 'SUNPHARMA', 'TITAN', 'BAJAJFINSV',
  'ADANIENT', 'ADANIPORTS', 'TATASTEEL', 'JSWSTEEL', 'POWERGRID',
  'NTPC', 'ONGC', 'COALINDIA', 'HCLTECH', 'WIPRO', 'TECHM',
  'ULTRACEMCO', 'ASIANPAINT', 'BEL', 'HAL', 'ZOMATO', 'IRFC', 'BSE', 'CDSL'
];

const DEFAULT_HOT_DERIVATIVES = [
  'NIFTY26NOVFUT', 'BANKNIFTY26NOVFUT', 'FINNIFTY26NOVFUT', 
  'RELIANCE26NOVFUT', 'NIFTY26N0323050CE', 'NIFTY26N0323050PE'
];

export function Trading() {
  const [tradeSymbol, setTradeSymbol] = useState<string>('NIFTY 50');
  const [availableSymbols, setAvailableSymbols] = useState<string[]>([
    ...DEFAULT_BENCHMARKS,
    ...DEFAULT_HOT_DERIVATIVES,
    ...DEFAULT_POPULAR_EQUITIES
  ]);
  const [holdingSymbols, setHoldingSymbols] = useState<string[]>([]);
  const [tickerSymbols, setTickerSymbols] = useState<string[]>([
    'NIFTY 50', 'BANKNIFTY', 'NIFTY26NOVFUT', 'BANKNIFTY26NOVFUT'
  ]);
  const { quotes } = useMarketData(tickerSymbols);
  const [isQuickTradeOpen, setIsQuickTradeOpen] = useState(false);
  const [ohlcHistory, setOhlcHistory] = useState<any[]>([]);

  const handleSelectTradeSymbol = (sym: string) => {
    const cleanSym = sym.trim().toUpperCase();
    if (!cleanSym) return;
    setTradeSymbol(cleanSym);
    setAvailableSymbols(prev => prev.includes(cleanSym) ? prev : [cleanSym, ...prev]);
    setTickerSymbols(prev => prev.includes(cleanSym) ? prev : [cleanSym, ...prev]);
  };
  
  // Workspace Modes: 'standard' | 'chart_pro' | 'split_exec' | 'surveillance'
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => {
    return (localStorage.getItem('vaultra_workspace_mode') as WorkspaceMode) || 'standard';
  });

  // Mobile Ergonomic Viewport Segment
  type MobileTerminalTab = 'chart' | 'order' | 'watchlist';
  const [mobileTab, setMobileTab] = useState<MobileTerminalTab>('chart');

  // Collapsible Surveillance Sidebar
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    return localStorage.getItem('vaultra_show_sidebar') !== 'false';
  });

  // Unified Order Book Sample Fallback for Immediate Day Blotter Representation
  const INITIAL_DEMO_ORDERS: ExecutionRecord[] = [
    {
      id: 'ORD-849201',
      time: '09:22:15',
      symbol: 'RELIANCE',
      txType: 'BUY',
      qty: 25,
      price: 1280.00,
      triggerPrice: 0,
      avgPrice: 0,
      filledQty: 0,
      orderType: 'LIMIT',
      product: 'CNC',
      estValue: 32000.00,
      accountsCount: 1,
      status: 'OPEN',
      message: 'Limit order pending on NSE',
      broker: 'ZERODHA',
      accountId: 'LV5439',
      exchangeOrderId: '110000001849201'
    },
    {
      id: 'ORD-849202',
      time: '09:28:44',
      symbol: 'TATAMOTORS',
      txType: 'SELL',
      qty: 50,
      price: 885.00,
      triggerPrice: 880.00,
      avgPrice: 0,
      filledQty: 0,
      orderType: 'SL',
      product: 'CNC',
      estValue: 44250.00,
      accountsCount: 1,
      status: 'TRIGGER PENDING',
      message: 'SL trigger placed at 880.00',
      broker: 'ZERODHA',
      accountId: 'LV5439',
      exchangeOrderId: '110000001849202'
    },
    {
      id: 'ORD-739182',
      time: '09:45:10',
      symbol: 'TCS',
      txType: 'BUY',
      qty: 10,
      price: 4120.00,
      triggerPrice: 0,
      avgPrice: 4118.50,
      filledQty: 10,
      orderType: 'MARKET',
      product: 'CNC',
      estValue: 41185.00,
      accountsCount: 1,
      status: 'COMPLETE',
      message: 'Order executed at 4118.50',
      broker: 'ZERODHA',
      accountId: 'LV5439',
      exchangeOrderId: '110000001739182'
    },
    {
      id: 'ORD-629174',
      time: '10:02:30',
      symbol: 'INFY',
      txType: 'SELL',
      qty: 40,
      price: 1850.00,
      triggerPrice: 0,
      avgPrice: 1850.00,
      filledQty: 40,
      orderType: 'LIMIT',
      product: 'CNC',
      estValue: 74000.00,
      accountsCount: 1,
      status: 'COMPLETE',
      message: 'Filled on exchange',
      broker: 'UPSTOX',
      accountId: 'EOF450',
      exchangeOrderId: '110000001629174'
    },
    {
      id: 'ORD-519283',
      time: '10:15:02',
      symbol: 'HDFCBANK',
      txType: 'BUY',
      qty: 100,
      price: 1720.00,
      triggerPrice: 0,
      avgPrice: 0,
      filledQty: 0,
      orderType: 'LIMIT',
      product: 'MIS',
      estValue: 172000.00,
      accountsCount: 1,
      status: 'REJECTED',
      message: 'RMS: Insufficient intraday margin. Required ₹1,72,000, Available ₹1,45,000.',
      broker: 'ZERODHA',
      accountId: 'XP0909',
      exchangeOrderId: '110000001519283'
    },
    {
      id: 'ORD-418274',
      time: '10:30:19',
      symbol: 'ICICIBANK',
      txType: 'BUY',
      qty: 30,
      price: 1240.00,
      triggerPrice: 0,
      avgPrice: 0,
      filledQty: 0,
      orderType: 'LIMIT',
      product: 'CNC',
      estValue: 37200.00,
      accountsCount: 1,
      status: 'CANCELLED',
      message: 'Cancelled by user at 10:32:00',
      broker: 'ZERODHA',
      accountId: 'LV5439',
      exchangeOrderId: '110000001418274'
    }
  ];

  // Dock Active Tab
  const [activeDockTab, setActiveDockTab] = useState<DockTab>('order_form');
  const [executionLogs, setExecutionLogs] = useState<ExecutionRecord[]>(INITIAL_DEMO_ORDERS);
  const [showPanicModal, setShowPanicModal] = useState(false);
  const [isCancellingAll, setIsCancellingAll] = useState(false);
  const [panicToast, setPanicToast] = useState<{ msg: string; type: 'success' | 'error' | 'warning' } | null>(null);

  // Unified Order Book Sub-Views & Filters
  type OrderBookSubView = 'all' | 'open' | 'executed' | 'failed';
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
  const [accountsList, setAccountsList] = useState<any[]>([]);
  const [isRefreshingOrders, setIsRefreshingOrders] = useState<boolean>(false);

  // Real-Time Positions & Lower Console State
  type LowerConsoleTab = 'positions' | 'audit_log' | 'gtt' | 'trailing_stop';
  const [activeLowerTab, setActiveLowerTab] = useState<LowerConsoleTab>('positions');
  const [positions, setPositions] = useState<any[]>([]);
  const [holdingsList, setHoldingsList] = useState<any[]>([]);

  useEffect(() => {
    fetchAccounts().then(accs => {
      if (Array.isArray(accs)) setAccountsList(accs);
    }).catch(() => {});
  }, []);

  // ── Derived Order Book Views & Metrics ──
  const openOrdersList = useMemo(() => {
    return executionLogs.filter(o => ['OPEN', 'TRIGGER PENDING', 'PENDING', 'SUBMITTED'].includes((o.status || '').toUpperCase()));
  }, [executionLogs]);

  const executedOrdersList = useMemo(() => {
    return executionLogs.filter(o => ['COMPLETE', 'COMPLETED', 'FILLED'].includes((o.status || '').toUpperCase()));
  }, [executionLogs]);

  const failedOrdersList = useMemo(() => {
    return executionLogs.filter(o => ['CANCELLED', 'CANCELED', 'REJECTED'].includes((o.status || '').toUpperCase()));
  }, [executionLogs]);

  const displayedOrders = useMemo(() => {
    let list = executionLogs;
    if (orderBookSubView === 'open') list = openOrdersList;
    else if (orderBookSubView === 'executed') list = executedOrdersList;
    else if (orderBookSubView === 'failed') list = failedOrdersList;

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
  }, [executionLogs, orderBookSubView, orderBookAccountFilter, orderBookSearch, openOrdersList, executedOrdersList, failedOrdersList]);

  // Executed summary metrics
  const executedMetrics = useMemo(() => {
    const totalFilledVal = executedOrdersList.reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const buyVal = executedOrdersList.filter(o => o.txType === 'BUY').reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const sellVal = executedOrdersList.filter(o => o.txType === 'SELL').reduce((sum, o) => sum + (o.qty * (o.avgPrice || o.price || 0)), 0);
    const totalShares = executedOrdersList.reduce((sum, o) => sum + o.qty, 0);
    return { totalFilledVal, buyVal, sellVal, totalShares, count: executedOrdersList.length };
  }, [executedOrdersList]);

  const loadPositionsData = async () => {
    try {
      const [posData, hData, ordData] = await Promise.all([
        fetchPositions(),
        fetchHoldings(),
        fetchAllOrders()
      ]);
      if (Array.isArray(posData)) {
        setPositions(posData);
      }
      if (Array.isArray(hData)) {
        setHoldingsList(hData);
      }
      if (Array.isArray(ordData) && ordData.length > 0) {
        const mapped: ExecutionRecord[] = ordData.map((o: any) => {
          const qty = Number(o.quantity || o.qty || 0);
          const price = Number(o.price || 0);
          const avgPrice = Number(o.average_price || o.averagePrice || o.avg_price || 0);
          const st = String(o.status || 'COMPLETE').toUpperCase();
          const filled = Number(o.filled_quantity || o.filled_qty || (st === 'COMPLETE' ? qty : 0));
          return {
            id: o.order_id || o.orderId || `ORD-${Date.now().toString().slice(-6)}`,
            time: o.timestamp ? new Date(o.timestamp).toLocaleTimeString('en-US', { hour12: false }) : (o.order_timestamp || new Date().toLocaleTimeString('en-US', { hour12: false })),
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
            message: o.status_message || o.statusMessage || (st === 'COMPLETE' ? 'Executed successfully' : ''),
            broker: o.broker || 'ZERODHA',
            accountId: o.account_id || o.accountId || 'LV5439',
            exchangeOrderId: o.exchange_order_id || ''
          };
        });

        setExecutionLogs(prev => {
          const existingIds = new Set(mapped.map(m => m.id));
          const demoFallback = prev.filter(d => !existingIds.has(d.id));
          return [...mapped, ...demoFallback];
        });
      }
    } catch (err) {
      console.warn('[Trading] Failed to load positions/audit data:', err);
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
      setPanicToast({
        msg: `Failed to cancel order ${orderId}: ${err?.message || err}`,
        type: 'warning'
      });
    }
  };

  const handlePromptCancelSingleOrder = (ord: ExecutionRecord) => {
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';
    if (isAutoApprove) {
      handleCancelSingleOrder(ord.id, ord.accountId || 'LV5439', ord.symbol);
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
        accountId: ord.accountId || 'LV5439',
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
      await modifyOrder(isModifyingOrder.id, isModifyingOrder.accountId || 'LV5439', {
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
        accountId: isModifyingOrder.accountId || 'LV5439',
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
          accountId: o.accountId || 'LV5439',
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
        await cancelOrder(preFlightInstruction.orderId!, preFlightInstruction.accountId || 'LV5439');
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
    setIsCancellingAll(true);
    try {
      const res = await cancelAllOrders();
      const count = res?.count ?? 0;
      setPanicToast({
        msg: `Emergency Kill-Switch: Cancelled ${count} pending orders across all vaults.`,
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
          product: 'EMERGENCY',
          estValue: 0,
          accountsCount: 4,
          status: 'CANCELLED',
          message: `Emergency Kill-Switch: Cancelled ${count} orders`
        },
        ...prev
      ]);
    } catch (err: any) {
      setPanicToast({
        msg: `Failed to cancel orders: ${err?.message || err}`,
        type: 'error'
      });
    } finally {
      setIsCancellingAll(false);
      setShowPanicModal(false);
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
        ...DEFAULT_HOT_DERIVATIVES,
        ...syms,
        ...wlSyms,
        ...DEFAULT_POPULAR_EQUITIES
      ]));

      setAvailableSymbols(combined);
      setTickerSymbols(Array.from(new Set([tradeSymbol, ...DEFAULT_BENCHMARKS, 'NIFTY26NOVFUT', 'BANKNIFTY26NOVFUT', ...syms])));
      
      if (syms.length > 0 && (!tradeSymbol || tradeSymbol === 'NIFTY 50')) {
        setTradeSymbol(syms[0]);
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

  const [quickTradeSide, setQuickTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [quickTradeSymbol, setQuickTradeSymbol] = useState<string>(tradeSymbol);
  const [quickTradePrice, setQuickTradePrice] = useState<number>(0);

  const handleQuickTrade = (sym: string, side: 'BUY' | 'SELL' = 'BUY', price?: number) => {
    setTradeSymbol(sym);
    setQuickTradeSymbol(sym);
    setQuickTradeSide(side);
    const resolvedPrice = price || quotes[sym.toUpperCase()]?.ltp || currentLtp;
    setQuickTradePrice(resolvedPrice);
    setIsQuickTradeOpen(true);
  };

  const handleNewOrderExecuted = (newRecord: ExecutionRecord) => {
    setExecutionLogs(prev => [newRecord, ...prev]);
    loadPositionsData();
  };

  // Active Symbol Metrics
  const activeQuote = quotes[tradeSymbol.toUpperCase()];
  const currentLtp = activeQuote?.ltp || (ohlcHistory.length ? ohlcHistory[ohlcHistory.length - 1].close : 1335.0);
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
          <MarketDepthMatrix symbol={tradeSymbol} currentPrice={currentLtp} />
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
              <span className="order-book-pill-count mono">{executionLogs.length}</span>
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
                <>
                  <option value="LV5439">MANV (LV5439)</option>
                  <option value="EOF450">MANV HUF (EOF450)</option>
                  <option value="XP0909">SARV (XP0909)</option>
                  <option value="RNC766">RNC (RNC766)</option>
                </>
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
            </div>
          ) : (
            <table className="terminal-positions-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Order ID</th>
                  <th>Instrument</th>
                  <th>Side</th>
                  {orderBookSubView === 'executed' ? (
                    <>
                      <th className="right-align">Executed Qty</th>
                      <th className="right-align">Avg Fill Price</th>
                      <th className="right-align">Trade Value</th>
                    </>
                  ) : orderBookSubView === 'open' ? (
                    <>
                      <th className="right-align">Pending Qty</th>
                      <th className="right-align">Limit Price</th>
                      <th className="right-align">Trigger Price</th>
                      <th>Order Type</th>
                    </>
                  ) : orderBookSubView === 'failed' ? (
                    <>
                      <th className="right-align">Attempted Qty</th>
                      <th className="right-align">Price &amp; Type</th>
                      <th>Reason / Explanation</th>
                    </>
                  ) : (
                    <>
                      <th className="right-align">Qty (Filled / Total)</th>
                      <th className="right-align">Price / Avg</th>
                      <th>Type &amp; Product</th>
                    </>
                  )}
                  <th>Status</th>
                  <th>Account Vault</th>
                  {(orderBookSubView === 'open' || orderBookSubView === 'all') && (
                    <th className="right-align">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {displayedOrders.map(ord => {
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
                        {ord.time}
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
                            {ord.triggerPrice ? formatCurrency(ord.triggerPrice) : '—'}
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
                          <BrokerLogo broker={ord.broker || 'ZERODHA'} size="xs" />
                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            {ord.accountId || 'LV5439'}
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
        </div>

        {/* ── Modal: Modify Order Popover ── */}
        {isModifyingOrder && (
          <div className="order-modify-modal-backdrop" onClick={() => setIsModifyingOrder(null)}>
            <div className="order-modify-modal-card" onClick={e => e.stopPropagation()}>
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
    const totalPnl = positions.reduce((sum, p) => sum + (p.pnl || p.total_pnl || 0), 0);
    const totalInvested = positions.reduce((sum, p) => sum + ((p.avgPrice || p.avg_price || 0) * (p.qty || p.total_qty || 0)), 0);

    return (
      <div className="dock-card terminal-pane-positions">
        <div className="dock-header">
          <div className="dock-tabs">
            <button
              type="button"
              className={`dock-tab-btn ${activeLowerTab === 'positions' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('positions')}
            >
              <Layers size={14} /> Open Positions &amp; Holdings
              <span className="dock-badge-count mono">{positions.length || holdingsList.length}</span>
            </button>

            <button
              type="button"
              className={`dock-tab-btn audit ${activeLowerTab === 'audit_log' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('audit_log')}
            >
              <BookOpen size={14} /> Order Book
              <span className="dock-badge-count mono">{executionLogs.length}</span>
            </button>

            <button
              type="button"
              className={`dock-tab-btn gtt ${activeLowerTab === 'gtt' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('gtt')}
            >
              <Activity size={14} /> GTT Manager
            </button>

            <button
              type="button"
              className={`dock-tab-btn trailing ${activeLowerTab === 'trailing_stop' ? 'active' : ''}`}
              onClick={() => setActiveLowerTab('trailing_stop')}
            >
              <Target size={14} /> Smart Trailing Stop
            </button>
          </div>

          <div className="terminal-pos-header-actions">
            <span className="mono bold" style={{ fontSize: '11.5px', color: totalPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
              MTM: {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
            </span>
            <button
              type="button"
              className="btn-dock-action"
              onClick={loadPositionsData}
              title="Refresh Real-Time Positions & Execution Log"
            >
              <Zap size={12} /> Refresh
            </button>
          </div>
        </div>

        <div className="dock-body" style={{ padding: 0 }}>
          {activeLowerTab === 'positions' && (
            <div>
              {/* Desktop 5-Column High-Density Table */}
              <div className="terminal-positions-table-wrap">
                <table className="terminal-positions-table">
                  <thead>
                    <tr>
                      <th>Instrument</th>
                      <th>Qty &amp; Product</th>
                      <th className="right-align">Avg / LTP</th>
                      <th className="right-align">Unrealized P&amp;L</th>
                      <th className="right-align">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.length > 0 ? (
                      positions.map((pos, pIdx) => {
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
                                <span className={`terminal-pos-tag ${isDerivative ? 'nrml' : 'cnc'}`}>
                                  {isDerivative ? 'F&O' : 'EQ'}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className="mono bold">{pos.qty || pos.total_qty}</span>
                              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>
                                {pos.product || 'NRML'}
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
                                  onClick={() => handleQuickTrade(pos.symbol, 'SELL', ltp)}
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
                      // Show held portfolio equities
                      holdingsList.slice(0, 6).map((h, hIdx) => {
                        const pnl = h.pnl || h.total_pnl || 0;
                        const avg = h.avgPrice || h.avg_price || 0;
                        const ltp = h.currentPrice || h.current_price || 0;
                        const pnlPct = h.pnlPct || h.pnl_pct || 0;

                        return (
                          <tr key={hIdx} className="terminal-pos-row">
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
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Native Position Cards (0 horizontal scroll) */}
              <div className="terminal-positions-mobile-list">
                {positions.length > 0 ? (
                  positions.map((pos, pIdx) => {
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
                            <span className={`terminal-pos-tag ${isDerivative ? 'nrml' : 'cnc'}`}>
                              {isDerivative ? 'F&O' : 'EQ'}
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
                            onClick={() => handleQuickTrade(pos.symbol, 'SELL', ltp)}
                            title={`Square off ${pos.symbol}`}
                          >
                            Exit
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  holdingsList.slice(0, 6).map((h, hIdx) => {
                    const pnl = h.pnl || h.total_pnl || 0;
                    const avg = h.avgPrice || h.avg_price || 0;
                    const ltp = h.currentPrice || h.current_price || 0;
                    const pnlPct = h.pnlPct || h.pnl_pct || 0;

                    return (
                      <div key={hIdx} className="terminal-pos-card">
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
                )}
              </div>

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
                    Zerodha LV5439 Online
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeLowerTab === 'audit_log' && renderUnifiedOrderBook()}
          {activeLowerTab === 'gtt' && <GTTManager />}
          {activeLowerTab === 'trailing_stop' && (
            <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
          )}
        </div>
      </div>
    );
  };

  return (
    <main className={`trading-page-shell terminal-container overflow-x-hidden w-full max-w-full mobile-active-${mobileTab}`}>
      {/* Scope Ribbon (Desktop) */}
      <ScopeIndicatorBanner />

      {/* ── Top Market Ticker Strip ── */}
      <MarketTicker quotes={quotes} />

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 1: ATTENTION — CINEMATIC CENTER HERO
          Ultra-wide max-w-6xl container with strictly 2-line H1
          ────────────────────────────────────────────────────────────────── */}
      <section className="trading-hero-section">
        <div className="trading-hero-ambient-glow" />
        <div className="trading-hero-container">
          <div className="trading-hero-category">
            <Activity size={13} /> Multi-Broker Order Routing Engine
          </div>

          <h1 className="trading-hero-title">
            Multi-Broker Order Routing <span className="trading-hero-title-accent">Institutional Execution Terminal</span>
          </h1>

          <p className="trading-hero-subtitle">
            Sub-second WebSocket order dispatch, pro-rata allocation across family vaults, and automated trailing GTT execution.
          </p>

          <div className="trading-hero-actions">
            <button 
              className="trading-btn-hero-primary"
              onClick={() => {
                setActiveDockTab('order_form');
                const el = document.querySelector('.dock-card');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <Zap size={16} /> Dispatch Pro-Rata Basket
            </button>
            <button 
              className="trading-btn-hero-secondary"
              onClick={handlePromptCancelAll}
            >
              <AlertOctagon size={16} /> Emergency Kill-Switch (All Vaults)
            </button>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="trading-hero-telemetry-bar">
            <div className="trading-telemetry-item">
              <span className="trading-telemetry-label">Active Symbol</span>
              <span className="trading-telemetry-value">
                {tradeSymbol} · NSE
              </span>
            </div>
            <div className="trading-telemetry-item">
              <span className="trading-telemetry-label">Last Traded Price</span>
              <span className={`trading-telemetry-value ${isUp ? 'profit' : 'loss'}`}>
                {formatCurrency(currentLtp)} ({formatPercent(changePct)})
              </span>
            </div>
            <div className="trading-telemetry-item">
              <span className="trading-telemetry-label">Session Range</span>
              <span className="trading-telemetry-value">
                {formatCurrency(lowPrice)} — {formatCurrency(highPrice)}
              </span>
            </div>
            <div className="trading-telemetry-item">
              <span className="trading-telemetry-label">Routing Status</span>
              <span className="trading-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                Hamilton Split Active
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 2: INTEREST — MATHEMATICALLY GAPLESS BENTO GRID
          12 Columns x 3 Rows = 36 Units. grid-auto-flow: dense. Zero dead cells.
          ────────────────────────────────────────────────────────────────── */}
      <section className="trading-bento-section">
        <div className="trading-section-header">
          <div>
            <span className="trading-section-badge">Execution Radar &amp; Telemetry</span>
            <h2 className="trading-section-heading">Terminal Intelligence Grid</h2>
            <p className="trading-section-desc">Real-time price channel dynamics, broker gateway health, and instant order dock triggers.</p>
          </div>
        </div>

        <div className="trading-bento-grid">
          {/* Cell 1: Active Symbol Telemetry & Price Channel Radar (8 cols x 2 rows = 16 units) */}
          <div className="trading-cell-radar">
            <div className="trading-bento-card" onClick={() => setActiveDockTab('order_form')}>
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
                      <div className="trading-radar-ltp">{formatCurrency(currentLtp)}</div>
                      <div className={`mono ${isUp ? 'profit' : 'loss'}`} style={{ fontSize: '12px', fontWeight: 700, marginTop: '2px' }}>
                        {isUp ? '+' : ''}{formatPercent(changePct)} Today
                      </div>
                    </div>

                    <div className="trading-radar-quick-actions" onClick={e => e.stopPropagation()}>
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
            <div className="trading-bento-card" onClick={() => setActiveDockTab('audit_log')}>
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
                      {executionLogs.length} Executions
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
                {executionLogs.length} Orders Today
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
            <span className="acb-ltp mono">{formatCurrency(currentLtp)}</span>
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
          <BarChart2 size={13} /> Chart & Depth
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
        <div className={`terminal-layout-standard ${!isRightPanelOpen ? 'sidebar-closed' : ''}`}>
          {/* Main Column */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
            <div className="terminal-pane-chart">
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

            {/* Unified Execution Dock */}
            <div className="dock-card terminal-pane-order">
              <div className="dock-header">
                <div className="dock-tabs">
                  <button
                    className={`dock-tab-btn ${activeDockTab === 'order_form' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('order_form')}
                  >
                    <Zap size={14} /> Order Router
                  </button>
                  <button
                    className={`dock-tab-btn trailing ${activeDockTab === 'trailing_stop' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('trailing_stop')}
                  >
                    <Target size={14} /> Smart Trailing Stop
                  </button>
                  <button
                    className={`dock-tab-btn gtt ${activeDockTab === 'gtt' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('gtt')}
                  >
                    <Activity size={14} /> GTT Manager
                  </button>
                  <button
                    className={`dock-tab-btn depth ${activeDockTab === 'market_depth' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('market_depth')}
                  >
                    <BarChart2 size={14} /> L2 Market Depth
                  </button>
                  <button
                    className={`dock-tab-btn audit ${activeDockTab === 'audit_log' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('audit_log')}
                  >
                    <BookOpen size={14} /> Order Book
                    <span className="dock-badge-count mono">{executionLogs.length}</span>
                  </button>
                </div>

                <div className="dock-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn-dock-expand"
                    onClick={() => {
                      setQuickTradeSymbol(tradeSymbol);
                      setQuickTradePrice(currentLtp);
                      setIsQuickTradeOpen(true);
                    }}
                    title="Open Order Router in Full-Width Modal"
                  >
                    <Maximize2 size={12} /> Full Width Modal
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

            {/* Real-Time Positions & Execution Console */}
            {renderPositionsAndAuditDock()}
          </div>

          {/* Right Surveillance Sidebar */}
          {isRightPanelOpen && (
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
              <div className="terminal-pane-watchlist">
                <WatchlistManager 
                  onSelectSymbol={handleSelectTradeSymbol}
                  onQuickTrade={handleQuickTrade}
                />
              </div>
              <div className="terminal-pane-depth">
                <MarketDepthMatrix symbol={tradeSymbol} currentPrice={currentLtp} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Chart Pro Mode */}
      {workspaceMode === 'chart_pro' && (
        <div className="terminal-layout-chart_pro">
          <div className="terminal-pane-chart">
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

          <div className={`chart-pro-lower-grid ${!isRightPanelOpen ? 'sidebar-closed' : ''}`}>
            {/* Unified Execution Dock & Real-Time Positions */}
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
              <div className="dock-card terminal-pane-order">
                <div className="dock-header">
                  <div className="dock-tabs">
                    <button
                      className={`dock-tab-btn ${activeDockTab === 'order_form' ? 'active' : ''}`}
                      onClick={() => setActiveDockTab('order_form')}
                    >
                      <Zap size={14} /> Order Router
                    </button>
                    <button
                      className={`dock-tab-btn trailing ${activeDockTab === 'trailing_stop' ? 'active' : ''}`}
                      onClick={() => setActiveDockTab('trailing_stop')}
                    >
                      <Target size={14} /> Smart Trailing Stop
                    </button>
                    <button
                      className={`dock-tab-btn gtt ${activeDockTab === 'gtt' ? 'active' : ''}`}
                      onClick={() => setActiveDockTab('gtt')}
                    >
                      <Activity size={14} /> GTT Manager
                    </button>
                    <button
                      className={`dock-tab-btn audit ${activeDockTab === 'audit_log' ? 'active' : ''}`}
                      onClick={() => setActiveDockTab('audit_log')}
                    >
                      <BookOpen size={14} /> Order Book ({executionLogs.length})
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button
                      type="button"
                      className="btn-dock-expand"
                      onClick={() => {
                        setQuickTradeSymbol(tradeSymbol);
                        setQuickTradePrice(currentLtp);
                        setIsQuickTradeOpen(true);
                      }}
                      title="Open Order Router in Full-Width Modal"
                    >
                      <Maximize2 size={12} /> Full Width Modal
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

              {/* Real-Time Positions & Execution Console */}
              {renderPositionsAndAuditDock()}
            </div>

            {/* Right Panel */}
            {isRightPanelOpen && (
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
                <div className="terminal-pane-watchlist">
                  <WatchlistManager 
                    onSelectSymbol={handleSelectTradeSymbol}
                    onQuickTrade={handleQuickTrade}
                  />
                </div>
                <div className="terminal-pane-depth">
                  <MarketDepthMatrix symbol={tradeSymbol} currentPrice={currentLtp} />
                </div>
              </div>
            )}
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
                  onOrderExecuted={handleNewOrderExecuted}
                />
              </div>
            </div>

            {/* Real-Time Positions & Execution Console */}
            {renderPositionsAndAuditDock()}
          </div>

          {/* Right Split: Smart Trailing Stop & GTT / Watchlist */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
            <div className="dock-card">
              <div className="dock-header">
                <span style={{ fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Target size={15} color="var(--accent-amber)" /> Smart Trailing Stop Shield
                </span>
                <span className="mono" style={{ fontSize: '11.5px', color: 'var(--accent-amber)' }}>
                  LTP: {formatCurrency(currentLtp)}
                </span>
              </div>
              <div className="dock-body">
                <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
              </div>
            </div>

            <WatchlistManager 
              onSelectSymbol={handleSelectTradeSymbol}
              onQuickTrade={handleQuickTrade}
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
            />
          </div>

          {/* Col 2: L2 Market Depth & Technicals */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
            <MarketDepthMatrix symbol={tradeSymbol} currentPrice={currentLtp} />
            <div className="dock-card">
              <div className="dock-header">
                <span style={{ fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Target size={14} color="var(--accent-amber)" /> Active Trailing Stops
                </span>
              </div>
              <div className="dock-body">
                <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
              </div>
            </div>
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
                  onOrderExecuted={handleNewOrderExecuted}
                />
              </div>
            </div>

            {/* Real-Time Positions & Execution Console */}
            {renderPositionsAndAuditDock()}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 4: ACTION — STRATEGIC OPERATIONS LAUNCHPAD
          High-contrast action cards leading to execution hubs
          ────────────────────────────────────────────────────────────────── */}
      <section className="trading-action-launchpad">
        <div className="trading-section-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="trading-section-badge">Strategic Operations</span>
            <h2 className="trading-section-heading">Terminal Command Hub</h2>
            <p className="trading-section-desc">Quick-launch multi-vault rebalancing, tax-loss harvesting, or algorithmic strategy validation.</p>
          </div>
        </div>

        <div className="trading-launchpad-grid">
          <a href="/accounts" className="trading-action-card">
            <div>
              <div className="trading-action-card-title">
                <span>Multi-Vault Rebalancing</span>
                <Sliders size={16} color="var(--accent-amber)" />
              </div>
              <div className="trading-action-card-desc">
                Equalize or calibrate capital weightings across all 4 family vaults with 1-click execution.
              </div>
            </div>
            <div className="trading-action-card-arrow" style={{ color: 'var(--accent-amber)' }}>
              Configure Weights <ArrowRight size={13} />
            </div>
          </a>

          <a href="/reports" className="trading-action-card">
            <div>
              <div className="trading-action-card-title">
                <span>Tax &amp; Harvesting Suite</span>
                <FileSpreadsheet size={16} color="var(--profit-green)" />
              </div>
              <div className="trading-action-card-desc">
                Institutional STCG / LTCG schedules, tax harvesting engine, and dividend backoffice.
              </div>
            </div>
            <div className="trading-action-card-arrow" style={{ color: 'var(--profit-green)' }}>
              View Tax Reports <ArrowRight size={13} />
            </div>
          </a>

          <a href="/backtest" className="trading-action-card">
            <div>
              <div className="trading-action-card-title">
                <span>Strategy Backtesting</span>
                <TrendingUp size={16} color="var(--accent-violet)" />
              </div>
              <div className="trading-action-card-desc">
                VectorBT quant testing with Walk-Forward analysis and Monte Carlo parameter sweeps.
              </div>
            </div>
            <div className="trading-action-card-arrow" style={{ color: 'var(--accent-violet)' }}>
              Run Quant Engine <ArrowRight size={13} />
            </div>
          </a>

          <a href="/portfolio" className="trading-action-card">
            <div>
              <div className="trading-action-card-title">
                <span>Portfolio Allocator</span>
                <Layers size={16} color="var(--accent-cyan)" />
              </div>
              <div className="trading-action-card-desc">
                Consolidated asset allocation radar, sector exposure, and multi-vault holdings breakdown.
              </div>
            </div>
            <div className="trading-action-card-arrow" style={{ color: 'var(--accent-cyan)' }}>
              View Allocations <ArrowRight size={13} />
            </div>
          </a>
        </div>
      </section>

      {/* Quick Trade Floating Drawer */}
      <QuickTradeDrawer 
        isOpen={isQuickTradeOpen} 
        onClose={() => setIsQuickTradeOpen(false)} 
        initialSymbol={quickTradeSymbol}
        initialTxType={quickTradeSide}
        initialPrice={quickTradePrice}
      />

      {/* Mobile Sticky Buy/Sell Quick Bar */}
      <div className="mobile-trading-action-bar">
        <button 
          type="button" 
          className="mobile-buy-btn"
          onClick={() => {
            handleQuickTrade(tradeSymbol, 'BUY', currentLtp);
          }}
        >
          <TrendingUp size={16} /> BUY {tradeSymbol}
        </button>
        <button 
          type="button" 
          className="mobile-sell-btn"
          onClick={() => {
            handleQuickTrade(tradeSymbol, 'SELL', currentLtp);
          }}
        >
          <TrendingDown size={16} /> SELL {tradeSymbol}
        </button>
      </div>

      {/* Emergency Panic Switch Confirmation Modal */}
      {showPanicModal && typeof document !== 'undefined' && createPortal(
        <div className="panic-modal-overlay" onClick={() => setShowPanicModal(false)}>
          <div className="panic-modal-card" onClick={e => e.stopPropagation()}>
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
              <button 
                type="button" 
                className="btn-panic-confirm" 
                onClick={handleCancelAllOrders}
                disabled={isCancellingAll}
              >
                {isCancellingAll ? 'Cancelling All Orders...' : 'Yes, Cancel All Open Orders Now'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* Universal Pre-Flight Instruction Verification Modal */}
      <OrderPreFlightModal
        isOpen={Boolean(preFlightInstruction)}
        instruction={preFlightInstruction}
        isSubmitting={isSubmittingPreFlight}
        onConfirm={handleConfirmPreFlight}
        onCancel={() => setPreFlightInstruction(null)}
      />
    </main>
  );
}
