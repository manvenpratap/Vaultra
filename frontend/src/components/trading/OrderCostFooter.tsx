import React, { useMemo, useState, useId } from 'react';
import * as d3 from 'd3';
import { Receipt } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export interface OrderChargesBreakdown {
  brokerage?: number;
  stt?: number;
  exchange_turnover_charge?: number;
  gst?: number;
  stamp_duty?: number;
  sebi_turnover_charge?: number;
  total?: number;
}

export interface OrderCostFooterProps {
  marginLoading: boolean;
  effectiveMargin: number;
  totalAvailableMargin: number;
  marginSource?: string;
  chargesTotal: number;
  chargesBreakdown?: OrderChargesBreakdown;
  onOpenChargesModal: () => void;
}

type ChargeKey =
  | 'brokerage'
  | 'stt'
  | 'exchange_turnover_charge'
  | 'gst'
  | 'stamp_duty'
  | 'sebi_turnover_charge';

interface ChargeMeta {
  key: ChargeKey;
  label: string;
  color: string;
}

const CHARGE_META: ChargeMeta[] = [
  { key: 'brokerage', label: 'Brokerage', color: 'var(--accent-cyan, #00f5d4)' },
  { key: 'stt', label: 'STT', color: 'var(--accent-amber, #f59e0b)' },
  { key: 'exchange_turnover_charge', label: 'Exchange Txn', color: 'var(--accent-blue, #38bdf8)' },
  { key: 'gst', label: 'GST', color: 'var(--accent-violet, #a78bfa)' },
  { key: 'stamp_duty', label: 'Stamp Duty', color: 'var(--accent-lime, #84cc16)' },
  {
    key: 'sebi_turnover_charge',
    label: 'SEBI Fees',
    color: 'color-mix(in srgb, var(--accent-cyan, #00f5d4) 55%, var(--accent-violet, #a78bfa))',
  },
];

const CHARGE_KEYS: ChargeKey[] = CHARGE_META.map((m) => m.key);
const BAR_WIDTH = 320;
const BAR_HEIGHT = 8;

