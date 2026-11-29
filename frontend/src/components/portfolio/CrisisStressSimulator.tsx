import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { formatCurrency } from '../../utils/formatters';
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
            <table className="comparison-table">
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
                    <td className="text-muted text-xs">{c.date_range}</td>
                    <td className="mono text-red">{c.broad_market_shock_pct}%</td>
                    <td className="mono text-red strong">{c.portfolio_simulated_loss_pct}%</td>
                    <td className="mono text-red">{formatCurrency(c.portfolio_simulated_loss_rupee)}</td>
                    <td>
                      <span className={`status-pill-small ${
                        c.resilience_rating === 'CRITICAL_VULNERABILITY' ? 'red' :
                        c.resilience_rating === 'ELEVATED_RISK' ? 'amber' :
                        c.resilience_rating === 'MODERATE_DEFENSE' ? 'cyan' : 'green'
                      }`}>
                        {c.resilience_rating.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="mono text-cyan">{c.recovery_months} mo</td>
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
            <table className="stress-sectors-table">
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
                      <td className="mono">
                        {formatCurrency(sec.initial_value)} ({sec.initial_weight_pct}%)
                      </td>
                      <td className={`mono ${isGain ? 'text-green' : 'text-red'} strong`}>
                        {isGain ? `+${sec.simulated_shock_pct}%` : `${sec.simulated_shock_pct}%`}
                      </td>
                      <td className={`mono ${isGain ? 'text-green' : 'text-red'} strong`}>
                        {formatCurrency(sec.simulated_pnl_rupee)}
                      </td>
                      <td className="mono">{formatCurrency(sec.post_shock_value)}</td>
                      <td className="text-xs text-muted mono">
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
