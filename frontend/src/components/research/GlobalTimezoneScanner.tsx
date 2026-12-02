import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Globe2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Activity,
  ShieldAlert,
} from 'lucide-react';
import { fetchGlobalTimezoneMacro } from '../../utils/api';
import './GlobalTimezoneScanner.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

interface GlobalMarketRow {
  symbol: string;
  name: string;
  region: 'US' | 'EUROPE' | 'ASIA' | 'MACRO';
  tz: string;
  target_sector: string;
  available: boolean;
  last_close: number | null;
  as_of_date?: string | null;
  day_change_pct: number | null;
  five_day_pct: number | null;
  nifty_lead_corr: number | null;
  it_lead_corr: number | null;
  signal: string;
}

interface IndiaBenchmarkRow {
  symbol: string;
  name: string;
  last_close: number;
  day_change_pct: number;
}

interface TimezoneMacroResponse {
  status: string;
  generated_at: string;
  summary: {
    convergence: string;
    avg_global_equity_chg_pct: number;
    bullish_markets: number;
    tracked_equity_markets: number;
    us_avg_pct: number | null;
    europe_avg_pct: number | null;
    asia_avg_pct: number | null;
    guidance: string;
  };
  india_benchmarks: IndiaBenchmarkRow[];
  markets: GlobalMarketRow[];
}

const REGIONS = ['ALL', 'US', 'EUROPE', 'ASIA', 'MACRO'] as const;
type RegionFilter = (typeof REGIONS)[number];

