import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as d3 from 'd3';
import { Target, Trash2, Edit3, Plus, RefreshCw, AlertCircle, CheckCircle2, X, TrendingUp, Layers } from 'lucide-react';
import './GTTManager.css';
import { 
  fetchGTTOrders, 
  placeGTTOrder, 
  deleteGTTOrder, 
  fetchAccounts,
  fetchTrailingGTTRules,
  registerTrailingGTTRule,
  replicateGTTAcrossVaults
} from '../../utils/api';
import { Account } from '../../types';
import { AccountAvatar } from '../common/AccountAvatar';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';

export interface GTTManagerProps {
  embedded?: boolean;
}

export function GTTManager({ embedded = false }: GTTManagerProps = {}) {
  const [gttOrders, setGttOrders] = useState<any[]>([]);
  const [trailingRules, setTrailingRules] = useState<Record<number, any>>({});
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error', msg: string } | null>(null);
  const gttPagination = useTablePagination(gttOrders, 10);

  // Form State
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [triggerType, setTriggerType] = useState<'single' | 'two-leg'>('single');
  const [lastPrice, setLastPrice] = useState(0);
  const [triggerPrice1, setTriggerPrice1] = useState(0);
  const [triggerPrice2, setTriggerPrice2] = useState(0); // for two-leg
  const [txType, setTxType] = useState<'BUY' | 'SELL'>('BUY');
  const [quantity, setQuantity] = useState(1);
  const [product, setProduct] = useState('CNC');
  const [orderType, setOrderType] = useState('LIMIT');
  const [price, setPrice] = useState(0);

  // Advanced Kite Features State
  const [enableTrailing, setEnableTrailing] = useState(false);
  const [trailPct, setTrailPct] = useState(3.0);
  const [replicateAcrossVaults, setReplicateAcrossVaults] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [gttsRes, accountsRes, rulesRes] = await Promise.all([
        fetchGTTOrders(),
        fetchAccounts(),
        fetchTrailingGTTRules().catch(() => ({ rules: [] }))
      ]);
      const gttData = (gttsRes as any).data || gttsRes;
      setGttOrders(Array.isArray(gttData) ? gttData : []);
      setAccounts(accountsRes);
      
      const rMap: Record<number, any> = {};
      if (rulesRes && Array.isArray(rulesRes.rules)) {
        rulesRes.rules.forEach((r: any) => { rMap[r.trigger_id] = r; });
      }
      setTrailingRules(rMap);

      if (accountsRes.length > 0 && !accountId) {
        setAccountId(accountsRes[0].id);
      }
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load GTT orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3000);
  };

  const handleDelete = async (triggerId: number | string, accId: string) => {
    try {
      setLoading(true);
      await deleteGTTOrder(triggerId, accId);
      showToast('success', 'GTT Order deleted');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to delete GTT order');
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);

      if (replicateAcrossVaults) {
        // Multi-vault proportional replication
        const repRes = await replicateGTTAcrossVaults({
          symbol: symbol.toUpperCase(),
          total_qty: quantity,
          exchange,
          trigger_type: triggerType,
          trigger_values: triggerType === 'single' ? [triggerPrice1] : [triggerPrice1, triggerPrice2],
          last_price: lastPrice,
          transaction_type: txType,
          order_type: orderType,
          product,
          limit_price: price || triggerPrice1,
          trail_pct: enableTrailing ? trailPct : undefined
        });
        showToast('success', repRes.message || 'GTT replicated across all vaults');
      } else {
        // Single vault placement
        const req: any = {
          account_id: accountId,
          tradingsymbol: symbol.toUpperCase(),
          exchange,
          trigger_type: triggerType,
          trigger_values: triggerType === 'single' ? [triggerPrice1] : [triggerPrice1, triggerPrice2],
          last_price: lastPrice,
          orders: [
            {
              transaction_type: txType,
              quantity,
              product,
              order_type: orderType,
              price: price || triggerPrice1
            }
          ]
        };
        
        if (triggerType === 'two-leg') {
          req.orders.push({
            transaction_type: txType,
            quantity,
            product,
            order_type: orderType,
            price: price || triggerPrice2
          });
        }

        const apiReq = { ...req, symbol: req.tradingsymbol };
        const res = await placeGTTOrder(apiReq);
        const triggerId = res?.trigger_id || res?.data?.trigger_id;

        // Register dynamic trailing rule if enabled
        if (enableTrailing && triggerId) {
          await registerTrailingGTTRule({
            trigger_id: triggerId,
            symbol: symbol.toUpperCase(),
            trail_pct: trailPct,
            high_water_mark: lastPrice || triggerPrice1,
            current_trigger_price: triggerPrice1,
            account_id: accountId
          });
        }

        showToast('success', 'GTT Order placed successfully');
      }

      setShowForm(false);
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to place GTT order');
      setLoading(false);
    }
  };

  const activeCount = gttOrders.filter(g => g.status === 'active').length;
  const triggeredCount = gttOrders.filter(g => g.status === 'triggered').length;
  const cancelledCount = gttOrders.filter(g => g.status === 'cancelled').length;

  interface LadderPoint {
    id: string;
    symbol: string;
    exchange: string;
    triggerPrice: number;
    limitPrice: number | null;
    orderType: string;
    side: string;
    quantity: number;
    ltp: number | null;
    pctDistance: number | null;
    legLabel: string;
  }

  interface LadderRow {
    id: string;
    symbol: string;
    side: string;
    triggerType: string;
    ltp: number | null;
    points: LadderPoint[];
  }

  const ladderWrapRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLadderPoint, setHoveredLadderPoint] = useState<{
    point: LadderPoint;
    x: number;
    y: number;
  } | null>(null);

  const ladderModel = useMemo(() => {
    const activeOrders = gttOrders.filter(
      g => String(g?.status || '').toLowerCase() === 'active'
    );

    const rows: LadderRow[] = [];
    const allPoints: LadderPoint[] = [];

    activeOrders.forEach((gtt, gIdx) => {
      const sym = String(gtt.symbol || gtt.tradingsymbol || '—');
      const exch = String(gtt.exchange || '');
      const ltpRaw = Number(gtt.last_price);
      const ltp = Number.isFinite(ltpRaw) && ltpRaw > 0 ? ltpRaw : null;
      const triggerValues = Array.isArray(gtt.trigger_values)
        ? gtt.trigger_values.map(Number).filter((v: number) => Number.isFinite(v) && v > 0)
        : [];

      if (triggerValues.length === 0) return;

      const rowPoints: LadderPoint[] = triggerValues.map((tv: number, legIdx: number) => {
        const ord = gtt.orders?.[legIdx] || gtt.orders?.[0] || {};
        const limitRaw = Number(ord.price);
        const limitPrice = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : null;
        const orderType = String(ord.order_type || 'LIMIT').toUpperCase();
        const side = String(ord.transaction_type || '').toUpperCase();
        const quantity = Number(ord.quantity || 0);
        const pctDistance = ltp !== null ? ((tv - ltp) / ltp) * 100 : null;
        const legLabel =
          gtt.trigger_type === 'two-leg' ? (legIdx === 0 ? 'SL' : 'TGT') : 'TRIGGER';

        const pt: LadderPoint = {
          id: `${gtt.trigger_id ?? gIdx}-${legIdx}`,
          symbol: sym,
          exchange: exch,
          triggerPrice: tv,
          limitPrice,
          orderType,
          side,
          quantity,
          ltp,
          pctDistance,
          legLabel,
        };
        allPoints.push(pt);
        return pt;
      });

      const primarySide = rowPoints[0]?.side || '';
      rows.push({
        id: String(gtt.trigger_id ?? gIdx),
        symbol: sym,
        side: primarySide,
        triggerType: String(gtt.trigger_type || 'single'),
        ltp,
        points: rowPoints,
      });
    });

    const ltpPoints = allPoints.filter(p => p.pctDistance !== null);
    const hasLtpMode = ltpPoints.length > 0;
    const displayRows = hasLtpMode
      ? rows.filter(r => r.points.some(p => p.pctDistance !== null))
      : rows;

    const W = 760;
    const PAD_L = 136;
    const PAD_R = 40;
    const PAD_T = 26;
    const PAD_B = 34;
    const ROW_H = 34;
    const H = Math.max(110, PAD_T + PAD_B + displayRows.length * ROW_H);

    let xScale: d3.ScaleLinear<number, number>;
    if (hasLtpMode) {
      const minPct = d3.min(ltpPoints, d => d.pctDistance as number) ?? -5;
      const maxPct = d3.max(ltpPoints, d => d.pctDistance as number) ?? 5;
      const lo = Math.min(0, minPct);
      const hi = Math.max(0, maxPct);
      const span = Math.max(hi - lo, 4);
      const pad = span * 0.16;
      xScale = d3
        .scaleLinear()
        .domain([lo - pad, hi + pad])
        .range([PAD_L, W - PAD_R])
        .nice();
    } else {
      const minP = d3.min(allPoints, d => d.triggerPrice) ?? 0;
      const maxP = d3.max(allPoints, d => d.triggerPrice) ?? 100;
      const span = Math.max(maxP - minP, minP * 0.05 || 10);
      const pad = span * 0.14;
      xScale = d3
        .scaleLinear()
        .domain([Math.max(0, minP - pad), maxP + pad])
        .range([PAD_L, W - PAD_R])
        .nice();
    }

    const ticks = xScale.ticks(6);

    return {
      rows: displayRows,
      hasLtpMode,
      W,
      H,
      PAD_L,
      PAD_R,
      PAD_T,
      PAD_B,
      ROW_H,
      xScale,
      ticks,
    };
  }, [gttOrders]);

  const handleLadderPointEnter = (
    e: React.MouseEvent<SVGCircleElement>,
    point: LadderPoint
  ) => {
    const wrap = ladderWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;
    const clampedX = Math.max(12, Math.min(rawX + 12, rect.width - 210));
    const clampedY = Math.max(8, rawY - 12);
    setHoveredLadderPoint({ point, x: clampedX, y: clampedY });
  };

  return (
    <div className={embedded ? 'gtt-embedded' : 'glass-card'} style={{ position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: showForm || !embedded ? 'space-between' : 'flex-end', alignItems: 'center', marginBottom: '12px' }}>
        {!embedded && (
          <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Target size={20} className="text-accent-amber" />
            GTT Order Manager
          </h2>
        )}
        <div style={{ display: 'flex', gap: '10px', marginLeft: embedded ? 'auto' : undefined }}>
          <button className="btn-secondary" onClick={loadData} disabled={loading} aria-label="Refresh GTT orders" title="Refresh GTT orders">
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
          <button className="btn-primary" onClick={() => setShowForm(!showForm)}>
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Close Form' : 'New GTT'}
          </button>
        </div>
      </div>

      {toast && (
        <div style={{
          padding: '8px 12px',
          borderRadius: '4px',
          marginBottom: '16px',
          background: toast.type === 'success' ? 'var(--profit-green)' : 'var(--loss-red)',
          color: '#000',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontWeight: 600,
          fontSize: '13px'
        }}>
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {toast.msg}
        </div>
      )}

      {/* Summary Bar */}
      <div style={{ display: 'flex', gap: '24px', marginBottom: '20px', padding: '12px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Active</span>
          <span className="mono" style={{ fontSize: '18px', color: 'var(--profit-green)' }}>{activeCount}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Triggered</span>
          <span className="mono" style={{ fontSize: '18px', color: 'var(--accent-amber)' }}>{triggeredCount}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Cancelled</span>
          <span className="mono" style={{ fontSize: '18px', color: 'var(--loss-red)' }}>{cancelledCount}</span>
        </div>
      </div>

      {/* GTT Trigger Proximity Ladder (D3 scaleLinear) */}
      <div className="gtt-ladder-card">
        <div className="gtt-ladder-header">
          <div className="gtt-ladder-title">
            <Target size={15} className="text-accent-amber" />
            <span>GTT Trigger Proximity Ladder</span>
            <span className="gtt-ladder-badge mono">
              {ladderModel.hasLtpMode ? 'LTP-Relative (%)' : 'Trigger Price Spread'}
            </span>
          </div>
          <div className="gtt-ladder-legend">
            <span className="gtt-ladder-legend-item">
              <span className="gtt-ladder-dot gtt-ladder-dot--buy" />
              BUY
            </span>
            <span className="gtt-ladder-legend-item">
              <span className="gtt-ladder-dot gtt-ladder-dot--sell" />
              SELL
            </span>
            {ladderModel.hasLtpMode && (
              <span className="gtt-ladder-legend-item">
                <span className="gtt-ladder-dot gtt-ladder-dot--ltp" />
                LTP (0%)
              </span>
            )}
          </div>
        </div>

        {ladderModel.rows.length === 0 ? (
          <div className="gtt-ladder-empty">
            {loading && gttOrders.length === 0
              ? 'Loading GTT trigger proximity...'
              : gttOrders.length === 0
                ? 'No GTT orders available — place a GTT order to visualize trigger proximity.'
                : 'No active GTT triggers to plot on the proximity ladder.'}
          </div>
        ) : (
          <div
            className="gtt-ladder-svg-wrap"
            ref={ladderWrapRef}
            onMouseLeave={() => setHoveredLadderPoint(null)}
          >
            <svg
              className="gtt-ladder-svg"
              viewBox={`0 0 ${ladderModel.W} ${ladderModel.H}`}
              role="img"
              aria-label="GTT Trigger Proximity Ladder"
            >
              {/* Vertical grid ticks */}
              {ladderModel.ticks.map((t, i) => {
                const tx = ladderModel.xScale(t);
                const label = ladderModel.hasLtpMode
                  ? `${t > 0 ? '+' : ''}${t.toFixed(1)}%`
                  : `₹${t.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
                return (
                  <g key={`tick-${i}`}>
                    <line
                      x1={tx}
                      y1={ladderModel.PAD_T}
                      x2={tx}
                      y2={ladderModel.H - ladderModel.PAD_B}
                      stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                      strokeDasharray="2,3"
                    />
                    <text
                      x={tx}
                      y={ladderModel.H - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono, monospace)"
                      fill="var(--text-muted, #94a3b8)"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* LTP 0% Reference Line */}
              {ladderModel.hasLtpMode && (
                <g>
                  <line
                    x1={ladderModel.xScale(0)}
                    y1={ladderModel.PAD_T - 4}
                    x2={ladderModel.xScale(0)}
                    y2={ladderModel.H - ladderModel.PAD_B}
                    stroke="var(--accent-cyan, #38bdf8)"
                    strokeWidth={1.5}
                    strokeDasharray="4,3"
                  />
                  <text
                    x={ladderModel.xScale(0)}
                    y={ladderModel.PAD_T - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={700}
                    fontFamily="var(--font-mono, monospace)"
                    fill="var(--accent-cyan, #38bdf8)"
                  >
                    LTP 0%
                  </text>
                </g>
              )}

              {/* Active GTT Rows */}
              {ladderModel.rows.map((row, rowIdx) => {
                const cy = ladderModel.PAD_T + rowIdx * ladderModel.ROW_H + ladderModel.ROW_H / 2;
                const zeroX = ladderModel.hasLtpMode ? ladderModel.xScale(0) : null;

                return (
                  <g key={`row-${row.id}-${rowIdx}`}>
                    {/* Row Track */}
                    <line
                      x1={ladderModel.PAD_L}
                      y1={cy}
                      x2={ladderModel.W - ladderModel.PAD_R}
                      y2={cy}
                      stroke="var(--border-subtle, rgba(255,255,255,0.08))"
                      strokeWidth={1}
                    />

                    {/* Symbol Label */}
                    <text
                      x={ladderModel.PAD_L - 12}
                      y={cy + 4}
                      textAnchor="end"
                      fontSize="11.5"
                      fontWeight={600}
                      fontFamily="var(--font-mono, monospace)"
                      fill="var(--text-primary, #f8fafc)"
                    >
                      {row.symbol.length > 13 ? `${row.symbol.slice(0, 12)}…` : row.symbol}
                    </text>

                    {/* OCO Two-Leg Connector */}
                    {row.points.length === 2 && (
                      <line
                        x1={ladderModel.xScale(
                          ladderModel.hasLtpMode
                            ? (row.points[0].pctDistance as number)
                            : row.points[0].triggerPrice
                        )}
                        y1={cy}
                        x2={ladderModel.xScale(
                          ladderModel.hasLtpMode
                            ? (row.points[1].pctDistance as number)
                            : row.points[1].triggerPrice
                        )}
                        y2={cy}
                        stroke="var(--accent-amber, #f59e0b)"
                        strokeWidth={3}
                        strokeOpacity={0.35}
                        strokeLinecap="round"
                      />
                    )}

                    {/* Single-Leg Stem from LTP */}
                    {row.points.length === 1 && zeroX !== null && (
                      <line
                        x1={zeroX}
                        y1={cy}
                        x2={ladderModel.xScale(row.points[0].pctDistance as number)}
                        y2={cy}
                        stroke={
                          row.points[0].side === 'BUY'
                            ? 'var(--profit-green, #10b981)'
                            : row.points[0].side === 'SELL'
                              ? 'var(--loss-red, #ef4444)'
                              : 'var(--accent-amber, #f59e0b)'
                        }
                        strokeWidth={2}
                        strokeOpacity={0.55}
                      />
                    )}

                    {/* Trigger Nodes */}
                    {row.points.map(pt => {
                      const val = ladderModel.hasLtpMode
                        ? (pt.pctDistance as number)
                        : pt.triggerPrice;
                      const cx = ladderModel.xScale(val);
                      const isHovered = hoveredLadderPoint?.point.id === pt.id;
                      const fill =
                        pt.side === 'BUY'
                          ? 'var(--profit-green, #10b981)'
                          : pt.side === 'SELL'
                            ? 'var(--loss-red, #ef4444)'
                            : 'var(--accent-amber, #f59e0b)';

                      return (
                        <g key={pt.id}>
                          <circle
                            className="gtt-ladder-node"
                            cx={cx}
                            cy={cy}
                            r={isHovered ? 8 : 5.5}
                            fill={fill}
                            stroke="var(--bg-surface, #0f172a)"
                            strokeWidth={2}
                            onMouseEnter={e => handleLadderPointEnter(e, pt)}
                            onMouseMove={e => handleLadderPointEnter(e, pt)}
                          />
                          <text
                            x={cx}
                            y={cy - 9}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontFamily="var(--font-mono, monospace)"
                            fill="var(--text-secondary, #cbd5e1)"
                          >
                            {pt.triggerPrice.toFixed(2)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>

            {hoveredLadderPoint && (
              <div
                className="gtt-ladder-tooltip"
                style={{ left: hoveredLadderPoint.x, top: hoveredLadderPoint.y }}
              >
                <div className="gtt-ladder-tooltip-head">
                  <span className="mono">
                    {hoveredLadderPoint.point.symbol}
                    {hoveredLadderPoint.point.exchange
                      ? ` · ${hoveredLadderPoint.point.exchange}`
                      : ''}
                  </span>
                  <span
                    className="mono"
                    style={{
                      fontSize: '10px',
                      color:
                        hoveredLadderPoint.point.side === 'BUY'
                          ? 'var(--profit-green)'
                          : hoveredLadderPoint.point.side === 'SELL'
                            ? 'var(--loss-red)'
                            : 'var(--accent-amber)',
                    }}
                  >
                    {hoveredLadderPoint.point.side || hoveredLadderPoint.point.legLabel}
                  </span>
                </div>
                <div className="gtt-ladder-tooltip-row">
                  <span className="gtt-ladder-tooltip-label">Trigger Price</span>
                  <span className="mono">
                    ₹{hoveredLadderPoint.point.triggerPrice.toFixed(2)}
                  </span>
                </div>
                <div className="gtt-ladder-tooltip-row">
                  <span className="gtt-ladder-tooltip-label">Limit Price</span>
                  <span className="mono">
                    {hoveredLadderPoint.point.orderType === 'MARKET'
                      ? 'MARKET'
                      : hoveredLadderPoint.point.limitPrice !== null
                        ? `₹${hoveredLadderPoint.point.limitPrice.toFixed(2)}`
                        : '—'}
                  </span>
                </div>
                <div className="gtt-ladder-tooltip-row">
                  <span className="gtt-ladder-tooltip-label">% from LTP</span>
                  <span
                    className="mono"
                    style={{
                      color:
                        hoveredLadderPoint.point.pctDistance === null
                          ? 'var(--text-muted)'
                          : hoveredLadderPoint.point.pctDistance >= 0
                            ? 'var(--profit-green)'
                            : 'var(--loss-red)',
                    }}
                  >
                    {hoveredLadderPoint.point.pctDistance !== null
                      ? `${hoveredLadderPoint.point.pctDistance >= 0 ? '+' : ''}${hoveredLadderPoint.point.pctDistance.toFixed(2)}%`
                      : 'N/A'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {showForm && (
        <div style={{
          padding: '16px',
          background: 'rgba(30, 35, 45, 0.8)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '8px',
          marginBottom: '20px'
        }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '15px' }}>Place New GTT Order</h3>
          <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            
            <div className="form-group">
              <label>Account</label>
              <select value={accountId} onChange={e => setAccountId(e.target.value)} className="form-control" required>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.label} ({a.broker})</option>)}
              </select>
            </div>

            <div className="form-group">
              <label>Symbol</label>
              <input type="text" value={symbol} onChange={e => setSymbol(e.target.value)} className="form-control mono" placeholder="e.g. RELIANCE" required />
            </div>

            <div className="form-group">
              <label>Exchange</label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input type="radio" name="exchange" checked={exchange === 'NSE'} onChange={() => setExchange('NSE')} /> NSE
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input type="radio" name="exchange" checked={exchange === 'BSE'} onChange={() => setExchange('BSE')} /> BSE
                </label>
              </div>
            </div>

            <div className="form-group">
              <label>Trigger Type</label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input type="radio" name="triggerType" checked={triggerType === 'single'} onChange={() => setTriggerType('single')} /> Single
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <input type="radio" name="triggerType" checked={triggerType === 'two-leg'} onChange={() => setTriggerType('two-leg')} /> Two-Leg (OCO)
                </label>
              </div>
            </div>

            <div className="form-group">
              <label>Last Price</label>
              <input type="number" step="0.05" value={lastPrice} onChange={e => setLastPrice(parseFloat(e.target.value))} className="form-control mono" required />
            </div>

            <div className="form-group">
              <label>{triggerType === 'single' ? 'Trigger Price' : 'Stop-Loss Trigger'}</label>
              <input type="number" step="0.05" value={triggerPrice1} onChange={e => setTriggerPrice1(parseFloat(e.target.value))} className="form-control mono" required />
            </div>

            {triggerType === 'two-leg' && (
              <div className="form-group">
                <label>Target Trigger</label>
                <input type="number" step="0.05" value={triggerPrice2} onChange={e => setTriggerPrice2(parseFloat(e.target.value))} className="form-control mono" required />
              </div>
            )}

            <div className="form-group">
              <label>Side</label>
              <select value={txType} onChange={e => setTxType(e.target.value as any)} className="form-control">
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>
            </div>

            <div className="form-group">
              <label>Quantity</label>
              <input type="number" min="1" value={quantity} onChange={e => setQuantity(parseInt(e.target.value))} className="form-control mono" required />
            </div>

            <div className="form-group">
              <label>Product</label>
              <select value={product} onChange={e => setProduct(e.target.value)} className="form-control">
                <option value="CNC">CNC</option>
                <option value="NRML">NRML</option>
                <option value="MIS">MIS</option>
              </select>
            </div>
            
            <div className="form-group">
              <label>Order Type</label>
              <select value={orderType} onChange={e => setOrderType(e.target.value)} className="form-control">
                <option value="LIMIT">LIMIT</option>
                <option value="MARKET">MARKET</option>
              </select>
            </div>

            <div className="form-group">
              <label>Order Price {orderType === 'MARKET' ? '(Ignored)' : ''}</label>
              <input type="number" step="0.05" value={price} onChange={e => setPrice(parseFloat(e.target.value))} className="form-control mono" disabled={orderType === 'MARKET'} />
            </div>

            {/* Advanced Kite Features: Trailing Stop & Vault Replication */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '20px', flexWrap: 'wrap', background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '8px', border: '1px solid var(--glass-border-bright)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                <input 
                  type="checkbox" 
                  checked={enableTrailing} 
                  onChange={e => setEnableTrailing(e.target.checked)} 
                />
                <TrendingUp size={14} color="var(--profit-green)" />
                <span>Auto-Trailing Stop (% below peak high)</span>
              </label>

              {enableTrailing && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Trail:</span>
                  <input 
                    type="number" 
                    step="0.5" 
                    min="0.5" 
                    max="20" 
                    value={trailPct} 
                    onChange={e => setTrailPct(parseFloat(e.target.value))} 
                    className="form-control mono" 
                    style={{ width: '80px', padding: '4px 8px', fontSize: '12px' }} 
                  />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>%</span>
                </div>
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)', marginLeft: 'auto' }}>
                <input 
                  type="checkbox" 
                  checked={replicateAcrossVaults} 
                  onChange={e => setReplicateAcrossVaults(e.target.checked)} 
                />
                <Layers size={14} color="var(--accent-cyan)" />
                <span>Replicate Across All Connected Vaults</span>
              </label>
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Submitting...' : (replicateAcrossVaults ? 'Replicate Across Vaults' : 'Place GTT Order')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Orders Table */}
      <div style={{ overflowX: 'auto' }}>
        <table className="standard-table" style={{ minWidth: '850px' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Symbol</th>
              <th>Type</th>
              <th>Trigger Price</th>
              <th>Last Price</th>
              <th>Side</th>
              <th>Qty</th>
              <th>Protection</th>
              <th>Status</th>
              <th>Account</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && gttOrders.length === 0 ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', padding: '20px' }}>Loading...</td></tr>
            ) : gttOrders.length === 0 ? (
              <tr><td colSpan={11} style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>No GTT orders found</td></tr>
            ) : (
              gttPagination.paginatedItems.map((gtt, idx) => {
                const order = gtt.orders?.[0] || {};
                const t1 = gtt.trigger_values?.[0];
                const t2 = gtt.trigger_values?.[1];
                const trRule = trailingRules[gtt.trigger_id];
                let badgeClass = 'badge-secondary';
                if (gtt.status === 'active') badgeClass = 'badge-success';
                else if (gtt.status === 'triggered') badgeClass = 'badge-warning';
                else if (gtt.status === 'cancelled') badgeClass = 'badge-danger';
                
                const sideClass = order.transaction_type === 'BUY' ? 'badge-success' : 'badge-danger';

                return (
                  <tr key={gtt.trigger_id || idx} className="gtt-order-row">
                    <td className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{gtt.trigger_id}</td>
                    <td>
                      <strong className="mono" style={{ color: 'var(--text-primary)' }}>{gtt.symbol || gtt.tradingsymbol}</strong>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{gtt.exchange}</div>
                    </td>
                    <td>
                      <span className="badge" style={{ background: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>{gtt.trigger_type}</span>
                    </td>
                    <td className="mono">
                      {gtt.trigger_type === 'single' ? t1 : `${t1} / ${t2}`}
                    </td>
                    <td className="mono">{gtt.last_price}</td>
                    <td>
                      <span className={`badge ${sideClass}`} style={{ fontSize: '10px' }}>{order.transaction_type}</span>
                    </td>
                    <td className="mono">{order.quantity}</td>
                    <td>
                      {trRule ? (
                        <span className="mono" style={{ fontSize: '10.5px', background: 'rgba(16,185,129,0.12)', color: 'var(--profit-green)', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                          Trail: {trRule.trail_pct}%
                        </span>
                      ) : (
                        <span className="mono" style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Fixed</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${badgeClass}`} style={{ fontSize: '10px' }}>{gtt.status}</span>
                    </td>
                    <td className="mono" style={{ fontSize: '11px' }}>
                      {(() => {
                        const foundAcc = accounts.find(a => a.id === gtt.account_id || a.userId === gtt.account_id);
                        const bkr = foundAcc?.broker || (String(gtt.account_id).toLowerCase().includes('upstox') ? 'upstox' : 'zerodha');
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <AccountAvatar account={foundAcc} label={foundAcc?.label || gtt.account_id} broker={bkr} size={20} />
                            <span>{foundAcc?.label || gtt.account_id}</span>
                          </div>
                        );
                      })()}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn-secondary" style={{ padding: '4px 8px' }} title="Edit (Disabled in UI for now)">
                          <Edit3 size={14} />
                        </button>
                        <button className="btn-secondary" style={{ padding: '4px 8px', color: 'var(--loss-red)' }} onClick={() => handleDelete(gtt.trigger_id, gtt.account_id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        {gttOrders.length > 0 && (
          <TablePagination
            currentPage={gttPagination.currentPage}
            totalItems={gttPagination.totalItems}
            pageSize={gttPagination.pageSize}
            onPageChange={gttPagination.setCurrentPage}
            onPageSizeChange={gttPagination.setPageSize}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>
    </div>
  );
}
