import { useEffect, useMemo, useRef, useState } from 'react';
import anime from 'animejs';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  TrendingUp
} from 'lucide-react';
import { MarketTicker } from '../components/research/MarketTicker';
import { PnLChart } from '../components/portfolio/PnLChart';
import { RiskGauge } from '../components/portfolio/RiskGauge';
import { BrokerLogo } from '../components/accounts/BrokerLogo';
import { ReturnBreakdownModal } from '../components/portfolio/ReturnBreakdownModal';
import { DashboardDetailDrawer, DrawerType } from '../components/portfolio/DashboardDetailDrawer';
import { DashboardAdvancedWidgets } from '../components/portfolio/DashboardAdvancedWidgets';
import { WidgetContextMenu } from '../components/common/WidgetContextMenu';
import { EmptyState, LoadingState } from '../components/common/StateView';

import { useAccounts } from '../hooks/useAccounts';
import { useMarketData } from '../hooks/useMarketData';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useTheme } from '../context/ThemeContext';
import {
  fetchPortfolioSummary,
  fetchPortfolioDailySummary,
  fetchPortfolioAnalyzer,
  fetchRiskTrajectory,
  fetchHoldings,
  fetchFIIDIIFlow,
  fetchMarketMood,
  fetchAlgoDeploymentStatus,
  fetchAlgoPaperPositions,
  fetchMarkovRegime,
  fetchTaxLossHarvesting,
} from '../utils/api';
import { PortfolioSummary, PortfolioDailySummary, Account } from '../types';
import { formatCurrency, formatAccountingCurrency, formatPercent, getPnlClass } from '../utils/formatters';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import { FinancialStatementDashboard } from '../components/tax/FinancialStatementDashboard';
import './Dashboard.css';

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
        {(Number(account.stockValue ?? account.stock_value ?? 0) > 0 || Number(account.mfValue ?? account.mf_value ?? 0) > 0) && (
          <div className="vault-row-split-meta mono">
            <span>Eq: {formatCurrency(Number(account.stockValue ?? account.stock_value ?? 0))}</span>
            <span>MF: {formatCurrency(Number(account.mfValue ?? account.mf_value ?? 0))}</span>
            {Number(account.monthly_sip_commitment ?? account.sip_commitment ?? 0) > 0 && (
              <span className="vault-sip-pill">SIP {formatCurrency(Number(account.monthly_sip_commitment ?? account.sip_commitment ?? 0))}</span>
            )}
          </div>
        )}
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
  const [marketMoodData, setMarketMoodData] = useState<any | null>(null);
  const [algoStatus, setAlgoStatus] = useState<any | null>(null);
  const [paperPositions, setPaperPositions] = useState<any | null>(null);
  const [markovRegime, setMarkovRegime] = useState<any | null>(null);
  const [taxHarvestData, setTaxHarvestData] = useState<any | null>(null);
  const [dailySummary, setDailySummary] = useState<PortfolioDailySummary | null>(null);

  const dynamicSymbols = (summary as any)?.holdings?.map((h: any) => h.symbol || h.tradingsymbol).filter(Boolean) || [];
  const tickerSymbols = dynamicSymbols.length > 0
    ? Array.from(new Set(['NIFTY 50', 'BANKNIFTY', ...dynamicSymbols.slice(0, 6)]))
    : ['NIFTY 50', 'BANKNIFTY'];

  const { quotes } = useMarketData(tickerSymbols);

  const [section3Open, setSection3Open] = useState(false);
  const [showManagerialStmt, setShowManagerialStmt] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);

  const [drawerType, setDrawerType] = useState<DrawerType | null>(null);
  const [drawerAccount, setDrawerAccount] = useState<Account | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const vaultSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!vaultSectionRef.current || !section3Open || accounts.length === 0) return;
    const targets = vaultSectionRef.current.querySelectorAll('.vault-spectrum-seg, .dashboard-vault-row-card');
    if (targets.length === 0) return;
    anime.remove(targets);
    anime({
      targets,
      opacity: [0, 1],
      translateY: [8, 0],
      delay: anime.stagger(35),
      duration: 420,
      easing: 'easeOutCubic',
    });
  }, [accounts, section3Open]);

  useEffect(() => {
    let cancelled = false;
    setTrajectoryLoading(true);
    Promise.all([
      fetchPortfolioSummary(selectedAccountId).then(res => { if (!cancelled) setSummary(res); }),
      fetchPortfolioDailySummary(selectedAccountId).then(res => { if (!cancelled) setDailySummary(res); }).catch(() => {}),
      fetchPortfolioAnalyzer().then(res => { if (!cancelled) setAnalyzerData(res); }),
      fetchHoldings(selectedAccountId).then((res: any) => {
        if (!cancelled) setLiveHoldings(Array.isArray(res) ? res : (res?.holdings || []));
      }).catch(() => {}),
      fetchFIIDIIFlow().then((res: any) => {
        if (!cancelled) setFiiDiiData(res || null);
      }).catch(() => {}),
      fetchMarketMood().then((res: any) => {
        if (!cancelled) setMarketMoodData(res || null);
      }).catch(() => {}),
      fetchAlgoDeploymentStatus().then((res: any) => {
        if (!cancelled) setAlgoStatus(res || null);
      }).catch(() => {}),
      fetchAlgoPaperPositions().then((res: any) => {
        if (!cancelled) setPaperPositions(res || null);
      }).catch(() => {}),
      fetchMarkovRegime().then((res: any) => {
        if (!cancelled) setMarkovRegime(res || null);
      }).catch(() => {}),
      fetchTaxLossHarvesting(selectedAccountId).then((res: any) => {
        if (!cancelled) setTaxHarvestData(res || null);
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

  const totalInvested = summary?.totalInvested || (summary as any)?.total_invested || (summary?.totalValue ? summary.totalValue - totalPnl : 1);
  const aggregatedReturnPct = summary?.totalPnlPct || (summary as any)?.total_pnl_pct || (totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0);

  const connectedAccountsCount = accounts.filter(a => a.status === 'connected').length;
  const totalAvailableCash = accounts.reduce((sum, a) => sum + (margins[a.id]?.availableCash || 0), 0);
  const totalUsedMargin = accounts.reduce((sum, a) => sum + (margins[a.id]?.usedMargin || 0), 0);

  const enrichedHoldings = useMemo(() => {
    const symMap = dailySummary?.symbol_daily;
    if (!symMap || liveHoldings.length === 0) return liveHoldings;
    return liveHoldings.map((h) => {
      const sym = String(h.symbol || h.tradingsymbol || '').trim().toUpperCase();
      const d = sym ? symMap[sym] : undefined;
      if (!d) return h;
      return {
        ...h,
        day_change: h.day_change && Number(h.day_change) !== 0 ? h.day_change : d.day_change,
        day_change_pct: h.day_change_pct && Number(h.day_change_pct) !== 0 ? h.day_change_pct : d.day_change_pct,
        prev_close: h.prev_close && Number(h.prev_close) > 0 ? h.prev_close : d.prev_close,
      };
    });
  }, [liveHoldings, dailySummary]);

  const eqVal = summary?.totalStockValue ?? (summary?.totalValue ? summary.totalValue * 0.724 : 0);
  const mfVal = summary?.totalMfValue ?? (summary?.totalValue ? summary.totalValue * 0.221 : 0);

  return (
    <main className="dashboard-page-shell overflow-x-hidden w-full max-w-full">
      {/* ── Component Arsenal: Infinite Marquee Live Ticker ── */}
      <MarketTicker quotes={quotes} />

      {/* ──────────────────────────────────────────────────────────────────
          CONCISE EXECUTIVE WEALTH COCKPIT HEADER
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-hero-section v-hero-section">
        <div className="dashboard-hero-ambient-glow" />
        <div className="dashboard-hero-container v-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px', flexWrap: 'wrap' }}>
            <h1 className="dashboard-hero-title v-hero-title" style={{ margin: 0 }}>
              Consolidated Family Wealth
            </h1>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                className="dashboard-btn-hero-secondary"
                onClick={() => setShowReturnModal(true)}
              >
                <TrendingUp size={15} /> Returns
              </button>
              <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Cockpit Guide" />
            </div>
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
              <span className="dashboard-telemetry-label">Pooled Free Margin</span>
              <span className="dashboard-telemetry-value" style={{ color: 'var(--accent-cyan)' }}>
                {formatCurrency(totalAvailableCash)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── UNIFIED LIVE WIDGET DECK ── */}
      <DashboardAdvancedWidgets
        holdings={enrichedHoldings}
        accounts={accounts}
        margins={margins}
        algoStatus={algoStatus}
        paperPositions={paperPositions}
        markovRegime={markovRegime}
        analyzerData={analyzerData}
        taxHarvestData={taxHarvestData}
        dailySummary={dailySummary}
        eqVal={eqVal}
        mfVal={mfVal}
        totalAvailableCash={totalAvailableCash}
        totalUsedMargin={totalUsedMargin}
        fiiDiiData={fiiDiiData}
        marketMoodData={marketMoodData}
      />
      <WidgetContextMenu />

      {/* ── FINANCIAL STATEMENT VIEW (Light / Managerial Accounting Theme — Concise Expandable Entry) ── */}
      {theme === 'light' && (
        <section style={{ marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: showManagerialStmt ? '12px' : 0 }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Managerial P&amp;L &amp; Statutory Financial Statement
            </span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ fontSize: '11.5px', padding: '5px 12px' }}
                onClick={() => setShowManagerialStmt(p => !p)}
              >
                {showManagerialStmt ? 'Collapse Statement' : 'Expand Statement'}
              </button>
            </div>
          </div>
          {showManagerialStmt && (
            <FinancialStatementDashboard
              summary={summary}
              accounts={accounts}
              margins={margins}
              analyzerData={analyzerData}
              onOpenDrawer={openDrawer}
            />
          )}
        </section>
      )}

      {/* ──────────────────────────────────────────────────────────────────
          CAPITAL TRAJECTORY & TELEMETRY
          ────────────────────────────────────────────────────────────────── */}
      <section className="dashboard-bento-section">
        <div className="dashboard-section-header">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <h2 className="dashboard-section-heading">Capital Trajectory &amp; Telemetry</h2>
            <SectionHelpButton guideKey="cockpitWidgets" title="Modular Live Intelligence Deck Guide" />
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

          {/* Cell 2: Portfolio Risk Engine (4 cols) */}
          <div className="bento-cell-gauge">
            <div style={{ height: '100%', flex: 1, display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
              <RiskGauge accountId={selectedAccountId} onOpenDetails={() => openDrawer('risk_gauge')} />
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 3: DESIRE - MULTI-VAULT HORIZON & CAPITAL STRIP
          Aggregated capital telemetry and panoramic vault rows linking to SSOT.
          ────────────────────────────────────────────────────────────────── */}
      <section
        ref={vaultSectionRef}
        className="dashboard-vault-section"
        data-widget-copy="connected-family-accounts"
        data-widget-label="Connected Family Accounts"
      >
        <div className="dashboard-section-header">
          <div>
            <span className="dashboard-section-badge">Multi-Vault Horizon</span>
            <h2 className="dashboard-section-heading">Connected Family Accounts</h2>
            <p className="dashboard-section-desc">Unified margin pooling and execution identities across {accounts.length} demat accounts.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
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

              {/* Family Capital Spectrum Strip */}
              {(() => {
                const VAULT_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
                const segs = accounts.map((acc, idx) => {
                  const val = Math.max(0, Number(acc.holdingsValue ?? 0) + Number(margins[acc.id]?.availableCash ?? acc.cashBalance ?? 0));
                  return { id: acc.id, label: acc.label || acc.id, val, color: VAULT_COLORS[idx % VAULT_COLORS.length] };
                }).filter(s => s.val > 0);
                const segTotal = Math.max(1, segs.reduce((s, x) => s + x.val, 0));
                if (segs.length === 0) return null;
                return (
                  <div className="vault-spectrum-strip">
                    <div className="vault-spectrum-bar">
                      {segs.map(s => (
                        <div
                          key={s.id}
                          className="vault-spectrum-seg"
                          style={{ width: `${(s.val / segTotal) * 100}%`, background: s.color }}
                          title={`${s.label}: ${formatCurrency(s.val)} (${((s.val / segTotal) * 100).toFixed(1)}%)`}
                        />
                      ))}
                    </div>
                    <div className="vault-spectrum-legend">
                      {segs.map(s => (
                        <span key={s.id} className="vault-spectrum-legend-item">
                          <span className="vault-spectrum-dot" style={{ background: s.color }} />
                          <span>{s.label}</span>
                          <strong className="mono">{((s.val / segTotal) * 100).toFixed(0)}%</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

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
