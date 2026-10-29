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
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchRiskTrajectory } from '../utils/api';
import { PortfolioSummary, Account } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';

interface ClickableCardProps {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  accentColor?: string;
  hint?: string;
}

function ClickableCard({ children, onClick, className = '', accentColor = 'var(--accent-amber)', hint }: ClickableCardProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`glass-card ${className}`}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        cursor: 'pointer',
        position: 'relative',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
        transform: hovered ? 'translateY(-2px)' : 'none',
        boxShadow: hovered ? `0 8px 24px color-mix(in srgb, ${accentColor} 18%, transparent)` : undefined,
        borderColor: hovered ? accentColor : undefined,
      }}
      title={hint || 'Click to view details'}
    >
      {children}
      <div style={{
        position: 'absolute',
        top: '8px',
        right: '8px',
        fontSize: '10px',
        fontWeight: 700,
        color: hovered ? accentColor : 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        gap: '3px',
        opacity: hovered ? 1 : 0,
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
  const { selectedAccountId } = usePortfolioScope();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any | null>(null);
  const [trajectoryData, setTrajectoryData] = useState<number[]>([]);
  const [trajectoryLabels, setTrajectoryLabels] = useState<string[]>([]);

  const dynamicSymbols = (summary as any)?.holdings?.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean) || [];
  const tickerSymbols = dynamicSymbols.length > 0 
    ? Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...dynamicSymbols.slice(0, 6)]))
    : ['NIFTY 50', 'BANKNIFTY'];

  const { quotes } = useMarketData(tickerSymbols);

  const [section3Open, setSection3Open] = useState(true);
  const [showReturnModal, setShowReturnModal] = useState(false);

  const [drawerType, setDrawerType] = useState<DrawerType | null>(null);
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);

  useEffect(() => {
    Promise.all([
      fetchPortfolioSummary(selectedAccountId).then(setSummary),
      fetchPortfolioAnalyzer().then(setAnalyzerData),
      fetchRiskTrajectory(selectedAccountId).then((trajRes: any) => {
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
      })
    ]).catch(err => console.warn('[Dashboard] Data load notice:', err?.message || err));
  }, [selectedAccountId]);

  const openDrawer = (type: DrawerType, account?: Account) => {
    setDrawerType(type);
    setDrawerAccount(account || null);
  };

  const chartData = trajectoryData.length > 0
    ? trajectoryData
    : (() => {
        if (!summary?.totalValue) return [];
        const base = summary.totalInvested || (summary.totalValue * 0.82);
        const target = summary.totalValue;
        const pts: number[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const trend = base * Math.exp(t * Math.log(Math.max(target / Math.max(base, 1), 0.01)));
          const pin = Math.sin(Math.PI * t);
          const wave = (0.055 * Math.sin(2 * Math.PI * t * 2.5 + 0.4) + 0.025 * Math.sin(2 * Math.PI * t * 5.2 - 0.7)) * pin;
          let val = trend * (1 + wave);
          if (i === 0) val = base;
          if (i === 24) val = target;
          pts.push(Math.round(val));
        }
        return pts;
      })();

  const chartLabels = trajectoryLabels.length > 0
    ? trajectoryLabels
    : (() => {
        if (!summary?.totalValue) return [];
        const labels: string[] = [];
        const today = new Date();
        for (let i = 0; i <= 24; i++) {
          const d = new Date(today);
          d.setMonth(today.getMonth() - (24 - i));
          labels.push(d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }));
        }
        return labels;
      })();
  const totalPnl = summary?.totalPnl || 0;
  const isPnlPositive = totalPnl >= 0;

  const totalInvested = summary?.totalInvested || (summary as any)?.total_invested || (summary?.totalValue ? summary.totalValue - totalPnl : 1);
  const aggregatedReturnPct = summary?.totalPnlPct || (summary as any)?.total_pnl_pct || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);

  // Build margins map keyed by account id
  const marginsMap = margins;

  return (
    <div className="page-container">
      {/* Live Market Marquee Ticker */}
      <MarketTicker quotes={quotes} />

      {/* Top 4 Key Metric Cards — compact & clickable */}
      <div className="grid grid-cols-4" style={{ transition: 'all 0.3s ease' }}>
        {/* Card 1: Total Portfolio Value */}
        <ClickableCard
          className="stat-card-amber stat-card-compact"
          accentColor="var(--accent-amber)"
          onClick={() => openDrawer('asset_value')}
          hint="Click to see asset class breakdown and top holdings"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>TOTAL ASSET VALUE</span>
            <div style={{ background: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', padding: '5px', borderRadius: '6px', color: 'var(--accent-amber)', display: 'flex' }}>
              <Wallet size={15} />
            </div>
          </div>
          <div className="mono" style={{ fontSize: '21px', fontWeight: '800', color: 'var(--text-primary)', lineHeight: 1.15 }}>
            {!summary ? <span style={{ opacity: 0.3 }}>$---,---</span> : formatCurrency(summary.totalValue)}
          </div>
          <div className="mono" style={{ fontSize: '10px', color: 'var(--accent-amber)', marginTop: '6px', fontWeight: 700 }}>
            CONSOLIDATED NET ASSETS →
          </div>
        </ClickableCard>

        {/* Card 2: P&L */}
        <ClickableCard
          className="stat-card-emerald stat-card-compact"
          accentColor={isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)'}
          onClick={() => openDrawer('pnl')}
          hint="Click to see P&L breakdown by asset class"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>NET REALIZED & UNREALIZED P&L</span>
            <div style={{ background: isPnlPositive ? 'color-mix(in srgb, var(--profit-green) 15%, transparent)' : 'color-mix(in srgb, var(--loss-red) 15%, transparent)', padding: '5px', borderRadius: '6px', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)', display: 'flex' }}>
              {isPnlPositive ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
            </div>
          </div>
          <div className={`mono ${getPnlClass(summary?.totalPnl)}`} style={{ fontSize: '21px', fontWeight: '800', lineHeight: 1.15 }}>
            {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>$---</span> : `${totalPnl >= 0 ? '+' : ''}${formatCurrency(summary.totalPnl)}`}
          </div>
          <div className="mono" style={{ fontSize: '10px', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)', marginTop: '6px', fontWeight: 700 }}>
            PROFIT / LOSS BREAKDOWN →
          </div>
        </ClickableCard>

        {/* Card 3: Aggregated Return % */}
        <ClickableCard
          className="stat-card-purple stat-card-compact"
          accentColor="var(--accent-violet)"
          onClick={() => openDrawer('return_pct')}
          hint="Click to see return analysis by asset class"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>AGGREGATED RETURN %</span>
            <div style={{ background: 'color-mix(in srgb, var(--accent-violet) 15%, transparent)', padding: '5px', borderRadius: '6px', color: 'var(--accent-violet)', display: 'flex' }}>
              <Percent size={15} />
            </div>
          </div>
          <div className={`mono ${getPnlClass(aggregatedReturnPct)}`} style={{ fontSize: '21px', fontWeight: '800', lineHeight: 1.15 }}>
            {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>-.--%</span> : formatPercent(aggregatedReturnPct)}
          </div>
          <div className="mono" style={{ fontSize: '10px', color: 'var(--accent-violet)', marginTop: '6px', fontWeight: 700 }}>
            CAPITAL BREAKDOWN →
          </div>
        </ClickableCard>

        {/* Card 4: Active Accounts */}
        <ClickableCard
          className="stat-card-cyan stat-card-compact"
          accentColor="var(--accent-cyan)"
          onClick={() => openDrawer('active_vaults')}
          hint="Click to see all connected accounts and margin details"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>ACTIVE FAMILY VAULTS</span>
            <div style={{ background: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', padding: '5px', borderRadius: '6px', color: 'var(--accent-cyan)', display: 'flex' }}>
              <ShieldCheck size={15} />
            </div>
          </div>
          <div className="mono" style={{ fontSize: '21px', fontWeight: '800', color: 'var(--accent-cyan)', lineHeight: 1.15 }}>
            {!summary ? <span style={{ opacity: 0.3, color: 'var(--text-muted)' }}>- / -</span> : <>{accounts.filter(a => a.status === 'connected').length} <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>/ {accounts.length}</span></>}
          </div>
          <div className="mono" style={{ fontSize: '10px', color: 'var(--accent-cyan)', marginTop: '6px', fontWeight: 700 }}>
            ACCOUNT STATUS & MARGINS →
          </div>
        </ClickableCard>
      </div>

      {/* Middle Row: PnL Chart & Risk Gauge — both clickable */}
      <div className="dashboard-analytics-grid">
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
          onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 12px 40px color-mix(in srgb, var(--loss-red) 12%, transparent), 0 0 0 1px color-mix(in srgb, var(--loss-red) 20%, transparent)')}
          onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
        >
          <RiskGauge onOpenDetails={() => openDrawer('risk_gauge')} />
        </div>
      </div>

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
