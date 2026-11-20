import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { Rotate3d, Compass } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';
import './VolatilitySurface3D.css';

interface VolatilitySurface3DProps {
  underlying?: 'NIFTY' | 'BANKNIFTY' | 'FINNIFTY';
  spotPrice?: number;
  chainData?: any;
}

interface GridPoint3D {
  strike: number;
  dte: number;
  expiryLabel: string;
  iv: number;
  delta: number;
  moneyness: number;
  // 3D coordinates in normalized space [-1, 1]
  x: number;
  y: number;
  z: number;
  // 2D projected screen coordinates
  projX?: number;
  projY?: number;
  depth?: number;
}

export const VolatilitySurface3D: React.FC<VolatilitySurface3DProps> = ({
  underlying = 'NIFTY',
  spotPrice: rawSpot,
  chainData: _chainData,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Camera angles: Yaw (horizontal orbit), Pitch (vertical tilt)
  const [yaw, setYaw] = useState<number>(38); // degrees
  const [pitch, setPitch] = useState<number>(26); // degrees
  const [zoom, setZoom] = useState<number>(1.0);
  const [isAutoRotate, setIsAutoRotate] = useState<boolean>(true);
  const [renderMode, setRenderMode] = useState<'shaded' | 'wireframe'>('shaded');

  // Drag interaction state
  const isDraggingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Hovered node
  const [hoveredNode, setHoveredNode] = useState<GridPoint3D | null>(null);

  // Derive spot price
  const spotPrice = useMemo(() => {
    if (rawSpot && rawSpot > 0) return rawSpot;
    if (underlying === 'BANKNIFTY') return 51400;
    if (underlying === 'FINNIFTY') return 23800;
    return 24180; // NIFTY 50 default
  }, [rawSpot, underlying]);

  // Construct Strike x Expiry 3D Grid
  const gridData = useMemo(() => {
    const strikeRatios = [0.88, 0.91, 0.94, 0.96, 0.98, 1.0, 1.02, 1.04, 1.06, 1.09, 1.12];
    const expiries = [
      { dte: 5, label: 'Current Weekly' },
      { dte: 12, label: 'Next Weekly' },
      { dte: 26, label: 'Monthly' },
      { dte: 54, label: 'Next Monthly' },
      { dte: 85, label: 'Far Quarter' },
    ];

    const baseAtmIv = underlying === 'BANKNIFTY' ? 16.5 : (underlying === 'FINNIFTY' ? 14.8 : 13.5);

    const rows: GridPoint3D[][] = [];

    expiries.forEach((exp, expIdx) => {
      const row: GridPoint3D[] = [];
      const dteYears = exp.dte / 365;
      const termPremium = 2.8 / Math.sqrt(exp.dte);

      strikeRatios.forEach((ratio, strikeIdx) => {
        const strike = Math.round((spotPrice * ratio) / 50) * 50;
        const moneyness = strike / spotPrice;
        const logMoneyness = Math.log(moneyness);

        // Volatility smile & negative put skew curve
        // Implied vol rises sharply on OTM puts (logM < 0) and slightly on OTM calls (logM > 0)
        const skew = -0.22 * logMoneyness;
        const smile = 0.55 * (logMoneyness * logMoneyness);
        const ivPct = Math.max(8.0, baseAtmIv + termPremium + skew * 100 + smile * 100);

        // Delta approximation
        const delta = Math.max(0.01, Math.min(0.99, 0.5 - logMoneyness / (ivPct * 0.01 * Math.sqrt(dteYears) || 0.1)));

        // Normalized 3D coordinates [-1, 1]
        // X = Strike axis
        const x = (strikeIdx / (strikeRatios.length - 1)) * 2 - 1;
        // Y = Calendar Expiry axis (depth)
        const y = (expIdx / (expiries.length - 1)) * 2 - 1;
        // Z = IV Height axis [0, 1] mapped to [-0.5, 0.8]
        const z = ((ivPct - 8) / 25) * 1.3 - 0.5;

        row.push({
          strike,
          dte: exp.dte,
          expiryLabel: exp.label,
          iv: ivPct,
          delta,
          moneyness,
          x,
          y,
          z,
        });
      });
      rows.push(row);
    });

    return rows;
  }, [spotPrice, underlying]);

  // Project 3D Point to 2D Screen Space
  const projectPoint = useCallback(
    (pt: GridPoint3D, width: number, height: number, camYaw: number, camPitch: number, camZoom: number) => {
      const radYaw = (camYaw * Math.PI) / 180;
      const radPitch = (camPitch * Math.PI) / 180;

      // 1. Rotate around Y (Yaw)
      const x1 = pt.x * Math.cos(radYaw) - pt.y * Math.sin(radYaw);
      const y1 = pt.x * Math.sin(radYaw) + pt.y * Math.cos(radYaw);
      const z1 = pt.z;

      // 2. Rotate around X (Pitch)
      const x2 = x1;
      const y2 = y1 * Math.cos(radPitch) - z1 * Math.sin(radPitch);
      const z2 = y1 * Math.sin(radPitch) + z1 * Math.cos(radPitch);

      // 3. Perspective projection
      const cameraDistance = 3.2 / camZoom;
      const fov = 380;
      const pz = z2 + cameraDistance;
      const scale = fov / Math.max(0.1, pz);

      const projX = width / 2 + x2 * scale;
      const projY = height / 2 - y2 * scale;

      return { projX, projY, depth: pz };
    },
    []
  );

  // Animation frame loop & Canvas renderer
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

      // Auto-rotation if enabled and user is not currently dragging
      let currentYaw = yaw;
      if (isAutoRotate && !isDraggingRef.current) {
        setYaw((prev) => (prev + 0.18) % 360);
      }

      // 1. Project all grid vertices
      const projectedRows: GridPoint3D[][] = gridData.map((row) =>
        row.map((pt) => {
          const { projX, projY, depth } = projectPoint(pt, W, H, currentYaw, pitch, zoom);
          return { ...pt, projX, projY, depth };
        })
      );

      // 2. Build 3D Quad Facets for Depth Sorting (Painter's Algorithm)
      interface Quad {
        p0: GridPoint3D;
        p1: GridPoint3D;
        p2: GridPoint3D;
        p3: GridPoint3D;
        avgDepth: number;
        avgIv: number;
      }

      const quads: Quad[] = [];
      for (let r = 0; r < projectedRows.length - 1; r++) {
        for (let c = 0; c < projectedRows[r].length - 1; c++) {
          const p0 = projectedRows[r][c];
          const p1 = projectedRows[r][c + 1];
          const p2 = projectedRows[r + 1][c + 1];
          const p3 = projectedRows[r + 1][c];
          const avgDepth = (p0.depth! + p1.depth! + p2.depth! + p3.depth!) / 4;
          const avgIv = (p0.iv + p1.iv + p2.iv + p3.iv) / 4;
          quads.push({ p0, p1, p2, p3, avgDepth, avgIv });
        }
      }

      // Sort back-to-front (largest depth first)
      quads.sort((a, b) => b.avgDepth - a.avgDepth);

      // 3. Render Shaded Facets & Wireframe Lines
      quads.forEach((q) => {
        ctx.beginPath();
        ctx.moveTo(q.p0.projX!, q.p0.projY!);
        ctx.lineTo(q.p1.projX!, q.p1.projY!);
        ctx.lineTo(q.p2.projX!, q.p2.projY!);
        ctx.lineTo(q.p3.projX!, q.p3.projY!);
        ctx.closePath();

        if (renderMode === 'shaded') {
          // Height-based heat gradient (Deep Blue/Teal at base, Radiant Cyan/Magenta at high IV wings)
          const ivRatio = Math.max(0, Math.min(1, (q.avgIv - 10) / 18));
          const r = Math.round(0 + ivRatio * 180);
          const g = Math.round(200 - ivRatio * 80);
          const b = Math.round(254 - ivRatio * 30);
          const alpha = 0.25 + ivRatio * 0.35;

          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
          ctx.fill();
        }

        // Crisp Wireframe Border
        ctx.strokeStyle = renderMode === 'shaded' ? 'rgba(0, 242, 254, 0.45)' : 'rgba(0, 242, 254, 0.85)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // 4. Draw Axis Grid Labels & Highlights
      projectedRows.forEach((row) => {
        row.forEach((pt) => {
          // Highlight ATM nodes
          if (Math.abs(pt.moneyness - 1.0) < 0.02) {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(pt.projX!, pt.projY!, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Label first strike of each expiry row
        const firstPt = row[0];
        if (firstPt && firstPt.projX && firstPt.projY) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.font = '10px monospace';
          ctx.fillText(`${firstPt.expiryLabel} (${firstPt.dte}d)`, firstPt.projX - 60, firstPt.projY);
        }
      });

      // 5. Draw Hover Indicator on active node
      if (hoveredNode && hoveredNode.projX && hoveredNode.projY) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.fillStyle = '#00f2fe';
        ctx.beginPath();
        ctx.arc(hoveredNode.projX, hoveredNode.projY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crosshair ring
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.8)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(hoveredNode.projX, hoveredNode.projY, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (isAutoRotate) {
        animId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [gridData, yaw, pitch, zoom, isAutoRotate, renderMode, projectPoint, hoveredNode]);

  // Pointer Drag Handlers for 3D Camera Orbit
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    setIsAutoRotate(false);
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current) {
      const dx = e.clientX - lastMousePosRef.current.x;
      const dy = e.clientY - lastMousePosRef.current.y;
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };

      setYaw((prev) => (prev + dx * 0.6) % 360);
      setPitch((prev) => Math.max(-10, Math.min(85, prev + dy * 0.4)));
      return;
    }

    // Hover detection: find nearest 3D node
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    let nearest: GridPoint3D | null = null;
    let minDist = 22; // max snap radius in pixels

    gridData.forEach((row) => {
      row.forEach((pt) => {
        const { projX, projY } = projectPoint(pt, rect.width, rect.height, yaw, pitch, zoom);
        const dist = Math.hypot(projX - mouseX, projY - mouseY);
        if (dist < minDist) {
          minDist = dist;
          nearest = { ...pt, projX, projY };
        }
      });
    });

    if (nearest !== hoveredNode) {
      setHoveredNode(nearest);
      if (nearest) playMicroTickSound();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((prev) => Math.max(0.6, Math.min(2.0, prev - e.deltaY * 0.0015)));
  };

  return (
    <div className="volsurf-container">
      {/* Top Header & Controls */}
      <div className="volsurf-header">
        <div className="volsurf-title-wrap">
          <Rotate3d size={18} color="var(--accent-cyan)" />
          <div>
            <h3 className="volsurf-title">
              3D Implied Volatility Surface &amp; Skew Landscape
            </h3>
            <span className="volsurf-subtitle">
              Strikes ($X$) · Expiration Term Structure ($Y$) · Implied Volatility ($Z$)
            </span>
          </div>
        </div>

        <div className="volsurf-controls">
          <div className="volsurf-btn-group">
            <button
              type="button"
              className={`volsurf-btn ${renderMode === 'shaded' ? 'active' : ''}`}
              onClick={() => setRenderMode('shaded')}
            >
              Shaded Heatmap
            </button>
            <button
              type="button"
              className={`volsurf-btn ${renderMode === 'wireframe' ? 'active' : ''}`}
              onClick={() => setRenderMode('wireframe')}
            >
              Wireframe
            </button>
          </div>

          <div className="volsurf-btn-group">
            <button
              type="button"
              className="volsurf-btn"
              onClick={() => {
                setYaw(38);
                setPitch(26);
                setZoom(1.0);
              }}
              title="Reset to Isometric Perspective"
            >
              <Compass size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
              Reset View
            </button>
            <button
              type="button"
              className={`volsurf-btn ${isAutoRotate ? 'active' : ''}`}
              onClick={() => setIsAutoRotate(!isAutoRotate)}
              title="Toggle slow camera orbit"
            >
              Orbit: {isAutoRotate ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* 3D Canvas Viewport */}
      <div
        ref={containerRef}
        className="volsurf-canvas-wrap"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
      >
        <canvas ref={canvasRef} className="volsurf-canvas" />

        {/* Hovered Strike Telemetry HUD */}
        {hoveredNode && (
          <div className="volsurf-hud-overlay">
            <div className="volsurf-hud-title">
              {underlying} Strike {hoveredNode.strike} ({hoveredNode.expiryLabel})
            </div>
            <div className="volsurf-hud-grid mono">
              <span className="volsurf-hud-lbl">Implied Vol (IV):</span>
              <span className="volsurf-hud-val" style={{ color: 'var(--accent-cyan)' }}>
                {hoveredNode.iv.toFixed(1)}%
              </span>

              <span className="volsurf-hud-lbl">DTE:</span>
              <span className="volsurf-hud-val">{hoveredNode.dte} Days</span>

              <span className="volsurf-hud-lbl">Moneyness (K/S):</span>
              <span className="volsurf-hud-val">{hoveredNode.moneyness.toFixed(2)}x</span>

              <span className="volsurf-hud-lbl">Est. Delta (Δ):</span>
              <span className="volsurf-hud-val" style={{ color: 'var(--profit-green)' }}>
                {hoveredNode.delta.toFixed(2)}
              </span>

              <span className="volsurf-hud-lbl">Spot Ref:</span>
              <span className="volsurf-hud-val">{formatCurrency(spotPrice)}</span>
            </div>
          </div>
        )}

        <div className="volsurf-hints">
          Click &amp; drag to orbit camera · Scroll wheel to zoom
        </div>
      </div>
    </div>
  );
};
