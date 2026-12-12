import React, { useState, useEffect, useRef, useCallback } from 'react';
import { syncPreferenceKey } from '../../utils/preferencesSync';
import {
  LayoutGrid, RotateCcw, Plus, X, ExternalLink, Maximize2, Minimize2,
  Eye, LineChart, Zap, BarChart2, ClipboardList, Activity, Target, Columns,
  LucideIcon
} from 'lucide-react';

export type TerminalPanelId =
  | 'watchlist'
  | 'charts'
  | 'order_form'
  | 'market_depth'
  | 'ai_brief'
  | 'audit_log'
  | 'gtt'
  | 'trailing_stop';

export type PaneSlot = 'left' | 'center' | 'bottom' | 'right';

export interface TerminalLayoutState {
  presetId: string;
  leftWidthPct: number;
  rightWidthPct: number;
  topHeightPct: number;
  panes: Record<PaneSlot, TerminalPanelId[]>;
  activeTab: Record<PaneSlot, TerminalPanelId>;
}

export const PANEL_META: Record<TerminalPanelId, { label: string; shortLabel: string; icon: LucideIcon }> = {
  watchlist: { label: 'Marketwatch', shortLabel: 'Watchlist', icon: Eye },
  charts: { label: 'Live Chart', shortLabel: 'Chart', icon: LineChart },
  order_form: { label: 'Order Router', shortLabel: 'Order', icon: Zap },
  market_depth: { label: 'L2 Market Depth', shortLabel: 'Depth', icon: BarChart2 },
  ai_brief: { label: 'AI Research Brief', shortLabel: 'AI Brief', icon: Columns },
  audit_log: { label: 'Positions & Orders', shortLabel: 'Positions / Orders', icon: ClipboardList },
  gtt: { label: 'GTT Manager', shortLabel: 'GTT', icon: Activity },
  trailing_stop: { label: 'Trailing Stop', shortLabel: 'Trailing SL', icon: Target },
};

const ALL_PANELS: TerminalPanelId[] = [
  'watchlist',
  'charts',
  'order_form',
  'market_depth',
  'ai_brief',
  'audit_log',
  'gtt',
  'trailing_stop',
];

const LAYOUT_STORAGE_KEY = 'multitrader_kite_layout_v2';

export const PRESET_LAYOUTS: Record<string, { name: string; state: TerminalLayoutState }> = {
  classic: {
    name: 'Kite Classic',
    state: {
      presetId: 'classic',
      leftWidthPct: 22,
      rightWidthPct: 27,
      topHeightPct: 60,
      panes: {
        left: ['watchlist'],
        center: ['charts'],
        bottom: ['audit_log', 'gtt', 'trailing_stop'],
        right: ['market_depth', 'ai_brief'],
      },
      activeTab: {
        left: 'watchlist',
        center: 'charts',
        bottom: 'audit_log',
        right: 'market_depth',
      },
    },
  },
  chart_depth: {
    name: 'Chart + Depth',
    state: {
      presetId: 'chart_depth',
      leftWidthPct: 0,
      rightWidthPct: 28,
      topHeightPct: 65,
      panes: {
        left: [],
        center: ['charts'],
        bottom: ['audit_log'],
        right: ['market_depth'],
      },
      activeTab: {
        left: 'watchlist',
        center: 'charts',
        bottom: 'audit_log',
        right: 'market_depth',
      },
    },
  },
  scalper: {
    name: 'Scalper Pro',
    state: {
      presetId: 'scalper',
      leftWidthPct: 21,
      rightWidthPct: 0,
      topHeightPct: 58,
      panes: {
        left: ['watchlist'],
        center: ['charts', 'market_depth'],
        bottom: ['audit_log', 'gtt', 'trailing_stop'],
        right: [],
      },
      activeTab: {
        left: 'watchlist',
        center: 'charts',
        bottom: 'audit_log',
        right: 'market_depth',
      },
    },
  },
  focus_chart: {
    name: 'Focus Chart',
    state: {
      presetId: 'focus_chart',
      leftWidthPct: 0,
      rightWidthPct: 0,
      topHeightPct: 68,
      panes: {
        left: [],
        center: ['charts'],
        bottom: ['audit_log'],
        right: [],
      },
      activeTab: {
        left: 'watchlist',
        center: 'charts',
        bottom: 'audit_log',
        right: 'market_depth',
      },
    },
  },
};

