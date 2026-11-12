import { useState, useEffect, useMemo } from 'react';
import { LoadingState } from '../components/common/StateView';
import { 
  fetchPnlReport, 
  fetchTradebook, 
  fetchLedger, 
  fetchFundBalance, 
  fetchTodayTrades,
  fetchMargins,
  fetchTaxLossHarvesting,
  fetchDividendIncome,
  apiFetch
} from '../utils/api';
import { usePortfolioScope, filterByExecutionFilter } from '../context/PortfolioScopeContext';
import { useQuickTrade } from '../context/QuickTradeContext';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { BrokerLogo } from '../components/BrokerLogo';
import { useTablePagination } from '../hooks/useTablePagination';
import { TablePagination } from '../components/common/TablePagination';
import { 
  Info, 
  RefreshCw, 
  ShieldAlert, 
  Coins, 
  CheckCircle2, 
  Receipt, 
  FileText, 
  BookOpen, 
  Clock, 
  CreditCard, 
  Filter,
  ArrowRight,
  TrendingUp,
  Cpu,
  Shield,
  Zap,
  Users,
  BarChart3,
  Search,
  ShieldCheck,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Download,
  CheckSquare,
  Square,
  FileDown
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { SectionHelpModal, SectionHelpButton } from '../components/common/SectionHelpModal';
import { SECTION_HELP_DATA } from '../content/sectionHelpData';
import './Reports.css';

export function Reports() {
  const {
    scope,
    selectedAccountId,
    accounts,
    setConsolidatedScope,
    setIndividualScope,
    tradeExecutionFilter,
    setTradeExecutionFilter,
  } = usePortfolioScope();

  const [activeTab, setActiveTab] = useState<'pnl' | 'tradebook' | 'ledger' | 'today' | 'funds' | 'harvesting' | 'dividends'>(() => {
    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const qTab = search.get('tab');
      const rTab = search.get('subtab') || search.get('reportTab') || (qTab === 'tax' ? 'harvesting' : null);
      if (rTab && ['pnl', 'tradebook', 'ledger', 'today', 'funds', 'harvesting', 'dividends'].includes(rTab)) {
        return rTab as any;
      }
    }
    return 'pnl';
  });
  
  // Filters
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [segment, setSegment] = useState<string>('ALL');
  
  // Data states
  const [pnlData, setPnlData] = useState<any>(null);
  const [tradebookData, setTradebookData] = useState<any>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [todayTrades, setTodayTrades] = useState<any[]>([]);
  const [fundData, setFundData] = useState<any>(null);
  const [marginsData, setMarginsData] = useState<any[]>([]);
  const [harvestingData, setHarvestingData] = useState<any>(null);
  const [dividendData, setDividendData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Quick Trade execution integration
  const { openQuickTrade } = useQuickTrade();

  // Tax-Loss Harvesting View & Account Filters
  const [harvestViewMode, setHarvestViewMode] = useState<'consolidated' | 'breakup' | 'lots'>('consolidated');
  const [harvestAccountFilter, setHarvestAccountFilter] = useState<string>('ALL');
  const [harvestSearchQuery, setHarvestSearchQuery] = useState<string>('');

  // Tax-Loss Harvesting Terminal Enhancement States
  const [matrixSort, setMatrixSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'harvestable_losses_total',
    direction: 'desc',
  });
  const [lotsSort, setLotsSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'unrealized_loss',
    direction: 'desc',
  });
  const [lotsTermFilter, setLotsTermFilter] = useState<'ALL' | 'SHORT_TERM' | 'LONG_TERM'>('ALL');
  const [lotsMinLossFilter, setLotsMinLossFilter] = useState<number>(0);
  const [lotsDensity, setLotsDensity] = useState<'normal' | 'compact'>('normal');
  const [selectedLotKeys, setSelectedLotKeys] = useState<Set<string>>(new Set());

  // Lot unique key helper
  const getLotKey = (opp: any) => `${opp.account_id || ''}_${opp.symbol || ''}_${opp.qty || 0}_${opp.term || ''}`;

  // CSV Exporter using native browser Blob & Data URI
  const exportLotsToCsv = (lots: any[], filename = 'vaultra_tax_harvesting_lots.csv') => {
    if (!lots || lots.length === 0) return;
    const headers = [
      'Account ID',
      'Account Label',
      'Broker',
      'Symbol',
      'Shares',
      'Avg Price (INR)',
      'Current Price (INR)',
      'Invested Amount (INR)',
      'Current Value (INR)',
      'Unrealized Loss (INR)',
      'Tax Term',
      'Tax Rate (%)',
      'Potential Tax Savings (INR)',
      'Paired Proxy',
      'Proxy Reallocation Reason'
    ];
    const rows = lots.map((l: any) => [
      `"${l.account_id || ''}"`,
      `"${l.account_label || ''}"`,
      `"${l.broker_name || l.broker || ''}"`,
      `"${l.symbol || ''}"`,
      l.qty || 0,
      l.avg_price || 0,
      l.current_price || 0,
      l.invested_amount || 0,
      l.current_value || 0,
      l.unrealized_loss || 0,
      `"${l.term || ''}"`,
      l.tax_rate_pct || 0,
      l.potential_tax_savings || 0,
      `"${l.paired_proxy || ''}"`,
      `"${(l.paired_proxy_reason || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Sorting and Search
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Default dates to current FY
  useEffect(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth(); // 0 = Jan, 3 = Apr
    const startYear = month >= 3 ? year : year - 1;
    const pad = (n: number) => String(n).padStart(2, '0');
    
    setFromDate(`${startYear}-04-01`);
    setToDate(`${year}-${pad(month + 1)}-${pad(today.getDate())}`);
  }, []);

  const loadData = async () => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    setSortConfig(null);
    try {
      if (activeTab === 'pnl') {
        const data = await fetchPnlReport(fromDate, toDate, segment === 'ALL' ? undefined : segment, selectedAccountId);
        setPnlData(data);
      } else if (activeTab === 'tradebook') {
        const data = await fetchTradebook(fromDate, toDate, segment === 'ALL' ? undefined : segment, selectedAccountId);
        setTradebookData(data);
      } else if (activeTab === 'ledger') {
        const data = await fetchLedger(fromDate, toDate, selectedAccountId);
        setLedgerData(data);
      } else if (activeTab === 'today') {
        const [realTrades, paperOrders] = await Promise.all([
          fetchTodayTrades(selectedAccountId),
          apiFetch<any>('/orders?execution_mode=PAPER', {}, []).then((res: any) => (Array.isArray(res) ? res : res?.orders || [])).catch(() => [])
        ]);
        const mappedPaper = (paperOrders || []).map((p: any) => ({
          tradingsymbol: p.symbol || p.tradingsymbol,
          transaction_type: (p.tx_type || p.transaction_type || 'BUY').toUpperCase(),
          quantity: Number(p.qty || p.quantity || 0),
          average_price: Number(p.avg_price || p.price || 0),
          product: p.product || 'MIS [PAPER]',
          exchange_timestamp: p.timestamp,
          account_id: p.account_id || 'PAPER_SIM',
          is_paper: true
        }));
        const mappedReal = (Array.isArray(realTrades) ? realTrades : []).map((r: any) => ({
          ...r,
          is_paper: false
        }));
        setTodayTrades([...mappedReal, ...mappedPaper]);
      } else if (activeTab === 'funds') {
        const [data, marginsRes] = await Promise.all([
          fetchFundBalance(selectedAccountId),
          fetchMargins()
        ]);
        setFundData(data);
        setMarginsData(marginsRes?.margins || []);
      } else if (activeTab === 'harvesting') {
        const data = await fetchTaxLossHarvesting(selectedAccountId);
        setHarvestingData(data);
      } else if (activeTab === 'dividends') {
        const data = await fetchDividendIncome(selectedAccountId);
        setDividendData(data);
      }
    } catch (err) {
      console.warn('Notice loading report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (fromDate && toDate) {
      loadData();
    }
  }, [activeTab, fromDate, toDate, selectedAccountId, segment]);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortData = (data: any[]) => {
    if (!sortConfig || !Array.isArray(data)) return data || [];
    return [...data].sort((a, b) => {
      if (a[sortConfig.key] < b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (a[sortConfig.key] > b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  };

  const renderSortIcon = (key: string) => {
    if (sortConfig?.key === key) {
      return sortConfig.direction === 'asc' ? ' ▲' : ' ▼';
    }
    return '';
  };

  const scrollToWorkspace = () => {
    const el = document.getElementById('reports-workspace');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const pnlList = pnlData?.data || [];
  const totalRealizedPnl = pnlData?.total_realized_pnl || 0;
  const closedCount = pnlList.length;
  const winCount = useMemo(() => pnlList.filter((r: any) => (r.realized_pnl || 0) > 0).length, [pnlList]);
  const winRate = closedCount > 0 ? Math.round((winCount / closedCount) * 100) : 0;
  const buyTurnover = useMemo(() => pnlList.reduce((acc: number, r: any) => acc + (r.buy_value || 0), 0), [pnlList]);
  const sellTurnover = useMemo(() => pnlList.reduce((acc: number, r: any) => acc + (r.sell_value || 0), 0), [pnlList]);

  // Pagination for Realized P&L and Tradebook tables
  const sortedPnlList = useMemo(() => sortData(pnlData?.data || []), [pnlData, sortConfig]);
  const pnlPagination = useTablePagination(sortedPnlList, 10);
  const paginatedPnlList = pnlPagination.paginatedItems;

  const filteredTradebookList = useMemo(() => {
    const list = sortData(tradebookData?.data || []);
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((r: any) => r.tradingsymbol?.toLowerCase().includes(q));
  }, [tradebookData, sortConfig, searchQuery]);
  const tradebookPagination = useTablePagination(filteredTradebookList, 10);
  const paginatedTradebookList = tradebookPagination.paginatedItems;

  const activeTodayTrades = useMemo(() => {
    return filterByExecutionFilter(todayTrades, tradeExecutionFilter);
  }, [todayTrades, tradeExecutionFilter]);

  // Tax Harvesting: Table 1 (Matrix) Sort & Totals
  const matrixByAccount = harvestingData?.summary?.by_account || [];
  const sortedByAccount = useMemo(() => {
    const list = [...matrixByAccount];
    const { key, direction } = matrixSort;
    return list.sort((a: any, b: any) => {
      let valA = a[key];
      let valB = b[key];
      if (typeof valA === 'string') {
        valA = (valA || '').toLowerCase();
        valB = (valB || '').toLowerCase();
        return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      valA = Number(valA || 0);
      valB = Number(valB || 0);
      return direction === 'asc' ? valA - valB : valB - valA;
    });
  }, [matrixByAccount, matrixSort]);

  const matrixTotals = useMemo(() => {
    return matrixByAccount.reduce((acc: any, item: any) => ({
      lots: acc.lots + (item.eligible_lots_count || 0),
      loss: acc.loss + (item.harvestable_losses_total || 0),
      savings: acc.savings + (item.potential_tax_savings || 0),
      baselineTax: acc.baselineTax + (item.current_tax_liability || 0),
      netTax: acc.netTax + (item.net_tax_liability_post_harvest || 0),
    }), { lots: 0, loss: 0, savings: 0, baselineTax: 0, netTax: 0 });
  }, [matrixByAccount]);

  // Tax Harvesting: Table 2 (Lots) Filter, Sort, Pagination & Batch Selection
  const allOpportunities = harvestingData?.opportunities || [];
  const filteredAndSortedOpps = useMemo(() => {
    const list = allOpportunities.filter((opp: any) => {
      const matchesAccount = harvestAccountFilter === 'ALL' || opp.account_id === harvestAccountFilter;
      const matchesQuery = !harvestSearchQuery || 
        opp.symbol.toLowerCase().includes(harvestSearchQuery.toLowerCase()) ||
        (opp.paired_proxy || '').toLowerCase().includes(harvestSearchQuery.toLowerCase()) ||
        (opp.account_label || '').toLowerCase().includes(harvestSearchQuery.toLowerCase()) ||
        (opp.broker_name || '').toLowerCase().includes(harvestSearchQuery.toLowerCase());
      const matchesTerm = lotsTermFilter === 'ALL' || opp.term === lotsTermFilter;
      const matchesMinLoss = (opp.unrealized_loss || 0) >= lotsMinLossFilter;
      return matchesAccount && matchesQuery && matchesTerm && matchesMinLoss;
    });

    const { key, direction } = lotsSort;
    return list.sort((a: any, b: any) => {
      let valA = a[key];
      let valB = b[key];
      if (typeof valA === 'string') {
        valA = (valA || '').toLowerCase();
        valB = (valB || '').toLowerCase();
        return direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      valA = Number(valA || 0);
      valB = Number(valB || 0);
      return direction === 'asc' ? valA - valB : valB - valA;
    });
  }, [allOpportunities, harvestAccountFilter, harvestSearchQuery, lotsTermFilter, lotsMinLossFilter, lotsSort]);

  const lotsPagination = useTablePagination(filteredAndSortedOpps, 10);
  const paginatedLotsList = lotsPagination.paginatedItems;

  const lotsTotals = useMemo(() => {
    return filteredAndSortedOpps.reduce((acc: any, opp: any) => ({
      shares: acc.shares + (opp.qty || 0),
      currentValue: acc.currentValue + (opp.current_value || 0),
      unrealizedLoss: acc.unrealizedLoss + (opp.unrealized_loss || 0),
      savings: acc.savings + (opp.potential_tax_savings || 0),
    }), { shares: 0, currentValue: 0, unrealizedLoss: 0, savings: 0 });
  }, [filteredAndSortedOpps]);

  const selectedLotsArray = useMemo(() => {
    return allOpportunities.filter((o: any) => selectedLotKeys.has(getLotKey(o)));
  }, [allOpportunities, selectedLotKeys]);

  const selectedTotals = useMemo(() => {
    return selectedLotsArray.reduce((acc: any, opp: any) => ({
      count: acc.count + 1,
      loss: acc.loss + (opp.unrealized_loss || 0),
      savings: acc.savings + (opp.potential_tax_savings || 0),
      currentValue: acc.currentValue + (opp.current_value || 0),
    }), { count: 0, loss: 0, savings: 0, currentValue: 0 });
  }, [selectedLotsArray]);

  const isCurrentLotsPageAllSelected = useMemo(() => {
    if (paginatedLotsList.length === 0) return false;
    return paginatedLotsList.every((opp: any) => selectedLotKeys.has(getLotKey(opp)));
  }, [paginatedLotsList, selectedLotKeys]);

  const toggleSelectCurrentLotsPage = () => {
    setSelectedLotKeys(prev => {
      const next = new Set(prev);
      if (isCurrentLotsPageAllSelected) {
        paginatedLotsList.forEach((opp: any) => next.delete(getLotKey(opp)));
      } else {
        paginatedLotsList.forEach((opp: any) => next.add(getLotKey(opp)));
      }
      return next;
    });
  };

  const toggleSelectLot = (opp: any) => {
    const key = getLotKey(opp);
    setSelectedLotKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <main className="reports-page-shell overflow-x-hidden w-full max-w-full">
      {/* Attention: Hero Section */}
      <section className="reports-hero-section">
        <div className="reports-hero-ambient-glow" />
        <div className="reports-hero-container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
            <h1 className="reports-hero-title" style={{ margin: 0 }}>
              Fiscal Reports &amp; Tax Suite
            </h1>
            <SectionHelpButton onClick={() => setIsHelpOpen(true)} label="Reports Guide" />
          </div>

          <div className="reports-hero-actions">
            <button
              type="button"
              className="reports-btn-hero-primary"
              onClick={() => {
                setActiveTab('harvesting');
                scrollToWorkspace();
              }}
            >
              <ShieldAlert size={16} />
              Explore Tax-Loss Harvesting
            </button>

            <button
              type="button"
              className="reports-btn-hero-secondary"
              onClick={() => {
                setActiveTab('pnl');
                scrollToWorkspace();
              }}
            >
              <Receipt size={16} />
              View Realized P&amp;L Ledger
            </button>
          </div>

          <div className="reports-hero-telemetry-bar">
            <div className="reports-telemetry-item">
              <span className="reports-telemetry-label">Realized Fiscal P&amp;L</span>
              <span className="reports-telemetry-value">
                <TrendingUp size={14} color={totalRealizedPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'} />
                {totalRealizedPnl >= 0 ? '+' : ''}₹{totalRealizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
            </div>
            <div className="reports-telemetry-item">
              <span className="reports-telemetry-label">Active Tax Harvest</span>
              <span className="reports-telemetry-value">
                <CheckCircle2 size={14} color="var(--accent-cyan)" />
                Zero Wash-Sale Replacements
              </span>
            </div>
            <div className="reports-telemetry-item">
              <span className="reports-telemetry-label">Dividend Income Studio</span>
              <span className="reports-telemetry-value">
                <Coins size={14} color="var(--accent-amber)" />
                Section 194 TDS Compliance
              </span>
            </div>
            <div className="reports-telemetry-item">
              <span className="reports-telemetry-label">Cross-Broker Audit</span>
              <span className="reports-telemetry-value">
                <Cpu size={14} color="#a855f7" />
                Consolidated Across Vaults
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Interest: Mathematically Gapless Bento Grid (36 Units) */}
      <section className="reports-bento-section">
        <div className="reports-section-header">
          <div>
            <div className="reports-section-badge">BACKOFFICE INTELLIGENCE</div>
            <h2 className="reports-section-title">Fiscal Performance &amp; Tax Matrix</h2>
            <div className="reports-section-desc">
              Gapless multi-dimensional reporting cockpits, tax harvesting opportunities, and audit statements.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Active Fiscal Window: <strong style={{ color: 'var(--profit-green)' }}>{fromDate}</strong> to <strong style={{ color: 'var(--text-primary)' }}>{toDate}</strong>
            </span>
          </div>
        </div>

        <div className="reports-bento-grid">
          {/* Cell 1: Realized P&L & Fiscal Turnover Radar */}
          <div className="reports-bento-card reports-card-radar">
            <div>
              <div className="reports-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <TrendingUp size={14} color="var(--profit-green)" />
                  REALIZED P&amp;L &amp; FISCAL TURNOVER RADAR
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {closedCount} Closed Trades
                </span>
              </div>

              <div className="reports-radar-stats-grid">
                <div style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Realized P&amp;L</div>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: totalRealizedPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {totalRealizedPnl >= 0 ? '+' : ''}₹{totalRealizedPnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                </div>

                <div style={{ padding: '10px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Buy Turnover</div>
                  <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ₹{formatCurrency(buyTurnover)}
                  </div>
                </div>

                <div style={{ padding: '10px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Sell Turnover</div>
                  <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ₹{formatCurrency(sellTurnover)}
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Win Rate</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                    {winRate}%
                  </div>
                </div>
              </div>

              <div className="reports-net-cashflow-banner">
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Net Fiscal Cashflow
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Fully closed trade records verified against NSE exchange tradebook fills.
                  </div>
                </div>
                <div className="mono" style={{ fontSize: '15px', fontWeight: 800, color: totalRealizedPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                  {totalRealizedPnl >= 0 ? '+' : ''}₹{totalRealizedPnl.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Trades: <strong style={{ color: 'var(--text-primary)' }}>{closedCount}</strong> ({winCount}W / {closedCount - winCount}L)
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('pnl'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--profit-green)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Inspect Realized P&amp;L Ledger <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 2: Tax-Loss Harvesting & Capital Gains Budget Scorecard */}
          <div className="reports-bento-card reports-card-harvest">
            <div>
              <div className="reports-bento-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldAlert size={14} color="var(--accent-amber)" />
                  TAX-LOSS HARVESTING BUDGET
                </span>
                <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  Section 70 / 71
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Realized STCG (20%)</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: (harvestingData?.summary?.total_realized_stcg || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    ₹{(harvestingData?.summary?.total_realized_stcg || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Realized LTCG (12.5%)</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: (harvestingData?.summary?.total_realized_ltcg || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    ₹{(harvestingData?.summary?.total_realized_ltcg || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Est. Tax Savings</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--profit-green)' }}>
                    ₹{(harvestingData?.summary?.estimated_tax_savings || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Harvest Opportunities</span>
                  <span className="mono" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                    {(harvestingData?.opportunities || []).length} Candidates
                  </span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Zero Wash-Sale Risk
              </span>
              <button
                type="button"
                onClick={() => { setActiveTab('harvesting'); scrollToWorkspace(); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-amber)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                Launch Tax Harvest Studio <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {/* Cell 3: Dividend Income Studio Quick Trigger */}
          <div
            className="reports-bento-card reports-card-dividends"
            onClick={() => {
              setActiveTab('dividends');
              scrollToWorkspace();
            }}
          >
            <div className="reports-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Coins size={14} color="var(--accent-amber)" />
                DIVIDEND STUDIO
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Yield on Cost &amp; TDS
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Track cash dividend payouts and Section 194 TDS tax receipts.
            </div>
          </div>

          {/* Cell 4: Fund & Margin Balance Quick Trigger */}
          <div
            className="reports-bento-card reports-card-funds"
            onClick={() => {
              setActiveTab('funds');
              scrollToWorkspace();
            }}
          >
            <div className="reports-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CreditCard size={14} color="var(--accent-cyan)" />
                FUND &amp; MARGIN
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Collateral &amp; Cash
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Real-time available margins, ledger cash, and pledged securities.
            </div>
          </div>

          {/* Cell 5: Tradebook History Quick Trigger */}
          <div
            className="reports-bento-card reports-card-tradebook"
            onClick={() => {
              setActiveTab('tradebook');
              scrollToWorkspace();
            }}
          >
            <div className="reports-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={14} color="#a855f7" />
                TRADEBOOK HISTORY
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Exchange Fills
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Audit order execution IDs, timestamps, and statutory contract notes.
            </div>
          </div>

          {/* Cell 6: Account Ledger Quick Trigger */}
          <div
            className="reports-bento-card reports-card-ledger"
            onClick={() => {
              setActiveTab('ledger');
              scrollToWorkspace();
            }}
          >
            <div className="reports-bento-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <BookOpen size={14} color="var(--profit-green)" />
                ACCOUNT LEDGER
              </span>
              <ArrowRight size={12} color="var(--text-muted)" />
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Double-Entry Journal
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Reconcile vouchers, bank transfers, STT charges, and trade settlements.
            </div>
          </div>
        </div>
      </section>

      {/* Desire: Interactive Workspace Section */}
      <section id="reports-workspace" className="reports-workspace-section">
        <div className="reports-workspace-container">
          {/* Sleek Scope Ribbon */}
          <ScopeIndicatorBanner />
          
          {/* Institutional Filter & Control Panel */}
          <div className="reports-filter-panel">
        <div className="filter-field-item">
          <label className="filter-field-label">From:</label>
          <input 
            type="date" 
            value={fromDate} 
            onChange={(e) => setFromDate(e.target.value)}
            className="filter-input-control"
            aria-label="Start date filter"
          />
        </div>

        <div className="filter-field-item">
          <label className="filter-field-label">To:</label>
          <input 
            type="date" 
            value={toDate} 
            onChange={(e) => setToDate(e.target.value)}
            className="filter-input-control"
            aria-label="End date filter"
          />
        </div>

        <div className="filter-field-item">
          <label className="filter-field-label">Vault:</label>
          <select 
            value={selectedAccountId} 
            onChange={(e) => {
              if (e.target.value === 'ALL') {
                setConsolidatedScope();
              } else {
                setIndividualScope(e.target.value);
              }
            }}
            className={`filter-select-control ${scope === 'consolidated' ? 'active-scope' : ''}`}
            aria-label="Filter by vault account"
          >
            <option value="ALL">All Vaults (Consolidated)</option>
            {accounts.map(acc => {
              const aId = acc.id || (acc as any).account_id || acc.userId;
              return (
                <option key={aId} value={aId}>{acc.label} ({acc.broker.toUpperCase()} - {acc.userId})</option>
              );
            })}
          </select>
        </div>

        {(activeTab === 'pnl' || activeTab === 'tradebook') && (
          <div className="filter-field-item">
            <label className="filter-field-label">Segment:</label>
            <select 
              value={segment} 
              onChange={(e) => setSegment(e.target.value)}
              className="filter-select-control"
              aria-label="Filter by market segment"
            >
              <option value="ALL">All Segments</option>
              <option value="EQ">Equity (EQ)</option>
              <option value="FO">Futures &amp; Options (FO)</option>
              <option value="CD">Currency (CD)</option>
              <option value="COM">Commodity (COM)</option>
              <option value="MF">Mutual Funds (MF)</option>
            </select>
          </div>
        )}

        <div className="filter-actions-group">
          <button 
            type="button"
            className="filter-btn filter-btn-primary" 
            onClick={loadData} 
            disabled={loading}
            title="Fetch reports matching current parameters"
          >
            <Filter size={12} /> {loading ? 'Fetching…' : 'Apply Filters'}
          </button>
          <button 
            type="button"
            className="filter-btn filter-btn-secondary" 
            onClick={loadData}
            title="Refresh current report dataset"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {/* Segmented Tab Navigation */}
      <nav className="reports-tab-nav" aria-label="Report Views Navigation">
        {[
          { id: 'pnl', label: 'Realized P&L Report', icon: Receipt },
          { id: 'tradebook', label: 'Tradebook History', icon: FileText },
          { id: 'ledger', label: 'Account Ledger', icon: BookOpen },
          { id: 'today', label: "Today's Trades", icon: Clock },
          { id: 'funds', label: 'Fund & Margin Balance', icon: CreditCard },
          { id: 'dividends', label: 'Dividend Income Studio', icon: Coins },
          { id: 'harvesting', label: 'Tax-Loss Harvesting Studio', icon: ShieldAlert }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`reports-tab-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Tab Body */}
      <div className="tab-content">
        {loading && (
          <div style={{ padding: '40px 0', display: 'flex', justifyContent: 'center' }}>
            <LoadingState title="Fetching backoffice statements…" compact />
          </div>
        )}
        
        {!loading && activeTab === 'pnl' && (
          <div>
            <div className="glass-card reports-pnl-summary-bar" style={{ padding: '24px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>Realized P&L Summary</h3>
                <div className="mono" style={{ 
                  fontSize: '32px', 
                  fontWeight: 800,
                  color: (pnlData?.total_realized_pnl || 0) >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' 
                }}>
                  {(pnlData?.total_realized_pnl || 0) >= 0 ? '+' : ''}₹{(pnlData?.total_realized_pnl || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="reports-realized-pnl-desc" style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'right', maxWidth: 300 }}>
                Realized gains/losses from fully closed trades in FY {fromDate.substring(0, 4)}-{toDate.substring(2, 4)}. Paper gains are shown under Consolidated Assets.
              </div>
            </div>
            
            <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('segment')}>Segment {renderSortIcon('segment')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('buy_qty')}>Buy Qty {renderSortIcon('buy_qty')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('buy_value')}>Buy Value {renderSortIcon('buy_value')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('sell_qty')}>Sell Qty {renderSortIcon('sell_qty')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('sell_value')}>Sell Value {renderSortIcon('sell_value')}</th>
                      <th style={{ padding: '14px 16px', cursor: 'pointer', textAlign: 'right' }} onClick={() => handleSort('realized_pnl')}>Realized P&L {renderSortIcon('realized_pnl')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pnlData?.data && pnlData.data.length > 0 ? paginatedPnlList.map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '14px 16px' }}>{row.exchange}</td>
                        <td style={{ padding: '14px 16px' }}>{row.segment}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.buy_qty}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.buy_value?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.sell_qty}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.sell_value?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }} className={`mono ${row.realized_pnl >= 0 ? 'profit' : 'loss'}`}>
                           {row.realized_pnl >= 0 ? '+' : ''}₹{row.realized_pnl?.toFixed(2)}
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={8} style={{ padding: '40px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                            <Info size={28} color="var(--accent-amber)" />
                            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>No Realized Closed Trades in Date Range</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 480 }}>
                              Realized P&L measures booked profit/loss from sold positions. All your current active holdings are open paper positions. Check <strong>Tradebook</strong> tab for holding acquisition records or <strong>Consolidated Assets</strong> for unrealized portfolio gains.
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Realized P&L Cards */}
              <div className="mobile-cards-view">
                {pnlData?.data && pnlData.data.length > 0 ? paginatedPnlList.map((row: any, i: number) => (
                  <div key={i} className="report-row-compact">
                    <div className="mobile-card-row-top">
                      <div className="mobile-card-symbol-block">
                        <span className="mobile-card-symbol">{row.tradingsymbol}</span>
                        <span className="mobile-card-tag">{row.exchange} · {row.segment}</span>
                      </div>
                      <span className={`mono bold ${row.realized_pnl >= 0 ? 'profit' : 'loss'}`} style={{ fontSize: '14px' }}>
                        {row.realized_pnl >= 0 ? '+' : ''}₹{row.realized_pnl?.toFixed(2)}
                      </span>
                    </div>
                    <div className="mobile-card-metrics-grid">
                      <div>
                        <span className="card-metric-label">Buy Qty &amp; Val</span>
                        <div className="card-metric-value mono">{row.buy_qty} @ ₹{row.buy_value?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Sell Qty &amp; Val</span>
                        <div className="card-metric-value mono">{row.sell_qty} @ ₹{row.sell_value?.toFixed(2)}</div>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    No Realized Closed Trades in Date Range.
                  </div>
                )}
              </div>

              {sortedPnlList.length > 0 && (
                <TablePagination
                  currentPage={pnlPagination.currentPage}
                  totalItems={pnlPagination.totalItems}
                  pageSize={pnlPagination.pageSize}
                  onPageChange={pnlPagination.setCurrentPage}
                  onPageSizeChange={pnlPagination.setPageSize}
                  pageSizeOptions={[10, 25, 50, 100]}
                />
              )}
            </div>
          </div>
        )}

        {!loading && activeTab === 'tradebook' && (
          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <input 
                type="text" 
                placeholder="Search Symbol in Tradebook..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', width: '280px', outline: 'none' }}
              />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Showing {tradebookData?.count || 0} executed trade records</span>
            </div>
            <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('trade_id')}>Trade ID {renderSortIcon('trade_id')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange')}>Exchange {renderSortIcon('exchange')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tx_type')}>Side {renderSortIcon('tx_type')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('price')}>Price {renderSortIcon('price')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('trade_date')}>Trade Date {renderSortIcon('trade_date')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTradebookList.length > 0 ? 
                    paginatedTradebookList.map((row: any, i: number) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '14px 16px', fontSize: '11px', color: 'var(--text-muted)' }} className="mono">{row.trade_id}</td>
                        <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                        <td style={{ padding: '14px 16px' }}>{row.exchange}</td>
                        <td style={{ padding: '14px 16px' }}>
                          <span className={row.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                            {row.tx_type}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px' }} className="mono">{row.quantity}</td>
                        <td style={{ padding: '14px 16px' }} className="mono">₹{row.price?.toFixed(2)}</td>
                        <td style={{ padding: '14px 16px', fontSize: '12px' }}>{row.trade_date}</td>
                        <td style={{ padding: '14px 16px' }}>{row.product}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={8} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No tradebook records found for selected filters.</td></tr>
                    )}
                </tbody>
              </table>
            </div>

            {/* Mobile Tradebook Cards View */}
            <div className="mobile-cards-view">
              {filteredTradebookList.length > 0 ? 
                paginatedTradebookList.map((row: any, i: number) => (
                  <div key={i} className="report-row-compact">
                    <div className="mobile-card-row-top">
                      <div className="mobile-card-symbol-block">
                        <span className="mobile-card-symbol">{row.tradingsymbol}</span>
                        <span className={row.tx_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 800 }}>
                          {row.tx_type}
                        </span>
                        <span className="mobile-card-tag">{row.exchange} · {row.product}</span>
                      </div>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.trade_date}</span>
                    </div>
                    <div className="mobile-card-metrics-grid">
                      <div>
                        <span className="card-metric-label">Executed Qty</span>
                        <div className="card-metric-value mono">{row.quantity}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Execution Price</span>
                        <div className="card-metric-value mono">₹{row.price?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Gross Value</span>
                        <div className="card-metric-value mono">₹{(row.quantity * row.price)?.toFixed(2)}</div>
                      </div>
                      <div>
                        <span className="card-metric-label">Trade ID</span>
                        <div className="card-metric-value mono" style={{ fontSize: '11px', opacity: 0.8 }}>{row.trade_id}</div>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                    No tradebook records found.
                  </div>
                )}
            </div>

            {filteredTradebookList.length > 0 && (
              <TablePagination
                currentPage={tradebookPagination.currentPage}
                totalItems={tradebookPagination.totalItems}
                pageSize={tradebookPagination.pageSize}
                onPageChange={tradebookPagination.setCurrentPage}
                onPageSizeChange={tradebookPagination.setPageSize}
                pageSizeOptions={[10, 25, 50, 100]}
              />
            )}
          </div>
        )}

        {!loading && activeTab === 'ledger' && (() => {
          const rawEntries = ledgerData?.data || [];
          const totalDebit = ledgerData?.total_debit ?? rawEntries.reduce((s: number, r: any) => s + (Number(r.debit) || 0), 0);
          const totalCredit = ledgerData?.total_credit ?? rawEntries.reduce((s: number, r: any) => s + (Number(r.credit) || 0), 0);
          const netSettlement = totalCredit - totalDebit;
          const latestBalance = rawEntries.length > 0 ? (rawEntries[0].balance ?? rawEntries[0].net_balance ?? 0) : 0;
          
          const filteredEntries = rawEntries.filter((row: any) => {
            if (!ledgerSearch) return true;
            const q = ledgerSearch.toLowerCase();
            return (
              (row.particulars || row.remarks || '').toLowerCase().includes(q) ||
              (row.voucher_type || '').toLowerCase().includes(q) ||
              (row.client_id || row.account_id || '').toLowerCase().includes(q) ||
              (row.date || '').toLowerCase().includes(q)
            );
          });

          return (
            <div>
              {/* Executive Ledger Summary Deck */}
              <div className="glass-card" style={{ padding: '20px 24px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', alignItems: 'center' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em' }}>
                    NET SETTLEMENT FLOW
                  </div>
                  <div className="mono" style={{ fontSize: '24px', fontWeight: 800, color: netSettlement >= 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                    {netSettlement >= 0 ? '+' : ''}₹{netSettlement.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Total Inflow minus Outflow
                  </div>
                </div>

                <div>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em' }}>
                    TOTAL CREDITS (INFLOW)
                  </div>
                  <div className="mono profit" style={{ fontSize: '20px', fontWeight: 700 }}>
                    +₹{totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Sales, UPI &amp; Bank Deposits
                  </div>
                </div>

                <div>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em' }}>
                    TOTAL DEBITS (OUTFLOW)
                  </div>
                  <div className="mono loss" style={{ fontSize: '20px', fontWeight: 700 }}>
                    -₹{totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Purchases, AMC &amp; DP Charges
                  </div>
                </div>

                <div>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em' }}>
                    LATEST RUNNING BALANCE
                  </div>
                  <div className="mono" style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    ₹{Number(latestBalance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    As of last posting record
                  </div>
                </div>
              </div>

              {/* Table Card */}
              <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Search & Count Bar */}
                <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    placeholder="Search narration, voucher type, or vault..."
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '12px',
                      width: '280px',
                      maxWidth: '100%',
                      outline: 'none',
                    }}
                  />
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredEntries.length}</strong> of {rawEntries.length} ledger entries
                  </div>
                </div>

                {/* Desktop View */}
                <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '11.5px', fontWeight: 600 }}>
                        <th style={{ padding: '12px 16px' }}>Date</th>
                        <th style={{ padding: '12px 16px' }}>Particulars / Narration</th>
                        <th style={{ padding: '12px 16px' }}>Voucher</th>
                        <th style={{ padding: '12px 16px' }}>Vault</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Debit (₹)</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Credit (₹)</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Balance (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEntries.length > 0 ? filteredEntries.map((row: any, i: number) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }} className="mono">
                            {row.date || row.posting_date}
                          </td>
                          <td style={{ padding: '12px 16px', maxWidth: '380px' }}>
                            <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                              {row.particulars || row.remarks}
                            </div>
                            {row.voucher_no && (
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                {row.voucher_no}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                            <span style={{ 
                              fontSize: '11px', 
                              padding: '2px 7px', 
                              borderRadius: '4px', 
                              background: 'color-mix(in srgb, var(--accent-cyan) 10%, transparent)',
                              border: '1px solid color-mix(in srgb, var(--accent-cyan) 25%, transparent)',
                              color: 'var(--accent-cyan)',
                              fontWeight: 600,
                            }}>
                              {row.voucher_type || 'General'}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                            <span style={{ 
                              fontSize: '11px', 
                              padding: '2px 7px', 
                              borderRadius: '4px', 
                              background: 'color-mix(in srgb, var(--accent-amber) 10%, transparent)',
                              border: '1px solid color-mix(in srgb, var(--accent-amber) 25%, transparent)',
                              color: 'var(--accent-amber)',
                              fontWeight: 700,
                              fontFamily: 'var(--font-mono)',
                            }}>
                              {row.client_id || (row.account_id ? row.account_id.replace('zerodha_', '').toUpperCase() : 'VAULT')}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }} className="mono loss">
                            {Number(row.debit) > 0 ? `₹${Number(row.debit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }} className="mono profit">
                            {Number(row.credit) > 0 ? `₹${Number(row.credit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }} className="mono bold">
                            ₹{Number(row.balance ?? row.net_balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            No ledger debit/credit entries found matching filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Ledger Cards View */}
                <div className="mobile-cards-view" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredEntries.length > 0 ? filteredEntries.map((row: any, i: number) => (
                    <div key={i} className="report-row-compact">
                      <div className="mobile-card-row-top">
                        <div style={{ flex: 1, paddingRight: '8px' }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                            {row.particulars || row.remarks}
                          </div>
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {row.date || row.posting_date}
                            </span>
                            <span style={{ fontSize: '11px', padding: '1px 5px', borderRadius: '3px', background: 'var(--bg-secondary)', color: 'var(--accent-cyan)' }}>
                              {row.voucher_type || 'General'}
                            </span>
                            <span style={{ fontSize: '11px', padding: '1px 5px', borderRadius: '3px', background: 'var(--bg-secondary)', color: 'var(--accent-amber)' }}>
                              {row.client_id || 'VAULT'}
                            </span>
                          </div>
                        </div>
                        <div className="mono" style={{ fontSize: '13px', fontWeight: 800, textAlign: 'right', color: Number(row.credit) > 0 ? 'var(--profit-green)' : 'var(--loss-red)' }}>
                          {Number(row.credit) > 0 ? `+₹${Number(row.credit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-₹${Number(row.debit).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Running Balance:</span>
                        <span className="mono bold" style={{ color: 'var(--text-primary)' }}>
                          ₹{Number(row.balance ?? row.net_balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  )) : (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                      No ledger records found.
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {!loading && activeTab === 'today' && (
          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="var(--accent-cyan)" />
                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {tradeExecutionFilter === 'PAPER' ? "Today's Simulated Paper Trades" : "Today's Executed Broker Trades"}
                </span>
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  ({activeTodayTrades.length} trades)
                </span>
              </div>

              <div className="trade-mode-segmented-toggle" role="group" aria-label="Trade Execution Mode Switcher">
                <button
                  type="button"
                  className={`trade-mode-toggle-btn real ${tradeExecutionFilter === 'REAL' ? 'active' : ''}`}
                  onClick={() => setTradeExecutionFilter('REAL')}
                  title="View verified real broker trade executions"
                >
                  <Shield size={12} />
                  <span>Real Trades</span>
                  <span className="mode-count-pill real">
                    {filterByExecutionFilter(todayTrades, 'REAL').length}
                  </span>
                </button>
                <button
                  type="button"
                  className={`trade-mode-toggle-btn paper ${tradeExecutionFilter === 'PAPER' ? 'active' : ''}`}
                  onClick={() => setTradeExecutionFilter('PAPER')}
                  title="View simulated algorithmic executions"
                >
                  <Zap size={12} />
                  <span>Paper Trades</span>
                  <span className="mode-count-pill paper">
                    {filterByExecutionFilter(todayTrades, 'PAPER').length}
                  </span>
                </button>
              </div>
            </div>

            {tradeExecutionFilter === 'PAPER' && (
              <div className="trade-mode-notice-banner">
                <span>
                  <strong>Paper Simulation View Active:</strong> Showing simulated algorithmic executions only. Real broker trades are isolated.
                </span>
                <button
                  type="button"
                  onClick={() => setTradeExecutionFilter('REAL')}
                >
                  Switch to Real Trades
                </button>
              </div>
            )}

            <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('tradingsymbol')}>Symbol {renderSortIcon('tradingsymbol')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('transaction_type')}>Side {renderSortIcon('transaction_type')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('quantity')}>Qty {renderSortIcon('quantity')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('average_price')}>Price {renderSortIcon('average_price')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('product')}>Product {renderSortIcon('product')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('exchange_timestamp')}>Time {renderSortIcon('exchange_timestamp')}</th>
                    <th style={{ padding: '14px 16px', cursor: 'pointer' }} onClick={() => handleSort('account_id')}>Account {renderSortIcon('account_id')}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeTodayTrades.length > 0 ? sortData(activeTodayTrades).map((row: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '14px 16px' }}><strong>{row.tradingsymbol}</strong></td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={row.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                          {row.transaction_type}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }} className="mono">{row.quantity}</td>
                      <td style={{ padding: '14px 16px' }} className="mono">₹{row.average_price?.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px' }}>{row.product}</td>
                      <td style={{ padding: '14px 16px' }}>{row.exchange_timestamp ? new Date(row.exchange_timestamp).toLocaleTimeString() : '-'}</td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }}>{row.account_id}</td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        {tradeExecutionFilter === 'PAPER'
                          ? 'No paper trades executed today. Run algorithms from Quant Lab to view simulated executions.'
                          : 'No real trades executed today. Real broker market executions will appear here in real-time.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View for Today's Trades */}
            <div className="mobile-cards-view">
              {activeTodayTrades.length > 0 ? sortData(activeTodayTrades).map((row: any, i: number) => (
                <div key={i} className="report-row-compact">
                  <div className="mobile-card-row-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>{row.tradingsymbol}</span>
                      <span className={row.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 800 }}>
                        {row.transaction_type}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      ₹{row.average_price?.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', fontSize: '11px', paddingTop: '6px', borderTop: '1px solid var(--glass-border)' }}>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>QTY</div>
                      <div className="mono" style={{ fontWeight: 700 }}>{row.quantity}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>PRODUCT</div>
                      <div style={{ fontWeight: 600 }}>{row.product}</div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>TIME</div>
                      <div className="mono" style={{ fontSize: '11px' }}>{row.exchange_timestamp ? new Date(row.exchange_timestamp).toLocaleTimeString() : '-'}</div>
                    </div>
                  </div>
                </div>
              )) : (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                  {tradeExecutionFilter === 'PAPER'
                    ? 'No paper trades executed today.'
                    : 'No real trades executed today.'}
                </div>
              )}
            </div>
          </div>
        )}

        {!loading && activeTab === 'funds' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Consolidated Summary Cards */}
            {fundData?.data && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
                {Object.entries(fundData.data).map(([key, val]: [string, any]) => {
                  if (typeof val !== 'number') return null;
                  return (
                    <div key={key} className="glass-card" style={{ padding: '20px 24px' }}>
                      <h4 style={{ color: 'var(--text-muted)', marginBottom: '8px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 1 }}>
                        {key.replace(/_/g, ' ')}
                      </h4>
                      <div className="mono" style={{ fontSize: '22px', fontWeight: 800, color: key.includes('cash') ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                        ₹{val?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Individual Account Margin Breakdowns */}
            {((fundData?.margins && fundData.margins.length > 0) || marginsData.length > 0) && (
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>
                  Broker Account Margins & Collateral
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                  {(fundData?.margins && fundData.margins.length > 0 ? fundData.margins : marginsData).map((m: any, idx: number) => {
                    const cash = m.available_cash ?? m.availableCash ?? 0;
                    const used = m.used_margin ?? m.usedMargin ?? 0;
                    const collateral = m.total_collateral ?? m.totalCollateral ?? 0;

                    return (
                      <div key={idx} className="glass-card" style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BrokerLogo broker={m.broker} size="sm" />
                            <span style={{ fontSize: 15, color: 'var(--text-primary)', fontWeight: 700 }}>Vault</span>
                          </div>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--accent-cyan)', background: 'rgba(0,245,212,0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                            {m.account_id || m.accountId || 'UNKNOWN'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Available Cash</span>
                            <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 800, fontSize: 16 }}>
                              ₹{cash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Used Margin</span>
                            <span className="mono" style={{ fontWeight: 700, fontSize: 14, color: used > 0 ? 'var(--loss-red)' : 'var(--text-primary)' }}>
                              ₹{used.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>Collateral Value</span>
                            <span className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                              ₹{collateral.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && activeTab === 'harvesting' && (() => {
          const summary = harvestingData?.summary;
          const byAccount: any[] = summary?.by_account || [];
          const allOpportunities: any[] = harvestingData?.opportunities || [];

          // Filter opportunities by account and search query
          const filteredOpps = allOpportunities.filter((opp: any) => {
            const matchesAccount = harvestAccountFilter === 'ALL' || opp.account_id === harvestAccountFilter;
            const matchesQuery = !harvestSearchQuery || 
              opp.symbol.toLowerCase().includes(harvestSearchQuery.toLowerCase()) ||
              opp.paired_proxy.toLowerCase().includes(harvestSearchQuery.toLowerCase()) ||
              (opp.account_label || '').toLowerCase().includes(harvestSearchQuery.toLowerCase());
            return matchesAccount && matchesQuery;
          });

          // Active account stats (either consolidated or selected account)
          const activeAccountStats = harvestAccountFilter === 'ALL' ? summary : (
            byAccount.find(a => a.account_id === harvestAccountFilter) || summary
          );

          const potentialSavings = activeAccountStats?.potential_tax_savings ?? 0;
          const harvestableLosses = activeAccountStats?.harvestable_losses_total ?? 0;
          const baselineTax = activeAccountStats?.current_tax_liability ?? 0;
          const netTax = activeAccountStats?.net_tax_liability_post_harvest ?? 0;
          const effectiveTaxPct = (potentialSavings && baselineTax) ? ((potentialSavings / baselineTax) * 100).toFixed(0) : 0;

          // Palette for stacked distribution bar
          const accountColors = ['#10b981', '#00f5d4', '#6366f1', '#f59e0b', '#ec4899', '#8b5cf6'];

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* ── 1. Regulatory Context Banner & Primary Header ──────────────── */}
              <div className="reports-context-banner">
                <div className="context-banner-left">
                  <ShieldAlert size={22} color="var(--accent-amber)" />
                  <div>
                    <div className="context-banner-title">
                      Union Budget FY 2024-25 / 2025-26 Tax-Loss Harvesting Studio
                    </div>
                    <div className="context-banner-badges">
                      <span className="tax-stat-badge stcg">STCG Flat 20% (&lt; 12M)</span>
                      <span className="tax-stat-badge ltcg">LTCG 12.5% (&gt; 12M above ₹1.25L)</span>
                      <span className="tax-stat-badge deadline">ITR Filing Deadline: March 31</span>
                      <span className="tax-stat-badge" style={{ background: 'rgba(99, 102, 241, 0.15)', color: 'var(--color-accent-hi)', border: '1px solid rgba(99, 102, 241, 0.3)' }}>
                        Section 70/71 PAN Segregated
                      </span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="context-banner-count mono">
                    {summary?.accounts_with_losses_count ?? 0} of {summary?.accounts_count ?? 0} Accounts with Loss Lots
                  </span>
                </div>
              </div>

              {/* ── 2. Top In-Studio Controls: View Mode & Account Pills ──────── */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                {/* 3-Way Segmented View Mode Toggle */}
                <div className="harvest-view-selector" role="tablist" aria-label="Tax Harvesting Views">
                  <button
                    type="button"
                    className={`harvest-view-btn ${harvestViewMode === 'consolidated' ? 'active' : ''}`}
                    onClick={() => setHarvestViewMode('consolidated')}
                  >
                    <BarChart3 size={14} />
                    <span>Consolidated Matrix</span>
                  </button>
                  <button
                    type="button"
                    className={`harvest-view-btn ${harvestViewMode === 'breakup' ? 'active' : ''}`}
                    onClick={() => setHarvestViewMode('breakup')}
                  >
                    <Users size={14} />
                    <span>Account Break-Up ({byAccount.length})</span>
                  </button>
                  <button
                    type="button"
                    className={`harvest-view-btn ${harvestViewMode === 'lots' ? 'active' : ''}`}
                    onClick={() => setHarvestViewMode('lots')}
                  >
                    <FileText size={14} />
                    <span>Actionable Lots ({filteredOpps.length})</span>
                  </button>
                </div>

                {/* Account Scope Quick Filter Pills */}
                <div className="harvest-account-pill-strip">
                  <button
                    type="button"
                    className={`harvest-account-pill ${harvestAccountFilter === 'ALL' ? 'active' : ''}`}
                    onClick={() => setHarvestAccountFilter('ALL')}
                  >
                    <span>All Vaults (Consolidated)</span>
                    <span className="pill-badge">{allOpportunities.length}</span>
                  </button>
                  {byAccount.map((acc: any) => (
                    <button
                      key={acc.account_id}
                      type="button"
                      className={`harvest-account-pill ${harvestAccountFilter === acc.account_id ? 'active' : ''}`}
                      onClick={() => setHarvestAccountFilter(acc.account_id)}
                    >
                      <BrokerLogo broker={acc.broker} size="xs" />
                      <span>{acc.account_label}</span>
                      <span className="pill-badge">{acc.eligible_lots_count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* ── 3. 4-Tile Telemetry KPI Strip (Reflecting Active Filter) ──── */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-cell green-border">
                  <span className="kpi-cell-label">
                    {harvestAccountFilter === 'ALL' ? 'Consolidated Potential Tax Saved' : `${activeAccountStats?.account_label} Potential Tax Saved`}
                  </span>
                  <div className="kpi-cell-value profit">
                    +{formatCurrency(potentialSavings)}
                  </div>
                  <span className="kpi-cell-subtext">Direct ITR cash liability offset</span>
                </div>

                <div className="reports-kpi-cell amber-border">
                  <span className="kpi-cell-label">
                    {harvestAccountFilter === 'ALL' ? 'Family Harvestable Loss Pool' : `${activeAccountStats?.account_label} Harvestable Losses`}
                  </span>
                  <div className="kpi-cell-value loss">
                    -{formatCurrency(harvestableLosses)}
                  </div>
                  <span className="kpi-cell-subtext">
                    {activeAccountStats?.eligible_lots_count ?? 0} lots available for tax offset
                  </span>
                </div>

                <div className="reports-kpi-cell">
                  <span className="kpi-cell-label">Baseline Tax Liability</span>
                  <div className="kpi-cell-value">
                    {formatCurrency(baselineTax)}
                  </div>
                  <span className="kpi-cell-subtext">Liability before loss bookings</span>
                </div>

                <div className="reports-kpi-cell accent-border">
                  <span className="kpi-cell-label">Net Post-Harvest Liability</span>
                  <div className="kpi-cell-value accent">
                    {formatCurrency(netTax)}
                  </div>
                  <span className="kpi-cell-subtext" style={{ color: 'var(--profit-green)' }}>
                    Effective liability reduced by {effectiveTaxPct}%
                  </span>
                </div>
              </div>

              {/* ── VIEW 1: Consolidated Overview Matrix ─────────────────────── */}
              {harvestViewMode === 'consolidated' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Visual Stacked Loss Pool Distribution Bar */}
                  {harvestableLosses > 0 && (
                    <div className="harvest-allocation-bar-wrap">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Family Loss Pool Allocation by Account &amp; Taxpayer
                        </span>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Total: {formatCurrency(harvestableLosses)}
                        </span>
                      </div>

                      {/* Stacked Percentage Bar */}
                      <div className="harvest-stacked-bar">
                        {byAccount.map((acc: any, idx: number) => {
                          const pct = acc.percentage_of_total_loss || 0;
                          if (pct <= 0) return null;
                          const color = accountColors[idx % accountColors.length];
                          return (
                            <div
                              key={acc.account_id}
                              className="harvest-stacked-seg"
                              style={{ width: `${pct}%`, background: color }}
                              title={`${acc.account_label} (${acc.account_id}): ${pct}% (-${formatCurrency(acc.harvestable_losses_total)})`}
                            />
                          );
                        })}
                      </div>

                      {/* Account Loss Legends */}
                      <div className="harvest-stacked-legend">
                        {byAccount.map((acc: any, idx: number) => {
                          const pct = acc.percentage_of_total_loss || 0;
                          if (pct <= 0) return null;
                          const color = accountColors[idx % accountColors.length];
                          return (
                            <div key={acc.account_id} className="harvest-legend-item">
                              <span className="harvest-legend-dot" style={{ background: color }} />
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{acc.account_label}:</span>
                              <span className="mono bold">{pct}%</span>
                              <span className="mono" style={{ color: 'var(--loss-red)' }}>(-{formatCurrency(acc.harvestable_losses_total)})</span>
                              <span className="dot-sep">·</span>
                              <span className="mono" style={{ color: 'var(--profit-green)' }}>Tax Saved: +{formatCurrency(acc.potential_tax_savings)}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Consolidated Multi-Account Comparison Table */}
                  <div className="glass-card" style={{ padding: '24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                          Multi-Account Tax Loss Consolidation Matrix
                        </h3>
                        <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                          Side-by-side assessment across all 5 configured family accounts under Section 70/71 rules.
                        </p>
                      </div>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px' }}>
                        {byAccount.length} Accounts Monitored
                      </span>
                    </div>

                    <div className="harvest-matrix-table-wrap">
                      <table className="harvest-matrix-table">
                        <thead>
                          <tr>
                            <th 
                              className="sortable-th"
                              onClick={() => setMatrixSort(prev => ({ key: 'account_label', direction: prev.key === 'account_label' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content">
                                <span>Account / Owner</span>
                                {matrixSort.key === 'account_label' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              onClick={() => setMatrixSort(prev => ({ key: 'broker_name', direction: prev.key === 'broker_name' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content">
                                <span>Broker Platform</span>
                                {matrixSort.key === 'broker_name' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'center' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'eligible_lots_count', direction: prev.key === 'eligible_lots_count' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content center">
                                <span>Loss Lots</span>
                                {matrixSort.key === 'eligible_lots_count' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'right' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'harvestable_losses_total', direction: prev.key === 'harvestable_losses_total' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content right">
                                <span>Harvestable Loss</span>
                                {matrixSort.key === 'harvestable_losses_total' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'right' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'potential_tax_savings', direction: prev.key === 'potential_tax_savings' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content right">
                                <span>Potential Savings</span>
                                {matrixSort.key === 'potential_tax_savings' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'right' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'current_tax_liability', direction: prev.key === 'current_tax_liability' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content right">
                                <span>Baseline Tax</span>
                                {matrixSort.key === 'current_tax_liability' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'right' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'net_tax_liability_post_harvest', direction: prev.key === 'net_tax_liability_post_harvest' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content right">
                                <span>Post-Harvest Tax</span>
                                {matrixSort.key === 'net_tax_liability_post_harvest' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th 
                              className="sortable-th"
                              style={{ textAlign: 'center' }}
                              onClick={() => setMatrixSort(prev => ({ key: 'percentage_of_total_loss', direction: prev.key === 'percentage_of_total_loss' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                            >
                              <div className="th-content center">
                                <span>Pool Share</span>
                                {matrixSort.key === 'percentage_of_total_loss' ? (
                                  matrixSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                ) : (
                                  <ArrowUpDown size={11} className="sort-icon-muted" />
                                )}
                              </div>
                            </th>
                            <th style={{ textAlign: 'center' }}>Status</th>
                            <th style={{ textAlign: 'center' }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedByAccount.map((acc: any) => (
                            <tr key={acc.account_id}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <BrokerLogo broker={acc.broker} size="sm" />
                                  <div>
                                    <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '13.5px' }}>
                                      {acc.account_label}
                                    </div>
                                    <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                      {acc.account_id}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                  {acc.broker_name}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className="mono bold" style={{ 
                                  fontSize: '12px',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  background: acc.eligible_lots_count > 0 ? 'rgba(244, 63, 94, 0.12)' : 'rgba(255, 255, 255, 0.05)',
                                  color: acc.eligible_lots_count > 0 ? 'var(--loss-red)' : 'var(--text-muted)'
                                }}>
                                  {acc.eligible_lots_count} lots
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span className="mono bold" style={{ color: acc.harvestable_losses_total > 0 ? 'var(--loss-red)' : 'var(--text-muted)' }}>
                                  {acc.harvestable_losses_total > 0 ? `-${formatCurrency(acc.harvestable_losses_total)}` : '₹0.00'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span className="mono bold" style={{ color: acc.potential_tax_savings > 0 ? 'var(--profit-green)' : 'var(--text-muted)' }}>
                                  {acc.potential_tax_savings > 0 ? `+${formatCurrency(acc.potential_tax_savings)}` : '₹0.00'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }} className="mono">
                                {formatCurrency(acc.current_tax_liability)}
                              </td>
                              <td className="mono bold" style={{ textAlign: 'right', color: 'var(--accent-cyan)' }}>
                                {formatCurrency(acc.net_tax_liability_post_harvest)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div className="harvest-pool-cell-wrap">
                                  <span className="mono bold" style={{ fontSize: '12px' }}>
                                    {acc.percentage_of_total_loss}%
                                  </span>
                                  <div className="harvest-pool-gauge-track" title={`${acc.percentage_of_total_loss}% of family loss pool`}>
                                    <div 
                                      className="harvest-pool-gauge-bar" 
                                      style={{ 
                                        width: `${Math.min(100, Math.max(0, acc.percentage_of_total_loss || 0))}%`,
                                        background: accountColors[byAccount.findIndex((a: any) => a.account_id === acc.account_id) % accountColors.length] || 'var(--accent-cyan)'
                                      }} 
                                    />
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className={`harvest-status-pill ${acc.eligible_lots_count > 0 ? 'active' : 'clean'}`}>
                                  {acc.eligible_lots_count > 0 ? 'Offset Available' : 'No Losses'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'inline-flex', gap: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '4px 10px', fontSize: '11px' }}
                                    onClick={() => {
                                      setHarvestAccountFilter(acc.account_id);
                                      setHarvestViewMode('lots');
                                    }}
                                    title={`View loss lots for ${acc.account_label}`}
                                  >
                                    Lots <ArrowRight size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ padding: '4px 8px', fontSize: '11px' }}
                                    onClick={() => setIndividualScope(acc.account_id)}
                                    title="Isolate global workspace scope to this account"
                                  >
                                    Focus Scope
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="harvest-matrix-tfoot-row">
                            <td>
                              <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '12.5px' }}>
                                TOTAL ({sortedByAccount.length} Accounts)
                              </div>
                            </td>
                            <td>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>All Configured</span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className="mono bold" style={{ 
                                fontSize: '12px',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                background: matrixTotals.lots > 0 ? 'rgba(244, 63, 94, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                                color: matrixTotals.lots > 0 ? 'var(--loss-red)' : 'var(--text-muted)'
                              }}>
                                {matrixTotals.lots} lots
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <span className="mono bold" style={{ color: matrixTotals.loss > 0 ? 'var(--loss-red)' : 'var(--text-muted)' }}>
                                {matrixTotals.loss > 0 ? `-${formatCurrency(matrixTotals.loss)}` : '₹0.00'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <span className="mono bold" style={{ color: matrixTotals.savings > 0 ? 'var(--profit-green)' : 'var(--text-muted)' }}>
                                {matrixTotals.savings > 0 ? `+${formatCurrency(matrixTotals.savings)}` : '₹0.00'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }} className="mono">
                              {formatCurrency(matrixTotals.baselineTax)}
                            </td>
                            <td className="mono bold" style={{ textAlign: 'right', color: 'var(--accent-cyan)' }}>
                              {formatCurrency(matrixTotals.netTax)}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className="mono bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                                100%
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span className="harvest-status-pill active" style={{ fontSize: '10.5px' }}>
                                Consolidated
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                onClick={() => exportLotsToCsv(allOpportunities, 'vaultra_consolidated_harvest_matrix.csv')}
                                title="Export full consolidated portfolio loss lots to CSV"
                              >
                                <FileDown size={11} /> CSV
                              </button>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Statutory ITR Guidance & Wash-Sale Principles */}
                  <div className="harvest-statutory-callout">
                    <ShieldCheck size={24} className="callout-icon" />
                    <div className="harvest-statutory-text">
                      <strong>Statutory Income Tax Rules (Section 70 &amp; 71 Set-Off Compliance):</strong>
                      <br />
                      Under the Indian Income Tax Act, capital loss set-offs apply <em>strictly on a per-PAN (Individual Assessment) basis</em>. Losses incurred in one family member's account cannot legally offset the taxable gains of another individual unless assessed as a recognized Hindu Undivided Family (HUF) or corporate entity. 
                      <br />
                      <strong>Short-Term Capital Losses (STCL):</strong> Can offset both Short-Term Capital Gains (STCG @ 20%) and Long-Term Capital Gains (LTCG @ 12.5%).
                      <br />
                      <strong>Long-Term Capital Losses (LTCL):</strong> Can exclusively offset LTCG (12.5%). Any unadjusted loss can be carried forward for up to 8 assessment years provided the ITR is filed before the statutory due date.
                    </div>
                  </div>
                </div>
              )}

              {/* ── VIEW 2: Account-by-Account Dedicated Break-Up Cards ───────── */}
              {harvestViewMode === 'breakup' && (
                <div className="harvest-account-grid">
                  {byAccount.map((acc: any, idx: number) => {
                    const accLots = allOpportunities.filter((o: any) => o.account_id === acc.account_id);
                    const color = accountColors[idx % accountColors.length];

                    return (
                      <div key={acc.account_id} className="harvest-account-card">
                        <div className="harvest-card-top-bar" style={{ background: color }} />

                        <div>
                          {/* Card Header */}
                          <div className="harvest-account-card-header">
                            <div className="harvest-account-info">
                              <BrokerLogo broker={acc.broker} size="md" />
                              <div className="harvest-account-name-group">
                                <span className="harvest-account-title">{acc.account_label}</span>
                                <span className="harvest-account-sub">
                                  <span className="mono">{acc.account_id}</span>
                                  <span className="dot-sep">·</span>
                                  <span>{acc.broker_name}</span>
                                </span>
                              </div>
                            </div>
                            <span className={`harvest-status-pill ${acc.eligible_lots_count > 0 ? 'active' : 'clean'}`}>
                              {acc.eligible_lots_count > 0 ? `${acc.eligible_lots_count} Loss Lots` : 'Clean Portfolio'}
                            </span>
                          </div>

                          {/* 3-Tile Mini Stats Row */}
                          <div className="harvest-card-stats-row">
                            <div className="harvest-stat-mini">
                              <span className="harvest-stat-mini-label">Harvest Loss</span>
                              <span className="harvest-stat-mini-val mono" style={{ color: acc.harvestable_losses_total > 0 ? 'var(--loss-red)' : 'var(--text-muted)' }}>
                                {acc.harvestable_losses_total > 0 ? `-${formatCurrency(acc.harvestable_losses_total)}` : '₹0'}
                              </span>
                            </div>
                            <div className="harvest-stat-mini">
                              <span className="harvest-stat-mini-label">Tax Saved</span>
                              <span className="harvest-stat-mini-val mono" style={{ color: acc.potential_tax_savings > 0 ? 'var(--profit-green)' : 'var(--text-muted)' }}>
                                {acc.potential_tax_savings > 0 ? `+${formatCurrency(acc.potential_tax_savings)}` : '₹0'}
                              </span>
                            </div>
                            <div className="harvest-stat-mini">
                              <span className="harvest-stat-mini-label">Pool Share</span>
                              <span className="harvest-stat-mini-val mono bold">
                                {acc.percentage_of_total_loss}%
                              </span>
                            </div>
                          </div>

                          {/* Top Lots Preview in this Account */}
                          <div className="harvest-card-lots-preview">
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              {accLots.length > 0 ? `Actionable Holdings (${accLots.length})` : 'Holdings Status'}
                            </span>

                            {accLots.length === 0 ? (
                              <div style={{ padding: '16px 12px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
                                All positions in this account are currently in unrealized gain territory.
                              </div>
                            ) : (
                              accLots.slice(0, 3).map((lot: any) => (
                                <div key={lot.symbol} className="harvest-mini-lot-item">
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{lot.symbol}</span>
                                    <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>({lot.qty} sh)</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span className="mono bold" style={{ color: 'var(--loss-red)', fontSize: '11.5px' }}>
                                      -{formatCurrency(lot.unrealized_loss)}
                                    </span>
                                    <button
                                      type="button"
                                      className="btn-harvest-deploy"
                                      style={{ padding: '2px 6px', fontSize: '10px' }}
                                      onClick={() => openQuickTrade({
                                        symbol: lot.symbol,
                                        initialTxType: 'SELL',
                                        initialPrice: lot.current_price,
                                        initialQuantity: lot.qty
                                      })}
                                      title={`Deploy tax-harvest sell order for ${lot.symbol}`}
                                    >
                                      Sell
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="harvest-card-footer">
                          {accLots.length > 0 ? (
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ padding: '6px 14px', fontSize: '11.5px', width: '100%', justifyContent: 'center' }}
                              onClick={() => {
                                setHarvestAccountFilter(acc.account_id);
                                setHarvestViewMode('lots');
                              }}
                            >
                              Inspect All {accLots.length} Loss Lots <ArrowRight size={12} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '6px 14px', fontSize: '11.5px', width: '100%', justifyContent: 'center' }}
                              onClick={() => setIndividualScope(acc.account_id)}
                            >
                              Focus Account Scope
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── VIEW 3: All Actionable Lots Ledger ───────────────────────── */}
              {harvestViewMode === 'lots' && (
                <div className="glass-card" style={{ padding: '24px', position: 'relative' }}>
                  {/* Table Control Bar: Search + Account Info */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                        Actionable Loss Lots &amp; Paired Wash-Sale Switches
                      </h3>
                      <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                        Liquidate eligible loss lots to generate immediate tax deduction, then reallocate into the suggested paired proxy to preserve market beta.
                      </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '5px 10px', borderRadius: '6px' }}>
                        {filteredAndSortedOpps.length} actionable lots ({allOpportunities.length} total)
                      </span>
                    </div>
                  </div>

                  {/* Terminal-Grade Filter Toolbar */}
                  <div className="harvest-terminal-toolbar">
                    {/* Search box */}
                    <div className="harvest-search-box">
                      <Search size={13} className="harvest-search-icon" />
                      <input
                        type="text"
                        placeholder="Search ticker, proxy, account, broker..."
                        value={harvestSearchQuery}
                        onChange={(e) => setHarvestSearchQuery(e.target.value)}
                        className="harvest-search-input mono"
                      />
                      {harvestSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setHarvestSearchQuery('')}
                          className="harvest-search-clear"
                          title="Clear search"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    {/* Term Filters */}
                    <div className="harvest-filter-group">
                      <span className="harvest-filter-label">Term:</span>
                      <div className="harvest-filter-pills">
                        <button
                          type="button"
                          className={`harvest-filter-pill ${lotsTermFilter === 'ALL' ? 'active' : ''}`}
                          onClick={() => setLotsTermFilter('ALL')}
                        >
                          All Lots
                        </button>
                        <button
                          type="button"
                          className={`harvest-filter-pill ${lotsTermFilter === 'SHORT_TERM' ? 'active' : ''}`}
                          onClick={() => setLotsTermFilter('SHORT_TERM')}
                        >
                          STCG 20% (&lt; 12M)
                        </button>
                        <button
                          type="button"
                          className={`harvest-filter-pill ${lotsTermFilter === 'LONG_TERM' ? 'active' : ''}`}
                          onClick={() => setLotsTermFilter('LONG_TERM')}
                        >
                          LTCG 12.5% (≥ 12M)
                        </button>
                      </div>
                    </div>

                    {/* Min Loss Filter */}
                    <div className="harvest-filter-group">
                      <span className="harvest-filter-label">Min Loss:</span>
                      <div className="harvest-filter-pills">
                        {[
                          { label: 'Any', value: 0 },
                          { label: '> ₹5k', value: 5000 },
                          { label: '> ₹10k', value: 10000 },
                          { label: '> ₹25k', value: 25000 },
                        ].map(f => (
                          <button
                            key={f.value}
                            type="button"
                            className={`harvest-filter-pill ${lotsMinLossFilter === f.value ? 'active' : ''}`}
                            onClick={() => setLotsMinLossFilter(f.value)}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Right: Density & Export */}
                    <div className="harvest-toolbar-right">
                      <div className="harvest-density-toggle">
                        <button
                          type="button"
                          className={`density-btn ${lotsDensity === 'normal' ? 'active' : ''}`}
                          onClick={() => setLotsDensity('normal')}
                          title="Normal spacious layout"
                        >
                          Normal
                        </button>
                        <button
                          type="button"
                          className={`density-btn ${lotsDensity === 'compact' ? 'active' : ''}`}
                          onClick={() => setLotsDensity('compact')}
                          title="Compact high-density matrix"
                        >
                          Compact
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn-secondary harvest-export-btn"
                        onClick={() => exportLotsToCsv(filteredAndSortedOpps, 'vaultra_harvestable_lots.csv')}
                        title="Export filtered lots to CSV"
                      >
                        <Download size={12} />
                        <span>Export CSV ({filteredAndSortedOpps.length})</span>
                      </button>
                    </div>
                  </div>

                  {filteredAndSortedOpps.length === 0 ? (
                    <div style={{ padding: '40px 20px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.04)', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.15)', margin: '12px 0' }}>
                      <CheckCircle2 size={36} color="var(--profit-green)" style={{ margin: '0 auto 12px' }} />
                      <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px', fontSize: '15px' }}>Zero Harvestable Loss Lots in Selected Scope</h4>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', maxWidth: '520px', margin: '0 auto', lineHeight: 1.5 }}>
                        All active equity holdings matching this query or filter are trading at unrealized gains or filtered out. Adjust search or filters above.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Desktop Table View */}
                      <div className="table-responsive desktop-table-view" style={{ marginTop: '12px' }}>
                        <table className={`harvest-lots-table ${lotsDensity === 'compact' ? 'compact-mode' : ''}`}>
                          <thead>
                            <tr>
                              <th style={{ width: '38px', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  className="harvest-checkbox-btn"
                                  onClick={toggleSelectCurrentLotsPage}
                                  title={isCurrentLotsPageAllSelected ? "Deselect all on this page" : "Select all on this page"}
                                >
                                  {isCurrentLotsPageAllSelected ? (
                                    <CheckSquare size={15} color="var(--accent-cyan)" />
                                  ) : (
                                    <Square size={15} color="var(--text-muted)" />
                                  )}
                                </button>
                              </th>
                              <th 
                                className="sortable-th"
                                onClick={() => setLotsSort(prev => ({ key: 'symbol', direction: prev.key === 'symbol' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content">
                                  <span>Holding &amp; Vault</span>
                                  {lotsSort.key === 'symbol' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'right' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'qty', direction: prev.key === 'qty' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content right">
                                  <span>Shares</span>
                                  {lotsSort.key === 'qty' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'right' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'current_price', direction: prev.key === 'current_price' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content right">
                                  <span>Avg / LTP</span>
                                  {lotsSort.key === 'current_price' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'right' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'current_value', direction: prev.key === 'current_value' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content right">
                                  <span>Current Value</span>
                                  {lotsSort.key === 'current_value' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'right' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'unrealized_loss', direction: prev.key === 'unrealized_loss' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content right">
                                  <span>Unrealized Loss</span>
                                  {lotsSort.key === 'unrealized_loss' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'center' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'term', direction: prev.key === 'term' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content center">
                                  <span>Tax Category</span>
                                  {lotsSort.key === 'term' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th 
                                className="sortable-th" 
                                style={{ textAlign: 'right' }} 
                                onClick={() => setLotsSort(prev => ({ key: 'potential_tax_savings', direction: prev.key === 'potential_tax_savings' && prev.direction === 'asc' ? 'desc' : 'asc' }))}
                              >
                                <div className="th-content right">
                                  <span>Potential Savings</span>
                                  {lotsSort.key === 'potential_tax_savings' ? (
                                    lotsSort.direction === 'asc' ? <ChevronUp size={12} className="sort-icon-active" /> : <ChevronDown size={12} className="sort-icon-active" />
                                  ) : (
                                    <ArrowUpDown size={11} className="sort-icon-muted" />
                                  )}
                                </div>
                              </th>
                              <th>Paired Wash-Sale Proxy</th>
                              <th style={{ textAlign: 'center' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedLotsList.map((opp: any) => {
                              const lossPct = opp.invested_amount > 0 ? ((opp.unrealized_loss / opp.invested_amount) * 100).toFixed(1) : '0.0';
                              const key = getLotKey(opp);
                              const isSelected = selectedLotKeys.has(key);

                              return (
                                <tr key={key} className={isSelected ? 'row-selected' : ''}>
                                  {/* Selection Checkbox */}
                                  <td style={{ textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      className="harvest-checkbox-btn"
                                      onClick={() => toggleSelectLot(opp)}
                                      title={isSelected ? "Deselect this lot" : "Select this lot for batch action"}
                                    >
                                      {isSelected ? (
                                        <CheckSquare size={15} color="var(--accent-cyan)" />
                                      ) : (
                                        <Square size={15} color="var(--text-muted)" />
                                      )}
                                    </button>
                                  </td>

                                  {/* Holding & Account Details */}
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span className="mono bold" style={{ color: 'var(--text-primary)', fontSize: lotsDensity === 'compact' ? '13px' : '14px' }}>
                                          {opp.symbol}
                                        </span>
                                        <BrokerLogo broker={opp.broker} size="xs" />
                                        <span style={{ 
                                          fontSize: '10.5px', 
                                          fontWeight: 700,
                                          background: 'rgba(99, 102, 241, 0.15)', 
                                          color: 'var(--color-accent-hi)', 
                                          padding: '1px 6px', 
                                          borderRadius: '4px' 
                                        }}>
                                          {opp.account_label || opp.account_id}
                                        </span>
                                      </div>
                                      <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                        {opp.account_id} · {opp.broker_name}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Shares */}
                                  <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                                    {opp.qty.toLocaleString()}
                                  </td>

                                  {/* Avg Price / LTP */}
                                  <td className="mono" style={{ textAlign: 'right' }}>
                                    <div style={{ fontWeight: 600 }}>{formatCurrency(opp.current_price)}</div>
                                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                      avg {formatCurrency(opp.avg_price)}
                                    </div>
                                  </td>

                                  {/* Current Value */}
                                  <td className="mono" style={{ textAlign: 'right' }}>
                                    {formatCurrency(opp.current_value)}
                                  </td>

                                  {/* Unrealized Loss */}
                                  <td className="mono" style={{ textAlign: 'right' }}>
                                    <div style={{ color: 'var(--loss-red)', fontWeight: 800 }}>
                                      -{formatCurrency(opp.unrealized_loss)}
                                    </div>
                                    <div style={{ fontSize: '10.5px', color: 'var(--loss-red)' }}>
                                      -{lossPct}%
                                    </div>
                                  </td>

                                  {/* Tax Category */}
                                  <td style={{ textAlign: 'center' }}>
                                    <span className="mono" style={{ 
                                      fontSize: '11px', 
                                      background: opp.term === 'SHORT_TERM' ? 'var(--rep-blue-soft, rgba(59, 130, 246, 0.12))' : 'var(--rep-purple-soft, rgba(168, 85, 247, 0.12))', 
                                      color: opp.term === 'SHORT_TERM' ? 'var(--accent-cyan, #00f5d4)' : 'var(--color-accent, #6366f1)', 
                                      padding: '2px 7px', 
                                      borderRadius: '4px', 
                                      fontWeight: 700 
                                    }}>
                                      {opp.term === 'SHORT_TERM' ? 'STCG 20%' : 'LTCG 12.5%'}
                                    </span>
                                  </td>

                                  {/* Potential Savings */}
                                  <td className="mono" style={{ textAlign: 'right', color: 'var(--profit-green)', fontWeight: 800, fontSize: lotsDensity === 'compact' ? '12.5px' : '13.5px' }}>
                                    +{formatCurrency(opp.potential_tax_savings)}
                                  </td>

                                  {/* Paired Wash-Sale Proxy */}
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Switch to:</span>
                                        <span className="mono bold" style={{ color: 'var(--accent-cyan)', background: 'rgba(0,245,212,0.1)', padding: '1px 5px', borderRadius: '3px', fontSize: '11px' }}>
                                          {opp.paired_proxy}
                                        </span>
                                      </div>
                                      <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)', maxWidth: '260px', lineHeight: 1.25 }}>
                                        {opp.paired_proxy_reason}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Quick Action Button */}
                                  <td style={{ textAlign: 'center' }}>
                                    <button
                                      type="button"
                                      className="btn-harvest-deploy"
                                      onClick={() => openQuickTrade({
                                        symbol: opp.symbol,
                                        initialTxType: 'SELL',
                                        initialPrice: opp.current_price,
                                        initialQuantity: opp.qty
                                      })}
                                      title={`Deploy tax-loss liquidation for ${opp.symbol} (${opp.qty} shares)`}
                                    >
                                      <Zap size={11} /> Deploy Switch
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="harvest-matrix-tfoot-row">
                              <td style={{ textAlign: 'center' }}>
                                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Σ</span>
                              </td>
                              <td>
                                <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '12px' }}>
                                  TOTAL ({filteredAndSortedOpps.length} Lots Filtered)
                                </div>
                              </td>
                              <td className="mono bold" style={{ textAlign: 'right' }}>
                                {lotsTotals.shares.toLocaleString()}
                              </td>
                              <td style={{ textAlign: 'right', color: 'var(--text-muted)' }} className="mono">
                                —
                              </td>
                              <td className="mono bold" style={{ textAlign: 'right' }}>
                                {formatCurrency(lotsTotals.currentValue)}
                              </td>
                              <td className="mono bold" style={{ textAlign: 'right', color: 'var(--loss-red)' }}>
                                -{formatCurrency(lotsTotals.unrealizedLoss)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Blended</span>
                              </td>
                              <td className="mono bold" style={{ textAlign: 'right', color: 'var(--profit-green)' }}>
                                +{formatCurrency(lotsTotals.savings)}
                              </td>
                              <td>
                                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                  Switch preserves market beta
                                </span>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  className="btn-harvest-deploy"
                                  style={{ padding: '3px 8px', fontSize: '11px' }}
                                  onClick={() => {
                                    if (filteredAndSortedOpps.length > 0) {
                                      const first = filteredAndSortedOpps[0];
                                      openQuickTrade({
                                        symbol: first.symbol,
                                        initialTxType: 'SELL',
                                        initialPrice: first.current_price,
                                        initialQuantity: first.qty
                                      });
                                    }
                                  }}
                                  title="Open Quick Trade for primary candidate"
                                >
                                  <Zap size={11} /> Primary
                                </button>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      {/* Pagination Controller */}
                      <TablePagination
                        currentPage={lotsPagination.currentPage}
                        totalItems={lotsPagination.totalItems}
                        pageSize={lotsPagination.pageSize}
                        onPageChange={lotsPagination.setCurrentPage}
                        onPageSizeChange={lotsPagination.setPageSize}
                      />

                      {/* Mobile High-Density Cards View */}
                      <div className="mobile-cards-view">
                        {paginatedLotsList.map((opp: any) => {
                          const key = getLotKey(opp);
                          const isSelected = selectedLotKeys.has(key);
                          return (
                            <div key={key} className={`mobile-report-card ${isSelected ? 'row-selected' : ''}`}>
                              <div className="mobile-card-main-row">
                                <div className="mobile-card-left">
                                  <div className="mobile-card-title-line">
                                    <button
                                      type="button"
                                      className="harvest-checkbox-btn"
                                      onClick={() => toggleSelectLot(opp)}
                                      style={{ marginRight: '4px' }}
                                    >
                                      {isSelected ? (
                                        <CheckSquare size={14} color="var(--accent-cyan)" />
                                      ) : (
                                        <Square size={14} color="var(--text-muted)" />
                                      )}
                                    </button>
                                    <span className="mobile-card-symbol">{opp.symbol}</span>
                                    <BrokerLogo broker={opp.broker} size="xs" />
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-accent-hi)', background: 'rgba(99, 102, 241, 0.15)', padding: '1px 5px', borderRadius: '3px' }}>
                                      {opp.account_label || opp.account_id}
                                    </span>
                                  </div>
                                  <div className="mobile-card-sub-line">
                                    <span>{opp.qty} shares</span>
                                    <span className="dot-sep">·</span>
                                    <span className="mono">Val {formatCurrency(opp.current_value)}</span>
                                  </div>
                                </div>
                                <div className="mobile-card-right">
                                  <span className="mono bold" style={{ color: 'var(--profit-green)', fontSize: '13px' }}>
                                    +{formatCurrency(opp.potential_tax_savings)}
                                  </span>
                                  <span className="mono" style={{ color: 'var(--loss-red)', fontSize: '11px', fontWeight: 600 }}>
                                    -{formatCurrency(opp.unrealized_loss)} loss
                                  </span>
                                </div>
                              </div>

                              {/* Proxy Switch Recommendation */}
                              <div className="mobile-report-proxy-box">
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Paired Proxy:</span>
                                    <span className="mono bold" style={{ color: 'var(--accent-cyan)', background: 'rgba(0,245,212,0.12)', padding: '1px 6px', borderRadius: '4px', fontSize: '11px' }}>
                                      {opp.paired_proxy}
                                    </span>
                                  </div>
                                  <span className="mono bold" style={{ fontSize: '9.5px', color: opp.term === 'SHORT_TERM' ? 'var(--accent-cyan)' : 'var(--color-accent)' }}>
                                    {opp.term === 'SHORT_TERM' ? 'STCG 20%' : 'LTCG 12.5%'}
                                  </span>
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.35, marginBottom: '8px' }}>
                                  {opp.paired_proxy_reason}
                                </div>

                                <button
                                  type="button"
                                  className="btn-harvest-deploy"
                                  style={{ width: '100%', justifyContent: 'center', padding: '6px 12px' }}
                                  onClick={() => openQuickTrade({
                                    symbol: opp.symbol,
                                    initialTxType: 'SELL',
                                    initialPrice: opp.current_price,
                                    initialQuantity: opp.qty
                                  })}
                                >
                                  <Zap size={12} /> Deploy Tax Harvest Order
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Floating Sticky Batch Action Bar */}
                      {selectedLotKeys.size > 0 && (
                        <div className="harvest-floating-batch-bar anim-slide-up">
                          <div className="batch-bar-left">
                            <span className="batch-badge">
                              {selectedTotals.count} {selectedTotals.count === 1 ? 'Lot' : 'Lots'} Selected
                            </span>
                            <div className="batch-stats">
                              <span className="batch-stat-item">
                                Selected Loss: <strong className="mono" style={{ color: 'var(--loss-red)' }}>-{formatCurrency(selectedTotals.loss)}</strong>
                              </span>
                              <span className="dot-sep">·</span>
                              <span className="batch-stat-item">
                                Tax Savings: <strong className="mono" style={{ color: 'var(--profit-green)' }}>+{formatCurrency(selectedTotals.savings)}</strong>
                              </span>
                              <span className="dot-sep">·</span>
                              <span className="batch-stat-item">
                                Market Value: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{formatCurrency(selectedTotals.currentValue)}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="batch-bar-actions">
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                              onClick={() => exportLotsToCsv(selectedLotsArray, 'vaultra_selected_harvest_lots.csv')}
                            >
                              <Download size={13} /> Export CSV
                            </button>
                            <button
                              type="button"
                              className="btn-harvest-deploy"
                              style={{ padding: '6px 14px', fontSize: '12px' }}
                              onClick={() => {
                                if (selectedLotsArray.length > 0) {
                                  const first = selectedLotsArray[0];
                                  openQuickTrade({
                                    symbol: first.symbol,
                                    initialTxType: 'SELL',
                                    initialPrice: first.current_price,
                                    initialQuantity: first.qty
                                  });
                                }
                              }}
                            >
                              <Zap size={13} /> Stage Primary ({selectedLotsArray[0]?.symbol})
                            </button>
                            <button
                              type="button"
                              className="batch-btn-clear"
                              onClick={() => setSelectedLotKeys(new Set())}
                              title="Clear selection"
                            >
                              Deselect All
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Tab: Dividend Income Studio ── */}
        {activeTab === 'dividends' && (
          <div className="animated-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Studio Header Card */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                    <span style={{ 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      justifyContent: 'center', 
                      width: '32px', 
                      height: '32px', 
                      borderRadius: '8px', 
                      background: 'rgba(16, 185, 129, 0.15)', 
                      color: 'var(--profit-green)' 
                    }}>
                      <Coins size={18} />
                    </span>
                    <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Holdings Dividend Income &amp; Cashflow Studio
                    </h2>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '750px', lineHeight: 1.5 }}>
                    Passive cashflow tracking, weighted dividend yields, yield on cost (YoC), Section 194 TDS implications, and projected 12-month dividend distribution schedule across all family vaults.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px' }}>
                    FY 2024-25 / 2025-26
                  </span>
                </div>
              </div>
            </div>

            {/* Top-Line Telemetry KPI Grid */}
            <div className="reports-kpi-grid">
              {/* 1. Annual Projected Dividends */}
              <div className="reports-kpi-cell green-border">
                <span className="kpi-cell-label">Projected Annual Dividend</span>
                <div className="kpi-cell-value profit">
                  {formatCurrency(dividendData?.summary?.total_annual_dividend_income ?? 0)}
                </div>
                <span className="kpi-cell-subtext">
                  {dividendData?.summary?.dividend_paying_stocks_count ?? 0} of {dividendData?.summary?.total_holdings_count ?? 0} stocks paying dividends
                </span>
              </div>

              {/* 2. Monthly Cashflow Run-Rate */}
              <div className="reports-kpi-cell accent-border">
                <span className="kpi-cell-label">Monthly Run-Rate Inflow</span>
                <div className="kpi-cell-value accent">
                  {formatCurrency(dividendData?.summary?.monthly_run_rate ?? 0)} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-muted)' }}>/ mo</span>
                </div>
                <span className="kpi-cell-subtext">
                  Quarterly run-rate: <span className="mono bold">{formatCurrency(dividendData?.summary?.quarterly_run_rate ?? 0)}</span>
                </span>
              </div>

              {/* 3. Portfolio Dividend Yield & Benchmark Spread */}
              <div className="reports-kpi-cell amber-border">
                <span className="kpi-cell-label">Portfolio Dividend Yield</span>
                <div className="kpi-cell-value amber">
                  {dividendData?.summary?.portfolio_yield_pct ?? 0}%
                </div>
                <span className="kpi-cell-subtext">
                  <span className="mono bold" style={{ color: 'var(--profit-green)' }}>
                    +{(dividendData?.summary?.yield_spread_over_benchmark ?? 0)}%
                  </span> vs Nifty 50 avg ({dividendData?.summary?.nifty50_benchmark_yield ?? 1.22}%)
                </span>
              </div>

              {/* 4. Yield on Cost (YoC) & Net After TDS */}
              <div className="reports-kpi-cell purple-border">
                <span className="kpi-cell-label">Yield on Cost (YoC)</span>
                <div className="kpi-cell-value" style={{ color: 'var(--color-accent-hi)' }}>
                  {dividendData?.summary?.portfolio_yield_on_cost_pct ?? 0}%
                </div>
                <span className="kpi-cell-subtext">
                  Net post-TDS: <span className="mono bold">{formatCurrency(dividendData?.summary?.net_dividend_post_tds ?? 0)}</span> (Est. TDS: {formatCurrency(dividendData?.summary?.total_estimated_tds ?? 0)})
                </span>
              </div>
            </div>

            {/* 12-Month Inflow Distribution Schedule */}
            {dividendData?.monthly_schedule && (
              <div className="glass-card" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      12-Month Projected Dividend Distribution Schedule
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                      Estimated dividend payouts mapped across Indian financial year quarters (Q1–Q4) based on corporate announcement history.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '8px', alignItems: 'flex-end', height: '140px', padding: '10px 0' }}>
                  {dividendData.monthly_schedule.map((m: any, idx: number) => {
                    const maxAmt = Math.max(...dividendData.monthly_schedule.map((s: any) => s.projected_amount || 1), 1000);
                    const heightPct = Math.max(8, Math.round(((m.projected_amount || 0) / maxAmt) * 100));
                    const hasAmount = m.projected_amount > 0;

                    return (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: '6px' }}>
                        <span className="mono" style={{ fontSize: '11px', color: hasAmount ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                          {hasAmount ? `₹${Math.round(m.projected_amount / 1000)}k` : '—'}
                        </span>
                        <div style={{
                          width: '100%',
                          height: `${heightPct}%`,
                          background: hasAmount ? 'var(--color-accent)' : 'var(--rep-surface-hover)',
                          borderRadius: '4px 4px 2px 2px',
                          border: hasAmount ? '1px solid var(--color-accent)' : '1px solid var(--border-subtle)'
                        }} title={`${m.month}: ₹${m.projected_amount.toLocaleString('en-IN')} (${(m.contributing_stocks || []).join(', ')})`} />
                        <span className="mono bold" style={{ fontSize: '11px', color: hasAmount ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {m.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Holdings Dividend Breakdown Table */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Per-Holding Dividend Yield &amp; Cashflow Breakdown
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Detailed annual cashflow generation, dividend per share (DPS), yield on cost, and Section 194 TDS tracking.
                  </p>
                </div>
              </div>

              {/* Desktop Table View */}
              <div className="table-responsive desktop-table-view">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '12px 10px' }}>Stock / Company</th>
                      <th style={{ padding: '12px 10px' }}>Vault Account</th>
                      <th style={{ padding: '12px 10px', textAlign: 'right' }}>Shares</th>
                      <th style={{ padding: '12px 10px', textAlign: 'right' }}>Holding Value</th>
                      <th style={{ padding: '12px 10px', textAlign: 'right' }}>Annual DPS</th>
                      <th style={{ padding: '12px 10px', textAlign: 'center' }}>Yield %</th>
                      <th style={{ padding: '12px 10px', textAlign: 'center' }}>Yield on Cost</th>
                      <th style={{ padding: '12px 10px', textAlign: 'right' }}>Projected Inflow</th>
                      <th style={{ padding: '12px 10px', textAlign: 'center' }}>Frequency</th>
                      <th style={{ padding: '12px 10px', textAlign: 'center' }}>Next Ex-Date</th>
                      <th style={{ padding: '12px 10px', textAlign: 'center' }}>TDS Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dividendData?.holdings || []).map((h: any, idx: number) => (
                      <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '13px' }}>
                        <td style={{ padding: '12px 10px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{h.symbol}</span>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{h.company_name}</span>
                          </div>
                        </td>
                        <td style={{ padding: '12px 10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <BrokerLogo broker={h.broker} size="xs" />
                            <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{h.account_id}</span>
                          </div>
                        </td>
                        <td className="mono right-align" style={{ padding: '12px 10px', textAlign: 'right' }}>
                          {h.quantity}
                        </td>
                        <td className="mono right-align" style={{ padding: '12px 10px', textAlign: 'right' }}>
                          {formatCurrency(h.current_value)}
                        </td>
                        <td className="mono right-align" style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 600 }}>
                          ₹{h.annual_dps.toFixed(2)}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                          <span className="mono bold" style={{ 
                            fontSize: '11px', 
                            padding: '2px 6px', 
                            borderRadius: '4px',
                            background: h.dividend_yield_pct >= 4.0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.05)',
                            color: h.dividend_yield_pct >= 4.0 ? 'var(--profit-green)' : 'var(--text-primary)'
                          }}>
                            {h.dividend_yield_pct.toFixed(2)}%
                          </span>
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                          <span className="mono bold" style={{ 
                            fontSize: '11px', 
                            color: h.yield_on_cost_pct >= 5.0 ? 'var(--accent-amber)' : 'var(--text-secondary)'
                          }}>
                            {h.yield_on_cost_pct.toFixed(2)}%
                          </span>
                        </td>
                        <td className="mono right-align" style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 700, color: 'var(--profit-green)' }}>
                          +{formatCurrency(h.projected_annual_income)}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{h.payout_frequency}</span>
                        </td>
                        <td className="mono" style={{ padding: '12px 10px', textAlign: 'center', fontSize: '11.5px', color: 'var(--accent-cyan)' }}>
                          {h.next_expected_date}
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                          <span className="mono" style={{ 
                            fontSize: '11px', 
                            padding: '2px 6px', 
                            borderRadius: '4px',
                            background: h.tds_applicable ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                            color: h.tds_applicable ? 'var(--accent-amber)' : 'var(--profit-green)'
                          }}>
                            {h.tds_applicable ? '10% TDS (>₹5k)' : 'TDS Exempt'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards View */}
              <div className="mobile-cards-view">
                {(dividendData?.holdings || []).map((h: any, idx: number) => (
                  <div key={idx} className="mobile-report-card">
                    <div className="mobile-card-main-row">
                      <div className="mobile-card-left">
                        <div className="mobile-card-title-line">
                          <span className="mobile-card-symbol">{h.symbol}</span>
                          <span className="badge badge-success" style={{ fontSize: '9.5px', padding: '1px 5px' }}>
                            {h.dividend_yield_pct.toFixed(2)}% Yield
                          </span>
                        </div>
                        <div className="mobile-card-sub-line">
                          <span>{h.quantity} shs</span>
                          <span className="dot-sep">·</span>
                          <span className="mono">DPS ₹{h.annual_dps.toFixed(2)}</span>
                          <span className="dot-sep">·</span>
                          <span className="mono">{h.next_expected_date}</span>
                        </div>
                      </div>
                      <div className="mobile-card-right">
                        <span className="mono bold" style={{ color: 'var(--profit-green)', fontSize: '13px' }}>
                          +{formatCurrency(h.projected_annual_income)}
                        </span>
                        <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          YoC: {h.yield_on_cost_pct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dividend Corporate Action History & Timeline */}
            {dividendData?.timeline && dividendData.timeline.length > 0 && (
              <div className="glass-card" style={{ padding: '24px' }}>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>
                  Corporate Dividend Announcement Ledger
                </h3>
                {/* Desktop Table View */}
                <div className="table-responsive desktop-table-view">
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px' }}>Ex-Date</th>
                        <th style={{ padding: '10px' }}>Symbol</th>
                        <th style={{ padding: '10px' }}>Vault</th>
                        <th style={{ padding: '10px', textAlign: 'right' }}>DPS</th>
                        <th style={{ padding: '10px', textAlign: 'right' }}>Est. Total Credit</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>Type</th>
                        <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dividendData.timeline.map((evt: any, i: number) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '12.5px' }}>
                          <td className="mono" style={{ padding: '10px' }}>{evt.date}</td>
                          <td className="mono bold" style={{ padding: '10px' }}>{evt.symbol}</td>
                          <td style={{ padding: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <BrokerLogo broker={evt.broker} size="xs" />
                              <span className="mono" style={{ fontSize: '11px' }}>{evt.account_id}</span>
                            </div>
                          </td>
                          <td className="mono right-align" style={{ padding: '10px', textAlign: 'right' }}>₹{evt.dps.toFixed(2)}</td>
                          <td className="mono right-align bold" style={{ padding: '10px', textAlign: 'right', color: 'var(--profit-green)' }}>
                            +{formatCurrency(evt.total_payout)}
                          </td>
                          <td style={{ padding: '10px', textAlign: 'center' }}>
                            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{evt.type}</span>
                          </td>
                          <td style={{ padding: '10px', textAlign: 'center' }}>
                            <span className={`badge badge-${evt.status === 'PAID' ? 'success' : 'warning'}`} style={{ fontSize: '11px' }}>
                              {evt.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View */}
                <div className="mobile-cards-view">
                  {dividendData.timeline.map((evt: any, i: number) => (
                    <div key={i} className="mobile-report-card">
                      <div className="mobile-card-main-row">
                        <div className="mobile-card-left">
                          <div className="mobile-card-title-line">
                            <span className="mobile-card-symbol">{evt.symbol}</span>
                            <span className={`badge badge-${evt.status === 'PAID' ? 'success' : 'warning'}`} style={{ fontSize: '9.5px', padding: '1px 5px' }}>
                              {evt.status}
                            </span>
                          </div>
                          <div className="mobile-card-sub-line">
                            <span>Ex: {evt.date}</span>
                            <span className="dot-sep">·</span>
                            <span className="mono">DPS ₹{evt.dps.toFixed(2)}</span>
                          </div>
                        </div>
                        <div className="mobile-card-right">
                          <span className="mono bold" style={{ color: 'var(--profit-green)', fontSize: '13px' }}>
                            +{formatCurrency(evt.total_payout)}
                          </span>
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{evt.type}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

      </div>
        </div>
      </section>

      {/* Ubiquitous Contextual Section Help Modal */}
      <SectionHelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        content={SECTION_HELP_DATA.reports}
      />
    </main>
  );
}
