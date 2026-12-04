import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, FileText, ShieldAlert, ShieldCheck } from 'lucide-react';
import { analyzeSymbolAI, fetchEquitySafetyCheck } from '../../utils/api';

interface TerminalAiBriefPanelProps {
  symbol: string;
  currentPrice: number;
  onQuickTrade?: (symbol: string, side: 'BUY' | 'SELL', price: number) => void;
}

const BRIEF_CACHE: Record<string, { ai: any; safety: any }> = {};

export function TerminalAiBriefPanel({ symbol, currentPrice, onQuickTrade }: TerminalAiBriefPanelProps) {
  const sym = (symbol || 'RELIANCE').trim().toUpperCase();
  const [aiData, setAiData] = useState<any>(() => BRIEF_CACHE[sym]?.ai || null);
  const [safetyData, setSafetyData] = useState<any>(() => BRIEF_CACHE[sym]?.safety || null);
  const [loading, setLoading] = useState(false);

  const runBrief = useCallback(async (force = false) => {
    if (!sym) return;
    if (!force && BRIEF_CACHE[sym]) {
      setAiData(BRIEF_CACHE[sym].ai);
      setSafetyData(BRIEF_CACHE[sym].safety);
      return;
    }
    setLoading(true);
    try {
      const [aiRes, safRes] = await Promise.allSettled([
        analyzeSymbolAI(sym),
        fetchEquitySafetyCheck(sym),
      ]);
      const aiVal = aiRes.status === 'fulfilled' ? aiRes.value : null;
      const safVal = safRes.status === 'fulfilled' ? safRes.value : null;
      BRIEF_CACHE[sym] = { ai: aiVal, safety: safVal };
      setAiData(aiVal);
      setSafetyData(safVal);
    } finally {
      setLoading(false);
    }
  }, [sym]);

  useEffect(() => {
    runBrief(false);
  }, [runBrief]);

  const cons = aiData?.agent_consensus;
  const ti = aiData?.technical_indicators;
  const catalysts: Array<{ title: string; source: string; sentiment: string }> = aiData?.catalysts || [];

  return (
    <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', height: '100%', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <FileText size={14} color="var(--color-accent)" />
          <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>Executive Research Brief · {sym}</strong>
        </div>
        <button
          type="button"
          className="btn-secondary utility-pill-btn"
          onClick={() => runBrief(true)}
          disabled={loading}
          style={{ fontSize: '11px', padding: '4px 9px' }}
        >
          <RefreshCw size={11} className={loading ? 'spin' : ''} /> {loading ? 'Analyzing...' : 'Refresh'}
        </button>
      </div>

      {loading && !aiData ? (
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '16px 0' }}>
          Synthesizing 7-Agent technical structure, L2 orderflow, catalysts, and governance shield...
        </div>
      ) : (
        <>
          {aiData && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-section)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>SIGNAL &amp; 7-AGENT DESK</div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {String(aiData.action || 'HOLD').replace(/_/g, ' ')} ({aiData.confidence ?? 0}%)
                </div>
                {cons && (
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                    {cons.approvals}/{cons.total_agents} Approve · Score {cons.consensus_score}%
                  </div>
                )}
              </div>

              <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-section)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>TRAP SHIELD &amp; LIQUIDITY</div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  {safetyData?.verdict === 'HIGH_RISK_TRAP' ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
                  {safetyData?.safety_score != null ? `${safetyData.safety_score}/100 (${safetyData.verdict})` : 'Checked'}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  {aiData.avg_daily_turnover_cr != null ? `₹${aiData.avg_daily_turnover_cr} Cr/day` : 'NSE Liquid'}
                </div>
              </div>
            </div>
          )}

          {ti && (
            <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-section)', border: '1px solid var(--border-subtle)', fontSize: '11.5px', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <span><strong>+DI/-DI:</strong> +{ti.plus_di} / -{ti.minus_di}</span>
              <span><strong>ADX:</strong> {ti.adx}</span>
              <span><strong>ROC(12):</strong> {ti.roc_12 >= 0 ? '+' : ''}{ti.roc_12}%</span>
              <span><strong>HV(20):</strong> {ti.hv_20}%</span>
              <span><strong>OFI:</strong> {aiData?.l2_orderflow?.bias || 'STANDBY'}</span>
            </div>
          )}

          {aiData?.reasoning && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {aiData.reasoning.slice(0, 4).map((note: string, i: number) => (
                <div key={i}>• {note.replace(/^[🟢🟡🔴]\s*/, '')}</div>
              ))}
            </div>
          )}

          {catalysts.length > 0 && (
            <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-section)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>LIVE CATALYSTS</div>
              {catalysts.map((c, idx) => (
                <div key={idx} style={{ fontSize: '11.5px', color: 'var(--text-primary)', marginBottom: '3px' }}>
                  [{c.sentiment}] {c.title} <span style={{ color: 'var(--text-muted)' }}>({c.source})</span>
                </div>
              ))}
            </div>
          )}

          {onQuickTrade && aiData && (
            <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
              <button
                type="button"
                className="btn-paper-primary"
                style={{ flex: 1, fontSize: '11.5px', padding: '7px 10px' }}
                onClick={() => onQuickTrade(sym, String(aiData.action || '').includes('SELL') ? 'SELL' : 'BUY', currentPrice || aiData.cmp)}
              >
                Populate Order ({String(aiData.action || '').includes('SELL') ? 'SELL' : 'BUY'} @ ₹{(currentPrice || aiData.cmp || 0).toFixed(2)})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export default TerminalAiBriefPanel;
