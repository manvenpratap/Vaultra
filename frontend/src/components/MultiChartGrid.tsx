import { useState, useEffect } from 'react';
import { 
  Square, 
  Columns2, 
  Rows2, 
  LayoutGrid, 
  Plus
} from 'lucide-react';
import { TradingViewChart } from './TradingViewChart';
import './MultiChartGrid.css';

export type ChartLayoutMode = '1x1' | '1x2' | '2x1' | '1+2' | '2x2';

export interface ChartTileConfig {
  id: string;
  symbol: string;
}

interface MultiChartGridProps {
  initialSymbol?: string;
  availableSymbols?: string[];
  holdingSymbols?: string[];
  activeTradeSymbol?: string;
  quotes?: Record<string, any>;
  onSelectTradeSymbol?: (symbol: string) => void;
  onQuickTrade?: (symbol: string, side: 'BUY' | 'SELL') => void;
}

export function MultiChartGrid({
  initialSymbol = 'NIFTY 50',
  availableSymbols = ['NIFTY 50', 'BANKNIFTY', 'RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS', 'ITC', 'LT', 'SBIN'],
  holdingSymbols = [],
  activeTradeSymbol,
  quotes,
  onSelectTradeSymbol,
  onQuickTrade
}: MultiChartGridProps) {
  const [layoutMode, setLayoutMode] = useState<ChartLayoutMode>(() => {
    return (localStorage.getItem('vaultra_multi_chart_layout') as ChartLayoutMode) || '1x1';
  });

  const [tiles, setTiles] = useState<ChartTileConfig[]>(() => {
    const saved = localStorage.getItem('vaultra_multi_chart_tiles');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return [
      { id: 'tile-1', symbol: initialSymbol },
      { id: 'tile-2', symbol: availableSymbols[1] || 'BANKNIFTY' },
      { id: 'tile-3', symbol: availableSymbols[2] || 'RELIANCE' },
      { id: 'tile-4', symbol: availableSymbols[3] || 'HDFCBANK' },
    ];
  });

  const [activeTileId, setActiveTileId] = useState<string>('tile-1');
  const [maximizedTileId, setMaximizedTileId] = useState<string | null>(null);

  // Sync active tile if trade symbol changes externally
  useEffect(() => {
    const symToSync = activeTradeSymbol || initialSymbol;
    if (!symToSync || tiles.length === 0) return;

    setTiles(prev => {
      const activeTile = prev.find(t => t.id === activeTileId) || prev[0];
      if (activeTile.symbol === symToSync) return prev;
      return prev.map(t => t.id === activeTile.id ? { ...t, symbol: symToSync } : t);
    });
  }, [activeTradeSymbol, initialSymbol, activeTileId]);

  // Persist layout & tiles
  useEffect(() => {
    localStorage.setItem('vaultra_multi_chart_layout', layoutMode);
  }, [layoutMode]);

  useEffect(() => {
    localStorage.setItem('vaultra_multi_chart_tiles', JSON.stringify(tiles));
  }, [tiles]);

  // Update symbol of a specific tile
  const handleSymbolChange = (tileId: string, newSymbol: string) => {
    setTiles(prev => prev.map(t => t.id === tileId ? { ...t, symbol: newSymbol } : t));
    setActiveTileId(tileId);
    onSelectTradeSymbol?.(newSymbol);
  };

  // Remove tile
  const handleRemoveTile = (tileId: string) => {
    if (tiles.length <= 1) return;
    setTiles(prev => prev.filter(t => t.id !== tileId));
    if (layoutMode === '2x2' && tiles.length - 1 < 4) {
      setLayoutMode('1+2');
    }
  };

  // Add new tile
  const handleAddTile = () => {
    if (tiles.length >= 4) return;
    const nextIdx = tiles.length;
    const nextSym = availableSymbols[nextIdx % availableSymbols.length] || 'SBIN';
    const newTile: ChartTileConfig = {
      id: `tile-${Date.now()}`,
      symbol: nextSym
    };
    setTiles(prev => [...prev, newTile]);
    if (tiles.length === 1) setLayoutMode('1x2');
    else if (tiles.length === 2) setLayoutMode('1+2');
    else if (tiles.length === 3) setLayoutMode('2x2');
  };

  // Calculate visible tiles based on layoutMode
  const visibleTiles = (() => {
    if (maximizedTileId) {
      return tiles.filter(t => t.id === maximizedTileId);
    }
    switch (layoutMode) {
      case '1x1':
        return tiles.slice(0, 1);
      case '1x2':
      case '2x1':
        return tiles.slice(0, 2);
      case '1+2':
        return tiles.slice(0, 3);
      case '2x2':
        return tiles.slice(0, 4);
      default:
        return tiles.slice(0, 1);
    }
  })();

  // Dynamic window dimensions for responsive resolution adaptation
  const [dimensions, setDimensions] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: any = null;
    const handleResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setDimensions({
          width: window.innerWidth,
          height: window.innerHeight
        });
      }, 60);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Tile Height calculation based on layout and viewport resolution
  const getTileHeight = () => {
    const { width: w, height: h } = dimensions;
    const isMobile = w <= 768;
    const isCompact = w > 768 && w <= 1100;
    const isUltraWide = w >= 1800;
    const isShortScreen = h <= 750;

    if (isMobile) return 260;

    if (maximizedTileId || layoutMode === '1x1') {
      if (isUltraWide) return isShortScreen ? 440 : 520;
      if (isCompact) return isShortScreen ? 280 : 340;
      return isShortScreen ? 340 : 420;
    }
    if (layoutMode === '1x2') {
      if (isUltraWide) return 400;
      if (isCompact) return 280;
      return 330;
    }
    if (layoutMode === '2x1') {
      return isUltraWide ? 300 : 240;
    }
    if (layoutMode === '1+2') {
      return isUltraWide ? 290 : 240;
    }
    if (layoutMode === '2x2') {
      return isUltraWide ? 280 : 230;
    }
    return 300;
  };

  return (
    <div className="multi-chart-wrapper">
      {/* ── Multi-Chart Master Toolbar ── */}
      <div className="multi-chart-toolbar">
        <div className="mct-left">
          <LayoutGrid size={13} color="var(--accent-cyan)" />
          <span className="mono layout-status-badge">
            {maximizedTileId ? 'MAXIMIZED CHART' : `GRID MATRIX: ${layoutMode.toUpperCase()}`}
          </span>
        </div>

        <div className="mct-right">
          {/* Layout Grid Buttons */}
          <div className="layout-mode-picker">
            <button
              className={`layout-btn ${layoutMode === '1x1' && !maximizedTileId ? 'active' : ''}`}
              onClick={() => {
                setMaximizedTileId(null);
                setLayoutMode('1x1');
              }}
              title="Single Chart (1x1)"
            >
              <Square size={12} /> 1x1
            </button>
            <button
              className={`layout-btn ${layoutMode === '1x2' && !maximizedTileId ? 'active' : ''}`}
              onClick={() => {
                setMaximizedTileId(null);
                setLayoutMode('1x2');
                if (tiles.length < 2) handleAddTile();
              }}
              title="Dual Horizontal Split (1x2)"
            >
              <Columns2 size={12} /> 1x2
            </button>
            <button
              className={`layout-btn ${layoutMode === '2x1' && !maximizedTileId ? 'active' : ''}`}
              onClick={() => {
                setMaximizedTileId(null);
                setLayoutMode('2x1');
                if (tiles.length < 2) handleAddTile();
              }}
              title="Dual Vertical Stack (2x1)"
            >
              <Rows2 size={12} /> 2x1
            </button>
            <button
              className={`layout-btn ${layoutMode === '1+2' && !maximizedTileId ? 'active' : ''}`}
              onClick={() => {
                setMaximizedTileId(null);
                setLayoutMode('1+2');
                while (tiles.length < 3) handleAddTile();
              }}
              title="Triple Layout (1 Main + 2 Sub)"
            >
              <Columns2 size={12} /> 1+2
            </button>
            <button
              className={`layout-btn ${layoutMode === '2x2' && !maximizedTileId ? 'active' : ''}`}
              onClick={() => {
                setMaximizedTileId(null);
                setLayoutMode('2x2');
                while (tiles.length < 4) handleAddTile();
              }}
              title="Quad Matrix (2x2 - 4 Charts)"
            >
              <LayoutGrid size={12} /> 2x2
            </button>
          </div>

          {/* Add Chart Button */}
          {tiles.length < 4 && !maximizedTileId && (
            <button
              className="btn-secondary add-chart-btn"
              onClick={handleAddTile}
              title="Add another chart tile"
            >
              <Plus size={12} /> Add
            </button>
          )}
        </div>
      </div>

      {/* ── Dynamic Multi-Chart Grid Viewport ── */}
      <div className={`multi-chart-grid-container layout-${maximizedTileId ? '1x1' : layoutMode}`}>
        {visibleTiles.map(tile => {
          const isSelected = activeTileId === tile.id || (activeTradeSymbol ? activeTradeSymbol === tile.symbol : false);

          return (
            <div 
              key={tile.id} 
              className={`chart-grid-tile ${isSelected ? 'selected' : ''}`}
              onClick={() => {
                setActiveTileId(tile.id);
                onSelectTradeSymbol?.(tile.symbol);
              }}
            >
              <TradingViewChart
                key={`${tile.id}-${tile.symbol}`}
                symbol={tile.symbol}
                currentPrice={quotes?.[tile.symbol.toUpperCase()]?.ltp}
                height={getTileHeight()}
                isSelected={isSelected}
                onSelect={() => {
                  setActiveTileId(tile.id);
                  onSelectTradeSymbol?.(tile.symbol);
                }}
                allowSymbolChange={true}
                onSymbolChange={newSym => handleSymbolChange(tile.id, newSym)}
                onRemove={visibleTiles.length > 1 ? () => handleRemoveTile(tile.id) : undefined}
                onMaximize={() => setMaximizedTileId(maximizedTileId === tile.id ? null : tile.id)}
                isMaximized={maximizedTileId === tile.id}
                availableSymbols={availableSymbols}
                holdingSymbols={holdingSymbols}
                onQuickTrade={visibleTiles.length > 1 ? onQuickTrade : undefined}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
