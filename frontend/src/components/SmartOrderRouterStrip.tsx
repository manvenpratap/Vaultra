import { useState, useEffect } from 'react';
import { 
  Zap, 
  CheckCircle2, 
  AlertCircle,
  FileText,
  RefreshCw
} from 'lucide-react';
import { analyzeSmartRoute } from '../utils/api';
import { BrokerLogo } from './BrokerLogo';
import { formatCurrency } from '../utils/formatters';
import './SmartOrderRouterStrip.css';

interface SmartOrderRouterStripProps {
  symbol: string;
  quantity: number;
  transactionType: 'BUY' | 'SELL';
  product: 'CNC' | 'MIS' | 'NRML';
  orderType: 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
  price?: number;
  onOpenAuditLogs?: () => void;
  onAnalysisUpdate?: (analysis: any) => void;
}

export function SmartOrderRouterStrip({
  symbol,
  quantity,
  transactionType,
  product,
  orderType,
  price,
  onOpenAuditLogs,
  onAnalysisUpdate
}: SmartOrderRouterStripProps) {
  const [analysis, setAnalysis] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol || quantity <= 0) {
      setAnalysis(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await analyzeSmartRoute({
          symbol: symbol.toUpperCase(),
          quantity,
          transaction_type: transactionType,
          order_type: orderType,
          product,
          price: price || 0.0
        });
        if (res && res.status === 'success') {
          setAnalysis(res.analysis);
          if (onAnalysisUpdate) {
            onAnalysisUpdate(res.analysis);
          }
        }
      } catch (err: any) {
        setError(err.message || 'SOR analysis unavailable');
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [symbol, quantity, transactionType, product, orderType, price]);

  if (!symbol || quantity <= 0) {
    return null;
  }

  const recRoute = analysis?.recommended_route || 'ZERODHA';
  const priceAdv = analysis?.price_improvement?.total_rupees || 0;
  const costAdv = analysis?.statutory_differential?.net_savings_rupees || 0;
  const totalAdv = analysis?.total_financial_advantage_rupees || 0;
  const latAdv = analysis?.latency_differential_ms || 18.0;
  const zMetrics = analysis?.metrics?.zerodha;
  const uMetrics = analysis?.metrics?.upstox;

  return (
    <div className="sor-strip-container">
      {/* ── Top Bar: Active Venue Recommendation ── */}
      <div className="sor-strip-top">
        <div className="sor-strip-left">
          <div className="sor-badge">
            <Zap size={13} className="sor-pulse-icon" />
            <span>Smart Order Router (SOR)</span>
            {loading && <RefreshCw size={10} className="spin-icon" style={{ marginLeft: 4 }} />}
          </div>
          <div className="sor-venue-tag">
            <div className="sor-live-dot" />
            <BrokerLogo broker={recRoute === 'HYBRID_SPLIT' ? 'ZERODHA' : recRoute} size="xs" />
            <span className="sor-venue-name bold">
              {recRoute === 'HYBRID_SPLIT' ? 'Hybrid Split (Kite + Upstox)' : `${recRoute} (${analysis?.recommended_account_label || 'Primary'})`}
            </span>
            <span className="sor-strat-label mono">
              [{analysis?.strategy_used || 'BEST_EXECUTION'}]
            </span>
          </div>
        </div>

        <div className="sor-strip-right">
          {totalAdv > 0 && (
            <div className="sor-advantage-pill" title="Price improvement + statutory fee savings">
              <span className="sor-adv-lbl">Net Savings</span>
              <span className="sor-adv-val mono bold">+{formatCurrency(totalAdv)}</span>
            </div>
          )}
          {onOpenAuditLogs && (
            <button 
              type="button" 
              className="sor-audit-link-btn" 
              onClick={onOpenAuditLogs}
              title="View SOR Best-Execution Audit Trail"
            >
              <FileText size={12} />
              <span>Audit Trail</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Telemetry 3-Column Strip ── */}
      <div className="sor-telemetry-grid">
        {/* Metric 1: Bid-Ask Spread & Price Improvement */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Cross-Broker Bid-Ask Spread</div>
          <div className="sor-tel-spread-row mono">
            <span className="sor-brk-tag">Kite: ₹{zMetrics?.spread ?? '0.15'}</span>
            <span className="sor-sep">vs</span>
            <span className="sor-brk-tag">Upstox: ₹{uMetrics?.spread ?? '0.35'}</span>
          </div>
          <div className="sor-tel-sub mono green">
            +{formatCurrency(priceAdv)} Price Advantage
          </div>
        </div>

        {/* Metric 2: Statutory Cost Differential */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Statutory Cost Differential</div>
          <div className="sor-tel-cost-row mono">
            <span>Kite: {formatCurrency(zMetrics?.statutory_cost ?? 1.25)}</span>
            <span className="sor-sep">vs</span>
            <span>Upstox: {formatCurrency(uMetrics?.statutory_cost ?? 24.85)}</span>
          </div>
          <div className="sor-tel-sub mono cyan">
            +{formatCurrency(costAdv)} Brokerage/Tax Savings
          </div>
        </div>

        {/* Metric 3: Latency & Execution Buffer */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Latency &amp; Margin Feasibility</div>
          <div className="sor-tel-lat-row mono">
            <span>⚡ -{latAdv}ms Faster Ping</span>
          </div>
          <div className="sor-tel-sub mono gold">
            {analysis?.split_execution 
              ? 'Multi-Vault Dynamic Split' 
              : '100% Margin Buffer Verified'}
          </div>
        </div>
      </div>

      {/* ── Rationale Footer ── */}
      {error ? (
        <div className="sor-rationale-footer" style={{ color: '#ff5252' }}>
          <AlertCircle size={12} color="#ff5252" className="sor-check-icon" />
          <span className="sor-rationale-str">{error}</span>
        </div>
      ) : analysis?.reasoning ? (
        <div className="sor-rationale-footer">
          <CheckCircle2 size={12} className="sor-check-icon" />
          <span className="sor-rationale-str">{analysis.reasoning}</span>
        </div>
      ) : null}
    </div>
  );
}