export function GlobalTimezoneScanner() {
  const [data, setData] = useState<TimezoneMacroResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('ALL');

  const loadData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetchGlobalTimezoneMacro(forceRefresh);
      if (res && res.status === 'success') {
        setData(res);
      } else {
        setError(res?.message || 'Unable to fetch global cross-session feeds.');
      }
    } catch (err: any) {
      setError(err?.message || 'Global timezone macro scanner unavailable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const filteredMarkets = useMemo(() => {
    const rows = data?.markets || [];
    if (regionFilter === 'ALL') return rows;
    return rows.filter((m) => m.region === regionFilter);
  }, [data, regionFilter]);

  const convergenceTone = useMemo(() => {
    const conv = data?.summary?.convergence || '';
    if (conv.includes('RISK_ON')) return 'bullish';
    if (conv.includes('RISK_OFF')) return 'bearish';
    return 'neutral';
  }, [data]);

  return (
    <section className="gtz-page" aria-label="Global Timezone Macro Scanner">
      <header className="gtz-header-card">
        <div className="gtz-title-block">
          <div className="gtz-kicker">
            <Globe2 size={14} aria-hidden="true" />
            <span>CROSS-SESSION MACRO &amp; LEAD-LAG RADAR</span>
          </div>
          <h1 className="gtz-title">Global Timezone &amp; Pre-Open NSE Convergence</h1>
          <p className="gtz-subtitle">
            Tracks live overnight closes across US, European, and Asian indices alongside USD/INR, Crude Oil, and Gold rolling lead correlations to NIFTY 50 &amp; NIFTY IT.
          </p>
        </div>
        <div className="gtz-header-actions">
          {data?.generated_at && (
            <span className="gtz-timestamp" data-tooltip="Latest live market feed timestamp (15-min cache)">
              Updated {data.generated_at}
            </span>
          )}
          <button
            type="button"
            className="gtz-refresh-btn"
            onClick={() => loadData(true)}
            disabled={loading || refreshing}
            data-tooltip="Bypass cache and pull latest overnight close series from Yahoo Finance"
          >
            <RefreshCw size={14} className={refreshing ? 'gtz-spin' : ''} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Force Sync Live Feeds'}</span>
          </button>
          <SectionHelpButton guideKey="labTimezone" title="Global Macro Lead-Lag Guide" />
        </div>
      </header>

      {error && (
        <div className="gtz-error-banner" role="alert">
          <ShieldAlert size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="gtz-loading-grid" aria-live="polite">
          <div className="gtz-skeleton gtz-skeleton-wide" />
          <div className="gtz-skeleton-cards">
            <div className="gtz-skeleton" />
            <div className="gtz-skeleton" />
            <div className="gtz-skeleton" />
          </div>
        </div>
      ) : data ? (
        <>
          <div className={`gtz-convergence-banner tone-${convergenceTone}`}>
            <div className="gtz-convergence-main">
              <div className="gtz-convergence-badge-row">
                <Compass size={16} aria-hidden="true" />
                <span className="gtz-convergence-label">
                  {data.summary.convergence.replace(/_/g, ' ')}
                </span>
                <span className="gtz-convergence-pill">
                  {data.summary.bullish_markets}/{data.summary.tracked_equity_markets} Global Equities Positive (Avg {data.summary.avg_global_equity_chg_pct >= 0 ? '+' : ''}
                  {data.summary.avg_global_equity_chg_pct.toFixed(2)}%)
                </span>
              </div>
              <p className="gtz-guidance-text">{data.summary.guidance}</p>
            </div>

            <div className="gtz-session-averages">
              {[
                { label: 'US Close Avg', val: data.summary.us_avg_pct },
                { label: 'Europe Avg', val: data.summary.europe_avg_pct },
                { label: 'Asia Open Avg', val: data.summary.asia_avg_pct },
              ].map((item) => (
                <div
                  key={item.label}
                  className="gtz-session-pill"
                  data-tooltip={`Mean 1-day session return across tracked ${item.label} benchmarks`}
                >
                  <span className="gtz-session-name">{item.label}</span>
                  <span
                    className={`gtz-session-val ${
                      item.val == null ? 'neutral' : item.val >= 0 ? 'pos' : 'neg'
                    }`}
                  >
                    {item.val == null ? 'N/A' : `${item.val >= 0 ? '+' : ''}${item.val.toFixed(2)}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {data.india_benchmarks?.length > 0 && (
            <div className="gtz-india-strip" aria-label="Domestic NSE Reference Benchmarks">
              <span className="gtz-strip-label">
                <Activity size={13} aria-hidden="true" />
                NSE Targets
              </span>
              <div className="gtz-india-items">
                {data.india_benchmarks.map((idx) => (
                  <div key={idx.symbol} className="gtz-india-chip">
                    <span className="gtz-india-name">{idx.name}</span>
                    <strong className="gtz-india-close">{idx.last_close.toLocaleString('en-IN')}</strong>
                    <span className={`gtz-india-chg ${idx.day_change_pct >= 0 ? 'pos' : 'neg'}`}>
                      {idx.day_change_pct >= 0 ? '+' : ''}
                      {idx.day_change_pct.toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="gtz-filter-bar" role="tablist" aria-label="Filter global timezone feeds by region">
            {REGIONS.map((reg) => (
              <button
                key={reg}
                type="button"
                role="tab"
                aria-selected={regionFilter === reg}
                className={`gtz-filter-pill ${regionFilter === reg ? 'active' : ''}`}
                onClick={() => setRegionFilter(reg)}
              >
                {reg === 'ALL' ? `All Sessions (${data.markets.length})` : reg}
              </button>
            ))}
          </div>

          <div className="gtz-cards-grid">
            {filteredMarkets.map((mkt) => {
              const chg = mkt.day_change_pct ?? 0;
              const isPos = chg >= 0;
              return (
                <article key={mkt.symbol} className="gtz-market-card">
                  <div className="gtz-card-top">
                    <div>
                      <span className="gtz-region-tag">{mkt.region}</span>
                      <h2 className="gtz-market-name">{mkt.name}</h2>
                      <div className="gtz-market-meta">
                        <code>{mkt.symbol}</code>
                        <span>• {mkt.tz}</span>
                      </div>
                    </div>
                    <div className={`gtz-signal-badge sig-${mkt.signal.toLowerCase()}`}>
                      {mkt.available ? (
                        isPos ? (
                          <TrendingUp size={13} aria-hidden="true" />
                        ) : (
                          <TrendingDown size={13} aria-hidden="true" />
                        )
                      ) : null}
                      <span>{mkt.signal}</span>
                    </div>
                  </div>

                  {mkt.available && mkt.last_close !== null ? (
                    <>
                      <div className="gtz-price-row">
                        <div className="gtz-last-close">
                          <span className="gtz-price-val">{mkt.last_close.toLocaleString('en-US')}</span>
                          {mkt.as_of_date && <span className="gtz-as-of">Close {mkt.as_of_date}</span>}
                        </div>
                        <div className="gtz-returns-col">
                          <span className={`gtz-day-chg ${isPos ? 'pos' : 'neg'}`}>
                            {chg >= 0 ? '+' : ''}
                            {chg.toFixed(2)}% (1D)
                          </span>
                          {mkt.five_day_pct !== null && (
                            <span className={`gtz-5d-chg ${mkt.five_day_pct >= 0 ? 'pos' : 'neg'}`}>
                              5D: {mkt.five_day_pct >= 0 ? '+' : ''}
                              {mkt.five_day_pct.toFixed(2)}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="gtz-corr-grid">
                        <div
                          className="gtz-corr-box"
                          data-tooltip="1-session lag correlation against next-day NIFTY 50 returns (60-150D window)"
                        >
                          <span className="gtz-corr-label">NIFTY 50 Lead r</span>
                          <strong className="gtz-corr-val">
                            {mkt.nifty_lead_corr !== null ? mkt.nifty_lead_corr.toFixed(3) : 'N/A'}
                          </strong>
                        </div>
                        <div
                          className="gtz-corr-box"
                          data-tooltip="1-session lag correlation against next-day NIFTY IT returns"
                        >
                          <span className="gtz-corr-label">NIFTY IT Lead r</span>
                          <strong className="gtz-corr-val">
                            {mkt.it_lead_corr !== null ? mkt.it_lead_corr.toFixed(3) : 'N/A'}
                          </strong>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="gtz-unavailable">Live close series currently unavailable from feed.</div>
                  )}

                  <footer className="gtz-card-footer">
                    <span className="gtz-sector-label">NSE Impact Channel</span>
                    <span className="gtz-sector-val">{mkt.target_sector}</span>
                  </footer>
                </article>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
export default GlobalTimezoneScanner;
