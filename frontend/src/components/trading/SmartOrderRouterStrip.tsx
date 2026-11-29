import { useState, useEffect, useMemo, useId } from 'react';
import * as d3 from 'd3';
import { 
  Zap, 
  CheckCircle2, 
  AlertCircle,
  FileText,
  RefreshCw,
  Layers,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Radio
} from 'lucide-react';
import { analyzeSmartRoute } from '../../utils/api';
import { wsManager } from '../../utils/websocket';
import { BrokerLogo } from '../accounts/BrokerLogo';
import { formatCurrency } from '../../utils/formatters';
import './SmartOrderRouterStrip.css';

interface SmartOrderRouterStripProps {
  symbol: string;
  quantity: number;
  transactionType: 'BUY' | 'SELL';
  product: 'CNC' | 'MIS' | 'NRML' | 'MTF';
  orderType: 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';
  price?: number;
  onOpenAuditLogs?: () => void;
  onAnalysisUpdate?: (analysis: any) => void;
}

interface VaultAllocation {
  account_id?: string;
  broker: string;
  label?: string;
  qty: number;
  ratio?: number;
  reason?: string;
}

interface AllocationSegment extends VaultAllocation {
  vaultName: string;
  x: number;
  width: number;
  pct: number;
  xPct: number;
  color: string;
}

const ALLOC_BAR_WIDTH = 600;
const ALLOC_BAR_HEIGHT = 14;

