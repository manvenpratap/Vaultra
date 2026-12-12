import React, { useState, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import { 
  PieChart, 
  RotateCcw, 
  Equal, 
  Save, 
  CheckCircle2, 
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Scale,
  Layers,
  ArrowLeftRight,
  Lock,
  Loader2,
  Orbit
} from 'lucide-react';
import { Account } from '../../types';
import { AccountAvatar } from '../common/AccountAvatar';
import { formatCurrency } from '../../utils/formatters';
import { generateRebalancePlan, fetchPortfolioOptimization } from '../../utils/api';
import { RebalanceExecutionModal } from './RebalanceExecutionModal';
import { MultiVaultOrbit } from '../common/MultiVaultOrbit';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './FamilyRebalancingSection.css';

export const ACCOUNT_PALETTE = [
  '#38bdf8', // Sky / Cyan
  '#c084fc', // Purple / Lavender
  '#34d399', // Emerald / Mint
  '#fbbf24', // Amber / Gold
  '#f43f5e', // Rose / Coral
  '#a5b4fc', // Indigo / Periwinkle
  '#2dd4bf', // Teal
  '#f472b6', // Fuchsia
];

export const ACCOUNT_SLICE_COLORS = [
  '#0369a1', // Deep Sky (5.9:1 with white)
  '#5b21b6', // Deep Violet (8.5:1 with white)
  '#047857', // Deep Emerald (5.6:1 with white)
  '#b45309', // Deep Amber (5.1:1 with white)
  '#be123c', // Deep Rose (6.1:1 with white)
  '#4338ca', // Deep Indigo (7.6:1 with white)
  '#0f766e', // Deep Teal (5.3:1 with white)
  '#9d174d', // Deep Wine (7.4:1 with white)
];

export const ACCOUNT_GRADIENTS = [
  'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', // Sky
  'linear-gradient(135deg, #5b21b6 0%, #4c1d95 100%)', // Purple
  'linear-gradient(135deg, #059669 0%, #064e3b 100%)', // Emerald
  'linear-gradient(135deg, #b45309 0%, #78350f 100%)', // Amber
  'linear-gradient(135deg, #e11d48 0%, #881337 100%)', // Rose
  'linear-gradient(135deg, #4f46e5 0%, #312e81 100%)', // Indigo
  'linear-gradient(135deg, #0d9488 0%, #134e4a 100%)', // Teal
  'linear-gradient(135deg, #c026d3 0%, #701a75 100%)', // Fuchsia
];

export const ACCOUNT_AVATAR_COLORS = ACCOUNT_SLICE_COLORS;

export interface FamilyRebalancingSectionProps {
  accounts: Account[];
  totalHoldingsValue: number;
  targetWeights: Record<string, number>;
  totalTargetSum: number;
  isTargetSumValid: boolean;
  isSavingTargets: boolean;
  onResetToHoldings: () => void;
  onEqualize: () => void;
  onTargetWeightChange: (accId: string, value: number) => void;
  onSaveTargets: () => void;
  onRebalanceComplete?: () => void;
}

export const FamilyRebalancingSection: React.FC<FamilyRebalancingSectionProps> = ({
  accounts,
  totalHoldingsValue,
  targetWeights,
  totalTargetSum,
  isTargetSumValid,
  isSavingTargets,
  onResetToHoldings,
  onEqualize,
  onTargetWeightChange,
  onSaveTargets,
  onRebalanceComplete
}) => {
  const [spectraView, setSpectraView] = useState<'flow' | 'divergence' | 'comparative' | 'orbit'>('flow');
  const [hoveredAccountId, setHoveredAccountId] = useState<string | null>(null);
  const [pinnedAccountId, setPinnedAccountId] = useState<string | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [rebalancePlan, setRebalancePlan] = useState<any | null>(null);
  const [isRebalanceModalOpen, setIsRebalanceModalOpen] = useState(false);
  const [quantOptMethod, setQuantOptMethod] = useState<'hrp' | 'nco' | 'cvar'>('hrp');
  const [quantCovMethod, setQuantCovMethod] = useState<'ledoit_wolf' | 'rmt'>('ledoit_wolf');
  const [quantOptData, setQuantOptData] = useState<any | null>(null);
  const [quantOptLoading, setQuantOptLoading] = useState(false);

  const handleRunQuantOptimize = async (methodOverride?: 'hrp' | 'nco' | 'cvar', covOverride?: 'ledoit_wolf' | 'rmt') => {
    const m = methodOverride || quantOptMethod;
    const cm = covOverride || quantCovMethod;
    setQuantOptMethod(m);
    setQuantCovMethod(cm);
    setQuantOptLoading(true);
    try {
      const res = await fetchPortfolioOptimization(m, 'ALL', cm);
      setQuantOptData(res);
    } catch (e) {
      console.error('HRP optimize failed:', e);
    } finally {
      setQuantOptLoading(false);
    }
  };
  const d3ChartWrapRef = useRef<HTMLDivElement | null>(null);
  const [d3Tooltip, setD3Tooltip] = useState<{
    accountId: string;
    label: string;
    broker?: string;
    color: string;
    currentPct: number;
    targetPct: number;
    overweightDrift: number;
    capitalDelta: number;
    x: number;
    y: number;
  } | null>(null);

  // Defensive normalization: if target weights are passed as 0.0 to 1.0 fraction scale (sum <= 1.5), convert to percentage points (0 to 100)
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

  const handleOpenRebalancePlan = async () => {
    setIsGeneratingPlan(true);
    try {
      const plan = await generateRebalancePlan('ALL', 'TACTICAL', effectiveTargetWeights);
      setRebalancePlan(plan);
      setIsRebalanceModalOpen(true);
    } catch (err: any) {
      console.error('Failed to generate rebalance plan:', err);
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  // Active inspected account (hover priority, then pin, then first account)
  const inspectedAccountId = hoveredAccountId || pinnedAccountId || (accounts.length > 0 ? accounts[0].id : null);
  const inspectedAccount = useMemo(() => {
    return accounts.find(a => a.id === inspectedAccountId) || accounts[0] || null;
  }, [accounts, inspectedAccountId]);

  // Total Inflow and Trim metrics
  const { totalInflowCapital, totalTrimCapital } = useMemo(() => {
    let inflow = 0;
    let trim = 0;
    accounts.forEach(acc => {
      const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
      const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
      const currentVal = acc.holdingsValue || 0;
      const targetVal = (targetPct / 100) * totalHoldingsValue;
      const delta = targetVal - currentVal;
      if (delta > 0) inflow += delta;
      else trim += Math.abs(delta);
    });
    return { totalInflowCapital: inflow, totalTrimCapital: trim };
  }, [accounts, effectiveTargetWeights, totalHoldingsValue]);

  // Comprehensive Spectra Slices and Alluvial Flow Calculation
  const spectraSlices = useMemo(() => {
    let currAcc = 0;
    let tgtAcc = 0;

    // Determine max absolute drift for scaling divergence view
    let maxAbsDrift = 5;

    const computed = accounts.map((acc, i) => {
      const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
      const sliceBg = ACCOUNT_SLICE_COLORS[i % ACCOUNT_SLICE_COLORS.length];
      const gradient = ACCOUNT_GRADIENTS[i % ACCOUNT_GRADIENTS.length];
      const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
      const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
      const currentVal = acc.holdingsValue || 0;
      const targetVal = (targetPct / 100) * totalHoldingsValue;
      const capitalDelta = targetVal - currentVal;
      const drift = Number((targetPct - currentPct).toFixed(1));

      if (Math.abs(drift) > maxAbsDrift) {
        maxAbsDrift = Math.abs(drift);
      }

      const currStart = currAcc;
      const currEnd = currAcc + currentPct;
      currAcc = currEnd;

      const tgtStart = tgtAcc;
      const tgtEnd = tgtAcc + targetPct;
      tgtAcc = tgtEnd;

      // Coordinate scaling for SVG viewBox (0 to 1000)
      const normCurrStart = Math.min(1000, Math.max(0, currStart * 10));
      const normCurrEnd = Math.min(1000, Math.max(0, currEnd * 10));
      
      const targetNormalizer = totalTargetSum > 0 ? (100 / totalTargetSum) : 1;
      const normTgtStart = Math.min(1000, Math.max(0, tgtStart * targetNormalizer * 10));
      const normTgtEnd = Math.min(1000, Math.max(0, tgtEnd * targetNormalizer * 10));

      // Cubic Bezier bridge path connecting Current track to Target track
      const path = `M ${normCurrStart} 0 
                    C ${normCurrStart} 19, ${normTgtStart} 19, ${normTgtStart} 38 
                    L ${normTgtEnd} 38 
                    C ${normTgtEnd} 19, ${normCurrEnd} 19, ${normCurrEnd} 0 
                    Z`;

      return {
        account: acc,
        color,
        sliceBg,
        gradient,
        currentPct,
        targetPct,
        currentVal,
        targetVal,
        capitalDelta,
        drift,
        currStart,
        currEnd,
        tgtStart,
        tgtEnd,
        normCurrStart,
        normCurrEnd,
        normTgtStart,
        normTgtEnd,
        path
      };
    });

    return { slices: computed, maxAbsDrift: Math.max(maxAbsDrift, 8) };
  }, [accounts, effectiveTargetWeights, totalHoldingsValue, totalTargetSum]);

  // D3.js Diverging Bar Chart layout (scaleLinear centered at 0% + scaleBand)
  const d3DriftLayout = useMemo(() => {
    const width = 760;
    const margin = { top: 26, right: 56, bottom: 28, left: 148 };
    const rowHeight = 36;
    const height = Math.max(150, margin.top + margin.bottom + spectraSlices.slices.length * rowHeight);

    const rows = spectraSlices.slices.map(slice => ({
      slice,
      // Overweight (+) when currentPct > targetPct; Underweight (-) when currentPct < targetPct
      overweightDrift: Number((slice.currentPct - slice.targetPct).toFixed(1)),
    }));

    const maxAbs = Math.max(
      5,
      Math.ceil(d3.max(rows, r => Math.abs(r.overweightDrift)) ?? 8)
    );

    const xScale = d3
      .scaleLinear()
      .domain([-maxAbs, maxAbs])
      .range([margin.left, width - margin.right]);

    const yScale = d3
      .scaleBand<string>()
      .domain(rows.map(r => r.slice.account.id))
      .range([margin.top, height - margin.bottom])
      .padding(0.28);

    const zeroX = xScale(0);
    const ticks = xScale.ticks(6);

    return {
      width,
      height,
      margin,
      rows,
      xScale,
      yScale,
      zeroX,
      ticks,
    };
  }, [spectraSlices]);

  // Micro-nudge stepper (+/- 0.5% or 1%)
  const handleNudge = (accId: string, delta: number) => {
    const curTgt = effectiveTargetWeights[accId] ?? (accounts.find(a => a.id === accId)?.holdingsAllocationPct || 0);
    const updated = Math.max(0, Math.min(100, Number((curTgt + delta).toFixed(1))));
    onTargetWeightChange(accId, updated);
  };

  // Preset: Core-Satellite (60% to primary vault, remainder split)
  const handleCoreSatellite = () => {
    if (accounts.length === 0) return;
    if (accounts.length === 1) {
      onTargetWeightChange(accounts[0].id, 100);
      return;
    }
    // Find primary account with largest holdings
    let primaryAcc = accounts[0];
    accounts.forEach(a => {
      if ((a.holdingsValue || 0) > (primaryAcc.holdingsValue || 0)) {
        primaryAcc = a;
      }
    });

    const satelliteCount = accounts.length - 1;
    const satelliteWeight = Number((40.0 / satelliteCount).toFixed(1));
    const remainder = Number((100.0 - (60.0 + satelliteWeight * (satelliteCount - 1))).toFixed(1));

    let satelliteIndex = 0;
    accounts.forEach(a => {
      if (a.id === primaryAcc.id) {
        onTargetWeightChange(a.id, 60.0);
      } else {
        satelliteIndex++;
        onTargetWeightChange(a.id, satelliteIndex === satelliteCount ? remainder : satelliteWeight);
      }
    });
  };

  if (accounts.length === 0) return null;

  return (
    <section className="family-rebalance-section" aria-label="Family Holdings Allocation & Consolidated Rebalancing">
      {/* ── Section Header ── */}
      <div className="rebalance-header-row">
        <div className="rebalance-title-group">
          <h3 className="rebalance-section-title">
            <PieChart size={18} className="title-icon" /> Family Holdings Allocation &amp; Rebalancing Matrix
          </h3>
          <p className="rebalance-subtitle-desc">
            Live weights reflect real holdings across connected vaults. Calibrate target weights to rebalance pro-rata capital distribution across accounts.
          </p>
        </div>

        {/* Status Pill & Action Buttons */}
        <div className="rebalance-header-actions">
          <div 
            className={`rebalance-status-pill ${isTargetSumValid ? 'valid' : 'invalid'}`}
            title={isTargetSumValid ? "Target allocations sum to 100.0%" : "Allocations must sum to exactly 100%"}
          >
            {isTargetSumValid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
            <span>Target Sum: {totalTargetSum.toFixed(1)}% {isTargetSumValid ? '✓' : '(Must sum to 100%)'}</span>
          </div>

          <div className="rebalance-actions-group">
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-secondary" 
              onClick={onResetToHoldings}
              title="Reset target weights to match exact current holdings breakdown"
            >
              <RotateCcw size={13} /> Match Holdings
            </button>
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-secondary" 
              onClick={onEqualize}
              title="Distribute 100% target equally across all family vaults"
            >
              <Equal size={13} /> Equalize (1/N)
            </button>
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-primary" 
              onClick={onSaveTargets}
              disabled={!isTargetSumValid || isSavingTargets}
              title="Persist target rebalancing allocation to secure store"
            >
              <Save size={13} /> {isSavingTargets ? 'Saving...' : 'Save Rebalance Targets'}
            </button>
            <button 
              type="button" 
              className="rebalance-btn rebalance-btn-execute" 
              onClick={handleOpenRebalancePlan}
              disabled={isGeneratingPlan || !isTargetSumValid}
              title="Generate 1-click multi-vault order basket to align portfolio drift"
            >
              {isGeneratingPlan ? (
                <>
                  <Loader2 size={13} className="spinning" />
                  <span>Generating Plan...</span>
                </>
              ) : (
                <>
                  <TrendingUp size={13} className="text-amber" />
                  <span>Auto-Align Drift</span>
                </>
              )}
            </button>
            <SectionHelpButton guideKey="rebalance" title="Family Rebalancer Guide" />
          </div>
        </div>
      </div>

      {/* ── Enhanced Allocation Spectra Comparison Suite ── */}
      <div className="rebalance-spectra-card">
        {/* Spectra Navigation & Command Bar */}
        <div className="spectra-card-top">
          <div className="spectra-title-wrap">
            <span className="spectra-card-title">
              <Scale size={15} color="var(--accent-cyan)" /> Allocation Spectra Comparison
            </span>
            <span className="spectra-badge-subtitle">
              Dynamic Dual-Spectrum · Bezier Drift Alluvial Bridge
            </span>
          </div>

          <div className="spectra-header-controls">
            {/* View Mode Switcher */}
            <div className="spectra-view-switcher" role="tablist" aria-label="Spectra Comparison Views">
              <button
                type="button"
                className={`spectra-view-btn ${spectraView === 'flow' ? 'active' : ''}`}
                onClick={() => setSpectraView('flow')}
                title="Alluvial Flow Ribbon: Dual tracks with continuous Bezier migration bands"
              >
                <ArrowLeftRight size={13} />
                <span>Flow Ribbon</span>
              </button>
              <button
                type="button"
                className={`spectra-view-btn ${spectraView === 'divergence' ? 'active' : ''}`}
                onClick={() => setSpectraView('divergence')}
                title="Drift Divergence: Net deviation waterfall from current to target allocation"
              >
                <TrendingUp size={13} />
                <span>Drift Divergence</span>
              </button>
              <button
                type="button"
                className={`spectra-view-btn ${spectraView === 'comparative' ? 'active' : ''}`}
                onClick={() => setSpectraView('comparative')}
                title="Comparative Bars: Grouped side-by-side vault breakdown"
              >
                <Layers size={13} />
                <span>Comparative</span>
              </button>
              <button
                type="button"
                className={`spectra-view-btn ${spectraView === 'orbit' ? 'active' : ''}`}
                onClick={() => setSpectraView('orbit')}
                title="Gravitational Drift Orbit: Planetary solar-system drift visualization"
              >
                <Orbit size={13} />
                <span>Gravitational Orbit</span>
              </button>
            </div>

            {/* Quick Strategy Presets */}
            <div className="spectra-presets-group">
              <button
                type="button"
                className="spectra-preset-chip"
                onClick={handleCoreSatellite}
                title="Apply 60% Core Anchor to largest vault, 40% Satellite split"
              >
                <ArrowLeftRight size={11} /> 60/40 Core
              </button>
              <span className="spectra-total-val mono">
                Total: <strong>{formatCurrency(totalHoldingsValue)}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* ── View 1: Flow Ribbon (Dual Tracks with SVG Bezier Bridge) ── */}
        {spectraView === 'flow' && (
          <div className="spectra-flow-canvas">
            {/* Precision Metric Ruler Scale */}
            <div className="spectra-ruler-scale">
              <span className="ruler-tick" style={{ left: '0%' }}>0%</span>
              <span className="ruler-tick" style={{ left: '25%' }}>25%</span>
              <span className="ruler-tick" style={{ left: '50%' }}>50%</span>
              <span className="ruler-tick" style={{ left: '75%' }}>75%</span>
              <span className="ruler-tick" style={{ left: '100%' }}>100%</span>
            </div>

            <div className="spectra-bars-container">
              {/* 1. Current Live Holdings Track */}
              <div className="spectrum-row">
                <div className="spectrum-label-row">
                  <span className="spectrum-label">
                    <span className="spectrum-dot live-dot" /> Current Live Holdings Breakdown
                  </span>
                  <span className="spectrum-meta mono">
                    Verified Stock &amp; MF Valuations
                  </span>
                </div>

                <div className="spectrum-track enhanced-track" role="img" aria-label="Current holdings breakdown spectrum">
                  {spectraSlices.slices.map(slice => {
                    const isHovered = hoveredAccountId === slice.account.id;
                    const isPinned = pinnedAccountId === slice.account.id;
                    const isDimmed = (hoveredAccountId || pinnedAccountId) && !(isHovered || isPinned);

                    if (slice.currentPct <= 0) return null;

                    return (
                      <div
                        key={`curr-${slice.account.id}`}
                        className={`spectrum-segment ${isHovered || isPinned ? 'active-slice' : ''} ${isDimmed ? 'dimmed-slice' : ''}`}
                        style={{
                          width: `${slice.currentPct}%`,
                          background: slice.sliceBg
                        }}
                        onMouseEnter={() => setHoveredAccountId(slice.account.id)}
                        onMouseLeave={() => setHoveredAccountId(null)}
                        onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                      >
                        {slice.currentPct >= 8 && (
                          <span className="segment-text mono">
                            {slice.account.label} {slice.currentPct.toFixed(0)}%
                          </span>
                        )}
                        {slice.currentPct >= 4 && slice.currentPct < 8 && (
                          <span className="segment-text mono mini">
                            {slice.currentPct.toFixed(0)}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Alluvial Flow Connector Ribbon (Continuous SVG Bezier Stream) */}
              <div className="spectra-alluvial-bridge" aria-hidden="true">
                <svg 
                  className="alluvial-svg"
                  viewBox="0 0 1000 38" 
                  preserveAspectRatio="none"
                >
                  <defs>
                    {spectraSlices.slices.map(slice => (
                      <linearGradient 
                        key={`grad-${slice.account.id}`} 
                        id={`alluvial-grad-${slice.account.id}`} 
                        x1="0%" y1="0%" x2="0%" y2="100%"
                      >
                        <stop offset="0%" stopColor={slice.color} stopOpacity="0.45" />
                        <stop offset="100%" stopColor={slice.color} stopOpacity="0.30" />
                      </linearGradient>
                    ))}
                  </defs>

                  {spectraSlices.slices.map(slice => {
                    const isHovered = hoveredAccountId === slice.account.id;
                    const isPinned = pinnedAccountId === slice.account.id;
                    const isDimmed = (hoveredAccountId || pinnedAccountId) && !(isHovered || isPinned);

                    if (slice.currentPct <= 0 && slice.targetPct <= 0) return null;

                    return (
                      <path
                        key={`ribbon-${slice.account.id}`}
                        d={slice.path}
                        fill={`url(#alluvial-grad-${slice.account.id})`}
                        stroke={slice.color}
                        strokeWidth={isHovered || isPinned ? 2 : 1}
                        strokeOpacity={isHovered || isPinned ? 0.9 : 0.3}
                        className={`alluvial-path ${isHovered || isPinned ? 'active-path' : ''} ${isDimmed ? 'dimmed-path' : ''}`}
                        onMouseEnter={() => setHoveredAccountId(slice.account.id)}
                        onMouseLeave={() => setHoveredAccountId(null)}
                        onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* 3. Target Rebalancing Weights Track */}
              <div className="spectrum-row">
                <div className="spectrum-label-row">
                  <span className="spectrum-label">
                    <span className="spectrum-dot target-dot" /> Target Rebalancing Weights
                  </span>
                  <span className={`spectrum-meta mono ${isTargetSumValid ? 'valid-meta' : 'warn-meta'}`}>
                    {isTargetSumValid ? 'Target 100.0% Aligned ✓' : `Sum: ${totalTargetSum.toFixed(1)}% / 100%`}
                  </span>
                </div>

                <div className="spectrum-track enhanced-track" role="img" aria-label="Target rebalancing weights spectrum">
                  {spectraSlices.slices.map(slice => {
                    const isHovered = hoveredAccountId === slice.account.id;
                    const isPinned = pinnedAccountId === slice.account.id;
                    const isDimmed = (hoveredAccountId || pinnedAccountId) && !(isHovered || isPinned);

                    if (slice.targetPct <= 0) return null;

                    return (
                      <div
                        key={`target-${slice.account.id}`}
                        className={`spectrum-segment ${isHovered || isPinned ? 'active-slice' : ''} ${isDimmed ? 'dimmed-slice' : ''}`}
                        style={{
                          width: `${(slice.targetPct / Math.max(0.1, totalTargetSum)) * 100}%`,
                          background: slice.sliceBg
                        }}
                        onMouseEnter={() => setHoveredAccountId(slice.account.id)}
                        onMouseLeave={() => setHoveredAccountId(null)}
                        onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                      >
                        {slice.targetPct >= 8 && (
                          <span className="segment-text mono">
                            {slice.account.label} {slice.targetPct.toFixed(0)}%
                          </span>
                        )}
                        {slice.targetPct >= 4 && slice.targetPct < 8 && (
                          <span className="segment-text mono mini">
                            {slice.targetPct.toFixed(0)}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── View 2: Drift Divergence Waterfall Spectrum ── */}
        {spectraView === 'divergence' && (
          <div className="spectra-divergence-canvas">
            {/* D3.js Rebalance Drift Diverging Bar Chart */}
            <div className="d3-drift-chart-wrap" ref={d3ChartWrapRef}>
              <div className="d3-drift-chart-header">
                <span className="d3-drift-chart-title">
                  Rebalance Drift Diverging Bar Chart
                </span>
                <div className="d3-drift-legend">
                  <span className="d3-legend-item underweight">
                    <span className="d3-legend-swatch underweight" /> Underweight (-) · Buy
                  </span>
                  <span className="d3-legend-item overweight">
                    <span className="d3-legend-swatch overweight" /> Overweight (+) · Trim / Sell
                  </span>
                </div>
              </div>

              <svg
                className="d3-drift-svg"
                viewBox={`0 0 ${d3DriftLayout.width} ${d3DriftLayout.height}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="D3 Rebalance Drift Diverging Bar Chart"
                onMouseLeave={() => {
                  setD3Tooltip(null);
                  setHoveredAccountId(null);
                }}
              >
                <defs>
                  <linearGradient id="d3-drift-overweight-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="var(--accent-amber)" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="var(--loss-red)" stopOpacity="0.95" />
                  </linearGradient>
                  <linearGradient id="d3-drift-underweight-grad" x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="var(--profit-green)" stopOpacity="0.95" />
                  </linearGradient>
                </defs>

                {/* Vertical Gridlines */}
                {d3DriftLayout.ticks.map(tick => {
                  const tx = d3DriftLayout.xScale(tick);
                  const isZero = Math.abs(tick) < 1e-6;
                  return (
                    <g key={`tick-${tick}`}>
                      <line
                        x1={tx}
                        x2={tx}
                        y1={d3DriftLayout.margin.top - 4}
                        y2={d3DriftLayout.height - d3DriftLayout.margin.bottom}
                        stroke={isZero ? 'var(--text-muted)' : 'var(--border-subtle)'}
                        strokeWidth={isZero ? 1.5 : 1}
                        strokeDasharray={isZero ? undefined : '3 3'}
                        strokeOpacity={isZero ? 0.7 : 0.85}
                      />
                      <text
                        x={tx}
                        y={d3DriftLayout.height - 8}
                        textAnchor="middle"
                        className="d3-drift-axis-tick"
                      >
                        {tick > 0 ? `+${tick}%` : `${tick}%`}
                      </text>
                    </g>
                  );
                })}

                {/* Top Center 0% Marker */}
                <text
                  x={d3DriftLayout.zeroX}
                  y={14}
                  textAnchor="middle"
                  className="d3-drift-zero-label"
                >
                  0% Balanced
                </text>

                {/* Diverging Bars per Vault */}
                {d3DriftLayout.rows.map(({ slice, overweightDrift }) => {
                  const y = d3DriftLayout.yScale(slice.account.id) ?? 0;
                  const bandH = d3DriftLayout.yScale.bandwidth();
                  const isOver = overweightDrift > 0.05;
                  const isUnder = overweightDrift < -0.05;
                  const isHovered = hoveredAccountId === slice.account.id;
                  const isPinned = pinnedAccountId === slice.account.id;

                  const barX = isOver
                    ? d3DriftLayout.zeroX
                    : isUnder
                      ? d3DriftLayout.xScale(overweightDrift)
                      : d3DriftLayout.zeroX;
                  const barW = isOver
                    ? Math.max(2, d3DriftLayout.xScale(overweightDrift) - d3DriftLayout.zeroX)
                    : isUnder
                      ? Math.max(2, d3DriftLayout.zeroX - d3DriftLayout.xScale(overweightDrift))
                      : 0;

                  const valueLabelX = isOver
                    ? barX + barW + 6
                    : isUnder
                      ? barX - 6
                      : d3DriftLayout.zeroX + 8;
                  const valueAnchor = isUnder ? 'end' : 'start';

                  const updateTooltip = (e: React.MouseEvent<SVGGElement>) => {
                    const rect = d3ChartWrapRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setD3Tooltip({
                      accountId: slice.account.id,
                      label: slice.account.label,
                      broker: slice.account.broker,
                      color: slice.color,
                      currentPct: slice.currentPct,
                      targetPct: slice.targetPct,
                      overweightDrift,
                      capitalDelta: slice.capitalDelta,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  };

                  return (
                    <g
                      key={`d3-bar-${slice.account.id}`}
                      className={`d3-drift-row ${isHovered || isPinned ? 'active' : ''}`}
                      onMouseEnter={(e) => {
                        setHoveredAccountId(slice.account.id);
                        updateTooltip(e);
                      }}
                      onMouseMove={updateTooltip}
                      onMouseLeave={() => {
                        setHoveredAccountId(null);
                        setD3Tooltip(null);
                      }}
                      onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      {/* Full-row hit target */}
                      <rect
                        x={0}
                        y={y - 2}
                        width={d3DriftLayout.width}
                        height={bandH + 4}
                        rx={4}
                        fill={isHovered || isPinned ? 'var(--rebal-row-highlight)' : 'transparent'}
                      />

                      {/* Vault color dot & label on left */}
                      <circle
                        cx={12}
                        cy={y + bandH / 2}
                        r={4}
                        fill={slice.color}
                      />
                      <text
                        x={22}
                        y={y + bandH / 2 + 4}
                        className="d3-drift-vault-label"
                      >
                        {slice.account.label.length > 16
                          ? `${slice.account.label.slice(0, 15)}…`
                          : slice.account.label}
                      </text>

                      {/* Diverging Bar */}
                      {barW > 0 ? (
                        <rect
                          x={barX}
                          y={y}
                          width={barW}
                          height={bandH}
                          rx={4}
                          fill={isOver ? 'url(#d3-drift-overweight-grad)' : 'url(#d3-drift-underweight-grad)'}
                          stroke={isHovered || isPinned ? 'var(--text-primary)' : 'none'}
                          strokeWidth={isHovered || isPinned ? 1.2 : 0}
                        />
                      ) : (
                        <circle
                          cx={d3DriftLayout.zeroX}
                          cy={y + bandH / 2}
                          r={4}
                          fill="var(--profit-green)"
                        />
                      )}

                      {/* Drift % value label */}
                      <text
                        x={valueLabelX}
                        y={y + bandH / 2 + 4}
                        textAnchor={valueAnchor}
                        className={`d3-drift-val-label ${isOver ? 'overweight' : isUnder ? 'underweight' : 'balanced'}`}
                      >
                        {overweightDrift > 0 ? `+${overweightDrift.toFixed(1)}%` : `${overweightDrift.toFixed(1)}%`}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Hover Tooltip */}
              {d3Tooltip && (
                <div
                  className="d3-drift-tooltip"
                  style={{
                    left: `${Math.min(Math.max(12, d3Tooltip.x + 14), 520)}px`,
                    top: `${Math.max(8, d3Tooltip.y - 16)}px`,
                  }}
                >
                  <div className="d3-tooltip-head">
                    <span className="d3-tooltip-dot" style={{ backgroundColor: d3Tooltip.color }} />
                    <strong>{d3Tooltip.label}</strong>
                    {d3Tooltip.broker && (
                      <span className="d3-tooltip-broker">{d3Tooltip.broker.toUpperCase()}</span>
                    )}
                  </div>
                  <div className="d3-tooltip-grid">
                    <span>Current Weight</span>
                    <strong className="mono">{d3Tooltip.currentPct.toFixed(1)}%</strong>
                    <span>Target Weight</span>
                    <strong className="mono">{d3Tooltip.targetPct.toFixed(1)}%</strong>
                    <span>Net Drift</span>
                    <strong
                      className={`mono ${
                        d3Tooltip.overweightDrift > 0.05
                          ? 'overweight'
                          : d3Tooltip.overweightDrift < -0.05
                            ? 'underweight'
                            : 'balanced'
                      }`}
                    >
                      {d3Tooltip.overweightDrift > 0
                        ? `+${d3Tooltip.overweightDrift.toFixed(1)}% (Overweight)`
                        : d3Tooltip.overweightDrift < 0
                          ? `${d3Tooltip.overweightDrift.toFixed(1)}% (Underweight)`
                          : '0.0% (Balanced)'}
                    </strong>
                    <span>Buy / Sell Delta</span>
                    <strong
                      className={`mono ${
                        d3Tooltip.capitalDelta > 0
                          ? 'underweight'
                          : d3Tooltip.capitalDelta < 0
                            ? 'overweight'
                            : 'balanced'
                      }`}
                    >
                      {d3Tooltip.capitalDelta > 0
                        ? `Buy +${formatCurrency(d3Tooltip.capitalDelta)}`
                        : d3Tooltip.capitalDelta < 0
                          ? `Sell ${formatCurrency(Math.abs(d3Tooltip.capitalDelta))}`
                          : '₹0.00 (Aligned)'}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            <div className="divergence-axis-header">
              <span className="axis-label trim-label">
                <TrendingDown size={12} /> Trim / Harvest Target
              </span>
              <span className="axis-center-indicator mono">0.0% Balanced Axis</span>
              <span className="axis-label inflow-label">
                <TrendingUp size={12} /> Capital Inflow Target
              </span>
            </div>

            <div className="divergence-rows-list">
              {spectraSlices.slices.map(slice => {
                const isHovered = hoveredAccountId === slice.account.id;
                const isPinned = pinnedAccountId === slice.account.id;
                const isBalanced = Math.abs(slice.drift) <= 0.3;
                const isUnder = slice.drift > 0.3;
                const isOver = slice.drift < -0.3;

                // Scale bar width relative to maxAbsDrift (50% is center)
                const barWidthPct = Math.min(46, (Math.abs(slice.drift) / spectraSlices.maxAbsDrift) * 46);

                return (
                  <div 
                    key={`div-${slice.account.id}`}
                    className={`divergence-item-row ${isHovered || isPinned ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHoveredAccountId(slice.account.id)}
                    onMouseLeave={() => setHoveredAccountId(null)}
                    onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                  >
                    {/* Vault Label */}
                    <div className="divergence-vault-col">
                      <span className="vault-indicator-dot" style={{ backgroundColor: slice.color }} />
                      <span className="divergence-vault-name">{slice.account.label}</span>
                      <AccountAvatar account={slice.account} size={18} />
                    </div>

                    {/* Bipolar Centered Waterfall Bar */}
                    <div className="divergence-bipolar-track">
                      {/* Zero Center Line */}
                      <div className="divergence-center-line" />

                      {/* Left: Trim Bar */}
                      {isOver && (
                        <div 
                          className="divergence-bar trim-bar"
                          style={{
                            right: '50%',
                            width: `${barWidthPct}%`
                          }}
                        >
                          <span className="divergence-bar-val mono">
                            {slice.drift.toFixed(1)}%
                          </span>
                        </div>
                      )}

                      {/* Right: Inflow Bar */}
                      {isUnder && (
                        <div 
                          className="divergence-bar inflow-bar"
                          style={{
                            left: '50%',
                            width: `${barWidthPct}%`
                          }}
                        >
                          <span className="divergence-bar-val mono">
                            +{slice.drift.toFixed(1)}%
                          </span>
                        </div>
                      )}

                      {/* Balanced Center Marker */}
                      {isBalanced && (
                        <div className="divergence-balanced-marker" title="Within 0.3% balance threshold">
                          <CheckCircle2 size={12} color="var(--profit-green)" />
                        </div>
                      )}
                    </div>

                    {/* Capital Flow Metric */}
                    <div className="divergence-metric-col">
                      <span className={`mono bold ${isUnder ? 'inflow-txt' : (isOver ? 'trim-txt' : 'balanced-txt')}`}>
                        {isUnder ? `+${formatCurrency(slice.capitalDelta)}` : (isOver ? formatCurrency(slice.capitalDelta) : 'Aligned')}
                      </span>
                    </div>

                    {/* Micro Stepper Controller */}
                    <div role="presentation" className="divergence-stepper-col" onClick={e => e.stopPropagation()}>
                      <button 
                        type="button" 
                        className="stepper-btn" 
                        onClick={() => handleNudge(slice.account.id, -1)}
                        title="Decrease target weight by 1.0%"
                      >
                        -1%
                      </button>
                      <button 
                        type="button" 
                        className="stepper-btn match-btn" 
                        onClick={() => onTargetWeightChange(slice.account.id, slice.currentPct)}
                        title="Match current live holding weight exactly"
                      >
                        Match
                      </button>
                      <button 
                        type="button" 
                        className="stepper-btn" 
                        onClick={() => handleNudge(slice.account.id, +1)}
                        title="Increase target weight by 1.0%"
                      >
                        +1%
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── View 3: Comparative Grouped Horizontal Bars ── */}
        {spectraView === 'comparative' && (
          <div className="spectra-comparative-canvas">
            <div className="comparative-grid">
              {spectraSlices.slices.map(slice => {
                const isHovered = hoveredAccountId === slice.account.id;
                const isPinned = pinnedAccountId === slice.account.id;

                return (
                  <div 
                    key={`comp-${slice.account.id}`}
                    className={`comparative-card ${isHovered || isPinned ? 'active-comp-card' : ''}`}
                    onMouseEnter={() => setHoveredAccountId(slice.account.id)}
                    onMouseLeave={() => setHoveredAccountId(null)}
                    onClick={() => setPinnedAccountId(pinnedAccountId === slice.account.id ? null : slice.account.id)}
                  >
                    <div className="comparative-card-header">
                      <div className="comp-vault-info">
                        <span className="legend-dot" style={{ backgroundColor: slice.color }} />
                        <span className="comp-vault-name">{slice.account.label}</span>
                        <AccountAvatar account={slice.account} size={18} />
                      </div>
                      <span className={`drift-badge ${slice.drift > 0.5 ? 'inflow' : (slice.drift < -0.5 ? 'trim' : 'aligned')}`}>
                        {slice.drift > 0 ? `+${slice.drift.toFixed(1)}% Inflow` : (slice.drift < 0 ? `${slice.drift.toFixed(1)}% Trim` : 'Balanced')}
                      </span>
                    </div>

                    <div className="comparative-bars-stack">
                      {/* Current Bar */}
                      <div className="comp-bar-group">
                        <div className="comp-bar-labels">
                          <span>Live Holdings:</span>
                          <span className="mono bold">{slice.currentPct.toFixed(1)}% ({formatCurrency(slice.currentVal)})</span>
                        </div>
                        <div className="comp-track">
                          <div 
                            className="comp-fill curr-fill" 
                            style={{ 
                              width: `${Math.min(100, slice.currentPct)}%`,
                              backgroundColor: slice.color 
                            }} 
                          />
                        </div>
                      </div>

                      {/* Target Bar */}
                      <div className="comp-bar-group">
                        <div className="comp-bar-labels">
                          <span>Target Rebalance:</span>
                          <span className="mono bold" style={{ color: slice.color }}>
                            {slice.targetPct.toFixed(1)}% ({formatCurrency(slice.targetVal)})
                          </span>
                        </div>
                        <div className="comp-track">
                          <div 
                            className="comp-fill tgt-fill" 
                            style={{ 
                              width: `${Math.min(100, slice.targetPct)}%`,
                              background: slice.gradient 
                            }} 
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── View 4: Multi-Vault Gravitational Drift Orbit ── */}
        {spectraView === 'orbit' && (
          <MultiVaultOrbit
            accounts={accounts}
            totalHoldingsValue={totalHoldingsValue}
            targetWeights={effectiveTargetWeights}
          />
        )}

        {/* ── Interactive Telemetry Inspector HUD Chip ── */}
        {inspectedAccount && (
          <div className="spectra-inspector-hud animated-fade-in">
            <div className="hud-top-strip">
              <div className="hud-vault-title">
                <AccountAvatar account={inspectedAccount} size={28} />
                <div>
                  <div className="hud-vault-line">
                    <strong>{inspectedAccount.label}</strong>
                    <span className="mono hud-user-id">{inspectedAccount.userId || inspectedAccount.id}</span>
                    {pinnedAccountId === inspectedAccount.id && (
                      <button type="button" className="hud-pinned-tag" onClick={() => setPinnedAccountId(null)} aria-label="Unpin account">
                        <Lock size={10} aria-hidden="true" /> Pinned
                      </button>
                    )}
                  </div>
                  <span className="hud-vault-sub">
                    {inspectedAccount.broker?.toUpperCase()} Institutional Vault
                  </span>
                </div>
              </div>

              {/* Direct Micro-Stepper Controls */}
              <div role="presentation" className="hud-controls-group" onClick={e => e.stopPropagation()}>
                <span className="hud-adjust-label">Calibrate Target:</span>
                <button type="button" className="hud-nudge-btn" onClick={() => handleNudge(inspectedAccount.id, -1.0)}>-1%</button>
                <button type="button" className="hud-nudge-btn" onClick={() => handleNudge(inspectedAccount.id, -0.5)}>-0.5%</button>
                <div className="hud-slider-wrap">
                  <input
                    type="range"
                    min="0.0"
                    max="100.0"
                    step="0.5"
                    value={effectiveTargetWeights[inspectedAccount.id] ?? (inspectedAccount.holdingsAllocationPct || 0)}
                    onChange={e => onTargetWeightChange(inspectedAccount.id, parseFloat(e.target.value))}
                    className="hud-range-slider"
                    style={{ accentColor: ACCOUNT_PALETTE[accounts.findIndex(a => a.id === inspectedAccount.id) % ACCOUNT_PALETTE.length] }}
                    aria-label={`Target percentage slider for ${inspectedAccount.label}`}
                  />
                  <span className="hud-slider-val mono">
                    {(effectiveTargetWeights[inspectedAccount.id] ?? (inspectedAccount.holdingsAllocationPct || 0)).toFixed(1)}%
                  </span>
                </div>
                <button type="button" className="hud-nudge-btn" onClick={() => handleNudge(inspectedAccount.id, +0.5)}>+0.5%</button>
                <button type="button" className="hud-nudge-btn" onClick={() => handleNudge(inspectedAccount.id, +1.0)}>+1%</button>
                <button 
                  type="button" 
                  className="hud-nudge-btn match-btn"
                  onClick={() => onTargetWeightChange(inspectedAccount.id, Number((inspectedAccount.holdingsAllocationPct || 0).toFixed(1)))}
                  title="Match current holding percentage"
                >
                  Match Live
                </button>
              </div>
            </div>

            {/* 4-Metric Synchronized Telemetry Grid */}
            <div className="hud-metrics-grid">
              {(() => {
                const curPct = inspectedAccount.holdingsAllocationPct !== undefined ? inspectedAccount.holdingsAllocationPct : 0;
                const tgtPct = effectiveTargetWeights[inspectedAccount.id] ?? curPct;
                const curVal = inspectedAccount.holdingsValue || 0;
                const tgtVal = (tgtPct / 100) * totalHoldingsValue;
                const delta = tgtVal - curVal;
                const drift = Number((tgtPct - curPct).toFixed(1));

                return (
                  <>
                    <div className="hud-metric-card">
                      <span className="hud-metric-label">Current Holdings</span>
                      <div className="hud-metric-val mono bold">{curPct.toFixed(1)}%</div>
                      <span className="hud-metric-sub mono">{formatCurrency(curVal)}</span>
                    </div>

                    <div className="hud-metric-card">
                      <span className="hud-metric-label">Target Rebalance</span>
                      <div className="hud-metric-val mono bold" style={{ color: 'var(--accent-cyan)' }}>{tgtPct.toFixed(1)}%</div>
                      <span className="hud-metric-sub mono">{formatCurrency(tgtVal)}</span>
                    </div>

                    <div className="hud-metric-card">
                      <span className="hud-metric-label">Net Weight Drift</span>
                      <div className={`hud-metric-val mono bold ${drift > 0.5 ? 'inflow-txt' : (drift < -0.5 ? 'trim-txt' : 'balanced-txt')}`}>
                        {drift > 0 ? `+${drift.toFixed(1)}%` : `${drift.toFixed(1)}%`}
                      </div>
                      <span className="hud-metric-sub">
                        {drift > 0.5 ? 'Inflow Target' : (drift < -0.5 ? 'Trim / Harvest' : 'Balanced')}
                      </span>
                    </div>

                    <div className="hud-metric-card">
                      <span className="hud-metric-label">Capital Turnover Needed</span>
                      <div className={`hud-metric-val mono bold ${delta > 500 ? 'inflow-txt' : (delta < -500 ? 'trim-txt' : '')}`}>
                        {delta > 0 ? `+${formatCurrency(delta)}` : formatCurrency(delta)}
                      </div>
                      <span className="hud-metric-sub">
                        {delta > 500 ? 'Buy / Capital Inflow' : (delta < -500 ? 'Trim / Reallocate' : 'Aligned within 0.5%')}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* ── Interactive Legend Row ── */}
        <div className="spectrum-legend-row">
          {accounts.map((acc, i) => {
            const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
            const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
            const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
            const isHovered = hoveredAccountId === acc.id;
            const isPinned = pinnedAccountId === acc.id;

            return (
              <div 
                key={`legend-${acc.id}`}
                className={`legend-item ${isHovered || isPinned ? 'active-legend' : ''}`}
                onMouseEnter={() => setHoveredAccountId(acc.id)}
                onMouseLeave={() => setHoveredAccountId(null)}
                onClick={() => setPinnedAccountId(pinnedAccountId === acc.id ? null : acc.id)}
                title={`Click to pin inspection focus on ${acc.label}`}
              >
                <span className="legend-dot" style={{ backgroundColor: color }} />
                <span className="legend-name">{acc.label}:</span>
                <strong className="mono">{currentPct.toFixed(1)}%</strong>
                <span className="legend-arrow">→</span>
                <strong className="mono" style={{ color: 'var(--text-primary)' }}>{targetPct.toFixed(1)}%</strong>
                {isPinned && <Lock size={10} color="var(--accent-cyan)" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Institutional Allocation Matrix Table ── */}
      <div className="rebalance-matrix-wrapper">
        <table className="rebalance-matrix-table" role="table" aria-label="Family Account Allocation Ledger">
          <thead>
            <tr>
              <th scope="col" style={{ width: '22%' }}>Vault Account</th>
              <th scope="col" style={{ width: '16%' }}>Current Holdings</th>
              <th scope="col" style={{ width: '32%' }}>Target Rebalance Weight</th>
              <th scope="col" style={{ width: '16%' }}>Projected Capital</th>
              <th scope="col" style={{ width: '14%' }}>Rebalance Drift</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc, i) => {
              const color = ACCOUNT_PALETTE[i % ACCOUNT_PALETTE.length];
              const currentPct = acc.holdingsAllocationPct !== undefined ? acc.holdingsAllocationPct : 0;
              const targetPct = effectiveTargetWeights[acc.id] ?? currentPct;
              const drift = Number((targetPct - currentPct).toFixed(1));
              const isOver = drift < -0.5;
              const isUnder = drift > 0.5;
              const currentVal = acc.holdingsValue || 0;
              const targetVal = (targetPct / 100) * totalHoldingsValue;
              const capitalDelta = targetVal - currentVal;
              const isHighlighted = hoveredAccountId === acc.id || pinnedAccountId === acc.id;

              return (
                <tr 
                  key={acc.id} 
                  className={`rebalance-matrix-row ${isHighlighted ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHoveredAccountId(acc.id)}
                  onMouseLeave={() => setHoveredAccountId(null)}
                  onClick={() => setPinnedAccountId(pinnedAccountId === acc.id ? null : acc.id)}
                >
                  {/* Vault Account Cell */}
                  <td>
                    <div className="matrix-vault-cell">
                      <div className="vault-color-accent-bar" style={{ backgroundColor: color }} />
                      <div className="vault-details">
                        <div className="vault-name-row">
                          <span className="vault-name">{acc.label}</span>
                          <AccountAvatar account={acc} size={20} />
                        </div>
                        <span className="vault-broker-sub">
                          {acc.broker?.toUpperCase()} · {acc.userId || acc.id}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Current Holdings & Weight */}
                  <td>
                    <div className="matrix-metric-primary">
                      {currentPct.toFixed(1)}%
                    </div>
                    <div className="matrix-metric-sub">
                      {formatCurrency(currentVal)}
                    </div>
                  </td>

                  {/* Interactive Target Modifier & Slider */}
                  <td>
                    <div role="presentation" className="matrix-target-controls" onClick={e => e.stopPropagation()}>
                      <input
                        type="range"
                        min="0.0"
                        max="100.0"
                        step="0.5"
                        value={targetPct}
                        onChange={e => onTargetWeightChange(acc.id, parseFloat(e.target.value))}
                        className="matrix-slider-track"
                        style={{ accentColor: color }}
                        aria-label={`Target allocation slider for ${acc.label}`}
                      />
                      <div className="matrix-input-group">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={targetPct}
                          onChange={e => onTargetWeightChange(acc.id, parseFloat(e.target.value))}
                          className="matrix-number-input"
                          style={{ borderColor: isHighlighted ? color : undefined }}
                          aria-label={`Target percentage for ${acc.label}`}
                        />
                        <span className="matrix-percent-unit">%</span>
                      </div>
                    </div>
                  </td>

                  {/* Projected Target Capital */}
                  <td>
                    <div className="matrix-metric-primary">
                      {formatCurrency(targetVal)}
                    </div>
                    <div className="matrix-metric-sub" style={{ 
                      color: capitalDelta > 500 ? 'var(--profit-green)' : (capitalDelta < -500 ? 'var(--accent-amber)' : 'var(--text-muted)')
                    }}>
                      {capitalDelta > 0 ? `+${formatCurrency(capitalDelta)}` : formatCurrency(capitalDelta)}
                    </div>
                  </td>

                  {/* Rebalance Drift Directive */}
                  <td>
                    {isUnder && (
                      <span className="drift-badge inflow" title="Capital inflow target required to achieve target weight">
                        <TrendingUp size={12} /> +{drift.toFixed(1)}% Inflow
                      </span>
                    )}
                    {isOver && (
                      <span className="drift-badge trim" title="Capital trim/harvest target to align with portfolio weight">
                        <TrendingDown size={12} /> {drift.toFixed(1)}% Trim
                      </span>
                    )}
                    {!isUnder && !isOver && (
                      <span className="drift-badge aligned" title="Vault weight is balanced within 0.5% threshold">
                        <CheckCircle2 size={12} /> Balanced
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* ── Summary Footer Strip ── */}
        <div className="matrix-summary-footer">
          <div className="summary-stat-item">
            <span className="summary-stat-label">Connected Vaults:</span>
            <span className="summary-stat-value">{accounts.length} Accounts</span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Total Portfolio Assets:</span>
            <span className="summary-stat-value highlight">{formatCurrency(totalHoldingsValue)}</span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Target Weight Sum:</span>
            <span className={`summary-stat-value ${isTargetSumValid ? 'green' : 'amber'}`}>
              {totalTargetSum.toFixed(1)}% / 100.0%
            </span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Inflow Needed:</span>
            <span className="summary-stat-value green">
              {formatCurrency(totalInflowCapital)}
            </span>
          </div>
          <div className="summary-stat-item">
            <span className="summary-stat-label">Harvest / Trim:</span>
            <span className="summary-stat-value amber">
              {formatCurrency(totalTrimCapital)}
            </span>
          </div>

          <div className="summary-stat-action">
            <button 
              type="button" 
              className="summary-rebalance-trigger-btn"
              onClick={handleOpenRebalancePlan}
              disabled={isGeneratingPlan || !isTargetSumValid}
              title="Review actionable rebalance order basket across all family vaults"
            >
              <TrendingUp size={13} />
              <span>Review Rebalance Orders</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Ledoit-Wolf HRP / NCO / Min-CVaR Holding Weight Optimizer ── */}
      <div className="rebalance-spectra-card" style={{ marginTop: '14px' }}>
        <div className="spectra-card-top">
          <div className="spectra-title-wrap">
            <span className="spectra-card-title">
              <Orbit size={15} color="var(--accent-cyan)" /> Quantitative Equity Weight Optimizer (Ledoit-Wolf Shrinkage)
            </span>
            <span className="spectra-badge-subtitle">
              1Y Live Equity Covariance · Ledoit-Wolf / RMT Marchenko–Pastur · HRP · NCO · Min-CVaR
            </span>
          </div>
          <div className="spectra-header-controls">
            <div className="spectra-view-switcher" role="group" aria-label="Covariance Estimator">
              {(['ledoit_wolf', 'rmt'] as const).map((cm) => (
                <button
                  key={cm}
                  type="button"
                  className={`spectra-view-btn ${quantCovMethod === cm ? 'active' : ''}`}
                  onClick={() => handleRunQuantOptimize(quantOptMethod, cm)}
                  disabled={quantOptLoading}
                >
                  {cm === 'ledoit_wolf' ? 'Ledoit-Wolf' : 'RMT λ+'}
                </button>
              ))}
            </div>
            <div className="spectra-view-switcher" role="group" aria-label="Optimization Method">
              {(['hrp', 'nco', 'cvar'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`spectra-view-btn ${quantOptMethod === m ? 'active' : ''}`}
                  onClick={() => handleRunQuantOptimize(m, quantCovMethod)}
                  disabled={quantOptLoading}
                >
                  {m === 'hrp' ? 'HRP' : m === 'nco' ? 'NCO' : 'Min-CVaR'}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="rebalance-btn rebalance-btn-primary"
              onClick={() => handleRunQuantOptimize(quantOptMethod, quantCovMethod)}
              disabled={quantOptLoading}
            >
              {quantOptLoading ? <Loader2 size={13} className="spinning" /> : <Scale size={13} />}
              <span>{quantOptLoading ? 'Optimizing...' : 'Optimize Weights'}</span>
            </button>
          </div>
        </div>

        {quantOptData?.comparison?.length > 0 ? (
          <div style={{ marginTop: '10px', overflowX: 'auto' }}>
            {quantOptData.signal_factors_count !== undefined && (
              <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <span>Covariance: <strong style={{ color: 'var(--accent-cyan)' }}>{(quantOptData.cov_method || quantCovMethod).toUpperCase()}</strong></span>
                <span>RMT Factors &gt; λ+ ({quantOptData.rmt_lambda_plus}): <strong>{quantOptData.signal_factors_count} signal / {quantOptData.noise_factors_count} noise</strong></span>
                <span>Ann. Vol: <strong>{quantOptData.portfolio_vol_annual_pct}%</strong> · Daily CVaR95: <strong>{quantOptData.cvar_95_daily_pct}%</strong></span>
              </div>
            )}
            <table className="rebalance-table mobile-card-table">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>CURRENT WEIGHT</th>
                  <th>OPTIMAL ({quantOptData.method?.toUpperCase() || quantOptMethod.toUpperCase()})</th>
                  <th>DELTA</th>
                  <th>RISK CONTRIB.</th>
                  <th>VAR. DRAG (-½σ²)</th>
                </tr>
              </thead>
              <tbody>
                {quantOptData.comparison.map((c: any) => (
                  <tr key={c.symbol}>
                    <td className="mono font-bold">{c.symbol}</td>
                    <td className="mono" data-label="Current Weight">{c.current_weight_pct}%</td>
                    <td className="mono text-cyan" data-label={`Optimal (${quantOptData.method?.toUpperCase() || quantOptMethod.toUpperCase()})`}>{c.optimal_weight_pct}%</td>
                    <td className={`mono ${c.delta_pct > 0 ? 'profit' : c.delta_pct < 0 ? 'loss' : ''}`} data-label="Delta">
                      {c.delta_pct > 0 ? `+${c.delta_pct}%` : `${c.delta_pct}%`}
                    </td>
                    <td className="mono" data-label="Risk Contrib.">{c.risk_contribution_pct}%</td>
                    <td className="mono" data-label="Var. Drag (-½σ²)" style={{ color: 'var(--accent-amber)' }}>
                      {c.variance_drag_pct !== undefined ? `-${c.variance_drag_pct}%/yr` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : quantOptData?.message ? (
          <div style={{ padding: '12px 4px', fontSize: '12px', color: 'var(--text-muted)' }}>
            {quantOptData.message}
          </div>
        ) : null}
      </div>

      {/* ── Rebalance Execution Modal ── */}
      <RebalanceExecutionModal
        isOpen={isRebalanceModalOpen}
        onClose={() => setIsRebalanceModalOpen(false)}
        plan={rebalancePlan}
        accounts={accounts}
        onSuccess={() => {
          onSaveTargets();
          onRebalanceComplete?.();
        }}
      />
    </section>
  );
};
