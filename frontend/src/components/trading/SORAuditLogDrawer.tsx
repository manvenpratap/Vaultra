import { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Zap, 
  ArrowUpRight, 
  ArrowDownRight, 
  RefreshCw, 
  Trash2, 
  X, 
  Clock
} from 'lucide-react';
import { fetchSmartRouteAuditLogs, clearSmartRouteAuditLogs } from '../../utils/api';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { formatCurrency } from '../../utils/formatters';
import { requestAppConfirm } from '../../context/AppModalContext';
import './SORAuditLogDrawer.css';

interface SORAuditLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSymbol?: (symbol: string) => void;
}

export function SORAuditLogDrawer({ isOpen, onClose, onSelectSymbol }: SORAuditLogDrawerProps) {
  const [logs, setLogs] = useState<any[]>([]);
  const [summary, setSummary] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [filterBroker, setFilterBroker] = useState<string>('ALL');

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await fetchSmartRouteAuditLogs(100);
      setLogs(res.logs || []);
      setSummary(res.summary || null);
    } catch (err) {
      console.error('Failed to fetch SOR audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadLogs();
    }
  }, [isOpen]);

  const handleClear = async () => {
    if (
      await requestAppConfirm('Clear all Smart Order Router audit logs?', {
        title: 'Clear SOR Audit Logs',
        confirmLabel: 'Clear Logs',
        danger: true,
      })
    ) {
      try {
        await clearSmartRouteAuditLogs();
        await loadLogs();
      } catch (err) {
        console.error('Failed to clear SOR logs:', err);
      }
    }
  };

  if (!isOpen) return null;

  const filteredLogs = logs.filter(l => {
    if (filterBroker === 'ALL') return true;
    return String(l.routed_broker || '').toUpperCase() === filterBroker;
  });

  return (
    <div role="presentation" className="sor-audit-backdrop" onClick={onClose}>
      <div role="presentation" className="sor-audit-container" onClick={e => e.stopPropagation()}>
        {/* ── Header ── */}
        <div className="sor-audit-header">
          <div className="sor-audit-header-left">
            <div className="sor-audit-badge">
              <Zap size={14} className="sor-zap-icon" />
              <span>Smart Order Router (SOR)</span>
              <span className="sor-sub-tag">Institutional Best-Execution Audit Trail</span>
            </div>
            <h2 className="sor-audit-title">Cross-Broker Execution Telemetry &amp; Price Improvement</h2>
            <p className="sor-audit-desc">
              Tracks real-time bid-ask spread advantages, statutory cost differentials, and latency improvements captured across Zerodha Kite and Upstox.
            </p>
          </div>
          <div className="sor-audit-header-actions">
            <button 
              className="sor-btn-icon" 
              onClick={loadLogs} 
              disabled={loading}
              title="Refresh Audit Trail"
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            </button>
            {logs.length > 0 && (
              <button 
                className="sor-btn-icon danger" 
                onClick={handleClear} 
                title="Clear Audit Logs"
              >
                <Trash2 size={14} />
              </button>
            )}
            <button className="sor-btn-close" onClick={onClose} title="Close Audit Drawer">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Cumulative Metrics Scoreboard Strip ── */}
        {summary && (
          <div className="sor-metrics-strip">
            <div className="sor-metric-card">
              <div className="sor-metric-lbl">Total Orders Routed</div>
              <div className="sor-metric-val mono">{summary.total_orders_routed || 0}</div>
              <div className="sor-metric-sub">
                {summary.zerodha_routed_count || 0} Kite · {summary.upstox_routed_count || 0} Upstox
              </div>
            </div>
            <div className="sor-metric-card highlight-green">
              <div className="sor-metric-lbl">Price Improvement Realized</div>
              <div className="sor-metric-val mono green">
                {formatCurrency(summary.total_price_improvement_rupees || 0)}
              </div>
              <div className="sor-metric-sub">Tightest bid-ask spread fill advantage</div>
            </div>
            <div className="sor-metric-card highlight-cyan">
              <div className="sor-metric-lbl">Statutory Savings Realized</div>
              <div className="sor-metric-val mono cyan">
                {formatCurrency(summary.total_statutory_savings_rupees || 0)}
              </div>
              <div className="sor-metric-sub">Delivery brokerage &amp; turnover fee delta</div>
            </div>
            <div className="sor-metric-card highlight-gold">
              <div className="sor-metric-lbl">Net Financial Advantage</div>
              <div className="sor-metric-val mono gold">
                {formatCurrency(summary.total_realized_advantage_rupees || 0)}
              </div>
              <div className="sor-metric-sub">
                <Zap size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Avg Latency: -{summary.avg_latency_advantage_ms || 0}ms faster
              </div>
            </div>
          </div>
        )}

        {/* ── Filters & Controls ── */}
        <div className="sor-filter-bar">
          <div className="sor-filter-tabs">
            <button 
              className={`sor-filter-tab ${filterBroker === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilterBroker('ALL')}
            >
              All Venues ({logs.length})
            </button>
            <button 
              className={`sor-filter-tab ${filterBroker === 'ZERODHA' ? 'active' : ''}`}
              onClick={() => setFilterBroker('ZERODHA')}
            >
              Zerodha Kite ({logs.filter(l => l.routed_broker === 'ZERODHA').length})
            </button>
            <button 
              className={`sor-filter-tab ${filterBroker === 'UPSTOX' ? 'active' : ''}`}
              onClick={() => setFilterBroker('UPSTOX')}
            >
              Upstox ({logs.filter(l => l.routed_broker === 'UPSTOX').length})
            </button>
            <button 
              className={`sor-filter-tab ${filterBroker === 'HYBRID_SPLIT' ? 'active' : ''}`}
              onClick={() => setFilterBroker('HYBRID_SPLIT')}
            >
              Hybrid Split ({logs.filter(l => l.split_execution).length})
            </button>
          </div>
          <span className="sor-record-count mono">
            Showing {filteredLogs.length} audit records
          </span>
        </div>

        {/* ── Audit Logs Table ── */}
        <div className="sor-table-wrapper">
          {loading && filteredLogs.length === 0 ? (
            <div className="sor-empty-state">
              <RefreshCw size={28} className="spin" color="var(--accent-cyan)" />
              <div className="sor-empty-title">Loading Smart Order Router Audit Trail</div>
              <p className="sor-empty-desc">
                Fetching multi-broker execution logs, spread capture, and statutory savings…
              </p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="sor-empty-state">
              <ShieldCheck size={36} color="var(--accent-cyan)" />
              <div className="sor-empty-title">No Smart Order Router Executions Logged</div>
              <p className="sor-empty-desc">
                When you dispatch orders using <strong>Smart Router (SOR)</strong> from Quick Trade or the execution terminal, every trade’s best-execution audit trail, spread capture, and statutory savings will appear here.
              </p>
            </div>
          ) : (
            <table className="sor-table">
              <thead>
                <tr>
                  <th>Audit ID &amp; Time</th>
                  <th>Instrument &amp; Side</th>
                  <th>Routed Venue &amp; Vault</th>
                  <th>Price Improvement</th>
                  <th>Statutory Savings</th>
                  <th>Total Advantage</th>
                  <th>Latency &amp; Execution Rationale</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => {
                  const isBuy = String(log.transaction_type || '').toUpperCase() === 'BUY';
                  const isZeroBrokerage = String(log.routed_broker || '').toUpperCase() === 'ZERODHA' && log.product === 'CNC';
                  const timeFormatted = log.timestamp ? new Date(log.timestamp).toLocaleTimeString('en-IN', { hour12: false }) : '--:--:--';
                  const dateFormatted = log.timestamp ? new Date(log.timestamp).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '';

                  return (
                    <tr key={log.audit_id}>
                      <td className="sor-td-audit">
                        <span className="sor-audit-code mono">{log.audit_id}</span>
                        <span className="sor-audit-time mono">
                          <Clock size={10} /> {dateFormatted} {timeFormatted}
                        </span>
                      </td>

                      <td className="sor-td-symbol">
                        <div 
                          className="sor-symbol-link"
                          onClick={() => onSelectSymbol && onSelectSymbol(log.symbol)}
                          title="Open in Terminal"
                        >
                          <span className="sor-sym-text bold">{log.symbol}</span>
                          <span className={`sor-side-pill ${isBuy ? 'buy' : 'sell'}`}>
                            {isBuy ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                            {log.transaction_type}
                          </span>
                        </div>
                        <div className="sor-sym-sub mono">
                          {log.quantity} shares @ {formatCurrency(log.price || 0)} · {log.product}
                        </div>
                      </td>

                      <td className="sor-td-venue">
                        <div className="sor-venue-pill">
                          <BrokerLogo broker={log.routed_broker || 'ZERODHA'} size="xs" />
                          <span className="sor-venue-broker bold">{log.routed_broker}</span>
                          <span className="sor-venue-account mono">({log.routed_account_label || log.routed_account_id})</span>
                        </div>
                        <div className="sor-strat-badge">
                          {log.strategy_used || 'BEST_EXECUTION'}
                        </div>
                      </td>

                      <td className="sor-td-num">
                        <div className="mono bold green">
                          +{formatCurrency(log.price_improvement_rupees || 0)}
                        </div>
                        <div className="sor-mini-sub">
                          Tighter fill spread
                        </div>
                      </td>

                      <td className="sor-td-num">
                        <div className="mono bold cyan">
                          +{formatCurrency(log.statutory_cost_savings || 0)}
                        </div>
                        <div className="sor-mini-sub">
                          {isZeroBrokerage ? '₹0 Delivery Brokerage' : 'Fee Advantage'}
                        </div>
                      </td>

                      <td className="sor-td-num">
                        <div className="sor-total-adv-pill mono gold">
                          +{formatCurrency(log.total_realized_advantage || 0)}
                        </div>
                      </td>

                      <td className="sor-td-rationale">
                        <div className="sor-lat-pill mono">
                          <Zap size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />{log.latency_advantage_ms ? `${log.latency_advantage_ms}ms faster` : 'Optimal ping'}
                        </div>
                        <div className="sor-rationale-text" title={log.rationale}>
                          {log.rationale || 'Optimal best-execution venue matching liquidity and margin capacity.'}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
