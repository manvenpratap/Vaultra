import { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Crosshair, TrendingDown } from 'lucide-react';
import { EmptyState } from '../common/StateView';

interface TradeExcursion {
  trade_id?: number;
  entry_date?: string;
  exit_date?: string;
  pnl?: number;
  pnl_pct?: number;
  mae_pct?: number;
  mfe_pct?: number;
  giveback_pct?: number;
  reason?: string;
}

interface DrawdownEpisode {
  peak_date: string;
  trough_date: string;
  recovery_date?: string | null;
  depth_pct: number;
  duration_days: number;
  recovered: boolean;
}

interface ExcursionAndDrawdownPanelProps {
  trades: TradeExcursion[];
  drawdownEpisodes: DrawdownEpisode[];
  metrics: {
    sqn?: number;
    edge_ratio?: number;
    avg_mae_pct?: number;
    avg_mfe_pct?: number;
    avg_giveback_pct?: number;
  };
}

export function ExcursionAndDrawdownPanel({
  trades,
  drawdownEpisodes,
  metrics,
}: ExcursionAndDrawdownPanelProps) {
  const [hoveredTrade, setHoveredTrade] = useState<TradeExcursion | null>(null);

  const scatter = useMemo(() => {
    const valid = trades.filter(
      (t) => typeof t.mae_pct === 'number' && typeof t.mfe_pct === 'number'
    );
    if (valid.length === 0) return null;

    const W = 460;
    const H = 236;
    const PAD = { l: 46, r: 16, t: 16, b: 38 };
    const maxMae = Math.max(2, d3.max(valid, (d) => Math.abs(d.mae_pct || 0)) || 5) * 1.12;
    const maxMfe = Math.max(2, d3.max(valid, (d) => d.mfe_pct || 0) || 5) * 1.12;

    const xScale = d3.scaleLinear().domain([0, maxMae]).nice().range([PAD.l, W - PAD.r]);
    const yScale = d3.scaleLinear().domain([0, maxMfe]).nice().range([H - PAD.b, PAD.t]);
    const diagMax = Math.min(xScale.domain()[1], yScale.domain()[1]);

    return {
      W,
      H,
      PAD,
      valid,
      xScale,
      yScale,
      xTicks: xScale.ticks(5),
      yTicks: yScale.ticks(4),
      diagMax,
    };
  }, [trades]);

  return (
    <div className="excursion-dd-grid">
      {/* Left: D3 MAE vs MFE Scatter */}
      <div className="d3-subchart-card">
        <div className="d3-subchart-header">
          <div>
            <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Crosshair size={14} color="var(--accent-cyan)" />
              MAE vs MFE Excursion Edge Analysis
            </strong>
            <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>
              Maximum Adverse Excursion (heat taken) vs Maximum Favorable Excursion (upside captured)
            </span>
          </div>
          <div className="d3-legend-row mono">
            <span>SQN: <strong>{metrics.sqn ?? 0}</strong></span>
            <span>Edge Ratio: <strong style={{ color: 'var(--accent-cyan)' }}>{metrics.edge_ratio ?? 0}x</strong></span>
            <span>Avg Giveback: <strong style={{ color: 'var(--accent-amber)' }}>{metrics.avg_giveback_pct ?? 0}%</strong></span>
          </div>
        </div>

        {!scatter ? (
          <EmptyState
            compact
            badge="NO EXCURSIONS"
            title="No Closed Trade Excursions"
            description="Closed trades will populate MAE/MFE stop & target calibration points here."
          />
        ) : (
          <div className="d3-chart-frame">
            {hoveredTrade && (
              <div className="d3-hover-hud mono">
                <strong>#{hoveredTrade.trade_id}</strong>
                <span>MAE: {hoveredTrade.mae_pct?.toFixed(2)}%</span>
                <span>MFE: {hoveredTrade.mfe_pct?.toFixed(2)}%</span>
                <span style={{ color: (hoveredTrade.pnl ?? 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  P&amp;L: {(hoveredTrade.pnl_pct ?? 0) >= 0 ? '+' : ''}{hoveredTrade.pnl_pct}%
                </span>
              </div>
            )}
            <svg viewBox={`0 0 ${scatter.W} ${scatter.H}`} className="d3-responsive-svg" role="img" aria-label="MAE vs MFE scatter plot">
              {scatter.yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={scatter.PAD.l}
                    y1={scatter.yScale(t)}
                    x2={scatter.W - scatter.PAD.r}
                    y2={scatter.yScale(t)}
                    stroke="var(--border-subtle, rgba(255,255,255,0.07))"
                    strokeDasharray="3 3"
                  />
                  <text x={scatter.PAD.l - 6} y={scatter.yScale(t) + 3} textAnchor="end" className="chart-axis-label">
                    {t.toFixed(0)}%
                  </text>
                </g>
              ))}
              {scatter.xTicks.map((t, i) => (
                <text
                  key={i}
                  x={scatter.xScale(t)}
                  y={scatter.H - 18}
                  textAnchor="middle"
                  className="chart-axis-label"
                >
                  -{t.toFixed(0)}%
                </text>
              ))}
              {/* 1:1 Edge parity diagonal MFE = |MAE| */}
              <line
                x1={scatter.xScale(0)}
                y1={scatter.yScale(0)}
                x2={scatter.xScale(scatter.diagMax)}
                y2={scatter.yScale(scatter.diagMax)}
                stroke="var(--accent-amber)"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity={0.55}
              />
              {scatter.valid.map((t, i) => {
                const isWin = (t.pnl ?? 0) >= 0;
                return (
                  <circle
                    key={i}
                    cx={scatter.xScale(Math.abs(t.mae_pct || 0))}
                    cy={scatter.yScale(Math.max(0, t.mfe_pct || 0))}
                    r={hoveredTrade === t ? 6 : 4}
                    fill={isWin ? 'var(--profit-green)' : 'var(--loss-red)'}
                    fillOpacity={0.78}
                    stroke="#fff"
                    strokeWidth={hoveredTrade === t ? 1.5 : 0.6}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredTrade(t)}
                    onMouseLeave={() => setHoveredTrade(null)}
                  />
                );
              })}
              <text x={scatter.W / 2} y={scatter.H - 1} textAnchor="middle" className="chart-axis-label">
                Max Adverse Excursion (MAE %)
              </text>
            </svg>
          </div>
        )}
      </div>

      {/* Right: Top-5 Worst Drawdown Episodes */}
      <div className="d3-subchart-card">
        <div className="d3-subchart-header">
          <div>
            <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <TrendingDown size={14} color="var(--loss-red)" />
              Top-5 Deepest Drawdown Episodes
            </strong>
            <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>
              Peak-to-trough depth, recovery duration (bars), and active status
            </span>
          </div>
        </div>

        {drawdownEpisodes.length === 0 ? (
          <EmptyState
            compact
            badge="NO DRAWDOWNS"
            title="Zero Underwater Drawdown Episodes"
            description="Equity maintained monotonically flat or rising peaks throughout the sample."
          />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  <th style={{ padding: '7px 8px' }}>#</th>
                  <th style={{ padding: '7px 8px' }}>Peak</th>
                  <th style={{ padding: '7px 8px' }}>Trough</th>
                  <th style={{ padding: '7px 8px' }}>Recovered</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Depth</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>Bars</th>
                </tr>
              </thead>
              <tbody>
                {drawdownEpisodes.map((ep, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td className="mono" style={{ padding: '8px', color: 'var(--text-muted)' }}>#{idx + 1}</td>
                    <td className="mono" style={{ padding: '8px' }}>{ep.peak_date}</td>
                    <td className="mono" style={{ padding: '8px' }}>{ep.trough_date}</td>
                    <td className="mono" style={{ padding: '8px' }}>
                      {ep.recovered ? (
                        <span style={{ color: 'var(--profit-green)' }}>{ep.recovery_date}</span>
                      ) : (
                        <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>OPEN</span>
                      )}
                    </td>
                    <td className="mono" style={{ padding: '8px', textAlign: 'right', color: 'var(--loss-red)', fontWeight: 700 }}>
                      -{ep.depth_pct}%
                    </td>
                    <td className="mono" style={{ padding: '8px', textAlign: 'right' }}>{ep.duration_days}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
