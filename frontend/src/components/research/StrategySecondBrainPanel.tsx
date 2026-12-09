import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  createStrategyBrainNote,
  deleteStrategyBrainNote,
  fetchStrategyBrainNotes,
  runStrategyPostMortem,
} from '../../utils/api';
import './StrategySecondBrainPanel.css';
import { SectionHelpButton } from '../common/SectionHelpModal';

interface BrainNote {
  id: string;
  title: string;
  strategy_id: string;
  symbol: string;
  tags: string[];
  robustness_score?: string | null;
  wfe_ratio?: number | null;
  post_mortem_verdict?: string | null;
  verdict?: string | null;
  snapshot_id?: string | null;
  failure_reasons?: string[];
  thesis_markdown: string;
  created_at: string;
}

interface PostMortemReport {
  status: string;
  strategy_id: string;
  trades_analyzed: number;
  metrics?: {
    net_pnl: number;
    gross_profit: number;
    gross_loss: number;
    statutory_fees_paid: number;
    win_rate: number;
    profit_factor: number;
    expectancy_per_trade: number;
    sqn: number;
  };
  classifications: Array<{ category: string; key: string; count: number; pct: number }>;
  recommendations: Array<{ priority: string; title: string; action: string }>;
  survival_status: {
    state: string;
    net_after_cost_inr: number;
    cost_drag_pct: number;
    reason: string;
  };
  summary: string;
}

