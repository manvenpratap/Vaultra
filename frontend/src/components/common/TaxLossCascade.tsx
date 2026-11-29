import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { playMicroTickSound, playOrderFillSound } from '../../utils/soundService';
import './TaxLossCascade.css';

interface TaxLossCascadeProps {
  summary?: {
    total_realized_stcg?: number;
    total_realized_ltcg?: number;
    [key: string]: unknown;
  };
  opportunities?: Array<{
    id?: string;
    symbol?: string;
    unrealized_loss?: number;
    loss?: number;
    gain_type?: string;
    holding_type?: string;
    [key: string]: unknown;
  }>;
}

interface CascadeNode {
  id: string;
  label: string;
  sublabel: string;
  stage: 0 | 1 | 2;
  value: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CascadeLink {
  id: string;
  sourceId: string;
  targetId: string;
  sourceLabel: string;
  targetLabel: string;
  value: number;
  detail: string;
  sourceColor: string;
  targetColor: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  thickness: number;
  pathD: string;
}

type HoveredItem =
  | { type: 'node'; node: CascadeNode }
  | { type: 'link'; link: CascadeLink }
  | null;

const SVG_WIDTH = 920;
const SVG_HEIGHT = 310;
const NODE_WIDTH = 178;
const MARGIN_X = 24;
const MARGIN_TOP = 36;
const MARGIN_BOTTOM = 24;
const NODE_GAP = 18;
const LTCG_EXEMPTION = 125000;
const STCG_RATE = 0.20;
const LTCG_RATE = 0.125;

export const TaxLossCascade: React.FC<TaxLossCascadeProps> = ({
  summary,
  opportunities = [],
}) => {
  const svgWrapRef = useRef<HTMLDivElement | null>(null);

  // Candidate lot IDs (default: select all opportunities)
  const getOppId = (opp: NonNullable<TaxLossCascadeProps['opportunities']>[number], idx: number) =>
    opp.id || `${opp.symbol || 'LOT'}-${idx}`;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    return new Set(opportunities.map((o, i) => getOppId(o, i)));
  });

  // Sync selection when opportunities list changes (e.g. async load or filter change)
  useEffect(() => {
    setSelectedIds(new Set(opportunities.map((o, i) => getOppId(o, i))));
  }, [opportunities]);

  const [hovered, setHovered] = useState<HoveredItem>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Realized gains strictly from real props (no synthetic fallback)
  const realizedStcg = Math.max(0, Number(summary?.total_realized_stcg ?? 0));
  const realizedLtcg = Math.max(0, Number(summary?.total_realized_ltcg ?? 0));

  // Baseline statutory taxes (STCG @ 20%, LTCG @ 12.5% above ₹1.25L exemption)
  const baselineStcgTax = realizedStcg * STCG_RATE;
  const baselineLtcgTax = Math.max(0, realizedLtcg - LTCG_EXEMPTION) * LTCG_RATE;
  const grossTaxLiability = baselineStcgTax + baselineLtcgTax;

  // Calculate selected harvested losses
  const { harvestedStcl, harvestedLtcl, selectedLotsCount } = useMemo(() => {
    let stcl = 0;
    let ltcl = 0;
    let count = 0;

    opportunities.forEach((opp, idx) => {
      const id = getOppId(opp, idx);
      if (selectedIds.has(id)) {
        count++;
        const loss = Math.abs(Number(opp.unrealized_loss ?? opp.loss ?? 0));
        if (opp.gain_type === 'STCL' || opp.holding_type === 'ST') {
          stcl += loss;
        } else {
          ltcl += loss;
        }
      }
    });

    return { harvestedStcl: stcl, harvestedLtcl: ltcl, selectedLotsCount: count };
  }, [opportunities, selectedIds]);

  // Section 70/74 Set-off Waterfall:
  // 1. STCL offsets STCG first, then remaining STCL offsets LTCG
  const stclToStcg = Math.min(harvestedStcl, realizedStcg);
  const remainingStcl = Math.max(0, harvestedStcl - stclToStcg);
  const postStcg = Math.max(0, realizedStcg - stclToStcg);

  const stclToLtcg = Math.min(remainingStcl, realizedLtcg);
  const ltcgAfterStcl = Math.max(0, realizedLtcg - stclToLtcg);

  // 2. LTCL offsets LTCG only
  const ltclToLtcg = Math.min(harvestedLtcl, ltcgAfterStcl);
  const taxableLtcgAfterOffset = Math.max(0, ltcgAfterStcl - ltclToLtcg);
  const postLtcg = Math.max(0, taxableLtcgAfterOffset - LTCG_EXEMPTION);

  // Net Tax Post-Harvest & Tax Saved per bucket
  const netStcgTax = postStcg * STCG_RATE;
  const netLtcgTax = postLtcg * LTCG_RATE;
  const netTaxLiability = netStcgTax + netLtcgTax;

  const stcgTaxSaved = Math.max(0, baselineStcgTax - netStcgTax);
  const ltcgTaxSaved = Math.max(0, baselineLtcgTax - netLtcgTax);
  const instantTaxSaved = Math.max(0, grossTaxLiability - netTaxLiability);

  const animTaxSaved = useAnimatedCounter(instantTaxSaved, 380);
  const animNetTax = useAnimatedCounter(netTaxLiability, 380);

  const hasAnyRealData =
    realizedStcg > 0 || realizedLtcg > 0 || opportunities.length > 0;

  // Build D3 Horizontal Cascade Flow (STCL & LTCL -> STCG 20% & LTCG 12.5% -> Net Tax Saved / Net Tax Due)
  const { nodes, links } = useMemo(() => {
    if (!hasAnyRealData) {
      return { nodes: [] as CascadeNode[], links: [] as CascadeLink[] };
    }

    const colorScale = d3
      .scaleOrdinal<string, string>()
      .domain(['stcl', 'ltcl', 'stcg', 'ltcg', 'tax_saved', 'tax_due'])
      .range([
        'var(--loss-red, #ef4444)',
        'var(--accent-amber, #f59e0b)',
        'var(--accent-cyan, #00f5d4)',
        'var(--color-accent-hi, #6366f1)',
        'var(--profit-green, #10b981)',
        'var(--text-muted, #94a3b8)',
      ]);

    const stage0Items = [
      {
        id: 'stcl',
        label: 'STCL Shield',
        sublabel: 'Sec 70 · Offsets STCG & LTCG',
        value: harvestedStcl,
        color: colorScale('stcl'),
      },
      {
        id: 'ltcl',
        label: 'LTCL Shield',
        sublabel: 'Sec 70 · Offsets LTCG only',
        value: harvestedLtcl,
        color: colorScale('ltcl'),
      },
    ].filter((it) => it.value > 0);

    const stage1Items = [
      {
        id: 'stcg',
        label: 'Realized STCG (20%)',
        sublabel: `Post-offset: ${formatCurrency(postStcg)}`,
        value: realizedStcg,
        color: colorScale('stcg'),
      },
      {
        id: 'ltcg',
        label: 'Realized LTCG (12.5%)',
        sublabel: `Exemption: ₹1.25L · Taxable: ${formatCurrency(postLtcg)}`,
        value: realizedLtcg,
        color: colorScale('ltcg'),
      },
    ].filter((it) => it.value > 0);

    const stage2Items = [
      {
        id: 'tax_saved',
        label: 'Net Tax Saved',
        sublabel: 'Instant Sec 70/74 shield',
        value: instantTaxSaved,
        color: colorScale('tax_saved'),
      },
      {
        id: 'tax_due',
        label: 'Post-Harvest Tax Due',
        sublabel: 'Remaining statutory liability',
        value: netTaxLiability,
        color: colorScale('tax_due'),
      },
    ].filter((it) => it.value > 0);

    const stages = [stage0Items, stage1Items, stage2Items];
    const usableHeight = SVG_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM;
    const innerWidth = SVG_WIDTH - MARGIN_X * 2 - NODE_WIDTH;
    const stageX = [
      MARGIN_X,
      MARGIN_X + innerWidth / 2,
      MARGIN_X + innerWidth,
    ];

    const computedNodes: CascadeNode[] = [];
    const nodeMap = new Map<string, CascadeNode>();

    stages.forEach((items, sIdx) => {
      if (items.length === 0) return;
      const stageTotal = items.reduce((s, it) => s + it.value, 0) || 1;
      const totalGap = Math.max(0, (items.length - 1) * NODE_GAP);
      const availH = Math.max(70, usableHeight - totalGap);

      const heightScale = d3
        .scaleLinear()
        .domain([0, stageTotal])
        .range([0, availH]);

      const minNodeH = 44;
      const rawHeights = items.map((it) => Math.max(minNodeH, heightScale(it.value)));
      const rawSum = rawHeights.reduce((s, h) => s + h, 0);
      const normFactor = rawSum > availH ? availH / rawSum : 1;

      const totalBlockH = rawHeights.reduce((s, h) => s + h * normFactor, 0) + totalGap;
      let currY = MARGIN_TOP + Math.max(0, (usableHeight - totalBlockH) / 2);

      items.forEach((it, idx) => {
        const h = rawHeights[idx] * normFactor;
        const node: CascadeNode = {
          id: it.id,
          label: it.label,
          sublabel: it.sublabel,
          stage: sIdx as 0 | 1 | 2,
          value: it.value,
          color: it.color,
          x: stageX[sIdx],
          y: currY,
          width: NODE_WIDTH,
          height: h,
        };
        computedNodes.push(node);
        nodeMap.set(node.id, node);
        currY += h + NODE_GAP;
      });
    });

    interface RawLink {
      sourceId: string;
      targetId: string;
      value: number;
      detail: string;
    }

    const rawLinks: RawLink[] = [];

    // Stage 0 -> Stage 1 (Loss Set-off)
    if (stclToStcg > 0) {
      rawLinks.push({
        sourceId: 'stcl',
        targetId: 'stcg',
        value: stclToStcg,
        detail: 'STCL offsetting STCG @ 20% (Sec 70)',
      });
    }
    if (stclToLtcg > 0) {
      rawLinks.push({
        sourceId: 'stcl',
        targetId: 'ltcg',
        value: stclToLtcg,
        detail: 'Remaining STCL spilling over to offset LTCG @ 12.5%',
      });
    }
    if (ltclToLtcg > 0) {
      rawLinks.push({
        sourceId: 'ltcl',
        targetId: 'ltcg',
        value: ltclToLtcg,
        detail: 'LTCL offsetting LTCG @ 12.5% (Sec 70)',
      });
    }

    // Stage 1 -> Stage 2 (Tax Saved & Remaining Tax Due)
    if (stcgTaxSaved > 0) {
      rawLinks.push({
        sourceId: 'stcg',
        targetId: 'tax_saved',
        value: stcgTaxSaved,
        detail: '20% STCG tax saved via STCL shield',
      });
    }
    if (ltcgTaxSaved > 0) {
      rawLinks.push({
        sourceId: 'ltcg',
        targetId: 'tax_saved',
        value: ltcgTaxSaved,
        detail: '12.5% LTCG tax saved above ₹1.25L exemption',
      });
    }
    if (netStcgTax > 0) {
      rawLinks.push({
        sourceId: 'stcg',
        targetId: 'tax_due',
        value: netStcgTax,
        detail: 'Remaining 20% tax on unshielded STCG',
      });
    }
    if (netLtcgTax > 0) {
      rawLinks.push({
        sourceId: 'ltcg',
        targetId: 'tax_due',
        value: netLtcgTax,
        detail: 'Remaining 12.5% tax on LTCG above ₹1.25L exemption',
      });
    }

    const outOffset = new Map<string, number>();
    const inOffset = new Map<string, number>();
    computedNodes.forEach((n) => {
      outOffset.set(n.id, n.y);
      inOffset.set(n.id, n.y);
    });

    const outTotalByNode = new Map<string, number>();
    const inTotalByNode = new Map<string, number>();
    rawLinks.forEach((l) => {
      outTotalByNode.set(l.sourceId, (outTotalByNode.get(l.sourceId) || 0) + l.value);
      inTotalByNode.set(l.targetId, (inTotalByNode.get(l.targetId) || 0) + l.value);
    });

    const maxLinkVal = d3.max(rawLinks, (l) => l.value) || 1;
    const thicknessScale = d3
      .scaleLinear()
      .domain([0, maxLinkVal])
      .range([4, 30]);

    const linkGenerator = d3
      .linkHorizontal<{ x0: number; y0: number; x1: number; y1: number }, [number, number]>()
      .source((d) => [d.x0, d.y0])
      .target((d) => [d.x1, d.y1]);

    const computedLinks: CascadeLink[] = [];

    rawLinks.forEach((rl, idx) => {
      const src = nodeMap.get(rl.sourceId);
      const dst = nodeMap.get(rl.targetId);
      if (!src || !dst || rl.value <= 0) return;

      const srcOutTotal = outTotalByNode.get(src.id) || src.value || 1;
      const dstInTotal = inTotalByNode.get(dst.id) || dst.value || 1;

      const srcSlot = (rl.value / srcOutTotal) * src.height;
      const dstSlot = (rl.value / dstInTotal) * dst.height;
      const thickness = Math.max(
        3,
        Math.min(thicknessScale(rl.value), Math.min(srcSlot, dstSlot) * 0.85)
      );

      const y0Start = outOffset.get(src.id) ?? src.y;
      const y1Start = inOffset.get(dst.id) ?? dst.y;

      const y0 = y0Start + srcSlot / 2;
      const y1 = y1Start + dstSlot / 2;

      outOffset.set(src.id, y0Start + srcSlot);
      inOffset.set(dst.id, y1Start + dstSlot);

      const x0 = src.x + src.width;
      const x1 = dst.x;
      const pathD = linkGenerator({ x0, y0, x1, y1 }) || '';

      computedLinks.push({
        id: `cascade_${idx}_${src.id}_${dst.id}`,
        sourceId: src.id,
        targetId: dst.id,
        sourceLabel: src.label,
        targetLabel: dst.label,
        value: rl.value,
        detail: rl.detail,
        sourceColor: src.color,
        targetColor: dst.color,
        x0,
        y0,
        x1,
        y1,
        thickness,
        pathD,
      });
    });

    return { nodes: computedNodes, links: computedLinks };
  }, [
    hasAnyRealData,
    harvestedStcl,
    harvestedLtcl,
    realizedStcg,
    realizedLtcg,
    postStcg,
    postLtcg,
    stclToStcg,
    stclToLtcg,
    ltclToLtcg,
    stcgTaxSaved,
    ltcgTaxSaved,
    netStcgTax,
    netLtcgTax,
    instantTaxSaved,
    netTaxLiability,
  ]);

  // Connected-path highlighting on hover
  const { activeNodeIds, activeLinkIds } = useMemo(() => {
    const nIds = new Set<string>();
    const lIds = new Set<string>();
    if (!hovered) return { activeNodeIds: nIds, activeLinkIds: lIds };

    if (hovered.type === 'link') {
      lIds.add(hovered.link.id);
      nIds.add(hovered.link.sourceId);
      nIds.add(hovered.link.targetId);
    } else {
      nIds.add(hovered.node.id);
      links.forEach((l) => {
        if (l.sourceId === hovered.node.id || l.targetId === hovered.node.id) {
          lIds.add(l.id);
          nIds.add(l.sourceId);
          nIds.add(l.targetId);
        }
      });
    }
    return { activeNodeIds: nIds, activeLinkIds: lIds };
  }, [hovered, links]);

  const handleMouseMove = (e: React.MouseEvent<SVGElement>) => {
    if (!svgWrapRef.current) return;
    const rect = svgWrapRef.current.getBoundingClientRect();
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  // Toggle single lot
  const handleToggleLot = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
    playMicroTickSound();
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(opportunities.map((o, i) => getOppId(o, i))));
    playOrderFillSound();
  };

  const handleClearAll = () => {
    setSelectedIds(new Set());
    playMicroTickSound();
  };

  return (
    <div className="tax-cascade-card">
      {/* Header */}
      <div className="tax-cascade-header">
        <div className="tax-cascade-title-group">
          <ShieldCheck size={18} color="var(--profit-green)" />
          <div>
            <h4 className="tax-cascade-title">
              Section 70/74 Tax-Harvesting Loss Cascade Matrix
            </h4>
            <span className="tax-cascade-subtitle">
              Interactive statutory capital loss set-off · STCG (20%) &amp; LTCG (12.5% above ₹1.25L)
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={handleSelectAll}
            disabled={opportunities.length === 0}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            Select All ({opportunities.length})
          </button>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={handleClearAll}
            disabled={selectedIds.size === 0}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            Clear All
          </button>
        </div>
      </div>

      {/* Empty state when all real figures are 0 */}
      {!hasAnyRealData ? (
        <div className="tax-cascade-empty">
          <ShieldCheck size={28} color="var(--text-muted)" />
          <div className="tax-cascade-empty-title">No Tax-Loss Cascade Data Available</div>
          <p className="tax-cascade-empty-desc">
            No realized capital gains (STCG/LTCG) or unrealized loss lots were reported for this period.
          </p>
        </div>
      ) : (
        <>
          {/* D3.js Horizontal Set-off Cascade SVG */}
          <div
            className="tax-cascade-svg-wrap"
            ref={svgWrapRef}
            onMouseLeave={() => {
              setHovered(null);
              setTooltipPos(null);
            }}
          >
            <svg
              className="tax-cascade-svg"
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Section 70/74 Tax-Loss Harvesting Offset Cascade"
            >
              {/* Stage Headers */}
              <text x={MARGIN_X} y={18} className="tax-stage-label">
                1. LOSS SHIELD (STCL &amp; LTCL)
              </text>
              <text x={MARGIN_X + (SVG_WIDTH - MARGIN_X * 2 - NODE_WIDTH) / 2} y={18} className="tax-stage-label">
                2. REALIZED GAINS (SEC 70/74)
              </text>
              <text x={SVG_WIDTH - MARGIN_X - NODE_WIDTH} y={18} className="tax-stage-label">
                3. NET TAX IMPACT
              </text>

              {/* Flow Ribbons via d3.linkHorizontal() */}
              <g className="tax-cascade-links">
                {links.map((link) => {
                  const isHighlighted = !hovered || activeLinkIds.has(link.id);
                  return (
                    <path
                      key={link.id}
                      d={link.pathD}
                      fill="none"
                      stroke={link.sourceColor}
                      strokeWidth={link.thickness}
                      strokeLinecap="round"
                      className={`tax-cascade-link ${isHighlighted ? 'active' : 'dimmed'}`}
                      onMouseEnter={(e) => {
                        setHovered({ type: 'link', link });
                        handleMouseMove(e);
                      }}
                      onMouseMove={handleMouseMove}
                    />
                  );
                })}
              </g>

              {/* Cascade Nodes */}
              <g className="tax-cascade-nodes">
                {nodes.map((node) => {
                  const isHighlighted = !hovered || activeNodeIds.has(node.id);
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      className={`tax-cascade-node ${isHighlighted ? 'active' : 'dimmed'}`}
                      onMouseEnter={(e) => {
                        setHovered({ type: 'node', node });
                        handleMouseMove(e);
                      }}
                      onMouseMove={handleMouseMove}
                    >
                      <rect
                        width={node.width}
                        height={node.height}
                        rx={8}
                        ry={8}
                        className="tax-node-bg"
                        style={{ stroke: node.color }}
                      />
                      <rect
                        width={5}
                        height={node.height}
                        rx={3}
                        ry={3}
                        fill={node.color}
                      />
                      <text x={14} y={Math.min(20, node.height * 0.36)} className="tax-node-title">
                        {node.label}
                      </text>
                      <text x={14} y={Math.min(38, node.height * 0.68)} className="tax-node-value mono">
                        {formatCurrency(node.value)}
                      </text>
                      {node.height >= 54 && (
                        <text x={14} y={node.height - 10} className="tax-node-sub">
                          {node.sublabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Floating ₹ Tooltip */}
            {hovered && tooltipPos && (
              <div
                className="tax-cascade-tooltip"
                style={{
                  left: Math.min(tooltipPos.x + 14, 620),
                  top: Math.max(8, tooltipPos.y - 12),
                }}
              >
                {hovered.type === 'link' ? (
                  <>
                    <div className="tax-tooltip-title">
                      {hovered.link.sourceLabel} → {hovered.link.targetLabel}
                    </div>
                    <div className="tax-tooltip-val mono">
                      {formatCurrency(hovered.link.value)}
                    </div>
                    <div className="tax-tooltip-sub">{hovered.link.detail}</div>
                  </>
                ) : (
                  <>
                    <div className="tax-tooltip-title">{hovered.node.label}</div>
                    <div className="tax-tooltip-val mono">
                      {formatCurrency(hovered.node.value)}
                    </div>
                    <div className="tax-tooltip-sub">{hovered.node.sublabel}</div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Interactive Loss Shield Lot Selector */}
          <div className="tax-bucket-box" style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="tax-bucket-title">
                Active Loss Shield Lots ({selectedLotsCount} / {opportunities.length})
              </div>
              <span className="mono text-emerald" style={{ fontSize: '11px', fontWeight: 700 }}>
                STCL: {formatCurrency(harvestedStcl)} · LTCL: {formatCurrency(harvestedLtcl)}
              </span>
            </div>

            <div className="tax-lot-chip-list">
              {opportunities.length === 0 ? (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  No unrealized loss lots available for harvesting.
                </span>
              ) : (
                opportunities.map((opp, idx) => {
                  const id = getOppId(opp, idx);
                  const isSelected = selectedIds.has(id);
                  const loss = Math.abs(Number(opp.unrealized_loss ?? opp.loss ?? 0));

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleToggleLot(id)}
                      className={`tax-lot-pill ${isSelected ? 'selected' : ''}`}
                      title={`Click to ${isSelected ? 'exclude' : 'include'} ${opp.symbol} in tax harvesting`}
                    >
                      <span>{isSelected ? '✓' : '+'}</span>
                      <strong>{opp.symbol}</strong>
                      <span className="mono text-rose">-{formatCurrency(loss)}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Tax Savings Summary Banner */}
          <div className="tax-savings-banner">
            <div>
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Instant Statutory Tax Saved
              </span>
              <div className="tax-savings-num mono">
                {formatCurrency(Math.round(animTaxSaved))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Original Tax Due: </span>
                <strong className="mono" style={{ color: 'var(--loss-red)', marginLeft: '4px' }}>
                  {formatCurrency(grossTaxLiability)}
                </strong>
              </div>

              <div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Post-Harvest Net Due: </span>
                <strong className="mono" style={{ color: 'var(--profit-green)', marginLeft: '4px' }}>
                  {formatCurrency(Math.round(animNetTax))}
                </strong>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
