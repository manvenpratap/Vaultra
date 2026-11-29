import React, { useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Activity, Layers } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';
import './VolatilitySurface3D.css';

export interface SurfacePointInput {
  strike: number;
  dte: number;
  iv: number;
  callIv?: number;
  putIv?: number;
  expiryLabel?: string;
  isAtm?: boolean;
}

interface VolatilitySurface3DProps {
  underlying?: 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY' | string;
  spotPrice?: number;
  chainData?: any;
  surfaceData?: SurfacePointInput[];
}

interface NormalizedPoint {
  strike: number;
  dte: number;
  expiryLabel: string;
  iv: number;
  callIv: number | null;
  putIv: number | null;
  moneyness: number | null;
  isAtm: boolean;
}

type IvSourceMode = 'composite' | 'ce' | 'pe';
type ContourRenderMode = 'filled' | 'isolines';

const SVG_W = 760;
const SVG_H = 380;
const PAD = { t: 24, r: 72, b: 44, l: 74 };
const INNER_W = SVG_W - PAD.l - PAD.r;
const INNER_H = SVG_H - PAD.t - PAD.b;

function parseExpiryDte(expiryStr?: string): number | null {
  if (!expiryStr || typeof expiryStr !== 'string') return null;
  const parsed = Date.parse(expiryStr);
  if (!Number.isFinite(parsed)) return null;
  const diffDays = Math.round((parsed - Date.now()) / 86_400_000);
  return Math.max(1, diffDays);
}

