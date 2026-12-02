import { useState, useEffect, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import { 
  Calculator, Award, ShieldCheck, RefreshCw, TrendingUp
} from 'lucide-react';
import { 
  calculateBrokerCharges, BrokerChargesComparisonResponse, BrokerCostDetail 
} from '../../utils/api';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatters';
import './BrokerChargesComparison.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

type SegmentType = 'delivery' | 'intraday' | 'futures' | 'options';
type BrokerId = 'zerodha' | 'groww' | 'angelone' | 'upstox' | 'dhan';

interface BrokerSchedule {
  id: BrokerId;
  name: string;
  color: string;
  delivery_brokerage: number;
  delivery_pct: number;
  intraday_brokerage: number;
  intraday_pct: number;
  futures_brokerage: number;
  futures_pct: number;
  options_brokerage: number;
  dp_charges: number;
}

// Exact April 2026 Dalal Street statutory rates (matches backend/orchestrator/statutory_costs.py)
const STT_DELIVERY_BUY = 0.001;
const STT_DELIVERY_SELL = 0.001;
const STT_INTRADAY_SELL = 0.00025;
const STT_FUTURES_SELL = 0.0002;
const STT_OPTIONS_SELL = 0.001;

const STAMP_DELIVERY = 0.00015;
const STAMP_INTRADAY = 0.00003;
const STAMP_FUTURES = 0.00002;
const STAMP_OPTIONS = 0.00003;

const EXCHANGE_CASH = 0.0000297;
const EXCHANGE_FUTURES = 0.0000173;
const EXCHANGE_OPTIONS = 0.0003503;

const SEBI_TURNOVER_FEE = 0.000001;
const GST_RATE = 0.18;

const BROKER_SCHEDULES: BrokerSchedule[] = [
  {
    id: 'zerodha',
    name: 'Zerodha',
    color: 'var(--accent-cyan, #06b6d4)',
    delivery_brokerage: 0.0,
    delivery_pct: 0.0,
    intraday_brokerage: 20.0,
    intraday_pct: 0.0003,
    futures_brokerage: 20.0,
    futures_pct: 0.0003,
    options_brokerage: 20.0,
    dp_charges: 13.5,
  },
  {
    id: 'groww',
    name: 'Groww',
    color: 'var(--profit-green, #10b981)',
    delivery_brokerage: 20.0,
    delivery_pct: 0.0005,
    intraday_brokerage: 20.0,
    intraday_pct: 0.0005,
    futures_brokerage: 20.0,
    futures_pct: 0.0,
    options_brokerage: 20.0,
    dp_charges: 13.5,
  },
  {
    id: 'angelone',
    name: 'Angel One',
    color: 'var(--accent-amber, #f59e0b)',
    delivery_brokerage: 0.0,
    delivery_pct: 0.0,
    intraday_brokerage: 20.0,
    intraday_pct: 0.0025,
    futures_brokerage: 20.0,
    futures_pct: 0.0,
    options_brokerage: 20.0,
    dp_charges: 20.0,
  },
  {
    id: 'upstox',
    name: 'Upstox',
    color: 'var(--accent-purple, #a855f7)',
    delivery_brokerage: 20.0,
    delivery_pct: 0.025,
    intraday_brokerage: 20.0,
    intraday_pct: 0.0005,
    futures_brokerage: 20.0,
    futures_pct: 0.0,
    options_brokerage: 20.0,
    dp_charges: 18.5,
  },
  {
    id: 'dhan',
    name: 'Dhan',
    color: 'var(--loss-red, #f43f5e)',
    delivery_brokerage: 0.0,
    delivery_pct: 0.0,
    intraday_brokerage: 20.0,
    intraday_pct: 0.0003,
    futures_brokerage: 20.0,
    futures_pct: 0.0,
    options_brokerage: 20.0,
    dp_charges: 12.5,
  },
];

const round2 = (v: number): number => Math.round(v * 100) / 100;

function computeRoundtripTotalCharges(
  segment: SegmentType,
  buyTurnoverRaw: number,
  sellTurnoverRaw: number,
  broker: BrokerSchedule
): number {
  const buyTurnover = round2(buyTurnoverRaw);
  const sellTurnover = round2(sellTurnoverRaw);
  const totalTurnover = round2(buyTurnover + sellTurnover);

  let buyBrok = 0;
  let sellBrok = 0;
  if (segment === 'delivery') {
    if (broker.delivery_pct > 0) {
      buyBrok = Math.min(broker.delivery_brokerage, round2(buyTurnover * broker.delivery_pct));
      sellBrok = Math.min(broker.delivery_brokerage, round2(sellTurnover * broker.delivery_pct));
    } else {
      buyBrok = broker.delivery_brokerage;
      sellBrok = broker.delivery_brokerage;
    }
  } else if (segment === 'intraday') {
    buyBrok = Math.min(broker.intraday_brokerage, round2(buyTurnover * broker.intraday_pct));
    sellBrok = Math.min(broker.intraday_brokerage, round2(sellTurnover * broker.intraday_pct));
  } else if (segment === 'futures') {
    if (broker.futures_pct > 0) {
      buyBrok = Math.min(broker.futures_brokerage, round2(buyTurnover * broker.futures_pct));
      sellBrok = Math.min(broker.futures_brokerage, round2(sellTurnover * broker.futures_pct));
    } else {
      buyBrok = broker.futures_brokerage;
      sellBrok = broker.futures_brokerage;
    }
  } else {
    buyBrok = broker.options_brokerage;
    sellBrok = broker.options_brokerage;
  }
  const brokerage = round2(buyBrok + sellBrok);

  let stt = 0;
  if (segment === 'delivery') {
    stt = Math.round(buyTurnover * STT_DELIVERY_BUY) + Math.round(sellTurnover * STT_DELIVERY_SELL);
  } else if (segment === 'intraday') {
    stt = Math.round(sellTurnover * STT_INTRADAY_SELL);
  } else if (segment === 'futures') {
    stt = Math.round(sellTurnover * STT_FUTURES_SELL);
  } else {
    stt = Math.round(sellTurnover * STT_OPTIONS_SELL);
  }

  let exchangeCharges = 0;
  if (segment === 'delivery' || segment === 'intraday') {
    exchangeCharges = round2(totalTurnover * EXCHANGE_CASH);
  } else if (segment === 'futures') {
    exchangeCharges = round2(totalTurnover * EXCHANGE_FUTURES);
  } else {
    exchangeCharges = round2(totalTurnover * EXCHANGE_OPTIONS);
  }

  let stampDuty = 0;
  if (segment === 'delivery') {
    stampDuty = round2(buyTurnover * STAMP_DELIVERY);
  } else if (segment === 'intraday') {
    stampDuty = round2(buyTurnover * STAMP_INTRADAY);
  } else if (segment === 'futures') {
    stampDuty = round2(buyTurnover * STAMP_FUTURES);
  } else {
    stampDuty = round2(buyTurnover * STAMP_OPTIONS);
  }

  const sebiCharges = round2(totalTurnover * SEBI_TURNOVER_FEE);

  let totalDp = 0;
  if (segment === 'delivery' && sellTurnover > 0) {
    const dpGst = round2(broker.dp_charges * GST_RATE);
    totalDp = round2(broker.dp_charges + dpGst);
  }

  const gst = round2((brokerage + exchangeCharges + sebiCharges) * GST_RATE);
  return round2(brokerage + stt + exchangeCharges + stampDuty + sebiCharges + gst + totalDp);
}

const SENSITIVITY_TURNOVERS = [
  10_000, 25_000, 50_000, 75_000, 100_000, 150_000, 200_000, 300_000, 400_000,
  500_000, 750_000, 1_000_000, 1_500_000, 2_000_000, 2_500_000, 3_000_000,
  3_500_000, 4_000_000, 4_500_000, 5_000_000,
];

const CURVE_WIDTH = 820;
const CURVE_HEIGHT = 290;
const CURVE_MARGIN = { top: 20, right: 24, bottom: 38, left: 68 };

interface SensitivityPoint {
  turnover: number;
  chargesByBroker: Record<BrokerId, number>;
}

interface BrokerChargesComparisonProps {
  initialSegment?: 'delivery' | 'intraday' | 'futures' | 'options';
  initialBuyPrice?: number;
  initialSellPrice?: number;
  initialQty?: number;
}

export function BrokerChargesComparison({
  initialSegment = 'delivery',
  initialBuyPrice = 1000.0,
  initialSellPrice = 1050.0,
  initialQty = 100,
}: BrokerChargesComparisonProps) {
  const [segment, setSegment] = useState<'delivery' | 'intraday' | 'futures' | 'options'>(initialSegment);
  const [buyPrice, setBuyPrice] = useState<number>(initialBuyPrice);
  const [sellPrice, setSellPrice] = useState<number>(initialSellPrice);
  const [qty, setQty] = useState<number>(initialQty);

  const [data, setData] = useState<BrokerChargesComparisonResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [hiddenBrokers, setHiddenBrokers] = useState<Partial<Record<BrokerId, boolean>>>({});
  const svgRef = useRef<SVGSVGElement | null>(null);

  const toggleBrokerVisibility = (brokerId: BrokerId) => {
    setHiddenBrokers((prev) => {
      const next = { ...prev, [brokerId]: !prev[brokerId] };
      const visibleCount = BROKER_SCHEDULES.filter((b) => !next[b.id]).length;
      return visibleCount > 0 ? next : prev;
    });
  };

  const updateCalculations = async () => {
    if (buyPrice <= 0 || sellPrice <= 0 || qty <= 0) return;
    setLoading(true);
    try {
      const res = await calculateBrokerCharges({
        segment,
        buy_price: buyPrice,
        sell_price: sellPrice,
        qty: qty,
      });
      setData(res);
    } catch (err) {
      console.error('Failed to calculate broker charges:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    updateCalculations();
  }, [segment, buyPrice, sellPrice, qty]);

  const brokersList: BrokerCostDetail[] = data && data.brokers ? Object.values(data.brokers) : [];

  const sensitivityChart = useMemo(() => {
    const innerWidth = CURVE_WIDTH - CURVE_MARGIN.left - CURVE_MARGIN.right;
    const innerHeight = CURVE_HEIGHT - CURVE_MARGIN.top - CURVE_MARGIN.bottom;
    const priceRatio = buyPrice > 0 && sellPrice > 0 ? sellPrice / buyPrice : 1;

    const points: SensitivityPoint[] = SENSITIVITY_TURNOVERS.map((turnover) => {
      const sellTurnover = turnover * priceRatio;
      const chargesByBroker = {} as Record<BrokerId, number>;
      for (const broker of BROKER_SCHEDULES) {
        chargesByBroker[broker.id] = computeRoundtripTotalCharges(
          segment,
          turnover,
          sellTurnover,
          broker
        );
      }
      return { turnover, chargesByBroker };
    });

    const visibleBrokers = BROKER_SCHEDULES.filter((b) => !hiddenBrokers[b.id]);
    const maxCharge =
      d3.max(points, (pt) =>
        d3.max(visibleBrokers, (b) => pt.chargesByBroker[b.id]) ?? 0
      ) ?? 100;

    const xScale = d3
      .scaleLinear()
      .domain([10_000, 5_000_000])
      .range([0, innerWidth]);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxCharge * 1.08])
      .nice(5)
      .range([innerHeight, 0]);

    const lineGenerator = d3
      .line<SensitivityPoint>()
      .x((d) => xScale(d.turnover))
      .curve(d3.curveMonotoneX);

    const series = visibleBrokers.map((broker) => {
      const gen = lineGenerator.y((d) => yScale(d.chargesByBroker[broker.id]));
      return {
        broker,
        path: gen(points) || '',
      };
    });

    const xTicks = [10_000, 1_000_000, 2_000_000, 3_000_000, 4_000_000, 5_000_000];
    const yTicks = yScale.ticks(5);
    const currentTurnover = buyPrice > 0 && qty > 0 ? buyPrice * qty : 0;
    const currentInDomain = currentTurnover >= 10_000 && currentTurnover <= 5_000_000;

    return {
      innerWidth,
      innerHeight,
      points,
      visibleBrokers,
      xScale,
      yScale,
      series,
      xTicks,
      yTicks,
      currentTurnover,
      currentInDomain,
    };
  }, [segment, buyPrice, sellPrice, qty, hiddenBrokers]);

  const handleCurveMouseMove = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * CURVE_WIDTH;
    const localX = Math.max(
      0,
      Math.min(sensitivityChart.innerWidth, svgX - CURVE_MARGIN.left)
    );
    const hoveredTurnover = sensitivityChart.xScale.invert(localX);
    const bisect = d3.bisector((d: SensitivityPoint) => d.turnover).center;
    const idx = bisect(sensitivityChart.points, hoveredTurnover);
    setHoveredPointIdx(idx);
  };

  const activePoint =
    hoveredPointIdx !== null ? sensitivityChart.points[hoveredPointIdx] ?? null : null;

  const activeSortedBrokers = useMemo(() => {
    if (!activePoint) return [];
    return [...BROKER_SCHEDULES]
      .map((b) => ({
        ...b,
        charge: activePoint.chargesByBroker[b.id],
      }))
      .sort((a, b) => a.charge - b.charge);
  }, [activePoint]);

  return (
    <div className="broker-charges-container">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="broker-charges-header">
        <div className="broker-charges-title-group">
          <div className="broker-badge-pill">
            <Calculator size={14} />
            <span>DALAL STREET 2026 STATUTORY CHARGES</span>
            {loading && <RefreshCw size={12} className="spin text-cyan" />}
          </div>
          <h2 className="broker-title">5-Broker Fee &amp; Breakeven Comparator</h2>
          <p className="broker-subtitle">
            April 2026 STT Schedules · Zerodha vs Groww vs Angel One vs Upstox vs Dhan · Exact Tick Breakeven
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div className="broker-stt-notice">
            <ShieldCheck size={16} />
            <span>
              {segment === 'futures' && 'Futures STT: 0.02% on Sell Turnover (Budget Schedule)'}
              {segment === 'options' && 'Options STT: 0.1% on Sell Premium Turnover'}
              {segment === 'delivery' && 'Delivery STT: 0.1% on Buy & Sell + DP Charges on Sell'}
              {segment === 'intraday' && 'Intraday STT: 0.025% on Sell Side Only'}
            </span>
          </div>
          <SectionHelpButton guideKey="labCharges" title="2026 Broker Statutory Charges Guide" />
        </div>
      </div>

      {/* ── Input Dock ──────────────────────────────────────────────── */}
      <div className="broker-calculator-dock">
        <div className="broker-segment-pills" role="tablist">
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'delivery' ? 'active' : ''}`}
            onClick={() => setSegment('delivery')}
          >
            Delivery (CNC)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'intraday' ? 'active' : ''}`}
            onClick={() => setSegment('intraday')}
          >
            Intraday (MIS)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'futures' ? 'active' : ''}`}
            onClick={() => setSegment('futures')}
          >
            Futures (F&amp;O)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'options' ? 'active' : ''}`}
            onClick={() => setSegment('options')}
          >
            Options (F&amp;O)
          </button>
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Buy Price (₹)</label>
          <input
            type="number"
            step="0.05"
            min="0.05"
            className="broker-input-field"
            value={buyPrice}
            onChange={(e) => setBuyPrice(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Sell Price (₹)</label>
          <input
            type="number"
            step="0.05"
            min="0.05"
            className="broker-input-field"
            value={sellPrice}
            onChange={(e) => setSellPrice(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Quantity / Shares</label>
          <input
            type="number"
            step="1"
            min="1"
            className="broker-input-field"
            value={qty}
            onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
          />
        </div>
      </div>

      {/* ── Broker Comparison Cards ─────────────────────────────────── */}
      {loading && brokersList.length === 0 ? (
        <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
          Calculating statutory charges and brokerage across connected brokers…
        </div>
      ) : (
      <div className="broker-cards-grid">
        {brokersList.map((b) => {
          const isCheapest = data?.cheapest_broker === b.broker_id;
          return (
            <div key={b.broker_id} className={`broker-card ${isCheapest ? 'is-cheapest' : ''}`}>
              {isCheapest && (
                <div className="broker-best-badge">
                  <Award size={10} style={{ display: 'inline', marginRight: 4 }} />
                  BEST VALUE
                </div>
              )}

              <div className="broker-card-top">
                <span className="broker-name">{b.broker_name}</span>
                <div className="broker-net-pnl">
                  <span className="broker-pnl-label">Net P&amp;L</span>
                  <span className={`broker-pnl-val font-mono ${b.net_pnl >= 0 ? 'text-emerald' : 'text-rose'}`}>
                    {b.net_pnl >= 0 ? `+${formatCurrency(b.net_pnl)}` : formatCurrency(b.net_pnl)}
                  </span>
                </div>
              </div>

              {/* Breakeven points badge */}
              <div className="broker-breakeven-banner font-mono">
                <span className="broker-breakeven-label">Tick Breakeven:</span>
                <span className="broker-breakeven-val">+{b.breakeven_points.toFixed(2)} pts</span>
              </div>

              {/* Itemized Fee Breakdown */}
              <div className="broker-breakdown-table">
                <div className="broker-breakdown-row">
                  <span>Brokerage</span>
                  <span>{formatCurrency(b.brokerage)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>STT (April 2026)</span>
                  <span className="text-cyan">{formatCurrency(b.stt)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>Exchange Charges</span>
                  <span>{formatCurrency(b.exchange_charges)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>Stamp Duty</span>
                  <span>{formatCurrency(b.stamp_duty)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>SEBI Turnover Fee</span>
                  <span>{formatCurrency(b.sebi_charges)}</span>
                </div>
                {b.dp_charges > 0 && (
                  <div className="broker-breakdown-row">
                    <span>DP Charges + GST</span>
                    <span>{formatCurrency(b.dp_charges)}</span>
                  </div>
                )}
                <div className="broker-breakdown-row">
                  <span>GST (18%)</span>
                  <span>{formatCurrency(b.gst)}</span>
                </div>

                <div className="broker-breakdown-divider" />

                <div className="broker-breakdown-row" style={{ fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-main)' }}>Total Charges</span>
                  <span className="text-amber">{formatCurrency(b.total_charges)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* ── Broker Charges Sensitivity Curve (D3.js) ───────────────── */}
      <div className="broker-sensitivity-card">
        <div className="broker-sensitivity-header">
          <div className="broker-sensitivity-title-group">
            <div className="broker-sensitivity-title-row">
              <TrendingUp size={16} className="text-cyan" />
              <h3 className="broker-sensitivity-title">Broker Charges Sensitivity Curve</h3>
            </div>
            <p className="broker-sensitivity-subtitle">
              Total roundtrip statutory &amp; brokerage charges across order turnover (₹10k → ₹50L) · {segment.toUpperCase()}
            </p>
          </div>

          <div className="broker-sensitivity-legend" role="group" aria-label="Toggle broker curves">
            {BROKER_SCHEDULES.map((b) => {
              const isHidden = !!hiddenBrokers[b.id];
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`broker-legend-pill ${isHidden ? 'is-muted' : ''}`}
                  onClick={() => toggleBrokerVisibility(b.id)}
                  title={isHidden ? `Show ${b.name}` : `Hide ${b.name}`}
                >
                  <span
                    className="broker-legend-dot"
                    style={{ backgroundColor: b.color }}
                  />
                  <span>{b.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="broker-sensitivity-chart-wrap">
          <svg
            ref={svgRef}
            className="broker-sensitivity-svg"
            viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Broker charges sensitivity curve across order turnover sizes from 10 thousand to 50 lakh rupees"
          >
            <g transform={`translate(${CURVE_MARGIN.left},${CURVE_MARGIN.top})`}>
              {/* Horizontal Gridlines & Y-Axis Labels */}
              {sensitivityChart.yTicks.map((tickVal) => {
                const y = sensitivityChart.yScale(tickVal);
                return (
                  <g key={`y-${tickVal}`} transform={`translate(0,${y})`}>
                    <line
                      x1={0}
                      x2={sensitivityChart.innerWidth}
                      y1={0}
                      y2={0}
                      className="broker-curve-gridline"
                    />
                    <text
                      x={-10}
                      y={0}
                      dy="0.32em"
                      textAnchor="end"
                      className="broker-curve-axis-text"
                    >
                      {formatCompactCurrency(tickVal)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Gridlines & X-Axis Labels */}
              {sensitivityChart.xTicks.map((tickVal) => {
                const x = sensitivityChart.xScale(tickVal);
                return (
                  <g key={`x-${tickVal}`} transform={`translate(${x},0)`}>
                    <line
                      x1={0}
                      x2={0}
                      y1={0}
                      y2={sensitivityChart.innerHeight}
                      className="broker-curve-gridline broker-curve-gridline-v"
                    />
                    <text
                      x={0}
                      y={sensitivityChart.innerHeight + 20}
                      textAnchor="middle"
                      className="broker-curve-axis-text"
                    >
                      {tickVal === 10_000 ? '₹10k' : formatCompactCurrency(tickVal).replace(' ', '')}
                    </text>
                  </g>
                );
              })}

              {/* Axes Baselines */}
              <line
                x1={0}
                x2={sensitivityChart.innerWidth}
                y1={sensitivityChart.innerHeight}
                y2={sensitivityChart.innerHeight}
                className="broker-curve-axis-line"
              />
              <line
                x1={0}
                x2={0}
                y1={0}
                y2={sensitivityChart.innerHeight}
                className="broker-curve-axis-line"
              />

              {/* Current Order Reference Line */}
              {sensitivityChart.currentInDomain && (
                <g
                  transform={`translate(${sensitivityChart.xScale(
                    sensitivityChart.currentTurnover
                  )},0)`}
                >
                  <line
                    x1={0}
                    x2={0}
                    y1={0}
                    y2={sensitivityChart.innerHeight}
                    className="broker-curve-current-line"
                  />
                  <text
                    x={4}
                    y={10}
                    className="broker-curve-current-label"
                  >
                    Current ({formatCompactCurrency(sensitivityChart.currentTurnover)})
                  </text>
                </g>
              )}

              {/* Broker Monotone Curves */}
              {sensitivityChart.series.map(({ broker, path }) => (
                <path
                  key={broker.id}
                  d={path}
                  fill="none"
                  stroke={broker.color}
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="broker-curve-path"
                />
              ))}

              {/* Hover Crosshair & Active Points */}
              {activePoint && (
                <g className="broker-curve-crosshair-group">
                  <line
                    x1={sensitivityChart.xScale(activePoint.turnover)}
                    x2={sensitivityChart.xScale(activePoint.turnover)}
                    y1={0}
                    y2={sensitivityChart.innerHeight}
                    className="broker-curve-crosshair"
                  />
                  {sensitivityChart.visibleBrokers.map((broker) => (
                    <circle
                      key={`dot-${broker.id}`}
                      cx={sensitivityChart.xScale(activePoint.turnover)}
                      cy={sensitivityChart.yScale(activePoint.chargesByBroker[broker.id])}
                      r={4.5}
                      fill={broker.color}
                      stroke="var(--bg-card)"
                      strokeWidth={2}
                    />
                  ))}
                </g>
              )}

              {/* Interactive Hover Overlay */}
              <rect
                x={0}
                y={0}
                width={sensitivityChart.innerWidth}
                height={sensitivityChart.innerHeight}
                fill="transparent"
                className="broker-curve-overlay"
                onMouseMove={handleCurveMouseMove}
                onMouseLeave={() => setHoveredPointIdx(null)}
              />
            </g>
          </svg>

          {/* Floating Crosshair Comparison Tooltip */}
          {activePoint && (
            <div
              className={`broker-sensitivity-tooltip ${
                activePoint.turnover > 2_500_000 ? 'align-left' : 'align-right'
              }`}
              style={{
                left: `${
                  ((CURVE_MARGIN.left + sensitivityChart.xScale(activePoint.turnover)) /
                    CURVE_WIDTH) *
                  100
                }%`,
              }}
            >
              <div className="broker-tooltip-header">
                <span>Order Turnover</span>
                <span className="font-mono">{formatCurrency(activePoint.turnover)}</span>
              </div>
              <div className="broker-tooltip-rows">
                {activeSortedBrokers.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`broker-tooltip-row ${idx === 0 ? 'is-cheapest' : ''} ${
                      hiddenBrokers[item.id] ? 'is-hidden-series' : ''
                    }`}
                  >
                    <span className="broker-tooltip-name">
                      <span
                        className="broker-legend-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono">{formatCurrency(item.charge)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
