import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { searchMasterInstruments, MasterInstrument } from '../../utils/api';
import { isSpotIndex } from '../../utils/indices';
import './TickerAutocomplete.css';

export interface TickerAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (symbol: string, item?: MasterInstrument) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  size?: 'compact' | 'normal' | 'large';
  allowCustom?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  id?: string;
  filterTradableOnly?: boolean;
}

// Global in-memory cache for all 2,639 official instruments
let cachedInstruments: MasterInstrument[] | null = null;
let isFetchingMaster = false;
const listeners: Array<(items: MasterInstrument[]) => void> = [];

function loadMasterInstruments(callback: (items: MasterInstrument[]) => void) {
  if (cachedInstruments) {
    callback(cachedInstruments);
    return;
  }
  listeners.push(callback);
  if (!isFetchingMaster) {
    isFetchingMaster = true;
    fetch('/data/instruments.json')
      .then(res => res.json())
      .then((data: Array<{ s: string; n: string; e: string; t?: string; l?: number }>) => {
        cachedInstruments = data.map(d => ({
          symbol: d.s,
          name: d.n,
          exchange: d.e,
          series: d.t,
          lot_size: d.l,
          lotSize: d.l
        }));
        listeners.forEach(cb => cb(cachedInstruments!));
        listeners.length = 0;
      })
      .catch(err => {
        console.warn('Could not load /data/instruments.json, falling back to backend search:', err);
        isFetchingMaster = false;
      });
  }
}

