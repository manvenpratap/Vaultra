import React, { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import {
  X,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Check,
  Calendar,
  Clock,
  Repeat,
  Layers,
  Zap,
  TrendingUp
} from 'lucide-react';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatters';
import { onButtonKeyDown } from '../../utils/a11y';
import {
  scanRegularDirectPlans,
  executeRegularDirectSwitch,
  scanRegularDirectSIPs,
  executeRegularDirectSIPSweep,
  fetchRegularDirectTaxPairing,
  executePairedDirectSwitch,
  fetchSwitchReconciliationScorecard,
  verifySwitchBatchSettlement,
  RegularDirectScanResult,
  RegularDirectPlanItem,
  RegularDirectSIPScanResult,
  RegularDirectSIPItem,
  RegularDirectTaxPairingResult,
  SwitchReconciliationScorecard
} from '../../utils/api';
import './RegularToDirectSwitchModal.css';

export interface RegularToDirectSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchSuccess?: () => void;
  accountId?: string;
}

interface ExpenseDragPoint {
  year: number;
  directValue: number;
  regularValue: number;
  cumulativeSavings: number;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 230;
const CHART_MARGIN = { top: 20, right: 20, bottom: 28, left: 64 };
const INNER_WIDTH = CHART_WIDTH - CHART_MARGIN.left - CHART_MARGIN.right;
const INNER_HEIGHT = CHART_HEIGHT - CHART_MARGIN.top - CHART_MARGIN.bottom;
const X_TICKS = [1, 3, 5, 7, 10, 12, 15];
const BENCHMARK_DIRECT_CAGR = 0.12;

const ExpenseDragAreaChart: React.FC<{ plans: RegularDirectPlanItem[] }> = ({ plans }) => {
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const projection = useMemo(() => {
    if (!plans || plans.length === 0) return null;

    const corpus = plans.reduce((sum, p) => sum + (Number(p.current_value) || 0), 0);
    const invested = plans.reduce((sum, p) => sum + (Number(p.invested_amount) || 0), 0);
    const annualSavings = plans.reduce((sum, p) => sum + (Number(p.annual_commission_savings) || 0), 0);
    const exitLoad = plans.reduce((sum, p) => sum + (Number(p.exit_load_amount) || 0), 0);

    if (corpus <= 0 || annualSavings <= 0) return null;

    const terDragRate = annualSavings / corpus;
    const directRate = BENCHMARK_DIRECT_CAGR;
    const regularRate = Math.max(0, directRate - terDragRate);
    const netDirectStart = Math.max(0, corpus - exitLoad);

    const points: ExpenseDragPoint[] = Array.from({ length: 15 }, (_, idx) => {
      const year = idx + 1;
      const directValue = netDirectStart * Math.pow(1 + directRate, year);
      const regularValue = corpus * Math.pow(1 + regularRate, year);
      return {
        year,
        directValue,
        regularValue,
        cumulativeSavings: directValue - regularValue
      };
    });

    let breakevenYear: number | null = null;
    if (exitLoad <= 0) {
      breakevenYear = 0;
    } else if (netDirectStart > 0 && directRate > regularRate) {
      breakevenYear =
        Math.log(corpus / netDirectStart) / Math.log((1 + directRate) / (1 + regularRate));
    }

    const xScale = d3.scaleLinear().domain([1, 15]).range([0, INNER_WIDTH]);
    const minVal = d3.min(points, d => Math.min(d.directValue, d.regularValue)) ?? 0;
    const maxVal = d3.max(points, d => Math.max(d.directValue, d.regularValue)) ?? corpus;
    const yScale = d3
      .scaleLinear()
      .domain([minVal * 0.94, maxVal * 1.04])
      .nice()
      .range([INNER_HEIGHT, 0]);

    const directArea = d3
      .area<ExpenseDragPoint>()
      .x(d => xScale(d.year))
      .y0(INNER_HEIGHT)
      .y1(d => yScale(d.directValue))
      .curve(d3.curveMonotoneX);

    const regularArea = d3
      .area<ExpenseDragPoint>()
      .x(d => xScale(d.year))
      .y0(INNER_HEIGHT)
      .y1(d => yScale(d.regularValue))
      .curve(d3.curveMonotoneX);

    const directLine = d3
      .line<ExpenseDragPoint>()
      .x(d => xScale(d.year))
      .y(d => yScale(d.directValue))
      .curve(d3.curveMonotoneX);

    const regularLine = d3
      .line<ExpenseDragPoint>()
      .x(d => xScale(d.year))
      .y(d => yScale(d.regularValue))
      .curve(d3.curveMonotoneX);

    return {
      corpus,
      invested,
      terDragRate,
      exitLoad,
      breakevenYear,
      points,
      xScale,
      yScale,
      yTicks: yScale.ticks(4),
      directAreaPath: directArea(points) || '',
      regularAreaPath: regularArea(points) || '',
      directLinePath: directLine(points) || '',
      regularLinePath: regularLine(points) || ''
    };
  }, [plans]);

  if (!projection) {
    return (
      <div className="expense-drag-card">
        <div className="expense-drag-header">
          <div className="expense-drag-title-group">
            <TrendingUp size={15} color="var(--accent-cyan)" />
            <span className="expense-drag-title">Regular vs Direct Expense Drag (1Y–15Y)</span>
          </div>
        </div>
        <div className="expense-drag-empty">
          <TrendingUp size={22} color="var(--text-muted)" />
          <span>Select one or more switchable regular schemes below to project 1Y–15Y TER compounding loss.</span>
        </div>
      </div>
    );
  }

  const hoveredPoint =
    hoveredYear !== null
      ? projection.points.find(p => p.year === hoveredYear) ?? null
      : null;
  const lastPoint = projection.points[projection.points.length - 1];

  const breakevenDisplayYear =
    projection.breakevenYear !== null
      ? projection.breakevenYear <= 0
        ? 1
        : Math.min(15, Math.max(1, projection.breakevenYear))
      : null;

  const breakevenLabel =
    projection.breakevenYear === null
      ? null
      : projection.breakevenYear <= 0
        ? '0% Load · Immediate Breakeven'
        : projection.breakevenYear < 1
          ? `Exit-Load Breakeven ~${Math.max(1, Math.round(projection.breakevenYear * 12))}m`
          : `Exit-Load Breakeven ~${projection.breakevenYear.toFixed(1)}Y`;

  const handleMouseMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * INNER_WIDTH;
    const year = Math.min(15, Math.max(1, Math.round(projection.xScale.invert(relX))));
    setHoveredYear(year);
  };

