import { useEffect, useMemo, useState } from 'react';
import { fetchAllOrders, type OrderItem } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './DashboardSixPatterns.css';

interface TrajectoryPoint {
  date: string;
  equity: number;
  mutual_fund: number;
  total: number;
  invested: number;
}

interface DashboardSixPatternsProps {
  trajectoryHistory: TrajectoryPoint[];
  holdings: any[];
  summaryTotalValue: number;
  summaryInvestedValue: number;
  eqVal: number;
  mfVal: number;
  totalAvailableCash: number;
  totalUsedMargin: number;
  accountId?: string;
}

const SLICE_COLORS = ['#93a1d1', '#5eead4', '#78b8c8', '#c9a263', '#a59ed1'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const MARKET_HOURS = [9, 10, 11, 12, 13, 14, 15];

function shortInr(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(0)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function DashboardSixPatterns({
  trajectoryHistory,
  holdings,
  summaryTotalValue,
  summaryInvestedValue,
  eqVal,
  mfVal,
  totalAvailableCash,
  totalUsedMargin,
  accountId,
}: DashboardSixPatternsProps) {
  const [orders, setOrders] = useState<OrderItem[]>([]);

  // Interactive hover state per pattern
  const [sparkHover, setSparkHover] = useState<{ kpiIdx: number; ptIdx: number } | null>(null);
  const [lineHoverIdx, setLineHoverIdx] = useState<number | null>(null);
  const [barHoverIdx, setBarHoverIdx] = useState<number | null>(null);
  const [donutHoverIdx, setDonutHoverIdx] = useState<number | null>(null);
  const [areaHoverIdx, setAreaHoverIdx] = useState<number | null>(null);
  const [heatHover, setHeatHover] = useState<{ dayIdx: number; hrIdx: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchAllOrders(accountId)
      .then((res) => {
        if (!cancelled && Array.isArray(res)) setOrders(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const series = useMemo(() => {
    return trajectoryHistory
      .filter((p) => Number.isFinite(Number(p.total)))
      .map((p) => ({
        date: String(p.date || ''),
        equity: Number(p.equity) || 0,
        mf: Number(p.mutual_fund) || 0,
        total: Number(p.total) || 0,
        invested: Number(p.invested) || 0,
        gain: (Number(p.total) || 0) - (Number(p.invested) || 0),
      }));
  }, [trajectoryHistory]);

  // ── Pattern 1: KPI Cards with Sparklines (Number first, trend second) ──
  const kpiCards = useMemo(() => {
    const totalGain = summaryTotalValue - summaryInvestedValue;
    const totalRetPct = summaryInvestedValue > 0 ? (totalGain / summaryInvestedValue) * 100 : 0;
    const eqShare = summaryTotalValue > 0 ? (eqVal / summaryTotalValue) * 100 : 0;
    const mfShare = summaryTotalValue > 0 ? (mfVal / summaryTotalValue) * 100 : 0;
    const cashShare = summaryTotalValue + totalAvailableCash > 0
      ? (totalAvailableCash / (summaryTotalValue + totalAvailableCash)) * 100
      : 0;

    return [
      {
        label: 'Net Asset Value',
        value: formatCurrency(summaryTotalValue),
        delta: `${totalRetPct >= 0 ? '+' : ''}${totalRetPct.toFixed(1)}% vs cost`,
        isPos: totalRetPct >= 0,
        points: series.map((s) => ({ xLabel: s.date, val: s.total })),
        color: '#93a1d1',
      },
      {
        label: 'Unrealized + Realized Gain',
        value: `${totalGain >= 0 ? '+' : ''}${formatCurrency(totalGain)}`,
        delta: `${totalGain >= 0 ? 'Net Profit' : 'Net Drawdown'}`,
        isPos: totalGain >= 0,
        points: series.map((s) => ({ xLabel: s.date, val: s.gain })),
        color: totalGain >= 0 ? '#5eead4' : '#fb7185',
      },
      {
        label: 'Equity Portfolio',
        value: formatCurrency(eqVal),
        delta: `${eqShare.toFixed(1)}% of assets`,
        isPos: true,
        points: series.map((s) => ({ xLabel: s.date, val: s.equity })),
        color: '#78b8c8',
      },
      {
        label: 'Mutual Funds + Cash',
        value: formatCurrency(mfVal + totalAvailableCash),
        delta: `MF ${mfShare.toFixed(0)}% · Cash ${cashShare.toFixed(0)}%`,
        isPos: true,
        points: series.map((s) => ({ xLabel: s.date, val: s.mf + totalAvailableCash })),
        color: '#c9a263',
      },
    ];
  }, [series, summaryTotalValue, summaryInvestedValue, eqVal, mfVal, totalAvailableCash]);

  // ── Pattern 3: Grouped Bar Chart (Top 5 Sectors: Invested vs Current Value) ──
  const groupedBars = useMemo(() => {
    const map = new Map<string, { name: string; invested: number; current: number }>();
    for (const h of holdings) {
      const key = String(h.sector || h.symbol || 'Other').trim();
      const cur = Number(h.current_value ?? (Number(h.qty || h.quantity || 0) * Number(h.currentPrice || h.current_price || 0))) || 0;
      const inv = Number(h.invested_value ?? (Number(h.qty || h.quantity || 0) * Number(h.avgPrice || h.avg_price || 0))) || 0;
      if (cur <= 0 && inv <= 0) continue;
      const prev = map.get(key) || { name: key, invested: 0, current: 0 };
      prev.invested += inv;
      prev.current += cur;
      map.set(key, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => b.current - a.current)
      .slice(0, 5);
  }, [holdings]);

  // ── Pattern 4: Donut Chart (Parts of a Whole — 5 Slices Max) ──
  const donutSlices = useMemo(() => {
    const raw = [
      { label: 'Direct Equity', value: Math.max(0, eqVal) },
      { label: 'Mutual Funds', value: Math.max(0, mfVal) },
      { label: 'Available Cash', value: Math.max(0, totalAvailableCash) },
      { label: 'Used Margin', value: Math.max(0, totalUsedMargin) },
    ].filter((s) => s.value > 0);
    const total = raw.reduce((acc, s) => acc + s.value, 0) || 1;
    return raw.slice(0, 5).map((s, idx) => ({
      ...s,
      pct: (s.value / total) * 100,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
    }));
  }, [eqVal, mfVal, totalAvailableCash, totalUsedMargin]);

  // ── Pattern 6: Heatmap (Order & Execution Activity by Day & Hour) ──
  const heatmapGrid = useMemo(() => {
    const counts = Array.from({ length: WEEKDAYS.length }, () =>
      Array.from({ length: MARKET_HOURS.length }, () => ({ count: 0, value: 0 }))
    );
    for (const o of orders) {
      const ts = o.timestamp;
      if (!ts) continue;
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) continue;
      const jsDay = d.getDay(); // 0 Sun .. 6 Sat
      if (jsDay < 1 || jsDay > 5) continue;
      const dayIdx = jsDay - 1;
      const hr = d.getHours();
      const hrIdx = MARKET_HOURS.indexOf(hr);
      if (hrIdx === -1) continue;
      const val = Number(o.qty || 0) * Number(o.average_price || o.price || 0);
      counts[dayIdx][hrIdx].count += 1;
      counts[dayIdx][hrIdx].value += val;
    }
    let maxCount = 0;
    for (const row of counts) {
      for (const cell of row) {
        if (cell.count > maxCount) maxCount = cell.count;
      }
    }
    return { counts, maxCount };
  }, [orders]);

  return (
    <section className="six-patterns-section" data-testid="dashboard-six-patterns">
      <div className="six-patterns-head">
        <h2 className="six-patterns-title">Portfolio Visual Intelligence (6 Live Patterns)</h2>
        <span className="six-patterns-sub mono">
          Hover any point, bar, slice, area, or cell for exact live telemetry
        </span>
      </div>

      {/* ── 1. KPI Cards with Sparklines ── */}
      <div className="six-kpi-grid">
        {kpiCards.map((card, kpiIdx) => {
          const pts = card.points;
          const vals = pts.map((p) => p.val);
          const minV = vals.length ? Math.min(...vals) : 0;
          const maxV = vals.length ? Math.max(...vals) : 1;
          const span = maxV - minV || 1;
          const W = 96;
          const H = 28;
          const coords = pts.map((p, i) => ({
            x: pts.length > 1 ? (i / (pts.length - 1)) * (W - 4) + 2 : W / 2,
            y: H - 3 - ((p.val - minV) / span) * (H - 6),
            ...p,
          }));
          const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
          const activePt = sparkHover?.kpiIdx === kpiIdx ? coords[sparkHover.ptIdx] : null;

          return (
            <div key={card.label} className="six-kpi-card">
              <span className="six-kpi-label">{card.label}</span>
              <div className="six-kpi-number mono">{card.value}</div>
              <div className="six-kpi-trend-row">
                <span className={`six-kpi-delta ${card.isPos ? 'pos' : 'neg'}`}>
                  {activePt ? `${activePt.xLabel}: ${shortInr(activePt.val)}` : card.delta}
                </span>
                {coords.length > 1 && (
                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="six-spark-svg"
                    onMouseLeave={() => setSparkHover(null)}
                  >
                    <polyline
                      fill="none"
                      stroke={card.color}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={poly}
                    />
                    {coords.map((c, ptIdx) => (
                      <g key={ptIdx}>
                        <rect
                          x={c.x - 4}
                          y={0}
                          width={8}
                          height={H}
                          fill="transparent"
                          onMouseEnter={() => setSparkHover({ kpiIdx, ptIdx })}
                        />
                        {sparkHover?.kpiIdx === kpiIdx && sparkHover.ptIdx === ptIdx && (
                          <circle cx={c.x} cy={c.y} r="3" fill={card.color} />
                        )}
                      </g>
                    ))}
                  </svg>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── 2–6. Five Interactive Chart Cards ── */}
      <div className="six-charts-grid">
        {/* 2. Line Chart: Trends Over Time */}
        <div className="six-chart-card">
          <div className="six-card-head">
            <div>
              <div className="six-card-eyebrow mono">2 · LINE CHART</div>
              <h3 className="six-card-title">Portfolio Value vs Invested Trend</h3>
            </div>
          </div>

          {series.length < 2 ? (
            <div className="six-empty">Waiting for multi-point trajectory history…</div>
          ) : (() => {
            const W = 480;
            const H = 190;
            const PL = 52;
            const PR = 64;
            const PT = 16;
            const PB = 26;
            const PW = W - PL - PR;
            const PH = H - PT - PB;
            const allV = series.flatMap((s) => [s.total, s.invested]);
            const minV = Math.min(...allV) * 0.96;
            const maxV = Math.max(...allV) * 1.03;
            const span = maxV - minV || 1;
            const toX = (i: number) => PL + (i / (series.length - 1)) * PW;
            const toY = (v: number) => PT + PH - ((v - minV) / span) * PH;
            const totalPoly = series.map((s, i) => `${toX(i).toFixed(1)},${toY(s.total).toFixed(1)}`).join(' ');
            const invPoly = series.map((s, i) => `${toX(i).toFixed(1)},${toY(s.invested).toFixed(1)}`).join(' ');
            const yTicks = [minV, minV + span * 0.5, maxV];
            const last = series[series.length - 1];
            const endX = toX(series.length - 1);
            const yTot = toY(last.total);
            const yInv = toY(last.invested);
            const closeY = Math.abs(yTot - yInv) < 14;
            const hovered = lineHoverIdx !== null ? series[lineHoverIdx] : null;

            return (
              <>
                {hovered && (
                  <div className="six-tooltip mono">
                    <div><strong>{hovered.date}</strong></div>
                    <div style={{ color: '#5eead4' }}>NAV: {formatCurrency(hovered.total)}</div>
                    <div className="six-tooltip-muted">Invested: {formatCurrency(hovered.invested)}</div>
                  </div>
                )}
                <svg viewBox={`0 0 ${W} ${H}`} className="six-svg" onMouseLeave={() => setLineHoverIdx(null)}>
                  {yTicks.map((tv, idx) => (
                    <g key={idx}>
                      <line x1={PL} y1={toY(tv)} x2={PL + PW} y2={toY(tv)} stroke="var(--chart-grid-h, rgba(255,255,255,0.07))" />
                      <text x={PL - 8} y={toY(tv) + 3.5} textAnchor="end" fontSize="9.5" fill="var(--text-muted)" className="mono">
                        {shortInr(tv)}
                      </text>
                    </g>
                  ))}
                  <polyline fill="none" stroke="#93a1d1" strokeWidth="1.8" strokeDasharray="4 3" points={invPoly} />
                  <polyline fill="none" stroke="#5eead4" strokeWidth="2.4" points={totalPoly} />
                  {/* Direct end-of-line labels */}
                  <text x={endX + 6} y={closeY ? yTot - 6 : yTot + 3.5} fontSize="10" fontWeight="700" fill="#5eead4" className="mono">
                    NAV
                  </text>
                  <text x={endX + 6} y={closeY ? yInv + 10 : yInv + 3.5} fontSize="10" fontWeight="700" fill="#93a1d1" className="mono">
                    Cost
                  </text>
                  {lineHoverIdx !== null && (
                    <g pointerEvents="none">
                      <line x1={toX(lineHoverIdx)} y1={PT} x2={toX(lineHoverIdx)} y2={PT + PH} stroke="var(--border-strong)" strokeDasharray="3 3" />
                      <circle cx={toX(lineHoverIdx)} cy={toY(series[lineHoverIdx].total)} r="4" fill="#5eead4" />
                      <circle cx={toX(lineHoverIdx)} cy={toY(series[lineHoverIdx].invested)} r="3.5" fill="#93a1d1" />
                    </g>
                  )}
                  {series.map((s, i) => (
                    <g key={s.date + i}>
                      <rect
                        x={toX(i) - PW / series.length / 2}
                        y={PT}
                        width={PW / series.length}
                        height={PH}
                        fill="transparent"
                        onMouseEnter={() => setLineHoverIdx(i)}
                      />
                      {(i === 0 || i === Math.floor(series.length / 2) || i === series.length - 1) && (
                        <text x={toX(i)} y={H - 6} textAnchor="middle" fontSize="9.5" fill="var(--text-muted)" className="mono">
                          {s.date.slice(5)}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </>
            );
          })()}
        </div>

        {/* 3. Grouped Bar Chart: Compare Categories (Top 5 Sectors) */}
        <div className="six-chart-card">
          <div className="six-card-head">
            <div>
              <div className="six-card-eyebrow mono">3 · GROUPED BARS</div>
              <h3 className="six-card-title">Category Cost vs Current Value</h3>
            </div>
          </div>

          {groupedBars.length === 0 ? (
            <div className="six-empty">No equity holdings available for category comparison.</div>
          ) : (() => {
            const W = 480;
            const H = 190;
            const PL = 52;
            const PR = 14;
            const PT = 18;
            const PB = 30;
            const PW = W - PL - PR;
            const PH = H - PT - PB;
            const maxV = Math.max(...groupedBars.flatMap((g) => [g.invested, g.current]), 1) * 1.1;
            const toY = (v: number) => PT + PH - (v / maxV) * PH;
            const groupW = PW / groupedBars.length;
            const barW = Math.min(20, groupW * 0.28);
            const hovered = barHoverIdx !== null ? groupedBars[barHoverIdx] : null;

            return (
              <>
                {hovered && (
                  <div className="six-tooltip mono">
                    <div><strong>{hovered.name}</strong></div>
                    <div className="six-tooltip-muted">Invested: {formatCurrency(hovered.invested)}</div>
                    <div style={{ color: '#5eead4' }}>Current: {formatCurrency(hovered.current)}</div>
                    <div style={{ color: hovered.current >= hovered.invested ? '#5eead4' : '#fb7185' }}>
                      P&amp;L: {hovered.current >= hovered.invested ? '+' : ''}{formatCurrency(hovered.current - hovered.invested)}
                    </div>
                  </div>
                )}
                <svg viewBox={`0 0 ${W} ${H}`} className="six-svg" onMouseLeave={() => setBarHoverIdx(null)}>
                  {[0, 0.5, 1].map((frac, idx) => {
                    const v = maxV * frac;
                    return (
                      <g key={idx}>
                        <line x1={PL} y1={toY(v)} x2={PL + PW} y2={toY(v)} stroke="var(--chart-grid-h, rgba(255,255,255,0.07))" />
                        <text x={PL - 8} y={toY(v) + 3.5} textAnchor="end" fontSize="9.5" fill="var(--text-muted)" className="mono">
                          {shortInr(v)}
                        </text>
                      </g>
                    );
                  })}
                  {groupedBars.map((g, idx) => {
                    const cx = PL + groupW * idx + groupW / 2;
                    const yInv = toY(g.invested);
                    const yCur = toY(g.current);
                    const dim = barHoverIdx !== null && barHoverIdx !== idx;
                    return (
                      <g
                        key={g.name}
                        opacity={dim ? 0.35 : 1}
                        style={{ cursor: 'pointer', transition: 'opacity 0.14s ease' }}
                        onMouseEnter={() => setBarHoverIdx(idx)}
                      >
                        <rect x={cx - barW - 2} y={yInv} width={barW} height={Math.max(2, PT + PH - yInv)} rx="3" fill="#93a1d1" />
                        <rect
                          x={cx + 2}
                          y={yCur}
                          width={barW}
                          height={Math.max(2, PT + PH - yCur)}
                          rx="3"
                          fill={g.current >= g.invested ? '#5eead4' : '#fb7185'}
                        />
                        <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)" className="mono">
                          {g.name.length > 10 ? `${g.name.slice(0, 9)}…` : g.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </>
            );
          })()}
        </div>

        {/* 4. Donut Chart: Parts of a Whole (5 Slices Max) */}
        <div className="six-chart-card">
          <div className="six-card-head">
            <div>
              <div className="six-card-eyebrow mono">4 · DONUT (MAX 5 SLICES)</div>
              <h3 className="six-card-title">Capital Composition</h3>
            </div>
          </div>

          {donutSlices.length === 0 ? (
            <div className="six-empty">No capital balances loaded.</div>
          ) : (() => {
            const R = 58;
            const C = 2 * Math.PI * R;
            let offset = 0;
            const total = donutSlices.reduce((acc, s) => acc + s.value, 0);
            const active = donutHoverIdx !== null ? donutSlices[donutHoverIdx] : null;

            return (
              <div className="six-donut-wrap">
                {active && (
                  <div className="six-tooltip mono">
                    <div><strong>{active.label}</strong></div>
                    <div style={{ color: active.color }}>{formatCurrency(active.value)} ({active.pct.toFixed(1)}%)</div>
                  </div>
                )}
                <svg width="156" height="156" viewBox="0 0 156 156" onMouseLeave={() => setDonutHoverIdx(null)}>
                  <g transform="rotate(-90 78 78)">
                    {donutSlices.map((s, idx) => {
                      const len = (s.pct / 100) * C;
                      const dashArray = `${Math.max(0, len - 2)} ${C}`;
                      const dashOffset = -offset;
                      offset += len;
                      const isSel = donutHoverIdx === idx;
                      return (
                        <circle
                          key={s.label}
                          cx="78"
                          cy="78"
                          r={R}
                          fill="none"
                          stroke={s.color}
                          strokeWidth={isSel ? 19 : 15}
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                          style={{ cursor: 'pointer', transition: 'stroke-width 0.14s ease' }}
                          onMouseEnter={() => setDonutHoverIdx(idx)}
                        />
                      );
                    })}
                  </g>
                  <text x="78" y="74" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--text-primary)" className="mono">
                    {active ? `${active.pct.toFixed(1)}%` : shortInr(total)}
                  </text>
                  <text x="78" y="90" textAnchor="middle" fontSize="9.5" fill="var(--text-muted)" className="mono">
                    {active ? active.label.split(' ')[0] : 'Total Capital'}
                  </text>
                </svg>

                <div className="six-donut-legend">
                  {donutSlices.map((s, idx) => (
                    <div
                      key={s.label}
                      className={`six-donut-item ${donutHoverIdx === idx ? 'active' : ''}`}
                      onMouseEnter={() => setDonutHoverIdx(idx)}
                      onMouseLeave={() => setDonutHoverIdx(null)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <span className="six-dot" style={{ background: s.color }} />
                        <span>{s.label}</span>
                      </span>
                      <span className="mono" style={{ fontWeight: 700 }}>{s.pct.toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* 5. Stacked Area Chart: How Each Part Adds Up */}
        <div className="six-chart-card">
          <div className="six-card-head">
            <div>
              <div className="six-card-eyebrow mono">5 · STACKED AREA</div>
              <h3 className="six-card-title">Equity + Mutual Fund Cumulative Stack</h3>
            </div>
          </div>

          {series.length < 2 ? (
            <div className="six-empty">Waiting for multi-point asset split history…</div>
          ) : (() => {
            const W = 480;
            const H = 190;
            const PL = 52;
            const PR = 64;
            const PT = 16;
            const PB = 26;
            const PW = W - PL - PR;
            const PH = H - PT - PB;
            const maxV = Math.max(...series.map((s) => s.equity + s.mf), 1) * 1.06;
            const toX = (i: number) => PL + (i / (series.length - 1)) * PW;
            const toY = (v: number) => PT + PH - (v / maxV) * PH;

            const eqTop = series.map((s, i) => `${toX(i).toFixed(1)},${toY(s.equity).toFixed(1)}`);
            const totTop = series.map((s, i) => `${toX(i).toFixed(1)},${toY(s.equity + s.mf).toFixed(1)}`);
            const eqArea = `M ${PL},${PT + PH} L ${eqTop.join(' L ')} L ${toX(series.length - 1).toFixed(1)},${PT + PH} Z`;
            const mfArea = `M ${totTop.join(' L ')} L ${[...eqTop].reverse().join(' L ')} Z`;
            const last = series[series.length - 1];
            const endX = toX(series.length - 1);
            const hovered = areaHoverIdx !== null ? series[areaHoverIdx] : null;

            return (
              <>
                {hovered && (
                  <div className="six-tooltip mono">
                    <div><strong>{hovered.date}</strong></div>
                    <div style={{ color: '#78b8c8' }}>Equity: {formatCurrency(hovered.equity)}</div>
                    <div style={{ color: '#a59ed1' }}>Mutual Funds: {formatCurrency(hovered.mf)}</div>
                    <div style={{ color: '#5eead4' }}>Combined: {formatCurrency(hovered.equity + hovered.mf)}</div>
                  </div>
                )}
                <svg viewBox={`0 0 ${W} ${H}`} className="six-svg" onMouseLeave={() => setAreaHoverIdx(null)}>
                  {[0, 0.5, 1].map((frac, idx) => {
                    const v = maxV * frac;
                    return (
                      <g key={idx}>
                        <line x1={PL} y1={toY(v)} x2={PL + PW} y2={toY(v)} stroke="var(--chart-grid-h, rgba(255,255,255,0.07))" />
                        <text x={PL - 8} y={toY(v) + 3.5} textAnchor="end" fontSize="9.5" fill="var(--text-muted)" className="mono">
                          {shortInr(v)}
                        </text>
                      </g>
                    );
                  })}
                  <path d={eqArea} fill="rgba(120, 184, 200, 0.28)" stroke="#78b8c8" strokeWidth="1.8" />
                  <path d={mfArea} fill="rgba(165, 158, 209, 0.28)" stroke="#a59ed1" strokeWidth="1.8" />
                  {/* Direct end-of-area labels */}
                  <text x={endX + 6} y={toY(last.equity + last.mf * 0.5) + 3} fontSize="10" fontWeight="700" fill="#a59ed1" className="mono">
                    MF
                  </text>
                  <text x={endX + 6} y={toY(last.equity * 0.5) + 3} fontSize="10" fontWeight="700" fill="#78b8c8" className="mono">
                    Equity
                  </text>
                  {areaHoverIdx !== null && (
                    <line
                      x1={toX(areaHoverIdx)}
                      y1={PT}
                      x2={toX(areaHoverIdx)}
                      y2={PT + PH}
                      stroke="var(--border-strong)"
                      strokeDasharray="3 3"
                      pointerEvents="none"
                    />
                  )}
                  {series.map((s, i) => (
                    <rect
                      key={s.date + i}
                      x={toX(i) - PW / series.length / 2}
                      y={PT}
                      width={PW / series.length}
                      height={PH}
                      fill="transparent"
                      onMouseEnter={() => setAreaHoverIdx(i)}
                    />
                  ))}
                </svg>
              </>
            );
          })()}
        </div>

        {/* 6. Heatmap: Activity by Day & Hour */}
        <div className="six-chart-card">
          <div className="six-card-head">
            <div>
              <div className="six-card-eyebrow mono">6 · DAY × HOUR HEATMAP</div>
              <h3 className="six-card-title">Order Execution Activity (IST)</h3>
            </div>
          </div>

          {(() => {
            const W = 480;
            const H = 190;
            const PL = 42;
            const PT = 22;
            const PB = 16;
            const cellW = (W - PL - 14) / MARKET_HOURS.length;
            const cellH = (H - PT - PB) / WEEKDAYS.length;
            const hoveredCell = heatHover ? heatmapGrid.counts[heatHover.dayIdx][heatHover.hrIdx] : null;

            return (
              <>
                {heatHover && hoveredCell && (
                  <div className="six-tooltip mono">
                    <div>
                      <strong>{WEEKDAYS[heatHover.dayIdx]} · {MARKET_HOURS[heatHover.hrIdx]}:00–{MARKET_HOURS[heatHover.hrIdx]}:59</strong>
                    </div>
                    <div style={{ color: '#5eead4' }}>{hoveredCell.count} order{hoveredCell.count === 1 ? '' : 's'}</div>
                    {hoveredCell.value > 0 && <div className="six-tooltip-muted">Turnover: {formatCurrency(hoveredCell.value)}</div>}
                  </div>
                )}
                <svg viewBox={`0 0 ${W} ${H}`} className="six-svg" onMouseLeave={() => setHeatHover(null)}>
                  {MARKET_HOURS.map((hr, hrIdx) => (
                    <text
                      key={hr}
                      x={PL + hrIdx * cellW + cellW / 2}
                      y={13}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="var(--text-muted)"
                      className="mono"
                    >
                      {`${hr}:00`}
                    </text>
                  ))}
                  {WEEKDAYS.map((day, dayIdx) => (
                    <g key={day}>
                      <text
                        x={PL - 8}
                        y={PT + dayIdx * cellH + cellH / 2 + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--text-secondary)"
                        className="mono"
                      >
                        {day}
                      </text>
                      {MARKET_HOURS.map((hr, hrIdx) => {
                        const cell = heatmapGrid.counts[dayIdx][hrIdx];
                        const intensity = heatmapGrid.maxCount > 0 ? cell.count / heatmapGrid.maxCount : 0;
                        const fill = cell.count === 0
                          ? 'var(--bg-surface)'
                          : `rgba(94, 234, 212, ${(0.22 + intensity * 0.68).toFixed(2)})`;
                        const isSel = heatHover?.dayIdx === dayIdx && heatHover.hrIdx === hrIdx;
                        return (
                          <g
                            key={`${day}-${hr}`}
                            style={{ cursor: 'pointer' }}
                            onMouseEnter={() => setHeatHover({ dayIdx, hrIdx })}
                          >
                            <rect
                              x={PL + hrIdx * cellW + 2}
                              y={PT + dayIdx * cellH + 2}
                              width={cellW - 4}
                              height={cellH - 4}
                              rx="4"
                              fill={fill}
                              stroke={isSel ? '#5eead4' : 'var(--border-subtle)'}
                              strokeWidth={isSel ? 1.5 : 1}
                            />
                            {cell.count > 0 && (
                              <text
                                x={PL + hrIdx * cellW + cellW / 2}
                                y={PT + dayIdx * cellH + cellH / 2 + 3.5}
                                textAnchor="middle"
                                fontSize="9.5"
                                fontWeight="700"
                                fill="var(--text-primary)"
                                className="mono"
                                pointerEvents="none"
                              >
                                {cell.count}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </svg>
              </>
            );
          })()}
        </div>
      </div>
    </section>
  );
}