export function TickerAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder = 'Search NSE/BSE symbol or company name...',
  autoFocus = false,
  className = '',
  size = 'normal',
  allowCustom = true,
  disabled = false,
  clearable = true,
  id,
  filterTradableOnly = false
}: TickerAutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [instruments, setInstruments] = useState<MasterInstrument[]>(cachedInstruments || []);
  const [remoteResults, setRemoteResults] = useState<MasterInstrument[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadMasterInstruments((items) => {
      setInstruments(items);
    });
  }, []);

  // Filter local instruments
  const cleanQ = value.trim().toUpperCase();

  const filteredItems = useMemo(() => {
    if (!cleanQ) return [];

    // Strip exchange prefix for matching if present
    const cleanNoPrefix = cleanQ.replace(/^(NSE|BSE|NFO):/, '');
    const tokens = cleanNoPrefix.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];

    const cleanCompact = tokens.join('');
    const hasMultipleTokens = tokens.length > 1;

    // Score & filter items
    const matches: Array<{ item: MasterInstrument; score: number }> = [];

    for (const inst of instruments) {
      const sym = inst.symbol.toUpperCase();
      const name = inst.name.toUpperCase();
      const symNoPrefix = sym.replace(/^(NSE|BSE|NFO):/, '');

      if (!hasMultipleTokens) {
        if (sym === cleanQ || symNoPrefix === cleanNoPrefix) {
          matches.push({ item: inst, score: 1 });
        } else if (sym.startsWith(cleanQ) || symNoPrefix.startsWith(cleanNoPrefix)) {
          matches.push({ item: inst, score: 2 });
        } else if (sym.includes(cleanQ) || symNoPrefix.includes(cleanNoPrefix)) {
          matches.push({ item: inst, score: 3 });
        } else if (name.startsWith(cleanQ) || name.startsWith(cleanNoPrefix)) {
          matches.push({ item: inst, score: 4 });
        } else if (name.includes(cleanQ) || name.includes(cleanNoPrefix)) {
          matches.push({ item: inst, score: 5 });
        }
      } else {
        // Multi-token: all words must be found across symbol or name
        const allMatch = tokens.every(tok => symNoPrefix.includes(tok) || name.includes(tok));
        if (allMatch) {
          let score = 5;
          if (symNoPrefix === cleanCompact) score = 1;
          else if (symNoPrefix.startsWith(cleanCompact)) score = 2;
          else if (symNoPrefix.includes(cleanCompact)) score = 3;
          else if (name.startsWith(tokens[0])) score = 4;
          matches.push({ item: inst, score });
        }
      }
    }

    matches.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.item.expiry && b.item.expiry) return a.item.expiry.localeCompare(b.item.expiry);
      return a.item.symbol.length - b.item.symbol.length;
    });

    const topLocal = matches.slice(0, 15).map(m => m.item);

    // Merge remote results if local results are few
    if (topLocal.length < 5 && remoteResults.length > 0) {
      const existingSyms = new Set(topLocal.map(i => i.symbol));
      for (const r of remoteResults) {
        if (!existingSyms.has(r.symbol)) {
          topLocal.push(r);
        }
      }
    }

    const resultList = filterTradableOnly
      ? topLocal.filter(item => item.series !== 'INDEX' && !isSpotIndex(item.symbol))
      : topLocal;

    return resultList;
  }, [cleanQ, instruments, remoteResults, filterTradableOnly]);

  // Query backend search if query is longer and few local results
  useEffect(() => {
    if (cleanQ.length >= 2 && filteredItems.length < 5) {
      const timer = setTimeout(() => {
        searchMasterInstruments(cleanQ, 10).then(res => {
          if (res && res.length > 0) {
            setRemoteResults(res);
          }
        });
      }, 150);
      return () => clearTimeout(timer);
    } else {
      setRemoteResults([]);
    }
  }, [cleanQ, filteredItems.length]);

  // Click outside listener
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelect = (item: MasterInstrument | string) => {
    const sym = typeof item === 'string' ? item : item.symbol;
    const inst = typeof item === 'string' ? undefined : item;
    onChange(sym);
    onSelect?.(sym, inst);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1 < filteredItems.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev - 1 >= 0 ? prev - 1 : filteredItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < filteredItems.length) {
        handleSelect(filteredItems[activeIndex]);
      } else if (allowCustom && cleanQ) {
        handleSelect(cleanQ);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const highlightMatch = (text: string, query: string) => {
    if (!query) return text;
    const cleanSub = query.replace(/^(NSE|BSE):/, '').trim();
    if (!cleanSub) return text;
    const idx = text.toUpperCase().indexOf(cleanSub.toUpperCase());
    if (idx === -1) return text;

    return (
      <>
        {text.slice(0, idx)}
        <mark className="t-match">{text.slice(idx, idx + cleanSub.length)}</mark>
        {text.slice(idx + cleanSub.length)}
      </>
    );
  };

  return (
    <div className={`ticker-autocomplete-container tac-size-${size} ${className}`} ref={containerRef}>
      <div className="tac-input-wrapper">
        <Search size={size === 'compact' ? 12 : size === 'large' ? 16 : 14} className="tac-search-icon" />
        <input
          id={id}
          ref={inputRef}
          type="text"
          value={value}
          onChange={e => {
            onChange(e.target.value.toUpperCase());
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => {
            if (value.trim()) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className="tac-input"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          autoComplete="off"
          spellCheck={false}
        />
        {clearable && value && (
          <button
            type="button"
            className="tac-clear-btn"
            onClick={() => {
              onChange('');
              onSelect?.('');
              setIsOpen(false);
              inputRef.current?.focus();
            }}
            title="Clear symbol"
          >
            <X size={size === 'compact' ? 11 : 13} />
          </button>
        )}
      </div>

      {/* Autocomplete Results Dropdown */}
      {isOpen && cleanQ && (
        <div className="tac-dropdown" role="listbox">
          {filteredItems.length === 0 ? (
            <div className="tac-empty">
              {allowCustom ? (
                <div 
                  className="tac-item active" 
                  onClick={() => handleSelect(cleanQ)}
                  style={{ justifyContent: 'center' }}
                >
                  <span>Select custom ticker <strong>"{cleanQ}"</strong> ↵</span>
                </div>
              ) : (
                <span>No matching symbols found for "{cleanQ}"</span>
              )}
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isIndex = item.series === 'INDEX' || isSpotIndex(item.symbol);
              const isBse = item.exchange === 'BSE' || item.symbol.startsWith('BSE:');
              const isNfo = item.exchange === 'NFO' || item.symbol.startsWith('NFO:') || item.series === 'FUT' || item.series === 'CE' || item.series === 'PE';
              const exchangeLabel = isIndex ? 'INDEX' : isNfo ? 'NFO' : isBse ? 'BSE' : 'NSE';
              const exchangeClass = isIndex ? 'index' : isNfo ? 'nfo' : isBse ? 'bse' : 'nse';
              const lotSize = item.lot_size || item.lotSize;

              return (
                <div
                  key={`${item.exchange}-${item.symbol}`}
                  className={`tac-item ${idx === activeIndex ? 'active' : ''}`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  role="option"
                  aria-selected={idx === activeIndex}
                >
                  <div className="tac-item-left">
                    <span className={`tac-exchange-pill ${exchangeClass}`}>
                      {exchangeLabel}
                    </span>
                    <span className="tac-symbol">
                      {highlightMatch(item.symbol, cleanQ)}
                    </span>
                    <span className="tac-name" title={item.name}>
                      {highlightMatch(item.name, cleanQ)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {isIndex ? (
                      <span className="tac-series-badge index mono">
                        NON-TRADABLE
                      </span>
                    ) : (
                      <>
                        {lotSize && lotSize > 1 && (
                          <span className="mono" style={{ fontSize: '9.5px', color: 'var(--accent-amber)', background: 'color-mix(in srgb, var(--accent-amber) 12%, transparent)', padding: '1px 5px', borderRadius: '3px' }}>
                            Lot: {lotSize}
                          </span>
                        )}
                        {item.series && item.series !== 'EQ' && (
                          <span className="mono" style={{ fontSize: '10px', color: isNfo ? 'var(--accent-purple, #ba68c8)' : 'var(--text-muted)', fontWeight: isNfo ? 700 : 500 }}>
                            {item.series}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