  return (
    <div className="expense-drag-card">
      <div className="expense-drag-header">
        <div className="expense-drag-title-group">
          <TrendingUp size={15} color="var(--profit-green)" />
          <span className="expense-drag-title">Regular vs Direct Expense Drag (1Y–15Y)</span>
          <span className="expense-drag-meta mono">
            -{(projection.terDragRate * 100).toFixed(2)}% p.a. TER Drag &middot; Corpus {formatCompactCurrency(projection.corpus)}
            {projection.invested > 0 ? ` (Invested ${formatCompactCurrency(projection.invested)})` : ''}
          </span>
        </div>
        <div className="expense-drag-legend mono">
          <span className="expense-legend-item">
            <span className="expense-legend-dot direct" />
            Direct
          </span>
          <span className="expense-legend-item">
            <span className="expense-legend-dot regular" />
            Regular
          </span>
          <span className="expense-drag-net-badge">
            15Y TER Saved: +{formatCompactCurrency(lastPoint.cumulativeSavings)}
          </span>
        </div>
      </div>

      <div className="expense-drag-chart-wrap">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="expense-drag-svg"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Regular vs Direct 1 to 15 year TER compounding drag area chart"
        >
          <defs>
            <linearGradient id="directDragAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--profit-green, #10b981)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--profit-green, #10b981)" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="regularDragAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-amber, #f59e0b)" stopOpacity={0.2} />
              <stop offset="100%" stopColor="var(--accent-amber, #f59e0b)" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <g transform={`translate(${CHART_MARGIN.left}, ${CHART_MARGIN.top})`}>
            {/* Horizontal gridlines + Y-axis labels */}
            {projection.yTicks.map(tick => {
              const y = projection.yScale(tick);
              return (
                <g key={tick}>
                  <line
                    x1={0}
                    x2={INNER_WIDTH}
                    y1={y}
                    y2={y}
                    className="expense-grid-line"
                  />
                  <text
                    x={-10}
                    y={y + 4}
                    textAnchor="end"
                    className="expense-axis-label mono"
                  >
                    {formatCompactCurrency(tick)}
                  </text>
                </g>
              );
            })}

            {/* X-axis baseline + year ticks */}
            <line
              x1={0}
              x2={INNER_WIDTH}
              y1={INNER_HEIGHT}
              y2={INNER_HEIGHT}
              className="expense-axis-baseline"
            />
            {X_TICKS.map(yr => {
              const x = projection.xScale(yr);
              return (
                <text
                  key={yr}
                  x={x}
                  y={INNER_HEIGHT + 18}
                  textAnchor="middle"
                  className="expense-axis-label mono"
                >
                  {yr}Y
                </text>
              );
            })}

            {/* Dual Areas */}
            <path d={projection.directAreaPath} fill="url(#directDragAreaGrad)" />
            <path d={projection.regularAreaPath} fill="url(#regularDragAreaGrad)" />

            {/* Dual Lines */}
            <path
              d={projection.regularLinePath}
              fill="none"
              stroke="var(--accent-amber, #f59e0b)"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
            <path
              d={projection.directLinePath}
              fill="none"
              stroke="var(--profit-green, #10b981)"
              strokeWidth={2.5}
            />

            {/* Exit-Load Breakeven Vertical Marker */}
            {breakevenDisplayYear !== null && breakevenLabel && (
              <g>
                <line
                  x1={projection.xScale(breakevenDisplayYear)}
                  x2={projection.xScale(breakevenDisplayYear)}
                  y1={0}
                  y2={INNER_HEIGHT}
                  stroke={
                    projection.breakevenYear === 0
                      ? 'var(--profit-green, #10b981)'
                      : 'var(--accent-cyan, #06b6d4)'
                  }
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
                <text
                  x={Math.min(
                    INNER_WIDTH - 4,
                    Math.max(4, projection.xScale(breakevenDisplayYear) + (breakevenDisplayYear > 11 ? -6 : 6))
                  )}
                  y={10}
                  textAnchor={breakevenDisplayYear > 11 ? 'end' : 'start'}
                  className="expense-breakeven-label mono"
                  fill={
                    projection.breakevenYear === 0
                      ? 'var(--profit-green, #10b981)'
                      : 'var(--accent-cyan, #06b6d4)'
                  }
                >
                  {breakevenLabel}
                </text>
              </g>
            )}

            {/* Interactive Hover Crosshair */}
            {hoveredPoint && (
              <g pointerEvents="none">
                <line
                  x1={projection.xScale(hoveredPoint.year)}
                  x2={projection.xScale(hoveredPoint.year)}
                  y1={0}
                  y2={INNER_HEIGHT}
                  className="expense-crosshair-line"
                />
                <circle
                  cx={projection.xScale(hoveredPoint.year)}
                  cy={projection.yScale(hoveredPoint.directValue)}
                  r={4.5}
                  fill="var(--profit-green, #10b981)"
                  stroke="var(--bg-card, #0d1117)"
                  strokeWidth={1.5}
                />
                <circle
                  cx={projection.xScale(hoveredPoint.year)}
                  cy={projection.yScale(hoveredPoint.regularValue)}
                  r={4}
                  fill="var(--accent-amber, #f59e0b)"
                  stroke="var(--bg-card, #0d1117)"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Hover Capture Overlay */}
            <rect
              x={0}
              y={0}
              width={INNER_WIDTH}
              height={INNER_HEIGHT}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setHoveredYear(null)}
            />
          </g>
        </svg>

        {hoveredPoint && (
          <div
            className={`expense-drag-tooltip mono ${hoveredPoint.year > 10 ? 'align-left' : 'align-right'}`}
            style={{
              left: `${((CHART_MARGIN.left + projection.xScale(hoveredPoint.year)) / CHART_WIDTH) * 100}%`
            }}
          >
            <div className="expense-tooltip-year">Year {hoveredPoint.year} ({hoveredPoint.year}Y)</div>
            <div className="expense-tooltip-row">
              <span className="expense-tooltip-label">Direct Value</span>
              <span className="expense-tooltip-val direct">{formatCurrency(hoveredPoint.directValue, 0)}</span>
            </div>
            <div className="expense-tooltip-row">
              <span className="expense-tooltip-label">Regular Value</span>
              <span className="expense-tooltip-val regular">{formatCurrency(hoveredPoint.regularValue, 0)}</span>
            </div>
            <div className="expense-tooltip-divider" />
            <div className="expense-tooltip-row">
              <span className="expense-tooltip-label">Cumulative TER Savings</span>
              <span
                className={`expense-tooltip-val ${hoveredPoint.cumulativeSavings >= 0 ? 'direct' : 'loss'}`}
              >
                {hoveredPoint.cumulativeSavings >= 0 ? '+' : ''}
                {formatCurrency(hoveredPoint.cumulativeSavings, 0)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const RegularToDirectSwitchModal: React.FC<RegularToDirectSwitchModalProps> = ({
  isOpen,
  onClose,
  onSwitchSuccess,
  accountId = 'ALL'
}) => {
  const [activeMode, setActiveMode] = useState<'HOLDINGS' | 'SIPS' | 'RECONCILIATION'>('HOLDINGS');
  
  // Holdings state
  const [loadingScan, setLoadingScan] = useState(false);
  const [scanResult, setScanResult] = useState<RegularDirectScanResult | null>(null);
  const [selectedTranche, setSelectedTranche] = useState<1 | 2 | 3>(1);
  const [selectedFolios, setSelectedFolios] = useState<Set<string>>(new Set());
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);

  // Tax-Loss Harvesting Pairing state
  const [taxPairingResult, setTaxPairingResult] = useState<RegularDirectTaxPairingResult | null>(null);
  const [enableLossPairing, setEnableLossPairing] = useState<boolean>(true);

  // SIP Mandate state
  const [loadingSips, setLoadingSips] = useState(false);
  const [sipScanResult, setSipScanResult] = useState<RegularDirectSIPScanResult | null>(null);
  const [selectedSips, setSelectedSips] = useState<Set<string>>(new Set());
  const [isExecutingSips, setIsExecutingSips] = useState(false);
  const [sipExecutionResult, setSipExecutionResult] = useState<any | null>(null);

  // Post-Switch Settlement & Reconciliation state
  const [reconciliationScorecard, setReconciliationScorecard] = useState<SwitchReconciliationScorecard | null>(null);
  const [loadingReconciliation, setLoadingReconciliation] = useState(false);
  const [verifyingBatchId, setVerifyingBatchId] = useState<string | null>(null);
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = () => {
    setExecutionResult(null);
    setSipExecutionResult(null);
    setErrorMsg(null);
    setSelectedFolios(new Set());
    setSelectedSips(new Set());
    setLoadingScan(true);
    setLoadingSips(true);
    setLoadingReconciliation(true);

    // Parallel fetch: holdings scan, active SIPs scan, tax-loss harvesting pairing, and reconciliation ledger
    Promise.all([
      scanRegularDirectPlans(accountId),
      scanRegularDirectSIPs(accountId),
      fetchRegularDirectTaxPairing(accountId),
      fetchSwitchReconciliationScorecard(accountId)
    ])
      .then(([holdingsRes, sipsRes, pairingRes, reconRes]) => {
        setScanResult(holdingsRes);
        setSipScanResult(sipsRes);
        setTaxPairingResult(pairingRes);
        setReconciliationScorecard(reconRes);

        // By default, select all items in Tranche 1 (Immediate Zero-Tax)
        const t1 = holdingsRes.tranches.tranche_1_immediate_zero_tax.items || [];
        const t1Keys = new Set(t1.map(p => p.folio_number));
        setSelectedFolios(t1Keys);
        if (t1.length > 0) {
          setSelectedTranche(1);
        } else if (holdingsRes.tranches.tranche_2_exit_load_maturing.count > 0) {
          setSelectedTranche(2);
        } else if (holdingsRes.tranches.tranche_3_exemption_capped.count > 0) {
          setSelectedTranche(3);
        }

        // By default, select all detected regular SIPs
        if (sipsRes && sipsRes.sips) {
          const sipKeys = new Set(sipsRes.sips.map(s => s.source_sip_id));
          setSelectedSips(sipKeys);
        }
      })
      .catch(err => {
        setErrorMsg(err?.message || 'Failed to scan portfolio for Regular plans and SIP mandates.');
      })
      .finally(() => {
        setLoadingScan(false);
        setLoadingSips(false);
        setLoadingReconciliation(false);
      });
  };

  const handleVerifyBatch = async (batchId: string) => {
    setVerifyingBatchId(batchId);
    setErrorMsg(null);
    try {
      await verifySwitchBatchSettlement(batchId);
      const updated = await fetchSwitchReconciliationScorecard(accountId);
      setReconciliationScorecard(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to verify settlement for batch ${batchId}`);
    } finally {
      setVerifyingBatchId(null);
    }
  };

  const toggleBatchExpand = (batchId: string) => {
    setExpandedBatches(prev => {
      const next = new Set(prev);
      if (next.has(batchId)) {
        next.delete(batchId);
      } else {
        next.add(batchId);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    loadData();
  }, [isOpen, accountId]);

  if (!isOpen) return null;

  // Holdings Handlers
  const currentTrancheItems = (() => {
    if (!scanResult) return [];
    if (selectedTranche === 1) return scanResult.tranches.tranche_1_immediate_zero_tax.items;
    if (selectedTranche === 2) return scanResult.tranches.tranche_2_exit_load_maturing.items;
    return scanResult.tranches.tranche_3_exemption_capped.items;
  })();

  const handleToggleFolio = (folioNum: string) => {
    setSelectedFolios(prev => {
      const next = new Set(prev);
      if (next.has(folioNum)) {
        next.delete(folioNum);
      } else {
        next.add(folioNum);
      }
      return next;
    });
  };

  const handleToggleAllInTranche = () => {
    const trancheKeys = currentTrancheItems.map(p => p.folio_number);
    const allSelected = trancheKeys.every(k => selectedFolios.has(k));

    setSelectedFolios(prev => {
      const next = new Set(prev);
      if (allSelected) {
        trancheKeys.forEach(k => next.delete(k));
      } else {
        trancheKeys.forEach(k => next.add(k));
      }
      return next;
    });
  };

  const handleExecuteHoldings = async () => {
    if (!scanResult) return;
    const toSwitch = scanResult.plans.filter(p => selectedFolios.has(p.folio_number));
    if (toSwitch.length === 0) {
      setErrorMsg('Please select at least one scheme to switch.');
      return;
    }

    setIsExecuting(true);
    setErrorMsg(null);
    try {
      let res;
      // If executing Tranche 3 with paired tax-loss harvesting enabled
      if (selectedTranche === 3 && enableLossPairing && taxPairingResult?.matched_loss_lots?.length) {
        res = await executePairedDirectSwitch({
          schemes: toSwitch,
          loss_lots: taxPairingResult.matched_loss_lots,
          reenter_proxies: true
        });
      } else {
        res = await executeRegularDirectSwitch(toSwitch);
      }

      setExecutionResult(res);
      setTimeout(() => {
        if (onSwitchSuccess) onSwitchSuccess();
        loadData();
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to execute switch transition.');
    } finally {
      setIsExecuting(false);
    }
  };

  // SIP Mandate Handlers
  const handleToggleSip = (sipId: string) => {
    setSelectedSips(prev => {
      const next = new Set(prev);
      if (next.has(sipId)) {
        next.delete(sipId);
      } else {
        next.add(sipId);
      }
      return next;
    });
  };

  const handleToggleAllSips = () => {
    if (!sipScanResult) return;
    const allKeys = sipScanResult.sips.map(s => s.source_sip_id);
    const allSelected = allKeys.every(k => selectedSips.has(k));

    setSelectedSips(prev => {
      const next = new Set(prev);
      if (allSelected) {
        allKeys.forEach(k => next.delete(k));
      } else {
        allKeys.forEach(k => next.add(k));
      }
      return next;
    });
  };

  const handleExecuteSips = async () => {
    if (!sipScanResult) return;
    const toSweep = sipScanResult.sips.filter(s => selectedSips.has(s.source_sip_id));
    if (toSweep.length === 0) {
      setErrorMsg('Please select at least one active regular SIP mandate to migrate.');
      return;
    }

    setIsExecutingSips(true);
    setErrorMsg(null);
    try {
      const res = await executeRegularDirectSIPSweep(toSweep);
      setSipExecutionResult(res);
      setTimeout(() => {
        if (onSwitchSuccess) onSwitchSuccess();
        loadData();
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to execute automated SIP mandate sweep.');
    } finally {
      setIsExecutingSips(false);
    }
  };

  const selectedPlans = scanResult ? scanResult.plans.filter(p => selectedFolios.has(p.folio_number)) : [];
  const selectedValuation = selectedPlans.reduce((sum, p) => sum + p.current_value, 0);
  const selectedAnnualSavings = selectedPlans.reduce((sum, p) => sum + p.annual_commission_savings, 0);

  const selectedSipItems = sipScanResult ? sipScanResult.sips.filter(s => selectedSips.has(s.source_sip_id)) : [];
  const selectedSipsMonthly = selectedSipItems.reduce((sum, s) => sum + s.monthly_commitment, 0);
  const selectedSipsAnnualSavings = selectedSipItems.reduce((sum, s) => sum + s.annual_commission_savings, 0);

  const hasPairingOpportunity = Boolean(
    selectedTranche === 3 &&
    taxPairingResult?.pairing_summary?.has_paired_opportunities
  );

  return (
    <div role="presentation" className="switch-direct-overlay" onClick={onClose}>
      <div role="presentation" className="switch-direct-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="switch-direct-header">
          <div className="switch-title-stack">
            <div className="switch-badge-row">
              <span className="switch-category-badge">Statutory Commission Sieve</span>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Section 112A &middot; Sec 70/71 Tax Pairing &middot; Direct SIP Mandate Handshake
              </span>
            </div>
            <h3 className="switch-title">
              <Repeat size={20} color="var(--accent-amber)" />
              1-Click Regular-to-Direct Switch Engine
            </h3>
            <p className="switch-subtitle">
              Eliminate hidden distributor commission drag across accumulated folios and recurring SIP mandates without tax or missed installments.
            </p>
          </div>
          <button className="switch-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="switch-direct-body">
          {/* Sub-Tab Mode Switcher */}
          <div className="switch-mode-tabs">
            <button
              type="button"
              className={`switch-mode-tab ${activeMode === 'HOLDINGS' ? 'active' : ''}`}
              onClick={() => setActiveMode('HOLDINGS')}
            >
              <Layers size={14} />
              <span>Lump-Sum Folios</span>
              {scanResult && scanResult.summary.total_regular_schemes > 0 && (
                <span className="switch-mode-pill">{scanResult.summary.total_regular_schemes}</span>
              )}
            </button>
            <button
              type="button"
              className={`switch-mode-tab ${activeMode === 'SIPS' ? 'active' : ''}`}
              onClick={() => setActiveMode('SIPS')}
            >
              <Repeat size={14} />
              <span>Recurring SIP Mandates</span>
              {sipScanResult && sipScanResult.summary.total_regular_sips > 0 && (
                <span className="switch-mode-pill">{sipScanResult.summary.total_regular_sips}</span>
              )}
            </button>
            <button
              type="button"
              className={`switch-mode-tab ${activeMode === 'RECONCILIATION' ? 'active' : ''}`}
              onClick={() => setActiveMode('RECONCILIATION')}
            >
              <Clock size={14} />
              <span>Settlement &amp; Verification</span>
              {reconciliationScorecard && reconciliationScorecard.batches.length > 0 && (
                <span className="switch-mode-pill">{reconciliationScorecard.batches.length}</span>
              )}
            </button>
          </div>

          {/* Execution Feedback Alerts */}
          {executionResult && activeMode === 'HOLDINGS' && (
            <div className="cas-alert-success" style={{ padding: '12px 16px', fontSize: '13px' }}>
              <CheckCircle2 size={18} />
              <div>
                <strong>{executionResult.message}</strong>
                <div className="mono" style={{ fontSize: '11.5px', marginTop: '2px', opacity: 0.9 }}>
                  10-Year Compounded Savings: {formatCurrency(executionResult.ten_year_projected_savings || executionResult.mf_switch_summary?.ten_year_projected_savings || 0)}
                </div>
              </div>
            </div>
          )}

          {sipExecutionResult && activeMode === 'SIPS' && (
            <div className="cas-alert-success" style={{ padding: '12px 16px', fontSize: '13px' }}>
              <CheckCircle2 size={18} />
              <div>
                <strong>{sipExecutionResult.message}</strong>
                <div className="mono" style={{ fontSize: '11.5px', marginTop: '2px', opacity: 0.9 }}>
                  10-Year Compounded Wealth Preservation: {formatCurrency(sipExecutionResult.ten_year_projected_savings)} &middot; Zero double-deductions guaranteed.
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="cas-alert-error">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* MODE 1: LUMP-SUM HOLDINGS */}
          {activeMode === 'HOLDINGS' && (
            <>
              {loadingScan ? (
                <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                  <Loader2 size={32} className="spin" style={{ margin: '0 auto 12px auto', color: 'var(--accent-cyan)' }} />
                  <div className="mono bold" style={{ fontSize: '13px' }}>Scanning Portfolio for Regular Plans...</div>
                  <div className="mono text-muted" style={{ fontSize: '11px', marginTop: '4px' }}>
                    Computing Section 112A LTCG exemptions, exit load maturity cliffs, and TER savings
                  </div>
                </div>
              ) : !scanResult || !scanResult.summary.has_regular_plans ? (
                <div style={{ textAlign: 'center', padding: '40px 16px', background: 'rgba(16, 185, 129, 0.05)', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                  <ShieldCheck size={36} color="var(--profit-green)" style={{ margin: '0 auto 10px auto' }} />
                  <h4 className="bold" style={{ fontSize: '15px', color: 'var(--profit-green)', margin: '0 0 4px 0' }}>
                    100% Direct Plan Efficiency!
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '460px', margin: '0 auto' }}>
                    All mutual fund schemes across your connected vaults and imported CAS folios are already Direct Growth plans. Zero distributor commission leak detected.
                  </p>
                </div>
              ) : (
                <>
                  {/* Real-Time Section 112A Statutory Exemption Tracker */}
                  <div className="sec112a-tracker-strip">
                    <div className="sec112a-tracker-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <ShieldCheck size={14} color="var(--accent-cyan)" />
                        <span className="bold mono" style={{ color: 'var(--text-primary)' }}>
                          FY 2025/26 Section 112A LTCG Statutory Exemption Tracker
                        </span>
                      </div>
                      <span className="mono bold" style={{ color: 'var(--accent-cyan)' }}>
                        {formatCurrency(scanResult.summary.statutory_ltcg_exemption_remaining)} Remaining of ₹1,25,000
                      </span>
                    </div>
                    <div className="sec112a-progress-track">
                      <div 
                        className="sec112a-progress-fill" 
                        style={{ width: `${Math.min(100, Math.max(5, (scanResult.summary.statutory_ltcg_exemption_remaining / 125000) * 100))}%` }} 
                      />
                    </div>
                  </div>

                  {/* KPI Stat Cards */}
                  <div className="switch-stats-grid">
                    <div className="switch-stat-card warning">
                      <span className="switch-stat-label" style={{ color: 'var(--accent-amber)' }}>Annual Distributor Commission Leak</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--accent-amber)' }}>
                        {formatCurrency(scanResult.summary.total_annual_commission_leak)} / yr
                      </span>
                      <span className="switch-stat-sub">
                        ~{formatCurrency(scanResult.summary.total_10yr_compounded_leak)} lost over 10 years
                      </span>
                    </div>

                    <div className="switch-stat-card highlight">
                      <span className="switch-stat-label" style={{ color: 'var(--profit-green)' }}>Immediate Zero-Tax Switchable</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                        {formatCurrency(scanResult.summary.immediate_zero_tax_switchable_value)}
                      </span>
                      <span className="switch-stat-sub">
                        +{formatCurrency(scanResult.summary.immediate_annual_savings)} / yr immediate commission savings
                      </span>
                    </div>

                    <div className="switch-stat-card">
                      <span className="switch-stat-label">Sec 112A LTCG Exemption Left</span>
                      <span className="switch-stat-val mono text-cyan">
                        {formatCurrency(scanResult.summary.statutory_ltcg_exemption_remaining)}
                      </span>
                      <span className="switch-stat-sub">
                        out of ₹1,25,000 annual limit for FY 2025/26
                      </span>
                    </div>
                  </div>

                  {/* Regular vs Direct 1Y-15Y Expense Drag D3 Area Chart */}
                  <ExpenseDragAreaChart plans={selectedPlans} />

                  {/* 3-Tranche Selector Tabs */}
                  <div className="tranches-selector-grid">
                    {/* Tranche 1 */}
                    <div
                      className={`tranche-card ${selectedTranche === 1 ? 'active t1' : ''}`}
                      onClick={() => setSelectedTranche(1)}
                    >
                      <div className="tranche-header">
                        <span className="tranche-name">Tranche 1: Immediate Zero-Tax</span>
                        <span className="tranche-badge t1">0% Tax &middot; 0% Load</span>
                      </div>
                      <div className="tranche-val mono bold">
                        {formatCurrency(scanResult.tranches.tranche_1_immediate_zero_tax.total_value)}
                      </div>
                      <div className="tranche-desc">
                        {scanResult.tranches.tranche_1_immediate_zero_tax.count} schemes mature &gt; 365 days with LTCG within ₹1.25L exemption.
                      </div>
                    </div>

                    {/* Tranche 2 */}
                    <div
                      className={`tranche-card ${selectedTranche === 2 ? 'active t2' : ''}`}
                      onClick={() => setSelectedTranche(2)}
                    >
                      <div className="tranche-header">
                        <span className="tranche-name">Tranche 2: Exit Load Maturing</span>
                        <span className="tranche-badge t2">1.0% Exit Cliff</span>
                      </div>
                      <div className="tranche-val mono bold">
                        {formatCurrency(scanResult.tranches.tranche_2_exit_load_maturing.total_value)}
                      </div>
                      <div className="tranche-desc">
                        {scanResult.tranches.tranche_2_exit_load_maturing.count} schemes held &le; 365 days. Switching now incurs {formatCurrency(scanResult.tranches.tranche_2_exit_load_maturing.total_exit_load_if_switched_now)} exit load.
                      </div>
                    </div>

                    {/* Tranche 3 */}
                    <div
                      className={`tranche-card ${selectedTranche === 3 ? 'active t3' : ''}`}
                      onClick={() => setSelectedTranche(3)}
                    >
                      <div className="tranche-header">
                        <span className="tranche-name">Tranche 3: Exemption Capped</span>
                        <span className="tranche-badge t3">
                          {hasPairingOpportunity ? 'Zero-Tax Pairing Ready' : 'Phase Next FY'}
                        </span>
                      </div>
                      <div className="tranche-val mono bold">
                        {formatCurrency(scanResult.tranches.tranche_3_exemption_capped.total_value)}
                      </div>
                      <div className="tranche-desc">
                        {hasPairingOpportunity ? (
                          <span style={{ color: 'var(--accent-cyan)' }}>
                            Offset excess gains with {formatCurrency(taxPairingResult?.pairing_summary.losses_allocated_to_offset || 0)} equity losses to switch at ₹0 Tax!
                          </span>
                        ) : (
                          `${scanResult.tranches.tranche_3_exemption_capped.count} schemes exceed ₹1.25L threshold. Phase or pair with loss harvesting.`
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Section 70/71 Tax Loss Pairing Callout (Tranche 3) */}
                  {selectedTranche === 3 && hasPairingOpportunity && taxPairingResult && (
                    <div className="tax-pairing-callout">
                      <div className="tax-pairing-header">
                        <div className="tax-pairing-title-stack">
                          <Zap size={16} color="var(--accent-cyan)" />
                          <span>Section 70/71 Tax-Loss Harvesting Pairing Active</span>
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '11.5px' }}>
                          <input
                            type="checkbox"
                            checked={enableLossPairing}
                            onChange={(e) => setEnableLossPairing(e.target.checked)}
                          />
                          <span className="bold mono" style={{ color: 'var(--profit-green)' }}>
                            Enable Zero-Tax Offset
                          </span>
                        </label>
                      </div>

                      <div className="tax-pairing-desc">
                        We detected {formatCurrency(taxPairingResult.pairing_summary.total_equity_losses_available)} in unrealized equity losses across your Demat holdings. Pairing {formatCurrency(taxPairingResult.pairing_summary.losses_allocated_to_offset)} of these losses against Tranche 3 mutual fund gains saves <strong>{formatCurrency(taxPairingResult.pairing_summary.total_tax_saved)} in capital gains tax</strong>, enabling an immediate 100% tax-free transition!
                      </div>

                      <div className="tax-pairing-lots-grid">
                        {taxPairingResult.matched_loss_lots.map((lot, idx) => (
                          <div key={`${lot.symbol}-${idx}`} className="tax-pairing-lot-chip">
                            <div className="lot-sym">
                              <span>{lot.symbol} &times; {lot.qty}</span>
                              <span className="mono text-red">-{formatCurrency(lot.offset_amount)}</span>
                            </div>
                            <div className="lot-sub mono">
                              Proxy Re-entry: <span className="text-cyan">{lot.paired_proxy}</span> ({lot.paired_proxy_reason})
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* List of Schemes in Current Tranche */}
                  <div className="switch-items-container">
                    <div className="switch-items-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="switch-checkbox-btn"
                          onClick={handleToggleAllInTranche}
                          aria-label="Select all in tranche"
                        >
                          {currentTrancheItems.length > 0 && currentTrancheItems.every(p => selectedFolios.has(p.folio_number)) ? (
                            <Check size={12} color="#000" />
                          ) : null}
                        </button>
                        <span className="mono bold" style={{ fontSize: '12px' }}>
                          Select Schemes to Switch ({currentTrancheItems.length})
                        </span>
                      </div>
                      <span className="mono text-muted" style={{ fontSize: '11px' }}>
                        {selectedPlans.length} selected &middot; {formatCurrency(selectedValuation)}
                      </span>
                    </div>

                    {currentTrancheItems.map((plan: RegularDirectPlanItem) => {
                      const isSelected = selectedFolios.has(plan.folio_number);
                      const isZeroTaxPaired = selectedTranche === 3 && enableLossPairing && hasPairingOpportunity;

                      return (
                        <div
                          key={plan.folio_number}
                          className={`switch-item-row ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleToggleFolio(plan.folio_number)}
                        >
                          <button
                            type="button"
                            className="switch-checkbox-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFolio(plan.folio_number);
                            }}
                          >
                            {isSelected ? <Check size={12} color="#000" /> : null}
                          </button>

                          <div className="switch-item-info">
                            <div className="switch-scheme-line">
                              <span className="switch-from-scheme">{plan.current_scheme_name}</span>
                              <ArrowRight size={13} className="text-muted" />
                              <span className="switch-to-scheme bold text-cyan">{plan.direct_scheme_name}</span>
                            </div>
                            <div className="switch-item-meta mono">
                              <span>Folio: {plan.folio_number}</span>
                              <span>&middot;</span>
                              <span>Held: {plan.holding_days} days</span>
                              <span>&middot;</span>
                              <span>Valuation: {formatCurrency(plan.current_value)}</span>
                              <span>&middot;</span>
                              <span className={plan.pnl >= 0 ? 'text-green' : 'text-red'}>
                                P&amp;L: {plan.pnl >= 0 ? '+' : ''}{formatCurrency(plan.pnl)} ({plan.pnl_pct}%)
                              </span>
                            </div>
                            <div className="switch-recommendation">
                              {isZeroTaxPaired ? (
                                <span style={{ color: 'var(--profit-green)' }}>
                                  ✓ Paired with equity tax-loss harvesting under Sec 70/71: 100% Tax-Free Immediate Switch!
                                </span>
                              ) : (
                                plan.recommendation
                              )}
                            </div>
                          </div>

                          <div className="switch-item-financials">
                            <div className="switch-savings-badge mono bold">
                              +{formatCurrency(plan.annual_commission_savings)} / yr
                            </div>
                            <div className="switch-friction-tags">
                              {plan.exit_load_amount === 0 ? (
                                <span className="switch-tag zero-load">0% Exit Load</span>
                              ) : (
                                <span className="switch-tag has-load">{formatCurrency(plan.exit_load_amount)} Load</span>
                              )}
                              {isZeroTaxPaired || plan.estimated_tax === 0 ? (
                                <span className="switch-tag zero-tax">₹0 Tax</span>
                              ) : (
                                <span className="switch-tag has-load mono">+{formatCurrency(plan.estimated_tax)} Tax</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {/* MODE 2: RECURRING SIP MANDATES */}
          {activeMode === 'SIPS' && (
            <>
              {loadingSips ? (
                <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                  <Loader2 size={32} className="spin" style={{ margin: '0 auto 12px auto', color: 'var(--accent-cyan)' }} />
                  <div className="mono bold" style={{ fontSize: '13px' }}>Scanning Active SIP Mandates across Accounts...</div>
                  <div className="mono text-muted" style={{ fontSize: '11px', marginTop: '4px' }}>
                    Detecting regular plan commitments and preparing zero-overlap direct migration blueprint
                  </div>
                </div>
              ) : !sipScanResult || !sipScanResult.summary.has_regular_sips ? (
                <div style={{ textAlign: 'center', padding: '40px 16px', background: 'rgba(16, 185, 129, 0.05)', borderRadius: '10px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                  <ShieldCheck size={36} color="var(--profit-green)" style={{ margin: '0 auto 10px auto' }} />
                  <h4 className="bold" style={{ fontSize: '15px', color: 'var(--profit-green)', margin: '0 0 4px 0' }}>
                    100% Direct SIP Mandates!
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '460px', margin: '0 auto' }}>
                    All active recurring SIP commitments across your connected broker vaults are already running on Direct Growth plans. Zero recurring distributor commissions detected.
                  </p>
                </div>
              ) : (
                <>
                  {/* SIP Stat Cards */}
                  <div className="switch-stats-grid">
                    <div className="switch-stat-card warning">
                      <span className="switch-stat-label" style={{ color: 'var(--accent-amber)' }}>Annual SIP Distributor Drag</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--accent-amber)' }}>
                        {formatCurrency(sipScanResult.summary.total_annual_commission_leak)} / yr
                      </span>
                      <span className="switch-stat-sub">
                        ~{formatCurrency(sipScanResult.summary.total_10yr_compounded_leak)} compounding drag over 10 yrs
                      </span>
                    </div>

                    <div className="switch-stat-card highlight">
                      <span className="switch-stat-label" style={{ color: 'var(--profit-green)' }}>Active Monthly Regular Commitment</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                        {formatCurrency(sipScanResult.summary.total_monthly_regular_commitment)} / mo
                      </span>
                      <span className="switch-stat-sub">
                        across {sipScanResult.summary.total_regular_sips} active recurring mandates
                      </span>
                    </div>

                    <div className="switch-stat-card">
                      <span className="switch-stat-label">Execution Safeguard</span>
                      <span className="switch-stat-val mono text-cyan" style={{ fontSize: '15px' }}>
                        Zero-Overlap Handshake
                      </span>
                      <span className="switch-stat-sub">
                        Old mandate paused on exchange; Direct SIP inherits exact installment day
                      </span>
                    </div>
                  </div>

                  {/* List of Regular SIP Mandates */}
                  <div className="switch-items-container">
                    <div className="switch-items-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="switch-checkbox-btn"
                          onClick={handleToggleAllSips}
                          aria-label="Select all regular SIPs"
                        >
                          {sipScanResult.sips.length > 0 && sipScanResult.sips.every(s => selectedSips.has(s.source_sip_id)) ? (
                            <Check size={12} color="#000" />
                          ) : null}
                        </button>
                        <span className="mono bold" style={{ fontSize: '12px' }}>
                          Select Regular SIPs to Migrate ({sipScanResult.sips.length})
                        </span>
                      </div>
                      <span className="mono text-muted" style={{ fontSize: '11px' }}>
                        {selectedSipItems.length} selected &middot; {formatCurrency(selectedSipsMonthly)}/mo
                      </span>
                    </div>

                    {sipScanResult.sips.map((sip: RegularDirectSIPItem) => {
                      const isSelected = selectedSips.has(sip.source_sip_id);
                      return (
                        <div
                          key={sip.source_sip_id}
                          className={`sip-sweep-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleToggleSip(sip.source_sip_id)}
                        >
                          <div className="sip-sweep-left">
                            <button
                              type="button"
                              className="switch-checkbox-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSip(sip.source_sip_id);
                              }}
                            >
                              {isSelected ? <Check size={12} color="#000" /> : null}
                            </button>

                            <div className="sip-sweep-schemes">
                              <div className="sip-scheme-row">
                                <span className="sip-plan-badge regular">Regular</span>
                                <span style={{ color: 'var(--text-secondary)' }}>{sip.current_scheme_name}</span>
                              </div>
                              <div className="sip-scheme-row">
                                <span className="sip-plan-badge direct">Direct Growth</span>
                                <span className="bold text-cyan">{sip.direct_scheme_name}</span>
                              </div>
                              <div className="mono text-muted" style={{ fontSize: '11px', display: 'flex', gap: '8px', alignItems: 'center', marginTop: '2px' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Calendar size={11} /> Next: {sip.next_trigger_date || `Day ${sip.installment_day} of month`}
                                </span>
                                <span>&middot;</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Clock size={11} /> {sip.frequency}
                                </span>
                                <span>&middot;</span>
                                <span>Vault: {sip.account_id}</span>
                              </div>
                            </div>
                          </div>

                          <div className="sip-sweep-right">
                            <div className="sip-meta-col">
                              <span className="sip-amount-main mono">{formatCurrency(sip.installment_amount)}</span>
                              <span className="sip-amount-sub">per installment</span>
                            </div>
                            <div className="sip-meta-col">
                              <span className="sip-savings-main mono">+{formatCurrency(sip.annual_commission_savings)} / yr</span>
                              <span className="sip-savings-sub">~{formatCurrency(sip.ten_year_compounded_savings)} 10-yr wealth</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {/* ── 3. Post-Switch Settlement & Reconciliation View ── */}
          {activeMode === 'RECONCILIATION' && (
            <>
              {loadingReconciliation ? (
                <div style={{ textAlign: 'center', padding: '40px 16px' }}>
                  <Loader2 size={24} className="spin" style={{ margin: '0 auto 12px auto', color: 'var(--accent-cyan)' }} />
                  <div className="mono bold" style={{ fontSize: '13px' }}>Loading Reconciliation Ledger...</div>
                  <div className="mono text-muted" style={{ fontSize: '11px', marginTop: '4px' }}>
                    Verifying unit credit, RTA settlement confirmations, and realized commission savings
                  </div>
                </div>
              ) : !reconciliationScorecard || reconciliationScorecard.batches.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 16px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                  <Clock size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
                  <h4 className="bold" style={{ fontSize: '15px', color: 'var(--text-primary)', margin: '0 0 6px 0' }}>
                    No Switch Settlement Batches In-Flight
                  </h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '480px', margin: '0 auto 16px auto', lineHeight: 1.5 }}>
                    When you switch Regular mutual funds or migrate SIP mandates, transactions are logged here in a persistent audit ledger. Settlement progress is tracked across AMC registrars (CAMS/KFintech) from dispatch ($T+0$) to NAV lock ($T+1$) and final unit credit verification ($T+2$).
                  </p>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setActiveMode('HOLDINGS')}
                    style={{ padding: '6px 14px', fontSize: '12px' }}
                  >
                    View Switchable Folios
                  </button>
                </div>
              ) : (
                <>
                  {/* Scorecard KPI Cards */}
                  <div className="switch-stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                    <div className="switch-stat-card highlight">
                      <span className="switch-stat-label" style={{ color: 'var(--profit-green)' }}>Settlement Scorecard</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                        {reconciliationScorecard.settled_batches} / {reconciliationScorecard.total_batches}
                      </span>
                      <span className="switch-stat-sub">
                        {reconciliationScorecard.in_flight_batches > 0 
                          ? `${reconciliationScorecard.in_flight_batches} batch(es) pending T+2 settlement`
                          : '100% batches settled & verified'}
                      </span>
                    </div>

                    <div className="switch-stat-card">
                      <span className="switch-stat-label">Total Capital Settled</span>
                      <span className="switch-stat-val mono text-cyan">
                        {formatCurrency(reconciliationScorecard.total_capital_settled)}
                      </span>
                      <span className="switch-stat-sub">
                        of {formatCurrency(reconciliationScorecard.total_capital_switched)} switched
                      </span>
                    </div>

                    <div className="switch-stat-card highlight">
                      <span className="switch-stat-label" style={{ color: 'var(--profit-green)' }}>Realized Annual Savings</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                        +{formatCurrency(reconciliationScorecard.total_annual_savings_realized)} / yr
                      </span>
                      <span className="switch-stat-sub">
                        permanently unlocked distributor fees
                      </span>
                    </div>

                    <div className="switch-stat-card">
                      <span className="switch-stat-label">10-Yr Compounded Wealth</span>
                      <span className="switch-stat-val mono" style={{ color: 'var(--accent-amber)' }}>
                        +{formatCurrency(reconciliationScorecard.total_10yr_wealth_created)}
                      </span>
                      <span className="switch-stat-sub">
                        projected portfolio alpha preserved
                      </span>
                    </div>
                  </div>

                  {/* Batches Header with Refresh Button */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                        Switch Settlement Audit Trail ({reconciliationScorecard.batches.length})
                      </span>
                      <span className="mono text-muted" style={{ fontSize: '11px' }}>
                        T+0 Dispatched &rarr; T+1 NAV Lock &rarr; T+2 Unit Credit
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => loadData()}
                      style={{ padding: '3px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Repeat size={11} /> Refresh Status
                    </button>
                  </div>

                  {/* Batches List */}
                  <div className="recon-batches-list">
                    {reconciliationScorecard.batches.map(batch => {
                      const isExpanded = expandedBatches.has(batch.batch_id);
                      const isVerifying = verifyingBatchId === batch.batch_id;
                      const isSettled = batch.status === 'SETTLED_VERIFIED';
                      const isNavLocked = batch.status === 'T+1_NAV_LOCKED';

                      return (
                        <div key={batch.batch_id} className={`recon-batch-card ${isSettled ? 'settled' : 'in-flight'}`}>
                          <div role="button" tabIndex={0} className="recon-batch-header" onClick={() => toggleBatchExpand(batch.batch_id)} onKeyDown={onButtonKeyDown(() => toggleBatchExpand(batch.batch_id))}>
                            <div className="recon-batch-left">
                              <span className={`recon-type-tag ${batch.batch_type === 'SIP_SWEEP' ? 'sip' : 'folio'}`}>
                                {batch.batch_type === 'SIP_SWEEP' ? 'SIP Sweep' : 'Folio Switch'}
                              </span>
                              <span className="mono bold" style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                                {batch.batch_id}
                              </span>
                              <span className="mono text-muted" style={{ fontSize: '11px' }}>
                                Dispatched {new Date(batch.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </span>
                            </div>

                            <div className="recon-batch-right">
                              {/* Status Pill */}
                              <div className={`recon-status-pill ${isSettled ? 'settled' : isNavLocked ? 'locked' : 'dispatched'}`}>
                                {isSettled ? (
                                  <>
                                    <CheckCircle2 size={12} />
                                    <span>T+2 Settled &amp; Verified</span>
                                  </>
                                ) : isNavLocked ? (
                                  <>
                                    <Clock size={12} />
                                    <span>T+1 NAV Locked (Due {batch.target_settlement_date})</span>
                                  </>
                                ) : (
                                  <>
                                    <Loader2 size={12} className="spin" />
                                    <span>T+0 Dispatched (Target {batch.target_settlement_date})</span>
                                  </>
                                )}
                              </div>

                              <div className="recon-batch-kpis">
                                <span className="mono bold" style={{ fontSize: '12.5px', color: 'var(--text-primary)' }}>
                                  {formatCurrency(batch.total_value)}
                                </span>
                                <span className="mono" style={{ fontSize: '11px', color: 'var(--profit-green)' }}>
                                  +{formatCurrency(batch.annual_commission_saved)}/yr
                                </span>
                              </div>

                              {/* On-demand Verify Button for In-Flight Batches */}
                              {!isSettled && (
                                <button
                                  type="button"
                                  className="recon-verify-btn"
                                  disabled={isVerifying}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleVerifyBatch(batch.batch_id);
                                  }}
                                  title="Force live verification against AMC registry records"
                                >
                                  {isVerifying ? (
                                    <Loader2 size={11} className="spin" />
                                  ) : (
                                    <ShieldCheck size={11} />
                                  )}
                                  <span>{isVerifying ? 'Verifying...' : 'Verify Settlement'}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Expanded Items Drawer */}
                          {isExpanded && batch.items && batch.items.length > 0 && (
                            <div className="recon-items-drawer">
                              <div className="recon-items-header">
                                <span>Scheme / Mandate</span>
                                <span>Direct ISIN / RTA Target</span>
                                <span style={{ textAlign: 'right' }}>Units / Amount</span>
                                <span style={{ textAlign: 'right' }}>Status</span>
                              </div>
                              {batch.items.map((it: any, idx: number) => {
                                const sName = it.direct_scheme_name || it.scheme_name || it.current_scheme_name || `Item #${idx + 1}`;
                                const isin = it.direct_isin || it.isin || 'RTA_ALLOCATED';
                                const unitsVal = it.units || it.quantity || it.installment_amount || 0;
                                const isUnits = Boolean(it.units || it.quantity);

                                return (
                                  <div key={idx} className="recon-item-row">
                                    <div className="recon-item-scheme">
                                      <span className="bold">{sName}</span>
                                      {it.folio_number && <span className="mono text-muted" style={{ fontSize: '10.5px' }}>Folio: {it.folio_number}</span>}
                                    </div>
                                    <div className="mono text-muted" style={{ fontSize: '11px' }}>
                                      {isin}
                                    </div>
                                    <div className="mono" style={{ textAlign: 'right', fontSize: '11.5px', color: 'var(--text-primary)' }}>
                                      {isUnits ? Number(unitsVal).toFixed(3) : formatCurrency(unitsVal)}
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                      <span className={`recon-subitem-badge ${isSettled ? 'confirmed' : 'pending'}`}>
                                        {isSettled ? 'Units Credited' : 'Pending RTA Credit'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="switch-direct-footer">
          <div className="switch-footer-summary">
            {activeMode === 'HOLDINGS' ? (
              scanResult && selectedPlans.length > 0 && (
                <>
                  <span className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                    {selectedPlans.length} Schemes ({formatCurrency(selectedValuation)})
                  </span>
                  <span className="mono bold" style={{ fontSize: '12px', color: 'var(--profit-green)' }}>
                    &middot; Saves +{formatCurrency(selectedAnnualSavings)} / yr in recurring commissions
                    {hasPairingOpportunity && enableLossPairing && (
                      <span style={{ color: 'var(--accent-cyan)', marginLeft: '6px' }}>
                        &middot; ₹0 Net Tax (Paired with Equity Losses)
                      </span>
                    )}
                  </span>
                </>
              )
            ) : activeMode === 'SIPS' ? (
              sipScanResult && selectedSipItems.length > 0 && (
                <>
                  <span className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                    {selectedSipItems.length} SIP Mandates ({formatCurrency(selectedSipsMonthly)}/mo)
                  </span>
                  <span className="mono bold" style={{ fontSize: '12px', color: 'var(--profit-green)' }}>
                    &middot; Saves +{formatCurrency(selectedSipsAnnualSavings)} / yr in recurring commissions
                  </span>
                </>
              )
            ) : (
              reconciliationScorecard && (
                <>
                  <span className="mono bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                    {reconciliationScorecard.settled_batches} of {reconciliationScorecard.total_batches} Batches Settled
                  </span>
                  <span className="mono bold" style={{ fontSize: '12px', color: 'var(--profit-green)' }}>
                    &middot; {formatCurrency(reconciliationScorecard.total_capital_settled)} Capital Verified &middot; +{formatCurrency(reconciliationScorecard.total_annual_savings_realized)}/yr Saved
                  </span>
                </>
              )
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '6px 14px' }}>
              Close
            </button>
            {activeMode === 'HOLDINGS' ? (
              scanResult && scanResult.summary.has_regular_plans && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isExecuting || selectedPlans.length === 0}
                  onClick={handleExecuteHoldings}
                  style={{ padding: '6px 18px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  {isExecuting ? (
                    <>
                      <Loader2 size={13} className="spin" /> Executing Switch...
                    </>
                  ) : hasPairingOpportunity && enableLossPairing ? (
                    <>
                      <Zap size={14} /> Execute Paired Zero-Tax Switch ({selectedPlans.length})
                    </>
                  ) : (
                    <>
                      <Check size={14} /> Execute Zero-Tax Switch ({selectedPlans.length})
                    </>
                  )}
                </button>
              )
            ) : (
              sipScanResult && sipScanResult.summary.has_regular_sips && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isExecutingSips || selectedSipItems.length === 0}
                  onClick={handleExecuteSips}
                  style={{ padding: '6px 18px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  {isExecutingSips ? (
                    <>
                      <Loader2 size={13} className="spin" /> Migrating SIPs...
                    </>
                  ) : (
                    <>
                      <Check size={14} /> Migrate Selected SIPs to Direct ({selectedSipItems.length})
                    </>
                  )}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
