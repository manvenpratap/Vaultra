import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ShieldCheck, AlertTriangle, 
  CheckCircle2, RefreshCw, Calculator, ArrowRight, Lock
} from 'lucide-react';
import { 
  fetchExposureCoach, calculatePositionSize, 
  ExposureCoachData 
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './ExposureCoachWidget.css';

interface ExposureCoachWidgetProps {
  onOpenTrading?: (symbol: string, qty?: number) => void;
}

export function ExposureCoachWidget({ onOpenTrading }: ExposureCoachWidgetProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<ExposureCoachData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [calcOpen, setCalcOpen] = useState<boolean>(false);

  // Position Calculator State
  const [calcSymbol, setCalcSymbol] = useState<string>('RELIANCE');
  const [calcEntry, setCalcEntry] = useState<number>(2500);
  const [calcStop, setCalcStop] = useState<number>(2420);
  const [calcAccount, setCalcAccount] = useState<string>('vault_personal');
  const [calcResult, setCalcResult] = useState<any>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchExposureCoach();
      setData(res);
    } catch (err) {
      console.error('Failed to load exposure coach data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCalculate = async () => {
    try {
      const res = await calculatePositionSize({
        symbol: calcSymbol,
        entry_price: calcEntry,
        stop_loss: calcStop,
        account_id: calcAccount,
        account_capital: 1_000_000,
        risk_pct: data?.risk_per_trade_pct || 1.0
      });
      setCalcResult(res);
    } catch (err) {
      console.error('Error calculating position size:', err);
    }
  };

  useEffect(() => {
    if (calcOpen && calcEntry > 0 && calcStop > 0) {
      handleCalculate();
    }
  }, [calcOpen, calcEntry, calcStop, calcAccount]);

  const handleExecuteTrade = () => {
    if (!calcResult || !calcResult.shares) return;
    if (onOpenTrading) {
      onOpenTrading(calcSymbol, calcResult.shares);
    } else {
      navigate(`/trading?symbol=${encodeURIComponent(calcSymbol)}&qty=${calcResult.shares}&price=${calcEntry}`);
    }
  };

  if (loading || !data) {
    return (
      <div className="exposure-widget-card loading">
        <RefreshCw size={20} className="spin text-cyan" />
        <span>Loading Dynamic Exposure Posture &amp; Circuit Breakers...</span>
      </div>
    );
  }

  const postureClass = `posture-${data.global_risk_posture.toLowerCase()}`;

  return (
    <div className="exposure-widget-card">
      {/* ── Top Strip: Posture & Market Condition ─────────────────────── */}
      <div className="exposure-top-strip">
        <div className="exposure-posture-badge-group">
          <div className="exposure-tag">
            <ShieldCheck size={14} className="text-cyan" />
            <span>EXPOSURE COACH</span>
          </div>

          <div className={`exposure-main-pill ${postureClass}`}>
            <span className="exposure-live-pulse" />
            <span>POSTURE: {data.global_risk_posture.replace('_', ' ')}</span>
          </div>
        </div>

        <div className="exposure-intel-pills">
          <div className="exposure-subpill font-mono">
            <span>REGIME:</span>
            <strong className="text-cyan">{data.regime_state}</strong>
            <span className="text-muted">({data.total_active_dds} DDs)</span>
          </div>

          <div className="exposure-subpill font-mono">
            <span>FII OI:</span>
            <strong className={data.fii_long_ratio_pct >= 50 ? 'text-emerald' : 'text-rose'}>
              {data.fii_long_ratio_pct}% L
            </strong>
            <span className="text-muted">({data.fii_sentiment})</span>
          </div>

          <button
            type="button"
            className="exposure-calc-toggle-btn"
            onClick={() => setCalcOpen(!calcOpen)}
          >
            <Calculator size={13} />
            <span>{calcOpen ? 'Close Sizer' : 'Position Sizer'}</span>
          </button>
        </div>
      </div>

      {/* ── Sizing Metrics Grid ──────────────────────────────────────── */}
      <div className="exposure-metrics-grid font-mono">
        <div className="exposure-metric-cell">
          <span className="exposure-metric-label">Max Equity Allocation</span>
          <span className="exposure-metric-val text-cyan">{data.recommended_equity_exposure_pct}%</span>
          <div className="exposure-bar-track">
            <div className="exposure-bar-fill bg-cyan" style={{ width: `${data.recommended_equity_exposure_pct}%` }} />
          </div>
        </div>

        <div className="exposure-metric-cell">
          <span className="exposure-metric-label">Cash Cushion</span>
          <span className="exposure-metric-val text-amber">{data.recommended_cash_cushion_pct}%</span>
          <div className="exposure-bar-track">
            <div className="exposure-bar-fill bg-amber" style={{ width: `${data.recommended_cash_cushion_pct}%` }} />
          </div>
        </div>

        <div className="exposure-metric-cell">
          <span className="exposure-metric-label">Max Open Positions</span>
          <span className="exposure-metric-val text-main">{data.max_open_positions} Slots</span>
          <span className="exposure-metric-sub">Concentration limit</span>
        </div>

        <div className="exposure-metric-cell">
          <span className="exposure-metric-label">Risk Per Trade</span>
          <span className="exposure-metric-val text-emerald">{data.risk_per_trade_pct}%</span>
          <span className="exposure-metric-sub">
            {data.pyramiding_allowed ? 'Pyramiding Allowed' : 'Pyramiding Blocked'}
          </span>
        </div>
      </div>

      {/* ── Actionable Directives ────────────────────────────────────── */}
      {data.actionable_rules && data.actionable_rules.length > 0 && (
        <div className="exposure-rules-box">
          <div className="exposure-rules-title">Active Discipline Rules:</div>
          <ul className="exposure-rules-list">
            {data.actionable_rules.map((rule, idx) => (
              <li key={idx}>
                <CheckCircle2 size={13} className="text-emerald" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── 5 Family Vaults Circuit Health Grid ─────────────────────── */}
      <div className="exposure-vaults-section">
        <div className="exposure-vaults-title">
          <span>5-Vault Circuit Breakers (2.0% Daily Loss Limit · 24h Loss Lockout)</span>
        </div>

        <div className="exposure-vaults-grid">
          {Object.entries(data.account_circuits || {}).map(([aid, c]) => {
            const isHalted = c.is_halted || c.status === 'CIRCUIT_BREAKER_TRIGGERED' || c.status === 'COOLDOWN_ACTIVE';
            return (
              <div key={aid} className={`exposure-vault-card ${isHalted ? 'vault-halted' : 'vault-safe'}`}>
                <div className="exposure-vault-name-row">
                  <span className="exposure-vault-name">{c.account_name}</span>
                  {isHalted ? (
                    <span className="exposure-status-badge badge-halted">
                      <Lock size={10} /> {c.status}
                    </span>
                  ) : (
                    <span className="exposure-status-badge badge-safe">
                      ARMED SAFE
                    </span>
                  )}
                </div>

                <div className="exposure-vault-stats font-mono">
                  <div className="exposure-stat-row">
                    <span>Daily Drawdown:</span>
                    <strong className={c.daily_drawdown_pct < 0 ? 'text-rose' : 'text-emerald'}>
                      {c.daily_drawdown_pct}%
                    </strong>
                  </div>
                  <div className="exposure-stat-row">
                    <span>Consecutive Losses:</span>
                    <strong className={c.consecutive_losses >= 2 ? 'text-rose' : 'text-main'}>
                      {c.consecutive_losses}/2
                    </strong>
                  </div>
                </div>

                {c.cooldown_until && (
                  <div className="exposure-cooldown-note font-mono text-amber">
                    Lockout until: {c.cooldown_until}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Position Sizing Calculator Drawer ────────────────────────── */}
      {calcOpen && (
        <div className="exposure-calc-drawer anim-slide-down">
          <div className="exposure-calc-header">
            <div className="exposure-calc-title">
              <Calculator size={15} className="text-cyan" />
              <span>ATR-Anchored Fixed Fractional Position Sizer</span>
            </div>
            <span className="exposure-calc-sub">
              Sizing strictly at {data.risk_per_trade_pct}% portfolio risk with 15% single-stock ceiling
            </span>
          </div>

          <div className="exposure-calc-inputs">
            <div className="exposure-input-group">
              <label>Symbol</label>
              <input
                type="text"
                className="font-mono"
                value={calcSymbol}
                onChange={(e) => setCalcSymbol(e.target.value.toUpperCase())}
              />
            </div>

            <div className="exposure-input-group">
              <label>Entry Price (₹)</label>
              <input
                type="number"
                className="font-mono"
                value={calcEntry}
                onChange={(e) => setCalcEntry(Number(e.target.value))}
              />
            </div>

            <div className="exposure-input-group">
              <label>Stop Loss (₹)</label>
              <input
                type="number"
                className="font-mono"
                value={calcStop}
                onChange={(e) => setCalcStop(Number(e.target.value))}
              />
            </div>

            <div className="exposure-input-group">
              <label>Account Vault</label>
              <select
                className="font-mono"
                value={calcAccount}
                onChange={(e) => setCalcAccount(e.target.value)}
              >
                {Object.entries(data.account_circuits || {}).map(([aid, c]) => (
                  <option key={aid} value={aid}>{c.account_name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Calculator Output */}
          {calcResult && (
            <div className="exposure-calc-results">
              <div className="exposure-calc-summary font-mono">
                <div className="calc-summary-item">
                  <span className="calc-label">Approved Shares</span>
                  <span className="calc-val text-cyan font-bold">{calcResult.shares} Qty</span>
                </div>
                <div className="calc-summary-item">
                  <span className="calc-label">Position Value</span>
                  <span className="calc-val text-main">{formatCurrency(calcResult.position_value)}</span>
                </div>
                <div className="calc-summary-item">
                  <span className="calc-label">Capital at Risk</span>
                  <span className="calc-val text-rose">{formatCurrency(calcResult.risk_amount)} ({calcResult.risk_pct_actual}%)</span>
                </div>
                <div className="calc-summary-item">
                  <span className="calc-label">Account %</span>
                  <span className="calc-val text-amber">{calcResult.position_pct_account}%</span>
                </div>
              </div>

              {calcResult.warnings && calcResult.warnings.length > 0 && (
                <div className="calc-warnings-box">
                  {calcResult.warnings.map((w: string, idx: number) => (
                    <div key={idx} className="calc-warning-item">
                      <AlertTriangle size={12} className="text-amber" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="calc-footer">
                <button
                  type="button"
                  className="calc-order-btn"
                  onClick={handleExecuteTrade}
                  disabled={!calcResult.is_valid}
                >
                  <span>Dispatch to Order Form</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
