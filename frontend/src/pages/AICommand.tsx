import { useState, useEffect } from 'react';
import { 
  fetchAISignals, 
  analyzeSymbolAI, 
  scanAIMarket, 
  scanAIPortfolio,
  approveAISignal, 
  rejectAISignal,
  clearAIHistory
} from '../utils/api';
import { 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Search, 
  RefreshCw, 
  ShieldAlert,
  ShieldCheck,
  Scale,
  Trash2,
  Target,
  AlertTriangle,
  Newspaper
} from 'lucide-react';
import '../components/AISignalCard.css';

import { MarketNewsFeed } from '../components/MarketNewsFeed';
import { useProfile } from '../context/ProfileContext';
import { WealthDashboard } from '../components/WealthDashboard';
import { RebalancePlanner } from '../components/RebalancePlanner';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { EmptyState, LoadingState, NoSearchResults } from '../components/common/StateView';
import { TickerAutocomplete } from '../components/TickerAutocomplete';
import { useAppModal } from '../context/AppModalContext';

export function AICommand() {
  const { profile, setShowWizard } = useProfile();
  const { showConfirm, showSuccess, showError } = useAppModal();
  const [activeSignals, setActiveSignals] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [portfolioScanLoading, setPortfolioScanLoading] = useState(false);
  const [searchSymbol, setSearchSymbol] = useState('');
  const [searchResult, setSearchResult] = useState<any>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const [selectedUniverse, setSelectedUniverse] = useState('ALL');
  const [filterTab, setFilterTab] = useState<'wealth' | 'rebalance' | 'active' | 'news' | 'history'>('wealth');
  const [activeVault, setActiveVault] = useState<string>('ALL');



  useEffect(() => {
    loadSignals();
  }, []);

  const loadSignals = async () => {
    setLoading(true);
    try {
      const data = await fetchAISignals();
      setActiveSignals(data.active_signals || []);
      setHistory(data.history || []);
    } catch (err) {
      console.error('Failed to load AI signals', err);
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async (univ?: string) => {
    const targetUniv = univ || selectedUniverse;
    setScanLoading(true);
    setActionNotice(null);
    try {
      const res = await scanAIMarket(targetUniv);
      if (res && res.active_signals) {
        setActiveSignals(res.active_signals);
        setActionNotice({ type: 'success', text: res.message || 'Full market scan complete! Signals updated across 110+ liquid shares.' });
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Scan failed.' });
    } finally {
      setScanLoading(false);
    }
  };


  const handlePortfolioScan = async () => {
    setPortfolioScanLoading(true);
    setActionNotice(null);
    try {
      const res = await scanAIPortfolio();
      if (res && res.active_signals) {
        setActiveSignals(res.active_signals);
        setActionNotice({ 
          type: 'success', 
          text: res.message || 'Portfolio holdings scanned! Rebalancing & derivatives hedging signals generated.' 
        });
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Portfolio scan failed.' });
    } finally {
      setPortfolioScanLoading(false);
    }
  };

  const handleAnalyzeSymbol = async () => {
    if (!searchSymbol.trim()) return;
    setSearchLoading(true);
    setSearchResult(null);
    setActionNotice(null);
    try {
      const res = await analyzeSymbolAI(searchSymbol.trim());
      if (res) {
        setSearchResult(res);
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || `Failed to analyze ${searchSymbol}` });
    } finally {
      setSearchLoading(false);
    }
  };

  const handleApprove = async (ticketId: string) => {
    setActionNotice(null);
    try {
      const res = await approveAISignal(ticketId);
      if (res && res.status === 'success') {
        setActionNotice({ 
          type: 'success', 
          text: `Signal ${ticketId} approved! Multi-broker order basket dispatched across accounts.` 
        });
        loadSignals();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Approval failed' });
    }
  };

  const handleReject = async (ticketId: string) => {
    setActionNotice(null);
    try {
      const res = await rejectAISignal(ticketId);
      if (res && res.status === 'success') {
        setActionNotice({ type: 'success', text: `Signal ${ticketId} rejected and logged.` });
        loadSignals();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || 'Rejection failed' });
    }
  };

  const handleClearHistory = () => {
    showConfirm({
      title: 'Clear Decision Audit History?',
      badge: 'AI_AUDIT // PURGE',
      message: 'Are you sure you want to clear all decision audit history? All past signal logs, approval stamps, and rejection records will be permanently purged.',
      confirmLabel: 'Clear History',
      cancelLabel: 'Keep History',
      danger: true,
      onConfirm: async () => {
        setActionNotice(null);
        try {
          const res = await clearAIHistory();
          if (res && res.status === 'success') {
            const count = res.cleared_count || 0;
            setActionNotice({ type: 'success', text: `Cleared ${count} audit history logs.` });
            loadSignals();
            showSuccess({
              title: 'Decision Audit History Cleared',
              badge: 'AI_AUDIT // PURGED',
              message: `Successfully cleared ${count} historical audit decision records.`
            });
          }
        } catch (err: any) {
          setActionNotice({ type: 'error', text: err.message || 'Failed to clear history' });
          showError({
            title: 'Failed to Clear Audit History',
            badge: 'AI_AUDIT // ERROR',
            message: err.message || 'Server error while clearing audit history logs.'
          });
        }
      }
    });
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'PORTFOLIO_REBALANCE':
        return <span className="category-badge-rebalance"><Scale size={10} style={{ display: 'inline', marginRight: 4 }} /> PORTFOLIO REBALANCE</span>;
      case 'PORTFOLIO_INSURANCE':
      case 'DERIVATIVES_HEDGE':
        return <span className="category-badge-hedge"><ShieldCheck size={10} style={{ display: 'inline', marginRight: 4 }} /> DERIVATIVES COVERAGE</span>;
      case 'LONG_TERM_OPPORTUNITY':
        return <span className="category-badge-tech" style={{ borderColor: 'rgba(0, 245, 212, 0.3)', color: 'var(--accent-cyan)', background: 'rgba(0, 245, 212, 0.08)' }}><Sparkles size={10} style={{ display: 'inline', marginRight: 4 }} /> LONG-TERM OPPORTUNITY</span>;
      case 'RISK_ALERT':
        return <span className="category-badge-rebalance" style={{ borderColor: 'rgba(255, 23, 68, 0.3)', color: 'var(--loss-red)', background: 'rgba(255, 23, 68, 0.08)' }}><AlertTriangle size={10} style={{ display: 'inline', marginRight: 4 }} /> RISK ALERT</span>;
      default:
        return <span className="category-badge-tech"><Sparkles size={10} style={{ display: 'inline', marginRight: 4 }} /> TECHNICAL TRADE</span>;
    }
  };

  const [actionFilter, setActionFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [confidenceFilter, setConfidenceFilter] = useState('ALL');
  const [activeSignalSearch, setActiveSignalSearch] = useState('');

  const filteredActiveSignals = activeSignals.filter((sig: any) => {
    // Search query (Symbol or Ticket ID)
    if (activeSignalSearch.trim()) {
      const q = activeSignalSearch.trim().toLowerCase();
      const symMatch = sig.symbol?.toLowerCase().includes(q);
      const idMatch = sig.ticket_id?.toLowerCase().includes(q);
      if (!symMatch && !idMatch) return false;
    }
    // Action filter
    if (actionFilter !== 'ALL') {
      if (actionFilter === 'STRONG_BUY' && sig.action !== 'STRONG_BUY') return false;
      if (actionFilter === 'STRONG_SELL' && sig.action !== 'STRONG_SELL') return false;
      if (actionFilter === 'BUY' && !sig.action.includes('BUY')) return false;
      if (actionFilter === 'SELL' && !sig.action.includes('SELL') && !sig.action.includes('REDUCE')) return false;
      if (actionFilter === 'HEDGE' && !sig.action.includes('HEDGE')) return false;
      if (actionFilter === 'REBALANCE' && !sig.action.includes('REBALANCE')) return false;
    }
    // Category filter
    if (categoryFilter !== 'ALL') {
      if (categoryFilter === 'TECHNICAL_TRADE' && sig.category !== 'TECHNICAL_TRADE' && sig.category !== 'TECHNICAL') return false;
      if (categoryFilter === 'PORTFOLIO_REBALANCE' && sig.category !== 'PORTFOLIO_REBALANCE') return false;
      if (categoryFilter === 'DERIVATIVES_HEDGE' && sig.category !== 'DERIVATIVES_HEDGE') return false;
    }
    // Confidence filter
    if (confidenceFilter !== 'ALL') {
      const conf = sig.confidence || 0;
      if (confidenceFilter === 'HIGH' && conf < 80) return false;
      if (confidenceFilter === 'MEDIUM' && (conf < 60 || conf >= 80)) return false;
    }
    return true;
  });


  const isFiltered = activeSignalSearch !== '' || actionFilter !== 'ALL' || categoryFilter !== 'ALL' || confidenceFilter !== 'ALL';

  const resetSignalFilters = () => {
    setActiveSignalSearch('');
    setActionFilter('ALL');
    setCategoryFilter('ALL');
    setConfidenceFilter('ALL');
  };

  return (
    <div className="page-container ai-container">
      {/* Sleek Scope Ribbon */}
      <ScopeIndicatorBanner />

      {/* Header */}
      <header className="ai-header">
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '20px', fontWeight: 800, margin: 0, fontFamily: 'var(--font-display)' }}>
            <Sparkles color="var(--color-accent)" size={20} /> Wealth Intelligence Engine
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '5px' }}>
            {profile?.completed && (
              <span style={{
                padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                background: 'oklch(77% 0.10 274 / 0.12)', border: '1px solid oklch(77% 0.10 274 / 0.28)', color: 'var(--color-accent)',
                display: 'inline-flex', alignItems: 'center', gap: '4px'
              }}>
                <Target size={12} />
                <span>{profile.risk_tolerance} · {profile.horizon}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="btn-secondary"
              style={{ fontSize: '11px', padding: '3px 10px', minHeight: '26px', display: 'flex', alignItems: 'center' }}
            >
              Edit Profile
            </button>
          </div>
        </div>
        {filterTab === 'active' && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select 
              value={selectedUniverse} 
              onChange={(e) => {
                setSelectedUniverse(e.target.value);
                handleScan(e.target.value);
              }} 
              style={{
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                border: '1px solid var(--accent-cyan)',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <option value="ALL">Full Market (110+ Top NSE Shares)</option>
              <option value="NIFTY50">Nifty 50 Index</option>
              <option value="BANKING">Banking & Financials</option>
              <option value="IT">IT & Technology</option>
              <option value="AUTO">Automobiles</option>
              <option value="PHARMA">Pharma & Healthcare</option>
            </select>

            <button className="btn-primary" onClick={handlePortfolioScan} disabled={portfolioScanLoading} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', fontWeight: 700 }}>
              <ShieldCheck size={16} /> {portfolioScanLoading ? 'Scanning Portfolio...' : 'Scan Portfolio & Hedging'}
            </button>

            <button className="btn-secondary" onClick={() => handleScan()} disabled={scanLoading} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
              <RefreshCw size={14} className={scanLoading ? 'spin' : ''} /> {scanLoading ? 'Scanning...' : 'Scan Market'}
            </button>
          </div>
        )}

      </header>



      {/* Action Notification Toast */}
      {actionNotice && (
        <div className="glass-card" style={{ 
          padding: '14px 20px', 
          marginBottom: '24px', 
          background: actionNotice.type === 'success' ? 'rgba(0, 230, 118, 0.1)' : 'rgba(255, 23, 68, 0.1)', 
          border: actionNotice.type === 'success' ? '1px solid rgba(0, 230, 118, 0.3)' : '1px solid rgba(255, 23, 68, 0.3)',
          color: actionNotice.type === 'success' ? '#00e676' : '#ff1744',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          {actionNotice.type === 'success' ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
          <span style={{ fontSize: '13px', fontWeight: 600 }}>{actionNotice.text}</span>
        </div>
      )}

      {/* On-Demand Symbol Analyzer Bar */}
      <div className="symbol-analyzer-bar" style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          <TickerAutocomplete
            value={searchSymbol}
            onChange={val => setSearchSymbol(val)}
            onSelect={sym => {
              setSearchSymbol(sym);
            }}
            placeholder="On-demand AI Stock Diagnostics (e.g. INFY, TCS, RELIANCE, Tata Motors)..."
            size="normal"
          />
        </div>
        <button 
          className="btn-primary" 
          onClick={handleAnalyzeSymbol} 
          disabled={searchLoading || !searchSymbol.trim()} 
          style={{ padding: '10px 22px', fontWeight: 700, whiteSpace: 'nowrap' }}
        >
          {searchLoading ? 'Analyzing...' : 'Analyze with AI'}
        </button>
      </div>

      {/* Single Symbol Analysis Result Card */}
      {searchResult && (
        <div className="glass-card" style={{ padding: '24px', marginBottom: '32px', border: '1px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>Instant AI Diagnostic Report</span>
              <h2 style={{ margin: '4px 0 0 0', fontSize: '22px' }}>{searchResult.symbol} ({searchResult.exchange})</h2>
            </div>
            <span className={searchResult.action.includes('BUY') ? 'action-badge-strong-buy' : 'action-badge-sell'}>
              {searchResult.action.replace('_', ' ')} ({searchResult.confidence}% CONFIDENCE)
            </span>
          </div>

          <div className="signal-prices">
            <div>
              <div className="price-block-label">Market Price</div>
              <div className="price-block-val mono">₹{searchResult.cmp?.toFixed(2)}</div>
            </div>
            <div>
              <div className="price-block-label">Target</div>
              <div className="price-block-val mono text-success">₹{searchResult.target?.toFixed(2)} (+{searchResult.potential_roi}%)</div>
            </div>
            <div>
              <div className="price-block-label">Stop Loss</div>
              <div className="price-block-val mono text-danger">₹{searchResult.stop_loss?.toFixed(2)}</div>
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: 'var(--text-secondary)' }}>AI Technical Analysis Setup</h4>
            <div className="reasoning-list">
              {searchResult.reasoning?.map((r: string, idx: number) => (
                <div key={idx} className="reasoning-item">
                  <span style={{ color: 'var(--accent-amber)' }}>❖</span> {r}
                </div>
              ))}
            </div>
          </div>

          {searchResult.status === 'PENDING' && (
            <div className="signal-actions">
              <button className="btn-approve" onClick={() => handleApprove(searchResult.ticket_id)}>
                <CheckCircle2 size={16} /> Approve & Dispatch Order Basket
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', marginBottom: '24px', flexWrap: 'wrap', gap: '10px' }}>
        <div className="mobile-scroll-tabs" style={{ gap: '4px' }}>
          <button
            onClick={() => setFilterTab('wealth')}
            style={{
              padding: '12px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: filterTab === 'wealth' ? '2px solid var(--color-accent)' : '2px solid transparent',
              color: filterTab === 'wealth' ? 'var(--color-accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: filterTab === 'wealth' ? 700 : 400,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <Target size={15} /> Wealth Dashboard
          </button>
          <button
            onClick={() => setFilterTab('rebalance')}
            style={{
              padding: '12px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: filterTab === 'rebalance' ? '2px solid var(--color-accent)' : '2px solid transparent',
              color: filterTab === 'rebalance' ? 'var(--color-accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: filterTab === 'rebalance' ? 700 : 400,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <Scale size={15} /> Rebalance Planner
          </button>
          <button
            onClick={() => setFilterTab('active')}
            style={{
              padding: '12px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: filterTab === 'active' ? '2px solid var(--color-accent)' : '2px solid transparent',
              color: filterTab === 'active' ? 'var(--color-accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: filterTab === 'active' ? 700 : 400,
              fontSize: '13px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Active AI Signals ({activeSignals.length})
          </button>
          <button
            onClick={() => setFilterTab('news')}
            style={{
              padding: '12px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: filterTab === 'news' ? '2px solid var(--color-accent)' : '2px solid transparent',
              color: filterTab === 'news' ? 'var(--color-accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: filterTab === 'news' ? 700 : 400,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <Newspaper size={14} color="var(--accent-cyan)" />
            <span>Market News &amp; Rebalance</span>
          </button>
          <button
            onClick={() => setFilterTab('history')}
            style={{
              padding: '12px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: filterTab === 'history' ? '2px solid var(--color-accent)' : '2px solid transparent',
              color: filterTab === 'history' ? 'var(--color-accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: filterTab === 'history' ? 700 : 400,
              fontSize: '13px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            Decision Audit History ({history.length})
          </button>
        </div>

        {filterTab === 'history' && history.length > 0 && (
          <button 
            className="btn-reject" 
            onClick={handleClearHistory} 
            style={{ padding: '6px 14px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Trash2 size={14} /> Clear Audit History
          </button>
        )}
      </div>

      {/* Wealth Dashboard */}
      {filterTab === 'wealth' && (
        <WealthDashboard 
          initialAccountId={activeVault}
          onSwitchToRebalance={(accId) => {
            if (accId) setActiveVault(accId);
            setFilterTab('rebalance');
          }} 
          onSwitchToAllocationEditor={(accId) => {
            if (accId) setActiveVault(accId);
            setFilterTab('rebalance');
          }}
        />
      )}

      {/* Rebalance Planner */}
      {filterTab === 'rebalance' && <RebalancePlanner initialAccountId={activeVault} />}

      {/* Verified Market News & Rebalancing Tab */}
      {filterTab === 'news' && (
        <MarketNewsFeed />
      )}

      {/* Active Signals Section */}
      {filterTab === 'active' && (

        <div>
          {/* Signal Filter Controls Panel */}
          <div className="glass-card" style={{ padding: '16px 20px', marginBottom: '24px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', flex: 1 }}>
              {/* Symbol & Ticket Search */}
              <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input 
                  type="text" 
                  placeholder="Search Symbol or Ticket ID..." 
                  value={activeSignalSearch}
                  onChange={(e) => setActiveSignalSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 34px',
                    borderRadius: '6px',
                    background: 'var(--bg-dark)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-color)',
                    fontSize: '12px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Action Filter Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>ACTION:</label>
                <select 
                  value={actionFilter} 
                  onChange={(e) => setActionFilter(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', fontSize: '12px', outline: 'none' }}
                >
                  <option value="ALL">All Actions</option>
                  <option value="STRONG_BUY">Strong Buy Only</option>
                  <option value="BUY">Any Buy (Strong Buy & Buy)</option>
                  <option value="STRONG_SELL">Strong Sell Only</option>
                  <option value="SELL">Any Sell / Exit</option>
                  <option value="HEDGE">Derivatives Hedge</option>
                  <option value="REBALANCE">Portfolio Rebalance</option>
                </select>
              </div>

              {/* Category Filter Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>CATEGORY:</label>
                <select 
                  value={categoryFilter} 
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', fontSize: '12px', outline: 'none' }}
                >
                  <option value="ALL">All Categories</option>
                  <option value="TECHNICAL_TRADE">Technical Trade</option>
                  <option value="PORTFOLIO_REBALANCE">Portfolio Rebalance</option>
                  <option value="DERIVATIVES_HEDGE">Derivatives Coverage</option>
                </select>
              </div>


              {/* Confidence Level Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>CONVICTION:</label>
                <select 
                  value={confidenceFilter} 
                  onChange={(e) => setConfidenceFilter(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-dark)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', fontSize: '12px', outline: 'none' }}
                >
                  <option value="ALL">All Confidence</option>
                  <option value="HIGH">High Conviction (80%+)</option>
                  <option value="MEDIUM">Medium Conviction (60-79%)</option>
                </select>
              </div>
            </div>

            {/* Reset Filters & Results Counter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                Showing {filteredActiveSignals.length} of {activeSignals.length}
              </span>

              {isFiltered && (
                <button 
                  onClick={resetSignalFilters}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    background: 'rgba(255, 171, 0, 0.15)',
                    border: '1px solid rgba(255, 171, 0, 0.4)',
                    color: 'var(--accent-amber)',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {loading && (
            <LoadingState
              title="Executing AI Multi-Account Signal Scanner"
              telemetrySteps={[
                'Ingesting consolidated Zerodha holdings and live tick prices…',
                'Evaluating multi-factor technical indicators (RSI, ADX, SMA, BB)…',
                'Synthesizing investment profile goals and risk tolerance…',
                'Formulating portfolio rebalancing and derivatives hedging signals…'
              ]}
              estimatedDurationMs={2400}
            />
          )}

          {!loading && filteredActiveSignals.length > 0 ? (
            <div className="signal-cards-grid">
              {filteredActiveSignals.map((sig: any) => (

                <div key={sig.ticket_id} className="signal-card">
                  <div>
                    <div className="signal-header">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          {getCategoryBadge(sig.category)}
                          {sig.exchange && (
                            <span style={{ fontSize: '10px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.06)', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                              {sig.exchange}
                            </span>
                          )}
                        </div>
                        <h3 style={{ margin: '2px 0 0 0', fontSize: '20px' }}>{sig.symbol}</h3>
                      </div>
                      <span className={
                        sig.action.includes('BUY') ? 'action-badge-strong-buy' :
                        sig.action.includes('REDUCE') ? 'action-badge-sell' :
                        sig.action.includes('HEDGE') ? 'action-badge-buy' : 'action-badge-sell'
                      }>
                        {sig.action.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div style={{ marginBottom: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <span>AI Confidence Score</span>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{sig.confidence}%</span>
                      </div>
                      <div className="confidence-bar-bg">
                        <div className="confidence-bar-fill" style={{ width: `${sig.confidence}%` }}></div>
                      </div>
                    </div>

                    {/* Option Details Box if Derivatives Hedge */}
                    {sig.option_details && (
                      <div className="option-details-box">
                        <div>
                          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>OPTION CONTRACT HEDGE</div>
                          <strong style={{ color: '#ba68c8' }}>{sig.symbol} {sig.option_details.strike_price} {sig.option_details.option_type} ({sig.option_details.expiry})</strong>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>EST. MONTHLY YIELD</div>
                          <strong className="mono text-success">+₹{sig.option_details.estimated_income?.toLocaleString()}</strong>
                        </div>
                      </div>
                    )}

                    <div className="signal-prices">
                      <div>
                        <div className="price-block-label">Market Price</div>
                        <div className="price-block-val mono">₹{sig.cmp?.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="price-block-label">{sig.category === 'PORTFOLIO_REBALANCE' ? 'Target Price' : 'Target'}</div>
                        <div className="price-block-val mono text-success">₹{sig.target?.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="price-block-label">Stop Loss</div>
                        <div className="price-block-val mono text-danger">₹{sig.stop_loss?.toFixed(2)}</div>
                      </div>
                    </div>

                    <div className="reasoning-list">
                      {sig.reasoning?.map((r: string, idx: number) => (
                        <div key={idx} className="reasoning-item">
                          <span style={{ color: sig.category === 'PORTFOLIO_REBALANCE' ? 'var(--accent-amber)' : sig.category === 'DERIVATIVES_HEDGE' ? '#ba68c8' : 'var(--accent-cyan)' }}>❖</span> {r}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="signal-actions">
                    <button className="btn-approve" onClick={() => handleApprove(sig.ticket_id)}>
                      <CheckCircle2 size={16} /> Approve & Dispatch
                    </button>
                    <button className="btn-reject" onClick={() => handleReject(sig.ticket_id)}>
                      <XCircle size={16} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            !loading && (
              isFiltered ? (
                <NoSearchResults
                  query={activeSignalSearch || actionFilter}
                  onSelectSuggestion={(s) => {
                    setActiveSignalSearch(s);
                    setActionFilter('ALL');
                  }}
                  onClear={resetSignalFilters}
                />
              ) : (
                <EmptyState
                  badge="AI_SCANNER_IDLE"
                  title="No Active AI Signals in Queue"
                  description="Deploy autonomous algorithmic scanners to analyze portfolio holdings or scan liquid benchmark universes for high-conviction setups."
                  primaryAction={{
                    label: "Scan Portfolio & Hedging",
                    onClick: handlePortfolioScan,
                    icon: <Sparkles size={14} />
                  }}
                  secondaryAction={{
                    label: "Scan Nifty 50 Universe",
                    onClick: () => handleScan('NIFTY50')
                  }}
                  suggestions={[
                    { label: 'Scan Banking Universe', onClick: () => handleScan('BANKING') },
                    { label: 'Scan IT Bellwethers', onClick: () => handleScan('IT') },
                    { label: 'Scan Auto Leaders', onClick: () => handleScan('AUTO') }
                  ]}
                />
              )
            )
          )}

        </div>
      )}

      {/* Decision History Audit Log Table */}
      {filterTab === 'history' && (
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  <th style={{ padding: '14px 16px' }}>Ticket ID</th>
                  <th style={{ padding: '14px 16px' }}>Category</th>
                  <th style={{ padding: '14px 16px' }}>Symbol</th>
                  <th style={{ padding: '14px 16px' }}>Signal Action</th>
                  <th style={{ padding: '14px 16px' }}>Confidence</th>
                  <th style={{ padding: '14px 16px' }}>Price</th>
                  <th style={{ padding: '14px 16px' }}>Target / SL</th>
                  <th style={{ padding: '14px 16px' }}>User Decision</th>
                  <th style={{ padding: '14px 16px' }}>Decision Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {history.length > 0 ? (
                  history.map((h: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td style={{ padding: '14px 16px', fontSize: '11px', color: 'var(--text-muted)' }} className="mono">{h.ticket_id}</td>
                      <td style={{ padding: '14px 16px' }}>{getCategoryBadge(h.category)}</td>
                      <td style={{ padding: '14px 16px' }}><strong>{h.symbol}</strong></td>
                      <td style={{ padding: '14px 16px' }}>
                        <span className={h.action.includes('BUY') ? 'badge-success' : 'badge-danger'} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                          {h.action}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }} className="mono">{h.confidence}%</td>
                      <td style={{ padding: '14px 16px' }} className="mono">₹{h.cmp?.toFixed(2)}</td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }} className="mono">₹{h.target} / ₹{h.stop_loss}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ 
                          padding: '2px 10px', 
                          borderRadius: '4px', 
                          fontSize: '11px', 
                          fontWeight: 800,
                          background: h.status === 'APPROVED' ? 'rgba(0, 230, 118, 0.15)' : 'rgba(255, 23, 68, 0.15)',
                          color: h.status === 'APPROVED' ? '#00e676' : '#ff1744'
                        }}>
                          {h.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '12px' }}>{h.actioned_at || h.timestamp}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>No decision history logged yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Long-Term Disclaimer */}
      <div style={{
        padding: '12px 18px', 
        marginTop: 'auto',
        background: 'var(--color-paper-2)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-inner, 8px)',
        fontSize: '11px', 
        color: 'var(--text-muted)',
        display: 'flex', 
        alignItems: 'center', 
        gap: '8px'
      }}>
        <Sparkles size={13} color="var(--color-accent)" />
        <span>All AI suggestions are aligned to your personal investment profile and long-term horizon. Not financial advice.</span>
        {profile?.completed && <span style={{ color: 'var(--color-accent)', fontWeight: 600 }}>Profile: {profile.goal?.replace(/_/g, ' ')} · {profile.horizon}</span>}
      </div>
    </div>
  );
}
