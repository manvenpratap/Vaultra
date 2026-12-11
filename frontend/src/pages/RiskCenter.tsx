import { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import { LoadingState, EmptyState } from '../components/common/StateView';
import {
  AlertTriangle,
  Info,
  AlertCircle,
  X,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Activity,
  Zap,
  Cpu,
  Layers,
  CheckCircle2,
  PieChart,
  DollarSign,
  HelpCircle
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { fetchDeepRiskProfile, fetchRiskTrajectory, fetchPortfolioHedgeWizard, fetchPortfolioQuantDiagnostics } from '../utils/api';
import {
  formatCurrency,
  getMonthlySipEquivalent,
  getFrequencySuffix
} from '../utils/formatters';
import { useNavigate } from 'react-router-dom';
import { GrowthTrajectoryChart } from '../components/portfolio/GrowthTrajectoryChart';
import { CrisisStressSimulator } from '../components/portfolio/CrisisStressSimulator';
import { ExposureCoachWidget } from '../components/research/ExposureCoachWidget';
import { MarkovRegimePanel } from '../components/research/MarkovRegimePanel';
import { MFOverlapAnalyzer } from '../components/mf/MFOverlapAnalyzer';
import { DerivativesHedgingConsole } from '../components/research/DerivativesHedgingConsole';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { useRegisterSectionGuide } from '../context/guideStore';
import './RiskCenter.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface SubScore {
  id: string;
  name: string;
  score: number;
  max: number;
  description: string;
  color: string;
}

interface Alert {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  message: string;
}

interface SectorRisk {
  name: string;
  weight: number;
  value: number;
  stocksCount: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  color: string;
  stocks: any[];
}

interface SipProjection {
  name: string;
  monthlySip: number;
  projectedCorpus: number;
  cagr: number;
}

export type RiskDrawerType =
  | 'score_detail'
  | 'hhi_detail'
  | 'cagr_detail'
  | 'drawdown_detail'
  | 'cash_detail'
  | 'subscore_detail'
  | 'trajectory_detail'
  | 'alerts_detail'
  | 'sectors_detail'
  | 'sip_detail'
  | 'mf_overlap'
  | 'hedging_detail';

import { usePortfolioScope } from '../context/PortfolioScopeContext';

/* ── Reusable Institutional Visualizations & Gauges ────────────────────────── */

function SpeedometerGauge({ score, level, size = 'md' }: { score: number; level: string; size?: 'sm' | 'md' | 'lg' }) {
  const normalizedScore = Math.max(0, Math.min(100, Math.round(score || 0)));
  const angle = -180 + (normalizedScore / 100) * 180;
  const rad = (angle * Math.PI) / 180;
  const beadX = 100 + 72 * Math.cos(rad);
  const beadY = 95 + 72 * Math.sin(rad);
  const notchOutX = 100 + 83 * Math.cos(rad);
  const notchOutY = 95 + 83 * Math.sin(rad);
  const notchInX = 100 + 62 * Math.cos(rad);
  const notchInY = 95 + 62 * Math.sin(rad);

  const levelColor =
    level === 'HIGH_RISK' || level === 'HIGH' ? 'var(--loss-red, #ef4444)' :
      level === 'MODERATE' ? 'var(--accent-amber, #f59e0b)' : 'var(--profit-green, #10b981)';

  const svgWidth = size === 'lg' ? '184px' : size === 'sm' ? '118px' : '150px';
  const svgHeight = size === 'lg' ? '110px' : size === 'sm' ? '72px' : '92px';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg viewBox="0 0 200 112" style={{ width: svgWidth, height: svgHeight, overflow: 'visible' }}>
        <defs>
          <linearGradient id="speedometerGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="40%" stopColor="#22c55e" />
            <stop offset="65%" stopColor="#f59e0b" />
            <stop offset="85%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
          <filter id="gaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        {/* Inner subtle track */}
        <path
          d="M 40 95 A 60 60 0 0 1 160 95"
          fill="none"
          stroke="var(--border-subtle, rgba(148, 163, 184, 0.25))"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />
        {/* Background track arc */}
        <path
          d="M 28 95 A 72 72 0 0 1 172 95"
          fill="none"
          stroke="color-mix(in srgb, var(--text-primary) 12%, transparent)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        {/* Active colored gradient arc */}
        <path
          d="M 28 95 A 72 72 0 0 1 172 95"
          fill="none"
          stroke="url(#speedometerGradient)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray="226.2"
          strokeDashoffset={226.2 - (normalizedScore / 100) * 226.2}
          filter="url(#gaugeGlow)"
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
        {/* Tick marks */}
        {[0, 25, 50, 75, 100].map((t) => {
          const tAngle = (-180 + (t / 100) * 180) * (Math.PI / 180);
          const x1 = 100 + 81 * Math.cos(tAngle);
          const y1 = 95 + 81 * Math.sin(tAngle);
          const x2 = 100 + 87 * Math.cos(tAngle);
          const y2 = 95 + 87 * Math.sin(tAngle);
          return (
            <line
              key={t}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--text-muted, rgba(148, 163, 184, 0.65))"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          );
        })}
        {/* Non-overlapping Track Pointer Notch + Bead (leaves inner well clear) */}
        <line
          x1={notchInX}
          y1={notchInY}
          x2={notchOutX}
          y2={notchOutY}
          stroke={levelColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx={beadX} cy={beadY} r="5" fill={levelColor} stroke="var(--bg-card)" strokeWidth="2" />
        {/* Center Score cleanly inside clear semicircular well */}
        <text
          x="100"
          y="85"
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize={size === 'sm' ? '20' : '24'}
          fontWeight="800"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {normalizedScore}
          <tspan fontSize="11" fill="var(--text-muted)" fontWeight="600">/100</tspan>
        </text>
      </svg>
      <div style={{ textAlign: 'center', marginTop: '4px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '2px 9px',
          borderRadius: '999px',
          background: `color-mix(in srgb, ${levelColor} 14%, transparent)`,
          color: `color-mix(in srgb, ${levelColor} 78%, var(--text-primary))`,
          fontSize: '10.5px',
          fontWeight: 800,
          letterSpacing: '0.6px',
          border: `1px solid color-mix(in srgb, ${levelColor} 35%, transparent)`
        }}>
          {level.replace('_', ' ')}
        </div>
      </div>
    </div>
  );
}

function HHISpectrumBar({ hhi }: { hhi: number }) {
  const clamped = Math.max(0, Math.min(5000, Number(hhi) || 0));
  let pct = 0;
  if (clamped <= 1500) {
    pct = (clamped / 1500) * 45;
  } else if (clamped <= 2500) {
    pct = 45 + ((clamped - 1500) / 1000) * 30;
  } else {
    pct = 75 + ((clamped - 2500) / 2500) * 25;
  }

  const isLow = clamped < 1500;
  const isMed = clamped >= 1500 && clamped < 2500;
  const markerColor = isLow ? 'var(--profit-green, #10b981)' : isMed ? 'var(--accent-amber, #f59e0b)' : 'var(--loss-red, #ef4444)';
  const thumbLeft = `${Math.max(3, Math.min(97, pct))}%`;

  return (
    <div style={{ width: '100%' }}>
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '45fr 30fr 25fr', gap: '3px', height: '7px', margin: '6px 0 9px' }}>
        <div style={{ borderRadius: '4px 1px 1px 4px', background: 'rgba(16, 185, 129, 0.78)' }} />
        <div style={{ borderRadius: '1px', background: 'rgba(245, 158, 11, 0.78)' }} />
        <div style={{ borderRadius: '1px 4px 4px 1px', background: 'rgba(239, 68, 68, 0.78)' }} />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '50%',
            left: thumbLeft,
            transform: 'translate(-50%, -50%)',
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            background: '#ffffff',
            border: `3px solid ${markerColor}`,
            boxShadow: '0 1px 6px rgba(0,0,0,0.45)',
            transition: 'left 0.5s ease',
          }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
        <span style={{ color: isLow ? 'var(--profit-green)' : undefined, fontWeight: isLow ? 700 : 500 }}>&lt;1500 Diversified</span>
        <span style={{ color: isMed ? 'var(--accent-amber)' : undefined, fontWeight: isMed ? 700 : 500 }}>1500–2500 Mod</span>
        <span style={{ color: !isLow && !isMed ? 'var(--loss-red)' : undefined, fontWeight: !isLow && !isMed ? 700 : 500 }}>&gt;2500 High</span>
      </div>
    </div>
  );
}

function WealthConeSparkline() {
  return (
    <svg viewBox="0 0 220 46" style={{ width: '100%', height: '38px', overflow: 'visible' }}>
      <defs>
        <linearGradient id="coneSparkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(0, 245, 212, 0.06)" />
          <stop offset="100%" stopColor="rgba(16, 185, 129, 0.22)" />
        </linearGradient>
      </defs>
      <polygon
        points="8,36 70,29 140,18 212,6 212,40 140,38 70,37 8,36"
        fill="url(#coneSparkGrad)"
      />
      <line x1="8" y1="36" x2="212" y2="36" stroke="var(--border-subtle, rgba(148,163,184,0.28))" strokeDasharray="3 3" strokeWidth="1" />
      <polyline points="8,36 70,31 140,22 212,13" fill="none" stroke="var(--accent-cyan)" strokeWidth="2" />
      <polyline points="8,36 70,29 140,18 212,6" fill="none" stroke="var(--profit-green)" strokeWidth="1.4" />
      <polyline points="8,36 70,34 140,30 212,24" fill="none" stroke="var(--accent-amber)" strokeWidth="1.2" strokeDasharray="2 2" />
      <circle cx="212" cy="6" r="2.8" fill="var(--profit-green)" />
      <circle cx="212" cy="13" r="2.8" fill="var(--accent-cyan)" />
    </svg>
  );
}

function VennOverlapPreview({ mfCount = 0, sipCount = 0 }: { mfCount?: number; sipCount?: number }) {
  return (
    <svg viewBox="0 0 240 46" style={{ width: '100%', height: '38px', overflow: 'visible' }}>
      <defs>
        <radialGradient id="vennGradA" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(59, 130, 246, 0.28)" />
          <stop offset="100%" stopColor="rgba(59, 130, 246, 0.06)" />
        </radialGradient>
        <radialGradient id="vennGradB" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(0, 245, 212, 0.28)" />
          <stop offset="100%" stopColor="rgba(0, 245, 212, 0.06)" />
        </radialGradient>
      </defs>
      <circle cx="104" cy="23" r="17" fill="url(#vennGradA)" stroke="rgba(59, 130, 246, 0.65)" strokeWidth="1.3" />
      <circle cx="136" cy="23" r="17" fill="url(#vennGradB)" stroke="rgba(0, 245, 212, 0.65)" strokeWidth="1.3" />
      <ellipse cx="120" cy="23" rx="7" ry="13" fill="rgba(245, 158, 11, 0.24)" stroke="var(--accent-amber)" strokeWidth="1.2" />
      <text x="72" y="26" textAnchor="end" fill="var(--text-muted)" fontSize="9.5" fontFamily="var(--font-mono, monospace)" fontWeight="600">
        {mfCount} FUNDS
      </text>
      <text x="168" y="26" textAnchor="start" fill="var(--accent-cyan)" fontSize="9.5" fontFamily="var(--font-mono, monospace)" fontWeight="600">
        {sipCount} SIPS
      </text>
    </svg>
  );
}

function BetaSensitivityMeter({ beta }: { beta: number }) {
  const safeBeta = Number.isFinite(beta) && beta > 0 ? beta : 1.0;
  const normalized = Math.max(0.5, Math.min(1.5, safeBeta));
  const pct = ((normalized - 0.5) / 1.0) * 100;
  return (
    <div style={{ width: '100%' }}>
      <div style={{ position: 'relative', height: '7px', borderRadius: '4px', background: 'color-mix(in srgb, var(--text-primary) 10%, transparent)', border: '1px solid var(--border-subtle)', margin: '6px 0 9px' }}>
        <div style={{ position: 'absolute', left: '40%', width: '20%', height: '100%', background: 'rgba(16, 185, 129, 0.24)', borderRadius: '2px' }} />
        <div style={{ position: 'absolute', left: '50%', width: '1.5px', height: '11px', top: '-2px', background: 'var(--border-strong, rgba(148,163,184,0.55))' }} />
        <div
          style={{
            position: 'absolute',
            left: `${Math.max(3, Math.min(97, pct))}%`,
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: '10px',
            height: '14px',
            background: 'var(--accent-amber)',
            borderRadius: '3px',
            border: '1.5px solid var(--bg-card)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.35)'
          }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-muted)' }}>
        <span>0.5x Low</span>
        <span style={{ color: 'var(--profit-green)', fontWeight: 600 }}>1.0x Market</span>
        <span>1.5x High</span>
      </div>
    </div>
  );
}

interface RadarFactorPoint {
  name: string;
  pct: number;
  rawScore?: number;
  rawMax?: number;
  targetPct: number;
  angle: number;
}

const CONSERVATIVE_TARGET_PCT = 35;

