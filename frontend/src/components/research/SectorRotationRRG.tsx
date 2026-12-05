import { useState, useEffect, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import anime from 'animejs';
import { 
  Compass, TrendingUp, TrendingDown, RefreshCw, AlertTriangle, 
  Activity, ShieldAlert, BarChart2, RotateCcw, ZoomIn, History
} from 'lucide-react';
import { playMicroTickSound } from '../../utils/soundService';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { fetchSectorReplayAndThemes } from '../../utils/api';
import './SectorRotationRRG.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

interface RRGTrailPoint {
  date: string;
  rs_ratio: number;
  rs_momentum: number;
  quadrant: string;
}

interface SectorRRGDetail {
  key: string;
  label: string;
  ticker: string;
  group: string;
  current_price: number;
  change_pct: number;
  rs_ratio: number;
  rs_momentum: number;
  quadrant: 'LEADING' | 'WEAKENING' | 'LAGGING' | 'IMPROVING';
  dma50_distance_pct: number;
  dma200_distance_pct: number;
  score: number;
  weeks_in_quadrant: number;
  tail: RRGTrailPoint[];
}

interface SectorRotationReport {
  as_of_date: string;
  benchmark: string;
  cyclical_vs_defensive_tilt: number;
  tilt_label: string;
  tilt_reason: string;
  leading_sectors: string[];
  improving_sectors: string[];
  weakening_sectors: string[];
  lagging_sectors: string[];
  sectors: SectorRRGDetail[];
}

interface BreadthSnapshot {
  as_of_date: string;
  breadth_health_score: number;
  status: string;
  status_summary: string;
  pct_above_20dma: number;
  pct_above_50dma: number;
  pct_above_200dma: number;
  weighted_dma_participation: number;
  advances: number;
  declines: number;
  advance_decline_ratio: number;
  mcclellan_oscillator: number;
  mcclellan_summation_index: number;
  new_highs_count: number;
  new_lows_count: number;
  zweig_breadth_thrust_active: boolean;
  ad_divergence_detected: boolean;
  divergence_flag: string;
}

interface ValuationFrothReport {
  as_of_date: string;
  froth_score: number;
  market_phase: string;
  phase_label: string;
  nifty_pe: number;
  nifty_pe_valuation_band: string;
  earnings_yield_pct: number;
  gsec_10y_yield_pct: number;
  yield_gap_beer_pct: number;
  buffett_indicator_mcap_gdp_pct: number;
  buffett_band: string;
  india_vix: number;
  vix_sentiment: string;
  actionable_macro_posture: string;
}

export function SectorRotationRRG() {
  const [rotationData, setRotationData] = useState<SectorRotationReport | null>(null);
  const [breadthData, setBreadthData] = useState<BreadthSnapshot | null>(null);
  const [valuationData, setValuationData] = useState<ValuationFrothReport | null>(null);
  const [replayData, setReplayData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeGroup, setActiveGroup] = useState<string>('ALL');
  const [hoveredSectorKey, setHoveredSectorKey] = useState<string | null>(null);
  const [hoveredTrajSym, setHoveredTrajSym] = useState<string | null>(null);
  const [weeksBack, setWeeksBack] = useState<number>(0);
  const [zoomTransform, setZoomTransform] = useState<d3.ZoomTransform>(() => d3.zoomIdentity);

  const fetchData = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const q = forceRefresh ? '?force_refresh=true' : '';
      const [rotRes, breadthRes, valRes] = await Promise.all([
        fetch(`/api/market-intel/sector-rotation${q}`),
        fetch(`/api/market-intel/market-breadth${q}`),
        fetch(`/api/market-intel/valuation-froth${q}`)
      ]);

      if (!rotRes.ok || !breadthRes.ok || !valRes.ok) {
        throw new Error('Failed to fetch Dalal Street macro telemetry');
      }

      const rot = await rotRes.json();
      const br = await breadthRes.json();
      const val = await valRes.json();

      setRotationData(rot);
      setBreadthData(br);
      setValuationData(val);
      fetchSectorReplayAndThemes().then(setReplayData).catch(() => {});
      if (forceRefresh) {
        setWeeksBack(0);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading sector rotation telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const maxTailLen = useMemo(() => {
    if (!rotationData?.sectors?.length) return 0;
    return Math.max(0, ...rotationData.sectors.map(s => s.tail?.length || 0));
  }, [rotationData]);

  const clampedWeeksBack = Math.min(weeksBack, Math.max(0, maxTailLen - 1));

  const filteredSectors = useMemo(() => {
    if (!rotationData?.sectors) return [];
    if (activeGroup === 'ALL') return rotationData.sectors;
    return rotationData.sectors.filter(s => s.group.toUpperCase() === activeGroup);
  }, [rotationData, activeGroup]);

  // Compute each sector's head & visible tail at `clampedWeeksBack` along real `sec.tail`
  const displaySectors = useMemo(() => {
    return filteredSectors.map(sec => {
      const fullTail = sec.tail || [];
      if (clampedWeeksBack === 0 || fullTail.length === 0) {
        return {
          ...sec,
          activeRatio: sec.rs_ratio,
          activeMomentum: sec.rs_momentum,
          activeQuadrant: sec.quadrant,
          activeDate: rotationData?.as_of_date || '',
          visibleTail: fullTail,
        };
      }
      const targetIdx = Math.max(0, fullTail.length - 1 - clampedWeeksBack);
      const pt = fullTail[targetIdx];
      const normQuad = (pt.quadrant?.toUpperCase() || sec.quadrant) as SectorRRGDetail['quadrant'];
      return {
        ...sec,
        activeRatio: pt.rs_ratio,
        activeMomentum: pt.rs_momentum,
        activeQuadrant: normQuad,
        activeDate: pt.date,
        visibleTail: fullTail.slice(0, targetIdx + 1),
      };
    });
  }, [filteredSectors, clampedWeeksBack, rotationData?.as_of_date]);

  const scrubbedDate = useMemo(() => {
    if (clampedWeeksBack === 0) return rotationData?.as_of_date || '';
    for (const sec of displaySectors) {
      if ((sec.tail?.length || 0) > clampedWeeksBack && sec.activeDate) {
        return sec.activeDate;
      }
    }
    return displaySectors[0]?.activeDate || rotationData?.as_of_date || '';
  }, [clampedWeeksBack, displaySectors, rotationData?.as_of_date]);

  const hoveredSector = useMemo(() => {
    if (!hoveredSectorKey) return null;
    return displaySectors.find(s => s.key === hoveredSectorKey) || null;
  }, [displaySectors, hoveredSectorKey]);

  const rrgSvgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  // D3.js Coordinate Scales:
  // X: 94..106 -> 40..660, Y: 94..106 -> 460..40
  const { mapX, mapY } = useMemo(() => {
    const xScale = d3.scaleLinear().domain([94, 106]).range([40, 660]).clamp(true);
    const yScale = d3.scaleLinear().domain([94, 106]).range([460, 40]).clamp(true);
    return {
      mapX: (ratio: number) => xScale(ratio),
      mapY: (mom: number) => yScale(mom),
    };
  }, []);

  // Attach interactive d3.zoom() (1x .. 4x) to the RRG quadrant <svg>
  useEffect(() => {
    const svgEl = rrgSvgRef.current;
    if (!svgEl) return;

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 4])
      .extent([[0, 0], [700, 500]])
      .translateExtent([[0, 0], [700, 500]])
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        setZoomTransform(event.transform);
      });

    zoomBehaviorRef.current = zoom;
    const selection = d3.select(svgEl);
    selection.call(zoom);

    return () => {
      selection.on('.zoom', null);
    };
  }, [rotationData]);

  const handleResetZoom = () => {
    if (!rrgSvgRef.current || !zoomBehaviorRef.current) return;
    const selection = d3.select(rrgSvgRef.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      selection.call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
    } else {
      selection.transition().duration(250).call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
    }
  };

  const isDefaultZoom = zoomTransform.k === 1 && zoomTransform.x === 0 && zoomTransform.y === 0;

  // Deterministic label collision-avoidance offsets so nearby sectors (e.g. BANK & FINSERV) never overlap
  const labelOffsets = useMemo(() => {
    const placed: Array<{ x: number; y: number }> = [];
    const offsets: Record<string, { dx: number; dy: number }> = {};
    displaySectors.forEach(sec => {
      const cx = mapX(sec.activeRatio);
      const cy = mapY(sec.activeMomentum);
      let dx = 8;
      let dy = 4;
      for (const p of placed) {
        if (Math.abs((cx + dx) - p.x) < 56 && Math.abs((cy + dy) - p.y) < 15) {
          dy = dy <= 4 ? -11 : dy + 14;
        }
      }
      placed.push({ x: cx + dx, y: cy + dy });
      offsets[sec.key] = { dx, dy };
    });
    return offsets;
  }, [displaySectors, mapX, mapY]);

  // Anime.js staggered entrance on RRG sector nodes
  useEffect(() => {
    if (!rrgSvgRef.current || filteredSectors.length === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nodes = rrgSvgRef.current.querySelectorAll('.rrg-node-group');
    if (!nodes.length) return;
    const anim = anime({
      targets: nodes,
      opacity: [0, 1],
      scale: [0.85, 1],
      delay: anime.stagger(35),
      duration: 420,
      easing: 'spring(1, 80, 12, 0)',
    });
    return () => {
      anime.remove(nodes);
      anim.pause();
    };
  }, [filteredSectors]);

  const getQuadrantColor = (quad: string) => {
    switch (quad) {
      case 'LEADING': return 'var(--profit-green, #10b981)';
      case 'IMPROVING': return 'var(--color-accent, #3b82f6)';
      case 'WEAKENING': return 'var(--accent-amber, #f59e0b)';
      case 'LAGGING': return 'var(--loss-red, #ef4444)';
      default: return 'var(--text-muted, #94a3b8)';
    }
  };

  const rrgPagination = useTablePagination<SectorRRGDetail>(rotationData?.sectors || [], 10);

  if (loading && !rotationData) {
    return (
      <div className="rrg-radar-container" style={{ padding: '60px 0', textAlign: 'center' }}>
        <RefreshCw size={28} className="spin text-cyan" style={{ margin: '0 auto 12px' }} />
        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Calculating Dalal Street Relative Rotation Graphs...</p>
      </div>
    );
  }

  if (error && !rotationData) {
    return (
      <div className="rrg-radar-container" style={{ padding: '40px', textAlign: 'center' }}>
        <AlertTriangle size={32} className="text-amber" style={{ margin: '0 auto 12px' }} />
        <p style={{ color: '#f87171' }}>{error}</p>
        <button type="button" className="rrg-refresh-btn" onClick={() => fetchData(true)} style={{ marginTop: '12px' }}>
          Retry Fetch
        </button>
      </div>
    );
  }

  return (
    <div className="rrg-radar-container">
      {/* ── Header Bar ── */}
      <div className="rrg-header-bar">
        <div className="rrg-title-block">
          <div className="rrg-main-title">
            <Compass size={22} className="text-cyan" />
            <span>NSE Sector Rotation Radar (RRG™)</span>
            <span className="rrg-badge">Weekly J-Ratio vs J-Mom</span>
          </div>
          <div className="rrg-subtitle">
            12 Sectoral &amp; Thematic Indices benchmarked against {rotationData?.benchmark || 'NIFTY 50'} · As of {rotationData?.as_of_date}
          </div>
        </div>

        <div className="rrg-controls-row">
          <button
            type="button"
            className="rrg-refresh-btn"
            onClick={() => fetchData(true)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Recalculate RRG</span>
          </button>
          <SectionHelpButton guideKey="labRrg" title="Relative Rotation Graph (RRG) Guide" />
        </div>
      </div>

      {/* ── Macro Telemetry Strip (Breadth + Tilt + Valuation Froth) ── */}
      <div className="rrg-macro-strip">
        {/* Card 1: Cyclical vs Defensive Tilt */}
        <div className="rrg-telemetry-card">
          <div className="rrg-card-title">
            <span>Capital Flow Tilt</span>
            <Activity size={14} className="text-cyan" />
          </div>
          <div className="rrg-tilt-meter-wrap">
            <div className="rrg-tilt-val">
              <span style={{ 
                color: (rotationData?.cyclical_vs_defensive_tilt || 0) > 0 ? 'var(--profit-green)' : (rotationData?.cyclical_vs_defensive_tilt || 0) < 0 ? 'var(--accent-amber)' : 'var(--text-muted)' 
              }}>
                {rotationData?.tilt_label.replace('_', ' ')}
              </span>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                ({rotationData?.cyclical_vs_defensive_tilt && rotationData.cyclical_vs_defensive_tilt > 0 ? '+' : ''}{rotationData?.cyclical_vs_defensive_tilt})
              </span>
            </div>
            <div className="rrg-tilt-progress-bg">
              {/* Map -100..+100 to 0%..100% */}
              <div 
                className="rrg-tilt-needle" 
                style={{ left: `${Math.max(5, Math.min(95, 50 + (rotationData?.cyclical_vs_defensive_tilt || 0) / 2))}%` }} 
              />
            </div>
          </div>
          <div className="rrg-card-desc">
            {rotationData?.tilt_reason}
          </div>
        </div>

        {/* Card 2: Market Breadth Gauge */}
        <div className="rrg-telemetry-card">
          <div className="rrg-card-title">
            <span>Breadth Health Score</span>
            <BarChart2 size={14} className="text-emerald" />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: (breadthData?.breadth_health_score || 0) >= 60 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
              {breadthData?.breadth_health_score || 0}/100
            </span>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-accent)' }}>
              {breadthData?.status}
            </span>
          </div>
          <div className="rrg-card-desc">
            Participation: {breadthData?.pct_above_50dma}% &gt; 50 DMA · McClellan: {breadthData?.mcclellan_oscillator} · A/D Ratio: {breadthData?.advance_decline_ratio || 1.0}x
          </div>
        </div>

        {/* Card 3: Nifty Froth & Yield Gap */}
        <div className="rrg-telemetry-card">
          <div className="rrg-card-title">
            <span>Macro Valuation Froth</span>
            <ShieldAlert size={14} className="text-amber" />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: (valuationData?.froth_score || 0) >= 70 ? 'var(--loss-red)' : (valuationData?.froth_score || 0) >= 50 ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
              {valuationData?.froth_score || 0}/100
            </span>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              {valuationData?.market_phase.replace('_', ' ')}
            </span>
          </div>
          <div className="rrg-card-desc">
            Nifty P/E: {valuationData?.nifty_pe} ({valuationData?.nifty_pe_valuation_band}) · 10Y Yield Gap: {valuationData?.yield_gap_beer_pct}% · Mcap/GDP: {valuationData?.buffett_indicator_mcap_gdp_pct}%
          </div>
        </div>
      </div>

      {/* ── Main Interactive RRG Canvas & Sidebar ── */}
      <div className="rrg-grid-layout">
        {/* Left: SVG Canvas */}
        <div className="rrg-chart-box">
          <div className="rrg-chart-toolbar">
            <div className="rrg-filter-group">
              {['ALL', 'CYCLICAL', 'DEFENSIVE', 'FINANCIAL', 'THEME'].map(grp => (
                <button
                  key={grp}
                  type="button"
                  className={`rrg-chip ${activeGroup === grp ? 'active' : ''}`}
                  onClick={() => setActiveGroup(grp)}
                >
                  {grp}
                </button>
              ))}
            </div>
            <div className="rrg-zoom-controls">
              <span className="rrg-zoom-badge" data-tooltip="Scroll or pinch to zoom (1x–4x), drag to pan">
                <ZoomIn size={12} />
                <span>{zoomTransform.k.toFixed(1)}x</span>
              </span>
              <button
                type="button"
                className="rrg-reset-zoom-btn"
                onClick={handleResetZoom}
                disabled={isDefaultZoom}
                data-tooltip="Reset RRG pan and zoom to 1x"
              >
                <RotateCcw size={12} />
                <span>Reset Zoom</span>
              </button>
            </div>
          </div>

          {maxTailLen > 1 && (
            <div className="rrg-scrubber-bar">
              <div className="rrg-scrubber-label">
                <History size={13} className="text-cyan" />
                <span>Historical Tail</span>
              </div>
              <input
                type="range"
                className="rrg-scrubber-slider"
                min={0}
                max={maxTailLen - 1}
                step={1}
                value={clampedWeeksBack}
                onChange={(e) => setWeeksBack(Number(e.target.value))}
                aria-label="Historical tail weeks back"
                data-tooltip="Scrub comet heads and tails backward or forward in time"
              />
              <div className="rrg-scrubber-meta">
                <span>
                  {clampedWeeksBack === 0
                    ? `Latest (${scrubbedDate})`
                    : `${clampedWeeksBack}w back (${scrubbedDate})`}
                </span>
                {clampedWeeksBack > 0 && (
                  <button
                    type="button"
                    className="rrg-scrubber-reset"
                    onClick={() => setWeeksBack(0)}
                    data-tooltip="Jump back to latest week"
                  >
                    Latest
                  </button>
                )}
              </div>
            </div>
          )}

          <svg
            ref={rrgSvgRef}
            className={`rrg-svg-canvas ${zoomTransform.k > 1 ? 'is-zoomed' : ''}`}
            viewBox="0 0 700 500"
          >
            <defs>
              <clipPath id="rrg-plot-clip">
                <rect x="40" y="40" width="620" height="420" />
              </clipPath>
            </defs>

            <g clipPath="url(#rrg-plot-clip)">
              <g transform={zoomTransform.toString()}>
                {/* 4 Quadrants Background Fills */}
                {/* Top-Right: Leading */}
                <rect x="350" y="40" width="310" height="210" fill="rgba(16, 185, 129, 0.05)" />
                {/* Top-Left: Improving */}
                <rect x="40" y="40" width="310" height="210" fill="rgba(59, 130, 246, 0.05)" />
                {/* Bottom-Left: Lagging */}
                <rect x="40" y="250" width="310" height="210" fill="rgba(239, 68, 68, 0.05)" />
                {/* Bottom-Right: Weakening */}
                <rect x="350" y="250" width="310" height="210" fill="rgba(245, 158, 11, 0.05)" />

                {/* Quadrant Watermark Labels */}
                <text x="640" y="65" textAnchor="end" fill="var(--profit-green)" fontSize="13" fontWeight="700" opacity="0.95">
                  LEADING ↗
                </text>
                <text x="60" y="65" textAnchor="start" fill="var(--accent-cyan)" fontSize="13" fontWeight="700" opacity="0.95">
                  ↖ IMPROVING
                </text>
                <text x="60" y="445" textAnchor="start" fill="var(--loss-red)" fontSize="13" fontWeight="700" opacity="0.95">
                  ↙ LAGGING
                </text>
                <text x="640" y="445" textAnchor="end" fill="var(--accent-amber)" fontSize="13" fontWeight="700" opacity="0.95">
                  WEAKENING ↘
                </text>

                {/* Axes & Center Crosshairs */}
                <line x1="40" y1="250" x2="660" y2="250" className="rrg-axis-line" stroke="var(--border-color)" strokeDasharray="3 3" />
                <line x1="350" y1="40" x2="350" y2="460" className="rrg-axis-line" stroke="var(--border-color)" strokeDasharray="3 3" />

                {/* Tails & Nodes for filtered sectors */}
                {displaySectors.map((sec, sIdx) => {
                  const curX = mapX(sec.activeRatio);
                  const curY = mapY(sec.activeMomentum);
                  const color = getQuadrantColor(sec.activeQuadrant);
                  const isHovered = hoveredSector?.key === sec.key;

                  // Tail points up to scrubbed week
                  const tailCoords = sec.visibleTail.map(tp => ({ x: mapX(tp.rs_ratio), y: mapY(tp.rs_momentum) }));
                  const pointsStr = tailCoords.map(p => `${p.x},${p.y}`).join(' ');

                  return (
                    <g
                      key={sec.key}
                      className="rrg-node-group"
                      onMouseEnter={() => {
                        setHoveredSectorKey(sec.key);
                        playMicroTickSound();
                      }}
                      onMouseLeave={() => setHoveredSectorKey(null)}
                      style={{ cursor: 'pointer', transformOrigin: `${curX}px ${curY}px` }}
                    >
                      {/* Trail Polyline with Kinetic Comet Styling */}
                      {tailCoords.length > 1 && (
                        <>
                          <polyline
                            points={pointsStr}
                            fill="none"
                            className="rrg-trail-polyline"
                            stroke={color}
                            strokeWidth={isHovered ? 3.5 : 1.8}
                            strokeOpacity={isHovered ? 0.95 : 0.45}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{ animationDelay: `${sIdx * 45}ms` }}
                          />
                          {isHovered && (
                            <polyline
                              points={pointsStr}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={1.2}
                              strokeOpacity={0.8}
                              strokeLinecap="round"
                            />
                          )}
                        </>
                      )}

                      {/* Historical trail dots */}
                      {tailCoords.slice(0, -1).map((tp, idx) => (
                        <circle
                          key={idx}
                          cx={tp.x}
                          cy={tp.y}
                          r={isHovered ? 3.5 : 2}
                          fill={color}
                          opacity={0.3 + (idx / tailCoords.length) * 0.4}
                        />
                      ))}

                      {/* Current Active Head Node with Radiant Pulse Ring */}
                      {isHovered && (
                        <circle
                          cx={curX}
                          cy={curY}
                          r={14}
                          fill="none"
                          stroke={color}
                          strokeWidth={1.5}
                          strokeOpacity={0.6}
                          className="rrg-comet-pulse"
                        />
                      )}
                      <circle
                        cx={curX}
                        cy={curY}
                        r={isHovered ? 8 : 6}
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth={isHovered ? 2.5 : 1.5}
                      />

                      {/* Label with collision-avoidance offset */}
                      <text
                        x={curX + (labelOffsets[sec.key]?.dx ?? 8)}
                        y={curY + (labelOffsets[sec.key]?.dy ?? 4)}
                        fill={isHovered ? 'var(--text-primary)' : color}
                        fontSize={isHovered ? '12' : '10'}
                        fontWeight={isHovered ? '800' : '600'}
                      >
                        {sec.key}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>

            {/* Axis Tick Labels (fixed outside zoomable plot clip) */}
            <text x="350" y="480" textAnchor="middle" fill="var(--text-muted)" fontSize="11">
              RS-Ratio (J-Ratio) → Relative Strength · Center (100, 100) = {rotationData?.benchmark || 'NIFTY 50'}
            </text>
            <text x="15" y="250" textAnchor="middle" fill="var(--text-muted)" fontSize="11" transform="rotate(-90 20 250)">
              RS-Momentum (J-Mom) → Rate of Change
            </text>
          </svg>

          {/* Hover Details Floating Strip */}
          {hoveredSector && (
            <div style={{
              background: 'rgba(15, 23, 42, 0.95)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '8px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              fontSize: '0.8rem'
            }}>
              <div>
                <strong style={{ color: getQuadrantColor(hoveredSector.activeQuadrant) }}>{hoveredSector.label}</strong>
                <span style={{ color: '#94a3b8', marginLeft: '6px' }}>({hoveredSector.group})</span>
              </div>
              <div>Price: ₹{hoveredSector.current_price.toLocaleString('en-IN')} ({hoveredSector.change_pct > 0 ? '+' : ''}{hoveredSector.change_pct}%)</div>
              <div>RS-Ratio: <strong>{hoveredSector.activeRatio}</strong> · Momentum: <strong>{hoveredSector.activeMomentum}</strong></div>
              <div>50-DMA: {hoveredSector.dma50_distance_pct}% · 200-DMA: {hoveredSector.dma200_distance_pct}%</div>
              <div>
                Quadrant: <span className={`badge-quadrant ${hoveredSector.activeQuadrant.toLowerCase()}`}>{hoveredSector.activeQuadrant}</span>
                {clampedWeeksBack === 0 ? ` (${hoveredSector.weeks_in_quadrant}w)` : ` (${hoveredSector.activeDate})`}
              </div>
            </div>
          )}
        </div>

        {/* Right: Quadrant Leaderboard Sidebar */}
        <div className="rrg-sidebar-panel">
          {/* Leading */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title leading">
              <TrendingUp size={14} />
              <span>Leading ({rotationData?.leading_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'LEADING').map(s => (
              <div key={s.key} className="rrg-sector-item">
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </div>
            ))}
          </div>

          {/* Improving */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title improving">
              <Compass size={14} />
              <span>Improving ({rotationData?.improving_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'IMPROVING').map(s => (
              <div key={s.key} className="rrg-sector-item">
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span style={{ color: 'var(--color-accent)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </div>
            ))}
          </div>

          {/* Weakening */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title weakening">
              <TrendingDown size={14} />
              <span>Weakening ({rotationData?.weakening_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'WEAKENING').map(s => (
              <div key={s.key} className="rrg-sector-item">
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </div>
            ))}
          </div>

          {/* Lagging */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title lagging">
              <AlertTriangle size={14} />
              <span>Lagging ({rotationData?.lagging_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'LAGGING').map(s => (
              <div key={s.key} className="rrg-sector-item">
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Sector Rotation Quantitative Table ── */}
      <div className="rrg-table-wrapper">
        <table className="rrg-table">
          <thead>
            <tr>
              <th>Sector Index</th>
              <th>Group</th>
              <th>Quadrant</th>
              <th>LTP (₹)</th>
              <th>1D Chg</th>
              <th>RS-Ratio</th>
              <th>RS-Momentum</th>
              <th>vs 50-DMA</th>
              <th>vs 200-DMA</th>
              <th>Weeks Held</th>
            </tr>
          </thead>
          <tbody>
            {rrgPagination.paginatedItems.map(sec => (
              <tr key={sec.key}>
                <td>
                  <strong>{sec.label}</strong>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{sec.ticker}</div>
                </td>
                <td>
                  <span style={{ textTransform: 'capitalize', color: 'var(--text-secondary)' }}>{sec.group}</span>
                </td>
                <td>
                  <span className={`badge-quadrant ${sec.quadrant.toLowerCase()}`}>{sec.quadrant}</span>
                </td>
                <td>₹{sec.current_price.toLocaleString('en-IN')}</td>
                <td style={{ color: sec.change_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 600 }}>
                  {sec.change_pct >= 0 ? '+' : ''}{sec.change_pct}%
                </td>
                <td><strong>{sec.rs_ratio}</strong></td>
                <td><strong>{sec.rs_momentum}</strong></td>
                <td style={{ color: sec.dma50_distance_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  {sec.dma50_distance_pct >= 0 ? '+' : ''}{sec.dma50_distance_pct}%
                </td>
                <td style={{ color: sec.dma200_distance_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  {sec.dma200_distance_pct >= 0 ? '+' : ''}{sec.dma200_distance_pct}%
                </td>
                <td>{sec.weeks_in_quadrant} weeks</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(rotationData?.sectors?.length || 0) > 0 && (
          <TablePagination
            currentPage={rrgPagination.currentPage}
            totalItems={rrgPagination.totalItems}
            pageSize={rrgPagination.pageSize}
            onPageChange={rrgPagination.setCurrentPage}
            onPageSizeChange={rrgPagination.setPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>

      {/* ── Market-Lab Intraday Sector Drift, Since-Open F&O Ribbons & Split Sector Map ── */}
      {replayData && (
        <div className="rrg-quadrants-container rrg-mktlab-replay-card" style={{ marginTop: '16px' }}>
          <div className="rrg-mktlab-header">
            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <History size={15} /> Since 09:15 Open F&amp;O Trajectories, Split Sector Map &amp; 20 NSE Themes
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {Array.isArray(replayData.benchmarks) && replayData.benchmarks.map((bm: any) => (
                <span key={bm.symbol} className="rrg-bench-pill mono">
                  <span>{bm.symbol}</span>
                  <strong style={{ color: bm.change_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {bm.change_pct >= 0 ? '+' : ''}{bm.change_pct}%
                  </strong>
                </span>
              ))}
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {replayData.session_label ? `Session ${replayData.session_label} · ` : ''}
                {replayData.snapshot_count || 0} snaps · {replayData.thematic_baskets?.length || 0} themes
              </span>
            </div>
          </div>

          <div className="rrg-mktlab-split-grid">
            {/* Left: Since-Open F&O Multi-Stock Trajectory Ribbon Canvas */}
            <div className="rrg-traj-panel">
              <div className="rrg-subpanel-head">
                <span className="mono rrg-micro-title">// SINCE THE OPEN · F&amp;O LEADERS VS LAGGARDS</span>
                <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  {Array.isArray(replayData.fno_trajectories) ? `${replayData.fno_trajectories.length} F&O curves` : '0 curves'}
                </span>
              </div>
              {Array.isArray(replayData.fno_trajectories) && replayData.fno_trajectories.length > 0 ? (() => {
                const curves: any[] = replayData.fno_trajectories;
                const allPcts = curves.flatMap((c: any) => (c.points || []).map((pt: any) => Number(pt.pct || 0)));
                const minPct = Math.min(-0.5, ...allPcts);
                const maxPct = Math.max(0.5, ...allPcts);
                const maxLen = Math.max(2, ...curves.map((c: any) => (c.points || []).length));
                const W = 560, H = 220, PL = 40, PR = 14, PT = 14, PB = 24;
                const xScale = d3.scaleLinear().domain([0, maxLen - 1]).range([PL, W - PR]);
                const yScale = d3.scaleLinear().domain([minPct * 1.08, maxPct * 1.08]).range([H - PB, PT]);
                const y0 = yScale(0);
                const timeTicks = curves[0]?.points || [];

                return (
                  <div className="rrg-traj-body">
                    <svg viewBox={`0 0 ${W} ${H}`} className="rrg-traj-svg" role="img" aria-label="Since-open F&O stock percentage trajectories">
                      <rect x={PL} y={PT} width={W - PL - PR} height={Math.max(0, y0 - PT)} fill="color-mix(in srgb, var(--profit-green) 5%, transparent)" />
                      <rect x={PL} y={y0} width={W - PL - PR} height={Math.max(0, H - PB - y0)} fill="color-mix(in srgb, var(--loss-red) 5%, transparent)" />
                      <line x1={PL} x2={W - PR} y1={y0} y2={y0} stroke="var(--border-strong)" strokeDasharray="4,3" strokeWidth={1} />
                      <text x={PL - 4} y={PT + 8} textAnchor="end" fontSize={9} fill="var(--text-muted)" className="mono">+{maxPct.toFixed(1)}%</text>
                      <text x={PL - 4} y={y0 + 3} textAnchor="end" fontSize={9} fill="var(--text-secondary)" className="mono">0%</text>
                      <text x={PL - 4} y={H - PB} textAnchor="end" fontSize={9} fill="var(--text-muted)" className="mono">{minPct.toFixed(1)}%</text>
                      {timeTicks.length >= 2 && (
                        <>
                          <text x={PL} y={H - 6} fontSize={9} fill="var(--text-muted)" className="mono">{timeTicks[0]?.time || '09:15'}</text>
                          <text x={(PL + W - PR) / 2} y={H - 6} textAnchor="middle" fontSize={9} fill="var(--text-muted)" className="mono">{timeTicks[Math.floor(timeTicks.length / 2)]?.time || ''}</text>
                          <text x={W - PR} y={H - 6} textAnchor="end" fontSize={9} fill="var(--text-muted)" className="mono">{timeTicks[timeTicks.length - 1]?.time || ''}</text>
                        </>
                      )}
                      {curves.map((c: any) => {
                        const pts: any[] = c.points || [];
                        if (pts.length < 2) return null;
                        const dAttr = d3.line<any>()
                          .x((_, idx) => xScale(idx * ((maxLen - 1) / Math.max(1, pts.length - 1))))
                          .y(d => yScale(Number(d.pct || 0)))
                          .curve(d3.curveMonotoneX)(pts) || '';
                        const isPos = Number(c.change_pct || 0) >= 0;
                        const isHov = hoveredTrajSym === c.symbol;
                        const dimmed = hoveredTrajSym !== null && !isHov;
                        return (
                          <path
                            key={c.symbol}
                            d={dAttr}
                            fill="none"
                            stroke={isPos ? 'var(--profit-green)' : 'var(--loss-red)'}
                            strokeWidth={isHov ? 2.4 : 1.25}
                            strokeOpacity={dimmed ? 0.14 : isHov ? 1 : 0.72}
                            onMouseEnter={() => setHoveredTrajSym(c.symbol)}
                            onMouseLeave={() => setHoveredTrajSym(null)}
                            style={{ cursor: 'pointer' }}
                          />
                        );
                      })}
                    </svg>
                    <div className="rrg-traj-rail" role="list" aria-label="Ranked F&O movers since open">
                      {curves.slice(0, 12).map((c: any) => {
                        const isPos = Number(c.change_pct || 0) >= 0;
                        const isHov = hoveredTrajSym === c.symbol;
                        return (
                          <button
                            key={c.symbol}
                            type="button"
                            className={`rrg-traj-rail-item mono ${isHov ? 'active' : ''}`}
                            onMouseEnter={() => setHoveredTrajSym(c.symbol)}
                            onMouseLeave={() => setHoveredTrajSym(null)}
                          >
                            <span className="rail-sym">{c.symbol}</span>
                            <span style={{ color: isPos ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 700 }}>
                              {isPos ? '+' : ''}{c.change_pct}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })() : (
                <div style={{ padding: '24px 12px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                  Live 5-minute F&amp;O intraday trajectories unavailable right now (feed offline or session awaiting bars).
                </div>
              )}
            </div>

            {/* Right: Split-Zone Sector Performance Bubble Plot */}
            <div className="rrg-sector-split-panel">
              <div className="rrg-subpanel-head">
                <span className="mono rrg-micro-title">// SECTOR MAP · OUTPERFORMING VS LAGGING</span>
                <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  RS-Ratio vs Day %
                </span>
              </div>
              {(() => {
                const rawBubbles: any[] = Array.isArray(replayData.sector_bubbles) && replayData.sector_bubbles.length > 0
                  ? replayData.sector_bubbles
                  : (rotationData?.sectors || []).map((s: any) => ({
                      key: s.key,
                      label: s.label,
                      change_pct: s.change_pct,
                      rs_ratio: s.rs_ratio,
                      score: s.score,
                      quadrant: s.quadrant,
                    }));
                if (rawBubbles.length === 0) {
                  return <div style={{ padding: '24px', fontSize: '12px', color: 'var(--text-muted)' }}>Sector bubbles unavailable.</div>;
                }
                const W = 420, H = 220, PL = 36, PR = 18, PT = 18, PB = 22;
                const chgs = rawBubbles.map(b => Number(b.change_pct || 0));
                const rses = rawBubbles.map(b => Number(b.rs_ratio || 100));
                const minC = Math.min(-1.0, ...chgs);
                const maxC = Math.max(1.0, ...chgs);
                const minR = Math.min(96, ...rses) - 1;
                const maxR = Math.max(104, ...rses) + 1;
                const xScale = d3.scaleLinear().domain([minR, maxR]).range([PL, W - PR]);
                const yScale = d3.scaleLinear().domain([minC * 1.15, maxC * 1.15]).range([H - PB, PT]);
                const y0 = yScale(0);

                return (
                  <svg viewBox={`0 0 ${W} ${H}`} className="rrg-split-svg" role="img" aria-label="Split-zone sector performance bubble map">
                    <rect x={PL} y={PT} width={W - PL - PR} height={Math.max(0, y0 - PT)} fill="color-mix(in srgb, var(--profit-green) 8%, transparent)" rx={4} />
                    <rect x={PL} y={y0} width={W - PL - PR} height={Math.max(0, H - PB - y0)} fill="color-mix(in srgb, var(--loss-red) 7%, transparent)" rx={4} />
                    <line x1={PL} x2={W - PR} y1={y0} y2={y0} stroke="var(--border-strong)" strokeDasharray="3,3" />
                    <line x1={xScale(100)} x2={xScale(100)} y1={PT} y2={H - PB} stroke="var(--border-subtle)" strokeDasharray="3,3" />
                    <text x={PL + 6} y={PT + 11} fontSize={8.5} fill="var(--profit-green)" className="mono">LEADING / +CHG</text>
                    <text x={PL + 6} y={H - PB - 5} fontSize={8.5} fill="var(--loss-red)" className="mono">LAGGING / -CHG</text>
                    {rawBubbles.map((b: any) => {
                      const cx = xScale(Number(b.rs_ratio || 100));
                      const cy = yScale(Number(b.change_pct || 0));
                      const isPos = Number(b.change_pct || 0) >= 0;
                      const rad = Math.max(5.5, Math.min(11, 5 + (Number(b.score || 50) / 25)));
                      const shortName = String(b.label || b.key).replace(/^NIFTY\s+/i, '');
                      const isHov = hoveredSectorKey === b.key;
                      return (
                        <g
                          key={b.key}
                          onMouseEnter={() => setHoveredSectorKey(b.key)}
                          onMouseLeave={() => setHoveredSectorKey(null)}
                          style={{ cursor: 'pointer' }}
                        >
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isHov ? rad + 2 : rad}
                            fill={isPos ? 'var(--profit-green)' : 'var(--loss-red)'}
                            fillOpacity={isHov ? 0.92 : 0.65}
                            stroke="var(--bg-card)"
                            strokeWidth={1.4}
                          />
                          <text
                            x={cx}
                            y={cy - rad - 3}
                            textAnchor="middle"
                            fontSize={8}
                            fontWeight={isHov ? 700 : 600}
                            fill="var(--text-primary)"
                            className="mono"
                          >
                            {shortName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>
          </div>

          {Array.isArray(replayData.intraday_movers) && replayData.intraday_movers.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '8px', margin: '12px 0' }}>
              {replayData.intraday_movers.slice(0, 6).map((m: any) => (
                <div key={m.key} className="glass-card" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '11.5px', fontWeight: 700 }}>{m.label}</div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Since {m.baseline_time || 'Open'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontSize: '12px', fontWeight: 700, color: m.delta_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                      {m.delta_pct >= 0 ? '+' : ''}{m.delta_pct}%
                    </div>
                    <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      Now {m.now_chg_pct >= 0 ? '+' : ''}{m.now_chg_pct}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(replayData.thematic_baskets) && replayData.thematic_baskets.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {replayData.thematic_baskets.map((tb: any) => (
                <span
                  key={tb.name}
                  className="mono"
                  style={{
                    fontSize: '11px',
                    padding: '4px 9px',
                    borderRadius: '6px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-secondary)',
                  }}
                  title={tb.symbols ? `Constituents: ${tb.symbols.join(', ')}` : tb.index}
                >
                  {tb.name} · <span style={{ color: 'var(--text-muted)' }}>{tb.group}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
