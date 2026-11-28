import { useState, useEffect } from 'react';
import { ArrowLeftRight, RefreshCw, ShieldCheck, Zap, X, CheckCircle2 } from 'lucide-react';
import { fetchCrossVaultArbitrage, executeCrossVaultArbitrage } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { usePortfolioScope } from '../../context/PortfolioScopeContext';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './ArbitrageSpreadScanner.css';

interface ArbitrageSpreadScannerProps {
  accountId?: string;
}

export function ArbitrageSpreadScanner({ accountId: propAccountId }: ArbitrageSpreadScannerProps) {
  const { selectedAccountId } = usePortfolioScope();
  const effectiveAccountId = propAccountId ?? selectedAccountId;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<string>('ALL');

  // Execution Modal state
  const [selectedOpp, setSelectedOpp] = useState<any>(null);
  const [execPlan, setExecPlan] = useState<any>(null);
  const [executing, setExecuting] = useState<boolean>(false);
  const [execResult, setExecResult] = useState<any>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchCrossVaultArbitrage(effectiveAccountId);
      setData(res);
    } catch (err) {
      console.error('Failed to load arbitrage data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [effectiveAccountId]);

  const handleOpenExecution = async (opp: any, type: string) => {
    setSelectedOpp(opp);
    setExecResult(null);
    setExecuting(true);
    try {
      const plan = await executeCrossVaultArbitrage({
        symbol: opp.symbol,
        arbitrage_type: type,
        qty: opp.is_covered_demat ? opp.demat_qty : 50,
        dry_run: true
      });
      setExecPlan(plan);
    } catch (err) {
      console.error('Failed to generate dry-run plan:', err);
    } finally {
      setExecuting(false);
    }
  };

  const handleConfirmLiveExecution = async () => {
    if (!execPlan) return;
    setExecuting(true);
    try {
      const res = await executeCrossVaultArbitrage({
        symbol: execPlan.symbol,
        arbitrage_type: execPlan.arbitrage_type,
        qty: execPlan.qty,
        dry_run: false
      });
      setExecResult(res);
      await loadData();
    } catch (err) {
      console.error('Failed live execution:', err);
    } finally {
      setExecuting(false);
    }
  };

  const opportunities: any[] = data?.opportunities || [];
  const filtered = opportunities.filter((o) => {
    if (filterMode === 'ACTIONABLE') return o.status === 'ACTIONABLE';
    if (filterMode === 'COVERED') return o.is_covered_demat;
    if (filterMode === 'CASH_CARRY') return o.gross_annualized_yield_pct >= 6.0;
    if (filterMode === 'INTER_BROKER') return o.inter_broker_spread_pct >= 0.04;
    return true;
  });

  const arbPagination = useTablePagination(filtered, 10);
  const summary = data?.summary || {};

  return (
    <div className="arbitrage-scanner-card">
      {/* Header */}
      <div className="arb-header">
        <div className="arb-title-group">
          <div className="arb-icon-box">
            <ArrowLeftRight size={20} color="var(--accent-cyan, #06b6d4)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 className="arb-title">Cross-Vault Arbitrage &amp; Basis Spread Scanner</h3>
              <span className="mono arb-live-pill">Multi-Broker Live</span>
            </div>
            <span className="arb-subtitle">
              Zerodha ↔ Upstox Inter-Broker Divergence &amp; Covered Cash-and-Carry Basis Yields
            </span>
          </div>
        </div>

        <div className="arb-header-actions">
          <button 
            type="button" 
            className="btn btn-secondary" 
            onClick={loadData}
            title="Refresh arbitrage telemetry"
            disabled={loading}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px' }}
          >
            <RefreshCw size={13} className={loading ? 'spin-icon' : ''} />
            Scan Quotes
          </button>
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="arb-kpi-bar">
        <div className="arb-kpi-card">
          <div className="arb-kpi-label">Actionable Opportunities</div>
          <div className="arb-kpi-value" style={{ color: 'var(--profit-green)' }}>
            {summary.actionable_count ?? 0}
          </div>
        </div>
        <div className="arb-kpi-card">
          <div className="arb-kpi-label">Covered Demat Holdings</div>
          <div className="arb-kpi-value" style={{ color: 'var(--accent-cyan)' }}>
            {summary.covered_demat_count ?? 0}
          </div>
        </div>
        <div className="arb-kpi-card">
          <div className="arb-kpi-label">Top Annualized Net Yield</div>
          <div className="arb-kpi-value" style={{ color: 'var(--accent-amber)' }}>
            {summary.highest_annualized_yield_pct ? `${summary.highest_annualized_yield_pct}%` : '-'}
          </div>
        </div>
        <div className="arb-kpi-card">
          <div className="arb-kpi-label">Monthly F&amp;O Expiry</div>
          <div className="arb-kpi-value" style={{ fontSize: '15px' }}>
            {summary.expiry_date || '-'} <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>({summary.days_to_monthly_expiry ?? 0}d left)</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="arb-filter-pills">
        <button 
          className={`arb-filter-pill ${filterMode === 'ALL' ? 'active' : ''}`}
          onClick={() => setFilterMode('ALL')}
        >
          All Scrips ({opportunities.length})
        </button>
        <button 
          className={`arb-filter-pill ${filterMode === 'ACTIONABLE' ? 'active' : ''}`}
          onClick={() => setFilterMode('ACTIONABLE')}
        >
          Actionable ({summary.actionable_count ?? 0})
        </button>
        <button 
          className={`arb-filter-pill ${filterMode === 'COVERED' ? 'active' : ''}`}
          onClick={() => setFilterMode('COVERED')}
        >
          Covered Demat ({summary.covered_demat_count ?? 0})
        </button>
        <button 
          className={`arb-filter-pill ${filterMode === 'CASH_CARRY' ? 'active' : ''}`}
          onClick={() => setFilterMode('CASH_CARRY')}
        >
          Basis Spreads
        </button>
        <button 
          className={`arb-filter-pill ${filterMode === 'INTER_BROKER' ? 'active' : ''}`}
          onClick={() => setFilterMode('INTER_BROKER')}
        >
          Inter-Broker Tick Spreads
        </button>
      </div>

      {/* Opportunities Table */}
      <div className="arb-table-wrapper table-responsive">
        <table className="arb-table">
          <thead>
            <tr>
              <th>Security</th>
              <th style={{ textAlign: 'right' }}>Spot LTP</th>
              <th>Zerodha vs Upstox</th>
              <th style={{ textAlign: 'right' }}>Inter-Broker Spread</th>
              <th>Near-Month FUT</th>
              <th style={{ textAlign: 'right' }}>Basis (Pts)</th>
              <th style={{ textAlign: 'right' }}>Net Carry Yield</th>
              <th>Status &amp; Action</th>
              <th style={{ textAlign: 'center' }}>Execute</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                  {loading ? 'Scanning cross-vault order books & basis spreads...' : 'No opportunities matched the selected filter.'}
                </td>
              </tr>
            ) : (
              arbPagination.paginatedItems.map((opp, idx) => (
                <tr key={idx}>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <strong className="mono" style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                        {opp.symbol}
                      </strong>
                      {opp.is_covered_demat && (
                        <span className="arb-covered-tag mono">
                          <ShieldCheck size={11} />
                          {opp.demat_qty} Demat ({opp.demat_broker.toUpperCase()})
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                    ₹{opp.spot_ltp?.toFixed(2)}
                  </td>
                  <td>
                    <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      <div>Kite: ₹{opp.zerodha_ltp?.toFixed(2)}</div>
                      <div>Upstox: ₹{opp.upstox_ltp?.toFixed(2)}</div>
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="mono bold" style={{ color: opp.inter_broker_spread_pct >= 0.05 ? 'var(--profit-green)' : 'var(--text-primary)' }}>
                      {opp.inter_broker_spread_pct}%
                    </div>
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      ₹{opp.inter_broker_spread_inr?.toFixed(2)} diff
                    </span>
                  </td>
                  <td>
                    <div className="mono" style={{ fontSize: '12px' }}>
                      <strong>{opp.futures_symbol}</strong>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>₹{opp.futures_ltp?.toFixed(2)}</div>
                    </div>
                  </td>
                  <td className="mono" style={{ textAlign: 'right', fontWeight: 700, color: opp.basis_points > 0 ? 'var(--profit-green)' : 'var(--text-primary)' }}>
                    +{opp.basis_points?.toFixed(2)}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="mono bold" style={{ fontSize: '13px', color: opp.net_annualized_yield_pct >= 6.0 ? 'var(--profit-green)' : 'var(--text-primary)' }}>
                      {opp.net_annualized_yield_pct}% p.a.
                    </div>
                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      gross: {opp.gross_annualized_yield_pct}%
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span className={opp.status === 'ACTIONABLE' ? 'arb-badge-actionable' : 'arb-badge-watchlist'}>
                        {opp.status}
                      </span>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)', maxWidth: '220px', lineHeight: 1.25 }}>
                        {opp.recommendation}
                      </span>
                    </div>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button
                      className="btn"
                      onClick={() => handleOpenExecution(opp, opp.is_covered_demat ? 'CASH_AND_CARRY' : (opp.inter_broker_spread_pct >= 0.08 ? 'INTER_BROKER' : 'CASH_AND_CARRY'))}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: 700,
                        background: opp.status === 'ACTIONABLE' ? 'var(--color-accent-deep, #1d4ed8)' : 'var(--bg-surface)',
                        color: opp.status === 'ACTIONABLE' ? 'var(--color-accent-ink)' : 'var(--text-primary)',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                      Arbitrage
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {filtered.length > 0 && (
          <TablePagination
            currentPage={arbPagination.currentPage}
            totalItems={arbPagination.totalItems}
            pageSize={arbPagination.pageSize}
            onPageChange={arbPagination.setCurrentPage}
            onPageSizeChange={arbPagination.setPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>

      {/* Execution Drawer / Modal */}
      {selectedOpp && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => !executing && setSelectedOpp(null)}
        >
          <div
            className="glass-card"
            style={{
              width: '100%',
              maxWidth: '560px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '24px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Zap size={20} color="var(--accent-cyan)" />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
                  Execute Arbitrage: {selectedOpp.symbol}
                </h3>
              </div>
              <button 
                onClick={() => setSelectedOpp(null)}
                disabled={executing}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {execResult ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <CheckCircle2 size={36} color="var(--profit-green)" style={{ margin: '0 auto 12px' }} />
                <h4 style={{ margin: 0, fontSize: '15px' }}>Arbitrage Orders Placed</h4>
                <p style={{ margin: '6px 0 16px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Both legs dispatched simultaneously across connected broker vaults.
                </p>
                <button className="btn btn-primary" onClick={() => setSelectedOpp(null)}>
                  Close
                </button>
              </div>
            ) : execPlan ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '6px' }}>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Arbitrage Type</span>
                    <div className="mono bold">{execPlan.arbitrage_type}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Projected Net Profit</span>
                    <div className="mono bold" style={{ color: 'var(--profit-green)' }}>
                      +{formatCurrency(execPlan.projected_net_profit_inr)}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Annualized Net Yield</span>
                    <div className="mono bold" style={{ color: 'var(--accent-cyan)' }}>
                      {execPlan.annualized_yield_pct}% p.a.
                    </div>
                  </div>
                </div>

                <div>
                  <h4 style={{ fontSize: '12px', fontWeight: 700, margin: '8px 0', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    Simultaneous Execution Legs
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {execPlan.legs?.map((leg: any, lIdx: number) => (
                      <div
                        key={lIdx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 12px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '6px',
                          fontSize: '12px'
                        }}
                      >
                        <div>
                          <strong className="mono" style={{ color: leg.action.startsWith('BUY') ? 'var(--profit-green)' : 'var(--loss-red)', marginRight: '8px' }}>
                            {leg.action}
                          </strong>
                          <span className="mono bold">{leg.symbol}</span>
                          <span style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>({leg.product})</span>
                        </div>
                        <div className="mono" style={{ fontSize: '11.5px' }}>
                          ₹{leg.price.toFixed(2)} · {leg.broker.toUpperCase()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  Est. Statutory Charges: ₹{execPlan.projected_statutory_charges_inr} · Turnover: ₹{execPlan.estimated_turnover?.toLocaleString('en-IN')}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                  <button className="btn btn-secondary" onClick={() => setSelectedOpp(null)} disabled={executing}>
                    Cancel
                  </button>
                  <button 
                    className="btn btn-primary" 
                    onClick={handleConfirmLiveExecution} 
                    disabled={executing}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Zap size={13} />
                    {executing ? 'Executing...' : 'Execute Simultaneous Legs'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                Preparing arbitrage dry-run plan...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
