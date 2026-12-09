import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  Clock,
  GitBranch,
  Info,
  Play,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  fetchMarkovRegime,
  fetchMarkovTrajectory,
  simulateMarkovTrajectory,
  MarkovRegimeName,
  MarkovRegimeResponse,
  MarkovTrajectoryPoint,
  MarkovTrajectoryResponse,
} from '../../utils/api';
import { useTheme } from '../../context/ThemeContext';
import { getThemeToken } from '../../utils/themeHelper';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './MarkovRegimePanel.css';

interface MarkovRegimePanelProps {
  accountId?: string;
  sectionContext?: 'overview' | 'stress';
}

type HorizonYears = 3 | 5 | 10;
type MatrixMode = '1d' | '5d';

const REGIMES: MarkovRegimeName[] = ['Bull', 'Chop', 'Bear'];

const REGIME_CLASS: Record<MarkovRegimeName, string> = {
  Bull: 'bull',
  Chop: 'chop',
  Bear: 'bear',
};

const REGIME_HINT: Record<MarkovRegimeName, string> = {
  Bull: 'Low VIX · Positive Trend',
  Chop: 'Mean-Reverting · Elevated Noise',
  Bear: 'High VIX · Tail Stress',
};

export const MarkovRegimePanel: React.FC<MarkovRegimePanelProps> = ({
  accountId,
  sectionContext = 'overview',
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [regimeData, setRegimeData] = useState<MarkovRegimeResponse | null>(null);
  const [trajData, setTrajData] = useState<MarkovTrajectoryResponse | null>(null);
  const [loadingRegime, setLoadingRegime] = useState<boolean>(true);
  const [loadingTraj, setLoadingTraj] = useState<boolean>(true);
  const [resimulating, setResimulating] = useState<boolean>(false);

  const [matrixMode, setMatrixMode] = useState<MatrixMode>('1d');
  const [horizonYears, setHorizonYears] = useState<HorizonYears>(5);
  const [hoveredCell, setHoveredCell] = useState<{ fromIdx: number; toIdx: number } | null>(null);
  const [hoverMonthIdx, setHoverMonthIdx] = useState<number | null>(null);

  // Optional custom simulation inputs (shown on customize or when live portfolio is ₹0)
  const [customizeOpen, setCustomizeOpen] = useState<boolean>(false);
  const [customCorpus, setCustomCorpus] = useState<string>('');
  const [customSip, setCustomSip] = useState<string>('');
  const [customBeta, setCustomBeta] = useState<string>('');
  const [usingCustomParams, setUsingCustomParams] = useState<boolean>(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const xAxisRef = useRef<SVGGElement | null>(null);
  const yAxisRef = useRef<SVGGElement | null>(null);

  // Escape & outside-click dismissal for active tooltip / hovered cell
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoveredCell(null);
        setHoverMonthIdx(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setHoveredCell(null);
        setHoverMonthIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const loadRegime = useCallback(async (forceRefresh = false) => {
    setLoadingRegime(true);
    try {
      const res = await fetchMarkovRegime(10, forceRefresh);
      setRegimeData(res);
    } catch (err) {
      console.error('Failed to fetch Markov regime analysis:', err);
      setRegimeData(null);
    } finally {
      setLoadingRegime(false);
    }
  }, []);

  const buildCustomOverrides = useCallback(() => {
    if (!usingCustomParams) return {};
    const parsedCorpus = customCorpus.trim() !== '' ? Number(customCorpus) : undefined;
    const parsedSip = customSip.trim() !== '' ? Number(customSip) : undefined;
    const parsedBeta = customBeta.trim() !== '' ? Number(customBeta) : undefined;
    return {
      portfolio_value: Number.isFinite(parsedCorpus) && (parsedCorpus ?? -1) >= 0 ? parsedCorpus : undefined,
      monthly_sip: Number.isFinite(parsedSip) && (parsedSip ?? -1) >= 0 ? parsedSip : undefined,
      portfolio_beta:
        Number.isFinite(parsedBeta) && (parsedBeta ?? 0) >= 0.1 && (parsedBeta ?? 99) <= 3.0
          ? parsedBeta
          : undefined,
    };
  }, [usingCustomParams, customCorpus, customSip, customBeta]);

  const loadTrajectory = useCallback(
    async (horizon: HorizonYears, forcePost = false, seed?: number) => {
      if (forcePost) {
        setResimulating(true);
      } else {
        setLoadingTraj(true);
      }
      try {
        const overrides = buildCustomOverrides();
        const req = {
          account_id: accountId,
          horizon_years: horizon,
          n_paths: 500,
          ...overrides,
          ...(seed !== undefined ? { seed } : {}),
        };
        const res = forcePost ? await simulateMarkovTrajectory(req) : await fetchMarkovTrajectory(req);
        setTrajData(res);
        if (res && res.status === 'ok' && !usingCustomParams) {
          setCustomCorpus(String(Math.round(res.initial_portfolio_value || 0)));
          setCustomSip(String(Math.round(res.monthly_sip || 0)));
          setCustomBeta(String(Number((res.portfolio_beta || 1).toFixed(2))));
        }
      } catch (err) {
        console.error('Failed to simulate Markov trajectory:', err);
        setTrajData(null);
      } finally {
        setLoadingTraj(false);
        setResimulating(false);
      }
    },
    [accountId, buildCustomOverrides, usingCustomParams]
  );

  useEffect(() => {
    loadRegime(false);
  }, [loadRegime]);

  useEffect(() => {
    loadTrajectory(horizonYears, false);
  }, [loadTrajectory, horizonYears]);

  const handleHorizonChange = (h: HorizonYears) => {
    setHorizonYears(h);
    setHoverMonthIdx(null);
  };

  const handleLiveResimulate = () => {
    const freshSeed = Math.floor(Date.now() % 1000000);
    loadTrajectory(horizonYears, true, freshSeed);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCorpus = customCorpus.trim() !== '' ? Number(customCorpus) : undefined;
    const parsedSip = customSip.trim() !== '' ? Number(customSip) : undefined;
    const parsedBeta = customBeta.trim() !== '' ? Number(customBeta) : undefined;
    setUsingCustomParams(true);
    setResimulating(true);
    simulateMarkovTrajectory({
      account_id: accountId,
      horizon_years: horizonYears,
      n_paths: 500,
      portfolio_value: Number.isFinite(parsedCorpus) && (parsedCorpus ?? -1) >= 0 ? parsedCorpus : undefined,
      monthly_sip: Number.isFinite(parsedSip) && (parsedSip ?? -1) >= 0 ? parsedSip : undefined,
      portfolio_beta:
        Number.isFinite(parsedBeta) && (parsedBeta ?? 0) >= 0.1 && (parsedBeta ?? 99) <= 3.0
          ? parsedBeta
          : undefined,
      seed: Math.floor(Date.now() % 1000000),
    })
      .then((res) => {
        if (res) setTrajData(res);
      })
      .finally(() => setResimulating(false));
  };

  const handleResetToLive = () => {
    setUsingCustomParams(false);
    setCustomizeOpen(false);
    setHoverMonthIdx(null);
    fetchMarkovTrajectory({
      account_id: accountId,
      horizon_years: horizonYears,
      n_paths: 500,
      force_refresh: true,
    }).then((res) => {
      if (res) {
        setTrajData(res);
        setCustomCorpus(String(Math.round(res.initial_portfolio_value || 0)));
        setCustomSip(String(Math.round(res.monthly_sip || 0)));
        setCustomBeta(String(Number((res.portfolio_beta || 1).toFixed(2))));
      }
    });
  };

  // Theme-resolved palette for D3 SVGs
  const palette = useMemo(() => {
    const profit = getThemeToken('--profit-green', isLight ? '#047857' : '#10b981');
    const amber = getThemeToken('--accent-amber', isLight ? '#92400e' : '#f59e0b');
    const loss = getThemeToken('--loss-red', isLight ? '#b91c1c' : '#fb7185');
    const cyan = getThemeToken('--accent-cyan', isLight ? '#1d4ed8' : '#22d3ee');
    const accent = getThemeToken('--accent', isLight ? '#1d4ed8' : '#818cf8');
    const textPrimary = getThemeToken('--text-primary', isLight ? '#0f172a' : '#f1f5f9');
    const textMuted = getThemeToken('--text-muted', isLight ? '#475569' : '#94a3b8');
    const borderSubtle = getThemeToken('--border-subtle', isLight ? '#e2e8f0' : 'rgba(255,255,255,0.08)');
    const surfaceBg = getThemeToken('--bg-section', isLight ? '#f8fafc' : '#0f1524');
    return { profit, amber, loss, cyan, accent, textPrimary, textMuted, borderSubtle, surfaceBg };
  }, [theme, isLight]);

  // ── D3 3x3 Heatmap Scales & Interpolators ───────────────────────────────
  const activeMatrix = useMemo(() => {
    if (!regimeData || regimeData.status !== 'ok') return null;
    return matrixMode === '1d' ? regimeData.transition_matrix : regimeData.transition_matrix_5d;
  }, [regimeData, matrixMode]);

  const heatmapGeometry = useMemo(() => {
    const margin = { top: 34, right: 14, bottom: 16, left: 66 };
    const size = 246;
    const band = d3.scaleBand<string>().domain(REGIMES).range([0, size]).padding(0.08);
    const colBaseColors: Record<MarkovRegimeName, string> = {
      Bull: palette.profit,
      Chop: palette.amber,
      Bear: palette.loss,
    };
    const lowColor = isLight ? '#f1f5f9' : '#162033';
    const interpolators = REGIMES.map((r) => d3.interpolateRgb(lowColor, colBaseColors[r]));
    return { margin, size, band, interpolators, totalW: margin.left + size + margin.right, totalH: margin.top + size + margin.bottom };
  }, [palette, isLight]);

  // ── D3 MCMC Fan Chart Scales & Path Generators ──────────────────────────
  const fanChartGeometry = useMemo(() => {
    const pts = trajData?.trajectory || [];
    if (!pts.length) return null;

    const width = 860;
    const height = 310;
    const margin = { top: 16, right: 24, bottom: 30, left: 68 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const maxMonth = pts[pts.length - 1].month;
    const maxVal = d3.max(pts, (d) => Math.max(d.p90, d.invested)) || 1;
    const minVal = d3.min(pts, (d) => Math.min(d.p10, d.invested)) || 0;

    const xScale = d3.scaleLinear().domain([0, maxMonth]).range([0, innerW]);
    const yScale = d3
      .scaleLinear()
      .domain([Math.max(0, minVal * 0.9), maxVal * 1.06])
      .nice()
      .range([innerH, 0]);

    const areaOuter = d3
      .area<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y0((d) => yScale(d.p10))
      .y1((d) => yScale(d.p90))
      .curve(d3.curveMonotoneX);

    const areaInner = d3
      .area<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y0((d) => yScale(d.p25))
      .y1((d) => yScale(d.p75))
      .curve(d3.curveMonotoneX);

    const lineP50 = d3
      .line<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y((d) => yScale(d.p50))
      .curve(d3.curveMonotoneX);

    const lineP90 = d3
      .line<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y((d) => yScale(d.p90))
      .curve(d3.curveMonotoneX);

    const lineP10 = d3
      .line<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y((d) => yScale(d.p10))
      .curve(d3.curveMonotoneX);

    const lineInvested = d3
      .line<MarkovTrajectoryPoint>()
      .x((d) => xScale(d.month))
      .y((d) => yScale(d.invested))
      .curve(d3.curveMonotoneX);

    return {
      width,
      height,
      margin,
      innerW,
      innerH,
      maxMonth,
      xScale,
      yScale,
      outerPath: areaOuter(pts) || '',
      innerPath: areaInner(pts) || '',
      p50Path: lineP50(pts) || '',
      p90Path: lineP90(pts) || '',
      p10Path: lineP10(pts) || '',
      investedPath: lineInvested(pts) || '',
      yTicks: yScale.ticks(5),
    };
  }, [trajData]);

  // Render D3 axis ticks cleanly via d3.select
  useEffect(() => {
    if (!fanChartGeometry) return;
    const { xScale, yScale, maxMonth } = fanChartGeometry;

    if (xAxisRef.current) {
      const stepMonths = maxMonth <= 36 ? 6 : maxMonth <= 60 ? 12 : 24;
      const tickVals: number[] = [];
      for (let m = 0; m <= maxMonth; m += stepMonths) tickVals.push(m);
      if (tickVals[tickVals.length - 1] !== maxMonth) tickVals.push(maxMonth);

      const xAxis = d3
        .axisBottom(xScale)
        .tickValues(tickVals)
        .tickSizeOuter(0)
        .tickFormat((v) => {
          const m = Number(v);
          if (m === 0) return 'Now';
          return m % 12 === 0 ? `${m / 12}Y` : `${m}M`;
        });

      const sel = d3.select(xAxisRef.current);
      sel.call(xAxis as any);
      sel.selectAll('path, line').attr('stroke', palette.borderSubtle);
      sel
        .selectAll('text')
        .attr('fill', palette.textMuted)
        .style('font-family', 'var(--font-mono)')
        .style('font-size', '10.5px');
    }

    if (yAxisRef.current) {
      const yAxis = d3
        .axisLeft(yScale)
        .ticks(5)
        .tickSizeOuter(0)
        .tickFormat((v) => formatCompactCurrency(Number(v)));

      const sel = d3.select(yAxisRef.current);
      sel.call(yAxis as any);
      sel.selectAll('path, line').attr('stroke', 'transparent');
      sel
        .selectAll('text')
        .attr('fill', palette.textMuted)
        .style('font-family', 'var(--font-mono)')
        .style('font-size', '10.5px');
    }
  }, [fanChartGeometry, palette]);

  const handleFanMouseMove = (e: React.MouseEvent<SVGRectElement>) => {
    if (!fanChartGeometry || !trajData?.trajectory?.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * fanChartGeometry.innerW;
    const approxMonth = fanChartGeometry.xScale.invert(relX);
    const bisect = d3.bisector<MarkovTrajectoryPoint, number>((d) => d.month).left;
    const pts = trajData.trajectory;
    let idx = bisect(pts, approxMonth);
    if (idx >= pts.length) idx = pts.length - 1;
    if (idx > 0 && Math.abs(pts[idx - 1].month - approxMonth) < Math.abs(pts[idx].month - approxMonth)) {
      idx = idx - 1;
    }
    setHoverMonthIdx(idx);
  };

  const hoveredPoint =
    hoverMonthIdx !== null && trajData?.trajectory?.[hoverMonthIdx] ? trajData.trajectory[hoverMonthIdx] : null;

  const currentRegime = regimeData?.current_regime || 'Chop';
  const currentRegimeClass = REGIME_CLASS[currentRegime];

  const renderRegimeModule = (
    <div className="markov-hmm-grid">
      {/* Left: D3 3x3 Regime Transition Heatmap */}
      <div className="markov-card">
        <div className="markov-card-head">
          <h4
            className="markov-card-title"
            data-tooltip="Empirical transition probabilities P(Next | Current) derived from Baum-Welch 3-state HMM classification on daily Nifty 50 and India VIX."
          >
            <GitBranch size={14} color={palette.cyan} />
            3×3 Regime Transition Matrix
          </h4>
          <div className="markov-segmented" role="tablist" aria-label="Transition horizon">
            <button
              type="button"
              role="tab"
              aria-selected={matrixMode === '1d'}
              className={`markov-seg-btn ${matrixMode === '1d' ? 'active' : ''}`}
              onClick={() => setMatrixMode('1d')}
              data-tooltip="Single-day empirical Markov transition matrix P"
            >
              1-Day (P)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={matrixMode === '5d'}
              className={`markov-seg-btn ${matrixMode === '5d' ? 'active' : ''}`}
              onClick={() => setMatrixMode('5d')}
              data-tooltip="5-trading-day Chapman-Kolmogorov matrix P^5"
            >
              5-Day (P⁵)
            </button>
          </div>
        </div>

        {loadingRegime ? (
          <div className="markov-unavailable-box">
            <RefreshCw size={16} className="markov-spin" />
            <span>Fitting 3-state Gaussian HMM over ^NSEI &amp; ^INDIAVIX...</span>
          </div>
        ) : !regimeData || regimeData.status !== 'ok' || !activeMatrix ? (
          <div className="markov-unavailable-box">
            <AlertTriangle size={16} color={palette.amber} />
            <span>
              {regimeData?.error || 'Live ^NSEI / ^INDIAVIX history unavailable. Zero synthetic fallback applied.'}
            </span>
          </div>
        ) : (
          <div className="markov-heatmap-wrap">
            <svg
              className="markov-heatmap-svg"
              viewBox={`0 0 ${heatmapGeometry.totalW} ${heatmapGeometry.totalH}`}
              role="img"
              aria-label="3 by 3 Markov Regime Transition Heatmap"
              onMouseLeave={() => setHoveredCell(null)}
            >
              <g transform={`translate(${heatmapGeometry.margin.left},${heatmapGeometry.margin.top})`}>
                {/* Column headers (To state) */}
                {REGIMES.map((colName, cIdx) => {
                  const xPos = (heatmapGeometry.band(colName) || 0) + heatmapGeometry.band.bandwidth() / 2;
                  const activeCol = hoveredCell?.toIdx === cIdx;
                  return (
                    <text
                      key={`col-${colName}`}
                      x={xPos}
                      y={-12}
                      textAnchor="middle"
                      fill={activeCol ? palette.cyan : palette.textPrimary}
                      fontSize="11"
                      fontWeight={activeCol ? 800 : 700}
                      fontFamily="var(--font-mono)"
                    >
                      To {colName}
                    </text>
                  );
                })}

                {/* Row headers (From state) */}
                {REGIMES.map((rowName, rIdx) => {
                  const yPos = (heatmapGeometry.band(rowName) || 0) + heatmapGeometry.band.bandwidth() / 2;
                  const activeRow = hoveredCell?.fromIdx === rIdx;
                  return (
                    <text
                      key={`row-${rowName}`}
                      x={-10}
                      y={yPos + 4}
                      textAnchor="end"
                      fill={activeRow ? palette.cyan : palette.textPrimary}
                      fontSize="11"
                      fontWeight={activeRow ? 800 : 700}
                      fontFamily="var(--font-mono)"
                    >
                      {rowName}
                    </text>
                  );
                })}

                {/* Heatmap Cells */}
                {REGIMES.map((fromName, rIdx) =>
                  REGIMES.map((toName, cIdx) => {
                    const prob = activeMatrix[rIdx]?.[cIdx] ?? 0;
                    const count = regimeData.transition_counts?.[rIdx]?.[cIdx] ?? 0;
                    const x = heatmapGeometry.band(toName) || 0;
                    const y = heatmapGeometry.band(fromName) || 0;
                    const bw = heatmapGeometry.band.bandwidth();
                    const fill = heatmapGeometry.interpolators[cIdx](Math.min(1, Math.max(0.04, prob)));
                    const isHovered = hoveredCell?.fromIdx === rIdx && hoveredCell?.toIdx === cIdx;
                    const highSat = prob >= 0.42;
                    const darkTextOnBright = highSat && cIdx !== 2;
                    const cellInk = darkTextOnBright ? '#090d16' : highSat ? '#ffffff' : palette.textPrimary;
                    const subInk = darkTextOnBright ? 'rgba(9,13,22,0.82)' : highSat ? 'rgba(255,255,255,0.88)' : palette.textMuted;

                    return (
                      <g
                        key={`cell-${rIdx}-${cIdx}`}
                        transform={`translate(${x},${y})`}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredCell({ fromIdx: rIdx, toIdx: cIdx })}
                        onClick={() => setHoveredCell({ fromIdx: rIdx, toIdx: cIdx })}
                      >
                        <rect
                          width={bw}
                          height={bw}
                          rx={7}
                          fill={fill}
                          stroke={isHovered ? palette.cyan : palette.borderSubtle}
                          strokeWidth={isHovered ? 2.2 : 1}
                        />
                        <text
                          x={bw / 2}
                          y={matrixMode === '1d' ? bw / 2 - 2 : bw / 2 + 4}
                          textAnchor="middle"
                          fill={cellInk}
                          fontSize="13.5"
                          fontWeight={800}
                          fontFamily="var(--font-mono)"
                        >
                          {(prob * 100).toFixed(1)}%
                        </text>
                        {matrixMode === '1d' && (
                          <text
                            x={bw / 2}
                            y={bw / 2 + 15}
                            textAnchor="middle"
                            fill={subInk}
                            fontSize="9.5"
                            fontWeight={600}
                            fontFamily="var(--font-mono)"
                          >
                            n={count}
                          </text>
                        )}
                      </g>
                    );
                  })
                )}
              </g>
            </svg>

            <div className="markov-cell-readout">
              {hoveredCell ? (
                <>
                  <span>
                    <strong className="mono">
                      {matrixMode === '1d' ? 'P' : 'P⁵'}({REGIMES[hoveredCell.fromIdx]} →{' '}
                      {REGIMES[hoveredCell.toIdx]})
                    </strong>{' '}
                    ={' '}
                    <strong className="mono" style={{ color: palette.cyan }}>
                      {((activeMatrix[hoveredCell.fromIdx]?.[hoveredCell.toIdx] ?? 0) * 100).toFixed(2)}%
                    </strong>
                  </span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {matrixMode === '1d'
                      ? `${regimeData.transition_counts?.[hoveredCell.fromIdx]?.[hoveredCell.toIdx] ?? 0} observed daily transitions`
                      : '5-session horizon Markov odds'}
                  </span>
                </>
              ) : (
                <>
                  <span>Hover or tap any matrix cell to inspect transition probability</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {regimeData.em_converged ? 'EM Converged' : 'EM Fitted'} · {regimeData.em_iterations} iters
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Current State Posterior Bars + Duration & Stationary Cards */}
      <div className="markov-right-stack">
        <div className="markov-card">
          <div className="markov-card-head">
            <h4
              className="markov-card-title"
              data-tooltip="Forward-backward HMM posterior probability for the latest aligned Nifty 50 + India VIX session, plus 1-day and 5-day ahead Markov forecasts."
            >
              <Activity size={14} color={palette.cyan} />
              Current Regime Posteriors &amp; Forward Odds
            </h4>
            {regimeData?.as_of_date && (
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                As of {regimeData.as_of_date}
              </span>
            )}
          </div>

          {regimeData?.status === 'ok' && regimeData.current_probabilities ? (
            <>
              <div className="markov-prob-list">
                {REGIMES.map((name) => {
                  const cls = REGIME_CLASS[name];
                  const prob = Math.max(0, Math.min(1, regimeData.current_probabilities?.[name] ?? 0));
                  return (
                    <div key={name} className="markov-prob-row">
                      <div className="markov-prob-meta">
                        <span className="markov-prob-name">
                          <span className={`markov-dot ${cls}`} />
                          {name}
                          <span style={{ fontWeight: 500, fontSize: '11px', color: 'var(--text-muted)' }}>
                            ({REGIME_HINT[name]})
                          </span>
                        </span>
                        <span className="mono" style={{ fontWeight: 800, fontSize: '12.5px' }}>
                          {(prob * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="markov-prob-track" role="progressbar" aria-valuenow={Math.round(prob * 100)} aria-valuemin={0} aria-valuemax={100}>
                        <div
                          className={`markov-prob-fill ${cls}`}
                          style={{ transform: `scaleX(${Math.max(prob, 0.008)})` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="markov-forecast-strip">
                <div className="markov-forecast-box">
                  <span className="markov-forecast-lbl">1-Day Forecast (γ·P)</span>
                  <div className="markov-forecast-vals">
                    <span style={{ color: palette.profit }}>
                      Bull {((regimeData.forecast_1d?.Bull ?? 0) * 100).toFixed(1)}%
                    </span>
                    <span style={{ color: palette.amber }}>
                      Chop {((regimeData.forecast_1d?.Chop ?? 0) * 100).toFixed(1)}%
                    </span>
                    <span style={{ color: palette.loss }}>
                      Bear {((regimeData.forecast_1d?.Bear ?? 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="markov-forecast-box">
                  <span className="markov-forecast-lbl">5-Day Forecast (γ·P⁵)</span>
                  <div className="markov-forecast-vals">
                    <span style={{ color: palette.profit }}>
                      Bull {((regimeData.forecast_5d?.Bull ?? 0) * 100).toFixed(1)}%
                    </span>
                    <span style={{ color: palette.amber }}>
                      Chop {((regimeData.forecast_5d?.Chop ?? 0) * 100).toFixed(1)}%
                    </span>
                    <span style={{ color: palette.loss }}>
                      Bear {((regimeData.forecast_5d?.Bear ?? 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>

              {regimeData.recent_timeline && regimeData.recent_timeline.length > 0 && (
                <div className="markov-ribbon-wrap">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    <span>Trailing {regimeData.recent_timeline.length}-Session Regime Ribbon</span>
                    <span className="mono">
                      {regimeData.recent_timeline[0].date} → {regimeData.recent_timeline[regimeData.recent_timeline.length - 1].date}
                    </span>
                  </div>
                  <div className="markov-ribbon-bar" aria-label="Recent 180 trading session Markov regime ribbon">
                    {regimeData.recent_timeline.map((pt) => (
                      <span
                        key={pt.date}
                        className={`markov-ribbon-seg ${REGIME_CLASS[pt.regime]}`}
                        title={`${pt.date}: ${pt.regime} · Nifty ${pt.nifty_close.toLocaleString('en-IN')} · VIX ${pt.vix_close}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Awaiting aligned ^NSEI &amp; ^INDIAVIX history.
            </div>
          )}
        </div>

        {/* Duration & Stationary Odds Cards */}
        <div className="markov-duration-grid">
          {(regimeData?.regime_profiles || []).map((prof) => {
            const cls = REGIME_CLASS[prof.regime];
            const isCurrent = prof.regime === currentRegime;
            return (
              <div
                key={prof.regime}
                className={`markov-state-card ${isCurrent ? 'is-current' : ''}`}
                data-tooltip={`Expected regime duration = 1 / (1 - P_${prof.regime},${prof.regime}). Stationary π represents long-run equilibrium occupancy.`}
              >
                <div className="markov-state-head">
                  <span className="markov-state-title">
                    <span className={`markov-dot ${cls}`} />
                    {prof.regime}
                  </span>
                  <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    {prof.days_count}d ({prof.historical_pct}%)
                  </span>
                </div>
                <div className="markov-state-share" title={`Historical occupancy: ${prof.historical_pct}% (${prof.days_count} sessions)`}>
                  <div className="markov-prob-track markov-state-track">
                    <div
                      className={`markov-prob-fill ${cls}`}
                      style={{ transform: `scaleX(${Math.max(Math.min((prof.historical_pct || 0) / 100, 1), 0.02)})` }}
                    />
                  </div>
                </div>
                <div className="markov-state-metrics">
                  <div className="markov-mini-stat">
                    <span className="markov-mini-lbl">Exp. Duration</span>
                    <span className="markov-mini-val">
                      <Clock size={11} style={{ marginRight: 4, verticalAlign: '-1px', opacity: 0.7 }} />
                      {prof.expected_duration_days}d
                    </span>
                  </div>
                  <div className="markov-mini-stat">
                    <span className="markov-mini-lbl">Stationary π</span>
                    <span className="markov-mini-val">{prof.stationary_prob_pct.toFixed(1)}%</span>
                  </div>
                  <div className="markov-mini-stat">
                    <span className="markov-mini-lbl">Ann. Return</span>
                    <span
                      className="markov-mini-val"
                      style={{ color: prof.annualized_return_pct >= 0 ? palette.profit : palette.loss }}
                    >
                      {prof.annualized_return_pct >= 0 ? '+' : ''}
                      {prof.annualized_return_pct}%
                    </span>
                  </div>
                  <div className="markov-mini-stat">
                    <span className="markov-mini-lbl">Mean VIX</span>
                    <span className="markov-mini-val">{prof.mean_vix.toFixed(1)}</span>
                  </div>
                </div>
                <div className="markov-state-foot">
                  <span>Vol {prof.annualized_vol_pct}%</span>
                  <span>Win {prof.win_rate_pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderMcmcModule = (
    <div className="markov-card">
      <div className="markov-card-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <h4
            className="markov-card-title"
            data-tooltip="Simulates N=500 forward portfolio paths stepping daily via Markov transition matrix P and resampling real historical ^NSEI regime returns scaled by portfolio beta."
          >
            <TrendingUp size={14} color={palette.profit} />
            Markov-Switching Monte Carlo Fan Chart (N=500 Paths)
          </h4>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Bootstrapped from real ^NSEI / ^INDIAVIX empirical regime pools ·{' '}
            {trajData?.status === 'ok'
              ? `Corpus ${formatCompactCurrency(trajData.initial_portfolio_value)} · SIP ${formatCompactCurrency(trajData.monthly_sip)}/mo · β=${trajData.portfolio_beta.toFixed(2)}`
              : 'Configure live or custom simulation parameters'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="markov-segmented" role="group" aria-label="Simulation Horizon">
            {([3, 5, 10] as HorizonYears[]).map((h) => (
              <button
                key={h}
                type="button"
                className={`markov-seg-btn ${horizonYears === h ? 'active' : ''}`}
                onClick={() => handleHorizonChange(h)}
              >
                {h}Y
              </button>
            ))}
          </div>

          <button
            type="button"
            className="markov-btn"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            data-tooltip="Override portfolio capital, monthly SIP, or portfolio beta for what-if regime stress testing"
          >
            <SlidersHorizontal size={13} />
            Inputs
          </button>

          <button
            type="button"
            className="markov-btn markov-btn-primary"
            onClick={handleLiveResimulate}
            disabled={resimulating || loadingTraj}
            data-tooltip="Draw a fresh 500-path Markov Monte Carlo ensemble from the empirical regime pools"
          >
            <RefreshCw size={13} className={resimulating ? 'markov-spin' : ''} />
            {resimulating ? 'Simulating…' : 'Live Re-simulate'}
          </button>
        </div>
      </div>

      {(customizeOpen || trajData?.status === 'PORTFOLIO_EMPTY') && (
        <form className="markov-custom-form" onSubmit={handleApplyCustom}>
          {trajData?.status === 'PORTFOLIO_EMPTY' && !usingCustomParams && (
            <div style={{ width: '100%', fontSize: '12px', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Info size={14} />
              <span>{trajData.message}</span>
            </div>
          )}
          <div className="markov-input-field">
            <label htmlFor="mk-corpus">Initial Corpus (₹)</label>
            <input
              id="mk-corpus"
              type="number"
              min="0"
              step="10000"
              placeholder="e.g. 1000000"
              value={customCorpus}
              onChange={(e) => setCustomCorpus(e.target.value)}
            />
          </div>
          <div className="markov-input-field">
            <label htmlFor="mk-sip">Monthly SIP (₹)</label>
            <input
              id="mk-sip"
              type="number"
              min="0"
              step="1000"
              placeholder="e.g. 25000"
              value={customSip}
              onChange={(e) => setCustomSip(e.target.value)}
            />
          </div>
          <div className="markov-input-field">
            <label htmlFor="mk-beta">Portfolio Beta (β)</label>
            <input
              id="mk-beta"
              type="number"
              min="0.1"
              max="3.0"
              step="0.05"
              placeholder="e.g. 1.00"
              value={customBeta}
              onChange={(e) => setCustomBeta(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="markov-btn markov-btn-primary" disabled={resimulating}>
              <Play size={13} />
              Run Simulation
            </button>
            {usingCustomParams && (
              <button type="button" className="markov-btn" onClick={handleResetToLive}>
                Reset to Live Vault
              </button>
            )}
          </div>
        </form>
      )}

      {loadingTraj && !trajData ? (
        <div className="markov-unavailable-box">
          <RefreshCw size={16} className="markov-spin" />
          <span>Running 500-path Markov-switching Monte Carlo simulation...</span>
        </div>
      ) : trajData?.status === 'DATA_UNAVAILABLE' ? (
        <div className="markov-unavailable-box">
          <AlertTriangle size={16} color={palette.amber} />
          <span>{trajData.error || 'Historical Nifty/VIX regime pools unavailable for MCMC.'}</span>
        </div>
      ) : trajData?.status === 'ok' && trajData.summary && trajData.drawdown_stats ? (
        <>
          {/* KPI Summary Strip */}
          <div className="markov-kpi-strip">
            <div className="markov-kpi-box">
              <span className="markov-kpi-lbl">Median {horizonYears}Y Corpus (P50)</span>
              <span className="markov-kpi-val" style={{ color: palette.cyan }}>
                {formatCompactCurrency(trajData.summary.terminal_p50)}
              </span>
              <span className="markov-kpi-sub">
                P10 {formatCompactCurrency(trajData.summary.terminal_p10)} · P90{' '}
                {formatCompactCurrency(trajData.summary.terminal_p90)}
              </span>
            </div>

            <div className="markov-kpi-box">
              <span className="markov-kpi-lbl">Median CAGR / XIRR</span>
              <span className="markov-kpi-val" style={{ color: palette.profit }}>
                {trajData.summary.median_cagr_pct.toFixed(1)}%
              </span>
              <span className="markov-kpi-sub">
                XIRR {trajData.summary.median_xirr_pct.toFixed(1)}% · {trajData.summary.median_wealth_multiple.toFixed(2)}x invested
              </span>
            </div>

            <div className="markov-kpi-box">
              <span className="markov-kpi-lbl">Simulated Regime Occupancy</span>
              <div className="markov-occupancy-bar" aria-label="Simulated regime occupancy bar">
                {REGIMES.map((r) => {
                  const pct = trajData.summary?.regime_occupancy_pct?.[r] ?? 0;
                  const bg = r === 'Bull' ? palette.profit : r === 'Chop' ? palette.amber : palette.loss;
                  return (
                    <div
                      key={r}
                      className="markov-occupancy-seg"
                      style={{ flex: `${Math.max(pct, 0.5)} 1 0%`, background: bg }}
                      title={`${r}: ${pct.toFixed(1)}%`}
                    />
                  );
                })}
              </div>
              <span className="markov-kpi-sub">
                B {trajData.summary.regime_occupancy_pct.Bull.toFixed(0)}% · C{' '}
                {trajData.summary.regime_occupancy_pct.Chop.toFixed(0)}% · Bear{' '}
                {trajData.summary.regime_occupancy_pct.Bear.toFixed(0)}%
              </span>
            </div>

            <div className="markov-kpi-box">
              <span className="markov-kpi-lbl">Path Max Drawdown (VaR / CVaR)</span>
              <span className="markov-kpi-val" style={{ color: palette.loss }}>
                {trajData.drawdown_stats.var_95_drawdown_pct.toFixed(1)}%
              </span>
              <span className="markov-kpi-sub">
                Med {trajData.drawdown_stats.median_max_drawdown_pct.toFixed(1)}% · CVaR95{' '}
                {trajData.drawdown_stats.cvar_95_drawdown_pct.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Interactive D3 Fan Chart */}
          {fanChartGeometry && (
            <div className="markov-chart-container">
              <svg
                className="markov-fan-svg"
                viewBox={`0 0 ${fanChartGeometry.width} ${fanChartGeometry.height}`}
                role="img"
                aria-label="Markov Monte Carlo Percentile Fan Chart"
              >
                <defs>
                  <linearGradient id="mk-outer-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.cyan} stopOpacity={isLight ? 0.16 : 0.22} />
                    <stop offset="100%" stopColor={palette.cyan} stopOpacity={isLight ? 0.04 : 0.05} />
                  </linearGradient>
                  <linearGradient id="mk-inner-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.profit} stopOpacity={isLight ? 0.24 : 0.30} />
                    <stop offset="100%" stopColor={palette.cyan} stopOpacity={isLight ? 0.10 : 0.14} />
                  </linearGradient>
                </defs>

                <g transform={`translate(${fanChartGeometry.margin.left},${fanChartGeometry.margin.top})`}>
                  {/* Horizontal Gridlines */}
                  {fanChartGeometry.yTicks.map((t) => (
                    <line
                      key={`grid-${t}`}
                      x1={0}
                      x2={fanChartGeometry.innerW}
                      y1={fanChartGeometry.yScale(t)}
                      y2={fanChartGeometry.yScale(t)}
                      stroke={palette.borderSubtle}
                      strokeDasharray="3 3"
                    />
                  ))}

                  {/* Shaded Bands: P10-P90 then P25-P75 */}
                  <path d={fanChartGeometry.outerPath} fill="url(#mk-outer-grad)" />
                  <path d={fanChartGeometry.innerPath} fill="url(#mk-inner-grad)" />

                  {/* Boundary & Invested Lines */}
                  <path
                    d={fanChartGeometry.p90Path}
                    fill="none"
                    stroke={palette.profit}
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                    opacity={0.75}
                  />
                  <path
                    d={fanChartGeometry.p10Path}
                    fill="none"
                    stroke={palette.loss}
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                    opacity={0.75}
                  />
                  <path
                    d={fanChartGeometry.investedPath}
                    fill="none"
                    stroke={palette.textMuted}
                    strokeWidth={1.5}
                    strokeDasharray="6 4"
                    opacity={0.85}
                  />

                  {/* Median P50 Path */}
                  <path
                    d={fanChartGeometry.p50Path}
                    fill="none"
                    stroke={palette.cyan}
                    strokeWidth={2.6}
                  />

                  {/* D3 Managed Axes */}
                  <g
                    ref={xAxisRef}
                    transform={`translate(0,${fanChartGeometry.innerH})`}
                  />
                  <g ref={yAxisRef} />

                  {/* Hover Crosshair & Dots */}
                  {hoveredPoint && (
                    <g>
                      <line
                        x1={fanChartGeometry.xScale(hoveredPoint.month)}
                        x2={fanChartGeometry.xScale(hoveredPoint.month)}
                        y1={0}
                        y2={fanChartGeometry.innerH}
                        stroke={palette.cyan}
                        strokeWidth={1.2}
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={fanChartGeometry.xScale(hoveredPoint.month)}
                        cy={fanChartGeometry.yScale(hoveredPoint.p90)}
                        r={3.5}
                        fill={palette.profit}
                      />
                      <circle
                        cx={fanChartGeometry.xScale(hoveredPoint.month)}
                        cy={fanChartGeometry.yScale(hoveredPoint.p50)}
                        r={5}
                        fill={palette.cyan}
                        stroke={palette.surfaceBg}
                        strokeWidth={2}
                      />
                      <circle
                        cx={fanChartGeometry.xScale(hoveredPoint.month)}
                        cy={fanChartGeometry.yScale(hoveredPoint.p10)}
                        r={3.5}
                        fill={palette.loss}
                      />
                    </g>
                  )}

                  {/* Interactive Pointer Overlay */}
                  <rect
                    width={fanChartGeometry.innerW}
                    height={fanChartGeometry.innerH}
                    fill="transparent"
                    style={{ cursor: 'crosshair' }}
                    onMouseMove={handleFanMouseMove}
                    onMouseLeave={() => setHoverMonthIdx(null)}
                  />
                </g>
              </svg>

              {hoveredPoint && (
                <div
                  className="markov-fan-tooltip"
                  style={{
                    left:
                      hoveredPoint.month > (fanChartGeometry.maxMonth * 0.62)
                        ? '16px'
                        : 'auto',
                    right:
                      hoveredPoint.month > (fanChartGeometry.maxMonth * 0.62)
                        ? 'auto'
                        : '16px',
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: 4, color: palette.cyan }} className="mono">
                    Month {hoveredPoint.month} ({hoveredPoint.date})
                  </div>
                  <div className="markov-tt-row" style={{ color: palette.profit }}>
                    <span>P90 (Optimistic)</span>
                    <strong>{formatCurrency(hoveredPoint.p90, 0)}</strong>
                  </div>
                  <div className="markov-tt-row">
                    <span>P75</span>
                    <span>{formatCurrency(hoveredPoint.p75, 0)}</span>
                  </div>
                  <div className="markov-tt-row" style={{ color: palette.cyan, fontWeight: 800 }}>
                    <span>P50 (Median)</span>
                    <strong>{formatCurrency(hoveredPoint.p50, 0)}</strong>
                  </div>
                  <div className="markov-tt-row">
                    <span>P25</span>
                    <span>{formatCurrency(hoveredPoint.p25, 0)}</span>
                  </div>
                  <div className="markov-tt-row" style={{ color: palette.loss }}>
                    <span>P10 (Downside)</span>
                    <strong>{formatCurrency(hoveredPoint.p10, 0)}</strong>
                  </div>
                  <div className="markov-tt-row" style={{ color: palette.textMuted, borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 4 }}>
                    <span>Invested</span>
                    <span>{formatCurrency(hoveredPoint.invested, 0)}</span>
                  </div>
                </div>
              )}

              <div className="markov-legend-row">
                <div className="markov-legend-items">
                  <span className="markov-legend-item">
                    <span className="markov-swatch" style={{ background: palette.cyan, height: 3 }} />
                    P50 Median
                  </span>
                  <span className="markov-legend-item">
                    <span className="markov-swatch" style={{ background: palette.profit, opacity: 0.35 }} />
                    P25–P75 Core Band
                  </span>
                  <span className="markov-legend-item">
                    <span className="markov-swatch" style={{ background: palette.cyan, opacity: 0.22 }} />
                    P10–P90 Outer Cone
                  </span>
                  <span className="markov-legend-item">
                    <span className="markov-swatch" style={{ borderTop: `2px dashed ${palette.textMuted}`, height: 0 }} />
                    Invested Capital
                  </span>
                </div>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Loss Prob: {trajData.summary.prob_loss_pct.toFixed(1)}% · Terminal VaR95:{' '}
                  {formatCompactCurrency(trajData.drawdown_stats.terminal_p05_wealth)}
                </span>
              </div>
            </div>
          )}

          {/* Conditional Regime 1-Month Risk Strip */}
          <div className="markov-conditional-strip">
            {REGIMES.map((r) => {
              const cond = trajData.drawdown_stats?.conditional_regime_1m_risk?.[r];
              const cls = REGIME_CLASS[r];
              return (
                <div key={`cond-${r}`} className="markov-cond-pill">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                    <span className={`markov-dot ${cls}`} />
                    {r} 1M Tail Risk
                  </span>
                  <span className="mono" style={{ color: r === 'Bear' ? palette.loss : 'var(--text-secondary)' }}>
                    VaR95 {cond ? `${cond.monthly_var_95_pct.toFixed(1)}%` : '—'} · CVaR{' '}
                    {cond ? `${cond.monthly_cvar_95_pct.toFixed(1)}%` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <section ref={panelRef} className="markov-panel-shell" aria-label="Markov Regime & MCMC Analytics">
      {/* Header Bar */}
      <div className="markov-header-bar">
        <div className="markov-title-group">
          <div className="markov-eyebrow-row">
            <span className="markov-eyebrow">3-STATE GAUSSIAN HMM + MCMC</span>
            {regimeData?.status === 'ok' && (
              <span className={`markov-regime-badge regime-${currentRegimeClass}`}>
                <ShieldAlert size={11} />
                CURRENT REGIME: {currentRegime.toUpperCase()}
              </span>
            )}
          </div>
          <h3 className="markov-main-title">
            Markov Regime Matrix &amp; Regime-Switching Monte Carlo
          </h3>
          <p className="markov-subtitle">
            Empirical Nifty 50 (^NSEI) &amp; India VIX (^INDIAVIX) regime classification with 500-path bootstrapped wealth &amp; drawdown projections.
          </p>
        </div>

        <div className="markov-header-right">
          {regimeData?.status === 'ok' && (
            <>
              <div
                className="markov-telemetry-pill"
                data-tooltip={`Aligned ${regimeData.observations} trading days from ${regimeData.sample_start} to ${regimeData.sample_end}`}
              >
                <span>NIFTY</span>
                <strong>{regimeData.latest_nifty?.toLocaleString('en-IN')}</strong>
                <span style={{ opacity: 0.4 }}>|</span>
                <span>VIX</span>
                <strong>{regimeData.latest_vix?.toFixed(2)}</strong>
              </div>
              {trajData?.portfolio_beta != null && (
                <div
                  className="markov-telemetry-pill"
                  data-tooltip={`Portfolio beta source: ${trajData.beta_source || 'empirical'}`}
                >
                  <span>β</span>
                  <strong>{trajData.portfolio_beta.toFixed(2)}</strong>
                </div>
              )}
            </>
          )}
          <button
            type="button"
            className="markov-btn"
            onClick={() => loadRegime(true)}
            disabled={loadingRegime}
            data-tooltip="Re-download ^NSEI & ^INDIAVIX history via yfinance and refit 3-state HMM"
          >
            <RefreshCw size={13} className={loadingRegime ? 'markov-spin' : ''} />
            Refit HMM
          </button>
          <SectionHelpButton guideKey="markovRegime" title="Markov Regime HMM & MCMC Guide" />
        </div>
      </div>

      {sectionContext === 'stress' ? (
        <>
          {renderMcmcModule}
          {renderRegimeModule}
        </>
      ) : (
        <>
          {renderRegimeModule}
          {renderMcmcModule}
        </>
      )}
    </section>
  );
};
