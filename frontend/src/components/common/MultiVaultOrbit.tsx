import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Orbit, RefreshCw } from 'lucide-react';
import { Account } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';
import './MultiVaultOrbit.css';

interface MultiVaultOrbitProps {
  accounts: Account[];
  totalHoldingsValue: number;
  targetWeights: Record<string, number>;
}

interface OrbitingPlanet {
  id: string;
  label: string;
  broker: string;
  currentVal: number;
  currentPct: number;
  targetPct: number;
  driftPct: number;
  driftVal: number;
  color: string;
  baseRadius: number;
  orbitRadius: number;
  angle: number;
  speed: number;
}

const VAULT_COLORS = ['#38bdf8', '#c084fc', '#34d399', '#fbbf24', '#f43f5e', '#a5b4fc', '#2dd4bf', '#f472b6'];

export const MultiVaultOrbit: React.FC<MultiVaultOrbitProps> = ({
  accounts,
  totalHoldingsValue,
  targetWeights,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [hoveredVaultId, setHoveredVaultId] = useState<string | null>(null);
  const [isRotating, setIsRotating] = useState<boolean>(true);

  // Defensive normalization: if weights are passed in 0.0 - 1.0 range (sum <= 1.5), scale to 0 - 100%
  const effectiveTargetWeights = useMemo(() => {
    const values = Object.values(targetWeights);
    const sum = values.reduce((a, b) => a + (Number(b) || 0), 0);
    if (sum > 0 && sum <= 1.5) {
      const scaled: Record<string, number> = {};
      Object.entries(targetWeights).forEach(([id, val]) => {
        scaled[id] = Math.round((Number(val) || 0) * 1000) / 10;
      });
      return scaled;
    }
    return targetWeights;
  }, [targetWeights]);

  // Construct Planet Models
  const planets: OrbitingPlanet[] = useMemo(() => {
    return accounts.map((acc, idx) => {
      const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
      const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
      const currentVal = acc.holdingsValue || 0;
      const targetVal = totalHoldingsValue * (targetPct / 100);
      const driftPct = currentPct - targetPct;
      const driftVal = currentVal - targetVal;

      // Equilibrium orbit ring radius is 110px. Drift shifts radius outward/inward.
      const equilibriumR = 115;
      const orbitRadius = Math.max(50, Math.min(165, equilibriumR + driftPct * 6.5));
      const baseRadius = Math.max(10, Math.min(22, 10 + Math.sqrt(Math.max(0, currentVal) / (totalHoldingsValue || 1)) * 24));

      // Keplerian speed: farther orbits move slightly slower
      const speed = 0.006 * (120 / orbitRadius) * (idx % 2 === 0 ? 1 : 1.15);
      const angle = (idx * (2 * Math.PI)) / Math.max(1, accounts.length);

      return {
        id: acc.id,
        label: acc.label || acc.id,
        broker: acc.broker,
        currentVal,
        currentPct,
        targetPct,
        driftPct,
        driftVal,
        color: VAULT_COLORS[idx % VAULT_COLORS.length],
        baseRadius,
        orbitRadius,
        angle,
        speed,
      };
    });
  }, [accounts, totalHoldingsValue, effectiveTargetWeights]);

  // Live state tracking angles
  const anglesRef = useRef<Record<string, number>>({});
  useEffect(() => {
    planets.forEach((p) => {
      if (anglesRef.current[p.id] === undefined) {
        anglesRef.current[p.id] = p.angle;
      }
    });
  }, [planets]);

  // Canvas render animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let startTime: number | null = null;

    const render = (time: number) => {
      if (!startTime) startTime = time;
      const elapsed = time - startTime;
      const entranceProgress = Math.min(1, elapsed / 650);
      // Cubic ease-out expansion from center nucleus
      const easeProgress = 1 - Math.pow(1 - entranceProgress, 3);

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = rect.height;
      const cx = W / 2;
      const cy = H / 2;

      ctx.clearRect(0, 0, W, H);

      // 1. Draw Concentric Gravitational Orbit Rings
      const equilibriumR = 115 * easeProgress;

      // Inner Contraction Boundary (-5% drift)
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, equilibriumR - 32, 0, Math.PI * 2);
      ctx.stroke();

      // Golden Equilibrium Orbit (0% drift)
      ctx.strokeStyle = 'rgba(255, 215, 0, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([]);
      ctx.shadowColor = 'rgba(255, 215, 0, 0.35)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, equilibriumR, 0, Math.PI * 2);
      ctx.stroke();

      // Outer Expansion Boundary (+5% drift)
      ctx.strokeStyle = 'rgba(0, 242, 254, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, equilibriumR + 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 2. Draw Center Equilibrium Core (Sun)
      ctx.save();
      const sunGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
      sunGrad.addColorStop(0, '#ffffff');
      sunGrad.addColorStop(0.35, '#00f2fe');
      sunGrad.addColorStop(0.85, '#0369a1');
      sunGrad.addColorStop(1, 'rgba(3, 105, 161, 0)');

      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TARGET', cx, cy - 4);
      ctx.fillText('100%', cx, cy + 6);
      ctx.restore();

      // 3. Update & Draw Orbiting Vault Planets and Tethers
      planets.forEach((p) => {
        if (isRotating) {
          anglesRef.current[p.id] = (anglesRef.current[p.id] || p.angle) + p.speed;
        }
        const ang = anglesRef.current[p.id] || p.angle;
        const curRadius = p.orbitRadius * easeProgress;
        const curBaseRadius = Math.max(2, p.baseRadius * easeProgress);
        const px = cx + curRadius * Math.cos(ang);
        const py = cy + curRadius * Math.sin(ang);

        const isHovered = hoveredVaultId === p.id;
        const isExcessDrift = Math.abs(p.driftPct) >= 4.0;

        // Gravitational Elastic Tether
        ctx.save();
        ctx.strokeStyle = isExcessDrift
          ? 'rgba(245, 158, 11, 0.65)'
          : isHovered
          ? 'rgba(0, 242, 254, 0.75)'
          : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = isHovered ? 2 : 1;
        ctx.setLineDash(isExcessDrift ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();

        // Planet Body
        ctx.save();
        if (isHovered || isExcessDrift) {
          ctx.shadowColor = isExcessDrift ? '#f59e0b' : p.color;
          ctx.shadowBlur = 14;
        }

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, isHovered ? curBaseRadius + 3 : curBaseRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = isHovered ? 2 : 1.2;
        ctx.stroke();

        // Vault Label & Alloc Pill
        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.85)';
        ctx.font = isHovered ? 'bold 11px sans-serif' : '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, px, py + curBaseRadius + 12);

        ctx.fillStyle = isExcessDrift ? '#fbbf24' : 'rgba(0, 242, 254, 0.9)';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(`${p.currentPct.toFixed(1)}%`, px, py + curBaseRadius + 22);

        ctx.restore();
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [planets, isRotating, hoveredVaultId]);

  // Pointer interactions for hovering over planets
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    let nearestId: string | null = null;
    let minDist = 28;

    planets.forEach((p) => {
      const ang = anglesRef.current[p.id] || p.angle;
      const px = cx + p.orbitRadius * Math.cos(ang);
      const py = cy + p.orbitRadius * Math.sin(ang);
      const dist = Math.hypot(px - mouseX, py - mouseY);

      if (dist < minDist) {
        minDist = dist;
        nearestId = p.id;
      }
    });

    if (nearestId !== hoveredVaultId) {
      setHoveredVaultId(nearestId);
      if (nearestId) playMicroTickSound();
    }
  };

  const handlePointerLeave = () => {
    setHoveredVaultId(null);
  };

  const inspectedPlanet = planets.find((p) => p.id === hoveredVaultId);

  return (
    <div className="vault-orbit-container">
      {/* Header & Controls */}
      <div className="vault-orbit-header">
        <div className="vault-orbit-title-group">
          <Orbit size={18} color="var(--accent-cyan)" />
          <div>
            <h4 className="vault-orbit-title">
              Multi-Vault Gravitational Drift Orbit
            </h4>
            <span className="vault-orbit-subtitle">
              Planets sized by capital · Radius expands/contracts with % drift deviation
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="spectra-preset-chip"
            onClick={() => setIsRotating(!isRotating)}
            style={{ fontSize: '11px', padding: '4px 10px' }}
          >
            <RefreshCw size={11} style={{ marginRight: '4px' }} />
            Orbit Motion: {isRotating ? 'ACTIVE' : 'PAUSED'}
          </button>
        </div>
      </div>

      {/* Orbit Canvas Viewport */}
      <div
        ref={containerRef}
        className="vault-orbit-canvas-wrap"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <canvas ref={canvasRef} className="vault-orbit-canvas" />

        {/* Floating Telemetry HUD */}
        {inspectedPlanet && (
          <div className="vault-orbit-hud">
            <div className="vault-orbit-hud-title">
              {inspectedPlanet.label} ({inspectedPlanet.broker})
            </div>
            <div className="vault-orbit-hud-grid mono">
              <span className="vault-orbit-hud-lbl">Current Valuation:</span>
              <span className="vault-orbit-hud-val">{formatCurrency(inspectedPlanet.currentVal)}</span>

              <span className="vault-orbit-hud-lbl">Current Weight:</span>
              <span className="vault-orbit-hud-val">{inspectedPlanet.currentPct.toFixed(1)}%</span>

              <span className="vault-orbit-hud-lbl">Target Target:</span>
              <span className="vault-orbit-hud-val">{inspectedPlanet.targetPct.toFixed(1)}%</span>

              <span className="vault-orbit-hud-lbl">Gravitational Drift:</span>
              <span
                className="vault-orbit-hud-val"
                style={{
                  color:
                    Math.abs(inspectedPlanet.driftPct) < 1.0
                      ? 'var(--profit-green)'
                      : inspectedPlanet.driftPct > 0
                      ? 'var(--accent-cyan)'
                      : 'var(--accent-amber)',
                }}
              >
                {inspectedPlanet.driftPct > 0 ? '+' : ''}
                {inspectedPlanet.driftPct.toFixed(1)}% ({inspectedPlanet.driftVal > 0 ? '+' : ''}
                {formatCurrency(inspectedPlanet.driftVal)})
              </span>

              <span className="vault-orbit-hud-lbl">Alignment Order:</span>
              <span
                className="vault-orbit-hud-val"
                style={{
                  color: inspectedPlanet.driftVal > 0 ? 'var(--loss-red)' : 'var(--profit-green)',
                }}
              >
                {inspectedPlanet.driftVal > 0
                  ? `TRIM ${formatCurrency(inspectedPlanet.driftVal)}`
                  : `INFLOW ${formatCurrency(Math.abs(inspectedPlanet.driftVal))}`}
              </span>
            </div>
          </div>
        )}

        {/* Orbit Legend */}
        <div className="vault-orbit-legend mono">
          <span style={{ color: 'rgba(245, 158, 11, 0.9)' }}>-5% Under-weight Inner Orbit</span>
          <span style={{ color: 'rgba(255, 215, 0, 0.95)' }}>● Golden 0% Target Equilibrium</span>
          <span style={{ color: 'rgba(0, 242, 254, 0.9)' }}>+5% Over-weight Outer Orbit</span>
        </div>
      </div>
    </div>
  );
};
