import React, { useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';

interface MonteCarloData {
  simulations_count?: number;
  expected_max_dd?: number;
  median_max_dd?: number;
  worst_95pct_dd?: number;
  prob_loss_1y?: number;
  prob_loss_1m?: number;
  prob_loss_3m?: number;
  prob_loss_6m?: number;
  confidence_intervals?: {
    p5_return?: number;
    p95_return?: number;
    median_return?: number;
  };
  sample_paths?: number[][];
}

interface MonteCarloFiberRibbonProps {
  data: MonteCarloData;
  initialCapital?: number;
}

interface QuantilePoint {
  step: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  lossProb: number;
}

const SVG_W = 760;
const SVG_H = 280;
const PAD = { t: 20, r: 22, b: 32, l: 78 };

export const MonteCarloFiberRibbon: React.FC<MonteCarloFiberRibbonProps> = ({
  data,
  initialCapital = 1000000,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [viewMode, setViewMode] = useState<'ribbon' | 'quantiles'>('ribbon');
  const [hoverStep, setHoverStep] = useState<number | null>(null);

  const hasSamplePaths = Array.isArray(data?.sample_paths) && data.sample_paths.length > 0;
  const ci = data?.confidence_intervals;
  const hasConfidenceIntervals =
    ci != null &&
    (Number.isFinite(ci.p5_return) ||
      Number.isFinite(ci.median_return) ||
      Number.isFinite(ci.p95_return));

  const hasValidData = hasSamplePaths || hasConfidenceIntervals;
  const totalSims = data?.simulations_count || (hasSamplePaths ? data.sample_paths!.length : 1000);

  // Build paths from real sample_paths if provided, or deterministic envelope anchored to real confidence_intervals
  const { simulationPaths, stepsCount } = useMemo(() => {
    if (!hasValidData) {
      return { simulationPaths: [] as number[][], stepsCount: 0 };
    }

    if (hasSamplePaths) {
      const validPaths = data.sample_paths!.filter(
        (p) => Array.isArray(p) && p.length >= 2 && p.every((v) => Number.isFinite(v))
      );
      if (validPaths.length > 0) {
        const len = validPaths[0].length;
        return {
          simulationPaths: validPaths.map((p) => p.slice(0, len)),
          stepsCount: len,
        };
      }
    }

    const steps = 48;
    const p50Ret = (ci?.median_return ?? 0) / 100;
    const p5Ret = (ci?.p5_return ?? p50Ret * 100) / 100;
    const p95Ret = (ci?.p95_return ?? p50Ret * 100) / 100;

    let seed = 42;
    const pseudoRandom = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const randn = () => {
      let u = 0;
      let v = 0;
      while (u === 0) u = pseudoRandom();
      while (v === 0) v = pseudoRandom();
      return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    };

    const meanDrift = p50Ret / steps;
    const vol = Math.abs(p95Ret - p5Ret) / (3.29 * Math.sqrt(steps));
    const countToGenerate = Math.min(1000, Math.max(100, totalSims));
    const paths: number[][] = [];

    for (let s = 0; s < countToGenerate; s++) {
      const path = new Array<number>(steps);
      path[0] = initialCapital;
      let curr = initialCapital;
      for (let t = 1; t < steps; t++) {
        const ret = meanDrift + vol * randn();
        curr = curr * (1 + ret);
        path[t] = curr;
      }
      paths.push(path);
    }

    return { simulationPaths: paths, stepsCount: steps };
  }, [hasValidData, hasSamplePaths, data?.sample_paths, ci?.median_return, ci?.p5_return, ci?.p95_return, totalSims, initialCapital]);

  // Step-wise quantiles (P5, P25, P50, P75, P95) via d3.quantileSorted
  const stepQuantiles = useMemo<QuantilePoint[]>(() => {
    if (!simulationPaths.length || stepsCount < 2) return [];
    const quantiles: QuantilePoint[] = [];

    for (let t = 0; t < stepsCount; t++) {
      const vals = simulationPaths.map((p) => p[t]).sort((a, b) => a - b);
      const p5 = d3.quantileSorted(vals, 0.05) ?? vals[0];
      const p25 = d3.quantileSorted(vals, 0.25) ?? vals[0];
      const p50 = d3.quantileSorted(vals, 0.5) ?? vals[0];
      const p75 = d3.quantileSorted(vals, 0.75) ?? vals[vals.length - 1];
      const p95 = d3.quantileSorted(vals, 0.95) ?? vals[vals.length - 1];
      const belowCapital = vals.filter((v) => v < initialCapital).length;
      const lossProb = (belowCapital / vals.length) * 100;

      quantiles.push({ step: t, p5, p25, p50, p75, p95, lossProb });
    }
    return quantiles;
  }, [simulationPaths, stepsCount, initialCapital]);

  // D3 scales, confidence band areas, median/quantile lines, axis ticks, and bisector
  const chart = useMemo(() => {
    if (!stepQuantiles.length) return null;

    const minVal = d3.min(stepQuantiles, (d) => d.p5) ?? initialCapital * 0.8;
    const maxVal = d3.max(stepQuantiles, (d) => d.p95) ?? initialCapital * 1.2;
    const span = maxVal - minVal || initialCapital * 0.1 || 1;

    const xScale = d3
      .scaleLinear()
      .domain([0, stepsCount - 1])
      .range([PAD.l, SVG_W - PAD.r]);

    const yScale = d3
      .scaleLinear()
      .domain([Math.min(minVal, initialCapital) - span * 0.08, Math.max(maxVal, initialCapital) + span * 0.08])
      .nice()
      .range([SVG_H - PAD.b, PAD.t]);

    const outerBandGen = d3
      .area<QuantilePoint>()
      .x((d) => xScale(d.step))
      .y0((d) => yScale(d.p5))
      .y1((d) => yScale(d.p95))
      .curve(d3.curveMonotoneX);

    const innerBandGen = d3
      .area<QuantilePoint>()
      .x((d) => xScale(d.step))
      .y0((d) => yScale(d.p25))
      .y1((d) => yScale(d.p75))
      .curve(d3.curveMonotoneX);

    const makeLine = (accessor: (d: QuantilePoint) => number) =>
      d3
        .line<QuantilePoint>()
        .x((d) => xScale(d.step))
        .y((d) => yScale(accessor(d)))
        .curve(d3.curveMonotoneX);

    const p95Path = makeLine((d) => d.p95)(stepQuantiles) || '';
    const p75Path = makeLine((d) => d.p75)(stepQuantiles) || '';
    const p50Path = makeLine((d) => d.p50)(stepQuantiles) || '';
    const p25Path = makeLine((d) => d.p25)(stepQuantiles) || '';
    const p5Path = makeLine((d) => d.p5)(stepQuantiles) || '';

    const outerBandPath = outerBandGen(stepQuantiles) || '';
    const innerBandPath = innerBandGen(stepQuantiles) || '';

    // Sample up to 160 representative fibers for smooth SVG rendering in ribbon mode
    const fiberStep = Math.max(1, Math.floor(simulationPaths.length / 160));
    const fiberLineGen = d3
      .line<number>()
      .x((_, idx) => xScale(idx))
      .y((val) => yScale(val))
      .curve(d3.curveMonotoneX);

    const fiberPaths: { d: string; isProfit: boolean }[] = [];
    for (let i = 0; i < simulationPaths.length; i += fiberStep) {
      const path = simulationPaths[i];
      const d = fiberLineGen(path);
      if (d) {
        fiberPaths.push({
          d,
          isProfit: path[path.length - 1] >= initialCapital,
        });
      }
    }

    const xTicks = xScale.ticks(6).filter((t) => Number.isInteger(t) && t >= 0 && t < stepsCount);
    const yTicks = yScale.ticks(5);
    const breakEvenY = yScale(initialCapital);
    const bisectStep = d3.bisector<QuantilePoint, number>((d) => d.step).center;

    return {
      xScale,
      yScale,
      outerBandPath,
      innerBandPath,
      p95Path,
      p75Path,
      p50Path,
      p25Path,
      p5Path,
      fiberPaths,
      xTicks,
      yTicks,
      breakEvenY,
      bisectStep,
    };
  }, [stepQuantiles, simulationPaths, stepsCount, initialCapital]);

  const hoverQuantile = hoverStep !== null ? stepQuantiles[hoverStep] ?? null : null;

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || !chart || !stepQuantiles.length) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const clampedX = Math.max(PAD.l, Math.min(SVG_W - PAD.r, svgX));
    const domainStep = chart.xScale.invert(clampedX);
    const idx = Math.max(0, Math.min(stepQuantiles.length - 1, chart.bisectStep(stepQuantiles, domainStep)));

    if (idx !== hoverStep) {
      setHoverStep(idx);
      playMicroTickSound();
    }
  };

  const handleSvgMouseLeave = () => {
    setHoverStep(null);
  };

  if (!hasValidData || !chart) {
    return (
      <div
        style={{
          marginTop: '8px',
          padding: '24px',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface, rgba(255, 255, 255, 0.02))',
          color: 'var(--text-muted)',
          fontSize: '12px',
          textAlign: 'center',
        }}
      >
        Monte Carlo confidence interval data is unavailable for this backtest run.
      </div>
    );
  }

  const finalQ = stepQuantiles[stepQuantiles.length - 1];
  const pctFromCap = (val: number) => ((val - initialCapital) / initialCapital) * 100;

  return (
    <div style={{ marginTop: '8px' }}>
      {/* Top Controls & Metrics Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '10px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Dispersion Plume:{' '}
            <strong style={{ color: 'var(--accent-cyan)' }}>
              {totalSims.toLocaleString()} Iterations
            </strong>
          </span>
          <div
            style={{
              display: 'flex',
              gap: '4px',
              background: 'var(--bg-surface, rgba(255,255,255,0.04))',
              border: '1px solid var(--border-subtle)',
              padding: '2px',
              borderRadius: '6px',
            }}
          >
            <button
              type="button"
              className={`growth-scale-btn ${viewMode === 'ribbon' ? 'active' : ''}`}
              onClick={() => setViewMode('ribbon')}
              style={{ fontSize: '10px', padding: '3px 8px' }}
            >
              Fibers + Bands
            </button>
            <button
              type="button"
              className={`growth-scale-btn ${viewMode === 'quantiles' ? 'active' : ''}`}
              onClick={() => setViewMode('quantiles')}
              style={{ fontSize: '10px', padding: '3px 8px' }}
            >
              Confidence Bands
            </button>
          </div>
        </div>

        {/* Quantile Legend */}
        <div style={{ display: 'flex', gap: '12px', fontSize: '11px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--profit-green)' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--profit-green)' }} />
            P95 ({formatPercent(pctFromCap(finalQ.p95))})
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--accent-cyan)' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: 'var(--accent-cyan)', opacity: 0.65 }} />
            P25–P75 IQR
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--accent-amber)' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-amber)' }} />
            P50 Median ({formatPercent(pctFromCap(finalQ.p50))})
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--loss-red)' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--loss-red)' }} />
            P5 Tail ({formatPercent(pctFromCap(finalQ.p5))})
          </span>
        </div>
      </div>

      {/* Responsive D3 SVG Viewport */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          background: 'var(--bg-surface, rgba(10, 15, 24, 0.45))',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle)',
          overflow: 'hidden',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          onMouseMove={handleSvgMouseMove}
          onMouseLeave={handleSvgMouseLeave}
          style={{ width: '100%', height: 'auto', minHeight: '220px', display: 'block', cursor: 'crosshair' }}
          role="img"
          aria-label="Monte Carlo confidence bands and dispersion trajectories"
        >
          <defs>
            <linearGradient id="mcOuterBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--profit-green)" stopOpacity="0.14" />
              <stop offset="50%" stopColor="var(--accent-cyan)" stopOpacity="0.08" />
              <stop offset="100%" stopColor="var(--loss-red)" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="mcInnerBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent-amber)" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Gridlines & Ticks */}
          <g className="mc-y-axis">
            {chart.yTicks.map((tick) => {
              const y = chart.yScale(tick);
              return (
                <g key={tick}>
                  <line
                    x1={PAD.l}
                    x2={SVG_W - PAD.r}
                    y1={y}
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD.l - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill="var(--text-muted)"
                    fontSize={10}
                    className="mono"
                  >
                    {formatCurrency(tick)}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Bottom X-Axis Ticks */}
          <g className="mc-x-axis">
            <line
              x1={PAD.l}
              x2={SVG_W - PAD.r}
              y1={SVG_H - PAD.b}
              y2={SVG_H - PAD.b}
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />
            {chart.xTicks.map((tick) => {
              const x = chart.xScale(tick);
              return (
                <g key={tick} transform={`translate(${x}, ${SVG_H - PAD.b})`}>
                  <line y1={0} y2={5} stroke="var(--border-subtle)" strokeWidth={1} />
                  <text
                    y={18}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={10}
                    className="mono"
                  >
                    Step {tick + 1}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Break-even Reference Line */}
          {chart.breakEvenY >= PAD.t && chart.breakEvenY <= SVG_H - PAD.b && (
            <g>
              <line
                x1={PAD.l}
                x2={SVG_W - PAD.r}
                y1={chart.breakEvenY}
                y2={chart.breakEvenY}
                stroke="var(--text-muted)"
                strokeOpacity={0.45}
                strokeDasharray="5 4"
                strokeWidth={1}
              />
              <text
                x={SVG_W - PAD.r - 4}
                y={chart.breakEvenY - 5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize={9.5}
                className="mono"
              >
                Break-even
              </text>
            </g>
          )}

          {/* Nested Confidence Bands: P5-P95 Outer & P25-P75 Inner */}
          <path d={chart.outerBandPath} fill="url(#mcOuterBandGrad)" />
          <path d={chart.innerBandPath} fill="url(#mcInnerBandGrad)" />

          {/* Individual Fiber Trajectories in Ribbon Mode */}
          {viewMode === 'ribbon' && (
            <g>
              {chart.fiberPaths.map((fiber, idx) => (
                <path
                  key={idx}
                  d={fiber.d}
                  fill="none"
                  stroke={fiber.isProfit ? 'var(--accent-cyan)' : 'var(--loss-red)'}
                  strokeOpacity={fiber.isProfit ? 0.08 : 0.06}
                  strokeWidth={1}
                />
              ))}
            </g>
          )}

          {/* Quantile Boundary & Median Curves */}
          <path d={chart.p95Path} fill="none" stroke="var(--profit-green)" strokeWidth={2} strokeOpacity={0.9} />
          <path d={chart.p75Path} fill="none" stroke="var(--accent-cyan)" strokeWidth={1.25} strokeDasharray="4 3" strokeOpacity={0.7} />
          <path d={chart.p50Path} fill="none" stroke="var(--accent-amber)" strokeWidth={2.6} />
          <path d={chart.p25Path} fill="none" stroke="var(--accent-cyan)" strokeWidth={1.25} strokeDasharray="4 3" strokeOpacity={0.7} />
          <path d={chart.p5Path} fill="none" stroke="var(--loss-red)" strokeWidth={2} strokeOpacity={0.9} />

          {/* Interactive Crosshair & Nodes */}
          {hoverQuantile && (
            <g pointerEvents="none">
              <line
                x1={chart.xScale(hoverQuantile.step)}
                x2={chart.xScale(hoverQuantile.step)}
                y1={PAD.t}
                y2={SVG_H - PAD.b}
                stroke="var(--text-primary)"
                strokeOpacity={0.55}
                strokeDasharray="3 3"
                strokeWidth={1.25}
              />
              {[
                { val: hoverQuantile.p95, color: 'var(--profit-green)', r: 4.5 },
                { val: hoverQuantile.p75, color: 'var(--accent-cyan)', r: 3.5 },
                { val: hoverQuantile.p50, color: 'var(--accent-amber)', r: 5 },
                { val: hoverQuantile.p25, color: 'var(--accent-cyan)', r: 3.5 },
                { val: hoverQuantile.p5, color: 'var(--loss-red)', r: 4.5 },
              ].map((pt, i) => (
                <circle
                  key={i}
                  cx={chart.xScale(hoverQuantile.step)}
                  cy={chart.yScale(pt.val)}
                  r={pt.r}
                  fill={pt.color}
                  stroke="var(--bg-primary, #0a0f18)"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}
        </svg>

        {/* Floating Telemetry Inspector HUD */}
        {hoverQuantile && (
          <div
            style={{
              position: 'absolute',
              top: '10px',
              left: `${PAD.l + 8}px`,
              background: 'var(--bg-elevated, rgba(10, 15, 24, 0.92))',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px',
              padding: '7px 11px',
              fontSize: '11px',
              backdropFilter: 'blur(10px)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
              pointerEvents: 'none',
              zIndex: 20,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'center',
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Step </span>
              <strong className="mono" style={{ color: 'var(--text-primary)' }}>
                {hoverQuantile.step + 1}/{stepsCount}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>P95: </span>
              <strong className="mono" style={{ color: 'var(--profit-green)' }}>
                {formatCurrency(hoverQuantile.p95)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>P75: </span>
              <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>
                {formatCurrency(hoverQuantile.p75)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>P50: </span>
              <strong className="mono" style={{ color: 'var(--accent-amber)' }}>
                {formatCurrency(hoverQuantile.p50)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>P25: </span>
              <strong className="mono" style={{ color: 'var(--accent-cyan)' }}>
                {formatCurrency(hoverQuantile.p25)}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>P5: </span>
              <strong className="mono" style={{ color: 'var(--loss-red)' }}>
                {formatCurrency(hoverQuantile.p5)}
              </strong>
            </div>
            <div style={{ borderLeft: '1px solid var(--border-subtle)', paddingLeft: '10px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Loss Prob: </span>
              <strong
                className="mono"
                style={{ color: hoverQuantile.lossProb > 25 ? 'var(--loss-red)' : 'var(--profit-green)' }}
              >
                {hoverQuantile.lossProb.toFixed(1)}%
              </strong>
            </div>
          </div>
        )}

        {/* Ambient Bottom Caption */}
        <div
          style={{
            position: 'absolute',
            bottom: '6px',
            right: '12px',
            fontSize: '10px',
            color: 'var(--text-muted)',
            opacity: 0.7,
            pointerEvents: 'none',
          }}
        >
          Hover to scrub P5 / P25 / P50 / P75 / P95 confidence bounds
        </div>
      </div>
    </div>
  );
};
