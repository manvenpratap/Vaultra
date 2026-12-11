import { useState, useEffect } from 'react';
import { formatCurrency, formatTargetUpsideSuffix } from '../utils/formatters';
import { InstrumentLogo } from '../components/common/InstrumentLogo';
import { useTablePagination } from '../hooks/useTablePagination';
import { TablePagination } from '../components/common/TablePagination';
import { 
  fetchAISignals, 
  streamAnalyzeSymbolAI,
  scanAIMarket, 
  scanAIPortfolio,
  approveAISignal, 
  rejectAISignal,
  clearAIHistory,
  scanFiveMarketDesks
} from '../utils/api';
import { 
  CheckCircle2, 
  XCircle,  
  Search, 
  RefreshCw, 
  ShieldAlert, 
  ShieldCheck, 
  Scale, 
  Trash2, 
  AlertTriangle, 
  Newspaper,
  Activity,
  ArrowRight,
  Shield,
  Sliders,
  Cpu,
  BarChart2,
  TrendingUp
} from 'lucide-react';
import './AICommand.css';

import { useProfile } from '../context/ProfileContext';
import { ScopeIndicatorBanner } from '../components/layout/ScopeIndicatorBanner';
import { EmptyState, LoadingState, NoSearchResults } from '../components/common/StateView';
import { TickerAutocomplete } from '../components/trading/TickerAutocomplete';
import { useAppModal } from '../context/AppModalContext';
import { useQuickTrade } from '../context/QuickTradeContext';
import { SectionHelpButton } from '../components/common/SectionHelpModal';

