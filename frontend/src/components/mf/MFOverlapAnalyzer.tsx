import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as d3 from 'd3';
import { InstrumentLogo } from '../common/InstrumentLogo';
import {
  Layers, AlertTriangle, PieChart,
  CheckCircle2, TrendingUp,
  Info, RefreshCw, Filter, ShieldAlert,
  Briefcase, Zap, Clock, Scale,
  Compass, Target, BarChart2, Activity,
  Gauge, Plus, ArrowUpRight, Flame, Percent,
  ArrowDownRight, ShieldCheck, Wallet, Sliders, Crosshair,
  Share2, CircleDot, ChevronDown, ChevronUp, ArrowRight
} from 'lucide-react';
import { 
  fetchMFOverlapAnalysis, 
  consolidateSchemes,
  fetchSmartSIPRules,
  registerSmartSIPRule,
  deleteSmartSIPRule,
  fetchSmartSIPMarketCondition,
  simulateSmartSIPDipYield,
  executeSmartSIPDipBoost,
  fetchSWPPlans,
  optimizeSWPSchedule,
  registerSWPPlan,
  deleteSWPPlan,
  executeSWPStep,
  SmartSIPMarketCondition,
  SimulateDipYieldResult,
  SWPOptimizationResult
} from '../../utils/api';
import { formatCurrency, resolveSipFundDisplay } from '../../utils/formatters';
import { SectionHelpModal, SectionHelpButton } from '../common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../../content/sectionHelpData';
import { notifyAppError } from '../../context/AppModalContext';
import { useRegisterSectionGuide } from '../../context/guideStore';
import { DirectConflictResolverModal } from './DirectConflictResolverModal';
import { CrisisStressSimulator } from '../portfolio/CrisisStressSimulator';
import { SmartSIPSweepModal } from './SmartSIPSweepModal';
import { useQuickTrade } from '../../context/QuickTradeContext';
import { Account, SIPItem } from '../../types';
import './MFOverlapAnalyzer.css';

type MFTabKey = 'matrix' | 'funds' | 'stocks' | 'sectors' | 'mcap' | 'factors' | 'stress' | 'smart_sip' | 'smart_swp' | 'observations';

interface MFOverlapAnalyzerProps {
  accountId?: string;
  accounts?: Account[];
  sips?: SIPItem[];
  initialTab?: MFTabKey;
  visibleTabs?: MFTabKey[];
  pageTitle?: string;
  pageSubtitle?: string;
  hideKpiStrip?: boolean;
}

const SCHEME_PALETTE = [
  'var(--color-accent, #6366f1)',
  'var(--accent-cyan, #06b6d4)',
  'var(--color-accent-2, #f59e0b)',
  'var(--profit-green, #10b981)',
  'var(--loss-red, #fb7185)',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
];

function shortenSchemeLabel(name: string, maxLen = 18): string {
  const base = String(name || '').split(' - ')[0].trim();
  if (base.length <= maxLen) return base;
  return `${base.slice(0, maxLen - 1)}…`;
}

interface OverlapChordDiagramProps {
  funds: any[];
  overlappingPairs: any[];
  selectedPair: any;
  onSelectPair: (pair: any) => void;
}

