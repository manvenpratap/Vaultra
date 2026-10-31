import { useState, useEffect } from 'react';
import { 
  Layers, 
  PieChart, 
  ShieldCheck, 
  TrendingUp, 
  TrendingDown, 
  SlidersHorizontal, 
  Activity, 
  AlertTriangle, 
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { fetchWealthDashboard } from '../utils/api';
import './FamilyWealthAnalyzer.css';

interface FamilyWealthAnalyzerProps {
  analyzerData: any;
  onSelectAccountScope?: (accountId: string) => void;
  onSwitchToRebalance?: (accountId?: string) => void;
  onSwitchToAllocationEditor?: (accountId?: string) => void;
}

export function FamilyWealthAnalyzer({
  analyzerData,
  onSelectAccountScope,
  onSwitchToRebalance,
  onSwitchToAllocationEditor
}: FamilyWealthAnalyzerProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'allocation' | 'vaults' | 'sectors' | 'holdings'>('overview');
  const [hoveredSlice, setHoveredSlice] = useState<'stocks' | 'mf' | 'cash' | null>(null);
  const [wealthDashboardData, setWealthDashboardData] = useState<any>(null);

  // Load complementary wealth dashboard data (wealth score & drift) in background
  useEffect(() => {
    fetchWealthDashboard('ALL')
      .then(res => {
        if (res) setWealthDashboardData(res);
      })
      .catch(() => {});
  }, []);

  if (!analyzerData) {
    return (
      <div className="glass-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No family portfolio analytics available. Please connect broker vaults.
      </div>
    );
  }

  const totalValue = analyzerData.family_total_value || 1;
  const totalInvested = analyzerData.family_total_invested || 0;
  const totalPnl = analyzerData.family_total_pnl || (totalValue - totalInvested);
  const totalPnlPct = analyzerData.family_total_pnl_pct || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);
  const isProfit = totalPnl >= 0;

  const alloc = analyzerData.asset_allocation || { stocks: 0, mutual_funds: 0, cash: 0 };
  const stocksVal = alloc.stocks || 0;
  const mfVal = alloc.mutual_funds || 0;
  const cashVal = alloc.cash || 0;

  const stocksPct = Math.round((stocksVal / totalValue) * 100) || 0;
  const mfPct = Math.round((mfVal / totalValue) * 100) || 0;
  const cashPct = Math.max(0, 100 - stocksPct - mfPct);

  // SVG Polar Donut math
  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  const stocksDash = (stocksPct / 100) * circumference;
  const mfDash = (mfPct / 100) * circumference;
  const cashDash = (cashPct / 100) * circumference;

  const stocksOffset = 0;
  const mfOffset = -stocksDash;
  const cashOffset = -(stocksDash + mfDash);

  // Health Score
  const healthScore = wealthDashboardData?.wealth_score || (totalPnlPct > 10 ? 86 : totalPnlPct > 0 ? 74 : 52);
  const dialCircumference = 2 * Math.PI * 44;
  const dialDashoffset = dialCircumference - (healthScore / 100) * dialCircumference;
  const healthColor = healthScore >= 75 ? 'var(--profit-green, #10b981)' : healthScore >= 50 ? 'var(--accent-amber, #ffab00)' : 'var(--loss-red, #ff2a6d)';
  const healthRating = healthScore >= 75 ? 'Optimal Health' : healthScore >= 50 ? 'Moderate Drift' : 'Elevated Risk';

  // Accounts list
  const accounts = analyzerData.accounts_breakdown || [];
  const totalSipCommitment = accounts.reduce((sum: number, acc: any) => sum + (acc.sip_commitment || 0), 0);
  const sectors = (analyzerData.sector_breakdown || []).slice(0, 8);
  const topHoldings = (analyzerData.top_holdings || []).slice(0, 8);
  const yieldStats = analyzerData.yield_by_asset_class || {};

  return (
    <div className="family-analyzer-container">
      {/* ── Section Navigator Pills ── */}
      <div className="fa-nav-strip">
        <button 
          className={`fa-nav-pill ${activeSection === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveSection('overview')}
        >
          <Activity size={14} /> Executive Brief
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'allocation' ? 'active' : ''}`}
          onClick={() => setActiveSection('allocation')}
        >
          <PieChart size={14} /> Asset Allocation &amp; Drift
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'vaults' ? 'active' : ''}`}
          onClick={() => setActiveSection('vaults')}
        >
          <ShieldCheck size={14} /> Multi-Vault Family Matrix ({accounts.length})
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'sectors' ? 'active' : ''}`}
          onClick={() => setActiveSection('sectors')}
        >
          <Layers size={14} /> Sector Diversification
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'holdings' ? 'active' : ''}`}
          onClick={() => setActiveSection('holdings')}
        >
          <TrendingUp size={14} /> Top Family Holdings ({topHoldings.length})
        </button>
      </div>

      {/* ── Executive Command Banner (Always Visible) ── */}
      <div className="fa-hero-card">
        <div className="fa-hero-left">
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>
              CONSOLIDATED FAMILY WEALTH AUDIT · {accounts.length} ACTIVE BROKER VAULTS
            </div>
            <div className="fa-hero-kpi-row">
              <span className="mono fa-hero-val">{formatCurrency(totalValue)}</span>
              <span className={`mono fa-hero-pnl-pill ${isProfit ? 'profit' : 'loss'}`}>
                {isProfit ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                {formatPercent(totalPnlPct)} ({formatCurrency(totalPnl)})
              </span>
            </div>
          </div>

          <div className="fa-hero-substats">
            <div className="fa-stat-box">
              <div className="fa-stat-label">INVESTED CAPITAL</div>
              <div className="mono fa-stat-val">{formatCurrency(totalInvested)}</div>
            </div>
            <div className="fa-stat-box">
              <div className="fa-stat-label">MONTHLY SIP RUN-RATE</div>
              <div className="mono fa-stat-val" style={{ color: 'var(--accent-cyan)' }}>
                {formatCurrency(totalSipCommitment)}/mo
              </div>
            </div>
            <div className="fa-stat-box">
              <div className="fa-stat-label">MUTUAL FUNDS YIELD</div>
              <div className="mono fa-stat-val" style={{ color: 'var(--accent-lime)' }}>
                {yieldStats['Mutual Funds'] ? `+${yieldStats['Mutual Funds']}%` : 'N/A'}
              </div>
            </div>
            <div className="fa-stat-box">
              <div className="fa-stat-label">EQUITIES YIELD</div>
              <div className={`mono fa-stat-val ${getPnlClass(yieldStats['Equities'] || 0)}`}>
                {yieldStats['Equities'] ? `${yieldStats['Equities']}%` : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Health Score Dial Widget */}
        <div className="fa-health-dial">
          <div className="fa-dial-wrapper">
            <svg width="110" height="110" viewBox="0 0 110 110">
              <circle cx="55" cy="55" r="44" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
              <circle 
                cx="55" cy="55" r="44" 
                fill="none" 
                stroke={healthColor} 
                strokeWidth="9" 
                strokeLinecap="round"
                strokeDasharray={dialCircumference}
                strokeDashoffset={dialDashoffset}
                style={{ transform: 'rotate(-90deg)', transformOrigin: 'center', transition: 'stroke-dashoffset 0.8s ease' }}
              />
            </svg>
            <div className="fa-dial-center-text">
              <span className="mono fa-dial-score" style={{ color: healthColor }}>{healthScore}</span>
              <span className="fa-dial-sublabel">/ 100</span>
            </div>
          </div>
          <span className="fa-dial-rating" style={{ color: healthColor }}>{healthRating}</span>
        </div>
      </div>

      {/* ── SECTION: EXECUTIVE BRIEF (COMBINED GRAPHS) ── */}
      {(activeSection === 'overview' || activeSection === 'allocation') && (
        <div className="grid grid-cols-2" style={{ gap: '20px' }}>
          {/* Interactive Donut Matrix */}
          <div className="glass-card stat-card-amber" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Capital Allocation</span>
                <h3 className="section-title">Asset Allocation Donut Matrix</h3>
              </div>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Hover slices for breakdown
              </span>
            </div>

            <div className="fa-donut-grid">
              <div className="fa-donut-svg-wrapper">
                <svg width="220" height="220" viewBox="0 0 220 220">
                  <circle cx="110" cy="110" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="18" />
                  
                  {/* Stocks Slice */}
                  {stocksPct > 0 && (
                    <circle 
                      cx="110" cy="110" r={radius} 
                      fill="none" 
                      stroke="var(--accent-amber)" 
                      strokeWidth={hoveredSlice === 'stocks' ? 24 : 18}
                      strokeDasharray={`${stocksDash} ${circumference}`}
                      strokeDashoffset={stocksOffset}
                      className="fa-donut-slice"
                      style={{ transform: 'rotate(-90deg)', opacity: hoveredSlice && hoveredSlice !== 'stocks' ? 0.45 : 1 }}
                      onMouseEnter={() => setHoveredSlice('stocks')}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  )}

                  {/* Mutual Funds Slice */}
                  {mfPct > 0 && (
                    <circle 
                      cx="110" cy="110" r={radius} 
                      fill="none" 
                      stroke="var(--accent-lime)" 
                      strokeWidth={hoveredSlice === 'mf' ? 24 : 18}
                      strokeDasharray={`${mfDash} ${circumference}`}
                      strokeDashoffset={mfOffset}
                      className="fa-donut-slice"
                      style={{ transform: 'rotate(-90deg)', opacity: hoveredSlice && hoveredSlice !== 'mf' ? 0.45 : 1 }}
                      onMouseEnter={() => setHoveredSlice('mf')}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  )}

                  {/* Cash Slice */}
                  {cashPct > 0 && (
                    <circle 
                      cx="110" cy="110" r={radius} 
                      fill="none" 
                      stroke="var(--accent-cyan)" 
                      strokeWidth={hoveredSlice === 'cash' ? 24 : 18}
                      strokeDasharray={`${cashDash} ${circumference}`}
                      strokeDashoffset={cashOffset}
                      className="fa-donut-slice"
                      style={{ transform: 'rotate(-90deg)', opacity: hoveredSlice && hoveredSlice !== 'cash' ? 0.45 : 1 }}
                      onMouseEnter={() => setHoveredSlice('cash')}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  )}
                </svg>

                {/* Central Dynamic Callout */}
                <div className="fa-donut-center">
                  <span className="fa-donut-center-title">
                    {hoveredSlice === 'stocks' ? 'Direct Equities' : hoveredSlice === 'mf' ? 'Mutual Funds' : hoveredSlice === 'cash' ? 'Cash Reserves' : 'Total Net Worth'}
                  </span>
                  <span className="mono fa-donut-center-val">
                    {hoveredSlice === 'stocks' ? formatCurrency(stocksVal) : hoveredSlice === 'mf' ? formatCurrency(mfVal) : hoveredSlice === 'cash' ? formatCurrency(cashVal) : formatCurrency(totalValue)}
                  </span>
                  <span className="mono fa-donut-center-pct" style={{ color: hoveredSlice === 'stocks' ? 'var(--accent-amber)' : hoveredSlice === 'mf' ? 'var(--accent-lime)' : hoveredSlice === 'cash' ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                    {hoveredSlice === 'stocks' ? `${stocksPct}% of Portfolio` : hoveredSlice === 'mf' ? `${mfPct}% of Portfolio` : hoveredSlice === 'cash' ? `${cashPct}% of Portfolio` : '100% Asset Scope'}
                  </span>
                </div>
              </div>

              {/* Allocation Legend with Drift Indicators */}
              <div className="fa-allocation-legend">
                <div 
                  className={`fa-legend-row ${hoveredSlice === 'mf' ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHoveredSlice('mf')}
                  onMouseLeave={() => setHoveredSlice(null)}
                >
                  <div className="fa-legend-header">
                    <span className="fa-legend-title-group">
                      <span className="fa-legend-dot" style={{ background: 'var(--accent-lime)' }} />
                      Mutual Funds
                    </span>
                    <span className="mono" style={{ fontWeight: 800, color: 'var(--accent-lime)' }}>
                      {formatCurrency(mfVal)} ({mfPct}%)
                    </span>
                  </div>
                  <div className="fa-progress-bar-bg">
                    <div className="fa-progress-bar-fill" style={{ width: `${mfPct}%`, background: 'var(--accent-lime)' }} />
                  </div>
                </div>

                <div 
                  className={`fa-legend-row ${hoveredSlice === 'stocks' ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHoveredSlice('stocks')}
                  onMouseLeave={() => setHoveredSlice(null)}
                >
                  <div className="fa-legend-header">
                    <span className="fa-legend-title-group">
                      <span className="fa-legend-dot" style={{ background: 'var(--accent-amber)' }} />
                      Direct Equities
                    </span>
                    <span className="mono" style={{ fontWeight: 800, color: 'var(--accent-amber)' }}>
                      {formatCurrency(stocksVal)} ({stocksPct}%)
                    </span>
                  </div>
                  <div className="fa-progress-bar-bg">
                    <div className="fa-progress-bar-fill" style={{ width: `${stocksPct}%`, background: 'var(--accent-amber)' }} />
                  </div>
                </div>

                <div 
                  className={`fa-legend-row ${hoveredSlice === 'cash' ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHoveredSlice('cash')}
                  onMouseLeave={() => setHoveredSlice(null)}
                >
                  <div className="fa-legend-header">
                    <span className="fa-legend-title-group">
                      <span className="fa-legend-dot" style={{ background: 'var(--accent-cyan)' }} />
                      Available Cash Balance
                    </span>
                    <span className="mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>
                      {formatCurrency(cashVal)} ({cashPct}%)
                    </span>
                  </div>
                  <div className="fa-progress-bar-bg">
                    <div className="fa-progress-bar-fill" style={{ width: `${cashPct}%`, background: 'var(--accent-cyan)' }} />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                  {onSwitchToRebalance && (
                    <button 
                      type="button" 
                      className="btn-primary" 
                      onClick={() => onSwitchToRebalance('ALL')}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '12px', padding: '8px 12px' }}
                    >
                      <Sparkles size={13} /> AI Rebalance
                    </button>
                  )}
                  {onSwitchToAllocationEditor && (
                    <button 
                      type="button" 
                      className="btn-secondary" 
                      onClick={() => onSwitchToAllocationEditor('ALL')}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '12px', padding: '8px 12px' }}
                    >
                      <SlidersHorizontal size={13} /> Edit Targets
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sector Diversification Snapshot */}
          <div className="glass-card stat-card-cyan" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="section-tag">Diversification Radar</span>
                <h3 className="section-title">Industry Sector Exposure</h3>
              </div>
              <span className="badge badge-success" style={{ fontSize: '10px' }}>
                {sectors.length} TRACKED SECTORS
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {sectors.map((sec: any, idx: number) => {
                const colors = ['var(--accent-cyan)', 'var(--accent-amber)', 'var(--accent-lime)', 'var(--accent-violet, #c084fc)', '#ff2a6d', '#0066ff'];
                const color = colors[idx % colors.length];
                return (
                  <div key={sec.sector} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{sec.sector}</span>
                      <span className="mono">
                        <span style={{ color: 'var(--text-secondary)', marginRight: '8px' }}>{formatCurrency(sec.value)}</span>
                        <strong style={{ color }}>{sec.percentage}%</strong>
                      </span>
                    </div>
                    <div className="fa-progress-bar-bg">
                      <div 
                        className="fa-progress-bar-fill" 
                        style={{ 
                          width: `${Math.min(sec.percentage * 4, 100)}%`, 
                          background: color,
                          boxShadow: `0 0 8px ${color}`
                        }} 
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION: MULTI-VAULT FAMILY CAPITAL MATRIX ── */}
      {(activeSection === 'overview' || activeSection === 'vaults') && (
        <div className="glass-card stat-card-purple" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <span className="section-tag">Family Member Capital Matrix</span>
              <h3 className="section-title">Connected Vault Distribution &amp; Risk Spread</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                Proportional capital contribution, asset allocation balance, and unrealized return for each family account.
              </p>
            </div>
            <div className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              {accounts.length} Active Portfolios
            </div>
          </div>

          <div className="fa-vaults-list">
            {accounts.map((acc: any) => {
              const accTotal = acc.total_account_value || 1;
              const sPct = Math.round(((acc.stock_value || 0) / accTotal) * 100);
              const mPct = Math.round(((acc.mf_value || 0) / accTotal) * 100);
              const cPct = Math.max(0, 100 - sPct - mPct);
              const isZerodha = acc.broker.toLowerCase() === 'zerodha';

              return (
                <div key={acc.account_id} className="fa-vault-card">
                  <div className="fa-vault-header-row">
                    <div className="fa-vault-info">
                      <span className={`fa-broker-pill ${isZerodha ? 'zerodha' : 'upstox'}`}>
                        {acc.broker}
                      </span>
                      <div>
                        <div className="fa-vault-name">{acc.label}</div>
                        <div className="mono fa-vault-user">{acc.user_id} · Weight: {(acc.allocation_weight * 100).toFixed(0)}%</div>
                      </div>
                    </div>

                    <div className="fa-vault-numbers">
                      <div>
                        <div className="mono fa-vault-total">{formatCurrency(acc.total_account_value)}</div>
                        <div className={`mono ${getPnlClass(acc.total_account_pnl)}`} style={{ fontSize: '12px', fontWeight: 700 }}>
                          {acc.total_account_pnl >= 0 ? '+' : ''}{formatCurrency(acc.total_account_pnl)} ({formatPercent(acc.total_account_pnl_pct)})
                        </div>
                      </div>
                      <span className="mono fa-vault-share-badge">
                        {acc.share_of_family_wealth_pct}% Wealth
                      </span>
                    </div>
                  </div>

                  {/* Multi-Segment Stacked Capital Bar */}
                  <div className="fa-stacked-bar">
                    <div style={{ width: `${sPct}%`, background: 'var(--accent-amber)' }} title={`Stocks: ${formatCurrency(acc.stock_value)} (${sPct}%)`} className="fa-stacked-segment" />
                    <div style={{ width: `${mPct}%`, background: 'var(--accent-lime)' }} title={`Mutual Funds: ${formatCurrency(acc.mf_value)} (${mPct}%)`} className="fa-stacked-segment" />
                    <div style={{ width: `${cPct}%`, background: 'var(--accent-cyan)' }} title={`Cash: ${formatCurrency(acc.cash_balance)} (${cPct}%)`} className="fa-stacked-segment" />
                  </div>

                  {/* Vault Breakdown Chips & Drill-down Button */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div className="fa-vault-breakdown-chips mono">
                      <span className="fa-vault-chip">
                        <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>● Stocks:</span> {formatCurrency(acc.stock_value)} ({acc.stock_holdings_count})
                      </span>
                      <span className="fa-vault-chip">
                        <span style={{ color: 'var(--accent-lime)', fontWeight: 700 }}>● MFs:</span> {formatCurrency(acc.mf_value)} ({acc.mf_holdings_count})
                      </span>
                      <span className="fa-vault-chip">
                        <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>● Cash:</span> {formatCurrency(acc.cash_balance)}
                      </span>
                      {acc.sip_commitment > 0 && (
                        <span className="fa-vault-chip" style={{ color: 'var(--accent-amber)' }}>
                          ● SIP: {formatCurrency(acc.sip_commitment)}/mo
                        </span>
                      )}
                    </div>

                    {onSelectAccountScope && (
                      <button 
                        type="button" 
                        className="btn-secondary" 
                        style={{ padding: '4px 12px', fontSize: '11px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={() => onSelectAccountScope(acc.account_id)}
                      >
                        Inspect {acc.label}'s Holdings <ArrowRight size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── SECTION: TOP HOLDINGS & CROSS-FUND DUPLICATION ── */}
      {(activeSection === 'overview' || activeSection === 'holdings') && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <span className="section-tag">Cross-Family Equity Concentrations</span>
              <h3 className="section-title">Top 8 Equity Holdings Across All Vaults</h3>
            </div>
            <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Aggregated across all connected accounts
            </span>
          </div>

          <div className="fa-holdings-grid">
            {topHoldings.map((h: any, idx: number) => {
              const weightPct = ((h.value / totalValue) * 100).toFixed(1);
              return (
                <div key={h.symbol} className="fa-holding-item">
                  <div className="fa-holding-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 800 }}>#{idx + 1}</span>
                      <span className="mono fa-holding-sym">{h.symbol}</span>
                    </div>
                    <span className={`badge ${getPnlClass(h.return_pct)}`} style={{ fontSize: '10px' }}>
                      {formatPercent(h.return_pct)}
                    </span>
                  </div>
                  <div className="mono fa-holding-val">{formatCurrency(h.value)}</div>
                  <div className="fa-holding-bottom">
                    <span style={{ color: 'var(--text-muted)' }}>{weightPct}% of Family Net Worth</span>
                    <span className={`mono ${getPnlClass(h.pnl)}`} style={{ fontWeight: 700 }}>
                      {h.pnl >= 0 ? '+' : ''}{formatCurrency(h.pnl)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── SECTION: SECTOR DEEP-DIVE RADAR ── */}
      {activeSection === 'sectors' && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <span className="section-tag">Industrial Diversification</span>
              <h3 className="section-title">Complete Sector Exposure Matrix</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                Sectors exceeding 25% threshold trigger an automated rebalancing concentration alert.
              </p>
            </div>
          </div>

          <div className="fa-sectors-grid">
            {(analyzerData.sector_breakdown || []).map((sec: any) => {
              const isConcentrated = sec.percentage >= 25;
              return (
                <div key={sec.sector} className="fa-sector-card" style={{ borderColor: isConcentrated ? 'var(--accent-amber)' : undefined }}>
                  <div className="fa-sector-top">
                    <span className="fa-sector-name">{sec.sector}</span>
                    <div className="fa-sector-stats">
                      <span className="mono" style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>{formatCurrency(sec.value)}</span>
                      <strong className="mono" style={{ color: isConcentrated ? 'var(--accent-amber)' : 'var(--accent-cyan)', fontSize: '13px' }}>
                        {sec.percentage}%
                      </strong>
                    </div>
                  </div>
                  <div className="fa-progress-bar-bg">
                    <div 
                      className="fa-progress-bar-fill" 
                      style={{ 
                        width: `${Math.min(sec.percentage * 3.5, 100)}%`, 
                        background: isConcentrated ? 'var(--accent-amber)' : 'var(--accent-cyan)' 
                      }} 
                    />
                  </div>
                  {isConcentrated && (
                    <div style={{ fontSize: '10.5px', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                      <AlertTriangle size={12} /> High Sector Concentration Alert
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
