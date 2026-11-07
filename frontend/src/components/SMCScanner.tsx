import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  ShieldCheck, ArrowUpRight, ArrowDownRight, RefreshCw, Search,
  Layers, BarChart2, Eye, Zap, AlertCircle, Clock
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
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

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
    <div className="smc-scanner-container">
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
                      className="smc-action-btn secondary"
                      onClick={() => setPreviewSetup(setup)}
                      title="Inspect Zone"
                    >
                      <Eye size={13} />
                      <span>Inspect</span>
                    </button>
                    <button
                      className="smc-action-btn primary"
                      onClick={() => handleLaunchTrade(setup)}
                      title="Deploy Limit Order at Zone"
                    >
                      <Zap size={13} />
                      <span>Trade</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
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
