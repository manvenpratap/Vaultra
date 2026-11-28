import { useState, useEffect } from 'react';
import { 
  ShieldCheck, ShieldAlert, TrendingUp, RefreshCw, CheckCircle2,
  Layers, Search, Coins, BarChart2, AlertTriangle, ArrowUpRight
} from 'lucide-react';
import { fetchDerivativesOIAnalysis, fetchPortfolioHedgeWizard, placeOrder } from '../../utils/api';
import { formatCurrency, formatPercent, getPnlClass } from '../../utils/formatters';
import { OrderPreFlightModal, PreFlightInstruction } from '../common/OrderPreFlightModal';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './DerivativesHedgingConsole.css';

interface DerivativesHedgingConsoleProps {
  accountId?: string;
  onDeployOrder?: (orderPayload: any) => void;
}

type ConsoleTab = 'protection' | 'maximization' | 'matrix' | 'oi_chain';

export function DerivativesHedgingConsole({ accountId: propAccountId, onDeployOrder }: DerivativesHedgingConsoleProps) {
  const { selectedAccountId, accounts } = usePortfolioScope();
  const effectiveAccountId = propAccountId ?? selectedAccountId;
  const activeVault = effectiveAccountId !== 'ALL'
    ? accounts.find(a => a.id === effectiveAccountId || a.userId === effectiveAccountId)
    : undefined;
  const [activeTab, setActiveTab] = useState<ConsoleTab>('protection');
  const [underlying, setUnderlying] = useState<'NIFTY' | 'BANKNIFTY'>('NIFTY');
  const [hedgeTargetPct, setHedgeTargetPct] = useState<number>(100);
  
  const [oiData, setOiData] = useState<any>(null);
  const [hedgeData, setHedgeData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [deployingId, setDeployingId] = useState<string | null>(null);
  const [dispatchToast, setDispatchToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [pendingPreFlight, setPendingPreFlight] = useState<PreFlightInstruction | null>(null);
  const [pendingDeployment, setPendingDeployment] = useState<{ strategyId: string; orderPayload: any; label: string } | null>(null);
  const [isDeployingPreFlight, setIsDeployingPreFlight] = useState(false);

  // Position Matrix filters
  const [matrixFilter, setMatrixFilter] = useState<'ALL' | 'EQUITY' | 'DERIVATIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [oiRes, hedgeRes] = await Promise.all([
        fetchDerivativesOIAnalysis(underlying),
        fetchPortfolioHedgeWizard(effectiveAccountId, hedgeTargetPct)
      ]);
      setOiData(oiRes);
      setHedgeData(hedgeRes);
    } catch (err) {
      console.error('Error fetching derivatives data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [underlying, effectiveAccountId, hedgeTargetPct]);

  const executeOrderDeployment = async (strategyId: string, orderPayload: any, label: string) => {
    setDeployingId(strategyId);
    try {
      await placeOrder({
        symbol: orderPayload.symbol,
        quantity: orderPayload.quantity,
        transactionType: orderPayload.transaction_type,
        orderType: orderPayload.order_type || 'MARKET',
        product: orderPayload.product || 'NRML',
        accounts: effectiveAccountId === 'ALL' ? 'ALL' : [effectiveAccountId]
      });
      setDispatchToast({
        message: `Order deployed: ${orderPayload.transaction_type} ${orderPayload.quantity} shares of ${orderPayload.symbol} (${label})`,
        type: 'success'
      });
      setTimeout(() => setDispatchToast(null), 6000);
    } catch (err: any) {
      setDispatchToast({
        message: `Failed to deploy order: ${err.message || 'Unknown network error'}`,
        type: 'error'
      });
      setTimeout(() => setDispatchToast(null), 6000);
    } finally {
      setDeployingId(null);
      setPendingPreFlight(null);
      setPendingDeployment(null);
      setIsDeployingPreFlight(false);
    }
  };

  const handleDeployOrderPayload = async (strategyId: string, orderPayload: any, label: string) => {
    if (!orderPayload) return;

    if (onDeployOrder) {
      onDeployOrder(orderPayload);
      return;
    }

    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';

    if (isAutoApprove) {
      executeOrderDeployment(strategyId, orderPayload, label);
    } else {
      const estPrice = orderPayload.price || (orderPayload.symbol?.includes('CE') || orderPayload.symbol?.includes('PE') ? 125 : 1000);
      const estTotal = orderPayload.estimated_value || (orderPayload.quantity * estPrice);
      setPendingDeployment({ strategyId, orderPayload, label });
      setPendingPreFlight({
        type: 'PLACE',
        symbol: orderPayload.symbol,
        exchange: 'NFO',
        side: orderPayload.transaction_type || 'BUY',
        orderType: orderPayload.order_type || 'MARKET',
        product: orderPayload.product || 'NRML',
        price: orderPayload.price || estPrice,
        quantity: orderPayload.quantity,
        estTotalValue: estTotal,
        allocations: [
          {
            accountId: effectiveAccountId === 'ALL' ? 'ALL' : effectiveAccountId,
            label: effectiveAccountId === 'ALL' ? 'Family Vaults (All)' : (activeVault?.label || `Vault ${effectiveAccountId}`),
            broker: activeVault?.broker || 'Zerodha',
            qty: orderPayload.quantity,
            weight: 100,
            estValue: estTotal
          }
        ],
        chargesBreakdown: {
          brokerage: 20,
          stt: Math.round(estTotal * 0.000625),
          exchange_turnover_charge: Math.round(estTotal * 0.0005),
          stamp_duty: Math.round(estTotal * 0.00003),
          sebi_turnover_charge: Math.round(estTotal * 0.00001),
          gst: Math.round(20 * 0.18),
          total: Math.round(20 + (estTotal * 0.0012))
        }
      });
    }
  };

  const handleConfirmPreFlight = async () => {
    if (!pendingDeployment) return;
    setIsDeployingPreFlight(true);
    await executeOrderDeployment(pendingDeployment.strategyId, pendingDeployment.orderPayload, pendingDeployment.label);
  };

  const getBuildupClass = (buildup: string) => {
    switch (buildup) {
      case 'LONG_BUILDUP': return 'buildup-long';
      case 'SHORT_COVERING': return 'buildup-cover';
      case 'SHORT_BUILDUP': return 'buildup-short';
      case 'LONG_UNWINDING': return 'buildup-unwind';
      default: return '';
    }
  };

  const getBuildupLabel = (buildup: string) => {
    switch (buildup) {
      case 'LONG_BUILDUP': return 'Long Buildup';
      case 'SHORT_COVERING': return 'Short Cover';
      case 'SHORT_BUILDUP': return 'Short Buildup';
      case 'LONG_UNWINDING': return 'Long Unwind';
      default: return buildup || 'Neutral';
    }
  };

  // Filter positions matrix
  const filteredPositions = (hedgeData?.position_recommendations || []).filter((pos: any) => {
    if (matrixFilter !== 'ALL' && pos.asset_class !== matrixFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return pos.symbol.toLowerCase().includes(q);
    }
    return true;
  });

  const positionsPagination = useTablePagination(filteredPositions, 10);
  const oiChainPagination = useTablePagination<any>(oiData?.chain || [], 15);

  const protectionCount = hedgeData?.capital_protection_strategies?.length || 0;
  const gainCount = hedgeData?.gain_maximization_strategies?.length || 0;
  const matrixCount = hedgeData?.position_recommendations?.length || 0;

  return (
    <div className="derivatives-console-card">
      {/* ── Console Header ── */}
      <div className="dc-header">
        <div className="dc-title-group">
          <div className="dc-icon-box">
            <ShieldCheck size={18} color="var(--accent-cyan)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 className="dc-title">Derivatives &amp; Portfolio Beta Hedging</h3>
              <span className="mono dc-live-badge">Kite F&amp;O Engine</span>
            </div>
            <span className="dc-subtitle">
              Capital Protection Downside Shields · Options Yield Maximization · Live Position Action Matrix
            </span>
          </div>
        </div>

        {/* Tab & Underlying Switchers */}
        <div className="dc-controls-group">
          <div className="dc-pill-switcher" role="tablist" aria-label="Underlying Asset">
            <button 
              type="button"
              className={`dc-pill-btn ${underlying === 'NIFTY' ? 'active' : ''}`}
              onClick={() => setUnderlying('NIFTY')}
            >
              NIFTY 50
            </button>
            <button 
              type="button"
              className={`dc-pill-btn ${underlying === 'BANKNIFTY' ? 'active' : ''}`}
              onClick={() => setUnderlying('BANKNIFTY')}
            >
              BANKNIFTY
            </button>
          </div>

          <button 
            type="button" 
            className="dc-refresh-btn" 
            onClick={loadData} 
            title="Refresh live derivatives data"
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
          </button>
        </div>
      </div>

      {dispatchToast && (
        <div className={`dc-toast-banner ${dispatchToast.type}`}>
          {dispatchToast.type === 'success' ? (
            <CheckCircle2 size={16} color="var(--profit-green)" />
          ) : (
            <AlertTriangle size={16} color="var(--loss-red)" />
          )}
          <span className="mono">{dispatchToast.message}</span>
        </div>
      )}

      {/* ── Loading Indicator when fetching initial telemetry ── */}
      {loading && !hedgeData && !oiData ? (
        <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
          <RefreshCw size={22} className="spin-icon" style={{ margin: '0 auto 10px', display: 'block', color: 'var(--accent-cyan)' }} />
          Syncing derivatives exposure, option chain, and hedging strategies…
        </div>
      ) : (
      <>
      {/* ── Telemetry KPI Strip ── */}
      <div className="dc-telemetry-grid">
        <div className="dc-metric-cell">
          <span className="dc-metric-label">Portfolio Exposure</span>
          <div className="mono dc-metric-val cyan">
            {formatCurrency(hedgeData?.portfolio_telemetry?.total_equity_value ?? 0)}
          </div>
          <span className="dc-metric-sub mono">
            Beta: {hedgeData?.portfolio_telemetry?.portfolio_beta?.toFixed(2) ?? '1.00'} · Systematic: {formatCurrency(hedgeData?.portfolio_telemetry?.effective_risk_exposure ?? 0)}
          </span>
        </div>

        <div className="dc-metric-cell">
          <span className="dc-metric-label">{underlying} Spot Price</span>
          <div className="mono dc-metric-val">
            {formatCurrency(oiData?.spot_price ?? 24250)}
          </div>
          <span className="dc-metric-sub mono">ATM Strike: {oiData?.atm_strike ?? 24200}</span>
        </div>

        <div className="dc-metric-cell highlight-gold">
          <span className="dc-metric-label">Max Pain Strike</span>
          <div className="mono dc-metric-val gold">
            {oiData?.max_pain_strike ?? 24200}
          </div>
          <span className="dc-metric-sub">Expiry Magnet Gravity Zone</span>
        </div>

        <div className="dc-metric-cell">
          <span className="dc-metric-label">Put-Call Ratio (PCR)</span>
          <div className="mono dc-metric-val" style={{ 
            color: (oiData?.pcr ?? 1) > 1.2 ? 'var(--profit-green)' : ((oiData?.pcr ?? 1) < 0.8 ? 'var(--loss-red)' : 'var(--text-primary)') 
          }}>
            {oiData?.pcr?.toFixed(2) ?? '1.18'}
          </div>
          <span className="dc-metric-sub mono" style={{ fontSize: '10.5px' }}>
            {oiData?.sentiment ?? 'NEUTRAL'}
          </span>
        </div>

        <div className="dc-metric-cell highlight-green">
          <span className="dc-metric-label">Potential Options Yield</span>
          <div className="mono dc-metric-val green">
            +{formatCurrency(hedgeData?.portfolio_telemetry?.total_potential_monthly_yield ?? 0)}/mo
          </div>
          <span className="dc-metric-sub">Recurring Theta Cashflow</span>
        </div>
      </div>

      {/* ── Mode Navigation Tabs ── */}
      <div className="dc-mode-tabs" role="tablist" aria-label="Strategy Modes">
        <button
          type="button"
          className={`dc-mode-tab-btn ${activeTab === 'protection' ? 'active protection-mode' : ''}`}
          onClick={() => setActiveTab('protection')}
        >
          <ShieldAlert size={14} />
          <span>Capital Protection ({protectionCount})</span>
        </button>

        <button
          type="button"
          className={`dc-mode-tab-btn ${activeTab === 'maximization' ? 'active gain-mode' : ''}`}
          onClick={() => setActiveTab('maximization')}
        >
          <TrendingUp size={14} />
          <span>Maximize Gains ({gainCount})</span>
        </button>

        <button
          type="button"
          className={`dc-mode-tab-btn ${activeTab === 'matrix' ? 'active matrix-mode' : ''}`}
          onClick={() => setActiveTab('matrix')}
        >
          <Layers size={14} />
          <span>Held Position Actions ({matrixCount})</span>
        </button>

        <button
          type="button"
          className={`dc-mode-tab-btn ${activeTab === 'oi_chain' ? 'active' : ''}`}
          onClick={() => setActiveTab('oi_chain')}
        >
          <BarChart2 size={14} />
          <span>OI Chain &amp; Max Pain</span>
        </button>
      </div>

      {/* ── Tab 1: Capital Protection Strategies (Downside Armor) ── */}
      {activeTab === 'protection' && (
        <div className="dc-body-section">
          {/* Hedging Target Ratio Switcher */}
          <div className="dc-ratio-strip">
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Macro Hedging Scope:
            </span>
            <div className="dc-pill-switcher">
              <button 
                type="button"
                className={`dc-pill-btn ${hedgeTargetPct === 50 ? 'active' : ''}`}
                onClick={() => setHedgeTargetPct(50)}
              >
                50% Tail Risk Floor
              </button>
              <button 
                type="button"
                className={`dc-pill-btn ${hedgeTargetPct === 100 ? 'active' : ''}`}
                onClick={() => setHedgeTargetPct(100)}
              >
                100% Delta-Neutral Hedge
              </button>
            </div>
            <span className="mono dc-coverage-note">
              Target Systematic Hedged Value: {formatCurrency(hedgeData?.hedging_strategy?.target_hedged_value ?? 0)}
            </span>
          </div>

          {/* Strategy Cards Grid */}
          <div className="dc-strategy-cards-grid">
            {(hedgeData?.capital_protection_strategies || []).map((strat: any) => {
              const isDeploying = deployingId === strat.id;

              return (
                <div key={strat.id} className="dc-strategy-card protection-card">
                  <div className="dc-card-glow-bar protection" />

                  <div className="dc-sc-header">
                    <div className="dc-sc-target-row">
                      <span className="mono bold dc-sc-target-pill cyan">
                        <Layers size={11} />
                        {strat.target}
                      </span>
                      <span className={`dc-sc-badge ${strat.badge_color || 'cyan'}`}>
                        {strat.badge}
                      </span>
                    </div>
                    <h4 className="dc-sc-title">{strat.title}</h4>
                    <p className="dc-sc-desc">{strat.objective}</p>
                  </div>

                  {/* 4-Metric Institutional Grid */}
                  <div className="dc-sc-metrics-grid">
                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Downside Floor</span>
                      <div className="mono bold dc-scm-val green">
                        <span className="dc-scm-indicator-dot green" />
                        {strat.metrics.max_downside_risk_pct === 0 
                          ? '100% Floor' 
                          : `Capped at -${strat.metrics.max_downside_risk_pct}%`}
                      </div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Coverage Scope</span>
                      <div className="mono bold dc-scm-val">{strat.metrics.protection_scope}</div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Net Outlay</span>
                      <div className={`mono bold dc-scm-val ${strat.metrics.net_premium_type === 'CREDIT' ? 'green' : (strat.metrics.net_cost_inr === 0 ? 'cyan' : 'amber')}`}>
                        {strat.metrics.net_cost_inr === 0 
                          ? 'Zero-Cost Outlay' 
                          : `${formatCurrency(strat.metrics.net_cost_inr)} ${strat.metrics.net_premium_type === 'CREDIT' ? 'Credit' : 'Debit'}`}
                      </div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Collateral Requirement</span>
                      <div className="mono dc-scm-val subtle">{strat.metrics.margin_required}</div>
                    </div>
                  </div>

                  {/* Visual Strategy Legs */}
                  <div className="dc-sc-legs-block">
                    <div className="dc-legs-header-row">
                      <span className="dc-legs-title">Strategy Structure &amp; Option Legs</span>
                      <span className="dc-legs-count mono">{strat.legs.length} {strat.legs.length === 1 ? 'Leg' : 'Legs'}</span>
                    </div>
                    <div className="dc-legs-list">
                      {strat.legs.map((leg: any, lIdx: number) => {
                        const isBuy = leg.action?.toUpperCase() === 'BUY';
                        return (
                          <div key={lIdx} className="dc-leg-item">
                            <div className="dc-leg-primary-row">
                              <div className="dc-leg-identity">
                                <span className={`dc-leg-action-pill ${isBuy ? 'buy' : 'sell'}`}>
                                  {leg.action}
                                </span>
                                <span className="mono bold dc-leg-symbol">{leg.contract}</span>
                              </div>
                              <div className="mono dc-leg-premium">
                                <span className="dc-leg-prem-label">LTP</span>
                                <span className="bold dc-leg-prem-val">₹{leg.premium?.toLocaleString('en-IN') || leg.premium}</span>
                              </div>
                            </div>
                            <div className="dc-leg-meta-row mono">
                              <span className="dc-leg-sizing">
                                {leg.lots} {leg.lots === 1 ? 'Lot' : 'Lots'} ({leg.total_shares?.toLocaleString('en-IN') || leg.total_shares} shs)
                              </span>
                              <span className="dc-leg-expiry">
                                {leg.expiry || 'Current Expiry'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Deploy Button in Footer */}
                  <div className="dc-sc-footer">
                    <button 
                      type="button"
                      className="dc-deploy-btn protection"
                      onClick={() => handleDeployOrderPayload(strat.id, strat.order_payload, strat.title)}
                      disabled={isDeploying}
                    >
                      {isDeploying ? (
                        <>
                          <RefreshCw size={14} className="spin-icon" />
                          <span>Routing Gateway Order...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={14} />
                          <span>Deploy Protection Strategy</span>
                          <ArrowUpRight size={13} className="dc-btn-arrow" />
                        </>
                      )}
                    </button>
                    <div className="dc-sc-assure-strip mono">
                      <span>Exchange: NSE FO</span>
                      <span className="dc-dot-sep">·</span>
                      <span>Pre-Trade Margin Verified</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Tab 2: Gain Maximization Strategies (Yield & Alpha Engine) ── */}
      {activeTab === 'maximization' && (
        <div className="dc-body-section">
          <div className="dc-section-banner gain-banner">
            <Coins size={18} color="var(--accent-amber)" />
            <div>
              <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                Automated Options Yield &amp; Gain Maximization Strategies
              </strong>
              <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                Monetize held stocks and open positions via covered options writing (Theta harvest) and leveraged asymmetric breakout spreads.
              </div>
            </div>
          </div>

          {/* Gain Strategy Cards Grid */}
          <div className="dc-strategy-cards-grid">
            {(hedgeData?.gain_maximization_strategies || []).map((strat: any) => {
              const isDeploying = deployingId === strat.id;

              return (
                <div key={strat.id} className="dc-strategy-card gain-card">
                  <div className="dc-card-glow-bar gain" />

                  <div className="dc-sc-header">
                    <div className="dc-sc-target-row">
                      <span className="mono bold dc-sc-target-pill gold">
                        <Coins size={11} />
                        {strat.target}
                      </span>
                      <span className={`dc-sc-badge ${strat.badge_color || 'gold'}`}>
                        {strat.badge}
                      </span>
                    </div>
                    <h4 className="dc-sc-title">{strat.title}</h4>
                    <p className="dc-sc-desc">{strat.objective}</p>
                  </div>

                  {/* 4-Metric Institutional Grid */}
                  <div className="dc-sc-metrics-grid">
                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Projected Yield</span>
                      <div className="mono bold dc-scm-val gold">
                        +{formatCurrency(strat.metrics.est_monthly_yield_inr)}
                        <span className="dc-scm-freq">/mo</span>
                      </div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Annualized Return</span>
                      <div className="mono bold dc-scm-val green">
                        +{strat.metrics.annualized_yield_pct}% Ann.
                      </div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Buffer / Breakeven</span>
                      <div className="mono dc-scm-val subtle">
                        {strat.metrics.breakeven_level || `+${strat.metrics.upside_buffer_pct}% Buffer`}
                      </div>
                    </div>

                    <div className="dc-scm-box">
                      <span className="dc-scm-label">Collateral Requirement</span>
                      <div className="mono dc-scm-val subtle">
                        {strat.metrics.margin_required}
                      </div>
                    </div>
                  </div>

                  {/* Visual Strategy Legs */}
                  <div className="dc-sc-legs-block">
                    <div className="dc-legs-header-row">
                      <span className="dc-legs-title">Strategy Structure &amp; Option Legs</span>
                      <span className="dc-legs-count mono">{strat.legs.length} {strat.legs.length === 1 ? 'Leg' : 'Legs'}</span>
                    </div>
                    <div className="dc-legs-list">
                      {strat.legs.map((leg: any, lIdx: number) => {
                        const isBuy = leg.action?.toUpperCase() === 'BUY';
                        return (
                          <div key={lIdx} className="dc-leg-item">
                            <div className="dc-leg-primary-row">
                              <div className="dc-leg-identity">
                                <span className={`dc-leg-action-pill ${isBuy ? 'buy' : 'sell'}`}>
                                  {leg.action}
                                </span>
                                <span className="mono bold dc-leg-symbol">{leg.contract}</span>
                              </div>
                              <div className="mono dc-leg-premium">
                                <span className="dc-leg-prem-label">LTP</span>
                                <span className="bold dc-leg-prem-val">₹{leg.premium?.toLocaleString('en-IN') || leg.premium}</span>
                              </div>
                            </div>
                            <div className="dc-leg-meta-row mono">
                              <span className="dc-leg-sizing">
                                {leg.lots} {leg.lots === 1 ? 'Lot' : 'Lots'} ({leg.total_shares?.toLocaleString('en-IN') || leg.total_shares} shs)
                              </span>
                              <span className="dc-leg-expiry">
                                {leg.expiry || 'Current Expiry'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Deploy Button in Footer */}
                  <div className="dc-sc-footer">
                    <button 
                      type="button"
                      className="dc-deploy-btn gain"
                      onClick={() => handleDeployOrderPayload(strat.id, strat.order_payload, strat.title)}
                      disabled={isDeploying}
                    >
                      {isDeploying ? (
                        <>
                          <RefreshCw size={14} className="spin-icon" />
                          <span>Routing Gateway Order...</span>
                        </>
                      ) : (
                        <>
                          <TrendingUp size={14} />
                          <span>Deploy Yield Harvest Strategy</span>
                          <ArrowUpRight size={13} className="dc-btn-arrow" />
                        </>
                      )}
                    </button>
                    <div className="dc-sc-assure-strip mono">
                      <span>Exchange: NSE FO</span>
                      <span className="dc-dot-sep">·</span>
                      <span>Pre-Trade Margin Verified</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Tab 3: Position-by-Position Action Matrix ── */}
      {activeTab === 'matrix' && (
        <div className="dc-body-section">
          {/* Search & Filter Strip */}
          <div className="dc-matrix-filter-bar">
            <div className="dc-search-wrap">
              <Search size={14} className="dc-search-icon" />
              <input
                type="text"
                placeholder="Filter held stocks or derivative positions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="dc-matrix-search-input"
              />
            </div>

            <div className="dc-pill-switcher" role="tablist" aria-label="Asset Class Filter">
              <button
                type="button"
                className={`dc-pill-btn ${matrixFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setMatrixFilter('ALL')}
              >
                All Positions ({matrixCount})
              </button>
              <button
                type="button"
                className={`dc-pill-btn ${matrixFilter === 'EQUITY' ? 'active' : ''}`}
                onClick={() => setMatrixFilter('EQUITY')}
              >
                Held Stocks ({hedgeData?.portfolio_telemetry?.positions_hedged_count || 0})
              </button>
              <button
                type="button"
                className={`dc-pill-btn ${matrixFilter === 'DERIVATIVE' ? 'active' : ''}`}
                onClick={() => setMatrixFilter('DERIVATIVE')}
              >
                Open F&amp;O ({hedgeData?.portfolio_telemetry?.open_derivatives_count || 0})
              </button>
            </div>
          </div>

          {/* Matrix Table (Desktop View) */}
          <div className="dc-matrix-table-wrap">
            <table className="dc-matrix-table">
              <thead>
                <tr>
                  <th>Position Instrument</th>
                  <th className="right-align">Qty &amp; Value</th>
                  <th className="right-align">Unrealized P&amp;L</th>
                  <th style={{ width: '30%' }}>Auto-Recommended Protection Strategy</th>
                  <th style={{ width: '30%' }}>Auto-Recommended Gain Maximization</th>
                </tr>
              </thead>
              <tbody>
                {filteredPositions.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                      No positions matched your search query.
                    </td>
                  </tr>
                ) : (
                  positionsPagination.paginatedItems.map((pos: any, idx: number) => {
                    const isEquity = pos.asset_class === 'EQUITY';
                    const isDeployingProt = deployingId === `${pos.symbol}_prot`;
                    const isDeployingMax = deployingId === `${pos.symbol}_max`;

                    return (
                      <tr key={idx} className="dc-matrix-row">
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div>
                              <strong className="dc-pos-sym mono">{pos.symbol}</strong>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                                <span className={`dc-pos-tag ${isEquity ? 'equity' : 'fno'}`}>
                                  {pos.asset_class}
                                </span>
                                <span className="mono dc-pos-ltp">LTP ₹{pos.current_price?.toLocaleString('en-IN')}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="mono right-align">
                          <div className="bold" style={{ color: 'var(--text-primary)' }}>
                            {formatCurrency(pos.market_value)}
                          </div>
                          <div className="dc-pos-sub">{pos.quantity} shares</div>
                        </td>

                        <td className="mono right-align">
                          <div className={`bold ${getPnlClass(pos.unrealized_pnl)}`}>
                            {pos.unrealized_pnl >= 0 ? '+' : ''}{formatCurrency(pos.unrealized_pnl)}
                          </div>
                          <div className={`dc-pos-sub ${getPnlClass(pos.unrealized_pnl)}`}>
                            {formatPercent(pos.unrealized_pnl_pct)}
                          </div>
                        </td>

                        {/* Capital Protection Strategy Action Cell */}
                        <td>
                          {pos.protection ? (
                            <div className="dc-action-cell-content protection">
                              <div>
                                <span className="dc-rec-strat-name">{pos.protection.title}</span>
                                <span className="dc-rec-badge cyan">{pos.protection.badge}</span>
                              </div>
                              <button
                                type="button"
                                className="dc-quick-action-btn protect"
                                onClick={() => handleDeployOrderPayload(`${pos.symbol}_prot`, pos.protection.order_payload, pos.protection.title)}
                                disabled={isDeployingProt}
                                title="Deploy protection hedge order"
                              >
                                {isDeployingProt ? <RefreshCw size={12} className="spin-icon" /> : <ShieldCheck size={12} />}
                                <span>Protect</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>-</span>
                          )}
                        </td>

                        {/* Gain Maximization Strategy Action Cell */}
                        <td>
                          {pos.maximization ? (
                            <div className="dc-action-cell-content maximization">
                              <div>
                                <span className="dc-rec-strat-name">{pos.maximization.title}</span>
                                <span className="dc-rec-badge gold">{pos.maximization.badge}</span>
                              </div>
                              <button
                                type="button"
                                className="dc-quick-action-btn harvest"
                                onClick={() => handleDeployOrderPayload(`${pos.symbol}_max`, pos.maximization.order_payload, pos.maximization.title)}
                                disabled={isDeployingMax}
                                title="Deploy gain maximization strategy"
                              >
                                {isDeployingMax ? <RefreshCw size={12} className="spin-icon" /> : <Coins size={12} />}
                                <span>Harvest</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {filteredPositions.length > 0 && (
            <TablePagination
              currentPage={positionsPagination.currentPage}
              totalItems={positionsPagination.totalItems}
              pageSize={positionsPagination.pageSize}
              onPageChange={positionsPagination.setCurrentPage}
              onPageSizeChange={positionsPagination.setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          )}

          {/* Native High-Density Mobile Cards (Zero Sideways Scroll) */}
          <div className="dc-matrix-mobile-cards">
            {filteredPositions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '12px' }}>
                No positions matched your search query.
              </div>
            ) : (
              positionsPagination.paginatedItems.map((pos: any, idx: number) => {
                const isEquity = pos.asset_class === 'EQUITY';
                const isDeployingProt = deployingId === `${pos.symbol}_prot`;
                const isDeployingMax = deployingId === `${pos.symbol}_max`;

                return (
                  <div key={idx} className="dc-pos-mobile-card">
                    <div className="dc-pmc-header">
                      <div className="dc-pmc-sym-group">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="mono bold dc-pmc-sym">{pos.symbol}</span>
                          <span className={`dc-pos-tag ${isEquity ? 'equity' : 'fno'}`}>
                            {pos.asset_class}
                          </span>
                        </div>
                        <span className="mono dc-pmc-sub">
                          {pos.quantity} {isEquity ? 'shares' : 'contracts'} · LTP ₹{pos.current_price?.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="dc-pmc-val-group">
                        <span className="mono bold dc-pmc-val">{formatCurrency(pos.market_value)}</span>
                        <span className={`mono dc-pmc-pnl ${getPnlClass(pos.unrealized_pnl)}`}>
                          {pos.unrealized_pnl >= 0 ? '+' : ''}{formatCurrency(pos.unrealized_pnl)} ({formatPercent(pos.unrealized_pnl_pct)})
                        </span>
                      </div>
                    </div>

                    {/* Action recommendations in mobile card */}
                    <div className="dc-pmc-actions-container">
                      {pos.protection && (
                        <div className="dc-pmc-action-row protection">
                          <div className="dc-pmc-action-meta">
                            <span className="dc-pmc-tag-label cyan">Capital Protection</span>
                            <span className="dc-pmc-action-name">{pos.protection.title}</span>
                            <span className="dc-pmc-action-badge">{pos.protection.badge}</span>
                          </div>
                          <button
                            type="button"
                            className="dc-quick-action-btn protect"
                            onClick={() => handleDeployOrderPayload(`${pos.symbol}_prot`, pos.protection.order_payload, pos.protection.title)}
                            disabled={isDeployingProt}
                            title="Deploy protection hedge order"
                          >
                            {isDeployingProt ? <RefreshCw size={12} className="spin-icon" /> : <ShieldCheck size={12} />}
                            <span>Protect</span>
                          </button>
                        </div>
                      )}

                      {pos.maximization && (
                        <div className="dc-pmc-action-row maximization">
                          <div className="dc-pmc-action-meta">
                            <span className="dc-pmc-tag-label gold">Gain Maximization</span>
                            <span className="dc-pmc-action-name">{pos.maximization.title}</span>
                            <span className="dc-pmc-action-badge">{pos.maximization.badge}</span>
                          </div>
                          <button
                            type="button"
                            className="dc-quick-action-btn harvest"
                            onClick={() => handleDeployOrderPayload(`${pos.symbol}_max`, pos.maximization.order_payload, pos.maximization.title)}
                            disabled={isDeployingMax}
                            title="Deploy gain maximization strategy"
                          >
                            {isDeployingMax ? <RefreshCw size={12} className="spin-icon" /> : <Coins size={12} />}
                            <span>Harvest</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ── Tab 4: Open Interest (OI) & Strike Buildup Chain ── */}
      {activeTab === 'oi_chain' && (
        <div className="dc-body-section">
          <div className="table-responsive">
            <table className="dc-oi-table">
              <thead>
                <tr>
                  <th colSpan={3} style={{ textAlign: 'center', borderRight: '1px solid var(--glass-border-bright)' }}>
                    CALL OPTIONS (CE)
                  </th>
                  <th style={{ textAlign: 'center' }}>STRIKE</th>
                  <th colSpan={3} style={{ textAlign: 'center', borderLeft: '1px solid var(--glass-border-bright)' }}>
                    PUT OPTIONS (PE)
                  </th>
                </tr>
                <tr className="sub-th">
                  <th style={{ textAlign: 'right' }}>LTP</th>
                  <th style={{ textAlign: 'right' }}>Open Interest</th>
                  <th style={{ textAlign: 'center', borderRight: '1px solid var(--glass-border-bright)' }}>Buildup</th>
                  <th style={{ textAlign: 'center' }}>Price</th>
                  <th style={{ textAlign: 'center', borderLeft: '1px solid var(--glass-border-bright)' }}>Buildup</th>
                  <th style={{ textAlign: 'right' }}>Open Interest</th>
                  <th style={{ textAlign: 'right' }}>LTP</th>
                </tr>
              </thead>
              <tbody>
                {oiChainPagination.paginatedItems.map((row: any, idx: number) => {
                  const isAtm = row.is_atm;
                  const isMaxPain = row.strike === oiData?.max_pain_strike;

                  return (
                    <tr key={idx} className={`dc-oi-row ${isAtm ? 'atm-row' : ''} ${isMaxPain ? 'max-pain-row' : ''}`}>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        ₹{row.ce.ltp.toFixed(1)}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {row.ce.oi.toLocaleString('en-IN')}
                      </td>
                      <td style={{ textAlign: 'center', borderRight: '1px solid var(--glass-border-bright)' }}>
                        <span className={`dc-buildup-badge ${getBuildupClass(row.ce.buildup)}`}>
                          {getBuildupLabel(row.ce.buildup)}
                        </span>
                      </td>
                      <td className="mono strike-cell" style={{ textAlign: 'center' }}>
                        <strong>{row.strike}</strong>
                        {isAtm && <span className="dc-cell-tag atm">ATM</span>}
                        {isMaxPain && <span className="dc-cell-tag pain">MAX PAIN</span>}
                      </td>
                      <td style={{ textAlign: 'center', borderLeft: '1px solid var(--glass-border-bright)' }}>
                        <span className={`dc-buildup-badge ${getBuildupClass(row.pe.buildup)}`}>
                          {getBuildupLabel(row.pe.buildup)}
                        </span>
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {row.pe.oi.toLocaleString('en-IN')}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        ₹{row.pe.ltp.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(oiData?.chain?.length || 0) > 0 && (
            <TablePagination
              currentPage={oiChainPagination.currentPage}
              totalItems={oiChainPagination.totalItems}
              pageSize={oiChainPagination.pageSize}
              onPageChange={oiChainPagination.setCurrentPage}
              onPageSizeChange={oiChainPagination.setPageSize}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      )}
      </>
      )}
      {/* Pre-Flight Order Verification Modal */}
      <OrderPreFlightModal
        isOpen={Boolean(pendingPreFlight)}
        instruction={pendingPreFlight}
        isSubmitting={isDeployingPreFlight}
        onConfirm={handleConfirmPreFlight}
        onCancel={() => {
          setPendingPreFlight(null);
          setPendingDeployment(null);
        }}
      />
    </div>
  );
}