function OverlapChordDiagram({
  funds,
  overlappingPairs,
  selectedPair,
  onSelectPair,
}: OverlapChordDiagramProps) {
  const [hoveredGroup, setHoveredGroup] = useState<number | null>(null);
  const [hoveredChord, setHoveredChord] = useState<{ source: number; target: number } | null>(null);

  const chordModel = useMemo(() => {
    const schemeKey = (id?: string, name?: string) => String(id || name || '').trim().toLowerCase();
    const activeFunds = funds.filter((f: any) => {
      const fId = schemeKey(f.id, f.name);
      const fName = schemeKey(f.name, f.id);
      return overlappingPairs.some((p: any) => {
        const aId = schemeKey(p.fund_a_id, p.fund_a_name);
        const bId = schemeKey(p.fund_b_id, p.fund_b_name);
        return aId === fId || bId === fId || aId === fName || bId === fName;
      });
    });

    if (activeFunds.length < 2) return null;

    const n = activeFunds.length;
    const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
    const pairLookup = new Map<string, any>();

    const findIndex = (id?: string, name?: string) => {
      const kId = schemeKey(id, name);
      const kName = schemeKey(name, id);
      return activeFunds.findIndex((f: any) => {
        const fkId = schemeKey(f.id, f.name);
        const fkName = schemeKey(f.name, f.id);
        return fkId === kId || fkName === kName || fkId === kName || fkName === kId;
      });
    };

    for (const pair of overlappingPairs) {
      const i = findIndex(pair.fund_a_id, pair.fund_a_name);
      const j = findIndex(pair.fund_b_id, pair.fund_b_name);
      const pct = Number(pair.overlap_pct) || 0;
      if (i !== -1 && j !== -1 && i !== j && pct > 0) {
        matrix[i][j] = pct;
        matrix[j][i] = pct;
        pairLookup.set(`${i}-${j}`, pair);
        pairLookup.set(`${j}-${i}`, pair);
      }
    }

    const chordGen = d3.chord().padAngle(0.06).sortSubgroups(d3.descending);
    const chords = chordGen(matrix);

    const width = 560;
    const height = 400;
    const outerRadius = 132;
    const innerRadius = 118;

    const arcGen = d3.arc<d3.ChordGroup>().innerRadius(innerRadius).outerRadius(outerRadius);
    const ribbonGen = d3.ribbon<d3.Chord, d3.ChordSubgroup>().radius(innerRadius - 3);

    return { activeFunds, chords, arcGen, ribbonGen, pairLookup, width, height, outerRadius };
  }, [funds, overlappingPairs]);

  if (!chordModel) {
    return (
      <div className="mf-viz-empty">
        At least 2 overlapping schemes are required to render the Chord Diagram.
      </div>
    );
  }

  const { activeFunds, chords, arcGen, ribbonGen, pairLookup, width, height, outerRadius } = chordModel;

  const isRibbonHighlighted = (c: d3.Chord) => {
    if (hoveredChord) {
      return (
        (c.source.index === hoveredChord.source && c.target.index === hoveredChord.target) ||
        (c.source.index === hoveredChord.target && c.target.index === hoveredChord.source)
      );
    }
    if (hoveredGroup !== null) {
      return c.source.index === hoveredGroup || c.target.index === hoveredGroup;
    }
    return true;
  };

  const isGroupHighlighted = (idx: number) => {
    if (hoveredChord) {
      return idx === hoveredChord.source || idx === hoveredChord.target;
    }
    if (hoveredGroup !== null) {
      if (idx === hoveredGroup) return true;
      return pairLookup.has(`${hoveredGroup}-${idx}`);
    }
    return true;
  };

  const hoveredPair = hoveredChord ? pairLookup.get(`${hoveredChord.source}-${hoveredChord.target}`) : null;
  const hoveredFund = hoveredGroup !== null ? activeFunds[hoveredGroup] : null;

  return (
    <div className="mf-viz-stage">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mf-viz-svg"
        role="img"
        aria-label="Mutual fund pairwise overlap chord diagram"
      >
        <g transform={`translate(${width / 2}, ${height / 2})`}>
          {/* Ribbons */}
          <g>
            {chords.map((c, idx) => {
              const path = (ribbonGen(c) as unknown as string | null) ?? '';
              const pair = pairLookup.get(`${c.source.index}-${c.target.index}`);
              const isSelected =
                selectedPair &&
                pair &&
                selectedPair.fund_a_name === pair.fund_a_name &&
                selectedPair.fund_b_name === pair.fund_b_name;
              const active = isRibbonHighlighted(c);
              const color = pair?.is_concurrent_sip
                ? 'var(--loss-red, #fb7185)'
                : SCHEME_PALETTE[c.source.index % SCHEME_PALETTE.length];

              return (
                <path
                  key={`ribbon-${idx}`}
                  d={path}
                  fill={color}
                  fillOpacity={
                    hoveredChord || hoveredGroup !== null
                      ? active
                        ? 0.78
                        : 0.08
                      : isSelected
                      ? 0.72
                      : 0.42
                  }
                  stroke={isSelected || (hoveredChord && active) ? 'var(--text-primary)' : color}
                  strokeOpacity={active ? 0.65 : 0.12}
                  strokeWidth={isSelected ? 1.4 : 0.75}
                  style={{ cursor: pair ? 'pointer' : 'default', transition: 'fill-opacity 0.18s ease, stroke-opacity 0.18s ease' }}
                  onMouseEnter={() => setHoveredChord({ source: c.source.index, target: c.target.index })}
                  onMouseLeave={() => setHoveredChord(null)}
                  onClick={() => pair && onSelectPair(pair)}
                />
              );
            })}
          </g>

          {/* Outer Scheme Arcs & Labels */}
          <g>
            {chords.groups.map((g) => {
              const fund = activeFunds[g.index];
              const color = SCHEME_PALETTE[g.index % SCHEME_PALETTE.length];
              const midAngle = (g.startAngle + g.endAngle) / 2;
              const labelR = outerRadius + 14;
              const lx = Math.sin(midAngle) * labelR;
              const ly = -Math.cos(midAngle) * labelR;
              const anchor = midAngle > Math.PI ? 'end' : 'start';
              const active = isGroupHighlighted(g.index);

              return (
                <g
                  key={`group-${g.index}`}
                  style={{ cursor: 'pointer', opacity: active ? 1 : 0.28, transition: 'opacity 0.18s ease' }}
                  onMouseEnter={() => setHoveredGroup(g.index)}
                  onMouseLeave={() => setHoveredGroup(null)}
                >
                  <path
                    d={arcGen(g) || ''}
                    fill={color}
                    stroke="var(--bg-card)"
                    strokeWidth={1.5}
                  />
                  <text
                    x={lx}
                    y={ly}
                    dy="0.35em"
                    textAnchor={anchor}
                    className="mf-chord-label"
                  >
                    {shortenSchemeLabel(fund?.name || `Scheme ${g.index + 1}`)}
                  </text>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      <div className="mf-viz-readout">
        {hoveredPair ? (
          <span>
            <strong>{shortenSchemeLabel(hoveredPair.fund_a_name, 26)}</strong>
            {' ↔ '}
            <strong>{shortenSchemeLabel(hoveredPair.fund_b_name, 26)}</strong>
            {' · '}
            <span className="mono" style={{ color: hoveredPair.is_concurrent_sip ? 'var(--loss-red)' : 'var(--color-accent-2)', fontWeight: 700 }}>
              {hoveredPair.overlap_pct}% overlap
            </span>
            {` (${hoveredPair.common_stocks_count} shared stocks) — Click ribbon to inspect`}
          </span>
        ) : hoveredFund ? (
          <span>
            <strong>{hoveredFund.name}</strong>
            {' · '}
            <span className="mono">{formatCurrency(hoveredFund.value)}</span>
            {hoveredFund.has_active_sip ? ' · Active SIP' : ' · Legacy'}
          </span>
        ) : (
          <span>
            Hover any outer scheme arc or connecting ribbon to isolate overlap weights; click a ribbon to load its shared holdings below.
          </span>
        )}
      </div>
    </div>
  );
}

interface NetworkNode extends d3.SimulationNodeDatum {
  id: string;
  label: string;
  fullName: string;
  kind: 'scheme' | 'stock';
  color: string;
  radius: number;
  hw: number;
  topH: number;
  botH: number;
  anchorX?: number;
  anchorY?: number;
  fundCount?: number;
  sector?: string;
  hasActiveSip?: boolean;
}

interface NetworkLink extends d3.SimulationLinkDatum<NetworkNode> {
  source: string | NetworkNode;
  target: string | NetworkNode;
  weight: number;
}

interface SchemeStockForceNetworkProps {
  funds: any[];
  overlappingPairs: any[];
  underlyingStocks: any[];
}

function SchemeStockForceNetwork({
  funds,
  overlappingPairs,
  underlyingStocks,
}: SchemeStockForceNetworkProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [pinnedNodeId, setPinnedNodeId] = useState<string | null>(null);

  const graph = useMemo(() => {
    const width = 960;
    const height = 520;

    // Build scheme-to-shared-stock edges strictly from real overlap data
    const stockMap = new Map<
      string,
      { symbol: string; name: string; sector: string; links: { fundName: string; weight: number }[] }
    >();

    for (const s of underlyingStocks || []) {
      const hFunds = s.holding_funds || [];
      if (hFunds.length >= 2) {
        const key = String(s.symbol || s.name);
        stockMap.set(key, {
          symbol: s.symbol || key,
          name: s.name || key,
          sector: s.sector || 'Equity',
          links: hFunds.map((hf: any) => ({
            fundName: String(hf.fund_name || ''),
            weight: Number(hf.fund_weight) || 0,
          })),
        });
      }
    }

    // Fallback: derive from pairwise shared_holdings if underlying_stocks lacks holding_funds
    if (stockMap.size === 0) {
      for (const p of overlappingPairs || []) {
        for (const sh of p.shared_holdings || []) {
          const key = String(sh.symbol || sh.name);
          const entry = stockMap.get(key) || {
            symbol: String(sh.symbol || key),
            name: String(sh.name || key),
            sector: String(sh.sector || 'Equity'),
            links: [] as { fundName: string; weight: number }[],
          };
          const fundA = String(p.fund_a_name || '');
          const fundB = String(p.fund_b_name || '');
          if (fundA && !entry.links.some((l) => l.fundName === fundA)) {
            entry.links.push({ fundName: fundA, weight: Number(sh.weight_fund_a) || 0 });
          }
          if (fundB && !entry.links.some((l) => l.fundName === fundB)) {
            entry.links.push({ fundName: fundB, weight: Number(sh.weight_fund_b) || 0 });
          }
          stockMap.set(key, entry);
        }
      }
    }

    const topSharedStocks = Array.from(stockMap.values())
      .filter((s) => s.links.length >= 2)
      .sort((a, b) => {
        if (b.links.length !== a.links.length) return b.links.length - a.links.length;
        const sumB = b.links.reduce((acc, l) => acc + l.weight, 0);
        const sumA = a.links.reduce((acc, l) => acc + l.weight, 0);
        return sumB - sumA;
      })
      .slice(0, 18);

    if (topSharedStocks.length === 0) return null;

    const schemeNames = new Set<string>();
    topSharedStocks.forEach((s) => s.links.forEach((l) => schemeNames.add(l.fundName)));

    const schemeList = Array.from(schemeNames);
    const nodes: NetworkNode[] = [];
    const links: NetworkLink[] = [];

    schemeList.forEach((fname, idx) => {
      const matchedFund = funds.find((f: any) => f.name === fname);
      const label = shortenSchemeLabel(fname, 14);
      const radius = 16;
      nodes.push({
        id: `scheme:${fname}`,
        label,
        fullName: fname,
        kind: 'scheme',
        color: SCHEME_PALETTE[idx % SCHEME_PALETTE.length],
        radius,
        hw: Math.max(radius + 8, label.length * 3.3 + 8),
        topH: radius + 6,
        botH: radius + 19,
        hasActiveSip: Boolean(matchedFund?.has_active_sip),
      });
    });

    topSharedStocks.forEach((st) => {
      const stockId = `stock:${st.symbol}`;
      const radius = Math.min(11, 6 + st.links.length * 1.35);
      const label = st.symbol;
      nodes.push({
        id: stockId,
        label,
        fullName: st.name,
        kind: 'stock',
        color: st.links.length >= 3 ? 'var(--color-accent-2, #f59e0b)' : 'var(--accent-cyan, #06b6d4)',
        radius,
        hw: Math.max(radius + 8, label.length * 3.05 + 8),
        topH: radius + 6,
        botH: radius + 17,
        fundCount: st.links.length,
        sector: st.sector,
      });

      st.links.forEach((l) => {
        links.push({
          source: `scheme:${l.fundName}`,
          target: stockId,
          weight: l.weight,
        });
      });
    });

    // Identify connected components so disconnected islands spread organically instead of colliding against SVG walls
    const adj = new Map<string, string[]>();
    nodes.forEach((n) => adj.set(n.id, []));
    links.forEach((l) => {
      const s = String(l.source);
      const t = String(l.target);
      adj.get(s)?.push(t);
      adj.get(t)?.push(s);
    });

    const visited = new Set<string>();
    const components: NetworkNode[][] = [];
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    for (const n of nodes) {
      if (visited.has(n.id)) continue;
      const comp: NetworkNode[] = [];
      const queue = [n.id];
      visited.add(n.id);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const curNode = nodeById.get(cur);
        if (curNode) comp.push(curNode);
        for (const nxt of adj.get(cur) || []) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      components.push(comp);
    }

    // Place smaller clusters in dedicated proportional slices so multiple islands never crush against x=0
    components.sort((a, b) => a.length - b.length);
    const totalCount = Math.max(1, nodes.length);
    let cursor = 0;
    const usableW = width - 120;
    components.forEach((comp) => {
      const sliceCenter = 60 + ((cursor + comp.length / 2) / totalCount) * usableW;
      cursor += comp.length;
      comp.forEach((node, idx) => {
        node.anchorX = sliceCenter;
        node.anchorY = height / 2;
        const angle = idx * 2.39996;
        const ringR = 26 + Math.sqrt(idx + 1) * 34;
        node.x = sliceCenter + Math.cos(angle) * ringR;
        node.y = height / 2 + Math.sin(angle) * ringR * 0.72;
      });
    });

    const simulation = d3
      .forceSimulation<NetworkNode>(nodes)
      .force(
        'link',
        d3
          .forceLink<NetworkNode, NetworkLink>(links)
          .id((d) => d.id)
          .distance((l) => Math.max(82, 138 - (l.weight || 1) * 5))
          .strength(0.55)
      )
      .force('charge', d3.forceManyBody<NetworkNode>().strength((d) => (d.kind === 'scheme' ? -460 : -230)))
      .force('x', d3.forceX<NetworkNode>((d) => d.anchorX ?? width / 2).strength(components.length > 1 ? 0.14 : 0.08))
      .force('y', d3.forceY<NetworkNode>(height / 2).strength(0.11))
      .force('collide', d3.forceCollide<NetworkNode>().radius((d) => Math.max(d.radius + 20, d.hw * 0.78)).iterations(5))
      .stop();

    for (let i = 0; i < 280; i++) {
      simulation.tick();
    }

    // Deterministic label-aware AABB separation pass guarantees zero circle/label overlaps inside viewport
    const padX = 10;
    const padY = 8;
    for (let pass = 0; pass < 100; pass++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = (b.x ?? 0) - (a.x ?? 0);
          const dy = (b.y ?? 0) - (a.y ?? 0);
          const reqX = a.hw + b.hw + padX;
          const reqY = (dy >= 0 ? a.botH + b.topH : b.botH + a.topH) + padY;
          const ox = reqX - Math.abs(dx);
          const oy = reqY - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (oy * 1.15 <= ox) {
              const dir = dy === 0 ? (i % 2 === 0 ? 1 : -1) : dy > 0 ? 1 : -1;
              const step = oy * 0.52 + 0.5;
              a.y = (a.y ?? 0) - dir * step;
              b.y = (b.y ?? 0) + dir * step;
            } else {
              const dir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
              const step = ox * 0.52 + 0.5;
              a.x = (a.x ?? 0) - dir * step;
              b.x = (b.x ?? 0) + dir * step;
            }
          }
        }
      }
      for (const n of nodes) {
        n.x = Math.max(n.hw + 12, Math.min(width - n.hw - 12, n.x ?? width / 2));
        n.y = Math.max(n.topH + 10, Math.min(height - n.botH - 10, n.y ?? height / 2));
      }
      if (!moved) break;
    }

    return { nodes, links, width, height };
  }, [funds, overlappingPairs, underlyingStocks]);

  const activeNodeId = hoveredNodeId ?? pinnedNodeId;

  const connectedIds = useMemo(() => {
    if (!activeNodeId || !graph) return null;
    const set = new Set<string>([activeNodeId]);
    graph.links.forEach((l) => {
      const sId = typeof l.source === 'string' ? l.source : l.source.id;
      const tId = typeof l.target === 'string' ? l.target : l.target.id;
      if (sId === activeNodeId) set.add(tId);
      if (tId === activeNodeId) set.add(sId);
    });
    return set;
  }, [activeNodeId, graph]);

  if (!graph) {
    return (
      <div className="mf-viz-empty">
        No shared stock holdings found across schemes to build the Force Network.
      </div>
    );
  }

  const { nodes, links, width, height } = graph;
  const activeNode = activeNodeId ? nodes.find((n) => n.id === activeNodeId) : null;

  return (
    <div className="mf-viz-stage">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mf-viz-svg mf-viz-network-svg"
        role="img"
        aria-label="Scheme-to-stock force-directed overlap network"
        onClick={(e) => {
          if (e.target === e.currentTarget) setPinnedNodeId(null);
        }}
      >
        {/* Links */}
        <g>
          {links.map((l, idx) => {
            const src = l.source as NetworkNode;
            const tgt = l.target as NetworkNode;
            const isActive =
              !activeNodeId || src.id === activeNodeId || tgt.id === activeNodeId;

            return (
              <line
                key={`link-${idx}`}
                x1={src.x}
                y1={src.y}
                x2={tgt.x}
                y2={tgt.y}
                stroke={activeNodeId && isActive ? 'var(--color-accent, #6366f1)' : 'var(--border-color)'}
                strokeOpacity={activeNodeId ? (isActive ? 0.85 : 0.08) : 0.4}
                strokeWidth={Math.max(1, Math.min(3.5, (l.weight || 1) * 0.42))}
                style={{ transition: 'stroke-opacity 0.15s ease', pointerEvents: 'none' }}
              />
            );
          })}
        </g>

        {/* Nodes */}
        <g>
          {nodes.map((node) => {
            const isDimmed = connectedIds !== null && !connectedIds.has(node.id);
            const isFocused = activeNodeId === node.id;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                style={{ cursor: 'pointer', opacity: isDimmed ? 0.2 : 1, transition: 'opacity 0.15s ease' }}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setPinnedNodeId((prev) => (prev === node.id ? null : node.id));
                }}
              >
                {pinnedNodeId === node.id && (
                  <circle
                    r={node.radius + 6}
                    fill="none"
                    stroke={node.color}
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    pointerEvents="none"
                  />
                )}
                <circle
                  r={isFocused ? node.radius + 2.5 : node.radius}
                  fill={node.color}
                  fillOpacity={node.kind === 'scheme' ? 0.94 : 0.88}
                  stroke="var(--bg-card)"
                  strokeWidth={node.kind === 'scheme' ? 2.2 : 1.5}
                />
                <text
                  y={node.kind === 'scheme' ? node.radius + 13 : node.radius + 11}
                  textAnchor="middle"
                  className={node.kind === 'scheme' ? 'mf-net-scheme-label' : 'mf-net-stock-label'}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="mf-viz-readout">
        {activeNode ? (
          activeNode.kind === 'scheme' ? (
            <span>
              <strong>{activeNode.fullName}</strong>
              {activeNode.hasActiveSip ? ' · Active SIP' : ' · Legacy Holding'}
              {` · Connected to ${(connectedIds?.size || 1) - 1} shared top holdings`}
              {pinnedNodeId === activeNode.id ? ' (Pinned — click again to unpin)' : ''}
            </span>
          ) : (
            <span>
              <strong>{activeNode.fullName}</strong> ({activeNode.label})
              {activeNode.sector ? ` · ${activeNode.sector}` : ''}
              {' · Held by '}
              <span className="mono" style={{ color: 'var(--color-accent-2)', fontWeight: 700 }}>
                {activeNode.fundCount} schemes
              </span>
              {pinnedNodeId === activeNode.id ? ' (Pinned — click again to unpin)' : ''}
            </span>
          )
        ) : (
          <span>
            Schemes cluster around shared top holdings. Larger nodes = MF schemes; cyan/amber nodes = shared stocks (amber = 3+ schemes). Hover or click any node to inspect links.
          </span>
        )}
      </div>
    </div>
  );
}

export function MFOverlapAnalyzer({
  accountId = 'ALL',
  accounts = [],
  sips = [],
  initialTab,
  visibleTabs,
  pageTitle,
  pageSubtitle,
  hideKpiStrip = false,
}: MFOverlapAnalyzerProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { openQuickTrade } = useQuickTrade();
  const [sweepTarget, setSweepTarget] = useState<{
    sip: SIPItem;
    etf: { symbol: string; name: string; category?: string };
  } | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPair, setSelectedPair] = useState<any>(null);
  const [matrixVisualMode, setMatrixVisualMode] = useState<'chord' | 'network'>('chord');
  const [activeTab, setActiveTab] = useState<MFTabKey>(initialTab || 'matrix');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const activeGuideKey =
    activeTab === 'funds' ? 'mfSchemes'
      : activeTab === 'stocks' ? 'mfStocks'
      : activeTab === 'sectors' ? 'mfAllocation'
      : activeTab === 'mcap' ? 'mfMcap'
      : activeTab === 'factors' ? 'mfFactors'
      : activeTab === 'stress' ? 'mfStress'
      : activeTab === 'observations' ? 'mfObservations'
      : activeTab === 'smart_sip' ? 'mfDipCatcher'
      : activeTab === 'smart_swp' ? 'mfSwp'
      : 'mfOverlap';

  useRegisterSectionGuide(activeGuideKey);
  const [stockSearch, setStockSearch] = useState(() => searchParams.get('q') || '');

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setStockSearch(q);
    }
  }, [searchParams]);

  const navigateToStocks = (filterQuery?: string) => {
    if (!visibleTabs || visibleTabs.includes('stocks')) {
      if (filterQuery !== undefined) setStockSearch(filterQuery);
      setActiveTab('stocks');
      return;
    }
    navigate(filterQuery ? `/mf/stocks?q=${encodeURIComponent(filterQuery)}` : '/mf/stocks');
  };
  const [schemeSearch, setSchemeSearch] = useState('');
  const [schemeFilterMode, setSchemeFilterMode] = useState<'all' | 'sip' | 'legacy'>('all');
  const [expandedSchemeIds, setExpandedSchemeIds] = useState<Record<string, boolean>>({});
  const [showDirectOnly, setShowDirectOnly] = useState(false);
  const [expandedStockSchemes, setExpandedStockSchemes] = useState<Record<string, boolean>>({});
  const [isConsolidating, setIsConsolidating] = useState(false);
  const [consolidationResult, setConsolidationResult] = useState<string | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [conflictStock, setConflictStock] = useState<any | null>(null);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [sectorViewMode, setSectorViewMode] = useState<'unified' | 'delta' | 'direct' | 'mf'>('unified');
  const [expandedSectors, setExpandedSectors] = useState<Record<string, boolean>>({});
  const [selectedRiskProfile, setSelectedRiskProfile] = useState<'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE'>('MODERATE');
  const [expandedMcapTiers, setExpandedMcapTiers] = useState<Record<string, boolean>>({});
  const [expandedFactors, setExpandedFactors] = useState<Record<string, boolean>>({});
  const [obsFilter, setObsFilter] = useState<'all' | 'sip_overlap' | 'conflicts' | 'sector_style'>('all');
  const [expandedObsIds, setExpandedObsIds] = useState<Record<string, boolean>>({});

  // Smart SIP Dip-Catcher Engine State
  const [marketCondition, setMarketCondition] = useState<SmartSIPMarketCondition | null>(null);
  const [simDipYield, setSimDipYield] = useState<SimulateDipYieldResult['simulation'] | null>(null);
  const [smartSIPRules, setSmartSIPRules] = useState<any[]>([]);
  const [loadingSmartSIP, setLoadingSmartSIP] = useState(false);
  const [simMonthlyAmount, setSimMonthlyAmount] = useState<number>(10000);
  const [simHorizonYears, setSimHorizonYears] = useState<number>(5);
  const [simExpectedCagr, setSimExpectedCagr] = useState<number>(12.0);
  const [testDipScenario, setTestDipScenario] = useState<number | null>(null);
  const [executingRuleId, setExecutingRuleId] = useState<string | null>(null);
  const [dipExecFeedback, setDipExecFeedback] = useState<string | null>(null);
  const [showAddRuleForm, setShowAddRuleForm] = useState(false);
  const [newRuleSymbol, setNewRuleSymbol] = useState('NIFTYBEES');
  const [newRuleFundName, setNewRuleFundName] = useState('Nippon India Nifty 50 BeES ETF');
  const [newRuleDipPct, setNewRuleDipPct] = useState(2.0);
  const [newRuleLumpsum, setNewRuleLumpsum] = useState(5000);
  const [newRuleCap, setNewRuleCap] = useState(25000);

  // Smart SWP Cashflow Engine State
  const [swpResult, setSwpResult] = useState<SWPOptimizationResult | null>(null);
  const [swpPlans, setSwpPlans] = useState<any[]>([]);
  const [loadingSWP, setLoadingSWP] = useState(false);
  const [swpTargetCashflow, setSwpTargetCashflow] = useState<number>(50000);
  const [swpWithdrawalDay, setSwpWithdrawalDay] = useState<number>(5);
  const [swpExemptionUtilized, setSwpExemptionUtilized] = useState<number>(0);
  const [swpStrategy, setSwpStrategy] = useState<'TAX_MINIMIZED_FIFO' | 'PRO_RATA'>('TAX_MINIMIZED_FIFO');
  const [isExecutingSWP, setIsExecutingSWP] = useState(false);
  const [swpExecFeedback, setSwpExecFeedback] = useState<string | null>(null);
  const [showRegisterSWPModal, setShowRegisterSWPModal] = useState(false);
  const [swpPlanName, setSwpPlanName] = useState('Zero-Tax Retirement Cashflow');

  const handleConsolidate = async (pair: any) => {
    if (!pair) return;
    setIsConsolidating(true);
    setConsolidationResult(null);
    try {
      const res = await consolidateSchemes({
        source_fund_symbol: pair.fund_b_id || pair.fund_b_name,
        target_fund_symbol: pair.fund_a_id || pair.fund_a_name,
        source_fund_name: pair.fund_b_name,
        target_fund_name: pair.fund_a_name,
        redeem_all: true,
        redirect_sip: true,
        account_id: accountId
      });
      setConsolidationResult(res.message || 'Consolidation order routed successfully');
      setTimeout(() => setConsolidationResult(null), 6000);
    } catch (err: any) {
      setConsolidationResult('Failed to execute consolidation order: ' + (err.message || 'Unknown error'));
    } finally {
      setIsConsolidating(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchMFOverlapAnalysis(accountId);
      setData(res);
      if (res && res.pairwise_matrix && res.pairwise_matrix.length > 0) {
        const validPairs = res.pairwise_matrix.filter((p: any) => p.overlap_pct > 0 || p.common_stocks_count > 0);
        setSelectedPair(validPairs.length > 0 ? validPairs[0] : null);
      }
    } catch (err) {
      console.error('Error fetching MF overlap analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadSmartSIPData = async () => {
    setLoadingSmartSIP(true);
    try {
      const [cond, rulesRes] = await Promise.all([
        fetchSmartSIPMarketCondition(testDipScenario !== null ? testDipScenario : undefined),
        fetchSmartSIPRules()
      ]);
      setMarketCondition(cond);
      setSmartSIPRules(rulesRes?.rules || []);

      const simRes = await simulateSmartSIPDipYield({
        baseline_monthly_amount: simMonthlyAmount,
        tenure_years: simHorizonYears,
        expected_annual_return_pct: simExpectedCagr
      });
      setSimDipYield(simRes?.simulation || null);
    } catch (e) {
      console.warn('Error loading smart SIP data:', e);
    } finally {
      setLoadingSmartSIP(false);
    }
  };

  const isSmartSipOnly = Boolean(visibleTabs && visibleTabs.length === 1 && visibleTabs[0] === 'smart_sip');

  useEffect(() => {
    if (activeTab === 'smart_sip') {
      loadSmartSIPData();
    }
  }, [activeTab, testDipScenario]);

  useEffect(() => {
    if (activeTab === 'smart_sip' && simMonthlyAmount > 0) {
      const t = setTimeout(() => {
        simulateSmartSIPDipYield({
          baseline_monthly_amount: simMonthlyAmount,
          tenure_years: simHorizonYears,
          expected_annual_return_pct: simExpectedCagr
        }).then(res => {
          if (res?.simulation) setSimDipYield(res.simulation);
        }).catch(err => console.warn('Simulation update error:', err));
      }, 250);
      return () => clearTimeout(t);
    }
  }, [activeTab, simMonthlyAmount, simHorizonYears, simExpectedCagr]);

  // Seed baseline SIP simulator and default rule form from user's actual active SIPs
  useEffect(() => {
    const active = (sips || []).filter(
      (s) => (s.status || '').toUpperCase() !== 'PAUSED' && (s.status || '').toUpperCase() !== 'CANCELLED'
    );
    if (active.length > 0) {
      const totalMonthly = active.reduce((sum, s) => sum + (s.installment_amount ?? (s as any).installmentAmount ?? 0), 0);
      if (totalMonthly > 0) {
        setSimMonthlyAmount(Math.round(totalMonthly / 1000) * 1000 || 10000);
      }
      const first = active[0];
      const sym = (first.tradingsymbol || (first as any).symbol || '').toUpperCase();
      const fname = resolveSipFundDisplay(first).displayName || sym;
      if (sym) setNewRuleSymbol(sym);
      if (fname) setNewRuleFundName(fname);
    }
  }, [sips]);

  const handleExecuteDipBoost = async (rule: any) => {
    setExecutingRuleId(rule.rule_id);
    setDipExecFeedback(null);
    try {
      const multiplier = marketCondition?.active_multiplier || 1.20;
      const baseline = rule.dip_lumpsum_amount || 5000;
      const boosted = Math.round(baseline * multiplier);
      const res = await executeSmartSIPDipBoost({
        rule_id: rule.rule_id,
        tradingsymbol: rule.tradingsymbol,
        fund_name: rule.fund_name,
        baseline_amount: baseline,
        boost_multiplier: multiplier,
        boosted_amount: boosted,
        account_id: accountId
      });
      setDipExecFeedback(`✓ Opportunistic Dip Order Dispatched: ₹${boosted.toLocaleString('en-IN')} for ${rule.fund_name} (${res.order_status})`);
      const rulesRes = await fetchSmartSIPRules();
      setSmartSIPRules(rulesRes?.rules || []);
    } catch (e: any) {
      setDipExecFeedback(`Error executing dip top-up: ${e?.message || 'Failed'}`);
    } finally {
      setExecutingRuleId(null);
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await registerSmartSIPRule({
        tradingsymbol: newRuleSymbol,
        fund_name: newRuleFundName,
        dip_threshold_pct: newRuleDipPct,
        dip_lumpsum_amount: newRuleLumpsum,
        monthly_cap_amount: newRuleCap,
        account_id: accountId
      });
      setShowAddRuleForm(false);
      const rulesRes = await fetchSmartSIPRules();
      setSmartSIPRules(rulesRes?.rules || []);
    } catch (err: any) {
      notifyAppError(`Failed to add rule: ${err?.message}`);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await deleteSmartSIPRule(ruleId);
      const rulesRes = await fetchSmartSIPRules();
      setSmartSIPRules(rulesRes?.rules || []);
    } catch (err: any) {
      console.warn('Failed to delete rule:', err);
    }
  };

  const loadSWPData = async () => {
    setLoadingSWP(true);
    try {
      const [opt, plansRes] = await Promise.all([
        optimizeSWPSchedule({
          monthly_target_cashflow: swpTargetCashflow,
          withdrawal_day: swpWithdrawalDay,
          annual_exemption_utilized: swpExemptionUtilized,
          priority_strategy: swpStrategy,
          account_id: accountId
        }),
        fetchSWPPlans()
      ]);
      setSwpResult(opt);
      setSwpPlans(plansRes?.plans || []);
    } catch (e) {
      console.warn('Error loading SWP data:', e);
    } finally {
      setLoadingSWP(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'smart_swp') {
      loadSWPData();
    }
  }, [activeTab, swpTargetCashflow, swpWithdrawalDay, swpExemptionUtilized, swpStrategy]);

  const handleRegisterSWP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swpResult) return;
    try {
      await registerSWPPlan({
        plan_name: swpPlanName,
        monthly_target_cashflow: swpTargetCashflow,
        withdrawal_day: swpWithdrawalDay,
        priority_strategy: swpStrategy,
        annual_exemption_utilized: swpExemptionUtilized,
        allocations: swpResult.allocations,
        account_id: accountId
      });
      setShowRegisterSWPModal(false);
      setSwpExecFeedback(`✓ SWP Plan '${swpPlanName}' armed for ₹${swpTargetCashflow.toLocaleString('en-IN')}/mo on ${swpWithdrawalDay}th.`);
      const res = await fetchSWPPlans();
      setSwpPlans(res?.plans || []);
    } catch (err: any) {
      notifyAppError(`Failed to register SWP plan: ${err?.message}`);
    }
  };

  const handleExecuteSWPHarvest = async (planId?: string) => {
    if (!swpResult || isExecutingSWP) return;
    setIsExecutingSWP(true);
    setSwpExecFeedback(null);
    try {
      const res = await executeSWPStep({
        plan_id: planId || swpPlans[0]?.plan_id || 'SWP-PLAN-001',
        monthly_amount: swpTargetCashflow,
        allocations: swpResult.allocations,
        account_id: accountId
      });
      setSwpExecFeedback(`✓ Immediate Monthly Harvest Executed: ₹${swpTargetCashflow.toLocaleString('en-IN')} redeemed across ${res.orders?.length || 1} tax-sheltered schemes.`);
      const plansRes = await fetchSWPPlans();
      setSwpPlans(plansRes?.plans || []);
    } catch (e: any) {
      setSwpExecFeedback(`Error executing SWP harvest: ${e?.message || 'Failed'}`);
    } finally {
      setIsExecutingSWP(false);
    }
  };

  const handleDeleteSWPPlan = async (planId: string) => {
    try {
      await deleteSWPPlan(planId);
      const res = await fetchSWPPlans();
      setSwpPlans(res?.plans || []);
    } catch (e: any) {
      console.warn('Failed to delete SWP plan:', e);
    }
  };

  useEffect(() => {
    if (isSmartSipOnly) {
      setLoading(false);
      return;
    }
    loadData();
  }, [accountId, isSmartSipOnly]);

  if (!isSmartSipOnly && loading) {
    return (
      <div className="mf-overlap-card" style={{ padding: '32px', textAlign: 'center' }}>
        <RefreshCw className="spin" size={24} style={{ color: 'var(--color-accent)', margin: '0 auto 12px' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Deconstructing mutual fund portfolios & calculating constituent overlap…
        </div>
      </div>
    );
  }

  if (!isSmartSipOnly && (!data || !data.funds || data.funds.length === 0)) {
    return (
      <div className="mf-overlap-card" style={{ padding: '32px', textAlign: 'center' }}>
        <Layers size={32} style={{ color: 'var(--text-muted)', margin: '0 auto 12px', opacity: 0.5 }} />
        <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px' }}>No Mutual Funds in Portfolio</h4>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Connect mutual fund folios or add schemes to analyze underlying stock overlap and portfolio duplication.
        </p>
      </div>
    );
  }

  const {
    funds = [], pairwise_matrix = [], overlap_index = 0, overlap_rating = 'OPTIMAL',
    underlying_stocks = [], underlying_sectors = [], unified_sectors = [],
    sector_rebalancing_blueprint = null, market_cap_distribution = null,
    factor_attribution = null,
    observations = [], optimization_suggestions = [], total_mf_value = 0,
    unique_stocks_count = 0
  } = data || {};

  const getRatingBadge = (rating: string) => {
    switch (rating) {
      case 'CONCURRENT_SIP_DUPLICATION':
        return { text: 'DUAL SIP DUPLICATION', color: 'var(--loss-red)', bg: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.28)' };
      case 'PASSIVE_PORTFOLIO_OVERLAP':
        return { text: 'PASSIVE OVERLAP (NO DUAL SIP)', color: 'var(--accent-cyan)', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.28)' };
      case 'HIGH_DUPLICATION':
        return { text: 'HIGH DUPLICATION', color: 'var(--loss-red)', bg: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.28)' };
      case 'MODERATE_OVERLAP':
      case 'MODERATE_SIP_OVERLAP':
        return { text: 'MODERATE OVERLAP', color: 'var(--color-accent-2)', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.28)' };
      default:
        return { text: 'OPTIMAL DIVERSIFICATION', color: 'var(--profit-green)', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.28)' };
    }
  };

  const badgeStyle = getRatingBadge(overlap_rating);

  // Filter underlying stocks
  const filteredStocks = underlying_stocks.filter((s: any) => {
    const matchesSearch = s.symbol.toLowerCase().includes(stockSearch.toLowerCase()) ||
      s.name.toLowerCase().includes(stockSearch.toLowerCase()) ||
      s.sector.toLowerCase().includes(stockSearch.toLowerCase());
    const matchesDirect = showDirectOnly ? s.has_direct_overlap : true;
    return matchesSearch && matchesDirect;
  });

  // Filter pairwise matrix to ONLY show overlapping pairs (>0% overlap)
  const overlappingPairs = (pairwise_matrix || []).filter((pair: any) => pair.overlap_pct > 0 || pair.common_stocks_count > 0);

  return (
    <div className="mf-overlap-card">
      {/* ── Header & KPI Strip ── */}
      <div className="mf-overlap-header">
        <div className="mf-header-help-corner">
          <SectionHelpButton
            guideKey={activeGuideKey}
            title={(SECTION_HELP_DATA[activeGuideKey] || SECTION_HELP_DATA.mfOverlap).title}
          />
        </div>
        <div className="mf-header-title-stack">
          <h3 className="mf-header-title">
            {pageTitle || 'MF Overlap & Underlying Composition Analyzer'}
          </h3>
          <div className="mf-header-desc-row">
            <span className="mf-header-desc">
              {pageSubtitle || 'Look-through duplication, cross-asset concentration, and active SIP cash-flow drag.'}
            </span>
          </div>
        </div>

        {!hideKpiStrip && (
        <div className="mf-kpi-strip">
          <div className="mf-kpi-box">
            <div className="kpi-label">Overlap Index</div>
            <div className="kpi-val mono" style={{ color: badgeStyle.color }}>
              {overlap_index}%
            </div>
            <span className="badge" style={{ background: badgeStyle.bg, color: badgeStyle.color, border: `1px solid ${badgeStyle.border}` }}>
              {badgeStyle.text}
            </span>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Analyzed Schemes</div>
            <div className="kpi-val mono" style={{ color: 'var(--color-accent)' }}>
              {funds.length}
            </div>
            <div className="kpi-sub mono">{formatCurrency(total_mf_value)}</div>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Active SIP Discipline</div>
            <div className="kpi-val mono" style={{
              color: (data.concurrent_sip_conflicts_count ?? 0) > 0 ? 'var(--loss-red)' : 'var(--profit-green)'
            }}>
              {(data.concurrent_sip_conflicts_count ?? 0) > 0
                ? `${data.concurrent_sip_conflicts_count} Dual Inflows`
                : 'Clean Inflows'}
            </div>
            <div className="kpi-sub">
              {data.active_sips_funds_count ?? 0} active SIPs · {data.legacy_funds_count ?? 0} legacy
            </div>
          </div>

          <div className="mf-kpi-box">
            <div className="kpi-label">Underlying Stocks</div>
            <div className="kpi-val mono" style={{ color: 'var(--text-primary)' }}>
              {unique_stocks_count}
            </div>
            <div className="kpi-sub">Across all connected folios</div>
          </div>
        </div>
        )}
      </div>

      {/* ── Navigation Tabs ── */}
      {(!visibleTabs || visibleTabs.length > 1) && (
      <div className="mf-overlap-tabs" role="tablist" aria-label="Mutual Fund Analysis Modes">
        {(!visibleTabs || visibleTabs.includes('matrix')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'matrix'}
          className={`mf-tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
          onClick={() => setActiveTab('matrix')}
        >
          <Layers size={14} aria-hidden="true" /> Overlapping Pairs ({overlappingPairs.length})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('funds')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'funds'}
          className={`mf-tab-btn ${activeTab === 'funds' ? 'active' : ''}`}
          onClick={() => setActiveTab('funds')}
        >
          <Briefcase size={14} aria-hidden="true" /> Holding Scheme Profiles ({funds.length})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('stocks')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stocks'}
          className={`mf-tab-btn ${activeTab === 'stocks' ? 'active' : ''}`}
          onClick={() => setActiveTab('stocks')}
        >
          <TrendingUp size={14} aria-hidden="true" /> Underlying Stock Exposure ({underlying_stocks.length})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('sectors')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sectors'}
          className={`mf-tab-btn ${activeTab === 'sectors' ? 'active' : ''}`}
          onClick={() => setActiveTab('sectors')}
        >
          <PieChart size={14} aria-hidden="true" /> Underlying Sector Mix ({underlying_sectors.length})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('mcap')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mcap'}
          className={`mf-tab-btn ${activeTab === 'mcap' ? 'active' : ''}`}
          onClick={() => setActiveTab('mcap')}
        >
          <BarChart2 size={14} aria-hidden="true" /> Market-Cap Drift ({market_cap_distribution?.tiers?.length || 3})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('factors')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'factors'}
          className={`mf-tab-btn ${activeTab === 'factors' ? 'active' : ''}`}
          onClick={() => setActiveTab('factors')}
        >
          <Sliders size={14} aria-hidden="true" /> Factor Radar ({factor_attribution?.factors?.length || 5})
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('stress')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stress'}
          className={`mf-tab-btn ${activeTab === 'stress' ? 'active' : ''}`}
          onClick={() => setActiveTab('stress')}
        >
          <ShieldAlert size={14} aria-hidden="true" /> Crisis Simulator
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('smart_sip')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'smart_sip'}
          className={`mf-tab-btn ${activeTab === 'smart_sip' ? 'active' : ''}`}
          onClick={() => setActiveTab('smart_sip')}
        >
          <Activity size={14} aria-hidden="true" /> Smart SIP Dip-Catcher {marketCondition?.is_dip_active ? <span className="mf-dip-badge">ACTIVE</span> : null}
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('smart_swp')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'smart_swp'}
          className={`mf-tab-btn ${activeTab === 'smart_swp' ? 'active' : ''}`}
          onClick={() => setActiveTab('smart_swp')}
        >
          <ArrowDownRight size={14} aria-hidden="true" /> Smart SWP Cashflow
        </button>
        )}
        {(!visibleTabs || visibleTabs.includes('observations')) && (
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'observations'}
          className={`mf-tab-btn ${activeTab === 'observations' ? 'active' : ''}`}
          onClick={() => setActiveTab('observations')}
        >
          <Activity size={14} aria-hidden="true" /> Diagnostic Observations ({observations.length})
        </button>
        )}
      </div>
      )}

      {/* ── TAB 1: PAIRWISE OVERLAP MATRIX & INSPECTOR ── */}
      {activeTab === 'matrix' && (
        <div className="mf-tab-content">
          {funds.length < 2 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              You currently hold 1 mutual fund. Add at least 2 funds to compute pairwise portfolio overlap matrices.
            </div>
          ) : overlappingPairs.length === 0 ? (
            <div style={{ padding: '36px 24px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '12px', margin: '12px 0' }}>
              <CheckCircle2 size={32} color="var(--profit-green)" style={{ margin: '0 auto 10px' }} />
              <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px', fontSize: '15px' }}>Zero Stock Overlap Detected</h4>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '520px', margin: '0 auto', lineHeight: 1.5 }}>
                All mutual funds held in this portfolio invest in completely distinct companies with 0% duplication. Your portfolio achieves optimal multi-asset diversification without redundant management fees.
              </p>
            </div>
          ) : (
            <>
              {/* Visual Overlap Explorer (#13 Chord Matrix & #14 Scheme-to-Stock Force Network) */}
              <div className="mf-visual-explorer">
                <div className="mf-visual-explorer-header">
                  <div>
                    <div className="mf-visual-explorer-title">Visual Overlap Topology</div>
                    <div className="mf-visual-explorer-sub">
                      {matrixVisualMode === 'chord'
                        ? 'Pairwise constituent overlap % across schemes (red ribbons = active dual SIP)'
                        : 'Force-directed clustering of schemes around shared top equity holdings'}
                    </div>
                  </div>
                  <div className="mf-viz-toggle" role="tablist" aria-label="Overlap Visualization Mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={matrixVisualMode === 'chord'}
                      className={`mf-viz-toggle-btn ${matrixVisualMode === 'chord' ? 'active' : ''}`}
                      onClick={() => setMatrixVisualMode('chord')}
                    >
                      <CircleDot size={13} aria-hidden="true" /> Chord Matrix
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={matrixVisualMode === 'network'}
                      className={`mf-viz-toggle-btn ${matrixVisualMode === 'network' ? 'active' : ''}`}
                      onClick={() => setMatrixVisualMode('network')}
                    >
                      <Share2 size={13} aria-hidden="true" /> Stock Network
                    </button>
                  </div>
                </div>

                {matrixVisualMode === 'chord' ? (
                  <OverlapChordDiagram
                    funds={funds}
                    overlappingPairs={overlappingPairs}
                    selectedPair={selectedPair}
                    onSelectPair={setSelectedPair}
                  />
                ) : (
                  <SchemeStockForceNetwork
                    funds={funds}
                    overlappingPairs={overlappingPairs}
                    underlyingStocks={underlying_stocks}
                  />
                )}
              </div>

              <div className="pairwise-layout">
              {/* Overlap Pairs List */}
              <div className="pairs-list-col">
                <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '10px', fontWeight: 700 }}>
                  Overlapping Fund Pairs ({overlappingPairs.length})
                </div>
                <div className="pairs-container">
                  {overlappingPairs.map((pair: any, idx: number) => {
                    const isSelected = selectedPair && selectedPair.fund_a_id === pair.fund_a_id && selectedPair.fund_b_id === pair.fund_b_id;
                    const isConcurrent = Boolean(pair.is_concurrent_sip);
                    const isSingleSip = pair.inflow_classification === 'SINGLE_ACTIVE_SIP';
                    const getOwnerTag = (accId?: string) => {
                      if (!accId || accId === 'default' || accId === 'ALL') return null;
                      const acc = accounts.find((a) => a.id === accId || a.account_id === accId);
                      return acc?.label || accId;
                    };
                    const ownerA = getOwnerTag(pair.fund_a_account_id);
                    const ownerB = getOwnerTag(pair.fund_b_account_id);

                    return (
                      <button
                        type="button"
                        key={idx}
                        className={`pair-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedPair(pair)}
                      >
                        <div className="pair-card-header">
                          <span className={`pair-pct mono ${isConcurrent ? (pair.overlap_pct > 40 ? 'is-critical' : 'is-warn') : (pair.overlap_pct > 40 ? 'is-warn' : '')}`}>
                            {pair.overlap_pct}%
                          </span>
                          <div className="pair-badges-wrap">
                            {isConcurrent ? (
                              <span className="badge badge-sip-concurrent">
                                <Zap size={10} aria-hidden="true" /> Dual SIP
                              </span>
                            ) : isSingleSip ? (
                              <span className="badge badge-sip-single">
                                <CheckCircle2 size={10} aria-hidden="true" /> 1 Active SIP
                              </span>
                            ) : (
                              <span className="badge badge-sip-passive">
                                <Clock size={10} aria-hidden="true" /> Passive
                              </span>
                            )}
                            <span className="badge pair-shared-badge">
                              {pair.common_stocks_count} shared
                            </span>
                          </div>
                        </div>

                        <div className="pair-fund-names">
                          <div className="p-name">
                            <span className="fund-name-txt" title={pair.fund_a_name}>{pair.fund_a_name}</span>
                            <div className="p-meta-tags">
                              {ownerA && <span className="owner-pill" title={`Account: ${ownerA}`}>{ownerA}</span>}
                              {pair.fund_a_has_sip && <span className="sip-badge mono">SIP</span>}
                            </div>
                          </div>
                          <div className="p-name">
                            <span className="fund-name-txt" title={pair.fund_b_name}>{pair.fund_b_name}</span>
                            <div className="p-meta-tags">
                              {ownerB && <span className="owner-pill" title={`Account: ${ownerB}`}>{ownerB}</span>}
                              {pair.fund_b_has_sip && <span className="sip-badge mono">SIP</span>}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Pair Deep Dive Inspector */}
              <div className="pair-inspector-col">
                {selectedPair ? (
                  <div className="inspector-panel">
                    <div className="inspector-header">
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-accent-2)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700 }}>
                          Pairwise Portfolio Deep Dive
                        </div>
                        <h4 style={{ color: 'var(--text-primary)', marginTop: '4px', fontSize: '14.5px', lineHeight: 1.4 }}>
                          <span>{selectedPair.fund_a_name}</span>
                          {selectedPair.fund_a_symbol && <span className="mono" style={{ fontSize: '11px', color: 'var(--color-accent-2)', marginLeft: '6px', background: 'oklch(83% 0.095 62 / 0.1)', padding: '1px 5px', borderRadius: '4px' }}>{selectedPair.fund_a_symbol}</span>}
                          <span style={{ color: 'var(--color-accent)', margin: '0 8px' }}>vs</span>
                          <span>{selectedPair.fund_b_name}</span>
                          {selectedPair.fund_b_symbol && <span className="mono" style={{ fontSize: '11px', color: 'var(--color-accent-2)', marginLeft: '6px', background: 'oklch(83% 0.095 62 / 0.1)', padding: '1px 5px', borderRadius: '4px' }}>{selectedPair.fund_b_symbol}</span>}
                        </h4>
                      </div>
                      <div className="inspector-score mono">
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Overlap:</span>
                        <strong style={{
                          fontSize: '18px',
                          color: selectedPair.is_concurrent_sip && selectedPair.overlap_pct > 40
                            ? 'var(--loss-red)'
                            : 'var(--color-accent-2)'
                        }}>
                          {selectedPair.overlap_pct}%
                        </strong>
                      </div>
                    </div>

                    {/* Smart Context-Aware Inflow & Overlap Guidance */}
                    {selectedPair.is_concurrent_sip ? (
                      <div className="overlap-alert-banner">
                        <AlertTriangle size={16} color="var(--loss-red)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', flex: 1 }}>
                          <strong style={{ color: 'var(--loss-red)' }}>Active Concurrent SIP Inflow Warning:</strong>{' '}
                          You have active recurring SIP commitments running simultaneously in both funds ({selectedPair.inflow_summary}).
                          With {selectedPair.overlap_pct}% constituent overlap across {selectedPair.common_stocks_count} common stocks, fresh capital is actively duplicating stock exposure and paying dual ongoing management fee drag on new investments.
                          <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn-primary mf-consolidate-cta"
                              onClick={() => handleConsolidate(selectedPair)}
                              disabled={isConsolidating}
                            >
                              <Zap size={13} />
                              <span>{isConsolidating ? 'Routing Consolidation Orders…' : `1-Click Consolidate: Redirect SIPs into ${selectedPair.fund_a_name.split(' - ')[0]}`}</span>
                            </button>
                            {consolidationResult && (
                              <span className="mono" style={{ fontSize: '12px', color: 'var(--profit-green)', fontWeight: 600 }}>
                                ✓ {consolidationResult}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="overlap-passive-banner">
                        <Info size={16} color="var(--accent-cyan)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', flex: 1 }}>
                          <strong style={{ color: 'var(--accent-cyan)' }}>Passive Portfolio Overlap · Clean Inflow Discipline:</strong>{' '}
                          These two funds share {selectedPair.overlap_pct}% constituent overlap ({selectedPair.common_stocks_count} common stocks). However, you are <strong>not investing in both concurrently</strong>. {selectedPair.inflow_summary}
                          <div style={{ marginTop: '5px', color: 'var(--text-muted)', fontSize: '12px', lineHeight: 1.45 }}>
                            Management fees (TER) are only deducted from each fund's existing AUM balance - you are <em>not paying duplicate fees on incoming capital</em>. No immediate rebalancing is required unless you wish to consolidate legacy units for administrative convenience.
                          </div>
                          <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ fontSize: '12px', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                              onClick={() => handleConsolidate(selectedPair)}
                              disabled={isConsolidating}
                              title="Consolidate legacy units into primary fund"
                            >
                              <Layers size={12} />
                              <span>{isConsolidating ? 'Routing Orders…' : `Consolidate Legacy Units into ${selectedPair.fund_a_name.split(' - ')[0]}`}</span>
                            </button>
                            {consolidationResult && (
                              <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)', fontWeight: 600 }}>
                                ✓ {consolidationResult}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div style={{ marginTop: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Shared Underlying Stock Holdings ({selectedPair.shared_holdings.length})
                        </span>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Sorted by overlapping weight
                        </span>
                      </div>

                      <div className="shared-table-wrapper">
                        <table className="standard-table">
                          <thead>
                            <tr>
                              <th>Stock Constituent</th>
                              <th>Sector</th>
                              <th className="right-align" title="Weight in Fund A">Fund A Wt</th>
                              <th className="right-align" title="Weight in Fund B">Fund B Wt</th>
                              <th className="right-align" title="Shared Overlap Weight">Overlap Wt</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedPair.shared_holdings.length === 0 ? (
                              <tr>
                                <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                                  No overlapping stocks found between these two schemes.
                                </td>
                              </tr>
                            ) : (
                              selectedPair.shared_holdings.map((sh: any, i: number) => (
                                <tr key={i}>
                                  <td>
                                    <div className="shared-stock-name" title={sh.name}>{sh.name}</div>
                                    <div className="mono shared-stock-sym">{sh.symbol}</div>
                                  </td>
                                  <td>
                                    <span className="badge" style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>{sh.sector}</span>
                                  </td>
                                  <td className="mono right-align">{sh.weight_fund_a}%</td>
                                  <td className="mono right-align">{sh.weight_fund_b}%</td>
                                  <td className="mono right-align overlap-highlight">
                                    {sh.overlap_weight}%
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Select a fund pair from the left list to inspect shared stock holdings.
                  </div>
                )}
              </div>
            </div>
            </>
          )}
        </div>
      )}

      {/* ── TAB: HOLDING SCHEME PROFILES ── */}
      {activeTab === 'funds' && (
        <div className="mf-tab-content">
          <div className="scheme-toolbar-row">
            <div className="scheme-search-wrap">
              <input
                type="text"
                className="scheme-search-input"
                placeholder="Filter schemes by name, ISIN, or category..."
                value={schemeSearch}
                onChange={(e) => setSchemeSearch(e.target.value)}
              />
            </div>
            <div className="scheme-filter-pills">
              <button
                type="button"
                className={`scheme-filter-btn ${schemeFilterMode === 'all' ? 'active' : ''}`}
                onClick={() => setSchemeFilterMode('all')}
              >
                All ({funds.length})
              </button>
              <button
                type="button"
                className={`scheme-filter-btn ${schemeFilterMode === 'sip' ? 'active' : ''}`}
                onClick={() => setSchemeFilterMode('sip')}
              >
                Active SIP
              </button>
              <button
                type="button"
                className={`scheme-filter-btn ${schemeFilterMode === 'legacy' ? 'active' : ''}`}
                onClick={() => setSchemeFilterMode('legacy')}
              >
                Legacy
              </button>
            </div>
          </div>

          <div className="scheme-profiles-grid">
            {funds
              .filter((fund: any) => {
                if (schemeFilterMode === 'sip' && !fund.has_active_sip) return false;
                if (schemeFilterMode === 'legacy' && fund.has_active_sip) return false;
                if (!schemeSearch.trim()) return true;
                const q = schemeSearch.toLowerCase();
                return (
                  String(fund.name || '').toLowerCase().includes(q) ||
                  String(fund.symbol || '').toLowerCase().includes(q) ||
                  String(fund.category || '').toLowerCase().includes(q)
                );
              })
              .map((fund: any) => {
              const cardKey = String(fund.id || fund.symbol || fund.name);
              const holdingsList = fund.holdings || [];
              const isExpanded = !!expandedSchemeIds[cardKey];
              const visibleHoldings = isExpanded ? holdingsList : holdingsList.slice(0, 5);
              const hiddenCount = Math.max(0, holdingsList.length - 5);
              const isUnmapped = holdingsList.length === 0 && String(fund.category || '').toLowerCase().includes('unmapped');
              const acc = accounts.find((a) => a.id === fund.account_id || a.account_id === fund.account_id);
              const ownerLabel = acc?.label || (fund.account_id && fund.account_id !== 'default' ? fund.account_id : null);
              const maxWt = holdingsList.length > 0 ? Math.max(...holdingsList.map((h: any) => Number(h.weight) || 0), 1) : 1;

              return (
                <div key={cardKey} className="scheme-profile-card">
                  <div className="scheme-profile-head">
                    <div className="scheme-profile-title-row">
                      <InstrumentLogo symbol={fund.symbol || fund.name} name={fund.name} type="mf" size={26} />
                      <h4 className="scheme-profile-title" title={fund.name}>{fund.name}</h4>
                      {fund.has_active_sip && (
                        <span className="sip-badge mono">SIP</span>
                      )}
                    </div>
                    <div className="scheme-profile-meta-row">
                      <span className="scheme-profile-isin mono">
                        {fund.symbol}{ownerLabel ? ` · ${ownerLabel}` : ''}
                      </span>
                      <span className={`scheme-profile-category ${isUnmapped ? 'is-unmapped' : ''}`} title={fund.category}>
                        {isUnmapped ? 'No Factsheet Disclosure' : fund.category}
                      </span>
                    </div>
                  </div>

                  <div className="scheme-profile-metrics">
                    <div>
                      <span className="scheme-metric-lbl">Corpus Value</span>
                      <div className="scheme-profile-val mono">{formatCurrency(fund.value)}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="scheme-metric-lbl">MF Share</span>
                      <div className="scheme-profile-weight mono">{fund.weight_pct}%</div>
                    </div>
                  </div>

                  <div className="scheme-top-holdings-block">
                    {holdingsList.length > 0 ? (
                      <>
                        <div className="scheme-top-holdings-header">
                          <span className="scheme-top-holdings-title">Top Holdings ({holdingsList.length})</span>
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className="scheme-expand-btn mono"
                              onClick={() => setExpandedSchemeIds(prev => ({ ...prev, [cardKey]: !prev[cardKey] }))}
                            >
                              {isExpanded ? 'Show top 5' : `View all ${holdingsList.length}`}
                            </button>
                          )}
                        </div>
                        <div className="scheme-holdings-bars">
                          {visibleHoldings.map((h: any, hIdx: number) => {
                            const pct = Number(h.weight) || 0;
                            const barWidth = Math.min(100, (pct / maxWt) * 100);
                            return (
                              <div key={hIdx} className="scheme-holding-row" title={`${h.name || h.symbol} (${h.sector || 'Equity'})`}>
                                <div className="scheme-holding-label-col">
                                  <span className="scheme-holding-name">{h.name || h.symbol}</span>
                                  <div className="scheme-holding-track">
                                    <div className="scheme-holding-fill" style={{ width: `${barWidth}%` }} />
                                  </div>
                                </div>
                                <span className="scheme-holding-wt mono">{pct.toFixed(2)}%</span>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="scheme-unmapped-note">
                        AMC monthly portfolio disclosure not available for this scheme.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 2: UNDERLYING STOCK EXPOSURE BREAKDOWN ── */}
      {activeTab === 'stocks' && (
        <div className="mf-tab-content">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                type="text"
                placeholder="Search underlying stocks or sectors…"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                className="table-filter-input"
                style={{
                  background: 'var(--color-paper-2)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '7px 12px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  width: '260px'
                }}
              />
              <button
                type="button"
                onClick={() => setShowDirectOnly(!showDirectOnly)}
                className={`btn-secondary ${showDirectOnly ? 'active' : ''}`}
                style={{ fontSize: '11px', padding: '6px 10px', borderColor: showDirectOnly ? 'var(--color-accent-2)' : 'inherit' }}
              >
                <Filter size={12} /> {showDirectOnly ? 'Showing Direct Equity Overlaps' : 'Filter Direct Overlaps'}
              </button>
            </div>

            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Showing {filteredStocks.length} of {underlying_stocks.length} underlying assets
            </div>
          </div>

          <div className="table-wrapper">
            <table className="standard-table">
              <thead>
                <tr>
                  <th>Stock Constituent</th>
                  <th>Industry / Sector</th>
                  <th>Holding Scheme Details</th>
                  <th className="right-align">Effective MF Value</th>
                  <th className="right-align">Weight in MF Corpus</th>
                  <th className="right-align">Direct Equity Value</th>
                  <th className="right-align">True Combined Exposure</th>
                </tr>
              </thead>
              <tbody>
                {filteredStocks.map((stock: any, idx: number) => {
                  const isExpanded = !!expandedStockSchemes[stock.symbol];
                  const holdingFunds = stock.holding_funds || [];
                  const visibleSchemes = isExpanded ? holdingFunds : holdingFunds.slice(0, 2);

                  return (
                    <tr key={stock.symbol || idx}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>{stock.name}</strong>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{stock.symbol}</div>
                          </div>
                          {stock.has_direct_overlap && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span className="badge" style={{ background: 'oklch(83% 0.095 62 / 0.14)', color: 'var(--color-accent-2)', borderColor: 'var(--color-accent-2)', fontSize: '11px' }} title="Also held in Direct Equity Demat portfolio">
                                Direct + MF
                              </span>
                              <button
                                type="button"
                                className="mf-conflict-resolve-pill"
                                title="Resolve cross-asset direct equity vs mutual fund conflict"
                                onClick={() => {
                                  setConflictStock(stock);
                                  setIsConflictModalOpen(true);
                                }}
                              >
                                <Scale size={11} />
                                <span>Resolve</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                          <span className="badge" style={{ fontSize: '11px' }}>{stock.sector}</span>
                          {stock.market_cap_tier && (
                            <span className={`mcap-pill ${stock.market_cap_tier.toLowerCase()}`}>
                              {stock.market_cap_tier === 'LARGE_CAP' ? 'Large Cap' : (stock.market_cap_tier === 'MID_CAP' ? 'Mid Cap' : 'Small Cap')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="scheme-details-cell">
                        {holdingFunds.length === 0 ? (
                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>-</span>
                        ) : (
                          <div className="scheme-chips-container">
                            {visibleSchemes.map((hf: any, sIdx: number) => (
                              <div key={sIdx} className="scheme-detail-chip">
                                <span className="scheme-chip-name" title={hf.fund_name}>{hf.fund_name}</span>
                                <div className="scheme-chip-meta">
                                  <span className="scheme-chip-weight mono">{hf.fund_weight}%</span>
                                  <span className="scheme-chip-amt mono">({formatCurrency(hf.allocated_value)})</span>
                                </div>
                              </div>
                            ))}
                            {holdingFunds.length > 2 && (
                              <button
                                type="button"
                                className="scheme-more-toggle-btn"
                                onClick={() => {
                                  setExpandedStockSchemes(prev => ({
                                    ...prev,
                                    [stock.symbol]: !prev[stock.symbol]
                                  }));
                                }}
                              >
                                {isExpanded ? 'Show less ▴' : `+${holdingFunds.length - 2} more schemes ▾`}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="mono right-align" style={{ fontWeight: 700 }}>
                        {formatCurrency(stock.mf_exposure_val)}
                      </td>
                      <td className="right-align" style={{ width: '150px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                          <div className="progress-bg" style={{ width: '60px', height: '6px', background: 'var(--color-shade)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${Math.min(100, stock.mf_weight_pct * 8)}%`,
                                height: '100%',
                                background: stock.mf_weight_pct > 6 ? 'var(--color-accent-2)' : 'var(--color-accent)'
                              }}
                            />
                          </div>
                          <span className="mono" style={{ fontSize: '11px', fontWeight: 600 }}>{stock.mf_weight_pct}%</span>
                        </div>
                      </td>
                      <td className="mono right-align" style={{ color: stock.direct_stock_val > 0 ? 'var(--color-accent-2)' : 'var(--text-muted)' }}>
                        {stock.direct_stock_val > 0 ? formatCurrency(stock.direct_stock_val) : '-'}
                      </td>
                      <td className="mono right-align" style={{
                        color: stock.has_direct_overlap ? 'var(--color-accent)' : 'var(--text-primary)',
                        fontWeight: stock.has_direct_overlap ? 800 : 500
                      }}>
                        {formatCurrency(stock.combined_total_val)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 3: UNIFIED RISK & SECTOR ATTRIBUTION RADAR ── */}
      {activeTab === 'sectors' && (
        <div className="mf-tab-content">
          {/* Sub-header & View Mode Switcher */}
          <div className="sector-sieve-header">
            <div className="sector-sieve-intro">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Compass size={16} color="var(--color-accent)" />
                <h3 className="sector-sieve-title">Unified Sector Sieve &amp; Attribution Radar</h3>
              </div>
              <p className="sector-sieve-desc">
                True look-through sector exposure combining direct Demat equities and underlying mutual fund constituents against NIFTY 50 benchmark weights.
              </p>
            </div>

            <div className="sector-view-controls">
              <div className="sector-pill-selector">
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'unified' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('unified')}
                >
                  <Layers size={12} />
                  <span>Consolidated</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'delta' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('delta')}
                >
                  <Target size={12} />
                  <span>Active Risk (&plusmn;&Delta;)</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'direct' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('direct')}
                >
                  <span>Direct Demat</span>
                </button>
                <button
                  type="button"
                  className={`sector-mode-btn ${sectorViewMode === 'mf' ? 'active' : ''}`}
                  onClick={() => setSectorViewMode('mf')}
                >
                  <span>Mutual Funds</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sector Diversification Blueprint Banner */}
          {sector_rebalancing_blueprint?.suggested_reallocations?.length > 0 && (
            <div className="sector-blueprint-card">
              <div className="blueprint-header-row">
                <div className="blueprint-title-stack">
                  <span className="blueprint-pill">
                    <Activity size={11} /> SECTOR REBALANCING BLUEPRINT
                  </span>
                  <strong className="blueprint-heading">
                    Overweight {sector_rebalancing_blueprint.top_overweight_sector} Detected
                  </strong>
                </div>
                <button
                  type="button"
                  className="blueprint-action-btn"
                  onClick={() => navigateToStocks(sector_rebalancing_blueprint.top_overweight_sector)}
                >
                  <Filter size={12} />
                  <span>Filter {sector_rebalancing_blueprint.top_overweight_sector} in Stock Holdings</span>
                </button>
              </div>
              <p className="blueprint-rationale">
                {sector_rebalancing_blueprint.suggested_reallocations[0].rationale}
              </p>
            </div>
          )}

          {/* Sector Attribution Grid */}
          <div className="sector-attribution-grid">
            {(unified_sectors || underlying_sectors || []).map((sec: any, idx: number) => {
              const status = sec.risk_status || (sec.weight_pct > 25.0 ? 'OVERWEIGHT' : 'BALANCED');
              const isExpanded = !!expandedSectors[sec.sector];

              const combinedVal = sec.combined_value ?? sec.value ?? 0;
              const directVal = sec.direct_value ?? 0;
              const mfVal = sec.mf_value ?? sec.value ?? 0;
              const combinedWt = sec.combined_weight_pct ?? sec.weight_pct ?? 0;
              const benchWt = sec.benchmark_weight_pct ?? 4.0;
              const activeDelta = sec.active_weight_pct ?? (combinedWt - benchWt);

              return (
                <div key={idx} className={`sector-attr-card ${status.toLowerCase()}`}>
                  {/* Card Header */}
                  <div className="sector-attr-header">
                    <div className="sector-name-row">
                      <span className="sector-title">{sec.sector}</span>
                      <span className={`sector-risk-badge ${status.toLowerCase()}`}>
                        {status}
                      </span>
                    </div>

                    <div className="sector-main-metric mono">
                      {sectorViewMode === 'unified' && (
                        <>
                          <span className="metric-primary">{combinedWt}%</span>
                          <span className="metric-delta" style={{ color: activeDelta >= 0 ? (activeDelta > 5 ? 'var(--loss-red)' : 'var(--color-accent-2)') : 'var(--accent-cyan)' }}>
                            {activeDelta >= 0 ? `+${activeDelta.toFixed(1)}%` : `${activeDelta.toFixed(1)}%`} vs Nifty
                          </span>
                        </>
                      )}
                      {sectorViewMode === 'delta' && (
                        <>
                          <span className="metric-primary" style={{ color: activeDelta >= 0 ? 'var(--color-accent-2)' : 'var(--accent-cyan)' }}>
                            {activeDelta >= 0 ? `+${activeDelta.toFixed(1)}%` : `${activeDelta.toFixed(1)}%`}
                          </span>
                          <span className="metric-sub">Bmk: {benchWt}%</span>
                        </>
                      )}
                      {sectorViewMode === 'direct' && (
                        <>
                          <span className="metric-primary cyan">{sec.direct_weight_pct ?? 0}%</span>
                          <span className="metric-sub">{formatCurrency(directVal)}</span>
                        </>
                      )}
                      {sectorViewMode === 'mf' && (
                        <>
                          <span className="metric-primary purple">{sec.mf_weight_pct ?? 0}%</span>
                          <span className="metric-sub">{formatCurrency(mfVal)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Visual Multi-Layer Stack Bar */}
                  <div className="sector-bar-wrapper">
                    {sectorViewMode === 'delta' ? (
                      <div className="diverging-bar-container">
                        <div className="diverging-center-line" />
                        {activeDelta >= 0 ? (
                          <div 
                            className="diverging-fill right"
                            style={{ 
                              width: `${Math.min(50, activeDelta * 3.5)}%`,
                              background: activeDelta > 5 ? 'var(--loss-red)' : 'var(--color-accent-2)'
                            }}
                          />
                        ) : (
                          <div 
                            className="diverging-fill left"
                            style={{ 
                              width: `${Math.min(50, Math.abs(activeDelta) * 3.5)}%`,
                              background: 'var(--accent-cyan)'
                            }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="stacked-sector-progress">
                        {/* Direct Equity Slice (Cyan) */}
                        <div 
                          className="slice-direct" 
                          style={{ width: `${Math.min(100, (directVal / (combinedVal || 1)) * combinedWt * 2.5)}%` }}
                          title={`Direct Equity: ${sec.direct_weight_pct || 0}%`}
                        />
                        {/* MF Look-Through Slice (Purple) */}
                        <div 
                          className="slice-mf" 
                          style={{ width: `${Math.min(100, (mfVal / (combinedVal || 1)) * combinedWt * 2.5)}%` }}
                          title={`Mutual Funds: ${sec.mf_weight_pct || 0}%`}
                        />
                        {/* Benchmark Marker */}
                        <div 
                          className="benchmark-marker" 
                          style={{ left: `${Math.min(98, benchWt * 2.5)}%` }}
                          title={`NIFTY 50 Benchmark: ${benchWt}%`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Capital Breakdown Footer */}
                  <div className="sector-breakdown-row mono">
                    <span className="total-cap">{formatCurrency(combinedVal)}</span>
                    <div className="split-pills">
                      {directVal > 0 && (
                        <span className="split-tag direct">Demat: {formatCurrency(directVal)}</span>
                      )}
                      {mfVal > 0 && (
                        <span className="split-tag mf">MF: {formatCurrency(mfVal)}</span>
                      )}
                    </div>
                  </div>

                  {/* Expandable Contributors Drawer */}
                  {((sec.top_direct_contributors?.length > 0) || (sec.top_mf_contributors?.length > 0)) && (
                    <div className="sector-contributors-wrap">
                      <button
                        type="button"
                        className="contributors-toggle-btn"
                        onClick={() => {
                          setExpandedSectors(prev => ({
                            ...prev,
                            [sec.sector]: !prev[sec.sector]
                          }));
                        }}
                      >
                        <span>{isExpanded ? 'Hide Top Contributors ▴' : 'View Top Holdings & Schemes ▾'}</span>
                      </button>

                      {isExpanded && (
                        <div className="contributors-panel">
                          {sec.top_direct_contributors?.length > 0 && (
                            <div className="contributors-col">
                              <span className="col-header cyan">Direct Stocks:</span>
                              {sec.top_direct_contributors.map((stk: any, sIdx: number) => (
                                <div key={sIdx} className="contrib-item">
                                  <span className="contrib-name mono">{stk.symbol}</span>
                                  <span className="contrib-val mono">{formatCurrency(stk.value)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {sec.top_mf_contributors?.length > 0 && (
                            <div className="contributors-col">
                              <span className="col-header purple">Allocated Mutual Funds:</span>
                              {sec.top_mf_contributors.map((fnd: any, fIdx: number) => (
                                <div key={fIdx} className="contrib-item">
                                  <span className="contrib-name" title={fnd.fund_name}>{fnd.fund_name}</span>
                                  <span className="contrib-val mono">{formatCurrency(fnd.allocated_value)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 4: UNIFIED MARKET-CAP ALLOCATION & LOOK-THROUGH DRIFT ── */}
      {activeTab === 'mcap' && (
        <div className="mf-tab-content">
          {/* Header & Risk Profile Switcher */}
          <div className="mcap-sieve-header">
            <div className="mcap-sieve-intro">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BarChart2 size={16} color="var(--color-accent)" />
                <h3 className="mcap-sieve-title">Look-Through Market-Cap Allocation &amp; Drift Radar</h3>
              </div>
              <p className="mcap-sieve-desc">
                True consolidated capitalization distribution across direct Demat equities and underlying mutual funds compared against SEBI risk profile models.
              </p>
            </div>

            <div className="mcap-profile-controls">
              <span className="profile-label">Risk Profile Target:</span>
              <div className="mcap-profile-selector">
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'CONSERVATIVE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('CONSERVATIVE')}
                >
                  <span>Conservative (75/20/5)</span>
                </button>
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'MODERATE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('MODERATE')}
                >
                  <span>Moderate (60/25/15)</span>
                </button>
                <button
                  type="button"
                  className={`mcap-profile-btn ${selectedRiskProfile === 'AGGRESSIVE' ? 'active' : ''}`}
                  onClick={() => setSelectedRiskProfile('AGGRESSIVE')}
                >
                  <span>Aggressive (45/35/20)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Drift Telemetry Strip */}
          <div className="mcap-telemetry-grid">
            <div className="mcap-kpi-card">
              <span className="mcap-kpi-label">Market-Cap Drift Score</span>
              <div className="mcap-kpi-val-row">
                <span className={`mcap-kpi-val mono ${
                  (market_cap_distribution?.drift_index || 0) > 15 ? 'text-rose' : ((market_cap_distribution?.drift_index || 0) > 8 ? 'text-amber' : 'text-emerald')
                }`}>
                  {market_cap_distribution?.drift_index || 0}%
                </span>
                <span className={`mcap-drift-badge ${(market_cap_distribution?.drift_rating || 'BALANCED').toLowerCase()}`}>
                  {market_cap_distribution?.drift_rating || 'BALANCED'}
                </span>
              </div>
              <span className="mcap-kpi-sub">
                Variance vs {selectedRiskProfile} Model
                {(market_cap_distribution?.unmapped_mf_value || 0) > 0 && (
                  <> · Excl. {market_cap_distribution.unmapped_portfolio_pct}% unmapped MF</>
                )}
              </span>
            </div>

            {(market_cap_distribution?.tiers || []).map((t: any) => {
              const targetProfiles = market_cap_distribution?.target_profiles || {};
              const activeProfile = targetProfiles[selectedRiskProfile] || {};
              const currentTgt = activeProfile[t.tier] ?? t.target_weight_pct;
              const delta = (t.combined_weight_pct || 0) - currentTgt;

              return (
                <div key={t.tier} className="mcap-kpi-card">
                  <span className="mcap-kpi-label">{t.label.split(' (')[0]}</span>
                  <div className="mcap-kpi-val-row">
                    <span className="mcap-kpi-val mono">
                      {t.combined_weight_pct}%
                    </span>
                    <span className={`mcap-delta-tag mono ${delta > 5 ? 'over' : (delta < -5 ? 'under' : 'opt')}`}>
                      {delta >= 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}
                    </span>
                  </div>
                  <span className="mcap-kpi-sub">Target: {currentTgt}% · {formatCurrency(t.combined_value)}</span>
                </div>
              );
            })}
          </div>

          {/* Inflow Steering Blueprint Banner */}
          {market_cap_distribution?.rebalancing_blueprint && (
            <div className="mcap-blueprint-banner">
              <div className="mcap-blueprint-header">
                <div className="blueprint-title-stack">
                  <span className="blueprint-pill amber">
                    <Activity size={11} /> INFLOW STEERING DIRECTIVE
                  </span>
                  <strong className="mcap-blueprint-heading">
                    {market_cap_distribution.rebalancing_blueprint.excess_small_cap_pct > 0
                      ? `Excess Small-Cap Concentration (+${market_cap_distribution.rebalancing_blueprint.excess_small_cap_pct.toFixed(1)}%)`
                      : 'Market-Cap Drift Adjustment'}
                  </strong>
                </div>
                <button
                  type="button"
                  className="mcap-blueprint-btn"
                  onClick={() => navigateToStocks()}
                >
                  <Filter size={12} />
                  <span>Review Underlying Small-Caps</span>
                </button>
              </div>
              <p className="mcap-blueprint-desc">
                {market_cap_distribution.rebalancing_blueprint.rationale}
              </p>
            </div>
          )}

          {/* Detailed Tier Breakdown Cards */}
          <div className="mcap-tiers-grid">
            {(market_cap_distribution?.tiers || []).map((tier: any) => {
              const targetProfiles = market_cap_distribution?.target_profiles || {};
              const activeProfile = targetProfiles[selectedRiskProfile] || {};
              const currentTgt = activeProfile[tier.tier] ?? tier.target_weight_pct;
              const currentDelta = (tier.combined_weight_pct || 0) - currentTgt;
              const isExpanded = !!expandedMcapTiers[tier.tier];

              const isHazard = tier.tier === 'SMALL_CAP' && (tier.combined_weight_pct > (activeProfile.max_small_cap_tolerance || 18.0));
              const tierStatus = isHazard ? 'VOLATILITY_HAZARD' : (currentDelta > 6.0 ? 'OVERWEIGHT' : (currentDelta < -6.0 ? 'UNDERWEIGHT' : 'OPTIMAL'));

              return (
                <div key={tier.tier} className={`mcap-tier-card ${tierStatus.toLowerCase()}`}>
                  <div className="tier-card-header">
                    <div>
                      <h4 className="tier-card-title">{tier.label}</h4>
                      <div className="tier-cap-meta mono">
                        <span>Total: {formatCurrency(tier.combined_value)}</span>
                      </div>
                    </div>

                    <div className="tier-header-right">
                      <span className={`tier-status-pill ${tierStatus.toLowerCase()}`}>
                        {tierStatus === 'VOLATILITY_HAZARD' ? 'VOLATILITY HAZARD' : tierStatus}
                      </span>
                      <div className="tier-big-pct mono">
                        <span>{tier.combined_weight_pct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Multi-Layer Stacked Progress Bar */}
                  <div className="tier-bar-box">
                    <div className="stacked-tier-progress">
                      <div 
                        className="tier-slice-direct" 
                        style={{ width: `${Math.min(100, ((tier.direct_value || 0) / (tier.combined_value || 1)) * tier.combined_weight_pct * 1.5)}%` }}
                        title={`Direct Equity: ${tier.direct_weight_pct || 0}%`}
                      />
                      <div 
                        className="tier-slice-mf" 
                        style={{ width: `${Math.min(100, ((tier.mf_value || 0) / (tier.combined_value || 1)) * tier.combined_weight_pct * 1.5)}%` }}
                        title={`Mutual Funds: ${tier.mf_weight_pct || 0}%`}
                      />
                      <div 
                        className="tier-target-marker" 
                        style={{ left: `${Math.min(98, currentTgt * 1.5)}%` }}
                        title={`Target Weight: ${currentTgt}%`}
                      />
                    </div>
                  </div>

                  {/* Split Telemetry Row */}
                  <div className="tier-split-row mono">
                    <span className="split-info">
                      Demat: <strong className="text-cyan">{formatCurrency(tier.direct_value)}</strong> ({tier.direct_weight_pct}% of Demat)
                    </span>
                    <span className="split-dot">·</span>
                    <span className="split-info">
                      MF: <strong className="text-purple">{formatCurrency(tier.mf_value)}</strong> ({tier.mf_weight_pct}% of mapped MF)
                    </span>
                    <span className="split-dot">·</span>
                    <span className="split-info">
                      Delta: <strong style={{ color: currentDelta >= 0 ? 'var(--color-accent-2)' : 'var(--accent-cyan)' }}>
                        {currentDelta >= 0 ? `+${currentDelta.toFixed(1)}%` : `${currentDelta.toFixed(1)}%`}
                      </strong>
                    </span>
                  </div>

                  {/* Contributors Drawer Toggle */}
                  {((tier.top_direct_contributors?.length > 0) || (tier.top_mf_contributors?.length > 0)) && (
                    <div className="tier-contributors-drawer">
                      <button
                        type="button"
                        className="tier-contrib-toggle-btn"
                        onClick={() => {
                          setExpandedMcapTiers(prev => ({
                            ...prev,
                            [tier.tier]: !prev[tier.tier]
                          }));
                        }}
                      >
                        <span>{isExpanded ? 'Hide Constituents ▴' : 'View Top Stocks & Mutual Funds ▾'}</span>
                      </button>

                      {isExpanded && (
                        <div className="tier-contrib-content">
                          {tier.top_direct_contributors?.length > 0 && (
                            <div className="tier-contrib-col">
                              <span className="contrib-col-label cyan">Demat Stocks:</span>
                              {tier.top_direct_contributors.map((stk: any, sIdx: number) => (
                                <div key={sIdx} className="mcap-contrib-row mono">
                                  <span>{stk.symbol}</span>
                                  <span>{formatCurrency(stk.value)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {tier.top_mf_contributors?.length > 0 && (
                            <div className="tier-contrib-col">
                              <span className="contrib-col-label purple">Active Mutual Funds:</span>
                              {tier.top_mf_contributors.map((fnd: any, fIdx: number) => (
                                <div key={fIdx} className="mcap-contrib-row">
                                  <span className="truncate" title={fnd.fund_name}>{fnd.fund_name}</span>
                                  <span className="mono">{formatCurrency(fnd.allocated_value)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB: SMART BETA FACTOR ATTRIBUTION & STYLE TILT RADAR ── */}
      {activeTab === 'factors' && (
        <div className="mf-tab-content">
          {/* FCI & Style Bias Top Hero */}
          <div className="factor-radar-hero-panel">
            <div className="factor-hero-left">
              <div className="factor-hero-badge-row">
                <span className="factor-pill cyan">
                  <Sliders size={12} /> FACTOR CONCENTRATION INDEX
                </span>
                <span className={`factor-pill ${
                  factor_attribution?.style_bias_rating === 'HIGH_STYLE_BIAS' ? 'red' :
                  factor_attribution?.style_bias_rating === 'MODERATE_TILT' ? 'amber' : 'green'
                }`}>
                  <Crosshair size={12} /> {(factor_attribution?.style_bias_rating || 'BALANCED').replace(/_/g, ' ')}
                </span>
              </div>
              <div className="factor-score-display">
                <div className="factor-score-num mono">
                  {factor_attribution?.factor_concentration_index ?? 0.0}
                  <span className="factor-score-max">/ 50.0 FCI</span>
                </div>
                <div className="factor-score-caption">
                  Aggregate Style Deviation from Indian Smart Beta Benchmark
                </div>
              </div>
              <div className="factor-hero-desc">
                Institutional look-through factor exposure across direct Demat equity and MF schemes: <strong>Quality</strong> (28%), <strong>Value</strong> (22%), <strong>Momentum</strong> (18%), <strong>Low Volatility</strong> (16%), and <strong>Growth</strong> (16%). High FCI signals cyclical style drift that may suffer during regime transitions.
              </div>
            </div>

            <div className="factor-hero-stats">
              <div className="factor-stat-card">
                <div className="stat-label">Overweight Factors</div>
                <div className="stat-val red mono">
                  {(factor_attribution?.factors || []).filter((f: any) => f.active_tilt_pct >= 3.5).length}
                </div>
                <div className="stat-sub">Active tilt &ge; +3.5%</div>
              </div>
              <div className="factor-stat-card">
                <div className="stat-label">Balanced Factors</div>
                <div className="stat-val green mono">
                  {(factor_attribution?.factors || []).filter((f: any) => Math.abs(f.active_tilt_pct) < 3.5).length}
                </div>
                <div className="stat-sub">Within &plusmn;3.5% baseline</div>
              </div>
              <div className="factor-stat-card">
                <div className="stat-label">Deficit Factors</div>
                <div className="stat-val amber mono">
                  {(factor_attribution?.factors || []).filter((f: any) => f.active_tilt_pct <= -3.0).length}
                </div>
                <div className="stat-sub">Deficit &le; -3.0%</div>
              </div>
            </div>
          </div>

          {/* Smart Beta Factor Cards Grid */}
          <div className="factor-cards-grid">
            {(factor_attribution?.factors || []).map((f: any) => {
              const isExpanded = !!expandedFactors[f.factor];
              const isOverweight = f.active_tilt_pct >= 3.5;
              const isDeficit = f.active_tilt_pct <= -3.0;
              const statusPillClass = isOverweight ? 'pill-overweight' : isDeficit ? 'pill-deficit' : 'pill-optimal';

              return (
                <div key={f.factor} className={`factor-card ${statusPillClass}`}>
                  <div className="factor-card-header">
                    <div className="factor-title-col">
                      <div className="factor-title-row">
                        <h4 className="factor-title">{f.label}</h4>
                        <span className={`factor-status-pill ${statusPillClass}`}>
                          {f.active_tilt_pct > 0 ? `+${f.active_tilt_pct}% TILT` : `${f.active_tilt_pct}% TILT`}
                        </span>
                      </div>
                      <div className="factor-desc-text">{f.description}</div>
                    </div>
                    <div className="factor-etf-badge">
                      <span className="etf-label">Hedging ETF</span>
                      <span className="etf-ticker mono">{f.hedging_etf}</span>
                    </div>
                  </div>

                  {/* Allocation Visual Bar */}
                  <div className="factor-bar-wrapper">
                    <div className="factor-bar-labels">
                      <span className="factor-bar-label-left">
                        Combined Portfolio: <strong className="mono">{f.combined_weight_pct}%</strong> ({formatCurrency(f.combined_value)})
                      </span>
                      <span className="factor-bar-label-right">
                        Benchmark Target: <strong className="mono">{f.benchmark_weight_pct}%</strong>
                      </span>
                    </div>
                    <div className="factor-progress-track">
                      <div
                        className="factor-progress-fill"
                        style={{
                          width: `${Math.min(100, (f.combined_weight_pct / 50) * 100)}%`,
                          background: isOverweight
                            ? 'linear-gradient(90deg, #f59e0b, #ef4444)'
                            : isDeficit
                            ? 'linear-gradient(90deg, #06b6d4, #3b82f6)'
                            : 'linear-gradient(90deg, #10b981, #059669)'
                        }}
                      />
                      <div
                        className="factor-benchmark-marker"
                        style={{ left: `${Math.min(100, (f.benchmark_weight_pct / 50) * 100)}%` }}
                        title={`Benchmark target: ${f.benchmark_weight_pct}%`}
                      />
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="factor-metrics-row">
                    <div className="factor-metric-item">
                      <span className="metric-lbl">Direct Demat</span>
                      <span className="metric-val mono">{formatCurrency(f.direct_value)} ({f.direct_weight_pct}%)</span>
                    </div>
                    <div className="factor-metric-item">
                      <span className="metric-lbl">Mutual Funds</span>
                      <span className="metric-val mono">{formatCurrency(f.mf_value)} ({f.mf_weight_pct}%)</span>
                    </div>
                    <div className="factor-metric-item">
                      <span className="metric-lbl">Active Exposure</span>
                      <span className={`metric-val mono ${isOverweight ? 'text-red' : isDeficit ? 'text-cyan' : 'text-green'}`}>
                        {f.active_tilt_pct >= 0 ? `+${f.active_tilt_pct}%` : `${f.active_tilt_pct}%`}
                      </span>
                    </div>
                  </div>

                  {/* Toggle Accordion */}
                  <div className="factor-accordion-toggle">
                    <button
                      type="button"
                      className="factor-toggle-btn"
                      onClick={() => setExpandedFactors(prev => ({ ...prev, [f.factor]: !prev[f.factor] }))}
                    >
                      {isExpanded ? 'Hide Constituent Breakdown ▲' : 'View Contributing Stocks & Schemes ▼'}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="factor-expanded-content">
                      <div className="factor-drilldown-grid">
                        <div className="drilldown-col">
                          <div className="drilldown-title">Top Demat Equities</div>
                          {(!f.top_direct_contributors || f.top_direct_contributors.length === 0) ? (
                            <div className="drilldown-empty">No direct equities mapped to this factor.</div>
                          ) : (
                            f.top_direct_contributors.map((st: any) => (
                              <div key={st.symbol} className="drilldown-row">
                                <span className="drilldown-symbol mono">{st.symbol}</span>
                                <span className="drilldown-val mono">{formatCurrency(st.value)}</span>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="drilldown-col">
                          <div className="drilldown-title">Top Mutual Funds</div>
                          {(!f.top_mf_contributors || f.top_mf_contributors.length === 0) ? (
                            <div className="drilldown-empty">No mutual funds mapped to this factor.</div>
                          ) : (
                            f.top_mf_contributors.map((fn: any) => (
                              <div key={fn.fund_name} className="drilldown-row">
                                <span className="drilldown-symbol" title={fn.fund_name}>
                                  {fn.fund_name.split(' - ')[0]}
                                </span>
                                <span className="drilldown-val mono">{formatCurrency(fn.allocated_value)}</span>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="drilldown-col">
                          <div className="drilldown-title">Top Underlying Stocks</div>
                          {(!f.top_stock_constituents || f.top_stock_constituents.length === 0) ? (
                            <div className="drilldown-empty">No constituent stocks recorded.</div>
                          ) : (
                            f.top_stock_constituents.map((sc: any) => (
                              <div key={sc.symbol} className="drilldown-row">
                                <span className="drilldown-symbol mono">{sc.symbol}</span>
                                <span className="drilldown-val mono">{formatCurrency(sc.value)}</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Smart Beta Factor Hedging Blueprint */}
          {factor_attribution?.hedging_recommendations && factor_attribution.hedging_recommendations.length > 0 && (
            <div className="factor-hedging-blueprint-card">
              <div className="blueprint-header">
                <div className="blueprint-icon-box">
                  <ShieldCheck size={20} className="text-cyan" />
                </div>
                <div>
                  <h4 className="blueprint-title">Smart Beta Tactical Factor Hedging Blueprint</h4>
                  <div className="blueprint-desc">
                    Rebalance factor deficits using targeted smart beta ETF SIPs to insulate against regime rotation drawdown.
                  </div>
                </div>
              </div>

              <div className="blueprint-grid">
                {factor_attribution.hedging_recommendations.map((rec: any) => (
                  <div key={rec.factor} className="blueprint-item">
                    <div className="blueprint-item-top">
                      <div className="blueprint-etf-info">
                        <span className="blueprint-ticker mono">{rec.hedging_etf}</span>
                        <span className="blueprint-etf-name">{rec.etf_name}</span>
                      </div>
                      <div className="blueprint-deficit-pill">
                        {rec.active_tilt_pct}% Deficit
                      </div>
                    </div>

                    <div className="blueprint-metrics">
                      <div>
                        <span className="b-lbl">Capital Gap</span>
                        <span className="b-val mono">{formatCurrency(rec.capital_deficit)}</span>
                      </div>
                      <div>
                        <span className="b-lbl">Suggested Monthly SIP</span>
                        <span className="b-val mono text-cyan">{formatCurrency(rec.suggested_sip_boost)}/mo</span>
                      </div>
                    </div>

                    <p className="blueprint-rationale">{rec.rationale}</p>

                    <div className="blueprint-actions">
                      <button
                        type="button"
                        className="blueprint-order-btn"
                        data-tooltip={`Open Smart Order Router to buy ${rec.hedging_etf}`}
                        onClick={() =>
                          openQuickTrade({
                            symbol: rec.hedging_etf,
                            initialTxType: 'BUY',
                            initialQuantity: 1,
                            targetAccount: accountId !== 'ALL' ? accountId : undefined,
                          })
                        }
                      >
                        <Zap size={12} />
                        <span>Route ETF Order</span>
                      </button>
                      {(() => {
                        const activeSips = (sips || [])
                          .filter((s) => (s.status || '').toUpperCase() !== 'PAUSED' && (s.status || '').toUpperCase() !== 'CANCELLED')
                          .sort((a, b) => (b.installment_amount ?? 0) - (a.installment_amount ?? 0));
                        const primarySip = activeSips[0] || (sips || [])[0] || null;
                        return (
                          <button
                            type="button"
                            className="blueprint-sweep-btn"
                            disabled={!primarySip}
                            data-tooltip={
                              primarySip
                                ? `Reuse Smart SIP Sweep to redirect an existing SIP into ${rec.hedging_etf}`
                                : 'No active SIPs available to sweep'
                            }
                            onClick={() => {
                              if (!primarySip) return;
                              setSweepTarget({
                                sip: primarySip,
                                etf: {
                                  symbol: rec.hedging_etf,
                                  name: rec.etf_name,
                                  category: `${rec.label || rec.factor} Factor Hedge`,
                                },
                              });
                            }}
                          >
                            <RefreshCw size={12} />
                            <span>SIP Sweep → {rec.hedging_etf}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <SmartSIPSweepModal
            isOpen={!!sweepTarget}
            onClose={() => setSweepTarget(null)}
            sip={sweepTarget?.sip ?? null}
            accounts={accounts}
            initialTargetEtf={sweepTarget?.etf ?? null}
            onSuccess={() => loadData()}
          />
        </div>
      )}

      {/* ── TAB: HISTORICAL BLACK SWAN & CRISIS STRESS SIMULATOR ── */}
      {activeTab === 'stress' && (
        <div className="mf-tab-content">
          <CrisisStressSimulator accountId={accountId} />
        </div>
      )}

      {/* ── TAB 5: AUTOMATED SMART SIP DYNAMIC YIELD & BUY-THE-DIP ENGINE ── */}
      {activeTab === 'smart_sip' && (
        <div className="mf-tab-content">
          <div className="smart-sip-container">
            {/* 1. Live Market Depth & Technical Oversold Radar Strip */}
            <div className="dip-radar-panel">
              <div className="radar-header">
                <div className="radar-title-stack">
                  <div className="radar-badge-row">
                    <span className="radar-pill-badge cyan">
                      <Activity size={11} /> LIVE TECHNICAL RADAR
                    </span>
                    <span className={`radar-pill-badge ${marketCondition?.is_dip_active ? 'amber' : 'emerald'}`}>
                      <Gauge size={11} /> {marketCondition?.dip_level || 'NORMAL'} PHASE
                    </span>
                    {loadingSmartSIP && <RefreshCw size={11} className="spin text-cyan" />}
                  </div>
                  <h3 className="radar-title">Market Depth &amp; Bidirectional Momentum SIP Engine</h3>
                  <p className="radar-sub">
                    Monitors live benchmark depth, 14-day RSI, and India VIX to scale SIP capital up (+20% to +50%) on oversold dips and throttle down (-15% to -50%) during overbought rallies.
                  </p>
                </div>

                {/* Scenario Simulator Buttons */}
                <div className="scenario-switcher-group">
                  <span className="scenario-label">Scenario Tester:</span>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === null ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(null)}
                  >
                    Live
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === 0 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(0)}
                  >
                    Normal (0%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === -1.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(-1.5)}
                  >
                    Mild (-1.5%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === -2.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(-2.5)}
                  >
                    Oversold (-2.5%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === -3.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(-3.5)}
                  >
                    Shock (-3.5%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === 1.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(1.5)}
                  >
                    Stretched (+1.5%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === 2.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(2.5)}
                  >
                    Overbought (+2.5%)
                  </button>
                  <button 
                    type="button" 
                    className={`scenario-btn ${testDipScenario === 3.5 ? 'active' : ''}`}
                    onClick={() => setTestDipScenario(3.5)}
                  >
                    Euphoria (+3.5%)
                  </button>
                </div>
              </div>

              {/* Radar KPI Grid */}
              <div className="radar-kpi-grid">
                <div className="radar-kpi-card">
                  <span className="kpi-mini-label">Nifty 50 Benchmark</span>
                  <div className="kpi-main-row">
                    <span className="kpi-main-val mono">
                      {marketCondition?.nifty_ltp != null ? `₹${marketCondition.nifty_ltp.toLocaleString('en-IN')}` : '—'}
                    </span>
                    <span className={`kpi-change-pill mono ${(marketCondition?.nifty_change_pct || 0) < 0 ? 'loss' : 'profit'}`}>
                      {(marketCondition?.nifty_change_pct || 0) >= 0 ? '+' : ''}{marketCondition?.nifty_change_pct || 0}%
                    </span>
                  </div>
                  <span className="kpi-caption">Cash Market Reference</span>
                </div>

                <div className="radar-kpi-card">
                  <span className="kpi-mini-label">14-Day Benchmark RSI</span>
                  <div className="kpi-main-row">
                    <span className={`kpi-main-val mono ${(marketCondition?.rsi_14 ?? 50) < 35 ? 'text-amber' : ((marketCondition?.rsi_14 ?? 50) >= 68 ? 'text-rose' : 'text-cyan')}`}>
                      {marketCondition?.rsi_14 != null ? marketCondition.rsi_14 : 'N/A'}
                    </span>
                    <span className={`kpi-change-pill mono ${(marketCondition?.rsi_14 ?? 50) < 30 || (marketCondition?.rsi_14 ?? 50) >= 75 ? 'loss' : ((marketCondition?.rsi_14 ?? 50) < 35 || (marketCondition?.rsi_14 ?? 50) >= 68 ? 'amber' : 'profit')}`}>
                      {marketCondition?.rsi_14 == null ? 'UNAVAILABLE'
                        : marketCondition.rsi_14 < 30 ? 'DEEP OVERSOLD'
                        : marketCondition.rsi_14 < 35 ? 'OVERSOLD'
                        : marketCondition.rsi_14 >= 75 ? 'EUPHORIA'
                        : marketCondition.rsi_14 >= 68 ? 'OVERBOUGHT'
                        : 'NEUTRAL'}
                    </span>
                  </div>
                  <span className="kpi-caption">&lt; 35 Boosts · &gt; 68 Throttles</span>
                </div>

                <div className="radar-kpi-card">
                  <span className="kpi-mini-label">India VIX Volatility</span>
                  <div className="kpi-main-row">
                    <span className="kpi-main-val mono">{marketCondition?.india_vix != null ? marketCondition.india_vix : 'N/A'}</span>
                    <span className="kpi-change-pill mono cyan">
                      {marketCondition?.india_vix == null ? 'UNAVAILABLE' : (marketCondition.india_vix >= 18 ? 'ELEVATED' : 'STABLE')}
                    </span>
                  </div>
                  <span className="kpi-caption">Option Implied Fear Gauge</span>
                </div>

                <div className="radar-kpi-card highlight">
                  <span className="kpi-mini-label">Dynamic SIP Multiplier</span>
                  <div className="kpi-main-row">
                    <span className="kpi-main-val mono text-amber">
                      {marketCondition?.active_multiplier ?? 1.0}x
                    </span>
                    <span className={`kpi-change-pill mono ${(marketCondition?.boost_pct ?? 0) < 0 ? 'loss' : 'amber'}`}>
                      {(marketCondition?.boost_pct ?? 0) > 0
                        ? `+${marketCondition?.boost_pct}% CAPITAL BOOST`
                        : (marketCondition?.boost_pct ?? 0) < 0
                          ? `${marketCondition?.boost_pct}% THROTTLE`
                          : '0% BASELINE'}
                    </span>
                  </div>
                  <span className="kpi-caption">Armed for Next Installment</span>
                </div>
              </div>

              {/* Headline Banner */}
              <div className={`radar-headline-banner ${marketCondition?.is_dip_active ? 'active-dip' : 'steady'}`}>
                {marketCondition?.is_dip_active ? (
                  <Flame size={16} className="text-amber flex-shrink-0" />
                ) : (
                  <CheckCircle2 size={16} className="text-emerald flex-shrink-0" />
                )}
                <span>{marketCondition?.headline || 'Standard baseline SIP execution active.'}</span>
              </div>
            </div>

            {/* 2. Interactive Dynamic Yield & IRR Alpha Simulator */}
            <div className="sim-panel-card">
              <div className="sim-header">
                <div className="sim-title-wrap">
                  <span className="radar-pill-badge purple">
                    <Percent size={11} /> IRR ALPHA SIMULATOR
                  </span>
                  <h4 className="sim-heading">Dynamic Yield Enhancement &amp; Compounding Alpha</h4>
                </div>
                <span className="sim-badge-tag">Empirical Backtest: +260 bps Alpha</span>
              </div>

              <div className="sim-dashboard-layout">
                {/* Simulator Inputs Form */}
                <div className="sim-controls-sidebar">
                  <div className="sim-field">
                    <div className="sim-field-label-row">
                      <label className="sim-label">Baseline Monthly SIP:</label>
                      <span className="sim-field-val mono">₹{simMonthlyAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <input 
                      type="range"
                      aria-label="Baseline Monthly SIP Amount"
                      min="1000"
                      max="100000"
                      step="1000"
                      value={simMonthlyAmount}
                      onChange={e => setSimMonthlyAmount(parseInt(e.target.value) || 1000)}
                      className="sim-slider"
                    />
                    <div className="sim-range-hints">
                      <span>₹1,000</span>
                      <span>₹50,000</span>
                      <span>₹1,00,000</span>
                    </div>
                  </div>

                  <div className="sim-field">
                    <div className="sim-field-label-row">
                      <label className="sim-label">Tenure Horizon:</label>
                      <span className="sim-field-val mono">{simHorizonYears} Years</span>
                    </div>
                    <div className="tenure-pill-group">
                      {[3, 5, 10].map(y => (
                        <button
                          key={y}
                          type="button"
                          className={`tenure-pill-btn ${simHorizonYears === y ? 'active' : ''}`}
                          onClick={() => setSimHorizonYears(y)}
                        >
                          {y} Years
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sim-field">
                    <div className="sim-field-label-row">
                      <label className="sim-label">Baseline Index CAGR:</label>
                      <span className="sim-field-val mono">{simExpectedCagr}%</span>
                    </div>
                    <input 
                      type="range"
                      aria-label="Baseline Index CAGR"
                      min="8.0"
                      max="18.0"
                      step="0.5"
                      value={simExpectedCagr}
                      onChange={e => setSimExpectedCagr(parseFloat(e.target.value) || 12.0)}
                      className="sim-slider"
                    />
                  </div>
                </div>

                {/* Comparative Results Display */}
                <div className="sim-results-pane">
                  {!simDipYield ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                      Running multi-year compounding simulation…
                    </div>
                  ) : (
                  <div className="sim-kpi-comparison-grid">
                    {/* Static SIP Card */}
                    <div className="sim-card static">
                      <span className="sim-card-tag">Standard Static SIP</span>
                      <div className="sim-card-body">
                        <div className="sim-metric-row">
                          <span className="sim-m-lbl">Total Capital Invested:</span>
                          <span className="sim-m-val mono">{formatCurrency(simDipYield?.static_invested || (simMonthlyAmount * simHorizonYears * 12))}</span>
                        </div>
                        <div className="sim-metric-row">
                          <span className="sim-m-lbl">Effective CAGR / IRR:</span>
                          <span className="sim-m-val mono">{simDipYield?.baseline_cagr_pct || simExpectedCagr}%</span>
                        </div>
                        <div className="sim-metric-row highlight">
                          <span className="sim-m-lbl">Expected Corpus:</span>
                          <span className="sim-m-val mono text-primary">{formatCurrency(simDipYield?.static_corpus)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Dip-Catcher Card */}
                    <div className="sim-card dynamic">
                      <div className="card-top-badge">
                        <Activity size={11} /> <strong>AUTO-REBALANCE (DIP &amp; PEAK)</strong>
                      </div>
                      <div className="sim-card-body">
                        <div className="sim-metric-row">
                          <span className="sim-m-lbl">Auto-Rebalanced Invested:</span>
                          <span className="sim-m-val mono">{formatCurrency(simDipYield?.dynamic_invested)}</span>
                        </div>
                        {(simDipYield as any)?.dry_powder_saved > 0 && (
                          <div className="sim-metric-row">
                            <span className="sim-m-lbl">Peak Dry Powder Saved:</span>
                            <span className="sim-m-val mono text-amber">{formatCurrency((simDipYield as any)?.dry_powder_saved)}</span>
                          </div>
                        )}
                        <div className="sim-metric-row">
                          <span className="sim-m-lbl">Enhanced Dynamic CAGR:</span>
                          <span className="sim-m-val mono text-emerald font-bold">
                            {simDipYield?.dynamic_cagr_pct}% (+{simDipYield?.irr_alpha_bps} bps Alpha)
                          </span>
                        </div>
                        <div className="sim-metric-row highlight">
                          <span className="sim-m-lbl">Enhanced Corpus:</span>
                          <span className="sim-m-val mono text-emerald font-bold">{formatCurrency(simDipYield?.dynamic_corpus)}</span>
                        </div>
                      </div>

                      {/* Alpha Highlights Banner */}
                      <div className="sim-alpha-pill-row">
                        <span className="alpha-pill green">
                          <ArrowUpRight size={12} /> +{formatCurrency(simDipYield?.wealth_delta)} Extra Wealth
                        </span>
                        <span className="alpha-pill cyan">
                          +{simDipYield?.extra_units_pct}% Extra Units Acquired
                        </span>
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Year-by-Year Progression Table */}
                  {simDipYield?.trajectory && simDipYield.trajectory.length > 0 && (
                    <div className="trajectory-table-container">
                      <span className="table-caption">Year-by-Year Multi-Year Progression</span>
                      <table className="trajectory-table">
                        <thead>
                          <tr>
                            <th>Year</th>
                            <th>Static Invested</th>
                            <th>Static Corpus</th>
                            <th>Dip-Catcher Invested</th>
                            <th>Dip-Catcher Corpus</th>
                            <th>Wealth Alpha</th>
                          </tr>
                        </thead>
                        <tbody>
                          {simDipYield.trajectory.map(row => (
                            <tr key={row.year}>
                              <td className="mono font-bold">Yr {row.year}</td>
                              <td className="mono">{formatCurrency(row.invested_static)}</td>
                              <td className="mono">{formatCurrency(row.corpus_static)}</td>
                              <td className="mono text-cyan">{formatCurrency(row.invested_dynamic)}</td>
                              <td className="mono text-emerald font-bold">{formatCurrency(row.corpus_dynamic)}</td>
                              <td className="mono text-amber">+{formatCurrency(row.wealth_alpha)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Active SIP Scheme Roster & Opportunistic Top-Up Dispatcher */}
            <div className="sip-roster-panel">
              <div className="roster-header">
                <div className="roster-title-stack">
                  <span className="radar-pill-badge amber">
                    <Flame size={11} /> ACTIVE DIP COMMITMENTS
                  </span>
                  <h4 className="roster-heading">Connected Scheme Trigger Roster</h4>
                </div>
                <button
                  type="button"
                  className="add-rule-btn"
                  onClick={() => setShowAddRuleForm(!showAddRuleForm)}
                >
                  <Plus size={14} /> {showAddRuleForm ? 'Cancel Form' : 'Arm New Dip Rule'}
                </button>
              </div>

              {/* Feedback Alert */}
              {dipExecFeedback && (
                <div className="dip-feedback-banner">
                  <CheckCircle2 size={14} className="text-emerald" />
                  <span>{dipExecFeedback}</span>
                </div>
              )}

              {/* Inline Form to Arm New Dip Rule */}
              {showAddRuleForm && (
                <form onSubmit={handleAddRule} className="new-rule-inline-form">
                  <h5 className="form-sub-title">Arm New Opportunistic Dip-Catcher Scheme</h5>
                  <div className="form-grid-inputs">
                    {sips.length > 0 && (
                      <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                        <label>Pick from Your Active SIPs:</label>
                        <select
                          className="form-input"
                          value=""
                          onChange={(e) => {
                            const picked = sips.find((s, idx) => String(s.sip_id || idx) === e.target.value);
                            if (picked) {
                              const sym = (picked.tradingsymbol || (picked as any).symbol || '').toUpperCase();
                              const fname = resolveSipFundDisplay(picked).displayName || sym;
                              const amt = picked.installment_amount ?? (picked as any).installmentAmount ?? 5000;
                              if (sym) setNewRuleSymbol(sym);
                              if (fname) setNewRuleFundName(fname);
                              setNewRuleLumpsum(Math.max(500, Math.round((amt * 0.25) / 500) * 500));
                              setNewRuleCap(Math.max(5000, Math.round((amt * 1.5) / 1000) * 1000));
                            }
                          }}
                        >
                          <option value="">-- Select an active SIP to auto-fill --</option>
                          {sips.map((s, idx) => (
                            <option key={s.sip_id || idx} value={String(s.sip_id || idx)}>
                              {resolveSipFundDisplay(s).displayName || s.tradingsymbol} (₹{(s.installment_amount ?? 0).toLocaleString('en-IN')}/mo)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="form-field">
                      <label>Trading Symbol / ETF:</label>
                      <input 
                        type="text" 
                        value={newRuleSymbol} 
                        onChange={e => setNewRuleSymbol(e.target.value.toUpperCase())}
                        required 
                        className="form-input mono"
                      />
                    </div>
                    <div className="form-field">
                      <label>Fund / Scheme Name:</label>
                      <input 
                        type="text" 
                        value={newRuleFundName} 
                        onChange={e => setNewRuleFundName(e.target.value)}
                        required 
                        className="form-input"
                      />
                    </div>
                    <div className="form-field">
                      <label>Trigger Dip Drop %:</label>
                      <input 
                        type="number" 
                        step="0.1" 
                        min="0.5" 
                        max="10" 
                        value={newRuleDipPct} 
                        onChange={e => setNewRuleDipPct(parseFloat(e.target.value) || 1.5)}
                        required 
                        className="form-input mono"
                      />
                    </div>
                    <div className="form-field">
                      <label>Lumpsum Dip Allocation (₹):</label>
                      <input 
                        type="number" 
                        step="500" 
                        min="500" 
                        value={newRuleLumpsum} 
                        onChange={e => setNewRuleLumpsum(parseInt(e.target.value) || 5000)}
                        required 
                        className="form-input mono"
                      />
                    </div>
                    <div className="form-field">
                      <label>Monthly Cap (₹):</label>
                      <input 
                        type="number" 
                        step="1000" 
                        min="1000" 
                        value={newRuleCap} 
                        onChange={e => setNewRuleCap(parseInt(e.target.value) || 25000)}
                        required 
                        className="form-input mono"
                      />
                    </div>
                  </div>
                  <div className="form-actions-row">
                    <button type="submit" className="form-submit-btn">
                      Confirm &amp; Arm Scheme Rule
                    </button>
                  </div>
                </form>
              )}

              {/* Personalized Recommendations from User's Real Active SIPs */}
              {sips.length > 0 && (
                <div style={{ marginBottom: '14px', padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'color-mix(in srgb, var(--accent-cyan) 4%, transparent)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                      Recommended Dip Rules from Your Active SIPs ({sips.length})
                    </strong>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Multiplier: {marketCondition?.active_multiplier ?? 1.0}x
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sips
                      .filter((s) => (s.status || '').toUpperCase() !== 'PAUSED' && (s.status || '').toUpperCase() !== 'CANCELLED')
                      .slice(0, 4)
                      .map((s, idx) => {
                        const sym = (s.tradingsymbol || (s as any).symbol || '').toUpperCase();
                        const fname = resolveSipFundDisplay(s).displayName || sym;
                        const amt = s.installment_amount ?? (s as any).installmentAmount ?? 0;
                        const suggestedDip = Math.max(500, Math.round((amt * 0.25) / 500) * 500);
                        const alreadyArmed = smartSIPRules.some(
                          (r) => (r.tradingsymbol || '').toUpperCase() === sym || (r.fund_name || '').toLowerCase() === fname.toLowerCase()
                        );
                        return (
                          <div key={s.sip_id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', fontSize: '12px' }}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fname}</span>
                              <span className="mono" style={{ marginLeft: '8px', color: 'var(--text-muted)', fontSize: '11px' }}>
                                SIP ₹{amt.toLocaleString('en-IN')}/mo → +₹{suggestedDip.toLocaleString('en-IN')} on dip
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={alreadyArmed}
                              style={{ padding: '4px 10px', fontSize: '11px' }}
                              onClick={async () => {
                                await registerSmartSIPRule({
                                  tradingsymbol: sym || fname,
                                  fund_name: fname,
                                  dip_threshold_pct: 1.5,
                                  dip_lumpsum_amount: suggestedDip,
                                  monthly_cap_amount: Math.max(suggestedDip * 3, amt * 1.5),
                                  account_id: s.account_id || accountId,
                                });
                                const rulesRes = await fetchSmartSIPRules();
                                setSmartSIPRules(rulesRes?.rules || []);
                                setDipExecFeedback(`✓ Armed dip rule for ${fname} (+₹${suggestedDip.toLocaleString('en-IN')} on >1.5% dip).`);
                              }}
                            >
                              {alreadyArmed ? 'Armed ✓' : 'Arm Dip Rule'}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Roster Cards List */}
              <div className="rules-cards-grid">
                {smartSIPRules.length === 0 ? (
                  <div className="empty-rules-msg">
                    No active Smart SIP rules armed. Click "Arm New Dip Rule" to set up automatic dip catchers.
                  </div>
                ) : (
                  smartSIPRules.map(rule => {
                    const mult = marketCondition?.active_multiplier ?? 1.0;
                    const baseAmt = rule.dip_lumpsum_amount || 5000;
                    const boostedAmt = Math.round(baseAmt * mult);
                    const dryPowderDelta = Math.max(0, baseAmt - boostedAmt);
                    const isPeakThrottle = mult < 1.0;
                    const isDipBoost = mult > 1.0;
                    const isExecuting = executingRuleId === rule.rule_id;

                    return (
                      <div key={rule.rule_id} className="rule-card">
                        <div className="rule-card-header">
                          <div className="rule-name-wrap">
                            <span className="rule-ticker mono">{rule.tradingsymbol}</span>
                            <strong className="rule-title">{rule.fund_name}</strong>
                          </div>
                          <span className={`status-pill ${rule.is_active ? 'active' : 'paused'}`}>
                            {rule.is_active ? 'ARMED' : 'PAUSED'}
                          </span>
                        </div>

                        <div className="rule-metrics-grid">
                          <div className="rule-metric">
                            <span className="r-label">Dip / Peak Triggers:</span>
                            <span className="r-val mono text-amber">Drop &gt; {rule.dip_threshold_pct}% · Peak RSI &ge; 60</span>
                          </div>
                          <div className="rule-metric">
                            <span className="r-label">Baseline Order:</span>
                            <span className="r-val mono">{formatCurrency(baseAmt)}</span>
                          </div>
                          <div className="rule-metric">
                            <span className="r-label">
                              {isPeakThrottle ? "Today's Peak Decrease:" : isDipBoost ? "Today's Dip Increase:" : "Today's Baseline SIP:"}
                            </span>
                            <span className={`r-val mono font-bold ${isPeakThrottle ? 'text-amber' : isDipBoost ? 'text-emerald' : ''}`}>
                              {formatCurrency(boostedAmt)} ({mult}x){isPeakThrottle ? ` · Save ${formatCurrency(dryPowderDelta)}` : ''}
                            </span>
                          </div>
                          <div className="rule-metric">
                            <span className="r-label">Monthly Cap Meter:</span>
                            <span className="r-val mono">
                              {formatCurrency(rule.current_month_invested || 0)} / {formatCurrency(rule.monthly_cap_amount || 25000)}
                            </span>
                          </div>
                        </div>

                        <div className="rule-card-footer">
                          <button
                            type="button"
                            className="btn-delete-rule"
                            onClick={() => handleDeleteRule(rule.rule_id)}
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            className="btn-dispatch-dip"
                            onClick={() => handleExecuteDipBoost(rule)}
                            disabled={isExecuting}
                          >
                            {isExecuting ? (
                              <>
                                <RefreshCw size={13} className="spin" />
                                <span>{isPeakThrottle ? 'Applying Trim...' : 'Dispatching...'}</span>
                              </>
                            ) : (
                              <>
                                <Flame size={13} />
                                <span>
                                  {isPeakThrottle
                                    ? `Apply Peak Trim (Save ₹${dryPowderDelta.toLocaleString('en-IN')})`
                                    : isDipBoost
                                      ? `Execute Dip Increase (₹${boostedAmt.toLocaleString('en-IN')})`
                                      : `Execute Baseline SIP (₹${boostedAmt.toLocaleString('en-IN')})`}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 6: AUTOMATED SWP TAX-OPTIMIZED CASHFLOW ENGINE ── */}
      {activeTab === 'smart_swp' && (
        <div className="mf-tab-content">
          <div className="smart-swp-container">
            {/* 1. Header & Control Bar */}
            <div className="swp-control-panel">
              <div className="swp-header">
                <div className="swp-title-stack">
                  <div className="swp-badge-row">
                    <span className="radar-pill-badge emerald">
                      <ShieldCheck size={11} /> ZERO-TAX CASHFLOW HARVEST
                    </span>
                    <span className="radar-pill-badge cyan">
                      <Wallet size={11} /> REVERSE-SIP SWP
                    </span>
                    {loadingSWP && <RefreshCw size={11} className="spin text-cyan" />}
                  </div>
                  <h3 className="swp-title">Automated SWP Tax-Optimized Cashflow Engine</h3>
                  <p className="swp-sub">
                    Intelligently structures monthly withdrawal redemptions across your mutual fund portfolio to shelter gains under Section 112A's ₹1.25L annual LTCG exemption, completely avoiding 1.0% short-term exit loads and 20% STCG tax drag.
                  </p>
                </div>

                <div className="swp-action-btns">
                  <button
                    type="button"
                    className="swp-btn-register"
                    onClick={() => setShowRegisterSWPModal(!showRegisterSWPModal)}
                  >
                    <Plus size={14} /> {showRegisterSWPModal ? 'Cancel Schedule Form' : 'Arm SWP Schedule'}
                  </button>
                  <button
                    type="button"
                    className="swp-btn-execute-now"
                    onClick={() => handleExecuteSWPHarvest()}
                    disabled={isExecutingSWP || !swpResult}
                  >
                    {isExecutingSWP ? (
                      <>
                        <RefreshCw size={13} className="spin" />
                        <span>Dispatching...</span>
                      </>
                    ) : (
                      <>
                        <ArrowDownRight size={14} />
                        <span>Dispatch Monthly Harvest (₹{swpTargetCashflow.toLocaleString('en-IN')})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Feedback Alert */}
              {swpExecFeedback && (
                <div className="swp-feedback-banner">
                  <CheckCircle2 size={15} className="text-emerald flex-shrink-0" />
                  <span>{swpExecFeedback}</span>
                </div>
              )}

              {/* Target Cashflow & Parameter Settings */}
              <div className="swp-settings-grid">
                <div className="swp-setting-field">
                  <div className="swp-field-header">
                    <label className="swp-label">Monthly Target Cashflow:</label>
                    <span className="swp-val mono text-cyan">₹{swpTargetCashflow.toLocaleString('en-IN')}</span>
                  </div>
                  <input 
                    type="range"
                    aria-label="Target Monthly SWP Cashflow"
                    min="5000"
                    max="200000"
                    step="5000"
                    value={swpTargetCashflow}
                    onChange={e => setSwpTargetCashflow(parseInt(e.target.value) || 5000)}
                    className="sim-slider"
                  />
                  <div className="swp-quick-pills">
                    {[25000, 50000, 75000, 100000].map(amt => (
                      <button
                        key={amt}
                        type="button"
                        className={`quick-pill ${swpTargetCashflow === amt ? 'active' : ''}`}
                        onClick={() => setSwpTargetCashflow(amt)}
                      >
                        ₹{(amt / 1000)}k
                      </button>
                    ))}
                  </div>
                </div>

                <div className="swp-setting-field">
                  <div className="swp-field-header">
                    <label className="swp-label">Monthly Withdrawal Day:</label>
                    <span className="swp-val mono">{swpWithdrawalDay}th of month</span>
                  </div>
                  <div className="swp-day-pills">
                    {[1, 5, 10, 15, 20, 25].map(d => (
                      <button
                        key={d}
                        type="button"
                        className={`day-pill ${swpWithdrawalDay === d ? 'active' : ''}`}
                        onClick={() => setSwpWithdrawalDay(d)}
                      >
                        {d}th
                      </button>
                    ))}
                  </div>
                </div>

                <div className="swp-setting-field">
                  <div className="swp-field-header">
                    <label className="swp-label">FY25 Sec 112A Exemption Used:</label>
                    <span className="swp-val mono text-amber">₹{swpExemptionUtilized.toLocaleString('en-IN')} / ₹1.25L</span>
                  </div>
                  <input 
                    type="range"
                    aria-label="FY25 Section 112A Exemption Utilized"
                    min="0"
                    max="125000"
                    step="5000"
                    value={swpExemptionUtilized}
                    onChange={e => setSwpExemptionUtilized(parseInt(e.target.value) || 0)}
                    className="sim-slider"
                  />
                  <div className="swp-range-hints">
                    <span>₹0 (Full ₹1.25L Available)</span>
                    <span>₹1,25,000 (Exhausted)</span>
                  </div>
                </div>

                <div className="swp-setting-field">
                  <div className="swp-field-header">
                    <label className="swp-label">Harvest Strategy:</label>
                    <span className="swp-val mono text-emerald">{swpStrategy === 'TAX_MINIMIZED_FIFO' ? 'Tax-Sheltered' : 'Pro-Rata'}</span>
                  </div>
                  <div className="swp-day-pills">
                    <button
                      type="button"
                      className={`day-pill ${swpStrategy === 'TAX_MINIMIZED_FIFO' ? 'active' : ''}`}
                      onClick={() => setSwpStrategy('TAX_MINIMIZED_FIFO')}
                    >
                      Tax-Sheltered
                    </button>
                    <button
                      type="button"
                      className={`day-pill ${swpStrategy === 'PRO_RATA' ? 'active' : ''}`}
                      onClick={() => setSwpStrategy('PRO_RATA')}
                    >
                      Pro-Rata
                    </button>
                  </div>
                </div>
              </div>

              {/* Inline Schedule Registration Form */}
              {showRegisterSWPModal && (
                <form onSubmit={handleRegisterSWP} className="swp-inline-register-form">
                  <h4 className="form-sub-title">Configure Automated Standing SWP Schedule</h4>
                  <div className="form-grid-inputs">
                    {sips.length > 0 && (
                      <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                        <label>Pick from Your Active SIPs:</label>
                        <select
                          className="form-input"
                          value=""
                          onChange={(e) => {
                            const picked = sips.find((s, idx) => String(s.sip_id || idx) === e.target.value);
                            if (picked) {
                              const sym = (picked.tradingsymbol || (picked as any).symbol || '').toUpperCase();
                              const fname = resolveSipFundDisplay(picked).displayName || sym;
                              const amt = picked.installment_amount ?? (picked as any).installmentAmount ?? 5000;
                              if (sym) setNewRuleSymbol(sym);
                              if (fname) setNewRuleFundName(fname);
                              setNewRuleLumpsum(Math.max(500, Math.round((amt * 0.25) / 500) * 500));
                              setNewRuleCap(Math.max(5000, Math.round((amt * 1.5) / 1000) * 1000));
                            }
                          }}
                        >
                          <option value="">-- Select an active SIP to auto-fill --</option>
                          {sips.map((s, idx) => (
                            <option key={s.sip_id || idx} value={String(s.sip_id || idx)}>
                              {resolveSipFundDisplay(s).displayName || s.tradingsymbol} (₹{(s.installment_amount ?? 0).toLocaleString('en-IN')}/mo)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="form-field">
                      <label>Plan Name:</label>
                      <input 
                        type="text" 
                        value={swpPlanName}
                        onChange={e => setSwpPlanName(e.target.value)}
                        required
                        className="form-input"
                      />
                    </div>
                    <div className="form-field">
                      <label>Monthly Inflow Target (₹):</label>
                      <input 
                        type="number"
                        value={swpTargetCashflow}
                        onChange={e => setSwpTargetCashflow(parseInt(e.target.value) || 10000)}
                        required
                        className="form-input mono"
                      />
                    </div>
                    <div className="form-field">
                      <label>Execution Day of Month:</label>
                      <input 
                        type="number"
                        min="1"
                        max="28"
                        value={swpWithdrawalDay}
                        onChange={e => setSwpWithdrawalDay(parseInt(e.target.value) || 5)}
                        required
                        className="form-input mono"
                      />
                    </div>
                  </div>
                  <div className="form-actions-row">
                    <button type="submit" className="form-submit-btn">
                      Confirm &amp; Arm Automated SWP
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* 2. Comparative Cashflow & Longevity Runway Telemetry Strip */}
            <div className="swp-telemetry-grid">
              <div className="swp-kpi-card">
                <span className="swp-kpi-lbl">Gross Monthly Target</span>
                <span className="swp-kpi-val mono">
                  {formatCurrency(swpResult?.gross_withdrawal || swpTargetCashflow)}
                </span>
                <span className="swp-kpi-sub">Requested Pre-Tax Cashflow</span>
              </div>

              <div className="swp-kpi-card highlight-green">
                <span className="swp-kpi-lbl">Post-Tax In-Hand Cash</span>
                <span className="swp-kpi-val mono text-emerald font-bold">
                  {formatCurrency(swpResult?.net_monthly_cashflow || swpTargetCashflow)}
                </span>
                <span className="swp-kpi-sub text-emerald">
                  {swpResult?.tax_shield_efficiency_pct || 100}% Capital Efficiency
                </span>
              </div>

              <div className="swp-kpi-card">
                <span className="swp-kpi-lbl">Avoidable Tax Drag</span>
                <span className="swp-kpi-val mono text-emerald">
                  ₹{swpResult?.smart_tax_drag || 0}
                </span>
                <span className="swp-kpi-sub">
                  vs ₹{swpResult?.naive_tax_drag || 2600} Naive STCG/LTCG
                </span>
              </div>

              <div className="swp-kpi-card">
                <span className="swp-kpi-lbl">Exit Load Penalty</span>
                <span className="swp-kpi-val mono text-emerald">
                  ₹{swpResult?.smart_exit_load || 0} (0%)
                </span>
                <span className="swp-kpi-sub">
                  100% Shielded (Held &gt; 365d)
                </span>
              </div>

              <div className="swp-kpi-card highlight-amber">
                <span className="swp-kpi-lbl">Annual Tax Savings</span>
                <span className="swp-kpi-val mono text-amber font-bold">
                  +{formatCurrency(swpResult?.annual_tax_savings || 33600)}/yr
                </span>
                <span className="swp-kpi-sub text-amber">
                  Eliminated Leakage
                </span>
              </div>

              <div className="swp-kpi-card">
                <span className="swp-kpi-lbl">Longevity Runway</span>
                <span className="swp-kpi-val mono text-cyan">
                  {swpResult?.sustainability_runway || 'Perpetual'}
                </span>
                <span className="swp-kpi-sub">
                  Burn Rate: {swpResult?.burn_rate_pct || 4.2}%/yr
                </span>
              </div>
            </div>

            {/* 3. Statutory Waterfall Redemption Blueprint Table */}
            <div className="swp-waterfall-panel">
              <div className="waterfall-header">
                <div className="waterfall-title-stack">
                  <span className="radar-pill-badge cyan">
                    <Layers size={11} /> OPTIMAL REDEMPTION WATERFALL
                  </span>
                  <h4 className="waterfall-heading">Statutory Specific-Identification Order Blueprint</h4>
                </div>
                <span className="waterfall-rem-tag mono">
                  Sec 112A Remaining Exemption: ₹{(swpResult?.section_112a_exemption_remaining ?? 125000).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="waterfall-table-wrapper">
                <table className="waterfall-table">
                  <thead>
                    <tr>
                      <th>Priority</th>
                      <th>Scheme &amp; Category</th>
                      <th>Allocated Redemption</th>
                      <th>Target Share</th>
                      <th>Holding Age</th>
                      <th>Exit Load</th>
                      <th>Tax Status</th>
                      <th>Net Received</th>
                      <th>Optimization Rationale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {swpResult?.allocations?.map((alloc, idx) => (
                      <tr key={idx}>
                        <td>
                          <span className="priority-badge tier-1">Tier {alloc.priority_tier}</span>
                        </td>
                        <td>
                          <div className="scheme-title-wrap" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <InstrumentLogo symbol={alloc.fund_name} name={alloc.fund_name} type="mf" size={22} />
                            <div>
                              <strong className="scheme-name">{alloc.fund_name}</strong>
                              <span className="scheme-cat mono" style={{ display: 'block' }}>{alloc.category}</span>
                            </div>
                          </div>
                        </td>
                        <td className="mono font-bold text-cyan">
                          {formatCurrency(alloc.allocated_withdrawal)}
                        </td>
                        <td className="mono">{alloc.pct_of_target}%</td>
                        <td className="mono">{alloc.holding_days} Days</td>
                        <td>
                          <span className="load-pill zero">0.0% (Free)</span>
                        </td>
                        <td>
                          <span className="tax-status-pill sheltered">
                            {alloc.tax_status}
                          </span>
                        </td>
                        <td className="mono font-bold text-emerald">
                          {formatCurrency(alloc.net_cashflow)}
                        </td>
                        <td className="opt-reason-cell">
                          {alloc.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="waterfall-notice-banner">
                <CheckCircle2 size={15} className="text-emerald flex-shrink-0" />
                <span>
                  <strong>Strict Exit Load Shield Active:</strong> Redemptions are exclusively routed from seasoned schemes held over 365 days. Short-term schemes subject to 1.0% AMC exit loads or Section 111A STCG @ 20% were strictly bypassed.
                </span>
              </div>
            </div>

            {/* 4. Active SWP Schedules Roster */}
            <div className="swp-plans-roster">
              <div className="roster-header">
                <div className="roster-title-stack">
                  <span className="radar-pill-badge purple">
                    <Clock size={11} /> ACTIVE STANDING PLANS
                  </span>
                  <h4 className="roster-heading">Registered Standing SWP Schedules</h4>
                </div>
              </div>

              <div className="swp-plans-grid">
                {swpPlans.length === 0 ? (
                  <div className="empty-rules-msg">
                    No standing SWP schedules active. Click "Arm SWP Schedule" to automate your monthly retirement cashflow.
                  </div>
                ) : (
                  swpPlans.map(plan => (
                    <div key={plan.plan_id} className="swp-plan-card">
                      <div className="plan-card-header">
                        <div className="plan-name-stack">
                          <span className="plan-id mono">{plan.plan_id}</span>
                          <strong className="plan-name">{plan.plan_name}</strong>
                        </div>
                        <span className={`status-pill ${plan.is_active ? 'active' : 'paused'}`}>
                          {plan.is_active ? 'STANDING' : 'PAUSED'}
                        </span>
                      </div>

                      <div className="plan-metrics-grid">
                        <div className="plan-metric">
                          <span className="pm-lbl">Monthly Inflow:</span>
                          <span className="pm-val mono text-cyan font-bold">{formatCurrency(plan.monthly_target_cashflow)}</span>
                        </div>
                        <div className="plan-metric">
                          <span className="pm-lbl">Withdrawal Day:</span>
                          <span className="pm-val mono">{plan.withdrawal_day}th of month</span>
                        </div>
                        <div className="plan-metric">
                          <span className="pm-lbl">Total Distributed:</span>
                          <span className="pm-val mono text-emerald">{formatCurrency(plan.total_distributed || 0)}</span>
                        </div>
                        <div className="plan-metric">
                          <span className="pm-lbl">Cumulative Tax Saved:</span>
                          <span className="pm-val mono text-amber">+{formatCurrency(plan.tax_saved_cumulative || 0)}</span>
                        </div>
                      </div>

                      <div className="plan-card-footer">
                        <button
                          type="button"
                          className="btn-delete-rule"
                          onClick={() => handleDeleteSWPPlan(plan.plan_id)}
                        >
                          Deactivate
                        </button>
                        <button
                          type="button"
                          className="btn-dispatch-dip"
                          onClick={() => handleExecuteSWPHarvest(plan.plan_id)}
                          disabled={isExecutingSWP}
                        >
                          <ArrowDownRight size={13} />
                          <span>Trigger Harvest Now</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 7: OBSERVATIONS ── */}
      {activeTab === 'observations' && (() => {
        const sipOverlapList = observations.filter(
          (o: any) => o.category === 'CONCURRENT_SIP_DUPLICATION' || o.category === 'PASSIVE_OVERLAP' || o.category === 'FOLIO_CLUTTER'
        );
        const conflictList = observations.filter(
          (o: any) => o.category === 'DIRECT_EQUITY_OVERLAP'
        );
        const sectorStyleList = observations.filter(
          (o: any) => o.category === 'SECTOR_CROWDING' || o.category === 'STYLE_FACTOR_BIAS'
        );
        const otherList = observations.filter(
          (o: any) =>
            !['CONCURRENT_SIP_DUPLICATION', 'PASSIVE_OVERLAP', 'FOLIO_CLUTTER', 'DIRECT_EQUITY_OVERLAP', 'SECTOR_CROWDING', 'STYLE_FACTOR_BIAS'].includes(o.category)
        );

        const critCount = observations.filter((o: any) => o.severity === 'CRITICAL').length;
        const warnCount = observations.filter((o: any) => o.severity === 'WARNING').length;
        const infoCount = observations.length - critCount - warnCount;

        const toggleExpand = (idKey: string) =>
          setExpandedObsIds((prev) => ({ ...prev, [idKey]: !prev[idKey] }));

        const severityColor = (sev: string) => {
          if (sev === 'CRITICAL') return 'var(--loss-red, #ef4444)';
          if (sev === 'WARNING') return 'var(--color-accent-2, #f59e0b)';
          if (sev === 'POSITIVE') return 'var(--profit-green, #10b981)';
          return 'var(--color-accent, #6366f1)';
        };

        const renderSeverityIcon = (sev: string) => {
          const col = severityColor(sev);
          if (sev === 'CRITICAL') return <ShieldAlert size={15} color={col} />;
          if (sev === 'WARNING') return <AlertTriangle size={15} color={col} />;
          if (sev === 'POSITIVE') return <CheckCircle2 size={15} color={col} />;
          return <Info size={15} color={col} />;
        };

        const parsePairDetails = (obs: any) => {
          const rawTitle = String(obs.title || '');
          const colonIdx = rawTitle.indexOf(':');
          const prefix = colonIdx >= 0 ? rawTitle.slice(0, colonIdx).trim() : 'Fund Pair Audit';
          const rest = colonIdx >= 0 ? rawTitle.slice(colonIdx + 1).trim() : rawTitle;
          const pairParts = rest.split(/\s*[⟷↔]\s*/).filter(Boolean);
          const msg = String(obs.message || '');
          const overlapMatch = msg.match(/([\d.]+%)\s+(?:portfolio|constituent)\s+overlap/i);
          const stocksMatch = msg.match(/\((\d+)\s+(?:identical|common)\s+stocks?\)/i);
          const sipMatches = Array.from(msg.matchAll(/(₹[\d,]+\/mo)/g)).map((m) => m[1]);
          return {
            prefix,
            fundA: pairParts[0] || rest,
            fundB: pairParts[1] || '',
            overlapPct: overlapMatch ? overlapMatch[1] : null,
            sharedStocksCount: stocksMatch ? `${stocksMatch[1]} common stocks` : null,
            sipText: sipMatches.length >= 2 ? `${sipMatches[0]} + ${sipMatches[1]}` : sipMatches[0] || null,
          };
        };

        const showSipOverlap = obsFilter === 'all' || obsFilter === 'sip_overlap';
        const showConflicts = obsFilter === 'all' || obsFilter === 'conflicts';
        const showSectorStyle = obsFilter === 'all' || obsFilter === 'sector_style';

        return (
          <div className="mf-tab-content">
            <div className="obs-container">
              {/* Top Diagnostic Summary & Category Filter Bar */}
              <div className="obs-toolbar">
                <div className="obs-toolbar-left">
                  <div className="obs-section-kicker">AI PORTFOLIO DIAGNOSTIC AUDIT</div>
                  <div className="obs-filter-pills" role="tablist" aria-label="Filter diagnostics">
                    <button
                      type="button"
                      className={`obs-filter-pill ${obsFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setObsFilter('all')}
                    >
                      All Findings <span className="mono">{observations.length}</span>
                    </button>
                    <button
                      type="button"
                      className={`obs-filter-pill ${obsFilter === 'sip_overlap' ? 'active' : ''}`}
                      onClick={() => setObsFilter('sip_overlap')}
                    >
                      SIP &amp; Overlaps <span className="mono">{sipOverlapList.length}</span>
                    </button>
                    <button
                      type="button"
                      className={`obs-filter-pill ${obsFilter === 'conflicts' ? 'active' : ''}`}
                      onClick={() => setObsFilter('conflicts')}
                    >
                      Cross-Asset Conflicts <span className="mono">{conflictList.length}</span>
                    </button>
                    <button
                      type="button"
                      className={`obs-filter-pill ${obsFilter === 'sector_style' ? 'active' : ''}`}
                      onClick={() => setObsFilter('sector_style')}
                    >
                      Sector &amp; Style Bias <span className="mono">{sectorStyleList.length}</span>
                    </button>
                  </div>
                </div>

                <div className="obs-severity-strip">
                  {critCount > 0 && (
                    <span className="obs-sev-chip critical mono">{critCount} Critical</span>
                  )}
                  {warnCount > 0 && (
                    <span className="obs-sev-chip warning mono">{warnCount} Warning</span>
                  )}
                  {infoCount > 0 && (
                    <span className="obs-sev-chip info mono">{infoCount} Info</span>
                  )}
                  {optimization_suggestions?.length > 0 && (
                    <span className="obs-sev-chip action mono">{optimization_suggestions.length} Actionable</span>
                  )}
                </div>
              </div>

              {/* Section 1: SIP & Folio Redundancy */}
              {showSipOverlap && sipOverlapList.length > 0 && (
                <div className="obs-group-block">
                  <div className="obs-group-head">
                    <span>SIP &amp; Scheme Overlap Alerts</span>
                    <span className="mono obs-group-count">{sipOverlapList.length}</span>
                  </div>
                  <div className="obs-cards-2col">
                    {sipOverlapList.map((obs: any, idx: number) => {
                      const idKey = String(obs.id || `sip-${idx}`);
                      const isExpanded = Boolean(expandedObsIds[idKey]);
                      const parsed = parsePairDetails(obs);
                      const accent = severityColor(obs.severity);
                      const isClutter = obs.category === 'FOLIO_CLUTTER';

                      return (
                        <div
                          key={idKey}
                          className={`obs-card-v2 ${obs.severity.toLowerCase()}`}
                          style={{ '--obs-accent': accent } as React.CSSProperties}
                        >
                          <div className="obs-v2-head">
                            <span className="obs-v2-cat">
                              {renderSeverityIcon(obs.severity)}
                              <span>{isClutter ? 'FOLIO DIVERSIFICATION AUDIT' : parsed.prefix.toUpperCase()}</span>
                            </span>
                            <span className="obs-v2-sev mono">{obs.severity}</span>
                          </div>

                          {isClutter ? (
                            <div className="obs-v2-single-title">{obs.title}</div>
                          ) : (
                            <div className="obs-v2-pair-row">
                              <span className="obs-v2-fund-pill" title={parsed.fundA}>{shortenSchemeLabel(parsed.fundA, 34)}</span>
                              {parsed.fundB && (
                                <>
                                  <span className="obs-v2-pair-sep">↔</span>
                                  <span className="obs-v2-fund-pill" title={parsed.fundB}>{shortenSchemeLabel(parsed.fundB, 34)}</span>
                                </>
                              )}
                            </div>
                          )}

                          {(parsed.overlapPct || parsed.sharedStocksCount || parsed.sipText) && (
                            <div className="obs-v2-metrics-row">
                              {parsed.overlapPct && (
                                <span className="obs-v2-metric highlight mono">{parsed.overlapPct} Overlap</span>
                              )}
                              {parsed.sharedStocksCount && (
                                <span className="obs-v2-metric mono">{parsed.sharedStocksCount}</span>
                              )}
                              {parsed.sipText && (
                                <span className="obs-v2-metric warn mono">SIPs: {parsed.sipText}</span>
                              )}
                            </div>
                          )}

                          {obs.shared_top && obs.shared_top.length > 0 && (
                            <div className="obs-v2-chips">
                              <span className="obs-v2-chips-lbl">Top Shared:</span>
                              {obs.shared_top.slice(0, 4).map((st: string) => (
                                <span key={st} className="obs-v2-stock-chip">{st}</span>
                              ))}
                            </div>
                          )}

                          <div className={`obs-v2-rationale ${isExpanded ? 'open' : ''}`}>
                            <p className="obs-v2-msg">{obs.message}</p>
                          </div>

                          <button
                            type="button"
                            className="obs-v2-toggle-btn"
                            onClick={() => toggleExpand(idKey)}
                          >
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            <span>{isExpanded ? 'Hide rationale' : 'Read full rationale'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 2: Direct Stock vs MF Cross-Asset Conflicts */}
              {showConflicts && conflictList.length > 0 && (
                <div className="obs-group-block">
                  <div className="obs-group-head">
                    <span>Cross-Asset Direct Equity vs Mutual Fund Conflicts</span>
                    <span className="mono obs-group-count">{conflictList.length}</span>
                  </div>
                  <div className="obs-cards-3col">
                    {conflictList.map((obs: any, idx: number) => {
                      const idKey = String(obs.id || `conf-${idx}`);
                      const directVal = Number(obs.direct_stock_val ?? 0);
                      const mfVal = Number(obs.mf_exposure_val ?? 0);
                      const totalVal = Number(obs.combined_total_val ?? directVal + mfVal);
                      const ltWeight = Number(obs.effective_lookthrough_weight_pct ?? 0);
                      const fundList = Array.isArray(obs.holding_funds) ? obs.holding_funds : [];

                      return (
                        <div
                          key={idKey}
                          className="obs-card-v2 info"
                          style={{ '--obs-accent': 'var(--accent-cyan, #06b6d4)' } as React.CSSProperties}
                        >
                          <div className="obs-v2-head">
                            <span className="obs-v2-cat">
                              <Scale size={14} color="var(--obs-ink, var(--accent-cyan))" />
                              <strong className="obs-v2-symbol">{obs.symbol}</strong>
                            </span>
                            <span className="obs-v2-sev mono">{ltWeight.toFixed(2)}% Look-Through</span>
                          </div>

                          <div className="obs-v2-conflict-kpis">
                            <div>
                              <span>Demat Direct</span>
                              <strong className="mono">{formatCurrency(directVal)}</strong>
                            </div>
                            <div>
                              <span>Via {fundList.length} MFs</span>
                              <strong className="mono">{formatCurrency(mfVal)}</strong>
                            </div>
                            <div>
                              <span>Combined</span>
                              <strong className="mono">{formatCurrency(totalVal)}</strong>
                            </div>
                          </div>

                          {fundList.length > 0 && (
                            <div className="obs-v2-chips">
                              <span className="obs-v2-chips-lbl">Top MF Holders:</span>
                              {fundList.slice(0, 2).map((hf: any) => (
                                <span key={hf.fund_name} className="obs-v2-stock-chip" title={hf.fund_name}>
                                  {shortenSchemeLabel(hf.fund_name, 16)} ({Number(hf.fund_weight).toFixed(1)}%)
                                </span>
                              ))}
                              {fundList.length > 2 && (
                                <span className="obs-v2-stock-chip">+{fundList.length - 2} MFs</span>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            className="mf-obs-resolve-btn"
                            onClick={() => {
                              setConflictStock(obs);
                              setIsConflictModalOpen(true);
                            }}
                          >
                            <Scale size={13} />
                            <span>Resolve Cross-Asset Conflict</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 3: Sector Crowding & Smart Beta Factor Risk */}
              {showSectorStyle && sectorStyleList.length > 0 && (
                <div className="obs-group-block">
                  <div className="obs-group-head">
                    <span>Sector Concentration &amp; Style Factor Tilts</span>
                    <span className="mono obs-group-count">{sectorStyleList.length}</span>
                  </div>
                  <div className="obs-cards-3col">
                    {sectorStyleList.map((obs: any, idx: number) => {
                      const idKey = String(obs.id || `sec-${idx}`);
                      const isExpanded = Boolean(expandedObsIds[idKey]);
                      const accent = severityColor(obs.severity);
                      const isSector = obs.category === 'SECTOR_CROWDING';
                      const combinedPct = Number(obs.combined_weight_pct ?? 0);
                      const benchPct = Number(obs.benchmark_weight_pct ?? 0);
                      const activeDelta = Number(obs.active_weight_pct ?? 0);
                      const fci = Number(obs.factor_concentration_index ?? 0);

                      return (
                        <div
                          key={idKey}
                          className={`obs-card-v2 ${obs.severity.toLowerCase()}`}
                          style={{ '--obs-accent': accent } as React.CSSProperties}
                        >
                          <div className="obs-v2-head">
                            <span className="obs-v2-cat">
                              {renderSeverityIcon(obs.severity)}
                              <span>{isSector ? 'SECTOR OVERWEIGHT' : 'FACTOR STYLE BIAS'}</span>
                            </span>
                            <span className="obs-v2-sev mono">{obs.severity}</span>
                          </div>

                          <div className="obs-v2-single-title">
                            {isSector ? obs.sector || obs.title : `Growth Style Concentration`}
                          </div>

                          {isSector ? (
                            <div className="obs-v2-sector-meter">
                              <div className="obs-v2-meter-top mono">
                                <span>Portfolio: <strong>{combinedPct.toFixed(1)}%</strong> vs Bench {benchPct.toFixed(1)}%</span>
                                <span style={{ color: accent, fontWeight: 800 }}>
                                  {activeDelta >= 0 ? '+' : ''}{activeDelta.toFixed(1)}%
                                </span>
                              </div>
                              <div className="obs-v2-meter-track">
                                <div
                                  className="obs-v2-meter-fill"
                                  style={{ width: `${Math.min(100, combinedPct * 2)}%`, background: accent }}
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="obs-v2-sector-meter">
                              <div className="obs-v2-meter-top mono">
                                <span>FCI Score: <strong>{fci.toFixed(1)}</strong></span>
                                <span style={{ color: accent, fontWeight: 800 }}>
                                  {String(obs.style_bias_rating || 'HIGH_BIAS').replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="obs-v2-meter-track">
                                <div
                                  className="obs-v2-meter-fill"
                                  style={{ width: `${Math.min(100, fci)}%`, background: accent }}
                                />
                              </div>
                            </div>
                          )}

                          <div className={`obs-v2-rationale ${isExpanded ? 'open' : ''}`}>
                            <p className="obs-v2-msg">{obs.message}</p>
                          </div>

                          <button
                            type="button"
                            className="obs-v2-toggle-btn"
                            onClick={() => toggleExpand(idKey)}
                          >
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            <span>{isExpanded ? 'Hide rationale' : 'Read full rationale'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Any fallback uncategorized observations */}
              {obsFilter === 'all' && otherList.length > 0 && (
                <div className="obs-group-block">
                  <div className="obs-group-head">
                    <span>Additional Findings</span>
                    <span className="mono obs-group-count">{otherList.length}</span>
                  </div>
                  <div className="obs-cards-2col">
                    {otherList.map((obs: any, idx: number) => (
                      <div key={idx} className={`obs-card-v2 ${obs.severity.toLowerCase()}`} style={{ '--obs-accent': severityColor(obs.severity) } as React.CSSProperties}>
                        <div className="obs-v2-head">
                          <span className="obs-v2-cat">{renderSeverityIcon(obs.severity)}<span>{obs.title}</span></span>
                          <span className="obs-v2-sev mono">{obs.severity}</span>
                        </div>
                        <p className="obs-v2-msg">{obs.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section 4: Actionable Optimization Steps */}
              {obsFilter === 'all' && optimization_suggestions && optimization_suggestions.length > 0 && (
                <div className="obs-group-block">
                  <div className="obs-group-head accent">
                    <span>Recommended Folio Optimization Actions</span>
                    <span className="mono obs-group-count">{optimization_suggestions.length}</span>
                  </div>
                  <div className="obs-cards-2col">
                    {optimization_suggestions.map((sug: any, i: number) => (
                      <div key={i} className="obs-sug-card-v2">
                        <div className="obs-v2-head">
                          <span className="obs-sug-action-pill">{String(sug.action || '').replace(/_/g, ' ')}</span>
                        </div>
                        <div className="obs-v2-pair-row">
                          <span className="obs-v2-fund-pill">{shortenSchemeLabel(sug.fund_b || sug.fund_a, 32)}</span>
                          <ArrowRight size={13} style={{ flexShrink: 0, color: 'var(--color-accent-2, #f59e0b)' }} />
                          <span className="obs-v2-fund-pill target">{shortenSchemeLabel(sug.fund_a, 32)}</span>
                        </div>
                        <p className="obs-v2-msg">{sug.recommendation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── Help / Methodology Modal ── */}
      <SectionHelpModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        content={SECTION_HELP_DATA[activeGuideKey] || SECTION_HELP_DATA.mfOverlap}
      />

      {/* ── Direct Stock vs MF Conflict Resolver Modal ── */}
      <DirectConflictResolverModal
        isOpen={isConflictModalOpen}
        onClose={() => setIsConflictModalOpen(false)}
        stock={conflictStock}
        accountId={accountId}
        onSuccess={() => {
          loadData();
        }}
      />
    </div>
  );
}