export function SmartOrderRouterStrip({
  symbol,
  quantity,
  transactionType,
  product,
  orderType,
  price,
  onOpenAuditLogs,
  onAnalysisUpdate
}: SmartOrderRouterStripProps) {
  const [analysis, setAnalysis] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDepthLadder, setShowDepthLadder] = useState(false);
  const [wsLive, setWsLive] = useState(false);
  const [hoveredAlloc, setHoveredAlloc] = useState<AllocationSegment | null>(null);
  const clipId = useId();

  // 1. Subscribe to WebSocket Live SOR Telemetry & Fallback to REST
  useEffect(() => {
    if (!symbol || quantity <= 0) {
      setAnalysis(null);
      return;
    }

    const cleanSym = symbol.toUpperCase();
    const reqPayload = {
      symbol: cleanSym,
      quantity,
      transaction_type: transactionType,
      product,
      order_type: orderType,
      price: price || 0.0
    };

    // WebSocket listener
    const unsubscribeWs = wsManager.subscribe((msg) => {
      if (msg.type === 'sor_telemetry' && msg.data) {
        if (msg.data.symbol === cleanSym) {
          setAnalysis(msg.data);
          setWsLive(true);
          setLoading(false);
          if (onAnalysisUpdate) {
            onAnalysisUpdate(msg.data);
          }
        }
      }
    });

    // Send WebSocket subscription request
    wsManager.subscribeSOR(reqPayload);

    // Initial / Fallback REST request
    setLoading(true);
    setError(null);
    const timer = setTimeout(async () => {
      try {
        const res = await analyzeSmartRoute(reqPayload);
        if (res && res.status === 'success') {
          setAnalysis(res.analysis);
          if (onAnalysisUpdate) {
            onAnalysisUpdate(res.analysis);
          }
        }
      } catch (err: any) {
        if (!analysis) {
          setError(err.message || 'SOR analysis unavailable');
        }
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      unsubscribeWs();
      wsManager.unsubscribeSOR();
    };
  }, [symbol, quantity, transactionType, product, orderType, price]);

  const allocationData = useMemo(() => {
    const raw: VaultAllocation[] = Array.isArray(analysis?.allocations) ? analysis.allocations : [];
    const valid = raw.filter(
      (a) =>
        a &&
        typeof a.broker === 'string' &&
        a.broker.trim().length > 0 &&
        Number.isFinite(a.qty) &&
        a.qty > 0
    );

    if (valid.length === 0) {
      return { segments: [] as AllocationSegment[], totalQty: 0 };
    }

    const totalQty = d3.sum(valid, (d) => d.qty);
    if (totalQty <= 0) {
      return { segments: [] as AllocationSegment[], totalQty: 0 };
    }

    const xScale = d3.scaleLinear().domain([0, totalQty]).range([0, ALLOC_BAR_WIDTH]);
    const colorScale = d3
      .scaleOrdinal<string, string>()
      .domain(['ZERODHA', 'UPSTOX'])
      .range(['var(--sor-vault-zerodha, #387ed1)', 'var(--sor-vault-upstox, #9c4dff)'])
      .unknown('var(--accent-amber, #ffb703)');

    let cursor = 0;
    const segments: AllocationSegment[] = valid.map((alloc) => {
      const x = xScale(cursor);
      const nextX = xScale(cursor + alloc.qty);
      cursor += alloc.qty;
      const width = Math.max(0, nextX - x);
      const pct = (alloc.qty / totalQty) * 100;
      const centerPct = ((x + width / 2) / ALLOC_BAR_WIDTH) * 100;
      const brokerKey = alloc.broker.trim().toUpperCase();
      const vaultName = alloc.label ? `${alloc.broker} (${alloc.label})` : alloc.broker;

      return {
        ...alloc,
        vaultName,
        x,
        width,
        pct,
        xPct: Math.min(86, Math.max(14, centerPct)),
        color: colorScale(brokerKey),
      };
    });

    return { segments, totalQty };
  }, [analysis?.allocations]);

  if (!symbol || quantity <= 0) {
    return null;
  }

  if (!analysis && loading) {
    return (
      <div className="sor-strip-container" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-muted)' }}>
        <RefreshCw size={13} className="spin" />
        <span>Analyzing Smart Order Route &amp; L2 depth across Zerodha &amp; Upstox…</span>
      </div>
    );
  }

  const recRoute = analysis?.recommended_route || 'ZERODHA';
  const priceAdv = analysis?.price_improvement?.total_rupees || 0;
  const costAdv = analysis?.statutory_differential?.net_savings_rupees || 0;
  const totalAdv = analysis?.total_financial_advantage_rupees || 0;
  const latAdv = analysis?.latency_differential_ms || 18.0;
  const zMetrics = analysis?.metrics?.zerodha;
  const uMetrics = analysis?.metrics?.upstox;

  // Level 2 Depth Extraction
  const zDepth = zMetrics?.depth;
  const uDepth = uMetrics?.depth;
  const zWafp = zMetrics?.wafp || zMetrics?.best_ask || 0;
  const uWafp = uMetrics?.wafp || uMetrics?.best_ask || 0;
  const depthComp = analysis?.depth_comparison;
  const depthAdvRupees = depthComp?.depth_advantage_rupees || 0;
  const depthWarning = analysis?.depth_exhaustion_warning;

  // Max volume for scaling depth bars
  const getMaxVol = (depth: any) => {
    if (!depth) return 1000;
    const all = [...(depth.bids || []), ...(depth.asks || [])];
    return Math.max(...all.map((item: any) => item.quantity || 0), 100);
  };

  const zMaxVol = getMaxVol(zDepth);
  const uMaxVol = getMaxVol(uDepth);

  return (
    <div className="sor-strip-container">
      {/* ── Top Bar: Active Venue Recommendation ── */}
      <div className="sor-strip-top">
        <div className="sor-strip-left">
          <div className="sor-badge">
            <Zap size={13} className="sor-pulse-icon" />
            <span>Smart Order Router (SOR)</span>
            {loading && <RefreshCw size={10} className="spin-icon" style={{ marginLeft: 4 }} />}
          </div>
          <div className="sor-venue-tag">
            <div className={`sor-live-dot ${wsLive ? 'pulsing' : ''}`} />
            <BrokerLogo broker={recRoute === 'HYBRID_SPLIT' ? 'ZERODHA' : recRoute} size="xs" />
            <span className="sor-venue-name bold">
              {recRoute === 'HYBRID_SPLIT' ? 'Hybrid Split (Kite + Upstox)' : `${recRoute} (${analysis?.recommended_account_label || 'Primary'})`}
            </span>
            <span className="sor-strat-label mono">
              [{analysis?.strategy_used || 'BEST_EXECUTION'}]
            </span>
          </div>
          <span 
            className={`sor-stream-pill mono ${wsLive ? 'live' : 'idle'}`}
            title={wsLive ? "Sub-second live WebSocket feed active" : "Polling mode"}
          >
            <Radio size={10} />
            {wsLive ? 'WS Live L2' : 'Polling'}
          </span>
        </div>

        <div className="sor-strip-right">
          {totalAdv > 0 && (
            <div className="sor-advantage-pill" title="Price improvement + statutory fee savings">
              <span className="sor-adv-lbl">Net Savings</span>
              <span className="sor-adv-val mono bold">+{formatCurrency(totalAdv)}</span>
            </div>
          )}

          {/* Depth Ladder Expander Toggle */}
          <button
            type="button"
            className={`sor-depth-toggle-btn ${showDepthLadder ? 'active' : ''}`}
            onClick={() => setShowDepthLadder(!showDepthLadder)}
            title="Inspect 5-level cross-broker order book depth"
          >
            <Layers size={12} />
            <span>{showDepthLadder ? 'Hide L2 Depth' : 'L2 Depth (5-Book)'}</span>
            {showDepthLadder ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          {onOpenAuditLogs && (
            <button 
              type="button" 
              className="sor-audit-link-btn" 
              onClick={onOpenAuditLogs}
              title="View SOR Best-Execution Audit Trail"
            >
              <FileText size={12} />
              <span>Audit Trail</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Telemetry 3-Column Strip ── */}
      <div className="sor-telemetry-grid">
        {/* Metric 1: Bid-Ask Spread & Price Improvement */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Cross-Broker Bid-Ask Spread</div>
          <div className="sor-tel-spread-row mono">
            <span className="sor-brk-tag">Kite: ₹{zMetrics?.spread ?? '0.15'}</span>
            <span className="sor-sep">vs</span>
            <span className="sor-brk-tag">Upstox: ₹{uMetrics?.spread ?? '0.35'}</span>
          </div>
          <div className="sor-tel-sub mono green">
            +{formatCurrency(priceAdv)} Top-Book Advantage
          </div>
        </div>

        {/* Metric 2: Statutory Cost Differential */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Statutory Cost Differential</div>
          <div className="sor-tel-cost-row mono">
            <span>Kite: {formatCurrency(zMetrics?.statutory_cost ?? 1.25)}</span>
            <span className="sor-sep">vs</span>
            <span>Upstox: {formatCurrency(uMetrics?.statutory_cost ?? 24.85)}</span>
          </div>
          <div className="sor-tel-sub mono cyan">
            +{formatCurrency(costAdv)} Brokerage/Tax Savings
          </div>
        </div>

        {/* Metric 3: Depth WAFP & Latency */}
        <div className="sor-telemetry-item">
          <div className="sor-tel-label">Depth Fill (WAFP) &amp; Latency</div>
          <div className="sor-tel-lat-row mono">
            <span>WAFP: ₹{transactionType === 'BUY' ? Math.min(zWafp, uWafp).toFixed(2) : Math.max(zWafp, uWafp).toFixed(2)}</span>
            <span className="sor-sep">•</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Zap size={11} /> -{latAdv}ms Ping</span>
          </div>
          <div className="sor-tel-sub mono gold">
            {depthAdvRupees > 0 
              ? `+${formatCurrency(depthAdvRupees)} WAFP Liquidity Edge` 
              : (analysis?.split_execution ? 'Multi-Vault Dynamic Split' : 'Top-of-Book Direct Fill')}
          </div>
        </div>
      </div>

      {/* ── Proportional D3 Split Allocation Bar (Real Vault Allocations) ── */}
      {allocationData.segments.length > 0 && (
        <div
          className="sor-alloc-container"
          onMouseLeave={() => setHoveredAlloc(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setHoveredAlloc(null);
          }}
        >
          <div className="sor-alloc-header">
            <span className="sor-alloc-title">Vault Split Allocation</span>
            <span className="sor-alloc-meta mono">
              {allocationData.segments.length > 1
                ? `${allocationData.segments.length}-Vault Split • ${allocationData.totalQty.toLocaleString('en-IN')} sh`
                : `100% Direct • ${allocationData.totalQty.toLocaleString('en-IN')} sh`}
            </span>
          </div>

          <div className="sor-alloc-bar-wrap">
            {hoveredAlloc && (
              <div
                className="sor-alloc-tooltip"
                role="tooltip"
                style={{ left: `${hoveredAlloc.xPct}%` }}
              >
                <div className="sor-alloc-tooltip-title">
                  <span
                    className="sor-alloc-dot"
                    style={{ backgroundColor: hoveredAlloc.color }}
                  />
                  <span>{hoveredAlloc.vaultName}</span>
                </div>
                <div className="sor-alloc-tooltip-stats mono">
                  <span>{hoveredAlloc.qty.toLocaleString('en-IN')} sh</span>
                  <span className="sor-sep">•</span>
                  <span>{hoveredAlloc.pct.toFixed(1)}%</span>
                </div>
              </div>
            )}

            <svg
              className="sor-alloc-svg"
              viewBox={`0 0 ${ALLOC_BAR_WIDTH} ${ALLOC_BAR_HEIGHT}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={`Order allocation across ${allocationData.segments
                .map((s) => `${s.vaultName} ${s.qty} shares (${s.pct.toFixed(1)}%)`)
                .join(', ')}`}
            >
              <defs>
                <clipPath id={clipId}>
                  <rect x={0} y={0} width={ALLOC_BAR_WIDTH} height={ALLOC_BAR_HEIGHT} rx={4} ry={4} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId})`}>
                {allocationData.segments.map((seg, idx) => (
                  <rect
                    key={`${seg.account_id || seg.broker}-${idx}`}
                    x={seg.x}
                    y={0}
                    width={seg.width}
                    height={ALLOC_BAR_HEIGHT}
                    fill={seg.color}
                    className={`sor-alloc-segment ${
                      hoveredAlloc && hoveredAlloc !== seg ? 'dimmed' : ''
                    }`}
                    tabIndex={0}
                    aria-label={`${seg.vaultName}: ${seg.qty} shares (${seg.pct.toFixed(1)}%)`}
                    onMouseEnter={() => setHoveredAlloc(seg)}
                    onFocus={() => setHoveredAlloc(seg)}
                    onBlur={() => setHoveredAlloc(null)}
                  />
                ))}
              </g>
            </svg>
          </div>

          <div className="sor-alloc-legend">
            {allocationData.segments.map((seg, idx) => (
              <div
                key={`legend-${seg.account_id || seg.broker}-${idx}`}
                className="sor-alloc-legend-item"
                onMouseEnter={() => setHoveredAlloc(seg)}
                onMouseLeave={() => setHoveredAlloc(null)}
              >
                <span className="sor-alloc-dot" style={{ backgroundColor: seg.color }} />
                <span className="sor-alloc-legend-name">{seg.vaultName}</span>
                <span className="sor-alloc-legend-val mono">
                  {seg.qty.toLocaleString('en-IN')} ({seg.pct.toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Expanded Level-2 Depth Comparison Ladder ── */}
      {showDepthLadder && (
        <div className="sor-depth-panel">
          <div className="sor-depth-header">
            <div className="sor-depth-title mono">
              <Layers size={13} className="text-gold" />
              <span>Multi-Broker Level 2 Order Book Depth ({symbol.toUpperCase()} • Qty: {quantity})</span>
            </div>
            <div className="sor-depth-meta mono">
              <span>WAFP Differential: <strong className="green">+{formatCurrency(depthAdvRupees)}</strong></span>
            </div>
          </div>

          <div className="sor-depth-grid">
            {/* 1. Zerodha Kite 5-Level Book */}
            <div className={`sor-depth-book ${recRoute === 'ZERODHA' ? 'recommended' : ''}`}>
              <div className="sor-book-top">
                <div className="sor-book-venue">
                  <BrokerLogo broker="ZERODHA" size="xs" />
                  <span className="bold">Zerodha Kite Book</span>
                  {recRoute === 'ZERODHA' && <span className="sor-rec-tag">Recommended</span>}
                </div>
                <div className="sor-book-wafp mono">
                  WAFP: <strong>₹{zWafp.toFixed(2)}</strong>
                </div>
              </div>

              {/* Bid / Ask Ratio Visual Bar */}
              <div className="sor-depth-ratio-bar" title={`Bids: ${zDepth?.bid_ratio || 50}% | Asks: ${zDepth?.ask_ratio || 50}%`}>
                <div className="ratio-bid" style={{ width: `${zDepth?.bid_ratio || 50}%` }} />
                <div className="ratio-ask" style={{ width: `${zDepth?.ask_ratio || 50}%` }} />
              </div>

              <div className="sor-depth-tables-split">
                {/* Bids */}
                <div className="sor-depth-half bids">
                  <div className="sor-depth-col-hdr bids">
                    <span className="text-left">Orders</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Bid</span>
                  </div>
                  {(zDepth?.bids || []).map((b: any, idx: number) => {
                    const isTargetLevel = (transactionType === 'SELL' && idx + 1 === zMetrics?.fill_info?.target_fill_level);
                    return (
                      <div key={idx} className={`sor-depth-row bids ${isTargetLevel ? 'fill-target-level' : ''}`}>
                        <div 
                          className="sor-depth-fill-bar bid-fill" 
                          style={{ width: `${Math.min(100, (b.quantity / zMaxVol) * 100)}%` }} 
                        />
                        <span className="sor-depth-cell orders mono text-left">{b.orders}</span>
                        <span className="sor-depth-cell qty mono text-right">{b.quantity.toLocaleString('en-IN')}</span>
                        <span className="sor-depth-cell price mono bid-text text-right">
                          ₹{b.price.toFixed(2)}
                          {isTargetLevel && <span className="fill-marker" title="Target Fill">●</span>}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Asks */}
                <div className="sor-depth-half asks">
                  <div className="sor-depth-col-hdr asks">
                    <span className="text-left">Ask</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Orders</span>
                  </div>
                  {(zDepth?.asks || []).map((a: any, idx: number) => {
                    const isTargetLevel = (transactionType === 'BUY' && idx + 1 === zMetrics?.fill_info?.target_fill_level);
                    return (
                      <div key={idx} className={`sor-depth-row asks ${isTargetLevel ? 'fill-target-level' : ''}`}>
                        <div 
                          className="sor-depth-fill-bar ask-fill" 
                          style={{ width: `${Math.min(100, (a.quantity / zMaxVol) * 100)}%` }} 
                        />
                        <span className="sor-depth-cell price mono ask-text text-left">
                          ₹{a.price.toFixed(2)}
                          {isTargetLevel && <span className="fill-marker" title="Target Fill">●</span>}
                        </span>
                        <span className="sor-depth-cell qty mono text-right">{a.quantity.toLocaleString('en-IN')}</span>
                        <span className="sor-depth-cell orders mono text-right">{a.orders}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2. Upstox 5-Level Book */}
            <div className={`sor-depth-book ${recRoute === 'UPSTOX' ? 'recommended' : ''}`}>
              <div className="sor-book-top">
                <div className="sor-book-venue">
                  <BrokerLogo broker="UPSTOX" size="xs" />
                  <span className="bold">Upstox Book</span>
                  {recRoute === 'UPSTOX' && <span className="sor-rec-tag">Recommended</span>}
                </div>
                <div className="sor-book-wafp mono">
                  WAFP: <strong>₹{uWafp.toFixed(2)}</strong>
                </div>
              </div>

              {/* Bid / Ask Ratio Visual Bar */}
              <div className="sor-depth-ratio-bar" title={`Bids: ${uDepth?.bid_ratio || 50}% | Asks: ${uDepth?.ask_ratio || 50}%`}>
                <div className="ratio-bid" style={{ width: `${uDepth?.bid_ratio || 50}%` }} />
                <div className="ratio-ask" style={{ width: `${uDepth?.ask_ratio || 50}%` }} />
              </div>

              <div className="sor-depth-tables-split">
                {/* Bids */}
                <div className="sor-depth-half bids">
                  <div className="sor-depth-col-hdr bids">
                    <span className="text-left">Orders</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Bid</span>
                  </div>
                  {(uDepth?.bids || []).map((b: any, idx: number) => {
                    const isTargetLevel = (transactionType === 'SELL' && idx + 1 === uMetrics?.fill_info?.target_fill_level);
                    return (
                      <div key={idx} className={`sor-depth-row bids ${isTargetLevel ? 'fill-target-level' : ''}`}>
                        <div 
                          className="sor-depth-fill-bar bid-fill" 
                          style={{ width: `${Math.min(100, (b.quantity / uMaxVol) * 100)}%` }} 
                        />
                        <span className="sor-depth-cell orders mono text-left">{b.orders}</span>
                        <span className="sor-depth-cell qty mono text-right">{b.quantity.toLocaleString('en-IN')}</span>
                        <span className="sor-depth-cell price mono bid-text text-right">
                          ₹{b.price.toFixed(2)}
                          {isTargetLevel && <span className="fill-marker" title="Target Fill">●</span>}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Asks */}
                <div className="sor-depth-half asks">
                  <div className="sor-depth-col-hdr asks">
                    <span className="text-left">Ask</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Orders</span>
                  </div>
                  {(uDepth?.asks || []).map((a: any, idx: number) => {
                    const isTargetLevel = (transactionType === 'BUY' && idx + 1 === uMetrics?.fill_info?.target_fill_level);
                    return (
                      <div key={idx} className={`sor-depth-row asks ${isTargetLevel ? 'fill-target-level' : ''}`}>
                        <div 
                          className="sor-depth-fill-bar ask-fill" 
                          style={{ width: `${Math.min(100, (a.quantity / uMaxVol) * 100)}%` }} 
                        />
                        <span className="sor-depth-cell price mono ask-text text-left">
                          ₹{a.price.toFixed(2)}
                          {isTargetLevel && <span className="fill-marker" title="Target Fill">●</span>}
                        </span>
                        <span className="sor-depth-cell qty mono text-right">{a.quantity.toLocaleString('en-IN')}</span>
                        <span className="sor-depth-cell orders mono text-right">{a.orders}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Depth Exhaustion Warning */}
          {depthWarning && (
            <div className="sor-depth-warning-bar">
              <AlertTriangle size={13} className="text-amber" />
              <span>
                Order quantity ({quantity} shares) exceeds Top-5 cumulative depth of one or more venues. Auto-slice or Iceberg execution is recommended to prevent market impact.
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Rationale Footer ── */}
      {error ? (
        <div className="sor-rationale-footer" style={{ color: '#ff5252' }}>
          <AlertCircle size={12} color="#ff5252" className="sor-check-icon" />
          <span className="sor-rationale-str">{error}</span>
        </div>
      ) : analysis?.reasoning ? (
        <div className="sor-rationale-footer">
          <CheckCircle2 size={12} className="sor-check-icon" />
          <span className="sor-rationale-str">{analysis.reasoning}</span>
        </div>
      ) : null}
    </div>
  );
}
