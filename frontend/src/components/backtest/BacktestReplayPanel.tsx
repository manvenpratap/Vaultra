import { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Play, Pause, RotateCcw, SkipBack, SkipForward, Calendar, ShieldAlert } from 'lucide-react';
import { EmptyState } from '../common/StateView';

export interface ReplayPoint {
  date: string;
  portfolio_value: number;
  drawdown_pct?: number;
  price?: number;
  pos_dir?: number;
  signal?: number;
  sl_level?: number | null;
  tp_level?: number | null;
}

export interface BenchmarkPoint {
  date: string;
  benchmark_value: number;
}

export interface ReplayTrade {
  trade_id?: number;
  entry_date: string;
  exit_date: string;
  direction?: string;
  qty: number;
  entry_price: number;
  exit_price: number;
  pnl: number;
  pnl_pct: number;
  reason: string;
  mae_pct?: number;
  mfe_pct?: number;
}

interface BacktestReplayPanelProps {
  symbol: string;
  strategyType: string;
  equityCurve: ReplayPoint[];
  benchmarkCurve: BenchmarkPoint[];
  trades: ReplayTrade[];
}

const SPEED_INTERVALS_MS: Record<1 | 2 | 5 | 10, number> = {
  1: 280,
  2: 140,
  5: 55,
  10: 22,
};

