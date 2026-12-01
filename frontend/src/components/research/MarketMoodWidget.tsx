import { useState, useEffect, useCallback, useRef } from 'react';
import anime from 'animejs';
import { 
  RefreshCw, AlertCircle, BarChart2
} from 'lucide-react';
import { fetchMarketMood, fetchDeliveryAccumulation, fetchFIIDIIFlow } from '../../utils/api';
import { useAnimatedCounter } from '../../hooks/useAnimatedCounter';
import { formatCurrency } from '../../utils/formatters';
import './MarketMoodWidget.css';

export function MarketMoodWidget() {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [moodData, setMoodData] = useState<any>(null);
  const [deliveryData, setDeliveryData] = useState<any>(null);
  const [fiiDiiData, setFiiDiiData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState<boolean>(false);
  const hasDataRef = useRef<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [moodRes, delivRes, fiiRes] = await Promise.all([
        fetchMarketMood(),
        fetchDeliveryAccumulation(),
        fetchFIIDIIFlow()
      ]);
      if (moodRes && moodRes.breadth && Array.isArray(moodRes.indices)) {
        hasDataRef.current = true;
        setMoodData(moodRes);
      } else if (!hasDataRef.current) {
        setError('Macro market mood telemetry timed out. Retry to resync.');
      }
      if (delivRes) setDeliveryData(delivRes);
      if (fiiRes) setFiiDiiData(fiiRes);
    } catch (err: any) {
      if (!hasDataRef.current) {
        setError(err?.message || 'Failed to load market mood data');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 45000);
    return () => clearInterval(interval);
  }, [loadData]);

  useEffect(() => {
    if (!cardRef.current || !moodData) return;
    const targets = cardRef.current.querySelectorAll('.benchmark-chip, .fii-metric-item, .fii-visual-fill');
    if (targets.length === 0) return;
    anime.remove(targets);
    anime({
      targets,
      translateY: [8, 0],
      opacity: [0, 1],
      delay: anime.stagger(30),
      duration: 420,
      easing: 'easeOutCubic',
    });
  }, [moodData, fiiDiiData]);

  const score = Number(moodData?.market_mood_score ?? 50);
  const animScore = useAnimatedCounter(score, 750);

  if (loading && !moodData) {
    return (
      <div className="market-mood-loading">
        <RefreshCw size={18} className="spinning" />
        <span>Synthesizing macro market mood &amp; breadth radar...</span>
      </div>
    );
  }

  if (error || !moodData) {
    return (
      <div className="market-mood-error">
        <AlertCircle size={14} />
        <span>{error || 'Macro market mood telemetry unavailable.'}</span>
        <button onClick={loadData} className="market-mood-refresh-btn" title="Retry">
          <RefreshCw size={12} />
        </button>
      </div>
    );
  }

  const displayScore = Math.round(animScore);
  const isGreed = animScore >= 50;
  const sentiment = (moodData.sentiment || 'NEUTRAL').replace(/_/g, ' ');

  return (
    <div ref={cardRef} className="market-mood-card" data-widget-copy="market-mood-radar" data-widget-label="Market Mood & Breadth">
      <div className="market-mood-header">
        <div className="market-mood-title-group">
          <span className="market-mood-badge">MACRO RISK RADAR</span>
          <h3 className="market-mood-title">Market Mood &amp; Breadth</h3>
        </div>
        <div className="market-mood-actions">
          <button 
            className="market-delivery-btn"
            onClick={() => setShowDeliveryModal(true)}
            title="Inspect Institutional Delivery Accumulation"
          >
            <BarChart2 size={13} />
            <span>Delivery Radar</span>
          </button>
          <button onClick={loadData} disabled={loading} className="market-mood-refresh-btn" title="Refresh Feed">
            <RefreshCw size={12} className={loading ? 'spinning' : ''} />
          </button>
        </div>
      </div>

      {/* Main Radar Layout */}
      <div className="market-mood-body">
        {/* Left: Gauge & Sentiment */}
        <div className="mood-gauge-box">
          <div className="mood-gauge-svg-wrap">
            <svg viewBox="0 0 120 68" className="mood-speedometer-svg">
              <defs>
                <linearGradient id="moodArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <filter id="needleGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="0" stdDeviation="2" floodColor="#06b6d4" />
                </filter>
              </defs>
              {/* Background Track */}
              <path
                d="M 15 62 A 45 45 0 0 1 105 62"
                fill="none"
                stroke="color-mix(in srgb, var(--text-primary) 12%, transparent)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {/* Colored Gradient Arc */}
              <path
                d="M 15 62 A 45 45 0 0 1 105 62"
                fill="none"
                stroke="url(#moodArcGrad)"
                strokeWidth="8"
                strokeDasharray="141.4"
                strokeDashoffset={141.4 - (animScore / 100) * 141.4}
                strokeLinecap="round"
                style={{ transition: 'stroke-dashoffset 0.1s linear' }}
              />
              {/* Gauge Scale Ticks */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const rad = Math.PI * (1 - tick / 100);
                const x1 = 60 + 36 * Math.cos(rad);
                const y1 = 62 - 36 * Math.sin(rad);
                const x2 = 60 + 39 * Math.cos(rad);
                const y2 = 62 - 39 * Math.sin(rad);
                return (
                  <line
                    key={tick}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--text-muted, #64748b)"
                    strokeWidth="1.2"
                    strokeOpacity="0.55"
                  />
                );
              })}
              {/* Needle */}
              {(() => {
                const rad = Math.PI * (1 - animScore / 100);
                const nx = 60 + 36 * Math.cos(rad);
                const ny = 62 - 36 * Math.sin(rad);
                return (
                  <g>
                    <line
                      x1="60"
                      y1="62"
                      x2={nx}
                      y2={ny}
                      stroke="var(--text-primary, #f8fafc)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      filter="url(#needleGlow)"
                    />
                    <circle cx="60" cy="62" r="4" fill="var(--accent-cyan, #06b6d4)" />
                  </g>
                );
              })()}
            </svg>
            <div className={`mood-score-number font-mono ${isGreed ? 'text-emerald' : 'text-rose'}`}>
              {displayScore}
            </div>
          </div>
          <div className="mood-sentiment-text">
            <span className={`sentiment-label font-bold ${isGreed ? 'text-emerald' : 'text-rose'}`}>
              {sentiment}
            </span>
            <span className="volatility-regime text-muted">
              {moodData.volatility_regime.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        {/* Right: Breadth & Advance/Decline Ratio */}
        <div className="mood-breadth-box">
          <div className="breadth-header">
            <span className="breadth-label">MARKET BREADTH (NSE CASH)</span>
            <span className="ad-ratio font-mono font-bold">
              A/D: {moodData.breadth.advance_decline_ratio}
            </span>
          </div>
          <div className="breadth-bar-container">
            <div 
              className="breadth-adv-bar" 
              style={{ width: `${moodData.breadth.advances_pct}%` }}
              title={`Advances: ${moodData.breadth.advances}`}
            />
            <div 
              className="breadth-dec-bar" 
              style={{ width: `${100 - moodData.breadth.advances_pct}%` }}
              title={`Declines: ${moodData.breadth.declines}`}
            />
          </div>
          <div className="breadth-counts">
            <span className="text-emerald font-mono">Advances: {moodData.breadth.advances}</span>
            <span className="text-muted font-mono">Unchanged: {moodData.breadth.unchanged}</span>
            <span className="text-rose font-mono">Declines: {moodData.breadth.declines}</span>
          </div>
        </div>
      </div>

      {/* Benchmarks Tickers Row */}
      <div className="mood-benchmarks-row">
        {moodData.indices.map((idx: any) => {
          const isUp = idx.change >= 0;
          return (
            <div key={idx.name} className="benchmark-chip">
              <span className="bench-name">{idx.name}</span>
              <span className="bench-ltp font-mono">{formatCurrency(idx.ltp)}</span>
              <span className={`bench-chg font-mono ${isUp ? 'text-emerald' : 'text-rose'}`}>
                {isUp ? `+${idx.change_pct}%` : `${idx.change_pct}%`}
              </span>
            </div>
          );
        })}
      </div>

      {/* FII / DII Institutional Net Flow Radar */}
      {fiiDiiData && (
        <div className="fii-dii-card-section">
          <div className="fii-dii-header">
            <div className="fii-dii-title-group">
              <span className="market-mood-badge">
                {fiiDiiData.source === 'upstox_exchange_feed' ? 'OFFICIAL EXCHANGE FEED' : 'INSTITUTIONAL CAPITAL FLOW'}
              </span>
              <h4 className="fii-dii-title">FII &amp; DII Net Positioning</h4>
            </div>
            <span className="fii-dii-regime-pill">
              {fiiDiiData.regime.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="fii-dii-metrics-row">
            <div className="fii-metric-item">
              <span className="fii-label">FII CASH (TODAY)</span>
              <span className={`fii-val font-mono ${fiiDiiData.today_fii_net_cr >= 0 ? 'text-emerald' : 'text-rose'}`}>
                {fiiDiiData.today_fii_net_cr >= 0 ? `+₹${fiiDiiData.today_fii_net_cr.toLocaleString()} Cr` : `-₹${Math.abs(fiiDiiData.today_fii_net_cr).toLocaleString()} Cr`}
              </span>
            </div>

            <div className="fii-metric-item">
              <span className="fii-label">DII CASH (TODAY)</span>
              <span className={`fii-val font-mono ${fiiDiiData.today_dii_net_cr >= 0 ? 'text-emerald' : 'text-rose'}`}>
                {fiiDiiData.today_dii_net_cr >= 0 ? `+₹${fiiDiiData.today_dii_net_cr.toLocaleString()} Cr` : `-₹${Math.abs(fiiDiiData.today_dii_net_cr).toLocaleString()} Cr`}
              </span>
            </div>

            <div className="fii-metric-item">
              <span className="fii-label">NET COMPOSITE</span>
              <span className={`fii-val font-mono ${fiiDiiData.today_net_total_cr >= 0 ? 'text-emerald' : 'text-rose'}`}>
                {fiiDiiData.today_net_total_cr >= 0 ? `+₹${fiiDiiData.today_net_total_cr.toLocaleString()} Cr` : `-₹${Math.abs(fiiDiiData.today_net_total_cr).toLocaleString()} Cr`}
              </span>
            </div>

            <div className="fii-metric-item futures">
              <span className="fii-label">INDEX FUTURES RATIO</span>
              <div className="fii-futures-bar-wrap">
                <div 
                  className="fii-futures-long-bar" 
                  style={{ width: `${fiiDiiData.fii_index_futures.long_pct}%` }}
                  title={`Long: ${fiiDiiData.fii_index_futures.long_pct}%`}
                />
                <div 
                  className="fii-futures-short-bar" 
                  style={{ width: `${fiiDiiData.fii_index_futures.short_pct}%` }}
                  title={`Short: ${fiiDiiData.fii_index_futures.short_pct}%`}
                />
              </div>
              <span className="fii-futures-sub font-mono">
                {fiiDiiData.fii_index_futures.long_pct}% L / {fiiDiiData.fii_index_futures.short_pct}% S
                {fiiDiiData.fii_index_futures.total_open_contracts ? ` (${(fiiDiiData.fii_index_futures.total_open_contracts).toLocaleString('en-IN')} ct)` : ''}
              </span>
            </div>
          </div>

          {(() => {
            const fiiAbs = Math.abs(Number(fiiDiiData.today_fii_net_cr || 0));
            const diiAbs = Math.abs(Number(fiiDiiData.today_dii_net_cr || 0));
            const maxAbs = Math.max(1, fiiAbs, diiAbs);
            return (
              <div className="fii-dii-visual-bars">
                <div className="fii-visual-row">
                  <span className="fii-visual-tag">FII</span>
                  <div className="fii-visual-track">
                    <div
                      className={`fii-visual-fill ${fiiDiiData.today_fii_net_cr >= 0 ? 'pos' : 'neg'}`}
                      style={{ width: `${Math.min(100, Math.max(8, (fiiAbs / maxAbs) * 100))}%` }}
                    />
                  </div>
                </div>
                <div className="fii-visual-row">
                  <span className="fii-visual-tag">DII</span>
                  <div className="fii-visual-track">
                    <div
                      className={`fii-visual-fill ${fiiDiiData.today_dii_net_cr >= 0 ? 'pos' : 'neg'}`}
                      style={{ width: `${Math.min(100, Math.max(8, (diiAbs / maxAbs) * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Delivery Accumulation Modal */}
      {showDeliveryModal && deliveryData && (
        <div role="presentation" className="market-delivery-overlay" onClick={() => setShowDeliveryModal(false)}>
          <div role="presentation" className="market-delivery-card" onClick={e => e.stopPropagation()}>
            <div className="market-delivery-modal-header">
              <div>
                <span className="market-mood-badge">TRADEFINDER DELIVERY RADAR</span>
                <h3 className="modal-title">Institutional Cash Delivery Accumulation</h3>
              </div>
              <button className="modal-close-btn" onClick={() => setShowDeliveryModal(false)}>✕</button>
            </div>

            <p className="modal-desc">
              Highlights cash equity stocks where daily delivery volume percentage substantially exceeds their 10-day moving average.
            </p>

            <div className="modal-table-wrap">
              <table className="modal-data-table">
                <thead>
                  <tr>
                    <th>SYMBOL</th>
                    <th>LTP</th>
                    <th>PRICE CHANGE</th>
                    <th>DELIVERY %</th>
                    <th>10D AVG %</th>
                    <th>SURGE MULTIPLIER</th>
                    <th>VERDICT</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryData.all_stocks.map((item: any) => {
                    const isAcc = item.institutional_action === 'INSTITUTIONAL_ACCUMULATION';
                    return (
                      <tr key={item.symbol}>
                        <td className="font-bold">{item.symbol}</td>
                        <td className="font-mono">{formatCurrency(item.ltp)}</td>
                        <td className={`font-mono ${item.price_change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                          {item.price_change_pct > 0 ? `+${item.price_change_pct}%` : `${item.price_change_pct}%`}
                        </td>
                        <td className="font-mono font-bold">{item.delivery_pct}%</td>
                        <td className="font-mono text-muted">{item.sma_10d_delivery_pct}%</td>
                        <td className="font-mono text-amber font-bold">{item.delivery_surge_multiplier}x</td>
                        <td>
                          <span className={`action-pill ${isAcc ? 'pill-acc' : 'pill-norm'}`}>
                            {item.institutional_action.replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="modal-footer">
              <button className="modal-done-btn" onClick={() => setShowDeliveryModal(false)}>
                Close Radar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
