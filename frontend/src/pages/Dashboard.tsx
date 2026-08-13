import { useEffect, useState } from 'react';
import { Wallet, Percent, ShieldCheck, Plus, ArrowUpRight, ArrowDownRight, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { MarketTicker } from '../components/MarketTicker';
import { PnLChart } from '../components/PnLChart';
import { RiskGauge } from '../components/RiskGauge';
import { AccountCard } from '../components/AccountCard';
import { ReturnBreakdownModal } from '../components/ReturnBreakdownModal';
import { DashboardDetailDrawer, DrawerType } from '../components/DashboardDetailDrawer';
import { MarketNewsFeed } from '../components/MarketNewsFeed';

import { useAccounts } from '../hooks/useAccounts';
import { useMarketData } from '../hooks/useMarketData';
import { fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchRiskTrajectory } from '../utils/api';
import { PortfolioSummary, Account } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
// Clickable card wrapper with hover glow effect
function ClickableCard({
  children, onClick, accentColor = 'var(--accent-amber)', className = '', hint = 'Click for details'
}: {
  children: React.ReactNode;
  onClick: () => void;
  accentColor?: string;
  className?: string;
  hint?: string;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className={`glass-card ${className}`}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        cursor: 'pointer',
        transition: 'all 0.22s cubic-bezier(0.16,1,0.3,1)',
        transform: hovered ? 'translateY(-2px) scale(1.012)' : 'translateY(0) scale(1)',
        boxShadow: hovered ? `0 12px 40px color-mix(in srgb, ${accentColor} 15%, transparent), 0 0 0 1px color-mix(in srgb, ${accentColor} 25%, transparent)` : undefined,
        position: 'relative',
      }}
      title={hint}
    >
      {children}
      {/* Hover caret badge */}
      <div style={{
        position: 'absolute', bottom: 14, right: 14,
        display: 'flex', alignItems: 'center', gap: 4,
        fontSize: 10, fontWeight: 700, color: accentColor,
        opacity: hovered ? 1 : 0,
        transform: hovered ? 'translateY(0)' : 'translateY(4px)',
        transition: 'all 0.18s ease',
        pointerEvents: 'none',
      }}>
        <ExternalLink size={11} /> Details
      </div>
    </div>
  );
}

