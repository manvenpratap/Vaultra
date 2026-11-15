import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Sparkles, 
  LayoutDashboard, 
  Briefcase, 
  ShieldAlert, 
  LineChart, 
  Users, 
  FileText, 
  Activity, 
  Settings, 
  Zap, 
  Globe, 
  User, 
  TrendingUp, 
  X, 
  CornerDownLeft,
  Bot,
  Scale,
  Landmark
} from 'lucide-react';
import { useCommandPalette } from '../context/CommandPaletteContext';
import { usePortfolioScope } from '../context/PortfolioScopeContext';
import './CommandPalette.css';

interface CommandItem {
  id: string;
  category: 'Navigation' | 'Tactical Actions' | 'Account Vaults' | 'Asset Lookup';
  title: string;
  subtitle?: string;
  badge?: string;
  icon: any;
  perform: () => void;
}

interface CommandPaletteProps {
  onQuickTrade?: () => void;
}

export function CommandPalette({ onQuickTrade }: CommandPaletteProps) {
  const { isOpen, closePalette } = useCommandPalette();
  const { accounts, setConsolidatedScope, setIndividualScope } = usePortfolioScope();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Focus input automatically on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      // Canonical Hubs
      {
        id: 'nav-dashboard',
        category: 'Navigation',
        title: 'Executive Cockpit',
        subtitle: 'Multi-vault family wealth overview & consolidated trajectory',
        badge: 'HUB',
        icon: LayoutDashboard,
        perform: () => navigate('/'),
      },
      {
        id: 'nav-portfolio',
        category: 'Navigation',
        title: 'Portfolio & Rebalancing',
        subtitle: 'Consolidated equity assets, dynamic rebalancing & drift control',
        badge: 'HUB',
        icon: Briefcase,
        perform: () => navigate('/portfolio'),
      },
      {
        id: 'nav-trading',
        category: 'Navigation',
        title: 'Multi-Vault Order Flow (OMS)',
        subtitle: 'Sub-second order dispatch, Hamilton router & institutional beta hedge',
        badge: 'HUB',
        icon: LineChart,
        perform: () => navigate('/trading'),
      },
      {
        id: 'nav-vaults',
        category: 'Navigation',
        title: 'Risk Governance & Vaults',
        subtitle: 'Multi-broker credentials, execution guardrails & risk policies',
        badge: 'HUB',
        icon: ShieldAlert,
        perform: () => navigate('/vaults'),
      },
      {
        id: 'nav-lab',
        category: 'Navigation',
        title: 'Quant Lab & Alpha Engine',
        subtitle: 'Quantitative signals, algorithmic execution & backtesting engine',
        badge: 'HUB',
        icon: Bot,
        perform: () => navigate('/lab'),
      },

      // Specialized Stations & Sub-tabs
      {
        id: 'nav-sub-rebalance',
        category: 'Navigation',
        title: 'Family Rebalancing & Drift Control',
        subtitle: 'Market-condition-driven target weights & zero-tax tranche rebalancing',
        badge: 'PORTFOLIO',
        icon: Scale,
        perform: () => navigate('/portfolio?tab=rebalance'),
      },
      {
        id: 'nav-sub-tax',
        category: 'Navigation',
        title: 'Tax-Loss Harvesting Studio',
        subtitle: 'Budget FY25/26 STCG/LTCG harvesting & dividend income studio',
        badge: 'PORTFOLIO',
        icon: FileText,
        perform: () => navigate('/portfolio?tab=tax'),
      },
      {
        id: 'nav-sub-accounting',
        category: 'Navigation',
        title: 'Statutory Tax Filing & CA Accounting Pack',
        subtitle: '34 audit sieves, CA verification schedule & multi-broker P&L packs',
        badge: 'GOVERNANCE',
        icon: Landmark,
        perform: () => navigate('/vaults?tab=accounting'),
      },
      {
        id: 'nav-sub-funds',
        category: 'Navigation',
        title: 'Mutual Funds & SIPs Desk',
        subtitle: 'Active SIP schedules, fund units & NAV tracking',
        badge: 'PORTFOLIO',
        icon: Briefcase,
        perform: () => navigate('/portfolio?tab=funds'),
      },
      {
        id: 'nav-sub-signals',
        category: 'Navigation',
        title: 'Quantitative AI Signals Engine',
        subtitle: 'Real-time multi-agent quantitative signals & rebalance studio',
        badge: 'QUANT LAB',
        icon: Bot,
        perform: () => navigate('/lab?tab=signals'),
      },
      {
        id: 'nav-sub-algos',
        category: 'Navigation',
        title: 'Algorithmic Strategy Store',
        subtitle: 'Deployable algorithmic trading strategies & live bots',
        badge: 'QUANT LAB',
        icon: Zap,
        perform: () => navigate('/lab?tab=algos'),
      },
      {
        id: 'nav-sub-backtest',
        category: 'Navigation',
        title: 'Strategy Backtest & Pattern Engine',
        subtitle: '13 institutional models, Monte Carlo & universe sweep',
        badge: 'QUANT LAB',
        icon: Activity,
        perform: () => navigate('/lab?tab=backtest'),
      },
      {
        id: 'nav-sub-risk',
        category: 'Navigation',
        title: 'Risk & Derivatives Hedging Center',
        subtitle: 'Portfolio beta hedging, VaR analytics & Black-Scholes Greeks',
        badge: 'GOVERNANCE',
        icon: ShieldAlert,
        perform: () => navigate('/vaults?tab=risk'),
      },
      {
        id: 'nav-sub-accounts',
        category: 'Navigation',
        title: 'Broker Vaults & Multi-Broker Auth',
        subtitle: 'Zerodha, Upstox, Angel One & Groww session credentials',
        badge: 'GOVERNANCE',
        icon: Users,
        perform: () => navigate('/vaults?tab=vaults'),
      },
      {
        id: 'nav-sub-guardrails',
        category: 'Navigation',
        title: 'Execution Guardrails & Risk Limits',
        subtitle: 'Capital allocation ceilings, kill switches & order policy controls',
        badge: 'GOVERNANCE',
        icon: Settings,
        perform: () => navigate('/vaults?tab=guardrails'),
      },

      // Tactical Actions
      {
        id: 'action-quicktrade',
        category: 'Tactical Actions',
        title: 'Launch Quick Trade Drawer',
        subtitle: 'Deploy pro-rata sliced basket orders across family vaults',
        badge: 'ACTION',
        icon: Zap,
        perform: () => {
          if (onQuickTrade) onQuickTrade();
        },
      },
      {
        id: 'action-scope-consolidated',
        category: 'Tactical Actions',
        title: 'Switch Scope: Consolidated Family',
        subtitle: 'Aggregate all linked family vaults in unified mode',
        badge: 'SCOPE',
        icon: Globe,
        perform: () => setConsolidatedScope(),
      },
      {
        id: 'action-ai-scan',
        category: 'Tactical Actions',
        title: 'Run AI Market Quantitative Scan',
        subtitle: 'Trigger multi-agent quantitative scan across 110+ liquid equities',
        badge: 'AI',
        icon: Sparkles,
        perform: () => navigate('/lab?tab=signals'),
      },
      {
        id: 'action-universe-backtest',
        category: 'Tactical Actions',
        title: 'Run Universe Backtest Pattern Sweep',
        subtitle: 'Launch background simulation across 13 models and 10 instruments',
        badge: 'QUANT',
        icon: Activity,
        perform: () => navigate('/lab?tab=backtest'),
      },

      // Connected Vaults
      ...accounts.map(acc => {
        const accId = acc.id || (acc as any).account_id || acc.userId;
        return {
          id: `vault-${accId}`,
          category: 'Account Vaults' as const,
          title: `Switch Scope: ${acc.label} (${acc.userId})`,
          subtitle: `Isolate views to ${acc.label}'s portfolio on ${acc.broker || 'Broker'}`,
          badge: `${acc.broker || 'VAULT'}`,
          icon: User,
          perform: () => setIndividualScope(accId),
        };
      }),
    ];

    // If query exists, add dynamic Symbol actions
    const trimmed = query.trim().toUpperCase();
    if (trimmed.length >= 2) {
      items.unshift(
        {
          id: `symbol-trade-${trimmed}`,
          category: 'Asset Lookup',
          title: `Trade ${trimmed} in Terminal`,
          subtitle: `Open ${trimmed} with live market depth and pro-rata order form`,
          badge: 'TICKER',
          icon: TrendingUp,
          perform: () => navigate('/trading', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-ai-${trimmed}`,
          category: 'Asset Lookup',
          title: `Analyze ${trimmed} with AI Engine`,
          subtitle: `Run institutional valuation, regime detection, and news sentiment`,
          badge: 'AI',
          icon: Sparkles,
          perform: () => navigate('/lab?tab=signals', { state: { symbol: trimmed } }),
        },
        {
          id: `symbol-backtest-${trimmed}`,
          category: 'Asset Lookup',
          title: `Backtest ${trimmed} Strategies`,
          subtitle: `Benchmark 13 institutional quantitative models on ${trimmed}`,
          badge: 'BACKTEST',
          icon: Activity,
          perform: () => navigate('/lab?tab=backtest', { state: { symbol: trimmed } }),
        }
      );
    }

    return items;
  }, [accounts, navigate, onQuickTrade, query, setConsolidatedScope, setIndividualScope]);

  // Filter items matching query
  const filteredItems = useMemo(() => {
    if (!query.trim()) return allItems;
    const q = query.toLowerCase().trim();
    return allItems.filter(item => 
      item.title.toLowerCase().includes(q) || 
      (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
      (item.badge && item.badge.toLowerCase().includes(q)) ||
      item.category.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  // Reset selected index when filtered items change
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredItems.length]);

  // Keyboard navigation inside list
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        filteredItems[selectedIndex].perform();
        closePalette();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  };

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('.command-item.selected') as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div className="command-palette-backdrop" onClick={closePalette} role="dialog" aria-modal="true" aria-label="Command Palette">
      <div className="command-palette-container" onClick={(e) => e.stopPropagation()}>
        {/* Search Input Bar */}
        <div className="command-palette-search">
          <Search size={18} className="command-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="command-search-input"
            placeholder="Type a command, page, vault, or ticker (e.g. RELIANCE)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-autocomplete="list"
          />
          {query ? (
            <button 
              type="button" 
              className="command-clear-btn" 
              onClick={() => { setQuery(''); inputRef.current?.focus(); }}
              aria-label="Clear input"
            >
              <X size={15} />
            </button>
          ) : (
            <span className="command-esc-badge mono">ESC</span>
          )}
        </div>

        {/* Results List */}
        <div className="command-palette-list" ref={listRef} role="listbox">
          {filteredItems.length === 0 ? (
            <div className="command-empty-state">
              <Sparkles size={24} className="command-empty-icon" />
              <div className="command-empty-title">No matching commands found</div>
              <div className="command-empty-desc">
                Try searching for a page name (e.g. "Portfolio", "Terminal"), a vault name, or enter a stock ticker (e.g. "TCS").
              </div>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;

              return (
                <div
                  key={item.id}
                  className={`command-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    item.perform();
                    closePalette();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="command-item-left">
                    <div className="command-item-icon-wrap">
                      <Icon size={16} />
                    </div>
                    <div className="command-item-text">
                      <div className="command-item-title">{item.title}</div>
                      {item.subtitle && <div className="command-item-subtitle">{item.subtitle}</div>}
                    </div>
                  </div>

                  <div className="command-item-right">
                    {item.badge && <span className="command-item-badge mono">{item.badge}</span>}
                    {isSelected && <CornerDownLeft size={13} className="command-enter-icon" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Navigation Hints */}
        <div className="command-palette-footer">
          <div className="command-footer-hints">
            <span className="command-hint-item">
              <span className="command-key-kbd mono">↑</span>
              <span className="command-key-kbd mono">↓</span>
              <span>to navigate</span>
            </span>
            <span className="command-hint-item">
              <span className="command-key-kbd mono">↵</span>
              <span>to select</span>
            </span>
            <span className="command-hint-item">
              <span className="command-key-kbd mono">esc</span>
              <span>to dismiss</span>
            </span>
          </div>

          <div className="command-footer-badge mono">
            VAULTRA COMMAND
          </div>
        </div>
      </div>
    </div>
  );
}
