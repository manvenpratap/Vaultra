import { useState, useEffect } from 'react';
import { runBacktest, BacktestRunRequest, fetchHoldings } from '../utils/api';
import { Play, Sparkles, TrendingUp, BarChart2, ShieldCheck, ArrowRight } from 'lucide-react';
import { TickerAutocomplete } from '../components/TickerAutocomplete';
import { ErrorState, LoadingState, EmptyState } from '../components/common/StateView';
import './Backtest.css';

export function Backtest() {
  // Config state
  const [symbol, setSymbol] = useState("NIFTY 50");
  const [quickSymbols, setQuickSymbols] = useState<string[]>([
    "NIFTY 50", "BANKNIFTY", "NIFTY26NOVFUT", "BANKNIFTY26NOVFUT", "RELIANCE"
  ]);
  const [strategyType, setStrategyType] = useState("sma_cross");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [capital, setCapital] = useState(100000);
  const [stopLossPct, setStopLossPct] = useState<number | "">(5);
  const [targetPct, setTargetPct] = useState<number | "">(10);
  const [slippagePct, setSlippagePct] = useState(0.05);
  const [brokerage, setBrokerage] = useState(20);
  
  // Dynamic Strategy Parameters
  const [paramFast, setParamFast] = useState(20);
  const [paramSlow, setParamSlow] = useState(50);
  const [paramRsiOverbought, setParamRsiOverbought] = useState(70);
  const [paramRsiOversold, setParamRsiOversold] = useState(30);

  // Data & Results state
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState<'overview' | 'trades' | 'monthly'>('overview');
  const [tradeSearch, setTradeSearch] = useState('');

  // Fetch real holdings for quick symbols chip selection
  useEffect(() => {
    fetchHoldings()
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const syms = data.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean);
          if (syms.length > 0) {
            setSymbol(syms[0]);
            setQuickSymbols(Array.from(new Set([...syms.slice(0, 8), "NIFTY 50", "BANKNIFTY", "NIFTY26NOVFUT", "BANKNIFTY26NOVFUT"])));
          }
        }
      })
      .catch(() => {});
  }, []);

  // Default dates: 3 years back to today
  useEffect(() => {
    const today = new Date();
    const threeYearsAgo = new Date();
    threeYearsAgo.setFullYear(today.getFullYear() - 3);

    setToDate(today.toISOString().split('T')[0]);
    setFromDate(threeYearsAgo.toISOString().split('T')[0]);
  }, []);

  const handleStrategyChange = (stId: string) => {
    setStrategyType(stId);
    if (stId === 'sma_cross') { setParamFast(20); setParamSlow(50); }
    else if (stId === 'ema_cross') { setParamFast(9); setParamSlow(21); }
    else if (stId === 'rsi') { setParamFast(14); setParamRsiOversold(30); setParamRsiOverbought(70); }
    else if (stId === 'macd') { setParamFast(12); setParamSlow(26); }
    else if (stId === 'bollinger') { setParamFast(20); setParamSlow(2); }
    else if (stId === 'supertrend') { setParamFast(10); setParamSlow(3); }
  };

  const executeBacktest = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const req: BacktestRunRequest = {
        symbol,
        strategy_type: strategyType,
        from_date: fromDate,
        to_date: toDate,
        initial_capital: capital,
        stop_loss_pct: stopLossPct !== "" ? Number(stopLossPct) : undefined,
        target_pct: targetPct !== "" ? Number(targetPct) : undefined,
        slippage_pct: slippagePct,
        brokerage_per_trade: brokerage,
        params: {
          fast_period: paramFast,
          slow_period: paramSlow,
          period: paramFast,
          rsi_period: paramFast,
          oversold: paramRsiOversold,
          overbought: paramRsiOverbought,
          signal_period: 9,
          multiplier: paramSlow,
          std_dev: paramSlow
        }
      };

      const data = await runBacktest(req);
      if (data) {
        setResult(data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to execute backtest simulation");
    } finally {
      setLoading(false);
    }
  };

  // Run initial backtest on load
  useEffect(() => {
    if (fromDate && toDate) {
      executeBacktest();
    }
  }, [fromDate, toDate]);

  const metrics = result?.metrics || {};
  const tradeLog = result?.trade_log || [];
  const monthlyMatrix = result?.monthly_matrix || [];
  const equityCurve = result?.equity_curve || [];
  const benchmarkCurve = result?.benchmark_curve || [];

  return (
    <div className="backtest-container">
      <header className="backtest-header">
        <div>
          <h1>Strategy Backtest Engine</h1>
          <span className="backtest-header-sub">Quantitative historical simulation & risk-adjusted performance engine</span>
        </div>
        <button className="btn-primary" onClick={executeBacktest} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px', fontWeight: 700 }}>
          <Play size={16} fill="currentColor" /> {loading ? 'Simulating...' : 'Run Backtest'}
        </button>
      </header>

      {/* Configuration Panel */}
      <div className="backtest-config-card">
        {/* Primary Settings Grid */}
        <div className="config-grid-primary">
          <div className="config-group symbol-config-group">
            <label>TRADINGSYMBOL / INDEX / F&O</label>
            <TickerAutocomplete
              id="backtest-symbol-input"
              value={symbol}
              onChange={(val) => setSymbol(val)}
              onSelect={(sym) => setSymbol(sym)}
              placeholder="Search ticker, future, or index (e.g. RELIANCE, NIFTY FUT)..."
              size="normal"
            />
          </div>

          <div className="config-group">
            <label>QUANTITATIVE STRATEGY</label>
            <select 
              value={strategyType} 
              onChange={(e) => handleStrategyChange(e.target.value)}
              className="config-select"
            >
              <option value="sma_cross">SMA Golden/Death Crossover (20/50)</option>
              <option value="ema_cross">EMA Fast Momentum Crossover (9/21)</option>
              <option value="rsi">RSI Oversold / Overbought Reversion (14)</option>
              <option value="macd">MACD Signal Line Crossover (12/26/9)</option>
              <option value="bollinger">Bollinger Bands Reversion (20, 2.0)</option>
              <option value="supertrend">Supertrend ATR Breakout (10, 3.0)</option>
            </select>
          </div>

          <div className="config-group">
            <label>FROM DATE</label>
            <input 
              type="date" 
              value={fromDate} 
              onChange={(e) => setFromDate(e.target.value)}
              className="config-input" 
            />
          </div>

          <div className="config-group">
            <label>TO DATE</label>
            <input 
              type="date" 
              value={toDate} 
              onChange={(e) => setToDate(e.target.value)}
              className="config-input" 
            />
          </div>

          <div className="config-group">
            <label>INITIAL CAPITAL (₹)</label>
            <input 
              type="number" 
              value={capital} 
              onChange={(e) => setCapital(Number(e.target.value))}
              className="config-input mono" 
            />
          </div>
        </div>

        {/* Quick Symbol Pills Ribbon */}
        {quickSymbols.length > 0 && (
          <div className="quick-symbols-bar">
            <span className="quick-symbols-label">Quick Select:</span>
            <div className="quick-symbols-list">
              {quickSymbols.map(sym => (
                <button 
                  key={sym} 
                  type="button"
                  className={`symbol-chip ${symbol === sym ? 'active' : ''}`}
                  onClick={() => setSymbol(sym)}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dynamic Parameter Sliders / Advanced Controls Grid */}
        <div className="config-grid-secondary">
          {(strategyType === 'sma_cross' || strategyType === 'ema_cross' || strategyType === 'macd') && (
            <>
              <div className="config-group">
                <label>FAST PERIOD ({paramFast})</label>
                <input 
                  type="range" 
                  min="3" 
                  max="50" 
                  value={paramFast} 
                  onChange={(e) => setParamFast(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-amber)' }}
                />
              </div>
              <div className="config-group">
                <label>SLOW PERIOD ({paramSlow})</label>
                <input 
                  type="range" 
                  min="10" 
                  max="200" 
                  value={paramSlow} 
                  onChange={(e) => setParamSlow(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-amber)' }}
                />
              </div>
            </>
          )}

          {strategyType === 'rsi' && (
            <>
              <div className="config-group">
                <label>RSI OVERSOLD ({paramRsiOversold})</label>
                <input 
                  type="range" 
                  min="10" 
                  max="45" 
                  value={paramRsiOversold} 
                  onChange={(e) => setParamRsiOversold(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-amber)' }}
                />
              </div>
              <div className="config-group">
                <label>RSI OVERBOUGHT ({paramRsiOverbought})</label>
                <input 
                  type="range" 
                  min="55" 
                  max="90" 
                  value={paramRsiOverbought} 
                  onChange={(e) => setParamRsiOverbought(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-amber)' }}
                />
              </div>
            </>
          )}

          <div className="config-group">
            <label>STOP LOSS (%)</label>
            <input 
              type="number" 
              value={stopLossPct} 
              placeholder="e.g. 5"
              onChange={(e) => setStopLossPct(e.target.value === "" ? "" : Number(e.target.value))}
              className="config-input mono" 
            />
          </div>

          <div className="config-group">
            <label>TARGET PROFIT (%)</label>
            <input 
              type="number" 
              value={targetPct} 
              placeholder="e.g. 10"
              onChange={(e) => setTargetPct(e.target.value === "" ? "" : Number(e.target.value))}
              className="config-input mono" 
            />
          </div>

          <div className="config-group">
            <label>SLIPPAGE (%)</label>
            <input 
              type="number" 
              step="0.01" 
              value={slippagePct} 
              onChange={(e) => setSlippagePct(Number(e.target.value))}
              className="config-input mono" 
            />
          </div>

          <div className="config-group">
            <label>BROKERAGE / TRADE (₹)</label>
            <input 
              type="number" 
              value={brokerage} 
              onChange={(e) => setBrokerage(Number(e.target.value))}
              className="config-input mono" 
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <ErrorState
          title="Backtest Simulation Failed"
          message={errorMsg}
          errorCode="ERR_BACKTEST_ENGINE"
          remediation="Verify that the instrument symbol is actively traded and has sufficient OHLC historical candles for your selected date range."
          onRetry={executeBacktest}
          secondaryAction={{
            label: "Reset to Benchmark",
            onClick: () => { setSymbol('NIFTY 50'); setStrategyType('sma_cross'); setErrorMsg(''); }
          }}
        />
      )}

      {loading && (
        <LoadingState
          title="Executing Multi-Year Quantitative Simulation"
          telemetrySteps={[
            'Fetching historical daily & intraday candle matrices…',
            'Simulating entry rules, slippage, and stop-loss triggers…',
            'Factoring in STT, exchange turnover, and SEBI charges…',
            'Calculating Sharpe ratio, maximum drawdown, and Alpha vs Buy & Hold…'
          ]}
          estimatedDurationMs={2600}
        />
      )}

      {!result && !loading && !errorMsg && (
        <EmptyState
          badge="QUANT_ENGINE_ARMED"
          title="Run Historical Backtest Simulation"
          description="Evaluate algorithmic trading strategies across years of real NSE OHLC market data with exact transaction slippage and broker commissions."
          primaryAction={{
            label: `Simulate ${strategyType.toUpperCase().replace('_', ' ')} on ${symbol}`,
            onClick: executeBacktest,
            icon: <Play size={14} />
          }}
          suggestions={[
            { label: 'SMA Cross on NIFTY 50', onClick: () => { setSymbol('NIFTY 50'); setStrategyType('sma_cross'); } },
            { label: 'RSI Mean Reversion on RELIANCE', onClick: () => { setSymbol('RELIANCE'); setStrategyType('rsi_reversal'); } },
            { label: 'Supertrend on BANKNIFTY', onClick: () => { setSymbol('BANKNIFTY'); setStrategyType('supertrend'); } }
          ]}
        />
      )}

      {result && (
        <>
          {/* KPI Summary Cards Grid */}
          <div className="kpi-grid">
            <div className="glass-card kpi-card">
              <span className="kpi-title">Strategy Net Profit</span>
              <div className="kpi-value mono" style={{ color: (metrics.total_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                {(metrics.total_pnl || 0) >= 0 ? '+' : ''}₹{(metrics.total_pnl || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Return: <strong className="mono">{(metrics.total_return_pct || 0) >= 0 ? '+' : ''}{metrics.total_return_pct}%</strong></span>
                <span>CAGR: <strong className="mono">{metrics.cagr}%</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Benchmark Buy & Hold</span>
              <div className="kpi-value mono" style={{ color: (metrics.benchmark_return_pct || 0) >= 0 ? 'var(--accent-cyan)' : 'var(--loss-red)' }}>
                {(metrics.benchmark_return_pct || 0) >= 0 ? '+' : ''}{metrics.benchmark_return_pct}%
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Benchmark CAGR: <strong className="mono">{metrics.benchmark_cagr}%</strong></span>
                <span>Alpha: <strong className={`mono ${(metrics.alpha || 0) >= 0 ? 'text-success' : 'text-danger'}`}>{(metrics.alpha || 0) >= 0 ? '+' : ''}{metrics.alpha}%</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Win Rate & Trades</span>
              <div className="kpi-value mono" style={{ color: 'var(--accent-amber)' }}>
                {metrics.win_rate}%
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Total Trades: <strong className="mono">{metrics.total_trades}</strong> ({metrics.win_count}W / {metrics.loss_count}L)</span>
                <span>Profit Factor: <strong className="mono">{metrics.profit_factor}</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Max Drawdown</span>
              <div className="kpi-value mono" style={{ color: 'var(--loss-red)' }}>
                -{metrics.max_drawdown_pct}%
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Sharpe: <strong className="mono">{metrics.sharpe_ratio}</strong></span>
                <span>Sortino: <strong className="mono">{metrics.sortino_ratio}</strong></span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '24px', gap: '8px' }}>
            {[
              { id: 'overview', label: 'Equity Curve & Benchmark' },
              { id: 'trades', label: `Executed Trades Log (${tradeLog.length})` },
              { id: 'monthly', label: 'Monthly Returns Heatmap' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  padding: '12px 20px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === tab.id ? '2px solid var(--accent-amber)' : '2px solid transparent',
                  color: activeTab === tab.id ? 'var(--accent-amber)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontWeight: activeTab === tab.id ? 700 : 400,
                  fontSize: '14px'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: Equity Curve Chart */}
          {activeTab === 'overview' && (
            <div className="glass-card chart-container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)' }}>Portfolio Valuation Growth vs Benchmark</h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Simulated Strategy Growth (Amber) vs Buy & Hold NIFTY 50 (Cyan)</span>
                </div>
                <div style={{ display: 'flex', gap: '16px', fontSize: '12px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-amber)' }}>● Strategy Portfolio</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-cyan)' }}>● NIFTY 50 Benchmark</span>
                </div>
              </div>

              {/* Equity SVG Line Graph */}
              {equityCurve.length > 1 && (
                <div style={{ width: '100%', height: '320px', position: 'relative' }}>
                  <svg width="100%" height="100%" viewBox="0 0 1000 300" preserveAspectRatio="none">
                    {/* Gridlines */}
                    {[0, 75, 150, 225, 300].map(y => (
                      <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="rgba(255,255,255,0.05)" strokeDasharray="4 4" />
                    ))}

                    {(() => {
                      const allVals = [
                        ...equityCurve.map((d: any) => d.portfolio_value),
                        ...benchmarkCurve.map((d: any) => d.benchmark_value)
                      ];
                      const minV = Math.min(...allVals) * 0.95;
                      const maxV = Math.max(...allVals) * 1.05;
                      const range = maxV - minV || 1;

                      const getPoints = (arr: any[], key: string) => {
                        return arr.map((pt, idx) => {
                          const x = (idx / (arr.length - 1)) * 1000;
                          const y = 300 - (((pt[key] - minV) / range) * 300);
                          return `${x},${y}`;
                        }).join(' ');
                      };

                      return (
                        <>
                          {/* Benchmark Line */}
                          {benchmarkCurve.length > 0 && (
                            <polyline
                              fill="none"
                              stroke="var(--accent-cyan)"
                              strokeWidth="2"
                              opacity="0.8"
                              points={getPoints(benchmarkCurve, 'benchmark_value')}
                            />
                          )}

                          {/* Strategy Line */}
                          <polyline
                            fill="none"
                            stroke="var(--accent-amber)"
                            strokeWidth="3"
                            points={getPoints(equityCurve, 'portfolio_value')}
                          />
                        </>
                      );
                    })()}
                  </svg>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Executed Trade Log Table */}
          {activeTab === 'trades' && (
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <input 
                  type="text" 
                  placeholder="Search Trade Log..." 
                  value={tradeSearch}
                  onChange={(e) => setTradeSearch(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', width: '260px', outline: 'none' }}
                />
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Showing {tradeLog.length} simulated trades</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      <th style={{ padding: '14px 16px' }}>Trade ID</th>
                      <th style={{ padding: '14px 16px' }}>Entry Date</th>
                      <th style={{ padding: '14px 16px' }}>Exit Date</th>
                      <th style={{ padding: '14px 16px' }}>Side</th>
                      <th style={{ padding: '14px 16px' }}>Qty</th>
                      <th style={{ padding: '14px 16px' }}>Entry Price</th>
                      <th style={{ padding: '14px 16px' }}>Exit Price</th>
                      <th style={{ padding: '14px 16px', textAlign: 'right' }}>Net P&L (₹)</th>
                      <th style={{ padding: '14px 16px', textAlign: 'right' }}>Return %</th>
                      <th style={{ padding: '14px 16px' }}>Exit Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tradeLog.length > 0 ? (
                      tradeLog
                        .filter((t: any) => !tradeSearch || t.entry_date.includes(tradeSearch) || t.exit_date.includes(tradeSearch) || t.reason.toLowerCase().includes(tradeSearch.toLowerCase()))
                        .map((t: any, i: number) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          <td style={{ padding: '14px 16px', fontSize: '12px', color: 'var(--text-muted)' }} className="mono">{t.trade_id}</td>
                          <td style={{ padding: '14px 16px', fontSize: '12px' }}>{t.entry_date}</td>
                          <td style={{ padding: '14px 16px', fontSize: '12px' }}>{t.exit_date}</td>
                          <td style={{ padding: '14px 16px' }}>
                            <span className="badge-success" style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                              {t.side}
                            </span>
                          </td>
                          <td style={{ padding: '14px 16px' }} className="mono">{t.qty}</td>
                          <td style={{ padding: '14px 16px' }} className="mono">₹{t.entry_price?.toFixed(2)}</td>
                          <td style={{ padding: '14px 16px' }} className="mono">₹{t.exit_price?.toFixed(2)}</td>
                          <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${t.pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                            {t.pnl >= 0 ? '+' : ''}₹{t.pnl?.toFixed(2)}
                          </td>
                          <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${t.pnl_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                            {t.pnl_pct >= 0 ? '+' : ''}{t.pnl_pct}%
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <span className={`trade-reason-badge ${t.reason === 'TARGET' ? 'reason-target' : t.reason === 'STOP_LOSS' ? 'reason-sl' : 'reason-signal'}`}>
                              {t.reason}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan={10} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No trade signals generated for this period and parameters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Monthly Returns Heatmap */}
          {activeTab === 'monthly' && (
            <div className="glass-card" style={{ padding: '24px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', marginBottom: '8px' }}>Monthly Returns Heatmap Matrix</h3>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Percentage portfolio growth per month</span>

              {monthlyMatrix.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '10px', marginTop: '20px' }}>
                  {monthlyMatrix.map((m: any, idx: number) => (
                    <div 
                      key={idx} 
                      className="glass-card"
                      style={{ 
                        padding: '16px 12px', 
                        textAlign: 'center',
                        background: m.return_pct >= 0 ? `rgba(0, 230, 118, ${Math.min(Math.abs(m.return_pct)/15 + 0.1, 0.4)})` : `rgba(255, 23, 68, ${Math.min(Math.abs(m.return_pct)/15 + 0.1, 0.4)})`,
                        border: m.return_pct >= 0 ? '1px solid rgba(0, 230, 118, 0.3)' : '1px solid rgba(255, 23, 68, 0.3)'
                      }}
                    >
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>{m.month} {m.year}</div>
                      <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: m.return_pct >= 0 ? '#00e676' : '#ff1744' }}>
                        {m.return_pct >= 0 ? '+' : ''}{m.return_pct}%
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No monthly return series generated.</div>
              )}
            </div>
          )}
        </>
      )}

      {/* Composed 1-Click Quantitative Strategy Presets Launchpad */}
      {!result && !loading && (
        <div style={{ marginTop: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={18} color="var(--accent-cyan)" />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Curated Quantitative Strategy Presets
            </h3>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>- Click any card to configure & launch simulation</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {/* Preset 1: Nifty 50 Golden Cross */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("NIFTY 50");
                setStrategyType("sma_cross");
                setParamFast(20);
                setParamSlow(50);
                setStopLossPct(5);
                setTargetPct(15);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(0, 245, 212, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-success" style={{ fontSize: '10px' }}>TREND FOLLOWING</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>NIFTY 50</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  SMA Golden Cross (20/50)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Long-term structural trend-riding strategy. Buys when the 20-day SMA crosses above the 50-day SMA, capturing major index bull runs with a 5% trailing safety rail.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +15% · SL: -5%</span>
                <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>

            {/* Preset 2: BankNifty Fast Momentum */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("BANKNIFTY");
                setStrategyType("ema_cross");
                setParamFast(9);
                setParamSlow(21);
                setStopLossPct(4);
                setTargetPct(10);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(255, 159, 28, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-warning" style={{ fontSize: '10px' }}>HIGH BETA MOMENTUM</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 700 }}>BANKNIFTY</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Fast EMA Crossover (9/21)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  High-responsiveness exponential moving average system tailored for high-volatility financial sector swings. Rapid entries on momentum expansion.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +10% · SL: -4%</span>
                <span style={{ fontSize: '12px', color: 'var(--accent-amber)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>

            {/* Preset 3: Bluechip RSI Mean Reversion */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("RELIANCE");
                setStrategyType("rsi");
                setParamFast(14);
                setParamRsiOversold(30);
                setParamRsiOverbought(70);
                setStopLossPct(5);
                setTargetPct(12);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(139, 92, 246, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-info" style={{ fontSize: '10px' }}>MEAN REVERSION</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-violet)', fontWeight: 700 }}>RELIANCE</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  RSI Dip Accumulator (14, 30/70)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Accumulates premier bluechips when 14-period RSI drops below 30 (extreme fear) and books systematic profits as RSI rebounds above 70 into overbought expansion.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +12% · SL: -5%</span>
                <span style={{ fontSize: '12px', color: 'var(--accent-violet)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>

            {/* Preset 4: Supertrend Volatility Breakout */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("TCS");
                setStrategyType("supertrend");
                setParamFast(10);
                setParamSlow(3);
                setStopLossPct(4);
                setTargetPct(10);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(56, 189, 248, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-success" style={{ fontSize: '10px' }}>VOLATILITY BREAKOUT</span>
                  <span className="mono" style={{ fontSize: '11px', color: '#38bdf8', fontWeight: 700 }}>TCS</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Supertrend ATR Filter (10, 3.0)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Adaptive Average True Range breakout engine. Flips to long position as soon as closing price pierces the upper ATR resistance band.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +10% · SL: -4%</span>
                <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>
          </div>

          {/* Quantitative Metrics Guide Banner */}
          <div className="glass-card" style={{ padding: '22px 28px', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid var(--border-color)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <TrendingUp size={20} color="var(--profit-green)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>Alpha vs Buy & Hold</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
                  Measures strategy excess return above passive benchmark holding after factoring in slippage and transaction brokerage costs.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <BarChart2 size={20} color="var(--accent-amber)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>Sharpe & Profit Factor</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
                  Risk-adjusted efficiency ratios quantifying average gain per unit of portfolio volatility and gross wins over gross losses.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <ShieldCheck size={20} color="var(--accent-cyan)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>Maximum Drawdown Peak</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
                  Largest peak-to-trough capital decline during the backtest window, defining maximum capital at risk during stress events.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
