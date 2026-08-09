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
import { CheckCircle2, ShieldCheck, Target } from 'lucide-react';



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
  const [showGTT, setShowGTT] = useState(false);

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
          <span className="section-tag" style={{ margin: 0 }}>[ MULTI_TERMINAL_FEED ]</span>
          <span className="badge badge-success" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <ShieldCheck size={12} /> CAPITAL GUARD ACTIVE (2.5% DRAWDOWN LIMIT)
          </span>
        </div>
        <MarketTicker quotes={quotes} />
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
        <button onClick={() => setShowGTT(!showGTT)} className="btn-secondary">
          <Target size={16} /> GTT Manager {showGTT ? '▲' : '▼'}
        </button>
      </div>

      {showGTT && <GTTManager />}

      {/* Main Terminal Workspace Layout */}
      <div style={{ display: 'flex', gap: '24px', flexDirection: 'row' }}>
        {/* Left Column (Flex 6): TradingView Chart + Order Router + Audit Log */}
        <div style={{ flex: '6', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Pro Interactive TradingView Candlestick Chart */}
          <TradingViewChart
            symbol={tradeSymbol}
            ohlcData={ohlcHistory}
            currentPrice={currentLtp}
          />

          {/* Multi-Account Order Router */}
          <OrderForm 
            initialSymbol={tradeSymbol} 
            onOrderExecuted={handleNewOrderExecuted}
          />

          {/* Execution Logs Audit Panel */}
          <div className="glass-card stat-card-amber">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">[ REALTIME_EXECUTION_AUDIT_LOG ]</span>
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
        
        {/* Right Column (Flex 4): Watchlist Engine + L2 Depth + Trailing Stop Loss */}
        <div style={{ flex: '4', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Watchlist Manager Panel */}
          <WatchlistManager 
            onSelectSymbol={sym => setTradeSymbol(sym)}
            onQuickTrade={handleQuickTrade}
          />

          {/* Level 2 Market Depth / Order Book Matrix */}
          <MarketDepthMatrix
            symbol={tradeSymbol}
            currentPrice={currentLtp}
          />

          <TrailingStopPanel symbol={tradeSymbol} currentPrice={currentLtp} />
        </div>

        <QuickTradeDrawer isOpen={isQuickTradeOpen} onClose={() => setIsQuickTradeOpen(false)} />
      </div>
    </div>
  );
}
