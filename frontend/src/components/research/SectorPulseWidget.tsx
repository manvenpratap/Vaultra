import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import anime from 'animejs';
import { 
  ArrowUpRight, ArrowDownRight, RefreshCw, AlertCircle
} from 'lucide-react';
import { fetchSectorScope } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './SectorPulseWidget.css';

export function SectorPulseWidget() {
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredSector, setHoveredSector] = useState<any | null>(null);
  const hasDataRef = useRef<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSectorScope();
      if (res && Array.isArray(res.sectors)) {
        hasDataRef.current = true;
        setData(res);
      } else if (!hasDataRef.current) {
        setError('Sector scope telemetry timed out. Retry to resync.');
      }
    } catch (err: any) {
      if (!hasDataRef.current) {
        setError(err?.message || 'Failed to load sector data');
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
    if (!cardRef.current || !data?.sectors) return;
    const targets = cardRef.current.querySelectorAll('.sector-pulse-bar, .sector-chip, .r-factor-item');
    if (targets.length === 0) return;
    anime.remove(targets);
    anime({
      targets,
      opacity: [0, 1],
      translateY: [8, 0],
      delay: anime.stagger(24),
      duration: 420,
      easing: 'easeOutCubic',
    });
  }, [data]);

  const d3Bars = useMemo(() => {
    const sectors: any[] = data?.sectors || [];
    if (sectors.length === 0) return { bars: [], zeroY: 42, width: 640 };
    const width = 640;
    const height = 84;
    const padX = 16;
    const x = d3
      .scaleBand<string>()
      .domain(sectors.map((s) => String(s.sector)))
      .range([padX, width - padX])
      .padding(0.28);

    const maxAbs = Math.max(0.8, ...sectors.map((s) => Math.abs(Number(s.change_pct || 0))));
    const y = d3.scaleLinear().domain([-maxAbs, maxAbs]).range([height - 14, 14]);
    const rScale = d3
      .scaleSqrt()
      .domain([0, Math.max(10, ...sectors.map((s) => Number(s.volume_participation_pct || 0)))])
      .range([2.5, 5.5]);
    const zeroY = y(0);

    const bars = sectors.map((s) => {
      const val = Number(s.change_pct || 0);
      const yVal = y(val);
      return {
        raw: s,
        name: String(s.sector).replace('NIFTY ', ''),
        x: x(String(s.sector)) || 0,
        bw: x.bandwidth(),
        y: Math.min(zeroY, yVal),
        h: Math.max(3, Math.abs(yVal - zeroY)),
        tipY: yVal,
        r: rScale(Number(s.volume_participation_pct || 0)),
        isUp: val >= 0,
      };
    });
    return { bars, zeroY, width };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="sector-pulse-loading">
        <RefreshCw size={18} className="spinning" />
        <span>Loading Sector Scope &amp; R-Factor matrix...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="sector-pulse-error">
        <AlertCircle size={14} />
        <span>{error || 'Sector scope telemetry unavailable.'}</span>
        <button onClick={loadData} className="sector-refresh-btn" title="Retry">
          <RefreshCw size={12} />
        </button>
      </div>
    );
  }

  return (
    <div ref={cardRef} className="sector-pulse-card" data-widget-copy="sector-scope-matrix" data-widget-label="Sector Scope Matrix">
      <div className="sector-pulse-header">
        <div className="sector-pulse-title-group">
          <span className="sector-pulse-badge">SECTOR ROTATION &amp; R-FACTOR</span>
          <h3 className="sector-pulse-title">Sector Scope Matrix</h3>
        </div>
        <div className="sector-pulse-actions">
          <span className="sector-leader-tag">
            {hoveredSector
              ? `${hoveredSector.sector.replace('NIFTY ', '')}: ${hoveredSector.change_pct >= 0 ? '+' : ''}${hoveredSector.change_pct}% · ${hoveredSector.volume_participation_pct}% Vol`
              : <>Leading: <strong>{data.leading_sector}</strong></>}
          </span>
          <button onClick={loadData} disabled={loading} className="sector-refresh-btn" title="Refresh Sectors">
            <RefreshCw size={12} className={loading ? 'spinning' : ''} />
          </button>
        </div>
      </div>

      {/* D3 Diverging Sector Momentum & Volume Strip */}
      {d3Bars.bars.length > 0 && (
        <div className="sector-d3-strip">
          <svg viewBox={`0 0 ${d3Bars.width} 84`} className="sector-d3-svg" role="img" aria-label="Sector Momentum and Volume Chart">
            <defs>
              <linearGradient id="secBarUp" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
              <linearGradient id="secBarDn" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <line x1="12" y1={d3Bars.zeroY} x2={d3Bars.width - 12} y2={d3Bars.zeroY} stroke="var(--border-subtle, rgba(148,163,184,0.28))" strokeWidth="1" strokeDasharray="3 3" />
            {d3Bars.bars.map((b) => (
              <g
                key={b.name}
                className="sector-pulse-bar"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredSector(b.raw)}
                onMouseLeave={() => setHoveredSector(null)}
              >
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.bw}
                  height={b.h}
                  rx={4}
                  fill={b.isUp ? 'url(#secBarUp)' : 'url(#secBarDn)'}
                  fillOpacity={hoveredSector && hoveredSector.sector !== b.raw.sector ? 0.35 : 0.92}
                />
                <circle
                  cx={b.x + b.bw / 2}
                  cy={b.tipY}
                  r={b.r}
                  fill={b.isUp ? '#34d399' : '#fb7185'}
                  stroke="var(--bg-card, #0f172a)"
                  strokeWidth="1.2"
                />
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Sectors Grid */}
      <div className="sectors-horizontal-scroll">
        {data.sectors.map((sec: any) => {
          const isUp = sec.change_pct >= 0;
          return (
            <div key={sec.sector} className={`sector-chip ${isUp ? 'chip-up' : 'chip-down'}`}>
              <div className="sector-chip-top">
                <span className="sector-name">{sec.sector.replace('NIFTY ', '')}</span>
                <span className={`sector-chg font-mono ${isUp ? 'text-emerald' : 'text-rose'}`}>
                  {isUp ? `+${sec.change_pct}%` : `${sec.change_pct}%`}
                </span>
              </div>
              <div className="sector-chip-bar-bg">
                <div 
                  className={`sector-chip-bar ${isUp ? 'bar-up' : 'bar-down'}`}
                  style={{ width: `${Math.min(100, Math.abs(sec.change_pct) * 35)}%` }}
                />
              </div>
              <div className="sector-chip-bottom">
                <span className="sector-ad text-muted">A:{sec.advances} D:{sec.declines}</span>
                <span className="sector-vol font-mono">{sec.volume_participation_pct}% Vol</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* R-Factor Divergence Leaders & Laggards */}
      <div className="r-factor-section">
        <div className="r-factor-column">
          <span className="r-factor-col-title text-emerald">
            <ArrowUpRight size={13} />
            <span>TOP R-FACTOR ACCUMULATION (ALPHA BREAKOUTS)</span>
          </span>
          <div className="r-factor-items">
            {data.r_factor_leaders.map((item: any) => (
              <div
                key={item.symbol}
                className="r-factor-item clickable"
                role="button"
                tabIndex={0}
                onClick={() => navigate('/trading/terminal', { state: { symbol: item.symbol } })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate('/trading/terminal', { state: { symbol: item.symbol } });
                  }
                }}
              >
                <div className="r-factor-item-left">
                  <span className="r-symbol font-bold">{item.symbol}</span>
                  <span className="r-sector text-muted">{item.sector}</span>
                </div>
                <div className="r-factor-item-right">
                  <span className="r-val font-mono text-emerald">R: +{item.r_factor}</span>
                  <span className="r-ltp font-mono">{formatCurrency(item.ltp)} (+{item.stock_change_pct}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="r-factor-column">
          <span className="r-factor-col-title text-rose">
            <ArrowDownRight size={13} />
            <span>LAGGING R-FACTOR DISTRIBUTION (WEAKNESS)</span>
          </span>
          <div className="r-factor-items">
            {data.r_factor_laggards.map((item: any) => (
              <div
                key={item.symbol}
                className="r-factor-item clickable"
                role="button"
                tabIndex={0}
                onClick={() => navigate('/trading/terminal', { state: { symbol: item.symbol } })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate('/trading/terminal', { state: { symbol: item.symbol } });
                  }
                }}
              >
                <div className="r-factor-item-left">
                  <span className="r-symbol font-bold">{item.symbol}</span>
                  <span className="r-sector text-muted">{item.sector}</span>
                </div>
                <div className="r-factor-item-right">
                  <span className="r-val font-mono text-rose">R: {item.r_factor}</span>
                  <span className="r-ltp font-mono">{formatCurrency(item.ltp)} ({item.stock_change_pct}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