export function Dashboard() {
  const { accounts, margins } = useAccounts();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any | null>(null);
  const [trajectoryData, setTrajectoryData] = useState<number[]>([]);
  const [trajectoryLabels, setTrajectoryLabels] = useState<string[]>([]);

  // Dynamic Ticker Symbols derived from real user holdings
  const dynamicSymbols = (summary as any)?.holdings?.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean) || [];
  const tickerSymbols = dynamicSymbols.length > 0 
    ? Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...dynamicSymbols.slice(0, 6)]))
    : ['NIFTY 50', 'BANKNIFTY'];

  const { quotes } = useMarketData(tickerSymbols);

  // Minimizable Section States
  const [section1Open, setSection1Open] = useState(true);
  const [section2Open, setSection2Open] = useState(true);
  const [section3Open, setSection3Open] = useState(true);

  // Return Breakdown Modal (legacy — kept for backward compatibility)
  const [showReturnModal, setShowReturnModal] = useState(false);

  // Detail Drawer State
  const [drawerType, setDrawerType] = useState<DrawerType | null>(null);
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);

  useEffect(() => {
    fetchPortfolioSummary().then(setSummary).catch(console.error);
    fetchPortfolioAnalyzer().then(setAnalyzerData).catch(console.error);
    fetchRiskTrajectory().then((trajRes: any) => {
      if (trajRes && trajRes.history && trajRes.history.length > 0) {
        const labels = trajRes.history.map((h: any) => {
          if (!h.date) return `M${h.month}`;
          try {
            return new Date(h.date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          } catch {
            return `M${h.month}`;
          }
        });
        const vals = trajRes.history.map((h: any) => h.total);
        setTrajectoryLabels(labels);
        setTrajectoryData(vals);
      }
    }).catch(console.error);
  }, []);

  const openDrawer = (type: DrawerType, account?: Account) => {
    setDrawerType(type);
    setDrawerAccount(account || null);
  };

  const chartData = trajectoryData.length > 0
    ? trajectoryData
    : (summary?.totalValue ? [summary.totalInvested || (summary.totalValue * 0.8), summary.totalValue] : []);
  const chartLabels = trajectoryLabels.length > 0
    ? trajectoryLabels
    : (summary?.totalValue ? ['Invested', 'Current Assets'] : []);
  const totalPnl = summary?.totalPnl || 0;
  const isPnlPositive = totalPnl >= 0;

  const totalInvested = summary?.totalInvested || (summary as any)?.total_invested || (summary?.totalValue ? summary.totalValue - totalPnl : 1);
  const aggregatedReturnPct = summary?.totalPnlPct || (summary as any)?.total_pnl_pct || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);

  // Build margins map keyed by account id
  const marginsMap = margins;

  return (
    <div className="page-container">
      {/* Page Title & Breadcrumb */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
        <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · IST
        </div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 800, margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.5px' }}>
          Command Center
        </h1>
      </div>

      <MarketTicker quotes={quotes} />

      {/* Section 1 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">Executive Portfolio Summary</span>

          <h2 className="section-title">Consolidated Capital Overview</h2>
        </div>
        <button
          className="btn-secondary"
          style={{ padding: '6px 12px', fontSize: '12px' }}
          onClick={() => setSection1Open(!section1Open)}
        >
          {section1Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          <span>{section1Open ? 'Minimize' : 'Expand'}</span>
        </button>
      </div>

      {/* Top 4 Stat Cards Grid — all clickable */}
      {section1Open && (
        <div className="grid grid-cols-4" style={{ transition: 'all 0.3s ease' }}>

          {/* Card 1: Total Portfolio Value */}
          <ClickableCard
            className="stat-card-amber"
            accentColor="var(--accent-amber)"
            onClick={() => openDrawer('asset_value')}
            hint="Click to see asset class breakdown and top holdings"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>TOTAL ASSET VALUE</span>
              <div style={{ background: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', padding: '8px', borderRadius: '8px', color: 'var(--accent-amber)' }}>
                <Wallet size={18} />
              </div>
            </div>
            <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)' }}>
              {!summary ? <span style={{ opacity: 0.3 }}>$---,---</span> : formatCurrency(summary.totalValue)}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', marginTop: '8px', fontWeight: 700 }}>
              CONSOLIDATED NET ASSETS →
            </div>
          </ClickableCard>

          {/* Card 2: P&L */}
          <ClickableCard
            className="stat-card-emerald"
            accentColor={isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)'}
            onClick={() => openDrawer('pnl')}
            hint="Click to see P&L breakdown by asset class"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>NET REALIZED & UNREALIZED P&L</span>
              <div style={{ background: isPnlPositive ? 'color-mix(in srgb, var(--profit-green) 15%, transparent)' : 'color-mix(in srgb, var(--loss-red) 15%, transparent)', padding: '8px', borderRadius: '8px', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                {isPnlPositive ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
              </div>
            </div>
            <div className={`mono ${getPnlClass(summary?.totalPnl)}`} style={{ fontSize: '24px', fontWeight: '800' }}>
              {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>$---</span> : `${totalPnl >= 0 ? '+' : ''}${formatCurrency(summary.totalPnl)}`}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)', marginTop: '8px', fontWeight: 700 }}>
              PROFIT / LOSS BREAKDOWN →
            </div>
          </ClickableCard>

          {/* Card 3: Aggregated Return % */}
          <ClickableCard
            className="stat-card-purple"
            accentColor="var(--accent-violet)"
            onClick={() => openDrawer('return_pct')}
            hint="Click to see return analysis by asset class"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>AGGREGATED RETURN %</span>
              <div style={{ background: 'color-mix(in srgb, var(--accent-violet) 15%, transparent)', padding: '8px', borderRadius: '8px', color: 'var(--accent-violet)' }}>
                <Percent size={18} />
              </div>
            </div>
            <div className={`mono ${getPnlClass(aggregatedReturnPct)}`} style={{ fontSize: '24px', fontWeight: '800' }}>
              {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>-.--%</span> : formatPercent(aggregatedReturnPct)}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-violet)', marginTop: '8px', fontWeight: 700 }}>
              CAPITAL BREAKDOWN →
            </div>
          </ClickableCard>

          {/* Card 4: Active Accounts */}
          <ClickableCard
            className="stat-card-cyan"
            accentColor="var(--accent-cyan)"
            onClick={() => openDrawer('active_vaults')}
            hint="Click to see all connected accounts and margin details"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>ACTIVE FAMILY VAULTS</span>
              <div style={{ background: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', padding: '8px', borderRadius: '8px', color: 'var(--accent-cyan)' }}>
                <ShieldCheck size={18} />
              </div>
            </div>
            <div className="mono" style={{ fontSize: '24px', fontWeight: '800', color: 'var(--accent-cyan)' }}>
              {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>- / -</span> : <>{accounts.filter(a => a.status === 'connected').length} <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>/ {accounts.length}</span></>}
            </div>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)', marginTop: '8px', fontWeight: 700 }}>
              ACCOUNT STATUS & MARGINS →
            </div>
          </ClickableCard>
        </div>
      )}

      {/* Section 2 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">Performance Analytics</span>
          <h2 className="section-title">Portfolio Trajectory & Risk Engine</h2>
        </div>
        <button
          className="btn-secondary"
          style={{ padding: '6px 12px', fontSize: '12px' }}
          onClick={() => setSection2Open(!section2Open)}
        >
          {section2Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          <span>{section2Open ? 'Minimize' : 'Expand'}</span>
        </button>
      </div>

      {/* Middle Row: PnL Chart & Risk Gauge — both clickable */}
      {section2Open && (
        <div className="grid grid-cols-3" style={{ gridTemplateColumns: '2.2fr 1fr', gap: 16 }}>
          {/* PnL Chart — clickable */}
          <div
            onClick={() => openDrawer('pnl_chart')}
            style={{
              cursor: 'pointer',
              borderRadius: 16,
              transition: 'all 0.22s ease',
              position: 'relative',
            }}
            className="pnl-chart-clickable"
            title="Click to see top gainers, losers, and open positions"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 12px 40px color-mix(in srgb, var(--profit-green) 12%, transparent), 0 0 0 1px color-mix(in srgb, var(--profit-green) 20%, transparent)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
          >
            <PnLChart data={chartData} labels={chartLabels} />
          </div>

          {/* Risk Gauge — clickable */}
          <div
            onClick={() => openDrawer('risk_gauge')}
            style={{
              cursor: 'pointer',
              borderRadius: 16,
              transition: 'all 0.22s ease',
              position: 'relative',
            }}
            title="Click to see risk factors, SIPs, and open orders"
            onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 12px 40px color-mix(in srgb, var(--loss-red) 12%, transparent), 0 0 0 1px color-mix(in srgb, var(--loss-red) 20%, transparent)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
          >
            <RiskGauge />
          </div>
        </div>
      )}

      {/* Section 3 Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">Account Monitoring</span>
          <h2 className="section-title">Connected Family Accounts</h2>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <a href="/accounts" className="btn-secondary" style={{ textDecoration: 'none', padding: '6px 12px', fontSize: '12px' }}>
            Open Vault →
          </a>
          <button
            className="btn-secondary"
            style={{ padding: '6px 12px', fontSize: '12px' }}
            onClick={() => setSection3Open(!section3Open)}
          >
            {section3Open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            <span>{section3Open ? 'Minimize' : 'Expand'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Section: Account Cards — each clickable */}
      {section3Open && (
        accounts.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-secondary)' }}>
            <p style={{ fontSize: '15px', fontWeight: '600', marginBottom: '8px', color: 'var(--text-primary)' }}>No family accounts linked yet.</p>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>Link Zerodha or Upstox account credentials to aggregate live holdings and margins.</p>
            <a href="/accounts" className="btn-primary" style={{ textDecoration: 'none' }}>
              <Plus size={16} /> Link First Family Account
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-3">
            {accounts.slice(0, 3).map(acc => (
              <div
                key={acc.id}
                onClick={() => openDrawer('account_detail', acc)}
                style={{ cursor: 'pointer', borderRadius: 16, transition: 'all 0.22s ease' }}
                onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 12px 40px color-mix(in srgb, var(--accent-cyan) 12%, transparent), 0 0 0 1px color-mix(in srgb, var(--accent-cyan) 20%, transparent)')}
                onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
                title={`Click to see ${acc.label}'s holdings, SIPs, and orders`}
              >
                <AccountCard key={acc.id} account={acc} margin={margins[acc.id]} />
              </div>
            ))}
          </div>
        )
      )}

      {/* Return Breakdown Modal (legacy) */}

      {showReturnModal && (
        <ReturnBreakdownModal
          summary={summary}
          analyzerData={analyzerData}
          onClose={() => setShowReturnModal(false)}
        />
      )}

      {/* Verified Financial Market News & AI Rebalance Section */}
      <MarketNewsFeed />



      {/* Detail Drawer */}
      <DashboardDetailDrawer
        type={drawerType}
        onClose={() => { setDrawerType(null); setDrawerAccount(null); }}
        summary={summary}
        analyzerData={analyzerData}
        accounts={accounts}
        margins={marginsMap}
        selectedAccount={drawerAccount}
      />
    </div>
  );
}
