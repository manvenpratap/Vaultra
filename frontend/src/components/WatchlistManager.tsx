import { useState, useEffect } from 'react';
import { Plus, Trash2, TrendingUp, TrendingDown, Search, Zap, X, Info } from 'lucide-react';
import { fetchWatchlists, createWatchlist, addSymbolToWatchlist, removeSymbolFromWatchlist, deleteWatchlist, fetchQuotes } from '../utils/api';
import { Quote } from '../types';
import { formatCurrency, formatPercent } from '../utils/formatters';
import { InstrumentDetailsModal } from './InstrumentDetailsModal';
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

export function WatchlistManager({ onSelectSymbol, onQuickTrade }: WatchlistManagerProps) {
  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>('auto_holdings');
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [searchSymbol, setSearchSymbol] = useState('');
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [selectedSymbolAnalytics, setSelectedSymbolAnalytics] = useState<string | null>(null);

  useEffect(() => {
    loadWatchlists();
  }, []);

  const activeWatchlist = watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];

  useEffect(() => {
    if (activeWatchlist && activeWatchlist.symbols.length > 0) {
      fetchQuotes(activeWatchlist.symbols).then(quoteList => {
        const map: Record<string, Quote> = {};
        quoteList.forEach(q => {
          if (q && q.symbol) {
            map[q.symbol.toUpperCase()] = q;
          }
        });
        setQuotes(map);
      }).catch(console.error);
    } else {
      setQuotes({});
    }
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
      console.error(err);
    }
  };

  const handleAddSymbol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchSymbol.trim() || !activeWatchlist || activeWatchlist.is_auto) return;
    try {
      await addSymbolToWatchlist(activeWatchlist.id, searchSymbol.trim());
      setSearchSymbol('');
      await loadWatchlists();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRemoveSymbol = async (sym: string) => {
    if (!activeWatchlist || activeWatchlist.is_auto) return;
    try {
      await removeSymbolFromWatchlist(activeWatchlist.id, sym);
      await loadWatchlists();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteWatchlist = async (id: string) => {
    try {
      await deleteWatchlist(id);
      await loadWatchlists();
      setActiveWatchlistId('auto_holdings');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="glass-card watchlist-manager-card">
      {/* Header with Selector Dropdown */}
      <div className="watchlist-header">
        <div style={{ flex: 1 }}>
          <span className="section-tag">[ WATCHLIST_ENGINE ]</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <select
              value={activeWatchlistId}
              onChange={e => setActiveWatchlistId(e.target.value)}
              className="watchlist-select mono"
            >
              {watchlists.map(w => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.symbols.length})
                </option>
              ))}
            </select>
            <button
              className="btn-secondary"
              style={{ padding: '6px 10px', fontSize: '11px' }}
              onClick={() => setIsCreatingNew(!isCreatingNew)}
              title="Create Custom Watchlist"
            >
              <Plus size={14} /> New
            </button>
          </div>
        </div>
      </div>

      {/* New Watchlist Form Input */}
      {isCreatingNew && (
        <form onSubmit={handleCreateWatchlist} className="create-wl-form">
          <input
            type="text"
            placeholder="Watchlist Name (e.g. Banking Stocks)"
            value={newWatchlistName}
            onChange={e => setNewWatchlistName(e.target.value)}
            className="mono"
            autoFocus
          />
          <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }}>
            Save
          </button>
        </form>
      )}

      {/* Add Symbol Bar (only for custom watchlists) */}
      {activeWatchlist && !activeWatchlist.is_auto && (
        <form onSubmit={handleAddSymbol} className="add-symbol-form">
          <Search size={14} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Add NSE Symbol (e.g. INFY, TCS)"
            value={searchSymbol}
            onChange={e => setSearchSymbol(e.target.value)}
            className="mono"
          />
          <button type="submit" className="btn-secondary" style={{ padding: '4px 10px', fontSize: '11px' }}>
            + Add
          </button>
        </form>
      )}

      {/* Active Watchlist Meta Tag */}
      {activeWatchlist && activeWatchlist.description && (
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '8px 0 12px 0' }}>
          {activeWatchlist.description}
        </div>
      )}

      {/* Symbol List Grid */}
      <div className="watchlist-symbols-list">
        {(!activeWatchlist || activeWatchlist.symbols.length === 0) ? (
          <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '13px' }}>
            No symbols in this watchlist. Search and add symbols above.
          </div>
        ) : (
          activeWatchlist.symbols.map(sym => {
            const q = quotes[sym.toUpperCase()];
            const ltp = q ? q.ltp : 0;
            const changePct = q ? q.changePct || 0 : 0;
            const isUp = changePct >= 0;

            return (
              <div
                key={sym}
                className="watchlist-item-row"
                onClick={() => onSelectSymbol && onSelectSymbol(sym)}
              >
                <div className="wl-sym-info">
                  <span className="wl-sym-name mono">{sym}</span>
                  <span className="wl-sym-exchange mono">NSE</span>
                </div>

                <div className="wl-sym-price">
                  <span className="mono ltp-val">{formatCurrency(ltp)}</span>
                  <span className={`mono chg-val ${isUp ? 'profit' : 'loss'}`}>
                    {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                    {formatPercent(changePct)}
                  </span>
                </div>

                <div className="wl-sym-actions">
                  <button
                    className="btn-secondary flex-btn"
                    style={{ padding: '4px 8px', fontSize: '11px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSymbolAnalytics(sym);
                    }}
                    title="Open Fundamental & Technical Details"
                  >
                    <Info size={12} color="var(--accent-cyan)" />
                  </button>

                  {onQuickTrade && (
                    <button
                      className="btn-secondary flex-btn"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickTrade(sym);
                      }}
                      title="Quick Trade Symbol"
                    >
                      <Zap size={11} color="var(--accent-amber)" />
                    </button>
                  )}
                  {!activeWatchlist.is_auto && (
                    <button
                      className="icon-action-btn delete"
                      style={{ padding: '4px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveSymbol(sym);
                      }}
                      title="Remove Symbol"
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

      {/* Delete Custom Watchlist Option */}
      {activeWatchlist && !activeWatchlist.is_auto && (
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn-danger"
            style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
            onClick={() => handleDeleteWatchlist(activeWatchlist.id)}
          >
            <Trash2 size={12} /> Delete Watchlist
          </button>
        </div>
      )}

      {/* Instrument Details Modal */}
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
