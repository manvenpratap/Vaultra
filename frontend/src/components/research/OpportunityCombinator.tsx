import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  Layers,
  Zap,
  Compass,
  GitMerge,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  fetchVCPScreener,
  fetchStockbeeScreener,
  fetchExhaustionReversals,
  fetchPairTradingSignals,
  fetchMarketLabSwingRadar,
  fetchMarkovRegime,
} from '../../utils/api';
import { InstrumentLogo } from '../common/InstrumentLogo';
import { ProgressiveReveal } from '../common/ProgressiveReveal';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { useRegisterSectionGuide } from '../../context/guideStore';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { formatCurrency } from '../../utils/formatters';
import './OpportunityCombinator.css';

interface UnifiedOpportunity {
  symbol: string;
  sector: string;
  price: number;
  changePct: number;
  pivotPrice: number | null;
  stopLoss: number | null;
  riskPct: number | null;
  compositeScore: number;
  easeScore: number;
  methods: string[];
  methodKeys: Array<'vcp' | 'stockbee' | 'swing' | 'exhaustion' | 'pairs'>;
  primarySetup: string;
  direction: 'LONG' | 'SHORT' | 'PAIR';
}

type FilterMode = 'ALL' | 'CONFLUENCE' | 'EASY' | 'BREAKOUT' | 'MOMENTUM' | 'MEAN_REVERSION';

