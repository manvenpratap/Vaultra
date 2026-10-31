import { useState, useEffect } from 'react';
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
import { fetchInstrumentAnalytics, fetchHoldings, fetchWatchlists, apiFetch, cancelAllOrders } from '../utils/api';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { 
  CheckCircle2, ShieldCheck, Target, Zap, Activity, BarChart2, 
  FileText, LayoutGrid, Eye, EyeOff, Maximize2, SplitSquareVertical,
  TrendingUp, TrendingDown, AlertOctagon, AlertTriangle, X
} from 'lucide-react';
import './TradingTerminal.css';

interface ExecutionRecord {
  id: string;
  time: string;
  symbol: string;
  txType: 'BUY' | 'SELL';
  qty: number;
  orderType: string;
  product: string;
  estValue: number;
  accountsCount: number;
  status: string;
  message: string;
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

  // Dock Active Tab
  const [activeDockTab, setActiveDockTab] = useState<DockTab>('order_form');
  const [executionLogs, setExecutionLogs] = useState<ExecutionRecord[]>([]);
  const [showPanicModal, setShowPanicModal] = useState(false);
  const [isCancellingAll, setIsCancellingAll] = useState(false);
  const [panicToast, setPanicToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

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

    apiFetch<any[]>('/orders/', {}, []).then((data: any) => {
      if (Array.isArray(data)) {
        setExecutionLogs(data.map((o: any) => ({
          id: o.order_id || o.orderId || '',
          time: o.timestamp || '',
          symbol: o.symbol || o.tradingsymbol || '',
          txType: (o.transaction_type || o.transactionType || 'BUY') as 'BUY' | 'SELL',
          qty: o.quantity || o.qty || 0,
          orderType: o.order_type || o.orderType || '',
          product: o.product || '',
          estValue: (o.quantity || o.qty || 0) * (o.price || 0),
          accountsCount: 1,
          status: o.status || '',
          message: o.status_message || o.statusMessage || ''
        })));
      }
    }).catch(() => {});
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
        return renderAuditLogTable();
      default:
        return null;
    }
  };

  const renderAuditLogTable = () => (
    <div style={{ overflowX: 'auto', width: '100%' }}>
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Order ID</th>
            <th>Symbol</th>
            <th>Side</th>
            <th>Qty</th>
            <th>Total Capital</th>
            <th>Vaults</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {executionLogs.length === 0 ? (
            <tr>
              <td colSpan={8} style={{ padding: '24px 16px' }}>
                <EmptyState
                  compact
                  badge="AUDIT_QUEUE_CLEAR"
                  title="No Orders Dispatched Today"
                  description="All multi-broker execution queues are clear. Use the Order Router dock to deploy pro-rata baskets across accounts."
                  primaryAction={{
                    label: "Open Order Router",
                    onClick: () => setActiveDockTab('order_form')
                  }}
                  suggestions={[
                    { label: 'Inspect Watchlist', onClick: () => setIsRightPanelOpen(true) },
                    { label: 'Check GTT Orders', onClick: () => setActiveDockTab('gtt') }
                  ]}
                />
              </td>
            </tr>
          ) : (
            executionLogs.map(log => (
              <tr key={log.id}>
                <td className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{log.time}</td>
                <td className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>{log.id}</td>
                <td>
                  <strong className="mono" style={{ color: 'var(--text-primary)' }}>{log.symbol}</strong>
                </td>
                <td>
                  <span className={`badge ${log.txType === 'BUY' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '10px' }}>
                    {log.txType}
                  </span>
                </td>
                <td className="mono" style={{ fontWeight: '700' }}>{log.qty}</td>
                <td className="mono">{formatCurrency(log.estValue)}</td>
                <td className="mono">{log.accountsCount} Vault</td>
                <td>
                  <span className="badge badge-success" style={{ fontSize: '10px' }}>
                    {log.status}
                  </span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className={`page-container terminal-container mobile-active-${mobileTab}`}>
      {/* Scope Ribbon (Desktop) */}
      <ScopeIndicatorBanner />

      {/* ── Top Market Ticker Strip ── */}
      <MarketTicker quotes={quotes} />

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
                    <FileText size={14} /> Fill Audit Log
                    <span className="dock-badge-count mono">{executionLogs.length}</span>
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
                    onClick={() => setShowPanicModal(true)}
                    title="Emergency Panic Switch: Cancel all open/pending orders across all connected vaults"
                  >
                    <AlertOctagon size={13} /> Cancel All Orders
                  </button>
                  <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    TARGET: <strong style={{ color: 'var(--accent-cyan)' }}>{tradeSymbol}</strong>
                  </div>
                </div>
              </div>

              <div className="dock-body">
                {renderDockBody()}
              </div>
            </div>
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
                    className={`dock-tab-btn audit ${activeDockTab === 'audit_log' ? 'active' : ''}`}
                    onClick={() => setActiveDockTab('audit_log')}
                  >
                    <FileText size={14} /> Audit Trail ({executionLogs.length})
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
                    onClick={() => setShowPanicModal(true)}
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
                    onClick={() => setShowPanicModal(true)}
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

            <div className="dock-card">
              <div className="dock-header">
                <span style={{ fontWeight: 800, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={15} color="var(--profit-green)" /> Real-Time Vault Execution Log
                </span>
                <span className="badge badge-success" style={{ fontSize: '10px' }}>
                  <CheckCircle2 size={11} /> {executionLogs.length} Records
                </span>
              </div>
              <div className="dock-body" style={{ padding: '10px' }}>
                {renderAuditLogTable()}
              </div>
            </div>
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

          {/* Col 3: Fast Order Form */}
          <div style={{ minWidth: 0, width: '100%' }}>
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
          </div>
        </div>
      )}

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
    </div>
  );
}
