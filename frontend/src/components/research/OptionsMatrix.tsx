import { useState, useEffect, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import { 
  Clock, Activity, Layers, TrendingUp,
  RefreshCw, AlertCircle, Zap, Gauge, Rotate3d
} from 'lucide-react';
import { 
  fetchOptionClock, 
  fetchOptionApex, 
  fetchFuturesCarry, 
  fetchDerivativesOIAnalysis,
  fetchRSIMatrix
} from '../../utils/api';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { VolatilitySurface3D } from '../common/VolatilitySurface3D';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './OptionsMatrix.css';

type MatrixSubView = 'clock' | 'apex' | 'chain' | 'carry' | 'rsi' | 'volsurf';

function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

interface OptionsMatrixProps {
  isCockpit?: boolean;
  sharedUnderlying?: 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY';
  onUnderlyingChange?: (underlying: 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY') => void;
}

export function OptionsMatrix({ isCockpit = false, sharedUnderlying, onUnderlyingChange }: OptionsMatrixProps) {
  const [activeView, setActiveView] = useState<MatrixSubView>('clock');
  const [underlying, setUnderlying] = useState<'NIFTY' | 'BANKNIFTY' | 'FINNIFTY'>('NIFTY');

  useEffect(() => {
    if (sharedUnderlying && ['NIFTY', 'BANKNIFTY', 'FINNIFTY'].includes(sharedUnderlying)) {
      setUnderlying(sharedUnderlying);
    }
  }, [sharedUnderlying]);

  const handleSelectUnderlying = (u: 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY') => {
    setUnderlying(u);
    if (onUnderlyingChange) {
      onUnderlyingChange(u);
    }
  };
  
  // Data states
  const [clockData, setClockData] = useState<any>(null);
  const [selectedClockWindowId, setSelectedClockWindowId] = useState<string>('W1');
  const [apexData, setApexData] = useState<any>(null);
  const [chainData, setChainData] = useState<any>(null);
  const [carryData, setCarryData] = useState<any>(null);
  const [rsiData, setRsiData] = useState<any>(null);
  const apexPagination = useTablePagination<any>(apexData?.bars || [], 15);
  const chainPagination = useTablePagination<any>(chainData?.chain || [], 15);
  const carryPagination = useTablePagination<any>(carryData?.contracts || [], 15);
  const rsiPagination = useTablePagination<any>(rsiData?.items || [], 15);
  
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  // Selected strike for Apex breakdown
  const [selectedApexStrike, setSelectedApexStrike] = useState<number | undefined>(undefined);

  // Interactive hover states for D3 charts (#23, #24, #25)
  const [hoveredClockWindowId, setHoveredClockWindowId] = useState<string | null>(null);
  const [hoveredPainPoint, setHoveredPainPoint] = useState<{
    strike: number;
    totalPayout: number;
    callPayout: number;
    putPayout: number;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredRsiCell, setHoveredRsiCell] = useState<{
    symbol: string;
    timeframe: string;
    rsi: number;
    ltp: number;
    bias: string;
    xPct: number;
    yPct: number;
  } | null>(null);

  const { openQuickTrade } = useQuickTrade();

  const loadViewData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeView === 'clock') {
        const res = await fetchOptionClock(underlying);
        setClockData(res);
      } else if (activeView === 'apex') {
        const res = await fetchOptionApex(underlying, selectedApexStrike);
        setApexData(res);
        if (!selectedApexStrike && res?.analyzed_strike) {
          setSelectedApexStrike(res.analyzed_strike);
        }
      } else if (activeView === 'chain') {
        const res = await fetchDerivativesOIAnalysis(underlying);
        setChainData(res);
      } else if (activeView === 'carry') {
        const res = await fetchFuturesCarry();
        setCarryData(res);
      } else if (activeView === 'rsi') {
        const res = await fetchRSIMatrix();
        setRsiData(res);
      } else if (activeView === 'volsurf') {
        if (!chainData) {
          const res = await fetchDerivativesOIAnalysis(underlying);
          setChainData(res);
        }
      }
      setLastRefreshed(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch options data');
    } finally {
      setLoading(false);
    }
  }, [activeView, underlying, selectedApexStrike]);

  useEffect(() => {
    loadViewData();
  }, [loadViewData]);

  const handleLaunchTrade = (sym: string, side: 'BUY' | 'SELL', price: number) => {
    openQuickTrade({
      symbol: sym,
      initialTxType: side,
      initialPrice: price
    });
  };

  // Derive Wall strikes for Chain view
  const chainWalls = useMemo(() => {
    if (!chainData?.chain || !Array.isArray(chainData.chain)) return { callWall: 0, putWall: 0 };
    let maxCeOi = 0;
    let callWall = 0;
    let maxPeOi = 0;
    let putWall = 0;
    chainData.chain.forEach((row: any) => {
      const ceOi = Number(row?.ce?.oi ?? 0);
      const peOi = Number(row?.pe?.oi ?? 0);
      if (ceOi > maxCeOi) {
        maxCeOi = ceOi;
        callWall = row.strike;
      }
      if (peOi > maxPeOi) {
        maxPeOi = peOi;
        putWall = row.strike;
      }
    });
    return { callWall, putWall };
  }, [chainData]);

  // #24: Max Pain & Strike Gravity Curve (real option-writer payout across strikes)
  const maxPainCurve = useMemo(() => {
    const rows = Array.isArray(chainData?.chain) ? [...chainData.chain] : [];
    if (rows.length < 2) return null;

    const sorted = rows
      .map((r: any) => ({
        strike: Number(r.strike),
        ceOi: Number(r?.ce?.oi ?? 0),
        peOi: Number(r?.pe?.oi ?? 0),
      }))
      .filter((r) => Number.isFinite(r.strike))
      .sort((a, b) => a.strike - b.strike);

    if (sorted.length < 2) return null;

    const points = sorted.map((candidate) => {
      let callPayout = 0;
      let putPayout = 0;
      for (const leg of sorted) {
        if (candidate.strike > leg.strike) {
          callPayout += (candidate.strike - leg.strike) * leg.ceOi;
        } else if (candidate.strike < leg.strike) {
          putPayout += (leg.strike - candidate.strike) * leg.peOi;
        }
      }
      return {
        strike: candidate.strike,
        callPayout,
        putPayout,
        totalPayout: callPayout + putPayout,
      };
    });

    const width = 760;
    const height = 220;
    const margin = { top: 24, right: 24, bottom: 32, left: 62 };

    const minStrike = points[0].strike;
    const maxStrike = points[points.length - 1].strike;
    const maxPayout = d3.max(points, (d) => d.totalPayout) || 1;

    const xScale = d3.scaleLinear()
      .domain([minStrike, maxStrike])
      .range([margin.left, width - margin.right]);

    const yScale = d3.scaleLinear()
      .domain([0, maxPayout * 1.08])
      .range([height - margin.bottom, margin.top]);

    const totalArea = d3.area<typeof points[number]>()
      .x((d) => xScale(d.strike))
      .y0(height - margin.bottom)
      .y1((d) => yScale(d.totalPayout))
      .curve(d3.curveMonotoneX);

    const totalLine = d3.line<typeof points[number]>()
      .x((d) => xScale(d.strike))
      .y((d) => yScale(d.totalPayout))
      .curve(d3.curveMonotoneX);

    const callLine = d3.line<typeof points[number]>()
      .x((d) => xScale(d.strike))
      .y((d) => yScale(d.callPayout))
      .curve(d3.curveMonotoneX);

    const putLine = d3.line<typeof points[number]>()
      .x((d) => xScale(d.strike))
      .y((d) => yScale(d.putPayout))
      .curve(d3.curveMonotoneX);

    const liveMaxPainStrike = Number(chainData?.max_pain_strike);
    const minPainPoint = points.reduce((best, cur) =>
      cur.totalPayout < best.totalPayout ? cur : best, points[0]
    );
    const maxPainPoint = points.find((p) => p.strike === liveMaxPainStrike) || minPainPoint;

    return {
      width,
      height,
      margin,
      points: points.map((p) => ({
        ...p,
        x: xScale(p.strike),
        y: yScale(p.totalPayout),
      })),
      areaPath: totalArea(points) || '',
      totalLinePath: totalLine(points) || '',
      callLinePath: callLine(points) || '',
      putLinePath: putLine(points) || '',
      xTicks: xScale.ticks(Math.min(9, points.length)).map((t) => ({
        value: t,
        x: xScale(t),
      })),
      yTicks: yScale.ticks(4).map((t) => ({
        value: t,
        y: yScale(t),
      })),
      maxPainPoint: {
        ...maxPainPoint,
        x: xScale(maxPainPoint.strike),
        y: yScale(maxPainPoint.totalPayout),
      },
      callWallX: chainWalls.callWall >= minStrike && chainWalls.callWall <= maxStrike
        ? xScale(chainWalls.callWall)
        : null,
      putWallX: chainWalls.putWall >= minStrike && chainWalls.putWall <= maxStrike
        ? xScale(chainWalls.putWall)
        : null,
    };
  }, [chainData, chainWalls]);

  // Calibrated Hagan 2002 SABR & Gatheral SVI Volatility Smile curve (zero synthetic fallback)
  const volSmileCurve = useMemo(() => {
    const pts: any[] = chainData?.vol_smile?.points || [];
    if (pts.length < 4) return null;

    const width = 760;
    const height = 210;
    const margin = { top: 18, right: 20, bottom: 30, left: 48 };
    const strikes = pts.map((p) => Number(p.strike));
    const ivs = pts.flatMap((p) => [p.market_iv, p.sabr_iv, p.svi_iv, p.dupire_local_iv].filter((v) => typeof v === 'number' && v > 0));
    if (!ivs.length) return null;

    const minX = Math.min(...strikes);
    const maxX = Math.max(...strikes);
    const minY = Math.max(2, Math.min(...ivs) - 1.5);
    const maxY = Math.max(minY + 4, Math.max(...ivs) + 1.5);

    const xScale = d3.scaleLinear().domain([minX, maxX]).range([margin.left, width - margin.right]);
    const yScale = d3.scaleLinear().domain([minY, maxY]).range([height - margin.bottom, margin.top]);

    const sabrPts = pts.filter((p) => typeof p.sabr_iv === 'number' && p.sabr_iv > 0);
    const sviPts = pts.filter((p) => typeof p.svi_iv === 'number' && p.svi_iv > 0);
    const dupirePts = pts.filter((p) => typeof p.dupire_local_iv === 'number' && p.dupire_local_iv > 0);
    const mkLine = (key: 'sabr_iv' | 'svi_iv' | 'dupire_local_iv') =>
      d3.line<any>()
        .x((d) => xScale(Number(d.strike)))
        .y((d) => yScale(Number(d[key])))
        .curve(d3.curveMonotoneX);

    const fwd = Number(chainData?.vol_smile?.forward || chainData?.forward_price || chainData?.spot_price || 0);
    const edgeRich = pts.filter((p) => p.signal === 'OVERPRICED_WING_SELL');
    const edgeCheap = pts.filter((p) => p.signal === 'UNDERPRICED_TAIL_BUY');

    return {
      width,
      height,
      margin,
      points: pts.map((p) => ({
        ...p,
        x: xScale(Number(p.strike)),
        y: yScale(Number(p.market_iv)),
      })),
      sabrPath: sabrPts.length >= 2 ? (mkLine('sabr_iv')(sabrPts) || '') : '',
      sviPath: sviPts.length >= 2 ? (mkLine('svi_iv')(sviPts) || '') : '',
      dupirePath: dupirePts.length >= 2 ? (mkLine('dupire_local_iv')(dupirePts) || '') : '',
      xTicks: xScale.ticks(Math.min(8, pts.length)).map((t) => ({ value: t, x: xScale(t) })),
      yTicks: yScale.ticks(4).map((t) => ({ value: t, y: yScale(t) })),
      forwardX: fwd >= minX && fwd <= maxX ? xScale(fwd) : null,
      fwd,
      sabrParams: chainData?.vol_smile?.sabr_params,
      sviParams: chainData?.vol_smile?.svi_params,
      localSkewRatio: chainData?.vol_smile?.local_skew_ratio,
      butterflyArbFree: chainData?.vol_smile?.butterfly_arb_free,
      edgeRichCount: edgeRich.length,
      edgeCheapCount: edgeCheap.length,
    };
  }, [chainData]);

  // #25: Diverging D3 color scale for Multi-Timeframe RSI Heatmap
  const rsiColorScale = useMemo(
    () => d3.scaleDiverging<string>(d3.interpolateRdYlGn).domain([20, 50, 80]).clamp(true),
    []
  );

  const isCurrentViewLoading = loading && (
    (activeView === 'clock' && !clockData) ||
    (activeView === 'apex' && !apexData) ||
    (activeView === 'chain' && !chainData) ||
    (activeView === 'volsurf' && !chainData) ||
    (activeView === 'carry' && !carryData) ||
    (activeView === 'rsi' && !rsiData)
  );

  return (
    <div className={`options-matrix-shell ${isCockpit ? 'is-cockpit' : ''}`}>
      {/* Top Header & Telemetry / Cockpit Bar */}
      {isCockpit ? (
        <div className="om-cockpit-bar">
          <div className="om-cockpit-tabs" role="tablist">
            <button
              className={`om-cockpit-tab ${activeView === 'clock' ? 'active' : ''}`}
              onClick={() => setActiveView('clock')}
              title="Radial Option Clock (Time Windows)"
            >
              <Clock size={12} />
              <span>Clock</span>
            </button>
            <button
              className={`om-cockpit-tab ${activeView === 'apex' ? 'active' : ''}`}
              onClick={() => setActiveView('apex')}
              title="Option Apex (Candle Buildup)"
            >
              <Activity size={12} />
              <span>Apex</span>
            </button>
            <button
              className={`om-cockpit-tab ${activeView === 'chain' ? 'active' : ''}`}
              onClick={() => setActiveView('chain')}
              title="Option Chain &amp; Walls"
            >
              <Layers size={12} />
              <span>Chain</span>
            </button>
            <button
              className={`om-cockpit-tab ${activeView === 'carry' ? 'active' : ''}`}
              onClick={() => setActiveView('carry')}
              title="Futures Carry Screener"
            >
              <TrendingUp size={12} />
              <span>Carry</span>
            </button>
            <button
              className={`om-cockpit-tab ${activeView === 'rsi' ? 'active' : ''}`}
              onClick={() => setActiveView('rsi')}
              title="Multi-Timeframe RSI Radar"
            >
              <Gauge size={12} />
              <span>RSI</span>
            </button>
            <button
              className={`om-cockpit-tab ${activeView === 'volsurf' ? 'active' : ''}`}
              onClick={() => setActiveView('volsurf')}
              title="3D Volatility Surface & Skew Landscape"
            >
              <Rotate3d size={12} />
              <span>Vol 3D</span>
            </button>
          </div>

          <div className="om-cockpit-controls">
            <div className="om-underlying-selector mini">
              {(['NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(u => (
                <button
                  key={u}
                  className={`om-underlying-btn mini ${underlying === u ? 'active' : ''}`}
                  onClick={() => handleSelectUnderlying(u)}
                >
                  {u}
                </button>
              ))}
            </div>

            <button onClick={loadViewData} disabled={loading} className="om-refresh-btn mini" title="Refresh Feed">
              <RefreshCw size={12} className={loading ? 'spinning' : ''} />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="om-header">
            <div className="om-title-group">
              <div className="om-badge">INSTITUTIONAL DERIVATIVES SUITE</div>
              <h2 className="om-title">Institutional Options &amp; Flow Matrix</h2>
              <p className="om-subtitle">
                TradeFinder Option Clock time-window flows, Option Apex candle buildups, Max Pain walls, and Futures carry screener.
              </p>
            </div>

            <div className="om-top-controls">
              <div className="om-underlying-selector">
                {(['NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(u => (
                  <button
                    key={u}
                    className={`om-underlying-btn ${underlying === u ? 'active' : ''}`}
                    onClick={() => handleSelectUnderlying(u)}
                  >
                    {u}
                  </button>
                ))}
              </div>

              <button onClick={loadViewData} disabled={loading} className="om-refresh-btn" title="Refresh Feed">
                <RefreshCw size={14} className={loading ? 'spinning' : ''} />
                <span>{lastRefreshed || 'Update'}</span>
              </button>
              <SectionHelpButton guideKey="labOptions" title="Option Clock & Max Pain Guide" />
            </div>
          </div>

          {/* Sub-View Navigation Tabs */}
          <div className="om-view-tabs" role="tablist">
            <button
              className={`om-tab-btn ${activeView === 'clock' ? 'active' : ''}`}
              onClick={() => setActiveView('clock')}
            >
              <Clock size={14} />
              <span>Option Clock (Time Windows)</span>
            </button>

            <button
              className={`om-tab-btn ${activeView === 'apex' ? 'active' : ''}`}
              onClick={() => setActiveView('apex')}
            >
              <Activity size={14} />
              <span>Option Apex (Candle Buildup)</span>
            </button>

            <button
              className={`om-tab-btn ${activeView === 'chain' ? 'active' : ''}`}
              onClick={() => setActiveView('chain')}
            >
              <Layers size={14} />
              <span>Live Option Chain &amp; Walls</span>
            </button>

            <button
              className={`om-tab-btn ${activeView === 'carry' ? 'active' : ''}`}
              onClick={() => setActiveView('carry')}
            >
              <TrendingUp size={14} />
              <span>Futures Basis &amp; Carry Screener</span>
            </button>

            <button
              className={`om-tab-btn ${activeView === 'rsi' ? 'active' : ''}`}
              onClick={() => setActiveView('rsi')}
            >
              <Gauge size={14} />
              <span>Multi-Timeframe RSI Radar</span>
            </button>

            <button
              className={`om-tab-btn ${activeView === 'volsurf' ? 'active' : ''}`}
              onClick={() => setActiveView('volsurf')}
            >
              <Rotate3d size={14} />
              <span>3D Volatility Surface &amp; Skew</span>
            </button>
          </div>
        </>
      )}

      {/* Error Message */}
      {error && (
        <div className="om-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isCurrentViewLoading && (
        <div className="om-loading-state">
          <RefreshCw size={24} className="spinning" />
          <p>Synthesizing institutional option Greeks and order flow delta...</p>
        </div>
      )}

      {/* SUB-VIEW 1: OPTION CLOCK */}
      {activeView === 'clock' && !isCurrentViewLoading && (!clockData || !clockData.windows?.length) && (
        <div className="om-empty-state">
          <Clock size={36} className="text-muted" />
          <h4 style={{ fontWeight: 600, fontSize: 16 }}>Option Clock Telemetry Unavailable</h4>
          <p style={{ maxWidth: 440, fontSize: 13, color: '#94a3b8' }}>Live session order flow telemetry could not be loaded for {underlying}.</p>
          <button className="om-retry-btn" onClick={loadViewData}>
            <RefreshCw size={14} /> Refresh Data
          </button>
        </div>
      )}

      {activeView === 'clock' && !isCurrentViewLoading && clockData && clockData.windows?.length > 0 && (() => {
        const selectedWindow = clockData.windows.find(
          (w: any) => w.window_id?.toUpperCase() === selectedClockWindowId?.toUpperCase()
        ) || clockData.windows[0];
        const isSelectedBull = selectedWindow?.sentiment?.includes('BULLISH');
        const selectedNetFlow = selectedWindow?.net_flow_contracts ?? selectedWindow?.net_delta_flow ?? 0;
        const selectedCallDelta = selectedWindow?.call_delta_oi ?? 0;
        const selectedPutDelta = selectedWindow?.put_delta_oi ?? 0;
        const cumFlow = clockData?.cumulative_net_flow_contracts ?? 0;

        const arcAngles: Record<string, { start: number; end: number; labelTime: string }> = {
          w1: { start: -90, end: -46.8, labelTime: '09:15 - 10:00' },
          w2: { start: -46.8, end: 39.6, labelTime: '10:00 - 11:30' },
          w3: { start: 39.6, end: 126, labelTime: '11:30 - 13:00' },
          w4: { start: 126, end: 212.4, labelTime: '13:00 - 14:30' },
          w5: { start: 212.4, end: 270, labelTime: '14:30 - 15:30' },
        };

        const degToRad = (deg: number) => (deg * Math.PI) / 180;
        const maxOiDelta = d3.max(
          clockData.windows as any[],
          (w: any) => Math.abs(Number(w.call_delta_oi ?? 0)) + Math.abs(Number(w.put_delta_oi ?? 0))
        ) || 1;
        const maxPcrVelocity = d3.max(
          clockData.windows as any[],
          (w: any) => Math.abs(Number(w.pcr_velocity ?? 0))
        ) || 1;

        const sectorRadiusScale = d3.scaleLinear()
          .domain([0, maxOiDelta])
          .range([92, 132])
          .clamp(true);

        const sectorOpacityScale = d3.scaleLinear()
          .domain([0, maxPcrVelocity])
          .range([0.24, 0.72])
          .clamp(true);

        const pcrRimThicknessScale = d3.scaleLinear()
          .domain([0, maxPcrVelocity])
          .range([2.5, 6.5])
          .clamp(true);

        const d3ArcGen = d3.arc<{
          innerRadius: number;
          outerRadius: number;
          startAngle: number;
          endAngle: number;
        }>()
          .padAngle(0.035)
          .cornerRadius(4);

        return (
          <div className="om-view-content anim-slide-up">
            {/* Top Telemetry Strip */}
            <div className="om-clock-overview-card">
              <div className="om-overview-item">
                <span className="om-overview-label">UNDERLYING SPOT</span>
                <span className="om-overview-val font-mono">{formatCurrency(clockData.spot_price)}</span>
              </div>
              <div className="om-overview-item">
                <span className="om-overview-label">NET SESSION FLOW</span>
                <span className={`om-overview-val font-mono ${cumFlow >= 0 ? 'text-emerald' : 'text-rose'}`}>
                  {cumFlow >= 0 ? `+${formatNumber(cumFlow)} Lots` : `${formatNumber(cumFlow)} Lots`}
                </span>
              </div>
              <div className="om-overview-item">
                <span className="om-overview-label">INSTITUTIONAL REGIME</span>
                <span className="om-overview-badge font-bold">
                  {clockData.overall_institutional_bias ? clockData.overall_institutional_bias.replace(/_/g, ' ') : 'BALANCED'}
                </span>
              </div>
            </div>

            {/* Interactive Radial Clock Dial & Telemetry Arena */}
            <div className="om-radial-clock-arena">
              {/* Dial Canvas */}
              <div className="om-radial-clock-dial-box">
                <svg viewBox="0 0 340 340" className="om-clock-svg">
                  <defs>
                    <filter id="dialGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <linearGradient id="radarSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="var(--accent-cyan, #06b6d4)" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="var(--accent-cyan, #06b6d4)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Concentric Guide Rings */}
                  <circle cx="170" cy="170" r="150" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
                  <circle cx="170" cy="170" r="130" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="3 3" />
                  <circle cx="170" cy="170" r="85" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

                  {/* Phase Polar Histogram Sectors (D3.js d3.arc + d3.scaleLinear) */}
                  <g transform="translate(170, 170)">
                    {clockData.windows.map((w: any) => {
                      const angles = arcAngles[w.window_id?.toLowerCase()] || { start: 0, end: 72, labelTime: '' };
                      const startAngle = degToRad(angles.start);
                      const endAngle = degToRad(angles.end);
                      const isSelected = selectedClockWindowId?.toUpperCase() === w.window_id?.toUpperCase();
                      const isHovered = hoveredClockWindowId?.toUpperCase() === w.window_id?.toUpperCase();
                      const isBull = w.sentiment?.includes('BULLISH');
                      const arcColor = isBull ? 'var(--accent-emerald, #10b981)' : 'var(--accent-rose, #f43f5e)';

                      const callDelta = Math.abs(Number(w.call_delta_oi ?? 0));
                      const putDelta = Math.abs(Number(w.put_delta_oi ?? 0));
                      const totalDelta = callDelta + putDelta;
                      const pcrVel = Math.abs(Number(w.pcr_velocity ?? 0));

                      const outerR = sectorRadiusScale(totalDelta);
                      const rimThick = pcrRimThicknessScale(pcrVel);
                      const fillOpacity = isSelected || isHovered
                        ? Math.min(0.92, sectorOpacityScale(pcrVel) + 0.25)
                        : sectorOpacityScale(pcrVel);

                      const sectorPath = d3ArcGen({
                        innerRadius: 74,
                        outerRadius: outerR,
                        startAngle,
                        endAngle,
                      }) || '';

                      const rimPath = d3ArcGen({
                        innerRadius: outerR - rimThick,
                        outerRadius: outerR,
                        startAngle,
                        endAngle,
                      }) || '';

                      return (
                        <g
                          key={w.window_id}
                          onClick={() => setSelectedClockWindowId(w.window_id)}
                          onMouseEnter={() => setHoveredClockWindowId(w.window_id)}
                          onMouseLeave={() => setHoveredClockWindowId(null)}
                          style={{ cursor: 'pointer' }}
                          className="clock-phase-arc"
                        >
                          <title>
                            {`${w.window_name} (${w.time_range}) | Call Δ: ${formatNumber(w.call_delta_oi ?? 0)} | Put Δ: ${formatNumber(w.put_delta_oi ?? 0)} | PCR Vel: ${w.pcr_velocity ?? 0}`}
                          </title>
                          <path
                            d={sectorPath}
                            fill={arcColor}
                            fillOpacity={fillOpacity}
                            stroke={arcColor}
                            strokeWidth={isSelected ? 1.5 : 0.8}
                            strokeOpacity={isSelected || isHovered ? 0.95 : 0.4}
                            filter={isSelected ? 'url(#dialGlow)' : undefined}
                          />
                          <path
                            d={rimPath}
                            fill={arcColor}
                            fillOpacity={isSelected || isHovered ? 1 : 0.7}
                          />
                        </g>
                      );
                    })}
                  </g>

                  {/* Radar Sweeping Hand */}
                  <g className="anim-radar-spin" style={{ transformOrigin: '170px 170px' }}>
                    <line 
                      x1="170" 
                      y1="170" 
                      x2="170" 
                      y2="35" 
                      stroke="url(#radarSweepGrad)" 
                      strokeWidth="2" 
                    />
                    <circle cx="170" cy="35" r="3" fill="var(--accent-cyan, #06b6d4)" filter="url(#dialGlow)" />
                  </g>

                  {/* Hour Marker Ticks & Time Labels */}
                  {[
                    { angle: -90, label: '09:15' },
                    { angle: -46.8, label: '10:00' },
                    { angle: 39.6, label: '11:30' },
                    { angle: 126, label: '13:00' },
                    { angle: 212.4, label: '14:30' },
                  ].map((tick, i) => {
                    const pos = polarToCartesian(170, 170, 140, tick.angle);
                    return (
                      <text
                        key={i}
                        x={pos.x}
                        y={pos.y + 4}
                        textAnchor="middle"
                        fill="var(--text-muted, #64748b)"
                        fontSize="9"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {tick.label}
                      </text>
                    );
                  })}

                  {/* Center Digital Hub */}
                  <circle 
                    cx="170" 
                    cy="170" 
                    r="68" 
                    fill="var(--bg-card, #131722)" 
                    stroke="var(--border-subtle, #242b3d)" 
                    strokeWidth="1.5" 
                  />
                  <circle 
                    cx="170" 
                    cy="170" 
                    r="64" 
                    fill={isSelectedBull ? 'rgba(16, 185, 129, 0.08)' : 'rgba(244, 63, 94, 0.08)'} 
                  />

                  <text x="170" y="145" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="9" fontWeight="700" letterSpacing="0.08em">
                    OPTION CLOCK
                  </text>
                  <text x="170" y="165" textAnchor="middle" fill="var(--text-primary, #f8fafc)" fontSize="13" fontWeight="800">
                    {selectedWindow?.window_name}
                  </text>
                  <text 
                    x="170" 
                    y="185" 
                    textAnchor="middle" 
                    fill={isSelectedBull ? 'var(--accent-emerald, #10b981)' : 'var(--accent-rose, #f43f5e)'} 
                    fontSize="11" 
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {selectedNetFlow >= 0 ? `+${formatNumber(selectedNetFlow)}` : formatNumber(selectedNetFlow)} Lots
                  </text>
                  <text x="170" y="202" textAnchor="middle" fill="var(--text-secondary, #94a3b8)" fontSize="8.5" fontFamily="monospace">
                    {selectedWindow?.time_range}
                  </text>
                </svg>
              </div>

              {/* Active Window Detail Panel */}
              <div className="om-clock-active-detail-card">
                <div className="om-active-detail-header">
                  <div>
                    <span className="om-badge">PHASE {selectedWindow?.window_id?.toUpperCase()} TELEMETRY</span>
                    <h3 className="om-active-phase-title">{selectedWindow?.window_name}</h3>
                    <span className="om-active-phase-time font-mono">{selectedWindow?.time_range}</span>
                  </div>
                  <span className={`om-clock-tag ${isSelectedBull ? 'tag-bull' : 'tag-bear'}`}>
                    {selectedWindow?.sentiment}
                  </span>
                </div>

                <p className="om-active-desc">{selectedWindow?.flow_description}</p>

                {/* Delta Balance Progress Meter */}
                <div className="om-delta-meter-wrap">
                  <div className="om-delta-meter-labels">
                    <span className="text-rose font-mono">Call OI Delta: {selectedCallDelta > 0 ? `+${formatNumber(selectedCallDelta)}` : formatNumber(selectedCallDelta)}</span>
                    <span className="text-emerald font-mono">Put OI Delta: {selectedPutDelta > 0 ? `+${formatNumber(selectedPutDelta)}` : formatNumber(selectedPutDelta)}</span>
                  </div>
                  <div className="om-delta-meter-bar">
                    <div 
                      className="om-delta-meter-call" 
                      style={{ 
                        width: `${Math.max(10, Math.min(90, (Math.abs(selectedCallDelta) / (Math.abs(selectedCallDelta) + Math.abs(selectedPutDelta) || 1)) * 100))}%` 
                      }} 
                    />
                    <div 
                      className="om-delta-meter-put" 
                      style={{ 
                        width: `${Math.max(10, Math.min(90, (Math.abs(selectedPutDelta) / (Math.abs(selectedCallDelta) + Math.abs(selectedPutDelta) || 1)) * 100))}%` 
                      }} 
                    />
                  </div>
                </div>

                <div className="om-active-metrics-grid">
                  <div className="om-active-metric-tile">
                    <span className="om-tile-label">SESSION TURNOVER</span>
                    <span className="om-tile-val font-mono">₹{selectedWindow?.turnover_cr} Cr</span>
                  </div>
                  <div className="om-active-metric-tile">
                    <span className="om-tile-label">PCR VELOCITY</span>
                    <span className="om-tile-val font-mono text-amber">{selectedWindow?.pcr_velocity}</span>
                  </div>
                  <div className="om-active-metric-tile">
                    <span className="om-tile-label">INSTITUTIONAL DELTA</span>
                    <span className={`om-tile-val font-mono ${isSelectedBull ? 'text-emerald' : 'text-rose'}`}>
                      {selectedNetFlow >= 0 ? `+${formatNumber(selectedNetFlow)}` : formatNumber(selectedNetFlow)}
                    </span>
                  </div>
                </div>

                <button 
                  className="om-trade-active-btn"
                  onClick={() => handleLaunchTrade(`${underlying}24DEC`, isSelectedBull ? 'BUY' : 'SELL', clockData.spot_price)}
                >
                  <Zap size={13} />
                  <span>Trade {underlying} ATM Option</span>
                </button>
              </div>
            </div>

            {/* Timeline Phase Strip */}
            {isCockpit ? (
              <div className="om-cockpit-phase-strip">
                {clockData.windows.map((w: any) => {
                  const isBull = w.sentiment?.includes('BULLISH');
                  const isSelected = selectedClockWindowId?.toUpperCase() === w.window_id?.toUpperCase();
                  const netDelta = w.net_flow_contracts ?? w.net_delta_flow ?? 0;
                  return (
                    <button
                      key={w.window_id}
                      type="button"
                      className={`om-cockpit-phase-chip ${isBull ? 'bull' : 'bear'} ${isSelected ? 'active' : ''}`}
                      onClick={() => setSelectedClockWindowId(w.window_id)}
                      title={`${w.window_name} (${w.time_range})`}
                    >
                      <div className="phase-chip-top">
                        <span className="phase-chip-id">{w.window_id}</span>
                        <span className="phase-chip-time font-mono">{w.time_range.split(' - ')[0]}</span>
                      </div>
                      <div className="phase-chip-name">{w.window_name}</div>
                      <div className={`phase-chip-delta font-mono ${netDelta >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {netDelta >= 0 ? `+${formatNumber(netDelta)}` : formatNumber(netDelta)}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="om-clock-timeline-grid">
                {clockData.windows.map((w: any) => {
                  const isBull = w.sentiment?.includes('BULLISH');
                  const isSelected = selectedClockWindowId?.toUpperCase() === w.window_id?.toUpperCase();
                  const wCallDelta = w.call_delta_oi ?? 0;
                  const wPutDelta = w.put_delta_oi ?? 0;

                  return (
                    <div 
                      key={w.window_id} 
                      className={`om-clock-card ${isBull ? 'bullish-clock' : 'bearish-clock'} ${isSelected ? 'selected-phase-card' : ''}`}
                      onClick={() => setSelectedClockWindowId(w.window_id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="om-clock-card-header">
                        <span className="om-clock-time font-mono">{w.time_range}</span>
                        <span className={`om-clock-tag ${isBull ? 'tag-bull' : 'tag-bear'}`}>
                          {w.sentiment}
                        </span>
                      </div>

                      <h4 className="om-clock-name">{w.window_name}</h4>
                      <p className="om-clock-desc">{w.flow_description}</p>

                      <div className="om-clock-metrics-grid">
                        <div className="om-clock-metric">
                          <span className="om-clock-sublabel">CALL DELTA OI</span>
                          <span className="om-clock-subval font-mono text-rose">
                            {wCallDelta > 0 ? `+${formatNumber(wCallDelta)}` : formatNumber(wCallDelta)}
                          </span>
                        </div>
                        <div className="om-clock-metric">
                          <span className="om-clock-sublabel">PUT DELTA OI</span>
                          <span className="om-clock-subval font-mono text-emerald">
                            {wPutDelta > 0 ? `+${formatNumber(wPutDelta)}` : formatNumber(wPutDelta)}
                          </span>
                        </div>
                        <div className="om-clock-metric">
                          <span className="om-clock-sublabel">TURNOVER</span>
                          <span className="om-clock-subval font-mono">₹{w.turnover_cr} Cr</span>
                        </div>
                        <div className="om-clock-metric">
                          <span className="om-clock-sublabel">PCR VELOCITY</span>
                          <span className="om-clock-subval font-mono text-amber">{w.pcr_velocity}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-VIEW 2: OPTION APEX */}
      {activeView === 'apex' && !isCurrentViewLoading && (!apexData || apexData.status === 'unavailable' || !apexData.bars?.length || !apexData.bars.some((b: any) => b.ce && b.pe)) && (
        <div className="om-empty-state">
          <Activity size={36} className="text-muted" />
          <h4 style={{ fontWeight: 600, fontSize: 16 }}>Option Apex Buildup Unavailable</h4>
          <p style={{ maxWidth: 460, fontSize: 13, color: '#94a3b8' }}>
            {apexData?.message || `Candle-by-candle open interest telemetry is currently unavailable for ${underlying}.`}
          </p>
          <button className="om-retry-btn" onClick={loadViewData}>
            <RefreshCw size={14} /> Refresh Data
          </button>
        </div>
      )}

      {activeView === 'apex' && !isCurrentViewLoading && apexData && apexData.status !== 'unavailable' && apexData.bars?.length > 0 && apexData.bars.some((b: any) => b.ce && b.pe) && (
        <div className="om-view-content">
          <div className="om-apex-control-bar">
            <div className="om-apex-title-area">
              <span className="om-badge">CANDLE-BY-CANDLE OI MATRIX</span>
              <h3 className="om-subheading">Strike: {apexData.analyzed_strike} ({underlying})</h3>
            </div>

            <div className="om-apex-summary-badges">
              <div className="om-apex-profile-card">
                <span className="om-profile-title text-rose">CALL (CE) BUILDUPS</span>
                <div className="om-profile-pills">
                  <span>Long: {apexData.ce_profile?.long_buildup_bars ?? 0}</span>
                  <span>Short: {apexData.ce_profile?.short_buildup_bars ?? 0}</span>
                  <span>Covering: {apexData.ce_profile?.short_covering_bars ?? 0}</span>
                  <span>Unwind: {apexData.ce_profile?.long_unwinding_bars ?? 0}</span>
                </div>
              </div>
              <div className="om-apex-profile-card">
                <span className="om-profile-title text-emerald">PUT (PE) BUILDUPS</span>
                <div className="om-profile-pills">
                  <span>Long: {apexData.pe_profile?.long_buildup_bars ?? 0}</span>
                  <span>Short: {apexData.pe_profile?.short_buildup_bars ?? 0}</span>
                  <span>Covering: {apexData.pe_profile?.short_covering_bars ?? 0}</span>
                  <span>Unwind: {apexData.pe_profile?.long_unwinding_bars ?? 0}</span>
                </div>
              </div>
            </div>
          </div>

          {chainData.chain_sanity?.atm_benchmark && (
            <div className="om-sanity-strip">
              <span className="om-sanity-pill mono">
                ATM 0.4·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_call_04)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_call)}</strong>
              </span>
              <span className="om-sanity-pill mono">
                Straddle 0.8·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_straddle_08)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_straddle)}</strong>{' '}
                ({chainData.chain_sanity.atm_benchmark.straddle_diff_pct > 0 ? '+' : ''}{chainData.chain_sanity.atm_benchmark.straddle_diff_pct}%)
              </span>
              <span className={`om-sanity-pill mono ${chainData.chain_sanity.parity_anomalies_count > 0 ? 'warn' : ''}`}>
                Put–Call Parity Anomalies: <strong>{chainData.chain_sanity.parity_anomalies_count}</strong>
              </span>
            </div>
          )}

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th colSpan={4} className="text-center bg-rose-subtle">CALLS (CE)</th>
                  <th className="text-center bg-neutral">TIME</th>
                  <th colSpan={4} className="text-center bg-emerald-subtle">PUTS (PE)</th>
                </tr>
                <tr>
                  <th>PRICE (LTP)</th>
                  <th>OI</th>
                  <th>DELTA OI</th>
                  <th>BUILDUP</th>
                  <th className="text-center font-mono">15m BAR</th>
                  <th>PRICE (LTP)</th>
                  <th>OI</th>
                  <th>DELTA OI</th>
                  <th>BUILDUP</th>
                </tr>
              </thead>
              <tbody>
                {apexPagination.paginatedItems.map((bar: any) => {
                  const ceOi = bar.ce?.oi ?? 0;
                  const ceDeltaOi = bar.ce?.delta_oi ?? 0;
                  const peOi = bar.pe?.oi ?? 0;
                  const peDeltaOi = bar.pe?.delta_oi ?? 0;
                  return (
                    <tr key={bar.bar_index}>
                      <td className="font-mono">{formatCurrency(bar.ce?.price ?? 0)}</td>
                      <td className="font-mono text-muted">{formatNumber(ceOi)}</td>
                      <td className={`font-mono ${ceDeltaOi >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {ceDeltaOi > 0 ? `+${formatNumber(ceDeltaOi)}` : formatNumber(ceDeltaOi)}
                      </td>
                      <td>
                        <span className={`om-buildup-pill ${(bar.ce?.buildup || 'neutral').toLowerCase()}`}>
                          {(bar.ce?.buildup || 'NEUTRAL').replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="text-center font-mono font-bold bg-neutral">{bar.time}</td>

                      <td className="font-mono">{formatCurrency(bar.pe?.price ?? 0)}</td>
                      <td className="font-mono text-muted">{formatNumber(peOi)}</td>
                      <td className={`font-mono ${peDeltaOi >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {peDeltaOi > 0 ? `+${formatNumber(peDeltaOi)}` : formatNumber(peDeltaOi)}
                      </td>
                      <td>
                        <span className={`om-buildup-pill ${(bar.pe?.buildup || 'neutral').toLowerCase()}`}>
                          {(bar.pe?.buildup || 'NEUTRAL').replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(apexData?.bars?.length || 0) > 0 && (
            <TablePagination
              currentPage={apexPagination.currentPage}
              totalItems={apexPagination.totalItems}
              pageSize={apexPagination.pageSize}
              onPageChange={apexPagination.setCurrentPage}
              onPageSizeChange={apexPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      )}

      {/* SUB-VIEW 3: LIVE OPTION CHAIN & WALLS */}
      {activeView === 'chain' && !isCurrentViewLoading && (!chainData || !chainData.chain?.length) && (
        <div className="om-empty-state">
          <Layers size={36} className="text-muted" />
          <h4 style={{ fontWeight: 600, fontSize: 16 }}>Live Option Chain Unavailable</h4>
          <p style={{ maxWidth: 440, fontSize: 13, color: '#94a3b8' }}>Option chain strike wall telemetry could not be loaded for {underlying}.</p>
          <button className="om-retry-btn" onClick={loadViewData}>
            <RefreshCw size={14} /> Refresh Data
          </button>
        </div>
      )}

      {activeView === 'chain' && !isCurrentViewLoading && chainData && chainData.chain?.length > 0 && (
        <div className="om-view-content">
          <div className="om-walls-banner">
            <div className="om-wall-item max-pain">
              <span className="om-wall-label">MAX PAIN STRIKE</span>
              <span className="om-wall-val font-mono">{chainData.max_pain_strike}</span>
              <span className="om-wall-sub">Theoretical Expiry Target</span>
            </div>
            <div className="om-wall-item call-wall">
              <span className="om-wall-label">CALL RESISTANCE WALL</span>
              <span className="om-wall-val font-mono text-rose">{chainWalls.callWall}</span>
              <span className="om-wall-sub">Major Ceiling Barrier</span>
            </div>
            <div className="om-wall-item put-wall">
              <span className="om-wall-label">PUT SUPPORT WALL</span>
              <span className="om-wall-val font-mono text-emerald">{chainWalls.putWall}</span>
              <span className="om-wall-sub">Major Floor Base</span>
            </div>
            <div className="om-wall-item pcr">
              <span className="om-wall-label">PUT-CALL RATIO (PCR)</span>
              <span className="om-wall-val font-mono text-amber">{chainData.pcr}</span>
              <span className="om-wall-sub">{chainData.sentiment}</span>
            </div>
            {chainData.gex && (
              <div className="om-wall-item">
                <span className="om-wall-label">DEALER GEX / VANNA</span>
                <span className={`om-wall-val font-mono ${chainData.gex.net_gex_cr >= 0 ? 'text-emerald' : 'text-rose'}`}>
                  {chainData.gex.net_gex_cr >= 0 ? '+' : ''}{chainData.gex.net_gex_cr} Cr
                </span>
                <span className="om-wall-sub">
                  Flip: {chainData.gex.gamma_flip ?? '-'} &middot; Vanna: {chainData.gex.net_vanna_cr ?? 0} Cr
                  {chainData.gex.expected_move_pts ? ` · ±${chainData.gex.expected_move_pts}pt` : ''}
                </span>
              </div>
            )}
          </div>

          {volSmileCurve && (
            <div className="om-d3-card">
              <div className="om-d3-card-header">
                <div>
                  <span className="om-badge">SABR / SVI VOLATILITY SMILE</span>
                  <h4 className="om-d3-card-title">Hagan 2002 SABR &amp; Gatheral SVI Fit vs Live Market IV</h4>
                </div>
                <div className="om-d3-legend">
                  <span className="om-d3-legend-item">
                    <span className="om-d3-dot" style={{ background: 'var(--accent-cyan, #06b6d4)' }} />
                    Market IV
                  </span>
                  {volSmileCurve.sabrPath && (
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: 'var(--accent-amber, #f59e0b)' }} />
                      SABR (ρ={volSmileCurve.sabrParams?.rho ?? '—'})
                    </span>
                  )}
                  {volSmileCurve.sviPath && (
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: 'var(--profit-green, #10b981)' }} />
                      SVI Fit
                    </span>
                  )}
                  {volSmileCurve.dupirePath && (
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: 'var(--accent-violet, #a855f7)' }} />
                      Dupire Local σ{volSmileCurve.localSkewRatio ? ` (${volSmileCurve.localSkewRatio}× skew)` : ''}
                    </span>
                  )}
                  <span className="om-smile-pill">
                    Rich Wings: {volSmileCurve.edgeRichCount} &middot; Cheap Tails: {volSmileCurve.edgeCheapCount}
                    {volSmileCurve.butterflyArbFree === false ? ' · Butterfly Arb!' : ''}
                  </span>
                </div>
              </div>
              <div className="om-d3-svg-wrap">
                <svg viewBox={`0 0 ${volSmileCurve.width} ${volSmileCurve.height}`} className="om-d3-svg" role="img" aria-label="SABR and SVI Implied Volatility Smile Chart">
                  {volSmileCurve.yTicks.map((t) => (
                    <g key={t.value}>
                      <line
                        x1={volSmileCurve.margin.left}
                        y1={t.y}
                        x2={volSmileCurve.width - volSmileCurve.margin.right}
                        y2={t.y}
                        stroke="var(--border-subtle)"
                        strokeDasharray="2 3"
                        strokeWidth="0.9"
                      />
                      <text x={volSmileCurve.margin.left - 8} y={t.y + 3} textAnchor="end" fill="var(--text-muted)" fontSize="10" className="font-mono">
                        {t.value.toFixed(1)}%
                      </text>
                    </g>
                  ))}
                  {volSmileCurve.forwardX !== null && (
                    <line
                      x1={volSmileCurve.forwardX}
                      y1={volSmileCurve.margin.top}
                      x2={volSmileCurve.forwardX}
                      y2={volSmileCurve.height - volSmileCurve.margin.bottom}
                      stroke="var(--text-muted)"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  )}
                  {volSmileCurve.sviPath && (
                    <path d={volSmileCurve.sviPath} fill="none" stroke="var(--profit-green, #10b981)" strokeWidth="1.6" strokeDasharray="4 3" />
                  )}
                  {volSmileCurve.dupirePath && (
                    <path d={volSmileCurve.dupirePath} fill="none" stroke="var(--accent-violet, #a855f7)" strokeWidth="1.5" strokeDasharray="2 3" />
                  )}
                  {volSmileCurve.sabrPath && (
                    <path d={volSmileCurve.sabrPath} fill="none" stroke="var(--accent-amber, #f59e0b)" strokeWidth="2.1" />
                  )}
                  {volSmileCurve.points.map((pt: any) => (
                    <circle
                      key={pt.strike}
                      cx={pt.x}
                      cy={pt.y}
                      r={pt.signal === 'FAIR' ? 3.2 : 4.5}
                      fill={
                        pt.signal === 'OVERPRICED_WING_SELL'
                          ? 'var(--accent-rose, #f43f5e)'
                          : pt.signal === 'UNDERPRICED_TAIL_BUY'
                            ? 'var(--profit-green, #10b981)'
                            : 'var(--accent-cyan, #06b6d4)'
                      }
                    >
                      <title>{`Strike ${pt.strike}: Mkt IV ${pt.market_iv}% | SABR ${pt.sabr_iv ?? '—'}% | Edge ${pt.edge_vol_pct > 0 ? '+' : ''}${pt.edge_vol_pct}% (${pt.signal})`}</title>
                    </circle>
                  ))}
                  {volSmileCurve.xTicks.map((t) => (
                    <text key={t.value} x={t.x} y={volSmileCurve.height - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="10" className="font-mono">
                      {formatNumber(t.value)}
                    </text>
                  ))}
                </svg>
              </div>
            </div>
          )}

          {/* #24: Max Pain & Strike Gravity Curve (D3 line + area) */}
          {maxPainCurve && (
            <div className="om-d3-card">
              <div className="om-d3-card-header">
                <div>
                  <span className="om-badge">STRIKE GRAVITY PROFILE</span>
                  <h4 className="om-d3-card-title">Max Pain &amp; Option-Writer Payout Curve</h4>
                </div>
                <div className="om-d3-legend">
                  <span className="om-d3-legend-item">
                    <span className="om-d3-dot" style={{ background: 'var(--accent-cyan, #06b6d4)' }} />
                    Total Writer Payout
                  </span>
                  <span className="om-d3-legend-item">
                    <span className="om-d3-dot" style={{ background: 'var(--accent-rose, #f43f5e)' }} />
                    Call Payout
                  </span>
                  <span className="om-d3-legend-item">
                    <span className="om-d3-dot" style={{ background: 'var(--accent-emerald, #10b981)' }} />
                    Put Payout
                  </span>
                  <span className="om-d3-legend-item font-mono">
                    Pin: <strong style={{ color: 'var(--accent-amber, #f59e0b)' }}>{maxPainCurve.maxPainPoint.strike}</strong>
                  </span>
                </div>
              </div>

              <div className="om-d3-svg-wrap">
                <svg
                  viewBox={`0 0 ${maxPainCurve.width} ${maxPainCurve.height}`}
                  className="om-d3-svg"
                  onMouseLeave={() => setHoveredPainPoint(null)}
                >
                  <defs>
                    <linearGradient id="maxPainAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-cyan, #06b6d4)" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="var(--accent-cyan, #06b6d4)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Gridlines & Y-Axis Labels */}
                  {maxPainCurve.yTicks.map((tick, idx) => (
                    <g key={`yt-${idx}`}>
                      <line
                        x1={maxPainCurve.margin.left}
                        x2={maxPainCurve.width - maxPainCurve.margin.right}
                        y1={tick.y}
                        y2={tick.y}
                        stroke="var(--border-subtle, #242b3d)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <text
                        x={maxPainCurve.margin.left - 8}
                        y={tick.y + 3}
                        textAnchor="end"
                        fill="var(--text-muted, #64748b)"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {formatNumber(Math.round(tick.value / 1e5))}L
                      </text>
                    </g>
                  ))}

                  {/* X-Axis Strike Labels */}
                  {maxPainCurve.xTicks.map((tick, idx) => (
                    <text
                      key={`xt-${idx}`}
                      x={tick.x}
                      y={maxPainCurve.height - 10}
                      textAnchor="middle"
                      fill="var(--text-muted, #64748b)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {tick.value}
                    </text>
                  ))}

                  {/* Put & Call Wall Markers */}
                  {maxPainCurve.putWallX !== null && (
                    <line
                      x1={maxPainCurve.putWallX}
                      x2={maxPainCurve.putWallX}
                      y1={maxPainCurve.margin.top}
                      y2={maxPainCurve.height - maxPainCurve.margin.bottom}
                      stroke="var(--accent-emerald, #10b981)"
                      strokeOpacity="0.35"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  )}
                  {maxPainCurve.callWallX !== null && (
                    <line
                      x1={maxPainCurve.callWallX}
                      x2={maxPainCurve.callWallX}
                      y1={maxPainCurve.margin.top}
                      y2={maxPainCurve.height - maxPainCurve.margin.bottom}
                      stroke="var(--accent-rose, #f43f5e)"
                      strokeOpacity="0.35"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  )}

                  {/* Area & Lines */}
                  <path d={maxPainCurve.areaPath} fill="url(#maxPainAreaGrad)" />
                  <path
                    d={maxPainCurve.callLinePath}
                    fill="none"
                    stroke="var(--accent-rose, #f43f5e)"
                    strokeWidth="1.25"
                    strokeOpacity="0.55"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={maxPainCurve.putLinePath}
                    fill="none"
                    stroke="var(--accent-emerald, #10b981)"
                    strokeWidth="1.25"
                    strokeOpacity="0.55"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={maxPainCurve.totalLinePath}
                    fill="none"
                    stroke="var(--accent-cyan, #06b6d4)"
                    strokeWidth="2.5"
                  />

                  {/* Live Max Pain Pin */}
                  <line
                    x1={maxPainCurve.maxPainPoint.x}
                    x2={maxPainCurve.maxPainPoint.x}
                    y1={maxPainCurve.margin.top}
                    y2={maxPainCurve.height - maxPainCurve.margin.bottom}
                    stroke="var(--accent-amber, #f59e0b)"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <circle
                    cx={maxPainCurve.maxPainPoint.x}
                    cy={maxPainCurve.maxPainPoint.y}
                    r="5.5"
                    fill="var(--accent-amber, #f59e0b)"
                    stroke="var(--bg-card, #131722)"
                    strokeWidth="2"
                  />
                  <g transform={`translate(${Math.min(maxPainCurve.width - 130, Math.max(maxPainCurve.margin.left + 8, maxPainCurve.maxPainPoint.x - 46))}, ${maxPainCurve.margin.top - 16})`}>
                    <rect
                      width="94"
                      height="18"
                      rx="4"
                      fill="color-mix(in srgb, var(--accent-amber, #f59e0b) 20%, var(--bg-card, #131722))"
                      stroke="var(--accent-amber, #f59e0b)"
                      strokeWidth="1"
                    />
                    <text
                      x="47"
                      y="12.5"
                      textAnchor="middle"
                      fill="var(--accent-amber, #f59e0b)"
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      PIN: {maxPainCurve.maxPainPoint.strike}
                    </text>
                  </g>

                  {/* Hover Crosshair */}
                  {hoveredPainPoint && (
                    <g>
                      <line
                        x1={hoveredPainPoint.x}
                        x2={hoveredPainPoint.x}
                        y1={maxPainCurve.margin.top}
                        y2={maxPainCurve.height - maxPainCurve.margin.bottom}
                        stroke="var(--text-secondary, #94a3b8)"
                        strokeWidth="1"
                        strokeOpacity="0.5"
                      />
                      <circle
                        cx={hoveredPainPoint.x}
                        cy={hoveredPainPoint.y}
                        r="4.5"
                        fill="var(--accent-cyan, #06b6d4)"
                        stroke="var(--bg-card, #131722)"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}

                  {/* Interactive Hover Columns */}
                  {maxPainCurve.points.map((pt, idx) => {
                    const prevX = idx > 0 ? maxPainCurve.points[idx - 1].x : maxPainCurve.margin.left;
                    const nextX = idx < maxPainCurve.points.length - 1
                      ? maxPainCurve.points[idx + 1].x
                      : maxPainCurve.width - maxPainCurve.margin.right;
                    const leftEdge = idx === 0 ? prevX : (prevX + pt.x) / 2;
                    const rightEdge = idx === maxPainCurve.points.length - 1 ? nextX : (pt.x + nextX) / 2;
                    return (
                      <rect
                        key={`pain-hit-${pt.strike}`}
                        x={leftEdge}
                        y={maxPainCurve.margin.top}
                        width={Math.max(4, rightEdge - leftEdge)}
                        height={maxPainCurve.height - maxPainCurve.margin.top - maxPainCurve.margin.bottom}
                        fill="transparent"
                        style={{ cursor: 'crosshair' }}
                        onMouseEnter={() => setHoveredPainPoint(pt)}
                      />
                    );
                  })}
                </svg>

                {hoveredPainPoint && (
                  <div
                    className="om-d3-tooltip"
                    style={{
                      left: `${Math.min(82, Math.max(12, (hoveredPainPoint.x / maxPainCurve.width) * 100))}%`,
                    }}
                  >
                    <div className="om-d3-tooltip-title font-mono">Strike {hoveredPainPoint.strike}</div>
                    <div className="om-d3-tooltip-row">
                      <span>Total Payout</span>
                      <strong className="font-mono">{formatNumber(Math.round(hoveredPainPoint.totalPayout / 1e5))}L</strong>
                    </div>
                    <div className="om-d3-tooltip-row text-rose">
                      <span>Call Writers</span>
                      <span className="font-mono">{formatNumber(Math.round(hoveredPainPoint.callPayout / 1e5))}L</span>
                    </div>
                    <div className="om-d3-tooltip-row text-emerald">
                      <span>Put Writers</span>
                      <span className="font-mono">{formatNumber(Math.round(hoveredPainPoint.putPayout / 1e5))}L</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {chainData.chain_sanity?.atm_benchmark && (
            <div className="om-sanity-strip">
              <span className="om-sanity-pill mono">
                ATM 0.4·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_call_04)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_call)}</strong>
              </span>
              <span className="om-sanity-pill mono">
                Straddle 0.8·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_straddle_08)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_straddle)}</strong>{' '}
                ({chainData.chain_sanity.atm_benchmark.straddle_diff_pct > 0 ? '+' : ''}{chainData.chain_sanity.atm_benchmark.straddle_diff_pct}%)
              </span>
              <span className={`om-sanity-pill mono ${chainData.chain_sanity.parity_anomalies_count > 0 ? 'warn' : ''}`}>
                Put–Call Parity Anomalies: <strong>{chainData.chain_sanity.parity_anomalies_count}</strong>
              </span>
            </div>
          )}

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th colSpan={4} className="text-center bg-rose-subtle">CALLS (CE)</th>
                  <th className="text-center bg-neutral">STRIKE</th>
                  <th colSpan={4} className="text-center bg-emerald-subtle">PUTS (PE)</th>
                </tr>
                <tr>
                  <th>OI CHANGE</th>
                  <th>OI</th>
                  <th>LTP</th>
                  <th>BUILDUP</th>
                  <th className="text-center font-mono">STRIKE</th>
                  <th>BUILDUP</th>
                  <th>LTP</th>
                  <th>OI</th>
                  <th>OI CHANGE</th>
                </tr>
              </thead>
              <tbody>
                {chainPagination.paginatedItems.map((row: any) => {
                  const isAtm = row.is_atm;
                  const isMaxPain = row.strike === chainData.max_pain_strike;
                  const isCallWall = row.strike === chainWalls.callWall;
                  const isPutWall = row.strike === chainWalls.putWall;

                  const ceOi = row.ce?.oi ?? 0;
                  const peOi = row.pe?.oi ?? 0;

                  return (
                    <tr key={row.strike} className={isAtm ? 'om-atm-row' : ''}>
                      <td className={`font-mono ${(row.ce?.oi_change_pct ?? 0) >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {(row.ce?.oi_change_pct ?? 0) > 0 ? `+${row.ce.oi_change_pct}%` : `${row.ce?.oi_change_pct ?? 0}%`}
                      </td>
                      <td className={`font-mono ${isCallWall ? 'text-rose font-bold' : ''}`}>
                        {formatNumber(ceOi)}
                        {isCallWall && <span className="om-tag-pill ml-2">CALL WALL</span>}
                      </td>
                      <td className="font-mono">{formatCurrency(row.ce?.ltp ?? 0)}</td>
                      <td>
                        <span className={`om-buildup-pill ${(row.ce?.buildup || 'neutral').toLowerCase()}`}>
                          {(row.ce?.buildup || 'NEUTRAL').replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="text-center font-mono font-bold bg-neutral">
                        <div className="om-strike-cell">
                          <span>{row.strike}</span>
                          {isAtm && <span className="om-atm-tag">ATM</span>}
                          {isMaxPain && <span className="om-maxpain-tag">MAX PAIN</span>}
                          {row.sanity_flag === 'PARITY_SKEW' && (
                            <span className="om-parity-tag" title={`C-P Parity Residual: ${row.parity_residual}`}>PARITY SKEW</span>
                          )}
                          {row.sanity_flag === 'WIDE_QUOTE' && (
                            <span className="om-wide-tag">WIDE</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className={`om-buildup-pill ${(row.pe?.buildup || 'neutral').toLowerCase()}`}>
                          {(row.pe?.buildup || 'NEUTRAL').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="font-mono">{formatCurrency(row.pe?.ltp ?? 0)}</td>
                      <td className={`font-mono ${isPutWall ? 'text-emerald font-bold' : ''}`}>
                        {formatNumber(peOi)}
                        {isPutWall && <span className="om-tag-pill ml-2">PUT WALL</span>}
                      </td>
                      <td className={`font-mono ${(row.pe?.oi_change_pct ?? 0) >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {(row.pe?.oi_change_pct ?? 0) > 0 ? `+${row.pe.oi_change_pct}%` : `${row.pe?.oi_change_pct ?? 0}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(chainData?.chain?.length || 0) > 0 && (
            <TablePagination
              currentPage={chainPagination.currentPage}
              totalItems={chainPagination.totalItems}
              pageSize={chainPagination.pageSize}
              onPageChange={chainPagination.setCurrentPage}
              onPageSizeChange={chainPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      )}

      {/* SUB-VIEW 4: FUTURES BASIS & CARRY */}
      {activeView === 'carry' && !isCurrentViewLoading && (!carryData || !carryData.contracts?.length) && (
        <div className="om-empty-state">
          <TrendingUp size={36} className="text-muted" />
          <h4 style={{ fontWeight: 600, fontSize: 16 }}>Futures Carry Screener Unavailable</h4>
          <p style={{ maxWidth: 440, fontSize: 13, color: '#94a3b8' }}>Futures basis and rollover screener data is currently unavailable.</p>
          <button className="om-retry-btn" onClick={loadViewData}>
            <RefreshCw size={14} /> Refresh Data
          </button>
        </div>
      )}

      {activeView === 'carry' && !isCurrentViewLoading && carryData && carryData.contracts?.length > 0 && (
        <div className="om-view-content">
          <div className="om-carry-overview-card">
            <div className="om-overview-item">
              <span className="om-overview-label">ACTIVE CONTRACTS</span>
              <span className="om-overview-val font-mono">{carryData.total_contracts}</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">DAYS TO EXPIRY</span>
              <span className="om-overview-val font-mono">{carryData.days_to_expiry} Days</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">AVG ANNUALIZED CARRY</span>
              <span className="om-overview-val font-mono text-amber">{carryData.average_carry_pct}% p.a.</span>
            </div>
          </div>

          {chainData.chain_sanity?.atm_benchmark && (
            <div className="om-sanity-strip">
              <span className="om-sanity-pill mono">
                ATM 0.4·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_call_04)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_call)}</strong>
              </span>
              <span className="om-sanity-pill mono">
                Straddle 0.8·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_straddle_08)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_straddle)}</strong>{' '}
                ({chainData.chain_sanity.atm_benchmark.straddle_diff_pct > 0 ? '+' : ''}{chainData.chain_sanity.atm_benchmark.straddle_diff_pct}%)
              </span>
              <span className={`om-sanity-pill mono ${chainData.chain_sanity.parity_anomalies_count > 0 ? 'warn' : ''}`}>
                Put–Call Parity Anomalies: <strong>{chainData.chain_sanity.parity_anomalies_count}</strong>
              </span>
            </div>
          )}

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>SPOT PRICE</th>
                  <th>FUTURES PRICE</th>
                  <th>BASIS (PREM/DISC)</th>
                  <th>BASIS %</th>
                  <th>ANNUALIZED CARRY</th>
                  <th>ROLLOVER %</th>
                  <th>SENTIMENT</th>
                  <th className="text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {carryPagination.paginatedItems.map((c: any) => {
                  const isPrem = c.basis >= 0;
                  return (
                    <tr key={c.symbol}>
                      <td className="font-bold">{c.symbol}</td>
                      <td className="font-mono">{formatCurrency(c.spot_price)}</td>
                      <td className="font-mono">{formatCurrency(c.futures_price)}</td>
                      <td className={`font-mono ${isPrem ? 'text-emerald' : 'text-rose'}`}>
                        {isPrem ? `+${formatCurrency(c.basis)}` : formatCurrency(c.basis)}
                      </td>
                      <td className={`font-mono ${isPrem ? 'text-emerald' : 'text-rose'}`}>
                        {isPrem ? `+${c.basis_pct}%` : `${c.basis_pct}%`}
                      </td>
                      <td className="font-mono font-bold text-amber">
                        {c.annualized_carry_pct}% p.a.
                      </td>
                      <td className="font-mono">{c.rollover_pct != null ? `${c.rollover_pct}%` : '—'}</td>
                      <td>
                        <span className={`om-tag-pill ${isPrem ? 'tag-bull' : 'tag-bear'}`}>
                          {c.sentiment.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          className="om-table-trade-btn"
                          onClick={() => handleLaunchTrade(`${c.symbol}FUT`, isPrem ? 'BUY' : 'SELL', c.futures_price)}
                          title="Quick Trade Futures"
                        >
                          <Zap size={12} />
                          <span>Trade</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(carryData?.contracts?.length || 0) > 0 && (
            <TablePagination
              currentPage={carryPagination.currentPage}
              totalItems={carryPagination.totalItems}
              pageSize={carryPagination.pageSize}
              onPageChange={carryPagination.setCurrentPage}
              onPageSizeChange={carryPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      )}

      {/* SUB-VIEW 5: MULTI-TIMEFRAME RSI CONFLUENCE RADAR */}
      {activeView === 'rsi' && !isCurrentViewLoading && (!rsiData || !rsiData.items?.length) && (
        <div className="om-empty-state">
          <Gauge size={36} className="text-muted" />
          <h4 style={{ fontWeight: 600, fontSize: 16 }}>RSI Radar Telemetry Unavailable</h4>
          <p style={{ maxWidth: 440, fontSize: 13, color: '#94a3b8' }}>Multi-timeframe RSI confluence telemetry is currently unavailable.</p>
          <button className="om-retry-btn" onClick={loadViewData}>
            <RefreshCw size={14} /> Refresh Data
          </button>
        </div>
      )}

      {activeView === 'rsi' && !isCurrentViewLoading && rsiData && rsiData.items?.length > 0 && (
        <div className="om-view-content">
          <div className="om-clock-overview-card">
            <div className="om-overview-item">
              <span className="om-overview-label">TOTAL SYMBOLS</span>
              <span className="om-overview-val font-mono">{rsiData.total_symbols}</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">QUAD BULLISH MOMENTUM</span>
              <span className="om-overview-val font-mono text-emerald">
                {rsiData.confluence_summary?.bullish_quad_count || 0}
              </span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">QUAD BEARISH MOMENTUM</span>
              <span className="om-overview-val font-mono text-rose">
                {rsiData.confluence_summary?.bearish_quad_count || 0}
              </span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">TIMEFRAME DIVERGENCE</span>
              <span className="om-overview-val font-mono text-amber">
                {rsiData.confluence_summary?.divergence_count || 0}
              </span>
            </div>
          </div>

          {/* #25: Multi-Timeframe RSI Heatmap Grid (D3 diverging color scale + hover tooltip) */}
          {rsiPagination.paginatedItems.length > 0 && (() => {
            const timeframes = [
              { key: 'rsi_5m', label: '5m' },
              { key: 'rsi_15m', label: '15m' },
              { key: 'rsi_1h', label: '1h' },
              { key: 'rsi_1d', label: '1D' },
            ] as const;
            const items = rsiPagination.paginatedItems;
            const svgW = 760;
            const labelColW = 148;
            const avgColW = 76;
            const rightPad = 16;
            const topPad = 32;
            const rowH = 28;
            const bottomPad = 14;
            const svgH = topPad + items.length * rowH + bottomPad;
            const cellW = (svgW - labelColW - avgColW - rightPad) / timeframes.length;

            return (
              <div className="om-d3-card">
                <div className="om-d3-card-header">
                  <div>
                    <span className="om-badge">D3 DIVERGING HEATMAP MATRIX</span>
                    <h4 className="om-d3-card-title">Multi-Timeframe RSI Confluence Zones (5m / 15m / 1h / 1D)</h4>
                  </div>
                  <div className="om-d3-legend">
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: rsiColorScale(20) }} />
                      Oversold (&le;30)
                    </span>
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: rsiColorScale(50) }} />
                      Neutral (50)
                    </span>
                    <span className="om-d3-legend-item">
                      <span className="om-d3-dot" style={{ background: rsiColorScale(80) }} />
                      Overbought (&ge;70)
                    </span>
                  </div>
                </div>

                <div className="om-d3-svg-wrap">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="om-d3-svg"
                    onMouseLeave={() => setHoveredRsiCell(null)}
                  >
                    {/* Column Headers */}
                    <text
                      x={12}
                      y={20}
                      fill="var(--text-muted, #64748b)"
                      fontSize="10"
                      fontWeight="700"
                    >
                      SYMBOL
                    </text>
                    {timeframes.map((tf, colIdx) => (
                      <text
                        key={tf.key}
                        x={labelColW + colIdx * cellW + cellW / 2}
                        y={20}
                        textAnchor="middle"
                        fill="var(--text-secondary, #94a3b8)"
                        fontSize="10.5"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {tf.label}
                      </text>
                    ))}
                    <text
                      x={labelColW + timeframes.length * cellW + avgColW / 2}
                      y={20}
                      textAnchor="middle"
                      fill="var(--text-muted, #64748b)"
                      fontSize="10"
                      fontWeight="700"
                    >
                      AVG
                    </text>

                    {/* Rows */}
                    {items.map((item: any, rowIdx: number) => {
                      const y = topPad + rowIdx * rowH;
                      const vals = timeframes.map((tf) => Number(item?.[tf.key] ?? 50));
                      const avgRsi = Number(
                        item?.avg_rsi ?? vals.reduce((acc, v) => acc + v, 0) / timeframes.length
                      );
                      const bias = item?.confluence_bias || 'NEUTRAL_MIXED';

                      return (
                        <g key={`hm-row-${item.symbol}`}>
                          <text
                            x={12}
                            y={y + rowH / 2 + 4}
                            fill="var(--text-primary, #f8fafc)"
                            fontSize="11"
                            fontWeight="700"
                          >
                            {item.symbol}
                          </text>

                          {timeframes.map((tf, colIdx) => {
                            const val = vals[colIdx];
                            const x = labelColW + colIdx * cellW;
                            const isExtreme = val >= 70 || val <= 30;
                            const cellColor = rsiColorScale(val);

                            return (
                              <g
                                key={`hm-cell-${item.symbol}-${tf.key}`}
                                style={{ cursor: 'pointer' }}
                                onMouseEnter={() =>
                                  setHoveredRsiCell({
                                    symbol: item.symbol,
                                    timeframe: tf.label,
                                    rsi: val,
                                    ltp: Number(item.ltp ?? 0),
                                    bias,
                                    xPct: ((x + cellW / 2) / svgW) * 100,
                                    yPct: (y / svgH) * 100,
                                  })
                                }
                              >
                                <rect
                                  x={x + 2}
                                  y={y + 2}
                                  width={cellW - 4}
                                  height={rowH - 4}
                                  rx={4}
                                  fill={cellColor}
                                  fillOpacity={isExtreme ? 0.88 : 0.42}
                                  stroke={isExtreme ? 'var(--text-primary, #f8fafc)' : 'var(--border-subtle, #242b3d)'}
                                  strokeWidth={isExtreme ? 1.25 : 0.75}
                                  strokeOpacity={isExtreme ? 0.7 : 0.6}
                                />
                                <text
                                  x={x + cellW / 2}
                                  y={y + rowH / 2 + 4}
                                  textAnchor="middle"
                                  fill={isExtreme ? '#020617' : 'var(--text-primary, #f8fafc)'}
                                  fontSize="10.5"
                                  fontFamily="monospace"
                                  fontWeight={isExtreme ? '800' : '600'}
                                >
                                  {val.toFixed(1)}
                                </text>
                              </g>
                            );
                          })}

                          <text
                            x={labelColW + timeframes.length * cellW + avgColW / 2}
                            y={y + rowH / 2 + 4}
                            textAnchor="middle"
                            fill="var(--text-secondary, #94a3b8)"
                            fontSize="10.5"
                            fontFamily="monospace"
                            fontWeight="700"
                          >
                            {avgRsi.toFixed(1)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {hoveredRsiCell && (
                    <div
                      className="om-d3-tooltip"
                      style={{
                        left: `${Math.min(82, Math.max(12, hoveredRsiCell.xPct))}%`,
                        top: `${Math.max(8, hoveredRsiCell.yPct)}%`,
                      }}
                    >
                      <div className="om-d3-tooltip-title font-mono">
                        {hoveredRsiCell.symbol} &middot; {hoveredRsiCell.timeframe}
                      </div>
                      <div className="om-d3-tooltip-row">
                        <span>RSI</span>
                        <strong className="font-mono">{hoveredRsiCell.rsi.toFixed(1)}</strong>
                      </div>
                      <div className="om-d3-tooltip-row">
                        <span>Zone</span>
                        <span>
                          {hoveredRsiCell.rsi >= 70
                            ? 'Overbought'
                            : hoveredRsiCell.rsi <= 30
                              ? 'Oversold'
                              : hoveredRsiCell.rsi >= 60
                                ? 'Bullish'
                                : hoveredRsiCell.rsi <= 40
                                  ? 'Bearish'
                                  : 'Neutral'}
                        </span>
                      </div>
                      <div className="om-d3-tooltip-row">
                        <span>LTP</span>
                        <span className="font-mono">{formatCurrency(hoveredRsiCell.ltp)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {chainData.chain_sanity?.atm_benchmark && (
            <div className="om-sanity-strip">
              <span className="om-sanity-pill mono">
                ATM 0.4·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_call_04)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_call)}</strong>
              </span>
              <span className="om-sanity-pill mono">
                Straddle 0.8·σ√T·S: <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.approx_straddle_08)}</strong> vs Mkt{' '}
                <strong>{formatCurrency(chainData.chain_sanity.atm_benchmark.market_atm_straddle)}</strong>{' '}
                ({chainData.chain_sanity.atm_benchmark.straddle_diff_pct > 0 ? '+' : ''}{chainData.chain_sanity.atm_benchmark.straddle_diff_pct}%)
              </span>
              <span className={`om-sanity-pill mono ${chainData.chain_sanity.parity_anomalies_count > 0 ? 'warn' : ''}`}>
                Put–Call Parity Anomalies: <strong>{chainData.chain_sanity.parity_anomalies_count}</strong>
              </span>
            </div>
          )}

          <div className="om-table-container">
            <table className="om-data-table rsi-matrix-table">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>LTP</th>
                  <th>CHANGE %</th>
                  <th className="text-center">5M RSI</th>
                  <th className="text-center">15M RSI</th>
                  <th className="text-center">1H RSI</th>
                  <th className="text-center">DAILY RSI</th>
                  <th className="text-center">AVG RSI</th>
                  <th>CONFLUENCE BIAS</th>
                  <th>SIGNAL</th>
                  <th className="text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {rsiPagination.paginatedItems.map((item: any) => {
                  const getRsiColorClass = (val: number) => {
                    if (val >= 70) return 'rsi-overbought';
                    if (val >= 60) return 'rsi-bullish';
                    if (val <= 30) return 'rsi-oversold';
                    if (val <= 40) return 'rsi-bearish';
                    return 'rsi-neutral';
                  };

                  const rsi5m = item.rsi_5m ?? 50.0;
                  const rsi15m = item.rsi_15m ?? 50.0;
                  const rsi1h = item.rsi_1h ?? 50.0;
                  const rsi1d = item.rsi_1d ?? 50.0;
                  const avgRsi = item.avg_rsi ?? ((rsi5m + rsi15m + rsi1h + rsi1d) / 4.0);
                  const isChangePositive = (item.change_pct ?? 0) >= 0;
                  const confluenceBias = item.confluence_bias || (item.signal?.includes('BULL') ? 'BULLISH_QUAD_CONFLUENCE' : item.signal?.includes('BEAR') ? 'BEARISH_QUAD_CONFLUENCE' : 'NEUTRAL_MIXED');
                  const signalText = item.signal || 'NEUTRAL_MIXED';

                  return (
                    <tr key={item.symbol}>
                      <td className="font-bold">{item.symbol}</td>
                      <td className="font-mono">{formatCurrency(item.ltp ?? 0)}</td>
                      <td className={`font-mono ${isChangePositive ? 'text-emerald' : 'text-rose'}`}>
                        {isChangePositive ? `+${item.change_pct ?? 0}%` : `${item.change_pct ?? 0}%`}
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(rsi5m)}`}>
                          {rsi5m.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(rsi15m)}`}>
                          {rsi15m.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(rsi1h)}`}>
                          {rsi1h.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(rsi1d)}`}>
                          {rsi1d.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center font-mono font-bold">
                        {avgRsi.toFixed(1)}
                      </td>
                      <td>
                        <span className={`om-tag-pill ${
                          confluenceBias === 'BULLISH_QUAD_CONFLUENCE' ? 'tag-bull' : 
                          confluenceBias === 'BEARISH_QUAD_CONFLUENCE' ? 'tag-bear' : 'tag-neutral'
                        }`}>
                          {confluenceBias.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td>
                        <span className={`rsi-signal-badge ${
                          signalText.includes('BUY') || signalText.includes('BULL') ? 'signal-buy' : 
                          signalText.includes('SHORT') || signalText.includes('BEAR') ? 'signal-short' : 'signal-neutral'
                        }`}>
                          {signalText.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          className="om-table-trade-btn"
                          onClick={() => handleLaunchTrade(item.symbol, signalText.includes('SHORT') || signalText.includes('BEAR') ? 'SELL' : 'BUY', item.ltp ?? 0)}
                          title="Quick Trade Symbol"
                        >
                          <Zap size={12} />
                          <span>Trade</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(rsiData?.items?.length || 0) > 0 && (
            <TablePagination
              currentPage={rsiPagination.currentPage}
              totalItems={rsiPagination.totalItems}
              pageSize={rsiPagination.pageSize}
              onPageChange={rsiPagination.setCurrentPage}
              onPageSizeChange={rsiPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      )}

      {/* SUB-VIEW 6: 3D VOLATILITY SURFACE & SKEW LANDSCAPE */}
      {activeView === 'volsurf' && (
        <div className="om-view-content" style={{ padding: '0 4px' }}>
          <VolatilitySurface3D 
            underlying={underlying} 
            spotPrice={Number(chainData?.spot_price || chainData?.gex?.spot_price || 0)} 
            chainData={chainData} 
          />
        </div>
      )}
    </div>
  );
}
