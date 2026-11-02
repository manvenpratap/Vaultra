import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { runBacktest, compareStrategies, BacktestRunRequest, fetchHoldings } from '../utils/api';
import { 
  Play, Sparkles, ArrowRight,
  Shuffle, Layers, Activity, AlertTriangle, CheckCircle2, SplitSquareVertical,
  TrendingUp, ShieldCheck, Cpu, Briefcase, Zap
} from 'lucide-react';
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
  const [brokerage] = useState(20);
  
  // Dynamic Strategy Parameters
  const [paramFast, setParamFast] = useState(20);
  const [paramSlow, setParamSlow] = useState(50);
  const [paramRsiOverbought, setParamRsiOverbought] = useState(70);
  const [paramRsiOversold, setParamRsiOversold] = useState(30);

  // Data & Results state
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState<'overview' | 'monte_carlo' | 'walk_forward' | 'compare' | 'trades' | 'monthly'>('overview');
  const [tradeSearch, setTradeSearch] = useState('');

  // Multi-Strategy Comparison State
  const [comparisonData, setComparisonData] = useState<any>(null);
  const [comparingLoading, setComparingLoading] = useState(false);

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
    else if (stId === 'donchian') { setParamFast(20); setParamSlow(10); }
    else if (stId === 'dual_momentum') { setParamFast(63); setParamSlow(0); }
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
          std_dev: paramSlow,
          entry_period: paramFast,
          exit_period: paramSlow,
          lookback: paramFast
        }
      };

      const data = await runBacktest(req);
      if (data?.error) {
        setErrorMsg(data.error);
      } else if (data) {
        setResult(data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to execute backtest simulation");
    } finally {
      setLoading(false);
    }
  };

  const handleRunComparison = async () => {
    setComparingLoading(true);
    try {
      const compRes = await compareStrategies({
        symbol,
        from_date: fromDate,
        to_date: toDate,
        initial_capital: capital
      });
      if (compRes?.status === 'success') {
        setComparisonData(compRes);
      }
    } catch (err) {
      console.error("Strategy comparison failed:", err);
    } finally {
      setComparingLoading(false);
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
  const monteCarlo = result?.monte_carlo || {};
  const walkForward = result?.walk_forward || {};

  // Downsample to max 200 points and memoize SVG points string to maintain 60fps GPU rasterization
  const { benchmarkSvgPoints, strategySvgPoints } = useMemo(() => {
    if (equityCurve.length < 2) return { benchmarkSvgPoints: '', strategySvgPoints: '' };
    const allVals = [
      ...equityCurve.map((d: any) => d.portfolio_value),
      ...benchmarkCurve.map((d: any) => d.benchmark_value)
    ];
    const minV = Math.min(...allVals) * 0.95;
    const maxV = Math.max(...allVals) * 1.05;
    const range = maxV - minV || 1;

    const downsample = (arr: any[], maxPts = 200) => {
      if (arr.length <= maxPts) return arr;
      const step = (arr.length - 1) / (maxPts - 1);
      return Array.from({ length: maxPts }, (_, i) => arr[Math.round(i * step)]);
    };

    const toSvg = (arr: any[], key: string) => {
      const sampled = downsample(arr, 200);
      return sampled.map((pt, idx) => {
        const x = (idx / (sampled.length - 1)) * 1000;
        const y = 300 - (((pt[key] - minV) / range) * 300);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
    };

    return {
      benchmarkSvgPoints: benchmarkCurve.length > 0 ? toSvg(benchmarkCurve, 'benchmark_value') : '',
      strategySvgPoints: toSvg(equityCurve, 'portfolio_value')
    };
  }, [equityCurve, benchmarkCurve]);

  const scrollToWorkspace = () => {
    const el = document.getElementById('backtest-workspace');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className="backtest-page-shell overflow-x-hidden w-full max-w-full">
      {/* Attention: Hero Section */}
      <section className="backtest-hero-section">
        <div className="backtest-hero-container">
          <div className="backtest-hero-badge">
            <span className="backtest-live-dot" />
            <span>QUANTITATIVE BACKTEST SUITE · VECTORBT CORE</span>
          </div>

          <h1 className="backtest-hero-title">
            Quantitative Backtest Engine
            <span className="backtest-hero-pill-preview">Zero Look-Ahead</span>
            Institutional Simulation Suite
          </h1>

          <p className="backtest-hero-subtitle">
            Vectorized historical simulation across multi-year NSE candle matrices with point-in-time next-open signal execution, Indian statutory tax schedules (STT, GST, Stamp Duty), and 1,000-iteration Monte Carlo bootstrap distributions.
          </p>

          <div className="backtest-hero-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                scrollToWorkspace();
                executeBacktest();
              }}
              disabled={loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 28px',
                fontSize: '14px',
                fontWeight: 700,
                borderRadius: '10px',
                boxShadow: '0 4px 16px rgba(56, 189, 248, 0.25)'
              }}
            >
              <Play size={16} fill="currentColor" />
              {loading ? 'Simulating Strategy...' : 'Execute Backtest Simulation'}
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setActiveTab('compare');
                handleRunComparison();
                scrollToWorkspace();
              }}
              disabled={comparingLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 24px',
                fontSize: '14px',
                fontWeight: 600,
                borderRadius: '10px'
              }}
            >
              <Layers size={16} color="var(--accent-cyan)" />
              {comparingLoading ? 'Ranking Strategies...' : 'Compare 8 Quant Strategies'}
            </button>
          </div>

          <div className="backtest-telemetry-strip">
            <div className="backtest-telemetry-item">
              <span className="backtest-telemetry-label">Execution Bias</span>
              <span className="backtest-telemetry-value">
                <CheckCircle2 size={14} color="var(--profit-green)" />
                Point-in-Time Next Open
              </span>
            </div>
            <div className="backtest-telemetry-item">
              <span className="backtest-telemetry-label">Statistical Rigor</span>
              <span className="backtest-telemetry-value">
                <Shuffle size={14} color="var(--accent-cyan)" />
                1,000 Monte Carlo Sims
              </span>
            </div>
            <div className="backtest-telemetry-item">
              <span className="backtest-telemetry-label">Statutory Charges</span>
              <span className="backtest-telemetry-value">
                <Zap size={14} color="var(--accent-amber)" />
                STT 0.1% + GST + ₹20
              </span>
            </div>
            <div className="backtest-telemetry-item">
              <span className="backtest-telemetry-label">VectorBT Latency</span>
              <span className="backtest-telemetry-value">
                <Cpu size={14} color="#a855f7" />
                Sub-45ms Tick Processing
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Interest: Mathematically Gapless Bento Grid (36 Units) */}
      <section className="backtest-bento-section">
        <div className="backtest-section-header">
          <div>
            <div className="backtest-section-badge">QUANTITATIVE COCKPIT</div>
            <h2 className="backtest-section-title">Institutional Simulation Matrix</h2>
            <div className="backtest-section-desc">
              Gapless multi-dimensional performance radar, risk attribution scorecard, and validation modules.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Active Instrument: <strong style={{ color: 'var(--accent-cyan)' }}>{symbol}</strong> · Strategy: <strong style={{ color: 'var(--text-primary)' }}>{strategyType.toUpperCase().replace('_', ' ')}</strong>
            </span>
          </div>
        </div>

        <div className="backtest-bento-grid">
          {/* Cell 1: Quant Performance Radar (Cols 1-8, Rows 1-2 = 16 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 8',
              gridRow: 'span 2',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '280px'
            }}
          >
            <div>
              <div className="backtest-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <TrendingUp size={14} color="var(--accent-cyan)" />
                  QUANT PERFORMANCE RADAR & EQUITY TRAJECTORY
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {equityCurve.length} Daily Observations
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '16px' }}>
                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Strategy PnL</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.total_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.total_pnl || 0) >= 0 ? '+' : ''}₹{(metrics.total_pnl || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Return</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.total_return_pct || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.total_return_pct || 0) >= 0 ? '+' : ''}{metrics.total_return_pct || '0.0'}%
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>CAGR vs Nifty</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.cagr || '0.0'}% <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>({metrics.benchmark_cagr || '0.0'}%)</span>
                  </div>
                </div>

                <div style={{ padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Alpha Spread</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (metrics.alpha || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {(metrics.alpha || 0) >= 0 ? '+' : ''}{metrics.alpha || '0.0'}%
                  </div>
                </div>
              </div>

              {/* Miniature Vectorized Equity Preview */}
              {strategySvgPoints ? (
                <div className="backtest-mini-chart-container">
                  <svg viewBox="0 0 1000 300" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                    <defs>
                      <linearGradient id="bentoEquityGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    {benchmarkSvgPoints && (
                      <polyline
                        fill="none"
                        className="backtest-benchmark-line"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                        points={benchmarkSvgPoints}
                      />
                    )}
                    <polyline
                      fill="none"
                      stroke="var(--accent-cyan)"
                      strokeWidth="3"
                      points={strategySvgPoints}
                    />
                  </svg>
                  <div className="backtest-chart-legend">
                    <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>— Strategy</span>
                    <span style={{ color: 'var(--text-muted)' }}>··· Benchmark</span>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px', background: 'rgba(255,255,255,0.01)', borderRadius: '8px' }}>
                  Simulation data armed. Run backtest to populate live vectorized equity curve.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Trades: <strong style={{ color: 'var(--text-primary)' }}>{metrics.total_trades || 0}</strong> ({metrics.win_count || 0}W / {metrics.loss_count || 0}L) · Win Rate: <strong style={{ color: 'var(--accent-amber)' }}>{metrics.win_rate || 0}%</strong>
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('overview'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Inspect Equity Breakdown <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 2: Institutional Risk & Robustness Scorecard (Cols 9-12, Rows 1-2 = 8 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 4',
              gridRow: 'span 2',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              minHeight: '280px'
            }}
          >
            <div>
              <div className="backtest-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="var(--accent-amber)" />
                  INSTITUTIONAL RISK SCORECARD
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  SEBI Mandate
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Calmar Ratio</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: (metrics.calmar_ratio || 0) >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                    {metrics.calmar_ratio || '0.00'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Sharpe / Sortino</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.sharpe_ratio || '0.00'} / {metrics.sortino_ratio || '0.00'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Max Drawdown</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--loss-red)' }}>
                    -{metrics.max_drawdown_pct || '0.0'}% <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>({metrics.max_dd_duration_days || 0}d)</span>
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Value at Risk (95%)</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--loss-red)' }}>
                    -{metrics.var_95_pct || '0.0'}%
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Kelly Bet Size</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {metrics.kelly_pct || '0.0'}%
                  </span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Taxes: ₹{(metrics.total_statutory_fees || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('walk_forward'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Validate WFA <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 3: Multi-Strategy Leaderboard Quick Trigger (Cols 1-3, Row 3 = 3 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => {
              setActiveTab('compare');
              if (!comparisonData) handleRunComparison();
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} color="var(--accent-cyan)" />
                MULTI-STRATEGY LEADERBOARD
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              8 Quant Models
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Compare RSI, EMA, Supertrend & Donchian side-by-side with Calmar rankings.
            </div>
          </div>

          {/* Cell 4: Monte Carlo Robustness Quick Trigger (Cols 4-6, Row 3 = 3 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => {
              setActiveTab('monte_carlo');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Shuffle size={14} color="#a855f7" />
                MONTE CARLO MATRIX
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              1,000 Iterations
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Bootstrap resampling reveals 5th, 50th, and 95th percentile drawdowns.
            </div>
          </div>

          {/* Cell 5: Walk-Forward Validation (WFA 70/30) Quick Trigger (Cols 7-9, Row 3 = 3 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => {
              setActiveTab('walk_forward');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <SplitSquareVertical size={14} color="var(--profit-green)" />
                WALK-FORWARD ANALYSIS
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              70/30 OOS Split
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Out-of-sample efficiency tests protect against curve-fitting overfitting.
            </div>
          </div>

          {/* Cell 6: Indian Statutory Costs Quick Trigger (Cols 10-12, Row 3 = 3 units) */}
          <div
            className="backtest-bento-card"
            style={{
              gridColumn: 'span 3',
              gridRow: 'span 1',
              cursor: 'pointer'
            }}
            onClick={() => {
              setActiveTab('trades');
              scrollToWorkspace();
            }}
          >
            <div className="backtest-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Activity size={14} color="var(--accent-amber)" />
                EXECUTED TRADE LEDGER
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              {tradeLog.length} Recorded Trades
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Inspect exact entry/exit fills, slippage impacts, and STT taxation receipts.
            </div>
          </div>
        </div>
      </section>

      {/* Desire: Interactive Quant Workspace */}
      <section id="backtest-workspace" className="backtest-workspace-section">
        <div className="backtest-container">
          <header className="backtest-header">
        <div>
          <h1>Strategy Backtest Engine</h1>
          <span className="backtest-header-sub">
            Quantitative historical simulation with zero look-ahead bias, Monte Carlo robustness & walk-forward validation
          </span>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            type="button"
            className="btn-secondary" 
            onClick={() => { setActiveTab('compare'); handleRunComparison(); }} 
            disabled={comparingLoading}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px', fontWeight: 600 }}
          >
            <Layers size={15} color="var(--accent-cyan)" />
            {comparingLoading ? 'Ranking...' : 'Compare 8 Strategies'}
          </button>
          <button 
            className="btn-primary" 
            onClick={executeBacktest} 
            disabled={loading} 
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px', fontWeight: 700 }}
          >
            <Play size={16} fill="currentColor" /> {loading ? 'Simulating...' : 'Run Backtest'}
          </button>
        </div>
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
              <option value="donchian">Donchian Channel Breakout (Turtle 20/10)</option>
              <option value="dual_momentum">Dual Momentum (Relative Strength vs Nifty)</option>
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

          {strategyType === 'donchian' && (
            <>
              <div className="config-group">
                <label>ENTRY CHANNEL HIGH ({paramFast} BARS)</label>
                <input 
                  type="range" 
                  min="10" 
                  max="55" 
                  value={paramFast} 
                  onChange={(e) => setParamFast(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-cyan)' }}
                />
              </div>
              <div className="config-group">
                <label>EXIT CHANNEL LOW ({paramSlow} BARS)</label>
                <input 
                  type="range" 
                  min="5" 
                  max="30" 
                  value={paramSlow} 
                  onChange={(e) => setParamSlow(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent-cyan)' }}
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
            <label>INDIAN STATUTORY TAXES + BROKERAGE</label>
            <input 
              type="text" 
              disabled
              value="STT (0.1%) + GST + ₹20 Flat"
              className="config-input mono"
              style={{ opacity: 0.8 }}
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
          title="Executing Quantitative Simulation Suite"
          telemetrySteps={[
            'Loading historical daily & intraday candle matrices…',
            'Applying point-in-time signal shifting (next bar Open execution)…',
            'Computing Indian statutory STT, exchange charges, and SEBI fees…',
            'Running 1,000 Monte Carlo bootstrap iterations & Walk-Forward split…'
          ]}
          estimatedDurationMs={2600}
        />
      )}

      {!result && !loading && !errorMsg && (
        <EmptyState
          badge="QUANT_ENGINE_ARMED"
          title="Run Historical Backtest Simulation"
          description="Evaluate algorithmic trading strategies across years of real NSE OHLC market data with exact transaction slippage, Indian statutory taxes, and Monte Carlo robustness testing."
          primaryAction={{
            label: `Simulate ${strategyType.toUpperCase().replace('_', ' ')} on ${symbol}`,
            onClick: executeBacktest,
            icon: <Play size={14} />
          }}
          suggestions={[
            { label: 'SMA Cross on NIFTY 50', onClick: () => { setSymbol('NIFTY 50'); setStrategyType('sma_cross'); } },
            { label: 'Donchian Turtle on RELIANCE', onClick: () => { setSymbol('RELIANCE'); setStrategyType('donchian'); } },
            { label: 'Supertrend on BANKNIFTY', onClick: () => { setSymbol('BANKNIFTY'); setStrategyType('supertrend'); } }
          ]}
        />
      )}

      {result && (
        <>
          {/* Institutional KPI Summary Grid */}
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
              <span className="kpi-title">Calmar & Sharpe Ratios</span>
              <div className="kpi-value mono" style={{ color: (metrics.calmar_ratio || 0) >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
                {metrics.calmar_ratio} <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Calmar</span>
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Sharpe: <strong className="mono">{metrics.sharpe_ratio}</strong></span>
                <span>Sortino: <strong className="mono">{metrics.sortino_ratio}</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Max Drawdown & Tail Risk</span>
              <div className="kpi-value mono" style={{ color: 'var(--loss-red)' }}>
                -{metrics.max_drawdown_pct}%
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Recovery: <strong className="mono">{metrics.max_dd_duration_days} days</strong></span>
                <span>VaR 95%: <strong className="mono">-{metrics.var_95_pct}%</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Win Rate & Expectancy</span>
              <div className="kpi-value mono" style={{ color: 'var(--accent-amber)' }}>
                {metrics.win_rate}%
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Trades: <strong className="mono">{metrics.total_trades}</strong> ({metrics.win_count}W / {metrics.loss_count}L)</span>
                <span>Profit Factor: <strong className="mono">{metrics.profit_factor}</strong></span>
              </div>
            </div>

            <div className="glass-card kpi-card">
              <span className="kpi-title">Statutory Fees & Kelly</span>
              <div className="kpi-value mono" style={{ color: 'var(--text-primary)' }}>
                ₹{(metrics.total_statutory_fees || 0).toLocaleString('en-IN')}
              </div>
              <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>STT + GST + Brokerage</span>
                <span>Kelly Bet: <strong className="mono">{metrics.kelly_pct}%</strong></span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '24px', gap: '8px', overflowX: 'auto' }}>
            {[
              { id: 'overview', label: 'Equity Curve & Benchmark' },
              { id: 'monte_carlo', label: `Monte Carlo Robustness (1,000 Iter)` },
              { id: 'walk_forward', label: 'Walk-Forward Validation (70/30)' },
              { id: 'compare', label: 'Strategy Compare Leaderboard' },
              { id: 'trades', label: `Executed Trades Log (${tradeLog.length})` },
              { id: 'monthly', label: 'Monthly Returns Heatmap' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  if (tab.id === 'compare' && !comparisonData) {
                    handleRunComparison();
                  }
                }}
                style={{
                  padding: '12px 18px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: activeTab === tab.id ? '2px solid var(--accent-cyan)' : '2px solid transparent',
                  color: activeTab === tab.id ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontWeight: activeTab === tab.id ? 700 : 500,
                  fontSize: '13px',
                  whiteSpace: 'nowrap'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: Equity Curve & Drawdown Chart */}
          {activeTab === 'overview' && (
            <div className="glass-card chart-container">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)' }}>Portfolio Valuation Growth vs Benchmark</h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Zero Look-Ahead Execution (Next Bar Open) · Indian Delivery Taxes Included
                  </span>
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

                    {/* Benchmark Line */}
                    {benchmarkSvgPoints && (
                      <polyline
                        fill="none"
                        stroke="var(--accent-cyan)"
                        strokeWidth="2"
                        opacity="0.8"
                        points={benchmarkSvgPoints}
                      />
                    )}

                    {/* Strategy Line */}
                    {strategySvgPoints && (
                      <polyline
                        fill="none"
                        stroke="var(--accent-amber)"
                        strokeWidth="3"
                        points={strategySvgPoints}
                      />
                    )}
                  </svg>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Monte Carlo Simulation (1,000 Iterations) */}
          {activeTab === 'monte_carlo' && (
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Shuffle size={18} color="var(--accent-cyan)" />
                    Monte Carlo Robustness Engine (1,000 Bootstrap Resamplings)
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Randomizes trade execution order 1,000 times to uncover tail drawdowns and horizon loss probabilities
                  </span>
                </div>
                <span className="badge badge-info mono" style={{ fontSize: '11px' }}>
                  N = {monteCarlo.simulations_count || 1000} SIMULATIONS
                </span>
              </div>

              {/* Monte Carlo Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
                <div className="glass-card" style={{ padding: '16px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Expected Max Drawdown</span>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-amber)', marginTop: '4px' }}>
                    {monteCarlo.expected_max_dd}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Median: {monteCarlo.median_max_dd}%</span>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Worst 95% Confidence DD</span>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--loss-red)', marginTop: '4px' }}>
                    -{monteCarlo.worst_95pct_dd}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>5% tail risk scenario</span>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>1-Year Loss Probability</span>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: (monteCarlo.prob_loss_1y || 0) < 20 ? 'var(--profit-green)' : 'var(--accent-amber)', marginTop: '4px' }}>
                    {monteCarlo.prob_loss_1y}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Risk of net negative year</span>
                </div>

                <div className="glass-card" style={{ padding: '16px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>90% Confidence Return Range</span>
                  <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '6px' }}>
                    {monteCarlo.confidence_intervals?.p5_return}% to +{monteCarlo.confidence_intervals?.p95_return}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Median: +{monteCarlo.confidence_intervals?.median_return}%</span>
                </div>
              </div>

              {/* Loss Probability across Holding Horizons Table */}
              <div style={{ marginBottom: '24px' }}>
                <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', color: 'var(--text-primary)' }}>
                  Probability of Loss across Investment Horizons
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                  {[
                    { label: '1 Month (4 Trades)', prob: monteCarlo.prob_loss_1m },
                    { label: '3 Months (12 Trades)', prob: monteCarlo.prob_loss_3m },
                    { label: '6 Months (24 Trades)', prob: monteCarlo.prob_loss_6m },
                    { label: '1 Full Year (Annual)', prob: monteCarlo.prob_loss_1y }
                  ].map((h, i) => (
                    <div key={i} className="glass-card" style={{ padding: '14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '4px' }}>{h.label}</div>
                      <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: (h.prob || 0) < 25 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                        {h.prob}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Simulated Paths Visualizer */}
              {monteCarlo.sample_paths?.length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', color: 'var(--text-primary)' }}>
                    Sample Simulated Random Equity Trajectories (10 Resampled Runs)
                  </h4>
                  <div style={{ width: '100%', height: '220px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', padding: '12px', boxSizing: 'border-box' }}>
                    <svg width="100%" height="100%" viewBox="0 0 1000 200" preserveAspectRatio="none">
                      {monteCarlo.sample_paths.map((path: number[], pIdx: number) => {
                        const minP = Math.min(...path) * 0.95;
                        const maxP = Math.max(...path) * 1.05;
                        const rangeP = maxP - minP || 1;
                        const pts = path.map((val, idx) => {
                          const x = (idx / (path.length - 1)) * 1000;
                          const y = 200 - (((val - minP) / rangeP) * 200);
                          return `${x},${y}`;
                        }).join(' ');
                        return (
                          <polyline
                            key={pIdx}
                            fill="none"
                            stroke={pIdx === 0 ? 'var(--accent-cyan)' : 'rgba(255, 171, 0, 0.35)'}
                            strokeWidth={pIdx === 0 ? "2" : "1"}
                            points={pts}
                          />
                        );
                      })}
                    </svg>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Walk-Forward Validation (70/30 Split) */}
          {activeTab === 'walk_forward' && (
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <SplitSquareVertical size={18} color="var(--accent-amber)" />
                    Walk-Forward Out-of-Sample Validation (70/30 Split)
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Trains parameters on first 70% of history and rigorously evaluates robustness on untouched 30% out-of-sample data
                  </span>
                </div>

                <span className={`badge ${walkForward.verdict === 'ROBUST' ? 'badge-success' : walkForward.verdict === 'MODERATE' ? 'badge-warning' : 'badge-danger'} mono`} style={{ fontSize: '12px', padding: '6px 12px' }}>
                  {walkForward.verdict}
                </span>
              </div>

              {/* WFO Metric Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-card" style={{ padding: '18px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Walk-Forward Efficiency (WFE)</span>
                  <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: (walkForward.wfe_ratio || 0) >= 60 ? 'var(--profit-green)' : 'var(--accent-amber)', marginTop: '6px' }}>
                    {walkForward.wfe_ratio}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Target threshold: &gt;55% for robust systems</span>
                </div>

                <div className="glass-card" style={{ padding: '18px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>In-Sample CAGR (Training 70%)</span>
                  <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '6px' }}>
                    {walkForward.train_cagr}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Period: {walkForward.train_period}</span>
                </div>

                <div className="glass-card" style={{ padding: '18px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Out-of-Sample CAGR (Test 30%)</span>
                  <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: (walkForward.test_cagr || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', marginTop: '6px' }}>
                    {walkForward.test_cagr}%
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Period: {walkForward.test_period}</span>
                </div>
              </div>

              {/* Verdict Explanation Box */}
              <div className="glass-card" style={{ padding: '18px', background: 'rgba(255, 255, 255, 0.02)', borderLeft: `4px solid ${walkForward.verdict === 'ROBUST' ? 'var(--profit-green)' : walkForward.verdict === 'MODERATE' ? 'var(--accent-amber)' : 'var(--loss-red)'}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  {walkForward.verdict === 'ROBUST' ? (
                    <CheckCircle2 size={16} color="var(--profit-green)" />
                  ) : (
                    <AlertTriangle size={16} color="var(--accent-amber)" />
                  )}
                  <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
                    Robustness Diagnostic: {walkForward.verdict}
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {walkForward.description}
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: Multi-Strategy Compare Leaderboard */}
          {activeTab === 'compare' && (
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={18} color="var(--accent-cyan)" />
                    Multi-Strategy Comparative Leaderboard on {symbol}
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Evaluates all 8 technical & momentum strategies side-by-side with identical slippage & Indian delivery costs
                  </span>
                </div>
                <button 
                  type="button" 
                  className="btn-secondary" 
                  onClick={handleRunComparison} 
                  disabled={comparingLoading}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 14px' }}
                >
                  <Activity size={13} /> {comparingLoading ? 'Re-evaluating...' : 'Refresh Leaderboard'}
                </button>
              </div>

              {comparingLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Running side-by-side backtest across 8 quantitative models on {symbol}…
                </div>
              ) : comparisonData?.leaderboard?.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '12px 14px' }}>Rank</th>
                        <th style={{ padding: '12px 14px' }}>Strategy</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>Total Return</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>CAGR</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>Calmar</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>Sharpe</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>Max DD</th>
                        <th style={{ padding: '12px 14px', textAlign: 'right' }}>Win Rate</th>
                        <th style={{ padding: '12px 14px', textAlign: 'center' }}>Robustness</th>
                        <th style={{ padding: '12px 14px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonData.leaderboard.map((row: any, rIdx: number) => (
                        <tr key={rIdx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          <td style={{ padding: '12px 14px' }} className="mono bold">#{rIdx + 1}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.strategy_name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.total_trades} trades</div>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }} className={`mono ${row.total_return_pct >= 0 ? 'text-success' : 'text-danger'}`}>
                            {row.total_return_pct >= 0 ? '+' : ''}{row.total_return_pct}%
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono bold">
                            {row.cagr}%
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right', color: row.calmar_ratio >= 1 ? 'var(--profit-green)' : 'var(--accent-amber)' }} className="mono bold">
                            {row.calmar_ratio}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                            {row.sharpe_ratio}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono text-danger">
                            -{row.max_drawdown_pct}%
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }} className="mono">
                            {row.win_rate}%
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                            <span className={`badge ${row.robustness === 'ROBUST' ? 'badge-success' : row.robustness === 'MODERATE' ? 'badge-warning' : 'badge-danger'} mono`} style={{ fontSize: '10px' }}>
                              {row.robustness}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => {
                                handleStrategyChange(row.strategy_id);
                                executeBacktest();
                              }}
                              style={{ padding: '4px 10px', fontSize: '11px' }}
                            >
                              Load
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Click "Refresh Leaderboard" above to benchmark all strategies on {symbol}.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Executed Trade Log Table */}
          {activeTab === 'trades' && (
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <input 
                  type="text" 
                  placeholder="Search Trade Log (date, reason)..." 
                  value={tradeSearch}
                  onChange={(e) => setTradeSearch(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', width: '260px', outline: 'none' }}
                />
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Showing {tradeLog.length} simulated trades · Next-Bar Open Execution
                </span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      <th style={{ padding: '14px 16px' }}>Trade ID</th>
                      <th style={{ padding: '14px 16px' }}>Entry Date</th>
                      <th style={{ padding: '14px 16px' }}>Exit Date</th>
                      <th style={{ padding: '14px 16px' }}>Qty</th>
                      <th style={{ padding: '14px 16px' }}>Entry</th>
                      <th style={{ padding: '14px 16px' }}>Exit</th>
                      <th style={{ padding: '14px 16px', textAlign: 'right' }}>STT/Fees (₹)</th>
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
                          <td style={{ padding: '14px 16px' }} className="mono">{t.qty}</td>
                          <td style={{ padding: '14px 16px' }} className="mono">₹{t.entry_price?.toFixed(2)}</td>
                          <td style={{ padding: '14px 16px' }} className="mono">₹{t.exit_price?.toFixed(2)}</td>
                          <td style={{ padding: '14px 16px', textAlign: 'right' }} className="mono text-muted">
                            ₹{t.statutory_fees || 40}
                          </td>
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

          {/* TAB 6: Monthly Returns Heatmap */}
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
            {/* Preset 1: Donchian Turtle Trend */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("NIFTY 50");
                setStrategyType("donchian");
                setParamFast(20);
                setParamSlow(10);
                setStopLossPct(4);
                setTargetPct(15);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(0, 245, 212, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-success" style={{ fontSize: '10px' }}>TURTLE SYSTEM</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 700 }}>NIFTY 50</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Donchian Channel Breakout (20/10)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Legendary Turtle Trend system: enters on 20-day high breakout, trails stop along 10-day low channel.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +15% · SL: -4%</span>
                <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>

            {/* Preset 2: Nifty 50 Golden Cross */}
            <div 
              className="glass-card"
              onClick={() => {
                setSymbol("RELIANCE");
                setStrategyType("sma_cross");
                setParamFast(20);
                setParamSlow(50);
                setStopLossPct(5);
                setTargetPct(15);
              }}
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(255, 159, 28, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-warning" style={{ fontSize: '10px' }}>TREND FOLLOWING</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 700 }}>RELIANCE</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  SMA Golden Cross (20/50)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Long-term structural trend-riding system. Buys when the 20-day SMA crosses above the 50-day SMA.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +15% · SL: -5%</span>
                <span style={{ fontSize: '12px', color: 'var(--accent-amber)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Load Strategy <ArrowRight size={13} />
                </span>
              </div>
            </div>

            {/* Preset 3: BankNifty Fast Momentum */}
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
              style={{ padding: '20px', cursor: 'pointer', border: '1px solid rgba(139, 92, 246, 0.25)', transition: 'all 0.2s ease', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span className="badge badge-info" style={{ fontSize: '10px' }}>HIGH BETA MOMENTUM</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-violet)', fontWeight: 700 }}>BANKNIFTY</span>
                </div>
                <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Fast EMA Crossover (9/21)
                </h4>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  High-responsiveness exponential moving average system tailored for financial sector swings.
                </p>
              </div>
              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target: +10% · SL: -4%</span>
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
                  Adaptive Average True Range breakout engine with dynamic volatility trailing stops.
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
        </div>
      )}
        </div>
      </section>

      {/* Action: Executive Command Launchpad */}
      <section className="backtest-action-launchpad">
        <div className="backtest-section-header">
          <div>
            <div className="backtest-section-badge">INTEGRATED WORKFLOW</div>
            <h2 className="backtest-section-title">Institutional Trading Command Hub</h2>
            <div className="backtest-section-desc">
              Seamlessly bridge quant backtested alpha into live broker execution, family vault rebalancing, and derivatives risk control.
            </div>
          </div>
        </div>

        <div className="backtest-launchpad-grid">
          <Link to="/trading" className="backtest-launchpad-card">
            <div>
              <div className="backtest-launchpad-icon" style={{ background: 'rgba(56, 189, 248, 0.1)', color: 'var(--accent-cyan)' }}>
                <Cpu size={20} />
              </div>
              <div className="backtest-launchpad-title">Kite Trading Terminal</div>
              <div className="backtest-launchpad-desc">
                Deploy tested strategy entry rules directly to Zerodha Kite OMS with trailing GTT ratchets and pre-trade margin verification.
              </div>
            </div>
            <div className="backtest-launchpad-action" style={{ color: 'var(--accent-cyan)' }}>
              Launch Trading Suite <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/" className="backtest-launchpad-card">
            <div>
              <div className="backtest-launchpad-icon" style={{ background: 'rgba(255, 171, 0, 0.1)', color: 'var(--accent-amber)' }}>
                <Briefcase size={20} />
              </div>
              <div className="backtest-launchpad-title">Multi-Vault Horizon</div>
              <div className="backtest-launchpad-desc">
                Allocate capital across family vaults (Conservative, Aggressive, Hedging) to size quant strategies without compromising core reserves.
              </div>
            </div>
            <div className="backtest-launchpad-action" style={{ color: 'var(--accent-amber)' }}>
              Open Multi-Vault Matrix <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/risk" className="backtest-launchpad-card">
            <div>
              <div className="backtest-launchpad-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--loss-red)' }}>
                <ShieldCheck size={20} />
              </div>
              <div className="backtest-launchpad-title">Risk & Derivatives Console</div>
              <div className="backtest-launchpad-desc">
                Audit tail risk, portfolio beta, Black-Scholes Greeks, and execute delta-hedging index options when backtest drawdowns alert.
              </div>
            </div>
            <div className="backtest-launchpad-action" style={{ color: 'var(--loss-red)' }}>
              Open Risk Center <ArrowRight size={14} />
            </div>
          </Link>

          <Link to="/portfolio" className="backtest-launchpad-card">
            <div>
              <div className="backtest-launchpad-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--profit-green)' }}>
                <TrendingUp size={20} />
              </div>
              <div className="backtest-launchpad-title">Portfolio Holdings Allocator</div>
              <div className="backtest-launchpad-desc">
                Review real asset weights, sector concentration radar, and active drift against tactical rebalance targets across 7 asset sub-systems.
              </div>
            </div>
            <div className="backtest-launchpad-action" style={{ color: 'var(--profit-green)' }}>
              Explore Asset Allocator <ArrowRight size={14} />
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}
