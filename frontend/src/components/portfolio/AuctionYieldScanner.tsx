import { useState, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import { Gavel, RefreshCw, Clock, Zap, TrendingUp } from 'lucide-react';
import { fetchAuctionOpportunities, fetchBondConvexity, AuctionOpportunity } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { AuctionComboModal } from './AuctionComboModal';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import { SectionHelpButton } from '../common/SectionHelpModal';
import './AuctionYieldScanner.css';

interface AuctionYieldScannerProps {
  accountId?: string;
}

interface YieldCurvePoint {
  id: string;
  symbol: string;
  exchange: string;
  type: string;
  tenor: string;
  maturityDays: number;
  yieldPct: number;
  grossYieldPct: number;
  isHeld: boolean;
  opp: AuctionOpportunity;
}

const CURVE_WIDTH = 920;
const CURVE_HEIGHT = 250;
const CURVE_MARGIN = { top: 22, right: 26, bottom: 64, left: 52 };

export function AuctionYieldScanner({ accountId = 'ALL' }: AuctionYieldScannerProps) {
  const [auctionData, setAuctionData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedOpp, setSelectedOpp] = useState<AuctionOpportunity | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [bondYtm, setBondYtm] = useState<number>(6.95);
  const [bondBulletYr, setBondBulletYr] = useState<number>(10);
  const [bondConvexityData, setBondConvexityData] = useState<any>(null);
  const auctionPagination = useTablePagination<AuctionOpportunity>(auctionData?.opportunities || [], 10);

  const loadData = async () => {
    setLoading(true);
    try {
      const [res, bondRes] = await Promise.all([
        fetchAuctionOpportunities(accountId),
        fetchBondConvexity(bondYtm, 7.18, bondBulletYr).catch(() => null),
      ]);
      setAuctionData(res);
      if (bondRes?.status === 'success') setBondConvexityData(bondRes);
    } catch (err) {
      console.error('Error fetching auction opportunities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accountId]);

  useEffect(() => {
    fetchBondConvexity(bondYtm, 7.18, bondBulletYr)
      .then((r) => { if (r?.status === 'success') setBondConvexityData(r); })
      .catch(() => {});
  }, [bondYtm, bondBulletYr]);

  const heldCount = auctionData?.summary?.held_eligible_scrips ?? 0;
  const totalGrossYield = auctionData?.summary?.total_potential_auction_premium_inr ?? 0;
  const totalNetYield = auctionData?.summary?.total_potential_net_yield_inr ?? 0;
  const totalStatutory = auctionData?.summary?.total_statutory_charges_inr ?? 0;

  const handleOpenCombo = (opp: AuctionOpportunity) => {
    setSelectedOpp(opp);
    setIsModalOpen(true);
  };

  const yieldCurve = useMemo(() => {
    const rawOpps: any[] = auctionData?.opportunities || [];
    if (rawOpps.length === 0) return null;

    const points: YieldCurvePoint[] = rawOpps
      .map((item, idx) => {
        const rawYield = item.indicative_yield_pct ?? item.yield_pct ?? item.net_yield_pct ?? item.gross_yield_pct ?? item.penalty_rate_pct;
        const yieldPct = typeof rawYield === 'number' && Number.isFinite(rawYield) ? rawYield : 0;
        const grossYieldPct = typeof (item.gross_yield_pct ?? item.penalty_rate_pct) === 'number'
          ? (item.gross_yield_pct ?? item.penalty_rate_pct)
          : yieldPct;
        const tenor = String(item.tenor || item.maturity || item.settlement_window || 'T+1 Window');
        const maturityDays = typeof item.maturity_days === 'number' && Number.isFinite(item.maturity_days)
          ? item.maturity_days
          : idx;

        return {
          id: `${item.symbol || 'INST'}-${idx}`,
          symbol: String(item.symbol || item.instrument || 'UNKNOWN'),
          exchange: String(item.exchange || 'NSE'),
          type: String(item.type || 'AUCTION'),
          tenor,
          maturityDays,
          yieldPct,
          grossYieldPct,
          isHeld: Boolean(item.is_held_in_demat),
          opp: item as AuctionOpportunity,
        };
      })
      .sort((a, b) => (a.maturityDays !== b.maturityDays ? a.maturityDays - b.maturityDays : a.yieldPct - b.yieldPct));

    const xScale = d3
      .scalePoint<string>()
      .domain(points.map((p) => p.id))
      .range([CURVE_MARGIN.left, CURVE_WIDTH - CURVE_MARGIN.right])
      .padding(0.45);

    const minY = d3.min(points, (d) => d.yieldPct) ?? 0;
    const maxY = d3.max(points, (d) => d.yieldPct) ?? 0;
    const yLower = minY < 0 ? minY * 1.15 : 0;
    const yUpper = maxY > 0 ? maxY * 1.18 : 1;

    const yScale = d3
      .scaleLinear()
      .domain([yLower, yUpper])
      .nice(4)
      .range([CURVE_HEIGHT - CURVE_MARGIN.bottom, CURVE_MARGIN.top]);

    const zeroY = yScale(0);
    const plotTop = CURVE_MARGIN.top;
    const plotBottom = CURVE_HEIGHT - CURVE_MARGIN.bottom;
    const zeroOffsetPct = Math.min(100, Math.max(0, ((zeroY - plotTop) / Math.max(1, plotBottom - plotTop)) * 100));

    const lineGenerator = d3
      .line<YieldCurvePoint>()
      .x((d) => xScale(d.id) ?? CURVE_MARGIN.left)
      .y((d) => yScale(d.yieldPct))
      .curve(d3.curveMonotoneX);

    const areaGenerator = d3
      .area<YieldCurvePoint>()
      .x((d) => xScale(d.id) ?? CURVE_MARGIN.left)
      .y0(yScale(0))
      .y1((d) => yScale(d.yieldPct))
      .curve(d3.curveMonotoneX);

    return {
      points,
      xScale,
      yScale,
      zeroY,
      zeroOffsetPct,
      yTicks: yScale.ticks(4),
      linePath: lineGenerator(points) || '',
      areaPath: areaGenerator(points) || '',
    };
  }, [auctionData]);

  const hoveredPoint = useMemo(
    () => (hoveredId && yieldCurve ? yieldCurve.points.find((p) => p.id === hoveredId) ?? null : null),
    [hoveredId, yieldCurve]
  );

  return (
    <div className="auction-scanner-card">
      <div className="asc-header">
        <div className="asc-title-group">
          <div className="asc-icon-box">
            <Gavel size={18} color="var(--accent-amber, #f59e0b)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 className="asc-title">Exchange Auction & Corporate Buyback Tender Yield Scanner</h3>
              <span className="mono asc-session-pill">Multi-Broker Live</span>
            </div>
            <span className="asc-subtitle">
              Short-Delivery Exchange Auctions & SEBI Corporate Buyback Tenders · Multi-Vault Demat Matching (Zerodha & Upstox)
            </span>
          </div>
        </div>

        <div className="asc-header-actions">
          {heldCount > 0 && (
            <div className="asc-eligible-badge mono">
              <div className="asc-green-dot" />
              <span>{heldCount} Demat Holdings Eligible</span>
              <span className="asc-yield-val">
                +{formatCurrency(totalNetYield)} Net Yield
              </span>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                (Gross +{formatCurrency(totalGrossYield)} · -{formatCurrency(totalStatutory)} costs)
              </span>
            </div>
          )}
          <button 
            type="button" 
            className="asc-refresh-btn" 
            onClick={loadData}
            title="Refresh auction listings"
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'spin-icon' : ''} />
          </button>
          <SectionHelpButton guideKey="auctions" title="Auction & Buyback Yield Guide" />
        </div>
      </div>

      {/* Auction Yield vs Maturity Curve (D3.js) */}
      <div className="asc-yield-curve-panel">
        <div className="asc-curve-header">
          <div className="asc-curve-title-group">
            <TrendingUp size={14} color="var(--profit-green, #10b981)" />
            <span className="asc-curve-title">Auction Yield vs Maturity / Window Curve</span>
            <span className="asc-curve-badge mono">D3 · MonotoneX</span>
          </div>
          {yieldCurve && (
            <div className="asc-curve-legend-group mono">
              <span className="asc-legend-tag"><span className="asc-dot held" /> Held in Demat</span>
              <span className="asc-legend-tag"><span className="asc-dot unheld" /> Watch / Auction</span>
              <span className="asc-legend-tag"><span className="asc-dot neg" /> Discount (&lt;0%)</span>
              <span className="asc-curve-meta">{yieldCurve.points.length} active</span>
            </div>
          )}
        </div>

        {/* Dedicated Non-Overlapping Live Focus Telemetry Ribbon */}
        {yieldCurve && (() => {
          const focusPoint = hoveredPoint || yieldCurve.points.find((p) => p.isHeld) || yieldCurve.points[0];
          if (!focusPoint) return null;
          const netPos = focusPoint.yieldPct >= 0;
          return (
            <div className="asc-curve-focus-bar">
              <div className="asc-focus-left">
                <span className="asc-focus-kicker">{hoveredPoint ? 'INSPECTING' : 'HIGHLIGHTED'}</span>
                <strong className="mono asc-focus-sym">{focusPoint.symbol}</strong>
                <span className="asc-exch-badge">{focusPoint.exchange}</span>
                <span className="asc-focus-tenor mono">{focusPoint.tenor}</span>
                {focusPoint.isHeld && <span className="asc-held-pill mono">✓ Demat Eligible</span>}
              </div>
              <div className="asc-focus-metrics mono">
                <span>
                  Net Yield:{' '}
                  <strong style={{ color: netPos ? 'var(--profit-green, #10b981)' : 'var(--loss-red, #ef4444)' }}>
                    {netPos ? '+' : ''}{focusPoint.yieldPct.toFixed(2)}%
                  </strong>
                </span>
                {focusPoint.grossYieldPct !== focusPoint.yieldPct && (
                  <span>
                    Gross: <strong>{focusPoint.grossYieldPct >= 0 ? '+' : ''}{focusPoint.grossYieldPct.toFixed(2)}%</strong>
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {!yieldCurve ? (
          <div className="asc-curve-empty">
            <span className="asc-curve-empty-title">No Active Yield Curve Points</span>
            <span className="asc-curve-empty-sub">
              The yield curve plots automatically from live auction &amp; tender instruments when available.
            </span>
          </div>
        ) : (
          <div className="asc-curve-svg-wrap" onMouseLeave={() => setHoveredId(null)}>
            <svg
              className="asc-curve-svg"
              viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
              role="img"
              aria-label="Auction Yield vs Maturity Curve"
            >
              <defs>
                <linearGradient id="ascYieldAreaGrad" x1="0" y1={CURVE_MARGIN.top} x2="0" y2={CURVE_HEIGHT - CURVE_MARGIN.bottom} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--profit-green, #10b981)" stopOpacity="0.28" />
                  <stop offset={`${yieldCurve.zeroOffsetPct}%`} stopColor="var(--profit-green, #10b981)" stopOpacity="0.04" />
                  <stop offset={`${Math.min(100, yieldCurve.zeroOffsetPct + 1)}%`} stopColor="var(--loss-red, #f43f5e)" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="var(--loss-red, #f43f5e)" stopOpacity="0.25" />
                </linearGradient>
                <linearGradient id="ascYieldStrokeGrad" x1="0" y1={CURVE_MARGIN.top} x2="0" y2={CURVE_HEIGHT - CURVE_MARGIN.bottom} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--profit-green, #10b981)" />
                  <stop offset={`${yieldCurve.zeroOffsetPct}%`} stopColor="var(--accent-amber, #f59e0b)" />
                  <stop offset="100%" stopColor="var(--loss-red, #f43f5e)" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {yieldCurve.yTicks.map((tick) => {
                const y = yieldCurve.yScale(tick);
                const isZero = Math.abs(tick) < 1e-6;
                return (
                  <g key={tick}>
                    <line
                      x1={CURVE_MARGIN.left}
                      x2={CURVE_WIDTH - CURVE_MARGIN.right}
                      y1={y}
                      y2={y}
                      stroke={isZero ? 'var(--text-muted)' : 'var(--border-subtle)'}
                      strokeOpacity={isZero ? 0.55 : 0.85}
                      strokeDasharray={isZero ? undefined : '3 3'}
                      strokeWidth={isZero ? 1.25 : 1}
                    />
                    <text
                      x={CURVE_MARGIN.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="asc-curve-axis-label mono"
                    >
                      {tick > 0 ? `+${tick.toFixed(1)}%` : `${tick.toFixed(1)}%`}
                    </text>
                  </g>
                );
              })}

              {/* Area & Curve Path */}
              <path d={yieldCurve.areaPath} fill="url(#ascYieldAreaGrad)" />
              {yieldCurve.points.length > 1 && (
                <path
                  d={yieldCurve.linePath}
                  fill="none"
                  stroke="url(#ascYieldStrokeGrad)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Hover Crosshair */}
              {hoveredPoint && (() => {
                const hx = yieldCurve.xScale(hoveredPoint.id) ?? CURVE_MARGIN.left;
                return (
                  <line
                    x1={hx}
                    x2={hx}
                    y1={CURVE_MARGIN.top}
                    y2={CURVE_HEIGHT - CURVE_MARGIN.bottom}
                    stroke="var(--accent-cyan, #38bdf8)"
                    strokeDasharray="3 3"
                    strokeWidth={1.25}
                    opacity={0.85}
                  />
                );
              })()}

              {/* Slanted Non-Overlapping X-Axis Labels & Interactive Data Points */}
              {yieldCurve.points.map((pt, idx) => {
                const cx = yieldCurve.xScale(pt.id) ?? CURVE_MARGIN.left;
                const cy = yieldCurve.yScale(pt.yieldPct);
                const isHovered = hoveredId === pt.id;
                const dotColor = pt.yieldPct < 0
                  ? 'var(--loss-red, #ef4444)'
                  : pt.isHeld
                    ? 'var(--profit-green, #10b981)'
                    : 'var(--accent-amber, #f59e0b)';
                const tickBaseY = CURVE_HEIGHT - CURVE_MARGIN.bottom + 14;
                const labelStep = yieldCurve.points.length > 22 ? 2 : 1;
                const showTick = isHovered || idx % labelStep === 0;

                return (
                  <g key={pt.id}>
                    {showTick && (
                      <text
                        x={cx}
                        y={tickBaseY}
                        textAnchor="end"
                        transform={`rotate(-32, ${cx}, ${tickBaseY})`}
                        className={`asc-curve-axis-label mono ${isHovered ? 'hovered' : ''}`}
                      >
                        {pt.symbol.length > 11 ? `${pt.symbol.slice(0, 10)}…` : pt.symbol}
                      </text>
                    )}

                    {/* Invisible larger hit target for smooth hover & click-to-inspect */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={16}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredId(pt.id)}
                      onFocus={() => setHoveredId(pt.id)}
                      onBlur={() => setHoveredId(null)}
                      onClick={() => handleOpenCombo(pt.opp)}
                      tabIndex={0}
                      aria-label={`${pt.symbol}, ${pt.tenor}, yield ${pt.yieldPct.toFixed(2)}%`}
                    />

                    {isHovered && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={9}
                        fill="none"
                        stroke={dotColor}
                        strokeWidth={1.5}
                        opacity={0.5}
                        pointerEvents="none"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 6 : 4.2}
                      fill={dotColor}
                      stroke="var(--bg-card)"
                      strokeWidth={2}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* G-Sec Duration & Convexity Bullet vs Barbell Comparator (#11) */}
      {bondConvexityData?.status === 'success' && (
        <div className="asc-bond-panel">
          <div className="asc-bond-head">
            <div>
              <span className="asc-curve-title">G-Sec / SDL Duration &amp; Convexity Lab (Bullet vs 2Y+18Y Barbell)</span>
              <span className="asc-curve-badge mono" style={{ marginLeft: '8px' }}>
                Convexity Pickup: +{bondConvexityData.barbell.convexity_pickup}
              </span>
            </div>
            <div className="asc-bond-controls mono">
              <label>
                YTM %:
                <input
                  type="number"
                  step={0.05}
                  min={3}
                  max={12}
                  value={bondYtm}
                  onChange={e => setBondYtm(Math.max(3, Math.min(12, Number(e.target.value) || 6.95)))}
                />
              </label>
              <label>
                Bullet Tenor (Y):
                <input
                  type="number"
                  step={1}
                  min={3}
                  max={30}
                  value={bondBulletYr}
                  onChange={e => setBondBulletYr(Math.max(3, Math.min(30, Number(e.target.value) || 10)))}
                />
              </label>
            </div>
          </div>
          <div className="asc-bond-grid mono">
            <div className="asc-bond-cell">
              <span className="asc-bond-lbl">{bondBulletYr}Y Bullet G-Sec</span>
              <strong>Mod. Dur: {bondConvexityData.bullet.modified_duration}y · Convexity: {bondConvexityData.bullet.convexity}</strong>
              <span className="asc-bond-sub">DV01: ₹{bondConvexityData.bullet.dv01_per_100}/100 · -100bp: +{bondConvexityData.bullet.shock_minus_100bp_pct}% / +100bp: {bondConvexityData.bullet.shock_plus_100bp_pct}%</span>
            </div>
            <div className="asc-bond-cell">
              <span className="asc-bond-lbl">Duration-Matched 2Y+18Y Barbell ({bondConvexityData.barbell.short_weight_pct}% / {bondConvexityData.barbell.long_weight_pct}%)</span>
              <strong style={{ color: 'var(--profit-green)' }}>Mod. Dur: {bondConvexityData.barbell.modified_duration}y · Convexity: {bondConvexityData.barbell.convexity}</strong>
              <span className="asc-bond-sub">Asymmetry (+100/-100bp Convexity Cushion): +{bondConvexityData.bullet.convexity_asymmetry_bps} bps base · +{bondConvexityData.barbell.convexity_pickup} pickup</span>
            </div>
          </div>
        </div>
      )}

      {/* Auction Scrips Grid / Table */}
      <div className="asc-table-wrapper table-responsive">
        <table className="asc-table">
          <thead>
            <tr>
              <th>Security</th>
              <th>Tender / Session Window</th>
              <th style={{ textAlign: 'right' }}>Market LTP</th>
              <th style={{ textAlign: 'right' }}>Est. Tender / Auction Price</th>
              <th style={{ textAlign: 'center' }}>Arbitrage Premium</th>
              <th style={{ textAlign: 'right' }}>Multi-Vault Demat Status</th>
              <th style={{ textAlign: 'right' }}>Net Potential Yield</th>
              <th style={{ textAlign: 'center' }}>Combination Order</th>
            </tr>
          </thead>
          <tbody>
            {loading && (!auctionData?.opportunities || auctionData.opportunities.length === 0) ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <RefreshCw size={22} className="spin" style={{ color: 'var(--accent-cyan)' }} />
                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Scanning NSE/BSE Auction &amp; Buyback Windows…
                    </span>
                  </div>
                </td>
              </tr>
            ) : (!auctionData?.opportunities || auctionData.opportunities.length === 0) ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <Gavel size={24} style={{ opacity: 0.35 }} />
                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      No Active Exchange Auctions or Corporate Buybacks
                    </span>
                    <span style={{ fontSize: '11px', maxWidth: '520px', lineHeight: '1.5', color: 'var(--text-muted)' }}>
                      Exchange settlement auctions for short delivery are conducted by NSE/BSE strictly on T+1 trading days between <strong>14:00 and 14:45 IST</strong>. Your connected broker accounts report no active auction instruments at this time.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              auctionPagination.paginatedItems.map((item: AuctionOpportunity, idx: number) => {
              const isHeld = item.is_held_in_demat;
              const vaultEntries = Object.entries(item.vault_distribution || {});
              const netYieldPct = item.net_yield_pct ?? 0;
              const grossYieldPct = item.gross_yield_pct ?? item.penalty_rate_pct ?? 0;
              const netYieldInr = item.potential_net_yield_inr ?? 0;
              const grossYieldInr = item.potential_yield_inr ?? 0;
              const costsInr = item.statutory_costs_inr ?? 0;

              return (
                <tr key={idx} className={isHeld ? 'held-row' : ''}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <strong className="mono asc-symbol">{item.symbol}</strong>
                      <span className="asc-exch-badge">{item.exchange}</span>
                      {item.type === 'BUYBACK_TENDER' ? (
                        <span className="asc-buyback-pill mono">BUYBACK</span>
                      ) : (
                        <span className="asc-auction-pill mono">AUCTION</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="asc-session-text">
                      <Clock size={12} color="var(--text-muted)" />
                      <span>{item.settlement_window}</span>
                    </div>
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {formatCurrency(item.market_ltp)}
                  </td>
                  <td className="mono bold" style={{ textAlign: 'right', color: 'var(--accent-amber)' }}>
                    {formatCurrency(item.est_auction_price)}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '1px' }}>
                      <span className="mono asc-premium-badge">
                        +{netYieldPct.toFixed(2)}% net
                      </span>
                      <span className="mono" style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>
                        +{grossYieldPct.toFixed(2)}% gross
                      </span>
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {isHeld ? (
                      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                        <span className="asc-held-pill mono">
                          ✓ {item.eligible_qty} shares in Demat
                        </span>
                        {vaultEntries.length > 1 && (
                          <span className="asc-vault-breakdown mono">
                            {vaultEntries.map(([_, v]: any) => `${(v.broker || 'VAULT').toUpperCase()}: ${v.qty}`).join(' · ')}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="mono text-muted" style={{ fontSize: '11px' }}>
                        Not held
                      </span>
                    )}
                  </td>
                  <td className="mono bold" style={{ textAlign: 'right' }}>
                    {isHeld ? (
                      <div>
                        <span style={{ color: 'var(--profit-green)' }}>
                          +{formatCurrency(netYieldInr)}
                        </span>
                        <span className="asc-net-yield-sub mono">
                          Gross +{formatCurrency(grossYieldInr)} · -{formatCurrency(costsInr)}
                        </span>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className={`asc-combo-btn ${isHeld ? 'held-action' : ''}`}
                      onClick={() => handleOpenCombo(item)}
                      title="Open Combination Order modal to capture arbitrage and re-instate position"
                    >
                      <Zap size={12} />
                      <span>{isHeld ? 'Re-instate Combo' : 'Simulate Combo'}</span>
                    </button>
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
        {(auctionData?.opportunities?.length || 0) > 0 && (
          <TablePagination
            currentPage={auctionPagination.currentPage}
            totalItems={auctionPagination.totalItems}
            pageSize={auctionPagination.pageSize}
            onPageChange={auctionPagination.setCurrentPage}
            onPageSizeChange={auctionPagination.setPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>

      {/* Combination Order Modal */}
      <AuctionComboModal
        opportunity={selectedOpp}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onExecuted={() => loadData()}
      />
    </div>
  );
}
