import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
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
import { InstrumentLogo } from '../common/InstrumentLogo';
import { CapitalSankeyFlow } from '../common/CapitalSankeyFlow';
import { SectionHelpButton } from '../common/SectionHelpModal';
import { useRegisterSectionGuide } from '../../context/guideStore';
import { GrowthTrajectoryChart, GrowthTrajectoryData } from './GrowthTrajectoryChart';
import './FamilyWealthAnalyzer.css';

type AnalyzerSection = 'overview' | 'allocation' | 'vaults' | 'sectors' | 'holdings' | 'sankey';

const ANALYZER_ROUTES: Record<AnalyzerSection, string> = {
  overview: '/portfolio/analyzer',
  allocation: '/portfolio/analyzer/allocation',
  vaults: '/portfolio/analyzer/vaults',
  sectors: '/portfolio/analyzer/sectors',
  holdings: '/portfolio/analyzer/holdings',
  sankey: '/portfolio/analyzer/sankey',
};

interface FamilyWealthAnalyzerProps {
  analyzerData: any;
  initialSection?: AnalyzerSection;
  trajectoryData?: GrowthTrajectoryData | null;
  onSelectAccountScope?: (accountId: string) => void;
  onSwitchToRebalance?: (accountId?: string) => void;
  onSwitchToAllocationEditor?: (accountId?: string) => void;
}

interface TreemapDatum {
  name: string;
  symbol?: string;
  vaultLabel?: string;
  value?: number;
  pnlPct?: number | null;
  pnl?: number | null;
  isCash?: boolean;
  children?: TreemapDatum[];
}

interface TreemapTooltipState {
  name: string;
  subtitle?: string;
  value: number;
  weightPct: number;
  pnlPct: number | null;
  xPct: number;
  yPct: number;
}

const TREEMAP_WIDTH = 920;
const TREEMAP_HEIGHT = 380;

