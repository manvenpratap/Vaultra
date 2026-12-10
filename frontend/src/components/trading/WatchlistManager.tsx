import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Plus, Trash2, TrendingUp, TrendingDown, Search, X, Info,
  RefreshCw, ShieldCheck, BarChart3, Flame, Cpu,
  Landmark, Bookmark, ArrowUpRight, ArrowDownRight, Pin, PinOff,
  Copy, Edit2, Download, UploadCloud, Layers, BarChart2,
  SlidersHorizontal, ChevronDown, RotateCcw
} from 'lucide-react';
import {
  fetchWatchlists, createWatchlist, addSymbolToWatchlist,
  removeSymbolFromWatchlist, deleteWatchlist, fetchQuotes,
  addSymbolsBatchToWatchlist, pinWatchlistSymbol, renameWatchlist,
  cloneWatchlist, fetchHoldings, fetchAccounts, prefetchInstrumentAnalytics
} from '../../utils/api';
import { Quote, Holding, Account } from '../../types';
import { AccountAvatar } from '../common/AccountAvatar';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import { MarketDepthMatrix } from './MarketDepthMatrix';

const InstrumentDetailsModal = lazy(() =>
  import('../research/InstrumentDetailsModal').then(m => ({ default: m.InstrumentDetailsModal })),
);
import { EmptyState, NoSearchResults } from '../common/StateView';
import { TickerAutocomplete } from './TickerAutocomplete';
import { useAppModal } from '../../context/AppModalContext';
import './WatchlistManager.css';

interface Watchlist {
  id: string;
  name: string;
  category?: 'holdings' | 'indices' | 'sector' | 'custom';
  is_auto: boolean;
  description?: string;
  symbols: string[];
  pinned_symbols?: string[];
}

interface WatchlistManagerProps {
  onSelectSymbol?: (symbol: string) => void;
  onQuickTrade?: (symbol: string, side?: 'BUY' | 'SELL') => void;
  holdings?: Holding[];
  accounts?: Account[];
}

type SortMode = 'default' | 'gainers' | 'losers' | 'az' | 'price' | 'volume';
type WatchlistViewMode = 'standard' | 'range' | 'volume' | 'spread52w';
type CategoryFilter = 'all' | 'holdings' | 'indices' | 'sector' | 'custom';

const cleanWatchlistName = (name: string): string => {
  if (!name) return '';
  return name.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '').trim();
};

const formatVolume = (vol: number | undefined): string => {
  if (!vol || isNaN(vol)) return '0';
  if (vol >= 10000000) return `${(vol / 10000000).toFixed(2)} Cr`;
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(2)} M`;
  if (vol >= 100000) return `${(vol / 100000).toFixed(1)} L`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)} K`;
  return vol.toLocaleString('en-IN');
};

const formatTurnoverCr = (vol: number | undefined, ltp: number | undefined): string => {
  if (!vol || !ltp) return '-';
  const valCr = (vol * ltp) / 10000000;
  if (valCr >= 100) return `₹${Math.round(valCr).toLocaleString('en-IN')} Cr`;
  return `₹${valCr.toFixed(2)} Cr`;
};

const getWatchlistIcon = (w: Watchlist) => {
  const lowerId = w.id.toLowerCase();
  const lowerName = (w.name || '').toLowerCase();
  const cat = w.category;

  if (lowerId === 'auto_holdings' || cat === 'holdings' || lowerName.includes('holding')) {
    return <ShieldCheck size={12} color="var(--accent-cyan)" />;
  }
  if (lowerId === 'auto_indices' || cat === 'indices' || lowerName.includes('index') || lowerName.includes('benchmark')) {
    return <BarChart3 size={12} color="var(--accent-amber)" />;
  }
  if (lowerName.includes('nifty 50') || lowerName.includes('bluechip')) {
    return <Flame size={12} color="var(--accent-amber)" />;
  }
  if (lowerName.includes('tech') || lowerName.includes('it titans')) {
    return <Cpu size={12} color="var(--accent-cyan)" />;
  }
  if (lowerName.includes('bank') || lowerName.includes('financial')) {
    return <Landmark size={12} color="var(--profit-green)" />;
  }
  if (lowerName.includes('auto') || lowerName.includes('mobility')) {
    return <Layers size={12} color="var(--accent-cyan)" />;
  }
  if (lowerName.includes('pharma') || lowerName.includes('healthcare')) {
    return <ShieldCheck size={12} color="var(--accent-cyan)" />;
  }
  if (cat === 'sector') {
    return <BarChart2 size={12} color="var(--accent-amber)" />;
  }
  return <Bookmark size={12} color="var(--text-secondary)" />;
};

