import React, { useState, useMemo } from 'react';
import * as d3 from 'd3';
import { GitCommit, Activity } from 'lucide-react';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';
import './CapitalSankeyFlow.css';

interface CapitalSankeyFlowProps {
  analyzerData: any;
  totalWealth?: number;
}

interface SankeyNode {
  id: string;
  label: string;
  stage: 0 | 1 | 2;
  value: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SankeyLink {
  id: string;
  sourceId: string;
  targetId: string;
  sourceLabel: string;
  targetLabel: string;
  value: number;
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
  | { type: 'node'; node: SankeyNode }
  | { type: 'link'; link: SankeyLink }
  | null;

const SVG_WIDTH = 960;
const SVG_HEIGHT = 440;
const NODE_WIDTH = 164;
const MARGIN_X = 28;
const MARGIN_TOP = 38;
const MARGIN_BOTTOM = 42;
const NODE_GAP = 14;

const PALETTE = [
  '#38bdf8',
  '#a855f7',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#06b6d4',
  '#818cf8',
  '#ec4899',
];

export const CapitalSankeyFlow: React.FC<CapitalSankeyFlowProps> = ({
  analyzerData,
  totalWealth: rawTotal,
}) => {
  const [hovered, setHovered] = useState<HoveredItem>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [isFlowActive, setIsFlowActive] = useState<boolean>(true);

  const { nodes, links, totalCapital } = useMemo(() => {
    if (!analyzerData) {
      return { nodes: [] as SankeyNode[], links: [] as SankeyLink[], totalCapital: 0 };
    }

    const colorScale = d3.scaleOrdinal<string, string>().range(PALETTE);

    // 1. Stage 0: Family Vaults (real accounts_breakdown)
    const rawAccounts: any[] =
      analyzerData.accounts_breakdown ||
      analyzerData.vaults ||
      analyzerData.accounts ||
      [];

    const vaultItems = rawAccounts
      .map((acc: any, idx: number) => {
        const id = String(acc.account_id || acc.id || acc.user_id || `vault_${idx}`);
        const label = String(acc.label || acc.user_id || acc.account_id || `Vault ${idx + 1}`);
        const stockVal = Number(acc.stock_value || 0);
        const mfVal = Number(acc.mf_value || 0);
        const cashVal = Number(acc.cash_balance || 0);
        const explicitTotal = Number(acc.total_account_value ?? acc.value ?? 0);
        const computedSum = stockVal + mfVal + cashVal;
        const value = explicitTotal > 0 ? explicitTotal : computedSum;
        return {
          id: `vault_${id}`,
          rawId: id,
          label,
          stockVal,
          mfVal,
          cashVal,
          value,
          color: acc.color || colorScale(`vault_${id}`),
        };
      })
      .filter((v) => v.value > 0);

    // 2. Stage 1: Asset Classes (real asset_allocation or summed from vaults)
    const alloc = analyzerData.asset_allocation || {};
    const stocksTotal = Number(
      alloc.stocks ??
        analyzerData.stocks?.total_value ??
        vaultItems.reduce((s, v) => s + v.stockVal, 0)
    );
    const mfTotal = Number(
      alloc.mutual_funds ??
        analyzerData.mf?.total_value ??
        vaultItems.reduce((s, v) => s + v.mfVal, 0)
    );
    const cashTotal = Number(
      alloc.cash ??
        analyzerData.cash?.total_value ??
        vaultItems.reduce((s, v) => s + v.cashVal, 0)
    );

    const assetItems = [
      { id: 'asset_stocks', label: 'Direct Equity', value: stocksTotal, color: '#f59e0b' },
      { id: 'asset_mf', label: 'Mutual Funds & ETFs', value: mfTotal, color: '#a855f7' },
      { id: 'asset_cash', label: 'Liquid Cash', value: cashTotal, color: '#10b981' },
    ].filter((a) => a.value > 0);

    const effectiveTotal =
      rawTotal && rawTotal > 0
        ? rawTotal
        : Number(analyzerData.family_total_value || 0) ||
          assetItems.reduce((s, a) => s + a.value, 0) ||
          vaultItems.reduce((s, v) => s + v.value, 0);

    if (effectiveTotal <= 0 || (vaultItems.length === 0 && assetItems.length === 0)) {
      return { nodes: [] as SankeyNode[], links: [] as SankeyLink[], totalCapital: 0 };
    }

    // 3. Stage 2: Sectors / Buckets (real sector_breakdown + non-equity buckets if present)
    const rawSectors: any[] = Array.isArray(analyzerData.sector_breakdown)
      ? analyzerData.sector_breakdown.filter((s: any) => Number(s.value || 0) > 0)
      : [];

    const sortedSectors = [...rawSectors].sort((a, b) => Number(b.value) - Number(a.value));
    const maxSectorNodes = 6;
    const topSectors = sortedSectors.slice(0, maxSectorNodes);
    const otherSectorsVal = sortedSectors
      .slice(maxSectorNodes)
      .reduce((sum, s) => sum + Number(s.value || 0), 0);

    const bucketItems: Array<{ id: string; label: string; value: number; color: string; isSector: boolean }> =
      topSectors.map((sec: any, idx: number) => ({
        id: `sec_${idx}_${String(sec.sector || 'Unknown').replace(/\W+/g, '_')}`,
        label: String(sec.sector || 'Unclassified'),
        value: Number(sec.value || 0),
        color: colorScale(`sec_${sec.sector || idx}`),
        isSector: true,
      }));

    if (otherSectorsVal > 0) {
      bucketItems.push({
        id: 'sec_other',
        label: 'Other Sectors',
        value: otherSectorsVal,
        color: '#64748b',
        isSector: true,
      });
    }

    const totalSectorValue = bucketItems.reduce((s, b) => s + b.value, 0);

    // Include Mutual Funds & Cash buckets in Stage 2 if they are not already covered by sector_breakdown
    if (mfTotal > 0 && totalSectorValue <= stocksTotal * 1.05) {
      bucketItems.push({
        id: 'bucket_mf',
        label: 'MF & ETF Schemes',
        value: mfTotal,
        color: '#a855f7',
        isSector: false,
      });
    }
    if (cashTotal > 0) {
      bucketItems.push({
        id: 'bucket_cash',
        label: 'Cash & Margin Reserve',
        value: cashTotal,
        color: '#10b981',
        isSector: false,
      });
    }
    if (bucketItems.length === 0) {
      // Fallback to asset-class buckets if no sector_breakdown was returned
      assetItems.forEach((a) => {
        bucketItems.push({
          id: `bucket_${a.id}`,
          label: a.label,
          value: a.value,
          color: a.color,
          isSector: false,
        });
      });
    }

    // Compute D3 linear scales for vertical node sizing per stage
    const stageX = [
      MARGIN_X,
      SVG_WIDTH / 2 - NODE_WIDTH / 2,
      SVG_WIDTH - MARGIN_X - NODE_WIDTH,
    ];
    const usableHeight = SVG_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM;

    const stageData: Array<Array<{ id: string; label: string; value: number; color: string }>> = [
      vaultItems,
      assetItems,
      bucketItems,
    ];

    const computedNodes: SankeyNode[] = [];
    const nodeMap = new Map<string, SankeyNode>();

    stageData.forEach((items, sIdx) => {
      if (items.length === 0) return;
      const stageTotal = items.reduce((s, it) => s + it.value, 0) || 1;
      const totalGap = Math.max(0, (items.length - 1) * NODE_GAP);
      const availH = Math.max(80, usableHeight - totalGap);

      const heightScale = d3
        .scaleLinear()
        .domain([0, stageTotal])
        .range([0, availH]);

      // Ensure minimum readable height of 26px while keeping total within availH
      const rawHeights = items.map((it) => Math.max(26, heightScale(it.value)));
      const rawSum = rawHeights.reduce((s, h) => s + h, 0);
      const normFactor = rawSum > availH ? availH / rawSum : 1;

      const totalBlockHeight = rawHeights.reduce((s, h) => s + h * normFactor, 0) + totalGap;
      let currY = MARGIN_TOP + Math.max(0, (usableHeight - totalBlockHeight) / 2);

      items.forEach((it, idx) => {
        const h = rawHeights[idx] * normFactor;
        const node: SankeyNode = {
          id: it.id,
          label: it.label,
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

    // Build raw link pairs (Stage 0 -> Stage 1, and Stage 1 -> Stage 2)
    interface RawLink {
      sourceId: string;
      targetId: string;
      value: number;
    }
    const rawLinks: RawLink[] = [];

    // Stage 0 -> Stage 1: use exact per-vault stock/mf/cash values when available
    vaultItems.forEach((v) => {
      const hasBreakdown = v.stockVal > 0 || v.mfVal > 0 || v.cashVal > 0;
      if (hasBreakdown) {
        if (v.stockVal > 0 && nodeMap.has('asset_stocks')) {
          rawLinks.push({ sourceId: v.id, targetId: 'asset_stocks', value: v.stockVal });
        }
        if (v.mfVal > 0 && nodeMap.has('asset_mf')) {
          rawLinks.push({ sourceId: v.id, targetId: 'asset_mf', value: v.mfVal });
        }
        if (v.cashVal > 0 && nodeMap.has('asset_cash')) {
          rawLinks.push({ sourceId: v.id, targetId: 'asset_cash', value: v.cashVal });
        }
      } else {
        const assetSum = assetItems.reduce((s, a) => s + a.value, 0) || 1;
        assetItems.forEach((a) => {
          const val = (v.value * a.value) / assetSum;
          if (val > 0) {
            rawLinks.push({ sourceId: v.id, targetId: a.id, value: val });
          }
        });
      }
    });

    // Stage 1 -> Stage 2: link Asset Classes to Sector & Bucket nodes
    const sectorBuckets = bucketItems.filter((b) => b.isSector);
    const hasSectorBuckets = sectorBuckets.length > 0;

    if (hasSectorBuckets) {
      const sectorSum = sectorBuckets.reduce((s, b) => s + b.value, 0) || 1;
      const mfInSectors = sectorSum > stocksTotal * 1.05 && mfTotal > 0;
      const equityPool = mfInSectors ? stocksTotal + mfTotal : stocksTotal || sectorSum;

      if (nodeMap.has('asset_stocks')) {
        const stockShare = mfInSectors ? stocksTotal / equityPool : 1;
        sectorBuckets.forEach((sec) => {
          const val = sec.value * stockShare;
          if (val > 0) {
            rawLinks.push({ sourceId: 'asset_stocks', targetId: sec.id, value: val });
          }
        });
      }

      if (nodeMap.has('asset_mf')) {
        if (mfInSectors) {
          const mfShare = mfTotal / equityPool;
          sectorBuckets.forEach((sec) => {
            const val = sec.value * mfShare;
            if (val > 0) {
              rawLinks.push({ sourceId: 'asset_mf', targetId: sec.id, value: val });
            }
          });
        } else if (nodeMap.has('bucket_mf')) {
          rawLinks.push({ sourceId: 'asset_mf', targetId: 'bucket_mf', value: mfTotal });
        }
      }

      if (nodeMap.has('asset_cash') && nodeMap.has('bucket_cash')) {
        rawLinks.push({ sourceId: 'asset_cash', targetId: 'bucket_cash', value: cashTotal });
      }
    } else {
      assetItems.forEach((a) => {
        const targetId = `bucket_${a.id}`;
        if (nodeMap.has(targetId)) {
          rawLinks.push({ sourceId: a.id, targetId, value: a.value });
        }
      });
    }

    // Track outgoing and incoming port offsets so Sankey ribbons stack cleanly on each node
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

    // D3 horizontal cubic-bezier path generator
    const linkGenerator = d3
      .linkHorizontal<{ x0: number; y0: number; x1: number; y1: number }, [number, number]>()
      .source((d) => [d.x0, d.y0])
      .target((d) => [d.x1, d.y1]);

    const computedLinks: SankeyLink[] = [];

    rawLinks.forEach((rl, idx) => {
      const src = nodeMap.get(rl.sourceId);
      const dst = nodeMap.get(rl.targetId);
      if (!src || !dst || rl.value <= 0) return;

      const srcOutTotal = outTotalByNode.get(src.id) || src.value || 1;
      const dstInTotal = inTotalByNode.get(dst.id) || dst.value || 1;

      const srcThickness = (rl.value / srcOutTotal) * src.height;
      const dstThickness = (rl.value / dstInTotal) * dst.height;
      const thickness = Math.max(2, Math.min(srcThickness, dstThickness));

      const y0Start = outOffset.get(src.id) ?? src.y;
      const y1Start = inOffset.get(dst.id) ?? dst.y;

      const y0 = y0Start + srcThickness / 2;
      const y1 = y1Start + dstThickness / 2;

      outOffset.set(src.id, y0Start + srcThickness);
      inOffset.set(dst.id, y1Start + dstThickness);

      const x0 = src.x + src.width;
      const x1 = dst.x;

      const pathD = linkGenerator({ x0, y0, x1, y1 }) || '';

      computedLinks.push({
        id: `link_${idx}_${src.id}_${dst.id}`,
        sourceId: src.id,
        targetId: dst.id,
        sourceLabel: src.label,
        targetLabel: dst.label,
        value: rl.value,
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

    return {
      nodes: computedNodes,
      links: computedLinks,
      totalCapital: effectiveTotal,
    };
  }, [analyzerData, rawTotal]);

  // Determine which nodes and links are highlighted on hover
  const { activeNodeIds, activeLinkIds } = useMemo(() => {
    const nIds = new Set<string>();
    const lIds = new Set<string>();

    if (!hovered) return { activeNodeIds: nIds, activeLinkIds: lIds };

    if (hovered.type === 'link') {
      lIds.add(hovered.link.id);
      nIds.add(hovered.link.sourceId);
      nIds.add(hovered.link.targetId);
    } else if (hovered.type === 'node') {
      const targetId = hovered.node.id;
      nIds.add(targetId);
      links.forEach((l) => {
        if (l.sourceId === targetId || l.targetId === targetId) {
          lIds.add(l.id);
          nIds.add(l.sourceId);
          nIds.add(l.targetId);
        }
      });
    }

    return { activeNodeIds: nIds, activeLinkIds: lIds };
  }, [hovered, links]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleHoverNode = (node: SankeyNode) => {
    if (hovered?.type !== 'node' || hovered.node.id !== node.id) {
      playMicroTickSound();
    }
    setHovered({ type: 'node', node });
  };

  const handleHoverLink = (link: SankeyLink) => {
    if (hovered?.type !== 'link' || hovered.link.id !== link.id) {
      playMicroTickSound();
    }
    setHovered({ type: 'link', link });
  };

  const stageLabel = (stage: 0 | 1 | 2) =>
    stage === 0 ? 'Family Vault' : stage === 1 ? 'Asset Class' : 'Sector / Bucket';

  return (
    <div className="sankey-flow-container">
      {/* Header & Controls */}
      <div className="sankey-flow-header">
        <div className="sankey-flow-title-group">
          <GitCommit size={18} color="var(--accent-cyan)" />
          <div>
            <h4 className="sankey-flow-title">Capital Sankey Allocation Flow</h4>
            <span className="sankey-flow-subtitle">
              Family Vaults → Asset Classes → Sectors &amp; Buckets
            </span>
          </div>
        </div>

        <button
          type="button"
          className="spectra-preset-chip"
          onClick={() => setIsFlowActive((prev) => !prev)}
          style={{ fontSize: '11px', padding: '4px 10px' }}
          data-tooltip="Toggle animated capital flow stream along Sankey ribbons"
        >
          <Activity size={11} style={{ marginRight: '4px' }} />
          Stream: {isFlowActive ? 'ACTIVE' : 'STATIC'}
        </button>
      </div>

      {/* Viewport */}
      <div
        className="sankey-flow-viewport"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setHovered(null);
          setTooltipPos(null);
        }}
      >
        {nodes.length === 0 || totalCapital <= 0 ? (
          <div className="sankey-flow-empty">
            No live vault or asset allocation data available for Sankey flow mapping.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            className="sankey-flow-svg"
            role="img"
            aria-label="Family Vaults to Asset Classes to Sectors Sankey Flow"
          >
            <defs>
              {links.map((l) => (
                <linearGradient
                  key={`grad_${l.id}`}
                  id={`grad_${l.id}`}
                  gradientUnits="userSpaceOnUse"
                  x1={l.x0}
                  y1={l.y0}
                  x2={l.x1}
                  y2={l.y1}
                >
                  <stop offset="0%" stopColor={l.sourceColor} />
                  <stop offset="100%" stopColor={l.targetColor} />
                </linearGradient>
              ))}
            </defs>

            {/* Stage Column Headers */}
            <g className="sankey-stage-headers">
              <text x={MARGIN_X} y={20} className="sankey-stage-label">
                FAMILY VAULTS
              </text>
              <text x={SVG_WIDTH / 2} y={20} textAnchor="middle" className="sankey-stage-label">
                ASSET CLASSES
              </text>
              <text
                x={SVG_WIDTH - MARGIN_X}
                y={20}
                textAnchor="end"
                className="sankey-stage-label"
              >
                SECTORS &amp; BUCKETS
              </text>
            </g>

            {/* D3 Cubic-Bezier Sankey Ribbons */}
            <g className="sankey-links-layer">
              {links.map((l) => {
                const isHighlighted = hovered ? activeLinkIds.has(l.id) : false;
                const isDimmed = hovered ? !isHighlighted : false;

                return (
                  <g key={l.id}>
                    <path
                      d={l.pathD}
                      fill="none"
                      stroke={`url(#grad_${l.id})`}
                      strokeWidth={isHighlighted ? l.thickness * 1.12 : l.thickness}
                      strokeOpacity={isHighlighted ? 0.78 : isDimmed ? 0.06 : 0.34}
                      className={`sankey-ribbon ${isFlowActive ? 'is-flowing' : ''}`}
                      onMouseEnter={() => handleHoverLink(l)}
                      onMouseLeave={() => setHovered(null)}
                    />
                  </g>
                );
              })}
            </g>

            {/* Stage Nodes */}
            <g className="sankey-nodes-layer">
              {nodes.map((n) => {
                const isHighlighted = hovered ? activeNodeIds.has(n.id) : false;
                const isDimmed = hovered ? !isHighlighted : false;
                const pct = ((n.value / totalCapital) * 100).toFixed(1);
                const truncatedLabel =
                  n.label.length > 20 ? `${n.label.slice(0, 18)}…` : n.label;

                return (
                  <g
                    key={n.id}
                    className="sankey-node-group"
                    style={{ opacity: isDimmed ? 0.32 : 1 }}
                    onMouseEnter={() => handleHoverNode(n)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <rect
                      x={n.x}
                      y={n.y}
                      width={n.width}
                      height={n.height}
                      rx={6}
                      className={`sankey-node-rect ${isHighlighted ? 'is-active' : ''}`}
                      style={{
                        stroke: isHighlighted ? n.color : undefined,
                        strokeWidth: isHighlighted ? 1.75 : 1,
                      }}
                    />
                    <rect
                      x={n.x}
                      y={n.y}
                      width={4}
                      height={n.height}
                      rx={2}
                      fill={n.color}
                    />
                    <text
                      x={n.x + 11}
                      y={n.y + (n.height < 36 ? n.height / 2 + 3 : 16)}
                      className="sankey-node-title"
                    >
                      {truncatedLabel}
                    </text>
                    {n.height >= 36 && (
                      <text
                        x={n.x + 11}
                        y={n.y + 30}
                        className="sankey-node-meta"
                        fill={n.color}
                      >
                        {formatCurrency(n.value)} ({pct}%)
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Interactive Hover Tooltip */}
        {hovered && tooltipPos && (
          <div
            className="sankey-flow-hud"
            style={{
              left: `${Math.min(Math.max(tooltipPos.x + 14, 12), 620)}px`,
              top: `${Math.min(Math.max(tooltipPos.y - 16, 12), 310)}px`,
            }}
          >
            {hovered.type === 'node' ? (
              <>
                <div className="sankey-flow-hud-title">{hovered.node.label}</div>
                <div className="sankey-flow-hud-grid mono">
                  <span className="sankey-flow-hud-lbl">Capital Value:</span>
                  <span className="sankey-flow-hud-val">
                    {formatCurrency(hovered.node.value)}
                  </span>
                  <span className="sankey-flow-hud-lbl">Share of Wealth:</span>
                  <span className="sankey-flow-hud-val" style={{ color: 'var(--accent-cyan)' }}>
                    {formatPercent((hovered.node.value / totalCapital) * 100)}
                  </span>
                  <span className="sankey-flow-hud-lbl">Stage:</span>
                  <span className="sankey-flow-hud-val">{stageLabel(hovered.node.stage)}</span>
                </div>
              </>
            ) : (
              <>
                <div className="sankey-flow-hud-title">
                  {hovered.link.sourceLabel} → {hovered.link.targetLabel}
                </div>
                <div className="sankey-flow-hud-grid mono">
                  <span className="sankey-flow-hud-lbl">Flow Value:</span>
                  <span className="sankey-flow-hud-val">
                    {formatCurrency(hovered.link.value)}
                  </span>
                  <span className="sankey-flow-hud-lbl">Share of Wealth:</span>
                  <span className="sankey-flow-hud-val" style={{ color: 'var(--accent-cyan)' }}>
                    {formatPercent((hovered.link.value / totalCapital) * 100)}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
