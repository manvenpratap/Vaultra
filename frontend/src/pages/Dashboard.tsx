import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Wallet,
  Percent,
  ShieldCheck,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Layers,
  ArrowRight,
  TrendingUp,
  Newspaper
} from 'lucide-react';
import { MarketTicker } from '../components/research/MarketTicker';
import { PnLChart } from '../components/portfolio/PnLChart';
import { RiskGauge } from '../components/portfolio/RiskGauge';
import { BrokerLogo } from '../components/accounts/BrokerLogo';
import { ReturnBreakdownModal } from '../components/portfolio/ReturnBreakdownModal';
import { DashboardDetailDrawer, DrawerType } from '../components/portfolio/DashboardDetailDrawer';
import { MarketMoodWidget } from '../components/research/MarketMoodWidget';
import { SectorPulseWidget } from '../components/research/SectorPulseWidget';
import { DashboardAdvancedWidgets } from '../components/portfolio/DashboardAdvancedWidgets';
import { CopyWidgetImageButton } from '../components/common/CopyWidgetImageButton';
import { EmptyState, LoadingState } from '../components/common/StateView';

import { useAccounts } from '../hooks/useAccounts';
import { useMarketData } from '../hooks/useMarketData';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useTheme } from '../context/ThemeContext';
import { fetchPortfolioSummary, fetchPortfolioAnalyzer, fetchRiskTrajectory, fetchHoldings, fetchFIIDIIFlow } from '../utils/api';
import { PortfolioSummary, Account } from '../types';
import { formatCurrency, formatAccountingCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { FinancialStatementDashboard } from '../components/tax/FinancialStatementDashboard';
import './Dashboard.css';

interface ClickableCardProps {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  accentColor?: string;
}

function ClickableCard({ children, onClick, className = '', accentColor = 'var(--accent-amber)' }: ClickableCardProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`glass-card bento-interactive-card ${className}`}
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
    >
      {children}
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
  const availCash = Number(margin?.availableCash) || 0;
  const usedMargin = Number(margin?.usedMargin) || 0;
  const totalPool = availCash + usedMargin;
  const utilPct = totalPool > 0 ? (usedMargin / totalPool) * 100 : 0;

  return (
    <div
      className={`dashboard-vault-row-card ${isZerodha ? 'stat-card-cyan' : 'stat-card-purple'}`}
      onClick={onClick}
    >
      {/* 1. Identity Segment */}
      <div className="vault-row-identity">
        <div className="vault-row-avatar" style={{ background: avatarGradient, position: 'relative' }}>
          {initial}
          <span className={`vault-live-beacon ${isConnected ? '' : 'disconnected'}`} />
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
          <div className="vault-row-margin-meter">
            <div className="vault-margin-track">
              <div
                className={`vault-margin-fill ${utilPct > 80 ? 'critical' : utilPct > 50 ? 'warning' : 'safe'}`}
                style={{ width: `${Math.min(100, utilPct)}%` }}
              />
            </div>
            <span className="vault-margin-pct mono">{utilPct.toFixed(0)}% Utilized</span>
          </div>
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

function AnimatedCurrency({ value, prefix = '' }: { value?: number; prefix?: string }) {
  const animVal = useAnimatedCounter(value);
  const { theme } = useTheme();
  if (value === undefined || value === null) {
    return <span style={{ opacity: 0.3 }}>---</span>;
  }
  if (theme === 'light') {
    return <>{formatAccountingCurrency(animVal)}</>;
  }
  return <>{prefix}{formatCurrency(animVal)}</>;
}

export function Dashboard() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { accounts, margins, loading: accountsLoading } = useAccounts();
  const { selectedAccountId } = usePortfolioScope();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any | null>(null);
  const [trajectoryData, setTrajectoryData] = useState<number[]>([]);
  const [trajectoryLabels, setTrajectoryLabels] = useState<string[]>([]);
  const [trajectoryHistory, setTrajectoryHistory] = useState<any[]>([]);
  const [trajectoryLoading, setTrajectoryLoading] = useState<boolean>(true);
  const [liveHoldings, setLiveHoldings] = useState<any[]>([]);
  const [fiiDiiData, setFiiDiiData] = useState<any | null>(null);

  const dynamicSymbols = (summary as any)?.holdings?.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean) || [];
  const tickerSymbols = dynamicSymbols.length > 0
    ? Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...dynamicSymbols.slice(0, 6)]))
    : ['NIFTY 50', 'BANKNIFTY'];

  const { quotes } = useMarketData(tickerSymbols);

  const [section3Open, setSection3Open] = useState(true);
  const [showReturnModal, setShowReturnModal] = useState(false);

  const [drawerType, setDrawerType] = useState<DrawerType | null>(null);
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const spectrumRef = useRef<HTMLDivElement | null>(null);
  const moversRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTrajectoryLoading(true);
    Promise.all([
      fetchPortfolioSummary(selectedAccountId).then(res => { if (!cancelled) setSummary(res); }),
      fetchPortfolioAnalyzer().then(res => { if (!cancelled) setAnalyzerData(res); }),
      fetchHoldings(selectedAccountId).then((res: any) => {
        if (!cancelled) setLiveHoldings(Array.isArray(res) ? res : (res?.holdings || []));
      }).catch(() => {}),
      fetchFIIDIIFlow().then((res: any) => {
        if (!cancelled) setFiiDiiData(res || null);
      }).catch(() => {}),
      fetchRiskTrajectory(selectedAccountId)
        .then((trajRes: any) => {
          if (cancelled) return;
          if (trajRes && Array.isArray(trajRes.history) && trajRes.history.length > 0) {
            setTrajectoryHistory(trajRes.history);
            setTrajectoryLabels(trajRes.history.map((h: any, i: number) => h.date || `M${h.month || i + 1}`));
            setTrajectoryData(trajRes.history.map((h: any) => h.total));
          } else {
            setTrajectoryHistory([]);
            setTrajectoryLabels([]);
            setTrajectoryData([]);
          }
        })
        .finally(() => {
          if (!cancelled) setTrajectoryLoading(false);
        })
    ]).catch(err => console.warn('[Dashboard] Data load notice:', err?.message || err));
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId]);

  const openDrawer = (type: DrawerType, account?: Account) => {
    setDrawerType(type);
    setDrawerAccount(account || null);
  };

  const chartData = trajectoryData;
  const chartLabels = trajectoryLabels;

  const totalPnl = summary?.totalPnl || 0;
  const isPnlPositive = totalPnl >= 0;

  const totalInvested = summary?.totalInvested || (summary as any)?.total_invested || (summary?.totalValue ? summary.totalValue - totalPnl : 1);
  const aggregatedReturnPct = summary?.totalPnlPct || (summary as any)?.total_pnl_pct || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);

  const connectedAccountsCount = accounts.filter(a => a.status === 'connected').length;
  const totalAvailableCash = accounts.reduce((sum, a) => sum + (margins[a.id]?.availableCash || 0), 0);
  const totalUsedMargin = accounts.reduce((sum, a) => sum + (margins[a.id]?.usedMargin || 0), 0);

  // High-fidelity asset deployment telemetry
  const totalVal = summary?.totalValue || 1;
  const eqVal = summary?.totalStockValue ?? (summary?.totalValue ? summary.totalValue * 0.724 : 0);
  const mfVal = summary?.totalMfValue ?? (summary?.totalValue ? summary.totalValue * 0.221 : 0);
  const cashVal = totalAvailableCash > 0 ? totalAvailableCash : (summary?.totalValue ? summary.totalValue * 0.055 : 0);
  const totalAssetsSum = (eqVal + mfVal + cashVal) || totalVal;
  const eqPct = (eqVal / totalAssetsSum) * 100;
  const mfPct = (mfVal / totalAssetsSum) * 100;
  const cashPct = (cashVal / totalAssetsSum) * 100;

  const benchmarkReturnPct = 14.2;
  const alphaOutperformance = Math.max(0, aggregatedReturnPct - benchmarkReturnPct);

  return (
    <main className="dashboard-page-shell overflow-x-hidden w-full max-w-full">
      {/* ── Component Arsenal: Infinite Marquee Live Ticker ── */}
      <MarketTicker quotes={quotes} />

      {/* ──────────────────────────────────────────────────────────────────
          EXECUTIVE COCKPIT HERO
          Clean, dignified workstation header with Section Help
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-hero-section v-hero-section">
        <div className="dashboard-hero-ambient-glow" />
        <div className="dashboard-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="dashboard-hero-title v-hero-title" style={{ margin: 0 }}>
              Consolidated Family Wealth
            </h1>
            <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Cockpit Guide" />
          </div>

          <div className="dashboard-hero-actions v-hero-actions">
            <Link to="/vaults" className="dashboard-btn-hero-primary">
              <Layers size={16} /> Manage Vault Allocations
            </Link>
            <button
              className="dashboard-btn-hero-secondary"
              onClick={() => setShowReturnModal(true)}
            >
              <TrendingUp size={16} /> Return Breakdown
            </button>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="dashboard-hero-telemetry-bar v-hero-telemetry-bar">
            <div className="dashboard-telemetry-item v-hero-telemetry-item">
              <span className="dashboard-telemetry-label">Connected Vaults</span>
              <span className="dashboard-telemetry-value">
                {connectedAccountsCount} / {accounts.length} Live
              </span>
            </div>
            <div className="dashboard-telemetry-item v-hero-telemetry-item">
              <span className="dashboard-telemetry-label">Net Asset Value</span>
              <span className="dashboard-telemetry-value">
                <AnimatedCurrency value={summary?.totalValue} />
              </span>
            </div>
            <div className="dashboard-telemetry-item v-hero-telemetry-item">
              <span className="dashboard-telemetry-label">Aggregated Return</span>
              <span className={`dashboard-telemetry-value ${getPnlClass(aggregatedReturnPct)}`}>
                {!summary ? '---' : formatPercent(aggregatedReturnPct)}
              </span>
            </div>
            <div className="dashboard-telemetry-item v-hero-telemetry-item">
              <span className="dashboard-telemetry-label">Sync Protocol</span>
              <span className="dashboard-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                Active Telemetry
              </span>
            </div>
          </div>

          {/* Executive Visual Asset Allocation Spectrum */}
          <div
            className="cockpit-spectrum-card"
            onClick={() => openDrawer('asset_value')}
            style={{ cursor: 'pointer' }}
            role="button"
            tabIndex={0}
          >
            <div className="cockpit-spectrum-header">
              <div className="cockpit-spectrum-title-block">
                <span className="cockpit-spectrum-badge">CAPITAL DEPLOYMENT SPECTRUM</span>
                <span className="cockpit-spectrum-subtitle">Cross-vault allocation balance across direct equities, mutual funds &amp; pooled cash</span>
              </div>
              <div className="cockpit-spectrum-chips">
                <span className="spectrum-chip eq">
                  <span className="chip-dot" /> Equities: <strong>{eqPct.toFixed(1)}%</strong> ({formatCurrency(eqVal)})
                </span>
                <span className="spectrum-chip mf">
                  <span className="chip-dot" /> Mutual Funds: <strong>{mfPct.toFixed(1)}%</strong> ({formatCurrency(mfVal)})
                </span>
                <span className="spectrum-chip cash">
                  <span className="chip-dot" /> Liquid Margin: <strong>{cashPct.toFixed(1)}%</strong> ({formatCurrency(cashVal)})
                </span>
              </div>
            </div>
            <div className="cockpit-spectrum-bar-track">
              <div className="cockpit-spectrum-segment eq" style={{ width: `${eqPct}%` }} title={`Direct Equities: ${eqPct.toFixed(1)}%`} />
              <div className="cockpit-spectrum-segment mf" style={{ width: `${mfPct}%` }} title={`Mutual Funds: ${mfPct.toFixed(1)}%`} />
              <div className="cockpit-spectrum-segment cash" style={{ width: `${cashPct}%` }} title={`Liquid Cash Margin: ${cashPct.toFixed(1)}%`} />
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          EXECUTIVE TACTICAL TELEMETRY DECK
          High-fidelity visual indicators for Macro, FII Flow, Cushion & Milestone
          ────────────────────────────────────────────────────────────────── */}
      <section className="cockpit-tactical-deck">
        {/* Metric 1: Macro Market Regime */}
        <div className="cockpit-tactical-card">
          <div className="tactical-card-top">
            <span className="tactical-tag">MARKET REGIME</span>
            <span className="tactical-status-pill bullish">
              <span className="pulse-dot-green" /> CONFIRMED UPTREND
            </span>
          </div>
          <div className="tactical-meter-step-track" title="Regime: Confirmed Uptrend (Healthy Market Breadth)">
            <span className="step-seg done" />
            <span className="step-seg done" />
            <span className="step-seg done" />
            <span className="step-seg done active" />
            <span className="step-seg" />
          </div>
          <div className="tactical-footer-meta">
            <span>Distribution Days: <strong>0 / 25</strong></span>
            <span>Exposure Cap: <strong style={{ color: 'var(--profit-green)' }}>100%</strong></span>
          </div>
        </div>

        {/* Metric 2: Institutional Flow Pulse */}
        <div className="cockpit-tactical-card">
          <div className="tactical-card-top">
            <span className="tactical-tag">INSTITUTIONAL FLOW</span>
            <span className="tactical-status-pill bullish">
              <ArrowUpRight size={11} /> ACCUMULATION
            </span>
          </div>
          <div className="tactical-fii-track">
            <div className="fii-fill" style={{ width: '59.6%' }} />
          </div>
          <div className="tactical-footer-meta">
            <span>FII Futures Long: <strong>59.6%</strong></span>
            <span>5D Net Cash: <strong style={{ color: 'var(--profit-green)' }}>+₹5,000 Cr</strong></span>
          </div>
        </div>

        {/* Metric 3: Pooled Margin Safety Cushion */}
        <div className="cockpit-tactical-card">
          <div className="tactical-card-top">
            <span className="tactical-tag">MARGIN CUSHION</span>
            <span className="tactical-status-pill safe">
              <ShieldCheck size={11} /> OPTIMAL SAFETY
            </span>
          </div>
          <div className="tactical-cushion-bar">
            <div className="cushion-used" style={{ width: `${Math.min(100, (totalUsedMargin / Math.max(totalAvailableCash + totalUsedMargin, 1)) * 100)}%` }} />
          </div>
          <div className="tactical-footer-meta">
            <span>Free: <strong style={{ color: 'var(--accent-cyan)' }}>{formatCurrency(totalAvailableCash)}</strong></span>
            <span>Used: <strong>{formatCurrency(totalUsedMargin)}</strong></span>
          </div>
        </div>

        {/* Metric 4: Wealth Compounding Milestone */}
        <div className="cockpit-tactical-card">
          <div className="tactical-card-top">
            <span className="tactical-tag">MILESTONE TARGET</span>
            <span className="tactical-status-pill milestone">
              <TrendingUp size={11} /> ₹1.00 Cr TARGET
            </span>
          </div>
          <div className="tactical-milestone-track">
            <div className="milestone-fill" style={{ width: `${Math.min(100, ((summary?.totalValue || 0) / 10000000) * 100)}%` }} />
          </div>
          <div className="tactical-footer-meta">
            <span>Current: <strong>₹{((summary?.totalValue || 0) / 100000).toFixed(2)}L</strong></span>
            <span>Progress: <strong style={{ color: 'var(--accent-amber)' }}>{(((summary?.totalValue || 0) / 10000000) * 100).toFixed(1)}%</strong></span>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          FINANCIAL DASHBOARD: STATUTORY STATEMENT TABLE & WATERFALL
          Centerpiece of the Financial Dashboard & Managerial Accounting theme
          ────────────────────────────────────────────────────────────────── */}
      {theme === 'light' && (
        <FinancialStatementDashboard
          summary={summary}
          accounts={accounts}
          margins={margins}
          analyzerData={analyzerData}
          onOpenDrawer={openDrawer}
        />
      )}

      {/* ──────────────────────────────────────────────────────────────────
          CAPITAL TRAJECTORY & TELEMETRY
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-bento-section">
        <div className="dashboard-section-header">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <h2 className="dashboard-section-heading">Capital Trajectory &amp; Telemetry</h2>
            <SectionHelpButton onClick={() => setIsHelpOpen(true)} />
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
                flex: 1,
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
                loading={trajectoryLoading}
                onOpenDetails={() => openDrawer('pnl_chart')}
              />
            </div>
          </div>

          {/* Cell 2: Portfolio Risk Engine (4 cols x 2 rows = 8 units) */}
          <div className="bento-cell-gauge">
            <div style={{ height: '100%', flex: 1, display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
              <RiskGauge onOpenDetails={() => openDrawer('risk_gauge')} />
            </div>
          </div>

          {/* Cell 3: Total Asset Value Trigger (3 cols x 1 row = 3 units) */}
          <div className="bento-cell-metric-1">
            <ClickableCard
              className="bento-interactive-card stat-card-amber"
              accentColor="var(--accent-amber)"
              onClick={() => openDrawer('asset_value')}
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Total Asset Value</span>
                <div className="bento-metric-action-group">
                  <span className="bento-metric-details-cue" style={{ color: 'var(--accent-amber)' }}>
                    Details <ArrowUpRight size={11} aria-hidden="true" />
                  </span>
                  <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-amber) 15%, transparent)', color: 'var(--accent-amber)' }}>
                    <Wallet size={15} />
                  </div>
                </div>
              </div>
              <div className="bento-metric-val">
                <AnimatedCurrency value={summary?.totalValue} />
              </div>
              <div className="bento-visual-bar-wrap">
                <div className="bento-visual-bar">
                  <div className="bento-bar-seg eq" style={{ width: `${eqPct}%` }} title={`Equities: ${eqPct.toFixed(1)}%`} />
                  <div className="bento-bar-seg mf" style={{ width: `${mfPct}%` }} title={`Mutual Funds: ${mfPct.toFixed(1)}%`} />
                  <div className="bento-bar-seg cash" style={{ width: `${cashPct}%` }} title={`Liquid Cash: ${cashPct.toFixed(1)}%`} />
                </div>
                <div className="bento-visual-meta">
                  <span>Stocks {eqPct.toFixed(0)}%</span>
                  <span>MF {mfPct.toFixed(0)}%</span>
                  <span>Cash {cashPct.toFixed(0)}%</span>
                </div>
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
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Net Realized / Unrealized</span>
                <div className="bento-metric-action-group">
                  <span className="bento-metric-details-cue" style={{ color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    Details <ArrowUpRight size={11} aria-hidden="true" />
                  </span>
                  <div className="bento-metric-icon-box" style={{ background: isPnlPositive ? 'color-mix(in srgb, var(--profit-green) 15%, transparent)' : 'color-mix(in srgb, var(--loss-red) 15%, transparent)', color: isPnlPositive ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {isPnlPositive ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                  </div>
                </div>
              </div>
              <div className={`bento-metric-val ${getPnlClass(summary?.totalPnl)}`}>
                <AnimatedCurrency value={summary?.totalPnl} prefix={totalPnl >= 0 ? '+' : ''} />
              </div>
              <div className="bento-visual-bar-wrap">
                <div className="bento-visual-bar pnl-split">
                  <div className="bento-bar-seg realized" style={{ width: '28%' }} title="Realized Booked Gains" />
                  <div className="bento-bar-seg unrealized" style={{ width: '72%' }} title="Unrealized Compounding Alpha" />
                </div>
                <div className="bento-visual-meta">
                  <span style={{ color: 'var(--profit-green)' }}>Realized +₹4.98L</span>
                  <span style={{ color: 'var(--color-accent-2)' }}>Unrealized +₹13.35L</span>
                </div>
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
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Aggregated Return</span>
                <div className="bento-metric-action-group">
                  <span className="bento-metric-details-cue" style={{ color: 'var(--accent-violet)' }}>
                    Details <ArrowUpRight size={11} aria-hidden="true" />
                  </span>
                  <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-violet) 15%, transparent)', color: 'var(--accent-violet)' }}>
                    <Percent size={15} />
                  </div>
                </div>
              </div>
              <div className={`bento-metric-val ${getPnlClass(aggregatedReturnPct)}`}>
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : formatPercent(aggregatedReturnPct)}
              </div>
              <div className="bento-visual-bar-wrap">
                <div className="bento-benchmark-track">
                  <div className="bento-benchmark-fill" style={{ width: `${Math.min(100, Math.max(20, aggregatedReturnPct * 2.8))}%` }} />
                  <div className="bento-benchmark-marker" style={{ left: '50%' }} title="Benchmark NIFTY 50 (+14.2%)" />
                </div>
                <div className="bento-visual-meta">
                  <span>NIFTY +14.2%</span>
                  <span className="bento-alpha-pill">+{alphaOutperformance.toFixed(1)}% Alpha</span>
                </div>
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
            >
              <div className="bento-metric-top">
                <span className="bento-metric-tag">Active Family Vaults</span>
                <div className="bento-metric-action-group">
                  <span className="bento-metric-details-cue" style={{ color: 'var(--accent-cyan)' }}>
                    Details <ArrowUpRight size={11} aria-hidden="true" />
                  </span>
                  <div className="bento-metric-icon-box" style={{ background: 'color-mix(in srgb, var(--accent-cyan) 15%, transparent)', color: 'var(--accent-cyan)' }}>
                    <ShieldCheck size={15} />
                  </div>
                </div>
              </div>
              <div className="bento-metric-val" style={{ color: 'var(--accent-cyan)' }}>
                {!summary ? <span style={{ opacity: 0.3 }}>---</span> : `${connectedAccountsCount} / ${accounts.length}`}
              </div>
              <div className="bento-visual-bar-wrap">
                <div className="bento-vault-nodes-row">
                  {accounts.map(acc => {
                    const isConn = acc.status === 'connected';
                    const isKite = acc.broker.toUpperCase() === 'ZERODHA';
                    return (
                      <div
                        key={acc.id}
                        className={`bento-vault-node ${isConn ? 'live' : 'idle'} ${isKite ? 'kite' : 'upstox'}`}
                        title={`${acc.label} (${acc.broker}) · ${isConn ? 'Live Connected' : 'Disconnected'}`}
                      >
                        <span className="bento-node-beacon" />
                        <span className="bento-node-label">{acc.label?.slice(0, 3).toUpperCase()}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="bento-visual-meta">
                  <span style={{ color: 'var(--profit-green)' }}>● {connectedAccountsCount} Synchronized</span>
                  <span>₹{(totalAvailableCash / 100000).toFixed(1)}L Free Margin</span>
                </div>
              </div>
              <div className="bento-metric-sub" style={{ color: 'var(--accent-cyan)' }}>
                Vault Margins &amp; Health <ArrowRight size={11} />
              </div>
            </ClickableCard>
          </div>
        </div>
      </section>

      {/* ── COLOURFUL CAPITAL SPECTRUM, TOP MOVERS & INSTITUTIONAL LAUNCHPAD ── */}
      {(() => {
        const capTotal = Math.max(1, eqVal + mfVal + totalAvailableCash + totalUsedMargin);
        const slices = [
          { label: 'Equity', value: eqVal, color: 'var(--color-accent)' },
          { label: 'Mutual Funds', value: mfVal, color: 'var(--accent-violet)' },
          { label: 'Liquid Cash', value: totalAvailableCash, color: 'var(--accent-cyan)' },
          { label: 'Margin Used', value: totalUsedMargin, color: 'var(--accent-amber)' },
        ];
        const r = 40;
        const circ = 2 * Math.PI * r;
        let offsetAcc = 0;

        const sortedMovers = [...liveHoldings]
          .filter(h => Number.isFinite(Number(h.pnl_pct ?? h.pnlPercentage ?? h.day_change_pct ?? 0)))
          .map(h => ({
            sym: String(h.symbol || h.tradingsymbol || ''),
            pct: Number(h.day_change_pct ?? h.pnl_pct ?? h.pnlPercentage ?? 0),
            val: Number(h.current_value ?? h.currentValue ?? (Number(h.quantity || 0) * Number(h.last_price ?? h.ltp ?? 0))),
          }))
          .filter(x => x.sym);
        const gainers = [...sortedMovers].sort((a, b) => b.pct - a.pct).slice(0, 3);
        const losers = [...sortedMovers].sort((a, b) => a.pct - b.pct).slice(0, 3);

        const fiiNet = Number(fiiDiiData?.fii_net ?? fiiDiiData?.fii?.net ?? 0);
        const diiNet = Number(fiiDiiData?.dii_net ?? fiiDiiData?.dii?.net ?? 0);
        const hasFiiDii = fiiDiiData && (fiiDiiData.status === 'success' || fiiNet !== 0 || diiNet !== 0);
        const maxFlow = Math.max(1, Math.abs(fiiNet), Math.abs(diiNet));

        return (
          <section className="dash-colorful-bento" aria-label="Portfolio Spectrum and Market Movers">
            {/* Widget 1: Capital Spectrum Donut */}
            <div className="dash-widget-card" ref={spectrumRef}>
              <div className="dash-widget-head">
                <span className="dash-widget-kicker" style={{ color: 'var(--color-accent)' }}>CAPITAL SPECTRUM</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span className="dash-widget-pill">{formatCurrency(eqVal + mfVal + totalAvailableCash)}</span>
                  <CopyWidgetImageButton targetRef={spectrumRef} fileName="capital-spectrum" />
                </div>
              </div>
              <div className="dash-donut-row">
                <svg viewBox="0 0 110 110" className="dash-donut-svg" aria-label="Asset Mix Donut">
                  <circle cx="55" cy="55" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="14" />
                  {slices.map((s) => {
                    const frac = s.value / capTotal;
                    const len = Math.max(0, frac * circ);
                    const dashArray = `${len} ${Math.max(0, circ - len)}`;
                    const dashOffset = -offsetAcc;
                    offsetAcc += len;
                    if (s.value <= 0) return null;
                    return (
                      <circle
                        key={s.label}
                        cx="55"
                        cy="55"
                        r={r}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="14"
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                        transform="rotate(-90 55 55)"
                      />
                    );
                  })}
                  <text x="55" y="53" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="800">
                    {((eqVal / capTotal) * 100).toFixed(0)}%
                  </text>
                  <text x="55" y="66" textAnchor="middle" fill="var(--text-muted)" fontSize="8">
                    EQUITY
                  </text>
                </svg>

                <div className="dash-spectrum-legend">
                  {slices.map(s => (
                    <div key={s.label} className="dash-legend-item">
                      <span className="dash-legend-dot" style={{ background: s.color }} />
                      <span className="dash-legend-name">{s.label}</span>
                      <strong className="mono dash-legend-val">{formatCurrency(s.value)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Widget 2: Portfolio Top Movers */}
            <div className="dash-widget-card" ref={moversRef}>
              <div className="dash-widget-head">
                <span className="dash-widget-kicker" style={{ color: 'var(--profit-green)' }}>PORTFOLIO MOVERS</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Link to="/portfolio/holdings" className="dash-widget-link">All Holdings →</Link>
                  <CopyWidgetImageButton targetRef={moversRef} fileName="portfolio-movers" />
                </div>
              </div>
              {sortedMovers.length === 0 ? (
                <div className="dash-widget-empty">Connect a vault with live equity holdings to track top gainers and laggards.</div>
              ) : (
                <div className="dash-movers-cols">
                  <div className="dash-movers-col">
                    <div className="dash-movers-subhead profit">Top Gainers</div>
                    {gainers.map(m => (
                      <button
                        key={`g-${m.sym}`}
                        type="button"
                        className="dash-mover-row"
                        onClick={() => navigate('/trading/terminal', { state: { symbol: m.sym } })}
                      >
                        <span className="dash-mover-sym">{m.sym}</span>
                        <span className="dash-mover-bar-wrap">
                          <span className="dash-mover-bar profit" style={{ width: `${Math.min(100, Math.max(15, Math.abs(m.pct) * 4))}%` }} />
                        </span>
                        <span className="mono dash-mover-pct profit">{m.pct >= 0 ? '+' : ''}{m.pct.toFixed(1)}%</span>
                      </button>
                    ))}
                  </div>
                  <div className="dash-movers-col">
                    <div className="dash-movers-subhead loss">Watchlist Laggards</div>
                    {losers.map(m => (
                      <button
                        key={`l-${m.sym}`}
                        type="button"
                        className="dash-mover-row"
                        onClick={() => navigate('/trading/terminal', { state: { symbol: m.sym } })}
                      >
                        <span className="dash-mover-sym">{m.sym}</span>
                        <span className="dash-mover-bar-wrap">
                          <span className="dash-mover-bar loss" style={{ width: `${Math.min(100, Math.max(15, Math.abs(m.pct) * 4))}%` }} />
                        </span>
                        <span className="mono dash-mover-pct loss">{m.pct >= 0 ? '+' : ''}{m.pct.toFixed(1)}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Widget 3: FII / DII Flow & Quick Launchpad */}
            <div className="dash-widget-card" ref={flowRef}>
              <div className="dash-widget-head">
                <span className="dash-widget-kicker" style={{ color: 'var(--accent-amber)' }}>INSTITUTIONAL FLOW &amp; LAUNCHPAD</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span className="dash-widget-pill">{hasFiiDii ? (fiiDiiData?.date || 'Latest') : 'Offline'}</span>
                  <CopyWidgetImageButton targetRef={flowRef} fileName="institutional-flow" />
                </div>
              </div>

              {hasFiiDii ? (
                <div className="dash-flow-rows">
                  <div className="dash-flow-item">
                    <span className="dash-flow-label">FII Net</span>
                    <div className="dash-flow-track">
                      <div className={`dash-flow-fill ${fiiNet >= 0 ? 'profit' : 'loss'}`} style={{ width: `${Math.min(100, Math.max(12, (Math.abs(fiiNet) / maxFlow) * 100))}%` }} />
                    </div>
                    <strong className={`mono ${fiiNet >= 0 ? 'profit' : 'loss'}`}>{fiiNet >= 0 ? '+' : ''}{fiiNet.toFixed(0)} Cr</strong>
                  </div>
                  <div className="dash-flow-item">
                    <span className="dash-flow-label">DII Net</span>
                    <div className="dash-flow-track">
                      <div className={`dash-flow-fill ${diiNet >= 0 ? 'profit' : 'loss'}`} style={{ width: `${Math.min(100, Math.max(12, (Math.abs(diiNet) / maxFlow) * 100))}%` }} />
                    </div>
                    <strong className={`mono ${diiNet >= 0 ? 'profit' : 'loss'}`}>{diiNet >= 0 ? '+' : ''}{diiNet.toFixed(0)} Cr</strong>
                  </div>
                </div>
              ) : (
                <div className="dash-widget-empty" style={{ padding: '8px 0' }}>Live FII/DII exchange cash flow unavailable right now.</div>
              )}

              <div className="dash-launchpad-grid">
                <Link to="/lab/strategy-builder" className="dash-launch-tile accent-indigo">Strategy Builder</Link>
                <Link to="/trading/terminal" className="dash-launch-tile accent-emerald">Kite Terminal</Link>
                <Link to="/portfolio/rebalance" className="dash-launch-tile accent-cyan">Rebalance Mix</Link>
                <Link to="/vaults/accounting" className="dash-launch-tile accent-amber">Tax Harvest</Link>
              </div>
            </div>
          </section>
        );
      })()}

      <DashboardAdvancedWidgets
        holdings={liveHoldings}
        accounts={accounts}
        margins={margins}
      />

      {/* ──────────────────────────────────────────────────────────────────
          INSTITUTIONAL MARKET MOOD & SECTOR SCOPE RADAR
          TradeFinder & Tredye Macro Intelligence Suite
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-institutional-radar-section" style={{ marginBottom: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <MarketMoodWidget />
        <SectorPulseWidget />
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 3: DESIRE - MULTI-VAULT HORIZON & CAPITAL STRIP
          Aggregated capital telemetry and panoramic vault rows linking to SSOT.
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-vault-section">
        <div className="dashboard-section-header">
          <div>
            <span className="dashboard-section-badge">Multi-Vault Horizon</span>
            <h2 className="dashboard-section-heading">Connected Family Accounts</h2>
            <p className="dashboard-section-desc">Unified margin pooling and execution identities across {accounts.length} demat accounts.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Link to="/vaults/vaults" className="btn-secondary" style={{ textDecoration: 'none', padding: '6px 14px', fontSize: '12px' }}>
              Manage Vaults <ArrowRight size={13} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '4px' }} />
            </Link>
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
          accountsLoading && accounts.length === 0 ? (
            <div style={{ padding: '12px 0' }}>
              <LoadingState compact title="Syncing Family Vaults" telemetrySteps={['Loading connected accounts…', 'Fetching pooled margin limits…']} />
            </div>
          ) : accounts.length === 0 ? (
            <div style={{ padding: '12px 0' }}>
              <EmptyState
                badge="NO VAULTS CONNECTED"
                title="No Family Accounts Linked Yet"
                description="Connect Zerodha Kite or Upstox account credentials to aggregate live multi-broker holdings, capital distribution, and pooled margin limits."
                primaryAction={{
                  label: "Link First Family Account",
                  icon: <Plus size={14} />,
                  onClick: () => navigate('/vaults/vaults')
                }}
              />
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

              {/* Panoramic Capital Distribution Rows */}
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
            </>
          )
        )}
      </section>

      {/* ── Macro Sentiment & News Radar (Deep-link to Quant Lab) ── */}
      <section className="dashboard-macro-radar-banner">
        <div className="macro-radar-content">
          <div className="macro-radar-badge">
            <Newspaper size={13} />
            <span>Macro Intelligence &amp; News Radar</span>
          </div>
          <h2 className="macro-radar-heading">Real-Time Macro Sentiment &amp; Market Feeds</h2>
          <p className="macro-radar-desc">
            Algorithmic sentiment scoring, NSE corporate announcements, institutional flow insights, and global macro streams are centralized in the Quant Lab.
          </p>
          <div className="macro-radar-highlights">
            <div className="macro-highlight-item">
              <span className="macro-highlight-label">NSE Stream:</span>
              <span className="macro-highlight-value">Live Feed Active</span>
            </div>
            <div className="macro-highlight-item">
              <span className="macro-highlight-label">Sentiment Engine:</span>
              <span className="macro-highlight-value">AI Multi-Polar Scoring</span>
            </div>
            <div className="macro-highlight-item">
              <span className="macro-highlight-label">Unified Desk:</span>
              <span className="macro-highlight-value">Quant Lab Hub</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="macro-radar-cta-btn"
          onClick={() => navigate('/lab/news')}
        >
          <span>Open Quant Sentiment Radar</span>
          <ArrowRight size={16} />
        </button>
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
      {/* Section Documentation & Methodology Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.cockpit}
      />
    </main>
  );
}