export function StrategySecondBrainPanel() {
  const navigate = useNavigate();
  const [notes, setNotes] = useState<BrainNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [verdictFilter, setVerdictFilter] = useState('ALL');

  const [postMortem, setPostMortem] = useState<PostMortemReport | null>(null);
  const [pmLoading, setPmLoading] = useState(true);
  const [operatingCost, setOperatingCost] = useState<string>('0');
  const [pmStrategyId, setPmStrategyId] = useState<string>('PORTFOLIO_DESK');

  const [title, setTitle] = useState('');
  const [strategyId, setStrategyId] = useState('sda2');
  const [symbol, setSymbol] = useState('RELIANCE');
  const [tagsRaw, setTagsRaw] = useState('trend, indian-equity');
  const [robustnessScore, setRobustnessScore] = useState('');
  const [wfeRatio, setWfeRatio] = useState('');
  const [thesisMarkdown, setThesisMarkdown] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadNotes = useCallback(async (q?: string, tag?: string, verdict?: string) => {
    setNotesLoading(true);
    try {
      const res = await fetchStrategyBrainNotes(q, tag, verdict);
      setNotes(Array.isArray(res?.notes) ? res.notes : []);
    } catch {
      setNotes([]);
    } finally {
      setNotesLoading(false);
    }
  }, []);

  const executePostMortem = useCallback(async () => {
    setPmLoading(true);
    try {
      const res = await runStrategyPostMortem({
        strategy_id: pmStrategyId.trim() || 'PORTFOLIO_DESK',
        operating_cost_inr: Number(operatingCost) || 0,
      });
      setPostMortem(res || null);
    } catch {
      setPostMortem(null);
    } finally {
      setPmLoading(false);
    }
  }, [operatingCost, pmStrategyId]);

  useEffect(() => {
    loadNotes();
    executePostMortem();
  }, [loadNotes, executePostMortem]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    loadNotes(searchQuery, tagFilter, verdictFilter);
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !thesisMarkdown.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await createStrategyBrainNote({
        title: title.trim(),
        strategy_id: strategyId.trim() || 'GENERAL',
        symbol: symbol.trim().toUpperCase(),
        tags,
        robustness_score: robustnessScore.trim() || undefined,
        wfe_ratio: wfeRatio.trim() ? Number(wfeRatio) : undefined,
        post_mortem_verdict: postMortem?.survival_status?.state,
        thesis_markdown: thesisMarkdown.trim(),
      });
      if (res?.status === 'success') {
        setTitle('');
        setThesisMarkdown('');
        setFeedback('Strategy note indexed in Second Brain.');
        await loadNotes(searchQuery, tagFilter);
      }
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePostMortemInsight = async () => {
    if (!postMortem) return;
    setSaving(true);
    try {
      const bullets = (postMortem.recommendations || [])
        .map((r) => `- [${r.priority}] **${r.title}**: ${r.action}`)
        .join('\n');
      await createStrategyBrainNote({
        title: `Post-Mortem: ${postMortem.strategy_id} (${postMortem.survival_status.state})`,
        strategy_id: postMortem.strategy_id,
        tags: ['post-mortem', postMortem.survival_status.state.toLowerCase()],
        post_mortem_verdict: postMortem.survival_status.state,
        thesis_markdown: `${postMortem.summary}\n\n${bullets || postMortem.survival_status.reason}`,
      });
      setFeedback('Post-mortem diagnosis archived to Second Brain.');
      await loadNotes(searchQuery, tagFilter);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    await deleteStrategyBrainNote(id);
    await loadNotes(searchQuery, tagFilter);
  };

  const survivalState = postMortem?.survival_status?.state || 'STANDBY';
  const survivalTone =
    survivalState === 'HEALTHY_POSITIVE_EDGE'
      ? 'healthy'
      : survivalState === 'SURVIVAL_TRIGGERED'
      ? 'critical'
      : 'watch';

  return (
    <section className="sbr-page" aria-label="Strategy Second Brain and Closed-Loop Post-Mortem">
      <header className="sbr-header-card">
        <div>
          <div className="sbr-kicker">
            <BookOpen size={14} aria-hidden="true" />
            <span>CLOSED-LOOP POST-MORTEM &amp; STRATEGY SECOND BRAIN</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
            <div>
              <h1 className="sbr-title">Strategy Knowledge Base &amp; Edge Survival Audit</h1>
              <p className="sbr-subtitle">
                Audits actual closed blotter executions after Indian statutory fees &amp; operating drag, diagnoses whipsaw/giveback failure modes, and stores structured quantitative research theses.
              </p>
            </div>
            <SectionHelpButton guideKey="labBrain" title="Strategy Second Brain & Survival Audit Guide" label="Guide" />
          </div>
        </div>
      </header>

      <div className="sbr-top-grid">
        {/* Post-Mortem & Survival ROI Panel */}
        <article className="sbr-panel">
          <div className="sbr-panel-head">
            <div className="sbr-panel-title-wrap">
              <Activity size={16} aria-hidden="true" />
              <h2>Closed-Loop Post-Mortem &amp; Survival Mode</h2>
            </div>
            <span className={`sbr-survival-pill tone-${survivalTone}`} data-tooltip={postMortem?.survival_status?.reason}>
              {survivalState.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="sbr-pm-controls">
            <label className="sbr-field">
              <span>Desk / Strategy ID</span>
              <input
                type="text"
                value={pmStrategyId}
                onChange={(e) => setPmStrategyId(e.target.value)}
                placeholder="PORTFOLIO_DESK"
              />
            </label>
            <label className="sbr-field">
              <span>Monthly Infra / Data Cost (Rs)</span>
              <input
                type="number"
                min="0"
                step="100"
                value={operatingCost}
                onChange={(e) => setOperatingCost(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="sbr-secondary-btn"
              onClick={executePostMortem}
              disabled={pmLoading}
              data-tooltip="Re-audit closed trades and compute profit factor, SQN, and net ROI after fees"
            >
              {pmLoading ? 'Auditing...' : 'Run Edge Audit'}
            </button>
          </div>

          {postMortem && (
            <div className="sbr-pm-body">
              <p className="sbr-pm-summary">{postMortem.summary}</p>
              {postMortem.metrics && (
                <div className="sbr-kpi-row">
                  <div className="sbr-kpi-card">
                    <span>Win Rate</span>
                    <strong>{postMortem.metrics.win_rate.toFixed(1)}%</strong>
                  </div>
                  <div className="sbr-kpi-card">
                    <span>Profit Factor</span>
                    <strong>{postMortem.metrics.profit_factor.toFixed(2)}</strong>
                  </div>
                  <div className="sbr-kpi-card">
                    <span>Expectancy / Trade</span>
                    <strong>Rs {postMortem.metrics.expectancy_per_trade.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="sbr-kpi-card">
                    <span>SQN Score</span>
                    <strong>{postMortem.metrics.sqn.toFixed(2)}</strong>
                  </div>
                </div>
              )}

              {postMortem.classifications?.length > 0 && (
                <div className="sbr-class-list">
                  {postMortem.classifications.map((c) => (
                    <div key={c.key} className="sbr-class-chip">
                      <span>{c.category}</span>
                      <strong>
                        {c.count} ({c.pct}%)
                      </strong>
                    </div>
                  ))}
                </div>
              )}

              {(postMortem as any).leak_heatmap?.hours && (
                <div className="sbr-leak-heatmap-box">
                  <div className="sbr-leak-head">
                    <span className="mono">FIND YOUR LEAKS · P&amp;L BY HOUR (IST)</span>
                    <span className="mono sbr-leak-callout">{(postMortem as any).leak_heatmap.leak_callout}</span>
                  </div>
                  <div className="sbr-leak-grid">
                    {((postMortem as any).leak_heatmap.hours as Array<any>).map((h) => (
                      <div
                        key={h.hour}
                        className={`sbr-leak-cell ${h.net_pnl > 0 ? 'pos' : h.net_pnl < 0 ? 'neg' : 'flat'}`}
                        data-tooltip={`${h.hour} IST: ${h.trades} trades (${h.wins}W/${h.losses}L) · Net Rs ${Number(h.net_pnl).toLocaleString('en-IN')}`}
                      >
                        <span className="mono">{h.hour}</span>
                        <strong className="mono">
                          {h.net_pnl >= 0 ? '+' : ''}₹{Math.round(h.net_pnl).toLocaleString('en-IN')}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {postMortem.recommendations?.length > 0 && (
                <div className="sbr-recs">
                  {postMortem.recommendations.map((rec, idx) => {
                    const lowerTitle = `${rec.title} ${rec.action}`.toLowerCase();
                    const tuneParams = new URLSearchParams({ strategy: 'sda2', noise: '1' });
                    if (lowerTitle.includes('stop') || lowerTitle.includes('whipsaw')) {
                      tuneParams.set('sl', '7');
                    }
                    if (lowerTitle.includes('trailing') || lowerTitle.includes('chandelier')) {
                      tuneParams.set('trail', '4');
                    }
                    if (lowerTitle.includes('churn') || lowerTitle.includes('fee drag')) {
                      tuneParams.set('target', '14');
                    }
                    return (
                      <div key={idx} className="sbr-rec-item">
                        <span className={`sbr-rec-prio prio-${rec.priority.toLowerCase()}`}>{rec.priority}</span>
                        <div style={{ flex: 1 }}>
                          <strong>{rec.title}</strong>
                          <p>{rec.action}</p>
                        </div>
                        <button
                          type="button"
                          className="sbr-outline-btn"
                          onClick={() => navigate(`/lab/backtest?${tuneParams.toString()}`)}
                          data-tooltip="Closed-loop fine-tune: open tuned risk parameters in Backtester"
                        >
                          Tune in Backtester
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="sbr-pm-footer">
                <span className="sbr-surv-reason">
                  <ShieldAlert size={13} aria-hidden="true" />
                  {postMortem.survival_status.reason}
                </span>
                {postMortem.trades_analyzed > 0 && (
                  <button
                    type="button"
                    className="sbr-outline-btn"
                    onClick={handleSavePostMortemInsight}
                    disabled={saving}
                  >
                    <BookOpen size={13} aria-hidden="true" />
                    Archive Diagnosis to Brain
                  </button>
                )}
              </div>
            </div>
          )}
        </article>

        {/* Capture New Thesis Form */}
        <article className="sbr-panel">
          <div className="sbr-panel-head">
            <div className="sbr-panel-title-wrap">
              <FilePlus2 size={16} aria-hidden="true" />
              <h2>Log Strategy Research Thesis</h2>
            </div>
          </div>

          <form className="sbr-form" onSubmit={handleSaveNote}>
            <label className="sbr-field">
              <span>Thesis Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. KAMA Trend outperformance on large-cap IT during VIX > 16"
              />
            </label>

            <div className="sbr-form-row">
              <label className="sbr-field">
                <span>Strategy Key</span>
                <input
                  type="text"
                  value={strategyId}
                  onChange={(e) => setStrategyId(e.target.value)}
                  placeholder="sda2 / double_momentum / kama_trend"
                />
              </label>
              <label className="sbr-field">
                <span>Symbol</span>
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="INFY / NIFTYBEES"
                />
              </label>
            </div>

            <div className="sbr-form-row">
              <label className="sbr-field">
                <span>Robustness Pass</span>
                <input
                  type="text"
                  value={robustnessScore}
                  onChange={(e) => setRobustnessScore(e.target.value)}
                  placeholder="6/6"
                />
              </label>
              <label className="sbr-field">
                <span>WFE Ratio</span>
                <input
                  type="number"
                  step="0.01"
                  value={wfeRatio}
                  onChange={(e) => setWfeRatio(e.target.value)}
                  placeholder="0.72"
                />
              </label>
            </div>

            <label className="sbr-field">
              <span>Tags (comma separated)</span>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="momentum, largecap, robustness"
              />
            </label>

            <label className="sbr-field">
              <span>Markdown Thesis &amp; Hypothesis</span>
              <textarea
                rows={4}
                required
                value={thesisMarkdown}
                onChange={(e) => setThesisMarkdown(e.target.value)}
                placeholder="Document entry/exit rules, slippage sensitivity, and regime conditions..."
              />
            </label>

            <div className="sbr-form-actions">
              {feedback && (
                <span className="sbr-feedback">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  {feedback}
                </span>
              )}
              <button type="submit" className="sbr-primary-btn" disabled={saving}>
                {saving ? 'Saving...' : 'Save Thesis Note'}
              </button>
            </div>
          </form>
        </article>
      </div>

      {/* Knowledge Archive */}
      <article className="sbr-panel">
        <div className="sbr-panel-head sbr-archive-head">
          <div className="sbr-panel-title-wrap">
            <BookOpen size={16} aria-hidden="true" />
            <h2>Indexed Strategy Knowledge Base ({notes.length})</h2>
          </div>

          <form className="sbr-search-bar" onSubmit={handleSearch}>
            <div className="sbr-search-input-wrap">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hypotheses, symbols, failure modes..."
              />
            </div>
            <select
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                loadNotes(searchQuery, e.target.value);
              }}
              aria-label="Filter strategy notes by tag"
            >
              <option value="all">All Tags</option>
              <option value="post-mortem">Post-Mortems</option>
              <option value="sda2">SDA2</option>
              <option value="double_momentum">Double Momentum</option>
              <option value="kama_trend">KAMA Trend</option>
              <option value="robustness">Robustness</option>
            </select>
            <button type="submit" className="sbr-secondary-btn">
              Filter
            </button>
          </form>
        </div>

        <div className="sbr-verdict-pills" role="group" aria-label="Filter experiment journal by verdict">
          {(['ALL', 'KEPT', 'TESTING', 'WORSE', 'DROPPED'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`sbr-verdict-pill ${verdictFilter === v ? 'active' : ''} tone-${v.toLowerCase()}`}
              onClick={() => {
                setVerdictFilter(v);
                loadNotes(searchQuery, tagFilter, v);
              }}
            >
              {v}
            </button>
          ))}
        </div>

        {notesLoading ? (
          <p className="sbr-empty">Loading strategy notes...</p>
        ) : notes.length === 0 ? (
          <p className="sbr-empty">
            No thesis notes logged yet. Archive a Post-Mortem diagnosis or capture your quantitative strategy notes above.
          </p>
        ) : (
          <div className="sbr-notes-grid">
            {notes.map((n) => (
              <div key={n.id} className="sbr-note-card">
                <div className="sbr-note-head">
                  <div>
                    <div className="sbr-note-badges">
                      <span className={`sbr-verdict-tag tone-${(n.verdict || 'TESTING').toLowerCase()}`}>
                        {n.verdict || 'TESTING'}
                      </span>
                      <span className="sbr-tag">{n.strategy_id}</span>
                      {n.symbol && <span className="sbr-tag">{n.symbol}</span>}
                      {n.snapshot_id && <span className="sbr-tag mono">{n.snapshot_id}</span>}
                      {n.robustness_score && <span className="sbr-tag">Rob: {n.robustness_score}</span>}
                      {n.wfe_ratio != null && <span className="sbr-tag">WFE: {n.wfe_ratio}</span>}
                    </div>
                    <h3>{n.title}</h3>
                  </div>
                  <button
                    type="button"
                    className="sbr-delete-btn"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label={`Delete note ${n.title}`}
                    data-tooltip="Delete strategy note"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>

                <pre className="sbr-note-body">{n.thesis_markdown}</pre>

                <footer className="sbr-note-footer">
                  <div className="sbr-note-tags">
                    {(n.tags || []).map((t) => (
                      <span key={t} className="sbr-mini-tag">
                        #{t}
                      </span>
                    ))}
                  </div>
                  <span className="sbr-note-date">{n.created_at}</span>
                </footer>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
export default StrategySecondBrainPanel;