export function BacktestReplayPanel({
  symbol,
  strategyType,
  equityCurve,
  benchmarkCurve,
  trades,
}: BacktestReplayPanelProps) {
  const [cursor, setCursor] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 2 | 5 | 10>(2);

  const totalBars = equityCurve.length;

  useEffect(() => {
    setPlaying(false);
    setCursor(totalBars > 0 ? Math.min(20, totalBars - 1) : 0);
  }, [totalBars, symbol, strategyType]);

  useEffect(() => {
    if (!playing || totalBars === 0) return;
    if (cursor >= totalBars - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= totalBars - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, SPEED_INTERVALS_MS[speed]);
    return () => window.clearInterval(timer);
  }, [playing, speed, totalBars, cursor]);

  const currentBar = totalBars > 0 ? equityCurve[Math.min(cursor, totalBars - 1)] : null;
  const visibleSlice = useMemo(() => equityCurve.slice(0, cursor + 1), [equityCurve, cursor]);
  const visibleBmSlice = useMemo(() => benchmarkCurve.slice(0, cursor + 1), [benchmarkCurve, cursor]);

  const jumpToDate = (dateStr: string) => {
    if (!dateStr || totalBars === 0) return;
    const idx = equityCurve.findIndex((p) => p.date >= dateStr);
    if (idx >= 0) {
      setPlaying(false);
      setCursor(idx);
    }
  };

  // Price + SL/TP chart geometry (using full date span so user watches chart form naturally left-to-right)
  const priceChart = useMemo(() => {
    if (totalBars < 2 || !equityCurve.some((p) => Number(p.price) > 0)) return null;
    const W = 760;
    const H = 220;
    const PAD = { l: 56, r: 14, t: 14, b: 22 };

    const prices: number[] = [];
    equityCurve.forEach((p) => {
      if (p.price && p.price > 0) prices.push(p.price);
      if (p.sl_level && p.sl_level > 0) prices.push(p.sl_level);
      if (p.tp_level && p.tp_level > 0) prices.push(p.tp_level);
    });
    const minP = Math.min(...prices) * 0.985;
    const maxP = Math.max(...prices) * 1.015;

    const xScale = d3.scaleLinear().domain([0, totalBars - 1]).range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([minP, maxP]).nice().range([H - PAD.b, PAD.t]);

    const priceLine = d3.line<ReplayPoint>()
      .defined((d) => (d.price ?? 0) > 0)
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.price ?? minP));

    const slLine = d3.line<ReplayPoint>()
      .defined((d) => d.sl_level != null && d.sl_level > 0)
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.sl_level as number));

    const tpLine = d3.line<ReplayPoint>()
      .defined((d) => d.tp_level != null && d.tp_level > 0)
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.tp_level as number));

    return {
      W,
      H,
      PAD,
      xScale,
      yScale,
      yTicks: yScale.ticks(4),
      pricePath: priceLine(visibleSlice) || '',
      slPath: slLine(visibleSlice) || '',
      tpPath: tpLine(visibleSlice) || '',
    };
  }, [equityCurve, visibleSlice, totalBars]);

  // Forming Portfolio Equity vs Benchmark chart geometry
  const eqChart = useMemo(() => {
    if (totalBars < 2) return null;
    const W = 760;
    const H = 185;
    const PAD = { l: 64, r: 14, t: 12, b: 22 };

    const vals = [
      ...equityCurve.map((p) => p.portfolio_value),
      ...benchmarkCurve.map((b) => b.benchmark_value),
    ].filter((v) => Number.isFinite(v));
    const minV = Math.min(...vals) * 0.97;
    const maxV = Math.max(...vals) * 1.03;

    const xScale = d3.scaleLinear().domain([0, totalBars - 1]).range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([minV, maxV]).nice().range([H - PAD.b, PAD.t]);

    const stratLine = d3.line<ReplayPoint>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.portfolio_value));

    const bmLine = d3.line<BenchmarkPoint>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.benchmark_value));

    return {
      W,
      H,
      PAD,
      xScale,
      yScale,
      yTicks: yScale.ticks(4),
      stratPath: stratLine(visibleSlice) || '',
      bmPath: visibleBmSlice.length > 1 ? bmLine(visibleBmSlice) || '' : '',
    };
  }, [equityCurve, benchmarkCurve, visibleSlice, visibleBmSlice, totalBars]);

  const journalTrades = useMemo(() => {
    if (!currentBar) return [];
    return trades
      .filter((t) => t.entry_date <= currentBar.date)
      .slice()
      .reverse();
  }, [trades, currentBar]);

  if (!currentBar || totalBars < 2) {
    return (
      <div className="glass-card" style={{ padding: '24px' }}>
        <EmptyState
          badge="NO REPLAY TELEMETRY"
          title="Run a Backtest to Launch Strategy Replay Studio"
          description="Execute a simulation first to inspect bar-by-bar entries, trailing stop / break-even rails, and live equity progression."
        />
      </div>
    );
  }

  const posLabel =
    currentBar.pos_dir === 1 ? 'LONG' : currentBar.pos_dir === -1 ? 'SHORT' : 'FLAT';
  const posColor =
    currentBar.pos_dir === 1
      ? 'var(--profit-green)'
      : currentBar.pos_dir === -1
        ? 'var(--loss-red)'
        : 'var(--text-muted)';

  return (
    <div className="glass-card replay-studio-card" style={{ padding: '22px' }}>
      {/* Replay Transport Controls */}
      <div className="replay-toolbar">
        <div>
          <h3 style={{ margin: '0 0 3px 0', fontSize: '15px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Play size={15} color="var(--accent-cyan)" />
            Strategy Replay Studio · {symbol} ({strategyType.toUpperCase()})
          </h3>
          <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            Bar {cursor + 1} / {totalBars} · Scrub any date to audit entry triggers, stop/target rails, and unrealized drawdown
          </span>
        </div>

        <div className="replay-controls-cluster">
          <button
            type="button"
            className="btn-secondary replay-icon-btn"
            onClick={() => { setPlaying(false); setCursor(0); }}
            title="Restart from Bar 1"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="btn-secondary replay-icon-btn"
            onClick={() => { setPlaying(false); setCursor((c) => Math.max(0, c - 1)); }}
            title="Step Back 1 Bar"
          >
            <SkipBack size={14} />
          </button>
          <button
            type="button"
            className="btn-primary replay-play-btn"
            onClick={() => {
              if (cursor >= totalBars - 1) setCursor(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            <span>{playing ? 'Pause' : cursor >= totalBars - 1 ? 'Replay' : 'Play'}</span>
          </button>
          <button
            type="button"
            className="btn-secondary replay-icon-btn"
            onClick={() => { setPlaying(false); setCursor((c) => Math.min(totalBars - 1, c + 1)); }}
            title="Step Forward 1 Bar"
          >
            <SkipForward size={14} />
          </button>

          <div className="replay-speed-group">
            {([1, 2, 5, 10] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                className={`replay-speed-btn mono ${speed === sp ? 'active' : ''}`}
                onClick={() => setSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>

          <label className="replay-date-jump" title="Start replay from specific date">
            <Calendar size={13} color="var(--accent-cyan)" />
            <input
              type="date"
              min={equityCurve[0]?.date}
              max={equityCurve[totalBars - 1]?.date}
              value={currentBar.date}
              onChange={(e) => jumpToDate(e.target.value)}
              className="config-input mono"
              style={{ padding: '4px 8px', fontSize: '11.5px', width: '132px' }}
            />
          </label>
        </div>
      </div>

      {/* Scrub Slider */}
      <div className="replay-scrubber-row">
        <span className="mono replay-date-cap">{equityCurve[0]?.date}</span>
        <input
          type="range"
          min={0}
          max={totalBars - 1}
          value={cursor}
          onChange={(e) => {
            setPlaying(false);
            setCursor(Number(e.target.value));
          }}
          className="replay-scrubber-input"
          aria-label="Replay bar timeline"
        />
        <span className="mono replay-date-cap">{equityCurve[totalBars - 1]?.date}</span>
      </div>

      {/* Live Position & Risk Telemetry HUD */}
      <div className="replay-hud-strip">
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Current Date</span>
          <strong className="mono">{currentBar.date}</strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Position State</span>
          <strong className="mono" style={{ color: posColor }}>{posLabel}</strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Asset Close</span>
          <strong className="mono">
            {currentBar.price ? `₹${currentBar.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
          </strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Active Stop Rail</span>
          <strong className="mono" style={{ color: currentBar.sl_level ? 'var(--loss-red)' : 'var(--text-muted)' }}>
            {currentBar.sl_level ? `₹${currentBar.sl_level.toFixed(2)}` : 'FLAT'}
          </strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Active Target Rail</span>
          <strong className="mono" style={{ color: currentBar.tp_level ? 'var(--profit-green)' : 'var(--text-muted)' }}>
            {currentBar.tp_level ? `₹${currentBar.tp_level.toFixed(2)}` : 'UNBOUNDED'}
          </strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Portfolio Equity</span>
          <strong className="mono" style={{ color: 'var(--accent-amber)' }}>
            ₹{currentBar.portfolio_value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </strong>
        </div>
        <div className="replay-hud-tile">
          <span className="replay-hud-lbl">Drawdown</span>
          <strong className="mono" style={{ color: (currentBar.drawdown_pct ?? 0) < -0.5 ? 'var(--loss-red)' : 'var(--text-secondary)' }}>
            {(currentBar.drawdown_pct ?? 0).toFixed(2)}%
          </strong>
        </div>
      </div>

      {/* Synchronized Charts Grid */}
      <div className="replay-charts-grid">
        {priceChart && (
          <div className="d3-subchart-card">
            <div className="d3-subchart-header">
              <strong style={{ fontSize: '12.5px' }}>Price Action + Active Stop-Loss &amp; Target Rails</strong>
              <div className="d3-legend-row mono">
                <span style={{ color: 'var(--accent-cyan)' }}>━ Price</span>
                <span style={{ color: 'var(--loss-red)' }}>╌ Stop Rail</span>
                <span style={{ color: 'var(--profit-green)' }}>╌ Target Rail</span>
              </div>
            </div>
            <svg viewBox={`0 0 ${priceChart.W} ${priceChart.H}`} className="d3-responsive-svg" role="img" aria-label="Replay price and stop rails">
              {priceChart.yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={priceChart.PAD.l}
                    y1={priceChart.yScale(t)}
                    x2={priceChart.W - priceChart.PAD.r}
                    y2={priceChart.yScale(t)}
                    stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                    strokeDasharray="3 3"
                  />
                  <text x={priceChart.PAD.l - 6} y={priceChart.yScale(t) + 3} textAnchor="end" className="chart-axis-label">
                    ₹{Math.round(t)}
                  </text>
                </g>
              ))}
              {priceChart.tpPath && (
                <path d={priceChart.tpPath} fill="none" stroke="var(--profit-green)" strokeWidth="1.5" strokeDasharray="4 3" />
              )}
              {priceChart.slPath && (
                <path d={priceChart.slPath} fill="none" stroke="var(--loss-red)" strokeWidth="1.5" strokeDasharray="4 3" />
              )}
              <path d={priceChart.pricePath} fill="none" stroke="var(--accent-cyan)" strokeWidth="2" />
              {currentBar.price && (
                <circle
                  cx={priceChart.xScale(cursor)}
                  cy={priceChart.yScale(currentBar.price)}
                  r="4.5"
                  fill={posColor}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
              )}
            </svg>
          </div>
        )}

        {eqChart && (
          <div className="d3-subchart-card">
            <div className="d3-subchart-header">
              <strong style={{ fontSize: '12.5px' }}>Forming Equity Curve vs Benchmark</strong>
              <div className="d3-legend-row mono">
                <span style={{ color: 'var(--accent-amber)' }}>━ Portfolio</span>
                <span style={{ color: 'var(--accent-cyan)' }}>╌ NIFTY 50</span>
              </div>
            </div>
            <svg viewBox={`0 0 ${eqChart.W} ${eqChart.H}`} className="d3-responsive-svg" role="img" aria-label="Replay portfolio equity curve">
              {eqChart.yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={eqChart.PAD.l}
                    y1={eqChart.yScale(t)}
                    x2={eqChart.W - eqChart.PAD.r}
                    y2={eqChart.yScale(t)}
                    stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                    strokeDasharray="3 3"
                  />
                  <text x={eqChart.PAD.l - 6} y={eqChart.yScale(t) + 3} textAnchor="end" className="chart-axis-label">
                    ₹{(t / 1000).toFixed(0)}k
                  </text>
                </g>
              ))}
              {eqChart.bmPath && (
                <path d={eqChart.bmPath} fill="none" stroke="var(--accent-cyan)" strokeWidth="1.5" strokeDasharray="4 3" opacity={0.75} />
              )}
              <path d={eqChart.stratPath} fill="none" stroke="var(--accent-amber)" strokeWidth="2.2" />
              <circle
                cx={eqChart.xScale(cursor)}
                cy={eqChart.yScale(currentBar.portfolio_value)}
                r="4.5"
                fill="var(--accent-amber)"
                stroke="#fff"
                strokeWidth="1.5"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Execution Journal up to Cursor Date */}
      <div style={{ marginTop: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldAlert size={14} color="var(--accent-cyan)" />
            Execution Journal as of {currentBar.date} ({journalTrades.length} event{journalTrades.length === 1 ? '' : 's'})
          </strong>
        </div>
        <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', borderRadius: '8px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                <th style={{ padding: '8px 12px' }}>Entry</th>
                <th style={{ padding: '8px 12px' }}>Exit / Status</th>
                <th style={{ padding: '8px 12px' }}>Dir</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Entry ₹</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Exit ₹</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Net P&amp;L</th>
                <th style={{ padding: '8px 12px' }}>Trigger</th>
              </tr>
            </thead>
            <tbody>
              {journalTrades.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No entries triggered on or before {currentBar.date}. Advance playback to inspect executions.
                  </td>
                </tr>
              ) : (
                journalTrades.map((t, i) => {
                  const isStillOpen = t.exit_date > currentBar.date;
                  return (
                    <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td className="mono" style={{ padding: '7px 12px' }}>{t.entry_date}</td>
                      <td className="mono" style={{ padding: '7px 12px' }}>
                        {isStillOpen ? (
                          <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>OPEN IN POSITION</span>
                        ) : t.exit_date}
                      </td>
                      <td className="mono" style={{ padding: '7px 12px' }}>{t.direction || 'LONG'}</td>
                      <td className="mono" style={{ padding: '7px 12px', textAlign: 'right' }}>₹{t.entry_price?.toFixed(2)}</td>
                      <td className="mono" style={{ padding: '7px 12px', textAlign: 'right' }}>
                        {isStillOpen ? '—' : `₹${t.exit_price?.toFixed(2)}`}
                      </td>
                      <td
                        className={`mono ${isStillOpen ? '' : t.pnl >= 0 ? 'text-success' : 'text-danger'}`}
                        style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}
                      >
                        {isStillOpen ? 'RUNNING' : `${t.pnl >= 0 ? '+' : ''}₹${t.pnl.toFixed(0)} (${t.pnl_pct >= 0 ? '+' : ''}${t.pnl_pct}%)`}
                      </td>
                      <td style={{ padding: '7px 12px' }}>
                        <span className={`trade-reason-badge ${t.reason === 'TARGET' ? 'reason-target' : t.reason?.includes('STOP') ? 'reason-sl' : 'reason-signal'}`}>
                          {isStillOpen ? 'ACTIVE' : t.reason}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