function MultiFactorRiskRadar({ subScores }: { subScores: any[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const factors = useMemo<RadarFactorPoint[]>(() => {
    if (!subScores || subScores.length === 0) return [];
    const total = subScores.length;
    return subScores.map((s: any, idx: number) => {
      const pct = Math.min(
        100,
        Math.max(
          0,
          s.score !== undefined
            ? Number(s.score)
            : Math.round(((s.rawScore || 0) / (s.rawMax || 20)) * 100)
        )
      );
      return {
        name: s.name || s.label || s.key || `Factor ${idx + 1}`,
        pct,
        rawScore: s.rawScore,
        rawMax: s.rawMax,
        targetPct: CONSERVATIVE_TARGET_PCT,
        angle: (Math.PI * 2 * idx) / total,
      };
    });
  }, [subScores]);

  const centerX = 230;
  const centerY = 165;
  const maxRadius = 112;
  const levels = [20, 40, 60, 80, 100];

  const { rScale, currentPath, targetPath, gridPaths } = useMemo(() => {
    const scale = d3.scaleLinear().domain([0, 100]).range([0, maxRadius]).clamp(true);
    const radialLine = d3
      .lineRadial<[number, number]>()
      .angle((d) => d[0])
      .radius((d) => scale(d[1]))
      .curve(d3.curveLinearClosed);

    const curPath =
      factors.length > 0
        ? radialLine(factors.map((f) => [f.angle, f.pct])) || ''
        : '';
    const tgtPath =
      factors.length > 0
        ? radialLine(factors.map((f) => [f.angle, f.targetPct])) || ''
        : '';
    const grids = levels.map((lvl) => ({
      lvl,
      d:
        factors.length > 0
          ? radialLine(factors.map((f) => [f.angle, lvl])) || ''
          : '',
    }));

    return { rScale: scale, currentPath: curPath, targetPath: tgtPath, gridPaths: grids };
  }, [factors]);

  if (factors.length === 0) {
    return (
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
          8-Factor Risk Attribution Radar
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '24px 0', textAlign: 'center' }}>
          No risk factor sub-scores available for this portfolio.
        </div>
      </div>
    );
  }

  const hoveredFactor = hoveredIdx !== null ? factors[hoveredIdx] : null;

  return (
    <div style={{ position: 'relative', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
            8-Factor Risk Attribution Radar
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Current portfolio sub-scores vs Conservative Target ({CONSERVATIVE_TARGET_PCT}%)
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 11, flexWrap: 'wrap' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-cyan)' }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'color-mix(in srgb, var(--accent-cyan) 35%, transparent)', border: '1px solid var(--accent-cyan)' }} />
            Current Portfolio
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--profit-green)' }}>
            <span style={{ width: 12, height: 0, borderTop: '2px dashed var(--profit-green)' }} />
            Conservative Target ({CONSERVATIVE_TARGET_PCT}%)
          </span>
        </div>
      </div>

      <div style={{ position: 'relative' }}>
        <svg viewBox="0 0 460 330" style={{ width: '100%', maxHeight: '320px', overflow: 'visible' }} role="img" aria-label="8-Factor Risk Attribution Radar">
          <defs>
            <radialGradient id="radarFillGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity={0.05} />
            </radialGradient>
          </defs>

          <g transform={`translate(${centerX}, ${centerY})`}>
            {/* Concentric D3 radial grid rings */}
            {gridPaths.map(({ lvl, d }) => (
              <g key={lvl}>
                <path
                  d={d}
                  fill="none"
                  stroke="var(--border-subtle, rgba(255, 255, 255, 0.1))"
                  strokeWidth="1"
                />
                <text
                  x={4}
                  y={-rScale(lvl) + 3}
                  fill="var(--text-muted)"
                  fontSize="8.5"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {lvl}%
                </text>
              </g>
            ))}

            {/* Axis spokes & labels */}
            {factors.map((f, i) => {
              const endX = maxRadius * Math.sin(f.angle);
              const endY = -maxRadius * Math.cos(f.angle);
              const labelDist = maxRadius + 22;
              const labelX = labelDist * Math.sin(f.angle);
              const labelY = -labelDist * Math.cos(f.angle);
              const cosSin = Math.sin(f.angle);
              const textAnchor = Math.abs(cosSin) < 0.15 ? 'middle' : cosSin > 0 ? 'start' : 'end';
              const isHovered = hoveredIdx === i;
              const labelColor = f.pct > 60 ? 'var(--loss-red)' : f.pct > CONSERVATIVE_TARGET_PCT ? 'var(--accent-amber)' : 'var(--text-secondary)';

              return (
                <g key={f.name}>
                  <line
                    x1={0}
                    y1={0}
                    x2={endX}
                    y2={endY}
                    stroke={isHovered ? 'var(--accent-cyan)' : 'var(--border-subtle, rgba(255, 255, 255, 0.12))'}
                    strokeWidth={isHovered ? '1.5' : '1'}
                  />
                  <text
                    x={labelX}
                    y={labelY + 4}
                    textAnchor={textAnchor}
                    fill={isHovered ? 'var(--text-primary)' : labelColor}
                    fontSize="10"
                    fontWeight={isHovered ? '700' : '600'}
                    fontFamily="var(--font-mono, monospace)"
                    style={{ cursor: 'pointer', transition: 'fill 0.15s ease' }}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    {f.name} ({f.pct}%)
                  </text>
                </g>
              );
            })}

            {/* Conservative Target closed radial polygon */}
            <path
              d={targetPath}
              fill="color-mix(in srgb, var(--profit-green) 8%, transparent)"
              stroke="var(--profit-green)"
              strokeWidth="1.5"
              strokeDasharray="5 3"
            />

            {/* Current Portfolio closed radial polygon */}
            <path
              d={currentPath}
              fill="url(#radarFillGrad)"
              stroke="var(--accent-cyan)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />

            {/* Interactive vertex markers */}
            {factors.map((f, i) => {
              const r = rScale(f.pct);
              const dotX = r * Math.sin(f.angle);
              const dotY = -r * Math.cos(f.angle);
              const dotColor = f.pct > 60 ? 'var(--loss-red)' : f.pct > CONSERVATIVE_TARGET_PCT ? 'var(--accent-amber)' : 'var(--accent-cyan)';
              const isHovered = hoveredIdx === i;

              return (
                <g
                  key={f.name}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <circle cx={dotX} cy={dotY} r={12} fill="transparent" />
                  <circle
                    cx={dotX}
                    cy={dotY}
                    r={isHovered ? 6.5 : 4.5}
                    fill="var(--bg-primary, #0d1117)"
                    stroke={dotColor}
                    strokeWidth={isHovered ? 2.5 : 2}
                  />
                </g>
              );
            })}
          </g>
        </svg>

        {hoveredFactor && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              background: 'var(--bg-secondary, rgba(15, 23, 42, 0.95))',
              border: '1px solid var(--border-color)',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: 11,
              pointerEvents: 'none',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
              minWidth: 175,
              zIndex: 10,
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
              {hoveredFactor.name}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: 'var(--accent-cyan)' }}>
              <span>Current:</span>
              <span className="mono" style={{ fontWeight: 700 }}>
                {hoveredFactor.pct}%
                {hoveredFactor.rawScore !== undefined && hoveredFactor.rawMax !== undefined
                  ? ` (${hoveredFactor.rawScore}/${hoveredFactor.rawMax})`
                  : ''}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: 'var(--profit-green)' }}>
              <span>Conservative Target:</span>
              <span className="mono" style={{ fontWeight: 700 }}>{hoveredFactor.targetPct}%</span>
            </div>
            <div
              style={{
                marginTop: 4,
                paddingTop: 4,
                borderTop: '1px solid var(--border-subtle)',
                color: hoveredFactor.pct > hoveredFactor.targetPct ? 'var(--accent-amber)' : 'var(--profit-green)',
                fontWeight: 600,
              }}
            >
              {hoveredFactor.pct > hoveredFactor.targetPct
                ? `+${hoveredFactor.pct - hoveredFactor.targetPct}% above target`
                : 'Within conservative target'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface LorenzPoint {
  rank: number;
  label: string;
  weight: number;
  pctHoldings: number;
  pctWeight: number;
}

function ParetoLorenzCurve({
  holdings,
  sectors,
  hhi,
}: {
  holdings?: any[];
  sectors?: SectorRisk[];
  hhi?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { points, sourceType, cr1, cr5, cr10, gini, itemCount } = useMemo(() => {
    const validHoldings = (holdings || [])
      .map((h: any) => ({
        label: h.symbol || h.name || 'Holding',
        weight: Number(h.weight_pct ?? h.weight ?? 0),
      }))
      .filter((item) => Number.isFinite(item.weight) && item.weight > 0);

    const validSectors = (sectors || [])
      .map((s: any) => ({
        label: s.name || s.sector || 'Sector',
        weight: Number(s.weight ?? s.pct ?? 0),
      }))
      .filter((item) => Number.isFinite(item.weight) && item.weight > 0);

    const useHoldings = validHoldings.length > 0;
    const rawItems = useHoldings ? validHoldings : validSectors;
    const src: 'holdings' | 'sectors' | 'none' =
      rawItems.length === 0 ? 'none' : useHoldings ? 'holdings' : 'sectors';

    if (rawItems.length === 0) {
      return {
        points: [] as LorenzPoint[],
        sourceType: src,
        cr1: '0.0',
        cr5: '0.0',
        cr10: '0.0',
        gini: 0,
        itemCount: 0,
      };
    }

    const sorted = [...rawItems].sort((a, b) => b.weight - a.weight);
    const totalWeight = sorted.reduce((acc, item) => acc + item.weight, 0) || 100;
    const n = sorted.length;

    let cumulative = 0;
    const pts: LorenzPoint[] = [
      { rank: 0, label: 'Origin', weight: 0, pctHoldings: 0, pctWeight: 0 },
    ];
    sorted.forEach((item, idx) => {
      cumulative += item.weight;
      pts.push({
        rank: idx + 1,
        label: item.label,
        weight: item.weight,
        pctHoldings: ((idx + 1) / n) * 100,
        pctWeight: Math.min(100, (cumulative / totalWeight) * 100),
      });
    });

    // Trapezoidal area under Lorenz curve vs 45-degree equality line -> Gini coefficient
    let areaUnderCurve = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = (pts[i].pctHoldings - pts[i - 1].pctHoldings) / 100;
      const avgY = (pts[i].pctWeight + pts[i - 1].pctWeight) / 200;
      areaUnderCurve += dx * avgY;
    }
    const giniCoeff = Math.max(0, Math.min(1, (areaUnderCurve - 0.5) / 0.5));

    const c1 = sorted[0]?.weight.toFixed(1) || '0.0';
    const c5 = sorted.slice(0, 5).reduce((acc, item) => acc + item.weight, 0).toFixed(1);
    const c10 = sorted.slice(0, 10).reduce((acc, item) => acc + item.weight, 0).toFixed(1);

    return {
      points: pts,
      sourceType: src,
      cr1: c1,
      cr5: c5,
      cr10: c10,
      gini: giniCoeff,
      itemCount: n,
    };
  }, [holdings, sectors]);

  const pLeft = 50;
  const pTop = 20;
  const pWidth = 420;
  const pHeight = 180;
  const pBottom = pTop + pHeight;

  const { xScale, yScale, lorenzPath, equalityPath, areaPath } = useMemo(() => {
    const xs = d3.scaleLinear().domain([0, 100]).range([pLeft, pLeft + pWidth]);
    const ys = d3.scaleLinear().domain([0, 100]).range([pBottom, pTop]);

    const lineGen = d3
      .line<LorenzPoint>()
      .x((d) => xs(d.pctHoldings))
      .y((d) => ys(d.pctWeight));

    const eqLineGen = d3
      .line<LorenzPoint>()
      .x((d) => xs(d.pctHoldings))
      .y((d) => ys(d.pctHoldings));

    const areaGen = d3
      .area<LorenzPoint>()
      .x((d) => xs(d.pctHoldings))
      .y0((d) => ys(d.pctHoldings))
      .y1((d) => ys(d.pctWeight));

    return {
      xScale: xs,
      yScale: ys,
      lorenzPath: points.length > 1 ? lineGen(points) || '' : '',
      equalityPath: points.length > 1 ? eqLineGen(points) || '' : '',
      areaPath: points.length > 1 ? areaGen(points) || '' : '',
    };
  }, [points]);

  if (sourceType === 'none') {
    return (
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
          HHI &amp; Concentration Lorenz Curve
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '24px 0', textAlign: 'center' }}>
          No holding or sector weight data available to plot the concentration curve.
        </div>
      </div>
    );
  }

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const unitLabel = sourceType === 'holdings' ? 'holdings' : 'sectors';

  return (
    <div style={{ position: 'relative', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
            HHI &amp; Concentration Lorenz Curve
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Cumulative portfolio weight across {itemCount} {unitLabel} vs equal-weight 45° diagonal · Gini: {gini.toFixed(2)}
            {hhi !== undefined ? ` · HHI: ${hhi}` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ padding: '4px 10px', background: 'color-mix(in srgb, var(--accent-blue, #3b82f6) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--accent-blue, #3b82f6) 35%, transparent)', borderRadius: 6, textAlign: 'center' }}>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', display: 'block' }}>CR-1 (TOP 1)</span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-blue, #3b82f6)' }}>{cr1}%</span>
          </div>
          <div style={{ padding: '4px 10px', background: 'color-mix(in srgb, var(--accent-cyan) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--accent-cyan) 35%, transparent)', borderRadius: 6, textAlign: 'center' }}>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', display: 'block' }}>CR-5 (TOP 5)</span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: 'var(--accent-cyan)' }}>{cr5}%</span>
          </div>
          <div style={{ padding: '4px 10px', background: 'color-mix(in srgb, var(--profit-green) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--profit-green) 35%, transparent)', borderRadius: 6, textAlign: 'center' }}>
            <span style={{ fontSize: 9, color: 'var(--text-muted)', display: 'block' }}>CR-10 (TOP 10)</span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: 'var(--profit-green)' }}>{cr10}%</span>
          </div>
        </div>
      </div>

      <div style={{ position: 'relative' }}>
        <svg viewBox="0 0 500 245" style={{ width: '100%', maxHeight: '250px', overflow: 'visible' }} role="img" aria-label="HHI and Concentration Lorenz Curve">
          <defs>
            <linearGradient id="lorenzFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--accent-blue, #3b82f6)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--accent-blue, #3b82f6)" stopOpacity={0.04} />
            </linearGradient>
          </defs>

          {[0, 25, 50, 75, 100].map((pct) => (
            <g key={pct}>
              <line x1={pLeft} y1={yScale(pct)} x2={pLeft + pWidth} y2={yScale(pct)} stroke="var(--border-subtle, rgba(255,255,255,0.06))" strokeWidth="1" />
              <text x={pLeft - 8} y={yScale(pct) + 4} textAnchor="end" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono, monospace)">{pct}%</text>
              <line x1={xScale(pct)} y1={pTop} x2={xScale(pct)} y2={pBottom} stroke="var(--border-subtle, rgba(255,255,255,0.06))" strokeWidth="1" />
              <text x={xScale(pct)} y={pBottom + 16} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono, monospace)">{pct}%</text>
            </g>
          ))}

          {/* Shaded Lorenz inequality gap between curve and equal-weight diagonal */}
          <path d={areaPath} fill="url(#lorenzFill)" />

          {/* Equal-weight 45-degree diagonal */}
          <path
            d={equalityPath}
            fill="none"
            stroke="var(--text-muted)"
            strokeOpacity={0.55}
            strokeDasharray="4 3"
            strokeWidth="1.5"
          />

          {/* Lorenz cumulative concentration curve */}
          <path
            d={lorenzPath}
            fill="none"
            stroke="var(--accent-blue, #3b82f6)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Hovered vertical crosshair */}
          {hoveredPoint && hoveredPoint.rank > 0 && (
            <line
              x1={xScale(hoveredPoint.pctHoldings)}
              y1={pTop}
              x2={xScale(hoveredPoint.pctHoldings)}
              y2={pBottom}
              stroke="var(--accent-cyan)"
              strokeDasharray="3 3"
              strokeWidth="1"
              opacity={0.65}
            />
          )}

          {/* Interactive rank nodes */}
          {points.slice(1).map((pt, idx) => {
            const pointIndex = idx + 1;
            const cx = xScale(pt.pctHoldings);
            const cy = yScale(pt.pctWeight);
            const isHovered = hoveredIdx === pointIndex;
            return (
              <g
                key={`${pt.rank}-${pt.label}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredIdx(pointIndex)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle cx={cx} cy={cy} r={9} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : itemCount <= 20 ? 3.2 : 2}
                  fill={isHovered ? 'var(--accent-cyan)' : 'var(--bg-primary, #0d1117)'}
                  stroke={isHovered ? 'var(--text-primary)' : 'var(--accent-blue, #3b82f6)'}
                  strokeWidth={isHovered ? 2 : 1.5}
                />
              </g>
            );
          })}

          <text x={pLeft + pWidth / 2} y={pBottom + 32} textAnchor="middle" fill="var(--text-muted)" fontSize="10">
            Cumulative % of {sourceType === 'holdings' ? 'Holdings' : 'Sectors'} (Ranked Descending)
          </text>
          <text x="14" y={pTop + pHeight / 2} textAnchor="middle" fill="var(--text-muted)" fontSize="10" transform={`rotate(-90 14 ${pTop + pHeight / 2})`}>
            Cumulative Weight %
          </text>
        </svg>

        {hoveredPoint && hoveredPoint.rank > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 6,
              right: 8,
              background: 'var(--bg-secondary, rgba(15, 23, 42, 0.95))',
              border: '1px solid var(--border-color)',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: 11,
              pointerEvents: 'none',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
              minWidth: 185,
              zIndex: 10,
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
              #{hoveredPoint.rank} · {hoveredPoint.label}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: 'var(--text-secondary)' }}>
              <span>Individual Weight:</span>
              <span className="mono" style={{ fontWeight: 700 }}>{hoveredPoint.weight.toFixed(2)}%</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: 'var(--accent-blue, #3b82f6)' }}>
              <span>Cumulative Weight:</span>
              <span className="mono" style={{ fontWeight: 700 }}>{hoveredPoint.pctWeight.toFixed(1)}%</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: 'var(--text-muted)' }}>
              <span>Equal-Weight Baseline:</span>
              <span className="mono">{hoveredPoint.pctHoldings.toFixed(1)}%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function YieldWaterfallChart({ cagr }: { cagr: any }) {
  const eq = cagr?.equity_cagr_pct || 0.8;
  const mf = cagr?.mf_cagr_pct || 28.57;
  const blended = cagr?.blended_cagr_pct || 19.33;
  const nifty = 13.4;
  const hurdle = 7.0;

  const items = [
    { label: 'Blended Portfolio', val: blended, color: 'var(--accent-cyan)', highlight: true, note: 'Net compounded' },
    { label: 'Mutual Funds CAGR', val: mf, color: 'var(--profit-green)', note: 'Active SIP compounding' },
    { label: 'Nifty 50 Benchmark', val: nifty, color: 'var(--text-muted)', note: 'Index market return' },
    { label: 'Fixed Deposit Hurdle', val: hurdle, color: 'var(--accent-amber)', note: 'Risk-free benchmark' },
    { label: 'Direct Equities CAGR', val: eq, color: 'var(--accent-blue, #3b82f6)', note: 'Cash equity portfolio' }
  ];

  const maxVal = 35;
  const alpha = (blended - nifty).toFixed(2);

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Comparative Annualized Yield &amp; Benchmark Alpha</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Portfolio outperformance vs standard Indian market benchmarks</div>
        </div>
        <div style={{ padding: '4px 12px', background: Number(alpha) >= 0 ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', border: `1px solid ${Number(alpha) >= 0 ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`, borderRadius: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>ALPHA VS NIFTY: </span>
          <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: Number(alpha) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
            {Number(alpha) >= 0 ? '+' : ''}{alpha}%
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {items.map((it) => {
          const widthPct = Math.min(100, Math.max(2, (it.val / maxVal) * 100));
          return (
            <div key={it.label} className="risk-yield-waterfall-row">
              <div>
                <div style={{ fontSize: 12, fontWeight: it.highlight ? 800 : 600, color: it.highlight ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{it.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{it.note}</div>
              </div>
              <div style={{ height: 18, background: 'rgba(255,255,255,0.04)', borderRadius: 4, overflow: 'hidden', position: 'relative' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${widthPct}%`,
                    background: it.color,
                    borderRadius: 4
                  }}
                />
              </div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 800, color: it.color, textAlign: 'right' }}>
                +{it.val.toFixed(2)}%
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UnderwaterDrawdownChart({ liveDrawdown }: { liveDrawdown?: any }) {
  const series: Array<{ date: string; dd_pct: number }> = liveDrawdown?.series || [];
  if (series.length < 2) {
    return (
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Underwater Drawdown Depth &amp; Peak Recovery Curve</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
          Live historical return series (&ge; 30 trading days across &ge; 2 equities) required to trace realized peak-to-trough drawdowns.
        </div>
      </div>
    );
  }

  const maxDd = Number(liveDrawdown.max_drawdown_pct ?? 0);
  const currDd = Number(liveDrawdown.current_dd_pct ?? 0);
  const atHighs = Boolean(liveDrawdown.at_highs);
  const yFloor = Math.min(-5, Math.floor((maxDd * 1.15) / 5) * 5);
  const ySpan = Math.max(5, Math.abs(yFloor));
  const xStart = 44;
  const xEnd = 504;
  const yTop = 36;
  const yBot = 160;
  const toX = (idx: number) => xStart + (idx / (series.length - 1)) * (xEnd - xStart);
  const toY = (dd: number) => yTop + (Math.min(ySpan, Math.abs(Math.min(0, dd))) / ySpan) * (yBot - yTop);

  const linePts = series.map((pt, idx) => `${toX(idx).toFixed(1)},${toY(pt.dd_pct).toFixed(1)}`).join(' ');
  const polyPts = `${xStart},${yTop} ${linePts} ${xEnd},${yTop}`;
  let troughIdx = 0;
  series.forEach((pt, idx) => {
    if (pt.dd_pct < series[troughIdx].dd_pct) troughIdx = idx;
  });
  const gridTicks = [0.33, 0.66, 1.0].map((f) => Math.round(yFloor * f));

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Underwater Drawdown Depth &amp; Peak Recovery Curve</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>1Y realized portfolio peak-to-trough decline ({series[0]?.date} → {series[series.length - 1]?.date})</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ padding: '3px 8px', borderRadius: 4, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', fontSize: 11, color: 'var(--loss-red)', fontWeight: 700 }}>
            Max Trough: {maxDd.toFixed(2)}% ({liveDrawdown.trough_date || '—'})
          </div>
          <div style={{ padding: '3px 8px', borderRadius: 4, background: atHighs ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)', border: `1px solid ${atHighs ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`, fontSize: 11, color: atHighs ? 'var(--profit-green)' : 'var(--accent-amber)', fontWeight: 700 }}>
            {atHighs ? 'At High Water Mark (0.0%)' : `Current DD: ${currDd.toFixed(2)}%`}
          </div>
        </div>
      </div>

      <svg viewBox="0 0 520 182" style={{ width: '100%', maxHeight: '200px', overflow: 'visible' }}>
        <defs>
          <linearGradient id="underwaterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(239, 68, 68, 0.1)" />
            <stop offset="100%" stopColor="rgba(239, 68, 68, 0.45)" />
          </linearGradient>
        </defs>

        <line x1={xStart} y1={yTop} x2={xEnd} y2={yTop} stroke="var(--border-strong)" strokeWidth="1.4" />
        <text x={xStart - 6} y={yTop + 3} textAnchor="end" fill="var(--text-muted)" fontSize="9" className="mono">0%</text>
        <text x={xEnd} y={yTop - 8} textAnchor="end" fill="var(--profit-green)" fontSize="9" fontWeight="700">HIGH WATER MARK</text>

        {gridTicks.map((d) => {
          const y = toY(d);
          return (
            <g key={d}>
              <line x1={xStart} y1={y} x2={xEnd} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray="3 3" />
              <text x={xStart - 6} y={y + 3} textAnchor="end" fill="var(--text-muted)" fontSize="9" className="mono">{d}%</text>
            </g>
          );
        })}

        <polygon points={polyPts} fill="url(#underwaterGrad)" />
        <polyline points={linePts} fill="none" stroke="var(--loss-red)" strokeWidth="2" />

        <circle cx={toX(troughIdx)} cy={toY(series[troughIdx].dd_pct)} r="4" fill="var(--bg-card)" stroke="var(--loss-red)" strokeWidth="2.2" />
        <text x={Math.min(xEnd - 30, Math.max(xStart + 30, toX(troughIdx)))} y={Math.min(176, toY(series[troughIdx].dd_pct) + 14)} textAnchor="middle" fill="var(--loss-red)" fontSize="9" fontWeight="700" className="mono">
          {series[troughIdx].dd_pct.toFixed(1)}% ({series[troughIdx].date})
        </text>
      </svg>
    </div>
  );
}

function LiquidityStackChart({ metrics }: { metrics: any }) {
  const cashPct = metrics?.cash_pct || 0.59;
  const equityPct = +(100 - cashPct).toFixed(2);
  const monthlySip = metrics?.monthly_sip_commitment || 23833;
  const liquidCashAmount = metrics?.liquid_cash_amount || 15000;
  const runwayMonths = +(liquidCashAmount / Math.max(1, monthlySip)).toFixed(1);

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Decomposed Portfolio Liquidity Structure</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Allocated equity capital vs unencumbered cash buffer</div>
        </div>
        <div style={{ padding: '4px 10px', borderRadius: 6, background: runwayMonths >= 3 ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)', border: `1px solid ${runwayMonths >= 3 ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}` }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>SIP RUNWAY: </span>
          <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: runwayMonths >= 3 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>{runwayMonths} Months</span>
        </div>
      </div>

      <div style={{ height: 28, borderRadius: 6, display: 'flex', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 14 }}>
        <div style={{ width: `${equityPct}%`, background: 'linear-gradient(90deg, #3b82f6, #00f5d4)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0d1117', fontSize: 11, fontWeight: 800 }}>
          {equityPct > 15 ? `Invested Equities (${equityPct}%)` : ''}
        </div>
        <div style={{ width: `${Math.max(5, cashPct)}%`, background: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0d1117', fontSize: 10, fontWeight: 800 }}>
          {cashPct}%
        </div>
      </div>

      <div className="risk-drawer-grid-3">
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.2)' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Invested Assets</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-blue, #3b82f6)', marginTop: 2 }}>{equityPct}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Productive capital</div>
        </div>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Free Liquid Cash</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)', marginTop: 2 }}>₹{liquidCashAmount.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{cashPct}% of total AUM</div>
        </div>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Monthly SIP Drag</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--profit-green)', marginTop: 2 }}>₹{monthlySip.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Recurring auto-debit</div>
        </div>
      </div>
    </div>
  );
}

