import { useState, useEffect, useMemo, useCallback } from 'react';
import { formatCurrency } from '../../utils/formatters';
import { fetchMarketDepth, MarketDepthData } from '../../utils/api';
import { 
  BarChart2, 
  Layers, 
  Activity, 
  RefreshCw, 
  TrendingUp, 
  TrendingDown, 
  ShieldCheck, 
  Target
} from 'lucide-react';
import './MarketDepthMatrix.css';

interface MarketDepthMatrixProps {
  symbol: string;
  currentPrice: number;
  onSelectPrice?: (price: number, side: 'BUY' | 'SELL') => void;
}

type DepthLevelsMode = 5 | 10 | 20;
type DepthViewMode = 'table' | 'ladder' | 'chart';

export function MarketDepthMatrix({ symbol, currentPrice, onSelectPrice }: MarketDepthMatrixProps) {
  const [depthLevels, setDepthLevels] = useState<DepthLevelsMode>(5);
  const [viewMode, setViewMode] = useState<DepthViewMode>('table');
  const [depthData, setDepthData] = useState<MarketDepthData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [hoveredTier, setHoveredTier] = useState<{ price: number; side: 'BUY' | 'SELL' } | null>(null);

  const cleanSym = useMemo(() => {
    return (symbol || 'NIFTY50').toUpperCase().replace('.NS', '').replace('.BO', '');
  }, [symbol]);

  const loadDepth = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const data = await fetchMarketDepth(cleanSym, depthLevels);
      if (data && data.bids && data.asks) {
        setDepthData(data);
        setLastUpdated(data.timestamp || new Date().toLocaleTimeString('en-US', { hour12: false }));
      }
    } catch (err) {
      console.warn('[MarketDepth] Failed to load depth:', err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [cleanSym, depthLevels]);

  // Initial load and visibility-aware periodic order flow poll (with in-flight guard)
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const poll = async (silent: boolean) => {
      if (!active || inFlight || (silent && typeof document !== 'undefined' && document.hidden)) return;
      inFlight = true;
      try {
        await loadDepth(silent);
      } finally {
        inFlight = false;
      }
    };
    poll(false);
    const interval = setInterval(() => {
      poll(true);
    }, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [loadDepth]);

  const ltp = depthData?.ltp || (currentPrice > 0 ? currentPrice : 0);
  const bids = depthData?.bids || [];
  const asks = depthData?.asks || [];
  const totalBidQty = depthData?.total_bid_qty || bids.reduce((s, b) => s + b.qty, 0);
  const totalAskQty = depthData?.total_ask_qty || asks.reduce((s, a) => s + a.qty, 0);
  const totalVolume = totalBidQty + totalAskQty;
  const bidRatio = depthData?.bid_ratio ?? (totalVolume > 0 ? Math.round((totalBidQty / totalVolume) * 100) : 50);
  const askRatio = depthData?.ask_ratio ?? (100 - bidRatio);
  const spread = depthData?.spread ?? (asks[0] && bids[0] ? Math.max(0, asks[0].price - bids[0].price) : 0);
  const midPrice = depthData?.mid_price ?? (asks[0] && bids[0] ? (asks[0].price + bids[0].price) / 2 : ltp);
  const spreadBps = depthData?.spread_bps ?? (midPrice > 0 ? (spread / midPrice) * 10000 : 0);
  const microPrice = depthData?.micro_price ?? ltp;
  const imbalanceSide = depthData?.imbalance_side || 'BALANCED';
  const imbalancePct = depthData?.imbalance_pct ?? Math.abs(bidRatio - askRatio);

  const bestBid = bids[0]?.price || 0;
  const bestAsk = asks[0]?.price || 0;

  const handlePriceClick = (price: number, side: 'BUY' | 'SELL') => {
    if (onSelectPrice) {
      onSelectPrice(price, side);
    }
  };

  // SVG Depth Chart dimensions & path generation
  const chartPaths = useMemo(() => {
    if (viewMode !== 'chart' || !bids.length || !asks.length) {
      return { bidArea: '', askArea: '', bidLine: '', askLine: '' };
    }

    const width = 640;
    const height = 180;
    const padding = 20;

    const maxCumQty = Math.max(
      bids[bids.length - 1]?.cum_qty || totalBidQty,
      asks[asks.length - 1]?.cum_qty || totalAskQty,
      1
    );

    // Bids: from lowest price (far left) to best bid (center)
    const reversedBids = [...bids].reverse();
    const minBidPrice = reversedBids[0]?.price || bestBid - 1;
    const maxAskPrice = asks[asks.length - 1]?.price || bestAsk + 1;
    const priceRange = Math.max(0.1, maxAskPrice - minBidPrice);

    const getX = (p: number) => {
      return padding + ((p - minBidPrice) / priceRange) * (width - padding * 2);
    };

    const getY = (cumQty: number) => {
      return height - padding - (cumQty / maxCumQty) * (height - padding * 2);
    };

    // Construct bid step points
    const bidPoints: [number, number][] = [];
    reversedBids.forEach(b => {
      bidPoints.push([getX(b.price), getY(b.cum_qty)]);
    });

    // Construct ask step points
    const askPoints: [number, number][] = [];
    asks.forEach(a => {
      askPoints.push([getX(a.price), getY(a.cum_qty)]);
    });

    if (!bidPoints.length || !askPoints.length) {
      return { bidArea: '', askArea: '', bidLine: '', askLine: '' };
    }

    const firstBidX = bidPoints[0][0];
    const lastBidX = bidPoints[bidPoints.length - 1][0];
    const bidLineStr = bidPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`).join(' ');
    const bidAreaStr = `${bidLineStr} L ${lastBidX} ${height - padding} L ${firstBidX} ${height - padding} Z`;

    const firstAskX = askPoints[0][0];
    const lastAskX = askPoints[askPoints.length - 1][0];
    const askLineStr = askPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`).join(' ');
    const askAreaStr = `${askLineStr} L ${lastAskX} ${height - padding} L ${firstAskX} ${height - padding} Z`;

    return { bidArea: bidAreaStr, askArea: askAreaStr, bidLine: bidLineStr, askLine: askLineStr };
  }, [viewMode, bids, asks, totalBidQty, totalAskQty, bestBid, bestAsk]);

  return (
    <div className="depth-card institutional-depth">
      {/* ── Header Ribbon: Symbol, Controls, and Mode Switchers ── */}
      <div className="depth-header-top">
        <div className="depth-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-tag mono">ORDER BOOK L2/L3</span>
            <span className={`depth-source-badge ${depthData?.source === 'LIVE_BROKER' ? 'live' : 'simulated'}`}>
              <Activity size={10} />
              {depthData?.source === 'LIVE_BROKER' ? 'LIVE BROKER FEED' : 'LIVE DEPTH UNAVAILABLE'}
            </span>
          </div>

          <h4 className="depth-heading mono">
            {cleanSym} Depth Ladder ({depthLevels}-Deep)
          </h4>
        </div>

        <div className="depth-toolbar-controls">
          {/* Depth Levels Pill Selector */}
          <div className="depth-pill-selector" role="group" aria-label="Order Book Depth Tiers">
            {([5, 10, 20] as DepthLevelsMode[]).map(lvl => (
              <button
                key={lvl}
                type="button"
                className={`depth-level-btn ${depthLevels === lvl ? 'active' : ''}`}
                onClick={() => setDepthLevels(lvl)}
              >
                {lvl}D
              </button>
            ))}
          </div>

          {/* View Mode Switcher */}
          <div className="depth-pill-selector" role="group" aria-label="View Mode">
            <button
              type="button"
              className={`depth-level-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Side-by-side Order Book Table"
            >
              <Layers size={11} /> Table
            </button>
            <button
              type="button"
              className={`depth-level-btn ${viewMode === 'ladder' ? 'active' : ''}`}
              onClick={() => setViewMode('ladder')}
              title="Cumulative Liquidity Ladder"
            >
              <Target size={11} /> Ladder
            </button>
            <button
              type="button"
              className={`depth-level-btn ${viewMode === 'chart' ? 'active' : ''}`}
              onClick={() => setViewMode('chart')}
              title="Cumulative Visual Depth Curve"
            >
              <BarChart2 size={11} /> Depth Chart
            </button>
          </div>

          <button
            type="button"
            className="depth-refresh-btn"
            onClick={() => loadDepth(false)}
            title={`Last updated ${lastUpdated}. Click to refresh.`}
          >
            <RefreshCw size={11} className={loading ? 'spin-icon' : ''} />
          </button>
        </div>
      </div>

      {/* ── Microstructure KPI Dashboard Ribbon ── */}
      <div className="depth-kpi-ribbon">
        <div className="depth-kpi-item">
          <span className="depth-kpi-label">SPREAD (TIGHTNESS)</span>
          <span className="depth-kpi-val mono" style={{ color: spreadBps < 6 ? 'var(--profit-green)' : 'var(--accent-amber)' }}>
            ₹{spread.toFixed(2)} <small>({spreadBps.toFixed(2)} bps)</small>
          </span>
        </div>

        <div className="depth-kpi-item">
          <span className="depth-kpi-label">WEIGHTED MICRO-PRICE</span>
          <span className="depth-kpi-val mono" style={{ color: 'var(--accent-cyan)' }}>
            {formatCurrency(microPrice)}
          </span>
        </div>

        <div className="depth-kpi-item">
          <span className="depth-kpi-label">TOTAL BOOK VALUE</span>
          <span className="depth-kpi-val mono">
            ₹{((depthData?.total_bid_val || 0) / 1e7).toFixed(2)}Cr / ₹{((depthData?.total_ask_val || 0) / 1e7).toFixed(2)}Cr
          </span>
        </div>

        <div className="depth-kpi-item">
          <span className="depth-kpi-label">CIRCUITS (RANGE)</span>
          <span className="depth-kpi-val mono" style={{ fontSize: '11px' }}>
            <span style={{ color: 'var(--accent-rose)' }}>L: ₹{depthData?.lower_circuit?.toFixed(1) || '-'}</span>
            <span style={{ color: 'var(--text-muted)', margin: '0 4px' }}>|</span>
            <span style={{ color: 'var(--profit-green)' }}>U: ₹{depthData?.upper_circuit?.toFixed(1) || '-'}</span>
          </span>
        </div>
      </div>

      {/* ── Order Flow Imbalance Gauge ── */}
      <div className="depth-imbalance-box">
        <div className="depth-imbalance-labels mono">
          <span className="buy-demand">
            BUY DEMAND: {totalBidQty.toLocaleString()} sh ({bidRatio}%)
          </span>
          <span className={`imbalance-status-tag ${imbalanceSide.toLowerCase()}`}>
            {imbalanceSide === 'BUYERS_DOMINANT' && `BUYERS DOMINANT (+${imbalancePct}% SKEW)`}
            {imbalanceSide === 'SELLERS_DOMINANT' && `SELLERS DOMINANT (+${imbalancePct}% SKEW)`}
            {imbalanceSide === 'BALANCED' && 'BALANCED ORDER FLOW'}
          </span>
          <span className="sell-supply">
            SELL SUPPLY: {totalAskQty.toLocaleString()} sh ({askRatio}%)
          </span>
        </div>

        <div className="depth-imbalance-track">
          <div className="depth-imbalance-fill bid" style={{ width: `${bidRatio}%` }} />
          <div className="depth-imbalance-fill ask" style={{ width: `${askRatio}%` }} />
        </div>
      </div>

      {/* ── View 1: 5/10/20-Depth Side-by-Side Dual Order Book Table ── */}
      {viewMode === 'table' && (
        <div className="depth-dual-table-container">
          <div className="depth-grid">
            {/* BUY COLUMN (Bids) */}
            <div className="depth-column bids">
              <div className="depth-table-header">
                <span className="th-orders">ORDS</span>
                <span className="th-qty right-align">QTY</span>
                <span className="th-cum right-align">CUM QTY</span>
                <span className="th-price right-align">BID PRICE</span>
              </div>

              <div className="depth-table-body">
                {bids.slice(0, depthLevels).map((bid, i) => {
                  const fillPct = bid.fill_pct || Math.round((bid.qty / totalBidQty) * 100);
                  const isHovered = hoveredTier?.price === bid.price && hoveredTier?.side === 'SELL';

                  return (
                    <div
                      key={`bid-${i}`}
                      className={`depth-row bid-row ${bid.is_large_block ? 'large-block' : ''} ${isHovered ? 'hovered' : ''}`}
                      onClick={() => handlePriceClick(bid.price, 'SELL')}
                      onMouseEnter={() => setHoveredTier({ price: bid.price, side: 'SELL' })}
                      onMouseLeave={() => setHoveredTier(null)}
                      title={`Click to SELL into Bid at ${formatCurrency(bid.price)}`}
                    >
                      <div className="depth-bar-fill-bid" style={{ width: `${fillPct}%` }} />

                      <div className="depth-cell-content mono">
                        <span className="col-orders">
                          {bid.orders}
                          {bid.is_large_block && <span className="block-tag">BLOCK</span>}
                        </span>
                        <span className="col-qty right-align bold">{bid.qty.toLocaleString()}</span>
                        <span className="col-cum right-align text-muted">{bid.cum_qty.toLocaleString()}</span>
                        <span className="col-price right-align bold bid-price">
                          {formatCurrency(bid.price)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SELL COLUMN (Asks) */}
            <div className="depth-column asks">
              <div className="depth-table-header">
                <span className="th-price">ASK PRICE</span>
                <span className="th-cum">CUM QTY</span>
                <span className="th-qty right-align">QTY</span>
                <span className="th-orders right-align">ORDS</span>
              </div>

              <div className="depth-table-body">
                {asks.slice(0, depthLevels).map((ask, i) => {
                  const fillPct = ask.fill_pct || Math.round((ask.qty / totalAskQty) * 100);
                  const isHovered = hoveredTier?.price === ask.price && hoveredTier?.side === 'BUY';

                  return (
                    <div
                      key={`ask-${i}`}
                      className={`depth-row ask-row ${ask.is_large_block ? 'large-block' : ''} ${isHovered ? 'hovered' : ''}`}
                      onClick={() => handlePriceClick(ask.price, 'BUY')}
                      onMouseEnter={() => setHoveredTier({ price: ask.price, side: 'BUY' })}
                      onMouseLeave={() => setHoveredTier(null)}
                      title={`Click to BUY from Ask at ${formatCurrency(ask.price)}`}
                    >
                      <div className="depth-bar-fill-ask" style={{ width: `${fillPct}%` }} />

                      <div className="depth-cell-content mono">
                        <span className="col-price bold ask-price">
                          {formatCurrency(ask.price)}
                        </span>
                        <span className="col-cum text-muted">{ask.cum_qty.toLocaleString()}</span>
                        <span className="col-qty right-align bold">{ask.qty.toLocaleString()}</span>
                        <span className="col-orders right-align">
                          {ask.is_large_block && <span className="block-tag ask">BLOCK</span>}
                          {ask.orders}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Book Midpoint & Spread Indicator Anchor */}
          <div className="depth-midpoint-bar mono">
            <div className="midpoint-item">
              <span className="text-muted">Best Bid: </span>
              <strong style={{ color: 'var(--profit-green)' }}>{formatCurrency(bestBid)}</strong>
            </div>
            <div className="midpoint-item center">
              <span className="text-muted">Spread: </span>
              <strong style={{ color: 'var(--text-primary)' }}>₹{spread.toFixed(2)}</strong>
              <span style={{ fontSize: '10px', color: 'var(--accent-cyan)', marginLeft: '4px' }}>
                ({spreadBps.toFixed(2)} bps)
              </span>
            </div>
            <div className="midpoint-item right-align">
              <span className="text-muted">Best Ask: </span>
              <strong style={{ color: 'var(--accent-rose)' }}>{formatCurrency(bestAsk)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* ── View 2: Cumulative Liquidity Ladder ── */}
      {viewMode === 'ladder' && (
        <div className="depth-ladder-container">
          <div className="ladder-header mono">
            <span>PRICE</span>
            <span>SIDE</span>
            <span>TIER VOL</span>
            <span>CUM QTY</span>
            <span>CUM VAL</span>
            <span className="right-align">ACTION</span>
          </div>

          <div className="ladder-scroll-list">
            {/* Asks (reversed so highest ask is at top) */}
            {[...asks.slice(0, depthLevels)].reverse().map((ask, i) => (
              <div 
                key={`l-ask-${i}`} 
                className="ladder-row ask"
                onClick={() => handlePriceClick(ask.price, 'BUY')}
              >
                <span className="mono bold ask-price">{formatCurrency(ask.price)}</span>
                <span className="mono tag-ask">ASK</span>
                <span className="mono bold">{ask.qty.toLocaleString()}</span>
                <span className="mono text-muted">{ask.cum_qty.toLocaleString()}</span>
                <span className="mono text-muted">₹{(ask.cum_val / 1e5).toFixed(2)}L</span>
                <button type="button" className="ladder-action-btn buy">BUY @ ASK</button>
              </div>
            ))}

            <div className="ladder-spread-divider mono">
              <span>SPREAD GAP: ₹{spread.toFixed(2)} · MIDPOINT: {formatCurrency(midPrice)}</span>
            </div>

            {/* Bids */}
            {bids.slice(0, depthLevels).map((bid, i) => (
              <div 
                key={`l-bid-${i}`} 
                className="ladder-row bid"
                onClick={() => handlePriceClick(bid.price, 'SELL')}
              >
                <span className="mono bold bid-price">{formatCurrency(bid.price)}</span>
                <span className="mono tag-bid">BID</span>
                <span className="mono bold">{bid.qty.toLocaleString()}</span>
                <span className="mono text-muted">{bid.cum_qty.toLocaleString()}</span>
                <span className="mono text-muted">₹{(bid.cum_val / 1e5).toFixed(2)}L</span>
                <button type="button" className="ladder-action-btn sell">SELL @ BID</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── View 3: Visual Cumulative Depth Curve ── */}
      {viewMode === 'chart' && (
        <div className="depth-chart-container">
          <div className="depth-chart-header mono">
            <span style={{ color: 'var(--profit-green)' }}>Bids Cumulative Depth</span>
            <span style={{ color: 'var(--text-muted)' }}>LTP: {formatCurrency(ltp)} · Midpoint: {formatCurrency(midPrice)}</span>
            <span style={{ color: 'var(--accent-rose)' }}>Asks Cumulative Depth</span>
          </div>

          <div className="depth-svg-wrapper">
            <svg viewBox="0 0 640 180" className="depth-svg-chart" preserveAspectRatio="none">
              <defs>
                <linearGradient id="bidGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
                </linearGradient>
                <linearGradient id="askGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.05" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="20" y1="90" x2="620" y2="90" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
              <line x1="320" y1="10" x2="320" y2="160" stroke="rgba(0, 245, 212, 0.25)" strokeDasharray="2 2" />

              {/* Shaded Areas */}
              {chartPaths.bidArea && <path d={chartPaths.bidArea} fill="url(#bidGrad)" />}
              {chartPaths.askArea && <path d={chartPaths.askArea} fill="url(#askGrad)" />}

              {/* Outlines */}
              {chartPaths.bidLine && <path d={chartPaths.bidLine} fill="none" stroke="#10b981" strokeWidth="2" />}
              {chartPaths.askLine && <path d={chartPaths.askLine} fill="none" stroke="#f43f5e" strokeWidth="2" />}
            </svg>
          </div>

          <div className="depth-chart-legend mono">
            <span>₹{(bids[bids.length - 1]?.price || 0).toFixed(2)}</span>
            <span className="mid-indicator">Mid ₹{midPrice.toFixed(2)}</span>
            <span>₹{(asks[asks.length - 1]?.price || 0).toFixed(2)}</span>
          </div>
        </div>
      )}

      {/* ── Quick Trade Action Launchpad ── */}
      <div className="depth-quick-exec-bar">
        <span className="mono text-muted" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <ShieldCheck size={13} color="var(--accent-cyan)" /> 1-Click Limit Router:
        </span>

        <div className="depth-quick-actions">
          <button
            type="button"
            className="btn-quick-depth buy"
            disabled={bestAsk <= 0}
            onClick={() => handlePriceClick(bestAsk, 'BUY')}
            title={bestAsk > 0 ? 'Lifts the best ask directly into Order Router' : 'Best ask unavailable'}
          >
            <TrendingUp size={12} />
            <span>Buy @ Best Ask ({formatCurrency(bestAsk)})</span>
          </button>

          <button
            type="button"
            className="btn-quick-depth mid"
            disabled={midPrice <= 0}
            onClick={() => handlePriceClick(midPrice, 'BUY')}
            title={midPrice > 0 ? 'Place limit order right at book midpoint' : 'Midpoint price unavailable'}
          >
            <span>Order @ Mid ({formatCurrency(midPrice)})</span>
          </button>

          <button
            type="button"
            className="btn-quick-depth sell"
            disabled={bestBid <= 0}
            onClick={() => handlePriceClick(bestBid, 'SELL')}
            title={bestBid > 0 ? 'Hits the best bid directly into Order Router' : 'Best bid unavailable'}
          >
            <TrendingDown size={12} />
            <span>Sell @ Best Bid ({formatCurrency(bestBid)})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
