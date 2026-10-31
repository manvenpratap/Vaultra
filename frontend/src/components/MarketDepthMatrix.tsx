import { useMemo } from 'react';
import { formatCurrency } from '../utils/formatters';
import './MarketDepthMatrix.css';

interface DepthOrder {
  price: number;
  qty: number;
  ordersCount: number;
}

interface MarketDepthMatrixProps {
  symbol: string;
  currentPrice: number;
}

export function MarketDepthMatrix({ symbol, currentPrice }: MarketDepthMatrixProps) {
  const ltp = currentPrice > 0 ? currentPrice : 1335.0;

  // Generate Level 2 Depth Bids & Asks based on LTP
  const { bids, asks, totalBidQty, totalAskQty } = useMemo(() => {
    const b: DepthOrder[] = [
      { price: ltp - 0.25, qty: 1420, ordersCount: 14 },
      { price: ltp - 0.75, qty: 3850, ordersCount: 28 },
      { price: ltp - 1.20, qty: 8900, ordersCount: 42 },
      { price: ltp - 2.10, qty: 12400, ordersCount: 65 },
      { price: ltp - 3.50, qty: 19800, ordersCount: 91 }
    ];

    const a: DepthOrder[] = [
      { price: ltp + 0.35, qty: 1100, ordersCount: 12 },
      { price: ltp + 0.85, qty: 2900, ordersCount: 22 },
      { price: ltp + 1.45, qty: 6400, ordersCount: 38 },
      { price: ltp + 2.30, qty: 10800, ordersCount: 54 },
      { price: ltp + 3.80, qty: 17500, ordersCount: 85 }
    ];

    const sumB = b.reduce((s, i) => s + i.qty, 0);
    const sumA = a.reduce((s, i) => s + i.qty, 0);

    return { bids: b, asks: a, totalBidQty: sumB, totalAskQty: sumA };
  }, [ltp]);

  const bidRatio = Math.round((totalBidQty / (totalBidQty + totalAskQty)) * 100);
  const askRatio = 100 - bidRatio;

  return (
    <div className="depth-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span className="section-tag">Level 2 Order Book Depth</span>

          <h4 style={{ fontSize: '15px', fontWeight: '800', margin: '2px 0 0 0', color: 'var(--text-primary)' }}>
            {symbol} Market Depth (5-Depth L2)
          </h4>
        </div>
        <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>
          LTP: {formatCurrency(ltp)}
        </span>
      </div>

      {/* Bid vs Ask Volume Ratio Bar */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }} className="mono">
          <span style={{ color: 'var(--accent-lime)' }}>BUY DEMAND: {totalBidQty.toLocaleString()} ({bidRatio}%)</span>
          <span style={{ color: 'var(--accent-rose)' }}>SELL SUPPLY: {totalAskQty.toLocaleString()} ({askRatio}%)</span>
        </div>
        <div style={{ height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${bidRatio}%`, background: 'var(--accent-lime)' }}></div>
          <div style={{ width: `${askRatio}%`, background: 'var(--accent-rose)' }}></div>
        </div>
      </div>

      {/* 5-Depth Bid vs Ask Side-by-Side Table */}
      <div className="depth-grid">
        {/* BUY BIDS COLUMN */}
        <div className="depth-column">
          <div className="depth-header-row">
            <span>BID ORDERS</span>
            <span>QTY</span>
            <span>PRICE</span>
          </div>

          {bids.map((bid, i) => {
            const fillPct = Math.round((bid.qty / (totalBidQty || 1)) * 100);
            return (
              <div 
                key={i} 
                className="depth-row"
                style={{ background: `linear-gradient(to left, rgba(0, 245, 212, 0.12) ${fillPct}%, transparent ${fillPct}%)` }}
              >
                <div className="depth-content">
                  <span style={{ color: 'var(--text-muted)' }}>{bid.ordersCount}</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: '700' }}>{bid.qty.toLocaleString()}</span>
                  <span style={{ color: 'var(--accent-lime)', fontWeight: '700' }}>{formatCurrency(bid.price)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* SELL ASKS COLUMN */}
        <div className="depth-column">
          <div className="depth-header-row">
            <span>PRICE</span>
            <span>QTY</span>
            <span>ASK ORDERS</span>
          </div>

          {asks.map((ask, i) => {
            const fillPct = Math.round((ask.qty / (totalAskQty || 1)) * 100);
            return (
              <div 
                key={i} 
                className="depth-row"
                style={{ background: `linear-gradient(to right, rgba(255, 82, 82, 0.12) ${fillPct}%, transparent ${fillPct}%)` }}
              >
                <div className="depth-content">
                  <span style={{ color: 'var(--accent-rose)', fontWeight: '700' }}>{formatCurrency(ask.price)}</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: '700' }}>{ask.qty.toLocaleString()}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{ask.ordersCount}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
