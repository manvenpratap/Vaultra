import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as d3 from 'd3';
import {
  ShieldCheck, ArrowUpRight, ArrowDownRight, RefreshCw, Search,
  Layers, BarChart2, Eye, Zap, AlertCircle, Clock, Crosshair
} from 'lucide-react';
import { fetchSMCScanner } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { useTablePagination, useTableSort } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './SMCScanner.css';

export interface SMCSetup {
  id: string;
  symbol: string;
  timeframe: string;
  setup_type: 'ORDER_BLOCK' | 'FVG';
  direction: 'BULLISH' | 'BEARISH';
  zone_high: number;
  zone_low: number;
  last_price: number;
  distance_pct: number;
  volume_ratio: number;
  displacement_ratio: number;
  score: number;
  timestamp: string;
  status: string;
}

interface SMCScannerProps {
  onSelectSymbol?: (symbol: string) => void;
  onOpenTrading?: (symbol: string) => void;
  isCockpit?: boolean;
  sharedSearch?: string;
}

export function SMCScanner({ onSelectSymbol, onOpenTrading, isCockpit = false, sharedSearch }: SMCScannerProps) {
  const [timeframe, setTimeframe] = useState<string>('15m');
  const [direction, setDirection] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');
  const [setupType, setSetupType] = useState<'ALL' | 'ORDER_BLOCK' | 'FVG'>('ALL');
  const [minScore, setMinScore] = useState<number>(50);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'scatter'>(isCockpit ? 'scatter' : 'table');
  const [hoveredSetup, setHoveredSetup] = useState<SMCSetup | null>(null);
  const scatterSvgRef = useRef<SVGSVGElement | null>(null);

  // Sync with shared search from parent cockpit if provided
  useEffect(() => {
    if (sharedSearch !== undefined) {
      setSearchQuery(sharedSearch === 'ALL' ? '' : sharedSearch);
    }
  }, [sharedSearch]);

  // Scatter Map controls
  const [scatterDedupe, setScatterDedupe] = useState<boolean>(true); // default true: 1 prime zone per symbol
  const [scatterLabelMode, setScatterLabelMode] = useState<'smart' | 'hover' | 'all'>('smart');
  const [scatterFilterType, setScatterFilterType] = useState<'ALL' | 'ORDER_BLOCK' | 'FVG'>('ALL');
  const [scatterSearch, setScatterSearch] = useState<string>('');

  const [setups, setSetups] = useState<SMCSetup[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const { openQuickTrade } = useQuickTrade();

  // Detailed zone preview modal
  const [previewSetup, setPreviewSetup] = useState<SMCSetup | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSMCScanner({
        timeframe,
        direction,
        setup_type: setupType,
        min_score: minScore,
      });
      if (res && Array.isArray(res.setups)) {
        setSetups(res.setups);
      } else {
        setSetups([]);
      }
      setLastRefreshed(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    } catch (err: any) {
      setError(err?.message || 'Failed to scan SMC setups');
    } finally {
      setLoading(false);
    }
  }, [timeframe, direction, setupType, minScore]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto refresh interval
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadData();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadData]);

  // Filtered setups by search query
  const filteredSetups = useMemo(() => {
    if (!searchQuery.trim()) return setups;
    const q = searchQuery.toUpperCase();
    return setups.filter(s => s.symbol.toUpperCase().includes(q));
  }, [setups, searchQuery]);

  // Telemetry stats
  const stats = useMemo(() => {
    const total = filteredSetups.length;
    const bullish = filteredSetups.filter(s => s.direction === 'BULLISH').length;
    const bearish = filteredSetups.filter(s => s.direction === 'BEARISH').length;
    const topScore = filteredSetups.reduce((max, s) => Math.max(max, s.score), 0);
    return { total, bullish, bearish, topScore };
  }, [filteredSetups]);

  // Unique symbols count
  const uniqueSymbolCount = useMemo(() => {
    return new Set(setups.map(s => s.symbol)).size;
  }, [setups]);

  // Filter and deduplicate for scatter visualization
  const scatterSetups = useMemo(() => {
    let list = setups;

    // Direction filter
    if (direction !== 'ALL') {
      list = list.filter(s => s.direction === direction);
    }

    // Type filter
    if (scatterFilterType !== 'ALL') {
      list = list.filter(s => s.setup_type === scatterFilterType);
    }

    // Search query within scatter
    const query = (scatterSearch || searchQuery).trim().toUpperCase();
    if (query) {
      list = list.filter(s => s.symbol.toUpperCase().includes(query));
    }

    // Deduplicate to show the primary (highest-impact) zone per stock
    if (scatterDedupe) {
      const bySym = new Map<string, SMCSetup>();
      for (const s of list) {
        const existing = bySym.get(s.symbol);
        if (!existing) {
          bySym.set(s.symbol, s);
        } else {
          // Rank by combination of score and proximity
          const existingRank = existing.score - Math.abs(existing.distance_pct) * 4;
          const currentRank = s.score - Math.abs(s.distance_pct) * 4;
          if (currentRank > existingRank) {
            bySym.set(s.symbol, s);
          }
        }
      }
      list = Array.from(bySym.values());
    }

    return list;
  }, [setups, direction, scatterFilterType, scatterSearch, searchQuery, scatterDedupe]);

  const smcSort = useTableSort<SMCSetup>(
    filteredSetups,
    {
      symbol: (s) => s.symbol,
      setup_type: (s) => s.setup_type,
      direction: (s) => s.direction,
      zone: (s) => s.zone_low,
      last_price: (s) => s.last_price,
      distance_pct: (s) => Math.abs(s.distance_pct),
      volume_ratio: (s) => s.volume_ratio,
      score: (s) => s.score,
      status: (s) => s.status,
    },
    'score',
    false
  );
  const setupsPagination = useTablePagination(smcSort.sortedItems, 10);

  // Deterministic pseudo-random jitter based on setup id
  const getJitter = (id: string, seed: number = 0) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = (hash << 5) - hash + id.charCodeAt(i) + seed;
      hash |= 0;
    }
    return ((Math.abs(hash) % 1000) / 1000 - 0.5); // between -0.5 and +0.5
  };

  const processedPoints = useMemo(() => {
    return scatterSetups.map(setup => {
      const isBull = setup.direction === 'BULLISH';

      // X-Momentum calculation: incorporate displacement_ratio, volume_ratio, and score bonus
      const baseDisp = (setup.displacement_ratio - 1.0) * 2.2;
      const volBonus = Math.max(0, (setup.volume_ratio - 1.0) * 0.6);
      const scoreBonus = (setup.score - 50) * 0.02;
      const rawMom = isBull ? (baseDisp + volBonus + scoreBonus) : -(baseDisp + volBonus + scoreBonus);
      const jitterX = getJitter(setup.id, 1) * 0.7;
      const xClamped = Math.max(-3.85, Math.min(3.85, rawMom + jitterX));

      // Y-Distance calculation (soft-compression for outliers to prevent flat line at edge)
      const rawDist = setup.distance_pct;
      let yVal = rawDist;
      if (Math.abs(rawDist) > 2.5) {
        const sign = rawDist > 0 ? 1 : -1;
        const excess = Math.abs(rawDist) - 2.5;
        yVal = sign * (2.5 + Math.min(0.9, Math.log1p(excess) * 0.55));
      }
      const jitterY = getJitter(setup.id, 2) * 0.15;
      const yClamped = Math.max(-3.35, Math.min(3.35, yVal + jitterY));

      const cx = 430 + (xClamped / 4.0) * 360;
      const cy = 250 - (yClamped / 3.5) * 195;
      const r = Math.max(5, 5 + ((setup.score - 50) / 50) * 7);

      return {
        setup,
        isBull,
        cx,
        cy,
        r,
        xClamped,
        yClamped
      };
    });
  }, [scatterSetups]);

  const delaunay = useMemo(() => {
    if (processedPoints.length === 0) return null;
    return d3.Delaunay.from(
      processedPoints,
      d => d.cx,
      d => d.cy
    );
  }, [processedPoints]);

  const handleScatterMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!delaunay || !scatterSvgRef.current || processedPoints.length === 0) return;
    const [x, y] = d3.pointer(e.nativeEvent, scatterSvgRef.current);
    if (x < 35 || x > 825 || y < 25 || y > 475) {
      if (hoveredSetup) setHoveredSetup(null);
      return;
    }
    const idx = delaunay.find(x, y);
    if (idx >= 0 && idx < processedPoints.length) {
      const nearest = processedPoints[idx];
      if (nearest.setup.id !== hoveredSetup?.id) {
        setHoveredSetup(nearest.setup);
      }
    }
  }, [delaunay, processedPoints, hoveredSetup]);

  const hoveredPoint = useMemo(() => {
    if (!hoveredSetup) return null;
    return processedPoints.find(p => p.setup.id === hoveredSetup.id) || null;
  }, [hoveredSetup, processedPoints]);

  const topLabeledIds = useMemo(() => {
    if (scatterLabelMode === 'hover') {
      return hoveredSetup ? new Set([hoveredSetup.id]) : new Set<string>();
    }
    if (scatterLabelMode === 'all') {
      return new Set(scatterSetups.map(s => s.id));
    }

    // 'smart': Top 10 highest-conviction setups + hovered
    const sorted = [...scatterSetups].sort((a, b) => {
      const rankA = a.score - Math.abs(a.distance_pct) * 3;
      const rankB = b.score - Math.abs(b.distance_pct) * 3;
      return rankB - rankA;
    });
    const ids = new Set(sorted.slice(0, 10).map(s => s.id));
    if (hoveredSetup) ids.add(hoveredSetup.id);
    return ids;
  }, [scatterSetups, scatterLabelMode, hoveredSetup]);

  const handleLaunchTrade = (setup: SMCSetup) => {
    const side: 'BUY' | 'SELL' = setup.direction === 'BULLISH' ? 'BUY' : 'SELL';
    const entryPrice = side === 'BUY' ? setup.zone_high : setup.zone_low;
    openQuickTrade({
      symbol: setup.symbol,
      initialTxType: side,
      initialPrice: entryPrice
    });
  };

  const handleInspectChart = (symbol: string) => {
    if (onOpenTrading) {
      onOpenTrading(symbol);
    } else if (onSelectSymbol) {
      onSelectSymbol(symbol);
    }
  };

  return (
    <div className="smc-scanner-container anim-slide-up">
      {/* Live Scanning Laser Beam */}
      <div className={`smc-scanning-beam ${loading ? 'active' : ''}`} />

      {/* Top Controls / Header */}
      {isCockpit ? (
        <div className="smc-cockpit-compact-bar">
          <div className="smc-cockpit-stats">
            <span className="smc-cockpit-badge font-mono">{stats.total} Setups</span>
            <span className="smc-cockpit-stat text-emerald font-mono">↑{stats.bullish} Dem</span>
            <span className="smc-cockpit-stat text-rose font-mono">↓{stats.bearish} Sup</span>
            <span className="smc-cockpit-stat text-amber font-mono">Top {stats.topScore.toFixed(0)}</span>
          </div>

          <div className="smc-cockpit-controls">
            {/* Timeframe */}
            <div className="smc-btn-toggle-group mini">
              {['5m', '15m', '1h', '1d'].map(tf => (
                <button
                  key={tf}
                  className={`smc-toggle-btn mini ${timeframe === tf ? 'active' : ''}`}
                  onClick={() => setTimeframe(tf)}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Direction */}
            <div className="smc-btn-toggle-group mini">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'BULLISH', label: 'Dem' },
                { id: 'BEARISH', label: 'Sup' },
              ].map(d => (
                <button
                  key={d.id}
                  className={`smc-toggle-btn mini ${direction === d.id ? 'active' : ''}`}
                  onClick={() => setDirection(d.id as any)}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Search filter if user wants to narrow further */}
            <div className="smc-search-box mini">
              <Search size={12} className="smc-search-icon" />
              <input
                type="text"
                placeholder="Ticker..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="smc-search-input mini"
              />
            </div>

            {/* View Switch */}
            <div className="smc-view-toggle mini">
              <button
                className={`smc-view-btn mini ${viewMode === 'scatter' ? 'active' : ''}`}
                onClick={() => setViewMode('scatter')}
                title="Cartesian Dispersion Map"
              >
                <Crosshair size={12} />
                <span>Map</span>
              </button>
              <button
                className={`smc-view-btn mini ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Data Table"
              >
                <BarChart2 size={12} />
                <span>List</span>
              </button>
              <button
                className={`smc-view-btn mini ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Cards Grid"
              >
                <Layers size={12} />
                <span>Cards</span>
              </button>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="smc-refresh-btn mini"
              title="Refresh SMC Feed"
            >
              <RefreshCw size={12} className={loading ? 'spinning' : ''} />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top Telemetry Header */}
          <div className="smc-telemetry-header">
            <div className="smc-header-left">
              <div className="smc-badge-pill">INSTITUTIONAL SMC SCANNER</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 className="smc-title" style={{ margin: 0 }}>Smart Money Concepts & Order Blocks</h2>
                <SectionHelpButton guideKey="labSmc" title="SMC & Order Block Scanner Guide" />
              </div>
              <p className="smc-subtitle">
                Algorithmic detection of institutional demand/supply order blocks, fair value gaps, and liquidity sweeps across NSE F&amp;O.
              </p>
            </div>

            <div className="smc-header-metrics">
              <div className="smc-metric-card">
                <span className="smc-metric-label">ACTIVE SETUPS</span>
                <span className="smc-metric-value">{stats.total}</span>
              </div>
              <div className="smc-metric-card bullish">
                <span className="smc-metric-label">BULLISH DEMAND</span>
                <span className="smc-metric-value text-emerald">{stats.bullish}</span>
              </div>
              <div className="smc-metric-card bearish">
                <span className="smc-metric-label">BEARISH SUPPLY</span>
                <span className="smc-metric-value text-rose">{stats.bearish}</span>
              </div>
              <div className="smc-metric-card">
                <span className="smc-metric-label">TOP SETUP SCORE</span>
                <span className="smc-metric-value text-amber">{stats.topScore.toFixed(0)}/100</span>
              </div>
            </div>
          </div>

          {/* Control & Filter Toolbar */}
          <div className="smc-toolbar">
            <div className="smc-filter-group">
              <label className="smc-label">TIMEFRAME</label>
              <div className="smc-btn-toggle-group">
                {['5m', '15m', '1h', '1d'].map(tf => (
                  <button
                    key={tf}
                    className={`smc-toggle-btn ${timeframe === tf ? 'active' : ''}`}
                    onClick={() => setTimeframe(tf)}
                  >
                    {tf.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">DIRECTION</label>
              <div className="smc-btn-toggle-group">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'BULLISH', label: 'Demand (Bull)' },
                  { id: 'BEARISH', label: 'Supply (Bear)' },
                ].map(d => (
                  <button
                    key={d.id}
                    className={`smc-toggle-btn ${direction === d.id ? 'active' : ''}`}
                    onClick={() => setDirection(d.id as any)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">SETUP TYPE</label>
              <div className="smc-btn-toggle-group">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'ORDER_BLOCK', label: 'Order Blocks' },
                  { id: 'FVG', label: 'FVG Imbalances' },
                ].map(t => (
                  <button
                    key={t.id}
                    className={`smc-toggle-btn ${setupType === t.id ? 'active' : ''}`}
                    onClick={() => setSetupType(t.id as any)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="smc-filter-group">
              <label className="smc-label">MIN SCORE: {minScore}</label>
              <input
                type="range"
                min="40"
                max="95"
                step="5"
                value={minScore}
                onChange={e => setMinScore(Number(e.target.value))}
                className="smc-range-slider"
              />
            </div>

            <div className="smc-toolbar-actions">
              <div className="smc-search-box">
                <Search size={14} className="smc-search-icon" />
                <input
                  type="text"
                  placeholder="Search ticker..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="smc-search-input"
                />
              </div>

              <div className="smc-view-toggle">
                <button
                  className={`smc-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                  title="Card Grid"
                >
                  <Layers size={14} />
                </button>
                <button
                  className={`smc-view-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Data Table"
                >
                  <BarChart2 size={14} />
                </button>
                <button
                  className={`smc-view-btn ${viewMode === 'scatter' ? 'active' : ''}`}
                  onClick={() => setViewMode('scatter')}
                  title="Cartesian Dispersion Map"
                >
                  <Crosshair size={14} />
                </button>
              </div>

              <button
                onClick={loadData}
                disabled={loading}
                className="smc-refresh-btn"
                title="Refresh Scan"
              >
                <RefreshCw size={14} className={loading ? 'spinning' : ''} />
                <span>{lastRefreshed || 'Scan'}</span>
              </button>

              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`smc-view-btn ${autoRefresh ? 'active' : ''}`}
                title={autoRefresh ? 'Auto-refresh active (30s)' : 'Auto-refresh paused'}
              >
                <Clock size={14} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Overall Market Structure Summary Strip (Progressive Disclosure) */}
      {!isCockpit && filteredSetups.length > 0 && (() => {
        const bullCount = filteredSetups.filter(s => s.direction === 'BULLISH').length;
        const bullPct = Math.round((bullCount / filteredSetups.length) * 100);
        const obCount = filteredSetups.filter(s => s.setup_type === 'ORDER_BLOCK').length;
        const fvgCount = filteredSetups.length - obCount;
        const nearCount = filteredSetups.filter(s => Math.abs(s.distance_pct) <= 1.0).length;
        const avgScore = Math.round(filteredSetups.reduce((acc, s) => acc + s.score, 0) / filteredSetups.length);
        return (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '10px 14px',
            marginBottom: '12px',
            borderRadius: '8px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            fontSize: '12px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px' }}>
              <span className="mono" style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Liquidity Bias
              </span>
              <div style={{ flex: 1, maxWidth: '180px', height: '6px', borderRadius: '3px', background: 'rgba(244, 63, 94, 0.35)', overflow: 'hidden' }}>
                <div style={{ width: `${bullPct}%`, height: '100%', background: 'var(--profit-green, #10b981)' }} />
              </div>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)' }}>{bullPct}% Demand</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--loss-red)' }}>{100 - bullPct}% Supply</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                OB: <strong>{obCount}</strong> · FVG: <strong>{fvgCount}</strong>
              </span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber, #f59e0b)' }}>
                Near Zone (≤1%): <strong>{nearCount}</strong>
              </span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                Avg Score: <strong>{avgScore}/100</strong>
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Click any row to inspect zone details
              </span>
            </div>
          </div>
        );
      })()}

      {/* Main Content Area */}
      {error && (
        <div className="smc-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && filteredSetups.length === 0 ? (
        <div className="smc-loading-state">
          <RefreshCw size={24} className="spinning" />
          <p>Scanning NSE F&amp;O universe for institutional order blocks and liquidity voids...</p>
        </div>
      ) : filteredSetups.length === 0 ? (
        <div className="smc-empty-state">
          <ShieldCheck size={32} />
          <h3>No Setups Matching Current Criteria</h3>
          <p>Try lowering the minimum score or switching to a higher timeframe like 1h or 1D.</p>
        </div>
      ) : viewMode === 'grid' ? (
        <>
          <div className="smc-cards-grid">
            {setupsPagination.paginatedItems.map(setup => {
              const isBull = setup.direction === 'BULLISH';
              return (
                <div key={setup.id} className={`smc-card ${isBull ? 'bullish-card' : 'bearish-card'}`}>
                  <div className="smc-card-header">
                    <div className="smc-card-symbol-group">
                      <span className="smc-symbol">{setup.symbol}</span>
                      <span className="smc-timeframe-badge">{setup.timeframe.toUpperCase()}</span>
                    </div>
                    <div className="smc-badges-group">
                      <span className={`smc-direction-tag ${isBull ? 'tag-bullish' : 'tag-bearish'}`}>
                        <span className="smc-beacon-dot" />
                        {isBull ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                        {isBull ? 'DEMAND ZONE' : 'SUPPLY ZONE'}
                      </span>
                      <span className="smc-type-tag">
                        {setup.setup_type === 'ORDER_BLOCK' ? 'ORDER BLOCK' : 'FAIR VALUE GAP'}
                      </span>
                    </div>
                  </div>

                  <div className="smc-card-metrics-grid">
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">ZONE BOUNDARY</span>
                      <span className="smc-subvalue font-mono">
                        {formatCurrency(setup.zone_low)} - {formatCurrency(setup.zone_high)}
                      </span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">LAST PRICE</span>
                      <span className="smc-subvalue font-mono">{formatCurrency(setup.last_price)}</span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">DISTANCE</span>
                      <span className={`smc-subvalue font-mono ${Math.abs(setup.distance_pct) <= 1.0 ? 'text-amber' : ''}`}>
                        {setup.distance_pct > 0 ? `+${setup.distance_pct}%` : `${setup.distance_pct}%`}
                      </span>
                    </div>
                    <div className="smc-metric-item">
                      <span className="smc-sublabel">SCORE</span>
                      <span className="smc-subvalue text-emerald font-mono font-bold">
                        {setup.score.toFixed(0)}/100
                      </span>
                    </div>
                  </div>

                  <div className="smc-card-footer">
                    <div className="smc-surge-telemetry">
                      <span>Vol: {setup.volume_ratio}x</span>
                      <span>Displ: {setup.displacement_ratio}x</span>
                    </div>
                    <div className="smc-card-actions">
                      <button
                        className="smc-action-btn secondary group"
                        onClick={() => setPreviewSetup(setup)}
                        title="Inspect Zone"
                      >
                        <span className="btn-icon-disc"><Eye size={12} /></span>
                        <span>Inspect</span>
                      </button>
                      <button
                        className="smc-action-btn primary group"
                        onClick={() => handleLaunchTrade(setup)}
                        title="Deploy Limit Order at Zone"
                      >
                        <span className="btn-icon-disc"><Zap size={12} /></span>
                        <span>Trade</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredSetups.length > 0 && (
            <TablePagination
              currentPage={setupsPagination.currentPage}
              totalItems={setupsPagination.totalItems}
              pageSize={setupsPagination.pageSize}
              onPageChange={setupsPagination.setCurrentPage}
              onPageSizeChange={setupsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}
        </>
      ) : viewMode === 'table' ? (
        <div className="smc-table-wrapper">
          <table className="smc-table">
            <thead>
              <tr>
                {[
                  { key: 'symbol', label: 'SYMBOL' },
                  { key: 'setup_type', label: 'SETUP TYPE' },
                  { key: 'direction', label: 'DIRECTION' },
                  { key: 'zone', label: 'ZONE BOUNDS' },
                  { key: 'last_price', label: 'LAST PRICE' },
                  { key: 'distance_pct', label: 'DISTANCE' },
                  { key: 'volume_ratio', label: 'VOL / DISPL' },
                  { key: 'score', label: 'SCORE' },
                  { key: 'status', label: 'STATUS' },
                ].map((col) => (
                  <th
                    key={col.key}
                    data-sort-managed="true"
                    data-auto-sorted={smcSort.sortCol === col.key ? 'true' : undefined}
                    aria-sort={smcSort.sortCol === col.key ? (smcSort.sortAsc ? 'ascending' : 'descending') : 'none'}
                    onClick={() => smcSort.handleSort(col.key)}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="text-right" data-no-sort="true">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {setupsPagination.paginatedItems.map(setup => {
                const isBull = setup.direction === 'BULLISH';
                return (
                  <tr key={setup.id} onClick={() => setPreviewSetup(setup)} style={{ cursor: 'pointer' }}>
                    <td className="font-bold">{setup.symbol}</td>
                    <td>
                      <span className="smc-type-pill">
                        {setup.setup_type === 'ORDER_BLOCK' ? 'OB' : 'FVG'}
                      </span>
                    </td>
                    <td>
                      <span className={`smc-dir-pill ${isBull ? 'bull' : 'bear'}`}>
                        {isBull ? 'BULLISH DEMAND' : 'BEARISH SUPPLY'}
                      </span>
                    </td>
                    <td className="font-mono">
                      {formatCurrency(setup.zone_low)} - {formatCurrency(setup.zone_high)}
                    </td>
                    <td className="font-mono">{formatCurrency(setup.last_price)}</td>
                    <td className={`font-mono ${Math.abs(setup.distance_pct) <= 1.0 ? 'text-amber' : ''}`}>
                      {setup.distance_pct > 0 ? `+${setup.distance_pct}%` : `${setup.distance_pct}%`}
                    </td>
                    <td className="font-mono text-muted">
                      {setup.volume_ratio}x | {setup.displacement_ratio}x
                    </td>
                    <td className="font-mono font-bold text-emerald">{setup.score.toFixed(0)}</td>
                    <td>
                      <span className="smc-status-pill">{setup.status}</span>
                    </td>
                    <td className="text-right">
                      <div className="smc-table-actions">
                        <button
                          className="smc-table-btn"
                          onClick={() => setPreviewSetup(setup)}
                          title="View Details"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          className="smc-table-btn trade"
                          onClick={(e) => { e.stopPropagation(); handleLaunchTrade(setup); }}
                          title="Quick Trade"
                        >
                          <Zap size={13} />
                          <span>Trade</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredSetups.length > 0 && (
            <TablePagination
              currentPage={setupsPagination.currentPage}
              totalItems={setupsPagination.totalItems}
              pageSize={setupsPagination.pageSize}
              onPageChange={setupsPagination.setCurrentPage}
              onPageSizeChange={setupsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}
        </div>
      ) : (
        <div className="smc-scatter-container">
          <div className="smc-scatter-header">
            <div className="smc-scatter-title-group">
              <div className="smc-scatter-top-pills">
                <span className="smc-badge-pill">CARTESIAN DISPERSION MAP</span>
                <span className="smc-count-pill mono">
                  {scatterSetups.length} {scatterDedupe ? 'Unique Tickers' : 'Total Zones'}
                </span>
              </div>
              <h3 className="smc-scatter-heading">Momentum vs Zone Proximity Map</h3>
              {!isCockpit && (
                <p className="smc-scatter-desc">
                  X-Axis: Displacement Momentum (-4% to +4%) · Y-Axis: Zone Distance (-3.5% to +3.5%). Hover or click to deploy.
                </p>
              )}
            </div>

            {/* In-Chart Control Bar */}
            <div className="smc-scatter-controls">
              {/* Unique Symbols vs All Zones Toggle */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Aggregation">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterDedupe ? 'active' : ''}`}
                  onClick={() => setScatterDedupe(true)}
                  title="Show only the primary zone for each stock (clean view)"
                >
                  Primary ({uniqueSymbolCount})
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${!scatterDedupe ? 'active' : ''}`}
                  onClick={() => setScatterDedupe(false)}
                  title="Show all micro-zones across all stocks"
                >
                  All ({setups.length})
                </button>
              </div>

              {/* Setup Type Filter */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Type Filter">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'ALL' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('ALL')}
                >
                  All Types
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'ORDER_BLOCK' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('ORDER_BLOCK')}
                >
                  OB
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterFilterType === 'FVG' ? 'active' : ''}`}
                  onClick={() => setScatterFilterType('FVG')}
                >
                  FVG
                </button>
              </div>

              {/* Label Density Mode */}
              <div className="smc-scatter-seg-group" role="group" aria-label="Label Density">
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'smart' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('smart')}
                  title="Smart Focus: Displays labels for top 10 prime setups only, avoiding collision"
                >
                  Focus (10)
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'hover' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('hover')}
                  title="Hover Only: Shows 0 floating labels until mouseover"
                >
                  Hover
                </button>
                <button
                  type="button"
                  className={`scatter-seg-btn ${scatterLabelMode === 'all' ? 'active' : ''}`}
                  onClick={() => setScatterLabelMode('all')}
                  title="Show all labels"
                >
                  All
                </button>
              </div>

              {/* Ticker Filter */}
              <div className="scatter-search-wrap">
                <Search size={12} className="scatter-search-icon" />
                <input
                  type="text"
                  placeholder="Filter..."
                  value={scatterSearch}
                  onChange={e => setScatterSearch(e.target.value)}
                  className="scatter-search-input mono"
                />
                {scatterSearch && (
                  <button
                    type="button"
                    className="scatter-search-clear"
                    onClick={() => setScatterSearch('')}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          </div>

          <div
            className="smc-scatter-canvas-wrap"
            onMouseLeave={() => setHoveredSetup(null)}
          >
            <svg
              ref={scatterSvgRef}
              viewBox="0 0 860 500"
              className="smc-scatter-svg"
              onMouseMove={handleScatterMouseMove}
            >
              <defs>
                <radialGradient id="bullGrad" cx="40%" cy="40%" r="60%">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.9" />
                  <stop offset="60%" stopColor="#10b981" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.25" />
                </radialGradient>
                <radialGradient id="bearGrad" cx="40%" cy="40%" r="60%">
                  <stop offset="0%" stopColor="#fb7185" stopOpacity="0.9" />
                  <stop offset="60%" stopColor="#f43f5e" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#e11d48" stopOpacity="0.25" />
                </radialGradient>
                <filter id="nodeGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Quadrant Soft Tints */}
              <rect x="430" y="40" width="380" height="210" fill="rgba(16, 185, 129, 0.025)" rx="4" />
              <rect x="430" y="250" width="380" height="210" fill="rgba(16, 185, 129, 0.05)" rx="4" />
              <rect x="50" y="40" width="380" height="210" fill="rgba(244, 63, 94, 0.05)" rx="4" />
              <rect x="50" y="250" width="380" height="210" fill="rgba(244, 63, 94, 0.025)" rx="4" />

              {/* Grid Lines Y */}
              {[-3, -2, -1, 1, 2, 3].map(val => {
                const y = 250 - (val / 3.5) * 195;
                return (
                  <g key={`y-${val}`}>
                    <line x1="50" y1={y} x2="810" y2={y} stroke="var(--border-subtle, rgba(255, 255, 255, 0.07))" strokeDasharray="3 3" />
                    <text x="45" y={y + 3.5} textAnchor="end" fill="var(--text-muted, #64748b)" fontSize="9.5" fontFamily="monospace" fontWeight="500">
                      {val > 0 ? `+${val}%` : `${val}%`}
                    </text>
                  </g>
                );
              })}

              {/* Grid Lines X */}
              {[-3, -2, -1, 1, 2, 3].map(val => {
                const x = 430 + (val / 4.0) * 360;
                return (
                  <g key={`x-${val}`}>
                    <line x1={x} y1="40" x2={x} y2="460" stroke="var(--border-subtle, rgba(255, 255, 255, 0.07))" strokeDasharray="3 3" />
                    <text x={x} y="476" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="9.5" fontFamily="monospace" fontWeight="500">
                      {val > 0 ? `+${val}%` : `${val}%`}
                    </text>
                  </g>
                );
              })}

              {/* Axes Origin Lines */}
              <line x1="50" y1="250" x2="810" y2="250" stroke="rgba(255, 255, 255, 0.22)" strokeWidth="1.5" />
              <line x1="430" y1="40" x2="430" y2="460" stroke="rgba(255, 255, 255, 0.22)" strokeWidth="1.5" />

              {/* Quadrant Badges (Watermarks in corners - non-blocking) */}
              <g className="quadrant-badge top-right" pointerEvents="none" opacity="1">
                <rect x="620" y="48" width="185" height="20" rx="4" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(16, 185, 129, 0.3)" />
                <text x="712" y="62" textAnchor="middle" fill="var(--profit-green)" fontSize="9.5" fontWeight="700" letterSpacing="0.04em">
                  BULLISH EXPANSION · +Mom / +Dist
                </text>
              </g>

              <g className="quadrant-badge bottom-right" pointerEvents="none" opacity="1">
                <rect x="610" y="432" width="195" height="20" rx="4" fill="rgba(16, 185, 129, 0.16)" stroke="rgba(16, 185, 129, 0.4)" />
                <text x="707" y="446" textAnchor="middle" fill="var(--profit-green)" fontSize="9.5" fontWeight="700" letterSpacing="0.04em">
                  ⚡ DEMAND PULLBACK · Prime Long Zone
                </text>
              </g>

              <g className="quadrant-badge top-left" pointerEvents="none" opacity="1">
                <rect x="58" y="48" width="195" height="20" rx="4" fill="rgba(244, 63, 94, 0.16)" stroke="rgba(244, 63, 94, 0.4)" />
                <text x="155" y="62" textAnchor="middle" fill="var(--loss-red)" fontSize="9.5" fontWeight="700" letterSpacing="0.04em">
                  ⚡ SUPPLY RETEST · Prime Short Zone
                </text>
              </g>

              <g className="quadrant-badge bottom-left" pointerEvents="none" opacity="1">
                <rect x="58" y="432" width="190" height="20" rx="4" fill="rgba(244, 63, 94, 0.12)" stroke="rgba(244, 63, 94, 0.3)" />
                <text x="153" y="446" textAnchor="middle" fill="var(--loss-red)" fontSize="9.5" fontWeight="700" letterSpacing="0.04em">
                  BEARISH BREAKDOWN · Distribution
                </text>
              </g>

              {/* Reticle Guides & Axis Value Callouts for Hovered Point */}
              {hoveredPoint && (
                <g className="scatter-reticle" pointerEvents="none">
                  <line
                    x1="50" y1={hoveredPoint.cy} x2="810" y2={hoveredPoint.cy}
                    stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'}
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                    strokeOpacity="0.8"
                  />
                  <line
                    x1={hoveredPoint.cx} y1="40" x2={hoveredPoint.cx} y2="460"
                    stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'}
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                    strokeOpacity="0.8"
                  />
                  {/* Axis Callout Pills */}
                  <rect x="5" y={hoveredPoint.cy - 9} width="42" height="18" rx="3" fill="#0f172a" stroke={hoveredPoint.isBull ? '#10b981' : '#f43f5e'} strokeWidth="1" />
                  <text x="26" y={hoveredPoint.cy + 3.5} textAnchor="middle" fill="#ffffff" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                    {hoveredPoint.setup.distance_pct > 0 ? `+${hoveredPoint.setup.distance_pct}%` : `${hoveredPoint.setup.distance_pct}%`}
                  </text>
                  {/* Voronoi Snap Highlight Ring */}
                  <circle
                    cx={hoveredPoint.cx}
                    cy={hoveredPoint.cy}
                    r={hoveredPoint.r + 14}
                    fill="none"
                    stroke={hoveredPoint.isBull ? 'var(--profit-green, #10b981)' : 'var(--loss-red, #f43f5e)'}
                    className="voronoi-snap-ring"
                  />
                </g>
              )}

              {/* Data Points */}
              {processedPoints.map(point => {
                const { setup, isBull, cx, cy, r } = point;
                const isHovered = hoveredSetup?.id === setup.id;
                const showLabel = topLabeledIds.has(setup.id);
                const labelWidth = Math.max(50, setup.symbol.length * 7 + 14);

                return (
                  <g
                    key={setup.id}
                    className={`scatter-node ${isHovered ? 'active' : ''}`}
                    onMouseEnter={() => setHoveredSetup(setup)}
                    onClick={() => handleLaunchTrade(setup)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Animated radar ping around hovered point ONLY */}
                    {isHovered && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r + 8}
                        fill="none"
                        stroke={isBull ? '#10b981' : '#f43f5e'}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                        className="anim-radar-spin"
                        style={{ transformOrigin: `${cx}px ${cy}px` }}
                      />
                    )}

                    {/* Main Node Bubble */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? r + 3 : r}
                      fill={isBull ? 'url(#bullGrad)' : 'url(#bearGrad)'}
                      stroke={isBull ? '#10b981' : '#f43f5e'}
                      strokeWidth={isHovered ? 2.5 : 1.2}
                      strokeOpacity={isHovered ? 1 : 0.85}
                      filter={isHovered ? 'url(#nodeGlow)' : undefined}
                      className="scatter-circle"
                    />

                    {/* Badge Pill Label (Only for smart top 10 or hover, preventing all collision) */}
                    {showLabel && (
                      <g
                        transform={`translate(${cx}, ${cy - r - 8})`}
                        pointerEvents="none"
                        className="scatter-pill-label"
                      >
                        <rect
                          x={-labelWidth / 2}
                          y={-14}
                          width={labelWidth}
                          height={16}
                          rx={4}
                          fill="rgba(15, 23, 42, 0.92)"
                          stroke={isHovered ? (isBull ? '#10b981' : '#f43f5e') : 'rgba(255, 255, 255, 0.18)'}
                          strokeWidth={isHovered ? 1.5 : 0.8}
                        />
                        <text
                          x={0}
                          y={-3}
                          textAnchor="middle"
                          fill={isHovered ? '#ffffff' : 'var(--text-secondary, #cbd5e1)'}
                          fontSize="9.5"
                          fontWeight={isHovered ? '800' : '600'}
                          fontFamily="monospace"
                        >
                          {setup.symbol}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* In-Canvas Floating Interactive Tooltip */}
            {hoveredPoint && (
              <div
                className={`smc-floating-tooltip ${hoveredPoint.cy < 140 ? 'flip-down' : 'flip-up'} ${hoveredPoint.cx > 650 ? 'align-left' : hoveredPoint.cx < 200 ? 'align-right' : 'align-center'}`}
                style={{
                  left: `${(hoveredPoint.cx / 860) * 100}%`,
                  top: `${(hoveredPoint.cy / 500) * 100}%`
                }}
              >
                <div className="sft-header">
                  <div className="sft-title-row">
                    <span className="sft-symbol mono">{hoveredPoint.setup.symbol}</span>
                    <span className={`sft-direction-badge ${hoveredPoint.isBull ? 'bull' : 'bear'}`}>
                      {hoveredPoint.isBull ? 'DEMAND' : 'SUPPLY'} · {hoveredPoint.setup.setup_type === 'ORDER_BLOCK' ? 'OB' : 'FVG'}
                    </span>
                  </div>
                  <span className="sft-score-chip mono">
                    Score {hoveredPoint.setup.score.toFixed(0)}/100
                  </span>
                </div>

                <div className="sft-body">
                  <div className="sft-metric">
                    <span className="sft-label">Zone Proximity:</span>
                    <span className={`sft-val mono ${hoveredPoint.isBull ? 'text-emerald' : 'text-rose'}`}>
                      {hoveredPoint.setup.distance_pct > 0 ? `+${hoveredPoint.setup.distance_pct}%` : `${hoveredPoint.setup.distance_pct}%`}
                      {Math.abs(hoveredPoint.setup.distance_pct) <= 0.5 ? ' (Prime Retest)' : ''}
                    </span>
                  </div>
                  <div className="sft-metric">
                    <span className="sft-label">Zone Range:</span>
                    <span className="sft-val mono">
                      {formatCurrency(hoveredPoint.setup.zone_low)} - {formatCurrency(hoveredPoint.setup.zone_high)}
                    </span>
                  </div>
                  <div className="sft-metric">
                    <span className="sft-label">Current LTP:</span>
                    <span className="sft-val mono font-bold">
                      {formatCurrency(hoveredPoint.setup.last_price)}
                    </span>
                  </div>
                </div>

                <div className="sft-footer">
                  <button
                    type="button"
                    className="sft-trade-btn"
                    onClick={() => handleLaunchTrade(hoveredPoint.setup)}
                  >
                    <Zap size={11} /> Deploy Limit / Market Trade
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Contextual Setup Preview Modal */}
      {previewSetup && (
        <div role="presentation" className="smc-modal-overlay" onClick={() => setPreviewSetup(null)}>
          <div role="presentation" className="smc-modal-card" onClick={e => e.stopPropagation()}>
            <div className="smc-modal-header">
              <div>
                <span className="smc-badge-pill">INSTITUTIONAL SPECIFICATION</span>
                <h3 className="smc-modal-title">{previewSetup.symbol} {previewSetup.setup_type}</h3>
              </div>
              <button className="smc-modal-close" onClick={() => setPreviewSetup(null)}>✕</button>
            </div>

            <div className="smc-modal-body">
              <div className="smc-spec-row">
                <span className="smc-spec-label">Timeframe</span>
                <span className="smc-spec-val font-mono">{previewSetup.timeframe.toUpperCase()}</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Setup Type</span>
                <span className="smc-spec-val font-mono">{previewSetup.setup_type}</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Institutional Bias</span>
                <span className={`smc-spec-val font-bold ${previewSetup.direction === 'BULLISH' ? 'text-emerald' : 'text-rose'}`}>
                  {previewSetup.direction === 'BULLISH' ? 'Bullish Demand Block' : 'Bearish Supply Block'}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Zone Range</span>
                <span className="smc-spec-val font-mono font-bold">
                  {formatCurrency(previewSetup.zone_low)} - {formatCurrency(previewSetup.zone_high)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Recommended Entry (Limit)</span>
                <span className="smc-spec-val font-mono text-emerald font-bold">
                  {formatCurrency(previewSetup.direction === 'BULLISH' ? previewSetup.zone_high : previewSetup.zone_low)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Structural Invalidation (Stop Loss)</span>
                <span className="smc-spec-val font-mono text-rose font-bold">
                  {formatCurrency(previewSetup.direction === 'BULLISH' ? previewSetup.zone_low : previewSetup.zone_high)}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Target (1:2 Risk-Reward)</span>
                <span className="smc-spec-val font-mono text-amber font-bold">
                  {formatCurrency(
                    previewSetup.direction === 'BULLISH'
                      ? previewSetup.zone_high + 2 * (previewSetup.zone_high - previewSetup.zone_low)
                      : previewSetup.zone_low - 2 * (previewSetup.zone_high - previewSetup.zone_low)
                  )}
                </span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Volume Expansion</span>
                <span className="smc-spec-val font-mono">{previewSetup.volume_ratio}x 20-bar SMA</span>
              </div>
              <div className="smc-spec-row">
                <span className="smc-spec-label">Confidence Score</span>
                <span className="smc-spec-val font-mono font-bold text-emerald">{previewSetup.score.toFixed(0)}/100</span>
              </div>
            </div>

            <div className="smc-modal-footer">
              <button
                className="smc-action-btn secondary"
                onClick={() => {
                  handleInspectChart(previewSetup.symbol);
                  setPreviewSetup(null);
                }}
              >
                Open in Trading Terminal
              </button>
              <button
                className="smc-action-btn primary"
                onClick={() => {
                  const target = previewSetup;
                  setPreviewSetup(null);
                  handleLaunchTrade(target);
                }}
              >
                <Zap size={14} />
                Deploy Limit Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