export const VolatilitySurface3D: React.FC<VolatilitySurface3DProps> = ({
  underlying = 'NIFTY',
  spotPrice: rawSpot,
  chainData,
  surfaceData,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [renderMode, setRenderMode] = useState<ContourRenderMode>('filled');
  const [ivSource, setIvSource] = useState<IvSourceMode>('composite');
  const [hoveredCell, setHoveredCell] = useState<{ strikeIdx: number; dteIdx: number } | null>(null);

  // Derive spot price strictly from real props (never fabricated)
  const spotPrice = useMemo(() => {
    const fromChain = Number(chainData?.spot_price);
    if (Number.isFinite(fromChain) && fromChain > 0) return fromChain;
    if (typeof rawSpot === 'number' && Number.isFinite(rawSpot) && rawSpot > 0) return rawSpot;
    return null;
  }, [chainData, rawSpot]);

  // Extract real option-chain / surface points (zero synthetic fallback)
  const { points, hasSeparateCePe } = useMemo(() => {
    const extracted: NormalizedPoint[] = [];
    let separateCePe = false;

    const rawSurface: any[] | null = Array.isArray(surfaceData) && surfaceData.length > 0
      ? surfaceData
      : Array.isArray(chainData?.surface) && chainData.surface.length > 0
        ? chainData.surface
        : null;

    if (rawSurface) {
      for (const item of rawSurface) {
        const strike = Number(item?.strike);
        const dte = Number(item?.dte);
        const callIv = Number(item?.callIv ?? item?.ce?.iv);
        const putIv = Number(item?.putIv ?? item?.pe?.iv);
        const directIv = Number(item?.iv);

        const validCall = Number.isFinite(callIv) && callIv > 0 ? callIv : null;
        const validPut = Number.isFinite(putIv) && putIv > 0 ? putIv : null;
        if (validCall !== null && validPut !== null) separateCePe = true;

        let chosenIv: number | null = null;
        if (ivSource === 'ce' && validCall !== null) chosenIv = validCall;
        else if (ivSource === 'pe' && validPut !== null) chosenIv = validPut;
        else if (Number.isFinite(directIv) && directIv > 0) chosenIv = directIv;
        else if (validCall !== null && validPut !== null) chosenIv = (validCall + validPut) / 2;
        else chosenIv = validCall ?? validPut;

        if (!Number.isFinite(strike) || strike <= 0 || !Number.isFinite(dte) || dte < 0 || chosenIv === null) {
          continue;
        }

        extracted.push({
          strike,
          dte,
          expiryLabel: item?.expiryLabel || item?.expiry || `${dte}D`,
          iv: chosenIv,
          callIv: validCall,
          putIv: validPut,
          moneyness: spotPrice ? strike / spotPrice : null,
          isAtm: Boolean(item?.isAtm ?? item?.is_atm),
        });
      }
    } else if (chainData && chainData.status !== 'unavailable' && Array.isArray(chainData.chain)) {
      const defaultExpiryLabel =
        typeof chainData?.summary?.expiry === 'string' && chainData.summary.expiry.trim()
          ? chainData.summary.expiry.trim()
          : 'Active Expiry';
      const defaultDte = parseExpiryDte(defaultExpiryLabel) ?? 7;

      for (const row of chainData.chain) {
        const strike = Number(row?.strike);
        if (!Number.isFinite(strike) || strike <= 0) continue;

        const callIvRaw = Number(row?.ce?.iv);
        const putIvRaw = Number(row?.pe?.iv);
        const directIvRaw = Number(row?.iv);

        const validCall = Number.isFinite(callIvRaw) && callIvRaw > 0 ? callIvRaw : null;
        const validPut = Number.isFinite(putIvRaw) && putIvRaw > 0 ? putIvRaw : null;
        if (validCall !== null && validPut !== null) separateCePe = true;

        let chosenIv: number | null = null;
        if (ivSource === 'ce') chosenIv = validCall;
        else if (ivSource === 'pe') chosenIv = validPut;
        else if (Number.isFinite(directIvRaw) && directIvRaw > 0) chosenIv = directIvRaw;
        else if (validCall !== null && validPut !== null) chosenIv = (validCall + validPut) / 2;
        else chosenIv = validCall ?? validPut;

        if (chosenIv === null || !Number.isFinite(chosenIv) || chosenIv <= 0) continue;

        const rowExpiryLabel =
          typeof row?.expiry === 'string' && row.expiry.trim() ? row.expiry.trim() : defaultExpiryLabel;
        const rowDte =
          typeof row?.dte === 'number' && Number.isFinite(row.dte)
            ? row.dte
            : parseExpiryDte(row?.expiry) ?? defaultDte;

        extracted.push({
          strike,
          dte: rowDte,
          expiryLabel: rowExpiryLabel,
          iv: chosenIv,
          callIv: validCall,
          putIv: validPut,
          moneyness: spotPrice ? strike / spotPrice : null,
          isAtm: Boolean(row?.is_atm),
        });
      }
    }

    return { points: extracted, hasSeparateCePe: separateCePe };
  }, [surfaceData, chainData, ivSource, spotPrice]);

  // Build D3 contour grid & scales from real points
  const surfaceModel = useMemo(() => {
    if (points.length === 0) return null;

    const strikes = Array.from(new Set(points.map((p) => p.strike))).sort((a, b) => a - b);
    const dtes = Array.from(new Set(points.map((p) => p.dte))).sort((a, b) => a - b);

    if (strikes.length < 2 || dtes.length < 1) return null;

    const isSingleExpiry = dtes.length === 1;
    // Lookup map: `${dte}|${strike}` -> NormalizedPoint
    const pointMap = new Map<string, NormalizedPoint>();
    for (const pt of points) {
      pointMap.set(`${pt.dte}|${pt.strike}`, pt);
    }

    // Build grid rows (one per DTE). If single expiry, duplicate row so d3.contours() (marching squares) has >= 2 rows.
    const effectiveDtes = isSingleExpiry ? [dtes[0], dtes[0]] : dtes;
    const nx = strikes.length;
    const ny = effectiveDtes.length;

    const gridMatrix: (NormalizedPoint | null)[][] = [];
    const flatValues: number[] = new Array(nx * ny);

    for (let y = 0; y < ny; y++) {
      const dte = effectiveDtes[y];
      const rowPts: (NormalizedPoint | null)[] = [];
      for (let x = 0; x < nx; x++) {
        rowPts.push(pointMap.get(`${dte}|${strikes[x]}`) ?? null);
      }

      // Fill any sparse interior strike gaps by linear interpolation between real neighbors in the same DTE
      for (let x = 0; x < nx; x++) {
        const direct = rowPts[x];
        let val: number;
        if (direct) {
          val = direct.iv;
        } else {
          let leftIdx = x - 1;
          while (leftIdx >= 0 && !rowPts[leftIdx]) leftIdx--;
          let rightIdx = x + 1;
          while (rightIdx < nx && !rowPts[rightIdx]) rightIdx++;

          if (leftIdx >= 0 && rightIdx < nx) {
            const t = (strikes[x] - strikes[leftIdx]) / (strikes[rightIdx] - strikes[leftIdx]);
            val = rowPts[leftIdx]!.iv * (1 - t) + rowPts[rightIdx]!.iv * t;
          } else if (leftIdx >= 0) {
            val = rowPts[leftIdx]!.iv;
          } else if (rightIdx < nx) {
            val = rowPts[rightIdx]!.iv;
          } else {
            val = points[0].iv;
          }
        }
        flatValues[y * nx + x] = val;
      }
      gridMatrix.push(rowPts);
    }

    const minIv = d3.min(flatValues) ?? 0;
    const maxIv = d3.max(flatValues) ?? 1;
    const safeMin = minIv;
    const safeMax = maxIv - minIv < 0.05 ? minIv + 1 : maxIv;

    const thresholds = d3.ticks(safeMin, safeMax, 10);
    const effectiveThresholds = thresholds.length >= 2 ? thresholds : d3.range(safeMin, safeMax, (safeMax - safeMin) / 8);

    const contourGenerator = d3
      .contours()
      .size([nx, ny])
      .thresholds(effectiveThresholds);

    const contourPolygons = contourGenerator(flatValues);

    const geoTransform = d3.geoTransform({
      point(x, y) {
        this.stream.point(
          PAD.l + (x / nx) * INNER_W,
          PAD.t + INNER_H - (y / ny) * INNER_H
        );
      },
    });
    const pathGenerator = d3.geoPath(geoTransform);

    const colorScale = d3.scaleSequential(d3.interpolateViridis).domain([safeMin, safeMax]);

    const xScale = d3
      .scaleLinear()
      .domain([strikes[0], strikes[nx - 1]])
      .range([PAD.l + INNER_W / (2 * nx), PAD.l + INNER_W - INNER_W / (2 * nx)]);

    const yScale = d3
      .scaleLinear()
      .domain([0, ny - 1])
      .range([PAD.t + INNER_H - INNER_H / (2 * ny), PAD.t + INNER_H / (2 * ny)]);

    const cellCenterX = (xIdx: number) => PAD.l + ((xIdx + 0.5) / nx) * INNER_W;
    const cellCenterY = (yIdx: number) => PAD.t + INNER_H - ((yIdx + 0.5) / ny) * INNER_H;

    const expiryLabels = effectiveDtes.map((dte, idx) => {
      const sample = gridMatrix[idx].find((p) => p !== null);
      return sample?.expiryLabel || `${dte}D`;
    });

    return {
      strikes,
      dtes: effectiveDtes,
      expiryLabels,
      isSingleExpiry,
      nx,
      ny,
      flatValues,
      gridMatrix,
      minIv: safeMin,
      maxIv: safeMax,
      contourPolygons,
      pathGenerator,
      colorScale,
      xScale,
      yScale,
      cellCenterX,
      cellCenterY,
    };
  }, [points]);

  // Active hovered point & smile slice for that DTE
  const hoverDetails = useMemo(() => {
    if (!surfaceModel || !hoveredCell) return null;
    const { strikeIdx, dteIdx } = hoveredCell;
    const { strikes, dtes, expiryLabels, nx, ny, flatValues, gridMatrix } = surfaceModel;
    if (strikeIdx < 0 || strikeIdx >= nx || dteIdx < 0 || dteIdx >= ny) return null;

    const realPt = gridMatrix[dteIdx][strikeIdx];
    const iv = flatValues[dteIdx * nx + strikeIdx];
    const strike = strikes[strikeIdx];
    const dte = dtes[dteIdx];
    const expiryLabel = expiryLabels[dteIdx];

    // Smile slice across all strikes at this DTE
    const smileSlice = strikes.map((s, idx) => ({
      strike: s,
      iv: flatValues[dteIdx * nx + idx],
      isHovered: idx === strikeIdx,
    }));

    return {
      strike,
      dte,
      expiryLabel,
      iv,
      callIv: realPt?.callIv ?? null,
      putIv: realPt?.putIv ?? null,
      moneyness: spotPrice ? strike / spotPrice : realPt?.moneyness ?? null,
      smileSlice,
    };
  }, [surfaceModel, hoveredCell, spotPrice]);

  // Inline IV Smile sparkline path for HUD
  const smileSparkline = useMemo(() => {
    if (!hoverDetails || hoverDetails.smileSlice.length < 2) return null;
    const W = 190;
    const H = 46;
    const pad = 4;
    const slice = hoverDetails.smileSlice;
    const minS = slice[0].strike;
    const maxS = slice[slice.length - 1].strike;
    const ivs = slice.map((d) => d.iv);
    const minV = d3.min(ivs) ?? 0;
    const maxV = d3.max(ivs) ?? 1;
    const safeMaxV = maxV - minV < 0.05 ? minV + 1 : maxV;

    const sx = d3.scaleLinear().domain([minS, maxS]).range([pad, W - pad]);
    const sy = d3.scaleLinear().domain([minV, safeMaxV]).range([H - pad, pad]);

    const lineGen = d3
      .line<{ strike: number; iv: number }>()
      .x((d) => sx(d.strike))
      .y((d) => sy(d.iv))
      .curve(d3.curveMonotoneX);

    const pathD = lineGen(slice) || '';
    const activePt = slice.find((d) => d.isHovered);
    const activeCx = activePt ? sx(activePt.strike) : 0;
    const activeCy = activePt ? sy(activePt.iv) : 0;

    return { W, H, pathD, activeCx, activeCy };
  }, [hoverDetails]);

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!surfaceModel || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H;

    if (svgX < PAD.l || svgX > PAD.l + INNER_W || svgY < PAD.t || svgY > PAD.t + INNER_H) {
      if (hoveredCell !== null) setHoveredCell(null);
      return;
    }

    const relX = (svgX - PAD.l) / INNER_W;
    const relY = 1 - (svgY - PAD.t) / INNER_H;

    const strikeIdx = Math.max(0, Math.min(surfaceModel.nx - 1, Math.floor(relX * surfaceModel.nx)));
    const dteIdx = surfaceModel.isSingleExpiry
      ? 0
      : Math.max(0, Math.min(surfaceModel.ny - 1, Math.floor(relY * surfaceModel.ny)));

    if (!hoveredCell || hoveredCell.strikeIdx !== strikeIdx || hoveredCell.dteIdx !== dteIdx) {
      setHoveredCell({ strikeIdx, dteIdx });
      playMicroTickSound();
    }
  };

  const handleSvgPointerLeave = () => {
    setHoveredCell(null);
  };

  // Gradient stops for colorbar legend
  const legendStops = useMemo(() => {
    if (!surfaceModel) return [];
    return d3.range(0, 1.01, 0.1).map((t) => ({
      offset: `${Math.round(t * 100)}%`,
      color: surfaceModel.colorScale(surfaceModel.minIv + t * (surfaceModel.maxIv - surfaceModel.minIv)),
    }));
  }, [surfaceModel]);

  return (
    <div className="volsurf-container">
      {/* Header & Controls */}
      <div className="volsurf-header">
        <div className="volsurf-title-wrap">
          <Activity size={18} color="var(--accent-cyan)" />
          <div>
            <h3 className="volsurf-title">
              Implied Volatility Contour Surface · {underlying}
            </h3>
            <span className="volsurf-subtitle">
              Strike (X) × Expiry DTE (Y) · D3 Marching-Squares IV Contours
              {surfaceModel?.isSingleExpiry ? ' · Single Active Expiry' : ''}
            </span>
          </div>
        </div>

        <div className="volsurf-controls">
          {hasSeparateCePe && (
            <div className="volsurf-btn-group" role="group" aria-label="IV source">
              <button
                type="button"
                className={`volsurf-btn ${ivSource === 'composite' ? 'active' : ''}`}
                onClick={() => setIvSource('composite')}
              >
                Composite IV
              </button>
              <button
                type="button"
                className={`volsurf-btn ${ivSource === 'ce' ? 'active' : ''}`}
                onClick={() => setIvSource('ce')}
              >
                Call IV
              </button>
              <button
                type="button"
                className={`volsurf-btn ${ivSource === 'pe' ? 'active' : ''}`}
                onClick={() => setIvSource('pe')}
              >
                Put IV
              </button>
            </div>
          )}

          <div className="volsurf-btn-group" role="group" aria-label="Contour render mode">
            <button
              type="button"
              className={`volsurf-btn ${renderMode === 'filled' ? 'active' : ''}`}
              onClick={() => setRenderMode('filled')}
            >
              Filled Contours
            </button>
            <button
              type="button"
              className={`volsurf-btn ${renderMode === 'isolines' ? 'active' : ''}`}
              onClick={() => setRenderMode('isolines')}
            >
              Isolines
            </button>
          </div>
        </div>
      </div>

      {/* Viewport */}
      <div className="volsurf-canvas-wrap">
        {!surfaceModel ? (
          <div className="volsurf-empty-state">
            <Layers size={28} className="volsurf-empty-icon" />
            <div className="volsurf-empty-title">No Implied Volatility Surface Data</div>
            <div className="volsurf-empty-sub">
              Live option-chain IV data is currently unavailable for {underlying}.
            </div>
          </div>
        ) : (
          <>
            <svg
              ref={svgRef}
              className="volsurf-svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              preserveAspectRatio="xMidYMid meet"
              onPointerMove={handleSvgPointerMove}
              onPointerLeave={handleSvgPointerLeave}
              role="img"
              aria-label={`Implied Volatility Contour Surface for ${underlying}`}
            >
              <defs>
                <clipPath id="volsurf-plot-clip">
                  <rect x={PAD.l} y={PAD.t} width={INNER_W} height={INNER_H} rx={4} />
                </clipPath>
                <linearGradient id="volsurf-viridis-legend" x1="0%" y1="100%" x2="0%" y2="0%">
                  {legendStops.map((s) => (
                    <stop key={s.offset} offset={s.offset} stopColor={s.color} />
                  ))}
                </linearGradient>
              </defs>

              {/* Plot Background */}
              <rect
                x={PAD.l}
                y={PAD.t}
                width={INNER_W}
                height={INNER_H}
                rx={4}
                className="volsurf-plot-bg"
              />

              {/* D3 Contour Polygons */}
              <g clipPath="url(#volsurf-plot-clip)">
                {surfaceModel.contourPolygons.map((contour, idx) => {
                  const d = surfaceModel.pathGenerator(contour) || '';
                  const color = surfaceModel.colorScale(contour.value);
                  return (
                    <path
                      key={`${contour.value}-${idx}`}
                      d={d}
                      fill={renderMode === 'filled' ? color : 'none'}
                      fillOpacity={renderMode === 'filled' ? 0.88 : 0}
                      stroke={renderMode === 'filled' ? 'rgba(255, 255, 255, 0.22)' : color}
                      strokeWidth={renderMode === 'filled' ? 0.8 : 1.75}
                    />
                  );
                })}

                {/* Spot Price Reference Line */}
                {spotPrice &&
                  spotPrice >= surfaceModel.strikes[0] &&
                  spotPrice <= surfaceModel.strikes[surfaceModel.strikes.length - 1] && (
                    <g>
                      <line
                        x1={surfaceModel.xScale(spotPrice)}
                        x2={surfaceModel.xScale(spotPrice)}
                        y1={PAD.t}
                        y2={PAD.t + INNER_H}
                        className="volsurf-spot-line"
                      />
                      <text
                        x={surfaceModel.xScale(spotPrice) + 5}
                        y={PAD.t + 14}
                        className="volsurf-spot-label"
                      >
                        SPOT {spotPrice.toLocaleString('en-IN')}
                      </text>
                    </g>
                  )}

                {/* Real Data Sample Nodes */}
                {surfaceModel.gridMatrix.map((row, yIdx) => {
                  if (surfaceModel.isSingleExpiry && yIdx > 0) return null;
                  const cy = surfaceModel.isSingleExpiry
                    ? PAD.t + INNER_H / 2
                    : surfaceModel.cellCenterY(yIdx);
                  return row.map((pt, xIdx) => {
                    if (!pt) return null;
                    const cx = surfaceModel.cellCenterX(xIdx);
                    return (
                      <circle
                        key={`${yIdx}-${xIdx}`}
                        cx={cx}
                        cy={cy}
                        r={pt.isAtm ? 3.5 : 2}
                        className={pt.isAtm ? 'volsurf-node-atm' : 'volsurf-node'}
                      />
                    );
                  });
                })}

                {/* Crosshair Overlay */}
                {hoveredCell && (
                  <g className="volsurf-crosshair">
                    <line
                      x1={surfaceModel.cellCenterX(hoveredCell.strikeIdx)}
                      x2={surfaceModel.cellCenterX(hoveredCell.strikeIdx)}
                      y1={PAD.t}
                      y2={PAD.t + INNER_H}
                    />
                    <line
                      x1={PAD.l}
                      x2={PAD.l + INNER_W}
                      y1={
                        surfaceModel.isSingleExpiry
                          ? PAD.t + INNER_H / 2
                          : surfaceModel.cellCenterY(hoveredCell.dteIdx)
                      }
                      y2={
                        surfaceModel.isSingleExpiry
                          ? PAD.t + INNER_H / 2
                          : surfaceModel.cellCenterY(hoveredCell.dteIdx)
                      }
                    />
                    <circle
                      cx={surfaceModel.cellCenterX(hoveredCell.strikeIdx)}
                      cy={
                        surfaceModel.isSingleExpiry
                          ? PAD.t + INNER_H / 2
                          : surfaceModel.cellCenterY(hoveredCell.dteIdx)
                      }
                      r={6}
                      className="volsurf-crosshair-ring"
                    />
                  </g>
                )}
              </g>

              {/* Plot Border */}
              <rect
                x={PAD.l}
                y={PAD.t}
                width={INNER_W}
                height={INNER_H}
                rx={4}
                fill="none"
                className="volsurf-plot-border"
              />

              {/* X-Axis (Strikes) */}
              <g className="volsurf-axis">
                {surfaceModel.strikes.map((strike, idx) => {
                  const step = Math.max(1, Math.ceil(surfaceModel.strikes.length / 8));
                  if (idx % step !== 0 && idx !== surfaceModel.strikes.length - 1) return null;
                  const x = surfaceModel.cellCenterX(idx);
                  return (
                    <g key={strike} transform={`translate(${x}, ${PAD.t + INNER_H})`}>
                      <line y1={0} y2={5} className="volsurf-tick" />
                      <text y={18} textAnchor="middle" className="volsurf-tick-label mono">
                        {strike}
                      </text>
                    </g>
                  );
                })}
                <text
                  x={PAD.l + INNER_W / 2}
                  y={SVG_H - 6}
                  textAnchor="middle"
                  className="volsurf-axis-title"
                >
                  Strike Price
                </text>
              </g>

              {/* Y-Axis (Expiry DTE) */}
              <g className="volsurf-axis">
                {surfaceModel.dtes.map((dte, idx) => {
                  if (surfaceModel.isSingleExpiry && idx > 0) return null;
                  const y = surfaceModel.isSingleExpiry
                    ? PAD.t + INNER_H / 2
                    : surfaceModel.cellCenterY(idx);
                  const label = surfaceModel.isSingleExpiry
                    ? surfaceModel.expiryLabels[0]
                    : `${dte}d`;
                  return (
                    <g key={`${dte}-${idx}`} transform={`translate(${PAD.l}, ${y})`}>
                      <line x1={-5} x2={0} className="volsurf-tick" />
                      <text x={-9} dy="0.32em" textAnchor="end" className="volsurf-tick-label mono">
                        {label.length > 10 ? `${dte}d` : label}
                      </text>
                    </g>
                  );
                })}
                <text
                  transform={`translate(16, ${PAD.t + INNER_H / 2}) rotate(-90)`}
                  textAnchor="middle"
                  className="volsurf-axis-title"
                >
                  Expiry (DTE)
                </text>
              </g>

              {/* Viridis IV Colorbar Legend */}
              <g transform={`translate(${PAD.l + INNER_W + 16}, ${PAD.t})`}>
                <rect
                  x={0}
                  y={0}
                  width={12}
                  height={INNER_H}
                  rx={3}
                  fill="url(#volsurf-viridis-legend)"
                  className="volsurf-plot-border"
                />
                <text x={18} y={8} className="volsurf-tick-label mono">
                  {surfaceModel.maxIv.toFixed(1)}%
                </text>
                <text x={18} y={INNER_H / 2} dy="0.32em" className="volsurf-tick-label mono">
                  {((surfaceModel.minIv + surfaceModel.maxIv) / 2).toFixed(1)}%
                </text>
                <text x={18} y={INNER_H} className="volsurf-tick-label mono">
                  {surfaceModel.minIv.toFixed(1)}%
                </text>
              </g>
            </svg>

            {/* Crosshair IV Smile Readout HUD */}
            {hoverDetails && (
              <div className="volsurf-hud-overlay">
                <div className="volsurf-hud-title">
                  {underlying} · Strike {hoverDetails.strike} · {hoverDetails.expiryLabel} ({hoverDetails.dte}D)
                </div>
                <div className="volsurf-hud-grid mono">
                  <span className="volsurf-hud-lbl">Implied Vol (IV):</span>
                  <span className="volsurf-hud-val" style={{ color: 'var(--accent-cyan)' }}>
                    {hoverDetails.iv.toFixed(2)}%
                  </span>

                  {hoverDetails.callIv !== null && (
                    <>
                      <span className="volsurf-hud-lbl">Call (CE) IV:</span>
                      <span className="volsurf-hud-val">{hoverDetails.callIv.toFixed(2)}%</span>
                    </>
                  )}

                  {hoverDetails.putIv !== null && (
                    <>
                      <span className="volsurf-hud-lbl">Put (PE) IV:</span>
                      <span className="volsurf-hud-val">{hoverDetails.putIv.toFixed(2)}%</span>
                    </>
                  )}

                  {hoverDetails.moneyness !== null && (
                    <>
                      <span className="volsurf-hud-lbl">Moneyness (K/S):</span>
                      <span className="volsurf-hud-val">{hoverDetails.moneyness.toFixed(3)}x</span>
                    </>
                  )}

                  {spotPrice !== null && (
                    <>
                      <span className="volsurf-hud-lbl">Spot Ref:</span>
                      <span className="volsurf-hud-val">{formatCurrency(spotPrice)}</span>
                    </>
                  )}
                </div>

                {smileSparkline && (
                  <div className="volsurf-smile-wrap">
                    <div className="volsurf-smile-lbl">IV Smile ({hoverDetails.dte}D)</div>
                    <svg
                      width={smileSparkline.W}
                      height={smileSparkline.H}
                      viewBox={`0 0 ${smileSparkline.W} ${smileSparkline.H}`}
                      className="volsurf-smile-svg"
                    >
                      <path d={smileSparkline.pathD} className="volsurf-smile-path" />
                      <circle
                        cx={smileSparkline.activeCx}
                        cy={smileSparkline.activeCy}
                        r={3.5}
                        className="volsurf-smile-dot"
                      />
                    </svg>
                  </div>
                )}
              </div>
            )}

            <div className="volsurf-hints">
              Hover surface for crosshair IV smile readout
            </div>
          </>
        )}
      </div>
    </div>
  );
};