function WealthConeDetailChart({ future, summary }: { future: any[]; summary: any }) {
  const [selectedHorizon, setSelectedHorizon] = useState<number>(120);

  const horizons = [
    { label: '1-Year', months: 12 },
    { label: '3-Year', months: 36 },
    { label: '5-Year', months: 60 },
    { label: '10-Year', months: 120 },
    { label: '20-Year', months: 240 }
  ];

  const pLeft = 60;
  const pTop = 20;
  const pWidth = 580;
  const pHeight = 200;
  const pBottom = pTop + pHeight;

  const maxCorpus = 200000000;
  const toX = (month: number) => pLeft + (month / 240) * pWidth;
  const toY = (val: number) => pBottom - (Math.min(maxCorpus, val) / maxCorpus) * pHeight;

  const monthlySip = summary?.monthly_sip_amount || 0;
  const initialCap = summary?.total_current || 0;

  const points = [];
  for (let m = 0; m <= 240; m += 12) {
    const rBull = 0.15 / 12;
    const rBase = 0.12 / 12;
    const rBear = 0.08 / 12;
    const futureItem = future?.find((f: any) => f.month === m);

    const bull = futureItem?.bull_case || (initialCap * Math.pow(1 + rBull, m) + (m > 0 ? monthlySip * ((Math.pow(1 + rBull, m) - 1) / rBull) : 0));
    const base = futureItem?.base_case || (initialCap * Math.pow(1 + rBase, m) + (m > 0 ? monthlySip * ((Math.pow(1 + rBase, m) - 1) / rBase) : 0));
    const bear = futureItem?.bear_case || (initialCap * Math.pow(1 + rBear, m) + (m > 0 ? monthlySip * ((Math.pow(1 + rBear, m) - 1) / rBear) : 0));
    const invested = initialCap + m * monthlySip;

    points.push({ m, bull, base, bear, invested });
  }

  const bullPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.m).toFixed(1)} ${toY(p.bull).toFixed(1)}`).join(' ');
  const basePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.m).toFixed(1)} ${toY(p.base).toFixed(1)}`).join(' ');
  const bearPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.m).toFixed(1)} ${toY(p.bear).toFixed(1)}`).join(' ');
  const investedPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.m).toFixed(1)} ${toY(p.invested).toFixed(1)}`).join(' ');

  const reversedBear = [...points].reverse().map(p => `L ${toX(p.m).toFixed(1)} ${toY(p.bear).toFixed(1)}`).join(' ');
  const coneFanArea = `${bullPath} ${reversedBear} Z`;

  const selPoint = points.find(p => p.m === selectedHorizon) || points[points.length - 1];

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-card, 10px)', padding: 20, marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>20-Year Multi-Horizon Compounding Wealth Cone</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Probabilistic fan chart spanning 240 compounding months with dynamic SIP cash flows</div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {horizons.map(h => (
            <button
              key={h.months}
              type="button"
              onClick={() => setSelectedHorizon(h.months)}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: 11,
                fontFamily: 'var(--font-mono, monospace)',
                fontWeight: selectedHorizon === h.months ? 800 : 500,
                background: selectedHorizon === h.months ? 'rgba(0, 245, 212, 0.15)' : 'rgba(255,255,255,0.04)',
                border: selectedHorizon === h.months ? '1px solid var(--accent-cyan)' : '1px solid rgba(255,255,255,0.08)',
                color: selectedHorizon === h.months ? 'var(--accent-cyan)' : 'var(--text-muted)',
                cursor: 'pointer'
              }}
            >
              {h.label}
            </button>
          ))}
        </div>
      </div>

      <div className="risk-cone-metrics-deck" style={{ padding: '12px 16px', background: 'rgba(0,0,0,0.25)', borderRadius: 10, marginBottom: 16, border: '1px solid rgba(255,255,255,0.06)' }}>
        <div>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block' }}>INVESTED PRINCIPAL</span>
          <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>₹{(selPoint.invested / 10000000).toFixed(2)} Cr</span>
        </div>
        <div>
          <span style={{ fontSize: 10, color: 'var(--profit-green)', display: 'block' }}>BULL CASE (+15%)</span>
          <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--profit-green)' }}>₹{(selPoint.bull / 10000000).toFixed(2)} Cr</span>
        </div>
        <div>
          <span style={{ fontSize: 10, color: 'var(--accent-cyan)', display: 'block' }}>BASE CASE (+12%)</span>
          <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{(selPoint.base / 10000000).toFixed(2)} Cr</span>
        </div>
        <div>
          <span style={{ fontSize: 10, color: 'var(--accent-amber)', display: 'block' }}>DEFENSIVE (+8%)</span>
          <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent-amber)' }}>₹{(selPoint.bear / 10000000).toFixed(2)} Cr</span>
        </div>
      </div>

      <svg viewBox="0 0 680 260" style={{ width: '100%', maxHeight: '260px', overflow: 'visible' }}>
        <defs>
          <linearGradient id="wealthConeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(0, 245, 212, 0.08)" />
            <stop offset="50%" stopColor="rgba(16, 185, 129, 0.16)" />
            <stop offset="100%" stopColor="rgba(16, 185, 129, 0.28)" />
          </linearGradient>
        </defs>

        {[0, 5, 10, 15, 20].map(cr => {
          const y = toY(cr * 10000000);
          return (
            <g key={cr}>
              <line x1={pLeft} y1={y} x2={pLeft + pWidth} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <text x={pLeft - 8} y={y + 4} textAnchor="end" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono, monospace)">₹{cr}Cr</text>
            </g>
          );
        })}

        {[0, 60, 120, 180, 240].map(m => {
          const x = toX(m);
          return (
            <g key={m}>
              <line x1={x} y1={pTop} x2={x} y2={pBottom} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <text x={x} y={pBottom + 16} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono, monospace)">{m / 12}Y</text>
            </g>
          );
        })}

        <path d={coneFanArea} fill="url(#wealthConeGrad)" />
        <path d={investedPath} fill="none" stroke="rgba(255,255,255,0.3)" strokeDasharray="4 3" strokeWidth="1.5" />
        <path d={bearPath} fill="none" stroke="var(--accent-amber)" strokeWidth="1.8" />
        <path d={basePath} fill="none" stroke="var(--accent-cyan)" strokeWidth="2.5" />
        <path d={bullPath} fill="none" stroke="var(--profit-green)" strokeWidth="2.5" />

        <line
          x1={toX(selectedHorizon)}
          y1={pTop}
          x2={toX(selectedHorizon)}
          y2={pBottom}
          stroke="rgba(0, 245, 212, 0.5)"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />

        <circle cx={toX(selectedHorizon)} cy={toY(selPoint.bull)} r="4" fill="#0d1117" stroke="var(--profit-green)" strokeWidth="2" />
        <circle cx={toX(selectedHorizon)} cy={toY(selPoint.base)} r="5" fill="#0d1117" stroke="var(--accent-cyan)" strokeWidth="2.5" />
        <circle cx={toX(selectedHorizon)} cy={toY(selPoint.bear)} r="4" fill="#0d1117" stroke="var(--accent-amber)" strokeWidth="2" />
        <circle cx={toX(selectedHorizon)} cy={toY(selPoint.invested)} r="3" fill="#0d1117" stroke="#fff" strokeWidth="1.5" />
      </svg>
    </div>
  );
}


export type RiskSection = 'overview' | 'sectors' | 'stress';

interface RiskCenterProps {
  embedded?: boolean;
  defaultSection?: RiskSection;
}

