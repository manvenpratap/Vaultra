import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  TrendingUp, Zap, Target, RefreshCw, Filter, 
  ArrowUpRight, CheckCircle2
} from 'lucide-react';
import { 
  fetchVCPScreener, fetchStockbeeScreener, 
  VCPCandidate, StockbeeCandidate 
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './AlphaScreeners.css';

interface AlphaScreenersProps {
  initialTab?: 'vcp' | 'stockbee';
  onOpenTrading?: (symbol: string) => void;
}

export function AlphaScreeners({ initialTab = 'vcp', onOpenTrading }: AlphaScreenersProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'vcp' | 'stockbee'>(initialTab);
  
  // Data state
  const [vcpCandidates, setVcpCandidates] = useState<VCPCandidate[]>([]);
  const [stockbeeCandidates, setStockbeeCandidates] = useState<StockbeeCandidate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  
  // Filters
  const [vcpFilter, setVcpFilter] = useState<'ALL' | 'READY' | 'STAGE2'>('ALL');
  const [stockbeeFilter, setStockbeeFilter] = useState<'ALL' | 'EPISODIC_PIVOT' | 'MOMENTUM_BURST'>('ALL');

  const loadData = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);

    try {
      const [vcpRes, sbRes] = await Promise.all([
        fetchVCPScreener(force),
        fetchStockbeeScreener(force)
      ]);
      setVcpCandidates(vcpRes.candidates || []);
      setStockbeeCandidates(sbRes.candidates || []);
    } catch (err) {
      console.error('Failed to load alpha screeners:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const handleTradeClick = (symbol: string) => {
    if (onOpenTrading) {
      onOpenTrading(symbol);
    } else {
      navigate(`/trading?symbol=${encodeURIComponent(symbol)}`);
    }
  };

  // Filtered lists
  const filteredVcp = vcpCandidates.filter(c => {
    if (vcpFilter === 'READY') return c.execution_state === 'PRE_BREAKOUT' || c.execution_state === 'BREAKING_OUT';
    if (vcpFilter === 'STAGE2') return c.stage2_passed;
    return true;
  });

  const filteredStockbee = stockbeeCandidates.filter(c => {
    if (stockbeeFilter === 'EPISODIC_PIVOT') return c.setup_type === 'EPISODIC_PIVOT';
    if (stockbeeFilter === 'MOMENTUM_BURST') return c.setup_type === 'MOMENTUM_BURST';
    return true;
  });

  return (
    <div className="alpha-screeners-container">
      {/* ── Header & Mode Switcher ────────────────────────────────────── */}
      <div className="alpha-screeners-header">
        <div className="alpha-screeners-title-group">
          <div className="alpha-badge-pill">
            <TrendingUp size={14} className="text-emerald" />
            <span>INSTITUTIONAL MOMENTUM RADAR</span>
          </div>
          <h2 className="alpha-title">High-Probability Indian Equity Setups</h2>
          <p className="alpha-subtitle">
            Minervini Stage 2 Volatility Contraction &amp; Stockbee Institutional Demand Shocks
          </p>
        </div>

        <div className="alpha-header-actions">
          <div className="alpha-tab-toggle" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'vcp'}
              className={`alpha-tab-toggle-btn ${activeTab === 'vcp' ? 'active' : ''}`}
              onClick={() => setActiveTab('vcp')}
            >
              <Target size={14} />
              <span>Minervini VCP ({vcpCandidates.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stockbee'}
              className={`alpha-tab-toggle-btn ${activeTab === 'stockbee' ? 'active' : ''}`}
              onClick={() => setActiveTab('stockbee')}
            >
              <Zap size={14} />
              <span>Stockbee Momentum ({stockbeeCandidates.length})</span>
            </button>
          </div>

          <button
            type="button"
            className="alpha-refresh-btn"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            title="Rescan Nifty universe"
          >
            <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Scanning...' : 'Rescan'}</span>
          </button>
        </div>
      </div>

      {/* ── Telemetry Summary Strip ─────────────────────────────────── */}
      <div className="alpha-summary-strip">
        <div className="alpha-summary-card">
          <span className="alpha-summary-label">Active Setup Pool</span>
          <span className="alpha-summary-val font-mono">
            {activeTab === 'vcp' ? vcpCandidates.length : stockbeeCandidates.length} Candidates
          </span>
          <span className="alpha-summary-sub">Nifty 500 Liquidity Universe</span>
        </div>

        <div className="alpha-summary-card">
          <span className="alpha-summary-label">Breakout Readiness</span>
          <span className="alpha-summary-val font-mono text-emerald">
            {activeTab === 'vcp' 
              ? `${vcpCandidates.filter(c => c.execution_state === 'PRE_BREAKOUT' || c.execution_state === 'BREAKING_OUT').length} At Pivot`
              : `${stockbeeCandidates.filter(c => c.close_range_position_pct >= 70).length} Power Closes`}
          </span>
          <span className="alpha-summary-sub">Within actionable execution zone</span>
        </div>

        <div className="alpha-summary-card">
          <span className="alpha-summary-label">Discipline Filter</span>
          <span className="alpha-summary-val font-mono text-cyan">
            {activeTab === 'vcp' ? 'Max Risk ≤ 6%' : 'Volume Surge ≥ 2.0x'}
          </span>
          <span className="alpha-summary-sub">Tight structural invalidation</span>
        </div>

        <div className="alpha-summary-card">
          <span className="alpha-summary-label">Execution Strategy</span>
          <span className="alpha-summary-val font-mono">
            {activeTab === 'vcp' ? 'Pivot Breakout / Pullback' : 'EP Next-Day Continuation'}
          </span>
          <span className="alpha-summary-sub">Stop Loss strictly at pivot swing</span>
        </div>
      </div>

      {/* ── Sub-Filter Bar ─────────────────────────────────────────── */}
      <div className="alpha-filter-bar">
        <div className="alpha-filter-left">
          <Filter size={13} className="text-muted" />
          <span className="alpha-filter-text">Filter:</span>
          {activeTab === 'vcp' ? (
            <div className="alpha-filter-pills">
              <button
                type="button"
                className={`alpha-filter-pill ${vcpFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setVcpFilter('ALL')}
              >
                All ({vcpCandidates.length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${vcpFilter === 'READY' ? 'active' : ''}`}
                onClick={() => setVcpFilter('READY')}
              >
                Pre-Breakout / Breaking Out ({vcpCandidates.filter(c => c.execution_state === 'PRE_BREAKOUT' || c.execution_state === 'BREAKING_OUT').length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${vcpFilter === 'STAGE2' ? 'active' : ''}`}
                onClick={() => setVcpFilter('STAGE2')}
              >
                Confirmed Stage 2 ({vcpCandidates.filter(c => c.stage2_passed).length})
              </button>
            </div>
          ) : (
            <div className="alpha-filter-pills">
              <button
                type="button"
                className={`alpha-filter-pill ${stockbeeFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setStockbeeFilter('ALL')}
              >
                All ({stockbeeCandidates.length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${stockbeeFilter === 'EPISODIC_PIVOT' ? 'active' : ''}`}
                onClick={() => setStockbeeFilter('EPISODIC_PIVOT')}
              >
                Episodic Pivots ({stockbeeCandidates.filter(c => c.setup_type === 'EPISODIC_PIVOT').length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${stockbeeFilter === 'MOMENTUM_BURST' ? 'active' : ''}`}
                onClick={() => setStockbeeFilter('MOMENTUM_BURST')}
              >
                4% Momentum Bursts ({stockbeeCandidates.filter(c => c.setup_type === 'MOMENTUM_BURST').length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Content Grid ───────────────────────────────────────────── */}
      {loading ? (
        <div className="alpha-loading-box">
          <RefreshCw size={24} className="spin text-cyan" />
          <p>Scanning Indian equity universe against momentum filters...</p>
        </div>
      ) : activeTab === 'vcp' ? (
        filteredVcp.length === 0 ? (
          <div className="alpha-empty-state">
            <Target size={32} className="text-muted" />
            <h3>No Active VCP Candidates</h3>
            <p>No symbols currently match the strict 7-point Stage 2 and multi-contraction criteria.</p>
          </div>
        ) : (
          <div className="alpha-cards-grid">
            {filteredVcp.map((c) => (
              <div key={c.symbol} className="alpha-candidate-card">
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{c.symbol}</span>
                      <span className="alpha-sector-pill">{c.sector}</span>
                    </div>
                    <div className="alpha-price-row">
                      <span className="alpha-price font-mono">{formatCurrency(c.current_price)}</span>
                      <span className={`alpha-change font-mono ${c.change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {c.change_pct >= 0 ? `+${c.change_pct}%` : `${c.change_pct}%`}
                      </span>
                    </div>
                  </div>

                  <div className="alpha-score-col">
                    <span className="alpha-score-label">VCP SCORE</span>
                    <span className="alpha-score-val font-mono">{c.score}</span>
                  </div>
                </div>

                {/* State & Contraction Tag */}
                <div className="alpha-tag-row">
                  <span className={`alpha-state-pill state-${c.execution_state.toLowerCase()}`}>
                    {c.execution_state.replace('_', ' ')}
                  </span>
                  {c.valid_vcp && (
                    <span className="alpha-subtag-pill text-emerald">
                      <CheckCircle2 size={11} /> {c.num_contractions}T Contractions Tightening
                    </span>
                  )}
                  {c.volume_dryup && (
                    <span className="alpha-subtag-pill text-cyan">
                      Vol Dry-Up
                    </span>
                  )}
                </div>

                {/* Contractions Wave Breakdown */}
                {c.contractions && c.contractions.length > 0 && (
                  <div className="alpha-contractions-ladder">
                    <span className="alpha-ladder-label">Contractions (Depth Decay):</span>
                    <div className="alpha-waves-row">
                      {c.contractions.map((w, idx) => (
                        <div key={idx} className="alpha-wave-badge font-mono">
                          W{w.number}: -{w.depth_pct}% ({w.length_days}d)
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key Execution Levels */}
                <div className="alpha-levels-grid font-mono">
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Pivot Entry</span>
                    <span className="alpha-lvl-val text-cyan">{formatCurrency(c.pivot_price)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Stop Loss</span>
                    <span className="alpha-lvl-val text-rose">{formatCurrency(c.stop_loss)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Risk %</span>
                    <span className="alpha-lvl-val text-amber">{c.risk_pct}%</span>
                  </div>
                </div>

                <div className="alpha-notes-box">
                  <span className="alpha-notes-text">{c.notes}</span>
                </div>

                <div className="alpha-card-footer">
                  <button
                    type="button"
                    className="alpha-trade-btn"
                    onClick={() => handleTradeClick(c.symbol)}
                  >
                    <span>Quick Trade</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        filteredStockbee.length === 0 ? (
          <div className="alpha-empty-state">
            <Zap size={32} className="text-muted" />
            <h3>No Active Stockbee Momentum Setups</h3>
            <p>No symbols currently meet the strict gap-up, volume shock, or 4% burst threshold.</p>
          </div>
        ) : (
          <div className="alpha-cards-grid">
            {filteredStockbee.map((c) => (
              <div key={c.symbol} className="alpha-candidate-card">
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{c.symbol}</span>
                      <span className="alpha-sector-pill">{c.sector}</span>
                    </div>
                    <div className="alpha-price-row">
                      <span className="alpha-price font-mono">{formatCurrency(c.current_price)}</span>
                      <span className={`alpha-change font-mono ${c.change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {c.change_pct >= 0 ? `+${c.change_pct}%` : `${c.change_pct}%`}
                      </span>
                    </div>
                  </div>

                  <div className="alpha-score-col">
                    <span className="alpha-score-label">SHOCK SCORE</span>
                    <span className="alpha-score-val font-mono">{c.score}</span>
                  </div>
                </div>

                {/* State Tag */}
                <div className="alpha-tag-row">
                  <span className={`alpha-state-pill ${c.setup_type === 'EPISODIC_PIVOT' ? 'state-breaking_out' : 'state-pre_breakout'}`}>
                    {c.setup_type === 'EPISODIC_PIVOT' ? '⚡ EPISODIC PIVOT' : '🚀 4% MOMENTUM BURST'}
                  </span>
                  <span className="alpha-subtag-pill text-cyan">
                    {c.volume_surge_ratio}x Vol Surge
                  </span>
                  {c.gap_pct > 0 && (
                    <span className="alpha-subtag-pill text-emerald">
                      +{c.gap_pct}% Gap
                    </span>
                  )}
                </div>

                {/* Range & Close Bar */}
                <div className="alpha-range-stat font-mono">
                  <div className="alpha-range-row">
                    <span>Close in Day Range:</span>
                    <span className="text-emerald">{c.close_range_position_pct}% (High)</span>
                  </div>
                  <div className="alpha-progress-track">
                    <div 
                      className="alpha-progress-fill" 
                      style={{ width: `${Math.min(100, Math.max(0, c.close_range_position_pct))}%` }}
                    />
                  </div>
                </div>

                {/* Levels */}
                <div className="alpha-levels-grid font-mono">
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Pivot / Trigger</span>
                    <span className="alpha-lvl-val text-cyan">{formatCurrency(c.pivot_price)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Day Low Stop</span>
                    <span className="alpha-lvl-val text-rose">{formatCurrency(c.stop_loss)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Risk %</span>
                    <span className="alpha-lvl-val text-amber">{c.risk_pct}%</span>
                  </div>
                </div>

                <div className="alpha-notes-box">
                  <span className="alpha-notes-text">{c.notes}</span>
                </div>

                <div className="alpha-card-footer">
                  <button
                    type="button"
                    className="alpha-trade-btn"
                    onClick={() => handleTradeClick(c.symbol)}
                  >
                    <span>Quick Trade</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
