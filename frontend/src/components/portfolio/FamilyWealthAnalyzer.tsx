import { useState, useEffect, useMemo } from 'react';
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
  Sparkles,
  CircleDot,
  Grid,
  Wallet,
  CheckCircle2,
  ArrowUpRight,
  GitCommit
} from 'lucide-react';
import { formatCurrency, formatPercent, getPnlClass } from '../../utils/formatters';
import { fetchWealthDashboard } from '../../utils/api';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { CapitalSankeyFlow } from '../common/CapitalSankeyFlow';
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
  const [activeSection, setActiveSection] = useState<'overview' | 'allocation' | 'vaults' | 'sectors' | 'holdings' | 'sankey'>('overview');
  const [donutViewMode, setDonutViewMode] = useState<'orbit' | 'matrix'>('orbit');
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

  // Accounts list & vault distribution decomposition (kept above early return for Rules of Hooks)
  const alloc = analyzerData?.asset_allocation || { stocks: 0, mutual_funds: 0, cash: 0 };
  const stocksVal = alloc.stocks || 0;
  const mfVal = alloc.mutual_funds || 0;
  const cashVal = alloc.cash || 0;
  const accounts = analyzerData?.accounts_breakdown || [];

  const vaultDistribution = useMemo(() => {
    const palette = ['var(--accent-cyan, #38bdf8)', 'var(--accent-violet, #a78bfa)', 'var(--accent-amber, #f59e0b)', 'var(--accent-rose, #f43f5e)', '#10b981'];
    return {
      stocks: accounts.map((a: any, i: number) => ({
        id: a.account_id,
        label: a.label || a.user_id,
        val: a.stock_value || 0,
        sharePct: stocksVal > 0 ? ((a.stock_value || 0) / stocksVal) * 100 : 0,
        color: palette[i % palette.length]
      })).filter((v: any) => v.val > 0),
      mf: accounts.map((a: any, i: number) => ({
        id: a.account_id,
        label: a.label || a.user_id,
        val: a.mf_value || 0,
        sharePct: mfVal > 0 ? ((a.mf_value || 0) / mfVal) * 100 : 0,
        color: palette[i % palette.length]
      })).filter((v: any) => v.val > 0),
      cash: accounts.map((a: any, i: number) => ({
        id: a.account_id,
        label: a.label || a.user_id,
        val: a.cash_balance || 0,
        sharePct: cashVal > 0 ? ((a.cash_balance || 0) / cashVal) * 100 : 0,
        color: palette[i % palette.length]
      })).filter((v: any) => v.val > 0)
    };
  }, [accounts, stocksVal, mfVal, cashVal]);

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

  const stocksPct = totalValue > 0 ? (stocksVal / totalValue) * 100 : 0;
  const mfPct = totalValue > 0 ? (mfVal / totalValue) * 100 : 0;
  const cashPct = totalValue > 0 ? (cashVal / totalValue) * 100 : 0;

  // Target allocations and drift metrics
  const targetAlloc = wealthDashboardData?.target_allocation?.allocation || { equity: 50.0, mutual_fund: 45.0, cash: 5.0 };
  const targetEquity = Number(targetAlloc.equity ?? targetAlloc.stocks ?? 50.0);
  const targetMF = Number(targetAlloc.mutual_fund ?? targetAlloc.mutual_funds ?? 45.0);
  const targetCash = Number(targetAlloc.cash ?? 5.0);

  const equityDrift = Number((stocksPct - targetEquity).toFixed(1));
  const mfDrift = Number((mfPct - targetMF).toFixed(1));
  const cashDrift = Number((cashPct - targetCash).toFixed(1));

  const maxDrift = Math.max(Math.abs(equityDrift), Math.abs(mfDrift), Math.abs(cashDrift));
  const hasSignificantDrift = maxDrift >= 4.0;

  // SVG Polar Donut math (320x320 viewbox, center 160, 160)
  const donutRadius = 112;
  const circumference = 2 * Math.PI * donutRadius;
  const sliceGap = 4.2; // Clean laser-cut gap

  const stocksArc = stocksPct > 0 ? Math.max(4, (stocksPct / 100) * circumference - sliceGap) : 0;
  const mfArc = mfPct > 0 ? Math.max(4, (mfPct / 100) * circumference - sliceGap) : 0;
  const cashArc = cashPct > 0 ? Math.max(4, (cashPct / 100) * circumference - sliceGap) : 0;

  const stocksOffset = 0;
  const mfOffset = -((stocksPct / 100) * circumference);
  const cashOffset = -(((stocksPct + mfPct) / 100) * circumference);

  // Health Score
  const healthScore = wealthDashboardData?.wealth_score || (totalPnlPct > 10 ? 86 : totalPnlPct > 0 ? 74 : 52);
  const dialCircumference = 2 * Math.PI * 44;
  const dialDashoffset = dialCircumference - (healthScore / 100) * dialCircumference;
  const healthColor = healthScore >= 75 ? 'var(--profit-green, #10b981)' : healthScore >= 50 ? 'var(--accent-amber, #ffab00)' : 'var(--loss-red, #ff2a6d)';
  const healthRating = healthScore >= 75 ? 'Optimal Health' : healthScore >= 50 ? 'Moderate Drift' : 'Elevated Risk';

  // Accounts list metrics
  const totalSipCommitment = analyzerData.family_total_monthly_sip ?? analyzerData.monthly_sip_commitment ?? accounts.reduce((sum: number, acc: any) => sum + (acc.monthly_sip_commitment ?? acc.sip_commitment ?? 0), 0);
  const totalPeriodicSip = analyzerData.periodic_sip_commitment ?? accounts.reduce((sum: number, acc: any) => sum + (acc.periodic_sip_commitment ?? acc.sip_commitment ?? 0), 0);
  const hasWeeklySip = Boolean(analyzerData.has_weekly_sip || accounts.some((acc: any) => acc.has_weekly_sip));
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
          <Layers size={14} /> Sector Exposure &amp; Concentration Matrix
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'holdings' ? 'active' : ''}`}
          onClick={() => setActiveSection('holdings')}
        >
          <TrendingUp size={14} /> Top Family Holdings ({topHoldings.length})
        </button>
        <button 
          className={`fa-nav-pill ${activeSection === 'sankey' ? 'active' : ''}`}
          onClick={() => setActiveSection('sankey')}
        >
          <GitCommit size={14} /> Kinetic Capital Flow
        </button>
      </div>

      {/* ── Executive Command Banner (Always Visible) ── */}
      <div className="fa-hero-card">
        <div className="fa-hero-left">
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-accent, #9ba1ff)', letterSpacing: '0.02em', marginBottom: '4px' }}>
              Consolidated family wealth audit · {accounts.length} active broker vaults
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
              <div className="fa-stat-label">
                MONTHLY SIP RUN-RATE
                {hasWeeklySip && (
                  <span style={{ fontSize: '10px', marginLeft: '4px', color: 'var(--accent-amber)', fontWeight: 700 }} title="Normalized monthly equivalent including weekly SIP schedules">
                    (Norm.)
                  </span>
                )}
              </div>
              <div className="mono fa-stat-val" style={{ color: 'var(--color-accent, #9ba1ff)' }}>
                {formatCurrency(totalSipCommitment)}/mo
              </div>
              {hasWeeklySip && (
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }} title={`Aggregated periodic installment amount: ${formatCurrency(totalPeriodicSip)}`}>
                  Includes weekly SIPs normalized ({formatCurrency(totalPeriodicSip)} periodic)
                </div>
              )}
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

      {/* ── SECTION: ASSET ALLOCATION DONUT MATRIX (FULL WIDTH) ── */}
      {(activeSection === 'overview' || activeSection === 'allocation') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
          {/* Interactive Donut Matrix Card (Full Width) */}
          <div className="glass-card stat-card-amber fa-donut-card w-full" style={{ padding: '24px', width: '100%' }}>
            <div className="fa-card-header-flex">
              <div>
                <h3 className="section-title">Asset Allocation Donut Matrix</h3>
              </div>
              <div className="fa-view-toggle">
                <button
                  type="button"
                  className={`fa-view-toggle-btn ${donutViewMode === 'orbit' ? 'active' : ''}`}
                  onClick={() => setDonutViewMode('orbit')}
                >
                  <CircleDot size={12} />
                  Radial Orbit
                </button>
                <button
                  type="button"
                  className={`fa-view-toggle-btn ${donutViewMode === 'matrix' ? 'active' : ''}`}
                  onClick={() => setDonutViewMode('matrix')}
                >
                  <Grid size={12} />
                  Vault Heat Matrix
                </button>
              </div>
            </div>

            {donutViewMode === 'orbit' ? (
              <div className="fa-donut-grid">
                {/* SVG Concentric HUD */}
                <div className="fa-donut-svg-wrapper">
                  <svg width="320" height="320" viewBox="0 0 320 320" className="fa-donut-svg">
                    <defs>
                      <radialGradient id="donutCenterGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor={
                          hoveredSlice === 'stocks' ? 'var(--accent-amber)' :
                          hoveredSlice === 'mf' ? 'var(--accent-lime)' :
                          hoveredSlice === 'cash' ? 'var(--accent-cyan)' :
                          'rgba(255, 255, 255, 0.15)'
                        } stopOpacity={hoveredSlice ? "0.14" : "0.03"} />
                        <stop offset="100%" stopColor="transparent" stopOpacity="0" />
                      </radialGradient>
                      <filter id="sliceGlow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                      </filter>
                    </defs>

                    {/* Ambient Glow Center */}
                    <circle cx="160" cy="160" r="88" fill="url(#donutCenterGlow)" />

                    {/* Outer Reference Orbit (Radius 136) */}
                    <circle cx="160" cy="160" r="136" fill="none" stroke="rgba(255, 255, 255, 0.05)" strokeWidth="1" strokeDasharray="3 4" />

                    {/* Inner Reference Ring (Radius 88) */}
                    <circle cx="160" cy="160" r="88" fill="none" stroke="rgba(255, 255, 255, 0.06)" strokeWidth="1.5" />

                    {/* Base Donut Track (Radius 112) */}
                    <circle cx="160" cy="160" r={donutRadius} fill="none" stroke="rgba(255, 255, 255, 0.04)" strokeWidth="20" />

                    {/* Direct Equities Slice */}
                    {stocksPct > 0 && (
                      <circle 
                        cx="160" cy="160" r={donutRadius} 
                        fill="none" 
                        stroke="var(--accent-amber)" 
                        strokeWidth={hoveredSlice === 'stocks' ? 26 : 20}
                        strokeDasharray={`${stocksArc} ${circumference}`}
                        strokeDashoffset={stocksOffset}
                        strokeLinecap="butt"
                        className="fa-donut-slice"
                        style={{ 
                          transform: 'rotate(-90deg)', 
                          transformOrigin: '160px 160px',
                          opacity: hoveredSlice && hoveredSlice !== 'stocks' ? 0.35 : 1,
                          filter: hoveredSlice === 'stocks' ? 'url(#sliceGlow)' : undefined
                        }}
                        onMouseEnter={() => setHoveredSlice('stocks')}
                        onMouseLeave={() => setHoveredSlice(null)}
                      />
                    )}

                    {/* Mutual Funds Slice */}
                    {mfPct > 0 && (
                      <circle 
                        cx="160" cy="160" r={donutRadius} 
                        fill="none" 
                        stroke="var(--accent-lime)" 
                        strokeWidth={hoveredSlice === 'mf' ? 26 : 20}
                        strokeDasharray={`${mfArc} ${circumference}`}
                        strokeDashoffset={mfOffset}
                        strokeLinecap="butt"
                        className="fa-donut-slice"
                        style={{ 
                          transform: 'rotate(-90deg)', 
                          transformOrigin: '160px 160px',
                          opacity: hoveredSlice && hoveredSlice !== 'mf' ? 0.35 : 1,
                          filter: hoveredSlice === 'mf' ? 'url(#sliceGlow)' : undefined
                        }}
                        onMouseEnter={() => setHoveredSlice('mf')}
                        onMouseLeave={() => setHoveredSlice(null)}
                      />
                    )}

                    {/* Cash Reserves Slice */}
                    {cashPct > 0 && (
                      <circle 
                        cx="160" cy="160" r={donutRadius} 
                        fill="none" 
                        stroke="var(--accent-cyan)" 
                        strokeWidth={hoveredSlice === 'cash' ? 26 : 20}
                        strokeDasharray={`${cashArc} ${circumference}`}
                        strokeDashoffset={cashOffset}
                        strokeLinecap="butt"
                        className="fa-donut-slice"
                        style={{ 
                          transform: 'rotate(-90deg)', 
                          transformOrigin: '160px 160px',
                          opacity: hoveredSlice && hoveredSlice !== 'cash' ? 0.35 : 1,
                          filter: hoveredSlice === 'cash' ? 'url(#sliceGlow)' : undefined
                        }}
                        onMouseEnter={() => setHoveredSlice('cash')}
                        onMouseLeave={() => setHoveredSlice(null)}
                      />
                    )}
                  </svg>

                  {/* Central Dynamic Telemetry Core */}
                  <div className="fa-donut-center">
                    <span className="fa-donut-center-title">
                      {hoveredSlice === 'stocks' ? 'Direct Equities' : 
                       hoveredSlice === 'mf' ? 'Mutual Funds' : 
                       hoveredSlice === 'cash' ? 'Cash Buffer' : 
                       'Net Assets'}
                    </span>
                    <span className="mono fa-donut-center-val">
                      {hoveredSlice === 'stocks' ? formatCurrency(stocksVal) : 
                       hoveredSlice === 'mf' ? formatCurrency(mfVal) : 
                       hoveredSlice === 'cash' ? formatCurrency(cashVal) : 
                       formatCurrency(totalValue)}
                    </span>
                    <div className="fa-donut-center-badge" style={{
                      borderColor: hoveredSlice === 'stocks' ? 'var(--accent-amber)' : hoveredSlice === 'mf' ? 'var(--accent-lime)' : hoveredSlice === 'cash' ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                      color: hoveredSlice === 'stocks' ? 'var(--accent-amber)' : hoveredSlice === 'mf' ? 'var(--accent-lime)' : hoveredSlice === 'cash' ? 'var(--accent-cyan)' : 'var(--text-primary)'
                    }}>
                      <span className="mono">
                        {hoveredSlice === 'stocks' ? `${stocksPct.toFixed(1)}%` : 
                         hoveredSlice === 'mf' ? `${mfPct.toFixed(1)}%` : 
                         hoveredSlice === 'cash' ? `${cashPct.toFixed(1)}%` : 
                         '100% Total'}
                      </span>
                      {hoveredSlice && (
                        <span style={{ fontSize: '11px', opacity: 0.85 }}>
                          ({(hoveredSlice === 'stocks' ? equityDrift : hoveredSlice === 'mf' ? mfDrift : cashDrift) > 0 ? '+' : ''}
                           {(hoveredSlice === 'stocks' ? equityDrift : hoveredSlice === 'mf' ? mfDrift : cashDrift).toFixed(1)}% drift)
                        </span>
                      )}
                    </div>
                    <span className="fa-donut-center-sub">
                      {hoveredSlice === 'stocks' ? `${vaultDistribution.stocks.length} contributing vaults` : 
                       hoveredSlice === 'mf' ? `${vaultDistribution.mf.length} contributing vaults` : 
                       hoveredSlice === 'cash' ? 'Liquid execution capital' : 
                       `${accounts.length} Family Vaults Connected`}
                    </span>
                  </div>
                </div>

                {/* Interactive Legend & Breakdown List */}
                <div className="fa-telemetry-list">
                  {/* Mutual Funds Item */}
                  <div 
                    className={`fa-telemetry-row ${hoveredSlice === 'mf' ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHoveredSlice('mf')}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    <div className="fa-telemetry-top">
                      <div className="fa-telemetry-title-group">
                        <div className="fa-telemetry-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-lime) 15%, transparent)', color: 'var(--accent-lime)' }}>
                          <PieChart size={13} />
                        </div>
                        <span>Mutual Funds</span>
                        <span className="fa-telemetry-count-pill">
                          {accounts.reduce((s: number, a: any) => s + (a.mf_holdings_count || 0), 0)} schemes
                        </span>
                      </div>
                      <div className="fa-telemetry-val-group">
                        <span className="mono fa-telemetry-val" style={{ color: 'var(--accent-lime)' }}>
                          {formatCurrency(mfVal)}
                        </span>
                        <span className="mono fa-telemetry-pct">
                          {mfPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="fa-telemetry-meta">
                      <span>Target: <strong className="mono">{targetMF.toFixed(1)}%</strong></span>
                      <span className={`fa-drift-chip ${mfDrift > 3 ? 'overweight' : mfDrift < -3 ? 'underweight' : 'aligned'}`}>
                        {mfDrift > 0 ? `+${mfDrift.toFixed(1)}% Overweight` : mfDrift < 0 ? `${mfDrift.toFixed(1)}% Underweight` : 'Aligned'}
                      </span>
                    </div>

                    {/* Vault Split Micro-bar */}
                    <div className="fa-vault-micro-bar">
                      {vaultDistribution.mf.map((v: any) => (
                        <div 
                          key={v.id} 
                          className="fa-vault-micro-seg" 
                          style={{ width: `${v.sharePct}%`, background: v.color }} 
                          title={`${v.label}: ${formatCurrency(v.val)} (${v.sharePct.toFixed(1)}%)`}
                        />
                      ))}
                    </div>
                    <div className="fa-vault-contributors-preview">
                      <span>Vault split:</span>
                      {vaultDistribution.mf.slice(0, 3).map((v: any) => (
                        <span key={v.id} className="fa-vault-dot-preview">
                          <span className="fa-vault-dot-indicator" style={{ background: v.color }} />
                          {v.label} {v.sharePct.toFixed(0)}%
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Direct Equities Item */}
                  <div 
                    className={`fa-telemetry-row ${hoveredSlice === 'stocks' ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHoveredSlice('stocks')}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    <div className="fa-telemetry-top">
                      <div className="fa-telemetry-title-group">
                        <div className="fa-telemetry-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', color: 'var(--accent-amber)' }}>
                          <TrendingUp size={13} />
                        </div>
                        <span>Direct Equities</span>
                        <span className="fa-telemetry-count-pill">
                          {accounts.reduce((s: number, a: any) => s + (a.stock_holdings_count || 0), 0)} stocks
                        </span>
                      </div>
                      <div className="fa-telemetry-val-group">
                        <span className="mono fa-telemetry-val" style={{ color: 'var(--accent-amber)' }}>
                          {formatCurrency(stocksVal)}
                        </span>
                        <span className="mono fa-telemetry-pct">
                          {stocksPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="fa-telemetry-meta">
                      <span>Target: <strong className="mono">{targetEquity.toFixed(1)}%</strong></span>
                      <span className={`fa-drift-chip ${equityDrift > 3 ? 'overweight' : equityDrift < -3 ? 'underweight' : 'aligned'}`}>
                        {equityDrift > 0 ? `+${equityDrift.toFixed(1)}% Overweight` : equityDrift < 0 ? `${equityDrift.toFixed(1)}% Underweight` : 'Aligned'}
                      </span>
                    </div>

                    {/* Vault Split Micro-bar */}
                    <div className="fa-vault-micro-bar">
                      {vaultDistribution.stocks.map((v: any) => (
                        <div 
                          key={v.id} 
                          className="fa-vault-micro-seg" 
                          style={{ width: `${v.sharePct}%`, background: v.color }} 
                          title={`${v.label}: ${formatCurrency(v.val)} (${v.sharePct.toFixed(1)}%)`}
                        />
                      ))}
                    </div>
                    <div className="fa-vault-contributors-preview">
                      <span>Vault split:</span>
                      {vaultDistribution.stocks.slice(0, 3).map((v: any) => (
                        <span key={v.id} className="fa-vault-dot-preview">
                          <span className="fa-vault-dot-indicator" style={{ background: v.color }} />
                          {v.label} {v.sharePct.toFixed(0)}%
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Cash Buffer Item */}
                  <div 
                    className={`fa-telemetry-row ${hoveredSlice === 'cash' ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHoveredSlice('cash')}
                    onMouseLeave={() => setHoveredSlice(null)}
                  >
                    <div className="fa-telemetry-top">
                      <div className="fa-telemetry-title-group">
                        <div className="fa-telemetry-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', color: 'var(--accent-cyan)' }}>
                          <Wallet size={13} />
                        </div>
                        <span>Cash Reserves</span>
                        <span className="fa-telemetry-count-pill">Liquid</span>
                      </div>
                      <div className="fa-telemetry-val-group">
                        <span className="mono fa-telemetry-val" style={{ color: 'var(--accent-cyan)' }}>
                          {formatCurrency(cashVal)}
                        </span>
                        <span className="mono fa-telemetry-pct">
                          {cashPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="fa-telemetry-meta">
                      <span>Target: <strong className="mono">{targetCash.toFixed(1)}%</strong></span>
                      <span className="fa-drift-chip aligned">
                        {cashDrift >= 0 ? `+${cashDrift.toFixed(1)}%` : `${cashDrift.toFixed(1)}%`} Buffer
                      </span>
                    </div>

                    {/* Vault Split Micro-bar */}
                    <div className="fa-vault-micro-bar">
                      {vaultDistribution.cash.map((v: any) => (
                        <div 
                          key={v.id} 
                          className="fa-vault-micro-seg" 
                          style={{ width: `${v.sharePct}%`, background: v.color }} 
                          title={`${v.label}: ${formatCurrency(v.val)} (${v.sharePct.toFixed(1)}%)`}
                        />
                      ))}
                    </div>
                    <div className="fa-vault-contributors-preview">
                      <span>Vault split:</span>
                      {vaultDistribution.cash.slice(0, 2).map((v: any) => (
                        <span key={v.id} className="fa-vault-dot-preview">
                          <span className="fa-vault-dot-indicator" style={{ background: v.color }} />
                          {v.label} {v.sharePct.toFixed(0)}%
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Cross-Vault Heat Matrix Mode */
              <div className="fa-matrix-table-wrapper">
                <table className="fa-matrix-table">
                  <thead>
                    <tr>
                      <th>Family Vault</th>
                      <th>Direct Equities</th>
                      <th>Mutual Funds</th>
                      <th>Cash Reserves</th>
                      <th>Vault Net Worth</th>
                      <th>Family Share</th>
                      <th style={{ textAlign: 'center' }}>Scope Focus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((acc: any, idx: number) => {
                      const accTotal = acc.total_account_value || ((acc.stock_value || 0) + (acc.mf_value || 0) + (acc.cash_balance || 0)) || 1;
                      const accEqPct = (((acc.stock_value || 0) / accTotal) * 100).toFixed(1);
                      const accMfPct = (((acc.mf_value || 0) / accTotal) * 100).toFixed(1);
                      const accCashPct = (((acc.cash_balance || 0) / accTotal) * 100).toFixed(1);
                      const palette = ['#38bdf8', '#a78bfa', '#f59e0b', '#f43f5e', '#10b981'];
                      const vColor = palette[idx % palette.length];

                      return (
                        <tr key={acc.account_id} className="fa-matrix-row">
                          <td>
                            <div className="fa-matrix-vault-col">
                              <div className="fa-matrix-vault-avatar" style={{ background: vColor }}>
                                {(acc.label || acc.user_id || 'V')[0].toUpperCase()}
                              </div>
                              <div>
                                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {acc.label || acc.user_id}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                                  <BrokerLogo broker={acc.broker} size="xs" />
                                  <span className="mono">{acc.user_id}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="fa-matrix-cell-stack">
                              <span className="mono fa-matrix-cell-val" style={{ color: (acc.stock_value || 0) > 0 ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                                {formatCurrency(acc.stock_value || 0)}
                              </span>
                              <span className="mono fa-matrix-cell-sub">
                                {accEqPct}% ({acc.stock_holdings_count || 0} stocks)
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="fa-matrix-cell-stack">
                              <span className="mono fa-matrix-cell-val" style={{ color: (acc.mf_value || 0) > 0 ? 'var(--accent-lime)' : 'var(--text-muted)' }}>
                                {formatCurrency(acc.mf_value || 0)}
                              </span>
                              <span className="mono fa-matrix-cell-sub">
                                {accMfPct}% ({acc.mf_holdings_count || 0} schemes)
                              </span>
                              {((acc.monthly_sip_commitment || acc.sip_commitment || 0) > 0) && (
                                <span 
                                  className="mono" 
                                  style={{ fontSize: '10px', color: 'var(--accent-amber)', marginTop: '2px' }}
                                  title={acc.has_weekly_sip ? `Weekly SIP normalized: ${formatCurrency(acc.periodic_sip_commitment || 0)}/wk -> ${formatCurrency(acc.monthly_sip_commitment || acc.sip_commitment)}/mo` : 'Active Monthly SIP'}
                                >
                                  SIP {formatCurrency(acc.monthly_sip_commitment ?? acc.sip_commitment)}/mo{acc.has_weekly_sip ? ' (wk)' : ''}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="fa-matrix-cell-stack">
                              <span className="mono fa-matrix-cell-val" style={{ color: (acc.cash_balance || 0) > 0 ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                                {formatCurrency(acc.cash_balance || 0)}
                              </span>
                              <span className="mono fa-matrix-cell-sub">
                                {accCashPct}%
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="fa-matrix-cell-stack">
                              <span className="mono fa-matrix-cell-val" style={{ color: 'var(--text-primary)' }}>
                                {formatCurrency(accTotal)}
                              </span>
                              <span className="mono fa-matrix-cell-sub" style={{ color: getPnlClass(acc.total_account_pnl || 0) }}>
                                {acc.total_account_pnl !== undefined ? `${acc.total_account_pnl >= 0 ? '+' : ''}${formatCurrency(acc.total_account_pnl)}` : ''}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className="mono" style={{ fontWeight: 800, color: vColor }}>
                              {(acc.share_of_family_wealth_pct || ((accTotal / totalValue) * 100)).toFixed(1)}%
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {onSelectAccountScope && (
                              <button
                                type="button"
                                className="fa-matrix-scope-btn"
                                onClick={() => onSelectAccountScope(acc.account_id)}
                                title={`Focus portfolio view on ${acc.label || acc.user_id}`}
                              >
                                Focus <ArrowUpRight size={11} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {/* Totals Row */}
                    <tr className="fa-matrix-row totals">
                      <td>
                        <strong style={{ color: 'var(--text-primary)' }}>Total Family Assets</strong>
                      </td>
                      <td>
                        <span className="mono" style={{ color: 'var(--accent-amber)', fontWeight: 800 }}>
                          {formatCurrency(stocksVal)} ({stocksPct.toFixed(1)}%)
                        </span>
                      </td>
                      <td>
                        <span className="mono" style={{ color: 'var(--accent-lime)', fontWeight: 800 }}>
                          {formatCurrency(mfVal)} ({mfPct.toFixed(1)}%)
                        </span>
                      </td>
                      <td>
                        <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 800 }}>
                          {formatCurrency(cashVal)} ({cashPct.toFixed(1)}%)
                        </span>
                      </td>
                      <td>
                        <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 800 }}>
                          {formatCurrency(totalValue)}
                        </span>
                      </td>
                      <td>
                        <span className="mono" style={{ fontWeight: 800 }}>100.0%</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge badge-success" style={{ fontSize: '11px' }}>4 VAULTS</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Drift Alert & Action Footer */}
            <div className="fa-donut-footer">
              <div className="fa-drift-alert-banner">
                {hasSignificantDrift ? (
                  <AlertTriangle size={14} color="var(--accent-amber)" style={{ flexShrink: 0 }} />
                ) : (
                  <CheckCircle2 size={14} color="var(--profit-green)" style={{ flexShrink: 0 }} />
                )}
                <span>
                  {hasSignificantDrift ? (
                    <>
                      <strong>Allocation Drift Notice:</strong> Mutual Funds are <strong>+{mfDrift.toFixed(1)}% overweight</strong> (target {targetMF.toFixed(1)}%), while Equities are <strong>{equityDrift.toFixed(1)}% underweight</strong>. Rebalancing can capture paper gains and realign exposure.
                    </>
                  ) : (
                    <>
                      <strong>Target Allocation Aligned:</strong> Asset classes are within target thresholds ({targetEquity.toFixed(0)}% Equities · {targetMF.toFixed(0)}% MFs · {targetCash.toFixed(0)}% Cash).
                    </>
                  )}
                </span>
              </div>

              <div className="fa-donut-actions">
                {onSwitchToRebalance && (
                  <button 
                    type="button" 
                    className="btn-primary" 
                    onClick={() => onSwitchToRebalance('ALL')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', padding: '7px 12px' }}
                  >
                    <Sparkles size={12} /> AI Rebalance
                  </button>
                )}
                {onSwitchToAllocationEditor && (
                  <button 
                    type="button" 
                    className="btn-secondary" 
                    onClick={() => onSwitchToAllocationEditor('ALL')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', padding: '7px 12px' }}
                  >
                    <SlidersHorizontal size={12} /> Edit Targets
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION: MULTI-VAULT FAMILY CAPITAL MATRIX ── */}
      {(activeSection === 'overview' || activeSection === 'vaults') && (
        <div className="glass-card stat-card-purple" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 className="section-title">Connected Vault Distribution &amp; Risk Spread</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)', maxWidth: '72ch' }}>
                Proportional capital contribution, asset allocation balance, and unrealized return for each family account.
              </p>
            </div>
            <div className="mono" style={{ fontSize: '12px', color: 'var(--color-accent, #9ba1ff)', fontWeight: 700 }}>
              {accounts.length} Active Portfolios
            </div>
          </div>

          <div className="fa-vaults-list">
            {accounts.map((acc: any) => {
              const accTotal = acc.total_account_value || 1;
              const sPct = Math.round(((acc.stock_value || 0) / accTotal) * 100);
              const mPct = Math.round(((acc.mf_value || 0) / accTotal) * 100);
              const cPct = Math.max(0, 100 - sPct - mPct);

              return (
                <div key={acc.account_id} className="fa-vault-card">
                  <div className="fa-vault-header-row">
                    <div className="fa-vault-info">
                      <BrokerLogo broker={acc.broker} size="sm" />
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
                      {((acc.monthly_sip_commitment || acc.sip_commitment || 0) > 0) && (
                        <span 
                          className="fa-vault-chip" 
                          style={{ color: 'var(--accent-amber)' }}
                          title={acc.has_weekly_sip ? `Includes weekly SIP normalized: ${formatCurrency(acc.periodic_sip_commitment || 0)}/installment (${formatCurrency(acc.monthly_sip_commitment || acc.sip_commitment)}/mo)` : 'Monthly SIP commitment'}
                        >
                          <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>● SIP:</span> {formatCurrency(acc.monthly_sip_commitment ?? acc.sip_commitment)}/mo
                          {acc.has_weekly_sip && (
                            <span style={{ fontSize: '10.5px', marginLeft: '4px', opacity: 0.9, fontWeight: 600 }}>
                              ({formatCurrency(acc.periodic_sip_commitment || 0)}/wk)
                            </span>
                          )}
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
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>#{idx + 1}</span>
                      <span className="mono fa-holding-sym">{h.symbol}</span>
                    </div>
                    <span className={`badge ${getPnlClass(h.return_pct)}`} style={{ fontSize: '11px' }}>
                      {formatPercent(h.return_pct)}
                    </span>
                  </div>
                  <div className="mono fa-holding-val">{formatCurrency(h.value)}</div>
                  <div className="fa-holding-bottom">
                    <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{weightPct}% of Family Net Worth</span>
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
              <h3 className="section-title">Sector Exposure &amp; Concentration Matrix</h3>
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
                    <div style={{ fontSize: '11px', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                      <AlertTriangle size={12} /> High Sector Concentration Alert
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Section 6: Kinetic Capital Sankey Flow ── */}
      {activeSection === 'sankey' && (
        <CapitalSankeyFlow analyzerData={analyzerData} totalWealth={totalValue} />
      )}
    </div>
  );
}
