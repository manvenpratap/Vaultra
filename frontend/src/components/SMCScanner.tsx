import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  ShieldCheck, ArrowUpRight, ArrowDownRight, RefreshCw, Search,
  Layers, BarChart2, Eye, Zap, AlertCircle, Clock, Crosshair
} from 'lucide-react';
import { fetchSMCScanner } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { QuickTradeDrawer } from './QuickTradeDrawer';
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
}

export function SMCScanner({ onSelectSymbol, onOpenTrading }: SMCScannerProps) {
  const [timeframe, setTimeframe] = useState<string>('15m');
  const [direction, setDirection] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');
  const [setupType, setSetupType] = useState<'ALL' | 'ORDER_BLOCK' | 'FVG'>('ALL');
  const [minScore, setMinScore] = useState<number>(50);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'scatter'>('grid');
  const [hoveredSetup, setHoveredSetup] = useState<SMCSetup | null>(null);

  const [setups, setSetups] = useState<SMCSetup[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  // Quick Trade Drawer state
  const [quickTradeOpen, setQuickTradeOpen] = useState<boolean>(false);
  const [tradeSymbol, setTradeSymbol] = useState<string>('');
  const [tradeSide, setTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [tradePrice, setTradePrice] = useState<number>(0);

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

  const handleLaunchTrade = (setup: SMCSetup) => {
    setTradeSymbol(setup.symbol);
    const side: 'BUY' | 'SELL' = setup.direction === 'BULLISH' ? 'BUY' : 'SELL';
    setTradeSide(side);
    // Entry price at zone boundary for limit order
    const entryPrice = side === 'BUY' ? setup.zone_high : setup.zone_low;
    setTradePrice(entryPrice);
    setQuickTradeOpen(true);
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

      {/* Top Telemetry Header */}
      <div className="smc-telemetry-header">
        <div className="smc-header-left">
          <div className="smc-badge-pill">INSTITUTIONAL SMC SCANNER</div>
          <h2 className="smc-title">Smart Money Concepts & Order Blocks</h2>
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

      {/* Main Content Area */}
      {error && (
        <div className="smc-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && setups.length === 0 ? (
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
        <div className="smc-cards-grid">
          {filteredSetups.map(setup => {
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
      ) : viewMode === 'table' ? (
        <div className="smc-table-wrapper">
          <table className="smc-table">
            <thead>
              <tr>
                <th>SYMBOL</th>
                <th>SETUP TYPE</th>
                <th>DIRECTION</th>
                <th>ZONE BOUNDS</th>
                <th>LAST PRICE</th>
                <th>DISTANCE</th>
                <th>VOL / DISPL</th>
                <th>SCORE</th>
                <th>STATUS</th>
                <th className="text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredSetups.map(setup => {
                const isBull = setup.direction === 'BULLISH';
                return (
                  <tr key={setup.id}>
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
                          onClick={() => handleLaunchTrade(setup)}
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
        </div>
      ) : (
        <div className="smc-scatter-container">
          <div className="smc-scatter-header">
            <div className="smc-scatter-title-group">
              <span className="smc-badge-pill">CARTESIAN ORDER BLOCK DISPERSION</span>
              <h3 className="smc-scatter-heading">Momentum vs Zone Proximity Map</h3>
              <p className="smc-scatter-desc">
                X-Axis: Relative Displacement Momentum (-4% to +4%). Y-Axis: Zone Distance (-3% to +3%). Hover to inspect or click to deploy a limit order.
              </p>
            </div>
            {hoveredSetup && (
              <div className="smc-scatter-hover-card">
                <div className="scatter-hover-sym font-bold">{hoveredSetup.symbol}</div>
                <div className="scatter-hover-metrics font-mono">
                  <span className={hoveredSetup.direction === 'BULLISH' ? 'text-emerald' : 'text-rose'}>
                    {hoveredSetup.direction} ({hoveredSetup.setup_type === 'ORDER_BLOCK' ? 'OB' : 'FVG'})
                  </span>
                  <span>Dist: {hoveredSetup.distance_pct > 0 ? `+${hoveredSetup.distance_pct}%` : `${hoveredSetup.distance_pct}%`}</span>
                  <span>Score: {hoveredSetup.score.toFixed(0)}</span>
                </div>
                <button 
                  className="scatter-hover-trade-btn"
                  onClick={() => handleLaunchTrade(hoveredSetup)}
                >
                  <Zap size={11} /> Trade
                </button>
              </div>
            )}
          </div>

          <div className="smc-scatter-canvas-wrap">
            <svg viewBox="0 0 800 480" className="smc-scatter-svg">
              <defs>
                <radialGradient id="bullGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.2" />
                </radialGradient>
                <radialGradient id="bearGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.2" />
                </radialGradient>
              </defs>

              {/* Quadrant Tints */}
              <rect x="400" y="40" width="360" height="200" fill="rgba(16, 185, 129, 0.03)" />
              <rect x="400" y="240" width="360" height="200" fill="rgba(16, 185, 129, 0.06)" />
              <rect x="40" y="40" width="360" height="200" fill="rgba(244, 63, 94, 0.06)" />
              <rect x="40" y="240" width="360" height="200" fill="rgba(244, 63, 94, 0.03)" />

              {/* Grid Lines */}
              {[-3, -2, -1, 1, 2, 3].map(val => {
                const y = 240 - (val / 3) * 190;
                return (
                  <g key={`y-${val}`}>
                    <line x1="40" y1={y} x2="760" y2={y} stroke="var(--border-subtle, #242b3d)" strokeDasharray="3 3" />
                    <text x="35" y={y + 3} textAnchor="end" fill="var(--text-muted, #64748b)" fontSize="9" fontFamily="monospace">
                      {val > 0 ? `+${val}%` : `${val}%`}
                    </text>
                  </g>
                );
              })}

              {[-3, -2, -1, 1, 2, 3].map(val => {
                const x = 400 + (val / 4) * 350;
                return (
                  <g key={`x-${val}`}>
                    <line x1={x} y1="40" x2={x} y2="440" stroke="var(--border-subtle, #242b3d)" strokeDasharray="3 3" />
                    <text x={x} y="455" textAnchor="middle" fill="var(--text-muted, #64748b)" fontSize="9" fontFamily="monospace">
                      {val > 0 ? `+${val}%` : `${val}%`}
                    </text>
                  </g>
                );
              })}

              {/* Axes Origin */}
              <line x1="40" y1="240" x2="760" y2="240" stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.5" />
              <line x1="400" y1="40" x2="400" y2="440" stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.5" />

              {/* Quadrant Labels */}
              <text x="750" y="55" textAnchor="end" fill="var(--accent-emerald, #10b981)" fontSize="10" fontWeight="bold">
                BULLISH EXPANSION (High Momentum)
              </text>
              <text x="750" y="430" textAnchor="end" fill="var(--accent-emerald, #10b981)" fontSize="10" fontWeight="bold">
                DEMAND PULLBACK (Prime Buy Zone)
              </text>
              <text x="50" y="55" textAnchor="start" fill="var(--accent-rose, #f43f5e)" fontSize="10" fontWeight="bold">
                SUPPLY RETEST (Prime Short Zone)
              </text>
              <text x="50" y="430" textAnchor="start" fill="var(--accent-rose, #f43f5e)" fontSize="10" fontWeight="bold">
                BEARISH BREAKDOWN (Distribution)
              </text>

              {/* Scatter Points */}
              {filteredSetups.map(setup => {
                const isBull = setup.direction === 'BULLISH';
                const xDisp = isBull 
                  ? Math.min(3.8, Math.max(-3.8, (setup.displacement_ratio - 1.0) * 2.2))
                  : Math.max(-3.8, Math.min(3.8, -(setup.displacement_ratio - 1.0) * 2.2));
                const yDist = Math.min(2.8, Math.max(-2.8, setup.distance_pct));
                const cx = 400 + (xDisp / 4) * 350;
                const cy = 240 - (yDist / 3) * 190;
                const r = 5 + (setup.score / 100) * 7;
                const isHovered = hoveredSetup?.id === setup.id;

                return (
                  <g 
                    key={setup.id} 
                    className="scatter-node"
                    onMouseEnter={() => setHoveredSetup(setup)}
                    onClick={() => handleLaunchTrade(setup)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Reticle Guides on Hover */}
                    {isHovered && (
                      <>
                        <line x1="40" y1={cy} x2="760" y2={cy} stroke={isBull ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'} strokeDasharray="3 3" />
                        <line x1={cx} y1="40" x2={cx} y2="440" stroke={isBull ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'} strokeDasharray="3 3" />
                      </>
                    )}
                    {/* Pulsing Beacon Ring */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? r + 6 : r + 4}
                      fill="none"
                      stroke={isBull ? '#10b981' : '#f43f5e'}
                      strokeOpacity={isHovered ? 0.7 : 0.25}
                      strokeWidth="1"
                      strokeDasharray="2 2"
                      className="anim-radar-spin"
                      style={{ transformOrigin: `${cx}px ${cy}px` }}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? r + 3 : r}
                      fill={isBull ? 'url(#bullGrad)' : 'url(#bearGrad)'}
                      stroke={isBull ? '#10b981' : '#f43f5e'}
                      strokeWidth={isHovered ? 2.5 : 1.5}
                      className="scatter-circle"
                    />
                    <text
                      x={cx}
                      y={cy - r - 4}
                      textAnchor="middle"
                      fill={isHovered ? '#f8fafc' : 'var(--text-secondary, #94a3b8)'}
                      fontSize={isHovered ? '11' : '9'}
                      fontWeight={isHovered ? 'bold' : 'normal'}
                      fontFamily="monospace"
                    >
                      {setup.symbol}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Contextual Setup Preview Modal */}
      {previewSetup && (
        <div className="smc-modal-overlay" onClick={() => setPreviewSetup(null)}>
          <div className="smc-modal-card" onClick={e => e.stopPropagation()}>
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

      {/* Quick Trade Drawer */}
      <QuickTradeDrawer
        isOpen={quickTradeOpen}
        onClose={() => setQuickTradeOpen(false)}
        initialSymbol={tradeSymbol}
        initialTxType={tradeSide}
        initialPrice={tradePrice}
      />
    </div>
  );
}
