import { useState, useEffect, useMemo } from 'react';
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
import { usePortfolioScope } from '../context/PortfolioScopeContext';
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
  Activity,
  Shield,
  Zap
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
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

  const [activeTab, setActiveTab] = useState<'pnl' | 'tradebook' | 'ledger' | 'today' | 'funds' | 'harvesting' | 'dividends'>('pnl');
  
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

  // Sorting and Search
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Default dates to current FY
  useEffect(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const startYear = month >= 3 ? year : year - 1;
    const startDate = new Date(startYear, 3, 1); // April 1
    
    setFromDate(startDate.toISOString().split('T')[0]);
    setToDate(today.toISOString().split('T')[0]);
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
    if (tradeExecutionFilter === 'PAPER') {
      return todayTrades.filter(r => r.is_paper || String(r.product || '').includes('[PAPER]'));
    }
    return todayTrades.filter(r => !r.is_paper && !String(r.product || '').includes('[PAPER]'));
  }, [todayTrades, tradeExecutionFilter]);

  return (
    <main className="reports-page-shell overflow-x-hidden w-full max-w-full">
      {/* Attention: Hero Section */}
      <section className="reports-hero-section">
        <div className="reports-hero-ambient-glow" />
        <div className="reports-hero-container">
          <div className="reports-hero-category">
            <Activity size={13} /> Institutional Audit Suite · Backoffice Ledger
          </div>

          <h1 className="reports-hero-title">
            Institutional Reports &amp; Tax Suite <span className="reports-hero-title-accent">Capital Gains &amp; Audit Ledger</span>
          </h1>

          <p className="reports-hero-subtitle">
            Consolidated cross-broker financial ledger, real-time realized P&amp;L attribution, automated STCG/LTCG tax-loss harvesting, and Section 194 dividend compliance tracking.
          </p>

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

                <div style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Buy Turnover</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ₹{formatCurrency(buyTurnover)}
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Sell Turnover</div>
                  <div className="mono" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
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
        {loading && <div className="reports-loading-banner">Fetching backoffice statements…</div>}
        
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
                    {todayTrades.filter(r => !r.is_paper && !String(r.product || '').includes('[PAPER]')).length}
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
                    {todayTrades.filter(r => r.is_paper || String(r.product || '').includes('[PAPER]')).length}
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

        {!loading && activeTab === 'harvesting' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Regulatory Context Banner */}
            <div className="reports-context-banner">
              <div className="context-banner-left">
                <ShieldAlert size={20} color="var(--accent-amber)" />
                <div>
                  <div className="context-banner-title">
                    FY 2024-25 / 2025-26 Budget Tax-Loss Harvesting Engine
                  </div>
                  <div className="context-banner-badges">
                    <span className="tax-stat-badge stcg">Short-term gains (20%)</span>
                    <span className="tax-stat-badge ltcg">Long-term gains (12.5% above ₹1.25L)</span>
                    <span className="tax-stat-badge deadline">Offset realized gains before March 31</span>
                  </div>
                </div>
              </div>
              <span className="context-banner-count mono">
                {harvestingData?.summary?.eligible_lots_count ?? 0} Eligible Harvest Lots
              </span>
            </div>

            {/* 4-Tile Telemetry KPI Strip */}
            <div className="reports-kpi-grid">
              <div className="reports-kpi-cell green-border">
                <span className="kpi-cell-label">Potential Tax Saved</span>
                <div className="kpi-cell-value profit">
                  +{formatCurrency(harvestingData?.summary?.potential_tax_savings ?? 0)}
                </div>
                <span className="kpi-cell-subtext">Hard cash savings on realized ITR liability</span>
              </div>

              <div className="reports-kpi-cell amber-border">
                <span className="kpi-cell-label">Harvestable Losses</span>
                <div className="kpi-cell-value loss">
                  -{formatCurrency(harvestingData?.summary?.harvestable_losses_total ?? 0)}
                </div>
                <span className="kpi-cell-subtext">Eligible unrealized capital loss pool</span>
              </div>

              <div className="reports-kpi-cell">
                <span className="kpi-cell-label">Baseline Tax Liability</span>
                <div className="kpi-cell-value">
                  {formatCurrency(harvestingData?.summary?.current_tax_liability ?? 0)}
                </div>
                <span className="kpi-cell-subtext">Without booking offset losses</span>
              </div>

              <div className="reports-kpi-cell accent-border">
                <span className="kpi-cell-label">Net Post-Harvest Tax</span>
                <div className="kpi-cell-value accent">
                  {formatCurrency(harvestingData?.summary?.net_tax_liability_post_harvest ?? 0)}
                </div>
                <span className="kpi-cell-subtext" style={{ color: 'var(--profit-green)' }}>
                  Effective tax reduced by {(harvestingData?.summary?.potential_tax_savings && harvestingData?.summary?.current_tax_liability) ? ((harvestingData.summary.potential_tax_savings / harvestingData.summary.current_tax_liability) * 100).toFixed(0) : 0}%
                </span>
              </div>
            </div>

            {/* Opportunities Table with Paired Switches */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Actionable Harvest Lots &amp; Wash-Sale Avoided Switches
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Liquidating these positions locks in the tax deduction. Reallocating immediately into the suggested proxy retains your exact sector weighting.
                  </p>
                </div>
              </div>

              {(harvestingData?.opportunities || []).length === 0 ? (
                <div style={{ padding: '40px 20px', textAlign: 'center', background: 'rgba(16, 185, 129, 0.04)', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.15)', margin: '12px 0' }}>
                  <CheckCircle2 size={36} color="var(--profit-green)" style={{ margin: '0 auto 12px' }} />
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '6px', fontSize: '15px' }}>Zero Harvestable Loss Lots Detected</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '13px', maxWidth: '520px', margin: '0 auto', lineHeight: 1.5 }}>
                    All active equity holdings in this vault or scope are currently trading at unrealized gains. No tax-loss harvesting sales are recommended at this time.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table View */}
                  <div className="table-responsive desktop-table-view">
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--glass-border-bright)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                          <th style={{ padding: '12px 10px' }}>Holding / Vault</th>
                          <th style={{ padding: '12px 10px', textAlign: 'right' }}>Shares</th>
                          <th style={{ padding: '12px 10px', textAlign: 'right' }}>Current Value</th>
                          <th style={{ padding: '12px 10px', textAlign: 'right' }}>Unrealized Loss</th>
                          <th style={{ padding: '12px 10px', textAlign: 'center' }}>Tax Category</th>
                          <th style={{ padding: '12px 10px', textAlign: 'right' }}>Potential Savings</th>
                          <th style={{ padding: '12px 10px' }}>Wash-Sale Paired Proxy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(harvestingData?.opportunities || []).map((opp: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '13px' }}>
                            <td style={{ padding: '14px 10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className="mono bold" style={{ color: 'var(--text-primary)' }}>{opp.symbol}</span>
                                <BrokerLogo broker={opp.broker || (String(opp.account_id).toLowerCase().includes('upstox') ? 'upstox' : 'zerodha')} size="xs" />
                                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '1px 6px', borderRadius: '3px' }}>
                                  {opp.account_id}
                                </span>
                              </div>
                            </td>
                            <td className="mono" style={{ padding: '14px 10px', textAlign: 'right' }}>
                              {opp.qty}
                            </td>
                            <td className="mono" style={{ padding: '14px 10px', textAlign: 'right' }}>
                              {formatCurrency(opp.current_value)}
                            </td>
                            <td className="mono" style={{ padding: '14px 10px', textAlign: 'right', color: 'var(--loss-red)', fontWeight: 700 }}>
                              -{formatCurrency(opp.unrealized_loss)}
                            </td>
                            <td style={{ padding: '14px 10px', textAlign: 'center' }}>
                              <span className="mono" style={{ 
                                fontSize: '11px', 
                                background: opp.term === 'SHORT_TERM' ? 'var(--rep-blue-soft)' : 'var(--rep-purple-soft)', 
                                color: opp.term === 'SHORT_TERM' ? 'var(--accent-cyan)' : 'var(--color-accent)', 
                                padding: '3px 8px', 
                                borderRadius: '4px', 
                                fontWeight: 700 
                              }}>
                                {opp.term === 'SHORT_TERM' ? 'STCG 20%' : 'LTCG 12.5%'}
                              </span>
                            </td>
                            <td className="mono" style={{ padding: '14px 10px', textAlign: 'right', color: 'var(--profit-green)', fontWeight: 800 }}>
                              +{formatCurrency(opp.potential_tax_savings)}
                            </td>
                            <td style={{ padding: '14px 10px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Switch to:</span>
                                  <span className="mono bold" style={{ color: 'var(--accent-cyan)', background: 'rgba(0,245,212,0.1)', padding: '2px 6px', borderRadius: '3px' }}>
                                    {opp.paired_proxy}
                                  </span>
                                </div>
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)', maxWidth: '320px', lineHeight: 1.3 }}>
                                  {opp.paired_proxy_reason}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile High-Density Cards View */}
                  <div className="mobile-cards-view">
                    {(harvestingData?.opportunities || []).map((opp: any, idx: number) => (
                      <div key={idx} className="mobile-report-card">
                        <div className="mobile-card-main-row">
                          <div className="mobile-card-left">
                            <div className="mobile-card-title-line">
                              <span className="mobile-card-symbol">{opp.symbol}</span>
                              <BrokerLogo broker={opp.broker || (String(opp.account_id).toLowerCase().includes('upstox') ? 'upstox' : 'zerodha')} size="xs" />
                              <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{opp.account_id}</span>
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
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                            {opp.paired_proxy_reason}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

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
    </main>
  );
}
