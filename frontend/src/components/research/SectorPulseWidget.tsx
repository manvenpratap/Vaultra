import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  ArrowUpRight, ArrowDownRight, RefreshCw, AlertCircle
} from 'lucide-react';
import { fetchSectorScope } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { CopyWidgetImageButton } from '../common/CopyWidgetImageButton';
import './SectorPulseWidget.css';

export function SectorPulseWidget() {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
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
    <div className="sector-pulse-card" ref={cardRef}>
      <div className="sector-pulse-header">
        <div className="sector-pulse-title-group">
          <span className="sector-pulse-badge">SECTOR ROTATION &amp; R-FACTOR</span>
          <h3 className="sector-pulse-title">Sector Scope Matrix</h3>
        </div>
        <div className="sector-pulse-actions">
          <CopyWidgetImageButton targetRef={cardRef} fileName="sector-scope-matrix" />
          <span className="sector-leader-tag">
            Leading: <strong>{data.leading_sector}</strong>
          </span>
          <button onClick={loadData} disabled={loading} className="sector-refresh-btn" title="Refresh Sectors">
            <RefreshCw size={12} className={loading ? 'spinning' : ''} />
          </button>
        </div>
      </div>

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
              <div key={item.symbol} className="r-factor-item">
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
              <div key={item.symbol} className="r-factor-item">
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