export function OpportunityCombinator() {
  useRegisterSectionGuide('labOpportunities');
  const navigate = useNavigate();
  const { openQuickTrade } = useQuickTrade();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [hoveredSym, setHoveredSym] = useState<string | null>(null);
  const [pinnedSym, setPinnedSym] = useState<string | null>(null);

  const [vcpList, setVcpList] = useState<any[]>([]);
  const [stockbeeList, setStockbeeList] = useState<any[]>([]);
  const [swingList, setSwingList] = useState<any[]>([]);
  const [exhaustionList, setExhaustionList] = useState<any[]>([]);
  const [pairsList, setPairsList] = useState<any[]>([]);
  const [regimeData, setRegimeData] = useState<any>(null);

  const loadAll = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const [vcpRes, sbRes, swRes, exRes, prRes, regRes] = await Promise.allSettled([
        fetchVCPScreener(force),
        fetchStockbeeScreener(force),
        fetchMarketLabSwingRadar(),
        fetchExhaustionReversals(force),
        fetchPairTradingSignals(force),
        fetchMarkovRegime(5, false),
      ]);

      if (vcpRes.status === 'fulfilled') setVcpList(vcpRes.value?.candidates || []);
      if (sbRes.status === 'fulfilled') setStockbeeList(sbRes.value?.candidates || []);
      if (swRes.status === 'fulfilled') {
        const raw = swRes.value;
        setSwingList(Array.isArray(raw?.setups) ? raw.setups : (raw?.candidates || []));
      }
      if (exRes.status === 'fulfilled') setExhaustionList(exRes.value?.candidates || []);
      if (prRes.status === 'fulfilled') setPairsList(prRes.value?.pairs || []);
      if (regRes.status === 'fulfilled') setRegimeData(regRes.value);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll(false);
  }, []);

  const unified = useMemo<UnifiedOpportunity[]>(() => {
    const map = new Map<string, UnifiedOpportunity>();

    const upsert = (
      rawSym: string,
      methodLabel: string,
      methodKey: UnifiedOpportunity['methodKeys'][number],
      score: number,
      price: number,
      changePct: number,
      sector: string,
      setup: string,
      pivot: number | null,
      stop: number | null,
      riskPct: number | null,
      direction: 'LONG' | 'SHORT' | 'PAIR' = 'LONG'
    ) => {
      const sym = String(rawSym || '').trim().toUpperCase().replace(/\.NS$|\.BO$/i, '');
      if (!sym) return;
      const existing = map.get(sym);
      const boundedScore = Math.max(10, Math.min(100, Number(score) || 50));
      // Ease Score rewards tight stop-loss risk% and simplicity
      const riskEase = riskPct !== null && riskPct > 0
        ? Math.max(20, Math.min(96, 100 - riskPct * 6.5))
        : 62;

      if (!existing) {
        map.set(sym, {
          symbol: sym,
          sector: sector || 'NSE Equity',
          price: Number(price) || 0,
          changePct: Number(changePct) || 0,
          pivotPrice: pivot,
          stopLoss: stop,
          riskPct,
          compositeScore: boundedScore,
          easeScore: riskEase,
          methods: [methodLabel],
          methodKeys: [methodKey],
          primarySetup: setup,
          direction,
        });
      } else {
        if (!existing.methodKeys.includes(methodKey)) {
          existing.methods.push(methodLabel);
          existing.methodKeys.push(methodKey);
        }
        existing.compositeScore = Math.min(100, Math.max(existing.compositeScore, boundedScore) + (existing.methods.length - 1) * 7);
        existing.easeScore = Math.min(100, Math.max(existing.easeScore, riskEase) + (existing.methods.length - 1) * 8);
        if (!existing.price && price) existing.price = Number(price);
        if (existing.pivotPrice === null && pivot !== null) existing.pivotPrice = pivot;
        if (existing.stopLoss === null && stop !== null) existing.stopLoss = stop;
        if (existing.riskPct === null && riskPct !== null) existing.riskPct = riskPct;
      }
    };

    vcpList.forEach(v => upsert(
      v.symbol,
      'VCP Breakout',
      'vcp',
      v.score || (v.valid_vcp ? 82 : 64),
      v.current_price,
      v.change_pct,
      v.sector,
      v.execution_state?.replace(/_/g, ' ') || 'VCP Contraction',
      v.pivot_price ?? null,
      v.stop_loss ?? null,
      v.risk_pct ?? null,
      'LONG'
    ));

    stockbeeList.forEach(s => upsert(
      s.symbol,
      'Stockbee Momentum',
      'stockbee',
      s.score || 75,
      s.current_price,
      s.change_pct,
      s.sector,
      s.setup_type?.replace(/_/g, ' ') || 'Momentum Burst',
      s.pivot_price ?? null,
      s.stop_loss ?? null,
      s.risk_pct ?? null,
      'LONG'
    ));

    swingList.forEach((sw: any) => upsert(
      sw.symbol,
      'Market-Lab Swing',
      'swing',
      sw.score || 78,
      sw.ltp || sw.current_price || 0,
      sw.change_pct || 0,
      sw.sector || 'NSE',
      sw.pattern || sw.stage || 'Swing Setup',
      sw.pivot ?? sw.pivot_price ?? null,
      sw.stop ?? sw.stop_loss ?? null,
      sw.risk_pct ?? null,
      'LONG'
    ));

    exhaustionList.forEach(ex => upsert(
      ex.symbol,
      'Exhaustion Reversal',
      'exhaustion',
      ex.exhaustion_score || 70,
      ex.current_price,
      ex.change_pct,
      'Mean Reversion',
      ex.pattern_label || ex.pattern_type,
      ex.trigger_price ?? null,
      ex.stop_loss_price ?? null,
      ex.risk_reward_ratio ? Math.round((100 / Math.max(1, ex.risk_reward_ratio)) * 10) / 10 : null,
      ex.pattern_type === 'CLIMAX_TOP' ? 'SHORT' : 'LONG'
    ));

    pairsList.filter(p => p.is_cointegrated).slice(0, 12).forEach(pr => {
      const z = Math.abs(Number(pr.kalman_zscore ?? pr.zscore ?? 0));
      const score = Math.min(96, Math.round(58 + z * 14));
      upsert(
        `${pr.stock_a || pr.symbol_a}/${pr.stock_b || pr.symbol_b}`,
        'Pairs Arb',
        'pairs',
        score,
        pr.price_a || 0,
        0,
        pr.sector || 'Market-Neutral',
        `Cointegrated Z=${(pr.kalman_zscore ?? 0).toFixed(2)}`,
        null,
        null,
        null,
        'PAIR'
      );
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.methods.length !== a.methods.length) return b.methods.length - a.methods.length;
      return b.compositeScore - a.compositeScore;
    });
  }, [vcpList, stockbeeList, swingList, exhaustionList, pairsList]);

  const filtered = useMemo(() => {
    switch (filterMode) {
      case 'CONFLUENCE':
        return unified.filter(u => u.methods.length >= 2);
      case 'EASY':
        return unified.filter(u => u.easeScore >= 70);
      case 'BREAKOUT':
        return unified.filter(u => u.methodKeys.includes('vcp') || u.methodKeys.includes('swing'));
      case 'MOMENTUM':
        return unified.filter(u => u.methodKeys.includes('stockbee'));
      case 'MEAN_REVERSION':
        return unified.filter(u => u.methodKeys.includes('exhaustion') || u.methodKeys.includes('pairs'));
      default:
        return unified;
    }
  }, [unified, filterMode]);

  const activeFocusSym = hoveredSym ?? pinnedSym;
  const focusItem = filtered.find(i => i.symbol === activeFocusSym) || null;
  const confluenceCount = unified.filter(u => u.methods.length >= 2).length;
  const easyCount = unified.filter(u => u.easeScore >= 70).length;
  const plotCandidates = filtered.slice(0, 24);

  const methodColor = (item: UnifiedOpportunity) => {
    if (item.methods.length >= 2) return 'var(--accent-cyan, #06b6d4)';
    if (item.methodKeys.includes('vcp') || item.methodKeys.includes('swing')) return 'var(--profit-green, #10b981)';
    if (item.methodKeys.includes('stockbee')) return 'var(--accent-amber, #f59e0b)';
    return 'var(--color-accent, #818cf8)';
  };

  return (
    <main className="opp-page-shell" data-testid="opportunity-combinator-page">
      {/* ── Clean Visual Header ── */}
      <header className="opp-header-card">
        <div className="opp-header-main">
          <div className="opp-eyebrow mono">
            <Sparkles size={13} />
            <span>PURPOSE 2 // HIGH &amp; EASY RETURN DISCOVERY ENGINE</span>
            {regimeData?.current_state && (
              <span className="opp-regime-pill">
                Regime: {String(regimeData.current_state).replace(/_/g, ' ')}
              </span>
            )}
          </div>
          <h1 className="opp-title">Multi-Method Opportunity Finder</h1>
          <p className="opp-subtitle">
            Synthesizes VCP Breakouts, Stockbee Momentum, Market-Lab Swing setups, Exhaustion Reversals, and Statistical Pairs into visual confluence rankings.
          </p>
        </div>
        <div className="opp-header-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => loadAll(true)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Scanning…' : 'Rescan All'}</span>
          </button>
          <SectionHelpButton guideKey="labOpportunities" label="Guide" />
        </div>
      </header>

      {/* ── Filter Bar ── */}
      <div className="opp-filter-strip" role="tablist" aria-label="Opportunity filter modes">
        {([
          { id: 'ALL', label: `All Signals (${unified.length})` },
          { id: 'CONFLUENCE', label: `Multi-Method 2+ (${confluenceCount})` },
          { id: 'EASY', label: `High Ease / Tight Risk (${easyCount})` },
          { id: 'BREAKOUT', label: 'Breakout & Swing' },
          { id: 'MOMENTUM', label: 'Momentum Bursts' },
          { id: 'MEAN_REVERSION', label: 'Reversals & Pairs' },
        ] as Array<{ id: FilterMode; label: string }>).map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`opp-filter-pill ${filterMode === tab.id ? 'active' : ''}`}
            onClick={() => setFilterMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Visual Diagram Stage: Confluence Quadrant + Method Flow ── */}
      <section className="opp-visual-grid">
        {/* Left: Interactive D3/SVG Confluence Quadrant */}
        <div className="opp-vis-card">
          <div className="opp-vis-head">
            <div>
              <h2 className="opp-vis-title">Ease vs Upside Conviction Quadrant</h2>
              <span className="mono opp-vis-sub">
                {focusItem
                  ? `${focusItem.symbol} · Score ${focusItem.compositeScore} · Ease ${Math.round(focusItem.easeScore)} · ${focusItem.methods.join(' + ')}`
                  : 'Top-right quadrant highlights high-conviction, tight-risk setups'}
              </span>
            </div>
          </div>

          {loading && unified.length === 0 ? (
            <div className="opp-vis-loading mono">Scanning live NSE methods…</div>
          ) : (
            <svg
              className="opp-quad-svg"
              viewBox="0 0 640 310"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Multi-method opportunity ease versus conviction quadrant"
              data-testid="opp-quadrant-svg"
            >
              {/* Prime Zone highlight */}
              <rect x="330" y="20" width="286" height="128" rx="8" fill="rgba(16, 185, 129, 0.07)" stroke="rgba(16, 185, 129, 0.25)" strokeDasharray="4 4" />
              <text x="606" y="38" textAnchor="end" fontSize="10" fontWeight="800" fill="var(--profit-green)" className="mono">
                PRIME EASY + HIGH RETURN ↗
              </text>

              {/* Axes */}
              <line x1="48" y1="148" x2="616" y2="148" stroke="var(--border-color, rgba(148,163,184,0.28))" strokeDasharray="3 3" />
              <line x1="330" y1="20" x2="330" y2="274" stroke="var(--border-color, rgba(148,163,184,0.28))" strokeDasharray="3 3" />
              <rect x="48" y="20" width="568" height="254" rx="6" fill="none" stroke="var(--border-subtle, rgba(148,163,184,0.18))" />

              {(() => {
                const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
                return plotCandidates.map((item, idx) => {
                  const x = 48 + (Math.max(10, Math.min(98, item.easeScore)) / 100) * 568;
                  const y = 274 - (Math.max(10, Math.min(98, item.compositeScore)) / 100) * 254;
                  const r = item.methods.length >= 2 ? 9.5 : 6.2;
                  const col = methodColor(item);
                  const isSel = activeFocusSym === item.symbol;
                  const isDim = Boolean(activeFocusSym && !isSel);
                  const anchor = x > 510 ? 'end' : 'start';
                  const dx = anchor === 'end' ? -12 : 12;
                  const lw = item.symbol.length * 6.2 + 6;
                  const lx1 = anchor === 'end' ? x + dx - lw : x + dx;
                  const lx2 = anchor === 'end' ? x + dx : x + dx + lw;
                  const ly1 = y - 8;
                  const ly2 = y + 6;
                  const collides = placed.some(b => !(lx2 < b.x1 - 3 || lx1 > b.x2 + 3 || ly2 < b.y1 - 2 || ly1 > b.y2 + 2));
                  const showLabel = isSel || (!collides && (idx < 10 || item.methods.length >= 2));
                  if (showLabel) placed.push({ x1: lx1, y1: ly1, x2: lx2, y2: ly2 });

                  return (
                    <g
                      key={item.symbol}
                      opacity={isDim ? 0.24 : 1}
                      style={{ cursor: 'pointer', transition: 'opacity 0.16s ease' }}
                      onMouseEnter={() => setHoveredSym(item.symbol)}
                      onMouseLeave={() => setHoveredSym(null)}
                      onClick={() => setPinnedSym(prev => (prev === item.symbol ? null : item.symbol))}
                    >
                      {item.methods.length >= 2 && (
                        <circle cx={x} cy={y} r={r + 5} fill="none" stroke={col} strokeWidth={1.3} strokeOpacity={0.55} />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={isSel ? r + 2 : r}
                        fill={col}
                        stroke="var(--bg-card, #0f172a)"
                        strokeWidth={1.6}
                      />
                      {showLabel && (
                        <text
                          x={x + dx}
                          y={y + 3.5}
                          textAnchor={anchor}
                          fontSize={isSel ? '11' : '9.5'}
                          fontWeight={isSel ? '800' : '700'}
                          fill={isSel ? 'var(--text-primary)' : col}
                          className="mono opp-svg-halo"
                        >
                          {item.symbol}
                        </text>
                      )}
                    </g>
                  );
                });
              })()}

              <text x="332" y="298" textAnchor="middle" fontSize="10.5" fill="var(--text-muted)" className="mono">
                Setup Simplicity &amp; Tight-Risk Ease Score →
              </text>
              <text x="16" y="148" textAnchor="middle" fontSize="10.5" fill="var(--text-muted)" className="mono" transform="rotate(-90 16 148)">
                Composite Upside Score →
              </text>
            </svg>
          )}
        </div>

        {/* Right: Animated Method Confluence Pipeline Diagram */}
        <div className="opp-vis-card">
          <div className="opp-vis-head">
            <div>
              <h2 className="opp-vis-title">Method Coverage &amp; Confluence Flow</h2>
              <span className="mono opp-vis-sub">Live active pipelines feeding unified ranking</span>
            </div>
          </div>
          <svg
            className="opp-flow-svg"
            viewBox="0 0 440 310"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Multi-method scanner convergence diagram"
            data-testid="opp-flow-svg"
          >
            {[
              { y: 38, label: 'VCP Breakout', count: vcpList.length, color: 'var(--profit-green, #10b981)', path: '/lab/vcp' },
              { y: 94, label: 'Stockbee Burst', count: stockbeeList.length, color: 'var(--accent-amber, #f59e0b)', path: '/lab/stockbee' },
              { y: 150, label: 'Market-Lab Swing', count: swingList.length, color: 'var(--accent-cyan, #06b6d4)', path: '/lab/backtest' },
              { y: 206, label: 'Exhaustion Rev.', count: exhaustionList.length, color: 'var(--color-accent, #818cf8)', path: '/lab/exhaustion' },
              { y: 262, label: 'Pairs Cointeg.', count: pairsList.filter(p => p.is_cointegrated).length, color: '#ec4899', path: '/lab/pairs' },
            ].map(node => (
              <g key={node.label} style={{ cursor: 'pointer' }} onClick={() => navigate(node.path)}>
                <path
                  d={`M 164 ${node.y} C 230 ${node.y}, 235 150, 290 150`}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={node.count > 0 ? 2.2 : 1}
                  strokeOpacity={node.count > 0 ? 0.65 : 0.22}
                  strokeDasharray={node.count > 0 ? undefined : '4 4'}
                />
                <rect
                  x="14"
                  y={node.y - 18}
                  width="150"
                  height="36"
                  rx="8"
                  fill="color-mix(in srgb, var(--bg-surface, #131b2e) 90%, transparent)"
                  stroke={node.color}
                  strokeOpacity={0.55}
                />
                <text x="26" y={node.y + 4} fontSize="11" fontWeight="700" fill="var(--text-primary)">
                  {node.label}
                </text>
                <text x="152" y={node.y + 4} textAnchor="end" fontSize="11" fontWeight="800" fill={node.color} className="mono">
                  {node.count}
                </text>
              </g>
            ))}

            {/* Convergence Output Hub */}
            <rect
              x="290"
              y="98"
              width="136"
              height="104"
              rx="14"
              fill="color-mix(in srgb, var(--accent-cyan, #06b6d4) 14%, var(--bg-card))"
              stroke="var(--accent-cyan, #06b6d4)"
              strokeWidth="1.6"
            />
            <text x="358" y="130" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--accent-cyan)" className="mono">
              CONFLUENCE HUB
            </text>
            <text x="358" y="160" textAnchor="middle" fontSize="24" fontWeight="800" fill="var(--text-primary)" className="mono">
              {confluenceCount}
            </text>
            <text x="358" y="182" textAnchor="middle" fontSize="10.5" fill="var(--text-muted)">
              2+ Method Overlaps
            </text>
          </svg>
        </div>
      </section>

      {/* ── Simple Top-6 High-Conviction Visual Strip ── */}
      <section className="opp-top-strip">
        <div className="opp-strip-header">
          <h2 className="opp-vis-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <TrendingUp size={16} color="var(--profit-green)" />
            <span>Top Visual Picks ({Math.min(6, filtered.length)})</span>
          </h2>
          <span className="mono opp-vis-sub">Click Stage to open Quick Trade or Inspect to backtest</span>
        </div>

        <div className="opp-picks-grid">
          {filtered.slice(0, 6).map(item => (
            <div key={item.symbol} className={`opp-pick-card ${item.methods.length >= 2 ? 'is-confluence' : ''}`}>
              <div className="opp-pick-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                  {item.direction !== 'PAIR' && <InstrumentLogo symbol={item.symbol} type="equity" size={28} />}
                  <div style={{ minWidth: 0 }}>
                    <div className="opp-pick-sym mono">{item.symbol}</div>
                    <div className="opp-pick-sector">{item.sector}</div>
                  </div>
                </div>
                <span className="opp-score-badge mono">{Math.round(item.compositeScore)}</span>
              </div>

              <div className="opp-method-tags">
                {item.methods.map(m => (
                  <span key={m} className="opp-method-tag">{m}</span>
                ))}
              </div>

              <div className="opp-pick-stats mono">
                <div>
                  <span className="opp-stat-lbl">PRICE</span>
                  <strong>{item.price > 0 ? formatCurrency(item.price) : 'Spread'}</strong>
                </div>
                <div>
                  <span className="opp-stat-lbl">EASE</span>
                  <strong style={{ color: 'var(--accent-cyan)' }}>{Math.round(item.easeScore)}/100</strong>
                </div>
                <div>
                  <span className="opp-stat-lbl">RISK</span>
                  <strong>{item.riskPct !== null ? `${item.riskPct.toFixed(1)}%` : 'Bounded'}</strong>
                </div>
              </div>

              <div className="opp-pick-actions">
                {item.direction !== 'PAIR' && (
                  <button
                    type="button"
                    className="opp-btn-primary"
                    onClick={() => openQuickTrade({
                      symbol: item.symbol,
                      initialTxType: item.direction === 'SHORT' ? 'SELL' : 'BUY',
                      initialPrice: item.price || 0,
                    })}
                  >
                    <Zap size={12} /> Stage Trade
                  </button>
                )}
                <button
                  type="button"
                  className="opp-btn-secondary"
                  onClick={() => navigate(`/lab/backtest?symbol=${encodeURIComponent(item.symbol.split('/')[0])}`)}
                >
                  <Compass size={12} /> Backtest <ArrowUpRight size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── 2nd-Step Demand: Progressive Reveal for Complete Matrix Table ── */}
      <ProgressiveReveal
        title="Complete Multi-Method Candidate Matrix"
        subtitle="Full pivot levels, stop-losses, percentage risk, and method overlaps across every scanned setup"
        badge={`${filtered.length} Setups`}
        icon={<Layers size={16} />}
        buttonTestId="reveal-opportunity-matrix-btn"
        revealLabel="Reveal Full Matrix"
        hideLabel="Hide Matrix"
      >
        <div className="opp-table-wrap">
          <table className="opp-table">
            <thead>
              <tr>
                <th>Symbol / Pair</th>
                <th>Methods Firing</th>
                <th>Primary Setup</th>
                <th className="right-align">Price</th>
                <th className="right-align">Pivot / Trigger</th>
                <th className="right-align">Stop Loss</th>
                <th className="right-align">Ease</th>
                <th className="right-align">Score</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.symbol}>
                  <td>
                    <strong className="mono">{item.symbol}</strong>
                    <div className="opp-table-sub">{item.sector}</div>
                  </td>
                  <td>
                    <div className="opp-method-tags">
                      {item.methods.map(m => (
                        <span key={m} className="opp-method-tag">{m}</span>
                      ))}
                    </div>
                  </td>
                  <td>{item.primarySetup}</td>
                  <td className="right-align mono">{item.price > 0 ? formatCurrency(item.price) : '—'}</td>
                  <td className="right-align mono">{item.pivotPrice !== null ? formatCurrency(item.pivotPrice) : '—'}</td>
                  <td className="right-align mono">{item.stopLoss !== null ? formatCurrency(item.stopLoss) : '—'}</td>
                  <td className="right-align mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                    {Math.round(item.easeScore)}
                  </td>
                  <td className="right-align mono" style={{ fontWeight: 800 }}>
                    {Math.round(item.compositeScore)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ProgressiveReveal>

      {/* Subtle footer links to specialized scanners */}
      <div className="opp-footer-links">
        <button type="button" className="opp-link-chip" onClick={() => navigate('/lab/multibagger')}>
          <ShieldCheck size={13} /> 80-Pt Multibagger Finder <ArrowUpRight size={12} />
        </button>
        <button type="button" className="opp-link-chip" onClick={() => navigate('/lab/smc')}>
          <Compass size={13} /> Smart Money Zones <ArrowUpRight size={12} />
        </button>
        <button type="button" className="opp-link-chip" onClick={() => navigate('/lab/pairs')}>
          <GitMerge size={13} /> Statistical Pairs Console <ArrowUpRight size={12} />
        </button>
        <button type="button" className="opp-link-chip" onClick={() => navigate('/lab/algos')}>
          <Zap size={13} /> 12 Automated Algos <ArrowUpRight size={12} />
        </button>
      </div>
    </main>
  );
}
