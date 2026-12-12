import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import { 
  ShieldAlert, 
  ShieldCheck, 
  RefreshCw, 
  ArrowRight
} from 'lucide-react';
import { 
  simulatePortfolioStressTest, 
  StressTestSimulationResult 
} from '../../utils/api';
import { formatCurrency, formatCompactCurrency } from '../../utils/formatters';
import { onButtonKeyDown } from '../../utils/a11y';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './CrisisStressSimulator.css';

interface CrisisStressSimulatorProps {
  accountId?: string;
}

export function CrisisStressSimulator({ accountId }: CrisisStressSimulatorProps) {
  const navigate = useNavigate();
  const [selectedStressScenario, setSelectedStressScenario] = useState<string>('COVID_2020');
  const [shockMultiplier, setShockMultiplier] = useState<number>(1.0);
  const [stressResult, setStressResult] = useState<StressTestSimulationResult | null>(null);
  const [loadingStress, setLoadingStress] = useState<boolean>(false);
  const sectorImpactsPagination = useTablePagination<any>(stressResult?.sector_impacts || [], 10);

  const runSimulation = useCallback(async (scenarioId: string, multiplier: number) => {
    setLoadingStress(true);
    try {
      const res = await simulatePortfolioStressTest({
        scenario_id: scenarioId,
        shock_multiplier: multiplier,
        account_id: accountId
      });
      if (res) {
        setStressResult(res);
      }
    } catch (err) {
      console.error('Failed to run crisis stress test simulation:', err);
    } finally {
      setLoadingStress(false);
    }
  }, [accountId]);

  useEffect(() => {
    runSimulation(selectedStressScenario, shockMultiplier);
  }, [runSimulation, selectedStressScenario, shockMultiplier]);

  const handleScenarioSelect = (scenarioId: string) => {
    setSelectedStressScenario(scenarioId);
  };

  const handleMultiplierChange = (val: number) => {
    setShockMultiplier(val);
  };

  const activeStress = stressResult;

  const [hoveredWaterfallStep, setHoveredWaterfallStep] = useState<{
    key: string;
    label: string;
    delta: number;
    pctOfInitial: number;
    end: number;
    kind: 'total' | 'loss' | 'gain' | 'neutral';
    xPct: number;
    yPct: number;
  } | null>(null);

  const waterfallChart = useMemo(() => {
    if (!activeStress || !activeStress.initial_portfolio_value || activeStress.initial_portfolio_value <= 0) {
      return null;
    }

    const initialVal = activeStress.initial_portfolio_value;
    const equityShock = activeStress.direct_portfolio_loss;
    const mfShock = activeStress.mf_portfolio_loss;
    const projectedVal = activeStress.projected_portfolio_value;
    const afterEquity = initialVal + equityShock;
    const afterMf = afterEquity + mfShock;
    const hedgeCashOffset = projectedVal - afterMf;

    const steps = [
      {
        key: 'initial',
        label: 'Initial Portfolio Value',
        shortLabel: 'Initial Value',
        start: 0,
        end: initialVal,
        delta: initialVal,
        pctOfInitial: 100,
        kind: 'total' as const,
      },
      {
        key: 'equity',
        label: 'Equity Shock',
        shortLabel: 'Equity Shock',
        start: initialVal,
        end: afterEquity,
        delta: equityShock,
        pctOfInitial: (equityShock / initialVal) * 100,
        kind: equityShock < 0 ? ('loss' as const) : equityShock > 0 ? ('gain' as const) : ('neutral' as const),
      },
      {
        key: 'mf',
        label: 'MF/Hybrid Shock',
        shortLabel: 'MF/Hybrid Shock',
        start: afterEquity,
        end: afterMf,
        delta: mfShock,
        pctOfInitial: (mfShock / initialVal) * 100,
        kind: mfShock < 0 ? ('loss' as const) : mfShock > 0 ? ('gain' as const) : ('neutral' as const),
      },
      {
        key: 'offset',
        label: 'Hedge/Cash Offset',
        shortLabel: 'Hedge/Cash Offset',
        start: afterMf,
        end: projectedVal,
        delta: hedgeCashOffset,
        pctOfInitial: (hedgeCashOffset / initialVal) * 100,
        kind: hedgeCashOffset > 0 ? ('gain' as const) : hedgeCashOffset < 0 ? ('loss' as const) : ('neutral' as const),
      },
      {
        key: 'projected',
        label: 'Projected Valuation',
        shortLabel: 'Projected Value',
        start: 0,
        end: projectedVal,
        delta: projectedVal,
        pctOfInitial: (projectedVal / initialVal) * 100,
        kind: 'total' as const,
      },
    ];

    const width = 820;
    const height = 300;
    const margin = { top: 28, right: 24, bottom: 44, left: 78 };

    const xScale = d3
      .scaleBand<string>()
      .domain(steps.map((s) => s.key))
      .range([margin.left, width - margin.right])
      .padding(0.36);

    const allValues = steps.flatMap((s) => [s.start, s.end, 0]);
    const rawMin = d3.min(allValues) ?? 0;
    const rawMax = d3.max(allValues) ?? initialVal;
    const yPad = Math.max((rawMax - rawMin) * 0.14, initialVal * 0.06);

    const yScale = d3
      .scaleLinear()
      .domain([rawMin < 0 ? rawMin - yPad : 0, rawMax + yPad])
      .nice()
      .range([height - margin.bottom, margin.top]);

    const ticks = yScale.ticks(5);
    const bandwidth = xScale.bandwidth();

    return {
      width,
      height,
      margin,
      steps,
      xScale,
      yScale,
      ticks,
      bandwidth,
      zeroY: yScale(0),
    };
  }, [activeStress]);

  return (
    <div className="stress-simulator-container">
      {/* 1. Crisis Impact Hero Banner */}
      <div className="stress-hero-panel">
        <div className="stress-hero-header">
          <div className="stress-title-stack">
            <div className="stress-badge-row">
              <span className="stress-pill-badge cyan">
                <ShieldAlert size={12} /> BLACK SWAN &amp; CRISIS STRESS SIMULATOR
              </span>
              <span className={`stress-pill-badge ${
                !activeStress ? 'cyan' :
                activeStress.resilience_rating === 'CRITICAL_VULNERABILITY' ? 'red' :
                activeStress.resilience_rating === 'ELEVATED_RISK' ? 'amber' :
                activeStress.resilience_rating === 'MODERATE_DEFENSE' ? 'cyan' : 'green'
              }`}>
                {!activeStress && loadingStress
                  ? 'RUNNING SIMULATION…'
                  : (activeStress?.resilience_rating || 'UNAVAILABLE').replace(/_/g, ' ')}
              </span>
              {loadingStress && <RefreshCw size={11} className="spin text-cyan" />}
            </div>
            <h3 className="stress-hero-title">
              {activeStress?.selected_scenario?.name || 'Historical Crisis Simulation'}
            </h3>
            <div className="stress-hero-subtitle">
              {activeStress?.selected_scenario?.description}
            </div>
          </div>

          <div className="stress-shock-multiplier-box">
            <div className="multiplier-label">Shock Intensity</div>
            <div className="multiplier-val mono">{shockMultiplier.toFixed(1)}x</div>
            <div className="multiplier-sub">
              {shockMultiplier === 1.0 ? 'Historical baseline' : shockMultiplier < 1.0 ? 'Muted stress' : 'Amplified black swan'}
            </div>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="stress-kpi-grid">
          <div className="stress-kpi-card loss">
            <div className="sk-lbl">Simulated Portfolio Loss</div>
            <div className="sk-val mono text-red">
              {activeStress ? formatCurrency(activeStress.simulated_pnl_rupee) : '₹0'}
            </div>
            <div className="sk-sub mono text-red">
              {activeStress ? `${activeStress.simulated_pnl_pct > 0 ? '+' : ''}${activeStress.simulated_pnl_pct}% Drawdown` : '0%'}
            </div>
          </div>

          <div className="stress-kpi-card">
            <div className="sk-lbl">Projected Valuation</div>
            <div className="sk-val mono text-primary">
              {activeStress ? formatCurrency(activeStress.projected_portfolio_value) : '₹0'}
            </div>
            <div className="sk-sub">
              From {activeStress ? formatCurrency(activeStress.initial_portfolio_value) : '₹0'} initial
            </div>
          </div>

          <div className="stress-kpi-card">
            <div className="sk-lbl">1-Month 95% Historical VaR</div>
            <div className="sk-val mono text-amber">
              {activeStress?.var_metrics ? formatCurrency(activeStress.var_metrics.monthly_var_95_rupee) : '₹0'}
            </div>
            <div className="sk-sub mono">
              {activeStress?.var_metrics
                ? `${activeStress.var_metrics.monthly_var_95_pct}% · Tail CVaR: ${activeStress.var_metrics.monthly_cvar_95_pct}%`
                : 'Calculating VaR & Tail CVaR…'}
            </div>
          </div>

          <div className="stress-kpi-card">
            <div className="sk-lbl">Historical Recovery Horizon</div>
            <div className="sk-val mono text-cyan">
              {activeStress?.selected_scenario?.recovery_months || 0} Months
            </div>
            <div className="sk-sub">
              Crash duration: {activeStress?.selected_scenario?.duration_months || 0} mo
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Crisis Scenario Switcher Strip */}
      <div className="stress-scenarios-strip">
        <div className="stress-section-micro-title">
          SELECT HISTORICAL INDIAN MARKET CRISIS SCENARIO
        </div>
        <div className="scenario-selector-grid">
          {(activeStress?.available_scenarios || []).map((sc: any) => {
            const isSelected = (selectedStressScenario === sc.id);
            return (
              <div
                key={sc.id}
                className={`scenario-card ${isSelected ? 'active' : ''}`}
                onClick={() => handleScenarioSelect(sc.id)}
                onKeyDown={onButtonKeyDown(() => handleScenarioSelect(sc.id))}
                role="button"
                tabIndex={0}
              >
                <div className="sc-header">
                  <span className="sc-name">{sc.name}</span>
                  <span className="sc-market-drop mono text-red">
                    {sc.broad_market_shock_pct}% NIFTY
                  </span>
                </div>
                <div className="sc-meta-row">
                  <span className="sc-date">{sc.date_range}</span>
                  <span className="sc-recovery mono">{sc.recovery_months}m recovery</span>
                </div>
                <p className="sc-desc-snippet">{sc.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Interactive Shock Multiplier Slider & Presets */}
      <div className="stress-multiplier-control-card">
        <div className="multiplier-slider-row">
          <div className="slider-label-stack">
            <div className="slider-title">Shock Severity Multiplier ({shockMultiplier.toFixed(1)}x)</div>
            <div className="slider-desc">
              Scale historical crisis drawdowns up or down to stress-test tail risk tolerance and leverage buffers.
            </div>
          </div>
          <div className="slider-presets-row">
            {[
              { label: '0.5x Muted', val: 0.5 },
              { label: '1.0x Historical', val: 1.0 },
              { label: '1.5x Severe', val: 1.5 },
              { label: '2.0x Black Swan', val: 2.0 },
            ].map((p) => (
              <button
                key={p.val}
                type="button"
                className={`multiplier-preset-pill ${shockMultiplier === p.val ? 'active' : ''}`}
                onClick={() => handleMultiplierChange(p.val)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min="0.5"
          max="2.0"
          step="0.1"
          value={shockMultiplier}
          onChange={(e) => handleMultiplierChange(parseFloat(e.target.value))}
          className="stress-range-slider"
          aria-label="Shock severity multiplier slider"
        />
      </div>

      {/* 3b. Historical Crisis Drawdown Waterfall (D3.js) */}
      {waterfallChart && activeStress && (
        <div className="stress-waterfall-card">
          <div className="waterfall-header">
            <div>
              <h4 className="waterfall-title">
                Historical Crisis Drawdown Waterfall ({activeStress.selected_scenario?.name})
              </h4>
              <div className="waterfall-desc">
                Step-by-step capital bridge from Initial Portfolio Value through Equity &amp; MF/Hybrid shocks to Projected Valuation.
              </div>
            </div>
            <div className="waterfall-legend">
              <span className="wf-legend-item">
                <span className="wf-swatch total" /> Portfolio Value
              </span>
              <span className="wf-legend-item">
                <span className="wf-swatch loss" /> Drawdown Shock
              </span>
              <span className="wf-legend-item">
                <span className="wf-swatch gain" /> Positive Offset
              </span>
            </div>
          </div>

          <div className="waterfall-svg-wrap">
            <svg
              viewBox={`0 0 ${waterfallChart.width} ${waterfallChart.height}`}
              className="waterfall-svg"
              role="img"
              aria-label="Historical Crisis Drawdown Waterfall Chart"
              onMouseLeave={() => setHoveredWaterfallStep(null)}
            >
              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {waterfallChart.ticks.map((tick) => {
                const yPos = waterfallChart.yScale(tick);
                const isZero = Math.abs(tick) < 1e-6;
                return (
                  <g key={tick}>
                    <line
                      x1={waterfallChart.margin.left}
                      x2={waterfallChart.width - waterfallChart.margin.right}
                      y1={yPos}
                      y2={yPos}
                      stroke="var(--text-primary)"
                      strokeOpacity={isZero ? 0.28 : 0.08}
                      strokeDasharray={isZero ? undefined : '3 4'}
                      strokeWidth={isZero ? 1.2 : 1}
                    />
                    <text
                      x={waterfallChart.margin.left - 10}
                      y={yPos + 3.5}
                      textAnchor="end"
                      fill="var(--text-primary)"
                      fillOpacity={0.62}
                      fontSize="10.5"
                      className="mono"
                    >
                      {formatCompactCurrency(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Connector Lines between sequential waterfall steps */}
              {waterfallChart.steps.map((step, idx) => {
                if (idx >= waterfallChart.steps.length - 1) return null;
                const nextStep = waterfallChart.steps[idx + 1];
                const x1 = (waterfallChart.xScale(step.key) ?? 0) + waterfallChart.bandwidth;
                const x2 = waterfallChart.xScale(nextStep.key) ?? 0;
                const connectorY = waterfallChart.yScale(step.end);
                return (
                  <line
                    key={`conn-${step.key}`}
                    x1={x1}
                    x2={x2}
                    y1={connectorY}
                    y2={connectorY}
                    stroke="var(--text-primary)"
                    strokeOpacity={0.28}
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                );
              })}

              {/* Waterfall Bars */}
              {waterfallChart.steps.map((step) => {
                const x = waterfallChart.xScale(step.key) ?? 0;
                const yTop = waterfallChart.yScale(Math.max(step.start, step.end));
                const yBottom = waterfallChart.yScale(Math.min(step.start, step.end));
                const rawHeight = yBottom - yTop;
                const barHeight = Math.max(2.5, rawHeight);
                const barY = rawHeight < 2.5 ? yTop - 1.25 : yTop;

                const isHovered = hoveredWaterfallStep?.key === step.key;
                const fill =
                  step.kind === 'loss'
                    ? 'var(--loss-red)'
                    : step.kind === 'gain'
                    ? 'var(--profit-green)'
                    : step.key === 'projected'
                    ? activeStress.projected_portfolio_value >= activeStress.initial_portfolio_value
                      ? 'var(--profit-green)'
                      : 'var(--loss-red)'
                    : 'var(--text-primary)';

                const fillOpacity =
                  step.kind === 'total' && step.key === 'initial'
                    ? isHovered
                      ? 0.92
                      : 0.78
                    : step.kind === 'neutral'
                    ? isHovered
                      ? 0.55
                      : 0.35
                    : isHovered
                    ? 1
                    : 0.86;

                const deltaLabel =
                  step.kind === 'total'
                    ? formatCompactCurrency(step.delta)
                    : `${step.delta > 0 ? '+' : ''}${formatCompactCurrency(step.delta)}`;

                const labelY = Math.max(14, barY - 7);
                const centerX = x + waterfallChart.bandwidth / 2;

                return (
                  <g
                    key={step.key}
                    className="waterfall-bar-group"
                    onMouseEnter={() =>
                      setHoveredWaterfallStep({
                        key: step.key,
                        label: step.label,
                        delta: step.delta,
                        pctOfInitial: step.pctOfInitial,
                        end: step.end,
                        kind: step.kind,
                        xPct: (centerX / waterfallChart.width) * 100,
                        yPct: (barY / waterfallChart.height) * 100,
                      })
                    }
                  >
                    {/* Invisible full-column hit target for easy hover */}
                    <rect
                      x={x - 6}
                      y={waterfallChart.margin.top}
                      width={waterfallChart.bandwidth + 12}
                      height={waterfallChart.height - waterfallChart.margin.top - waterfallChart.margin.bottom}
                      fill="transparent"
                    />
                    <rect
                      x={x}
                      y={barY}
                      width={waterfallChart.bandwidth}
                      height={barHeight}
                      rx={4}
                      fill={fill}
                      fillOpacity={fillOpacity}
                      stroke={isHovered ? 'var(--text-primary)' : 'none'}
                      strokeWidth={isHovered ? 1.5 : 0}
                    />
                    {/* Value Label above bar */}
                    <text
                      x={centerX}
                      y={labelY}
                      textAnchor="middle"
                      fill={
                        step.kind === 'loss'
                          ? 'var(--loss-red)'
                          : step.kind === 'gain'
                          ? 'var(--profit-green)'
                          : 'var(--text-primary)'
                      }
                      fontSize="11"
                      fontWeight="700"
                      className="mono"
                    >
                      {deltaLabel}
                    </text>
                    {/* X-Axis Category Label */}
                    <text
                      x={centerX}
                      y={waterfallChart.height - waterfallChart.margin.bottom + 20}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fillOpacity={isHovered ? 1 : 0.78}
                      fontSize="11"
                      fontWeight={isHovered ? '700' : '600'}
                    >
                      {step.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredWaterfallStep && (
              <div
                className="waterfall-tooltip"
                style={{
                  left: `${Math.min(82, Math.max(18, hoveredWaterfallStep.xPct))}%`,
                  top: `${Math.max(8, hoveredWaterfallStep.yPct - 4)}%`,
                }}
              >
                <div className="wf-tt-title">{hoveredWaterfallStep.label}</div>
                <div
                  className={`wf-tt-val mono ${
                    hoveredWaterfallStep.kind === 'loss'
                      ? 'loss'
                      : hoveredWaterfallStep.kind === 'gain'
                      ? 'gain'
                      : ''
                  }`}
                >
                  {hoveredWaterfallStep.kind !== 'total' && hoveredWaterfallStep.delta > 0 ? '+' : ''}
                  {formatCurrency(hoveredWaterfallStep.delta)}
                </div>
                <div className="wf-tt-meta mono">
                  {hoveredWaterfallStep.kind !== 'total' && hoveredWaterfallStep.pctOfInitial > 0 ? '+' : ''}
                  {hoveredWaterfallStep.pctOfInitial.toFixed(2)}% of initial · Level: {formatCurrency(hoveredWaterfallStep.end)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Multi-Crisis Side-by-Side Comparison Matrix */}
      {activeStress?.all_scenario_comparisons && activeStress.all_scenario_comparisons.length > 0 && (
        <div className="stress-comparison-card">
          <div className="comparison-header">
            <div>
              <h4 className="comparison-title">Multi-Crisis Side-by-Side Vulnerability Matrix</h4>
              <div className="comparison-desc">
                Simulated portfolio performance across all 5 benchmark historical shocks under current consolidated holdings.
              </div>
            </div>
          </div>

          <div className="comparison-table-wrapper">
            <table className="comparison-table mobile-card-table">
              <thead>
                <tr>
                  <th>Historical Crisis</th>
                  <th>Period</th>
                  <th>Nifty Benchmark Drop</th>
                  <th>Portfolio Drawdown %</th>
                  <th>Simulated Capital Loss</th>
                  <th>Resilience Verdict</th>
                  <th>Recovery Time</th>
                </tr>
              </thead>
              <tbody>
                {activeStress.all_scenario_comparisons.map((c: any) => (
                  <tr
                    key={c.scenario_id}
                    className={c.scenario_id === selectedStressScenario ? 'highlight-row' : ''}
                    onClick={() => handleScenarioSelect(c.scenario_id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="strong">{c.name}</td>
                    <td className="text-muted text-xs" data-label="Period">{c.date_range}</td>
                    <td className="mono text-red" data-label="Nifty Drop">{c.broad_market_shock_pct}%</td>
                    <td className="mono text-red strong" data-label="Portfolio DD">{c.portfolio_simulated_loss_pct}%</td>
                    <td className="mono text-red" data-label="Capital Loss">{formatCurrency(c.portfolio_simulated_loss_rupee)}</td>
                    <td data-label="Resilience">
                      <span className={`status-pill-small ${
                        c.resilience_rating === 'CRITICAL_VULNERABILITY' ? 'red' :
                        c.resilience_rating === 'ELEVATED_RISK' ? 'amber' :
                        c.resilience_rating === 'MODERATE_DEFENSE' ? 'cyan' : 'green'
                      }`}>
                        {c.resilience_rating.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="mono text-cyan" data-label="Recovery">{c.recovery_months} mo</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Sector-by-Sector Drawdown Impact Sieve */}
      {activeStress?.sector_impacts && activeStress.sector_impacts.length > 0 && (
        <div className="stress-sectors-card">
          <div className="sectors-card-header">
            <h4 className="sectors-title">Look-Through Sector Drawdown Sieve ({activeStress.selected_scenario?.name})</h4>
            <div className="sectors-desc">
              Sector vulnerability ordered by capital destruction magnitude across consolidated direct Equities and Mutual Funds.
            </div>
          </div>

          <div className="stress-sectors-table-wrapper">
            <table className="stress-sectors-table mobile-card-table">
              <thead>
                <tr>
                  <th>Sector</th>
                  <th>Pre-Shock Value (Weight %)</th>
                  <th>Simulated Sector Shock %</th>
                  <th>Net Capital Impact</th>
                  <th>Post-Shock Value</th>
                  <th>Demat vs MF Loss Split</th>
                </tr>
              </thead>
              <tbody>
                {sectorImpactsPagination.paginatedItems.map((sec: any) => {
                  const isGain = sec.simulated_shock_pct > 0;
                  return (
                    <tr key={sec.sector}>
                      <td className="strong">{sec.sector}</td>
                      <td className="mono" data-label="Pre-Shock Value">
                        {formatCurrency(sec.initial_value)} ({sec.initial_weight_pct}%)
                      </td>
                      <td className={`mono ${isGain ? 'text-green' : 'text-red'} strong`} data-label="Sector Shock %">
                        {isGain ? `+${sec.simulated_shock_pct}%` : `${sec.simulated_shock_pct}%`}
                      </td>
                      <td className={`mono ${isGain ? 'text-green' : 'text-red'} strong`} data-label="Net Capital Impact">
                        {formatCurrency(sec.simulated_pnl_rupee)}
                      </td>
                      <td className="mono" data-label="Post-Shock Value">{formatCurrency(sec.post_shock_value)}</td>
                      <td className="text-xs text-muted mono mobile-span-full" data-label="Demat vs MF Split">
                        Demat: {formatCurrency(sec.direct_loss)} | MF: {formatCurrency(sec.mf_loss)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(activeStress?.sector_impacts?.length || 0) > 0 && (
            <TablePagination
              currentPage={sectorImpactsPagination.currentPage}
              totalItems={sectorImpactsPagination.totalItems}
              pageSize={sectorImpactsPagination.pageSize}
              onPageChange={sectorImpactsPagination.setCurrentPage}
              onPageSizeChange={sectorImpactsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50]}
            />
          )}
        </div>
      )}

      {/* 6. Crisis Defensive Hedging Blueprint Card */}
      {activeStress?.defensive_hedging_blueprint && (
        <div className="stress-hedging-blueprint-card">
          <div className="blueprint-header">
            <div className="blueprint-icon-box">
              <ShieldCheck size={20} className="text-cyan" />
            </div>
            <div>
              <h4 className="blueprint-title">Crisis Defensive Hedging &amp; Black Swan Blueprint</h4>
              <div className="blueprint-desc">
                Institutional capital protection measures to floor peak drawdown during severe macroeconomic contractions.
              </div>
            </div>
          </div>

          <div className="blueprint-hedge-grid">
            <div className="blueprint-hedge-box">
              <div className="hedge-box-top">
                <span className="hedge-box-title">NIFTY Put Option Downside Floor</span>
                <span className="hedge-box-badge mono cyan">Derivative Shield</span>
              </div>
              <div className="hedge-box-metric">
                <span className="h-val mono text-cyan">{activeStress.defensive_hedging_blueprint.nifty_put_hedge_lots} Lots</span>
                <span className="h-lbl">NIFTY ATM Puts ({activeStress.defensive_hedging_blueprint.nifty_put_hedge_lots * 25} units)</span>
              </div>
              <div className="hedge-box-sub">
                Insures 75% of total portfolio equity against tail risk crash scenarios without triggering capital gains sale of stocks.
              </div>
            </div>

            <div className="blueprint-hedge-box">
              <div className="hedge-box-top">
                <span className="hedge-box-title">Gold ETF Macro Buffer</span>
                <span className="hedge-box-badge mono amber">GOLDBEES</span>
              </div>
              <div className="hedge-box-metric">
                <span className="h-val mono text-amber">
                  {formatCurrency(activeStress.defensive_hedging_blueprint.suggested_gold_buffer)}
                </span>
                <span className="h-lbl">12.0% Target Portfolio Weight</span>
              </div>
              <div className="hedge-box-sub">
                Counter-cyclical store of value providing non-correlated positive alpha during stagflationary shocks.
              </div>
            </div>

            <div className="blueprint-hedge-box">
              <div className="hedge-box-top">
                <span className="hedge-box-title">Liquid Cash Deployment Reserve</span>
                <span className="hedge-box-badge mono green">LIQUIDBEES</span>
              </div>
              <div className="hedge-box-metric">
                <span className="h-val mono text-green">
                  {formatCurrency(activeStress.defensive_hedging_blueprint.suggested_cash_reserve)}
                </span>
                <span className="h-lbl">10.0% Liquidity Cushion</span>
              </div>
              <div className="hedge-box-sub">
                Guaranteed liquidity buffer for aggressive "buy-the-dip" reinvestment at cycle troughs.
              </div>
            </div>
          </div>

          <div className="blueprint-action-summary">
            <div>{activeStress.defensive_hedging_blueprint.actionable_takeaway}</div>
            <button
              type="button"
              className="blueprint-cta-btn"
              onClick={() => navigate('/lab/hedge')}
            >
              <span>Open Derivatives Hedging Terminal</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
