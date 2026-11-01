import { useState, useEffect, useMemo } from 'react';
import { 
  Plus, Trash2, TrendingUp, TrendingDown, Search, Zap, X, Info, 
  Sparkles, RefreshCw, ShieldCheck, BarChart3, Flame, Cpu, 
  Landmark, Bookmark, ArrowUpRight, ArrowDownRight 
} from 'lucide-react';
import { 
  fetchWatchlists, createWatchlist, addSymbolToWatchlist, 
  removeSymbolFromWatchlist, deleteWatchlist, fetchQuotes 
} from '../utils/api';
import { Quote } from '../types';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
import { EmptyState, NoSearchResults } from './common/StateView';
import { TickerAutocomplete } from './TickerAutocomplete';
import { useAppModal } from '../context/AppModalContext';
import './WatchlistManager.css';

interface Watchlist {
  id: string;
  name: string;
  is_auto: boolean;
  description?: string;
  symbols: string[];
}

interface WatchlistManagerProps {
  onSelectSymbol?: (symbol: string) => void;
  onQuickTrade?: (symbol: string) => void;
}

type SortMode = 'default' | 'gainers' | 'losers' | 'az' | 'price';

// Strip unicode emojis from string for clean typography
const cleanWatchlistName = (name: string): string => {
  if (!name) return '';
  return name.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '').trim();
};

const getWatchlistIcon = (w: Watchlist) => {
  const lowerId = w.id.toLowerCase();
  const lowerName = (w.name || '').toLowerCase();
  if (lowerId === 'auto_holdings' || lowerName.includes('holding')) {
    return <ShieldCheck size={12} color="var(--accent-cyan)" />;
  }
  if (lowerId === 'auto_indices' || lowerName.includes('index') || lowerName.includes('benchmark')) {
    return <BarChart3 size={12} color="var(--accent-amber)" />;
  }
  if (lowerName.includes('primary')) {
    return <Flame size={12} color="var(--loss-red)" />;
  }
  if (lowerName.includes('tech') || lowerName.includes('growth')) {
    return <Cpu size={12} color="var(--accent-cyan)" />;
  }
  if (lowerName.includes('bank') || lowerName.includes('financial')) {
    return <Landmark size={12} color="var(--profit-green)" />;
  }
  return <Bookmark size={12} color="var(--text-secondary)" />;
};

