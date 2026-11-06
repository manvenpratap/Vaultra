import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PortfolioTable } from '../components/PortfolioTable';
import '../components/PortfolioTable.css';
import { QuickTradeDrawer } from '../components/QuickTradeDrawer';
import { FamilyWealthAnalyzer } from '../components/FamilyWealthAnalyzer';
import { AuctionYieldScanner } from '../components/AuctionYieldScanner';
import { ScopeIndicatorBanner } from '../components/ScopeIndicatorBanner';
import { EmptyState, NoSearchResults } from '../components/common/StateView';
import { BrokerLogo } from '../components/BrokerLogo';
import { MFOverlapAnalyzer } from '../components/MFOverlapAnalyzer';
import { GrowthTrajectoryChart } from '../components/GrowthTrajectoryChart';
import { FamilyRebalancingSection } from '../components/FamilyRebalancingSection';
import { RiskCenter } from './RiskCenter';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import { useAppModal } from '../context/AppModalContext';
import { 
  fetchHoldings, 
  fetchMFHoldings, 
  fetchPositions, 
  fetchPortfolioSummary, 
  fetchPortfolioAnalyzer, 
  fetchSips, 
  fetchOpenOrders, 
  placeMFOrder, 
  placeMFSIP, 
  cancelMFSIP, 
  modifyMFSIP, 
  cancelOrder,
  fetchRiskTrajectory,
  updateWeights
} from '../utils/api';
import { Holding, MFHolding, Position, PortfolioSummary, Account, SIPItem, OpenOrder } from '../types';
import { formatCurrency, formatPercent, getPnlClass, calculateSipCommitment, getMonthlySipEquivalent } from '../utils/formatters';
import { OrderPreFlightModal, PreFlightInstruction } from '../components/common/OrderPreFlightModal';
import { 
  Layers, Activity, PieChart, BarChart3, Calendar, Clock, Plus, 
  RefreshCw, X, Play, Pause, AlignJustify, LayoutList, GanttChart,
  Search, ChevronRight, ChevronDown, ChevronsDownUp, ChevronsUpDown, ArrowUpDown, Gavel,
  Wallet, Percent, ArrowDown, ShieldAlert, Scale
} from 'lucide-react';
import './Portfolio.css';

