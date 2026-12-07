import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import * as d3 from 'd3';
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

interface DomPoint {
  price: number;
  cumQty: number;
  qty: number;
}

interface DomCrosshair {
  x: number;
  y: number;
  price: number;
  side: 'BID' | 'ASK' | 'SPREAD';
  tierPrice: number;
  cumQty: number;
  tierQty: number;
}

const DOM_CHART_WIDTH = 640;
const DOM_CHART_HEIGHT = 210;
const DOM_CHART_MARGIN = { top: 16, right: 16, bottom: 26, left: 48 };
const DOM_INNER_WIDTH = DOM_CHART_WIDTH - DOM_CHART_MARGIN.left - DOM_CHART_MARGIN.right;
const DOM_INNER_HEIGHT = DOM_CHART_HEIGHT - DOM_CHART_MARGIN.top - DOM_CHART_MARGIN.bottom;

export function MarketDepthMatrix({ symbol, currentPrice, onSelectPrice }: MarketDepthMatrixProps) {
  const [depthLevels, setDepthLevels] = useState<DepthLevelsMode>(5);
  const [viewMode, setViewMode] = useState<DepthViewMode>('table');
  const [depthData, setDepthData] = useState<MarketDepthData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [hoveredTier, setHoveredTier] = useState<{ price: number; side: 'BUY' | 'SELL' } | null>(null);
  const [domHover, setDomHover] = useState<DomCrosshair | null>(null);
  const domSvgRef = useRef<SVGSVGElement | null>(null);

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
  const hasBook = bids.length > 0 || asks.length > 0;
  const isMarketClosed = depthData?.source === 'MARKET_CLOSED';

  const renderEmptyDepthNotice = () => (
    <div className="depth-chart-empty depth-table-empty mono" role="status">
      <Activity size={16} />
      <span>
        {loading && !depthData
          ? `Connecting live broker L2 feed for ${cleanSym}...`
          : isMarketClosed
            ? `Exchange order book is closed for ${cleanSym}`
            : `Live L2 depth unavailable for ${cleanSym}`}
      </span>
      <small>
        {isMarketClosed
          ? 'Live 5-level bids and asks stream automatically from KiteTicker during NSE/BSE sessions (09:00–15:30 IST).'
          : 'Connect an active broker session to stream real Level-2 order book tiers.'}
      </small>
    </div>
  );

  const handlePriceClick = (price: number, side: 'BUY' | 'SELL') => {
    if (onSelectPrice) {
      onSelectPrice(price, side);
    }
  };

  // D3.js Live DOM Cumulative Curve model
  const domChart = useMemo(() => {
    if (viewMode !== 'chart') return null;

    const visibleBids = bids.slice(0, depthLevels).filter(b => b.price > 0);
    const visibleAsks = asks.slice(0, depthLevels).filter(a => a.price > 0);
    if (!visibleBids.length || !visibleAsks.length) return null;

    const bidPoints: DomPoint[] = [...visibleBids]
      .sort((a, b) => a.price - b.price)
      .map(b => ({ price: b.price, cumQty: b.cum_qty, qty: b.qty }));

    const askPoints: DomPoint[] = [...visibleAsks]
      .sort((a, b) => a.price - b.price)
      .map(a => ({ price: a.price, cumQty: a.cum_qty, qty: a.qty }));

    const rawMinPrice = bidPoints[0].price;
    const rawMaxPrice = askPoints[askPoints.length - 1].price;
    const minPrice = rawMinPrice === rawMaxPrice ? rawMinPrice - 0.5 : rawMinPrice;
    const maxPrice = rawMinPrice === rawMaxPrice ? rawMaxPrice + 0.5 : rawMaxPrice;

    const maxCumQty = d3.max([...bidPoints, ...askPoints], d => d.cumQty) ?? 1;

    const xScale = d3.scaleLinear()
      .domain([minPrice, maxPrice])
      .range([0, DOM_INNER_WIDTH]);

    const yScale = d3.scaleLinear()
      .domain([0, Math.max(1, maxCumQty * 1.08)])
      .range([DOM_INNER_HEIGHT, 0])
      .nice();

    const areaGen = d3.area<DomPoint>()
      .x(d => xScale(d.price))
      .y0(DOM_INNER_HEIGHT)
      .y1(d => yScale(d.cumQty))
      .curve(d3.curveStepAfter);

    const lineGen = d3.line<DomPoint>()
      .x(d => xScale(d.price))
      .y(d => yScale(d.cumQty))
      .curve(d3.curveStepAfter);

    const bidArea = areaGen(bidPoints) || '';
    const bidLine = lineGen(bidPoints) || '';
    const askArea = areaGen(askPoints) || '';
    const askLine = lineGen(askPoints) || '';

    const xTicks = xScale.ticks(5).map(val => ({
      val,
      x: xScale(val),
      label: `₹${val.toFixed(2)}`,
    }));

    const yTicks = yScale.ticks(4).map(val => ({
      val,
      y: yScale(val),
      label: val >= 1000 ? `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : `${val}`,
    }));

    const clampedMid = Math.max(minPrice, Math.min(maxPrice, midPrice));
    const midX = xScale(clampedMid);

    return {
      bidPoints,
      askPoints,
      xScale,
      yScale,
      bidArea,
      bidLine,
      askArea,
      askLine,
      xTicks,
      yTicks,
      midX,
      minPrice,
      maxPrice,
    };
  }, [viewMode, bids, asks, depthLevels, midPrice]);

  const handleDomMouseMove = useCallback((e: React.MouseEvent<SVGRectElement>) => {
    if (!domChart || !domSvgRef.current) return;
    const rect = domSvgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * DOM_CHART_WIDTH;
    const innerX = Math.max(0, Math.min(DOM_INNER_WIDTH, svgX - DOM_CHART_MARGIN.left));
    const hoveredPrice = domChart.xScale.invert(innerX);

    const { bidPoints, askPoints, yScale } = domChart;
    const highestBid = bidPoints[bidPoints.length - 1];
    const lowestAsk = askPoints[0];

    if (highestBid && hoveredPrice <= highestBid.price) {
      // Find step-after bid tier for hoveredPrice
      let active = bidPoints[0];
      for (let i = 0; i < bidPoints.length; i++) {
        if (bidPoints[i].price <= hoveredPrice) {
          active = bidPoints[i];
        } else {
          break;
        }
      }
      setDomHover({
        x: innerX,
        y: yScale(active.cumQty),
        price: hoveredPrice,
        side: 'BID',
        tierPrice: active.price,
        cumQty: active.cumQty,
        tierQty: active.qty,
      });
    } else if (lowestAsk && hoveredPrice >= lowestAsk.price) {
      let active = lowestAsk;
      for (let i = 0; i < askPoints.length; i++) {
        if (askPoints[i].price <= hoveredPrice) {
          active = askPoints[i];
        } else {
          break;
        }
      }
      setDomHover({
        x: innerX,
        y: yScale(active.cumQty),
        price: hoveredPrice,
        side: 'ASK',
        tierPrice: active.price,
        cumQty: active.cumQty,
        tierQty: active.qty,
      });
    } else {
      setDomHover({
        x: innerX,
        y: DOM_INNER_HEIGHT,
        price: hoveredPrice,
        side: 'SPREAD',
        tierPrice: midPrice,
        cumQty: 0,
        tierQty: 0,
      });
    }
  }, [domChart, midPrice]);

  return (
    <div className="depth-card institutional-depth">
      {/* ── Header Ribbon: Symbol, Controls, and Mode Switchers ── */}
      <div className="depth-header-top">
        <div className="depth-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-tag mono">ORDER BOOK L2/L3</span>
            <span className={`depth-source-badge ${depthData?.source === 'LIVE_BROKER' ? 'live' : 'simulated'}`}>
              <Activity size={10} />
              {depthData?.source === 'LIVE_BROKER'
                ? 'LIVE BROKER FEED'
                : isMarketClosed
                  ? 'EXCHANGE BOOK CLOSED'
                  : 'LIVE DEPTH UNAVAILABLE'}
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
            data-tooltip={`Last updated ${lastUpdated || 'never'}. Refresh Level-2 market depth.`}
            title={`Last updated ${lastUpdated}. Click to refresh.`}
          >
            <RefreshCw size={11} className={loading ? 'spin-icon' : ''} />
          </button>
        </div>
      </div>

      {/* ── Pinned Single-Row Microstructure Execution Tape (#67) ── */}
      {bids.length > 0 && asks.length > 0 && (
        <div className="depth-exec-tape mono" aria-label="Live Top-of-Book Execution Tape">
          <span className="depth-tape-cell bid">
            BID {formatCurrency(bestBid)} × {bids[0]?.qty ?? 0}
          </span>
          <span className="depth-tape-cell ask">
            ASK {formatCurrency(bestAsk)} × {asks[0]?.qty ?? 0}
          </span>
          <span className="depth-tape-cell">
            SPREAD ₹{spread.toFixed(2)} ({spreadBps.toFixed(1)} bps)
          </span>
          <span className="depth-tape-cell cyan">
            OFI {depthData?.ofi_top5 != null ? `${depthData.ofi_top5 >= 0 ? '+' : ''}${Number(depthData.ofi_top5).toFixed(2)}` : '0.00'}
          </span>
          <span className={`depth-tape-cell ${depthData?.is_toxic_flow ? 'warn' : ''}`}>
            VPIN {(depthData?.vpin ?? 0).toFixed(2)} {depthData?.is_toxic_flow ? 'TOXIC' : 'CALM'}
          </span>
        </div>
      )}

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
            {midPrice > 0 && (
              <small style={{ marginLeft: '4px', color: 'var(--text-secondary)' }}>
                ({(((microPrice - midPrice) / midPrice) * 10000).toFixed(1)} bps)
              </small>
            )}
          </span>
        </div>

        <div className="depth-kpi-item" data-tooltip="Top-5 Order Flow Imbalance (-1 to +1) and Book Pressure Bias">
          <span className="depth-kpi-label">L2 OFI TOP-5</span>
          <span
            className="depth-kpi-val mono"
            style={{
              color:
                (depthData?.ofi_top5 ?? 0) > 0.15
                  ? 'var(--profit-green)'
                  : (depthData?.ofi_top5 ?? 0) < -0.15
                  ? 'var(--loss-red)'
                  : 'var(--text-primary)',
            }}
          >
            {depthData?.ofi_top5 != null ? `${depthData.ofi_top5 >= 0 ? '+' : ''}${Number(depthData.ofi_top5).toFixed(2)}` : '0.00'}{' '}
            <small>{depthData?.ofi_bias || imbalanceSide}</small>
          </span>
        </div>

        <div
          className="depth-kpi-item"
          data-tooltip="VPIN (Volume-Synchronized Probability of Informed Trading), Kyle's Lambda price impact (bps), and Cumulative Volume Delta"
        >
          <span className="depth-kpi-label">VPIN / KYLE λ</span>
          <span
            className="depth-kpi-val mono"
            style={{
              color: depthData?.is_toxic_flow
                ? 'var(--loss-red)'
                : (depthData?.vpin ?? 0) > 0.35
                ? 'var(--accent-amber)'
                : 'var(--profit-green)',
            }}
          >
            {((depthData?.vpin ?? 0) * 100).toFixed(1)}% &middot; {(depthData?.kyle_lambda_bps ?? 0).toFixed(2)} bps
            {depthData?.is_toxic_flow && (
              <small style={{ color: 'var(--loss-red)', fontWeight: 700, marginLeft: '5px' }}>
                TOXIC
              </small>
            )}
          </span>
        </div>

        <div className="depth-kpi-item">
          <span className="depth-kpi-label">BOOK VALUE / CVD</span>
          <span className="depth-kpi-val mono">
            ₹{((depthData?.total_bid_val || 0) / 1e7).toFixed(2)}Cr / {depthData?.cvd != null ? `${depthData.cvd >= 0 ? '+' : ''}${depthData.cvd}` : '0'}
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
          {!hasBook ? (
            renderEmptyDepthNotice()
          ) : (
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
                    const fillPct = bid.fill_pct || Math.round((bid.qty / Math.max(1, totalBidQty)) * 100);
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
                    const fillPct = ask.fill_pct || Math.round((ask.qty / Math.max(1, totalAskQty)) * 100);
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
          )}

          {/* Book Midpoint & Spread Indicator Anchor */}
          <div className="depth-midpoint-bar mono">
            <div className="midpoint-item">
              <span className="text-muted">Best Bid: </span>
              <strong style={{ color: 'var(--profit-green)' }}>{bestBid > 0 ? formatCurrency(bestBid) : '—'}</strong>
            </div>
            <div className="midpoint-item center">
              <span className="text-muted">Spread: </span>
              <strong style={{ color: 'var(--text-primary)' }}>{hasBook ? `₹${spread.toFixed(2)}` : '—'}</strong>
              {hasBook && (
                <span style={{ fontSize: '10px', color: 'var(--accent-cyan)', marginLeft: '4px' }}>
                  ({spreadBps.toFixed(2)} bps)
                </span>
              )}
            </div>
            <div className="midpoint-item right-align">
              <span className="text-muted">Best Ask: </span>
              <strong style={{ color: 'var(--accent-rose)' }}>{bestAsk > 0 ? formatCurrency(bestAsk) : '—'}</strong>
            </div>
          </div>
        </div>
      )}

      {/* ── View 2: Cumulative Liquidity Ladder ── */}
      {viewMode === 'ladder' && (
        <div className="depth-ladder-container">
          {!hasBook ? (
            renderEmptyDepthNotice()
          ) : (
            <>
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
            </>
          )}
        </div>
      )}

      {/* ── View 3: Live Depth-of-Market (DOM) Cumulative Curve (D3.js) ── */}
      {viewMode === 'chart' && (
        <div className="depth-chart-container">
          <div className="depth-chart-header mono">
            <span style={{ color: 'var(--profit-green)' }}>Bids Cumulative Depth</span>
            <span style={{ color: 'var(--text-muted)' }}>
              {ltp > 0 ? `LTP: ${formatCurrency(ltp)}` : 'LTP: —'} · {midPrice > 0 ? `Midpoint: ${formatCurrency(midPrice)}` : 'Midpoint: —'}
            </span>
            <span style={{ color: 'var(--accent-rose)' }}>Asks Cumulative Depth</span>
          </div>

          {!domChart ? (
            <div className="depth-chart-empty mono">
              <Activity size={18} />
              <span>Live L2 depth unavailable for {cleanSym}</span>
              <small>Cumulative Bid/Ask liquidity walls render automatically when real L2 order book quotes arrive.</small>
            </div>
          ) : (
            <>
              <div className="depth-svg-wrapper">
                <svg
                  ref={domSvgRef}
                  viewBox={`0 0 ${DOM_CHART_WIDTH} ${DOM_CHART_HEIGHT}`}
                  className="depth-svg-chart"
                  preserveAspectRatio="xMidYMid meet"
                  role="img"
                  aria-label={`${cleanSym} Depth of Market cumulative liquidity curve`}
                >
                  <defs>
                    <linearGradient id="domBidGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--profit-green)" stopOpacity="0.42" />
                      <stop offset="100%" stopColor="var(--profit-green)" stopOpacity="0.04" />
                    </linearGradient>
                    <linearGradient id="domAskGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-rose)" stopOpacity="0.42" />
                      <stop offset="100%" stopColor="var(--accent-rose)" stopOpacity="0.04" />
                    </linearGradient>
                  </defs>

                  <g transform={`translate(${DOM_CHART_MARGIN.left},${DOM_CHART_MARGIN.top})`}>
                    {/* Horizontal Grid & Y-Axis Ticks */}
                    {domChart.yTicks.map(t => (
                      <g key={`y-${t.val}`}>
                        <line
                          x1={0}
                          y1={t.y}
                          x2={DOM_INNER_WIDTH}
                          y2={t.y}
                          className="dom-grid-line"
                        />
                        <text
                          x={-8}
                          y={t.y + 3}
                          textAnchor="end"
                          className="dom-axis-label mono"
                        >
                          {t.label}
                        </text>
                      </g>
                    ))}

                    {/* X-Axis Baseline & Price Ticks */}
                    <line
                      x1={0}
                      y1={DOM_INNER_HEIGHT}
                      x2={DOM_INNER_WIDTH}
                      y2={DOM_INNER_HEIGHT}
                      className="dom-axis-line"
                    />
                    {domChart.xTicks.map(t => (
                      <g key={`x-${t.val}`} transform={`translate(${t.x},${DOM_INNER_HEIGHT})`}>
                        <line x1={0} y1={0} x2={0} y2={4} className="dom-axis-line" />
                        <text
                          x={0}
                          y={16}
                          textAnchor="middle"
                          className="dom-axis-label mono"
                        >
                          {t.label}
                        </text>
                      </g>
                    ))}

                    {/* Midpoint Reference Line */}
                    <line
                      x1={domChart.midX}
                      y1={0}
                      x2={domChart.midX}
                      y2={DOM_INNER_HEIGHT}
                      className="dom-mid-line"
                    />
                    <text
                      x={domChart.midX}
                      y={-4}
                      textAnchor="middle"
                      className="dom-mid-label mono"
                    >
                      MID
                    </text>

                    {/* Cumulative Bid & Ask Liquidity Walls */}
                    {domChart.bidArea && <path d={domChart.bidArea} fill="url(#domBidGrad)" />}
                    {domChart.askArea && <path d={domChart.askArea} fill="url(#domAskGrad)" />}
                    {domChart.bidLine && (
                      <path
                        d={domChart.bidLine}
                        fill="none"
                        stroke="var(--profit-green)"
                        strokeWidth={2}
                      />
                    )}
                    {domChart.askLine && (
                      <path
                        d={domChart.askLine}
                        fill="none"
                        stroke="var(--accent-rose)"
                        strokeWidth={2}
                      />
                    )}

                    {/* Interactive Crosshair & Tooltip */}
                    {domHover && (
                      <g className="dom-crosshair" pointerEvents="none">
                        <line
                          x1={domHover.x}
                          y1={0}
                          x2={domHover.x}
                          y2={DOM_INNER_HEIGHT}
                          className="dom-crosshair-line"
                        />
                        {domHover.side !== 'SPREAD' && (
                          <>
                            <line
                              x1={0}
                              y1={domHover.y}
                              x2={DOM_INNER_WIDTH}
                              y2={domHover.y}
                              className="dom-crosshair-line"
                            />
                            <circle
                              cx={domHover.x}
                              cy={domHover.y}
                              r={4}
                              fill={domHover.side === 'BID' ? 'var(--profit-green)' : 'var(--accent-rose)'}
                              stroke="var(--bg-card)"
                              strokeWidth={1.5}
                            />
                          </>
                        )}

                        {(() => {
                          const boxW = 152;
                          const boxH = 48;
                          const tipX = domHover.x + 12 + boxW > DOM_INNER_WIDTH
                            ? domHover.x - boxW - 12
                            : domHover.x + 12;
                          const tipY = Math.max(4, Math.min(DOM_INNER_HEIGHT - boxH - 4, domHover.y - boxH / 2));
                          const accentColor = domHover.side === 'BID'
                            ? 'var(--profit-green)'
                            : domHover.side === 'ASK'
                              ? 'var(--accent-rose)'
                              : 'var(--accent-cyan)';
                          return (
                            <g transform={`translate(${tipX},${tipY})`}>
                              <rect
                                width={boxW}
                                height={boxH}
                                rx={5}
                                className="dom-tooltip-bg"
                                stroke={accentColor}
                              />
                              <text x={8} y={15} className="dom-tooltip-title mono" fill={accentColor}>
                                {domHover.side === 'SPREAD'
                                  ? 'SPREAD GAP'
                                  : `${domHover.side} @ ₹${domHover.tierPrice.toFixed(2)}`}
                              </text>
                              <text x={8} y={30} className="dom-tooltip-row mono">
                                {domHover.side === 'SPREAD'
                                  ? `Cursor: ₹${domHover.price.toFixed(2)}`
                                  : `Cum Qty: ${domHover.cumQty.toLocaleString()} sh`}
                              </text>
                              <text x={8} y={42} className="dom-tooltip-sub mono">
                                {domHover.side === 'SPREAD'
                                  ? `Spread: ₹${spread.toFixed(2)}`
                                  : `Tier Qty: ${domHover.tierQty.toLocaleString()} sh`}
                              </text>
                            </g>
                          );
                        })()}
                      </g>
                    )}

                    {/* Pointer Capture Overlay */}
                    <rect
                      x={0}
                      y={0}
                      width={DOM_INNER_WIDTH}
                      height={DOM_INNER_HEIGHT}
                      fill="transparent"
                      style={{ cursor: domHover && domHover.side !== 'SPREAD' ? 'crosshair' : 'default' }}
                      onMouseMove={handleDomMouseMove}
                      onMouseLeave={() => setDomHover(null)}
                      onClick={() => {
                        if (domHover && domHover.side === 'BID') {
                          handlePriceClick(domHover.tierPrice, 'SELL');
                        } else if (domHover && domHover.side === 'ASK') {
                          handlePriceClick(domHover.tierPrice, 'BUY');
                        }
                      }}
                    />
                  </g>
                </svg>
              </div>

              <div className="depth-chart-legend mono">
                <span>₹{domChart.minPrice.toFixed(2)}</span>
                <span className="mid-indicator">Mid ₹{midPrice.toFixed(2)}</span>
                <span>₹{domChart.maxPrice.toFixed(2)}</span>
              </div>
            </>
          )}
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
