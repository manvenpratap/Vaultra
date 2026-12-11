import { useState, useEffect, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import anime from 'animejs';
import { useNavigate } from 'react-router-dom';
import { 
  TrendingUp, TrendingDown, Zap, Target, RefreshCw, Filter, 
  ArrowUpRight, CheckCircle2, AlertTriangle, Scale, Briefcase, Search,
  Clock, Shield
} from 'lucide-react';
import { 
  fetchVCPScreener, fetchStockbeeScreener, fetchPairTradingSignals, fetchExhaustionReversals,
  fetchQuickBacktestStats, fetchHoldings,
  VCPCandidate, ContractionWave, StockbeeCandidate, PairAnalysisDetail, ExhaustionSetup 
} from '../../utils/api';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { formatCurrency, formatTargetUpsideSuffix } from '../../utils/formatters';
import { prefersReducedMotion } from '../../utils/motionBudget';
import { PairBasketModal } from './PairBasketModal';
import './AlphaScreeners.css';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { useRegisterSectionGuide } from '../../context/guideStore';

interface PairSpreadPoint {
  date?: string;
  timestamp?: string;
  zscore?: number;
  z_score?: number;
  z?: number;
  spread?: number;
}

type PairWithHistory = PairAnalysisDetail & {
  spread_history?: Array<PairSpreadPoint | number>;
  zscore_history?: Array<PairSpreadPoint | number>;
};

function VcpContractionSparkline({
  contractions,
  symbol,
  validVcp,
}: {
  contractions: ContractionWave[];
  symbol: string;
  validVcp: boolean;
}) {
  const width = 280;
  const height = 58;
  const padX = 18;
  const padTop = 10;
  const padBottom = 15;

  const { areaPath, linePath, points, gradId } = useMemo(() => {
    const safeGradId = `vcp-grad-${symbol.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const maxDepth = Math.max(5, d3.max(contractions, (d) => Math.abs(d.depth_pct)) ?? 10);
    const yScale = d3
      .scaleLinear()
      .domain([0, maxDepth * 1.15])
      .range([height - padBottom, padTop]);

    const xForIndex = (i: number) =>
      contractions.length === 1
        ? width / 2
        : d3.scaleLinear().domain([0, contractions.length - 1]).range([padX, width - padX])(i);

    const areaGen = d3
      .area<ContractionWave>()
      .x((_, i) => xForIndex(i))
      .y0(height - padBottom)
      .y1((d) => yScale(Math.abs(d.depth_pct)))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<ContractionWave>()
      .x((_, i) => xForIndex(i))
      .y((d) => yScale(Math.abs(d.depth_pct)))
      .curve(d3.curveMonotoneX);

    const pts = contractions.map((w, i) => ({
      x: xForIndex(i),
      y: yScale(Math.abs(w.depth_pct)),
      wave: w,
    }));

    return {
      areaPath: contractions.length >= 2 ? (areaGen(contractions) ?? '') : '',
      linePath: contractions.length >= 2 ? (lineGen(contractions) ?? '') : '',
      points: pts,
      gradId: safeGradId,
    };
  }, [contractions, symbol]);

  const strokeColor = validVcp ? 'var(--profit-green, #10b981)' : 'var(--accent-cyan, #06b6d4)';

  return (
    <div className="alpha-vcp-sparkline-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="alpha-vcp-sparkline-svg"
        role="img"
        aria-label={`VCP contraction funnel sparkline for ${symbol}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={0.32} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity={0.02} />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={height - padBottom}
          x2={width - padX}
          y2={height - padBottom}
          stroke="var(--border-subtle, rgba(255,255,255,0.12))"
          strokeDasharray="2 3"
          strokeWidth={1}
        />

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        )}

        {points.map(({ x, y, wave }) => (
          <g key={wave.number}>
            <circle
              cx={x}
              cy={y}
              r={3}
              fill={strokeColor}
              stroke="var(--bg-card, #0f172a)"
              strokeWidth={1.2}
            >
              <title>{`W${wave.number}: -${wave.depth_pct}% (${wave.length_days}d)`}</title>
            </circle>
            <text
              x={x}
              y={height - 3}
              textAnchor="middle"
              className="alpha-sparkline-label font-mono"
            >
              {`W${wave.number}`}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function PairZScoreBandChart({ pair }: { pair: PairWithHistory }) {
  const width = 300;
  const height = 92;
  const margin = { top: 10, right: 28, bottom: 14, left: 10 };

  const series = useMemo(() => {
    const raw = pair.spread_history?.length
      ? pair.spread_history
      : pair.zscore_history?.length
        ? pair.zscore_history
        : [];

    const parsed: Array<{ idx: number; z: number; date?: string }> = [];
    raw.forEach((item, idx) => {
      if (typeof item === 'number') {
        if (Number.isFinite(item)) parsed.push({ idx, z: item });
        return;
      }
      if (item && typeof item === 'object') {
        const val = item.zscore ?? item.z_score ?? item.z;
        if (typeof val === 'number' && Number.isFinite(val)) {
          parsed.push({ idx, z: val, date: item.date ?? item.timestamp });
        }
      }
    });
    return parsed;
  }, [pair.spread_history, pair.zscore_history]);

  const chart = useMemo(() => {
    if (series.length < 2) return null;

    const maxAbs = Math.max(2.6, d3.max(series, (d) => Math.abs(d.z)) ?? 2.6);
    const xScale = d3
      .scaleLinear()
      .domain([0, series.length - 1])
      .range([margin.left, width - margin.right]);

    const yScale = d3
      .scaleLinear()
      .domain([-maxAbs, maxAbs])
      .range([height - margin.bottom, margin.top]);

    const lineGen = d3
      .line<{ idx: number; z: number }>()
      .x((_, i) => xScale(i))
      .y((d) => yScale(d.z))
      .curve(d3.curveMonotoneX);

    const last = series[series.length - 1];
    return {
      linePath: lineGen(series) ?? '',
      yZero: yScale(0),
      yPlus2: yScale(2),
      yMinus2: yScale(-2),
      yTop: yScale(maxAbs),
      yBottom: yScale(-maxAbs),
      lastX: xScale(series.length - 1),
      lastY: yScale(last.z),
      lastZ: last.z,
    };
  }, [series]);

  if (!chart) {
    return (
      <div className="alpha-zscore-band-box alpha-zscore-empty">
        <span className="alpha-zscore-empty-title">Spread Z-Score Band (±2σ)</span>
        <span className="alpha-zscore-empty-sub font-mono">
          Spread Z-score history unavailable · Current: {pair.current_zscore >= 0 ? `+${pair.current_zscore.toFixed(2)}` : pair.current_zscore.toFixed(2)}σ
        </span>
      </div>
    );
  }

  const lastColor =
    Math.abs(chart.lastZ) >= 3.5
      ? 'var(--accent-rose, #f43f5e)'
      : Math.abs(chart.lastZ) >= 2.0
        ? 'var(--profit-green, #10b981)'
        : 'var(--accent-cyan, #06b6d4)';

  return (
    <div className="alpha-zscore-band-box">
      <div className="alpha-zscore-band-header">
        <span className="alpha-ladder-label">Spread Z-Score Band (±2σ Entry Zones)</span>
        <span className="alpha-zscore-pts font-mono">{series.length}d</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="alpha-zscore-band-svg"
        role="img"
        aria-label={`Spread Z-Score band for ${pair.symbol_a} / ${pair.symbol_b}`}
      >
        {/* +2σ Short Spread Entry Zone */}
        <rect
          x={margin.left}
          y={chart.yTop}
          width={width - margin.left - margin.right}
          height={Math.max(0, chart.yPlus2 - chart.yTop)}
          className="alpha-zband-short-zone"
        />

        {/* -2σ Long Spread Entry Zone */}
        <rect
          x={margin.left}
          y={chart.yMinus2}
          width={width - margin.left - margin.right}
          height={Math.max(0, chart.yBottom - chart.yMinus2)}
          className="alpha-zband-long-zone"
        />

        {/* +2σ, 0, -2σ reference lines */}
        <line
          x1={margin.left}
          y1={chart.yPlus2}
          x2={width - margin.right}
          y2={chart.yPlus2}
          stroke="var(--accent-rose, #f43f5e)"
          strokeOpacity={0.55}
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        <line
          x1={margin.left}
          y1={chart.yZero}
          x2={width - margin.right}
          y2={chart.yZero}
          stroke="var(--text-muted, #94a3b8)"
          strokeOpacity={0.6}
          strokeDasharray="2 2"
          strokeWidth={1}
        />
        <line
          x1={margin.left}
          y1={chart.yMinus2}
          x2={width - margin.right}
          y2={chart.yMinus2}
          stroke="var(--profit-green, #10b981)"
          strokeOpacity={0.55}
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {/* Axis labels */}
        <text x={width - margin.right + 4} y={chart.yPlus2 + 3} className="alpha-zband-axis font-mono">
          +2σ
        </text>
        <text x={width - margin.right + 4} y={chart.yZero + 3} className="alpha-zband-axis font-mono">
          0
        </text>
        <text x={width - margin.right + 4} y={chart.yMinus2 + 3} className="alpha-zband-axis font-mono">
          -2σ
        </text>

        {/* Z-Score trajectory */}
        <path
          d={chart.linePath}
          fill="none"
          stroke="var(--accent-cyan, #06b6d4)"
          strokeWidth={1.75}
          strokeLinecap="round"
        />

        {/* Latest Z-Score marker */}
        <circle
          cx={chart.lastX}
          cy={chart.lastY}
          r={3.2}
          fill={lastColor}
          stroke="var(--bg-card, #0f172a)"
          strokeWidth={1.2}
        >
          <title>{`Latest Z-Score: ${chart.lastZ >= 0 ? '+' : ''}${chart.lastZ.toFixed(2)}σ`}</title>
        </circle>
      </svg>
    </div>
  );
}

interface AlphaScreenersProps {
  initialTab?: 'vcp' | 'stockbee' | 'pairs' | 'exhaustion';
  onOpenTrading?: (symbol: string) => void;
}

export function AlphaScreeners({ initialTab = 'vcp', onOpenTrading }: AlphaScreenersProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'vcp' | 'stockbee' | 'pairs' | 'exhaustion'>(initialTab);
  const alphaGuideMap: Record<typeof activeTab, string> = {
    vcp: 'labVcp',
    stockbee: 'labStockbee',
    pairs: 'labPairs',
    exhaustion: 'labExhaustion',
  };
  const currentAlphaGuideKey = alphaGuideMap[activeTab] || 'labVcp';
  useRegisterSectionGuide(currentAlphaGuideKey);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  
  // Data state
  const [vcpCandidates, setVcpCandidates] = useState<VCPCandidate[]>([]);
  const [stockbeeCandidates, setStockbeeCandidates] = useState<StockbeeCandidate[]>([]);
  const [pairs, setPairs] = useState<PairAnalysisDetail[]>([]);
  const [johansenBaskets, setJohansenBaskets] = useState<any[]>([]);
  const [exhaustionCandidates, setExhaustionCandidates] = useState<ExhaustionSetup[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [quickStatsMap, setQuickStatsMap] = useState<Record<string, any>>({});
  const [quickStatsLoading, setQuickStatsLoading] = useState<string | null>(null);

  const handleLoadQuickStats = async (sym: string) => {
    setQuickStatsLoading(sym);
    try {
      const res = await fetchQuickBacktestStats(sym);
      if (res?.best_1y) {
        setQuickStatsMap(prev => ({ ...prev, [sym]: res.best_1y }));
      }
    } finally {
      setQuickStatsLoading(null);
    }
  };
  
  // Filters
  const { selectedAccountId } = usePortfolioScope();
  const [heldMap, setHeldMap] = useState<Map<string, { qty: number; pnlPct: number }>>(new Map());
  const [heldOnly, setHeldOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const gridRef = useRef<HTMLDivElement | null>(null);

  const [vcpFilter, setVcpFilter] = useState<'ALL' | 'READY' | 'STAGE2'>('ALL');
  const [vcpShowAll, setVcpShowAll] = useState(false);
  const [stockbeeFilter, setStockbeeFilter] = useState<'ALL' | 'EPISODIC_PIVOT' | 'MOMENTUM_BURST'>('ALL');
  const [pairFilter, setPairFilter] = useState<'ALL' | 'SIGNALS_ONLY' | 'COINTEGRATED'>('ALL');
  const [exhaustionFilter, setExhaustionFilter] = useState<'ALL' | 'CLIMAX_TOP' | 'WASHOUT_BOTTOM'>('ALL');

  useEffect(() => {
    let cancelled = false;
    fetchHoldings(selectedAccountId)
      .then((res: any) => {
        if (cancelled) return;
        const items = Array.isArray(res) ? res : (res?.holdings || []);
        const next = new Map<string, { qty: number; pnlPct: number }>();
        for (const h of items) {
          const sym = String(h.symbol || h.tradingsymbol || '').trim().toUpperCase();
          if (!sym) continue;
          const prev = next.get(sym);
          const qty = Number(h.qty ?? h.quantity ?? h.total_qty ?? 0);
          const pnlPct = Number(h.pnl_pct ?? h.pnlPct ?? 0);
          next.set(sym, {
            qty: (prev?.qty || 0) + qty,
            pnlPct: prev ? prev.pnlPct : pnlPct,
          });
        }
        setHeldMap(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId]);

  // Interactive Pair Basket Modal
  const [selectedPairForBasket, setSelectedPairForBasket] = useState<PairAnalysisDetail | null>(null);

  const loadData = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);

    try {
      const [vcpRes, sbRes, pairsRes, exhRes] = await Promise.allSettled([
        fetchVCPScreener(force),
        fetchStockbeeScreener(force),
        fetchPairTradingSignals(force),
        fetchExhaustionReversals(force)
      ]);
      if (vcpRes.status === 'fulfilled') setVcpCandidates(vcpRes.value?.candidates || []);
      if (sbRes.status === 'fulfilled') setStockbeeCandidates(sbRes.value?.candidates || []);
      if (pairsRes.status === 'fulfilled') {
        setPairs(pairsRes.value?.pairs || []);
        setJohansenBaskets(pairsRes.value?.johansen_baskets || []);
      }
      if (exhRes.status === 'fulfilled') setExhaustionCandidates(exhRes.value?.candidates || []);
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
      navigate(`/trading/order_form?symbol=${encodeURIComponent(symbol)}`);
    }
  };

  const handleExhaustionTradeClick = (c: ExhaustionSetup) => {
    const side = c.pattern_type === 'CLIMAX_TOP' ? 'SELL' : 'BUY';
    const params = new URLSearchParams({
      symbol: c.symbol,
      tab: 'order_form',
      side,
      trigger_price: String(c.trigger_price),
      stop_loss: String(c.stop_loss_price),
      target_1: String(c.target_1),
      target_2: String(c.target_2),
      pattern: c.pattern_type,
      score: String(c.exhaustion_score ?? ''),
      rr: String(c.risk_reward_ratio ?? ''),
      atr_ext: String(c.atr_extension_multiple ?? ''),
      vol_surge: String(c.volume_surge_multiple ?? ''),
      wick: String(c.wick_percentage ?? ''),
      directive: c.action_directive || '',
      fno: c.fno_eligible ? '1' : '0'
    });
    navigate(`/trading/order_form?${params.toString()}`);
  };

  // Filtered lists
  const q = searchQuery.trim().toUpperCase();
  const isHeld = (sym?: string) => Boolean(sym && heldMap.has(sym.trim().toUpperCase()));

  const filteredVcp = vcpCandidates.filter(c => {
    if (heldOnly && !isHeld(c.symbol)) return false;
    if (q && !c.symbol.toUpperCase().includes(q) && !(c.sector || '').toUpperCase().includes(q)) return false;
    if (vcpFilter === 'READY') return c.execution_state === 'PRE_BREAKOUT' || c.execution_state === 'BREAKING_OUT';
    if (vcpFilter === 'STAGE2') return c.stage2_passed;
    return true;
  });

  const filteredStockbee = stockbeeCandidates.filter(c => {
    if (heldOnly && !isHeld(c.symbol)) return false;
    if (q && !c.symbol.toUpperCase().includes(q) && !(c.sector || '').toUpperCase().includes(q)) return false;
    if (stockbeeFilter === 'EPISODIC_PIVOT') return c.setup_type === 'EPISODIC_PIVOT';
    if (stockbeeFilter === 'MOMENTUM_BURST') return c.setup_type === 'MOMENTUM_BURST';
    return true;
  });

  const filteredPairs = pairs.filter(p => {
    if (heldOnly && !isHeld(p.symbol_a) && !isHeld(p.symbol_b)) return false;
    if (q && !p.symbol_a.toUpperCase().includes(q) && !p.symbol_b.toUpperCase().includes(q)) return false;
    if (pairFilter === 'SIGNALS_ONLY') return p.signal !== 'NEUTRAL';
    if (pairFilter === 'COINTEGRATED') return p.is_cointegrated;
    return true;
  });

  const filteredExhaustion = exhaustionCandidates.filter(c => {
    if (heldOnly && !isHeld(c.symbol)) return false;
    if (q && !c.symbol.toUpperCase().includes(q)) return false;
    if (exhaustionFilter === 'CLIMAX_TOP') return c.pattern_type === 'CLIMAX_TOP';
    if (exhaustionFilter === 'WASHOUT_BOTTOM') return c.pattern_type === 'WASHOUT_BOTTOM';
    return true;
  });

  const heldInActiveTab =
    activeTab === 'vcp'
      ? vcpCandidates.filter(c => isHeld(c.symbol)).length
      : activeTab === 'stockbee'
        ? stockbeeCandidates.filter(c => isHeld(c.symbol)).length
        : activeTab === 'pairs'
          ? pairs.filter(p => isHeld(p.symbol_a) || isHeld(p.symbol_b)).length
          : exhaustionCandidates.filter(c => isHeld(c.symbol)).length;

  useEffect(() => {
    if (!gridRef.current || prefersReducedMotion()) return;
    const cards = gridRef.current.querySelectorAll('.alpha-candidate-card');
    if (cards.length === 0) return;
    anime.remove(cards);
    anime({
      targets: Array.from(cards).slice(0, 6),
      opacity: [0, 1],
      translateY: [8, 0],
      delay: anime.stagger(24),
      duration: 220,
      easing: 'easeOutCubic',
    });
  }, [activeTab]);

  return (
    <div className="alpha-screeners-container">
      {/* ── Header & Mode Switcher ────────────────────────────────────── */}
      <div className="alpha-screeners-header">
        <div className="alpha-screeners-title-group">
          <div className="alpha-badge-pill">
            <TrendingUp size={14} className="text-emerald" />
            <span>INSTITUTIONAL QUANTITATIVE RADAR</span>
          </div>
          <h2 className="alpha-title">High-Probability Indian Market Setups</h2>
          <p className="alpha-subtitle">
            Minervini Stage 2 VCP · Stockbee Momentum · Cointegrated Stat-Arb Pairs · Climax Exhaustion Reversals
          </p>
        </div>

        <div className="alpha-header-actions">
          <button
            type="button"
            className="alpha-refresh-btn"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            title="Rescan universe"
          >
            <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Scanning...' : 'Rescan'}</span>
          </button>
          <SectionHelpButton guideKey={currentAlphaGuideKey} title="Alpha Screener Methodology & Formulas" />
        </div>
      </div>

      {/* ── Telemetry Summary Strip ─────────────────────────────────── */}
      <div className="alpha-summary-strip">
        {activeTab === 'vcp' && (
          <>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Active Setup Pool</span>
              <span className="alpha-summary-val font-mono">{vcpCandidates.length} Candidates</span>
              <span className="alpha-summary-sub">Nifty 500 Liquidity Universe</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Breakout Readiness</span>
              <span className="alpha-summary-val font-mono text-emerald">
                {vcpCandidates.filter(c => c.execution_state === 'PRE_BREAKOUT' || c.execution_state === 'BREAKING_OUT').length} At Pivot
              </span>
              <span className="alpha-summary-sub">Within actionable execution zone</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Discipline Filter</span>
              <span className="alpha-summary-val font-mono text-cyan">Max Risk ≤ 6%</span>
              <span className="alpha-summary-sub">Tight structural invalidation</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Execution Strategy</span>
              <span className="alpha-summary-val font-mono">Pivot Breakout / Pullback</span>
              <span className="alpha-summary-sub">Stop Loss strictly at pivot swing</span>
            </div>
          </>
        )}

        {activeTab === 'stockbee' && (
          <>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Active Momentum Pool</span>
              <span className="alpha-summary-val font-mono">{stockbeeCandidates.length} Candidates</span>
              <span className="alpha-summary-sub">Institutional Demand Shocks</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Power Closes</span>
              <span className="alpha-summary-val font-mono text-emerald">
                {stockbeeCandidates.filter(c => c.close_range_position_pct >= 70).length} Near Day High
              </span>
              <span className="alpha-summary-sub">Close in top 30% of day's range</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Volume Surge Threshold</span>
              <span className="alpha-summary-val font-mono text-cyan">Volume Surge ≥ 2.0x</span>
              <span className="alpha-summary-sub">High relative institutional turnover</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Execution Strategy</span>
              <span className="alpha-summary-val font-mono">EP Next-Day Continuation</span>
              <span className="alpha-summary-sub">Day low stop loss rule</span>
            </div>
          </>
        )}

        {activeTab === 'pairs' && (
          <>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Cointegration Verified</span>
              <span className="alpha-summary-val font-mono text-emerald">
                {pairs.filter(p => p.is_cointegrated).length} / {pairs.length} Pairs
              </span>
              <span className="alpha-summary-sub">Engle-Granger ADF Test (p &lt; 0.05)</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Active Mean Reversion</span>
              <span className="alpha-summary-val font-mono text-cyan">
                {pairs.filter(p => p.signal !== 'NEUTRAL').length} Actionable
              </span>
              <span className="alpha-summary-sub">Spread |Z| ≥ 2.0σ entry triggers</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Mean Reversion Half-Life</span>
              <span className="alpha-summary-val font-mono">
                {pairs.length > 0 ? (pairs.reduce((acc, p) => acc + p.half_life_days, 0) / pairs.length).toFixed(1) : 0} Days
              </span>
              <span className="alpha-summary-sub">Ornstein-Uhlenbeck Decay Speed</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Hedging Standard</span>
              <span className="alpha-summary-val font-mono text-amber">Whole F&amp;O Lots</span>
              <span className="alpha-summary-sub">Strict stop-out at |Z| ≥ 3.5σ</span>
            </div>
          </>
        )}

        {activeTab === 'exhaustion' && (
          <>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Exhaustion Signals</span>
              <span className="alpha-summary-val font-mono">{exhaustionCandidates.length} Active</span>
              <span className="alpha-summary-sub">Nifty 50 &amp; F&amp;O Liquid Underlyings</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Parabolic Climax Tops</span>
              <span className="alpha-summary-val font-mono text-rose">
                {exhaustionCandidates.filter(c => c.pattern_type === 'CLIMAX_TOP').length} Overheated
              </span>
              <span className="alpha-summary-sub">&gt;2.8x ATR Extension + Rejection Wick</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Washout Bottoms</span>
              <span className="alpha-summary-val font-mono text-emerald">
                {exhaustionCandidates.filter(c => c.pattern_type === 'WASHOUT_BOTTOM').length} Capitulations
              </span>
              <span className="alpha-summary-sub">20-day panic low + heavy absorption wick</span>
            </div>
            <div className="alpha-summary-card">
              <span className="alpha-summary-label">Risk/Reward Profile</span>
              <span className="alpha-summary-val font-mono text-cyan">≥ 1:2.5 Asymmetric</span>
              <span className="alpha-summary-sub">Tight structural invalidation stop</span>
            </div>
          </>
        )}
      </div>

      {/* ── Sub-Filter Bar ─────────────────────────────────────────── */}
      <div className="alpha-filter-bar">
        <div className="alpha-filter-left">
          <Filter size={13} className="text-muted" />
          <span className="alpha-filter-text">Filter:</span>
          {activeTab === 'vcp' && (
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
          )}

          {activeTab === 'stockbee' && (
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

          {activeTab === 'pairs' && (
            <div className="alpha-filter-pills">
              <button
                type="button"
                className={`alpha-filter-pill ${pairFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setPairFilter('ALL')}
              >
                All Pairs ({pairs.length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${pairFilter === 'SIGNALS_ONLY' ? 'active' : ''}`}
                onClick={() => setPairFilter('SIGNALS_ONLY')}
              >
                Active Divergence Signals ({pairs.filter(p => p.signal !== 'NEUTRAL').length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${pairFilter === 'COINTEGRATED' ? 'active' : ''}`}
                onClick={() => setPairFilter('COINTEGRATED')}
              >
                Cointegrated Only ({pairs.filter(p => p.is_cointegrated).length})
              </button>
            </div>
          )}

          {activeTab === 'exhaustion' && (
            <div className="alpha-filter-pills">
              <button
                type="button"
                className={`alpha-filter-pill ${exhaustionFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setExhaustionFilter('ALL')}
              >
                All Exhaustions ({exhaustionCandidates.length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${exhaustionFilter === 'CLIMAX_TOP' ? 'active' : ''}`}
                onClick={() => setExhaustionFilter('CLIMAX_TOP')}
              >
                Climax Tops ({exhaustionCandidates.filter(c => c.pattern_type === 'CLIMAX_TOP').length})
              </button>
              <button
                type="button"
                className={`alpha-filter-pill ${exhaustionFilter === 'WASHOUT_BOTTOM' ? 'active' : ''}`}
                onClick={() => setExhaustionFilter('WASHOUT_BOTTOM')}
              >
                Washout Bottoms ({exhaustionCandidates.filter(c => c.pattern_type === 'WASHOUT_BOTTOM').length})
              </button>
            </div>
          )}
        </div>

        <div className="alpha-filter-right">
          <button
            type="button"
            className={`alpha-held-toggle ${heldOnly ? 'active' : ''}`}
            onClick={() => setHeldOnly(prev => !prev)}
            title="Filter setups to stocks currently held in your portfolio"
            aria-pressed={heldOnly}
          >
            <Briefcase size={13} />
            <span>Held Stocks ({heldInActiveTab})</span>
          </button>
          <div className="alpha-search-wrap">
            <Search size={13} className="text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter ticker..."
              className="alpha-search-input"
              aria-label="Filter setups by ticker or sector"
            />
          </div>
        </div>
      </div>

      {/* ── Content Grid ───────────────────────────────────────────── */}
      {loading ? (
        <div className="alpha-loading-box">
          <RefreshCw size={24} className="spin text-cyan" />
          <p>Scanning Indian equity and F&amp;O universe against quantitative filters...</p>
        </div>
      ) : activeTab === 'vcp' ? (
        filteredVcp.length === 0 ? (
          <div className="alpha-empty-state">
            <Target size={32} className="text-muted" />
            <h3>No Active VCP Candidates</h3>
            <p>No symbols currently match the strict 7-point Stage 2 and multi-contraction criteria.</p>
          </div>
        ) : (
          <>
          <div className="alpha-cards-grid" ref={gridRef}>
            {(vcpShowAll ? filteredVcp : filteredVcp.slice(0, 30)).map((c) => {
              const held = heldMap.get(c.symbol.toUpperCase());
              return (
              <div key={c.symbol} className={`alpha-candidate-card ${held ? 'in-vault' : ''}`}>
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{c.symbol}</span>
                      <span className="alpha-sector-pill">{c.sector}</span>
                      {held && (
                        <span className="alpha-held-badge mono">
                          IN VAULT · {held.qty} sh ({held.pnlPct >= 0 ? '+' : ''}{held.pnlPct.toFixed(1)}%)
                        </span>
                      )}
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
                    <VcpContractionSparkline
                      contractions={c.contractions}
                      symbol={c.symbol}
                      validVcp={c.valid_vcp}
                    />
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
                    <span className="alpha-lvl-label">Target (2.5R)</span>
                    <span className="alpha-lvl-val text-emerald">
                      {(() => {
                        const tgt = c.target_price ?? (c.pivot_price + 2.5 * Math.min(c.pivot_price * 0.09, Math.max(0, c.pivot_price - c.stop_loss)));
                        return `${formatCurrency(tgt)}${formatTargetUpsideSuffix(tgt, c.current_price || c.pivot_price)}`;
                      })()}
                    </span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Stop Loss</span>
                    <span className="alpha-lvl-val text-rose">{formatCurrency(c.stop_loss)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Time Period</span>
                    <span className="alpha-lvl-val text-cyan">2–8 Weeks</span>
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
              );
            })}
          </div>
          {filteredVcp.length > 30 && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '14px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setVcpShowAll((prev) => !prev)}
                style={{ padding: '8px 18px', fontSize: '12px' }}
              >
                {vcpShowAll ? 'Show top 30 VCP setups' : `Load all ${filteredVcp.length} VCP setups (+${filteredVcp.length - 30} more)`}
              </button>
            </div>
          )}
          </>
        )
      ) : activeTab === 'stockbee' ? (
        filteredStockbee.length === 0 ? (
          <div className="alpha-empty-state">
            <Zap size={32} className="text-muted" />
            <h3>No Active Stockbee Momentum Setups</h3>
            <p>No symbols currently meet the strict gap-up, volume shock, or 4% burst threshold.</p>
          </div>
        ) : (
          <div className="alpha-cards-grid" ref={gridRef}>
            {filteredStockbee.map((c) => {
              const held = heldMap.get(c.symbol.toUpperCase());
              return (
              <div key={c.symbol} className={`alpha-candidate-card ${held ? 'in-vault' : ''}`}>
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{c.symbol}</span>
                      <span className="alpha-sector-pill">{c.sector}</span>
                      {held && (
                        <span className="alpha-held-badge mono">
                          IN VAULT · {held.qty} sh ({held.pnlPct >= 0 ? '+' : ''}{held.pnlPct.toFixed(1)}%)
                        </span>
                      )}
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
                    {c.setup_type === 'EPISODIC_PIVOT'
                      ? <><Zap size={11} style={{ marginRight: 4 }} />EPISODIC PIVOT</>
                      : <><TrendingUp size={11} style={{ marginRight: 4 }} />4% MOMENTUM BURST</>}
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
                    <span className="alpha-lvl-label">Target (2.0R)</span>
                    <span className="alpha-lvl-val text-emerald">
                      {(() => {
                        const tgt = c.pivot_price + 2.0 * Math.max(0, c.pivot_price - c.stop_loss);
                        return `${formatCurrency(tgt)}${formatTargetUpsideSuffix(tgt, c.current_price || c.pivot_price)}`;
                      })()}
                    </span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Day Low Stop</span>
                    <span className="alpha-lvl-val text-rose">{formatCurrency(c.stop_loss)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Time Period</span>
                    <span className="alpha-lvl-val text-cyan">5–15 Days</span>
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
              );
            })}
          </div>
        )
      ) : activeTab === 'pairs' ? (
        filteredPairs.length === 0 ? (
          <div className="alpha-empty-state">
            <Scale size={32} className="text-muted" />
            <h3>No Cointegrated Pairs Found</h3>
            <p>No pairs currently match the filter criteria. Try viewing all pairs or rescanning.</p>
          </div>
        ) : (
          <>
            {johansenBaskets.length > 0 && (
              <div className="alpha-johansen-strip">
                <div className="alpha-johansen-head">
                  <span>JOHANSEN 3-LEG COINTEGRATION BASKETS</span>
                  <span className="font-mono text-cyan">{johansenBaskets.filter((b) => b.is_cointegrated).length} Cointegrated</span>
                </div>
                <div className="alpha-johansen-grid">
                  {johansenBaskets.map((jb: any, idx: number) => (
                    <div key={idx} className="alpha-johansen-card font-mono">
                      <div className="alpha-johansen-top">
                        <span>{Array.isArray(jb.symbols) ? jb.symbols.map((s: string) => s.replace('.NS', '')).join(' · ') : 'Basket'}</span>
                        <span className={jb.is_cointegrated ? 'text-emerald' : 'text-muted'}>
                          Trace {jb.trace_stat} / {jb.critical_value_5pct}
                        </span>
                      </div>
                      <div className="alpha-johansen-sub">
                        <span>Z: <strong className={Math.abs(jb.current_zscore) >= 2 ? 'text-emerald' : 'text-cyan'}>{jb.current_zscore >= 0 ? `+${jb.current_zscore}` : jb.current_zscore}σ</strong></span>
                        <span>τ: {jb.half_life_days}d</span>
                        <span>{jb.signal}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="alpha-cards-grid" ref={gridRef}>
            {filteredPairs.map((p) => (
              <div key={p.pair_id} className="alpha-candidate-card">
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{p.symbol_a} / {p.symbol_b}</span>
                      <span className="alpha-sector-pill">{p.sector}</span>
                    </div>
                    <div className="alpha-price-row">
                      <span className="alpha-price font-mono" style={{ fontSize: '13px' }}>
                        {p.stock_a.replace('.NS', '')} vs {p.stock_b.replace('.NS', '')}
                      </span>
                    </div>
                  </div>

                  <div className="alpha-score-col">
                    <span className="alpha-score-label">SPREAD Z-SCORE</span>
                    <span 
                      className={`alpha-score-val font-mono ${
                        Math.abs(p.current_zscore) >= 3.5 
                          ? 'text-rose' 
                          : Math.abs(p.current_zscore) >= 2.0 
                            ? 'text-emerald' 
                            : 'text-cyan'
                      }`}
                    >
                      {p.current_zscore >= 0 ? `+${p.current_zscore.toFixed(2)}` : p.current_zscore.toFixed(2)}σ
                    </span>
                  </div>
                </div>

                {/* Status & Signal Tag */}
                <div className="alpha-tag-row">
                  <span className={`alpha-signal-pill signal-${p.signal.toLowerCase()}`}>
                    {p.signal === 'LONG_SPREAD' && <><TrendingUp size={11} style={{ marginRight: 4 }} />LONG SPREAD</>}
                    {p.signal === 'SHORT_SPREAD' && <><Zap size={11} style={{ marginRight: 4 }} />SHORT SPREAD</>}
                    {p.signal === 'EXIT_REVERSION' && <><Target size={11} style={{ marginRight: 4 }} />TAKE PROFIT</>}
                    {p.signal === 'STOP_LOSS' && <><AlertTriangle size={11} style={{ marginRight: 4 }} />STOP LOSS EXCEEDED</>}
                    {p.signal === 'NEUTRAL' && <><Clock size={11} style={{ marginRight: 4 }} />NEUTRAL</>}
                  </span>
                  <span className={`alpha-subtag-pill ${p.is_cointegrated ? 'text-emerald' : 'text-muted'}`}>
                    {p.is_cointegrated ? `✓ Cointegrated (p=${p.eg_pvalue.toFixed(3)})` : `ADF p=${p.eg_pvalue.toFixed(3)}`}
                  </span>
                </div>

                {/* Key Stat-Arb Parameters Grid */}
                <div className="alpha-levels-grid font-mono">
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Kalman β (OLS {p.hedge_ratio_beta.toFixed(2)})</span>
                    <span className="alpha-lvl-val text-cyan">
                      {(p.kalman_beta ?? p.hedge_ratio_beta).toFixed(3)}
                      {p.beta_drift_pct !== undefined && (
                        <small style={{ marginLeft: '4px', opacity: 0.8 }}>({p.beta_drift_pct > 0 ? '+' : ''}{p.beta_drift_pct.toFixed(1)}%)</small>
                      )}
                    </span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Kalman Z / R²</span>
                    <span className="alpha-lvl-val text-emerald">
                      {p.kalman_zscore !== undefined ? `${p.kalman_zscore >= 0 ? '+' : ''}${p.kalman_zscore.toFixed(2)}σ · ` : ''}{p.correlation_pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Target / Stop</span>
                    <span className="alpha-lvl-val text-emerald">Z=0.0 / |Z|≥3.5</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Time Period (τ)</span>
                    <span className="alpha-lvl-val text-amber">{p.half_life_days.toFixed(1)} Days</span>
                  </div>
                </div>

                {/* Spread Z-Score Band (±2σ) */}
                <PairZScoreBandChart pair={p as PairWithHistory} />

                {/* Pair Action & Whole F&O Contract Sizing */}
                <div className="alpha-pair-banner">
                  <div className="alpha-pair-action">{p.recommended_action}</div>
                  <div className="alpha-pair-sizing">
                    Optimal F&amp;O Lot Sizing: {p.optimal_contracts_a}x {p.stock_a.replace('.NS', '')} ({p.lot_a * p.optimal_contracts_a} Qty) vs {p.optimal_contracts_b}x {p.stock_b.replace('.NS', '')} ({p.lot_b * p.optimal_contracts_b} Qty)
                  </div>
                </div>

                <div className="alpha-card-footer">
                  <div className="alpha-dual-trade-btns">
                    <button
                      type="button"
                      className="alpha-trade-btn pair-basket-launch-btn"
                      onClick={() => setSelectedPairForBasket(p)}
                    >
                      <Zap size={13} className="text-cyan" />
                      <span>Execute Pair Basket</span>
                    </button>
                    <button
                      type="button"
                      className="alpha-trade-sub-btn"
                      onClick={() => handleTradeClick(p.stock_a)}
                      title={`Trade Leg A: ${p.stock_a.replace('.NS', '')}`}
                    >
                      <span>{p.stock_a.replace('.NS', '')}</span>
                      <ArrowUpRight size={11} />
                    </button>
                    <button
                      type="button"
                      className="alpha-trade-sub-btn"
                      onClick={() => handleTradeClick(p.stock_b)}
                      title={`Trade Leg B: ${p.stock_b.replace('.NS', '')}`}
                    >
                      <span>{p.stock_b.replace('.NS', '')}</span>
                      <ArrowUpRight size={11} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          </>
        )
      ) : (
        /* ── activeTab === 'exhaustion' ────────────────────────── */
        filteredExhaustion.length === 0 ? (
          <div className="alpha-empty-state">
            <AlertTriangle size={32} className="text-muted" />
            <h3>No Active Exhaustion Reversals</h3>
            <p>No symbols currently demonstrate extreme parabolic extensions or washout capitulations.</p>
          </div>
        ) : (
          <div className="alpha-cards-grid" ref={gridRef}>
            {filteredExhaustion.map((c) => {
              const held = heldMap.get(c.symbol.toUpperCase());
              return (
              <div key={c.symbol} className={`alpha-candidate-card ${held ? 'in-vault' : ''}`}>
                <div className="alpha-card-header">
                  <div>
                    <div className="alpha-symbol-row">
                      <span className="alpha-symbol-name font-mono">{c.symbol}</span>
                      {c.fno_eligible && <span className="alpha-sector-pill">F&amp;O</span>}
                      {held && (
                        <span className="alpha-held-badge mono">
                          IN VAULT · {held.qty} sh ({held.pnlPct >= 0 ? '+' : ''}{held.pnlPct.toFixed(1)}%)
                        </span>
                      )}
                    </div>
                    <div className="alpha-price-row">
                      <span className="alpha-price font-mono">{formatCurrency(c.current_price)}</span>
                      <span className={`alpha-change font-mono ${c.change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {c.change_pct >= 0 ? `+${c.change_pct}%` : `${c.change_pct}%`}
                      </span>
                    </div>
                  </div>

                  <div className="alpha-score-col">
                    <span className="alpha-score-label">EXHAUSTION</span>
                    <span className="alpha-score-val font-mono">{c.exhaustion_score}</span>
                  </div>
                </div>

                {/* Pattern Tag */}
                <div className="alpha-tag-row">
                  <span 
                    className={`alpha-state-pill ${
                      c.pattern_type === 'CLIMAX_TOP' 
                        ? 'state-breaking_out' 
                        : 'state-pre_breakout'
                    }`}
                    style={
                      c.pattern_type === 'CLIMAX_TOP' 
                        ? { background: 'rgba(244, 63, 94, 0.15)', borderColor: 'rgba(244, 63, 94, 0.4)', color: '#f43f5e' }
                        : { background: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.4)', color: '#10b981' }
                    }
                  >
                    {c.pattern_type === 'CLIMAX_TOP' && <><Zap size={11} style={{ marginRight: 4 }} />PARABOLIC CLIMAX TOP</>}
                    {c.pattern_type === 'WASHOUT_BOTTOM' && <><Shield size={11} style={{ marginRight: 4 }} />WASHOUT CAPITULATION BOTTOM</>}
                    {c.pattern_type === 'EARNINGS_REACTION_FAILURE' && <><TrendingDown size={11} style={{ marginRight: 4 }} />NEWS REACTION FAILURE</>}
                  </span>
                  <span className="alpha-subtag-pill text-cyan">
                    {c.volume_surge_multiple}x Vol
                  </span>
                  <span className="alpha-subtag-pill text-amber">
                    {c.atr_extension_multiple}x ATR
                  </span>
                  <span className="alpha-subtag-pill text-emerald">
                    {c.wick_percentage}% Wick
                  </span>
                </div>

                {/* Key Levels: Trigger, Stop, Target 1, Target 2 */}
                <div className="alpha-levels-grid-4 font-mono">
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Trigger</span>
                    <span className="alpha-lvl-val text-cyan">{formatCurrency(c.trigger_price)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Stop Loss</span>
                    <span className="alpha-lvl-val text-rose">{formatCurrency(c.stop_loss_price)}</span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Target 1</span>
                    <span className="alpha-lvl-val text-emerald">
                      {formatCurrency(c.target_1)}
                      {formatTargetUpsideSuffix(c.target_1, c.current_price || c.trigger_price, null, c.pattern_type)}
                    </span>
                  </div>
                  <div className="alpha-level-cell">
                    <span className="alpha-lvl-label">Time Period</span>
                    <span className="alpha-lvl-val text-amber">3–10 Days (1:{c.risk_reward_ratio.toFixed(1)})</span>
                  </div>
                </div>

                {/* Directive & Notes */}
                <div className="alpha-directive-box">
                  <strong>Directive:</strong> {c.action_directive}
                </div>

                {c.notes && c.notes.length > 0 && (
                  <div className="alpha-notes-box">
                    <span className="alpha-notes-text">{c.notes.join(' • ')}</span>
                  </div>
                )}

                {quickStatsMap[c.symbol] && (
                  <div className="alpha-notes-box" style={{ borderColor: 'rgba(0, 245, 212, 0.28)', background: 'rgba(0, 245, 212, 0.06)' }}>
                    <span className="alpha-notes-text mono" style={{ color: 'var(--accent-cyan)' }}>
                      1Y Best Fit: {String(quickStatsMap[c.symbol].strategy || '').toUpperCase()} · Return {quickStatsMap[c.symbol].total_return_pct}% · SR {quickStatsMap[c.symbol].sharpe_ratio} · WR {quickStatsMap[c.symbol].win_rate}% · Half-Kelly {quickStatsMap[c.symbol].half_kelly_pct}%
                    </span>
                  </div>
                )}

                <div className="alpha-card-footer" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '11.5px', padding: '7px 10px' }}
                    onClick={() => handleLoadQuickStats(c.symbol)}
                    disabled={quickStatsLoading === c.symbol}
                  >
                    {quickStatsLoading === c.symbol ? 'Scanning...' : '1Y Quant Fit'}
                  </button>
                  <button
                    type="button"
                    className="alpha-trade-btn"
                    onClick={() => handleExhaustionTradeClick(c)}
                  >
                    <span>Trade {c.pattern_type.replace(/_/g, ' ')}</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )
      )}

      {/* Statistical Arbitrage Pair Basket Execution Modal */}
      <PairBasketModal
        pair={selectedPairForBasket}
        isOpen={!!selectedPairForBasket}
        onClose={() => setSelectedPairForBasket(null)}
      />
    </div>
  );
}
