import { useState, useEffect } from 'react';
import { OrderForm } from '../components/OrderForm';
import { TrailingStopPanel } from '../components/TrailingStopPanel';
import { WatchlistManager } from '../components/WatchlistManager';
import { QuickTradeDrawer } from '../components/QuickTradeDrawer';
import { TradingViewChart } from '../components/TradingViewChart';
import { MarketDepthMatrix } from '../components/MarketDepthMatrix';
import { MarketTicker } from '../components/MarketTicker';
import { GTTManager } from '../components/GTTManager';
import { useMarketData } from '../hooks/useMarketData';
import { fetchInstrumentAnalytics } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { CheckCircle2, ShieldCheck, Target, Zap, Activity } from 'lucide-react';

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

export function Trading() {
  const [tradeSymbol, setTradeSymbol] = useState<string>('NIFTY 50');
  const [tickerSymbols, setTickerSymbols] = useState<string[]>(['NIFTY 50', 'BANKNIFTY']);
  const { quotes } = useMarketData(tickerSymbols);
  const [isQuickTradeOpen, setIsQuickTradeOpen] = useState(false);
  const [ohlcHistory, setOhlcHistory] = useState<any[]>([]);
  
  // Execution Hub Active Tab: 'order_form' | 'trailing_stop' | 'gtt' | 'all'
  const [activeTab, setActiveTab] = useState<'order_form' | 'trailing_stop' | 'gtt' | 'split'>('order_form');
  const [rightPanelTab, setRightPanelTab] = useState<'trailing_stop' | 'market_depth'>('trailing_stop');

  const [executionLogs, setExecutionLogs] = useState<ExecutionRecord[]>([]);

  useEffect(() => {
    // Fetch holdings to set initial trade symbol and tickers dynamically
    fetch('/api/portfolio/holdings')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const syms = data.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean);
          if (syms.length > 0) {
            setTradeSymbol(syms[0]);
            setTickerSymbols(Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...syms.slice(0, 6)])));
          }
        }
      })
      .catch(() => {});

    fetch('/api/orders/')
      .then(r => r.json())
      .then(data => {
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
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchInstrumentAnalytics(tradeSymbol)
      .then(res => {
        if (res && res.ohlc_history) {
          setOhlcHistory(res.ohlc_history);
        }
      })
      .catch(console.error);
  }, [tradeSymbol]);

  const handleQuickTrade = (sym: string) => {
    setTradeSymbol(sym);
    setIsQuickTradeOpen(true);
  };

  const handleNewOrderExecuted = (newRecord: ExecutionRecord) => {
    setExecutionLogs(prev => [newRecord, ...prev]);
  };

  const currentLtp = quotes[tradeSymbol]?.ltp || (ohlcHistory.length ? ohlcHistory[ohlcHistory.length - 1].close : 1335.0);

  return (
    <div className="page-container" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Reusable Market Ticker Bar with Risk Status Tag */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span className="section-tag" style={{ margin: 0 }}>Multi-Terminal Feed</span>

          <span className="badge badge-success" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <ShieldCheck size={12} /> CAPITAL GUARD ACTIVE (2.5% DRAWDOWN LIMIT)
          </span>
        </div>
        <MarketTicker quotes={quotes} />
      </div>

      {/* Main Terminal Workspace Layout */}
      <div style={{ display: 'flex', gap: '24px', flexDirection: 'row' }}>
        {/* Left Column (Flex 6): TradingView Chart + Order Execution Hub + Audit Log */}
        <div style={{ flex: '6', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Pro Interactive TradingView Candlestick Chart */}
          <TradingViewChart
            symbol={tradeSymbol}
            ohlcData={ohlcHistory}
            currentPrice={currentLtp}
          />

          {/* Unified Execution & Risk Control Hub */}
          <div className="glass-card" style={{ padding: '20px' }}>
            {/* Execution Hub Navigation Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  className={`btn-secondary ${activeTab === 'order_form' ? 'active' : ''}`}
                  onClick={() => setActiveTab('order_form')}
                  style={{
                    borderRadius: '8px',
                    border: activeTab === 'order_form' ? '1px solid var(--accent-cyan)' : '1px solid transparent',
                    background: activeTab === 'order_form' ? 'rgba(0, 245, 212, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                    color: activeTab === 'order_form' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Zap size={15} /> Order Router
                </button>
                <button
                  className={`btn-secondary ${activeTab === 'trailing_stop' ? 'active' : ''}`}
                  onClick={() => setActiveTab('trailing_stop')}
                  style={{
                    borderRadius: '8px',
                    border: activeTab === 'trailing_stop' ? '1px solid var(--accent-amber)' : '1px solid transparent',
                    background: activeTab === 'trailing_stop' ? 'rgba(255, 171, 0, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                    color: activeTab === 'trailing_stop' ? 'var(--accent-amber)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Target size={15} /> Smart Trailing Stop
                </button>
                <button
                  className={`btn-secondary ${activeTab === 'gtt' ? 'active' : ''}`}
                  onClick={() => setActiveTab('gtt')}
                  style={{
                    borderRadius: '8px',
                    border: activeTab === 'gtt' ? '1px solid var(--accent-purple)' : '1px solid transparent',
                    background: activeTab === 'gtt' ? 'rgba(186, 104, 200, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                    color: activeTab === 'gtt' ? 'var(--accent-purple)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Activity size={15} /> GTT Order Manager
                </button>
                <button
                  className={`btn-secondary ${activeTab === 'split' ? 'active' : ''}`}
                  onClick={() => setActiveTab('split')}
                  style={{
                    borderRadius: '8px',
                    border: activeTab === 'split' ? '1px solid var(--profit-green)' : '1px solid transparent',
                    background: activeTab === 'split' ? 'rgba(0, 230, 118, 0.12)' : 'rgba(255, 255, 255, 0.04)',
                    color: activeTab === 'split' ? 'var(--profit-green)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  Side-by-Side View
                </button>
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }} className="mono">
                ACTIVE ASSET: <strong style={{ color: 'var(--accent-cyan)' }}>{tradeSymbol}</strong>
              </div>
            </div>

            {/* Tab Body Rendering */}
            {activeTab === 'order_form' && (
              <OrderForm 
                initialSymbol={tradeSymbol} 
                onOrderExecuted={handleNewOrderExecuted}
              />
            )}

            {activeTab === 'trailing_stop' && (
              <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
            )}

            {activeTab === 'gtt' && (
              <GTTManager />
            )}

            {activeTab === 'split' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <OrderForm 
                  initialSymbol={tradeSymbol} 
                  onOrderExecuted={handleNewOrderExecuted}
                />
                <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
              </div>
            )}
          </div>

          {/* Execution Logs Audit Panel */}
          <div className="glass-card stat-card-amber">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Realtime Execution Audit Log</span>
                <h3 style={{ fontSize: '16px', fontWeight: '800', margin: '2px 0 0 0' }}>Multi-Broker Order Fill Audit</h3>
              </div>
              <span className="badge badge-success" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={12} /> AUDIT TRAIL LOGGED
              </span>
            </div>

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
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                      No execution orders recorded yet today. Use Order Form above or Quick Trade drawer.
                    </td>
                  </tr>
                ) : (
                  executionLogs.map(log => (
                    <tr key={log.id}>
                      <td className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{log.time}</td>
                      <td className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>{log.id}</td>
                      <td>
                        <strong className="mono" style={{ color: '#ffffff' }}>{log.symbol}</strong>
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
        </div>
        
        {/* Right Column (Flex 4): Watchlist Engine + Prominent Smart Trailing Stop / Market Depth */}
        <div style={{ flex: '4', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Watchlist Manager Panel */}
          <WatchlistManager 
            onSelectSymbol={sym => setTradeSymbol(sym)}
            onQuickTrade={handleQuickTrade}
          />

          {/* Right Panel Sub-Tab Controls */}
          <div className="glass-card" style={{ padding: '16px' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '10px' }}>
              <button
                className={`tf-btn ${rightPanelTab === 'trailing_stop' ? 'active' : ''}`}
                style={{ flex: 1, padding: '6px 0', fontSize: '12px', fontWeight: 700 }}
                onClick={() => setRightPanelTab('trailing_stop')}
              >
                🎯 Trailing Stop Shield
              </button>
              <button
                className={`tf-btn ${rightPanelTab === 'market_depth' ? 'active' : ''}`}
                style={{ flex: 1, padding: '6px 0', fontSize: '12px', fontWeight: 700 }}
                onClick={() => setRightPanelTab('market_depth')}
              >
                📊 L2 Market Depth
              </button>
            </div>

            {rightPanelTab === 'trailing_stop' && (
              <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
            )}

            {rightPanelTab === 'market_depth' && (
              <MarketDepthMatrix symbol={tradeSymbol} currentPrice={currentLtp} />
            )}
          </div>
        </div>

        <QuickTradeDrawer isOpen={isQuickTradeOpen} onClose={() => setIsQuickTradeOpen(false)} />
      </div>
    </div>
  );
}