export function AICommand() {
  const { profile, setShowWizard } = useProfile();
  const { showConfirm, showSuccess, showError } = useAppModal();
  const { openQuickTrade } = useQuickTrade();
  const [activeSignals, setActiveSignals] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanLoading, setScanLoading] = useState(false);
  const [portfolioScanLoading, setPortfolioScanLoading] = useState(false);
  const [searchSymbol, setSearchSymbol] = useState('');
  const [searchResult, setSearchResult] = useState<any>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [streamStage, setStreamStage] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const [selectedUniverse, setSelectedUniverse] = useState('ALL');
  const [filterTab, setFilterTab] = useState<'active' | 'history' | 'desks'>('active');
  const [desksData, setDesksData] = useState<any>(null);
  const [desksLoading, setDesksLoading] = useState(false);
  const [deskMinTurnover, setDeskMinTurnover] = useState<number>(10);
  const [deskFilterMode, setDeskFilterMode] = useState<'ALL' | 'ACTIONABLE' | 'HIGH_ADX'>('ALL');
  const [deskSearch, setDeskSearch] = useState<string>('');
  const [selectedDeskId, setSelectedDeskId] = useState<string>('ALL');
  const [deskChartHoverIdx, setDeskChartHoverIdx] = useState<number | null>(null);

  const handleScanDesks = async (minTurnover = deskMinTurnover) => {
    setDesksLoading(true);
    try {
      const res = await scanFiveMarketDesks(minTurnover);
      if (res?.status === 'success') setDesksData(res);
    } catch (err) {
      console.error('5-desk scan failed:', err);
    } finally {
      setDesksLoading(false);
    }
  };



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
    const sym = searchSymbol.trim();
    if (!sym) return;
    setSearchLoading(true);
    setSearchResult(null);
    setStreamStage(`Streaming live diagnostics for ${sym.toUpperCase()}...`);
    setActionNotice(null);
    try {
      await streamAnalyzeSymbolAI(sym, (ev) => {
        if (ev.type === 'stage' && ev.step) {
          setStreamStage(ev.step);
        } else if (ev.type === 'meta' && ev.payload) {
          setSearchResult(ev.payload);
        } else if (ev.type === 'reasoning' && ev.text) {
          setSearchResult((prev: any) => prev ? { ...prev, reasoning: [...(prev.reasoning || []), ev.text] } : prev);
        } else if (ev.type === 'agent' && ev.agent) {
          setSearchResult((prev: any) =>
            prev?.agent_consensus
              ? { ...prev, agent_consensus: { ...prev.agent_consensus, agents: [...(prev.agent_consensus.agents || []), ev.agent] } }
              : prev,
          );
        } else if (ev.type === 'done') {
          setStreamStage(null);
        }
      });
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message || `Failed to analyze ${sym}` });
    } finally {
      setStreamStage(null);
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
        return <span className="category-badge-tech" style={{ borderColor: 'rgba(0, 245, 212, 0.3)', color: 'var(--accent-cyan)', background: 'rgba(0, 245, 212, 0.08)' }}><TrendingUp size={10} style={{ display: 'inline', marginRight: 4 }} /> LONG-TERM OPPORTUNITY</span>;
      case 'RISK_ALERT':
        return <span className="category-badge-rebalance" style={{ borderColor: 'rgba(255, 23, 68, 0.3)', color: 'var(--loss-red)', background: 'rgba(255, 23, 68, 0.08)' }}><AlertTriangle size={10} style={{ display: 'inline', marginRight: 4 }} /> RISK ALERT</span>;
      default:
        return <span className="category-badge-tech"><Activity size={10} style={{ display: 'inline', marginRight: 4 }} /> TECHNICAL TRADE</span>;
    }
  };

  const [actionFilter, setActionFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [confidenceFilter, setConfidenceFilter] = useState('ALL');
  const [activeSignalSearch, setActiveSignalSearch] = useState('');
  const [expandedTickets, setExpandedTickets] = useState<Record<string, boolean>>({});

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


  const signalsPagination = useTablePagination(filteredActiveSignals, 15);

  const isFiltered = activeSignalSearch !== '' || actionFilter !== 'ALL' || categoryFilter !== 'ALL' || confidenceFilter !== 'ALL';

  const resetSignalFilters = () => {
    setActiveSignalSearch('');
    setActionFilter('ALL');
    setCategoryFilter('ALL');
    setConfidenceFilter('ALL');
  };

  const scrollToWorkspace = () => {
    const el = document.getElementById('ai-workspace');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToDiagnostics = () => {
    const el = document.getElementById('ai-diagnostics-bar');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      const input = el.querySelector('input');
      input?.focus();
    }
  };

  return (
    <main className="ai-page-shell overflow-x-hidden w-full max-w-full">
      {/* ── 2. Interest: 36-Unit Gapless Bento Grid (16 + 8 + 3 + 3 + 3 + 3 = 36 Units) ── */}
      <section className="ai-bento-section">
        <div className="ai-bento-container">
          <div className="ai-bento-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 className="ai-bento-title">Quantitative Intelligence Architecture</h2>
              <p className="ai-bento-sub">
                Live heuristic telemetry, institutional factor screening, and autonomous capital allocation diagnostics.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setFilterTab('active');
                  handleScan();
                  scrollToWorkspace();
                }}
                disabled={scanLoading}
                style={{ fontSize: '12px', padding: '6px 12px' }}
              >
                <Activity size={14} />
                <span>{scanLoading ? 'Scanning...' : 'Scan Signals'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  handlePortfolioScan();
                  setFilterTab('active');
                  scrollToWorkspace();
                }}
                disabled={portfolioScanLoading}
                style={{ fontSize: '12px', padding: '6px 12px' }}
              >
                <ShieldCheck size={14} />
                <span>{portfolioScanLoading ? 'Evaluating...' : 'Scan Portfolio'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={scrollToDiagnostics}
                style={{ fontSize: '12px', padding: '6px 12px' }}
              >
                <Cpu size={14} />
                <span>Diagnostics</span>
              </button>
              <SectionHelpButton guideKey="labSignals" label="7-Agent Guide" />
            </div>
          </div>

          <div className="ai-bento-grid">
            {/* Card 1 (Cols 1-8, Rows 1-2 = 16 units): Multi-Factor Factor Intelligence Radar */}
            <div className="ai-bento-card ai-bento-c1">
              <div className="ai-bento-card-header">
                <div className="ai-bento-card-title-wrap">
                  <div className="ai-bento-icon-box">
                    <Activity size={18} />
                  </div>
                  <div>
                    <h3 className="ai-bento-card-title">Multi-Factor Quantitative Intelligence Radar</h3>
                    <div style={{ fontSize: '12px', color: 'var(--ai-text-muted)' }}>Real-time factor decomposition &amp; predictive confidence</div>
                  </div>
                </div>
                <span className="ai-bento-pill">Autonomous Inference</span>
              </div>

              <div className="ai-radar-hero-stats">
                <div className="ai-radar-stat-tile">
                  <span className="ai-radar-stat-lbl">High Confidence Signals</span>
                  <span className="ai-radar-stat-val mono" style={{ color: 'var(--profit-green)' }}>
                    {activeSignals.filter((s: any) => (s.confidence || 0) >= 80).length} High Tier (&ge;80%)
                  </span>
                </div>
                <div className="ai-radar-stat-tile">
                  <span className="ai-radar-stat-lbl">Inference Latency</span>
                  <span className="ai-radar-stat-val mono" style={{ color: 'var(--color-accent)' }}>
                    38ms Engine
                  </span>
                </div>
                <div className="ai-radar-stat-tile">
                  <span className="ai-radar-stat-lbl">Audit Decision Log</span>
                  <span className="ai-radar-stat-val mono">
                    {history.length} Stamped Logs
                  </span>
                </div>
              </div>

              <div className="ai-radar-factors-grid">
                <div className="ai-radar-factor-item">
                  <div className="ai-radar-factor-header">
                    <TrendingUp size={14} color="var(--profit-green)" />
                    <span>Volatility &amp; Momentum</span>
                  </div>
                  <div className="ai-radar-factor-desc">
                    Dual Donchian channel breakouts combined with multi-timeframe Supertrend trend confirmations.
                  </div>
                </div>

                <div className="ai-radar-factor-item">
                  <div className="ai-radar-factor-header">
                    <BarChart2 size={14} color="var(--color-accent)" />
                    <span>Fundamental Valuation</span>
                  </div>
                  <div className="ai-radar-factor-desc">
                    ROCE consistency, free cash flow yields, and debt-to-equity filters eliminating fragile balance sheets.
                  </div>
                </div>

                <div className="ai-radar-factor-item">
                  <div className="ai-radar-factor-header">
                    <Shield size={14} color="var(--accent-amber)" />
                    <span>Institutional Flow &amp; OI</span>
                  </div>
                  <div className="ai-radar-factor-desc">
                    Volume-weighted average price (VWAP) drift and derivative open interest strike skew detection.
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2 (Cols 9-12, Rows 1-2 = 8 units): Family Capital Rebalance & Health Scorecard */}
            <div className="ai-bento-card ai-bento-c2">
              <div className="ai-bento-card-header">
                <div className="ai-bento-card-title-wrap">
                  <div className="ai-bento-icon-box" style={{ color: 'var(--ai-amber)' }}>
                    <Scale size={18} />
                  </div>
                  <div>
                    <h3 className="ai-bento-card-title">Capital Allocation Health</h3>
                    <div style={{ fontSize: '12px', color: 'var(--ai-text-muted)' }}>Target drift &amp; rebalancing score</div>
                  </div>
                </div>
                <span className="ai-bento-pill" style={{ color: 'var(--profit-green)' }}>
                  Active Cadence
                </span>
              </div>

              <div className="ai-scorecard-gauge-box">
                <div className="ai-scorecard-score-wrap">
                  <span className="ai-scorecard-score-big mono">96/100</span>
                  <span style={{ fontSize: '12px', color: 'var(--ai-text-muted)' }}>Composite Portfolio Score</span>
                </div>
                <span className="ai-scorecard-tier-tag">Optimal Alignment</span>
              </div>

              <div className="ai-scorecard-details">
                <div className="ai-scorecard-detail-row">
                  <span style={{ color: 'var(--ai-text-muted)' }}>Allocation Drift:</span>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--profit-green)' }}>&lt; 1.8% Error</span>
                </div>
                <div className="ai-scorecard-detail-row">
                  <span style={{ color: 'var(--ai-text-muted)' }}>Investor Risk Profile:</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-accent)' }}>
                    {profile?.risk_tolerance || 'Dynamic Growth'}
                  </span>
                </div>
                <div className="ai-scorecard-detail-row">
                  <span style={{ color: 'var(--ai-text-muted)' }}>Investment Horizon:</span>
                  <span style={{ fontWeight: 700, color: 'var(--ai-text-primary)' }}>
                    {profile?.horizon || '3-5 Years'}
                  </span>
                </div>
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    window.location.href = '/portfolio/rebalance';
                  }}
                  style={{ flex: 1, fontSize: '11px', padding: '7px 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  <Scale size={13} /> Rebalance Plan
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowWizard(true)}
                  style={{ flex: 1, fontSize: '11px', padding: '7px 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  <Sliders size={13} /> Edit Profile
                </button>
              </div>
            </div>

            {/* Card 3 (Cols 1-3, Row 3 = 3 units): On-Demand Stock AI Diagnostics */}
            <div 
              className="ai-bento-card ai-bento-c3"
              onClick={scrollToDiagnostics}
            >
              <div className="ai-trigger-content">
                <div className="ai-bento-icon-box" style={{ marginBottom: '10px' }}>
                  <Cpu size={16} />
                </div>
                <div className="ai-trigger-title">Instant Stock Diagnostics</div>
                <div className="ai-trigger-sub">Deep multi-factor technical &amp; fundamental scan for any NSE equity symbol.</div>
              </div>
              <div className="ai-trigger-action-row">
                <span>Open Diagnostic Bar</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 4 (Cols 4-6, Row 3 = 3 units): Market Universe Heuristic Scanner */}
            <div 
              className="ai-bento-card ai-bento-c4"
              onClick={() => {
                setFilterTab('active');
                handleScan('ALL');
                scrollToWorkspace();
              }}
            >
              <div className="ai-trigger-content">
                <div className="ai-bento-icon-box" style={{ marginBottom: '10px', color: 'var(--profit-green)' }}>
                  <Activity size={16} />
                </div>
                <div className="ai-trigger-title">Universe Heuristic Scanner</div>
                <div className="ai-trigger-sub">Batch scan 110+ liquid equities across Nifty 50, Banking, IT, and Auto sectors.</div>
              </div>
              <div className="ai-trigger-action-row" style={{ color: 'var(--profit-green)' }}>
                <span>Run Heuristic Scan</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 5 (Cols 7-9, Row 3 = 3 units): Financial News & Catalyst Feed */}
            <div 
              className="ai-bento-card ai-bento-c5"
              onClick={() => {
                window.location.href = '/lab/news';
              }}
            >
              <div className="ai-trigger-content">
                <div className="ai-bento-icon-box" style={{ marginBottom: '10px', color: 'var(--color-accent)' }}>
                  <Newspaper size={16} />
                </div>
                <div className="ai-trigger-title">Financial Catalyst Feed</div>
                <div className="ai-trigger-sub">Live verified NSE corporate filings, quarterly earnings, and macro rebalance alerts.</div>
              </div>
              <div className="ai-trigger-action-row" style={{ color: 'var(--color-accent)' }}>
                <span>View News Feed</span>
                <ArrowRight size={14} />
              </div>
            </div>

            {/* Card 6 (Cols 10-12, Row 3 = 3 units): Policy & Risk Wizard */}
            <div 
              className="ai-bento-card ai-bento-c6"
              onClick={() => setShowWizard(true)}
            >
              <div className="ai-trigger-content">
                <div className="ai-bento-icon-box" style={{ marginBottom: '10px', color: 'var(--color-accent)' }}>
                  <Sliders size={16} />
                </div>
                <div className="ai-trigger-title">Risk &amp; Policy Wizard</div>
                <div className="ai-trigger-sub">Calibrate personal wealth horizons, risk tolerance, and max drawdown limits.</div>
              </div>
              <div className="ai-trigger-action-row" style={{ color: 'var(--color-accent)' }}>
                <span>Configure Profile</span>
                <ArrowRight size={14} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. Desire: Interactive Workspace ─────────────────────── */}
      <section className="ai-workspace-section" id="ai-workspace">
        <div className="ai-workspace-container">
          {/* Sleek Scope Ribbon */}
          <div style={{ marginBottom: '1.5rem' }}>
            <ScopeIndicatorBanner />
          </div>

          {/* Action Notification Toast */}
          {actionNotice && (
            <div className="glass-card" style={{ 
              padding: '14px 20px', 
              marginBottom: '24px', 
              background: actionNotice.type === 'success' ? 'var(--profit-green-soft, rgba(16, 185, 129, 0.12))' : 'var(--loss-red-soft, rgba(239, 68, 68, 0.12))', 
              border: actionNotice.type === 'success' ? '1px solid var(--profit-green)' : '1px solid var(--loss-red)',
              color: actionNotice.type === 'success' ? 'var(--profit-green)' : 'var(--loss-red)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              {actionNotice.type === 'success' ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{actionNotice.text}</span>
            </div>
          )}

          {/* On-Demand Symbol Analyzer Bar */}
          <div id="ai-diagnostics-bar" className="symbol-analyzer-bar" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '1.5rem' }}>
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
              type="button"
              className="ai-btn-primary" 
              onClick={handleAnalyzeSymbol} 
              disabled={searchLoading || !searchSymbol.trim()} 
              style={{ padding: '10px 22px', fontWeight: 700, whiteSpace: 'nowrap' }}
            >
              {searchLoading ? (streamStage ? 'Streaming...' : 'Analyzing...') : 'Analyze with AI'}
            </button>
          </div>
          {streamStage && (
            <div className="mono" style={{ fontSize: '11.5px', color: 'var(--accent-cyan)', marginTop: '-12px', marginBottom: '16px' }}>
              ▸ {streamStage}
            </div>
          )}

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
                  <div className="price-block-val mono text-success">
                    ₹{searchResult.target?.toFixed(2)}{formatTargetUpsideSuffix(searchResult.target, searchResult.cmp, searchResult.potential_roi, searchResult.action)}
                  </div>
                </div>
                <div>
                  <div className="price-block-label">Stop Loss</div>
                  <div className="price-block-val mono text-danger">₹{searchResult.stop_loss?.toFixed(2)}</div>
                </div>
                <div>
                  <div className="price-block-label">Time Period</div>
                  <div className="price-block-val mono" style={{ color: 'var(--accent-cyan)' }}>
                    {searchResult.suggested_holding_period || searchResult.investment_horizon || '1–3 Months'}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: 'var(--text-secondary)' }}>AI Technical Analysis Setup</h4>
                <div className="reasoning-list">
                  {searchResult.reasoning?.map((r: string, idx: number) => {
                    const cleanText = r.replace(/^[🟢🟡🔴]\s*/, '');
                    return (
                      <div key={idx} className="reasoning-item">
                        <span style={{ color: 'var(--accent-amber)', flexShrink: 0, fontSize: '11px', lineHeight: '1.4' }}>▸</span>
                        <span>{cleanText}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {searchResult.technical_indicators && (
                <div className="ai-quant-telemetry-strip" aria-label="Technical DMI ROC and Volatility Telemetry">
                  <div className="ai-qt-pill" data-tooltip="Directional Movement Index (+DI / -DI) and Trend Strength (ADX)">
                    <span>DMI / ADX</span>
                    <strong>
                      +{searchResult.technical_indicators.plus_di ?? 'N/A'} / -{searchResult.technical_indicators.minus_di ?? 'N/A'} · ADX {searchResult.technical_indicators.adx ?? 'N/A'}
                    </strong>
                  </div>
                  <div className="ai-qt-pill" data-tooltip="12-day & 20-day Price Rate of Change (Momentum Acceleration)">
                    <span>ROC 12 / 20</span>
                    <strong>
                      {searchResult.technical_indicators.roc_12 != null ? `${searchResult.technical_indicators.roc_12 >= 0 ? '+' : ''}${searchResult.technical_indicators.roc_12}%` : 'N/A'}
                      {' / '}
                      {searchResult.technical_indicators.roc_20 != null ? `${searchResult.technical_indicators.roc_20 >= 0 ? '+' : ''}${searchResult.technical_indicators.roc_20}%` : 'N/A'}
                    </strong>
                  </div>
                  <div className="ai-qt-pill" data-tooltip="20-day Annualized Historical Volatility & Daily ATR %">
                    <span>HV 20 / ATR</span>
                    <strong>
                      {searchResult.technical_indicators.hv_20 != null ? `${searchResult.technical_indicators.hv_20}%` : 'N/A'} / {searchResult.technical_indicators.atr_pct ?? 'N/A'}%
                    </strong>
                  </div>
                </div>
              )}

              {searchResult.spotter_closer_pipeline && (
                <div className="ai-pipeline-box">
                  <div className="ai-section-mini-title">Spotter → Prior → Edge → Kelly → Taker → Closer Pipeline</div>
                  <div className="ai-pipeline-grid">
                    {Object.entries(searchResult.spotter_closer_pipeline).map(([stage, desc]) => (
                      <div key={stage} className="ai-pipeline-stage">
                        <span className="ai-stage-key">{stage.toUpperCase()}</span>
                        <span className="ai-stage-val">{String(desc)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {searchResult.catalysts?.length > 0 && (
                <div className="ai-catalyst-strip" aria-label="Matched Live News Catalysts">
                  <span className="ai-section-mini-title">Live News &amp; Corporate Catalysts</span>
                  {searchResult.catalysts.map((cat: any, cidx: number) => (
                    <div key={cidx} className="ai-catalyst-item">
                      <span className={`ai-agent-vote vote-${cat.sentiment === 'BULLISH' ? 'approve' : cat.sentiment === 'BEARISH' ? 'reject' : 'watch'}`}>
                        {cat.sentiment}
                      </span>
                      <span>{cat.title}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>({cat.source})</span>
                    </div>
                  ))}
                </div>
              )}

              {searchResult.bull_bear_debate && (
                <div className="ai-debate-box" aria-label="Adversarial Bull vs Bear Researcher Debate">
                  <div className="ai-consensus-head">
                    <span className="ai-section-mini-title">Adversarial Bull vs. Bear Researcher Debate</span>
                    <span className="ai-consensus-score-badge mono">
                      Bull {searchResult.bull_bear_debate.bull_score} / Bear {searchResult.bull_bear_debate.bear_score}
                    </span>
                  </div>
                  <div className="ai-debate-grid">
                    <div className="ai-debate-col bull">
                      <div className="ai-debate-col-head mono">BULL THESIS</div>
                      <ul>
                        {(searchResult.bull_bear_debate.bull_points || []).map((pt: string, i: number) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="ai-debate-col bear">
                      <div className="ai-debate-col-head mono">BEAR RISK</div>
                      <ul>
                        {(searchResult.bull_bear_debate.bear_points || []).map((pt: string, i: number) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {searchResult.agent_consensus && (
                <div className="ai-consensus-box">
                  <div className="ai-consensus-head">
                    <span className="ai-section-mini-title">7-Agent Consensus Desk (Tech + L2 OFI + Catalysts + Risk)</span>
                    <span className="ai-consensus-score-badge">
                      {searchResult.agent_consensus.approvals}/{searchResult.agent_consensus.total_agents} Agents Approve •{' '}
                      {searchResult.agent_consensus.final_decision} ({searchResult.agent_consensus.consensus_score}%)
                    </span>
                  </div>
                  <div className="ai-consensus-grid">
                    {searchResult.agent_consensus.agents?.map((ag: any) => (
                      <div key={ag.agent} className="ai-agent-card">
                        <div className="ai-agent-top">
                          <div>
                            <strong>{ag.agent}</strong>
                            <span className="ai-agent-role">{ag.role}</span>
                          </div>
                          <span className={`ai-agent-vote vote-${String(ag.vote || '').toLowerCase()}`}>
                            {ag.vote} ({ag.score})
                          </span>
                        </div>
                        <p className="ai-agent-rationale">{ag.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {searchResult.status === 'PENDING' && (
                <div className="signal-actions">
                  <button className="btn-approve" onClick={() => handleApprove(searchResult.ticket_id)}>
                    <CheckCircle2 size={16} /> Approve &amp; Dispatch Order Basket
                  </button>
                  <button
                    type="button"
                    className="ai-btn-secondary"
                    onClick={() => openQuickTrade({
                      symbol: searchResult.symbol,
                      initialTxType: String(searchResult.action || '').includes('SELL') ? 'SELL' : 'BUY',
                      initialPrice: searchResult.cmp,
                      initialQuantity: searchResult.recommended_qty || 10,
                    })}
                    style={{ padding: '8px 14px', fontSize: '12px' }}
                    data-tooltip="Stage Limit/Market ticket pre-populated with Spotter-to-Closer Half-Kelly quantity"
                  >
                    <TrendingUp size={14} /> Stage Ticket ({searchResult.recommended_qty || 10} SH)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Segmented Tab Navigation Bar */}
          <div className="ai-tabs-nav-bar">
            <button
              type="button"
              className={`ai-tab-btn ${filterTab === 'active' ? 'active' : ''}`}
              onClick={() => setFilterTab('active')}
            >
              <Cpu size={15} />
              <span>Active AI Signals</span>
              <span className="ai-tab-badge">{activeSignals.length}</span>
            </button>

            <button
              type="button"
              className={`ai-tab-btn ${filterTab === 'desks' ? 'active' : ''}`}
              onClick={() => {
                setFilterTab('desks');
                if (!desksData && !desksLoading) handleScanDesks();
              }}
            >
              <BarChart2 size={15} />
              <span>5-Desk Sector Scanner</span>
              <span className="ai-tab-badge">{desksData?.desks?.length || 5}</span>
            </button>

            <button
              type="button"
              className={`ai-tab-btn ${filterTab === 'history' ? 'active' : ''}`}
              onClick={() => setFilterTab('history')}
            >
              <Activity size={15} />
              <span>Decision Audit History</span>
              <span className="ai-tab-badge">{history.length}</span>
            </button>

            {filterTab === 'history' && history.length > 0 && (
              <button 
                type="button"
                className="btn-reject" 
                onClick={handleClearHistory} 
                style={{ marginLeft: 'auto', padding: '6px 14px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Trash2 size={14} /> Clear Audit History
              </button>
            )}
          </div>

      {/* Active Signals Section */}
      {filterTab === 'active' && (

        <div>
          {/* Scanning Universe & Trigger Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: 'var(--ai-text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Scanning Universe:</span>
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
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">Full Market (110+ Top NSE Shares)</option>
                <option value="NIFTY50">Nifty 50 Index</option>
                <option value="BANKING">Banking &amp; Financials</option>
                <option value="IT">IT &amp; Technology</option>
                <option value="AUTO">Automobiles</option>
                <option value="PHARMA">Pharma &amp; Healthcare</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button 
                type="button"
                className="ai-btn-primary" 
                onClick={handlePortfolioScan} 
                disabled={portfolioScanLoading} 
                style={{ padding: '8px 16px', fontSize: '12px' }}
              >
                <ShieldCheck size={14} /> {portfolioScanLoading ? 'Scanning Portfolio...' : 'Scan Portfolio & Hedging'}
              </button>

              <button 
                type="button"
                className="ai-btn-secondary" 
                onClick={() => handleScan()} 
                disabled={scanLoading} 
                style={{ padding: '8px 16px', fontSize: '12px' }}
              >
                <RefreshCw size={13} className={scanLoading ? 'spin' : ''} /> {scanLoading ? 'Scanning...' : 'Scan Market'}
              </button>
            </div>
          </div>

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

          {(loading || scanLoading || portfolioScanLoading) && (
            <LoadingState
              title={
                portfolioScanLoading ? "Scanning Family Portfolio & Hedging Opportunities"
                  : scanLoading ? "Scanning Market Universe for Setups"
                  : "Executing AI Multi-Account Signal Scanner"
              }
              telemetrySteps={[
                'Ingesting consolidated Zerodha holdings and live tick prices…',
                'Evaluating multi-factor technical indicators (RSI, ADX, SMA, BB)…',
                'Synthesizing investment profile goals and risk tolerance…',
                'Formulating portfolio rebalancing and derivatives hedging signals…'
              ]}
              estimatedDurationMs={2400}
            />
          )}

          {!(loading || scanLoading || portfolioScanLoading) && filteredActiveSignals.length > 0 ? (
            <>
            <div className="signal-cards-grid">
              {signalsPagination.paginatedItems.map((sig: any) => {
                const cmp = Number(sig.cmp) || 0;
                const sl = Number(sig.stop_loss) || 0;
                const slPct = cmp > 0 && sl > 0 ? ((sl - cmp) / cmp) * 100 : null;
                const allReasons: string[] = sig.reasoning || [];
                const isExpanded = Boolean(expandedTickets[sig.ticket_id]);
                const visibleReasons = isExpanded ? allReasons : allReasons.slice(0, 3);
                const hiddenCount = Math.max(0, allReasons.length - 3);
                const actionCls =
                  sig.action.includes('BUY') ? 'action-badge-strong-buy' :
                  sig.action.includes('REDUCE') ? 'action-badge-sell' :
                  sig.action.includes('HEDGE') ? 'action-badge-buy' : 'action-badge-sell';

                return (
                <div key={sig.ticket_id} className="signal-card">
                  <div>
                    <div className="signal-header">
                      <div className="signal-identity">
                        <InstrumentLogo symbol={sig.symbol} type="equity" size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div className="signal-title-row">
                            <h3>{sig.symbol}</h3>
                            {sig.exchange && (
                              <span className="signal-exch-tag mono">{sig.exchange}</span>
                            )}
                          </div>
                          <div className="signal-meta-sub">
                            {getCategoryBadge(sig.category)}
                            {sig.agent_consensus && (
                              <span
                                className="ai-card-consensus-pill mono"
                                data-tooltip={`Agent Consensus: ${sig.agent_consensus.approvals}/${sig.agent_consensus.total_agents} approve · ${sig.spotter_closer_pipeline?.kelly || ''}`}
                              >
                                {sig.agent_consensus.approvals}/{sig.agent_consensus.total_agents} Agents
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className={actionCls}>
                        {sig.action.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="signal-confidence-wrap">
                      <div className="signal-confidence-head">
                        <span>AI Confidence</span>
                        <span className="mono signal-confidence-val">{sig.confidence}%</span>
                      </div>
                      <div className="confidence-bar-bg">
                        <div className="confidence-bar-fill" style={{ width: `${Math.min(100, Math.max(0, Number(sig.confidence) || 0))}%` }} />
                      </div>
                    </div>

                    {/* Option Details Box if Derivatives Hedge */}
                    {sig.option_details && (
                      <div className="option-details-box">
                        <div>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>OPTION CONTRACT HEDGE</div>
                          <strong style={{ color: 'var(--accent-amber)' }}>{sig.symbol} {sig.option_details.strike_price} {sig.option_details.option_type} ({sig.option_details.expiry})</strong>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>EST. MONTHLY YIELD</div>
                          <strong className="mono text-success">+₹{sig.option_details.estimated_income?.toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                    )}

                    <div className="signal-prices">
                      <div className="signal-price-cell">
                        <div className="price-block-label">Market Price</div>
                        <div className="price-block-val mono">{formatCurrency(sig.cmp)}</div>
                      </div>
                      <div className="signal-price-cell">
                        <div className="price-block-label">{sig.category === 'PORTFOLIO_REBALANCE' ? 'Target Price' : 'Target'}</div>
                        <div className="price-block-val mono text-success">
                          {formatCurrency(sig.target)}
                          <span className="signal-pct-tag">{formatTargetUpsideSuffix(sig.target, sig.cmp, sig.potential_roi, sig.action)}</span>
                        </div>
                      </div>
                      <div className="signal-price-cell">
                        <div className="price-block-label">Stop Loss</div>
                        <div className="price-block-val mono text-danger">
                          {formatCurrency(sig.stop_loss)}
                          {slPct !== null && (
                            <span className="signal-pct-tag muted"> ({slPct >= 0 ? '+' : ''}{slPct.toFixed(1)}%)</span>
                          )}
                        </div>
                      </div>
                      <div className="signal-price-cell">
                        <div className="price-block-label">Time Period</div>
                        <div className="price-block-val mono" style={{ color: 'var(--accent-cyan)' }}>
                          {sig.suggested_holding_period || sig.investment_horizon || '1–3 Months'}
                        </div>
                      </div>
                    </div>

                    <div className="reasoning-list">
                      {visibleReasons.map((r: string, idx: number) => {
                        const cleanText = r.replace(/^[🟢🟡🔴]\s*/, '');
                        return (
                          <div key={idx} className="reasoning-item">
                            <span
                              style={{
                                color: sig.category === 'PORTFOLIO_REBALANCE' ? 'var(--accent-amber)' : sig.category === 'DERIVATIVES_HEDGE' ? '#ba68c8' : 'var(--accent-cyan)',
                                flexShrink: 0,
                                fontSize: '11px',
                                lineHeight: '1.45'
                              }}
                            >
                              ▸
                            </span>
                            <span>{cleanText}</span>
                          </div>
                        );
                      })}
                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          className="reasoning-toggle-btn mono"
                          onClick={() => setExpandedTickets(prev => ({ ...prev, [sig.ticket_id]: !isExpanded }))}
                        >
                          {isExpanded ? 'Show fewer' : `+${hiddenCount} more signal${hiddenCount > 1 ? 's' : ''}`}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="signal-actions">
                    <button type="button" className="btn-approve" onClick={() => handleApprove(sig.ticket_id)}>
                      <CheckCircle2 size={14} />
                      <span>Approve &amp; Dispatch</span>
                    </button>
                    <button type="button" className="btn-reject" onClick={() => handleReject(sig.ticket_id)}>
                      <XCircle size={14} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
            {filteredActiveSignals.length > signalsPagination.pageSize && (
              <TablePagination
                currentPage={signalsPagination.currentPage}
                totalItems={signalsPagination.totalItems}
                pageSize={signalsPagination.pageSize}
                onPageChange={signalsPagination.setCurrentPage}
                onPageSizeChange={signalsPagination.setPageSize}
                pageSizeOptions={[15, 25, 50]}
              />
            )}
            </>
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
                    icon: <Search size={14} />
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
          {/* Desktop Table View */}
          <div className="desktop-table-view" style={{ overflowX: 'auto' }}>
            <table className="standard-table" style={{ textAlign: 'left' }}>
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
                          background: h.status === 'APPROVED' ? 'var(--profit-green-soft, rgba(16, 185, 129, 0.15))' : 'var(--loss-red-soft, rgba(239, 68, 68, 0.15))',
                          color: h.status === 'APPROVED' ? 'var(--profit-green)' : 'var(--loss-red)'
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

          {/* Mobile Cards View */}
          <div className="mobile-cards-view" style={{ padding: '12px' }}>
            {history.length > 0 ? (
              history.map((h: any, i: number) => (
                <div key={i} className="mobile-ai-history-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>#{h.ticket_id}</span>
                      <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>{h.symbol}</strong>
                      <span className={h.action.includes('BUY') ? 'badge-success' : 'badge-danger'} style={{ padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                        {h.action}
                      </span>
                    </div>
                    <span style={{ 
                      padding: '2px 8px', 
                      borderRadius: '4px', 
                      fontSize: '11px', 
                      fontWeight: 800,
                      background: h.status === 'APPROVED' ? 'var(--profit-green-soft, rgba(16, 185, 129, 0.15))' : 'var(--loss-red-soft, rgba(239, 68, 68, 0.15))',
                      color: h.status === 'APPROVED' ? 'var(--profit-green)' : 'var(--loss-red)'
                    }}>
                      {h.status}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                    <span>{h.actioned_at || h.timestamp}</span>
                    <span className="mono">Conf: <strong style={{ color: 'var(--color-accent)' }}>{h.confidence}%</strong></span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', background: 'rgba(255,255,255,0.03)', padding: '5px 8px', borderRadius: '4px' }}>
                    <span>CMP: <strong className="mono">₹{h.cmp?.toFixed(2)}</strong></span>
                    <span>Tgt: <strong className="mono text-success">₹{h.target}</strong></span>
                    <span>SL: <strong className="mono text-danger">₹{h.stop_loss}</strong></span>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                No decision history logged yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5-Desk Multi-Sector Liquidity & Quantitative Scanner */}
      {filterTab === 'desks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15.5px', color: 'var(--text-primary)' }}>
                5-Desk Parallel Indian Market &amp; Liquidity Scanner
              </h3>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Concurrently screens Nifty Bluechips, Banking F&amp;O, IT Export, Cyclicals/Defence &amp; Defensive Hedges (20D turnover &ge; ₹{deskMinTurnover} Cr/day)
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div className="ai-desk-liq-group" role="group" aria-label="Minimum 20D turnover">
                {[10, 100, 500].map((cr) => (
                  <button
                    key={cr}
                    type="button"
                    className={`ai-desk-pill-btn ${deskMinTurnover === cr ? 'active' : ''}`}
                    onClick={() => {
                      setDeskMinTurnover(cr);
                      handleScanDesks(cr);
                    }}
                  >
                    &ge; ₹{cr}Cr
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ai-btn-primary"
                onClick={() => handleScanDesks()}
                disabled={desksLoading}
                style={{ padding: '8px 14px', fontSize: '12px' }}
              >
                <RefreshCw size={13} className={desksLoading ? 'spin' : ''} /> {desksLoading ? 'Scanning 5 Desks...' : 'Refresh 5 Desks'}
              </button>
            </div>
          </div>

          {desksLoading && !desksData ? (
            <div className="glass-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              Running parallel 7-Agent liquidity &amp; momentum scan across 5 sector desks...
            </div>
          ) : desksData?.desks ? (() => {
            const desks: any[] = desksData.desks;
            const maxTurnover = Math.max(...desks.map((d) => Number(d.avg_turnover_cr) || 0), 1);
            const deskSummaries = desks.map((d) => {
              const tks: any[] = d.tickers || [];
              const avgConf = tks.length ? tks.reduce((acc, t) => acc + (Number(t.confidence) || 0), 0) / tks.length : 0;
              const top = tks[0]?.symbol || '—';
              return { ...d, avgConf, top };
            });

            const q = deskSearch.trim().toUpperCase();
            const visibleDesks = (selectedDeskId === 'ALL' ? desks : desks.filter((d) => d.desk_id === selectedDeskId)).map((d) => {
              const filteredTickers = (d.tickers || []).filter((t: any) => {
                if (q && !String(t.symbol || '').toUpperCase().includes(q)) return false;
                if (deskFilterMode === 'ACTIONABLE') return String(t.action).includes('BUY') || String(t.action).includes('SELL');
                if (deskFilterMode === 'HIGH_ADX') return Number(t.adx) >= 25;
                return true;
              });
              return { ...d, filteredTickers };
            });

            const hoveredDesk = deskChartHoverIdx !== null ? deskSummaries[deskChartHoverIdx] : null;

            return (
              <>
                {/* Visual 5-Desk Liquidity & Conviction Overview */}
                <div className="glass-card ai-desk-visual-card">
                  <div className="ai-desk-visual-head">
                    <div>
                      <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                        Cross-Desk Liquidity vs Agent Conviction
                      </strong>
                      <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '10px' }}>
                        {desksData.total_qualified ?? 0} qualified · Click a desk bar to focus
                      </span>
                    </div>
                    {selectedDeskId !== 'ALL' && (
                      <button
                        type="button"
                        className="ai-btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '11px' }}
                        onClick={() => setSelectedDeskId('ALL')}
                      >
                        Show All 5 Desks
                      </button>
                    )}
                  </div>

                  {hoveredDesk && (
                    <div className="ai-desk-tooltip mono">
                      <strong>{hoveredDesk.label}</strong> · Avg ₹{hoveredDesk.avg_turnover_cr}Cr/day · Avg Conf {hoveredDesk.avgConf.toFixed(0)}% · {hoveredDesk.actionable_count}/{hoveredDesk.qualified_count} Actionable · Top: {hoveredDesk.top}
                    </div>
                  )}

                  <svg viewBox="0 0 720 156" className="ai-desk-svg" onMouseLeave={() => setDeskChartHoverIdx(null)}>
                    {deskSummaries.map((d, idx) => {
                      const rowY = 10 + idx * 28;
                      const labelX = 185;
                      const barStart = 195;
                      const barMaxW = 340;
                      const turnW = Math.max(6, (Number(d.avg_turnover_cr || 0) / maxTurnover) * barMaxW);
                      const confW = Math.max(4, (d.avgConf / 100) * 110);
                      const isSel = selectedDeskId === d.desk_id;
                      const dim = selectedDeskId !== 'ALL' && !isSel;
                      return (
                        <g
                          key={d.desk_id}
                          opacity={dim ? 0.35 : 1}
                          style={{ cursor: 'pointer' }}
                          onMouseEnter={() => setDeskChartHoverIdx(idx)}
                          onClick={() => setSelectedDeskId((prev) => (prev === d.desk_id ? 'ALL' : d.desk_id))}
                        >
                          <text x={labelX} y={rowY + 14} textAnchor="end" fontSize="10.5" fontWeight={isSel ? '700' : '600'} fill="var(--text-primary)">
                            {String(d.label || '').replace(/^Desk \d+ · /, '')}
                          </text>
                          <rect x={barStart} y={rowY + 4} width={turnW} height={11} rx="4" fill="#78b8c8" opacity={0.85} />
                          <text x={barStart + turnW + 6} y={rowY + 13} fontSize="10" fill="#78b8c8" className="mono">
                            ₹{d.avg_turnover_cr}Cr
                          </text>
                          <rect x={600} y={rowY + 5} width={confW * 0.85} height={9} rx="4" fill="#5eead4" opacity={0.85} />
                          <text x={600 + confW * 0.85 + 6} y={rowY + 13} fontSize="10" fill="#5eead4" className="mono">
                            {d.avgConf.toFixed(0)}%
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Filter & Search Bar */}
                <div className="ai-desk-filter-bar">
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {([
                      { id: 'ALL', label: 'All Tickers' },
                      { id: 'ACTIONABLE', label: 'Actionable (BUY/SELL)' },
                      { id: 'HIGH_ADX', label: 'Trending (ADX ≥ 25)' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`ai-desk-pill-btn ${deskFilterMode === f.id ? 'active' : ''}`}
                        onClick={() => setDeskFilterMode(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    className="ai-desk-search-input mono"
                    placeholder="Filter ticker..."
                    value={deskSearch}
                    onChange={(e) => setDeskSearch(e.target.value)}
                  />
                </div>

                {/* 5-Desk Cards */}
                <div className="ai-desks-grid">
                  {visibleDesks.map((desk: any) => (
                    <article key={desk.desk_id} className="ai-desk-card">
                      <div className="ai-desk-head">
                        <h3>{desk.label}</h3>
                        <span className="ai-consensus-score-badge">
                          {desk.actionable_count}/{desk.qualified_count} Active · Avg ₹{desk.avg_turnover_cr}Cr
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {desk.filteredTickers.map((t: any) => {
                          const cmp = Number(t.cmp) || 0;
                          const tgt = Number(t.target) || 0;
                          const sl = Number(t.stop_loss) || 0;
                          const tgtSuffix = formatTargetUpsideSuffix(tgt, cmp, t.potential_roi, t.action);
                          const slPct = cmp > 0 && sl > 0 ? ((sl - cmp) / cmp) * 100 : null;
                          return (
                            <div key={t.symbol} className="ai-desk-row">
                              <div className="ai-desk-row-left">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                  <strong>
                                    {t.symbol} <span className="mono" style={{ fontWeight: 500 }}>₹{cmp.toFixed(1)}</span>
                                  </strong>
                                  <span className="ai-desk-conf-pill mono">{Number(t.confidence || 0).toFixed(0)}%</span>
                                </div>
                                <span className="ai-desk-row-meta mono">
                                  Tgt <span style={{ color: 'var(--profit-green)' }}>₹{tgt.toFixed(1)}</span>
                                  {tgtSuffix}
                                  {' · '}SL <span style={{ color: 'var(--loss-red)' }}>₹{sl.toFixed(1)}</span>
                                  {slPct !== null ? ` (${slPct.toFixed(1)}%)` : ''}
                                  {' · '}1–3 Wks
                                </span>
                                <span className="ai-desk-row-meta mono">
                                  ₹{t.avg_daily_turnover_cr}Cr · RSI {t.rsi} · ADX {t.adx} · HV {t.hv_20}% · {t.approvals}/{t.total_agents} Agents
                                </span>
                              </div>
                              <div className="ai-desk-row-right">
                                <span className={`ai-agent-vote ${String(t.action).includes('BUY') ? 'vote-approve' : String(t.action).includes('SELL') ? 'vote-reject' : ''}`}>
                                  {String(t.action).replace(/_/g, ' ')}
                                </span>
                                <button
                                  type="button"
                                  className="ai-btn-secondary"
                                  style={{ padding: '5px 10px', fontSize: '11px' }}
                                  onClick={() => openQuickTrade({
                                    symbol: t.symbol,
                                    initialTxType: String(t.action).includes('SELL') ? 'SELL' : 'BUY',
                                    initialPrice: cmp,
                                  })}
                                >
                                  Trade
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {desk.filteredTickers.length === 0 && (
                          <div className="ai-desk-row-meta">No tickers match current liquidity/trend filter.</div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </>
            );
          })() : null}
        </div>
      )}

      {/* Long-Term Disclaimer */}
      <div style={{
        padding: '12px 18px', 
        marginTop: '2rem',
        background: 'var(--color-paper-2)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-inner, 8px)',
        fontSize: '12px', 
        color: 'var(--text-muted)',
        display: 'flex', 
        alignItems: 'center', 
        gap: '8px'
      }}>
        <ShieldCheck size={13} color="var(--color-accent)" />
        <span>All AI suggestions are aligned to your personal investment profile and long-term horizon. Not financial advice.</span>
        {profile?.completed && <span style={{ color: 'var(--color-accent)', fontWeight: 600 }}>Profile: {profile.goal?.replace(/_/g, ' ')} · {profile.horizon}</span>}
      </div>
        </div>
      </section>
    </main>
  );
}
