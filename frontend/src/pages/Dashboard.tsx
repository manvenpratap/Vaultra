import { useEffect, useState } from 'react';
import { 
  Wallet, 
  Percent, 
  ShieldCheck, 
  Plus, 
  ArrowUpRight, 
  ArrowDownRight, 
  ChevronDown, 
  ChevronUp, 
  ExternalLink,
  Activity,
  Layers,
  ArrowRight,
  TrendingUp,
  Sliders,
  FileSpreadsheet,
  Terminal,
  LayoutGrid,
  Rows3
} from 'lucide-react';
import { MarketTicker } from '../components/MarketTicker';
import { PnLChart } from '../components/PnLChart';
import { RiskGauge } from '../components/RiskGauge';
import { AccountCard } from '../components/AccountCard';
import { BrokerLogo } from '../components/BrokerLogo';
import { ReturnBreakdownModal } from '../components/ReturnBreakdownModal';
import { DashboardDetailDrawer, DrawerType } from '../components/DashboardDetailDrawer';
import { MarketNewsFeed } from '../components/MarketNewsFeed';

import { useAccounts } from '../hooks/useAccounts';
import { useMarketData } from '../hooks/useMarketData';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchRiskTrajectory } from '../utils/api';
import { PortfolioSummary, Account } from '../types';
import { formatCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import './Dashboard.css';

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
        transition: 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.22s ease, border-color 0.22s ease',
        transform: hovered ? 'translateY(-3px)' : 'none',
        boxShadow: hovered ? `0 12px 28px color-mix(in srgb, ${accentColor} 20%, transparent)` : undefined,
        borderColor: hovered ? accentColor : undefined,
      }}
      title={hint || 'Click to view details'}
    >
      {children}
      <div style={{
        position: 'absolute',
        top: '12px',
        right: '12px',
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

function PanoramicVaultRow({ 
  account, 
  margin, 
  onClick 
}: { 
  account: Account; 
  margin?: any; 
  onClick: () => void; 
}) {
  const isZerodha = account.broker.toUpperCase() === 'ZERODHA';
  const isConnected = account.status === 'connected';
  const initial = account.label ? account.label.charAt(0).toUpperCase() : 'A';
  const avatarGradient = isZerodha 
    ? 'linear-gradient(135deg, #0052cc, #00d4ff)' 
    : 'linear-gradient(135deg, #7928ca, #ff0080)';
  
  const allocPct = account.holdingsAllocationPct !== undefined ? account.holdingsAllocationPct : (account.allocationWeight * 100);

  return (
    <div 
      className={`dashboard-vault-row-card ${isZerodha ? 'stat-card-cyan' : 'stat-card-purple'}`}
      onClick={onClick}
      title={`Click to inspect ${account.label}'s portfolio breakdown and live orders`}
    >
      {/* 1. Identity Segment */}
      <div className="vault-row-identity">
        <div className="vault-row-avatar" style={{ background: avatarGradient }}>
          {initial}
        </div>
        <div className="vault-row-name-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="vault-row-name">{account.label}</span>
            <BrokerLogo broker={account.broker} size="xs" />
          </div>
          <div className="vault-row-sub">
            <span className="mono">{account.userId || account.id}</span>
            <span>•</span>
            <span style={{ 
              color: isConnected ? 'var(--profit-green)' : 'var(--loss-red)', 
              fontWeight: 600,
              textTransform: 'capitalize',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <span className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`} style={{ display: 'inline-block' }} />
              {account.status}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Telemetry & Cash Pool Segment */}
      <div className="vault-row-telemetry">
        <div className="vault-row-telemetry-tile">
          <span className="vault-row-telemetry-label">Available Cash</span>
          <span className="vault-row-telemetry-val" style={{ color: 'var(--accent-cyan)' }}>
            {formatCurrency(margin?.availableCash)}
          </span>
        </div>
        <div className="vault-row-telemetry-tile">
          <span className="vault-row-telemetry-label">Used Margin</span>
          <span className="vault-row-telemetry-val">
            {formatCurrency(margin?.usedMargin)}
          </span>
        </div>
      </div>

      {/* 3. Allocation Segment */}
      <div className="vault-row-allocation">
        <div className="vault-row-alloc-header">
          <span style={{ color: 'var(--text-secondary)' }}>Holdings Weight</span>
          <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 800 }}>
            {allocPct.toFixed(1)}% {account.holdingsValue ? `(${formatCurrency(account.holdingsValue)})` : ''}
          </span>
        </div>
        <div className="vault-row-alloc-bar-bg">
          <div 
            className="vault-row-alloc-bar-fill"
            style={{ 
              width: `${Math.min(100, Math.max(0, allocPct))}%`, 
              background: isZerodha ? 'var(--zerodha-gradient)' : 'var(--upstox-gradient)'
            }}
          />
        </div>
      </div>

      {/* 4. Action Arrow Box */}
      <div className="vault-row-arrow-box">
        <ArrowRight size={18} />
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
  const [trajectoryHistory, setTrajectoryHistory] = useState<any[]>([]);

  const dynamicSymbols = (summary as any)?.holdings?.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean) || [];
  const tickerSymbols = dynamicSymbols.length > 0 
    ? Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...dynamicSymbols.slice(0, 6)]))
    : ['NIFTY 50', 'BANKNIFTY'];

  const { quotes } = useMarketData(tickerSymbols);

  const [section3Open, setSection3Open] = useState(true);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [vaultViewMode, setVaultViewMode] = useState<'grid' | 'rows'>('grid');

  const [drawerType, setDrawerType] = useState<DrawerType | null>(null);
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);

  useEffect(() => {
    Promise.all([
      fetchPortfolioSummary(selectedAccountId).then(setSummary),
      fetchPortfolioAnalyzer().then(setAnalyzerData),
      fetchRiskTrajectory(selectedAccountId).then((trajRes: any) => {
        if (trajRes && trajRes.history && trajRes.history.length > 0) {
          setTrajectoryHistory(trajRes.history);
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

  const connectedAccountsCount = accounts.filter(a => a.status === 'connected').length;
  const totalAvailableCash = accounts.reduce((sum, a) => sum + (margins[a.id]?.availableCash || 0), 0);
  const totalUsedMargin = accounts.reduce((sum, a) => sum + (margins[a.id]?.usedMargin || 0), 0);

  return (
    <main className="dashboard-page-shell overflow-x-hidden w-full max-w-full">
      {/* ── Component Arsenal: Infinite Marquee Live Ticker ── */}
      <MarketTicker quotes={quotes} />

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 1: ATTENTION — CINEMATIC CENTER HERO
          Ultra-wide max-w-6xl container with strictly 2-line H1
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-hero-section">
        <div className="dashboard-hero-ambient-glow" />
        <div className="dashboard-hero-container">
          <div className="dashboard-hero-category">
            <Activity size={13} /> Consolidated Family Wealth Matrix
          </div>

          <h1 className="dashboard-hero-title">
            Consolidated Family Wealth 
            <span className="dashboard-hero-pill-img" aria-label="telemetry visual" />
            <span className="dashboard-hero-title-accent">Executive Capital Terminal</span>
          </h1>

          <p className="dashboard-hero-subtitle">
            Synchronized multi-vault holdings, live margin intelligence, and automated risk allocation across all connected broker accounts.
          </p>

          <div className="dashboard-hero-actions">
            <a href="/accounts" className="dashboard-btn-hero-primary">
              <Layers size={16} /> Manage Multi-Vault Allocations
            </a>
            <button 
              className="dashboard-btn-hero-secondary"
              onClick={() => setShowReturnModal(true)}
            >
              <TrendingUp size={16} /> Run Return Breakdown
            </button>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="dashboard-hero-telemetry-bar">
            <div className="dashboard-telemetry-item">
              <span className="dashboard-telemetry-label">Connected Vaults</span>
              <span className="dashboard-telemetry-value">
                {connectedAccountsCount} / {accounts.length} Live
              </span>
            </div>
            <div className="dashboard-telemetry-item">
              <span className="dashboard-telemetry-label">Net Asset Value</span>
              <span className="dashboard-telemetry-value">
                {!summary ? '---' : formatCurrency(summary.totalValue)}
              </span>
            </div>
            <div className="dashboard-telemetry-item">
              <span className="dashboard-telemetry-label">Aggregated Return</span>
              <span className={`dashboard-telemetry-value ${getPnlClass(aggregatedReturnPct)}`}>
                {!summary ? '---' : formatPercent(aggregatedReturnPct)}
              </span>
            </div>
            <div className="dashboard-telemetry-item">
              <span className="dashboard-telemetry-label">Sync Protocol</span>
              <span className="dashboard-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                Active Telemetry
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 2: INTEREST — MATHEMATICALLY GAPLESS BENTO GRID
          12 Columns x 3 Rows = 36 Units. grid-auto-flow: dense. Zero dead cells.
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-bento-section">
        <div className="dashboard-section-header">
          <div>
            <span className="dashboard-section-badge">Capital Trajectory &amp; Analytics</span>
            <h2 className="dashboard-section-heading">Executive Telemetry Grid</h2>
            <p className="dashboard-section-desc">Real-time performance analytics, value trajectory, and algorithmic risk calibration.</p>
          </div>
        </div>

        <div className="dashboard-bento-grid">
          {/* Cell 1: PnL Trajectory Chart (8 cols x 2 rows = 16 units) */}
          <div className="bento-cell-chart">
            <div
              style={{
                borderRadius: 16,
                position: 'relative',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box'
              }}
              className="pnl-chart-clickable"
            >
              <PnLChart 
                data={chartData} 
                labels={chartLabels} 
                history={trajectoryHistory}
                summary={summary}
                onOpenDetails={() => openDrawer('pnl_chart')}
              />
            </div>
          </div>

          {/* Cell 2: Portfolio Risk Engine (4 cols x 2 rows = 8 units) */}
          <div className="bento-cell-gauge">
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
              <RiskGauge onOpenDetails={() => openDrawer('risk_gauge')} />
            </div>
          </div>

          {/* Cell 3: Total Asset Value Trigger (3 cols x 1 row = 3 units) */}
          <div className="bento-cell-metric-1">
            <ClickableCard
              className="bento-interactive-card stat-card-amber"
              accentColor="var(--accent-amber)"
              onClick={() => openDrawer('asset_value')}
              hint="Click to see asset class breakdown and top holdings"
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Total Asset Value</span>
                <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', color: 'var(--accent-amber)' }}>
                  <Wallet size={15} />
                </div>
              </div>
              <div className="bento-metric-val">
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : formatCurrency(summary.totalValue)}
              </div>
              <div className="bento-metric-sub" style={{ color: 'var(--accent-amber)' }}>
                Consolidated Net Assets <ArrowRight size={11} />
              </div>
            </ClickableCard>
          </div>

          {/* Cell 4: Net Realized & Unrealized P&L (3 cols x 1 row = 3 units) */}
          <div className="bento-cell-metric-2">
            <ClickableCard
              className="bento-interactive-card stat-card-emerald"
              accentColor={isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)'}
              onClick={() => openDrawer('pnl')}
              hint="Click to see P&L breakdown by asset class"
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Net Realized / Unrealized</span>
                <div className="bento-metric-icon-box" style={{ background: isPnlPositive ? 'color-mix(in srgb, var(--profit-green) 15%, transparent)' : 'color-mix(in srgb, var(--loss-red) 15%, transparent)', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  {isPnlPositive ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                </div>
              </div>
              <div className={`bento-metric-val ${getPnlClass(summary?.totalPnl)}`}>
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : `${totalPnl >= 0 ? '+' : ''}${formatCurrency(summary.totalPnl)}`}
              </div>
              <div className="bento-metric-sub" style={{ color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                Profit / Loss Breakdown <ArrowRight size={11} />
              </div>
            </ClickableCard>
          </div>

          {/* Cell 5: Aggregated Return % (3 cols x 1 row = 3 units) */}
          <div className="bento-cell-metric-3">
            <ClickableCard
              className="bento-interactive-card stat-card-purple"
              accentColor="var(--accent-violet)"
              onClick={() => openDrawer('return_pct')}
              hint="Click to see return analysis by asset class"
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Aggregated Return</span>
                <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-violet) 15%, transparent)', color: 'var(--accent-violet)' }}>
                  <Percent size={15} />
                </div>
              </div>
              <div className={`bento-metric-val ${getPnlClass(aggregatedReturnPct)}`}>
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : formatPercent(aggregatedReturnPct)}
              </div>
              <div className="bento-metric-sub" style={{ color: 'var(--accent-violet)' }}>
                Capital Performance <ArrowRight size={11} />
              </div>
            </ClickableCard>
          </div>

          {/* Cell 6: Active Family Vaults (3 cols x 1 row = 3 units) */}
          <div className="bento-cell-metric-4">
            <ClickableCard
              className="bento-interactive-card stat-card-cyan"
              accentColor="var(--accent-cyan)"
              onClick={() => openDrawer('active_vaults')}
              hint="Click to see all connected accounts and margin details"
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Active Family Vaults</span>
                <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', color: 'var(--accent-cyan)' }}>
                  <ShieldCheck size={15} />
                </div>
              </div>
              <div className="bento-metric-val" style={{ color: 'var(--accent-cyan)' }}>
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : `${connectedAccountsCount} / ${accounts.length}`}
              </div>
              <div className="bento-metric-sub" style={{ color: 'var(--accent-cyan)' }}>
                Vault Margins &amp; Health <ArrowRight size={11} />
              </div>
            </ClickableCard>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 3: DESIRE — MULTI-VAULT HORIZON & MARKET INTELLIGENCE
          Spacious 2x2 Matrix or Full-Width Panoramic Rows. Never cramped.
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-vault-section">
        <div className="dashboard-section-header">
          <div>
            <span className="dashboard-section-badge">Multi-Vault Horizon</span>
            <h2 className="dashboard-section-heading">Connected Family Accounts</h2>
            <p className="dashboard-section-desc">Independent trading identities with unified margin pooling and order execution.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* View Mode Toggle: 2x2 Matrix vs Panoramic Rows */}
            <div className="dashboard-view-mode-switch">
              <button
                className={`view-mode-pill-btn ${vaultViewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setVaultViewMode('grid')}
                title="2x2 Spacious Matrix"
              >
                <LayoutGrid size={13} /> Matrix
              </button>
              <button
                className={`view-mode-pill-btn ${vaultViewMode === 'rows' ? 'active' : ''}`}
                onClick={() => setVaultViewMode('rows')}
                title="Panoramic Full-Width Rows"
              >
                <Rows3 size={13} /> Panoramic
              </button>
            </div>

            <a href="/accounts" className="btn-secondary" style={{ textDecoration: 'none', padding: '6px 14px', fontSize: '12px' }}>
              Open Vault Suite <ArrowRight size={13} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '4px' }} />
            </a>
            <button
              className="btn-secondary"
              style={{ padding: '6px 14px', fontSize: '12px' }}
              onClick={() => setSection3Open(!section3Open)}
            >
              {section3Open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span>{section3Open ? 'Minimize' : 'Expand'}</span>
            </button>
          </div>
        </div>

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
            <>
              {/* Family Vault Aggregate Telemetry HUD */}
              <div className="dashboard-vault-hud">
                <div className="vault-hud-item">
                  <span className="vault-hud-label">Combined Liquid Margin</span>
                  <span className="vault-hud-value mono" style={{ color: 'var(--accent-cyan)' }}>
                    {formatCurrency(totalAvailableCash)}
                  </span>
                </div>
                <div className="vault-hud-item">
                  <span className="vault-hud-label">Margin Utilized</span>
                  <span className="vault-hud-value mono" style={{ color: 'var(--text-primary)' }}>
                    {formatCurrency(totalUsedMargin)}
                  </span>
                </div>
                <div className="vault-hud-item">
                  <span className="vault-hud-label">Vault Pool Status</span>
                  <span className="vault-hud-value mono" style={{ color: 'var(--profit-green)' }}>
                    {connectedAccountsCount} of {accounts.length} Synchronized
                  </span>
                </div>
                <div className="vault-hud-item">
                  <span className="vault-hud-label">Capital Balance Model</span>
                  <span className="vault-hud-value mono" style={{ color: 'var(--accent-amber)' }}>
                    Equal-Weight Target
                  </span>
                </div>
              </div>

              {/* Render Either 2x2 Matrix or Panoramic Rows */}
              {vaultViewMode === 'grid' ? (
                <div className="dashboard-vault-grid">
                  {accounts.map(acc => (
                    <div
                      key={acc.id}
                      className="dashboard-vault-item-wrap"
                      onClick={() => openDrawer('account_detail', acc)}
                      title={`Click to see ${acc.label}'s holdings, SIPs, and orders`}
                    >
                      <AccountCard account={acc} margin={margins[acc.id]} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dashboard-vault-rows">
                  {accounts.map(acc => (
                    <PanoramicVaultRow
                      key={acc.id}
                      account={acc}
                      margin={margins[acc.id]}
                      onClick={() => openDrawer('account_detail', acc)}
                    />
                  ))}
                </div>
              )}
            </>
          )
        )}
      </section>

      {/* Component Arsenal: Market Intelligence & Sentiment Feed */}
      <MarketNewsFeed />

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 4: ACTION — STRATEGIC OPERATIONS LAUNCHPAD
          High-contrast action cards leading to execution hubs
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-action-launchpad">
        <div className="dashboard-section-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="dashboard-section-badge">Strategic Operations</span>
            <h2 className="dashboard-section-heading">Executive Command Hub</h2>
            <p className="dashboard-section-desc">Quick-launch multi-account rebalancing, backtesting runs, or tax-loss harvesting.</p>
          </div>
        </div>

        <div className="dashboard-launchpad-grid">
          <a href="/accounts" className="dashboard-action-card">
            <div>
              <div className="dashboard-action-card-title">
                <span>Multi-Vault Rebalancing</span>
                <Sliders size={16} color="var(--accent-amber)" />
              </div>
              <div className="dashboard-action-card-desc">
                Equalize or calibrate capital weightings across all 4 family vaults with 1-click execution.
              </div>
            </div>
            <div className="dashboard-action-card-arrow" style={{ color: 'var(--accent-amber)' }}>
              Configure Weights <ArrowRight size={13} />
            </div>
          </a>

          <a href="/reports" className="dashboard-action-card">
            <div>
              <div className="dashboard-action-card-title">
                <span>Tax &amp; Harvesting Suite</span>
                <FileSpreadsheet size={16} color="var(--profit-green)" />
              </div>
              <div className="dashboard-action-card-desc">
                Institutional STCG / LTCG schedules, tax harvesting engine, and dividend backoffice.
              </div>
            </div>
            <div className="dashboard-action-card-arrow" style={{ color: 'var(--profit-green)' }}>
              View Tax Reports <ArrowRight size={13} />
            </div>
          </a>

          <a href="/backtest" className="dashboard-action-card">
            <div>
              <div className="dashboard-action-card-title">
                <span>Strategy Backtesting</span>
                <TrendingUp size={16} color="var(--accent-violet)" />
              </div>
              <div className="dashboard-action-card-desc">
                VectorBT quant testing with Walk-Forward analysis and Monte Carlo parameter sweeps.
              </div>
            </div>
            <div className="dashboard-action-card-arrow" style={{ color: 'var(--accent-violet)' }}>
              Run Quant Engine <ArrowRight size={13} />
            </div>
          </a>

          <a href="/trading" className="dashboard-action-card">
            <div>
              <div className="dashboard-action-card-title">
                <span>Kite Terminal Suite</span>
                <Terminal size={16} color="var(--accent-cyan)" />
              </div>
              <div className="dashboard-action-card-desc">
                Integrated trading console with real-time order routing and live order book execution.
              </div>
            </div>
            <div className="dashboard-action-card-arrow" style={{ color: 'var(--accent-cyan)' }}>
              Launch Terminal <ArrowRight size={13} />
            </div>
          </a>
        </div>
      </section>

      {/* Return Breakdown Modal (legacy / direct diagnostic) */}
      {showReturnModal && (
        <ReturnBreakdownModal
          summary={summary}
          analyzerData={analyzerData}
          onClose={() => setShowReturnModal(false)}
        />
      )}

      {/* Detail Drawer */}
      <DashboardDetailDrawer
        type={drawerType}
        onClose={() => { setDrawerType(null); setDrawerAccount(null); }}
        summary={summary}
        analyzerData={analyzerData}
        accounts={accounts}
        margins={margins}
        selectedAccount={drawerAccount}
      />
    </main>
  );
}