export function Portfolio() {
  const {
    scope,
    selectedAccountId,
    activeAccount,
    accounts,
    setIndividualScope,
  } = usePortfolioScope();

  const { showSuccess, showError, showConfirm } = useAppModal();

  const [mfModalState, setMfModalState] = useState<{ isOpen: boolean; mode: 'buy' | 'redeem' | 'sip'; symbol?: string; accountId?: string } | null>(null);
  const [tradeModal, setTradeModal] = useState<{ isOpen: boolean; symbol: string; side: 'BUY' | 'SELL'; price: number; quantity?: number }>({ isOpen: false, symbol: 'NIFTY 50', side: 'BUY', price: 0, quantity: undefined });
  const [mfForm, setMfForm] = useState({ symbol: '', amount: 1000, qty: 0, type: 'amount', freq: 'monthly', date: 1, accountId: '' });
  const [mfLoading, setMfLoading] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');

  const [trajectoryData, setTrajectoryData] = useState<any>(null);
  const [targetWeights, setTargetWeights] = useState<Record<string, number>>({});
  const [isSavingTargets, setIsSavingTargets] = useState(false);

  type PortfolioTab = 'holdings' | 'mf' | 'sips' | 'analyzer' | 'risk' | 'rebalance' | 'positions' | 'open_orders' | 'auctions';

  const [activeTab, setActiveTab] = useState<PortfolioTab>(() => {
    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const qTab = search.get('tab');
      if (qTab && ['holdings', 'mf', 'sips', 'analyzer', 'risk', 'rebalance', 'positions', 'open_orders', 'auctions'].includes(qTab)) {
        return qTab as PortfolioTab;
      }
      if (window.location.hash) {
        const h = window.location.hash.replace(/^#/, '').toLowerCase();
        if (['holdings', 'mf', 'sips', 'analyzer', 'risk', 'rebalance', 'positions', 'open_orders', 'auctions'].includes(h)) {
          return h as PortfolioTab;
        }
      }
    }
    return 'holdings';
  });

  const [isDetailedCollapsed, setIsDetailedCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const qTab = search.get('tab');
      if (qTab && ['holdings', 'mf', 'sips', 'analyzer', 'risk', 'rebalance', 'positions', 'open_orders', 'auctions'].includes(qTab)) {
        return false;
      }
      if (window.location.hash) {
        const h = window.location.hash.replace(/^#/, '').toLowerCase();
        if (['holdings', 'mf', 'sips', 'analyzer', 'risk', 'rebalance', 'positions', 'open_orders', 'auctions'].includes(h)) {
          return false;
        }
      }
    }
    return true;
  });

  useEffect(() => {
    if (urlTab && ['holdings', 'mf', 'sips', 'analyzer', 'risk', 'rebalance', 'positions', 'open_orders', 'auctions'].includes(urlTab)) {
      setActiveTab(urlTab as PortfolioTab);
      setIsDetailedCollapsed(false);
    }
  }, [urlTab]);

  useEffect(() => {
    fetchRiskTrajectory(selectedAccountId || 'ALL')
      .then(d => setTrajectoryData(d))
      .catch(() => {});
  }, [selectedAccountId]);

  useEffect(() => {
    if (accounts.length > 0) {
      const initial: Record<string, number> = {};
      accounts.forEach(acc => {
        initial[acc.id] = (acc as any).allocationWeight !== undefined ? (acc as any).allocationWeight : ((acc as any).allocation_weight ?? 0);
      });
      setTargetWeights(initial);
    }
  }, [accounts]);

  const totalTargetSum = useMemo(() => {
    return Object.values(targetWeights).reduce((a, b) => a + (Number(b) || 0), 0);
  }, [targetWeights]);

  const isTargetSumValid = Math.abs(totalTargetSum - 100) < 0.01;

  const handleTargetWeightChange = (accId: string, val: number) => {
    setTargetWeights(prev => ({ ...prev, [accId]: val }));
  };

  const handleEqualize = () => {
    if (!accounts.length) return;
    const count = accounts.length;
    const base = Math.floor(1000 / count) / 10;
    const remainder = Math.round((100 - base * count) * 10) / 10;
    const next: Record<string, number> = {};
    accounts.forEach((acc, i) => {
      next[acc.id] = i === 0 ? Math.round((base + remainder) * 10) / 10 : base;
    });
    setTargetWeights(next);
  };

  const handleResetToHoldings = () => {
    const totalVal = accounts.reduce((acc, a) => acc + (a.holdingsValue || 0), 0);
    if (totalVal <= 0) return;
    const next: Record<string, number> = {};
    accounts.forEach(acc => {
      const pct = Math.round(((acc.holdingsValue || 0) / totalVal) * 1000) / 10;
      next[acc.id] = pct;
    });
    setTargetWeights(next);
  };

  const handleSaveRebalanceTargets = async () => {
    if (!isTargetSumValid) {
      showError({
        title: 'Target Allocations Invalid',
        badge: 'REBALANCE // VALIDATION_ERROR',
        message: 'The sum of all vault target weights must equal exactly 100.0% before saving.',
        actionLabel: 'Understood'
      });
      return;
    }
    try {
      setIsSavingTargets(true);
      await updateWeights(targetWeights);
      showSuccess({
        title: 'Target Allocations Saved',
        badge: 'REBALANCE // COMMITTED',
        message: 'Family vault weights have been updated and synchronized.',
        actionLabel: 'Dismiss'
      });
    } catch (err: any) {
      showError({
        title: 'Failed to Save Allocations',
        badge: 'REBALANCE // ERROR',
        message: err?.message || 'Failed to update target weights',
        actionLabel: 'Dismiss'
      });
    } finally {
      setIsSavingTargets(false);
    }
  };

  const handleSwitchTabAndScroll = useCallback((tab: PortfolioTab) => {
    setIsDetailedCollapsed(false);
    setActiveTab(tab);
    setSearchParams({ tab });
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById('portfolio-tabs-section');
        if (el) {
          const shell = el.closest('.portfolio-page-shell') as HTMLElement | null;
          if (shell) {
            const elRect = el.getBoundingClientRect();
            const shellRect = shell.getBoundingClientRect();
            const targetScroll = elRect.top - shellRect.top + shell.scrollTop - 12;
            shell.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
          } else {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }, 50);
    }
  }, [setSearchParams]);
  const [density, setDensity] = useState<'compact' | 'default' | 'comfortable'>('default');
  const [expandedMfId, setExpandedMfId] = useState<string | null>(null);
  const [expandedSipId, setExpandedSipId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [mfHoldings, setMfHoldings] = useState<MFHolding[]>([]);
  const [sips, setSips] = useState<SIPItem[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [preFlightInstruction, setPreFlightInstruction] = useState<PreFlightInstruction | null>(null);
  const [isSubmittingPreFlight, setIsSubmittingPreFlight] = useState(false);
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [analyzerData, setAnalyzerData] = useState<any>(null);

  const loadData = useCallback(async (refresh: boolean = false) => {
    try {
      const [h, mf, s, p, o, sum] = await Promise.all([
        fetchHoldings(selectedAccountId),
        fetchMFHoldings(selectedAccountId),
        fetchSips(selectedAccountId, refresh),
        fetchPositions(selectedAccountId),
        fetchOpenOrders(selectedAccountId),
        fetchPortfolioSummary(selectedAccountId),
      ]);
      setHoldings(h);
      setMfHoldings(mf);
      setSips(s);
      setPositions(p);
      setOpenOrders(o);
      setSummary(sum);
    } catch (err: any) {
      console.warn('[Portfolio] Data load notice:', err?.message || err);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    fetchPortfolioAnalyzer().then(setAnalyzerData).catch(err => console.warn('[Portfolio] Analyzer notice:', err?.message || err));
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleMfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfLoading(true);
    try {
      if (mfModalState?.mode === 'sip') {
        await placeMFSIP({
          account_id: mfForm.accountId,
          tradingsymbol: mfForm.symbol.toUpperCase(),
          amount: mfForm.amount,
          frequency: mfForm.freq,
          instalment_day: mfForm.date
        });
        setMfModalState(null);
        await loadData(true);
        showSuccess({
          title: 'SIP Registered Successfully',
          badge: 'MUTUAL_FUND_SIP // CREATED',
          message: `Systematic Investment Plan for ${mfForm.symbol.toUpperCase()} has been registered.`,
          receipt: [
            { label: 'SCHEME', value: mfForm.symbol.toUpperCase() },
            { label: 'AMOUNT', value: `₹${mfForm.amount.toLocaleString('en-IN')}` },
            { label: 'FREQUENCY', value: mfForm.freq.toUpperCase() },
            { label: 'INSTALLMENT DAY', value: `${mfForm.date}th of month` },
            { label: 'VAULT ACCOUNT', value: mfForm.accountId },
          ]
        });
      } else {
        const mode = mfModalState?.mode === 'buy' ? 'BUY' : 'REDEEM';
        await placeMFOrder({
          account_id: mfForm.accountId,
          tradingsymbol: mfForm.symbol.toUpperCase(),
          transaction_type: mfModalState?.mode === 'buy' ? 'BUY' : 'SELL',
          ...(mfForm.type === 'amount' ? { amount: mfForm.amount } : { quantity: mfForm.qty })
        });
        setMfModalState(null);
        await loadData(true);
        showSuccess({
          title: `Mutual Fund ${mode === 'BUY' ? 'Purchase' : 'Redemption'} Executed`,
          badge: `MUTUAL_FUND // ${mode}`,
          message: `${mode === 'BUY' ? 'Purchase' : 'Redemption'} order for ${mfForm.symbol.toUpperCase()} placed successfully.`,
          receipt: [
            { label: 'SCHEME', value: mfForm.symbol.toUpperCase() },
            { label: 'TRANSACTION', value: mode },
            { label: 'VALUE / QTY', value: mfForm.type === 'amount' ? `₹${mfForm.amount.toLocaleString('en-IN')}` : `${mfForm.qty} units` },
            { label: 'VAULT ACCOUNT', value: mfForm.accountId },
          ]
        });
      }
    } catch (err: any) {
      showError({
        title: 'Mutual Fund Order Failed',
        badge: 'MUTUAL_FUND // ORDER_ERROR',
        message: err.message || 'Broker could not process this transaction.'
      });
    } finally {
      setMfLoading(false);
    }
  };

  const handleCancelSip = (sipId: string, accId: string, fundName?: string) => {
    showConfirm({
      title: 'Cancel Recurring SIP Commitment?',
      badge: 'SIP_CANCELLATION // CONFIRMATION',
      message: `Are you sure you want to cancel the active SIP for ${fundName || sipId}? This will terminate future scheduled debits for this scheme across vault ${accId}.`,
      confirmLabel: 'Confirm & Cancel SIP',
      cancelLabel: 'Keep Active',
      danger: true,
      onConfirm: async () => {
        try {
          await cancelMFSIP(sipId, accId);
          // Instant optimistic removal
          setSips(prev => prev.filter(s => (s.sip_id || (s as any).sipId) !== sipId));
          loadData(true);
          showSuccess({
            title: 'SIP Cancelled Successfully',
            badge: 'SIP_CANCELLATION // EXECUTED',
            message: `The SIP commitment for ${fundName || sipId} has been cancelled. No further debits will occur.`,
            receipt: [
              { label: 'SIP ID', value: sipId },
              { label: 'SCHEME', value: fundName || sipId },
              { label: 'STATUS', value: 'CANCELLED' },
              { label: 'VAULT ACCOUNT', value: accId },
            ]
          });
        } catch (err: any) {
          showError({
            title: 'Failed to Cancel SIP',
            badge: 'SIP_CANCELLATION // ERROR',
            message: err.message || 'Broker rejected SIP cancellation request.'
          });
        }
      }
    });
  };

  const handlePauseSip = async (sipId: string, accId: string, currentStatus: string, fundName?: string) => {
    const isCurrentlyActive = (currentStatus || '').toUpperCase() === 'ACTIVE';
    const nextStatus = isCurrentlyActive ? 'PAUSED' : 'ACTIVE';

    // 1. Instant optimistic state update
    setSips(prev => prev.map(s => {
      const id = s.sip_id || (s as any).sipId;
      if (id === sipId) {
        return { ...s, status: nextStatus };
      }
      return s;
    }));

    try {
      await modifyMFSIP({ 
        account_id: accId, 
        sip_id: sipId, 
        status: isCurrentlyActive ? 'paused' : 'active' 
      });

      // 2. Refetch in background with cache invalidation
      loadData(true);

      // 3. Integrated celebratory modal
      showSuccess({
        title: `SIP ${nextStatus === 'PAUSED' ? 'Paused' : 'Resumed'} Successfully`,
        badge: `SIP_SCHEDULE // ${nextStatus}`,
        message: `Recurring monthly investment commitment has been ${nextStatus.toLowerCase()}.`,
        receipt: [
          { label: 'SIP ID', value: sipId },
          { label: 'SCHEME', value: fundName || sipId },
          { label: 'NEW STATUS', value: nextStatus },
          { label: 'VAULT ACCOUNT', value: accId },
        ]
      });
    } catch (err: any) {
      // Rollback on error
      setSips(prev => prev.map(s => {
        const id = s.sip_id || (s as any).sipId;
        if (id === sipId) {
          return { ...s, status: currentStatus };
        }
        return s;
      }));
      showError({
        title: `Failed to ${isCurrentlyActive ? 'Pause' : 'Resume'} SIP`,
        badge: 'SIP_SCHEDULE // ERROR',
        message: err.message || 'Broker could not modify SIP status.'
      });
    }
  };

  const totalMfInvested = mfHoldings.reduce((sum, m) => sum + (m.invested_amount || m.investedAmount || 0), 0);
  const totalMfValue = mfHoldings.reduce((sum, m) => sum + (m.current_value || m.currentValue || 0), 0);
  const totalMfPnl = mfHoldings.reduce((sum, m) => sum + (m.pnl || 0), 0);
  const mfPnlPct = totalMfInvested > 0 ? (totalMfPnl / totalMfInvested) * 100 : 0;

  const totalEquityInvested = holdings.reduce((s, h) => s + (h.qty * (h.avgPrice || (h as any).avg_price || 0)), 0);
  const totalEquityValue = holdings.reduce((s, h) => s + (h.qty * (h.currentPrice || (h as any).current_price || 0)), 0);
  const totalEquityPnl = totalEquityValue - totalEquityInvested;
  const equityPnlPct = totalEquityInvested > 0 ? (totalEquityPnl / totalEquityInvested) * 100 : 0;

  const totalPortfolioValue = summary?.totalValue || (totalEquityValue + totalMfValue);
  const totalPortfolioInvested = summary?.totalInvested || (totalEquityInvested + totalMfInvested);
  const totalPortfolioPnl = summary?.totalPnl !== undefined ? summary.totalPnl : (totalPortfolioValue - totalPortfolioInvested);
  const portfolioPnlPct = totalPortfolioInvested > 0 ? (totalPortfolioPnl / totalPortfolioInvested) * 100 : 0;
  const equityWeightPct = totalPortfolioValue > 0 ? (totalEquityValue / totalPortfolioValue) * 100 : 0;
  const mfWeightPct = totalPortfolioValue > 0 ? (totalMfValue / totalPortfolioValue) * 100 : 0;

  const overallSipCommitment = useMemo(() => calculateSipCommitment(sips), [sips]);

  const topHoldings = useMemo(() => {
    return [...holdings]
      .sort((a, b) => {
        const valA = a.qty * (a.currentPrice || (a as any).current_price || 0);
        const valB = b.qty * (b.currentPrice || (b as any).current_price || 0);
        return valB - valA;
      })
      .slice(0, 3);
  }, [holdings]);

  const selectedAccountLabel = scope === 'consolidated' 
    ? 'CONSOLIDATED (ALL FAMILY ACCOUNTS)' 
    : activeAccount ? `${activeAccount.label} (${activeAccount.broker.toUpperCase()} - ${activeAccount.userId})` : selectedAccountId;

  // ── Mutual Funds Search, Sorting & Collapsible State ────────────────────────
  const [isDefaultTablesCollapsed, setIsDefaultTablesCollapsed] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('multitrader_tables_collapsed_default') !== 'false' : true;
  });

  useEffect(() => {
    const handleStorage = () => {
      setIsDefaultTablesCollapsed(localStorage.getItem('multitrader_tables_collapsed_default') !== 'false');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const [mfFilter, setMfFilter] = useState('');
  const [mfSortCol, setMfSortCol] = useState<'fundName' | 'units' | 'invested' | 'currentValue' | 'pnl'>('currentValue');
  const [mfSortAsc, setMfSortAsc] = useState(false);
  const [mfCollapsedGroups, setMfCollapsedGroups] = useState<Set<string>>(new Set());
  const [hasInitMfCollapse, setHasInitMfCollapse] = useState(false);

  // ── SIPs Search, Sorting & Collapsible State ────────────────────────────────
  const [sipsFilter, setSipsFilter] = useState('');
  const [sipsSortCol, setSipsSortCol] = useState<'fundName' | 'amount' | 'date' | 'installments' | 'status'>('amount');
  const [sipsSortAsc, setSipsSortAsc] = useState(false);
  const [sipsCollapsedGroups, setSipsCollapsedGroups] = useState<Set<string>>(new Set());
  const [hasInitSipsCollapse, setHasInitSipsCollapse] = useState(false);

  // ── Open Orders Search & Collapsible State ──────────────────────────────────
  const [ordersFilter, setOrdersFilter] = useState('');
  const [ordersCollapsedGroups, setOrdersCollapsedGroups] = useState<Set<string>>(new Set());
  const [hasInitOrdersCollapse, setHasInitOrdersCollapse] = useState(false);

  // ── Filtered & Grouped Mutual Funds ─────────────────────────────────────────
  const filteredMfHoldings = useMemo(() => {
    if (!mfFilter.trim()) return mfHoldings;
    const term = mfFilter.toLowerCase().trim();
    return mfHoldings.filter(mf => 
      (mf.fund_name || mf.fundName || '').toLowerCase().includes(term) ||
      (mf.tradingsymbol || mf.symbol || '').toLowerCase().includes(term) ||
      (mf.folio || (mf as any).folio_number || (mf as any).folioNumber || '').toLowerCase().includes(term) ||
      (mf.isin || '').toLowerCase().includes(term)
    );
  }, [mfHoldings, mfFilter]);

  const mfByAccount = useMemo(() => {
    const grouped = filteredMfHoldings.reduce((acc: Record<string, MFHolding[]>, mf) => {
      const key = mf.account_id || (mf as any).accountId || 'default';
      if (!acc[key]) acc[key] = [];
      acc[key].push(mf);
      return acc;
    }, {});

    Object.keys(grouped).forEach(accId => {
      grouped[accId].sort((a, b) => {
        let valA = 0;
        let valB = 0;
        const invA = a.invested_amount || a.investedAmount || (a.quantity * (a.average_nav || a.averageNav || 0));
        const invB = b.invested_amount || b.investedAmount || (b.quantity * (b.average_nav || b.averageNav || 0));
        const curA = a.current_value || a.currentValue || (a.quantity * (a.last_nav || a.lastNav || 0));
        const curB = b.current_value || b.currentValue || (b.quantity * (b.last_nav || b.lastNav || 0));

        if (mfSortCol === 'fundName') {
          const nameA = (a.fund_name || a.fundName || '').toLowerCase();
          const nameB = (b.fund_name || b.fundName || '').toLowerCase();
          return mfSortAsc ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
        } else if (mfSortCol === 'units') {
          valA = a.quantity || 0;
          valB = b.quantity || 0;
        } else if (mfSortCol === 'invested') {
          valA = invA;
          valB = invB;
        } else if (mfSortCol === 'pnl') {
          valA = a.pnl || 0;
          valB = b.pnl || 0;
        } else {
          valA = curA;
          valB = curB;
        }
        return mfSortAsc ? valA - valB : valB - valA;
      });
    });

    return grouped;
  }, [filteredMfHoldings, mfSortCol, mfSortAsc]);

  const allMfAccountKeys = useMemo(() => Object.keys(mfByAccount), [mfByAccount]);
  const isAllMfCollapsed = allMfAccountKeys.length > 0 && allMfAccountKeys.every(k => mfCollapsedGroups.has(k));

  useEffect(() => {
    if (!hasInitMfCollapse && allMfAccountKeys.length > 0) {
      if (isDefaultTablesCollapsed) {
        setMfCollapsedGroups(new Set(allMfAccountKeys));
      }
      setHasInitMfCollapse(true);
    }
  }, [allMfAccountKeys, hasInitMfCollapse, isDefaultTablesCollapsed]);

  const toggleMfGroupCollapse = (groupId: string) => {
    setMfCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleMfCollapseAll = () => {
    if (isAllMfCollapsed) {
      setMfCollapsedGroups(new Set());
    } else {
      setMfCollapsedGroups(new Set(allMfAccountKeys));
    }
  };

  const handleMfSort = (col: 'fundName' | 'units' | 'invested' | 'currentValue' | 'pnl') => {
    if (mfSortCol === col) {
      setMfSortAsc(!mfSortAsc);
    } else {
      setMfSortCol(col);
      setMfSortAsc(col === 'fundName');
    }
  };

  // ── Filtered & Grouped SIPs ─────────────────────────────────────────────────
  const filteredSips = useMemo(() => {
    if (!sipsFilter.trim()) return sips;
    const term = sipsFilter.toLowerCase().trim();
    return sips.filter(s => 
      (s.fund_name || s.fundName || '').toLowerCase().includes(term) ||
      (s.tradingsymbol || s.symbol || '').toLowerCase().includes(term) ||
      (s.sip_id || (s as any).sipId || '').toLowerCase().includes(term) ||
      (s.broker || '').toLowerCase().includes(term)
    );
  }, [sips, sipsFilter]);

  const sipsByAccount = useMemo(() => {
    const grouped = filteredSips.reduce((acc: Record<string, SIPItem[]>, s) => {
      const key = s.account_id || (s as any).accountId || 'default';
      if (!acc[key]) acc[key] = [];
      acc[key].push(s);
      return acc;
    }, {});

    Object.keys(grouped).forEach(accId => {
      grouped[accId].sort((a, b) => {
        if (sipsSortCol === 'fundName') {
          const nameA = (a.fund_name || a.fundName || '').toLowerCase();
          const nameB = (b.fund_name || b.fundName || '').toLowerCase();
          return sipsSortAsc ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
        } else if (sipsSortCol === 'date') {
          const dateA = a.next_trigger_date || a.nextTriggerDate || '';
          const dateB = b.next_trigger_date || b.nextTriggerDate || '';
          return sipsSortAsc ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
        } else if (sipsSortCol === 'status') {
          const stA = a.status || '';
          const stB = b.status || '';
          return sipsSortAsc ? stA.localeCompare(stB) : stB.localeCompare(stA);
        } else if (sipsSortCol === 'installments') {
          const instA = a.completed_installments || a.completedInstallments || 0;
          const instB = b.completed_installments || b.completedInstallments || 0;
          return sipsSortAsc ? instA - instB : instB - instA;
        } else {
          const amtA = a.installment_amount || a.installmentAmount || 0;
          const amtB = b.installment_amount || b.installmentAmount || 0;
          return sipsSortAsc ? amtA - amtB : amtB - amtA;
        }
      });
    });

    return grouped;
  }, [filteredSips, sipsSortCol, sipsSortAsc]);

  const allSipsAccountKeys = useMemo(() => Object.keys(sipsByAccount), [sipsByAccount]);
  const isAllSipsCollapsed = allSipsAccountKeys.length > 0 && allSipsAccountKeys.every(k => sipsCollapsedGroups.has(k));

  useEffect(() => {
    if (!hasInitSipsCollapse && allSipsAccountKeys.length > 0) {
      if (isDefaultTablesCollapsed) {
        setSipsCollapsedGroups(new Set(allSipsAccountKeys));
      }
      setHasInitSipsCollapse(true);
    }
  }, [allSipsAccountKeys, hasInitSipsCollapse, isDefaultTablesCollapsed]);

  const toggleSipsGroupCollapse = (groupId: string) => {
    setSipsCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleSipsCollapseAll = () => {
    if (isAllSipsCollapsed) {
      setSipsCollapsedGroups(new Set());
    } else {
      setSipsCollapsedGroups(new Set(allSipsAccountKeys));
    }
  };

  const handleSipsSort = (col: 'fundName' | 'amount' | 'date' | 'installments' | 'status') => {
    if (sipsSortCol === col) {
      setSipsSortAsc(!sipsSortAsc);
    } else {
      setSipsSortCol(col);
      setSipsSortAsc(col === 'fundName');
    }
  };

  // ── Filtered & Grouped Open Orders ──────────────────────────────────────────
  const filteredOrders = useMemo(() => {
    if (!ordersFilter.trim()) return openOrders;
    const term = ordersFilter.toLowerCase().trim();
    return openOrders.filter(o => 
      (o.symbol || (o as any).tradingsymbol || '').toLowerCase().includes(term) ||
      (o.order_id || (o as any).orderId || '').toLowerCase().includes(term)
    );
  }, [openOrders, ordersFilter]);

  const openOrdersByAccount = useMemo(() => {
    const grouped = filteredOrders.reduce((acc: Record<string, OpenOrder[]>, o: OpenOrder) => {
      const key = o.account_id || (o as any).accountId || (o as any).broker || 'default';
      if (!acc[key]) acc[key] = [];
      acc[key].push(o);
      return acc;
    }, {});
    return grouped;
  }, [filteredOrders]);

  const totalOpenOrdersValue = useMemo(() => {
    return openOrders.reduce((sum, ord) => sum + ((ord.price || 0) * (ord.quantity || ord.qty || 0)), 0);
  }, [openOrders]);

  const allOrdersAccountKeys = useMemo(() => Object.keys(openOrdersByAccount), [openOrdersByAccount]);
  const isAllOrdersCollapsed = allOrdersAccountKeys.length > 0 && allOrdersAccountKeys.every(k => ordersCollapsedGroups.has(k));

  useEffect(() => {
    if (!hasInitOrdersCollapse && allOrdersAccountKeys.length > 0) {
      if (isDefaultTablesCollapsed) {
        setOrdersCollapsedGroups(new Set(allOrdersAccountKeys));
      }
      setHasInitOrdersCollapse(true);
    }
  }, [allOrdersAccountKeys, hasInitOrdersCollapse, isDefaultTablesCollapsed]);

  const toggleOrdersGroupCollapse = (groupId: string) => {
    setOrdersCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleToggleOrdersCollapseAll = () => {
    if (isAllOrdersCollapsed) {
      setOrdersCollapsedGroups(new Set());
    } else {
      setOrdersCollapsedGroups(new Set(allOrdersAccountKeys));
    }
  };

  const executeCancelOrder = async (orderId: string, accId: string, tradingsymbol?: string) => {
    try {
      await cancelOrder(orderId, accId);
      setOpenOrders(prev => prev.filter(o => (o.order_id || (o as any).orderId) !== orderId));
      loadData(true);
      showSuccess({
        title: 'Order Cancelled on Exchange',
        badge: 'ORDER // CANCELLED',
        message: `Open order #${orderId} was cancelled successfully.`,
        receipt: [
          { label: 'ORDER ID', value: orderId },
          { label: 'SYMBOL', value: tradingsymbol || 'N/A' },
          { label: 'STATUS', value: 'CANCELLED' },
          { label: 'VAULT ACCOUNT', value: accId },
        ]
      });
    } catch (err: any) {
      showError({
        title: 'Failed to Cancel Order',
        badge: 'ORDER // CANCEL_FAILED',
        message: err?.message || String(err)
      });
    }
  };

  const handleCancelOrder = (orderId: string, accId: string, tradingsymbol?: string, ordObj?: any) => {
    const isAutoApprove = typeof window !== 'undefined' && localStorage.getItem('multitrader_auto_approve') === 'true';
    if (isAutoApprove) {
      executeCancelOrder(orderId, accId, tradingsymbol);
    } else {
      const qty = ordObj?.quantity || ordObj?.qty || 1;
      const price = ordObj?.price || ordObj?.average_price || 0;
      setPreFlightInstruction({
        type: 'CANCEL',
        symbol: tradingsymbol || ordObj?.symbol || 'N/A',
        exchange: ordObj?.exchange || 'NSE',
        side: (ordObj?.transaction_type || ordObj?.txType || 'BUY').toUpperCase() as 'BUY' | 'SELL',
        orderType: ordObj?.order_type || ordObj?.orderType || 'LIMIT',
        product: ordObj?.product || 'CNC',
        quantity: qty,
        price,
        estTotalValue: qty * price,
        orderId,
        accountId: accId,
        broker: ordObj?.broker || getAccountBroker(accId)
      });
    }
  };

  const handleConfirmPreFlight = async () => {
    if (!preFlightInstruction) return;
    setIsSubmittingPreFlight(true);
    await executeCancelOrder(preFlightInstruction.orderId!, preFlightInstruction.accountId || '', preFlightInstruction.symbol);
    setPreFlightInstruction(null);
    setIsSubmittingPreFlight(false);
  };

  const getAccountBroker = (accId: string) => {
    const found = accounts.find((a: Account) => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found?.broker ? found.broker.toLowerCase() : 'zerodha';
  };

  const getAccountLabel = (accId: string) => {
    const found = accounts.find((a: Account) => a.id === accId || (a as any).account_id === accId || a.userId === accId);
    return found ? `${found.label} (${found.userId})` : accId;
  };

  return (
    <main className="portfolio-page-shell overflow-x-hidden w-full max-w-full">
      {/* Sleek Scope Ribbon */}
      <ScopeIndicatorBanner />

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 1: ATTENTION — CINEMATIC CENTER HERO
          Ultra-wide max-w-6xl container with strictly 2-line H1
          ────────────────────────────────────────────────────────────────── */}
      <section className="portfolio-hero-section">
        <div className="portfolio-hero-ambient-glow" />
        <div className="portfolio-hero-container">
          <h1 className="portfolio-hero-title">
            Multi-Asset Wealth Architecture <span className="portfolio-hero-title-accent">Institutional Holdings Terminal</span>
          </h1>

          <p className="portfolio-hero-subtitle">
            Synchronized equity holdings, active mutual fund SIP run-rates, and sector exposure across all connected family vaults.
          </p>

          <div className="portfolio-hero-actions">
            <button 
              className="portfolio-btn-hero-primary"
              onClick={() => handleSwitchTabAndScroll('analyzer')}
            >
              <BarChart3 size={16} /> Explore Asset Breakdown
            </button>
            <a href="/accounts" className="portfolio-btn-hero-secondary">
              <Layers size={16} /> Equalize Multi-Vault Weights
            </a>
          </div>

          {/* Ambient Live Telemetry Strip */}
          <div className="portfolio-hero-telemetry-bar">
            <div className="portfolio-telemetry-item">
              <span className="portfolio-telemetry-label">Net Asset Value</span>
              <span className="portfolio-telemetry-value">
                {formatCurrency(totalPortfolioValue)}
              </span>
            </div>
            <div className="portfolio-telemetry-item">
              <span className="portfolio-telemetry-label">Aggregated Return</span>
              <span className={`portfolio-telemetry-value ${getPnlClass(totalPortfolioPnl)}`}>
                {formatPercent(portfolioPnlPct)}
              </span>
            </div>
            <div className="portfolio-telemetry-item">
              <span className="portfolio-telemetry-label">Equity / Fund Ratio</span>
              <span className="portfolio-telemetry-value">
                {equityWeightPct.toFixed(0)}% / {mfWeightPct.toFixed(0)}%
              </span>
            </div>
            <div className="portfolio-telemetry-item">
              <span className="portfolio-telemetry-label">Scope Protocol</span>
              <span className="portfolio-telemetry-value" style={{ color: 'var(--accent-violet)' }}>
                {scope === 'consolidated' ? 'Consolidated All Vaults' : activeAccount?.label || selectedAccountId}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 2: INTEREST — MATHEMATICALLY GAPLESS BENTO GRID
          12 Columns x 3 Rows = 36 Units. grid-auto-flow: dense. Zero dead cells.
          ────────────────────────────────────────────────────────────────── */}
      <section className="portfolio-bento-section">
        <div className="portfolio-section-header">
          <div>
            <h2 className="portfolio-section-heading">Asset Telemetry Grid</h2>
            <p className="portfolio-section-desc">Real-time asset class distribution, top concentration exposures, and net valuation metrics.</p>
          </div>
        </div>

        <div className="portfolio-bento-grid">
          {/* Cell 1: Asset Allocation Radar & Proportions (7 cols x 2 rows = 14 units) */}
          <div className="portfolio-cell-allocation">
            <div 
              className={`portfolio-bento-card ${activeTab === 'analyzer' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('analyzer')}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                      Asset Class Weighting
                    </span>
                    {activeTab === 'analyzer' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  </div>
                  <button 
                    type="button" 
                    className="portfolio-link-btn" 
                    onClick={(e) => { e.stopPropagation(); handleSwitchTabAndScroll('analyzer'); }}
                  >
                    ANALYZE CHARTS →
                  </button>
                </div>
                <div className="portfolio-alloc-box">
                  <div className="portfolio-alloc-bar-track">
                    <div 
                      className="portfolio-alloc-bar-equity" 
                      style={{ width: `${Math.max(4, Math.min(96, equityWeightPct))}%` }} 
                      title={`Equities: ${equityWeightPct.toFixed(1)}%`}
                    />
                    <div 
                      className="portfolio-alloc-bar-mf" 
                      style={{ width: `${Math.max(4, Math.min(96, mfWeightPct))}%` }} 
                      title={`Mutual Funds: ${mfWeightPct.toFixed(1)}%`}
                    />
                  </div>

                  <div className="portfolio-alloc-legend">
                    <div className="portfolio-legend-item">
                      <div className="portfolio-legend-header">
                        <span className="portfolio-legend-dot" style={{ background: 'var(--accent-amber)' }} />
                        <span>Direct Equities ({holdings.length})</span>
                      </div>
                      <div className="portfolio-legend-val" style={{ color: 'var(--accent-amber)' }}>
                        {formatCurrency(totalEquityValue)}
                      </div>
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {equityWeightPct.toFixed(1)}% of net portfolio
                      </span>
                    </div>

                    <div className="portfolio-legend-item">
                      <div className="portfolio-legend-header">
                        <span className="portfolio-legend-dot" style={{ background: 'var(--profit-green)' }} />
                        <span>Mutual Funds ({mfHoldings.length})</span>
                      </div>
                      <div className="portfolio-legend-val" style={{ color: 'var(--profit-green)' }}>
                        {formatCurrency(totalMfValue)}
                      </div>
                      <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {mfWeightPct.toFixed(1)}% of net portfolio
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Invested: {formatCurrency(totalPortfolioInvested)}</span>
                <span className={`mono bold ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '12px' }}>
                  {totalPortfolioPnl >= 0 ? '+' : ''}{formatCurrency(totalPortfolioPnl)} ({formatPercent(portfolioPnlPct)})
                </span>
              </div>
            </div>
          </div>

          {/* Cell 2: Top Asset Concentration Deck (5 cols x 2 rows = 10 units) */}
          <div className="portfolio-cell-exposure">
            <div 
              className={`portfolio-bento-card ${activeTab === 'holdings' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('holdings')}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="mono" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                      Top Holdings Concentration
                    </span>
                    {activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  </div>
                  <button 
                    type="button" 
                    className="portfolio-link-btn" 
                    onClick={(e) => { e.stopPropagation(); handleSwitchTabAndScroll('holdings'); }}
                  >
                    ALL STOCKS →
                  </button>
                </div>

                <div className="portfolio-exposure-list">
                  {topHoldings.length > 0 ? (
                    topHoldings.map((h, i) => {
                      const val = h.qty * (h.currentPrice || (h as any).current_price || 0);
                      const sharePct = totalPortfolioValue > 0 ? (val / totalPortfolioValue) * 100 : 0;
                      return (
                        <div key={h.symbol || i} className="portfolio-exposure-row">
                          <div>
                            <div className="portfolio-exposure-sym">{h.symbol}</div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {h.qty} shares · {formatCurrency(h.currentPrice || (h as any).current_price || 0)}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="portfolio-exposure-weight">{sharePct.toFixed(1)}%</div>
                            <div className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                              {formatCurrency(val)}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                      No stock positions in current scope.
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Total {holdings.length} stocks · {mfHoldings.length} funds held
                </span>
              </div>
            </div>
          </div>

          {/* Cell 3: Consolidated Portfolio Pillar (3 cols x 1 row = 3 units) */}
          <div className="portfolio-cell-metric-1">
            <div 
              className={`portfolio-bento-card ${activeTab === 'holdings' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('holdings')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Consolidated Portfolio</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  <Wallet size={14} color="var(--accent-violet)" />
                </div>
              </div>
              <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15, marginBottom: '6px' }}>
                {formatCurrency(totalPortfolioValue)}
              </div>
              <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Invested: {formatCurrency(totalPortfolioInvested)}
              </div>
              <div className="portfolio-card-action-cue">
                <span>{activeTab === 'holdings' ? 'Viewing Holdings Below' : 'Inspect Holdings'}</span>
                <ArrowDown size={11} />
              </div>
            </div>
          </div>

          {/* Cell 4: Aggregated Net Return Pillar (3 cols x 1 row = 3 units) */}
          <div className="portfolio-cell-metric-2">
            <div 
              className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'analyzer' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('analyzer')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Net Return P&amp;L</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {!isDetailedCollapsed && activeTab === 'analyzer' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  <Percent size={14} color={totalPortfolioPnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'} />
                </div>
              </div>
              <div className={`mono ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '20px', fontWeight: 800, lineHeight: 1.15, marginBottom: '6px' }}>
                {totalPortfolioPnl >= 0 ? '+' : ''}{formatCurrency(totalPortfolioPnl)}
              </div>
              <div className={`mono bold ${getPnlClass(totalPortfolioPnl)}`} style={{ fontSize: '12px' }}>
                {formatPercent(portfolioPnlPct)} Lifetime
              </div>
              <div className="portfolio-card-action-cue">
                <span>{isDetailedCollapsed ? 'Inspect Analytics' : (activeTab === 'analyzer' ? 'Viewing Analytics Below' : 'Inspect Analytics')}</span>
                <ArrowDown size={11} />
              </div>
            </div>
          </div>

          {/* Cell 5: Direct Equities Pillar (3 cols x 1 row = 3 units) */}
          <div className="portfolio-cell-metric-3">
            <div 
              className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'holdings' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('holdings')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Direct Equities</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {!isDetailedCollapsed && activeTab === 'holdings' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  <Layers size={14} color="var(--accent-amber)" />
                </div>
              </div>
              <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--accent-amber)', lineHeight: 1.15, marginBottom: '6px' }}>
                {formatCurrency(totalEquityValue)}
              </div>
              <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {holdings.length} Stocks ({formatPercent(equityPnlPct)}) · {equityWeightPct.toFixed(1)}% Weight
              </div>
              <div className="portfolio-card-action-cue">
                <span>{isDetailedCollapsed ? `Inspect ${holdings.length} Equities` : (activeTab === 'holdings' ? 'Viewing Equities Below' : `Inspect ${holdings.length} Equities`)}</span>
                <ArrowDown size={11} />
              </div>
            </div>
          </div>

          {/* Cell 6: Mutual Funds & SIPs Pillar (3 cols x 1 row = 3 units) */}
          <div className="portfolio-cell-metric-4">
            <div 
              className={`portfolio-bento-card ${!isDetailedCollapsed && activeTab === 'mf' ? 'active-selection' : ''}`}
              onClick={() => handleSwitchTabAndScroll('mf')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Mutual Funds &amp; SIPs</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {!isDetailedCollapsed && activeTab === 'mf' && <span className="portfolio-card-active-pill">Active View ✓</span>}
                  <PieChart size={14} color="var(--profit-green)" />
                </div>
              </div>
              <div className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--profit-green)', lineHeight: 1.15, marginBottom: '6px' }}>
                {formatCurrency(totalMfValue)}
              </div>
              <div className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {mfHoldings.length} Funds · {sips.length} Active SIPs
              </div>
              <div className="portfolio-card-action-cue">
                <span>{isDetailedCollapsed ? `Inspect ${mfHoldings.length} Funds` : (activeTab === 'mf' ? 'Viewing Funds Below' : `Inspect ${mfHoldings.length} Funds`)}</span>
                <ArrowDown size={11} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────────────────────────────
          AIDA STEP 3: DESIRE — INTERACTIVE MULTI-ASSET TABS & ANALYSIS
          Segmented glass tab bar with badge counts and smooth active states
          ────────────────────────────────────────────────────────────────── */}
      <section id="portfolio-tabs-section" className={`portfolio-tabs-section ${isDetailedCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
        <div 
          className="portfolio-collapsible-header"
          onClick={() => setIsDetailedCollapsed(prev => !prev)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsDetailedCollapsed(prev => !prev);
            }
          }}
          aria-expanded={!isDetailedCollapsed}
        >
          <div className="portfolio-header-left">
            <h2 className="portfolio-section-heading" style={{ margin: 0 }}>Detailed Holdings &amp; Exposure</h2>
            <span className="portfolio-section-sub">
              {holdings.length} Equities · {mfHoldings.length} Funds · {sips.length} SIPs · {formatCurrency(totalPortfolioValue)}
            </span>
          </div>
          <button 
            type="button" 
            className="portfolio-collapse-toggle-btn"
            onClick={(e) => {
              e.stopPropagation();
              setIsDetailedCollapsed(prev => !prev);
            }}
          >
            <span>{isDetailedCollapsed ? 'Expand Details' : 'Collapse Details'}</span>
            {isDetailedCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

        {!isDetailedCollapsed && (
          <div className="portfolio-tab-bar">
          <button 
            className={`portfolio-tab-btn ${activeTab === 'holdings' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('holdings')}
          >
            <Layers size={15} /> 
            <span>Equity Holdings</span>
            <span className="portfolio-tab-count-pill">{holdings.length}</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'mf' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('mf')}
          >
            <PieChart size={15} /> 
            <span>Mutual Funds</span>
            <span className="portfolio-tab-count-pill">{mfHoldings.length}</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'sips' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('sips')}
          >
            <Calendar size={15} /> 
            <span>Active SIPs</span>
            <span className="portfolio-tab-count-pill">{sips.length}</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'analyzer' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('analyzer')}
          >
            <BarChart3 size={15} /> 
            <span>Allocation &amp; Trajectory</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'risk' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('risk')}
          >
            <ShieldAlert size={15} /> 
            <span>Risk &amp; Overlap</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'rebalance' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('rebalance')}
          >
            <Scale size={15} /> 
            <span>Family Rebalancing</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'positions' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('positions')}
          >
            <Activity size={15} /> 
            <span>Open Positions</span>
            <span className="portfolio-tab-count-pill">{positions.length}</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'open_orders' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('open_orders')}
          >
            <Clock size={15} /> 
            <span>Open Orders</span>
            <span className="portfolio-tab-count-pill">{openOrders.length}</span>
          </button>
          <button 
            className={`portfolio-tab-btn ${activeTab === 'auctions' ? 'active' : ''}`}
            onClick={() => handleSwitchTabAndScroll('auctions')}
          >
            <Gavel size={15} /> 
            <span>Auction Yields</span>
          </button>
        </div>
        )}
      </section>

      {!isDetailedCollapsed && (
        <>
          {/* Tab 1: Equity Holdings */}
      {activeTab === 'holdings' && (
        <>
          <PortfolioTable 
            data={holdings} 
            type="holdings" 
            accounts={accounts} 
            selectedAccountId={selectedAccountId} 
            onQuickTrade={(sym, side, px, qty) => setTradeModal({ isOpen: true, symbol: sym, side: side || 'BUY', price: px || 0, quantity: qty })}
          />
          <AuctionYieldScanner accountId={selectedAccountId} />
        </>
      )}

      {/* Tab 2: Mutual Funds */}
      {activeTab === 'mf' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-card portfolio-table-container">
          {/* ── Toolbar: Search, Count, Collapse All, Actions & Density ── */}
          <div className="table-toolbar">
            <div className="toolbar-left-group">
              <div className="search-box">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Filter by fund name, folio, or ISIN…"
                  value={mfFilter}
                  onChange={e => setMfFilter(e.target.value)}
                />
                {mfFilter && (
                  <button 
                    type="button" 
                    onClick={() => setMfFilter('')} 
                    className="search-clear-btn" 
                    title="Clear filter"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="toolbar-count-badge">
                <span className="mono bold">{filteredMfHoldings.length}</span>
                <span style={{ opacity: 0.7 }}>Schemes</span>
                {mfFilter ? (
                  <span className="filtered-tag">filtered</span>
                ) : (
                  <span className="mono" style={{ fontSize: '11px', opacity: 0.9, marginLeft: '4px' }}>
                    · {formatCurrency(totalMfValue)}
                    <span className={getPnlClass(totalMfPnl)} style={{ marginLeft: '4px', fontWeight: 600 }}>
                      ({totalMfPnl >= 0 ? '+' : ''}{formatPercent(mfPnlPct)})
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="toolbar-right-group">
              {/* Master Expand / Collapse All Toggle */}
              <button
                type="button"
                className="collapse-toggle-all-btn"
                onClick={handleToggleMfCollapseAll}
                title={isAllMfCollapsed ? 'Expand all account folios' : 'Collapse all account folios'}
              >
                {isAllMfCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
                <span>{isAllMfCollapsed ? 'Expand All' : 'Collapse All'}</span>
              </button>

              {/* Action Modals */}
              <button 
                className="btn-primary" 
                style={{ padding: '5px 12px', fontSize: '11px' }} 
                onClick={() => { setMfModalState({ isOpen: true, mode: 'buy' }); setMfForm(prev => ({...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || ''})); }}
              >
                <Plus size={13} /> Invest
              </button>
              <button 
                className="btn-secondary" 
                style={{ padding: '5px 12px', fontSize: '11px' }} 
                onClick={() => { setMfModalState({ isOpen: true, mode: 'sip' }); setMfForm(prev => ({...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || ''})); }}
              >
                <RefreshCw size={13} /> New SIP
              </button>

              {/* Density Toggle */}
              <div className="density-toggle-group">
                <button 
                  type="button"
                  className={`density-btn ${density === 'compact' ? 'active' : ''}`} 
                  onClick={() => setDensity('compact')} 
                  title="Compact View"
                >
                  <AlignJustify size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'default' ? 'active' : ''}`} 
                  onClick={() => setDensity('default')} 
                  title="Default View"
                >
                  <LayoutList size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} 
                  onClick={() => setDensity('comfortable')} 
                  title="Comfortable View"
                >
                  <GanttChart size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Multi-Column Table View */}
          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
              <thead>
                <tr>
                  <th onClick={() => handleMfSort('fundName')} className="sortable">
                    <div className="th-content">
                      <span>Mutual Fund Scheme</span>
                      {mfSortCol === 'fundName' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th>Folio No.</th>
                  <th onClick={() => handleMfSort('units')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Units</span>
                      {mfSortCol === 'units' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th className="right-align">Avg NAV</th>
                  <th className="right-align">Current NAV</th>
                  <th onClick={() => handleMfSort('invested')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Invested</span>
                      {mfSortCol === 'invested' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleMfSort('currentValue')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Current Value</span>
                      {mfSortCol === 'currentValue' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleMfSort('pnl')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Unrealized P&amp;L</span>
                      {mfSortCol === 'pnl' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredMfHoldings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="empty-state">
                      {mfFilter ? `No mutual fund schemes match "${mfFilter}".` : `No Mutual Fund positions found for ${selectedAccountLabel}.`}
                    </td>
                  </tr>
                ) : (
                  Object.entries(mfByAccount).map(([accId, items]) => {
                    const isCollapsed = mfCollapsedGroups.has(accId);
                    const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0))), 0);
                    const acctValue = items.reduce((sum, mf) => sum + (mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0))), 0);
                    const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                    const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;
                    const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;
                    const brokerName = getAccountBroker(accId);

                    return (
                      <React.Fragment key={accId}>
                        {/* Interactive Collapsible Account Header */}
                        <tr 
                          className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                          onClick={() => toggleMfGroupCollapse(accId)}
                        >
                          <td colSpan={8}>
                            <div className="account-group-header-content">
                              <div className="account-group-left">
                                <button 
                                  type="button" 
                                  className={`group-collapse-btn ${isCollapsed ? 'collapsed' : 'expanded'}`}
                                  aria-label={isCollapsed ? 'Expand vault' : 'Collapse vault'}
                                >
                                  <ChevronRight size={14} className="collapse-chevron" />
                                </button>

                                <div className="account-vault-badge">
                                  <span className="account-avatar-mini">{getAccountLabel(accId).charAt(0)}</span>
                                  <span className="account-vault-label">{getAccountLabel(accId)}</span>
                                  <BrokerLogo broker={brokerName} size="sm" />
                                </div>

                                <span className="group-items-badge">
                                  {items.length} {items.length === 1 ? 'Scheme' : 'Schemes'}
                                </span>

                                <span className="vault-weight-badge" title={`${acctWeight.toFixed(1)}% of total consolidated family portfolio`}>
                                  {acctWeight.toFixed(1)}% Allocation
                                </span>
                              </div>

                              <div className="account-group-right">
                                <div className="vault-metric-chip">
                                  <span className="metric-chip-label">Invested</span>
                                  <span className="metric-chip-val mono">{formatCurrency(acctInvested)}</span>
                                </div>
                                <div className="vault-metric-chip">
                                  <span className="metric-chip-label">Valuation</span>
                                  <span className="metric-chip-val mono bold">{formatCurrency(acctValue)}</span>
                                </div>
                                <div className={`vault-metric-chip pnl-chip ${getPnlClass(acctPnl)}`}>
                                  <span className="metric-chip-label">Net Return</span>
                                  <span className="metric-chip-val mono bold">
                                    {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                                  </span>
                                </div>
                                <span className="vault-toggle-pill">
                                  {isCollapsed ? 'Expand' : 'Collapse'}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Scheme Rows (Visible when expanded) */}
                        {!isCollapsed && items.map((mf, i) => {
                          const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0));
                          const curVal = mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0));
                          const pnl = mf.pnl;
                          const pnlPct = mf.pnl_pct || (mf as any).pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);

                          return (
                            <tr key={`${accId}-${i}`}>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>
                                    {mf.fund_name || mf.fundName}
                                  </strong>
                                  {(mf.tradingsymbol || mf.symbol || mf.isin) && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', background: 'rgba(255, 159, 28, 0.08)', padding: '1px 6px', borderRadius: '4px', border: '1px solid rgba(255, 159, 28, 0.2)' }}>
                                        {mf.tradingsymbol || mf.symbol || mf.isin}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="mono" style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>
                                {mf.folio || '-'}
                              </td>
                              <td className="mono right-align">{mf.quantity.toFixed(3)}</td>
                              <td className="mono right-align">{formatCurrency(mf.average_nav || (mf as any).averageNav)}</td>
                              <td className="mono right-align">{formatCurrency(mf.last_nav || (mf as any).lastNav)}</td>
                              <td className="mono right-align">{formatCurrency(inv)}</td>
                              <td className="mono right-align" style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(curVal)}</td>
                              <td className={`mono right-align ${getPnlClass(pnl)}`} style={{ fontWeight: '700' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                                  <span>{formatCurrency(pnl)} ({formatPercent(pnlPct)})</span>
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '2px 8px', fontSize: '11px', color: 'var(--accent-rose)', borderColor: 'var(--accent-rose)' }}
                                    onClick={() => {
                                      setMfForm(prev => ({ ...prev, symbol: mf.fund_name || mf.fundName || '', accountId: mf.account_id || selectedAccountId }));
                                      setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.fund_name || mf.fundName, accountId: mf.account_id || selectedAccountId });
                                    }}
                                  >
                                    Redeem
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {/* Account Subtotal Row (Visible when expanded) */}
                        {!isCollapsed && (
                          <tr className="vault-subtotal-row" style={{ background: 'color-mix(in srgb, var(--text-primary) 1.5%, transparent)', borderTop: '1px solid var(--border-subtle)' }}>
                            <td colSpan={5} style={{ padding: '8px 20px', fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right' }}>
                              Vault Subtotal ({items.length} {items.length === 1 ? 'Scheme' : 'Schemes'})
                            </td>
                            <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px' }}>{formatCurrency(acctInvested)}</td>
                            <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-primary)' }}>{formatCurrency(acctValue)}</td>
                            <td className={`mono right-align ${getPnlClass(acctPnl)}`} style={{ fontWeight: 700, fontSize: '12px' }}>
                              {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density Mutual Fund Cards View (Zero Sideways Scroll) */}
          <div className="mobile-cards-view">
            {filteredMfHoldings.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                {mfFilter ? `No mutual fund schemes match "${mfFilter}".` : `No Mutual Fund positions found for ${selectedAccountLabel}.`}
              </div>
            ) : (
              Object.entries(mfByAccount).map(([accId, items]) => {
                const isCollapsed = mfCollapsedGroups.has(accId);
                const acctInvested = items.reduce((sum, mf) => sum + (mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0))), 0);
                const acctValue = items.reduce((sum, mf) => sum + (mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0))), 0);
                const acctPnl = items.reduce((sum, mf) => sum + (mf.pnl), 0);
                const acctPnlPct = acctInvested > 0 ? (acctPnl / acctInvested) * 100 : 0;

                const acctWeight = totalPortfolioValue > 0 ? (acctValue / totalPortfolioValue) * 100 : 0;

                return (
                  <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                    {/* Collapsible Mobile Account Header Button */}
                    <button
                      type="button"
                      className="mobile-account-group-header"
                      onClick={() => toggleMfGroupCollapse(accId)}
                      aria-expanded={!isCollapsed}
                    >
                      <div className="mobile-header-left">
                        <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                          <ChevronRight size={15} />
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <BrokerLogo broker={getAccountBroker(accId)} size="xs" />
                            <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                            <span>{items.length} {items.length === 1 ? 'Scheme' : 'Schemes'}</span>
                            <span>·</span>
                            <span>{acctWeight.toFixed(1)}% of Portfolio</span>
                          </div>
                        </div>
                      </div>

                      <div className="mobile-header-right">
                        <span className="mobile-header-val mono bold">{formatCurrency(acctValue)}</span>
                        <span className={`mobile-account-pnl mono bold ${getPnlClass(acctPnl)}`}>
                          {acctPnl >= 0 ? '+' : ''}{formatCurrency(acctPnl)} ({formatPercent(acctPnlPct)})
                        </span>
                      </div>
                    </button>

                    {/* Cards List (Rendered when expanded) */}
                    {!isCollapsed && (
                      <div className="mobile-cards-list">
                        {items.map((mf, i) => {
                          const inv = mf.invested_amount || mf.investedAmount || (mf.quantity * (mf.average_nav || (mf as any).averageNav || 0));
                          const curVal = mf.current_value || mf.currentValue || (mf.quantity * (mf.last_nav || (mf as any).lastNav || 0));
                          const pnl = mf.pnl;
                          const pnlPct = mf.pnl_pct || (mf as any).pnlPct || (inv > 0 ? (pnl / inv) * 100 : 0);
                          const cardKey = `mf-${accId}-${i}-${mf.tradingsymbol || mf.isin || i}`;
                          const isExpanded = expandedMfId === cardKey;
                          const mfWeight = totalMfValue > 0 ? (curVal / totalMfValue) * 100 : 0;

                          return (
                            <div 
                              key={cardKey} 
                              className={`mobile-holding-card ${isExpanded ? 'is-expanded' : ''} density-${density}`}
                              onClick={() => setExpandedMfId(isExpanded ? null : cardKey)}
                            >
                              <div className="mobile-card-main-row">
                                <div className="mobile-card-left">
                                  <div className="mobile-card-title-line">
                                    <span className="mobile-card-symbol">{mf.fund_name || mf.fundName}</span>
                                    <span className="mobile-card-tag mf">MF</span>
                                  </div>
                                  <div className="mobile-card-sub-line">
                                    <span>Folio: <span className="mono" style={{ color: 'var(--accent-cyan)' }}>{mf.folio || (mf as any).folio_number || '—'}</span></span>
                                    <span className="dot-sep">·</span>
                                    <span className="mono ltp-val">NAV ₹{((mf.last_nav || (mf as any).lastNav) || 0).toFixed(2)}</span>
                                  </div>
                                </div>

                                <div className="mobile-card-right">
                                  <div className="mobile-card-val mono bold">
                                    {formatCurrency(curVal)}
                                  </div>
                                  <div className={`mobile-card-pnl mono bold ${getPnlClass(pnlPct)}`}>
                                    {pnlPct >= 0 ? '+' : ''}{formatPercent(pnlPct)}
                                  </div>
                                </div>
                              </div>

                              {/* Hairline Weight Meter */}
                              <div className="mobile-card-hairline-track" title={`Weight: ${mfWeight.toFixed(1)}%`}>
                                <div 
                                  className="mobile-card-hairline-fill" 
                                  style={{ 
                                    width: `${Math.min(Math.max(mfWeight * 3, 2), 100)}%`,
                                    background: pnl >= 0 ? 'var(--profit-green)' : 'var(--loss-red)'
                                  }} 
                                />
                              </div>

                              {/* Expandable Action Drawer */}
                              {isExpanded && (
                                <div className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                  <div className="mobile-drawer-stats">
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Units & Avg NAV</span>
                                      <span className="drawer-stat-value mono">{(mf.quantity || (mf as any).units || 0).toFixed(3)} @ ₹{((mf.average_nav || (mf as any).averageNav) || 0).toFixed(2)}</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Invested Capital</span>
                                      <span className="drawer-stat-value mono">{formatCurrency(inv)}</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Total P&L</span>
                                      <span className={`drawer-stat-value mono bold ${getPnlClass(pnl)}`}>
                                        {pnl >= 0 ? '+' : ''}{formatCurrency(pnl)}
                                      </span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">MF Allocation</span>
                                      <span className="drawer-stat-value mono bold" style={{ color: 'var(--accent-cyan)' }}>
                                        {mfWeight.toFixed(1)}%
                                      </span>
                                    </div>
                                  </div>

                                  <div className="mobile-drawer-actions">
                                    <button
                                      type="button"
                                      className="mobile-action-btn buy"
                                      onClick={() => {
                                        setMfModalState({ isOpen: true, mode: 'buy', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                        setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                      }}
                                    >
                                      INVEST
                                    </button>
                                    <button
                                      type="button"
                                      className="mobile-action-btn sell"
                                      onClick={() => {
                                        setMfModalState({ isOpen: true, mode: 'redeem', symbol: mf.tradingsymbol || mf.isin, accountId: accId });
                                        setMfForm(prev => ({ ...prev, symbol: mf.tradingsymbol || mf.isin || '', accountId: accId }));
                                      }}
                                    >
                                      REDEEM
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
        <MFOverlapAnalyzer accountId={selectedAccountId} />
      </div>
    )}

      {/* Tab 3: Systematic Investment Plans (SIPs) */}
      {activeTab === 'sips' && (
        <div className="glass-card portfolio-table-container">
          {/* ── Toolbar: Search, Count, Collapse All, Actions & Density ── */}
          <div className="table-toolbar">
            <div className="toolbar-left-group">
              <div className="search-box">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Filter by scheme name, symbol, or SIP ID…"
                  value={sipsFilter}
                  onChange={e => setSipsFilter(e.target.value)}
                />
                {sipsFilter && (
                  <button 
                    type="button" 
                    onClick={() => setSipsFilter('')} 
                    className="search-clear-btn" 
                    title="Clear filter"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="toolbar-count-badge">
                <span className="mono bold">{filteredSips.length}</span>
                <span style={{ opacity: 0.7 }}>SIPs</span>
                {sipsFilter ? (
                  <span className="filtered-tag">filtered</span>
                ) : (
                  <span className="mono" style={{ fontSize: '11px', opacity: 0.9, marginLeft: '4px' }}>
                    · {overallSipCommitment.label} Outflow: <strong style={{ color: 'var(--accent-amber)' }}>{formatCurrency(overallSipCommitment.rawTotal)} {overallSipCommitment.suffix}</strong>
                    {overallSipCommitment.suffix !== '/ mo' && (
                      <span style={{ opacity: 0.8, marginLeft: '5px' }}>
                        (~{formatCurrency(overallSipCommitment.monthlyTotal)}/mo)
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>

            <div className="toolbar-right-group">
              {/* Master Expand / Collapse All Toggle */}
              <button
                type="button"
                className="collapse-toggle-all-btn"
                onClick={handleToggleSipsCollapseAll}
                title={isAllSipsCollapsed ? 'Expand all account SIPs' : 'Collapse all account SIPs'}
              >
                {isAllSipsCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
                <span>{isAllSipsCollapsed ? 'Expand All' : 'Collapse All'}</span>
              </button>

              {/* Action Modals */}
              <button 
                className="btn-primary" 
                style={{ padding: '5px 12px', fontSize: '11px' }} 
                onClick={() => { setMfModalState({ isOpen: true, mode: 'sip' }); setMfForm(prev => ({...prev, accountId: selectedAccountId !== 'ALL' ? selectedAccountId : accounts[0]?.id || ''})); }}
              >
                <Plus size={13} /> New SIP
              </button>

              {/* Density Toggle */}
              <div className="density-toggle-group">
                <button 
                  type="button"
                  className={`density-btn ${density === 'compact' ? 'active' : ''}`} 
                  onClick={() => setDensity('compact')} 
                  title="Compact View"
                >
                  <AlignJustify size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'default' ? 'active' : ''}`} 
                  onClick={() => setDensity('default')} 
                  title="Default View"
                >
                  <LayoutList size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} 
                  onClick={() => setDensity('comfortable')} 
                  title="Comfortable View"
                >
                  <GanttChart size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Multi-Column Table View */}
          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
              <thead>
                <tr>
                  <th onClick={() => handleSipsSort('fundName')} className="sortable">
                    <div className="th-content">
                      <span>Mutual Fund Scheme</span>
                      {sipsSortCol === 'fundName' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleSipsSort('amount')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Installment Amount</span>
                      {sipsSortCol === 'amount' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th>Frequency</th>
                  <th onClick={() => handleSipsSort('date')} className="sortable">
                    <div className="th-content">
                      <span>Next Trigger Date</span>
                      {sipsSortCol === 'date' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleSipsSort('installments')} className="sortable right-align">
                    <div className="th-content right-align">
                      <span>Installments Done</span>
                      {sipsSortCol === 'installments' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th onClick={() => handleSipsSort('status')} className="sortable">
                    <div className="th-content">
                      <span>Status</span>
                      {sipsSortCol === 'status' && <ArrowUpDown size={11} className="sort-icon-active" />}
                    </div>
                  </th>
                  <th>Account Vault &amp; Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSips.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-state">
                      {sipsFilter ? `No SIP commitments match "${sipsFilter}".` : `No active SIP commitments found for ${selectedAccountLabel}.`}
                    </td>
                  </tr>
                ) : (
                  Object.entries(sipsByAccount).map(([accId, items]) => {
                    const isCollapsed = sipsCollapsedGroups.has(accId);
                    const acctCommitment = calculateSipCommitment(items);
                    const acctSipWeight = overallSipCommitment.monthlyTotal > 0 ? (acctCommitment.monthlyTotal / overallSipCommitment.monthlyTotal) * 100 : 0;
                    const brokerName = getAccountBroker(accId);

                    return (
                      <React.Fragment key={accId}>
                        {/* Interactive Collapsible Account Header */}
                        <tr 
                          className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                          onClick={() => toggleSipsGroupCollapse(accId)}
                        >
                          <td colSpan={7}>
                            <div className="account-group-header-content">
                              <div className="account-group-left">
                                <button 
                                  type="button" 
                                  className={`group-collapse-btn ${isCollapsed ? 'collapsed' : 'expanded'}`}
                                  aria-label={isCollapsed ? 'Expand vault' : 'Collapse vault'}
                                >
                                  <ChevronRight size={14} className="collapse-chevron" />
                                </button>

                                <div className="account-vault-badge">
                                  <span className="account-avatar-mini">{getAccountLabel(accId).charAt(0)}</span>
                                  <span className="account-vault-label">{getAccountLabel(accId)}</span>
                                  <BrokerLogo broker={brokerName} size="sm" />
                                </div>

                                <span className="group-items-badge">
                                  {items.length} {items.length === 1 ? 'SIP' : 'SIPs'}
                                </span>

                                <span className="vault-weight-badge" title={`${acctSipWeight.toFixed(1)}% of total monthly family SIP outflows`}>
                                  {acctSipWeight.toFixed(1)}% SIP Outflow
                                </span>
                              </div>

                              <div className="account-group-right">
                                <div className="vault-metric-chip">
                                  <span className="metric-chip-label">Monthly Run-Rate</span>
                                  <span className="metric-chip-val mono bold">{formatCurrency(acctCommitment.monthlyTotal)} / mo</span>
                                </div>
                                <div className="vault-metric-chip">
                                  <span className="metric-chip-label">Active Commitment</span>
                                  <span className="metric-chip-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                                    {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                                  </span>
                                </div>
                                <span className="vault-toggle-pill">
                                  {isCollapsed ? 'Expand' : 'Collapse'}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* SIP Item Rows (Visible when expanded) */}
                        {!isCollapsed && items.map((sip, i) => {
                          const amt = sip.installment_amount || sip.installmentAmount || 0;
                          const fund = sip.fund_name || sip.fundName;
                          const date = sip.next_trigger_date || sip.nextTriggerDate;
                          const inst = sip.completed_installments || sip.completedInstallments || 0;

                          return (
                            <tr key={sip.sip_id || i}>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <strong style={{ color: 'var(--text-primary)', fontSize: '13px' }}>{fund}</strong>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {(sip.tradingsymbol || sip.symbol) && (
                                      <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-amber)', background: 'rgba(255, 159, 28, 0.08)', padding: '1px 5px', borderRadius: '4px', border: '1px solid rgba(255, 159, 28, 0.2)' }}>
                                        {sip.tradingsymbol || sip.symbol}
                                      </span>
                                    )}
                                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>ID: {sip.sip_id}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="mono right-align" style={{ fontWeight: '800', color: 'var(--accent-amber)' }}>
                                <div>{formatCurrency(amt)}</div>
                                {sip.frequency?.toUpperCase() === 'WEEKLY' && (
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 400 }}>
                                    ~{formatCurrency(getMonthlySipEquivalent(amt, sip.frequency))}/mo
                                  </div>
                                )}
                              </td>
                              <td className="mono">{sip.frequency}</td>
                              <td className="mono" style={{ color: 'var(--accent-cyan)' }}>{date}</td>
                              <td className="mono right-align">{inst} Months</td>
                              <td>
                                <span className={`badge ${sip.status === 'ACTIVE' ? 'badge-success' : 'badge-danger'}`}>
                                  {sip.status}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <BrokerLogo broker={sip.broker || 'ZERODHA'} size="xs" />
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '2px 8px', fontSize: '11px' }}
                                    title={sip.status === 'ACTIVE' ? "Pause SIP" : "Resume SIP"}
                                    onClick={() => handlePauseSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.status, sip.fund_name || sip.tradingsymbol)}
                                  >
                                    {sip.status === 'ACTIVE' ? <Pause size={12} color="var(--accent-amber)" /> : <Play size={12} color="var(--accent-cyan)" />}
                                    <span style={{ marginLeft: '4px' }}>{sip.status === 'ACTIVE' ? 'Pause' : 'Resume'}</span>
                                  </button>
                                  <button 
                                    className="btn-secondary" 
                                    style={{ padding: '2px 8px', fontSize: '11px' }}
                                    title="Cancel SIP"
                                    onClick={() => handleCancelSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.fund_name || sip.tradingsymbol)}
                                  >
                                    <X size={12} color="var(--accent-rose)" />
                                    <span style={{ marginLeft: '4px', color: 'var(--accent-rose)' }}>Cancel</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {/* Account Subtotal Row (Visible when expanded) */}
                        {!isCollapsed && (
                          <tr className="vault-subtotal-row" style={{ background: 'color-mix(in srgb, var(--text-primary) 1.5%, transparent)', borderTop: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '8px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>
                              Vault Active Commitment ({acctCommitment.label})
                            </td>
                            <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--accent-amber)' }}>
                              {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                              {acctCommitment.suffix !== '/ mo' && (
                                <span style={{ fontSize: '11px', opacity: 0.7, fontWeight: 400, marginLeft: '4px' }}>
                                  (~{formatCurrency(acctCommitment.monthlyTotal)}/mo)
                                </span>
                              )}
                            </td>
                            <td colSpan={5}></td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density SIP Cards View (FIXED: Real SIP cards instead of copied MF cards) */}
          <div className="mobile-cards-view">
            {filteredSips.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                {sipsFilter ? `No SIP commitments match "${sipsFilter}".` : `No active SIP commitments found for ${selectedAccountLabel}.`}
              </div>
            ) : (
              Object.entries(sipsByAccount).map(([accId, items]) => {
                const isCollapsed = sipsCollapsedGroups.has(accId);
                const acctCommitment = calculateSipCommitment(items);
                const acctSipWeight = overallSipCommitment.monthlyTotal > 0 ? (acctCommitment.monthlyTotal / overallSipCommitment.monthlyTotal) * 100 : 0;

                return (
                  <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                    {/* Collapsible Mobile Account Header Button */}
                    <button
                      type="button"
                      className="mobile-account-group-header"
                      onClick={() => toggleSipsGroupCollapse(accId)}
                      aria-expanded={!isCollapsed}
                    >
                      <div className="mobile-header-left">
                        <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                          <ChevronRight size={15} />
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <BrokerLogo broker={getAccountBroker(accId)} size="xs" />
                            <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                            <span>{items.length} {items.length === 1 ? 'SIP' : 'SIPs'} · {acctCommitment.label}</span>
                            <span>·</span>
                            <span>{acctSipWeight.toFixed(1)}% Outflow</span>
                          </div>
                        </div>
                      </div>

                      <div className="mobile-header-right" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <span className="mobile-header-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                          {formatCurrency(acctCommitment.rawTotal)} {acctCommitment.suffix}
                        </span>
                        {acctCommitment.suffix !== '/ mo' && (
                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            ~{formatCurrency(acctCommitment.monthlyTotal)} / mo
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Cards List (Rendered when expanded) */}
                    {!isCollapsed && (
                      <div className="mobile-cards-list">
                        {items.map((sip, i) => {
                          const amt = sip.installment_amount || sip.installmentAmount || 0;
                          const fund = sip.fund_name || sip.fundName;
                          const date = sip.next_trigger_date || sip.nextTriggerDate;
                          const inst = sip.completed_installments || sip.completedInstallments || 0;
                          const cardKey = `sip-${sip.sip_id || (sip as any).sipId || i}`;
                          const isExpanded = expandedSipId === cardKey;

                          return (
                            <div 
                              key={cardKey} 
                              className={`mobile-holding-card ${isExpanded ? 'is-expanded' : ''} density-${density}`}
                              onClick={() => setExpandedSipId(isExpanded ? null : cardKey)}
                            >
                              <div className="mobile-card-main-row">
                                <div className="mobile-card-left">
                                  <div className="mobile-card-title-line">
                                    <span className="mobile-card-symbol">{fund}</span>
                                    <span className="mobile-card-tag sip">SIP</span>
                                  </div>
                                  <div className="mobile-card-sub-line">
                                    <span>{sip.frequency || 'MONTHLY'}</span>
                                    <span className="dot-sep">·</span>
                                    <span className="mono" style={{ color: 'var(--accent-cyan)' }}>Next: {date || '—'}</span>
                                  </div>
                                </div>

                                <div className="mobile-card-right">
                                  <div className="mobile-card-val mono bold" style={{ color: 'var(--accent-amber)' }}>
                                    {formatCurrency(amt)}
                                  </div>
                                  <span className={`badge ${sip.status === 'ACTIVE' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '11px', padding: '1px 5px' }}>
                                    {sip.status}
                                  </span>
                                </div>
                              </div>

                              {/* Hairline Progress Meter */}
                              <div className="mobile-card-hairline-track">
                                <div 
                                  className="mobile-card-hairline-fill" 
                                  style={{ 
                                    width: `${Math.min(100, Math.max(5, (inst / 24) * 100))}%`,
                                    background: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--text-muted)'
                                  }} 
                                />
                              </div>

                              {/* Expandable Action Drawer */}
                              {isExpanded && (
                                <div className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                  <div className="mobile-drawer-stats">
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">SIP ID</span>
                                      <span className="drawer-stat-value mono">{sip.sip_id || (sip as any).sipId || '—'}</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Completed Months</span>
                                      <span className="drawer-stat-value mono">{inst} Installments</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Vault & Broker</span>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                                        <BrokerLogo broker={sip.broker || 'ZERODHA'} size="xs" />
                                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{sip.account_id || accId}</span>
                                      </div>
                                    </div>
                                    {sip.frequency?.toUpperCase() === 'WEEKLY' && (
                                      <div className="drawer-stat">
                                        <span className="drawer-stat-label">Monthly Equiv</span>
                                        <span className="drawer-stat-value mono">~{formatCurrency(getMonthlySipEquivalent(amt, sip.frequency))}/mo</span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="mobile-drawer-actions">
                                    <button
                                      type="button"
                                      className="mobile-action-btn"
                                      style={{ borderColor: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--accent-cyan)', color: sip.status === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--accent-cyan)' }}
                                      onClick={() => handlePauseSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.status, sip.fund_name || sip.tradingsymbol)}
                                    >
                                      {sip.status === 'ACTIVE' ? 'PAUSE SIP' : 'RESUME SIP'}
                                    </button>
                                    <button
                                      type="button"
                                      className="mobile-action-btn sell"
                                      onClick={() => handleCancelSip(sip.sip_id || (sip as any).sipId || '', sip.account_id || (sip as any).accountId || '', sip.fund_name || sip.tradingsymbol)}
                                    >
                                      CANCEL SIP
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Open Positions */}
      {activeTab === 'positions' && (
        <PortfolioTable 
          data={positions} 
          type="positions" 
          accounts={accounts} 
          selectedAccountId={selectedAccountId} 
          onQuickTrade={(sym, side, px, qty) => setTradeModal({ isOpen: true, symbol: sym, side: side || 'BUY', price: px || 0, quantity: qty })}
        />
      )}

      {/* Tab 5: Open Pending Orders */}
      {activeTab === 'open_orders' && (
        <div className="glass-card portfolio-table-container">
          {/* ── Toolbar: Search, Count, Collapse All & Density ── */}
          <div className="table-toolbar">
            <div className="toolbar-left-group">
              <div className="search-box">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Filter by symbol or order ID…"
                  value={ordersFilter}
                  onChange={e => setOrdersFilter(e.target.value)}
                />
                {ordersFilter && (
                  <button 
                    type="button" 
                    onClick={() => setOrdersFilter('')} 
                    className="search-clear-btn" 
                    title="Clear filter"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="toolbar-count-badge">
                <span className="mono bold">{filteredOrders.length}</span>
                <span style={{ opacity: 0.7 }}>Pending Orders</span>
                {ordersFilter && <span className="filtered-tag">filtered</span>}
              </div>
            </div>

            <div className="toolbar-right-group">
              {/* Master Expand / Collapse All Toggle */}
              <button
                type="button"
                className="collapse-toggle-all-btn"
                onClick={handleToggleOrdersCollapseAll}
                title={isAllOrdersCollapsed ? 'Expand all account orders' : 'Collapse all account orders'}
              >
                {isAllOrdersCollapsed ? <ChevronsUpDown size={13} /> : <ChevronsDownUp size={13} />}
                <span>{isAllOrdersCollapsed ? 'Expand All' : 'Collapse All'}</span>
              </button>

              {/* Density Toggle */}
              <div className="density-toggle-group">
                <button 
                  type="button"
                  className={`density-btn ${density === 'compact' ? 'active' : ''}`} 
                  onClick={() => setDensity('compact')} 
                  title="Compact View"
                >
                  <AlignJustify size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'default' ? 'active' : ''}`} 
                  onClick={() => setDensity('default')} 
                  title="Default View"
                >
                  <LayoutList size={13} />
                </button>
                <button 
                  type="button"
                  className={`density-btn ${density === 'comfortable' ? 'active' : ''}`} 
                  onClick={() => setDensity('comfortable')} 
                  title="Comfortable View"
                >
                  <GanttChart size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Multi-Column Table View */}
          <div className="table-wrapper desktop-table-view" data-density={density}>
            <table data-density={density}>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Instrument Symbol</th>
                  <th>Side</th>
                  <th className="right-align">Quantity</th>
                  <th className="right-align">Limit Price</th>
                  <th className="right-align">Trigger Price</th>
                  <th>Order Type</th>
                  <th>Status</th>
                  <th>Account Vault &amp; Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '24px 16px' }}>
                      {ordersFilter ? (
                        <NoSearchResults
                          query={ordersFilter}
                          onSelectSuggestion={(s) => setOrdersFilter(s)}
                          onClear={() => setOrdersFilter('')}
                        />
                      ) : (
                        <EmptyState
                          compact
                          badge="ORDER_BOOK_CLEAR"
                          title="No Pending Open Orders"
                          description={`All broker execution queues are clear for ${selectedAccountLabel}. All limit and trigger orders have either executed or squared off.`}
                          primaryAction={{
                            label: "Launch Order Ticket",
                            onClick: () => { window.location.href = '/trading'; }
                          }}
                          suggestions={[
                            { label: 'Place Pro-Rata Trade', onClick: () => setTradeModal({ isOpen: true, symbol: 'RELIANCE', side: 'BUY', price: 0 }) },
                            { label: 'Inspect Open Positions', onClick: () => setActiveTab('positions') }
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                ) : (
                  Object.entries(openOrdersByAccount).map(([accId, items]) => {
                    const isCollapsed = ordersCollapsedGroups.has(accId);
                    const acctPendingValue = items.reduce((sum, ord) => sum + ((ord.price || 0) * (ord.quantity || ord.qty || 0)), 0);
                    const acctOrderWeight = totalOpenOrdersValue > 0 ? (acctPendingValue / totalOpenOrdersValue) * 100 : 0;
                    const brokerName = getAccountBroker(accId);

                    return (
                      <React.Fragment key={accId}>
                        {/* Interactive Collapsible Account Header */}
                        <tr 
                          className={`account-group-header-row ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
                          onClick={() => toggleOrdersGroupCollapse(accId)}
                        >
                          <td colSpan={9}>
                            <div className="account-group-header-content">
                              <div className="account-group-left">
                                <button 
                                  type="button" 
                                  className={`group-collapse-btn ${isCollapsed ? 'collapsed' : 'expanded'}`}
                                  aria-label={isCollapsed ? 'Expand vault' : 'Collapse vault'}
                                >
                                  <ChevronRight size={14} className="collapse-chevron" />
                                </button>

                                <div className="account-vault-badge">
                                  <span className="account-avatar-mini">{getAccountLabel(accId).charAt(0)}</span>
                                  <span className="account-vault-label">{getAccountLabel(accId)}</span>
                                  <BrokerLogo broker={brokerName} size="sm" />
                                </div>

                                <span className="group-items-badge">
                                  {items.length} {items.length === 1 ? 'Pending Order' : 'Pending Orders'}
                                </span>

                                {totalOpenOrdersValue > 0 && (
                                  <span className="vault-weight-badge" title={`${acctOrderWeight.toFixed(1)}% of total pending order capital`}>
                                    {acctOrderWeight.toFixed(1)}% Capital
                                  </span>
                                )}
                              </div>

                              <div className="account-group-right">
                                <div className="vault-metric-chip">
                                  <span className="metric-chip-label">Pending Capital</span>
                                  <span className="metric-chip-val mono bold" style={{ color: 'var(--accent-cyan)' }}>{formatCurrency(acctPendingValue)}</span>
                                </div>
                                <span className="vault-toggle-pill">
                                  {isCollapsed ? 'Expand' : 'Collapse'}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Order Rows (Visible when expanded) */}
                        {!isCollapsed && items.map((ord, i) => {
                          const side = ord.transaction_type || (ord as any).transactionType;
                          const price = ord.price;
                          const trigger = ord.trigger_price || (ord as any).triggerPrice || 0;
                          const isBuy = side === 'BUY';

                          return (
                            <tr key={ord.order_id || (ord as any).orderId || i}>
                              <td className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                {ord.order_id || (ord as any).orderId}
                              </td>
                              <td>
                                <strong style={{ color: 'var(--text-primary)' }}>{ord.symbol || (ord as any).tradingsymbol}</strong>
                              </td>
                              <td>
                                <span className={`badge ${isBuy ? 'badge-success' : 'badge-danger'}`}>
                                  {side}
                                </span>
                              </td>
                              <td className="mono right-align">{ord.quantity || ord.qty}</td>
                              <td className="mono right-align" style={{ fontWeight: '700' }}>{formatCurrency(price)}</td>
                              <td className="mono right-align" style={{ color: 'var(--accent-amber)' }}>
                                {trigger > 0 ? formatCurrency(trigger) : '—'}
                              </td>
                              <td className="mono">{ord.order_type || (ord as any).orderType}</td>
                              <td>
                                <span className="badge badge-success" style={{ background: 'rgba(255, 159, 28, 0.15)', color: 'var(--accent-amber)', borderColor: 'var(--accent-amber)' }}>
                                  {ord.status}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <BrokerLogo broker={ord.broker || 'ZERODHA'} size="xs" />
                                  <button
                                    className="btn-secondary"
                                    style={{ padding: '2px 8px', fontSize: '11px', color: 'var(--accent-rose)', borderColor: 'var(--accent-rose)' }}
                                    title="Cancel Order"
                                    onClick={() => handleCancelOrder(ord.order_id || (ord as any).orderId, ord.account_id || (ord as any).accountId || accId, ord.symbol || (ord as any).tradingsymbol, ord)}
                                  >
                                    <X size={12} color="var(--accent-rose)" />
                                    <span style={{ marginLeft: '4px' }}>Cancel</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {/* Account Subtotal Row (Visible when expanded) */}
                        {!isCollapsed && (
                          <tr className="vault-subtotal-row" style={{ background: 'color-mix(in srgb, var(--text-primary) 1.5%, transparent)', borderTop: '1px solid var(--border-subtle)' }}>
                            <td colSpan={3} style={{ padding: '8px 20px', fontSize: '11px', color: 'var(--text-muted)' }}>
                              Vault Pending Commitment
                            </td>
                            <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px' }}>
                              {items.reduce((s, it) => s + (it.quantity || it.qty || 0), 0)} Qty
                            </td>
                            <td className="mono right-align" style={{ fontWeight: 700, fontSize: '12px', color: 'var(--accent-cyan)' }}>
                              {formatCurrency(acctPendingValue)}
                            </td>
                            <td colSpan={4}></td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Native Mobile High-Density Pending Order Cards View (FIXED: Real order cards instead of copied MF cards) */}
          <div className="mobile-cards-view">
            {filteredOrders.length === 0 ? (
              <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                {ordersFilter ? `No pending orders match "${ordersFilter}".` : `No pending open orders found for ${selectedAccountLabel}.`}
              </div>
            ) : (
              Object.entries(openOrdersByAccount).map(([accId, items]) => {
                const isCollapsed = ordersCollapsedGroups.has(accId);
                const acctPendingValue = items.reduce((sum, ord) => sum + ((ord.price || 0) * (ord.quantity || ord.qty || 0)), 0);
                const acctOrderWeight = totalOpenOrdersValue > 0 ? (acctPendingValue / totalOpenOrdersValue) * 100 : 0;

                return (
                  <div key={accId} className={`mobile-account-group ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
                    {/* Collapsible Mobile Account Header Button */}
                    <button
                      type="button"
                      className="mobile-account-group-header"
                      onClick={() => toggleOrdersGroupCollapse(accId)}
                      aria-expanded={!isCollapsed}
                    >
                      <div className="mobile-header-left">
                        <span className={`mobile-chevron-icon ${isCollapsed ? 'collapsed' : 'expanded'}`}>
                          <ChevronRight size={15} />
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <BrokerLogo broker={getAccountBroker(accId)} size="xs" />
                            <span className="mobile-account-title">{getAccountLabel(accId)}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                            <span>{items.length} {items.length === 1 ? 'Order' : 'Orders'}</span>
                            {totalOpenOrdersValue > 0 && (
                              <>
                                <span>·</span>
                                <span>{acctOrderWeight.toFixed(1)}% Capital</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mobile-header-right">
                        <span className="mobile-header-val mono bold" style={{ color: 'var(--accent-cyan)' }}>
                          {formatCurrency(acctPendingValue)}
                        </span>
                      </div>
                    </button>

                    {/* Cards List (Rendered when expanded) */}
                    {!isCollapsed && (
                      <div className="mobile-cards-list">
                        {items.map((ord, i) => {
                          const side = ord.transaction_type || (ord as any).transactionType;
                          const price = ord.price || 0;
                          const trigger = ord.trigger_price || (ord as any).triggerPrice || 0;
                          const qty = ord.quantity || ord.qty || 0;
                          const isBuy = side === 'BUY';
                          const cardKey = `ord-${ord.order_id || (ord as any).orderId || i}`;
                          const isExpanded = expandedOrderId === cardKey;

                          return (
                            <div 
                              key={cardKey} 
                              className={`mobile-holding-card ${isExpanded ? 'is-expanded' : ''} density-${density}`}
                              onClick={() => setExpandedOrderId(isExpanded ? null : cardKey)}
                            >
                              <div className="mobile-card-main-row">
                                <div className="mobile-card-left">
                                  <div className="mobile-card-title-line">
                                    <span className="mobile-card-symbol">{ord.symbol || (ord as any).tradingsymbol}</span>
                                    <span className={`badge ${isBuy ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '11px', padding: '1px 5px' }}>
                                      {side}
                                    </span>
                                    <span className="mobile-card-tag">{ord.order_type || (ord as any).orderType || 'LIMIT'}</span>
                                  </div>
                                  <div className="mobile-card-sub-line">
                                    <span>Qty: <strong className="mono">{qty}</strong></span>
                                    <span className="dot-sep">·</span>
                                    <span className="mono ltp-val">{formatCurrency(price)}</span>
                                  </div>
                                </div>

                                <div className="mobile-card-right">
                                  <div className="mobile-card-val mono bold" style={{ color: 'var(--accent-cyan)' }}>
                                    {formatCurrency(price * qty)}
                                  </div>
                                  <span className="badge badge-warning" style={{ fontSize: '11px', padding: '1px 5px' }}>
                                    {ord.status}
                                  </span>
                                </div>
                              </div>

                              {/* Hairline Order Tracker */}
                              <div className="mobile-card-hairline-track">
                                <div 
                                  className="mobile-card-hairline-fill" 
                                  style={{ 
                                    width: '100%',
                                    background: isBuy ? 'var(--profit-green)' : 'var(--loss-red)'
                                  }} 
                                />
                              </div>

                              {/* Expandable Action Drawer */}
                              {isExpanded && (
                                <div className="mobile-card-drawer" onClick={e => e.stopPropagation()}>
                                  <div className="mobile-drawer-stats">
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Order ID</span>
                                      <span className="drawer-stat-value mono">{ord.order_id || (ord as any).orderId}</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Trigger Price</span>
                                      <span className="drawer-stat-value mono" style={{ color: 'var(--accent-amber)' }}>
                                        {trigger > 0 ? formatCurrency(trigger) : '—'}
                                      </span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Exchange & Product</span>
                                      <span className="drawer-stat-value mono">{(ord as any).exchange || 'NSE'} · {(ord as any).product || 'CNC'}</span>
                                    </div>
                                    <div className="drawer-stat">
                                      <span className="drawer-stat-label">Vault</span>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                                        <BrokerLogo broker={ord.broker || 'ZERODHA'} size="xs" />
                                        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{ord.account_id || accId}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="mobile-drawer-actions">
                                    <button
                                      type="button"
                                      className="mobile-action-btn sell"
                                      style={{ width: '100%' }}
                                      onClick={() => handleCancelOrder(ord.order_id || (ord as any).orderId, ord.account_id || (ord as any).accountId || accId, ord.symbol || (ord as any).tradingsymbol, ord)}
                                    >
                                      CANCEL ORDER
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Tab: Advanced Portfolio Analytics & Visual Family Wealth Analyzer */}
      {activeTab === 'analyzer' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {analyzerData ? (
            <FamilyWealthAnalyzer 
              analyzerData={analyzerData}
              onSelectAccountScope={(accId) => {
                setIndividualScope(accId);
                handleSwitchTabAndScroll('holdings');
              }}
              onSwitchToRebalance={() => {
                handleSwitchTabAndScroll('rebalance');
              }}
              onSwitchToAllocationEditor={() => {
                handleSwitchTabAndScroll('rebalance');
              }}
            />
          ) : (
            <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Activity size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--accent-cyan)' }} />
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>Loading Wealth Architecture &amp; Analytics...</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>Calculating multi-vault weights and exposure curves</div>
            </div>
          )}
          {trajectoryData && (
            <GrowthTrajectoryChart data={trajectoryData} />
          )}
        </div>
      )}

      {/* Tab: Institutional Risk Matrix & Overlap */}
      {activeTab === 'risk' && (
        <div className="portfolio-risk-tab-wrap">
          <RiskCenter />
        </div>
      )}

      {/* Tab: Family Vault Target Allocations & Drift Rebalancing */}
      {activeTab === 'rebalance' && (
        <div className="portfolio-rebalance-tab-wrap">
          <FamilyRebalancingSection 
            accounts={accounts}
            totalHoldingsValue={totalPortfolioValue}
            targetWeights={targetWeights}
            totalTargetSum={totalTargetSum}
            isTargetSumValid={isTargetSumValid}
            isSavingTargets={isSavingTargets}
            onResetToHoldings={handleResetToHoldings}
            onEqualize={handleEqualize}
            onTargetWeightChange={handleTargetWeightChange}
            onSaveTargets={handleSaveRebalanceTargets}
          />
        </div>
      )}

      {/* Tab: Exchange Auction Market Yield Scanner (Kite v3) */}
      {activeTab === 'auctions' && (
        <AuctionYieldScanner accountId={selectedAccountId} />
      )}
        </>
      )}
      {/* MF Modal */}
      {mfModalState?.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-card" style={{ maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ marginTop: 0, marginBottom: '16px', display: 'flex', justifyContent: 'space-between' }}>
              {mfModalState.mode === 'buy' ? 'Invest in Mutual Fund' : mfModalState.mode === 'redeem' ? 'Redeem Mutual Fund' : 'Start SIP'}
              <button onClick={() => setMfModalState(null)} className="btn-secondary" style={{ padding: '4px' }}><X size={16} /></button>
            </h3>
            <form onSubmit={handleMfSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="mono" style={{ fontSize: '11px' }}>ACCOUNT</label>
                <select 
                  className="mono"
                  style={{ width: '100%', padding: '8px' }}
                  value={mfForm.accountId}
                  onChange={e => setMfForm({...mfForm, accountId: e.target.value})}
                  required
                >
                  <option value="">Select Account</option>
                  {accounts.filter((a: Account) => a.status === 'connected').map((a: Account) => (
                    <option key={a.id} value={a.id}>{a.label} ({a.broker})</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="mono" style={{ fontSize: '11px' }}>SCHEME SYMBOL</label>
                <input 
                  type="text" 
                  className="mono" 
                  style={{ width: '100%', padding: '8px', textTransform: 'uppercase' }}
                  value={mfForm.symbol}
                  onChange={e => setMfForm({...mfForm, symbol: e.target.value})}
                  placeholder="e.g. INF200K01VW8"
                  required
                />
              </div>

              {mfModalState.mode === 'redeem' ? (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'amount'} onChange={() => setMfForm({...mfForm, type: 'amount'})} /> Amount
                  </label>
                  <label className="checkbox-label">
                    <input type="radio" checked={mfForm.type === 'qty'} onChange={() => setMfForm({...mfForm, type: 'qty'})} /> Units
                  </label>
                </div>
              ) : null}

              {(!mfModalState.mode.includes('redeem') || mfForm.type === 'amount') && (
                <div>
                  <label className="mono" style={{ fontSize: '11px' }}>AMOUNT (₹)</label>
                  <input 
                    type="number" 
                    className="mono" 
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.amount}
                    onChange={e => setMfForm({...mfForm, amount: Number(e.target.value)})}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'redeem' && mfForm.type === 'qty' && (
                <div>
                  <label className="mono" style={{ fontSize: '11px' }}>UNITS</label>
                  <input 
                    type="number" 
                    className="mono" 
                    style={{ width: '100%', padding: '8px' }}
                    value={mfForm.qty}
                    onChange={e => setMfForm({...mfForm, qty: Number(e.target.value)})}
                    required
                  />
                </div>
              )}

              {mfModalState.mode === 'sip' && (
                <div style={{ display: 'flex', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '11px' }}>FREQUENCY</label>
                    <select className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.freq} onChange={e => setMfForm({...mfForm, freq: e.target.value})}>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="mono" style={{ fontSize: '11px' }}>INSTALLMENT DAY</label>
                    <input type="number" min={1} max={31} className="mono" style={{ width: '100%', padding: '8px' }} value={mfForm.date} onChange={e => setMfForm({...mfForm, date: Number(e.target.value)})} />
                  </div>
                </div>
              )}

              <button type="submit" className="btn-primary" style={{ padding: '12px', marginTop: '12px' }} disabled={mfLoading}>
                {mfLoading ? 'Processing...' : 'Confirm'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Quick Trade Portal Drawer */}
      <QuickTradeDrawer
        isOpen={tradeModal.isOpen}
        onClose={() => setTradeModal(p => ({ ...p, isOpen: false }))}
        initialSymbol={tradeModal.symbol}
        initialTxType={tradeModal.side}
        initialPrice={tradeModal.price}
        initialQuantity={tradeModal.quantity}
      />
      {/* Pre-Flight Order Verification Modal */}
      <OrderPreFlightModal
        isOpen={Boolean(preFlightInstruction)}
        instruction={preFlightInstruction}
        isSubmitting={isSubmittingPreFlight}
        onConfirm={handleConfirmPreFlight}
        onCancel={() => setPreFlightInstruction(null)}
      />
    </main>
  );
}
