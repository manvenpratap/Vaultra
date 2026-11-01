import { useState, useEffect } from 'react';
import { 
  ShieldCheck, ShieldAlert, Zap, RefreshCw, CheckCircle2
} from 'lucide-react';
import { fetchDerivativesOIAnalysis, fetchPortfolioHedgeWizard, placeOrder } from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import './DerivativesHedgingConsole.css';

interface DerivativesHedgingConsoleProps {
  accountId?: string;
  onDeployOrder?: (orderPayload: any) => void;
}

export function DerivativesHedgingConsole({ accountId = 'ALL', onDeployOrder }: DerivativesHedgingConsoleProps) {
  const [activeTab, setActiveTab] = useState<'hedging' | 'oi_chain'>('hedging');
  const [underlying, setUnderlying] = useState<'NIFTY' | 'BANKNIFTY'>('NIFTY');
  const [hedgeTargetPct, setHedgeTargetPct] = useState<number>(100);
  
  const [oiData, setOiData] = useState<any>(null);
  const [hedgeData, setHedgeData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [dispatchToast, setDispatchToast] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [oiRes, hedgeRes] = await Promise.all([
        fetchDerivativesOIAnalysis(underlying),
        fetchPortfolioHedgeWizard(accountId, hedgeTargetPct)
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
  }, [underlying, accountId, hedgeTargetPct]);

  const handleDeployHedge = async (strategyKey: 'atm_protective_put' | 'otm_tail_risk_put') => {
    const strat = hedgeData?.hedging_strategy?.options_put_hedge?.[strategyKey];
    if (!strat || !strat.order_payload) return;

    if (onDeployOrder) {
      onDeployOrder(strat.order_payload);
      return;
    }

    try {
      await placeOrder({
        symbol: strat.order_payload.symbol,
        quantity: strat.order_payload.quantity,
        transactionType: strat.order_payload.transaction_type,
        orderType: strat.order_payload.order_type,
        product: strat.order_payload.product,
        accounts: accountId === 'ALL' ? 'ALL' : [accountId]
      });
      setDispatchToast(`Hedge order dispatched: Bought ${strat.lots} lots of ${strat.order_payload.symbol}`);
      setTimeout(() => setDispatchToast(null), 5000);
    } catch (err: any) {
      setDispatchToast('Failed to deploy hedge: ' + (err.message || 'Unknown error'));
      setTimeout(() => setDispatchToast(null), 5000);
    }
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
      default: return buildup;
    }
  };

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
              <span className="mono dc-live-badge">Kite F&amp;O</span>
            </div>
            <span className="dc-subtitle">
              Live Open Interest (OI) Analytics · Max Pain Magnet · Delta-Neutral Portfolio Protection
            </span>
          </div>
        </div>

        {/* Tab & Underlying Switchers */}
        <div className="dc-controls-group">
          <div className="dc-pill-switcher">
            <button 
              className={`dc-pill-btn ${underlying === 'NIFTY' ? 'active' : ''}`}
              onClick={() => setUnderlying('NIFTY')}
            >
              NIFTY 50
            </button>
            <button 
              className={`dc-pill-btn ${underlying === 'BANKNIFTY' ? 'active' : ''}`}
              onClick={() => setUnderlying('BANKNIFTY')}
            >
              BANKNIFTY
            </button>
          </div>

          <div className="dc-pill-switcher">
            <button 
              className={`dc-pill-btn ${activeTab === 'hedging' ? 'active' : ''}`}
              onClick={() => setActiveTab('hedging')}
            >
              Hedge Wizard
            </button>
            <button 
              className={`dc-pill-btn ${activeTab === 'oi_chain' ? 'active' : ''}`}
              onClick={() => setActiveTab('oi_chain')}
            >
              OI Chain &amp; Max Pain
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
        <div className="dc-toast-banner">
          <CheckCircle2 size={16} color="var(--profit-green)" />
          <span className="mono">{dispatchToast}</span>
        </div>
      )}

      {/* ── Telemetry KPI Strip ── */}
      <div className="dc-telemetry-grid">
        <div className="dc-metric-cell">
          <span className="dc-metric-label">Spot Price</span>
          <div className="mono dc-metric-val">
            {formatCurrency(oiData?.spot_price ?? 24250)}
          </div>
          <span className="dc-metric-sub mono">ATM: {oiData?.atm_strike ?? 24200}</span>
        </div>

        <div className="dc-metric-cell highlight-gold">
          <span className="dc-metric-label">Max Pain Strike</span>
          <div className="mono dc-metric-val gold">
            {oiData?.max_pain_strike ?? 24200}
          </div>
          <span className="dc-metric-sub">Expiry Magnet Zone</span>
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

        <div className="dc-metric-cell">
          <span className="dc-metric-label">Portfolio Beta</span>
          <div className="mono dc-metric-val cyan">
            {hedgeData?.portfolio_telemetry?.portfolio_beta?.toFixed(2) ?? '1.14'}
          </div>
          <span className="dc-metric-sub mono">
            Exp: {formatCurrency(hedgeData?.portfolio_telemetry?.effective_risk_exposure ?? 0)}
          </span>
        </div>
      </div>

      {/* ── Tab 1: Portfolio Beta Hedging Wizard ── */}
      {activeTab === 'hedging' && (
        <div className="dc-body-section">
          {/* Hedging Target Ratio Switcher */}
          <div className="dc-ratio-strip">
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Hedging Coverage Ratio:
            </span>
            <div className="dc-pill-switcher">
              <button 
                className={`dc-pill-btn ${hedgeTargetPct === 50 ? 'active' : ''}`}
                onClick={() => setHedgeTargetPct(50)}
              >
                50% Tail Risk Floor
              </button>
              <button 
                className={`dc-pill-btn ${hedgeTargetPct === 100 ? 'active' : ''}`}
                onClick={() => setHedgeTargetPct(100)}
              >
                100% Delta-Neutral Hedge
              </button>
            </div>
            <span className="mono dc-coverage-note">
              Target Hedged Value: {formatCurrency(hedgeData?.hedging_strategy?.target_hedged_value ?? 0)}
            </span>
          </div>

          {/* Hedging Strategy Cards */}
          <div className="dc-hedge-cards-grid">
            {/* ATM Protective Put Card */}
            <div className="dc-strategy-card primary-hedge">
              <div className="dc-sc-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={16} color="var(--profit-green)" />
                  <span className="dc-sc-title">ATM Protective Put Option</span>
                </div>
                <span className="mono dc-sc-badge green">100% Downside Floor</span>
              </div>

              <div className="dc-sc-body">
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Contract</span>
                  <span className="mono bold dc-sc-val">
                    NIFTY {hedgeData?.hedging_strategy?.options_put_hedge?.atm_protective_put?.strike} PE
                  </span>
                </div>
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Recommended Sizing</span>
                  <span className="mono dc-sc-val">
                    {hedgeData?.hedging_strategy?.options_put_hedge?.atm_protective_put?.lots} Lots ({hedgeData?.hedging_strategy?.options_put_hedge?.atm_protective_put?.total_shares} shares)
                  </span>
                </div>
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Est. Premium</span>
                  <span className="mono dc-sc-val">
                    ₹{hedgeData?.hedging_strategy?.options_put_hedge?.atm_protective_put?.est_premium_points} / share
                  </span>
                </div>
                <div className="dc-sc-row total">
                  <span className="dc-sc-dim bold">Total Protection Cost</span>
                  <span className="mono bold dc-sc-val green">
                    {formatCurrency(hedgeData?.hedging_strategy?.options_put_hedge?.atm_protective_put?.total_cost_inr ?? 0)}
                  </span>
                </div>
              </div>

              <button 
                className="btn-primary dc-deploy-btn"
                onClick={() => handleDeployHedge('atm_protective_put')}
              >
                <Zap size={14} />
                <span>Deploy ATM Protective Hedge</span>
              </button>
            </div>

            {/* OTM Tail Risk Put Card */}
            <div className="dc-strategy-card tail-hedge">
              <div className="dc-sc-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={16} color="var(--accent-amber)" />
                  <span className="dc-sc-title">OTM Tail-Risk Crash Put</span>
                </div>
                <span className="mono dc-sc-badge amber">Low-Cost Black Swan Shield</span>
              </div>

              <div className="dc-sc-body">
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Contract</span>
                  <span className="mono bold dc-sc-val">
                    NIFTY {hedgeData?.hedging_strategy?.options_put_hedge?.otm_tail_risk_put?.strike} PE (-300 pts)
                  </span>
                </div>
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Recommended Sizing</span>
                  <span className="mono dc-sc-val">
                    {hedgeData?.hedging_strategy?.options_put_hedge?.otm_tail_risk_put?.lots} Lots ({hedgeData?.hedging_strategy?.options_put_hedge?.otm_tail_risk_put?.total_shares} shares)
                  </span>
                </div>
                <div className="dc-sc-row">
                  <span className="dc-sc-dim">Est. Premium</span>
                  <span className="mono dc-sc-val">
                    ₹{hedgeData?.hedging_strategy?.options_put_hedge?.otm_tail_risk_put?.est_premium_points} / share
                  </span>
                </div>
                <div className="dc-sc-row total">
                  <span className="dc-sc-dim bold">Total Protection Cost</span>
                  <span className="mono bold dc-sc-val amber">
                    {formatCurrency(hedgeData?.hedging_strategy?.options_put_hedge?.otm_tail_risk_put?.total_cost_inr ?? 0)}
                  </span>
                </div>
              </div>

              <button 
                className="btn-primary dc-deploy-btn amber"
                onClick={() => handleDeployHedge('otm_tail_risk_put')}
              >
                <Zap size={14} />
                <span>Deploy Tail-Risk Hedge</span>
              </button>
            </div>
          </div>

          {/* Top Beta Contributors Table */}
          {hedgeData?.top_beta_contributors && (
            <div className="dc-beta-contributors-wrap">
              <div className="dc-bc-header">
                <span className="dc-bc-title">Top Beta Risk Contributors (Holdings Driving Portfolio Volatility)</span>
                <span className="dc-bc-sub mono">Nifty 50 2Y Co-variance</span>
              </div>
              <div className="dc-beta-chips">
                {hedgeData.top_beta_contributors.map((c: any, idx: number) => (
                  <div key={idx} className="dc-beta-chip">
                    <span className="mono bold dc-bc-sym">{c.symbol}</span>
                    <span className={`mono dc-bc-beta ${c.beta > 1.2 ? 'high' : 'normal'}`}>
                      β {c.beta.toFixed(2)}
                    </span>
                    <span className="mono dc-bc-val">{formatCurrency(c.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: Open Interest (OI) & Strike Buildup Chain ── */}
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
                {(oiData?.chain || []).map((row: any, idx: number) => {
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
        </div>
      )}
    </div>
  );
}