export function WatchlistManager({ onSelectSymbol, onQuickTrade }: WatchlistManagerProps) {
  const { showConfirm, showSuccess, showError } = useAppModal();
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>('auto_holdings');
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [filterQuery, setFilterQuery] = useState('');
  const [addSymbolInput, setAddSymbolInput] = useState('');
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    loadWatchlists();
  }, []);

  const activeWatchlist = watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];

  const refreshQuotes = async () => {
    if (activeWatchlist && activeWatchlist.symbols.length > 0) {
      setIsRefreshing(true);
      try {
        const quoteList = await fetchQuotes(activeWatchlist.symbols);
        const map: Record<string, Quote> = {};
        quoteList.forEach(q => {
          if (q && q.symbol) {
            map[q.symbol.toUpperCase()] = q;
          }
        });
        setQuotes(map);
      } catch (err) {
        console.error('Watchlist quote fetch error:', err);
      } finally {
        setIsRefreshing(false);
      }
    } else {
      setQuotes({});
    }
  };

  useEffect(() => {
    refreshQuotes();
  }, [activeWatchlistId, watchlists]);

  const loadWatchlists = async () => {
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
        setNewWatchlistName('');
        setIsCreatingNew(false);
      }
    } catch (err) {
      console.error('Failed creating watchlist:', err);
    }
  };

  const handleAddSymbol = async (e?: React.FormEvent, symOverride?: string) => {
    if (e) e.preventDefault();
    const sym = (symOverride || addSymbolInput).trim().toUpperCase();
    if (!sym || !activeWatchlist || activeWatchlist.is_auto) return;
    try {
      await addSymbolToWatchlist(activeWatchlist.id, sym);
      setAddSymbolInput('');
      await loadWatchlists();
    } catch (err) {
      console.error('Failed adding symbol:', err);
    }
  };

  const handleRemoveSymbol = async (sym: string) => {
    if (!activeWatchlist || activeWatchlist.is_auto) return;
    try {
      await removeSymbolFromWatchlist(activeWatchlist.id, sym);
      await loadWatchlists();
    } catch (err) {
      console.error('Failed removing symbol:', err);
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

  // Filter and Sort Symbols
  const processedSymbols = useMemo(() => {
    if (!activeWatchlist || !activeWatchlist.symbols) return [];
    
    let list = [...activeWatchlist.symbols];

    // Filter
    if (filterQuery.trim()) {
      const q = filterQuery.trim().toUpperCase();
      list = list.filter(s => s.toUpperCase().includes(q));
    }

    // Sort
    if (sortMode === 'gainers') {
      list.sort((a, b) => ((quotes[b]?.changePct || 0) - (quotes[a]?.changePct || 0)));
    } else if (sortMode === 'losers') {
      list.sort((a, b) => ((quotes[a]?.changePct || 0) - (quotes[b]?.changePct || 0)));
    } else if (sortMode === 'az') {
      list.sort((a, b) => a.localeCompare(b));
    } else if (sortMode === 'price') {
      list.sort((a, b) => ((quotes[b]?.ltp || 0) - (quotes[a]?.ltp || 0)));
    }

    return list;
  }, [activeWatchlist, filterQuery, sortMode, quotes]);

  // Summary Metrics
  const stats = useMemo(() => {
    if (!activeWatchlist || activeWatchlist.symbols.length === 0) {
      return { total: 0, gainers: 0, losers: 0, avgChange: 0 };
    }
    const syms = activeWatchlist.symbols;
    let gainers = 0;
    let losers = 0;
    let sumChange = 0;

    syms.forEach(s => {
      const q = quotes[s.toUpperCase()];
      if (q) {
        const chg = q.changePct || 0;
        sumChange += chg;
        if (chg > 0) gainers++;
        else if (chg < 0) losers++;
      }
    });

    return {
      total: syms.length,
      gainers,
      losers,
      avgChange: syms.length > 0 ? sumChange / syms.length : 0
    };
  }, [activeWatchlist, quotes]);

  return (
    <div className="glass-card watchlist-manager-card">
      {/* ── Top Header Section ── */}
      <div className="wl-header">
        <div className="wl-title-row">
          <div className="wl-title-left">
            <span className="section-tag" style={{ margin: 0 }}>Market Surveillance</span>
            <h3 className="wl-main-title">Watchlist Engine</h3>
          </div>
          <div className="wl-title-right">
            <button
              className="wl-action-icon-btn"
              onClick={refreshQuotes}
              disabled={isRefreshing}
              title="Refresh Watchlist Quotes"
            >
              <RefreshCw size={13} className={isRefreshing ? 'spin' : ''} />
            </button>
            <button
              className="btn-primary wl-new-btn"
              onClick={() => setIsCreatingNew(!isCreatingNew)}
              title="Create New Custom Watchlist"
            >
              <Plus size={13} /> New List
            </button>
          </div>
        </div>

        {/* ── Watchlist Tabs / Switcher ── */}
        <div 
          className="wl-tabs-container"
          onWheel={(e) => {
            if (e.deltaY !== 0) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
        >
          <div className="wl-tabs-scroll">
            {watchlists.map(w => {
              const isActive = w.id === activeWatchlistId;
              const displayName = cleanWatchlistName(w.name);
              return (
                <button
                  key={w.id}
                  className={`wl-tab-btn ${isActive ? 'active' : ''}`}
                  onClick={(e) => {
                    setActiveWatchlistId(w.id);
                    setFilterQuery('');
                    e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                  }}
                  title={displayName}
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

      {/* ── Create New Watchlist Modal/Input Panel ── */}
      {isCreatingNew && (
        <form onSubmit={handleCreateWatchlist} className="wl-create-panel">
          <div className="wl-create-input-wrapper">
            <Sparkles size={14} color="var(--accent-amber)" />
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

      {/* ── Control Bar: Search Filter & Sort & Add ── */}
      <div className="wl-toolbar">
        <div className="wl-search-box">
          <Search size={13} className="wl-search-icon" />
          <input
            type="text"
            placeholder="Filter symbols..."
            value={filterQuery}
            onChange={e => setFilterQuery(e.target.value)}
            className="mono"
          />
          {filterQuery && (
            <button className="wl-clear-btn" onClick={() => setFilterQuery('')}>
              <X size={11} />
            </button>
          )}
        </div>

        {/* Sort Dropdown / Toggle */}
        <div className="wl-sort-wrapper">
          <select 
            value={sortMode} 
            onChange={e => setSortMode(e.target.value as SortMode)}
            className="wl-sort-select mono"
            title="Sort Watchlist"
          >
            <option value="default">Sort: Default</option>
            <option value="gainers">Top Gainers %</option>
            <option value="losers">Top Losers %</option>
            <option value="price">Highest Price</option>
            <option value="az">Symbol (A-Z)</option>
          </select>
        </div>
      </div>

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

      {/* ── Stats Summary Bar ── */}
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

      {/* ── Column Headers for Pixel-Perfect Alignment ── */}
      <div className="wl-grid-header">
        <div className="wl-col-symbol">Symbol</div>
        <div className="wl-col-price">Last Price</div>
        <div className="wl-col-change">24h Chg</div>
        <div className="wl-col-actions">Actions</div>
      </div>

      {/* ── Symbol List Grid ── */}
      <div className="wl-symbols-list">
        {processedSymbols.length === 0 ? (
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
            const isUp = changePct >= 0;

            return (
              <div
                key={sym}
                className="wl-grid-row"
                onClick={() => onSelectSymbol && onSelectSymbol(sym)}
                title={`Click to load ${sym} in Trading Terminal`}
              >
                {/* Col 1: Symbol & Exchange */}
                <div className="wl-col-symbol">
                  <div className="wl-sym-primary">
                    <span className="wl-sym-name mono">{sym}</span>
                  </div>
                  <span className="wl-sym-exchange mono">NSE · EQ</span>
                </div>

                {/* Col 2: Price */}
                <div className="wl-col-price">
                  <span className="mono wl-price-val">
                    {ltp > 0 ? formatCurrency(ltp) : '—'}
                  </span>
                </div>

                {/* Col 3: Change Badge */}
                <div className="wl-col-change">
                  <span className={`wl-change-badge mono ${isUp ? 'profit' : 'loss'}`}>
                    {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {formatPercent(changePct)}
                  </span>
                </div>

                {/* Col 4: Quick Action Buttons */}
                <div className="wl-col-actions">
                  <button
                    className="wl-action-btn analytics"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSymbolAnalytics(sym);
                    }}
                    title="View Technical & Fundamental Analytics"
                  >
                    <Info size={12} />
                  </button>

                  {onQuickTrade && (
                    <button
                      className="wl-action-btn trade"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickTrade(sym);
                      }}
                      title="Quick Trade"
                    >
                      <Zap size={11} />
                    </button>
                  )}

                  {activeWatchlist && !activeWatchlist.is_auto && (
                    <button
                      className="wl-action-btn remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSymbol(sym);
                      }}
                      title="Remove from Watchlist"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Footer Section: Delete Custom List ── */}
      {activeWatchlist && !activeWatchlist.is_auto && (
        <div className="wl-footer">
          <button
            className="wl-delete-list-btn"
            onClick={() => handleDeleteWatchlist(activeWatchlist.id)}
          >
            <Trash2 size={12} /> Delete "{activeWatchlist.name}"
          </button>
        </div>
      )}

      {/* ── Instrument Details Analytics Modal ── */}
      {selectedSymbolAnalytics && (
        <InstrumentDetailsModal
          symbol={selectedSymbolAnalytics}
          onClose={() => setSelectedSymbolAnalytics(null)}
          onQuickTrade={onQuickTrade}
        />
      )}
    </div>
  );
}