function loadSavedLayout(): TerminalLayoutState {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TerminalLayoutState;
      if (parsed && parsed.panes && parsed.activeTab) {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt localStorage layout
  }
  return PRESET_LAYOUTS.classic.state;
}

interface KiteTerminalWorkspaceProps {
  tradeSymbol: string;
  renderPanel: (panelId: TerminalPanelId) => React.ReactNode;
  onPopoutPanel: (panelId: TerminalPanelId) => void;
  onOpenOrderFlyout: (side: 'BUY' | 'SELL') => void;
}

export function KiteTerminalWorkspace({
  tradeSymbol,
  renderPanel,
  onPopoutPanel,
  onOpenOrderFlyout,
}: KiteTerminalWorkspaceProps) {
  const [layout, setLayout] = useState<TerminalLayoutState>(loadSavedLayout);
  const [maximizedSlot, setMaximizedSlot] = useState<PaneSlot | null>(null);
  const [openAddMenuSlot, setOpenAddMenuSlot] = useState<PaneSlot | null>(null);
  const [draggingAxis, setDraggingAxis] = useState<'left' | 'right' | 'center-h' | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const centerColRef = useRef<HTMLDivElement | null>(null);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(layout);
      localStorage.setItem(LAYOUT_STORAGE_KEY, serialized);
      if (hasMountedRef.current) {
        syncPreferenceKey(LAYOUT_STORAGE_KEY, serialized);
      } else {
        hasMountedRef.current = true;
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [layout]);

  // Re-hydrate layout if backend SQLite preferences finish loading after mount or another tab updates it
  useEffect(() => {
    const onHydrated = () => {
      setLayout(loadSavedLayout());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === LAYOUT_STORAGE_KEY) {
        setLayout(loadSavedLayout());
      }
    };
    window.addEventListener('vaultra-preferences-hydrated', onHydrated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('vaultra-preferences-hydrated', onHydrated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Close "+ Add Panel" dropdown on outside click or Escape
  useEffect(() => {
    if (!openAddMenuSlot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenAddMenuSlot(null);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.kite-add-wrapper')) {
        setOpenAddMenuSlot(null);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [openAddMenuSlot]);

  // Drag-to-resize mouse handlers
  useEffect(() => {
    if (!draggingAxis) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (draggingAxis === 'left' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const pct = ((e.clientX - rect.left) / rect.width) * 100;
        setLayout(prev => ({
          ...prev,
          presetId: 'custom',
          leftWidthPct: Math.min(40, Math.max(14, Math.round(pct * 10) / 10)),
        }));
      } else if (draggingAxis === 'right' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const pct = ((rect.right - e.clientX) / rect.width) * 100;
        setLayout(prev => ({
          ...prev,
          presetId: 'custom',
          rightWidthPct: Math.min(45, Math.max(18, Math.round(pct * 10) / 10)),
        }));
      } else if (draggingAxis === 'center-h' && centerColRef.current) {
        const rect = centerColRef.current.getBoundingClientRect();
        const pct = ((e.clientY - rect.top) / rect.height) * 100;
        setLayout(prev => ({
          ...prev,
          presetId: 'custom',
          topHeightPct: Math.min(82, Math.max(25, Math.round(pct * 10) / 10)),
        }));
      }
    };

    const handleMouseUp = () => {
      setDraggingAxis(null);
    };

    document.body.style.userSelect = 'none';
    document.body.style.cursor = draggingAxis === 'center-h' ? 'row-resize' : 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingAxis]);

  const applyPreset = useCallback((presetKey: string) => {
    const preset = PRESET_LAYOUTS[presetKey];
    if (!preset) return;
    setMaximizedSlot(null);
    setLayout(preset.state);
  }, []);

  const handleSelectTab = (slot: PaneSlot, panelId: TerminalPanelId) => {
    setLayout(prev => ({
      ...prev,
      activeTab: { ...prev.activeTab, [slot]: panelId },
    }));
  };

  const handleCloseTab = (slot: PaneSlot, panelId: TerminalPanelId, e: React.MouseEvent) => {
    e.stopPropagation();
    setLayout(prev => {
      const nextTabs = prev.panes[slot].filter(id => id !== panelId);
      const nextActive =
        prev.activeTab[slot] === panelId
          ? nextTabs[0] || prev.activeTab[slot]
          : prev.activeTab[slot];
      return {
        ...prev,
        presetId: 'custom',
        panes: { ...prev.panes, [slot]: nextTabs },
        activeTab: { ...prev.activeTab, [slot]: nextActive },
      };
    });
    if (maximizedSlot === slot) {
      setMaximizedSlot(null);
    }
  };

  const handleAddTab = (slot: PaneSlot, panelId: TerminalPanelId) => {
    setLayout(prev => {
      const exists = prev.panes[slot].includes(panelId);
      const nextTabs = exists ? prev.panes[slot] : [...prev.panes[slot], panelId];
      const nextWidth =
        slot === 'left' && prev.leftWidthPct < 14
          ? 22
          : slot === 'right' && prev.rightWidthPct < 18
            ? 27
            : null;
      return {
        ...prev,
        presetId: 'custom',
        ...(slot === 'left' && nextWidth ? { leftWidthPct: nextWidth } : {}),
        ...(slot === 'right' && nextWidth ? { rightWidthPct: nextWidth } : {}),
        panes: { ...prev.panes, [slot]: nextTabs },
        activeTab: { ...prev.activeTab, [slot]: panelId },
      };
    });
    setOpenAddMenuSlot(null);
  };

  const renderPane = (slot: PaneSlot, style?: React.CSSProperties) => {
    const tabs = layout.panes[slot];
    if (!tabs || tabs.length === 0) return null;
    const activePanel = tabs.includes(layout.activeTab[slot]) ? layout.activeTab[slot] : tabs[0];
    const isMax = maximizedSlot === slot;

    return (
      <div
        className={`kite-pane ${isMax ? 'kite-pane-maximized' : ''}`}
        style={isMax ? undefined : style}
      >
        <div className="kite-pane-header">
          <div className="kite-pane-tabs">
            {tabs.map(panelId => {
              const meta = PANEL_META[panelId];
              const Icon = meta.icon;
              const isActive = activePanel === panelId;
              return (
                <button
                  key={panelId}
                  type="button"
                  className={`kite-pane-tab ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectTab(slot, panelId)}
                  title={meta.label}
                >
                  <Icon size={13} />
                  <span>{meta.shortLabel}</span>
                  <span
                    className="kite-tab-close"
                    role="button"
                    tabIndex={0}
                    aria-label={`Close ${meta.label}`}
                    onClick={e => handleCloseTab(slot, panelId, e)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleCloseTab(slot, panelId, e as unknown as React.MouseEvent);
                      }
                    }}
                  >
                    <X size={11} />
                  </span>
                </button>
              );
            })}

            <div className="kite-add-wrapper">
              <button
                type="button"
                className="kite-pane-add-btn"
                onClick={() => setOpenAddMenuSlot(openAddMenuSlot === slot ? null : slot)}
                data-tooltip="Add or switch panel in this pane"
                aria-label="Add panel"
              >
                <Plus size={13} />
              </button>
              {openAddMenuSlot === slot && (
                <div className="kite-add-menu">
                  <div className="kite-add-menu-title">Add Panel to Pane</div>
                  {ALL_PANELS.map(pid => {
                    const meta = PANEL_META[pid];
                    const Icon = meta.icon;
                    const alreadyIn = tabs.includes(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        className={`kite-add-menu-item ${alreadyIn ? 'in-pane' : ''}`}
                        onClick={() => handleAddTab(slot, pid)}
                      >
                        <Icon size={13} />
                        <span>{meta.label}</span>
                        {alreadyIn && <span className="kite-in-pane-badge">Active</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="kite-pane-actions">
            <button
              type="button"
              className="kite-pane-action-btn"
              onClick={() => onPopoutPanel(activePanel)}
              data-tooltip="Pop out to new window"
              aria-label={`Pop out ${PANEL_META[activePanel].label} to new window`}
            >
              <ExternalLink size={13} />
            </button>
            <button
              type="button"
              className="kite-pane-action-btn"
              onClick={() => setMaximizedSlot(isMax ? null : slot)}
              data-tooltip={isMax ? 'Restore pane size' : 'Maximize pane'}
              aria-label={isMax ? 'Restore pane size' : 'Maximize pane'}
            >
              {isMax ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>
        </div>

        <div className="kite-pane-body">
          {renderPanel(activePanel)}
        </div>
      </div>
    );
  };

  const hasLeft = layout.panes.left.length > 0 && layout.leftWidthPct > 0;
  const hasRight = layout.panes.right.length > 0 && layout.rightWidthPct > 0;
  const hasCenterTop = layout.panes.center.length > 0;
  const hasBottom = layout.panes.bottom.length > 0;

  return (
    <div className="kite-terminal-shell">
      {/* Top Customization & Presets Toolbar */}
      <div className="kite-toolbar">
        <div className="kite-toolbar-left">
          <span className="kite-toolbar-brand">
            <Columns size={14} color="var(--accent-cyan)" />
            <span>Kite Terminal</span>
            <span className="acb-exchange-tag mono">{tradeSymbol}</span>
          </span>

          <div className="kite-preset-group" role="group" aria-label="Layout presets">
            {Object.entries(PRESET_LAYOUTS).map(([key, preset]) => (
              <button
                key={key}
                type="button"
                className={`kite-preset-btn ${layout.presetId === key ? 'active' : ''}`}
                onClick={() => applyPreset(key)}
              >
                <LayoutGrid size={12} />
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        <div className="kite-toolbar-right">
          {!hasLeft && (
            <button
              type="button"
              className="kite-restore-btn"
              onClick={() => handleAddTab('left', 'watchlist')}
            >
              + Watchlist
            </button>
          )}
          {!hasCenterTop && (
            <button
              type="button"
              className="kite-restore-btn"
              onClick={() => handleAddTab('center', 'charts')}
            >
              + Chart
            </button>
          )}
          {!hasBottom && (
            <button
              type="button"
              className="kite-restore-btn"
              onClick={() => handleAddTab('bottom', 'audit_log')}
            >
              + Orders / Positions
            </button>
          )}
          {!hasRight && (
            <button
              type="button"
              className="kite-restore-btn"
              onClick={() => handleAddTab('right', 'market_depth')}
            >
              + Market Depth
            </button>
          )}

          <button
            type="button"
            className="kite-order-trigger-btn buy"
            onClick={() => onOpenOrderFlyout('BUY')}
            data-tooltip="Open Order Router flyout (BUY)"
          >
            <Zap size={12} /> Buy {tradeSymbol}
          </button>
          <button
            type="button"
            className="kite-order-trigger-btn sell"
            onClick={() => onOpenOrderFlyout('SELL')}
            data-tooltip="Open Order Router flyout (SELL)"
          >
            Sell
          </button>

          <button
            type="button"
            className="kite-reset-btn"
            onClick={() => applyPreset('classic')}
            data-tooltip="Reset terminal layout to Kite Classic default"
          >
            <RotateCcw size={12} />
            Reset Layout
          </button>
        </div>
      </div>

      {/* Resizable Multi-Pane Canvas */}
      <div ref={containerRef} className="kite-grid">
        {/* Left Pane */}
        {hasLeft && (
          <>
            {renderPane('left', { width: `${layout.leftWidthPct}%`, flexShrink: 0 })}
            <div
              className={`kite-resizer-v ${draggingAxis === 'left' ? 'dragging' : ''}`}
              onMouseDown={() => setDraggingAxis('left')}
              title="Drag to resize Watchlist pane"
              role="separator"
              aria-orientation="vertical"
            />
          </>
        )}

        {/* Center Column (Top + Bottom Split) */}
        {(hasCenterTop || hasBottom) && (
          <div ref={centerColRef} className="kite-center-col">
            {hasCenterTop &&
              renderPane('center', {
                height: hasBottom ? `${layout.topHeightPct}%` : '100%',
                flexShrink: 0,
              })}

            {hasCenterTop && hasBottom && (
              <div
                className={`kite-resizer-h ${draggingAxis === 'center-h' ? 'dragging' : ''}`}
                onMouseDown={() => setDraggingAxis('center-h')}
                title="Drag to resize Chart / Orders split"
                role="separator"
                aria-orientation="horizontal"
              />
            )}

            {hasBottom &&
              renderPane('bottom', {
                flex: 1,
                minHeight: 0,
              })}
          </div>
        )}

        {/* Right Pane */}
        {hasRight && (
          <>
            <div
              className={`kite-resizer-v ${draggingAxis === 'right' ? 'dragging' : ''}`}
              onMouseDown={() => setDraggingAxis('right')}
              title="Drag to resize Order / Depth pane"
              role="separator"
              aria-orientation="vertical"
            />
            {renderPane('right', { width: `${layout.rightWidthPct}%`, flexShrink: 0 })}
          </>
        )}
      </div>
    </div>
  );
}
