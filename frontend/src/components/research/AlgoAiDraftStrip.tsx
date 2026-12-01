import { useState } from 'react';
import { Sparkles, RotateCcw, Check, ArrowRight, FlaskConical } from 'lucide-react';
import { draftAlgoFromPrompt } from '../../utils/api';

interface RiskGuardsConfig {
  max_order_size_lots: number;
  max_open_positions: number;
  orders_per_min_limit: number;
  daily_loss_limit_inr: number;
  warmup_bars_required: number;
}

interface AlgoAiDraftStripProps {
  currentCapital: number;
  currentStyle: 'Defensive' | 'Conservative' | 'Balanced';
  currentSlippage: '0%' | '1%';
  currentRotationMode: 'PRO_RATA' | 'ROUND_ROBIN' | 'STAGGERED_FAMILY';
  currentGuards: RiskGuardsConfig;
  onApplyDraft: (draft: {
    capital: number;
    style: 'Defensive' | 'Conservative' | 'Balanced';
    slippage: '0%' | '1%';
    rotation_mode: 'PRO_RATA' | 'ROUND_ROBIN' | 'STAGGERED_FAMILY';
    risk_guards: RiskGuardsConfig;
  }) => void;
  onOpenInBacktest?: (prefill: Record<string, any>) => void;
}

const EXAMPLE_PROMPTS = [
  'Conservative 5L round-robin max loss 12k max 4 positions',
  'Defensive 2L 1% slippage staggered max 6 lots',
  'Balanced 3L pro-rata daily loss 15k 4% trailing stop',
];

export function AlgoAiDraftStrip({
  currentCapital,
  currentStyle,
  currentSlippage,
  currentRotationMode,
  currentGuards,
  onApplyDraft,
  onOpenInBacktest,
}: AlgoAiDraftStripProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draftResult, setDraftResult] = useState<any>(null);
  const [snapshotBeforeApply, setSnapshotBeforeApply] = useState<{
    capital: number;
    style: 'Defensive' | 'Conservative' | 'Balanced';
    slippage: '0%' | '1%';
    rotation_mode: 'PRO_RATA' | 'ROUND_ROBIN' | 'STAGGERED_FAMILY';
    risk_guards: RiskGuardsConfig;
  } | null>(null);
  const [applied, setApplied] = useState(false);

  const handleGenerate = async (promptOverride?: string) => {
    const q = (promptOverride ?? prompt).trim();
    if (!q) return;
    if (promptOverride) setPrompt(q);
    setLoading(true);
    setError('');
    setApplied(false);
    try {
      const resp = await draftAlgoFromPrompt({
        prompt: q,
        current_capital: currentCapital,
        current_style: currentStyle,
        current_slippage: currentSlippage,
        current_rotation_mode: currentRotationMode,
        current_guards: currentGuards,
      });
      setDraftResult(resp);
    } catch (e: any) {
      setError(e?.message || 'Failed to draft configuration from prompt.');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!draftResult?.draft) return;
    setSnapshotBeforeApply({
      capital: currentCapital,
      style: currentStyle,
      slippage: currentSlippage,
      rotation_mode: currentRotationMode,
      risk_guards: { ...currentGuards },
    });
    const d = draftResult.draft;
    onApplyDraft({
      capital: d.capital,
      style: d.style,
      slippage: d.slippage,
      rotation_mode: d.rotation_mode,
      risk_guards: { ...currentGuards, ...(d.risk_guards || {}) },
    });
    setApplied(true);
  };

  const handleRevert = () => {
    if (!snapshotBeforeApply) return;
    onApplyDraft(snapshotBeforeApply);
    setApplied(false);
    setSnapshotBeforeApply(null);
  };

  return (
    <div className="algo-ai-draft-card">
      <div className="algo-ai-draft-top">
        <div className="algo-ai-draft-title">
          <Sparkles size={15} color="#fbbf24" />
          <span>AI Strategy Draft Assistant</span>
          <span className="algo-ai-pill mono">PROMPT → GUARDRAILS &amp; ALLOCATION</span>
        </div>
        <div className="algo-ai-examples">
          {EXAMPLE_PROMPTS.map((ex) => (
            <button
              key={ex}
              type="button"
              className="algo-ai-example-chip"
              onClick={() => handleGenerate(ex)}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      <div className="algo-ai-input-row">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleGenerate();
          }}
          placeholder="Describe bot sizing, rotation, & safety limits (e.g. 'Conservative 5L round-robin max loss 12k max 4 positions')"
          className="algo-ai-prompt-input"
        />
        <button
          type="button"
          className="algo-ai-gen-btn"
          disabled={loading || !prompt.trim()}
          onClick={() => handleGenerate()}
        >
          <Sparkles size={13} />
          <span>{loading ? 'Parsing...' : 'Draft Config'}</span>
        </button>
      </div>

      {error && <div className="text-danger" style={{ fontSize: '12px', marginTop: '6px' }}>{error}</div>}

      {draftResult?.draft && (
        <div className="algo-ai-diff-panel">
          <div className="algo-ai-diff-header">
            <span className="mono" style={{ fontSize: '11.5px', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              PROPOSED CHANGES ({draftResult.changes?.length || 0})
            </span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {draftResult.draft.backtest_prefill && onOpenInBacktest && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  onClick={() => onOpenInBacktest({
                    ...draftResult.draft.backtest_prefill,
                    capital: draftResult.draft.capital,
                  })}
                >
                  <FlaskConical size={12} color="var(--accent-cyan)" /> Backtest Draft
                </button>
              )}
              {applied && snapshotBeforeApply ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--accent-amber)' }}
                  onClick={handleRevert}
                >
                  <RotateCcw size={12} /> Revert Changes
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ fontSize: '11px', padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  onClick={handleApply}
                >
                  <Check size={12} /> Apply Draft
                </button>
              )}
            </div>
          </div>

          <div className="algo-ai-changes-grid">
            {(draftResult.changes || []).length === 0 ? (
              <span className="mono text-muted" style={{ fontSize: '11.5px' }}>
                Matches current active parameters — adjust target values in your prompt to preview changes.
              </span>
            ) : (
              draftResult.changes.map((c: any, idx: number) => (
                <div key={idx} className="algo-ai-change-chip mono">
                  <span style={{ color: 'var(--text-muted)' }}>{c.field}:</span>
                  <span style={{ color: 'var(--loss-red)', textDecoration: 'line-through' }}>{c.from}</span>
                  <ArrowRight size={11} color="var(--text-muted)" />
                  <span style={{ color: 'var(--profit-green)', fontWeight: 700 }}>{c.to}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
