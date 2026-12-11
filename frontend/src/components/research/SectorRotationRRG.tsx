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
import { fetchSectorReplayAndThemes, getApiBase, getLanPairHeaders } from '../../utils/api';
import './SectorRotationRRG.css';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { ProgressiveReveal } from '../common/ProgressiveReveal';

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
  const [pinnedSectorKey, setPinnedSectorKey] = useState<string | null>(null);
  const [hoveredTrajSym, setHoveredTrajSym] = useState<string | null>(null);
  const [weeksBack, setWeeksBack] = useState<number>(0);
  const [zoomTransform, setZoomTransform] = useState<d3.ZoomTransform>(() => d3.zoomIdentity);

  const fetchData = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const q = forceRefresh ? '?force_refresh=true' : '';
      const hdrs = getLanPairHeaders();
      const [rotRes, breadthRes, valRes] = await Promise.all([
        fetch(`${getApiBase()}/market-intel/sector-rotation${q}`, { headers: hdrs }),
        fetch(`${getApiBase()}/market-intel/market-breadth${q}`, { headers: hdrs }),
        fetch(`${getApiBase()}/market-intel/valuation-froth${q}`, { headers: hdrs })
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

  const focusSectorKey = hoveredSectorKey ?? pinnedSectorKey;

  const hoveredSector = useMemo(() => {
    if (!focusSectorKey) return null;
    return displaySectors.find(s => s.key === focusSectorKey) || null;
  }, [displaySectors, focusSectorKey]);

  const rrgSvgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const zoomScaleRef = useRef<number>(1);

  useEffect(() => {
    zoomScaleRef.current = zoomTransform.k;
  }, [zoomTransform.k]);

  // Unified chart geometry (wide 880x540 aspect eliminates side letterbox gaps)
  const RRG_W = 880;
  const RRG_H = 540;
  const PLOT_L = 62;
  const PLOT_R = 28;
  const PLOT_T = 26;
  const PLOT_B = 54;
  const PLOT_W = RRG_W - PLOT_L - PLOT_R;
  const PLOT_H = RRG_H - PLOT_T - PLOT_B;
  const ORIGIN_X = PLOT_L + PLOT_W / 2;
  const ORIGIN_Y = PLOT_T + PLOT_H / 2;

  // Dynamic symmetric coordinate scales centered at (100, 100) so no sector or tail clips on extreme moves
  const { mapX, mapY, axisTicks, halfSpan } = useMemo(() => {
    let maxDevX = 4.6;
    let maxDevY = 4.6;
    displaySectors.forEach(sec => {
      maxDevX = Math.max(maxDevX, Math.abs(sec.activeRatio - 100));
      maxDevY = Math.max(maxDevY, Math.abs(sec.activeMomentum - 100));
      sec.visibleTail.forEach(tp => {
        maxDevX = Math.max(maxDevX, Math.abs(tp.rs_ratio - 100));
        maxDevY = Math.max(maxDevY, Math.abs(tp.rs_momentum - 100));
      });
    });
    const span = Math.max(6, Math.ceil(Math.max(maxDevX, maxDevY) + 1.4));
    const xScale = d3.scaleLinear().domain([100 - span, 100 + span]).range([PLOT_L, PLOT_L + PLOT_W]);
    const yScale = d3.scaleLinear().domain([100 - span, 100 + span]).range([PLOT_T + PLOT_H, PLOT_T]);
    const step = span <= 8 ? 2 : span <= 14 ? 3 : 4;
    const ticks: number[] = [100];
    for (let d = step; d < span; d += step) {
      ticks.push(100 - d, 100 + d);
    }
    ticks.sort((a, b) => a - b);
    return {
      mapX: (ratio: number) => xScale(ratio),
      mapY: (mom: number) => yScale(mom),
      axisTicks: ticks,
      halfSpan: span,
    };
  }, [displaySectors, PLOT_L, PLOT_W, PLOT_T, PLOT_H]);

  // Attach interactive d3.zoom() (1x .. 4x) without hijacking normal vertical page scroll at 1x
  useEffect(() => {
    const svgEl = rrgSvgRef.current;
    if (!svgEl) return;

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 4])
      .extent([[PLOT_L, PLOT_T], [PLOT_L + PLOT_W, PLOT_T + PLOT_H]])
      .translateExtent([[PLOT_L, PLOT_T], [PLOT_L + PLOT_W, PLOT_T + PLOT_H]])
      .filter((event: any) => {
        if (event.type === 'wheel') {
          // Only wheel-zoom with Ctrl/Cmd or while already zoomed in; never hijack regular page scrolling
          return Boolean(event.ctrlKey || event.metaKey || zoomScaleRef.current > 1.01);
        }
        return !event.button;
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        setZoomTransform(event.transform);
      });

    zoomBehaviorRef.current = zoom;
    const selection = d3.select(svgEl);
    selection.call(zoom);

    return () => {
      selection.on('.zoom', null);
    };
  }, [rotationData, PLOT_L, PLOT_T, PLOT_W, PLOT_H]);

  const handleStepZoom = (factor: number) => {
    if (!rrgSvgRef.current || !zoomBehaviorRef.current) return;
    const selection = d3.select(rrgSvgRef.current);
    const apply = () => selection.call(zoomBehaviorRef.current!.scaleBy, factor, [ORIGIN_X, ORIGIN_Y]);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
    } else {
      selection.transition().duration(180).call(zoomBehaviorRef.current.scaleBy, factor, [ORIGIN_X, ORIGIN_Y]);
    }
  };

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

  // Collision-aware, boundary-clamped label solver so labels never overlap dots, neighbors, or plot walls
  const labelLayouts = useMemo(() => {
    const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const layouts: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' }> = {};
    const charW = 6.4;
    const dotCoords = displaySectors.map(s => ({ key: s.key, x: mapX(s.activeRatio), y: mapY(s.activeMomentum) }));

    displaySectors.forEach(sec => {
      const cx = mapX(sec.activeRatio);
      const cy = mapY(sec.activeMomentum);
      const labelW = sec.key.length * charW + 8;
      const preferLeft = cx > PLOT_L + PLOT_W - labelW - 22;

      const candidates: Array<{ dx: number; dy: number; anchor: 'start' | 'end' }> = preferLeft
        ? [
            { dx: -11, dy: 4, anchor: 'end' },
            { dx: -11, dy: -13, anchor: 'end' },
            { dx: -11, dy: 18, anchor: 'end' },
            { dx: 11, dy: 4, anchor: 'start' },
            { dx: 11, dy: -13, anchor: 'start' },
            { dx: 11, dy: 18, anchor: 'start' },
            { dx: -11, dy: -26, anchor: 'end' },
            { dx: -11, dy: 30, anchor: 'end' },
          ]
        : [
            { dx: 11, dy: 4, anchor: 'start' },
            { dx: 11, dy: -13, anchor: 'start' },
            { dx: 11, dy: 18, anchor: 'start' },
            { dx: -11, dy: 4, anchor: 'end' },
            { dx: -11, dy: -13, anchor: 'end' },
            { dx: -11, dy: 18, anchor: 'end' },
            { dx: 11, dy: -26, anchor: 'start' },
            { dx: 11, dy: 30, anchor: 'start' },
          ];

      let best = candidates[0];
      for (const c of candidates) {
        const lx = cx + c.dx;
        const ly = cy + c.dy;
        const x1 = c.anchor === 'start' ? lx : lx - labelW;
        const x2 = c.anchor === 'start' ? lx + labelW : lx;
        const y1 = ly - 11;
        const y2 = ly + 3;

        if (x1 < PLOT_L + 6 || x2 > PLOT_L + PLOT_W - 6 || y1 < PLOT_T + 28 || y2 > PLOT_T + PLOT_H - 28) {
          continue;
        }
        const overlapsLabel = placed.some(b => !(x2 < b.x1 - 4 || x1 > b.x2 + 4 || y2 < b.y1 - 2 || y1 > b.y2 + 2));
        const overlapsDot = dotCoords.some(d => d.x >= x1 - 8 && d.x <= x2 + 8 && d.y >= y1 - 8 && d.y <= y2 + 8);
        best = c;
        if (!overlapsLabel && !overlapsDot) break;
      }

      const finalLx = Math.max(PLOT_L + 8, Math.min(PLOT_L + PLOT_W - 8, cx + best.dx));
      const finalLy = Math.max(PLOT_T + 30, Math.min(PLOT_T + PLOT_H - 28, cy + best.dy));
      const finalDx = finalLx - cx;
      const finalDy = finalLy - cy;
      const bx1 = best.anchor === 'start' ? finalLx : finalLx - labelW;
      const bx2 = best.anchor === 'start' ? finalLx + labelW : finalLx;
      placed.push({ x1: bx1, y1: finalLy - 11, x2: bx2, y2: finalLy + 3 });
      layouts[sec.key] = { dx: finalDx, dy: finalDy, anchor: best.anchor };
    });

    return layouts;
  }, [displaySectors, mapX, mapY, PLOT_L, PLOT_W, PLOT_T, PLOT_H]);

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
              <span className="rrg-zoom-badge" data-tooltip="Use +/- buttons or Ctrl+Scroll to zoom (1x–4x); drag to pan when zoomed">
                <ZoomIn size={12} />
                <span>{zoomTransform.k.toFixed(1)}x</span>
              </span>
              <button
                type="button"
                className="rrg-reset-zoom-btn"
                onClick={() => handleStepZoom(1.35)}
                disabled={zoomTransform.k >= 3.95}
                aria-label="Zoom in RRG plot"
                data-tooltip="Zoom in"
              >
                +
              </button>
              <button
                type="button"
                className="rrg-reset-zoom-btn"
                onClick={() => handleStepZoom(1 / 1.35)}
                disabled={isDefaultZoom}
                aria-label="Zoom out RRG plot"
                data-tooltip="Zoom out"
              >
                −
              </button>
              <button
                type="button"
                className="rrg-reset-zoom-btn"
                onClick={handleResetZoom}
                disabled={isDefaultZoom}
                data-tooltip="Reset RRG pan and zoom to 1x"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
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
            viewBox={`0 0 ${RRG_W} ${RRG_H}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="NSE Sector Relative Rotation Graph"
          >
            <defs>
              <clipPath id="rrg-plot-clip">
                <rect x={PLOT_L} y={PLOT_T} width={PLOT_W} height={PLOT_H} rx="6" />
              </clipPath>
            </defs>

            {/* Plot Viewport Frame */}
            <rect
              x={PLOT_L}
              y={PLOT_T}
              width={PLOT_W}
              height={PLOT_H}
              rx="6"
              fill="none"
              stroke="var(--border-color, rgba(148,163,184,0.22))"
              strokeWidth="1"
            />

            <g clipPath="url(#rrg-plot-clip)">
              <g transform={zoomTransform.toString()}>
                {/* 4 Quadrants Subtle Tints anchored safely inside expanded plot bounds */}
                <rect x={ORIGIN_X} y={PLOT_T} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(16, 185, 129, 0.06)" />
                <rect x={PLOT_L} y={PLOT_T} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(59, 130, 246, 0.05)" />
                <rect x={PLOT_L} y={ORIGIN_Y} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(239, 68, 68, 0.05)" />
                <rect x={ORIGIN_X} y={ORIGIN_Y} width={PLOT_W / 2} height={PLOT_H / 2} fill="rgba(245, 158, 11, 0.055)" />

                {/* Fine Numeric Coordinate Gridlines */}
                {axisTicks.filter(t => t !== 100).map(tick => (
                  <g key={`grid-${tick}`}>
                    <line
                      x1={mapX(tick)}
                      y1={PLOT_T}
                      x2={mapX(tick)}
                      y2={PLOT_T + PLOT_H}
                      stroke="var(--border-subtle, rgba(148,163,184,0.12))"
                      strokeWidth="0.75"
                      strokeDasharray="2 4"
                    />
                    <line
                      x1={PLOT_L}
                      y1={mapY(tick)}
                      x2={PLOT_L + PLOT_W}
                      y2={mapY(tick)}
                      stroke="var(--border-subtle, rgba(148,163,184,0.12))"
                      strokeWidth="0.75"
                      strokeDasharray="2 4"
                    />
                  </g>
                ))}

                {/* Origin (100, 100) Benchmark Ring & Crosshairs */}
                <circle
                  cx={ORIGIN_X}
                  cy={ORIGIN_Y}
                  r={Math.min(PLOT_W, PLOT_H) * 0.16}
                  fill="none"
                  stroke="var(--border-subtle, rgba(148,163,184,0.16))"
                  strokeWidth="0.9"
                  strokeDasharray="4 4"
                />
                <circle cx={ORIGIN_X} cy={ORIGIN_Y} r={3.5} fill="var(--text-muted)" opacity={0.7} />
                <line x1={PLOT_L} y1={ORIGIN_Y} x2={PLOT_L + PLOT_W} y2={ORIGIN_Y} className="rrg-axis-line" stroke="var(--border-strong, rgba(148,163,184,0.35))" strokeDasharray="4 3" />
                <line x1={ORIGIN_X} y1={PLOT_T} x2={ORIGIN_X} y2={PLOT_T + PLOT_H} className="rrg-axis-line" stroke="var(--border-strong, rgba(148,163,184,0.35))" strokeDasharray="4 3" />

                {/* Tails & Nodes for filtered sectors */}
                {displaySectors.map((sec, sIdx) => {
                  const curX = mapX(sec.activeRatio);
                  const curY = mapY(sec.activeMomentum);
                  const color = getQuadrantColor(sec.activeQuadrant);
                  const isFocused = focusSectorKey === sec.key;
                  const isDimmed = Boolean(focusSectorKey && !isFocused);

                  const tailCoords = sec.visibleTail.map(tp => ({ x: mapX(tp.rs_ratio), y: mapY(tp.rs_momentum) }));
                  const pointsStr = tailCoords.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  const lbl = labelLayouts[sec.key] || { dx: 10, dy: 4, anchor: 'start' as const };

                  return (
                    <g
                      key={sec.key}
                      className="rrg-node-group"
                      opacity={isDimmed ? 0.22 : 1}
                      onMouseEnter={() => {
                        setHoveredSectorKey(sec.key);
                        playMicroTickSound();
                      }}
                      onMouseLeave={() => setHoveredSectorKey(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPinnedSectorKey(prev => (prev === sec.key ? null : sec.key));
                        playMicroTickSound();
                      }}
                      style={{ cursor: 'pointer', transformOrigin: `${curX}px ${curY}px`, transition: 'opacity 0.16s ease' }}
                    >
                      {/* Trail Polyline */}
                      {tailCoords.length > 1 && (
                        <polyline
                          points={pointsStr}
                          fill="none"
                          className="rrg-trail-polyline"
                          stroke={color}
                          strokeWidth={isFocused ? 3.2 : 1.75}
                          strokeOpacity={isFocused ? 0.95 : 0.45}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ animationDelay: `${sIdx * 35}ms` }}
                        />
                      )}

                      {/* Progressive Trail Breadcrumb Dots */}
                      {tailCoords.slice(0, -1).map((tp, idx) => (
                        <circle
                          key={idx}
                          cx={tp.x}
                          cy={tp.y}
                          r={isFocused ? 3.2 : 2}
                          fill={color}
                          opacity={0.28 + (idx / Math.max(1, tailCoords.length)) * 0.55}
                        />
                      ))}

                      {/* Radiant Pulse Ring for Focused / Pinned Head */}
                      {isFocused && (
                        <circle
                          cx={curX}
                          cy={curY}
                          r={14}
                          fill="none"
                          stroke={color}
                          strokeWidth={1.6}
                          strokeOpacity={0.65}
                          className="rrg-comet-pulse"
                        />
                      )}
                      <circle
                        cx={curX}
                        cy={curY}
                        r={isFocused ? 8.5 : 6}
                        fill={color}
                        stroke="var(--rrg-canvas-bg, #090e1a)"
                        strokeWidth={isFocused ? 2.5 : 1.8}
                      />

                      {/* Stroke-Haloed Sector Label (clamped inside bounds) */}
                      <text
                        x={curX + lbl.dx}
                        y={curY + lbl.dy}
                        textAnchor={lbl.anchor}
                        className="rrg-node-label mono"
                        fill={isFocused ? 'var(--text-primary)' : color}
                        fontSize={isFocused ? '11.5' : '10.2'}
                        fontWeight={isFocused ? '800' : '700'}
                      >
                        {sec.key}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>

            {/* Fixed Corner Quadrant Pill Badges (Always unclipped even during pan & zoom) */}
            <g className="rrg-quad-badge-group" pointerEvents="none">
              <rect x={PLOT_L + 10} y={PLOT_T + 8} width="102" height="22" rx="11" className="rrg-quad-pill improving" />
              <text x={PLOT_L + 61} y={PLOT_T + 22.5} textAnchor="middle" fill="var(--color-accent, #3b82f6)" fontSize="10.5" fontWeight="800" className="mono">
                ↖ IMPROVING
              </text>

              <rect x={PLOT_L + PLOT_W - 102} y={PLOT_T + 8} width="92" height="22" rx="11" className="rrg-quad-pill leading" />
              <text x={PLOT_L + PLOT_W - 56} y={PLOT_T + 22.5} textAnchor="middle" fill="var(--profit-green, #10b981)" fontSize="10.5" fontWeight="800" className="mono">
                LEADING ↗
              </text>

              <rect x={PLOT_L + 10} y={PLOT_T + PLOT_H - 30} width="94" height="22" rx="11" className="rrg-quad-pill lagging" />
              <text x={PLOT_L + 57} y={PLOT_T + PLOT_H - 15.5} textAnchor="middle" fill="var(--loss-red, #ef4444)" fontSize="10.5" fontWeight="800" className="mono">
                ↙ LAGGING
              </text>

              <rect x={PLOT_L + PLOT_W - 116} y={PLOT_T + PLOT_H - 30} width="106" height="22" rx="11" className="rrg-quad-pill weakening" />
              <text x={PLOT_L + PLOT_W - 63} y={PLOT_T + PLOT_H - 15.5} textAnchor="middle" fill="var(--accent-amber, #f59e0b)" fontSize="10.5" fontWeight="800" className="mono">
                WEAKENING ↘
              </text>
            </g>

            {/* Numeric Scale Ticks along X & Y Plot Frame */}
            {zoomTransform.k === 1 && axisTicks.map(tick => (
              <g key={`tick-${tick}`} pointerEvents="none">
                <text
                  x={mapX(tick)}
                  y={PLOT_T + PLOT_H + 16}
                  textAnchor="middle"
                  fill={tick === 100 ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontSize="10"
                  fontWeight={tick === 100 ? '700' : '500'}
                  className="mono"
                >
                  {tick}
                </text>
                <text
                  x={PLOT_L - 8}
                  y={mapY(tick) + 3.5}
                  textAnchor="end"
                  fill={tick === 100 ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontSize="10"
                  fontWeight={tick === 100 ? '700' : '500'}
                  className="mono"
                >
                  {tick}
                </text>
              </g>
            ))}

            {/* Axis Titles (Cleanly positioned inside outer margin) */}
            <text x={ORIGIN_X} y={RRG_H - 12} textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="600">
              RS-Ratio (J-Ratio) → Relative Strength · Origin (100, 100) = {rotationData?.benchmark || 'NIFTY 50'} (±{halfSpan} span)
            </text>
            <text x={18} y={ORIGIN_Y} textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="600" transform={`rotate(-90 18 ${ORIGIN_Y})`}>
              RS-Momentum (J-Mom) → Acceleration
            </text>
          </svg>

          {/* Docked Focus Telemetry Strip (Zero Layout Shift + Light/Dusk WCAG AA Contrast) */}
          <div className="rrg-focus-hud" data-testid="rrg-focus-hud">
            {hoveredSector ? (
              <>
                <div className="rrg-hud-primary">
                  <strong style={{ color: getQuadrantColor(hoveredSector.activeQuadrant) }}>{hoveredSector.label}</strong>
                  <span className="rrg-hud-group">({hoveredSector.group})</span>
                  {pinnedSectorKey === hoveredSector.key && (
                    <button
                      type="button"
                      className="rrg-scrubber-reset"
                      onClick={() => setPinnedSectorKey(null)}
                      title="Unpin sector selection"
                    >
                      Pinned ×
                    </button>
                  )}
                </div>
                <div className="rrg-hud-metrics mono">
                  <span>Price: <strong>₹{hoveredSector.current_price.toLocaleString('en-IN')}</strong> ({hoveredSector.change_pct > 0 ? '+' : ''}{hoveredSector.change_pct}%)</span>
                  <span>RS-Ratio: <strong>{hoveredSector.activeRatio}</strong></span>
                  <span>Mom: <strong>{hoveredSector.activeMomentum}</strong></span>
                  <span>50D/200D: <strong>{hoveredSector.dma50_distance_pct}% / {hoveredSector.dma200_distance_pct}%</strong></span>
                </div>
                <div>
                  <span className={`badge-quadrant ${hoveredSector.activeQuadrant.toLowerCase()}`}>{hoveredSector.activeQuadrant}</span>
                  <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '6px' }}>
                    {clampedWeeksBack === 0 ? `${hoveredSector.weeks_in_quadrant}w` : hoveredSector.activeDate}
                  </span>
                </div>
              </>
            ) : (
              <div className="rrg-hud-idle">
                <span>Hover or click any sector comet or leaderboard row to spotlight its weekly JdK rotation trail</span>
                <span className="mono">{displaySectors.length} sectors visible · Symmetric origin (100, 100)</span>
              </div>
            )}
          </div>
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
              <button
                key={s.key}
                type="button"
                className={`rrg-sector-item ${focusSectorKey === s.key ? 'active' : ''}`}
                onMouseEnter={() => setHoveredSectorKey(s.key)}
                onMouseLeave={() => setHoveredSectorKey(null)}
                onClick={() => setPinnedSectorKey(prev => (prev === s.key ? null : s.key))}
              >
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </button>
            ))}
          </div>

          {/* Improving */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title improving">
              <Compass size={14} />
              <span>Improving ({rotationData?.improving_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'IMPROVING').map(s => (
              <button
                key={s.key}
                type="button"
                className={`rrg-sector-item ${focusSectorKey === s.key ? 'active' : ''}`}
                onMouseEnter={() => setHoveredSectorKey(s.key)}
                onMouseLeave={() => setHoveredSectorKey(null)}
                onClick={() => setPinnedSectorKey(prev => (prev === s.key ? null : s.key))}
              >
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span className="mono" style={{ color: 'var(--color-accent)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </button>
            ))}
          </div>

          {/* Weakening */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title weakening">
              <TrendingDown size={14} />
              <span>Weakening ({rotationData?.weakening_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'WEAKENING').map(s => (
              <button
                key={s.key}
                type="button"
                className={`rrg-sector-item ${focusSectorKey === s.key ? 'active' : ''}`}
                onMouseEnter={() => setHoveredSectorKey(s.key)}
                onMouseLeave={() => setHoveredSectorKey(null)}
                onClick={() => setPinnedSectorKey(prev => (prev === s.key ? null : s.key))}
              >
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span className="mono" style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </button>
            ))}
          </div>

          {/* Lagging */}
          <div className="rrg-quadrant-group-card">
            <div className="rrg-group-title lagging">
              <AlertTriangle size={14} />
              <span>Lagging ({rotationData?.lagging_sectors.length || 0})</span>
            </div>
            {rotationData?.sectors.filter(s => s.quadrant === 'LAGGING').map(s => (
              <button
                key={s.key}
                type="button"
                className={`rrg-sector-item ${focusSectorKey === s.key ? 'active' : ''}`}
                onMouseEnter={() => setHoveredSectorKey(s.key)}
                onMouseLeave={() => setHoveredSectorKey(null)}
                onClick={() => setPinnedSectorKey(prev => (prev === s.key ? null : s.key))}
              >
                <span style={{ fontWeight: 600 }}>{s.label}</span>
                <span className="mono" style={{ color: 'var(--loss-red)', fontWeight: 700 }}>{s.rs_ratio}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Sector Rotation Quantitative Table (2nd-Step Progressive Reveal) ── */}
      <ProgressiveReveal
        title="Sector Rotation Quantitative Table"
        subtitle="Full LTP, 1D change, RS-Ratio, RS-Momentum, and 50/200-DMA distances across all tracked indices"
        badge={`${rotationData?.sectors?.length || 0} Sectors`}
        icon={<BarChart2 size={16} />}
        buttonTestId="reveal-rrg-table-btn"
        revealLabel="Reveal Data Table"
        hideLabel="Hide Table"
      >
        <div className="rrg-table-wrapper">
          <table className="rrg-table mobile-card-table">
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
                  <td data-label="Group">
                    <span style={{ textTransform: 'capitalize', color: 'var(--text-secondary)' }}>{sec.group}</span>
                  </td>
                  <td data-label="Quadrant">
                    <span className={`badge-quadrant ${sec.quadrant.toLowerCase()}`}>{sec.quadrant}</span>
                  </td>
                  <td data-label="LTP (₹)">₹{sec.current_price.toLocaleString('en-IN')}</td>
                  <td data-label="1D Chg" style={{ color: sec.change_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)', fontWeight: 600 }}>
                    {sec.change_pct >= 0 ? '+' : ''}{sec.change_pct}%
                  </td>
                  <td data-label="RS-Ratio"><strong>{sec.rs_ratio}</strong></td>
                  <td data-label="RS-Momentum"><strong>{sec.rs_momentum}</strong></td>
                  <td data-label="vs 50-DMA" style={{ color: sec.dma50_distance_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {sec.dma50_distance_pct >= 0 ? '+' : ''}{sec.dma50_distance_pct}%
                  </td>
                  <td data-label="vs 200-DMA" style={{ color: sec.dma200_distance_pct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {sec.dma200_distance_pct >= 0 ? '+' : ''}{sec.dma200_distance_pct}%
                  </td>
                  <td data-label="Weeks Held">{sec.weeks_in_quadrant} weeks</td>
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
      </ProgressiveReveal>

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
