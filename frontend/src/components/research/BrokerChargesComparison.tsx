import { useState, useEffect } from 'react';
import { 
  Calculator, Award, ShieldCheck, RefreshCw
} from 'lucide-react';
import { 
  calculateBrokerCharges, BrokerChargesComparisonResponse, BrokerCostDetail 
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './BrokerChargesComparison.css';

interface BrokerChargesComparisonProps {
  initialSegment?: 'delivery' | 'intraday' | 'futures' | 'options';
  initialBuyPrice?: number;
  initialSellPrice?: number;
  initialQty?: number;
}

export function BrokerChargesComparison({
  initialSegment = 'delivery',
  initialBuyPrice = 1000.0,
  initialSellPrice = 1050.0,
  initialQty = 100,
}: BrokerChargesComparisonProps) {
  const [segment, setSegment] = useState<'delivery' | 'intraday' | 'futures' | 'options'>(initialSegment);
  const [buyPrice, setBuyPrice] = useState<number>(initialBuyPrice);
  const [sellPrice, setSellPrice] = useState<number>(initialSellPrice);
  const [qty, setQty] = useState<number>(initialQty);

  const [data, setData] = useState<BrokerChargesComparisonResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const updateCalculations = async () => {
    if (buyPrice <= 0 || sellPrice <= 0 || qty <= 0) return;
    setLoading(true);
    try {
      const res = await calculateBrokerCharges({
        segment,
        buy_price: buyPrice,
        sell_price: sellPrice,
        qty: qty,
      });
      setData(res);
    } catch (err) {
      console.error('Failed to calculate broker charges:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    updateCalculations();
  }, [segment, buyPrice, sellPrice, qty]);

  const brokersList: BrokerCostDetail[] = data && data.brokers ? Object.values(data.brokers) : [];

  return (
    <div className="broker-charges-container">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="broker-charges-header">
        <div className="broker-charges-title-group">
          <div className="broker-badge-pill">
            <Calculator size={14} />
            <span>DALAL STREET 2026 STATUTORY CHARGES</span>
            {loading && <RefreshCw size={12} className="spin text-cyan" />}
          </div>
          <h2 className="broker-title">5-Broker Fee &amp; Breakeven Comparator</h2>
          <p className="broker-subtitle">
            April 2026 STT Schedules · Zerodha vs Groww vs Angel One vs Upstox vs Dhan · Exact Tick Breakeven
          </p>
        </div>

        <div className="broker-stt-notice">
          <ShieldCheck size={16} />
          <span>
            {segment === 'futures' && 'Futures STT: 0.02% on Sell Turnover (Budget Schedule)'}
            {segment === 'options' && 'Options STT: 0.1% on Sell Premium Turnover'}
            {segment === 'delivery' && 'Delivery STT: 0.1% on Buy & Sell + DP Charges on Sell'}
            {segment === 'intraday' && 'Intraday STT: 0.025% on Sell Side Only'}
          </span>
        </div>
      </div>

      {/* ── Input Dock ──────────────────────────────────────────────── */}
      <div className="broker-calculator-dock">
        <div className="broker-segment-pills" role="tablist">
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'delivery' ? 'active' : ''}`}
            onClick={() => setSegment('delivery')}
          >
            Delivery (CNC)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'intraday' ? 'active' : ''}`}
            onClick={() => setSegment('intraday')}
          >
            Intraday (MIS)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'futures' ? 'active' : ''}`}
            onClick={() => setSegment('futures')}
          >
            Futures (F&amp;O)
          </button>
          <button
            type="button"
            className={`broker-segment-btn ${segment === 'options' ? 'active' : ''}`}
            onClick={() => setSegment('options')}
          >
            Options (F&amp;O)
          </button>
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Buy Price (₹)</label>
          <input
            type="number"
            step="0.05"
            min="0.05"
            className="broker-input-field"
            value={buyPrice}
            onChange={(e) => setBuyPrice(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Sell Price (₹)</label>
          <input
            type="number"
            step="0.05"
            min="0.05"
            className="broker-input-field"
            value={sellPrice}
            onChange={(e) => setSellPrice(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="broker-input-group">
          <label className="broker-input-label">Quantity / Shares</label>
          <input
            type="number"
            step="1"
            min="1"
            className="broker-input-field"
            value={qty}
            onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
          />
        </div>
      </div>

      {/* ── Broker Comparison Cards ─────────────────────────────────── */}
      {loading && brokersList.length === 0 ? (
        <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
          Calculating statutory charges and brokerage across connected brokers…
        </div>
      ) : (
      <div className="broker-cards-grid">
        {brokersList.map((b) => {
          const isCheapest = data?.cheapest_broker === b.broker_id;
          return (
            <div key={b.broker_id} className={`broker-card ${isCheapest ? 'is-cheapest' : ''}`}>
              {isCheapest && (
                <div className="broker-best-badge">
                  <Award size={10} style={{ display: 'inline', marginRight: 4 }} />
                  BEST VALUE
                </div>
              )}

              <div className="broker-card-top">
                <span className="broker-name">{b.broker_name}</span>
                <div className="broker-net-pnl">
                  <span className="broker-pnl-label">Net P&amp;L</span>
                  <span className={`broker-pnl-val font-mono ${b.net_pnl >= 0 ? 'text-emerald' : 'text-rose'}`}>
                    {b.net_pnl >= 0 ? `+${formatCurrency(b.net_pnl)}` : formatCurrency(b.net_pnl)}
                  </span>
                </div>
              </div>

              {/* Breakeven points badge */}
              <div className="broker-breakeven-banner font-mono">
                <span className="broker-breakeven-label">Tick Breakeven:</span>
                <span className="broker-breakeven-val">+{b.breakeven_points.toFixed(2)} pts</span>
              </div>

              {/* Itemized Fee Breakdown */}
              <div className="broker-breakdown-table">
                <div className="broker-breakdown-row">
                  <span>Brokerage</span>
                  <span>{formatCurrency(b.brokerage)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>STT (April 2026)</span>
                  <span className="text-cyan">{formatCurrency(b.stt)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>Exchange Charges</span>
                  <span>{formatCurrency(b.exchange_charges)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>Stamp Duty</span>
                  <span>{formatCurrency(b.stamp_duty)}</span>
                </div>
                <div className="broker-breakdown-row">
                  <span>SEBI Turnover Fee</span>
                  <span>{formatCurrency(b.sebi_charges)}</span>
                </div>
                {b.dp_charges > 0 && (
                  <div className="broker-breakdown-row">
                    <span>DP Charges + GST</span>
                    <span>{formatCurrency(b.dp_charges)}</span>
                  </div>
                )}
                <div className="broker-breakdown-row">
                  <span>GST (18%)</span>
                  <span>{formatCurrency(b.gst)}</span>
                </div>

                <div className="broker-breakdown-divider" />

                <div className="broker-breakdown-row" style={{ fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-main)' }}>Total Charges</span>
                  <span className="text-amber">{formatCurrency(b.total_charges)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