export const OrderCostFooter: React.FC<OrderCostFooterProps> = ({
  marginLoading,
  effectiveMargin,
  totalAvailableMargin,
  marginSource,
  chargesTotal,
  chargesBreakdown,
  onOpenChargesModal,
}) => {
  const [hoveredKey, setHoveredKey] = useState<ChargeKey | null>(null);
  const clipId = useId();

  const { segments, totalSum } = useMemo(() => {
    if (!chargesBreakdown) {
      return { segments: [], totalSum: 0 };
    }

    const datum: Record<ChargeKey, number> = {
      brokerage: Math.max(0, Number(chargesBreakdown.brokerage ?? 0)),
      stt: Math.max(0, Number(chargesBreakdown.stt ?? 0)),
      exchange_turnover_charge: Math.max(0, Number(chargesBreakdown.exchange_turnover_charge ?? 0)),
      gst: Math.max(0, Number(chargesBreakdown.gst ?? 0)),
      stamp_duty: Math.max(0, Number(chargesBreakdown.stamp_duty ?? 0)),
      sebi_turnover_charge: Math.max(0, Number(chargesBreakdown.sebi_turnover_charge ?? 0)),
    };

    const sum = CHARGE_KEYS.reduce((acc, k) => acc + datum[k], 0);
    if (sum <= 0) {
      return { segments: [], totalSum: 0 };
    }

    const stackGen = d3.stack<Record<ChargeKey, number>, ChargeKey>().keys(CHARGE_KEYS);
    const stackedSeries = stackGen([datum]);
    const xScale = d3.scaleLinear().domain([0, sum]).range([0, BAR_WIDTH]);

    const computed = stackedSeries
      .map((series) => {
        const meta = CHARGE_META.find((m) => m.key === series.key)!;
        const point = series[0];
        const d0 = point[0];
        const d1 = point[1];
        const value = datum[series.key];
        const x = xScale(d0);
        const width = xScale(d1) - x;
        return {
          ...meta,
          value,
          pct: (value / sum) * 100,
          x,
          width,
        };
      })
      .filter((seg) => seg.value > 0 && seg.width > 0);

    return { segments: computed, totalSum: sum };
  }, [chargesBreakdown]);

  const activeSegment = useMemo(
    () => segments.find((s) => s.key === hoveredKey) ?? null,
    [segments, hoveredKey]
  );

  return (
    <div className="order-cost-bar" data-margin-source={marginSource}>
      <div className="ocf-top-row">
        <div className="ocf-item">
          <span className="ocf-lbl">Req. Margin</span>
          <strong className="ocf-val mono">
            {marginLoading ? 'Calculating…' : formatCurrency(effectiveMargin)}
          </strong>
          <span className="ocf-sub mono">
            (Avail: {formatCurrency(totalAvailableMargin)})
          </span>
        </div>

        <button
          id="charges-preview-btn"
          type="button"
          className="ocf-charges-btn"
          onClick={onOpenChargesModal}
          title="View full Virtual Contract Note fee & tax breakdown"
        >
          <Receipt size={12} />
          <span>Charges: <strong className="mono">{formatCurrency(chargesTotal)}</strong></span>
          <span className="ocf-link">Breakdown ↗</span>
        </button>
      </div>

      {segments.length > 0 && totalSum > 0 && (
        <div className="ocf-breakdown-row">
          <div className="ocf-bar-wrap">
            <svg
              className="ocf-stack-svg"
              viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
              preserveAspectRatio="none"
              role="img"
              aria-label="Order charges stacked breakdown"
            >
              <defs>
                <clipPath id={clipId}>
                  <rect x={0} y={0} width={BAR_WIDTH} height={BAR_HEIGHT} rx={4} ry={4} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId})`}>
                {segments.map((seg) => {
                  const isActive = hoveredKey === seg.key;
                  const isDimmed = hoveredKey !== null && !isActive;
                  return (
                    <rect
                      key={seg.key}
                      x={seg.x}
                      y={0}
                      width={Math.max(1.5, seg.width)}
                      height={BAR_HEIGHT}
                      fill={seg.color}
                      opacity={isDimmed ? 0.35 : 1}
                      className="ocf-stack-seg"
                      tabIndex={0}
                      aria-label={`${seg.label}: ${formatCurrency(seg.value)} (${seg.pct.toFixed(1)}%)`}
                      onMouseEnter={() => setHoveredKey(seg.key)}
                      onMouseLeave={() => setHoveredKey((prev) => (prev === seg.key ? null : prev))}
                      onFocus={() => setHoveredKey(seg.key)}
                      onBlur={() => setHoveredKey((prev) => (prev === seg.key ? null : prev))}
                    >
                      <title>
                        {`${seg.label}: ${formatCurrency(seg.value)} (${seg.pct.toFixed(1)}%)`}
                      </title>
                    </rect>
                  );
                })}
              </g>
            </svg>

            {activeSegment && (
              <div className="ocf-tooltip" role="status">
                <span
                  className="ocf-tooltip-dot"
                  style={{ backgroundColor: activeSegment.color }}
                />
                <span className="ocf-tooltip-label">{activeSegment.label}:</span>
                <strong className="ocf-tooltip-val mono">
                  {formatCurrency(activeSegment.value)}
                </strong>
                <span className="ocf-tooltip-pct mono">
                  ({activeSegment.pct.toFixed(1)}%)
                </span>
              </div>
            )}
          </div>

          <div className="ocf-legend" aria-hidden="true">
            {segments.map((seg) => (
              <span
                key={seg.key}
                className={`ocf-legend-item ${hoveredKey === seg.key ? 'is-active' : ''}`}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey((prev) => (prev === seg.key ? null : prev))}
              >
                <span className="ocf-legend-dot" style={{ backgroundColor: seg.color }} />
                <span>{seg.label}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
