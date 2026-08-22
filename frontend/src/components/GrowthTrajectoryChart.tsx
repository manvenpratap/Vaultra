import React, { useState, useMemo, useRef } from 'react';
import {
  TrendingUp,
  Sparkles,
  Layers,
  Zap,
  Activity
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
  Filler,
  ScriptableContext
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useTheme } from '../context/ThemeContext';
import './GrowthTrajectoryChart.css';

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

export interface GrowthTrajectoryData {
  summary?: {
    total_current?: number;
    total_invested?: number;
    total_return_pct?: number;
    equity_current?: number;
    equity_invested?: number;
    mf_current?: number;
    mf_invested?: number;
    projected_corpus_12m?: number;
    projected_corpus_36m?: number;
    projected_corpus_60m?: number;
    monthly_sip_total?: number;
  };
  history?: Array<{
    month: number;
    date: string;
    equity: number;
    mutual_fund: number;
    total: number;
    invested: number;
  }>;
  sip_future?: Array<{
    month: number;
    date: string;
    projected_corpus: number;
    base_case: number;
    bull_case: number;
    bear_case: number;
  }>;
  sip_projections?: Array<any>;
}

interface GrowthTrajectoryChartProps {
  data: GrowthTrajectoryData | null;
  onOpenDrawer?: () => void;
}

type ViewMode = 'consolidated' | 'breakdown' | 'cone';
type ScenarioMode = 'all' | 'bull' | 'base' | 'bear';