export function FamilyWealthAnalyzer({
  analyzerData,
  initialSection,
  trajectoryData,
  onSelectAccountScope,
  onSwitchToRebalance,
  onSwitchToAllocationEditor
}: FamilyWealthAnalyzerProps) {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState<AnalyzerSection>(initialSection || 'overview');

  const analyzerGuideMap: Record<AnalyzerSection, string> = {
    overview: 'analyzerOverview',
    allocation: 'analyzerAllocation',
    vaults: 'analyzerVaults',
    sectors: 'analyzerSectors',
    holdings: 'analyzerHoldings',
    sankey: 'analyzerSankey',
  };
  const currentAnalyzerGuideKey = analyzerGuideMap[activeSection] || 'analyzerOverview';
  useRegisterSectionGuide(currentAnalyzerGuideKey);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  const handleSectionSelect = (section: AnalyzerSection) => {
    setActiveSection(section);
    navigate(ANALYZER_ROUTES[section]);
  };
  const [donutViewMode, setDonutViewMode] = useState<'orbit' | 'matrix'>('orbit');
  const [hoveredSlice, setHoveredSlice] = useState<'stocks' | 'mf' | 'cash' | null>(null);
  const [treemapMode, setTreemapMode] = useState<'vaults' | 'holdings'>('vaults');
  const [hoveredTile, setHoveredTile] = useState<TreemapTooltipState | null>(null);
  const [hoveredSectorName, setHoveredSectorName] = useState<string | null>(null);
  const [pinnedSectorName, setPinnedSectorName] = useState<string | null>(null);
  const [hoveredHoldingSym, setHoveredHoldingSym] = useState<string | null>(null);
  const [pinnedHoldingSym, setPinnedHoldingSym] = useState<string | null>(null);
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

  const pnlColorScale = useMemo(() => {
    return d3
      .scaleDiverging<string>()
      .domain([-25, 0, 25])
      .interpolator(d3.interpolateRgbBasis(['#b91c1c', '#334155', '#047857']))
      .clamp(true);
  }, []);

  const treemapRootData = useMemo<TreemapDatum | null>(() => {
    if (!analyzerData) return null;

    if (treemapMode === 'holdings') {
      const holdingsChildren: TreemapDatum[] = (analyzerData.top_holdings || [])
        .filter((h: any) => Number(h?.value || 0) > 0)
        .map((h: any) => ({
          name: h.symbol || 'Unknown',
          symbol: h.symbol || 'Unknown',
          vaultLabel: 'Consolidated Equity Holding',
          value: Number(h.value),
          pnlPct: typeof h.return_pct === 'number' ? h.return_pct : null,
          pnl: typeof h.pnl === 'number' ? h.pnl : null,
        }));

      if (holdingsChildren.length === 0) return null;
      return { name: 'Top Holdings', children: holdingsChildren };
    }

    const vaultNodes: TreemapDatum[] = accounts
      .map((acc: any) => {
        const vaultName = acc.label || acc.user_id || 'Vault';
        const accPnlPct = typeof acc.total_account_pnl_pct === 'number' ? acc.total_account_pnl_pct : null;
        const accPnl = typeof acc.total_account_pnl === 'number' ? acc.total_account_pnl : null;
        const assetChildren: TreemapDatum[] = [];

        if (Number(acc.stock_value || 0) > 0) {
          assetChildren.push({
            name: 'Direct Equities',
            symbol: `${vaultName} · Equities`,
            vaultLabel: vaultName,
            value: Number(acc.stock_value),
            pnlPct: accPnlPct,
            pnl: accPnl,
          });
        }
        if (Number(acc.mf_value || 0) > 0) {
          assetChildren.push({
            name: 'Mutual Funds',
            symbol: `${vaultName} · MFs`,
            vaultLabel: vaultName,
            value: Number(acc.mf_value),
            pnlPct: accPnlPct,
            pnl: accPnl,
          });
        }
        if (Number(acc.cash_balance || 0) > 0) {
          assetChildren.push({
            name: 'Cash Reserves',
            symbol: `${vaultName} · Cash`,
            vaultLabel: vaultName,
            value: Number(acc.cash_balance),
            pnlPct: null,
            pnl: null,
            isCash: true,
          });
        }

        return {
          name: vaultName,
          children: assetChildren,
        };
      })
      .filter((v: TreemapDatum) => Boolean(v.children && v.children.length > 0));

    if (vaultNodes.length === 0) return null;
    return { name: 'Family Vaults', children: vaultNodes };
  }, [analyzerData, accounts, treemapMode]);

  const treemapLayout = useMemo(() => {
    if (!treemapRootData || !treemapRootData.children || treemapRootData.children.length === 0) {
      return null;
    }

    const root = d3
      .hierarchy<TreemapDatum>(treemapRootData)
      .sum((d) => (d.children ? 0 : Math.max(0, d.value || 0)))
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    if (!root.value || root.value <= 0) {
      return null;
    }

    const treemapGenerator = d3
      .treemap<TreemapDatum>()
      .size([TREEMAP_WIDTH, TREEMAP_HEIGHT])
      .paddingOuter(6)
      .paddingInner(4)
      .paddingTop((node) => (node.depth === 1 && treemapMode === 'vaults' ? 24 : 4))
      .round(true);

    return treemapGenerator(root);
  }, [treemapRootData, treemapMode]);

  const rawSectorList: any[] = analyzerData?.sector_breakdown || [];
  const activeSectorKey = hoveredSectorName ?? pinnedSectorName;

  // Institutional Sector Exposure & Concentration Analytics (derived strictly from live sector_breakdown)
  const sectorAnalytics = useMemo(() => {
    const palette = [
      'var(--accent-cyan, #06b6d4)',
      'var(--color-accent, #6366f1)',
      'var(--profit-green, #10b981)',
      '#8b5cf6',
      '#0ea5e9',
      '#14b8a6',
      '#f43f5e',
      '#64748b',
    ];
    const totalEqVal = rawSectorList.reduce((acc, s) => acc + Math.max(0, Number(s.value || 0)), 0);
    const items = rawSectorList.map((s, idx) => {
      const val = Math.max(0, Number(s.value || 0));
      const aumPct = Number(s.percentage || 0);
      const eqPct = totalEqVal > 0 ? (val / totalEqVal) * 100 : 0;
      const isConcentrated = aumPct >= 25;
      const color = isConcentrated ? 'var(--accent-amber, #f59e0b)' : palette[idx % palette.length];
      return {
        rank: idx + 1,
        sector: String(s.sector || 'Unclassified'),
        value: val,
        aumPct,
        eqPct,
        isConcentrated,
        color,
      };
    });

    const top3EqPct = items.slice(0, 3).reduce((acc, it) => acc + it.eqPct, 0);
    const hhi = items.reduce((acc, it) => acc + it.eqPct * it.eqPct, 0);
    const effectiveN = hhi > 0 ? 10000 / hhi : 0;
    const concentratedCount = items.filter(it => it.isConcentrated).length;
    const maxAumPct = items.reduce((mx, it) => Math.max(mx, it.aumPct), 0);
    const barScaleMax = Math.max(35, Math.ceil((Math.max(maxAumPct, 25) + 5) / 5) * 5);

    // D3 Squarified Sector Treemap (640x340)
    const SECTOR_TM_W = 640;
    const SECTOR_TM_H = 340;
    let treemapLeaves: Array<{ sector: string; value: number; aumPct: number; eqPct: number; isConcentrated: boolean; color: string; x0: number; y0: number; x1: number; y1: number }> = [];
    if (items.length > 0 && totalEqVal > 0) {
      const root = d3.hierarchy<any>({ name: 'Sectors', children: items })
        .sum(d => (d.children ? 0 : Math.max(0, d.value || 0)))
        .sort((a, b) => (b.value || 0) - (a.value || 0));
      if (root.value && root.value > 0) {
        const laid = d3.treemap<any>()
          .size([SECTOR_TM_W, SECTOR_TM_H])
          .paddingInner(5)
          .paddingOuter(2)
          .round(true)(root);
        treemapLeaves = laid.leaves().map((leaf: any) => ({
          ...leaf.data,
          x0: leaf.x0,
          y0: leaf.y0,
          x1: leaf.x1,
          y1: leaf.y1,
        }));
      }
    }

    // Donut segments (Top 6 sectors + consolidated Others if > 6)
    const donutSource = items.length > 6
      ? [
          ...items.slice(0, 6),
          {
            rank: 7,
            sector: `Other (${items.length - 6})`,
            value: items.slice(6).reduce((a, x) => a + x.value, 0),
            aumPct: Number(items.slice(6).reduce((a, x) => a + x.aumPct, 0).toFixed(2)),
            eqPct: items.slice(6).reduce((a, x) => a + x.eqPct, 0),
            isConcentrated: false,
            color: '#64748b',
          },
        ]
      : items;

    const r = 80;
    const c = 2 * Math.PI * r;
    const gap = donutSource.length > 1 ? 3.0 : 0;
    let cumPct = 0;
    const donutSlices = donutSource.map(seg => {
      const frac = totalEqVal > 0 ? seg.value / totalEqVal : 0;
      const arc = Math.max(2, frac * c - gap);
      const offset = -(cumPct * c);
      cumPct += frac;
      return { ...seg, arc, offset, c, r };
    });

    return {
      items,
      totalEqVal,
      top3EqPct,
      hhi: Math.round(hhi),
      effectiveN,
      concentratedCount,
      barScaleMax,
      treemapLeaves,
      donutSlices,
      SECTOR_TM_W,
      SECTOR_TM_H,
    };
  }, [rawSectorList]);

  const rawTopHoldings: any[] = (analyzerData?.top_holdings || []).slice(0, 8);
  const activeHoldingKey = hoveredHoldingSym ?? pinnedHoldingSym;

  const holdingsAnalytics = useMemo(() => {
    const famTotal = Number(analyzerData?.family_total_value || 0);
    const sumTopVal = rawTopHoldings.reduce((acc, h) => acc + Math.max(0, Number(h.value || 0)), 0);
    const eqTotal = stocksVal > 0 ? stocksVal : sumTopVal;

    const items = rawTopHoldings.map((h, idx) => {
      const value = Math.max(0, Number(h.value || 0));
      const pnl = Number(h.pnl || 0);
      const invested = Math.max(0, value - pnl);
      const returnPct = Number(h.return_pct || 0);
      const aumPct = famTotal > 0 ? (value / famTotal) * 100 : 0;
      const eqPct = eqTotal > 0 ? (value / eqTotal) * 100 : 0;
      const contributionBps = eqPct * returnPct;
      const isConcentrated = eqPct >= 15;
      return {
        rank: idx + 1,
        symbol: String(h.symbol || ''),
        value,
        pnl,
        invested,
        returnPct,
        aumPct,
        eqPct,
        contributionBps,
        isConcentrated,
      };
    });

    const totalValueSum = items.reduce((a, x) => a + x.value, 0);
    const totalPnlSum = items.reduce((a, x) => a + x.pnl, 0);
    const totalInvestedSum = items.reduce((a, x) => a + x.invested, 0);
    const netRoiPct = totalInvestedSum > 0 ? (totalPnlSum / totalInvestedSum) * 100 : 0;
    const top8OfEqPct = eqTotal > 0 ? (totalValueSum / eqTotal) * 100 : 0;
    const top8OfAumPct = famTotal > 0 ? (totalValueSum / famTotal) * 100 : 0;
    const top5OfEqPct = items.slice(0, 5).reduce((a, x) => a + x.eqPct, 0);
    const winnersCount = items.filter(x => x.pnl >= 0).length;
    const maxBarVal = Math.max(...items.map(i => Math.max(i.value, i.invested)), 1);
    const maxAbsBps = Math.max(...items.map(i => Math.abs(i.contributionBps)), 25);
    const barScaleMaxEq = Math.max(25, Math.ceil((Math.max(...items.map(i => i.eqPct), 15) + 4) / 5) * 5);

    return {
      items,
      totalValueSum,
      totalPnlSum,
      netRoiPct,
      top8OfEqPct,
      top8OfAumPct,
      top5OfEqPct,
      winnersCount,
      maxBarVal,
      maxAbsBps,
      barScaleMaxEq,
    };
  }, [rawTopHoldings, analyzerData?.family_total_value, stocksVal]);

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
  const sectorList = analyzerData.sector_breakdown || [];
  const yieldStats = analyzerData.yield_by_asset_class || {};

  // Overview executive synthesis metrics (strictly derived from live analyzerData)
  const runwayMonths = totalSipCommitment > 0 ? cashVal / totalSipCommitment : null;
  const topVault = accounts.length > 0
    ? [...accounts].sort((a: any, b: any) => (b.total_account_value || 0) - (a.total_account_value || 0))[0]
    : null;
  const concentratedSectors = sectorList.filter((s: any) => Number(s.percentage || 0) >= 25);
  const topSector = sectorList[0] || null;
  const secondSector = sectorList[1] || null;
  const leadHolding = topHoldings[0] || null;
  const top5SharePct = topHoldings.slice(0, 5).reduce((sum: number, h: any) => sum + (totalValue > 0 ? ((h.value || 0) / totalValue) * 100 : 0), 0);
  const ltcgHarvestCapacity = accounts.length * 125000;

  return (
    <div className="family-analyzer-container">
      {/* ── Section Navigator Pills ── */}
      <div className="fa-nav-strip">
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'overview' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('overview')}
        >
          <Activity size={14} /> Executive Brief
        </button>
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'allocation' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('allocation')}
        >
          <PieChart size={14} /> Asset Allocation &amp; Drift
        </button>
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'vaults' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('vaults')}
        >
          <ShieldCheck size={14} /> Multi-Vault Family Matrix ({accounts.length})
        </button>
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'sectors' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('sectors')}
        >
          <Layers size={14} /> Sector Exposure &amp; Concentration Matrix
        </button>
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'holdings' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('holdings')}
        >
          <TrendingUp size={14} /> Top Family Holdings ({topHoldings.length})
        </button>
        <button 
          type="button"
          className={`fa-nav-pill ${activeSection === 'sankey' ? 'active' : ''}`}
          onClick={() => handleSectionSelect('sankey')}
        >
          <GitCommit size={14} /> Kinetic Capital Flow
        </button>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
          <SectionHelpButton guideKey={currentAnalyzerGuideKey} label="Guide" />
        </div>
      </div>

      {/* ── SECTION: EXECUTIVE BRIEF OVERVIEW ── */}
      {activeSection === 'overview' && (
        <div className="fa-overview-stack" data-testid="analyzer-overview-section">
          {/* Executive Command Banner */}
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
                  <circle cx="55" cy="55" r="44" fill="none" stroke="var(--border-subtle, rgba(148,163,184,0.22))" strokeWidth="9" />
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

          {/* Executive Pillar Brief Grid — High-Level Summary with Deep-Dive Links */}
          <div className="fa-overview-grid">
            {/* Pillar 1: Asset Mix & Drift */}
            <div className="glass-card fa-overview-card">
              <div className="fa-overview-card-head">
                <div className="fa-overview-title-wrap">
                  <PieChart size={16} color="var(--accent-amber)" />
                  <h3 className="fa-overview-title">Asset Mix &amp; Target Drift</h3>
                </div>
                <span className={`fa-drift-chip ${hasSignificantDrift ? 'drift' : 'aligned'}`}>
                  {hasSignificantDrift ? `Max Drift ${maxDrift}%` : 'Within Band'}
                </span>
              </div>
              <div className="fa-overview-mini-bar" aria-label="Asset mix proportion bar">
                <div style={{ width: `${stocksPct.toFixed(1)}%`, background: 'var(--accent-amber)' }} title={`Equities: ${stocksPct.toFixed(1)}%`} />
                <div style={{ width: `${mfPct.toFixed(1)}%`, background: 'var(--accent-lime)' }} title={`Mutual Funds: ${mfPct.toFixed(1)}%`} />
                <div style={{ width: `${cashPct.toFixed(1)}%`, background: 'var(--accent-cyan)' }} title={`Cash: ${cashPct.toFixed(1)}%`} />
              </div>
              <div className="fa-overview-metrics mono">
                <div>
                  <span className="fa-overview-label">EQUITIES ({stocksPct.toFixed(1)}%)</span>
                  <span className="fa-overview-val">{formatCurrency(stocksVal)}</span>
                </div>
                <div>
                  <span className="fa-overview-label">MUTUAL FUNDS ({mfPct.toFixed(1)}%)</span>
                  <span className="fa-overview-val">{formatCurrency(mfVal)}</span>
                </div>
                <div>
                  <span className="fa-overview-label">LIQUID CASH ({cashPct.toFixed(1)}%)</span>
                  <span className="fa-overview-val">{formatCurrency(cashVal)}</span>
                </div>
              </div>
              <div className="fa-overview-card-foot">
                <span className="fa-overview-footnote">
                  Drift vs target: Eq {equityDrift > 0 ? '+' : ''}{equityDrift}% · MF {mfDrift > 0 ? '+' : ''}{mfDrift}%
                </span>
                <button type="button" className="fa-overview-cta" onClick={() => handleSectionSelect('allocation')}>
                  Allocation &amp; Treemap <ArrowRight size={13} />
                </button>
              </div>
            </div>

            {/* Pillar 2: Multi-Vault Network & Liquidity */}
            <div className="glass-card fa-overview-card">
              <div className="fa-overview-card-head">
                <div className="fa-overview-title-wrap">
                  <ShieldCheck size={16} color="var(--color-accent, #9ba1ff)" />
                  <h3 className="fa-overview-title">Multi-Vault Balance</h3>
                </div>
                <span className="mono fa-vault-share-badge">{accounts.length} Vaults</span>
              </div>
              <div className="fa-overview-metrics mono">
                <div>
                  <span className="fa-overview-label">TOP CONTRIBUTOR</span>
                  <span className="fa-overview-val">
                    {topVault ? `${topVault.label} (${topVault.share_of_family_wealth_pct}%)` : '—'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">SIP LIQUIDITY RUNWAY</span>
                  <span className="fa-overview-val" style={{ color: runwayMonths !== null && runwayMonths < 2 ? 'var(--accent-amber)' : 'var(--profit-green)' }}>
                    {runwayMonths !== null ? `${runwayMonths.toFixed(1)} mo` : 'No active SIP'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">FY LTCG EXEMPT POOL</span>
                  <span className="fa-overview-val">{formatCurrency(ltcgHarvestCapacity)}</span>
                </div>
              </div>
              <div className="fa-overview-card-foot">
                <span className="fa-overview-footnote">
                  ₹1.25L annual LTCG exemption multiplied across {accounts.length} PAN vault{accounts.length === 1 ? '' : 's'}
                </span>
                <button type="button" className="fa-overview-cta" onClick={() => handleSectionSelect('vaults')}>
                  Vault Matrix <ArrowRight size={13} />
                </button>
              </div>
            </div>

            {/* Pillar 3: Sector Concentration Watch */}
            <div className="glass-card fa-overview-card">
              <div className="fa-overview-card-head">
                <div className="fa-overview-title-wrap">
                  <Layers size={16} color="var(--accent-cyan)" />
                  <h3 className="fa-overview-title">Sector Concentration Watch</h3>
                </div>
                <span className={`fa-drift-chip ${concentratedSectors.length > 0 ? 'drift' : 'aligned'}`}>
                  {concentratedSectors.length > 0 ? `${concentratedSectors.length} Above 25%` : 'Balanced'}
                </span>
              </div>
              <div className="fa-overview-metrics mono">
                <div>
                  <span className="fa-overview-label">#1 SECTOR EXPOSURE</span>
                  <span className="fa-overview-val">
                    {topSector ? `${topSector.sector} (${topSector.percentage}%)` : '—'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">#2 SECTOR EXPOSURE</span>
                  <span className="fa-overview-val">
                    {secondSector ? `${secondSector.sector} (${secondSector.percentage}%)` : '—'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">SECTORS TRACKED</span>
                  <span className="fa-overview-val">{sectorList.length}</span>
                </div>
              </div>
              <div className="fa-overview-card-foot">
                <span className="fa-overview-footnote">
                  {topSector ? `${formatCurrency(topSector.value)} deployed in ${topSector.sector}` : 'Direct demat equity sector breakdown'}
                </span>
                <button type="button" className="fa-overview-cta" onClick={() => handleSectionSelect('sectors')}>
                  Sector Exposure <ArrowRight size={13} />
                </button>
              </div>
            </div>

            {/* Pillar 4: Top Equity Leaders & Capital Flow */}
            <div className="glass-card fa-overview-card">
              <div className="fa-overview-card-head">
                <div className="fa-overview-title-wrap">
                  <TrendingUp size={16} color="var(--profit-green)" />
                  <h3 className="fa-overview-title">Leaders &amp; Capital Flow</h3>
                </div>
                <span className="mono fa-vault-share-badge">Top 5: {top5SharePct.toFixed(1)}%</span>
              </div>
              <div className="fa-overview-metrics mono">
                <div>
                  <span className="fa-overview-label">#1 EQUITY HOLDING</span>
                  <span className="fa-overview-val">
                    {leadHolding ? `${leadHolding.symbol} · ${formatCurrency(leadHolding.value)}` : '—'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">LEADER RETURN</span>
                  <span className={`fa-overview-val ${leadHolding ? getPnlClass(leadHolding.return_pct) : ''}`}>
                    {leadHolding ? formatPercent(leadHolding.return_pct) : '—'}
                  </span>
                </div>
                <div>
                  <span className="fa-overview-label">TRACKED LEADERS</span>
                  <span className="fa-overview-val">{topHoldings.length} stocks</span>
                </div>
              </div>
              <div className="fa-overview-card-foot">
                <button type="button" className="fa-overview-cta" onClick={() => handleSectionSelect('holdings')}>
                  Top Holdings <ArrowRight size={13} />
                </button>
                <button type="button" className="fa-overview-cta" onClick={() => handleSectionSelect('sankey')}>
                  Sankey Flow <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Growth Trajectory & 20Y SIP Compounding Model (Overview Only) */}
          {trajectoryData && (
            <GrowthTrajectoryChart data={trajectoryData} />
          )}
        </div>
      )}

      {/* ── SECTION: ASSET ALLOCATION DONUT MATRIX (FULL WIDTH) ── */}
      {activeSection === 'allocation' && (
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
                    <SlidersHorizontal size={12} /> AI Rebalance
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

          {/* ── Family Vault Allocation Treemap (D3) ── */}
          <div className="glass-card" style={{ padding: '24px', width: '100%' }}>
            <div className="fa-card-header-flex" style={{ marginBottom: '16px' }}>
              <div>
                <h3 className="section-title">Family Vault Allocation Treemap</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Tiles sized by market value and shaded by unrealized P&amp;L% across connected family vaults.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div className="fa-view-toggle">
                  <button
                    type="button"
                    className={`fa-view-toggle-btn ${treemapMode === 'vaults' ? 'active' : ''}`}
                    onClick={() => {
                      setTreemapMode('vaults');
                      setHoveredTile(null);
                    }}
                  >
                    <ShieldCheck size={12} />
                    Vaults &amp; Assets
                  </button>
                  <button
                    type="button"
                    className={`fa-view-toggle-btn ${treemapMode === 'holdings' ? 'active' : ''}`}
                    onClick={() => {
                      setTreemapMode('holdings');
                      setHoveredTile(null);
                    }}
                  >
                    <TrendingUp size={12} />
                    Top Holdings
                  </button>
                </div>
              </div>
            </div>

            {/* Color Scale Legend */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', fontSize: '11px', color: 'var(--text-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: 'var(--loss-red, #ef4444)', display: 'inline-block' }} />
                  Loss (&le; -25%)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#334155', display: 'inline-block' }} />
                  Flat (0%)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: 'var(--profit-green, #10b981)', display: 'inline-block' }} />
                  Profit (&ge; +25%)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: 'var(--color-accent, #6366f1)', display: 'inline-block' }} />
                  Cash Reserve
                </span>
              </div>
              <span className="mono" style={{ color: 'var(--text-muted)' }}>
                Hover or focus any tile for details
              </span>
            </div>

            {!treemapLayout ? (
              <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', border: '1px dashed var(--border-subtle)', borderRadius: '10px', fontSize: '13px' }}>
                No {treemapMode === 'vaults' ? 'vault asset allocation' : 'equity holding'} data available to render the treemap.
              </div>
            ) : (
              <div style={{ position: 'relative', width: '100%' }}>
                <svg
                  viewBox={`0 0 ${TREEMAP_WIDTH} ${TREEMAP_HEIGHT}`}
                  role="img"
                  aria-label="Family Vault Allocation Treemap"
                  style={{
                    width: '100%',
                    height: 'auto',
                    display: 'block',
                    borderRadius: '10px',
                    background: 'rgba(15, 23, 42, 0.45)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <defs>
                    {treemapLayout.leaves().map((leaf, idx) => {
                      const tileW = Math.max(0, leaf.x1 - leaf.x0);
                      const tileH = Math.max(0, leaf.y1 - leaf.y0);
                      return (
                        <clipPath key={`clip-${idx}`} id={`fa-treemap-clip-${idx}`}>
                          <rect x={leaf.x0 + 4} y={leaf.y0 + 4} width={Math.max(0, tileW - 8)} height={Math.max(0, tileH - 8)} rx={4} />
                        </clipPath>
                      );
                    })}
                  </defs>

                  {/* Parent Vault Group Frames (when grouped by vault) */}
                  {treemapMode === 'vaults' &&
                    (treemapLayout.children || []).map((group, gIdx) => {
                      const gw = Math.max(0, group.x1 - group.x0);
                      const gh = Math.max(0, group.y1 - group.y0);
                      const groupVal = group.value || 0;
                      const groupWeight = totalValue > 0 ? (groupVal / totalValue) * 100 : 0;
                      return (
                        <g key={`vault-group-${gIdx}`}>
                          <rect
                            x={group.x0}
                            y={group.y0}
                            width={gw}
                            height={gh}
                            rx={8}
                            fill="rgba(255, 255, 255, 0.03)"
                            stroke="rgba(255, 255, 255, 0.14)"
                            strokeWidth={1}
                          />
                          {gw >= 90 && (
                            <text
                              x={group.x0 + 8}
                              y={group.y0 + 16}
                              fill="#e2e8f0"
                              fontSize="11"
                              fontWeight="700"
                              style={{ pointerEvents: 'none', letterSpacing: '0.02em' }}
                            >
                              {group.data.name} ({groupWeight.toFixed(1)}%)
                            </text>
                          )}
                        </g>
                      );
                    })}

                  {/* Leaf Tiles */}
                  {treemapLayout.leaves().map((leaf, idx) => {
                    const tileW = Math.max(0, leaf.x1 - leaf.x0);
                    const tileH = Math.max(0, leaf.y1 - leaf.y0);
                    const tileVal = leaf.value || 0;
                    const weightPct = totalValue > 0 ? (tileVal / totalValue) * 100 : 0;
                    const pnlPct = typeof leaf.data.pnlPct === 'number' ? leaf.data.pnlPct : null;

                    const fillColor = leaf.data.isCash
                      ? 'color-mix(in srgb, var(--color-accent, #6366f1) 48%, #0f172a)'
                      : pnlPct !== null
                        ? pnlColorScale(pnlPct)
                        : '#334155';

                    const strokeColor = leaf.data.isCash
                      ? 'var(--color-accent, #818cf8)'
                      : pnlPct !== null
                        ? pnlPct >= 0
                          ? 'var(--profit-green, #10b981)'
                          : 'var(--loss-red, #ef4444)'
                        : 'rgba(255, 255, 255, 0.2)';

                    const isHovered =
                      hoveredTile?.name === (leaf.data.symbol || leaf.data.name) &&
                      hoveredTile?.value === tileVal;

                    const centerXPct = Math.min(82, Math.max(18, (((leaf.x0 + leaf.x1) / 2) / TREEMAP_WIDTH) * 100));
                    const topYPct = Math.min(72, Math.max(6, (leaf.y0 / TREEMAP_HEIGHT) * 100));

                    const handleActivate = () => {
                      setHoveredTile({
                        name: leaf.data.symbol || leaf.data.name,
                        subtitle: leaf.data.vaultLabel && treemapMode === 'vaults' ? leaf.data.name : leaf.data.vaultLabel,
                        value: tileVal,
                        weightPct,
                        pnlPct,
                        xPct: centerXPct,
                        yPct: topYPct,
                      });
                    };

                    return (
                      <g
                        key={`tile-${idx}-${leaf.data.symbol || leaf.data.name}`}
                        tabIndex={0}
                        role="button"
                        aria-label={`${leaf.data.symbol || leaf.data.name}: ${formatCurrency(tileVal)}, ${weightPct.toFixed(1)}% weight${pnlPct !== null ? `, P&L ${formatPercent(pnlPct)}` : ''}`}
                        style={{ cursor: 'pointer', outline: 'none' }}
                        onMouseEnter={handleActivate}
                        onMouseLeave={() => setHoveredTile(null)}
                        onFocus={handleActivate}
                        onBlur={() => setHoveredTile(null)}
                      >
                        <rect
                          x={leaf.x0}
                          y={leaf.y0}
                          width={tileW}
                          height={tileH}
                          rx={6}
                          fill={fillColor}
                          fillOpacity={isHovered ? 1 : 0.9}
                          stroke={isHovered ? '#f8fafc' : strokeColor}
                          strokeWidth={isHovered ? 2 : 1}
                          style={{ transition: 'fill-opacity 0.15s ease, stroke 0.15s ease' }}
                        />

                        <g clipPath={`url(#fa-treemap-clip-${idx})`} style={{ pointerEvents: 'none' }}>
                          {tileW >= 54 && tileH >= 28 && (
                            <text
                              x={leaf.x0 + 8}
                              y={leaf.y0 + 20}
                              fill="#f8fafc"
                              fontSize={tileW >= 140 ? '13' : '11.5'}
                              fontWeight="800"
                              style={{ textShadow: '0 1px 3px rgba(0, 0, 0, 0.85)' }}
                            >
                              {treemapMode === 'vaults' ? leaf.data.name : (leaf.data.symbol || leaf.data.name)}
                            </text>
                          )}
                          {tileW >= 82 && tileH >= 48 && (
                            <text
                              x={leaf.x0 + 8}
                              y={leaf.y0 + 37}
                              fill="#f1f5f9"
                              fontSize="11"
                              fontWeight="600"
                              className="mono"
                              style={{ textShadow: '0 1px 3px rgba(0, 0, 0, 0.85)' }}
                            >
                              {formatCurrency(tileVal)} · {weightPct.toFixed(1)}%
                            </text>
                          )}
                          {tileW >= 90 && tileH >= 66 && pnlPct !== null && (
                            <text
                              x={leaf.x0 + 8}
                              y={leaf.y0 + 54}
                              fill="#ffffff"
                              fontSize="11"
                              fontWeight="700"
                              className="mono"
                              style={{ textShadow: '0 1px 3px rgba(0, 0, 0, 0.85)' }}
                            >
                              P&amp;L {formatPercent(pnlPct)}
                            </text>
                          )}
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {/* Interactive Hover Tooltip */}
                {hoveredTile && (
                  <div
                    role="tooltip"
                    style={{
                      position: 'absolute',
                      left: `${hoveredTile.xPct}%`,
                      top: `${hoveredTile.yPct}%`,
                      transform: 'translate(-50%, -8px)',
                      pointerEvents: 'none',
                      zIndex: 20,
                      minWidth: '205px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(15, 23, 42, 0.96)',
                      border: '1px solid var(--glass-border-bright, rgba(255,255,255,0.2))',
                      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.45)',
                      color: '#f8fafc',
                      fontSize: '12px'
                    }}
                  >
                    <div style={{ fontWeight: 800, marginBottom: '2px', color: '#ffffff' }}>
                      {hoveredTile.name}
                    </div>
                    {hoveredTile.subtitle && (
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginBottom: '6px' }}>
                        {hoveredTile.subtitle}
                      </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px 12px', fontSize: '11.5px' }}>
                      <span style={{ color: '#94a3b8' }}>Market Value</span>
                      <span className="mono" style={{ fontWeight: 700, color: '#f8fafc' }}>{formatCurrency(hoveredTile.value)}</span>
                      <span style={{ color: '#94a3b8' }}>Weight</span>
                      <span className="mono" style={{ fontWeight: 700, color: '#f8fafc' }}>{hoveredTile.weightPct.toFixed(2)}%</span>
                      <span style={{ color: '#94a3b8' }}>P&amp;L %</span>
                      <span
                        className="mono"
                        style={{
                          fontWeight: 700,
                          color:
                            hoveredTile.pnlPct === null
                              ? 'var(--color-accent, #9ba1ff)'
                              : hoveredTile.pnlPct >= 0
                                ? 'var(--profit-green, #10b981)'
                                : 'var(--loss-red, #ef4444)'
                        }}
                      >
                        {hoveredTile.pnlPct !== null ? formatPercent(hoveredTile.pnlPct) : 'N/A (Cash)'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SECTION: MULTI-VAULT FAMILY CAPITAL MATRIX ── */}
      {activeSection === 'vaults' && (
        <div className="glass-card stat-card-purple" style={{ padding: '24px' }} data-testid="analyzer-vaults-section">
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

      {/* ── SECTION: TOP HOLDINGS & RETURN ATTRIBUTION MATRIX ── */}
      {activeSection === 'holdings' && (
        <div className="fa-sectors-stack" data-testid="analyzer-holdings-section">
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="fa-sectors-header-row">
              <div>
                <h3 className="section-title">Top 8 Equity Holdings Across All Vaults</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Consolidated single-stock conviction, cost-vs-market composition &amp; return attribution across all connected vaults.
                </p>
              </div>
              {onSelectAccountScope && (
                <button
                  type="button"
                  className="fa-overview-cta"
                  onClick={() => onSelectAccountScope('ALL')}
                >
                  Inspect Full Holdings Ledger <ArrowRight size={13} />
                </button>
              )}
            </div>

            {holdingsAnalytics.items.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', border: '1px dashed var(--border-subtle)', borderRadius: '10px' }}>
                No consolidated equity holdings available across connected vaults.
              </div>
            ) : (
              <>
                {/* 4-Card Conviction KPI Strip */}
                <div className="fa-sectors-kpi-strip mono">
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">TOP 8 COMBINED VALUE</span>
                    <strong className="fa-sectors-kpi-val">{formatCurrency(holdingsAnalytics.totalValueSum)}</strong>
                    <span className="fa-sectors-kpi-sub">
                      {holdingsAnalytics.top8OfEqPct.toFixed(1)}% Eq Book · {holdingsAnalytics.top8OfAumPct.toFixed(1)}% AUM
                    </span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">#1 CONVICTION LEADER</span>
                    <strong className="fa-sectors-kpi-val" style={{ color: 'var(--accent-cyan)' }}>
                      {holdingsAnalytics.items[0]?.symbol} ({holdingsAnalytics.items[0]?.eqPct.toFixed(1)}% Eq)
                    </strong>
                    <span className={`fa-sectors-kpi-sub ${getPnlClass(holdingsAnalytics.items[0]?.returnPct || 0)}`}>
                      {formatCurrency(holdingsAnalytics.items[0]?.value || 0)} · {formatPercent(holdingsAnalytics.items[0]?.returnPct || 0)}
                    </span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">TOP-5 PARETO CONCENTRATION</span>
                    <strong className="fa-sectors-kpi-val">{holdingsAnalytics.top5OfEqPct.toFixed(1)}%</strong>
                    <span className="fa-sectors-kpi-sub">Share of direct equity capital</span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">TOP 8 NET P&amp;L ({holdingsAnalytics.winnersCount}/{holdingsAnalytics.items.length} WIN)</span>
                    <strong className={`fa-sectors-kpi-val ${getPnlClass(holdingsAnalytics.totalPnlSum)}`}>
                      {holdingsAnalytics.totalPnlSum >= 0 ? '+' : ''}{formatCurrency(holdingsAnalytics.totalPnlSum)}
                    </strong>
                    <span className={`fa-sectors-kpi-sub ${getPnlClass(holdingsAnalytics.netRoiPct)}`}>
                      {formatPercent(holdingsAnalytics.netRoiPct)} blended return
                    </span>
                  </div>
                </div>

                {/* Dual Visual Charts: Cost-vs-Value Horizontal Bars + Return Attribution Tornado */}
                <div className="fa-sectors-visual-grid">
                  {/* Left: Cost Basis vs Market Value Horizontal Comparison */}
                  <div className="fa-sectors-vis-panel">
                    <div className="fa-sectors-vis-head">
                      <span className="fa-overview-title" style={{ fontSize: '13px' }}>Capital Composition: Cost vs Unrealized Gain</span>
                      <span className="mono" style={{ fontSize: '11px', color: activeHoldingKey ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: activeHoldingKey ? 700 : 500 }}>
                        {(() => {
                          const act = holdingsAnalytics.items.find(i => i.symbol === activeHoldingKey);
                          return act
                            ? `${act.symbol} · MTM ${formatCurrency(act.value)} (Inv ${formatCurrency(act.invested)})`
                            : 'Cost base vs current market value';
                        })()}
                      </span>
                    </div>
                    <svg
                      className="fa-sector-treemap-svg"
                      viewBox="0 0 640 310"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label="Top 8 holdings cost basis versus market value bar chart"
                    >
                      {(() => {
                        const PL = 112;
                        const PR = 88;
                        const PT = 14;
                        const PB = 26;
                        const barW = 640 - PL - PR;
                        const rowH = (310 - PT - PB) / holdingsAnalytics.items.length;

                        return (
                          <>
                            {holdingsAnalytics.items.map((h, i) => {
                              const y = PT + i * rowH;
                              const barH = Math.min(20, rowH * 0.56);
                              const cy = y + (rowH - barH) / 2;
                              const invW = (h.invested / holdingsAnalytics.maxBarVal) * barW;
                              const valW = (h.value / holdingsAnalytics.maxBarVal) * barW;
                              const isSel = activeHoldingKey === h.symbol;
                              const isDim = Boolean(activeHoldingKey && !isSel);
                              const isPos = h.pnl >= 0;

                              return (
                                <g
                                  key={h.symbol}
                                  opacity={isDim ? 0.32 : 1}
                                  style={{ cursor: 'pointer', transition: 'opacity 0.16s ease' }}
                                  onMouseEnter={() => setHoveredHoldingSym(h.symbol)}
                                  onMouseLeave={() => setHoveredHoldingSym(null)}
                                  onClick={() => setPinnedHoldingSym(prev => (prev === h.symbol ? null : h.symbol))}
                                >
                                  <text
                                    x={PL - 8}
                                    y={cy + barH * 0.72}
                                    textAnchor="end"
                                    fill={isSel ? 'var(--accent-cyan)' : 'var(--text-primary)'}
                                    fontSize="11.5"
                                    fontWeight="800"
                                    className="mono"
                                  >
                                    #{h.rank} {h.symbol}
                                  </text>

                                  {/* Full row backdrop */}
                                  <rect
                                    x={PL}
                                    y={cy}
                                    width={barW}
                                    height={barH}
                                    rx={5}
                                    fill="color-mix(in srgb, var(--text-primary) 5%, transparent)"
                                  />

                                  {/* Invested Cost Principal */}
                                  <rect
                                    x={PL}
                                    y={cy}
                                    width={Math.max(2, isPos ? invW : valW)}
                                    height={barH}
                                    rx={4}
                                    fill={isPos ? 'color-mix(in srgb, var(--color-accent, #6366f1) 55%, var(--bg-card))' : 'color-mix(in srgb, var(--loss-red, #ef4444) 65%, transparent)'}
                                  />

                                  {/* Unrealized Profit Extension or Drawdown Band */}
                                  {isPos && valW > invW && (
                                    <rect
                                      x={PL + invW}
                                      y={cy}
                                      width={Math.max(2, valW - invW)}
                                      height={barH}
                                      rx={3}
                                      fill="var(--profit-green, #10b981)"
                                      opacity={0.9}
                                    />
                                  )}
                                  {!isPos && invW > valW && (
                                    <rect
                                      x={PL + valW}
                                      y={cy}
                                      width={Math.max(2, invW - valW)}
                                      height={barH}
                                      rx={3}
                                      fill="color-mix(in srgb, var(--loss-red, #ef4444) 24%, transparent)"
                                      stroke="var(--loss-red, #ef4444)"
                                      strokeDasharray="3 2"
                                      strokeWidth={1}
                                    />
                                  )}

                                  {isSel && (
                                    <rect
                                      x={PL - 1}
                                      y={cy - 1}
                                      width={Math.max(valW, invW) + 2}
                                      height={barH + 2}
                                      rx={5}
                                      fill="none"
                                      stroke="var(--text-primary)"
                                      strokeWidth={1.3}
                                    />
                                  )}

                                  <text
                                    x={PL + Math.max(valW, invW) + 8}
                                    y={cy + barH * 0.72}
                                    fill={isSel ? 'var(--text-primary)' : 'var(--text-secondary)'}
                                    fontSize="11"
                                    fontWeight="700"
                                    className="mono"
                                  >
                                    {formatCurrency(h.value)}
                                  </text>
                                </g>
                              );
                            })}
                            {/* Bottom Legend */}
                            <g transform={`translate(${PL}, ${310 - 10})`} className="mono" fontSize="10" fill="var(--text-muted)">
                              <rect x="0" y="-8" width="10" height="8" rx="2" fill="color-mix(in srgb, var(--color-accent, #6366f1) 55%, var(--bg-card))" />
                              <text x="15" y="-1">Invested Capital</text>
                              <rect x="130" y="-8" width="10" height="8" rx="2" fill="var(--profit-green, #10b981)" />
                              <text x="145" y="-1">Unrealized Gain</text>
                              <rect x="255" y="-8" width="10" height="8" rx="2" fill="color-mix(in srgb, var(--loss-red, #ef4444) 24%, transparent)" stroke="var(--loss-red, #ef4444)" strokeWidth="1" />
                              <text x="270" y="-1">Drawdown vs Cost</text>
                            </g>
                          </>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Right: Return Attribution (bps impact on Equity Book) */}
                  <div className="fa-sectors-vis-panel">
                    <div className="fa-sectors-vis-head">
                      <span className="fa-overview-title" style={{ fontSize: '13px' }}>Return Attribution (bps)</span>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Weight × Return impact
                      </span>
                    </div>
                    <svg
                      className="fa-sector-treemap-svg"
                      viewBox="0 0 420 310"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label="Top 8 holdings return attribution in basis points"
                    >
                      {(() => {
                        const MID_X = 225;
                        const MAX_HALF = 115;
                        const PT = 14;
                        const PB = 26;
                        const sortedAttr = [...holdingsAnalytics.items].sort((a, b) => b.contributionBps - a.contributionBps);
                        const rowH = (310 - PT - PB) / sortedAttr.length;

                        return (
                          <>
                            <line
                              x1={MID_X}
                              y1={PT - 4}
                              x2={MID_X}
                              y2={310 - PB + 4}
                              stroke="var(--border-strong, rgba(148,163,184,0.35))"
                              strokeDasharray="3 3"
                            />
                            {sortedAttr.map((h, i) => {
                              const y = PT + i * rowH;
                              const barH = Math.min(18, rowH * 0.54);
                              const cy = y + (rowH - barH) / 2;
                              const w = Math.max(3, (Math.abs(h.contributionBps) / holdingsAnalytics.maxAbsBps) * MAX_HALF);
                              const isPos = h.contributionBps >= 0;
                              const isSel = activeHoldingKey === h.symbol;
                              const isDim = Boolean(activeHoldingKey && !isSel);
                              const color = isPos ? 'var(--profit-green, #10b981)' : 'var(--loss-red, #ef4444)';

                              return (
                                <g
                                  key={h.symbol}
                                  opacity={isDim ? 0.32 : 1}
                                  style={{ cursor: 'pointer', transition: 'opacity 0.16s ease' }}
                                  onMouseEnter={() => setHoveredHoldingSym(h.symbol)}
                                  onMouseLeave={() => setHoveredHoldingSym(null)}
                                  onClick={() => setPinnedHoldingSym(prev => (prev === h.symbol ? null : h.symbol))}
                                >
                                  <text
                                    x={96}
                                    y={cy + barH * 0.74}
                                    textAnchor="end"
                                    fill={isSel ? 'var(--accent-cyan)' : 'var(--text-primary)'}
                                    fontSize="11"
                                    fontWeight="800"
                                    className="mono"
                                  >
                                    {h.symbol}
                                  </text>
                                  <rect
                                    x={isPos ? MID_X : MID_X - w}
                                    y={cy}
                                    width={w}
                                    height={barH}
                                    rx={4}
                                    fill={color}
                                    opacity={isSel ? 1 : 0.82}
                                  />
                                  <text
                                    x={isPos ? MID_X + w + 6 : MID_X - w - 6}
                                    y={cy + barH * 0.74}
                                    textAnchor={isPos ? 'start' : 'end'}
                                    fill={color}
                                    fontSize="10.5"
                                    fontWeight="700"
                                    className="mono"
                                  >
                                    {h.contributionBps >= 0 ? '+' : ''}{h.contributionBps.toFixed(0)} bps
                                  </text>
                                </g>
                              );
                            })}
                            <text x={MID_X} y={310 - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="10" className="mono">
                              0 bps baseline contribution to direct equity return
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                {/* 8 Ranked Conviction Cards Grid */}
                <div className="fa-sectors-matrix-header">
                  <span className="fa-overview-title" style={{ fontSize: '13.5px' }}>
                    Ranked Conviction Cards &amp; 15% Single-Stock Risk Guardrail
                  </span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Amber tick marks 15% single-stock weight in Equity Book
                  </span>
                </div>
                <div className="fa-holdings-grid">
                  {holdingsAnalytics.items.map(h => {
                    const isFocused = activeHoldingKey === h.symbol;
                    const barPct = Math.min(100, (h.eqPct / holdingsAnalytics.barScaleMaxEq) * 100);
                    const capPct = Math.min(98, (15 / holdingsAnalytics.barScaleMaxEq) * 100);

                    return (
                      <div
                        key={h.symbol}
                        className={`fa-holding-item ${h.isConcentrated ? 'is-concentrated' : ''} ${isFocused ? 'active' : ''}`}
                        onMouseEnter={() => setHoveredHoldingSym(h.symbol)}
                        onMouseLeave={() => setHoveredHoldingSym(null)}
                        onClick={() => setPinnedHoldingSym(prev => (prev === h.symbol ? null : h.symbol))}
                      >
                        <div className="fa-holding-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <span className="mono fa-sector-rank">#{h.rank}</span>
                            <InstrumentLogo symbol={h.symbol} type="equity" size={26} />
                            <div style={{ minWidth: 0 }}>
                              <div className="mono fa-holding-sym">{h.symbol}</div>
                              <div className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                {h.eqPct.toFixed(1)}% Eq · {h.aumPct.toFixed(1)}% AUM
                              </div>
                            </div>
                          </div>
                          <span className={`badge ${getPnlClass(h.returnPct)}`} style={{ fontSize: '11px' }}>
                            {formatPercent(h.returnPct)}
                          </span>
                        </div>

                        <div className="fa-holding-val-row mono">
                          <div>
                            <div className="fa-overview-label">MARKET VALUE</div>
                            <div className="fa-holding-val">{formatCurrency(h.value)}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="fa-overview-label">UNREALIZED P&amp;L</div>
                            <div className={getPnlClass(h.pnl)} style={{ fontSize: '12.5px', fontWeight: 700 }}>
                              {h.pnl >= 0 ? '+' : ''}{formatCurrency(h.pnl)}
                            </div>
                          </div>
                        </div>

                        <div className="fa-progress-bar-bg fa-sector-bar-track">
                          <div
                            className="fa-progress-bar-fill"
                            style={{
                              width: `${barPct}%`,
                              background: h.isConcentrated ? 'var(--accent-amber, #f59e0b)' : 'var(--accent-cyan, #06b6d4)',
                            }}
                          />
                          <div
                            className="fa-sector-cap-marker"
                            style={{ left: `${capPct}%` }}
                            title="15% Single-Stock Concentration Guardrail"
                          />
                        </div>

                        <div className="fa-holding-bottom mono">
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Attribution: <strong style={{ color: h.contributionBps >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                              {h.contributionBps >= 0 ? '+' : ''}{h.contributionBps.toFixed(0)} bps
                            </strong>
                          </span>
                          {h.isConcentrated ? (
                            <span style={{ color: 'var(--accent-amber)', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
                              <AlertTriangle size={11} /> &ge;15% Cap
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>Inv {formatCurrency(h.invested)}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── SECTION: SECTOR DEEP-DIVE RADAR & TREEMAP ── */}
      {activeSection === 'sectors' && (
        <div className="fa-sectors-stack" data-testid="analyzer-sectors-section">
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="fa-sectors-header-row">
              <div>
                <h3 className="section-title">Sector Exposure &amp; Concentration Matrix</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Direct equity concentration audit across NSE sectors · 25% portfolio threshold flags elevated single-sector risk.
                </p>
              </div>
              <button
                type="button"
                className="fa-overview-cta"
                onClick={() => navigate('/mf/allocation')}
              >
                Cross-Check MF Sector Mix <ArrowRight size={13} />
              </button>
            </div>

            {sectorAnalytics.items.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', border: '1px dashed var(--border-subtle)', borderRadius: '10px', marginTop: '16px' }}>
                No direct equity sector breakdown available for the selected vault scope.
              </div>
            ) : (
              <>
                {/* 4-Card Concentration Telemetry Strip */}
                <div className="fa-sectors-kpi-strip mono">
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">DIRECT EQUITY DEPLOYED</span>
                    <strong className="fa-sectors-kpi-val">{formatCurrency(sectorAnalytics.totalEqVal)}</strong>
                    <span className="fa-sectors-kpi-sub">{sectorAnalytics.items.length} active NSE sectors</span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">TOP SECTOR LEAD</span>
                    <strong className="fa-sectors-kpi-val" style={{ color: sectorAnalytics.items[0]?.isConcentrated ? 'var(--accent-amber)' : 'var(--accent-cyan)' }}>
                      {sectorAnalytics.items[0]?.sector} ({sectorAnalytics.items[0]?.aumPct}%)
                    </strong>
                    <span className="fa-sectors-kpi-sub">{sectorAnalytics.items[0]?.eqPct.toFixed(1)}% of direct equity book</span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">TOP-3 PARETO SHARE</span>
                    <strong className="fa-sectors-kpi-val">{sectorAnalytics.top3EqPct.toFixed(1)}%</strong>
                    <span className="fa-sectors-kpi-sub">Effective breadth: {sectorAnalytics.effectiveN.toFixed(1)} sectors</span>
                  </div>
                  <div className="fa-sectors-kpi-tile">
                    <span className="fa-overview-label">CONCENTRATION GUARD (25%)</span>
                    <strong
                      className="fa-sectors-kpi-val"
                      style={{ color: sectorAnalytics.concentratedCount > 0 ? 'var(--accent-amber)' : 'var(--profit-green)' }}
                    >
                      {sectorAnalytics.concentratedCount > 0
                        ? `${sectorAnalytics.concentratedCount} Cap Breach`
                        : 'Well Diversified'}
                    </strong>
                    <span className="fa-sectors-kpi-sub">HHI Index: {sectorAnalytics.hhi.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Dual Interactive Visual Stage: Proportional D3 Treemap + Radial Equity Donut */}
                <div className="fa-sectors-visual-grid">
                  {/* Left: D3 Squarified Sector Treemap */}
                  <div className="fa-sectors-vis-panel">
                    <div className="fa-sectors-vis-head">
                      <span className="fa-overview-title" style={{ fontSize: '13px' }}>Proportional Capital Treemap</span>
                      <span className="mono" style={{ fontSize: '11px', color: activeSectorKey ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: activeSectorKey ? 700 : 500 }}>
                        {(() => {
                          const act = sectorAnalytics.items.find(i => i.sector === activeSectorKey);
                          return act
                            ? `${act.sector} · ${formatCurrency(act.value)} (${act.eqPct.toFixed(1)}% Eq)`
                            : 'Hover or click tile to inspect';
                        })()}
                      </span>
                    </div>
                    <svg
                      className="fa-sector-treemap-svg"
                      viewBox={`0 0 ${sectorAnalytics.SECTOR_TM_W} ${sectorAnalytics.SECTOR_TM_H}`}
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label="Direct equity sector allocation D3 treemap"
                    >
                      {sectorAnalytics.treemapLeaves.map(leaf => {
                        const w = Math.max(0, leaf.x1 - leaf.x0);
                        const h = Math.max(0, leaf.y1 - leaf.y0);
                        const isSelected = activeSectorKey === leaf.sector;
                        const isDimmed = Boolean(activeSectorKey && !isSelected);
                        const showName = w >= 62 && h >= 38;
                        const showPct = w >= 62 && h >= 50;
                        const showFullSub = w >= 145 && h >= 54;
                        const showValue = w >= 98 && h >= 68;
                        const maxChars = Math.max(4, Math.floor((w - 18) / 7.2));
                        const shortLabel = leaf.sector.length > maxChars
                          ? `${leaf.sector.slice(0, Math.max(3, maxChars - 1))}…`
                          : leaf.sector;

                        return (
                          <g
                            key={leaf.sector}
                            opacity={isDimmed ? 0.35 : 1}
                            style={{ cursor: 'pointer', transition: 'opacity 0.16s ease' }}
                            onMouseEnter={() => setHoveredSectorName(leaf.sector)}
                            onMouseLeave={() => setHoveredSectorName(null)}
                            onClick={() => setPinnedSectorName(prev => (prev === leaf.sector ? null : leaf.sector))}
                          >
                            <rect
                              x={leaf.x0}
                              y={leaf.y0}
                              width={w}
                              height={h}
                              rx={8}
                              className="fa-sector-tm-rect"
                              style={{
                                fill: `color-mix(in srgb, ${leaf.color} ${isSelected ? '32%' : '18%'}, var(--bg-card))`,
                                stroke: leaf.color,
                                strokeWidth: isSelected ? 2.2 : 1.1,
                                strokeOpacity: isSelected ? 1 : 0.55,
                              }}
                            />
                            {showName && (
                              <text
                                x={leaf.x0 + 10}
                                y={leaf.y0 + 21}
                                fill="var(--text-primary)"
                                fontSize={w >= 130 ? '12' : '10.5'}
                                fontWeight="800"
                              >
                                {shortLabel}
                              </text>
                            )}
                            {showPct && (
                              <text
                                x={leaf.x0 + 10}
                                y={leaf.y0 + 37}
                                fill={leaf.color}
                                fontSize="10.5"
                                fontWeight="700"
                                className="mono"
                              >
                                {showFullSub ? `${leaf.aumPct}% AUM (${leaf.eqPct.toFixed(1)}% Eq)` : `${leaf.aumPct}%`}
                              </text>
                            )}
                            {showValue && (
                              <text
                                x={leaf.x0 + 10}
                                y={leaf.y0 + h - 11}
                                fill="var(--text-secondary)"
                                fontSize="11"
                                fontWeight="700"
                                className="mono"
                              >
                                {formatCurrency(leaf.value)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Right: Radial Equity Share Donut */}
                  <div className="fa-sectors-vis-panel">
                    <div className="fa-sectors-vis-head">
                      <span className="fa-overview-title" style={{ fontSize: '13px' }}>Equity Mix Ring</span>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        % of Equity Book
                      </span>
                    </div>
                    {(() => {
                      const focusSlice = sectorAnalytics.items.find(s => s.sector === activeSectorKey) || null;
                      return (
                        <div className="fa-sectors-donut-wrap">
                          <div className="fa-sectors-donut-box">
                            <svg width="196" height="196" viewBox="0 0 196 196">
                              <circle
                                cx="98"
                                cy="98"
                                r="80"
                                fill="none"
                                stroke="var(--border-subtle)"
                                strokeWidth="18"
                              />
                              {sectorAnalytics.donutSlices.map(seg => {
                                const isActive = activeSectorKey === seg.sector;
                                return (
                                  <circle
                                    key={seg.sector}
                                    cx="98"
                                    cy="98"
                                    r={seg.r}
                                    fill="none"
                                    stroke={seg.color}
                                    strokeWidth={isActive ? 22 : 18}
                                    strokeDasharray={`${seg.arc} ${seg.c}`}
                                    strokeDashoffset={seg.offset}
                                    opacity={activeSectorKey && !isActive ? 0.3 : 1}
                                    style={{
                                      transform: 'rotate(-90deg)',
                                      transformOrigin: 'center',
                                      cursor: 'pointer',
                                      transition: 'opacity 0.16s ease, stroke-width 0.16s ease',
                                    }}
                                    onMouseEnter={() => setHoveredSectorName(seg.sector)}
                                    onMouseLeave={() => setHoveredSectorName(null)}
                                    onClick={() => setPinnedSectorName(prev => (prev === seg.sector ? null : seg.sector))}
                                  />
                                );
                              })}
                            </svg>
                            <div className="fa-sectors-donut-center">
                              <span className="fa-overview-label" style={{ maxWidth: '126px', textAlign: 'center' }}>
                                {focusSlice ? focusSlice.sector : 'DIRECT EQUITY'}
                              </span>
                              <span className="mono" style={{ fontSize: '15px', fontWeight: 800, color: focusSlice ? focusSlice.color : 'var(--text-primary)' }}>
                                {focusSlice ? `${focusSlice.eqPct.toFixed(1)}% Eq` : formatCurrency(sectorAnalytics.totalEqVal)}
                              </span>
                              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                {focusSlice ? `${formatCurrency(focusSlice.value)} · ${focusSlice.aumPct}%` : `${sectorAnalytics.items.length} sectors`}
                              </span>
                            </div>
                          </div>

                          <div className="fa-sectors-legend-compact">
                            {sectorAnalytics.donutSlices.map(seg => (
                              <button
                                key={seg.sector}
                                type="button"
                                className={`fa-sectors-legend-item ${activeSectorKey === seg.sector ? 'active' : ''}`}
                                onMouseEnter={() => setHoveredSectorName(seg.sector)}
                                onMouseLeave={() => setHoveredSectorName(null)}
                                onClick={() => setPinnedSectorName(prev => (prev === seg.sector ? null : seg.sector))}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                                  <span style={{ width: '9px', height: '9px', borderRadius: '3px', background: seg.color, flexShrink: 0 }} />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seg.sector}</span>
                                </span>
                                <span className="mono" style={{ fontWeight: 700, color: seg.isConcentrated ? 'var(--accent-amber)' : 'var(--text-primary)' }}>
                                  {seg.eqPct.toFixed(1)}%
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Ranked Sector Concentration Matrix with 25% Guardrail Tick */}
                <div className="fa-sectors-matrix-header">
                  <span className="fa-overview-title" style={{ fontSize: '13.5px' }}>
                    Sector Allocation &amp; 25% Cap Guardrail Matrix
                  </span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Dashed vertical line marks 25% single-sector concentration cap
                  </span>
                </div>
                <div className="fa-sectors-grid">
                  {sectorAnalytics.items.map(sec => {
                    const isFocused = activeSectorKey === sec.sector;
                    const barPct = Math.min(100, (sec.aumPct / sectorAnalytics.barScaleMax) * 100);
                    const capLinePct = Math.min(98, (25 / sectorAnalytics.barScaleMax) * 100);
                    return (
                      <div
                        key={sec.sector}
                        className={`fa-sector-card ${sec.isConcentrated ? 'is-concentrated' : ''} ${isFocused ? 'active' : ''}`}
                        onMouseEnter={() => setHoveredSectorName(sec.sector)}
                        onMouseLeave={() => setHoveredSectorName(null)}
                        onClick={() => setPinnedSectorName(prev => (prev === sec.sector ? null : sec.sector))}
                      >
                        <div className="fa-sector-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                            <span className="mono fa-sector-rank">#{sec.rank}</span>
                            <span className="fa-sector-name">{sec.sector}</span>
                          </div>
                          <div className="fa-sector-stats mono">
                            <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>{formatCurrency(sec.value)}</span>
                            <strong style={{ color: sec.color, fontSize: '13px' }}>{sec.aumPct}%</strong>
                          </div>
                        </div>

                        <div className="fa-progress-bar-bg fa-sector-bar-track">
                          <div
                            className="fa-progress-bar-fill"
                            style={{
                              width: `${barPct}%`,
                              background: sec.color,
                            }}
                          />
                          <div
                            className="fa-sector-cap-marker"
                            style={{ left: `${capLinePct}%` }}
                            title="25% Single-Sector Concentration Guardrail"
                          />
                        </div>

                        <div className="fa-sector-card-foot mono">
                          <span>{sec.eqPct.toFixed(1)}% of equity book</span>
                          {sec.isConcentrated ? (
                            <span style={{ color: 'var(--accent-amber)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                              <AlertTriangle size={12} /> Above 25% Cap
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>
                              {Math.max(0, 25 - sec.aumPct).toFixed(1)}% headroom
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Section 6: Kinetic Capital Sankey Flow ── */}
      {activeSection === 'sankey' && (
        <div data-testid="analyzer-sankey-section">
          <CapitalSankeyFlow analyzerData={analyzerData} totalWealth={totalValue} />
        </div>
      )}
    </div>
  );
}