export function WatchlistManager({ onSelectSymbol, onQuickTrade, holdings: propHoldings, accounts: propAccounts }: WatchlistManagerProps) {
  const { showConfirm, showSuccess, showError } = useAppModal();
  const [expandedDepthSymbol, setExpandedDepthSymbol] = useState<string | null>(null);
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [fetchedHoldings, setFetchedHoldings] = useState<Holding[]>([]);
  const [fetchedAccounts, setFetchedAccounts] = useState<Account[]>([]);
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>('auto_holdings');
  const [undoRemove, setUndoRemove] = useState<{ watchlistId: string; symbol: string } | null>(null);
  const [restoredSymbol, setRestoredSymbol] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const restoreTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      if (restoreTimerRef.current) window.clearTimeout(restoreTimerRef.current);
    };
  }, []);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [viewMode, setViewMode] = useState<WatchlistViewMode>('standard');
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [filterQuery, setFilterQuery] = useState('');
  const [addSymbolInput, setAddSymbolInput] = useState('');
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [bulkInput, setBulkInput] = useState('');
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isListsOpen, setIsListsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Price Tick Flash state and previous quotes cache
  const [tickFlashes, setTickFlashes] = useState<Record<string, 'up' | 'down'>>({});
  const prevQuotesRef = useRef<Record<string, number>>({});
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isListsOpen && !isSettingsOpen && !isCreatingNew && !isRenaming && !isBulkImportOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsListsOpen(false);
        setIsSettingsOpen(false);
        setIsCreatingNew(false);
        setIsRenaming(false);
        setIsBulkImportOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setIsListsOpen(false);
        setIsSettingsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isListsOpen, isSettingsOpen, isCreatingNew, isRenaming, isBulkImportOpen]);

  useEffect(() => {
    loadWatchlists();
  }, []);

  useEffect(() => {
    if (propHoldings !== undefined) return;
    let active = true;
    fetchHoldings()
      .then(data => {
        if (active && Array.isArray(data)) setFetchedHoldings(data);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [propHoldings]);

  useEffect(() => {
    if (propAccounts !== undefined) return;
    let active = true;
    fetchAccounts()
      .then(data => {
        if (active && Array.isArray(data)) setFetchedAccounts(data);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [propAccounts]);

  const accountsById = useMemo(() => {
    const map: Record<string, Account> = {};
    (propAccounts ?? fetchedAccounts).forEach(a => {
      if (a.id) map[a.id.toLowerCase()] = a;
      if (a.account_id) map[a.account_id.toLowerCase()] = a;
      if (a.userId) map[a.userId.toLowerCase()] = a;
      if (a.user_id) map[a.user_id.toLowerCase()] = a;
    });
    return map;
  }, [propAccounts, fetchedAccounts]);

  const holdingsBySymbol = useMemo(() => {
    const source = propHoldings ?? fetchedHoldings;
    const acc: Record<string, { qty: number; totalCost: number; costQty: number; holders: { accountId: string; qty: number; avgPrice: number }[] }> = {};
    source.forEach((h: any) => {
      const sym = (h?.symbol || '').toUpperCase().trim();
      const qty = Number(h?.qty ?? h?.total_qty ?? h?.quantity ?? 0);
      const avgPrice = Number(h?.avgPrice ?? h?.avg_price ?? 0);
      const accountId = String(h?.accountId ?? h?.account_id ?? '');
      if (!sym || qty <= 0) return;
      if (!acc[sym]) {
        acc[sym] = { qty: 0, totalCost: 0, costQty: 0, holders: [] };
      }
      acc[sym].qty += qty;
      if (avgPrice > 0) {
        acc[sym].totalCost += qty * avgPrice;
        acc[sym].costQty += qty;
      }
      if (accountId) {
        const existing = acc[sym].holders.find(item => item.accountId.toLowerCase() === accountId.toLowerCase());
        if (existing) {
          existing.qty += qty;
        } else {
          acc[sym].holders.push({ accountId, qty, avgPrice });
        }
      }
    });
    const result: Record<string, { qty: number; vwap: number; holders: { accountId: string; qty: number; avgPrice: number }[] }> = {};
    Object.entries(acc).forEach(([sym, data]) => {
      result[sym] = {
        qty: data.qty,
        vwap: data.costQty > 0 ? data.totalCost / data.costQty : 0,
        holders: data.holders,
      };
    });
    return result;
  }, [propHoldings, fetchedHoldings]);

  const activeWatchlist = useMemo(() => {
    return watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];
  }, [watchlists, activeWatchlistId]);

  const refreshQuotes = async () => {
    if (activeWatchlist && activeWatchlist.symbols.length > 0) {
      setIsRefreshing(true);
      try {
        const quoteList = await fetchQuotes(activeWatchlist.symbols);
        const map: Record<string, Quote> = {};
        const newFlashes: Record<string, 'up' | 'down'> = {};

        quoteList.forEach(q => {
          if (q && q.symbol) {
            const sym = q.symbol.toUpperCase();
            map[sym] = q;

            const prevLtp = prevQuotesRef.current[sym];
            if (prevLtp !== undefined && q.ltp !== prevLtp) {
              newFlashes[sym] = q.ltp > prevLtp ? 'up' : 'down';
            }
            prevQuotesRef.current[sym] = q.ltp;
          }
        });

        setQuotes(map);

        if (Object.keys(newFlashes).length > 0) {
          setTickFlashes(newFlashes);
          if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
          flashTimeoutRef.current = setTimeout(() => {
            setTickFlashes({});
          }, 800);
        }
      } catch (err) {
        console.error('Watchlist quote fetch error:', err);
      } finally {
        setIsRefreshing(false);
      }
    } else {
      setQuotes({});
    }
  };

  const activeSymbolsKey = activeWatchlist ? activeWatchlist.symbols.join(',') : '';
  useEffect(() => {
    refreshQuotes();
  }, [activeWatchlistId, activeSymbolsKey]);

  const [loadingWatchlists, setLoadingWatchlists] = useState(true);

  const loadWatchlists = async () => {
    setLoadingWatchlists(true);
    try {
      const data = await fetchWatchlists();
      if (data && data.watchlists) {
        setWatchlists(data.watchlists);
        if (!activeWatchlistId && data.watchlists.length > 0) {
          setActiveWatchlistId(data.watchlists[0].id);
        }
      }
    } catch (e) {
      console.error('Failed loading watchlists:', e);
    } finally {
      setLoadingWatchlists(false);
    }
  };

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWatchlistName.trim()) return;
    try {
      const res = await createWatchlist(newWatchlistName.trim());
      if (res && res.watchlist) {
        await loadWatchlists();
        setActiveWatchlistId(res.watchlist.id);
        setActiveCategory('custom');
        setNewWatchlistName('');
        setIsCreatingNew(false);
        showSuccess({
          title: 'Watchlist Created',
          badge: 'WATCHLIST // CREATED',
          message: `Created custom list "${res.watchlist.name}".`
        });
      }
    } catch (err) {
      console.error('Failed creating watchlist:', err);
    }
  };

  const handleRenameWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameValue.trim() || !activeWatchlist || activeWatchlist.is_auto) return;
    try {
      await renameWatchlist(activeWatchlist.id, renameValue.trim());
      await loadWatchlists();
      setIsRenaming(false);
      showSuccess({
        title: 'Watchlist Renamed',
        badge: 'WATCHLIST // RENAMED',
        message: `Watchlist updated to "${renameValue.trim()}".`
      });
    } catch (err: any) {
      showError({
        title: 'Failed to Rename',
        badge: 'WATCHLIST // ERROR',
        message: err.message || 'Could not rename watchlist.'
      });
    }
  };

  const handleCloneWatchlist = async () => {
    if (!activeWatchlist) return;
    try {
      const res = await cloneWatchlist(activeWatchlist.id);
      if (res && res.watchlist) {
        await loadWatchlists();
        setActiveWatchlistId(res.watchlist.id);
        setActiveCategory('custom');
        showSuccess({
          title: 'Watchlist Cloned',
          badge: 'WATCHLIST // CLONED',
          message: `Cloned "${activeWatchlist.name}" to editable custom list "${res.watchlist.name}".`
        });
      }
    } catch (err: any) {
      showError({
        title: 'Failed to Clone',
        badge: 'WATCHLIST // ERROR',
        message: err.message || 'Could not clone watchlist.'
      });
    }
  };

  const handleAddSymbol = async (e?: React.FormEvent, symOverride?: string) => {
    if (e) e.preventDefault();
    const sym = (symOverride || addSymbolInput).trim().toUpperCase();
    if (!sym || !activeWatchlist || activeWatchlist.is_auto) return;
    const prevSnapshot = watchlists;
    const targetId = activeWatchlist.id;
    setAddSymbolInput('');
    setWatchlists(prev => prev.map(w =>
      w.id === targetId && !(w.symbols || []).includes(sym)
        ? { ...w, symbols: [...(w.symbols || []), sym] }
        : w
    ));
    try {
      await addSymbolToWatchlist(targetId, sym);
      await loadWatchlists();
    } catch (err) {
      setWatchlists(prevSnapshot);
      console.error('Failed adding symbol:', err);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkInput.trim() || !activeWatchlist || activeWatchlist.is_auto) return;
    const rawTokens = bulkInput.split(/[\s,;\n]+/);
    const parsedSymbols = rawTokens
      .map(s => s.trim().toUpperCase().replace(/[^A-Z0-9&-]/g, ''))
      .filter(s => s.length >= 2);

    if (parsedSymbols.length === 0) return;

    try {
      await addSymbolsBatchToWatchlist(activeWatchlist.id, parsedSymbols);
      setBulkInput('');
      setIsBulkImportOpen(false);
      await loadWatchlists();
      showSuccess({
        title: 'Batch Import Completed',
        badge: 'WATCHLIST // IMPORT',
        message: `Added ${parsedSymbols.length} symbols to "${activeWatchlist.name}".`
      });
    } catch (err: any) {
      showError({
        title: 'Bulk Import Failed',
        badge: 'WATCHLIST // ERROR',
        message: err.message || 'Could not import symbols.'
      });
    }
  };

  const handleTogglePin = async (sym: string) => {
    if (!activeWatchlist) return;
    const isCurrentlyPinned = (activeWatchlist.pinned_symbols || []).includes(sym);
    const prevSnapshot = watchlists;
    const targetId = activeWatchlist.id;
    const isAuto = activeWatchlist.is_auto;

    setWatchlists(prev => prev.map(w => {
      if (w.id === targetId) {
        const pinned = new Set(w.pinned_symbols || []);
        if (isCurrentlyPinned) pinned.delete(sym);
        else pinned.add(sym);
        return { ...w, pinned_symbols: Array.from(pinned) };
      }
      return w;
    }));

    if (!isAuto) {
      try {
        await pinWatchlistSymbol(targetId, sym, !isCurrentlyPinned);
      } catch (err) {
        setWatchlists(prevSnapshot);
        console.error('Failed toggling pin:', err);
      }
    }
  };

  const handleRemoveSymbol = async (sym: string) => {
    if (!activeWatchlist || activeWatchlist.is_auto) return;
    const prevSnapshot = watchlists;
    const targetId = activeWatchlist.id;
    setWatchlists(prev => prev.map(w =>
      w.id === targetId
        ? {
            ...w,
            symbols: (w.symbols || []).filter(s => s !== sym),
            pinned_symbols: (w.pinned_symbols || []).filter(s => s !== sym),
          }
        : w
    ));
    try {
      await removeSymbolFromWatchlist(targetId, sym);
      setUndoRemove({ watchlistId: targetId, symbol: sym });
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => setUndoRemove(null), 5000);
    } catch (err) {
      setWatchlists(prevSnapshot);
      console.error('Failed removing symbol:', err);
    }
  };

  const handleUndoRemove = async () => {
    if (!undoRemove) return;
    const { watchlistId, symbol } = undoRemove;
    setUndoRemove(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    try {
      await addSymbolToWatchlist(watchlistId, symbol);
      setWatchlists(prev => prev.map(w =>
        w.id === watchlistId && !(w.symbols || []).includes(symbol)
          ? { ...w, symbols: [...(w.symbols || []), symbol] }
          : w
      ));
      setRestoredSymbol(symbol);
      if (restoreTimerRef.current) window.clearTimeout(restoreTimerRef.current);
      restoreTimerRef.current = window.setTimeout(() => setRestoredSymbol(null), 650);
    } catch (err) {
      console.error('Failed undoing symbol removal:', err);
    }
  };

  const handleDeleteWatchlist = (id: string) => {
    const target = watchlists.find(w => w.id === id);
    showConfirm({
      title: `Delete Watchlist "${target?.name || id}"?`,
      badge: 'WATCHLIST // DELETE',
      message: `Are you sure you want to remove the watchlist "${target?.name || id}"? This will delete all tracking configurations for this list.`,
      confirmLabel: 'Delete Watchlist',
      cancelLabel: 'Keep Watchlist',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteWatchlist(id);
          await loadWatchlists();
          setActiveWatchlistId('auto_holdings');
          showSuccess({
            title: 'Watchlist Deleted',
            badge: 'WATCHLIST // DELETED',
            message: `Watchlist "${target?.name || id}" was removed successfully.`
          });
        } catch (err: any) {
          showError({
            title: 'Failed to Delete Watchlist',
            badge: 'WATCHLIST // ERROR',
            message: err.message || 'Could not delete watchlist from server.'
          });
        }
      }
    });
  };

  const handleExportCSV = () => {
    if (!activeWatchlist || activeWatchlist.symbols.length === 0) return;
    const escapeCsvCell = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const rows = [
      ['Symbol', 'LTP', 'Change_INR', 'Change_Pct', 'Volume', 'Day_High', 'Day_Low', '52W_High', '52W_Low']
    ];
    activeWatchlist.symbols.forEach(sym => {
      const q = quotes[sym.toUpperCase()];
      rows.push([
        sym,
        q?.ltp ? q.ltp.toString() : '',
        q?.change !== undefined ? q.change.toString() : '',
        q?.changePct !== undefined ? q.changePct.toString() : '',
        q?.volume !== undefined ? q.volume.toString() : '',
        q?.high !== undefined ? q.high.toString() : '',
        q?.low !== undefined ? q.low.toString() : '',
        q?.year_high !== undefined ? q.year_high.toString() : '',
        q?.year_low !== undefined ? q.year_low.toString() : ''
      ]);
    });
    const csvText = rows.map(r => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${cleanWatchlistName(activeWatchlist.name).replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filter Watchlist Tabs by Active Category
  const filteredWatchlists = useMemo(() => {
    if (activeCategory === 'all') return watchlists;
    return watchlists.filter(w => {
      if (activeCategory === 'holdings') return w.id === 'auto_holdings' || w.category === 'holdings';
      if (activeCategory === 'indices') return w.id === 'auto_indices' || w.category === 'indices';
      if (activeCategory === 'sector') return w.category === 'sector';
      if (activeCategory === 'custom') return !w.is_auto || w.category === 'custom';
      return true;
    });
  }, [watchlists, activeCategory]);

  // Filter and Sort Symbols with Pinned Priority
  const processedSymbols = useMemo(() => {
    if (!activeWatchlist || !activeWatchlist.symbols) return [];

    let list = [...activeWatchlist.symbols];

    // Search Filter
    if (filterQuery.trim()) {
      const q = filterQuery.trim().toUpperCase();
      list = list.filter(s => s.toUpperCase().includes(q));
    }

    const pinnedSet = new Set(activeWatchlist.pinned_symbols || []);

    // Split pinned vs unpinned
    const pinned = list.filter(s => pinnedSet.has(s));
    const unpinned = list.filter(s => !pinnedSet.has(s));

    // Sort comparator
    const sortFn = (a: string, b: string) => {
      if (sortMode === 'gainers') {
        return (quotes[b]?.changePct || 0) - (quotes[a]?.changePct || 0);
      } else if (sortMode === 'losers') {
        return (quotes[a]?.changePct || 0) - (quotes[b]?.changePct || 0);
      } else if (sortMode === 'az') {
        return a.localeCompare(b);
      } else if (sortMode === 'price') {
        return (quotes[b]?.ltp || 0) - (quotes[a]?.ltp || 0);
      } else if (sortMode === 'volume') {
        return (quotes[b]?.volume || 0) - (quotes[a]?.volume || 0);
      }
      return 0;
    };

    if (sortMode !== 'default') {
      pinned.sort(sortFn);
      unpinned.sort(sortFn);
    }

    return [...pinned, ...unpinned];
  }, [activeWatchlist, filterQuery, sortMode, quotes]);

  // Summary Metrics & Breadth
  const stats = useMemo(() => {
    if (!activeWatchlist || activeWatchlist.symbols.length === 0) {
      return { total: 0, gainers: 0, losers: 0, unchanged: 0, avgChange: 0, advanceRatio: 50 };
    }
    const syms = activeWatchlist.symbols;
    let gainers = 0;
    let losers = 0;
    let unchanged = 0;
    let sumChange = 0;

    syms.forEach(s => {
      const q = quotes[s.toUpperCase()];
      if (q) {
        const chg = q.changePct || 0;
        sumChange += chg;
        if (chg > 0.05) gainers++;
        else if (chg < -0.05) losers++;
        else unchanged++;
      } else {
        unchanged++;
      }
    });

    const evaluated = gainers + losers + unchanged;
    const advanceRatio = evaluated > 0 ? (gainers / evaluated) * 100 : 50;

    return {
      total: syms.length,
      gainers,
      losers,
      unchanged,
      avgChange: syms.length > 0 ? sumChange / syms.length : 0,
      advanceRatio
    };
  }, [activeWatchlist, quotes]);

  const activeSettingsCount =
    (filterQuery.trim() ? 1 : 0) +
    (viewMode !== 'standard' ? 1 : 0) +
    (sortMode !== 'default' ? 1 : 0);

  const handleResetFilters = () => {
    setFilterQuery('');
    setViewMode('standard');
    setSortMode('default');
  };

  return (
    <div ref={cardRef} className="glass-card watchlist-manager-card">
      {/* ── Top Header Section (Compact Default State) ── */}
      <div className="wl-header">
        <div className="wl-title-row">
          <div className="wl-title-left">
            <span className="section-tag wl-eyebrow" style={{ margin: 0 }}>Market Surveillance</span>
            <div className="wl-title-switcher-line">
              <h3 className="wl-main-title">Watchlist Engine</h3>
              <button
                type="button"
                className={`wl-list-switcher-btn ${isListsOpen ? 'open' : ''}`}
                onClick={() => {
                  setIsListsOpen(prev => {
                    const next = !prev;
                    if (next) setIsSettingsOpen(false);
                    return next;
                  });
                }}
                aria-expanded={isListsOpen}
                aria-label="Switch Watchlist or Category"
                data-tooltip="Switch watchlist or filter by category (Portfolios, Indices, Sectors, Custom)"
              >
                <span className="wl-switcher-icon">
                  {activeWatchlist ? getWatchlistIcon(activeWatchlist) : <Bookmark size={12} />}
                </span>
                <span className="wl-switcher-name">
                  {activeWatchlist ? cleanWatchlistName(activeWatchlist.name) : 'Terminal'}
                </span>
                {activeWatchlist && (
                  <span className="wl-switcher-count mono">{activeWatchlist.symbols.length}</span>
                )}
                <ChevronDown size={12} className={`wl-switcher-chevron ${isListsOpen ? 'open' : ''}`} />
              </button>
            </div>
          </div>
          <div className="wl-title-right">
            <button
              type="button"
              className="wl-action-icon-btn"
              onClick={refreshQuotes}
              disabled={isRefreshing}
              aria-label="Refresh Quotes"
              data-tooltip="Refresh live watchlist quotes"
            >
              <RefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className={`wl-action-icon-btn wl-settings-toggle-btn ${isSettingsOpen || activeSettingsCount > 0 ? 'active' : ''}`}
              onClick={() => {
                setIsSettingsOpen(prev => {
                  const next = !prev;
                  if (next) setIsListsOpen(false);
                  return next;
                });
              }}
              aria-expanded={isSettingsOpen}
              aria-label="Toggle Watchlist Filters and Settings"
              data-tooltip="Reveal symbol search, display view (Price / Range / Volume / 52W), sort order & list tools"
            >
              <SlidersHorizontal size={13} />
              <span className="wl-settings-btn-label">Filters</span>
              {activeSettingsCount > 0 && (
                <span className="wl-active-count-badge mono">{activeSettingsCount}</span>
              )}
            </button>
            <button
              type="button"
              className="btn-primary wl-new-btn"
              onClick={() => {
                setIsCreatingNew(prev => !prev);
                setIsListsOpen(false);
              }}
              aria-label="Create New Custom Watchlist"
              data-tooltip="Create a new custom watchlist"
            >
              <Plus size={13} /> New List
            </button>
          </div>
        </div>

        {/* ── Collapsible Watchlist & Category Switcher Drawer ── */}
        {isListsOpen && (
          <div className="wl-disclosure-panel wl-lists-panel" role="region" aria-label="Watchlist Selector">
            <div className="wl-category-pills">
              {[
                { id: 'all' as CategoryFilter, label: 'All' },
                { id: 'holdings' as CategoryFilter, label: 'Portfolios' },
                { id: 'indices' as CategoryFilter, label: 'Indices' },
                { id: 'sector' as CategoryFilter, label: 'Sectors' },
                { id: 'custom' as CategoryFilter, label: 'Custom' },
              ].map(c => (
                <button
                  key={c.id}
                  type="button"
                  className={`wl-cat-btn ${activeCategory === c.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div
              className="wl-tabs-container"
              onWheel={(e) => {
                if (e.deltaY !== 0) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
            >
              <div className="wl-tabs-scroll">
                {filteredWatchlists.map(w => {
                  const isActive = w.id === activeWatchlistId;
                  const displayName = cleanWatchlistName(w.name);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className={`wl-tab-btn ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        setActiveWatchlistId(w.id);
                        setFilterQuery('');
                        setIsListsOpen(false);
                      }}
                      title={w.description || displayName}
                    >
                      <span className="wl-tab-icon">{getWatchlistIcon(w)}</span>
                      <span className="wl-tab-name">{displayName}</span>
                      <span className="wl-tab-count mono">{w.symbols.length}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── Collapsible Filters, Display View & List Settings Drawer ── */}
        {isSettingsOpen && (
          <div className="wl-disclosure-panel wl-settings-panel" role="region" aria-label="Watchlist Filters and Settings">
            <div className="wl-toolbar">
              <div className="wl-search-box">
                <Search size={13} className="wl-search-icon" />
                <input
                  type="text"
                  placeholder="Filter symbols..."
                  value={filterQuery}
                  onChange={e => setFilterQuery(e.target.value)}
                  className="mono"
                  autoFocus
                />
                {filterQuery && (
                  <button type="button" className="wl-clear-btn" onClick={() => setFilterQuery('')} aria-label="Clear filter">
                    <X size={11} />
                  </button>
                )}
              </div>

              {/* View Mode Toggle */}
              <div className="wl-view-modes">
                <button
                  type="button"
                  className={`wl-view-btn ${viewMode === 'standard' ? 'active' : ''}`}
                  onClick={() => setViewMode('standard')}
                  title="Standard Price & Change View"
                >
                  Price
                </button>
                <button
                  type="button"
                  className={`wl-view-btn ${viewMode === 'range' ? 'active' : ''}`}
                  onClick={() => setViewMode('range')}
                  title="Intraday Range Bar View"
                >
                  Range
                </button>
                <button
                  type="button"
                  className={`wl-view-btn ${viewMode === 'volume' ? 'active' : ''}`}
                  onClick={() => setViewMode('volume')}
                  title="Volume & Turnover View"
                >
                  Volume
                </button>
                <button
                  type="button"
                  className={`wl-view-btn ${viewMode === 'spread52w' ? 'active' : ''}`}
                  onClick={() => setViewMode('spread52w')}
                  title="52-Week Range & Distance View"
                >
                  52W
                </button>
              </div>

              {/* Sort Dropdown */}
              <div className="wl-sort-wrapper">
                <select
                  value={sortMode}
                  onChange={e => setSortMode(e.target.value as SortMode)}
                  className="wl-sort-select mono"
                  title="Sort Watchlist"
                  aria-label="Sort Watchlist"
                >
                  <option value="default">Sort: Default</option>
                  <option value="gainers">Top Gainers %</option>
                  <option value="losers">Top Losers %</option>
                  <option value="price">Highest Price</option>
                  <option value="volume">Highest Volume</option>
                  <option value="az">Symbol (A-Z)</option>
                </select>
              </div>
            </div>

            <div className="wl-drawer-actions">
              <div className="wl-drawer-actions-group">
                <button
                  type="button"
                  className="wl-drawer-tool-btn"
                  onClick={handleExportCSV}
                  data-tooltip="Export current watchlist quotes to CSV"
                >
                  <Download size={12} /> Export CSV
                </button>
                <button
                  type="button"
                  className="wl-drawer-tool-btn"
                  onClick={handleCloneWatchlist}
                  data-tooltip="Clone active list into an editable custom watchlist"
                >
                  <Copy size={12} /> Clone List
                </button>
                {activeWatchlist && !activeWatchlist.is_auto && (
                  <button
                    type="button"
                    className={`wl-drawer-tool-btn ${isBulkImportOpen ? 'active' : ''}`}
                    onClick={() => setIsBulkImportOpen(prev => !prev)}
                    data-tooltip="Bulk paste comma or space separated symbols"
                  >
                    <UploadCloud size={12} /> Bulk Import
                  </button>
                )}
              </div>
              {activeSettingsCount > 0 && (
                <button
                  type="button"
                  className="wl-drawer-reset-btn"
                  onClick={handleResetFilters}
                  data-tooltip="Reset search, column view, and sort order to default"
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Quiet Active Filter Strip (Only shown when Settings Drawer is collapsed and filters differ from default) ── */}
        {!isSettingsOpen && activeSettingsCount > 0 && (
          <div className="wl-active-summary-strip">
            <span className="wl-active-summary-text mono">
              {[
                filterQuery.trim() ? `Query: "${filterQuery.trim()}"` : null,
                viewMode !== 'standard' ? `View: ${viewMode === 'spread52w' ? '52W' : viewMode.toUpperCase()}` : null,
                sortMode !== 'default' ? `Sort: ${sortMode.toUpperCase()}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <button
              type="button"
              className="wl-active-reset-link"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* ── Create New Watchlist Modal/Input Panel ── */}
      {isCreatingNew && (
        <form onSubmit={handleCreateWatchlist} className="wl-create-panel">
          <div className="wl-create-input-wrapper">
            <Bookmark size={14} color="var(--accent-amber)" />
            <input
              type="text"
              placeholder="Watchlist Name (e.g. Momentum Breakouts)"
              value={newWatchlistName}
              onChange={e => setNewWatchlistName(e.target.value)}
              className="mono"
              autoFocus
            />
          </div>
          <div className="wl-create-actions">
            <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '11px' }}>
              Create
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: '11px' }}
              onClick={() => setIsCreatingNew(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* ── Rename Custom Watchlist Panel ── */}
      {isRenaming && (
        <form onSubmit={handleRenameWatchlist} className="wl-create-panel">
          <div className="wl-create-input-wrapper">
            <Edit2 size={14} color="var(--accent-cyan)" />
            <input
              type="text"
              placeholder="Enter new name..."
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              className="mono"
              autoFocus
            />
          </div>
          <div className="wl-create-actions">
            <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '11px' }}>
              Save
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: '11px' }}
              onClick={() => setIsRenaming(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* ── Bulk Import Modal ── */}
      {isBulkImportOpen && (
        <form onSubmit={handleBulkImport} className="wl-bulk-panel">
          <div className="wl-bulk-header">
            <span className="mono bold" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
              Bulk Import Symbols into "{activeWatchlist?.name}"
            </span>
            <button
              type="button"
              className="wl-clear-btn"
              onClick={() => setIsBulkImportOpen(false)}
            >
              <X size={12} />
            </button>
          </div>
          <textarea
            className="wl-bulk-textarea mono"
            placeholder="Paste NSE/BSE symbols separated by comma or space (e.g. RELIANCE, TCS, INFY, TATAPOWER, ZOMATO)..."
            value={bulkInput}
            onChange={e => setBulkInput(e.target.value)}
            rows={3}
            autoFocus
          />
          <div className="wl-bulk-actions">
            <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '11px' }}>
              Add All Symbols
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: '11px' }}
              onClick={() => setIsBulkImportOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* ── Quick Add Bar (For Custom Watchlists) ── */}
      {activeWatchlist && !activeWatchlist.is_auto && (
        <form onSubmit={handleAddSymbol} className="wl-add-bar" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{ flex: 1 }}>
            <TickerAutocomplete
              value={addSymbolInput}
              onChange={val => setAddSymbolInput(val)}
              onSelect={sym => {
                setAddSymbolInput(sym);
              }}
              placeholder="+ Add NSE/BSE Symbol (e.g. TATASTEEL, INFY)..."
              size="compact"
            />
          </div>
          <button type="submit" className="btn-secondary wl-add-btn" disabled={!addSymbolInput.trim()}>
            <Plus size={12} /> Add
          </button>
        </form>
      )}

      {/* ── Stats Summary Bar & Breadth Meter ── */}
      <div className="wl-stats-container">
        <div className="wl-stats-bar">
          <div className="wl-stat-item">
            <span className="wl-stat-label">Total</span>
            <span className="wl-stat-val mono">{stats.total}</span>
          </div>
          <div className="wl-stat-divider" />
          <div className="wl-stat-item">
            <span className="wl-stat-label">Adv / Dec</span>
            <span className="wl-stat-val mono wl-adv-dec-group">
              <span className="wl-stat-pill profit" title={`${stats.gainers} Advancing Symbols`}>
                <ArrowUpRight size={11} />
                <span>{stats.gainers}</span>
              </span>
              <span className="wl-stat-slash">/</span>
              <span className="wl-stat-pill loss" title={`${stats.losers} Declining Symbols`}>
                <ArrowDownRight size={11} />
                <span>{stats.losers}</span>
              </span>
            </span>
          </div>
          <div className="wl-stat-divider" />
          <div className="wl-stat-item">
            <span className="wl-stat-label">Avg Chg</span>
            <span className={`wl-stat-val mono ${stats.avgChange >= 0 ? 'text-profit' : 'text-loss'}`}>
              {formatPercent(stats.avgChange)}
            </span>
          </div>
        </div>

        {/* Real-time Breadth Bar */}
        <div className="wl-breadth-meter-track" title={`Advances: ${stats.gainers} · Declines: ${stats.losers} · Flat: ${stats.unchanged}`}>
          <div
            className="wl-breadth-fill-gain"
            style={{ width: `${stats.total > 0 ? (stats.gainers / stats.total) * 100 : 50}%` }}
          />
          <div
            className="wl-breadth-fill-flat"
            style={{ width: `${stats.total > 0 ? (stats.unchanged / stats.total) * 100 : 0}%` }}
          />
          <div
            className="wl-breadth-fill-loss"
            style={{ width: `${stats.total > 0 ? (stats.losers / stats.total) * 100 : 50}%` }}
          />
        </div>
      </div>

      {/* ── Dynamic Column Headers ── */}
      <div className="wl-grid-header">
        <div className="wl-col-symbol">Symbol</div>
        {viewMode === 'standard' && (
          <>
            <div className="wl-col-price">Last Price</div>
            <div className="wl-col-change">24h Chg</div>
          </>
        )}
        {viewMode === 'range' && (
          <>
            <div className="wl-col-price">Last Price</div>
            <div className="wl-col-range">Intraday Range (L - H)</div>
          </>
        )}
        {viewMode === 'volume' && (
          <>
            <div className="wl-col-price">Last Price</div>
            <div className="wl-col-volume">Volume / Turnover</div>
          </>
        )}
        {viewMode === 'spread52w' && (
          <>
            <div className="wl-col-price">Last Price</div>
            <div className="wl-col-spread52w">52W Range &amp; Distance</div>
          </>
        )}
        <div className="wl-col-actions">Quick Actions</div>
      </div>

      {undoRemove && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '7px 12px',
            margin: '6px 0',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
            fontSize: '12px',
            color: 'var(--text-secondary)',
          }}
        >
          <span>Removed <strong className="mono">{undoRemove.symbol}</strong> from watchlist.</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleUndoRemove}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 10px', fontSize: '11.5px' }}
            >
              <RotateCcw size={12} /> Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoRemove(null)}
              aria-label="Dismiss undo notice"
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {/* ── Symbol List Grid ── */}
      <div className="wl-symbols-list">
        {loadingWatchlists && watchlists.length === 0 ? (
          <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            Loading watchlists and live quotes…
          </div>
        ) : processedSymbols.length === 0 ? (
          filterQuery ? (
            <NoSearchResults
              query={filterQuery}
              onSelectSuggestion={(sym) => {
                setFilterQuery('');
                handleAddSymbol(undefined, sym);
              }}
              onClear={() => setFilterQuery('')}
            />
          ) : (
            <EmptyState
              compact
              badge="WATCHLIST_IDLE"
              title="Watchlist Empty"
              description="Assemble your high-conviction monitoring universe across NSE equities, indices, and derivatives."
              suggestions={activeWatchlist && !activeWatchlist.is_auto ? [
                { label: 'Add RELIANCE', onClick: () => handleAddSymbol(undefined, 'RELIANCE') },
                { label: 'Add HDFCBANK', onClick: () => handleAddSymbol(undefined, 'HDFCBANK') },
                { label: 'Add INFY', onClick: () => handleAddSymbol(undefined, 'INFY') },
                { label: 'Add TATAMOTORS', onClick: () => handleAddSymbol(undefined, 'TATAMOTORS') }
              ] : undefined}
            />
          )
        ) : (
          processedSymbols.map(sym => {
            const q = quotes[sym.toUpperCase()];
            const ltp = q ? q.ltp : 0;
            const changePct = q ? q.changePct || 0 : 0;
            const changeAbs = q?.change !== undefined ? q.change : (q?.close && ltp ? ltp - q.close : 0);
            const isUp = changePct >= 0;
            const isPinned = (activeWatchlist?.pinned_symbols || []).includes(sym);
            const flash = tickFlashes[sym.toUpperCase()];
            const holdingInfo = holdingsBySymbol[sym.toUpperCase()];

            // Range calculations
            const dayLow = q?.low || ltp * 0.985;
            const dayHigh = q?.high || ltp * 1.015;
            const rangeSpan = dayHigh > dayLow ? dayHigh - dayLow : 1;
            const rangePct = Math.min(Math.max(((ltp - dayLow) / rangeSpan) * 100, 0), 100);

            // 52W range calculations
            const w52Low = q?.year_low || ltp * 0.8;
            const w52High = q?.year_high || ltp * 1.2;
            const w52Span = w52High > w52Low ? w52High - w52Low : 1;
            const w52Pct = Math.min(Math.max(((ltp - w52Low) / w52Span) * 100, 0), 100);
            const distFromHigh = w52High > 0 ? ((ltp - w52High) / w52High) * 100 : 0;

            const isDepthExpanded = expandedDepthSymbol === sym;
            return (
              <React.Fragment key={sym}>
              <div
                className={`wl-grid-row ${flash ? `wl-tick-flash-${flash}` : ''} ${isPinned ? 'pinned-row' : ''} ${isDepthExpanded ? 'depth-expanded' : ''} ${restoredSymbol === sym ? 'craft-undo-restored' : ''}`}
                onClick={() => {
                  onSelectSymbol && onSelectSymbol(sym);
                  setExpandedDepthSymbol(prev => prev === sym ? null : sym);
                }}
                title={`Click to toggle Market Depth & load ${sym}`}
              >
                {/* Col 1: Symbol & Exchange & Pin */}
                <div className="wl-col-symbol">
                  <div className="wl-sym-primary">
                    {isPinned && (
                      <span className="wl-pin-badge" title="Pinned to top">
                        <Pin size={10} color="var(--accent-amber)" />
                      </span>
                    )}
                    <span className="wl-sym-name mono">{sym}</span>
                  </div>
                  {holdingInfo ? (
                    <div
                      className="wl-holding-meta mono"
                      title={holdingInfo.holders.map(holder => {
                        const acct = accountsById[holder.accountId.toLowerCase()];
                        const name = acct?.label || holder.accountId;
                        return `${name}: ${holder.qty.toLocaleString('en-IN')} sh @ ${holder.avgPrice > 0 ? formatCurrency(holder.avgPrice) : '-'}`;
                      }).join(' | ')}
                    >
                      {holdingInfo.holders.length > 0 && (
                        <span className="wl-holding-avatars">
                          {holdingInfo.holders.slice(0, 3).map(holder => {
                            const acct = accountsById[holder.accountId.toLowerCase()];
                            const label = acct?.label || holder.accountId;
                            return (
                              <AccountAvatar
                                key={holder.accountId}
                                account={acct}
                                label={label}
                                size={14}
                                className="wl-holding-avatar-item"
                                title={`${label}: ${holder.qty.toLocaleString('en-IN')} sh`}
                              />
                            );
                          })}
                          {holdingInfo.holders.length > 3 && (
                            <span className="wl-holding-avatar-more">+{holdingInfo.holders.length - 3}</span>
                          )}
                        </span>
                      )}
                      <span className="wl-holding-qty">{holdingInfo.qty.toLocaleString('en-IN')} sh</span>
                      <span className="wl-holding-vwap">@ {holdingInfo.vwap > 0 ? formatCurrency(holdingInfo.vwap) : '-'}</span>
                    </div>
                  ) : (
                    <span className="wl-sym-exchange mono">NSE &bull; EQ</span>
                  )}
                </div>

                {/* Col 2 & 3: Dynamic by View Mode */}
                {viewMode === 'standard' && (
                  <>
                    <div className="wl-col-price">
                      <span className={`mono wl-price-val ${flash ? (flash === 'up' ? 'text-profit' : 'text-loss') : ''}`}>
                        {ltp > 0 ? formatCurrency(ltp) : '-'}
                      </span>
                    </div>
                    <div className="wl-col-change">
                      <span className={`wl-change-badge mono ${isUp ? 'profit' : 'loss'}`}>
                        {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                        <span>{formatPercent(changePct)}</span>
                      </span>
                      {changeAbs !== 0 && (
                        <span className={`wl-change-abs mono ${isUp ? 'text-profit' : 'text-loss'}`}>
                          {isUp ? '+' : ''}{changeAbs.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </>
                )}

                {viewMode === 'range' && (
                  <>
                    <div className="wl-col-price">
                      <span className="mono wl-price-val">
                        {ltp > 0 ? formatCurrency(ltp) : '-'}
                      </span>
                    </div>
                    <div className="wl-col-range">
                      <div className="wl-range-bar-wrapper">
                        <span className="wl-range-bound mono">₹{Math.round(dayLow)}</span>
                        <div className="wl-range-track">
                          <div
                            className="wl-range-dot"
                            style={{ left: `${rangePct}%` }}
                            title={`LTP: ₹${ltp} (${rangePct.toFixed(0)}% of day range)`}
                          />
                        </div>
                        <span className="wl-range-bound mono">₹{Math.round(dayHigh)}</span>
                      </div>
                    </div>
                  </>
                )}

                {viewMode === 'volume' && (
                  <>
                    <div className="wl-col-price">
                      <span className="mono wl-price-val">
                        {ltp > 0 ? formatCurrency(ltp) : '-'}
                      </span>
                    </div>
                    <div className="wl-col-volume">
                      <span className="mono bold wl-vol-val">{formatVolume(q?.volume)} shs</span>
                      <span className="mono wl-turnover-val">{formatTurnoverCr(q?.volume, ltp)}</span>
                    </div>
                  </>
                )}

                {viewMode === 'spread52w' && (
                  <>
                    <div className="wl-col-price">
                      <span className="mono wl-price-val">
                        {ltp > 0 ? formatCurrency(ltp) : '-'}
                      </span>
                    </div>
                    <div className="wl-col-spread52w">
                      <div className="wl-range-bar-wrapper">
                        <span className="wl-range-bound mono">₹{Math.round(w52Low)}</span>
                        <div className="wl-range-track w52-track">
                          <div
                            className="wl-range-dot w52-dot"
                            style={{ left: `${w52Pct}%` }}
                            title={`52W Range: ${w52Pct.toFixed(0)}%`}
                          />
                        </div>
                        <span className="wl-range-bound mono">₹{Math.round(w52High)}</span>
                      </div>
                      <span className="mono wl-ath-dist">
                        {distFromHigh >= -1.0 ? 'Near 52W High' : `${distFromHigh.toFixed(1)}% vs 52W High`}
                      </span>
                    </div>
                  </>
                )}

                {/* Col 4: Quick Action Dock */}
                <div className="wl-col-actions">
                  {onQuickTrade && (
                    <>
                      <button
                        className="wl-action-btn buy-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickTrade(sym, 'BUY');
                        }}
                        title={`Quick Buy ${sym}`}
                      >
                        B
                      </button>
                      <button
                        className="wl-action-btn sell-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickTrade(sym, 'SELL');
                        }}
                        title={`Quick Sell ${sym}`}
                      >
                        S
                      </button>
                    </>
                  )}

                  <button
                    className={`wl-action-btn pin-btn ${isPinned ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTogglePin(sym);
                    }}
                    title={isPinned ? 'Unpin from Top' : 'Pin to Top'}
                  >
                    {isPinned ? <PinOff size={11} /> : <Pin size={11} />}
                  </button>

                  <button
                    className="wl-action-btn analytics"
                    onMouseEnter={() => prefetchInstrumentAnalytics(sym)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSymbolAnalytics(sym);
                    }}
                    title="View Technical & Fundamental Analytics"
                  >
                    <Info size={11} />
                  </button>

                  <button
                    className={`wl-action-btn depth-btn ${isDepthExpanded ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedDepthSymbol(prev => prev === sym ? null : sym);
                    }}
                    title="Toggle Inline Market Depth"
                  >
                    <BarChart2 size={11} />
                  </button>

                  {activeWatchlist && !activeWatchlist.is_auto && (
                    <button
                      className="wl-action-btn remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSymbol(sym);
                      }}
                      title="Remove from Watchlist"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </div>
              {isDepthExpanded && (
                <div role="presentation" className="wl-inline-depth-drawer" onClick={e => e.stopPropagation()}>
                  <MarketDepthMatrix
                    symbol={sym}
                    currentPrice={ltp}
                    onSelectPrice={(_price, side) => onQuickTrade && onQuickTrade(sym, side)}
                  />
                </div>
              )}
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* ── Footer Section: Custom Watchlist Governance ── */}
      {activeWatchlist && !activeWatchlist.is_auto && (
        <div className="wl-footer">
          <button
            className="wl-footer-btn"
            onClick={() => {
              setRenameValue(activeWatchlist.name);
              setIsRenaming(true);
            }}
            title="Rename Watchlist"
          >
            <Edit2 size={11} /> Rename
          </button>
          <button
            className="wl-delete-list-btn"
            onClick={() => handleDeleteWatchlist(activeWatchlist.id)}
            title="Delete Watchlist"
          >
            <Trash2 size={11} /> Delete List
          </button>
        </div>
      )}

      {/* ── Instrument Details Analytics Modal ── */}
      {selectedSymbolAnalytics && (
        <Suspense fallback={null}>
          <InstrumentDetailsModal
            symbol={selectedSymbolAnalytics}
            onClose={() => setSelectedSymbolAnalytics(null)}
            onQuickTrade={onQuickTrade}
          />
        </Suspense>
      )}
    </div>
  );
}