export const GrowthTrajectoryChart: React.FC<GrowthTrajectoryChartProps> = ({
  data,
  onOpenDrawer
}) => {
  const chartRef = useRef<ChartJS<'line'>>(null);
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isBloomberg = theme === 'bloomberg';
  const isZen = theme === 'zen';

  // User Interactive States
  const [viewMode, setViewMode] = useState<ViewMode>('consolidated');
  const [scenarioMode, setScenarioMode] = useState<ScenarioMode>('all');
  const [extraSip, setExtraSip] = useState<number>(0);

  // Format Helper
  const formatINR = (val: number | undefined) => {
    if (val === undefined || isNaN(val)) return '₹0';
    return `₹${Math.round(val).toLocaleString('en-IN')}`;
  };

  const formatShortINR = (val: number) => {
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)} L`;
    return `₹${(val / 1000).toFixed(0)} K`;
  };

  const formatMonthYear = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  // Safe data extraction with fallbacks
  const summary = data?.summary || {};
  const currentAssets = summary.total_current || 1250000;
  const investedBasis = summary.total_invested || 1000000;
  const rawHistory = data?.history || [];
  const rawFuture = data?.sip_future || [];

  // Generate default historical points if empty
  const historyPoints = useMemo(() => {
    if (rawHistory.length > 0) return rawHistory;
    // Mock 12-month curve
    const pts = [];
    const base = investedBasis;
    const target = currentAssets;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const val = base + (target - base) * Math.pow(t, 1.2);
      pts.push({
        month: i + 1,
        date: `2025-${String(i + 1).padStart(2, '0')}-01`,
        equity: val * 0.65,
        mutual_fund: val * 0.35,
        total: val,
        invested: base * (0.85 + 0.15 * t)
      });
    }
    return pts;
  }, [rawHistory, currentAssets, investedBasis]);

  // Recalculate future points if extra SIP boost is applied
  const futurePoints = useMemo(() => {
    const baseSipMonthly = summary.monthly_sip_total || 25000;
    const totalMonthly = baseSipMonthly + extraSip;

    const baseRate = 0.12 / 12;
    const bullRate = 0.15 / 12;
    const bearRate = 0.08 / 12;

    let baseCorp = currentAssets;
    let bullCorp = currentAssets;
    let bearCorp = currentAssets;

    const monthsCount = rawFuture.length > 0 ? rawFuture.length : 12;
    const points = [];

    for (let m = 1; m <= monthsCount; m++) {
      baseCorp = baseCorp * (1 + baseRate) + totalMonthly;
      bullCorp = bullCorp * (1 + bullRate) + totalMonthly;
      bearCorp = bearCorp * (1 + bearRate) + totalMonthly;

      const dateStr = rawFuture[m - 1]?.date || `2026-${String(m).padStart(2, '0')}-15`;

      points.push({
        month: m,
        date: dateStr,
        projected_corpus: Math.round(baseCorp),
        base_case: Math.round(baseCorp),
        bull_case: Math.round(bullCorp),
        bear_case: Math.round(bearCorp)
      });
    }
    return points;
  }, [rawFuture, currentAssets, extraSip, summary.monthly_sip_total]);

  // Dynamic Multi-year milestones with extra SIP
  const dynamicMilestones = useMemo(() => {
    const totalMonthly = (summary.monthly_sip_total || 25000) + extraSip;
    const baseRate = 0.12 / 12;

    let corp12 = currentAssets;
    let corp36 = currentAssets;
    let corp60 = currentAssets;

    for (let m = 1; m <= 12; m++) corp12 = corp12 * (1 + baseRate) + totalMonthly;
    for (let m = 1; m <= 36; m++) corp36 = corp36 * (1 + baseRate) + totalMonthly;
    for (let m = 1; m <= 60; m++) corp60 = corp60 * (1 + baseRate) + totalMonthly;

    return {
      m12: Math.round(corp12),
      m36: Math.round(corp36),
      m60: Math.round(corp60)
    };
  }, [currentAssets, extraSip, summary.monthly_sip_total]);

  // Prepare chart series labels & data
  const { labels, datasets } = useMemo(() => {
    const histLabels = historyPoints.map(h => formatMonthYear(h.date));
    const futureLabels = futurePoints.map(f => formatMonthYear(f.date));
    const combinedLabels = [...histLabels, ...futureLabels];

    const histCount = historyPoints.length;
    const lastHistIndex = histCount - 1;
    const lastHistVal = historyPoints[lastHistIndex]?.total || currentAssets;

    const nullPadding = new Array(lastHistIndex).fill(null);

    const ds: any[] = [];

    // ─────────────────────────────────────────────────────────────
    // 1. CONSOLIDATED MODE (Default Vibrant Trajectory)
    // ─────────────────────────────────────────────────────────────
    if (viewMode === 'consolidated') {
      // Historical Total Line with Glowing Cyan-to-Blue Gradient Area
      ds.push({
        label: 'Historical Asset Growth',
        data: [...historyPoints.map(h => h.total), ...new Array(futurePoints.length).fill(null)],
        borderColor: '#00f5d4',
        borderWidth: 3,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, 'rgba(0, 245, 212, 0.45)');
          gradient.addColorStop(0.5, 'rgba(59, 130, 246, 0.15)');
          gradient.addColorStop(1, 'rgba(15, 23, 42, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.38,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 6 : 0),
        pointHoverRadius: 7,
        pointBackgroundColor: '#00f5d4',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        order: 2
      });

      // Bull Case (+15% CAGR)
      if (scenarioMode === 'all' || scenarioMode === 'bull') {
        ds.push({
          label: 'Bull Case (+15% CAGR)',
          data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.bull_case)],
          borderColor: '#10b981',
          borderWidth: 2.5,
          borderDash: [5, 4],
          backgroundColor: (context: ScriptableContext<'line'>) => {
            const ctx = context.chart.ctx;
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, 'rgba(16, 185, 129, 0.2)');
            gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');
            return gradient;
          },
          fill: scenarioMode === 'bull',
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: '#10b981',
          order: 3
        });
      }

      // Base Case (+12% CAGR)
      if (scenarioMode === 'all' || scenarioMode === 'base') {
        ds.push({
          label: 'Base Case (+12% CAGR)',
          data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.base_case)],
          borderColor: '#818cf8',
          borderWidth: 2.5,
          borderDash: [6, 4],
          backgroundColor: (context: ScriptableContext<'line'>) => {
            const ctx = context.chart.ctx;
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, 'rgba(129, 140, 248, 0.25)');
            gradient.addColorStop(1, 'rgba(129, 140, 248, 0)');
            return gradient;
          },
          fill: scenarioMode === 'base',
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: '#818cf8',
          order: 4
        });
      }

      // Defensive Case (+8% CAGR)
      if (scenarioMode === 'all' || scenarioMode === 'bear') {
        ds.push({
          label: 'Defensive Case (+8% CAGR)',
          data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.bear_case)],
          borderColor: '#f59e0b',
          borderWidth: 2,
          borderDash: [3, 3],
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 6,
          pointBackgroundColor: '#f59e0b',
          order: 5
        });
      }
    }

    // ─────────────────────────────────────────────────────────────
    // 2. ASSET BREAKDOWN MODE (Equity vs Mutual Funds vs Invested)
    // ─────────────────────────────────────────────────────────────
    else if (viewMode === 'breakdown') {
      // Equity Holdings (Emerald Glow)
      ds.push({
        label: 'Direct Equity Portfolio',
        data: [...historyPoints.map(h => h.equity), ...new Array(futurePoints.length).fill(null)],
        borderColor: '#10b981',
        borderWidth: 2.5,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
          gradient.addColorStop(1, 'rgba(16, 185, 129, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 5 : 0),
        pointHoverRadius: 6,
        pointBackgroundColor: '#10b981',
        order: 1
      });

      // Mutual Funds (Electric Violet)
      ds.push({
        label: 'Mutual Funds Folios',
        data: [...historyPoints.map(h => h.mutual_fund), ...new Array(futurePoints.length).fill(null)],
        borderColor: '#c084fc',
        borderWidth: 2.5,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, 'rgba(192, 132, 252, 0.3)');
          gradient.addColorStop(1, 'rgba(192, 132, 252, 0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 5 : 0),
        pointHoverRadius: 6,
        pointBackgroundColor: '#c084fc',
        order: 2
      });

      // Invested Capital Baseline (Slate)
      ds.push({
        label: 'Total Invested Capital (Cost Basis)',
        data: [...historyPoints.map(h => h.invested), ...new Array(futurePoints.length).fill(null)],
        borderColor: '#64748b',
        borderWidth: 2,
        borderDash: [4, 4],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.2,
        pointRadius: 0,
        order: 3
      });

      // Future Base Projection
      ds.push({
        label: 'Future Combined SIP Projection',
        data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.base_case)],
        borderColor: '#00f5d4',
        borderWidth: 2,
        borderDash: [5, 5],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 4
      });
    }

    // ─────────────────────────────────────────────────────────────
    // 3. CONFIDENCE CONE MODE (Probabilistic Wealth Range)
    // ─────────────────────────────────────────────────────────────
    else if (viewMode === 'cone') {
      // Historical Line
      ds.push({
        label: 'Historical Wealth Path',
        data: [...historyPoints.map(h => h.total), ...new Array(futurePoints.length).fill(null)],
        borderColor: '#00f5d4',
        borderWidth: 3,
        backgroundColor: 'rgba(0, 245, 212, 0.15)',
        fill: true,
        tension: 0.38,
        pointRadius: (ctx: any) => (ctx.dataIndex === lastHistIndex ? 6 : 0),
        order: 1
      });

      // Upper Bound (Bull +15%)
      ds.push({
        label: 'Optimistic Bound (+15%)',
        data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.bull_case)],
        borderColor: '#00f5d4',
        borderWidth: 2,
        backgroundColor: (context: ScriptableContext<'line'>) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, 'rgba(0, 245, 212, 0.35)');
          gradient.addColorStop(0.5, 'rgba(139, 92, 246, 0.2)');
          gradient.addColorStop(1, 'rgba(245, 158, 11, 0.05)');
          return gradient;
        },
        fill: '+1', // Fill down to the next dataset (Defensive)
        tension: 0.35,
        pointRadius: 0,
        order: 2
      });

      // Lower Bound (Defensive +8%)
      ds.push({
        label: 'Defensive Bound (+8%)',
        data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.bear_case)],
        borderColor: '#f59e0b',
        borderWidth: 2,
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 3
      });

      // Median / Base (+12%)
      ds.push({
        label: 'Expected Median (+12%)',
        data: [...nullPadding, lastHistVal, ...futurePoints.map(f => f.base_case)],
        borderColor: '#ffffff',
        borderWidth: 2.5,
        borderDash: [6, 4],
        backgroundColor: 'transparent',
        fill: false,
        tension: 0.35,
        pointRadius: 0,
        order: 4
      });
    }

    return { labels: combinedLabels, datasets: ds };
  }, [viewMode, scenarioMode, historyPoints, futurePoints, currentAssets]);

  // Chart Options & Animations
  const chartOptions: any = useMemo(() => {
    const gridColor = isLight
      ? 'rgba(15, 23, 42, 0.07)'
      : isBloomberg
      ? 'rgba(255, 183, 3, 0.12)'
      : isZen
      ? 'rgba(99, 102, 241, 0.1)'
      : 'rgba(255, 255, 255, 0.04)';

    const tickColor = isLight
      ? '#475569'
      : isBloomberg
      ? '#ffb703'
      : isZen
      ? '#94a3b8'
      : '#94a3b8';

    const tooltipBg = isLight
      ? 'rgba(255, 255, 255, 0.98)'
      : isBloomberg
      ? 'rgba(10, 12, 16, 0.98)'
      : isZen
      ? 'rgba(16, 28, 54, 0.96)'
      : 'rgba(10, 15, 30, 0.95)';

    const tooltipTitle = isLight
      ? '#0f172a'
      : isBloomberg
      ? '#ffc107'
      : '#f8fafc';

    const tooltipBody = isLight
      ? '#334155'
      : isBloomberg
      ? '#ffb703'
      : '#e2e8f0';

    const tooltipBorder = isLight
      ? 'rgba(37, 99, 235, 0.25)'
      : isBloomberg
      ? '#ffb703'
      : isZen
      ? 'rgba(99, 102, 241, 0.4)'
      : 'rgba(0, 245, 212, 0.3)';

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 900,
        easing: 'easeInOutQuart'
      },
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          display: false // We use a custom, high-fidelity interactive HTML legend
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: tooltipTitle,
          titleFont: { family: isBloomberg ? 'IBM Plex Mono' : 'Plus Jakarta Sans', size: 12, weight: 'bold' },
          bodyColor: tooltipBody,
          bodyFont: { family: isBloomberg ? 'IBM Plex Mono' : 'JetBrains Mono', size: 12 },
          borderColor: tooltipBorder,
          borderWidth: 1,
          padding: 14,
          cornerRadius: isBloomberg ? 0 : (isZen ? 12 : 10),
          boxPadding: 6,
          usePointStyle: true,
          callbacks: {
            title: (items: any) => {
              if (!items.length) return '';
              const label = items[0].label;
              const isFuture = items[0].dataIndex >= historyPoints.length;
              return `${label}  ${isFuture ? '🔮 [FORWARD PROJECTION]' : '📊 [REALIZED VALUATION]'}`;
            },
            label: (ctx: any) => {
              const val = ctx.parsed.y;
              if (val === null || val === undefined) return null;
              const formatted = new Intl.NumberFormat('en-IN', {
                style: 'currency',
                currency: 'INR',
                maximumFractionDigits: 0
              }).format(val);
              return `  ${ctx.dataset.label}: ${formatted}`;
            },
            afterBody: (items: any) => {
              if (!items.length) return [];
              const primaryVal = items[0].parsed.y;
              if (!primaryVal) return [];

              const delta = primaryVal - currentAssets;
              const deltaPct = ((delta / currentAssets) * 100).toFixed(1);
              const sign = delta >= 0 ? '+' : '';

              if (items[0].dataIndex >= historyPoints.length) {
                return [
                  `───────────────────────────`,
                  `📈 Gain vs Today: ${sign}₹${Math.abs(Math.round(delta)).toLocaleString('en-IN')} (${sign}${deltaPct}%)`
                ];
              }
              return [];
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            color: gridColor,
            drawTicks: false
          },
          ticks: {
            color: tickColor,
            font: { family: isBloomberg ? 'IBM Plex Mono' : 'Plus Jakarta Sans', size: 10 },
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 11
          }
        },
        y: {
          grid: {
            color: gridColor,
            drawTicks: false
          },
          ticks: {
            color: tickColor,
            font: { family: isBloomberg ? 'IBM Plex Mono' : 'JetBrains Mono', size: 10 },
            callback: (val: any) => formatShortINR(Number(val))
          }
        }
      }
    };
  }, [historyPoints.length, currentAssets, isLight, isBloomberg, isZen]);

  return (
    <div
      className="trajectory-container clickable-risk-card"
      onClick={onOpenDrawer}
      title="Click to view detailed monthly trajectory audit table"
    >
      {/* Ambient Pulsing Neon Auras */}
      <div className="trajectory-ambient-glow" />
      <div className="trajectory-ambient-glow-2" />

      {/* Header Deck */}
      <div className="trajectory-header">
        <div className="trajectory-title-wrap">
          <h3>
            <Activity size={18} color="#00f5d4" />
            Growth Trajectory & Multi-Scenario Forecast
            <span className="trajectory-badge-live">LIVE MATRIX</span>
          </h3>
          <div className="trajectory-subtitle">
            Continuous compound projection engine modeling historical NAVs and multi-tier forward milestones
          </div>
        </div>

        {/* View Mode & Scenario Switcher Controls */}
        <div className="trajectory-controls" onClick={e => e.stopPropagation()}>
          {/* Visual Mode Selector */}
          <div className="control-group">
            <button
              className={`control-btn ${viewMode === 'consolidated' ? 'active-all' : ''}`}
              onClick={() => setViewMode('consolidated')}
              title="Consolidated multi-scenario growth trajectory"
            >
              <TrendingUp size={12} /> Trajectory
            </button>
            <button
              className={`control-btn ${viewMode === 'breakdown' ? 'active-breakdown' : ''}`}
              onClick={() => setViewMode('breakdown')}
              title="Split by Direct Equities vs Mutual Funds folios"
            >
              <Layers size={12} /> Asset Split
            </button>
            <button
              className={`control-btn ${viewMode === 'cone' ? 'active-cone' : ''}`}
              onClick={() => setViewMode('cone')}
              title="Probabilistic uncertainty wealth cone"
            >
              <Sparkles size={12} /> Wealth Cone
            </button>
          </div>

          {/* Scenario Filter (Only in consolidated mode) */}
          {viewMode === 'consolidated' && (
            <div className="control-group">
              {[
                { id: 'all', label: 'All', cls: 'active-all' },
                { id: 'bull', label: '+15% Bull', cls: 'active-bull' },
                { id: 'base', label: '+12% Base', cls: 'active-base' },
                { id: 'bear', label: '+8% Def', cls: 'active-bear' }
              ].map(sc => (
                <button
                  key={sc.id}
                  className={`control-btn ${scenarioMode === sc.id ? sc.cls : ''}`}
                  onClick={() => setScenarioMode(sc.id as any)}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI Milestone Cards Deck */}
      <div className="trajectory-kpi-deck">
        {/* Anchor: Current Valuation */}
        <div className="kpi-milestone-card kpi-card-anchor">
          <div className="kpi-card-header">
            <span className="kpi-card-title">Live Valuation</span>
            <span className="kpi-card-tag">TODAY</span>
          </div>
          <div className="kpi-card-value mono">{formatINR(currentAssets)}</div>
          <div className="kpi-card-subtext">
            Invested: <span className="mono">{formatShortINR(investedBasis)}</span>
          </div>
        </div>

        {/* 1-Year Milestone Target */}
        <div className="kpi-milestone-card kpi-card-12m">
          <div className="kpi-card-header">
            <span className="kpi-card-title">12M Target (+12%)</span>
            <span className="kpi-card-tag">1-YEAR</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: '#c084fc' }}>
            {formatINR(dynamicMilestones.m12)}
          </div>
          <div className="kpi-card-subtext">
            Gain: <span className="kpi-gain-positive">+{formatShortINR(dynamicMilestones.m12 - currentAssets)}</span>
          </div>
        </div>

        {/* 3-Year Milestone Target */}
        <div className="kpi-milestone-card kpi-card-36m">
          <div className="kpi-card-header">
            <span className="kpi-card-title">36M Milestone</span>
            <span className="kpi-card-tag">3-YEARS</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: '#10b981' }}>
            {formatINR(dynamicMilestones.m36)}
          </div>
          <div className="kpi-card-subtext">
            Multiplier: <span className="kpi-gain-positive">{(dynamicMilestones.m36 / currentAssets).toFixed(2)}x</span>
          </div>
        </div>

        {/* 5-Year Target Corpus */}
        <div className="kpi-milestone-card kpi-card-60m">
          <div className="kpi-card-header">
            <span className="kpi-card-title">60M Target</span>
            <span className="kpi-card-tag">5-YEARS</span>
          </div>
          <div className="kpi-card-value mono" style={{ color: '#fbbf24' }}>
            {formatINR(dynamicMilestones.m60)}
          </div>
          <div className="kpi-card-subtext">
            Corpus: <span className="mono" style={{ color: '#fbbf24' }}>{formatShortINR(dynamicMilestones.m60)}</span>
          </div>
        </div>
      </div>

      {/* Interactive What-If SIP Booster Simulation Bar */}
      <div className="sip-booster-bar" onClick={e => e.stopPropagation()}>
        <div className="sip-booster-label">
          <Zap size={14} className="sip-booster-icon" />
          <span>Interactive SIP Booster Simulator:</span>
          <span style={{ fontSize: 10, color: '#94a3b8' }}>
            (Simulate portfolio curve by stepping up monthly investments)
          </span>
        </div>
        <div className="sip-booster-pills">
          {[
            { label: 'Current SIP', boost: 0 },
            { label: '+₹5k/mo', boost: 5000 },
            { label: '+₹10k/mo', boost: 10000 },
            { label: '+₹25k/mo', boost: 25000 },
            { label: '+₹50k/mo', boost: 50000 }
          ].map(b => (
            <button
              key={b.boost}
              className={`sip-boost-pill ${extraSip === b.boost ? 'active' : ''}`}
              onClick={() => setExtraSip(b.boost)}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stage: Chart.js Line Chart */}
      <div className="chart-canvas-stage">
        <Line ref={chartRef} data={{ labels, datasets }} options={chartOptions} />
      </div>

      {/* High-Fidelity Custom Legend */}
      <div className="trajectory-custom-legend">
        {viewMode === 'consolidated' && (
          <>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#00f5d4' }} />
              <span>Historical Fact</span>
            </div>
            {(scenarioMode === 'all' || scenarioMode === 'bull') && (
              <div className="legend-item">
                <span className="legend-line-dashed" style={{ borderColor: '#10b981' }} />
                <span>Bull Scenario (+15% CAGR)</span>
              </div>
            )}
            {(scenarioMode === 'all' || scenarioMode === 'base') && (
              <div className="legend-item">
                <span className="legend-line-dashed" style={{ borderColor: '#818cf8' }} />
                <span>Base Scenario (+12% CAGR)</span>
              </div>
            )}
            {(scenarioMode === 'all' || scenarioMode === 'bear') && (
              <div className="legend-item">
                <span className="legend-line-dashed" style={{ borderColor: '#f59e0b' }} />
                <span>Defensive (+8% CAGR)</span>
              </div>
            )}
          </>
        )}

        {viewMode === 'breakdown' && (
          <>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#10b981' }} />
              <span>Direct Equities</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#c084fc' }} />
              <span>Mutual Funds Folios</span>
            </div>
            <div className="legend-item">
              <span className="legend-line-dashed" style={{ borderColor: '#64748b' }} />
              <span>Invested Capital Baseline</span>
            </div>
            <div className="legend-item">
              <span className="legend-line-dashed" style={{ borderColor: '#00f5d4' }} />
              <span>Future SIP Projection</span>
            </div>
          </>
        )}

        {viewMode === 'cone' && (
          <>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: '#00f5d4' }} />
              <span>Historical Realized</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ background: 'rgba(0, 245, 212, 0.4)' }} />
              <span>Probabilistic Wealth Envelope (+8% to +15%)</span>
            </div>
            <div className="legend-item">
              <span className="legend-line-dashed" style={{ borderColor: '#ffffff' }} />
              <span>Expected Median (+12%)</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
