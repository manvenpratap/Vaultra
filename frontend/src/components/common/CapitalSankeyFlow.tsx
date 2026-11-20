import React, { useRef, useEffect, useState, useMemo } from 'react';
import { GitCommit, RefreshCw } from 'lucide-react';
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
  stage: number; // 0 = Origin, 1 = Vaults, 2 = Asset Mandate
  value: number;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SankeyLink {
  sourceId: string;
  targetId: string;
  value: number;
  color: string;
  // Computed bezier coordinates
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  thickness: number;
}

interface KineticParticle {
  linkIdx: number;
  t: number; // 0.0 to 1.0 along bezier
  speed: number;
  size: number;
  color: string;
}

export const CapitalSankeyFlow: React.FC<CapitalSankeyFlowProps> = ({
  analyzerData,
  totalWealth: rawTotal,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [isFlowActive, setIsFlowActive] = useState<boolean>(true);

  // Compute total capital
  const totalCapital = useMemo(() => {
    if (rawTotal && rawTotal > 0) return rawTotal;
    const stocks = analyzerData?.stocks?.total_value || 0;
    const mf = analyzerData?.mf?.total_value || 0;
    const cash = analyzerData?.cash?.total_value || 0;
    return stocks + mf + cash || 1850000;
  }, [rawTotal, analyzerData]);

  // Construct Stages & Links
  const { nodes, links } = useMemo(() => {
    const W = 960;
    const H = 400;

    const stocksVal = analyzerData?.stocks?.total_value || totalCapital * 0.58;
    const mfVal = analyzerData?.mf?.total_value || totalCapital * 0.32;
    const cashVal = analyzerData?.cash?.total_value || totalCapital * 0.10;

    // Accounts
    const rawAccounts = analyzerData?.vaults || analyzerData?.accounts || [];
    const accounts = rawAccounts.length > 0
      ? rawAccounts
      : [
          { id: 'zerodha_primary', label: 'Zerodha Self', value: totalCapital * 0.45, color: '#38bdf8' },
          { id: 'angel_spouse', label: 'Angel Spouse', value: totalCapital * 0.30, color: '#c084fc' },
          { id: 'upstox_huf', label: 'Upstox HUF', value: totalCapital * 0.25, color: '#34d399' },
        ];

    // Stage 0: Capital Origin
    const stage0 = [
      { id: 'src_stocks', label: 'Direct Listed Equity', value: stocksVal, color: '#00f2fe' },
      { id: 'src_mf', label: 'Mutual Funds / ETFs', value: mfVal, color: '#a855f7' },
      { id: 'src_cash', label: 'Liquid Cash & Collateral', value: cashVal, color: '#10b981' },
    ];

    // Stage 1: Brokerage Vaults
    const stage1 = accounts.map((a: any, i: number) => ({
      id: a.id || `acc_${i}`,
      label: a.label || a.id || `Vault ${i + 1}`,
      value: a.value || (a.holdingsValue ? a.holdingsValue + (a.cashBalance || 0) : totalCapital / accounts.length),
      color: a.color || (i === 0 ? '#38bdf8' : i === 1 ? '#c084fc' : '#34d399'),
    }));

    // Stage 2: Strategic Mandates
    const stage2 = [
      { id: 'dst_core', label: '60% Core Wealth Anchor', value: totalCapital * 0.60, color: '#f59e0b' },
      { id: 'dst_alpha', label: '40% Tactical Satellite Alpha', value: totalCapital * 0.32, color: '#00f2fe' },
      { id: 'dst_sip', label: 'Smart SIP Auto-Sweep', value: totalCapital * 0.08, color: '#10b981' },
    ];

    const nodeWidth = 140;
    const stageX = [50, W / 2 - nodeWidth / 2, W - nodeWidth - 50];

    // Position nodes vertically in each stage
    const computedNodes: SankeyNode[] = [];
    const stages = [stage0, stage1, stage2];

    stages.forEach((stageItems: any[], sIdx) => {
      const stageTotal = stageItems.reduce((acc: number, it: any) => acc + it.value, 0) || 1;
      const usableHeight = H - 80;
      let currY = 40;

      stageItems.forEach((it: any) => {
        const h = Math.max(32, Math.min(100, (it.value / stageTotal) * usableHeight));
        computedNodes.push({
          id: it.id,
          label: it.label,
          stage: sIdx,
          value: it.value,
          color: it.color,
          x: stageX[sIdx],
          y: currY,
          width: nodeWidth,
          height: h,
        });
        currY += h + 18;
      });
    });

    // Generate Alluvial Links between Stage 0 -> Stage 1 and Stage 1 -> Stage 2
    const computedLinks: SankeyLink[] = [];

    // Stage 0 -> Stage 1
    const s0Nodes = computedNodes.filter((n) => n.stage === 0);
    const s1Nodes = computedNodes.filter((n) => n.stage === 1);

    s0Nodes.forEach((src) => {
      s1Nodes.forEach((dst) => {
        const linkVal = (src.value * dst.value) / totalCapital;
        const thickness = Math.max(2, Math.min(26, (linkVal / totalCapital) * 90));
        computedLinks.push({
          sourceId: src.id,
          targetId: dst.id,
          value: linkVal,
          color: src.color,
          x0: src.x + src.width,
          y0: src.y + src.height / 2,
          x1: dst.x,
          y1: dst.y + dst.height / 2,
          thickness,
        });
      });
    });

    // Stage 1 -> Stage 2
    const s2Nodes = computedNodes.filter((n) => n.stage === 2);
    s1Nodes.forEach((src) => {
      s2Nodes.forEach((dst) => {
        const linkVal = (src.value * dst.value) / totalCapital;
        const thickness = Math.max(2, Math.min(26, (linkVal / totalCapital) * 90));
        computedLinks.push({
          sourceId: src.id,
          targetId: dst.id,
          value: linkVal,
          color: dst.color,
          x0: src.x + src.width,
          y0: src.y + src.height / 2,
          x1: dst.x,
          y1: dst.y + dst.height / 2,
          thickness,
        });
      });
    });

    return { nodes: computedNodes, links: computedLinks };
  }, [analyzerData, totalCapital]);

  // Kinetic Flowing Particles along bezier paths
  const particlesRef = useRef<KineticParticle[]>([]);
  useEffect(() => {
    const parts: KineticParticle[] = [];
    links.forEach((link, idx) => {
      const count = Math.max(2, Math.round(link.thickness / 4));
      for (let p = 0; p < count; p++) {
        parts.push({
          linkIdx: idx,
          t: Math.random(),
          speed: 0.004 + Math.random() * 0.003,
          size: Math.max(1.8, Math.min(3.5, link.thickness / 6)),
          color: link.color,
        });
      }
    });
    particlesRef.current = parts;
  }, [links]);

  // Canvas render animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = rect.height;
      ctx.clearRect(0, 0, W, H);

      // Scale coordinates to actual viewport size
      const scaleX = W / 960;
      const scaleY = H / 400;

      // 1. Draw Alluvial Ribbon Streams
      links.forEach((l) => {
        const isConnected = hoveredNodeId
          ? l.sourceId === hoveredNodeId || l.targetId === hoveredNodeId
          : false;
        const isDimmed = hoveredNodeId && !isConnected;

        const x0 = l.x0 * scaleX;
        const y0 = l.y0 * scaleY;
        const x1 = l.x1 * scaleX;
        const y1 = l.y1 * scaleY;
        const cpX = (x0 + x1) / 2;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(cpX, y0, cpX, y1, x1, y1);

        ctx.lineWidth = isConnected ? l.thickness * 1.3 : l.thickness;
        ctx.strokeStyle = isConnected
          ? l.color
          : isDimmed
          ? 'rgba(255, 255, 255, 0.03)'
          : 'rgba(255, 255, 255, 0.08)';
        ctx.stroke();
        ctx.restore();
      });

      // 2. Draw & Advance Kinetic Particles
      if (isFlowActive) {
        ctx.save();
        particlesRef.current.forEach((pt) => {
          const l = links[pt.linkIdx];
          if (!l) return;

          const isConnected = hoveredNodeId
            ? l.sourceId === hoveredNodeId || l.targetId === hoveredNodeId
            : false;

          pt.t += isConnected ? pt.speed * 2.2 : pt.speed;
          if (pt.t > 1.0) pt.t = 0;

          const x0 = l.x0 * scaleX;
          const y0 = l.y0 * scaleY;
          const x1 = l.x1 * scaleX;
          const y1 = l.y1 * scaleY;
          const cpX = (x0 + x1) / 2;

          // Cubic Bezier interpolation at t
          const t = pt.t;
          const invT = 1 - t;
          const px =
            invT * invT * invT * x0 +
            3 * invT * invT * t * cpX +
            3 * invT * t * t * cpX +
            t * t * t * x1;
          const py =
            invT * invT * invT * y0 +
            3 * invT * invT * t * y0 +
            3 * invT * t * t * y1 +
            t * t * t * y1;

          ctx.fillStyle = isConnected ? '#ffffff' : pt.color;
          ctx.beginPath();
          ctx.arc(px, py, isConnected ? pt.size * 1.4 : pt.size, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // 3. Draw Stage Nodes (Boxes)
      nodes.forEach((n) => {
        const nx = n.x * scaleX;
        const ny = n.y * scaleY;
        const nw = n.width * scaleX;
        const nh = n.height * scaleY;

        const isHovered = hoveredNodeId === n.id;

        ctx.save();
        // Box background
        ctx.fillStyle = isHovered ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.04)';
        ctx.beginPath();
        ctx.roundRect(nx, ny, nw, nh, 6);
        ctx.fill();

        // Accent indicator bar on left
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.roundRect(nx, ny, 4, nh, [4, 0, 0, 4]);
        ctx.fill();

        ctx.strokeStyle = isHovered ? n.color : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = isHovered ? 1.5 : 1;
        ctx.stroke();

        // Labels inside node
        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.85)';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(n.label, nx + 10, ny + 16, nw - 16);

        ctx.fillStyle = n.color;
        ctx.font = 'bold 10px monospace';
        const pct = ((n.value / totalCapital) * 100).toFixed(1);
        ctx.fillText(`${formatCurrency(n.value)} (${pct}%)`, nx + 10, ny + 30);

        ctx.restore();
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [nodes, links, hoveredNodeId, isFlowActive, totalCapital]);

  // Pointer interactions
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const scaleX = rect.width / 960;
    const scaleY = rect.height / 400;

    let hitId: string | null = null;
    nodes.forEach((n) => {
      const nx = n.x * scaleX;
      const ny = n.y * scaleY;
      const nw = n.width * scaleX;
      const nh = n.height * scaleY;

      if (mouseX >= nx && mouseX <= nx + nw && mouseY >= ny && mouseY <= ny + nh) {
        hitId = n.id;
      }
    });

    if (hitId !== hoveredNodeId) {
      setHoveredNodeId(hitId);
      if (hitId) playMicroTickSound();
    }
  };

  const handlePointerLeave = () => {
    setHoveredNodeId(null);
  };

  const inspectedNode = nodes.find((n) => n.id === hoveredNodeId);

  return (
    <div className="sankey-flow-container">
      {/* Header & Controls */}
      <div className="sankey-flow-header">
        <div className="sankey-flow-title-group">
          <GitCommit size={18} color="var(--accent-cyan)" />
          <div>
            <h4 className="sankey-flow-title">
              Kinetic Capital Sankey Alluvial Flow
            </h4>
            <span className="sankey-flow-subtitle">
              Capital Origin (Assets) → Brokerage Vaults → Rebalancing Strategy Mandates
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={() => setIsFlowActive(!isFlowActive)}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            <RefreshCw size={11} style={{ marginRight: '4px' }} />
            Particle Flow: {isFlowActive ? 'ACTIVE' : 'PAUSED'}
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div
        ref={containerRef}
        className="sankey-flow-viewport"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <canvas ref={canvasRef} className="sankey-flow-canvas" />

        {/* Telemetry HUD */}
        {inspectedNode && (
          <div className="sankey-flow-hud">
            <div className="sankey-flow-hud-title">{inspectedNode.label}</div>
            <div className="sankey-flow-hud-grid mono">
              <span className="sankey-flow-hud-lbl">Capital Volume:</span>
              <span className="sankey-flow-hud-val">{formatCurrency(inspectedNode.value)}</span>

              <span className="sankey-flow-hud-lbl">Share of Total:</span>
              <span className="sankey-flow-hud-val" style={{ color: 'var(--accent-cyan)' }}>
                {formatPercent((inspectedNode.value / totalCapital) * 100)}
              </span>

              <span className="sankey-flow-hud-lbl">Flow Stage:</span>
              <span className="sankey-flow-hud-val">
                {inspectedNode.stage === 0 ? 'Origin Asset' : inspectedNode.stage === 1 ? 'Brokerage Vault' : 'Strategic Mandate'}
              </span>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="sankey-flow-legend mono">
          <span>Stage 1: Assets</span>
          <span>→</span>
          <span>Stage 2: Vaults</span>
          <span>→</span>
          <span>Stage 3: Strategy Mandates</span>
        </div>
      </div>
    </div>
  );
};