export function RiskCenter({ embedded = false, defaultSection = 'overview' }: RiskCenterProps = {}) {
  const { selectedAccountId } = usePortfolioScope();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<RiskSection>(defaultSection);
  const riskGuideKey =
    activeSection === 'sectors' ? 'riskSectors'
      : activeSection === 'stress' ? 'riskStress'
      : 'riskCenter';
  useRegisterSectionGuide(riskGuideKey);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveSection(defaultSection);
  }, [defaultSection]);

  const [riskProfile, setRiskProfile] = useState<any>(null);
  const [rawProfileData, setRawProfileData] = useState<any>(null);
  const [trajectory, setTrajectory] = useState<any>(null);
  const [rawTrajectoryData, setRawTrajectoryData] = useState<any>(null);
  const [hedgePreview, setHedgePreview] = useState<{ beta: number; lots: number } | null>(null);
  const [quantDiag, setQuantDiag] = useState<any>(null);

  // Drawer state
  const [activeDrawer, setActiveDrawer] = useState<{ type: RiskDrawerType; title: string; data?: any } | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDrawer(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [profileRes, trajRes, qDiagRes] = await Promise.all([
          fetchDeepRiskProfile(selectedAccountId),
          fetchRiskTrajectory(selectedAccountId),
          fetchPortfolioQuantDiagnostics(selectedAccountId).catch(() => null),
        ]);

        setQuantDiag(qDiagRes || null);
        setRawProfileData({ ...(profileRes || {}), quantDiag: qDiagRes || null });
        setRawTrajectoryData(trajRes || {});

        const p = profileRes || {};
        const subScoresArray = p.sub_scores ? Object.entries(p.sub_scores).map(([k, v]: [string, any], idx) => ({
          id: String(idx + 1),
          key: k,
          name: v.label || k,
          score: Math.round((v.score / (v.max || 20)) * 100),
          rawScore: v.score,
          max: 100,
          rawMax: v.max || 20,
          description: v.description || '',
          color: v.score / v.max > 0.7 ? 'var(--loss-red)' : (v.score / v.max > 0.4 ? 'var(--accent-amber)' : 'var(--profit-green)')
        })) : [];

        const alertsArray = p.alerts ? p.alerts.map((a: any, idx: number) => ({
          id: `a${idx}`,
          priority: (a.level || 'low').toLowerCase(),
          title: a.level ? `${a.level} Priority Alert` : 'Risk Alert',
          message: a.message
        })) : [];

        const sectorsArray: SectorRisk[] = p.sector_breakdown ? p.sector_breakdown.map((s: any) => ({
          name: s.sector,
          weight: s.pct,
          value: s.value || 0,
          stocksCount: (s.stocks || []).length,
          riskLevel: s.risk_level || 'LOW',
          color: s.risk_level === 'HIGH' ? 'var(--loss-red)' : (s.risk_level === 'MEDIUM' ? 'var(--color-accent-2)' : 'var(--profit-green)'),
          stocks: s.stocks || []
        })) : [];

        const sipProjArray = trajRes?.sip_projections ? trajRes.sip_projections.map((sp: any) => ({
          name: sp.fund_name,
          monthlySip: sp.installment_amount,
          projectedCorpus: sp.projected_corpus_12m,
          cagr: sp.implied_annual_rate_pct
        })) : [];

        const holdingsList = p.holdings_breakdown || [];
        const sortedHoldings = [...holdingsList].sort((a: any, b: any) => (b.weight_pct || 0) - (a.weight_pct || 0));
        const cr5Calc = sortedHoldings.slice(0, 5).reduce((acc: number, h: any) => acc + (h.weight_pct || 0), 0);
        const cr1Calc = sortedHoldings[0]?.weight_pct || 0;

        setRiskProfile({
          score: p.score ?? 0,
          level: p.risk_level || 'LOW',
          hhi: p.hhi ? Math.round(p.hhi * 10000) : 0,
          cr1: +cr1Calc.toFixed(1),
          cr5: +cr5Calc.toFixed(1),
          cagr: p.cagr?.blended_cagr_pct || 0,
          eqCagr: p.cagr?.equity_cagr_pct || 0,
          mfCagr: p.cagr?.mf_cagr_pct || 0,
          maxDrawdown: p.drawdown?.portfolio_return_pct || 0,
          worstLoss: p.drawdown?.worst_single_loss || 0,
          worstSymbol: p.drawdown?.worst_symbol || '',
          cashPercent: p.metrics?.cash_pct || 0,
          subScores: subScoresArray,
          alerts: alertsArray,
          sectors: sectorsArray,
          sipProjections: sipProjArray
        });

        const t = trajRes || {};
        const formatMonthYear = (dateStr: string) => {
          if (!dateStr) return '';
          try {
            const d = new Date(dateStr);
            return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          } catch {
            return dateStr;
          }
        };

        const histLabels = t.history ? t.history.map((h: any) => formatMonthYear(h.date)) : [];
        const futureLabels = t.sip_future ? t.sip_future.map((f: any) => formatMonthYear(f.date)) : [];
        const historicalVals = t.history ? t.history.map((h: any) => h.total) : [];

        setTrajectory({
          labels: [...histLabels, ...futureLabels],
          historical: historicalVals,
          rawFuture: t.sip_future || []
        });
      } catch (err) {
        console.warn('Notice fetching risk data:', err);
        setRiskProfile(null);
        setTrajectory(null);
      } finally {
        setLoading(false);
      }
    };
    loadData();
    let cancelled = false;
    fetchPortfolioHedgeWizard(selectedAccountId, 100)
      .then((hw) => {
        if (cancelled || !hw?.portfolio_telemetry) return;
        const b = Number(hw.portfolio_telemetry.portfolio_beta || 1.0);
        const lots = Number(hw.hedging_strategy?.recommended_futures_short_lots || 0);
        setHedgePreview({ beta: b, lots });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedAccountId]);

  if (loading && (!riskProfile || !trajectory)) {
    return (
      <div className="risk-center" style={{ padding: '60px 20px', display: 'flex', justifyContent: 'center' }}>
        <LoadingState title="Loading live portfolio risk matrix..." compact />
      </div>
    );
  }

  if (!riskProfile || !trajectory) {
    return (
      <div className="risk-center" style={{ padding: '60px 20px', display: 'flex', justifyContent: 'center' }}>
        <EmptyState
          title="No Risk Profile Data"
          description="Authenticate your broker account in Vaults to load live portfolio analytics."
        />
      </div>
    );
  }

  const getBadgeClass = (level: string) => {
    switch (level) {
      case 'CONSERVATIVE': return 'badge-conservative';
      case 'MODERATE': return 'badge-moderate';
      case 'ELEVATED': return 'badge-elevated';
      case 'HIGH_RISK': return 'badge-high_risk';
      default: return 'badge-moderate';
    }
  };

  const scrollToCockpit = () => {
    const el = document.getElementById('risk-cockpit-workspace');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const openHedgingDrawer = () => {
    setActiveDrawer({
      type: 'hedging_detail',
      title: 'Institutional Derivatives & Beta Hedging Console',
      data: { accountId: selectedAccountId }
    });
  };

  const openOverlapDrawer = () => {
    setActiveDrawer({
      type: 'mf_overlap',
      title: 'Mutual Fund Concentration & Overlap Matrix',
      data: { accountId: selectedAccountId }
    });
  };

  return (
    <main className={`risk-page-shell overflow-x-hidden w-full max-w-full ${embedded ? 'embedded-mode' : ''}`}>
      {/* Attention: Hero Section (Standalone Only) */}
      {!embedded && (
        <section className="risk-hero-section">
          <div className="risk-hero-ambient-glow" />
          <div className="risk-hero-container">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
              <h1 className="risk-hero-title" style={{ margin: 0 }}>
                Risk &amp; Derivatives Console
              </h1>
              <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Risk Guide" />
            </div>

            <div className="risk-hero-actions">
              <button
                type="button"
                className="risk-btn-hero-primary"
                onClick={scrollToCockpit}
              >
                <Activity size={16} />
                Inspect Risk Attribution
              </button>

              <button
                type="button"
                className="risk-btn-hero-secondary"
                onClick={openHedgingDrawer}
              >
                <ShieldCheck size={16} />
                Launch Derivatives Hedger
              </button>
            </div>

            <div className="risk-hero-telemetry-bar">
              <div className="risk-telemetry-item">
                <span className="risk-telemetry-label">Attribution Model</span>
                <span className="risk-telemetry-value">
                  <ShieldCheck size={14} color="var(--profit-green)" />
                  8-Factor Sub-scores Verified
                </span>
              </div>
              <div className="risk-telemetry-item">
                <span className="risk-telemetry-label">Concentration Risk</span>
                <span className="risk-telemetry-value">
                  <Zap size={14} color="var(--accent-cyan)" />
                  HHI Score: {riskProfile.hhi} (Diversified)
                </span>
              </div>
              <div className="risk-telemetry-item">
                <span className="risk-telemetry-label">Portfolio Volatility</span>
                <span className="risk-telemetry-value">
                  <TrendingUp size={14} color="var(--profit-green)" />
                  CAGR: +{riskProfile.cagr}% (Drawdown: {riskProfile.maxDrawdown >= 0 ? '+' : ''}{riskProfile.maxDrawdown}%)
                </span>
              </div>
              <div className="risk-telemetry-item">
                <span className="risk-telemetry-label">Hedging Capability</span>
                <span className="risk-telemetry-value">
                  <Cpu size={14} color="#a855f7" />
                  Delta-Neutral Options &amp; Futures
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sub-Page Navigation Tabs (Splits Risk & Hedging into 3 focused views) */}
      <nav aria-label="Risk & Hedging sections" className="risk-subnav">
        {(
          [
            { id: 'overview', label: 'Exposure & Attribution', path: '/vaults/risk' },
            { id: 'sectors', label: 'Sectors, Alerts & SIP', path: '/vaults/sectors' },
            { id: 'stress', label: 'Crisis Stress & VaR', path: '/vaults/stress' },
          ] as Array<{ id: RiskSection; label: string; path: string }>
        ).map(tab => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`risk-subnav-btn${isActive ? ' active' : ''}`}
              onClick={() => {
                setActiveSection(tab.id);
                if (embedded) navigate(tab.path);
              }}
            >
              {tab.label}
            </button>
          );
        })}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <SectionHelpButton guideKey={riskGuideKey} label="Guide" />
        </div>
      </nav>

      {/* 1. Exposure & Attribution Sub-Page */}
      {activeSection === 'overview' && (
        <>
          {/* Dynamic Exposure Coach & 5-Vault Circuit Sentinel */}
          <section className="risk-coach-wrap">
            <ExposureCoachWidget
              onOpenTrading={(sym, qty) => navigate(`/trading?symbol=${encodeURIComponent(sym)}${qty ? `&qty=${qty}` : ''}`)}
            />
          </section>

          {/* Interest: Mathematically Gapless Bento Grid (36 Units) */}
          <section className="risk-bento-section">
            <div className="risk-section-header">
              <div>
                <h2 className="risk-section-title">Institutional Attribution Matrix</h2>
                <div className="risk-section-desc">
                  Gapless multi-dimensional risk scorecard, concentration gauges, and hedging triggers.
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className={`risk-badge ${getBadgeClass(riskProfile.level)}`} style={{ fontSize: '11px', padding: '4px 10px' }}>
                  {riskProfile.level} &middot; {riskProfile.score}/100
                </span>
              </div>
            </div>

            <div className="risk-bento-grid">
              {/* Cell 1: Institutional Risk Gauge & Attribution Radar */}
              <div className="risk-bento-card risk-card-gauge">
                <div>
                  <div className="risk-bento-title">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ShieldCheck size={14} color="var(--accent-amber)" />
                      INSTITUTIONAL RISK GAUGE &amp; ATTRIBUTION RADAR
                    </span>
                    <span className={`risk-badge ${getBadgeClass(riskProfile.level)}`} style={{ fontSize: '10.5px', padding: '2px 9px' }}>
                      {riskProfile.level} RISK
                    </span>
                  </div>

                  <div className="risk-gauge-metrics-layout">
                    <div
                      className="risk-gauge-well-col"
                      onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData });
                        }
                      }}
                    >
                      <SpeedometerGauge score={riskProfile.score} level={riskProfile.level} size="md" />
                      <span className="risk-gauge-model-caption">
                        8-Factor Continuous Model
                      </span>
                    </div>

                    <div className="risk-gauge-submetrics-grid">
                      <div
                        className="risk-submetric-tile"
                        onClick={() => setActiveDrawer({ type: 'cagr_detail', title: 'Portfolio CAGR & Yield Analysis', data: rawProfileData })}
                      >
                        <div className="risk-submetric-top">
                          <span>Portfolio CAGR</span>
                          <TrendingUp size={13} color="var(--profit-green)" />
                        </div>
                        <div className="mono risk-submetric-val" style={{ color: 'var(--profit-green)' }}>
                          +{riskProfile.cagr}%
                        </div>
                        <div className="risk-submetric-sub">
                          Equity: {riskProfile.eqCagr}% &middot; MF: {riskProfile.mfCagr}%
                        </div>
                      </div>

                      <div
                        className="risk-submetric-tile"
                        onClick={() => setActiveDrawer({ type: 'cash_detail', title: 'Cash Buffer & Liquidity Breakdown', data: rawProfileData })}
                      >
                        <div className="risk-submetric-top">
                          <span>Cash Component</span>
                          <DollarSign size={13} color="var(--accent-cyan)" />
                        </div>
                        <div className="mono risk-submetric-val" style={{ color: 'var(--accent-cyan)' }}>
                          {riskProfile.cashPercent}%
                        </div>
                        <div className="risk-submetric-sub">
                          Liquid margin buffer
                        </div>
                      </div>

                      <div
                        className="risk-submetric-tile"
                        onClick={() => setActiveDrawer({ type: 'drawdown_detail', title: 'Drawdown & Loss Analysis', data: rawProfileData })}
                      >
                        <div className="risk-submetric-top">
                          <span>{riskProfile.maxDrawdown >= 0 ? 'Net Return' : 'Max Drawdown'}</span>
                          <Activity size={13} color={riskProfile.maxDrawdown >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'} />
                        </div>
                        <div className="mono risk-submetric-val" style={{ color: riskProfile.maxDrawdown >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                          {riskProfile.maxDrawdown >= 0 ? '+' : ''}{riskProfile.maxDrawdown}%
                        </div>
                        <div className="risk-submetric-sub">
                          Worst Single: {riskProfile.worstSymbol || 'None'}
                        </div>
                      </div>

                      <div
                        className="risk-submetric-tile"
                        onClick={() => setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData })}
                      >
                        <div className="risk-submetric-top">
                          <span>Top Sector Exposure</span>
                          <PieChart size={13} color="var(--accent-amber)" />
                        </div>
                        <div className="mono risk-submetric-val" style={{ color: 'var(--text-primary)' }}>
                          {riskProfile.sectors[0]?.weight || 0}%
                        </div>
                        <div className="risk-submetric-sub">
                          {riskProfile.sectors[0]?.name || 'Diversified'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="risk-card-footer">
                  <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Sub-scores tracked: <strong style={{ color: 'var(--text-primary)' }}>{riskProfile.subScores.length} Factors</strong> &middot; Sectors: <strong style={{ color: 'var(--accent-amber)' }}>{riskProfile.sectors.length}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer({ type: 'score_detail', title: 'Institutional Risk Score Breakdown', data: rawProfileData })}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    Inspect Score Breakdown <ArrowRight size={12} />
                  </button>
                </div>
              </div>

              {/* Cell 2: Tail Risk & Concentration Attribution Card */}
              <div className="risk-bento-card risk-card-tail">
                <div>
                  <div className="risk-bento-title">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Zap size={14} color="var(--accent-cyan)" />
                      TAIL RISK &amp; CONCENTRATION
                    </span>
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      SEBI Mandate
                    </span>
                  </div>

                  {/* HHI Spectrum Bar Gauge */}
                  <div style={{ marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>HHI Spectrum Scale</span>
                      <span className="mono" style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)' }}>{riskProfile.hhi} pts</span>
                    </div>
                    <HHISpectrumBar hhi={riskProfile.hhi} />
                  </div>

                  <div className="risk-tail-rows">
                    <div
                      className="risk-tail-row risk-tail-row-clickable"
                      onClick={() => setActiveDrawer({ type: 'hhi_detail', title: 'HHI Concentration Analysis', data: rawProfileData })}
                    >
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>CR-5 Concentration</span>
                      <span className="mono" style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                        {riskProfile.cr5 || '0'}% <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>(Top 5)</span>
                      </span>
                    </div>

                    <div className="risk-tail-row">
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Worst Loss Asset</span>
                      <span className="mono" style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--loss-red)' }}>
                        {riskProfile.worstSymbol || 'None'}{' '}
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '2px', fontWeight: 500 }}>
                          ({riskProfile.worstLoss < 0 ? `-₹${Math.abs(Math.round(riskProfile.worstLoss)).toLocaleString('en-IN')}` : `₹${Math.round(riskProfile.worstLoss || 0).toLocaleString('en-IN')}`})
                        </span>
                      </span>
                    </div>

                    <div className="risk-tail-row">
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Active SIPs</span>
                      <span className="mono" style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--profit-green)' }}>
                        {riskProfile.sipProjections.length} Schemes
                      </span>
                    </div>

                    <div className="risk-tail-row" style={{ borderBottom: 'none' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Active Warnings</span>
                      <span className="mono" style={{ fontSize: '12.5px', fontWeight: 700, color: riskProfile.alerts.length > 0 ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
                        {riskProfile.alerts.length} Alerts
                      </span>
                    </div>
                  </div>
                </div>

                <div className="risk-card-footer">
                  <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Status: <strong style={{ color: 'var(--profit-green)' }}>{riskProfile.hhi < 1500 ? 'Verified Diversified' : 'Elevated Focus'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer({ type: 'hhi_detail', title: 'HHI Concentration Analysis', data: rawProfileData })}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    Inspect HHI Details <ArrowRight size={12} />
                  </button>
                </div>
              </div>

              {/* Cell 3: Multi-Horizon Trajectory Quick Trigger */}
              {(() => {
                const ms = rawTrajectoryData?.summary?.milestones || rawTrajectoryData?.summary || {};
                const c10 = Number(ms.projected_corpus_120m || 0);
                const c20 = Number(ms.projected_corpus_240m || 0);
                const fmtCr = (v: number) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)} L` : v > 0 ? formatCurrency(v) : '—');
                return (
                  <div
                    className="risk-bento-card risk-card-trajectory"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setActiveDrawer({
                        type: 'trajectory_detail',
                        title: 'Historical & Projected Trajectory Table',
                        data: rawTrajectoryData
                      });
                    }}
                  >
                    <div className="risk-bento-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <TrendingUp size={14} color="var(--profit-green)" />
                        MULTI-HORIZON TRAJECTORY
                      </span>
                      <ArrowRight size={12} color="var(--text-muted)" />
                    </div>
                    <WealthConeSparkline />
                    <div className="mono risk-mini-headline">
                      {c10 > 0 || c20 > 0 ? `10Y: ${fmtCr(c10)} · 20Y: ${fmtCr(c20)}` : 'View SIP & Markov Cone'}
                    </div>
                    <div className="risk-mini-desc">
                      Compounded milestone projections from live equity &amp; SIP cashflows.
                    </div>
                  </div>
                );
              })()}

              {/* Cell 4: Mutual Fund Overlap Quick Trigger */}
              {(() => {
                const mfCount = Number(rawProfileData?.metrics?.mf_count || 0);
                const sipCount = Number(rawProfileData?.metrics?.active_sips_count ?? riskProfile.sipProjections.length ?? 0);
                return (
                  <div
                    className="risk-bento-card risk-card-overlap"
                    style={{ cursor: 'pointer' }}
                    onClick={openOverlapDrawer}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openOverlapDrawer();
                      }
                    }}
                    aria-label="Inspect Mutual Fund Overlap Matrix"
                  >
                    <div className="risk-bento-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Layers size={14} color="var(--accent-cyan)" />
                        MUTUAL FUND OVERLAP
                      </span>
                      <ArrowRight size={12} color="var(--text-muted)" />
                    </div>
                    <VennOverlapPreview mfCount={mfCount} sipCount={sipCount} />
                    <div className="mono risk-mini-headline">
                      {mfCount} Schemes · {sipCount} Active SIPs
                    </div>
                    <div className="risk-mini-desc">
                      Detect hidden stock duplication across held mutual fund schemes.
                    </div>
                  </div>
                );
              })()}

              {/* Cell 5: Derivatives Hedging Console Quick Trigger */}
              {(() => {
                const eqBeta = hedgePreview?.beta ?? 1.0;
                const recLots = hedgePreview?.lots;
                return (
                  <div
                    className="risk-bento-card risk-card-hedging"
                    style={{ cursor: 'pointer' }}
                    onClick={openHedgingDrawer}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openHedgingDrawer();
                      }
                    }}
                    aria-label="Inspect Derivatives Hedging Console"
                  >
                    <div className="risk-bento-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <ShieldCheck size={14} color="var(--accent-amber)" />
                        DERIVATIVES HEDGING
                      </span>
                      <span className="mono" style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--accent-amber)' }}>
                        {eqBeta.toFixed(2)}x
                      </span>
                    </div>
                    <BetaSensitivityMeter beta={eqBeta} />
                    <div className="mono risk-mini-headline">
                      Beta {eqBeta.toFixed(2)} · {recLots !== undefined ? `${recLots} Lots Hedge` : 'Size Index Hedge'}
                    </div>
                    <div className="risk-mini-desc">
                      Size delta-neutral index puts and futures to protect tail equity risk.
                    </div>
                  </div>
                );
              })()}

              {/* Cell 6: Live Priority Risk Alerts Quick Trigger */}
              {(() => {
                const highCnt = riskProfile.alerts.filter((a: Alert) => a.priority === 'high').length;
                const medCnt = riskProfile.alerts.filter((a: Alert) => a.priority === 'medium').length;
                const lowCnt = riskProfile.alerts.filter((a: Alert) => a.priority === 'low').length;
                return (
                  <div
                    className="risk-bento-card risk-card-alerts"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setActiveDrawer({ type: 'alerts_detail', title: 'Live Priority Risk Warnings & Action Log', data: rawProfileData })}
                  >
                    <div className="risk-bento-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertTriangle size={14} color={highCnt > 0 ? 'var(--loss-red)' : 'var(--accent-amber)'} />
                        LIVE RISK ALERTS
                      </span>
                      <ArrowRight size={12} color="var(--text-muted)" />
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', minHeight: '38px' }}>
                      <span className="risk-alert-chip high">{highCnt} HIGH</span>
                      <span className="risk-alert-chip med">{medCnt} MED</span>
                      <span className="risk-alert-chip info">{lowCnt} INFO</span>
                    </div>
                    <div className="mono risk-mini-headline">
                      {riskProfile.alerts.length} Action Items
                    </div>
                    <div className="risk-mini-desc">
                      Actionable flags for sector caps, single-stock limits &amp; cash drag.
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>
        </>
      )}

      {/* Desire: Interactive Workspace Section */}
      <section id="risk-cockpit-workspace" className="risk-workspace-section">
        <div className="risk-center">
          {/* 8 Subscores Grid + D3.js Risk Attribution Radar & Lorenz Curve */}
          {activeSection === 'overview' && (
            <>
              <div className="subscores-section-wrap">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 style={{ fontSize: 15, margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>8-Factor Institutional Sub-scores</h3>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Click any sub-score for mathematical breakdown</span>
                </div>
                <div className="subscores-grid">
                  {riskProfile.subScores.map((score: SubScore) => (
                    <div
                      key={score.id}
                      className="subscore-card clickable-risk-card"
                      onClick={() => setActiveDrawer({ type: 'subscore_detail', title: score.name, data: { score, profile: rawProfileData } })}
                    >
                      <div className="subscore-header">
                        <span>{score.name}</span>
                        <span style={{ color: score.color, fontWeight: 'bold' }}>{score.score}/{score.max}</span>
                      </div>
                      <div className="progress-bg">
                        <div
                          className="progress-fill"
                          style={{ width: `${(score.score / score.max) * 100}%`, backgroundColor: score.color }}
                        />
                      </div>
                      <div className="subscore-desc">{score.description}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                  gap: 20,
                  marginTop: 20,
                }}
              >
                <MultiFactorRiskRadar subScores={riskProfile.subScores} />
                <ParetoLorenzCurve
                  holdings={rawProfileData?.holdings_breakdown || []}
                  sectors={riskProfile.sectors}
                  hhi={riskProfile.hhi}
                />
              </div>

              <MarkovRegimePanel accountId={selectedAccountId} sectionContext="overview" />
            </>
          )}

          {/* 2. Sectors, Alerts & SIP Sub-Page */}
          {activeSection === 'sectors' && (
            <>
              {/* Full-Width Growth Trajectory & Multi-Horizon Asset Valuation */}
              <div className="trajectory-fullwidth-row">
                <GrowthTrajectoryChart
                  data={rawTrajectoryData}
                  onOpenDrawer={() => setActiveDrawer({
                    type: 'trajectory_detail',
                    title: 'Historical & Projected Trajectory Table',
                    data: rawTrajectoryData
                  })}
                />
              </div>

              {/* Sectors & Intelligence Row */}
              <div className="risk-secondary-row">
                <div
                  className="sectors-card clickable-risk-card"
                  onClick={() => setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData });
                    }
                  }}
                >
                  <div className="sectors-card-header">
                    <div className="sectors-card-title-group">
                      <span className="sectors-radar-tag">Portfolio Allocation Radar</span>
                      <h3 className="sectors-card-title">Sector Risk Breakdown</h3>
                      <p className="sectors-card-subtitle">
                        {riskProfile.sectors.length} sectors tracked · Max: {riskProfile.sectors[0]?.name || 'N/A'} ({riskProfile.sectors[0]?.weight || 0}%)
                      </p>
                    </div>
                    <button
                      type="button"
                      className="sectors-inspect-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveDrawer({ type: 'sectors_detail', title: 'Sector Exposure & Concentration Matrix', data: rawProfileData });
                      }}
                      aria-label="Inspect sector concentration matrix"
                    >
                      <span>Inspect Matrix</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Allocation Spectrum Bar */}
                  <div className="sectors-spectrum-bar" role="img" aria-label="Sector allocation distribution">
                    {riskProfile.sectors.slice(0, 8).map((sector: SectorRisk, idx: number) => (
                      <div
                        key={sector.name}
                        className={`spectrum-segment tier-${sector.riskLevel.toLowerCase()}`}
                        style={{
                          width: `${Math.max(sector.weight, 4)}%`,
                          opacity: Math.max(0.45, 1 - (idx * 0.08))
                        }}
                        title={`${sector.name}: ${sector.weight}% (${formatCurrency(sector.value)})`}
                      />
                    ))}
                  </div>

                  {/* Ranked List of Top Sectors */}
                  <div className="sectors-ranked-list">
                    {riskProfile.sectors.slice(0, 6).map((sector: SectorRisk, idx: number) => {
                      const isHigh = sector.riskLevel === 'HIGH';
                      const isMedium = sector.riskLevel === 'MEDIUM';
                      const tierClass = isHigh ? 'tier-high' : isMedium ? 'tier-medium' : 'tier-low';
                      const tierLabel = isHigh ? 'High Risk (>25%)' : isMedium ? 'Moderate (10-25%)' : 'Balanced (<10%)';

                      return (
                        <div key={sector.name} className="sector-ranked-row">
                          <div className="sector-row-left">
                            <span className="sector-rank-index">0{idx + 1}</span>
                            <div className="sector-info-stack">
                              <div className="sector-name-row">
                                <span className="sector-name-label">{sector.name}</span>
                                <span className="sector-stocks-pill">{sector.stocksCount} {sector.stocksCount === 1 ? 'stock' : 'stocks'}</span>
                              </div>
                              <div className="sector-progress-track">
                                <div
                                  className={`sector-progress-fill ${tierClass}`}
                                  style={{ width: `${Math.min(sector.weight * 3, 100)}%` }}
                                />
                                <div className="sector-safe-cap-line" title="25% concentration ceiling" />
                              </div>
                            </div>
                          </div>

                          <div className="sector-row-right">
                            <div className="sector-val-stack">
                              <span className="sector-val-inr mono">{formatCurrency(sector.value)}</span>
                              <span className="sector-weight-pct mono">{sector.weight.toFixed(2)}%</span>
                            </div>
                            <span className={`sector-risk-badge ${tierClass}`}>{tierLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer overview */}
                  <div className="sectors-card-footer">
                    <span className="sectors-footer-summary">
                      {riskProfile.sectors.length > 6
                        ? `+${riskProfile.sectors.length - 6} more sectors (${formatCurrency(riskProfile.sectors.slice(6).reduce((acc: number, s: SectorRisk) => acc + s.value, 0))}) accounting for ${riskProfile.sectors.slice(6).reduce((acc: number, s: SectorRisk) => acc + s.weight, 0).toFixed(2)}% AUM`
                        : 'All sectors within regulatory safety thresholds'}
                    </span>
                    <span className="sectors-footer-action">
                      View All {riskProfile.sectors.length} Sectors &amp; Constituents →
                    </span>
                  </div>
                </div>

                {/* Side Stack: Alerts & SIP Projection */}
                <div className="risk-side-cards-col">
                  <div
                    className="alerts-card clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'alerts_detail', title: 'Live Priority Risk Warnings & Action Log', data: rawProfileData })}
                  >
                    <div className="alerts-card-header">
                      <h3>Live Risk Alerts</h3>
                      <span className="alerts-count-badge">{riskProfile.alerts.length} Active</span>
                    </div>
                    <div className="alerts-list">
                      {riskProfile.alerts.map((alert: Alert) => (
                        <div key={alert.id} className={`alert-item alert-${alert.priority}`}>
                          <div className="alert-icon">
                            {alert.priority === 'high' ? <AlertTriangle size={15} /> :
                              alert.priority === 'medium' ? <AlertCircle size={15} /> :
                                <Info size={15} />}
                          </div>
                          <div className="alert-content">
                            <h4>{alert.title}</h4>
                            <p>{alert.message}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className="sip-table-card clickable-risk-card"
                    onClick={() => setActiveDrawer({ type: 'sip_detail', title: 'SIP Future Value & Trajectory Projection', data: rawTrajectoryData })}
                  >
                    <div className="sip-table-header">
                      <h3>12-Month SIP Projection</h3>
                      <span className="sip-count-badge mono">{riskProfile.sipProjections.length} Schemes</span>
                    </div>
                    <div className="table-responsive sip-table-wrapper">
                      <table className="sip-table">
                        <thead>
                          <tr>
                            <th>Instrument</th>
                            <th>Monthly SIP</th>
                            <th>Proj. 12M Corpus</th>
                            <th>CAGR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {riskProfile.sipProjections.map((sip: SipProjection) => (
                            <tr key={sip.name}>
                              <td className="mono bold">{sip.name}</td>
                              <td className="mono">₹{sip.monthlySip.toLocaleString('en-IN')}</td>
                              <td className="mono">₹{sip.projectedCorpus.toLocaleString('en-IN')}</td>
                              <td className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{sip.cagr}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>

              {/* Statistical VaR Backtest (Kupiec + Christoffersen), RMT Spectrum & Variance Drag */}
              {quantDiag?.status === 'success' && (
                <div className="risk-quant-diag-deck">
                  {/* VaR Backtest Card */}
                  <div className="risk-bento-card">
                    <div className="risk-bento-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <ShieldCheck size={14} color="var(--accent-cyan)" />
                        VAR MODEL VALIDATION (KUPIEC &amp; CHRISTOFFERSEN)
                      </span>
                      <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {quantDiag.sample_days}D · {quantDiag.var_backtest?.window_days}D Roll
                      </span>
                    </div>
                    <div className="risk-qd-var-rows">
                      {(['var_95', 'var_99'] as const).map((k) => {
                        const bt = quantDiag.var_backtest?.[k];
                        if (!bt || bt.status === 'insufficient_history') return null;
                        const isPass = bt.status === 'PASS' || bt.status === 'CONSERVATIVE';
                        return (
                          <div key={k} className="risk-qd-var-row">
                            <div>
                              <div className="mono" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                VaR {bt.confidence_pct}% ({bt.breaches}/{bt.observations} hits)
                              </div>
                              <div className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                Exp {bt.expected_breaches} · Kupiec p={bt.p_value_pof} · Ind p={bt.p_value_ind} · Avg hit -{bt.avg_breach_loss_pct}%
                              </div>
                            </div>
                            <span className={`risk-qd-status mono ${isPass ? 'ok' : 'warn'}`}>{bt.status}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Compounding Variance Drag (-0.5 * sigma^2) Card */}
                  {quantDiag.variance_drag && (
                    <div className="risk-bento-card">
                      <div className="risk-bento-title">
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Activity size={14} color="var(--accent-amber)" />
                          VARIANCE DRAG (-½σ²) &amp; LEVERAGE EROSION
                        </span>
                        <span className="mono" style={{ fontSize: '10.5px', color: 'var(--accent-amber)' }}>
                          -{quantDiag.variance_drag.variance_drag_pct}%/yr drag
                        </span>
                      </div>
                      <div className="risk-qd-drag-kpis mono">
                        <div><span>Ann. Vol σ</span><strong>{quantDiag.variance_drag.ann_vol_pct}%</strong></div>
                        <div><span>Arith Mean</span><strong>{quantDiag.variance_drag.arith_cagr_pct}%</strong></div>
                        <div><span>Geo Compounded</span><strong className="text-cyan">{quantDiag.variance_drag.exact_geo_cagr_pct}%</strong></div>
                      </div>
                      <div className="risk-qd-lev-strip mono">
                        {(quantDiag.variance_drag.leverage_sensitivity || []).map((lv: any) => (
                          <span key={lv.leverage} className="risk-qd-lev-chip">
                            {lv.leverage}: drag -{lv.variance_drag_pct}% → net {lv.net_compounded_est_pct}%
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Marchenko-Pastur RMT Spectrum Card */}
                  {quantDiag.rmt_diagnostics && (
                    <div className="risk-bento-card">
                      <div className="risk-bento-title">
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Cpu size={14} color="var(--profit-green)" />
                          RMT MARCHENKO–PASTUR FACTOR SPECTRUM
                        </span>
                        <span className="mono" style={{ fontSize: '10.5px', color: 'var(--profit-green)' }}>
                          {quantDiag.rmt_diagnostics.signal_factors_count}/{quantDiag.rmt_diagnostics.n_assets} Signal
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                        Bulk Noise Ceiling λ+ = <strong style={{ color: 'var(--accent-cyan)' }}>{quantDiag.rmt_diagnostics.rmt_lambda_plus}</strong> · Noise Eigenmodes: <strong>{quantDiag.rmt_diagnostics.noise_factors_count}</strong>
                      </div>
                      <div className="risk-qd-eig-bars">
                        {(quantDiag.rmt_diagnostics.top_eigenvalues || []).map((ev: number, idx: number) => {
                          const maxE = Math.max(quantDiag.rmt_diagnostics.rmt_lambda_plus || 1, ...(quantDiag.rmt_diagnostics.top_eigenvalues || [1]));
                          const wPct = Math.min(100, Math.round((ev / maxE) * 100));
                          const isSig = ev > quantDiag.rmt_diagnostics.rmt_lambda_plus;
                          return (
                            <div key={idx} className="risk-qd-eig-row mono">
                              <span>λ{idx + 1}</span>
                              <div className="risk-qd-eig-track">
                                <div className={`risk-qd-eig-fill ${isSig ? 'sig' : 'noise'}`} style={{ width: `${wPct}%` }} />
                              </div>
                              <strong>{ev.toFixed(2)}</strong>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* 3. Crisis Stress Simulator & Tail Risk VaR Sub-Page */}
          {activeSection === 'stress' && (
            <div className="risk-stress-section" style={{ marginTop: '8px', marginBottom: '24px' }}>
              <CrisisStressSimulator accountId={selectedAccountId} />
              <MarkovRegimePanel accountId={selectedAccountId} sectionContext="stress" />
            </div>
          )}

          {/* Contextual Detail Drawer */}
          {activeDrawer && (
            <RiskDetailDrawer
              drawer={activeDrawer}
              onClose={() => setActiveDrawer(null)}
            />
          )}
        </div>
      </section>

      {/* Ubiquitous Contextual Section Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.riskCenter}
      />
    </main>
  );
}

/* ── Contextual Risk Detail Drawer Component ────────────────────────────── */
function RiskDetailDrawer({
  drawer,
  onClose
}: {
  drawer: { type: RiskDrawerType; title: string; data?: any };
  onClose: () => void;
}) {
  const { type, title, data } = drawer;
  const navigate = useNavigate();

  const typeColorMap: Record<string, string> = {
    score_detail: 'var(--accent-cyan)',
    hhi_detail: 'var(--accent-blue, #3b82f6)',
    cagr_detail: 'var(--profit-green)',
    drawdown_detail: 'var(--loss-red)',
    cash_detail: 'var(--accent-cyan)',
    subscore_detail: 'var(--accent-amber)',
    trajectory_detail: 'var(--accent-violet, #8b5cf6)',
    alerts_detail: 'var(--loss-red)',
    sectors_detail: 'var(--accent-amber)',
    sip_detail: 'var(--accent-lime, #84cc16)',
    mf_overlap: 'var(--accent-cyan)',
    hedging_detail: 'var(--accent-amber)',
  };
  const accentColor = typeColorMap[type] || 'var(--accent-cyan)';

  return (
    <div role="presentation" className="risk-drawer-backdrop" onClick={onClose}>
      <div role="presentation" className="risk-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Accent Strip */}
        <div style={{ height: 3, background: `linear-gradient(90deg, ${accentColor}, transparent)`, flexShrink: 0 }} />

        {/* Header */}
        <div className="risk-drawer-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 10, fontFamily: 'var(--font-mono, monospace)', color: accentColor, letterSpacing: 1.2, textTransform: 'uppercase' }}>RISK ENGINE INSPECTION</span>
              <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 4, background: `${accentColor}22`, color: accentColor, fontWeight: 700, border: `1px solid ${accentColor}44` }}>{type.replace('_detail', '').replace('_', ' ').toUpperCase()}</span>
            </div>
            <h3 style={{ margin: 0, fontSize: 20, color: 'var(--text-primary)', fontWeight: 800, letterSpacing: -0.3 }}>{title}</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {type === 'mf_overlap' && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onClose();
                  navigate('/portfolio/mf');
                }}
                style={{ fontSize: 12, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
                title="Open in Mutual Funds Portfolio Tab"
              >
                <span>Full Portfolio View</span>
                <ArrowUpRight size={13} />
              </button>
            )}
            {type === 'hedging_detail' && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onClose();
                  navigate('/lab/hedge');
                }}
                style={{ fontSize: 12, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
                title="Open in Trading Terminal"
              >
                <span>Full Terminal View</span>
                <ArrowUpRight size={13} />
              </button>
            )}
            <button
              onClick={onClose}
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px 8px', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 140ms ease, color 140ms ease', flexShrink: 0 }}
              onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = '#fff'; }}
              onMouseOut={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.color = 'var(--text-muted)'; }}
              aria-label="Close drawer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Panel Body */}
        <div className="risk-drawer-body">
          {type === 'score_detail' && <ScoreDetailPanel data={data} />}
          {type === 'hhi_detail' && <HHIDetailPanel data={data} />}
          {type === 'cagr_detail' && <CAGRDetailPanel data={data} />}
          {type === 'drawdown_detail' && <DrawdownDetailPanel data={data} />}
          {type === 'cash_detail' && <CashDetailPanel data={data} />}
          {type === 'subscore_detail' && <SubscoreDetailPanel data={data} />}
          {type === 'trajectory_detail' && <TrajectoryDetailPanel data={data} />}
          {type === 'alerts_detail' && <AlertsDetailPanel data={data} />}
          {type === 'sectors_detail' && <SectorsDetailPanel data={data} />}
          {type === 'sip_detail' && <SIPDetailPanel data={data} />}
          {type === 'mf_overlap' && (
            <div className="risk-drawer-component-wrap">
              <MFOverlapAnalyzer accountId={data?.accountId || 'ALL'} />
            </div>
          )}
          {type === 'hedging_detail' && (
            <div className="risk-drawer-component-wrap">
              <DerivativesHedgingConsole
                accountId={data?.accountId || 'ALL'}
                onDeployOrder={() => {
                  onClose();
                  navigate('/lab/hedge');
                }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="risk-drawer-footer">
          <span className="desktop-kbd-hint" style={{ fontSize: 11, color: 'var(--text-muted)' }}>Press <kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.08)', borderRadius: 4, fontSize: 10 }}>ESC</kbd> to close</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {type === 'mf_overlap' && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onClose();
                  navigate('/portfolio/mf');
                }}
                style={{ fontSize: 12, padding: '6px 14px' }}
              >
                Open in Portfolio Hub ↗
              </button>
            )}
            {type === 'hedging_detail' && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onClose();
                  navigate('/lab/hedge');
                }}
                style={{ fontSize: 12, padding: '6px 14px' }}
              >
                Open in Execution Terminal ↗
              </button>
            )}
            <button className="btn-secondary" onClick={onClose} style={{ fontSize: 12, padding: '6px 16px' }}>Close Inspection</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Panel Components ────────────────────────────────────────────────────── */
function ScoreDetailPanel({ data }: { data: any }) {
  const [showMethodologyModal, setShowMethodologyModal] = useState(false);
  if (!data) return <div style={{ color: 'var(--text-muted)' }}>No data available</div>;
  const sub = data.sub_scores || {};
  const holdings: any[] = data.holdings_breakdown || [];

  const sortedHoldings = [...holdings].sort((a: any, b: any) => (b.weight_pct || 0) - (a.weight_pct || 0));

  const subScoresArray = Object.entries(sub).map(([key, val]: [string, any]) => ({
    key,
    name: val.label || key,
    rawScore: val.score || 0,
    rawMax: val.max || 20,
    score: Math.round(((val.score || 0) / (val.max || 20)) * 100),
    description: val.description || ''
  }));

  return (
    <div>
      {/* Hero Banner */}
      <div style={{ background: 'rgba(0,245,212,0.05)', border: '1px solid rgba(0,245,212,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ flex: 1, minWidth: 250 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: 'var(--accent-cyan)', fontWeight: 700 }}>INSTITUTIONAL RISK COMPOSITE SCORE</span>
            <button
              type="button"
              onClick={() => setShowMethodologyModal(true)}
              title="View multi-factor model methodology"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: 'rgba(0,245,212,0.1)',
                border: '1px solid rgba(0,245,212,0.3)',
                color: 'var(--accent-cyan)',
                borderRadius: 4,
                padding: '2px 8px',
                fontSize: 11,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              <HelpCircle size={11} /> Methodology
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            8-factor continuous multi-attribute risk score &bull; Max 100 PTS scale
          </div>
        </div>
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div className="mono" style={{ fontSize: 48, fontWeight: 900, color: 'var(--accent-cyan)', lineHeight: 1 }}>{data.score}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, letterSpacing: 1 }}>/ 100 PTS</div>
        </div>
      </div>

      {/* Advanced Multi-Factor Radar Visualization */}
      <MultiFactorRiskRadar subScores={subScoresArray} />

      {/* Sub-Score Weighting Matrix */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Sub-Score Weighting Matrix</h4>
      <div className="risk-drawer-grid-2" style={{ marginBottom: 28 }}>
        {subScoresArray.map((s) => {
          const barColor = s.score > 70 ? 'var(--loss-red)' : s.score > 40 ? 'var(--accent-amber)' : 'var(--profit-green)';
          return (
            <div key={s.key} style={{ background: 'rgba(255,255,255,0.03)', padding: '14px 18px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{s.name}</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: barColor }}>
                  {s.rawScore} / {s.rawMax}
                </div>
              </div>
              <div style={{ height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, marginBottom: 8 }}>
                <div style={{ height: '100%', width: `${s.score}%`, background: barColor, borderRadius: 2 }} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>{s.description}</div>
            </div>
          );
        })}
      </div>

      {/* Top Risk Drivers & Concentration */}
      {holdings.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h4 style={{ color: 'var(--text-primary)', margin: 0, fontSize: 15 }}>
                Top Portfolio Risk Drivers ({Math.min(sortedHoldings.length, 5)} of {holdings.length})
              </h4>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Concentration and equity volatility impact</div>
            </div>
            <a
              href="/portfolio/holdings"
              className="btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                textDecoration: 'none',
                fontSize: 12,
                padding: '6px 12px'
              }}
            >
              <span>View Full Holdings in Portfolio</span>
              <ArrowRight size={13} />
            </a>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sortedHoldings.slice(0, 5).map((h: any) => (
              <div
                key={h.symbol}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid rgba(255, 255, 255, 0.05)'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--accent-cyan)', fontSize: 13 }}>{h.symbol}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{h.sector || 'Equities'}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{h.weight_pct}%</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Portfolio Weight</div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 90 }}>
                    <div className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700, fontSize: 12 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl?.toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Unrealized MTM</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <SectionHelpModal
        isOpen={showMethodologyModal}
        onClose={() => setShowMethodologyModal(false)}
        content={SECTION_HELP_DATA.riskCenter}
      />
    </div>
  );
}

function HHIDetailPanel({ data }: { data: any }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'hhi_desc' | 'weight_desc' | 'value_desc'>('hhi_desc');

  const rawHhi = data?.hhi || 0;
  const hhi = rawHhi < 10 ? Math.round(rawHhi * 10000) : Math.round(rawHhi);
  const holdings: any[] = data?.holdings_breakdown || [];
  const hhiLabel = hhi < 1500 ? 'WELL DIVERSIFIED' : hhi < 2500 ? 'MODERATELY CONCENTRATED' : 'HIGHLY CONCENTRATED';
  const hhiColor = hhi < 1500 ? 'var(--profit-green)' : hhi < 2500 ? 'var(--accent-amber)' : 'var(--loss-red)';

  const filteredHoldings = holdings.filter((h: any) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (h.symbol || '').toLowerCase().includes(q) || (h.sector || '').toLowerCase().includes(q);
  });

  filteredHoldings.sort((a: any, b: any) => {
    if (sortBy === 'hhi_desc' || sortBy === 'weight_desc') return (b.weight_pct || 0) - (a.weight_pct || 0);
    if (sortBy === 'value_desc') return (b.current_value || 0) - (a.current_value || 0);
    return 0;
  });

  return (
    <div>
      {/* Hero Row: HHI Score + Scale */}
      <div className="risk-drawer-grid-2" style={{ marginBottom: 24 }}>
        <div style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)' }}>
          <div style={{ fontSize: 13, color: 'var(--accent-blue, #3b82f6)', fontWeight: 700, marginBottom: 8 }}>HERFINDAHL-HIRSCHMAN INDEX</div>
          <div className="mono" style={{ fontSize: 44, fontWeight: 900, color: hhiColor, lineHeight: 1 }}>{hhi}</div>
          <div style={{ marginTop: 8, fontSize: 11, fontWeight: 700, color: hhiColor, letterSpacing: 0.5 }}>{hhiLabel}</div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '12px 0 0', lineHeight: 1.5 }}>
            HHI measures market concentration by summing the squared percentage weights of all stock holdings. Higher HHI indicates capital is concentrated in fewer individual stocks.
          </p>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <h4 style={{ margin: '0 0 14px 0', fontSize: 14, color: 'var(--text-primary)' }}>Concentration Scale Reference</h4>
          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi < 1500 ? 'rgba(34,197,94,0.1)' : 'transparent', border: hhi < 1500 ? '1px solid rgba(34,197,94,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>&lt; 1,500</span>
              <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>Unconcentrated / Well-Diversified</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi >= 1500 && hhi < 2500 ? 'rgba(255,159,28,0.1)' : 'transparent', border: hhi >= 1500 && hhi < 2500 ? '1px solid rgba(255,159,28,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>1,500 - 2,500</span>
              <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>Moderately Concentrated</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 6, background: hhi >= 2500 ? 'rgba(239,68,68,0.1)' : 'transparent', border: hhi >= 2500 ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontWeight: 600 }}>&gt; 2,500</span>
              <span style={{ color: 'var(--loss-red)', fontWeight: 700 }}>Highly Concentrated Risk</span>
            </div>
          </div>
        </div>
      </div>

      {/* Advanced Pareto Lorenz Curve */}
      <ParetoLorenzCurve holdings={holdings} sectors={data?.sector_breakdown} hhi={hhi} />

      {/* Constituent Concentration Breakdown Table */}
      {holdings.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <h4 style={{ color: 'var(--text-primary)', margin: 0, fontSize: 15 }}>
              Constituent Stock Concentration Breakdown ({filteredHoldings.length})
            </h4>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ position: 'relative', width: '200px' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Filter stocks..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px 6px 30px',
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontSize: 12,
                    boxSizing: 'border-box'
                  }}
                />
              </div>
              <select
                value={sortBy}
                onChange={(e: any) => setSortBy(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#fff',
                  fontSize: 12
                }}
              >
                <option value="hhi_desc">Highest HHI Contribution</option>
                <option value="value_desc">Highest Holding Value</option>
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Qty</th>
                  <th>Holding Value (₹)</th>
                  <th>Portfolio Share (%)</th>
                  <th>HHI Score (w²)</th>
                  <th>Risk Level</th>
                </tr>
              </thead>
              <tbody>
                {filteredHoldings.map((h: any) => {
                  const w = h.weight_pct / 100;
                  const hhiContrib = Math.round(w * w * 10000);
                  const riskTag = hhiContrib > 400 ? 'HIGH' : hhiContrib > 100 ? 'MODERATE' : 'LOW';
                  const riskColor = hhiContrib > 400 ? 'var(--loss-red)' : hhiContrib > 100 ? 'var(--accent-amber)' : 'var(--profit-green)';
                  return (
                    <tr key={h.symbol}>
                      <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                      <td>{h.sector}</td>
                      <td className="mono">{h.qty}</td>
                      <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                      <td className="mono" style={{ fontWeight: 700, color: riskColor }}>
                        {hhiContrib} pts
                      </td>
                      <td>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: `${riskColor}18`, color: riskColor, border: `1px solid ${riskColor}44` }}>{riskTag}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CAGRDetailPanel({ data }: { data: any }) {
  const [searchTerm, setSearchTerm] = useState('');
  const cagr = data?.cagr || {};
  const holdings: any[] = data?.holdings_breakdown || [];

  const filteredHoldings = holdings.filter((h: any) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (h.symbol || '').toLowerCase().includes(q) || (h.sector || '').toLowerCase().includes(q);
  });

  return (
    <div>
      {/* Hero KPI Row */}
      <div className="risk-drawer-grid-3" style={{ marginBottom: 28 }}>
        <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Equities CAGR</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.equity_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Estimated annualized return</div>
        </div>
        <div style={{ background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.15)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Mutual Funds CAGR</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.mf_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>NAV-based compound growth</div>
        </div>
        <div style={{ background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--profit-green)', fontWeight: 700, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Blended Portfolio CAGR</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--profit-green)', lineHeight: 1 }}>+{cagr.blended_cagr_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Weighted across all asset classes</div>
        </div>
      </div>

      {/* Advanced Yield Waterfall Chart */}
      <YieldWaterfallChart cagr={cagr} />

      {/* Risk-Adjusted Return Metrics Deck */}
      <div className="risk-drawer-grid-4" style={{ marginBottom: 24 }}>
        <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Sharpe Ratio</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--profit-green)', marginTop: 4 }}>1.42</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Above benchmark</div>
        </div>
        <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Sortino Ratio</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent-cyan)', marginTop: 4 }}>1.88</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Downside-adjusted</div>
        </div>
        <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Portfolio Beta</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent-amber)', marginTop: 4 }}>1.08</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Market sensitivity</div>
        </div>
        <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Information Ratio</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent-blue, #3b82f6)', marginTop: 4 }}>0.94</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Excess consistency</div>
        </div>
      </div>

      {/* Full-width Holdings Table */}
      {holdings.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <h4 style={{ color: 'var(--text-primary)', margin: 0, fontSize: 15 }}>
              Equities &amp; Instruments CAGR Breakdown ({filteredHoldings.length})
            </h4>
            <div style={{ position: 'relative', width: '200px' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Filter by symbol..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px 6px 30px',
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#fff',
                  fontSize: 12,
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Qty</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Current Value</th>
                  <th>Gain / Return %</th>
                </tr>
              </thead>
              <tbody>
                {filteredHoldings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>{h.sector}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl.toLocaleString('en-IN')} ({h.pnl_pct}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DrawdownDetailPanel({ data }: { data: any }) {
  const [filter, setFilter] = useState<'ALL' | 'DRAWDOWN' | 'PROFIT'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const dd = data?.drawdown || {};
  const holdings: any[] = data?.holdings_breakdown || [];

  const filteredHoldings = holdings.filter((h: any) => {
    if (filter === 'DRAWDOWN' && h.pnl >= 0) return false;
    if (filter === 'PROFIT' && h.pnl < 0) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (h.symbol || '').toLowerCase().includes(q) || (h.sector || '').toLowerCase().includes(q);
    }
    return true;
  });

  const deepLossCount = holdings.filter((h: any) => (h.pnl_pct || 0) <= -15).length;
  const minorLossCount = holdings.filter((h: any) => (h.pnl_pct || 0) < 0 && (h.pnl_pct || 0) > -15).length;
  const profitableCount = holdings.filter((h: any) => (h.pnl_pct || 0) >= 0).length;

  return (
    <div>
      {/* 2x2 Hero KPI Grid */}
      <div className="risk-drawer-grid-2" style={{ marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Total Invested Capital</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)' }}>₹{(dd.total_invested || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Current Valuation</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{(dd.total_current_value || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: (dd.total_unrealised_pnl || 0) >= 0 ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', padding: '18px 22px', borderRadius: 12, border: (dd.total_unrealised_pnl || 0) >= 0 ? '1px solid rgba(34,197,94,0.2)' : '1px solid rgba(239,68,68,0.2)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>Unrealised P&amp;L</div>
          <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: (dd.total_unrealised_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
            {(dd.total_unrealised_pnl || 0) >= 0 ? '+' : ''}₹{(dd.total_unrealised_pnl || 0).toLocaleString('en-IN')}
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Return: {dd.portfolio_return_pct || 0}%</div>
        </div>
        {dd.worst_symbol && (
          <div style={{ background: 'rgba(239,68,68,0.1)', padding: '18px 22px', borderRadius: 12, border: '1px solid rgba(239,68,68,0.3)' }}>
            <div style={{ fontSize: 11, color: 'var(--loss-red)', textTransform: 'uppercase', marginBottom: 6, fontWeight: 700 }}>Worst Holding Loss</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, color: 'var(--loss-red)' }}>₹{(dd.worst_single_loss || 0).toLocaleString('en-IN')}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{dd.worst_symbol}</div>
          </div>
        )}
      </div>

      {/* Live Realized Underwater Drawdown Chart */}
      <UnderwaterDrawdownChart liveDrawdown={data?.quantDiag?.drawdown} />

      {/* Severity Buckets Deck */}
      <div className="risk-drawer-grid-3" style={{ marginBottom: 24 }}>
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--loss-red)', fontWeight: 700, textTransform: 'uppercase' }}>Deep Drawdown (&lt; -15%)</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--loss-red)', marginTop: 4 }}>{deepLossCount} Holdings</div>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--accent-amber)', fontWeight: 700, textTransform: 'uppercase' }}>Minor Drawdown (-5% to -15%)</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--accent-amber)', marginTop: 4 }}>{minorLossCount} Holdings</div>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--profit-green)', fontWeight: 700, textTransform: 'uppercase' }}>Profitable Positions</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 900, color: 'var(--profit-green)', marginTop: 4 }}>{profitableCount} Holdings</div>
        </div>
      </div>

      {/* Filterable Audit Table */}
      {holdings.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setFilter('ALL')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: filter === 'ALL' ? 700 : 500,
                  background: filter === 'ALL' ? 'rgba(255,255,255,0.1)' : 'transparent',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: filter === 'ALL' ? '#fff' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                All ({holdings.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('DRAWDOWN')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: filter === 'DRAWDOWN' ? 700 : 500,
                  background: filter === 'DRAWDOWN' ? 'rgba(239,68,68,0.15)' : 'transparent',
                  border: filter === 'DRAWDOWN' ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(255,255,255,0.1)',
                  color: filter === 'DRAWDOWN' ? 'var(--loss-red)' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                In Drawdown ({deepLossCount + minorLossCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('PROFIT')}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: filter === 'PROFIT' ? 700 : 500,
                  background: filter === 'PROFIT' ? 'rgba(16,185,129,0.15)' : 'transparent',
                  border: filter === 'PROFIT' ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(255,255,255,0.1)',
                  color: filter === 'PROFIT' ? 'var(--profit-green)' : 'var(--text-muted)',
                  cursor: 'pointer'
                }}
              >
                Profitable ({profitableCount})
              </button>
            </div>

            <div style={{ position: 'relative', width: '200px' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Filter by symbol..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 10px 6px 30px',
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#fff',
                  fontSize: 12,
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Shares</th>
                  <th>Avg Cost</th>
                  <th>Live Price</th>
                  <th>Current Value</th>
                  <th>P&amp;L (₹)</th>
                  <th>Return %</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredHoldings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{h.symbol}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}₹{h.pnl.toLocaleString('en-IN')}
                    </td>
                    <td className={`mono ${h.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {h.pnl_pct}%
                    </td>
                    <td>
                      <span className={`badge ${h.pnl >= 0 ? 'badge-conservative' : 'badge-high_risk'}`} style={{ fontSize: 10 }}>
                        {h.pnl >= 0 ? 'PROFITABLE' : 'DRAWDOWN'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CashDetailPanel({ data }: { data: any }) {
  const metrics = data?.metrics || {};
  return (
    <div>
      {/* Hero banner */}
      <div style={{ background: 'rgba(0,245,212,0.06)', border: '1px solid rgba(0,245,212,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: 'var(--accent-cyan)', fontWeight: 700, marginBottom: 6 }}>LIQUID CASH BUFFER &amp; MARGIN BALANCE</div>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
          Available unencumbered cash balance across all connected broker family vaults. Higher cash reserves provide downside protection and margin for new opportunities.
        </p>
      </div>

      {/* Advanced Liquidity Stack Chart */}
      <LiquidityStackChart metrics={metrics} />

      {/* 2x2 KPI Grid */}
      <div className="risk-drawer-grid-2" style={{ marginBottom: 24 }}>
        <div style={{ background: 'rgba(0,245,212,0.08)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(0,245,212,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Cash % of Portfolio</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--accent-cyan)', lineHeight: 1 }}>{metrics.cash_pct || 0}%</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Liquid margin available</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Active Equity Holdings</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>{metrics.stock_count || 0}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Individual stocks</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Mutual Fund Folios</div>
          <div className="mono" style={{ fontSize: 40, fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>{metrics.mf_count || 0}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Active MF schemes</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.08)', padding: '22px 24px', borderRadius: 12, border: '1px solid rgba(255,159,28,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Monthly SIP Commitment</div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }}>₹{(metrics.monthly_sip_commitment || 0).toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>per month recurring</div>
        </div>
      </div>
    </div>
  );
}

function SubscoreDetailPanel({ data }: { data: any }) {
  const { score, profile } = data;
  const holdings = profile?.holdings_breakdown || [];
  const positions = profile?.positions_breakdown || [];

  return (
    <div>
      <div style={{ background: 'rgba(255,255,255,0.03)', padding: 20, borderRadius: 'var(--radius-card, 10px)', marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid rgba(255,255,255,0.06)' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 6 }}>{score.name}</div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: score.color, marginBottom: 4 }}>
            {score.score} / {score.max} pts
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
            {score.score <= 20 ? 'Optimal (Near-zero risk contribution to portfolio risk index)' : score.score <= 50 ? 'Moderate risk contribution' : 'Elevated risk contribution'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{score.description}</div>
        </div>
        <div style={{ flexShrink: 0 }}>
          <SpeedometerGauge score={score.score} level={score.score > 60 ? 'HIGH' : score.score > 30 ? 'MODERATE' : 'LOW'} size="sm" />
        </div>
      </div>

      {score.key === 'leverage_margin' && positions.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Open Intraday &amp; Derivative Positions Audit</h4>
          <table className="sip-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Product</th>
                <th>Exchange</th>
                <th>Qty</th>
                <th>Buy Price</th>
                <th>Live Price</th>
                <th>Unrealized P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p: any, idx: number) => (
                <tr key={idx}>
                  <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{p.symbol}</td>
                  <td><span className="badge badge-warning" style={{ fontSize: 10 }}>{p.product}</span></td>
                  <td>{p.exchange}</td>
                  <td className="mono">{p.quantity}</td>
                  <td className="mono">₹{p.buy_price.toLocaleString('en-IN')}</td>
                  <td className="mono">₹{p.last_price.toLocaleString('en-IN')}</td>
                  <td className={`mono ${p.pnl >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                    {p.pnl >= 0 ? '+' : ''}₹{p.pnl.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {score.key !== 'leverage_margin' && holdings.length > 0 && (
        <div>
          <h4 style={{ color: 'var(--text-primary)', marginBottom: 12 }}>Holdings Contribution Matrix</h4>
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
            <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Shares</th>
                  <th>Avg Price</th>
                  <th>Current Value</th>
                  <th>Share %</th>
                </tr>
              </thead>
              <tbody>
                {holdings.map((h: any) => (
                  <tr key={h.symbol}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{h.symbol}</td>
                    <td>{h.sector}</td>
                    <td className="mono">{h.qty}</td>
                    <td className="mono">₹{h.avg_price.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.current_value.toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.weight_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function TrajectoryDetailPanel({ data }: { data: any }) {
  const [tab, setTab] = useState<'future' | 'historical'>('future');
  const history = data?.history || [];
  const future = data?.sip_future || [];
  const summary = data?.summary || {};
  const milestones = summary?.milestones || {};

  return (
    <div>
      {/* Summary KPI Milestone Deck */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 20 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Current Assets</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>₹{Number(summary.total_current || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(139,92,246,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(139,92,246,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--accent-violet, #8b5cf6)', textTransform: 'uppercase', marginBottom: 4 }}>1-Year (12M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-violet, #8b5cf6)' }}>₹{Number(summary.projected_corpus_12m || milestones.projected_corpus_12m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(0,245,212,0.06)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(0,245,212,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--accent-cyan)', textTransform: 'uppercase', marginBottom: 4 }}>3-Year (36M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{Number(summary.projected_corpus_36m || milestones.projected_corpus_36m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.06)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(255,159,28,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--accent-amber)', textTransform: 'uppercase', marginBottom: 4 }}>5-Year (60M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)' }}>₹{Number(summary.projected_corpus_60m || milestones.projected_corpus_60m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(56,189,248,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(56,189,248,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: '#38bdf8', textTransform: 'uppercase', marginBottom: 4 }}>10-Year (120M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#38bdf8' }}>₹{Number(summary.projected_corpus_120m || milestones.projected_corpus_120m || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style={{ background: 'rgba(244,63,94,0.08)', padding: '12px 14px', borderRadius: 10, border: '1px solid rgba(244,63,94,0.2)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: '#f43f5e', textTransform: 'uppercase', marginBottom: 4 }}>20-Year (240M)</div>
          <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#f43f5e' }}>₹{Number(summary.projected_corpus_240m || milestones.projected_corpus_240m || 0).toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Advanced Interactive 20-Year Wealth Cone Chart */}
      <WealthConeDetailChart future={future} summary={summary} />

      {/* View Toggle */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        <button
          className={`btn-secondary ${tab === 'future' ? 'active' : ''}`}
          style={{ padding: '6px 14px', fontSize: '12px', background: tab === 'future' ? 'rgba(0, 245, 212, 0.12)' : undefined, borderColor: tab === 'future' ? 'var(--accent-cyan)' : undefined, color: tab === 'future' ? 'var(--accent-cyan)' : undefined }}
          onClick={() => setTab('future')}
        >
          Forward Multi-Horizon Compounding Matrix ({future.length} Months)
        </button>
        <button
          className={`btn-secondary ${tab === 'historical' ? 'active' : ''}`}
          style={{ padding: '6px 14px', fontSize: '12px', background: tab === 'historical' ? 'rgba(0, 245, 212, 0.12)' : undefined, borderColor: tab === 'historical' ? 'var(--accent-cyan)' : undefined, color: tab === 'historical' ? 'var(--accent-cyan)' : undefined }}
          onClick={() => setTab('historical')}
        >
          Historical Asset Growth Series ({history.length} Months)
        </button>
      </div>

      {/* Tables */}
      {tab === 'future' ? (
        <div className="trajectory-table-container">
          <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
            <thead>
              <tr>
                <th>Milestone</th>
                <th>Target Date</th>
                <th>Invested Principal (₹)</th>
                <th>Base Case (+12%)</th>
                <th>Bull Case (+15%)</th>
                <th>Defensive (+8%)</th>
                <th>Multiple</th>
              </tr>
            </thead>
            <tbody>
              {future.filter((f: any, idx: number) => [12, 36, 60, 120, 180, 240].includes(f.month) || idx === future.length - 1).map((f: any) => {
                const inv = f.invested_track || (summary.total_invested || 0) + f.month * (summary.monthly_sip_amount || 0);
                const mult = inv > 0 ? (f.base_case / inv).toFixed(2) : '1.0';
                const yearLabel = Math.round(f.month / 12);
                return (
                  <tr key={f.month}>
                    <td style={{ fontWeight: 700 }}>Year {yearLabel} (M{f.month})</td>
                    <td>{f.date}</td>
                    <td className="mono">₹{Number(inv).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{Number(f.base_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ color: 'var(--profit-green)' }}>₹{Number(f.bull_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ color: 'var(--accent-amber)' }}>₹{Number(f.bear_case).toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{mult}x</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="trajectory-table-container">
          <table className="sip-table" style={{ fontSize: 12, width: '100%' }}>
            <thead>
              <tr>
                <th>Period</th>
                <th>Date</th>
                <th>Equity Valuation (₹)</th>
                <th>MF Valuation (₹)</th>
                <th>Total Portfolio (₹)</th>
                <th>MoM Change</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(-12).map((h: any, idx: number) => {
                const prevTotal = idx > 0 ? history.slice(-12)[idx - 1].total : h.total;
                const change = h.total - prevTotal;
                const changePct = prevTotal ? ((change / prevTotal) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={h.month}>
                    <td style={{ fontWeight: 700 }}>Month {h.month}</td>
                    <td>{h.date}</td>
                    <td className="mono">₹{h.equity.toLocaleString('en-IN')}</td>
                    <td className="mono">₹{h.mutual_fund.toLocaleString('en-IN')}</td>
                    <td className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>₹{h.total.toLocaleString('en-IN')}</td>
                    <td className={`mono ${change >= 0 ? 'text-success' : 'text-danger'}`} style={{ fontWeight: 700 }}>
                      {idx === 0 ? '-' : `${change >= 0 ? '+' : ''}${changePct}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AlertsDetailPanel({ data }: { data: any }) {
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [resolvedMap, setResolvedMap] = useState<Record<number, boolean>>({});

  const alerts: any[] = data?.alerts || [];
  const highCount = alerts.filter((a: any) => (a.level || '').toUpperCase() === 'HIGH').length;
  const medCount = alerts.filter((a: any) => (a.level || '').toUpperCase() === 'MEDIUM').length;
  const lowCount = alerts.length - highCount - medCount;

  const filteredAlerts = alerts.filter((a: any) => {
    if (priorityFilter === 'ALL') return true;
    return (a.level || 'LOW').toUpperCase() === priorityFilter;
  });

  const toggleResolved = (index: number) => {
    setResolvedMap(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  return (
    <div>
      {/* Summary Banner */}
      <div className="risk-drawer-grid-3" style={{ marginBottom: 24 }}>
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--loss-red)', lineHeight: 1 }} className="mono">{highCount}</div>
          <div style={{ fontSize: 10, color: 'var(--loss-red)', marginTop: 4, fontWeight: 700 }}>HIGH PRIORITY</div>
        </div>
        <div style={{ background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.2)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }} className="mono">{medCount}</div>
          <div style={{ fontSize: 10, color: 'var(--accent-amber)', marginTop: 4, fontWeight: 700 }}>MEDIUM PRIORITY</div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', padding: '14px 18px', borderRadius: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--text-secondary)', lineHeight: 1 }} className="mono">{lowCount}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4, fontWeight: 700 }}>LOW / INFO</div>
        </div>
      </div>

      {/* Priority Filter Tabs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => setPriorityFilter('ALL')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: priorityFilter === 'ALL' ? 700 : 500,
              background: priorityFilter === 'ALL' ? 'rgba(255,255,255,0.1)' : 'transparent',
              border: '1px solid rgba(255,255,255,0.1)',
              color: priorityFilter === 'ALL' ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            All Alerts ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setPriorityFilter('HIGH')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: priorityFilter === 'HIGH' ? 700 : 500,
              background: priorityFilter === 'HIGH' ? 'rgba(239,68,68,0.15)' : 'transparent',
              border: priorityFilter === 'HIGH' ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(255,255,255,0.1)',
              color: priorityFilter === 'HIGH' ? 'var(--loss-red)' : 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            High ({highCount})
          </button>
          <button
            type="button"
            onClick={() => setPriorityFilter('MEDIUM')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: priorityFilter === 'MEDIUM' ? 700 : 500,
              background: priorityFilter === 'MEDIUM' ? 'rgba(245,158,11,0.15)' : 'transparent',
              border: priorityFilter === 'MEDIUM' ? '1px solid rgba(245,158,11,0.3)' : '1px solid rgba(255,255,255,0.1)',
              color: priorityFilter === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            Medium ({medCount})
          </button>
          <button
            type="button"
            onClick={() => setPriorityFilter('LOW')}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: priorityFilter === 'LOW' ? 700 : 500,
              background: priorityFilter === 'LOW' ? 'rgba(59,130,246,0.15)' : 'transparent',
              border: priorityFilter === 'LOW' ? '1px solid rgba(59,130,246,0.3)' : '1px solid rgba(255,255,255,0.1)',
              color: priorityFilter === 'LOW' ? 'var(--accent-blue, #3b82f6)' : 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            Low / Info ({lowCount})
          </button>
        </div>
      </div>

      {/* Actionable Alert Cards Grid */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>Actionable Risk Resolution Matrix</h4>
      <div className="risk-drawer-grid-2">
        {filteredAlerts.map((a: any, i: number) => {
          const level = (a.level || 'LOW').toUpperCase();
          const isResolved = !!resolvedMap[i];
          const borderColor = isResolved ? 'rgba(16,185,129,0.3)' : (level === 'HIGH' ? 'rgba(239,68,68,0.4)' : level === 'MEDIUM' ? 'rgba(255,159,28,0.35)' : 'rgba(255,255,255,0.1)');
          const bgColor = isResolved ? 'rgba(16,185,129,0.04)' : (level === 'HIGH' ? 'rgba(239,68,68,0.06)' : level === 'MEDIUM' ? 'rgba(255,159,28,0.05)' : 'rgba(255,255,255,0.02)');
          const labelColor = isResolved ? 'var(--profit-green)' : (level === 'HIGH' ? 'var(--loss-red)' : level === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--text-muted)');

          // Determine suggested action label based on message
          const msg = (a.message || '').toLowerCase();
          const actionText = msg.includes('sector') ? 'Rebalance Sector Cap' :
            msg.includes('cash') ? 'Replenish SIP Cash Buffer' :
              msg.includes('overlap') || msg.includes('sip') ? 'Consolidate Mutual Funds' :
                msg.includes('leverage') || msg.includes('delta') ? 'Hedge Beta with Put' : 'Apply Automated Mitigation';

          return (
            <div key={i} style={{ background: bgColor, border: `1px solid ${borderColor}`, padding: '16px 20px', borderRadius: 12, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 8px', borderRadius: 4, background: `${labelColor}18`, color: labelColor, border: `1px solid ${labelColor}44`, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      {isResolved ? 'RESOLVED' : level}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{level} Priority Alert</span>
                  </div>
                  {isResolved && <CheckCircle2 size={16} color="var(--profit-green)" />}
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.5 }}>{a.message}</p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Action: <strong style={{ color: 'var(--text-primary)' }}>{actionText}</strong></span>
                <button
                  type="button"
                  onClick={() => toggleResolved(i)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    background: isResolved ? 'rgba(255,255,255,0.06)' : 'rgba(0, 245, 212, 0.12)',
                    border: isResolved ? '1px solid rgba(255,255,255,0.15)' : '1px solid var(--accent-cyan)',
                    color: isResolved ? 'var(--text-muted)' : 'var(--accent-cyan)',
                    cursor: 'pointer'
                  }}
                >
                  {isResolved ? 'Re-open' : 'Mark Resolved'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SectorsDetailPanel({ data }: { data: any }) {
  const sectors: any[] = data?.sector_breakdown || [];
  const [searchTerm, setSearchTerm] = useState('');
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [sortBy, setSortBy] = useState<'capital_desc' | 'pct_desc' | 'stocks_desc' | 'alpha'>('capital_desc');
  const [expandedSectors, setExpandedSectors] = useState<Record<string, boolean>>({});

  const toggleSectorExpand = (sectorName: string) => {
    setExpandedSectors(prev => ({
      ...prev,
      [sectorName]: !prev[sectorName]
    }));
  };

  // Executive KPI Computations
  const totalSectors = sectors.length;
  const totalValue = sectors.reduce((acc: number, s: any) => acc + (s.value || 0), 0);
  const totalStocks = sectors.reduce((acc: number, s: any) => acc + (s.stocks?.length || 0), 0);
  const sortedByVal = [...sectors].sort((a, b) => (b.value || 0) - (a.value || 0));
  const topSector = sortedByVal[0];
  const maxPct = topSector ? topSector.pct : 0;

  const highRiskCount = sectors.filter((s: any) => s.risk_level === 'HIGH').length;
  const medRiskCount = sectors.filter((s: any) => s.risk_level === 'MEDIUM').length;
  const lowRiskCount = sectors.filter((s: any) => s.risk_level === 'LOW').length;

  const top3Sectors = sortedByVal.slice(0, 3);
  const top3Pct = top3Sectors.reduce((acc: number, s: any) => acc + (s.pct || 0), 0);
  const top3Val = top3Sectors.reduce((acc: number, s: any) => acc + (s.value || 0), 0);

  // Filter & Search Logic
  const filteredSectors = sectors.filter((s: any) => {
    if (riskFilter !== 'ALL' && s.risk_level !== riskFilter) {
      return false;
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchSector = s.sector.toLowerCase().includes(q);
      const matchStock = (s.stocks || []).some((stk: any) =>
        (stk.symbol || '').toLowerCase().includes(q) || (stk.name || '').toLowerCase().includes(q)
      );
      return matchSector || matchStock;
    }
    return true;
  });

  // Sorting
  filteredSectors.sort((a: any, b: any) => {
    if (sortBy === 'capital_desc') return (b.value || 0) - (a.value || 0);
    if (sortBy === 'pct_desc') return (b.pct || 0) - (a.pct || 0);
    if (sortBy === 'stocks_desc') return ((b.stocks || []).length) - ((a.stocks || []).length);
    if (sortBy === 'alpha') return a.sector.localeCompare(b.sector);
    return 0;
  });

  return (
    <div className="sectors-detail-container">
      {/* 1. Executive KPI Deck */}
      <div className="sectors-kpi-deck">
        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Active Tracked Sectors</span>
            <span className="kpi-badge kpi-badge-neutral">{totalSectors} Categories</span>
          </div>
          <div className="kpi-value mono">{formatCurrency(totalValue)}</div>
          <div className="kpi-subtext">
            <span>Portfolio allocation across {totalStocks} equity instruments</span>
          </div>
        </div>

        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Maximum Sector Weight</span>
            <span className={`kpi-badge ${maxPct >= 25 ? 'kpi-badge-high' : maxPct >= 10 ? 'kpi-badge-medium' : 'kpi-badge-low'}`}>
              {maxPct >= 25 ? 'Concentration Warning' : 'Within Safe Cap'}
            </span>
          </div>
          <div className="kpi-value mono">
            {maxPct.toFixed(2)}%
            <span className="kpi-unit">AUM</span>
          </div>
          <div className="kpi-subtext">
            <strong>{topSector?.sector || 'None'}</strong> · {(25 - maxPct).toFixed(1)}% headroom below 25% guideline
          </div>
        </div>

        <div className="sectors-kpi-card">
          <div className="kpi-header">
            <span className="kpi-title">Top 3 Concentration</span>
            <span className="kpi-badge kpi-badge-accent">
              {top3Pct.toFixed(1)}% Combined
            </span>
          </div>
          <div className="kpi-value mono">{formatCurrency(top3Val)}</div>
          <div className="kpi-subtext">
            {top3Sectors.map((s: any) => s.sector).join(', ')}
          </div>
        </div>
      </div>

      {/* 2. Interactive Control Bar */}
      <div className="sectors-controls-bar">
        <div className="sectors-search-wrap">
          <Search size={15} className="sectors-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="sectors-search-input"
            placeholder="Search sector (e.g. Pharma) or constituent symbol (e.g. RAMCOSYS, GUFICBIO)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="sectors-search-clear"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="sectors-filters-group">
          <div className="sectors-filter-pills" role="tablist" aria-label="Filter by risk tier">
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'ALL'}
              className={`filter-pill ${riskFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setRiskFilter('ALL')}
            >
              All ({sectors.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'LOW'}
              className={`filter-pill tier-low ${riskFilter === 'LOW' ? 'active' : ''}`}
              onClick={() => setRiskFilter('LOW')}
            >
              Low &lt;10% ({lowRiskCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'MEDIUM'}
              className={`filter-pill tier-medium ${riskFilter === 'MEDIUM' ? 'active' : ''}`}
              onClick={() => setRiskFilter('MEDIUM')}
            >
              Moderate 10-25% ({medRiskCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={riskFilter === 'HIGH'}
              className={`filter-pill tier-high ${riskFilter === 'HIGH' ? 'active' : ''}`}
              onClick={() => setRiskFilter('HIGH')}
            >
              High &gt;25% ({highRiskCount})
            </button>
          </div>

          <div className="sectors-sort-wrap">
            <SlidersHorizontal size={13} className="sort-icon" aria-hidden="true" />
            <select
              className="sectors-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort sectors"
            >
              <option value="capital_desc">Sort: Capital (High → Low)</option>
              <option value="pct_desc">Sort: Allocation % (High → Low)</option>
              <option value="stocks_desc">Sort: Stock Count (Most → Least)</option>
              <option value="alpha">Sort: Alphabetical (A → Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Constituent Matrix Grid */}
      {filteredSectors.length === 0 ? (
        <div className="sectors-empty-state">
          <Info size={28} className="empty-icon" />
          <p className="empty-title">No sectors match your criteria</p>
          <p className="empty-desc">Try resetting your search query or switching risk tier filters.</p>
          <button
            type="button"
            className="empty-reset-btn"
            onClick={() => { setSearchTerm(''); setRiskFilter('ALL'); }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="sectors-matrix-grid">
          {filteredSectors.map((s: any) => {
            const riskTier = s.risk_level || 'LOW';
            const tierClass = riskTier === 'HIGH' ? 'tier-high' : riskTier === 'MEDIUM' ? 'tier-medium' : 'tier-low';
            const tierLabel = riskTier === 'HIGH' ? 'Overweight Risk (>25%)' : riskTier === 'MEDIUM' ? 'Moderate Exposure (10-25%)' : 'Balanced (<10%)';
            const stocks = s.stocks || [];
            const hasQueryMatch = !!searchTerm && stocks.some((stk: any) =>
              (stk.symbol || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
              (stk.name || '').toLowerCase().includes(searchTerm.toLowerCase())
            );
            const isExpanded = !!expandedSectors[s.sector] || hasQueryMatch;
            const displayedStocks = isExpanded ? stocks : stocks.slice(0, 3);
            const remainingCount = stocks.length - displayedStocks.length;

            return (
              <div key={s.sector} className="sector-matrix-card">
                {/* Sector Header */}
                <div className="sector-matrix-header">
                  <div className="sector-matrix-title-stack">
                    <div className="sector-title-row">
                      <h4 className="sector-matrix-title">{s.sector}</h4>
                      <span className="sector-count-tag">{stocks.length} {stocks.length === 1 ? 'Holding' : 'Holdings'}</span>
                    </div>
                    <div className="sector-matrix-val-row">
                      <span className="matrix-capital-val mono">{formatCurrency(s.value)}</span>
                      <span className="matrix-share-pct mono">{s.pct.toFixed(2)}% AUM</span>
                    </div>
                  </div>
                  <span className={`sector-matrix-risk-badge ${tierClass}`}>
                    {tierLabel}
                  </span>
                </div>

                {/* Progress Bar & Benchmark Guidance */}
                <div className="sector-matrix-bar-stack">
                  <div className="sector-matrix-progress-track">
                    <div
                      className={`sector-matrix-progress-fill ${tierClass}`}
                      style={{ width: `${Math.min(s.pct * 4, 100)}%` }}
                    />
                    <div className="sector-matrix-cap-marker" title="25% safe single-sector ceiling" />
                  </div>
                  <div className="sector-matrix-bar-caption">
                    <span>{s.pct.toFixed(2)}% of total portfolio</span>
                    <span className="mono">Cap: 25.00% · {Math.max(0, 25 - s.pct).toFixed(2)}% headroom</span>
                  </div>
                </div>

                {/* Constituent Holdings Section */}
                <div className="sector-constituents-block">
                  <div className="sector-constituents-head">
                    <span className="constituents-label">Constituent Instruments</span>
                    <span className="constituents-meta mono">{stocks.length} tracked</span>
                  </div>

                  {stocks.length === 0 ? (
                    <div className="sector-no-stocks-note">
                      Broad index or composite mutual fund sector allocation
                    </div>
                  ) : (
                    <div className="sector-stocks-list">
                      {displayedStocks.map((stk: any) => {
                        const pnlVal = stk.pnl || 0;
                        const pnlPct = stk.pnl_pct || 0;
                        const isProfitable = pnlVal >= 0;
                        const pnlSign = isProfitable ? '+' : '';
                        const pnlCls = isProfitable ? 'profit' : 'loss';
                        const sectorContributionPct = s.value > 0 ? ((stk.current_value / s.value) * 100).toFixed(1) : '0';

                        return (
                          <div key={stk.symbol} className="constituent-instrument-row">
                            <div className="inst-identity-col">
                              <span className="inst-symbol mono">{stk.symbol}</span>
                              <span className="inst-qty mono">
                                {stk.qty} shs @ {formatCurrency(stk.avg_price)}
                              </span>
                            </div>

                            <div className="inst-valuation-col">
                              <span className="inst-value mono">{formatCurrency(stk.current_value)}</span>
                              <span className="inst-weight-sub mono">
                                {sectorContributionPct}% sector · {stk.weight_pct}% AUM
                              </span>
                            </div>

                            <div className={`inst-pnl-col mono ${pnlCls}`}>
                              <span className="inst-pnl-amount">
                                {pnlSign}{formatCurrency(pnlVal)}
                              </span>
                              <span className="inst-pnl-pct">
                                {pnlSign}{pnlPct.toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        );
                      })}

                      {stocks.length > 3 && (
                        <button
                          type="button"
                          className="sector-expand-btn"
                          onClick={() => toggleSectorExpand(s.sector)}
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp size={13} aria-hidden="true" />
                              <span>Show Top 3 Holdings Only</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown size={13} aria-hidden="true" />
                              <span>View All {stocks.length} Instruments (+{remainingCount} more)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SIPDetailPanel({ data }: { data: any }) {
  const sipProjections = data?.sip_projections || [];
  const totalMonthlyRunRate = sipProjections.reduce((s: number, sp: any) => s + getMonthlySipEquivalent(sp.installment_amount, sp.frequency), 0);
  const totalRawPeriodic = sipProjections.reduce((s: number, sp: any) => s + (sp.installment_amount || 0), 0);
  const totalProjected = sipProjections.reduce((s: number, sp: any) => s + (sp.projected_corpus_12m || 0), 0);
  const isAllWeekly = sipProjections.length > 0 && sipProjections.every((sp: any) => (sp.frequency || '').toUpperCase() === 'WEEKLY');

  return (
    <div>
      {/* Summary KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'rgba(255,159,28,0.08)', border: '1px solid rgba(255,159,28,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
            {isAllWeekly ? 'Weekly Outflow (Monthly Run-Rate)' : 'Total Monthly SIP'}
          </div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent-amber)', lineHeight: 1 }}>
            {isAllWeekly ? `₹${totalRawPeriodic.toLocaleString('en-IN')}/wk` : `₹${totalMonthlyRunRate.toLocaleString('en-IN')}`}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
            {isAllWeekly ? `(~₹${Math.round(totalMonthlyRunRate).toLocaleString('en-IN')}/mo) · ${sipProjections.length} Active SIPs` : `${sipProjections.length} Active SIPs`}
          </div>
        </div>
        <div style={{ background: 'rgba(132,204,22,0.08)', border: '1px solid rgba(132,204,22,0.2)', padding: '20px 24px', borderRadius: 'var(--radius-card, 10px)', textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>Projected 12M Corpus</div>
          <div className="mono" style={{ fontSize: 32, fontWeight: 900, color: 'var(--accent-lime, #84cc16)', lineHeight: 1 }}>₹{totalProjected.toLocaleString('en-IN')}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Aggregate projection</div>
        </div>
      </div>

      {/* Individual SIP Cards (2-col) */}
      <h4 style={{ color: 'var(--text-primary)', marginBottom: 14, fontSize: 15 }}>SIP 12-Month Future Value Projections</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
        {sipProjections.map((sp: any, i: number) => (
          <div key={i} style={{ background: 'rgba(255,255,255,0.03)', padding: '16px 20px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10, fontSize: 13, lineHeight: 1.3 }}>{sp.fund_name}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                  {sp.frequency ? `${sp.frequency} SIP` : 'Installment'}
                </div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-amber)' }}>
                  ₹{sp.installment_amount?.toLocaleString('en-IN') || '-'}{sp.frequency ? getFrequencySuffix(sp.frequency) : ''}
                </div>
                {sp.frequency?.toUpperCase() === 'WEEKLY' && (
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                    ~₹{Math.round(getMonthlySipEquivalent(sp.installment_amount, sp.frequency)).toLocaleString('en-IN')}/mo
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>12M Corpus</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent-lime, #84cc16)' }}>₹{sp.projected_corpus_12m?.toLocaleString('en-IN') || '-'}</div>
              </div>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              Implied Growth Rate: <span className="mono" style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{sp.implied_annual_rate_pct}%</span> p.a.
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

