import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Orbit } from 'lucide-react';
import { Account } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { playMicroTickSound } from '../../utils/soundService';
import './MultiVaultOrbit.css';

interface MultiVaultOrbitProps {
  accounts: Account[];
  totalHoldingsValue: number;
  targetWeights: Record<string, number>;
}

interface VaultSlice {
  id: string;
  label: string;
  broker: string;
  currentVal: number;
  currentPct: number;
  targetPct: number;
  targetVal: number;
  driftPct: number;
  driftVal: number;
  color: string;
}

const VAULT_COLORS = [
  '#38bdf8',
  '#c084fc',
  '#34d399',
  '#fbbf24',
  '#f43f5e',
  '#a5b4fc',
  '#2dd4bf',
  '#f472b6',
];

const SVG_WIDTH = 600;
const SVG_HEIGHT = 400;
const CENTER_X = SVG_WIDTH / 2;
const CENTER_Y = SVG_HEIGHT / 2;

const OUTER_INNER_R = 122;
const OUTER_OUTER_R = 156;
const OUTER_HOVER_R = 165;
const INNER_INNER_R = 84;
const INNER_OUTER_R = 112;
const INNER_HOVER_R = 116;

const truncateLabel = (text: string, maxLen = 16): string =>
  text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;

export const MultiVaultOrbit: React.FC<MultiVaultOrbitProps> = ({
  accounts,
  totalHoldingsValue,
  targetWeights,
}) => {
  const [hoveredVaultId, setHoveredVaultId] = useState<string | null>(null);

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

  // Construct vault allocation models strictly from real props
  const vaults: VaultSlice[] = useMemo(() => {
    return accounts.map((acc, idx) => {
      const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
      const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
      const currentVal = acc.holdingsValue || 0;
      const targetVal = totalHoldingsValue * (targetPct / 100);
      const driftPct = currentPct - targetPct;
      const driftVal = currentVal - targetVal;

      return {
        id: acc.id,
        label: acc.label || acc.id,
        broker: acc.broker,
        currentVal,
        currentPct,
        targetPct,
        targetVal,
        driftPct,
        driftVal,
        color: VAULT_COLORS[idx % VAULT_COLORS.length],
      };
    });
  }, [accounts, totalHoldingsValue, effectiveTargetWeights]);

  const totalActualPct = useMemo(
    () => vaults.reduce((sum, v) => sum + Math.max(0, v.currentPct), 0),
    [vaults]
  );

  const totalTargetPct = useMemo(
    () => vaults.reduce((sum, v) => sum + Math.max(0, v.targetPct), 0),
    [vaults]
  );

  // D3 pie & arc generators for concentric rings (Outer = Actual, Inner = Target)
  const { actualArcs, targetArcs, outerArcGen, outerHoverArcGen, innerArcGen, innerHoverArcGen } =
    useMemo(() => {
      const actualPie = d3
        .pie<VaultSlice>()
        .value((d) => Math.max(0, d.currentPct))
        .sort(null)
        .padAngle(0.025);

      const targetPie = d3
        .pie<VaultSlice>()
        .value((d) => Math.max(0, d.targetPct))
        .sort(null)
        .padAngle(0.025);

      const oArc = d3
        .arc<d3.PieArcDatum<VaultSlice>>()
        .innerRadius(OUTER_INNER_R)
        .outerRadius(OUTER_OUTER_R)
        .cornerRadius(5);

      const oHoverArc = d3
        .arc<d3.PieArcDatum<VaultSlice>>()
        .innerRadius(OUTER_INNER_R - 2)
        .outerRadius(OUTER_HOVER_R)
        .cornerRadius(6);

      const iArc = d3
        .arc<d3.PieArcDatum<VaultSlice>>()
        .innerRadius(INNER_INNER_R)
        .outerRadius(INNER_OUTER_R)
        .cornerRadius(4);

      const iHoverArc = d3
        .arc<d3.PieArcDatum<VaultSlice>>()
        .innerRadius(INNER_INNER_R - 1)
        .outerRadius(INNER_HOVER_R)
        .cornerRadius(5);

      return {
        actualArcs: totalActualPct > 0 ? actualPie(vaults) : [],
        targetArcs: totalTargetPct > 0 ? targetPie(vaults) : [],
        outerArcGen: oArc,
        outerHoverArcGen: oHoverArc,
        innerArcGen: iArc,
        innerHoverArcGen: iHoverArc,
      };
    }, [vaults, totalActualPct, totalTargetPct]);

  const handleVaultHover = (vaultId: string | null) => {
    if (vaultId !== hoveredVaultId) {
      setHoveredVaultId(vaultId);
      if (vaultId) playMicroTickSound();
    }
  };

  const inspectedVault = vaults.find((v) => v.id === hoveredVaultId) || null;
  const hasData = vaults.length > 0 && (totalActualPct > 0 || totalTargetPct > 0);

  return (
    <div className="vault-orbit-container">
      {/* Header */}
      <div className="vault-orbit-header">
        <div className="vault-orbit-title-group">
          <Orbit size={18} color="var(--accent-cyan)" />
          <div>
            <h4 className="vault-orbit-title">Multi-Vault Concentric Allocation Rings</h4>
            <span className="vault-orbit-subtitle">
              Outer ring: Actual capital weight · Inner ring: Target capital weight
            </span>
          </div>
        </div>
      </div>

      {/* Responsive D3 Concentric Rings Viewport */}
      <div
        className="vault-orbit-canvas-wrap"
        onMouseLeave={() => handleVaultHover(null)}
      >
        {!hasData ? (
          <div className="vault-orbit-empty">
            No connected family vault allocations available to render.
          </div>
        ) : (
          <svg
            className="vault-orbit-svg"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Concentric rings comparing actual versus target capital weights across connected family vaults"
          >
            <g transform={`translate(${CENTER_X}, ${CENTER_Y})`}>
              {/* Subtle concentric guide rings */}
              <circle
                r={OUTER_OUTER_R + 10}
                fill="none"
                stroke="var(--border-subtle)"
                strokeDasharray="3 4"
                opacity={0.45}
              />
              <circle
                r={(OUTER_INNER_R + INNER_OUTER_R) / 2}
                fill="none"
                stroke="var(--border-subtle)"
                strokeDasharray="2 4"
                opacity={0.6}
              />
              <circle
                r={INNER_INNER_R - 6}
                fill="var(--bg-card)"
                stroke="var(--border-subtle)"
                strokeWidth={1}
                opacity={0.9}
              />

              {/* Inner Ring: Target Capital Weights */}
              <g className="vault-ring-target">
                {targetArcs.map((arcDatum) => {
                  const v = arcDatum.data;
                  const isHovered = hoveredVaultId === v.id;
                  const isDimmed = hoveredVaultId !== null && !isHovered;
                  const pathD =
                    (isHovered ? innerHoverArcGen(arcDatum) : innerArcGen(arcDatum)) || '';
                  const angleSpan = arcDatum.endAngle - arcDatum.startAngle;
                  const [lx, ly] = innerArcGen.centroid(arcDatum);

                  return (
                    <g
                      key={`target-${v.id}`}
                      className="vault-arc-group"
                      style={{ opacity: isDimmed ? 0.25 : isHovered ? 0.95 : 0.6 }}
                      onMouseEnter={() => handleVaultHover(v.id)}
                      onFocus={() => handleVaultHover(v.id)}
                      onBlur={() => handleVaultHover(null)}
                      tabIndex={0}
                    >
                      <path
                        d={pathD}
                        fill={v.color}
                        stroke={isHovered ? 'var(--text-primary)' : 'var(--bg-card)'}
                        strokeWidth={isHovered ? 1.8 : 1}
                        className="vault-arc-path"
                      />
                      {angleSpan > 0.42 && (
                        <text
                          x={lx}
                          y={ly}
                          dy="0.35em"
                          textAnchor="middle"
                          className="vault-arc-pct-label mono"
                        >
                          {v.targetPct.toFixed(0)}%
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Outer Ring: Actual Capital Weights */}
              <g className="vault-ring-actual">
                {actualArcs.map((arcDatum) => {
                  const v = arcDatum.data;
                  const isHovered = hoveredVaultId === v.id;
                  const isDimmed = hoveredVaultId !== null && !isHovered;
                  const pathD =
                    (isHovered ? outerHoverArcGen(arcDatum) : outerArcGen(arcDatum)) || '';
                  const angleSpan = arcDatum.endAngle - arcDatum.startAngle;
                  const [lx, ly] = outerArcGen.centroid(arcDatum);

                  return (
                    <g
                      key={`actual-${v.id}`}
                      className="vault-arc-group"
                      style={{ opacity: isDimmed ? 0.3 : 1 }}
                      onMouseEnter={() => handleVaultHover(v.id)}
                      onFocus={() => handleVaultHover(v.id)}
                      onBlur={() => handleVaultHover(null)}
                      tabIndex={0}
                    >
                      <path
                        d={pathD}
                        fill={v.color}
                        stroke={isHovered ? 'var(--text-primary)' : 'var(--bg-card)'}
                        strokeWidth={isHovered ? 2.2 : 1.2}
                        className="vault-arc-path"
                      />
                      {angleSpan > 0.32 && (
                        <text
                          x={lx}
                          y={ly}
                          dy="0.35em"
                          textAnchor="middle"
                          className="vault-arc-pct-label mono"
                        >
                          {v.currentPct.toFixed(1)}%
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Center Summary Readout */}
              <g className="vault-center-readout" pointerEvents="none">
                {inspectedVault ? (
                  <>
                    <text y={-24} textAnchor="middle" className="vault-center-kicker">
                      {truncateLabel(inspectedVault.label.toUpperCase(), 18)}
                    </text>
                    <text y={-2} textAnchor="middle" className="vault-center-value mono">
                      {formatCurrency(inspectedVault.currentVal)}
                    </text>
                    <text y={18} textAnchor="middle" className="vault-center-sub mono">
                      {`${inspectedVault.currentPct.toFixed(1)}% act · ${inspectedVault.targetPct.toFixed(1)}% tgt`}
                    </text>
                    <text
                      y={36}
                      textAnchor="middle"
                      className="vault-center-drift mono"
                      style={{
                        fill:
                          Math.abs(inspectedVault.driftPct) < 1.0
                            ? 'var(--profit-green)'
                            : inspectedVault.driftPct > 0
                            ? 'var(--accent-cyan)'
                            : 'var(--accent-amber)',
                      }}
                    >
                      {`Drift ${inspectedVault.driftPct > 0 ? '+' : ''}${inspectedVault.driftPct.toFixed(1)}%`}
                    </text>
                  </>
                ) : (
                  <>
                    <text y={-20} textAnchor="middle" className="vault-center-kicker">
                      FAMILY CAPITAL
                    </text>
                    <text y={4} textAnchor="middle" className="vault-center-value mono">
                      {formatCurrency(totalHoldingsValue)}
                    </text>
                    <text y={25} textAnchor="middle" className="vault-center-sub mono">
                      {`${vaults.length} Vault${vaults.length === 1 ? '' : 's'} Connected`}
                    </text>
                  </>
                )}
              </g>
            </g>
          </svg>
        )}

        {/* Floating Telemetry HUD */}
        {inspectedVault && (
          <div className="vault-orbit-hud">
            <div className="vault-orbit-hud-title">
              <span
                className="vault-orbit-hud-dot"
                style={{ backgroundColor: inspectedVault.color }}
              />
              {inspectedVault.label} ({inspectedVault.broker})
            </div>
            <div className="vault-orbit-hud-grid mono">
              <span className="vault-orbit-hud-lbl">Current Valuation:</span>
              <span className="vault-orbit-hud-val">
                {formatCurrency(inspectedVault.currentVal)}
              </span>

              <span className="vault-orbit-hud-lbl">Actual Weight:</span>
              <span className="vault-orbit-hud-val">{inspectedVault.currentPct.toFixed(1)}%</span>

              <span className="vault-orbit-hud-lbl">Target Weight:</span>
              <span className="vault-orbit-hud-val">{inspectedVault.targetPct.toFixed(1)}%</span>

              <span className="vault-orbit-hud-lbl">Allocation Drift:</span>
              <span
                className="vault-orbit-hud-val"
                style={{
                  color:
                    Math.abs(inspectedVault.driftPct) < 1.0
                      ? 'var(--profit-green)'
                      : inspectedVault.driftPct > 0
                      ? 'var(--accent-cyan)'
                      : 'var(--accent-amber)',
                }}
              >
                {inspectedVault.driftPct > 0 ? '+' : ''}
                {inspectedVault.driftPct.toFixed(1)}% ({inspectedVault.driftVal > 0 ? '+' : ''}
                {formatCurrency(inspectedVault.driftVal)})
              </span>

              <span className="vault-orbit-hud-lbl">Alignment Order:</span>
              <span
                className="vault-orbit-hud-val"
                style={{
                  color: inspectedVault.driftVal > 0 ? 'var(--loss-red)' : 'var(--profit-green)',
                }}
              >
                {Math.abs(inspectedVault.driftVal) < 1
                  ? 'BALANCED'
                  : inspectedVault.driftVal > 0
                  ? `TRIM ${formatCurrency(inspectedVault.driftVal)}`
                  : `INFLOW ${formatCurrency(Math.abs(inspectedVault.driftVal))}`}
              </span>
            </div>
          </div>
        )}

        {/* Ring Legend */}
        <div className="vault-orbit-legend mono">
          <span className="vault-legend-item">
            <span className="vault-legend-swatch vault-legend-swatch--outer" />
            Outer: Actual Weight
          </span>
          <span className="vault-legend-item">
            <span className="vault-legend-swatch vault-legend-swatch--inner" />
            Inner: Target Weight
          </span>
        </div>
      </div>
    </div>
  );
};
