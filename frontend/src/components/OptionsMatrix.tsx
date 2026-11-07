import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Clock, Activity, Layers, TrendingUp,
  RefreshCw, AlertCircle, Zap, Gauge
} from 'lucide-react';
import { 
  fetchOptionClock, 
  fetchOptionApex, 
  fetchFuturesCarry, 
  fetchDerivativesOIAnalysis,
  fetchRSIMatrix
} from '../utils/api';
import { formatCurrency } from '../utils/formatters';
import { QuickTradeDrawer } from './QuickTradeDrawer';
import './OptionsMatrix.css';

type MatrixSubView = 'clock' | 'apex' | 'chain' | 'carry' | 'rsi';

export function OptionsMatrix() {
  const [activeView, setActiveView] = useState<MatrixSubView>('clock');
  const [underlying, setUnderlying] = useState<'NIFTY' | 'BANKNIFTY' | 'FINNIFTY'>('NIFTY');
  
  // Data states
  const [clockData, setClockData] = useState<any>(null);
  const [apexData, setApexData] = useState<any>(null);
  const [chainData, setChainData] = useState<any>(null);
  const [carryData, setCarryData] = useState<any>(null);
  const [rsiData, setRsiData] = useState<any>(null);
  
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  // Selected strike for Apex breakdown
  const [selectedApexStrike, setSelectedApexStrike] = useState<number | undefined>(undefined);

  // Quick Trade Drawer state
  const [quickTradeOpen, setQuickTradeOpen] = useState<boolean>(false);
  const [tradeSymbol, setTradeSymbol] = useState<string>('');
  const [tradeSide, setTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [tradePrice, setTradePrice] = useState<number>(0);

  const loadViewData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeView === 'clock') {
        const res = await fetchOptionClock(underlying);
        setClockData(res);
      } else if (activeView === 'apex') {
        const res = await fetchOptionApex(underlying, selectedApexStrike);
        setApexData(res);
        if (!selectedApexStrike && res?.analyzed_strike) {
          setSelectedApexStrike(res.analyzed_strike);
        }
      } else if (activeView === 'chain') {
        const res = await fetchDerivativesOIAnalysis(underlying);
        setChainData(res);
      } else if (activeView === 'carry') {
        const res = await fetchFuturesCarry();
        setCarryData(res);
      } else if (activeView === 'rsi') {
        const res = await fetchRSIMatrix();
        setRsiData(res);
      }
      setLastRefreshed(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch options data');
    } finally {
      setLoading(false);
    }
  }, [activeView, underlying, selectedApexStrike]);

  useEffect(() => {
    loadViewData();
  }, [loadViewData]);

  const handleLaunchTrade = (sym: string, side: 'BUY' | 'SELL', price: number) => {
    setTradeSymbol(sym);
    setTradeSide(side);
    setTradePrice(price);
    setQuickTradeOpen(true);
  };

  // Derive Wall strikes for Chain view
  const chainWalls = useMemo(() => {
    if (!chainData?.chain) return { callWall: 0, putWall: 0 };
    let maxCeOi = 0;
    let callWall = 0;
    let maxPeOi = 0;
    let putWall = 0;
    chainData.chain.forEach((row: any) => {
      if (row.ce.oi > maxCeOi) {
        maxCeOi = row.ce.oi;
        callWall = row.strike;
      }
      if (row.pe.oi > maxPeOi) {
        maxPeOi = row.pe.oi;
        putWall = row.strike;
      }
    });
    return { callWall, putWall };
  }, [chainData]);

  return (
    <div className="options-matrix-shell">
      {/* Top Header & Telemetry */}
      <div className="om-header">
        <div className="om-title-group">
          <div className="om-badge">INSTITUTIONAL DERIVATIVES SUITE</div>
          <h2 className="om-title">Institutional Options &amp; Flow Matrix</h2>
          <p className="om-subtitle">
            TradeFinder Option Clock time-window flows, Option Apex candle buildups, Max Pain walls, and Futures carry screener.
          </p>
        </div>

        <div className="om-top-controls">
          <div className="om-underlying-selector">
            {(['NIFTY', 'BANKNIFTY', 'FINNIFTY'] as const).map(u => (
              <button
                key={u}
                className={`om-underlying-btn ${underlying === u ? 'active' : ''}`}
                onClick={() => setUnderlying(u)}
              >
                {u}
              </button>
            ))}
          </div>

          <button onClick={loadViewData} disabled={loading} className="om-refresh-btn" title="Refresh Feed">
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            <span>{lastRefreshed || 'Update'}</span>
          </button>
        </div>
      </div>

      {/* Sub-View Navigation Tabs */}
      <div className="om-view-tabs" role="tablist">
        <button
          className={`om-tab-btn ${activeView === 'clock' ? 'active' : ''}`}
          onClick={() => setActiveView('clock')}
        >
          <Clock size={14} />
          <span>Option Clock (Time Windows)</span>
        </button>

        <button
          className={`om-tab-btn ${activeView === 'apex' ? 'active' : ''}`}
          onClick={() => setActiveView('apex')}
        >
          <Activity size={14} />
          <span>Option Apex (Candle Buildup)</span>
        </button>

        <button
          className={`om-tab-btn ${activeView === 'chain' ? 'active' : ''}`}
          onClick={() => setActiveView('chain')}
        >
          <Layers size={14} />
          <span>Live Option Chain &amp; Walls</span>
        </button>

        <button
          className={`om-tab-btn ${activeView === 'carry' ? 'active' : ''}`}
          onClick={() => setActiveView('carry')}
        >
          <TrendingUp size={14} />
          <span>Futures Basis &amp; Carry Screener</span>
        </button>

        <button
          className={`om-tab-btn ${activeView === 'rsi' ? 'active' : ''}`}
          onClick={() => setActiveView('rsi')}
        >
          <Gauge size={14} />
          <span>Multi-Timeframe RSI Radar</span>
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="om-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && !clockData && !apexData && !chainData && !carryData && (
        <div className="om-loading-state">
          <RefreshCw size={24} className="spinning" />
          <p>Synthesizing institutional option Greeks and order flow delta...</p>
        </div>
      )}

      {/* SUB-VIEW 1: OPTION CLOCK */}
      {activeView === 'clock' && clockData && (
        <div className="om-view-content">
          <div className="om-clock-overview-card">
            <div className="om-overview-item">
              <span className="om-overview-label">UNDERLYING SPOT</span>
              <span className="om-overview-val font-mono">{formatCurrency(clockData.spot_price)}</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">NET SESSION FLOW</span>
              <span className={`om-overview-val font-mono ${clockData.cumulative_net_flow_contracts >= 0 ? 'text-emerald' : 'text-rose'}`}>
                {clockData.cumulative_net_flow_contracts >= 0 ? `+${clockData.cumulative_net_flow_contracts.toLocaleString()} Lots` : `${clockData.cumulative_net_flow_contracts.toLocaleString()} Lots`}
              </span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">INSTITUTIONAL REGIME</span>
              <span className="om-overview-badge font-bold">
                {clockData.overall_institutional_bias.replace(/_/g, ' ')}
              </span>
            </div>
          </div>

          <div className="om-clock-timeline-grid">
            {clockData.windows.map((w: any) => {
              const isBull = w.sentiment.includes('BULLISH');
              return (
                <div key={w.window_id} className={`om-clock-card ${isBull ? 'bullish-clock' : 'bearish-clock'}`}>
                  <div className="om-clock-card-header">
                    <span className="om-clock-time font-mono">{w.time_range}</span>
                    <span className={`om-clock-tag ${isBull ? 'tag-bull' : 'tag-bear'}`}>
                      {w.sentiment}
                    </span>
                  </div>

                  <h4 className="om-clock-name">{w.window_name}</h4>
                  <p className="om-clock-desc">{w.flow_description}</p>

                  <div className="om-clock-metrics-grid">
                    <div className="om-clock-metric">
                      <span className="om-clock-sublabel">CALL DELTA OI</span>
                      <span className="om-clock-subval font-mono text-rose">
                        {w.call_delta_oi > 0 ? `+${w.call_delta_oi.toLocaleString()}` : w.call_delta_oi.toLocaleString()}
                      </span>
                    </div>
                    <div className="om-clock-metric">
                      <span className="om-clock-sublabel">PUT DELTA OI</span>
                      <span className="om-clock-subval font-mono text-emerald">
                        {w.put_delta_oi > 0 ? `+${w.put_delta_oi.toLocaleString()}` : w.put_delta_oi.toLocaleString()}
                      </span>
                    </div>
                    <div className="om-clock-metric">
                      <span className="om-clock-sublabel">TURNOVER</span>
                      <span className="om-clock-subval font-mono">₹{w.turnover_cr} Cr</span>
                    </div>
                    <div className="om-clock-metric">
                      <span className="om-clock-sublabel">PCR VELOCITY</span>
                      <span className="om-clock-subval font-mono text-amber">{w.pcr_velocity}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: OPTION APEX */}
      {activeView === 'apex' && apexData && (
        <div className="om-view-content">
          <div className="om-apex-control-bar">
            <div className="om-apex-title-area">
              <span className="om-badge">CANDLE-BY-CANDLE OI MATRIX</span>
              <h3 className="om-subheading">Strike: {apexData.analyzed_strike} ({underlying})</h3>
            </div>

            <div className="om-apex-summary-badges">
              <div className="om-apex-profile-card">
                <span className="om-profile-title text-rose">CALL (CE) BUILDUPS</span>
                <div className="om-profile-pills">
                  <span>Long: {apexData.ce_profile.long_buildup_bars}</span>
                  <span>Short: {apexData.ce_profile.short_buildup_bars}</span>
                  <span>Covering: {apexData.ce_profile.short_covering_bars}</span>
                  <span>Unwind: {apexData.ce_profile.long_unwinding_bars}</span>
                </div>
              </div>
              <div className="om-apex-profile-card">
                <span className="om-profile-title text-emerald">PUT (PE) BUILDUPS</span>
                <div className="om-profile-pills">
                  <span>Long: {apexData.pe_profile.long_buildup_bars}</span>
                  <span>Short: {apexData.pe_profile.short_buildup_bars}</span>
                  <span>Covering: {apexData.pe_profile.short_covering_bars}</span>
                  <span>Unwind: {apexData.pe_profile.long_unwinding_bars}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th colSpan={4} className="text-center bg-rose-subtle">CALLS (CE)</th>
                  <th className="text-center bg-neutral">TIME</th>
                  <th colSpan={4} className="text-center bg-emerald-subtle">PUTS (PE)</th>
                </tr>
                <tr>
                  <th>PRICE (LTP)</th>
                  <th>OI</th>
                  <th>DELTA OI</th>
                  <th>BUILDUP</th>
                  <th className="text-center font-mono">15m BAR</th>
                  <th>PRICE (LTP)</th>
                  <th>OI</th>
                  <th>DELTA OI</th>
                  <th>BUILDUP</th>
                </tr>
              </thead>
              <tbody>
                {apexData.bars.map((bar: any) => (
                  <tr key={bar.bar_index}>
                    <td className="font-mono">{formatCurrency(bar.ce.price)}</td>
                    <td className="font-mono text-muted">{bar.ce.oi.toLocaleString()}</td>
                    <td className={`font-mono ${bar.ce.delta_oi >= 0 ? 'text-emerald' : 'text-rose'}`}>
                      {bar.ce.delta_oi > 0 ? `+${bar.ce.delta_oi.toLocaleString()}` : bar.ce.delta_oi.toLocaleString()}
                    </td>
                    <td>
                      <span className={`om-buildup-pill ${bar.ce.buildup.toLowerCase()}`}>
                        {bar.ce.buildup.replace(/_/g, ' ')}
                      </span>
                    </td>

                    <td className="text-center font-mono font-bold bg-neutral">{bar.time}</td>

                    <td className="font-mono">{formatCurrency(bar.pe.price)}</td>
                    <td className="font-mono text-muted">{bar.pe.oi.toLocaleString()}</td>
                    <td className={`font-mono ${bar.pe.delta_oi >= 0 ? 'text-emerald' : 'text-rose'}`}>
                      {bar.pe.delta_oi > 0 ? `+${bar.pe.delta_oi.toLocaleString()}` : bar.pe.delta_oi.toLocaleString()}
                    </td>
                    <td>
                      <span className={`om-buildup-pill ${bar.pe.buildup.toLowerCase()}`}>
                        {bar.pe.buildup.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: LIVE OPTION CHAIN & WALLS */}
      {activeView === 'chain' && chainData && (
        <div className="om-view-content">
          <div className="om-walls-banner">
            <div className="om-wall-item max-pain">
              <span className="om-wall-label">MAX PAIN STRIKE</span>
              <span className="om-wall-val font-mono">{chainData.max_pain_strike}</span>
              <span className="om-wall-sub">Theoretical Expiry Target</span>
            </div>
            <div className="om-wall-item call-wall">
              <span className="om-wall-label">CALL RESISTANCE WALL</span>
              <span className="om-wall-val font-mono text-rose">{chainWalls.callWall}</span>
              <span className="om-wall-sub">Major Ceiling Barrier</span>
            </div>
            <div className="om-wall-item put-wall">
              <span className="om-wall-label">PUT SUPPORT WALL</span>
              <span className="om-wall-val font-mono text-emerald">{chainWalls.putWall}</span>
              <span className="om-wall-sub">Major Floor Base</span>
            </div>
            <div className="om-wall-item pcr">
              <span className="om-wall-label">PUT-CALL RATIO (PCR)</span>
              <span className="om-wall-val font-mono text-amber">{chainData.pcr}</span>
              <span className="om-wall-sub">{chainData.sentiment}</span>
            </div>
          </div>

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th colSpan={4} className="text-center bg-rose-subtle">CALLS (CE)</th>
                  <th className="text-center bg-neutral">STRIKE</th>
                  <th colSpan={4} className="text-center bg-emerald-subtle">PUTS (PE)</th>
                </tr>
                <tr>
                  <th>OI CHANGE</th>
                  <th>OI</th>
                  <th>LTP</th>
                  <th>BUILDUP</th>
                  <th className="text-center font-mono">STRIKE</th>
                  <th>BUILDUP</th>
                  <th>LTP</th>
                  <th>OI</th>
                  <th>OI CHANGE</th>
                </tr>
              </thead>
              <tbody>
                {chainData.chain.map((row: any) => {
                  const isAtm = row.is_atm;
                  const isMaxPain = row.strike === chainData.max_pain_strike;
                  const isCallWall = row.strike === chainWalls.callWall;
                  const isPutWall = row.strike === chainWalls.putWall;

                  return (
                    <tr key={row.strike} className={isAtm ? 'om-atm-row' : ''}>
                      <td className={`font-mono ${row.ce.oi_change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {row.ce.oi_change_pct > 0 ? `+${row.ce.oi_change_pct}%` : `${row.ce.oi_change_pct}%`}
                      </td>
                      <td className={`font-mono ${isCallWall ? 'text-rose font-bold' : ''}`}>
                        {row.ce.oi.toLocaleString()}
                        {isCallWall && <span className="om-tag-pill ml-2">CALL WALL</span>}
                      </td>
                      <td className="font-mono">{formatCurrency(row.ce.ltp)}</td>
                      <td>
                        <span className={`om-buildup-pill ${row.ce.buildup.toLowerCase()}`}>
                          {row.ce.buildup.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="text-center font-mono font-bold bg-neutral">
                        <div className="om-strike-cell">
                          <span>{row.strike}</span>
                          {isAtm && <span className="om-atm-tag">ATM</span>}
                          {isMaxPain && <span className="om-maxpain-tag">MAX PAIN</span>}
                        </div>
                      </td>

                      <td>
                        <span className={`om-buildup-pill ${row.pe.buildup.toLowerCase()}`}>
                          {row.pe.buildup.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="font-mono">{formatCurrency(row.pe.ltp)}</td>
                      <td className={`font-mono ${isPutWall ? 'text-emerald font-bold' : ''}`}>
                        {row.pe.oi.toLocaleString()}
                        {isPutWall && <span className="om-tag-pill ml-2">PUT WALL</span>}
                      </td>
                      <td className={`font-mono ${row.pe.oi_change_pct >= 0 ? 'text-emerald' : 'text-rose'}`}>
                        {row.pe.oi_change_pct > 0 ? `+${row.pe.oi_change_pct}%` : `${row.pe.oi_change_pct}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 4: FUTURES BASIS & CARRY */}
      {activeView === 'carry' && carryData && (
        <div className="om-view-content">
          <div className="om-carry-overview-card">
            <div className="om-overview-item">
              <span className="om-overview-label">ACTIVE CONTRACTS</span>
              <span className="om-overview-val font-mono">{carryData.total_contracts}</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">DAYS TO EXPIRY</span>
              <span className="om-overview-val font-mono">{carryData.days_to_expiry} Days</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">AVG ANNUALIZED CARRY</span>
              <span className="om-overview-val font-mono text-amber">{carryData.average_carry_pct}% p.a.</span>
            </div>
          </div>

          <div className="om-table-container">
            <table className="om-data-table">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>SPOT PRICE</th>
                  <th>FUTURES PRICE</th>
                  <th>BASIS (PREM/DISC)</th>
                  <th>BASIS %</th>
                  <th>ANNUALIZED CARRY</th>
                  <th>ROLLOVER %</th>
                  <th>SENTIMENT</th>
                  <th className="text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {carryData.contracts.map((c: any) => {
                  const isPrem = c.basis >= 0;
                  return (
                    <tr key={c.symbol}>
                      <td className="font-bold">{c.symbol}</td>
                      <td className="font-mono">{formatCurrency(c.spot_price)}</td>
                      <td className="font-mono">{formatCurrency(c.futures_price)}</td>
                      <td className={`font-mono ${isPrem ? 'text-emerald' : 'text-rose'}`}>
                        {isPrem ? `+${formatCurrency(c.basis)}` : formatCurrency(c.basis)}
                      </td>
                      <td className={`font-mono ${isPrem ? 'text-emerald' : 'text-rose'}`}>
                        {isPrem ? `+${c.basis_pct}%` : `${c.basis_pct}%`}
                      </td>
                      <td className="font-mono font-bold text-amber">
                        {c.annualized_carry_pct}% p.a.
                      </td>
                      <td className="font-mono">{c.rollover_pct}%</td>
                      <td>
                        <span className={`om-tag-pill ${isPrem ? 'tag-bull' : 'tag-bear'}`}>
                          {c.sentiment.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          className="om-table-trade-btn"
                          onClick={() => handleLaunchTrade(`${c.symbol}FUT`, isPrem ? 'BUY' : 'SELL', c.futures_price)}
                          title="Quick Trade Futures"
                        >
                          <Zap size={12} />
                          <span>Trade</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 5: MULTI-TIMEFRAME RSI CONFLUENCE RADAR */}
      {activeView === 'rsi' && rsiData && (
        <div className="om-view-content">
          <div className="om-clock-overview-card">
            <div className="om-overview-item">
              <span className="om-overview-label">TOTAL SYMBOLS</span>
              <span className="om-overview-val font-mono">{rsiData.total_symbols}</span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">QUAD BULLISH MOMENTUM</span>
              <span className="om-overview-val font-mono text-emerald">
                {rsiData.confluence_summary?.bullish_quad_count || 0}
              </span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">QUAD BEARISH MOMENTUM</span>
              <span className="om-overview-val font-mono text-rose">
                {rsiData.confluence_summary?.bearish_quad_count || 0}
              </span>
            </div>
            <div className="om-overview-item">
              <span className="om-overview-label">TIMEFRAME DIVERGENCE</span>
              <span className="om-overview-val font-mono text-amber">
                {rsiData.confluence_summary?.divergence_count || 0}
              </span>
            </div>
          </div>

          <div className="om-table-container">
            <table className="om-data-table rsi-matrix-table">
              <thead>
                <tr>
                  <th>SYMBOL</th>
                  <th>LTP</th>
                  <th>CHANGE %</th>
                  <th className="text-center">5M RSI</th>
                  <th className="text-center">15M RSI</th>
                  <th className="text-center">1H RSI</th>
                  <th className="text-center">DAILY RSI</th>
                  <th className="text-center">AVG RSI</th>
                  <th>CONFLUENCE BIAS</th>
                  <th>SIGNAL</th>
                  <th className="text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {rsiData.items.map((item: any) => {
                  const getRsiColorClass = (val: number) => {
                    if (val >= 70) return 'rsi-overbought';
                    if (val >= 60) return 'rsi-bullish';
                    if (val <= 30) return 'rsi-oversold';
                    if (val <= 40) return 'rsi-bearish';
                    return 'rsi-neutral';
                  };

                  const isChangePositive = item.change_pct >= 0;

                  return (
                    <tr key={item.symbol}>
                      <td className="font-bold">{item.symbol}</td>
                      <td className="font-mono">{formatCurrency(item.ltp)}</td>
                      <td className={`font-mono ${isChangePositive ? 'text-emerald' : 'text-rose'}`}>
                        {isChangePositive ? `+${item.change_pct}%` : `${item.change_pct}%`}
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(item.rsi_5m)}`}>
                          {item.rsi_5m.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(item.rsi_15m)}`}>
                          {item.rsi_15m.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(item.rsi_1h)}`}>
                          {item.rsi_1h.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`rsi-heat-cell font-mono ${getRsiColorClass(item.rsi_1d)}`}>
                          {item.rsi_1d.toFixed(1)}
                        </span>
                      </td>
                      <td className="text-center font-mono font-bold">
                        {item.avg_rsi.toFixed(1)}
                      </td>
                      <td>
                        <span className={`om-tag-pill ${
                          item.confluence_bias === 'BULLISH_QUAD_CONFLUENCE' ? 'tag-bull' : 
                          item.confluence_bias === 'BEARISH_QUAD_CONFLUENCE' ? 'tag-bear' : 'tag-neutral'
                        }`}>
                          {item.confluence_bias.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td>
                        <span className={`rsi-signal-badge ${
                          item.signal.includes('BUY') ? 'signal-buy' : 
                          item.signal.includes('SHORT') ? 'signal-short' : 'signal-neutral'
                        }`}>
                          {item.signal.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          className="om-table-trade-btn"
                          onClick={() => handleLaunchTrade(item.symbol, item.signal.includes('SHORT') ? 'SELL' : 'BUY', item.ltp)}
                          title="Quick Trade Symbol"
                        >
                          <Zap size={12} />
                          <span>Trade</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Trade Drawer */}
      <QuickTradeDrawer
        isOpen={quickTradeOpen}
        onClose={() => setQuickTradeOpen(false)}
        initialSymbol={tradeSymbol}
        initialTxType={tradeSide}
        initialPrice={tradePrice}
      />
    </div>
  );
}
