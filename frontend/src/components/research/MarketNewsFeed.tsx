import { useState, useEffect } from 'react';
import { 
  Newspaper, 
  ExternalLink, 
  Cpu, 
  TrendingUp, 
  TrendingDown, 
  Zap, 
  RotateCw,
  BookmarkCheck,
  AlertTriangle,
  Target,
  Flame,
  X
} from 'lucide-react';

import { fetchMarketNews, executeNewsRebalanceAction } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import { useTablePagination } from '../../hooks/useTablePagination';
import { TablePagination } from '../common/TablePagination';
import './MarketNewsFeed.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: string;
  event_tag?: 'RESULTS' | 'POLICY' | 'NEWS' | string;
  published_at: string;
  url: string;
  trust_score: number;
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  sentiment_score: number;
  impact_level: 'HIGH_IMPACT' | 'MEDIUM_IMPACT' | 'LOW_IMPACT';
  affected_holdings: string[];
  ai_suggestion?: {
    id: string;
    symbol: string;
    name: string;
    action: string;
    rebalance_pct: number;
    suggested_amount: number;
    sentiment: string;
    confidence: number;
    reasoning: string;
    news_title: string;
  };
}

export function MarketNewsFeed() {
  const [loading, setLoading] = useState(true);
  const [newsData, setNewsData] = useState<any>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'holdings_only' | 'suggestions_only' | 'high_impact' | 'results' | 'policy'>('all');
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  
  // Execution status toasts
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const sanitizeNews = (data: any) => {
    if (!data) return data;
    const cleanStr = (s: string) => (s ? s.replace(/[\u2014\u2013]/g, '-') : s);
    const cleanItem = (item: any) => ({
      ...item,
      title: cleanStr(item.title),
      summary: cleanStr(item.summary),
    });
    return {
      ...data,
      all_news: Array.isArray(data.all_news) ? data.all_news.map(cleanItem) : [],
      holding_specific_news: Array.isArray(data.holding_specific_news) ? data.holding_specific_news.map(cleanItem) : [],
    };
  };

  const loadNews = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetchMarketNews('ALL');
      if (res && res.all_news) {
        setNewsData(sanitizeNews(res));
      } else {
        setNewsData({ all_news: [], holding_specific_news: [], rebalance_suggestions: [] });
      }
    } catch (err: any) {
      console.error('Failed to load market news:', err);
      setFetchError(err.message || 'Failed to connect to intelligence engine');
      setNewsData({ all_news: [], holding_specific_news: [], rebalance_suggestions: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNews();
  }, []);

  const handleExecuteRebalance = async (sug: any) => {
    setExecutingId(sug.id);
    setToastMessage(null);
    try {
      const res = await executeNewsRebalanceAction({
        symbol: sug.symbol,
        action: sug.action,
        amount: sug.suggested_amount || 25000,
      });

      setToastMessage({
        type: 'success',
        text: res.message || `AI Rebalance Executed: ${sug.action} ${sug.symbol} successfully!`
      });
      // Refresh news suggestions state
      loadNews();
    } catch (err: any) {
      setToastMessage({
        type: 'error',
        text: err.message || 'Failed to execute news rebalance order.'
      });
    } finally {
      setExecutingId(null);
    }
  };

  const [loadingStep, setLoadingStep] = useState(0);

  const loadingMessages = [
    "Connecting to trusted financial news sources...",
    "Fetching Verified Financial Market News...",
    "Filtering relevant news for your portfolio...",
    "Analyzing holdings correlation and impact...",
    "Running AI sentiment models on impact...",
    "Building rebalancing recommendations...",
    "Finalizing intelligence report..."
  ];

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (loading) {
      interval = setInterval(() => {
        setLoadingStep((prev) => (prev < loadingMessages.length - 1 ? prev + 1 : prev));
      }, 700);
    } else {
      setLoadingStep(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const allNews: NewsItem[] = newsData?.all_news || [];
  const holdingNews: NewsItem[] = newsData?.holding_specific_news || [];
  const rawSuggestions = newsData?.rebalance_suggestions || [];

  // Deduplicate rebalancing signals by symbol (prefer actionable over hold, then highest confidence)
  const actionPriority = (act: string) =>
    act === 'LONG_TERM_ADD' || act === 'ACCUMULATE' || act === 'PROTECT_OR_BOOK_PROFIT' || act === 'HEDGE_OR_TRIM' ? 2 : 1;
  const suggestionMap = new Map<string, any>();
  const catalystCounts = new Map<string, number>();
  for (const sug of rawSuggestions) {
    const sym = (sug?.symbol || '').toUpperCase();
    if (!sym) continue;
    catalystCounts.set(sym, (catalystCounts.get(sym) || 0) + (sug.catalyst_count || 1));
    const prev = suggestionMap.get(sym);
    if (
      !prev ||
      actionPriority(sug.action) > actionPriority(prev.action) ||
      (actionPriority(sug.action) === actionPriority(prev.action) && (sug.confidence || 0) > (prev.confidence || 0))
    ) {
      suggestionMap.set(sym, sug);
    }
  }
  const suggestions = Array.from(suggestionMap.entries()).map(([sym, sug]) => ({
    ...sug,
    catalyst_count: catalystCounts.get(sym) || 1,
  }));
  const suggestionsPagination = useTablePagination(suggestions, 10);

  if (loading) {
    return (
      <div className="glass-card" style={{ padding: '48px 32px', textAlign: 'center', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
        <RotateCw size={32} className="spin text-accent-amber" />
        <div>
          <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            {loadingMessages[loadingStep]}
          </div>
          <div style={{ fontSize: '12px', opacity: 0.7 }}>
            Step {loadingStep + 1} of {loadingMessages.length} · Processing Intelligence...
          </div>
        </div>
      </div>
    );
  }

  if (fetchError && (!newsData || !newsData.all_news || newsData.all_news.length === 0)) {
    return (
      <div className="glass-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <p style={{ color: 'var(--loss-red)', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <AlertTriangle size={16} /> {fetchError}
        </p>
        <button className="btn-secondary" onClick={loadNews}>Retry Intelligence Scan</button>
      </div>
    );
  }

  const getSignalBadgeClass = (action: string) => {
    if (action === 'ACCUMULATE' || action === 'LONG_TERM_ADD' || action === 'BUY') return 'badge-success';
    if (action === 'PROTECT_OR_BOOK_PROFIT' || action === 'HEDGE_OR_TRIM' || action === 'SELL') return 'badge-danger';
    return 'badge-secondary';
  };

  const filteredItems = allNews.filter(item => {
    if (filterMode === 'holdings_only') return item.affected_holdings && item.affected_holdings.length > 0;
    if (filterMode === 'suggestions_only') return item.ai_suggestion !== null && item.ai_suggestion !== undefined;
    if (filterMode === 'high_impact') return item.impact_level === 'HIGH_IMPACT';
    if (filterMode === 'results') return item.event_tag === 'RESULTS';
    if (filterMode === 'policy') return item.event_tag === 'POLICY';
    return true;
  });

  return (
    <div className="glass-card" style={{ position: 'relative' }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="section-tag">Genuine & Verified Intelligence</span>
            <span className="badge badge-success" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <BookmarkCheck size={12} /> 98% VERIFIED SOURCES
            </span>
          </div>
          <h2 style={{ margin: '2px 0 0 0', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
            <Newspaper size={22} className="text-accent-amber" /> Real-Time Market News & AI Rebalancing Hub
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={loadNews} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
            <RotateCw size={14} /> Refresh News Feed
          </button>
          <SectionHelpButton guideKey="labNews" title="Market News & Sentiment Guide" />
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div 
          className={`badge ${toastMessage.type === 'success' ? 'badge-success' : 'badge-danger'}`} 
          style={{ padding: '10px 16px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span>{toastMessage.text}</span>
          <button onClick={() => setToastMessage(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 800 }}>✕</button>
        </div>
      )}

      {/* AI Rebalancing Recommendations Table */}
      {suggestions.length > 0 && (
        <div className="rebalance-signals-panel">
          <div className="rebalance-signals-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Cpu size={18} color="var(--accent-amber)" />
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--accent-amber)' }}>
                AI News-Driven Portfolio Rebalancing Signals ({suggestions.length})
              </h3>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Deduplicated per holding · Correlated with active portfolio</span>
          </div>

          <div className="rebalance-signals-table-wrap">
            <table className="rebalance-signals-table mobile-card-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Signal</th>
                  <th>Confidence</th>
                  <th>AI Reasoning &amp; Catalyst</th>
                  <th className="num">Rec. Amount</th>
                  <th className="act">Action</th>
                </tr>
              </thead>
              <tbody>
                {suggestionsPagination.paginatedItems.map((sug: any) => {
                  const isHold = sug.action === 'HOLD_CONVICTION' || !sug.suggested_amount || sug.suggested_amount <= 0;
                  return (
                    <tr key={sug.symbol}>
                      <td>
                        <div className="rebalance-sym-cell">
                          <span className="mono rebalance-sym">{sug.symbol}</span>
                          {sug.catalyst_count > 1 && (
                            <span className="rebalance-catalyst-pill" title={`${sug.catalyst_count} supporting news catalysts`}>
                              {sug.catalyst_count} news
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Signal">
                        <span className={`badge ${getSignalBadgeClass(sug.action)}`} style={{ fontSize: '10px', whiteSpace: 'nowrap' }}>
                          {sug.action.replace(/_/g, ' ')} ({sug.rebalance_pct > 0 ? '+' : ''}{sug.rebalance_pct}%)
                        </span>
                      </td>
                      <td className="mono" data-label="Confidence" style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                        {sug.confidence ?? '-'}%
                      </td>
                      <td className="mobile-span-full" data-label="AI Reasoning">
                        <div className="rebalance-reason">{sug.reasoning}</div>
                        {sug.news_title && (
                          <div className="rebalance-catalyst-title">
                            {sug.source ? `${sug.source}: ` : ''}{sug.news_title}
                          </div>
                        )}
                      </td>
                      <td className="num mono" data-label="Rec. Amount" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                        {sug.suggested_amount > 0 ? formatCurrency(sug.suggested_amount) : '-'}
                      </td>
                      <td className="act mobile-span-full">
                        {isHold ? (
                          <span className="rebalance-hold-label">Hold</span>
                        ) : (
                          <button
                            className="btn-primary"
                            style={{ padding: '5px 10px', fontSize: '11px', whiteSpace: 'nowrap' }}
                            onClick={() => handleExecuteRebalance(sug)}
                            disabled={executingId === sug.id}
                          >
                            <Zap size={12} /> {executingId === sug.id ? 'Rebalancing...' : 'Execute Trade'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {suggestions.length > 0 && (
              <TablePagination
                currentPage={suggestionsPagination.currentPage}
                totalItems={suggestionsPagination.totalItems}
                pageSize={suggestionsPagination.pageSize}
                onPageChange={suggestionsPagination.setCurrentPage}
                onPageSizeChange={suggestionsPagination.setPageSize}
                pageSizeOptions={[10, 25, 50, 100]}
              />
            )}
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="news-filter-tabs" role="tablist" aria-label="Market News Filters">
        <button
          type="button"
          className={`news-tab-btn ${filterMode === 'all' ? 'active' : ''}`}
          onClick={() => setFilterMode('all')}
          role="tab"
          aria-selected={filterMode === 'all'}
        >
          <span>All Verified News</span>
          <span className="news-tab-count mono">{allNews.length}</span>
        </button>
        <button
          type="button"
          className={`news-tab-btn holdings ${filterMode === 'holdings_only' ? 'active' : ''}`}
          onClick={() => setFilterMode('holdings_only')}
          role="tab"
          aria-selected={filterMode === 'holdings_only'}
        >
          <Target size={13} className="news-tab-icon" color="var(--accent-cyan)" />
          <span>My Holdings Impact</span>
          <span className="news-tab-count mono">{holdingNews.length}</span>
        </button>
        <button
          type="button"
          className={`news-tab-btn signals ${filterMode === 'suggestions_only' ? 'active' : ''}`}
          onClick={() => setFilterMode('suggestions_only')}
          role="tab"
          aria-selected={filterMode === 'suggestions_only'}
        >
          <Cpu size={13} className="news-tab-icon" color="var(--accent-amber)" />
          <span>AI Rebalance Signals</span>
          <span className="news-tab-count mono">{suggestions.length}</span>
        </button>
        <button
          type="button"
          className={`news-tab-btn impact ${filterMode === 'high_impact' ? 'active' : ''}`}
          onClick={() => setFilterMode('high_impact')}
          role="tab"
          aria-selected={filterMode === 'high_impact'}
        >
          <Flame size={13} className="news-tab-icon" color="var(--loss-red)" />
          <span>High Market Impact</span>
        </button>
        <button
          type="button"
          className={`news-tab-btn ${filterMode === 'results' ? 'active' : ''}`}
          onClick={() => setFilterMode('results')}
          role="tab"
          aria-selected={filterMode === 'results'}
        >
          <span>Earnings &amp; Results</span>
          <span className="news-tab-count mono">{allNews.filter((n: any) => n.event_tag === 'RESULTS').length}</span>
        </button>
        <button
          type="button"
          className={`news-tab-btn ${filterMode === 'policy' ? 'active' : ''}`}
          onClick={() => setFilterMode('policy')}
          role="tab"
          aria-selected={filterMode === 'policy'}
        >
          <span>Policy &amp; RBI/SEBI</span>
          <span className="news-tab-count mono">{allNews.filter((n: any) => n.event_tag === 'POLICY').length}</span>
        </button>
      </div>

      {/* News List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {filteredItems.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No verified news items found under current filter mode.
          </div>
        ) : (
          filteredItems.map(item => (
            <div 
              key={item.id} 
              style={{ 
                background: 'rgba(255, 255, 255, 0.02)', 
                border: '1px solid var(--glass-border)', 
                borderRadius: '10px', 
                padding: '16px',
                transition: 'border-color 160ms ease, background-color 160ms ease',
                cursor: 'pointer'
              }}
              onClick={() => setSelectedNews(item)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="badge badge-secondary" style={{ fontSize: '10px', background: 'rgba(255,255,255,0.06)', maxWidth: 'min(220px, 100%)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.source}>
                    {item.source}
                  </span>
                  <span className="category-badge-tech">{item.category}</span>
                  {(item as any).event_tag && (
                    <span className="mono" style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '4px',
                      background: (item as any).event_tag === 'RESULTS'
                        ? 'rgba(16, 185, 129, 0.14)'
                        : (item as any).event_tag === 'POLICY'
                        ? 'rgba(245, 158, 11, 0.15)'
                        : 'var(--bg-surface)',
                      color: (item as any).event_tag === 'RESULTS'
                        ? 'var(--profit-green)'
                        : (item as any).event_tag === 'POLICY'
                        ? 'var(--accent-amber)'
                        : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                    }}>
                      {(item as any).event_tag}
                    </span>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
                    <span className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>RELEVANCE:</span>
                    <div style={{ width: '40px', height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${item.trust_score}%`, height: '100%', background: 'var(--accent-cyan)' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {item.sentiment === 'BULLISH' && (
                    <span className="badge badge-success" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                      <TrendingUp size={10} /> BULLISH (+{item.sentiment_score})
                    </span>
                  )}
                  {item.sentiment === 'BEARISH' && (
                    <span className="badge badge-danger" style={{ fontSize: '10px', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                      <TrendingDown size={10} /> BEARISH ({item.sentiment_score})
                    </span>
                  )}
                  {item.sentiment === 'NEUTRAL' && (
                    <span className="badge badge-secondary" style={{ fontSize: '10px' }}>
                      NEUTRAL
                    </span>
                  )}
                </div>
              </div>

              <h4 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                {item.title}
              </h4>

              <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {item.summary}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                {/* Affected Holding Badges */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>AFFECTED HOLDINGS:</span>
                  {item.affected_holdings && item.affected_holdings.length > 0 ? (
                    item.affected_holdings.map(sym => (
                      <span key={sym} className="mono" style={{ fontSize: '11px', fontWeight: 800, background: 'rgba(0, 245, 212, 0.12)', color: 'var(--accent-cyan)', padding: '2px 8px', borderRadius: '4px', border: '1px solid rgba(0, 245, 212, 0.25)' }}>
                        {sym}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Broad Market Macro</span>
                  )}
                </div>

                <a 
                  href={item.url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  style={{ fontSize: '11px', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  Read Source Article <ExternalLink size={12} />
                </a>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Selected News Article Detail Modal */}
      {selectedNews && (
        <div role="presentation" className="modal-overlay" onClick={() => setSelectedNews(null)}>
          <div role="presentation" className="glass-card modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '620px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '12px' }}>
              <div>
                <span className="section-tag">{selectedNews.source} • Verified Intelligence</span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: 800 }}>{selectedNews.title}</h3>
              </div>
              <button className="icon-btn" onClick={() => setSelectedNews(null)} aria-label="Close News Modal"><X size={14} /></button>
            </div>

            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '20px' }}>
              {selectedNews.summary}
            </div>

            {selectedNews.ai_suggestion && (
              <div style={{ background: 'rgba(255, 171, 0, 0.1)', border: '1px solid var(--accent-amber)', padding: '14px', borderRadius: '8px', marginBottom: '20px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-amber)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Cpu size={14} /> AI REBALANCING RECOMMENDATION
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-primary)', marginBottom: '8px' }}>
                  {selectedNews.ai_suggestion.reasoning}
                </div>
                <button
                  className="btn-primary"
                  style={{ width: '100%', padding: '8px', fontSize: '12px' }}
                  onClick={() => {
                    handleExecuteRebalance(selectedNews.ai_suggestion);
                    setSelectedNews(null);
                  }}
                >
                  <Zap size={14} /> Execute {selectedNews.ai_suggestion.action} Trade ({selectedNews.ai_suggestion.symbol})
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--accent-lime)' }}>
                VERIFIED TRUST RATING: {selectedNews.trust_score}%
              </span>
              <a 
                href={selectedNews.url} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="btn-secondary"
                style={{ fontSize: '12px' }}
              >
                Open Original Article <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
