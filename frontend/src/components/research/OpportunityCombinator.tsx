import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  ArrowUpDown,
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
  fetchHoldings,
} from '../../utils/api';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { InstrumentLogo } from '../common/InstrumentLogo';
import { ProgressiveReveal } from '../common/ProgressiveReveal';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { useRegisterSectionGuide } from '../../context/guideStore';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { formatCurrency, formatTargetUpsideSuffix, calcTargetUpsidePct } from '../../utils/formatters';
import './OpportunityCombinator.css';

interface UnifiedOpportunity {
  symbol: string;
  sector: string;
  price: number;
  changePct: number;
  pivotPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  riskPct: number | null;
  timePeriod: string;
  compositeScore: number;
  easeScore: number;
  methods: string[];
  methodKeys: Array<'vcp' | 'stockbee' | 'swing' | 'exhaustion' | 'pairs'>;
  primarySetup: string;
  direction: 'LONG' | 'SHORT' | 'PAIR';
  isHeld: boolean;
  heldQty: number | null;
  heldPnlPct: number | null;
}

type FilterMode = 'ALL' | 'HELD' | 'CONFLUENCE' | 'EASY' | 'BREAKOUT' | 'MOMENTUM' | 'MEAN_REVERSION';

export function OpportunityCombinator() {
  useRegisterSectionGuide('labOpportunities');
  const navigate = useNavigate();
  const { openQuickTrade } = useQuickTrade();
  const { selectedAccountId } = usePortfolioScope();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [matrixSortKey, setMatrixSortKey] = useState<'default' | 'symbol' | 'price' | 'target' | 'stop' | 'ease' | 'score'>('default');
  const [matrixSortDir, setMatrixSortDir] = useState<'asc' | 'desc'>('desc');
  const [hoveredSym, setHoveredSym] = useState<string | null>(null);
  const [pinnedSym, setPinnedSym] = useState<string | null>(null);
  const [heldMap, setHeldMap] = useState<Map<string, { qty: number; pnlPct: number }>>(new Map());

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

  useEffect(() => {
    let cancelled = false;
    fetchHoldings(selectedAccountId)
      .then((res: any) => {
        if (cancelled) return;
        const items = Array.isArray(res) ? res : (res?.holdings || []);
        const next = new Map<string, { qty: number; pnlPct: number }>();
        for (const h of items) {
          const sym = String(h.symbol || h.tradingsymbol || '').trim().toUpperCase().replace(/\.NS$|\.BO$/i, '');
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
    return () => { cancelled = true; };
  }, [selectedAccountId]);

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
      target: number | null,
      stop: number | null,
      riskPct: number | null,
      timePeriod: string,
      direction: 'LONG' | 'SHORT' | 'PAIR' = 'LONG'
    ) => {
      const sym = String(rawSym || '').trim().toUpperCase().replace(/\.NS$|\.BO$/i, '');
      if (!sym) return;
      const existing = map.get(sym);
      const boundedScore = Math.max(10, Math.min(100, Number(score) || 50));
      const held = heldMap.get(sym);
      const isHeld = Boolean(held && held.qty > 0);
      // Low-Hanging Fruit / Easy Money Score: tight SL risk + near-trigger readiness + asymmetric R:R + already-held zero-friction bonus
      const numPrice = Number(price) || 0;
      const riskEase = riskPct !== null && riskPct > 0
        ? Math.max(20, Math.min(92, 98 - riskPct * 6.5))
        : 56;
      const nearTriggerBonus = pivot && numPrice > 0 && Math.abs(numPrice - pivot) / numPrice <= 0.035 ? 8 : 0;
      const rrBonus = target && stop && numPrice > stop && (target - numPrice) / (numPrice - stop) >= 2.0 ? 8 : 0;
      const heldBonus = isHeld ? 14 : 0;
      const lowHangingScore = Math.min(100, riskEase + nearTriggerBonus + rrBonus + heldBonus);

      if (!existing) {
        map.set(sym, {
          symbol: sym,
          sector: sector || 'NSE Equity',
          price: numPrice,
          changePct: Number(changePct) || 0,
          pivotPrice: pivot,
          targetPrice: target,
          stopLoss: stop,
          riskPct,
          timePeriod,
          compositeScore: boundedScore,
          easeScore: lowHangingScore,
          methods: [methodLabel],
          methodKeys: [methodKey],
          primarySetup: setup,
          direction,
          isHeld,
          heldQty: held ? held.qty : null,
          heldPnlPct: held ? held.pnlPct : null,
        });
      } else {
        if (!existing.methodKeys.includes(methodKey)) {
          existing.methods.push(methodLabel);
          existing.methodKeys.push(methodKey);
        }
        existing.compositeScore = Math.min(100, Math.max(existing.compositeScore, boundedScore) + (existing.methods.length - 1) * 7);
        existing.easeScore = Math.min(100, Math.max(existing.easeScore, lowHangingScore) + (existing.methods.length - 1) * 8);
        if (!existing.price && price) existing.price = Number(price);
        if (existing.pivotPrice === null && pivot !== null) existing.pivotPrice = pivot;
        if (existing.targetPrice === null && target !== null) existing.targetPrice = target;
        if (existing.stopLoss === null && stop !== null) existing.stopLoss = stop;
        if (existing.riskPct === null && riskPct !== null) existing.riskPct = riskPct;
      }
    };

    vcpList.forEach(v => {
      const entry = v.pivot_price ?? v.current_price ?? null;
      const sl = v.stop_loss ?? null;
      const cappedRisk = entry && sl && entry > sl ? Math.min(entry * 0.09, entry - sl) : 0;
      const tgt = v.target_price ?? (entry && sl && entry > sl ? Number((entry + 2.5 * cappedRisk).toFixed(2)) : null);
      upsert(
        v.symbol,
        'VCP Breakout',
        'vcp',
        v.score || (v.valid_vcp ? 82 : 64),
        v.current_price,
        v.change_pct,
        v.sector,
        v.execution_state?.replace(/_/g, ' ') || 'VCP Contraction',
        v.pivot_price ?? null,
        tgt,
        sl,
        v.risk_pct ?? null,
        '2–8 Weeks',
        'LONG'
      );
    });

    stockbeeList.forEach(s => {
      const entry = s.pivot_price ?? s.current_price ?? null;
      const sl = s.stop_loss ?? null;
      const tgt = s.target_price ?? (entry && sl && entry > sl ? Number((entry + 2.0 * (entry - sl)).toFixed(2)) : null);
      upsert(
        s.symbol,
        'Stockbee Momentum',
        'stockbee',
        s.score || 75,
        s.current_price,
        s.change_pct,
        s.sector,
        s.setup_type?.replace(/_/g, ' ') || 'Momentum Burst',
        s.pivot_price ?? null,
        tgt,
        sl,
        s.risk_pct ?? null,
        '5–15 Days',
        'LONG'
      );
    });

    swingList.forEach((sw: any) => {
      const entry = sw.pivot ?? sw.pivot_price ?? sw.ltp ?? sw.current_price ?? null;
      const sl = sw.stop ?? sw.stop_loss ?? null;
      const tgt = sw.target ?? sw.target_price ?? (entry && sl && entry > sl ? Number((entry + 2.0 * (entry - sl)).toFixed(2)) : null);
      upsert(
        sw.symbol,
        'Market-Lab Swing',
        'swing',
        sw.score || 78,
        sw.ltp || sw.current_price || 0,
        sw.change_pct || 0,
        sw.sector || 'NSE',
        sw.pattern || sw.stage || 'Swing Setup',
        sw.pivot ?? sw.pivot_price ?? null,
        tgt,
        sl,
        sw.risk_pct ?? null,
        sw.horizon || sw.holding_period || '5–20 Days',
        'LONG'
      );
    });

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
      ex.target_1 ?? null,
      ex.stop_loss_price ?? null,
      ex.risk_reward_ratio ? Math.round((100 / Math.max(1, ex.risk_reward_ratio)) * 10) / 10 : null,
      '3–10 Days',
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
        null,
        pr.half_life_days ? `~${Math.round(pr.half_life_days)} Days` : '5–20 Days',
        'PAIR'
      );
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.isHeld !== b.isHeld) return a.isHeld ? -1 : 1;
      if (b.methods.length !== a.methods.length) return b.methods.length - a.methods.length;
      return b.compositeScore - a.compositeScore;
    });
  }, [vcpList, stockbeeList, swingList, exhaustionList, pairsList, heldMap]);

  const filtered = useMemo(() => {
    switch (filterMode) {
      case 'HELD':
        return unified.filter(u => u.isHeld);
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

  const toggleMatrixSort = (key: typeof matrixSortKey) => {
    if (matrixSortKey === key) {
      setMatrixSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setMatrixSortKey(key);
      setMatrixSortDir(key === 'symbol' ? 'asc' : 'desc');
    }
  };

  const sortedMatrix = useMemo(() => {
    if (matrixSortKey === 'default') return filtered;
    const mul = matrixSortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (matrixSortKey) {
        case 'symbol':
          return mul * a.symbol.localeCompare(b.symbol);
        case 'price':
          return mul * ((a.price || 0) - (b.price || 0));
        case 'target': {
          const ua = calcTargetUpsidePct(a.targetPrice, a.price, a.direction) ?? -999;
          const ub = calcTargetUpsidePct(b.targetPrice, b.price, b.direction) ?? -999;
          return mul * (ua - ub);
        }
        case 'stop':
          return mul * ((a.stopLoss || 0) - (b.stopLoss || 0));
        case 'ease':
          return mul * (a.easeScore - b.easeScore);
        case 'score':
        default:
          return mul * (a.compositeScore - b.compositeScore);
      }
    });
  }, [filtered, matrixSortKey, matrixSortDir]);

  const matrixPagination = useTablePagination(sortedMatrix, 15);

  const activeFocusSym = hoveredSym ?? pinnedSym;
  const focusItem = filtered.find(i => i.symbol === activeFocusSym) || null;
  const confluenceCount = unified.filter(u => u.methods.length >= 2).length;
  const heldCount = unified.filter(u => u.isHeld).length;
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
          { id: 'HELD', label: `Held Positions (${heldCount})` },
          { id: 'CONFLUENCE', label: `Multi-Method 2+ (${confluenceCount})` },
          { id: 'EASY', label: `Low-Hanging Fruit (${easyCount})` },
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
              <h2 className="opp-vis-title">Low-Hanging Fruit vs Upside Conviction</h2>
              <span className="mono opp-vis-sub">
                {focusItem
                  ? `${focusItem.symbol}${focusItem.isHeld ? ' [HELD]' : ''} · Conviction ${focusItem.compositeScore} · Low-Hanging ${Math.round(focusItem.easeScore)} · ${focusItem.methods.join(' + ')}`
                  : 'Easy-money setups · Held positions ringed in gold · Top-right = Prime Low-Hanging Fruit'}
              </span>
            </div>
            <button
              type="button"
              className={`opp-filter-pill ${filterMode === 'HELD' ? 'active' : ''}`}
              onClick={() => setFilterMode(prev => (prev === 'HELD' ? 'ALL' : 'HELD'))}
              title="Filter quadrant to your held portfolio positions"
            >
              Held Only ({heldCount})
            </button>
          </div>

          {loading && unified.length === 0 ? (
            <div className="opp-vis-loading mono">Scanning live NSE methods…</div>
          ) : filterMode === 'HELD' && plotCandidates.length === 0 ? (
            <div className="opp-vis-loading mono">
              0 of {heldMap.size} held positions match active scanner triggers right now. Click &ldquo;Held Only&rdquo; to view all opportunities.
            </div>
          ) : (() => {
            const W = 640;
            const H = 320;
            const PL = 52;
            const PR = 18;
            const PT = 22;
            const PB = 44;
            const PW = W - PL - PR;
            const PH = H - PT - PB;

            const eases = plotCandidates.map(c => c.easeScore);
            const scores = plotCandidates.map(c => c.compositeScore);
            const rawMinX = eases.length ? Math.min(...eases) : 40;
            const rawMaxX = eases.length ? Math.max(...eases) : 100;
            const rawMinY = scores.length ? Math.min(...scores) : 40;
            const rawMaxY = scores.length ? Math.max(...scores) : 100;

            const xMin = Math.max(0, Math.floor((rawMinX - 6) / 10) * 10);
            const xMax = Math.min(105, Math.max(xMin + 20, Math.ceil((rawMaxX + 4) / 5) * 5));
            const yMin = Math.max(0, Math.floor((rawMinY - 6) / 10) * 10);
            const yMax = Math.min(105, Math.max(yMin + 20, Math.ceil((rawMaxY + 4) / 5) * 5));

            const toX = (val: number) => PL + ((Math.max(xMin, Math.min(xMax, val)) - xMin) / (xMax - xMin)) * PW;
            const toY = (val: number) => PT + PH - ((Math.max(yMin, Math.min(yMax, val)) - yMin) / (yMax - yMin)) * PH;

            const splitXVal = 70 >= xMin + 8 && 70 <= xMax - 8 ? 70 : (xMin + xMax) / 2;
            const splitYVal = 75 >= yMin + 8 && 75 <= yMax - 8 ? 75 : (yMin + yMax) / 2;
            const splitX = toX(splitXVal);
            const splitY = toY(splitYVal);

            const makeTicks = (lo: number, hi: number) => {
              const step = hi - lo <= 35 ? 10 : 15;
              const arr: number[] = [];
              for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) arr.push(v);
              return arr;
            };
            const xTicks = makeTicks(xMin, xMax);
            const yTicks = makeTicks(yMin, yMax);

            const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
            const pts = plotCandidates.map((item, idx) => {
              const x = toX(item.easeScore);
              const y = toY(item.compositeScore);
              const r = item.methods.length >= 2 ? 9.5 : 6.2;
              const col = methodColor(item);
              const isSel = activeFocusSym === item.symbol;
              const lw = item.symbol.length * 6.2 + 8;

              const cands: Array<{ dx: number; dy: number; anchor: 'start' | 'end' }> = [
                { dx: 12, dy: 3.5, anchor: 'start' },
                { dx: -12, dy: 3.5, anchor: 'end' },
                { dx: 10, dy: -12, anchor: 'start' },
                { dx: -10, dy: -12, anchor: 'end' },
                { dx: 10, dy: 16, anchor: 'start' },
                { dx: -10, dy: 16, anchor: 'end' },
              ];

              let chosen = cands[0];
              let collidesAll = true;
              for (const c of cands) {
                const lx1 = c.anchor === 'start' ? x + c.dx : x + c.dx - lw;
                const lx2 = c.anchor === 'start' ? x + c.dx + lw : x + c.dx;
                const ly1 = y + c.dy - 10;
                const ly2 = y + c.dy + 4;
                if (lx1 < PL + 4 || lx2 > PL + PW - 4 || ly1 < PT + 18 || ly2 > PT + PH - 16) continue;
                const hit = placed.some(b => !(lx2 < b.x1 - 3 || lx1 > b.x2 + 3 || ly2 < b.y1 - 2 || ly1 > b.y2 + 2));
                if (!hit) {
                  chosen = c;
                  collidesAll = false;
                  break;
                }
              }

              const showLabel = isSel || (!collidesAll && (idx < 14 || item.methods.length >= 2));
              if (showLabel) {
                const lx1 = chosen.anchor === 'start' ? x + chosen.dx : x + chosen.dx - lw;
                const lx2 = chosen.anchor === 'start' ? x + chosen.dx + lw : x + chosen.dx;
                placed.push({ x1: lx1, y1: y + chosen.dy - 10, x2: lx2, y2: y + chosen.dy + 4 });
              }
              return { item, x, y, r, col, isSel, showLabel, chosen };
            });

            const focusPt = pts.find(p => p.isSel) || null;

            return (
              <>
                <svg
                  className="opp-quad-svg"
                  viewBox={`0 0 ${W} ${H}`}
                  preserveAspectRatio="xMidYMid meet"
                  role="img"
                  aria-label="Multi-method opportunity ease versus conviction quadrant"
                  data-testid="opp-quadrant-svg"
                >
                  {/* 4 Quadrant Fills */}
                  <rect x={splitX} y={PT} width={PL + PW - splitX} height={splitY - PT} fill="rgba(16, 185, 129, 0.075)" />
                  <rect x={PL} y={PT} width={splitX - PL} height={splitY - PT} fill="rgba(245, 158, 11, 0.05)" />
                  <rect x={splitX} y={splitY} width={PL + PW - splitX} height={PT + PH - splitY} fill="rgba(6, 182, 212, 0.05)" />
                  <rect x={PL} y={splitY} width={splitX - PL} height={PT + PH - splitY} fill="rgba(148, 163, 184, 0.04)" />

                  {/* Horizontal Gridlines (~7% white) & Numeric Scale Ticks */}
                  {xTicks.map(t => (
                    <g key={`xg-${t}`}>
                      <text x={toX(t)} y={PT + PH + 14} textAnchor="middle" fontSize="9.5" fill="var(--text-muted)" className="mono">{t}</text>
                    </g>
                  ))}
                  {yTicks.map(t => (
                    <g key={`yg-${t}`}>
                      <line x1={PL} y1={toY(t)} x2={PL + PW} y2={toY(t)} stroke="var(--chart-grid-h, rgba(255,255,255,0.07))" />
                      <text x={PL - 7} y={toY(t) + 3.5} textAnchor="end" fontSize="9.5" fill="var(--text-muted)" className="mono">{t}</text>
                    </g>
                  ))}

                  {/* Quadrant Crosshairs & Frame */}
                  <line x1={PL} y1={splitY} x2={PL + PW} y2={splitY} stroke="var(--border-strong, rgba(148,163,184,0.34))" strokeDasharray="4 3" />
                  <line x1={splitX} y1={PT} x2={splitX} y2={PT + PH} stroke="var(--border-strong, rgba(148,163,184,0.34))" strokeDasharray="4 3" />
                  <rect x={PL} y={PT} width={PW} height={PH} rx="6" fill="none" stroke="var(--border-color, rgba(148,163,184,0.22))" />

                  {/* Quadrant Corner Labels */}
                  <text x={PL + PW - 8} y={PT + 15} textAnchor="end" fontSize="9.5" fontWeight="800" fill="var(--profit-green)" className="mono">
                    LOW-HANGING FRUIT ↗
                  </text>
                  <text x={PL + 8} y={PT + 15} textAnchor="start" fontSize="9" fontWeight="700" fill="var(--accent-amber)" opacity={0.85} className="mono">
                    HIGH UPSIDE · HARDER ENTRY
                  </text>
                  <text x={PL + PW - 8} y={PT + PH - 7} textAnchor="end" fontSize="9" fontWeight="700" fill="var(--accent-cyan)" opacity={0.85} className="mono">
                    EASY SCALP · MODEST UPSIDE
                  </text>
                  <text x={PL + 8} y={PT + PH - 7} textAnchor="start" fontSize="9" fontWeight="700" fill="var(--text-muted)" opacity={0.8} className="mono">
                    WATCHLIST
                  </text>

                  {/* Active Focus Crosshair Guides */}
                  {focusPt && (
                    <g pointerEvents="none">
                      <line x1={focusPt.x} y1={PT} x2={focusPt.x} y2={PT + PH} stroke={focusPt.col} strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
                      <line x1={PL} y1={focusPt.y} x2={PL + PW} y2={focusPt.y} stroke={focusPt.col} strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
                    </g>
                  )}

                  {/* Plot Bubbles & Collision-Free Labels */}
                  {pts.map(({ item, x, y, r, col, isSel, showLabel, chosen }) => {
                    const isDim = Boolean(activeFocusSym && !isSel);
                    return (
                      <g
                        key={item.symbol}
                        opacity={isDim ? 0.24 : 1}
                        style={{ cursor: 'pointer', transition: 'opacity 0.16s ease' }}
                        onMouseEnter={() => setHoveredSym(item.symbol)}
                        onMouseLeave={() => setHoveredSym(null)}
                        onClick={() => setPinnedSym(prev => (prev === item.symbol ? null : item.symbol))}
                      >
                        {item.isHeld && (
                          <circle cx={x} cy={y} r={r + 7.5} fill="none" stroke="#f59e0b" strokeWidth={1.6} strokeDasharray="3 2" />
                        )}
                        {item.methods.length >= 2 && (
                          <circle cx={x} cy={y} r={r + 5} fill="none" stroke={col} strokeWidth={1.3} strokeOpacity={0.55} />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isSel ? r + 2.5 : r}
                          fill={col}
                          stroke="var(--bg-card, #0f172a)"
                          strokeWidth={1.6}
                        />
                        {showLabel && (
                          <text
                            x={x + chosen.dx}
                            y={y + chosen.dy}
                            textAnchor={chosen.anchor}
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
                  })}

                  <text x={PL + PW / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--text-secondary)" className="mono">
                    Low-Hanging Fruit / Easy Money Score →
                  </text>
                  <text x={15} y={PT + PH / 2} textAnchor="middle" fontSize="10.5" fill="var(--text-secondary)" className="mono" transform={`rotate(-90 15 ${PT + PH / 2})`}>
                    Upside Conviction Score →
                  </text>
                </svg>

                {/* Docked Actionable Focus Telemetry Bar */}
                <div className="opp-quad-hud mono">
                  {focusItem ? (
                    <>
                      <span>
                        <strong style={{ color: 'var(--text-primary)' }}>{focusItem.symbol}</strong> · {focusItem.price > 0 ? formatCurrency(focusItem.price) : 'Spread'}
                        {` · Target ${
                          focusItem.targetPrice !== null
                            ? `${formatCurrency(focusItem.targetPrice)}${formatTargetUpsideSuffix(focusItem.targetPrice, focusItem.price, null, focusItem.direction)}`
                            : 'Z=0.0'
                        }`}
                        {` · SL ${focusItem.stopLoss !== null ? formatCurrency(focusItem.stopLoss) : '|Z|≥3.5'}`}
                        {` · ${focusItem.timePeriod}`}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        {focusItem.direction !== 'PAIR' && (
                          <button
                            type="button"
                            className="opp-hud-mini-btn"
                            onClick={() => openQuickTrade({
                              symbol: focusItem.symbol,
                              initialTxType: focusItem.direction === 'SHORT' ? 'SELL' : 'BUY',
                              initialPrice: focusItem.price || 0,
                            })}
                          >
                            Stage Trade
                          </button>
                        )}
                        <button
                          type="button"
                          className="opp-hud-mini-btn"
                          onClick={() => navigate(`/lab/backtest?symbol=${encodeURIComponent(focusItem.symbol.split('/')[0])}`)}
                        >
                          Backtest →
                        </button>
                      </span>
                    </>
                  ) : (
                    <span>Hover or click any bubble to lock crosshairs, inspect pivot/SL levels &amp; stage execution</span>
                  )}
                </div>
              </>
            );
          })()}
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

            {/* Convergence Output Hub (clickable filter toggle) */}
            <g
              role="button"
              tabIndex={0}
              aria-pressed={filterMode === 'CONFLUENCE'}
              aria-label={`Filter 2+ Method Overlaps (${confluenceCount})`}
              data-testid="opp-confluence-hub-node"
              style={{ cursor: 'pointer' }}
              onClick={() => setFilterMode(prev => (prev === 'CONFLUENCE' ? 'ALL' : 'CONFLUENCE'))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFilterMode(prev => (prev === 'CONFLUENCE' ? 'ALL' : 'CONFLUENCE'));
                }
              }}
            >
              <rect
                x="290"
                y="98"
                width="136"
                height="104"
                rx="14"
                fill={`color-mix(in srgb, var(--accent-cyan, #06b6d4) ${filterMode === 'CONFLUENCE' ? '26%' : '14%'}, var(--bg-card))`}
                stroke="var(--accent-cyan, #06b6d4)"
                strokeWidth={filterMode === 'CONFLUENCE' ? '2.4' : '1.6'}
              />
              <text x="358" y="128" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--accent-cyan)" className="mono">
                CONFLUENCE HUB
              </text>
              <text x="358" y="158" textAnchor="middle" fontSize="24" fontWeight="800" fill="var(--text-primary)" className="mono">
                {confluenceCount}
              </text>
              <text x="358" y="180" textAnchor="middle" fontSize="10" fill="var(--text-muted)">
                {filterMode === 'CONFLUENCE' ? 'Filtered · Click for All' : '2+ Overlaps · Click'}
              </text>
            </g>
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
                  <span className="opp-stat-lbl">CMP</span>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {item.price > 0 ? (
                      <>
                        {formatCurrency(item.price)}
                        {item.changePct !== 0 && (
                          <span style={{ fontSize: '10.5px', marginLeft: '4px', color: item.changePct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                            {item.changePct >= 0 ? '+' : ''}{item.changePct.toFixed(1)}%
                          </span>
                        )}
                      </>
                    ) : 'Spread'}
                  </strong>
                </div>
                <div>
                  <span className="opp-stat-lbl">TARGET</span>
                  <strong style={{ color: 'var(--profit-green)' }}>
                    {item.targetPrice !== null
                      ? `${formatCurrency(item.targetPrice)}${formatTargetUpsideSuffix(item.targetPrice, item.price, null, item.direction)}`
                      : 'Z=0.0 Mean'}
                  </strong>
                </div>
                <div>
                  <span className="opp-stat-lbl">STOP LOSS</span>
                  <strong style={{ color: 'var(--loss-red)' }}>
                    {item.stopLoss !== null ? formatCurrency(item.stopLoss) : '|Z| ≥ 3.5'}
                  </strong>
                </div>
                <div>
                  <span className="opp-stat-lbl">TIME PERIOD</span>
                  <strong style={{ color: 'var(--accent-cyan)' }}>{item.timePeriod}</strong>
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
          <table className="opp-table standard-table">
            <thead>
              <tr>
                <th className={`sortable ${matrixSortKey === 'symbol' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('symbol')}>
                  <span className="th-content">Symbol / Pair <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th>Methods</th>
                <th>Primary Setup</th>
                <th className={`right-align sortable ${matrixSortKey === 'price' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('price')}>
                  <span className="th-content right-align">Price (1D) <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th className={`right-align sortable ${matrixSortKey === 'target' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('target')}>
                  <span className="th-content right-align">Target <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th className={`right-align sortable ${matrixSortKey === 'stop' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('stop')}>
                  <span className="th-content right-align">Stop Loss <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th className="right-align">Horizon</th>
                <th className={`right-align sortable ${matrixSortKey === 'ease' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('ease')}>
                  <span className="th-content right-align">Easy <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th className={`right-align sortable ${matrixSortKey === 'score' ? `sort-${matrixSortDir}` : ''}`} onClick={() => toggleMatrixSort('score')}>
                  <span className="th-content right-align">Score <ArrowUpDown size={11} className="sort-icon" /></span>
                </th>
                <th className="right-align">Actions</th>
              </tr>
            </thead>
            <tbody>
              {matrixPagination.paginatedItems.map(item => {
                const upsidePct = calcTargetUpsidePct(item.targetPrice, item.price, item.direction);
                const slPct = item.stopLoss && item.price > 0 ? ((item.stopLoss - item.price) / item.price) * 100 : null;
                return (
                  <tr key={item.symbol}>
                    <td>
                      <div className="opp-sym-cell">
                        {item.direction !== 'PAIR' && <InstrumentLogo symbol={item.symbol} type="equity" size={22} />}
                        <div style={{ minWidth: 0 }}>
                          <div className="opp-sym-top">
                            <strong className="mono">{item.symbol}</strong>
                            {item.isHeld && (
                              <span className="opp-held-tag mono">
                                HELD{item.heldPnlPct !== null ? ` ${item.heldPnlPct >= 0 ? '+' : ''}${item.heldPnlPct.toFixed(1)}%` : ''}
                              </span>
                            )}
                          </div>
                          <div className="opp-table-sub">{item.sector}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="opp-method-tags">
                        {item.methods.map(m => (
                          <span key={m} className="opp-method-tag">{m}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className="opp-setup-text">{item.primarySetup}</span>
                    </td>
                    <td className="right-align mono">
                      {item.price > 0 ? (
                        <div className="opp-cell-pair">
                          <span className="opp-cell-primary">{formatCurrency(item.price)}</span>
                          {item.changePct !== 0 && (
                            <span className="opp-cell-sub" style={{ color: item.changePct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                              {item.changePct >= 0 ? '+' : ''}{item.changePct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      ) : '—'}
                    </td>
                    <td className="right-align mono">
                      {item.targetPrice !== null ? (
                        <div className="opp-cell-pair">
                          <span className="opp-cell-primary" style={{ color: 'var(--profit-green)' }}>
                            {formatCurrency(item.targetPrice)}
                          </span>
                          {upsidePct !== null && (
                            <span className="opp-cell-sub" style={{ color: upsidePct >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                              ({upsidePct >= 0 ? '+' : ''}{upsidePct.toFixed(1)}%)
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="opp-cell-primary" style={{ color: 'var(--profit-green)' }}>Z=0.0</span>
                      )}
                    </td>
                    <td className="right-align mono">
                      {item.stopLoss !== null ? (
                        <div className="opp-cell-pair">
                          <span className="opp-cell-primary" style={{ color: 'var(--loss-red)' }}>
                            {formatCurrency(item.stopLoss)}
                          </span>
                          {slPct !== null && (
                            <span className="opp-cell-sub" style={{ color: 'var(--text-muted)' }}>
                              ({slPct >= 0 ? '+' : ''}{slPct.toFixed(1)}%)
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="opp-cell-primary" style={{ color: 'var(--loss-red)' }}>|Z|≥3.5</span>
                      )}
                    </td>
                    <td className="right-align mono" style={{ whiteSpace: 'nowrap' }}>{item.timePeriod}</td>
                    <td className="right-align mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                      {Math.round(item.easeScore)}
                    </td>
                    <td className="right-align mono">
                      <span className="opp-table-score">{Math.round(item.compositeScore)}</span>
                    </td>
                    <td className="right-align">
                      <div className="opp-row-actions">
                        {item.direction !== 'PAIR' && (
                          <button
                            type="button"
                            className="opp-row-action-btn"
                            onClick={() => openQuickTrade({
                              symbol: item.symbol,
                              initialTxType: item.direction === 'SHORT' ? 'SELL' : 'BUY',
                              initialPrice: item.price || 0,
                            })}
                            title={`Stage order for ${item.symbol}`}
                          >
                            <Zap size={12} /> Stage
                          </button>
                        )}
                        <button
                          type="button"
                          className="opp-row-icon-btn"
                          onClick={() => navigate(`/lab/backtest?symbol=${encodeURIComponent(item.symbol.split('/')[0])}`)}
                          title={`Backtest ${item.symbol}`}
                          aria-label={`Backtest ${item.symbol}`}
                        >
                          <ArrowUpRight size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="opp-mobile-cards">
          {matrixPagination.paginatedItems.map(item => (
            <div key={item.symbol} className="opp-mobile-card">
              <div className="opp-mobile-card-head">
                <div className="opp-mobile-card-title">
                  <div className="opp-mobile-card-sym-row">
                    {item.direction !== 'PAIR' && <InstrumentLogo symbol={item.symbol} type="equity" size={20} />}
                    <strong className="mono">{item.symbol}</strong>
                    {item.isHeld && (
                      <span className="opp-held-tag mono">
                        HELD{item.heldPnlPct !== null ? ` ${item.heldPnlPct >= 0 ? '+' : ''}${item.heldPnlPct.toFixed(1)}%` : ''}
                      </span>
                    )}
                  </div>
                  <div className="opp-table-sub">{item.sector}</div>
                </div>
                <span className="opp-score-badge mono">{Math.round(item.compositeScore)}</span>
              </div>
              <div className="opp-mobile-card-setup">{item.primarySetup}</div>
              <div className="opp-method-tags">
                {item.methods.map(m => (
                  <span key={m} className="opp-method-tag">{m}</span>
                ))}
              </div>
              <div className="opp-mobile-card-metrics">
                <div>
                  <span className="opp-stat-lbl">CMP</span>
                  <span className="mono">{item.price > 0 ? formatCurrency(item.price) : '—'}</span>
                </div>
                <div>
                  <span className="opp-stat-lbl">TARGET</span>
                  <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>
                    {item.targetPrice !== null
                      ? `${formatCurrency(item.targetPrice)}${formatTargetUpsideSuffix(item.targetPrice, item.price, null, item.direction)}`
                      : 'Z=0.0'}
                  </span>
                </div>
                <div>
                  <span className="opp-stat-lbl">STOP LOSS</span>
                  <span className="mono" style={{ color: 'var(--loss-red)', fontWeight: 700 }}>
                    {item.stopLoss !== null ? formatCurrency(item.stopLoss) : '|Z|≥3.5'}
                  </span>
                </div>
                <div>
                  <span className="opp-stat-lbl">TIME PERIOD</span>
                  <span className="mono">{item.timePeriod}</span>
                </div>
                <div>
                  <span className="opp-stat-lbl">EASY MONEY</span>
                  <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                    {Math.round(item.easeScore)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        {sortedMatrix.length > 0 && (
          <div className="opp-matrix-pagination">
            <TablePagination
              currentPage={matrixPagination.currentPage}
              totalItems={matrixPagination.totalItems}
              pageSize={matrixPagination.pageSize}
              onPageChange={matrixPagination.setCurrentPage}
              onPageSizeChange={matrixPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          </div>
        )}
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
